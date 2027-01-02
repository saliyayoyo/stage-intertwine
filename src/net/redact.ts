/**
 * 按座位裁剪对局状态：隐藏对手手牌与牌库顺序，避免联机时把整副牌发给对面。
 *
 * - 共演：对手 / 观众看不到双方手牌与牌库内容，只能看到数量；对手待选（pending）不下发。
 * - 21 点：牌堆顺序不下发；庄家暗牌在翻开前替换为占位牌并标记 hiddenHole。
 *
 * 后台（backstage）在本作中属于公开信息（与弃牌堆同理），因此保留内容。
 */

import type { CardInstance, GameState } from '../game/types';
import type { BjState } from '../game/lounge/blackjack';
import { fnv1a } from './protocol';

const HIDDEN_CARD_ID = '__hidden__';

function hiddenCard(owner: 0 | 1, index: number): CardInstance {
  return { uid: `hidden-${owner}-${index}`, cardId: HIDDEN_CARD_ID, owner };
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

/**
 * 共演视角裁剪。
 * @param viewSeat 查看者在引擎中的座位（0 / 1）
 * @param spectator 观众：双方手牌与牌库都隐藏
 */
export function redactGame(state: GameState, viewSeat: 0 | 1, spectator = false): GameState {
  const next = clone(state);
  for (const seat of [0, 1] as const) {
    if (!spectator && seat === viewSeat) continue;
    const p = next.players[seat];
    p.hand = p.hand.map((_, i) => hiddenCard(seat, i));
    p.deck = p.deck.map((_, i) => hiddenCard(seat, i));
  }
  // 待选属于隐藏信息（可能指向手牌 / 牌库顶），非本人不下发
  if (next.pending && (spectator || next.pending.player !== viewSeat)) {
    next.pending = null;
  }
  return next;
}

/** 21 点视角裁剪：牌堆顺序、庄家暗牌、其他人的强化候选 */
export function redactBlackjack(state: BjState, viewSeat?: number): BjState {
  const next = clone(state);
  next.deck = [];
  if (!next.holeRevealed) {
    const banker = next.players[next.bankerSeat];
    if (banker && banker.hand.length > 0) {
      banker.hand[0] = { id: 'hidden', suit: 'spades', rank: 'A' };
    }
    next.hiddenHole = true;
  }
  // 特长待选（如「星之指引」查看牌堆顶）：候选牌只下发给本人，其他座位与观战只保留阶段占位
  if (next.pendingPerk && (viewSeat === undefined || viewSeat !== next.pendingPerk.seat)) {
    next.pendingPerk = { ...next.pendingPerk, cards: undefined };
  }
  // 强化候选属于个人隐藏信息：只下发本人的 3 个选项，观众不下发
  const offers = next.upgradeOffers || {};
  for (const key of Object.keys(offers)) {
    if (viewSeat === undefined || Number(key) !== viewSeat) offers[Number(key)] = [];
  }
  next.upgradeOffers = offers;
  return next;
}

/** 快照校验和：用于发现序列错位 / 传输损坏 */
export function hashPayload(value: unknown): string {
  return fnv1a(JSON.stringify(value));
}
