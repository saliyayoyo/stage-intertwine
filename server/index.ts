/**
 * 联机中继服务（路线 1）
 *
 * - 同一个端口同时提供静态页面与 WebSocket：`/ws`
 * - 服务端权威：房间持有完整状态，客户端只发动作
 * - 房间码 + 座位令牌（断线重连）+ 观战 + 回合超时 + 战报落盘
 *
 * 用法：
 *   node server/dist/index.mjs --port 8787 --dist dist
 *   cloudflared tunnel --url http://localhost:8787
 */

import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import crypto from 'node:crypto';
import { WebSocketServer, WebSocket } from 'ws';
import {
  NET_VERSION,
  ROOM_CODE_ALPHABET,
  isValidRoomCode,
  normalizeRoomCode,
  type C2S,
  type NetMode,
  type S2C,
} from '../src/net/protocol';
import { Room, normalizeConfig, roomHasOnline, sanitizeName, type Out, type ReplayRecord } from './rooms';
import { HEROES } from '../src/game/data';

interface Args {
  port: number;
  host: string;
  dist: string;
  replays: string;
}

function parseArgs(argv: string[]): Args {
  const get = (name: string, fallback: string): string => {
    const i = argv.indexOf(`--${name}`);
    return i >= 0 && argv[i + 1] ? argv[i + 1] : fallback;
  };
  return {
    port: Number(get('port', process.env.PORT ?? '8787')) || 8787,
    host: get('host', '0.0.0.0'),
    dist: path.resolve(get('dist', 'dist')),
    replays: path.resolve(get('replays', '回放')),
  };
}

const args = parseArgs(process.argv.slice(2));

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ogg': 'audio/ogg',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
};

// ── 战报 ───────────────────────────────────────────────────

function replayDir(): string {
  fs.mkdirSync(args.replays, { recursive: true });
  return args.replays;
}

function saveReplay(replay: ReplayRecord): void {
  try {
    const dir = replayDir();
    const name = `${replay.code}-${replay.endedAt ?? Date.now()}.json`;
    fs.writeFileSync(path.join(dir, name), JSON.stringify(replay, null, 2), 'utf8');
    console.log(`[replay] ${name}`);
  } catch (e) {
    console.error('[replay] 写入失败', e);
  }
}

function listReplays(): Array<{ code: string; file: string; endedAt: number; mode: string }> {
  try {
    const dir = replayDir();
    return fs
      .readdirSync(dir)
      .filter((f) => f.endsWith('.json'))
      .map((file) => {
        const [code, stamp] = file.replace(/\.json$/, '').split('-');
        return { code, file, endedAt: Number(stamp) || 0, mode: '' };
      })
      .sort((a, b) => b.endedAt - a.endedAt)
      .slice(0, 30);
  } catch {
    return [];
  }
}

function findReplay(code: string): { file: string; data: string } | null {
  const dir = replayDir();
  try {
    const files = fs
      .readdirSync(dir)
      .filter((f) => f.startsWith(`${code}-`) && f.endsWith('.json'))
      .sort()
      .reverse();
    if (files.length === 0) return null;
    return { file: files[0], data: fs.readFileSync(path.join(dir, files[0]), 'utf8') };
  } catch {
    return null;
  }
}

// ── HTTP ───────────────────────────────────────────────────

function serveStatic(req: http.IncomingMessage, res: http.ServerResponse): void {
  const url = new URL(req.url ?? '/', 'http://localhost');
  let pathname = decodeURIComponent(url.pathname);
  if (pathname === '/') pathname = '/index.html';
  const target = path.resolve(args.dist, `.${pathname}`);
  if (!target.startsWith(args.dist)) {
    res.writeHead(403).end('Forbidden');
    return;
  }
  fs.stat(target, (err, stat) => {
    if (err || !stat.isFile()) {
      if (pathname !== '/index.html') {
        // 单页应用兜底
        serveStatic({ ...req, url: '/index.html' } as http.IncomingMessage, res);
        return;
      }
      res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
      res.end('未找到页面。请先执行 npm run build，或用 --dist 指向构建目录。');
      return;
    }
    const ext = path.extname(target).toLowerCase();
    res.writeHead(200, {
      'content-type': MIME[ext] ?? 'application/octet-stream',
      'cache-control': ext === '.html' ? 'no-cache' : 'public, max-age=3600',
    });
    fs.createReadStream(target).pipe(res);
  });
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url ?? '/', 'http://localhost');
  if (url.pathname === '/api/health') {
    res.writeHead(200, { 'content-type': 'application/json; charset=utf-8' });
    res.end(
      JSON.stringify({
        ok: true,
        version: NET_VERSION,
        rooms: rooms.size,
        heroes: HEROES.map((h) => h.id),
        uptime: Math.round(process.uptime()),
      }),
    );
    return;
  }
  if (url.pathname === '/api/replays') {
    res.writeHead(200, { 'content-type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ replays: listReplays() }));
    return;
  }
  const match = url.pathname.match(/^\/api\/replay\/([A-Z0-9]{5})$/);
  if (match) {
    const found = findReplay(match[1]);
    if (!found) {
      res.writeHead(404, { 'content-type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ error: 'not-found' }));
      return;
    }
    res.writeHead(200, {
      'content-type': 'application/json; charset=utf-8',
      ...(url.searchParams.get('download')
        ? { 'content-disposition': `attachment; filename="${found.file}"` }
        : {}),
    });
    res.end(found.data);
    return;
  }
  serveStatic(req, res);
});

// ── WebSocket 房间广播 ─────────────────────────────────────

interface Conn {
  code: string;
  seat: number | 'spec';
  token: string;
  lastSeen: number;
  offline: boolean;
  windowStart: number;
  count: number;
}

const rooms = new Map<string, Room>();
const conns = new Map<WebSocket, Conn>();

function send(ws: WebSocket, msg: S2C): void {
  if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(msg));
}

function deliver(code: string, outs: Out[]): void {
  if (outs.length === 0) return;
  for (const [ws, conn] of conns) {
    if (conn.code !== code) continue;
    for (const out of outs) {
      const hit =
        out.to === 'all' ||
        (out.to === 'spec' ? conn.seat === 'spec' : conn.seat === out.to);
      if (hit) send(ws, out.msg);
    }
  }
}

function codeGen(): string {
  const alphabet = ROOM_CODE_ALPHABET;
  for (let attempt = 0; attempt < 50; attempt += 1) {
    let code = '';
    for (let i = 0; i < 5; i += 1) code += alphabet[crypto.randomInt(alphabet.length)];
    if (!rooms.has(code)) return code;
  }
  return crypto.randomUUID().slice(0, 5).toUpperCase();
}

function sendCurrent(ws: WebSocket, room: Room, seat: number | 'spec', now: number): void {
  if (!room.state || room.phase === 'lobby') return;
  const outs = room.startedOut(now);
  for (const out of outs) {
    const hit =
      out.to === 'all' ||
      (out.to === 'spec' ? seat === 'spec' : out.to === seat);
    if (hit) send(ws, out.msg);
  }
}

const wss = new WebSocketServer({ noServer: true });

server.on('upgrade', (req, socket, head) => {
  const url = new URL(req.url ?? '/', 'http://localhost');
  if (url.pathname !== '/ws') {
    socket.destroy();
    return;
  }
  wss.handleUpgrade(req, socket, head, (ws) => wss.emit('connection', ws, req));
});

wss.on('connection', (ws) => {
  conns.set(ws, {
    code: '',
    seat: 'spec',
    token: '',
    lastSeen: Date.now(),
    offline: false,
    windowStart: Date.now(),
    count: 0,
  });
  send(ws, { t: 'welcome', version: NET_VERSION, time: Date.now() });

  ws.on('message', (raw) => {
    const conn = conns.get(ws);
    if (!conn) return;
    const now = Date.now();
    conn.lastSeen = now;
    if (conn.offline) conn.offline = false;

    if (now - conn.windowStart > 1000) {
      conn.windowStart = now;
      conn.count = 0;
    }
    conn.count += 1;
    if (conn.count > 40) {
      send(ws, { t: 'error', code: 'rate', message: '操作太频繁，请稍后再试' });
      return;
    }

    let msg: C2S;
    try {
      msg = JSON.parse(String(raw)) as C2S;
    } catch {
      send(ws, { t: 'error', code: 'bad-request', message: '消息格式错误' });
      return;
    }

    if (msg.t === 'ping') {
      send(ws, { t: 'pong', at: msg.at });
      return;
    }

    if (msg.t === 'create') {
      if (msg.version !== NET_VERSION) {
        send(ws, {
          t: 'error',
          code: 'version',
          message: `版本不一致（服务器 ${NET_VERSION}，本机 ${msg.version}）。请刷新页面或使用同一版本。`,
        });
        return;
      }
      const mode: NetMode = msg.mode === 'blackjack' ? 'blackjack' : 'duel';
      const code = codeGen();
      const room = new Room(code, mode, normalizeConfig(mode, msg.config), now);
      room.onEnd = saveReplay;
      const token = crypto.randomUUID();
      const player = room.addPlayer({
        token,
        name: sanitizeName(msg.name, '房主'),
        heroId: msg.heroId,
        deck: msg.deck ?? [],
        deckName: msg.deckName ?? '',
        now,
      });
      if (!player) {
        send(ws, { t: 'error', code: 'busy', message: '创建房间失败' });
        return;
      }
      room.hostSeat = player.seat;
      rooms.set(code, room);
      conn.code = code;
      conn.seat = player.seat;
      conn.token = token;
      send(ws, { t: 'seated', code, seat: player.seat, token, room: room.snapshot() });
      console.log(`[room] ${code} ${mode} 创建`);
      return;
    }

    if (msg.t === 'join' || msg.t === 'spectate') {
      if (msg.version !== NET_VERSION) {
        send(ws, {
          t: 'error',
          code: 'version',
          message: `版本不一致（服务器 ${NET_VERSION}，本机 ${msg.version}）。请刷新页面或使用同一版本。`,
        });
        return;
      }
      const code = normalizeRoomCode(msg.code);
      if (!isValidRoomCode(code)) {
        send(ws, { t: 'error', code: 'not-found', message: '房间码格式不正确' });
        return;
      }
      const room = rooms.get(code);
      if (!room) {
        send(ws, { t: 'error', code: 'not-found', message: '房间不存在或已关闭' });
        return;
      }
      const wanted = 'token' in msg ? msg.token : undefined;
      const existing = wanted ? room.findPlayer(wanted) : undefined;
      if (existing) {
        conn.code = code;
        conn.seat = existing.seat;
        conn.token = existing.token;
        deliver(code, room.markPlayerOnline(existing.seat, true, now));
        send(ws, {
          t: 'seated',
          code,
          seat: existing.seat,
          token: existing.token,
          room: room.snapshot(),
        });
        sendCurrent(ws, room, existing.seat, now);
        return;
      }
      const specExisting = wanted ? room.findSpectator(wanted) : undefined;
      if (specExisting) {
        conn.code = code;
        conn.seat = 'spec';
        conn.token = specExisting.token;
        deliver(code, room.markSpectatorOnline(specExisting.token, true, now));
        send(ws, {
          t: 'seated',
          code,
          seat: 'spec',
          token: specExisting.token,
          room: room.snapshot(),
        });
        sendCurrent(ws, room, 'spec', now);
        return;
      }
      if (msg.t === 'join' && room.phase === 'lobby') {
        const token = crypto.randomUUID();
        const player = room.addPlayer({
          token,
          name: sanitizeName(msg.name, '玩家'),
          heroId: msg.heroId ?? '',
          deck: msg.deck ?? [],
          deckName: msg.deckName ?? '',
          now,
        });
        if (!player) {
          send(ws, { t: 'error', code: 'full', message: '房间已满，可以改为观战' });
          return;
        }
        conn.code = code;
        conn.seat = player.seat;
        conn.token = token;
        deliver(code, room.roomOut());
        send(ws, { t: 'seated', code, seat: player.seat, token, room: room.snapshot() });
        return;
      }
      // 对局已开始 / 房间已满：只能观战
      const token = crypto.randomUUID();
      const spec = room.addSpectator(token, msg.t === 'spectate' ? msg.name ?? '观众' : '观众', now);
      conn.code = code;
      conn.seat = 'spec';
      conn.token = spec.token;
      deliver(code, room.roomOut());
      send(ws, { t: 'seated', code, seat: 'spec', token: spec.token, room: room.snapshot() });
      sendCurrent(ws, room, 'spec', now);
      return;
    }

    const room = conn.code ? rooms.get(conn.code) : undefined;
    if (!room) {
      send(ws, { t: 'error', code: 'not-found', message: '尚未进入房间' });
      return;
    }

    if (msg.t === 'resync') {
      sendCurrent(ws, room, conn.seat, now);
      return;
    }

    if (msg.t === 'leave') {
      if (conn.seat !== 'spec') deliver(room.code, room.markPlayerOnline(conn.seat, false, now));
      send(ws, { t: 'left', message: '已离开房间' });
      conn.code = '';
      conn.seat = 'spec';
      conn.token = '';
      return;
    }

    if (conn.seat === 'spec') {
      send(ws, { t: 'error', code: 'bad-request', message: '观战模式不能操作' });
      return;
    }

    const outs = room.handle(conn.seat, msg, now);
    deliver(room.code, outs);
  });

  ws.on('close', () => {
    const conn = conns.get(ws);
    conns.delete(ws);
    if (!conn?.code) return;
    const room = rooms.get(conn.code);
    if (!room) return;
    if (conn.seat === 'spec') {
      deliver(conn.code, room.markSpectatorOnline(conn.token, false, Date.now()));
    } else {
      deliver(conn.code, room.markPlayerOnline(conn.seat, false, Date.now()));
    }
  });

  ws.on('error', () => {
    /* 连接错误由 close 统一处理 */
  });
});

// ── 心跳 / 超时 / 清理 ─────────────────────────────────────

setInterval(() => {
  const now = Date.now();
  for (const [code, room] of rooms) {
    deliver(code, room.tick(now));
    if (!roomHasOnline(room) && now - room.lastActivity > 10 * 60_000) {
      rooms.delete(code);
      console.log(`[room] ${code} 回收`);
    }
  }
  for (const [ws, conn] of conns) {
    if (!conn.offline && now - conn.lastSeen > 45_000) {
      conn.offline = true;
      const room = rooms.get(conn.code);
      if (room) {
        if (conn.seat === 'spec') deliver(conn.code, room.markSpectatorOnline(conn.token, false, now));
        else deliver(conn.code, room.markPlayerOnline(conn.seat, false, now));
      }
    }
    if (now - conn.lastSeen > 120_000) {
      ws.terminate();
    }
  }
}, 5_000).unref?.();

server.listen(args.port, args.host, () => {
  console.log('');
  console.log('  舞台交织 · 联机中继');
  console.log(`  版本    ${NET_VERSION}`);
  console.log(`  地址    http://localhost:${args.port}`);
  console.log(`  静态    ${args.dist}`);
  console.log(`  战报    ${args.replays}`);
  console.log('');
  console.log(`  公网共享：cloudflared tunnel --url http://localhost:${args.port}`);
  console.log('');
});