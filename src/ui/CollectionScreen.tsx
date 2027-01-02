import { Icon } from './Icon';
import { useMemo, useState } from 'react';
import {
  CARDS,
  COLOR_META,
  cardToView,
  scopeLabel,
  TYPE_LABEL,
} from '../game/data';
import { PERF_META, tourCardView, tourVariant } from '../game/tour/cards';
import { ensembleCardView } from '../game/ensemble/cardView';
import { FACTION_LABEL, POOL as ENSEMBLE_POOL } from '../game/ensemble/data';
import type { EnsembleCardDef } from '../game/ensemble/types';
import type { CardDef, CardScope, CardType, Color } from '../game/types';
import { CardDetailModal } from './CardDetailModal';
import { CardFace } from './CardFace';
import { EnsembleCardFace } from './EnsembleCardFace';

type ColorFilter = 'all' | Color;
type ScopeFilter = 'all' | CardScope;
type TypeFilter = 'all' | CardType;
type FaceFilter = 'duel' | 'tour' | 'ensemble';

const COLOR_ORDER: Color[] = ['red', 'yellow', 'blue', 'purple', 'white'];
const TYPE_ORDER: Record<CardType, number> = { character: 0, instant: 1, program: 2, field: 3 };
const SCOPE_ORDER: Record<CardScope, number> = { character: 0, color: 1, neutral: 2 };
const RARITY_ORDER: Record<string, number> = { N: 0, R: 1, SR: 2, UR: 3 };

const TYPE_FILTERS: { value: TypeFilter; label: string }[] = [
  { value: 'all', label: '全部' },
  { value: 'character', label: '角色' },
  { value: 'instant', label: '即兴' },
  { value: 'program', label: '节目' },
  { value: 'field', label: '场地' },
];
const ENSEMBLE_TYPE_FILTERS: { value: TypeFilter; label: string }[] = [
  { value: 'all', label: '全部' },
  { value: 'character', label: '角色' },
  { value: 'instant', label: '即兴' },
];

const FACE_HINT: Record<FaceFilter, string> = {
  duel: '共演模式效果；点击卡牌详情可翻到巡演面对照',
  tour: '巡演模式专用效果 / 数值（点击卡牌可翻回共演面对照）',
  ensemble: '合演（自走棋）专属精简卡池 · 每张卡独立【合演】面，不套用共演效果',
};

export function CollectionScreen({
  onBack,
  onOpenRules,
  embedded = false,
}: {
  onBack: () => void;
  onOpenRules?: () => void;
  /** 嵌入放映馆作为分栏时隐藏独立页头 */
  embedded?: boolean;
}) {
  const [color, setColor] = useState<ColorFilter>('all');
  const [scope, setScope] = useState<ScopeFilter>('all');
  const [type, setType] = useState<TypeFilter>('all');
  const [query, setQuery] = useState('');
  const [face, setFace] = useState<FaceFilter>('duel');
  const [detailCard, setDetailCard] = useState<CardDef | null>(null);
  const [detailEnsemble, setDetailEnsemble] = useState<EnsembleCardDef | null>(null);
  const [filtersOpen, setFiltersOpen] = useState(
    () => typeof window === 'undefined' || !window.matchMedia('(max-width: 720px)').matches,
  );
  const isEnsemble = face === 'ensemble';
  const activeFilters = [color !== 'all', !isEnsemble && scope !== 'all', type !== 'all'].filter(Boolean).length;
  const totalCount = isEnsemble ? ENSEMBLE_POOL.length : CARDS.length;

  const counts = useMemo(() => {
    if (face === 'ensemble') {
      const byColor: Record<ColorFilter, number> = { all: ENSEMBLE_POOL.length, red: 0, yellow: 0, blue: 0, purple: 0, white: 0 };
      for (const c of ENSEMBLE_POOL) byColor[c.faction] += 1;
      const byScope: Record<ScopeFilter, number> = { all: ENSEMBLE_POOL.length, neutral: 0, color: 0, character: 0 };
      return { byColor, byScope };
    }
    const byColor: Record<ColorFilter, number> = { all: CARDS.length, red: 0, yellow: 0, blue: 0, purple: 0, white: 0 };
    for (const c of CARDS) byColor[c.color] += 1;
    const byScope: Record<ScopeFilter, number> = { all: CARDS.length, neutral: 0, color: 0, character: 0 };
    for (const c of CARDS) byScope[c.scope] += 1;
    return { byColor, byScope };
  }, [face]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return CARDS.filter((c) => {
      if (color !== 'all' && c.color !== color) return false;
      if (scope !== 'all' && c.scope !== scope) return false;
      if (type !== 'all' && c.type !== type) return false;
      if (q) {
        const tourBase = tourVariant(c.id, false);
        const tourUp = tourVariant(c.id, true);
        const hay = `${c.name} ${c.text} ${c.flavor} ${c.id} ${tourBase?.text ?? ''} ${tourUp?.text ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    }).sort((a, b) => {
      const c = COLOR_ORDER.indexOf(a.color) - COLOR_ORDER.indexOf(b.color);
      if (c !== 0) return c;
      const s = SCOPE_ORDER[a.scope] - SCOPE_ORDER[b.scope];
      if (s !== 0) return s;
      const t = TYPE_ORDER[a.type] - TYPE_ORDER[b.type];
      if (t !== 0) return t;
      const r = (RARITY_ORDER[b.rarity] ?? 0) - (RARITY_ORDER[a.rarity] ?? 0);
      if (r !== 0) return r;
      return a.name.localeCompare(b.name, 'zh-Hans-CN');
    });
  }, [color, scope, type, query]);

  const filteredEnsemble = useMemo<EnsembleCardDef[]>(() => {
    const q = query.trim().toLowerCase();
    return ENSEMBLE_POOL.filter((c) => {
      if (color !== 'all' && c.faction !== color) return false;
      if (type !== 'all' && c.type !== type) return false;
      if (q) {
        const hay = `${c.name} ${c.text} ${c.flavor} ${c.id} ${c.combo ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    }).sort((a, b) => {
      const c = COLOR_ORDER.indexOf(a.faction) - COLOR_ORDER.indexOf(b.faction);
      if (c !== 0) return c;
      const t = (a.type === 'character' ? 0 : 1) - (b.type === 'character' ? 0 : 1);
      if (t !== 0) return t;
      const r = (RARITY_ORDER[b.rarity] ?? 0) - (RARITY_ORDER[a.rarity] ?? 0);
      if (r !== 0) return r;
      return a.name.localeCompare(b.name, 'zh-Hans-CN');
    });
  }, [color, type, query]);

  const shownCount = isEnsemble ? filteredEnsemble.length : filtered.length;

  const switchFace = (next: FaceFilter) => {
    setFace(next);
    setDetailCard(null);
    if (next === 'ensemble' && (type === 'program' || type === 'field')) setType('all');
    setScope((s) => (next === 'ensemble' ? 'all' : s));
  };

  return (
    <div
      className={
        embedded
          ? `collection-screen collection-screen--embedded ${isEnsemble ? 'collection-screen--ensemble' : ''}`
          : `subscreen collection-screen ${isEnsemble ? 'collection-screen--ensemble' : ''}`
      }
    >
      {!embedded && (
      <header className="sub-top">
        <div className="sub-top__left">
          <button type="button" className="ghost-btn small icon-gap" onClick={onBack}>
            <Icon name="arrow-left" size={13} /> 返回主界面
          </button>
          <div className="builder-title">
            <strong>卡池图鉴</strong>
            <small>{isEnsemble ? `COLLECTION · ${ENSEMBLE_POOL.length} ENSEMBLE CARDS` : `COLLECTION · ${CARDS.length} CARDS`}</small>
          </div>
        </div>
        <div className="sub-top__right">
          <span className="collection-count">
            显示 <b>{shownCount}</b> / {totalCount}
          </span>
          <button type="button" className="ghost-btn small icon-gap" onClick={() => onOpenRules?.()}>
            <Icon name="book" size={13} /> 规则速览
          </button>
        </div>
      </header>
      )}

      <main className="collection-main">
        <div className={`collection-toolbar panel ${filtersOpen ? 'is-open' : ''}`}>
          <button
            type="button"
            className="collection-toolbar__toggle"
            aria-expanded={filtersOpen}
            onClick={() => setFiltersOpen((v) => !v)}
          >
            <Icon name={filtersOpen ? 'close' : 'search'} size={13} />
            {filtersOpen ? '收起筛选' : activeFilters > 0 ? `筛选（已选 ${activeFilters} 项）` : '展开筛选'}
            <small>颜色 / 归属 / 类型</small>
          </button>
          <div className="collection-face-toggle" role="group" aria-label="切换卡面（共演面 / 巡演面 / 合演面）">
            <button
              type="button"
              className={`filter-pill filter-pill--plain ${face === 'duel' ? 'is-active' : ''}`}
              aria-pressed={face === 'duel'}
              onClick={() => switchFace('duel')}
            >
              共演面
            </button>
            <button
              type="button"
              className={`filter-pill filter-pill--plain icon-gap ${face === 'tour' ? 'is-active' : ''}`}
              aria-pressed={face === 'tour'}
              onClick={() => switchFace('tour')}
            >
              <Icon name="sparkle" size={11} /> 巡演面
            </button>
            <button
              type="button"
              className={`filter-pill filter-pill--plain icon-gap ${face === 'ensemble' ? 'is-active' : ''}`}
              aria-pressed={face === 'ensemble'}
              onClick={() => switchFace('ensemble')}
            >
              <Icon name="grid" size={11} /> 合演面
            </button>
            <small>{FACE_HINT[face]}</small>
          </div>
          <div className="pool-search collection-search">
            <span aria-hidden="true"><Icon name="search" size={13} /></span>
            <input
              type="search"
              value={query}
              placeholder={isEnsemble ? '搜索合演卡名 / 效果 / 阵营 / 组合 / 编号' : '搜索卡名 / 效果 / 台词 / 卡牌编号'}
              aria-label="搜索卡牌"
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <div className="pool-filters" role="group" aria-label="按颜色筛选">
            <button
              type="button"
              className={`filter-pill filter-pill--plain ${color === 'all' ? 'is-active' : ''}`}
              aria-pressed={color === 'all'}
              onClick={() => setColor('all')}
            >
              {isEnsemble ? '全部阵营' : '全部颜色'} {counts.byColor.all}
            </button>
            {COLOR_ORDER.map((c) => (
              <button
                type="button"
                key={c}
                className={`filter-pill filter-pill--plain collection-color-pill collection-color-pill--${c} ${
                  color === c ? 'is-active' : ''
                }`}
                aria-pressed={color === c}
                onClick={() => setColor(c)}
              >
                <i aria-hidden="true" />
                {isEnsemble ? FACTION_LABEL[c] : COLOR_META[c].label} {counts.byColor[c]}
              </button>
            ))}
          </div>
          <div className="collection-toolbar__row">
            {!isEnsemble ? (
              <div className="pool-filters" role="group" aria-label="按卡池归属筛选">
                {(
                  [
                    { value: 'all' as ScopeFilter, label: `全部归属 ${counts.byScope.all}` },
                    { value: 'neutral' as ScopeFilter, label: `中立 ${counts.byScope.neutral}` },
                    { value: 'color' as ScopeFilter, label: `颜色通用 ${counts.byScope.color}` },
                    { value: 'character' as ScopeFilter, label: `角色专属 ${counts.byScope.character}` },
                  ] as { value: ScopeFilter; label: string }[]
                ).map((tab) => (
                  <button
                    type="button"
                    key={tab.value}
                    className={`filter-pill filter-pill--plain ${scope === tab.value ? 'is-active' : ''}`}
                    aria-pressed={scope === tab.value}
                    onClick={() => setScope(tab.value)}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            ) : (
              <div className="ens-legend">
                <span><Icon name="info" size={11} /> 合演面关键词：聚光=嘲讽 / 速演=先手 / 迷人=攻击回复 / 快闪=攻击后离场 / 破防=溢出伤害</span>
              </div>
            )}
            <div className="pool-filters" role="group" aria-label="按卡牌类型筛选">
              {(isEnsemble ? ENSEMBLE_TYPE_FILTERS : TYPE_FILTERS).map((tab) => (
                <button
                  type="button"
                  key={tab.value}
                  className={`filter-pill filter-pill--plain ${type === tab.value ? 'is-active' : ''}`}
                  aria-pressed={type === tab.value}
                  onClick={() => setType(tab.value)}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {isEnsemble ? (
          filteredEnsemble.length === 0 ? (
            <div className="pool-empty collection-empty">
              <b>没有符合条件的合演卡牌</b>
              <span>换个关键词，或切回「全部」看看。</span>
            </div>
          ) : (
            <div className="collection-grid collection-grid--ensemble">
              {filteredEnsemble.map((card) => (
                <div key={card.id} className="collection-item collection-item--ensemble">
                  <button
                    type="button"
                    className="pool-card collection-card pool-card--ensemble"
                    data-card-id={card.id}
                    onClick={() => setDetailEnsemble(card)}
                    aria-label={`查看 ${card.name} 的详细信息`}
                    title={`${card.name}｜点击查看详细信息`}
                  >
                    <EnsembleCardFace card={card} />
                  </button>
                  <div className="collection-item__meta">
                    <small>
                      {FACTION_LABEL[card.faction]} · {card.rarity}
                      {card.key ? ' · KEY' : ''} · {card.type === 'character' ? '角色' : '即兴'}
                      {card.combo ? ` · ${card.combo}` : ''}
                    </small>
                  </div>
                </div>
              ))}
            </div>
          )
        ) : filtered.length === 0 ? (
          <div className="pool-empty collection-empty">
            <b>没有符合条件的卡牌</b>
            <span>换个关键词，或切回「全部」看看。</span>
          </div>
        ) : (
          <div className="collection-grid">
            {filtered.map((card) => {
              const view = face === 'tour' ? tourCardView(card.id, false) : cardToView(card);
              if (!view) return null;
              return (
                <div key={card.id} className="collection-item">
                  <button
                    type="button"
                    data-card-id={card.id}
                    className={`pool-card collection-card pool-card--${card.color}`}
                    onClick={() => setDetailCard(card)}
                    aria-label={`查看 ${card.name} 的详细信息`}
                    title={`${card.name}｜点击查看详细信息`}
                  >
                    <span className="pool-card__face">
                      <CardFace view={view} />
                    </span>
                  </button>
                  <div className="collection-item__meta">
                    <span className={`collection-scope collection-scope--${card.scope}`}>{scopeLabel(card)}</span>
                    <small>
                      {COLOR_META[card.color].label} · {face === 'tour' ? `${PERF_META[view.perf ?? 'vi'].label} · ` : ''}
                      {TYPE_LABEL[card.type]} · {card.rarity}
                      {card.type === 'character' ? ` · ${view.atk ?? 0}/${view.def ?? 0}` : ''}
                    </small>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>

      {!isEnsemble && (
        <CardDetailModal
          view={detailCard ? (face === 'tour' ? tourCardView(detailCard.id, false) : cardToView(detailCard)) : null}
          flipView={detailCard ? (face === 'tour' ? cardToView(detailCard) : tourCardView(detailCard.id, false)) : null}
          flipLabel={face === 'tour' ? '翻回共演面' : '翻到巡演面'}
          flipBackLabel={face === 'tour' ? '翻到巡演面' : '翻回共演面'}
          onClose={() => setDetailCard(null)}
          note={
            face === 'tour'
              ? '巡演面为巡演模式专用效果 / 数值（只读）；可点底部按钮翻回共演面对照。'
              : '点击右上角 ✕ 或空白处关闭；想把它加入卡组，请前往「卡组构筑」。'
          }
        />
      )}

      {isEnsemble && (
        <CardDetailModal
          view={detailEnsemble ? ensembleCardView(detailEnsemble) : null}
          onClose={() => setDetailEnsemble(null)}
          note="合演面为合演（自走棋）专属效果 / 数值；与共演 / 巡演效果相互独立。"
        />
      )}
    </div>
  );
}
