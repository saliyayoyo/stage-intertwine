import { describe, expect, it } from 'vitest';
import { CARDS, cardToView } from '../src/game/data';
import {
  GLOSSARY,
  GLOSSARY_MAP,
  KEYWORD_TEXT,
  TERM_LABELS,
  glossaryDesc,
  glossaryForMode,
  glossaryForView,
  isCriticalAura,
} from '../src/game/keywords';
import { tourCardView } from '../src/game/tour/cards';

describe('规则词条表与卡牌详情词条标注', () => {
  it('全量词条完整：关键词 / 触发词 / 限制词 / 状态，且两模式划分正确', () => {
    const ids = GLOSSARY.map((e) => e.id);
    for (const id of [
      'spotlight',
      'haste',
      'charm',
      'flash',
      'pierce',
      'relay',
      'death',
      'duration',
      'dormant',
      'key',
      'oncePerTurn',
      'critical',
      'activate',
      'discover',
      'tideCounter',
      'marks',
      'cheerCounter',
      'mood',
      'break',
      'weak',
      'accident',
    ]) {
      expect(ids, id).toContain(id);
      expect(GLOSSARY_MAP[id].desc.length, id).toBeGreaterThan(10);
    }
    for (const e of GLOSSARY) {
      expect(e.label.trim().length, e.id).toBeGreaterThan(0);
      expect(e.desc.trim().length, e.id).toBeGreaterThan(10);
      if (e.tourDesc) expect(e.tourDesc.trim().length, e.id).toBeGreaterThan(10);
      expect(e.modes.length, e.id).toBeGreaterThan(0);
    }
    expect(glossaryForMode('duel').map((e) => e.id)).not.toContain('mood');
    expect(glossaryForMode('tour').map((e) => e.id)).toEqual(
      expect.arrayContaining(['mood', 'break', 'weak', 'accident']),
    );
    expect(glossaryForMode('tour').map((e) => e.id)).not.toContain('pierce');
    // 版本称呼与关键词显示名
    expect(KEYWORD_TEXT).toEqual({
      spotlight: '聚光',
      haste: '速演',
      pierce: '破防',
      charm: '迷人',
      flash: '快闪',
      clearflow: '清透',
    });
    expect(TERM_LABELS).toEqual({ marks: '喝彩标记', mood: '高扬' });
    expect(glossaryDesc(GLOSSARY_MAP.haste, 'duel')).toContain('不能直接攻击对方英雄');
    expect(glossaryDesc(GLOSSARY_MAP.haste, 'tour')).toContain('敌方角色区');
    // 垂危：己方气场严格小于上限的一半时成立（双版本通用）
    expect(isCriticalAura(3999, 8000)).toBe(true);
    expect(isCriticalAura(4000, 8000)).toBe(false);
    expect(isCriticalAura(4001, 8000)).toBe(false);
    expect(isCriticalAura(0, 8000)).toBe(true);
    expect(isCriticalAura(5999, 12000)).toBe(true);
    expect(isCriticalAura(6000, 12000)).toBe(false);
  });

  it('卡牌详情：每张卡（共演面 / 巡演面）按自身词条与文本自动匹配解释，且无重复 / 无空描述', () => {
    let checked = 0;
    for (const card of CARDS) {
      for (const view of [cardToView(card), tourCardView(card.id)]) {
        expect(view, card.id).toBeTruthy();
        if (!view) continue;
        checked += 1;
        const entries = glossaryForView(view);
        const ids = entries.map((e) => e.id);
        expect(new Set(ids).size, `${card.id} 词条重复`).toBe(ids.length);
        for (const e of entries) {
          expect(glossaryDesc(e, view.face === 'tour' ? 'tour' : 'duel').length, `${card.id}:${e.id}`).toBeGreaterThan(10);
        }
        for (const kw of view.keywords ?? []) {
          expect(ids, `${card.id} 缺少关键词 ${kw}`).toContain(kw);
        }
        if (view.text.includes('谢幕')) expect(ids, `${card.id} 谢幕`).toContain('death');
        if (view.text.includes('交接') || view.relay) expect(ids, `${card.id} 交接`).toContain('relay');
        if (view.duration !== undefined || view.text.includes('持续')) expect(ids, `${card.id} 持续`).toContain('duration');
        if (view.isKey) expect(ids, `${card.id} KEY`).toContain('key');
        if (view.text.includes('每回合 1 次')) expect(ids, `${card.id} 每回合1次`).toContain('oncePerTurn');
        if (view.text.includes(TERM_LABELS.marks)) expect(ids, `${card.id} 标记`).toContain('marks');
        if (view.text.includes('喝彩指示物')) expect(ids, `${card.id} 喝彩指示物`).toContain('cheerCounter');
        if (view.text.includes('垂危')) expect(ids, `${card.id} 垂危`).toContain('critical');
        if (view.text.includes('发动')) expect(ids, `${card.id} 发动`).toContain('activate');
        if (view.text.includes('发现')) expect(ids, `${card.id} 发现`).toContain('discover');
        if (view.text.includes('潮汐指示物')) expect(ids, `${card.id} 潮汐指示物`).toContain('tideCounter');
        if (view.dormant !== undefined || view.text.includes('休眠')) expect(ids, `${card.id} 休眠`).toContain('dormant');
        if (view.face === 'tour') {
          if (view.text.includes(TERM_LABELS.mood)) expect(ids, `${card.id} ${TERM_LABELS.mood}`).toContain('mood');
          if (view.text.includes('虚弱')) expect(ids, `${card.id} 虚弱`).toContain('weak');
          if (view.text.includes('破防')) expect(ids, `${card.id} 破防状态`).toContain('break');
        }
      }
    }
    expect(checked).toBe(CARDS.length * 2);
  });

  it('重点样例：关键词 / 谢幕 / 交接 / 持续 / KEY / 标记 / 巡演状态', () => {
    const anySpotlight = CARDS.find((c) => (c.keywords ?? []).includes('spotlight'));
    expect(anySpotlight).toBeTruthy();
    expect(glossaryForView(cardToView(anySpotlight!)).map((e) => e.id)).toContain('spotlight');
    const anyKey = CARDS.find((c) => c.key);
    expect(anyKey).toBeTruthy();
    expect(glossaryForView(cardToView(anyKey!)).map((e) => e.id)).toContain('key');
    const anyDeathText = CARDS.find((c) => c.text.includes('谢幕'));
    expect(anyDeathText).toBeTruthy();
    expect(glossaryForView(cardToView(anyDeathText!)).map((e) => e.id)).toContain('death');
    const anyRelay = CARDS.find((c) => !!c.relay || c.text.includes('交接'));
    expect(anyRelay).toBeTruthy();
    expect(glossaryForView(cardToView(anyRelay!)).map((e) => e.id)).toContain('relay');

    const tourViews = CARDS.map((c) => tourCardView(c.id)!).filter(Boolean);
    expect(tourViews.some((v) => glossaryForView(v).some((e) => e.id === 'mood'))).toBe(true);
    expect(tourViews.some((v) => glossaryForView(v).some((e) => e.id === 'break'))).toBe(true);
    expect(tourViews.some((v) => glossaryForView(v).some((e) => e.id === 'weak'))).toBe(true);
    expect(tourViews.some((v) => glossaryForView(v).some((e) => e.id === 'marks'))).toBe(true);
    expect(tourViews.some((v) => glossaryForView(v).some((e) => e.id === 'cheerCounter'))).toBe(true);
    expect(glossaryForView(tourCardView('nagisa_gentle_meeting')!).map((e) => e.id)).toContain('cheerCounter');
    expect(glossaryForView(cardToView(CARDS.find((c) => c.id === 'nagisa_turn_light')!)).map((e) => e.id)).toEqual(
      expect.arrayContaining(['marks', 'cheerCounter']),
    );
    expect(tourViews.some((v) => glossaryForView(v).some((e) => e.id === 'accident'))).toBe(false); // 事故牌是巡演专属牌，不在收集卡内

    // 月城澪批次新词条：垂危 / 发动 / 发现 / 潮汐指示物（共演面与巡演面一致）
    const mioCritical = CARDS.find((c) => c.id === 'mio_sunset_longing')!;
    expect(glossaryForView(cardToView(mioCritical)).map((e) => e.id)).toEqual(
      expect.arrayContaining(['critical']),
    );
    expect(glossaryForView(tourCardView('mio_sunset_longing')!).map((e) => e.id)).toEqual(
      expect.arrayContaining(['critical']),
    );
    expect(glossaryForView(cardToView(CARDS.find((c) => c.id === 'mio_lake_fairy')!)).map((e) => e.id)).toEqual(
      expect.arrayContaining(['activate', 'discover', 'relay', 'key']),
    );
    expect(glossaryForView(cardToView(CARDS.find((c) => c.id === 'mio_stage_tide')!)).map((e) => e.id)).toEqual(
      expect.arrayContaining(['tideCounter', 'key']),
    );
    expect(glossaryForView(tourCardView('mio_stage_tide')!).map((e) => e.id)).toEqual(
      expect.arrayContaining(['tideCounter']),
    );
  });
});
