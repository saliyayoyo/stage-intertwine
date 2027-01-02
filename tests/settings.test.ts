import { afterEach, describe, expect, it } from 'vitest';
import {
  DEFAULT_SETTINGS,
  SETTINGS_STORAGE_KEY,
  clampVolume,
  defaultSettings,
  loadSettings,
  normalizeSettings,
  saveSettings,
} from '../src/game/settings';
import { audioState, configureAudio, playSfx, unlockAudio } from '../src/game/audio';

const memory = new Map<string, string>();
const fakeStorage = {
  getItem: (k: string) => memory.get(k) ?? null,
  setItem: (k: string, v: string) => void memory.set(k, v),
  removeItem: (k: string) => void memory.delete(k),
  clear: () => memory.clear(),
};

afterEach(() => {
  memory.clear();
  delete (globalThis as { localStorage?: unknown }).localStorage;
});

describe('设置存储', () => {
  it('默认值合法：三档音量在 0–100，动效/灯光/高画质/悬停放大默认开启，回合确认默认关闭', () => {
    expect(DEFAULT_SETTINGS.masterVolume).toBe(80);
    expect(DEFAULT_SETTINGS.bgmVolume).toBe(35);
    expect(DEFAULT_SETTINGS.sfxVolume).toBe(60);
    expect(DEFAULT_SETTINGS.muted).toBe(false);
    expect(DEFAULT_SETTINGS.reducedMotion).toBe(false);
    expect(DEFAULT_SETTINGS.stageLights).toBe(true);
    expect(DEFAULT_SETTINGS.highQuality).toBe(true);
    expect(DEFAULT_SETTINGS.handHoverZoom).toBe(true);
    expect(DEFAULT_SETTINGS.confirmEndTurn).toBe(false);
    // 返回副本，改返回值不影响默认值
    const copy = defaultSettings();
    copy.masterVolume = 1;
    expect(DEFAULT_SETTINGS.masterVolume).toBe(80);
  });

  it('normalizeSettings 对非法值回退、对音量取整并夹到 0–100', () => {
    expect(clampVolume(-20, 50)).toBe(0);
    expect(clampVolume(180, 50)).toBe(100);
    expect(clampVolume(55.6, 50)).toBe(56);
    expect(clampVolume('loud', 50)).toBe(50);
    expect(clampVolume(Number.NaN, 50)).toBe(50);

    const s = normalizeSettings({
      masterVolume: 150,
      bgmVolume: -10,
      sfxVolume: 'oops',
      muted: 'yes',
      reducedMotion: true,
      stageLights: 0,
      highQuality: false,
      handHoverZoom: null,
      confirmEndTurn: true,
      darkStage: 'night',
      unknownField: 123,
    });
    expect(s).toEqual({
      masterVolume: 100,
      bgmVolume: 0,
      sfxVolume: DEFAULT_SETTINGS.sfxVolume,
      muted: false,
      reducedMotion: true,
      stageLights: true, // 非 boolean 回退默认 true
      highQuality: false,
      handHoverZoom: true,
      confirmEndTurn: true,
      darkStage: false, // 非 boolean 回退默认 false
    });
    expect(normalizeSettings({ darkStage: true }).darkStage).toBe(true);
    expect(normalizeSettings(null)).toEqual(DEFAULT_SETTINGS);
    expect(normalizeSettings('garbage')).toEqual(DEFAULT_SETTINGS);
  });

  it('无 localStorage 时读取默认值且保存不抛错', () => {
    expect(loadSettings()).toEqual(DEFAULT_SETTINGS);
    expect(() => saveSettings({ ...DEFAULT_SETTINGS, masterVolume: 10 })).not.toThrow();
  });

  it('有 localStorage 时读写往返；损坏的 JSON 回退默认值', () => {
    (globalThis as { localStorage?: unknown }).localStorage = fakeStorage;
    expect(loadSettings()).toEqual(DEFAULT_SETTINGS);

    const custom = {
      ...DEFAULT_SETTINGS,
      masterVolume: 30,
      bgmVolume: 0,
      muted: true,
      reducedMotion: true,
      highQuality: false,
      confirmEndTurn: true,
    };
    saveSettings(custom);
    expect(memory.has(SETTINGS_STORAGE_KEY)).toBe(true);
    expect(loadSettings()).toEqual(custom);

    memory.set(SETTINGS_STORAGE_KEY, '{broken json');
    expect(loadSettings()).toEqual(DEFAULT_SETTINGS);
  });
});

describe('音频引擎（Node 环境安全降级）', () => {
  it('没有 WebAudio 时不抛错，状态为未就绪', () => {
    expect(() => configureAudio({ ...DEFAULT_SETTINGS, masterVolume: 50 })).not.toThrow();
    expect(() => unlockAudio()).not.toThrow();
    expect(() => playSfx('click')).not.toThrow();
    expect(() => playSfx('victory')).not.toThrow();
    expect(audioState()).toEqual({ ready: false, state: null, bgmRunning: false });
  });
});
