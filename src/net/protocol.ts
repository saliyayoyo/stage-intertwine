/**
 * 联机协议（客户端 / 中继服务共用）
 *
 * 设计要点：
 * - 服务端权威：客户端只发送「意图」，由服务端用同一套引擎结算后广播快照。
 * - 视角裁剪：广播前按座位隐藏对手手牌 / 牌库顺序（见 redact.ts）。
 * - 版本校验：协议号 + 卡池指纹不一致直接拒绝，避免旧缓存或错版本互连。
 * - 序号 + 校验和：客户端丢弃乱序包，hash 不一致时请求全量重同步。
 */

import { CARDS, HEROES } from '../game/data';
import type { BjAction, BjState } from '../game/lounge/blackjack';
import type { GameAction, GameState } from '../game/types';

export const PROTOCOL_VERSION = 1;

/** FNV-1a 32 位，稳定、无依赖，够用于版本指纹与快照校验 */
export function fnv1a(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}

/** 卡池指纹：卡牌 ID + 英雄 ID 排序后取哈希；两版工程卡池不同，指纹自然不同 */
export const POOL_FINGERPRINT = fnv1a(
  [...CARDS.map((c) => c.id).sort(), ...HEROES.map((h) => h.id).sort()].join('|'),
);

/** 联机版本串：协议号 + 卡池指纹 */
export const NET_VERSION = `p${PROTOCOL_VERSION}-${POOL_FINGERPRINT}`;

export const ROOM_CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const ROOM_CODE_LENGTH = 5;

export function normalizeRoomCode(raw: string): string {
  return raw
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .replace(/O/g, '0')
    .replace(/I/g, '1')
    .replace(/L/g, '1')
    .slice(0, ROOM_CODE_LENGTH);
}

export function isValidRoomCode(code: string): boolean {
  return (
    code.length === ROOM_CODE_LENGTH &&
    [...code].every((ch) => ROOM_CODE_ALPHABET.includes(ch))
  );
}

export type NetMode = 'duel' | 'blackjack';
export type RoomPhase = 'lobby' | 'playing' | 'ended';

export interface RoomConfig {
  /** 共演：每回合思考时限（秒），0 = 不限时 */
  turnSeconds?: number;
  /** 21 点：每位玩家坐庄轮数（1–3） */
  laps?: number;
  /** 21 点：行动思考时限（秒），0 = 不限时 */
  thinkSeconds?: number;
  /** 21 点：本桌人数上限（2–4），仅房主创建时生效 */
  maxSeats?: number;
}

export interface LobbyPlayer {
  seat: number;
  name: string;
  heroId: string;
  deckName?: string;
  ready: boolean;
  online: boolean;
}

export interface RoomSnapshot {
  code: string;
  mode: NetMode;
  hostSeat: number;
  phase: RoomPhase;
  config: RoomConfig;
  players: LobbyPlayer[];
  spectatorCount: number;
}

/** 客户端 → 服务端 */
export type C2S =
  | {
      t: 'create';
      version: string;
      mode: NetMode;
      name: string;
      heroId: string;
      deck?: string[];
      deckName?: string;
      config?: RoomConfig;
    }
  | {
      t: 'join';
      version: string;
      code: string;
      name: string;
      heroId?: string;
      deck?: string[];
      deckName?: string;
      token?: string;
    }
  | { t: 'spectate'; version: string; code: string; name?: string; token?: string }
  | { t: 'setHero'; heroId: string; deck?: string[]; deckName?: string }
  | { t: 'ready'; ready: boolean }
  | { t: 'start' }
  | { t: 'action'; action: GameAction | BjAction }
  | { t: 'rematch' }
  | { t: 'leave' }
  | { t: 'resync' }
  | { t: 'ping'; at: number };

/** 服务端 → 客户端 */
export type S2C =
  | {
      t: 'welcome';
      version: string;
      time: number;
    }
  | {
      t: 'error';
      code: 'version' | 'not-found' | 'full' | 'busy' | 'rate' | 'bad-request' | 'left';
      message: string;
    }
  | {
      t: 'seated';
      code: string;
      seat: number | 'spec';
      token: string;
      room: RoomSnapshot;
    }
  | { t: 'room'; room: RoomSnapshot }
  | {
      t: 'started';
      mode: NetMode;
      code: string;
      seat: number | 'spec';
      /** 共演：该客户端在引擎中的座位（0/1）；21 点与房间座位一致 */
      engineSeat: number;
      state: GameState | BjState;
      remainingMs: number;
    }
  | {
      t: 'state';
      mode: NetMode;
      seq: number;
      hash: string;
      state: GameState | BjState;
      remainingMs: number;
    }
  | { t: 'peer'; seat: number | 'spec'; online: boolean }
  | { t: 'warn'; message: string }
  | {
      t: 'ended';
      summary: string;
      replayUrl: string;
    }
  | { t: 'pong'; at: number }
  | {
      t: 'left';
      message: string;
    };

export type NetMessage = C2S | S2C;

/** 房间快照里用于展示的默认配置 */
export const DEFAULT_DUEL_CONFIG: Required<Pick<RoomConfig, 'turnSeconds'>> = { turnSeconds: 300 };
export const DEFAULT_BJ_CONFIG: Required<Pick<RoomConfig, 'laps' | 'thinkSeconds' | 'maxSeats'>> = {
  laps: 1,
  thinkSeconds: 0,
  maxSeats: 4,
};