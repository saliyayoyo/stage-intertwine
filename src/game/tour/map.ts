/**
 * 巡演日程表（每幕 7 列地图）生成与校验。
 * 结构：第 1 列固定「演出」；第 2–5 列混合节点；第 6 列「休整 / 事务所」；第 7 列固定 Boss。
 * 保证：每幕至少 2 个排练、1 个加演（只在战斗列，必经）、1 个外景、第 6 列至少 1 个休整；
 *       额外演出 0–1 个（可选战斗，使每幕战斗数 3–4）；路线分叉汇合且无死路。
 */
import { actMeta } from './data';
import { makeRng, seedFrom, tourInt, tourRand, type RngHolder } from './rng';
import type { TourActMap, TourMapNode, TourNodeType } from './types';

export const NODE_META: Record<TourNodeType, { label: string; icon: string; desc: string }> = {
  performance: { label: '演出', icon: '♪', desc: '普通舞台竞演：星屑 12–18、粉丝 +10、卡牌三选一' },
  elite: { label: '加演', icon: '★', desc: '精英舞台：星屑 25–30、粉丝 +25、高稀有度卡牌三选一、演出道具 ×1' },
  rehearsal: { label: '排练', icon: '✎', desc: '三属性选一 +2；选当前最高项额外回复 200 气场；SP 排练 +3 并二选一拿牌' },
  rest: { label: '休整', icon: '☕', desc: '休息（回复最大气场 30%）/ 精进（升级 1 张牌）/ 直接离开' },
  shop: { label: '事务所', icon: '◈', desc: '买卡牌 / 道具 / 特调；删牌、精进、整理台本' },
  event: { label: '外景', icon: '✉', desc: '随机事件：属性 / 星屑 / 粉丝 / 道具 / 卡牌 / 代价' },
  chest: { label: '物资', icon: '✦', desc: '开箱：随机演出道具 ×1 + 星屑 10–20' },
  mystery: { label: '未知', icon: '?', desc: '神秘行程：可能是外景 / 物资 / 排练 / 突发演出，进场后揭晓' },
  boss: { label: '专场 Live', icon: '♛', desc: '幕终 Boss（二阶段安可）：星屑 40–50、粉丝 +50、稀有牌三选一' },
};

/** 路线倾向元信息：参考《杀戮尖塔》的「稳妥补给线 vs 高风险高收益线」 */
export const LANE_META: Record<'steady' | 'risk', { label: string; short: string; desc: string }> = {
  steady: { label: '稳妥线', short: '稳', desc: '排练 / 外景 / 休整 / 事务所：属性与补给优先，风险低' },
  risk: { label: '冒险线', short: '险', desc: '加演 / 演出 / 物资 / 未知：星屑与卡牌收益更高，风险也更高' },
};

interface RawNode {
  type: TourNodeType;
  lane?: 'steady' | 'risk';
  sp?: boolean;
  enemyId?: string;
}

const BATTLE_TYPES: TourNodeType[] = ['elite', 'performance'];
const STEADY_TYPES: TourNodeType[] = ['rehearsal', 'rest', 'shop', 'event', 'performance'];
const RISK_TYPES: TourNodeType[] = ['elite', 'performance', 'chest', 'mystery', 'event', 'boss'];

/**
 * 每幕 7 列日程表：参考《杀戮尖塔》的双轨分叉 / 汇合设计。
 * 第 1 列固定演出，第 7 列固定 Boss；第 2–5 列为「稳妥线 / 冒险线」双轨，
 * 其中一列为「加演 or 普通演出」的抉择分叉；第 6 列为休整与补给。
 * 保证：每幕 ≥2 排练、1 加演、1 外景、1 休整；每列 1–3 节点；无死路、全可达。
 */
export function generateActMap(act: number, seed: number): TourActMap {
  const rng: RngHolder = makeRng(seedFrom(seed, `tour-map-${act}`));
  const cols: RawNode[][] = Array.from({ length: 7 }, () => []);
  const meta = actMeta(act);

  const add = (col: number, node: RawNode): boolean => {
    if (col < 0 || col > 6 || cols[col].length >= 3) return false;
    if (cols[col].some((n) => n.type === node.type)) return false;
    cols[col].push(node);
    return true;
  };
  const countType = (type: TourNodeType): number =>
    cols.reduce((sum, list) => sum + list.filter((n) => n.type === type).length, 0);

  // 第 1 列：固定演出；第 7 列：固定 Boss
  cols[0].push({ type: 'performance', lane: 'steady' });
  cols[6].push({ type: 'boss', lane: 'risk', enemyId: meta.bossId });

  // 第 2–5 列：选 1 列做「加演（险） / 普通演出（稳）」抉择分叉
  const battleCol = 1 + tourInt(rng, 4);
  add(battleCol, { type: 'elite', lane: 'risk' });
  add(battleCol, { type: 'performance', lane: 'steady' });

  // 其余 3 列：每列 2 个节点，稳妥轨（排练 / 外景 / 事务所） vs 冒险轨（未知 / 物资 / 外景）
  const openCols = [1, 2, 3, 4].filter((c) => c !== battleCol);
  // 稳妥轨先保证 2 个排练 + 1 个外景
  const steadyPlan: TourNodeType[] = ['rehearsal', 'rehearsal', 'event'];
  for (let i = 0; i < openCols.length; i += 1) {
    const c = openCols[i];
    add(c, { type: steadyPlan[i], lane: 'steady' });
  }
  // 冒险轨：未知 / 物资（仅第 5 列） / 外景 / 未知
  for (let i = 0; i < openCols.length; i += 1) {
    const c = openCols[i];
    const pick = c === 4 && tourRand(rng) < 0.75
      ? 'chest'
      : tourRand(rng) < 0.65
        ? 'mystery'
        : 'event';
    add(c, { type: pick as TourNodeType, lane: 'risk' });
  }

  // 第 6 列（索引 5）：休整（稳）+ 未知（险），调整日最后抉择
  add(5, { type: 'rest', lane: 'steady' });
  add(5, { type: 'mystery', lane: 'risk' });
  // 稳妥轨补一个事务所（避开加演列），让稳妥线也有采购点
  if (tourRand(rng) < 0.7 && countType('shop') === 0) {
    const shopCols = [3, 5].filter((c) => c !== battleCol && cols[c].length < 3);
    if (shopCols.length > 0) add(shopCols[0], { type: 'shop', lane: 'steady' });
  }

  // SP 排练：每个排练节点 15% 替换
  for (let c = 1; c <= 4; c += 1) {
    for (const n of cols[c]) {
      if (n.type === 'rehearsal' && tourRand(rng) < 0.15) n.sp = true;
    }
  }

  // 生成节点与 id（稳妥轨在上 row 0，冒险轨在下 row 1）
  const nodes: TourMapNode[] = [];
  for (let c = 0; c < 7; c += 1) {
    cols[c].forEach((raw, row) => {
      const node: TourMapNode = {
        id: `a${act}c${c}n${row}`,
        col: c,
        row,
        type: raw.type,
        next: [],
      };
      if (raw.lane) node.lane = raw.lane;
      if (raw.sp) node.sp = true;
      if (raw.enemyId) node.enemyId = raw.enemyId;
      nodes.push(node);
    });
  }

  // 连边：分叉 + 汇合。每个节点连向下一列邻近的 1–2 个节点，并保证下一列每个节点都有入边
  for (let c = 0; c < 6; c += 1) {
    const cur = nodes.filter((n) => n.col === c);
    const nxt = nodes.filter((n) => n.col === c + 1);
    const n = cur.length;
    const m = nxt.length;
    for (let i = 0; i < n; i += 1) {
      // 同轨优先：稳妥(row 0) → 稳妥，冒险(row 1) → 冒险；同时给一条跨轨分叉
      const target = Math.min(m - 1, Math.round((i * (m - 1)) / Math.max(1, n - 1)));
      const set = new Set<number>([target]);
      if (m > 1) {
        const alt = cur[i].lane === 'risk' ? Math.max(0, target - 1) : Math.min(m - 1, target + 1);
        set.add(alt);
      }
      // 起点/终点单节点时全连，保证汇合
      if (n === 1) {
        nxt.forEach((_, j) => set.add(j));
      }
      for (const j of set) cur[i].next.push(nxt[j].id);
    }
    // 补入边：确保下一列每个节点至少能被一个前驱抵达
    for (let j = 0; j < m; j += 1) {
      if (cur.some((x) => x.next.includes(nxt[j].id))) continue;
      const nearest = cur.reduce((best, x, idx) => {
        const dist = Math.abs(x.row / Math.max(1, n - 1) - j / Math.max(1, m - 1));
        return dist < best.dist ? { idx, dist } : best;
      }, { idx: 0, dist: Infinity }).idx;
      cur[nearest].next.push(nxt[j].id);
    }
  }

  return {
    act,
    title: meta.title,
    venue: meta.venue,
    bossId: meta.bossId,
    nodes,
  };
}

/** 校验地图是否满足日程表全部约束；返回违规列表（空数组 = 合法） */
export function validateActMap(map: TourActMap): string[] {
  const errors: string[] = [];
  const ids = new Set<string>();
  const byCol: TourMapNode[][] = Array.from({ length: 7 }, () => []);
  for (const node of map.nodes) {
    if (ids.has(node.id)) errors.push(`节点 id 重复：${node.id}`);
    ids.add(node.id);
    if (node.col < 0 || node.col > 6) {
      errors.push(`节点列越界：${node.id} col=${node.col}`);
      continue;
    }
    byCol[node.col].push(node);
  }
  for (let c = 0; c < 7; c += 1) {
    const len = byCol[c].length;
    if (len < 1 || len > 3) errors.push(`第 ${c + 1} 列节点数为 ${len}（需 1–3 个）`);
  }
  if (byCol[0].length !== 1 || byCol[0][0]?.type !== 'performance') {
    errors.push('第 1 列必须固定为 1 个「演出」');
  }
  if (byCol[6].length !== 1 || byCol[6][0]?.type !== 'boss') {
    errors.push('第 7 列必须固定为 1 个 Boss');
  }
  const count = (type: TourNodeType) => map.nodes.filter((n) => n.type === type).length;
  if (count('elite') !== 1) errors.push(`加演节点数量为 ${count('elite')}（需正好 1 个）`);
  const eliteNode = map.nodes.find((n) => n.type === 'elite');
  if (eliteNode) {
    if (eliteNode.col < 1 || eliteNode.col > 4) errors.push('加演只能出现在第 2–5 列');
    const colNodes = byCol[eliteNode.col];
    if (colNodes.some((n) => !BATTLE_TYPES.includes(n.type))) {
      errors.push('加演所在列只能有战斗节点（保证每幕至少 3 场战斗）');
    }
  }
  const perfNodes = map.nodes.filter((n) => n.type === 'performance');
  const extraPerf = perfNodes.filter((n) => n.col !== 0);
  if (extraPerf.length > 1) errors.push(`额外演出数量为 ${extraPerf.length}（需 0–1 个）`);
  if (extraPerf.some((n) => n.col < 1 || n.col > 4)) errors.push('额外演出只能出现在第 2–5 列');
  if (count('rehearsal') < 2) errors.push(`排练节点数量为 ${count('rehearsal')}（至少 2 个）`);
  if (map.nodes.some((n) => n.type === 'rehearsal' && (n.col < 1 || n.col > 4))) {
    errors.push('排练只能出现在第 2–5 列');
  }
  const restNodes = map.nodes.filter((n) => n.type === 'rest');
  if (restNodes.length < 1) errors.push('缺少休整节点');
  if (map.nodes.some((n) => n.type === 'rest' && n.col !== 5)) errors.push('休整只能出现在第 6 列');
  if (byCol[5].every((n) => n.type !== 'rest')) errors.push('第 6 列至少有 1 个休整节点');
  if (count('event') < 1) errors.push('至少需要 1 个外景节点');
  if (map.nodes.some((n) => n.type === 'shop' && n.col !== 3 && n.col !== 5)) {
    errors.push('事务所只能出现在第 4 或第 6 列');
  }
  if (map.nodes.some((n) => n.type === 'chest' && n.col !== 4)) errors.push('物资只能出现在第 5 列');
  if (map.nodes.some((n) => n.type === 'mystery' && (n.col < 1 || n.col > 5))) {
    errors.push('未知行程只能出现在第 2–6 列');
  }
  for (const node of map.nodes) {
    if (node.lane && node.lane !== 'steady' && node.lane !== 'risk') {
      errors.push(`节点 ${node.id} 的路线标签非法：${node.lane}`);
    } else if (node.lane === 'steady' && !STEADY_TYPES.includes(node.type)) {
      errors.push(`节点 ${node.id} 类型 ${node.type} 不属于稳妥线`);
    } else if (node.lane === 'risk' && !RISK_TYPES.includes(node.type)) {
      errors.push(`节点 ${node.id} 类型 ${node.type} 不属于冒险线`);
    }
  }
  // 双轨分叉：第 2–5 列至少 3 列提供 ≥2 条分支
  const branchCols = [1, 2, 3, 4].filter((c) => byCol[c].length >= 2).length;
  if (branchCols < 3) errors.push(`第 2–5 列仅 ${branchCols} 列有分支（需至少 3 列）`);
  // 连续纯恢复列（纯恢复 = 整列只有休整）
  for (let c = 0; c < 6; c += 1) {
    const a = byCol[c].length > 0 && byCol[c].every((n) => n.type === 'rest');
    const b = byCol[c + 1].length > 0 && byCol[c + 1].every((n) => n.type === 'rest');
    if (a && b) errors.push(`第 ${c + 1} / ${c + 2} 列为连续纯恢复列`);
  }
  // 连边与可达性
  const incoming = new Map<string, number>();
  for (const node of map.nodes) incoming.set(node.id, 0);
  for (const node of map.nodes) {
    if (node.col < 6 && node.next.length === 0) errors.push(`节点 ${node.id} 没有后继（死路）`);
    for (const nextId of node.next) {
      const target = map.nodes.find((n) => n.id === nextId);
      if (!target) {
        errors.push(`节点 ${node.id} 指向不存在的 ${nextId}`);
        continue;
      }
      if (target.col !== node.col + 1) errors.push(`节点 ${node.id} 的连边跨列（${nextId}）`);
      incoming.set(nextId, (incoming.get(nextId) ?? 0) + 1);
    }
  }
  for (const node of map.nodes) {
    if (node.col > 0 && (incoming.get(node.id) ?? 0) === 0) errors.push(`节点 ${node.id} 无入边（不可达）`);
  }
  // BFS 可达性
  const reachable = new Set<string>();
  const queue = byCol[0].map((n) => n.id);
  while (queue.length > 0) {
    const id = queue.shift()!;
    if (reachable.has(id)) continue;
    reachable.add(id);
    const node = map.nodes.find((n) => n.id === id);
    for (const nextId of node?.next ?? []) queue.push(nextId);
  }
  for (const node of map.nodes) {
    if (!reachable.has(node.id)) errors.push(`节点 ${node.id} 从起点不可达`);
  }
  return errors;
}

export function mapNodesOfCol(map: TourActMap, col: number): TourMapNode[] {
  return map.nodes.filter((n) => n.col === col).sort((a, b) => a.row - b.row);
}

/** 当前可进入的节点：起点列全部；否则为上一节点 next 中的节点 */
export function availableNodes(map: TourActMap, column: number, currentNodeId: string | null): TourMapNode[] {
  if (!currentNodeId) return mapNodesOfCol(map, column);
  const cur = map.nodes.find((n) => n.id === currentNodeId);
  if (!cur) return mapNodesOfCol(map, column);
  const allowed = new Set(cur.next);
  return map.nodes.filter((n) => allowed.has(n.id) && n.col === column).sort((a, b) => a.row - b.row);
}
