/**
 * 合演卡 → 统一卡牌展示规格（CardView）。
 *
 * 共演 / 巡演 / 合演三面共用同一个 CardFace 卡面组件与 720:1050 卡框：
 * 本文件是合演面进入统一卡面体系的唯一适配层，保证卡图、稀有度、词条、
 * 舞台能力 / 舞台经验与组合标记的字段规格与共演 / 巡演完全一致。
 */
import { CARD_MAP } from '../data';
import type { CardView } from '../types';
import { POOL_BY_ID } from './data';
import type { EnsembleCardDef, Faction, OwnedUnit } from './types';

const FACTION_ICON: Record<Faction, string> = {
  red: '♥',
  yellow: '⚡',
  blue: '✦',
  purple: '✧',
  white: '★',
};

/** 合演卡池定义 → 统一 CardView */
export function ensembleCardView(card: EnsembleCardDef): CardView {
  const source = card.artCardId ? CARD_MAP[card.artCardId] : undefined;
  return {
    name: card.name,
    color: card.faction,
    type: card.type,
    rarity: card.rarity,
    isKey: card.key,
    unitTag: card.combo,
    icon: source?.icon ?? FACTION_ICON[card.faction],
    text: card.text,
    flavor: card.flavor,
    atk: card.type === 'character' ? card.atk : undefined,
    def: card.type === 'character' ? card.def : undefined,
    keywords: card.keywords ? [...card.keywords] : undefined,
    cardId: card.artCardId,
    face: 'ensemble',
  };
}

/** 场上 / 手牌中的合演角色实例 → 统一 CardView（数值以实例当前值为准） */
export function ensembleUnitView(unit: OwnedUnit): CardView {
  const def = POOL_BY_ID[unit.cardId];
  const base = def
    ? ensembleCardView(def)
    : ({
        name: unit.name,
        color: unit.faction,
        type: 'character',
        rarity: unit.rarity,
        icon: FACTION_ICON[unit.faction],
        text: '',
        face: 'ensemble',
      } satisfies CardView);
  return {
    ...base,
    name: unit.name,
    color: unit.faction,
    rarity: unit.rarity,
    isKey: unit.key ?? base.isKey,
    unitTag: unit.combo ?? base.unitTag,
    atk: unit.atk,
    def: unit.def,
    keywords: unit.keywords,
  };
}
