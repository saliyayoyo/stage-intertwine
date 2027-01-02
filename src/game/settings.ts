/** 游戏设置：声音 / 画面 / 游玩选项（持久化到 localStorage） */

export interface GameSettings {
  /** 主音量 0–100 */
  masterVolume: number;
  /** 背景音乐 0–100 */
  bgmVolume: number;
  /** 音效 0–100 */
  sfxVolume: number;
  /** 全部静音 */
  muted: boolean;
  /** 减少动效（关闭大部分动画与过渡） */
  reducedMotion: boolean;
  /** 舞台射灯与星屑装饰 */
  stageLights: boolean;
  /** 高画质：毛玻璃与流光阴影；关闭后使用性能优先样式 */
  highQuality: boolean;
  /** 对局中手牌悬停放大 */
  handHoverZoom: boolean;
  /** 结束回合前需要确认 */
  confirmEndTurn: boolean;
  /** 暗场舞台主题：深色舞台 + 霓虹描边（卡面保持原色） */
  darkStage: boolean;
}

export const DEFAULT_SETTINGS: GameSettings = {
  masterVolume: 80,
  bgmVolume: 35,
  sfxVolume: 60,
  muted: false,
  reducedMotion: false,
  stageLights: true,
  highQuality: true,
  handHoverZoom: true,
  confirmEndTurn: false,
  darkStage: false,
};

export const SETTINGS_STORAGE_KEY = 'stage-intertwine:settings:v1';

export function clampVolume(value: unknown, fallback: number): number {
  const n = typeof value === 'number' && Number.isFinite(value) ? value : fallback;
  return Math.max(0, Math.min(100, Math.round(n)));
}

/** 把任意来源（localStorage / 旧版本）的数据归一化成完整、合法的设置对象 */
export function normalizeSettings(raw: unknown): GameSettings {
  const src = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const bool = (key: keyof GameSettings): boolean =>
    typeof src[key] === 'boolean' ? (src[key] as boolean) : (DEFAULT_SETTINGS[key] as boolean);
  return {
    masterVolume: clampVolume(src.masterVolume, DEFAULT_SETTINGS.masterVolume),
    bgmVolume: clampVolume(src.bgmVolume, DEFAULT_SETTINGS.bgmVolume),
    sfxVolume: clampVolume(src.sfxVolume, DEFAULT_SETTINGS.sfxVolume),
    muted: bool('muted'),
    reducedMotion: bool('reducedMotion'),
    stageLights: bool('stageLights'),
    highQuality: bool('highQuality'),
    handHoverZoom: bool('handHoverZoom'),
    confirmEndTurn: bool('confirmEndTurn'),
    darkStage: bool('darkStage'),
  };
}

export function loadSettings(): GameSettings {
  try {
    if (typeof localStorage !== 'undefined') {
      const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
      if (raw) return normalizeSettings(JSON.parse(raw));
    }
  } catch {
    // 存档损坏 / 隐私模式：回退默认值
  }
  return { ...DEFAULT_SETTINGS };
}

export function saveSettings(settings: GameSettings): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(normalizeSettings(settings)));
    }
  } catch {
    // 忽略持久化失败，内存状态仍然有效
  }
}

export function defaultSettings(): GameSettings {
  return { ...DEFAULT_SETTINGS };
}

export type SettingsCategory = 'audio' | 'video' | 'gameplay' | 'other';

export const SETTINGS_CATEGORIES: { id: SettingsCategory; label: string; en: string; icon: string }[] = [
  { id: 'audio', label: '声音', en: 'AUDIO', icon: '♪' },
  { id: 'video', label: '画面', en: 'VIDEO', icon: '✦' },
  { id: 'gameplay', label: '游玩', en: 'GAMEPLAY', icon: '♡' },
  { id: 'other', label: '其他', en: 'OTHER', icon: '⚙' },
];
