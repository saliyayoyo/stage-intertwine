/**
 * 联机冒烟测试：真实启动双客户端，验证建房 / 加入 / 开局 / 视角裁剪 / 座位校验 / 断线重连 / 21 点。
 *
 * 用法：先启动中继（npm run server），再执行
 *   node scripts/online-smoke.mjs
 */

import WebSocket from 'ws';

const URL = process.env.URL ?? 'ws://127.0.0.1:8787/ws';
const HTTP = URL.replace(/^ws/, 'http').replace(/\/ws$/, '');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function open() {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(URL);
    const c = { ws, msgs: [], name: '' };
    ws.on('message', (data) => {
      try {
        c.msgs.push(JSON.parse(String(data)));
      } catch {
        /* ignore */
      }
    });
    ws.on('open', () => resolve(c));
    ws.on('error', reject);
  });
}

function send(c, msg) {
  c.ws.send(JSON.stringify(msg));
}

async function until(fn, ms = 4000, label = '条件') {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    const value = fn();
    if (value) return value;
    await sleep(40);
  }
  throw new Error(`等待超时：${label}`);
}

const latestState = (c) => {
  for (let i = c.msgs.length - 1; i >= 0; i -= 1) {
    const m = c.msgs[i];
    if (m.t === 'state' || m.t === 'started') return m;
  }
  return null;
};

function assert(cond, message) {
  if (!cond) throw new Error(`断言失败：${message}`);
}

async function waitWelcome(c) {
  return until(() => c.msgs.find((m) => m.t === 'welcome'), 4000, 'welcome');
}

async function run() {
  const health = await fetch(`${HTTP}/api/health`).then((r) => r.json());
  console.log('服务器版本', health.version);
  const version = health.version;
  const [heroA, heroB, heroC] = health.heroes ?? ['hero_mano', 'hero_ritsu', 'hero_yoru'];

  // ── 共演 ──────────────────────────────────────────────
  const a = await open();
  await waitWelcome(a);
  send(a, {
    t: 'create',
    version,
    mode: 'duel',
    name: '甲',
    heroId: heroA,
    config: { turnSeconds: 300 },
  });
  const seatedA = await until(() => a.msgs.find((m) => m.t === 'seated'), 4000, 'A 入座');
  assert(seatedA.seat === 0, 'A 应坐 0 号位');
  const code = seatedA.code;
  console.log('房间码', code);

  const b = await open();
  await waitWelcome(b);
  send(b, {
    t: 'join',
    version,
    code,
    name: '乙',
    heroId: heroB,
  });
  const seatedB = await until(() => b.msgs.find((m) => m.t === 'seated'), 4000, 'B 入座');
  assert(seatedB.seat === 1, 'B 应坐 1 号位');

  send(a, { t: 'start' });
  const startedA = await until(
    () => a.msgs.find((m) => m.t === 'started'),
    4000,
    'A 收到开局',
  );
  const startedB = await until(
    () => b.msgs.find((m) => m.t === 'started'),
    4000,
    'B 收到开局',
  );
  assert(startedA.engineSeat !== startedB.engineSeat, '双方引擎座位应不同');
  console.log('引擎座位', startedA.engineSeat, startedB.engineSeat);

  // 视角裁剪
  const viewA = startedA.state;
  const foeSeat = startedB.engineSeat;
  assert(
    viewA.players[foeSeat].hand.every((c) => c.cardId === '__hidden__'),
    'A 不应看到 B 的手牌',
  );
  assert(
    viewA.players[startedA.engineSeat].hand.some((c) => c.cardId !== '__hidden__'),
    'A 应看到自己的手牌',
  );

  // 调度
  for (let step = 0; step < 6; step += 1) {
    const msg = latestState(a);
    const state = msg.state;
    if (state.phase !== 'mulligan') break;
    const player = state.mulligan.sequence[state.mulligan.step];
    const who = startedA.engineSeat === player ? a : b;
    send(who, { t: 'action', action: { type: 'MULLIGAN', cardUids: [] } });
    await sleep(220);
  }
  const playingA = await until(
    () => {
      const m = latestState(a);
      return m && m.state.phase === 'playing' ? m : null;
    },
    4000,
    '进入对局',
  );
  console.log('进入对局，第', playingA.state.turnNumber, '回合');

  // 非当前行动方操作应被拒绝
  const activeEngine = playingA.state.active;
  const nonActive = activeEngine === startedA.engineSeat ? b : a;
  const errorBefore = nonActive.msgs.filter((m) => m.t === 'error').length;
  send(nonActive, { t: 'action', action: { type: 'END_TURN' } });
  await until(
    () => nonActive.msgs.filter((m) => m.t === 'error').length > errorBefore,
    3000,
    '非行动方被拒绝',
  );
  console.log('座位校验通过');

  // 当前行动方结束回合
  const active = activeEngine === startedA.engineSeat ? a : b;
  const seqBefore = latestState(a).seq ?? 0;
  send(active, { t: 'action', action: { type: 'END_TURN' } });
  await until(
    () => {
      const m = latestState(a);
      return m && (m.seq ?? 0) > seqBefore && m.state.turnNumber > playingA.state.turnNumber;
    },
    4000,
    '回合推进',
  );
  console.log('回合推进通过');

  // 断线重连
  b.ws.close();
  await sleep(300);
  const b2 = await open();
  await waitWelcome(b2);
  send(b2, {
    t: 'join',
    version,
    code,
    name: '乙',
    token: seatedB.token,
  });
  const seatedB2 = await until(() => b2.msgs.find((m) => m.t === 'seated'), 4000, 'B 重连入座');
  assert(seatedB2.seat === 1, '重连后应回到 1 号位');
  const resumed = await until(
    () => b2.msgs.find((m) => m.t === 'started'),
    4000,
    'B 重连收到局面',
  );
  assert(resumed.state.phase === 'playing', '重连后应恢复进行中的对局');
  console.log('断线重连通过');
  a.ws.close();
  b2.ws.close();

  // ── 21 点 ─────────────────────────────────────────────
  const c = await open();
  await waitWelcome(c);
  send(c, {
    t: 'create',
    version,
    mode: 'blackjack',
    name: '丙',
    heroId: heroA,
    config: { maxSeats: 2, laps: 1, thinkSeconds: 15 },
  });
  const seatedC = await until(() => c.msgs.find((m) => m.t === 'seated'), 4000, 'C 入座');
  const d = await open();
  await waitWelcome(d);
  send(d, { t: 'join', version, code: seatedC.code, name: '丁', heroId: heroC });
  await until(() => d.msgs.find((m) => m.t === 'seated'), 4000, 'D 入座');

  send(c, { t: 'start' });
  const startedC = await until(() => c.msgs.find((m) => m.t === 'started'), 4000, 'C 收到牌局');
  const startedD = await until(() => d.msgs.find((m) => m.t === 'started'), 4000, 'D 收到牌局');
  assert(startedC.state.deck.length === 0, '牌堆顺序不应下发');
  assert(startedC.state.hiddenHole === true, '暗牌应被标记隐藏');

  send(c, { t: 'action', action: { type: 'DEAL' } });
  const dealt = await until(
    () => {
      const m = latestState(c);
      return m && m.state.phase === 'playing' ? m : null;
    },
    4000,
    '发牌',
  );
  const banker = dealt.state.players[dealt.state.bankerSeat];
  assert(banker.hand[0]?.id === 'hidden', '暗牌应替换为占位牌');
  assert(dealt.state.deck.length === 0, '发牌后牌堆仍不应下发');
  const activeSeat = dealt.state.activeSeat;
  const wrong = activeSeat === 0 ? d : c;
  const errBefore = wrong.msgs.filter((m) => m.t === 'error').length;
  send(wrong, { t: 'action', action: { type: 'HIT' } });
  await until(
    () => wrong.msgs.filter((m) => m.t === 'error').length > errBefore,
    3000,
    '非行动座位被拒绝',
  );
  const right = activeSeat === 0 ? c : d;
  const seqBefore2 = latestState(c).seq;
  send(right, { t: 'action', action: { type: 'STAND' } });
  await until(() => (latestState(c).seq ?? 0) > seqBefore2, 4000, '21 点行动生效');
  console.log('21 点联机通过');

  c.ws.close();
  d.ws.close();
  await sleep(200);
  console.log('\n全部联机冒烟测试通过');
}

run().catch((e) => {
  console.error('\n联机冒烟测试失败：', e.message);
  process.exit(1);
});