/**
 * 本地玩家身份：把主界面右上角的企划人名片作为可编辑昵称，
 * 本地持久化，并自动预填到联机大厅 / 房间的昵称字段。
 */
export interface PlayerIdentity {
  nickname: string;
}

export const IDENTITY_STORAGE_KEY = 'stage-intertwine:identity:v1';
/** 旧版联机昵称存档键：首次读取身份时自动迁移其中的昵称 */
export const LEGACY_NET_PROFILE_KEY = 'stage-intertwine:net:profile';
export const IDENTITY_MAX_LENGTH = 16;
export const DEFAULT_NICKNAME = '见习企划人';
export const IDENTITY_ROLE_EN = 'PLANNER';
export const IDENTITY_ROLE_NAME = '企划人';

/** 归一化昵称：折叠空白、去掉首尾空格、截断到 16 字；空内容回退默认昵称。 */
export function normalizeNickname(raw: unknown): string {
  const text =
    typeof raw === 'string'
      ? raw
          .replace(/[\r\n\t]+/g, ' ')
          .replace(/\s+/g, ' ')
          .trim()
      : '';
  const clipped = text.slice(0, IDENTITY_MAX_LENGTH).trim();
  return clipped || DEFAULT_NICKNAME;
}

export function normalizeIdentity(raw: unknown): PlayerIdentity {
  const src = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : null;
  return { nickname: normalizeNickname(src?.nickname) };
}

/** 读取本地身份：新键 → 迁移旧联机昵称 → 默认「见习企划人」。 */
export function loadIdentity(): PlayerIdentity {
  if (typeof localStorage === 'undefined') return { nickname: DEFAULT_NICKNAME };
  try {
    const raw = localStorage.getItem(IDENTITY_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as { nickname?: unknown } | null;
      if (parsed && typeof parsed.nickname === 'string' && parsed.nickname.trim()) {
        return { nickname: normalizeNickname(parsed.nickname) };
      }
    }
  } catch {
    /* 损坏时继续尝试旧存档 / 默认值 */
  }
  try {
    const legacy = localStorage.getItem(LEGACY_NET_PROFILE_KEY);
    if (legacy) {
      const parsed = JSON.parse(legacy) as { name?: unknown } | null;
      if (parsed && typeof parsed.name === 'string' && parsed.name.trim()) {
        return { nickname: normalizeNickname(parsed.name) };
      }
    }
  } catch {
    /* ignore */
  }
  return { nickname: DEFAULT_NICKNAME };
}

/** 保存本地身份，并同步写一份旧联机 profile（兼容旧版本读取）。 */
export function saveIdentity(identity: Partial<PlayerIdentity> | string): PlayerIdentity {
  const next: PlayerIdentity = {
    nickname: normalizeNickname(typeof identity === 'string' ? identity : identity?.nickname),
  };
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(IDENTITY_STORAGE_KEY, JSON.stringify(next));
      localStorage.setItem(LEGACY_NET_PROFILE_KEY, JSON.stringify({ name: next.nickname }));
    }
  } catch {
    /* 隐私模式 / 配额满：忽略持久化失败，内存状态仍然有效 */
  }
  return next;
}
