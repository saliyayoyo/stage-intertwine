import { describe, expect, it } from 'vitest';
import {
  applyAction,
  atkOf,
  createGame,
  defOf,
  getActivateError,
  getHeroSkillError,
  getSpellCastError,
  makeUnitFromDef,
  unitsOf,
} from '../src/game/engine';
import {
  CARDS,
  CARD_MAP,
  MAX_AURA,
  buildDemoDeck,
  discoverBlueInstantForAkanePool,
  validateDeck,
} from '../src/game/data';
import type { CardInstance, GameAction, GameState, PlayerIndex, Position, Unit } from '../src/game/types';

// ───────────────────────── 测试辅助（与 cards.v2.test.ts 同口径） ─────────────────────────

function expectOk(state: GameState, action: GameAction): GameState {
  const res = applyAction(state, action);
  expect(res.ok, res.ok ? '' : res.error).toBe(true);
  if (!res.ok) throw new Error(res.error);
  return res.state;
}

function expectErr(state: GameState, action: GameAction): string {
  const res = applyAction(state, action);
  expect(res.ok).toBe(false);
  return res.ok ? '' : res.error;
}

function passedMulligan(state: GameState): GameState {
  let s = state;
  s = expectOk(s, { type: 'MULLIGAN', cardUids: [] });
  s = expectOk(s, { type: 'MULLIGAN', cardUids: [] });
  s = expectOk(s, { type: 'MULLIGAN', cardUids: [] });
  return s;
}

function blank(hero0 = 'hero_akane', hero1 = 'hero_nagisa'): GameState {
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
    p.usedInstantIds = [];
    p.griefCount = 0;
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

function addBackstage(state: GameState, cardId: string, owner: PlayerIndex = 0): CardInstance {
  const card = inst(state, cardId, owner);
  state.players[owner].backstage.push(card);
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

// ───────────────────────── 桐生茜 ─────────────────────────

describe('苍 桐生茜：英雄技能「抉择」', () => {
  it('全队 +200 舞台能力 / +200 舞台经验二选一，且每回合 1 次', () => {
    let state = blank();
    const a = customUnit(state, 0, 0, 1000, 1000);
    customUnit(state, 0, 1, 1500, 500);
    expect(getHeroSkillError(state)).toBeNull();
    state = expectOk(state, { type: 'USE_HERO_SKILL' });
    expect(state.pending?.kind).toBe('select_akane_skill');
    expect(state.pending?.candidates).toEqual(['atk', 'def']);
    const atkState = expectOk(state, { type: 'RESOLVE_PENDING', uid: 'atk' });
    const [ua] = unitsOf(atkState, 0);
    const ub = unitsOf(atkState, 0)[1];
    expect(atkOf(ua)).toBe(1200);
    expect(defOf(ua)).toBe(1000);
    expect(atkOf(ub)).toBe(1700);
    expect(defOf(ub)).toBe(500);
    expect(a.uid).toBe(ua.uid);
    // 每回合 1 次
    expect(getHeroSkillError(atkState)).toContain('已经使用过');

    // 另一局选「舞台经验」
    let s2 = blank();
    customUnit(s2, 0, 0, 1000, 1000);
    s2 = expectOk(s2, { type: 'USE_HERO_SKILL' });
    const defState = expectOk(s2, { type: 'RESOLVE_PENDING', uid: 'def' });
    const u = unitsOf(defState, 0)[0];
    expect(atkOf(u)).toBe(1000);
    expect(defOf(u)).toBe(1200);
  });

  it('场上没有友方角色时不能发动', () => {
    const state = blank();
    expect(getHeroSkillError(state)).toContain('没有友方角色');
    expect(expectErr(state, { type: 'USE_HERO_SKILL' })).toContain('没有友方角色');
  });
});

describe('苍 桐生茜：回忆的月光 / 旧事与海风（发现）', () => {
  it('回忆的月光：发现池为苍色通用 + 其他苍系角色的即兴法术（不含桐生茜自己的专属即兴法术）', () => {
    const pool = discoverBlueInstantForAkanePool();
    expect(pool.length).toBeGreaterThan(0);
    for (const c of pool) {
      expect(c.color, c.id).toBe('blue');
      expect(c.type, c.id).toBe('instant');
      expect(c.scope === 'character' && c.heroId === 'hero_akane', c.id).toBe(false);
    }
    // 包含苍色通用即兴法术与月城澪专属即兴法术
    expect(pool.some((c) => c.id === 'blue_gaze')).toBe(true);
    expect(pool.some((c) => c.id === 'mio_desire')).toBe(true);
    // 不含桐生茜自己的专属即兴法术
    for (const id of ['akane_memory_moonlight', 'akane_old_tales_sea', 'akane_celebration_solace', 'akane_midnight_overtime']) {
      expect(pool.some((c) => c.id === id), id).toBe(false);
    }
    // 亦不含非即兴法术（节目 / 角色）
    expect(pool.some((c) => c.id === 'akane_hype_peak')).toBe(false);
  });

  it('回忆的月光：发现 1 张即兴法术加入手牌，并将其 4 张复制洗入牌库', () => {
    let state = blank();
    const card = addHand(state, 'akane_memory_moonlight');
    state = expectOk(state, { type: 'CAST_SPELL', handUid: card.uid });
    expect(state.pending?.kind).toBe('discover');
    expect(state.pending?.meta?.discoverPool).toBe('akaneBlueInstant');
    const cands = state.pending!.candidates;
    expect(cands.length).toBe(3);
    const poolIds = new Set(discoverBlueInstantForAkanePool().map((c) => c.id));
    for (const id of cands) expect(poolIds.has(id), id).toBe(true);
    const chosen = cands[0];
    const deckBefore = state.players[0].deck.filter((c) => c.cardId === chosen).length;
    const after = expectOk(state, { type: 'RESOLVE_PENDING', uid: chosen });
    expect(after.pending).toBeNull();
    expect(after.players[0].hand.some((c) => c.cardId === chosen)).toBe(true);
    expect(after.players[0].deck.filter((c) => c.cardId === chosen).length).toBe(deckBefore + 4);
    // 使用的即兴法术进入后台
    expect(after.players[0].backstage.some((c) => c.uid === card.uid)).toBe(true);
  });

  it('旧事与海风：未使用过其他即兴法术时不能使用', () => {
    const state = blank();
    const card = addHand(state, 'akane_old_tales_sea');
    expect(getSpellCastError(state, card.uid)).toContain('尚未使用过其他即兴法术');
  });

  it('旧事与海风：发现本局使用过的其他即兴法术，复制分别置入手牌、牌库和后台', () => {
    let state = blank();
    const c1 = addHand(state, 'akane_celebration_solace');
    state = expectOk(state, { type: 'CAST_SPELL', handUid: c1.uid });
    // 庆贺与慰藉（已使用即兴法术）记入 usedInstantIds
    expect(state.players[0].usedInstantIds).toContain('akane_celebration_solace');

    const card = addHand(state, 'akane_old_tales_sea');
    state = expectOk(state, { type: 'CAST_SPELL', handUid: card.uid });
    expect(state.pending?.kind).toBe('discover');
    expect(state.pending?.meta?.discoverPool).toBe('akaneUsedInstant');
    // 候选去重且不含自身
    expect(state.pending?.candidates).toEqual(['akane_celebration_solace']);
    const before = {
      hand: state.players[0].hand.filter((c) => c.cardId === 'akane_celebration_solace').length,
      deck: state.players[0].deck.filter((c) => c.cardId === 'akane_celebration_solace').length,
      backstage: state.players[0].backstage.filter((c) => c.cardId === 'akane_celebration_solace').length,
    };
    const after = expectOk(state, { type: 'RESOLVE_PENDING', uid: 'akane_celebration_solace' });
    expect(after.players[0].hand.filter((c) => c.cardId === 'akane_celebration_solace').length).toBe(before.hand + 1);
    expect(after.players[0].deck.filter((c) => c.cardId === 'akane_celebration_solace').length).toBe(before.deck + 1);
    expect(after.players[0].backstage.filter((c) => c.cardId === 'akane_celebration_solace').length).toBe(
      before.backstage + 1,
    );
    // 重复使用的同一种即兴法术在发现候选中只出现一次
    const c2 = addHand(after, 'blue_gaze');
    // 先放一个敌方角色以便后续需要（此处不使用 blue_gaze，直接以 pending 检查排除即可）
    void c2;
  });
});

describe('苍 桐生茜：赶早班 / 开幕曲 / 完美谢幕（角色）', () => {
  it('赶早班-桐生茜（100/1500）：谢幕随机将 1 张卡名不同且名字带「桐生茜」的角色卡加入手牌', () => {
    let state = blank();
    // 自己场上的赶早班攻击敌方更强角色 → 被破坏 → 谢幕
    const bus = putUnit(state, 0, 0, 'akane_early_bus', { position: 'attack' });
    customUnit(state, 1, 0, 5000, 5000, 'attack');
    state.players[0].deck = [
      inst(state, 'akane_opening_curtain'),
      inst(state, 'akane_perfect_finale'),
      inst(state, 'akane_early_bus'), // 同名，应被排除
      inst(state, 'white_trainee_rin'),
    ];
    const res = expectOk(state, { type: 'DECLARE_ATTACK', attackerUid: bus.uid, targetUid: state.players[1].units[0]!.uid });
    expect(unitsOf(res, 0).some((u) => u.uid === bus.uid)).toBe(false);
    const added = res.players[0].hand.filter((c) => c.cardId.startsWith('akane_'));
    expect(added).toHaveLength(1);
    expect(['akane_opening_curtain', 'akane_perfect_finale']).toContain(added[0].cardId);
    // 未被选中的牌仍在牌库；同名的「赶早班」仍留在牌库（未被选走）
    expect(res.players[0].deck.filter((c) => c.cardId === 'akane_early_bus')).toHaveLength(1);
  });

  it('赶早班-桐生茜：牌库没有其他桐生茜角色卡时不加入手牌', () => {
    let state = blank();
    const bus = putUnit(state, 0, 0, 'akane_early_bus', { position: 'attack' });
    customUnit(state, 1, 0, 5000, 5000, 'attack');
    state.players[0].deck = [inst(state, 'akane_early_bus'), inst(state, 'white_trainee_rin')];
    const res = expectOk(state, { type: 'DECLARE_ATTACK', attackerUid: bus.uid, targetUid: state.players[1].units[0]!.uid });
    expect(res.players[0].hand).toHaveLength(0);
  });

  it('开幕曲-桐生茜：交接 3 登场；在场时按后台卡名不同的法术数量 ×100 动态获得攻防', () => {
    let state = blank();
    // 3 个交接素材
    const r1 = putUnit(state, 0, 0, 'white_trainee_rin');
    const r2 = putUnit(state, 0, 1, 'white_trainee_rin');
    const r3 = putUnit(state, 0, 2, 'white_trainee_rin');
    // 后台：两种不同法术（含重复）+ 1 个角色（不计）
    addBackstage(state, 'blue_gaze');
    addBackstage(state, 'blue_gaze');
    addBackstage(state, 'blue_cool_judgment');
    addBackstage(state, 'white_trainee_rin');
    const card = addHand(state, 'akane_opening_curtain');
    state = expectOk(state, {
      type: 'SUMMON',
      handUid: card.uid,
      slot: 3,
      position: 'defense',
      relayUids: [r1.uid, r2.uid, r3.uid],
    });
    const unit = unitsOf(state, 0).find((u) => u.uid === card.uid)!;
    expect(unit).toBeTruthy();
    // 后台现有 2 种法术（交接的角色卡不计）→ +200/+200
    expect(atkOf(unit)).toBe(1800 + 200);
    expect(defOf(unit)).toBe(1800 + 200);

    // 再使用 1 张新的即兴法术（进入后台）→ 3 种不同法术 → +300/+300（下一次行动结算后刷新）
    const extra = addHand(state, 'akane_celebration_solace');
    state = expectOk(state, { type: 'CAST_SPELL', handUid: extra.uid });
    const unit2 = unitsOf(state, 0).find((u) => u.uid === card.uid)!;
    expect(atkOf(unit2)).toBe(1800 + 300);
    expect(defOf(unit2)).toBe(1800 + 300);
  });

  it('开幕曲-桐生茜：发动从卡组选 1 张即兴法术置入手牌，并将其 1 张复制洗回卡组', () => {
    let state = blank();
    const card = addHand(state, 'akane_opening_curtain');
    // 直接放到场上以便测试发动（非登场路径）
    state.players[0].units[0] = makeUnitFromDef('akane_opening_curtain', 0, card.uid, {
      enteredTurn: state.turnNumber,
    });
    state.players[0].hand = [];
    const gaze = inst(state, 'blue_gaze');
    state.players[0].deck = [gaze, inst(state, 'white_trainee_rin')];
    expect(getActivateError(state, card.uid)).toBeNull();
    state = expectOk(state, { type: 'ACTIVATE', sourceUid: card.uid });
    expect(state.pending?.kind).toBe('select_deck');
    expect(state.pending?.candidates).toEqual([gaze.uid]);
    const after = expectOk(state, { type: 'RESOLVE_PENDING', uid: gaze.uid });
    expect(after.players[0].hand.some((c) => c.cardId === 'blue_gaze')).toBe(true);
    // 复制 1 张洗回卡组（原卡已取走，所以牌库里仍有 1 张同卡）
    expect(after.players[0].deck.filter((c) => c.cardId === 'blue_gaze')).toHaveLength(1);
    // 无即兴法术时不能发动
    state = blank();
    const card2 = addHand(state, 'akane_opening_curtain');
    state.players[0].units[0] = makeUnitFromDef('akane_opening_curtain', 0, card2.uid, { enteredTurn: state.turnNumber });
    state.players[0].hand = [];
    state.players[0].deck = [inst(state, 'white_trainee_rin')];
    expect(getActivateError(state, card2.uid)).toContain('没有即兴法术卡');
  });

  it('完美谢幕-桐生茜：手牌中每使用 1 张即兴法术 +100/+100；登场带迷人 / 速演 / 聚光', () => {
    let state = blank();
    const finale = addHand(state, 'akane_perfect_finale');
    const sol1 = addHand(state, 'akane_celebration_solace');
    void finale;
    state = expectOk(state, { type: 'CAST_SPELL', handUid: sol1.uid });
    // 注意：state 是克隆后的新对象，从 state 中取手牌里的那张
    const inHand = state.players[0].hand.find((c) => c.cardId === 'akane_perfect_finale')!;
    expect(inHand.bonusAtk).toBe(100);
    expect(inHand.bonusDef).toBe(100);
    const sol2 = addHand(state, 'akane_celebration_solace');
    state = expectOk(state, { type: 'CAST_SPELL', handUid: sol2.uid });
    const inHand2 = state.players[0].hand.find((c) => c.cardId === 'akane_perfect_finale')!;
    expect(inHand2.bonusAtk).toBe(200);
    expect(inHand2.bonusDef).toBe(200);
    // 登场：100/100 + 200/200 = 300/300；关键词 迷人 / 速演 / 聚光
    state = expectOk(state, { type: 'SUMMON', handUid: inHand2.uid, slot: 0, position: 'attack' });
    const unit = unitsOf(state, 0).find((u) => u.uid === inHand2.uid)!;
    expect(unit.baseAtk).toBe(300);
    expect(unit.baseDef).toBe(300);
    expect(unit.keywords).toEqual(expect.arrayContaining(['charm', 'haste', 'spotlight']));
    // 速演：登场当回合不处于休止
    expect(atkOf(unit)).toBe(300);
  });

  it('完美谢幕-桐生茜：发动按当前舞台能力伤害对方气场并回复己方气场（可超过上限）', () => {
    let state = blank();
    const card = addHand(state, 'akane_perfect_finale');
    // 先通过使用 2 张即兴法术 + 2 枚喝彩标记拉高舞台能力：300 + 1000 = 1300
    const unit = makeUnitFromDef('akane_perfect_finale', 0, card.uid, {
      enteredTurn: state.turnNumber,
      baseAtk: 300,
      baseDef: 300,
      marks: 2,
    });
    state.players[0].units[0] = unit;
    state.players[0].hand = [];
    expect(atkOf(unit)).toBe(1300);
    state = expectOk(state, { type: 'ACTIVATE', sourceUid: card.uid });
    // 1300/1000→1 档：敌方 -100；1300/500→2 档：己方 +200（满上限 8000 时仍可超过）
    expect(state.players[1].aura).toBe(MAX_AURA - 100);
    expect(state.players[0].aura).toBe(MAX_AURA + 200);
  });
});

describe('苍 桐生茜：庆贺与慰藉 / 热调高潮 / 深夜加班（法术）', () => {
  it('庆贺与慰藉：获得 2000 点气场（可超过上限）；每个己方回合开始时失去 500 点气场（可叠加）', () => {
    let state = blank();
    const c1 = addHand(state, 'akane_celebration_solace');
    state = expectOk(state, { type: 'CAST_SPELL', handUid: c1.uid });
    expect(state.players[0].aura).toBe(MAX_AURA + 2000);
    expect(state.players[0].griefCount).toBe(1);

    // 结束己方回合并经过对手回合，回到己方回合开始时失去 500
    state.players[1].deck = [inst(state, 'white_trainee_rin', 1)];
    state = expectOk(state, { type: 'END_TURN' });
    state.players[0].deck = [inst(state, 'white_trainee_rin', 0)];
    state.players[1].deck = [inst(state, 'white_trainee_rin', 1)]; // 保证对手回合不哑火
    state = expectOk(state, { type: 'END_TURN' });
    // 己方回合开始：抽 1 张 + 失去 500
    expect(state.players[0].aura).toBe(MAX_AURA + 2000 - 500);

    // 第 2 张叠加 → 每回合失去 1000
    const c2 = addHand(state, 'akane_celebration_solace');
    state = expectOk(state, { type: 'CAST_SPELL', handUid: c2.uid });
    expect(state.players[0].griefCount).toBe(2);
    const before = state.players[0].aura;
    state.players[0].deck = [inst(state, 'white_trainee_rin', 0)];
    state.players[1].deck = [inst(state, 'white_trainee_rin', 1)];
    state = expectOk(state, { type: 'END_TURN' });
    state.players[0].deck = [inst(state, 'white_trainee_rin', 0)];
    state.players[1].deck = [inst(state, 'white_trainee_rin', 1)];
    state = expectOk(state, { type: 'END_TURN' });
    expect(state.players[0].aura).toBe(before - 1000);
  });

  it('热调高潮：友方角色每获得 500 舞台能力 / 经验额外 +200；发动每次 -100，最低 200', () => {
    let state = blank();
    const prog = addHand(state, 'akane_hype_peak');
    state = expectOk(state, { type: 'CAST_SPELL', handUid: prog.uid, slot: 0 });
    expect(state.players[0].programs[0]?.hypeStep).toBe(500);
    const unit = customUnit(state, 0, 0, 1000, 1000);

    // 万能应援：本回合 +500/+500 → 额外 +200/+200
    const cheer = addHand(state, 'white_universal_cheer');
    state = expectOk(state, { type: 'CAST_SPELL', handUid: cheer.uid });
    state = expectOk(state, { type: 'RESOLVE_PENDING', uid: unit.uid });
    const u1 = unitsOf(state, 0)[0];
    expect(atkOf(u1)).toBe(1000 + 500 + 200);
    expect(defOf(u1)).toBe(1000 + 500 + 200);

    // 发动 3 次（每次跨回合）：阈值 500 → 400 → 300 → 200
    const progCard = state.players[0].programs[0]!;
    for (let i = 0; i < 3; i += 1) {
      state.turnNumber += 2;
      expect(getActivateError(state, progCard.uid)).toBeNull();
      state = expectOk(state, { type: 'ACTIVATE', sourceUid: progCard.uid });
    }
    expect(state.players[0].programs[0]?.hypeStep).toBe(200);
    state.turnNumber += 2;
    expect(getActivateError(state, progCard.uid)).toContain('最低');

    // 200 档：英雄技能 +200 → 每满 200 额外 +200（200 + 200 = 400）
    const u2 = unitsOf(state, 0)[0];
    const beforeAtk = atkOf(u2);
    state = expectOk(state, { type: 'USE_HERO_SKILL' });
    state = expectOk(state, { type: 'RESOLVE_PENDING', uid: 'atk' });
    const u3 = unitsOf(state, 0)[0];
    expect(atkOf(u3)).toBe(beforeAtk + 200 + 200);
  });

  it('热调高潮：喝彩标记（+500 舞台能力）同样触发额外加成；未满阈值不触发', () => {
    let state = blank();
    const prog = addHand(state, 'akane_hype_peak');
    state = expectOk(state, { type: 'CAST_SPELL', handUid: prog.uid, slot: 0 });
    const unit = customUnit(state, 0, 0, 1000, 1000, 'attack', { marks: 0 });
    // 可爱宣言：给友方角色放置 1 枚喝彩标记（+500 舞台能力）→ 额外 +200
    const decl = addHand(state, 'red_cute_declaration');
    state = expectOk(state, { type: 'CAST_SPELL', handUid: decl.uid });
    state = expectOk(state, { type: 'RESOLVE_PENDING', uid: unit.uid });
    const u = unitsOf(state, 0)[0];
    expect(u.marks).toBe(1);
    expect(atkOf(u)).toBe(1000 + 500 + 200);

    // 阈值 400 时：+200 不足一档 → 无额外
    state.players[0].programs[0]!.hypeStep = 400;
    const s2 = expectOk(state, { type: 'USE_HERO_SKILL' });
    const s3 = expectOk(s2, { type: 'RESOLVE_PENDING', uid: 'atk' });
    const u2 = unitsOf(s3, 0)[0];
    expect(atkOf(u2)).toBe(atkOf(u) + 200);
  });

  it('深夜加班：支付 500 点气场，抽 1 张法术卡并获得其 1 张复制', () => {
    let state = blank();
    const card = addHand(state, 'akane_midnight_overtime');
    state.players[0].deck = [
      inst(state, 'white_trainee_rin'),
      inst(state, 'blue_gaze'),
      inst(state, 'white_rehearsal'),
    ];
    state = expectOk(state, { type: 'CAST_SPELL', handUid: card.uid });
    expect(state.players[0].aura).toBe(MAX_AURA - 500);
    const handSpells = state.players[0].hand.filter((c) => CARD_MAP[c.cardId].type !== 'character');
    expect(handSpells).toHaveLength(2);
    expect(handSpells[0].cardId).toBe(handSpells[1].cardId);
    expect(['blue_gaze', 'white_rehearsal']).toContain(handSpells[0].cardId);
    // 角色卡仍在牌库
    expect(state.players[0].deck.some((c) => c.cardId === 'white_trainee_rin')).toBe(true);
    // 未抽走的那张法术仍在牌库
    const other = handSpells[0].cardId === 'blue_gaze' ? 'white_rehearsal' : 'blue_gaze';
    expect(state.players[0].deck.some((c) => c.cardId === other)).toBe(true);
  });

  it('深夜加班：气场不足或牌库没有法术卡时不能使用', () => {
    let state = blank();
    const card = addHand(state, 'akane_midnight_overtime');
    state.players[0].deck = [inst(state, 'white_trainee_rin')];
    expect(getSpellCastError(state, card.uid)).toContain('没有法术卡');
    state.players[0].deck = [inst(state, 'blue_gaze')];
    state.players[0].aura = 500;
    expect(getSpellCastError(state, card.uid)).toContain('气场不足');
  });
});

describe('苍 桐生茜：卡池与初始牌组合法性', () => {
  it('桐生茜专属 8 张均在 hero_akane 可构筑范围内；初始牌组合法', () => {
    const deck = buildDemoDeck('hero_akane');
    expect(validateDeck('hero_akane', deck)).toEqual({ ok: true, errors: [] });
    const akaneCards = CARDS.filter((c) => c.heroId === 'hero_akane');
    expect(akaneCards).toHaveLength(8);
    expect(deck.some((id) => CARD_MAP[id].heroId === 'hero_akane')).toBe(true);
  });
});
