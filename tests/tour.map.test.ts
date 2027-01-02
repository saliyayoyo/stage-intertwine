import { describe, expect, it } from 'vitest';
import {
  NODE_META,
  availableNodes,
  generateActMap,
  mapNodesOfCol,
  validateActMap,
} from '../src/game/tour/map';
import { LANE_META } from '../src/game/tour/map';
import { ACT_META } from '../src/game/tour/data';

describe('巡演日程表（地图）生成', () => {
  it('100 个种子 × 3 幕全部满足约束（7 列 / 固定起终 / 节点数量 / 无死路）', () => {
    for (let seed = 1; seed <= 100; seed += 1) {
      for (let act = 1; act <= 3; act += 1) {
        const map = generateActMap(act, seed);
        const errors = validateActMap(map);
        expect(errors, `seed=${seed} act=${act}: ${errors.join('; ')}`).toEqual([]);
        expect(map.act).toBe(act);
        expect(map.bossId).toBe(ACT_META[act - 1].bossId);
      }
    }
  });

  it('每幕固定：第 1 列 1 个演出、第 7 列 1 个 Boss；至少 2 排练 / 1 加演 / 1 休整 / 1 外景', () => {
    for (const seed of [3, 17, 42, 99, 2026]) {
      for (let act = 1; act <= 3; act += 1) {
        const map = generateActMap(act, seed);
        expect(mapNodesOfCol(map, 0)).toHaveLength(1);
        expect(mapNodesOfCol(map, 0)[0].type).toBe('performance');
        expect(mapNodesOfCol(map, 6)).toHaveLength(1);
        expect(mapNodesOfCol(map, 6)[0].type).toBe('boss');
        const count = (t: string) => map.nodes.filter((n) => n.type === t).length;
        expect(count('rehearsal')).toBeGreaterThanOrEqual(2);
        expect(count('elite')).toBe(1);
        expect(count('rest')).toBeGreaterThanOrEqual(1);
        expect(count('event')).toBeGreaterThanOrEqual(1);
        expect(mapNodesOfCol(map, 5).some((n) => n.type === 'rest')).toBe(true);
      }
    }
  });

  it('同一种子生成结果可复现，不同种子产生差异', () => {
    const a = generateActMap(1, 777);
    const b = generateActMap(1, 777);
    expect(a).toEqual(b);
    const signatures = new Set<string>();
    for (let seed = 1; seed <= 20; seed += 1) {
      const m = generateActMap(1, seed);
      signatures.add(m.nodes.map((n) => `${n.col}:${n.type}`).join('|'));
    }
    expect(signatures.size).toBeGreaterThan(3);
  });

  it('加演所在列只含战斗节点，路线战斗数控制在 3–4 场', () => {
    for (let seed = 1; seed <= 50; seed += 1) {
      const map = generateActMap(1 + (seed % 3), seed);
      const elite = map.nodes.find((n) => n.type === 'elite')!;
      const colNodes = map.nodes.filter((n) => n.col === elite.col);
      expect(colNodes.every((n) => n.type === 'elite' || n.type === 'performance')).toBe(true);
      // 任意一条从起点到 Boss 的路径：战斗数 = 1（第 1 列）+ 1（精英列）+ 0..1（额外演出）+ 1（Boss）
      let minBattles = Infinity;
      let maxBattles = 0;
      const walk = (id: string, battles: number) => {
        const node = map.nodes.find((n) => n.id === id)!;
        const isBattle = ['performance', 'elite', 'boss'].includes(node.type);
        const nextBattles = battles + (isBattle ? 1 : 0);
        if (node.col === 6) {
          minBattles = Math.min(minBattles, nextBattles);
          maxBattles = Math.max(maxBattles, nextBattles);
          return;
        }
        for (const next of node.next) walk(next, nextBattles);
      };
      walk(mapNodesOfCol(map, 0)[0].id, 0);
      expect(minBattles).toBeGreaterThanOrEqual(3);
      expect(maxBattles).toBeLessThanOrEqual(4);
    }
  });

  it('SP 排练按概率出现（约 15%），且只出现在排练节点上', () => {
    let sp = 0;
    let total = 0;
    for (let seed = 1; seed <= 100; seed += 1) {
      for (const act of [1, 2, 3]) {
        const map = generateActMap(act, seed);
        for (const n of map.nodes) {
          if (n.sp) {
            expect(n.type).toBe('rehearsal');
            sp += 1;
          }
          if (n.type === 'rehearsal') total += 1;
        }
      }
    }
    expect(sp).toBeGreaterThan(0);
    expect(sp / total).toBeLessThan(0.4);
  });

  it('可达节点：起点列为第 1 列；之后仅为当前节点连边指向的下一列节点；无死路', () => {
    const map = generateActMap(1, 20261216);
    const first = availableNodes(map, 0, null);
    expect(first.map((n) => n.type)).toEqual(['performance']);
    const firstNode = first[0];
    const next = availableNodes(map, 1, firstNode.id);
    expect(next.length).toBeGreaterThanOrEqual(1);
    expect(next.every((n) => firstNode.next.includes(n.id))).toBe(true);
    // 不可达节点不会出现在可用列表
    const fake = mapNodesOfCol(map, 1).find((n) => !firstNode.next.includes(n.id));
    if (fake) expect(next.some((n) => n.id === fake.id)).toBe(false);
    // 每个节点都有后继直到 Boss
    for (const node of map.nodes) {
      if (node.col < 6) expect(node.next.length).toBeGreaterThan(0);
      else expect(node.type).toBe('boss');
    }
  });

  it('validateActMap 能识别被破坏的地图（负控）', () => {
    const map = generateActMap(1, 5);
    const broken = structuredClone(map);
    // 删掉加演
    broken.nodes = broken.nodes.filter((n) => n.type !== 'elite');
    for (const n of broken.nodes) n.next = n.next.filter((id) => broken.nodes.some((x) => x.id === id));
    expect(validateActMap(broken).length).toBeGreaterThan(0);
    const broken2 = structuredClone(map);
    const first = broken2.nodes.find((n) => n.col === 0)!;
    first.next = [];
    expect(validateActMap(broken2).some((e) => e.includes('死路'))).toBe(true);
  });

  it('节点元信息覆盖全部 9 类节点（含未知行程）', () => {
    for (const type of ['performance', 'elite', 'rehearsal', 'rest', 'shop', 'event', 'chest', 'mystery', 'boss'] as const) {
      expect(NODE_META[type].label.length).toBeGreaterThan(0);
      expect(NODE_META[type].icon.length).toBeGreaterThan(0);
      expect(NODE_META[type].desc.length).toBeGreaterThan(0);
    }
    expect(LANE_META.steady.short).toBe('稳');
    expect(LANE_META.risk.short).toBe('险');
  });

  it('双轨分叉：第 2–5 列至少 3 列有分支，所有节点有稳妥 / 冒险标签，且含未知行程', () => {
    for (let seed = 1; seed <= 60; seed += 1) {
      for (let act = 1; act <= 3; act += 1) {
        const map = generateActMap(act, seed);
        const branchCols = [1, 2, 3, 4].filter((c) => mapNodesOfCol(map, c).length >= 2);
        expect(branchCols.length, `seed=${seed} act=${act}`).toBeGreaterThanOrEqual(3);
        const lanes = new Set<string>();
        for (const n of map.nodes) {
          expect(n.lane, `${n.id} 应有路线标签`).toBeTruthy();
          expect(['steady', 'risk']).toContain(n.lane);
          lanes.add(n.lane!);
        }
        expect(lanes).toEqual(new Set(['steady', 'risk']));
        expect(map.nodes.some((n) => n.type === 'mystery'), `seed=${seed} act=${act} 应有未知节点`).toBe(true);
      }
    }
  });

  it('validateActMap 能识别非法路线标签（负控）', () => {
    const map = generateActMap(1, 42);
    const broken = structuredClone(map);
    broken.nodes[1].lane = 'risky' as 'steady';
    expect(validateActMap(broken).some((e) => e.includes('路线标签非法'))).toBe(true);
  });
});
