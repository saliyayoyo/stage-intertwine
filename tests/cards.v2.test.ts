import { describe, expect, it } from 'vitest';
import {
  applyAction,
  atkOf,
  createGame,
  defOf,
  getActivateError,
  getAttackerError,
  getHeroSkillError,
  getSpellCastError,
  getSummonError,
  heroOf,
  isResting,
  makeUnitFromDef,
  unitsOf,
} from '../src/game/engine';
import {
  CARDS,
  CARD_MAP,
  DECK_SIZE,
  HEROES,
  MAX_AURA,
  UNIT_META,
  UNSETTLED_WEATHER_MEMBERS,
  buildDemoDeck,
  cardsForHero,
  discoverBlueSpellPool,
  isCardInHeroPool,
  scopeLabel,
  validateDeck,
} from '../src/game/data';
import {
  completeDeck,
  createNewDeck,
  deckAce,
  deckStats,
  groupDeck,
  starterDecks,
} from '../src/game/decks';
import type { CardInstance, GameAction, GameState, PlayerIndex, Position, Unit } from '../src/game/types';

// ───────────────────────── 测试辅助（与 engine.test.ts 同口径） ─────────────────────────

function expectOk(state: GameState, action: GameAction): GameState {
  const res = applyAction(state, action);
  expect(res.ok, res.ok ? '' : res.error).toBe(true);
  if (!res.ok) throw new Error(res.error);
  return res.state;
}

function passedMulligan(state: GameState): GameState {
  let s = state;
  s = expectOk(s, { type: 'MULLIGAN', cardUids: [] });
  s = expectOk(s, { type: 'MULLIGAN', cardUids: [] });
  s = expectOk(s, { type: 'MULLIGAN', cardUids: [] });
  return s;
}

function blank(hero0 = 'hero_nagisa', hero1 = 'hero_nagisa'): GameState {
  let state = createGame([hero0, hero1], 20261216);
  state = passedMulligan(state);
  state.turnNumber = 10;
  state.active = 0;
  state.phase = 'playing';
  state.pending = null;
  state.mulligan = null;
  state.winner = null;
  state.log = [];
  state.nextLogId = 1;
  state.nextUid = 1000;
  for (const pi of [0, 1] as const) {
    const p = state.players[pi];
    p.aura = MAX_AURA;
    p.fog = 0;
    p.deck = [];
    p.hand = [];
    p.backstage = [];
    p.banished = [];
    p.units = [null, null, null, null];
    p.programs = [null, null, null, null];
    p.field = null;
    p.normalSummonUsed = false;
    p.heroSkillUsed = false;
    p.fieldUsedThisTurn = false;
    p.fatigue = 0;
  }
  return state;
}

function inst(state: GameState, cardId: string, owner: PlayerIndex = 0): CardInstance {
  return { uid: `x${state.nextUid++}`, cardId, owner };
}

function addHand(state: GameState, cardId: string, owner: PlayerIndex = 0): CardInstance {
  const card = inst(state, cardId, owner);
  state.players[owner].hand.push(card);
  return card;
}

function putUnit(
  state: GameState,
  owner: PlayerIndex,
  slot: number,
  cardId: string,
  overrides: Partial<Unit> = {},
): Unit {
  const uid = overrides.uid ?? `u${state.nextUid++}`;
  const unit = makeUnitFromDef(cardId, owner, uid, { enteredTurn: 0, ...overrides });
  state.players[owner].units[slot] = unit;
  return unit;
}

function customUnit(
  state: GameState,
  owner: PlayerIndex,
  slot: number,
  atk: number,
  def: number,
  position: Position = 'attack',
  overrides: Partial<Unit> = {},
): Unit {
  return putUnit(state, owner, slot, 'white_trainee_rin', {
    baseAtk: atk,
    baseDef: def,
    position,
    ...overrides,
  });
}

/** 结束当前回合前给对手牌库塞 1 张牌，避免无关的哑火干扰断言 */
function cleanEndTurn(state: GameState): GameState {
  state.players[1].deck = [inst(state, 'white_trainee_rin', 1)];
  return expectOk(state, { type: 'END_TURN' });
}

// ───────────────────────── 卡池 / 构筑 / 牌组注入 ─────────────────────────

describe('M2 卡池归属与卡组校验', () => {
  it('卡池共 175 张：63 中立 + 桃 16 / 橙 18 / 苍 20 / 堇 17 通用（71）+ 专属 41（含月城澪剧情解锁卡）', () => {
    expect(CARDS).toHaveLength(175);
    expect(CARDS.filter((c) => c.scope === 'neutral')).toHaveLength(63);
    expect(CARDS.filter((c) => c.scope === 'color')).toHaveLength(71);
    expect(CARDS.filter((c) => c.scope === 'character')).toHaveLength(41);
    expect(CARDS.filter((c) => c.scope === 'color' && c.color === 'red')).toHaveLength(16);
    expect(CARDS.filter((c) => c.scope === 'color' && c.color === 'yellow')).toHaveLength(18);
    expect(CARDS.filter((c) => c.scope === 'color' && c.color === 'blue')).toHaveLength(20);
    expect(CARDS.filter((c) => c.scope === 'color' && c.color === 'purple')).toHaveLength(17);
    const expectedPools: Record<string, number> = { hero_nagisa: 87, hero_rinne: 89, hero_mio: 85, hero_kihou: 88, hero_akane: 84 };
    const expectedNeutral: Record<string, number> = { hero_nagisa: 63, hero_rinne: 63, hero_mio: 56, hero_kihou: 63, hero_akane: 56 };
    const expectedColor: Record<string, number> = { hero_nagisa: 16, hero_rinne: 18, hero_mio: 20, hero_kihou: 17, hero_akane: 20 };
    const expectedExclusive: Record<string, number> = { hero_nagisa: 8, hero_rinne: 8, hero_mio: 9, hero_kihou: 8, hero_akane: 8 };
    for (const hero of HEROES) {
      const pool = cardsForHero(hero.id);
      expect(pool, hero.id).toHaveLength(expectedPools[hero.id]);
      expect(pool.filter((c) => c.scope === 'neutral'), hero.id).toHaveLength(expectedNeutral[hero.id]);
      expect(pool.filter((c) => c.scope === 'color'), hero.id).toHaveLength(expectedColor[hero.id]);
      expect(pool.filter((c) => c.scope === 'character'), hero.id).toHaveLength(expectedExclusive[hero.id]);
      expect(pool.filter((c) => c.scope === 'color').every((c) => c.color === hero.color)).toBe(true);
      expect(pool.filter((c) => c.scope === 'character').every((c) => c.heroId === hero.id)).toBe(true);
    }
    // 苍井澪替换为月城澪：原 4 张蓝色专属（澪·音叉 / 冷静谢幕 / 双人键盘 / 练习曲）并入苍通用池
    for (const id of ['mio_tuning_fork', 'mio_cool_encore', 'mio_keyboard_duo', 'mio_etude']) {
      expect(CARD_MAP[id], id).toMatchObject({ color: 'blue', scope: 'color' });
      expect(CARD_MAP[id].heroId, id).toBeUndefined();
    }
    expect(HEROES.find((h) => h.id === 'hero_mio')).toMatchObject({
      name: '月城 澪',
      color: 'blue',
      skillName: '月下低语',
    });
    for (const id of [
      'mio_lake_fairy',
      'mio_desire',
      'mio_sunset_longing',
      'mio_moon_shadow',
      'mio_deep_sea_palace',
      'mio_stage_tide',
      'mio_moon_wave',
      'mio_true_curtain',
    ]) {
      expect(CARD_MAP[id], id).toMatchObject({ color: 'blue', scope: 'character', heroId: 'hero_mio' });
    }
    expect(HEROES.some((h) => (h.name as string).includes('苍井'))).toBe(false);
    // 原宵月 夜 4 张专属并入堇通用池（不再绑定 hero_yoru）
    expect(HEROES.map((h) => h.id)).toEqual(['hero_nagisa', 'hero_rinne', 'hero_mio', 'hero_kihou', 'hero_akane']);
    expect(HEROES.find((h) => h.id === 'hero_akane')).toMatchObject({
      name: '桐生 茜',
      color: 'blue',
      skillName: '抉择',
    });
    for (const id of [
      'akane_memory_moonlight',
      'akane_early_bus',
      'akane_old_tales_sea',
      'akane_opening_curtain',
      'akane_celebration_solace',
      'akane_hype_peak',
      'akane_midnight_overtime',
      'akane_perfect_finale',
    ]) {
      expect(CARD_MAP[id], id).toMatchObject({ color: 'blue', scope: 'character', heroId: 'hero_akane' });
    }
    expect(HEROES.some((h) => h.id === 'hero_yoru')).toBe(false);
    for (const id of ['yoru_masked_act', 'yoru_secret_script', 'yoru_backstage_fingers', 'yoru_curtain_call']) {
      expect(CARD_MAP[id], id).toMatchObject({ color: 'purple', scope: 'color' });
      expect(CARD_MAP[id].heroId, id).toBeUndefined();
    }
    expect(HEROES.find((h) => h.id === 'hero_kihou')).toMatchObject({
      name: '神宫寺 其方',
      color: 'purple',
      skillName: '雾气弥漫',
    });
    // 原桃井 律 4 张专属并入橙通用池（不再绑定 hero_rinne）；原黄色英雄已删除
    expect(HEROES.some((h) => (h.id as string) === 'hero_ritsu')).toBe(false);
    for (const id of ['ritsu_opening_dance', 'ritsu_double_encore', 'ritsu_wave', 'ritsu_center_stage']) {
      expect(CARD_MAP[id], id).toMatchObject({ color: 'yellow', scope: 'color' });
      expect(CARD_MAP[id].heroId, id).toBeUndefined();
    }
    expect(HEROES.find((h) => h.id === 'hero_rinne')).toMatchObject({
      name: '天隙 凛音',
      color: 'yellow',
      skillName: '雷鸣蓄能',
      passiveSkill: true,
    });
    // 原星野 灯专属 4 张并入桃通用池（不再绑定 hero_nagisa）
    expect(HEROES.some((h) => h.id === 'hero_akari')).toBe(false);
    for (const id of ['akari_solo_spotlight', 'akari_sweet_encore', 'akari_heart_stage', 'akari_first_live']) {
      expect(CARD_MAP[id], id).toMatchObject({ color: 'red', scope: 'color' });
      expect(CARD_MAP[id].heroId, id).toBeUndefined();
    }
    expect(HEROES.find((h) => h.id === 'hero_nagisa')).toMatchObject({
      name: '和泉 渚',
      color: 'red',
      skillName: '报恩的回礼',
    });
    // 每张专属卡都有合法英雄
    for (const c of CARDS.filter((x) => x.scope === 'character')) {
      expect(c.heroId, c.id).toBeTruthy();
      expect(HEROES.some((h) => h.id === c.heroId), c.id).toBe(true);
    }
  });

  it('可构筑卡池 = 中立 + 本颜色通用 + 本角色专属（同色其他偶像拿不到专属；异色拿不到通用）', () => {
    const akariCard = CARD_MAP['akari_solo_spotlight'];
    expect(isCardInHeroPool(akariCard, 'hero_nagisa')).toBe(true);
    expect(isCardInHeroPool(akariCard, 'hero_mio')).toBe(false);
    const redGeneric = CARD_MAP['red_sweet_singer'];
    expect(isCardInHeroPool(redGeneric, 'hero_nagisa')).toBe(true);
    expect(isCardInHeroPool(redGeneric, 'hero_rinne')).toBe(false);
    for (const h of HEROES) {
      expect(isCardInHeroPool(CARD_MAP['white_trainee_rin'], h.id)).toBe(true);
    }
    // 蓝专属仅月城澪可用（原蓝色通用卡对她同样开放）
    expect(isCardInHeroPool(CARD_MAP['mio_lake_fairy'], 'hero_mio')).toBe(true);
    expect(isCardInHeroPool(CARD_MAP['mio_lake_fairy'], 'hero_nagisa')).toBe(false);
    expect(isCardInHeroPool(CARD_MAP['mio_tuning_fork'], 'hero_mio')).toBe(true);
    // 每位英雄的专属卡互不相同
    const exclusiveIds = new Set(CARDS.filter((c) => c.scope === 'character').map((c) => c.id));
    expect(exclusiveIds.size).toBe(41);
  });

  it('validateDeck：40 张、同名 ≤3、KEY ≤1、只能带本英雄卡池', () => {
    const legal = buildDemoDeck('hero_nagisa');
    expect(validateDeck('hero_nagisa', legal).ok).toBe(true);

    const short = legal.slice(0, 39);
    expect(validateDeck('hero_nagisa', short).errors.join()).toContain('正好 40 张');

    const illegalColor = [...legal.slice(0, 39), 'yellow_dancer_aoi'];
    expect(validateDeck('hero_nagisa', illegalColor).errors.join()).toContain('不在 和泉 渚 的可构筑卡池中');

    const otherExclusive = [...legal.slice(0, 39), 'mio_tuning_fork'];
    expect(validateDeck('hero_nagisa', otherExclusive).errors.join()).toContain('不在');

    const baseNoRin = legal.filter((id) => id !== 'white_trainee_rin');
    const overCopies = [
      ...baseNoRin.slice(0, 36),
      'white_trainee_rin',
      'white_trainee_rin',
      'white_trainee_rin',
      'white_trainee_rin',
    ];
    expect(overCopies).toHaveLength(40);
    expect(validateDeck('hero_nagisa', overCopies).errors.join()).toContain('最多带 3 张');

    const twoKeys = [...legal];
    const nonKeyIdx = twoKeys.findIndex((id) => !CARD_MAP[id].key);
    twoKeys[nonKeyIdx] = 'red_center_sayo';
    expect(twoKeys).toHaveLength(40);
    expect(validateDeck('hero_nagisa', twoKeys).errors.join()).toContain('最多带 1 张');

    expect(validateDeck('unknown_hero', legal).ok).toBe(false);
  });

  it('五套初始牌组都是合法 40 张；初始牌组函数保证每位英雄至少有一套', () => {
    const starters = starterDecks(1000);
    expect(starters).toHaveLength(5);
    for (const hero of HEROES) {
      const deck = starters.find((d) => d.heroId === hero.id)!;
      expect(deck.cards).toHaveLength(DECK_SIZE);
      expect(validateDeck(hero.id, deck.cards), hero.id).toEqual({ ok: true, errors: [] });
    }
  });

  it('构筑辅助：一键补全、同名合并、统计、主役卡、新建卡组', () => {
    const filled = completeDeck([], 'hero_nagisa');
    expect(filled).toHaveLength(40);
    expect(validateDeck('hero_nagisa', filled).ok).toBe(true);
    // 已有 1 张时补全仍遵守同名上限
    const partial = completeDeck(['akari_solo_spotlight'], 'hero_nagisa');
    expect(partial.filter((id) => id === 'akari_solo_spotlight').length).toBeLessThanOrEqual(3);
    expect(validateDeck('hero_nagisa', partial).ok).toBe(true);

    const grouped = groupDeck(['red_sweet_singer', 'red_sweet_singer', 'white_rehearsal']);
    expect(grouped.find((g) => g.card.id === 'red_sweet_singer')?.count).toBe(2);
    expect(grouped[0].card.type).toBe('character');

    const stats = deckStats(['red_sweet_singer', 'red_center_sayo', 'white_rehearsal', 'blue_tuning_room']);
    expect(stats).toMatchObject({ total: 4, character: 2, instant: 1, program: 1, field: 0, key: 1 });

    expect(deckAce(buildDemoDeck('hero_nagisa'))?.key).toBe(true);
    expect(deckAce([])).toBeNull();

    const decks = starterDecks();
    const created = createNewDeck(decks, 'hero_nagisa');
    expect(created.cards).toEqual([]);
    expect(created.heroId).toBe('hero_nagisa');
    expect(created.name).toContain('和泉 渚');
    expect(decks.some((d) => d.id === created.id)).toBe(false);
  });

  it('createGame 可以注入自选卡组；不合法的自定义卡组会抛错', () => {
    const deckA = [...buildDemoDeck('hero_nagisa')];
    deckA[deckA.length - 1] = 'white_stage_novice'; // 把最后一张中立牌换成另一张合法中立
    const deckB = [...buildDemoDeck('hero_rinne')];
    deckB[deckB.length - 1] = 'white_mc_chan';
    expect(validateDeck('hero_nagisa', deckA).ok).toBe(true);
    expect(validateDeck('hero_rinne', deckB).ok).toBe(true);

    const state = createGame(['hero_nagisa', 'hero_rinne'], 99, [deckA, deckB]);
    expect(heroOf(state, 0).id).toBe('hero_nagisa');
    expect(state.players[0].hand.length + state.players[0].deck.length).toBe(40);
    const all0 = [...state.players[0].hand, ...state.players[0].deck].map((c) => c.cardId);
    expect(all0.filter((id) => id === 'red_center_sayo')).toHaveLength(1);
    expect(all0.filter((id) => id === 'white_stage_novice')).toHaveLength(1);
    const all1 = [...state.players[1].hand, ...state.players[1].deck].map((c) => c.cardId);
    expect(all1.filter((id) => id === 'white_mc_chan')).toHaveLength(1);

    expect(() => createGame(['hero_nagisa', 'hero_mio'], 1, [buildDemoDeck('hero_nagisa').slice(0, 39), null])).toThrow(/卡组不合法/);
    expect(() =>
      createGame(['hero_nagisa', 'hero_mio'], 1, [
        buildDemoDeck('hero_nagisa'),
        [...buildDemoDeck('hero_mio').slice(0, 39), 'red_sweet_singer'],
      ]),
    ).toThrow(/卡组不合法/);
  });
});

// ───────────────────────── 白 · 中立新卡 ─────────────────────────

describe('M2 新卡：白 · 中立', () => {
  it('舞台新手·小春：1500/500 白板；灯光组·萤：守备登场抽 1，攻击登场不抽', () => {
    expect(CARD_MAP['white_stage_novice']).toMatchObject({ atk: 1500, def: 500, scope: 'neutral' });

    let state = blank();
    state.players[0].deck = [inst(state, 'white_rehearsal'), inst(state, 'white_rehearsal')];
    const crew = addHand(state, 'white_light_crew');
    state = expectOk(state, { type: 'SUMMON', handUid: crew.uid, slot: 0, position: 'defense' });
    expect(state.players[0].hand).toHaveLength(1);

    let s2 = blank();
    s2.players[0].deck = [inst(s2, 'white_rehearsal')];
    const crew2 = addHand(s2, 'white_light_crew');
    s2 = expectOk(s2, { type: 'SUMMON', handUid: crew2.uid, slot: 0, position: 'attack' });
    expect(s2.players[0].hand).toHaveLength(0);
  });

  it('串场 MC·小满：登场抽 1 张', () => {
    let state = blank();
    state.players[0].deck = [inst(state, 'white_rehearsal')];
    const mc = addHand(state, 'white_mc_chan');
    state = expectOk(state, { type: 'SUMMON', handUid: mc.uid, slot: 0, position: 'attack' });
    expect(state.players[0].hand).toHaveLength(1);
  });

  it('连番彩排：抽 1；有 2 个以上守备表示角色时再抽 1', () => {
    let state = blank();
    state.players[0].deck = [inst(state, 'white_rehearsal'), inst(state, 'white_rehearsal'), inst(state, 'white_rehearsal')];
    const s1 = addHand(state, 'white_double_rehearsal');
    state = expectOk(state, { type: 'CAST_SPELL', handUid: s1.uid });
    expect(state.players[0].hand).toHaveLength(1); // 没有守备角色：只抽 1 张

    let s2 = blank();
    s2.players[0].deck = [inst(s2, 'white_rehearsal'), inst(s2, 'white_rehearsal'), inst(s2, 'white_rehearsal')];
    customUnit(s2, 0, 0, 1000, 1000, 'defense');
    customUnit(s2, 0, 1, 1000, 1000, 'defense');
    const s3 = addHand(s2, 'white_double_rehearsal');
    s2 = expectOk(s2, { type: 'CAST_SPELL', handUid: s3.uid });
    expect(s2.players[0].hand).toHaveLength(2); // 2 个守备角色：再抽 1 张
  });

  it('造星计划（节目）：回合结束控制 3 个以上角色回复 500', () => {
    let state = blank();
    state.players[0].aura = 5000;
    const prog = addHand(state, 'white_star_maker');
    state = expectOk(state, { type: 'CAST_SPELL', handUid: prog.uid });
    putUnit(state, 0, 0, 'white_trainee_rin');
    putUnit(state, 0, 1, 'white_trainee_rin');
    state = cleanEndTurn(state);
    expect(state.players[0].aura).toBe(5000);

    let s2 = blank();
    s2.players[0].aura = 5000;
    const prog2 = addHand(s2, 'white_star_maker');
    s2 = expectOk(s2, { type: 'CAST_SPELL', handUid: prog2.uid });
    putUnit(s2, 0, 0, 'white_trainee_rin');
    putUnit(s2, 0, 1, 'white_trainee_rin');
    putUnit(s2, 0, 2, 'white_trainee_rin');
    s2 = cleanEndTurn(s2);
    expect(s2.players[0].aura).toBe(5500);
  });

  it('舞台装置：目标本回合舞台经验 +1000 并抽 1 张', () => {
    let state = blank();
    state.players[0].deck = [inst(state, 'white_rehearsal')];
    const u = putUnit(state, 0, 0, 'white_trainee_rin');
    const spell = addHand(state, 'white_stage_rig');
    state = expectOk(state, { type: 'CAST_SPELL', handUid: spell.uid });
    expect(state.pending?.candidates).toEqual([u.uid]);
    state = expectOk(state, { type: 'RESOLVE_PENDING', uid: u.uid });
    expect(defOf(state.players[0].units[0]!)).toBe(2000);
    expect(state.players[0].hand).toHaveLength(1);
  });

  it('庆典舞台（场地）：回合结束若本回合进行过常规登场回复 500', () => {
    let state = blank();
    state.players[0].aura = 5000;
    const field = addHand(state, 'white_gala_stage');
    state = expectOk(state, { type: 'CAST_SPELL', handUid: field.uid });
    state = cleanEndTurn(state);
    expect(state.players[0].aura).toBe(5000); // 只放了场地、没登场

    let s2 = blank();
    s2.players[0].aura = 5000;
    const field2 = addHand(s2, 'white_gala_stage');
    s2 = expectOk(s2, { type: 'CAST_SPELL', handUid: field2.uid });
    const unit = addHand(s2, 'white_trainee_rin');
    s2 = expectOk(s2, { type: 'SUMMON', handUid: unit.uid, slot: 0, position: 'attack' });
    s2 = cleanEndTurn(s2);
    expect(s2.players[0].aura).toBe(5500);
  });
});

// ───────────────────────── 桃 ─────────────────────────

describe('M2 新卡：桃', () => {
  it('应援团·咲：场上有带喝彩标记的角色才抽 1', () => {
    let state = blank();
    state.players[0].deck = [inst(state, 'white_rehearsal')];
    const squad = addHand(state, 'red_cheer_squad');
    state = expectOk(state, { type: 'SUMMON', handUid: squad.uid, slot: 0, position: 'defense' });
    expect(state.players[0].hand).toHaveLength(0);

    let s2 = blank();
    s2.players[0].deck = [inst(s2, 'white_rehearsal')];
    putUnit(s2, 0, 0, 'white_trainee_rin', { marks: 1 });
    const squad2 = addHand(s2, 'red_cheer_squad');
    s2 = expectOk(s2, { type: 'SUMMON', handUid: squad2.uid, slot: 1, position: 'defense' });
    expect(s2.players[0].hand).toHaveLength(1);
  });

  it('心跳节拍：回复 500 并给 1 个友方舞台能力 +500；没有角色时也能发动', () => {
    let state = blank();
    state.players[0].aura = 6000;
    const u = putUnit(state, 0, 0, 'white_trainee_rin');
    const spell = addHand(state, 'red_heartbeat');
    state = expectOk(state, { type: 'CAST_SPELL', handUid: spell.uid });
    expect(state.players[0].aura).toBe(6500);
    expect(state.pending?.candidates).toEqual([u.uid]);
    state = expectOk(state, { type: 'RESOLVE_PENDING', uid: u.uid });
    expect(atkOf(state.players[0].units[0]!)).toBe(1500);

    let s2 = blank();
    s2.players[0].aura = 6000;
    const spell2 = addHand(s2, 'red_heartbeat');
    s2 = expectOk(s2, { type: 'CAST_SPELL', handUid: spell2.uid });
    expect(s2.players[0].aura).toBe(6500);
    expect(s2.pending).toBeNull();
  });

  it('彩带舞台（节目）：回合结束有带 2 枚标记的角色抽 1', () => {
    let state = blank();
    state.players[0].deck = [inst(state, 'white_rehearsal')];
    const prog = addHand(state, 'red_ribbon_stage');
    state = expectOk(state, { type: 'CAST_SPELL', handUid: prog.uid });
    putUnit(state, 0, 0, 'white_trainee_rin', { marks: 2 });
    state = cleanEndTurn(state);
    expect(state.players[0].hand).toHaveLength(1);
  });

  it('灯·聚光独唱：登场给自己 1 枚喝彩标记', () => {
    let state = blank('hero_nagisa');
    const card = addHand(state, 'akari_solo_spotlight');
    state = expectOk(state, { type: 'SUMMON', handUid: card.uid, slot: 0, position: 'attack' });
    expect(state.players[0].units[0]?.marks).toBe(1);
    expect(atkOf(state.players[0].units[0]!)).toBe(2000);
  });

  it('灯·甜心安可：需要 2 枚标记的角色；本回合额外攻击 1 次且舞台能力 +500', () => {
    let state = blank('hero_nagisa');
    const noMark = putUnit(state, 0, 0, 'white_trainee_rin', { marks: 1 });
    const spell = addHand(state, 'akari_sweet_encore');
    expect(getSpellCastError(state, spell.uid)).toContain('没有带 2 枚喝彩标记');

    let s2 = blank('hero_nagisa');
    const u = putUnit(s2, 0, 0, 'white_trainee_rin', { marks: 2 });
    const spell2 = addHand(s2, 'akari_sweet_encore');
    s2 = expectOk(s2, { type: 'CAST_SPELL', handUid: spell2.uid });
    expect(s2.pending?.candidates).toEqual([u.uid]);
    s2 = expectOk(s2, { type: 'RESOLVE_PENDING', uid: u.uid });
    const unit = s2.players[0].units[0]!;
    expect(unit.extraAttacks).toBe(1);
    expect(atkOf(unit)).toBe(1000 + 1000 + 500); // 白板 1000 + 2 枚标记 1000 + 法术 500
    void noMark;
  });

  it('灯·心跳舞台（场地）：喝彩标记达到 2 枚时抽 1 张（每回合 1 次）', () => {
    let state = blank('hero_nagisa');
    state.players[0].deck = [inst(state, 'white_rehearsal'), inst(state, 'white_rehearsal')];
    const field = addHand(state, 'akari_heart_stage');
    state = expectOk(state, { type: 'CAST_SPELL', handUid: field.uid });
    const u = putUnit(state, 0, 0, 'white_trainee_rin', { marks: 1 });

    // 满心应援：为 u 放置第 2 枚标记，触发场地抽 1
    const cheer1 = addHand(state, 'red_full_cheer');
    state = expectOk(state, { type: 'CAST_SPELL', handUid: cheer1.uid });
    state = expectOk(state, { type: 'RESOLVE_PENDING', uid: u.uid });
    expect(state.players[0].units[0]?.marks).toBe(2);
    expect(state.players[0].hand).toHaveLength(1);
    expect(state.players[0].fieldUsedThisTurn).toBe(true);

    // 同一回合再让另一个角色达到 2 枚：不再抽牌
    const cheer2 = addHand(state, 'red_full_cheer'); // 手牌 2 张
    const u2 = putUnit(state, 0, 1, 'red_cheer_leader', { marks: 1 });
    state = expectOk(state, { type: 'CAST_SPELL', handUid: cheer2.uid });
    state = expectOk(state, { type: 'RESOLVE_PENDING', uid: u2.uid });
    expect(state.players[0].units[1]?.marks).toBe(2);
    expect(state.players[0].hand).toHaveLength(1); // 施放消耗 1 张，没有再抽
  });

  it('灯·最初的舞台：场上有带标记的角色时登场回复 1000', () => {
    let state = blank('hero_nagisa');
    state.players[0].aura = 6000;
    putUnit(state, 0, 0, 'white_trainee_rin', { marks: 1 });
    const card = addHand(state, 'akari_first_live');
    state = expectOk(state, { type: 'SUMMON', handUid: card.uid, slot: 1, position: 'attack' });
    expect(state.players[0].aura).toBe(7000);

    let s2 = blank('hero_nagisa');
    s2.players[0].aura = 6000;
    const card2 = addHand(s2, 'akari_first_live');
    s2 = expectOk(s2, { type: 'SUMMON', handUid: card2.uid, slot: 0, position: 'attack' });
    expect(s2.players[0].aura).toBe(6000);
  });
});

// ───────────────────────── 橙 ─────────────────────────

describe('M2 新卡：橙', () => {
  it('跃动舞者·小步：速演；本回合有其他角色攻击过才抽 1', () => {
    let state = blank('hero_rinne');
    state.players[0].deck = [inst(state, 'white_rehearsal')];
    const dancer = addHand(state, 'yellow_step_dancer');
    state = expectOk(state, { type: 'SUMMON', handUid: dancer.uid, slot: 0, position: 'attack' });
    expect(state.players[0].hand).toHaveLength(0);
    expect(state.players[0].units[0]?.keywords).toContain('haste');

    let s2 = blank('hero_rinne');
    s2.players[0].deck = [inst(s2, 'white_rehearsal')];
    putUnit(s2, 0, 0, 'white_trainee_rin', { attacksUsed: 1 });
    const dancer2 = addHand(s2, 'yellow_step_dancer');
    s2 = expectOk(s2, { type: 'SUMMON', handUid: dancer2.uid, slot: 1, position: 'attack' });
    expect(s2.players[0].hand).toHaveLength(1);
  });

  it('安可节拍：目标本回合舞台能力 +500 且可额外攻击 1 次', () => {
    let state = blank('hero_rinne');
    const u = putUnit(state, 0, 0, 'white_trainee_rin');
    const spell = addHand(state, 'yellow_encore_beat');
    state = expectOk(state, { type: 'CAST_SPELL', handUid: spell.uid });
    state = expectOk(state, { type: 'RESOLVE_PENDING', uid: u.uid });
    const unit = state.players[0].units[0]!;
    expect(unit.extraAttacks).toBe(1);
    expect(atkOf(unit)).toBe(1500);
  });

  it('余韵舞台（节目）：回合结束本回合有角色攻击过就抽 1', () => {
    let state = blank('hero_rinne');
    state.players[0].deck = [inst(state, 'white_rehearsal')];
    const prog = addHand(state, 'yellow_afterglow');
    state = expectOk(state, { type: 'CAST_SPELL', handUid: prog.uid });
    const u = putUnit(state, 0, 0, 'white_trainee_rin', { attacksUsed: 1 });
    state = cleanEndTurn(state);
    expect(state.players[0].hand).toHaveLength(1);
    expect(u.attacksUsed).toBe(1);
  });

  it('律·开场舞：速演 + 登场召唤 1 个荧光棒', () => {
    let state = blank('hero_rinne');
    const card = addHand(state, 'ritsu_opening_dance');
    state = expectOk(state, { type: 'SUMMON', handUid: card.uid, slot: 0, position: 'attack' });
    expect(state.players[0].units[0]?.keywords).toContain('haste');
    const tokens = unitsOf(state, 0).filter((u) => u.isToken);
    expect(tokens).toHaveLength(1);
    expect(tokens[0]).toMatchObject({ name: '荧光棒', baseAtk: 0, baseDef: 500, position: 'defense' });
  });

  it('律·二段安可：任意友方可额外攻击 1 次；速演角色再 +500 舞台能力', () => {
    let state = blank('hero_rinne');
    const normal = putUnit(state, 0, 0, 'white_trainee_rin');
    putUnit(state, 0, 1, 'yellow_step_dancer');
    const spell = addHand(state, 'ritsu_double_encore');
    state = expectOk(state, { type: 'CAST_SPELL', handUid: spell.uid });
    state = expectOk(state, { type: 'RESOLVE_PENDING', uid: normal.uid });
    expect(state.players[0].units[0]?.extraAttacks).toBe(1);
    expect(atkOf(state.players[0].units[0]!)).toBe(1000);

    const hasteUid = state.players[0].units[1]!.uid;
    const spell2 = addHand(state, 'ritsu_double_encore');
    state = expectOk(state, { type: 'CAST_SPELL', handUid: spell2.uid });
    state = expectOk(state, { type: 'RESOLVE_PENDING', uid: hasteUid });
    expect(state.players[0].units[1]?.extraAttacks).toBe(1);
    expect(atkOf(state.players[0].units[1]!)).toBe(1500);
  });

  it('律·人浪：召唤最多 2 个荧光棒；场上 3 个以上聚光角色时抽 1', () => {
    let state = blank('hero_rinne');
    state.players[0].deck = [inst(state, 'white_rehearsal')];
    const spell = addHand(state, 'ritsu_wave');
    state = expectOk(state, { type: 'CAST_SPELL', handUid: spell.uid });
    expect(unitsOf(state, 0).filter((u) => u.name === '荧光棒')).toHaveLength(2);
    expect(state.players[0].hand).toHaveLength(0); // 只有 2 个聚光，不抽

    let s2 = blank('hero_rinne');
    s2.players[0].deck = [inst(s2, 'white_rehearsal')];
    putUnit(s2, 0, 0, 'white_trainee_rin', { keywords: ['spotlight'] });
    const spell2 = addHand(s2, 'ritsu_wave');
    s2 = expectOk(s2, { type: 'CAST_SPELL', handUid: spell2.uid });
    expect(unitsOf(s2, 0)).toHaveLength(3);
    expect(s2.players[0].hand).toHaveLength(1);

    // 满场不能发动
    let s3 = blank('hero_rinne');
    for (let i = 0; i < 4; i++) customUnit(s3, 0, i, 1000, 1000);
    const spell3 = addHand(s3, 'ritsu_wave');
    expect(getSpellCastError(s3, spell3.uid)).toContain('角色位已满');
  });

  it('律·全场焦点（场地）：双方场上的速演与快闪角色每次攻击时本回合舞台能力 +1000', () => {
    let state = blank('hero_rinne');
    const field = addHand(state, 'ritsu_center_stage');
    state = expectOk(state, { type: 'CAST_SPELL', handUid: field.uid });
    const a = putUnit(state, 0, 0, 'yellow_step_dancer', { enteredTurn: 0 });
    const b = putUnit(state, 0, 1, 'yellow_step_dancer', { enteredTurn: 0 });
    const normal = putUnit(state, 0, 2, 'white_trainee_rin', { enteredTurn: 0 });
    const flasher = putUnit(state, 0, 3, 'white_trainee_rin', { enteredTurn: 0, keywords: ['flash'] });

    state = expectOk(state, { type: 'DECLARE_ATTACK', attackerUid: a.uid, targetHero: true });
    expect(state.players[1].aura).toBe(MAX_AURA - 2000);
    state = expectOk(state, { type: 'DECLARE_ATTACK', attackerUid: b.uid, targetHero: true });
    expect(state.players[1].aura).toBe(MAX_AURA - 4000);
    state = expectOk(state, { type: 'DECLARE_ATTACK', attackerUid: flasher.uid, targetHero: true });
    expect(state.players[1].aura).toBe(MAX_AURA - 4000 - (atkOf(flasher) + 1000));
    const beforeNormal = state.players[1].aura;
    state = expectOk(state, { type: 'DECLARE_ATTACK', attackerUid: normal.uid, targetHero: true });
    expect(beforeNormal - state.players[1].aura).toBe(atkOf(normal));

    state.players[1].aura = MAX_AURA; // 回满对手气场避免前四刀打空导致溢出截断
    state.players[0].field = null;
    state.players[1].field = { uid: 'foe-ritsu', cardId: 'ritsu_center_stage', owner: 1 };
    const aInState = state.players[0].units[0]!;
    aInState.attacksUsed = 0;
    aInState.tempAtk = 0;
    const aBase = atkOf(aInState);
    const beforeFoe = state.players[1].aura;
    state = expectOk(state, { type: 'DECLARE_ATTACK', attackerUid: aInState.uid, targetHero: true });
    expect(beforeFoe - state.players[1].aura).toBe(aBase + 1000);
  });
});

// ───────────────────────── 苍 ─────────────────────────

describe('M2 新卡：苍', () => {
  it('伴奏者·诗织：控制其他守备表示角色才抽 1', () => {
    let state = blank('hero_mio');
    state.players[0].deck = [inst(state, 'white_rehearsal')];
    const card = addHand(state, 'blue_accompanist_shiori');
    state = expectOk(state, { type: 'SUMMON', handUid: card.uid, slot: 0, position: 'defense' });
    expect(state.players[0].hand).toHaveLength(0);

    let s2 = blank('hero_mio');
    s2.players[0].deck = [inst(s2, 'white_rehearsal')];
    customUnit(s2, 0, 0, 500, 2000, 'defense');
    const card2 = addHand(s2, 'blue_accompanist_shiori');
    s2 = expectOk(s2, { type: 'SUMMON', handUid: card2.uid, slot: 1, position: 'defense' });
    expect(s2.players[0].hand).toHaveLength(1);
  });

  it('冷静判断：使敌方攻击表示角色休止并抽 1；不能选守备表示', () => {
    let state = blank('hero_mio');
    state.players[0].deck = [inst(state, 'white_rehearsal')];
    const atkUnit = putUnit(state, 1, 0, 'white_trainee_rin', { position: 'attack' });
    putUnit(state, 1, 1, 'white_trainee_rin', { position: 'defense' });
    const spell = addHand(state, 'blue_cool_judgment');
    state = expectOk(state, { type: 'CAST_SPELL', handUid: spell.uid });
    expect(state.pending?.candidates).toEqual([atkUnit.uid]);
    state = expectOk(state, { type: 'RESOLVE_PENDING', uid: atkUnit.uid });
    expect(state.players[0].hand).toHaveLength(1);
    state.active = 1;
    expect(getAttackerError(state, atkUnit.uid)).toContain('休止');

    // 只有守备表示敌人时不能发动
    let s2 = blank('hero_mio');
    putUnit(s2, 1, 0, 'white_trainee_rin', { position: 'defense' });
    const spell2 = addHand(s2, 'blue_cool_judgment');
    expect(getSpellCastError(s2, spell2.uid)).toContain('没有攻击表示');
  });

  it('苍之美学（节目）：回合结束控制 2 个以上守备表示角色抽 1', () => {
    let state = blank('hero_mio');
    state.players[0].deck = [inst(state, 'white_rehearsal')];
    const prog = addHand(state, 'blue_cool_style');
    state = expectOk(state, { type: 'CAST_SPELL', handUid: prog.uid });
    customUnit(state, 0, 0, 500, 2000, 'defense');
    customUnit(state, 0, 1, 500, 2000, 'defense');
    state = cleanEndTurn(state);
    expect(state.players[0].hand).toHaveLength(1);
  });

  it('澪·音叉：登场查看牌库顶 2 张，选 1 加入手牌，另 1 置于牌库底', () => {
    let state = blank('hero_mio');
    state.players[0].deck = [inst(state, 'white_rehearsal'), inst(state, 'white_encore_call'), inst(state, 'white_trainee_rin')];
    const card = addHand(state, 'mio_tuning_fork');
    state = expectOk(state, { type: 'SUMMON', handUid: card.uid, slot: 0, position: 'defense' });
    expect(state.pending?.kind).toBe('pick_top2');
    const top = state.pending!.candidates;
    expect(top).toHaveLength(2);
    state = expectOk(state, { type: 'RESOLVE_PENDING', uid: top[0] });
    expect(state.players[0].hand.map((c) => c.cardId)).toEqual(['white_rehearsal']);
    expect(state.players[0].deck.map((c) => c.cardId)).toEqual(['white_trainee_rin', 'white_encore_call']);
  });

  it('澪·冷静谢幕：破坏守备表示敌人；控制 2 个以上守备表示角色抽 1', () => {
    let state = blank('hero_mio');
    state.players[0].deck = [inst(state, 'white_rehearsal')];
    const enemy = putUnit(state, 1, 0, 'white_trainee_rin', { position: 'defense' });
    customUnit(state, 0, 0, 500, 2000, 'defense');
    customUnit(state, 0, 1, 500, 2000, 'defense');
    const spell = addHand(state, 'mio_cool_encore');
    state = expectOk(state, { type: 'CAST_SPELL', handUid: spell.uid });
    expect(state.pending?.candidates).toEqual([enemy.uid]);
    state = expectOk(state, { type: 'RESOLVE_PENDING', uid: enemy.uid });
    expect(state.players[1].units[0]).toBeNull();
    expect(state.players[0].hand).toHaveLength(1);

    let s2 = blank('hero_mio');
    s2.players[0].deck = [inst(s2, 'white_rehearsal')];
    const enemy2 = putUnit(s2, 1, 0, 'white_trainee_rin', { position: 'defense' });
    const spell2 = addHand(s2, 'mio_cool_encore');
    s2 = expectOk(s2, { type: 'CAST_SPELL', handUid: spell2.uid });
    s2 = expectOk(s2, { type: 'RESOLVE_PENDING', uid: enemy2.uid });
    expect(s2.players[1].units[0]).toBeNull();
    expect(s2.players[0].hand).toHaveLength(0);
  });

  it('澪·双人键盘：控制其他守备表示角色时登场本回合舞台经验 +1000', () => {
    let state = blank('hero_mio');
    customUnit(state, 0, 0, 500, 2000, 'defense');
    const card = addHand(state, 'mio_keyboard_duo');
    state = expectOk(state, { type: 'SUMMON', handUid: card.uid, slot: 1, position: 'defense' });
    expect(defOf(state.players[0].units[1]!)).toBe(2500);

    let s2 = blank('hero_mio');
    const card2 = addHand(s2, 'mio_keyboard_duo');
    s2 = expectOk(s2, { type: 'SUMMON', handUid: card2.uid, slot: 0, position: 'defense' });
    expect(defOf(s2.players[0].units[0]!)).toBe(1500);
  });

  it('澪·练习曲（节目）：回合结束控制 3 个以上守备表示角色回复 1000', () => {
    let state = blank('hero_mio');
    state.players[0].aura = 5000;
    const prog = addHand(state, 'mio_etude');
    state = expectOk(state, { type: 'CAST_SPELL', handUid: prog.uid });
    for (let i = 0; i < 3; i++) customUnit(state, 0, i, 500, 2000, 'defense');
    state = cleanEndTurn(state);
    expect(state.players[0].aura).toBe(6000);
  });
});

// ───────────────────────── 堇 ─────────────────────────

describe('M2 新卡：堇', () => {
  it('替角·雫：后台有卡时登场抽 1', () => {
    let state = blank('hero_kihou');
    state.players[0].deck = [inst(state, 'white_rehearsal')];
    const card = addHand(state, 'purple_standin_shizuku');
    state = expectOk(state, { type: 'SUMMON', handUid: card.uid, slot: 0, position: 'defense' });
    expect(state.players[0].hand).toHaveLength(0);

    let s2 = blank('hero_kihou');
    s2.players[0].deck = [inst(s2, 'white_rehearsal')];
    s2.players[0].backstage.push(inst(s2, 'white_rehearsal'));
    const card2 = addHand(s2, 'purple_standin_shizuku');
    s2 = expectOk(s2, { type: 'SUMMON', handUid: card2.uid, slot: 0, position: 'defense' });
    expect(s2.players[0].hand).toHaveLength(1);
  });

  it('幕后换场：将友方角色送入后台（非破坏，不触发谢幕）并抽 1', () => {
    let state = blank('hero_kihou');
    state.players[0].deck = [inst(state, 'white_rehearsal'), inst(state, 'white_rehearsal')];
    const harmony = putUnit(state, 0, 0, 'blue_harmony_cheng'); // 谢幕：抽 1
    const spell = addHand(state, 'purple_curtain_swap');
    state = expectOk(state, { type: 'CAST_SPELL', handUid: spell.uid });
    expect(state.pending?.candidates).toEqual([harmony.uid]);
    state = expectOk(state, { type: 'RESOLVE_PENDING', uid: harmony.uid });
    expect(state.players[0].units[0]).toBeNull();
    expect(state.players[0].backstage.map((c) => c.cardId)).toContain('blue_harmony_cheng');
    expect(state.players[0].hand).toHaveLength(1); // 只有法术的抽 1，没有谢幕抽牌
  });

  it('交接回响（节目）：本回合第一次交接后额外获得 1 次召唤机会（不抽牌）；第二次交接不再获得', () => {
    let state = blank('hero_kihou');
    state.players[0].deck = [inst(state, 'white_rehearsal'), inst(state, 'white_rehearsal')];
    const prog = addHand(state, 'purple_relay_echo');
    state = expectOk(state, { type: 'CAST_SPELL', handUid: prog.uid });
    expect(state.players[0].hand).toHaveLength(0);

    const plain = addHand(state, 'purple_standin_shizuku');
    state = expectOk(state, { type: 'SUMMON', handUid: plain.uid, slot: 0, position: 'defense' });
    expect(state.players[0].extraSummonsLeft).toBe(0);
    expect(state.players[0].hand).toHaveLength(0);

    // 第一次交接（交接本身占用 1 次登场额度，随后回响额外赠送 1 次 extraSummonsLeft）
    state.players[0].normalSummonUsed = false;
    const f1 = putUnit(state, 0, 1, 'white_trainee_rin');
    const f2 = putUnit(state, 0, 3, 'white_trainee_rin');
    const key = addHand(state, 'purple_finale_witch');
    state = expectOk(state, { type: 'SUMMON', handUid: key.uid, slot: 2, position: 'attack', relayUids: [f1.uid, f2.uid] });
    expect(state.pending).toBeNull();
    expect(state.players[0].normalSummonUsed).toBe(true);
    expect(state.players[0].extraSummonsLeft).toBe(1);
    expect(state.players[0].hand).toHaveLength(0);

    // 用掉这次额外召唤（slot 1 已被交接腾空）
    const extra = addHand(state, 'white_trainee_rin');
    state = expectOk(state, { type: 'SUMMON', handUid: extra.uid, slot: 1, position: 'attack' });
    expect(state.players[0].extraSummonsLeft).toBe(0);

    // 本回合第二次交接：不再触发回响赠送（即便重置常规登场额度让本次交接登场，交接后额外次数仍为 0）
    state.players[0].normalSummonUsed = false;
    const f3 = putUnit(state, 0, 3, 'white_trainee_rin');
    const key2 = addHand(state, 'purple_finale_witch');
    state = expectOk(state, { type: 'SUMMON', handUid: key2.uid, slot: 1, position: 'attack', relayUids: [extra.uid, f3.uid] });
    expect(state.players[0].extraSummonsLeft).toBe(0);
  });

  it('夜·假面怪演：登场从后台随机将 1 张卡（含法术/角色）加入手牌', () => {
    let state = blank('hero_kihou');
    state.players[0].backstage.push(inst(state, 'white_rehearsal'));
    const card = addHand(state, 'yoru_masked_act');
    state = expectOk(state, { type: 'SUMMON', handUid: card.uid, slot: 0, position: 'attack' });
    expect(state.players[0].backstage).toHaveLength(0);
    expect(state.players[0].hand.map((c) => c.cardId)).toEqual(['white_rehearsal']);
  });

  it('夜·秘密剧本：支付 500 气场，从后台将 1 张法术卡加入手牌（不含自身）', () => {
    let state = blank('hero_kihou');
    state.players[0].backstage.push(inst(state, 'white_rehearsal'), inst(state, 'white_trainee_rin'));
    const spell = addHand(state, 'yoru_secret_script');
    state = expectOk(state, { type: 'CAST_SPELL', handUid: spell.uid });
    expect(state.players[0].aura).toBe(7500);
    expect(state.pending?.kind).toBe('select_backstage_spell');
    const candidates = state.pending!.candidates;
    expect(candidates).toHaveLength(1);
    state = expectOk(state, { type: 'RESOLVE_PENDING', uid: candidates[0] });
    expect(state.players[0].hand.map((c) => c.cardId)).toEqual(['white_rehearsal']);
    expect(state.players[0].backstage.map((c) => c.cardId)).toEqual(['white_trainee_rin', 'yoru_secret_script']);

    // 后台只有法术时，不能把刚施放的自己捞回来：后台为空 → 不能发动
    let s2 = blank('hero_kihou');
    const spell2 = addHand(s2, 'yoru_secret_script');
    expect(getSpellCastError(s2, spell2.uid)).toContain('后台没有法术卡');
    // 气场不足
    let s3 = blank('hero_kihou');
    s3.players[0].aura = 500;
    s3.players[0].backstage.push(inst(s3, 'white_rehearsal'));
    const spell3 = addHand(s3, 'yoru_secret_script');
    expect(getSpellCastError(s3, spell3.uid)).toContain('气场不足');
  });

  it('夜·幕后之手：回合结束后台有 3 张以上卡回复 500', () => {
    let state = blank('hero_kihou');
    state.players[0].aura = 5000;
    putUnit(state, 0, 0, 'yoru_backstage_fingers');
    state.players[0].backstage.push(
      inst(state, 'white_rehearsal'),
      inst(state, 'white_rehearsal'),
      inst(state, 'white_rehearsal'),
    );
    state = cleanEndTurn(state);
    expect(state.players[0].aura).toBe(5500);

    let s2 = blank('hero_kihou');
    s2.players[0].aura = 5000;
    putUnit(s2, 0, 0, 'yoru_backstage_fingers');
    s2.players[0].backstage.push(inst(s2, 'white_rehearsal'), inst(s2, 'white_rehearsal'));
    s2 = cleanEndTurn(s2);
    expect(s2.players[0].aura).toBe(5000);
  });

  it('夜·谢幕退场：将敌方守备表示角色送回其持有者后台（非破坏）并抽 1', () => {
    let state = blank('hero_kihou');
    state.players[0].deck = [inst(state, 'white_rehearsal')];
    const enemy = putUnit(state, 1, 0, 'blue_harmony_cheng', { position: 'defense' });
    const token = putUnit(state, 1, 1, 'white_trainee_rin', { position: 'defense', isToken: true });
    const spell = addHand(state, 'yoru_curtain_call');
    state = expectOk(state, { type: 'CAST_SPELL', handUid: spell.uid });
    expect(state.pending?.candidates.sort()).toEqual([enemy.uid, token.uid].sort());
    state = expectOk(state, { type: 'RESOLVE_PENDING', uid: enemy.uid });
    expect(state.players[1].units[0]).toBeNull();
    expect(state.players[1].backstage.map((c) => c.cardId)).toContain('blue_harmony_cheng');
    expect(state.players[0].hand).toHaveLength(1);

    // 敌方只有攻击表示角色时不能发动
    let s2 = blank('hero_kihou');
    putUnit(s2, 1, 0, 'white_trainee_rin', { position: 'attack' });
    const spell2 = addHand(s2, 'yoru_curtain_call');
    expect(getSpellCastError(s2, spell2.uid)).toContain('没有守备表示');
  });
});

// ───────────────────────── 英雄技能与基础规则回归 ─────────────────────────

describe('M2 回归：英雄技能与牌组', () => {
  it('英雄技能无费用每回合 1 次；月城澪 · 月下低语：抽 1 张，再选择 1 张手牌弃置进入后台', () => {
    let state = blank('hero_mio');
    const keep = addHand(state, 'white_trainee_rin');
    state.players[0].deck = [inst(state, 'white_rehearsal'), inst(state, 'white_backstage_staff')];
    state = expectOk(state, { type: 'USE_HERO_SKILL' });
    expect(state.players[0].heroSkillUsed).toBe(true);
    expect(state.players[0].hand.map((c) => c.cardId)).toEqual(['white_trainee_rin', 'white_rehearsal']);
    expect(state.pending?.kind).toBe('select_hand_discard');
    const drawn = state.players[0].hand[1];
    state = expectOk(state, { type: 'RESOLVE_PENDING', uid: drawn.uid });
    expect(state.players[0].hand.map((c) => c.uid)).toEqual([keep.uid]);
    expect(state.players[0].backstage.map((c) => c.cardId)).toEqual(['white_rehearsal']);
    expect(getHeroSkillError(state)).toContain('已经使用过');
  });

  it('常规登场每回合 1 次：交接登场占额度，普通登场同回合会被拒绝', () => {
    let state = blank('hero_kihou');
    const fodder = putUnit(state, 0, 0, 'white_trainee_rin');
    const fodder2 = putUnit(state, 0, 2, 'white_trainee_rin');
    const key = addHand(state, 'purple_finale_witch');
    state = expectOk(state, { type: 'SUMMON', handUid: key.uid, slot: 1, position: 'attack', relayUids: [fodder.uid, fodder2.uid] });
    const plain = addHand(state, 'white_trainee_rin');
    const err = getSummonError(state, plain.uid, 3, 'attack');
    expect(err).toContain('常规登场');
  });
});

describe('原创版 IP 纯净性与组合标记回归（I=We / illumination STARS 已剔除）', () => {
  it('I=We 与 illumination STARS 不再存在于原创版卡池 / 组合标记 / 构筑池', () => {
    expect(CARD_MAP['i_we']).toBeUndefined();
    expect(CARDS.some((c) => c.name === 'I=We')).toBe(false);
    expect(CARDS.some((c) => String(c.unitTag) === 'illumination STARS')).toBe(false);
    expect((UNIT_META as Record<string, unknown>)['illumination STARS']).toBeUndefined();
    for (const card of CARDS) {
      for (const name of ['樱木真乃', '风野灯织', '八宫巡']) {
        expect(card.text.includes(name), `${card.id} 文本不应引用 ${name}`).toBe(false);
      }
    }
  });

  it('组合标记校验机制对 unsettled weather 仍正常生效，普通中立卡不受限制', () => {
    expect(scopeLabel(CARD_MAP['neutral_agency_leisure'])).toBe('中立 · unsettled weather');
    expect(isCardInHeroPool(CARD_MAP['neutral_agency_leisure'], 'hero_nagisa')).toBe(true);
    expect(isCardInHeroPool(CARD_MAP['neutral_agency_leisure'], 'hero_mio')).toBe(false);
    for (const hero of HEROES) {
      expect(isCardInHeroPool(CARD_MAP['white_trainee_rin'], hero.id)).toBe(true);
    }
    const bad = validateDeck('hero_mio', [...buildDemoDeck('hero_mio').slice(0, 39), 'neutral_agency_leisure']);
    expect(bad.ok).toBe(false);
    expect(bad.errors.join()).toContain('组合标记「unsettled weather」');
  });
});

// ───────────────────────── 堇 · 神宫寺其方与雾气指示物 ─────────────────────────

describe('堇 神宫寺其方：雾气指示物与专属卡', () => {
  it('不易的安静夜晚：UR KEY 即兴；检索紫色角色卡，神宫寺其方追加 2 层雾气；使用后从游戏中除外', () => {
    const def = CARD_MAP['kihou_quiet_night'];
    expect(def).toMatchObject({
      name: '不易的安静夜晚',
      color: 'purple',
      scope: 'character',
      heroId: 'hero_kihou',
      type: 'instant',
      rarity: 'UR',
      key: true,
    });
    let state = blank('hero_kihou');
    const kihouChar = inst(state, 'kihou_sakura_path');
    const generic = inst(state, 'purple_standin_shizuku');
    const redChar = inst(state, 'red_sweet_singer');
    state.players[0].deck = [kihouChar, generic, redChar];
    const spell = addHand(state, 'kihou_quiet_night');
    state = expectOk(state, { type: 'CAST_SPELL', handUid: spell.uid });
    expect(state.players[0].banished.map((c) => c.uid)).toEqual([spell.uid]);
    expect(state.players[0].backstage.some((c) => c.uid === spell.uid)).toBe(false);
    expect(state.pending?.kind).toBe('select_deck');
    expect(state.pending?.candidates.sort()).toEqual([kihouChar.uid, generic.uid].sort());
    // 非法目标（非紫色）被拒绝
    expect(applyAction(state, { type: 'RESOLVE_PENDING', uid: redChar.uid }).ok).toBe(false);
    state = expectOk(state, { type: 'RESOLVE_PENDING', uid: kihouChar.uid });
    expect(state.players[0].hand.map((c) => c.cardId)).toEqual(['kihou_sakura_path']);
    expect(state.players[1].fog).toBe(2);

    // 加入的是非神宫寺其方的紫色角色：不加雾气，仍进入除外区
    let s2 = blank('hero_kihou');
    const g2 = inst(s2, 'purple_standin_shizuku');
    s2.players[0].deck = [g2];
    const sp2 = addHand(s2, 'kihou_quiet_night');
    s2 = expectOk(s2, { type: 'CAST_SPELL', handUid: sp2.uid });
    s2 = expectOk(s2, { type: 'RESOLVE_PENDING', uid: g2.uid });
    expect(s2.players[0].hand.map((c) => c.cardId)).toEqual(['purple_standin_shizuku']);
    expect(s2.players[1].fog).toBe(0);
    expect(s2.players[0].banished.some((c) => c.uid === sp2.uid)).toBe(true);

    // 卡组没有紫色角色卡时不能施放
    const s3 = blank('hero_kihou');
    s3.players[0].deck = [inst(s3, 'white_trainee_rin')];
    const sp3 = addHand(s3, 'kihou_quiet_night');
    expect(getSpellCastError(s3, sp3.uid)).toContain('紫色角色卡');
  });

  it('淡出的谢幕：将所有我方场上角色卡送入后台；每送入 1 张，敌方 +1 雾气并回复自身 200 气场（上限 8000）', () => {
    let state = blank('hero_kihou');
    state.players[0].aura = 7800;
    const a = putUnit(state, 0, 0, 'kihou_fog_moon');
    const b = putUnit(state, 0, 1, 'white_trainee_rin');
    const token = putUnit(state, 0, 2, 'white_trainee_rin', { isToken: true });
    const spell = addHand(state, 'kihou_fading_curtain');
    state = expectOk(state, { type: 'CAST_SPELL', handUid: spell.uid });
    expect(state.pending).toBeNull();
    expect(state.players[0].units.every((u) => u === null)).toBe(true);
    expect(
      state.players[0].backstage
        .filter((c) => c.cardId !== 'kihou_fading_curtain')
        .map((c) => c.uid)
        .sort(),
    ).toEqual([a.uid, b.uid].sort());
    expect(state.players[0].backstage.some((c) => c.uid === token.uid)).toBe(false);
    expect(state.players[1].fog).toBe(2); // Token 不算角色卡，不计数
    expect(state.players[0].aura).toBe(MAX_AURA); // 7800 + 400 上限回复至 8000

    const empty = blank('hero_kihou');
    const noOne = addHand(empty, 'kihou_fading_curtain');
    expect(getSpellCastError(empty, noOne.uid)).toContain('没有友方角色');
  });

  it('光雾：将我方 1 个角色送入后台为代价，再将敌方 1 个角色送入其持有者后台（非破坏、不触发谢幕）', () => {
    let state = blank('hero_kihou');
    state.players[0].deck = [inst(state, 'white_rehearsal')];
    const own = putUnit(state, 0, 0, 'blue_harmony_cheng', { position: 'defense' }); // 谢幕会抽 1，但送后台不触发
    const enemy = putUnit(state, 1, 0, 'kihou_sakura_path'); // 谢幕会加雾，但送后台不触发
    const spell = addHand(state, 'kihou_light_fog');
    state = expectOk(state, { type: 'CAST_SPELL', handUid: spell.uid });
    expect(state.pending?.kind).toBe('select_target');
    expect(state.pending?.candidates).toEqual([own.uid]);
    state = expectOk(state, { type: 'RESOLVE_PENDING', uid: own.uid });
    expect(state.players[0].units[0]).toBeNull();
    expect(state.players[0].backstage.map((c) => c.cardId)).toContain('blue_harmony_cheng');
    expect(state.players[0].hand).toHaveLength(0); // 未触发谢幕抽牌
    expect(state.pending?.kind).toBe('select_target');
    expect(state.pending?.candidates).toEqual([enemy.uid]);
    state = expectOk(state, { type: 'RESOLVE_PENDING', uid: enemy.uid });
    expect(state.players[1].units[0]).toBeNull();
    expect(state.players[1].backstage.map((c) => c.cardId)).toContain('kihou_sakura_path');
    expect(state.players[1].fog).toBe(0); // 未触发谢幕加雾

    // 我方无角色 / 敌方无角色时均不能施放
    const noOwn = blank('hero_kihou');
    putUnit(noOwn, 1, 0, 'white_trainee_rin');
    const sp1 = addHand(noOwn, 'kihou_light_fog');
    expect(getSpellCastError(noOwn, sp1.uid)).toContain('没有友方角色');
    const noEnemy = blank('hero_kihou');
    putUnit(noEnemy, 0, 0, 'white_trainee_rin');
    const sp2 = addHand(noEnemy, 'kihou_light_fog');
    expect(getSpellCastError(noEnemy, sp2.uid)).toContain('对手场上没有角色');
  });

  it('如烟如炫：敌方气场 +1000（可超过上限）并 +1 雾气；使敌方达到 22 层时直接获胜', () => {
    let state = blank('hero_kihou');
    state.players[1].aura = 7800;
    const spell = addHand(state, 'kihou_like_smoke');
    state = expectOk(state, { type: 'CAST_SPELL', handUid: spell.uid });
    expect(state.players[1].aura).toBe(8800); // 超过 MAX_AURA 8000
    expect(state.players[1].fog).toBe(1);
    expect(state.phase).toBe('playing');

    const near = blank('hero_kihou');
    near.players[1].fog = 21;
    const sp2 = addHand(near, 'kihou_like_smoke');
    const won = expectOk(near, { type: 'CAST_SPELL', handUid: sp2.uid });
    expect(won.players[1].fog).toBe(22);
    expect(won.phase).toBe('ended');
    expect(won.winner).toBe(0);
  });

  it('我望我-神宫寺其方：UR KEY 角色 交接 2 · 2800/2500；谢幕 +1 雾气，并按敌方雾气层数每层回复 500 气场（可超过上限）', () => {
    expect(CARD_MAP['kihou_i_gaze']).toMatchObject({
      name: '我望我-神宫寺其方',
      color: 'purple',
      scope: 'character',
      heroId: 'hero_kihou',
      type: 'character',
      rarity: 'UR',
      key: true,
      relay: 2,
      atk: 2800,
      def: 2500,
    });
    const state = blank('hero_kihou', 'hero_nagisa');
    state.players[0].aura = 3000;
    state.players[1].fog = 20;
    const gaze = putUnit(state, 0, 0, 'kihou_i_gaze', { position: 'defense' });
    state.active = 1;
    const destroySpell = addHand(state, 'blue_silence_requiem', 1);
    let s = expectOk(state, { type: 'CAST_SPELL', handUid: destroySpell.uid });
    s = expectOk(s, { type: 'RESOLVE_PENDING', uid: gaze.uid });
    expect(s.players[0].units[0]).toBeNull();
    expect(s.players[1].fog).toBe(21); // 20 + 1
    expect(s.players[0].aura).toBe(3000 + 21 * 500); // 13500，可超过 8000 上限
    expect(s.phase).toBe('playing');
  });

  it('雾月-神宫寺其方：R 角色 1200/1400；登场从卡组与后台检索 1 张记述有「雾气指示物」的卡', () => {
    expect(CARD_MAP['kihou_fog_moon']).toMatchObject({
      name: '雾月-神宫寺其方',
      color: 'purple',
      scope: 'character',
      heroId: 'hero_kihou',
      type: 'character',
      rarity: 'R',
      atk: 1200,
      def: 1400,
    });
    let state = blank('hero_kihou');
    const inDeck = inst(state, 'kihou_like_smoke');
    const plain = inst(state, 'white_rehearsal');
    const inBackstage = inst(state, 'kihou_sakura_path');
    state.players[0].deck = [inDeck, plain];
    state.players[0].backstage = [inBackstage];
    const moon = addHand(state, 'kihou_fog_moon');
    state = expectOk(state, { type: 'SUMMON', handUid: moon.uid, slot: 0, position: 'attack' });
    expect(state.pending?.kind).toBe('select_fog_card');
    expect(state.pending?.candidates.sort()).toEqual([inDeck.uid, inBackstage.uid].sort());
    expect(applyAction(state, { type: 'RESOLVE_PENDING', uid: plain.uid }).ok).toBe(false);
    // 选择后台的「樱途之上-神宫寺其方」加入手牌
    state = expectOk(state, { type: 'RESOLVE_PENDING', uid: inBackstage.uid });
    expect(state.pending).toBeNull();
    expect(state.players[0].hand.map((c) => c.cardId)).toEqual(['kihou_sakura_path']);
    expect(state.players[0].backstage.map((c) => c.uid)).not.toContain(inBackstage.uid);
    expect(state.players[0].deck.map((c) => c.uid)).toEqual([inDeck.uid, plain.uid]);

    // 选择卡组的「如烟如炫」
    let s2 = blank('hero_kihou');
    const deckCard = inst(s2, 'kihou_like_smoke');
    s2.players[0].deck = [plain2(s2), deckCard];
    const moon2 = addHand(s2, 'kihou_fog_moon');
    s2 = expectOk(s2, { type: 'SUMMON', handUid: moon2.uid, slot: 0, position: 'attack' });
    s2 = expectOk(s2, { type: 'RESOLVE_PENDING', uid: deckCard.uid });
    expect(s2.players[0].hand.map((c) => c.cardId)).toEqual(['kihou_like_smoke']);
    expect(s2.players[0].deck.map((c) => c.cardId)).toEqual(['white_rehearsal']);

    // 卡组与后台都没有时，不进入待选
    const none = blank('hero_kihou');
    none.players[0].deck = [inst(none, 'white_rehearsal')];
    const moon3 = addHand(none, 'kihou_fog_moon');
    expect(expectOk(none, { type: 'SUMMON', handUid: moon3.uid, slot: 0, position: 'attack' }).pending).toBeNull();
  });

  it('樱途之上-神宫寺其方：SR 角色 交接 1 · 1800/2000；登场与谢幕各为敌方添加 1 层雾气', () => {
    expect(CARD_MAP['kihou_sakura_path']).toMatchObject({
      name: '樱途之上-神宫寺其方',
      color: 'purple',
      scope: 'character',
      heroId: 'hero_kihou',
      type: 'character',
      rarity: 'SR',
      relay: 1,
      atk: 1800,
      def: 2000,
    });
    let state = blank('hero_kihou');
    const fodder = putUnit(state, 0, 0, 'white_trainee_rin');
    const sakura = addHand(state, 'kihou_sakura_path');
    state = expectOk(state, { type: 'SUMMON', handUid: sakura.uid, slot: 1, position: 'attack', relayUids: [fodder.uid] });
    expect(state.players[1].fog).toBe(1); // 登场 +1（交接送后台不触发谢幕）

    const s2 = blank('hero_kihou', 'hero_nagisa');
    s2.players[1].fog = 5;
    const sakura2 = putUnit(s2, 0, 0, 'kihou_sakura_path', { position: 'defense' });
    s2.active = 1;
    const spell = addHand(s2, 'blue_silence_requiem', 1);
    let s3 = expectOk(s2, { type: 'CAST_SPELL', handUid: spell.uid });
    s3 = expectOk(s3, { type: 'RESOLVE_PENDING', uid: sakura2.uid });
    expect(s3.players[1].fog).toBe(6); // 谢幕 +1
  });

  it('雨中人-神宫寺其方：UR KEY 角色 0/0；舞台能力与舞台经验始终等于双方雾气指示物总和 × 300（无视标记/加减成）', () => {
    expect(CARD_MAP['kihou_person_in_rain']).toMatchObject({
      name: '雨中人-神宫寺其方',
      color: 'purple',
      scope: 'character',
      heroId: 'hero_kihou',
      type: 'character',
      rarity: 'UR',
      key: true,
      atk: 0,
      def: 0,
    });
    let state = blank('hero_kihou');
    state.players[0].fog = 3;
    state.players[1].fog = 3;
    const rain = putUnit(state, 0, 0, 'kihou_person_in_rain');
    rain.marks = 2;
    rain.atkMod = 1000;
    rain.tempDef = 500;
    // 还没经过雾气刷新时按 0 计算；施放如烟如炫刷新后 = (3 + 4) × 300 = 2100，且无视标记与加成
    const smoke = addHand(state, 'kihou_like_smoke');
    state = expectOk(state, { type: 'CAST_SPELL', handUid: smoke.uid });
    const unit = state.players[0].units[0]!;
    expect(state.players[1].fog).toBe(4);
    expect(atkOf(unit)).toBe(2100);
    expect(defOf(unit)).toBe(2100);
    expect(unit.marks).toBe(2);
    expect(unit.atkMod).toBe(1000);
    // 己方雾气增加同样计入总和
    let near = blank('hero_kihou');
    near.players[0].fog = 2;
    putUnit(near, 0, 0, 'kihou_person_in_rain');
    const smoke2 = addHand(near, 'kihou_like_smoke');
    near = expectOk(near, { type: 'CAST_SPELL', handUid: smoke2.uid });
    expect(atkOf(near.players[0].units[0]!)).toBe((2 + 1) * 300);
  });
});

function plain2(state: GameState): CardInstance {
  return inst(state, 'white_rehearsal');
}


// ───────────────────────── 橙 · 天隙凛音与休止体系 ─────────────────────────

describe('橙 天隙凛音：休止状态、被动蓄能与 8 张专属卡', () => {
  it('英雄「天隙 凛音」：被动技能不可主动使用；回合结束时按场上所有休止角色数量 × 100 增加气场（可超过上限）', () => {
    expect(CARD_MAP['rinne_storm_thunder']).toMatchObject({ name: '暴雨狂雷-天隙凛音', color: 'yellow', heroId: 'hero_rinne' });
    let state = blank('hero_rinne');
    expect(getHeroSkillError(state)).toContain('被动');
    expect(getHeroSkillError(state)).toContain('回合结束');
    const res = applyAction(state, { type: 'USE_HERO_SKILL' });
    expect(res.ok).toBe(false);

    // 己方 1 个休止 + 敌方 1 个休止（未休止的不计入）→ 2 × 100 = +200，可超过 8000 上限
    putUnit(state, 0, 0, 'white_trainee_rin'); // 未休止
    putUnit(state, 0, 1, 'white_trainee_rin', { disabledUntilTurn: 12 }); // 休止
    putUnit(state, 1, 0, 'white_trainee_rin', { disabledUntilTurn: 12 }); // 敌方休止，计入「场上」
    putUnit(state, 1, 1, 'white_trainee_rin'); // 敌方未休止
    state.players[0].aura = MAX_AURA;
    state = cleanEndTurn(state);
    expect(state.players[0].aura).toBe(MAX_AURA + 200);
    expect(state.log.some((l) => l.text.includes('雷鸣蓄能') && l.text.includes('休止角色 2 个'))).toBe(true);

    // 没有休止角色：不增加气场
    const none = blank('hero_rinne');
    putUnit(none, 0, 0, 'white_trainee_rin');
    none.players[0].aura = 7000;
    const after = cleanEndTurn(none);
    expect(after.players[0].aura).toBe(7000);
  });

  it('暴雨狂雷-天隙凛音：UR KEY 角色 交接 1 · 迷人 · 聚光 1600/2000；登场使场上所有未休止角色进入休止', () => {
    expect(CARD_MAP['rinne_storm_thunder']).toMatchObject({
      rarity: 'UR', key: true, type: 'character', relay: 1, atk: 1600, def: 2000,
      keywords: ['charm', 'spotlight'],
    });
    let state = blank('hero_rinne');
    const fodder = putUnit(state, 0, 0, 'white_trainee_rin'); // 交接素材（未休止）
    putUnit(state, 0, 2, 'white_trainee_rin'); // 未休止 → 将休止
    putUnit(state, 1, 0, 'white_trainee_rin'); // 敌方未休止 → 将休止
    putUnit(state, 1, 1, 'white_trainee_rin', { disabledUntilTurn: 12 }); // 已休止保持不变
    const card = addHand(state, 'rinne_storm_thunder');
    state = expectOk(state, { type: 'SUMMON', handUid: card.uid, slot: 1, position: 'attack', relayUids: [fodder.uid] });
    const storm = state.players[0].units[1]!;
    expect(storm.cardId).toBe('rinne_storm_thunder');
    expect(storm.keywords).toEqual(expect.arrayContaining(['charm', 'spotlight']));
    expect(state.players[0].backstage.some((c) => c.uid === fodder.uid)).toBe(true);
    // 登场当回合自身本来即休止；其他未休止角色被休止到自己的下回合开始（当前 10 → 12）
    expect(isResting(state, storm)).toBe(true);
    expect(state.players[0].units[2]!.disabledUntilTurn).toBe(12);
    expect(isResting(state, state.players[0].units[2]!)).toBe(true);
    expect(state.players[1].units[0]!.disabledUntilTurn).toBe(12);
    expect(isResting(state, state.players[1].units[0]!)).toBe(true);
    expect(state.players[1].units[1]!.disabledUntilTurn).toBe(12);
    expect(isResting(state, state.players[1].units[1]!)).toBe(true);
    expect(state.log.some((l) => l.text.includes('暴雨狂雷') && l.text.includes('进入休止状态'))).toBe(true);
  });

  it('电子节拍：抽等同于自己场上休止角色数量的卡（不计算敌方 / 未休止角色）', () => {
    expect(CARD_MAP['rinne_electro_beat']).toMatchObject({ rarity: 'SR', type: 'instant', color: 'yellow' });
    let state = blank('hero_rinne');
    state.players[0].deck = [inst(state, 'white_rehearsal'), inst(state, 'white_rehearsal'), inst(state, 'white_rehearsal'), inst(state, 'white_rehearsal')];
    putUnit(state, 0, 0, 'white_trainee_rin', { enteredTurn: 10 }); // 当回合登场，休止
    putUnit(state, 0, 1, 'white_trainee_rin', { disabledUntilTurn: 11 }); // 休止
    putUnit(state, 0, 2, 'white_trainee_rin'); // 未休止
    putUnit(state, 1, 0, 'white_trainee_rin', { disabledUntilTurn: 12 }); // 敌方休止，不计
    const spell = addHand(state, 'rinne_electro_beat');
    state = expectOk(state, { type: 'CAST_SPELL', handUid: spell.uid });
    expect(state.players[0].hand).toHaveLength(2);
    expect(state.players[0].deck).toHaveLength(2);

    const empty = blank('hero_rinne');
    empty.players[0].deck = [inst(empty, 'white_rehearsal')];
    const sp2 = addHand(empty, 'rinne_electro_beat');
    const cast = expectOk(empty, { type: 'CAST_SPELL', handUid: sp2.uid });
    expect(cast.players[0].hand).toHaveLength(0);
    expect(cast.players[0].deck).toHaveLength(1);
  });

  it('归家-天隙凛音：SR 角色 500/1400 一直处于休止；发动创建 1 个拥有快闪与聚光、攻防等于自身当前数值的替身', () => {
    expect(CARD_MAP['rinne_homecoming']).toMatchObject({
      rarity: 'SR', type: 'character', atk: 500, def: 1400, activate: true,
    });
    // 即使不是登场回合也一直休止
    const idle = blank('hero_rinne');
    const home = putUnit(idle, 0, 0, 'rinne_homecoming', { enteredTurn: 0, position: 'attack' });
    idle.turnNumber = 99;
    expect(isResting(idle, home)).toBe(true);
    expect(getAttackerError(idle, home.uid)).toContain('休止');

    let state = blank('hero_rinne');
    const unit = putUnit(state, 0, 0, 'rinne_homecoming', { position: 'defense' });
    unit.atkMod += 200; // 当前 700/1500
    unit.defMod += 100;
    state = expectOk(state, { type: 'ACTIVATE', sourceUid: unit.uid });
    const tokenUnit = state.players[0].units[1]!;
    expect(tokenUnit.isToken).toBe(true);
    expect(tokenUnit.name).toBe('替身');
    expect(tokenUnit.baseAtk).toBe(700);
    expect(tokenUnit.baseDef).toBe(1500);
    expect(tokenUnit.keywords).toEqual(expect.arrayContaining(['flash', 'spotlight']));
    expect(tokenUnit.position).toBe('defense');
    expect(getActivateError(state, unit.uid)).toContain('已经使用过');

    // 满场时不能发动
    const full = blank('hero_rinne');
    const h2 = putUnit(full, 0, 0, 'rinne_homecoming', { position: 'defense' });
    for (let i = 1; i < 4; i++) putUnit(full, 0, i, 'white_trainee_rin');
    expect(getActivateError(full, h2.uid)).toContain('角色位已满');
  });

  it('课无忧：使 1 个角色休止并 +200/+300；若原本已休止则改为 +400/+600', () => {
    expect(CARD_MAP['rinne_no_homework']).toMatchObject({ rarity: 'R', type: 'instant' });
    let state = blank('hero_rinne');
    const active = putUnit(state, 0, 0, 'white_trainee_rin'); // 1000/1000 未休止
    const foe = putUnit(state, 1, 0, 'white_trainee_rin'); // 也可选敌方角色
    const spell = addHand(state, 'rinne_no_homework');
    state = expectOk(state, { type: 'CAST_SPELL', handUid: spell.uid });
    expect(state.pending?.kind).toBe('select_target');
    expect(state.pending?.candidates.sort()).toEqual([active.uid, foe.uid].sort());
    state = expectOk(state, { type: 'RESOLVE_PENDING', uid: active.uid });
    const u = state.players[0].units[0]!;
    expect(u.disabledUntilTurn).toBe(12);
    expect(isResting(state, u)).toBe(true);
    expect(atkOf(u)).toBe(1200);
    expect(defOf(u)).toBe(1300);

    let s2 = blank('hero_rinne');
    const sleeping = putUnit(s2, 0, 0, 'white_trainee_rin', { disabledUntilTurn: 12 });
    const sp2 = addHand(s2, 'rinne_no_homework');
    s2 = expectOk(s2, { type: 'CAST_SPELL', handUid: sp2.uid });
    s2 = expectOk(s2, { type: 'RESOLVE_PENDING', uid: sleeping.uid });
    const u2 = s2.players[0].units[0]!;
    expect(atkOf(u2)).toBe(1400);
    expect(defOf(u2)).toBe(1600);
    expect(u2.disabledUntilTurn).toBe(12);

    const noTarget = blank('hero_rinne');
    const sp3 = addHand(noTarget, 'rinne_no_homework');
    expect(getSpellCastError(noTarget, sp3.uid)).toContain('没有角色');
  });

  it('雷鸣余韵：UR KEY 节目 发动检索黄色角色卡，并按场上休止数 × 200 选择赋予其舞台能力或舞台经验加成（登场时生效）', () => {
    expect(CARD_MAP['rinne_thunder_echo']).toMatchObject({
      rarity: 'UR', key: true, type: 'program', activate: true,
    });
    let state = blank('hero_rinne');
    const yellow = inst(state, 'yellow_step_dancer');
    const red = inst(state, 'red_sweet_singer');
    state.players[0].deck = [red, yellow];
    putUnit(state, 0, 0, 'white_trainee_rin', { disabledUntilTurn: 12 }); // 己方休止
    putUnit(state, 1, 0, 'white_trainee_rin', { disabledUntilTurn: 12 }); // 敌方休止（「场上」计入）
    const prog = addHand(state, 'rinne_thunder_echo');
    state = expectOk(state, { type: 'CAST_SPELL', handUid: prog.uid });
    expect(state.players[0].programs[0]?.cardId).toBe('rinne_thunder_echo');
    state = expectOk(state, { type: 'ACTIVATE', sourceUid: prog.uid });
    expect(state.pending?.kind).toBe('select_deck');
    expect(state.pending?.candidates).toEqual([yellow.uid]);
    state = expectOk(state, { type: 'RESOLVE_PENDING', uid: yellow.uid });
    expect(state.pending?.kind).toBe('select_stat_buff');
    expect(state.pending?.candidates).toEqual(['atk', 'def']);
    state = expectOk(state, { type: 'RESOLVE_PENDING', uid: 'atk' });
    const buffed = state.players[0].hand.find((c) => c.uid === yellow.uid)!;
    expect(buffed.bonusAtk).toBe(400); // 2 个休止 × 200
    expect(getActivateError(state, prog.uid)).toContain('已经使用过');
    // 登场后舞台能力 +400 生效：跃动舞者·小步 1000/500 → 1400/500
    state = expectOk(state, { type: 'SUMMON', handUid: yellow.uid, slot: 1, position: 'attack' });
    const unit = state.players[0].units[1]!;
    expect(unit.baseAtk).toBe(1400);
    expect(unit.baseDef).toBe(500);

    // 选择舞台经验加成
    let s2 = blank('hero_rinne');
    const y2 = inst(s2, 'yellow_step_dancer');
    s2.players[0].deck = [y2];
    putUnit(s2, 0, 0, 'white_trainee_rin', { disabledUntilTurn: 12 });
    const p2 = addHand(s2, 'rinne_thunder_echo');
    s2 = expectOk(s2, { type: 'CAST_SPELL', handUid: p2.uid });
    s2 = expectOk(s2, { type: 'ACTIVATE', sourceUid: p2.uid });
    s2 = expectOk(s2, { type: 'RESOLVE_PENDING', uid: y2.uid });
    s2 = expectOk(s2, { type: 'RESOLVE_PENDING', uid: 'def' });
    expect(s2.players[0].hand.find((c) => c.uid === y2.uid)?.bonusDef).toBe(200);

    // 卡组没有黄色角色卡时不能发动
    const noYellow = blank('hero_rinne');
    noYellow.players[0].deck = [inst(noYellow, 'red_sweet_singer')];
    const p3 = addHand(noYellow, 'rinne_thunder_echo');
    const cast3 = expectOk(noYellow, { type: 'CAST_SPELL', handUid: p3.uid });
    expect(getActivateError(cast3, p3.uid)).toContain('黄色角色卡');
  });

  it('梦中舞台：UR KEY 场地；每个回合结束时使回合对应偶像场上所有休止角色获得 +200/+200', () => {
    expect(CARD_MAP['rinne_dream_stage']).toMatchObject({
      rarity: 'UR', key: true, type: 'field',
    });
    let state = blank('hero_rinne');
    const field = addHand(state, 'rinne_dream_stage');
    state = expectOk(state, { type: 'CAST_SPELL', handUid: field.uid });
    putUnit(state, 0, 0, 'white_trainee_rin', { disabledUntilTurn: 12 }); // 己方休止 → +200/+200
    putUnit(state, 0, 1, 'white_trainee_rin'); // 己方未休止 → 不加
    putUnit(state, 0, 2, 'rinne_homecoming', { position: 'defense' }); // 一直休止 → +200/+200
    putUnit(state, 1, 0, 'white_trainee_rin', { disabledUntilTurn: 12 }); // 敌方休止 → 己方回合结束时不属于「回合对应偶像」，不加
    state = cleanEndTurn(state);
    const p0 = state.players[0];
    expect(atkOf(p0.units[0]!)).toBe(1200);
    expect(defOf(p0.units[0]!)).toBe(1200);
    expect(atkOf(p0.units[1]!)).toBe(1000);
    expect(defOf(p0.units[1]!)).toBe(1000);
    expect(atkOf(p0.units[2]!)).toBe(700);
    expect(defOf(p0.units[2]!)).toBe(1600);
    expect(atkOf(state.players[1].units[0]!)).toBe(1000);
    expect(defOf(state.players[1].units[0]!)).toBe(1000);

    // 对手回合结束时，「回合对应偶像」为对手：只强化对手场上休止角色；已强化的己方角色不再重复加成
    state.players[0].deck = [inst(state, 'white_trainee_rin')];
    state = expectOk(state, { type: 'END_TURN' });
    expect(atkOf(state.players[1].units[0]!)).toBe(1200);
    expect(defOf(state.players[1].units[0]!)).toBe(1200);
    expect(atkOf(state.players[0].units[0]!)).toBe(1200);
    expect(defOf(state.players[0].units[0]!)).toBe(1200);
  });

  it('迅雷疾行-天隙凛音：SR 角色 1200/1500；登场 / 谢幕抽 1，角色卡下次登场获得快闪与速演，已有对应关键词则每个改为气场 +200（可超上限）', () => {
    expect(CARD_MAP['rinne_swift_thunder']).toMatchObject({
      rarity: 'SR', type: 'character', atk: 1200, def: 1500,
    });
    // 抽到无关键词角色：赋予其快闪 + 速演，并在登场后生效
    let state = blank('hero_rinne');
    state.players[0].deck = [inst(state, 'white_trainee_rin'), inst(state, 'white_rehearsal')];
    const swift = addHand(state, 'rinne_swift_thunder');
    state = expectOk(state, { type: 'SUMMON', handUid: swift.uid, slot: 0, position: 'attack' });
    const drawn = state.players[0].hand.find((c) => c.cardId === 'white_trainee_rin')!;
    expect(drawn.grantKeywords).toEqual(expect.arrayContaining(['flash', 'haste']));
    expect(state.players[0].aura).toBe(MAX_AURA);
    state.players[0].normalSummonUsed = false; // 直接验证下次登场
    state = expectOk(state, { type: 'SUMMON', handUid: drawn.uid, slot: 1, position: 'attack' });
    expect(state.players[0].units[1]!.keywords).toEqual(expect.arrayContaining(['flash', 'haste']));

    // 抽到原本已有速演的角色：每个已有对应关键词改为气场 +200（可超过上限），仅补授缺少的快闪
    let s2 = blank('hero_rinne');
    s2.players[0].aura = MAX_AURA;
    s2.players[0].deck = [inst(s2, 'yellow_step_dancer'), inst(s2, 'white_rehearsal')];
    const swift2 = addHand(s2, 'rinne_swift_thunder');
    s2 = expectOk(s2, { type: 'SUMMON', handUid: swift2.uid, slot: 0, position: 'attack' });
    const dancer = s2.players[0].hand.find((c) => c.cardId === 'yellow_step_dancer')!;
    expect(s2.players[0].aura).toBe(MAX_AURA + 200);
    expect(dancer.grantKeywords).toEqual(['flash']);

    // 谢幕同样触发：对手用静默镇魂曲破坏守备表示的迅雷疾行
    let s3 = blank('hero_rinne', 'hero_nagisa');
    s3.active = 1;
    s3.players[0].aura = MAX_AURA;
    s3.players[0].deck = [inst(s3, 'yellow_step_dancer'), inst(s3, 'white_rehearsal')];
    const victim = putUnit(s3, 0, 0, 'rinne_swift_thunder', { position: 'defense' });
    const destroySpell = addHand(s3, 'blue_silence_requiem', 1);
    s3 = expectOk(s3, { type: 'CAST_SPELL', handUid: destroySpell.uid });
    s3 = expectOk(s3, { type: 'RESOLVE_PENDING', uid: victim.uid });
    expect(s3.players[0].units[0]).toBeNull();
    expect(s3.players[0].hand.find((c) => c.cardId === 'yellow_step_dancer')?.grantKeywords).toEqual(['flash']);
    expect(s3.players[0].aura).toBe(MAX_AURA + 200);
  });

  it('一闪雷鸣-天隙凛音：R 角色 0/1000；发动减少敌方偶像 200 × 己方场上休止角色数量的气场；无休止角色时不可发动', () => {
    expect(CARD_MAP['rinne_flash_thunder']).toMatchObject({
      rarity: 'R', type: 'character', atk: 0, def: 1000, activate: true,
    });
    let state = blank('hero_rinne');
    const flash = putUnit(state, 0, 0, 'rinne_flash_thunder', { position: 'defense', disabledUntilTurn: 12 }); // 己方休止
    putUnit(state, 0, 1, 'white_trainee_rin', { disabledUntilTurn: 12 }); // 己方休止
    putUnit(state, 0, 2, 'white_trainee_rin'); // 己方未休止，不计
    putUnit(state, 1, 0, 'white_trainee_rin', { disabledUntilTurn: 12 }); // 敌方休止，不计
    state = expectOk(state, { type: 'ACTIVATE', sourceUid: flash.uid });
    expect(state.players[1].aura).toBe(MAX_AURA - 400);
    expect(getActivateError(state, flash.uid)).toContain('已经使用过');

    // 击杀：气场归零立即结束
    const lethal = blank('hero_rinne');
    const f2 = putUnit(lethal, 0, 0, 'rinne_flash_thunder', { position: 'defense', disabledUntilTurn: 12 });
    lethal.players[1].aura = 200;
    const done = expectOk(lethal, { type: 'ACTIVATE', sourceUid: f2.uid });
    expect(done.players[1].aura).toBe(0);
    expect(done.phase).toBe('ended');
    expect(done.winner).toBe(0);

    // 没有休止角色时不能发动
    const none = blank('hero_rinne');
    const f3 = putUnit(none, 0, 0, 'rinne_flash_thunder', { position: 'defense' });
    expect(getActivateError(none, f3.uid)).toContain('没有休止中的角色');
  });
});


// ───────────────────────── 中立 新一批 · unsettled weather / 休眠 ─────────────────────────

describe('中立 新一批：unsettled weather 组合标记、休止互动与休眠', () => {
  it('组合标记 unsettled weather：成员为神宫寺其方 / 天隙凛音 / 和泉渚；3 张带标记卡仅这些成员可携带，其余 6 张中立所有英雄可用', () => {
    expect(UNSETTLED_WEATHER_MEMBERS).toEqual(['神宫寺其方', '天隙凛音', '和泉渚']);
    expect(UNIT_META['unsettled weather']?.members).toEqual(['神宫寺其方', '天隙凛音', '和泉渚']);
    const tagged = ['neutral_agency_leisure', 'neutral_mist_arc', 'neutral_hazy_heartbeat'];
    for (const id of tagged) {
      expect(CARD_MAP[id], id).toMatchObject({ color: 'white', scope: 'neutral', unitTag: 'unsettled weather' });
      expect(isCardInHeroPool(CARD_MAP[id], 'hero_rinne'), id).toBe(true);
      expect(isCardInHeroPool(CARD_MAP[id], 'hero_kihou'), id).toBe(true);
      expect(isCardInHeroPool(CARD_MAP[id], 'hero_nagisa'), id).toBe(true);
      expect(isCardInHeroPool(CARD_MAP[id], 'hero_mio'), id).toBe(false);
    }
    const untagged = [
      'neutral_wake_up', 'neutral_clear_tea', 'neutral_study_practice',
      'neutral_breakfast_service', 'neutral_dessert_time', 'neutral_after_school',
    ];
    for (const id of untagged) {
      expect(CARD_MAP[id], id).toMatchObject({ color: 'white', scope: 'neutral' });
      expect(CARD_MAP[id].unitTag, id).toBeUndefined();
      for (const h of HEROES) expect(isCardInHeroPool(CARD_MAP[id], h.id), `${id}@${h.id}`).toBe(true);
    }
    // 苍井澪卡组塞入 unsettled weather 卡会被组合标记校验拦下；和泉渚作为成员可合法携带
    const legalMio = buildDemoDeck('hero_mio');
    const bad = [...legalMio.slice(0, 39), 'neutral_hazy_heartbeat'];
    expect(validateDeck('hero_mio', bad).errors.join()).toContain('组合标记');
    expect(validateDeck('hero_mio', bad).errors.join()).toContain('unsettled weather');
    expect(validateDeck('hero_nagisa', buildDemoDeck('hero_nagisa')).ok).toBe(true);
    // 天隙凛音 / 神宫寺其方可以合法带满新池
    expect(validateDeck('hero_rinne', buildDemoDeck('hero_rinne')).ok).toBe(true);
    expect(validateDeck('hero_kihou', buildDemoDeck('hero_kihou')).ok).toBe(true);
  });

  it('不想起床：休止 1 个未休止的友方角色并 +200/+200；从卡组随机加入 1 张同色角色卡并使其 +200/+200', () => {
    expect(CARD_MAP['neutral_wake_up']).toMatchObject({ rarity: 'SR', type: 'instant', scope: 'neutral' });
    let state = blank();
    const white = putUnit(state, 0, 0, 'white_trainee_rin'); // 1000/1000 白色未休止
    putUnit(state, 0, 1, 'yellow_dancer_aoi'); // 黄色未休止
    putUnit(state, 0, 2, 'white_trainee_rin', { disabledUntilTurn: 12 }); // 已休止 → 不可选
    const whiteChar = inst(state, 'white_trainee_rin');
    const yellowChar = inst(state, 'yellow_dancer_aoi');
    const redChar = inst(state, 'red_sweet_singer');
    const whiteSpell = inst(state, 'white_rehearsal');
    state.players[0].deck = [whiteChar, yellowChar, redChar, whiteSpell];
    const spell = addHand(state, 'neutral_wake_up');
    state = expectOk(state, { type: 'CAST_SPELL', handUid: spell.uid });
    expect(state.pending?.kind).toBe('select_target');
    expect(state.pending?.candidates.sort()).toEqual([white.uid, state.players[0].units[1]!.uid].sort());
    state = expectOk(state, { type: 'RESOLVE_PENDING', uid: white.uid });
    const rested = state.players[0].units[0]!;
    expect(rested.disabledUntilTurn).toBe(12);
    expect(isResting(state, rested)).toBe(true);
    expect(atkOf(rested)).toBe(1200);
    expect(defOf(rested)).toBe(1200);
    // 只随机加入同色白卡，并给加入的卡 +200/+200
    expect(state.players[0].hand.map((c) => c.uid)).toEqual([whiteChar.uid]);
    expect(state.players[0].hand[0]).toMatchObject({ bonusAtk: 200, bonusDef: 200 });
    expect(state.players[0].deck.map((c) => c.uid).sort()).toEqual([yellowChar.uid, redChar.uid, whiteSpell.uid].sort());

    // 没有可休止且同色角色可检索时不能施放
    const noTarget = blank();
    putUnit(noTarget, 0, 0, 'red_sweet_singer');
    noTarget.players[0].deck = [inst(noTarget, 'blue_accompanist_shiori')];
    const sp2 = addHand(noTarget, 'neutral_wake_up');
    expect(getSpellCastError(noTarget, sp2.uid)).toContain('没有可休止');
  });

  it('请用清茶：赋予 1 个休止状态的角色速演并 +300 舞台能力（可选择敌方角色）', () => {
    expect(CARD_MAP['neutral_clear_tea']).toMatchObject({ rarity: 'SR', type: 'instant' });
    let state = blank();
    const own = putUnit(state, 0, 0, 'white_trainee_rin', { disabledUntilTurn: 11 });
    const foe = putUnit(state, 1, 0, 'white_trainee_rin', { disabledUntilTurn: 12 });
    putUnit(state, 0, 1, 'white_trainee_rin'); // 未休止 → 不可选
    const spell = addHand(state, 'neutral_clear_tea');
    state = expectOk(state, { type: 'CAST_SPELL', handUid: spell.uid });
    expect(state.pending?.candidates.sort()).toEqual([own.uid, foe.uid].sort());
    state = expectOk(state, { type: 'RESOLVE_PENDING', uid: foe.uid });
    const target = state.players[1].units[0]!;
    expect(target.keywords).toContain('haste');
    expect(atkOf(target)).toBe(1300);

    const none = blank();
    putUnit(none, 0, 0, 'white_trainee_rin');
    const sp2 = addHand(none, 'neutral_clear_tea');
    expect(getSpellCastError(none, sp2.uid)).toContain('休止');
  });

  it('事务所闲情：从卡组随机将 1 张 unsettled weather 成员角色卡加入手牌并 +500 舞台经验（不含其他角色）', () => {
    expect(CARD_MAP['neutral_agency_leisure']).toMatchObject({ rarity: 'SR', type: 'instant', unitTag: 'unsettled weather' });
    const state = blank('hero_rinne');
    const kihouCard = inst(state, 'kihou_fog_moon'); // 神宫寺其方
    const rinneCard = inst(state, 'rinne_swift_thunder'); // 天隙凛音
    const whiteChar = inst(state, 'white_trainee_rin');
    const spell = addHand(state, 'neutral_agency_leisure');
    state.players[0].deck = [whiteChar, kihouCard, rinneCard, inst(state, 'white_rehearsal')];
    const after = expectOk(state, { type: 'CAST_SPELL', handUid: spell.uid });
    expect(after.players[0].hand).toHaveLength(1);
    const added = after.players[0].hand[0];
    expect([kihouCard.uid, rinneCard.uid]).toContain(added.uid);
    expect(added.bonusDef).toBe(500);
    expect(after.players[0].deck.some((c) => c.uid === whiteChar.uid)).toBe(true);
    expect(after.players[0].deck).toHaveLength(3);

    const noMatch = blank('hero_rinne');
    noMatch.players[0].deck = [inst(noMatch, 'white_trainee_rin'), inst(noMatch, 'white_rehearsal')];
    const sp2 = addHand(noMatch, 'neutral_agency_leisure');
    expect(getSpellCastError(noMatch, sp2.uid)).toContain('神宫寺其方');
  });

  it('学识修行：UR KEY 即兴二选一 —— 直到回合结束 +1000 舞台能力 / 随机角色卡 +400/+200', () => {
    expect(CARD_MAP['neutral_study_practice']).toMatchObject({ rarity: 'UR', key: true, type: 'instant' });
    let state = blank();
    const unit = putUnit(state, 0, 0, 'white_trainee_rin');
    state.players[0].deck = [inst(state, 'white_rehearsal'), inst(state, 'red_sweet_singer')];
    const spell = addHand(state, 'neutral_study_practice');
    state = expectOk(state, { type: 'CAST_SPELL', handUid: spell.uid });
    expect(state.pending?.kind).toBe('select_study_mode');
    expect(state.pending?.candidates).toEqual(['atk', 'draw']);
    state = expectOk(state, { type: 'RESOLVE_PENDING', uid: 'atk' });
    expect(state.pending?.kind).toBe('select_target');
    expect(state.pending?.candidates).toEqual([unit.uid]);
    state = expectOk(state, { type: 'RESOLVE_PENDING', uid: unit.uid });
    expect(atkOf(state.players[0].units[0]!)).toBe(2000);
    expect(state.players[0].units[0]!.tempAtk).toBe(1000);

    // 选择效果 2：随机加入 1 张角色卡并 +400/+200（不会拿到法术卡）
    let s2 = blank();
    putUnit(s2, 0, 0, 'white_trainee_rin');
    const charA = inst(s2, 'red_sweet_singer');
    const charB = inst(s2, 'yellow_step_dancer');
    const spellCard = inst(s2, 'white_rehearsal');
    s2.players[0].deck = [spellCard, charA, charB];
    const sp2 = addHand(s2, 'neutral_study_practice');
    s2 = expectOk(s2, { type: 'CAST_SPELL', handUid: sp2.uid });
    s2 = expectOk(s2, { type: 'RESOLVE_PENDING', uid: 'draw' });
    expect(s2.players[0].hand).toHaveLength(1);
    const gained = s2.players[0].hand[0];
    expect([charA.uid, charB.uid]).toContain(gained.uid);
    expect(gained).toMatchObject({ bonusAtk: 400, bonusDef: 200 });
    expect(s2.players[0].deck.map((c) => c.uid)).toContain(spellCard.uid);

    // 没有友方角色：只提供抽角色卡选项；两者皆无时不能施放
    const noUnit = blank();
    noUnit.players[0].deck = [inst(noUnit, 'white_rehearsal'), inst(noUnit, 'red_sweet_singer')];
    const sp3 = addHand(noUnit, 'neutral_study_practice');
    const cast3 = expectOk(noUnit, { type: 'CAST_SPELL', handUid: sp3.uid });
    expect(cast3.pending?.candidates).toEqual(['draw']);

    const empty = blank();
    const sp4 = addHand(empty, 'neutral_study_practice');
    expect(getSpellCastError(empty, sp4.uid)).toContain('没有友方角色');
  });

  it('雾间电弧：UR KEY 节目 发动 —— 休止友方送后台，二选一：替补（快闪/聚光/同数值）+ 随机角色卡，或随机法术卡 + 1 雾气', () => {
    expect(CARD_MAP['neutral_mist_arc']).toMatchObject({
      rarity: 'UR', key: true, type: 'program', activate: true, unitTag: 'unsettled weather',
    });
    let state = blank('hero_rinne');
    const resting = putUnit(state, 0, 0, 'white_trainee_rin', { disabledUntilTurn: 12 });
    putUnit(state, 0, 1, 'white_trainee_rin'); // 未休止 → 不可选
    const charA = inst(state, 'red_sweet_singer');
    const spellCard = inst(state, 'white_rehearsal');
    state.players[0].deck = [spellCard, charA];
    const prog = addHand(state, 'neutral_mist_arc');
    state = expectOk(state, { type: 'CAST_SPELL', handUid: prog.uid, slot: 0 });
    state = expectOk(state, { type: 'ACTIVATE', sourceUid: prog.uid });
    expect(state.pending?.kind).toBe('select_target');
    expect(state.pending?.candidates).toEqual([resting.uid]);
    state = expectOk(state, { type: 'RESOLVE_PENDING', uid: resting.uid });
    expect(state.players[0].units[0]).toBeNull();
    expect(state.players[0].backstage.some((c) => c.uid === resting.uid)).toBe(true);
    expect(state.pending?.kind).toBe('select_arc_mode');
    expect(state.pending?.meta).toMatchObject({ tokenAtk: 1000, tokenDef: 1000 });
    state = expectOk(state, { type: 'RESOLVE_PENDING', uid: 'token' });
    const tokenUnit = state.players[0].units[0]!;
    expect(tokenUnit.isToken).toBe(true);
    expect(tokenUnit.name).toBe('替补');
    expect(tokenUnit.baseAtk).toBe(1000);
    expect(tokenUnit.baseDef).toBe(1000);
    expect(tokenUnit.keywords).toEqual(expect.arrayContaining(['flash', 'spotlight']));
    expect(tokenUnit.position).toBe('defense');
    expect(state.players[0].hand.map((c) => c.uid)).toEqual([charA.uid]);
    expect(state.players[0].deck.map((c) => c.uid)).toEqual([spellCard.uid]);
    expect(getActivateError(state, prog.uid)).toContain('已经使用过');

    // 选择效果 2：随机法术卡 + 对方偶像 +1 雾气
    let s2 = blank('hero_rinne');
    const rest2 = putUnit(s2, 0, 0, 'white_trainee_rin', { disabledUntilTurn: 12 });
    const spellA = inst(s2, 'white_rehearsal');
    const spellB = inst(s2, 'yellow_encore_beat');
    const charB = inst(s2, 'red_sweet_singer');
    s2.players[0].deck = [charB, spellA, spellB];
    const p2 = addHand(s2, 'neutral_mist_arc');
    s2 = expectOk(s2, { type: 'CAST_SPELL', handUid: p2.uid, slot: 0 });
    s2 = expectOk(s2, { type: 'ACTIVATE', sourceUid: p2.uid });
    s2 = expectOk(s2, { type: 'RESOLVE_PENDING', uid: rest2.uid });
    s2 = expectOk(s2, { type: 'RESOLVE_PENDING', uid: 'spell' });
    expect(s2.players[1].fog).toBe(1);
    expect(s2.players[0].hand).toHaveLength(1);
    expect([spellA.uid, spellB.uid]).toContain(s2.players[0].hand[0].uid);
    expect(s2.players[0].deck.map((c) => c.uid)).toContain(charB.uid);
    expect(s2.players[0].units.filter((u) => u?.isToken)).toHaveLength(0);

    const none = blank('hero_rinne');
    const p3 = addHand(none, 'neutral_mist_arc');
    const cast3 = expectOk(none, { type: 'CAST_SPELL', handUid: p3.uid, slot: 0 });
    expect(getActivateError(cast3, p3.uid)).toContain('没有休止中的角色');
  });

  it('早餐服务：双方偶像各 +1000 气场，可超过 8000 上限', () => {
    expect(CARD_MAP['neutral_breakfast_service']).toMatchObject({ rarity: 'R', type: 'instant' });
    let state = blank('hero_rinne');
    state.players[0].aura = 7800;
    state.players[1].aura = 7900;
    const spell = addHand(state, 'neutral_breakfast_service');
    state = expectOk(state, { type: 'CAST_SPELL', handUid: spell.uid });
    expect(state.players[0].aura).toBe(8800);
    expect(state.players[1].aura).toBe(8900);
    // 没有角色也能施放
    const empty = blank();
    const sp2 = addHand(empty, 'neutral_breakfast_service');
    expect(getSpellCastError(empty, sp2.uid)).toBeNull();
  });

  it('甜点时光：每个回合结束时双方偶像各 +300 气场（可超过上限，回合双方均触发）', () => {
    expect(CARD_MAP['neutral_dessert_time']).toMatchObject({ rarity: 'R', type: 'field' });
    let state = blank('hero_rinne');
    const field = addHand(state, 'neutral_dessert_time');
    state = expectOk(state, { type: 'CAST_SPELL', handUid: field.uid });
    state.players[0].aura = 7900;
    state.players[1].aura = 8000;
    state = cleanEndTurn(state);
    expect(state.players[0].aura).toBe(8200);
    expect(state.players[1].aura).toBe(8300);
    // 对手回合结束时同样触发（双方各再 +300）
    state.players[0].deck = [inst(state, 'white_trainee_rin')];
    state = expectOk(state, { type: 'END_TURN' });
    expect(state.players[0].aura).toBe(8500);
    expect(state.players[1].aura).toBe(8600);
  });

  it('放课后：双方偶像气场每相差 1000 抽 1 张，最多抽 3 张', () => {
    expect(CARD_MAP['neutral_after_school']).toMatchObject({ rarity: 'SR', type: 'instant' });
    let state = blank();
    state.players[0].aura = 8000;
    state.players[1].aura = 4000; // 相差 4000 → 最多 3 张
    state.players[0].deck = Array.from({ length: 6 }, () => inst(state, 'white_rehearsal'));
    const spell = addHand(state, 'neutral_after_school');
    state = expectOk(state, { type: 'CAST_SPELL', handUid: spell.uid });
    expect(state.players[0].hand).toHaveLength(3);
    expect(state.players[0].deck).toHaveLength(3);

    let s2 = blank();
    s2.players[0].aura = 8000;
    s2.players[1].aura = 6000; // 相差 2000 → 2 张
    s2.players[0].deck = Array.from({ length: 5 }, () => inst(s2, 'white_rehearsal'));
    const sp2 = addHand(s2, 'neutral_after_school');
    s2 = expectOk(s2, { type: 'CAST_SPELL', handUid: sp2.uid });
    expect(s2.players[0].hand).toHaveLength(2);

    const s3 = blank();
    s3.players[0].aura = 8000;
    s3.players[1].aura = 7500; // 相差不足 1000 → 0 张
    s3.players[0].deck = [inst(s3, 'white_rehearsal')];
    const sp3 = addHand(s3, 'neutral_after_school');
    const after3 = expectOk(s3, { type: 'CAST_SPELL', handUid: sp3.uid });
    expect(after3.players[0].hand).toHaveLength(0);
    expect(after3.players[0].deck).toHaveLength(1);
  });

  it('朦胧的心跳：UR KEY 节目 休眠 1 —— 发动减少敌方 200×场上休止角色 + 100×场上雾气总和；休眠 1 个己方回合后方可再次发动', () => {
    expect(CARD_MAP['neutral_hazy_heartbeat']).toMatchObject({
      rarity: 'UR', key: true, type: 'program', activate: true, dormant: 1, unitTag: 'unsettled weather',
    });
    let state = blank('hero_rinne');
    state.players[1].aura = 8000;
    state.players[0].fog = 2;
    state.players[1].fog = 1;
    // 己方 1 个一直休止（归家）+ 敌方 1 个长期休止 = 2 个休止角色；雾气合计 3
    putUnit(state, 0, 0, 'rinne_homecoming', { position: 'defense' });
    putUnit(state, 0, 1, 'white_trainee_rin'); // 未休止
    putUnit(state, 1, 0, 'white_trainee_rin', { disabledUntilTurn: 99 });
    const prog = addHand(state, 'neutral_hazy_heartbeat');
    state = expectOk(state, { type: 'CAST_SPELL', handUid: prog.uid, slot: 0 });
    state = expectOk(state, { type: 'ACTIVATE', sourceUid: prog.uid });
    expect(state.players[1].aura).toBe(8000 - (2 * 200 + 3 * 100)); // 7300
    expect(getActivateError(state, prog.uid)).toContain('本回合已经使用过');

    // 推进到己方下一个回合（全局回合 12）：休眠中，还需冷却 1 个己方回合
    state = cleanEndTurn(state);
    expect(state.active).toBe(1);
    state.players[0].deck = [inst(state, 'white_trainee_rin')];
    state = expectOk(state, { type: 'END_TURN' });
    expect(state.active).toBe(0);
    expect(state.turnNumber).toBe(12);
    const errDormant = getActivateError(state, prog.uid);
    expect(errDormant).toContain('休眠中');
    expect(errDormant).toContain('还需冷却 1 个己方回合');
    expect(applyAction(state, { type: 'ACTIVATE', sourceUid: prog.uid }).ok).toBe(false);

    // 再经过一个己方回合（全局回合 14）：休眠结束，可以再次发动
    state = cleanEndTurn(state);
    state = expectOk(state, { type: 'END_TURN' });
    expect(state.active).toBe(0);
    expect(state.turnNumber).toBe(14);
    expect(getActivateError(state, prog.uid)).toBeNull();
    state = expectOk(state, { type: 'ACTIVATE', sourceUid: prog.uid });
    expect(state.players[1].aura).toBe(7300 - 700); // 6600

    // 场上没有休止角色且没有雾气指示物时不能发动
    const none = blank('hero_rinne');
    const p2 = addHand(none, 'neutral_hazy_heartbeat');
    const cast2 = expectOk(none, { type: 'CAST_SPELL', handUid: p2.uid, slot: 0 });
    expect(getActivateError(cast2, p2.uid)).toContain('没有休止角色或雾气指示物');
  });
});

// ───────────────────────── 桃 新主角 和泉 渚 与专属 8 卡 ─────────────────────────

describe('桃 和泉渚与专属 8 卡（共演）', () => {
  it('报恩与入职日：UR KEY 即兴；检索名字带「和泉渚」的角色卡并抽 1 张', () => {
    expect(CARD_MAP['nagisa_thanks_day']).toMatchObject({
      rarity: 'UR',
      key: true,
      type: 'instant',
      color: 'red',
      scope: 'character',
      heroId: 'hero_nagisa',
    });
    let state = blank('hero_nagisa');
    const cook = inst(state, 'nagisa_cook');
    const moon = inst(state, 'nagisa_moonlit_pool');
    state.players[0].deck = [cook, moon, inst(state, 'red_sweet_singer'), inst(state, 'white_rehearsal')];
    const card = addHand(state, 'nagisa_thanks_day');
    state = expectOk(state, { type: 'CAST_SPELL', handUid: card.uid });
    expect(state.pending?.kind).toBe('select_deck');
    expect([...(state.pending?.candidates ?? [])].sort()).toEqual([cook.uid, moon.uid].sort());
    state = expectOk(state, { type: 'RESOLVE_PENDING', uid: cook.uid });
    expect(state.pending).toBeNull();
    expect(state.players[0].hand.map((c) => c.cardId)).toEqual(['nagisa_cook', 'nagisa_moonlit_pool']);

    const none = blank('hero_nagisa');
    none.players[0].deck = [inst(none, 'white_rehearsal')];
    const c2 = addHand(none, 'nagisa_thanks_day');
    expect(getSpellCastError(none, c2.uid)).toContain('没有名字带有「和泉渚」');
  });

  it('厨娘-和泉渚：SR 角色 交接 1 · 1800/600；登场连续 2 次选择添加喝彩标记或回复 800 气场（可超上限）', () => {
    expect(CARD_MAP['nagisa_cook']).toMatchObject({
      rarity: 'SR',
      type: 'character',
      relay: 1,
      atk: 1800,
      def: 600,
      heroId: 'hero_nagisa',
    });
    let state = blank('hero_nagisa');
    state.players[0].aura = 7600;
    const fodder = putUnit(state, 0, 0, 'white_trainee_rin');
    const card = addHand(state, 'nagisa_cook');
    state = expectOk(state, {
      type: 'SUMMON',
      handUid: card.uid,
      slot: 1,
      position: 'attack',
      relayUids: [fodder.uid],
    });
    const cookUid = state.players[0].units[1]!.uid;
    expect(state.pending?.kind).toBe('select_cook_mode');
    expect(state.pending?.candidates).toEqual(['mark', 'heal']);
    expect(state.pending?.meta?.remaining).toBe(2);
    state = expectOk(state, { type: 'RESOLVE_PENDING', uid: 'mark' });
    expect(state.players[0].units[1]!.marks).toBe(1);
    expect(state.pending?.kind).toBe('select_cook_mode');
    expect(state.pending?.meta?.remaining).toBe(1);
    state = expectOk(state, { type: 'RESOLVE_PENDING', uid: 'heal' });
    expect(state.pending).toBeNull();
    expect(state.players[0].aura).toBe(8400); // 7600 + 800，可超过上限
    expect(state.players[0].units[1]!.uid).toBe(cookUid);

    // 两次都选择添加标记：达到 2 枚上限后结束
    let s2 = blank('hero_nagisa');
    const f2 = putUnit(s2, 0, 0, 'white_trainee_rin');
    const c2 = addHand(s2, 'nagisa_cook');
    s2 = expectOk(s2, { type: 'SUMMON', handUid: c2.uid, slot: 1, position: 'attack', relayUids: [f2.uid] });
    s2 = expectOk(s2, { type: 'RESOLVE_PENDING', uid: 'mark' });
    s2 = expectOk(s2, { type: 'RESOLVE_PENDING', uid: 'mark' });
    expect(s2.players[0].units[1]!.marks).toBe(2);
    expect(s2.pending).toBeNull();
    expect(atkOf(s2.players[0].units[1]!)).toBe(1800 + 1000);
  });

  it('回转光流：SR 节目 发动；添加喝彩标记，或摘除标记为自身添加喝彩指示物（每回合 1 次）', () => {
    expect(CARD_MAP['nagisa_turn_light']).toMatchObject({
      rarity: 'SR',
      type: 'program',
      activate: true,
      heroId: 'hero_nagisa',
    });
    // 没有友方角色时不能发动
    let empty = blank('hero_nagisa');
    const pe = addHand(empty, 'nagisa_turn_light');
    empty = expectOk(empty, { type: 'CAST_SPELL', handUid: pe.uid });
    expect(getActivateError(empty, empty.players[0].programs[0]!.uid)).toContain('没有可以放置或摘除');

    // 添加分支
    let state = blank('hero_nagisa');
    const prog = addHand(state, 'nagisa_turn_light');
    state = expectOk(state, { type: 'CAST_SPELL', handUid: prog.uid });
    const progUid = state.players[0].programs[0]!.uid;
    const u1 = putUnit(state, 0, 0, 'white_trainee_rin');
    const u2 = putUnit(state, 0, 1, 'nagisa_moonlit_pool');
    state = expectOk(state, { type: 'ACTIVATE', sourceUid: progUid });
    expect(state.pending?.kind).toBe('select_turn_mode');
    expect(state.pending?.candidates).toEqual(['add']); // 两张友方角色均没有标记，只能选择添加
    state = expectOk(state, { type: 'RESOLVE_PENDING', uid: 'add' });
    expect(state.pending?.kind).toBe('select_target');
    expect([...(state.pending?.candidates ?? [])].sort()).toEqual([u1.uid, u2.uid].sort());
    state = expectOk(state, { type: 'RESOLVE_PENDING', uid: u1.uid });
    expect(state.players[0].units[0]!.marks).toBe(1);
    expect(state.players[0].programs[0]!.cheerCounters ?? 0).toBe(0);
    expect(getActivateError(state, progUid)).toContain('已经使用过');

    // 摘除分支：把 1 枚标记转为喝彩指示物，并同步全局 +100/+100（月下潭翻倍）
    let s2 = blank('hero_nagisa');
    const p2 = addHand(s2, 'nagisa_turn_light');
    s2 = expectOk(s2, { type: 'CAST_SPELL', handUid: p2.uid });
    const prog2Uid = s2.players[0].programs[0]!.uid;
    const a = putUnit(s2, 0, 0, 'white_trainee_rin', { marks: 1 });
    putUnit(s2, 0, 1, 'nagisa_moonlit_pool');
    s2 = expectOk(s2, { type: 'ACTIVATE', sourceUid: prog2Uid });
    s2 = expectOk(s2, { type: 'RESOLVE_PENDING', uid: 'remove' });
    expect(s2.pending?.kind).toBe('select_target');
    expect(s2.pending?.candidates).toEqual([a.uid]);
    s2 = expectOk(s2, { type: 'RESOLVE_PENDING', uid: a.uid });
    expect(s2.players[0].units[0]!.marks).toBe(0);
    expect(s2.players[0].programs[0]!.cheerCounters).toBe(1);
    expect(atkOf(s2.players[0].units[0]!)).toBe(1100);
    expect(defOf(s2.players[0].units[0]!)).toBe(1100);
    expect(atkOf(s2.players[0].units[1]!)).toBe(1200); // 月下潭：喝彩指示物增益翻倍（+200/+200）
    expect(defOf(s2.players[0].units[1]!)).toBe(1200);
  });

  it('汇流：R 即兴；检索记述有「喝彩标记」或「喝彩指示物」的法术卡（排除角色与无关法术）', () => {
    expect(CARD_MAP['nagisa_confluence']).toMatchObject({ rarity: 'R', type: 'instant', heroId: 'hero_nagisa' });
    let state = blank('hero_nagisa');
    const a = inst(state, 'red_cute_declaration');
    const b = inst(state, 'nagisa_turn_light');
    const c = inst(state, 'red_ribbon_stage');
    const char = inst(state, 'nagisa_cook');
    const plain = inst(state, 'white_rehearsal');
    state.players[0].deck = [a, b, c, char, plain];
    const card = addHand(state, 'nagisa_confluence');
    state = expectOk(state, { type: 'CAST_SPELL', handUid: card.uid });
    expect(state.pending?.kind).toBe('select_deck');
    expect([...(state.pending?.candidates ?? [])].sort()).toEqual([a.uid, b.uid, c.uid].sort());
    state = expectOk(state, { type: 'RESOLVE_PENDING', uid: a.uid });
    expect(state.players[0].hand.map((x) => x.cardId)).toEqual(['red_cute_declaration']);

    const none = blank('hero_nagisa');
    none.players[0].deck = [plain, char];
    const c2 = addHand(none, 'nagisa_confluence');
    expect(getSpellCastError(none, c2.uid)).toContain('没有记述有');
  });

  it('水下舞台-和泉渚：UR KEY 角色 交接 3 · 3000/3000 · 迷人；2 枚喝彩标记/指示物可代替 1 份交接素材；最多 5 枚喝彩标记', () => {
    expect(CARD_MAP['nagisa_underwater_stage']).toMatchObject({
      rarity: 'UR',
      key: true,
      type: 'character',
      relay: 3,
      relayCheerSubstitute: true,
      maxMarks: 5,
      keywords: ['charm'],
      atk: 3000,
      def: 3000,
    });
    let state = blank('hero_nagisa');
    const u1 = putUnit(state, 0, 0, 'white_trainee_rin', { marks: 2 });
    const u2 = putUnit(state, 0, 1, 'red_cheer_leader');
    const card = addHand(state, 'nagisa_underwater_stage');
    // 不使用喝彩素材时，2 名角色不足 3 份
    expect(getSummonError(state, card.uid, 2, 'attack', [u1.uid, u2.uid], 0)).toContain('需要合计 3 份交接素材');
    // 其他卡不能使用喝彩素材代替
    const sayo = addHand(state, 'red_center_sayo');
    expect(getSummonError(state, sayo.uid, 2, 'attack', [], 1)).toContain('不能用喝彩标记或喝彩指示物代替交接');
    // 2 名角色 + 1 份喝彩素材（消耗 2 枚标记）→ 合法登场
    state = expectOk(state, {
      type: 'SUMMON',
      handUid: card.uid,
      slot: 2,
      position: 'attack',
      relayUids: [u1.uid, u2.uid],
      relayCheerSubs: 1,
    });
    expect(state.players[0].units[0]).toBeNull();
    expect(state.players[0].units[1]).toBeNull();
    const unit = state.players[0].units[2]!;
    expect(unit.cardId).toBe('nagisa_underwater_stage');
    expect(unit.keywords).toContain('charm');
    expect(state.players[0].backstage.map((c) => c.cardId)).toEqual(expect.arrayContaining(['white_trainee_rin', 'red_cheer_leader']));

    // 喝彩素材不足：没有标记 / 指示物时不能用代替
    let poor = blank('hero_nagisa');
    const p1 = putUnit(poor, 0, 0, 'white_trainee_rin');
    const p2 = putUnit(poor, 0, 1, 'red_cheer_leader');
    const pc = addHand(poor, 'nagisa_underwater_stage');
    expect(getSummonError(poor, pc.uid, 2, 'attack', [p1.uid, p2.uid], 1)).toContain('喝彩标记与喝彩指示物不足');

    // 也可消耗节目法术上的喝彩指示物：2 名角色 + 2 枚指示物代替 1 份
    let viaCounter = blank('hero_nagisa');
    const q1 = putUnit(viaCounter, 0, 0, 'white_trainee_rin');
    const q2 = putUnit(viaCounter, 0, 1, 'red_cheer_leader');
    viaCounter.players[0].programs[0] = {
      uid: 'cheerprog',
      cardId: 'red_ribbon_stage',
      owner: 0,
      cheerCounters: 2,
    };
    const qc = addHand(viaCounter, 'nagisa_underwater_stage');
    viaCounter = expectOk(viaCounter, {
      type: 'SUMMON',
      handUid: qc.uid,
      slot: 2,
      position: 'defense',
      relayUids: [q1.uid, q2.uid],
      relayCheerSubs: 1,
    });
    expect(viaCounter.players[0].programs[0]!.cheerCounters).toBe(0);
    expect(viaCounter.players[0].units[2]?.cardId).toBe('nagisa_underwater_stage');

    // 最多 5 枚喝彩标记；超过后不能再被选为放置对象
    let four = blank('hero_nagisa');
    putUnit(four, 0, 0, 'nagisa_underwater_stage');
    const uUid = four.players[0].units[0]!.uid;
    for (let i = 1; i <= 5; i += 1) {
      const cheer = addHand(four, 'red_full_cheer');
      four = expectOk(four, { type: 'CAST_SPELL', handUid: cheer.uid });
      four = expectOk(four, { type: 'RESOLVE_PENDING', uid: uUid });
      expect(four.players[0].units[0]!.marks, `第 ${i} 枚`).toBe(i);
    }
    expect(atkOf(four.players[0].units[0]!)).toBe(3000 + 5 * 500);
    const fifth = addHand(four, 'red_full_cheer');
    expect(getSpellCastError(four, fifth.uid)).toBeNull();
    four = expectOk(four, { type: 'CAST_SPELL', handUid: fifth.uid });
    expect(four.pending).toBeNull(); // 没有可放置目标：仅结算回复，不再增加标记
    expect(four.players[0].units[0]!.marks).toBe(5);
  });

  it('灯·心跳舞台：水下舞台最多 5 枚，但仅在「达到 2 枚」时触发场地抽 1（每回合 1 次）', () => {
    let state = blank('hero_nagisa');
    state.players[0].deck = [inst(state, 'white_rehearsal'), inst(state, 'white_rehearsal'), inst(state, 'white_rehearsal')];
    const field = addHand(state, 'akari_heart_stage');
    state = expectOk(state, { type: 'CAST_SPELL', handUid: field.uid });
    putUnit(state, 0, 0, 'nagisa_underwater_stage');
    const uid = state.players[0].units[0]!.uid;
    // 第 1 枚：不抽
    let cheer = addHand(state, 'red_full_cheer');
    state = expectOk(state, { type: 'CAST_SPELL', handUid: cheer.uid });
    state = expectOk(state, { type: 'RESOLVE_PENDING', uid });
    expect(state.players[0].hand).toHaveLength(0);
    // 第 2 枚：抽 1
    cheer = addHand(state, 'red_full_cheer');
    state = expectOk(state, { type: 'CAST_SPELL', handUid: cheer.uid });
    state = expectOk(state, { type: 'RESOLVE_PENDING', uid });
    expect(state.players[0].units[0]!.marks).toBe(2);
    expect(state.players[0].hand).toHaveLength(1);
    expect(state.players[0].fieldUsedThisTurn).toBe(true);
    // 第 3 枚：已触发过，不再视为「达到 2 枚」
    cheer = addHand(state, 'red_full_cheer');
    state = expectOk(state, { type: 'CAST_SPELL', handUid: cheer.uid });
    state = expectOk(state, { type: 'RESOLVE_PENDING', uid });
    expect(state.players[0].units[0]!.marks).toBe(3);
    expect(state.players[0].hand).toHaveLength(1); // 仍只有第 2 枚时抽到的 1 张
  });

  it('月下潭-和泉渚：被添加喝彩标记时额外 +100/+100；受到的喝彩指示物增益翻倍', () => {
    expect(CARD_MAP['nagisa_moonlit_pool']).toMatchObject({
      rarity: 'SR',
      type: 'character',
      atk: 1000,
      def: 1000,
    });
    let state = blank('hero_nagisa');
    putUnit(state, 0, 0, 'nagisa_moonlit_pool');
    const uid = state.players[0].units[0]!.uid;
    let cheer = addHand(state, 'red_full_cheer');
    state = expectOk(state, { type: 'CAST_SPELL', handUid: cheer.uid });
    state = expectOk(state, { type: 'RESOLVE_PENDING', uid });
    expect(state.players[0].units[0]!.marks).toBe(1);
    expect(atkOf(state.players[0].units[0]!)).toBe(1000 + 500 + 100);
    expect(defOf(state.players[0].units[0]!)).toBe(1000 + 100);
    cheer = addHand(state, 'red_full_cheer');
    state = expectOk(state, { type: 'CAST_SPELL', handUid: cheer.uid });
    state = expectOk(state, { type: 'RESOLVE_PENDING', uid });
    expect(state.players[0].units[0]!.marks).toBe(2);
    expect(atkOf(state.players[0].units[0]!)).toBe(1000 + 1000 + 200);
    expect(defOf(state.players[0].units[0]!)).toBe(1000 + 200);
  });

  it('温柔的相遇：R 即兴；为己方 1 张节目法术放 1 枚喝彩指示物并回复 500 气场（可超过上限）', () => {
    expect(CARD_MAP['nagisa_gentle_meeting']).toMatchObject({ rarity: 'R', type: 'instant', heroId: 'hero_nagisa' });
    // 没有节目法术时不能施放
    const none = blank('hero_nagisa');
    const nc = addHand(none, 'nagisa_gentle_meeting');
    expect(getSpellCastError(none, nc.uid)).toContain('没有节目法术');

    let state = blank('hero_nagisa');
    state.players[0].aura = 7600;
    const prog = addHand(state, 'red_ribbon_stage');
    state = expectOk(state, { type: 'CAST_SPELL', handUid: prog.uid });
    const progUid = state.players[0].programs[0]!.uid;
    const w = putUnit(state, 0, 0, 'white_trainee_rin');
    putUnit(state, 0, 1, 'nagisa_moonlit_pool');
    const card = addHand(state, 'nagisa_gentle_meeting');
    state = expectOk(state, { type: 'CAST_SPELL', handUid: card.uid });
    expect(state.players[0].aura).toBe(8100); // 7600 + 500，可超过上限
    expect(state.pending?.kind).toBe('select_program');
    expect(state.pending?.candidates).toEqual([progUid]);
    state = expectOk(state, { type: 'RESOLVE_PENDING', uid: progUid });
    expect(state.players[0].programs[0]!.cheerCounters).toBe(1);
    expect(atkOf(state.players[0].units[0]!)).toBe(1100);
    expect(defOf(state.players[0].units[0]!)).toBe(1100);
    expect(atkOf(state.players[0].units[1]!)).toBe(1200);
    expect(defOf(state.players[0].units[1]!)).toBe(1200);
    expect(w.uid).toBe(state.players[0].units[0]!.uid);
  });

  it('映月-和泉渚：R 角色 400/1200 发动；选择自己 1 张节目法术放置 1 枚喝彩指示物（每回合 1 次）', () => {
    expect(CARD_MAP['nagisa_moon_reflection']).toMatchObject({
      rarity: 'R',
      type: 'character',
      activate: true,
      atk: 400,
      def: 1200,
    });
    let state = blank('hero_nagisa');
    const unit = putUnit(state, 0, 0, 'nagisa_moon_reflection');
    expect(getActivateError(state, unit.uid)).toContain('没有节目法术');
    const prog = addHand(state, 'red_ribbon_stage');
    state = expectOk(state, { type: 'CAST_SPELL', handUid: prog.uid });
    const progUid = state.players[0].programs[0]!.uid;
    expect(getActivateError(state, unit.uid)).toBeNull();
    // 另一个友方角色也能获得指示物加成
    putUnit(state, 0, 1, 'white_trainee_rin');
    state = expectOk(state, { type: 'ACTIVATE', sourceUid: unit.uid });
    expect(state.pending?.kind).toBe('select_program');
    expect(state.pending?.candidates).toEqual([progUid]);
    state = expectOk(state, { type: 'RESOLVE_PENDING', uid: progUid });
    expect(state.players[0].programs[0]!.cheerCounters).toBe(1);
    expect(atkOf(state.players[0].units[1]!)).toBe(1100);
    expect(getActivateError(state, unit.uid)).toContain('已经使用过');
  });
});

// ───────────────────────── 中立 新一批（9）· 共演 ─────────────────────────

function rngStateForDie(die: number): number {
  for (let s = 0; s < 5000; s += 1) {
    let x = (s + 0x6d2b79f5) >>> 0;
    let t = x;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    const r = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    if (1 + Math.floor(r * 6) === die) return s;
  }
  throw new Error(`找不到掷出 ${die} 点的 rngState`);
}

describe('中立 新一批（9）：飞鸟与游鱼 / 商店街采购 / 合宿日的早餐 / 呵护（共演）', () => {
  it('新卡数据与 unsettled weather 组合标记：4 张新卡带标记，组合成员为神宫寺其方 / 天隙凛音 / 和泉渚', () => {
    const tagged = ['neutral_camp_breakfast', 'neutral_sea_fog', 'neutral_current_ionize', 'neutral_dawn_fog_moon_rain'];
    for (const id of tagged) {
      expect(CARD_MAP[id], id).toMatchObject({ color: 'white', scope: 'neutral', unitTag: 'unsettled weather' });
      expect(isCardInHeroPool(CARD_MAP[id], 'hero_nagisa'), id).toBe(true);
      expect(isCardInHeroPool(CARD_MAP[id], 'hero_rinne'), id).toBe(true);
      expect(isCardInHeroPool(CARD_MAP[id], 'hero_kihou'), id).toBe(true);
      expect(isCardInHeroPool(CARD_MAP[id], 'hero_mio'), id).toBe(false);
    }
    expect(CARD_MAP['neutral_birds_fish']).toMatchObject({ type: 'program', rarity: 'R', activate: true });
    expect(CARD_MAP['neutral_shopping_street']).toMatchObject({ type: 'instant', rarity: 'SR' });
    expect(CARD_MAP['neutral_care']).toMatchObject({ type: 'instant', rarity: 'SR' });
    expect(CARD_MAP['neutral_holiday_rain']).toMatchObject({ type: 'instant', rarity: 'R' });
  });

  it('飞鸟与游鱼：节目 发动；连续 2 次选择「减少对方 300 气场」或「增加我方 300 气场（可突破上限）」；每回合 1 次', () => {
    let state = blank('hero_nagisa');
    state.players[0].aura = 8300;
    state.players[1].aura = 1000;
    const prog = addHand(state, 'neutral_birds_fish');
    state = expectOk(state, { type: 'CAST_SPELL', handUid: prog.uid });
    const progUid = state.players[0].programs[0]!.uid;
    expect(getActivateError(state, progUid)).toBeNull();
    state = expectOk(state, { type: 'ACTIVATE', sourceUid: progUid });
    expect(state.pending?.kind).toBe('select_bird_fish_mode');
    expect(state.pending?.candidates).toEqual(['reduce', 'gain']);
    expect(state.pending?.meta?.remaining).toBe(2);
    state = expectOk(state, { type: 'RESOLVE_PENDING', uid: 'gain' });
    expect(state.players[0].aura).toBe(8600); // 8300 + 300，可突破上限
    expect(state.players[1].aura).toBe(1000);
    expect(state.pending?.kind).toBe('select_bird_fish_mode');
    expect(state.pending?.meta?.remaining).toBe(1);
    state = expectOk(state, { type: 'RESOLVE_PENDING', uid: 'reduce' });
    expect(state.players[0].aura).toBe(8600);
    expect(state.players[1].aura).toBe(700);
    expect(state.pending).toBeNull();
    expect(getActivateError(state, progUid)).toContain('已经使用过');

    // 击穿对方气场：立即结束，不再进入第二次选择
    let lethal = blank('hero_nagisa');
    lethal.players[1].aura = 200;
    const p2 = addHand(lethal, 'neutral_birds_fish');
    lethal = expectOk(lethal, { type: 'CAST_SPELL', handUid: p2.uid });
    lethal = expectOk(lethal, { type: 'ACTIVATE', sourceUid: lethal.players[0].programs[0]!.uid });
    lethal = expectOk(lethal, { type: 'RESOLVE_PENDING', uid: 'reduce' });
    expect(lethal.players[1].aura).toBe(0);
    expect(lethal.phase).toBe('ended');
    expect(lethal.winner).toBe(0);
    expect(lethal.pending).toBeNull();
  });

  it('商店街采购：从 3 个选项中不重复选择 2 个（+500 气场可超上限 / 抽 1 / 500/500 守备替身 Token）', () => {
    expect(CARD_MAP['neutral_shopping_street']).toMatchObject({ rarity: 'SR', type: 'instant' });
    let state = blank('hero_nagisa');
    state.players[0].aura = 7600;
    state.players[0].deck = [inst(state, 'white_rehearsal'), inst(state, 'white_rehearsal')];
    const card = addHand(state, 'neutral_shopping_street');
    state = expectOk(state, { type: 'CAST_SPELL', handUid: card.uid });
    expect(state.pending?.kind).toBe('select_shopping_mode');
    expect(state.pending?.candidates).toEqual(['heal', 'draw', 'token']);
    expect(state.pending?.meta?.remaining).toBe(2);
    // 选择 token
    state = expectOk(state, { type: 'RESOLVE_PENDING', uid: 'token' });
    const token = state.players[0].units.find((u) => u && u.isToken)!;
    expect(token).toBeTruthy();
    expect(token.name).toBe('替身');
    expect(atkOf(token)).toBe(500);
    expect(defOf(token)).toBe(500);
    expect(token.position).toBe('defense');
    expect(state.pending?.kind).toBe('select_shopping_mode');
    expect(state.pending?.candidates).toEqual(['heal', 'draw']);
    expect(state.pending?.meta?.remaining).toBe(1);
    // 再选择 +500 气场（可超过上限）
    state = expectOk(state, { type: 'RESOLVE_PENDING', uid: 'heal' });
    expect(state.pending).toBeNull();
    expect(state.players[0].aura).toBe(8100);
    expect(state.players[0].hand).toHaveLength(0);

    // 角色位已满：不提供 token，剩余 2 项必须全部结算（自动回复 + 抽 1）
    let full = blank('hero_nagisa');
    full.players[0].aura = 7600;
    for (let i = 0; i < 4; i += 1) putUnit(full, 0, i, 'white_trainee_rin');
    full.players[0].deck = [inst(full, 'white_rehearsal')];
    const c2 = addHand(full, 'neutral_shopping_street');
    full = expectOk(full, { type: 'CAST_SPELL', handUid: c2.uid });
    expect(full.pending).toBeNull();
    expect(full.players[0].aura).toBe(8100);
    expect(full.players[0].hand.map((c) => c.cardId)).toEqual(['white_rehearsal']);
    expect(full.players[0].units.filter(Boolean)).toHaveLength(4);
  });

  it('合宿日的早餐：unsettled weather SR 即兴；依次从卡组与后台选择角色卡和法术卡各 1 张加入手牌', () => {
    let state = blank('hero_rinne');
    const c1 = inst(state, 'nagisa_cook'); // 卡组角色
    const c2 = inst(state, 'white_trainee_rin'); // 卡组角色
    const s1 = inst(state, 'white_rehearsal'); // 卡组法术
    const s2 = inst(state, 'red_cute_declaration'); // 卡组法术
    const bsChar = inst(state, 'rinne_homecoming'); // 后台角色
    const bsSpell = inst(state, 'red_ribbon_stage'); // 后台法术
    state.players[0].deck = [c1, c2, s1, s2];
    state.players[0].backstage = [bsChar, bsSpell];
    const card = addHand(state, 'neutral_camp_breakfast');
    state = expectOk(state, { type: 'CAST_SPELL', handUid: card.uid });
    expect(state.pending?.kind).toBe('select_zone_card');
    expect(state.pending?.meta?.zoneStage).toBe('character');
    expect([...(state.pending?.candidates ?? [])].sort()).toEqual([c1.uid, c2.uid, bsChar.uid].sort());
    // 先从后台选择角色卡
    state = expectOk(state, { type: 'RESOLVE_PENDING', uid: bsChar.uid });
    expect(state.players[0].hand.map((c) => c.cardId)).toEqual(['rinne_homecoming']);
    expect(state.pending?.kind).toBe('select_zone_card');
    expect(state.pending?.meta?.zoneStage).toBe('spell');
    expect([...(state.pending?.candidates ?? [])].sort()).toEqual([s1.uid, s2.uid, bsSpell.uid].sort());
    // 再从后台选择法术卡
    state = expectOk(state, { type: 'RESOLVE_PENDING', uid: bsSpell.uid });
    expect(state.pending).toBeNull();
    expect(state.players[0].hand.map((c) => c.cardId).sort()).toEqual(['red_ribbon_stage', 'rinne_homecoming'].sort());
    // 结算后的即兴法术自身进入后台，被选走的角色卡与法术卡均已离开后台
    expect(state.players[0].backstage.map((c) => c.cardId)).toEqual(['neutral_camp_breakfast']);

    // 缺少角色卡或法术卡时不能施放
    const noSpell = blank('hero_rinne');
    noSpell.players[0].deck = [inst(noSpell, 'white_trainee_rin')];
    const cs = addHand(noSpell, 'neutral_camp_breakfast');
    expect(getSpellCastError(noSpell, cs.uid)).toContain('没有同时存在角色卡和法术卡');
  });

  it('呵护：使己方 1 个未休止角色休止，再从卡组检索 1 张与其同色的法术卡加入手牌', () => {
    let state = blank('hero_nagisa');
    const u = putUnit(state, 0, 0, 'white_trainee_rin'); // 白色未休止
    putUnit(state, 0, 1, 'white_trainee_rin', { disabledUntilTurn: 12 }); // 已休止，不可选
    putUnit(state, 1, 0, 'red_cheer_leader'); // 敌方不参与
    const whiteSpell = inst(state, 'white_rehearsal');
    const whiteSpell2 = inst(state, 'white_stage_support');
    const redSpell = inst(state, 'red_heartbeat');
    const whiteChar = inst(state, 'white_trainee_rin');
    state.players[0].deck = [whiteSpell, redSpell, whiteChar, whiteSpell2];
    const card = addHand(state, 'neutral_care');
    state = expectOk(state, { type: 'CAST_SPELL', handUid: card.uid });
    expect(state.pending?.kind).toBe('select_target');
    expect(state.pending?.candidates).toEqual([u.uid]);
    state = expectOk(state, { type: 'RESOLVE_PENDING', uid: u.uid });
    expect(isResting(state, state.players[0].units[0]!)).toBe(true);
    expect(state.pending?.kind).toBe('select_deck');
    expect([...(state.pending?.candidates ?? [])].sort()).toEqual([whiteSpell.uid, whiteSpell2.uid].sort());
    state = expectOk(state, { type: 'RESOLVE_PENDING', uid: whiteSpell.uid });
    expect(state.pending).toBeNull();
    expect(state.players[0].hand.map((c) => c.cardId)).toEqual(['white_rehearsal']);

    const none = blank('hero_nagisa');
    putUnit(none, 0, 0, 'white_trainee_rin', { disabledUntilTurn: 12 });
    const c2 = addHand(none, 'neutral_care');
    expect(getSpellCastError(none, c2.uid)).toContain('没有不处于休止状态的友方角色');
  });
});

describe('中立 新一批（9）：心情晴雨表 / 海雾 / 洋流电离 / 天明雾月雨 / 假期与雨（共演）', () => {
  it('心情晴雨表：UR KEY 节目 发动；6 面骰子 1-6 分别结算（1 失去 500 / 2 对方抽 1 / 3 随机退场己方 / 4 随机退场敌方 / 5 抽 1 / 6 回复 500 上限 8000）', () => {
    expect(CARD_MAP['neutral_mood_barometer']).toMatchObject({
      rarity: 'UR',
      key: true,
      type: 'program',
      activate: true,
    });
    const base = () => {
      let s = blank('hero_nagisa');
      s.players[0].aura = 7000;
      s.players[0].deck = [inst(s, 'white_rehearsal'), inst(s, 'white_rehearsal')];
      const card = addHand(s, 'neutral_mood_barometer');
      s = expectOk(s, { type: 'CAST_SPELL', handUid: card.uid });
      const progUid = s.players[0].programs[0]!.uid;
      return { s, progUid };
    };
    // 1：失去我方 500
    {
      const { s, progUid } = base();
      s.rngState = rngStateForDie(1);
      const after = expectOk(s, { type: 'ACTIVATE', sourceUid: progUid });
      expect(after.players[0].aura).toBe(6500);
      expect(after.players[1].aura).toBe(MAX_AURA);
      expect(after.pending).toBeNull();
      expect(getActivateError(after, progUid)).toContain('已经使用过');
    }
    // 2：对手抽 1
    {
      const { s, progUid } = base();
      s.players[1].deck = [inst(s, 'white_rehearsal')];
      s.rngState = rngStateForDie(2);
      const after = expectOk(s, { type: 'ACTIVATE', sourceUid: progUid });
      expect(after.players[1].hand.map((c) => c.cardId)).toEqual(['white_rehearsal']);
      expect(after.players[0].aura).toBe(7000);
    }
    // 3：随机退场我方 1 个角色（非破坏，送入后台）
    {
      const { s, progUid } = base();
      putUnit(s, 0, 0, 'white_trainee_rin');
      s.rngState = rngStateForDie(3);
      const after = expectOk(s, { type: 'ACTIVATE', sourceUid: progUid });
      expect(after.players[0].units[0]).toBeNull();
      expect(after.players[0].backstage.map((c) => c.cardId)).toContain('white_trainee_rin');
    }
    // 4：随机退场敌方 1 个角色
    {
      const { s, progUid } = base();
      putUnit(s, 1, 0, 'red_cheer_leader');
      putUnit(s, 0, 0, 'white_trainee_rin');
      s.rngState = rngStateForDie(4);
      const after = expectOk(s, { type: 'ACTIVATE', sourceUid: progUid });
      expect(after.players[1].units[0]).toBeNull();
      expect(after.players[1].backstage.map((c) => c.cardId)).toContain('red_cheer_leader');
      expect(after.players[0].units[0]?.cardId).toBe('white_trainee_rin');
    }
    // 5：自己抽 1
    {
      const { s, progUid } = base();
      s.rngState = rngStateForDie(5);
      const after = expectOk(s, { type: 'ACTIVATE', sourceUid: progUid });
      expect(after.players[0].hand.map((c) => c.cardId)).toEqual(['white_rehearsal']);
      expect(after.players[0].deck).toHaveLength(1);
    }
    // 6：回复我方 500（不超过上限 8000）
    {
      const { s, progUid } = base();
      s.rngState = rngStateForDie(6);
      const after = expectOk(s, { type: 'ACTIVATE', sourceUid: progUid });
      expect(after.players[0].aura).toBe(7500);
      const cap = base();
      cap.s.players[0].aura = 7800;
      cap.s.rngState = rngStateForDie(6);
      const capped = expectOk(cap.s, { type: 'ACTIVATE', sourceUid: cap.progUid });
      expect(capped.players[0].aura).toBe(MAX_AURA);
    }
  });

  it('海雾：unsettled weather SR 节目 · 休眠 2 · 发动退场己方 1 个角色，再选择获得等同于其交接数的喝彩指示物或为对方添加等量雾气', () => {
    expect(CARD_MAP['neutral_sea_fog']).toMatchObject({
      rarity: 'SR',
      type: 'program',
      unitTag: 'unsettled weather',
      activate: true,
      dormant: 2,
    });
    let state = blank('hero_nagisa');
    const prog = addHand(state, 'neutral_sea_fog');
    state = expectOk(state, { type: 'CAST_SPELL', handUid: prog.uid });
    const progUid = state.players[0].programs[0]!.uid;
    // 没有友方角色时不可发动
    expect(getActivateError(state, progUid)).toContain('没有可以退场的角色');
    // 退场交接 3 的水下舞台 → 获得 3 个喝彩指示物
    putUnit(state, 0, 0, 'nagisa_underwater_stage');
    const other = putUnit(state, 0, 1, 'white_trainee_rin');
    const underwaterUid = state.players[0].units[0]!.uid;
    expect(getActivateError(state, progUid)).toBeNull();
    state = expectOk(state, { type: 'ACTIVATE', sourceUid: progUid });
    expect(state.pending?.kind).toBe('select_target');
    expect([...(state.pending?.candidates ?? [])].sort()).toEqual([underwaterUid, other.uid].sort());
    state = expectOk(state, { type: 'RESOLVE_PENDING', uid: underwaterUid });
    expect(state.players[0].units[0]).toBeNull();
    expect(state.players[0].backstage.map((c) => c.cardId)).toContain('nagisa_underwater_stage');
    expect(state.pending?.kind).toBe('select_sea_fog_mode');
    expect(state.pending?.candidates).toEqual(['counter', 'fog']);
    expect(state.pending?.meta?.value).toBe(3);
    state = expectOk(state, { type: 'RESOLVE_PENDING', uid: 'counter' });
    expect(state.pending).toBeNull();
    expect(state.players[0].programs[0]!.cheerCounters).toBe(3);
    expect(atkOf(state.players[0].units[1]!)).toBe(1300); // 白板 1000 + 3×100
    expect(defOf(state.players[0].units[1]!)).toBe(1300);
    // 休眠 2：接下来 2 个己方回合不能再次发动
    state.turnNumber = 12;
    expect(getActivateError(state, progUid)).toContain('休眠中');
    expect(getActivateError(state, progUid)).toContain('还需冷却 2 个己方回合');
    state.turnNumber = 14;
    expect(getActivateError(state, progUid)).toContain('还需冷却 1 个己方回合');
    state.turnNumber = 16;
    expect(getActivateError(state, progUid)).toBeNull();

    // 雾气分支：退场交接 1 的闪耀 Center·小夜 → 对方 +1 雾气
    let fogCase = blank('hero_nagisa');
    const fp = addHand(fogCase, 'neutral_sea_fog');
    fogCase = expectOk(fogCase, { type: 'CAST_SPELL', handUid: fp.uid });
    const fUid = fogCase.players[0].programs[0]!.uid;
    putUnit(fogCase, 0, 0, 'red_center_sayo');
    const sayoUid = fogCase.players[0].units[0]!.uid;
    fogCase = expectOk(fogCase, { type: 'ACTIVATE', sourceUid: fUid });
    fogCase = expectOk(fogCase, { type: 'RESOLVE_PENDING', uid: sayoUid });
    expect(fogCase.pending?.meta?.value).toBe(1);
    fogCase = expectOk(fogCase, { type: 'RESOLVE_PENDING', uid: 'fog' });
    expect(fogCase.players[1].fog).toBe(1);
    expect(fogCase.players[0].programs[0]!.cheerCounters ?? 0).toBe(0);
  });

  it('洋流电离：unsettled weather SR 节目 · 休眠 2 · 休止己方 1 个角色后按己方场上休止角色数量连续选择效果', () => {
    expect(CARD_MAP['neutral_current_ionize']).toMatchObject({
      rarity: 'SR',
      type: 'program',
      unitTag: 'unsettled weather',
      activate: true,
      dormant: 2,
    });
    let state = blank('hero_nagisa');
    state.players[1].aura = 8000;
    state.players[0].deck = [inst(state, 'white_rehearsal'), inst(state, 'white_rehearsal')];
    const card = addHand(state, 'neutral_current_ionize');
    state = expectOk(state, { type: 'CAST_SPELL', handUid: card.uid });
    const progUid = state.players[0].programs[0]!.uid;
    expect(getActivateError(state, progUid)).toContain('没有可以休止的角色');
    const u1 = putUnit(state, 0, 0, 'white_trainee_rin');
    putUnit(state, 0, 1, 'red_cheer_leader', { disabledUntilTurn: 12 }); // 已休止
    const memberChar = inst(state, 'nagisa_cook');
    const nonMemberChar = inst(state, 'red_sweet_singer');
    const backstageSpell = inst(state, 'red_ribbon_stage');
    state.players[0].backstage = [memberChar, nonMemberChar, backstageSpell];
    state = expectOk(state, { type: 'ACTIVATE', sourceUid: progUid });
    expect(state.pending?.kind).toBe('select_target');
    state = expectOk(state, { type: 'RESOLVE_PENDING', uid: u1.uid });
    expect(isResting(state, state.players[0].units[0]!)).toBe(true);
    // 休止角色：u1 + u2 = 2 → 2 次选择
    expect(state.pending?.kind).toBe('select_ionize_mode');
    expect(state.pending?.candidates).toEqual(['draw', 'counter', 'reduce', 'char']);
    expect(state.pending?.meta?.remaining).toBe(2);
    // 选择 1：为洋流电离添加 1 个喝彩指示物
    state = expectOk(state, { type: 'RESOLVE_PENDING', uid: 'counter' });
    expect(state.players[0].programs[0]!.cheerCounters).toBe(1);
    expect(state.pending?.kind).toBe('select_ionize_mode');
    expect(state.pending?.meta?.remaining).toBe(1);
    // 选择 2：从后台将成员角色卡加入手牌（仅 nagisa_cook 可选）
    state = expectOk(state, { type: 'RESOLVE_PENDING', uid: 'char' });
    expect(state.pending?.kind).toBe('select_ionize_char');
    expect(state.pending?.candidates).toEqual([memberChar.uid]);
    state = expectOk(state, { type: 'RESOLVE_PENDING', uid: memberChar.uid });
    expect(state.pending).toBeNull();
    expect(state.players[0].hand.map((c) => c.cardId)).toEqual(['nagisa_cook']);
    expect(state.players[0].backstage.map((c) => c.cardId).sort()).toEqual(['red_ribbon_stage', 'red_sweet_singer'].sort());
    // 喝彩指示物全局 +100/+100
    expect(atkOf(state.players[0].units[0]!)).toBe(1100);
    expect(defOf(state.players[0].units[0]!)).toBe(1100);
    expect(atkOf(state.players[0].units[1]!)).toBe(600);
    // 休眠 2
    state.turnNumber = 12;
    expect(getActivateError(state, progUid)).toContain('休眠中');

    // 选择「抽 1」与「减少对方 400 气场」
    let drawCase = blank('hero_nagisa');
    drawCase.players[0].deck = [inst(drawCase, 'white_rehearsal')];
    const dc = addHand(drawCase, 'neutral_current_ionize');
    drawCase = expectOk(drawCase, { type: 'CAST_SPELL', handUid: dc.uid });
    const du = putUnit(drawCase, 0, 0, 'white_trainee_rin');
    drawCase = expectOk(drawCase, { type: 'ACTIVATE', sourceUid: drawCase.players[0].programs[0]!.uid });
    drawCase = expectOk(drawCase, { type: 'RESOLVE_PENDING', uid: du.uid });
    expect(drawCase.pending?.candidates).toEqual(['draw', 'counter', 'reduce']);
    expect(drawCase.pending?.meta?.remaining).toBe(1);
    drawCase = expectOk(drawCase, { type: 'RESOLVE_PENDING', uid: 'draw' });
    expect(drawCase.pending).toBeNull();
    expect(drawCase.players[0].hand.map((c) => c.cardId)).toEqual(['white_rehearsal']);

    let dmgCase = blank('hero_nagisa');
    dmgCase.players[1].aura = 8000;
    const mc = addHand(dmgCase, 'neutral_current_ionize');
    dmgCase = expectOk(dmgCase, { type: 'CAST_SPELL', handUid: mc.uid });
    const mu = putUnit(dmgCase, 0, 0, 'white_trainee_rin');
    dmgCase = expectOk(dmgCase, { type: 'ACTIVATE', sourceUid: dmgCase.players[0].programs[0]!.uid });
    dmgCase = expectOk(dmgCase, { type: 'RESOLVE_PENDING', uid: mu.uid });
    dmgCase = expectOk(dmgCase, { type: 'RESOLVE_PENDING', uid: 'reduce' });
    expect(dmgCase.players[1].aura).toBe(7600);
    expect(dmgCase.pending).toBeNull();
  });

  it('天明雾月雨：unsettled weather UR KEY 节目 · 休眠 X；发动后本回合额外 2 次登场，回合结束按实际额外登场数获得等量休眠回合；休眠中回合结束抽 1', () => {
    expect(CARD_MAP['neutral_dawn_fog_moon_rain']).toMatchObject({
      rarity: 'UR',
      key: true,
      type: 'program',
      unitTag: 'unsettled weather',
      activate: true,
      dormantX: true,
    });
    // 使用 2 次额外登场
    let state = blank('hero_nagisa');
    state.players[0].deck = [inst(state, 'white_rehearsal'), inst(state, 'white_rehearsal'), inst(state, 'white_rehearsal')];
    const prog = addHand(state, 'neutral_dawn_fog_moon_rain');
    state = expectOk(state, { type: 'CAST_SPELL', handUid: prog.uid });
    const progUid = state.players[0].programs[0]!.uid;
    const chars = [addHand(state, 'white_trainee_rin'), addHand(state, 'white_trainee_rin'), addHand(state, 'white_trainee_rin'), addHand(state, 'white_trainee_rin')];
    state = expectOk(state, { type: 'ACTIVATE', sourceUid: progUid });
    expect(state.players[0].extraSummonsLeft).toBe(2);
    expect(state.players[0].programs[0]!.dormantUntilTurn).toBeUndefined();
    // 第 1 次为常规登场
    state = expectOk(state, { type: 'SUMMON', handUid: chars[0].uid, slot: 0, position: 'attack' });
    expect(state.players[0].extraSummonsUsed).toBe(0);
    // 第 2、3 次为额外登场
    state = expectOk(state, { type: 'SUMMON', handUid: chars[1].uid, slot: 1, position: 'attack' });
    expect(state.players[0].extraSummonsUsed).toBe(1);
    expect(state.players[0].extraSummonsLeft).toBe(1);
    state = expectOk(state, { type: 'SUMMON', handUid: chars[2].uid, slot: 2, position: 'attack' });
    expect(state.players[0].extraSummonsUsed).toBe(2);
    expect(state.players[0].extraSummonsLeft).toBe(0);
    expect(getSummonError(state, chars[3].uid, 3, 'attack')).toContain('常规登场');
    // 回合结束：获得 2 个休眠回合（直到第 16 回合）
    state.players[0].hand = [];
    state = expectOk(state, { type: 'END_TURN' });
    expect(state.turnNumber).toBe(11);
    expect(state.players[0].programs[0]!.dormantUntilTurn).toBe(16);
    // 下一个己方回合（12）仍休眠 2 回合；该回合结束因处于休眠而抽 1
    state.turnNumber = 12;
    state.active = 0;
    state.players[0].deck = [inst(state, 'white_rehearsal'), inst(state, 'white_rehearsal')];
    state.players[0].hand = [];
    expect(getActivateError(state, progUid)).toContain('休眠中');
    expect(getActivateError(state, progUid)).toContain('还需冷却 2 个己方回合');
    state = expectOk(state, { type: 'END_TURN' });
    expect(state.players[0].hand.map((c) => c.cardId)).toEqual(['white_rehearsal']);
    expect(state.players[0].deck).toHaveLength(1);

    // 未使用额外登场：不进入休眠、不获得休眠抽牌，下一回合可再次发动
    let idle = blank('hero_nagisa');
    idle.players[0].deck = [inst(idle, 'white_rehearsal'), inst(idle, 'white_rehearsal')];
    const ic = addHand(idle, 'neutral_dawn_fog_moon_rain');
    idle = expectOk(idle, { type: 'CAST_SPELL', handUid: ic.uid });
    const iUid = idle.players[0].programs[0]!.uid;
    idle = expectOk(idle, { type: 'ACTIVATE', sourceUid: iUid });
    idle = expectOk(idle, { type: 'END_TURN' });
    expect(idle.players[0].programs[0]!.dormantUntilTurn).toBeUndefined();
    expect(idle.players[0].hand).toHaveLength(0);
    idle.turnNumber = 12;
    idle.active = 0;
    expect(getActivateError(idle, iUid)).toBeNull();

    // 仅使用 1 次额外登场：获得 1 个休眠回合（直到第 14 回合）
    let one = blank('hero_nagisa');
    one.players[0].deck = [inst(one, 'white_rehearsal')];
    const oc = addHand(one, 'neutral_dawn_fog_moon_rain');
    one = expectOk(one, { type: 'CAST_SPELL', handUid: oc.uid });
    const oUid = one.players[0].programs[0]!.uid;
    const a1 = addHand(one, 'white_trainee_rin');
    const a2 = addHand(one, 'white_trainee_rin');
    one = expectOk(one, { type: 'ACTIVATE', sourceUid: oUid });
    one = expectOk(one, { type: 'SUMMON', handUid: a1.uid, slot: 0, position: 'attack' });
    one = expectOk(one, { type: 'SUMMON', handUid: a2.uid, slot: 1, position: 'attack' });
    expect(one.players[0].extraSummonsUsed).toBe(1);
    one = expectOk(one, { type: 'END_TURN' });
    expect(one.players[0].programs[0]!.dormantUntilTurn).toBe(14);
    one.turnNumber = 12;
    one.active = 0;
    expect(getActivateError(one, oUid)).toContain('还需冷却 1 个己方回合');
    one.turnNumber = 14;
    one.active = 0;
    expect(getActivateError(one, oUid)).toBeNull();
  });

  it('假期与雨：选择双方场上任意 1 张法术卡（节目 / 场地）并破坏，送入持有者后台', () => {
    expect(CARD_MAP['neutral_holiday_rain']).toMatchObject({ rarity: 'R', type: 'instant' });
    let state = blank('hero_nagisa');
    const ownProg = addHand(state, 'red_ribbon_stage');
    state = expectOk(state, { type: 'CAST_SPELL', handUid: ownProg.uid });
    const ownField = addHand(state, 'white_gala_stage');
    state = expectOk(state, { type: 'CAST_SPELL', handUid: ownField.uid });
    const ownProgUid = state.players[0].programs[0]!.uid;
    const ownFieldUid = state.players[0].field!.uid;
    state.players[1].programs[0] = { uid: 'foe-prog', cardId: 'red_ribbon_stage', owner: 1 };
    state.players[1].field = { uid: 'foe-field', cardId: 'white_gala_stage', owner: 1 };

    const card = addHand(state, 'neutral_holiday_rain');
    expect(getSpellCastError(state, card.uid)).toBeNull();
    state = expectOk(state, { type: 'CAST_SPELL', handUid: card.uid });
    expect(state.pending?.kind).toBe('select_program');
    expect(state.pending?.meta?.programOp).toBe('destroy_spell');
    expect([...(state.pending?.candidates ?? [])].sort()).toEqual([ownProgUid, ownFieldUid, 'foe-prog', 'foe-field'].sort());
    // 破坏对方节目
    state = expectOk(state, { type: 'RESOLVE_PENDING', uid: 'foe-prog' });
    expect(state.pending).toBeNull();
    expect(state.players[1].programs[0]).toBeNull();
    expect(state.players[1].backstage.map((c) => c.cardId)).toContain('red_ribbon_stage');
    expect(state.players[0].programs[0]?.uid).toBe(ownProgUid);
    expect(state.players[1].field?.uid).toBe('foe-field');

    // 再破坏己方场地
    const card2 = addHand(state, 'neutral_holiday_rain');
    state = expectOk(state, { type: 'CAST_SPELL', handUid: card2.uid });
    state = expectOk(state, { type: 'RESOLVE_PENDING', uid: ownFieldUid });
    expect(state.players[0].field).toBeNull();
    expect(state.players[0].backstage.map((c) => c.cardId)).toContain('white_gala_stage');

    const none = blank('hero_nagisa');
    const c3 = addHand(none, 'neutral_holiday_rain');
    expect(getSpellCastError(none, c3.uid)).toContain('场上没有可以破坏的法术卡');
  });
});

describe('苍 月城澪与专属 8 卡（共演）', () => {
  it('英雄信息、卡池与发现池：蓝专属 8 张 + 蓝色通用 16 张；发现池为全部蓝色法术（不含角色）', () => {
    expect(HEROES.find((h) => h.id === 'hero_mio')).toMatchObject({
      name: '月城 澪',
      color: 'blue',
      skillName: '月下低语',
      skillText: '抽 1 张牌，然后选择 1 张手牌弃置。',
    });
    expect(cardsForHero('hero_mio')).toHaveLength(85);
    const pool = discoverBlueSpellPool();
    expect(pool.map((c) => c.id).sort()).toEqual(
      CARDS.filter((c) => c.color === 'blue' && c.type !== 'character')
        .map((c) => c.id)
        .sort(),
    );
    expect(pool.every((c) => c.color === 'blue' && c.type !== 'character')).toBe(true);
    expect(pool.map((c) => c.id)).toEqual(
      expect.arrayContaining(['mio_desire', 'mio_sunset_longing', 'mio_stage_tide', 'mio_true_curtain', 'blue_silence_requiem']),
    );
    expect(pool.some((c) => c.type === 'character')).toBe(false);
  });

  it('湖中仙女-月城澪：UR KEY 角色 交接 1 · 2000/100；登场与发动均可发现 1 张蓝色法术卡', () => {
    expect(CARD_MAP['mio_lake_fairy']).toMatchObject({ type: 'character', rarity: 'UR', key: true, relay: 1, atk: 2000, def: 100 });
    let state = blank('hero_mio');
    const fodder = putUnit(state, 0, 0, 'white_trainee_rin');
    const card = addHand(state, 'mio_lake_fairy');
    expect(getSummonError(state, card.uid, 1, 'attack')).toContain('交接');
    state = expectOk(state, { type: 'SUMMON', handUid: card.uid, slot: 1, position: 'attack', relayUids: [fodder.uid] });
    const unit = state.players[0].units[1]!;
    expect(unit.baseAtk).toBe(2000);
    expect(unit.baseDef).toBe(100);
    expect(state.players[0].backstage.some((c) => c.uid === fodder.uid)).toBe(true);
    // 登场：发现三选一（互不相同、均为蓝色法术卡）
    expect(state.pending?.kind).toBe('discover');
    const poolIds = new Set(discoverBlueSpellPool().map((c) => c.id));
    const cands = state.pending!.candidates;
    expect(cands).toHaveLength(3);
    expect(new Set(cands).size).toBe(3);
    for (const id of cands) expect(poolIds.has(id), id).toBe(true);
    const pick = cands[0];
    state = expectOk(state, { type: 'RESOLVE_PENDING', uid: pick });
    expect(state.pending).toBeNull();
    expect(state.players[0].hand.map((c) => c.cardId)).toEqual([pick]);
    expect(state.players[0].hand[0].uid).not.toBe(card.uid);

    // 发动：同一个己方回合可再发现 1 次
    state = expectOk(state, { type: 'ACTIVATE', sourceUid: unit.uid });
    expect(state.pending?.kind).toBe('discover');
    expect(state.pending?.candidates).toHaveLength(3);
    const pick2 = state.pending!.candidates[0];
    state = expectOk(state, { type: 'RESOLVE_PENDING', uid: pick2 });
    expect(state.players[0].hand.map((c) => c.cardId)).toEqual([pick, pick2]);
    expect(getActivateError(state, unit.uid)).toContain('已经使用过');
  });

  it('渴求：支付 500 气场，从卡组选 1 张「渴求」以外的即兴法术卡，将 2 张复制加入手牌（原卡留在卡组）', () => {
    expect(CARD_MAP['mio_desire']).toMatchObject({ type: 'instant', rarity: 'UR', key: true });
    let state = blank('hero_mio');
    state.players[0].deck = [inst(state, 'mio_desire'), inst(state, 'mio_sunset_longing'), inst(state, 'white_trainee_rin')];
    const desire = addHand(state, 'mio_desire');
    state = expectOk(state, { type: 'CAST_SPELL', handUid: desire.uid });
    expect(state.players[0].aura).toBe(MAX_AURA - 500);
    expect(state.pending?.kind).toBe('select_deck');
    const target = state.players[0].deck[1];
    expect(state.pending?.candidates).toEqual([target.uid]);
    state = expectOk(state, { type: 'RESOLVE_PENDING', uid: target.uid });
    expect(state.pending).toBeNull();
    expect(state.players[0].deck.map((c) => c.cardId)).toEqual(['mio_desire', 'mio_sunset_longing', 'white_trainee_rin']);
    const copies = state.players[0].hand.filter((c) => c.cardId === 'mio_sunset_longing');
    expect(copies).toHaveLength(2);
    expect(copies.every((c) => c.uid !== target.uid)).toBe(true);
    expect(state.players[0].backstage.map((c) => c.cardId)).toEqual(['mio_desire']);

    // 卡组只有白板角色（无法术）或气场不足时不能施放
    const noTarget = blank('hero_mio');
    noTarget.players[0].deck = [inst(noTarget, 'white_trainee_rin'), inst(noTarget, 'mio_desire')];
    const d2 = addHand(noTarget, 'mio_desire');
    expect(getSpellCastError(noTarget, d2.uid)).toContain('没有「渴求」以外的即兴法术卡');
    const poor = blank('hero_mio');
    poor.players[0].aura = 500;
    poor.players[0].deck = [inst(poor, 'mio_sunset_longing')];
    const d3 = addHand(poor, 'mio_desire');
    expect(getSpellCastError(poor, d3.uid)).toContain('气场不足');
  });

  it('憧憬夕阳：支付 500 扣除对方 600；先结算支付，垂危（气场不足上限一半）时额外再扣 600', () => {
    expect(CARD_MAP['mio_sunset_longing']).toMatchObject({ type: 'instant', rarity: 'SR' });
    let state = blank('hero_mio');
    state.players[0].aura = 4500; // 支付后 4000：等于上限一半，不属于垂危
    const c1 = addHand(state, 'mio_sunset_longing');
    state = expectOk(state, { type: 'CAST_SPELL', handUid: c1.uid });
    expect(state.players[0].aura).toBe(4000);
    expect(state.players[1].aura).toBe(MAX_AURA - 600);

    let crit = blank('hero_mio');
    crit.players[0].aura = 4400; // 支付后 3900 ＜ 4000 → 垂危
    const c2 = addHand(crit, 'mio_sunset_longing');
    crit = expectOk(crit, { type: 'CAST_SPELL', handUid: c2.uid });
    expect(crit.players[0].aura).toBe(3900);
    expect(crit.players[1].aura).toBe(MAX_AURA - 1200);

    const poor = blank('hero_mio');
    poor.players[0].aura = 500;
    const c3 = addHand(poor, 'mio_sunset_longing');
    expect(getSpellCastError(poor, c3.uid)).toContain('气场不足');
  });

  it('对影邀月-月城澪：登场 / 发动选择 100~600 档位，支付等量气场并 +舞台能力 / 经验；支付后垂危则获得迷人', () => {
    expect(CARD_MAP['mio_moon_shadow']).toMatchObject({ type: 'character', rarity: 'SR', atk: 1200, def: 100 });
    let state = blank('hero_mio');
    const card = addHand(state, 'mio_moon_shadow');
    state = expectOk(state, { type: 'SUMMON', handUid: card.uid, slot: 0, position: 'attack' });
    expect(state.pending?.kind).toBe('select_pay_tier');
    expect(state.pending?.candidates).toEqual(['100', '200', '300', '400', '500', '600']);
    state = expectOk(state, { type: 'RESOLVE_PENDING', uid: '400' });
    const unit = state.players[0].units[0]!;
    expect(state.players[0].aura).toBe(MAX_AURA - 400);
    expect(atkOf(unit)).toBe(1200 + 400);
    expect(defOf(unit)).toBe(100 + 400);
    expect(unit.keywords).not.toContain('charm');
    // 同一回合的「发动」再选 100 档，数值继续累计
    state = expectOk(state, { type: 'ACTIVATE', sourceUid: unit.uid });
    expect(state.pending?.kind).toBe('select_pay_tier');
    state = expectOk(state, { type: 'RESOLVE_PENDING', uid: '100' });
    const unit2 = state.players[0].units[0]!;
    expect(state.players[0].aura).toBe(MAX_AURA - 500);
    expect(atkOf(unit2)).toBe(1200 + 500);
    expect(defOf(unit2)).toBe(100 + 500);
    expect(getActivateError(state, unit.uid)).toContain('已经使用过');

    // 支付后进入垂危 → 获得迷人
    let crit = blank('hero_mio');
    crit.players[0].aura = 3600;
    const c2 = addHand(crit, 'mio_moon_shadow');
    crit = expectOk(crit, { type: 'SUMMON', handUid: c2.uid, slot: 0, position: 'attack' });
    expect(crit.pending?.candidates).toEqual(['100', '200', '300', '400', '500', '600']);
    crit = expectOk(crit, { type: 'RESOLVE_PENDING', uid: '200' });
    const cu = crit.players[0].units[0]!;
    expect(crit.players[0].aura).toBe(3400);
    expect(atkOf(cu)).toBe(1400);
    expect(cu.keywords).toContain('charm');

    // 气场不足 100 时无法登场触发支付 / 无法发动
    const poor = blank('hero_mio');
    poor.players[0].aura = 100;
    const p2 = putUnit(poor, 0, 0, 'mio_moon_shadow');
    expect(getActivateError(poor, p2.uid)).toContain('气场不足');
  });

  it('深海鱼宫-月城澪：发动后本回合下次使用即兴法术时支付 500，并将其 1 张复制加入手牌；气场不足则不复制但消耗队列', () => {
    expect(CARD_MAP['mio_deep_sea_palace']).toMatchObject({ type: 'character', rarity: 'SR', atk: 1000, def: 300 });
    let state = blank('hero_mio');
    const palace = addHand(state, 'mio_deep_sea_palace');
    state = expectOk(state, { type: 'SUMMON', handUid: palace.uid, slot: 0, position: 'defense' });
    const unit = state.players[0].units[0]!;
    state = expectOk(state, { type: 'ACTIVATE', sourceUid: unit.uid });
    expect(state.players[0].instantCopyQueue).toEqual([500]);
    const spell = addHand(state, 'mio_stage_tide');
    state = expectOk(state, { type: 'CAST_SPELL', handUid: spell.uid });
    // 法术先结算进入后台，随后触发复制：支付 500，复制 1 张回手
    expect(state.players[0].instantCopyQueue).toEqual([]);
    expect(state.players[0].aura).toBe(MAX_AURA - 500);
    const copies = state.players[0].hand.filter((c) => c.cardId === 'mio_stage_tide');
    expect(copies).toHaveLength(1);
    expect(copies[0].uid).not.toBe(spell.uid);
    expect(state.players[0].backstage.some((c) => c.uid === spell.uid)).toBe(true);

    let poor = blank('hero_mio');
    poor.players[0].aura = 500;
    const pal2 = putUnit(poor, 0, 0, 'mio_deep_sea_palace');
    poor = expectOk(poor, { type: 'ACTIVATE', sourceUid: pal2.uid });
    expect(poor.players[0].instantCopyQueue).toEqual([500]);
    const sp2 = addHand(poor, 'mio_stage_tide');
    poor = expectOk(poor, { type: 'CAST_SPELL', handUid: sp2.uid });
    expect(poor.players[0].aura).toBe(500);
    expect(poor.players[0].hand).toHaveLength(0);
    expect(poor.players[0].instantCopyQueue).toEqual([]);
  });

  it('舞台潮汐：为己方所有节目法术 +1 潮汐指示物；持有者回合开始时每个潮汐指示物恢复 100 气场', () => {
    expect(CARD_MAP['mio_stage_tide']).toMatchObject({ type: 'instant', rarity: 'UR', key: true });
    let state = blank('hero_mio');
    state.players[0].programs[0] = inst(state, 'red_ribbon_stage');
    state.players[0].programs[1] = inst(state, 'blue_tuning_room');
    const t1 = addHand(state, 'mio_stage_tide');
    state = expectOk(state, { type: 'CAST_SPELL', handUid: t1.uid });
    expect(state.players[0].programs.filter(Boolean).map((p) => p?.tideCounters)).toEqual([1, 1]);
    const t2 = addHand(state, 'mio_stage_tide');
    state = expectOk(state, { type: 'CAST_SPELL', handUid: t2.uid });
    expect(state.players[0].programs.filter(Boolean).map((p) => p?.tideCounters)).toEqual([2, 2]);

    state.players[0].aura = 7000;
    state.players[0].deck = [inst(state, 'white_trainee_rin')];
    state.players[1].deck = [inst(state, 'white_trainee_rin', 1)];
    state = expectOk(state, { type: 'END_TURN' });
    state = expectOk(state, { type: 'END_TURN' });
    // 2 个节目各恢复 2×100，共 400
    expect(state.players[0].aura).toBe(7400);

    // 满上限时恢复被截断（不会超过上限）
    state.players[0].aura = MAX_AURA - 100;
    state.players[0].deck = [inst(state, 'white_trainee_rin')];
    state.players[1].deck = [inst(state, 'white_trainee_rin', 1)];
    state = expectOk(state, { type: 'END_TURN' });
    state = expectOk(state, { type: 'END_TURN' });
    expect(state.players[0].aura).toBe(MAX_AURA);
  });

  it('月浪-月城澪：登场按节目数×100 支付并各 +1 潮汐指示物；潮汐恢复时获得实际恢复值等量的舞台能力 / 经验', () => {
    expect(CARD_MAP['mio_moon_wave']).toMatchObject({ type: 'character', rarity: 'R', atk: 400, def: 400 });
    let state = blank('hero_mio');
    state.players[0].programs[0] = inst(state, 'red_ribbon_stage');
    state.players[0].programs[1] = inst(state, 'blue_tuning_room');
    const wave = addHand(state, 'mio_moon_wave');
    state = expectOk(state, { type: 'SUMMON', handUid: wave.uid, slot: 0, position: 'defense' });
    expect(state.players[0].aura).toBe(MAX_AURA - 200);
    expect(state.players[0].programs.filter(Boolean).map((p) => p?.tideCounters)).toEqual([1, 1]);
    expect(atkOf(state.players[0].units[0]!)).toBe(400);

    state.players[0].aura = 7000;
    state.players[0].deck = [inst(state, 'white_trainee_rin')];
    state.players[1].deck = [inst(state, 'white_trainee_rin', 1)];
    state = expectOk(state, { type: 'END_TURN' });
    state = expectOk(state, { type: 'END_TURN' });
    // 潮汐共回复 200 → 月浪 +200/+200
    expect(state.players[0].aura).toBe(7200);
    expect(atkOf(state.players[0].units[0]!)).toBe(400 + 200);
    expect(defOf(state.players[0].units[0]!)).toBe(400 + 200);

    // 气场不足（需多于 节目数×100）时跳过加指示物
    let poor = blank('hero_mio');
    poor.players[0].aura = 100;
    poor.players[0].programs[0] = inst(poor, 'red_ribbon_stage');
    const w2 = addHand(poor, 'mio_moon_wave');
    poor = expectOk(poor, { type: 'SUMMON', handUid: w2.uid, slot: 0, position: 'defense' });
    expect(poor.players[0].aura).toBe(100);
    expect(poor.players[0].programs[0]?.tideCounters ?? 0).toBe(0);
  });

  it('真正的谢幕：使用后除外；气场支付至 100，每失去 200 气场随机为 1 个节目 +1 潮汐，己方角色 +支付值舞台能力', () => {
    expect(CARD_MAP['mio_true_curtain']).toMatchObject({ type: 'instant', rarity: 'UR', key: true });
    let state = blank('hero_mio');
    state.players[0].programs[0] = inst(state, 'red_ribbon_stage');
    state.players[0].programs[1] = inst(state, 'blue_tuning_room');
    putUnit(state, 0, 0, 'white_trainee_rin');
    const curtain = addHand(state, 'mio_true_curtain');
    state = expectOk(state, { type: 'CAST_SPELL', handUid: curtain.uid });
    const paid = MAX_AURA - 100;
    expect(state.players[0].aura).toBe(100);
    expect(state.players[0].banished.map((c) => c.uid)).toContain(curtain.uid);
    expect(state.players[0].backstage.some((c) => c.uid === curtain.uid)).toBe(false);
    const totalTide = state.players[0].programs.reduce((s, p) => s + (p?.tideCounters ?? 0), 0);
    expect(totalTide).toBe(Math.floor(paid / 200));
    expect(atkOf(state.players[0].units[0]!)).toBe(1000 + paid);

    // 气场不高于 100 时无需支付：不加指示物、不加舞台能力，但仍会除外
    let low = blank('hero_mio');
    low.players[0].aura = 100;
    low.players[0].programs[0] = inst(low, 'red_ribbon_stage');
    putUnit(low, 0, 0, 'white_trainee_rin');
    const cur2 = addHand(low, 'mio_true_curtain');
    low = expectOk(low, { type: 'CAST_SPELL', handUid: cur2.uid });
    expect(low.players[0].aura).toBe(100);
    expect(low.players[0].programs[0]?.tideCounters ?? 0).toBe(0);
    expect(atkOf(low.players[0].units[0]!)).toBe(1000);
    expect(low.players[0].banished.map((c) => c.uid)).toContain(cur2.uid);
  });
});
