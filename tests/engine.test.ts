import { describe, expect, it } from 'vitest';
import {
  applyAction,
  atkOf,
  createGame,
  decideFirstSeat,
  defOf,
  findUnit,
  getAttackTargets,
  getAttackerError,
  getChangePositionError,
  getHeroSkillError,
  getSpellCastError,
  getSummonError,
  isResting,
  makeUnitFromDef,
  summonToken,
  unitsOf,
} from '../src/game/engine';
import { CARD_MAP, HEROES, MAX_AURA, buildDemoDeck } from '../src/game/data';
import type {
  CardInstance,
  GameAction,
  GameState,
  PlayerIndex,
  Position,
  Unit,
} from '../src/game/types';

// 舞台能力 / 舞台经验与气场采用百/千制：气场 8000，白板 1000/1000，喝彩标记 +500 舞台能力。

// ───────────────────────── 测试辅助 ─────────────────────────

function expectOk(state: GameState, action: GameAction): GameState {
  const res = applyAction(state, action);
  expect(res.ok, res.ok ? '' : res.error).toBe(true);
  if (!res.ok) throw new Error(res.error);
  return res.state;
}

function expectErr(state: GameState, action: GameAction, contains?: string): string {
  const res = applyAction(state, action);
  expect(res.ok, '应当失败，但实际成功').toBe(false);
  if (res.ok) throw new Error('expected error');
  if (contains) expect(res.error).toContain(contains);
  return res.error;
}

function passedMulligan(state: GameState): GameState {
  let s = state;
  s = expectOk(s, { type: 'MULLIGAN', cardUids: [] });
  s = expectOk(s, { type: 'MULLIGAN', cardUids: [] });
  s = expectOk(s, { type: 'MULLIGAN', cardUids: [] });
  return s;
}

/** 构造一个干净、可自由摆盘的对局状态（active = 0，turnNumber = 10，气场 8000）。 */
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
    p.deck = [];
    p.hand = [];
    p.backstage = [];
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

// ───────────────────────── 卡组 / 调度 ─────────────────────────

describe('卡组与开局调度', () => {
  it('四位英雄的演示牌组都是合法的 40 张（只含同色 + 白，同名 ≤3，KEY ≤1）', () => {
    for (const hero of HEROES) {
      const deck = buildDemoDeck(hero.id);
      expect(deck).toHaveLength(40);
      const counts = new Map<string, number>();
      for (const id of deck) {
        const def = CARD_MAP[id];
        expect(def, id).toBeTruthy();
        expect(['white', hero.color]).toContain(def.color);
        counts.set(id, (counts.get(id) ?? 0) + 1);
      }
      for (const [id, count] of counts) {
        expect(count, id).toBeLessThanOrEqual(CARD_MAP[id].key ? 1 : 3);
      }
    }
  });

  it('起手 4 / 5；双方各 1 次调度 + 后手额外 1 次后，先手首回合不抽牌', () => {
    let state = createGame(['hero_nagisa', 'hero_mio'], 12345);
    expect(state.phase).toBe('mulligan');
    expect(state.players[0].hand).toHaveLength(4);
    expect(state.players[1].hand).toHaveLength(5);
    expect(state.players[0].deck).toHaveLength(36);
    expect(state.players[1].deck).toHaveLength(35);

    state = expectOk(state, { type: 'MULLIGAN', cardUids: [] });
    expect(state.phase).toBe('mulligan');
    state = expectOk(state, { type: 'MULLIGAN', cardUids: [] });
    expect(state.phase).toBe('mulligan');
    state = expectOk(state, { type: 'MULLIGAN', cardUids: [] });

    expect(state.phase).toBe('playing');
    expect(state.active).toBe(0);
    expect(state.turnNumber).toBe(1);
    expect(state.players[0].hand).toHaveLength(4);
    expect(state.players[1].hand).toHaveLength(5);
    expect(state.players[0].deck).toHaveLength(36);

    state = expectOk(state, { type: 'END_TURN' });
    expect(state.active).toBe(1);
    expect(state.turnNumber).toBe(2);
    expect(state.players[1].hand).toHaveLength(6);
    expect(state.players[1].deck).toHaveLength(34);
  });

  it('调度可以把任意数量手牌洗回并重抽；非法选择会被拒绝', () => {
    let state = createGame(['hero_nagisa', 'hero_mio'], 777);
    const handBefore = state.players[0].hand.map((c) => c.uid);
    expectErr(state, { type: 'MULLIGAN', cardUids: ['not-a-real-uid'] }, '手牌无效');
    expectErr(state, { type: 'MULLIGAN', cardUids: [handBefore[0], handBefore[0]] }, '重复');

    state = expectOk(state, { type: 'MULLIGAN', cardUids: handBefore.slice(0, 2) });
    expect(state.players[0].hand).toHaveLength(4);
    expect(state.players[0].deck).toHaveLength(36);
    expect(state.players[0].hand.length + state.players[0].deck.length).toBe(40);
  });
});

// ───────────────────────── 常规登场 / 特殊登场 ─────────────────────────

describe('常规登场与特殊登场', () => {
  it('每回合常规登场限 1 次；英雄技能不占常规登场额度', () => {
    let state = blank('hero_nagisa');
    const a = addHand(state, 'white_trainee_rin');
    const b = addHand(state, 'white_backstage_staff');

    state = expectOk(state, { type: 'SUMMON', handUid: a.uid, slot: 0, position: 'attack' });
    expect(state.players[0].normalSummonUsed).toBe(true);
    expect(state.players[0].units[0]?.name).toBe('练习生·铃');
    expect(atkOf(state.players[0].units[0]!)).toBe(1000);
    expect(defOf(state.players[0].units[0]!)).toBe(1000);

    expectErr(state, { type: 'SUMMON', handUid: b.uid, slot: 1, position: 'defense' }, '常规登场');

    // 和泉渚英雄技能：摘除 1 枚喝彩标记后抽 1 张牌（不占常规登场额度）
    state.players[0].units[0]!.marks = 1;
    state.players[0].deck = [inst(state, 'white_rehearsal')];
    state = expectOk(state, { type: 'USE_HERO_SKILL' });
    expect(state.pending?.kind).toBe('select_target');
    state = expectOk(state, { type: 'RESOLVE_PENDING', uid: a.uid });
    expect(state.pending?.kind).toBe('select_nagisa_mode');
    state = expectOk(state, { type: 'RESOLVE_PENDING', uid: 'draw' });
    const unit = state.players[0].units[0]!;
    expect(unit.marks).toBe(0);
    expect(unit.isToken).toBe(false);
    expect(state.players[0].hand.map((c) => c.cardId)).toContain('white_rehearsal');
    expect(state.players[0].hand).toHaveLength(2);
    expect(state.players[0].normalSummonUsed).toBe(true);
    expect(state.players[0].heroSkillUsed).toBe(true);
    expect(getHeroSkillError(state)).toContain('已经使用过');
  });

  it('交接登场计入常规登场，并把交接对象送入后台（不触发谢幕）', () => {
    let state = blank();
    const blocker = putUnit(state, 0, 0, 'white_trainee_rin');
    const fodder = putUnit(state, 0, 1, 'red_cheer_leader');
    const card = addHand(state, 'red_center_sayo');

    expectErr(
      state,
      { type: 'SUMMON', handUid: card.uid, slot: 1, position: 'attack', relayUids: [] },
      '需要交接 1 名角色',
    );
    expectErr(
      state,
      { type: 'SUMMON', handUid: card.uid, slot: 0, position: 'attack', relayUids: [fodder.uid] },
      '已被占用',
    );

    state = expectOk(state, {
      type: 'SUMMON',
      handUid: card.uid,
      slot: 1,
      position: 'attack',
      relayUids: [fodder.uid],
    });
    const unit = state.players[0].units[1]!;
    expect(unit.name).toBe('闪耀 Center·小夜');
    expect(atkOf(unit)).toBe(2000);
    expect(defOf(unit)).toBe(1500);
    expect(state.players[0].normalSummonUsed).toBe(true);
    expect(state.players[0].units[0]?.uid).toBe(blocker.uid);
    expect(state.players[0].backstage.map((c) => c.cardId)).toContain('red_cheer_leader');
    expect(state.players[0].backstage).toHaveLength(1);
    // 登场效果给其他友方（blocker）1 枚喝彩标记
    expect(state.players[0].units[0]?.marks).toBe(1);
    expect(atkOf(state.players[0].units[0]!)).toBe(1500);
  });

  it('速演角色登场当回合不休止，但只能攻击敌方单位或切换表示，不能直接攻击英雄；之后回合恢复正常', () => {
    let state = blank();
    const normal = addHand(state, 'white_trainee_rin');
    state = expectOk(state, { type: 'SUMMON', handUid: normal.uid, slot: 0, position: 'attack' });
    const u0 = state.players[0].units[0]!;
    expect(isResting(state, u0)).toBe(true);
    expect(getAttackerError(state, u0.uid)).toContain('休止');
    expect(getChangePositionError(state, u0.uid)).toContain('休止');

    let s2 = blank();
    const fast = addHand(s2, 'yellow_dancer_aoi');
    s2 = expectOk(s2, { type: 'SUMMON', handUid: fast.uid, slot: 0, position: 'attack' });
    const u1 = s2.players[0].units[0]!;
    expect(isResting(s2, u1)).toBe(false);
    expect(getAttackerError(s2, u1.uid)).toBeNull();
    // 登场当回合：不能直接攻击英雄，且没有敌方单位时没有可攻击目标
    expect(getAttackTargets(s2, u1.uid)).toEqual({ hero: false, unitUids: [], heroBlockedBy: 'haste' });
    expectErr(s2, { type: 'DECLARE_ATTACK', attackerUid: u1.uid, targetHero: true }, '登场回合只能攻击单位');
    // 但可以攻击敌方单位
    const enemyUnit = customUnit(s2, 1, 0, 500, 500);
    expect(getAttackTargets(s2, u1.uid)).toEqual({
      hero: false,
      unitUids: [enemyUnit.uid],
      heroBlockedBy: 'haste',
    });
    s2 = expectOk(s2, { type: 'DECLARE_ATTACK', attackerUid: u1.uid, targetUid: enemyUnit.uid });
    expect(s2.players[1].units[0]).toBeNull();
    expect(s2.players[1].aura).toBe(MAX_AURA);

    // 登场当回合也可以切换表示形式（守备表示登场 → 攻击表示后仍不能直接攻击英雄）
    let s3 = blank();
    const fast2 = addHand(s3, 'yellow_dancer_aoi');
    s3 = expectOk(s3, { type: 'SUMMON', handUid: fast2.uid, slot: 0, position: 'defense' });
    const u2 = s3.players[0].units[0]!;
    s3 = expectOk(s3, { type: 'CHANGE_POSITION', unitUid: u2.uid });
    expect(s3.players[0].units[0]!.position).toBe('attack');
    expectErr(s3, { type: 'DECLARE_ATTACK', attackerUid: u2.uid, targetHero: true }, '登场回合只能攻击单位');

    // 之后的回合不再有「不能直接攻击英雄」的限制
    let s4 = blank();
    const fast3 = customUnit(s4, 0, 0, 1000, 500, 'attack', { keywords: ['haste'], enteredTurn: 0 });
    expect(getAttackTargets(s4, fast3.uid).hero).toBe(true);
    s4 = expectOk(s4, { type: 'DECLARE_ATTACK', attackerUid: fast3.uid, targetHero: true });
    expect(s4.players[1].aura).toBe(MAX_AURA - 1000);
  });
});

describe('关键词：迷人（攻击伤害打到对方气场后回复等量气场）', () => {
  it('直接攻击英雄：按实际造成的气场伤害回复己方气场，回复不超过上限', () => {
    let state = blank();
    state.players[0].aura = 6000;
    state.players[1].aura = 5000;
    const a = customUnit(state, 0, 0, 1500, 1000, 'attack', { keywords: ['charm'] });
    state = expectOk(state, { type: 'DECLARE_ATTACK', attackerUid: a.uid, targetHero: true });
    expect(state.players[1].aura).toBe(3500);
    expect(state.players[0].aura).toBe(7500);

    let s2 = blank();
    s2.players[0].aura = 7500;
    s2.players[1].aura = 5000;
    const b = customUnit(s2, 0, 0, 1500, 1000, 'attack', { keywords: ['charm'] });
    s2 = expectOk(s2, { type: 'DECLARE_ATTACK', attackerUid: b.uid, targetHero: true });
    expect(s2.players[0].aura).toBe(MAX_AURA);
  });

  it('破防：攻击守备角色时差值打到对方气场，同样回复等量气场', () => {
    let state = blank();
    state.players[0].aura = 6000;
    const a = customUnit(state, 0, 0, 2000, 1000, 'attack', { keywords: ['pierce', 'charm'] });
    const target = customUnit(state, 1, 0, 500, 1000, 'defense');
    state = expectOk(state, { type: 'DECLARE_ATTACK', attackerUid: a.uid, targetUid: target.uid });
    expect(state.players[1].aura).toBe(MAX_AURA - 1000);
    expect(state.players[0].aura).toBe(7000);
  });

  it('未打到对方气场（如攻击守备相抵未破防）或没有迷人关键词时不回复气场', () => {
    let state = blank();
    state.players[0].aura = 6000;
    const a = customUnit(state, 0, 0, 2000, 1000, 'attack', { keywords: ['charm'] });
    const target = customUnit(state, 1, 0, 1000, 2000, 'defense');
    state = expectOk(state, { type: 'DECLARE_ATTACK', attackerUid: a.uid, targetUid: target.uid });
    expect(state.players[1].units[0]).not.toBeNull();
    expect(state.players[1].aura).toBe(MAX_AURA);
    expect(state.players[0].aura).toBe(6000);

    let s2 = blank();
    s2.players[0].aura = 6000;
    const b = customUnit(s2, 0, 0, 1500, 1000, 'attack');
    s2 = expectOk(s2, { type: 'DECLARE_ATTACK', attackerUid: b.uid, targetHero: true });
    expect(s2.players[1].aura).toBe(MAX_AURA - 1500);
    expect(s2.players[0].aura).toBe(6000);
  });
});

// ───────────────────────── 攻击 / 守备表示 / 战斗结算 ─────────────────────────

describe('攻 / 守式战斗结算（百/千制）', () => {
  it('攻击表示 vs 攻击表示：攻方高则破坏目标并造成差值战斗伤害', () => {
    let state = blank();
    const a = customUnit(state, 0, 0, 1500, 1000);
    const t = customUnit(state, 1, 0, 1000, 1000);
    state = expectOk(state, { type: 'DECLARE_ATTACK', attackerUid: a.uid, targetUid: t.uid });
    expect(state.players[1].units[0]).toBeNull();
    expect(state.players[0].units[0]?.uid).toBe(a.uid);
    expect(state.players[1].backstage.map((c) => c.uid)).toContain(t.uid);
    expect(state.players[0].aura).toBe(MAX_AURA);
    expect(state.players[1].aura).toBe(MAX_AURA - 500);
  });

  it('攻击表示 vs 攻击表示：攻方低则攻方被破坏，攻方英雄吃差值战斗伤害', () => {
    let state = blank();
    const a = customUnit(state, 0, 0, 1000, 1000);
    const t = customUnit(state, 1, 0, 2500, 1500);
    state = expectOk(state, { type: 'DECLARE_ATTACK', attackerUid: a.uid, targetUid: t.uid });
    expect(state.players[0].units[0]).toBeNull();
    expect(state.players[1].units[0]?.uid).toBe(t.uid);
    expect(state.players[0].aura).toBe(MAX_AURA - 1500); // 差值 2500-1000
    expect(state.players[1].aura).toBe(MAX_AURA);
  });

  it('攻击表示 vs 攻击表示：数值相等则双方破坏、无伤害', () => {
    let state = blank();
    const a = customUnit(state, 0, 0, 1500, 1000);
    const t = customUnit(state, 1, 0, 1500, 2000);
    state = expectOk(state, { type: 'DECLARE_ATTACK', attackerUid: a.uid, targetUid: t.uid });
    expect(state.players[0].units[0]).toBeNull();
    expect(state.players[1].units[0]).toBeNull();
    expect(state.players[0].aura).toBe(MAX_AURA);
    expect(state.players[1].aura).toBe(MAX_AURA);
  });

  it('攻击表示 vs 守备表示：舞台能力 > 舞台经验破坏目标；舞台能力 < 舞台经验时攻方不破坏但吃差值伤害；相等无事', () => {
    // 舞台能力 2500 > 舞台经验 2000：击杀 500/2000 守备
    let s1 = blank();
    const a1 = customUnit(s1, 0, 0, 2500, 1000);
    const d1 = customUnit(s1, 1, 0, 500, 2000, 'defense');
    s1 = expectOk(s1, { type: 'DECLARE_ATTACK', attackerUid: a1.uid, targetUid: d1.uid });
    expect(s1.players[1].units[0]).toBeNull();
    expect(s1.players[0].units[0]?.uid).toBe(a1.uid);
    expect(s1.players[0].aura).toBe(MAX_AURA);
    expect(s1.players[1].aura).toBe(MAX_AURA);

    // 舞台能力 1000 < 舞台经验 2500：攻方存活，吃 1500 战斗伤害
    let s2 = blank();
    const a2 = customUnit(s2, 0, 0, 1000, 1000);
    const d2 = customUnit(s2, 1, 0, 500, 2500, 'defense');
    s2 = expectOk(s2, { type: 'DECLARE_ATTACK', attackerUid: a2.uid, targetUid: d2.uid });
    expect(s2.players[0].units[0]?.uid).toBe(a2.uid);
    expect(s2.players[1].units[0]?.uid).toBe(d2.uid);
    expect(s2.players[0].aura).toBe(MAX_AURA - 1500);
    expect(s2.players[1].aura).toBe(MAX_AURA);

    // 相等：舞台能力 1000 对舞台经验 1000 → 无事发生
    let s3 = blank();
    const a3 = customUnit(s3, 0, 0, 1000, 1000);
    const d3 = customUnit(s3, 1, 0, 500, 1000, 'defense');
    s3 = expectOk(s3, { type: 'DECLARE_ATTACK', attackerUid: a3.uid, targetUid: d3.uid });
    expect(s3.players[0].units[0]?.uid).toBe(a3.uid);
    expect(s3.players[1].units[0]?.uid).toBe(d3.uid);
    expect(s3.players[0].aura).toBe(MAX_AURA);
    expect(s3.players[1].aura).toBe(MAX_AURA);
  });

  it('直接攻击英雄造成等同于舞台能力的战斗伤害；每名角色每回合 1 次', () => {
    let state = blank();
    const a = customUnit(state, 0, 0, 1500, 1000);
    state = expectOk(state, { type: 'DECLARE_ATTACK', attackerUid: a.uid, targetHero: true });
    expect(state.players[1].aura).toBe(MAX_AURA - 1500);
    expect(getAttackerError(state, a.uid)).toContain('没有可攻击次数');
  });

  it('表示形式：守备不能攻击；守备→攻击后可攻击；攻击过的角色不能切换；每回合只能切换 1 次', () => {
    let state = blank();
    const u = customUnit(state, 0, 0, 1000, 2000, 'defense');
    expect(getAttackerError(state, u.uid)).toContain('守备');
    state = expectOk(state, { type: 'CHANGE_POSITION', unitUid: u.uid });
    expect(state.players[0].units[0]?.position).toBe('attack');
    expect(getAttackerError(state, u.uid)).toBeNull();
    state = expectOk(state, { type: 'DECLARE_ATTACK', attackerUid: u.uid, targetHero: true });
    expect(state.players[1].aura).toBe(MAX_AURA - 1000);
    expect(getChangePositionError(state, u.uid)).toContain('已攻击过');

    const v = customUnit(state, 0, 1, 1000, 1000, 'attack');
    state = expectOk(state, { type: 'CHANGE_POSITION', unitUid: v.uid });
    expect(getChangePositionError(state, v.uid)).toContain('已经切换过');
    expect(state.players[0].units[1]?.position).toBe('defense');
  });

  it('聚光：有聚光角色时不能直接攻击英雄，且只能攻击聚光角色', () => {
    let state = blank();
    const attacker = customUnit(state, 0, 0, 1000, 1000);
    const token = summonToken(state, 1, 'token_stick')!;
    const otherUnit = customUnit(state, 1, 1, 1000, 1000);

    expect(getAttackTargets(state, attacker.uid)).toEqual({
      hero: false,
      unitUids: [token.uid],
      heroBlockedBy: 'spotlight',
    });
    expectErr(state, { type: 'DECLARE_ATTACK', attackerUid: attacker.uid, targetHero: true }, '聚光');
    expectErr(
      state,
      { type: 'DECLARE_ATTACK', attackerUid: attacker.uid, targetUid: otherUnit.uid },
      '聚光',
    );
    state = expectOk(state, {
      type: 'DECLARE_ATTACK',
      attackerUid: attacker.uid,
      targetUid: token.uid,
    });
    // 舞台能力 1000 > 0/500 守备 Token：被破坏、Token 消失且不进后台
    expect(state.players[1].units[0]).toBeNull();
    expect(state.players[1].backstage).toHaveLength(0);
    // 聚光消失后，第二个角色可以直击英雄
    const attacker2 = customUnit(state, 0, 1, 1000, 1000);
    expect(getAttackTargets(state, attacker2.uid).hero).toBe(true);
  });

  it('守卫规则：非攻击表示不能攻击、敌方角色不能操控、目标必须是敌方角色', () => {
    let state = blank();
    const a = customUnit(state, 0, 0, 1000, 1000);
    const e = customUnit(state, 1, 0, 1000, 1000);
    expectErr(state, { type: 'DECLARE_ATTACK', attackerUid: e.uid, targetHero: true }, '自己的角色');
    expectErr(state, { type: 'DECLARE_ATTACK', attackerUid: a.uid, targetUid: a.uid }, '敌方');
    expectErr(state, { type: 'CHANGE_POSITION', unitUid: e.uid }, '自己');
  });
});

// ───────────────────────── 卡牌效果 ─────────────────────────

describe('示例卡牌效果', () => {
  it('甜心主唱·心：登场后进入待选目标，选择后放置喝彩标记，舞台能力 +500', () => {
    let state = blank();
    const card = addHand(state, 'red_sweet_singer');
    state = expectOk(state, { type: 'SUMMON', handUid: card.uid, slot: 0, position: 'attack' });
    expect(state.pending).toBeTruthy();
    expect(state.pending?.kind).toBe('select_target');
    expect(state.pending?.candidates).toContain(state.players[0].units[0]!.uid);
    expectErr(state, { type: 'END_TURN' }, '先完成');

    const uid = state.players[0].units[0]!.uid;
    expectErr(state, { type: 'RESOLVE_PENDING', uid: 'bad-uid' }, '无效');
    state = expectOk(state, { type: 'RESOLVE_PENDING', uid });
    expect(state.pending).toBeNull();
    const unit = state.players[0].units[0]!;
    expect(unit.marks).toBe(1);
    expect(atkOf(unit)).toBe(1500);
    expect(defOf(unit)).toBe(1000);
  });

  it('舞台监督·柚：登场召唤 0/500 荧光棒（聚光·守备·Token·固定形式）', () => {
    let state = blank();
    const card = addHand(state, 'yellow_stage_manager_yuzu');
    state = expectOk(state, { type: 'SUMMON', handUid: card.uid, slot: 0, position: 'attack' });
    expect(state.pending).toBeNull();
    const token = state.players[0].units[1]!;
    expect(token.name).toBe('荧光棒');
    expect(token.isToken).toBe(true);
    expect(token.position).toBe('defense');
    expect(token.baseAtk).toBe(0);
    expect(token.baseDef).toBe(500);
    expect(token.keywords).toContain('spotlight');
    expect(token.fixedPosition).toBe(true);
    expect(getChangePositionError(state, token.uid)).toContain('衍生角色');
    expect(state.players[0].normalSummonUsed).toBe(true);
  });

  it('快闪 Live（场地）：每回合首次攻击宣言抽 1 张牌', () => {
    let state = blank();
    const field = addHand(state, 'yellow_flash_live');
    state = expectOk(state, { type: 'CAST_SPELL', handUid: field.uid });
    expect(state.players[0].field?.cardId).toBe('yellow_flash_live');
    state.players[0].deck = [inst(state, 'white_trainee_rin'), inst(state, 'white_trainee_rin')];
    const a = customUnit(state, 0, 0, 1000, 1000);
    const b = customUnit(state, 0, 1, 1000, 1000);
    state = expectOk(state, { type: 'DECLARE_ATTACK', attackerUid: a.uid, targetHero: true });
    expect(state.players[0].hand).toHaveLength(1);
    expect(state.players[0].deck).toHaveLength(1);
    expect(state.players[1].aura).toBe(MAX_AURA - 1000);
    state = expectOk(state, { type: 'DECLARE_ATTACK', attackerUid: b.uid, targetHero: true });
    expect(state.players[0].hand).toHaveLength(1);
    expect(state.players[1].aura).toBe(MAX_AURA - 2000);
  });

  it('晴昼剧场（场地）：守备表示登场抽 1 张牌（每回合 1 次；特殊登场也可触发）', () => {
    let state = blank();
    const field = addHand(state, 'white_daylight_theater');
    state = expectOk(state, { type: 'CAST_SPELL', handUid: field.uid });
    state.players[0].deck = [
      inst(state, 'white_trainee_rin'),
      inst(state, 'white_trainee_rin'),
      inst(state, 'white_trainee_rin'),
    ];
    const card = addHand(state, 'white_trainee_rin');
    state = expectOk(state, { type: 'SUMMON', handUid: card.uid, slot: 0, position: 'defense' });
    expect(state.players[0].hand).toHaveLength(1);
    expect(state.players[0].deck).toHaveLength(2);
    // 即兴法术特殊召唤守备 Token，本回合已触发过场地，不再重复抽牌
    const sub = addHand(state, 'white_temp_sub');
    state = expectOk(state, { type: 'CAST_SPELL', handUid: sub.uid });
    expect(state.players[0].units.filter((u) => u?.isToken)).toHaveLength(1);
    expect(state.players[0].hand).toHaveLength(1);
    expect(state.players[0].deck).toHaveLength(2);
  });

  it('连击律动：目标本回合可额外攻击 1 次', () => {
    let state = blank();
    const attacker = customUnit(state, 0, 0, 1000, 1000);
    const card = addHand(state, 'yellow_rhythm');
    state = expectOk(state, { type: 'CAST_SPELL', handUid: card.uid });
    expect(state.pending?.candidates).toContain(attacker.uid);
    state = expectOk(state, { type: 'RESOLVE_PENDING', uid: attacker.uid });
    expect(state.players[0].units[0]?.extraAttacks).toBe(1);
    state = expectOk(state, { type: 'DECLARE_ATTACK', attackerUid: attacker.uid, targetHero: true });
    expect(state.players[1].aura).toBe(MAX_AURA - 1000);
    state = expectOk(state, { type: 'DECLARE_ATTACK', attackerUid: attacker.uid, targetHero: true });
    expect(state.players[1].aura).toBe(MAX_AURA - 2000);
    expectErr(
      state,
      { type: 'DECLARE_ATTACK', attackerUid: attacker.uid, targetHero: true },
      '没有可攻击次数',
    );
  });

  it('活力舞者·葵：本回合有其他角色先攻击过后，自己攻击时舞台能力 +500', () => {
    let state = blank();
    const first = customUnit(state, 0, 0, 1000, 1000);
    const combo = putUnit(state, 0, 1, 'yellow_dancer_aoi', { enteredTurn: 0 });
    state = expectOk(state, { type: 'DECLARE_ATTACK', attackerUid: first.uid, targetHero: true });
    expect(state.players[1].aura).toBe(MAX_AURA - 1000);
    state = expectOk(state, { type: 'DECLARE_ATTACK', attackerUid: combo.uid, targetHero: true });
    // 500 基础舞台能力 + 连击 500 = 1000
    expect(state.players[1].aura).toBe(MAX_AURA - 2000);
    expect(state.players[0].units[1]?.tempAtk).toBe(500);
  });

  it('静默镇魂曲：只能指定守备表示敌方角色，破坏后触发谢幕；和声·澄抽牌 / 镇场贝斯·凪回复', () => {
    // 和声·澄（聚光，谢幕抽 1）
    let s1 = blank();
    const cheng = putUnit(s1, 1, 0, 'blue_harmony_cheng', { position: 'defense' });
    s1.players[1].deck = [inst(s1, 'white_trainee_rin', 1)];
    const spell1 = addHand(s1, 'blue_silence_requiem');
    s1 = expectOk(s1, { type: 'CAST_SPELL', handUid: spell1.uid });
    expect(s1.pending?.candidates).toEqual([cheng.uid]);
    s1 = expectOk(s1, { type: 'RESOLVE_PENDING', uid: cheng.uid });
    expect(s1.players[1].units[0]).toBeNull();
    expect(s1.players[1].backstage.map((c) => c.cardId)).toContain('blue_harmony_cheng');
    expect(s1.players[1].hand).toHaveLength(1); // 谢幕抽 1（属于澄的控制者后手）
    expect(s1.players[1].deck).toHaveLength(0);

    // 镇场贝斯·凪（谢幕回复 1000）
    let s2 = blank();
    s2.players[1].aura = MAX_AURA - 2000;
    const na = putUnit(s2, 1, 0, 'blue_bass_na', { position: 'defense' });
    const spell2 = addHand(s2, 'blue_silence_requiem');
    s2 = expectOk(s2, { type: 'CAST_SPELL', handUid: spell2.uid });
    s2 = expectOk(s2, { type: 'RESOLVE_PENDING', uid: na.uid });
    expect(s2.players[1].aura).toBe(MAX_AURA - 1000);

    // 没有守备角色时不能发动
    let s3 = blank();
    putUnit(s3, 1, 0, 'white_trainee_rin', { position: 'attack' });
    const spell3 = addHand(s3, 'blue_silence_requiem');
    expect(getSpellCastError(s3, spell3.uid)).toContain('守备');
    expectErr(s3, { type: 'CAST_SPELL', handUid: spell3.uid }, '守备');
  });

  it('苍色视线：敌方角色休止，直到你的下回合开始；攻击表示时抽 1', () => {
    let state = blank();
    const enemy = customUnit(state, 1, 0, 1500, 1500, 'attack');
    state.players[0].deck = [inst(state, 'white_trainee_rin')];
    const spell = addHand(state, 'blue_gaze');
    state = expectOk(state, { type: 'CAST_SPELL', handUid: spell.uid });
    state = expectOk(state, { type: 'RESOLVE_PENDING', uid: enemy.uid });
    const target = state.players[1].units[0]!;
    expect(target.disabledUntilTurn).toBe(12); // 当前 10 + 2
    expect(state.players[0].hand).toHaveLength(1); // 攻击表示抽 1
    expect(isResting(state, target)).toBe(true);

    state.players[1].deck = [inst(state, 'white_trainee_rin', 1)];
    state = expectOk(state, { type: 'END_TURN' });
    expect(state.active).toBe(1);
    expect(state.turnNumber).toBe(11);
    expect(getAttackerError(state, target.uid)).toContain('休止');
    state = expectOk(state, { type: 'END_TURN' });
    expect(state.turnNumber).toBe(12);
    expect(isResting(state, target)).toBe(false);
  });

  it('秘密交易：失去 1000 点气场，抽 2 张牌；气场不足时不能发动', () => {
    let state = blank();
    state.players[0].deck = [inst(state, 'white_trainee_rin'), inst(state, 'white_trainee_rin')];
    const spell = addHand(state, 'purple_secret_deal');
    state = expectOk(state, { type: 'CAST_SPELL', handUid: spell.uid });
    expect(state.players[0].aura).toBe(MAX_AURA - 1000);
    expect(state.players[0].hand).toHaveLength(2);
    expect(state.players[0].deck).toHaveLength(0);
    expect(state.players[0].backstage.map((c) => c.cardId)).toContain('purple_secret_deal');

    let s2 = blank();
    s2.players[0].aura = 1000;
    const spell2 = addHand(s2, 'purple_secret_deal');
    expect(getSpellCastError(s2, spell2.uid)).toContain('气场不足');
  });

  it('双生替身：召唤复制当前舞台能力 / 舞台经验的替身 Token（守备表示、无效果）', () => {
    let state = blank();
    const target = putUnit(state, 0, 0, 'red_sweet_singer', { marks: 2, position: 'attack' });
    expect(atkOf(target)).toBe(2000); // 1000 基础 + 2 枚标记×500
    const spell = addHand(state, 'purple_twin_stand_in');
    state = expectOk(state, { type: 'CAST_SPELL', handUid: spell.uid });
    state = expectOk(state, { type: 'RESOLVE_PENDING', uid: target.uid });
    const token = state.players[0].units[1]!;
    expect(token.name).toBe('替身');
    expect(token.isToken).toBe(true);
    expect(token.position).toBe('defense');
    expect(atkOf(token)).toBe(2000);
    expect(defOf(token)).toBe(1000);
    expect(token.keywords).toEqual([]);
  });

  it('安可曲：从后台选择 1 张角色卡加入手牌（不能选法术）', () => {
    let state = blank();
    const c1 = inst(state, 'white_trainee_rin');
    const c2 = inst(state, 'white_backstage_staff');
    const spell = inst(state, 'white_rehearsal');
    state.players[0].backstage = [c1, c2, spell];
    const encore = addHand(state, 'purple_encore_song');
    state = expectOk(state, { type: 'CAST_SPELL', handUid: encore.uid });
    expect(state.pending?.kind).toBe('select_backstage_character');
    expect(state.pending?.candidates.sort()).toEqual([c1.uid, c2.uid].sort());
    state = expectOk(state, { type: 'RESOLVE_PENDING', uid: c2.uid });
    expect(state.players[0].hand.map((c) => c.cardId)).toEqual(['white_backstage_staff']);
    expect(state.players[0].backstage.map((c) => c.uid).sort()).toEqual(
      [c1.uid, spell.uid, encore.uid].sort(),
    );
  });

  it('怪演·宵：登场时从后台随机将 1 张法术卡加入手牌，不拿角色卡', () => {
    let state = blank();
    const spell1 = inst(state, 'white_rehearsal');
    const spell2 = inst(state, 'white_stage_support');
    const character = inst(state, 'white_trainee_rin');
    state.players[0].backstage = [spell1, spell2, character];
    const card = addHand(state, 'purple_weird_actor_sho');
    state = expectOk(state, { type: 'SUMMON', handUid: card.uid, slot: 0, position: 'attack' });
    expect(state.players[0].hand).toHaveLength(1);
    expect(CARD_MAP[state.players[0].hand[0].cardId].type).not.toBe('character');
    expect(state.players[0].backstage.some((c) => c.uid === character.uid)).toBe(true);
  });

  it('月下低语（蓝英雄技能）：抽 1 张，然后选择 1 张手牌弃置进入后台', () => {
    let state = blank('hero_mio');
    const old = inst(state, 'white_backstage_staff');
    const a = inst(state, 'white_trainee_rin');
    const b = inst(state, 'white_rehearsal');
    state.players[0].hand = [old];
    state.players[0].deck = [a, b];
    state = expectOk(state, { type: 'USE_HERO_SKILL' });
    expect(state.players[0].heroSkillUsed).toBe(true);
    expect(state.pending?.kind).toBe('select_hand_discard');
    expect(state.pending?.candidates).toEqual([old.uid, a.uid]);
    expect(state.players[0].hand.map((card) => card.uid)).toEqual([old.uid, a.uid]);
    expect(state.players[0].deck.map((card) => card.uid)).toEqual([b.uid]);

    state = expectOk(state, { type: 'RESOLVE_PENDING', uid: old.uid });
    expect(state.players[0].hand.map((card) => card.uid)).toEqual([a.uid]);
    expect(state.players[0].backstage.map((card) => card.uid)).toEqual([old.uid]);
    expectErr(state, { type: 'USE_HERO_SKILL' }, '已经使用过');
  });

  it('喝彩标记最多 2 枚（每枚 +500 舞台能力）；回合结束触发应援团长·杏 / 调音室各回复 500', () => {
    let state = blank();
    state.players[0].aura = MAX_AURA - 2000;
    const leader = putUnit(state, 0, 0, 'red_cheer_leader', { marks: 0 });
    const buffed = putUnit(state, 0, 1, 'white_trainee_rin', { marks: 2 });
    expect(atkOf(buffed)).toBe(2000); // 1000 + 2×500
    expect(atkOf(leader)).toBe(500);

    // 调音室需要 2 个守备表示角色
    state.players[0].programs[0] = inst(state, 'blue_tuning_room');
    leader.position = 'defense';
    buffed.position = 'defense';
    state.players[1].deck = [inst(state, 'white_trainee_rin', 1)];

    state = expectOk(state, { type: 'END_TURN' });
    // 初始 6000，应援团长·杏 +500、调音室 +500 → 7000
    expect(state.players[0].aura).toBe(MAX_AURA - 1000);
  });

  it('气场归零即熄灯；对局结束之后不能再行动', () => {
    let state = blank();
    state.players[1].aura = 1000;
    const a = customUnit(state, 0, 0, 1000, 1000);
    state = expectOk(state, { type: 'DECLARE_ATTACK', attackerUid: a.uid, targetHero: true });
    expect(state.phase).toBe('ended');
    expect(state.winner).toBe(0);
    expect(state.players[1].aura).toBe(0);
    expect(state.pending).toBeNull();
    expectErr(state, { type: 'END_TURN' }, '已经结束');
  });
});

// ───────────────────────── 曲库 / 手牌 / 回合 ─────────────────────────

describe('曲库、手牌上限与回合', () => {
  it('曲库抽空后触发「哑火」递增伤害（500、1000、1500…）', () => {
    let state = blank();
    state.players[1].deck = [];
    state.players[0].deck = [];
    state = expectOk(state, { type: 'END_TURN' }); // 后手回合抽牌 → 哑火 500
    expect(state.active).toBe(1);
    expect(state.players[1].aura).toBe(MAX_AURA - 500);
    expect(state.players[1].fatigue).toBe(1);
    state = expectOk(state, { type: 'END_TURN' }); // 先手回合抽牌 → 哑火 500
    expect(state.players[0].aura).toBe(MAX_AURA - 500);
    state = expectOk(state, { type: 'END_TURN' }); // 后手再次抽牌 → 哑火 1000
    expect(state.players[1].aura).toBe(MAX_AURA - 1500);
    expect(state.players[1].fatigue).toBe(2);
  });

  it('手牌上限 9：超出时抽到的牌直接进后台', () => {
    let state = blank();
    for (let i = 0; i < 8; i++) addHand(state, 'white_trainee_rin');
    const spell = addHand(state, 'white_stage_support');
    expect(state.players[0].hand).toHaveLength(9);
    const draw1 = inst(state, 'white_trainee_rin');
    const draw2 = inst(state, 'white_rehearsal');
    state.players[0].deck = [draw1, draw2];

    state = expectOk(state, { type: 'CAST_SPELL', handUid: spell.uid });
    expect(state.players[0].hand).toHaveLength(9);
    expect(state.players[0].hand.map((c) => c.uid)).toContain(draw1.uid);
    expect(state.players[0].hand.map((c) => c.uid)).not.toContain(draw2.uid);
    expect(state.players[0].backstage.map((c) => c.uid)).toContain(draw2.uid);
    expect(state.players[0].deck).toHaveLength(0);
  });

  it('常规登场所需的校验辅助函数与引擎行为一致', () => {
    let state = blank();
    const card = addHand(state, 'red_center_sayo');
    expect(getSummonError(state, card.uid, 0, 'attack', [])).toContain('需要交接 1 名角色');
    const fodder = customUnit(state, 0, 0, 1000, 1000);
    expect(getSummonError(state, card.uid, 0, 'attack', [fodder.uid])).toBeNull();
    state.players[0].normalSummonUsed = true;
    expect(getSummonError(state, card.uid, 0, 'attack', [fodder.uid])).toContain('常规登场');
  });

  it('场上最大 4 名角色；交接后可用交接对象所在的格子', () => {
    let state = blank();
    for (let i = 0; i < 4; i++) putUnit(state, 0, i, 'white_trainee_rin');
    expect(unitsOf(state, 0)).toHaveLength(4);
    const extra = addHand(state, 'white_trainee_rin');
    expectErr(state, { type: 'SUMMON', handUid: extra.uid, slot: 0, position: 'attack' }, '已被占用');
    state.players[0].normalSummonUsed = false;
    expectErr(state, { type: 'SUMMON', handUid: extra.uid, slot: 0, position: 'attack' }, '占用');
    // 交接后可用交接对象所在的格子
    const key = addHand(state, 'red_center_sayo');
    const fodderUid = state.players[0].units[2]!.uid;
    state = expectOk(state, {
      type: 'SUMMON',
      handUid: key.uid,
      slot: 2,
      position: 'defense',
      relayUids: [fodderUid],
    });
    expect(findUnit(state, fodderUid)).toBeNull();
    expect(state.players[0].units[2]?.name).toBe('闪耀 Center·小夜');
  });
});

// ───────────────────────── 其余卡牌与英雄技能 ─────────────────────────

describe('补全：其余卡牌与英雄技能', () => {
  it('红英雄「报恩的回礼」：摘除 1 枚喝彩标记，二选一回复 500 气场或抽 1 张牌', () => {
    let state = blank('hero_nagisa');
    state.players[0].aura = 6000;
    state.players[0].deck = [inst(state, 'white_rehearsal'), inst(state, 'white_rehearsal')];
    const u = putUnit(state, 0, 0, 'white_trainee_rin', { marks: 2 });
    state = expectOk(state, { type: 'USE_HERO_SKILL' });
    expect(state.pending?.kind).toBe('select_target');
    expect(state.pending?.candidates).toEqual([u.uid]);
    state = expectOk(state, { type: 'RESOLVE_PENDING', uid: u.uid });
    expect(state.players[0].units[0]?.marks).toBe(1);
    expect(atkOf(state.players[0].units[0]!)).toBe(1500);
    expect(state.pending?.kind).toBe('select_nagisa_mode');
    expect(state.pending?.candidates).toEqual(['heal', 'draw']);
    state = expectOk(state, { type: 'RESOLVE_PENDING', uid: 'heal' });
    expect(state.players[0].aura).toBe(6500);
    expect(state.players[0].hand).toHaveLength(0);
    expect(state.players[0].heroSkillUsed).toBe(true);
    expect(getHeroSkillError(state)).toContain('已经使用过');

    // 回复上限 8000
    let capped = blank('hero_nagisa');
    capped.players[0].aura = 7800;
    const uc = putUnit(capped, 0, 0, 'white_trainee_rin', { marks: 1 });
    capped = expectOk(capped, { type: 'USE_HERO_SKILL' });
    capped = expectOk(capped, { type: 'RESOLVE_PENDING', uid: uc.uid });
    capped = expectOk(capped, { type: 'RESOLVE_PENDING', uid: 'heal' });
    expect(capped.players[0].aura).toBe(MAX_AURA);

    // 选择抽 1 张牌
    let drawCase = blank('hero_nagisa');
    drawCase.players[0].deck = [inst(drawCase, 'white_rehearsal')];
    const ud = putUnit(drawCase, 0, 0, 'white_trainee_rin', { marks: 1 });
    drawCase = expectOk(drawCase, { type: 'USE_HERO_SKILL' });
    drawCase = expectOk(drawCase, { type: 'RESOLVE_PENDING', uid: ud.uid });
    drawCase = expectOk(drawCase, { type: 'RESOLVE_PENDING', uid: 'draw' });
    expect(drawCase.players[0].units[0]?.marks).toBe(0);
    expect(drawCase.players[0].hand.map((c) => c.cardId)).toEqual(['white_rehearsal']);

    // 没有带喝彩标记的角色时不能发动
    const none = blank('hero_nagisa');
    putUnit(none, 0, 0, 'white_trainee_rin');
    expect(getHeroSkillError(none)).toContain('没有带喝彩标记的友方角色');
  });

  it('可爱宣言：补 1 枚标记；达成 2 枚时抽 1 张牌', () => {
    let state = blank();
    state.players[0].deck = [inst(state, 'white_rehearsal')];
    const u = putUnit(state, 0, 0, 'white_trainee_rin', { marks: 1 });
    const spell = addHand(state, 'red_cute_declaration');
    state = expectOk(state, { type: 'CAST_SPELL', handUid: spell.uid });
    expect(state.pending?.candidates).toEqual([u.uid]);
    state = expectOk(state, { type: 'RESOLVE_PENDING', uid: u.uid });
    expect(state.players[0].units[0]?.marks).toBe(2);
    expect(state.players[0].hand).toHaveLength(1);
    expect(state.players[0].deck).toHaveLength(0);
  });

  it('满心应援：气场回复 1000，再给友方角色放置 1 枚标记（满 8000 不溢出）', () => {
    let state = blank();
    state.players[0].aura = MAX_AURA - 2000;
    const u = putUnit(state, 0, 0, 'white_trainee_rin', { marks: 0 });
    const spell = addHand(state, 'red_full_cheer');
    state = expectOk(state, { type: 'CAST_SPELL', handUid: spell.uid });
    expect(state.players[0].aura).toBe(MAX_AURA - 1000);
    expect(state.pending?.candidates).toEqual([u.uid]);
    state = expectOk(state, { type: 'RESOLVE_PENDING', uid: u.uid });
    expect(state.players[0].units[0]?.marks).toBe(1);

    let s2 = blank();
    s2.players[0].aura = MAX_AURA;
    putUnit(s2, 0, 0, 'white_trainee_rin', { marks: 0 });
    const spell2 = addHand(s2, 'red_full_cheer');
    s2 = expectOk(s2, { type: 'CAST_SPELL', handUid: spell2.uid });
    expect(s2.players[0].aura).toBe(MAX_AURA);
    if (s2.pending) s2 = expectOk(s2, { type: 'RESOLVE_PENDING', uid: s2.pending.candidates[0] });
    expect(s2.players[0].units[0]?.marks).toBe(1);
  });

  it('荧光棒之海：尽量召唤 2 个 0/500 荧光棒（守备·聚光·Token）；没有空位时不能发动', () => {
    let state = blank();
    const spell = addHand(state, 'yellow_stick_sea');
    state = expectOk(state, { type: 'CAST_SPELL', handUid: spell.uid });
    const tokens = unitsOf(state, 0);
    expect(tokens).toHaveLength(2);
    for (const t of tokens) {
      expect(t.name).toBe('荧光棒');
      expect(t.isToken).toBe(true);
      expect(t.position).toBe('defense');
      expect(t.baseAtk).toBe(0);
      expect(t.baseDef).toBe(500);
      expect(t.keywords).toContain('spotlight');
    }

    // 只剩 1 个空位 → 只召唤 1 个
    let s2 = blank();
    for (let i = 0; i < 3; i++) customUnit(s2, 0, i, 1000, 1000);
    const spell2 = addHand(s2, 'yellow_stick_sea');
    s2 = expectOk(s2, { type: 'CAST_SPELL', handUid: spell2.uid });
    expect(unitsOf(s2, 0)).toHaveLength(4);
    expect(s2.players[0].units[3]?.name).toBe('荧光棒');

    // 满场不能发动
    let s3 = blank();
    for (let i = 0; i < 4; i++) customUnit(s3, 0, i, 1000, 1000);
    const spell3 = addHand(s3, 'yellow_stick_sea');
    expect(getSpellCastError(s3, spell3.uid)).toContain('角色位已满');
  });

  it('临时替补 / 万能应援 / 客串嘉宾：Token 与回合内强化（+500 / +500 / +1000）', () => {
    // 临时替补：500/1000 守备 Token
    let s1 = blank();
    const sub = addHand(s1, 'white_temp_sub');
    s1 = expectOk(s1, { type: 'CAST_SPELL', handUid: sub.uid });
    const token = s1.players[0].units[0]!;
    expect(token.name).toBe('替补');
    expect(atkOf(token)).toBe(500);
    expect(defOf(token)).toBe(1000);
    expect(token.position).toBe('defense');
    expect(token.isToken).toBe(true);

    // 客串嘉宾：登场给另一个友方角色本回合舞台能力 +500（不能选自己；只有自己时不进入待选）
    let s2 = blank();
    const other = putUnit(s2, 0, 0, 'white_trainee_rin');
    const guest = addHand(s2, 'white_guest_star');
    s2 = expectOk(s2, { type: 'SUMMON', handUid: guest.uid, slot: 1, position: 'attack' });
    expect(s2.pending?.candidates).toEqual([other.uid]);
    s2 = expectOk(s2, { type: 'RESOLVE_PENDING', uid: other.uid });
    expect(s2.players[0].units[0]?.tempAtk).toBe(500);
    expect(atkOf(s2.players[0].units[0]!)).toBe(1500);

    let s3 = blank();
    const guestAlone = addHand(s3, 'white_guest_star');
    s3 = expectOk(s3, { type: 'SUMMON', handUid: guestAlone.uid, slot: 0, position: 'attack' });
    expect(s3.pending).toBeNull();

    // 万能应援：本回合 +500/+500，回合交给对手后清空
    let s4 = blank();
    const target = putUnit(s4, 0, 0, 'white_trainee_rin');
    const cheer = addHand(s4, 'white_universal_cheer');
    s4 = expectOk(s4, { type: 'CAST_SPELL', handUid: cheer.uid });
    s4 = expectOk(s4, { type: 'RESOLVE_PENDING', uid: target.uid });
    const buffed = s4.players[0].units[0]!;
    expect(atkOf(buffed)).toBe(1500);
    expect(defOf(buffed)).toBe(1500);
    s4.players[1].deck = [inst(s4, 'white_trainee_rin', 1)];
    s4 = expectOk(s4, { type: 'END_TURN' });
    expect(s4.players[0].units[0]?.tempAtk).toBe(0);
    expect(s4.players[0].units[0]?.tempDef).toBe(0);
    expect(atkOf(s4.players[0].units[0]!)).toBe(1000);

    // 安可呼声：舞台能力 +1000
    let s5 = blank();
    const target5 = putUnit(s5, 0, 0, 'white_trainee_rin');
    const call = addHand(s5, 'white_encore_call');
    s5 = expectOk(s5, { type: 'CAST_SPELL', handUid: call.uid });
    s5 = expectOk(s5, { type: 'RESOLVE_PENDING', uid: target5.uid });
    expect(atkOf(s5.players[0].units[0]!)).toBe(2000);
  });

  it('终幕魔女（KEY · 交接 2）：登场自动破坏敌方舞台能力最高与舞台经验最高角色（同一人只破一次）', () => {
    let s1 = blank();
    const f1 = putUnit(s1, 0, 0, 'white_trainee_rin');
    const f2 = putUnit(s1, 0, 2, 'white_trainee_rin');
    const hiAtk = putUnit(s1, 1, 0, 'white_trainee_rin', { baseAtk: 2500, baseDef: 800, position: 'attack' });
    const hiDef = putUnit(s1, 1, 1, 'white_trainee_rin', { baseAtk: 600, baseDef: 3000, position: 'defense' });
    const low = putUnit(s1, 1, 2, 'white_trainee_rin', { baseAtk: 500, baseDef: 500, position: 'attack' });
    const key1 = addHand(s1, 'purple_finale_witch');
    s1 = expectOk(s1, { type: 'SUMMON', handUid: key1.uid, slot: 1, position: 'attack', relayUids: [f1.uid, f2.uid] });
    expect(s1.pending).toBeNull();
    expect(s1.players[1].units.filter(Boolean).map((u) => u!.uid)).toEqual([low.uid]);
    expect(s1.players[1].backstage.map((c) => c.uid)).toEqual(expect.arrayContaining([hiAtk.uid, hiDef.uid]));
    expect(s1.players[0].units[1]?.name).toBe('终幕魔女');
    expect(atkOf(s1.players[0].units[1]!)).toBe(1500);
    expect(defOf(s1.players[0].units[1]!)).toBe(2000);

    let s2 = blank();
    const g1 = putUnit(s2, 0, 0, 'white_trainee_rin');
    const g2 = putUnit(s2, 0, 2, 'white_trainee_rin');
    const both = putUnit(s2, 1, 0, 'white_trainee_rin', { baseAtk: 2500, baseDef: 3000, position: 'attack' });
    const other = putUnit(s2, 1, 1, 'white_trainee_rin', { baseAtk: 500, baseDef: 800, position: 'defense' });
    const key2 = addHand(s2, 'purple_finale_witch');
    s2 = expectOk(s2, { type: 'SUMMON', handUid: key2.uid, slot: 1, position: 'attack', relayUids: [g1.uid, g2.uid] });
    expect(s2.pending).toBeNull();
    expect(s2.players[1].units[0]).toBeNull();
    expect(s2.players[1].units[1]?.uid).toBe(other.uid);
    expect(s2.players[1].backstage.map((c) => c.uid)).toEqual([both.uid]);
  });

  it('紫英雄神宫寺其方「雾气弥漫」：为敌方添加 1 层雾气；敌方达到 22 层时直接获胜；每回合 1 次', () => {
    let state = blank('hero_kihou');
    expect(state.players[1].fog).toBe(0);
    state = expectOk(state, { type: 'USE_HERO_SKILL' });
    expect(state.players[1].fog).toBe(1);
    expect(state.players[0].heroSkillUsed).toBe(true);
    expect(getHeroSkillError(state)).toContain('已经使用过');

    // 敌方已有 21 层：再施加 1 层达到 22 层，直接获得本场对战胜利
    const s2 = blank('hero_kihou');
    s2.players[1].fog = 21;
    const won = expectOk(s2, { type: 'USE_HERO_SKILL' });
    expect(won.players[1].fog).toBe(22);
    expect(won.phase).toBe('ended');
    expect(won.winner).toBe(0);
  });

  it('场地格每个玩家 1 格：自己的新场地替换旧场地并进后台（非破坏）', () => {
    let state = blank();
    const f1 = addHand(state, 'yellow_flash_live');
    state = expectOk(state, { type: 'CAST_SPELL', handUid: f1.uid });
    expect(state.players[0].field?.cardId).toBe('yellow_flash_live');
    const f2 = addHand(state, 'white_daylight_theater');
    state = expectOk(state, { type: 'CAST_SPELL', handUid: f2.uid });
    expect(state.players[0].field?.cardId).toBe('white_daylight_theater');
    expect(state.players[0].backstage.map((c) => c.cardId)).toContain('yellow_flash_live');
  });

  it('法术位 4 格：双方各有 4 个节目位，放满后不能再施放；即兴法术不占格', () => {
    let state = blank();
    expect(state.players[0].programs).toHaveLength(4);
    expect(state.players[1].programs).toHaveLength(4);
    const p1 = addHand(state, 'blue_tuning_room');
    const p2 = addHand(state, 'blue_tuning_room');
    const p3 = addHand(state, 'blue_tuning_room');
    const p4 = addHand(state, 'blue_tuning_room');
    const p5 = addHand(state, 'blue_tuning_room');
    state = expectOk(state, { type: 'CAST_SPELL', handUid: p1.uid, slot: 0 });
    state = expectOk(state, { type: 'CAST_SPELL', handUid: p2.uid, slot: 1 });
    state = expectOk(state, { type: 'CAST_SPELL', handUid: p3.uid, slot: 2 });
    state = expectOk(state, { type: 'CAST_SPELL', handUid: p4.uid, slot: 3 });
    expect(state.players[0].programs.every((c) => c !== null)).toBe(true);
    expect(getSpellCastError(state, p5.uid)).toContain('法术位已满（4 格）');
    expectErr(state, { type: 'CAST_SPELL', handUid: p5.uid }, '法术位已满');
    expect(getSpellCastError(state, p5.uid, 4)).toContain('无效的法术位');
    const instant = addHand(state, 'white_rehearsal');
    state.players[0].deck = [inst(state, 'white_trainee_rin')];
    state = expectOk(state, { type: 'CAST_SPELL', handUid: instant.uid });
    // 手上仍有 1 张放不下的节目 + 抽到的 1 张 = 2 张
    expect(state.players[0].hand).toHaveLength(2);
    expect(state.players[0].hand.map((c) => c.cardId)).toContain('white_trainee_rin');
    expect(state.players[0].backstage.map((c) => c.cardId)).toContain('white_rehearsal');
    expect(state.players[0].programs.filter((c) => c !== null)).toHaveLength(4);
  });
});

// ───────────────────────── 开局随机先后手 ─────────────────────────

describe('开局先后手随机（decideFirstSeat）', () => {
  it('同一 seed 结果稳定、可复现（相同种子重开同一局先后手一致）', () => {
    expect(decideFirstSeat(20261216)).toBe(decideFirstSeat(20261216));
    expect(decideFirstSeat(12345)).toBe(decideFirstSeat(12345));
    expect([0, 1]).toContain(decideFirstSeat(0));
    expect([0, 1]).toContain(decideFirstSeat(0xffffffff));
  });

  it('连续 2000 个种子中两种先后手都会出现且大致均衡（40%–60%）', () => {
    let zero = 0;
    for (let seed = 1; seed <= 2000; seed++) {
      if (decideFirstSeat(seed) === 0) zero += 1;
    }
    expect(zero).toBeGreaterThan(800);
    expect(zero).toBeLessThan(1200);
    // 同一个大厅配置（heroIds 顺序固定）下，不同种子的先手可以是任意一方
    const outcomes = new Set([1, 2, 3, 4, 5, 6, 7, 8].map((seed) => decideFirstSeat(seed)));
    expect(outcomes.size).toBe(2);
  });
});

// ───────────────────────── 关键词：快闪 ─────────────────────────

describe('关键词「快闪」：登场的下个我方回合结束时 / 攻击一次后离场', () => {
  it('荧光棒 Token 带聚光与快闪：当回合与下回合开始仍在场，于下个我方回合结束时离场消失', () => {
    let state = blank();
    const stickSea = addHand(state, 'yellow_stick_sea');
    state = expectOk(state, { type: 'CAST_SPELL', handUid: stickSea.uid });
    const token = state.players[0].units[0]!;
    expect(token.name).toBe('荧光棒');
    expect(token.keywords).toEqual(expect.arrayContaining(['spotlight', 'flash']));
    expect(token.enteredTurn).toBe(10);
    state.players[0].deck = [inst(state, 'white_rehearsal'), inst(state, 'white_rehearsal')];
    state.players[1].deck = [inst(state, 'white_rehearsal', 1), inst(state, 'white_rehearsal', 1)];

    // 登场当回合结束：仍在场（要等到「登场的下个我方回合结束时」）
    state = expectOk(state, { type: 'END_TURN' });
    expect(state.active).toBe(1);
    expect(state.players[0].units[0]?.uid).toBe(token.uid);

    // 对手回合结束 → 己方下个回合开始：仍在场
    state = expectOk(state, { type: 'END_TURN' });
    expect(state.active).toBe(0);
    expect(state.players[0].units[0]?.uid).toBe(token.uid);

    // 己方下个回合结束时：快闪离场消失（Token 不进后台）
    state = expectOk(state, { type: 'END_TURN' });
    expect(state.players[0].units[0]).toBeNull();
    expect(state.players[0].backstage.some((c) => c.cardId === 'token_stick')).toBe(false);
    expect(
      state.log.some((l) => l.text.includes('快闪') && l.text.includes('下个我方回合结束时离场消失')),
    ).toBe(true);
  });

  it('非 Token 快闪角色攻击一次后立即离场（送入后台、非破坏、不触发谢幕）', () => {
    let state = blank();
    const unit = customUnit(state, 0, 0, 2000, 1000, 'attack', { keywords: ['flash'], enteredTurn: 9 });
    state = expectOk(state, { type: 'DECLARE_ATTACK', attackerUid: unit.uid, targetHero: true });
    expect(state.players[1].aura).toBe(MAX_AURA - 2000);
    expect(state.players[0].units[0]).toBeNull();
    expect(state.players[0].backstage).toHaveLength(1);
    expect(state.players[0].backstage[0]).toMatchObject({ uid: unit.uid, cardId: 'white_trainee_rin' });
    const logs = state.log.map((l) => l.text).join('\n');
    expect(logs).toContain('快闪：攻击后离场，送入后台（非破坏）');
    expect(logs).not.toContain('被战斗破坏');
  });

  it('快闪角色攻击未击破目标也离场；被战斗破坏时不重复送入后台', () => {
    // 攻击守备角色相抵（未击破）：攻击者仍离场
    let state = blank();
    const weak = customUnit(state, 0, 0, 1000, 500, 'attack', { keywords: ['flash'], enteredTurn: 9 });
    const wall = putUnit(state, 1, 0, 'white_trainee_rin', { position: 'defense' });
    state = expectOk(state, { type: 'DECLARE_ATTACK', attackerUid: weak.uid, targetUid: wall.uid });
    expect(state.players[1].aura).toBe(MAX_AURA);
    expect(state.players[0].units[0]).toBeNull();
    expect(state.players[0].backstage.map((c) => c.uid)).toContain(weak.uid);

    // 不敌更高攻击力的敌方攻击表示角色：被战斗破坏 → 仅一次进后台，不触发快闪离场日志
    let s2 = blank();
    const loser = customUnit(s2, 0, 0, 1000, 500, 'attack', { keywords: ['flash'], enteredTurn: 9 });
    const enemy = customUnit(s2, 1, 0, 2000, 2000, 'attack');
    s2 = expectOk(s2, { type: 'DECLARE_ATTACK', attackerUid: loser.uid, targetUid: enemy.uid });
    expect(s2.players[0].units[0]).toBeNull();
    expect(s2.players[0].backstage.filter((c) => c.uid === loser.uid)).toHaveLength(1);
    const logs2 = s2.log.map((l) => l.text).join('\n');
    expect(logs2).toContain('被战斗破坏');
    expect(logs2).not.toContain('快闪：攻击后离场');
  });

  it('快闪离场晚于回合结束时效果，并仅移除快闪单位', () => {
    let state = blank();
    state.players[0].aura = 5000;
    // 应援团长·杏（回合结束时：有 2 枚喝彩标记角色则回复 500）+ 快闪（上一回合登场：enteredTurn 9）
    const leaving = putUnit(state, 0, 0, 'red_cheer_leader', { keywords: ['flash'], enteredTurn: 9 });
    putUnit(state, 0, 1, 'white_trainee_rin', { marks: 2 });
    putUnit(state, 0, 2, 'white_trainee_rin'); // 不带快闪，留场
    state.players[1].deck = [inst(state, 'white_rehearsal', 1)];
    state = expectOk(state, { type: 'END_TURN' });
    expect(state.players[0].aura).toBe(5500); // 先结算回合结束时效果 +500
    expect(state.players[0].units[0]).toBeNull(); // 快闪离场
    expect(state.players[0].units[1]).not.toBeNull();
    expect(state.players[0].units[2]).not.toBeNull();
    expect(state.players[0].backstage.some((c) => c.uid === leaving.uid)).toBe(true);
    const healIdx = state.log.findIndex(
      (l) => l.text.includes('应援团长·杏') && l.text.includes('回合结束效果'),
    );
    const leaveIdx = state.log.findIndex((l) => l.text.includes('快闪：下个我方回合结束时离场'));
    expect(healIdx).toBeGreaterThanOrEqual(0);
    expect(leaveIdx).toBeGreaterThan(healIdx);
  });
});
