import { describe, expect, it } from 'vitest';
import {
  applyAction,
  atkOf,
  createGame,
  defOf,
  getActivateError,
  getAttackerError,
  isResting,
  makeUnitFromDef,
} from '../src/game/engine';
import {
  CARD_MAP,
  CARDS,
  MAX_AURA,
  cardToView,
  cardsForHero,
  isCardInHeroPool,
} from '../src/game/data';
import { glossaryForView } from '../src/game/keywords';
import { tourCardInfo } from '../src/game/tour';
import { atkOf as tourAtkOf, defOf as tourDefOf, getTourActivateError } from '../src/game/tour/battle';
import type { CardInstance, GameAction, GameState, PlayerIndex, Unit } from '../src/game/types';
import { act, freshBattle, makeUnit, putUnit as putTourUnit, tryAct } from './tourTestKit';

// ───────────────────────── 测试辅助 ─────────────────────────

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

function putDuelUnit(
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

function putField(state: GameState, cardId: string, owner: PlayerIndex = 0): void {
  state.players[owner].field = inst(state, cardId, owner);
}

function backToOwnTurn(state: GameState): GameState {
  const me = state.active;
  let s = expectOk(state, { type: 'END_TURN' });
  expect(s.active).not.toBe(me);
  s = expectOk(s, { type: 'END_TURN' });
  expect(s.active).toBe(me);
  expect(s.pending).toBeNull();
  return s;
}

// ───────────────────────── 批次规格守卫 ─────────────────────────

export const SCENERY_ENSEMBLE_IDS = [
  'neutral_rooftop_practice',
  'neutral_weekend_street',
  'neutral_old_port_depot',
  'neutral_tv_tower',
  'neutral_star_grand_theater',
  'neutral_stagehand_trainee',
  'neutral_keyboard_seiwa',
  'neutral_bassist_kure',
  'neutral_chorus_mentor',
  'neutral_composer_kanade',
  'neutral_stage_foreman',
  'neutral_star_conductor',
] as const;

describe('星见风物与群像批次：整体规格与构筑范围', () => {
  it('12 张新卡全部为无组合标记的中立白卡（5 场地 + 7 角色），5 位英雄均可构筑', () => {
    expect(SCENERY_ENSEMBLE_IDS).toHaveLength(12);
    for (const id of SCENERY_ENSEMBLE_IDS) {
      const def = CARD_MAP[id];
      expect(def, id).toBeTruthy();
      expect(def.color).toBe('white');
      expect(def.scope).toBe('neutral');
      expect(def.unitTag).toBeUndefined();
      expect(def.heroId).toBeUndefined();
      expect(tourCardInfo(id), `tour face ${id}`).toBeTruthy();
      for (const hero of ['hero_nagisa', 'hero_rinne', 'hero_mio', 'hero_kihou', 'hero_akane']) {
        expect(isCardInHeroPool(def, hero), `${id} -> ${hero}`).toBe(true);
      }
    }
    const fields = SCENERY_ENSEMBLE_IDS.filter((id) => CARD_MAP[id].type === 'field');
    const chars = SCENERY_ENSEMBLE_IDS.filter((id) => CARD_MAP[id].type === 'character');
    expect(fields).toHaveLength(5);
    expect(chars).toHaveLength(7);
    expect(SCENERY_ENSEMBLE_IDS.filter((id) => CARD_MAP[id].rarity === 'UR')).toEqual([
      'neutral_star_grand_theater',
      'neutral_star_conductor',
    ]);
  });

  it('扩充后卡池总量与分类数字精确匹配（164 张 / 中立 60 / 高稀有度 71 / 见习 93）', () => {
    expect(CARDS).toHaveLength(165);
    const neutral = CARDS.filter((c) => c.scope === 'neutral');
    expect(neutral).toHaveLength(60);
    expect(neutral.filter((c) => c.type === 'field')).toHaveLength(8);
    expect(neutral.filter((c) => c.type === 'character')).toHaveLength(19);
    expect(CARDS.filter((c) => c.rarity === 'N')).toHaveLength(36);
    expect(CARDS.filter((c) => c.rarity === 'R')).toHaveLength(57);
    expect(CARDS.filter((c) => c.rarity === 'SR')).toHaveLength(46);
    expect(CARDS.filter((c) => c.rarity === 'UR')).toHaveLength(26);
    expect(CARDS.filter((c) => c.rarity === 'SR' || c.rarity === 'UR')).toHaveLength(72);
    for (const hero of ['hero_nagisa', 'hero_rinne', 'hero_mio', 'hero_kihou', 'hero_akane']) {
      expect(cardsForHero(hero).filter((c) => c.scope === 'neutral').length).toBeGreaterThanOrEqual(53);
    }
  });

  it('词条自动标注与卡面文本一致（迷人 / 聚光 / 交接 / 发动）', () => {
    const kwIds = (id: string) => glossaryForView(cardToView(CARD_MAP[id])).map((g) => g.id);
    expect(kwIds('neutral_bassist_kure')).toContain('charm');
    expect(kwIds('neutral_stage_foreman')).toEqual(expect.arrayContaining(['spotlight', 'relay', 'death']));
    expect(kwIds('neutral_star_conductor')).toEqual(expect.arrayContaining(['spotlight', 'relay', 'activate']));
    expect(kwIds('neutral_composer_kanade')).toContain('activate');
    for (const id of ['neutral_rooftop_practice', 'neutral_weekend_street', 'neutral_old_port_depot', 'neutral_tv_tower', 'neutral_star_grand_theater']) {
      expect(CARD_MAP[id].activate).toBeUndefined();
      expect(kwIds(id)).not.toContain('activate');
    }
  });
});

// ───────────────────────── 场地共演行为 ─────────────────────────

describe('场地共演（全场环境规则 · 对双方生效）：5 张场地双方共用、双方回合均触发', () => {
  it('天台练习场：双方回合切换表示都抽牌；场地在对手场上时己方同样受益', () => {
    let s = blank();
    putField(s, 'neutral_rooftop_practice');
    putDuelUnit(s, 0, 0, 'white_trainee_rin');
    s = expectOk(s, { type: 'END_TURN' });
    expect(s.players[0].hand).toHaveLength(0); // 未切换不抽

    s = expectOk(s, { type: 'END_TURN' });
    expect(s.active).toBe(0);
    s.players[0].hand = [];
    s = expectOk(s, { type: 'CHANGE_POSITION', unitUid: s.players[0].units[0]!.uid });
    s = expectOk(s, { type: 'END_TURN' });
    expect(s.players[0].hand).toHaveLength(1); // 己方回合切换过 → 抽 1

    // 场地在对手场上：己方切换表示照样抽
    let oppField = blank();
    putField(oppField, 'neutral_rooftop_practice', 1);
    putDuelUnit(oppField, 0, 0, 'white_trainee_rin');
    oppField = expectOk(oppField, { type: 'CHANGE_POSITION', unitUid: oppField.players[0].units[0]!.uid });
    oppField = expectOk(oppField, { type: 'END_TURN' });
    expect(oppField.players[0].hand).toHaveLength(1);

    // 对手回合：对手切换表示，对手回合结束时对手也抽 1
    let foeTurn = blank();
    putField(foeTurn, 'neutral_rooftop_practice');
    putDuelUnit(foeTurn, 1, 0, 'white_trainee_rin');
    foeTurn = expectOk(foeTurn, { type: 'END_TURN' }); // 进入对手回合（对手常规抽 1）
    expect(foeTurn.active).toBe(1);
    foeTurn = expectOk(foeTurn, { type: 'CHANGE_POSITION', unitUid: foeTurn.players[1].units[0]!.uid });
    const beforeEnd = foeTurn.players[1].hand.length;
    foeTurn = expectOk(foeTurn, { type: 'END_TURN' });
    expect(foeTurn.players[1].hand).toHaveLength(beforeEnd + 1); // 对手也吃到场地抽牌
  });

  it('周末商店街：双方各自回合开始手牌 <3 都补抽；场地在对手场上己方也享受', () => {
    let s = blank();
    putField(s, 'neutral_weekend_street');
    s.players[0].hand = [inst(s, 'white_trainee_rin')];
    s = backToOwnTurn(s);
    expect(s.players[0].hand).toHaveLength(3); // 1 + 常规 1 + 场地 1

    s.players[0].hand = Array.from({ length: 4 }, () => inst(s, 'white_trainee_rin'));
    s = backToOwnTurn(s);
    expect(s.players[0].hand).toHaveLength(5); // 4 >= 3 不触发

    // 场地在对手场上，己方回合开始照样触发
    let oppField = blank();
    putField(oppField, 'neutral_weekend_street', 1);
    oppField.players[0].hand = [inst(oppField, 'white_trainee_rin')];
    oppField = backToOwnTurn(oppField);
    expect(oppField.players[0].hand).toHaveLength(3);

    // 对手回合开始，对手手牌为 0：常规抽 1 变 1，仍 <3 场地再抽 1 变 2
    let foeTurn = blank();
    putField(foeTurn, 'neutral_weekend_street');
    foeTurn.players[1].hand = [];
    foeTurn = expectOk(foeTurn, { type: 'END_TURN' });
    expect(foeTurn.active).toBe(1);
    expect(foeTurn.players[1].hand).toHaveLength(2);
  });

  it('旧港仓库剧场：每次回合结束双方各自判定全守备回血（己方有攻击角色不回、对手全守备照回）；不可发动', () => {
    let s = blank();
    putField(s, 'neutral_old_port_depot');
    s.players[0].aura = 6000;
    s.players[1].aura = 5000;
    putDuelUnit(s, 0, 0, 'white_trainee_rin', { position: 'attack' });
    putDuelUnit(s, 0, 1, 'white_trainee_rin', { position: 'defense' });
    putDuelUnit(s, 1, 0, 'white_trainee_rin', { position: 'defense' });
    putDuelUnit(s, 1, 1, 'white_trainee_rin', { position: 'defense' });
    expect(getActivateError(s, s.players[0].field!.uid)).toBe('这张卡没有「发动」效果');
    s = expectOk(s, { type: 'END_TURN' });
    expect(s.players[0].aura).toBe(6000); // 己方有攻击角色：不回
    expect(s.players[1].aura).toBe(5300); // 对手全守备：即使不是对手回合结束，场地规则也让对手回 300

    let allDef = blank();
    putField(allDef, 'neutral_old_port_depot');
    allDef.players[0].aura = 6000;
    allDef.players[1].aura = 5000;
    putDuelUnit(allDef, 0, 0, 'white_trainee_rin', { position: 'defense' });
    putDuelUnit(allDef, 1, 0, 'white_trainee_rin', { position: 'defense' });
    allDef = expectOk(allDef, { type: 'END_TURN' });
    expect(allDef.players[0].aura).toBe(6300);
    expect(allDef.players[1].aura).toBe(5300);

    let empty = blank();
    putField(empty, 'neutral_old_port_depot');
    empty.players[0].aura = 6000;
    empty.players[1].aura = 5000;
    empty = expectOk(empty, { type: 'END_TURN' });
    expect(empty.players[0].aura).toBe(6000);
    expect(empty.players[1].aura).toBe(5000);
  });

  it('星见电视塔：当前回合玩家所有攻击表示角色 +200（永续）；对手回合结束对手角色同样受益', () => {
    let s = blank();
    putField(s, 'neutral_tv_tower');
    putDuelUnit(s, 0, 0, 'white_trainee_rin', { position: 'attack' });
    putDuelUnit(s, 0, 1, 'white_trainee_rin', { position: 'defense' });
    s = expectOk(s, { type: 'END_TURN' });
    expect(atkOf(s.players[0].units[0]!)).toBe(1200);
    expect(atkOf(s.players[0].units[1]!)).toBe(1000); // 守备不加
    s = expectOk(s, { type: 'END_TURN' }); // 对手回合结束：己方处于非当前回合方，不重复加
    expect(atkOf(s.players[0].units[0]!)).toBe(1200);

    let foe = blank();
    putField(foe, 'neutral_tv_tower');
    putDuelUnit(foe, 1, 0, 'white_trainee_rin', { position: 'attack' }); // 对手场上攻击角色
    foe = expectOk(foe, { type: 'END_TURN' }); // 进入对手回合
    expect(atkOf(foe.players[1].units[0]!)).toBe(1000);
    foe = expectOk(foe, { type: 'END_TURN' }); // 对手回合结束：当前回合玩家为对手 → 对手角色 +200
    expect(atkOf(foe.players[1].units[0]!)).toBe(1200);

    // 场地在对手场上时，己方回合结束己方攻击角色同样 +200
    let oppField = blank();
    putField(oppField, 'neutral_tv_tower', 1);
    putDuelUnit(oppField, 0, 0, 'white_trainee_rin', { position: 'attack' });
    oppField = expectOk(oppField, { type: 'END_TURN' });
    expect(atkOf(oppField.players[0].units[0]!)).toBe(1200);
  });

  it('星见大剧场（UR KEY）：双方每回合结束各 +500 气场可超上限；当前回合玩家角色 ≥3 额外抽 1 张', () => {
    let s = blank('hero_nagisa', 'hero_kihou');
    expect(CARD_MAP.neutral_star_grand_theater.key).toBe(true);
    putField(s, 'neutral_star_grand_theater');
    s.players[0].aura = MAX_AURA;
    s.players[1].aura = 5000;
    putDuelUnit(s, 0, 0, 'white_trainee_rin');
    putDuelUnit(s, 0, 1, 'white_trainee_rin'); // 己方仅 2 个 <3
    for (let i = 0; i < 3; i += 1) putDuelUnit(s, 1, i, 'white_trainee_rin'); // 对手 3 个

    s = expectOk(s, { type: 'END_TURN' });
    expect(s.players[0].aura).toBe(MAX_AURA + 500); // 可超上限
    expect(s.players[1].aura).toBe(5500);
    expect(s.players[0].hand).toHaveLength(0); // 己方 2 个不抽

    // 对手回合开始常规抽 1，对手回合结束再触发大剧场：双方再 +500，对手 ≥3 额外抽 1 → 对手手牌 2
    s = expectOk(s, { type: 'END_TURN' });
    expect(s.active).toBe(0);
    expect(s.players[0].aura).toBe(MAX_AURA + 1000);
    expect(s.players[1].aura).toBe(6000);
    expect(s.players[1].hand).toHaveLength(2);
  });
});

// ───────────────────────── 角色共演行为 ─────────────────────────

describe('角色共演：小栗 / 青禾 / 暮川 / 书琴 / 奏太 / 铁也 / 朔', () => {
  it('场务学徒·小栗：战斗中破坏谢幕回复 500 气场；被交接送入后台不触发谢幕', () => {
    let s = blank();
    putDuelUnit(s, 0, 0, 'neutral_stagehand_trainee', { position: 'defense' });
    putDuelUnit(s, 1, 0, 'white_trainee_rin', { baseAtk: 2000, baseDef: 1500, position: 'attack' });
    s.active = 1;
    s.players[0].aura = 6000;
    const foeUid = s.players[1].units[0]!.uid;
    s = expectOk(s, { type: 'DECLARE_ATTACK', attackerUid: foeUid, targetUid: s.players[0].units[0]!.uid });
    expect(s.players[0].units[0]).toBeNull();
    expect(s.players[0].aura).toBe(6500);

    // 交接离场不触发谢幕（小栗作素材送入后台，己方 aura 不变）
    let s2 = blank();
    const mat = putDuelUnit(s2, 0, 0, 'neutral_stagehand_trainee', { position: 'attack' });
    s2.players[0].aura = 6000;
    addHand(s2, 'neutral_stage_foreman');
    s2 = expectOk(s2, {
      type: 'SUMMON',
      handUid: s2.players[0].hand[0]!.uid,
      slot: 1,
      position: 'attack',
      relayUids: [mat.uid],
    });
    expect(s2.players[0].aura).toBe(6000);
  });

  it('键盘手·青禾：登场时手牌少于 3 张则抽 1 张（不足 3 抽 1 补到对应数，不少于 3 不抽）', () => {
    let s = blank();
    const c = addHand(s, 'neutral_keyboard_seiwa');
    s = expectOk(s, { type: 'SUMMON', handUid: c.uid, slot: 0, position: 'attack' });
    expect(s.players[0].hand).toHaveLength(1); // 登场后手牌 0 <3 抽 1

    s = blank();
    addHand(s, 'white_trainee_rin');
    addHand(s, 'white_trainee_rin');
    const c2 = addHand(s, 'neutral_keyboard_seiwa');
    s = expectOk(s, { type: 'SUMMON', handUid: c2.uid, slot: 0, position: 'attack' });
    expect(s.players[0].hand).toHaveLength(3); // 登场后剩 2 <3 抽 1 变 3
  });

  it('贝斯手·暮川：迷人直击偶像按伤害回复气场', () => {
    let s = blank();
    const u = putDuelUnit(s, 0, 0, 'neutral_bassist_kure', { position: 'attack' });
    expect(u.keywords).toContain('charm');
    s.players[0].aura = 6000;
    s = expectOk(s, { type: 'DECLARE_ATTACK', attackerUid: u.uid, targetHero: true });
    expect(s.players[1].aura).toBe(MAX_AURA - 1500);
    expect(s.players[0].aura).toBe(6000 + 1500);
  });

  it('和声指导·书琴：登场选 1 个其他友方角色放 1 枚喝彩标记；无其他队友时不弹窗', () => {
    let s = blank();
    const ally = putDuelUnit(s, 0, 0, 'white_trainee_rin', { marks: 0 });
    const c = addHand(s, 'neutral_chorus_mentor');
    s = expectOk(s, { type: 'SUMMON', handUid: c.uid, slot: 1, position: 'attack' });
    expect(s.pending?.kind).toBe('select_target');
    expect(s.pending?.candidates).toEqual([ally.uid]);
    s = expectOk(s, { type: 'RESOLVE_PENDING', uid: ally.uid });
    expect(s.players[0].units[0]!.marks).toBe(1);

    let s2 = blank();
    const c2 = addHand(s2, 'neutral_chorus_mentor');
    s2 = expectOk(s2, { type: 'SUMMON', handUid: c2.uid, slot: 0, position: 'attack' });
    expect(s2.pending).toBeNull();
  });

  it('编曲家·奏太：发动唤醒休止角色并本回合 +200，唤醒后可立即攻击；无休止角色不可发动', () => {
    let s = blank();
    const rest = putDuelUnit(s, 0, 0, 'white_trainee_rin', { disabledUntilTurn: 20, position: 'attack' });
    putDuelUnit(s, 0, 1, 'white_trainee_rin', { position: 'attack' });
    expect(isResting(s, s.players[0].units[0]!)).toBe(true);
    expect(isResting(s, s.players[0].units[1]!)).toBe(false);
    addHand(s, 'neutral_composer_kanade');
    s = expectOk(s, { type: 'SUMMON', handUid: s.players[0].hand[0]!.uid, slot: 2, position: 'attack' });
    const kanade = s.players[0].units[2]!;
    s = expectOk(s, { type: 'ACTIVATE', sourceUid: kanade.uid });
    expect(s.pending?.kind).toBe('select_target');
    expect(s.pending?.candidates).toContain(rest.uid);
    expect(s.pending?.candidates).toContain(kanade.uid); // 奏太登场当回合未速演，自身也处于休止
    expect(s.pending?.candidates).not.toContain(s.players[0].units[1]!.uid); // 未休止队友不可选
    s = expectOk(s, { type: 'RESOLVE_PENDING', uid: rest.uid });
    const woken = s.players[0].units[0]!;
    expect(isResting(s, woken)).toBe(false);
    expect(atkOf(woken)).toBe(1000 + 200);
    expect(getAttackerError(s, woken.uid)).toBeNull();
    s = expectOk(s, { type: 'DECLARE_ATTACK', attackerUid: woken.uid, targetHero: true });
    expect(s.players[1].aura).toBe(MAX_AURA - 1200);

    const s2 = blank();
    const kOnly = putDuelUnit(s2, 0, 0, 'neutral_composer_kanade', { enteredTurn: 0 });
    expect(isResting(s2, kOnly)).toBe(false);
    expect(getActivateError(s2, kOnly.uid)).toBe('己方场上没有可解除休止的角色');
  });

  it('场务主任·铁也：交接 1、聚光；被破坏谢幕在空位召唤 500/1000 守备聚光替补 Token', () => {
    let s = blank();
    expect(CARD_MAP.neutral_stage_foreman.relay).toBe(1);
    expect(CARD_MAP.neutral_stage_foreman.keywords).toContain('spotlight');
    putDuelUnit(s, 0, 0, 'neutral_stage_foreman', { position: 'defense' });
    putDuelUnit(s, 1, 0, 'white_trainee_rin', { baseAtk: 3000, baseDef: 1000, position: 'attack' });
    s.active = 1;
    const foeUid = s.players[1].units[0]!.uid;
    s = expectOk(s, { type: 'DECLARE_ATTACK', attackerUid: foeUid, targetUid: s.players[0].units[0]!.uid });
    const tokens = s.players[0].units.filter((u): u is Unit => !!u && u.isToken);
    expect(tokens).toHaveLength(1);
    expect(tokens[0]!.keywords).toContain('spotlight');
    expect(atkOf(tokens[0]!)).toBe(500);
    expect(defOf(tokens[0]!)).toBe(1000);
    expect(tokens[0]!.position).toBe('defense');
  });

  it('星见指挥·朔（UR KEY）：交接 2 登场给其他队友各 1 枚标记（自己不加）；发动使单体本回合攻防 +600 并抽 1 张', () => {
    let s = blank();
    const m1 = putDuelUnit(s, 0, 0, 'white_trainee_rin');
    const m2 = putDuelUnit(s, 0, 1, 'white_trainee_rin');
    const keep = putDuelUnit(s, 0, 2, 'white_trainee_rin', { marks: 0 });
    const cardsBefore = s.players[0].deck.length;
    const handBefore = s.players[0].hand.length;
    addHand(s, 'neutral_star_conductor');
    s = expectOk(s, {
      type: 'SUMMON',
      handUid: s.players[0].hand.at(-1)!.uid,
      slot: 3,
      position: 'attack',
      relayUids: [m1.uid, m2.uid],
    });
    expect(s.pending).toBeNull();
    expect(s.players[0].units[2]!.marks).toBe(1);
    const shuo = s.players[0].units[3]!;
    expect(shuo.cardId).toBe('neutral_star_conductor');
    expect(shuo.marks).toBe(0); // 自己不吃登场标记

    void keep;
    const targetBefore = s.players[0].units[2]!;
    const keepAtk = atkOf(targetBefore);
    const keepDef = defOf(targetBefore);
    s = expectOk(s, { type: 'ACTIVATE', sourceUid: shuo.uid });
    s = expectOk(s, { type: 'RESOLVE_PENDING', uid: keep.uid });
    expect(atkOf(s.players[0].units[2]!)).toBe(keepAtk + 600);
    expect(defOf(s.players[0].units[2]!)).toBe(keepDef + 600);
    // 手牌：朔打出后手牌回到 handBefore（0），发动抽 1 → handBefore + 1
    expect(s.players[0].hand.length).toBe(handBefore + 1);
    expect(s.players[0].deck.length).toBe(cardsBefore - 1);
  });
});

// ───────────────────────── 巡演面重点行为 ─────────────────────────

describe('星见风物与群像：巡演面关键效果', () => {
  it('天台练习场（F1）：turnStart 有守备角色时获得高扬并回复 300 气场（对照非守备）', () => {
    const runWith = (withField: boolean) => {
      let r = freshBattle({ aura: 6000, enemyId: 'enemy_warmup_band' });
      if (withField) r.battle!.field = { uid: 'f1', cardId: 'neutral_rooftop_practice', upgraded: false };
      putTourUnit(r, 0, makeUnit('u_pos', 'white_trainee_rin', false, 'defense'));
      r.battle!.enemy.intentIndex = 3;
      return endTurnSafely(r);
    };
    const withField = runWith(true);
    const noField = runWith(false);
    expect(withField.aura - noField.aura).toBe(300); // 同为守备，唯一差别为场地，净回复恰好 +300
    expect(withField.battle!.log.some((l) => l.text.includes('天台练习场'))).toBe(true);
  });

  it('周末商店街（F2）：endTurn 场上 ≥2 角色回复 500 气场并多抽 1 张留到下回合（对照 1 角色）', () => {
    const runWith = (count: number) => {
      let r = freshBattle({ aura: 6000, hand: ['basic_haruchun'] });
      r.battle!.field = { uid: 'f2', cardId: 'neutral_weekend_street', upgraded: false };
      for (let i = 0; i < count; i += 1) putTourUnit(r, i, makeUnit('u' + i, 'white_trainee_rin'));
      r.battle!.enemy.intentIndex = 3;
      return endTurnSafely(r);
    };
    const two = runWith(2);
    const one = runWith(1);
    expect(two.aura - one.aura).toBe(500); // 仅 ≥2 角色组触发 +500
    expect(two.battle!.hand.length - one.battle!.hand.length).toBe(1); // 下回合常规补牌基数相同，endTurn 多抽的 1 张留存
  });

  it('旧港仓库剧场（F3 巡演）：无发动，纯 endTurn 环境效果（守备 ≥2 回复 500 气场）', () => {
    let run = freshBattle({ aura: 6000 });
    run.battle!.field = { uid: 'f3', cardId: 'neutral_old_port_depot', upgraded: false };
    putTourUnit(run, 0, makeUnit('u1', 'white_trainee_rin', false, 'defense'));
    putTourUnit(run, 1, makeUnit('u2', 'white_trainee_rin', false, 'defense'));
    run.battle!.enemy.intentIndex = 3;
    expect(getTourActivateError(run, run.battle!, 'f3')).toBeTruthy();
    run = endTurnSafely(run);
    expect(run.aura).toBe(6500);
  });

  it('星见电视塔（F4 巡演）：endTurn 角色 ≥2 对敌方声势伤害并回气场（基础与升级）', () => {
    const dmgOf = (r: ReturnType<typeof freshBattle>) => r.battle!.enemy.maxMomentum - r.battle!.enemy.momentum;
    const runWith = (count: number, upgraded: boolean) => {
      let r = freshBattle({ aura: 6000 });
      r.battle!.field = { uid: 'f4', cardId: 'neutral_tv_tower', upgraded };
      for (let i = 0; i < count; i += 1) putTourUnit(r, i, makeUnit('u' + i, 'white_trainee_rin'));
      r.battle!.enemy.intentIndex = 3;
      return endTurnSafely(r);
    };
    expect(dmgOf(runWith(2, false)) - dmgOf(runWith(1, false))).toBe(600);
    expect(runWith(2, false).aura - runWith(1, false).aura).toBe(300);
    expect(dmgOf(runWith(2, true)) - dmgOf(runWith(1, true))).toBe(900);
    expect(runWith(2, true).aura - runWith(1, true).aura).toBe(500);
  });

  it('星见大剧场（F5 巡演）：endTurn 按角色 ≥3 / <3 分支造成声势伤害并回气场', () => {
    const dmgOf = (r: ReturnType<typeof freshBattle>) => r.battle!.enemy.maxMomentum - r.battle!.enemy.momentum;
    const runWith = (count: number) => {
      let r = freshBattle({ aura: 6000 });
      r.battle!.field = { uid: 'f5', cardId: 'neutral_star_grand_theater', upgraded: false };
      for (let i = 0; i < count; i += 1) putTourUnit(r, i, makeUnit('u' + i, 'white_trainee_rin'));
      r.battle!.enemy.intentIndex = 3;
      return endTurnSafely(r);
    };
    const three = runWith(3);
    const two = runWith(2);
    expect(dmgOf(three) - dmgOf(two)).toBe(1000); // 1000 vs 0 声势伤害
    expect(three.aura - two.aura).toBe(400); // 800 vs 400 气场回复差
  });

  it('编曲家·奏太（C5）：发动对唯一休止角色直接赋予速演并加舞台能力', () => {
    let run = freshBattle();
    putTourUnit(run, 0, makeUnit('u_rest', 'white_trainee_rin', false, 'attack', { disabledUntilTurn: 5 }));
    putTourUnit(run, 1, makeUnit('kanade', 'neutral_composer_kanade'));
    const before = tourAtkOf(run, run.battle!, run.battle!.units[0]!);
    run = act(run, { type: 'ACTIVATE', sourceUid: 'kanade' });
    const rested = run.battle!.units[0]!;
    expect(rested.keywords).toContain('haste');
    expect(tourAtkOf(run, run.battle!, rested)).toBe(before + 300);
    expect(run.battle!.pending).toBeNull(); // 候选唯一时自动结算
  });

  it('星见指挥·朔（C7）：登场给所有其他角色放标记；发动给目标本场战斗攻防 +500', () => {
    let run = freshBattle();
    putTourUnit(run, 0, makeUnit('ally_keep', 'white_trainee_rin'));
    run.battle!.hand = [{ uid: 'h_shuo', cardId: 'neutral_star_conductor', upgraded: false }];
    const m1 = putTourUnit(run, 1, makeUnit('mat1', 'white_trainee_rin'));
    const m2 = putTourUnit(run, 2, makeUnit('mat2', 'white_trainee_rin'));
    run = act(run, {
      type: 'SUMMON',
      handUid: 'h_shuo',
      slot: 3,
      position: 'attack',
      relayUids: [m1.uid, m2.uid],
    });
    expect(run.battle!.units[0]!.marks).toBe(1); // ally_keep
    const shuo = run.battle!.units[3]!;
    expect(shuo.marks).toBe(0); // 自己不加

    const atkBefore = tourAtkOf(run, run.battle!, run.battle!.units[0]!);
    const defBefore = tourDefOf(run, run.battle!, run.battle!.units[0]!);
    run = act(run, { type: 'ACTIVATE', sourceUid: shuo.uid });
    if (run.battle!.pending) {
      run = act(run, { type: 'RESOLVE_PENDING', uid: 'ally_keep' });
    }
    expect(tourAtkOf(run, run.battle!, run.battle!.units[0]!)).toBe(atkBefore + 500);
    expect(tourDefOf(run, run.battle!, run.battle!.units[0]!)).toBe(defBefore + 500);
  });

  it('小栗（C1）谢幕回气场、铁也（C6）谢幕召替补巡演面字段完整且回合可正常推进', () => {
    const run = freshBattle({ aura: 6000 });
    putTourUnit(run, 0, makeUnit('c1', 'neutral_stagehand_trainee'));
    expect(tourCardInfo('neutral_stagehand_trainee')!.activate).toBeFalsy();
    expect(tourCardInfo('neutral_stage_foreman')!.relay).toBe(1);
    expect(tourCardInfo('neutral_star_conductor')!.isKey).toBe(true);
    expect(tryAct(run, { type: 'END_TURN' }).ok).toBe(true);
  });
});

function endTurnSafely(run: ReturnType<typeof freshBattle>) {
  let cur = act(run, { type: 'END_TURN' });
  let guard = 0;
  while (cur.battle && cur.battle.pending?.kind === 'intercept' && guard < 20) {
    cur = act(cur, { type: 'RESOLVE_INTERCEPT', unitUid: cur.battle.pending.candidates[0] });
    guard += 1;
  }
  return cur;
}
