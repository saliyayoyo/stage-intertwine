// 扑克牌面：Kenney Playing Cards Pack（CC0，见 src/assets/cards-poker/LICENSE.txt）
// 53 张全部以 ?inline 静态引入，单文件构建会内联为 data URI。
import cardBack from '../assets/cards-poker/card_back.png?inline';
import clubs_A from '../assets/cards-poker/card_clubs_A.png?inline';
import clubs_2 from '../assets/cards-poker/card_clubs_02.png?inline';
import clubs_3 from '../assets/cards-poker/card_clubs_03.png?inline';
import clubs_4 from '../assets/cards-poker/card_clubs_04.png?inline';
import clubs_5 from '../assets/cards-poker/card_clubs_05.png?inline';
import clubs_6 from '../assets/cards-poker/card_clubs_06.png?inline';
import clubs_7 from '../assets/cards-poker/card_clubs_07.png?inline';
import clubs_8 from '../assets/cards-poker/card_clubs_08.png?inline';
import clubs_9 from '../assets/cards-poker/card_clubs_09.png?inline';
import clubs_ten from '../assets/cards-poker/card_clubs_10.png?inline';
import clubs_J from '../assets/cards-poker/card_clubs_J.png?inline';
import clubs_Q from '../assets/cards-poker/card_clubs_Q.png?inline';
import clubs_K from '../assets/cards-poker/card_clubs_K.png?inline';
import diamonds_A from '../assets/cards-poker/card_diamonds_A.png?inline';
import diamonds_2 from '../assets/cards-poker/card_diamonds_02.png?inline';
import diamonds_3 from '../assets/cards-poker/card_diamonds_03.png?inline';
import diamonds_4 from '../assets/cards-poker/card_diamonds_04.png?inline';
import diamonds_5 from '../assets/cards-poker/card_diamonds_05.png?inline';
import diamonds_6 from '../assets/cards-poker/card_diamonds_06.png?inline';
import diamonds_7 from '../assets/cards-poker/card_diamonds_07.png?inline';
import diamonds_8 from '../assets/cards-poker/card_diamonds_08.png?inline';
import diamonds_9 from '../assets/cards-poker/card_diamonds_09.png?inline';
import diamonds_ten from '../assets/cards-poker/card_diamonds_10.png?inline';
import diamonds_J from '../assets/cards-poker/card_diamonds_J.png?inline';
import diamonds_Q from '../assets/cards-poker/card_diamonds_Q.png?inline';
import diamonds_K from '../assets/cards-poker/card_diamonds_K.png?inline';
import hearts_A from '../assets/cards-poker/card_hearts_A.png?inline';
import hearts_2 from '../assets/cards-poker/card_hearts_02.png?inline';
import hearts_3 from '../assets/cards-poker/card_hearts_03.png?inline';
import hearts_4 from '../assets/cards-poker/card_hearts_04.png?inline';
import hearts_5 from '../assets/cards-poker/card_hearts_05.png?inline';
import hearts_6 from '../assets/cards-poker/card_hearts_06.png?inline';
import hearts_7 from '../assets/cards-poker/card_hearts_07.png?inline';
import hearts_8 from '../assets/cards-poker/card_hearts_08.png?inline';
import hearts_9 from '../assets/cards-poker/card_hearts_09.png?inline';
import hearts_ten from '../assets/cards-poker/card_hearts_10.png?inline';
import hearts_J from '../assets/cards-poker/card_hearts_J.png?inline';
import hearts_Q from '../assets/cards-poker/card_hearts_Q.png?inline';
import hearts_K from '../assets/cards-poker/card_hearts_K.png?inline';
import spades_A from '../assets/cards-poker/card_spades_A.png?inline';
import spades_2 from '../assets/cards-poker/card_spades_02.png?inline';
import spades_3 from '../assets/cards-poker/card_spades_03.png?inline';
import spades_4 from '../assets/cards-poker/card_spades_04.png?inline';
import spades_5 from '../assets/cards-poker/card_spades_05.png?inline';
import spades_6 from '../assets/cards-poker/card_spades_06.png?inline';
import spades_7 from '../assets/cards-poker/card_spades_07.png?inline';
import spades_8 from '../assets/cards-poker/card_spades_08.png?inline';
import spades_9 from '../assets/cards-poker/card_spades_09.png?inline';
import spades_ten from '../assets/cards-poker/card_spades_10.png?inline';
import spades_J from '../assets/cards-poker/card_spades_J.png?inline';
import spades_Q from '../assets/cards-poker/card_spades_Q.png?inline';
import spades_K from '../assets/cards-poker/card_spades_K.png?inline';

export const POKER_BACK_IMG = cardBack;

export const POKER_CARD_IMGS: Record<string, string> = {
  'clubs-A': clubs_A,
  'clubs-2': clubs_2,
  'clubs-3': clubs_3,
  'clubs-4': clubs_4,
  'clubs-5': clubs_5,
  'clubs-6': clubs_6,
  'clubs-7': clubs_7,
  'clubs-8': clubs_8,
  'clubs-9': clubs_9,
  'clubs-10': clubs_ten,
  'clubs-J': clubs_J,
  'clubs-Q': clubs_Q,
  'clubs-K': clubs_K,
  'diamonds-A': diamonds_A,
  'diamonds-2': diamonds_2,
  'diamonds-3': diamonds_3,
  'diamonds-4': diamonds_4,
  'diamonds-5': diamonds_5,
  'diamonds-6': diamonds_6,
  'diamonds-7': diamonds_7,
  'diamonds-8': diamonds_8,
  'diamonds-9': diamonds_9,
  'diamonds-10': diamonds_ten,
  'diamonds-J': diamonds_J,
  'diamonds-Q': diamonds_Q,
  'diamonds-K': diamonds_K,
  'hearts-A': hearts_A,
  'hearts-2': hearts_2,
  'hearts-3': hearts_3,
  'hearts-4': hearts_4,
  'hearts-5': hearts_5,
  'hearts-6': hearts_6,
  'hearts-7': hearts_7,
  'hearts-8': hearts_8,
  'hearts-9': hearts_9,
  'hearts-10': hearts_ten,
  'hearts-J': hearts_J,
  'hearts-Q': hearts_Q,
  'hearts-K': hearts_K,
  'spades-A': spades_A,
  'spades-2': spades_2,
  'spades-3': spades_3,
  'spades-4': spades_4,
  'spades-5': spades_5,
  'spades-6': spades_6,
  'spades-7': spades_7,
  'spades-8': spades_8,
  'spades-9': spades_9,
  'spades-10': spades_ten,
  'spades-J': spades_J,
  'spades-Q': spades_Q,
  'spades-K': spades_K,
};

export function pokerCardSrc(card: { suit: string; rank: string }): string {
  return POKER_CARD_IMGS[`${card.suit}-${card.rank}`] ?? cardBack;
}
