import { afterEach, describe, expect, it } from 'vitest';
import { HERO_MAP } from '../src/game/data';
import {
  CINEMA_SECTIONS,
  STORY_AGENCIES,
  STORY_CHARACTERS,
  STORY_EPISODES,
  STORY_STORAGE_KEY,
  completeStoryEpisode,
  emptyStoryProgress,
  episodeNumber,
  episodesForAgency,
  episodesForHero,
  formatStoryDate,
  getAgency,
  getEpisode,
  loadStoryProgress,
  normalizeStoryProgress,
  recordStoryPosition,
  restartStoryEpisode,
  saveStoryProgress,
  sortAgencies,
  sortByAddedAt,
  validateStoryData,
  type StoryEpisode,
} from '../src/game/story';

const AGENCY = STORY_AGENCIES[0];

/** 占位剧情已删除，剧集数据待重写；进度函数用一份最小合成剧集做单测。 */
const EP: StoryEpisode = {
  id: 'ep_test_fixture',
  agencyId: 'agency_990',
  title: '测试剧集',
  titleEn: 'TEST EPISODE',
  addedAt: 20261231,
  summary: '仅用于测试进度存储。',
  tagline: '测试。',
  runtime: '约 1 分钟',
  cast: ['producer', 'mio'],
  featuredHeroIds: [],
  scenes: [
    { id: 'rain_night', label: 'SCENE 01', title: '第一幕', subtitle: 'ONE' },
    { id: 'curtain_call', label: 'SCENE 02', title: '第二幕', subtitle: 'TWO' },
  ],
  lines: [
    { scene: 'rain_night', speaker: 'narrator', text: '第一句。' },
    { scene: 'rain_night', speaker: 'producer', text: '第二句。' },
    { scene: 'curtain_call', speaker: 'mio', text: '第三句。' },
    { scene: 'curtain_call', speaker: 'narrator', text: '第四句。' },
  ],
};

const originalStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');

function mockStorage() {
  const store = new Map<string, string>();
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
      setItem: (k: string, v: string) => store.set(k, String(v)),
      removeItem: (k: string) => store.delete(k),
      clear: () => store.clear(),
    },
  });
  return store;
}

afterEach(() => {
  if (originalStorage) Object.defineProperty(globalThis, 'localStorage', originalStorage);
  else delete (globalThis as { localStorage?: unknown }).localStorage;
});

describe('放映馆 · 剧情分栏数据', () => {
  it('首段个人线《月城澪篇 01》已上映，数据自检通过，旧占位剧情不存在', () => {
    expect(STORY_EPISODES).toHaveLength(1);
    expect(STORY_EPISODES[0].title).toBe('月城澪篇 01');
    expect(STORY_EPISODES[0].id).toBe('ep_990_mio_01');
    expect(validateStoryData()).toEqual([]);
    expect(getEpisode('ep_990_001_past_him')).toBeUndefined();
  });

  it('分栏：剧情 + 卡池图鉴', () => {
    expect(CINEMA_SECTIONS.map((s) => s.id)).toEqual(['story', 'collection']);
    expect(CINEMA_SECTIONS[0].label).toBe('剧情');
    expect(CINEMA_SECTIONS[1].label).toBe('卡池图鉴');
  });

  it('990事务所：旗下现役为神宫寺其方 / 天隙凛音 / 和泉渚，已上映 1 期往事个人线剧集', () => {
    expect(AGENCY.id).toBe('agency_990');
    expect(AGENCY.name).toBe('990事务所');
    expect(AGENCY.mark).toBe('990');
    expect(AGENCY.members.map((m) => m.name)).toEqual(['神宫寺其方', '天隙凛音', '和泉渚']);
    expect(AGENCY.members.map((m) => m.heroId)).toEqual(['hero_kihou', 'hero_rinne', 'hero_nagisa']);
    for (const m of AGENCY.members) {
      expect(HERO_MAP[m.heroId]).toBeTruthy();
      expect(episodesForHero(m.heroId)).toEqual([]);
    }
    expect(episodesForAgency('agency_990')).toHaveLength(1);
    expect(episodeNumber(EP)).toBe(0);
  });

  it('演员表：制作人无立绘；月城澪与桐生茜拥有立绘', () => {
    expect(STORY_CHARACTERS.producer.name).toBe('制作人');
    expect(STORY_CHARACTERS.producer.hasPortrait).toBe(false);
    expect(STORY_CHARACTERS.mio.name).toBe('月城澪');
    expect(STORY_CHARACTERS.mio.hasPortrait).toBe(true);
    expect(STORY_CHARACTERS.akane.name).toBe('桐生茜');
    expect(STORY_CHARACTERS.akane.hasPortrait).toBe(true);
  });

  it('剧集按添加时间顺延（不依赖故事内时间线）', () => {
    const shuffled = [
      { id: 'b', addedAt: 20261226 },
      { id: 'c', addedAt: 20261224 },
      { id: 'a', addedAt: 20261225 },
    ];
    expect(sortByAddedAt(shuffled).map((e) => e.id)).toEqual(['c', 'a', 'b']);
    expect(sortAgencies().map((a) => a.id)).toEqual([
      ...STORY_AGENCIES,
    ]
      .sort((a, b) => a.addedAt - b.addedAt)
      .map((a) => a.id));
    expect(formatStoryDate(20261224)).toBe('2026.12.24');
    expect(formatStoryDate(123)).toBe('123');
    expect(getAgency('agency_990')?.name).toBe('990事务所');
    expect(getAgency('missing')).toBeUndefined();
    expect(getEpisode(EP.id)).toBeUndefined();
  });
});

describe('放映馆 · 剧情进度存储', () => {
  it('默认进度为空；记录位置时钳制范围，回到第 0 句时清除当前位置', () => {
    const empty = emptyStoryProgress();
    expect(empty.positions).toEqual({});
    expect(empty.completed).toEqual([]);

    let p = recordStoryPosition(empty, EP, 2);
    expect(p.positions[EP.id]).toBe(2);
    expect(empty.positions[EP.id]).toBeUndefined(); // 不修改原对象

    p = recordStoryPosition(p, EP, -5);
    expect(p.positions[EP.id]).toBeUndefined();

    p = recordStoryPosition(empty, EP, 9999);
    expect(p.positions[EP.id]).toBe(EP.lines.length - 1);
  });

  it('完成后清除中途位置并避免重复记录；重新放映会清除完成标记', () => {
    let p = recordStoryPosition(emptyStoryProgress(), EP, 2);
    p = completeStoryEpisode(p, EP);
    expect(p.completed).toEqual([EP.id]);
    expect(p.positions[EP.id]).toBeUndefined();
    expect(completeStoryEpisode(p, EP).completed).toEqual([EP.id]);

    const restarted = restartStoryEpisode(p, EP.id);
    expect(restarted.completed).toEqual([]);
    expect(restarted.completedEver).toContain(EP.id); // 历史完播解锁记录不因重温而清除
    expect(restarted.positions[EP.id]).toBeUndefined();

    // 已看完后重新放映并推进到第 2 句起：回到放映中状态
    const replaying = recordStoryPosition(p, EP, 2);
    expect(replaying.completed).toEqual([]);
    expect(replaying.positions[EP.id]).toBe(2);
  });

  it('清洗非法 / 越界 / 未知剧集的存储数据', () => {
    expect(normalizeStoryProgress(null)).toEqual(emptyStoryProgress());
    expect(normalizeStoryProgress('bad')).toEqual(emptyStoryProgress());
    // 当前没有已登记的剧集：任何记录都应被清洗掉
    const normalized = normalizeStoryProgress({
      positions: { [EP.id]: 2, missing: 3, bad: 'x' },
      completed: [EP.id, EP.id, 'missing', 5],
    });
    expect(normalized).toEqual(emptyStoryProgress());
  });

  it('localStorage 读写：保存、重新加载、损坏数据安全降级、无 localStorage 安全降级', () => {
    const store = mockStorage();
    const p = recordStoryPosition(emptyStoryProgress(), EP, 1);
    saveStoryProgress(p);
    expect(store.has(STORY_STORAGE_KEY)).toBe(true);
    // 未登记的剧集不会被读回
    expect(loadStoryProgress()).toEqual(emptyStoryProgress());

    store.set(STORY_STORAGE_KEY, '{broken json');
    expect(loadStoryProgress()).toEqual(emptyStoryProgress());

    delete (globalThis as { localStorage?: unknown }).localStorage;
    expect(loadStoryProgress()).toEqual(emptyStoryProgress());
    expect(() => saveStoryProgress(p)).not.toThrow();
  });
});
