/** 巡演 UI 共享辅助：卡面视图 / 文本标签 / 文档外的展示格式化 */
import { CARD_MAP, HERO_MAP } from '../game/data';
import type { CardView, PerfType } from '../game/types';
import { atkOf, defOf } from '../game/tour/battle';
import { PERF_META, duelCardView, tourCardView } from '../game/tour/cards';
import type {
  ArchiveTierId,
  RunResultKind,
  TourBattleState,
  TourCardInstance,
  TourDeckCard,
  TourRating,
  TourRunState,
  TourUnit,
} from '../game/tour/types';

export { PERF_META };
export type { PerfType };

export function tourHandView(card: TourCardInstance): CardView | null {
  return tourCardView(card.cardId, card.upgraded);
}

export function tourDeckCardView(card: TourDeckCard): CardView | null {
  return tourCardView(card.cardId, card.upgraded);
}

export function tourUnitView(run: TourRunState, b: TourBattleState, unit: TourUnit): CardView {
  const atk = atkOf(run, b, unit);
  const def = defOf(run, b, unit);
  if (unit.isToken) {
    return {
      name: unit.name,
      color: unit.color,
      type: 'token',
      icon: unit.icon,
      text: unit.text,
      atk,
      def,
      keywords: unit.keywords,
      isToken: true,
      face: 'tour',
    };
  }
  const base = tourCardView(unit.cardId, unit.upgraded);
  if (base) {
    return { ...base, atk, def, keywords: [...unit.keywords], text: unit.text };
  }
  return {
    name: unit.name,
    color: unit.color,
    type: 'character',
    icon: unit.icon,
    text: unit.text,
    atk,
    def,
    keywords: unit.keywords,
    face: 'tour',
    cardId: CARD_MAP[unit.cardId] ? unit.cardId : undefined,
    upgraded: unit.upgraded,
  };
}

export function duelFlip(cardId?: string): CardView | null {
  return cardId && CARD_MAP[cardId] ? duelCardView(cardId) : null;
}

export function tourFlip(cardId?: string): CardView | null {
  return cardId && CARD_MAP[cardId] ? tourCardView(cardId, false) : null;
}

export function heroName(heroId: string): string {
  return HERO_MAP[heroId]?.name ?? heroId;
}

export function heroIcon(heroId: string): string {
  return HERO_MAP[heroId]?.icon ?? '♪';
}

export function heroColor(heroId: string): string {
  return HERO_MAP[heroId]?.color ?? 'white';
}

export function tierOf(value: number): number {
  return Math.min(3, Math.floor(value / 4));
}

export function perfLabel(perf?: PerfType | null): string {
  return perf ? PERF_META[perf].label : '—';
}

export function resultLabel(result: RunResultKind): string {
  if (result === 'clear') return '通关';
  if (result === 'defeat') return '气场归零';
  return '中止';
}

export function ratingLabelOf(rating: TourRating): string {
  switch (rating) {
    case 'S':
      return '传说的舞台';
    case 'A':
      return '座无虚席';
    case 'B':
      return '满堂喝彩';
    default:
      return '顺利谢幕';
  }
}

export function tierName(tier: ArchiveTierId): string {
  switch (tier) {
    case 'trainee':
      return '见习';
    case 'rookie':
      return '新人';
    case 'trouper':
      return '巡演者';
    case 'star':
      return '明星';
    default:
      return '传说';
  }
}

export function formatDuration(ms: number): string {
  if (!ms || ms <= 0) return '—';
  const total = Math.round(ms / 1000);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m} 分 ${s} 秒`;
}

export function formatDate(ts: number): string {
  try {
    const d = new Date(ts);
    const mm = `${d.getMonth() + 1}`.padStart(2, '0');
    const dd = `${d.getDate()}`.padStart(2, '0');
    const hh = `${d.getHours()}`.padStart(2, '0');
    const mi = `${d.getMinutes()}`.padStart(2, '0');
    return `${mm}-${dd} ${hh}:${mi}`;
  } catch {
    return '—';
  }
}
