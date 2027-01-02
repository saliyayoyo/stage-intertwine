/**
 * 对局演出用的状态差分：只读，不改规则。
 * GameScreen 用它把「上一状态 → 新状态」翻译成登场 / 退场 / 气场变化等表现层事件。
 */
import type { GameState, PlayerIndex, Unit } from '../game/types';

export interface UnitChange {
  player: PlayerIndex;
  slot: number;
  before: Unit | null;
  after: Unit | null;
}

export interface AuraChange {
  player: PlayerIndex;
  delta: number;
}

export interface StateDiff {
  aura: AuraChange[];
  units: UnitChange[];
  /** 回合数或行动方发生变化（用于回合横幅） */
  turnChanged: boolean;
  /** 刚刚分出胜负 */
  ended: boolean;
}

const PLAYERS: PlayerIndex[] = [0, 1];

export function diffStates(prev: GameState | null, next: GameState): StateDiff {
  const diff: StateDiff = { aura: [], units: [], turnChanged: false, ended: false };
  if (!prev) return diff;

  for (const p of PLAYERS) {
    const delta = next.players[p].aura - prev.players[p].aura;
    if (delta !== 0) diff.aura.push({ player: p, delta });

    const slots = Math.max(prev.players[p].units.length, next.players[p].units.length);
    for (let slot = 0; slot < slots; slot += 1) {
      const before = prev.players[p].units[slot] ?? null;
      const after = next.players[p].units[slot] ?? null;
      if (before?.uid !== after?.uid) diff.units.push({ player: p, slot, before, after });
    }
  }

  diff.turnChanged = prev.turnNumber !== next.turnNumber || prev.active !== next.active;
  diff.ended = prev.phase !== 'ended' && next.phase === 'ended';
  return diff;
}

/** 退场（被破坏 / 被交接 / 被送回后台）统一走这个 key，保证同一格只保留一个残影 */
export function slotKey(player: PlayerIndex, slot: number): string {
  return `${player}-${slot}`;
}
