/**
 * R3 自动对局自测：见习档案（仅 N/R 池）下 4 位 Center 的 0 级巡演通关率与节奏基线。
 * 使用 tests/tourBot.ts 的贪心策略机器人，固定 6 个种子 × 4 位 Center；结果可复现。
 * 当前规则：回合结束时弃掉全部手牌，下回合开始抽 5 张（第 1 回合为起手 4 + 抽 1）。
 * 轻量解锁只解锁内容与难度，不应造成「不刷不能玩」；若未来平衡调整导致通关率下降，本测试会给出预警。
 */
import { describe, expect, it } from 'vitest';
import { createTourRun, emptyArchive } from '../src/game/tour';
import type { TourRunState } from '../src/game/tour';
import { playFullRun } from './tourBot';

const CENTERS = ['hero_nagisa', 'hero_rinne', 'hero_mio', 'hero_kihou'] as const;
const SEEDS = [8919, 16838, 24757, 32676, 40595, 48514];

interface CenterSummary {
  heroId: string;
  clears: number;
  scoreAvg: number;
  battlesAvg: number;
  turnsAvg: number;
  actionsAvg: number;
  defeats: string[];
}

function runCenter(heroId: string): CenterSummary {
  let clears = 0;
  let scoreSum = 0;
  let battlesSum = 0;
  let turnsSum = 0;
  let actionsSum = 0;
  const defeats: string[] = [];
  for (const seed of SEEDS) {
    const run = createTourRun(heroId, 0, seed, emptyArchive(), 1000);
    const { run: end, stats } = playFullRun(run);
    expect(end.result, `${heroId} seed=${seed} 不应卡死（STALL）`).toBeTruthy();
    expect(end.phase).toBe('result');
    if (end.result!.result === 'clear') {
      clears += 1;
      expect(end.result!.bossesDefeated).toEqual([1, 2, 3]);
    } else {
      defeats.push(`${seed}@act${end.act}`);
    }
    scoreSum += end.result!.score;
    battlesSum += stats.battles;
    turnsSum += stats.battleTurns;
    actionsSum += stats.actions;
  }
  return {
    heroId,
    clears,
    scoreAvg: Math.round(scoreSum / SEEDS.length),
    battlesAvg: battlesSum / SEEDS.length,
    turnsAvg: turnsSum / SEEDS.length,
    actionsAvg: Math.round(actionsSum / SEEDS.length),
    defeats,
  };
}

describe('R3 自动对局自测：见习档案 0 级巡演', () => {
  it('4 位 Center 均能以见习档案通关（每位至少 4/6），且平均演出场次保持在 7.5–12.5 场', () => {
    const summaries = CENTERS.map((heroId) => runCenter(heroId));
    // 输出基线表（供 README / 平衡文档记录）
    for (const s of summaries) {
      // eslint-disable-next-line no-console
      console.log(
        `${s.heroId}: clear ${s.clears}/${SEEDS.length} · scoreAvg ${s.scoreAvg} · battlesAvg ${s.battlesAvg.toFixed(1)} · turnsAvg ${s.turnsAvg.toFixed(1)} · actionsAvg ${s.actionsAvg}${
          s.defeats.length > 0 ? ` · defeats ${s.defeats.join(',')}` : ''
        }`,
      );
      expect(s.clears, `${s.heroId} 见习通关率过低：${s.clears}/6（失败：${s.defeats.join(',')}）`).toBeGreaterThanOrEqual(4);
      // 卡池扩充会改变固定种子的奖励 / 洗牌轨迹：允许偶发 1 局早期失利，但平均场次不得过低
      expect(s.battlesAvg, s.heroId).toBeGreaterThanOrEqual(7.5);
      expect(s.battlesAvg, s.heroId).toBeLessThanOrEqual(12.5);
      expect(s.turnsAvg, s.heroId).toBeGreaterThan(15);
      expect(s.turnsAvg, s.heroId).toBeLessThan(90);
    }
    const totalClears = summaries.reduce((a, s) => a + s.clears, 0);
    expect(totalClears).toBeGreaterThanOrEqual(20); // ≥ 83%（24 局）
  }, 120000);

  it('自动对局全程不依赖任何档案永久数值成长（初始气场 / 牌组 / 道具恒定）', () => {
    const run: TourRunState = createTourRun('hero_nagisa', 0, 2, emptyArchive(), 1000);
    expect(run.unlocks.tier).toBe('trainee');
    expect(run.unlocks.srCards).toHaveLength(0);
    expect(run.aura).toBe(8000);
    expect(run.maxAura).toBe(8000);
    expect(run.deck).toHaveLength(10);
    const { run: end } = playFullRun(run);
    expect(end.result?.result).toBe('clear');
  }, 120000);
});
