import {
  CARD_MAP,
  DECK_SIZE,
  HEROES,
  HERO_MAP,
  buildDemoDeck,
  cardsForHero,
  maxCopies,
  validateDeck,
} from './data';
import type { CardDef, CardType } from './types';

/** 玩家保存的一套卡组（绑定一位英雄，卡池归属随英雄决定） */
export interface SavedDeck {
  id: string;
  name: string;
  heroId: string;
  cards: string[];
  updatedAt: number;
}

const STORAGE_KEY = 'stage-intertwine:decks:v1';
const SELECTION_KEY = 'stage-intertwine:lobby:v1';

function storageAvailable(): boolean {
  try {
    return typeof localStorage !== 'undefined';
  } catch {
    return false;
  }
}

function isSavedDeck(value: unknown): value is SavedDeck {
  if (!value || typeof value !== 'object') return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.id === 'string' &&
    typeof v.name === 'string' &&
    typeof v.heroId === 'string' &&
    !!HERO_MAP[v.heroId] &&
    Array.isArray(v.cards) &&
    v.cards.every((c) => typeof c === 'string')
  );
}

function normalizeDeck(d: SavedDeck, fallbackTime: number): SavedDeck {
  return {
    id: d.id,
    name: d.name.trim() || '未命名卡组',
    heroId: d.heroId,
    cards: d.cards.filter((id) => !!CARD_MAP[id]),
    updatedAt: typeof d.updatedAt === 'number' ? d.updatedAt : fallbackTime,
  };
}

/** 每位英雄一套初始牌组（合法 40 张，使用 `buildDemoDeck` 生成的构筑） */
export function starterDecks(now = Date.now()): SavedDeck[] {
  return HEROES.map((hero, i) => ({
    id: `starter_${hero.id}`,
    name: `${hero.name} · 初始牌组`,
    heroId: hero.id,
    cards: buildDemoDeck(hero.id),
    updatedAt: now + i,
  }));
}

/** 保证每位英雄至少有一套牌组（防止旧存档 / 误删后该英雄无牌可用） */
export function ensureStarterDecks(decks: SavedDeck[], now = Date.now()): SavedDeck[] {
  const result = [...decks];
  const starters = starterDecks(now);
  for (const hero of HEROES) {
    if (!result.some((d) => d.heroId === hero.id)) {
      result.push(starters.find((s) => s.heroId === hero.id)!);
    }
  }
  return result;
}

export function loadDecks(): SavedDeck[] {
  if (storageAvailable()) {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as unknown;
        if (Array.isArray(parsed)) {
          const cleaned = parsed.filter(isSavedDeck).map((d) => normalizeDeck(d, Date.now()));
          if (cleaned.length > 0) return ensureStarterDecks(cleaned);
        }
      }
    } catch {
      // 存档损坏时回退到初始牌组
    }
  }
  return starterDecks();
}

export function saveDecks(decks: SavedDeck[]): void {
  if (!storageAvailable()) return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(decks));
  } catch {
    // 隐私模式 / 配额满：忽略持久化失败，内存状态仍然有效
  }
}

let deckSeq = 0;

export function makeDeckId(heroId: string): string {
  deckSeq += 1;
  return `${heroId}_${Date.now().toString(36)}_${deckSeq.toString(36)}`;
}

/** 新建一套空卡组（名称在该英雄已有卡组中自动取不重复的编号） */
export function createNewDeck(decks: SavedDeck[], heroId: string): SavedDeck {
  const hero = HERO_MAP[heroId];
  if (!hero) throw new Error(`未知英雄：${heroId}`);
  const mine = decks.filter((d) => d.heroId === heroId);
  let n = mine.length + 1;
  const names = new Set(mine.map((d) => d.name));
  let name = `${hero.name} · 卡组 ${n}`;
  while (names.has(name)) {
    n += 1;
    name = `${hero.name} · 卡组 ${n}`;
  }
  return {
    id: makeDeckId(heroId),
    name,
    heroId,
    cards: [],
    updatedAt: Date.now(),
  };
}

export interface DeckStats {
  total: number;
  character: number;
  instant: number;
  program: number;
  field: number;
  key: number;
}

export function deckStats(cards: string[]): DeckStats {
  const stats: DeckStats = { total: cards.length, character: 0, instant: 0, program: 0, field: 0, key: 0 };
  for (const id of cards) {
    const def = CARD_MAP[id];
    if (!def) continue;
    stats[def.type] += 1;
    if (def.key) stats.key += 1;
  }
  return stats;
}

const TYPE_LABEL_FOR_STATS: Record<CardType, string> = {
  character: '角色',
  instant: '即兴',
  program: '节目',
  field: '场地',
};

export function deckTypeBreakdown(cards: string[]): { type: CardType; label: string; count: number }[] {
  const stats = deckStats(cards);
  return (Object.keys(TYPE_LABEL_FOR_STATS) as CardType[]).map((type) => ({
    type,
    label: TYPE_LABEL_FOR_STATS[type],
    count: stats[type],
  }));
}

const RARITY_ORDER: Record<string, number> = { N: 0, R: 1, SR: 2, UR: 3 };

/** 展示用「主役卡」：优先 KEY 主役，其次稀有度最高（同稀有度取舞台能力 / 舞台经验更高的角色） */
export function deckAce(cards: string[]): CardDef | null {
  const defs = cards.map((id) => CARD_MAP[id]).filter((d): d is CardDef => !!d);
  if (defs.length === 0) return null;
  const score = (d: CardDef) =>
    (d.key ? 100 : 0) + (RARITY_ORDER[d.rarity] ?? 0) * 10 + (d.type === 'character' ? 5 : 0) + ((d.atk ?? 0) + (d.def ?? 0)) / 10000;
  return [...defs].sort((a, b) => score(b) - score(a))[0];
}

/** 卡组是否可出战（正好 40 张、合法卡池、同名/KEY 限制） */
export function isDeckPlayable(deck: SavedDeck, unlockedStoryCardIds?: string[]): boolean {
  return validateDeck(deck.heroId, deck.cards, unlockedStoryCardIds ? { unlockedStoryCardIds } : undefined).ok;
}

export interface LobbySelection {
  heroes: [string, string];
  deckIds: [string, string];
}

export function loadLobbySelection(decks: SavedDeck[]): LobbySelection {
  const fallback: LobbySelection = {
    heroes: ['hero_nagisa', 'hero_mio'],
    deckIds: [
      decks.find((d) => d.heroId === 'hero_nagisa')?.id ?? '',
      decks.find((d) => d.heroId === 'hero_mio')?.id ?? '',
    ],
  };
  if (!storageAvailable()) return fallback;
  try {
    const raw = localStorage.getItem(SELECTION_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<LobbySelection>;
    const heroes = parsed.heroes;
    if (!heroes || !HERO_MAP[heroes[0]] || !HERO_MAP[heroes[1]]) return fallback;
    const ids = parsed.deckIds;
    const deck0 = decks.find((d) => d.id === ids?.[0] && d.heroId === heroes[0]);
    const deck1 = decks.find((d) => d.id === ids?.[1] && d.heroId === heroes[1]);
    return {
      heroes: [heroes[0], heroes[1]],
      deckIds: [
        deck0?.id ?? decks.find((d) => d.heroId === heroes[0])?.id ?? '',
        deck1?.id ?? decks.find((d) => d.heroId === heroes[1])?.id ?? '',
      ],
    };
  } catch {
    return fallback;
  }
}

export function saveLobbySelection(sel: LobbySelection): void {
  if (!storageAvailable()) return;
  try {
    localStorage.setItem(SELECTION_KEY, JSON.stringify(sel));
  } catch {
    // ignore
  }
}

const TYPE_ORDER: Record<CardType, number> = { character: 0, instant: 1, program: 2, field: 3 };

/** 把卡表按「同名合并」展示，排序：角色 → 即兴 → 节目 → 场地，再按稀有度/名字 */
export function groupDeck(cards: string[]): { card: CardDef; count: number }[] {
  const counts = new Map<string, number>();
  for (const id of cards) {
    if (!CARD_MAP[id]) continue;
    counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  return Array.from(counts.entries())
    .map(([id, count]) => ({ card: CARD_MAP[id], count }))
    .sort((a, b) => {
      const t = TYPE_ORDER[a.card.type] - TYPE_ORDER[b.card.type];
      if (t !== 0) return t;
      const r = (RARITY_ORDER[b.card.rarity] ?? 0) - (RARITY_ORDER[a.card.rarity] ?? 0);
      if (r !== 0) return r;
      return a.card.name.localeCompare(b.card.name, 'zh-Hans-CN');
    });
}

/** 在当前卡组基础上按「专属 → 颜色通用 → 中立」顺序补到 40 张（不超出同名上限） */
export function completeDeck(cards: string[], heroId: string): string[] {
  const hero = HERO_MAP[heroId];
  if (!hero) return [...cards];
  // 一键补全不自动填入剧情解锁卡（解锁后由玩家手动决定要不要带）
  const pool = cardsForHero(heroId).filter((c) => !c.unlockEpisodeId);
  const ordered = [
    ...pool.filter((c) => c.scope === 'character'),
    ...pool.filter((c) => c.scope === 'color'),
    ...pool.filter((c) => c.scope === 'neutral'),
  ];
  const counts = new Map<string, number>();
  const result: string[] = [];
  for (const id of cards) {
    const def = CARD_MAP[id];
    if (!def) continue;
    const n = counts.get(id) ?? 0;
    if (n >= maxCopies(def)) continue;
    counts.set(id, n + 1);
    result.push(id);
  }
  // 先尽量把已有同名卡补到上限，再逐张补新卡：与初始牌组观感一致，也避免重复塞满低稀有度
  for (const card of ordered) {
    let n = counts.get(card.id) ?? 0;
    const max = maxCopies(card);
    while (n < max && result.length < DECK_SIZE) {
      result.push(card.id);
      n += 1;
    }
    counts.set(card.id, n);
    if (result.length >= DECK_SIZE) break;
  }
  return result.slice(0, DECK_SIZE);
}
