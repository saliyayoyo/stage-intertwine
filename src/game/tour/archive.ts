/**
 * 巡演档案（局外成长 A+B：只解锁内容与难度，不做任何数值成长）与局内存读档。
 * 档案存储键：stage-intertwine:tour:archive:v1
 * 局内存档键：stage-intertwine:tour:run:v1（与共演卡组 / 大厅 / 设置互不覆盖）
 */
import { CARD_MAP } from '../data';
import { ARCHIVE_TIERS, TIER_MAP, TIER_ORDER, evaluateRunResult } from './data';
import type {
  ArchiveTierId,
  ArchiveUnlocks,
  TourArchiveState,
  TourRating,
  TourRecord,
  TourRunState,
} from './types';

export const ARCHIVE_STORAGE_KEY = 'stage-intertwine:tour:archive:v1';
export const RUN_STORAGE_KEY = 'stage-intertwine:tour:run:v1';

function storageAvailable(): boolean {
  try {
    return typeof localStorage !== 'undefined';
  } catch {
    return false;
  }
}

export function emptyArchive(): TourArchiveState {
  return { version: 1, records: [] };
}

const RESULT_VALUES = ['clear', 'defeat', 'aborted'];
const RATINGS: TourRating[] = ['S', 'A', 'B', 'C'];

function normalizeRecord(raw: unknown): TourRecord | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.heroId !== 'string' || !Array.isArray(r.bossesDefeated)) return null;
  const result = RESULT_VALUES.includes(r.result as string) ? (r.result as TourRecord['result']) : 'aborted';
  const rating = RATINGS.includes(r.rating as TourRating) ? (r.rating as TourRating) : 'C';
  const stats = (r.stats ?? {}) as Record<string, unknown>;
  return {
    id: typeof r.id === 'string' ? r.id : `r_${String(r.at ?? Date.now())}`,
    at: typeof r.at === 'number' ? r.at : Date.now(),
    heroId: r.heroId,
    difficulty: typeof r.difficulty === 'number' ? r.difficulty : 0,
    result,
    actReached: typeof r.actReached === 'number' ? r.actReached : 1,
    bossesDefeated: (r.bossesDefeated as unknown[]).filter((n): n is number => typeof n === 'number'),
    rating,
    score: typeof r.score === 'number' ? r.score : 0,
    fans: typeof r.fans === 'number' ? r.fans : 0,
    stats: {
      vo: typeof stats.vo === 'number' ? stats.vo : 0,
      da: typeof stats.da === 'number' ? stats.da : 0,
      vi: typeof stats.vi === 'number' ? stats.vi : 0,
    },
    deck: Array.isArray(r.deck)
      ? (r.deck as unknown[])
          .filter((d): d is Record<string, unknown> => !!d && typeof d === 'object')
          .map((d) => ({ cardId: String(d.cardId ?? ''), upgraded: !!d.upgraded }))
      : [],
    items: Array.isArray(r.items) ? (r.items as unknown[]).filter((x): x is string => typeof x === 'string') : [],
    seed: typeof r.seed === 'number' ? r.seed : 0,
    durationMs: typeof r.durationMs === 'number' ? r.durationMs : 0,
  };
}

export function normalizeArchive(raw: unknown): TourArchiveState {
  if (!raw || typeof raw !== 'object') return emptyArchive();
  const obj = raw as Record<string, unknown>;
  const list = Array.isArray(obj.records) ? obj.records : [];
  const records = list.map(normalizeRecord).filter((r): r is TourRecord => !!r);
  return { version: 1, records: records.slice(-100) };
}

export function loadArchive(): TourArchiveState {
  if (storageAvailable()) {
    try {
      const raw = localStorage.getItem(ARCHIVE_STORAGE_KEY);
      if (raw) return normalizeArchive(JSON.parse(raw));
    } catch {
      // 存档损坏时回退空档案
    }
  }
  return emptyArchive();
}

export function saveArchive(archive: TourArchiveState): void {
  if (!storageAvailable()) return;
  try {
    localStorage.setItem(ARCHIVE_STORAGE_KEY, JSON.stringify(normalizeArchive(archive)));
  } catch {
    // 忽略持久化失败
  }
}

export interface UnlockFlags {
  rookie: boolean;
  trouper: boolean;
  star: boolean;
  legend: boolean;
  hasBeatenAct1: boolean;
  hasClearedDiff0: boolean;
  clearedDiff3: boolean;
  clearedCenters: string[];
}

export function unlockFlags(archive: TourArchiveState): UnlockFlags {
  const records = archive.records;
  const hasBeatenAct1 = records.some((r) => r.bossesDefeated.includes(1));
  const hasClearedDiff0 = records.some((r) => r.result === 'clear' && r.difficulty === 0);
  const clearedCenters = Array.from(
    new Set(records.filter((r) => r.result === 'clear' && r.difficulty === 0).map((r) => r.heroId)),
  );
  const clearedDiff3 = records.some((r) => r.result === 'clear' && r.difficulty >= 3);
  const legend = clearedCenters.length >= 4 || clearedDiff3;
  return {
    rookie: hasBeatenAct1,
    trouper: hasClearedDiff0,
    star: clearedCenters.length >= 2,
    legend,
    hasBeatenAct1,
    hasClearedDiff0,
    clearedDiff3,
    clearedCenters,
  };
}

/** 计算当前档案已解锁的档位与内容池（累积：见习 → 新人 → 巡演者 → 明星 → 传说） */
export function computeUnlocks(archive: TourArchiveState): ArchiveUnlocks {
  const flags = unlockFlags(archive);
  const reached: Record<ArchiveTierId, boolean> = {
    trainee: true,
    rookie: flags.rookie,
    trouper: flags.trouper,
    star: flags.star,
    legend: flags.legend,
  };
  const tiers: ArchiveTierId[] = [];
  for (const id of TIER_ORDER) {
    if (reached[id]) tiers.push(id);
    else break;
  }
  const srCards: string[] = [];
  const plans: string[] = [];
  const items: string[] = [];
  const events: string[] = [];
  for (const id of TIER_ORDER) {
    if (!reached[id]) continue;
    const def = TIER_MAP[id];
    for (const c of def.addSR) if (!srCards.includes(c)) srCards.push(c);
    for (const c of def.addPlans) if (!plans.includes(c)) plans.push(c);
    for (const c of def.addItems) if (!items.includes(c)) items.push(c);
    for (const c of def.addEvents) if (!events.includes(c)) events.push(c);
  }
  const tier = tiers[tiers.length - 1] ?? 'trainee';
  return {
    tier,
    tiers,
    srCards,
    plans,
    items,
    events,
    maxDifficulty: TIER_MAP[tier].maxDifficulty,
  };
}

/** 某张卡是否在当前档案的抽取池内（N / R 恒解锁；SR 按档位解锁） */
export function isCardUnlocked(unlocks: ArchiveUnlocks, cardId: string): boolean {
  const def = CARD_MAP[cardId];
  if (!def) return false;
  if (def.rarity === 'SR' || def.rarity === 'UR') return unlocks.srCards.includes(cardId);
  return true;
}

/** 每档解锁条件是否已满足（用于档案页展示） */
export function tierConditionMet(archive: TourArchiveState, tier: ArchiveTierId): boolean {
  const flags = unlockFlags(archive);
  if (tier === 'trainee') return true;
  return flags[tier];
}

export interface SettleResult {
  archive: TourArchiveState;
  record: TourRecord;
  newlyUnlockedTiers: ArchiveTierId[];
  newSRCards: string[];
  unlocksBefore: ArchiveUnlocks;
  unlocksAfter: ArchiveUnlocks;
}

/** 结算一局巡演（胜败与放弃都结算、都推进档案），返回写入记录后的新档案与解锁变化 */
export function settleTourRun(archive: TourArchiveState, run: TourRunState, now = Date.now()): SettleResult {
  const base = run.result ?? evaluateRunResult(run, 'aborted');
  const record: TourRecord = {
    id: `r_${now.toString(36)}_${run.seed.toString(36)}_${archive.records.length}`,
    at: now,
    heroId: run.heroId,
    difficulty: run.difficulty,
    result: base.result,
    actReached: run.act,
    bossesDefeated: base.bossesDefeated,
    rating: base.rating,
    score: base.score,
    fans: run.fans,
    stats: { ...run.stats },
    deck: run.deck.map((c) => ({ cardId: c.cardId, upgraded: c.upgraded })),
    items: [...run.items],
    seed: run.seed,
    durationMs: Math.max(0, now - run.startedAt),
  };
  const before = computeUnlocks(archive);
  const nextArchive: TourArchiveState = {
    version: 1,
    records: [...archive.records, record].slice(-100),
  };
  const after = computeUnlocks(nextArchive);
  const newlyUnlockedTiers = after.tiers.filter((t) => !before.tiers.includes(t));
  const newSRCards = after.srCards.filter((c) => !before.srCards.includes(c));
  return {
    archive: nextArchive,
    record,
    newlyUnlockedTiers,
    newSRCards,
    unlocksBefore: before,
    unlocksAfter: after,
  };
}

// ───────────────────────── 局内自动存档 ─────────────────────────

export function saveTourRun(run: TourRunState): void {
  if (!storageAvailable()) return;
  try {
    localStorage.setItem(RUN_STORAGE_KEY, JSON.stringify(run));
  } catch {
    // 配额满 / 隐私模式：忽略
  }
}

function isRunShape(value: unknown): value is TourRunState {
  if (!value || typeof value !== 'object') return false;
  const r = value as Record<string, unknown>;
  return (
    typeof r.seed === 'number' &&
    typeof r.heroId === 'string' &&
    typeof r.phase === 'string' &&
    typeof r.aura === 'number' &&
    typeof r.act === 'number' &&
    Array.isArray(r.maps) &&
    Array.isArray(r.deck) &&
    Array.isArray(r.items) &&
    Array.isArray(r.drinks) &&
    Array.isArray(r.plans) &&
    typeof r.stats === 'object' &&
    r.stats !== null
  );
}

export function loadTourRun(): TourRunState | null {
  if (!storageAvailable()) return null;
  try {
    const raw = localStorage.getItem(RUN_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as unknown;
    if (!isRunShape(parsed)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function clearTourRun(): void {
  if (!storageAvailable()) return;
  try {
    localStorage.removeItem(RUN_STORAGE_KEY);
  } catch {
    // ignore
  }
}

export { ARCHIVE_TIERS, TIER_MAP, TIER_ORDER };
