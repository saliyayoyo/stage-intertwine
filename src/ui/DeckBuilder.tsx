import { Icon } from './Icon';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  COLOR_META,
  DECK_SIZE,
  HEROES,
  HERO_MAP,
  TYPE_LABEL,
  cardToView,
  cardsForHero,
  maxCopies,
  scopeLabel,
  validateDeck,
} from '../game/data';
import {
  completeDeck,
  createNewDeck,
  deckAce,
  deckTypeBreakdown,
  groupDeck,
  type LobbySelection,
  type SavedDeck,
} from '../game/decks';
import type { CardDef, CardScope, CardType, Color } from '../game/types';
import { loadUnlockedStoryCardIds } from '../game/storyUnlock';
import { CardDetailModal } from './CardDetailModal';
import { CardFace } from './CardFace';
import { HeroAvatar } from './HeroPortrait';

type ScopeFilter = 'all' | CardScope;
type TypeFilter = 'all' | CardType;
type BuilderStage = 'pick' | 'build';

const COLOR_ORDER: Color[] = ['red', 'yellow', 'blue', 'purple', 'white'];

const TYPE_FILTERS: { value: TypeFilter; label: string }[] = [
  { value: 'all', label: '全部' },
  { value: 'character', label: '角色' },
  { value: 'instant', label: '即兴' },
  { value: 'program', label: '节目' },
  { value: 'field', label: '场地' },
];

const TYPE_ORDER: Record<CardType, number> = { character: 0, instant: 1, program: 2, field: 3 };
const RARITY_ORDER: Record<string, number> = { N: 0, R: 1, SR: 2, UR: 3 };

export function DeckBuilder({
  decks,
  initialHeroId,
  initialDeckId,
  activeSeat,
  selection,
  onSetActiveDeck,
  onChangeDecks,
  onBack,
  onOpenRules,
}: {
  decks: SavedDeck[];
  initialHeroId: string;
  initialDeckId: string;
  /** 从大厅某个席位进入时为该席位（0 玩家 1 / 1 玩家 2）；从主页进入为 null */
  activeSeat: 0 | 1 | null;
  selection: LobbySelection;
  onSetActiveDeck: (seat: 0 | 1, heroId: string, deckId: string) => void;
  onChangeDecks: (next: SavedDeck[] | ((prev: SavedDeck[]) => SavedDeck[])) => void;
  onBack: () => void;
  onOpenRules: () => void;
}) {
  const startHero = HERO_MAP[initialHeroId] ? initialHeroId : HEROES[0].id;
  /** 二级流程：先选角色，再进入单角色构筑；从大厅指定英雄进入时直接进入该角色的构筑页 */
  const [stage, setStage] = useState<BuilderStage>(() =>
    HERO_MAP[initialHeroId] ? 'build' : 'pick',
  );
  const [heroId, setHeroId] = useState(startHero);
  const [deckId, setDeckId] = useState(() => {
    const candidate = decks.find((d) => d.id === initialDeckId && d.heroId === startHero);
    return candidate?.id ?? decks.find((d) => d.heroId === startHero)?.id ?? '';
  });
  const [scope, setScope] = useState<ScopeFilter>('all');
  const [type, setType] = useState<TypeFilter>('all');
  const [query, setQuery] = useState('');
  const [preview, setPreview] = useState<CardDef | null>(null);
  const [detailCard, setDetailCard] = useState<CardDef | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [mobilePane, setMobilePane] = useState<'pool' | 'deck'>('pool');
  const noticeTimer = useRef<number | null>(null);
  const nameInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    return () => {
      if (noticeTimer.current) window.clearTimeout(noticeTimer.current);
    };
  }, []);

  const hero = HERO_MAP[heroId] ?? HEROES[0];
  const pool = useMemo(() => cardsForHero(hero.id), [hero.id]);
  const heroDecks = useMemo(() => decks.filter((d) => d.heroId === hero.id), [decks, hero.id]);
  const deck = decks.find((d) => d.id === deckId && d.heroId === hero.id) ?? heroDecks[0] ?? null;

  const flash = (msg: string) => {
    setNotice(msg);
    if (noticeTimer.current) window.clearTimeout(noticeTimer.current);
    noticeTimer.current = window.setTimeout(() => setNotice(null), 2200);
  };

  const replaceDeck = (updater: (d: SavedDeck) => SavedDeck) => {
    if (!deck) return;
    const targetId = deck.id;
    onChangeDecks((prev) =>
      prev.map((d) => (d.id === targetId ? { ...updater(d), updatedAt: Date.now() } : d)),
    );
  };

  const enterBuild = (nextHeroId: string) => {
    if (nextHeroId !== hero.id) {
      setHeroId(nextHeroId);
      const mine = decks.filter((d) => d.heroId === nextHeroId);
      setDeckId(mine[0]?.id ?? '');
      setScope('all');
      setType('all');
      setQuery('');
      setPreview(null);
      setConfirmDelete(false);
      setMobilePane('pool');
    }
    setStage('build');
  };

  const handleNewDeck = () => {
    const created = createNewDeck(decks, hero.id);
    onChangeDecks((prev) => [...prev, created]);
    setDeckId(created.id);
    setPreview(null);
    setConfirmDelete(false);
    flash('已新建卡组：名称可直接修改，或点「一键补全 40 张」快速成型');
    window.setTimeout(() => {
      nameInputRef.current?.focus();
      nameInputRef.current?.select();
    }, 40);
  };

  const handleDeleteDeck = () => {
    if (!deck) return;
    if (heroDecks.length <= 1) {
      flash('每位英雄至少保留一套卡组');
      return;
    }
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    const remaining = decks.filter((d) => d.id !== deck.id);
    onChangeDecks((prev) => prev.filter((d) => d.id !== deck.id));
    const nextDeck = remaining.find((d) => d.heroId === hero.id);
    setDeckId(nextDeck?.id ?? '');
    setConfirmDelete(false);
    setPreview(null);
    flash('卡组已删除');
  };

  const handleRename = (name: string) => {
    replaceDeck((d) => ({ ...d, name }));
  };

  const deckCount = (cardId: string) => (deck ? deck.cards.filter((id) => id === cardId).length : 0);

  const addCard = (card: CardDef) => {
    if (!deck) return;
    if (card.unlockEpisodeId && !unlockedStoryIds.includes(card.id)) {
      flash(`「${card.name}」尚未解锁：前往放映馆完整看完《月城澪篇 01》后解锁构筑`);
      return;
    }
    const current = deckCount(card.id);
    const max = maxCopies(card);
    if (current >= max) {
      flash(
        card.key
          ? `「${card.name}」是 KEY 主役，卡组中最多带 1 张`
          : `「${card.name}」同名最多带 ${max} 张`,
      );
      return;
    }
    if (deck.cards.length >= DECK_SIZE) {
      flash(`卡组已满 ${DECK_SIZE} 张：先移除 1 张再加入新卡`);
      return;
    }
    replaceDeck((d) => ({ ...d, cards: [...d.cards, card.id] }));
    setPreview(card);
  };

  const removeCard = (card: CardDef) => {
    if (!deck) return;
    replaceDeck((d) => {
      const idx = d.cards.lastIndexOf(card.id);
      if (idx < 0) return d;
      const next = [...d.cards];
      next.splice(idx, 1);
      return { ...d, cards: next };
    });
  };

  const handleClear = () => {
    if (!deck || deck.cards.length === 0) return;
    replaceDeck((d) => ({ ...d, cards: [] }));
    flash('已清空卡组');
  };

  const handleComplete = () => {
    if (!deck) return;
    replaceDeck((d) => ({ ...d, cards: completeDeck(d.cards, hero.id) }));
    flash('已按「专属 → 颜色通用 → 中立」补全到 40 张');
  };

  const counts = useMemo(() => {
    const by: Record<ScopeFilter, number> = {
      all: pool.length,
      neutral: 0,
      color: 0,
      character: 0,
    };
    for (const c of pool) by[c.scope] += 1;
    return by;
  }, [pool]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = pool.filter((c) => {
      if (scope !== 'all' && c.scope !== scope) return false;
      if (type !== 'all' && c.type !== type) return false;
      if (q && !`${c.name} ${c.text} ${c.flavor}`.toLowerCase().includes(q)) return false;
      return true;
    });
    return [...list].sort((a, b) => {
      const t = TYPE_ORDER[a.type] - TYPE_ORDER[b.type];
      if (t !== 0) return t;
      const r = (RARITY_ORDER[b.rarity] ?? 0) - (RARITY_ORDER[a.rarity] ?? 0);
      if (r !== 0) return r;
      return a.name.localeCompare(b.name, 'zh-Hans-CN');
    });
  }, [pool, scope, type, query]);

  const [unlockedStoryIds, setUnlockedStoryIds] = useState<string[]>(() => loadUnlockedStoryCardIds());
  useEffect(() => {
    const refresh = () => setUnlockedStoryIds(loadUnlockedStoryCardIds());
    window.addEventListener('focus', refresh);
    return () => window.removeEventListener('focus', refresh);
  }, []);
  const validation = deck
    ? validateDeck(hero.id, deck.cards, { unlockedStoryCardIds: unlockedStoryIds })
    : { ok: false, errors: ['没有卡组'] };
  const breakdown = deck ? deckTypeBreakdown(deck.cards) : [];
  const grouped = useMemo(() => (deck ? groupDeck(deck.cards) : []), [deck]);
  const previewCard = preview ?? (deck ? deckAce(deck.cards) : null);
  const previewView = useMemo(() => {
    if (previewCard) return cardToView(previewCard);
    return null;
  }, [previewCard]);

  if (stage === 'pick') {
    return (
      <div className="builder builder--pick">
        <header className="builder-top">
          <div className="builder-top__left">
            <button type="button" className="ghost-btn small icon-gap" onClick={onBack}>
              <Icon name="arrow-left" size={13} /> 返回
            </button>
            <div className="builder-title">
              <strong>卡组构筑</strong>
              <small>DECK STUDIO · 选择角色</small>
            </div>
          </div>
          <div className="builder-top__right">
            <button type="button" className="ghost-btn small icon-gap" onClick={onOpenRules}>
              <Icon name="book" size={13} /> 规则速览
            </button>
          </div>
        </header>

        <main className="builder-picker">
          <div className="builder-picker__inner">
            <div className="builder-picker__head">
              <span className="eyebrow">CHOOSE YOUR IDOL</span>
              <h1>选择要构筑的角色</h1>
              <p>
                角色按颜色排布；选择一位角色后进入她的专属构筑页，卡池只显示该角色可使用的
                <b> 中立 + 本颜色通用 + 专属 </b>卡牌。
              </p>
            </div>
            {COLOR_ORDER.map((color) => {
              const list = HEROES.filter((h) => h.color === color);
              if (list.length === 0) return null;
              return (
                <section
                  key={color}
                  className={`builder-picker__group builder-picker__group--${color}`}
                  aria-label={`${COLOR_META[color].label} 角色`}
                >
                  <header className="builder-picker__group-head">
                    <span className={`builder-color-chip builder-color-chip--${color}`}>
                      {COLOR_META[color].label}
                    </span>
                    <small>{list.length} 位角色</small>
                  </header>
                  <div className="builder-picker__grid">
                    {list.map((h) => {
                      const heroDecks = decks.filter((d) => d.heroId === h.id);
                      const validCount = heroDecks.filter(
                        (d) => validateDeck(h.id, d.cards, { unlockedStoryCardIds: unlockedStoryIds }).ok,
                      ).length;
                      return (
                        <button
                          type="button"
                          key={h.id}
                          className={`builder-hero-card builder-hero-card--${h.color}`}
                          aria-label={`进入 ${h.name} 的卡组构筑`}
                          onClick={() => enterBuild(h.id)}
                        >
                          <span className="builder-hero-card__top">
                            <span className="builder-hero-card__avatar">
                              <HeroAvatar heroId={h.id} fallback={h.icon} />
                            </span>
                            <span className="builder-hero-card__name">
                              <strong>{h.name}</strong>
                              <small>{h.title} · {h.colorLabel}</small>
                            </span>
                          </span>
                          <span className="builder-hero-card__skill">
                            <b>英雄技能 · {h.skillName}</b>
                            <small>{h.skillText}</small>
                          </span>
                          <span className="builder-hero-card__quote">{h.quote}</span>
                          <span className="builder-hero-card__meta">
                            <span>已保存 {heroDecks.length} 套卡组</span>
                            <span>{validCount} 套可出战</span>
                            <span className="builder-hero-card__cta">
                              进入构筑 <Icon name="arrow-right" size={12} />
                            </span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </section>
              );
            })}
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="builder">
      <header className="builder-top">
        <div className="builder-top__left">
          <button
            type="button"
            className="ghost-btn small icon-gap"
            onClick={() => setStage('pick')}
          >
            <Icon name="arrow-left" size={13} /> 选择角色
          </button>
          <div className="builder-title">
            <strong>卡组构筑 · {hero.name}</strong>
            <small>{hero.colorLabel} · DECK STUDIO</small>
          </div>
        </div>
        <div className="builder-top__right">
          <button type="button" className="primary-btn" onClick={onBack}>
            完成构筑
          </button>
        </div>
      </header>

      <div className="builder-sub">
        <div className={`builder-formula builder-formula--${hero.color}`}>
          <span className="builder-formula__label">可构筑卡池</span>
          <span className="builder-formula__eq">
            <em>中立 {counts.neutral}</em> + <em>{COLOR_META[hero.color].label}通用 {counts.color}</em> +{' '}
            <em>{hero.name}专属 {counts.character}</em> = <b>{pool.length}</b> 张
          </span>
          <small>同色其他偶像只共享「颜色通用」池，专属卡只有本人能用；带组合标记的中立卡仅对应组合成员可携带</small>
        </div>
        <button type="button" className="ghost-btn small icon-gap" onClick={onOpenRules}>
          <Icon name="book" size={13} /> 规则速览
        </button>
      </div>

      <div className="mobile-tabs builder-tabs" role="tablist" aria-label="构筑分栏">
        <button
          type="button"
          role="tab"
          aria-selected={mobilePane === 'pool'}
          className={`mobile-tab ${mobilePane === 'pool' ? 'is-active' : ''}`}
          onClick={() => setMobilePane('pool')}
        >
          <span className="mobile-tab__icon"><Icon name="search" size={16} /></span>
          <span className="mobile-tab__text">
            <b>卡池</b>
            <small>{filtered.length} 张可选</small>
          </span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mobilePane === 'deck'}
          className={`mobile-tab ${mobilePane === 'deck' ? 'is-active' : ''}`}
          onClick={() => setMobilePane('deck')}
        >
          <span className="mobile-tab__icon"><Icon name="cards" size={16} /></span>
          <span className="mobile-tab__text">
            <b>当前卡组</b>
            <small className={validation.ok ? 'is-ok' : ''}>
              {deck?.cards.length ?? 0} / {DECK_SIZE}
              {validation.ok ? ' · 可出战' : ''}
            </small>
          </span>
        </button>
      </div>

      <main className="builder-grid" data-mobile-pane={mobilePane}>
        <section className="builder-pool panel" aria-label="可构筑卡池">
          <div className="pool-toolbar">
            <div className="pool-search">
              <span aria-hidden="true"><Icon name="search" size={13} /></span>
              <input
                type="search"
                value={query}
                placeholder="搜索卡名 / 效果文本"
                aria-label="搜索卡牌"
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>
            <div className="pool-filters" role="group" aria-label="按卡池归属筛选">
              {(
                [
                  { value: 'all' as ScopeFilter, label: `全部 ${counts.all}` },
                  { value: 'neutral' as ScopeFilter, label: `中立 ${counts.neutral}` },
                  {
                    value: 'color' as ScopeFilter,
                    label: `${COLOR_META[hero.color].label}通用 ${counts.color}`,
                  },
                  {
                    value: 'character' as ScopeFilter,
                    label: `${hero.name}专属 ${counts.character}`,
                  },
                ] as { value: ScopeFilter; label: string }[]
              ).map((tab) => (
                <button
                  type="button"
                  key={tab.value}
                  className={`filter-pill filter-pill--${hero.color} ${scope === tab.value ? 'is-active' : ''}`}
                  aria-pressed={scope === tab.value}
                  onClick={() => setScope(tab.value)}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            <div className="pool-filters pool-filters--type" role="group" aria-label="按卡牌类型筛选">
              {TYPE_FILTERS.map((tab) => (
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

          {notice && (
            <div className="builder-notice" role="status">
              {notice}
            </div>
          )}

          {filtered.length === 0 ? (
            <div className="pool-empty">
              <b>没有符合条件的卡牌</b>
              <span>换个关键词，或切回「全部」看看。</span>
            </div>
          ) : (
            <div className="pool-grid" onMouseLeave={() => setPreview(null)}>
              {filtered.map((card) => {
                const inDeck = deckCount(card.id);
                const max = maxCopies(card);
                const full = inDeck >= max;
                const storyLocked = !!card.unlockEpisodeId && !unlockedStoryIds.includes(card.id);
                return (
                  <div
                    key={card.id}
                    role="button"
                    tabIndex={0}
                    data-card-id={card.id}
                    data-story-locked={storyLocked ? 'true' : undefined}
                    className={`pool-card pool-card--${card.color} ${inDeck > 0 ? 'is-owned' : ''} ${
                      full ? 'is-max' : ''
                    } ${storyLocked ? 'is-story-locked' : ''}`}
                    onClick={() => addCard(card)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        addCard(card);
                      }
                    }}
                    onMouseEnter={() => setPreview(card)}
                    onFocus={() => setPreview(card)}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      setDetailCard(card);
                    }}
                    aria-label={storyLocked ? `${card.name}（剧情未解锁）` : `加入 ${card.name}（当前 ${inDeck} / ${max}）`}
                    title={
                      storyLocked
                        ? `剧情锁定：在放映馆完整看完《月城澪篇 01》后解锁构筑`
                        : `${scopeLabel(card)} · ${TYPE_LABEL[card.type]}${
                            card.key ? ' · KEY 主役' : ''
                          }｜点击加入卡组 · 点 i 或右键查看详情`
                    }
                  >
                    <span className="pool-card__face">
                      <CardFace view={cardToView(card)} />
                    </span>
                    <div className="pool-card__tray">
                      {storyLocked ? (
                        <span className="pool-card__copies is-story-lock">剧情未解锁</span>
                      ) : (
                        <span className={`pool-card__copies ${full ? 'is-full' : ''}`}>
                          <small>已带</small>
                          {inDeck}/{max}
                        </span>
                      )}
                      <button
                        type="button"
                        className="pool-card__info"
                        data-card-info={card.id}
                        aria-label={`查看 ${card.name} 详情`}
                        title="查看详细信息"
                        onClick={(e) => {
                          e.stopPropagation();
                          setDetailCard(card);
                        }}
                        onKeyDown={(e) => e.stopPropagation()}
                      >
                        i
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <aside className="builder-deck panel" aria-label="当前卡组">
          {deck ? (
            <>
              <div className="deck-toolbar">
                <div className="deck-switch">
                  <select
                    aria-label="切换卡组"
                    value={deck.id}
                    onChange={(e) => {
                      setDeckId(e.target.value);
                      setConfirmDelete(false);
                      setPreview(null);
                    }}
                  >
                    {heroDecks.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}（{d.cards.length}）
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    className="deck-icon-btn"
                    onClick={handleNewDeck}
                    aria-label="新建卡组"
                    title="新建卡组"
                  >
                    ＋
                  </button>
                  <button
                    type="button"
                    className={`deck-icon-btn deck-icon-btn--danger ${confirmDelete ? 'is-armed' : ''}`}
                    onClick={handleDeleteDeck}
                    disabled={heroDecks.length <= 1}
                    aria-label={confirmDelete ? '确认删除卡组' : '删除卡组'}
                    data-icon="trash"
                    title={
                      heroDecks.length <= 1 ? '每位英雄至少保留一套卡组' : '删除当前卡组'
                    }
                  >
                    {confirmDelete ? '确认?' : <Icon name="trash" size={14} />}
                  </button>
                </div>
                <div className="deck-name-wrap">
                  <input
                    ref={nameInputRef}
                    className="deck-name-input"
                    value={deck.name}
                    aria-label="卡组名称"
                    placeholder="给卡组起个名字"
                    maxLength={24}
                    title="点击修改卡组名称"
                    onChange={(e) => handleRename(e.target.value)}
                    onFocus={(e) => e.currentTarget.select()}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') e.currentTarget.blur();
                    }}
                    onBlur={() => {
                      if (!deck.name.trim()) handleRename(`${hero.name} · 新卡组`);
                    }}
                  />
                  <span className="deck-name-edit" aria-hidden="true">
                    <Icon name="pencil" size={12} />
                  </span>
                </div>
              </div>

              <div className="deck-summary deck-summary--compact">
                <div className="deck-summary__info">
                  <div className={`deck-valid ${validation.ok ? 'is-ok' : 'is-bad'}`}>
                    <b>
                      {deck.cards.length} / {DECK_SIZE}
                    </b>
                    <span className="icon-gap">
                      <Icon name={validation.ok ? 'check' : 'warning'} size={11} />
                      {validation.ok ? '可出战' : '未完成'}
                    </span>
                  </div>
                  <div className="deck-breakdown">
                    {breakdown.map((b) => (
                      <span key={b.type} className="deck-type-chip">
                        {b.label} {b.count}
                      </span>
                    ))}
                  </div>
                  {previewView ? (
                    <div className="deck-summary__card">
                      <strong>{previewView.name}</strong>
                      <small>
                        {scopeLabel(previewCard!)} · {TYPE_LABEL[previewView.type]}
                        {previewView.isKey ? ' · KEY 主役' : ''}
                        {previewView.rarity ? ` · ${previewView.rarity}` : ''}
                        {(previewView.type === 'character' || previewView.type === 'token') &&
                          ` · ${previewView.atk ?? 0}/${previewView.def ?? 0}`}
                      </small>
                      <p>{previewView.text}</p>
                    </div>
                  ) : (
                    <p className="deck-summary__hint">
                      点击左侧卡牌加入卡组；鼠标悬停在卡牌上可在这里查看详情。
                    </p>
                  )}
                </div>
              </div>

              {!validation.ok && (
                <ul className="deck-errors" aria-label="卡组校验问题">
                  {validation.errors.slice(0, 3).map((err) => (
                    <li key={err}>{err}</li>
                  ))}
                  {validation.errors.length > 3 && (
                    <li>还有 {validation.errors.length - 3} 项问题……</li>
                  )}
                </ul>
              )}

              <div className="deck-active" aria-label="出战设置">
                <div className="deck-active__head">
                  <strong>出战设置</strong>
                  <small>
                    {activeSeat !== null
                      ? `从「玩家 ${activeSeat + 1}」席位进入，可直接设为该席位出战`
                      : '把这套卡组设为玩家 1 或玩家 2 的出战卡组（先后手局内随机）'}
                  </small>
                </div>
                <div className="deck-active__btns">
                  {([0, 1] as const).map((seat) => {
                    const isActive =
                      selection.heroes[seat] === deck.heroId && selection.deckIds[seat] === deck.id;
                    const isPrimary = activeSeat === seat;
                    return (
                      <button
                        type="button"
                        key={seat}
                        className={`deck-active__btn ${isPrimary ? 'is-primary' : ''} ${
                          isActive ? 'is-active' : ''
                        }`}
                        disabled={!validation.ok || isActive}
                        onClick={() => {
                          if (!validation.ok) {
                            flash('卡组需要正好 40 张且合法后才能设为出战');
                            return;
                          }
                          onSetActiveDeck(seat, deck.heroId, deck.id);
                          flash(`已设为玩家 ${seat + 1} 的出战卡组：${deck.name}（先后手局内随机）`);
                        }}
                        title={
                          !validation.ok
                            ? '卡组未通过校验，暂不能出战'
                            : isActive
                              ? `已是玩家 ${seat + 1} 的出战卡组`
                              : `设为玩家 ${seat + 1} 出战`
                        }
                      >
                        {isActive ? (
                          <>
                            <Icon name="check" size={11} /> 玩家 {seat + 1} 已出战
                          </>
                        ) : (
                          `设为玩家 ${seat + 1} 出战`
                        )}
                      </button>
                    );
                  })}
                </div>
                {!validation.ok && (
                  <small className="deck-active__hint">
                    卡组凑满 40 张并通过校验后，即可设为出战卡组
                  </small>
                )}
              </div>

              <div className="deck-actions">
                <button type="button" className="ghost-btn small" onClick={handleComplete}>
                  一键补全 40 张
                </button>
                <button
                  type="button"
                  className="ghost-btn small"
                  onClick={handleClear}
                  disabled={deck.cards.length === 0}
                >
                  清空
                </button>
              </div>

              <div className="deck-list" aria-label="卡组内容" onMouseLeave={() => setPreview(null)}>
                {grouped.length === 0 ? (
                  <div className="deck-list__empty">
                    <b>卡组还是空的</b>
                    <span>从左侧点击卡牌加入，或点「一键补全 40 张」快速成型。</span>
                  </div>
                ) : (
                  grouped.map(({ card, count }) => (
                    <div
                      key={card.id}
                      data-deck-card-id={card.id}
                      className={`deck-row deck-row--${card.color}`}
                      onMouseEnter={() => setPreview(card)}
                    >
                      <button
                        type="button"
                        className="deck-row__thumb"
                        aria-label={`查看 ${card.name} 详情`}
                        title="查看详细信息"
                        onClick={() => setDetailCard(card)}
                      >
                        <CardFace view={cardToView(card)} />
                      </button>
                      <div className="deck-row__info">
                        <strong>{card.name}</strong>
                        <small>
                          {scopeLabel(card)} · {TYPE_LABEL[card.type]}
                          {card.key ? ' · KEY' : ''}
                          {card.type === 'character' &&
                            ` · ${card.atk ?? 0}/${card.def ?? 0}`}
                        </small>
                      </div>
                      <div className="deck-row__count">
                        <button
                          type="button"
                          aria-label={`减少 ${card.name}`}
                          onClick={() => removeCard(card)}
                        >
                          −
                        </button>
                        <b>{count}</b>
                        <button
                          type="button"
                          aria-label={`增加 ${card.name}`}
                          disabled={count >= maxCopies(card) || deck.cards.length >= DECK_SIZE}
                          onClick={() => addCard(card)}
                        >
                          ＋
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </>
          ) : (
            <div className="deck-list__empty">
              <b>这位英雄还没有卡组</b>
              <button type="button" className="primary-btn" onClick={handleNewDeck}>
                新建卡组
              </button>
            </div>
          )}
        </aside>
      </main>

      <CardDetailModal
        view={detailCard ? cardToView(detailCard) : null}
        onClose={() => setDetailCard(null)}
        note={
          deck && detailCard
            ? `${scopeLabel(detailCard)} · 当前卡组已投入 ${deckCount(detailCard.id)} / ${maxCopies(detailCard)} 张`
            : undefined
        }
        actions={
          deck && detailCard ? (
            <>
              <button
                type="button"
                className="ghost-btn small"
                onClick={() => removeCard(detailCard)}
                disabled={deckCount(detailCard.id) === 0}
              >
                − 减少一张
              </button>
              <button
                type="button"
                className="primary-btn"
                onClick={() => addCard(detailCard)}
                disabled={
                  deckCount(detailCard.id) >= maxCopies(detailCard) ||
                  deck.cards.length >= DECK_SIZE
                }
              >
                ＋ 加入卡组
              </button>
            </>
          ) : undefined
        }
      />
    </div>
  );
}

