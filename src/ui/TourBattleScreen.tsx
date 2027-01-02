import { Icon } from './Icon';
import { TourIcon } from './TourIcon';
import { useEffect, useRef, useState } from 'react';
import { FOG_WIN_THRESHOLD, HERO_MAP } from '../game/data';
import {
  atkOf,
  cheerTokensOf,
  defOf,
  friendlyUnits,
  getIntentView,
  getTourActivateError,
  getTourAttackError,
  getTourChangePositionError,
  getTourEndTurnError,
  getTourHeroSkillError,
  getTourSpellError,
  getTourSummonError,
  isResting,
  previewIntercept,
} from '../game/tour/battle';
import { tourCardInfo, tourCardView } from '../game/tour/cards';
import { DRINK_MAP } from '../game/tour/data';
import type { CardView } from '../game/types';
import type {
  Position,
  TourAction,
  TourBattleState,
  TourCardInstance,
  TourRunState,
  TourUnit,
} from '../game/tour/types';
import { playSfx } from '../game/audio';
import type { GameSettings } from '../game/settings';
import { CardDetailModal } from './CardDetailModal';
import { CardFace } from './CardFace';
import { HeroAvatar } from './HeroPortrait';
import {
  PERF_META,
  duelFlip,
  heroColor,
  heroIcon,
  heroName,
  tourHandView,
  tourUnitView,
} from './tourUi';

interface DetailState {
  view: CardView;
  flipView?: CardView | null;
  note?: string;
}

function useToast(): [string | null, (msg: string | null) => void] {
  const [toast, setToast] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const show = (msg: string | null) => {
    setToast(msg);
    if (timer.current) clearTimeout(timer.current);
    if (msg) {
      timer.current = setTimeout(() => setToast(null), 2600);
    }
  };
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);
  return [toast, show];
}

// ───────────────────────── 子组件：角色卡 ─────────────────────────

function TourUnitCard({
  run,
  b,
  unit,
  targetable,
  intercept,
  onUnitClick,
  onAttack,
  onSwitch,
  onActivate,
  onOpenDetail,
}: {
  run: TourRunState;
  b: TourBattleState;
  unit: TourUnit;
  targetable: boolean;
  intercept: boolean;
  onUnitClick: (unit: TourUnit) => void;
  onAttack: (uid: string) => void;
  onSwitch: (uid: string) => void;
  onActivate: (uid: string) => void;
  onOpenDetail: (unit: TourUnit) => void;
}) {
  const resting = isResting(b, unit);
  const canAttack = getTourAttackError(run, b, unit.uid) === null;
  const canSwitch = getTourChangePositionError(run, b, unit.uid) === null;
  const canActivate = !!tourCardInfo(unit.cardId)?.activate;
  const activateError = canActivate ? getTourActivateError(run, b, unit.uid) : null;
  const view = tourUnitView(run, b, unit);
  const preview = intercept && targetable ? previewIntercept(run, b, unit.uid) : '';

  return (
    <div
      className={`unit unit--${unit.position} unit--mine ${resting ? 'is-resting' : ''} ${
        targetable ? 'is-targetable' : ''
      } ${intercept && targetable ? 'is-interceptable' : ''}`}
    >
      <div
        className="unit__card"
        onClick={() => onUnitClick(unit)}
        onContextMenu={(e) => {
          e.preventDefault();
          onOpenDetail(unit);
        }}
      >
        <CardFace view={view} />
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
        {intercept && targetable && preview && <div className="unit__intercept-hint">{preview}</div>}
      </div>
      <div className="unit__foot">
        <span className={`pos-chip pos-chip--${unit.position}`}>{unit.position === 'attack' ? '攻击' : '守备'}</span>
        <span className="unit__spacer" />
        {canActivate && (
          <button
            type="button"
            className={`unit-btn unit-btn--activate ${activateError ? 'is-disabled' : ''}`}
            title={activateError ?? '发动这张卡的「发动」效果（每回合 1 次）'}
            onClick={(e) => {
              e.stopPropagation();
              onActivate(unit.uid);
            }}
          >
            发动
          </button>
        )}
        {canAttack && (
          <button
            type="button"
            className="unit-btn unit-btn--atk"
            onClick={(e) => {
              e.stopPropagation();
              onAttack(unit.uid);
            }}
          >
            攻击
          </button>
        )}
        {canSwitch && (
          <button
            type="button"
            className="unit-btn"
            title={unit.position === 'attack' ? '切换为守备表示' : '切换为攻击表示'}
            onClick={(e) => {
              e.stopPropagation();
              onSwitch(unit.uid);
            }}
          >
            切换
          </button>
        )}
      </div>
    </div>
  );
}

// ───────────────────────── 子组件：小槽位（节目 / 场地） ─────────────────────────

function TourMiniSlot({
  card,
  label,
  variant,
  onOpenDetail,
  activate,
}: {
  card: TourCardInstance | null;
  label: string;
  variant: 'program' | 'field';
  onOpenDetail: (card: TourCardInstance) => void;
  /** 词条「发动」：仅在己方场上带有「发动：」效果的卡牌上传入 */
  activate?: { error: string | null; onClick: () => void };
}) {
  const view = card ? tourHandView(card) : null;
  const durationNote = card && card.duration !== undefined ? ` · 持续 ${card.duration}` : '';
  const cheerNote = card && (card.cheerCounters ?? 0) > 0 ? ` · 喝彩指示物 ${card.cheerCounters}` : '';
  return (
    <div
      className={`mini-slot mini-slot--${variant} ${view ? 'is-filled' : ''}`}
      title={view ? `${label}：${view.name}${durationNote}${cheerNote}` : label}
    >
      <div className="mini-slot__box">
        {view && card ? (
          <>
            <CardFace view={view} />
            <button
              type="button"
              className="mini-info-btn"
              aria-label={`查看 ${view.name} 详情`}
              title="查看详细信息"
              onClick={(e) => {
                e.stopPropagation();
                onOpenDetail(card);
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

function TourBackstageSlot({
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

// ───────────────────────── 子组件：登场面板 ─────────────────────────

function TourSummonDialog({
  run,
  b,
  card,
  onCancel,
  onConfirm,
}: {
  run: TourRunState;
  b: TourBattleState;
  card: TourCardInstance;
  onCancel: () => void;
  onConfirm: (action: Extract<TourAction, { type: 'SUMMON' }>) => boolean;
}) {
  const info = tourCardInfo(card.cardId);
  const view = tourHandView(card);
  const relayNeed = info?.relay ?? 0;
  const canCheerSub = !!info?.relayCheerSubstitute;
  const friendly = friendlyUnits(b);
  const [relay, setRelay] = useState<string[]>([]);
  const [cheerSubs, setCheerSubs] = useState(0);
  const [position, setPosition] = useState<Position>('attack');
  const [slot, setSlot] = useState<number>(() => b.units.findIndex((u) => u === null));

  if (!info || !view) return null;

  const cheerTokens = cheerTokensOf(b);
  const maxSubs = canCheerSub ? Math.min(relayNeed, Math.floor(cheerTokens / 2)) : 0;
  const safeCheerSubs = Math.min(cheerSubs, maxSubs);
  const allowedSlots = [0, 1, 2, 3].filter((s) => {
    const u = b.units[s];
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
    err = getTourSummonError(run, b, card.uid, effectiveSlot, position, relay, safeCheerSubs);
  }

  const syncAllowedSlot = (nextRelay: string[]) => {
    const nextAllowed = [0, 1, 2, 3].filter((s) => {
      const u = b.units[s];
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
            <h2>常规登场 · {info.name}</h2>
          </div>
          <button type="button" className="icon-btn" onClick={onCancel} aria-label="取消登场">
            ✕
          </button>
        </header>

        <div className="summon-body">
          <div className="summon-preview">
            <CardFace view={view} />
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
                  <small>可以攻击敌方；迎击时比拼舞台能力</small>
                </button>
                <button
                  type="button"
                  className={position === 'defense' ? 'is-active' : ''}
                  onClick={() => setPosition('defense')}
                >
                  <b>守备表示</b>
                  <small>不能攻击；迎击时比拼舞台经验</small>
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
                          <span className={`relay-chip__icon relay-chip__icon--${u.color}`}>{u.icon}</span>
                          <span>
                            <b>{u.name}</b>
                            <small>
                              {atkOf(run, b, u)}/{defOf(run, b, u)} · {u.position === 'attack' ? '攻击' : '守备'}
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
                  const u = b.units[s];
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
          <span className="muted">登场后角色本回合处于「休止」；「速演」可无视。</span>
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

// ───────────────────────── 主组件：巡演战斗界面 ─────────────────────────

export function TourBattleScreen({
  run,
  settings,
  onAction,
  onOpenRules,
}: {
  run: TourRunState;
  settings: GameSettings;
  onAction: (action: TourAction) => { ok: boolean; error?: string };
  onOpenRules: () => void;
}) {
  const b = run.battle;
  const [toast, showToast] = useToast();
  const [mulliganSel, setMulliganSel] = useState<string[]>([]);
  const [summonCardUid, setSummonCardUid] = useState<string | null>(null);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [pileView, setPileView] = useState<'deck' | 'discard' | 'backstage' | null>(null);
  const [detail, setDetail] = useState<DetailState | null>(null);

  if (!b) return null;
  const hero = HERO_MAP[run.heroId];
  const enemyDef = b.enemy;
  const intent = getIntentView(run, b);
  const pending = b.pending;
  const interceptMode = pending?.kind === 'intercept';
  const pendingTargets = pending?.kind === 'select_target' ? new Set(pending.candidates) : null;
  const interceptCandidates = interceptMode ? pending!.candidates : [];
  const isPlayerStage = b.stage === 'player' && !b.pending && !b.resume;
  const hand = b.hand;
  const summonCard = summonCardUid ? hand.find((c) => c.uid === summonCardUid) ?? null : null;
  const heroSkillError = getTourHeroSkillError(run, b);
  const endTurnError = getTourEndTurnError(run, b);
  const moodPct = Math.round((1 + 0.5 * b.goodMood) * 100);
  const momentumPct = Math.max(0, Math.min(100, (b.enemy.momentum / Math.max(1, b.enemy.maxMomentum)) * 100));
  const handOverlap =
    hand.length <= 4 ? 8 : hand.length === 5 ? -8 : hand.length === 6 ? -22 : hand.length === 7 ? -34 : hand.length === 8 ? -44 : -52;

  const perform = (action: TourAction): boolean => {
    const res = onAction(action);
    if (!res.ok) {
      showToast(res.error ?? '无法执行');
      playSfx('cancel');
      return false;
    }
    if (action.type === 'SUMMON') playSfx('summon');
    else if (action.type === 'CAST_SPELL' || action.type === 'ACTIVATE') playSfx('cast');
    else if (action.type === 'DECLARE_ATTACK') playSfx('attack');
    else if (action.type === 'RESOLVE_INTERCEPT') playSfx('hit');
    else if (action.type === 'END_TURN') playSfx('turn');
    else if (action.type === 'USE_HERO_SKILL') playSfx('cast');
    else if (action.type === 'MULLIGAN') playSfx('confirm');
    return true;
  };

  const openTourDetail = (cardId: string, upgraded: boolean, note?: string) => {
    const info = tourCardInfo(cardId);
    const view = tourCardView(cardId, upgraded);
    if (!view) {
      if (info) showToast(`${info.name}：${info.base.text}`);
      return;
    }
    setDetail({ view, flipView: duelFlip(cardId), note });
  };

  const openHandDetail = (card: TourCardInstance) => {
    const info = tourCardInfo(card.cardId);
    openTourDetail(
      card.cardId,
      card.upgraded,
      info?.accident
        ? '事故牌：不可打出，占 1 个手牌位；战斗结束时自动清除（事件永久的除外，可在事务所 20 星屑移除）。'
        : '当前为巡演面；可点底部按钮翻到共演面对照。',
    );
  };

  const openUnitDetail = (unit: TourUnit) => {
    const view = tourUnitView(run, b, unit);
    const note = unit.isToken
      ? '衍生角色：没有演出类型，不吃三属性加成；离场时直接消失（不进弃牌堆 / 后台），不触发谢幕。'
      : `当前数值：舞台能力 ${atkOf(run, b, unit)} / 舞台经验 ${defOf(run, b, unit)}${
          unit.keywords.includes('spotlight') ? ' · 聚光' : ''
        }${unit.keywords.includes('haste') ? ' · 速演' : ''}${unit.keywords.includes('charm') ? ' · 迷人' : ''}${
          unit.keywords.includes('flash') ? ' · 快闪' : ''
        }${
          isResting(b, unit) ? ' · 休止中' : ''
        }`;
    setDetail({
      view,
      flipView: unit.isToken ? null : duelFlip(unit.cardId),
      note,
    });
  };

  const openSlotDetail = (card: TourCardInstance) => openHandDetail(card);

  const handleUnitClick = (unit: TourUnit) => {
    if (pending?.kind === 'select_target') {
      if (pending.candidates.includes(unit.uid)) perform({ type: 'RESOLVE_PENDING', uid: unit.uid });
      return;
    }
    if (pending?.kind === 'intercept') {
      if (pending.candidates.includes(unit.uid)) perform({ type: 'RESOLVE_INTERCEPT', unitUid: unit.uid });
      return;
    }
    openUnitDetail(unit);
  };

  const handleHandClick = (card: TourCardInstance) => {
    if (b.stage !== 'player' || b.pending || b.resume) {
      showToast(b.stage === 'enemy' ? '敌方行动中' : '请先完成当前效果的选择');
      return;
    }
    const info = tourCardInfo(card.cardId);
    if (!info) return;
    if (info.accident) {
      showToast('事故牌无法打出：留在手牌到回合结束会触发惩罚');
      return;
    }
    if (info.type === 'character') {
      setSummonCardUid(card.uid);
      return;
    }
    perform({ type: 'CAST_SPELL', handUid: card.uid });
  };

  const useSkill = () => {
    if (heroSkillError) {
      showToast(heroSkillError);
      return;
    }
    perform({ type: 'USE_HERO_SKILL' });
  };

  const doEndTurn = () => {
    setConfirmEnd(false);
    setSummonCardUid(null);
    perform({ type: 'END_TURN' });
  };

  const onEndTurnClick = () => {
    if (endTurnError) {
      showToast(endTurnError);
      return;
    }
    if (settings.confirmEndTurn) {
      setConfirmEnd(true);
      return;
    }
    doEndTurn();
  };

  const pileList = pileView === 'deck' ? b.deck : pileView === 'discard' ? b.discard : b.backstage;

  return (
    <div className="game-root tour-battle-root">
      <header className="topbar tour-topbar">
        <div className="brand">
          <span className="brand__mark">✦</span>
          <div>
            <strong>舞台交织 · 巡演</strong>
            <small>TOUR STAGE · 第 {run.act} 幕</small>
          </div>
        </div>
        <div className="topbar-turn">
          {b.stage === 'mulligan' ? (
            <span className="turn-pill turn-pill--soft">战斗开始调度</span>
          ) : b.stage === 'enemy' ? (
            <span className="turn-pill">敌方行动中…</span>
          ) : (
            <>
              <span className="turn-pill">第 {b.turn} 回合</span>
              <span className={`turn-side turn-side--${heroColor(run.heroId)}`}>
                {heroName(run.heroId)} · VS {enemyDef.name}
              </span>
            </>
          )}
        </div>
        <div className="topbar-actions">
          <button type="button" className="ghost-btn small icon-gap" onClick={onOpenRules}>
            <Icon name="book" size={13} /> 规则
          </button>
        </div>
      </header>

      <div className="game-grid tour-battle-grid">
        <aside className="side-panel side-panel--left">
          <section className="panel log-panel">
            <header className="panel-head">
              <h3>巡演记录</h3>
              <span className="panel-sub">LOG</span>
            </header>
            <div className="log-list" ref={(el) => { if (el) el.scrollTop = el.scrollHeight; }}>
              {b.log.map((entry) => (
                <p key={entry.id} className={`log-entry log-entry--${entry.tone ?? 'system'}`}>
                  {entry.text}
                </p>
              ))}
            </div>
          </section>
        </aside>

        <main className="arena tour-arena" aria-label="巡演演出战场">
          {/* 敌方区：声势条 + 意图气泡 */}
          <section className={`tour-enemy tour-enemy--${enemyDef.kind} ${enemyDef.phase === 2 ? 'is-encore' : ''}`}>
            <div className={`tour-enemy__avatar tour-enemy__avatar--${enemyDef.color}`}>
              <span>{enemyDef.icon}</span>
            </div>
            <div className="tour-enemy__info">
              <div className="tour-enemy__name">
                <span className="eyebrow">
                  {enemyDef.kind === 'boss' ? 'BOSS · 专场 LIVE' : enemyDef.kind === 'elite' ? 'ELITE · 加演' : 'STAGE · 演出'}
                  {enemyDef.phase === 2 && <em className="tour-encore-tag">安可阶段</em>}
                </span>
                <strong>{enemyDef.name}</strong>
                <small>{enemyDef.title}</small>
              </div>
              <div className="tour-momentum">
                <div className="tour-momentum__row">
                  <span>声势</span>
                  <b>
                    {enemyDef.momentum}
                    <i> / {enemyDef.maxMomentum}</i>
                  </b>
                </div>
                <div className="tour-momentum__track">
                  <div
                    className={`tour-momentum__fill ${momentumPct <= 25 ? 'is-low' : ''}`}
                    style={{ width: `${momentumPct}%` }}
                  />
                  {enemyDef.kind === 'boss' && <span className="tour-momentum__mark" title="安可阶段线（50%）" />}
                </div>
              </div>
              <div className="tour-enemy__badges">
                {enemyDef.poise > 0 && (
                  <span className="tour-badge tour-badge--poise" title="每层使之后每次压力 +500">
                    气势 {enemyDef.poise}（压力 +{enemyDef.poise * 500}）
                  </span>
                )}
                {enemyDef.breakLayers > 0 && (
                  <span className="tour-badge tour-badge--break">破防 {enemyDef.breakLayers} 回合 · 受伤 +50%</span>
                )}
                {enemyDef.weakLayers > 0 && (
                  <span className="tour-badge tour-badge--weak">虚弱 {enemyDef.weakLayers} 回合 · 压力 -25%</span>
                )}
                <span
                  className="tour-badge tour-badge--fog"
                  title={`雾气指示物：达到 ${FOG_WIN_THRESHOLD} 层时直接获得本场战斗胜利`}
                >
                  雾气 {b.fogEnemy} / {FOG_WIN_THRESHOLD}
                </span>
                {enemyDef.poise === 0 && enemyDef.breakLayers === 0 && enemyDef.weakLayers === 0 && b.fogEnemy === 0 && (
                  <span className="tour-badge tour-badge--none">— 无状态 —</span>
                )}
              </div>
            </div>
            <div
              className={`tour-intent tour-intent--${intent.kind} ${intent.weakened ? 'is-weak' : ''} ${
                enemyDef.phase === 2 ? 'is-encore' : ''
              }`}
              title={`${intent.text}（${intent.detail}）`}
            >
              <span className="tour-intent__eyebrow">意图 · {intent.kindLabel}</span>
              <strong>{intent.text}</strong>
              <small>{intent.detail}</small>
            </div>
          </section>

          <div className="centerline" aria-label="中线">
            <div className="tour-centerline-status">
              <span className={`tour-mood-chip ${b.goodMood > 0 ? 'is-on' : ''}`} title="本回合内伤害 / 气场回复 / 牌面数值增减 +50% × 层数，回合结束清空">
                高扬 {b.goodMood}/3{b.goodMood > 0 ? ` · ×${(1 + 0.5 * b.goodMood).toFixed(1)}` : ''}
              </span>
              <span className="tour-mood-chip tour-mood-chip--perf" title="声乐：全体角色攻防 +100/点 · 舞蹈：气场上限 +200/点 · 表现：星屑获得 +5%/点">
                Vo {run.stats.vo} · Da {run.stats.da} · Vi {run.stats.vi}
              </span>
            </div>
            <div className="centerline__bar">
              <span>◆</span>
              <em>中 线</em>
              <span>◆</span>
            </div>
          </div>

          <div className="unit-row" aria-label="我方角色位">
            <div className="field-anchor field-anchor--mine">
              <TourMiniSlot
                card={b.field}
                label="我方场地"
                variant="field"
                onOpenDetail={openSlotDetail}
                activate={
                  b.field && tourCardInfo(b.field.cardId)?.activate
                    ? {
                        error: getTourActivateError(run, b, b.field.uid),
                        onClick: () => {
                          if (b.field) perform({ type: 'ACTIVATE', sourceUid: b.field.uid });
                        },
                      }
                    : undefined
                }
              />
              <TourBackstageSlot
                count={b.backstage.length}
                label="我方后台"
                onClick={() => setPileView('backstage')}
              />
            </div>
            {Array.from({ length: 4 }).map((_, i) => {
              const unit = b.units[i];
              if (!unit) {
                return (
                  <div key={`empty-${i}`} className="unit unit--empty">
                    <div className="unit__card unit__card--empty">
                      <span>＋</span>
                      <small>角色位 {i + 1}</small>
                    </div>
                  </div>
                );
              }
              const isPendingTarget = pendingTargets?.has(unit.uid) ?? false;
              const isIntercept = interceptCandidates.includes(unit.uid);
              return (
                <TourUnitCard
                  key={unit.uid}
                  run={run}
                  b={b}
                  unit={unit}
                  targetable={isPendingTarget || isIntercept}
                  intercept={interceptMode}
                  onUnitClick={handleUnitClick}
                  onAttack={(uid) => perform({ type: 'DECLARE_ATTACK', attackerUid: uid })}
                  onSwitch={(uid) => perform({ type: 'CHANGE_POSITION', unitUid: uid })}
                  onActivate={(uid) => {
                    const err = getTourActivateError(run, b, uid);
                    if (err) {
                      showToast(err);
                      return;
                    }
                    perform({ type: 'ACTIVATE', sourceUid: uid });
                  }}
                  onOpenDetail={openUnitDetail}
                />
              );
            })}
          </div>

          <div className="program-row program-row--mine" aria-label="我方节目位">
            {b.programs.map((card, i) => (
              <TourMiniSlot
                key={i}
                card={card}
                label={`节目位 ${i + 1}`}
                variant="program"
                onOpenDetail={openSlotDetail}
                activate={
                  card && tourCardInfo(card.cardId)?.activate
                    ? {
                        error: getTourActivateError(run, b, card.uid),
                        onClick: () => {
                          if (card) perform({ type: 'ACTIVATE', sourceUid: card.uid });
                        },
                      }
                    : undefined
                }
              />
            ))}
          </div>

          <div className="hand-row">
            <div className={`hero-panel hero-panel--${heroColor(run.heroId)}`}>
              <div className="hero-panel__avatar">
                <HeroAvatar heroId={run.heroId} fallback={heroIcon(run.heroId)} />
              </div>
              <div className="hero-panel__info">
                <span className="hero-panel__seat">巡演 · 第 {b.turn} 回合</span>
                <strong>{heroName(run.heroId)}</strong>
                <small>{hero?.title} · Lv.{run.difficulty}</small>
                <div className="aura-row">
                  <span>气场</span>
                  <b>
                    {run.aura}
                    <i> / {run.maxAura}</i>
                  </b>
                </div>
                <div className="aura-track">
                  <div
                    className={`aura-fill ${run.aura <= run.maxAura * 0.35 ? 'is-low' : ''}`}
                    style={{ width: `${Math.max(0, Math.min(100, (run.aura / Math.max(1, run.maxAura)) * 100))}%` }}
                  />
                </div>
                <div className="fog-row" title="己方偶像的雾气指示物（雨中人按双方雾气总和计算数值）">
                  <span>雾气</span>
                  <b>
                    {b.fogPlayer} <i>/ {FOG_WIN_THRESHOLD}</i>
                  </b>
                </div>
                <span className="hero-panel__counts">
                  牌库 {b.deck.length} · 弃牌 {b.discard.length} · 后台 {b.backstage.length}
                  {b.banished.length > 0 ? ` · 除外 ${b.banished.length}` : ''}
                </span>
              </div>
            </div>

            <div className="hand-wrap">
              <div className="hand-label">
                <span>手牌</span>
                <small>
                  {hand.length} / 9 · 回合结束弃全部手牌 · 点击使用 / 右键详情 /「i」详情{isPlayerStage ? '' : ' · 当前不可行动'}
                </small>
              </div>
              {hand.length === 0 ? (
                <div className="hand-empty">没有手牌了……结束回合，把舞台交给敌方。</div>
              ) : (
                <div className="hand">
                  {hand.map((card, idx) => {
                    const view = tourHandView(card);
                    const info = tourCardInfo(card.cardId);
                    if (!view || !info) return null;
                    const playable =
                      isPlayerStage &&
                      !info.accident &&
                      (info.type === 'character'
                        ? getTourSummonError(run, b, card.uid) === null
                        : getTourSpellError(run, b, card.uid) === null);
                    return (
                      <div
                        key={card.uid}
                        className="hand-slot"
                        style={{ marginLeft: idx === 0 ? 0 : handOverlap, zIndex: idx + 1 }}
                      >
                        <button
                          type="button"
                          className={`hand-card ${playable ? 'is-playable' : 'is-disabled'} ${
                            info.accident ? 'hand-card--accident' : ''
                          }`}
                          onClick={() => handleHandClick(card)}
                          onContextMenu={(e) => {
                            e.preventDefault();
                            openHandDetail(card);
                          }}
                          aria-label={`使用 ${view.name}`}
                          title={`${view.name}${info.perf ? ` · ${PERF_META[info.perf].label}` : ''}${card.upgraded ? ' · 已精进' : ''}`}
                        >
                          <CardFace view={view} />
                        </button>
                        <button
                          type="button"
                          className="hand-info-btn"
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
        </main>

        <aside className="side-panel side-panel--right">
          <section className="panel command-panel">
            <header className="panel-head">
              <h3>演出指挥</h3>
              <span className="panel-sub">COMMAND</span>
            </header>

            <div className={`tour-intent-panel tour-intent-panel--${intent.kind}`}>
              <span>
                敌方下一意图 · {intent.kindLabel}
                {intent.weakened && <em>虚弱</em>}
                {intent.enhanced && <em>强化</em>}
              </span>
              <strong>{intent.text}</strong>
              <small>{intent.detail}</small>
            </div>

            <div className="status-row">
              <span>高扬</span>
              <b className={b.goodMood > 0 ? 'is-ready' : 'is-used'}>
                {b.goodMood > 0 ? `${b.goodMood} 层（×${(moodPct / 100).toFixed(1)}，本回合）` : '0 层'}
              </b>
            </div>
            <div className="status-row">
              <span>常规登场</span>
              <b className={b.summonsLeft > 0 ? 'is-ready' : 'is-used'}>
                {b.summonsLeft > 0 ? `可用 ${b.summonsLeft} 次` : '已使用'}
              </b>
            </div>
            <div className="status-row">
              <span>英雄技能</span>
              <b className={hero?.passiveSkill ? 'is-passive' : heroSkillError ? 'is-used' : 'is-ready'}>
                {hero?.passiveSkill ? '被动 · 回合结束触发' : b.heroSkillUsed ? '已使用' : heroSkillError ? '当前不可用' : '可用 1 次'}
              </b>
            </div>

            <button
              type="button"
              className={`skill-btn ${hero?.passiveSkill ? 'is-passive' : heroSkillError ? 'is-disabled' : ''}`}
              onClick={hero?.passiveSkill ? undefined : useSkill}
              disabled={!!hero?.passiveSkill}
              title={hero?.passiveSkill ? '被动技能：在你的回合结束时自动发动' : undefined}
            >
              <span className={`skill-btn__icon skill-btn__icon--${heroColor(run.heroId)}`}>{heroIcon(run.heroId)}</span>
              <span className="skill-btn__body">
                <b>{hero?.skillName ?? '英雄技能'}</b>
                <small>{hero?.skillText}</small>
              </span>
            </button>

            {run.drinks.length > 0 && (
              <div className="tour-battle-drinks">
                <span className="tour-battle-drinks__label">特调（{run.drinks.length}/3）</span>
                <div className="tour-battle-drinks__row">
                  {run.drinks.map((id, i) => {
                    const dr = DRINK_MAP[id];
                    if (!dr) return null;
                    return (
                      <button
                        key={`${id}-${i}`}
                        type="button"
                        className="tour-drink-use"
                        title={`${dr.name}：${dr.text}`}
                        onClick={() => perform({ type: 'USE_DRINK', index: i })}
                      >
                        <TourIcon id={dr.id} glyph={dr.icon} size={26} radius={8} />
                        <small>{dr.name}</small>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="tour-pile-row">
              <button type="button" className="tour-pile-btn" onClick={() => setPileView('deck')}>
                牌库 <b>{b.deck.length}</b>
              </button>
              <button type="button" className="tour-pile-btn" onClick={() => setPileView('discard')}>
                弃牌 <b>{b.discard.length}</b>
              </button>
              <button type="button" className="tour-pile-btn" onClick={() => setPileView('backstage')}>
                后台 <b>{b.backstage.length}</b>
              </button>
            </div>

            <button type="button" className={`end-turn-btn ${endTurnError ? 'is-disabled' : ''}`} onClick={onEndTurnClick}>
              结束回合 <span><Icon name="arrow-right" size={11} /> 交给敌方</span>
            </button>
          </section>

          <section className="panel detail-panel tour-battle-hints">
            <header className="panel-head">
              <h3>巡演战斗要点</h3>
              <span className="panel-sub">HINT</span>
            </header>
            <div className="hints">
              <p>
                <b>迎击：</b>敌方压力由你选择角色迎击——守备比舞台经验、攻击比舞台能力；有聚光角色时必须先选聚光。
              </p>
              <p>
                <b>高扬：</b>本回合伤害 / 回复 / 牌面数值增减 +50% × 层数（上限 3），回合结束清空。
              </p>
              <p>
                <b>破防 / 虚弱：</b>破防使敌方受伤 +50%；虚弱使敌方压力 -25%；敌方回合结束时各 -1 层。
              </p>
              <p>
                <b>速演 / 迷人：</b>速演角色登场当回合不休止，可攻击敌方或切换表示（巡演没有敌方单位区，不受共演「登场回合只能攻击单位」限制）；迷人角色攻击伤害打到敌方声势后，为己方回复等量气场。
              </p>
              <p>
                <b>手牌：</b>回合结束时弃掉全部手牌，下回合开始抽 5 张（第 1 回合为起手 4 + 抽 1）；手牌上限 9，超出的抽牌直接进弃牌堆。
              </p>
              <p className="hints__muted">悬停卡牌或右键 /「i」查看巡演面详情，并可翻到共演面对照。</p>
            </div>
          </section>
        </aside>
      </div>

      {/* 提示条 */}
      <div className="banners" aria-live="polite">
        {pending?.kind === 'select_target' && (
          <div className="banner banner--pending">
            <span className="banner__dot" />
            <span>{pending.prompt}</span>
            <small>点击高亮的己方角色</small>
          </div>
        )}
        {pending?.kind === 'intercept' && (
          <div className="banner banner--intercept">
            <span className="banner__dot" />
            <span>{pending.prompt}</span>
            <small>点击高亮的迎击角色；守备表示比舞台经验 / 攻击表示比舞台能力</small>
          </div>
        )}
      </div>

      {/* 战斗开始调度 */}
      {b.stage === 'mulligan' && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="战斗开始调度">
          <div className="modal mulligan-modal tour-mulligan-modal">
            <header className="modal__head">
              <div>
                <span className="eyebrow">OPENING MULLIGAN · 每场战斗 1 次</span>
                <h2>战斗开始调度</h2>
              </div>
              <span className="mulligan-count">已选 {mulliganSel.length} 张</span>
            </header>
            <p className="mulligan-lead">
              敌方：<b>{enemyDef.name}</b>（声势 {enemyDef.maxMomentum}）——{enemyDef.title}。
              点击卡牌切换「洗回 / 保留」；确认后选中的牌洗回牌库并重抽等量（0 张 = 跳过）。
              起手 4 张；第 1 回合还会再抽 1 张（此后每回合结束弃掉全部手牌，下回合开始抽 5 张）。
            </p>
            <div className="mulligan-hand">
              {b.hand.map((card) => {
                const view = tourHandView(card);
                if (!view) return null;
                const on = mulliganSel.includes(card.uid);
                return (
                  <button
                    type="button"
                    key={card.uid}
                    className={`mulligan-card ${on ? 'is-selected' : ''}`}
                    aria-pressed={on}
                    onClick={() =>
                      setMulliganSel((prev) => (prev.includes(card.uid) ? prev.filter((x) => x !== card.uid) : [...prev, card.uid]))
                    }
                  >
                    <CardFace view={view} />
                    <span className="mulligan-card__flag">{on ? '洗回牌库' : '保留'}</span>
                  </button>
                );
              })}
            </div>
            <footer className="modal__foot">
              <span className="muted">
                起手 4 张 + 第 1 回合抽 1 张；此后每回合结束弃掉全部手牌、下回合抽 5 张。事故牌 / 不想要的卡可以趁调度洗回。
              </span>
              <div className="modal__foot-btns">
                <button
                  type="button"
                  className="ghost-btn"
                  onClick={() => {
                    setMulliganSel([]);
                    perform({ type: 'MULLIGAN', cardUids: [] });
                  }}
                >
                  跳过调度
                </button>
                <button
                  type="button"
                  className="primary-btn"
                  onClick={() => {
                    const chosen = mulliganSel;
                    setMulliganSel([]);
                    perform({ type: 'MULLIGAN', cardUids: chosen });
                  }}
                >
                  {mulliganSel.length === 0 ? '保留全部，开始演出' : `确认调度（换回 ${mulliganSel.length} 张）`}
                </button>
              </div>
            </footer>
          </div>
        </div>
      )}

      {/* 登场面板 */}
      {summonCard && (
        <TourSummonDialog
          key={summonCard.uid}
          run={run}
          b={b}
          card={summonCard}
          onCancel={() => setSummonCardUid(null)}
          onConfirm={(action) => {
            const ok = perform(action);
            if (ok) setSummonCardUid(null);
            return ok;
          }}
        />
      )}

      {/* 查看牌库顶 2 张 */}
      {pending?.kind === 'pick_top2' && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="选择牌库顶的卡牌">
          <div className="modal choice-modal tour-pick-modal">
            <header className="modal__head">
              <div>
                <span className="eyebrow">LOOK AT TOP 2</span>
                <h2>{pending.prompt}</h2>
              </div>
            </header>
            <div className="choice-cards">
              {pending.topCards.map((c) => {
                const view = tourHandView(c);
                if (!view) return null;
                return (
                  <button
                    type="button"
                    key={c.uid}
                    className="choice-card"
                    onClick={() => perform({ type: 'RESOLVE_PENDING', uid: c.uid })}
                  >
                    <CardFace view={view} />
                    <span className="choice-card__cta">选择「{view.name}」</span>
                  </button>
                );
              })}
            </div>
            <p className="choice-note">选 1 张加入手牌，另 1 张置于牌库底。</p>
          </div>
        </div>
      )}

      {/* 从牌组检索角色卡（按名称关键词等） */}
      {pending?.kind === 'select_deck' && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="从牌组选择卡牌">
          <div className="modal choice-modal tour-pick-modal">
            <header className="modal__head">
              <div>
                <span className="eyebrow">SEARCH DECK</span>
                <h2>{pending.prompt}</h2>
              </div>
            </header>
            <div className="choice-cards">
              {b.deck
                .filter((c) => pending.candidates.includes(c.uid))
                .map((c) => {
                  const view = tourHandView(c);
                  if (!view) return null;
                  return (
                    <button
                      type="button"
                      key={c.uid}
                      className="choice-card"
                      onClick={() => perform({ type: 'RESOLVE_PENDING', uid: c.uid })}
                    >
                      <CardFace view={view} />
                      <span className="choice-card__cta">选择「{view.name}」</span>
                    </button>
                  );
                })}
            </div>
            <p className="choice-note">
              {pending.filter === 'purpleChar'
                ? '从卡组中选 1 张紫色角色卡加入手牌；若为「神宫寺其方」，还会为敌方添加雾气指示物。'
                : pending.filter === 'instantCopy'
                  ? '从卡组中选 1 张「渴求」以外的即兴法术卡，将它的复制加入手牌（原卡留在卡组）。'
                  : '从卡组中选 1 张名字符合的角色卡加入手牌。'}
            </p>
          </div>
        </div>
      )}

      {/* 发现：三选一任意蓝色法术（湖中仙女-月城澪） */}
      {pending?.kind === 'discover' && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="发现选择">
          <div className="modal choice-modal tour-pick-modal choice-modal--discover">
            <header className="modal__head">
              <div>
                <span className="eyebrow">DISCOVER · 发现</span>
                <h2>{pending.prompt}</h2>
              </div>
            </header>
            <div className="choice-cards">
              {pending.candidates.map((cardId) => {
                const view = tourCardView(cardId);
                if (!view) return null;
                return (
                  <button
                    type="button"
                    key={cardId}
                    className="choice-card"
                    data-discover-card={cardId}
                    onClick={() => perform({ type: 'RESOLVE_PENDING', uid: cardId })}
                  >
                    <CardFace view={view} />
                    <span className="choice-card__cta">选择「{view.name}」</span>
                  </button>
                );
              })}
            </div>
            <p className="choice-note">
              {pending.pool === 'heroSpell'
                ? '从自身可构筑范围的 3 张法术卡中选择 1 张加入手牌（仅本场战斗使用，不取自牌库）。'
                : pending.pool === 'heroInstant'
                  ? `从自身可构筑范围的 3 张即兴法术中选择 1 张，将它的 ${pending.copies ?? 1} 张复制加入手牌（不取自牌库）。`
                  : '从 3 张任意蓝色法术牌中选择 1 张加入手牌（发现不取自牌库，以基础版生成）。'}
            </p>
          </div>
        </div>
      )}

      {/* 支付档位（对影邀月-月城澪） */}
      {pending?.kind === 'select_pay_tier' && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="选择支付档位">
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
                  onClick={() => perform({ type: 'RESOLVE_PENDING', uid: v })}
                >
                  <b>支付 {v} 点气场</b>
                  <small>这张卡的舞台能力与舞台经验上升 {v} 点</small>
                </button>
              ))}
            </div>
            <p className="choice-note">
              当前气场 {run.aura} / {run.maxAura}；支付后己方气场不足上限的一半（{run.maxAura / 2}）时触发「垂危：这张卡获得迷人」。
            </p>
          </div>
        </div>
      )}

      {/* 弃置手牌（月城澪英雄技能） */}
      {pending?.kind === 'select_hand_discard' && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="选择弃置的手牌">
          <div className="modal choice-modal tour-pick-modal">
            <header className="modal__head">
              <div>
                <span className="eyebrow">DISCARD · {hero.name}</span>
                <h2>{pending.prompt}</h2>
              </div>
            </header>
            <div className="choice-cards">
              {b.hand
                .filter((c) => pending.candidates.includes(c.uid))
                .map((c) => {
                  const view = tourHandView(c);
                  if (!view) return null;
                  return (
                    <button
                      type="button"
                      key={c.uid}
                      className="choice-card"
                      onClick={() => perform({ type: 'RESOLVE_PENDING', uid: c.uid })}
                    >
                      <CardFace view={view} />
                      <span className="choice-card__cta">弃置「{view.name}」</span>
                    </button>
                  );
                })}
            </div>
            <p className="choice-note">选择 1 张手牌弃置（进入弃牌堆）。</p>
          </div>
        </div>
      )}

      {/* 从卡组与后台检索「雾气指示物」卡（雾月-神宫寺其方） */}
      {pending?.kind === 'select_fog' && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="选择记述有雾气指示物的卡">
          <div className="modal choice-modal tour-pick-modal">
            <header className="modal__head">
              <div>
                <span className="eyebrow">SEARCH · 雾气</span>
                <h2>{pending.prompt}</h2>
              </div>
            </header>
            <div className="choice-cards">
              {[...b.deck, ...b.backstage]
                .filter((c) => pending.candidates.includes(c.uid))
                .map((c) => {
                  const view = tourHandView(c);
                  if (!view) return null;
                  return (
                    <button
                      type="button"
                      key={c.uid}
                      className="choice-card"
                      onClick={() => perform({ type: 'RESOLVE_PENDING', uid: c.uid })}
                    >
                      <CardFace view={view} />
                      <span className="choice-card__cta">选择「{view.name}」</span>
                    </button>
                  );
                })}
            </div>
            <p className="choice-note">从卡组或后台中选 1 张记述有「雾气指示物」的卡加入手牌。</p>
          </div>
        </div>
      )}

      {/* 雷鸣余韵：选择赋予检索到的黄色角色卡的强化 */}
      {pending?.kind === 'select_stat' && (() => {
        const targetCard = [...b.hand, ...b.discard, ...b.backstage].find((c) => c.uid === pending.targetUid);
        const targetName = targetCard ? tourCardInfo(targetCard.cardId)?.name ?? '目标角色卡' : '目标角色卡';
        const resting = friendlyUnits(b).filter((u) => isResting(b, u)).length;
        const bonus = resting * pending.buffPerResting;
        return (
          <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="选择强化">
            <div className="modal choice-modal tour-pick-modal">
              <header className="modal__head">
                <div>
                  <span className="eyebrow">THUNDER ECHO</span>
                  <h2>{pending.prompt}</h2>
                </div>
              </header>
              <div className="choice-cards">
                <button type="button" className="choice-option-btn" onClick={() => perform({ type: 'RESOLVE_PENDING', uid: 'atk' })}>
                  <b>舞台能力 +{bonus}</b>
                  <small>使「{targetName}」登场后舞台能力永久增加 {bonus} 点</small>
                </button>
                <button type="button" className="choice-option-btn" onClick={() => perform({ type: 'RESOLVE_PENDING', uid: 'def' })}>
                  <b>舞台经验 +{bonus}</b>
                  <small>使「{targetName}」登场后舞台经验永久增加 {bonus} 点</small>
                </button>
              </div>
              <p className="choice-note">
                己方场上休止角色 {resting} 个 × {pending.buffPerResting} = +{bonus}；加成会保留在「{targetName}」上，于登场时生效。
              </p>
            </div>
          </div>
        );
      })()}

      {/* 学识修行：二选一 */}
      {pending?.kind === 'select_study' && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="选择效果">
          <div className="modal choice-modal tour-pick-modal">
            <header className="modal__head">
              <div>
                <span className="eyebrow">STUDY PRACTICE</span>
                <h2>{pending.prompt}</h2>
              </div>
            </header>
            <div className="choice-cards">
              {pending.candidates.includes('atk') && (
                <button type="button" className="choice-option-btn" onClick={() => perform({ type: 'RESOLVE_PENDING', uid: 'atk' })}>
                  <b>直到回合结束舞台能力 +{pending.turnAtk}</b>
                  <small>选择自己场上 1 个友方角色，本回合其舞台能力 +{pending.turnAtk}</small>
                </button>
              )}
              {pending.candidates.includes('draw') && (
                <button type="button" className="choice-option-btn" onClick={() => perform({ type: 'RESOLVE_PENDING', uid: 'draw' })}>
                  <b>抽 1 张角色卡并 +{pending.cardAtk}/+{pending.cardDef}</b>
                  <small>
                    从卡组随机将 1 张角色卡加入手牌，并使其获得 +{pending.cardAtk}/+{pending.cardDef}
                  </small>
                </button>
              )}
            </div>
            <p className="choice-note">从以上 2 个效果中选择 1 个生效。</p>
          </div>
        </div>
      )}

      {/* 雾间电弧：二选一 */}
      {pending?.kind === 'select_arc' && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="选择效果">
          <div className="modal choice-modal tour-pick-modal">
            <header className="modal__head">
              <div>
                <span className="eyebrow">MIST ARC</span>
                <h2>{pending.prompt}</h2>
              </div>
            </header>
            <div className="choice-cards">
              <button type="button" className="choice-option-btn" onClick={() => perform({ type: 'RESOLVE_PENDING', uid: 'token' })}>
                <b>创建替补并抽 1 张角色卡</b>
                <small>
                  创建 1 个 {pending.tokenAtk}/{pending.tokenDef} 的「替补」（快闪、聚光，守备表示），并从卡组随机将
                  1 张角色卡加入手牌
                </small>
              </button>
              <button type="button" className="choice-option-btn" onClick={() => perform({ type: 'RESOLVE_PENDING', uid: 'spell' })}>
                <b>抽 1 张法术卡并 +1 雾气</b>
                <small>从卡组随机将 1 张法术卡加入手牌，并为敌方添加 1 点雾气指示物</small>
              </button>
            </div>
            <p className="choice-note">从以上 2 个效果中选择 1 个生效。</p>
          </div>
        </div>
      )}

      {/* 抉择（桐生茜）：全队 +200 舞台能力 / +200 舞台经验 */}
      {pending?.kind === 'select_akane_skill' && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="选择效果">
          <div className="modal choice-modal tour-pick-modal">
            <header className="modal__head">
              <div>
                <span className="eyebrow">CHOOSE</span>
                <h2>{pending.prompt}</h2>
              </div>
            </header>
            <div className="choice-cards">
              <button type="button" className="choice-option-btn" onClick={() => perform({ type: 'RESOLVE_PENDING', uid: 'atk' })}>
                <b>全队舞台能力 +200</b>
                <small>己方场上的所有角色获得 200 点舞台能力（永久）</small>
              </button>
              <button type="button" className="choice-option-btn" onClick={() => perform({ type: 'RESOLVE_PENDING', uid: 'def' })}>
                <b>全队舞台经验 +200</b>
                <small>己方场上的所有角色获得 200 点舞台经验（永久）</small>
              </button>
            </div>
            <p className="choice-note">「抉择」：从以上 2 个效果中选择 1 个生效。</p>
          </div>
        </div>
      )}

      {/* 报恩的回礼：摘除喝彩标记后二选一 */}
      {pending?.kind === 'select_nagisa_mode' && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="选择效果">
          <div className="modal choice-modal tour-pick-modal">
            <header className="modal__head">
              <div>
                <span className="eyebrow">REPAYMENT</span>
                <h2>{pending.prompt}</h2>
              </div>
            </header>
            <div className="choice-cards">
              <button type="button" className="choice-option-btn" onClick={() => perform({ type: 'RESOLVE_PENDING', uid: 'heal' })}>
                <b>回复 500 点气场</b>
                <small>为己方回复 500 点气场（不超过上限）</small>
              </button>
              <button type="button" className="choice-option-btn" onClick={() => perform({ type: 'RESOLVE_PENDING', uid: 'draw' })}>
                <b>抽 1 张牌</b>
                <small>从牌库抽 1 张牌加入手牌</small>
              </button>
            </div>
            <p className="choice-note">从以上 2 个效果中选择 1 个生效。</p>
          </div>
        </div>
      )}

      {/* 厨娘-和泉渚：2 次二选一 */}
      {pending?.kind === 'select_cook' && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="选择效果">
          <div className="modal choice-modal tour-pick-modal">
            <header className="modal__head">
              <div>
                <span className="eyebrow">COOK NAGISA</span>
                <h2>{pending.prompt}</h2>
              </div>
            </header>
            <div className="choice-cards">
              {pending.candidates.includes('mark') && (
                <button type="button" className="choice-option-btn" onClick={() => perform({ type: 'RESOLVE_PENDING', uid: 'mark' })}>
                  <b>为自身添加 1 枚喝彩标记</b>
                  <small>「厨娘-和泉渚」获得 1 枚喝彩标记（每枚 +500 舞台能力，最多 2 枚）</small>
                </button>
              )}
              <button type="button" className="choice-option-btn" onClick={() => perform({ type: 'RESOLVE_PENDING', uid: 'heal' })}>
                <b>回复 {pending.heal} 点气场</b>
                <small>为己方回复 {pending.heal} 点气场（可以超过上限）</small>
              </button>
            </div>
            <p className="choice-note">共选择 2 次；还可以选择 {pending.remaining} 次。</p>
          </div>
        </div>
      )}

      {/* 回转光流：二选一 */}
      {pending?.kind === 'select_turn_light' && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="选择效果">
          <div className="modal choice-modal tour-pick-modal">
            <header className="modal__head">
              <div>
                <span className="eyebrow">TURNING LIGHT</span>
                <h2>{pending.prompt}</h2>
              </div>
            </header>
            <div className="choice-cards">
              {pending.candidates.includes('add') && (
                <button type="button" className="choice-option-btn" onClick={() => perform({ type: 'RESOLVE_PENDING', uid: 'add' })}>
                  <b>添加 1 枚喝彩标记</b>
                  <small>选择 1 个友方角色，为其添加 1 枚喝彩标记</small>
                </button>
              )}
              {pending.candidates.includes('remove') && (
                <button type="button" className="choice-option-btn" onClick={() => perform({ type: 'RESOLVE_PENDING', uid: 'remove' })}>
                  <b>摘除标记转为喝彩指示物</b>
                  <small>
                    摘除 1 枚友方角色的喝彩标记，为「回转光流」添加 1 个喝彩指示物
                    {pending.drawOnRemove ? '并抽 1 张牌' : ''}
                  </small>
                </button>
              )}
            </div>
            <p className="choice-note">从以上效果中选择 1 个生效。</p>
          </div>
        </div>
      )}

      {/* 回转光流：选择目标角色 */}
      {pending?.kind === 'select_turn_light_target' && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="选择角色">
          <div className="modal choice-modal tour-pick-modal">
            <header className="modal__head">
              <div>
                <span className="eyebrow">TURNING LIGHT</span>
                <h2>{pending.prompt}</h2>
              </div>
            </header>
            <div className="choice-cards">
              {friendlyUnits(b)
                .filter((u) => pending.candidates.includes(u.uid))
                .map((u) => (
                  <button
                    type="button"
                    key={u.uid}
                    className="choice-option-btn"
                    onClick={() => perform({ type: 'RESOLVE_PENDING', uid: u.uid })}
                  >
                    <b>{u.name}</b>
                    <small>
                      {atkOf(run, b, u)}/{defOf(run, b, u)} · 喝彩标记 {u.marks}/{u.cardId === 'nagisa_underwater_stage' ? 4 : 2}
                    </small>
                  </button>
                ))}
            </div>
            <p className="choice-note">
              {pending.mode === 'add'
                ? '为该角色添加 1 枚喝彩标记。'
                : '摘除该角色 1 枚喝彩标记，为「回转光流」添加 1 个喝彩指示物。'}
            </p>
          </div>
        </div>
      )}

      {/* 选择自己场上的法术卡（温柔的相遇 / 映月-和泉渚 / 假期与雨） */}
      {pending?.kind === 'select_program' && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="选择法术卡">
          <div className="modal choice-modal tour-pick-modal">
            <header className="modal__head">
              <div>
                <span className="eyebrow">PROGRAM</span>
                <h2>{pending.prompt}</h2>
              </div>
            </header>
            <div className="choice-cards">
              {b.programs
                .filter((p): p is TourCardInstance => p !== null && pending.candidates.includes(p.uid))
                .map((prog) => (
                  <button
                    type="button"
                    key={prog.uid}
                    className="choice-option-btn"
                    onClick={() => perform({ type: 'RESOLVE_PENDING', uid: prog.uid })}
                  >
                    <b>{tourCardInfo(prog.cardId)?.name ?? '节目法术'}</b>
                    <small>
                      {pending.destroySpell
                        ? '节目法术 · 破坏并送入弃牌堆'
                        : `当前喝彩指示物 ${prog.cheerCounters ?? 0} 枚 → ${(prog.cheerCounters ?? 0) + pending.n} 枚`}
                    </small>
                  </button>
                ))}
              {b.field && pending.candidates.includes(b.field.uid) && (
                <button
                  type="button"
                  className="choice-option-btn"
                  onClick={() => perform({ type: 'RESOLVE_PENDING', uid: b.field!.uid })}
                >
                  <b>{tourCardInfo(b.field.cardId)?.name ?? '场地法术'}</b>
                  <small>
                    {pending.destroySpell
                      ? '场地法术 · 破坏并送入弃牌堆'
                      : `场地法术 · 当前喝彩指示物 ${b.field.cheerCounters ?? 0} 枚`}
                  </small>
                </button>
              )}
            </div>
            <p className="choice-note">
              {pending.destroySpell
                ? '选择己方场上任意 1 张法术卡（节目 / 场地）并将其破坏。'
                : '每个喝彩指示物为己方场上所有角色提供 +100 舞台能力与 +100 舞台经验。'}
            </p>
          </div>
        </div>
      )}

      {/* 飞鸟与游鱼：连续 2 次二选一 */}
      {pending?.kind === 'select_bird_fish' && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="选择效果">
          <div className="modal choice-modal tour-pick-modal">
            <header className="modal__head">
              <div>
                <span className="eyebrow">BIRDS &amp; FISH</span>
                <h2>{pending.prompt}</h2>
              </div>
            </header>
            <div className="choice-cards">
              <button type="button" className="choice-option-btn" onClick={() => perform({ type: 'RESOLVE_PENDING', uid: 'reduce' })}>
                <b>减少敌方 {pending.n} 点声势</b>
                <small>敌方声势 -{pending.n}</small>
              </button>
              <button type="button" className="choice-option-btn" onClick={() => perform({ type: 'RESOLVE_PENDING', uid: 'gain' })}>
                <b>回复己方 {pending.n} 点气场</b>
                <small>己方气场 +{pending.n}（可以突破上限）</small>
              </button>
            </div>
            <p className="choice-note">共选择 2 次；还可选择 {pending.remaining} 次。</p>
          </div>
        </div>
      )}

      {/* 商店街采购：3 选 2 */}
      {pending?.kind === 'select_shopping' && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="选择效果">
          <div className="modal choice-modal tour-pick-modal">
            <header className="modal__head">
              <div>
                <span className="eyebrow">SHOPPING STREET</span>
                <h2>{pending.prompt}</h2>
              </div>
            </header>
            <div className="choice-cards">
              {pending.candidates.includes('heal') && (
                <button type="button" className="choice-option-btn" onClick={() => perform({ type: 'RESOLVE_PENDING', uid: 'heal' })}>
                  <b>回复己方 {pending.heal} 点气场</b>
                  <small>己方气场 +{pending.heal}（可以超过上限）</small>
                </button>
              )}
              {pending.candidates.includes('draw') && (
                <button type="button" className="choice-option-btn" onClick={() => perform({ type: 'RESOLVE_PENDING', uid: 'draw' })}>
                  <b>抽 1 张卡</b>
                  <small>从牌库抽 1 张牌加入手牌</small>
                </button>
              )}
              {pending.candidates.includes('token') && (
                <button type="button" className="choice-option-btn" onClick={() => perform({ type: 'RESOLVE_PENDING', uid: 'token' })}>
                  <b>创建 500/500 替身 Token</b>
                  <small>在己方场上以守备表示创建 1 个 500/500 的「替身」Token</small>
                </button>
              )}
            </div>
            <p className="choice-note">从 3 个选项中不重复选择 2 个；还可选择 {pending.remaining} 项。</p>
          </div>
        </div>
      )}

      {/* 合宿日的早餐：从卡组 / 后台选择角色卡或法术卡 */}
      {pending?.kind === 'select_zone_card' && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="选择卡牌">
          <div className="modal choice-modal tour-pick-modal">
            <header className="modal__head">
              <div>
                <span className="eyebrow">CAMP BREAKFAST</span>
                <h2>{pending.prompt}</h2>
              </div>
            </header>
            <div className="choice-cards">
              {[...b.deck, ...b.backstage]
                .filter((c) => pending.candidates.includes(c.uid))
                .map((c) => {
                  const view = tourHandView(c);
                  if (!view) return null;
                  return (
                    <button
                      type="button"
                      key={c.uid}
                      className="choice-card"
                      onClick={() => perform({ type: 'RESOLVE_PENDING', uid: c.uid })}
                    >
                      <CardFace view={view} />
                      <span className="choice-card__cta">选择「{view.name}」</span>
                    </button>
                  );
                })}
            </div>
            <p className="choice-note">
              {pending.stage === 'character'
                ? '从卡组或后台选择 1 张角色卡加入手牌；随后再选择 1 张法术卡。'
                : '从卡组或后台选择 1 张法术卡加入手牌。'}
            </p>
          </div>
        </div>
      )}

      {/* 海雾：获得喝彩指示物或为敌方添加雾气 */}
      {pending?.kind === 'select_sea_fog_mode' && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="选择效果">
          <div className="modal choice-modal tour-pick-modal">
            <header className="modal__head">
              <div>
                <span className="eyebrow">SEA FOG</span>
                <h2>{pending.prompt}</h2>
              </div>
            </header>
            <div className="choice-cards">
              <button type="button" className="choice-option-btn" onClick={() => perform({ type: 'RESOLVE_PENDING', uid: 'counter' })}>
                <b>为「海雾」添加喝彩指示物</b>
                <small>获得等同于该角色登场所需交接数的喝彩指示物（升级面 +1）</small>
              </button>
              <button type="button" className="choice-option-btn" onClick={() => perform({ type: 'RESOLVE_PENDING', uid: 'fog' })}>
                <b>为敌方添加雾气指示物</b>
                <small>添加等同于该角色登场所需交接数的雾气指示物（升级面 +1）</small>
              </button>
            </div>
            <p className="choice-note">被退场角色的登场所需交接数：{pending.value}。</p>
          </div>
        </div>
      )}

      {/* 洋流电离：按休止角色数量连续选择 */}
      {pending?.kind === 'select_ionize_mode' && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="选择效果">
          <div className="modal choice-modal tour-pick-modal">
            <header className="modal__head">
              <div>
                <span className="eyebrow">CURRENT IONIZE</span>
                <h2>{pending.prompt}</h2>
              </div>
            </header>
            <div className="choice-cards">
              <button type="button" className="choice-option-btn" onClick={() => perform({ type: 'RESOLVE_PENDING', uid: 'draw' })}>
                <b>抽 1 张牌</b>
                <small>从牌库抽 1 张牌加入手牌</small>
              </button>
              <button type="button" className="choice-option-btn" onClick={() => perform({ type: 'RESOLVE_PENDING', uid: 'counter' })}>
                <b>为「洋流电离」添加 1 个喝彩指示物</b>
                <small>每个喝彩指示物为己方场上所有角色提供 +100 舞台能力与 +100 舞台经验</small>
              </button>
              {pending.candidates.includes('char') && (
                <button type="button" className="choice-option-btn" onClick={() => perform({ type: 'RESOLVE_PENDING', uid: 'char' })}>
                  <b>从后台加入 1 张成员角色卡</b>
                  <small>名字中带有神宫寺其方 / 天隙凛音 / 和泉渚的角色卡加入手牌</small>
                </button>
              )}
              <button type="button" className="choice-option-btn" onClick={() => perform({ type: 'RESOLVE_PENDING', uid: 'reduce' })}>
                <b>减少敌方声势</b>
                <small>减少敌方 400 点声势（升级面 500 点）</small>
              </button>
            </div>
            <p className="choice-note">还可选择 {pending.remaining} 次。</p>
          </div>
        </div>
      )}

      {/* 洋流电离：从后台选择成员角色卡 */}
      {pending?.kind === 'select_ionize_char' && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="选择后台角色卡">
          <div className="modal choice-modal tour-pick-modal">
            <header className="modal__head">
              <div>
                <span className="eyebrow">CURRENT IONIZE</span>
                <h2>{pending.prompt}</h2>
              </div>
            </header>
            <div className="choice-cards">
              {b.backstage
                .filter((c) => pending.candidates.includes(c.uid))
                .map((c) => {
                  const view = tourHandView(c);
                  if (!view) return null;
                  return (
                    <button
                      type="button"
                      key={c.uid}
                      className="choice-card"
                      onClick={() => perform({ type: 'RESOLVE_PENDING', uid: c.uid })}
                    >
                      <CardFace view={view} />
                      <span className="choice-card__cta">选择「{view.name}」</span>
                    </button>
                  );
                })}
            </div>
            <p className="choice-note">选择 1 张 unsettled weather 成员角色卡加入手牌。</p>
          </div>
        </div>
      )}

      {/* 从后台选择卡牌 */}
      {pending?.kind === 'select_backstage' && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="选择后台卡牌">
          <div className="modal choice-modal tour-pick-modal">
            <header className="modal__head">
              <div>
                <span className="eyebrow">BACKSTAGE</span>
                <h2>{pending.prompt}</h2>
              </div>
            </header>
            <div className="choice-cards">
              {b.backstage
                .filter((c) => pending.candidates.includes(c.uid))
                .map((c) => {
                  const view = tourHandView(c);
                  if (!view) return null;
                  return (
                    <button
                      type="button"
                      key={c.uid}
                      className="choice-card"
                      onClick={() => perform({ type: 'RESOLVE_PENDING', uid: c.uid })}
                    >
                      <CardFace view={view} />
                      <span className="choice-card__cta">选择「{view.name}」</span>
                    </button>
                  );
                })}
            </div>
            <p className="choice-note">后台卡牌不参与牌库洗回；「交接」与部分紫卡效果会送入后台。</p>
          </div>
        </div>
      )}

      {/* 牌堆 / 弃牌堆 / 后台查看 */}
      {pileView && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="查看牌堆"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setPileView(null);
          }}
        >
          <div className="modal tour-pile-modal">
            <header className="modal__head">
              <div>
                <span className="eyebrow">
                  {pileView === 'deck' ? 'DECK' : pileView === 'discard' ? 'DISCARD' : 'BACKSTAGE'}
                </span>
                <h2>
                  {pileView === 'deck' ? '牌库' : pileView === 'discard' ? '弃牌堆' : '后台'}（{pileList.length} 张）
                </h2>
              </div>
              <button type="button" className="icon-btn" onClick={() => setPileView(null)} aria-label="关闭">
                ✕
              </button>
            </header>
            <p className="muted">
              {pileView === 'deck'
                ? '牌库顺序已隐藏（仅列出所含卡牌）；抽空时弃牌堆会洗回牌库；两者皆空则触发哑火。'
                : pileView === 'discard'
                  ? '即兴法术、被破坏的角色、被替换的节目 / 场地都会进入弃牌堆。'
                  : '因「交接」或效果送入后台的牌；不触发谢幕，不参与牌库洗回。'}
            </p>
            {pileList.length === 0 ? (
              <p className="tour-pile-empty">空空如也。</p>
            ) : (
              <div className="tour-pile-grid">
                {[...pileList]
                  .sort((x, y) => x.cardId.localeCompare(y.cardId))
                  .map((c) => {
                    const view = tourHandView(c);
                    if (!view) return null;
                    return (
                      <button
                        type="button"
                        key={c.uid}
                        className="tour-pile-card"
                        title={`${view.name}${c.upgraded ? '（已精进）' : ''}`}
                        onClick={() =>
                          setDetail({
                            view,
                            flipView: duelFlip(c.cardId),
                            note: '查看牌堆中的卡牌详情；可翻到共演面对照。',
                          })
                        }
                      >
                        <CardFace view={view} />
                      </button>
                    );
                  })}
              </div>
            )}
            <footer className="modal__foot">
              <span className="muted">共 {pileList.length} 张</span>
              <button type="button" className="primary-btn" onClick={() => setPileView(null)}>
                关闭
              </button>
            </footer>
          </div>
        </div>
      )}

      {/* 结束回合确认 */}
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
              结束之后，敌方将执行意图「<b>{intent.text}</b>」；若为压力意图，你需要选择角色迎击。
            </p>
            <p className="confirm-modal__sub">
              回合结束时高扬清空，并弃掉全部手牌；敌方行动后你的下回合将抽 5 张（手牌上限 9）。
            </p>
            <div className="confirm-modal__actions">
              <button type="button" className="ghost-btn" onClick={() => setConfirmEnd(false)}>
                继续行动
              </button>
              <button type="button" className="primary-btn" onClick={doEndTurn}>
                结束回合 →
              </button>
            </div>
          </div>
        </div>
      )}

      <CardDetailModal
        view={detail?.view ?? null}
        flipView={detail?.flipView ?? null}
        flipLabel="翻到共演面"
        flipBackLabel="翻回巡演面"
        note={detail?.note}
        onClose={() => setDetail(null)}
      />
      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}
