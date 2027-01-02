import { afterEach, describe, expect, it } from 'vitest';
import {
  DEFAULT_NICKNAME,
  IDENTITY_MAX_LENGTH,
  IDENTITY_ROLE_EN,
  IDENTITY_ROLE_NAME,
  IDENTITY_STORAGE_KEY,
  LEGACY_NET_PROFILE_KEY,
  loadIdentity,
  normalizeIdentity,
  normalizeNickname,
  saveIdentity,
} from '../src/game/identity';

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

describe('本地身份：预填昵称与持久化', () => {
  it('默认昵称与角色标签符合当前版本', () => {
    expect(DEFAULT_NICKNAME.trim().length).toBeGreaterThan(0);
    expect(IDENTITY_ROLE_NAME.length).toBeGreaterThan(0);
    expect(IDENTITY_ROLE_EN).toMatch(/^[A-Z]+$/);
    expect(IDENTITY_MAX_LENGTH).toBe(16);
  });

  it('normalizeNickname 折叠空白、截断 16 字、空值回退默认', () => {
    expect(normalizeNickname('  小 明\n\t测试  ')).toBe('小 明 测试');
    expect(normalizeNickname('12345678901234567890')).toBe('1234567890123456');
    expect(normalizeNickname('   ')).toBe(DEFAULT_NICKNAME);
    expect(normalizeNickname(null)).toBe(DEFAULT_NICKNAME);
    expect(normalizeIdentity({ nickname: '  阿广  ' })).toEqual({ nickname: '阿广' });
    expect(normalizeIdentity(null)).toEqual({ nickname: DEFAULT_NICKNAME });
  });

  it('无 localStorage 时读取默认身份且保存不抛错', () => {
    expect(loadIdentity()).toEqual({ nickname: DEFAULT_NICKNAME });
    expect(() => saveIdentity({ nickname: '测试昵称' })).not.toThrow();
    expect(saveIdentity('  测试昵称  ')).toEqual({ nickname: '测试昵称' });
  });

  it('localStorage 读写往返：新键保存、同步旧联机 profile、旧存档迁移、损坏回退默认', () => {
    (globalThis as { localStorage?: unknown }).localStorage = fakeStorage;
    expect(loadIdentity()).toEqual({ nickname: DEFAULT_NICKNAME });

    expect(saveIdentity({ nickname: '  星野 爱推  ' })).toEqual({ nickname: '星野 爱推' });
    expect(JSON.parse(memory.get(IDENTITY_STORAGE_KEY)!).nickname).toBe('星野 爱推');
    expect(JSON.parse(memory.get(LEGACY_NET_PROFILE_KEY)!).name).toBe('星野 爱推');
    expect(loadIdentity()).toEqual({ nickname: '星野 爱推' });

    // 仅存在旧版联机昵称时迁移为身份昵称
    memory.clear();
    memory.set(LEGACY_NET_PROFILE_KEY, JSON.stringify({ name: '旧联机昵称' }));
    expect(loadIdentity()).toEqual({ nickname: '旧联机昵称' });

    // 新键损坏时回退旧联机昵称；两者都损坏时回退默认昵称
    memory.set(IDENTITY_STORAGE_KEY, '{broken');
    expect(loadIdentity()).toEqual({ nickname: '旧联机昵称' });
    memory.set(LEGACY_NET_PROFILE_KEY, '{broken');
    expect(loadIdentity()).toEqual({ nickname: DEFAULT_NICKNAME });

    // 空昵称保存回退默认
    expect(saveIdentity({ nickname: '   ' })).toEqual({ nickname: DEFAULT_NICKNAME });
    expect(loadIdentity()).toEqual({ nickname: DEFAULT_NICKNAME });
  });
});
