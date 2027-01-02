/**
 * 合演（自走棋）—— 8 人淘汰编排 + 轻量 AI 自走，用于 Phase-0 引擎验证与平衡统计。
 * 一回合 = 招募阶段（买 / 卖 / 上场 / 刷新 / 升级 / 发动英雄技）→ 战斗阶段（两两配对自动对撞）。
 * seat 0 预留给人类；其余由 aiTakeTurn 代打。UI 接管时可只驱动 seat 0。
 */
import type { EnsemblePlayer, EnsembleState } from './types';
import { UNIT_BUY_COST } from './types';
import { FIELD_CAP_BY_LEVEL } from './data';
import { applyCombatResult, mulberry32, runCombat, type Rng } from './battle';
import { buy, buyXp, createMatch, rollShop, startRecruitPhase } from './economy';

export interface Pairing {
  a: number;
  b: number;
}

/** 存活席位两两配对，奇数则最后一个本轮轮空。 */
export function pairAlive(state: EnsembleState, rng: Rng): { pairs: Pairing[]; bye: number | null } {
  const alive = state.players.filter((p) => p.alive).map((p) => p.seat);
  const order = shuffle(alive, rng);
  const pairs: Pairing[] = [];
  for (let i = 0; i + 1 < order.length; i += 2) pairs.push({ a: order[i], b: order[i + 1] });
  const bye = order.length % 2 === 1 ? order[order.length - 1] : null;
  return { pairs, bye };
}

function shuffle<T>(arr: T[], rng: Rng): T[] {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function firstEmptySlot(p: EnsemblePlayer): { row: 0 | 1; col: number } | null {
  for (const row of [0, 1] as const) for (let col = 0; col < 4; col++) {
    if (!p.field.some((u) => u.row === row && u.col === col)) return { row, col };
  }
  return null;
}

export interface PairReport {
  a: number;
  b: number;
  heroDamage: [number, number];
  winnerSide: 0 | 1 | null;
  auraAfter: [number, number];
}

export interface BattleRoundReport {
  pairs: PairReport[];
  bye: number | null;
}

/** 战斗阶段（详细版）：配对自动对撞、结算气场、记录每对结果；气场归零者淘汰。 */
export function battlePhaseDetailed(state: EnsembleState, rng: Rng): BattleRoundReport {
  const { pairs, bye } = pairAlive(state, rng);
  const reports: PairReport[] = [];
  for (const { a, b } of pairs) {
    const pa = state.players[a];
    const pb = state.players[b];
    if (!pa.alive || !pb.alive) continue;
    const out = runCombat(pa, pb, rng);
    applyCombatResult(pa, pb, out);
    reports.push({
      a,
      b,
      heroDamage: out.heroDamage,
      winnerSide: out.winnerSide,
      auraAfter: [Math.max(0, Math.round(pa.aura)), Math.max(0, Math.round(pb.aura))],
    });
  }
  if (bye != null) {
    const p = state.players[bye];
    if (p.alive) p.aura = Math.max(0, p.aura - (700 + state.round * 120));
  }
  for (const p of state.players) if (p.alive && p.aura <= 0) p.alive = false;
  return { pairs: reports, bye };
}

/** 战斗阶段：配对自动对撞并结算气场；气场归零者淘汰。名次在终局统一计算。 */
export function battlePhase(state: EnsembleState, rng: Rng): void {
  battlePhaseDetailed(state, rng);
}

/** 轻量 AI：买角色上场、尽量凑同阵营；格子/商店空了就升本。 */
export function aiTakeTurn(state: EnsembleState, seat: number, rng: Rng): void {
  const p = state.players[seat];
  if (!p.alive) return;
  rollShop(state, seat, rng);
  const tier: Record<string, number> = { N: 1, R: 2, SR: 3, UR: 4 };
  let guard = 0;
  while (guard++ < 12) {
    const slot = firstEmptySlot(p);
    if (!slot || p.funds < UNIT_BUY_COST) break;
    const sameFaction = new Set(p.field.map((u) => u.faction));
    let bestIdx = -1;
    let bestScore = -1;
    state.shop.forEach((c, i) => {
      if (!c || c.type !== 'character') return;
      const score = (tier[c.rarity] ?? 1) * 10 + (sameFaction.has(c.faction) ? 5 : 0) + (c.key ? 3 : 0);
      if (score > bestScore) {
        bestScore = score;
        bestIdx = i;
      }
    });
    if (bestIdx < 0) break;
    if (!buy(state, seat, bestIdx, slot).ok) break;
  }
  // 还剩 8+ 资金且暂时无法继续补人时升等（解锁稀有度与更多格子）
  const cap = FIELD_CAP_BY_LEVEL[Math.min(8, p.level)] ?? 4;
  if (p.funds >= 8 && p.level < 8 && (p.field.length >= cap || !firstEmptySlot(p))) {
    buyXp(state, seat);
  }
}

/** 终局名次：存活者在前（按剩余气场），其后淘汰者按气场降序。 */
export function computeFinalRanks(state: EnsembleState): number[] {
  const order = state.players
    .slice()
    .sort((a, b) => Number(b.alive) - Number(a.alive) || b.aura - a.aura || a.seat - b.seat);
  const ranks: number[] = [];
  order.forEach((p, i) => (ranks[p.seat] = i + 1));
  return ranks;
}

export interface MatchSummary {
  winnerSeat: number;
  rounds: number;
  auras: number[];
  ranks: number[];
}

/** 全 AI 跑通一局（不含人类），用于回归与平衡统计。 */
export function simulateMatch(seed: number, opts: { maxRounds?: number } = {}): MatchSummary {
  const rng = mulberry32((seed ^ 0x9e3779b9) >>> 0);
  const state = createMatch(seed);
  const maxRounds = opts.maxRounds ?? 40;
  for (let r = 0; r < maxRounds; r++) {
    startRecruitPhase(state, rng);
    for (const p of state.players) if (p.alive) aiTakeTurn(state, p.seat, rng);
    battlePhase(state, rng);
    if (state.players.filter((p) => p.alive).length <= 1) break;
  }
  const ranks = computeFinalRanks(state);
  const winnerSeat = ranks.indexOf(1);
  return {
    winnerSeat,
    rounds: state.round,
    auras: state.players.map((p) => Math.round(p.aura)),
    ranks,
  };
}
