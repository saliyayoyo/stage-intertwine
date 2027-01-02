import { describe, expect, it } from 'vitest';
import { HEROES } from '../src/game/data';
import { chooseBjAiAction, isBjAiTurn } from '../src/game/ai/blackjack';
import {
  applyBjAction,
  BJ_PERK_MAP,
  BJ_PERKS,
  bjBankerSeatForRound,
  bjActivePerkError,
  bjHiddenScore,
  bjIsStandardDeck,
  bjMakeDeck,
  bjPlayerLimit,
  bjPlayerTotal,
  bjRanking,
  createBlackjack as createBlackjackRaw,
  type BjCard,
  type BjOptions,
  type BjRank,
  type BjState,
} from '../src/game/lounge/blackjack';
import { BJ_PERK_RULES } from '../src/ui/blackjackRules';

/**
 * 基础规则回归测试统一关闭偶像初始特长（perks=false），确保原有 21 点规则底座断言不被角色被动干扰；
 * 下方「偶像初始特长」测试组通过 createBlackjackRaw 显式开启特长测试。
 */
function createBlackjack(heroIds: string[], seed = 1, options: BjOptions = {}): BjState {
  return createBlackjackRaw(heroIds, seed, { perks: false, ...options });
}

const heroIds = HEROES.map((h) => h.id);
const H2 = [heroIds[0], heroIds[1]];
const H3 = [heroIds[0], heroIds[1], heroIds[2]];

let seq = 0;
function card(rank: BjRank, suit: BjCard['suit'] = 'spades'): BjCard {
  seq += 1;
  return { id: `${suit}-${rank}-${seq}`, suit, rank };
}

function must(state: BjState, action: Parameters<typeof applyBjAction>[1]): BjState {
  const res = applyBjAction(state, action);
  if (!res.ok) throw new Error(`expected ok, got: ${res.error}`);
  return res.state;
}

/** 把牌放到牌堆顶（下一次抽到） */
function pushTop(state: BjState, ...cards: BjCard[]): void {
  state.deck.push(...[...cards].reverse());
}

function standAll(state: BjState): BjState {
  let s = state;
  let guard = 0;
  while (s.phase === 'playing') {
    s = must(s, { type: 'STAND' });
    guard += 1;
    if (guard > 30) throw new Error('standAll 未收敛');
  }
  return s;
}

function playRoundAllStand(state: BjState): BjState {
  return standAll(must(state, { type: 'DEAL' }));
}

describe('21 点 · 基础与开牌', () => {
  it('标准牌堆与开局状态', () => {
    expect(bjIsStandardDeck(bjMakeDeck())).toBe(true);
    const s = createBlackjack(H2, 7);
    expect(s.phase).toBe('ready');
    expect(s.bankerSeat).toBe(0);
    expect(s.players).toHaveLength(2);
    expect(s.players.every((p) => p.hand.length === 0)).toBe(true);
    expect(s.players.every((p) => p.upgrades.length === 0)).toBe(true);
  });

  it('每人初始 1 张，庄家暗置，庄家下家先行动', () => {
    const s = must(createBlackjack(H2, 7), { type: 'DEAL' });
    expect(s.phase).toBe('playing');
    expect(s.players.every((p) => p.hand.length === 1)).toBe(true);
    expect(s.holeRevealed).toBe(false);
    expect(s.activeSeat).toBe(1);
    expect(s.decisionRound).toBe(1);
    expect(bjPlayerLimit(s, s.players[0])).toBe(21);
  });

  it('共同选择轮：每人各行动一次后才进入下一轮', () => {
    let s = must(createBlackjack(H2, 7), { type: 'DEAL' });
    expect(s.activeSeat).toBe(1);
    s = must(s, { type: 'STAND' });
    // 轮到庄家（每轮最后）
    expect(s.activeSeat).toBe(0);
    expect(s.decisionRound).toBe(1);
    expect(s.holeRevealed).toBe(true);
    s = must(s, { type: 'STAND' });
    // 两人都停牌 → 结算
    expect(s.phase).toBe('settled');
  });

  it('未停牌者进入下一次共同选择', () => {
    let s = must(createBlackjack(H2, 7), { type: 'DEAL' });
    s.players[1].hand = [card('10')];
    s.players[1].status = 'playing';
    pushTop(s, card('5'));
    s = must(s, { type: 'HIT' });
    expect(s.activeSeat).toBe(0);
    s = must(s, { type: 'STAND' });
    // 庄家停牌、玩家 1 仍未停牌 → 下一轮
    expect(s.phase).toBe('playing');
    expect(s.decisionRound).toBe(2);
    expect(s.activeSeat).toBe(1);
  });
});

describe('21 点 · 结算与轮转', () => {
  it('未爆牌计入点数，爆牌 0 分', () => {
    let s = must(createBlackjack(H2, 7), { type: 'DEAL' });
    s.players[0].hand = [card('10'), card('9')];
    s.players[1].hand = [card('10'), card('10'), card('5')];
    s.players[1].status = 'bust';
    s.players[0].status = 'playing';
    s.holeRevealed = true;
    s.activeSeat = 0;
    s = must(s, { type: 'STAND' });
    expect(s.phase).toBe('settled');
    expect(s.players[0].roundPoints).toBe(19);
    expect(s.players[1].roundPoints).toBe(0);
  });

  it('庄家按座位轮换，全部局数后排名', () => {
    let s = createBlackjack(H3, 9, { totalRounds: 3 });
    expect(s.bankerSeat).toBe(bjBankerSeatForRound(1, 3));
    s = playRoundAllStand(s);
    s = must(s, { type: 'NEXT_ROUND' });
    expect(s.round).toBe(2);
    expect(s.bankerSeat).toBe(1);
    expect(bjRanking(s)).toHaveLength(3);
  });
});

describe('21 点 · 强化阶段', () => {
  it('2 轮局在第 1 轮结束进入强化，3 选 1', () => {
    let s = createBlackjack(H2, 11, { totalRounds: 4 });
    s = playRoundAllStand(s);
    s = must(s, { type: 'NEXT_ROUND' });
    expect(s.round).toBe(2);
    expect(s.phase).toBe('ready');
    s = playRoundAllStand(s);
    s = must(s, { type: 'NEXT_ROUND' });
    expect(s.phase).toBe('upgrade');
    expect(s.activeSeat).toBe(0);
    expect(s.upgradeOffers[0]).toHaveLength(3);
    expect(s.upgradeOffers[1]).toHaveLength(3);
    const first = s.upgradeOffers[0][0];
    s = must(s, { type: 'PICK_UPGRADE', id: first });
    expect(s.activeSeat).toBe(1);
    s = must(s, { type: 'PICK_UPGRADE', id: s.upgradeOffers[1][0] });
    expect(s.phase).toBe('ready');
    expect(s.round).toBe(3);
    expect(s.players[0].upgrades).toEqual([first]);
    expect(s.players[1].upgrades).toHaveLength(1);
  });

  it('3 轮局两次强化，已选强化不再出现', () => {
    let s = createBlackjack(H2, 13, { totalRounds: 6 });
    s = playRoundAllStand(s);
    s = must(s, { type: 'NEXT_ROUND' });
    s = playRoundAllStand(s);
    s = must(s, { type: 'NEXT_ROUND' });
    expect(s.phase).toBe('upgrade');
    const firstPick = s.upgradeOffers[0][0];
    s = must(s, { type: 'PICK_UPGRADE', id: firstPick });
    s = must(s, { type: 'PICK_UPGRADE', id: s.upgradeOffers[1][0] });
    // 第 3、4 局
    s = playRoundAllStand(s);
    s = must(s, { type: 'NEXT_ROUND' });
    s = playRoundAllStand(s);
    s = must(s, { type: 'NEXT_ROUND' });
    expect(s.phase).toBe('upgrade');
    expect(s.upgradeOffers[0]).not.toContain(firstPick);
    expect(s.upgradeOffers[0]).toHaveLength(3);
  });
});

describe('21 点 · 强化效果', () => {
  it('高上限：上限 +5', () => {
    const s = createBlackjack(H2, 1);
    s.players[0].upgrades = ['high_limit'];
    expect(bjPlayerLimit(s, s.players[0])).toBe(26);
    expect(bjPlayerLimit(s, s.players[1])).toBe(21);
  });

  it('结果论：未爆牌结算额外 +4', () => {
    let s = must(createBlackjack(H2, 1), { type: 'DEAL' });
    s.players[0].hand = [card('10'), card('9')];
    s.players[0].upgrades = ['resultism'];
    s.players[1].hand = [card('10'), card('8')];
    s.activeSeat = 1;
    s.players[1].status = 'playing';
    s = standAll(s);
    expect(s.players[0].roundPoints).toBe(23);
    expect(s.players[1].roundPoints).toBe(18);
  });

  it('小藏不算藏：2/3 不计点数，结算额外加值', () => {
    let s = must(createBlackjack(H2, 1), { type: 'DEAL' });
    s.players[1].hand = [card('10')];
    s.players[1].upgrades = ['small_hide'];
    s.deck = [];
    pushTop(s, card('2'));
    s = must(s, { type: 'HIT' });
    expect(s.players[1].hand.some((c) => c.hidden)).toBe(true);
    expect(bjPlayerTotal(s.players[1])).toBe(10);
    expect(bjHiddenScore(s.players[1])).toBe(2);
    s = standAll(s);
    expect(s.players[1].roundPoints).toBe(12);
  });

  it('魔术手：把抽到的牌换成 7', () => {
    let s = must(createBlackjack(H2, 1), { type: 'DEAL' });
    s.players[1].hand = [card('10')];
    s.players[1].upgrades = ['magic_hand'];
    s.deck = [];
    pushTop(s, card('5'));
    s = must(s, { type: 'HIT' });
    expect(s.phase).toBe('magic');
    expect(s.pendingMagic?.seat).toBe(1);
    s = must(s, { type: 'MAGIC_REPLACE' });
    expect(s.players[1].hand.at(-1)?.rank).toBe('7');
    expect(bjPlayerTotal(s.players[1])).toBe(17);
  });

  it('魔术手换 7 后超限仍爆牌', () => {
    let s = must(createBlackjack(H2, 1), { type: 'DEAL' });
    s.players[1].hand = [card('10'), card('8')];
    s.players[1].upgrades = ['magic_hand'];
    s.deck = [];
    pushTop(s, card('2'));
    s = must(s, { type: 'HIT' });
    s = must(s, { type: 'MAGIC_REPLACE' });
    expect(s.players[1].status).toBe('bust');
  });

  it('紧急制动：首次爆牌减半并停牌', () => {
    let s = must(createBlackjack(H2, 1), { type: 'DEAL' });
    s.players[1].hand = [card('10'), card('10')];
    s.players[1].upgrades = ['emergency_brake'];
    s.deck = [];
    pushTop(s, card('10'));
    s = must(s, { type: 'HIT' });
    expect(s.players[1].status).toBe('stand');
    expect(s.players[1].brakeTotal).toBe(15);
    s = standAll(s);
    expect(s.players[1].roundPoints).toBe(15);
  });

  it('桃园结义：要牌后本轮所有人上限 +2，轮末重置', () => {
    let s = must(createBlackjack(H2, 1), { type: 'DEAL' });
    s.players[1].upgrades = ['peach_oath'];
    s.deck = [];
    pushTop(s, card('2'));
    s = must(s, { type: 'HIT' });
    expect(s.limitBuff).toBe(2);
    expect(bjPlayerLimit(s, s.players[0])).toBe(23);
    expect(bjPlayerLimit(s, s.players[1])).toBe(23);
    s = must(s, { type: 'STAND' });
    // 进入下一轮，临时上限重置
    expect(s.decisionRound).toBe(2);
    expect(s.limitBuff).toBe(0);
    expect(bjPlayerLimit(s, s.players[0])).toBe(21);
  });

  it('保险丝：每局首次爆牌改为按上限 -5 停牌结算', () => {
    let s = must(createBlackjack(H2, 1), { type: 'DEAL' });
    s.players[1].hand = [card('10'), card('10')];
    s.players[1].upgrades = ['fuse', 'perfectionist'];
    s.deck = [];
    pushTop(s, card('10'));
    s = must(s, { type: 'HIT' });
    expect(s.players[1].status).toBe('stand');
    expect(bjPlayerTotal(s.players[1])).toBe(16);
    expect(s.players[1].usedFuse).toBe(true);
    s = standAll(s);
    expect(s.players[1].roundPoints).toBe(16);
  });

  it('见好就收：本局未抽牌且未爆，结算额外 +5', () => {
    let s = must(createBlackjack(H2, 1), { type: 'DEAL' });
    s.players[0].hand = [card('9')];
    s.players[1].hand = [card('10')];
    s.players[1].upgrades = ['stand_pat'];
    s.phase = 'playing';
    s.activeSeat = 1;
    s.players[1].status = 'playing';
    s.players[0].status = 'playing';
    s = standAll(s);
    expect(s.players[1].roundPoints).toBe(15);
  });

  it('完美主义：结算点数恰好等于上限，额外 +8', () => {
    let s = must(createBlackjack(H2, 1), { type: 'DEAL' });
    s.players[0].hand = [card('9')];
    s.players[1].hand = [card('10'), card('10'), card('A')];
    s.players[1].upgrades = ['perfectionist'];
    s.phase = 'playing';
    s.activeSeat = 1;
    s.players[1].status = 'playing';
    s.players[0].status = 'playing';
    s = standAll(s);
    expect(s.players[1].roundPoints).toBe(29);
  });

  it('越战越勇：每抽过 1 张牌结算额外 +1，最多 +5', () => {
    let s = must(createBlackjack(H2, 1), { type: 'DEAL' });
    s.players[0].hand = [card('9')];
    s.players[1].hand = [card('2'), card('3'), card('4')];
    s.players[1].upgrades = ['hot_streak'];
    s.phase = 'playing';
    s.activeSeat = 1;
    s.players[1].status = 'playing';
    s.players[0].status = 'playing';
    s = standAll(s);
    expect(s.players[1].roundPoints).toBe(11);
  });
});

describe('21 点 · 超时与联机裁剪', () => {
  it('行动超时自动停牌', () => {
    let s = must(createBlackjack(H2, 1, { thinkSeconds: 15 }), { type: 'DEAL' });
    s = must(s, { type: 'TIMEOUT' });
    expect(s.players[1].status).toBe('stand');
    expect(s.activeSeat).toBe(0);
  });

  it('魔术手超时自动保留', () => {
    let s = must(createBlackjack(H2, 1, { thinkSeconds: 15 }), { type: 'DEAL' });
    s.players[1].hand = [card('10')];
    s.players[1].upgrades = ['magic_hand'];
    s.deck = [];
    pushTop(s, card('5'));
    s = must(s, { type: 'HIT' });
    expect(s.phase).toBe('magic');
    s = must(s, { type: 'TIMEOUT' });
    expect(s.pendingMagic).toBeNull();
    expect(s.players[1].hand.at(-1)?.rank).toBe('5');
  });
});

// ───────────────────────── 偶像初始特长（两版通用 10 位全测） ─────────────────────────

/** 开启特长的干净发牌状态，并把行动权交给 targetSeat（途中其他座位仅执行 STAND，不触发被动抽牌） */
function dealTo(heroIds: string[], targetSeat: number, seed = 1, opts: BjOptions = {}): BjState {
  let s = must(createBlackjackRaw(heroIds, seed, { ...opts, perks: true }), { type: 'DEAL' });
  s.holeRevealed = true;
  let guard = 0;
  while (s.phase === 'playing' && s.activeSeat !== targetSeat && guard < 12) {
    s = must(s, { type: 'STAND' });
    guard += 1;
  }
  expect(s.phase).toBe('playing');
  expect(s.activeSeat).toBe(targetSeat);
  return s;
}

/** 直接把 p0 摆成未停牌、对手摆成已停牌并结算本局，测结算类特长 */
function settleWithHand(heroId: string, ranks: BjRank[], tweak?: (s: BjState) => void): BjState {
  const s = createBlackjackRaw([heroId, 'hero_rinne'], 7, { perks: true });
  s.phase = 'playing';
  s.holeRevealed = true;
  s.players[0].hand = ranks.map((r) => card(r));
  s.players[0].status = 'playing';
  s.players[1].hand = [card('4')];
  s.players[1].status = 'stand';
  s.acted = [false, true];
  s.activeSeat = 0;
  tweak?.(s);
  return must(s, { type: 'STAND' });
}

describe('21 点 · 偶像初始特长（本版 5 位原创偶像）', () => {
  it('本版每位英雄都有唯一初始特长；规则一览只列本版偶像；perks 开关默认开启', () => {
    expect(BJ_PERKS).toHaveLength(5);
    expect(Object.keys(BJ_PERK_MAP)).toHaveLength(5);
    expect(new Set(BJ_PERKS.map((p) => p.heroId)).size).toBe(5);
    expect(BJ_PERK_RULES).toHaveLength(HEROES.length);
    for (const h of HEROES) {
      const perk = BJ_PERK_MAP[h.id];
      expect(perk, `${h.id} 应有初始特长`).toBeTruthy();
      expect(BJ_PERK_RULES.some((r) => r.title.includes(perk.name))).toBe(true);
    }
    expect(BJ_PERK_RULES.every((r) => HEROES.some((h) => r.title.includes(h.name)))).toBe(true);
    // 不传 perks 选项时默认启用特长
    expect(createBlackjackRaw(H2, 1).perksEnabled).toBe(true);
    expect(createBlackjack(H2, 1).perksEnabled).toBe(false);
  });

  it('和泉渚「暖心加餐」：要牌后点数 <15 额外再抽 1 张；≥15 不触发；加餐抽牌爆牌正常结算', () => {
    // 4 + 3 = 7 < 15 → 加餐再抽 5 → 12 点、3 张手牌、本局标记已用
    let s = dealTo(['hero_nagisa', 'hero_akane'], 0, 1);
    s.players[0].hand = [card('4')];
    pushTop(s, card('3'), card('5'));
    s = must(s, { type: 'HIT' });
    expect(s.players[0].hand).toHaveLength(3);
    expect(bjPlayerTotal(s.players[0])).toBe(12);
    expect(s.players[0].usedPerk).toBe(true);

    // 10 + 5 = 15（达到 15）→ 不触发加餐
    let s2 = dealTo(['hero_nagisa', 'hero_akane'], 0, 2);
    s2.players[0].hand = [card('10')];
    pushTop(s2, card('5'));
    s2 = must(s2, { type: 'HIT' });
    expect(s2.players[0].hand).toHaveLength(2);
    expect(bjPlayerTotal(s2.players[0])).toBe(15);
    expect(s2.players[0].usedPerk).toBeFalsy();

    // 12 + 2 = 14 < 15 触发加餐 → 加餐抽 10 变 24 爆牌，正常记爆牌
    let s3 = dealTo(['hero_nagisa', 'hero_akane'], 0, 3);
    s3.players[0].hand = [card('10'), card('2')];
    pushTop(s3, card('2'), card('10'));
    s3 = must(s3, { type: 'HIT' });
    expect(s3.players[0].status).toBe('bust');
    expect(s3.players[0].usedPerk).toBe(true);
  });

  it('天隙凛音「雷鸣释放」：主动将最小 2～9 数字牌升为 10 且可继续行动；每局 1 次与无数字牌限制', () => {
    let s = dealTo(['hero_rinne', 'hero_akane'], 0, 4);
    s.players[0].hand = [card('8'), card('3')];
    expect(bjActivePerkError(s, 0)).toBeNull();
    s = must(s, { type: 'USE_PERK' });
    expect(s.players[0].hand.map((c) => c.rank)).toEqual(['8', '10']);
    expect(bjPlayerTotal(s.players[0])).toBe(18);
    expect(s.phase).toBe('playing');
    expect(s.activeSeat).toBe(0);
    expect(s.players[0].usedPerk).toBe(true);
    expect(bjActivePerkError(s, 0)).toContain('已经使用过');
    expect(applyBjAction(s, { type: 'USE_PERK' }).ok).toBe(false);

    let none = dealTo(['hero_rinne', 'hero_akane'], 0, 5);
    none.players[0].hand = [card('A'), card('K')];
    expect(bjActivePerkError(none, 0)).toContain('2～9');
    expect(applyBjAction(none, { type: 'USE_PERK' }).ok).toBe(false);
  });

  it('月城澪「月下低语」：抽 1 后选 1 张手牌放牌堆底；满上限自动停牌不弹窗；超时自动选第一项', () => {
    let s = dealTo(['hero_mio', 'hero_akane'], 0, 6, { thinkSeconds: 15 });
    s.players[0].hand = [card('5')];
    pushTop(s, card('7'));
    s = must(s, { type: 'USE_PERK' });
    expect(s.phase).toBe('perk');
    expect(s.pendingPerk?.kind).toBe('mio_discard');
    expect(s.pendingPerk?.options).toEqual(['0', '1']);
    // 手动选 '1'（把刚抽的 7 放回牌堆底）
    s = must(s, { type: 'PERK_CHOICE', choice: '1' });
    expect(s.pendingPerk).toBeNull();
    expect(s.phase).toBe('playing');
    expect(s.players[0].hand.map((c) => c.rank)).toEqual(['5']);
    expect(s.deck[0].rank).toBe('7');

    // 超时自动选第一项 '0'（把原手牌 5 放回牌堆底）
    let t = dealTo(['hero_mio', 'hero_akane'], 0, 7, { thinkSeconds: 15 });
    t.players[0].hand = [card('5')];
    pushTop(t, card('7'));
    t = must(t, { type: 'USE_PERK' });
    t = must(t, { type: 'TIMEOUT' });
    expect(t.pendingPerk).toBeNull();
    expect(t.players[0].hand.map((c) => c.rank)).toEqual(['7']);
    expect(t.deck[0].rank).toBe('5');

    // 抽牌后恰好达到上限 21 → 自动停牌，不进入 perk 弹窗
    let full = dealTo(['hero_mio', 'hero_akane'], 0, 8);
    full.players[0].hand = [card('K')];
    pushTop(full, card('A'));
    full = must(full, { type: 'USE_PERK' });
    expect(full.pendingPerk).toBeNull();
    expect(full.phase).not.toBe('perk');
    expect(['stand', 'banker']).toContain(full.players[0].status);
    expect(full.players[0].roundPoints).toBe(21);
  });

  it('神宫寺其方「雾气弥漫」：对手抽牌跨轮叠雾、结算每层 -1；其方自己不受雾；扣分最低到 0', () => {
    let s = must(createBlackjackRaw(['hero_kihou', 'hero_akane'], 9, { perks: true }), { type: 'DEAL' });
    // seat1 是桐生茜先行动
    expect(s.activeSeat).toBe(1);
    s.players[1].hand = [card('10')];
    pushTop(s, card('2'));
    s = must(s, { type: 'HIT' }); // 桐生茜抽 2 → 12 点，沾 1 雾
    expect(s.players[1].mist).toBe(1);

    // 轮到 seat0 其方：自己抽牌不沾雾
    s.players[0].hand = [card('9')];
    pushTop(s, card('5'));
    s = must(s, { type: 'HIT' }); // 其方抽 5 → 14 点
    expect(s.players[0].mist ?? 0).toBe(0);
    expect(bjPlayerTotal(s.players[0])).toBe(14);

    // 进入第 2 次共同选择轮，桐生茜再抽 1 张（2+3? 按牌堆顶抽）后再叠 1 层雾
    expect(s.decisionRound).toBe(2);
    expect(s.activeSeat).toBe(1); // 对手座位在庄家下家先行动
    pushTop(s, card('3'));
    s = must(s, { type: 'HIT' }); // 桐生茜 12+3 = 15 点，雾 = 2 层
    expect(s.players[1].mist).toBe(2);
    expect(bjPlayerTotal(s.players[1])).toBe(15);
    // 双方停牌结算
    s = must(s, { type: 'STAND' }); // 轮到其方 STAND → 结算
    if (s.phase !== 'settled') s = must(s, { type: 'STAND' });
    expect(s.phase).toBe('settled');
    expect(s.players[1].roundPoints).toBe(15 - 2); // 15 点被雾扣 2 分
    expect(s.players[0].roundPoints).toBe(14); // 其方无雾不受扣

    // 扣到 0 为止，不倒扣总分
    const low = settleWithHand('hero_akane', ['10'], (st) => {
      st.players[1].heroId = 'hero_kihou'; // 场上有其方光环
      st.players[0].mist = 20;
    });
    expect(low.players[0].roundPoints).toBe(0);
    expect(low.players[0].score).toBe(0);
  });

  it('桐生茜「掐点打卡」：19～21 区间（上限-2～上限）额外 +3，18 点不触发且随高上限变化', () => {
    expect(settleWithHand('hero_akane', ['10', '9']).players[0].roundPoints).toBe(22); // 19 + 3
    expect(settleWithHand('hero_akane', ['10', '10', 'A']).players[0].roundPoints).toBe(24); // 21 + 3（A 作 1）
    expect(settleWithHand('hero_akane', ['10', '8']).players[0].roundPoints).toBe(18); // 18 不加
    expect(
      settleWithHand('hero_akane', ['10', '10', '5'], (st) => {
        st.players[0].upgrades = ['high_limit']; // 上限 26，区间 24～26；手牌 25 点 → 25 + 3 = 28
      }).players[0].roundPoints,
    ).toBe(28);
  });

  it('AI 人机练习兼容全部初始特长：主动发动 + 特长弹窗抉择整桌 2 轮局不卡死、分数非负', () => {
    const lineups = [
      ['hero_rinne', 'hero_mio', 'hero_nagisa', 'hero_kihou'], // 主动释放 / 低语 + 加餐 + 雾气光环
      ['hero_nagisa', 'hero_akane', 'hero_rinne', 'hero_kihou'], // 加餐 + 掐点打卡 + 雷鸣释放 + 雾气
    ];
    for (const lineup of lineups) {
      let s = createBlackjackRaw(lineup, 2027, { totalRounds: lineup.length * 2, perks: true });
      const aiSeats = [0, 1, 2, 3];
      let guard = 0;
      while (!(s.phase === 'settled' && s.round >= s.totalRounds) && guard < 5000) {
        guard += 1;
        if (s.phase === 'ready') {
          s = must(s, { type: 'DEAL' });
        } else if (s.phase === 'settled') {
          s = must(s, { type: 'NEXT_ROUND' });
        } else if (isBjAiTurn(s, aiSeats)) {
          const action = chooseBjAiAction(s, s.activeSeat!);
          expect(action, 'AI 在可行动阶段必须给出非空动作').toBeTruthy();
          s = must(s, action!);
        } else {
          throw new Error(`AI 卡死：phase=${s.phase}, activeSeat=${s.activeSeat}`);
        }
      }
      expect(guard, '牌局在步数上限内自然打完').toBeLessThan(5000);
      expect(s.phase).toBe('settled');
      expect(s.round).toBe(s.totalRounds);
      expect(s.players.every((p) => Number.isFinite(p.score) && p.score >= 0)).toBe(true);
    }
  });
});
