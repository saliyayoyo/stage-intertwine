import { describe, expect, it } from 'vitest';
import {
  applyAction,
  atkOf,
  createGame,
  defOf,
  getActivateError,
  getAttackerError,
  getSpellCastError,
  makeUnitFromDef,
  summonToken,
} from '../src/game/engine';
import { CARD_MAP, CARDS, MAX_AURA, buildDemoDeck, cardToView, cardsForHero, isCardInHeroPool, maxCopies, validateDeck } from '../src/game/data';
import { glossaryForView } from '../src/game/keywords';
import { tourCardInfo } from '../src/game/tour';
import { act, freshBattle, makeUnit, putUnit as putTourUnit, tryAct } from './tourTestKit';
import type { CardInstance, GameAction, GameState, PlayerIndex, Unit } from '../src/game/types';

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
    p.deck = Array.from({ length: 20 }, (_, i) => ({ uid: `d${pi}_${i}`, cardId: 'white_trainee_rin', owner: pi }));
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
    p.spellsCastThisTurn = 0;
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

function putUnit(state: GameState, owner: PlayerIndex, slot: number, cardId: string, overrides: Partial<Unit> = {}): Unit {
  const uid = overrides.uid ?? `u${state.nextUid++}`;
  const unit = makeUnitFromDef(cardId, owner, uid, { enteredTurn: 0, ...overrides });
  state.players[owner].units[slot] = unit;
  return unit;
}

function castInstant(state: GameState, cardId: string): GameState {
  const c = addHand(state, cardId);
  return expectOk(state, { type: 'CAST_SPELL', handUid: c.uid });
}

export const EXP4_IDS = [
  'neutral_retire_order',
  'neutral_temp_exit',
  'red_counter_stage',
  'red_baton_touch',
  'red_counter_bloom',
  'red_maestro_rio',
  'yellow_flash_star',
  'yellow_temp_troupe',
  'yellow_overlimit_rei',
  'yellow_overdrive_queen',
  'blue_spell_pulse',
  'blue_spell_singer',
  'blue_resonance_studio',
  'blue_arcane_burst',
  'purple_backstage_offer',
  'purple_stage_burial',
  'purple_archivist_mei',
  'purple_revive_encore',
] as const;

// ───────────────────────── 批次规格与卡池总账 ─────────────────────────

describe('扩池批次（2 中立解牌 + 四色各 4 通用）：规格与卡池总账', () => {
  it('18 张卡归属、颜色与构筑范围正确；总池 175（中立 63 / 颜色通用 71 / 专属 41），四色通用 16/18/20/17', () => {
    expect(EXP4_IDS).toHaveLength(18);
    expect(CARDS).toHaveLength(175);
    expect(CARDS.filter((c) => c.scope === 'neutral')).toHaveLength(63);
    expect(CARDS.filter((c) => c.scope === 'color')).toHaveLength(71);
    expect(CARDS.filter((c) => c.scope === 'character')).toHaveLength(41);
    const colorCounts: Record<string, number> = { red: 16, yellow: 18, blue: 20, purple: 17 };
    for (const col of ['red', 'yellow', 'blue', 'purple']) {
      expect(CARDS.filter((c) => c.scope === 'color' && c.color === col)).toHaveLength(colorCounts[col]);
    }
    expect(CARDS.filter((c) => c.rarity === 'N')).toHaveLength(36);
    expect(CARDS.filter((c) => c.rarity === 'R')).toHaveLength(61);
    expect(CARDS.filter((c) => c.rarity === 'SR')).toHaveLength(51);
    expect(CARDS.filter((c) => c.rarity === 'UR')).toHaveLength(27);

    for (const id of EXP4_IDS) {
      const def = CARD_MAP[id];
      expect(def, id).toBeTruthy();
      expect(def.heroId, id).toBeUndefined();
      expect(def.unitTag, id).toBeUndefined();
      expect(tourCardInfo(id), `tour face ${id}`).toBeTruthy();
      const heroColors: Record<string, string> = {
        hero_nagisa: 'red',
        hero_rinne: 'yellow',
        hero_mio: 'blue',
        hero_kihou: 'purple',
        hero_akane: 'blue',
      };
      for (const [hero, hColor] of Object.entries(heroColors)) {
        const allowed = def.scope === 'neutral' ? true : def.color === hColor;
        expect(isCardInHeroPool(def, hero), `${id} -> ${hero}`).toBe(allowed);
      }
    }
    expect(CARD_MAP.neutral_retire_order.scope).toBe('neutral');
    expect(CARD_MAP.neutral_temp_exit.scope).toBe('neutral');
    expect(cardsForHero('hero_nagisa')).toHaveLength(87);
    expect(cardsForHero('hero_rinne')).toHaveLength(89);
    expect(cardsForHero('hero_mio')).toHaveLength(85);
    expect(cardsForHero('hero_kihou')).toHaveLength(88);
    expect(cardsForHero('hero_akane')).toHaveLength(84);
  });

  it('UR KEY 限强：渴求与旧事与海风均为 UR KEY，构筑同名限 1 张（放 2 张校验不通过）', () => {
    for (const [heroId, id] of [['hero_mio', 'mio_desire'], ['hero_akane', 'akane_old_tales_sea']] as const) {
      expect(CARD_MAP[id].rarity).toBe('UR');
      expect(CARD_MAP[id].key).toBe(true);
      expect(maxCopies(CARD_MAP[id])).toBe(1);
      const legal = buildDemoDeck(heroId);
      expect(validateDeck(heroId, legal).ok).toBe(true);
      // 原位替换 1 张非 KEY 卡为同名 KEY 卡保持 40 张（卡组原本已含 1 张该 KEY 卡，合计 2 张触发 KEY 超限）
      const nonKeyIndices = legal
        .map((cid, idx) => (!CARD_MAP[cid]?.key ? idx : -1))
        .filter((idx) => idx >= 0)
        .slice(0, 1);
      const twoCopies = legal.map((cid, idx) => (nonKeyIndices.includes(idx) ? id : cid));
      expect(twoCopies).toHaveLength(40);
      expect(twoCopies.filter((cid) => cid === id)).toHaveLength(2);
      const bad = validateDeck(heroId, twoCopies);
      expect(bad.ok).toBe(false);
      expect(bad.errors.join(' ')).toContain('最多带 1 张');
    }
    expect(CARDS.filter((c) => c.rarity === 'SR')).toHaveLength(51);
    expect(CARDS.filter((c) => c.rarity === 'UR')).toHaveLength(27);
    expect(CARDS.filter((c) => c.rarity === 'SR' || c.rarity === 'UR')).toHaveLength(78);
  });

  it('词条自动标注：速演、发动、谢幕、KEY 等文本与字段一致', () => {
    const kw = (id: string) => glossaryForView(cardToView(CARD_MAP[id])).map((g) => g.id);
    expect(kw('yellow_flash_star')).toContain('haste');
    expect(kw('red_maestro_rio')).toContain('activate');
    expect(kw('yellow_overdrive_queen')).toContain('activate');
    expect(kw('neutral_retire_order')).toContain('death');
  });
});

// ───────────────────────── 中立解牌：单体直接退场 ─────────────────────────

describe('中立解牌（游戏王式单体解：无视聚光与数值，非破坏直接退场）', () => {
  it('清台指令：无视聚光硬解高数值角色送后台，不触发谢幕抽牌，且用后自身从游戏中除外', () => {
    let s = blank();
    // 靶子：和声·澄（500/2000 聚光，谢幕：抽 1 张牌）
    const target = putUnit(s, 1, 0, 'blue_harmony_cheng', { position: 'attack' }); // 攻击表示更难被普通破坏，仍吃清台
    s.players[1].hand = [inst(s, 'white_trainee_rin')];
    const foeHandBefore = s.players[1].hand.length;
    const spell = castInstant(s, 'neutral_retire_order');
    expect(spell.pending?.kind).toBe('select_target');
    expect(spell.pending?.candidates).toContain(target.uid); // 聚光不影响效果选目标
    s = expectOk(spell, { type: 'RESOLVE_PENDING', uid: target.uid });

    expect(s.players[1].units[0]).toBeNull();
    expect(s.players[1].backstage.some((c) => c.cardId === 'blue_harmony_cheng')).toBe(true);
    expect(s.players[1].hand).toHaveLength(foeHandBefore); // 谢幕抽牌未触发！
    // 清台指令自身从游戏中除外而非进后台
    expect(s.players[0].banished.some((c) => c.cardId === 'neutral_retire_order')).toBe(true);
    expect(s.players[0].backstage.some((c) => c.cardId === 'neutral_retire_order')).toBe(false);
  });

  it('临时撤场：弹回持有者手牌（不触发谢幕），自身进后台可循环；满手牌 9 张改送后台；Token 直接消失', () => {
    // A. 弹敌方回手
    let s = blank();
    const t1 = putUnit(s, 1, 0, 'blue_bass_na', { position: 'defense' }); // 谢幕回 1000 气场
    s.players[1].hand = [inst(s, 'white_trainee_rin')];
    const foeAuraBefore = s.players[1].aura;
    s = castInstant(s, 'neutral_temp_exit');
    s = expectOk(s, { type: 'RESOLVE_PENDING', uid: t1.uid });
    expect(s.players[1].units[0]).toBeNull();
    expect(s.players[1].hand).toHaveLength(2); // +1 回手
    expect(s.players[1].hand.some((c) => c.cardId === 'blue_bass_na')).toBe(true);
    expect(s.players[1].aura).toBe(foeAuraBefore); // 谢幕回血未触发
    expect(s.players[0].backstage.some((c) => c.cardId === 'neutral_temp_exit')).toBe(true); // 未除外，进后台循环

    // B. 对手手牌满 9 张：改为送入后台
    let s2 = blank();
    const t2 = putUnit(s2, 1, 0, 'white_trainee_rin');
    s2.players[1].hand = Array.from({ length: 9 }, () => inst(s2, 'white_trainee_rin'));
    s2 = castInstant(s2, 'neutral_temp_exit');
    s2 = expectOk(s2, { type: 'RESOLVE_PENDING', uid: t2.uid });
    expect(s2.players[1].hand).toHaveLength(9);
    expect(s2.players[1].backstage.some((c) => c.uid === t2.uid)).toBe(true);

    // C. 对 Token：直接退场消失，不进手牌也不进后台
    let s3 = blank();
    const tok = summonToken(s3, 1, 'token_sub')!;
    const foeBackBefore = s3.players[1].backstage.length;
    s3 = castInstant(s3, 'neutral_temp_exit');
    s3 = expectOk(s3, { type: 'RESOLVE_PENDING', uid: tok.uid });
    expect(s3.players[1].units.every((u) => u === null)).toBe(true);
    expect(s3.players[1].backstage).toHaveLength(foeBackBefore);
    expect(s3.players[1].hand).toHaveLength(0);
  });
});

// ───────────────────────── 桃：指示物 × 标记 × 配合 ─────────────────────────

describe('桃色通用扩充（喝彩标记 marks 与节目喝彩指示物 cheerCounters 的双体系配合）', () => {
  it('聚光指挥台：场上有带标记角色时回合结束给自身 +1 指示物，全场经 syncCheerBuffs 自动 +100/+100', () => {
    let s = blank();
    s.players[0].programs[0] = inst(s, 'red_counter_stage');
    const u = putUnit(s, 0, 0, 'white_trainee_rin', { marks: 0 });
    expect(atkOf(u)).toBe(1000);
    s = expectOk(s, { type: 'END_TURN' });
    expect(s.players[0].programs[0]!.cheerCounters ?? 0).toBe(0); // 无标记角色不触发

    s = expectOk(s, { type: 'END_TURN' }); // 回到己方回合
    s.players[0].units[0]!.marks = 1;
    s = expectOk(s, { type: 'END_TURN' });
    expect(s.players[0].programs[0]!.cheerCounters).toBe(1);
    expect(atkOf(s.players[0].units[0]!)).toBe(1600); // 1000 + 标记 1 枚(+500) + 指示物 1 个(+100) = 1600
  });

  it('应援传递：两步把 1 枚标记从 A 移到 B（不能选回 A）；A 归零抽 1 张，A 不归零不抽', () => {
    let s = blank();
    const a = putUnit(s, 0, 0, 'white_trainee_rin', { marks: 1 });
    const b = putUnit(s, 0, 1, 'white_trainee_rin', { marks: 0 });
    s = castInstant(s, 'red_baton_touch');
    expect(s.pending?.candidates).toEqual([a.uid]);
    s = expectOk(s, { type: 'RESOLVE_PENDING', uid: a.uid });
    expect(s.pending?.kind).toBe('select_target');
    expect(s.pending?.candidates).toEqual([b.uid]); // 只可选另 1 个
    s = expectOk(s, { type: 'RESOLVE_PENDING', uid: b.uid });
    expect(s.players[0].units[0]!.marks).toBe(0);
    expect(s.players[0].units[1]!.marks).toBe(1);
    expect(s.players[0].hand).toHaveLength(1); // 归零抽 1

    // A 原本 2 枚标记时不归零，不抽牌
    let s2 = blank();
    const a2 = putUnit(s2, 0, 0, 'white_trainee_rin', { marks: 2 });
    const b2 = putUnit(s2, 0, 1, 'white_trainee_rin', { marks: 0 });
    s2 = castInstant(s2, 'red_baton_touch');
    s2 = expectOk(s2, { type: 'RESOLVE_PENDING', uid: a2.uid });
    s2 = expectOk(s2, { type: 'RESOLVE_PENDING', uid: b2.uid });
    expect(s2.players[0].units[0]!.marks).toBe(1);
    expect(s2.players[0].units[1]!.marks).toBe(1);
    expect(s2.players[0].hand).toHaveLength(0); // 没归零不抽牌
  });

  it('荧光花海：己方无角色不可施放；选 1 个己方角色获得（标记+指示物合计）×200 攻与临时迷人，下回合移除', () => {
    let s0 = blank();
    s0.players[0].programs[0] = { ...inst(s0, 'red_counter_stage'), cheerCounters: 5 };
    const c0 = addHand(s0, 'red_counter_bloom');
    expect(getSpellCastError(s0, c0.uid)).toBeTruthy();

    let s = blank();
    s.players[0].programs[0] = { ...inst(s, 'red_counter_stage'), cheerCounters: 2 };
    const a = putUnit(s, 0, 0, 'white_trainee_rin', { marks: 1 });
    const b = putUnit(s, 0, 1, 'white_trainee_rin', { marks: 2 });
    const baseAtkB = atkOf(b);
    s = castInstant(s, 'red_counter_bloom');
    expect(s.pending?.candidates).toEqual(expect.arrayContaining([a.uid, b.uid]));
    s = expectOk(s, { type: 'RESOLVE_PENDING', uid: b.uid });
    expect(s.pending).toBeNull();
    expect(s.players[0].programs[0]!.cheerCounters).toBe(2);
    expect(s.players[0].units[1]!.tempAtk).toBe(1000);
    expect(atkOf(s.players[0].units[1]!)).toBe(baseAtkB + 200 + 1000); // 另含 2 个指示物经 syncCheerBuffs 补上的 +200 常驻攻
    expect(s.players[0].units[1]!.keywords).toContain('charm');
    expect(s.players[0].units[0]!.tempAtk).toBe(0);
    expect(s.players[0].units[0]!.keywords).not.toContain('charm');

    s = expectOk(s, { type: 'END_TURN' });
    expect(s.players[0].units[1]!.tempAtk).toBe(0);
    expect(s.players[0].units[1]!.keywords).not.toContain('charm');
  });

  it('指挥家·梨绪（SR 发动）：摘角色 1 标记转为节目 1 指示物；指示物总数达 4 额外抽 1；无节目改抽 1', () => {
    let s = blank();
    const a = putUnit(s, 0, 0, 'white_trainee_rin', { marks: 2 });
    s.players[0].programs[0] = { ...inst(s, 'red_counter_stage'), cheerCounters: 3 };
    addHand(s, 'red_maestro_rio');
    s = expectOk(s, { type: 'SUMMON', handUid: s.players[0].hand.at(-1)!.uid, slot: 1, position: 'attack' });
    const rio = s.players[0].units[1]!;
    s = expectOk(s, { type: 'ACTIVATE', sourceUid: rio.uid });
    expect(s.pending?.kind).toBe('select_target');
    s = expectOk(s, { type: 'RESOLVE_PENDING', uid: a.uid });
    expect(s.pending?.kind).toBe('select_program');
    const progUid = s.players[0].programs[0]!.uid;
    s = expectOk(s, { type: 'RESOLVE_PENDING', uid: progUid });
    expect(s.players[0].units[0]!.marks).toBe(1);
    expect(s.players[0].programs[0]!.cheerCounters).toBe(4);
    expect(s.players[0].hand).toHaveLength(1); // ≥4 指示物抽 1

    // 无节目法术：直接抽 1
    let s2 = blank();
    const a2 = putUnit(s2, 0, 0, 'white_trainee_rin', { marks: 1 });
    const rio2 = putUnit(s2, 0, 1, 'red_maestro_rio', { enteredTurn: 0 });
    s2 = expectOk(s2, { type: 'ACTIVATE', sourceUid: rio2.uid });
    s2 = expectOk(s2, { type: 'RESOLVE_PENDING', uid: a2.uid });
    expect(s2.pending).toBeNull();
    expect(s2.players[0].units[0]!.marks).toBe(0);
    expect(s2.players[0].hand).toHaveLength(1);
    expect(getActivateError(s2, rio2.uid)).toBeTruthy(); // 场上已无带标记角色，不可空发动
  });
});

// ───────────────────────── 橙：超模单卡 × 临时单位 ─────────────────────────

describe('橙色通用扩充（超模单卡与临时单位寿命管理）', () => {
  it('一瞬巨星·烁：N 级 1700 速演超模面板，回合结束自动送入后台（非破坏）', () => {
    let s = blank();
    const c = addHand(s, 'yellow_flash_star');
    expect(atkOf(makeUnitFromDef('yellow_flash_star', 0, 'z'))).toBe(1700);
    s = expectOk(s, { type: 'SUMMON', handUid: c.uid, slot: 0, position: 'attack' });
    const u = s.players[0].units[0]!;
    expect(u.keywords).toContain('haste');
    expect(getAttackerError(s, u.uid)).toBeNull(); // 速演登场当回合即可行动
    s = expectOk(s, { type: 'END_TURN' });
    expect(s.players[0].units[0]).toBeNull(); // 已退场
    expect(s.players[0].backstage.some((x) => x.cardId === 'yellow_flash_star')).toBe(true); // 进后台而非消失
  });

  it('临时班底：召 2 个 1500/500 速演攻击表示伴舞替身 Token，跨过对手回合，在下次己方回合结束时消失', () => {
    let s = blank();
    s = castInstant(s, 'yellow_temp_troupe');
    const tokens = s.players[0].units.filter((u): u is Unit => !!u);
    expect(tokens).toHaveLength(2);
    for (const t of tokens) {
      expect(t.isToken).toBe(true);
      expect(atkOf(t)).toBe(1500);
      expect(t.keywords).toContain('haste');
      expect(t.position).toBe('attack');
    }
    s = expectOk(s, { type: 'END_TURN' }); // 己方第 1 次回合结束：还在（tempLeaveAt = turn+2）
    expect(s.players[0].units.filter(Boolean)).toHaveLength(2);
    s = expectOk(s, { type: 'END_TURN' }); // 对手回合结束：也在（对手回合 turnNumber 不够 tempLeaveAt）
    expect(s.players[0].units.filter(Boolean)).toHaveLength(2);
    s = expectOk(s, { type: 'END_TURN' }); // 己方下个回合结束：到达 tempLeaveAt → 全部退场
    expect(s.players[0].units.filter(Boolean)).toHaveLength(0);
    expect(s.players[0].backstage.some((c) => c.cardId === 'token_sub')).toBe(false);
  });

  it('超限鼓手·烈：R 卡 2000/1300 超模身材，登场代价失去 800 气场', () => {
    let s = blank();
    s.players[0].aura = 7000;
    const c = addHand(s, 'yellow_overlimit_rei');
    s = expectOk(s, { type: 'SUMMON', handUid: c.uid, slot: 0, position: 'attack' });
    expect(s.players[0].aura).toBe(6200);
    expect(atkOf(s.players[0].units[0]!)).toBe(2000);
  });

  it('超频主唱·煌：交接 1、2000/2100，登场召聚光伴舞替身挡刀；发动吃掉另 1 个角色换 +1500 与额外攻击', () => {
    let s = blank();
    const fodder = putUnit(s, 0, 2, 'white_trainee_rin');
    const c = addHand(s, 'yellow_overdrive_queen');
    s = expectOk(s, { type: 'SUMMON', handUid: c.uid, slot: 0, position: 'attack', relayUids: [fodder.uid] });
    expect(atkOf(s.players[0].units[0]!)).toBe(2000);
    expect(defOf(s.players[0].units[0]!)).toBe(2100);
    const tokens = s.players[0].units.filter((u) => u && u.isToken);
    expect(tokens).toHaveLength(1);
    const tok = tokens[0]!;
    expect(tok.name).toBe('伴舞替身');
    expect(tok.keywords).toContain('spotlight');
    expect(atkOf(tok)).toBe(500);
    expect(defOf(tok)).toBe(800);
    expect(tok.position).toBe('defense');

    // 让煌可立即攻击（模拟经过一回合）来验证额外攻击次数
    s.players[0].units[0]!.enteredTurn = s.turnNumber - 1;
    const queenUid = s.players[0].units[0]!.uid;
    const baseAtk = atkOf(s.players[0].units[0]!);
    s = expectOk(s, { type: 'ACTIVATE', sourceUid: queenUid });
    s = expectOk(s, { type: 'RESOLVE_PENDING', uid: tok.uid });
    expect(s.players[0].units.filter(Boolean)).toHaveLength(1); // 小弟被吃掉消失
    expect(atkOf(s.players[0].units[0]!)).toBe(baseAtk + 1500);

    s = expectOk(s, { type: 'DECLARE_ATTACK', attackerUid: queenUid, targetHero: true });
    s = expectOk(s, { type: 'DECLARE_ATTACK', attackerUid: queenUid, targetHero: true });
    const third = applyAction(s, { type: 'DECLARE_ATTACK', attackerUid: queenUid, targetHero: true });
    expect(third.ok).toBe(false);
  });
});

// ───────────────────────── 苍：法术配合 × 效果伤害 ─────────────────────────

describe('苍色通用扩充（法术连锁与效果伤害烧血）', () => {
  it('苍蓝脉冲：基础扣 200；作为本回合自己打出的第 2、3、5 张牌时扣 500 并抽 1', () => {
    let s = blank();
    s = castInstant(s, 'blue_spell_pulse');
    expect(s.players[1].aura).toBe(MAX_AURA - 200);
    expect(s.players[0].hand).toHaveLength(0);

    s = castInstant(s, 'blue_spell_pulse');
    expect(s.players[1].aura).toBe(MAX_AURA - 700);
    expect(s.players[0].hand).toHaveLength(1);

    s = castInstant(s, 'blue_spell_pulse');
    expect(s.players[1].aura).toBe(MAX_AURA - 1200);
    expect(s.players[0].hand).toHaveLength(2);

    s = castInstant(s, 'blue_spell_pulse');
    expect(s.players[1].aura).toBe(MAX_AURA - 1400);
    expect(s.players[0].hand).toHaveLength(2); // 第 4 张不抽牌：手牌净数不变

    s = castInstant(s, 'blue_spell_pulse');
    expect(s.players[1].aura).toBe(MAX_AURA - 1900);
    expect(s.players[0].hand).toHaveLength(3); // 第 5 张打出 1 张又抽回 1 张，在 2 张基础上 +1
  });

  it('咏唱者·涟：每使用 1 张即兴法术结算后额外对对方造成 200 效果伤害（2 个涟叠 400）', () => {
    let s = blank();
    putUnit(s, 0, 0, 'blue_spell_singer');
    s = castInstant(s, 'neutral_hot_coffee'); // 只回自己血抽牌，不影响对手气场
    expect(s.players[1].aura).toBe(MAX_AURA - 200);

    let s2 = blank();
    putUnit(s2, 0, 0, 'blue_spell_singer');
    putUnit(s2, 0, 1, 'blue_spell_singer');
    s2 = castInstant(s2, 'neutral_hot_coffee');
    expect(s2.players[1].aura).toBe(MAX_AURA - 400);
  });

  it('共鸣调律室：回合结束时本回合用满 2 张即兴法术则扣对方 400 并抽 1 张，不足 2 不触发', () => {
    let s1 = blank();
    s1.players[0].programs[0] = inst(s1, 'blue_resonance_studio');
    s1.players[0].spellsCastThisTurn = 1;
    s1 = expectOk(s1, { type: 'END_TURN' });
    expect(s1.players[1].aura).toBe(MAX_AURA);

    let s2 = blank();
    s2.players[0].programs[0] = inst(s2, 'blue_resonance_studio');
    s2.players[0].spellsCastThisTurn = 2;
    s2 = expectOk(s2, { type: 'END_TURN' });
    expect(s2.players[1].aura).toBe(MAX_AURA - 400);
    expect(s2.players[0].hand).toHaveLength(1);
  });

  it('苍蓝轰鸣：扣对方「300 × 本回合已使用即兴法术种类数」气场（同名只算一种，含本张）', () => {
    let s1 = blank();
    s1 = castInstant(s1, 'blue_arcane_burst');
    expect(s1.players[1].aura).toBe(MAX_AURA - 300);

    let s4 = blank();
    s4.players[0].instantIdsThisTurn = ['blue_rain_blade', 'blue_rain_blade', 'blue_tide_siphon'];
    s4 = castInstant(s4, 'blue_arcane_burst');
    expect(s4.players[1].aura).toBe(MAX_AURA - 900);
  });
});

// ───────────────────────── 堇：后台资源运营 ─────────────────────────

describe('堇色通用扩充（后台堆墓 / 回收 / 除外 / 厚度 / 特殊登场）', () => {
  it('幕后献祭：可选后台中任意类型卡（含角色卡）除外，抽 1 张并回 500 气场', () => {
    let s = blank();
    const cBack = inst(s, 'white_trainee_rin'); // 角色卡进后台也应可选
    const spellBack = inst(s, 'red_heartbeat');
    s.players[0].backstage = [cBack, spellBack];
    s.players[0].aura = 7000;
    s = castInstant(s, 'purple_backstage_offer');
    expect(s.pending?.candidates).toEqual(expect.arrayContaining([cBack.uid, spellBack.uid]));
    s = expectOk(s, { type: 'RESOLVE_PENDING', uid: cBack.uid });
    // 被选的 cBack 已移出后台，后台剩下原法术卡与「幕后献祭」法术自身（法术用后进后台）
    expect(s.players[0].backstage.some((c) => c.uid === cBack.uid)).toBe(false);
    expect(s.players[0].backstage).toHaveLength(2);
    expect(s.players[0].banished.some((c) => c.uid === cBack.uid)).toBe(true);
    expect(s.players[0].aura).toBe(7500);
    expect(s.players[0].hand).toHaveLength(1); // 抽 1
  });

  it('幕后布置：从卡组选 1 张角色卡直接送入后台（候选不含法术），随后补抽 1 张牌', () => {
    let s = blank();
    const charCard = inst(s, 'blue_harmony_cheng');
    const spellCard = inst(s, 'blue_gaze');
    s.players[0].deck = [spellCard, charCard, inst(s, 'white_trainee_rin')];
    s = castInstant(s, 'purple_stage_burial');
    expect(s.pending?.kind).toBe('select_deck');
    expect(s.pending?.candidates).not.toContain(spellCard.uid);
    expect(s.pending?.candidates).toContain(charCard.uid);
    s = expectOk(s, { type: 'RESOLVE_PENDING', uid: charCard.uid });
    expect(s.players[0].backstage.some((c) => c.uid === charCard.uid)).toBe(true);
    expect(s.players[0].backstage).toHaveLength(2); // 被埋角色 + 已施放的幕后布置自身
    expect(s.players[0].deck.some((c) => c.uid === charCard.uid)).toBe(false);
    expect(s.players[0].hand).toHaveLength(1); // 打出法术 -1 再抽 1 = 1
  });

  it('档案管理员·寐：登场按后台每 3 张卡永久 +300/+300（最多按 9 张计）', () => {
    let s = blank();
    s.players[0].backstage = Array.from({ length: 6 }, () => inst(s, 'white_trainee_rin'));
    const c = addHand(s, 'purple_archivist_mei');
    s = expectOk(s, { type: 'SUMMON', handUid: c.uid, slot: 0, position: 'attack' });
    expect(atkOf(s.players[0].units[0]!)).toBe(1800); // 1200 + 600
    expect(defOf(s.players[0].units[0]!)).toBe(2200); // 1600 + 600

    let sCap = blank();
    sCap.players[0].backstage = Array.from({ length: 30 }, () => inst(sCap, 'white_trainee_rin'));
    const cc = addHand(sCap, 'purple_archivist_mei');
    sCap = expectOk(sCap, { type: 'SUMMON', handUid: cc.uid, slot: 0, position: 'attack' });
    expect(atkOf(sCap.players[0].units[0]!)).toBe(2100); // 上限 +900
  });

  it('返场安可：付 500 气场从后台特殊登场非 KEY 角色（KEY 不可选、不占常规登场次数、登场效果触发）', () => {
    let s = blank();
    s.players[0].normalSummonUsed = true; // 已用掉本回合常规登场次数
    const nonKey = inst(s, 'purple_archivist_mei'); // 非 KEY，登场按后台数加数值
    const keyChar = inst(s, 'neutral_star_conductor'); // KEY UR 角色不可选
    const spellBack = inst(s, 'purple_secret_deal');
    s.players[0].backstage = [nonKey, keyChar, spellBack];
    s.players[0].aura = 8000;
    s = castInstant(s, 'purple_revive_encore');
    expect(s.players[0].aura).toBe(7500);
    expect(s.pending?.kind).toBe('select_backstage_character');
    expect(s.pending?.candidates).toEqual([nonKey.uid]); // 只有非 KEY 角色可选
    s = expectOk(s, { type: 'RESOLVE_PENDING', uid: nonKey.uid });

    const revived = s.players[0].units.find((u) => u && u.cardId === 'purple_archivist_mei');
    expect(revived).toBeTruthy();
    expect(revived!.position).toBe('defense'); // 守备表示特殊登场
    expect(s.players[0].normalSummonUsed).toBe(true); // 常规登场次数未被重置/占用
    expect(s.players[0].backstage.some((c) => c.uid === nonKey.uid)).toBe(false);
    expect(s.players[0].backstage.some((c) => c.uid === keyChar.uid)).toBe(true); // KEY 卡仍在后台
    // 特殊登场正常触发寐的登场效果：此刻后台剩 3 张卡（KEY 卡 + 原法术 + 返场安可自身）→ +300/+300
    expect(atkOf(revived!)).toBe(1500);
  });
});

// ───────────────────────── 巡演面关键效果抽测 ─────────────────────────

describe('扩池 18 张：关键独立巡演面抽测', () => {
  it('清台指令巡演面：对敌方声势伤害与破防层数生效', () => {
    let run = freshBattle();
    run.battle!.hand = [{ uid: 'h1', cardId: 'neutral_retire_order', upgraded: false }];
    const m0 = run.battle!.enemy.momentum;
    run = act(run, { type: 'CAST_SPELL', handUid: 'h1' });
    expect(m0 - run.battle!.enemy.momentum).toBe(1800);
    expect(run.battle!.enemy.breakLayers).toBe(2);
  });

  it('应援传递与返场安可巡演面：抽牌放标记与后台回捞能完整走通选择流程', () => {
    let run = freshBattle({ hand: ['red_baton_touch'] });
    putTourUnit(run, 0, makeUnit('u1', 'white_trainee_rin'));
    run = act(run, { type: 'CAST_SPELL', handUid: run.battle!.hand[0]!.uid });
    if (run.battle!.pending) run = act(run, { type: 'RESOLVE_PENDING', uid: run.battle!.pending.candidates[0] });
    expect(run.battle!.pending).toBeNull();

    let run2 = freshBattle({ hand: ['purple_revive_encore'], backstage: ['purple_finale_witch'] });
    const h0 = run2.battle!.hand.length;
    run2 = act(run2, { type: 'CAST_SPELL', handUid: 'h0' });
    if (run2.battle!.pending?.kind === 'select_backstage') {
      run2 = act(run2, { type: 'RESOLVE_PENDING', uid: run2.battle!.pending.candidates[0] });
    }
    expect(run2.battle!.pending).toBeNull();
    expect(run2.battle!.hand.length).toBe(h0); // 打出 -1 + 后台回收 1 = 净 0
  });

  it('临时班底与幕后布置巡演面：召唤 Token 与过牌效果直接结算', () => {
    let run = freshBattle({ hand: ['yellow_temp_troupe'] });
    run = act(run, { type: 'CAST_SPELL', handUid: run.battle!.hand[0]!.uid });
    expect(run.battle!.units.filter(Boolean).length).toBeGreaterThanOrEqual(1);

    let run2 = freshBattle({ hand: ['purple_stage_burial'] });
    const deckBefore = run2.battle!.deck.length;
    run2 = expectOkTour(run2, { type: 'CAST_SPELL', handUid: run2.battle!.hand[0]!.uid });
    expect(run2.battle!.hand.length).toBe(2); // 打出 1 张再抽 2 张
    expect(run2.battle!.deck.length).toBe(deckBefore - 2);
  });
});

function expectOkTour(run: ReturnType<typeof freshBattle>, action: Parameters<typeof tryAct>[1]) {
  return act(run, action);
}
