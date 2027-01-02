/** 巡演专用种子随机（与共演引擎互不影响；挂在 run.rngState 上可复现） */

export interface RngHolder {
  rngState: number;
}

export function tourRand(holder: RngHolder): number {
  holder.rngState = (holder.rngState + 0x6d2b79f5) >>> 0;
  let t = holder.rngState;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function tourInt(holder: RngHolder, maxExclusive: number): number {
  if (maxExclusive <= 1) return 0;
  return Math.floor(tourRand(holder) * maxExclusive);
}

export function tourPick<T>(holder: RngHolder, list: T[]): T | null {
  if (list.length === 0) return null;
  return list[tourInt(holder, list.length)];
}

export function tourShuffle<T>(holder: RngHolder, list: T[]): void {
  for (let i = list.length - 1; i > 0; i -= 1) {
    const j = Math.floor(tourRand(holder) * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
}

/** 独立随机源：用于地图生成等不影响 run.rngState 的场景 */
export function makeRng(seed: number): RngHolder {
  return { rngState: seed >>> 0 };
}

export function seedFrom(base: number, salt: string): number {
  let h = 2166136261 ^ (base >>> 0);
  for (let i = 0; i < salt.length; i += 1) {
    h ^= salt.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
