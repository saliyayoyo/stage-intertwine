import { describe, expect, it } from 'vitest';
import {
  act,
  baseRun,
  endTurnWithIntercept,
  freshBattle,
  makeUnit,
  putUnit,
  tryAct,
} from './tourTestKit';
import {
  applyBattleAction,
  atkOf,
  createTourBattle,
  damageAmount,
  defOf,
  tourCardInfo,
  getIntentView,
  getTourActivateError,
  getTourAttackError,
  getTourChangePositionError,
  getTourHeroSkillError,
  getTourSpellError,
  getTourSummonError,
  isResting,
  moodMult,
  tourVariant,
  addPerfStat,
  gainStardust,
} from '../src/game/tour';

describe('巡演战斗：高扬 / 破防 / 虚弱与伤害结算', () => {
  it('攻击伤害 = 舞台能力 × 高扬 × 破防（先高扬后破防）', () => {
    const run = freshBattle();
    putUnit(run, 0, makeUnit('u1', 'white_stage_novice', false, 'attack')); // 1500/500
    const after = act(run, { type: 'DECLARE_ATTACK', attackerUid: 'u1' });
    expect(after.battle!.enemy.momentum).toBe(3000 - 1500);
    // 公式校验
    const b = run.battle!;
    expect(damageAmount(b, 1500)).toBe(1500);
    b.goodMood = 1;
    expect(moodMult(b)).toBe(1.5);
    expect(damageAmount(b, 1500)).toBe(2250);
    b.enemy.breakLayers = 2;
    expect(damageAmount(b, 1500)).toBe(3375); // round(1500×1.5)=2250 → ×1.5=3375
    b.goodMood = 3;
    expect(damageAmount(b, 1500)).toBe(5625); // 1500×2.5=3750 → ×1.5=5625
    b.goodMood = 0;
    expect(damageAmount(b, 1500)).toBe(2250); // 仅破防 +50%
  });

  it('高扬：上限 3 层、回复与舞台能力 / 舞台经验增减 +50%/层、回合结束清空', () => {
    const run = freshBattle({ hand: ['red_heartbeat'], goodMood: 1, aura: 4000 });
    putUnit(run, 0, makeUnit('u1', 'white_stage_novice', false, 'attack'));
    const after = act(run, { type: 'CAST_SPELL', handUid: 'h0' });
    expect(after.aura).toBe(4750); // 回复 500 × 1.5
    expect(after.battle!.hand).toHaveLength(0);
    expect(after.battle!.units[0]!.tempAtk).toBe(750); // 舞台能力 +500 × 1.5
    expect(atkOf(after, after.battle!, after.battle!.units[0]!)).toBe(2250);
    expect(after.battle!.goodMood).toBe(1);

    // 高扬上限 3 层
    const run2 = freshBattle({ hand: ['red_sweet_singer'], deck: Array.from({ length: 5 }, () => 'basic_haruchun') });
    run2.battle!.goodMood = 2;
    const after2 = act(run2, { type: 'SUMMON', handUid: 'h0', slot: 0, position: 'defense' });
    expect(after2.battle!.goodMood).toBe(3);
    // 回合结束清空（红甜心 1000/1500 守备可挡下 1500 压力）
    const after3 = endTurnWithIntercept(after2);
    expect(after3.battle!.turn).toBe(2);
    expect(after3.battle!.goodMood).toBe(0);
    expect(after3.aura).toBe(8000);
  });
});

describe('巡演战斗：关键词 迷人（攻击伤害打到敌方声势后回复等量气场）', () => {
  it('攻击伤害打到敌方声势后，为己方回复等量气场（含高扬放大后的最终伤害）', () => {
    const run = freshBattle({ aura: 5000 });
    const u = makeUnit('u1', 'white_stage_novice', false, 'attack'); // 1500/500
    u.keywords = [...u.keywords, 'charm'];
    putUnit(run, 0, u);
    const after = act(run, { type: 'DECLARE_ATTACK', attackerUid: 'u1' });
    expect(after.battle!.enemy.momentum).toBe(3000 - 1500);
    expect(after.aura).toBe(6500);

    const run2 = freshBattle({ aura: 4000, goodMood: 1 });
    const u2 = makeUnit('u2', 'white_stage_novice', false, 'attack');
    u2.keywords = [...u2.keywords, 'charm'];
    putUnit(run2, 0, u2);
    const after2 = act(run2, { type: 'DECLARE_ATTACK', attackerUid: 'u2' });
    expect(after2.battle!.enemy.momentum).toBe(3000 - 2250); // 1500 × 高扬 1.5
    expect(after2.aura).toBe(4000 + 2250);
  });

  it('按敌方声势实际扣减量回复（击杀溢出不额外回复），击杀终结演出时也照常结算回复', () => {
    const run = freshBattle({ aura: 5000, maxAura: 12000, goodMood: 3 });
    const u = makeUnit('u1', 'white_stage_novice', false, 'attack');
    u.keywords = [...u.keywords, 'charm'];
    putUnit(run, 0, u);
    const after = act(run, { type: 'DECLARE_ATTACK', attackerUid: 'u1' });
    // 最终伤害 1500×2.5=3750，但敌方只剩 3000 声势：实际扣减 3000（溢出伤害不回复气场）
    expect(after.aura).toBe(5000 + 3000);
  });

  it('没有迷人关键词时不回复气场', () => {
    const run = freshBattle({ aura: 5000 });
    putUnit(run, 0, makeUnit('u1', 'white_stage_novice', false, 'attack'));
    const after = act(run, { type: 'DECLARE_ATTACK', attackerUid: 'u1' });
    expect(after.battle!.enemy.momentum).toBe(3000 - 1500);
    expect(after.aura).toBe(5000);
  });
});

describe('巡演战斗：三属性（新意义）', () => {
  it('声乐每点 +100：所有打出角色的舞台能力与舞台经验同时提升，不再区分演出类型', () => {
    const run = baseRun();
    run.items = [];
    run.plans = [];
    run.stats = { vo: 4, da: 0, vi: 0 };
    const b = createTourBattle(run, 'enemy_warmup_band', 'performance');
    run.battle = b;
    expect(b.goodMood).toBe(0); // 表现不再提供开场高扬
    const voUnit = makeUnit('u1', 'basic_haruchun', false, 'attack'); // 声乐 1000/1000
    const daUnit = makeUnit('u2', 'staff_rin', false, 'defense'); // 舞蹈 500/1500
    const viUnit = makeUnit('u3', 'white_backstage_staff', false, 'defense'); // 舞蹈 500/2000
    expect(atkOf(run, b, voUnit)).toBe(1400);
    expect(defOf(run, b, voUnit)).toBe(1400);
    expect(atkOf(run, b, daUnit)).toBe(900);
    expect(defOf(run, b, daUnit)).toBe(1900);
    expect(defOf(run, b, viUnit)).toBe(2400);
    const token = makeUnit('tk', 'basic_haruchun', false, 'defense', { isToken: true, perf: null, baseAtk: 0, baseDef: 500 });
    expect(atkOf(run, b, token)).toBe(400);
    expect(defOf(run, b, token)).toBe(900);
  });

  it('声乐 0 / 4 / 8 / 12 点严格线性 +0 / +400 / +800 / +1200', () => {
    const run = baseRun();
    run.items = [];
    run.plans = [];
    const b = createTourBattle(run, 'enemy_warmup_band', 'performance');
    run.battle = b;
    const voUnit = makeUnit('bv', 'basic_haruchun', false, 'attack');
    for (const [vo, atk] of [[0, 1000], [4, 1400], [8, 1800], [12, 2200]] as [number, number][]) {
      run.stats.vo = vo;
      expect(atkOf(run, b, voUnit), `声乐 ${vo}`).toBe(atk);
      expect(defOf(run, b, voUnit), `声乐 ${vo}`).toBe(1000 + vo * 100);
    }
    // 基础牌文案不再绑定旧属性档位
    expect(tourCardInfo('basic_haruchun')!.base.text).not.toContain('每 4 点声乐');
    expect(tourCardInfo('staff_rin')!.base.text).not.toContain('每 4 点舞蹈');
  });

  it('舞蹈每点使气场上限 +200 并同步回复；表现每点使星屑获得 +5%', () => {
    const run = baseRun();
    run.items = [];
    run.plans = [];
    expect(run.maxAura).toBe(8000);
    run.aura = 5000;
    expect(addPerfStat(run, 'da', 2)).toBe(2);
    expect(run.maxAura).toBe(8400);
    expect(run.aura).toBe(5400);
    // 表现加成只作用于正向星屑获得
    run.stats.vi = 4;
    expect(gainStardust(run, 100)).toBe(120);
    expect(gainStardust(run, -10)).toBe(-10);
    const b = createTourBattle(run, 'enemy_warmup_band', 'performance');
    expect(b.goodMood).toBe(0);
  });

  it('事故牌光环「错拍」与打出代价「走神」会削减全场舞台能力 / 经验', () => {
    const run = baseRun();
    run.items = [];
    run.plans = [];
    run.stats = { vo: 6, da: 0, vi: 0 };
    const b = createTourBattle(run, 'enemy_warmup_band', 'performance');
    run.battle = b;
    const u = makeUnit('u1', 'basic_haruchun', false, 'attack'); // 1000/1000 + 600
    b.hand = [
      { uid: 'a1', cardId: 'accident_clumsy', upgraded: false },
      { uid: 'a2', cardId: 'accident_clumsy', upgraded: false },
    ];
    expect(atkOf(run, b, u)).toBe(1000 + 600 - 600);
    expect(defOf(run, b, u)).toBe(1000 + 600 - 600);
    // 走神：可打出，打出后除外并永久削减本场战斗全场 -400
    b.hand = [{ uid: 'a3', cardId: 'accident_regret', upgraded: false }];
    b.stage = 'player';
    const res = applyBattleAction(run, { type: 'CAST_SPELL', handUid: 'a3' });
    expect(res).toBeNull();
    expect(b.banished.some((c) => c.uid === 'a3')).toBe(true);
    expect(b.allyAtkPenalty).toBe(400);
    expect(atkOf(run, b, u)).toBe(1000 + 600 - 400);
  });
});

describe('巡演战斗：迎击判定（敌方压力）', () => {
  it('无角色：不迎击，气场直接扣除压力', () => {
    const run = freshBattle({ aura: 5000 });
    const after = endTurnWithIntercept(run);
    expect(after.aura).toBe(3500);
    expect(after.battle!.turn).toBe(2);
    expect(after.battle!.stage).toBe('player');
  });

  it('守备表示 X ≤ 舞台经验：挡下，角色存活、气场不变', () => {
    const run = freshBattle({ aura: 5000 });
    putUnit(run, 0, makeUnit('u1', 'blue_harmony_cheng', false, 'defense')); // 500/2500 聚光
    const after = endTurnWithIntercept(run);
    expect(after.aura).toBe(5000);
    expect(after.battle!.turn).toBe(2);
    expect(after.battle!.units[0]!.uid).toBe('u1');
  });

  it('守备表示 X > 舞台经验：角色被战斗破坏进入弃牌堆，不扣气场', () => {
    const run = freshBattle({ aura: 5000 });
    putUnit(run, 0, makeUnit('u1', 'basic_haruchun', false, 'defense')); // 1000/1000
    const after = endTurnWithIntercept(run);
    expect(after.aura).toBe(5000);
    expect(after.battle!.units[0]).toBeNull();
    expect(after.battle!.discard.some((c) => c.cardId === 'basic_haruchun')).toBe(true);
    expect(after.battle!.backstage).toHaveLength(0); // 破坏进弃牌堆而非后台
  });

  it('攻击表示 X ≤ 舞台能力：弹开，角色存活、不反伤敌方', () => {
    const run = freshBattle({ aura: 5000 });
    putUnit(run, 0, makeUnit('u1', 'basic_haruchun', true, 'attack')); // 升级后 1500/1000
    const after = endTurnWithIntercept(run);
    expect(after.aura).toBe(5000);
    expect(after.battle!.units[0]!.uid).toBe('u1');
    expect(after.battle!.enemy.momentum).toBe(3000);
  });

  it('攻击表示 X > 舞台能力：角色被破坏，差值 X − 舞台能力 扣除气场', () => {
    const run = freshBattle({ aura: 5000 });
    putUnit(run, 0, makeUnit('u1', 'basic_haruchun', false, 'attack')); // 1000/1000
    const after = endTurnWithIntercept(run);
    expect(after.aura).toBe(4500);
    expect(after.battle!.units[0]).toBeNull();
    expect(after.battle!.discard.some((c) => c.cardId === 'basic_haruchun')).toBe(true);
    expect(after.battle!.turn).toBe(2);
  });

  it('聚光：场上有聚光角色时必须从聚光角色中选择迎击', () => {
    const run = freshBattle({ aura: 5000 });
    putUnit(run, 0, makeUnit('u1', 'blue_harmony_cheng', false, 'defense')); // 聚光
    putUnit(run, 1, makeUnit('u2', 'white_stage_novice', false, 'attack'));
    const mid = act(run, { type: 'END_TURN' });
    expect(mid.battle!.pending?.kind).toBe('intercept');
    expect(mid.battle!.pending!.candidates).toEqual(['u1']);
    const bad = tryAct(mid, { type: 'RESOLVE_INTERCEPT', unitUid: 'u2' });
    expect(bad.ok).toBe(false);
    const after = act(mid, { type: 'RESOLVE_INTERCEPT', unitUid: 'u1' });
    expect(after.aura).toBe(5000);
    expect(after.battle!.turn).toBe(2);
  });

  it('多段压力 X × n：逐次迎击，每次可重新选择；同一角色可连续挡下', () => {
    const run = freshBattle({ enemyId: 'enemy_echo_band', aura: 5000 });
    run.battle!.enemy.intentIndex = 2; // 压力 1500 × 2
    putUnit(run, 0, makeUnit('u1', 'blue_harmony_cheng', false, 'defense')); // 2500 守备
    const mid = act(run, { type: 'END_TURN' });
    const pend = mid.battle!.pending;
    expect(pend?.kind).toBe('intercept');
    if (pend?.kind === 'intercept') expect(pend.pressure).toBe(1500);
    const mid2 = act(mid, { type: 'RESOLVE_INTERCEPT', unitUid: 'u1' });
    expect(mid2.battle!.pending?.kind).toBe('intercept');
    expect(mid2.battle!.enemyAction?.hitsLeft).toBe(1);
    const after = act(mid2, { type: 'RESOLVE_INTERCEPT', unitUid: 'u1' });
    expect(after.aura).toBe(5000);
    expect(after.battle!.turn).toBe(2);
    expect(after.battle!.enemy.intentIndex).toBe(3); // 回声团意图循环已扩充至 4 条
  });

  it('多段压力：第一段角色被破坏后，第二段可用其他角色迎击；无角色时直接扣气场', () => {
    const run = freshBattle({ enemyId: 'enemy_echo_band', aura: 5000 });
    run.battle!.enemy.intentIndex = 2; // 压力 1500 × 2
    putUnit(run, 0, makeUnit('u1', 'basic_haruchun', false, 'defense')); // 1000 守备，会被 1500 破坏
    const mid = act(run, { type: 'END_TURN' });
    const mid2 = act(mid, { type: 'RESOLVE_INTERCEPT', unitUid: 'u1' });
    expect(mid2.battle!.units[0]).toBeNull();
    expect(mid2.battle!.pending).toBeNull(); // 已无角色，第二段直接结算
    expect(mid2.aura).toBe(5000 - 1500);
    expect(mid2.battle!.turn).toBe(2);
  });

  it('迎击不看休止 / 已攻击状态；被破坏时立即结算谢幕', () => {
    const run = freshBattle({ aura: 5000, deck: Array.from({ length: 10 }, () => 'basic_haruchun') });
    // 和声·澄 攻击表示（舞台能力 500）会迎击失败被破坏并触发谢幕：抽 1 + 回复 500
    putUnit(run, 0, makeUnit('u1', 'blue_harmony_cheng', false, 'attack', { attacksUsed: 1 }));
    const mid = act(run, { type: 'END_TURN' });
    expect(mid.battle!.pending?.kind).toBe('intercept');
    const after = act(mid, { type: 'RESOLVE_INTERCEPT', unitUid: 'u1' });
    // 1500 - 500 = 1000 气场伤害；谢幕回复 500（高扬已清空）
    expect(after.aura).toBe(5000 - 1000 + 500);
    expect(after.battle!.hand).toHaveLength(6); // 谢幕抽 1 + 下回合开始抽 5
    expect(after.battle!.discard.some((c) => c.cardId === 'blue_harmony_cheng')).toBe(true);
  });

  it('气场归零立即失败并中止后续段数', () => {
    const run = freshBattle({ enemyId: 'enemy_echo_band', aura: 900 });
    run.battle!.enemy.intentIndex = 2; // 1500 × 2
    const after = endTurnWithIntercept(run);
    expect(after.phase).toBe('result');
    expect(after.result?.result).toBe('defeat');
    expect(after.battle).toBeNull();
    expect(after.aura).toBe(0);
  });
});

describe('巡演战斗：Boss 安可阶段', () => {
  it('声势首次 ≤ 50% 立即进入安可：清除破防 / 虚弱并切换意图循环', () => {
    const run = freshBattle({ enemyId: 'enemy_boss_1', hand: ['blue_silence_requiem'], aura: 8000 });
    const b = run.battle!;
    b.enemy.momentum = 4100;
    b.enemy.breakLayers = 1;
    b.enemy.weakLayers = 2;
    b.enemy.poise = 0;
    b.enemy.intentIndex = 1;
    const after = act(run, { type: 'CAST_SPELL', handUid: 'h0' }); // 1500 × 破防 1.5 = 2250
    const nb = after.battle!;
    expect(nb.enemy.momentum).toBe(4100 - 2250);
    expect(nb.enemy.encoreTriggered).toBe(true);
    expect(nb.enemy.phase).toBe(2);
    expect(nb.enemy.breakLayers).toBe(0);
    expect(nb.enemy.weakLayers).toBe(0);
    expect(nb.enemy.intentIndex).toBe(0);
    const view = getIntentView(after, nb);
    expect(view.kindLabel).toBe('压力');
    expect(view.text).toContain('3500');
    // 安可循环：压力 3500 → 蓄势 +2 → 压力 2000 × 2
    expect(nb.enemy.poise).toBe(0);
  });

  it('若伤害直接把 Boss 声势打到 0，则直接胜利、不进入安可', () => {
    const run = freshBattle({ enemyId: 'enemy_boss_1', hand: ['blue_silence_requiem'] });
    run.battle!.enemy.momentum = 1000;
    const clone = structuredClone(run);
    const err = applyBattleAction(clone, { type: 'CAST_SPELL', handUid: 'h0' });
    expect(err).toBeNull();
    expect(clone.battle!.stage).toBe('ended');
    expect(clone.battle!.winner).toBe('player');
    expect(clone.battle!.enemy.encoreTriggered).toBe(false);
  });
});

describe('巡演战斗：牌库 / 弃牌堆 / 手牌上限 / 哑火', () => {
  it('牌库与弃牌堆均为空时，每次抽牌受哑火伤害 500、1000……', () => {
    const run = freshBattle({ hand: ['white_stage_support'], deck: [], discard: [], aura: 5000 });
    const after = act(run, { type: 'CAST_SPELL', handUid: 'h0' }); // 抽 2
    expect(after.aura).toBe(5000 - 500 - 1000);
    expect(after.battle!.fatigue).toBe(2);
    expect(after.battle!.hand).toHaveLength(0);
  });

  it('牌库抽空时弃牌堆洗回牌库（即兴法术结算后才进弃牌堆，不会立刻抽回自己）', () => {
    const run = freshBattle({ hand: ['white_stage_support'], deck: [], discard: ['basic_haruchun', 'basic_haruchun'] });
    const after = act(run, { type: 'CAST_SPELL', handUid: 'h0' });
    expect(after.battle!.hand).toHaveLength(2);
    expect(after.battle!.hand.some((c) => c.cardId === 'basic_haruchun')).toBe(true);
    expect(after.battle!.discard.some((c) => c.cardId === 'white_stage_support')).toBe(true);
    expect(after.aura).toBe(8000);
  });

  it('手牌上限 9：抽到 / 加入手牌的第 10 张直接进入弃牌堆', () => {
    const hand = ['white_stage_support', ...Array.from({ length: 8 }, () => 'basic_haruchun')];
    const run = freshBattle({ hand });
    const after = act(run, { type: 'CAST_SPELL', handUid: 'h0' }); // 手牌 8 → 抽 2 → 9 + 1 溢出
    expect(after.battle!.hand).toHaveLength(9);
    expect(after.battle!.discard).toHaveLength(2); // 溢出的 1 张 + 结算后进入弃牌堆的法术
  });
});

describe('巡演战斗：回合结束弃牌与每回合抽 5', () => {
  it('回合结束时弃掉全部手牌（进入弃牌堆），下回合开始抽 5 张', () => {
    const run = freshBattle({
      hand: ['basic_haruchun', 'staff_rin', 'white_rehearsal', 'rehearsal_time', 'blue_gaze'],
      deck: Array.from({ length: 12 }, () => 'basic_haruchun'),
    });
    putUnit(run, 0, makeUnit('u1', 'blue_harmony_cheng', false, 'defense')); // 2500 守备，挡下 1500 压力
    const after = endTurnWithIntercept(run);
    const b = after.battle!;
    expect(b.turn).toBe(2);
    // 手牌 5 张全部弃入弃牌堆
    for (const id of ['staff_rin', 'white_rehearsal', 'rehearsal_time', 'blue_gaze']) {
      expect(b.discard.some((c) => c.cardId === id), id).toBe(true);
    }
    expect(b.discard.filter((c) => c.cardId === 'basic_haruchun').length).toBeGreaterThanOrEqual(1);
    expect(b.log.some((l) => l.text.includes('弃掉全部手牌（5 张）'))).toBe(true);
    // 下回合抽 5 张新手牌
    expect(b.hand).toHaveLength(5);
    expect(b.log.some((l) => l.text.includes('回合开始：抽 5 张牌'))).toBe(true);
    // 第 2 回合结束时同样全弃；敌方本回合意图为干扰（塞入 1 张怯场），第 3 回合抽 5 张后手牌 6 张
    const after2 = endTurnWithIntercept(after);
    expect(after2.battle!.turn).toBe(3);
    expect(after2.battle!.hand).toHaveLength(6);
    expect(after2.battle!.hand.some((c) => c.cardId === 'accident_stagefright')).toBe(true);
    expect(after2.battle!.discard.length).toBeGreaterThanOrEqual(10);
  });

  it('回合结束效果抽到的牌在弃牌之后结算，保留至下回合（下回合共 6 张）', () => {
    const run = freshBattle({
      hand: ['yellow_afterglow'], // 节目：本回合有友方角色攻击过则回合结束抽 1
      deck: Array.from({ length: 12 }, () => 'basic_haruchun'),
    });
    putUnit(run, 0, makeUnit('u1', 'white_stage_novice', false, 'attack')); // 1500 攻，弹开 1500 压力
    const cast = act(run, { type: 'CAST_SPELL', handUid: 'h0' });
    const hit = act(cast, { type: 'DECLARE_ATTACK', attackerUid: 'u1' });
    expect(hit.battle!.hand).toHaveLength(0);
    const after = endTurnWithIntercept(hit);
    expect(after.battle!.turn).toBe(2);
    // 余韵舞台在弃牌之后抽 1，留在手牌；下回合开始再抽 5 → 6 张
    expect(after.battle!.hand).toHaveLength(6);
    expect(after.battle!.hand.every((c) => c.cardId === 'basic_haruchun')).toBe(true);
  });
});

describe('巡演战斗：英雄技能（4 位 Center 共用共演技能）', () => {
  it('和泉渚 · 报恩的回礼：摘除 1 枚喝彩标记后二选一回复 500 气场或抽 1 张牌，每回合 1 次', () => {
    const run = freshBattle({ heroId: 'hero_nagisa', aura: 6000, deck: ['basic_haruchun', 'basic_haruchun'] });
    putUnit(run, 0, makeUnit('u1', 'white_stage_novice', false, 'attack', { marks: 2 }));
    expect(getTourHeroSkillError(run, run.battle!)).toBeNull();
    const mid = act(run, { type: 'USE_HERO_SKILL' });
    expect(mid.battle!.pending?.kind).toBe('select_target');
    expect(mid.battle!.pending!.candidates).toEqual(['u1']);
    const mid2 = act(mid, { type: 'RESOLVE_PENDING', uid: 'u1' });
    expect(mid2.battle!.units[0]!.marks).toBe(1);
    expect(atkOf(mid2, mid2.battle!, mid2.battle!.units[0]!)).toBe(2000);
    expect(mid2.battle!.pending?.kind).toBe('select_nagisa_mode');
    expect(mid2.battle!.pending!.candidates).toEqual(['heal', 'draw']);
    const healed = act(mid2, { type: 'RESOLVE_PENDING', uid: 'heal' });
    expect(healed.aura).toBe(6500);
    expect(healed.battle!.hand).toHaveLength(0);
    const again = tryAct(healed, { type: 'USE_HERO_SKILL' });
    expect(again.ok).toBe(false);
    expect(again.error).toContain('英雄技能');

    // 选择抽 1 张牌
    const drawRun = freshBattle({ heroId: 'hero_nagisa', aura: 6000, deck: ['basic_haruchun'] });
    putUnit(drawRun, 0, makeUnit('u1', 'white_stage_novice', false, 'attack', { marks: 1 }));
    const d1 = act(drawRun, { type: 'USE_HERO_SKILL' });
    const d2 = act(d1, { type: 'RESOLVE_PENDING', uid: 'u1' });
    const d3 = act(d2, { type: 'RESOLVE_PENDING', uid: 'draw' });
    expect(d3.battle!.units[0]!.marks).toBe(0);
    expect(d3.battle!.hand.map((c) => c.cardId)).toEqual(['basic_haruchun']);
    expect(d3.aura).toBe(6000);

    // 没有带喝彩标记的角色时不能发动
    const none = freshBattle({ heroId: 'hero_nagisa' });
    putUnit(none, 0, makeUnit('u1', 'white_stage_novice', false, 'attack'));
    expect(getTourHeroSkillError(none, none.battle!)).toContain('没有带喝彩标记');
  });

  it('天隙凛音 · 雷鸣蓄能（被动）：不可主动使用；你的回合结束时按己方场上休止角色数量 × 100 增加气场（可超过上限）', () => {
    const run = freshBattle({ heroId: 'hero_rinne', aura: 8000, deck: Array.from({ length: 20 }, () => 'basic_haruchun') });
    expect(getTourHeroSkillError(run, run.battle!)).toContain('被动');
    expect(tryAct(run, { type: 'USE_HERO_SKILL' }).ok).toBe(false);

    putUnit(run, 0, makeUnit('u1', 'rinne_homecoming', false, 'defense')); // 一直处于休止
    putUnit(run, 1, makeUnit('u2', 'white_trainee_rin', false, 'defense', { enteredTurn: 1 })); // 本回合登场，休止中
    run.battle!.enemy.intentIndex = 1; // 敌方使用干扰意图，不造成压力
    const after = act(run, { type: 'END_TURN' });
    expect(after.battle!.turn).toBe(2);
    expect(after.aura).toBe(8000 + 2 * 100); // 可超过 8000 上限
    expect(after.battle!.units[0]!.uid).toBe('u1');
    expect(after.battle!.units[1]!.uid).toBe('u2');
  });

  it('月城澪 · 月下低语：抽 1 张牌，然后选择 1 张手牌弃置（进入弃牌堆）', () => {
    const run = freshBattle({ heroId: 'hero_mio', hand: ['basic_haruchun'], deck: ['staff_rin', 'white_rehearsal'] });
    const mid = act(run, { type: 'USE_HERO_SKILL' });
    const pend = mid.battle!.pending;
    expect(pend?.kind).toBe('select_hand_discard');
    if (pend?.kind !== 'select_hand_discard') throw new Error('应进入 select_hand_discard 待选');
    expect(pend.candidates).toEqual(['h0', 'k0']);
    expect(mid.battle!.hand.map((c) => c.cardId)).toEqual(['basic_haruchun', 'staff_rin']);
    const after = act(mid, { type: 'RESOLVE_PENDING', uid: 'h0' });
    expect(after.battle!.hand.map((c) => c.cardId)).toEqual(['staff_rin']);
    expect(after.battle!.discard.map((c) => c.cardId)).toEqual(['basic_haruchun']);
    expect(after.aura).toBe(run.aura);
  });

  it('神宫寺其方 · 雾气弥漫：为敌方添加 1 层雾气；达到 22 层直接获得战斗胜利；每回合 1 次', () => {
    const run = freshBattle({ heroId: 'hero_kihou', aura: 5000 });
    expect(run.battle!.fogEnemy).toBe(0);
    const after = act(run, { type: 'USE_HERO_SKILL' });
    expect(after.battle!.fogEnemy).toBe(1);
    expect(after.battle!.heroSkillUsed).toBe(true);
    expect(getTourHeroSkillError(after, after.battle!)).toContain('已经使用过');

    const near = freshBattle({ heroId: 'hero_kihou', aura: 5000 });
    near.battle!.fogEnemy = 21;
    const won = act(near, { type: 'USE_HERO_SKILL' });
    // 战斗胜利后由 run 统一结算并清空 run.battle
    expect(won.battle).toBeNull();
    expect(won.result).toBeNull();
    expect(won.phase).not.toBe('result');
  });
});

describe('巡演战斗：登场 / 交接 / 谢幕 / 速演 / 休止 / 切换', () => {
  it('常规登场占据每回合 1 次额度；交接 1 将 1 名友方送入后台，不触发谢幕', () => {
    const run = freshBattle({ hand: ['purple_standin_shizuku'], aura: 5000 });
    putUnit(run, 0, makeUnit('u1', 'blue_harmony_cheng', false, 'defense'));
    // 未提供交接对象 → 报错
    expect(getTourSummonError(run, run.battle!, 'h0', 0, 'attack', [])).toContain('交接');
    const after = act(run, { type: 'SUMMON', handUid: 'h0', slot: 0, position: 'attack', relayUids: ['u1'] });
    const b = after.battle!;
    expect(b.units[0]!.uid).toBe('h0');
    expect(b.backstage.map((c) => c.cardId)).toEqual(['blue_harmony_cheng']);
    // 只触发替角·雫自己的「登场：抽 1 张牌，气场回复 500 点」；和声·澄 被送入后台不触发谢幕（否则还会再抽 1）
    expect(b.hand).toHaveLength(1);
    expect(b.discard).toHaveLength(0);
    expect(after.aura).toBe(5500);
    // 本回合常规登场已用尽
    expect(getTourSummonError(after, b, b.hand[0].uid, 1, 'attack')).toContain('常规登场次数');
  });

  it('谢幕：被战斗破坏时触发（抽 1 + 回复 500）', () => {
    const run = freshBattle({ aura: 5000, deck: Array.from({ length: 10 }, () => 'basic_haruchun') });
    putUnit(run, 0, makeUnit('u1', 'blue_harmony_cheng', false, 'attack'));
    const mid = act(run, { type: 'END_TURN' });
    const after = act(mid, { type: 'RESOLVE_INTERCEPT', unitUid: 'u1' });
    expect(after.aura).toBe(4500);
    expect(after.battle!.hand).toHaveLength(6); // 谢幕抽 1 + 下回合开始抽 5
  });

  it('速演：登场当回合即可攻击；普通角色登场当回合休止（不可攻击 / 切换）', () => {
    const run = freshBattle({ hand: ['yellow_dancer_aoi'], deck: Array.from({ length: 8 }, () => 'basic_haruchun') });
    const after = act(run, { type: 'SUMMON', handUid: 'h0', slot: 0, position: 'attack' });
    const b = after.battle!;
    expect(isResting(b, b.units[0]!)).toBe(false);
    const hit = act(after, { type: 'DECLARE_ATTACK', attackerUid: 'h0' });
    expect(hit.battle!.enemy.momentum).toBe(3000 - 1000);

    const run2 = freshBattle({ hand: ['white_trainee_rin'], deck: Array.from({ length: 8 }, () => 'basic_haruchun') });
    const after2 = act(run2, { type: 'SUMMON', handUid: 'h0', slot: 0, position: 'attack' });
    const b2 = after2.battle!;
    expect(isResting(b2, b2.units[0]!)).toBe(true);
    expect(getTourAttackError(after2, b2, 'h0')).toContain('休止');
    expect(getTourChangePositionError(after2, b2, 'h0')).toContain('休止');
    // 下回合解除休止
    const next = endTurnWithIntercept(after2);
    expect(next.battle!.turn).toBe(2);
    expect(next.battle!.units[0]?.uid).toBe('h0');
    expect(isResting(next.battle!, next.battle!.units[0]!)).toBe(false);
  });

  it('切换表示：每回合 1 次；已攻击过的角色本回合不能切换', () => {
    const run = freshBattle({ enemyId: 'enemy_boss_3' });
    putUnit(run, 0, makeUnit('u1', 'white_stage_novice', false, 'defense'));
    const after = act(run, { type: 'CHANGE_POSITION', unitUid: 'u1' });
    expect(after.battle!.units[0]!.position).toBe('attack');
    const twice = tryAct(after, { type: 'CHANGE_POSITION', unitUid: 'u1' });
    expect(twice.ok).toBe(false);
    // 新回合：攻击后不可切换
    const run2 = freshBattle({ enemyId: 'enemy_boss_3' });
    putUnit(run2, 0, makeUnit('u2', 'white_stage_novice', false, 'attack'));
    const hit = act(run2, { type: 'DECLARE_ATTACK', attackerUid: 'u2' });
    expect(getTourChangePositionError(hit, hit.battle!, 'u2')).toContain('已攻击过');
  });

  it('守备 → 攻击后可立即攻击（切换不消耗攻击次数）', () => {
    const run = freshBattle({ enemyId: 'enemy_boss_3' });
    putUnit(run, 0, makeUnit('u1', 'white_stage_novice', false, 'defense'));
    const flipped = act(run, { type: 'CHANGE_POSITION', unitUid: 'u1' });
    const hit = act(flipped, { type: 'DECLARE_ATTACK', attackerUid: 'u1' });
    expect(hit.battle!.enemy.momentum).toBe(hit.battle!.enemy.maxMomentum - 1500);
  });

  it('喝彩标记：每枚 +500 舞台能力、上限 3 枚；达到 2 枚触发条件抽牌', () => {
    const run = freshBattle({ hand: ['red_cute_declaration'] });
    putUnit(run, 0, makeUnit('u1', 'white_stage_novice', false, 'attack', { marks: 0 }));
    putUnit(run, 1, makeUnit('u2', 'white_stage_novice', false, 'attack', { marks: 1 }));
    const mid = act(run, { type: 'CAST_SPELL', handUid: 'h0' });
    expect(mid.battle!.pending?.kind).toBe('select_target');
    expect(mid.battle!.pending!.candidates).toEqual(['u1', 'u2']);
    const after = act(mid, { type: 'RESOLVE_PENDING', uid: 'u2' });
    expect(after.battle!.units[1]!.marks).toBe(2);
    expect(after.battle!.hand).toHaveLength(1); // 条件满足：抽 1 张牌
    expect(atkOf(after, after.battle!, after.battle!.units[1]!)).toBe(2500);
    // 已达上限不再增加
    const capped = freshBattle({ hand: ['red_cute_declaration'] });
    putUnit(capped, 0, makeUnit('u1', 'white_stage_novice', false, 'attack', { marks: 3 }));
    expect(getTourSpellError(capped, capped.battle!, 'h0')).toContain('没有可以放置喝彩标记的友方角色');
  });

  it('节目与场地：入场生效、场地替换进弃牌堆；法术位满时不能再放节目', () => {
    const run = freshBattle({
      hand: ['blue_tuning_room', 'white_daylight_theater', 'white_gala_stage', 'white_gala_stage', 'blue_cool_style'],
    });
    const after = act(run, { type: 'CAST_SPELL', handUid: 'h0', slot: 0 });
    expect(after.battle!.programs[0]?.cardId).toBe('blue_tuning_room');
    const after2 = act(after, { type: 'CAST_SPELL', handUid: 'h1' });
    expect(after2.battle!.field?.cardId).toBe('white_daylight_theater');
    const after3 = act(after2, { type: 'CAST_SPELL', handUid: 'h2' });
    expect(after3.battle!.field?.cardId).toBe('white_gala_stage');
    expect(after3.battle!.discard.some((c) => c.cardId === 'white_daylight_theater')).toBe(true);
    // 节目位 1 已占用：指定 slot 0 报错；不指定时自动放入空着的节目位 2
    expect(getTourSpellError(after3, after3.battle!, 'h4', 0)).toContain('已经被占用');
    const after4 = act(after3, { type: 'CAST_SPELL', handUid: 'h4' });
    expect(after4.battle!.programs[1]?.cardId).toBe('blue_cool_style');
    // 晴昼剧场之后已替换掉（不再触发），节日庆典舞台回合结束回复 500
    const run2 = freshBattle({ hand: ['white_daylight_theater'], deck: Array.from({ length: 8 }, () => 'basic_haruchun') });
    const fieldRun = act(run2, { type: 'CAST_SPELL', handUid: 'h0' });
    fieldRun.battle!.hand = [{ uid: 'hc', cardId: 'basic_haruchun', upgraded: false }];
    const summoned = act(fieldRun, { type: 'SUMMON', handUid: 'hc', slot: 0, position: 'defense' });
    expect(summoned.battle!.hand).toHaveLength(1); // 晴昼剧场：守备登场抽 1
  });
  it('巡演 4 节目位：填满 0–3 后第 5 张节目无法施放（与共演同步）', () => {
    let cur = freshBattle({
      hand: ['blue_tuning_room', 'blue_tuning_room', 'blue_tuning_room', 'blue_tuning_room', 'blue_tuning_room'],
    });
    for (let i = 0; i < 4; i += 1) {
      cur = act(cur, { type: 'CAST_SPELL', handUid: `h${i}` });
    }
    expect(cur.battle!.programs).toHaveLength(4);
    expect(cur.battle!.programs.filter((p) => p !== null)).toHaveLength(4);
    expect(cur.battle!.programs.every((p) => p?.cardId === 'blue_tuning_room')).toBe(true);
    expect(getTourSpellError(cur, cur.battle!, 'h4')).toContain('法术位已满（4 格）');
  });

});

describe('巡演战斗：演出道具 / 特调 / 企划案效果', () => {
  it('道具：心形便当盒 / 幸运发卡 / 降噪耳返 / 荧光棒收纳箱 / 应援毛巾 / 校音器', () => {
    const run = baseRun();
    run.items = [
      'item_heart_bento',
      'item_lucky_clip',
      'item_noise_earphone',
      'item_stick_box',
      'item_support_towel',
      'item_tuner',
    ];
    run.plans = [];
    run.stats = { vo: 0, da: 0, vi: 0 };
    const b = createTourBattle(run, 'enemy_warmup_band', 'performance');
    run.battle = b;
    // 心形便当盒 1 层 + 幸运发卡额外 +1 层
    expect(b.goodMood).toBe(2);
    expect(b.enemy.weakLayers).toBe(1);
    expect(b.hand.filter((c) => c.cardId === 'special_stick')).toHaveLength(1);
    expect(b.hand).toHaveLength(6); // 起手 5（便当盒 +1）+ 荧光棒
    // 校音器：第一回合舞台经验 +500（战斗开始调度后第 1 回合）
    b.turn = 1;
    const u = makeUnit('u1', 'basic_haruchun', false, 'attack');
    expect(defOf(run, b, u)).toBe(1500);
    b.turn = 2;
    expect(defOf(run, b, u)).toBe(1000);
    // 应援毛巾：战斗第一次常规登场的角色获得 1 枚喝彩标记
    run.battle = b;
    b.stage = 'player';
    b.turn = 1;
    b.goodMood = 0;
    b.summonsLeft = 1;
    b.units = [null, null, null, null];
    b.hand = [{ uid: 'hx', cardId: 'basic_haruchun', upgraded: false }];
    b.deck = Array.from({ length: 8 }, (_, i) => ({ uid: `k${i}`, cardId: 'basic_haruchun', upgraded: false }));
    const err = applyBattleAction(run, { type: 'SUMMON', handUid: 'hx', slot: 0, position: 'defense' });
    expect(err).toBeNull();
    expect(b.units[0]!.marks).toBe(1);
  });

  it('道具：后台笔记（首次己方角色被破坏抽 1）；节拍器（每回合首次攻击 +500）', () => {
    const run = freshBattle({ items: ['item_backstage_notes', 'item_metronome'], aura: 8000 });
    putUnit(run, 0, makeUnit('u1', 'white_stage_novice', false, 'attack'));
    putUnit(run, 1, makeUnit('u2', 'white_stage_novice', false, 'attack'));
    // 节拍器：本回合首次攻击宣言 +500（1500 → 2000）
    const hit = act(run, { type: 'DECLARE_ATTACK', attackerUid: 'u1' });
    expect(hit.battle!.enemy.momentum).toBe(3000 - 2000);
    const hit2 = act(hit, { type: 'DECLARE_ATTACK', attackerUid: 'u2' });
    // 第二击不再加 500（1500 伤害击破剩余 1000 声势）→ 进入奖励阶段
    expect(hit2.phase).toBe('offer');
    expect(hit2.battle).toBeNull();
    // 后台笔记：被破坏时抽 1（基础声乐守备 1000 挡不住 1500）
    const run2 = freshBattle({ items: ['item_backstage_notes'], aura: 5000, deck: Array.from({ length: 8 }, () => 'basic_haruchun') });
    putUnit(run2, 0, makeUnit('u1', 'basic_haruchun', false, 'defense'));
    const mid = act(run2, { type: 'END_TURN' });
    const after = act(mid, { type: 'RESOLVE_INTERCEPT', unitUid: 'u1' });
    expect(after.battle!.hand).toHaveLength(6); // 后台笔记抽 1 + 下回合开始抽 5
    expect(after.aura).toBe(5500); // 后台笔记：抽 1 并回复 500 点气场
  });

  it('特调：能量饮料（额外常规登场）/ 薄荷糖（抽 2）/ 蜂蜜柠檬水（回复 1000）', () => {
    const run = freshBattle({
      hand: ['basic_haruchun'],
      deck: Array.from({ length: 8 }, () => 'basic_haruchun'),
      aura: 3000,
    });
    run.drinks = ['drink_energy', 'drink_mint', 'drink_honey_lemon'];
    const after1 = act(run, { type: 'USE_DRINK', index: 0 });
    expect(after1.battle!.summonsLeft).toBe(2);
    const after2 = act(after1, { type: 'USE_DRINK', index: 0 }); // 薄荷糖（索引 0 已变为薄荷糖）
    expect(after2.battle!.hand).toHaveLength(3); // 原 1 张 + 抽 2
    const after3 = act(after2, { type: 'USE_DRINK', index: 0 }); // 蜂蜜柠檬水
    expect(after3.aura).toBe(4000);
    expect(after3.drinks).toHaveLength(0);
    // 敌方行动中不能插入特调
    putUnit(after3, 0, makeUnit('u9', 'blue_harmony_cheng', false, 'defense'));
    const mid = act(after3, { type: 'END_TURN' });
    expect(mid.battle!.pending?.kind).toBe('intercept');
    const blocked = tryAct(mid, { type: 'USE_DRINK', index: 0 });
    expect(blocked.ok).toBe(false);
  });

  it('企划案：流量优先开场高扬 +1；综艺曝光起手 +1 且敌方声势 +10%', () => {
    const run = baseRun();
    run.items = [];
    run.plans = ['plan_traffic'];
    run.stats = { vo: 0, da: 0, vi: 0 };
    const b = createTourBattle(run, 'enemy_warmup_band', 'performance');
    expect(b.goodMood).toBe(1);
    expect(b.hand).toHaveLength(4);

    const run2 = baseRun();
    run2.items = [];
    run2.plans = ['plan_variety'];
    run2.stats = { vo: 0, da: 0, vi: 0 };
    const b2 = createTourBattle(run2, 'enemy_warmup_band', 'performance');
    expect(b2.hand).toHaveLength(5);
    expect(b2.enemy.maxMomentum).toBe(3300);
  });
});

describe('巡演战斗：关键词「快闪」与荧光棒', () => {
  it('荧光棒 Token 带聚光与快闪：当回合与下回合开始仍在场，于下个我方回合结束时离场消失', () => {
    const run = freshBattle({
      hand: ['yellow_stick_sea'],
      enemyId: 'enemy_warmup_band',
      deck: Array.from({ length: 20 }, () => 'basic_haruchun'),
    });
    // 让敌人前两回合使用干扰意图（避免压力把荧光棒作为聚光迎击者破坏）
    run.battle!.enemy.intentIndex = 1;
    const afterSkill = act(run, { type: 'CAST_SPELL', handUid: 'h0' });
    const token = afterSkill.battle!.units[0]!;
    expect(token.name).toBe('荧光棒');
    expect(token.keywords).toEqual(expect.arrayContaining(['spotlight', 'flash']));
    expect(token.enteredTurn).toBe(1);

    // 第 1 回合结束（同一回合）：仍留场 → 第 2 回合开始
    const turn2 = act(afterSkill, { type: 'END_TURN' });
    expect(turn2.battle!.turn).toBe(2);
    expect(turn2.battle!.units[0]?.name).toBe('荧光棒');

    // 第 2 回合结束（登场的下个我方回合结束时）：快闪离场消失
    turn2.battle!.enemy.intentIndex = 1;
    const turn3 = act(turn2, { type: 'END_TURN' });
    expect(turn3.battle!.turn).toBe(3);
    expect(turn3.battle!.units[0]).toBeNull();
    expect(turn3.battle!.discard.some((c) => c.cardId === 'token_stick')).toBe(false);
    expect(turn3.battle!.backstage.some((c) => c.cardId === 'token_stick')).toBe(false);
    expect(turn3.battle!.log.some((l) => l.text.includes('快闪：下个我方回合结束时离场消失'))).toBe(true);
  });

  it('非 Token 快闪角色攻击一次后离场，送入后台（非破坏、不触发谢幕）', () => {
    const run = freshBattle({ deck: Array.from({ length: 10 }, () => 'basic_haruchun') });
    const u = makeUnit('u1', 'white_stage_novice', false, 'attack', {
      keywords: ['flash'],
      enteredTurn: 0,
    });
    putUnit(run, 0, u);
    const after = act(run, { type: 'DECLARE_ATTACK', attackerUid: u.uid });
    expect(after.battle!.enemy.momentum).toBe(3000 - 1500);
    expect(after.battle!.units[0]).toBeNull();
    expect(after.battle!.backstage.some((c) => c.cardId === 'white_stage_novice')).toBe(true);
    expect(after.battle!.discard.some((c) => c.cardId === 'white_stage_novice')).toBe(false);
    const logs = after.battle!.log.map((l) => l.text).join('\n');
    expect(logs).toContain('快闪：攻击后离场，送入后台（非破坏）');
    expect(logs).not.toContain('被战斗破坏');
  });

  it('快闪离场晚于回合结束时效果（应援团长·杏回复 1000 后离场）', () => {
    const run = freshBattle({
      enemyId: 'enemy_warmup_band',
      aura: 5000,
      deck: Array.from({ length: 10 }, () => 'basic_haruchun'),
    });
    run.battle!.enemy.intentIndex = 1; // 干扰，避免压力伤害干扰断言
    // 应援团长·杏带快闪且为上一回合登场（enteredTurn 0），另 1 个角色带 2 枚喝彩标记
    putUnit(run, 0, makeUnit('u1', 'red_cheer_leader', false, 'defense', { keywords: ['flash'], enteredTurn: 0 }));
    putUnit(run, 1, makeUnit('u2', 'white_trainee_rin', false, 'defense', { marks: 2 }));
    const after = act(run, { type: 'END_TURN' });
    expect(after.battle!.turn).toBe(2);
    expect(after.aura).toBe(6000); // 先由回合结束效果回复 1000
    expect(after.battle!.units[0]).toBeNull(); // 快闪离场
    expect(after.battle!.units[1]).not.toBeNull();
    expect(after.battle!.backstage.some((c) => c.cardId === 'red_cheer_leader')).toBe(true);
    const logs = after.battle!.log.map((l) => l.text);
    const healIdx = logs.findIndex((t) => t.includes('应援团长·杏') && !t.includes('快闪'));
    const leaveIdx = logs.findIndex((t) => t.includes('快闪：下个我方回合结束时离场'));
    expect(healIdx).toBeGreaterThanOrEqual(0);
    expect(leaveIdx).toBeGreaterThan(healIdx);
  });
});

describe('巡演战斗：星潮节拍（星见幕间 SR 节目）的「发动」与潮汐指示物', () => {
  it('发动为己方所有节目各添加潮汐指示物（升级 +2）；每回合 1 次；下回合开始按指示物恢复气场', () => {
    const run = freshBattle({ heroId: 'hero_nagisa', hand: ['neutral_tide_rhythm'], aura: 5000 });
    run.battle!.programs[0] = { uid: 'p0', cardId: 'red_ribbon_stage', upgraded: false };
    const casted = act(run, { type: 'CAST_SPELL', handUid: 'h0', slot: 1 });
    const prog = casted.battle!.programs[1]!;
    expect(getTourActivateError(casted, casted.battle!, prog.uid)).toBeNull();
    const mid = act(casted, { type: 'ACTIVATE', sourceUid: prog.uid });
    expect(mid.battle!.programs[0]!.tideCounters).toBe(1);
    expect(mid.battle!.programs[1]!.tideCounters).toBe(1);
    expect(getTourActivateError(mid, mid.battle!, prog.uid)).toContain('已经使用过');
    // 回合结束回 300（5000→5300），下回合开始 2 个潮汐指示物回 200（5300→5500）
    mid.battle!.enemy.intentIndex = 1;
    const next = endTurnWithIntercept(mid);
    expect(next.aura).toBe(5500);

    // 升级面：自身单独在场时发动加 2 个潮汐指示物
    const up = freshBattle({ heroId: 'hero_nagisa', hand: ['neutral_tide_rhythm'], aura: 6000 });
    up.battle!.hand[0].upgraded = true;
    const castUp = act(up, { type: 'CAST_SPELL', handUid: 'h0', slot: 0 });
    const actUp = act(castUp, { type: 'ACTIVATE', sourceUid: castUp.battle!.programs[0]!.uid });
    expect(actUp.battle!.programs[0]!.tideCounters).toBe(2);
  });
});

describe('巡演战斗：神宫寺其方与雾气指示物', () => {
  it('不易的安静夜晚：检索紫色角色卡；神宫寺其方追加雾气；升级面检索后抽 1 张；使用后除外', () => {
    const deck = ['kihou_sakura_path', 'purple_standin_shizuku', 'kihou_fog_moon', ...Array.from({ length: 8 }, () => 'basic_haruchun')];
    const run = freshBattle({ heroId: 'hero_kihou', hand: ['kihou_quiet_night'], deck, aura: 6000 });
    const casted = act(run, { type: 'CAST_SPELL', handUid: 'h0' });
    expect(casted.battle!.banished.map((c) => c.uid)).toEqual(['h0']);
    expect(casted.battle!.discard.some((c) => c.uid === 'h0')).toBe(false);
    expect(casted.battle!.pending?.kind).toBe('select_deck');
    if (casted.battle!.pending?.kind !== 'select_deck') throw new Error('应进入 select_deck');
    expect(casted.battle!.pending.filter).toBe('purpleChar');
    expect(casted.battle!.pending.candidates).toEqual(['k0', 'k1', 'k2']);
    const bad = tryAct(casted, { type: 'RESOLVE_PENDING', uid: 'k3' });
    expect(bad.ok).toBe(false);
    const done = act(casted, { type: 'RESOLVE_PENDING', uid: 'k0' });
    expect(done.battle!.fogEnemy).toBe(2);
    expect(done.battle!.pending).toBeNull();
    expect(done.battle!.hand.map((c) => c.cardId)).toEqual(['kihou_sakura_path']);

    // 非神宫寺其方：不加雾气
    const run2 = freshBattle({ heroId: 'hero_kihou', hand: ['kihou_quiet_night'], deck, aura: 6000 });
    const c2 = act(run2, { type: 'CAST_SPELL', handUid: 'h0' });
    const d2 = act(c2, { type: 'RESOLVE_PENDING', uid: 'k1' });
    expect(d2.battle!.fogEnemy).toBe(0);
    expect(d2.battle!.hand.map((c) => c.cardId)).toEqual(['purple_standin_shizuku']);

    // 升级面：神宫寺其方 +3 雾气，随后抽 1 张（牌库顶 k1）
    const runUp = freshBattle({ heroId: 'hero_kihou', hand: ['kihou_quiet_night'], deck, aura: 6000 });
    runUp.battle!.hand[0].upgraded = true;
    const c3 = act(runUp, { type: 'CAST_SPELL', handUid: 'h0' });
    const d3 = act(c3, { type: 'RESOLVE_PENDING', uid: 'k0' });
    expect(d3.battle!.fogEnemy).toBe(3);
    expect(d3.battle!.hand.map((c) => c.cardId)).toEqual(['kihou_sakura_path', 'purple_standin_shizuku']);
    expect(d3.battle!.banished.map((c) => c.uid)).toEqual(['h0']);
  });

  it('淡出的谢幕：所有友方角色送入后台；每送入 1 个敌方 +1 雾气并回复 200（升级 300）气场', () => {
    const run = freshBattle({ heroId: 'hero_kihou', hand: ['kihou_fading_curtain'], deck: Array.from({ length: 10 }, () => 'basic_haruchun'), aura: 6000, maxAura: 8000 });
    putUnit(run, 0, makeUnit('u1', 'kihou_sakura_path', false, 'defense'));
    putUnit(run, 1, makeUnit('u2', 'white_trainee_rin', false, 'attack'));
    const casted = act(run, { type: 'CAST_SPELL', handUid: 'h0' });
    expect(casted.battle!.units.every((u) => u === null)).toBe(true);
    expect(casted.battle!.backstage.map((c) => c.cardId).sort()).toEqual(['kihou_sakura_path', 'white_trainee_rin'].sort());
    expect(casted.battle!.fogEnemy).toBe(2); // 谢幕不触发，不额外加雾
    expect(casted.aura).toBe(6400);
    expect(casted.battle!.discard.some((c) => c.uid === 'h0')).toBe(true);

    const runUp = freshBattle({ heroId: 'hero_kihou', hand: ['kihou_fading_curtain'], deck: Array.from({ length: 10 }, () => 'basic_haruchun'), aura: 6000, maxAura: 8000 });
    runUp.battle!.hand[0].upgraded = true;
    putUnit(runUp, 0, makeUnit('u1', 'white_trainee_rin', false, 'defense'));
    const up = act(runUp, { type: 'CAST_SPELL', handUid: 'h0' });
    expect(up.battle!.fogEnemy).toBe(1);
    expect(up.aura).toBe(6300);
  });

  it('光雾：将 1 个友方角色送入后台（非破坏），再使敌方获得 2 层破防与 1 层虚弱', () => {
    const run = freshBattle({ heroId: 'hero_kihou', hand: ['kihou_light_fog'], deck: Array.from({ length: 10 }, () => 'basic_haruchun'), aura: 6000 });
    putUnit(run, 0, makeUnit('u1', 'kihou_sakura_path', false, 'defense'));
    putUnit(run, 1, makeUnit('u2', 'white_trainee_rin', false, 'attack'));
    const casted = act(run, { type: 'CAST_SPELL', handUid: 'h0' });
    expect(casted.battle!.pending?.kind).toBe('select_target');
    if (casted.battle!.pending?.kind !== 'select_target') throw new Error('应进入 select_target');
    expect(casted.battle!.pending.candidates).toEqual(['u1', 'u2']);
    const done = act(casted, { type: 'RESOLVE_PENDING', uid: 'u1' });
    expect(done.battle!.pending).toBeNull();
    expect(done.battle!.units[0]).toBeNull();
    expect(done.battle!.backstage.some((c) => c.cardId === 'kihou_sakura_path')).toBe(true);
    expect(done.battle!.fogEnemy).toBe(0); // 非破坏，不触发谢幕
    expect(done.battle!.enemy.breakLayers).toBe(2);
    expect(done.battle!.enemy.weakLayers).toBe(1);
  });

  it('如烟如炫：敌方声势 +1000（可超过上限）并 +1 雾气；升级面 +1500', () => {
    const run = freshBattle({ heroId: 'hero_kihou', hand: ['kihou_like_smoke'], deck: Array.from({ length: 10 }, () => 'basic_haruchun'), aura: 6000 });
    const before = run.battle!.enemy.momentum;
    const after = act(run, { type: 'CAST_SPELL', handUid: 'h0' });
    expect(after.battle!.enemy.momentum).toBe(before + 1000);
    expect(after.battle!.enemy.momentum).toBeGreaterThan(after.battle!.enemy.maxMomentum);
    expect(after.battle!.fogEnemy).toBe(1);

    const runUp = freshBattle({ heroId: 'hero_kihou', hand: ['kihou_like_smoke'], deck: Array.from({ length: 10 }, () => 'basic_haruchun'), aura: 6000 });
    runUp.battle!.hand[0].upgraded = true;
    const b0 = runUp.battle!.enemy.momentum;
    const up = act(runUp, { type: 'CAST_SPELL', handUid: 'h0' });
    expect(up.battle!.enemy.momentum).toBe(b0 + 1500);
    expect(up.battle!.fogEnemy).toBe(1);
  });

  it('雾月-神宫寺其方：登场从卡组与后台检索 1 张记述有「雾气指示物」的卡加入手牌', () => {
    const run = freshBattle({
      heroId: 'hero_kihou',
      hand: ['kihou_fog_moon'],
      deck: ['kihou_like_smoke', 'basic_haruchun', ...Array.from({ length: 6 }, () => 'basic_haruchun')],
      backstage: ['kihou_sakura_path'],
      aura: 6000,
    });
    const upgradedRun = freshBattle({
      heroId: 'hero_kihou',
      hand: ['kihou_fog_moon'],
      deck: ['kihou_like_smoke', ...Array.from({ length: 6 }, () => 'basic_haruchun')],
      backstage: ['kihou_sakura_path'],
      aura: 6000,
    });
    upgradedRun.battle!.hand[0].upgraded = true;
    const summoned = act(run, { type: 'SUMMON', handUid: 'h0', slot: 0, position: 'defense' });
    expect(summoned.battle!.pending?.kind).toBe('select_fog');
    if (summoned.battle!.pending?.kind !== 'select_fog') throw new Error('应进入 select_fog');
    expect([...summoned.battle!.pending.candidates].sort()).toEqual(['bs0', 'k0']);
    const bad = tryAct(summoned, { type: 'RESOLVE_PENDING', uid: 'k1' });
    expect(bad.ok).toBe(false);
    const done = act(summoned, { type: 'RESOLVE_PENDING', uid: 'bs0' });
    expect(done.battle!.pending).toBeNull();
    expect(done.battle!.hand.map((c) => c.cardId)).toEqual(['kihou_sakura_path']);
    expect(done.battle!.backstage).toHaveLength(0);
    expect(done.aura).toBe(6000);

    // 升级面：检索后气场回复 500
    const up = act(upgradedRun, { type: 'SUMMON', handUid: 'h0', slot: 0, position: 'defense' });
    const upDone = act(up, { type: 'RESOLVE_PENDING', uid: 'k0' });
    expect(upDone.battle!.hand.map((c) => c.cardId)).toEqual(['kihou_like_smoke']);
    expect(upDone.aura).toBe(6500);
  });

  it('樱途之上-神宫寺其方：登场与谢幕各为敌方添加 1 层雾气（升级面登场额外回复 500 气场）', () => {
    const run = freshBattle({ heroId: 'hero_kihou', hand: ['kihou_sakura_path'], deck: Array.from({ length: 10 }, () => 'basic_haruchun'), aura: 6000 });
    putUnit(run, 0, makeUnit('u1', 'white_trainee_rin', false, 'defense'));
    const after = act(run, { type: 'SUMMON', handUid: 'h0', slot: 1, position: 'attack', relayUids: ['u1'] });
    expect(after.battle!.fogEnemy).toBe(1); // 登场 +1（交接送后台不触发谢幕）
    expect(after.aura).toBe(6000);
    const runUp = freshBattle({ heroId: 'hero_kihou', hand: ['kihou_sakura_path'], deck: Array.from({ length: 10 }, () => 'basic_haruchun'), aura: 6000 });
    runUp.battle!.hand[0].upgraded = true;
    putUnit(runUp, 0, makeUnit('u1', 'white_trainee_rin', false, 'defense'));
    const up = act(runUp, { type: 'SUMMON', handUid: 'h0', slot: 1, position: 'attack', relayUids: ['u1'] });
    expect(up.battle!.fogEnemy).toBe(1);
    expect(up.aura).toBe(6500);
    // 我望我：谢幕效果包含「+1 雾气」与「按敌方雾气每层回复气场」
    const gaze = tourVariant('kihou_i_gaze', false);
    const deathFx = gaze?.effects.find((e) => e.trigger === 'death');
    expect(deathFx?.ops.map((o) => o.k)).toEqual(['addFogEnemy', 'healPerEnemyFog']);
  });

  it('雨中人-神宫寺其方：舞台能力 / 舞台经验 = 双方雾气指示物总和 × 300（升级面 × 400）', () => {
    const run = freshBattle({ heroId: 'hero_kihou', deck: Array.from({ length: 10 }, () => 'basic_haruchun'), aura: 6000 });
    const rain = putUnit(run, 0, makeUnit('u1', 'kihou_person_in_rain', false, 'attack'));
    expect(atkOf(run, run.battle!, rain)).toBe(0);
    expect(defOf(run, run.battle!, rain)).toBe(0);
    run.battle!.fogEnemy = 3;
    run.battle!.fogPlayer = 1;
    expect(atkOf(run, run.battle!, rain)).toBe(1200);
    expect(defOf(run, run.battle!, rain)).toBe(1200);
    rain.marks = 2;
    rain.atkMod = 1000;
    expect(atkOf(run, run.battle!, rain)).toBe(1200); // 始终等于公式值，无视标记 / 加成

    const runUp = freshBattle({ heroId: 'hero_kihou', deck: Array.from({ length: 10 }, () => 'basic_haruchun'), aura: 6000 });
    const rainUp = putUnit(runUp, 0, makeUnit('u1', 'kihou_person_in_rain', true, 'attack'));
    runUp.battle!.fogEnemy = 2;
    expect(atkOf(runUp, runUp.battle!, rainUp)).toBe(800);
    expect(defOf(runUp, runUp.battle!, rainUp)).toBe(800);
  });

  it('雾气达到 22 层时由卡牌效果同样可直接获得巡演战斗胜利', () => {
    const run = freshBattle({ heroId: 'hero_kihou', hand: ['kihou_like_smoke'], deck: Array.from({ length: 10 }, () => 'basic_haruchun'), aura: 6000 });
    run.battle!.fogEnemy = 21;
    const after = act(run, { type: 'CAST_SPELL', handUid: 'h0' });
    expect(after.battle).toBeNull(); // 直接胜利后战斗结算并清空
    expect(after.result).toBeNull();
    expect(after.phase).not.toBe('result');
  });
});


describe('巡演战斗：天隙凛音与休止体系', () => {
  it('暴雨狂雷-天隙凛音：交接 1 · 迷人 · 聚光；登场使所有未休止的友方角色进入休止', () => {
    const run = freshBattle({ heroId: 'hero_rinne', hand: ['rinne_storm_thunder'], deck: Array.from({ length: 10 }, () => 'basic_haruchun') });
    putUnit(run, 0, makeUnit('u1', 'white_trainee_rin', false, 'attack')); // 交接素材
    putUnit(run, 2, makeUnit('u2', 'white_trainee_rin', false, 'attack', { enteredTurn: 0 })); // 未休止 → 将休止
    const after = act(run, { type: 'SUMMON', handUid: 'h0', slot: 1, position: 'attack', relayUids: ['u1'] });
    const b = after.battle!;
    expect(b.units[1]!.cardId).toBe('rinne_storm_thunder');
    expect(b.units[1]!.keywords).toEqual(expect.arrayContaining(['charm', 'spotlight']));
    expect(b.units[2]!.disabledUntilTurn).toBe(3); // b.turn 1 + 2
    expect(isResting(b, b.units[2]!)).toBe(true);
    expect(b.backstage.some((c) => c.uid === 'u1')).toBe(true);
    expect(b.log.some((l) => l.text.includes('暴雨狂雷') && l.text.includes('进入休止状态'))).toBe(true);
  });

  it('电子节拍：抽等同于己方场上休止角色数量的卡；升级面额外抽 1 张', () => {
    const run = freshBattle({ heroId: 'hero_rinne', hand: ['rinne_electro_beat'], deck: Array.from({ length: 6 }, () => 'basic_haruchun') });
    putUnit(run, 0, makeUnit('u1', 'white_trainee_rin', false, 'attack', { enteredTurn: 1 })); // 休止
    putUnit(run, 1, makeUnit('u2', 'white_trainee_rin', false, 'attack', { disabledUntilTurn: 2 })); // 休止
    putUnit(run, 2, makeUnit('u3', 'white_trainee_rin', false, 'attack', { enteredTurn: 0 })); // 未休止
    const after = act(run, { type: 'CAST_SPELL', handUid: 'h0' });
    expect(after.battle!.hand).toHaveLength(2);
    expect(after.battle!.deck).toHaveLength(4);

    const runUp = freshBattle({ heroId: 'hero_rinne', hand: ['rinne_electro_beat'], deck: Array.from({ length: 6 }, () => 'basic_haruchun') });
    runUp.battle!.hand[0].upgraded = true;
    putUnit(runUp, 0, makeUnit('u1', 'white_trainee_rin', false, 'attack', { enteredTurn: 1 }));
    putUnit(runUp, 1, makeUnit('u2', 'white_trainee_rin', false, 'attack', { disabledUntilTurn: 2 }));
    const up = act(runUp, { type: 'CAST_SPELL', handUid: 'h0' });
    expect(up.battle!.hand).toHaveLength(3);
    expect(up.battle!.deck).toHaveLength(3);
  });

  it('归家-天隙凛音：一直处于休止；发动创建拥有快闪与聚光、攻防与自身当前数值相同的替身', () => {
    const run = freshBattle({ heroId: 'hero_rinne', deck: Array.from({ length: 10 }, () => 'basic_haruchun') });
    const home = putUnit(run, 0, makeUnit('u1', 'rinne_homecoming', false, 'defense', { enteredTurn: 0 }));
    home.atkMod += 200;
    home.defMod += 100;
    expect(isResting(run.battle!, home)).toBe(true); // 非登场回合仍休止
    const after = act(run, { type: 'ACTIVATE', sourceUid: 'u1' });
    const b = after.battle!;
    const tokenUnit = b.units[1]!;
    expect(tokenUnit.isToken).toBe(true);
    expect(tokenUnit.name).toBe('替身');
    expect(tokenUnit.baseAtk).toBe(700); // 500 + 200
    expect(tokenUnit.baseDef).toBe(1600); // 1500 + 100（巡演面归家为 500/1500）
    expect(tokenUnit.keywords).toEqual(expect.arrayContaining(['flash', 'spotlight']));
    expect(tokenUnit.position).toBe('defense');
    expect(getTourActivateError(after, b, 'u1')).toContain('已经使用过');

    // 满场时不能发动
    const full = freshBattle({ heroId: 'hero_rinne', deck: Array.from({ length: 10 }, () => 'basic_haruchun') });
    putUnit(full, 0, makeUnit('u1', 'rinne_homecoming', false, 'defense'));
    for (let i = 1; i < 4; i++) putUnit(full, i, makeUnit(`f${i}`, 'white_trainee_rin', false, 'defense'));
    expect(getTourActivateError(full, full.battle!, 'u1')).toContain('角色位已满');
  });

  it('课无忧：使 1 个友方角色休止并 +200/+300；若原本已休止则改为 +400/+600（升级面 +300/+400 或 +500/+700）', () => {
    const run = freshBattle({ heroId: 'hero_rinne', hand: ['rinne_no_homework'], deck: Array.from({ length: 10 }, () => 'basic_haruchun') });
    putUnit(run, 0, makeUnit('u1', 'white_trainee_rin', false, 'attack', { enteredTurn: 0 })); // 未休止
    putUnit(run, 1, makeUnit('u2', 'white_trainee_rin', false, 'attack', { disabledUntilTurn: 2 })); // 已休止
    const mid = act(run, { type: 'CAST_SPELL', handUid: 'h0' });
    expect(mid.battle!.pending?.kind).toBe('select_target');
    if (mid.battle!.pending?.kind !== 'select_target') throw new Error('应进入 select_target');
    expect([...mid.battle!.pending.candidates].sort()).toEqual(['u1', 'u2']);
    const done = act(mid, { type: 'RESOLVE_PENDING', uid: 'u1' });
    const u1 = done.battle!.units[0]!;
    expect(u1.disabledUntilTurn).toBe(3); // b.turn 1 + 2
    expect(isResting(done.battle!, u1)).toBe(true);
    expect(atkOf(done, done.battle!, u1)).toBe(1700); // 1500 + 200（white_trainee_rin 巡演面 1500/1500）
    expect(defOf(done, done.battle!, u1)).toBe(1800);

    // 已休止：+400/+600
    const run2 = freshBattle({ heroId: 'hero_rinne', hand: ['rinne_no_homework'], deck: Array.from({ length: 10 }, () => 'basic_haruchun') });
    putUnit(run2, 0, makeUnit('u1', 'white_trainee_rin', false, 'attack', { enteredTurn: 0, disabledUntilTurn: 2 }));
    const only = act(run2, { type: 'CAST_SPELL', handUid: 'h0' }); // 只有 1 个目标，自动结算
    const autoU1 = only.battle!.units[0]!;
    expect(atkOf(only, only.battle!, autoU1)).toBe(1900);
    expect(defOf(only, only.battle!, autoU1)).toBe(2100);
    expect(autoU1.disabledUntilTurn).toBe(2);

    // 升级面：未休止 +300/+400，已休止 +500/+700
    const runUp = freshBattle({ heroId: 'hero_rinne', hand: ['rinne_no_homework'], deck: Array.from({ length: 10 }, () => 'basic_haruchun') });
    runUp.battle!.hand[0].upgraded = true;
    putUnit(runUp, 0, makeUnit('u1', 'white_trainee_rin', false, 'attack', { enteredTurn: 0 }));
    const up = act(runUp, { type: 'CAST_SPELL', handUid: 'h0' });
    expect(atkOf(up, up.battle!, up.battle!.units[0]!)).toBe(1800);
    expect(defOf(up, up.battle!, up.battle!.units[0]!)).toBe(1900);
  });

  it('雷鸣余韵：发动检索黄色角色卡，按己方场上休止数 × 200 选择能力 / 经验加成（升级面 × 300），加成于登场时生效', () => {
    const run = freshBattle({
      heroId: 'hero_rinne',
      hand: ['rinne_thunder_echo'],
      deck: ['red_sweet_singer', 'yellow_step_dancer', ...Array.from({ length: 10 }, () => 'basic_haruchun')],
    });
    putUnit(run, 0, makeUnit('u1', 'white_trainee_rin', false, 'defense', { enteredTurn: 1 })); // 休止
    putUnit(run, 1, makeUnit('u2', 'white_trainee_rin', false, 'defense', { disabledUntilTurn: 2 })); // 休止
    const cast = act(run, { type: 'CAST_SPELL', handUid: 'h0', slot: 0 });
    expect(cast.battle!.programs[0]?.cardId).toBe('rinne_thunder_echo');
    const mid = act(cast, { type: 'ACTIVATE', sourceUid: 'h0' });
    expect(mid.battle!.pending?.kind).toBe('select_deck');
    if (mid.battle!.pending?.kind !== 'select_deck') throw new Error('应进入 select_deck');
    expect(mid.battle!.pending.filter).toBe('yellowChar');
    expect(mid.battle!.pending.candidates).toEqual(['k1']);
    const choose = act(mid, { type: 'RESOLVE_PENDING', uid: 'k1' });
    expect(choose.battle!.pending?.kind).toBe('select_stat');
    if (choose.battle!.pending?.kind !== 'select_stat') throw new Error('应进入 select_stat');
    expect(choose.battle!.pending.candidates).toEqual(['atk', 'def']);
    expect(choose.battle!.pending.buffPerResting).toBe(200);
    const done = act(choose, { type: 'RESOLVE_PENDING', uid: 'atk' });
    const card = done.battle!.hand.find((c) => c.uid === 'k1')!;
    expect(card.bonusAtk).toBe(400); // 2 个休止 × 200
    expect(getTourActivateError(done, done.battle!, 'h0')).toContain('已经使用过');
    // 登场时生效：跃动舞者·小步 巡演面 1000/1000 → 舞台能力 1400
    const summoned = act(done, { type: 'SUMMON', handUid: 'k1', slot: 2, position: 'attack' });
    expect(summoned.battle!.units[2]!.baseAtk).toBe(1400);
    expect(summoned.battle!.units[2]!.baseDef).toBe(1000);

    // 选择舞台经验加成 + 升级面 × 300
    const runDef = freshBattle({
      heroId: 'hero_rinne',
      hand: ['rinne_thunder_echo'],
      deck: ['yellow_step_dancer', ...Array.from({ length: 10 }, () => 'basic_haruchun')],
    });
    runDef.battle!.hand[0].upgraded = true;
    putUnit(runDef, 0, makeUnit('u1', 'white_trainee_rin', false, 'defense', { enteredTurn: 1 }));
    const c2 = act(runDef, { type: 'CAST_SPELL', handUid: 'h0', slot: 0 });
    const m2 = act(c2, { type: 'ACTIVATE', sourceUid: 'h0' });
    const choose2 = act(m2, { type: 'RESOLVE_PENDING', uid: 'k0' });
    const done2 = act(choose2, { type: 'RESOLVE_PENDING', uid: 'def' });
    expect(done2.battle!.hand.find((c) => c.uid === 'k0')!.bonusDef).toBe(300);

    // 卡组没有黄色角色卡时不能发动
    const none = freshBattle({ heroId: 'hero_rinne', hand: ['rinne_thunder_echo'], deck: ['red_sweet_singer'] });
    const c3 = act(none, { type: 'CAST_SPELL', handUid: 'h0', slot: 0 });
    expect(getTourActivateError(c3, c3.battle!, 'h0')).toContain('黄色角色卡');
  });

  it('梦中舞台：每个回合结束时使己方场上所有休止角色获得 +200/+200（升级面 +300/+300）', () => {
    const run = freshBattle({ hand: ['rinne_dream_stage'], deck: Array.from({ length: 10 }, () => 'basic_haruchun') });
    putUnit(run, 0, makeUnit('u1', 'white_trainee_rin', false, 'attack', { enteredTurn: 1 })); // 休止
    putUnit(run, 1, makeUnit('u2', 'white_trainee_rin', false, 'attack', { enteredTurn: 0 })); // 未休止
    putUnit(run, 2, makeUnit('u3', 'rinne_homecoming', false, 'defense', { enteredTurn: 0 })); // 一直休止
    const cast = act(run, { type: 'CAST_SPELL', handUid: 'h0' });
    cast.battle!.enemy.intentIndex = 1;
    const after = act(cast, { type: 'END_TURN' });
    const b = after.battle!;
    expect(atkOf(after, b, b.units[0]!)).toBe(1700);
    expect(defOf(after, b, b.units[0]!)).toBe(1700);
    expect(atkOf(after, b, b.units[1]!)).toBe(1500);
    expect(atkOf(after, b, b.units[2]!)).toBe(700);
    expect(defOf(after, b, b.units[2]!)).toBe(1700);

    const runUp = freshBattle({ hand: ['rinne_dream_stage'], deck: Array.from({ length: 10 }, () => 'basic_haruchun') });
    runUp.battle!.hand[0].upgraded = true;
    putUnit(runUp, 0, makeUnit('u1', 'white_trainee_rin', false, 'attack', { enteredTurn: 1 }));
    const c2 = act(runUp, { type: 'CAST_SPELL', handUid: 'h0' });
    c2.battle!.enemy.intentIndex = 1;
    const a2 = act(c2, { type: 'END_TURN' });
    expect(atkOf(a2, a2.battle!, a2.battle!.units[0]!)).toBe(1800);
    expect(defOf(a2, a2.battle!, a2.battle!.units[0]!)).toBe(1800);
  });

  it('迅雷疾行-天隙凛音：登场 / 谢幕抽 1；角色卡下次登场获得快闪与速演，已有对应关键词则每个改为气场 +200（可超上限）', () => {
    const run = freshBattle({
      heroId: 'hero_rinne',
      hand: ['rinne_swift_thunder'],
      deck: ['white_trainee_rin', 'white_trainee_rin', ...Array.from({ length: 10 }, () => 'basic_haruchun')],
    });
    const after = act(run, { type: 'SUMMON', handUid: 'h0', slot: 0, position: 'attack' });
    expect(after.battle!.hand.map((c) => c.cardId)).toEqual(['white_trainee_rin']);
    expect(after.battle!.hand[0].grantKeywords).toEqual(expect.arrayContaining(['flash', 'haste']));
    after.battle!.summonsLeft = 1; // 单独验证被赋予关键词的下一张角色卡登场
    const summoned = act(after, { type: 'SUMMON', handUid: 'k0', slot: 1, position: 'attack' });
    expect(summoned.battle!.units[1]!.keywords).toEqual(expect.arrayContaining(['flash', 'haste']));

    // 原本已有速演：改为气场 +200（可超过上限），只补授快闪
    const runHaste = freshBattle({
      heroId: 'hero_rinne',
      aura: 8000,
      hand: ['rinne_swift_thunder'],
      deck: ['yellow_step_dancer', ...Array.from({ length: 10 }, () => 'basic_haruchun')],
    });
    const h = act(runHaste, { type: 'SUMMON', handUid: 'h0', slot: 0, position: 'attack' });
    expect(h.aura).toBe(8200);
    expect(h.battle!.hand.find((c) => c.cardId === 'yellow_step_dancer')!.grantKeywords).toEqual(['flash']);

    // 谢幕：被敌方压力破坏时同样触发抽牌与气质提升
    const runDeath = freshBattle({
      heroId: 'hero_rinne',
      aura: 8000,
      enemyId: 'enemy_warmup_band',
      deck: ['yellow_step_dancer', ...Array.from({ length: 10 }, () => 'basic_haruchun')],
    });
    putUnit(runDeath, 0, makeUnit('u1', 'rinne_swift_thunder', false, 'defense'));
    runDeath.battle!.enemy.intentIndex = 2; // 压力 2000 > 舞台经验 1500
    const end = act(runDeath, { type: 'END_TURN' });
    const intercepted = act(end, { type: 'RESOLVE_INTERCEPT', unitUid: 'u1' });
    expect(intercepted.battle!.turn).toBe(2);
    expect(intercepted.battle!.units[0]).toBeNull();
    expect(intercepted.aura).toBe(8200);
    const gained = intercepted.battle!.hand.find((c) => c.cardId === 'yellow_step_dancer');
    expect(gained?.grantKeywords).toEqual(['flash']);
  });

  it('一闪雷鸣-天隙凛音：发动减少敌方 200 × 己方场上休止角色数量 的气场（升级面 × 300）；无休止角色不可发动', () => {
    const run = freshBattle({ heroId: 'hero_rinne', aura: 8000, deck: Array.from({ length: 10 }, () => 'basic_haruchun') });
    putUnit(run, 0, makeUnit('u1', 'rinne_flash_thunder', false, 'defense', { enteredTurn: 1 })); // 休止
    putUnit(run, 1, makeUnit('u2', 'white_trainee_rin', false, 'defense', { disabledUntilTurn: 2 })); // 休止
    putUnit(run, 2, makeUnit('u3', 'white_trainee_rin', false, 'defense', { enteredTurn: 0 })); // 未休止
    const after = act(run, { type: 'ACTIVATE', sourceUid: 'u1' });
    expect(after.aura).toBe(8000 - 400);
    expect(getTourActivateError(after, after.battle!, 'u1')).toContain('已经使用过');

    const up = freshBattle({ heroId: 'hero_rinne', aura: 8000, deck: Array.from({ length: 10 }, () => 'basic_haruchun') });
    putUnit(up, 0, makeUnit('u1', 'rinne_flash_thunder', true, 'defense', { enteredTurn: 1 }));
    putUnit(up, 1, makeUnit('u2', 'white_trainee_rin', false, 'defense', { enteredTurn: 1 }));
    const done = act(up, { type: 'ACTIVATE', sourceUid: 'u1' });
    expect(done.aura).toBe(8000 - 600);

    const none = freshBattle({ heroId: 'hero_rinne', deck: Array.from({ length: 10 }, () => 'basic_haruchun') });
    putUnit(none, 0, makeUnit('u1', 'rinne_flash_thunder', false, 'defense', { enteredTurn: 0 }));
    expect(getTourActivateError(none, none.battle!, 'u1')).toContain('没有休止中的角色');
  });
});


describe('巡演战斗：中立新一批（unsettled weather / 休止互动 / 休眠）', () => {
  it('不想起床：休止 1 个未休止的友方角色并 +200/+200；从卡组随机加入 1 张同色角色卡并 +200/+200（升级面 +300/+300）', () => {
    const run = freshBattle({
      heroId: 'hero_rinne',
      hand: ['neutral_wake_up'],
      deck: ['white_trainee_rin', 'yellow_step_dancer', ...Array.from({ length: 8 }, () => 'white_rehearsal')],
    });
    const white = putUnit(run, 0, makeUnit('u1', 'white_stage_novice', false, 'attack', { enteredTurn: 0 })); // 1500/500 白色未休止
    putUnit(run, 1, makeUnit('u2', 'white_trainee_rin', false, 'defense', { enteredTurn: 1 })); // 已休止 → 不可选
    const after = act(run, { type: 'CAST_SPELL', handUid: 'h0' });
    const u1 = after.battle!.units[0]!;
    expect(u1.disabledUntilTurn).toBe(3); // b.turn 1 + 2
    expect(isResting(after.battle!, u1)).toBe(true);
    expect(atkOf(after, after.battle!, u1)).toBe(1700); // 1500 + 200
    expect(defOf(after, after.battle!, u1)).toBe(700);
    const drawn = after.battle!.hand.find((c) => c.cardId === 'white_trainee_rin');
    expect(drawn).toBeTruthy();
    expect(drawn).toMatchObject({ bonusAtk: 200, bonusDef: 200 });
    expect(after.battle!.deck.some((c) => c.cardId === 'yellow_step_dancer')).toBe(true);
    expect(white.uid).toBe('u1');

    const up = freshBattle({
      heroId: 'hero_rinne',
      hand: ['neutral_wake_up'],
      deck: ['white_trainee_rin', ...Array.from({ length: 8 }, () => 'white_rehearsal')],
    });
    up.battle!.hand[0].upgraded = true;
    putUnit(up, 0, makeUnit('u1', 'white_stage_novice', false, 'attack', { enteredTurn: 0 }));
    const afterUp = act(up, { type: 'CAST_SPELL', handUid: 'h0' });
    expect(atkOf(afterUp, afterUp.battle!, afterUp.battle!.units[0]!)).toBe(1800); // 1500 + 300
    expect(afterUp.battle!.hand.find((c) => c.cardId === 'white_trainee_rin')?.bonusAtk).toBe(300);
  });

  it('请用清茶：赋予 1 个休止状态的友方角色速演并 +300 舞台能力（升级面 +500）', () => {
    const run = freshBattle({ heroId: 'hero_rinne', hand: ['neutral_clear_tea'], deck: Array.from({ length: 8 }, () => 'basic_haruchun') });
    putUnit(run, 0, makeUnit('u1', 'white_trainee_rin', false, 'defense', { enteredTurn: 1 })); // 休止
    putUnit(run, 1, makeUnit('u2', 'white_trainee_rin', false, 'attack', { enteredTurn: 0 })); // 未休止 → 不可选
    const after = act(run, { type: 'CAST_SPELL', handUid: 'h0' });
    const u1 = after.battle!.units[0]!;
    expect(u1.keywords).toContain('haste');
    expect(atkOf(after, after.battle!, u1)).toBe(1800); // 1500 + 300
    expect(after.battle!.units[1]!.keywords).not.toContain('haste');

    const up = freshBattle({ heroId: 'hero_rinne', hand: ['neutral_clear_tea'], deck: Array.from({ length: 8 }, () => 'basic_haruchun') });
    up.battle!.hand[0].upgraded = true;
    putUnit(up, 0, makeUnit('u1', 'white_trainee_rin', false, 'defense', { enteredTurn: 1 }));
    const afterUp = act(up, { type: 'CAST_SPELL', handUid: 'h0' });
    expect(atkOf(afterUp, afterUp.battle!, afterUp.battle!.units[0]!)).toBe(2000); // 1500 + 500
  });

  it('事务所闲情：从卡组随机将 1 张 unsettled weather 成员角色卡加入手牌并 +500 舞台经验（升级面 +800）', () => {
    const run = freshBattle({
      heroId: 'hero_rinne',
      hand: ['neutral_agency_leisure'],
      deck: ['white_trainee_rin', 'kihou_fog_moon', 'rinne_swift_thunder', 'basic_haruchun'],
    });
    const after = act(run, { type: 'CAST_SPELL', handUid: 'h0' });
    expect(after.battle!.hand).toHaveLength(1);
    const drawn = after.battle!.hand[0];
    expect(['kihou_fog_moon', 'rinne_swift_thunder']).toContain(drawn.cardId);
    expect(drawn.bonusDef).toBe(500);
    expect(after.battle!.deck.some((c) => c.cardId === 'white_trainee_rin')).toBe(true);
    expect(after.battle!.deck).toHaveLength(3);

    const up = freshBattle({ heroId: 'hero_rinne', hand: ['neutral_agency_leisure'], deck: ['kihou_fog_moon', 'basic_haruchun'] });
    up.battle!.hand[0].upgraded = true;
    const afterUp = act(up, { type: 'CAST_SPELL', handUid: 'h0' });
    expect(afterUp.battle!.hand[0].bonusDef).toBe(800);
  });

  it('学识修行：二选一 —— 直到回合结束友方 +1000 舞台能力 / 随机角色卡 +400/+200（升级面 +1500 或 +600/+400）', () => {
    const run = freshBattle({
      heroId: 'hero_rinne',
      hand: ['neutral_study_practice'],
      deck: ['white_rehearsal', 'red_sweet_singer', 'yellow_step_dancer', ...Array.from({ length: 6 }, () => 'white_rehearsal')],
    });
    putUnit(run, 0, makeUnit('u1', 'white_trainee_rin', false, 'attack', { enteredTurn: 0 }));
    const cast = act(run, { type: 'CAST_SPELL', handUid: 'h0' });
    expect(cast.battle!.pending?.kind).toBe('select_study');
    if (cast.battle!.pending?.kind !== 'select_study') throw new Error('应进入 select_study');
    expect(cast.battle!.pending.candidates).toEqual(['atk', 'draw']);
    const mid = act(cast, { type: 'RESOLVE_PENDING', uid: 'atk' });
    expect(mid.battle!.pending?.kind).toBe('select_target');
    const done = act(mid, { type: 'RESOLVE_PENDING', uid: 'u1' });
    expect(atkOf(done, done.battle!, done.battle!.units[0]!)).toBe(2500); // 1500 + 1000

    // 选择随机角色卡：只会从角色卡中抽取并赋予 +400/+200
    const runDraw = freshBattle({
      heroId: 'hero_rinne',
      hand: ['neutral_study_practice'],
      deck: ['white_rehearsal', 'red_sweet_singer', 'yellow_step_dancer', ...Array.from({ length: 6 }, () => 'white_rehearsal')],
    });
    const c2 = act(runDraw, { type: 'CAST_SPELL', handUid: 'h0' });
    const d2 = act(c2, { type: 'RESOLVE_PENDING', uid: 'draw' });
    expect(d2.battle!.hand).toHaveLength(1);
    const gained = d2.battle!.hand[0];
    expect(['red_sweet_singer', 'yellow_step_dancer']).toContain(gained.cardId);
    expect(gained).toMatchObject({ bonusAtk: 400, bonusDef: 200 });
    expect(d2.battle!.deck.some((c) => c.cardId === 'white_rehearsal')).toBe(true);

    const up = freshBattle({
      heroId: 'hero_rinne',
      hand: ['neutral_study_practice'],
      deck: ['white_rehearsal', 'red_sweet_singer', ...Array.from({ length: 6 }, () => 'white_rehearsal')],
    });
    up.battle!.hand[0].upgraded = true;
    const c3 = act(up, { type: 'CAST_SPELL', handUid: 'h0' });
    const d3 = act(c3, { type: 'RESOLVE_PENDING', uid: 'draw' });
    expect(d3.battle!.hand[0]).toMatchObject({ bonusAtk: 600, bonusDef: 400 });
  });

  it('雾间电弧：发动将 1 个休止友方送后台，二选一：同数值快闪/聚光替补 + 随机角色卡，或随机法术卡 + 1 敌方雾气', () => {
    const run = freshBattle({
      heroId: 'hero_rinne',
      hand: ['neutral_mist_arc'],
      deck: ['white_rehearsal', 'red_sweet_singer', ...Array.from({ length: 8 }, () => 'white_rehearsal')],
    });
    putUnit(run, 0, makeUnit('u1', 'rinne_homecoming', false, 'defense', { enteredTurn: 0 })); // 一直休止 500/1500
    const cast = act(run, { type: 'CAST_SPELL', handUid: 'h0', slot: 0 });
    expect(cast.battle!.programs[0]?.cardId).toBe('neutral_mist_arc');
    const actv = act(cast, { type: 'ACTIVATE', sourceUid: 'h0' });
    expect(actv.battle!.pending?.kind).toBe('select_target');
    if (actv.battle!.pending?.kind !== 'select_target') throw new Error('应进入 select_target');
    expect(actv.battle!.pending.candidates).toEqual(['u1']);
    const mid = act(actv, { type: 'RESOLVE_PENDING', uid: 'u1' });
    expect(mid.battle!.units[0]).toBeNull();
    expect(mid.battle!.backstage.some((c) => c.uid === 'u1')).toBe(true);
    expect(mid.battle!.pending?.kind).toBe('select_arc');
    if (mid.battle!.pending?.kind !== 'select_arc') throw new Error('应进入 select_arc');
    expect(mid.battle!.pending).toMatchObject({ tokenAtk: 500, tokenDef: 1500 });
    const done = act(mid, { type: 'RESOLVE_PENDING', uid: 'token' });
    const tokenUnit = done.battle!.units[0]!;
    expect(tokenUnit.isToken).toBe(true);
    expect(tokenUnit.name).toBe('替补');
    expect(tokenUnit.baseAtk).toBe(500);
    expect(tokenUnit.baseDef).toBe(1500);
    expect(tokenUnit.keywords).toEqual(expect.arrayContaining(['flash', 'spotlight']));
    const handChar = done.battle!.hand.find((c) => c.cardId === 'red_sweet_singer');
    expect(handChar).toBeTruthy();
    expect(done.battle!.deck.some((c) => c.cardId === 'white_rehearsal')).toBe(true);

    // 效果 2：随机法术卡 + 1 点敌方雾气
    const run2 = freshBattle({
      heroId: 'hero_rinne',
      hand: ['neutral_mist_arc'],
      deck: ['red_sweet_singer', 'white_rehearsal', 'yellow_encore_beat', ...Array.from({ length: 6 }, () => 'basic_haruchun')],
    });
    putUnit(run2, 0, makeUnit('u1', 'white_trainee_rin', false, 'defense', { enteredTurn: 1 }));
    const c2 = act(run2, { type: 'CAST_SPELL', handUid: 'h0', slot: 0 });
    const a2 = act(c2, { type: 'ACTIVATE', sourceUid: 'h0' });
    const m2 = act(a2, { type: 'RESOLVE_PENDING', uid: 'u1' });
    const d2 = act(m2, { type: 'RESOLVE_PENDING', uid: 'spell' });
    expect(d2.battle!.fogEnemy).toBe(1);
    expect(d2.battle!.hand).toHaveLength(1);
    expect(['white_rehearsal', 'yellow_encore_beat']).toContain(d2.battle!.hand[0].cardId);
    expect(d2.battle!.units.filter((u) => u?.isToken)).toHaveLength(0);

    // 己方场上没有休止角色时不能发动
    const none = freshBattle({ heroId: 'hero_rinne', hand: ['neutral_mist_arc'], deck: Array.from({ length: 6 }, () => 'basic_haruchun') });
    putUnit(none, 0, makeUnit('u1', 'white_trainee_rin', false, 'attack', { enteredTurn: 0 }));
    const c3 = act(none, { type: 'CAST_SPELL', handUid: 'h0', slot: 0 });
    expect(getTourActivateError(c3, c3.battle!, 'h0')).toContain('没有休止中的角色');
  });

  it('早餐服务：己方气场 +1000（可超过上限）；升级面 +1500', () => {
    const run = freshBattle({ heroId: 'hero_rinne', hand: ['neutral_breakfast_service'], aura: 8000, maxAura: 8000 });
    const after = act(run, { type: 'CAST_SPELL', handUid: 'h0' });
    expect(after.aura).toBe(9000);
    const up = freshBattle({ heroId: 'hero_rinne', hand: ['neutral_breakfast_service'], aura: 8000, maxAura: 8000 });
    up.battle!.hand[0].upgraded = true;
    const a2 = act(up, { type: 'CAST_SPELL', handUid: 'h0' });
    expect(a2.aura).toBe(9500);
  });

  it('甜点时光：每个回合结束时己方气场 +300（可超过上限；升级面 +500）', () => {
    const run = freshBattle({ heroId: 'hero_rinne', hand: ['neutral_dessert_time'], aura: 7000, maxAura: 8000, deck: Array.from({ length: 10 }, () => 'basic_haruchun') });
    const cast = act(run, { type: 'CAST_SPELL', handUid: 'h0' });
    cast.battle!.enemy.intentIndex = 1;
    const after = act(cast, { type: 'END_TURN' });
    expect(after.battle!.turn).toBe(2);
    expect(after.aura).toBe(7300);
    const up = freshBattle({ heroId: 'hero_rinne', hand: ['neutral_dessert_time'], aura: 8000, maxAura: 8000, deck: Array.from({ length: 10 }, () => 'basic_haruchun') });
    up.battle!.hand[0].upgraded = true;
    const c2 = act(up, { type: 'CAST_SPELL', handUid: 'h0' });
    c2.battle!.enemy.intentIndex = 1;
    const a2 = act(c2, { type: 'END_TURN' });
    expect(a2.aura).toBe(8500);
  });

  it('放课后：己方已损失气场每满 1000 抽 1 张（最多 3 张）；升级面每 800 最多 4 张', () => {
    const run = freshBattle({ heroId: 'hero_rinne', hand: ['neutral_after_school'], aura: 5000, maxAura: 8000, deck: Array.from({ length: 8 }, () => 'basic_haruchun') });
    const after = act(run, { type: 'CAST_SPELL', handUid: 'h0' });
    expect(after.battle!.hand).toHaveLength(3);
    expect(after.battle!.deck).toHaveLength(5);
    const calm = freshBattle({ heroId: 'hero_rinne', hand: ['neutral_after_school'], aura: 7500, maxAura: 8000, deck: Array.from({ length: 5 }, () => 'basic_haruchun') });
    const a2 = act(calm, { type: 'CAST_SPELL', handUid: 'h0' });
    expect(a2.battle!.hand).toHaveLength(0);
    expect(a2.battle!.deck).toHaveLength(5);
    const up = freshBattle({ heroId: 'hero_rinne', hand: ['neutral_after_school'], aura: 4800, maxAura: 8000, deck: Array.from({ length: 8 }, () => 'basic_haruchun') });
    up.battle!.hand[0].upgraded = true;
    const a3 = act(up, { type: 'CAST_SPELL', handUid: 'h0' });
    expect(a3.battle!.hand).toHaveLength(4);
    expect(a3.battle!.deck).toHaveLength(4);
  });

  it('朦胧的心跳：休眠 1 —— 发动减少敌方 200×己方休止角色数 + 100×双方雾气总和；休眠 1 个己方回合后方可再次发动', () => {
    const run = freshBattle({
      heroId: 'hero_rinne',
      hand: ['neutral_hazy_heartbeat'],
      enemyId: 'enemy_warmup_band',
      deck: Array.from({ length: 20 }, () => 'basic_haruchun'),
    });
    putUnit(run, 0, makeUnit('u1', 'rinne_homecoming', false, 'defense', { enteredTurn: 0 })); // 一直休止
    putUnit(run, 1, makeUnit('u2', 'white_trainee_rin', false, 'defense', { enteredTurn: 1 })); // 本回合休止
    run.battle!.fogPlayer = 1;
    run.battle!.fogEnemy = 2;
    const cast = act(run, { type: 'CAST_SPELL', handUid: 'h0', slot: 0 });
    expect(cast.battle!.programs[0]?.cardId).toBe('neutral_hazy_heartbeat');
    const fired = act(cast, { type: 'ACTIVATE', sourceUid: 'h0' });
    expect(fired.battle!.enemy.momentum).toBe(3000 - (2 * 200 + 3 * 100)); // 2300
    expect(getTourActivateError(fired, fired.battle!, 'h0')).toContain('已经使用过');

    // 下个己方回合（b.turn 2）：休眠中
    fired.battle!.enemy.intentIndex = 1;
    const turn2 = act(fired, { type: 'END_TURN' });
    expect(turn2.battle!.turn).toBe(2);
    const dormantErr = getTourActivateError(turn2, turn2.battle!, 'h0');
    expect(dormantErr).toContain('休眠中');
    expect(tryAct(turn2, { type: 'ACTIVATE', sourceUid: 'h0' }).ok).toBe(false);

    // 再下一个己方回合（b.turn 3）：休眠结束，可以再次发动
    turn2.battle!.enemy.intentIndex = 1;
    const turn3 = act(turn2, { type: 'END_TURN' });
    expect(turn3.battle!.turn).toBe(3);
    expect(getTourActivateError(turn3, turn3.battle!, 'h0')).toBeNull();
    const fired2 = act(turn3, { type: 'ACTIVATE', sourceUid: 'h0' });
    expect(fired2.battle!.enemy.momentum).toBe(2300 - 500); // 此时仅归家 1 个休止 → 200 + 300

    // 没有休止角色且没有雾气时不能发动
    const none = freshBattle({ heroId: 'hero_rinne', hand: ['neutral_hazy_heartbeat'], deck: Array.from({ length: 8 }, () => 'basic_haruchun') });
    const c2 = act(none, { type: 'CAST_SPELL', handUid: 'h0', slot: 0 });
    expect(getTourActivateError(c2, c2.battle!, 'h0')).toContain('没有休止角色或雾气指示物');
  });
});

describe('巡演战斗：桃 和泉渚与专属 8 卡（喝彩指示物 / 休止交接素材）', () => {
  it('报恩与入职日：从卡组检索名字带「和泉渚」的角色卡加入手牌，再抽 1 张（升级面抽 2 张）', () => {
    for (const upgraded of [false, true]) {
      const run = freshBattle({
        heroId: 'hero_nagisa',
        hand: ['nagisa_thanks_day'],
        deck: ['nagisa_moonlit_pool', 'basic_haruchun', 'staff_rin', 'white_rehearsal'],
      });
      if (upgraded) run.battle!.hand[0].upgraded = true;
      expect(getTourSpellError(run, run.battle!, 'h0')).toBeNull();
      const casted = act(run, { type: 'CAST_SPELL', handUid: 'h0' });
      expect(casted.battle!.pending?.kind).toBe('select_deck');
      expect(casted.battle!.pending!.candidates).toEqual(['k0']);
      const done = act(casted, { type: 'RESOLVE_PENDING', uid: 'k0' });
      expect(done.battle!.pending).toBeNull();
      const names = done.battle!.hand.map((c) => c.cardId);
      expect(names).toContain('nagisa_moonlit_pool');
      expect(names).toHaveLength(upgraded ? 3 : 2);
      expect(done.battle!.discard.some((c) => c.cardId === 'nagisa_thanks_day')).toBe(true);
    }
    const none = freshBattle({ heroId: 'hero_nagisa', hand: ['nagisa_thanks_day'], deck: ['basic_haruchun'] });
    expect(getTourSpellError(none, none.battle!, 'h0')).toContain('没有名字带有「和泉渚」');
  });

  it('厨娘-和泉渚：交接 1 · 2000/500（升级 2500/1000）；登场连续 2 次选择添加喝彩标记或回复气场（可超过上限）', () => {
    expect(tourVariant('nagisa_cook', false)).toMatchObject({ atk: 2000, def: 500 });
    expect(tourVariant('nagisa_cook', true)).toMatchObject({ atk: 2500, def: 1000 });
    const run = freshBattle({
      heroId: 'hero_nagisa',
      hand: ['nagisa_cook'],
      deck: ['basic_haruchun', 'basic_haruchun'],
      aura: 7600,
    });
    putUnit(run, 0, makeUnit('u1', 'white_stage_novice', false, 'attack'));
    const after = act(run, { type: 'SUMMON', handUid: 'h0', slot: 1, position: 'attack', relayUids: ['u1'] });
    const pend = after.battle!.pending;
    expect(pend?.kind).toBe('select_cook');
    if (!pend || pend.kind !== 'select_cook') throw new Error('应进入 select_cook 待选');
    expect(pend.candidates).toEqual(['mark', 'heal']);
    expect(pend.remaining).toBe(2);
    expect(after.battle!.units[1]!.cardId).toBe('nagisa_cook');
    const mid = act(after, { type: 'RESOLVE_PENDING', uid: 'mark' });
    expect(mid.battle!.units[1]!.marks).toBe(1);
    const pend2 = mid.battle!.pending;
    expect(pend2?.kind).toBe('select_cook');
    if (!pend2 || pend2.kind !== 'select_cook') throw new Error('应进入第二次 select_cook 待选');
    expect(pend2.remaining).toBe(1);
    const done = act(mid, { type: 'RESOLVE_PENDING', uid: 'heal' });
    expect(done.battle!.pending).toBeNull();
    expect(done.aura).toBe(8400); // 7600 + 800，可超过上限
    expect(done.battle!.units[1]!.marks).toBe(1);

    const twice = freshBattle({ heroId: 'hero_nagisa', hand: ['nagisa_cook'], deck: ['basic_haruchun'] });
    putUnit(twice, 0, makeUnit('u1', 'white_stage_novice', false, 'attack'));
    const s1 = act(twice, { type: 'SUMMON', handUid: 'h0', slot: 1, position: 'attack', relayUids: ['u1'] });
    const s2 = act(s1, { type: 'RESOLVE_PENDING', uid: 'mark' });
    const s3 = act(s2, { type: 'RESOLVE_PENDING', uid: 'mark' });
    expect(s3.battle!.pending).toBeNull();
    expect(s3.battle!.units[1]!.marks).toBe(2);
  });

  it('回转光流：节目 发动；添加标记，或摘除标记为自身添加喝彩指示物并同步全局 +100/+100（升级面摘除后抽 1）', () => {
    // 摘除分支（基础）
    const run = freshBattle({ heroId: 'hero_nagisa', hand: ['nagisa_turn_light'], deck: ['basic_haruchun', 'basic_haruchun'] });
    putUnit(run, 0, makeUnit('u1', 'white_stage_novice', false, 'attack', { marks: 1 }));
    putUnit(run, 1, makeUnit('u2', 'nagisa_moonlit_pool', false, 'defense'));
    const casted = act(run, { type: 'CAST_SPELL', handUid: 'h0', slot: 0 });
    const progUid = casted.battle!.programs[0]!.uid;
    expect(getTourActivateError(casted, casted.battle!, progUid)).toBeNull();
    const mid = act(casted, { type: 'ACTIVATE', sourceUid: progUid });
    expect(mid.battle!.pending?.kind).toBe('select_turn_light');
    expect(mid.battle!.pending!.candidates).toEqual(['add', 'remove']);
    const mid2 = act(mid, { type: 'RESOLVE_PENDING', uid: 'remove' });
    expect(mid2.battle!.pending?.kind).toBe('select_turn_light_target');
    expect(mid2.battle!.pending!.candidates).toEqual(['u1']);
    const done = act(mid2, { type: 'RESOLVE_PENDING', uid: 'u1' });
    expect(done.battle!.units[0]!.marks).toBe(0);
    expect(done.battle!.programs[0]!.cheerCounters).toBe(1);
    expect(atkOf(done, done.battle!, done.battle!.units[0]!)).toBe(1600);
    expect(defOf(done, done.battle!, done.battle!.units[0]!)).toBe(600);
    expect(atkOf(done, done.battle!, done.battle!.units[1]!)).toBe(1200);
    expect(defOf(done, done.battle!, done.battle!.units[1]!)).toBe(1200);
    expect(getTourActivateError(done, done.battle!, progUid)).toContain('已经使用过');

    // 添加分支 + 升级面摘除抽 1
    const run2 = freshBattle({ heroId: 'hero_nagisa', hand: ['nagisa_turn_light'], deck: ['basic_haruchun', 'basic_haruchun'] });
    putUnit(run2, 0, makeUnit('u1', 'white_stage_novice', false, 'attack'));
    const casted2 = act(run2, { type: 'CAST_SPELL', handUid: 'h0', slot: 0 });
    const midA = act(casted2, { type: 'ACTIVATE', sourceUid: casted2.battle!.programs[0]!.uid });
    expect(midA.battle!.pending!.candidates).toEqual(['add']);
    const midA2 = act(midA, { type: 'RESOLVE_PENDING', uid: 'add' });
    const added = act(midA2, { type: 'RESOLVE_PENDING', uid: 'u1' });
    expect(added.battle!.units[0]!.marks).toBe(1);

    const run3 = freshBattle({ heroId: 'hero_nagisa', hand: ['nagisa_turn_light'], deck: ['basic_haruchun'] });
    run3.battle!.hand[0].upgraded = true;
    putUnit(run3, 0, makeUnit('u1', 'white_stage_novice', false, 'attack', { marks: 1 }));
    const casted3 = act(run3, { type: 'CAST_SPELL', handUid: 'h0', slot: 0 });
    const up1 = act(casted3, { type: 'ACTIVATE', sourceUid: casted3.battle!.programs[0]!.uid });
    const up2 = act(up1, { type: 'RESOLVE_PENDING', uid: 'remove' });
    const up3 = act(up2, { type: 'RESOLVE_PENDING', uid: 'u1' });
    expect(up3.battle!.programs[0]!.cheerCounters).toBe(1);
    expect(up3.battle!.hand.map((c) => c.cardId)).toEqual(['basic_haruchun']);
  });

  it('汇流：检索记述有「喝彩标记」或「喝彩指示物」的法术卡加入手牌（升级面再抽 1）', () => {
    for (const upgraded of [false, true]) {
      const run = freshBattle({
        heroId: 'hero_nagisa',
        hand: ['nagisa_confluence'],
        deck: ['red_cute_declaration', 'red_ribbon_stage', 'basic_haruchun', 'white_rehearsal'],
      });
      if (upgraded) run.battle!.hand[0].upgraded = true;
      expect(getTourSpellError(run, run.battle!, 'h0')).toBeNull();
      const casted = act(run, { type: 'CAST_SPELL', handUid: 'h0' });
      const pend = casted.battle!.pending;
      expect(pend?.kind).toBe('select_deck');
      if (!pend || pend.kind !== 'select_deck') throw new Error('应进入 select_deck 待选');
      expect(pend.filter).toBe('cheerSpell');
      expect([...pend.candidates].sort()).toEqual(['k0', 'k1']);
      const done = act(casted, { type: 'RESOLVE_PENDING', uid: 'k1' });
      const names = done.battle!.hand.map((c) => c.cardId);
      expect(names).toContain('red_ribbon_stage');
      expect(names).toHaveLength(upgraded ? 2 : 1);
    }
    const none = freshBattle({ heroId: 'hero_nagisa', hand: ['nagisa_confluence'], deck: ['basic_haruchun', 'white_rehearsal'] });
    expect(getTourSpellError(none, none.battle!, 'h0')).toContain('没有记述有');
  });

  it('水下舞台-和泉渚：交接 3（2 枚喝彩标记 / 喝彩指示物可代替 1 份素材）；升级面登场获得 2 枚标记；最多 4 枚标记', () => {
    expect(tourVariant('nagisa_underwater_stage', false)).toMatchObject({ atk: 3000, def: 3000, keywords: ['charm'] });
    expect(tourVariant('nagisa_underwater_stage', true)).toMatchObject({ atk: 3500, def: 3500, keywords: ['charm'] });
    for (const upgraded of [false, true]) {
      const run = freshBattle({
        heroId: 'hero_nagisa',
        hand: ['nagisa_underwater_stage'],
        deck: ['basic_haruchun', 'basic_haruchun'],
      });
      if (upgraded) run.battle!.hand[0].upgraded = true;
      putUnit(run, 0, makeUnit('u1', 'white_stage_novice', false, 'attack', { marks: 2 }));
      putUnit(run, 1, makeUnit('u2', 'white_stage_novice', false, 'defense'));
      expect(getTourSummonError(run, run.battle!, 'h0', 2, 'attack', ['u1', 'u2'], 0)).toContain('需要合计 3 份交接素材');
      const done = act(run, {
        type: 'SUMMON',
        handUid: 'h0',
        slot: 2,
        position: 'attack',
        relayUids: ['u1', 'u2'],
        relayCheerSubs: 1,
      });
      expect(done.battle!.units[0]).toBeNull();
      expect(done.battle!.units[1]).toBeNull();
      const unit = done.battle!.units[2]!;
      expect(unit.cardId).toBe('nagisa_underwater_stage');
      expect(unit.keywords).toContain('charm');
      expect(unit.marks).toBe(upgraded ? 2 : 0);
      expect(done.battle!.backstage.filter((c) => c.cardId === 'white_stage_novice')).toHaveLength(2);
    }

    // 没有喝彩素材时不能代替交接
    const poor = freshBattle({ heroId: 'hero_nagisa', hand: ['nagisa_underwater_stage'], deck: ['basic_haruchun'] });
    putUnit(poor, 0, makeUnit('u1', 'white_stage_novice', false, 'attack'));
    putUnit(poor, 1, makeUnit('u2', 'white_stage_novice', false, 'defense'));
    expect(getTourSummonError(poor, poor.battle!, 'h0', 2, 'attack', ['u1', 'u2'], 1)).toContain('喝彩标记与喝彩指示物不足');

    // 也消耗节目法术上的喝彩指示物
    const viaCounter = freshBattle({ heroId: 'hero_nagisa', hand: ['nagisa_underwater_stage', 'red_ribbon_stage'], deck: ['basic_haruchun'] });
    putUnit(viaCounter, 0, makeUnit('u1', 'white_stage_novice', false, 'attack'));
    putUnit(viaCounter, 1, makeUnit('u2', 'white_stage_novice', false, 'defense'));
    const castProg = act(viaCounter, { type: 'CAST_SPELL', handUid: 'h1', slot: 0 });
    castProg.battle!.programs[0]!.cheerCounters = 2;
    const doneCounter = act(castProg, {
      type: 'SUMMON',
      handUid: 'h0',
      slot: 2,
      position: 'attack',
      relayUids: ['u1', 'u2'],
      relayCheerSubs: 1,
    });
    expect(doneCounter.battle!.programs[0]!.cheerCounters).toBe(0);
    expect(doneCounter.battle!.units[2]?.cardId).toBe('nagisa_underwater_stage');

    // 最多 5 枚标记（4 枚时仍可继续放置第 5 枚）
    const five = freshBattle({ heroId: 'hero_nagisa', hand: ['red_cute_declaration', 'red_cute_declaration'], deck: ['basic_haruchun'] });
    putUnit(five, 0, makeUnit('u1', 'nagisa_underwater_stage', false, 'defense', { marks: 3 }));
    const done4 = act(five, { type: 'CAST_SPELL', handUid: 'h0' });
    expect(done4.battle!.pending).toBeNull();
    expect(done4.battle!.units[0]!.marks).toBe(4);
    expect(getTourSpellError(done4, done4.battle!, 'h1')).toBeNull();
    const done5 = act(done4, { type: 'CAST_SPELL', handUid: 'h1' });
    expect(done5.battle!.pending).toBeNull();
    expect(done5.battle!.units[0]!.marks).toBe(5);
    const full = freshBattle({ heroId: 'hero_nagisa', hand: ['red_cute_declaration'] });
    putUnit(full, 0, makeUnit('u1', 'nagisa_underwater_stage', false, 'defense', { marks: 5 }));
    expect(getTourSpellError(full, full.battle!, 'h0')).toContain('没有可以放置喝彩标记');
  });

  it('月下潭-和泉渚：被添加标记额外 +100/+100；喝彩指示物增益翻倍；温柔的相遇回复气场（可超过上限）', () => {
    const run = freshBattle({
      heroId: 'hero_nagisa',
      hand: ['red_cute_declaration', 'red_ribbon_stage', 'nagisa_gentle_meeting'],
      deck: ['basic_haruchun', 'basic_haruchun', 'basic_haruchun', 'basic_haruchun'],
      aura: 7600,
    });
    putUnit(run, 0, makeUnit('u1', 'nagisa_moonlit_pool', false, 'attack'));
    putUnit(run, 1, makeUnit('u2', 'white_stage_novice', false, 'defense'));
    const s1 = act(run, { type: 'CAST_SPELL', handUid: 'h0' });
    const s2 = act(s1, { type: 'RESOLVE_PENDING', uid: 'u1' });
    expect(s2.battle!.units[0]!.marks).toBe(1);
    expect(atkOf(s2, s2.battle!, s2.battle!.units[0]!)).toBe(1600);
    expect(defOf(s2, s2.battle!, s2.battle!.units[0]!)).toBe(1100);

    // 施放节目，再用温柔的相遇放置喝彩指示物
    const s3 = act(s2, { type: 'CAST_SPELL', handUid: 'h1', slot: 0 });
    const progUid = s3.battle!.programs[0]!.uid;
    const s4 = act(s3, { type: 'CAST_SPELL', handUid: 'h2' });
    expect(s4.aura).toBe(8100); // 7600 + 500，可超过上限
    expect(s4.battle!.pending?.kind).toBe('select_program');
    expect(s4.battle!.pending!.candidates).toEqual([progUid]);
    const s5 = act(s4, { type: 'RESOLVE_PENDING', uid: progUid });
    expect(s5.battle!.programs[0]!.cheerCounters).toBe(1);
    expect(atkOf(s5, s5.battle!, s5.battle!.units[0]!)).toBe(1800); // 1000 + 500 + 100 + 200
    expect(defOf(s5, s5.battle!, s5.battle!.units[0]!)).toBe(1300); // 1000 + 100 + 200
    expect(atkOf(s5, s5.battle!, s5.battle!.units[1]!)).toBe(1600); // 1500 + 100
    expect(defOf(s5, s5.battle!, s5.battle!.units[1]!)).toBe(600); // 500 + 100
  });

  it('映月-和泉渚：发动选择自己 1 张节目法术放置 1 枚喝彩指示物（升级面抽 1；无节目不可发动）', () => {
    const run = freshBattle({
      heroId: 'hero_nagisa',
      hand: ['nagisa_moon_reflection', 'red_ribbon_stage'],
      deck: ['basic_haruchun'],
    });
    putUnit(run, 0, makeUnit('u1', 'nagisa_moon_reflection', false, 'attack'));
    expect(getTourActivateError(run, run.battle!, 'u1')).toContain('没有节目法术');
    const casted = act(run, { type: 'CAST_SPELL', handUid: 'h1', slot: 0 });
    const progUid = casted.battle!.programs[0]!.uid;
    expect(getTourActivateError(casted, casted.battle!, 'u1')).toBeNull();
    const mid = act(casted, { type: 'ACTIVATE', sourceUid: 'u1' });
    expect(mid.battle!.pending?.kind).toBe('select_program');
    expect(mid.battle!.pending!.candidates).toEqual([progUid]);
    const done = act(mid, { type: 'RESOLVE_PENDING', uid: progUid });
    expect(done.battle!.programs[0]!.cheerCounters).toBe(1);
    expect(atkOf(done, done.battle!, done.battle!.units[0]!)).toBe(600);
    expect(defOf(done, done.battle!, done.battle!.units[0]!)).toBe(1100);
    expect(getTourActivateError(done, done.battle!, 'u1')).toContain('已经使用过');

    const up = freshBattle({
      heroId: 'hero_nagisa',
      hand: ['nagisa_moon_reflection', 'red_ribbon_stage'],
      deck: ['basic_haruchun'],
    });
    up.battle!.hand[0].upgraded = true;
    putUnit(up, 0, makeUnit('u1', 'nagisa_moon_reflection', true, 'attack'));
    const c2 = act(up, { type: 'CAST_SPELL', handUid: 'h1', slot: 0 });
    const p2 = c2.battle!.programs[0]!.uid;
    const m2 = act(c2, { type: 'ACTIVATE', sourceUid: 'u1' });
    const d2 = act(m2, { type: 'RESOLVE_PENDING', uid: p2 });
    expect(d2.battle!.programs[0]!.cheerCounters).toBe(1);
    expect(d2.battle!.hand.some((c) => c.cardId === 'basic_haruchun')).toBe(true);
  });
});

// ───────────────────────── 中立 新一批（9）· 巡演 ─────────────────────────

function rngStateForDieTour(die: number): number {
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

describe('巡演：中立 新一批（9）· 飞鸟与游鱼 / 商店街采购 / 合宿日的早餐 / 呵护', () => {
  it('飞鸟与游鱼：节目 发动；连续 2 次选择减少敌方 300 声势或回复己方 300 气场（可突破上限）；击穿声势立即终结', () => {
    const run = freshBattle({ hand: ['neutral_birds_fish'], aura: 7900, maxAura: 8000 });
    let cur = act(run, { type: 'CAST_SPELL', handUid: 'h0' });
    const uid = cur.battle!.programs[0]!.uid;
    expect(getTourActivateError(cur, cur.battle!, uid)).toBeNull();
    cur = act(cur, { type: 'ACTIVATE', sourceUid: uid });
    expect(cur.battle!.pending?.kind).toBe('select_bird_fish');
    if (cur.battle!.pending?.kind === 'select_bird_fish') {
      expect(cur.battle!.pending.candidates).toEqual(['reduce', 'gain']);
      expect(cur.battle!.pending.n).toBe(300);
      expect(cur.battle!.pending.remaining).toBe(2);
    }
    cur = act(cur, { type: 'RESOLVE_PENDING', uid: 'gain' });
    expect(cur.aura).toBe(8200); // 可突破上限 8000
    expect(cur.battle!.enemy.momentum).toBe(3000);
    expect(cur.battle!.pending?.kind).toBe('select_bird_fish');
    if (cur.battle!.pending?.kind === 'select_bird_fish') expect(cur.battle!.pending.remaining).toBe(1);
    cur = act(cur, { type: 'RESOLVE_PENDING', uid: 'reduce' });
    expect(cur.battle!.enemy.momentum).toBe(2700);
    expect(cur.aura).toBe(8200);
    expect(cur.battle!.pending).toBeNull();
    expect(getTourActivateError(cur, cur.battle!, uid)).toContain('已经使用过');

    // 升级面 500：击穿敌方声势后直接结束，不再进入第二次选择
    const lethal = freshBattle({ hand: ['neutral_birds_fish'] });
    lethal.battle!.hand[0]!.upgraded = true;
    lethal.battle!.enemy.momentum = 400;
    let lc = act(lethal, { type: 'CAST_SPELL', handUid: 'h0' });
    const lUid = lc.battle!.programs[0]!.uid;
    lc = act(lc, { type: 'ACTIVATE', sourceUid: lUid });
    lc = act(lc, { type: 'RESOLVE_PENDING', uid: 'reduce' });
    // 敌方声势归零：演出胜利并直接进入奖励选择
    expect(lc.battle).toBeNull();
    expect(lc.phase).toBe('offer');
    expect(lc.lastOutcome).toContain('演出胜利');
  });

  it('商店街采购：3 选 2 不重复（回复 500 可超上限 / 抽 1 / 守备 500/500 替身 Token）；角色位已满时自动结算回复 + 抽 1', () => {
    const run = freshBattle({
      hand: ['neutral_shopping_street'],
      aura: 7800,
      maxAura: 8000,
      deck: ['basic_haruchun', 'rehearsal_time'],
    });
    let cur = act(run, { type: 'CAST_SPELL', handUid: 'h0' });
    expect(cur.battle!.pending?.kind).toBe('select_shopping');
    if (cur.battle!.pending?.kind === 'select_shopping') {
      expect(cur.battle!.pending.candidates).toEqual(['heal', 'draw', 'token']);
      expect(cur.battle!.pending.remaining).toBe(2);
      expect(cur.battle!.pending.heal).toBe(500);
    }
    cur = act(cur, { type: 'RESOLVE_PENDING', uid: 'token' });
    const token = cur.battle!.units.find((u) => u && u.isToken)!;
    expect(token).toBeTruthy();
    expect(token.name).toBe('替身');
    expect(token.position).toBe('defense');
    expect(token.baseAtk).toBe(500);
    expect(token.baseDef).toBe(500);
    expect(atkOf(cur, cur.battle!, token)).toBe(500);
    expect(defOf(cur, cur.battle!, token)).toBe(500);
    expect(cur.battle!.pending?.kind).toBe('select_shopping');
    if (cur.battle!.pending?.kind === 'select_shopping') {
      expect(cur.battle!.pending.candidates).toEqual(['heal', 'draw']);
      expect(cur.battle!.pending.remaining).toBe(1);
    }
    cur = act(cur, { type: 'RESOLVE_PENDING', uid: 'heal' });
    expect(cur.aura).toBe(8300); // 超过上限 8000
    expect(cur.battle!.pending).toBeNull();
    expect(cur.battle!.hand).toHaveLength(0);
    expect(cur.battle!.deck).toHaveLength(2);

    // 角色位已满：无 token 选项，剩余 2 项自动全部结算
    const full = freshBattle({
      hand: ['neutral_shopping_street'],
      aura: 7000,
      maxAura: 8000,
      deck: ['basic_haruchun', 'rehearsal_time'],
    });
    for (let i = 0; i < 4; i += 1) putUnit(full, i, makeUnit(`f${i}`, 'white_stage_novice', false, 'defense'));
    let fc = act(full, { type: 'CAST_SPELL', handUid: 'h0' });
    expect(fc.battle!.pending).toBeNull();
    expect(fc.aura).toBe(7500);
    expect(fc.battle!.hand.map((c) => c.cardId)).toEqual(['basic_haruchun']);
    expect(fc.battle!.units.filter(Boolean)).toHaveLength(4);
  });

  it('合宿日的早餐：即兴；从卡组与后台选择角色卡与法术卡各 1 张加入手牌（不回收自身）；升级面检索后额外抽 1', () => {
    const run = freshBattle({
      hand: ['neutral_camp_breakfast'],
      deck: ['white_trainee_rin', 'nagisa_cook', 'rehearsal_time', 'red_ribbon_stage'],
      backstage: ['red_sweet_singer', 'red_ribbon_stage'],
    });
    let cur = act(run, { type: 'CAST_SPELL', handUid: 'h0' });
    expect(cur.battle!.pending?.kind).toBe('select_zone_card');
    if (cur.battle!.pending?.kind === 'select_zone_card') {
      expect(cur.battle!.pending.stage).toBe('character');
      expect([...cur.battle!.pending.candidates].sort()).toEqual(['k0', 'k1', 'bs0'].sort());
    }
    // 先从后台选择角色卡
    cur = act(cur, { type: 'RESOLVE_PENDING', uid: 'bs0' });
    expect(cur.battle!.hand.map((c) => c.cardId)).toEqual(['red_sweet_singer']);
    expect(cur.battle!.pending?.kind).toBe('select_zone_card');
    if (cur.battle!.pending?.kind === 'select_zone_card') {
      expect(cur.battle!.pending.stage).toBe('spell');
      expect([...cur.battle!.pending.candidates].sort()).toEqual(['k2', 'k3', 'bs1'].sort());
    }
    // 再从后台选择法术卡
    cur = act(cur, { type: 'RESOLVE_PENDING', uid: 'bs1' });
    expect(cur.battle!.pending).toBeNull();
    expect(cur.battle!.hand.map((c) => c.cardId).sort()).toEqual(['red_ribbon_stage', 'red_sweet_singer'].sort());
    expect(cur.battle!.backstage).toHaveLength(0);
    expect(cur.battle!.discard.some((c) => c.cardId === 'neutral_camp_breakfast')).toBe(true);

    // 升级面：检索后额外抽 1
    const up = freshBattle({
      hand: ['neutral_camp_breakfast'],
      deck: ['white_trainee_rin', 'rehearsal_time', 'basic_haruchun'],
      backstage: ['red_sweet_singer', 'red_ribbon_stage'],
    });
    up.battle!.hand[0]!.upgraded = true;
    let uc = act(up, { type: 'CAST_SPELL', handUid: 'h0' });
    uc = act(uc, { type: 'RESOLVE_PENDING', uid: 'k0' });
    expect(uc.battle!.pending?.kind).toBe('select_zone_card');
    if (uc.battle!.pending?.kind === 'select_zone_card') {
      expect([...uc.battle!.pending.candidates].sort()).toEqual(['k1', 'bs1'].sort());
    }
    uc = act(uc, { type: 'RESOLVE_PENDING', uid: 'k1' });
    expect(uc.battle!.pending).toBeNull();
    expect(uc.battle!.hand.map((c) => c.cardId).sort()).toEqual(['rehearsal_time', 'basic_haruchun', 'white_trainee_rin'].sort());
  });

  it('呵护：使 1 个未休止友方角色休止（升级面 +300/+300），再从卡组检索 1 张同色法术卡；已休止角色不可选', () => {
    const run = freshBattle({
      hand: ['neutral_care'],
      deck: ['rehearsal_time', 'basic_haruchun', 'red_ribbon_stage', 'rehearsal_time'],
    });
    run.battle!.hand[0]!.upgraded = true;
    const u1 = putUnit(run, 0, makeUnit('u1', 'white_stage_novice', false, 'attack'));
    putUnit(run, 1, makeUnit('u2', 'white_stage_novice', false, 'attack', { disabledUntilTurn: 99 }));
    putUnit(run, 2, makeUnit('u3', 'white_stage_novice', false, 'attack'));
    let cur = act(run, { type: 'CAST_SPELL', handUid: 'h0' });
    expect(cur.battle!.pending?.kind).toBe('select_target');
    if (cur.battle!.pending?.kind === 'select_target') {
      // 仅未休止角色可选：u2 已休止被排除
      expect([...cur.battle!.pending.candidates].sort()).toEqual(['u1', 'u3'].sort());
    }
    cur = act(cur, { type: 'RESOLVE_PENDING', uid: 'u1' });
    expect(isResting(cur.battle!, cur.battle!.units[0]!)).toBe(true);
    expect(atkOf(cur, cur.battle!, cur.battle!.units[0]!)).toBe(1800); // 1500 + 300
    expect(defOf(cur, cur.battle!, cur.battle!.units[0]!)).toBe(800); // 500 + 300
    expect(cur.battle!.pending?.kind).toBe('select_deck');
    if (cur.battle!.pending?.kind === 'select_deck') {
      expect(cur.battle!.pending.filter).toBe('spellColor');
      expect(cur.battle!.pending.color).toBe('white');
      // 仅白色法术（k0 / k3），排除角色 k1 与红色法术 k2
      expect([...cur.battle!.pending.candidates].sort()).toEqual(['k0', 'k3'].sort());
    }
    cur = act(cur, { type: 'RESOLVE_PENDING', uid: 'k0' });
    expect(cur.battle!.pending).toBeNull();
    expect(cur.battle!.hand.map((c) => c.cardId)).toEqual(['rehearsal_time']);
    void u1;
  });
});

describe('巡演：中立 新一批（9）· 心情晴雨表 / 海雾 / 洋流电离 / 天明雾月雨 / 假期与雨', () => {
  it('心情晴雨表：UR KEY 节目 发动；D6 1-6 分别结算（适配为 1 失去气场 / 2 敌方气势 +1 / 3 随机退场己方 / 4 减少敌方 1000 或 1500 声势 / 5 抽 1 / 6 回复 500 或 800 气场）', () => {
    const base = (die: number, upgraded = false, aura = 7000) => {
      const run = freshBattle({
        hand: ['neutral_mood_barometer'],
        aura,
        maxAura: 8000,
        deck: ['basic_haruchun', 'rehearsal_time'],
      });
      if (upgraded) run.battle!.hand[0]!.upgraded = true;
      let cur = act(run, { type: 'CAST_SPELL', handUid: 'h0' });
      const uid = cur.battle!.programs[0]!.uid;
      cur.rngState = rngStateForDieTour(die);
      return { cur, uid };
    };
    // 1：失去己方气场
    {
      const { cur, uid } = base(1);
      const after = act(cur, { type: 'ACTIVATE', sourceUid: uid });
      expect(after.aura).toBe(6500);
      expect(after.battle!.pending).toBeNull();
      expect(getTourActivateError(after, after.battle!, uid)).toContain('已经使用过');
    }
    // 2：敌方抽 1 → 敌方 +1 层气势
    {
      const { cur, uid } = base(2);
      const after = act(cur, { type: 'ACTIVATE', sourceUid: uid });
      expect(after.battle!.enemy.poise).toBe(1);
      expect(after.battle!.enemy.momentum).toBe(3000);
      expect(after.aura).toBe(7000);
    }
    // 3：随机退场己方 1 个角色（送入后台）
    {
      const { cur, uid } = base(3);
      putUnit(cur, 0, makeUnit('m1', 'white_stage_novice', false, 'attack'));
      putUnit(cur, 1, makeUnit('m2', 'basic_haruchun', false, 'attack'));
      const after = act(cur, { type: 'ACTIVATE', sourceUid: uid });
      const alive = after.battle!.units.filter(Boolean);
      expect(alive).toHaveLength(1);
      expect(after.battle!.backstage).toHaveLength(1);
      expect(['m1', 'm2']).toContain(after.battle!.backstage[0]!.uid);
    }
    // 4：减少敌方声势（基础 1000 / 升级 1500）
    {
      const { cur, uid } = base(4);
      const after = act(cur, { type: 'ACTIVATE', sourceUid: uid });
      expect(after.battle!.enemy.momentum).toBe(2000);
      const up = base(4, true);
      const afterUp = act(up.cur, { type: 'ACTIVATE', sourceUid: up.uid });
      expect(afterUp.battle!.enemy.momentum).toBe(1500);
    }
    // 5：自己抽 1
    {
      const { cur, uid } = base(5);
      const after = act(cur, { type: 'ACTIVATE', sourceUid: uid });
      expect(after.battle!.hand.map((c) => c.cardId)).toEqual(['basic_haruchun']);
      expect(after.battle!.deck).toHaveLength(1);
    }
    // 6：回复己方气场（可回复但不超过上限；升级面 800）
    {
      const { cur, uid } = base(6);
      const after = act(cur, { type: 'ACTIVATE', sourceUid: uid });
      expect(after.aura).toBe(7500);
      const cap = base(6, false, 7800);
      const afterCap = act(cap.cur, { type: 'ACTIVATE', sourceUid: cap.uid });
      expect(afterCap.aura).toBe(8000);
      const up = base(6, true);
      const afterUp = act(up.cur, { type: 'ACTIVATE', sourceUid: up.uid });
      expect(afterUp.aura).toBe(7800);
    }
  });

  it('海雾：节目 休眠 2 发动；退场己方 1 个角色后按其登场所需交接数选择：自身 +等量喝彩指示物（升级面 +1）或敌方 +等量雾气', () => {
    const run = freshBattle({ hand: ['neutral_sea_fog'] });
    expect(tourCardInfo('nagisa_underwater_stage')?.relay).toBe(3);
    let cur = act(run, { type: 'CAST_SPELL', handUid: 'h0' });
    const uid = cur.battle!.programs[0]!.uid;
    putUnit(cur, 0, makeUnit('s1', 'nagisa_underwater_stage', false, 'attack'));
    putUnit(cur, 1, makeUnit('s2', 'white_stage_novice', false, 'defense'));
    cur = act(cur, { type: 'ACTIVATE', sourceUid: uid });
    expect(cur.battle!.pending?.kind).toBe('select_target');
    if (cur.battle!.pending?.kind === 'select_target') expect(cur.battle!.pending.candidates).toEqual(['s1', 's2']);
    cur = act(cur, { type: 'RESOLVE_PENDING', uid: 's1' });
    expect(cur.battle!.units[0]).toBeNull();
    expect(cur.battle!.backstage.map((c) => c.cardId)).toContain('nagisa_underwater_stage');
    expect(cur.battle!.pending?.kind).toBe('select_sea_fog_mode');
    if (cur.battle!.pending?.kind === 'select_sea_fog_mode') {
      expect(cur.battle!.pending.candidates).toEqual(['counter', 'fog']);
      expect(cur.battle!.pending.value).toBe(3);
      expect(cur.battle!.pending.programUid).toBe(uid);
    }
    cur = act(cur, { type: 'RESOLVE_PENDING', uid: 'counter' });
    expect(cur.battle!.pending).toBeNull();
    expect(cur.battle!.programs[0]!.cheerCounters).toBe(3);
    // 3 枚喝彩指示物 → 剩余角色 +300/+300
    expect(atkOf(cur, cur.battle!, cur.battle!.units[1]!)).toBe(1800);
    expect(defOf(cur, cur.battle!, cur.battle!.units[1]!)).toBe(800);
    // 休眠 2：接下来 2 个己方回合不能再次发动
    cur.battle!.turn = 2;
    cur.battle!.usedOnce = [];
    expect(getTourActivateError(cur, cur.battle!, uid)).toContain('休眠中');
    expect(getTourActivateError(cur, cur.battle!, uid)).toContain('2 个己方回合');
    cur.battle!.turn = 4;
    expect(getTourActivateError(cur, cur.battle!, uid)).toBeNull();

    // 雾气分支：交接 1 的闪耀 Center·小夜 → 敌方 +1 雾气
    const fogRun = freshBattle({ hand: ['neutral_sea_fog'] });
    let fc = act(fogRun, { type: 'CAST_SPELL', handUid: 'h0' });
    const fUid = fc.battle!.programs[0]!.uid;
    putUnit(fc, 0, makeUnit('f1', 'red_center_sayo', false, 'attack'));
    fc = act(fc, { type: 'ACTIVATE', sourceUid: fUid });
    fc = act(fc, { type: 'RESOLVE_PENDING', uid: 'f1' });
    expect(fc.battle!.pending?.kind).toBe('select_sea_fog_mode');
    if (fc.battle!.pending?.kind === 'select_sea_fog_mode') expect(fc.battle!.pending.value).toBe(1);
    fc = act(fc, { type: 'RESOLVE_PENDING', uid: 'fog' });
    expect(fc.battle!.fogEnemy).toBe(1);
    expect(fc.battle!.programs[0]!.cheerCounters ?? 0).toBe(0);

    // 升级面：交接数 +1
    const upRun = freshBattle({ hand: ['neutral_sea_fog'] });
    upRun.battle!.hand[0]!.upgraded = true;
    let uc = act(upRun, { type: 'CAST_SPELL', handUid: 'h0' });
    const uUid = uc.battle!.programs[0]!.uid;
    putUnit(uc, 0, makeUnit('u1', 'nagisa_underwater_stage', false, 'attack'));
    uc = act(uc, { type: 'ACTIVATE', sourceUid: uUid });
    uc = act(uc, { type: 'RESOLVE_PENDING', uid: 'u1' });
    uc = act(uc, { type: 'RESOLVE_PENDING', uid: 'counter' });
    expect(uc.battle!.programs[0]!.cheerCounters).toBe(4);
  });

  it('洋流电离：节目 休眠 2 发动；休止己方 1 个角色后按己方休止角色总数连续选择（抽 1 / 自身 +1 喝彩指示物 / 后台成员角色加入手牌 / 减少敌方 400 或 500 声势）', () => {
    const run = freshBattle({
      hand: ['neutral_current_ionize'],
      deck: ['basic_haruchun', 'rehearsal_time', 'basic_haruchun'],
      backstage: ['nagisa_cook', 'red_sweet_singer', 'red_ribbon_stage'],
    });
    let cur = act(run, { type: 'CAST_SPELL', handUid: 'h0' });
    const uid = cur.battle!.programs[0]!.uid;
    putUnit(cur, 0, makeUnit('i1', 'white_stage_novice', false, 'attack'));
    putUnit(cur, 1, makeUnit('i2', 'red_center_sayo', false, 'attack', { disabledUntilTurn: 99 }));
    cur = act(cur, { type: 'ACTIVATE', sourceUid: uid });
    expect(cur.battle!.pending?.kind).toBe('select_target');
    if (cur.battle!.pending?.kind === 'select_target') expect(cur.battle!.pending.candidates).toEqual(['i1', 'i2']);
    cur = act(cur, { type: 'RESOLVE_PENDING', uid: 'i1' });
    expect(isResting(cur.battle!, cur.battle!.units[0]!)).toBe(true);
    expect(cur.battle!.pending?.kind).toBe('select_ionize_mode');
    if (cur.battle!.pending?.kind === 'select_ionize_mode') {
      expect(cur.battle!.pending.candidates).toEqual(['draw', 'counter', 'reduce', 'char']);
      expect(cur.battle!.pending.remaining).toBe(2);
      expect(cur.battle!.pending.programUid).toBe(uid);
    }
    // 第 1 次：自身 +1 喝彩指示物
    cur = act(cur, { type: 'RESOLVE_PENDING', uid: 'counter' });
    expect(cur.battle!.programs[0]!.cheerCounters).toBe(1);
    expect(cur.battle!.pending?.kind).toBe('select_ionize_mode');
    if (cur.battle!.pending?.kind === 'select_ionize_mode') expect(cur.battle!.pending.remaining).toBe(1);
    // 第 2 次：后台仅成员角色「厨娘-和泉渚」可选
    cur = act(cur, { type: 'RESOLVE_PENDING', uid: 'char' });
    expect(cur.battle!.pending?.kind).toBe('select_ionize_char');
    if (cur.battle!.pending?.kind === 'select_ionize_char') {
      expect(cur.battle!.pending.candidates).toEqual(['bs0']);
      expect(cur.battle!.pending.remaining).toBe(0); // 第 2 次（最后一次）选择
    }
    cur = act(cur, { type: 'RESOLVE_PENDING', uid: 'bs0' });
    expect(cur.battle!.pending).toBeNull();
    expect(cur.battle!.programs[0]!.cheerCounters).toBe(1);
    expect(cur.battle!.hand.map((c) => c.cardId)).toEqual(['nagisa_cook']);
    expect(cur.battle!.backstage.map((c) => c.cardId).sort()).toEqual(['red_ribbon_stage', 'red_sweet_singer'].sort());
    // 1 枚喝彩指示物 → 全员 +100/+100
    expect(atkOf(cur, cur.battle!, cur.battle!.units[0]!)).toBe(1600);
    expect(defOf(cur, cur.battle!, cur.battle!.units[0]!)).toBe(600);
    expect(atkOf(cur, cur.battle!, cur.battle!.units[1]!)).toBe(2100);
    expect(defOf(cur, cur.battle!, cur.battle!.units[1]!)).toBe(1600);
    cur.battle!.turn = 2;
    cur.battle!.usedOnce = [];
    expect(getTourActivateError(cur, cur.battle!, uid)).toContain('休眠中');

    // 单次选择「抽 1」
    const drawRun = freshBattle({
      hand: ['neutral_current_ionize'],
      deck: ['basic_haruchun', 'rehearsal_time'],
    });
    let dc = act(drawRun, { type: 'CAST_SPELL', handUid: 'h0' });
    putUnit(dc, 0, makeUnit('d1', 'white_stage_novice', false, 'attack'));
    dc = act(dc, { type: 'ACTIVATE', sourceUid: dc.battle!.programs[0]!.uid });
    dc = act(dc, { type: 'RESOLVE_PENDING', uid: 'd1' });
    expect(dc.battle!.pending?.kind).toBe('select_ionize_mode');
    if (dc.battle!.pending?.kind === 'select_ionize_mode') {
      expect(dc.battle!.pending.candidates).toEqual(['draw', 'counter', 'reduce']);
      expect(dc.battle!.pending.remaining).toBe(1);
    }
    dc = act(dc, { type: 'RESOLVE_PENDING', uid: 'draw' });
    expect(dc.battle!.pending).toBeNull();
    expect(dc.battle!.hand.map((c) => c.cardId)).toEqual(['basic_haruchun']);

    // 单次选择「减少敌方声势」：基础 400 / 升级 500
    for (const [upgraded, dmg] of [
      [false, 400],
      [true, 500],
    ] as [boolean, number][]) {
      const dmgRun = freshBattle({ hand: ['neutral_current_ionize'] });
      if (upgraded) dmgRun.battle!.hand[0]!.upgraded = true;
      let mc = act(dmgRun, { type: 'CAST_SPELL', handUid: 'h0' });
      putUnit(mc, 0, makeUnit('m1', 'white_stage_novice', false, 'attack'));
      mc = act(mc, { type: 'ACTIVATE', sourceUid: mc.battle!.programs[0]!.uid });
      mc = act(mc, { type: 'RESOLVE_PENDING', uid: 'm1' });
      mc = act(mc, { type: 'RESOLVE_PENDING', uid: 'reduce' });
      expect(mc.battle!.enemy.momentum).toBe(3000 - dmg);
      expect(mc.battle!.pending).toBeNull();
    }
  });

  it('天明雾月雨：UR KEY 节目 休眠 X；发动后本回合额外 2 次登场（升级面 3 次）；回合结束按实际额外登场数获得等量休眠回合，休眠中己方回合结束抽 1', () => {
    const deck10 = () => Array.from({ length: 10 }, () => 'rehearsal_time');
    const run = freshBattle({ hand: ['neutral_dawn_fog_moon_rain'], deck: deck10() });
    let cur = act(run, { type: 'CAST_SPELL', handUid: 'h0' });
    const uid = cur.battle!.programs[0]!.uid;
    for (let i = 1; i <= 4; i += 1) cur.battle!.hand.push({ uid: `c${i}`, cardId: 'basic_haruchun', upgraded: false });
    cur = act(cur, { type: 'ACTIVATE', sourceUid: uid });
    expect(cur.battle!.extraSummonsLeft).toBe(2);
    expect(cur.battle!.extraSummonsUsed).toBe(0);
    expect(cur.battle!.summonsLeft).toBe(3); // 1 次常规 + 2 次额外
    expect(getTourActivateError(cur, cur.battle!, uid)).toContain('已经使用过');
    // 第 1 次登场消耗常规登场
    cur = act(cur, { type: 'SUMMON', handUid: 'c1', slot: 0, position: 'attack' });
    expect(cur.battle!.extraSummonsUsed).toBe(0);
    expect(cur.battle!.extraSummonsLeft).toBe(2);
    // 第 2、3 次登场消耗额外登场
    cur = act(cur, { type: 'SUMMON', handUid: 'c2', slot: 1, position: 'attack' });
    expect(cur.battle!.extraSummonsUsed).toBe(1);
    expect(cur.battle!.extraSummonsLeft).toBe(1);
    cur = act(cur, { type: 'SUMMON', handUid: 'c3', slot: 2, position: 'attack' });
    expect(cur.battle!.extraSummonsUsed).toBe(2);
    expect(cur.battle!.extraSummonsLeft).toBe(0);
    expect(getTourSummonError(cur, cur.battle!, 'c4', 3, 'attack')).toContain('常规登场次数已经用完');
    // 回合结束：2 次额外登场 → 2 个休眠回合（直到第 4 回合）
    cur = endTurnWithIntercept(cur);
    expect(cur.battle!.turn).toBe(2);
    expect(cur.battle!.programs[0]!.dormantUntilTurn).toBe(4);
    expect(cur.battle!.extraSummonsLeft).toBe(0);
    expect(cur.battle!.extraSummonsUsed).toBe(0);
    expect(cur.battle!.deck).toHaveLength(5); // 10 - 回合开始抽 5；回合 1 结束未触发休眠抽牌
    expect(cur.battle!.hand).toHaveLength(5);
    expect(getTourActivateError(cur, cur.battle!, uid)).toContain('休眠中');
    expect(getTourActivateError(cur, cur.battle!, uid)).toContain('2 个己方回合');
    // 第 2 回合结束：休眠中抽 1（牌库 5 → 4），随后第 3 回合开始抽 4 张（而非 5 张）
    cur = endTurnWithIntercept(cur);
    expect(cur.battle!.turn).toBe(3);
    // 敌方行动会加入 1 张「怯场」并在牌库抽空后洗回弃牌堆，因此只校验休眠抽牌日志恰好触发 1 次
    const dormantDraws = cur.battle!.log.filter(
      (l) => l.text.includes('天明雾月雨') && l.text.includes('回合结束时抽 1 张牌'),
    );
    expect(dormantDraws).toHaveLength(1);
    expect(cur.battle!.log.some((l) => l.text.includes('回合结束：弃掉全部手牌（5 张）'))).toBe(true);
    expect(getTourActivateError(cur, cur.battle!, uid)).toContain('休眠中');
    expect(getTourActivateError(cur, cur.battle!, uid)).toContain('1 个己方回合');
    cur.battle!.turn = 4;
    cur.battle!.usedOnce = [];
    expect(getTourActivateError(cur, cur.battle!, uid)).toBeNull();

    // 未使用额外登场：不进入休眠、不获得休眠抽牌，下一回合可以再次发动
    const idle = freshBattle({ hand: ['neutral_dawn_fog_moon_rain'], deck: deck10() });
    let ic = act(idle, { type: 'CAST_SPELL', handUid: 'h0' });
    const iUid = ic.battle!.programs[0]!.uid;
    ic = act(ic, { type: 'ACTIVATE', sourceUid: iUid });
    ic = endTurnWithIntercept(ic);
    expect(ic.battle!.turn).toBe(2);
    expect(ic.battle!.programs[0]!.dormantUntilTurn).toBeUndefined();
    expect(ic.battle!.deck).toHaveLength(5);
    expect(ic.battle!.hand).toHaveLength(5);
    expect(getTourActivateError(ic, ic.battle!, iUid)).toBeNull();

    // 仅使用 1 次额外登场（共登场 2 次）：获得 1 个休眠回合（直到第 3 回合）
    const one = freshBattle({ hand: ['neutral_dawn_fog_moon_rain'], deck: deck10() });
    let oc = act(one, { type: 'CAST_SPELL', handUid: 'h0' });
    const oUid = oc.battle!.programs[0]!.uid;
    oc.battle!.hand.push({ uid: 'o1', cardId: 'basic_haruchun', upgraded: false });
    oc.battle!.hand.push({ uid: 'o2', cardId: 'basic_haruchun', upgraded: false });
    oc = act(oc, { type: 'ACTIVATE', sourceUid: oUid });
    oc = act(oc, { type: 'SUMMON', handUid: 'o1', slot: 0, position: 'attack' });
    oc = act(oc, { type: 'SUMMON', handUid: 'o2', slot: 1, position: 'attack' });
    expect(oc.battle!.extraSummonsUsed).toBe(1);
    oc = endTurnWithIntercept(oc);
    expect(oc.battle!.turn).toBe(2);
    expect(oc.battle!.programs[0]!.dormantUntilTurn).toBe(3);
    expect(getTourActivateError(oc, oc.battle!, oUid)).toContain('休眠中');
    expect(getTourActivateError(oc, oc.battle!, oUid)).toContain('1 个己方回合');
    oc.battle!.turn = 3;
    oc.battle!.usedOnce = [];
    expect(getTourActivateError(oc, oc.battle!, oUid)).toBeNull();

    // 升级面：额外登场 3 次（总登场次数 4）
    const up = freshBattle({ hand: ['neutral_dawn_fog_moon_rain'] });
    up.battle!.hand[0]!.upgraded = true;
    let uc = act(up, { type: 'CAST_SPELL', handUid: 'h0' });
    uc = act(uc, { type: 'ACTIVATE', sourceUid: uc.battle!.programs[0]!.uid });
    expect(uc.battle!.extraSummonsLeft).toBe(3);
    expect(uc.battle!.summonsLeft).toBe(4);
  });

  it('假期与雨：即兴；选择己方场上任意 1 张法术卡（节目 / 场地）并破坏送入弃牌堆；升级面破坏后抽 1', () => {
    const run = freshBattle({
      hand: ['neutral_holiday_rain', 'red_ribbon_stage', 'white_gala_stage'],
      deck: ['basic_haruchun', 'rehearsal_time'],
    });
    let cur = act(run, { type: 'CAST_SPELL', handUid: 'h1' });
    const progUid = cur.battle!.programs[0]!.uid;
    cur = act(cur, { type: 'CAST_SPELL', handUid: 'h2' });
    expect(cur.battle!.field?.cardId).toBe('white_gala_stage');
    const fieldUid = cur.battle!.field!.uid;
    cur = act(cur, { type: 'CAST_SPELL', handUid: 'h0' });
    expect(cur.battle!.pending?.kind).toBe('select_program');
    if (cur.battle!.pending?.kind === 'select_program') {
      expect(cur.battle!.pending.destroySpell).toBe(true);
      expect([...cur.battle!.pending.candidates].sort()).toEqual([progUid, fieldUid].sort());
    }
    // 选择己方节目并破坏
    cur = act(cur, { type: 'RESOLVE_PENDING', uid: progUid });
    expect(cur.battle!.pending).toBeNull();
    expect(cur.battle!.programs[0]).toBeNull();
    expect(cur.battle!.field?.uid).toBe(fieldUid);
    expect(cur.battle!.discard.map((c) => c.cardId)).toContain('red_ribbon_stage');
    expect(cur.battle!.discard.map((c) => c.cardId)).toContain('neutral_holiday_rain');

    // 升级面：破坏后抽 1
    const up = freshBattle({
      hand: ['neutral_holiday_rain', 'red_ribbon_stage'],
      deck: ['basic_haruchun', 'rehearsal_time', 'basic_haruchun'],
    });
    up.battle!.hand[0]!.upgraded = true;
    let uc = act(up, { type: 'CAST_SPELL', handUid: 'h1' });
    const uProg = uc.battle!.programs[0]!.uid;
    uc = act(uc, { type: 'CAST_SPELL', handUid: 'h0' });
    uc = act(uc, { type: 'RESOLVE_PENDING', uid: uProg });
    expect(uc.battle!.pending).toBeNull();
    expect(uc.battle!.programs[0]).toBeNull();
    expect(uc.battle!.hand.map((c) => c.cardId)).toEqual(['basic_haruchun']);
    expect(uc.battle!.deck).toHaveLength(2);

    // 己方场上没有法术卡：不能施放（需要选择破坏目标）
    const none = freshBattle({ hand: ['neutral_holiday_rain'] });
    expect(getTourSpellError(none, none.battle!, 'h0')).toContain('没有法术卡');
  });
});

describe('巡演战斗：苍 月城澪专属 8 卡与关键词「垂危」', () => {
  it('湖中仙女-月城澪：交接 1 登场（2000/100）与发动均可发现 1 张蓝色法术卡（三选一、基础面加入手牌）', () => {
    const run = freshBattle({ heroId: 'hero_mio', hand: ['mio_lake_fairy'], deck: ['basic_haruchun', 'staff_rin'] });
    putUnit(run, 0, makeUnit('u1', 'white_stage_novice', false, 'defense'));
    const after = act(run, { type: 'SUMMON', handUid: 'h0', slot: 1, position: 'defense', relayUids: ['u1'] });
    const pend = after.battle!.pending;
    expect(pend?.kind).toBe('discover');
    if (pend?.kind !== 'discover') throw new Error('应进入 discover 待选');
    expect(pend.pool).toBe('blueSpell');
    expect(pend.candidates).toHaveLength(3);
    expect(new Set(pend.candidates).size).toBe(3);
    for (const id of pend.candidates) {
      const info = tourCardInfo(id);
      expect(info, id).toBeTruthy();
      expect(info!.color).toBe('blue');
      expect(info!.type).not.toBe('character');
    }
    const unit = after.battle!.units[1]!;
    expect(unit.baseAtk).toBe(2000);
    expect(unit.baseDef).toBe(100);
    const pick = pend.candidates[0];
    const resolved = act(after, { type: 'RESOLVE_PENDING', uid: pick });
    expect(resolved.battle!.pending).toBeNull();
    expect(resolved.battle!.hand.map((c) => c.cardId)).toEqual([pick]);
    expect(resolved.battle!.hand[0].upgraded).toBe(false);

    // 发动：同一回合再发现 1 次，之后本回合不能再发动
    const again = act(resolved, { type: 'ACTIVATE', sourceUid: 'h0' });
    expect(again.battle!.pending?.kind).toBe('discover');
    const resolved2 = act(again, { type: 'RESOLVE_PENDING', uid: pick });
    expect(getTourActivateError(resolved2, resolved2.battle!, 'h0')).toContain('已经使用过');
  });

  it('憧憬夕阳：支付 500 减少敌方 600 声势；支付后气场不足上限一半（垂危）时额外再减少 600', () => {
    const run = freshBattle({ heroId: 'hero_mio', hand: ['mio_sunset_longing'], aura: 5000 });
    const after = act(run, { type: 'CAST_SPELL', handUid: 'h0' });
    expect(after.aura).toBe(4500);
    expect(after.battle!.enemy.momentum).toBe(3000 - 600);

    const crit = freshBattle({ heroId: 'hero_mio', hand: ['mio_sunset_longing'], aura: 4400 });
    const afterCrit = act(crit, { type: 'CAST_SPELL', handUid: 'h0' });
    expect(afterCrit.aura).toBe(3900); // ＜ 8000 / 2 → 垂危
    expect(afterCrit.battle!.enemy.momentum).toBe(3000 - 1200);

    // 升级面：基础 / 垂危各 900
    const up = freshBattle({ heroId: 'hero_mio', hand: ['mio_sunset_longing'], aura: 4400 });
    up.battle!.hand[0].upgraded = true;
    const afterUp = act(up, { type: 'CAST_SPELL', handUid: 'h0' });
    expect(afterUp.battle!.enemy.momentum).toBe(3000 - 1800);
  });

  it('对影邀月-月城澪：登场 / 发动选择 100~600 档位并 +舞台能力 / 经验；支付后垂危则获得迷人', () => {
    const run = freshBattle({ heroId: 'hero_mio', hand: ['mio_moon_shadow'], aura: 6000 });
    const after = act(run, { type: 'SUMMON', handUid: 'h0', slot: 0, position: 'attack' });
    const pend = after.battle!.pending;
    expect(pend?.kind).toBe('select_pay_tier');
    if (pend?.kind !== 'select_pay_tier') throw new Error('应进入 select_pay_tier 待选');
    expect(pend.candidates).toEqual(['100', '200', '300', '400', '500', '600']);
    const paid = act(after, { type: 'RESOLVE_PENDING', uid: '400' });
    expect(paid.aura).toBe(5600);
    const unit = paid.battle!.units[0]!;
    expect(atkOf(paid, paid.battle!, unit)).toBe(1200 + 400);
    expect(defOf(paid, paid.battle!, unit)).toBe(100 + 400);
    expect(unit.keywords).not.toContain('charm');

    // 支付后气场 3900 ＜ 4000 → 垂危，获得迷人
    const crit = freshBattle({ heroId: 'hero_mio', hand: ['mio_moon_shadow'], aura: 4100 });
    const afterCrit = act(crit, { type: 'SUMMON', handUid: 'h0', slot: 0, position: 'attack' });
    const paidCrit = act(afterCrit, { type: 'RESOLVE_PENDING', uid: '200' });
    expect(paidCrit.aura).toBe(3900);
    const cu = paidCrit.battle!.units[0]!;
    expect(cu.keywords).toContain('charm');
    expect(atkOf(paidCrit, paidCrit.battle!, cu)).toBe(1400);
  });

  it('深海鱼宫-月城澪：发动后本回合下次使用即兴法术时支付 500，并将其 1 张复制加入手牌', () => {
    const run = freshBattle({ heroId: 'hero_mio', hand: ['mio_deep_sea_palace', 'mio_stage_tide'], aura: 6000 });
    run.battle!.programs[0] = { uid: 'p0', cardId: 'red_ribbon_stage', upgraded: false };
    const summoned = act(run, { type: 'SUMMON', handUid: 'h0', slot: 0, position: 'defense' });
    const armed = act(summoned, { type: 'ACTIVATE', sourceUid: 'h0' });
    expect(armed.battle!.instantCopyQueue).toEqual([500]);
    const cast = act(armed, { type: 'CAST_SPELL', handUid: 'h1' });
    expect(cast.battle!.instantCopyQueue).toEqual([]);
    expect(cast.aura).toBe(5500);
    expect(cast.battle!.hand).toHaveLength(1);
    expect(cast.battle!.hand[0].cardId).toBe('mio_stage_tide');
    expect(cast.battle!.hand[0].uid).not.toBe('h1');
    expect(cast.battle!.programs[0]!.tideCounters).toBe(1);
    expect(cast.battle!.discard.some((c) => c.uid === 'h1')).toBe(true);

    // 气场不足（需多于 500）时不复制，但队列仍被消耗
    const poor = freshBattle({ heroId: 'hero_mio', hand: ['mio_deep_sea_palace', 'mio_stage_tide'], aura: 500 });
    const s2 = act(poor, { type: 'SUMMON', handUid: 'h0', slot: 0, position: 'defense' });
    const a2 = act(s2, { type: 'ACTIVATE', sourceUid: 'h0' });
    const c2 = act(a2, { type: 'CAST_SPELL', handUid: 'h1' });
    expect(c2.aura).toBe(500);
    expect(c2.battle!.hand).toHaveLength(0);
    expect(c2.battle!.instantCopyQueue).toEqual([]);
  });

  it('舞台潮汐：为己方所有节目法术添加潮汐指示物（升级面 +2）；持有者回合开始时每点恢复 100 气场', () => {
    const run = freshBattle({ heroId: 'hero_mio', hand: ['mio_stage_tide'], aura: 7000 });
    run.battle!.programs[0] = { uid: 'p0', cardId: 'red_ribbon_stage', upgraded: false };
    const cast = act(run, { type: 'CAST_SPELL', handUid: 'h0' });
    expect(cast.battle!.programs[0]!.tideCounters).toBe(1);
    cast.battle!.enemy.intentIndex = 1; // 干扰意图，不造成压力
    const next = endTurnWithIntercept(cast);
    expect(next.battle!.turn).toBe(2);
    expect(next.aura).toBe(7100);

    const up = freshBattle({ heroId: 'hero_mio', hand: ['mio_stage_tide'], aura: 7000 });
    up.battle!.hand[0].upgraded = true;
    up.battle!.programs[0] = { uid: 'p0', cardId: 'red_ribbon_stage', upgraded: false };
    up.battle!.programs[1] = { uid: 'p1', cardId: 'blue_tuning_room', upgraded: false };
    const castUp = act(up, { type: 'CAST_SPELL', handUid: 'h0' });
    expect(castUp.battle!.programs.filter((p) => p !== null).map((p) => p!.tideCounters)).toEqual([2, 2]);
    castUp.battle!.enemy.intentIndex = 1;
    const nextUp = endTurnWithIntercept(castUp);
    expect(nextUp.aura).toBe(7000 + 400);
  });

  it('月浪-月城澪：登场按节目数×100 支付并各 +1 潮汐指示物；潮汐恢复时获得实际恢复值等量舞台能力 / 经验', () => {
    const run = freshBattle({ heroId: 'hero_mio', hand: ['mio_moon_wave'], aura: 7000 });
    run.battle!.programs[0] = { uid: 'p0', cardId: 'red_ribbon_stage', upgraded: false };
    run.battle!.programs[1] = { uid: 'p1', cardId: 'blue_tuning_room', upgraded: false };
    const after = act(run, { type: 'SUMMON', handUid: 'h0', slot: 0, position: 'defense' });
    expect(after.aura).toBe(6800); // 2 个节目 × 100
    expect(after.battle!.programs.filter((p) => p !== null).map((p) => p!.tideCounters)).toEqual([1, 1]);
    after.battle!.enemy.intentIndex = 1;
    const next = endTurnWithIntercept(after);
    // 潮汐共回复 200（6800 → 7000），月浪 +200/+200
    expect(next.aura).toBe(7000);
    const unit = next.battle!.units[0]!;
    expect(atkOf(next, next.battle!, unit)).toBe(400 + 200);
    expect(defOf(next, next.battle!, unit)).toBe(400 + 200);
  });

  it('真正的谢幕：使用后除外（不进入弃牌堆）；气场支付至 100，每失去 200 气场随机 +1 潮汐，己方角色 +支付值舞台能力', () => {
    const run = freshBattle({
      heroId: 'hero_mio',
      hand: ['mio_true_curtain'],
      aura: 5100,
    });
    run.battle!.programs[0] = { uid: 'p0', cardId: 'red_ribbon_stage', upgraded: false };
    run.battle!.programs[1] = { uid: 'p1', cardId: 'blue_tuning_room', upgraded: false };
    putUnit(run, 0, makeUnit('u1', 'white_stage_novice', false, 'attack'));
    const after = act(run, { type: 'CAST_SPELL', handUid: 'h0' });
    expect(after.aura).toBe(100);
    expect(after.battle!.banished.map((c) => c.uid)).toContain('h0');
    expect(after.battle!.discard.some((c) => c.uid === 'h0')).toBe(false);
    const totalTide = after.battle!.programs.reduce((s, p) => s + (p?.tideCounters ?? 0), 0);
    expect(totalTide).toBe(Math.floor((5100 - 100) / 200)); // 25
    expect(atkOf(after, after.battle!, after.battle!.units[0]!)).toBe(1500 + 5000);
  });

  it('渴求：支付 500 气场，从牌库选 1 张「渴求」以外的即兴法术卡，将 2 张复制加入手牌（原卡留在牌库）', () => {
    const run = freshBattle({
      heroId: 'hero_mio',
      hand: ['mio_desire'],
      deck: ['mio_desire', 'mio_sunset_longing', 'basic_haruchun'],
      aura: 6000,
    });
    const cast = act(run, { type: 'CAST_SPELL', handUid: 'h0' });
    expect(cast.aura).toBe(5500);
    const pend = cast.battle!.pending;
    expect(pend?.kind).toBe('select_deck');
    if (pend?.kind !== 'select_deck') throw new Error('应进入 select_deck 待选');
    expect(pend.filter).toBe('instantCopy');
    expect(pend.candidates).toEqual(['k1']);
    const done = act(cast, { type: 'RESOLVE_PENDING', uid: 'k1' });
    expect(done.battle!.pending).toBeNull();
    expect(done.battle!.deck.map((c) => c.cardId)).toEqual(['mio_desire', 'mio_sunset_longing', 'basic_haruchun']);
    const copies = done.battle!.hand.filter((c) => c.cardId === 'mio_sunset_longing');
    expect(copies).toHaveLength(2);
    expect(copies.every((c) => c.uid !== 'k1')).toBe(true);

    // 升级面：支付降为 300
    const up = freshBattle({ heroId: 'hero_mio', hand: ['mio_desire'], deck: ['mio_sunset_longing', 'basic_haruchun'], aura: 6000 });
    up.battle!.hand[0].upgraded = true;
    const upCast = act(up, { type: 'CAST_SPELL', handUid: 'h0' });
    expect(upCast.aura).toBe(5700);
  });
});

describe('巡演战斗：星见幕间其余 11 张新中立卡巡演面', () => {
  it('守台场务·阿岩 / 和声练习生·千晴：聚光与速演巡演面数值及高扬登场效果', () => {
    expect(tourVariant('neutral_stagehand_iwa', false)).toMatchObject({ atk: 500, def: 2000, keywords: ['spotlight'] });
    expect(tourVariant('neutral_stagehand_iwa', true)).toMatchObject({ atk: 500, def: 2500 });
    const run = freshBattle({ hand: ['neutral_harmony_trainee'] });
    const after = act(run, { type: 'SUMMON', handUid: 'h0', slot: 0, position: 'defense' });
    expect(after.battle!.goodMood).toBe(1);
    const up = freshBattle({ hand: ['neutral_harmony_trainee'] });
    up.battle!.hand[0].upgraded = true;
    const afterUp = act(up, { type: 'SUMMON', handUid: 'h0', slot: 0, position: 'defense' });
    expect(afterUp.battle!.goodMood).toBe(2);
  });

  it('热罐咖啡：回复 500（升级 1000）气场并抽 1 张牌', () => {
    const run = freshBattle({ hand: ['neutral_hot_coffee'], aura: 6000 });
    const after = act(run, { type: 'CAST_SPELL', handUid: 'h0' });
    expect(after.aura).toBe(6500);
    expect(after.battle!.hand).toHaveLength(1);
    expect(after.battle!.discard.some((c) => c.cardId === 'neutral_hot_coffee')).toBe(true);

    const up = freshBattle({ hand: ['neutral_hot_coffee'], aura: 6000 });
    up.battle!.hand[0].upgraded = true;
    expect(act(up, { type: 'CAST_SPELL', handUid: 'h0' }).aura).toBe(7000);
  });

  it('即兴吉他·涟：登场使敌方获得 2 层（升级 3 层）破防状态', () => {
    const run = freshBattle({ hand: ['neutral_rock_guitar'] });
    expect(act(run, { type: 'SUMMON', handUid: 'h0', slot: 0, position: 'attack' }).battle!.enemy.breakLayers).toBe(2);
    const up = freshBattle({ hand: ['neutral_rock_guitar'] });
    up.battle!.hand[0].upgraded = true;
    expect(act(up, { type: 'SUMMON', handUid: 'h0', slot: 0, position: 'attack' }).battle!.enemy.breakLayers).toBe(3);
  });

  it('深夜便利店：先结算回复再判定垂危（上限一半严格小于 4000）', () => {
    // 非垂危：6000 → 7000，不触发垂危
    const normal = freshBattle({ hand: ['neutral_night_store'], aura: 6000 });
    const n1 = act(normal, { type: 'CAST_SPELL', handUid: 'h0' });
    expect(n1.aura).toBe(7000);
    expect(n1.battle!.goodMood).toBe(0);
    expect(n1.battle!.hand).toHaveLength(0);

    // 2900 + 1000 = 3900 < 4000 → 垂危触发：+1 高扬、抽 1 张牌
    const critical = freshBattle({ hand: ['neutral_night_store'], aura: 2900 });
    const n2 = act(critical, { type: 'CAST_SPELL', handUid: 'h0' });
    expect(n2.aura).toBe(3900);
    expect(n2.battle!.goodMood).toBe(1);
    expect(n2.battle!.hand).toHaveLength(1);

    // 边界 3000 + 1000 = 4000，严格小于不成立 → 不触发
    const edge = freshBattle({ hand: ['neutral_night_store'], aura: 3000 });
    const n3 = act(edge, { type: 'CAST_SPELL', handUid: 'h0' });
    expect(n3.aura).toBe(4000);
    expect(n3.battle!.goodMood).toBe(0);
  });

  it('雨声录音棚（巡演持续 3）：连续 3 个己方回合开始抽 1 回 300，第 3 回合结束后进弃牌堆', () => {
    let cur = freshBattle({ hand: ['neutral_rain_studio'], aura: 6000 });
    cur = act(cur, { type: 'CAST_SPELL', handUid: 'h0', slot: 0 });
    expect(cur.battle!.programs[0]!.duration).toBe(3);
    for (let round = 1; round <= 3; round += 1) {
      // intentIndex 3：将怯场塞入弃牌堆而非手牌、不造成压力，保证手牌数与气场可精确断言
      cur.battle!.enemy.intentIndex = 3;
      cur = endTurnWithIntercept(cur);
      expect(cur.battle!.turn).toBe(round + 1);
      expect(cur.battle!.programs[0], `第 ${round} 次触发时仍在场`).toBeTruthy();
      expect(cur.battle!.programs[0]!.duration).toBe(3 - round);
      expect(cur.aura).toBe(6000 + round * 300);
      expect(cur.battle!.hand).toHaveLength(6); // 回合开始抽 5 + 雨声抽 1
    }
    // 第 3 回合结束：持续计数归零后破坏进入弃牌堆
    cur.battle!.enemy.intentIndex = 3;
    cur = endTurnWithIntercept(cur);
    expect(cur.battle!.programs[0]).toBeNull();
    expect(cur.battle!.discard.some((c) => c.cardId === 'neutral_rain_studio')).toBe(true);
    // 第 4 回合开始不再触发雨声效果：常规抽 5 张、气场不再增加
    cur.battle!.enemy.intentIndex = 3;
    cur = endTurnWithIntercept(cur);
    expect(cur.battle!.hand).toHaveLength(5);
    expect(cur.aura).toBe(6900);
  });

  it('灯光总监·澈：聚光登场选友方 +500 / +1000 舞台能力，结算待选后继续获得高扬', () => {
    const run = freshBattle({ hand: ['neutral_lighting_director'] });
    putUnit(run, 0, makeUnit('u1', 'white_stage_novice', false, 'attack'));
    const cast = act(run, { type: 'SUMMON', handUid: 'h0', slot: 1, position: 'attack' });
    expect(cast.battle!.pending?.kind).toBe('select_target');
    expect(cast.battle!.pending?.candidates).toContain('u1');
    const done = act(cast, { type: 'RESOLVE_PENDING', uid: 'u1' });
    const u1 = done.battle!.units.find((u) => u?.uid === 'u1')!;
    expect(atkOf(done, done.battle!, u1)).toBeGreaterThan(1000);
    expect(done.battle!.goodMood).toBe(1); // resume 后续 play(mood(1)) 正常执行
    expect(done.battle!.pending).toBeNull();
  });

  it('总导演·昴：交接 1 登场给另一友方舞台经验加成，并满足 2 守备时抽 1 张', () => {
    const run = freshBattle({ hand: ['neutral_chief_director'] });
    putUnit(run, 0, makeUnit('u1', 'white_stage_novice', false, 'defense'));
    putUnit(run, 1, makeUnit('u2', 'white_stage_novice', false, 'defense', { baseDef: 1000, defMod: 0 }));
    const beforeDef = defOf(run, run.battle!, run.battle!.units[1]!);
    const after = act(run, { type: 'SUMMON', handUid: 'h0', slot: 3, position: 'defense', relayUids: ['u1'] });
    expect(after.battle!.pending).toBeNull();
    const u2 = after.battle!.units.find((u) => u?.uid === 'u2')!;
    expect(defOf(after, after.battle!, u2) - beforeDef).toBe(1000);
    expect(after.battle!.hand).toHaveLength(1); // C_DEF2 满足抽 1 张
  });

  it('现场点歌（巡演）：查看牌库顶 2 选 1 后获得高扬（升级再抽 1）', () => {
    const run = freshBattle({
      hand: ['neutral_song_request'],
      deck: ['white_trainee_rin', 'red_cheer_squad', 'basic_haruchun', 'basic_haruchun'],
    });
    const cast = act(run, { type: 'CAST_SPELL', handUid: 'h0' });
    expect(cast.battle!.pending?.kind).toBe('pick_top2');
    const done = act(cast, { type: 'RESOLVE_PENDING', uid: 'k0' });
    expect(done.battle!.pending).toBeNull();
    expect(done.battle!.hand.map((c) => c.cardId)).toEqual(['white_trainee_rin']);
    expect(done.battle!.goodMood).toBe(1);

    const up = freshBattle({
      hand: ['neutral_song_request'],
      deck: ['white_trainee_rin', 'red_cheer_squad', 'basic_haruchun', 'basic_haruchun'],
    });
    up.battle!.hand[0].upgraded = true;
    const castUp = act(up, { type: 'CAST_SPELL', handUid: 'h0' });
    const doneUp = act(castUp, { type: 'RESOLVE_PENDING', uid: 'k0' });
    expect(doneUp.battle!.pending).toBeNull();
    expect(doneUp.battle!.hand).toHaveLength(2);
    expect(doneUp.battle!.goodMood).toBe(2);
  });

  it('星见传说·翎（巡演交接 2）：聚光迷人，非垂危与垂危分支互斥结算', () => {
    const run = freshBattle({ hand: ['neutral_star_legend_ling'], aura: 6000 });
    putUnit(run, 0, makeUnit('u1', 'white_stage_novice', false, 'attack'));
    putUnit(run, 1, makeUnit('u2', 'white_stage_novice', false, 'attack'));
    const m0 = run.battle!.enemy.momentum;
    const after = act(run, { type: 'SUMMON', handUid: 'h0', slot: 3, position: 'attack', relayUids: ['u1', 'u2'] });
    expect(after.battle!.enemy.momentum).toBe(m0 - 1500);
    expect(after.aura).toBe(7000);
    expect(after.battle!.units.find((u) => u?.uid === 'h0')?.keywords).toEqual(
      expect.arrayContaining(['spotlight', 'charm']),
    );

    const crit = freshBattle({ hand: ['neutral_star_legend_ling'], aura: 3000 });
    putUnit(crit, 0, makeUnit('u1', 'white_stage_novice', false, 'attack'));
    putUnit(crit, 1, makeUnit('u2', 'white_stage_novice', false, 'attack'));
    const mc = crit.battle!.enemy.momentum;
    const afterCrit = act(crit, { type: 'SUMMON', handUid: 'h0', slot: 3, position: 'attack', relayUids: ['u1', 'u2'] });
    expect(afterCrit.battle!.enemy.momentum).toBe(mc - 2500);
    expect(afterCrit.aura).toBe(5000); // 3000 + 2000，不叠加基础 1000
  });

  it('星见大合唱（巡演）：声势伤害 + 高扬，不少于 3 角色追加伤害与抽牌', () => {
    const solo = freshBattle({ hand: ['neutral_star_chorus'] });
    putUnit(solo, 0, makeUnit('u1', 'white_stage_novice', false, 'attack'));
    const m1 = solo.battle!.enemy.momentum;
    const s1 = act(solo, { type: 'CAST_SPELL', handUid: 'h0' });
    expect(s1.battle!.enemy.momentum).toBe(m1 - 1500); // 高扬前先结算第一段伤害
    expect(s1.battle!.goodMood).toBe(1);
    expect(s1.battle!.hand).toHaveLength(0);

    const trio = freshBattle({ hand: ['neutral_star_chorus'] });
    putUnit(trio, 0, makeUnit('u1', 'white_stage_novice', false, 'attack'));
    putUnit(trio, 1, makeUnit('u2', 'white_stage_novice', false, 'attack'));
    putUnit(trio, 2, makeUnit('u3', 'white_stage_novice', false, 'attack'));
    const m3 = trio.battle!.enemy.momentum;
    const t3 = act(trio, { type: 'CAST_SPELL', handUid: 'h0' });
    // 第一段 1500（高扬 0）→ 第二段 500 × 1.5（1 层高扬）= 750 → 共 2250；同时抽 1 张
    expect(t3.battle!.enemy.momentum).toBe(m3 - 2250);
    expect(t3.battle!.goodMood).toBe(1);
    expect(t3.battle!.hand).toHaveLength(1);
  });
});
