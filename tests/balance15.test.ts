import { describe, expect, it } from 'vitest';
import {
  applyAction,
  atkOf,
  createGame,
  defOf,
  getActivateError,
  getSpellCastError,
  makeUnitFromDef,
} from '../src/game/engine';
import {
  CARD_MAP,
  CARDS,
  HEROES,
  MAX_AURA,
  cardToView,
  cardsForHero,
  isCardInHeroPool,
  maxCopies,
  maxMarksOf,
} from '../src/game/data';
import { GLOSSARY_MAP, KEYWORD_TEXT, glossaryForView } from '../src/game/keywords';
import { getTourActivateError, tourCardInfo, tourVariant } from '../src/game/tour';
import { act, freshBattle } from './tourTestKit';
import type { CardInstance, GameAction, GameState, PlayerIndex, Unit } from '../src/game/types';

// ───────────────────────── 共演测试辅助 ─────────────────────────

function expectOk(state: GameState, action: GameAction): GameState {
  const res = applyAction(state, action);
  expect(res.ok, res.ok ? '' : res.error).toBe(true);
  if (!res.ok) throw new Error(res.error);
  return res.state;
}

function blank(hero0 = 'hero_nagisa', hero1 = 'hero_kihou'): GameState {
  let state = createGame([hero0, hero1], 20270119);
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
    p.deck = Array.from({ length: 20 }, (_, i) => ({ uid: 'd' + pi + '_' + i, cardId: 'white_trainee_rin', owner: pi }));
    p.hand = [];
    p.backstage = [];
    p.banished = [];
    p.units = [null, null, null, null];
    p.programs = [null, null, null, null];
    p.field = null;
    p.normalSummonUsed = false;
    p.extraSummonsLeft = 0;
    p.heroSkillUsed = false;
    p.fieldUsedThisTurn = false;
    p.fatigue = 0;
    p.spellsCastThisTurn = 0;
    p.cardsPlayedThisTurn = 0;
    p.instantIdsThisTurn = [];
    p.relaysThisTurn = 0;
  }
  return state;
}

function inst(state: GameState, cardId: string, owner: PlayerIndex = 0): CardInstance {
  return { uid: 'x' + state.nextUid++, cardId, owner };
}

function addHand(state: GameState, cardId: string, owner: PlayerIndex = 0): CardInstance {
  const c = inst(state, cardId, owner);
  state.players[owner].hand.push(c);
  return c;
}

function putUnit(state: GameState, owner: PlayerIndex, slot: number, cardId: string, overrides: Partial<Unit> = {}): Unit {
  const uid = overrides.uid ?? 'u' + state.nextUid++;
  const unit = makeUnitFromDef(cardId, owner, uid, { enteredTurn: 0, ...overrides });
  state.players[owner].units[slot] = unit;
  return unit;
}

function castSpell(state: GameState, cardId: string): GameState {
  const c = addHand(state, cardId);
  return expectOk(state, { type: 'CAST_SPELL', handUid: c.uid });
}

const NEW_IDS = [
  'blue_rain_blade',
  'blue_frost_recoil',
  'blue_tide_siphon',
  'blue_ripple_draw',
  'yellow_sr_sac_heal',
  'yellow_sr_sac_def',
  'neutral_grant_clearflow',
  'neutral_destroy_max_atk',
  'neutral_destroy_min_atk',
  'purple_mystery_duel_stage',
];

describe('15 项规则与卡池改动专项（V1.19.0）', () => {
  it('总卡池 175 张，10 张新卡归属、稀有度、类型与构筑范围正确', () => {
    expect(CARDS).toHaveLength(175);
    expect(new Set(CARDS.map((c) => c.id)).size).toBe(175);

    for (const id of ['blue_rain_blade', 'blue_frost_recoil', 'blue_tide_siphon', 'blue_ripple_draw']) {
      expect(CARD_MAP[id]).toMatchObject({ color: 'blue', scope: 'color', type: 'instant', rarity: 'R' });
    }
    for (const id of ['yellow_sr_sac_heal', 'yellow_sr_sac_def']) {
      expect(CARD_MAP[id]).toMatchObject({ color: 'yellow', scope: 'color', type: 'instant', rarity: 'SR' });
    }
    for (const id of ['neutral_grant_clearflow', 'neutral_destroy_max_atk', 'neutral_destroy_min_atk']) {
      expect(CARD_MAP[id]).toMatchObject({ color: 'white', scope: 'neutral', type: 'instant', rarity: 'SR' });
    }
    expect(CARD_MAP.purple_mystery_duel_stage).toMatchObject({
      color: 'purple',
      scope: 'color',
      type: 'field',
      rarity: 'UR',
      key: true,
      activate: true,
    });
    expect(maxCopies(CARD_MAP.purple_mystery_duel_stage)).toBe(1);

    // 中立 SR（scope === 'neutral'）全员可构筑；蓝 R 仅蓝色英雄、橙 SR 仅橙色英雄可构筑
    for (const id of ['neutral_grant_clearflow', 'neutral_destroy_max_atk', 'neutral_destroy_min_atk']) {
      for (const hero of HEROES) {
        expect(isCardInHeroPool(CARD_MAP[id], hero.id), id + ' in ' + hero.id).toBe(true);
      }
    }
    for (const id of NEW_IDS.filter((x) => CARD_MAP[x].scope === 'color')) {
      for (const hero of HEROES) {
        const expected = hero.color === CARD_MAP[id].color;
        expect(isCardInHeroPool(CARD_MAP[id], hero.id), id + ' in ' + hero.id).toBe(expected);
      }
    }
    for (const hero of HEROES) {
      const expected = hero.color === 'purple';
      expect(isCardInHeroPool(CARD_MAP.purple_mystery_duel_stage, hero.id), hero.id).toBe(expected);
    }
    expect(cardsForHero('hero_kihou').some((c) => c.id === 'purple_mystery_duel_stage')).toBe(true);
  });

  it('神秘对决式舞台：双方均可在自己回合发动（含发动对手场上的它）、每回合限 1 次、三档骰子方向精确', () => {
    let base = blank('hero_kihou', 'hero_nagisa');
    base.players[1].aura = 8000;
    base.players[0].aura = 8000;
    const fc = addHand(base, 'purple_mystery_duel_stage');
    base = expectOk(base, { type: 'CAST_SPELL', handUid: fc.uid });
    const fieldUid = base.players[0].field!.uid;
    expect(getActivateError(base, fieldUid)).toBeNull();

    const seeds: Record<string, number> = {};
    for (let seed = 1; seed < 500 && Object.keys(seeds).length < 3; seed++) {
      const probe = { ...structuredClone(base), rngState: seed };
      const res = applyAction(probe, { type: 'ACTIVATE', sourceUid: fieldUid });
      if (!res.ok) continue;
      const d0 = 8000 - res.state.players[0].aura;
      const d1 = 8000 - res.state.players[1].aura;
      if (d0 === 1000 && d1 === 0) seeds.low = seed;
      else if (d0 === 600 && d1 === 600) seeds.mid = seed;
      else if (d0 === 0 && d1 === 1500) seeds.high = seed;
    }
    expect(seeds.low, '找到 1-2 点种子').toBeTruthy();
    expect(seeds.mid, '找到 3-4 点种子').toBeTruthy();
    expect(seeds.high, '找到 5-6 点种子').toBeTruthy();

    // 场地主人玩家 0 在自己回合发动：三档方向验证
    const ownLow = applyAction({ ...structuredClone(base), rngState: seeds.low }, { type: 'ACTIVATE', sourceUid: fieldUid });
    expect(ownLow.ok).toBe(true);
    if (ownLow.ok) {
      expect(ownLow.state.players[0].aura).toBe(7000);
      expect(ownLow.state.players[1].aura).toBe(8000);
      expect(getActivateError(ownLow.state, fieldUid)).toContain('本回合已经使用过了');
      expect(applyAction(ownLow.state, { type: 'ACTIVATE', sourceUid: fieldUid }).ok).toBe(false);
    }
    const ownMid = applyAction({ ...structuredClone(base), rngState: seeds.mid }, { type: 'ACTIVATE', sourceUid: fieldUid });
    if (ownMid.ok) {
      expect(ownMid.state.players[0].aura).toBe(7400);
      expect(ownMid.state.players[1].aura).toBe(7400);
    } else throw new Error('ownMid failed: ' + ownMid.error);
    const ownHigh = applyAction({ ...structuredClone(base), rngState: seeds.high }, { type: 'ACTIVATE', sourceUid: fieldUid });
    if (ownHigh.ok) {
      expect(ownHigh.state.players[0].aura).toBe(8000);
      expect(ownHigh.state.players[1].aura).toBe(6500);
    } else throw new Error('ownHigh failed: ' + ownHigh.error);

    // 进入玩家 1 的回合：玩家 1 对「对手（玩家 0）场上」的这张场地发动
    let p1Turn = expectOk(base, { type: 'END_TURN' });
    expect(p1Turn.active).toBe(1);
    p1Turn.players[0].aura = 8000;
    p1Turn.players[1].aura = 8000;
    expect(getActivateError(p1Turn, fieldUid)).toBeNull();

    // 玩家 1 发动掷出 1–2：扣的是发动方（玩家 1）1000，而不是场地主人（玩家 0）
    const foeLow = applyAction({ ...structuredClone(p1Turn), rngState: seeds.low }, { type: 'ACTIVATE', sourceUid: fieldUid });
    expect(foeLow.ok, foeLow.ok ? '' : foeLow.error).toBe(true);
    if (foeLow.ok) {
      expect(foeLow.state.players[0].aura).toBe(8000);
      expect(foeLow.state.players[1].aura).toBe(7000);
      expect(getActivateError(foeLow.state, fieldUid)).toContain('本回合已经使用过了');
    }

    // 玩家 1 发动掷出 5–6：扣的是发动方的对手（玩家 0）1500
    const foeHigh = applyAction({ ...structuredClone(p1Turn), rngState: seeds.high }, { type: 'ACTIVATE', sourceUid: fieldUid });
    expect(foeHigh.ok).toBe(true);
    if (foeHigh.ok) {
      expect(foeHigh.state.players[0].aura).toBe(6500);
      expect(foeHigh.state.players[1].aura).toBe(8000);
    }

    // 玩家 1 回合结束回到玩家 0 回合（turnNumber 前进），场地恢复可再次发动
    const p0Turn2 = expectOk(p1Turn, { type: 'END_TURN' });
    expect(getActivateError(p0Turn2, fieldUid)).toBeNull();

    // 权限隔离：对手场上的其它发动节目仍不可跨权限发动（豁免仅限本场地）
    p1Turn.players[0].programs[0] = { uid: 'p0-prog', cardId: 'purple_relay_echo', owner: 0 };
    expect(getActivateError(p1Turn, 'p0-prog')).toContain('只能发动自己的卡牌效果');
  });

  it('喝彩标记一般上限改为 3、水下舞台为 5，而「达到 2 枚」条件仍为 2 枚', () => {
    expect(maxMarksOf('white_trainee_rin')).toBe(3);
    expect(maxMarksOf('nagisa_underwater_stage')).toBe(5);

    let s = blank('hero_nagisa');
    s.players[0].field = { uid: 'heart-stage', cardId: 'akari_heart_stage', owner: 0 };
    const u = putUnit(s, 0, 0, 'white_trainee_rin', { marks: 0 });
    const h0 = s.players[0].hand.length;
    s = castSpell(s, 'red_full_cheer');
    expect(s.pending).not.toBeNull();
    s = expectOk(s, { type: 'RESOLVE_PENDING', uid: u.uid });
    expect(s.players[0].units[0]!.marks).toBe(1);
    expect(s.players[0].hand.length).toBe(h0); // 1 枚未触发 2 枚抽牌

    s = castSpell(s, 'red_full_cheer');
    s = expectOk(s, { type: 'RESOLVE_PENDING', uid: u.uid });
    expect(s.players[0].units[0]!.marks).toBe(2);
    expect(s.players[0].hand.length).toBe(h0 + 1); // 达到 2 枚抽 1 触发

    s = castSpell(s, 'red_full_cheer');
    s = expectOk(s, { type: 'RESOLVE_PENDING', uid: u.uid });
    expect(s.players[0].units[0]!.marks).toBe(3);

    // 满心应援满上限后仍可施放（只回血不再放标记、不弹 pending）
    const fourth = addHand(s, 'red_full_cheer');
    expect(getSpellCastError(s, fourth.uid)).toBeNull();
    s = expectOk(s, { type: 'CAST_SPELL', handUid: fourth.uid });
    expect(s.pending).toBeNull();
    expect(s.players[0].units[0]!.marks).toBe(3);
    // 纯放置标记卡 red_cute_declaration 则因没有未满标记的目标而不可施放
    const decl = addHand(s, 'red_cute_declaration');
    expect(getSpellCastError(s, decl.uid)).toContain('没有可以放置喝彩标记');

    // 水下舞台可放到第 4、5 枚
    let w = blank('hero_nagisa');
    const wu = putUnit(w, 0, 0, 'nagisa_underwater_stage', { marks: 3 });
    w = castSpell(w, 'red_full_cheer');
    w = expectOk(w, { type: 'RESOLVE_PENDING', uid: wu.uid });
    expect(w.players[0].units[0]!.marks).toBe(4);
    w = castSpell(w, 'red_full_cheer');
    w = expectOk(w, { type: 'RESOLVE_PENDING', uid: wu.uid });
    expect(w.players[0].units[0]!.marks).toBe(5);
    const w6 = addHand(w, 'red_full_cheer');
    w = expectOk(w, { type: 'CAST_SPELL', handUid: w6.uid });
    expect(w.pending).toBeNull();
    expect(w.players[0].units[0]!.marks).toBe(5);
    const wDecl = addHand(w, 'red_cute_declaration');
    expect(getSpellCastError(w, wDecl.uid)).toContain('没有可以放置喝彩标记');
  });

  it('彩带舞台：达成 2 枚标记条件抽 1 张并为这张卡 +1 喝彩指示物', () => {
    let s = blank('hero_nagisa');
    s.players[0].programs[0] = { ...inst(s, 'red_ribbon_stage'), cheerCounters: 1 };
    putUnit(s, 0, 0, 'white_trainee_rin', { marks: 2 });
    const handBefore = s.players[0].hand.length;
    s = expectOk(s, { type: 'END_TURN' });
    expect(s.players[0].programs[0]!.cheerCounters).toBe(2);
    expect(s.players[0].hand.length).toBe(handBefore + 1);

    let s2 = blank('hero_nagisa');
    s2.players[0].programs[0] = { ...inst(s2, 'red_ribbon_stage'), cheerCounters: 1 };
    putUnit(s2, 0, 0, 'white_trainee_rin', { marks: 1 });
    s2 = expectOk(s2, { type: 'END_TURN' });
    expect(s2.players[0].programs[0]!.cheerCounters).toBe(1);
    expect(s2.players[0].hand.length).toBe(0);
  });

  it('荧光花海：临时迷人直到回合结束且原生迷人不被误删', () => {
    let s = blank('hero_nagisa');
    s.players[0].programs[0] = { ...inst(s, 'red_ribbon_stage'), cheerCounters: 1 };
    const a = putUnit(s, 0, 0, 'nagisa_underwater_stage', { keywords: ['charm'], marks: 0 });
    const b = putUnit(s, 0, 1, 'white_trainee_rin', { keywords: ['haste'], marks: 1 });
    expect(a.keywords).toContain('charm');
    s = castSpell(s, 'red_counter_bloom');
    s = expectOk(s, { type: 'RESOLVE_PENDING', uid: b.uid });
    // 全场标记 0+1 = 1 枚 + 指示物 1 个 = 2 → 2×200 = 400
    expect(s.players[0].units[1]!.tempAtk).toBe(400);
    expect(s.players[0].units[1]!.keywords).toContain('charm');

    s = expectOk(s, { type: 'END_TURN' });
    const bAfter = s.players[0].units[1]!;
    expect(bAfter.keywords).not.toContain('charm');
    expect(bAfter.keywords).toContain('haste');
    expect(bAfter.tempAtk).toBe(0);
    expect(s.players[0].units[0]!.keywords).toContain('charm');
  });

  it('底层规则：攻对攻高攻胜破坏并扣攻击差值气场；谢幕角色被战斗破坏仍触发谢幕', () => {
    let s = blank();
    const a = putUnit(s, 0, 0, 'white_trainee_rin', { baseAtk: 2000, baseDef: 1000 });
    const t = putUnit(s, 1, 0, 'white_trainee_rin', { baseAtk: 1300, baseDef: 1000 });
    s = expectOk(s, { type: 'DECLARE_ATTACK', attackerUid: a.uid, targetUid: t.uid });
    expect(s.players[1].units[0]).toBeNull();
    expect(s.players[1].aura).toBe(MAX_AURA - 700);
    expect(s.players[0].aura).toBe(MAX_AURA);

    let sTie = blank();
    const ta = putUnit(sTie, 0, 0, 'white_trainee_rin', { baseAtk: 2000, baseDef: 1000 });
    const tt = putUnit(sTie, 1, 0, 'white_trainee_rin', { baseAtk: 2000, baseDef: 1000 });
    sTie = expectOk(sTie, { type: 'DECLARE_ATTACK', attackerUid: ta.uid, targetUid: tt.uid });
    expect(sTie.players[0].units[0]).toBeNull(); // 相杀：双方破坏
    expect(sTie.players[1].units[0]).toBeNull();
    expect(sTie.players[0].aura).toBe(MAX_AURA);
    expect(sTie.players[1].aura).toBe(MAX_AURA);

    let sLose = blank();
    const la = putUnit(sLose, 0, 0, 'white_trainee_rin', { baseAtk: 1200, baseDef: 1000 });
    const lt = putUnit(sLose, 1, 0, 'white_trainee_rin', { baseAtk: 2000, baseDef: 1000 });
    sLose = expectOk(sLose, { type: 'DECLARE_ATTACK', attackerUid: la.uid, targetUid: lt.uid });
    expect(sLose.players[0].units[0]).toBeNull();
    expect(sLose.players[0].aura).toBe(MAX_AURA - 800);
    expect(sLose.players[1].aura).toBe(MAX_AURA);

    let sC = blank();
    sC.players[0].aura = 7000;
    const ca = putUnit(sC, 0, 0, 'white_trainee_rin', { baseAtk: 1500, baseDef: 1000, keywords: ['charm'] });
    const ct = putUnit(sC, 1, 0, 'white_trainee_rin', { baseAtk: 1000, baseDef: 1000 });
    sC = expectOk(sC, { type: 'DECLARE_ATTACK', attackerUid: ca.uid, targetUid: ct.uid });
    expect(sC.players[1].aura).toBe(MAX_AURA - 500);
    expect(sC.players[0].aura).toBe(7500);

    let sD = blank();
    const da = putUnit(sD, 0, 0, 'white_trainee_rin', { baseAtk: 1500, baseDef: 1000 });
    const dt = putUnit(sD, 1, 0, 'blue_harmony_cheng', { baseAtk: 800, baseDef: 500, position: 'attack' });
    const handBeforeD = sD.players[1].hand.length;
    sD = expectOk(sD, { type: 'DECLARE_ATTACK', attackerUid: da.uid, targetUid: dt.uid });
    expect(sD.players[1].units[0]).toBeNull();
    expect(sD.players[1].aura).toBe(MAX_AURA - 700);
    expect(sD.players[1].hand.length).toBe(handBeforeD + 1);
  });

  it('新关键词「清透」词条解释、永久获得与守备溢出扣气场（与破防不重复扣）', () => {
    expect(KEYWORD_TEXT.clearflow).toBe('清透');
    expect(GLOSSARY_MAP.clearflow).toBeTruthy();
    expect(GLOSSARY_MAP.clearflow.modes).toContain('duel');
    const view = cardToView(CARD_MAP.neutral_grant_clearflow);
    expect(glossaryForView(view).map((e) => e.id)).toContain('clearflow');

    let s0 = blank();
    const c0 = addHand(s0, 'neutral_grant_clearflow');
    expect(getSpellCastError(s0, c0.uid)).toBeTruthy();

    let s = blank();
    const a = putUnit(s, 0, 0, 'white_trainee_rin', { baseAtk: 1500, baseDef: 500 });
    s = castSpell(s, 'neutral_grant_clearflow');
    expect(s.pending?.candidates).toContain(a.uid);
    s = expectOk(s, { type: 'RESOLVE_PENDING', uid: a.uid });
    expect(s.players[0].units[0]!.keywords).toContain('clearflow');

    const d1 = putUnit(s, 1, 0, 'white_trainee_rin', { baseAtk: 400, baseDef: 800, position: 'defense' });
    s = expectOk(s, { type: 'DECLARE_ATTACK', attackerUid: a.uid, targetUid: d1.uid });
    expect(s.players[1].units[0]).toBeNull();
    expect(s.players[1].aura).toBe(MAX_AURA - 700);

    const d2 = putUnit(s, 1, 1, 'white_trainee_rin', { baseAtk: 400, baseDef: 2000, position: 'defense' });
    s.players[0].units[0]!.attacksUsed = 0;
    s = expectOk(s, { type: 'DECLARE_ATTACK', attackerUid: a.uid, targetUid: d2.uid });
    expect(s.players[1].units[1]).not.toBeNull();
    expect(s.players[1].aura).toBe(MAX_AURA - 700);

    s.players[0].units[0]!.keywords.push('pierce');
    s.players[0].units[0]!.attacksUsed = 0;
    const d3 = putUnit(s, 1, 2, 'white_trainee_rin', { baseAtk: 500, baseDef: 1200, position: 'defense' });
    s = expectOk(s, { type: 'DECLARE_ATTACK', attackerUid: a.uid, targetUid: d3.uid });
    expect(s.players[1].units[2]).toBeNull();
    expect(s.players[1].aura).toBe(MAX_AURA - 700 - 300);

    s = expectOk(s, { type: 'END_TURN' });
    expect(s.players[0].units[0]!.keywords).toContain('clearflow');

    let plain = blank();
    const pa = putUnit(plain, 0, 0, 'white_trainee_rin', { baseAtk: 1500, baseDef: 500 });
    const pd = putUnit(plain, 1, 0, 'white_trainee_rin', { baseAtk: 400, baseDef: 800, position: 'defense' });
    plain = expectOk(plain, { type: 'DECLARE_ATTACK', attackerUid: pa.uid, targetUid: pd.uid });
    expect(plain.players[1].units[0]).toBeNull();
    expect(plain.players[1].aura).toBe(MAX_AURA);
  });

  it('破峰强音自动破坏最高攻、断弦弱音自动破坏最低攻，均触发谢幕而非非破坏解场', () => {
    let s1 = blank();
    const top = putUnit(s1, 1, 0, 'blue_harmony_cheng', { baseAtk: 2000, baseDef: 500 });
    const mid = putUnit(s1, 1, 1, 'white_trainee_rin', { baseAtk: 1200, baseDef: 2000 });
    const low = putUnit(s1, 1, 2, 'white_trainee_rin', { baseAtk: 800, baseDef: 2000 });
    const foeHandBefore = s1.players[1].hand.length;
    const probe1 = addHand(s1, 'neutral_destroy_max_atk');
    expect(getSpellCastError(s1, probe1.uid)).toBeNull();
    s1.players[0].hand = s1.players[0].hand.filter((c) => c.uid !== probe1.uid);
    s1 = castSpell(s1, 'neutral_destroy_max_atk');
    expect(s1.pending).toBeNull();
    expect(s1.players[1].units[0]).toBeNull();
    expect(s1.players[1].units[1]?.uid).toBe(mid.uid);
    expect(s1.players[1].units[2]?.uid).toBe(low.uid);
    expect(s1.players[1].hand.length).toBe(foeHandBefore + 1);
    expect(s1.players[1].backstage.map((c) => c.uid)).toContain(top.uid);

    let s2 = blank();
    const lowHarm = putUnit(s2, 1, 0, 'blue_harmony_cheng', { baseAtk: 500, baseDef: 2000 });
    const a1 = putUnit(s2, 1, 1, 'white_trainee_rin', { baseAtk: 1000, baseDef: 500 });
    const a2 = putUnit(s2, 1, 2, 'white_trainee_rin', { baseAtk: 1800, baseDef: 500 });
    const foeHand2 = s2.players[1].hand.length;
    s2 = castSpell(s2, 'neutral_destroy_min_atk');
    expect(s2.pending).toBeNull();
    expect(s2.players[1].units[0]).toBeNull();
    expect(s2.players[1].units[1]?.uid).toBe(a1.uid);
    expect(s2.players[1].units[2]?.uid).toBe(a2.uid);
    expect(s2.players[1].hand.length).toBe(foeHand2 + 1);
    expect(s2.players[1].backstage.map((c) => c.uid)).toContain(lowHarm.uid);

    let emptyFoe = blank();
    expect(getSpellCastError(emptyFoe, addHand(emptyFoe, 'neutral_destroy_max_atk').uid)).toBeTruthy();
    expect(getSpellCastError(emptyFoe, addHand(emptyFoe, 'neutral_destroy_min_atk').uid)).toBeTruthy();
  });

  it('激昂共鸣 / 同频共振：非破坏送后台不触发谢幕，按 CardDef 原舞台能力结算回复或经验', () => {
    let s = blank();
    s.players[0].aura = 6000;
    const fodder = putUnit(s, 0, 0, 'blue_harmony_cheng', { baseAtk: 500, marks: 2, atkMod: 2000, tempAtk: 1000 });
    expect(atkOf(fodder)).toBeGreaterThan(4000);
    const probe = addHand(s, 'yellow_sr_sac_heal');
    expect(getSpellCastError(s, probe.uid)).toBeNull();
    s.players[0].hand = s.players[0].hand.filter((c) => c.uid !== probe.uid);
    s = castSpell(s, 'yellow_sr_sac_heal');
    expect(s.pending?.candidates).toEqual([fodder.uid]);
    s = expectOk(s, { type: 'RESOLVE_PENDING', uid: fodder.uid });
    expect(s.pending).toBeNull();
    expect(s.players[0].units[0]).toBeNull();
    expect(s.players[0].backstage.map((c) => c.uid)).toContain(fodder.uid);
    expect(s.players[0].aura).toBe(6500);
    expect(s.players[0].hand.length).toBe(0);

    let sEmpty = blank();
    expect(getSpellCastError(sEmpty, addHand(sEmpty, 'yellow_sr_sac_heal').uid)).toBeTruthy();

    let s2 = blank();
    const sac = putUnit(s2, 0, 0, 'blue_harmony_cheng', { atkMod: 3000, tempAtk: 1000, marks: 3 });
    const ally1 = putUnit(s2, 0, 1, 'white_trainee_rin');
    const ally2 = putUnit(s2, 0, 2, 'white_trainee_rin');
    const d1Before = defOf(ally1);
    const d2Before = defOf(ally2);
    const atk1Before = atkOf(ally1);
    s2 = castSpell(s2, 'yellow_sr_sac_def');
    expect(s2.pending?.candidates).toEqual(expect.arrayContaining([sac.uid, ally1.uid, ally2.uid]));
    s2 = expectOk(s2, { type: 'RESOLVE_PENDING', uid: sac.uid });
    expect(s2.players[0].units[0]).toBeNull();
    expect(defOf(s2.players[0].units[1]!)).toBe(d1Before + 250);
    expect(defOf(s2.players[0].units[2]!)).toBe(d2Before + 250);
    expect(atkOf(s2.players[0].units[1]!)).toBe(atk1Before);
    expect(s2.players[0].hand.length).toBe(0);

    s2 = expectOk(s2, { type: 'END_TURN' });
    expect(defOf(s2.players[0].units[1]!)).toBe(d1Before + 250);
  });

  it('苍属 4 张新 R 即兴效果精确；苍蓝轰鸣同名去重与跨回合种类重置', () => {
    let s1 = blank();
    s1 = castSpell(s1, 'blue_rain_blade');
    expect(s1.pending).toBeNull();
    expect(s1.players[1].aura).toBe(MAX_AURA - 300);
    expect(s1.players[0].aura).toBe(MAX_AURA);

    let s2 = blank();
    s2 = castSpell(s2, 'blue_frost_recoil');
    expect(s2.players[1].aura).toBe(MAX_AURA - 400);
    expect(s2.players[0].aura).toBe(MAX_AURA - 100);

    let s3 = blank();
    s3.players[0].aura = 7000;
    s3 = castSpell(s3, 'blue_tide_siphon');
    expect(s3.players[1].aura).toBe(MAX_AURA - 200);
    expect(s3.players[0].aura).toBe(7200);

    let s4 = blank();
    const hBefore = s4.players[0].hand.length;
    s4 = castSpell(s4, 'blue_ripple_draw');
    expect(s4.players[1].aura).toBe(MAX_AURA - 200);
    expect(s4.players[0].hand.length).toBe(hBefore + 1);

    let b = blank();
    b = castSpell(b, 'blue_arcane_burst');
    expect(b.players[1].aura).toBe(MAX_AURA - 300);
    b = castSpell(b, 'blue_arcane_burst');
    expect(b.players[1].aura).toBe(MAX_AURA - 600);
    b = castSpell(b, 'blue_rain_blade');
    expect(b.players[1].aura).toBe(MAX_AURA - 900);
    b = castSpell(b, 'blue_arcane_burst');
    expect(b.players[1].aura).toBe(MAX_AURA - 1500);

    b = expectOk(b, { type: 'END_TURN' });
    b = expectOk(b, { type: 'END_TURN' });
    expect(b.players[0].instantIdsThisTurn).toEqual([]);
    b = castSpell(b, 'blue_arcane_burst');
    expect(b.players[1].aura).toBe(MAX_AURA - 1500 - 300);
  });

  it('临时班底：空场开召 2 个替身；场上已有其它单位时只召 1 个', () => {
    let s1 = blank('hero_rinne');
    s1 = castSpell(s1, 'yellow_temp_troupe');
    expect(s1.players[0].units.filter(Boolean)).toHaveLength(2);

    let s2 = blank('hero_rinne');
    putUnit(s2, 0, 0, 'white_trainee_rin');
    s2 = castSpell(s2, 'yellow_temp_troupe');
    expect(s2.players[0].units.filter(Boolean)).toHaveLength(2);
    expect(s2.players[0].units.filter(Boolean).filter((u) => u!.isToken)).toHaveLength(1);
  });

  it('律·全场焦点：双方各放一张时各自效果叠加（各 +1000）', () => {
    let s = blank('hero_rinne');
    s.players[0].field = { uid: 'f0', cardId: 'ritsu_center_stage', owner: 0 };
    s.players[1].field = { uid: 'f1', cardId: 'ritsu_center_stage', owner: 1 };
    const dancer = putUnit(s, 0, 0, 'yellow_step_dancer', { enteredTurn: 0 });
    const base = atkOf(dancer);
    s = expectOk(s, { type: 'DECLARE_ATTACK', attackerUid: dancer.uid, targetHero: true });
    expect(MAX_AURA - s.players[1].aura).toBe(base + 2000);
  });

  it('终幕魔女保留 KEY、交接 2；场上只有一个敌人时也只破坏其 1 个', () => {
    expect(CARD_MAP.purple_finale_witch).toMatchObject({ key: true, relay: 2, rarity: 'SR' });
    let s = blank();
    const f1 = putUnit(s, 0, 0, 'white_trainee_rin');
    const f2 = putUnit(s, 0, 1, 'white_trainee_rin');
    const sole = putUnit(s, 1, 0, 'white_trainee_rin');
    const key = addHand(s, 'purple_finale_witch');
    s = expectOk(s, { type: 'SUMMON', handUid: key.uid, slot: 0, position: 'attack', relayUids: [f1.uid, f2.uid] });
    expect(s.players[1].units.filter(Boolean)).toHaveLength(0);
    expect(s.players[1].backstage.filter((c) => c.uid === sole.uid)).toHaveLength(1);
  });

  it('交接回响跨回合重置后可在新回合再次获得首次交接奖励', () => {
    let s = blank('hero_kihou');
    s.players[0].programs[0] = { ...inst(s, 'purple_relay_echo'), owner: 0 };
    const doRelay = (state: GameState) => {
      const f1 = putUnit(state, 0, 1, 'white_trainee_rin');
      const f2 = putUnit(state, 0, 2, 'white_trainee_rin');
      const key = addHand(state, 'purple_finale_witch');
      return expectOk(state, { type: 'SUMMON', handUid: key.uid, slot: 0, position: 'attack', relayUids: [f1.uid, f2.uid] });
    };
    s = doRelay(s);
    expect(s.players[0].extraSummonsLeft).toBe(1);
    s = expectOk(s, { type: 'END_TURN' });
    s = expectOk(s, { type: 'END_TURN' });
    expect(s.players[0].extraSummonsLeft).toBe(0);
    s.players[0].units[0] = null;
    s.players[0].normalSummonUsed = false;
    s = doRelay(s);
    expect(s.players[0].extraSummonsLeft).toBe(1);
  });

  it('10 张新卡均有独立共演/巡演双面，且紫场地在巡演出战中可正常发动并受每回合 1 次限制', () => {
    for (const id of NEW_IDS) {
      expect(CARD_MAP[id], id + ' duel def').toBeTruthy();
      const info = tourCardInfo(id);
      const baseFace = tourVariant(id, false);
      const upFace = tourVariant(id, true);
      expect(info, id + ' tour info').toBeTruthy();
      expect(baseFace && baseFace.text.length > 0, id + ' tour base').toBe(true);
      expect(upFace && upFace.text.length > 0, id + ' tour upgraded').toBe(true);
    }

    let run = freshBattle({ hand: ['purple_mystery_duel_stage'] });
    run = act(run, { type: 'CAST_SPELL', handUid: 'h0' });
    const b = run.battle!;
    expect(b.field?.cardId).toBe('purple_mystery_duel_stage');
    const fuid = b.field!.uid;
    expect(getTourActivateError(run, b, fuid)).toBeNull();

    const auraBefore = run.aura;
    const next = act(run, { type: 'ACTIVATE', sourceUid: fuid });
    const nb = next.battle!;
    expect(nb.usedOnce).toContain(fuid + ':activate');
    expect(JSON.stringify(nb.enemy)).not.toBe(JSON.stringify(b.enemy)); // 敌方受到 1500 声势伤害
    expect(next.aura).toBeGreaterThanOrEqual(auraBefore);
    expect(getTourActivateError(next, nb, fuid)).toContain('已经使用过');
  });
});
