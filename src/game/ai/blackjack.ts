/**
 * 21 点 · 人机练习 AI：
 * - 共同选择轮：17 点以下要牌，否则停牌；
 * - 强化：优先高上限 / 结果论 / 桃园结义等简单收益；
 * - 魔术手：换成 7 后不超上限且点数变大才换，否则保留。
 * - 初始特长：主动特长在合适时机发动（凛音强化小牌、月城澪抽 1 弃 1）；
 *   `perk` 待选阶段按点数收益自动选择最优项。
 */

import {
  bjCardValue,
  bjHandValue,
  bjPlayerLimit,
  bjPlayerTotal,
  bjVisibleHand,
  type BjAction,
  type BjCard,
  type BjState,
  type BjUpgradeId,
} from '../lounge/blackjack';

const UPGRADE_PRIORITY: BjUpgradeId[] = [
  'high_limit',
  'resultism',
  'perfectionist',
  'fuse',
  'peach_oath',
  'hot_streak',
  'stand_pat',
  'small_hide',
  'emergency_brake',
  'magic_hand',
];

export function isBjAiTurn(state: BjState, aiSeats: number[]): boolean {
  return (
    (state.phase === 'playing' ||
      state.phase === 'magic' ||
      state.phase === 'upgrade' ||
      state.phase === 'perk') &&
    state.activeSeat !== null &&
    aiSeats.includes(state.activeSeat)
  );
}

/** 手牌加上/换掉一张牌后的最佳总点数（考虑 A 的 1/11 自适应） */
function evalHand(cards: BjCard[]): number {
  return bjHandValue(cards.filter((c) => !c.hidden)).total;
}

export function chooseBjAiAction(state: BjState, seat: number): BjAction | null {
  if (state.activeSeat !== seat) return null;

  if (state.phase === 'perk' && state.pendingPerk?.seat === seat) {
    const pend = state.pendingPerk;
    const player = state.players[seat];
    const limit = bjPlayerLimit(state, player);
    // 月下低语：弃掉某张后让剩余手牌点数尽量接近但不超上限
    let bestChoice = pend.options[0] ?? '0';
    let bestScore = -Infinity;
    player.hand.forEach((_, i) => {
      const after = player.hand.filter((__, idx) => idx !== i);
      const t = evalHand(after);
      const score = t <= limit ? t : -1000 - (t - limit);
      if (score > bestScore) {
        bestScore = score;
        bestChoice = pend.options[i] ?? String(i);
      }
    });
    return { type: 'PERK_CHOICE', choice: bestChoice };
  }

  if (state.phase === 'upgrade') {
    const offers = state.upgradeOffers[seat] || [];
    if (offers.length === 0) return null;
    const pick = UPGRADE_PRIORITY.find((id) => offers.includes(id)) ?? offers[0];
    return { type: 'PICK_UPGRADE', id: pick };
  }

  if (state.phase === 'magic' && state.pendingMagic?.seat === seat) {
    const player = state.players[seat];
    const card = player.hand.find((c) => c.id === state.pendingMagic?.cardId);
    if (!card) return { type: 'MAGIC_KEEP' };
    const total = bjPlayerTotal(player);
    const limit = bjPlayerLimit(state, player);
    // 隐藏牌换 7 会变成可见，通常不划算
    const next = card.hidden ? total + 7 : total - bjCardValue(card.rank) + 7;
    if (!card.hidden && next <= limit && next > total) return { type: 'MAGIC_REPLACE' };
    return { type: 'MAGIC_KEEP' };
  }

  if (state.phase !== 'playing') return null;
  const player = state.players[seat];
  if (!player || player.status !== 'playing') return null;
  const rule = bjHandValue(bjVisibleHand(player));
  const total = bjPlayerTotal(player);
  const limit = bjPlayerLimit(state, player);

  // 主动初始特长决策（usedPerk 防重入，不会死循环）
  if (state.perksEnabled !== false && !player.usedPerk) {
    if (player.heroId === 'hero_rinne') {
      const digits = player.hand.filter(
        (c) => !c.hidden && ['2', '3', '4', '5', '6', '7', '8', '9'].includes(c.rank),
      );
      if (digits.length > 0) {
        let minCard = digits[0];
        for (const c of digits) if (bjCardValue(c.rank) < bjCardValue(minCard.rank)) minCard = c;
        const simulated = player.hand.map((c) => (c === minCard ? { ...c, rank: '10' as const } : c));
        const nextTotal = evalHand(simulated);
        if (nextTotal <= limit && nextTotal > total && (total < 17 || nextTotal >= 19)) {
          return { type: 'USE_PERK' };
        }
      }
    } else if (player.heroId === 'hero_mio') {
      if (total < 17 && total < limit) return { type: 'USE_PERK' };
    }
  }

  void rule;
  // 兜底必须给出合法动作：status === 'playing' 时 STAND 永远合法（避免「高上限」强化后 22+ 点仍处 playing 时返回 null 卡死座位）
  return total < 17 ? { type: 'HIT' } : { type: 'STAND' };
}
