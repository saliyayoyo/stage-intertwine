import { Icon } from './Icon';
import { useMemo, useState } from 'react';
import {
  COLOR_META,
  CARDS,
  DECK_SIZE,
  HEROES,
  HERO_MAP,
  cardToView,
  cardsForHero,
  validateDeck,
} from '../game/data';
import {
  deckAce,
  deckTypeBreakdown,
  isDeckPlayable,
  type LobbySelection,
  type SavedDeck,
} from '../game/decks';
import type { CardDef } from '../game/types';
import { loadUnlockedStoryCardIds } from '../game/storyUnlock';
import { CardDetailModal } from './CardDetailModal';
import { CardFace } from './CardFace';
import { HeroAvatar } from './HeroPortrait';

const SEAT_LABEL = ['玩家 1', '玩家 2'];
const SEAT_HINT = ['自选偶像与卡组 · 先后手开局随机', '自选偶像与卡组 · 先后手开局随机'];

function SeatPanel({
  seat,
  heroId,
  decks,
  selectedDeckId,
  label,
  hint,
  onSelectHero,
  onCycleDeck,
  onOpenBuilder,
  onDetailCard,
}: {
  seat: 0 | 1;
  heroId: string;
  decks: SavedDeck[];
  selectedDeckId: string;
  label?: string;
  hint?: string;
  onSelectHero: (heroId: string) => void;
  onCycleDeck: (dir: 1 | -1) => void;
  onOpenBuilder: (heroId: string, deckId: string, seat: 0 | 1) => void;
  onDetailCard: (card: CardDef) => void;
}) {
  const hero = HERO_MAP[heroId];
  const mine = decks.filter((d) => d.heroId === heroId);
  const deck = mine.find((d) => d.id === selectedDeckId) ?? mine[0];
  const deckIndex = deck ? mine.indexOf(deck) : 0;
  const ace = deck ? deckAce(deck.cards) : null;
  const unlockedStoryIds = loadUnlockedStoryCardIds();
  const validation = deck ? validateDeck(deck.heroId, deck.cards, { unlockedStoryCardIds: unlockedStoryIds }) : { ok: false, errors: ['没有可用卡组'] };
  const playable = !!deck && isDeckPlayable(deck, unlockedStoryIds);
  const breakdown = deck ? deckTypeBreakdown(deck.cards) : [];

  return (
    <section className={`lobby-seat lobby-seat--${hero.color}`} data-seat={seat}>
      <header className="lobby-seat__head">
        <span className="seat-chip">
          {label ?? SEAT_LABEL[seat]} · PLAYER {seat + 1}
        </span>
        <small>{hint ?? SEAT_HINT[seat]}</small>
      </header>

      <div className="lobby-hero">
        <div className="lobby-hero__portrait" aria-hidden="true">
          <span className="lobby-hero__ring" />
          <span className="lobby-hero__ring lobby-hero__ring--b" />
          <HeroAvatar heroId={hero.id} fallback={hero.icon} fallbackClassName="lobby-hero__glyph" />
          <span className="lobby-hero__spark lobby-hero__spark--a">✦</span>
          <span className="lobby-hero__spark lobby-hero__spark--b">✧</span>
        </div>
        <div className="lobby-hero__info">
          <span className="hero-color">{hero.colorLabel}</span>
          <h2>{hero.name}</h2>
          <em>{hero.title}</em>
          <p className="lobby-hero__quote">{hero.quote}</p>
          <div className="lobby-skill">
            <b>英雄技能 · {hero.skillName}</b>
            <span>{hero.skillText}</span>
          </div>
        </div>
      </div>

      <div className="lobby-heroes" role="group" aria-label={`PLAYER ${seat + 1} 选择英雄`}>
        {HEROES.map((h) => {
          const active = h.id === heroId;
          return (
            <button
              type="button"
              key={h.id}
              className={`lobby-hero-chip lobby-hero-chip--${h.color} ${active ? 'is-selected' : ''}`}
              onClick={() => onSelectHero(h.id)}
              aria-pressed={active}
            >
              <span className="lobby-hero-chip__icon">
                <HeroAvatar heroId={h.id} fallback={h.icon} />
              </span>
              <span className="lobby-hero-chip__name">{h.name}</span>
            </button>
          );
        })}
      </div>

      <div className="lobby-exclusive">
        <div className="lobby-exclusive__head">
          <span>专属卡池</span>
          <small>
            {hero.name} 专属 · 仅本人可构筑 · 同色其他偶像只共享通用池
          </small>
        </div>
        <div className="lobby-exclusive__row">
          {CARDS.filter((c) => c.scope === 'character' && c.heroId === hero.id).map((card) => (
            <button
              type="button"
              key={card.id}
              className="lobby-exclusive__card"
              onClick={() => onDetailCard(card)}
              aria-label={`查看 ${card.name} 详情`}
              title={`${card.name}｜点击查看详情`}
            >
              <CardFace view={cardToView(card)} />
            </button>
          ))}
        </div>
      </div>

      {deck ? (
        <div className={`lobby-deck ${playable ? '' : 'is-invalid'}`}>
          <button
            type="button"
            className="lobby-deck__box"
            onClick={() => ace && onDetailCard(ace)}
            aria-label={ace ? `查看 ${ace.name} 详情` : '卡组为空'}
            title={ace ? `${ace.name}｜点击查看详情` : '卡组为空'}
          >
            <span className="lobby-deck__stack lobby-deck__stack--b" />
            <span className="lobby-deck__stack lobby-deck__stack--a" />
            {ace ? (
              <div className="lobby-deck__face">
                <CardFace view={cardToView(ace)} />
              </div>
            ) : (
              <div className="lobby-deck__empty">＋</div>
            )}
          </button>
          <div className="lobby-deck__body">
            <div className="lobby-deck__title">
              <span>出战卡组</span>
              <small>
                {deckIndex + 1} / {mine.length}
              </small>
            </div>
            <strong title={deck.name}>{deck.name}</strong>
            <div className="lobby-deck__meta">
              <span className={`deck-count ${deck.cards.length === DECK_SIZE ? 'is-ok' : 'is-bad'}`}>
                {deck.cards.length} / {DECK_SIZE}
              </span>
              {breakdown.map((b) => (
                <span key={b.type} className="deck-type-chip">
                  {b.label} {b.count}
                </span>
              ))}
            </div>
            <div className={`lobby-deck__status icon-gap ${playable ? 'is-ok' : 'is-bad'}`}>
              <Icon name={playable ? 'check' : 'alert'} size={12} />
              {playable ? '卡组可出战' : validation.errors[0] ?? '卡组不合法'}
            </div>
          </div>
          <div className="lobby-deck__ops">
            <div className="deck-cycle">
              <button
                type="button"
                className="deck-cycle__btn"
                onClick={() => onCycleDeck(-1)}
                disabled={mine.length <= 1}
                aria-label="上一套卡组"
                title="上一套卡组"
              >
                ‹
              </button>
              <button
                type="button"
                className="deck-cycle__btn"
                onClick={() => onCycleDeck(1)}
                disabled={mine.length <= 1}
                aria-label="下一套卡组"
                title="下一套卡组"
              >
                ›
              </button>
            </div>
            <button
              type="button"
              className="ghost-btn small lobby-deck__edit"
              onClick={() => onOpenBuilder(heroId, deck.id, seat)}
            >
              构筑卡组
            </button>
          </div>
        </div>
      ) : (
        <div className="lobby-deck is-invalid">
          <div className="lobby-deck__body">
            <strong>还没有可用卡组</strong>
            <div className="lobby-deck__status is-bad">先为这位英雄建一套卡组吧</div>
          </div>
          <div className="lobby-deck__ops">
            <button
              type="button"
              className="ghost-btn small"
              onClick={() => onOpenBuilder(heroId, '', seat)}
            >
              构筑卡组
            </button>
          </div>
        </div>
      )}
    </section>
  );
}

export function StartScreen({
  decks,
  selection,
  onSelectionChange,
  onStart,
  onEnterOnline,
  onlineEnabled = true,
  onOpenBuilder,
  onOpenRules,
  onBackHome,
  onOpenSettings,
}: {
  decks: SavedDeck[];
  selection: LobbySelection;
  onSelectionChange: (sel: LobbySelection) => void;
  onStart: (heroIds: [string, string], deckIds: [string, string], aiSeat?: 0 | 1) => void;
  onEnterOnline: () => void;
  onlineEnabled?: boolean;
  onOpenBuilder: (heroId: string, deckId: string, seat: 0 | 1) => void;
  onOpenRules: () => void;
  onBackHome: () => void;
  onOpenSettings: () => void;
}) {
  const [detailCard, setDetailCard] = useState<CardDef | null>(null);
  const [playMode, setPlayMode] = useState<'self' | 'ai' | 'online'>('self');
  const [mobileSeat, setMobileSeat] = useState<0 | 1>(0);
  const resolvedDecks = useMemo(() => {
    return ([0, 1] as const).map((seat) => {
      const heroId = selection.heroes[seat];
      const mine = decks.filter((d) => d.heroId === heroId);
      return mine.find((d) => d.id === selection.deckIds[seat]) ?? mine[0] ?? null;
    });
  }, [decks, selection]);

  const changeHero = (seat: 0 | 1, heroId: string) => {
    const mine = decks.filter((d) => d.heroId === heroId);
    const current = resolvedDecks[seat];
    const nextDeck = mine.find((d) => d.id === current?.id) ?? mine[0];
    const heroes: [string, string] = [...selection.heroes] as [string, string];
    const deckIds: [string, string] = [...selection.deckIds] as [string, string];
    heroes[seat] = heroId;
    deckIds[seat] = nextDeck?.id ?? '';
    onSelectionChange({ heroes, deckIds });
  };

  const cycleDeck = (seat: 0 | 1, dir: 1 | -1) => {
    const heroId = selection.heroes[seat];
    const mine = decks.filter((d) => d.heroId === heroId);
    if (mine.length <= 1) return;
    const currentId = resolvedDecks[seat]?.id;
    const idx = Math.max(0, mine.findIndex((d) => d.id === currentId));
    const next = mine[(idx + dir + mine.length) % mine.length];
    const deckIds: [string, string] = [...selection.deckIds] as [string, string];
    deckIds[seat] = next.id;
    onSelectionChange({ heroes: [...selection.heroes] as [string, string], deckIds });
  };

  const [deck0, deck1] = resolvedDecks;
  const lobbyUnlockedStoryIds = loadUnlockedStoryCardIds();
  const bothReady =
    !!deck0 &&
    !!deck1 &&
    isDeckPlayable(deck0, lobbyUnlockedStoryIds) &&
    isDeckPlayable(deck1, lobbyUnlockedStoryIds);
  const colorCount = new Set(CARDS.map((c) => c.color)).size;
  const heroPoolCounts = {
    heroes: HEROES.length,
    cards: CARDS.length,
    exclusive: CARDS.filter((c) => c.scope === 'character').length,
    neutral: CARDS.filter((c) => c.scope === 'neutral').length,
  };

  return (
    <div className="lobby">
      <div className="start-deco" aria-hidden="true">
        <span className="deco-beam deco-beam--a" />
        <span className="deco-beam deco-beam--b" />
        <span className="deco-star deco-star--a">✦</span>
        <span className="deco-star deco-star--b">✧</span>
        <span className="deco-star deco-star--c">♡</span>
        <span className="deco-star deco-star--d">♪</span>
      </div>

      <header className="lobby-top">
        <div className="brand">
          <span className="brand__mark">✦</span>
          <div>
            <strong>舞台交织</strong>
            <small>STAGE INTERTWINE · DUEL LOBBY</small>
          </div>
        </div>
        <div className="lobby-top__mid">
          <span className="lobby-mode">
            共演 · {playMode === 'self' ? '自我练习' : playMode === 'ai' ? '人机练习' : '联机模式'}
          </span>
          <span className="lobby-mode lobby-mode--ghost">巡演 · 单人爬塔</span>
        </div>
        <div className="lobby-top__actions">
          <button type="button" className="ghost-btn small icon-gap" onClick={onBackHome}>
            <Icon name="arrow-left" size={13} /> 返回主界面
          </button>
          <button type="button" className="ghost-btn small icon-gap" onClick={onOpenSettings}>
            <Icon name="settings" size={13} /> 设置
          </button>
          <button type="button" className="ghost-btn small icon-gap" onClick={onOpenRules}>
            <Icon name="book" size={13} /> 规则速览
          </button>
        </div>
      </header>

      <div className="play-modes" role="tablist" aria-label="共演模式">
        <button
          type="button"
          role="tab"
          aria-selected={playMode === 'self'}
          className={playMode === 'self' ? 'is-active' : ''}
          onClick={() => setPlayMode('self')}
        >
          自我练习
          <small>两位角色都由本机玩家操控</small>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={playMode === 'ai'}
          className={playMode === 'ai' ? 'is-active' : ''}
          onClick={() => setPlayMode('ai')}
        >
          人机练习
          <small>你操控 1 位，AI 操控对手</small>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={playMode === 'online'}
          className={playMode === 'online' ? 'is-active' : ''}
          disabled={!onlineEnabled}
          onClick={() => setPlayMode('online')}
        >
          联机模式
          <small>{onlineEnabled ? '多人分别操控，房间码加入' : '联机服务已关闭'}</small>
        </button>
      </div>

      {playMode === 'online' ? (
        <main className="lobby-stage lobby-stage--online">
          <section className="panel lobby-online-card">
            <span className="eyebrow">ONLINE DUEL · 1v1</span>
            <h2>远程联机 · 共演</h2>
            <p>
              创建房间后把 5 位房间码发给对方；双方各自操控一位角色，服务端权威结算。
              断线可用座位令牌重连，支持观战与战报。
            </p>
            <ul className="lobby-online-facts">
              <li>每回合 300 / 180 秒或不限时</li>
              <li>对手手牌与牌库不下发</li>
              <li>房间码即权限，适合朋友 / 网友约战</li>
            </ul>
            <button
              type="button"
              className="primary-btn huge"
              disabled={!onlineEnabled}
              onClick={onEnterOnline}
            >
              进入联机大厅 <Icon name="arrow-right" size={15} />
            </button>
            {!onlineEnabled && (
              <p className="lobby-online-hint">
                桌面版可在「设置 → 其他 → 桌面版 · 联机服务」开启；网页版需先启动中继。
              </p>
            )}
          </section>
        </main>
      ) : (
      <>
      <div className="mobile-tabs lobby-tabs" role="tablist" aria-label="出战席位分栏">
        {([0, 1] as const).map((seat) => {
          const h = HERO_MAP[selection.heroes[seat]] ?? HEROES[seat];
          const on = mobileSeat === seat;
          const label =
            seat === 1 && playMode === 'ai' ? 'AI 对手' : `玩家 ${seat + 1}`;
          const readySeat =
            seat === 0
              ? !!deck0 && isDeckPlayable(deck0)
              : !!deck1 && isDeckPlayable(deck1);
          return (
            <button
              key={seat}
              type="button"
              role="tab"
              aria-selected={on}
              className={`mobile-tab mobile-tab--${h.color} ${on ? 'is-active' : ''}`}
              onClick={() => setMobileSeat(seat)}
            >
              <span className="mobile-tab__icon">{h.icon}</span>
              <span className="mobile-tab__text">
                <b>{label}</b>
                <small>
                  {h.name} · {readySeat ? '已就绪' : '未就绪'}
                </small>
              </span>
            </button>
          );
        })}
      </div>
      <main className="lobby-stage" data-mobile-seat={mobileSeat}>
        <SeatPanel
          seat={0}
          heroId={selection.heroes[0]}
          decks={decks}
          selectedDeckId={deck0?.id ?? ''}
          onSelectHero={(id) => changeHero(0, id)}
          onCycleDeck={(dir) => cycleDeck(0, dir)}
          onOpenBuilder={onOpenBuilder}
          onDetailCard={setDetailCard}
        />

        <div className="lobby-center">
          <div className="vs-badge" aria-hidden="true">
            <span>VS</span>
          </div>
          <div className="lobby-center__line" aria-hidden="true">
            <i />
            <span>共 演 开 幕</span>
            <i />
          </div>
          <button
            type="button"
            className="primary-btn huge lobby-start"
            onClick={() =>
              onStart(
                [...selection.heroes] as [string, string],
                [deck0!.id, deck1!.id],
                playMode === 'ai' ? 1 : undefined,
              )
            }
            disabled={!bothReady}
          >
            {playMode === 'ai' ? '开始人机练习' : '开场演出'}
          </button>
          <p className="lobby-center__hint">
            {bothReady
              ? playMode === 'ai'
                ? '你操控玩家 1，AI 操控玩家 2 · 开局随机决定先后手并进入调度'
                : '双方卡组已就绪 · 开局随机决定先后手并进入调度'
              : '至少有一套出战卡组尚未凑满 40 张或未通过校验'}
          </p>
          <div className="lobby-stats">
            <div>
              <b>{heroPoolCounts.cards}</b>
              <span>可收集卡牌</span>
            </div>
            <div>
              <b>{heroPoolCounts.heroes}</b>
              <span>偶像英雄</span>
            </div>
            <div>
              <b>{colorCount}</b>
              <span>颜色阵营</span>
            </div>
            <div>
              <b>{heroPoolCounts.exclusive}</b>
              <span>角色专属卡</span>
            </div>
          </div>
          <div className="lobby-formula">
            <span className="lobby-formula__title">可构筑卡池</span>
            <div className="lobby-formula__row">
              <em>中立</em> + <em>本颜色通用</em> + <em>本角色专属</em>
            </div>
            {deck0 && (
              <small>
                {(() => {
                  const hero = HERO_MAP[deck0.heroId];
                  const pool = cardsForHero(deck0.heroId);
                  const neutral = pool.filter((c) => c.scope === 'neutral').length;
                  const color = pool.filter((c) => c.scope === 'color').length;
                  const exclusive = pool.filter((c) => c.scope === 'character').length;
                  return (
                    <>
                      例：{hero.name} 可用 {neutral} 中立 + {color} {COLOR_META[hero.color].label}通用 + {exclusive} 专属 ={' '}
                      {pool.length} 张
                    </>
                  );
                })()}
              </small>
            )}
          </div>
        </div>

        <SeatPanel
          seat={1}
          heroId={selection.heroes[1]}
          decks={decks}
          selectedDeckId={deck1?.id ?? ''}
          label={playMode === 'ai' ? 'AI 对手' : undefined}
          hint={playMode === 'ai' ? '由 AI 操控 · 自动登场 / 攻击 / 结束回合' : undefined}
          onSelectHero={(id) => changeHero(1, id)}
          onCycleDeck={(dir) => cycleDeck(1, dir)}
          onOpenBuilder={onOpenBuilder}
          onDetailCard={setDetailCard}
        />
      </main>
      </>
      )}

      <footer className="lobby-foot">
        <span>无费用 · 攻守表示 · 每回合 1 次常规登场 · 先后手局内随机</span>
            <span>4 角色位 + 4 法术位 + 双方各 1 场地格</span>
        <span>40 张卡组 · 同名 ≤3 · KEY 主役 ≤1</span>
      </footer>

      <CardDetailModal
        view={detailCard ? cardToView(detailCard) : null}
        onClose={() => setDetailCard(null)}
        note="点击专属卡或卡组主役卡可查看完整详情；想调整投入数量请进入「构筑卡组」。"
      />
    </div>
  );
}
