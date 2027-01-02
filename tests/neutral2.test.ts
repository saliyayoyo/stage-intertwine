import { describe, expect, it } from 'vitest';
import {
  applyAction,
  atkOf,
  createGame,
  getActivateError,
  getAttackerError,
  getAttackTargets,
  getSpellCastError,
  getSummonError,
  isResting,
  makeUnitFromDef,
} from '../src/game/engine';
import {
  CARD_MAP,
  CARDS,
  MAX_AURA,
  buildDemoDeck,
  cardsForHero,
  discoverNeutralSpellPool,
  isCardInHeroPool,
  validateDeck,
} from '../src/game/data';
import { cardToView } from '../src/game/data';
import { glossaryForView } from '../src/game/keywords';
import { POOL as ENSEMBLE_POOL } from '../src/game/ensemble/data';
import type { CardInstance, GameAction, GameState, PlayerIndex, Unit } from '../src/game/types';

// ───────────────────────── 测试辅助（与 cards.v2.test.ts 同口径） ─────────────────────────

function expectOk(state: GameState, action: GameAction): GameState {
  const res = applyAction(state, action);
  expect(res.ok, res.ok ? '' : res.error).toBe(true);
  if (!res.ok) throw new Error(res.error);
  return res.state;
}

function blank(hero0 = 'hero_nagisa', hero1 = 'hero_kihou'): GameState {
  let state = createGame([hero0, hero1], 20270101);
  state = expectOk(state, { type: 'MULLIGAN', cardUids: [] });
  state = expectOk(state, { type: 'MULLIGAN', cardUids: [] });
  state = expectOk(state, { type: 'MULLIGAN', cardUids: [] });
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
    p.deck = Array.from({ length: 20 }, (_, i) => ({
      uid: `d${pi}_${i}`,
      cardId: 'white_trainee_rin',
      owner: pi,
    }));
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

/** 结束当前玩家回合，再结束对手回合，回到当前玩家的下一个己方回合开始 */
function backToOwnTurn(state: GameState): GameState {
  const me = state.active;
  let s = expectOk(state, { type: 'END_TURN' });
  expect(s.active).not.toBe(me);
  s = expectOk(s, { type: 'END_TURN' });
  expect(s.active).toBe(me);
  expect(s.pending).toBeNull();
  return s;
}

// ───────────────────────── 批次规格与原创纯净性 ─────────────────────────

export const STARS_INTERLUDE_IDS = [
  'neutral_stagehand_iwa',
  'neutral_harmony_trainee',
  'neutral_hot_coffee',
  'neutral_rock_guitar',
  'neutral_night_store',
  'neutral_rain_studio',
  'neutral_lighting_director',
  'neutral_chief_director',
  'neutral_song_request',
  'neutral_tide_rhythm',
  'neutral_star_legend_ling',
  'neutral_star_chorus',
] as const;

describe('星见幕间批次：整体规格与 I=We 剔除回归', () => {
  it('12 张新卡全部为无组合标记的中立白卡，所有英雄均可构筑', () => {
    expect(STARS_INTERLUDE_IDS).toHaveLength(12);
    for (const id of STARS_INTERLUDE_IDS) {
      const def = CARD_MAP[id];
      expect(def, id).toBeTruthy();
      expect(def.color).toBe('white');
      expect(def.scope).toBe('neutral');
      expect(def.unitTag).toBeUndefined();
      expect(def.heroId).toBeUndefined();
      for (const hero of ['hero_nagisa', 'hero_rinne', 'hero_mio', 'hero_kihou', 'hero_akane']) {
        expect(isCardInHeroPool(def, hero), `${id} -> ${hero}`).toBe(true);
      }
    }
    const rarities = STARS_INTERLUDE_IDS.map((id) => CARD_MAP[id].rarity);
    expect(rarities.filter((r) => r === 'N')).toHaveLength(3);
    expect(rarities.filter((r) => r === 'R')).toHaveLength(3);
    expect(rarities.filter((r) => r === 'SR')).toHaveLength(4);
    expect(rarities.filter((r) => r === 'UR')).toHaveLength(2);
    // 两张 UR 均为 KEY 主役（同名限 1）
    for (const id of ['neutral_star_legend_ling', 'neutral_star_chorus']) {
      expect(CARD_MAP[id].key).toBe(true);
    }
    // 中立角色扩充：星见幕间后 12 → 星见风物批次再 +7 达 19，其中 SR/UR 角色 3 → 6
    const neutralChars = CARDS.filter((c) => c.scope === 'neutral' && c.type === 'character');
    expect(neutralChars).toHaveLength(19);
    expect(neutralChars.filter((c) => c.rarity === 'SR' || c.rarity === 'UR')).toHaveLength(6);
  });

  it('词条解释自动标注：破防 / 持续 N / 发现 / 发动与潮汐指示物 / 垂危 等', () => {
    const idsOf = (id: string) => glossaryForView(cardToView(CARD_MAP[id])).map((e) => e.id);
    expect(idsOf('neutral_rock_guitar')).toContain('pierce');
    expect(idsOf('neutral_rock_guitar')).not.toContain('break');
    expect(idsOf('neutral_rain_studio')).toContain('duration');
    expect(idsOf('neutral_song_request')).toContain('discover');
    expect(idsOf('neutral_tide_rhythm')).toEqual(expect.arrayContaining(['activate', 'tideCounter']));
    const ling = idsOf('neutral_star_legend_ling');
    expect(ling).toEqual(expect.arrayContaining(['key', 'relay', 'spotlight', 'charm', 'critical']));
  });

  it('I=We 已从原创版彻底剔除；合演也不再出现 I=We 名称与 illumination STARS 标记', () => {
    expect(CARD_MAP['i_we']).toBeUndefined();
    expect(CARDS.some((c) => c.name === 'I=We')).toBe(false);
    expect(CARDS.some((c) => c.unitTag === ('illumination STARS' as never))).toBe(false);
    for (const c of ENSEMBLE_POOL) {
      expect(c.name, c.id).not.toContain('I=We');
      expect(c.flavor, c.id).not.toContain('I=We');
      expect(c.combo, c.id).not.toBe('illumination STARS');
      expect(c.artCardId, c.id).not.toBe('i_we');
    }
    expect(ENSEMBLE_POOL).toHaveLength(60);
  });

  it('40 张构筑演示卡组仍合法，各英雄卡组均可含新中立卡', () => {
    for (const heroId of ['hero_nagisa', 'hero_rinne', 'hero_mio', 'hero_kihou', 'hero_akane']) {
      const deck = buildDemoDeck(heroId);
      expect(deck).toHaveLength(40);
      expect(validateDeck(heroId, deck).ok).toBe(true);
    }
    // 12 张新中立卡确实进入每一位英雄的构筑候选池
    for (const heroId of ['hero_nagisa', 'hero_rinne', 'hero_mio', 'hero_kihou', 'hero_akane']) {
      const poolIds = new Set(cardsForHero(heroId).map((c) => c.id));
      for (const id of STARS_INTERLUDE_IDS) expect(poolIds.has(id), `${heroId}:${id}`).toBe(true);
    }
  });
});

// ───────────────────────── N / R 新卡（6 张） ─────────────────────────

describe('星见幕间 · N / R 中立卡（共演）', () => {
  it('守台场务·阿岩：N 角色 500/1500 聚光，迫使敌方优先攻击聚光角色', () => {
    const s = blank();
    const iwa = putUnit(s, 1, 0, 'neutral_stagehand_iwa', { position: 'defense' });
    const otherFoe = putUnit(s, 1, 1, 'white_trainee_rin', { position: 'attack' });
    expect(iwa.baseDef).toBe(1500);
    const attacker = putUnit(s, 0, 0, 'white_stage_novice', { position: 'attack' });
    const targets = getAttackTargets(s, attacker.uid);
    expect(targets.hero).toBe(false);
    expect(targets.unitUids).toEqual([iwa.uid]);
    expect(targets.unitUids).not.toContain(otherFoe.uid);
  });

  it('和声练习生·千晴：N 角色 1000/500 速演，登场回合不休止但不可直击英雄', () => {
    let s = blank();
    const card = addHand(s, 'neutral_harmony_trainee');
    s = expectOk(s, { type: 'SUMMON', handUid: card.uid, slot: 0, position: 'attack' });
    const u = s.players[0].units[0]!;
    expect(u.baseAtk).toBe(1000);
    expect(u.baseDef).toBe(500);
    expect(isResting(s, u)).toBe(false);
    expect(getAttackerError(s, u.uid)).toBeNull();
    const targets = getAttackTargets(s, u.uid);
    expect(targets.hero).toBe(false);
    expect(targets.heroBlockedBy).toBe('haste');
  });

  it('热罐咖啡：N 即兴回复 500 点气场（不超上限）并抽 1 张牌', () => {
    let s = blank();
    s.players[0].aura = 7000;
    const coffee = addHand(s, 'neutral_hot_coffee');
    const deckBefore = s.players[0].deck.length;
    s = expectOk(s, { type: 'CAST_SPELL', handUid: coffee.uid });
    expect(s.players[0].aura).toBe(7500);
    expect(s.players[0].deck.length).toBe(deckBefore - 1);
    expect(s.players[0].hand).toHaveLength(1);
    expect(s.players[0].backstage.some((c) => c.cardId === 'neutral_hot_coffee')).toBe(true);

    // 接近上限时不超过 MAX_AURA
    let s2 = blank();
    s2.players[0].aura = 7900;
    const c2 = addHand(s2, 'neutral_hot_coffee');
    s2 = expectOk(s2, { type: 'CAST_SPELL', handUid: c2.uid });
    expect(s2.players[0].aura).toBe(8000);
  });

  it('即兴吉他·涟：R 角色 1500/1000 自带破防，击破守备表示角色溢出伤害打对方偶像', () => {
    let s = blank();
    expect(CARD_MAP['neutral_rock_guitar']).toMatchObject({ atk: 1500, def: 1000, rarity: 'R' });
    const guitar = putUnit(s, 0, 0, 'neutral_rock_guitar', { position: 'attack' });
    putUnit(s, 1, 0, 'white_trainee_rin', { baseAtk: 500, baseDef: 800, position: 'defense' });
    s = expectOk(s, { type: 'DECLARE_ATTACK', attackerUid: guitar.uid, targetUid: s.players[1].units[0]!.uid });
    expect(s.players[1].units[0]).toBeNull();
    expect(s.players[1].aura).toBe(8000 - 700); // 1500 - 800 = 700 破防伤害
    // 攻击表示按新底层规则扣攻击差值（1500 - 500 = 1000，与 pierce 无关）
    let s2 = blank();
    const g2 = putUnit(s2, 0, 0, 'neutral_rock_guitar', { position: 'attack' });
    putUnit(s2, 1, 0, 'white_trainee_rin', { baseAtk: 500, baseDef: 500, position: 'attack' });
    s2 = expectOk(s2, { type: 'DECLARE_ATTACK', attackerUid: g2.uid, targetUid: s2.players[1].units[0]!.uid });
    expect(s2.players[1].aura).toBe(8000 - 1000); // 攻对攻击破扣差值 1000
  });

  it('深夜便利店：R 即兴二选一——回复 1000 气场，或抽 2 张再弃置 1 张手牌入后台', () => {
    // 分支 A：回复气场
    let s = blank();
    s.players[0].aura = 6000;
    const c1 = addHand(s, 'neutral_night_store');
    s = expectOk(s, { type: 'CAST_SPELL', handUid: c1.uid });
    expect(s.pending?.kind).toBe('select_option');
    expect(s.pending?.meta?.optionLabels?.heal).toBeTruthy();
    s = expectOk(s, { type: 'RESOLVE_PENDING', uid: 'heal' });
    expect(s.players[0].aura).toBe(7000);
    expect(s.pending).toBeNull();

    // 分支 B：抽 2 弃 1（通过通用 select_option 弹窗，随后进入 select_hand_discard）
    let s2 = blank();
    addHand(s2, 'white_stage_rig');
    const c2 = addHand(s2, 'neutral_night_store');
    s2 = expectOk(s2, { type: 'CAST_SPELL', handUid: c2.uid });
    expect(s2.pending?.kind).toBe('select_option');
    s2 = expectOk(s2, { type: 'RESOLVE_PENDING', uid: 'loot' });
    expect(s2.pending?.kind).toBe('select_hand_discard');
    expect(s2.players[0].hand).toHaveLength(3); // 原 extra 1 张 + 抽 2 张
    expect(s2.pending?.candidates).toHaveLength(3);
    const handUidsBefore = new Set(s2.players[0].hand.map((c) => c.uid));
    const pick = s2.pending!.candidates[1];
    expect(handUidsBefore.has(pick)).toBe(true);
    s2 = expectOk(s2, { type: 'RESOLVE_PENDING', uid: pick });
    expect(s2.pending).toBeNull();
    expect(s2.players[0].hand).toHaveLength(2);
    expect(s2.players[0].backstage.some((c) => c.uid === pick)).toBe(true);
    expect(s2.players[0].backstage.some((c) => c.cardId === 'neutral_night_store')).toBe(true);
    expect(s2.players[0].aura).toBe(8000);
  });

  it('雨声录音棚：R 节目「持续 3」，连续 3 个己方回合开始触发抽 1 回 300，第 3 回合结束后破坏进后台', () => {
    let s = blank();
    s.players[0].aura = 6000;
    const prog = addHand(s, 'neutral_rain_studio');
    s = expectOk(s, { type: 'CAST_SPELL', handUid: prog.uid, slot: 0 });
    expect(s.players[0].programs[0]?.duration).toBe(3);

    for (let round = 1; round <= 3; round += 1) {
      s = backToOwnTurn(s);
      expect(s.players[0].programs[0], `第 ${round} 次触发时仍在场`).toBeTruthy();
      expect(s.players[0].programs[0]!.duration).toBe(3 - round);
      // 每次己方回合开始 = 常规抽 1 + 雨声抽 1 = 2 张
      expect(s.players[0].hand).toHaveLength(round * 2);
      expect(s.players[0].aura).toBe(6000 + round * 300);
    }
    // 第 3 回合结束时持续归零 → 破坏进入后台（非回合结束效果后才触发）
    s = expectOk(s, { type: 'END_TURN' });
    expect(s.players[0].programs[0]).toBeNull();
    expect(s.players[0].backstage.some((c) => c.cardId === 'neutral_rain_studio')).toBe(true);
  });
});

// ───────────────────────── SR / UR 新卡（6 张） ─────────────────────────

describe('星见幕间 · SR / UR 中立卡（共演）', () => {
  it('灯光总监·澈：SR 聚光角色，登场使另 1 个友方本回合 +500 舞台能力且额外攻击 1 次', () => {
    let s = blank();
    const ally = putUnit(s, 0, 0, 'white_stage_novice', { baseAtk: 1000, baseDef: 1000, position: 'attack' });
    const card = addHand(s, 'neutral_lighting_director');
    s = expectOk(s, { type: 'SUMMON', handUid: card.uid, slot: 1, position: 'attack' });
    const self = s.players[0].units[1]!;
    expect(self.keywords).toContain('spotlight');
    expect(self.baseAtk).toBe(1300);
    expect(s.pending?.kind).toBe('select_target');
    // 候选只含其他友方角色，不含自身
    expect(s.pending?.candidates).toEqual([ally.uid]);
    s = expectOk(s, { type: 'RESOLVE_PENDING', uid: ally.uid });
    const boosted = s.players[0].units[0]!;
    expect(atkOf(boosted)).toBe(1500);
    expect(boosted.extraAttacks).toBe(1);
    // 下一回合开始时临时加成清零
    s = backToOwnTurn(s);
    expect(atkOf(s.players[0].units[0]!)).toBe(1000);

    // 无其他友方角色时：不弹待选也能正常登场
    let solo = blank();
    const c2 = addHand(solo, 'neutral_lighting_director');
    solo = expectOk(solo, { type: 'SUMMON', handUid: c2.uid, slot: 0, position: 'attack' });
    expect(solo.pending).toBeNull();
    expect(solo.players[0].units[0]?.cardId).toBe('neutral_lighting_director');
  });

  it('总导演·昴：SR 交接 1 角色，登场从卡组检索 1 张节目或场地法术卡（不含即兴与角色）', () => {
    let s = blank();
    const fodder = putUnit(s, 0, 0, 'white_trainee_rin', { position: 'attack' });
    const prog = inst(s, 'blue_tuning_room');
    const field = inst(s, 'white_daylight_theater');
    const instSpell = inst(s, 'white_rehearsal');
    const char = inst(s, 'white_stage_novice');
    s.players[0].deck = [prog, field, instSpell, char];
    const card = addHand(s, 'neutral_chief_director');

    expect(getSummonError(s, card.uid, 1, 'attack', [])).toContain('交接');
    s = expectOk(s, {
      type: 'SUMMON',
      handUid: card.uid,
      slot: 1,
      position: 'attack',
      relayUids: [fodder.uid],
    });
    expect(s.players[0].units[1]?.cardId).toBe('neutral_chief_director');
    expect(s.players[0].backstage.some((c) => c.cardId === 'white_trainee_rin')).toBe(true);
    expect(s.pending?.kind).toBe('select_deck');
    expect(s.pending?.candidates.slice().sort()).toEqual([prog.uid, field.uid].sort());
    // 选即兴法术 uid 不在候选中 → 拒绝
    expect(applyAction(s, { type: 'RESOLVE_PENDING', uid: instSpell.uid }).ok).toBe(false);
    s = expectOk(s, { type: 'RESOLVE_PENDING', uid: field.uid });
    expect(s.pending).toBeNull();
    expect(s.players[0].hand.map((c) => c.uid)).toEqual([field.uid]);
    expect(s.players[0].deck.map((c) => c.uid)).not.toContain(field.uid);
  });

  it('现场点歌：SR 即兴发现中立通用法术三选一（不含角色/组合标记/自身），生成新卡不消耗牌库', () => {
    let s = blank('hero_mio');
    const pool = discoverNeutralSpellPool('neutral_song_request');
    expect(pool.every((c) => c.scope === 'neutral' && c.type !== 'character' && !c.unitTag)).toBe(true);
    expect(pool.some((c) => c.id === 'neutral_song_request')).toBe(false);
    expect(pool.some((c) => c.id === 'neutral_agency_leisure')).toBe(false);

    const card = addHand(s, 'neutral_song_request');
    const deckUids = s.players[0].deck.map((c) => c.uid);
    expect(getSpellCastError(s, card.uid)).toBeNull();
    s = expectOk(s, { type: 'CAST_SPELL', handUid: card.uid });
    expect(s.pending?.kind).toBe('discover');
    expect(s.pending?.meta?.discoverPool).toBe('neutralSpell');
    const cands = s.pending!.candidates;
    expect(cands).toHaveLength(3);
    expect(new Set(cands).size).toBe(3);
    const poolIds = new Set(pool.map((c) => c.id));
    for (const id of cands) expect(poolIds.has(id), id).toBe(true);

    s = expectOk(s, { type: 'RESOLVE_PENDING', uid: cands[0] });
    expect(s.pending).toBeNull();
    expect(s.players[0].hand).toHaveLength(1);
    expect(s.players[0].hand[0].cardId).toBe(cands[0]);
    // 发现不取自卡组：牌库 uid 完全不变
    expect(s.players[0].deck.map((c) => c.uid)).toEqual(deckUids);
  });

  it('星潮节拍：SR 节目回合结束回 200；发动为自身 +2 潮汐指示物，次回合开始按指示物回血且每回合限 1 次', () => {
    let s = blank();
    s.players[0].aura = 5000;
    const prog = addHand(s, 'neutral_tide_rhythm');
    s = expectOk(s, { type: 'CAST_SPELL', handUid: prog.uid, slot: 0 });
    const p = s.players[0].programs[0]!;
    expect(getActivateError(s, p.uid)).toBeNull();
    s = expectOk(s, { type: 'ACTIVATE', sourceUid: p.uid });
    expect(s.players[0].programs[0]!.tideCounters).toBe(2);
    expect(getActivateError(s, p.uid)).toContain('已经使用过');

    // 回到己方下一回合：我方回合结束回 200（5000→5200），次回合开始潮汐指示物回 200（5200→5400）
    s = backToOwnTurn(s);
    expect(s.players[0].aura).toBe(5400);
    // 新回合重新可发动，叠加至 4 个潮汐指示物
    expect(getActivateError(s, p.uid)).toBeNull();
    s = expectOk(s, { type: 'ACTIVATE', sourceUid: p.uid });
    expect(s.players[0].programs[0]!.tideCounters).toBe(4);
  });

  it('星见传说·翎：UR KEY 交接 2 聚光迷人，正常回 1000 削 1000（可超上限），垂危改为回 2000 削 2000', () => {
    // 非垂危：aura 7500 → 8500（可超上限），对方 8000 → 7000
    let s = blank();
    s.players[0].aura = 7500;
    const f1 = putUnit(s, 0, 0, 'white_trainee_rin');
    const f2 = putUnit(s, 0, 1, 'white_trainee_rin');
    const c = addHand(s, 'neutral_star_legend_ling');
    expect(getSummonError(s, c.uid, 2, 'attack', [f1.uid])).toContain('交接');
    s = expectOk(s, {
      type: 'SUMMON',
      handUid: c.uid,
      slot: 2,
      position: 'attack',
      relayUids: [f1.uid, f2.uid],
    });
    const ling = s.players[0].units[2]!;
    expect(atkOf(ling)).toBe(2600);
    expect(ling.keywords).toEqual(expect.arrayContaining(['spotlight', 'charm']));
    expect(s.players[0].aura).toBe(8500);
    expect(s.players[1].aura).toBe(7000);
    expect(s.pending).toBeNull();

    // 垂危（3500 < 4000）：改为回 2000（→ 5500）削 2000（→ 6000）
    let s2 = blank();
    s2.players[0].aura = 3500;
    const g1 = putUnit(s2, 0, 0, 'white_trainee_rin');
    const g2 = putUnit(s2, 0, 1, 'white_trainee_rin');
    const c2 = addHand(s2, 'neutral_star_legend_ling');
    s2 = expectOk(s2, {
      type: 'SUMMON',
      handUid: c2.uid,
      slot: 2,
      position: 'attack',
      relayUids: [g1.uid, g2.uid],
    });
    expect(s2.players[0].aura).toBe(5500);
    expect(s2.players[1].aura).toBe(6000);
  });

  it('星见大合唱：UR KEY 即兴全体本回合 +300 且额外攻击 1 次、≥3 角色抽 2 张、使用后从游戏中除外', () => {
    let s = blank();
    putUnit(s, 0, 0, 'white_trainee_rin', { baseAtk: 1000, position: 'attack' });
    putUnit(s, 0, 1, 'white_trainee_rin', { baseAtk: 1000, position: 'attack' });
    putUnit(s, 0, 2, 'white_trainee_rin', { baseAtk: 1000, position: 'attack' });
    addHand(s, 'white_stage_rig');
    const chorus = addHand(s, 'neutral_star_chorus');
    const deckBefore = s.players[0].deck.length;
    s = expectOk(s, { type: 'CAST_SPELL', handUid: chorus.uid });

    expect(s.players[0].banished.map((c) => c.cardId)).toEqual(['neutral_star_chorus']);
    expect(s.players[0].backstage.some((c) => c.cardId === 'neutral_star_chorus')).toBe(false);
    expect(s.players[0].deck.length).toBe(deckBefore - 2);
    expect(s.players[0].hand).toHaveLength(3); // 1 张 filler + 抽 2 张
    for (const slot of [0, 1, 2]) {
      const u = s.players[0].units[slot]!;
      expect(atkOf(u)).toBe(1300);
      expect(u.extraAttacks).toBe(1);
    }

    // u1 本回合可攻击 2 次，第 3 次不可再攻
    let u0 = s.players[0].units[0]!;
    expect(getAttackerError(s, u0.uid)).toBeNull();
    s = expectOk(s, { type: 'DECLARE_ATTACK', attackerUid: u0.uid, targetHero: true });
    u0 = s.players[0].units[0]!;
    expect(getAttackerError(s, u0.uid)).toBeNull();
    s = expectOk(s, { type: 'DECLARE_ATTACK', attackerUid: u0.uid, targetHero: true });
    u0 = s.players[0].units[0]!;
    expect(getAttackerError(s, u0.uid)).not.toBeNull();

    // 不足 3 个角色时只加攻与额外攻击，不抽 2 张；场上无角色时不可施放
    let s2 = blank();
    putUnit(s2, 0, 0, 'white_trainee_rin', { position: 'attack' });
    addHand(s2, 'white_stage_rig');
    const c2 = addHand(s2, 'neutral_star_chorus');
    s2 = expectOk(s2, { type: 'CAST_SPELL', handUid: c2.uid });
    expect(s2.players[0].hand).toHaveLength(1); // 仅剩 filler，没有抽 2

    const s3 = blank();
    const c3 = addHand(s3, 'neutral_star_chorus');
    expect(getSpellCastError(s3, c3.uid)).toContain('己方场上没有角色');
  });
});
