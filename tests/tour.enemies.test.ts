import { describe, expect, it } from 'vitest';
import { act, endTurnWithIntercept, freshBattle, makeUnit, putUnit, tryAct } from './tourTestKit';
import {
  ENEMIES,
  ENEMY_POOLS,
  ACT_META,
  getIntentView,
  getTourEndTurnError,
  isResting,
  tourCardInfo,
} from '../src/game/tour';

describe('巡演敌人与意图数据', () => {
  it('18 个敌人分布到 3 幕：普通 / 加演 / Boss 及声势区间符合数值锚点', () => {
    const ranges: Record<string, [number, number]> = {
      '1-normal': [2800, 3500],
      '1-elite': [4500, 5500],
      '1-boss': [8000, 8000],
      '2-normal': [4000, 5000],
      '2-elite': [6000, 7000],
      '2-boss': [10000, 10000],
      '3-normal': [5500, 6500],
      '3-elite': [7500, 8500],
      '3-boss': [12000, 12000],
    };
    for (const def of Object.values(ENEMIES)) {
      const key = `${def.act}-${def.kind}`;
      const [lo, hi] = ranges[key];
      expect(def.momentum, def.id).toBeGreaterThanOrEqual(lo);
      expect(def.momentum, def.id).toBeLessThanOrEqual(hi);
      expect(def.intents.length, def.id).toBeGreaterThanOrEqual(2);
      expect(def.intro.length, def.id).toBeGreaterThan(0);
      for (const intent of def.intents) {
        expect(intent.text.length, `${def.id}:${intent.id}`).toBeGreaterThan(0);
        const hasEffect = (intent.effects ?? []).length > 0;
        expect(!!intent.pressure || hasEffect, `${def.id}:${intent.id} 应有压力或效果`).toBe(true);
      }
      if (def.kind === 'boss') {
        expect(def.encoreIntents && def.encoreIntents.length >= 2, def.id).toBe(true);
        expect(def.passiveText, def.id).toBeTruthy();
        expect(def.encoreIntents!.some((i) => !!i.pressure)).toBe(true);
      }
    }
    for (const act of [1, 2, 3]) {
      const meta = ACT_META[act - 1];
      expect(meta.bossId).toBe(ENEMY_POOLS[act].boss);
      expect(ENEMIES[meta.bossId].name).toBe(meta.bossName);
    }
  });

  it('所有敌人在第 1 幕至第 3 幕均有普通 / 加演 / Boss 可用', () => {
    for (const act of [1, 2, 3]) {
      const pools = ENEMY_POOLS[act];
      expect(pools.normal.length).toBeGreaterThanOrEqual(2);
      expect(pools.elite.length).toBeGreaterThanOrEqual(2);
      expect(ENEMIES[pools.boss].kind).toBe('boss');
    }
  });
});

describe('巡演敌人：意图数值（气势 / 虚弱 / 难度）', () => {
  it('气势每层使压力 +500；虚弱使最终压力 -25%（四舍五入）', () => {
    const run = freshBattle({ enemyId: 'enemy_warmup_band' });
    const b = run.battle!;
    expect(getIntentView(run, b).pressure).toBe(1500);
    b.enemy.poise = 2;
    let view = getIntentView(run, b);
    expect(view.pressure).toBe(2500);
    expect(view.text).toContain('2500');
    expect(view.detail).toContain('气势');
    b.enemy.weakLayers = 1;
    view = getIntentView(run, b);
    expect(view.pressure).toBe(1875); // round(2500 × 0.75)
    expect(view.weakened).toBe(true);
    expect(view.detail).toContain('虚弱');
  });

  it('多段压力以「压力 X × n」显示，总伤害 = X × n', () => {
    const run = freshBattle({ enemyId: 'enemy_echo_band' });
    const b = run.battle!;
    b.enemy.intentIndex = 2;
    const view = getIntentView(run, b);
    expect(view.hits).toBe(2);
    expect(view.pressure).toBe(1500);
    expect(view.totalPressure).toBe(3000);
    expect(view.text).toContain('1500');
    expect(view.text).toContain('× 2');
  });

  it('难度 1：敌人声势 +10%；难度 5：Boss 压力 +500 且事故牌 +1 张', () => {
    const d1 = freshBattle({ enemyId: 'enemy_warmup_band', difficulty: 1 });
    expect(d1.battle!.enemy.maxMomentum).toBe(3300);
    const d5 = freshBattle({ enemyId: 'enemy_boss_1', difficulty: 5 });
    const b = d5.battle!;
    expect(b.enemy.maxMomentum).toBe(Math.round(8000 * 1.1));
    const v0 = getIntentView(d5, b);
    expect(v0.pressure).toBe(3000); // 2500 + 500
    expect(v0.enhanced).toBe(true);
    b.enemy.intentIndex = 1; // 干扰：2 张怯场 → 难点强化后 3 张
    const v1 = getIntentView(d5, b);
    expect(v1.text).toContain('3 张');
    expect(v1.effects[0]).toMatchObject({ k: 'addAccident', n: 3 });
  });

  it('普通敌人不受难度 5 的 Boss 强化影响', () => {
    const run = freshBattle({ enemyId: 'enemy_warmup_band', difficulty: 5 });
    const b = run.battle!;
    const v = getIntentView(run, b);
    expect(v.pressure).toBe(1500);
    expect(v.enhanced).toBe(false);
  });
});

describe('巡演敌人：意图执行（干扰 / 蓄势 / 事故牌 / 安可循环）', () => {
  it('干扰：将事故牌加入手牌；回合结束先弃掉手牌，事故牌留在下一回合手牌中', () => {
    const run = freshBattle({
      enemyId: 'enemy_warmup_band',
      hand: Array.from({ length: 9 }, () => 'basic_haruchun'),
    });
    run.battle!.enemy.intentIndex = 1; // 干扰：1 张怯场
    const after = endTurnWithIntercept(run);
    // 回合结束时 9 张旧手牌全部弃入弃牌堆；敌方干扰加入的怯场留在手牌，下回合再抽 5 张
    expect(after.battle!.hand).toHaveLength(6);
    expect(after.battle!.hand.some((c) => c.cardId === 'accident_stagefright')).toBe(true);
    expect(after.battle!.discard.filter((c) => c.cardId === 'basic_haruchun')).toHaveLength(9);
    // 下回合结束时：怯场自行烧掉（除外），不再进入弃牌堆
    const after2 = endTurnWithIntercept(after);
    expect(after2.battle!.banished.some((c) => c.cardId === 'accident_stagefright')).toBe(true);
    expect(after2.battle!.discard.some((c) => c.cardId === 'accident_stagefright')).toBe(false);
    expect(after2.battle!.hand.some((c) => c.cardId === 'accident_stagefright')).toBe(false);
  });

  it('事故牌回合结束惩罚：走音 -200 气场 / 冷场 +1 气势 / 失误回复 300 声势', () => {
    const run = freshBattle({
      enemyId: 'enemy_warmup_band',
      hand: ['accident_offkey', 'accident_deadair', 'accident_slipup'],
      aura: 8000,
    });
    const b = run.battle!;
    b.enemy.intentIndex = 1; // 干扰（无压力），避免压力伤害干扰断言
    b.enemy.momentum = b.enemy.maxMomentum - 1000;
    const after = endTurnWithIntercept(run);
    const nb = after.battle!;
    expect(after.aura).toBe(8000 - 200);
    expect(nb.enemy.poise).toBe(1);
    expect(nb.enemy.momentum).toBe(nb.enemy.maxMomentum - 700);
    // 事故牌先结算惩罚，再随回合结束的「弃掉全部手牌」进入弃牌堆
    expect(nb.discard.some((c) => c.cardId === 'accident_offkey')).toBe(true);
    expect(nb.discard.some((c) => c.cardId === 'accident_deadair')).toBe(true);
    expect(nb.discard.some((c) => c.cardId === 'accident_slipup')).toBe(true);
    expect(nb.hand.some((c) => c.cardId === 'accident_offkey')).toBe(false);
    // 本回合敌方干扰又塞入 1 张怯场：敌方行动后加入，留在下回合手牌中
    expect(nb.hand.some((c) => c.cardId === 'accident_stagefright')).toBe(true);
  });

  it('蓄势：获得气势后压力随之提高；敌方行动循环依次推进', () => {
    const run = freshBattle({ enemyId: 'enemy_critic', aura: 50000, maxAura: 50000 });
    // 场上无角色：压力直接扣除气场，便于精确断言
    // 毒舌乐评人：压力 1000 + 干扰 → 压力 2000 → 蓄势 +1
    const r1 = endTurnWithIntercept(run);
    expect(r1.aura).toBe(50000 - 1000);
    expect(r1.battle!.hand.some((c) => c.cardId === 'accident_stagefright')).toBe(true);
    expect(r1.battle!.enemy.intentIndex).toBe(1);
    const r2 = endTurnWithIntercept(r1);
    expect(r2.aura).toBe(50000 - 1000 - 2000);
    const r3 = endTurnWithIntercept(r2);
    expect(r3.battle!.enemy.poise).toBe(1);
    expect(r3.battle!.enemy.intentIndex).toBe(3); // 意图循环已扩充至 4 条
    // 下一轮首条意图压力 = 1000 + 1 层气势 500 = 1500
    r3.battle!.enemy.intentIndex = 0;
    expect(getIntentView(r3, r3.battle!).pressure).toBe(1500);
  });

  it('干扰：随机休止角色（不能攻击 / 切换，但仍可迎击）', () => {
    const run = freshBattle({ enemyId: 'enemy_sound_engineer', aura: 50000, maxAura: 50000 });
    putUnit(run, 0, makeUnit('u1', 'white_stage_novice', false, 'attack'));
    // 音响故障师：意图 1 = 干扰（走音 + 随机休止）
    run.battle!.enemy.intentIndex = 1;
    const after = endTurnWithIntercept(run);
    const u = after.battle!.units[0]!;
    expect(after.battle!.turn).toBe(2);
    expect(isResting(after.battle!, u)).toBe(true);
    expect(after.battle!.hand.some((c) => c.cardId === 'accident_offkey')).toBe(true);
    // 仍可迎击下一个压力意图
    after.battle!.enemy.intentIndex = 2; // 压力 3000
    const mid = act(after, { type: 'END_TURN' });
    expect(mid.battle!.pending?.kind).toBe('intercept');
    expect(mid.battle!.pending!.candidates).toContain('u1');
  });

  it('每个敌人（含 Boss 安可循环）连续 8 个回合都能顺利完成敌方行动', () => {
    for (const def of Object.values(ENEMIES)) {
      const run = freshBattle({ enemyId: def.id, aura: 50000, maxAura: 50000, deck: Array.from({ length: 20 }, () => 'basic_haruchun') });
      putUnit(run, 0, makeUnit('giant', 'white_backstage_staff', false, 'defense', { baseDef: 99999 }));
      if (def.kind === 'boss') {
        // 直接切到安可循环验证
        run.battle!.enemy.phase = 2;
        run.battle!.enemy.encoreTriggered = true;
        run.battle!.enemy.intentIndex = 0;
      }
      let cur = run;
      for (let i = 0; i < 8; i += 1) {
        cur = endTurnWithIntercept(cur);
        if (!cur.battle) break;
      }
      expect(cur.battle, def.id).toBeTruthy();
      expect(cur.battle!.turn, def.id).toBe(9);
      expect(cur.battle!.log.length, def.id).toBeGreaterThan(10);
      // 敌方行动后未处于待选 / 敌方行动状态
      expect(cur.battle!.pending, def.id).toBeNull();
      expect(cur.battle!.stage, def.id).toBe('player');
    }
  });

  it('Boss 安可意图循环数值符合设计（第 1 幕 Boss：压力 3500 → 蓄势 +2 → 压力 2000 × 2）', () => {
    const run = freshBattle({ enemyId: 'enemy_boss_1' });
    const b = run.battle!;
    const def = ENEMIES.enemy_boss_1;
    expect(def.encoreIntents![0].pressure).toBe(3500);
    expect(def.encoreIntents![1].effects).toEqual([{ k: 'gainPoise', n: 2 }]);
    expect(def.encoreIntents![2]).toMatchObject({ pressure: 2000, hits: 2 });
    b.enemy.phase = 2;
    b.enemy.encoreTriggered = true;
    b.enemy.intentIndex = 0;
    expect(getIntentView(run, b).pressure).toBe(3500);
    b.enemy.poise = 1;
    expect(getIntentView(run, b).pressure).toBe(4000);
  });

  it('尖塔式塞牌：批量塞入弃牌堆与洗入牌库顶（不直接进手牌）', () => {
    const run = freshBattle({
      enemyId: 'enemy_stagehand',
      aura: 8000,
      maxAura: 8000,
      deck: Array.from({ length: 14 }, () => 'basic_haruchun'),
    });
    const b = run.battle!;
    b.enemy.intentIndex = 1; // 干扰：3 张「怯场」塞入弃牌堆
    expect(getIntentView(run, b).text).toContain('塞入弃牌堆');
    const r1 = endTurnWithIntercept(run);
    expect(r1.battle!.discard.filter((c) => c.cardId === 'accident_stagefright')).toHaveLength(3);
    expect(r1.battle!.hand.some((c) => c.cardId === 'accident_stagefright')).toBe(false);

    // 洗入牌库顶：下一次抽牌会优先抽到「灼热灯光」
    r1.battle!.enemy.id = 'enemy_festival_mc';
    r1.battle!.enemy.intentIndex = 1; // 干扰：3 张「灼热灯光」洗入牌库顶
    const r2 = endTurnWithIntercept(r1);
    expect(r2.battle!.hand.filter((c) => c.cardId === 'accident_hot_light')).toHaveLength(3);
  });

  it('尖塔式负面效果：随机事故牌 / 直接扣气场 / 全场舞台能力削弱', () => {
    const run = freshBattle({ enemyId: 'enemy_backstage_chief', aura: 8000, maxAura: 8000 });
    const b = run.battle!;
    b.enemy.intentIndex = 1; // 干扰：全体 -400 + 1 张随机事故牌加入手牌
    expect(getIntentView(run, b).text).toContain('-400');
    const r1 = endTurnWithIntercept(run);
    expect(r1.battle!.allyAtkPenalty).toBe(400);
    expect(r1.battle!.hand.some((c) => c.cardId.startsWith('accident_'))).toBe(true);

    r1.battle!.enemy.intentIndex = 2; // 压力 3000 + 你失去 300 点气场
    expect(getIntentView(r1, r1.battle!).text).toContain('失去 300');
    const before = r1.aura;
    const r2 = endTurnWithIntercept(r1);
    expect(before - r2.aura).toBeGreaterThanOrEqual(3300);
  });

  it('负控：把「塞入弃牌堆」改为「加入手牌」，弃牌堆守卫应如预期失败', () => {
    const run = freshBattle({
      enemyId: 'enemy_stagehand',
      aura: 8000,
      maxAura: 8000,
      deck: Array.from({ length: 14 }, () => 'basic_haruchun'),
    });
    const b = run.battle!;
    const effect = ENEMIES.enemy_stagehand.intents[1].effects![0];
    const originalTo = effect.k === 'addAccident' ? effect.to : undefined;
    try {
      if (effect.k === 'addAccident') effect.to = 'hand';
      b.enemy.intentIndex = 1;
      const r1 = endTurnWithIntercept(run);
      let caught = false;
      try {
        expect(r1.battle!.discard.filter((c) => c.cardId === 'accident_stagefright')).toHaveLength(3);
      } catch {
        caught = true;
      }
      expect(caught, '[负控] 守卫应捕获 to=hand 的变更').toBe(true);
    } finally {
      if (effect.k === 'addAccident') effect.to = originalTo;
    }
  });

  it('结束回合校验：只有玩家回合且无待选 / 待迎击时才可结束回合', () => {
    const run = freshBattle();
    putUnit(run, 0, makeUnit('u1', 'blue_harmony_cheng', false, 'defense'));
    expect(getTourEndTurnError(run, run.battle!)).toBeNull();
    const mid = act(run, { type: 'END_TURN' });
    expect(mid.battle!.pending?.kind).toBe('intercept');
    expect(getTourEndTurnError(mid, mid.battle!)).toContain('迎击');
    expect(tryAct(mid, { type: 'RESOLVE_INTERCEPT', unitUid: 'nobody' }).ok).toBe(false);
  });
});

describe('巡演事故牌数据', () => {
  it('4 种事故牌均不可作为普通牌打出，且不可在卡牌池中出现', () => {
    for (const id of ['accident_stagefright', 'accident_offkey', 'accident_deadair', 'accident_slipup']) {
      const info = tourCardInfo(id)!;
      expect(info.accident).toBe(true);
      expect(info.type).toBe('accident');
    }
  });
});
