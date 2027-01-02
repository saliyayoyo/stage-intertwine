/**
 * 共演 · 人机练习 AI（轻量启发式，不追求强度）
 *
 * 每次只返回一个合法动作，由界面在短暂延迟后执行，随后重新评估。
 * 优先级：调度 > 处理待选 > 登场 > 施放法术 > 英雄技能 > 攻击 > 结束回合。
 */

import { CARD_MAP, FIELD_UNIT_SLOTS, PROGRAM_SLOTS } from '../data';
import {
  canSummonQuick,
  getAttackTargets,
  getAttackerError,
  getHeroSkillError,
  getMulliganInfo,
  getSpellCastError,
  getSummonError,
  unitsOf,
} from '../engine';
import type { GameAction, GameState } from '../types';

export function isDuelAiTurn(state: GameState, seat: 0 | 1): boolean {
  if (state.phase === 'mulligan') {
    return getMulliganInfo(state)?.player === seat;
  }
  if (state.phase !== 'playing') return false;
  if (state.pending) return state.pending.player === seat;
  return state.active === seat;
}

export function chooseDuelAiAction(state: GameState, seat: 0 | 1): GameAction | null {
  if (state.phase === 'mulligan') {
    const info = getMulliganInfo(state);
    if (!info || info.player !== seat) return null;
    // 保留全部手牌：简单、稳定，不会把关键牌洗回去
    return { type: 'MULLIGAN', cardUids: [] };
  }
  if (state.phase !== 'playing') return null;

  const pending = state.pending;
  if (pending) {
    if (pending.player !== seat) return null;
    if (pending.candidates.length === 0) return null;
    return { type: 'RESOLVE_PENDING', uid: pending.candidates[0] };
  }
  if (state.active !== seat) return null;

  const me = state.players[seat];
  const myUnits = unitsOf(state, seat);

  // 1) 常规登场：暴力枚举 空位 / 交接组合，取第一个合法解
  for (const card of me.hand) {
    const def = CARD_MAP[card.cardId];
    if (!def || def.type !== 'character') continue;
    if (canSummonQuick(state, card.uid) !== null) continue;
    const relaySets: string[][] = [
      [],
      ...myUnits.slice(0, 1).map((u) => [u.uid]),
      ...myUnits.slice(0, 2).map((u) => [u.uid]),
      myUnits.slice(0, 3).map((u) => u.uid),
    ];
    for (const slot of Array.from({ length: FIELD_UNIT_SLOTS }, (_, i) => i)) {
      for (const relayUids of relaySets) {
        if (getSummonError(state, card.uid, slot, 'attack', relayUids) === null) {
          return { type: 'SUMMON', handUid: card.uid, slot, position: 'attack', relayUids };
        }
      }
    }
  }

  // 2) 施放法术（含节目位）
  for (const card of me.hand) {
    const def = CARD_MAP[card.cardId];
    if (!def || def.type === 'character') continue;
    if (def.type === 'program') {
      for (let slot = 0; slot < PROGRAM_SLOTS; slot += 1) {
        if (me.programs[slot] !== null) continue;
        if (getSpellCastError(state, card.uid, slot) === null) {
          return { type: 'CAST_SPELL', handUid: card.uid, slot };
        }
      }
    } else if (getSpellCastError(state, card.uid) === null) {
      return { type: 'CAST_SPELL', handUid: card.uid };
    }
  }

  // 3) 英雄技能
  if (getHeroSkillError(state) === null) {
    return { type: 'USE_HERO_SKILL' };
  }

  // 4) 攻击：优先直接打英雄，否则打第一个可攻击角色
  for (const unit of myUnits) {
    if (getAttackerError(state, unit.uid) !== null) continue;
    const targets = getAttackTargets(state, unit.uid);
    if (targets.hero) {
      return { type: 'DECLARE_ATTACK', attackerUid: unit.uid, targetHero: true };
    }
    if (targets.unitUids.length > 0) {
      return {
        type: 'DECLARE_ATTACK',
        attackerUid: unit.uid,
        targetUid: targets.unitUids[0],
      };
    }
  }

  // 5) 无牌可出：结束回合
  return { type: 'END_TURN' };
}