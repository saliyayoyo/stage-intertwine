import { useEffect, useMemo, useRef, useState } from 'react';
import { HEROES, HERO_MAP } from '../game/data';
import type { SavedDeck } from '../game/decks';
import type { GameSettings } from '../game/settings';
import type { BjState } from '../game/lounge/blackjack';
import type { GameState } from '../game/types';
import {
  NET_VERSION,
  normalizeRoomCode,
  type NetMode,
  type RoomSnapshot,
  type S2C,
} from '../net/protocol';
import { NetClient, resolveServerUrl, saveServerUrl, type NetStatus } from '../net/client';
import { hashPayload } from '../net/redact';
import { relayWsUrl, type DesktopState } from '../desktop';
import { GameScreen } from './GameScreen';
import { BlackjackScreen } from './BlackjackScreen';
import { Icon } from './Icon';
import { HeroAvatar } from './HeroPortrait';
import {
  IDENTITY_MAX_LENGTH,
  IDENTITY_ROLE_NAME,
  normalizeNickname,
  type PlayerIdentity,
} from '../game/identity';

interface GameView {
  mode: NetMode;
  state: GameState | BjState;
  engineSeat: number;
  remainingMs: number;
}

interface Session {
  url: string;
  code: string;
  token: string;
  name: string;
  mode: NetMode;
}

const SESSION_KEY = 'stage-intertwine:net:session';

function loadSession(): Session | null {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Session;
    if (!parsed?.code || !parsed?.token) return null;
    return parsed;
  } catch {
    return null;
  }
}

function saveSession(session: Session): void {
  try {
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
  } catch {
    /* ignore */
  }
}

function clearSession(): void {
  try {
    sessionStorage.removeItem(SESSION_KEY);
  } catch {
    /* ignore */
  }
}

function statusText(status: NetStatus): string {
  switch (status) {
    case 'connecting':
      return '连接中…';
    case 'open':
      return '已连接';
    case 'reconnecting':
      return '重连中…';
    case 'closed':
      return '已断开';
    default:
      return '未连接';
  }
}

function roomConfigText(room: RoomSnapshot): string {
  if (room.mode === 'duel') {
    const sec = room.config.turnSeconds ?? 0;
    return `共演 · 每回合 ${sec > 0 ? `${sec} 秒` : '不限时'}`;
  }
  const seats = room.config.maxSeats ?? 4;
  const laps = room.config.laps ?? 1;
  const think = room.config.thinkSeconds ?? 0;
  return `21 点 · 最多 ${seats} 人 · 每人坐庄 ${laps} 局 · 思考 ${think > 0 ? `${think} 秒` : '不限时'}`;
}

export function OnlineScreen({
  initialMode,
  decks,
  settings,
  desktop,
  identity,
  onSaveIdentity,
  onExit,
  onOpenRules,
}: {
  initialMode: NetMode;
  decks: SavedDeck[];
  settings: GameSettings;
  desktop?: DesktopState | null;
  identity: PlayerIdentity;
  onSaveIdentity: (nickname: string) => void;
  onExit: () => void;
  onOpenRules: () => void;
}) {
  const [serverUrl, setServerUrl] = useState(() => resolveServerUrl());
  const [urlDraft, setUrlDraft] = useState(serverUrl);
  const [showServer, setShowServer] = useState(false);
  const [status, setStatus] = useState<NetStatus>('idle');
  const [statusDetail, setStatusDetail] = useState('');
  const [mode, setMode] = useState<NetMode>(initialMode);
  const [name, setName] = useState(() => identity.nickname);
  const [heroId, setHeroId] = useState(HEROES[0].id);
  const [deckId, setDeckId] = useState('');
  const [code, setCode] = useState('');
  const [joinCode, setJoinCode] = useState('');
  const [seat, setSeat] = useState<number | 'spec' | null>(null);
  const [room, setRoom] = useState<RoomSnapshot | null>(null);
  const [game, setGame] = useState<GameView | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [replayUrl, setReplayUrl] = useState<string | null>(null);
  const [duelSeconds, setDuelSeconds] = useState(300);
  const [bjLaps, setBjLaps] = useState(1);
  const [bjThink, setBjThink] = useState(0);
  const [bjSeats, setBjSeats] = useState(4);
  const [leftMs, setLeftMs] = useState(0);

  const clientRef = useRef<NetClient | null>(null);
  const handlerRef = useRef<(msg: S2C) => void>(() => {});
  const joinedRef = useRef(false);
  const seqRef = useRef(0);
  const syncedRef = useRef(false);
  const toastTimer = useRef<number | null>(null);
  const roomRef = useRef<RoomSnapshot | null>(null);
  roomRef.current = room;

  // 身份昵称在其它界面被修改后同步到联机昵称输入框
  useEffect(() => {
    setName(identity.nickname);
  }, [identity.nickname]);

  const notify = (message: string) => {
    setToast(message);
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 3600);
  };

  const send = (msg: Parameters<NetClient['send']>[0]) => {
    clientRef.current?.send(msg);
  };

  const applySeated = (msg: Extract<S2C, { t: 'seated' }>) => {
    setSeat(msg.seat);
    setRoom(msg.room);
    setCode(msg.code);
    setMode(msg.room.mode);
    const seatedName = normalizeNickname(name || identity.nickname);
    saveSession({
      url: serverUrl,
      code: msg.code,
      token: msg.token,
      name: seatedName,
      mode: msg.room.mode,
    });
    clientRef.current?.setRejoin({
      t: 'join',
      version: NET_VERSION,
      code: msg.code,
      name: seatedName,
      token: msg.token,
    });
  };

  const applyStarted = (msg: Extract<S2C, { t: 'started' }>) => {
    seqRef.current = 0;
    syncedRef.current = false;
    setGame({
      mode: msg.mode,
      state: msg.state,
      engineSeat: msg.engineSeat,
      remainingMs: msg.remainingMs,
    });
    setReplayUrl(null);
  };

  const handleMessage = (msg: S2C) => {
    switch (msg.t) {
      case 'welcome': {
        if (msg.version !== NET_VERSION) {
          notify(`版本不一致：服务器 ${msg.version}，本机 ${NET_VERSION}。请双方使用同一版本。`);
          setStatus('closed');
          clientRef.current?.close();
          return;
        }
        const saved = loadSession();
        if (saved && saved.url === serverUrl && !joinedRef.current) {
          joinedRef.current = true;
          send({
            t: 'join',
            version: NET_VERSION,
            code: saved.code,
            name: saved.name,
            token: saved.token,
          });
        }
        return;
      }
      case 'seated':
        joinedRef.current = true;
        applySeated(msg);
        return;
      case 'room':
        setRoom(msg.room);
        return;
      case 'started':
        applyStarted(msg);
        return;
      case 'state': {
        if (!roomRef.current) return;
        if (hashPayload(msg.state) !== msg.hash) {
          send({ t: 'resync' });
          return;
        }
        if (syncedRef.current) {
          if (msg.seq <= seqRef.current) return;
          if (msg.seq !== seqRef.current + 1) send({ t: 'resync' });
        }
        seqRef.current = msg.seq;
        syncedRef.current = true;
        setGame((prev) =>
          prev ? { ...prev, state: msg.state, remainingMs: msg.remainingMs } : prev,
        );
        return;
      }
      case 'peer': {
        setRoom((prev) => {
          if (!prev) return prev;
          return {
            ...prev,
            players: prev.players.map((p) =>
              p.seat === msg.seat ? { ...p, online: msg.online } : p,
            ),
          };
        });
        return;
      }
      case 'warn':
        notify(msg.message);
        return;
      case 'ended':
        setReplayUrl(msg.replayUrl);
        notify(msg.summary);
        return;
      case 'error':
        notify(msg.message);
        if (msg.code === 'version') {
          setStatus('closed');
          clientRef.current?.close();
        }
        if (msg.code === 'not-found' || msg.code === 'full') {
          setRoom(null);
          setSeat(null);
          clearSession();
        }
        return;
      case 'left':
        resetToLobby();
        notify(msg.message);
        return;
      default:
        return;
    }
  };

  handlerRef.current = handleMessage;

  useEffect(() => {
    const client = new NetClient(serverUrl, {
      onMessage: (msg) => handlerRef.current(msg),
      onStatus: (next, detail) => {
        setStatus(next);
        setStatusDetail(detail ?? '');
      },
    });
    clientRef.current = client;
    client.connect();
    return () => {
      client.close();
      clientRef.current = null;
    };
  }, [serverUrl]);

  useEffect(() => {
    return () => {
      if (toastTimer.current) window.clearTimeout(toastTimer.current);
    };
  }, []);

  // 服务端 remainingMs 只在快照更新时下发，这里做本地平滑倒计时
  useEffect(() => {
    setLeftMs(game?.remainingMs ?? 0);
    if (!game?.remainingMs) return;
    const id = window.setInterval(() => setLeftMs((v) => Math.max(0, v - 1000)), 1000);
    return () => window.clearInterval(id);
  }, [game?.remainingMs, game?.state]);

  const myDecks = useMemo(() => decks.filter((d) => d.heroId === heroId), [decks, heroId]);
  const activeDeck = myDecks.find((d) => d.id === deckId) ?? myDecks[0];

  useEffect(() => {
    if (myDecks.length > 0 && !myDecks.some((d) => d.id === deckId)) {
      setDeckId(myDecks[0].id);
    }
  }, [myDecks, deckId]);

  const myPlayer = room?.players.find((p) => p.seat === seat) ?? null;
  const isHost = room != null && seat !== 'spec' && seat === room.hostSeat;
  const spectator = seat === 'spec';

  /** 将输入框里的昵称保存为本地身份（空则回退到已有身份昵称），返回最终使用的昵称 */
  const commitName = (raw = name): string => {
    const next = raw.trim() ? normalizeNickname(raw) : normalizeNickname(identity.nickname);
    if (next !== identity.nickname) onSaveIdentity(next);
    setName(next);
    return next;
  };

  const handleNameBlur = () => {
    if (!name.trim()) {
      setName(identity.nickname);
      return;
    }
    const next = normalizeNickname(name);
    if (next !== identity.nickname) onSaveIdentity(next);
    setName(next);
  };

  const createRoom = () => {
    const finalName = commitName();
    send({
      t: 'create',
      version: NET_VERSION,
      mode,
      name: finalName,
      heroId,
      deck: activeDeck?.cards,
      deckName: activeDeck?.name,
      config:
        mode === 'duel'
          ? { turnSeconds: duelSeconds }
          : { laps: bjLaps, thinkSeconds: bjThink, maxSeats: bjSeats },
    });
  };

  const joinRoom = () => {
    const normalized = normalizeRoomCode(joinCode);
    if (normalized.length !== 5) {
      notify('房间码是 5 位字母 / 数字');
      return;
    }
    const finalName = commitName();
    send({
      t: 'join',
      version: NET_VERSION,
      code: normalized,
      name: finalName,
      heroId,
      deck: activeDeck?.cards,
      deckName: activeDeck?.name,
    });
  };

  const spectateRoom = () => {
    const normalized = normalizeRoomCode(joinCode);
    if (normalized.length !== 5) {
      notify('房间码是 5 位字母 / 数字');
      return;
    }
    const finalName = name.trim() ? commitName() : normalizeNickname(identity.nickname);
    send({
      t: 'spectate',
      version: NET_VERSION,
      code: normalized,
      name: finalName,
    });
  };

  const leaveRoom = () => {
    send({ t: 'leave' });
    resetToLobby();
  };

  function resetToLobby() {
    clearSession();
    joinedRef.current = false;
    clientRef.current?.setRejoin(null);
    setGame(null);
    setRoom(null);
    setSeat(null);
    setCode('');
    setReplayUrl(null);
    seqRef.current = 0;
    syncedRef.current = false;
  }

  const copyCode = async () => {
    try {
      await navigator.clipboard.writeText(code);
      notify('房间码已复制');
    } catch {
      notify(`房间码：${code}`);
    }
  };

  const retryConnect = () => {
    saveServerUrl(urlDraft);
    setServerUrl(urlDraft);
    joinedRef.current = false;
    setShowServer(false);
  };

  // ── 对局中 ───────────────────────────────────────────────
  if (game && room) {
    const duelState = game.mode === 'duel' ? (game.state as GameState) : null;
    const bjState = game.mode === 'blackjack' ? (game.state as BjState) : null;
    const opponent = room.players.find((p) => p.seat !== seat) ?? null;
    return (
      <div className="net-live">
        {duelState && (
          <GameScreen
            heroIds={[duelState.players[0].heroId, duelState.players[1].heroId]}
            deckLists={[[], []]}
            seed={duelState.seed}
            settings={settings}
            externalState={duelState}
            viewSeat={(game.engineSeat === 1 ? 1 : 0) as 0 | 1}
            spectator={spectator}
            onAction={(action) => {
              send({ t: 'action', action });
              return true;
            }}
            onRematch={() => send({ t: 'rematch' })}
            canRematch={isHost && duelState.phase === 'ended'}
            onExit={leaveRoom}
            onOpenRules={onOpenRules}
          />
        )}
        {bjState && (
          <BlackjackScreen
            heroIds={room.players.map((p) => p.heroId)}
            seed={bjState.seed}
            totalRounds={bjState.totalRounds}
            thinkSeconds={bjState.thinkSeconds}
            externalState={bjState}
            onlineSeat={seat ?? 'spec'}
            onlineHost={isHost}
            spectator={spectator}
            onlineLeftMs={leftMs}
            onlineAction={(action) => {
              send({ t: 'action', action });
              return true;
            }}
            onBack={leaveRoom}
            onRestart={() => send({ t: 'rematch' })}
            onSetup={() => undefined}
          />
        )}
        <div className="net-corner">
          <span className={`net-corner__dot ${opponent?.online ? 'is-on' : 'is-off'}`} />
          <span className="net-corner__code">{code}</span>
          {spectator ? (
            <span className="net-corner__tag">观战</span>
          ) : (
            <span className="net-corner__tag">座位 {(seat ?? 0) + 1}</span>
          )}
          {leftMs > 0 && <span className="net-corner__timer">{Math.ceil(leftMs / 1000)}s</span>}
          {replayUrl && (
            <a className="net-corner__link" href={replayUrl} target="_blank" rel="noreferrer">
              战报
            </a>
          )}
          <button type="button" className="net-corner__leave" onClick={leaveRoom}>
            离开
          </button>
        </div>
        {toast && <div className="toast">{toast}</div>}
      </div>
    );
  }

  // ── 房间等待 ──────────────────────────────────────────────
  if (room) {
    return (
      <div className="subscreen net-screen">
        <header className="sub-top">
          <div className="sub-top__left">
            <button type="button" className="ghost-btn small icon-gap" onClick={leaveRoom}>
              <Icon name="arrow-left" size={13} /> 离开房间
            </button>
            <div className="builder-title">
              <strong>{room.mode === 'duel' ? '共演 · 联机房间' : '21 点 · 联机房间'}</strong>
              <small>ONLINE ROOM · {room.phase === 'lobby' ? '等待开始' : '对局中'}</small>
            </div>
          </div>
          <div className="sub-top__right">
            <span className={`net-pill net-pill--${status}`}>{statusText(status)}</span>
            <button type="button" className="ghost-btn small" onClick={() => setShowServer((v) => !v)}>
              服务器
            </button>
          </div>
        </header>

        {showServer && (
          <section className="panel net-server">
            <label>
              中继地址
              <input value={urlDraft} onChange={(e) => setUrlDraft(e.target.value)} spellCheck={false} />
            </label>
            <button type="button" className="primary-btn" onClick={retryConnect}>
              重新连接
            </button>
            <p className="net-hint">例如 ws://192.168.1.10:8787/ws 或 wss://xxx.trycloudflare.com/ws</p>
          </section>
        )}

        <main className="net-main">
          <section className="panel net-room-code">
            <small>房间码</small>
            <strong>{room.code}</strong>
            <div className="net-room-code__actions">
              <button type="button" className="primary-btn" onClick={copyCode}>
                复制房间码
              </button>
              <code>{serverUrl}</code>
            </div>
            <p className="net-hint">
              把「房间码 + 服务器地址」发给对方：在联机大厅填好后点「加入」；想围观就点「观战」。
            </p>
          </section>

          {desktop?.online && (
            <section className="panel net-desktop">
              <header className="panel-head">
                <h3>桌面版邀请</h3>
                <span className="panel-sub">AUTO HOST</span>
              </header>
              {desktop.lanUrl && (
                <p className="net-hint">
                  局域网：<code>{desktop.lanUrl}</code>
                </p>
              )}
              {desktop.tunnelUrl ? (
                <p className="net-hint">
                  公网：<code>{desktop.tunnelUrl}</code>
                  <br />
                  服务器填 <code>{relayWsUrl(desktop.tunnelUrl)}</code>
                </p>
              ) : (
                <p className="net-hint">公网地址可在「设置 → 桌面版」一键生成。</p>
              )}
            </section>
          )}

          <section className="panel net-room-players">
            <header className="panel-head">
              <h3>同桌</h3>
              <span className="panel-sub">{roomConfigText(room)}</span>
            </header>
            <ul>
              {room.players.map((p) => {
                const hero = HERO_MAP[p.heroId];
                return (
                  <li key={p.seat} className={p.seat === seat ? 'is-me' : ''}>
                    <span className={`net-avatar net-avatar--${hero?.color ?? 'white'}`}>
                      <HeroAvatar heroId={p.heroId} fallback={hero?.icon ?? '✦'} />
                    </span>
                    <div className="net-who">
                      <strong>
                        {p.name}
                        {p.seat === room.hostSeat && <em>房主</em>}
                        {p.seat === seat && <em className="is-me">你</em>}
                      </strong>
                      <small>
                        玩家 {p.seat + 1} · {hero?.name ?? p.heroId}
                        {p.deckName ? ` · ${p.deckName}` : ''}
                      </small>
                    </div>
                    <span className={`net-state ${p.online ? 'is-on' : 'is-off'}`}>
                      {p.online ? '在线' : '离线'}
                    </span>
                    <span className={`net-ready ${p.ready ? 'is-ok' : ''}`}>
                      {p.ready ? '已准备' : '未准备'}
                    </span>
                  </li>
                );
              })}
            </ul>
            {room.spectatorCount > 0 && <p className="net-hint">观众 {room.spectatorCount} 人</p>}

            <div className="net-room-actions">
              {seat !== 'spec' && (
                <button
                  type="button"
                  className={myPlayer?.ready ? 'ghost-btn' : 'primary-btn'}
                  onClick={() => send({ t: 'ready', ready: !myPlayer?.ready })}
                >
                  {myPlayer?.ready ? '取消准备' : '准备'}
                </button>
              )}
              {isHost && (
                <button
                  type="button"
                  className="primary-btn"
                  disabled={room.players.length < 2}
                  onClick={() => send({ t: 'start' })}
                >
                  开始{room.mode === 'duel' ? '对战' : '牌局'}
                </button>
              )}
              <button type="button" className="ghost-btn" onClick={leaveRoom}>
                离开
              </button>
            </div>
            {isHost && room.players.length < 2 && (
              <p className="net-hint">再等一位玩家加入即可开始；也可以把房间码发给朋友。</p>
            )}
          </section>
        </main>
        {toast && <div className="toast">{toast}</div>}
      </div>
    );
  }

  // ── 大厅 ─────────────────────────────────────────────────
  return (
    <div className="subscreen net-screen">
      <header className="sub-top">
        <div className="sub-top__left">
          <button type="button" className="ghost-btn small icon-gap" onClick={onExit}>
            <Icon name="arrow-left" size={13} /> 返回
          </button>
          <div className="builder-title">
            <strong>联机大厅</strong>
            <small>ONLINE · 共演 1v1 / 21 点同桌</small>
          </div>
        </div>
        <div className="sub-top__right">
          <span className={`net-pill net-pill--${status}`} title={statusDetail}>
            {statusText(status)}
          </span>
          <button type="button" className="ghost-btn small" onClick={() => setShowServer((v) => !v)}>
            服务器
          </button>
        </div>
      </header>

      {showServer && (
        <section className="panel net-server">
          <label>
            中继地址
            <input value={urlDraft} onChange={(e) => setUrlDraft(e.target.value)} spellCheck={false} />
          </label>
          <button type="button" className="primary-btn" onClick={retryConnect}>
            应用并重连
          </button>
          <p className="net-hint">
            本机中继：ws://localhost:8787/ws；公网：把 cloudflared 给出的 https 地址改成 wss://…/ws。
          </p>
        </section>
      )}

      <main className="net-main">
        <section className="panel net-card">
          <div className="net-modes" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'duel'}
              className={mode === 'duel' ? 'is-active' : ''}
              onClick={() => setMode('duel')}
            >
              共演 · 1v1 对战
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'blackjack'}
              className={mode === 'blackjack' ? 'is-active' : ''}
              onClick={() => setMode('blackjack')}
            >
              休息室 · 21 点
            </button>
          </div>

          <label className="net-field net-field--identity">
            <span className="net-field__identity">
              昵称 <em>{IDENTITY_ROLE_NAME}身份已预填</em>
            </span>
            <input
              value={name}
              maxLength={IDENTITY_MAX_LENGTH}
              placeholder={identity.nickname}
              onChange={(e) => setName(e.target.value)}
              onBlur={handleNameBlur}
            />
            <small className="net-identity-hint">
              来自本地身份「{identity.nickname}」；修改后会同步保存，下次进入联机大厅无需再填。
            </small>
          </label>

          <div className="net-heroes" role="radiogroup" aria-label="选择偶像">
            {HEROES.map((h) => (
              <button
                key={h.id}
                type="button"
                role="radio"
                aria-checked={heroId === h.id}
                className={`net-hero net-hero--${h.color} ${heroId === h.id ? 'is-active' : ''}`}
                onClick={() => setHeroId(h.id)}
              >
                <span className="net-hero__avatar">
                  <HeroAvatar heroId={h.id} fallback={h.icon} />
                </span>
                <strong>{h.name}</strong>
                <small>{h.colorLabel}</small>
              </button>
            ))}
          </div>

          {mode === 'duel' ? (
            <div className="net-config">
              <label className="net-field">
                卡组
                <select value={activeDeck?.id ?? ''} onChange={(e) => setDeckId(e.target.value)}>
                  {myDecks.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}（{d.cards.length} 张）
                    </option>
                  ))}
                </select>
              </label>
              <label className="net-field">
                每回合时限
                <select value={duelSeconds} onChange={(e) => setDuelSeconds(Number(e.target.value))}>
                  <option value={0}>不限时</option>
                  <option value={180}>180 秒</option>
                  <option value={300}>300 秒</option>
                </select>
              </label>
            </div>
          ) : (
            <div className="net-config">
              <label className="net-field">
                人数上限
                <select value={bjSeats} onChange={(e) => setBjSeats(Number(e.target.value))}>
                  <option value={2}>2 人</option>
                  <option value={3}>3 人</option>
                  <option value={4}>4 人</option>
                </select>
              </label>
              <label className="net-field">
                每人坐庄
                <select value={bjLaps} onChange={(e) => setBjLaps(Number(e.target.value))}>
                  <option value={1}>1 局</option>
                  <option value={2}>2 局</option>
                  <option value={3}>3 局</option>
                </select>
              </label>
              <label className="net-field">
                思考时限
                <select value={bjThink} onChange={(e) => setBjThink(Number(e.target.value))}>
                  <option value={0}>不限时</option>
                  <option value={15}>15 秒</option>
                  <option value={30}>30 秒</option>
                  <option value={60}>60 秒</option>
                </select>
              </label>
            </div>
          )}

          <button
            type="button"
            className="primary-btn huge"
            disabled={status !== 'open'}
            onClick={createRoom}
          >
            创建房间
          </button>
          {status !== 'open' && (
            <p className="net-hint">先连接中继服务；若服务器未启动，可在项目目录运行 npm run server。</p>
          )}
        </section>

        <section className="panel net-card net-card--join">
          <h3>加入房间</h3>
          <label className="net-field">
            房间码
            <input
              value={joinCode}
              maxLength={5}
              placeholder="例如 7K3QM"
              onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
              onKeyDown={(e) => {
                if (e.key === 'Enter') joinRoom();
              }}
            />
          </label>
          <div className="net-join-actions">
            <button type="button" className="primary-btn" disabled={status !== 'open'} onClick={joinRoom}>
              加入
            </button>
            <button
              type="button"
              className="ghost-btn"
              disabled={status !== 'open'}
              onClick={spectateRoom}
            >
              观战
            </button>
          </div>
          <p className="net-hint">
            需要和房主使用同一版本（服务器会校验卡池指纹）。房间码 5 位，不含 0/O、1/I/L。
          </p>
          {replayUrl && (
            <a className="net-replay" href={replayUrl} target="_blank" rel="noreferrer">
              查看上一局战报
            </a>
          )}
        </section>
      </main>
      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}