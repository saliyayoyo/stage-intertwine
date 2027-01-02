/**
 * 巡演图鉴：敌人 / 演出道具 / 特调 / 企划案 / 外景事件 / 事故与基础牌 / 路线节点。
 * 全部条目由数据源动态生成，新增内容只需在对应数据表加一条，无需手工维护图鉴清单。
 */
import { useMemo, useState } from 'react';
import { TourIcon } from './TourIcon';
import { Icon } from './Icon';
import type { IconName } from './icons';
import { PERF_META, TOUR_SPECIALS, tourCardView } from '../game/tour/cards';
import { AFFINITY_META, ACT_META, DRINKS, ENEMIES, EVENTS, ITEMS, PLANS } from '../game/tour/data';
import { LANE_META, NODE_META } from '../game/tour/map';
import { computeUnlocks } from '../game/tour/archive';
import type { ArchiveTierId, TourArchiveState, TourEnemyDef } from '../game/tour/types';
import { CardFace } from './CardFace';
import { tierName } from './tourUi';

export type CodexCategory = 'enemy' | 'item' | 'drink' | 'plan' | 'event' | 'special' | 'node';

export interface CodexEntry {
  id: string;
  category: CodexCategory;
  name: string;
  icon: string;
  subtitle: string;
  text: string;
  tags: string[];
  tier?: ArchiveTierId;
  act?: number;
  unlocked?: boolean;
  detailLines: string[];
}

export const CODEX_CATEGORIES: { id: CodexCategory; label: string; icon: IconName; desc: string }[] = [
  { id: 'enemy', label: '敌人', icon: 'skull', desc: '三幕普通 / 加演 / 专场 Boss 与完整意图表' },
  { id: 'item', label: '演出道具', icon: 'chest', desc: '战斗内外生效的巡演道具' },
  { id: 'drink', label: '特调', icon: 'potion', desc: '事务所售卖的一次性特调' },
  { id: 'plan', label: '企划案', icon: 'star', desc: '开场三选一的路线企划' },
  { id: 'event', label: '外景事件', icon: 'dice', desc: '日程表外景的分支选项' },
  { id: 'special', label: '事故 / 基础牌', icon: 'cards', desc: '巡演专属基础牌与尖塔式事故牌' },
  { id: 'node', label: '路线节点', icon: 'map', desc: '稳妥 / 冒险双轨与节点说明' },
];

const KIND_LABEL: Record<TourEnemyDef['kind'], string> = {
  normal: '普通演出',
  elite: '加演精英',
  boss: '专场 Boss',
};

/** 从数据表构建全部图鉴条目（可独立单测，保证数据扩展自动同步） */
export function buildCodexEntries(archive: TourArchiveState): CodexEntry[] {
  const u = computeUnlocks(archive);
  const entries: CodexEntry[] = [];

  // 敌人
  for (const def of Object.values(ENEMIES)) {
    const detailLines: string[] = [];
    if (def.passiveText) detailLines.push(`特性：${def.passiveText}`);
    detailLines.push(`声势 ${def.momentum} · ${KIND_LABEL[def.kind]} · 第 ${def.act} 幕`);
    detailLines.push('常规意图：');
    for (const intent of def.intents) {
      detailLines.push(`  · ${intent.text}`);
    }
    if (def.encoreIntents?.length) {
      detailLines.push('安可阶段意图：');
      for (const intent of def.encoreIntents) detailLines.push(`  · ${intent.text}`);
    }
    entries.push({
      id: def.id,
      category: 'enemy',
      name: def.name,
      icon: def.icon,
      subtitle: def.title,
      text: def.intro,
      tags: [`第 ${def.act} 幕`, KIND_LABEL[def.kind], `声势 ${def.momentum}`, `${def.intents.length} 种意图`],
      act: def.act,
      detailLines,
    });
  }

  // 演出道具
  for (const item of ITEMS) {
    const affinity = AFFINITY_META[item.affinity].label;
    entries.push({
      id: item.id,
      category: 'item',
      name: item.name,
      icon: item.icon,
      subtitle: `${affinity} · ${tierName(item.tier)}解锁 · ${item.price} 星屑`,
      text: item.text,
      tags: [affinity, tierName(item.tier), `${item.price} 星屑`, ...(item.centerHeroId ? ['初始道具'] : [])],
      tier: item.tier,
      unlocked: u.items.includes(item.id),
      detailLines: [
        `构筑分类：${affinity}（${AFFINITY_META[item.affinity].desc}）`,
        item.flavor ? `台词：${item.flavor}` : '可在物资箱 / 事务所获得',
      ],
    });
  }

  // 特调
  for (const drink of DRINKS) {
    const affinity = AFFINITY_META[drink.affinity].label;
    entries.push({
      id: drink.id,
      category: 'drink',
      name: drink.name,
      icon: drink.icon,
      subtitle: `${affinity} · ${drink.price} 星屑 · ${drink.timing === 'any' ? '任意时机' : '自己回合'}`,
      text: drink.text,
      tags: [affinity, `${drink.price} 星屑`, drink.timing === 'any' ? '任意时机' : '自己回合'],
      unlocked: true,
      detailLines: [`构筑分类：${affinity}（${AFFINITY_META[drink.affinity].desc}）`, '在事务所购买并饮用后生效'],
    });
  }

  // 企划案
  for (const plan of PLANS) {
    const affinity = AFFINITY_META[plan.affinity].label;
    entries.push({
      id: plan.id,
      category: 'plan',
      name: plan.name,
      icon: plan.icon,
      subtitle: plan.gain,
      text: plan.text,
      tags: [affinity, tierName(plan.tier), `代价：${plan.cost}`],
      tier: plan.tier,
      unlocked: u.plans.includes(plan.id),
      detailLines: [`构筑分类：${affinity}（${AFFINITY_META[plan.affinity].desc}）`, `收益：${plan.gain}`, `代价：${plan.cost}`],
    });
  }

  // 外景事件
  for (const ev of EVENTS) {
    entries.push({
      id: ev.id,
      category: 'event',
      name: ev.title,
      icon: ev.icon,
      subtitle: `${tierName(ev.tier)}解锁 · ${ev.options.length} 个选项`,
      text: ev.text,
      tags: [tierName(ev.tier), `${ev.options.length} 选 1`],
      tier: ev.tier,
      unlocked: u.events.includes(ev.id),
      detailLines: ev.options.map((o, i) => `选项 ${i + 1}「${o.outcome.label}」：${o.outcome.text}`),
    });
  }

  // 事故牌 / 基础牌
  for (const [id, sp] of Object.entries(TOUR_SPECIALS)) {
    const tags: string[] = [sp.type === 'accident' ? '事故牌' : sp.type === 'character' ? '基础角色' : '基础即兴'];
    if (sp.perf) tags.push(PERF_META[sp.perf].label);
    if (sp.accidentRule?.playable) tags.push('可打出（有代价）');
    else if (sp.accidentEndTurn?.k === 'burn') tags.push('回合末自毁');
    entries.push({
      id,
      category: 'special',
      name: sp.name,
      icon: sp.icon,
      subtitle: sp.text,
      text: sp.upgradedText ? `精进：${sp.upgradedText}` : sp.text,
      tags,
      unlocked: true,
      detailLines: [
        `卡面：${sp.text}`,
        ...(sp.upgradedText ? [`精进面：${sp.upgradedText}`] : []),
        ...(sp.accidentEndTurn
          ? [
              `回合结束结算：${
                sp.accidentEndTurn.k === 'burn'
                  ? '自行烧掉（从本场战斗除外）'
                  : sp.accidentEndTurn.k === 'loseAura'
                    ? `失去 ${sp.accidentEndTurn.n ?? 0} 点气场`
                    : sp.accidentEndTurn.k === 'enemyPoise'
                      ? `敌方声势 +${sp.accidentEndTurn.poise ?? 0}`
                      : `敌方回复 ${sp.accidentEndTurn.n ?? 0} 点声势`
              }`,
            ]
          : []),
        ...(sp.accidentRule?.handAtkAura ? [`手牌光环：我方所有角色舞台能力与舞台经验 -${sp.accidentRule.handAtkAura}`] : []),
        ...(sp.accidentRule?.onPlay ? [`打出代价：我方所有角色舞台能力与舞台经验 -${sp.accidentRule.onPlay.n}（本场战斗）`] : []),
      ],
    });
  }

  // 路线节点
  for (const [type, meta] of Object.entries(NODE_META)) {
    entries.push({
      id: `node_${type}`,
      category: 'node',
      name: meta.label,
      icon: meta.icon,
      subtitle: meta.desc,
      text: meta.desc,
      tags: type === 'boss' ? ['第 7 日'] : type === 'rest' ? ['第 6 日', '稳妥线'] : ['第 2–6 日'],
      unlocked: true,
      detailLines: [`节点说明：${meta.desc}`],
    });
  }
  for (const [lane, meta] of Object.entries(LANE_META)) {
    entries.push({
      id: `lane_${lane}`,
      category: 'node',
      name: `${meta.short} · ${meta.label}`,
      icon: lane === 'steady' ? '☕' : '★',
      subtitle: meta.desc,
      text: meta.desc,
      tags: ['路线倾向'],
      unlocked: true,
      detailLines: [`${meta.short} · ${meta.label}：${meta.desc}`],
    });
  }

  return entries;
}

export function TourCodexScreen({
  archive,
  onBack,
}: {
  archive: TourArchiveState;
  onBack: () => void;
}) {
  const entries = useMemo(() => buildCodexEntries(archive), [archive]);
  const [category, setCategory] = useState<CodexCategory>('enemy');
  const [actFilter, setActFilter] = useState<0 | 1 | 2 | 3>(0);
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<string | null>(null);

  const counts = useMemo(() => {
    const map = {} as Record<CodexCategory, number>;
    for (const c of CODEX_CATEGORIES) map[c.id] = entries.filter((e) => e.category === c.id).length;
    return map;
  }, [entries]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return entries.filter((e) => {
      if (e.category !== category) return false;
      if (category === 'enemy' && actFilter !== 0 && e.act !== actFilter) return false;
      if (!q) return true;
      return `${e.name} ${e.subtitle} ${e.text} ${e.id} ${e.tags.join(' ')}`.toLowerCase().includes(q);
    });
  }, [entries, category, actFilter, query]);

  const currentMeta = CODEX_CATEGORIES.find((c) => c.id === category)!;

  return (
    <div className="subscreen tour-codex-screen">
      <header className="sub-top">
        <div className="sub-top__left">
          <button type="button" className="ghost-btn small icon-gap" onClick={onBack}>
            <Icon name="arrow-left" size={13} /> 返回巡演准备
          </button>
          <div className="builder-title">
            <strong>巡演图鉴</strong>
            <small>TOUR CODEX · 内容总览与扩展索引</small>
          </div>
        </div>
        <div className="sub-top__right">
          <span className="collection-count">共 <b>{entries.length}</b> 条 · 当前 <b>{currentMeta.label} {counts[category]}</b></span>
        </div>
      </header>

      <main className="tour-codex-main">
        <div className="tour-codex-tabs" role="tablist" aria-label="图鉴分类">
          {CODEX_CATEGORIES.map((c) => (
            <button
              key={c.id}
              type="button"
              role="tab"
              aria-selected={category === c.id}
              className={`tour-codex-tab ${category === c.id ? 'is-active' : ''}`}
              onClick={() => { setCategory(c.id); setSelected(null); }}
            >
              <Icon name={c.icon} size={14} />
              <span>{c.label}</span>
              <b>{counts[c.id]}</b>
            </button>
          ))}
        </div>

        <div className="tour-codex-toolbar">
          <p className="tour-codex-desc">{currentMeta.desc}</p>
          <div className="tour-codex-filters">
            {category === 'enemy' && (
              <div className="tour-codex-acts">
                <button type="button" className={actFilter === 0 ? 'is-active' : ''} onClick={() => setActFilter(0)}>全部幕</button>
                {ACT_META.map((a) => (
                  <button key={a.act} type="button" className={actFilter === a.act ? 'is-active' : ''} onClick={() => setActFilter(a.act as 1 | 2 | 3)}>
                    第 {a.act} 幕
                  </button>
                ))}
              </div>
            )}
            <label className="tour-codex-search">
              <Icon name="search" size={13} />
              <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="搜索名称 / 效果 / id…" aria-label="搜索图鉴" />
            </label>
          </div>
        </div>

        {category === 'special' && (
          <div className="tour-codex-perf-note">
            {(['vo', 'da', 'vi'] as const).map((k) => (
              <span key={k} title={PERF_META[k].desc}>
                <b>{PERF_META[k].icon} {PERF_META[k].label}</b>：{PERF_META[k].desc}
              </span>
            ))}
          </div>
        )}

        <div className="tour-codex-grid">
          {filtered.map((e) => {
            const view = category === 'special' ? tourCardView(e.id) : null;
            const isOpen = selected === e.id;
            return (
              <article key={`${e.category}:${e.id}`} className={`tour-codex-card ${isOpen ? 'is-open' : ''} ${e.unlocked === false ? 'is-locked' : ''}`}>
                <button type="button" className="tour-codex-card__head" onClick={() => setSelected(isOpen ? null : e.id)}>
                  {view ? (
                    <div className="tour-codex-card__mini">
                      <CardFace view={view} className="tour-codex-card__face" />
                    </div>
                  ) : (
                    <TourIcon id={e.id} glyph={e.icon} className="tour-codex-card__icon" />
                  )}
                  <div className="tour-codex-card__title">
                    <strong>{e.name}</strong>
                    <small>{e.subtitle}</small>
                    <div className="tour-codex-card__tags">
                      {e.unlocked === false && <em className="is-locked">未解锁</em>}
                      {e.tags.map((t) => <em key={t}>{t}</em>)}
                    </div>
                  </div>
                </button>
                <p className="tour-codex-card__text">{e.text}</p>
                {isOpen && (
                  <div className="tour-codex-card__detail">
                    {e.detailLines.map((line, i) => <p key={i}>{line}</p>)}
                    <small className="tour-codex-card__id">ID · {e.id}</small>
                  </div>
                )}
              </article>
            );
          })}
        </div>
        {filtered.length === 0 && <p className="tour-codex-empty">没有匹配的条目，换个关键词试试～</p>}

        <footer className="tour-codex-foot">
          <strong>内容扩展指南</strong>
          <span>本页全部条目由数据表动态生成，新增内容无需手工维护图鉴：</span>
          <code>game/tour/data.ts</code>（敌人 / 道具 / 特调 / 企划案 / 外景事件） ·
          <code>game/tour/cards.ts</code>（基础牌 / 事故牌） ·
          <code>game/tour/map.ts</code>（路线节点与双轨） ·
          <code>game/tour/archive.ts</code>（档案解锁档位）
        </footer>
      </main>
    </div>
  );
}
