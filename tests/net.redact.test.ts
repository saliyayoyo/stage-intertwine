import { describe, expect, it } from 'vitest';
import { HEROES } from '../src/game/data';
import { createGame } from '../src/game/engine';
import { applyBjAction, createBlackjack } from '../src/game/lounge/blackjack';
import { hashPayload, redactBlackjack, redactGame } from '../src/net/redact';

const heroes: [string, string] = [HEROES[0].id, HEROES[1].id];

describe('联机视角裁剪 · 共演', () => {
  const state = createGame(heroes, 12345);

  it('保留本人手牌与牌库', () => {
    const view = redactGame(state, 0);
    expect(view.players[0].hand.map((c) => c.cardId)).toEqual(state.players[0].hand.map((c) => c.cardId));
    expect(view.players[0].deck.map((c) => c.cardId)).toEqual(state.players[0].deck.map((c) => c.cardId));
  });

  it('对手手牌与牌库只保留数量，不泄露卡牌 ID', () => {
    const view = redactGame(state, 0);
    const foe = view.players[1];
    expect(foe.hand.length).toBe(state.players[1].hand.length);
    expect(foe.deck.length).toBe(state.players[1].deck.length);
    expect(foe.hand.every((c) => c.cardId === '__hidden__')).toBe(true);
    expect(foe.deck.every((c) => c.cardId === '__hidden__')).toBe(true);
  });

  it('观众看不到任何一方手牌', () => {
    const view = redactGame(state, 0, true);
    for (const seat of [0, 1] as const) {
      expect(view.players[seat].hand.every((c) => c.cardId === '__hidden__')).toBe(true);
      expect(view.players[seat].deck.every((c) => c.cardId === '__hidden__')).toBe(true);
    }
  });

  it('把对手的待选替换为空，避免泄露候选牌', () => {
    const source = JSON.parse(JSON.stringify(state)) as typeof state;
    source.pending = {
      kind: 'pick_top2',
      player: 1,
      prompt: '对手弃牌',
      candidates: source.players[1].hand.map((c) => c.uid),
    };
    const view = redactGame(source, 0);
    expect(view.pending).toBeNull();
  });

  it('不改写原始状态', () => {
    const before = JSON.stringify(state);
    redactGame(state, 0);
    expect(JSON.stringify(state)).toBe(before);
  });
});

describe('联机视角裁剪 · 21 点', () => {
  it('牌堆顺序不下发，暗牌在翻开前替换为占位牌', () => {
    const base = createBlackjack([HEROES[0].id, HEROES[1].id], 7, { totalRounds: 1 });
    const dealt = applyBjAction(base, { type: 'DEAL' });
    if (!dealt.ok) throw new Error(dealt.error);
    const view = redactBlackjack(dealt.state);
    expect(view.deck).toHaveLength(0);
    expect(view.hiddenHole).toBe(true);
    const banker = view.players[view.bankerSeat];
    expect(banker.hand[0].id).toBe('hidden');
    expect(dealt.state.players[dealt.state.bankerSeat].hand[0].id).not.toBe('hidden');
  });

  it('暗牌翻开后正常下发', () => {
    const base = createBlackjack([HEROES[0].id, HEROES[1].id], 7, { totalRounds: 1 });
    const dealt = applyBjAction(base, { type: 'DEAL' });
    if (!dealt.ok) throw new Error(dealt.error);
    const revealed = JSON.parse(JSON.stringify(dealt.state)) as typeof dealt.state;
    revealed.holeRevealed = true;
    const view = redactBlackjack(revealed);
    expect(view.hiddenHole).toBeUndefined();
    expect(view.players[view.bankerSeat].hand[0].id).not.toBe('hidden');
  });

  it('强化候选只下发给本人，其他座位与观众为空', () => {
    const base = createBlackjack([HEROES[0].id, HEROES[1].id], 7, { totalRounds: 4 });
    const s = JSON.parse(JSON.stringify(base)) as typeof base;
    s.phase = 'upgrade';
    s.activeSeat = 0;
    s.upgradeOffers = {
      0: ['high_limit', 'resultism', 'magic_hand'],
      1: ['peach_oath', 'small_hide', 'emergency_brake'],
    };
    const v0 = redactBlackjack(s, 0);
    expect(v0.upgradeOffers[0]).toHaveLength(3);
    expect(v0.upgradeOffers[1]).toHaveLength(0);
    const v1 = redactBlackjack(s, 1);
    expect(v1.upgradeOffers[0]).toHaveLength(0);
    expect(v1.upgradeOffers[1]).toHaveLength(3);
    const spec = redactBlackjack(s);
    expect(spec.upgradeOffers[0]).toHaveLength(0);
    expect(spec.upgradeOffers[1]).toHaveLength(0);
  });

  it('特长待选候选牌（星之指引）只下发给本人，其他座位与观战不可见', () => {
    const base = createBlackjack([HEROES[0].id, HEROES[1].id], 7);
    const s = JSON.parse(JSON.stringify(base)) as typeof base;
    s.phase = 'perk';
    s.activeSeat = 0;
    s.pendingPerk = {
      kind: 'haruka_pick',
      seat: 0,
      serial: 1,
      sourceName: '星之指引',
      options: ['0', '1'],
      cards: [
        { id: 'spades-5', suit: 'spades', rank: '5' },
        { id: 'hearts-K', suit: 'hearts', rank: 'K' },
      ],
    };
    const v0 = redactBlackjack(s, 0);
    expect(v0.pendingPerk?.cards).toHaveLength(2);
    const v1 = redactBlackjack(s, 1);
    expect(v1.pendingPerk?.seat).toBe(0);
    expect(v1.pendingPerk?.cards).toBeUndefined();
    expect(JSON.stringify(v1)).not.toContain('hearts-K');
    const spec = redactBlackjack(s);
    expect(spec.pendingPerk?.cards).toBeUndefined();
    expect(JSON.stringify(spec)).not.toContain('hearts-K');
  });
});

describe('快照校验和', () => {
  it('相同内容得到相同 hash，不同内容不同', () => {
    expect(hashPayload({ a: 1 })).toBe(hashPayload({ a: 1 }));
    expect(hashPayload({ a: 1 })).not.toBe(hashPayload({ a: 2 }));
  });
});
