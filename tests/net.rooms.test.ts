import { describe, expect, it } from 'vitest';
import { HEROES } from '../src/game/data';
import { getMulliganInfo } from '../src/game/engine';
import type { GameState } from '../src/game/types';
import { BJ_PERK_MAP, type BjState } from '../src/game/lounge/blackjack';
import { Room } from '../server/rooms';
import type { S2C } from '../src/net/protocol';

const heroes = HEROES.map((h) => h.id);

function addPlayers(room: Room, count: number, now = 1000): void {
  for (let i = 0; i < count; i += 1) {
    const p = room.addPlayer({
      token: `t${i}`,
      name: `玩家${i}`,
      heroId: heroes[i % heroes.length],
      deck: [],
      deckName: '测试卡组',
      now,
    });
    expect(p).not.toBeNull();
  }
}

describe('房间 · 共演', () => {
  it('开局按种子映射引擎座位，并按座位裁剪手牌', () => {
    const room = new Room('AAAAA', 'duel', { turnSeconds: 300 }, 1000);
    addPlayers(room, 2);
    const outs = room.begin(12345, 1000);
    const started = outs.filter((o) => o.msg.t === 'started');
    expect(started).toHaveLength(3); // 2 位玩家 + 观众
    const s0 = started.find((o) => o.to === 0)?.msg as Extract<S2C, { t: 'started' }>;
    const s1 = started.find((o) => o.to === 1)?.msg as Extract<S2C, { t: 'started' }>;
    expect(s0.engineSeat).not.toBe(s1.engineSeat);
    const v0 = s0.state as GameState;
    const v1 = s1.state as GameState;
    // 各自能看自己的手牌，看不到对手的
    expect(v0.players[s0.engineSeat].hand.some((c) => c.cardId !== '__hidden__')).toBe(true);
    expect(v0.players[s1.engineSeat].hand.every((c) => c.cardId === '__hidden__')).toBe(true);
    expect(v1.players[s1.engineSeat].hand.some((c) => c.cardId !== '__hidden__')).toBe(true);
  });

  it('只允许当前调度 / 行动座位操作', () => {
    const room = new Room('AAAAB', 'duel', { turnSeconds: 300 }, 1000);
    addPlayers(room, 2);
    room.begin(999, 1000);
    const state = room.state as GameState;
    const info = getMulliganInfo(state);
    expect(info).not.toBeNull();
    const ownerSeat = room.engineSeatBySeat.findIndex((e) => e === info!.player);
    const otherSeat = ownerSeat === 0 ? 1 : 0;

    const rejected = room.handle(otherSeat, { t: 'action', action: { type: 'MULLIGAN', cardUids: [] } }, 1100);
    expect(rejected.some((o) => o.msg.t === 'error')).toBe(true);

    const accepted = room.handle(ownerSeat, { t: 'action', action: { type: 'MULLIGAN', cardUids: [] } }, 1200);
    expect(accepted.some((o) => o.msg.t === 'state')).toBe(true);
  });

  it('超时判负并广播终局', () => {
    const room = new Room('AAAAC', 'duel', { turnSeconds: 1 }, 1000);
    addPlayers(room, 2);
    room.begin(5, 1000);
    const outs = room.tick(3000);
    const ended = outs.find((o) => o.to === 0)?.msg as Extract<S2C, { t: 'state' }>;
    expect(ended).toBeTruthy();
    const state = ended.state as GameState;
    expect(state.phase).toBe('ended');
    expect(state.winner).not.toBeNull();
    expect(room.phase).toBe('ended');
  });

  it('记录战报动作', () => {
    const room = new Room('AAAAD', 'duel', { turnSeconds: 300 }, 1000);
    addPlayers(room, 2);
    room.begin(77, 1000);
    const state = room.state as GameState;
    const info = getMulliganInfo(state)!;
    const seat = room.engineSeatBySeat.findIndex((e) => e === info.player);
    room.handle(seat, { t: 'action', action: { type: 'MULLIGAN', cardUids: [] } }, 1100);
    expect(room.replay?.actions).toHaveLength(1);
    expect(room.replay?.actions[0]).toEqual({ type: 'MULLIGAN', cardUids: [] });
  });
});

describe('房间 · 21 点', () => {
  it('只有房主能发牌，只有当前座位能要牌', () => {
    const room = new Room('BBBBA', 'blackjack', { laps: 1, thinkSeconds: 0, maxSeats: 3 }, 1000);
    addPlayers(room, 3);
    room.begin(42, 1000);
    const host = room.hostSeat;
    const notHost = host === 0 ? 1 : 0;

    expect(room.handle(notHost, { t: 'action', action: { type: 'DEAL' } }, 1100).some((o) => o.msg.t === 'error')).toBe(true);
    expect(room.handle(host, { t: 'action', action: { type: 'DEAL' } }, 1200).some((o) => o.msg.t === 'state')).toBe(true);

    const state = room.state as BjState;
    expect(state.activeSeat).not.toBeNull();
    const wrong = state.activeSeat === 0 ? 1 : 0;
    expect(room.handle(wrong, { t: 'action', action: { type: 'HIT' } }, 1300).some((o) => o.msg.t === 'error')).toBe(true);

    const active = state.activeSeat!;
    const before = state.players[active].hand.length;
    const outs = room.handle(active, { t: 'action', action: { type: 'HIT' } }, 1400);
    expect(outs.some((o) => o.msg.t === 'state')).toBe(true);
    const after = (room.state as BjState).players[active].hand.length;
    expect(after).toBeGreaterThanOrEqual(before);
  });

  it('思考超时由服务端自动停牌', () => {
    const room = new Room('BBBBB', 'blackjack', { laps: 1, thinkSeconds: 15, maxSeats: 2 }, 1000);
    addPlayers(room, 2);
    room.begin(9, 1000);
    room.handle(room.hostSeat, { t: 'action', action: { type: 'DEAL' } }, 1000);
    const first = (room.state as BjState).activeSeat;
    expect(first).not.toBeNull();
    const outs = room.tick(17_000);
    expect(outs.some((o) => o.msg.t === 'state')).toBe(true);
    const after = room.state as BjState;
    expect(after.activeSeat).not.toBe(first);
  });

  it('强化只能由当前座位选择，候选按座位下发', () => {
    const room = new Room('BBBBE', 'blackjack', { laps: 2, thinkSeconds: 0, maxSeats: 2 }, 1000);
    addPlayers(room, 2);
    room.begin(21, 1000);
    const st = room.state as BjState;
    st.phase = 'upgrade';
    st.activeSeat = 0;
    st.upgradeOffers = {
      0: ['high_limit', 'resultism', 'magic_hand'],
      1: ['peach_oath', 'small_hide', 'emergency_brake'],
    };
    const wrong = room.handle(1, { t: 'action', action: { type: 'PICK_UPGRADE', id: 'high_limit' } }, 1100);
    expect(wrong.some((o) => o.msg.t === 'error')).toBe(true);

    const outs = room.handle(0, { t: 'action', action: { type: 'PICK_UPGRADE', id: 'high_limit' } }, 1200);
    const to0 = outs.find((o) => o.to === 0 && o.msg.t === 'state')?.msg as Extract<S2C, { t: 'state' }>;
    const to1 = outs.find((o) => o.to === 1 && o.msg.t === 'state')?.msg as Extract<S2C, { t: 'state' }>;
    const spec = outs.find((o) => o.to === 'spec' && o.msg.t === 'state')?.msg as Extract<S2C, { t: 'state' }>;
    expect(to0).toBeTruthy();
    expect((to0.state as BjState).upgradeOffers[0]).toHaveLength(0);
    expect((to0.state as BjState).upgradeOffers[1]).toHaveLength(0);
    expect((to1.state as BjState).upgradeOffers[1]).toHaveLength(3);
    expect((to1.state as BjState).upgradeOffers[0]).toHaveLength(0);
    expect((spec.state as BjState).upgradeOffers[1]).toHaveLength(0);
  });

  it('全部局数结束后进入终局并写出战报', () => {
    const room = new Room('BBBBC', 'blackjack', { laps: 1, thinkSeconds: 0, maxSeats: 2 }, 1000);
    addPlayers(room, 2);
    let saved: unknown = null;
    room.onEnd = (r) => {
      saved = r;
    };
    room.begin(11, 1000);
    room.handle(room.hostSeat, { t: 'action', action: { type: 'DEAL' } }, 1100);

    let guard = 0;
    while (room.phase === 'playing' && guard < 60) {
      const st = room.state as BjState;
      if (st.phase === 'settled') {
        room.handle(room.hostSeat, { t: 'action', action: { type: 'NEXT_ROUND' } }, 2000 + guard);
        room.handle(room.hostSeat, { t: 'action', action: { type: 'DEAL' } }, 2100 + guard);
      } else if (st.activeSeat !== null) {
        room.handle(st.activeSeat, { t: 'action', action: { type: 'STAND' } }, 2200 + guard);
      } else {
        break;
      }
      guard += 1;
    }
    if (room.phase === 'playing') {
      const st = room.state as BjState;
      if (st.phase === 'settled') {
        room.handle(room.hostSeat, { t: 'action', action: { type: 'NEXT_ROUND' } }, 5000);
      }
    }
    expect(guard).toBeLessThan(60);
    expect(saved).toBeTruthy();
  });

  it('偶像初始特长：USE_PERK 仅当前座位可用，PERK_CHOICE 仅待选座位可提交', () => {
    const room = new Room('BPERK', 'blackjack', { laps: 1, thinkSeconds: 15, maxSeats: 2 }, 1000);
    room.addPlayer({ token: 'p0', name: '玩家0', heroId: heroes[0], deck: [], deckName: '', now: 1000 });
    room.addPlayer({ token: 'p1', name: '玩家1', heroId: heroes[1], deck: [], deckName: '', now: 1000 });
    room.begin(77, 1000);
    room.handle(room.hostSeat, { t: 'action', action: { type: 'DEAL' } }, 1100);
    const st = room.state as BjState;
    const activePerkHero = Object.keys(BJ_PERK_MAP).find((id) => BJ_PERK_MAP[id].mode === 'active')!;
    st.activeSeat = 0;
    st.players[0].heroId = activePerkHero;
    st.players[0].usedPerk = false;
    if (activePerkHero === 'hero_rinne') {
      st.players[0].hand = [{ id: 'spades-2', suit: 'spades', rank: '2' }];
    }
    const wrongUse = room.handle(1, { t: 'action', action: { type: 'USE_PERK' } }, 1200);
    expect(wrongUse.some((o) => o.msg.t === 'error')).toBe(true);

    const used = room.handle(0, { t: 'action', action: { type: 'USE_PERK' } }, 1300);
    expect(used.some((o) => o.msg.t === 'state')).toBe(true);
    expect(used.some((o) => o.msg.t === 'error')).toBe(false);

    const st2 = room.state as BjState;
    if (BJ_PERK_MAP['hero_haruka']) {
      st2.phase = 'perk';
      st2.activeSeat = 0;
      st2.players[0].hand = [];
      st2.pendingPerk = {
        kind: 'haruka_pick',
        seat: 0,
        serial: 99,
        sourceName: '星之指引',
        options: ['0', '1'],
        cards: [
          { id: 'spades-5', suit: 'spades', rank: '5' },
          { id: 'hearts-6', suit: 'hearts', rank: '6' },
        ],
      };
    } else {
      st2.phase = 'perk';
      st2.activeSeat = 0;
      st2.players[0].hand = [{ id: 'spades-4', suit: 'spades', rank: '4' }];
      st2.pendingPerk = {
        kind: 'mio_discard',
        seat: 0,
        serial: 99,
        sourceName: '月下低语',
        options: ['0'],
      };
    }
    const wrongPick = room.handle(1, { t: 'action', action: { type: 'PERK_CHOICE', choice: '0' } }, 1400);
    expect(wrongPick.some((o) => o.msg.t === 'error')).toBe(true);
    const picked = room.handle(0, { t: 'action', action: { type: 'PERK_CHOICE', choice: '0' } }, 1500);
    expect(picked.some((o) => o.msg.t === 'error')).toBe(false);
    expect((room.state as BjState).pendingPerk).toBeNull();
  });
});

describe('房间 · 座位与配置', () => {
  it('24 点人数上限生效，观战可加入', () => {
    const room = new Room('CCCCA', 'blackjack', { maxSeats: 2, laps: 1, thinkSeconds: 0 }, 1000);
    addPlayers(room, 2);
    const third = room.addPlayer({
      token: 'x',
      name: '第三人',
      heroId: heroes[0],
      deck: [],
      deckName: '',
      now: 1000,
    });
    expect(third).toBeNull();
    expect(room.addSpectator('spec1', '观众', 1000).name).toBe('观众');
    expect(room.snapshot().spectatorCount).toBe(1);
  });

  it('房主离开后自动转移', () => {
    const room = new Room('CCCCB', 'blackjack', { maxSeats: 3, laps: 1, thinkSeconds: 0 }, 1000);
    addPlayers(room, 3);
    room.removePlayer(0);
    expect(room.hostSeat).toBe(1);
  });
});
