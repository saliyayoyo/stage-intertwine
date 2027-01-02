import { Icon } from './Icon';
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import {
  applyAction,
  atkOf,
  canSummonQuick,
  cheerTokensOf,
  createGame,
  defOf,
  getActivateError,
  getAttackTargets,
  getAttackerError,
  getChangePositionError,
  getEndTurnError,
  getHeroSkillError,
  getMulliganInfo,
  getSpellCastError,
  getSummonError,
  heroOf,
  isResting,
  unitsOf,
} from '../game/engine';
import {
  CARD_MAP,
  COLOR_META,
  FOG_WIN_THRESHOLD,
  HERO_MAP,
  MAX_AURA,
  PLAYER_LABEL,
  PROGRAM_SLOTS,
  TYPE_LABEL,
  cardToView,
  maxMarksOf,
  scopeLabel,
} from '../game/data';
import type {
  CardInstance,
  CardView,
  GameAction,
  GameState,
  LogEntry,
  Position,
  Unit,
} from '../game/types';
import { playSfx } from '../game/audio';
import { chooseDuelAiAction, isDuelAiTurn } from '../game/ai/duel';
import type { GameSettings } from '../game/settings';
import { CardDetailModal } from './CardDetailModal';
import { CardFace } from './CardFace';
import { HeroAvatar } from './HeroPortrait';
import { diffStates, slotKey } from './fx';

const other = (p: 0 | 1): 0 | 1 => (p === 0 ? 1 : 0);

interface HeroPopup {
  id: number;
  player: 0 | 1;
  text: string;
  tone: 'damage' | 'heal';
}

interface TurnSweep {
  id: number;
  title: string;
  sub: string;
}

// ───────────────────────── 视图辅助 ─────────────────────────

function cardView(card: CardInstance): CardView | null {
  const def = CARD_MAP[card.cardId];
  return def ? cardToView(def) : null;
}

function unitView(unit: Unit): CardView {
  const def = CARD_MAP[unit.cardId];
  return {
    name: unit.name,
    color: unit.color,
    type: unit.isToken ? 'token' : 'character',
    rarity: unit.rarity,
    isKey: unit.isKey,
    relay: def?.relay,
    icon: unit.icon,
    text: unit.text,
    flavor: def?.flavor,
    atk: atkOf(unit),
    def: defOf(unit),
    keywords: unit.keywords,
    isToken: unit.isToken,
    cardId: def ? unit.cardId : undefined,
    scope: def?.scope,
    heroId: def?.heroId,
  };
}

interface InspectInfo {
  view: CardView;
  tags: string[];
  note?: string;
}

function isCharacterView(view: CardView): boolean {
  return view.type === 'character' || view.type === 'token';
}

// ───────────────────────── 子组件：TopBar ─────────────────────────

function TopBar({
  state,
  onOpenRules,
  onExit,
}: {
  state: GameState;
  onOpenRules: () => void;
  onExit: () => void;
}) {
  const hero = heroOf(state, state.active);
  const heroA = HERO_MAP[state.players[0].heroId];
  const heroB = HERO_MAP[state.players[1].heroId];
  return (
    <header className="topbar">
      <div className="brand">
        <span className="brand__mark">✦</span>
        <div>
          <strong>舞台交织</strong>
          <small>STAGE INTERTWINE · M3</small>
        </div>
      </div>
      <div className="topbar-duelists">
        <span className={`duelist duelist--${heroA.color} ${state.active === 0 ? 'is-active' : ''}`}>
          <b>{heroA.name}</b><small>{heroA.title}</small>
        </span>
        <span className="duelist-vs">VS</span>
        <span className={`duelist duelist--${heroB.color} ${state.active === 1 ? 'is-active' : ''}`}>
          <b>{heroB.name}</b><small>{heroB.title}</small>
        </span>
      </div>
      <div className="topbar-turn">
        {state.phase === 'mulligan' ? (
          <span className="turn-pill turn-pill--soft">开局调度</span>
        ) : (
          <>
            <span className="turn-pill">第 {state.turnNumber} 回合</span>
            <span className={`turn-side turn-side--${hero.color}`}>
              {PLAYER_LABEL[state.active]} · {hero.name}
            </span>
          </>
        )}
      </div>
      <div className="topbar-actions">
        <button type="button" className="ghost-btn small icon-gap" onClick={onOpenRules}>
          <Icon name="book" size={13} /> 规则
        </button>
        <button type="button" className="ghost-btn small icon-gap" onClick={onExit}>
          <Icon name="arrow-left" size={13} /> 返回大厅
        </button>
      </div>
    </header>
  );
}

// ───────────────────────── 子组件：日志面板 ─────────────────────────

function LogPanel({ entries }: { entries: LogEntry[] }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [entries.length]);

  return (
    <aside className="side-panel side-panel--left">
      <section className="panel log-panel">
        <header className="panel-head">
          <h3>后台记录</h3>
          <span className="panel-sub">LOG</span>
        </header>
        <div className="log-list" ref={ref}>
          {entries.map((entry) => (
            <p key={entry.id} className={`log-entry log-entry--${entry.tone ?? 'system'}`}>
              {entry.text}
            </p>
          ))}
        </div>
      </section>
    </aside>
  );
}

// ───────────────────────── 子组件：小型槽位 ─────────────────────────

function MiniSlot({
  card,
  label,
  variant,
  onInspectCard,
  onLeave,
  onOpenDetail,
  activate,
}: {
  card: CardInstance | null;
  label: string;
  variant: 'program' | 'field';
  onInspectCard: (card: CardInstance) => void;
  onLeave: () => void;
  onOpenDetail: (card: CardInstance) => void;
  /** 词条「发动」：仅在己方场上带有「发动：」效果的卡牌上传入 */
  activate?: { error: string | null; onClick: () => void };
}) {
  const view = card ? cardView(card) : null;
  const durationNote = card && card.duration !== undefined ? ` · 持续 ${card.duration}` : '';
  const cheerNote = card && (card.cheerCounters ?? 0) > 0 ? ` · 喝彩指示物 ${card.cheerCounters}` : '';
  return (
    <div
      className={`mini-slot mini-slot--${variant} ${view ? 'is-filled' : ''}`}
      title={view ? `${label}：${view.name}${durationNote}${cheerNote}` : label}
      onMouseEnter={() => card && onInspectCard(card)}
      onMouseLeave={onLeave}
      onContextMenu={(e) => {
        if (!card) return;
        e.preventDefault();
        onOpenDetail(card);
      }}
    >
      <div className="mini-slot__box">
        {view ? (
          <>
            <CardFace view={view} />
            <button
              type="button"
              className="mini-info-btn"
              aria-label={`查看 ${view.name} 详情`}
              title="查看详细信息"
              onClick={(e) => {
                e.stopPropagation();
                if (card) onOpenDetail(card);
              }}
            >
              i
            </button>
            {activate && (
              <button
                type="button"
                className={`mini-activate-btn ${activate.error ? 'is-disabled' : ''}`}
                title={activate.error ?? '发动这张卡的「发动」效果（每回合 1 次）'}
                onClick={(e) => {
                  e.stopPropagation();
                  activate.onClick();
                }}
              >
                发动
              </button>
            )}
          </>
        ) : (
          <div className="mini-slot__empty">
            <span>＋</span>
            <small>{variant === 'program' ? '节目' : '场地'}</small>
          </div>
        )}
      </div>
      <span className="mini-slot__label">
        {label}
        {card && card.duration !== undefined ? ` · 持续 ${card.duration}` : ''}
        {card && (card.cheerCounters ?? 0) > 0 ? ` · 喝彩指示物 ${card.cheerCounters}` : ''}
      </span>
    </div>
  );
}

/**
 * 后台区格子：与其他卡位等大，常驻显示后台牌数，点击弹出完整后台列表。
 * 放在中线两侧（与场地格同列），让后台成为一眼可见的战场信息。
 */
function BackstageSlot({
  count,
  label,
  onClick,
}: {
  count: number;
  label: string;
  onClick: () => void;
}) {
  return (
    <div className="mini-slot mini-slot--backstage">
      <button
        type="button"
        className="backstage-box"
        onClick={onClick}
        title={`${label}：${count} 张，点击查看`}
        aria-label={`${label} ${count} 张，点击查看后台列表`}
      >
        <span className="backstage-box__icon">❖</span>
        <span className="backstage-box__count">{count}</span>
        <span className="backstage-box__cap">后台</span>
      </button>
      <span className="mini-slot__label">{label}</span>
    </div>
  );
}

/** 后台卡牌列表弹窗：只读查看后台中的卡牌，点击某张可打开完整详情。 */
function BackstageModal({
  cards,
  label,
  onClose,
  onOpenDetail,
}: {
  cards: CardInstance[];
  label: string;
  onClose: () => void;
  onOpenDetail: (card: CardInstance) => void;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="backstage-modal" onMouseDown={onClose}>
      <div className="backstage-modal__panel" onMouseDown={(e) => e.stopPropagation()}>
        <header className="backstage-modal__head">
          <h3>{label} · 后台</h3>
          <span className="backstage-modal__count">共 {cards.length} 张</span>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="关闭">
            <Icon name="close" size={16} />
          </button>
        </header>
        {cards.length === 0 ? (
          <div className="backstage-modal__empty">后台空空如也。</div>
        ) : (
          <div className="backstage-modal__grid">
            {cards.map((card) => {
              const view = cardView(card);
              if (!view) return null;
              return (
                <button
                  type="button"
                  key={card.uid}
                  className="backstage-modal__card"
                  onClick={() => onOpenDetail(card)}
                  title={`查看 ${view.name} 详情`}
                >
                  <CardFace view={view} />
                  <span className="backstage-modal__card-info">ⓘ</span>
                </button>
              );
            })}
          </div>
        )}
        <footer className="backstage-modal__foot">点击卡牌查看详情 · 按 Esc 或点击空白处关闭</footer>
      </div>
    </div>
  );
}

// ───────────────────────── 子组件：角色卡 ─────────────────────────

function UnitCard({
  unit,
  state,
  isMine,
  canAct,
  targetable,
  attacking,
  entering = false,
  hit = false,
  lunging = false,
  onCardClick,
  onAttackClick,
  onSwitchClick,
  onActivateClick,
  onInspectUnit,
  onLeave,
  onOpenDetail,
}: {
  unit: Unit;
  state: GameState;
  isMine: boolean;
  canAct: boolean;
  targetable: boolean;
  attacking: boolean;
  entering?: boolean;
  hit?: boolean;
  lunging?: boolean;
  onCardClick: (unit: Unit, isMine: boolean) => void;
  onAttackClick: (uid: string) => void;
  onSwitchClick: (uid: string) => void;
  onActivateClick: (uid: string) => void;
  onInspectUnit: (unit: Unit) => void;
  onLeave: () => void;
  onOpenDetail: (unit: Unit) => void;
}) {
  const resting = isResting(state, unit);
  const canAttackHere = isMine && canAct && getAttackerError(state, unit.uid) === null;
  const canSwitchHere = isMine && canAct && getChangePositionError(state, unit.uid) === null;
  const canActivateHere = isMine && !!CARD_MAP[unit.cardId]?.activate;
  const activateError = canActivateHere ? getActivateError(state, unit.uid) : null;

  return (
    <div
      className={`unit unit--${unit.position} ${isMine ? 'unit--mine' : 'unit--foe'} ${
        resting ? 'is-resting' : ''
      } ${targetable ? 'is-targetable' : ''} ${attacking ? 'is-attacking' : ''} ${
        entering ? 'is-entering' : ''
      } ${hit ? 'is-hit' : ''} ${lunging ? 'is-lunging' : ''}`}
    >
      <div
        className="unit__card"
        onClick={() => onCardClick(unit, isMine)}
        onMouseEnter={() => onInspectUnit(unit)}
        onMouseLeave={onLeave}
        onContextMenu={(e) => {
          e.preventDefault();
          onOpenDetail(unit);
        }}
      >
        <CardFace view={unitView(unit)} />
        <button
          type="button"
          className="unit-info-btn"
          aria-label={`查看 ${unit.name} 详情`}
          title="查看详细信息"
          onClick={(e) => {
            e.stopPropagation();
            onOpenDetail(unit);
          }}
        >
          i
        </button>
        {unit.keywords.includes('spotlight') && <span className="unit__spot" aria-hidden="true" />}
        {unit.marks > 0 && (
          <div className="unit__marks" aria-label={`${unit.marks} 枚喝彩标记`}>
            {Array.from({ length: unit.marks }).map((_, i) => (
              <span key={i}>♥</span>
            ))}
          </div>
        )}
        {resting && (
          <div className="unit__rest" aria-hidden="true">
            <span>休 止</span>
          </div>
        )}
        {attacking && <div className="unit__attack-flag">攻击中</div>}
      </div>
      <div className="unit__foot">
        <span className={`pos-chip pos-chip--${unit.position}`}>
          {unit.position === 'attack' ? '攻击' : '守备'}
        </span>
        <span className="unit__spacer" />
        {canActivateHere && (
          <button
            type="button"
            className={`unit-btn unit-btn--activate ${activateError ? 'is-disabled' : ''}`}
            title={activateError ?? '发动这张卡的「发动」效果（每回合 1 次）'}
            onClick={(e) => {
              e.stopPropagation();
              onActivateClick(unit.uid);
            }}
          >
            发动
          </button>
        )}
        {canAttackHere && (
          <button
            type="button"
            className={`unit-btn unit-btn--atk ${attacking ? 'is-cancel' : ''}`}
            onClick={(e) => {
              e.stopPropagation();
              onAttackClick(unit.uid);
            }}
          >
            {attacking ? '取消' : '攻击'}
          </button>
        )}
        {canSwitchHere && (
          <button
            type="button"
            className="unit-btn"
            title={unit.position === 'attack' ? '切换为守备表示' : '切换为攻击表示'}
            onClick={(e) => {
              e.stopPropagation();
              onSwitchClick(unit.uid);
            }}
          >
            切换
          </button>
        )}
      </div>
    </div>
  );
}

function EmptyUnitSlot({ label, ghost }: { label: string; ghost?: Unit | null }) {
  return (
    <div className={`unit unit--empty ${ghost ? 'is-ghosting' : ''}`}>
      <div className="unit__card unit__card--empty">
        <span>＋</span>
        <small>{label}</small>
        {ghost && (
          <div className="unit__ghost" aria-hidden="true">
            <CardFace view={unitView(ghost)} />
          </div>
        )}
      </div>
      <div className="unit__foot unit__foot--ghost" />
    </div>
  );
}

// ───────────────────────── 子组件：英雄条 ─────────────────────────

function HeroPopups({ popups }: { popups: HeroPopup[] }) {
  if (popups.length === 0) return null;
  return (
    <div className="hero-popups" aria-hidden="true">
      {popups.map((p) => (
        <span key={p.id} className={`hero-popup hero-popup--${p.tone}`}>
          {p.text}
        </span>
      ))}
    </div>
  );
}

/**
 * 角落竖血条小块：浮在战场角落、高不超过一个卡位，不占布局流。
 * 名字/称号已移到顶栏；此处只保留头像、气场数值条、雾气与牌库/后台数。
 * 双方共用，敌方可作为攻击目标（targetable）。
 */
function HeroMiniBar({
  state,
  seat,
  targetable = false,
  hit = false,
  popups = [],
  onClick,
}: {
  state: GameState;
  seat: 0 | 1;
  targetable?: boolean;
  hit?: boolean;
  popups?: HeroPopup[];
  onClick?: () => void;
}) {
  const p = state.players[seat];
  const hero = HERO_MAP[p.heroId];
  const pct = Math.max(0, Math.min(100, (p.aura / MAX_AURA) * 100));
  return (
    <div
      className={`hero-mini hero-mini--${hero.color} ${targetable ? 'is-targetable' : ''} ${
        hit ? 'is-hit' : ''
      }`}
      onClick={targetable ? onClick : undefined}
      role={targetable ? 'button' : undefined}
      aria-label={targetable ? '直接攻击对手英雄' : `${hero.name} 状态`}
    >
      <HeroPopups popups={popups} />
      <div className="hero-mini__avatar">
        <HeroAvatar heroId={hero.id} fallback={hero.icon} />
      </div>
      <div className="hero-mini__aura">
        <b>
          {p.aura}
          <i>/{MAX_AURA}</i>
        </b>
        <div className="hero-mini__track">
          <div
            className={`hero-mini__fill ${p.aura <= MAX_AURA * 0.35 ? 'is-low' : ''}`}
            style={{ height: `${pct}%` }}
          />
        </div>
      </div>
      <div className="hero-mini__stats">
        <span title={`雾气指示物：达到 ${FOG_WIN_THRESHOLD} 层时直接落败`}>
          雾 <b>{p.fog}</b>
        </span>
        <span title="牌库剩余张数">库 <b>{p.deck.length}</b></span>
        <span title="后台卡牌张数">台 <b>{p.backstage.length}</b></span>
      </div>
      {targetable && <div className="hero-mini__target">点击攻击</div>}
    </div>
  );
}

// ───────────────────────── 子组件：开局调度 ─────────────────────────

function MulliganModal({
  state,
  info,
  onConfirm,
}: {
  state: GameState;
  info: NonNullable<ReturnType<typeof getMulliganInfo>>;
  onConfirm: (uids: string[]) => void;
}) {
  const [revealed, setRevealed] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [detail, setDetail] = useState<CardView | null>(null);
  const pressTimer = useRef<number | null>(null);
  const pressFired = useRef(false);
  const player = info.player;
  const p = state.players[player];
  const hero = HERO_MAP[p.heroId];

  const toggle = (uid: string) => {
    setSelected((prev) => (prev.includes(uid) ? prev.filter((x) => x !== uid) : [...prev, uid]));
  };

  const openDetail = (card: CardInstance) => {
    const view = cardView(card);
    if (view) setDetail(view);
  };

  const startPress = (card: CardInstance) => {
    pressFired.current = false;
    if (pressTimer.current) window.clearTimeout(pressTimer.current);
    pressTimer.current = window.setTimeout(() => {
      pressFired.current = true;
      openDetail(card);
    }, 450);
  };

  const endPress = () => {
    if (pressTimer.current) {
      window.clearTimeout(pressTimer.current);
      pressTimer.current = null;
    }
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="开局调度">
      <div className="modal mulligan-modal">
        {!revealed ? (
          <div className="mulligan-cover">
            <span className="eyebrow">
              OPENING MULLIGAN · {info.isExtra ? 'EXTRA CHANCE' : 'STEP 1'}
            </span>
            <div className={`mulligan-hero mulligan-hero--${hero.color}`}>{hero.icon}</div>
            <h2>
              {PLAYER_LABEL[player]}「{hero.name}」的开局调度
            </h2>
            <p className="mulligan-lead">
              {info.isExtra
                ? '这是后手的额外调度机会（第 2 次，也是最后 1 次）。'
                : '双方各有 1 次调度机会；之后后手还会额外获得 1 次。'}
            </p>
            <p className="mulligan-privacy">请让对方暂时回避屏幕，准备好后点击下方按钮查看手牌。</p>
            <button type="button" className="primary-btn" onClick={() => setRevealed(true)}>
              查看手牌并调度
            </button>
          </div>
        ) : (
          <>
            <header className="modal__head">
              <div>
                <span className="eyebrow">
                  {PLAYER_LABEL[player]} · {hero.name} · 调度
                </span>
                <h2>选择要洗回牌库的手牌</h2>
              </div>
              <span className="mulligan-count">已选 {selected.length} 张</span>
            </header>
            <p className="mulligan-lead">
              点击卡牌切换「换回 / 保留」；长按、右键或双击可查看完整卡牌信息。确认后选中的牌会洗回牌库，并重抽等量手牌。
              {info.isExtra && '（这是后手的额外调度，确认后不再有调度机会）'}
            </p>
            <div className="mulligan-hand">
              {p.hand.map((card) => {
                const view = cardView(card);
                if (!view) return null;
                const on = selected.includes(card.uid);
                return (
                  <button
                    type="button"
                    key={card.uid}
                    className={`mulligan-card ${on ? 'is-selected' : ''}`}
                    aria-pressed={on}
                    onClick={() => {
                      if (pressFired.current) {
                        pressFired.current = false;
                        return;
                      }
                      toggle(card.uid);
                    }}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      openDetail(card);
                    }}
                    onDoubleClick={(e) => {
                      e.preventDefault();
                      openDetail(card);
                    }}
                    onPointerDown={() => startPress(card)}
                    onPointerUp={endPress}
                    onPointerLeave={endPress}
                    onPointerCancel={endPress}
                  >
                    <CardFace view={view} />
                    <span className="mulligan-card__flag">{on ? '换回牌库' : '保留'}</span>
                  </button>
                );
              })}
            </div>
            <footer className="modal__foot">
              <span className="muted">调度不公开具体牌名；换回后牌库会重新洗牌。长按 / 右键卡牌可查看详情。</span>
              <button type="button" className="primary-btn" onClick={() => onConfirm(selected)}>
                {selected.length === 0 ? '保留全部手牌，继续' : `确认调度（换回 ${selected.length} 张）`}
              </button>
            </footer>
          </>
        )}
      </div>
      <CardDetailModal
        view={detail}
        note="开局调度：点击卡牌切换「换回 / 保留」；长按、右键或双击查看完整信息。"
        onClose={() => setDetail(null)}
      />
    </div>
  );
}

// ───────────────────────── 子组件：登场面板 ─────────────────────────

function SummonDialog({
  state,
  card,
  onCancel,
  onConfirm,
}: {
  state: GameState;
  card: CardInstance;
  onCancel: () => void;
  onConfirm: (action: Extract<GameAction, { type: 'SUMMON' }>) => boolean;
}) {
  const p = state.players[state.active];
  const def = CARD_MAP[card.cardId];
  const relayNeed = def?.relay ?? 0;
  const friendly = unitsOf(state, state.active);
  const [relay, setRelay] = useState<string[]>([]);
  const [cheerSubs, setCheerSubs] = useState(0);
  const [position, setPosition] = useState<Position>('attack');
  const [slot, setSlot] = useState<number>(() => p.units.findIndex((u) => u === null));

  if (!def) return null;

  const canCheerSub = !!def.relayCheerSubstitute;
  const cheerTokens = cheerTokensOf(state, state.active);
  const maxSubs = canCheerSub ? Math.min(relayNeed, Math.floor(cheerTokens / 2)) : 0;
  const safeCheerSubs = Math.min(cheerSubs, maxSubs);
  const allowedSlots = [0, 1, 2, 3].filter((s) => {
    const u = p.units[s];
    return u === null || relay.includes(u.uid);
  });
  const effectiveSlot = allowedSlots.includes(slot) ? slot : (allowedSlots[0] ?? -1);

  let err: string | null = null;
  if (relay.length + safeCheerSubs < relayNeed) {
    err = canCheerSub
      ? `还需选择 ${relayNeed - relay.length - safeCheerSubs} 份交接素材（角色，或以 2 枚喝彩素材代替 1 份）`
      : `请先选择 ${relayNeed - relay.length} 名交接角色（送入后台，不触发谢幕）`;
  } else if (effectiveSlot < 0) {
    err = '没有可用的角色位';
  } else {
    err = getSummonError(state, card.uid, effectiveSlot, position, relay, safeCheerSubs);
  }

  const syncAllowedSlot = (nextRelay: string[]) => {
    const nextAllowed = [0, 1, 2, 3].filter((s) => {
      const u = p.units[s];
      return u === null || nextRelay.includes(u.uid);
    });
    if (!nextAllowed.includes(slot)) setSlot(nextAllowed[0] ?? -1);
  };

  const toggleRelay = (uid: string) => {
    if (relayNeed <= 0) return;
    const limit = Math.max(0, relayNeed - safeCheerSubs);
    const next = relay.includes(uid)
      ? relay.filter((x) => x !== uid)
      : limit <= 0
        ? relay
        : [...relay, uid].slice(-limit);
    setRelay(next);
    syncAllowedSlot(next);
  };

  const changeCheerSubs = (n: number) => {
    const nextSubs = Math.max(0, Math.min(maxSubs, n));
    setCheerSubs(nextSubs);
    const limit = Math.max(0, relayNeed - nextSubs);
    const nextRelay = relay.slice(0, limit);
    setRelay(nextRelay);
    syncAllowedSlot(nextRelay);
  };

  const submit = () => {
    if (err || effectiveSlot < 0) return;
    onConfirm({
      type: 'SUMMON',
      handUid: card.uid,
      slot: effectiveSlot,
      position,
      relayUids: relay,
      relayCheerSubs: safeCheerSubs,
    });
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="常规登场">
      <div className="modal summon-modal">
        <header className="modal__head">
          <div>
            <span className="eyebrow">NORMAL SUMMON · 每回合 1 次</span>
            <h2>常规登场 · {def.name}</h2>
          </div>
          <button type="button" className="icon-btn" onClick={onCancel} aria-label="取消登场">
            ✕
          </button>
        </header>

        <div className="summon-body">
          <div className="summon-preview">
            <CardFace view={cardToView(def)} />
          </div>
          <div className="summon-controls">
            <div className="summon-block">
              <h3>表示形式</h3>
              <div className="segmented">
                <button
                  type="button"
                  className={position === 'attack' ? 'is-active' : ''}
                  onClick={() => setPosition('attack')}
                >
                  <b>攻击表示</b>
                  <small>可以攻击；交战时以舞台能力比拼</small>
                </button>
                <button
                  type="button"
                  className={position === 'defense' ? 'is-active' : ''}
                  onClick={() => setPosition('defense')}
                >
                  <b>守备表示</b>
                  <small>不能攻击；被攻击时以舞台经验承受</small>
                </button>
              </div>
            </div>

            {relayNeed > 0 && (
              <div className="summon-block">
                <h3>
                  交接 {relayNeed}
                  <small>选择送入后台的己方角色（非破坏，不触发谢幕）</small>
                </h3>
                {canCheerSub && relayNeed > 0 && (
                  <div className="summon-block">
                    <h3>
                      喝彩素材代替
                      <small>
                        每 2 枚喝彩标记 / 喝彩指示物可代替 1 份交接素材（当前可用 {cheerTokens} 枚，最多代替 {maxSubs} 份）
                      </small>
                    </h3>
                    <div className="relay-list">
                      {Array.from({ length: maxSubs + 1 }, (_, n) => (
                        <button
                          type="button"
                          key={n}
                          className={`relay-chip ${safeCheerSubs === n ? 'is-selected' : ''}`}
                          onClick={() => changeCheerSubs(n)}
                        >
                          <span className="relay-chip__icon">✦</span>
                          <span>
                            <b>代替 {n} 份</b>
                            <small>消耗 {n * 2} 枚喝彩素材</small>
                          </span>
                          <i>{safeCheerSubs === n ? '已选' : '选择'}</i>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                {friendly.length === 0 ? (
                  <p className="summon-empty">场上没有可以交接的角色。</p>
                ) : (
                  <div className="relay-list">
                    {friendly.map((u) => {
                      const on = relay.includes(u.uid);
                      return (
                        <button
                          type="button"
                          key={u.uid}
                          className={`relay-chip ${on ? 'is-selected' : ''}`}
                          onClick={() => toggleRelay(u.uid)}
                        >
                          <span className={`relay-chip__icon relay-chip__icon--${u.color}`}>
                            {u.icon}
                          </span>
                          <span>
                            <b>{u.name}</b>
                            <small>
                              {atkOf(u)}/{defOf(u)} · {u.position === 'attack' ? '攻击' : '守备'}
                              {u.isToken ? ' · Token' : ''}
                            </small>
                          </span>
                          <i>{on ? '已选' : '选择'}</i>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            <div className="summon-block">
              <h3>
                登场角色位 <small>1–4 号位；满位时可选择交接对象所在的格子</small>
              </h3>
              <div className="slot-grid">
                {[0, 1, 2, 3].map((s) => {
                  const u = p.units[s];
                  const allowed = allowedSlots.includes(s);
                  const on = effectiveSlot === s;
                  const occupiedByRelay = !!u && relay.includes(u.uid);
                  const desc = !u ? '空位' : occupiedByRelay ? `交接：${u.name}` : `占用：${u.name}`;
                  return (
                    <button
                      type="button"
                      key={s}
                      className={`slot-btn ${on ? 'is-active' : ''}`}
                      disabled={!allowed}
                      onClick={() => setSlot(s)}
                    >
                      <b>{s + 1} 号位</b>
                      <small>{desc}</small>
                    </button>
                  );
                })}
              </div>
            </div>

            {err && <p className="summon-error">{err}</p>}
          </div>
        </div>

        <footer className="modal__foot">
          <span className="muted">登场后角色本回合处于「休止」；「速演」登场当回合不休止，但只能攻击单位或切换表示，不能直接攻击英雄。</span>
          <div className="modal__foot-btns">
            <button type="button" className="ghost-btn" onClick={onCancel}>
              取消
            </button>
            <button type="button" className="primary-btn" onClick={submit} disabled={!!err}>
              确认登场
              {relayNeed > 0
                ? `（交接 ${relay.length + safeCheerSubs}/${relayNeed}${safeCheerSubs > 0 ? ` · 喝彩素材 ${safeCheerSubs}` : ''}）`
                : ''}
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
}

// ───────────────────────── 子组件：待选弹窗 ─────────────────────────

function PendingModal({
  state,
  onPick,
}: {
  state: GameState;
  onPick: (uid: string) => void;
}) {
  const pending = state.pending;
  if (!pending || pending.kind === 'select_target') return null;
  const p = state.players[pending.player];
  const hero = HERO_MAP[p.heroId];
  if (pending.kind === 'select_option') {
    return (
      <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label={pending.prompt}>
        <div className="modal choice-modal">
          <header className="modal__head">
            <div>
              <span className="eyebrow">OPTION · {hero.name}</span>
              <h2>{pending.prompt}</h2>
            </div>
          </header>
          <div className="choice-cards">
            {pending.candidates.map((choice) => (
              <button
                type="button"
                key={choice}
                className="choice-option-btn"
                data-option-id={choice}
                onClick={() => onPick(choice)}
              >
                <b>{pending.meta?.optionLabels?.[choice] ?? choice}</b>
                {pending.meta?.optionNotes?.[choice] && <small>{pending.meta.optionNotes[choice]}</small>}
              </button>
            ))}
          </div>
          <p className="choice-note">从以上选项中选择 1 项生效。</p>
        </div>
      </div>
    );
  }
  if (pending.kind === 'select_study_mode') {
    return (
      <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label={pending.prompt}>
        <div className="modal choice-modal">
          <header className="modal__head">
            <div>
              <span className="eyebrow">STUDY PRACTICE · {hero.name}</span>
              <h2>{pending.prompt}</h2>
            </div>
          </header>
          <div className="choice-cards">
            {pending.candidates.includes('atk') && (
              <button type="button" className="choice-option-btn" onClick={() => onPick('atk')}>
                <b>直到回合结束舞台能力 +1000</b>
                <small>选择自己场上 1 个角色，本回合其舞台能力 +1000</small>
              </button>
            )}
            {pending.candidates.includes('draw') && (
              <button type="button" className="choice-option-btn" onClick={() => onPick('draw')}>
                <b>抽 1 张角色卡并 +400/+200</b>
                <small>从卡组随机将 1 张角色卡加入手牌，并使其获得 +400/+200</small>
              </button>
            )}
          </div>
          <p className="choice-note">从以上 2 个效果中选择 1 个生效。</p>
        </div>
      </div>
    );
  }
  if (pending.kind === 'select_arc_mode') {
    const atk = pending.meta?.tokenAtk ?? 0;
    const def = pending.meta?.tokenDef ?? 0;
    return (
      <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label={pending.prompt}>
        <div className="modal choice-modal">
          <header className="modal__head">
            <div>
              <span className="eyebrow">MIST ARC · {hero.name}</span>
              <h2>{pending.prompt}</h2>
            </div>
          </header>
          <div className="choice-cards">
            <button type="button" className="choice-option-btn" onClick={() => onPick('token')}>
              <b>创建替补并抽 1 张角色卡</b>
              <small>
                创建 1 个 {atk}/{def} 的「替补」（快闪、聚光，守备表示），并从卡组随机将 1 张角色卡加入手牌
              </small>
            </button>
            <button type="button" className="choice-option-btn" onClick={() => onPick('spell')}>
              <b>抽 1 张法术卡并 +1 雾气</b>
              <small>从卡组随机将 1 张法术卡加入手牌，并为对方偶像添加 1 点雾气指示物</small>
            </button>
          </div>
          <p className="choice-note">从以上 2 个效果中选择 1 个生效。</p>
        </div>
      </div>
    );
  }
  if (pending.kind === 'select_nagisa_mode') {
    return (
      <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label={pending.prompt}>
        <div className="modal choice-modal">
          <header className="modal__head">
            <div>
              <span className="eyebrow">REPAYMENT · {hero.name}</span>
              <h2>{pending.prompt}</h2>
            </div>
          </header>
          <div className="choice-cards">
            <button type="button" className="choice-option-btn" onClick={() => onPick('heal')}>
              <b>回复 500 点气场</b>
              <small>为自己回复 500 点气场（回复不超过上限 8000）</small>
            </button>
            <button type="button" className="choice-option-btn" onClick={() => onPick('draw')}>
              <b>抽 1 张牌</b>
              <small>从卡组抽 1 张牌加入手牌</small>
            </button>
          </div>
          <p className="choice-note">从以上 2 个效果中选择 1 个生效。</p>
        </div>
      </div>
    );
  }
  if (pending.kind === 'select_cook_mode') {
    return (
      <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label={pending.prompt}>
        <div className="modal choice-modal">
          <header className="modal__head">
            <div>
              <span className="eyebrow">COOK NAGISA · {hero.name}</span>
              <h2>{pending.prompt}</h2>
            </div>
          </header>
          <div className="choice-cards">
            {pending.candidates.includes('mark') && (
              <button type="button" className="choice-option-btn" onClick={() => onPick('mark')}>
                <b>为自身添加 1 枚喝彩标记</b>
                <small>「厨娘-和泉渚」获得 1 枚喝彩标记（每枚 +500 舞台能力，最多 2 枚）</small>
              </button>
            )}
            <button type="button" className="choice-option-btn" onClick={() => onPick('heal')}>
              <b>回复 800 点气场</b>
              <small>为己方偶像回复 800 点气场（可以超过上限）</small>
            </button>
          </div>
          <p className="choice-note">共选择 2 次；还可以选择 {pending.meta?.remaining ?? 0} 次。</p>
        </div>
      </div>
    );
  }
  if (pending.kind === 'select_turn_mode') {
    return (
      <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label={pending.prompt}>
        <div className="modal choice-modal">
          <header className="modal__head">
            <div>
              <span className="eyebrow">TURNING LIGHT · {hero.name}</span>
              <h2>{pending.prompt}</h2>
            </div>
          </header>
          <div className="choice-cards">
            {pending.candidates.includes('add') && (
              <button type="button" className="choice-option-btn" onClick={() => onPick('add')}>
                <b>添加 1 枚喝彩标记</b>
                <small>选择 1 个友方角色，为其添加 1 枚喝彩标记</small>
              </button>
            )}
            {pending.candidates.includes('remove') && (
              <button type="button" className="choice-option-btn" onClick={() => onPick('remove')}>
                <b>摘除标记转为喝彩指示物</b>
                <small>摘除 1 枚友方角色的喝彩标记，为「回转光流」添加 1 个喝彩指示物</small>
              </button>
            )}
          </div>
          <p className="choice-note">从以上效果中选择 1 个生效。</p>
        </div>
      </div>
    );
  }
  if (pending.kind === 'select_program') {
    const entries: { uid: string; name: string; note: string }[] = [];
    const isDestroy = pending.meta?.programOp === 'destroy_spell';
    for (const pi of [0, 1] as const) {
      const pl = state.players[pi];
      const side = pi === pending.player ? '己方' : '对方';
      for (const prog of pl.programs) {
        if (!prog || !pending.candidates.includes(prog.uid)) continue;
        entries.push({
          uid: prog.uid,
          name: CARD_MAP[prog.cardId]?.name ?? '节目法术',
          note: isDestroy
            ? `${side}节目 · 破坏并送入持有者后台`
            : `${side}节目 · 当前喝彩指示物 ${prog.cheerCounters ?? 0} 枚 → ${(prog.cheerCounters ?? 0) + 1} 枚`,
        });
      }
      if (pl.field && pending.candidates.includes(pl.field.uid)) {
        entries.push({
          uid: pl.field.uid,
          name: CARD_MAP[pl.field.cardId]?.name ?? '场地法术',
          note: isDestroy ? `${side}场地法术 · 破坏并送入持有者后台` : `${side}场地法术 · 当前喝彩指示物 ${pl.field.cheerCounters ?? 0} 枚`,
        });
      }
    }
    return (
      <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label={pending.prompt}>
        <div className="modal choice-modal">
          <header className="modal__head">
            <div>
              <span className="eyebrow">PROGRAM · {hero.name}</span>
              <h2>{pending.prompt}</h2>
            </div>
          </header>
          <div className="choice-cards">
            {entries.map((entry) => (
              <button
                type="button"
                key={entry.uid}
                className="choice-option-btn"
                onClick={() => onPick(entry.uid)}
              >
                <b>{entry.name}</b>
                <small>{entry.note}</small>
              </button>
            ))}
          </div>
          <p className="choice-note">
            {isDestroy
              ? '选择双方场上任意 1 张法术卡（节目 / 场地）并将其破坏。'
              : '每个喝彩指示物为己方场上所有角色提供 +100 舞台能力与 +100 舞台经验。'}
          </p>
        </div>
      </div>
    );
  }
  if (pending.kind === 'select_bird_fish_mode') {
    return (
      <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label={pending.prompt}>
        <div className="modal choice-modal">
          <header className="modal__head">
            <div>
              <span className="eyebrow">BIRDS & FISH · {hero.name}</span>
              <h2>{pending.prompt}</h2>
            </div>
          </header>
          <div className="choice-cards">
            <button type="button" className="choice-option-btn" onClick={() => onPick('reduce')}>
              <b>减少对方 300 点气场</b>
              <small>对方偶像气场 -300</small>
            </button>
            <button type="button" className="choice-option-btn" onClick={() => onPick('gain')}>
              <b>增加我方 300 点气场</b>
              <small>己方偶像气场 +300（可以突破上限）</small>
            </button>
          </div>
          <p className="choice-note">共选择 2 次；还可以选择 {pending.meta?.remaining ?? 0} 次。</p>
        </div>
      </div>
    );
  }
  if (pending.kind === 'select_shopping_mode') {
    return (
      <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label={pending.prompt}>
        <div className="modal choice-modal">
          <header className="modal__head">
            <div>
              <span className="eyebrow">SHOPPING STREET · {hero.name}</span>
              <h2>{pending.prompt}</h2>
            </div>
          </header>
          <div className="choice-cards">
            {pending.candidates.includes('heal') && (
              <button type="button" className="choice-option-btn" onClick={() => onPick('heal')}>
                <b>增加我方 500 点气场</b>
                <small>己方偶像气场 +500（可以超过上限）</small>
              </button>
            )}
            {pending.candidates.includes('draw') && (
              <button type="button" className="choice-option-btn" onClick={() => onPick('draw')}>
                <b>抽 1 张卡</b>
                <small>从卡组抽 1 张牌加入手牌</small>
              </button>
            )}
            {pending.candidates.includes('token') && (
              <button type="button" className="choice-option-btn" onClick={() => onPick('token')}>
                <b>创建 500/500 替身 Token</b>
                <small>在己方场上以守备表示创建 1 个 500/500 的「替身」Token</small>
              </button>
            )}
          </div>
          <p className="choice-note">
            从 3 个选项中不重复选择 2 个；还可选择 {pending.meta?.remaining ?? 0} 项。
          </p>
        </div>
      </div>
    );
  }
  if (pending.kind === 'select_sea_fog_mode') {
    return (
      <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label={pending.prompt}>
        <div className="modal choice-modal">
          <header className="modal__head">
            <div>
              <span className="eyebrow">SEA FOG · {hero.name}</span>
              <h2>{pending.prompt}</h2>
            </div>
          </header>
          <div className="choice-cards">
            <button type="button" className="choice-option-btn" onClick={() => onPick('counter')}>
              <b>为「海雾」添加 {pending.meta?.value ?? 0} 个喝彩指示物</b>
              <small>每个喝彩指示物为己方场上所有角色提供 +100 舞台能力与 +100 舞台经验</small>
            </button>
            <button type="button" className="choice-option-btn" onClick={() => onPick('fog')}>
              <b>为对方偶像添加 {pending.meta?.value ?? 0} 层雾气指示物</b>
              <small>对方偶像雾气达到 22 层时直接获得本场对局胜利</small>
            </button>
          </div>
          <p className="choice-note">等同于被退场角色登场所需的交接数。</p>
        </div>
      </div>
    );
  }
  if (pending.kind === 'select_ionize_mode') {
    const left = pending.meta?.remaining ?? 0;
    return (
      <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label={pending.prompt}>
        <div className="modal choice-modal">
          <header className="modal__head">
            <div>
              <span className="eyebrow">CURRENT IONIZE · {hero.name}</span>
              <h2>{pending.prompt}</h2>
            </div>
          </header>
          <div className="choice-cards">
            <button type="button" className="choice-option-btn" onClick={() => onPick('draw')}>
              <b>抽 1 张牌</b>
              <small>从卡组抽 1 张牌加入手牌</small>
            </button>
            <button type="button" className="choice-option-btn" onClick={() => onPick('counter')}>
              <b>为「洋流电离」添加 1 个喝彩指示物</b>
              <small>每个喝彩指示物为己方场上所有角色提供 +100 舞台能力与 +100 舞台经验</small>
            </button>
            {pending.candidates.includes('char') && (
              <button type="button" className="choice-option-btn" onClick={() => onPick('char')}>
                <b>从后台加入 1 张成员角色卡</b>
                <small>名字中带有神宫寺其方 / 天隙凛音 / 和泉渚的角色卡加入手牌</small>
              </button>
            )}
            <button type="button" className="choice-option-btn" onClick={() => onPick('reduce')}>
              <b>减少对方 400 点气场</b>
              <small>对方偶像气场 -400</small>
            </button>
          </div>
          <p className="choice-note">按己方场上休止角色数量获得选择次数；还可选择 {left} 次。</p>
        </div>
      </div>
    );
  }
  if (pending.kind === 'select_stat_buff') {
    const target = [...p.hand, ...p.backstage].find((c) => c.uid === pending.meta?.targetUid);
    const targetName = target ? CARD_MAP[target.cardId]?.name ?? '卡牌' : '卡牌';
    const resting = [...state.players[0].units, ...state.players[1].units].filter(
      (u): u is Unit => !!u && isResting(state, u),
    ).length;
    const per = pending.meta?.buffPerResting ?? 200;
    const bonus = resting * per;
    return (
      <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label={pending.prompt}>
        <div className="modal choice-modal">
          <header className="modal__head">
            <div>
              <span className="eyebrow">THUNDER ECHO · {hero.name}</span>
              <h2>{pending.prompt}</h2>
            </div>
          </header>
          <div className="choice-cards">
            <button type="button" className="choice-option-btn" onClick={() => onPick('atk')}>
              <b>舞台能力 +{bonus}</b>
              <small>使「{targetName}」登场后舞台能力永久增加 {bonus} 点</small>
            </button>
            <button type="button" className="choice-option-btn" onClick={() => onPick('def')}>
              <b>舞台经验 +{bonus}</b>
              <small>使「{targetName}」登场后舞台经验永久增加 {bonus} 点</small>
            </button>
          </div>
          <p className="choice-note">
            场上休止角色 {resting} 个 × {per} = +{bonus}；加成会保留在加入手牌的「{targetName}」上，于登场时生效。
          </p>
        </div>
      </div>
    );
  }
  if (pending.kind === 'discover') {
    const defs = pending.candidates
      .map((id) => CARD_MAP[id])
      .filter((d): d is NonNullable<typeof d> => !!d);
    return (
      <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label={pending.prompt}>
        <div className="modal choice-modal choice-modal--discover">
          <header className="modal__head">
            <div>
              <span className="eyebrow">DISCOVER · {hero.name}</span>
              <h2>{pending.prompt}</h2>
            </div>
          </header>
          <div className="choice-cards">
            {defs.map((def) => {
              const view = cardToView(def);
              return (
                <button
                  key={def.id}
                  type="button"
                  className="choice-card"
                  data-discover-card={def.id}
                  onClick={() => onPick(def.id)}
                >
                  <CardFace view={view} />
                  <span className="choice-card__cta">选择「{view.name}」</span>
                </button>
              );
            })}
          </div>
          <p className="choice-note">
            {pending.meta?.discoverPool === 'akaneBlueInstant'
              ? '从最多 3 张「苍色通用或其他苍系角色的即兴法术」中选择 1 张加入手牌，并将它的 4 张复制洗入牌库（发现不取自卡组）。'
              : pending.meta?.discoverPool === 'akaneUsedInstant'
                ? '从最多 3 张本局对战中你使用过的其他即兴法术中选择 1 张，将其复制分别置入你的手牌、牌库和后台。'
                : pending.meta?.discoverPool === 'neutralSpell'
                  ? '从最多 3 张中立通用法术卡（不含角色与带组合标记的卡）中选择 1 张加入手牌（发现不取自卡组）。'
                  : '从最多 3 张任意蓝色法术牌中选择 1 张加入手牌（发现不取自卡组）。'}
          </p>
        </div>
      </div>
    );
  }
  if (pending.kind === 'select_hand_discard') {
    const cards = p.hand.filter((c) => pending.candidates.includes(c.uid));
    return (
      <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label={pending.prompt}>
        <div className="modal choice-modal">
          <header className="modal__head">
            <div>
              <span className="eyebrow">DISCARD · {hero.name}</span>
              <h2>{pending.prompt}</h2>
            </div>
          </header>
          <div className="choice-cards">
            {cards.map((card) => {
              const view = cardView(card);
              if (!view) return null;
              return (
                <button
                  type="button"
                  key={card.uid}
                  className="choice-card"
                  onClick={() => onPick(card.uid)}
                >
                  <CardFace view={view} />
                  <span className="choice-card__cta">弃置「{view.name}」</span>
                </button>
              );
            })}
          </div>
          <p className="choice-note">选择 1 张手牌弃置（进入后台）。</p>
        </div>
      </div>
    );
  }
  if (pending.kind === 'select_pay_tier') {
    return (
      <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label={pending.prompt}>
        <div className="modal choice-modal">
          <header className="modal__head">
            <div>
              <span className="eyebrow">MOON SHADOW · {hero.name}</span>
              <h2>{pending.prompt}</h2>
            </div>
          </header>
          <div className="choice-cards">
            {pending.candidates.map((v) => (
              <button
                key={v}
                type="button"
                className="choice-option-btn"
                onClick={() => onPick(v)}
              >
                <b>支付 {v} 点气场</b>
                <small>这张卡的舞台能力与舞台经验上升 {v} 点{Number(v) >= p.aura - MAX_AURA / 2 && p.aura - Number(v) < MAX_AURA / 2 ? '；支付后进入垂危' : ''}</small>
              </button>
            ))}
          </div>
          <p className="choice-note">
            当前气场 {p.aura} / {MAX_AURA}；支付后己方气场不足上限的一半（{MAX_AURA / 2}）时触发「垂危：这张卡获得迷人」。
          </p>
        </div>
      </div>
    );
  }
  if (pending.kind === 'select_akane_skill') {
    return (
      <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label={pending.prompt}>
        <div className="modal choice-modal">
          <header className="modal__head">
            <div>
              <span className="eyebrow">CHOOSE · {hero.name}</span>
              <h2>{pending.prompt}</h2>
            </div>
          </header>
          <div className="choice-cards">
            <button type="button" className="choice-option-btn" onClick={() => onPick('atk')}>
              <b>全队舞台能力 +200</b>
              <small>自己场上的所有角色获得 200 点舞台能力（永久）</small>
            </button>
            <button type="button" className="choice-option-btn" onClick={() => onPick('def')}>
              <b>全队舞台经验 +200</b>
              <small>自己场上的所有角色获得 200 点舞台经验（永久）</small>
            </button>
          </div>
          <p className="choice-note">「抉择」：从以上 2 个效果中选择 1 个生效。</p>
        </div>
      </div>
    );
  }
  let cards: CardInstance[] = [];
  if (pending.kind === 'pick_top2') {
    cards = pending.meta?.topCards ?? [];
  } else if (pending.kind === 'select_deck') {
    cards = p.deck.filter((c) => pending.candidates.includes(c.uid));
  } else if (pending.kind === 'select_fog_card' || pending.kind === 'select_zone_card') {
    cards = [...p.deck, ...p.backstage].filter((c) => pending.candidates.includes(c.uid));
  } else {
    cards = p.backstage.filter((c) => pending.candidates.includes(c.uid));
  }
  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label={pending.prompt}>
      <div className={`modal choice-modal ${pending.kind === 'select_deck' || pending.kind === 'select_fog_card' || pending.kind === 'select_zone_card' ? 'choice-modal--deck' : ''}`}>
        <header className="modal__head">
          <div>
            <span className="eyebrow">
              {pending.kind === 'pick_top2' ? 'TUNING' : pending.kind === 'select_deck' || pending.kind === 'select_fog_card' || pending.kind === 'select_zone_card' ? 'SEARCH' : 'BACKSTAGE'} · {hero.name}
            </span>
            <h2>{pending.prompt}</h2>
          </div>
        </header>
        <div className="choice-cards">
          {cards.map((card) => {
            const view = cardView(card);
            if (!view) return null;
            return (
              <button
                type="button"
                key={card.uid}
                className="choice-card"
                onClick={() => onPick(card.uid)}
              >
                <CardFace view={view} />
                <span className="choice-card__cta">选择这张</span>
              </button>
            );
          })}
        </div>
        <p className="choice-note">
          {pending.kind === 'pick_top2'
            ? '选中 1 张加入手牌，另 1 张会置于牌库底。'
            : pending.kind === 'select_deck'
              ? pending.meta?.searchProgramOrField
                ? '从卡组中选中 1 张节目或场地法术卡加入手牌。'
                : '从卡组中选中 1 张符合条件的卡牌加入手牌。'
              : pending.kind === 'select_fog_card'
                ? '从卡组或后台中选中 1 张记述有「雾气指示物」的卡加入手牌。'
                : pending.kind === 'select_zone_card'
                  ? pending.meta?.zoneStage === 'character'
                    ? '从卡组或后台中选中 1 张角色卡加入手牌；随后再选择 1 张法术卡。'
                    : '从卡组或后台中选中 1 张法术卡加入手牌。'
                  : pending.kind === 'select_ionize_char'
                    ? '从后台中选中 1 张 unsettled weather 成员角色卡加入手牌。'
                    : '选中 1 张角色卡加入手牌。'}
        </p>
      </div>
    </div>
  );
}

// ───────────────────────── 子组件：终局 ─────────────────────────

function GameOverModal({
  state,
  onRematch,
  onExit,
  canRematch = true,
}: {
  state: GameState;
  onRematch: () => void;
  onExit: () => void;
  canRematch?: boolean;
}) {
  const winner = state.winner;
  if (winner === null) return null;
  const loser = other(winner);
  const winnerHero = heroOf(state, winner);
  const loserHero = heroOf(state, loser);
  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="对局结束">
      <div className={`modal gameover-modal gameover-modal--${winnerHero.color}`}>
        <span className="eyebrow">ENCORE! · STAGE CLEAR</span>
        <div className="gameover-icon">✦</div>
        <h2>熄灯！</h2>
        <p className="gameover-winner">
          {PLAYER_LABEL[winner]}「{winnerHero.name}」获得胜利
        </p>
        <div className="gameover-score">
          <div>
            <small>胜者</small>
            <b>{winnerHero.name}</b>
            <span>气场 {state.players[winner].aura} / {MAX_AURA}</span>
          </div>
          <i>VS</i>
          <div>
            <small>败者</small>
            <b>{loserHero.name}</b>
            <span>气场 {state.players[loser].aura} / {MAX_AURA}</span>
          </div>
        </div>
        <p className="gameover-sub">共演结束于第 {state.turnNumber} 回合</p>
        <div className="gameover-actions">
          {canRematch && (
            <button type="button" className="primary-btn" onClick={onRematch}>
              再演一场（同阵容）
            </button>
          )}
          <button type="button" className="ghost-btn" onClick={onExit}>
            返回大厅
          </button>
        </div>
      </div>
    </div>
  );
}

// ───────────────────────── 主组件：GameScreen ─────────────────────────

export function GameScreen({
  heroIds,
  deckLists,
  seed,
  settings,
  onRematch,
  onExit,
  onOpenRules,
  externalState,
  viewSeat,
  humanSeat,
  aiSeat,
  spectator = false,
  onAction,
  canRematch,
  hud,
}: {
  heroIds: [string, string];
  deckLists: [string[], string[]];
  seed: number;
  settings: GameSettings;
  onRematch: () => void;
  onExit: () => void;
  onOpenRules: () => void;
  externalState?: GameState;
  viewSeat?: 0 | 1;
  humanSeat?: 0 | 1;
  aiSeat?: 0 | 1;
  spectator?: boolean;
  onAction?: (action: GameAction) => boolean;
  canRematch?: boolean;
  hud?: ReactNode;
}) {
  const [localState, setLocalState] = useState<GameState>(
    () => externalState ?? createGame(heroIds, seed, deckLists),
  );
  const state = externalState ?? localState;
  const [toast, setToast] = useState<string | null>(null);
  const [inspect, setInspect] = useState<InspectInfo | null>(null);
  const [detailView, setDetailView] = useState<CardView | null>(null);
  const [detailNote, setDetailNote] = useState<string | null>(null);
  const [backstageSeat, setBackstageSeat] = useState<0 | 1 | null>(null);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [attackMode, setAttackMode] = useState<string | null>(null);
  const [summonDraft, setSummonDraft] = useState<string | null>(null);
  // ── 演出状态（纯表现层，不影响规则） ──
  const [enterUids, setEnterUids] = useState<Record<string, true>>({});
  const [ghosts, setGhosts] = useState<Record<string, Unit>>({});
  const [hitUid, setHitUid] = useState<string | null>(null);
  const [lungeUid, setLungeUid] = useState<string | null>(null);
  const [heroHit, setHeroHit] = useState<0 | 1 | null>(null);
  const [popups, setPopups] = useState<HeroPopup[]>([]);
  const [sweep, setSweep] = useState<TurnSweep | null>(null);
  const prevStateRef = useRef<GameState | null>(null);
  const fxIdRef = useRef(1);
  const fxTimers = useRef<number[]>([]);
  const toastTimer = useRef<number | null>(null);
  const endedRef = useRef(false);

  const later = (fn: () => void, ms: number) => {
    const id = window.setTimeout(fn, ms);
    fxTimers.current.push(id);
    return id;
  };

  useEffect(() => {
    return () => {
      if (toastTimer.current) window.clearTimeout(toastTimer.current);
      for (const id of fxTimers.current) window.clearTimeout(id);
      fxTimers.current = [];
    };
  }, []);

  // 状态差分 → 登场 / 退场 / 气场飘字 / 回合横幅
  useEffect(() => {
    const prev = prevStateRef.current;
    prevStateRef.current = state;
    if (!prev) return;
    const diff = diffStates(prev, state);
    if (diff.aura.length === 0 && diff.units.length === 0 && !diff.turnChanged) return;

    if (diff.aura.length > 0) {
      const added: HeroPopup[] = diff.aura.map((a) => ({
        id: fxIdRef.current++,
        player: a.player,
        text: a.delta < 0 ? `${a.delta}` : `+${a.delta}`,
        tone: a.delta < 0 ? 'damage' : 'heal',
      }));
      setPopups((old) => [...old, ...added]);
      const ids = new Set(added.map((p) => p.id));
      later(() => setPopups((old) => old.filter((p) => !ids.has(p.id))), 1300);
      const hurt = diff.aura.filter((a) => a.delta < 0).map((a) => a.player);
      if (hurt.length > 0) {
        setHeroHit(hurt[0]);
        playSfx('hit');
        later(() => setHeroHit(null), 520);
      } else {
        playSfx('heal');
      }
    }

    if (diff.units.length > 0) {
      const entering: Record<string, true> = {};
      const leaving: Record<string, Unit> = {};
      for (const ch of diff.units) {
        if (ch.after) entering[ch.after.uid] = true;
        if (ch.before) leaving[slotKey(ch.player, ch.slot)] = ch.before;
      }
      if (Object.keys(entering).length > 0) {
        setEnterUids((old) => ({ ...old, ...entering }));
        const uids = Object.keys(entering);
        later(() => {
          setEnterUids((old) => {
            const next = { ...old };
            for (const uid of uids) delete next[uid];
            return next;
          });
        }, 620);
      }
      if (Object.keys(leaving).length > 0) {
        setGhosts((old) => ({ ...old, ...leaving }));
        playSfx('destroy');
        const keys = Object.keys(leaving);
        later(() => {
          setGhosts((old) => {
            const next = { ...old };
            for (const k of keys) delete next[k];
            return next;
          });
        }, 700);
      }
    }

    if (diff.turnChanged && state.phase === 'playing') {
      const hero = HERO_MAP[state.players[state.active].heroId];
      setSweep({
        id: fxIdRef.current++,
        title: `第 ${state.turnNumber} 回合`,
        sub: `${PLAYER_LABEL[state.active]} · ${hero.name}`,
      });
      later(() => setSweep(null), 1500);
    }
  }, [state]);

  // 回合、阶段、待选变化时，取消临时的攻击 / 登场面板状态
  useEffect(() => {
    setAttackMode(null);
    setSummonDraft(null);
    setConfirmEnd(false);
  }, [state.active, state.turnNumber, state.phase, state.pending]);

  useEffect(() => {
    if (state.phase === 'ended' && !endedRef.current) {
      endedRef.current = true;
      playSfx('victory');
    }
  }, [state.phase]);

  const notify = (msg: string) => {
    setToast(msg);
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 2800);
  };

  const act = (action: GameAction): boolean => {
    if (onAction) {
      switch (action.type) {
        case 'SUMMON':
          playSfx('summon');
          break;
        case 'CAST_SPELL':
        case 'ACTIVATE':
        case 'USE_HERO_SKILL':
          playSfx('cast');
          break;
        case 'DECLARE_ATTACK':
          playSfx('attack');
          setLungeUid(action.attackerUid);
          later(() => setLungeUid(null), 420);
          if (action.targetUid) {
            setHitUid(action.targetUid);
            later(() => setHitUid(null), 480);
          }
          break;
        case 'END_TURN':
          playSfx('turn');
          break;
        case 'MULLIGAN':
          playSfx('confirm');
          break;
        default:
          break;
      }
      return onAction(action);
    }
    const res = applyAction(state, action);
    if (!res.ok) {
      notify(res.error);
      playSfx('cancel');
      return false;
    }
    setLocalState(res.state);
    switch (action.type) {
      case 'SUMMON':
        playSfx('summon');
        break;
      case 'CAST_SPELL':
      case 'ACTIVATE':
      case 'USE_HERO_SKILL':
        playSfx('cast');
        break;
      case 'DECLARE_ATTACK':
        playSfx('attack');
        // 攻击演出：攻击方向上突进，目标抖动（英雄则由气场飘字 + 受击抖动表现）
        setLungeUid(action.attackerUid);
        later(() => setLungeUid(null), 420);
        if (action.targetUid) {
          setHitUid(action.targetUid);
          later(() => setHitUid(null), 480);
        }
        break;
      case 'END_TURN':
        playSfx('turn');
        break;
      case 'MULLIGAN':
        playSfx('confirm');
        break;
      default:
        break;
    }
    return true;
  };

  const viewerSeat: 0 | 1 = viewSeat ?? humanSeat ?? state.active;
  const aiThinking = aiSeat !== undefined && !externalState && isDuelAiTurn(state, aiSeat);
  const aiFailRef = useRef(0);

  useEffect(() => {
    if (aiSeat === undefined || externalState) return;
    if (!isDuelAiTurn(state, aiSeat)) return;
    const timer = window.setTimeout(() => {
      const action = chooseDuelAiAction(state, aiSeat);
      if (!action) return;
      const ok = act(action);
      if (ok) {
        aiFailRef.current = 0;
        return;
      }
      aiFailRef.current += 1;
      if (aiFailRef.current >= 3) {
        aiFailRef.current = 0;
        act({ type: 'END_TURN' });
      }
    }, 700);
    return () => window.clearTimeout(timer);
  }, [state, aiSeat, externalState]);

  const mulliganInfo = getMulliganInfo(state);
  const hotseatMulligan =
    !externalState && humanSeat === undefined && aiSeat === undefined;
  const myMulligan =
    mulliganInfo && !spectator && (hotseatMulligan || mulliganInfo.player === viewerSeat);

  // ───────── 调度阶段 ─────────
  if (state.phase === 'mulligan') {
    return (
      <div className="game-root">
        <TopBar state={state} onOpenRules={onOpenRules} onExit={onExit} />
        {hud}
        <div className="mulligan-stage">
          <div className="mulligan-stage__logo">✦</div>
          <p>{myMulligan ? '开场调度中……' : spectator ? '观战中 · 等待双方调度……' : aiThinking ? 'AI 对手正在调度……' : '等待对手调度……'}</p>
        </div>
        {myMulligan && mulliganInfo && (
          <MulliganModal
            key={mulliganInfo.stepIndex}
            state={state}
            info={mulliganInfo}
            onConfirm={(uids) => act({ type: 'MULLIGAN', cardUids: uids })}
          />
        )}
        {toast && <div className="toast">{toast}</div>}
      </div>
    );
  }

  const me = viewerSeat;
  const isMyTurn = state.active === me;
  const foe = other(me);
  const myP = state.players[me];
  const foeP = state.players[foe];
  const myHero = HERO_MAP[myP.heroId];
  const canAct = state.phase === 'playing' && !state.pending && isMyTurn && !spectator;
  const pendingTargets =
    state.pending?.kind === 'select_target' ? new Set(state.pending.candidates) : null;
  const attackTargets = attackMode ? getAttackTargets(state, attackMode) : null;
  const heroTargetable = !!attackMode && !!attackTargets?.hero;

  const skillError = getHeroSkillError(state);
  const endTurnError = getEndTurnError(state);
  const summonCard = summonDraft ? myP.hand.find((c) => c.uid === summonDraft) ?? null : null;

  // ───────── 交互处理 ─────────

  const handleHandClick = (card: CardInstance) => {
    if (state.phase !== 'playing') return;
    if (!isMyTurn || spectator) {
      notify('还没轮到你行动');
      return;
    }
    if (state.pending) {
      notify('请先完成当前效果的选择');
      return;
    }
    const def = CARD_MAP[card.cardId];
    if (!def) return;
    setAttackMode(null);

    if (def.type === 'character') {
      const err = canSummonQuick(state, card.uid);
      if (err) {
        notify(err);
        return;
      }
      setSummonDraft(card.uid);
      return;
    }

    if (def.type === 'program') {
      const slot = myP.programs.findIndex((s) => s === null);
      if (slot < 0) {
        notify(`法术位已满（${PROGRAM_SLOTS} 格），无法施放节目`);
        return;
      }
      act({ type: 'CAST_SPELL', handUid: card.uid, slot });
      return;
    }

    const err = getSpellCastError(state, card.uid);
    if (err) {
      notify(err);
      return;
    }
    act({ type: 'CAST_SPELL', handUid: card.uid });
  };

  const startAttack = (uid: string) => {
    if (!canAct) {
      if (state.pending) notify('请先完成当前效果的选择');
      return;
    }
    const err = getAttackerError(state, uid);
    if (err) {
      notify(err);
      return;
    }
    setAttackMode((prev) => (prev === uid ? null : uid));
  };

  const switchUnit = (uid: string) => {
    const err = getChangePositionError(state, uid);
    if (err) {
      notify(err);
      return;
    }
    setAttackMode(null);
    act({ type: 'CHANGE_POSITION', unitUid: uid });
  };

  const handleUnitClick = (unit: Unit, isMine: boolean) => {
    if (state.pending?.kind === 'select_target') {
      if (pendingTargets?.has(unit.uid)) {
        setAttackMode(null);
        act({ type: 'RESOLVE_PENDING', uid: unit.uid });
      }
      return;
    }
    if (attackMode && attackTargets) {
      if (unit.uid === attackMode) {
        setAttackMode(null);
        return;
      }
      if (!isMine && attackTargets.unitUids.includes(unit.uid)) {
        const ok = act({ type: 'DECLARE_ATTACK', attackerUid: attackMode, targetUid: unit.uid });
        if (ok) setAttackMode(null);
      }
      return;
    }
    if (isMine && canAct && getAttackerError(state, unit.uid) === null) {
      setAttackMode(unit.uid);
    }
  };

  const handleFoeHeroClick = () => {
    if (!attackMode || !attackTargets?.hero) return;
    const ok = act({ type: 'DECLARE_ATTACK', attackerUid: attackMode, targetHero: true });
    if (ok) setAttackMode(null);
  };

  const useSkill = () => {
    if (skillError) {
      notify(skillError);
      return;
    }
    setAttackMode(null);
    act({ type: 'USE_HERO_SKILL' });
  };

  const activateCard = (uid: string) => {
    const err = getActivateError(state, uid);
    if (err) {
      notify(err);
      return;
    }
    setAttackMode(null);
    setSummonDraft(null);
    act({ type: 'ACTIVATE', sourceUid: uid });
  };

  const performEndTurn = () => {
    setConfirmEnd(false);
    setAttackMode(null);
    setSummonDraft(null);
    act({ type: 'END_TURN' });
  };

  const endTurn = () => {
    if (endTurnError) {
      notify(endTurnError);
      playSfx('cancel');
      return;
    }
    if (settings.confirmEndTurn) {
      setConfirmEnd(true);
      return;
    }
    performEndTurn();
  };

  const confirmSummon = (action: Extract<GameAction, { type: 'SUMMON' }>): boolean => {
    const ok = act(action);
    if (ok) {
      setSummonDraft(null);
      setAttackMode(null);
    }
    return ok;
  };

  const getHandInspect = (card: CardInstance): InspectInfo | null => {
    const view = cardView(card);
    const def = CARD_MAP[card.cardId];
    if (!view || !def) return null;
    const tags = [COLOR_META[def.color].label, TYPE_LABEL[def.type], def.rarity, scopeLabel(def)];
    if (def.key) tags.push('KEY 主役');
    let note: string;
    if (state.phase !== 'playing') note = '对局已结束。';
    else if (state.pending) note = '先处理当前的效果选择，再使用这张卡。';
    else if (def.type === 'character') {
      const err = canSummonQuick(state, card.uid);
      note = err ? `当前不可用：${err}` : '点击打开登场面板（攻击 / 守备表示、角色位、交接）。';
    } else {
      const err = getSpellCastError(state, card.uid);
      note = err ? `当前不可用：${err}` : '点击使用。';
    }
    return { view, tags, note };
  };

  const inspectHandCard = (card: CardInstance) => {
    const info = getHandInspect(card);
    if (info) setInspect(info);
  };

  const inspectFieldCard = (card: CardInstance) => {
    const view = cardView(card);
    const def = CARD_MAP[card.cardId];
    if (!view || !def) return;
    const tags = [COLOR_META[def.color].label, TYPE_LABEL[def.type], scopeLabel(def)];
    if (def.rarity) tags.push(`${def.rarity}${def.key ? ' · KEY' : ''}`);
    setInspect({ view, tags });
  };

  const openHandDetail = (card: CardInstance) => {
    const info = getHandInspect(card);
    if (!info) return;
    setInspect(info);
    setDetailView(info.view);
    setDetailNote(info.note ?? null);
  };

  const openFieldDetail = (card: CardInstance) => {
    const view = cardView(card);
    if (!view) return;
    setDetailView(view);
    setDetailNote(null);
  };

  const openUnitDetail = (unit: Unit) => {
    setDetailView(unitView(unit));
    setDetailNote(
      unit.isToken
        ? '衍生角色：离场或离开场上时直接消失，不进入后台（非破坏）。'
        : null,
    );
  };

  const inspectUnit = (unit: Unit) => {
    const tags = [COLOR_META[unit.color].label, unit.isToken ? '衍生角色' : '角色'];
    if (unit.isKey) tags.push('KEY 主役');
    tags.push(unit.position === 'attack' ? '攻击表示' : '守备表示');
    if (isResting(state, unit)) tags.push('休止');
    if (unit.marks > 0) tags.push(`喝彩标记 ${unit.marks}/${maxMarksOf(unit.cardId)}`);
    if (unit.keywords.includes('spotlight')) tags.push('聚光');
    if (unit.keywords.includes('haste')) tags.push('速演');
    if (unit.keywords.includes('charm')) tags.push('迷人');
    if (unit.keywords.includes('flash')) tags.push('快闪');
    let note = '';
    if (unit.owner === state.active && state.phase === 'playing' && !state.pending) {
      if (getAttackerError(state, unit.uid) === null) {
        note = '本回合可攻击：点击「攻击」或角色卡，再选择高亮目标。';
      } else if (getChangePositionError(state, unit.uid) === null) {
        note = '本回合可以切换表示形式（每回合 1 次；切换后仍可攻击，但不能切回）。';
      }
    }
    setInspect({ view: unitView(unit), tags, note });
  };

  const handCount = myP.hand.length;
  const handOverlap =
    handCount <= 4
      ? 8
      : handCount === 5
        ? -8
        : handCount === 6
          ? -22
          : handCount === 7
            ? -34
            : handCount === 8
              ? -44
              : -52;

  // ───────── 渲染 ─────────

  return (
    <div className="game-root">
      <TopBar state={state} onOpenRules={onOpenRules} onExit={onExit} />
      {hud}
      {aiThinking && (
        <div className="ai-thinking" role="status">
          <span className="ai-thinking__dot" />
          AI 对手思考中…
        </div>
      )}

      <div className="game-grid">
        <LogPanel entries={state.log} />

        <main className="arena" aria-label="共演战场">
          <div className="arena-corner arena-corner--foe">
            <HeroMiniBar
              state={state}
              seat={foe}
              targetable={heroTargetable}
              hit={heroHit === foe}
              popups={popups.filter((p) => p.player === foe)}
              onClick={handleFoeHeroClick}
            />
          </div>

          <div className="program-row program-row--foe" aria-label="对手法术位">
            {foeP.programs.map((card, i) => (
              <MiniSlot
                key={i}
                card={card}
                label={`对手节目位 ${i + 1}`}
                variant="program"
                onInspectCard={inspectFieldCard}
                onLeave={() => setInspect(null)}
                onOpenDetail={openFieldDetail}
              />
            ))}
          </div>

          <div className="unit-row" aria-label="对手角色位">
            <div className="field-anchor field-anchor--foe">
              <MiniSlot
                card={foeP.field}
                label="对手场地"
                variant="field"
                onInspectCard={inspectFieldCard}
                onLeave={() => setInspect(null)}
                onOpenDetail={openFieldDetail}
                activate={
                  foeP.field && foeP.field.cardId === 'purple_mystery_duel_stage'
                    ? {
                        error: getActivateError(state, foeP.field.uid),
                        onClick: () => {
                          if (foeP.field) activateCard(foeP.field.uid);
                        },
                      }
                    : undefined
                }
              />
              <BackstageSlot
                count={foeP.backstage.length}
                label="对手后台"
                onClick={() => setBackstageSeat(foe)}
              />
            </div>
            {Array.from({ length: 4 }).map((_, i) => {
              const unit = foeP.units[i];
              if (!unit) {
                return (
                  <EmptyUnitSlot
                    key={`foe-empty-${i}`}
                    label={`角色位 ${i + 1}`}
                    ghost={ghosts[slotKey(foe, i)] ?? null}
                  />
                );
              }
              const isPendingTarget = pendingTargets?.has(unit.uid) ?? false;
              const isAttackTarget =
                !!attackMode && !!attackTargets?.unitUids.includes(unit.uid);
              return (
                <UnitCard
                  key={unit.uid}
                  unit={unit}
                  state={state}
                  isMine={false}
                  canAct={canAct}
                  targetable={isPendingTarget || isAttackTarget}
                  attacking={false}
                  entering={!!enterUids[unit.uid]}
                  hit={hitUid === unit.uid}
                  onCardClick={handleUnitClick}
                  onAttackClick={startAttack}
                  onSwitchClick={switchUnit}
                  onActivateClick={activateCard}
                  onInspectUnit={inspectUnit}
                  onLeave={() => setInspect(null)}
                  onOpenDetail={openUnitDetail}
                />
              );
            })}
          </div>

          <div className="centerline" aria-label="中线">
            <div className="centerline__bar">
              <span>◆</span>
              <em>中 线</em>
              <span>◆</span>
            </div>
          </div>

          <div className="unit-row" aria-label="我方角色位">
            <div className="field-anchor field-anchor--mine">
              <MiniSlot
                card={myP.field}
                label="我方场地"
                variant="field"
                onInspectCard={inspectFieldCard}
                onLeave={() => setInspect(null)}
                onOpenDetail={openFieldDetail}
                activate={
                  myP.field && CARD_MAP[myP.field.cardId]?.activate
                    ? {
                        error: getActivateError(state, myP.field.uid),
                        onClick: () => {
                          if (myP.field) activateCard(myP.field.uid);
                        },
                      }
                    : undefined
                }
              />
              <BackstageSlot
                count={myP.backstage.length}
                label="我方后台"
                onClick={() => setBackstageSeat(me)}
              />
            </div>
            {Array.from({ length: 4 }).map((_, i) => {
              const unit = myP.units[i];
              if (!unit) {
                return (
                  <EmptyUnitSlot
                    key={`my-empty-${i}`}
                    label={`角色位 ${i + 1}`}
                    ghost={ghosts[slotKey(me, i)] ?? null}
                  />
                );
              }
              const isPendingTarget = pendingTargets?.has(unit.uid) ?? false;
              return (
                <UnitCard
                  key={unit.uid}
                  unit={unit}
                  state={state}
                  isMine
                  canAct={canAct}
                  targetable={isPendingTarget}
                  attacking={attackMode === unit.uid}
                  entering={!!enterUids[unit.uid]}
                  hit={hitUid === unit.uid}
                  lunging={lungeUid === unit.uid}
                  onCardClick={handleUnitClick}
                  onAttackClick={startAttack}
                  onSwitchClick={switchUnit}
                  onActivateClick={activateCard}
                  onInspectUnit={inspectUnit}
                  onLeave={() => setInspect(null)}
                  onOpenDetail={openUnitDetail}
                />
              );
            })}
          </div>

          <div className="program-row program-row--mine" aria-label="我方法术位">
            {myP.programs.map((card, i) => (
              <MiniSlot
                key={i}
                card={card}
                label={`我方节目位 ${i + 1}`}
                variant="program"
                onInspectCard={inspectFieldCard}
                onLeave={() => setInspect(null)}
                onOpenDetail={openFieldDetail}
                activate={
                  card && CARD_MAP[card.cardId]?.activate
                    ? {
                        error: getActivateError(state, card.uid),
                        onClick: () => {
                          if (card) activateCard(card.uid);
                        },
                      }
                    : undefined
                }
              />
            ))}
          </div>

          <div className="hand-row">
            <div className="arena-corner arena-corner--mine">
              <HeroMiniBar
                state={state}
                seat={me}
                hit={heroHit === me}
                popups={popups.filter((p) => p.player === me)}
              />
            </div>

            <div className="hand-wrap">
              <div className="hand-label">
                <span>手牌</span>
                <small>
                  {handCount} / 9 · 点击使用 / 悬停查看 / ⓘ 详情
                </small>
              </div>
              {spectator ? (
                <div className="hand-empty">观战中 · 双方手牌不可见</div>
              ) : handCount === 0 ? (
                <div className="hand-empty">没有手牌了……结束回合，把舞台交给对手。</div>
              ) : (
                <div className="hand">
                  {myP.hand.map((card, idx) => {
                    const view = cardView(card);
                    const def = CARD_MAP[card.cardId];
                    if (!view || !def) return null;
                    const playable =
                      state.phase === 'playing' &&
                      !state.pending &&
                      isMyTurn &&
                      !spectator &&
                      (def.type === 'character'
                        ? canSummonQuick(state, card.uid) === null
                        : getSpellCastError(state, card.uid) === null);
                    return (
                      <div
                        key={card.uid}
                        className="hand-slot"
                        style={{
                          marginLeft: idx === 0 ? 0 : handOverlap,
                          zIndex: idx + 1,
                        }}
                      >
                        <button
                          type="button"
                          className={`hand-card ${playable ? 'is-playable' : 'is-disabled'}`}
                          onClick={() => handleHandClick(card)}
                          onMouseEnter={() => inspectHandCard(card)}
                          onMouseLeave={() => setInspect(null)}
                          onContextMenu={(e) => {
                            e.preventDefault();
                            openHandDetail(card);
                          }}
                          aria-label={`使用 ${view.name}`}
                        >
                          <CardFace view={view} />
                        </button>
                        <button
                          type="button"
                          className="hand-info-btn"
                          data-card-info={card.cardId}
                          aria-label={`查看 ${view.name} 详情`}
                          title="查看详细信息"
                          onClick={(e) => {
                            e.stopPropagation();
                            openHandDetail(card);
                          }}
                        >
                          i
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {sweep && (
            <div key={sweep.id} className="turn-sweep" aria-hidden="true">
              <div className="turn-sweep__inner">
                <small>STAGE TURN</small>
                <strong>{sweep.title}</strong>
                <span>{sweep.sub}</span>
              </div>
            </div>
          )}
        </main>

        <aside className="side-panel side-panel--right">
          <section className="panel command-panel">
            <header className="panel-head">
              <h3>演出指挥</h3>
              <span className="panel-sub">COMMAND</span>
            </header>

            <div className="status-row">
              <span>常规登场</span>
              <b className={myP.normalSummonUsed ? 'is-used' : 'is-ready'}>
                {myP.normalSummonUsed ? '已使用' : '可用 1 次'}
              </b>
            </div>
            <div className="status-row">
              <span>英雄技能</span>
              <b className={myHero.passiveSkill ? 'is-passive' : skillError ? 'is-used' : 'is-ready'}>
                {myHero.passiveSkill ? '被动 · 回合结束触发' : myP.heroSkillUsed ? '已使用' : skillError ? '当前不可用' : '可用'}
              </b>
            </div>

            <button
              type="button"
              className={`skill-btn ${myHero.passiveSkill ? 'is-passive' : skillError ? 'is-disabled' : ''}`}
              onClick={myHero.passiveSkill ? undefined : useSkill}
              disabled={!!myHero.passiveSkill}
              title={myHero.passiveSkill ? '被动技能：在你的回合结束时自动发动' : undefined}
            >
              <span className={`skill-btn__icon skill-btn__icon--${myHero.color}`}>
                {myHero.icon}
              </span>
              <span className="skill-btn__body">
                <b>{myHero.skillName}</b>
                <small>{myHero.skillText}</small>
              </span>
            </button>

            <button
              type="button"
              className={`end-turn-btn ${endTurnError ? 'is-disabled' : ''}`}
              onClick={endTurn}
            >
              结束回合 <span><Icon name="arrow-right" size={11} /> 交给{PLAYER_LABEL[foe]}</span>
            </button>
          </section>

          <section className="panel detail-panel">
            <header className="panel-head">
              <h3>卡牌详情</h3>
              <span className="panel-sub">DETAIL</span>
            </header>
            {inspect ? (
              <div className="inspect">
                <div className="inspect__card">
                  <CardFace view={inspect.view} />
                </div>
                <div className="inspect__tags">
                  {Array.from(new Set(inspect.tags)).map((t) => (
                    <span key={t}>{t}</span>
                  ))}
                </div>
                {isCharacterView(inspect.view) && (
                  <div className="inspect__stats">
                    <span>
                      舞台能力 <b>{inspect.view.atk ?? 0}</b>
                    </span>
                    <span>
                      舞台经验 <b>{inspect.view.def ?? 0}</b>
                    </span>
                  </div>
                )}
                <p className="inspect__text">{inspect.view.text}</p>
                {inspect.view.flavor && <p className="inspect__flavor">“{inspect.view.flavor}”</p>}
                {inspect.note && <p className="inspect__note">{inspect.note}</p>}
                <button
                  type="button"
                  className="ghost-btn small inspect__detail-btn"
                  onClick={() => {
                    setDetailView(inspect.view);
                    setDetailNote(inspect.note ?? null);
                  }}
                >
                  ⓘ 查看完整详情
                </button>
              </div>
            ) : (
              <div className="hints">
                <p>
                  <b>使用手牌：</b>点击手牌。角色卡会打开登场面板；法术与场地直接发动，有目标时点击场上高亮角色。
                </p>
                <p>
                  <b>攻击：</b>点角色下方「攻击」或直接点可行动角色，再点高亮目标 / 对手英雄。
                </p>
                <p>
                  <b>切换：</b>点「切换」可切换攻击 / 守备表示；已攻击过的角色本回合不能切换。
                </p>
                <p className="hints__muted">
                  悬停卡牌可在这里查看，点击卡牌上的 ⓘ / 右键可打开完整详情。每回合只有 1 次常规登场，没有费用。
                </p>
              </div>
            )}
          </section>
        </aside>
      </div>

      {/* 顶部提示条：待选目标 / 攻击目标 */}
      <div className="banners" aria-live="polite">
        {state.pending?.kind === 'select_target' && (
          <div className="banner banner--pending">
            <span className="banner__dot" />
            <span>{state.pending.prompt}</span>
            <small>点击高亮的角色</small>
          </div>
        )}
        {!state.pending && attackMode && attackTargets && (
          <div className="banner banner--attack">
            <span className="banner__dot" />
            <span>选择攻击目标</span>
            <small>
              {attackTargets.hero
                ? '点击高亮角色或对手英雄'
                : attackTargets.heroBlockedBy === 'haste'
                  ? attackTargets.unitUids.length === 0
                    ? '登场回合只能攻击单位或切换表示：对手场上没有可攻击单位'
                    : '登场回合只能攻击单位，无法直接攻击英雄：点击高亮角色'
                  : attackTargets.unitUids.length === 0
                    ? '对手场上没有可攻击单位'
                    : '对手有聚光角色：只能攻击高亮角色'}
            </small>
            <button type="button" className="banner__cancel" onClick={() => setAttackMode(null)}>
              取消
            </button>
          </div>
        )}
      </div>

      {/* 弹窗 */}
      {summonCard && (
        <SummonDialog
          key={summonCard.uid}
          state={state}
          card={summonCard}
          onCancel={() => setSummonDraft(null)}
          onConfirm={confirmSummon}
        />
      )}
      {(!state.pending || state.pending.player === me) && (
        <PendingModal
          state={state}
          onPick={(uid) => {
            const ok = act({ type: 'RESOLVE_PENDING', uid });
            if (ok) setAttackMode(null);
          }}
        />
      )}
      {confirmEnd && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="结束回合确认"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setConfirmEnd(false);
          }}
        >
          <div className="modal confirm-modal">
            <span className="eyebrow">END TURN?</span>
            <h2>结束回合？</h2>
            <p>
              当前是「{myHero.name}」的回合。结束之后，舞台将交给对手
              「{heroOf(state, foe).name}」。
            </p>
            <p className="confirm-modal__sub">
              请确认是否还有未使用的常规登场、攻击、切换或手牌。
            </p>
            <div className="confirm-modal__actions">
              <button type="button" className="ghost-btn" onClick={() => setConfirmEnd(false)}>
                继续行动
              </button>
              <button type="button" className="primary-btn" onClick={performEndTurn}>
                结束回合 →
              </button>
            </div>
          </div>
        </div>
      )}
      <CardDetailModal
        view={detailView}
        note={detailNote ?? undefined}
        onClose={() => {
          setDetailView(null);
          setDetailNote(null);
        }}
      />
      {backstageSeat !== null && (
        <BackstageModal
          cards={state.players[backstageSeat].backstage}
          label={`${PLAYER_LABEL[backstageSeat]} · ${HERO_MAP[state.players[backstageSeat].heroId].name}`}
          onClose={() => setBackstageSeat(null)}
          onOpenDetail={(card) => {
            setBackstageSeat(null);
            openFieldDetail(card);
          }}
        />
      )}
      {state.phase === 'ended' && state.winner !== null && (
        <>
          <div className="confetti" aria-hidden="true">
            {Array.from({ length: 28 }).map((_, i) => (
              <span
                key={i}
                className={`confetti__bit confetti__bit--${i % 5}`}
                style={
                  {
                    left: `${(i * 37) % 100}%`,
                    animationDuration: `${2.4 + (i % 5) * 0.35}s`,
                    animationDelay: `${(i % 7) * 0.09}s`,
                  } as CSSProperties
                }
              />
            ))}
          </div>
          <GameOverModal state={state} onRematch={onRematch} onExit={onExit} canRematch={canRematch} />
        </>
      )}
      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}
