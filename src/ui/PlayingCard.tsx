import type { CSSProperties } from 'react';
import { BJ_SUIT_LABEL, type BjCard } from '../game/lounge/blackjack';
import { POKER_BACK_IMG, pokerCardSrc } from './pokerCards';

/** 21 点扑克牌面（Kenney Playing Cards Pack，CC0）；背面朝上使用牌背图片 */
export function PlayingCard({
  card,
  faceDown = false,
  size = 'md',
  index = 0,
}: {
  card: BjCard;
  faceDown?: boolean;
  size?: 'sm' | 'md' | 'lg';
  index?: number;
}) {
  const src = faceDown ? POKER_BACK_IMG : pokerCardSrc(card);
  const label = faceDown ? '牌背朝上' : `${BJ_SUIT_LABEL[card.suit]} ${card.rank}`;
  const style = { '--i': index } as CSSProperties;
  return (
    <img
      className={`playing-card playing-card--${size}${faceDown ? ' is-down' : ''}`}
      src={src}
      alt={label}
      draggable={false}
      style={style}
    />
  );
}
