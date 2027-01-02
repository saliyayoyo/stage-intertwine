/**
 * 联机客户端：WebSocket + 心跳 + 断线重连 + 重同步
 *
 * 不依赖任何第三方库；同一套代码也用于离线单文件（通过「服务器地址」连到中继）。
 */

import type { C2S, S2C } from './protocol';

export type NetStatus = 'idle' | 'connecting' | 'open' | 'reconnecting' | 'closed';

const URL_KEY = 'stage-intertwine:net:url';

export function saveServerUrl(url: string): void {
  try {
    localStorage.setItem(URL_KEY, url);
  } catch {
    /* 隐私模式下忽略 */
  }
}

export function resolveServerUrl(): string {
  try {
    const saved = localStorage.getItem(URL_KEY);
    if (saved) return saved;
  } catch {
    /* ignore */
  }
  if (typeof location === 'undefined') return 'ws://localhost:8787/ws';
  if (location.protocol === 'file:') return 'ws://localhost:8787/ws';
  // Vite dev server：默认连本地中继
  if (location.port === '5173' || location.port === '4173') {
    return `ws://${location.hostname || 'localhost'}:8787/ws`;
  }
  return `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`;
}

export interface NetHandlers {
  onMessage: (msg: S2C) => void;
  onStatus: (status: NetStatus, detail?: string) => void;
}

export class NetClient {
  readonly url: string;
  private ws: WebSocket | null = null;
  private handlers: NetHandlers;
  private closedByUser = false;
  private attempts = 0;
  private reconnectTimer: number | null = null;
  private pingTimer: number | null = null;
  private lastPong = 0;
  private queue: C2S[] = [];
  private rejoin: C2S | null = null;

  constructor(url: string, handlers: NetHandlers) {
    this.url = url;
    this.handlers = handlers;
  }

  connect(): void {
    this.closedByUser = false;
    this.open();
  }

  setRejoin(msg: C2S | null): void {
    this.rejoin = msg;
  }

  send(msg: C2S): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(msg));
      return;
    }
    if (this.closedByUser) return;
    if (this.queue.length < 24) this.queue.push(msg);
  }

  close(): void {
    this.closedByUser = true;
    this.cleanup();
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        /* ignore */
      }
      this.ws = null;
    }
    this.handlers.onStatus('closed');
  }

  private open(): void {
    this.cleanup();
    this.handlers.onStatus(this.attempts === 0 ? 'connecting' : 'reconnecting');
    let ws: WebSocket;
    try {
      ws = new WebSocket(this.url);
    } catch {
      this.scheduleReconnect();
      return;
    }
    this.ws = ws;

    ws.onopen = () => {
      this.attempts = 0;
      this.lastPong = Date.now();
      this.handlers.onStatus('open');
      if (this.rejoin) ws.send(JSON.stringify(this.rejoin));
      for (const msg of this.queue.splice(0)) ws.send(JSON.stringify(msg));
      this.pingTimer = window.setInterval(() => {
        if (ws.readyState !== WebSocket.OPEN) return;
        if (Date.now() - this.lastPong > 50_000) {
          ws.close();
          return;
        }
        ws.send(JSON.stringify({ t: 'ping', at: Date.now() } satisfies C2S));
      }, 15_000);
    };

    ws.onmessage = (event) => {
      let msg: S2C;
      try {
        msg = JSON.parse(String(event.data)) as S2C;
      } catch {
        return;
      }
      if (msg.t === 'pong') {
        this.lastPong = Date.now();
        return;
      }
      if (msg.t === 'welcome') this.lastPong = Date.now();
      this.handlers.onMessage(msg);
    };

    ws.onerror = () => {
      /* onclose 统一处理 */
    };

    ws.onclose = () => {
      this.cleanup();
      if (this.closedByUser) return;
      this.scheduleReconnect();
    };
  }

  private scheduleReconnect(): void {
    if (this.closedByUser) return;
    const delay = Math.min(8000, 500 * 2 ** this.attempts);
    this.attempts += 1;
    this.handlers.onStatus('reconnecting', `${Math.round(delay / 1000)} 秒后重试`);
    this.reconnectTimer = window.setTimeout(() => {
      if (!this.closedByUser) this.open();
    }, delay);
  }

  private cleanup(): void {
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.pingTimer !== null) {
      window.clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }
}