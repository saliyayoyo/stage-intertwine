/**
 * 休息室 · 21 点（共同选择轮 + 强化 · 积分制 · 小偶像轮流坐庄）纯规则引擎
 *
 * 规则：
 * - 2–4 位偶像同桌；没有筹码、下注或赔率。每位偶像按座位轮流坐庄；每轮每位偶像各坐庄 1 局。
 * - 每人初始只发 1 张（庄家暗置，轮到庄家时翻开）；没有起手 Blackjack。
 * - **共同选择轮**：一局内所有仍在场的偶像各选择一次「要牌 / 停牌」；未停牌且未爆牌的人进入下一轮
 *   再次共同选择，直到所有人都停牌或爆牌。庄家排在每轮最后行动。
 * - 计分：未爆牌者按手牌点数计入总分，爆牌该局 0 分；全部局数后按总分排名。
 * - **强化**：每完成一整轮（所有人都坐过一次庄）后、且还有下一轮时，所有玩家依次从 3 个随机强化中
 *   选 1 个（已选过的不再出现）。1 轮局无强化，2 轮局 1 次，3 轮局 2 次。
 * - 行动思考时间可选；超时自动停牌（强化阶段自动选第一个，魔术手阶段自动保留）。
 * - **偶像初始特长**：每位偶像自带 1 个专属特长（开局即生效，不占强化位）；主动特长在轮到本人行动时发动，
 *   需要抉择的特长进入 `perk` 待选阶段（超时自动选第一个选项）。可通过 options.perks=false 关闭（供纯基础规则测试使用）。
 *
 * applyBjAction 是唯一写入口（先深拷贝，校验失败不改原状态）。
 */

export type BjSuit = 'spades' | 'hearts' | 'clubs' | 'diamonds';
export type BjRank = 'A' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '10' | 'J' | 'Q' | 'K';

export interface BjCard {
  /** 唯一 ID：`${suit}-${rank}` */
  id: string;
  suit: BjSuit;
  rank: BjRank;
  /** 小藏不算藏：该牌不计入点数，结算时额外加分 */
  hidden?: boolean;
}

export type BjPhase = 'ready' | 'playing' | 'magic' | 'upgrade' | 'perk' | 'settled';
export type BjPlayerStatus = 'idle' | 'playing' | 'stand' | 'bust' | 'blackjack' | 'banker';

export interface BjPerkDef {
  heroId: string;
  id: string;
  name: string;
  /** passive = 纯被动自动；reactive = 满足条件被动触发；active = 本人回合主动发动 */
  mode: 'passive' | 'reactive' | 'active';
  /** 频率标签（如「每局 1 次」「被动光环」） */
  limitLabel: string;
  text: string;
}

/**
 * 偶像初始特长总表（按 heroId 索引；每位玩家入座自带对应特长，不属于局内强化池）。
 * 原创版与同版各自只会在本版 HEROES 中出现对应偶像，UI 一览按本版 HEROES 顺序渲染。
 */
export const BJ_PERKS: BjPerkDef[] = [
  {
    heroId: 'hero_nagisa',
    id: 'nagisa_snack',
    name: '暖心加餐',
    mode: 'passive',
    limitLabel: '每局 1 次 · 被动',
    text: '你要牌结算后若未爆牌且当前点数低于 15，自动额外再抽 1 张牌（加餐抽牌若爆牌同样按规则结算）。',
  },
  {
    heroId: 'hero_rinne',
    id: 'rinne_thunder',
    name: '雷鸣释放',
    mode: 'active',
    limitLabel: '每局 1 次 · 主动',
    text: '轮到你行动时主动发动：将你手牌中点数最小的一张 2～9 数字牌（不含小藏牌）雷暴强化为 10，立即重算点数与上限。',
  },
  {
    heroId: 'hero_mio',
    id: 'mio_whisper',
    name: '月下低语',
    mode: 'active',
    limitLabel: '每局 1 次 · 主动',
    text: '轮到你行动时主动发动：先抽 1 张牌（正常结算点数与上限）；若未爆牌且未达上限自动停牌，再从手牌选 1 张放到牌堆底。',
  },
  {
    heroId: 'hero_kihou',
    id: 'kihou_mist',
    name: '雾气弥漫',
    mode: 'passive',
    limitLabel: '全场光环 · 被动',
    text: '其他偶像每次抽牌（含额外抽牌）时沾上 1 层雾气；本局结算时未爆牌者每有 1 层雾气少计 1 分（最低扣至 0 分；雾气不改变牌面点数与爆牌判定，自己不受雾气影响）。',
  },
  {
    heroId: 'hero_akane',
    id: 'akane_punch',
    name: '掐点打卡',
    mode: 'passive',
    limitLabel: '每局结算 · 被动',
    text: '每局结算未爆牌时，若点数落在「当前上限 -2 ～ 当前上限」区间内（默认 19～21 点），额外获得 3 分「全勤奖」。',
  },
];

export const BJ_PERK_MAP: Record<string, BjPerkDef> = Object.fromEntries(
  BJ_PERKS.map((perk) => [perk.heroId, perk]),
);

export function bjHeroPerk(heroId: string): BjPerkDef | undefined {
  return BJ_PERK_MAP[heroId];
}

export type BjUpgradeId =
  | 'high_limit'
  | 'resultism'
  | 'small_hide'
  | 'magic_hand'
  | 'emergency_brake'
  | 'peach_oath'
  | 'fuse'
  | 'stand_pat'
  | 'perfectionist'
  | 'hot_streak';

export interface BjUpgradeDef {
  id: BjUpgradeId;
  name: string;
  text: string;
}

export const BJ_UPGRADES: BjUpgradeDef[] = [
  { id: 'high_limit', name: '高上限', text: '你的点数上限 +5。' },
  { id: 'resultism', name: '结果论', text: '每次结算时若未爆牌，额外获得 4 分。' },
  {
    id: 'small_hide',
    name: '小藏不算藏',
    text: '每次共同选择轮首次抽到 2 或 3 时不计入点数，结算时把它的数字额外加到分数上。',
  },
  {
    id: 'magic_hand',
    name: '魔术手',
    text: '每轮 1 次：抽牌未爆时，可将抽到的牌换成 1 张 7；若换后超上限仍会爆牌。',
  },
  {
    id: 'emergency_brake',
    name: '紧急制动',
    text: '每轮第 1 次爆牌时，立刻将点数减半并停牌。',
  },
  {
    id: 'peach_oath',
    name: '桃园结义',
    text: '每当你选择抽牌，本轮所有人的点数上限 +2（可叠加，轮末重置）。',
  },
  {
    id: 'fuse',
    name: '保险丝',
    text: '每局 1 次：当你爆牌时，立刻改为按当前上限 -5 停牌并结算。',
  },
  {
    id: 'stand_pat',
    name: '见好就收',
    text: '本局没有抽过牌且未爆牌时，结算额外 +5 分。',
  },
  {
    id: 'perfectionist',
    name: '完美主义',
    text: '结算时点数恰好等于当前上限且未爆牌，额外 +8 分。',
  },
  {
    id: 'hot_streak',
    name: '越战越勇',
    text: '结算时本局每抽过 1 张牌额外 +1 分（最多 +5 分）。',
  },
];

export const BJ_UPGRADE_MAP: Record<BjUpgradeId, BjUpgradeDef> = Object.fromEntries(
  BJ_UPGRADES.map((u) => [u.id, u]),
) as Record<BjUpgradeId, BjUpgradeDef>;

export interface BjPlayer {
  seat: number;
  heroId: string;
  /** 累计总点数 */
  score: number;
  hand: BjCard[];
  status: BjPlayerStatus;
  /** 本局最终计入的点数 */
  roundPoints: number;
  /** 已获得的强化（不重复） */
  upgrades: BjUpgradeId[];
  /** 紧急制动后的替代点数（本局有效） */
  brakeTotal?: number | null;
  /** 本轮已使用魔术手 / 紧急制动 / 小藏 */
  usedMagic?: boolean;
  usedBrake?: boolean;
  hiddenThisRound?: boolean;
  /** 保险丝：每局 1 次 */
  usedFuse?: boolean;
  /** 本局一次性初始特长是否已触发 / 发动 */
  usedPerk?: boolean;
  /** 本局主动选择「要牌」（HIT）的次数（供兼职津贴统计，不含特长额外抽牌） */
  hitCount?: number;
  /** 本局沾上的雾气层数（其方「雾气弥漫」光环，结算每层 -1 分） */
  mist?: number;
}

export interface BjPendingPerk {
  kind: 'haruka_pick' | 'mio_discard';
  seat: number;
  /** 单调递增序号：联机倒计时用它区分连续的同类型特长弹窗 */
  serial: number;
  sourceName: string;
  /** 供 PERK_CHOICE 提交的合法 choice 值（候选/手牌索引字符串） */
  options: string[];
  cards?: BjCard[];
}

export interface BjState {
  seed: number;
  rngState: number;
  totalRounds: number;
  /** 每位偶像坐庄几轮（totalRounds / 人数，至少 1） */
  laps: number;
  thinkSeconds: number;
  round: number;
  phase: BjPhase;
  players: BjPlayer[];
  bankerSeat: number;
  deck: BjCard[];
  activeSeat: number | null;
  holeRevealed: boolean;
  hiddenHole?: boolean;
  /** 本局内的共同选择轮次（从 1 开始） */
  decisionRound: number;
  /** 本轮是否已行动 */
  acted: boolean[];
  /** 桃园结义带来的临时上限（轮末重置） */
  limitBuff: number;
  /** 强化阶段：各座位可选强化（仅本人可见） */
  upgradeOffers: Record<number, BjUpgradeId[]>;
  /** 魔术手待选择 */
  pendingMagic: { seat: number; cardId: string } | null;
  /** 是否启用偶像初始特长（默认 true；false 仅用于基础规则回归测试） */
  perksEnabled: boolean;
  /** 特长待选序号发生器 */
  perkSerial: number;
  /** 偶像初始特长待选择（月城澪「月下低语」发动后进入 phase='perk'） */
  pendingPerk: BjPendingPerk | null;
  log: string[];
}

export type BjAction =
  | { type: 'DEAL' }
  | { type: 'HIT' }
  | { type: 'STAND' }
  | { type: 'TIMEOUT' }
  | { type: 'NEXT_ROUND' }
  | { type: 'PICK_UPGRADE'; id: BjUpgradeId }
  | { type: 'MAGIC_REPLACE' }
  | { type: 'MAGIC_KEEP' }
  | { type: 'USE_PERK' }
  | { type: 'PERK_CHOICE'; choice: string };

export type BjResult = { ok: true; state: BjState } | { ok: false; error: string };

export interface BjOptions {
  totalRounds?: number;
  thinkSeconds?: number;
  /** 是否启用偶像初始特长，默认 true */
  perks?: boolean;
}

export const BJ_THINK_OPTIONS: number[] = [0, 15, 30, 60];

export const BJ_SUITS: BjSuit[] = ['spades', 'hearts', 'clubs', 'diamonds'];
export const BJ_RANKS: BjRank[] = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];

export const BJ_SUIT_SYMBOL: Record<BjSuit, string> = {
  spades: '♠',
  hearts: '♥',
  clubs: '♣',
  diamonds: '♦',
};

export const BJ_SUIT_LABEL: Record<BjSuit, string> = {
  spades: '黑桃',
  hearts: '红桃',
  clubs: '梅花',
  diamonds: '方块',
};

const RANK_ORDER = new Set<string>(BJ_RANKS);

export function bjCardLabel(card: BjCard): string {
  return `${BJ_SUIT_SYMBOL[card.suit]}${card.rank}`;
}

export function bjCardValue(rank: BjRank): number {
  if (rank === 'A') return 11;
  if (rank === 'J' || rank === 'Q' || rank === 'K') return 10;
  return Number(rank);
}

export function bjHandValue(cards: BjCard[]): { total: number; soft: boolean; bust: boolean } {
  let total = 0;
  let aces = 0;
  for (const c of cards) {
    total += bjCardValue(c.rank);
    if (c.rank === 'A') aces += 1;
  }
  while (total > 21 && aces > 0) {
    total -= 10;
    aces -= 1;
  }
  return { total, soft: aces > 0 && total <= 21, bust: total > 21 };
}

export function bjIsBlackjack(cards: BjCard[]): boolean {
  return cards.length === 2 && bjHandValue(cards).total === 21;
}

export function bjBankerSeatForRound(round: number, playerCount: number): number {
  return (Math.max(1, round) - 1) % playerCount;
}

export function bjBanker(state: BjState): BjPlayer {
  return state.players[state.bankerSeat];
}

export function bjMakeDeck(): BjCard[] {
  const deck: BjCard[] = [];
  for (const suit of BJ_SUITS) {
    for (const rank of BJ_RANKS) {
      deck.push({ id: `${suit}-${rank}`, suit, rank });
    }
  }
  return deck;
}

function rand(s: BjState): number {
  let t = (s.rngState = (s.rngState + 0x6d2b79f5) >>> 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

function shuffledDeck(s: BjState): BjCard[] {
  const deck = bjMakeDeck();
  for (let i = deck.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rand(s) * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

function drawCard(s: BjState): BjCard {
  if (s.deck.length === 0) s.deck = shuffledDeck(s);
  return s.deck.pop() as BjCard;
}

function pushLog(s: BjState, text: string): void {
  s.log.push(text);
  if (s.log.length > 120) s.log.splice(0, s.log.length - 120);
}

function seatLabel(s: BjState, seat: number): string {
  return seat === s.bankerSeat ? `庄家 玩家 ${seat + 1}` : `玩家 ${seat + 1}`;
}

export function bjActivePlayer(state: BjState): BjPlayer | null {
  return state.activeSeat !== null ? state.players[state.activeSeat] ?? null : null;
}

export function bjIsBankerTurn(state: BjState): boolean {
  return (
    (state.phase === 'playing' || state.phase === 'magic') &&
    state.activeSeat === state.bankerSeat
  );
}

export function bjRanking(state: BjState): { seat: number; heroId: string; score: number; rank: number }[] {
  const sorted = [...state.players].sort((a, b) => b.score - a.score || a.seat - b.seat);
  let rank = 1;
  return sorted.map((p, i) => {
    if (i > 0 && sorted[i].score < sorted[i - 1].score) rank = i + 1;
    return { seat: p.seat, heroId: p.heroId, score: p.score, rank };
  });
}

/** 行动顺序：庄家下家起按座位顺序，庄家每轮最后行动 */
export function bjTurnOrder(state: BjState): number[] {
  const n = state.players.length;
  return Array.from({ length: n }, (_, i) => (state.bankerSeat + 1 + i) % n);
}

export function bjPlayerLimit(state: BjState, player: BjPlayer): number {
  const high = player.upgrades.filter((u) => u === 'high_limit').length;
  return 21 + high * 5 + state.limitBuff;
}

export function bjVisibleHand(player: BjPlayer): BjCard[] {
  return player.hand.filter((c) => !c.hidden);
}

export function bjPlayerTotal(player: BjPlayer): number {
  if (typeof player.brakeTotal === 'number') return player.brakeTotal;
  return bjHandValue(bjVisibleHand(player)).total;
}

export function bjHiddenScore(player: BjPlayer): number {
  return player.hand
    .filter((c) => c.hidden)
    .reduce((sum, c) => sum + bjCardValue(c.rank), 0);
}

export function bjIsBust(state: BjState, player: BjPlayer): boolean {
  if (player.status === 'bust') return true;
  return bjPlayerTotal(player) > bjPlayerLimit(state, player);
}

export function createBlackjack(heroIds: string[], seed = 1, options: BjOptions = {}): BjState {
  if (heroIds.length < 2 || heroIds.length > 4) {
    throw new Error('21 点支持 2–4 位玩家');
  }
  const totalRounds = options.totalRounds ?? heroIds.length;
  if (!Number.isInteger(totalRounds) || totalRounds < 1) {
    throw new Error('局数必须为正整数');
  }
  const thinkSeconds = options.thinkSeconds ?? 0;
  if (!Number.isInteger(thinkSeconds) || thinkSeconds < 0) {
    throw new Error('思考时间必须为非负整数秒（0 表示不限时）');
  }
  const normalizedSeed = (seed >>> 0) || 1;
  const n = heroIds.length;
  return {
    seed: normalizedSeed,
    rngState: normalizedSeed,
    totalRounds,
    laps: Math.max(1, Math.round(totalRounds / n)),
    thinkSeconds,
    round: 1,
    phase: 'ready',
    players: heroIds.map((heroId, seat) => ({
      seat,
      heroId,
      score: 0,
      hand: [],
      status: 'idle',
      roundPoints: 0,
      upgrades: [],
      brakeTotal: null,
      usedMagic: false,
      usedBrake: false,
      usedFuse: false,
      hiddenThisRound: false,
      usedPerk: false,
      hitCount: 0,
      mist: 0,
    })),
    bankerSeat: bjBankerSeatForRound(1, n),
    deck: [],
    activeSeat: null,
    holeRevealed: false,
    decisionRound: 1,
    acted: Array.from({ length: n }, () => false),
    limitBuff: 0,
    upgradeOffers: {},
    pendingMagic: null,
    perksEnabled: options.perks !== false,
    perkSerial: 0,
    pendingPerk: null,
    log: [`第 1 局 · 玩家 1 坐庄；点击发牌开始`],
  };
}

function resetRoundFlags(s: BjState): void {
  s.limitBuff = 0;
  s.acted = s.players.map(() => false);
  for (const p of s.players) {
    p.usedMagic = false;
    p.usedBrake = false;
    p.hiddenThisRound = false;
  }
}

function revealBankerIfNeeded(s: BjState, seat: number): void {
  if (seat === s.bankerSeat && !s.holeRevealed) {
    s.holeRevealed = true;
    const banker = s.players[seat];
    const shown = banker.hand.map(bjCardLabel).join(' ');
    pushLog(
      s,
      `庄家 玩家 ${banker.seat + 1} 亮牌：${shown}（${bjPlayerTotal(banker)} 点 / 上限 ${bjPlayerLimit(
        s,
        banker,
      )}）`,
    );
  }
}

function setActive(s: BjState, seat: number): void {
  s.activeSeat = seat;
  s.phase = 'playing';
  s.pendingMagic = null;
  revealBankerIfNeeded(s, seat);
}

function startDecisionRound(s: BjState): void {
  s.decisionRound += 1;
  resetRoundFlags(s);
  for (const seat of bjTurnOrder(s)) {
    if (s.players[seat].status === 'playing') {
      setActive(s, seat);
      pushLog(s, `第 ${s.decisionRound} 次共同选择 · 从${seatLabel(s, seat)}开始`);
      return;
    }
  }
  settleRound(s);
}

function offerUpgrades(s: BjState, player: BjPlayer): BjUpgradeId[] {
  const pool = BJ_UPGRADES.map((u) => u.id).filter((id) => !player.upgrades.includes(id));
  const shuffled = [...pool];
  for (let i = shuffled.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rand(s) * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled.slice(0, 3);
}

function enterUpgradePhase(s: BjState): void {
  s.phase = 'upgrade';
  s.activeSeat = null;
  s.pendingMagic = null;
  s.upgradeOffers = {};
  for (const p of s.players) {
    s.upgradeOffers[p.seat] = offerUpgrades(s, p);
  }
  const first = s.players.find((p) => (s.upgradeOffers[p.seat] || []).length > 0);
  if (!first) {
    beginNextRound(s);
    return;
  }
  s.activeSeat = first.seat;
  pushLog(s, `第 ${s.round} 局结束 · 进入强化选择（${seatLabel(s, first.seat)}先选）`);
}

function beginNextRound(s: BjState): void {
  s.round += 1;
  s.bankerSeat = bjBankerSeatForRound(s.round, s.players.length);
  s.phase = 'ready';
  s.activeSeat = null;
  s.holeRevealed = false;
  s.deck = [];
  s.decisionRound = 1;
  s.limitBuff = 0;
  s.acted = s.players.map(() => false);
  s.upgradeOffers = {};
  s.pendingMagic = null;
  for (const p of s.players) {
    p.hand = [];
    p.status = 'idle';
    p.roundPoints = 0;
    p.brakeTotal = null;
    p.usedMagic = false;
    p.usedBrake = false;
    p.hiddenThisRound = false;
    p.usedFuse = false;
    p.usedPerk = false;
    p.hitCount = 0;
    p.mist = 0;
  }
  pushLog(s, `第 ${s.round} 局 · 玩家 ${s.bankerSeat + 1} 坐庄；点击发牌开始`);
}

function settleRound(s: BjState): void {
  s.holeRevealed = true;
  s.activeSeat = null;
  s.phase = 'settled';
  s.pendingMagic = null;
  const parts: string[] = [];
  for (const p of s.players) {
    if (p.status === 'playing') p.status = 'stand';
    const limit = bjPlayerLimit(s, p);
    const total = bjPlayerTotal(p);
    const bust = p.status === 'bust' || total > limit;
    const hidden = bjHiddenScore(p);
    const bonusParts: Array<{ label: string; value: number }> = [];
    const penaltyParts: Array<{ label: string; value: number }> = [];
    if (!bust) {
      if (p.upgrades.includes('resultism')) bonusParts.push({ label: '结果论 4', value: 4 });
      if (p.upgrades.includes('stand_pat') && p.hand.length === 1) {
        bonusParts.push({ label: '见好就收 5', value: 5 });
      }
      if (p.upgrades.includes('perfectionist') && total === limit) {
        bonusParts.push({ label: '完美主义 8', value: 8 });
      }
      if (p.upgrades.includes('hot_streak')) {
        const hits = Math.min(5, Math.max(0, p.hand.length - 1));
        if (hits > 0) bonusParts.push({ label: `越战越勇 ${hits}`, value: hits });
      }
      if (s.perksEnabled !== false) {
        if (p.heroId === 'hero_akane' && total >= limit - 2 && total <= limit) {
          bonusParts.push({ label: '掐点打卡 3', value: 3 });
        }
        if (
          p.heroId !== 'hero_kihou' &&
          (p.mist ?? 0) > 0 &&
          s.players.some((x) => x.heroId === 'hero_kihou')
        ) {
          penaltyParts.push({ label: '雾气弥漫', value: p.mist ?? 0 });
        }
      }
    }
    const bonus = bonusParts.reduce((sum, part) => sum + part.value, 0);
    const penalty = penaltyParts.reduce((sum, part) => sum + part.value, 0);
    const points = bust ? 0 : Math.max(0, total + hidden + bonus - penalty);
    p.roundPoints = points;
    p.score += points;
    if (p.seat === s.bankerSeat && !bust) p.status = 'banker';
    const detailParts = [`${total} 点`];
    if (hidden > 0) detailParts.push(`小藏 +${hidden}`);
    for (const part of bonusParts) detailParts.push(`${part.label} +${part.value}`);
    for (const part of penaltyParts) detailParts.push(`${part.label} -${part.value}`);
    const detail = bust ? '爆牌 0 分' : `${detailParts.join(' · ')} = +${points} 分`;
    parts.push(`玩家 ${p.seat + 1}${p.seat === s.bankerSeat ? '（庄家）' : ''} ${detail}`);
  }
  pushLog(s, `第 ${s.round} 局结算（总分累计）｜${parts.join(' / ')}`);
}

function advanceTurn(s: BjState): void {
  const from = s.activeSeat ?? s.bankerSeat;
  if (s.activeSeat !== null) s.acted[s.activeSeat] = true;
  const order = bjTurnOrder(s);
  const idx = order.indexOf(from);
  for (let step = 1; step <= order.length; step += 1) {
    const seat = order[(idx + step) % order.length];
    if (!s.acted[seat] && s.players[seat].status === 'playing') {
      setActive(s, seat);
      return;
    }
  }
  if (s.players.every((p) => p.status !== 'playing')) {
    settleRound(s);
    return;
  }
  startDecisionRound(s);
}

function cloneState(s: BjState): BjState {
  return JSON.parse(JSON.stringify(s)) as BjState;
}

const fail = (error: string): BjResult => ({ ok: false, error });
const ok = (state: BjState): BjResult => ({ ok: true, state });

function resolveBust(
  s: BjState,
  p: BjPlayer,
  total: number,
  limit: number,
  fromMagic = false,
): void {
  if (total > limit) {
    if (!fromMagic && p.upgrades.includes('emergency_brake') && !p.usedBrake) {
      const half = Math.floor(total / 2);
      p.usedBrake = true;
      if (half <= limit) {
        p.brakeTotal = half;
        p.status = 'stand';
        pushLog(s, `${seatLabel(s, p.seat)} 紧急制动 · 点数减半为 ${half} → 本轮停牌`);
        return;
      }
      pushLog(s, `${seatLabel(s, p.seat)} 紧急制动失败（${half} 点仍超上限 ${limit}）`);
    }
    if (p.upgrades.includes('fuse') && !p.usedFuse) {
      p.usedFuse = true;
      const rescued = Math.max(0, limit - 5);
      p.brakeTotal = rescued;
      p.status = 'stand';
      pushLog(s, `${seatLabel(s, p.seat)} 保险丝熔断 · 按上限 -5（${rescued} 分）停牌结算`);
      return;
    }
    p.status = 'bust';
    pushLog(s, `${seatLabel(s, p.seat)} 爆牌（${total} 点 / 上限 ${limit}，本局记 0 分）`);
    return;
  }
  if (total === limit) {
    p.status = 'stand';
    pushLog(s, `${seatLabel(s, p.seat)} 达到上限 ${limit} → 自动停牌`);
  }
}

/** 一张抽出的牌进入手牌的通用规则：入牌、桃园结义、小藏标记、其方「雾气弥漫」叠雾 */
function applyDrawnCard(s: BjState, p: BjPlayer, card: BjCard): void {
  p.hand.push(card);
  if (p.upgrades.includes('peach_oath')) {
    s.limitBuff += 2;
    pushLog(s, `桃园结义 · 本轮所有人上限 +2（当前 +${s.limitBuff}）`);
  }
  if (
    p.upgrades.includes('small_hide') &&
    !p.hiddenThisRound &&
    (card.rank === '2' || card.rank === '3')
  ) {
    card.hidden = true;
    p.hiddenThisRound = true;
    pushLog(s, `${seatLabel(s, p.seat)} 小藏不算藏 · ${bjCardLabel(card)} 不计入点数，结算时加分`);
  }
  if (
    s.perksEnabled !== false &&
    p.heroId !== 'hero_kihou' &&
    s.players.some((x) => x.heroId === 'hero_kihou')
  ) {
    p.mist = (p.mist ?? 0) + 1;
    pushLog(
      s,
      `雾气弥漫 · ${seatLabel(s, p.seat)} 沾上 1 层雾气（本局共 ${p.mist} 层，结算每层 -1 分）`,
    );
  }
}

/** 和泉渚初始特长「暖心加餐」：本次 HIT（含魔术手收尾）结束时若点数 <15 且未爆，额外再抽 1 张 */
function tryNagisaSnack(s: BjState, p: BjPlayer): void {
  if (s.perksEnabled === false) return;
  if (p.heroId !== 'hero_nagisa' || p.usedPerk || p.status !== 'playing') return;
  if (bjPlayerTotal(p) >= 15) return;
  p.usedPerk = true;
  const extra = drawCard(s);
  applyDrawnCard(s, p, extra);
  const total = bjPlayerTotal(p);
  const limit = bjPlayerLimit(s, p);
  if (total >= limit) {
    pushLog(s, `${seatLabel(s, p.seat)} 暖心加餐 · 多盛一勺抽到 ${bjCardLabel(extra)}（${total} 点 / 上限 ${limit}）`);
    resolveBust(s, p, total, limit);
    return;
  }
  pushLog(
    s,
    `${seatLabel(s, p.seat)} 暖心加餐 · 和泉渚多盛了一勺：额外抽到 ${bjCardLabel(extra)}（${total} 点 / 上限 ${limit}）`,
  );
}

/** 主动型初始特长的发动校验（null = 可发动；同时供引擎校验与 UI 按钮禁用 / 提示使用） */
export function bjActivePerkError(state: BjState, seat: number): string | null {
  if (state.perksEnabled === false) return '本桌未开启偶像初始特长';
  if (state.phase !== 'playing' || state.activeSeat !== seat || seat < 0 || seat >= state.players.length) {
    return '只有轮到你行动时才能发动主动特长';
  }
  const p = state.players[seat];
  if (!p || p.status !== 'playing') return '当前状态无法发动特长';
  if (p.heroId !== 'hero_rinne' && p.heroId !== 'hero_mio') {
    return '这位偶像的初始特长为被动效果，无需手动发动';
  }
  if (p.usedPerk) return `「${BJ_PERK_MAP[p.heroId]?.name ?? '特长'}」本局已经使用过了`;
  if (p.heroId === 'hero_rinne') {
    const hasDigit = p.hand.some(
      (c) => !c.hidden && ['2', '3', '4', '5', '6', '7', '8', '9'].includes(c.rank),
    );
    if (!hasDigit) return '手牌中没有可强化为 10 的 2～9 数字牌（不含小藏牌）';
  }
  return null;
}

function openPerkPending(
  s: BjState,
  kind: BjPendingPerk['kind'],
  seat: number,
  sourceName: string,
  options: string[],
  cards?: BjCard[],
): void {
  s.perkSerial = (s.perkSerial ?? 0) + 1;
  s.phase = 'perk';
  s.pendingPerk = { kind, seat, serial: s.perkSerial, sourceName, options, cards };
}

export function applyBjAction(prev: BjState, action: BjAction): BjResult {
  const s = cloneState(prev);

  switch (action.type) {
    case 'DEAL': {
      if (s.phase !== 'ready') return fail('现在不能发牌（请先结算本局）');
      for (const p of s.players) {
        p.hand = [];
        p.status = 'playing';
        p.roundPoints = 0;
        p.brakeTotal = null;
        p.usedFuse = false;
        p.usedPerk = false;
        p.hitCount = 0;
        p.mist = 0;
      }
      s.holeRevealed = false;
      s.activeSeat = null;
      s.deck = shuffledDeck(s);
      s.pendingPerk = null;
      s.decisionRound = 1;
      resetRoundFlags(s);

      for (const p of s.players) p.hand.push(drawCard(s));
      s.phase = 'playing';
      pushLog(s, `第 ${s.round} 局发牌 · 每人 1 张 · 玩家 ${s.bankerSeat + 1} 坐庄`);

      for (const seat of bjTurnOrder(s)) {
        if (s.players[seat].status === 'playing') {
          setActive(s, seat);
          break;
        }
      }
      pushLog(s, `第 1 次共同选择 · 所有偶像各选择一次要牌或停牌`);
      return ok(s);
    }

    case 'HIT': {
      if (s.phase !== 'playing' || s.activeSeat === null) return fail('现在不能要牌');
      const p = s.players[s.activeSeat];
      if (p.status !== 'playing') return fail('当前玩家无法行动');
      if (s.perksEnabled !== false) p.hitCount = (p.hitCount ?? 0) + 1;
      const card = drawCard(s);
      applyDrawnCard(s, p, card);

      const total = bjPlayerTotal(p);
      const limit = bjPlayerLimit(s, p);
      if (total > limit) {
        resolveBust(s, p, total, limit);
        advanceTurn(s);
        return ok(s);
      }
      if (total === limit) {
        pushLog(s, `${seatLabel(s, p.seat)} 要牌 · ${bjCardLabel(card)} → 达到上限 ${limit}`);
        resolveBust(s, p, total, limit);
        advanceTurn(s);
        return ok(s);
      }

      pushLog(s, `${seatLabel(s, p.seat)} 要牌 · ${bjCardLabel(card)}（${total} 点 / 上限 ${limit}）`);

      if (p.upgrades.includes('magic_hand') && !p.usedMagic && card.rank !== '7') {
        p.usedMagic = true;
        s.phase = 'magic';
        s.pendingMagic = { seat: p.seat, cardId: card.id };
        pushLog(s, `${seatLabel(s, p.seat)} 魔术手：可将 ${bjCardLabel(card)} 换成 1 张 7`);
        return ok(s);
      }

      // 和泉渚初始特长「暖心加餐」：本次要牌结算后点数 <15 则额外再抽 1 张
      tryNagisaSnack(s, p);
      advanceTurn(s);
      return ok(s);
    }

    case 'MAGIC_REPLACE': {
      if (s.phase !== 'magic' || !s.pendingMagic) return fail('现在没有待处理的魔术手');
      const p = s.players[s.pendingMagic.seat];
      const card = p.hand.find((c) => c.id === s.pendingMagic?.cardId);
      if (!card) return fail('找不到待替换的牌');
      card.rank = '7';
      card.hidden = false;
      const total = bjPlayerTotal(p);
      const limit = bjPlayerLimit(s, p);
      pushLog(s, `${seatLabel(s, p.seat)} 魔术手 · 替换为 ♠7（${total} 点 / 上限 ${limit}）`);
      s.pendingMagic = null;
      s.phase = 'playing';
      if (total > limit) {
        // 魔术手替换后超限：不触发紧急制动；保险丝仍可救一次
        resolveBust(s, p, total, limit, true);
      } else if (total === limit) {
        resolveBust(s, p, total, limit);
      }
      tryNagisaSnack(s, p);
      advanceTurn(s);
      return ok(s);
    }

    case 'MAGIC_KEEP': {
      if (s.phase !== 'magic' || !s.pendingMagic) return fail('现在没有待处理的魔术手');
      const p = s.players[s.pendingMagic.seat];
      pushLog(s, `${seatLabel(s, p.seat)} 魔术手 · 保留原牌`);
      s.pendingMagic = null;
      s.phase = 'playing';
      tryNagisaSnack(s, p);
      advanceTurn(s);
      return ok(s);
    }

    case 'STAND': {
      if (s.phase !== 'playing' || s.activeSeat === null) return fail('现在不能停牌');
      const p = s.players[s.activeSeat];
      if (p.status !== 'playing') return fail('当前玩家无法行动');
      p.status = 'stand';
      pushLog(s, `${seatLabel(s, p.seat)} 停牌（${bjPlayerTotal(p)} 点）`);
      advanceTurn(s);
      return ok(s);
    }

    case 'TIMEOUT': {
      if (s.thinkSeconds <= 0) return fail('本桌未开启行动思考时间倒计时');
      if (s.phase === 'magic' && s.pendingMagic) {
        s.pendingMagic = null;
        s.phase = 'playing';
        pushLog(s, `思考时间到 · 魔术手自动保留原牌`);
        advanceTurn(s);
        return ok(s);
      }
      if (s.phase === 'perk' && s.pendingPerk) {
        const first = s.pendingPerk.options[0];
        if (!first) return fail('没有可自动选择的特长选项');
        pushLog(s, `思考时间到 · 特长选择自动处理第一项`);
        return applyBjAction(s, { type: 'PERK_CHOICE', choice: first });
      }
      if (s.phase === 'upgrade' && s.activeSeat !== null) {
        const offers = s.upgradeOffers[s.activeSeat] || [];
        if (offers.length === 0) return fail('没有可选强化');
        return applyBjAction(s, { type: 'PICK_UPGRADE', id: offers[0] });
      }
      if (s.phase !== 'playing' || s.activeSeat === null) return fail('现在不能结算思考超时');
      const p = s.players[s.activeSeat];
      if (p.status !== 'playing') return fail('当前玩家无法行动');
      p.status = 'stand';
      pushLog(s, `${seatLabel(s, p.seat)} 思考时间到 · 自动停牌（${bjPlayerTotal(p)} 点）`);
      advanceTurn(s);
      return ok(s);
    }

    case 'PICK_UPGRADE': {
      if (s.phase !== 'upgrade' || s.activeSeat === null) return fail('现在不能选择强化');
      const p = s.players[s.activeSeat];
      const offers = s.upgradeOffers[p.seat] || [];
      if (!offers.includes(action.id)) return fail('这个强化不在你的可选列表中');
      p.upgrades.push(action.id);
      s.upgradeOffers[p.seat] = [];
      pushLog(s, `${seatLabel(s, p.seat)} 选择强化：${BJ_UPGRADE_MAP[action.id].name}`);
      const next = s.players.find((x) => (s.upgradeOffers[x.seat] || []).length > 0);
      if (next) {
        s.activeSeat = next.seat;
        pushLog(s, `下一位强化选择：${seatLabel(s, next.seat)}`);
      } else {
        beginNextRound(s);
      }
      return ok(s);
    }

    case 'NEXT_ROUND': {
      if (s.phase !== 'settled') return fail('本局尚未结算');
      if (s.round >= s.totalRounds) return fail(`已完成全部 ${s.totalRounds} 局`);
      if (s.round % s.players.length === 0) {
        enterUpgradePhase(s);
        return ok(s);
      }
      beginNextRound(s);
      return ok(s);
    }

    case 'USE_PERK': {
      const seat = s.activeSeat ?? -1;
      const err = bjActivePerkError(s, seat);
      if (err) return fail(err);
      const p = s.players[seat];
      p.usedPerk = true;

      if (p.heroId === 'hero_rinne') {
        const candidates = p.hand.filter(
          (c) => !c.hidden && ['2', '3', '4', '5', '6', '7', '8', '9'].includes(c.rank),
        );
        let target = candidates[0];
        for (const c of candidates) {
          if (bjCardValue(c.rank) < bjCardValue(target.rank)) target = c;
        }
        const beforeLabel = bjCardLabel(target);
        target.rank = '10';
        const total = bjPlayerTotal(p);
        const limit = bjPlayerLimit(s, p);
        pushLog(
          s,
          `${seatLabel(s, p.seat)} 雷鸣释放 · 天隙凛音将 ${beforeLabel} 雷暴强化为 10！（当前 ${total} 点 / 上限 ${limit}）`,
        );
        if (total >= limit) {
          resolveBust(s, p, total, limit);
          advanceTurn(s);
        }
        return ok(s);
      }

      if (p.heroId === 'hero_mio') {
        const card = drawCard(s);
        applyDrawnCard(s, p, card);
        const total = bjPlayerTotal(p);
        const limit = bjPlayerLimit(s, p);
        if (total >= limit) {
          pushLog(
            s,
            `${seatLabel(s, p.seat)} 月下低语 · 抽得 ${bjCardLabel(card)}（${total} 点 / 上限 ${limit}）`,
          );
          resolveBust(s, p, total, limit);
          advanceTurn(s);
          return ok(s);
        }
        pushLog(
          s,
          `${seatLabel(s, p.seat)} 月下低语 · 月城澪低语后抽到 ${bjCardLabel(card)}（当前 ${total} 点），选择 1 张手牌放回牌堆底`,
        );
        openPerkPending(
          s,
          'mio_discard',
          seat,
          '月下低语',
          p.hand.map((_, i) => String(i)),
        );
        return ok(s);
      }

      return ok(s);
    }

    case 'PERK_CHOICE': {
      if (s.phase !== 'perk' || !s.pendingPerk) return fail('现在没有待选择的偶像特长');
      const pend = s.pendingPerk;
      if (s.activeSeat !== pend.seat) return fail('只能由当前玩家选择自己的特长效果');
      if (!pend.options.includes(action.choice)) return fail('无效的特长选项');
      const p = s.players[pend.seat];
      s.pendingPerk = null;
      s.phase = 'playing';

      // mio_discard：将所选手牌放回牌堆底
      const idx = Number(action.choice);
      if (!Number.isInteger(idx) || idx < 0 || idx >= p.hand.length) return fail('要放回的手牌不存在');
      const [removed] = p.hand.splice(idx, 1);
      delete removed.hidden;
      s.deck.unshift(removed);
      pushLog(
        s,
        `月下低语 · ${seatLabel(s, p.seat)} 把 ${bjCardLabel(removed)} 放回牌堆底（当前 ${bjPlayerTotal(p)} 点 / 上限 ${bjPlayerLimit(s, p)}）`,
      );
      advanceTurn(s);
      return ok(s);
    }
  }
}

export function bjIsStandardDeck(cards: BjCard[]): boolean {
  if (cards.length !== 52) return false;
  const seen = new Set<string>();
  for (const c of cards) {
    if (!RANK_ORDER.has(c.rank) || !BJ_SUITS.includes(c.suit)) return false;
    if (seen.has(c.id)) return false;
    seen.add(c.id);
  }
  return true;
}
