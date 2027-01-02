import { describe, expect, it } from 'vitest';
import { buildCodexEntries, CODEX_CATEGORIES } from '../src/ui/TourCodexScreen';
import { emptyArchive } from '../src/game/tour/archive';
import { ACCIDENT_IDS, TOUR_SPECIALS } from '../src/game/tour/cards';
import { DRINKS, ENEMIES, EVENTS, ITEMS, PLANS } from '../src/game/tour/data';
import { LANE_META, NODE_META } from '../src/game/tour/map';

describe('巡演图鉴：数据源动态同步', () => {
  const entries = buildCodexEntries(emptyArchive());
  const ids = (category: string) => entries.filter((e) => e.category === category).map((e) => e.id);

  it('覆盖全部图鉴分类，且无空分类', () => {
    expect(CODEX_CATEGORIES.length).toBe(7);
    for (const c of CODEX_CATEGORIES) {
      expect(entries.filter((e) => e.category === c.id).length, c.label).toBeGreaterThan(0);
    }
  });

  it('敌人条目与 ENEMIES 表一一对应，含完整意图表', () => {
    expect(ids('enemy').sort()).toEqual(Object.keys(ENEMIES).sort());
    for (const def of Object.values(ENEMIES)) {
      const entry = entries.find((e) => e.category === 'enemy' && e.id === def.id)!;
      expect(entry.act).toBe(def.act);
      for (const intent of def.intents) expect(entry.detailLines.join('\n')).toContain(intent.text);
    }
  });

  it('道具 / 特调 / 企划案 / 外景事件条目与数据表一一对应', () => {
    expect(ids('item').sort()).toEqual(ITEMS.map((x) => x.id).sort());
    expect(ids('drink').sort()).toEqual(DRINKS.map((x) => x.id).sort());
    expect(ids('plan').sort()).toEqual(PLANS.map((x) => x.id).sort());
    expect(ids('event').sort()).toEqual(EVENTS.map((x) => x.id).sort());
  });

  it('基础牌与事故牌条目与 TOUR_SPECIALS 一一对应', () => {
    expect(ids('special').sort()).toEqual(Object.keys(TOUR_SPECIALS).sort());
    expect(ACCIDENT_IDS.every((id) => ids('special').includes(id))).toBe(true);
  });

  it('路线节点与双轨说明全部收录', () => {
    expect(ids('node')).toContain('node_mystery');
    expect(ids('node').length).toBe(Object.keys(NODE_META).length + Object.keys(LANE_META).length);
  });

  it('未解锁条目带有标记，已解锁内容可读', () => {
    const locked = entries.filter((e) => e.unlocked === false);
    expect(locked.length).toBeGreaterThan(0);
    expect(entries.find((e) => e.id === 'basic_haruchun')?.unlocked).toBe(true);
    expect(entries.find((e) => e.id === 'accident_regret')?.name).toBe('走神');
    expect(entries.find((e) => e.id === 'accident_regret')?.text).toContain('失去 150 点气场');
  });
});
