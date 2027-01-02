/**
 * 房间与权威结算（纯逻辑，不依赖 WebSocket，便于单测）
 *
 * 每个房间持有完整状态；客户端只发动作。所有出站消息由 index.ts 负责投递。
 */

import { HERO_MAP, buildDemoDeck, validateDeck } from '../src/game/data';
import {
  applyAction,
  createGame,
  decideFirstSeat,
  getMulliganInfo,
} from '../src/game/engine';
import {
  applyBjAction,
  bjHandValue,
  createBlackjack,
  type BjAction,
  type BjState,
} from '../src/game/lounge/blackjack';
import type { GameAction, GameState } from '../src/game/types';
import {
  DEFAULT_BJ_CONFIG,
  DEFAULT_DUEL_CONFIG,
  type C2S,
  type LobbyPlayer,
  type NetMode,
  type RoomConfig,
  type RoomSnapshot,
  type S2C,
} from '../src/net/protocol';
import { hashPayload, redactBlackjack, redactGame } from '../src/net/redact';

export interface ReplayRecord {
  code: string;
  mode: NetMode;
  startedAt: number;
  endedAt: number | null;
  seed: number;
  heroes: string[];
  decks: string[][];
  config: RoomConfig;
  actions: Array<GameAction | BjAction>;
}

export interface RoomPlayer {
  seat: number;
  token: string;
  name: string;
  heroId: string;
  deck: string[];
  deckName: string;
  ready: boolean;
  online: boolean;
  lastSeen: number;
}

export interface RoomSpectator {
  id: string;
  token: string;
  name: string;
  online: boolean;
  lastSeen: number;
}

/** to：座位号 / 'spec' 全体观众 / 'all' 所有人 */
export type Out = { to: number | 'spec' | 'all'; msg: S2C };

const MAX_NAME = 16;

export function sanitizeName(raw: string | undefined, fallback = '观众'): string {
  const text = (raw ?? '')
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .trim()
    .slice(0, MAX_NAME);
  return text || fallback;
}

function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  const n = typeof value === 'number' ? Math.floor(value) : Number.NaN;
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

export function normalizeConfig(mode: NetMode, raw?: RoomConfig): RoomConfig {
  if (mode === 'duel') {
    return {
      turnSeconds: clampInt(raw?.turnSeconds, 0, 300, DEFAULT_DUEL_CONFIG.turnSeconds),
    };
  }
  return {
    laps: clampInt(raw?.laps, 1, 3, DEFAULT_BJ_CONFIG.laps),
    thinkSeconds: clampInt(raw?.thinkSeconds, 0, 60, DEFAULT_BJ_CONFIG.thinkSeconds),
    maxSeats: clampInt(raw?.maxSeats, 2, 4, DEFAULT_BJ_CONFIG.maxSeats),
  };
}

function normalizeDeck(heroId: string, deck?: string[]): string[] {
  if (deck && validateDeck(heroId, deck).ok) return [...deck];
  return buildDemoDeck(heroId);
}

export class Room {
  readonly code: string;
  readonly mode: NetMode;
  readonly createdAt: number;
  config: RoomConfig;
  hostSeat = 0;
  phase: 'lobby' | 'playing' | 'ended' = 'lobby';
  players: RoomPlayer[] = [];
  spectators: RoomSpectator[] = [];
  state: GameState | BjState | null = null;
  seq = 0;
  engineSeatBySeat: number[] = [];
  turnStartedAt = 0;
  turnKey = '';
  warned = false;
  replay: ReplayRecord | null = null;
  lastActivity: number;
  onEnd?: (replay: ReplayRecord) => void;

  constructor(code: string, mode: NetMode, config: RoomConfig, now: number) {
    this.code = code;
    this.mode = mode;
    this.config = config;
    this.createdAt = now;
    this.lastActivity = now;
  }

  // ── 座位管理 ────────────────────────────────────────────────

  addPlayer(input: {
    seat?: number;
    token: string;
    name: string;
    heroId: string;
    deck: string[];
    deckName: string;
    now: number;
  }): RoomPlayer | null {
    if (this.phase !== 'lobby') return null;
    const limit = this.mode === 'duel' ? 2 : (this.config.maxSeats ?? 4);
    let seat = input.seat ?? 0;
    if (input.seat === undefined) {
      while (seat < limit && this.players.some((p) => p.seat === seat)) seat += 1;
    }
    if (seat >= limit || this.players.some((p) => p.seat === seat)) return null;
    const heroId = HERO_MAP[input.heroId] ? input.heroId : Object.keys(HERO_MAP)[0];
    const player: RoomPlayer = {
      seat,
      token: input.token,
      name: sanitizeName(input.name, `玩家 ${seat + 1}`),
      heroId,
      deck: normalizeDeck(heroId, input.deck),
      deckName: (input.deckName ?? '').slice(0, 24),
      ready: false,
      online: true,
      lastSeen: input.now,
    };
    this.players.push(player);
    this.players.sort((a, b) => a.seat - b.seat);
    this.lastActivity = input.now;
    return player;
  }

  findPlayer(token: string): RoomPlayer | undefined {
    return this.players.find((p) => p.token === token);
  }

  addSpectator(token: string, name: string, now: number): RoomSpectator {
    const spec: RoomSpectator = {
      id: token,
      token,
      name: sanitizeName(name, '观众'),
      online: true,
      lastSeen: now,
    };
    this.spectators.push(spec);
    if (this.spectators.length > 8) this.spectators.shift();
    return spec;
  }

  findSpectator(token: string): RoomSpectator | undefined {
    return this.spectators.find((s) => s.token === token);
  }

  markPlayerOnline(seat: number, online: boolean, now: number): Out[] {
    const p = this.players.find((x) => x.seat === seat);
    if (!p || p.online === online) return [];
    p.online = online;
    p.lastSeen = now;
    return [{ to: 'all', msg: { t: 'peer', seat, online } }, ...this.roomOut()];
  }

  markSpectatorOnline(token: string, online: boolean, now: number): Out[] {
    const s = this.spectators.find((x) => x.token === token);
    if (!s) return [];
    s.online = online;
    s.lastSeen = now;
    return this.roomOut();
  }

  removePlayer(seat: number): Out[] {
    if (this.phase !== 'lobby') return [];
    this.players = this.players.filter((p) => p.seat !== seat);
    if (this.hostSeat === seat && this.players.length > 0) {
      this.hostSeat = this.players[0].seat;
    }
    return this.roomOut();
  }

  // ── 快照 ───────────────────────────────────────────────────

  snapshot(): RoomSnapshot {
    const players: LobbyPlayer[] = this.players.map((p) => ({
      seat: p.seat,
      name: p.name,
      heroId: p.heroId,
      deckName: p.deckName,
      ready: p.ready,
      online: p.online,
    }));
    return {
      code: this.code,
      mode: this.mode,
      hostSeat: this.hostSeat,
      phase: this.phase,
      config: this.config,
      players,
      spectatorCount: this.spectators.filter((s) => s.online).length,
    };
  }

  roomOut(): Out[] {
    return [{ to: 'all', msg: { t: 'room', room: this.snapshot() } }];
  }

  // ── 开局 ───────────────────────────────────────────────────

  start(seat: number, seed: number, now: number): Out[] {
    if (seat !== this.hostSeat) return err(seat, '只有房主可以开始');
    if (this.phase !== 'lobby') return err(seat, '对局已经开始');
    if (this.players.length < 2) {
      return err(seat, this.mode === 'duel' ? '需要 2 位玩家' : '至少需要 2 位玩家');
    }
    return this.begin(seed, now);
  }

  begin(seed: number, now: number): Out[] {
    this.players.forEach((p) => {
      p.deck = normalizeDeck(p.heroId, p.deck);
    });
    if (this.mode === 'duel') {
      const first = decideFirstSeat(seed);
      this.engineSeatBySeat = this.players.map((p) => (p.seat === 0 ? first : 1 - first));
      const heroByEngine: [string, string] = ['', ''];
      const deckByEngine: [string[], string[]] = [[], []];
      for (const p of this.players) {
        const e = this.engineSeatBySeat[p.seat];
        heroByEngine[e] = p.heroId;
        deckByEngine[e] = p.deck;
      }
      try {
        this.state = createGame(heroByEngine, seed, deckByEngine);
      } catch (e) {
        return err(this.hostSeat, `无法开局：${(e as Error).message}`);
      }
      this.replay = {
        code: this.code,
        mode: 'duel',
        startedAt: now,
        endedAt: null,
        seed,
        heroes: [...heroByEngine],
        decks: [deckByEngine[0].slice(), deckByEngine[1].slice()],
        config: this.config,
        actions: [],
      };
    } else {
      const n = this.players.length;
      const laps = clampInt(this.config.laps, 1, 3, 1);
      this.engineSeatBySeat = this.players.map((p) => p.seat);
      try {
        this.state = createBlackjack(
          this.players.map((p) => p.heroId),
          seed,
          {
            totalRounds: n * laps,
            thinkSeconds: this.config.thinkSeconds ?? 0,
          },
        );
      } catch (e) {
        return err(this.hostSeat, `无法开局：${(e as Error).message}`);
      }
      this.replay = {
        code: this.code,
        mode: 'blackjack',
        startedAt: now,
        endedAt: null,
        seed,
        heroes: this.players.map((p) => p.heroId),
        decks: [],
        config: this.config,
        actions: [],
      };
    }
    this.phase = 'playing';
    this.seq += 1;
    this.turnStartedAt = now;
    this.warned = false;
    this.turnKey = this.computeTurnKey();
    this.lastActivity = now;
    return [...this.roomOut(), ...this.startedOut(now)];
  }

  startedOut(now: number): Out[] {
    const outs: Out[] = [];
    const state = this.state;
    if (!state) return outs;
    for (const p of this.players) {
      const engineSeat = this.engineSeatBySeat[p.seat] ?? 0;
      const view =
        this.mode === 'duel'
          ? redactGame(state as GameState, engineSeat as 0 | 1)
          : redactBlackjack(state as BjState, p.seat);
      outs.push({
        to: p.seat,
        msg: {
          t: 'started',
          mode: this.mode,
          code: this.code,
          seat: p.seat,
          engineSeat,
          state: view,
          remainingMs: this.remainingMs(now),
        },
      });
    }
    if (this.mode === 'duel') {
      outs.push({
        to: 'spec',
        msg: {
          t: 'started',
          mode: this.mode,
          code: this.code,
          seat: 'spec',
          engineSeat: 0,
          state: redactGame(state as GameState, 0, true),
          remainingMs: this.remainingMs(now),
        },
      });
    } else {
      outs.push({
        to: 'spec',
        msg: {
          t: 'started',
          mode: this.mode,
          code: this.code,
          seat: 'spec',
          engineSeat: 0,
          state: redactBlackjack(state as BjState),
          remainingMs: this.remainingMs(now),
        },
      });
    }
    return outs;
  }

  // ── 行动 ───────────────────────────────────────────────────

  handle(seat: number, msg: C2S, now: number): Out[] {
    const player = this.players.find((p) => p.seat === seat);
    if (!player) return [];
    player.lastSeen = now;
    this.lastActivity = now;

    switch (msg.t) {
      case 'setHero': {
        if (this.phase !== 'lobby') return err(seat, '对局已开始，不能更换');
        if (HERO_MAP[msg.heroId]) player.heroId = msg.heroId;
        player.deck = normalizeDeck(player.heroId, msg.deck);
        player.deckName = (msg.deckName ?? '').slice(0, 24);
        player.ready = false;
        return this.roomOut();
      }
      case 'ready': {
        if (this.phase !== 'lobby') return [];
        player.ready = msg.ready === true;
        return this.roomOut();
      }
      case 'start':
        return this.start(seat, Math.floor(Math.random() * 0xffffffff) || 1, now);
      case 'action':
        return this.action(seat, msg.action, now);
      case 'rematch':
        if (seat !== this.hostSeat) return err(seat, '只有房主可以再开一局');
        if (this.phase !== 'ended') return err(seat, '当前牌局还没结束');
        return this.begin(Math.floor(Math.random() * 0xffffffff) || 1, now);
      case 'leave': {
        if (this.phase === 'lobby') return this.removePlayer(seat);
        return [];
      }
      default:
        return [];
    }
  }

  private action(seat: number, action: GameAction | BjAction, now: number): Out[] {
    if (this.phase !== 'playing' || !this.state) return err(seat, '对局不在进行中');
    if (this.mode === 'duel') {
      return this.duelAction(seat, action as GameAction, now);
    }
    return this.bjAction(seat, action as BjAction, now);
  }

  private duelAction(seat: number, action: GameAction, now: number): Out[] {
    const state = this.state as GameState;
    const engineSeat = (this.engineSeatBySeat[seat] ?? -1) as 0 | 1 | -1;
    if (engineSeat !== 0 && engineSeat !== 1) return err(seat, '座位映射异常');
    if (state.phase === 'mulligan') {
      const info = getMulliganInfo(state);
      if (!info || info.player !== engineSeat) return err(seat, '还没轮到你调度');
    } else {
      if (state.phase !== 'playing') return err(seat, '对局已结束');
      if (state.active !== engineSeat) return err(seat, '还没轮到你行动');
      if (state.pending && state.pending.player !== engineSeat) {
        return err(seat, '请等待对手完成选择');
      }
    }
    const res = applyAction(state, action);
    if (!res.ok) return err(seat, res.error);
    this.state = res.state;
    this.replay?.actions.push(action);
    this.afterStateChange(now);
    if (res.state.phase === 'ended') {
      this.finish(now, duelSummary(res.state));
    }
    return this.broadcastState(now);
  }

  private bjAction(seat: number, action: BjAction, now: number): Out[] {
    const state = this.state as BjState;
    if (action.type === 'DEAL' || action.type === 'NEXT_ROUND') {
      if (seat !== this.hostSeat) return err(seat, '等待房主操作');
    } else if (action.type === 'TIMEOUT') {
      // 超时由服务端 tick 统一触发，避免客户端提前停牌
      return [];
    } else if (action.type === 'PICK_UPGRADE') {
      if (state.phase !== 'upgrade' || state.activeSeat !== seat) {
        return err(seat, '还没轮到你选择强化');
      }
    } else if (action.type === 'MAGIC_REPLACE' || action.type === 'MAGIC_KEEP') {
      if (state.phase !== 'magic' || state.pendingMagic?.seat !== seat) {
        return err(seat, '现在没有待处理的魔术手');
      }
    } else if (action.type === 'PERK_CHOICE') {
      if (state.phase !== 'perk' || state.pendingPerk?.seat !== seat) {
        return err(seat, '现在没有等待你选择的偶像特长');
      }
    } else {
      // HIT / STAND / USE_PERK 均要求当前轮到本人座位
      if (state.activeSeat !== seat) return err(seat, '还没轮到你行动');
    }
    const res = applyBjAction(state, action);
    if (!res.ok) return err(seat, res.error);
    this.state = res.state;
    this.replay?.actions.push(action);
    this.afterStateChange(now);
    if (res.state.phase === 'settled' && res.state.round >= res.state.totalRounds) {
      this.finish(now, bjSummary(res.state));
    }
    return this.broadcastState(now);
  }

  private afterStateChange(now: number): void {
    const key = this.computeTurnKey();
    if (key !== this.turnKey) {
      this.turnKey = key;
      this.turnStartedAt = now;
      this.warned = false;
    }
    this.seq += 1;
  }

  private computeTurnKey(): string {
    if (!this.state) return '';
    if (this.mode === 'duel') {
      const s = this.state as GameState;
      const step = getMulliganInfo(s)?.stepIndex ?? -1;
      return `${s.phase}:${s.active}:${s.turnNumber}:${s.pending?.player ?? -1}:${step}`;
    }
    const s = this.state as BjState;
    return `${s.phase}:${s.round}:${s.decisionRound}:${s.activeSeat ?? -1}:${s.pendingPerk?.serial ?? 0}`;
  }

  private finish(now: number, summary: string): void {
    this.phase = 'ended';
    if (this.replay) {
      this.replay.endedAt = now;
      this.onEnd?.(this.replay);
    }
    this.lastActivity = now;
    void summary;
  }

  // ── 广播 ───────────────────────────────────────────────────

  broadcastState(now: number): Out[] {
    const outs: Out[] = [];
    const state = this.state;
    if (!state) return outs;
    const remainingMs = this.remainingMs(now);
    if (this.mode === 'duel') {
      for (const p of this.players) {
        const engineSeat = (this.engineSeatBySeat[p.seat] ?? 0) as 0 | 1;
        const view = redactGame(state as GameState, engineSeat);
        outs.push({
          to: p.seat,
          msg: {
            t: 'state',
            mode: 'duel',
            seq: this.seq,
            hash: hashPayload(view),
            state: view,
            remainingMs,
          },
        });
      }
      const spec = redactGame(state as GameState, 0, true);
      outs.push({
        to: 'spec',
        msg: {
          t: 'state',
          mode: 'duel',
          seq: this.seq,
          hash: hashPayload(spec),
          state: spec,
          remainingMs,
        },
      });
    } else {
      for (const p of this.players) {
        const view = redactBlackjack(state as BjState, p.seat);
        outs.push({
          to: p.seat,
          msg: {
            t: 'state',
            mode: 'blackjack',
            seq: this.seq,
            hash: hashPayload(view),
            state: view,
            remainingMs,
          },
        });
      }
      const spec = redactBlackjack(state as BjState);
      outs.push({
        to: 'spec',
        msg: {
          t: 'state',
          mode: 'blackjack',
          seq: this.seq,
          hash: hashPayload(spec),
          state: spec,
          remainingMs,
        },
      });
    }
    return outs;
  }

  remainingMs(now: number): number {
    if (!this.state || this.phase !== 'playing') return 0;
    if (this.mode === 'duel') {
      const limit = (this.config.turnSeconds ?? 0) * 1000;
      if (limit <= 0) return 0;
      return Math.max(0, limit - (now - this.turnStartedAt));
    }
    const s = this.state as BjState;
    const limit = (s.thinkSeconds ?? 0) * 1000;
    const timed =
      s.phase === 'playing' || s.phase === 'magic' || s.phase === 'upgrade' || s.phase === 'perk';
    if (limit <= 0 || !timed || s.activeSeat === null) return 0;
    return Math.max(0, limit - (now - this.turnStartedAt));
  }

  // ── 计时与判负 ─────────────────────────────────────────────

  tick(now: number): Out[] {
    if (this.phase !== 'playing' || !this.state) return [];
    if (this.mode === 'duel') {
      const limit = (this.config.turnSeconds ?? 0) * 1000;
      if (limit <= 0) return [];
      const left = limit - (now - this.turnStartedAt);
      if (left <= 0) {
        return this.forfeit(now);
      }
      if (!this.warned && left <= 60_000) {
        this.warned = true;
        return [{ to: 'all', msg: { t: 'warn', message: '本回合还剩 60 秒，超时将判负。' } }];
      }
      return [];
    }
    const s = this.state as BjState;
    const limit = (s.thinkSeconds ?? 0) * 1000;
    const timed =
      s.phase === 'playing' || s.phase === 'magic' || s.phase === 'upgrade' || s.phase === 'perk';
    if (limit <= 0 || !timed || s.activeSeat === null) return [];
    if (now - this.turnStartedAt < limit) return [];
    const res = applyBjAction(s, { type: 'TIMEOUT' });
    if (!res.ok) return [];
    this.state = res.state;
    this.replay?.actions.push({ type: 'TIMEOUT' });
    this.afterStateChange(now);
    const outs = this.broadcastState(now);
    if (res.state.phase === 'settled' && res.state.round >= res.state.totalRounds) {
      this.finish(now, bjSummary(res.state));
    }
    return outs;
  }

  private forfeit(now: number): Out[] {
    const state = this.state as GameState;
    if (!state || state.phase === 'ended') return [];
    const next = JSON.parse(JSON.stringify(state)) as GameState;
    const loser = next.active;
    next.phase = 'ended';
    next.winner = loser === 0 ? 1 : 0;
    next.pending = null;
    next.log.push({
      id: next.nextLogId++,
      turn: next.turnNumber,
      text: '对手超时未行动，本局判负。',
      tone: 'system',
    });
    this.state = next;
    this.seq += 1;
    this.finish(now, duelSummary(next));
    return this.broadcastState(now);
  }
}

function duelSummary(state: GameState): string {
  if (state.winner === null) return '对局结束';
  const heroId = state.players[state.winner].heroId;
  return `胜者：${HERO_MAP[heroId]?.name ?? heroId}`;
}

function bjSummary(state: BjState): string {
  const best = state.players.reduce((a, b) => (b.score > a.score ? b : a), state.players[0]);
  return `总分最高：${HERO_MAP[best.heroId]?.name ?? best.heroId}（${best.score} 分）`;
}

function err(to: number, message: string): Out[] {
  return [{ to, msg: { t: 'error', code: 'bad-request', message } }];
}

/** 供测试 / 服务端清理使用 */
export function roomHasOnline(room: Room): boolean {
  return room.players.some((p) => p.online) || room.spectators.some((s) => s.online);
}

export function remainingForPlayer(room: Room, seat: number, now: number): number {
  if (room.mode === 'duel' && room.state) {
    const state = room.state as GameState;
    const engineSeat = room.engineSeatBySeat[seat];
    if (state.active !== engineSeat) return 0;
  }
  if (room.mode === 'blackjack' && room.state) {
    const state = room.state as BjState;
    if (state.activeSeat !== seat) return 0;
  }
  return room.remainingMs(now);
}

export function bjScores(state: BjState): Array<{ seat: number; heroId: string; score: number; hand: number }> {
  return state.players.map((p) => ({
    seat: p.seat,
    heroId: p.heroId,
    score: p.score,
    hand: bjHandValue(p.hand).total,
  }));
}
