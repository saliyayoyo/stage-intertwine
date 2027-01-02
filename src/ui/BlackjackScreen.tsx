import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { HEROES, HERO_MAP } from '../game/data';
import {
  applyBjAction,
  BJ_UPGRADE_MAP,
  BJ_PERK_MAP,
  bjActivePlayer,
  bjActivePerkError,
  bjBanker,
  bjHiddenScore,
  bjIsBankerTurn,
  bjIsBlackjack,
  bjPlayerLimit,
  bjPlayerTotal,
  bjRanking,
  createBlackjack,
  type BjAction,
  type BjPlayer,
  type BjState,
  type BjUpgradeId,
} from '../game/lounge/blackjack';
import { playSfx } from '../game/audio';
import { chooseBjAiAction, isBjAiTurn } from '../game/ai/blackjack';
import { HeroAvatar } from './HeroPortrait';
import { Icon } from './Icon';
import { PlayingCard } from './PlayingCard';
import { BJ_PERK_RULES, BJ_RULES } from './blackjackRules';

/** 座位名牌上的初始特长标签（悬停 title 显示完整说明） */
function SeatPerkLine({ player, state }: { player: BjPlayer; state: BjState }) {
  const perk = BJ_PERK_MAP[player.heroId];
  if (!perk || state.perksEnabled === false) return null;
  const once = perk.limitLabel.includes('每局 1 次');
  const used = once && !!player.usedPerk;
  return (
    <span
      className={`bj-seat-perk-line ${used ? 'is-used' : ''}`}
      title={`初始特长 · ${perk.name}（${perk.limitLabel}）：${perk.text}`}
    >
      ✦ {perk.name}
      {once ? (used ? ' · 已用' : ' · 可用') : ''}
    </span>
  );
}

function handTotalText(state: BjState, p: BjPlayer): string {
  if (p.hand.length === 0) return '—';
  const total = bjPlayerTotal(p);
  const limit = bjPlayerLimit(state, p);
  const hidden = bjHiddenScore(p);
  if (p.status === 'bust') return `爆牌 ${total} / ${limit}`;
  return `${total}/${limit}${hidden > 0 ? ` · 藏 ${hidden}` : ''}`;
}

function roundPointsText(p: BjPlayer): string {
  if (p.status === 'bust') return '爆牌 · 本局 +0';
  return `本局 +${p.roundPoints}`;
}

function seatStateText(p: BjPlayer, active: boolean, phase: BjState['phase']): string {
  if (phase === 'ready') return '准备';
  if (active) {
    if (phase === 'magic') return '魔术手';
    if (phase === 'upgrade') return '选强化';
    if (phase === 'perk') return '特长选择';
    return '行动中';
  }
  if (p.status === 'bust') return '爆牌 · 本局 0 分';
  if (p.status === 'stand' || p.status === 'banker') return '已停牌';
  if (phase === 'upgrade') return '等待选强化';
  return '本轮已选';
}

function UpgradeChips({ ids }: { ids: BjUpgradeId[] }) {
  if (ids.length === 0) return null;
  return (
    <span className="bj-upgrades" aria-label="已获得强化">
      {ids.map((id) => (
        <em key={id} title={BJ_UPGRADE_MAP[id].text}>
          {BJ_UPGRADE_MAP[id].name}
        </em>
      ))}
    </span>
  );
}

function useToast(): [string | null, (msg: string | null) => void] {
  const [toast, setToast] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const show = (msg: string | null) => {
    setToast(msg);
    if (timer.current) clearTimeout(timer.current);
    if (msg) timer.current = setTimeout(() => setToast(null), 2800);
  };
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );
  return [toast, show];
}

/**
 * 休息室 · 21 点牌桌界面（2–4 人热座 · 小偶像轮流坐庄 · 积分制 · 全员手操）
 * 每局由一位偶像坐庄（按座位轮换，每位偶像各坐庄 1 局）；闲家依次要牌 / 停牌后，
 * 无论身份（庄家 / 闲家）每人初始只发 1 张（庄家 1 张暗置）；闲家依次要牌 / 停牌后，
 * 庄家翻开暗牌并由本人手操要牌 / 停牌（为之后多人各自操作自己的座位做准备）。
 * 未爆牌的手牌点数计入总分，爆牌本局 0 分；全部局数后按总分排行。
 */
export function BlackjackScreen({
  heroIds,
  seed,
  totalRounds,
  thinkSeconds,
  onBack,
  onRestart,
  onSetup,
  externalState,
  onlineSeat,
  onlineHost = false,
  onlineAction,
  onlineLeftMs,
  spectator = false,
  aiSeats,
}: {
  heroIds: string[];
  seed: number;
  totalRounds: number;
  thinkSeconds: number;
  onBack: () => void;
  onRestart: () => void;
  onSetup: () => void;
  externalState?: BjState;
  onlineSeat?: number | 'spec';
  onlineHost?: boolean;
  onlineAction?: (action: BjAction) => boolean;
  onlineLeftMs?: number;
  spectator?: boolean;
  aiSeats?: number[];
}) {
  const [localState, setLocalState] = useState<BjState>(() =>
    externalState ?? createBlackjack(heroIds, seed, { totalRounds, thinkSeconds }),
  );
  const state = externalState ?? localState;
  const online = !!onlineAction;
  const [onlineLeft, setOnlineLeft] = useState<number | null>(null);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [remainingMs, setRemainingMs] = useState<number | null>(null);
  const [toast, showToast] = useToast();
  const logRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = logRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [state.log.length]);

  useEffect(() => {
    if (!rulesOpen && !confirmLeave) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setRulesOpen(false);
        setConfirmLeave(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [rulesOpen, confirmLeave]);

  const act = (action: BjAction): boolean => {
    if (onlineAction) {
      if (spectator) return false;
      switch (action.type) {
        case 'DEAL':
          playSfx('shuffle');
          break;
        case 'USE_PERK':
          playSfx('turn');
          break;
        case 'HIT':
          playSfx('deal');
          break;
        case 'STAND':
          playSfx('click');
          break;
        case 'TIMEOUT':
          playSfx('cancel');
          break;
        case 'NEXT_ROUND':
          playSfx('turn');
          break;
      }
      return onlineAction(action);
    }
    const res = applyBjAction(state, action);
    if (!res.ok) {
      showToast(res.error);
      playSfx('cancel');
      return false;
    }
    setLocalState(res.state);
    switch (action.type) {
      case 'DEAL':
        playSfx('shuffle');
        break;
      case 'USE_PERK':
        playSfx('turn');
        break;
      case 'HIT':
        playSfx('deal');
        break;
      case 'STAND':
        playSfx('click');
        break;
      case 'TIMEOUT':
        playSfx('cancel');
        break;
      case 'NEXT_ROUND':
        playSfx('turn');
        break;
    }
    if (res.state.phase === 'settled' && action.type !== 'NEXT_ROUND') {
      playSfx('chip');
      if (res.state.round >= res.state.totalRounds) playSfx('victory');
    }
    return true;
  };
  const actRef = useRef(act);
  actRef.current = act;

  useEffect(() => {
    if (!aiSeats || aiSeats.length === 0 || externalState) return;
    if (!isBjAiTurn(state, aiSeats)) return;
    const id = window.setTimeout(() => {
      const action = chooseBjAiAction(state, state.activeSeat as number);
      if (action) act(action);
    }, 650);
    return () => window.clearTimeout(id);
  }, [state, aiSeats, externalState]);

  // 行动思考倒计时：按「轮次 + 庄家 + 当前行动座位」计时，同回合内要牌不重置；超时自动停牌
  const turnKey =
    (state.phase === 'playing' ||
      state.phase === 'magic' ||
      state.phase === 'upgrade' ||
      state.phase === 'perk') &&
    state.activeSeat !== null
      ? `${state.round}:${state.decisionRound}:${state.phase}:${state.activeSeat}:${state.pendingPerk?.serial ?? 0}`
      : null;
  useEffect(() => {
    if (!turnKey || state.thinkSeconds <= 0) {
      setRemainingMs(null);
      return;
    }
    if (online) {
      // 联机：倒计时由服务端权威触发，本地只负责显示
      setRemainingMs(null);
      return;
    }
    const total = state.thinkSeconds * 1000;
    const endAt = Date.now() + total;
    setRemainingMs(total);
    let fired = false;
    const tick = () => {
      const left = Math.max(0, endAt - Date.now());
      setRemainingMs(left);
      if (left <= 0 && !fired) {
        fired = true;
        actRef.current({ type: 'TIMEOUT' });
      }
    };
    const id = window.setInterval(tick, 100);
    return () => window.clearInterval(id);
  }, [turnKey, state.thinkSeconds, online]);

  // 联机倒计时：每次收到服务端快照时对齐，本地平滑递减
  useEffect(() => {
    if (onlineLeftMs !== undefined) setOnlineLeft(onlineLeftMs);
  }, [onlineLeftMs, turnKey]);

  useEffect(() => {
    if (onlineLeftMs === undefined) return;
    const id = window.setInterval(() => {
      setOnlineLeft((v) => (v === null ? v : Math.max(0, v - 250)));
    }, 250);
    return () => window.clearInterval(id);
  }, [onlineLeftMs]);

  const n = state.players.length;
  const banker = bjBanker(state);
  const bankerHero = HERO_MAP[banker.heroId] ?? HEROES[0];
  const others = state.players.filter((p) => p.seat !== state.bankerSeat);
  const active = bjActivePlayer(state);
  const activeHero = active ? HERO_MAP[active.heroId] ?? HEROES[0] : null;
  const bankerTurn = bjIsBankerTurn(state);
  const holeHidden =
    (state.phase === 'playing' ||
      state.phase === 'magic' ||
      state.phase === 'upgrade' ||
      state.phase === 'perk') &&
    !state.holeRevealed;
  const aiTurn =
    !online &&
    (state.phase === 'playing' ||
      state.phase === 'magic' ||
      state.phase === 'upgrade' ||
      state.phase === 'perk') &&
    !!aiSeats?.includes(state.activeSeat ?? -1);
  const finish = state.phase === 'settled' && state.round >= state.totalRounds;
  const upgradeDue =
    state.phase === 'settled' && state.round < state.totalRounds && state.round % n === 0;
  const ranking = useMemo(() => bjRanking(state), [state]);
  const activeIsViewer =
    !online || (onlineSeat !== 'spec' && onlineSeat === state.activeSeat);

  let bankerTotalLabel = '等待发牌';
  let bankerBust = false;
  let bankerBlackjack = false;
  if (banker.hand.length > 0) {
    const total = bjPlayerTotal(banker);
    const limit = bjPlayerLimit(state, banker);
    const hidden = bjHiddenScore(banker);
    if (holeHidden) {
      bankerTotalLabel = '暗牌未翻';
    } else if (bjIsBlackjack(banker.hand)) {
      bankerBlackjack = true;
      bankerTotalLabel = `21 / ${limit}`;
    } else {
      bankerBust = banker.status === 'bust' || total > limit;
      bankerTotalLabel = bankerBust
        ? `爆牌 ${total} / ${limit}`
        : `${total}/${limit}${hidden ? ` · 藏 ${hidden}` : ''}`;
    }
  }

  const nextBankerSeat = state.round % n;
  const nextBankerHero = HERO_MAP[state.players[nextBankerSeat].heroId] ?? HEROES[0];
  const champions = ranking.filter((r) => r.rank === 1);
  const championText = champions.map((r) => HERO_MAP[r.heroId]?.name ?? HEROES[0].name).join('、');

  const phasePill =
    state.phase === 'ready'
      ? '准备发牌'
      : state.phase === 'playing'
        ? '共同选择'
        : state.phase === 'magic'
          ? '魔术手'
          : state.phase === 'perk'
            ? '特长抉择'
            : state.phase === 'upgrade'
              ? '强化选择'
              : finish
                ? '终场结算'
                : '本局结算';

  const activePerk = active ? BJ_PERK_MAP[active.heroId] : undefined;
  const activePerkErr = active ? bjActivePerkError(state, active.seat) : null;
  const canUseActivePerk =
    !!active &&
    !!activePerk &&
    activePerk.mode === 'active' &&
    !activePerkErr &&
    activeIsViewer &&
    !aiTurn;

  const shownMs = onlineLeftMs !== undefined ? onlineLeft : remainingMs;
  const remainingSec = shownMs !== null ? Math.ceil(shownMs / 1000) : null;
  const midBase =
    state.phase === 'ready'
      ? `第 ${state.round} 局 · 玩家 ${state.bankerSeat + 1}（${bankerHero.name}）坐庄 · 点击发牌开始`
      : state.phase === 'playing'
        ? active && activeHero
          ? `第 ${state.decisionRound} 次共同选择 · ${
              bankerTurn ? `庄家 玩家 ${active.seat + 1}` : `玩家 ${active.seat + 1}`
            } · ${activeHero.name} 选择中`
          : '等待行动…'
        : state.phase === 'magic'
          ? active && activeHero
            ? `魔术手 · ${activeHero.name} 决定是否把抽到的牌换成 7`
            : '魔术手待选择…'
          : state.phase === 'perk'
            ? active && activeHero
              ? `${activePerk?.name ?? '特长'} · ${activeHero.name} 正在选择`
              : '特长选择中…'
          : state.phase === 'upgrade'
            ? active
              ? `第 ${state.round} 局结束 · 强化选择：玩家 ${active.seat + 1}`
              : '强化选择…'
            : finish
              ? `${state.totalRounds} 局全部完成 · 按总分排行`
              : `第 ${state.round} 局结算 · 本局点数已计入总分`;
  const midText =
    (state.phase === 'playing' ||
      state.phase === 'magic' ||
      state.phase === 'upgrade' ||
      state.phase === 'perk') &&
    remainingSec !== null
      ? `${midBase} · 思考 ${remainingSec} 秒`
      : midBase;

  return (
    <div className="subscreen lounge-screen bj-screen">
      <header className="sub-top bj-topbar">
        <div className="sub-top__left">
          <button type="button" className="ghost-btn small icon-gap" onClick={() => setConfirmLeave(true)}>
            <Icon name="arrow-left" size={13} /> 离开牌桌
          </button>
          <div className="builder-title">
            <strong>21 点</strong>
            <small>LOUNGE · BLACKJACK · 轮流坐庄 · 积分制</small>
          </div>
        </div>
        <div className="sub-top__right bj-topbar__right">
          <span className="bj-round-pill">
            第 <b>{state.round}</b> / {state.totalRounds} 局
          </span>
          <span className="bj-round-pill bj-round-pill--think icon-gap">
            <Icon name="alarm" size={12} />
            思考 {state.thinkSeconds > 0 ? `${state.thinkSeconds} 秒` : '不限时'}
          </span>
          <span className={`bj-phase-pill bj-phase-pill--${state.phase}`}>{phasePill}</span>
          <button type="button" className="ghost-btn small icon-gap" onClick={() => setRulesOpen(true)}>
            <Icon name="book" size={13} /> 规则
          </button>
        </div>
      </header>

      <main className="bj-main">
        <section className="bj-table panel" aria-label="21 点牌桌">
          <div className="bj-table__inner">
            <div className="bj-table__watermark" aria-hidden="true">
              <span><Icon name="suit-spade" size="1em" /></span>
              <strong>21</strong>
              <span><Icon name="suit-heart" size="1em" /></span>
              <small>BLACKJACK</small>
            </div>

            <div
              className={`bj-dealer bj-banker bj-seat-color--${bankerHero.color} ${bankerTurn ? 'is-active' : ''}`}
              aria-label={`本轮庄家 玩家 ${state.bankerSeat + 1} ${bankerHero.name}${bankerTurn ? ' 行动中' : ''}`}
            >
              <div className="bj-banker__left">
                <span className="bj-dealer__badge">
                  <Icon name="crown" size={13} /> 本轮庄家 <em>· 玩家 {state.bankerSeat + 1}{bankerTurn ? ' · 行动中' : ''}</em>
                </span>
                <div className="bj-banker__id">
                  <span className="bj-banker__avatar">
                    <HeroAvatar heroId={bankerHero.id} fallback={bankerHero.icon} />
                  </span>
                  <div className="bj-banker__name">
                    <strong>{bankerHero.name}</strong>
                    <small>坐庄偶像 · 本人手操要牌 / 停牌</small>
                    <SeatPerkLine player={banker} state={state} />
                  </div>
                </div>
                <div className="bj-banker__meta">
                  <span className="bj-banker__score" title={`累计总分 ${banker.score}`}>
                    <Icon name="star" size={13} /> 累计 {banker.score}
                  </span>
                  <span className={`bj-total-pill ${bankerBust ? 'is-bust' : ''}`}>{bankerTotalLabel}</span>
                  {state.phase === 'settled' && (
                    <span className={`bj-round-gain ${banker.roundPoints === 0 ? 'is-zero' : ''}`}>
                      {bankerBlackjack ? '黑杰克' : bankerBust ? '爆牌' : '本局'} +{banker.roundPoints}
                    </span>
                  )}
                  <UpgradeChips ids={banker.upgrades} />
                </div>
              </div>
              <div className="bj-dealer__hand" aria-label="庄家手牌">
                {banker.hand.length === 0 ? (
                  <span className="bj-waiting">等待发牌…</span>
                ) : (
                  banker.hand.map((c, i) => (
                    <span key={c.id} className={`bj-card-slot ${c.hidden ? 'is-hidden-card' : ''}`}>
                      <PlayingCard card={c} faceDown={holeHidden} size="lg" index={i} />
                      {c.hidden && <em className="bj-card__hide">藏</em>}
                    </span>
                  ))
                )}
              </div>
            </div>

            <div className="bj-table__mid" aria-live="polite">
              <span className="bj-table__ribbon">{midText}</span>
            </div>

            <div
              className={`bj-seats ${others.length === 1 ? 'bj-seats--duo' : ''}`}
              style={{ '--bj-cols': others.length } as CSSProperties}
              aria-label={`同桌玩家座位（${others.length} 人）`}
            >
              {others.map((p) => {
                const hero = HERO_MAP[p.heroId] ?? HEROES[0];
                const isActive =
                  (state.phase === 'playing' ||
                    state.phase === 'magic' ||
                    state.phase === 'upgrade' ||
                    state.phase === 'perk') &&
                  state.activeSeat === p.seat;
                return (
                  <article
                    key={p.seat}
                    className={`bj-seat bj-seat-color--${hero.color} ${isActive ? 'is-active' : ''} ${
                      p.status === 'bust' ? 'is-bust' : ''
                    } ${p.status === 'blackjack' ? 'is-blackjack' : ''}`}
                    aria-label={`玩家 ${p.seat + 1} ${hero.name}`}
                  >
                    <header className="bj-seat__top">
                      <span className="bj-seat__avatar">
                        <HeroAvatar heroId={hero.id} fallback={hero.icon} />
                      </span>
                      <div className="bj-seat__who">
                        <small>
                          玩家 {p.seat + 1}
                          {isActive ? ' · 行动中' : ''}
                        </small>
                        <strong>{hero.name}</strong>
                        <SeatPerkLine player={p} state={state} />
                      </div>
                      <span className="bj-seat__score" title={`累计总分 ${p.score}`}>
                        <Icon name="star" size={12} /> 累计 {p.score}
                      </span>
                    </header>

                    <div className="bj-seat__hand" aria-label={`玩家 ${p.seat + 1} 的手牌`}>
                      {p.hand.length === 0 ? (
                        <span className="bj-waiting">等待发牌</span>
                      ) : (
                        p.hand.map((c, i) => (
                          <span key={c.id} className={`bj-card-slot ${c.hidden ? 'is-hidden-card' : ''}`}>
                            <PlayingCard card={c} size="sm" index={i} />
                            {c.hidden && <em className="bj-card__hide">藏</em>}
                          </span>
                        ))
                      )}
                    </div>

                    <footer className="bj-seat__bottom">
                      <span className={`bj-total-pill ${p.status === 'bust' ? 'is-bust' : ''}`}>
                        {handTotalText(state, p)}
                      </span>
                      {p.upgrades.length > 0 && <UpgradeChips ids={p.upgrades} />}
                      {state.phase === 'settled' ? (
                        <span className={`bj-round-gain ${p.roundPoints === 0 ? 'is-zero' : ''}`}>
                          {roundPointsText(p)}
                        </span>
                      ) : (
                        <span className="bj-seat__state">{seatStateText(p, isActive, state.phase)}</span>
                      )}
                    </footer>
                  </article>
                );
              })}
            </div>
          </div>
        </section>

        <aside className="bj-side">
          <section className="bj-command-panel panel">
            {state.phase === 'ready' && (
              <div className="bj-command">
                <span className="eyebrow">
                  READY · 第 {state.round} / {state.totalRounds} 局
                </span>
                <h2>准备发牌</h2>
                <div className="bj-command__banker">
                  <span className={`bj-command__banker-avatar bj-seat-color--${bankerHero.color}`}>
                    <HeroAvatar heroId={bankerHero.id} fallback={bankerHero.icon} />
                  </span>
                  <div>
                    <small>本轮庄家 · 玩家 {state.bankerSeat + 1}</small>
                    <strong>{bankerHero.name} 坐庄</strong>
                  </div>
                  <Icon name="crown" size={14} />
                </div>
                <p className="bj-command__hint">
                  发牌时每人初始 1 张（庄家暗置）。之后进入「共同选择」：所有偶像每轮各选择一次要牌或停牌，
                  未停牌且未爆牌的人进入下一轮继续选择，直到全员停牌或爆牌；庄家排在每轮最后。
                  未爆牌的手牌点数计入总分，爆牌本局 0 分。
                  {state.thinkSeconds > 0
                    ? `本桌行动思考限时 ${state.thinkSeconds} 秒，超时自动停牌。`
                    : '本桌思考时间不限时。'}
                </p>
                <button
                  type="button"
                  className="primary-btn huge bj-command__main icon-gap"
                  disabled={online && !onlineHost}
                  onClick={() => act({ type: 'DEAL' })}
                >
                  <Icon name="cards" size={15} />{' '}
                  {online && !onlineHost ? '等待房主发牌' : `发牌 · 开始第 ${state.round} 局`}
                </button>
              </div>
            )}

            {state.phase === 'playing' && active && activeHero && (
              <div className={`bj-command bj-command--turn bj-seat-color--${activeHero.color}`}>
                <span className="eyebrow">
                  {bankerTurn ? `BANKER · 玩家 ${active.seat + 1}` : `PLAYER ${active.seat + 1}`} · 第 {state.round} / {state.totalRounds} 局 · 第 {state.decisionRound} 次共同选择
                </span>
                <h2>{bankerTurn ? '庄家行动' : '行动中'}</h2>
                <div className="bj-turn">
                  <span className="bj-turn__avatar">
                    <HeroAvatar heroId={activeHero.id} fallback={activeHero.icon} />
                  </span>
                  <div className="bj-turn__who">
                    <small>{aiTurn ? `AI · 玩家 ${active.seat + 1} 自动行动` : `热座 · 轮到${bankerTurn ? '庄家 · ' : ''}玩家 ${active.seat + 1} 本人操作`}</small>
                    <strong>{activeHero.name}</strong>
                  </div>
                  <span className="bj-turn__total">
                    {bjPlayerTotal(active)} / {bjPlayerLimit(state, active)} 点
                  </span>
                </div>
                {state.thinkSeconds > 0 && shownMs !== null && (
                  <div
                    className={`bj-timer ${shownMs <= 5000 ? 'is-urgent' : ''}`}
                    role="timer"
                    aria-label={`行动思考时间剩余 ${Math.ceil(shownMs / 1000)} 秒`}
                  >
                    <span className="bj-timer__label">思考时间</span>
                    <span className="bj-timer__track" aria-hidden="true">
                      <span
                        className="bj-timer__fill"
                        style={{
                          width: `${Math.max(0, Math.min(100, (shownMs / (state.thinkSeconds * 1000)) * 100))}%`,
                        }}
                      />
                    </span>
                    <b className="bj-timer__num">{Math.ceil(shownMs / 1000)}</b>
                    <small>秒</small>
                  </div>
                )}
                {activePerk && state.perksEnabled !== false && (
                  <div className={`bj-turn-perk ${activePerk.mode === 'active' ? 'is-active' : ''}`} data-perk-id={activePerk.id}>
                    <div className="bj-turn-perk__head">
                      <Icon name="sparkles" size={12} />
                      <b>{activePerk.name}</b>
                      <em>{activePerk.limitLabel}</em>
                    </div>
                    <p>{activePerk.text}</p>
                    {activePerk.mode === 'active' &&
                      (activeIsViewer && !aiTurn ? (
                        <>
                          <button
                            type="button"
                            className="bj-perk-use-btn"
                            disabled={!canUseActivePerk}
                            title={activePerkErr ?? `发动「${activePerk.name}」`}
                            data-action="USE_PERK"
                            onClick={() => act({ type: 'USE_PERK' })}
                          >
                            <Icon name="sparkle" size={12} />{' '}
                            {activePerkErr ? activePerkErr : `发动特长 · ${activePerk.name}`}
                          </button>
                        </>
                      ) : (
                        <small className="bj-turn-perk__note">
                          {aiTurn ? 'AI 将根据局势决定是否发动' : `等待玩家 ${active.seat + 1} 决定是否发动`}
                        </small>
                      ))}
                  </div>
                )}
                <div className="bj-actions">
                  {activeIsViewer && !aiTurn ? (
                    <>
                      <button type="button" className="primary-btn icon-gap" onClick={() => act({ type: 'HIT' })}>
                        <Icon name="plus" size={14} /> 要牌
                      </button>
                      <button type="button" className="ghost-btn icon-gap" onClick={() => act({ type: 'STAND' })}>
                        <Icon name="pause" size={13} /> 停牌
                      </button>
                    </>
                  ) : (
                    <span className="bj-waiting">
                      {aiTurn ? 'AI 正在行动…' : `等待 ${activeHero.name} 行动…`}
                    </span>
                  )}
                </div>
                <p className="bj-command__hint">
                  {bankerTurn
                    ? '庄家由本人手操：要牌或停牌；超过 21 点爆牌本局记 0 分，到 21 点自动停牌。'
                    : '把点数尽量打高且不超过 21 点；超过 21 点爆牌，本局记 0 分（不影响已累计分数）。'}
                </p>
              </div>
            )}

            {state.phase === 'magic' && active && activeHero && (
              <div className={`bj-command bj-command--turn bj-seat-color--${activeHero.color}`}>
                <span className="eyebrow">
                  MAGIC HAND · 第 {state.round} / {state.totalRounds} 局 · 第 {state.decisionRound} 次共同选择
                </span>
                <h2>魔术手</h2>
                <div className="bj-turn">
                  <span className="bj-turn__avatar">
                    <HeroAvatar heroId={activeHero.id} fallback={activeHero.icon} />
                  </span>
                  <div className="bj-turn__who">
                    <small>可将抽到的牌换成 1 张 7</small>
                    <strong>{activeHero.name}</strong>
                  </div>
                  <span className="bj-turn__total">
                    {bjPlayerTotal(active)} / {bjPlayerLimit(state, active)} 点
                  </span>
                </div>
                <p className="bj-command__hint">
                  换成 7 后若超过上限仍会爆牌；也可以保留原牌。每轮仅 1 次。
                </p>
                {!activeIsViewer && (
                  <span className="bj-waiting">
                    {aiTurn ? 'AI 正在选择…' : `等待 ${activeHero.name} 选择…`}
                  </span>
                )}
              </div>
            )}

            {state.phase === 'perk' && active && activeHero && (
              <div className={`bj-command bj-command--turn bj-seat-color--${activeHero.color}`}>
                <span className="eyebrow">
                  IDOL PERK · 第 {state.round} / {state.totalRounds} 局 · 第 {state.decisionRound} 次共同选择
                </span>
                <h2>{activePerk?.name ?? '偶像特长'}</h2>
                <div className="bj-turn">
                  <span className="bj-turn__avatar">
                    <HeroAvatar heroId={activeHero.id} fallback={activeHero.icon} />
                  </span>
                  <div className="bj-turn__who">
                    <small>{activePerk?.limitLabel}</small>
                    <strong>{activeHero.name}</strong>
                  </div>
                  <span className="bj-turn__total">
                    {bjPlayerTotal(active)} / {bjPlayerLimit(state, active)} 点
                  </span>
                </div>
                <p className="bj-command__hint">{activePerk?.text}</p>
                {!activeIsViewer && (
                  <span className="bj-waiting">
                    {aiTurn ? 'AI 正在选择…' : `等待 ${activeHero.name} 做出选择…`}
                  </span>
                )}
              </div>
            )}

            {state.phase === 'upgrade' && (
              <div className="bj-command">
                <span className="eyebrow">UPGRADE · 第 {state.round} 局结束</span>
                <h2>强化选择</h2>
                <p className="bj-command__hint">
                  每完成一整轮（所有人都坐过一次庄）后，所有玩家依次从 3 个强化中选 1 个；
                  已选过的不再出现。1 轮局无强化，2 轮局 1 次，3 轮局 2 次。
                </p>
                <span className="bj-waiting">
                  {active
                    ? `等待玩家 ${active.seat + 1}（${HERO_MAP[active.heroId]?.name ?? ''}）选择强化…`
                    : '强化选择中…'}
                </span>
              </div>
            )}

            {state.phase === 'settled' &&
              (finish ? (
                <div className="bj-command bj-command--final">
                  <span className="eyebrow">FINAL · {state.totalRounds} 局全部结束</span>
                  <h2>
                    <Icon name="trophy" size={17} /> 终场排名
                  </h2>
                  <p className="bj-command__hint">
                    总分最高：<b>{championText}</b>（{champions[0]?.score ?? 0} 分）
                  </p>
                  <ol className="bj-rank-list">
                    {ranking.map((r) => {
                      const h = HERO_MAP[r.heroId] ?? HEROES[0];
                      return (
                        <li
                          key={r.seat}
                          className={`bj-rank-item bj-seat-color--${h.color} ${r.rank === 1 ? 'is-champion' : ''}`}
                        >
                          <span className="bj-rank-item__no">
                            {r.rank === 1 ? <Icon name="trophy" size={13} /> : r.rank}
                          </span>
                          <span className="bj-rank-item__avatar">
                            <HeroAvatar heroId={h.id} fallback={h.icon} />
                          </span>
                          <span className="bj-rank-item__who">
                            <small>玩家 {r.seat + 1}</small>
                            <strong>{h.name}</strong>
                          </span>
                          <b className="bj-rank-item__chips">{r.score} 分</b>
                        </li>
                      );
                    })}
                  </ol>
                  <div className="bj-final-actions">
                    {online ? (
                      <>
                        {onlineHost && (
                          <button type="button" className="primary-btn icon-gap" onClick={onRestart}>
                            <Icon name="refresh" size={13} /> 再来一桌
                          </button>
                        )}
                        <button type="button" className="ghost-btn" onClick={onBack}>
                          返回联机大厅
                        </button>
                      </>
                    ) : (
                      <>
                        <button type="button" className="primary-btn icon-gap" onClick={onRestart}>
                          <Icon name="refresh" size={13} /> 再来一桌
                        </button>
                        <button type="button" className="ghost-btn icon-gap" onClick={onSetup}>
                          <Icon name="user" size={12} /> 更换偶像
                        </button>
                        <button type="button" className="ghost-btn" onClick={onBack}>
                          返回休息室
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ) : (
                <div className="bj-command bj-command--settled">
                  <span className="eyebrow">
                    ROUND {state.round} / {state.totalRounds} · 结算完成
                  </span>
                  <h2>第 {state.round} 局结束</h2>
                  <div className="bj-command__banker">
                    <span className={`bj-command__banker-avatar bj-seat-color--${nextBankerHero.color}`}>
                      <HeroAvatar heroId={nextBankerHero.id} fallback={nextBankerHero.icon} />
                    </span>
                    <div>
                      <small>下局庄家 · 玩家 {nextBankerSeat + 1}</small>
                      <strong>轮到 {nextBankerHero.name} 坐庄</strong>
                    </div>
                    <Icon name="crown" size={14} />
                  </div>
                  <p className="bj-command__hint">
                    {upgradeDue
                      ? '本局点数已计入总分。完成一整轮坐庄，所有玩家将依次从 3 个强化中选择 1 个。'
                      : `本局点数已计入总分（爆牌本局 0 分）。下一局换 ${nextBankerHero.name} 坐庄，点击继续。`}
                  </p>
                  <button
                    type="button"
                    className="primary-btn huge bj-command__main icon-gap"
                    disabled={online && !onlineHost}
                    onClick={() => act({ type: 'NEXT_ROUND' })}
                  >
                    {online && !onlineHost
                      ? '等待房主继续'
                      : upgradeDue
                        ? '进入强化选择'
                        : `下一局 · 第 ${state.round + 1} 局`}{' '}
                    <Icon name="arrow-right" size={15} />
                  </button>
                </div>
              ))}
          </section>

          <section className="bj-log-panel panel">
            <header className="panel-head">
              <h3>牌桌记录</h3>
              <span className="panel-sub">LOG</span>
            </header>
            <div className="bj-log" ref={logRef}>
              {state.log.map((line, i) => (
                <p key={`${i}-${line}`} className="bj-log__line">
                  {line}
                </p>
              ))}
            </div>
          </section>
        </aside>
      </main>

      {state.phase === 'upgrade' && active && activeIsViewer && !aiTurn && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="选择强化">
          <div className="modal bj-upgrade-modal">
            <header className="modal__head">
              <div>
                <span className="eyebrow">UPGRADE · 第 {state.round} 局结束</span>
                <h2>玩家 {active.seat + 1} · 选择强化</h2>
              </div>
              <span className="mulligan-count">3 选 1</span>
            </header>
            <p className="mulligan-lead">
              已获得的强化不会再次出现。选择后下一位玩家继续；全部选完后进入下一局。
            </p>
            <div className="bj-upgrade-list">
              {(state.upgradeOffers[active.seat] || []).map((id) => (
                <button
                  key={id}
                  type="button"
                  className="bj-upgrade-card"
                  onClick={() => act({ type: 'PICK_UPGRADE', id })}
                >
                  <strong>{BJ_UPGRADE_MAP[id].name}</strong>
                  <span>{BJ_UPGRADE_MAP[id].text}</span>
                </button>
              ))}
            </div>
            <footer className="modal__foot">
              <span className="muted">
                已获得：{active.upgrades.length > 0 ? active.upgrades.map((id) => BJ_UPGRADE_MAP[id].name).join('、') : '无'}
              </span>
            </footer>
          </div>
        </div>
      )}

      {state.phase === 'magic' && state.pendingMagic && active && activeIsViewer && !aiTurn && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="魔术手">
          <div className="modal bj-magic-modal">
            <header className="modal__head">
              <div>
                <span className="eyebrow">MAGIC HAND · 第 {state.decisionRound} 次共同选择</span>
                <h2>魔术手 · 是否换成 7？</h2>
              </div>
              <span className="mulligan-count">
                {bjPlayerTotal(active)} / {bjPlayerLimit(state, active)}
              </span>
            </header>
            <div className="bj-magic-body">
              <div className="bj-magic-card">
                {(() => {
                  const card = active.hand.find((c) => c.id === state.pendingMagic?.cardId);
                  return card ? <PlayingCard card={card} size="lg" /> : null;
                })()}
                <span className="bj-magic-arrow">→</span>
                <div className="bj-magic-seven">7</div>
              </div>
              <p className="mulligan-lead">
                换成 7 后重新计算点数；如果超过上限仍会爆牌。也可以保留原牌。
              </p>
            </div>
            <div className="modal__foot bj-magic-actions">
              <button type="button" className="ghost-btn" onClick={() => act({ type: 'MAGIC_KEEP' })}>
                保留原牌
              </button>
              <button type="button" className="primary-btn" onClick={() => act({ type: 'MAGIC_REPLACE' })}>
                换成 7
              </button>
            </div>
          </div>
        </div>
      )}

      {state.phase === 'perk' && state.pendingPerk && active && activeIsViewer && !aiTurn && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label={state.pendingPerk.sourceName}>
          <div className="modal bj-perk-modal">
            <header className="modal__head">
              <div>
                <span className="eyebrow">IDOL PERK · 初始特长</span>
                <h2>
                  {state.pendingPerk.kind === 'haruka_pick'
                    ? '星之指引 · 选择 1 张加入手牌'
                    : '月下低语 · 选择 1 张手牌放回牌堆底'}
                </h2>
              </div>
              <span className="mulligan-count">
                {bjPlayerTotal(active)} / {bjPlayerLimit(state, active)}
              </span>
            </header>
            {state.pendingPerk.kind === 'haruka_pick' ? (
              <div className="bj-perk-body">
                <div className="bj-perk-cards">
                  {(state.pendingPerk.cards ?? []).map((c, idx) => (
                    <button
                      type="button"
                      key={`${c.id}-${idx}`}
                      className="bj-perk-card-btn"
                      data-perk-choice={String(idx)}
                      onClick={() => act({ type: 'PERK_CHOICE', choice: String(idx) })}
                    >
                      <PlayingCard card={c} size="lg" />
                      <span>选这张加入手牌</span>
                    </button>
                  ))}
                </div>
                <p className="mulligan-lead">
                  选中的牌加入手牌并结算点数；未选中的那张会悄悄放回牌堆底（联机时对手看不到你放弃了哪张牌）。
                </p>
              </div>
            ) : (
              <div className="bj-perk-body">
                <div className="bj-perk-cards bj-perk-cards--hand">
                  {active.hand.map((c, idx) => (
                    <button
                      type="button"
                      key={`${c.id}-${idx}`}
                      className="bj-perk-card-btn"
                      data-perk-choice={String(idx)}
                      onClick={() => act({ type: 'PERK_CHOICE', choice: String(idx) })}
                    >
                      <PlayingCard card={c} size="lg" />
                      <span>{c.hidden ? '小藏牌 · 放回牌堆底' : '把这张放回牌堆底'}</span>
                    </button>
                  ))}
                </div>
                <p className="mulligan-lead">
                  选中一张移回牌堆底，其余手牌保留；随后轮到下一位偶像行动。
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {rulesOpen && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="21 点规则"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setRulesOpen(false);
          }}
        >
          <div className="modal bj-rules-modal">
            <header className="modal__head">
              <div>
                <span className="eyebrow">BLACKJACK · RULES</span>
                <h2>21 点 · 基础规则（积分制）</h2>
              </div>
              <button type="button" className="icon-btn" onClick={() => setRulesOpen(false)} aria-label="关闭规则">
                ✕
              </button>
            </header>
            <ul className="bj-rule-list bj-rule-list--modal">
              {BJ_RULES.map((r) => (
                <li key={r.title}>
                  <b>{r.title}</b>
                  <span>{r.text}</span>
                </li>
              ))}
            </ul>
            <div className="bj-rule-perks">
              <h3>
                <Icon name="sparkles" size={13} /> 本店偶像初始特长一览
              </h3>
              <ul className="bj-rule-list bj-rule-list--modal" data-perk-rule-list="modal">
                {BJ_PERK_RULES.map((r) => (
                  <li key={r.title}>
                    <b>{r.title}</b>
                    <span>{r.text}</span>
                  </li>
                ))}
              </ul>
            </div>
            <footer className="modal__foot">
              <span className="muted">小偶像轮流坐庄 · 全员手操 · 偶像自带初始特长 · 积分制（无筹码）。</span>
              <button type="button" className="primary-btn" onClick={() => setRulesOpen(false)}>
                明白了
              </button>
            </footer>
          </div>
        </div>
      )}

      {confirmLeave && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="离开牌桌确认"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setConfirmLeave(false);
          }}
        >
          <div className="modal confirm-modal">
            <span className="eyebrow">LEAVE TABLE?</span>
            <h2>离开牌桌？</h2>
            <p>
              当前牌局（第 {state.round} / {state.totalRounds} 局）尚未结束，离开后本桌进度不会保留。
            </p>
            <div className="confirm-modal__actions">
              <button type="button" className="ghost-btn" onClick={() => setConfirmLeave(false)}>
                继续牌局
              </button>
              <button
                type="button"
                className="primary-btn"
                onClick={() => {
                  setConfirmLeave(false);
                  onBack();
                }}
              >
                确认离开
              </button>
            </div>
          </div>
        </div>
      )}

      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}
