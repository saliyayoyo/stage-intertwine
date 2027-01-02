import {
  CARD_MAP,
  FATIGUE_STEP,
  FIELD_UNIT_SLOTS,
  FOG_ATK_PER,
  FOG_WIN_THRESHOLD,
  HAND_LIMIT,
  HERO_MAP,
  MARK_ATK_BONUS,
  MAX_AURA,
  PLAYER_LABEL,
  PROGRAM_SLOTS,
  TOKENS,
  UNSETTLED_WEATHER_MEMBERS,
  buildDemoDeck,
  discoverBlueInstantForAkanePool,
  discoverBlueSpellPool,
  discoverNeutralSpellPool,
  maxMarksOf,
  validateDeck,
} from './data';
import { isCriticalAura } from './keywords';
import type {
  ActionResult,
  CardDef,
  CardInstance,
  Color,
  GameAction,
  GameState,
  Keyword,
  PendingChoice,
  PendingOp,
  PlayerIndex,
  PlayerState,
  Position,
  Unit,
} from './types';

const other = (p: PlayerIndex): PlayerIndex => (p === 0 ? 1 : 0);

/**
 * 开局随机决定先后手：只依赖对局种子（同一 seed 可复现），返回先手对应的座位索引。
 * 大厅中的两个席位只是「玩家 1 / 玩家 2」，不再预先指定先后手；每局开始（含再演一场）都会重新随机。
 */
export function decideFirstSeat(seed: number): PlayerIndex {
  let x = (seed >>> 0) ^ 0x9e3779b9;
  x = Math.imul(x ^ (x >>> 16), 0x85ebca6b);
  x ^= x >>> 13;
  x = Math.imul(x, 0xc2b2ae35);
  x ^= x >>> 16;
  return (x >>> 0) % 2 === 0 ? 0 : 1;
}
/** 用函数读取 phase，避免 TS 控制流在调用会产生副作用的函数后仍把状态收窄为未结束 */
const isEnded = (state: GameState): boolean => state.phase === 'ended';
const positionLabel = (p: Position) => (p === 'attack' ? '攻击表示' : '守备表示');

// ────────────────────────── 随机数 ──────────────────────────

function rand(state: GameState): number {
  state.rngState = (state.rngState + 0x6d2b79f5) >>> 0;
  let t = state.rngState;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

function shuffle<T>(state: GameState, list: T[]): void {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(rand(state) * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
}

export function nextRandom(state: GameState): number {
  return rand(state);
}

// ────────────────────────── 基础查询 ──────────────────────────

export function heroOf(state: GameState, player: PlayerIndex) {
  return HERO_MAP[state.players[player].heroId];
}

export function nameOf(state: GameState, player: PlayerIndex): string {
  return heroOf(state, player)?.name ?? PLAYER_LABEL[player];
}

export function unitsOf(state: GameState, player: PlayerIndex): Unit[] {
  return state.players[player].units.filter((u): u is Unit => u !== null);
}

/** 喝彩标记：每枚 +MARK_ATK_BONUS（500）舞台能力；喝彩指示物额外提供全局 cheerAtkBuff / cheerDefBuff */
export function atkOf(unit: Unit): number {
  const cheer = unit.cheerAtkBuff ?? 0;
  const kaika = unit.kaikaBonus ?? 0;
  if (unit.cardId === 'kihou_person_in_rain') return Math.max(0, (unit.fogStats ?? 0) + cheer + kaika);
  return Math.max(0, unit.baseAtk + unit.atkMod + unit.tempAtk + unit.marks * MARK_ATK_BONUS + cheer + kaika);
}

export function defOf(unit: Unit): number {
  const cheer = unit.cheerDefBuff ?? 0;
  const kaika = unit.kaikaBonus ?? 0;
  if (unit.cardId === 'kihou_person_in_rain') return Math.max(0, (unit.fogStats ?? 0) + cheer + kaika);
  return Math.max(0, unit.baseDef + unit.defMod + unit.tempDef + cheer + kaika);
}

/** 某玩家场上节目法术的喝彩指示物总数 */
export function cheerCountersOf(state: GameState, player: PlayerIndex): number {
  return state.players[player].programs.reduce((sum, c) => sum + (c?.cheerCounters ?? 0), 0);
}

/** 某玩家可用的喝彩素材总数：己方角色身上的喝彩标记 + 己方节目法术上的喝彩指示物 */
export function cheerTokensOf(state: GameState, player: PlayerIndex): number {
  return unitsOf(state, player).reduce((sum, u) => sum + u.marks, 0) + cheerCountersOf(state, player);
}

/** 同步喝彩指示物的全局加成：每个指示物为己方场上所有角色 +100/+100；月下潭-和泉渚受到的增益翻倍 */
export function syncCheerBuffs(state: GameState): void {
  for (const pi of [0, 1] as const) {
    const counters = cheerCountersOf(state, pi);
    for (const unit of unitsOf(state, pi)) {
      const mult = unit.cardId === 'nagisa_moonlit_pool' ? 2 : 1;
      unit.cheerAtkBuff = counters * 100 * mult;
      unit.cheerDefBuff = counters * 100 * mult;
    }
  }
}

/**
 * 节目「热调高潮」：友方场上角色因其他原因获得舞台能力 / 舞台经验时，
 * 每张在场的「热调高潮」按各自阈值（默认 500，最低 200）每满一档额外 +200。
 */
function hootExtraFor(
  state: GameState,
  unit: Unit,
  atkGain: number,
  defGain: number,
): { atk: number; def: number } {
  let atk = 0;
  let def = 0;
  for (const prog of state.players[unit.owner].programs) {
    if (!prog || prog.cardId !== 'akane_hype_peak') continue;
    const step = prog.hypeStep ?? 500;
    if (atkGain > 0) atk += Math.floor(atkGain / step) * 200;
    if (defGain > 0) def += Math.floor(defGain / step) * 200;
  }
  return { atk, def };
}

/**
 * 统一的「友方角色获得舞台能力 / 舞台经验」入口：
 * - opts.temp = true 时计入本回合临时加成（tempAtk / tempDef），否则计入永久加成（atkMod / defMod）
 * - 自动结算「热调高潮」的额外加成（额外部分不再二次触发）
 */
function grantUnitStats(
  state: GameState,
  unit: Unit,
  atkGain: number,
  defGain: number,
  opts: { temp?: boolean } = {},
): void {
  const a = Math.max(0, atkGain);
  const d = Math.max(0, defGain);
  if (a === 0 && d === 0) return;
  const extra = hootExtraFor(state, unit, a, d);
  if (opts.temp) {
    unit.tempAtk += a + extra.atk;
    unit.tempDef += d + extra.def;
  } else {
    unit.atkMod += a + extra.atk;
    unit.defMod += d + extra.def;
  }
  if (extra.atk > 0 || extra.def > 0) {
    addLog(
      state,
      `节目「热调高潮」：「${unit.name}」获得 +${a}/+${d}，额外获得 +${extra.atk}/+${extra.def}（当前 ${atkOf(unit)}/${defOf(unit)}）`,
      'effect',
    );
  }
}

/** 「开幕曲-桐生茜」：在场时获得等同于己方后台中卡名不同的法术数量 × 100 的舞台能力和舞台经验 */
function refreshAkaneOpeningBonus(state: GameState): void {
  for (const pi of [0, 1] as const) {
    const p = state.players[pi];
    const names = new Set<string>();
    for (const c of p.backstage) {
      const d = CARD_MAP[c.cardId];
      if (!d || d.type === 'character') continue;
      names.add(d.name);
    }
    const bonus = names.size * 100;
    for (const unit of unitsOf(state, pi)) {
      if (unit.cardId === 'akane_opening_curtain') unit.kaikaBonus = bonus;
    }
  }
}

/** 消耗喝彩素材（优先消耗本次交接角色身上的标记，其次其他角色标记，再消耗节目法术上的喝彩指示物） */
function consumeCheerTokens(
  state: GameState,
  player: PlayerIndex,
  count: number,
  preferRelayUids: string[] = [],
): { marks: number; counters: number } {
  const p = state.players[player];
  let need = count;
  let marksUsed = 0;
  let countersUsed = 0;
  const order = [...unitsOf(state, player)].sort((a, b) => {
    const pa = preferRelayUids.includes(a.uid) ? 0 : 1;
    const pb = preferRelayUids.includes(b.uid) ? 0 : 1;
    if (pa !== pb) return pa - pb;
    return b.marks - a.marks;
  });
  for (const u of order) {
    while (need > 0 && u.marks > 0) {
      u.marks -= 1;
      need -= 1;
      marksUsed += 1;
    }
  }
  const progs = p.programs
    .filter((c): c is CardInstance => !!c && (c.cheerCounters ?? 0) > 0)
    .sort((a, b) => (b.cheerCounters ?? 0) - (a.cheerCounters ?? 0));
  for (const c of progs) {
    while (need > 0 && (c.cheerCounters ?? 0) > 0) {
      c.cheerCounters = (c.cheerCounters ?? 0) - 1;
      need -= 1;
      countersUsed += 1;
    }
  }
  return { marks: marksUsed, counters: countersUsed };
}

export function isResting(state: GameState, unit: Unit): boolean {
  // 「归家-天隙凛音」：一直处于休止状态（不受回合经过 / 速演影响）
  if (unit.cardId === 'rinne_homecoming') return true;
  if (state.turnNumber < unit.disabledUntilTurn) return true;
  if (unit.enteredTurn === state.turnNumber && !unit.keywords.includes('haste')) return true;
  return false;
}

/** 场上所有处于休止状态的角色数量（双方合计；用于天隙凛音 / 雷鸣余韵等） */
function countRestingAll(state: GameState): number {
  return [...unitsOf(state, 0), ...unitsOf(state, 1)].filter((u) => isResting(state, u)).length;
}

export interface UnitLocation {
  unit: Unit;
  player: PlayerIndex;
  slot: number;
}

export function findUnit(state: GameState, uid: string): UnitLocation | null {
  for (const pi of [0, 1] as const) {
    const slots = state.players[pi].units;
    for (let s = 0; s < slots.length; s++) {
      const u = slots[s];
      if (u && u.uid === uid) return { unit: u, player: pi, slot: s };
    }
  }
  return null;
}

export function findEmptySlot(player: PlayerState): number {
  return player.units.findIndex((u) => u === null);
}

export function getMulliganInfo(
  state: GameState,
): { player: PlayerIndex; stepIndex: number; sequenceLength: number; isExtra: boolean } | null {
  if (state.phase !== 'mulligan' || !state.mulligan) return null;
  const { step, sequence } = state.mulligan;
  if (step >= sequence.length) return null;
  const player = sequence[step];
  return {
    player,
    stepIndex: step,
    sequenceLength: sequence.length,
    isExtra: step === 2 && player === 1,
  };
}

// ────────────────────────── 日志 / 气场 ──────────────────────────

function addLog(
  state: GameState,
  text: string,
  tone: 'turn' | 'battle' | 'effect' | 'system' = 'system',
): void {
  state.log.push({ id: state.nextLogId++, turn: state.turnNumber, text, tone });
  if (state.log.length > 160) state.log.splice(0, state.log.length - 160);
}

function checkDefeat(state: GameState): void {
  for (const pi of [0, 1] as const) {
    if (state.players[pi].aura <= 0) {
      state.phase = 'ended';
      state.winner = other(pi);
      state.pending = null;
      addLog(state, `「${nameOf(state, pi)}」气场归零——熄灯！`, 'system');
      addLog(state, `「${nameOf(state, other(pi))}」获得胜利！`, 'turn');
      return;
    }
  }
}

function damageHero(state: GameState, player: PlayerIndex, amount: number, label: string): void {
  if (state.phase === 'ended') return;
  const p = state.players[player];
  const before = p.aura;
  p.aura = Math.max(0, before - amount);
  addLog(state, `${label}（气场 ${before} → ${p.aura}）`, 'battle');
  checkDefeat(state);
}

function loseAura(state: GameState, player: PlayerIndex, amount: number, label: string): void {
  if (state.phase === 'ended') return;
  const p = state.players[player];
  const before = p.aura;
  p.aura = Math.max(0, before - amount);
  addLog(state, `${label}：失去 ${amount} 点气场（${before} → ${p.aura}）`, 'effect');
  checkDefeat(state);
}

function healHero(state: GameState, player: PlayerIndex, amount: number, label: string): void {
  if (state.phase === 'ended') return;
  const p = state.players[player];
  const before = p.aura;
  p.aura = Math.min(MAX_AURA, before + amount);
  addLog(state, `${label}：气场回复 ${Math.max(0, p.aura - before)} 点（${before} → ${p.aura}）`, 'effect');
}

/** 增加气场（可超过上限）：如烟如炫 / 我望我-神宫寺其方 */
function addAuraUncapped(state: GameState, player: PlayerIndex, amount: number, label: string): void {
  if (state.phase === 'ended' || amount <= 0) return;
  const p = state.players[player];
  const before = p.aura;
  p.aura = before + amount;
  addLog(state, `${label}：气场 +${amount}（${before} → ${p.aura}，可超过上限）`, 'effect');
}

/** 刷新「雨中人-神宫寺其方」的舞台能力 / 舞台经验（双方雾气指示物总和 × 300） */
function refreshFogStats(state: GameState): void {
  const total = state.players[0].fog + state.players[1].fog;
  for (const pi of [0, 1] as const) {
    for (const unit of unitsOf(state, pi)) {
      if (unit.cardId === 'kihou_person_in_rain') unit.fogStats = total * FOG_ATK_PER;
    }
  }
}

/** 为指定玩家（偶像）添加雾气指示物；达到 22 层时其对手直接获得本场对局胜利 */
function addFog(state: GameState, target: PlayerIndex, count: number, label: string): void {
  if (state.phase === 'ended' || count <= 0) return;
  const p = state.players[target];
  p.fog += count;
  addLog(state, `${label}：为「${nameOf(state, target)}」添加 ${count} 层雾气指示物（当前 ${p.fog} 层）`, 'effect');
  refreshFogStats(state);
  if (p.fog >= FOG_WIN_THRESHOLD) {
    state.phase = 'ended';
    state.winner = other(target);
    state.pending = null;
    addLog(
      state,
      `「${nameOf(state, target)}」的雾气指示物达到 ${p.fog} 层（≥ ${FOG_WIN_THRESHOLD}）——「${nameOf(state, other(target))}」直接获得本场对战胜利！`,
      'turn',
    );
  }
}

// ────────────────────────── 抽牌 / 手牌 ──────────────────────────

function drawOne(state: GameState, player: PlayerIndex): CardInstance | null {
  if (state.phase === 'ended') return null;
  const p = state.players[player];
  if (p.deck.length === 0) {
    p.fatigue += 1;
    const dmg = p.fatigue * FATIGUE_STEP;
    addLog(state, `「${nameOf(state, player)}」曲库已空，受到「哑火」${dmg} 点伤害`, 'effect');
    damageHero(state, player, dmg, `「哑火」${dmg} 点效果伤害`);
    return null;
  }
  const card = p.deck.shift()!;
  if (p.hand.length >= HAND_LIMIT) {
    p.backstage.push(card);
    const nm = CARD_MAP[card.cardId]?.name ?? '卡牌';
    addLog(state, `「${nameOf(state, player)}」手牌已满 ${HAND_LIMIT} 张，「${nm}」直接进入后台`, 'system');
  } else {
    p.hand.push(card);
  }
  return card;
}

/** 「迅雷疾行-天隙凛音」：抽 1 张牌；若为角色卡，赋予其下次登场时的快闪 / 速演，已有对应关键词则每个改为气场 +200（可超过上限） */
function resolveSwiftThunderDraw(state: GameState, owner: PlayerIndex, label: string): void {
  if (state.phase === 'ended') return;
  const card = drawOne(state, owner);
  if (!card || isEnded(state)) return;
  const def = CARD_MAP[card.cardId];
  if (!def || def.type !== 'character') return;
  const baseKeywords = def.keywords ?? [];
  const granted: string[] = [];
  let auraGain = 0;
  for (const kw of ['flash', 'haste'] as const) {
    if (baseKeywords.includes(kw)) {
      auraGain += 200;
    } else if (!(card.grantKeywords ?? []).includes(kw)) {
      card.grantKeywords = [...(card.grantKeywords ?? []), kw];
      granted.push(kw === 'flash' ? '快闪' : '速演');
    }
  }
  const parts: string[] = [];
  if (granted.length > 0) parts.push(`使其下次登场后获得${granted.join('与')}`);
  if (auraGain > 0) parts.push(`原本已有对应关键词，改为气场 +${auraGain}`);
  addLog(state, `${label}：抽到角色卡「${def.name}」${parts.length > 0 ? `，${parts.join('；')}` : ''}`, 'effect');
  if (auraGain > 0) addAuraUncapped(state, owner, auraGain, label);
}

function drawCards(state: GameState, player: PlayerIndex, count: number): void {
  for (let i = 0; i < count; i++) {
    if (state.phase === 'ended') return;
    drawOne(state, player);
  }
}

function addCardToHand(state: GameState, player: PlayerIndex, card: CardInstance): void {
  const p = state.players[player];
  if (p.hand.length >= HAND_LIMIT) {
    p.backstage.push(card);
    const nm = CARD_MAP[card.cardId]?.name ?? '卡牌';
    addLog(state, `「${nameOf(state, player)}」手牌已满 ${HAND_LIMIT} 张，「${nm}」直接进入后台`, 'system');
  } else {
    p.hand.push(card);
  }
}

// ────────────────────────── 角色构建 / 召唤 ──────────────────────────

export function makeUnitFromDef(
  cardId: string,
  owner: PlayerIndex,
  uid: string,
  overrides: Partial<Unit> = {},
): Unit {
  const def = CARD_MAP[cardId];
  if (!def) throw new Error(`未知卡牌：${cardId}`);
  const base: Unit = {
    uid,
    cardId,
    name: def.name,
    color: def.color,
    isToken: false,
    owner,
    baseAtk: def.atk ?? 0,
    baseDef: def.def ?? 0,
    atkMod: 0,
    defMod: 0,
    tempAtk: 0,
    tempDef: 0,
    marks: 0,
    position: 'attack',
    enteredTurn: 0,
    fixedPosition: false,
    keywords: [...(def.keywords ?? [])],
    attacksUsed: 0,
    extraAttacks: 0,
    disabledUntilTurn: 0,
    positionChanged: false,
    text: def.text,
    icon: def.icon,
    rarity: def.rarity,
    isKey: !!def.key,
  };
  return { ...base, ...overrides };
}

interface TokenOptions {
  slot?: number;
  atk?: number;
  def?: number;
  name?: string;
  text?: string;
  keywords?: Keyword[];
  triggerField?: boolean;
}

export function summonToken(
  state: GameState,
  owner: PlayerIndex,
  tokenId: keyof typeof TOKENS,
  opts: TokenOptions = {},
): Unit | null {
  if (state.phase === 'ended') return null;
  const p = state.players[owner];
  const slot = opts.slot !== undefined ? opts.slot : findEmptySlot(p);
  if (slot < 0 || slot >= FIELD_UNIT_SLOTS || p.units[slot]) return null;
  const token = TOKENS[tokenId];
  const atk = opts.atk ?? token.atk;
  const def = opts.def ?? token.def;
  const unit: Unit = {
    uid: `t${state.nextUid++}`,
    cardId: token.id,
    name: opts.name ?? token.name,
    color: token.color,
    isToken: true,
    owner,
    baseAtk: atk,
    baseDef: def,
    atkMod: 0,
    defMod: 0,
    tempAtk: 0,
    tempDef: 0,
    marks: 0,
    position: 'defense',
    enteredTurn: state.turnNumber,
    fixedPosition: true,
    keywords: [...(opts.keywords ?? token.keywords)],
    attacksUsed: 0,
    extraAttacks: 0,
    disabledUntilTurn: 0,
    positionChanged: false,
    text: opts.text ?? token.text,
    icon: token.icon,
  };
  p.units[slot] = unit;
  addLog(
    state,
    `「${nameOf(state, owner)}」特殊登场：${unit.name}（${atk}/${def}，守备表示${
      unit.keywords.includes('spotlight') ? '，聚光' : ''
    }${unit.keywords.includes('flash') ? '，快闪' : ''}）`,
    'effect',
  );
  if (opts.triggerField !== false) triggerFieldOnDefenseEnter(state, owner);
  return unit;
}

function triggerFieldOnDefenseEnter(state: GameState, owner: PlayerIndex): void {
  if (state.phase === 'ended') return;
  const p = state.players[owner];
  if (p.field?.cardId !== 'white_daylight_theater') return;
  if (p.fieldUsedThisTurn) return;
  p.fieldUsedThisTurn = true;
  addLog(state, `场地「晴昼剧场」：角色以守备表示登场，抽 1 张牌`, 'effect');
  drawOne(state, owner);
}

function triggerFieldOnMarkTwo(state: GameState, owner: PlayerIndex): void {
  if (state.phase === 'ended') return;
  const p = state.players[owner];
  if (p.field?.cardId !== 'akari_heart_stage') return;
  if (p.fieldUsedThisTurn) return;
  p.fieldUsedThisTurn = true;
  addLog(state, `场地「灯·心跳舞台」：喝彩标记达到 2 枚，抽 1 张牌`, 'effect');
  drawOne(state, owner);
}

/**
 * 统一的「放置喝彩标记」入口：按卡牌上限（默认 2，「水下舞台-和泉渚」为 4）放置，
 * 并触发「灯·心跳舞台」场地效果；「月下潭-和泉渚」每因此获得 1 枚标记额外 +100/+100。
 */
function addMarkToUnit(
  state: GameState,
  player: PlayerIndex,
  unit: Unit,
  count = 1,
): number {
  const cap = maxMarksOf(unit.cardId);
  const before = unit.marks;
  unit.marks = Math.min(cap, before + count);
  const added = unit.marks - before;
  if (added > 0) {
    if (unit.cardId === 'nagisa_moonlit_pool') {
      grantUnitStats(state, unit, 100 * added, 100 * added);
    }
    // 喝彩标记本身每枚提供 +500 舞台能力：视为一次舞台能力获得，触发「热调高潮」额外加成
    const extra = hootExtraFor(state, unit, added * MARK_ATK_BONUS, 0);
    if (extra.atk > 0) {
      unit.atkMod += extra.atk;
      addLog(
        state,
        `节目「热调高潮」：「${unit.name}」获得喝彩标记的 +${added * MARK_ATK_BONUS} 舞台能力，额外 +${extra.atk}`,
        'effect',
      );
    }
    if (before < 2 && unit.marks >= 2) {
      triggerFieldOnMarkTwo(state, player);
    }
  }
  return added;
}

/** 厨娘-和泉渚：若仍有可添加标记的角色则打开二选一，否则自动选择回复气场 */
function openCookChoice(state: GameState, player: PlayerIndex, unitUid: string, remaining: number): void {
  const loc = findUnit(state, unitUid);
  const canMark =
    !!loc && loc.player === player && loc.unit.marks < maxMarksOf(loc.unit.cardId);
  if (!canMark) {
    applyCookChoice(state, player, unitUid, 'heal', remaining - 1);
    return;
  }
  state.pending = {
    kind: 'select_cook_mode',
    player,
    prompt: `厨娘-和泉渚：选择 1 项效果（还可选择 ${remaining} 次）`,
    candidates: ['mark', 'heal'],
    meta: { sourceUid: unitUid, remaining, sourceName: '厨娘-和泉渚' },
  };
}

function applyCookChoice(
  state: GameState,
  player: PlayerIndex,
  unitUid: string,
  choice: 'mark' | 'heal',
  remainingAfter: number,
): void {
  const loc = findUnit(state, unitUid);
  if (choice === 'mark' && loc && loc.player === player) {
    const unit = loc.unit;
    const added = addMarkToUnit(state, player, unit, 1);
    addLog(
      state,
      added > 0
        ? `「厨娘-和泉渚」：为自身添加 1 枚喝彩标记（${unit.marks}/${maxMarksOf(unit.cardId)}）`
        : `「厨娘-和泉渚」：自身喝彩标记已达上限`,
      'effect',
    );
  } else {
    addAuraUncapped(state, player, 800, '「厨娘-和泉渚」');
  }
  if (remainingAfter > 0) openCookChoice(state, player, unitUid, remainingAfter);
}

/** 将场上角色退场（非破坏：角色卡送入后台，Token 直接消失） */
function retireUnitFromField(state: GameState, loc: UnitLocation, label: string): void {
  const p = state.players[loc.player];
  const unit = loc.unit;
  p.units[loc.slot] = null;
  if (unit.isToken) {
    addLog(state, `${label}：「${unit.name}」Token 退场消失`, 'system');
  } else {
    p.backstage.push({ uid: unit.uid, cardId: unit.cardId, owner: loc.player });
    addLog(state, `${label}：「${unit.name}」退场（送入后台，非破坏）`, 'system');
  }
}

/** 飞鸟与游鱼：一次二选一（remainingAfter 为之后还需选择的次数） */
function applyBirdFishChoice(
  state: GameState,
  player: PlayerIndex,
  choice: 'reduce' | 'gain',
  remainingAfter: number,
): void {
  if (choice === 'reduce') {
    loseAura(state, other(player), 300, '「飞鸟与游鱼」');
  } else {
    addAuraUncapped(state, player, 300, '「飞鸟与游鱼」');
  }
  if (isEnded(state)) {
    state.pending = null;
    return;
  }
  if (remainingAfter > 0) {
    state.pending = {
      kind: 'select_bird_fish_mode',
      player,
      prompt: `飞鸟与游鱼：选择 1 项效果（还可选择 ${remainingAfter} 次）`,
      candidates: ['reduce', 'gain'],
      meta: { remaining: remainingAfter, sourceName: '飞鸟与游鱼' },
    };
  } else {
    state.pending = null;
  }
}

function shoppingCandidates(state: GameState, player: PlayerIndex, exclude: string[] = []): string[] {
  const out = ['heal', 'draw'].filter((c) => !exclude.includes(c));
  if (findEmptySlot(state.players[player]) >= 0 && !exclude.includes('token')) out.push('token');
  return out;
}

function applyShoppingEffect(state: GameState, player: PlayerIndex, choice: string): void {
  if (isEnded(state)) return;
  if (choice === 'heal') {
    addAuraUncapped(state, player, 500, '「商店街采购」');
  } else if (choice === 'draw') {
    addLog(state, '「商店街采购」：抽 1 张牌', 'effect');
    drawOne(state, player);
  } else if (choice === 'token') {
    const token = summonToken(state, player, 'token_sub', {
      atk: 500,
      def: 500,
      name: '替身',
      text: '「商店街采购」创建的 500/500 替身 Token：守备表示登场，无效果。',
    });
    if (token) addLog(state, '「商店街采购」：以守备表示创建 1 个 500/500 的替身 Token', 'effect');
    else addLog(state, '「商店街采购」：角色位已满，无法创建替身 Token', 'system');
  }
}

function resolveShoppingChoice(
  state: GameState,
  player: PlayerIndex,
  choice: string,
  candidates: string[],
  remainingAfter: number,
): void {
  applyShoppingEffect(state, player, choice);
  if (isEnded(state)) {
    state.pending = null;
    return;
  }
  const next = candidates.filter((c) => c !== choice);
  if (remainingAfter <= 0) {
    state.pending = null;
    return;
  }
  if (next.length <= remainingAfter) {
    // 剩余选项必须全部选择：自动依次结算
    for (const c of next) {
      applyShoppingEffect(state, player, c);
      if (isEnded(state)) break;
    }
    state.pending = null;
    return;
  }
  state.pending = {
    kind: 'select_shopping_mode',
    player,
    prompt: `商店街采购：选择 1 项效果（还可选择 ${remainingAfter} 项）`,
    candidates: next,
    meta: { remaining: remainingAfter, sourceName: '商店街采购' },
  };
}

function ionizeBackstageCandidates(state: GameState, player: PlayerIndex): string[] {
  const p = state.players[player];
  return p.backstage
    .filter((c) => {
      const d = CARD_MAP[c.cardId];
      return (
        !!d &&
        d.type === 'character' &&
        UNSETTLED_WEATHER_MEMBERS.some((n) => d.name.replace(/\s+/g, '').includes(n))
      );
    })
    .map((c) => c.uid);
}

function openIonizeChoice(state: GameState, player: PlayerIndex, sourceUid: string, remaining: number): void {
  if (isEnded(state) || remaining <= 0) {
    state.pending = null;
    return;
  }
  const candidates = ['draw', 'counter', 'reduce'];
  if (ionizeBackstageCandidates(state, player).length > 0) candidates.push('char');
  state.pending = {
    kind: 'select_ionize_mode',
    player,
    prompt: `洋流电离：选择 1 项效果（还可选择 ${remaining} 次）`,
    candidates,
    meta: { remaining, sourceUid, sourceName: '洋流电离' },
  };
}

function openPickTop2(
  state: GameState,
  player: PlayerIndex,
  prompt: string,
  sourceLabel: string,
): void {
  const p = state.players[player];
  if (p.deck.length >= 2) {
    const top = p.deck.splice(0, 2);
    state.pending = {
      kind: 'pick_top2',
      player,
      prompt,
      candidates: top.map((c) => c.uid),
      meta: { topCards: top, sourceName: sourceLabel },
    };
  } else if (p.deck.length === 1) {
    const card = p.deck.shift()!;
    addCardToHand(state, player, card);
    addLog(state, `${sourceLabel}：将牌库顶最后 1 张加入手牌`, 'effect');
  }
}

function triggerFieldOnAttack(state: GameState, owner: PlayerIndex): void {
  if (state.phase === 'ended') return;
  const p = state.players[owner];
  if (p.field?.cardId !== 'yellow_flash_live') return;
  if (p.fieldUsedThisTurn) return;
  p.fieldUsedThisTurn = true;
  addLog(state, `场地「快闪 Live」：本回合首次攻击宣言，抽 1 张牌`, 'effect');
  drawOne(state, owner);
}

// ────────────────────────── 开场 / 回合 ──────────────────────────

export function createGame(
  heroIds: [string, string],
  seed = 20261216,
  deckLists?: [string[] | null, string[] | null],
): GameState {
  const state: GameState = {
    seed,
    rngState: seed >>> 0,
    phase: 'mulligan',
    turnNumber: 0,
    active: 0,
    players: [emptyPlayer(heroIds[0]), emptyPlayer(heroIds[1])],
    pending: null,
    mulligan: { step: 0, sequence: [0, 1, 1] },
    winner: null,
    log: [],
    nextUid: 1,
    nextLogId: 1,
  };

  for (const pi of [0, 1] as const) {
    const hero = HERO_MAP[heroIds[pi]];
    if (!hero) throw new Error(`未知英雄：${heroIds[pi]}`);
    const p = state.players[pi];
    p.heroId = hero.id;
    const custom = deckLists?.[pi];
    let ids: string[];
    if (custom) {
      const check = validateDeck(hero.id, custom);
      if (!check.ok) throw new Error(`卡组不合法：${check.errors[0]}`);
      ids = [...custom];
    } else {
      ids = buildDemoDeck(hero.id);
    }
    p.deck = ids.map((cardId) => ({ uid: `c${state.nextUid++}`, cardId, owner: pi }));
    shuffle(state, p.deck);
  }

  // 起手：先手 4 张、后手 5 张
  for (let i = 0; i < 4; i++) {
    state.players[0].hand.push(state.players[0].deck.shift()!);
  }
  for (let i = 0; i < 5; i++) {
    state.players[1].hand.push(state.players[1].deck.shift()!);
  }

  addLog(
    state,
    `共演开始！先手「${heroOf(state, 0).name}」（起手 4 张） vs 后手「${heroOf(state, 1).name}」（起手 5 张）`,
    'turn',
  );
  addLog(state, `开局调度：双方各 1 次，之后后手额外再 1 次。`, 'system');
  return state;
}

function emptyPlayer(heroId: string): PlayerState {
  return {
    heroId,
    aura: MAX_AURA,
    fog: 0,
    deck: [],
    hand: [],
    backstage: [],
    banished: [],
    units: Array<Unit | null>(FIELD_UNIT_SLOTS).fill(null),
    programs: Array<CardInstance | null>(PROGRAM_SLOTS).fill(null),
    field: null,
    normalSummonUsed: false,
    extraSummonsLeft: 0,
    extraSummonsUsed: 0,
    heroSkillUsed: false,
    fieldUsedThisTurn: false,
    fatigue: 0,
  };
}

function beginTurn(state: GameState, player: PlayerIndex, first: boolean): void {
  state.active = player;
  state.turnNumber += 1;
  const p = state.players[player];
  p.normalSummonUsed = false;
  p.extraSummonsLeft = 0;
  p.extraSummonsUsed = 0;
  p.instantCopyQueue = [];
  p.spellsCastThisTurn = 0;
  p.cardsPlayedThisTurn = 0;
  p.instantIdsThisTurn = [];
  p.relaysThisTurn = 0;
  p.heroSkillUsed = false;
  p.fieldUsedThisTurn = false;

  for (const pi of [0, 1] as const) {
    for (const unit of unitsOf(state, pi)) {
      unit.attacksUsed = 0;
      unit.extraAttacks = 0;
      unit.positionChanged = false;
      unit.tempAtk = 0;
      unit.tempDef = 0;
      if (unit.tempKeywords && unit.tempKeywords.length > 0) {
        const tmp = unit.tempKeywords;
        unit.keywords = unit.keywords.filter((k) => !tmp.includes(k));
        unit.tempKeywords = undefined;
      }
    }
  }

  addLog(
    state,
    `── 第 ${state.turnNumber} 回合 · ${PLAYER_LABEL[player]}「${nameOf(state, player)}」的回合 ──`,
    'turn',
  );
  if (!first) drawOne(state, player);
  if (isEnded(state)) return;
  triggerTurnStart(state, player);
}

/**
 * 回合开始时（常规抽牌之后）：
 * 法术关键词「持续」——己方场上的持续法术计数 -1；归零者本回合仍在场，于回合结束阶段结束后破坏。
 * （后续「回合开始时」类节目 / 场地效果可在此扩展。）
 */
function triggerTurnStart(state: GameState, player: PlayerIndex): void {
  const p = state.players[player];
  const timed: { card: CardInstance; zone: 'program' | 'field' }[] = [];
  for (const program of p.programs) {
    if (program && program.duration !== undefined) timed.push({ card: program, zone: 'program' });
  }
  if (p.field && p.field.duration !== undefined) timed.push({ card: p.field, zone: 'field' });
  for (const item of timed) {
    item.card.duration = Math.max(0, (item.card.duration ?? 0) - 1);
    const nm = CARD_MAP[item.card.cardId]?.name ?? (item.zone === 'program' ? '节目' : '场地');
    addLog(state, `「${nm}」的持续计数减为 ${item.card.duration}`, 'system');
  }
  // 潮汐指示物：己方回合开始时，每个持有潮汐指示物的节目法术为其恢复「计数 × 100」点气场
  triggerTideCounters(state, player);
  // 「雨声录音棚」（持续 3）：你的回合开始时抽 1 张牌并回复 300 点气场（持续归零当回合仍在场，照常触发）
  for (const program of p.programs) {
    if (!program || isEnded(state)) break;
    if (program.cardId !== 'neutral_rain_studio') continue;
    addLog(state, `节目「雨声录音棚」：你的回合开始时，抽 1 张牌`, 'effect');
    drawOne(state, player);
    if (isEnded(state)) break;
    healHero(state, player, 300, '节目「雨声录音棚」');
  }
  // 场地「周末商店街」：每个回合开始时（常规抽牌后）若当前回合玩家手牌少于 3 张，额外抽 1 张（对双方生效，每个持有场地的玩家各触发 1 次）
  for (const fieldOwner of [0, 1] as const) {
    if (isEnded(state)) break;
    if (state.players[fieldOwner].field?.cardId !== 'neutral_weekend_street') continue;
    if (state.players[player].hand.length < 3) {
      addLog(state, '场地「周末商店街」：当前回合玩家手牌少于 3 张，街角补给额外抽 1 张牌', 'effect');
      drawOne(state, player);
    }
  }
  // 「庆贺与慰藉」：本局对战中每个己方回合开始时，自身失去 500 点气场（每份各 500）
  const grief = p.griefCount ?? 0;
  if (grief > 0 && !isEnded(state)) {
    loseAura(state, player, 500 * grief, '「庆贺与慰藉」');
  }
}

/**
 * 法术关键词「持续」：计数归零的法术在该回合结束阶段（含所有回合结束时效果）结束后破坏并进入后台。
 * 在 handleEndTurn 的 triggerEndTurn 之后调用，保证破坏晚于回合结束时效果。
 */
function destroyExpiredDurations(state: GameState, player: PlayerIndex): void {
  if (isEnded(state)) return;
  const p = state.players[player];
  for (let i = 0; i < p.programs.length; i += 1) {
    const program = p.programs[i];
    if (!program || program.duration === undefined || program.duration > 0) continue;
    p.programs[i] = null;
    p.backstage.push(program);
    const nm = CARD_MAP[program.cardId]?.name ?? '节目';
    addLog(state, `节目「${nm}」的持续计数归零，破坏并进入后台`, 'system');
  }
  if (p.field && p.field.duration !== undefined && p.field.duration <= 0) {
    const field = p.field;
    p.field = null;
    p.backstage.push(field);
    const nm = CARD_MAP[field.cardId]?.name ?? '场地';
    addLog(state, `场地「${nm}」的持续计数归零，破坏并进入后台`, 'system');
  }
}

function handleMulligan(state: GameState, action: Extract<GameAction, { type: 'MULLIGAN' }>): string | null {
  if (state.phase !== 'mulligan' || !state.mulligan) return '当前不在开局调度阶段';
  const info = getMulliganInfo(state);
  if (!info) return '当前不在开局调度阶段';
  const player = info.player;
  const p = state.players[player];

  const chosen = action.cardUids;
  const unique = Array.from(new Set(chosen));
  if (unique.length !== chosen.length) return '调度选择中存在重复卡牌';
  const handIds = new Set(p.hand.map((c) => c.uid));
  for (const uid of unique) {
    if (!handIds.has(uid)) return '选择的手牌无效';
  }

  if (unique.length > 0) {
    const chosenSet = new Set(unique);
    const returned = p.hand.filter((c) => chosenSet.has(c.uid));
    p.hand = p.hand.filter((c) => !chosenSet.has(c.uid));
    p.deck.push(...returned);
    shuffle(state, p.deck);
    for (let i = 0; i < returned.length; i++) drawOne(state, player);
    addLog(
      state,
      `${PLAYER_LABEL[player]}「${nameOf(state, player)}」进行开局调度（换回 ${returned.length} 张）`,
      'system',
    );
  }

  state.mulligan.step += 1;
  if (state.mulligan.step >= state.mulligan.sequence.length) {
    state.mulligan = null;
    state.phase = 'playing';
    state.active = 0;
    beginTurn(state, 0, true);
  }
  return null;
}

// ────────────────────────── 校验 / 可行动查询 ──────────────────────────

function baseActionError(state: GameState): string | null {
  if (state.phase === 'ended') return '对局已经结束';
  if (state.phase === 'mulligan') return '请先完成开局调度';
  if (state.phase !== 'playing') return '当前无法行动';
  if (state.pending) return '请先完成当前效果的选择';
  return null;
}

export function canSummonQuick(state: GameState, handUid: string): string | null {
  const base = baseActionError(state);
  if (base) return base;
  const p = state.players[state.active];
  const card = p.hand.find((c) => c.uid === handUid);
  if (!card) return '手牌中没有这张卡';
  const def = CARD_MAP[card.cardId];
  if (!def || def.type !== 'character') return '只能常规登场角色卡';
  if (p.normalSummonUsed && (p.extraSummonsLeft ?? 0) <= 0) return '本回合的常规登场（1 次）已经用过了';
  const relay = def.relay ?? 0;
  const current = unitsOf(state, state.active);
  if (def.relayCheerSubstitute && relay > 0) {
    const maxSubs = Math.min(relay, Math.floor(cheerTokensOf(state, state.active) / 2));
    if (current.length + maxSubs < relay) {
      return `「${def.name}」需要合计 ${relay} 份交接素材，当前角色 ${current.length} 名、可用喝彩素材最多代替 ${maxSubs} 份`;
    }
  } else if (relay > 0 && current.length < relay) {
    return `「${def.name}」需要交接 ${relay} 名角色，但场上只有 ${current.length} 名`;
  }
  if (relay === 0 && current.length >= FIELD_UNIT_SLOTS) return '角色位已满，无法常规登场';
  return null;
}

export function getSummonError(
  state: GameState,
  handUid: string,
  slot: number,
  position: Position,
  relayUids: string[] = [],
  relayCheerSubs = 0,
): string | null {
  const base = baseActionError(state);
  if (base) return base;
  const p = state.players[state.active];
  const card = p.hand.find((c) => c.uid === handUid);
  if (!card) return '手牌中没有这张卡';
  const def = CARD_MAP[card.cardId];
  if (!def || def.type !== 'character') return '只能常规登场角色卡';
  if (p.normalSummonUsed && (p.extraSummonsLeft ?? 0) <= 0) return '本回合的常规登场（1 次）已经用过了';
  if (position !== 'attack' && position !== 'defense') return '请选择表示形式';

  const relay = def.relay ?? 0;
  if (!Number.isInteger(relayCheerSubs) || relayCheerSubs < 0) return '无效的喝彩素材数量';
  if (relayCheerSubs > 0 && !def.relayCheerSubstitute) return '这张卡不能用喝彩标记或喝彩指示物代替交接';
  if (relayCheerSubs > relay) return `最多只能用喝彩素材代替 ${relay} 份交接素材`;
  const uniqueRelay = Array.from(new Set(relayUids));
  if (uniqueRelay.length !== relayUids.length) return '交接对象不能重复';
  if (relayUids.length + relayCheerSubs !== relay) {
    if (def.relayCheerSubstitute && relay > 0) {
      return `「${def.name}」需要合计 ${relay} 份交接素材（角色 + 喝彩素材），当前 ${relayUids.length + relayCheerSubs} 份`;
    }
    return relay === 0 ? '这张卡不需要交接' : `这张卡需要交接 ${relay} 名角色`;
  }
  for (const uid of relayUids) {
    const loc = findUnit(state, uid);
    if (!loc || loc.player !== state.active) return '交接对象必须是自己的场上角色';
  }
  if (relayCheerSubs > 0) {
    const need = relayCheerSubs * 2;
    const tokens = cheerTokensOf(state, state.active);
    if (tokens < need) {
      return `喝彩标记与喝彩指示物不足（每份交接素材需要 2 枚，当前 ${tokens} 枚）`;
    }
  }
  if (!Number.isInteger(slot) || slot < 0 || slot >= FIELD_UNIT_SLOTS) return '无效的角色位';

  const slotUnit = p.units[slot];
  if (slotUnit && !uniqueRelay.includes(slotUnit.uid)) {
    return '目标角色位已被占用（可将其选为交接对象，或选择空位）';
  }
  return null;
}

export function getChangePositionError(state: GameState, unitUid: string): string | null {
  const base = baseActionError(state);
  if (base) return base;
  const loc = findUnit(state, unitUid);
  if (!loc) return '找不到该角色';
  if (loc.player !== state.active) return '只能切换自己角色的表示形式';
  const unit = loc.unit;
  if (unit.fixedPosition) return '衍生角色不能切换表示形式';
  if (isResting(state, unit)) return `「${unit.name}」处于休止，不能切换表示形式`;
  if (unit.attacksUsed > 0) return `「${unit.name}」本回合已攻击过，不能切换表示形式`;
  if (unit.positionChanged) return `「${unit.name}」本回合已经切换过表示形式`;
  return null;
}

export function getAttackerError(state: GameState, unitUid: string): string | null {
  const base = baseActionError(state);
  if (base) return base;
  const loc = findUnit(state, unitUid);
  if (!loc) return '找不到该角色';
  if (loc.player !== state.active) return '只能用自己的角色攻击';
  const unit = loc.unit;
  if (unit.position !== 'attack') return `「${unit.name}」是守备表示，不能攻击`;
  if (isResting(state, unit)) return `「${unit.name}」处于休止，不能攻击`;
  if (unit.attacksUsed >= 1 + unit.extraAttacks) return `「${unit.name}」本回合已没有可攻击次数`;
  return null;
}

function getAttackTargetError(
  state: GameState,
  attackerUid: string,
  targetUid: string | undefined,
  targetHero: boolean | undefined,
): string | null {
  const foe = other(state.active);
  const enemies = unitsOf(state, foe);
  const spots = enemies.filter((u) => u.keywords.includes('spotlight'));
  if (targetHero) {
    const attacker = findUnit(state, attackerUid)?.unit;
    if (attacker && attacker.keywords.includes('haste') && attacker.enteredTurn === state.turnNumber) {
      return `「${attacker.name}」在登场回合只能攻击单位或切换表示，不能直接攻击英雄`;
    }
    if (spots.length > 0) return '对手场上有聚光角色，不能直接攻击英雄';
    return null;
  }
  if (!targetUid) return '请选择攻击目标';
  const loc = findUnit(state, targetUid);
  if (!loc || loc.player !== foe) return '目标必须是敌方角色';
  if (spots.length > 0 && !loc.unit.keywords.includes('spotlight')) {
    return '有聚光角色时只能攻击聚光角色';
  }
  return null;
}

export function getAttackTargets(
  state: GameState,
  attackerUid: string,
): { hero: boolean; unitUids: string[]; heroBlockedBy?: 'spotlight' | 'haste' } {
  if (getAttackerError(state, attackerUid)) return { hero: false, unitUids: [] };
  const attacker = findUnit(state, attackerUid)!.unit;
  const enemy = unitsOf(state, other(state.active));
  const spots = enemy.filter((u) => u.keywords.includes('spotlight'));
  if (spots.length > 0) {
    return { hero: false, unitUids: spots.map((u) => u.uid), heroBlockedBy: 'spotlight' };
  }
  if (attacker.keywords.includes('haste') && attacker.enteredTurn === state.turnNumber) {
    return { hero: false, unitUids: enemy.map((u) => u.uid), heroBlockedBy: 'haste' };
  }
  return { hero: true, unitUids: enemy.map((u) => u.uid) };
}

function instantUsable(state: GameState, player: PlayerIndex, cardId: string): string | null {
  const p = state.players[player];
  const friendly = unitsOf(state, player);
  const enemies = unitsOf(state, other(player));
  switch (cardId) {
    case 'red_cute_declaration':
      return friendly.some((u) => u.marks < maxMarksOf(u.cardId)) ? null : '没有可以放置喝彩标记的友方角色';
    case 'red_full_cheer':
      return null;
    case 'yellow_stick_sea':
      return findEmptySlot(p) >= 0 ? null : '角色位已满，无法召唤荧光棒';
    case 'yellow_rhythm':
      return friendly.length > 0 ? null : '没有友方角色';
    case 'blue_gaze':
      return enemies.length > 0 ? null : '对手场上没有角色';
    case 'blue_silence_requiem':
      return enemies.some((u) => u.position === 'defense') ? null : '对手没有守备表示的角色';
    case 'purple_secret_deal':
      return p.aura > 1000 ? null : '气场不足（需要多于 1000 点才能支付）';
    case 'purple_twin_stand_in':
      if (friendly.length === 0) return '没有友方角色';
      return findEmptySlot(p) >= 0 ? null : '角色位已满，无法召唤替身';
    case 'purple_encore_song':
      return p.backstage.some((c) => CARD_MAP[c.cardId]?.type === 'character')
        ? null
        : '后台没有角色卡';
    case 'white_universal_cheer':
      return friendly.length > 0 ? null : '没有友方角色';
    case 'white_stage_support':
    case 'white_rehearsal':
      return null;
    case 'white_temp_sub':
      return findEmptySlot(p) >= 0 ? null : '角色位已满，无法召唤替补';
    case 'white_encore_call':
      return friendly.length > 0 ? null : '没有友方角色';
    // ── M2 新卡 ──
    case 'white_double_rehearsal':
      return null;
    case 'white_stage_rig':
      return friendly.length > 0 ? null : '没有友方角色';
    case 'red_heartbeat':
      return null;
    case 'akari_sweet_encore':
      return friendly.some((u) => u.marks >= 2)
        ? null
        : '没有带 2 枚喝彩标记的友方角色';
    case 'yellow_encore_beat':
    case 'ritsu_double_encore':
    case 'purple_curtain_swap':
      return friendly.length > 0 ? null : '没有友方角色';
    case 'ritsu_wave':
      return findEmptySlot(p) >= 0 ? null : '角色位已满，无法召唤荧光棒';
    case 'blue_cool_judgment':
      return enemies.some((u) => u.position === 'attack') ? null : '对手没有攻击表示的角色';
    case 'mio_cool_encore':
    case 'yoru_curtain_call':
      return enemies.some((u) => u.position === 'defense') ? null : '对手没有守备表示的角色';
    case 'yoru_secret_script':
      if (p.aura <= 500) return '气场不足（需要多于 500 点才能支付）';
      return p.backstage.some((c) => CARD_MAP[c.cardId]?.type !== 'character')
        ? null
        : '后台没有法术卡';
    case 'kihou_quiet_night':
      return p.deck.some((c) => {
        const d = CARD_MAP[c.cardId];
        return !!d && d.color === 'purple' && d.type === 'character';
      })
        ? null
        : '卡组中没有紫色角色卡';
    case 'kihou_fading_curtain':
      return friendly.length > 0 ? null : '没有友方角色';
    case 'kihou_light_fog':
      if (friendly.length === 0) return '没有友方角色';
      return enemies.length > 0 ? null : '对手场上没有角色';
    case 'kihou_like_smoke':
      return null;
    case 'rinne_electro_beat':
      return null;
    case 'rinne_no_homework':
      return friendly.length + enemies.length > 0 ? null : '场上没有角色';
    case 'neutral_wake_up':
      return friendly.some(
        (u) =>
          !isResting(state, u) &&
          p.deck.some((c) => {
            const d = CARD_MAP[c.cardId];
            return !!d && d.type === 'character' && d.color === u.color;
          }),
      )
        ? null
        : '没有可休止且卡组中有同色角色卡的友方角色';
    case 'neutral_clear_tea':
      return friendly.some((u) => isResting(state, u)) || enemies.some((u) => isResting(state, u))
        ? null
        : '场上没有处于休止状态的角色';
    case 'neutral_agency_leisure':
      return p.deck.some((c) => {
        const d = CARD_MAP[c.cardId];
        return !!d && d.type === 'character' && UNSETTLED_WEATHER_MEMBERS.some((n) => d.name.includes(n));
      })
        ? null
        : '卡组中没有名字带有神宫寺其方 / 天隙凛音 / 和泉渚 的角色卡';
    case 'neutral_study_practice':
      return friendly.length > 0 || p.deck.some((c) => CARD_MAP[c.cardId]?.type === 'character')
        ? null
        : '场上没有友方角色且卡组没有角色卡';
    case 'neutral_breakfast_service':
    case 'neutral_after_school':
      return null;
    case 'nagisa_thanks_day':
      return p.deck.some((c) => {
        const d = CARD_MAP[c.cardId];
        return !!d && d.type === 'character' && d.name.includes('和泉渚');
      })
        ? null
        : '卡组中没有名字带有「和泉渚」的角色卡';
    case 'nagisa_confluence':
      return p.deck.some((c) => {
        const d = CARD_MAP[c.cardId];
        return (
          !!d &&
          d.type !== 'character' &&
          (d.text.includes('喝彩标记') || d.text.includes('喝彩指示物'))
        );
      })
        ? null
        : '卡组中没有记述有「喝彩标记」或「喝彩指示物」的法术卡';
    case 'nagisa_gentle_meeting':
      return p.programs.some((c) => c !== null) ? null : '自己场上没有节目法术';
    case 'neutral_shopping_street':
      return null;
    case 'neutral_camp_breakfast': {
      const zones = [...p.deck, ...p.backstage];
      const hasChar = zones.some((c) => CARD_MAP[c.cardId]?.type === 'character');
      const hasSpell = zones.some((c) => {
        const d = CARD_MAP[c.cardId];
        return !!d && d.type !== 'character';
      });
      return hasChar && hasSpell ? null : '卡组与后台没有同时存在角色卡和法术卡';
    }
    case 'neutral_care':
      return friendly.some((u) => !isResting(state, u)) ? null : '没有不处于休止状态的友方角色';
    case 'neutral_holiday_rain': {
      const hasAny =
        p.programs.some((c) => c !== null) ||
        p.field !== null ||
        state.players[other(player)].programs.some((c) => c !== null) ||
        state.players[other(player)].field !== null;
      return hasAny ? null : '场上没有可以破坏的法术卡';
    }
    case 'mio_desire': {
      if (p.aura <= 500) return '气场不足（需要多于 500 点才能支付）';
      const hasTarget = p.deck.some((c) => {
        const d = CARD_MAP[c.cardId];
        return !!d && d.type === 'instant' && d.id !== 'mio_desire';
      });
      return hasTarget ? null : '卡组中没有「渴求」以外的即兴法术卡';
    }
    case 'mio_sunset_longing':
      return p.aura > 500 ? null : '气场不足（需要多于 500 点才能支付）';
    case 'akane_memory_moonlight':
      return discoverBlueInstantForAkanePool().length > 0 ? null : '没有可发现的即兴法术卡';
    case 'akane_old_tales_sea':
      return akaneUsedInstantCandidates(state, player).length > 0
        ? null
        : '本局对战中尚未使用过其他即兴法术';
    case 'akane_celebration_solace':
      return null;
    case 'akane_midnight_overtime': {
      if (p.aura <= 500) return '气场不足（需要多于 500 点才能支付）';
      return p.deck.some((c) => CARD_MAP[c.cardId]?.type !== 'character')
        ? null
        : '卡组中没有法术卡';
    }
    case 'neutral_song_request':
      return discoverNeutralSpellPool('neutral_song_request').length > 0
        ? null
        : '没有可发现的中立通用法术卡';
    case 'neutral_star_chorus':
      return friendly.length > 0 ? null : '己方场上没有角色';
    // ── 新扩中立解牌与四色即兴法术施放校验 ──
    case 'neutral_retire_order':
    case 'neutral_temp_exit':
      return friendly.length + enemies.length > 0 ? null : '场上没有角色';
    case 'red_baton_touch': {
      if (!friendly.some((u) => u.marks > 0)) return '己方场上没有带喝彩标记的角色';
      return friendly.some((u) => u.marks < maxMarksOf(u.cardId)) ? null : '没有可接收喝彩标记的友方角色';
    }
    case 'red_counter_bloom':
      return friendly.length > 0 ? null : '己方场上没有角色';
    case 'yellow_temp_troupe':
      return findEmptySlot(p) >= 0 ? null : '角色位已满，无法召唤临时单位';
    case 'purple_backstage_offer':
      return p.backstage.length > 0 ? null : '你的后台没有卡牌';
    case 'purple_stage_burial':
      return p.deck.some((c) => CARD_MAP[c.cardId]?.type === 'character')
        ? null
        : '卡组中没有角色卡';
    case 'purple_revive_encore':
      if (findEmptySlot(p) < 0) return '己方场上没有空的角色位';
      if (p.aura <= 500) return '气场不足（需要多于 500 点才能支付 500 点代价）';
      return p.backstage.some((c) => CARD_MAP[c.cardId]?.type === 'character' && !CARD_MAP[c.cardId]?.key)
        ? null
        : '后台中没有非 KEY 的角色卡';
    case 'yellow_sr_sac_heal':
    case 'yellow_sr_sac_def':
      return friendly.length > 0 ? null : '己方场上没有可送入后台的角色';
    case 'neutral_grant_clearflow':
      return friendly.length + enemies.length > 0 ? null : '场上没有角色';
    case 'neutral_destroy_max_atk':
    case 'neutral_destroy_min_atk':
      return enemies.length > 0 ? null : '对方场上没有角色';
    default:
      return null;
  }
}

export function getSpellCastError(
  state: GameState,
  handUid: string,
  slot?: number,
): string | null {
  const base = baseActionError(state);
  if (base) return base;
  const p = state.players[state.active];
  const card = p.hand.find((c) => c.uid === handUid);
  if (!card) return '手牌中没有这张卡';
  const def = CARD_MAP[card.cardId];
  if (!def) return '未知卡牌';
  if (def.type === 'character') return '角色卡需要通过登场使用';

  if (def.type === 'program') {
    if (slot === undefined) {
      return p.programs.some((s) => s === null)
      ? null
      : `法术位已满（${PROGRAM_SLOTS} 格），无法施放节目`;
    }
    if (!Number.isInteger(slot) || slot < 0 || slot >= PROGRAM_SLOTS) return '无效的法术位';
    if (p.programs[slot] !== null) return '该法术位已经被占用';
    return null;
  }
  if (def.type === 'field') return null;
  return instantUsable(state, state.active, def.id);
}

export function getHeroSkillError(state: GameState): string | null {
  const base = baseActionError(state);
  if (base) return base;
  const p = state.players[state.active];
  const hero = HERO_MAP[p.heroId];
  if (hero?.passiveSkill) return `「${hero.skillName}」是被动技能，会在你的回合结束时自动发动`;
  if (p.heroSkillUsed) return '本回合的英雄技能已经使用过了';
  switch (p.heroId) {
    case 'hero_nagisa':
      return unitsOf(state, state.active).some((u) => u.marks >= 1)
        ? null
        : '没有带喝彩标记的友方角色';
    case 'hero_mio':
      return p.deck.length > 0 || p.hand.length > 0 ? null : '曲库与手牌均为空，无法发动「月下低语」';
    case 'hero_kihou':
      return null;
    case 'hero_akane':
      return unitsOf(state, state.active).length > 0 ? null : '没有友方角色';
    default:
      return '未知英雄技能';
  }
}

export function getEndTurnError(state: GameState): string | null {
  return baseActionError(state);
}

// ────────────────────────── 行动：常规登场 ──────────────────────────

function handleSummon(state: GameState, action: Extract<GameAction, { type: 'SUMMON' }>): string | null {
  const relayUids = action.relayUids ?? [];
  const relayCheerSubs = action.relayCheerSubs ?? 0;
  const err = getSummonError(state, action.handUid, action.slot, action.position, relayUids, relayCheerSubs);
  if (err) return err;

  const active = state.active;
  const p = state.players[active];
  const card = p.hand.find((c) => c.uid === action.handUid)!;
  const def = CARD_MAP[card.cardId]!;

  p.hand = p.hand.filter((c) => c.uid !== card.uid);
  if (p.normalSummonUsed && (p.extraSummonsLeft ?? 0) > 0) {
    p.extraSummonsLeft = Math.max(0, (p.extraSummonsLeft ?? 0) - 1);
    p.extraSummonsUsed = (p.extraSummonsUsed ?? 0) + 1;
    addLog(state, `额外登场：本回合已额外登场 ${p.extraSummonsUsed} 次`, 'system');
  }
  p.normalSummonUsed = true;
  p.cardsPlayedThisTurn = (p.cardsPlayedThisTurn ?? 0) + 1;

  // 水下舞台：先消耗喝彩标记 / 喝彩指示物（可优先用即将交接角色身上的标记），再进行角色交接
  if (relayCheerSubs > 0) {
    const used = consumeCheerTokens(state, active, relayCheerSubs * 2, relayUids);
    addLog(
      state,
      `交接：以 ${relayCheerSubs * 2} 枚喝彩素材（喝彩标记 ${used.marks} / 喝彩指示物 ${used.counters}）代替 ${relayCheerSubs} 份交接素材`,
      'system',
    );
  }

  // 交接：送入后台（非破坏，不触发谢幕）
  for (const ruid of relayUids) {
    const loc = findUnit(state, ruid);
    if (!loc || loc.player !== active) continue;
    const released = loc.unit;
    p.units[loc.slot] = null;
    if (released.isToken) {
      addLog(state, `交接：「${released.name}」Token 退场`, 'system');
    } else {
      p.backstage.push({ uid: released.uid, cardId: released.cardId, owner: active });
      addLog(state, `交接：「${released.name}」送入后台（非破坏）`, 'system');
    }
  }

  const unit = makeUnitFromDef(def.id, active, card.uid, {
    enteredTurn: state.turnNumber,
    position: action.position,
    baseAtk: (def.atk ?? 0) + (card.bonusAtk ?? 0),
    baseDef: (def.def ?? 0) + (card.bonusDef ?? 0),
    keywords: Array.from(new Set([...(def.keywords ?? []), ...(card.grantKeywords ?? [])])),
  });
  p.units[action.slot] = unit;
  refreshFogStats(state);
  addLog(
    state,
    `「${nameOf(state, active)}」常规登场「${unit.name}」（${positionLabel(unit.position)}）`,
    'effect',
  );

  triggerFieldOnDefenseEnter(state, active);
  if (state.phase === 'ended') return null;
  const isRelaySummon = (def.relay ?? 0) > 0 || relayUids.length > 0 || relayCheerSubs > 0;
  if (isRelaySummon) {
    if ((p.relaysThisTurn ?? 0) === 0 && p.programs.some((c) => c?.cardId === 'purple_relay_echo')) {
      p.extraSummonsLeft = (p.extraSummonsLeft ?? 0) + 1;
      addLog(
        state,
        `节目「交接回响」：本回合第一次交接，本回合额外获得 1 次召唤角色的机会（当前剩余额外登场 ${p.extraSummonsLeft} 次）`,
        'effect',
      );
    }
    p.relaysThisTurn = (p.relaysThisTurn ?? 0) + 1;
  }
  triggerOnPlay(state, unit);
  return null;
}

// ────────────────────────── 效果：登场 / 谢幕 ──────────────────────────

function setTargetPending(
  state: GameState,
  player: PlayerIndex,
  prompt: string,
  candidates: string[],
  meta: PendingChoice['meta'],
): void {
  if (candidates.length === 0) return;
  state.pending = {
    kind: 'select_target',
    player,
    prompt,
    candidates,
    meta,
  };
}

/** 「试唱-月城澪」：登场与谢幕时随机从卡池将 1 张苍色角色卡加入手牌（随机生成，不消耗牌库，走 KEY 登场限制之外的正常入队上限规则） */
function grantRandomBlueCharToHand(state: GameState, owner: PlayerIndex, label: string): void {
  if (isEnded(state)) return;
  const pool = Object.values(CARD_MAP).filter((c) => c.color === 'blue' && c.type === 'character');
  if (pool.length === 0) return;
  const idx = Math.floor(rand(state) * pool.length);
  const picked = pool[idx];
  addCardToHand(state, owner, { uid: `c${state.nextUid++}`, cardId: picked.id, owner });
  addLog(state, `${label}：随机将 1 张苍色角色卡「${picked.name}」加入手牌`, 'effect');
}

function triggerOnPlay(state: GameState, unit: Unit): void {
  if (state.phase !== 'playing') return;
  const owner = unit.owner;
  const opponent = other(owner);
  const p = state.players[owner];

  switch (unit.cardId) {
    case 'mio_trial_song': {
      grantRandomBlueCharToHand(state, owner, '「试唱-月城澪」登场');
      break;
    }
    case 'yellow_overlimit_rei': {
      addLog(state, '「超限鼓手·烈」：登场代价，己方偶像失去 800 点气场', 'effect');
      loseAura(state, owner, 800, '「超限鼓手·烈」的登场代价');
      break;
    }
    case 'yellow_flash_star': {
      unit.tempLeaveAt = state.turnNumber;
      addLog(state, '「一瞬巨星·烁」：闪耀仅此一曲——你的回合结束时将退场送入后台', 'effect');
      break;
    }
    case 'yellow_overdrive_queen': {
      if (findEmptySlot(p) < 0) break;
      const t = summonToken(state, owner, 'token_sub', {
        atk: 500,
        def: 800,
        name: '伴舞替身',
        keywords: ['spotlight'],
        text: '临时单位：聚光。在你的下个回合结束时退场消失（非破坏）。',
      });
      if (t) {
        t.tempLeaveAt = state.turnNumber + 2;
        addLog(state, '「超频主唱·煌」：临时单位「伴舞替身」登场助阵（下次你的回合结束时退场）', 'effect');
      }
      break;
    }
    case 'purple_archivist_mei': {
      const unitsInBack = p.backstage.length;
      // 每 3 张后台卡 1 档，最多 3 档（按最多 9 张后台卡计），封顶 +900/+900，与卡面文案一致
      const steps = Math.min(3, Math.floor(unitsInBack / 3));
      const bonus = steps * 300;
      if (bonus > 0) {
        grantUnitStats(state, unit, bonus, bonus);
        addLog(state, `「档案管理员·寐」：后台共 ${unitsInBack} 张卡，舞台能力与舞台经验永久 +${bonus}/+${bonus}`, 'effect');
      } else {
        addLog(state, `「档案管理员·寐」：后台仅 ${unitsInBack} 张卡（不足 3 张），未获得数值加成`, 'effect');
      }
      break;
    }
    case 'red_sweet_singer': {
      const ids = unitsOf(state, owner)
        .filter((u) => u.marks < maxMarksOf(u.cardId))
        .map((u) => u.uid);
      setTargetPending(state, owner, '甜心主唱·心：选择要放置喝彩标记的友方角色', ids, {
        op: 'add_mark',
      });
      break;
    }
    case 'nagisa_cook': {
      openCookChoice(state, owner, unit.uid, 2);
      break;
    }
    case 'yellow_stage_manager_yuzu': {
      summonToken(state, owner, 'token_stick');
      break;
    }
    case 'red_center_sayo': {
      const others = unitsOf(state, owner).filter((u) => u.uid !== unit.uid && u.marks < maxMarksOf(u.cardId));
      if (others.length > 0) {
        for (const u of others) addMarkToUnit(state, owner, u);
        addLog(
          state,
          `「闪耀 Center·小夜」：为其他友方角色放置喝彩标记（${others.map((u) => `「${u.name}」`).join('、')}）`,
          'effect',
        );
      }
      break;
    }
    case 'purple_weird_actor_sho': {
      const spells = p.backstage.filter((c) => CARD_MAP[c.cardId]?.type !== 'character');
      if (spells.length > 0) {
        const idx = Math.floor(rand(state) * spells.length);
        const [card] = spells.splice(idx, 1);
        const bsIdx = p.backstage.findIndex((c) => c.uid === card.uid);
        if (bsIdx >= 0) p.backstage.splice(bsIdx, 1);
        addCardToHand(state, owner, card);
        addLog(state, `「怪演·宵」：从后台随机将 1 张法术卡加入手牌`, 'effect');
      }
      break;
    }
    case 'purple_finale_witch': {
      const foes = unitsOf(state, opponent);
      if (foes.length === 0) break;
      let topAtk = foes[0];
      let topDef = foes[0];
      for (const u of foes) {
        if (atkOf(u) > atkOf(topAtk)) topAtk = u;
        if (defOf(u) > defOf(topDef)) topDef = u;
      }
      const targets = topAtk.uid === topDef.uid ? [topAtk] : [topAtk, topDef];
      addLog(
        state,
        `「终幕魔女」登场：锁定舞台能力最高「${topAtk.name}」与舞台经验最高「${topDef.name}」，直接破坏`,
        'effect',
      );
      destroyUnits(state, targets, 'effect');
      break;
    }
    case 'white_guest_star': {
      const ids = unitsOf(state, owner)
        .filter((u) => u.uid !== unit.uid)
        .map((u) => u.uid);
      setTargetPending(
        state,
        owner,
        '客串嘉宾：选择本回合舞台能力 +500 的其他友方角色',
        ids,
        { op: 'temp_atk', value: 500 },
      );
      break;
    }
    // ── M2 新卡：登场效果 ──
    case 'white_light_crew': {
      if (unit.position === 'defense') {
        addLog(state, `「灯光组·萤」：以守备表示登场，抽 1 张牌`, 'effect');
        drawOne(state, owner);
      }
      break;
    }
    case 'white_mc_chan': {
      addLog(state, `「串场 MC·小满」：抽 1 张牌`, 'effect');
      drawOne(state, owner);
      break;
    }
    case 'red_cheer_squad': {
      if (unitsOf(state, owner).some((u) => u.marks >= 1)) {
        addLog(state, `「应援团·咲」：场上有带喝彩标记的角色，抽 1 张牌`, 'effect');
        drawOne(state, owner);
      }
      break;
    }
    case 'akari_solo_spotlight': {
      addMarkToUnit(state, owner, unit);
      addLog(
        state,
        `「灯·聚光独唱」：给自己放置 1 枚喝彩标记（${unit.marks}/${maxMarksOf(unit.cardId)}）`,
        'effect',
      );
      break;
    }
    case 'akari_first_live': {
      if (unitsOf(state, owner).some((u) => u.marks >= 1)) {
        healHero(state, owner, 1000, '「灯·最初的舞台」');
      }
      break;
    }
    case 'yellow_step_dancer': {
      const othersAttacked = unitsOf(state, owner).some(
        (u) => u.uid !== unit.uid && u.attacksUsed > 0,
      );
      if (othersAttacked) {
        addLog(state, `「跃动舞者·小步」：本回合有其他角色攻击过，抽 1 张牌`, 'effect');
        drawOne(state, owner);
      }
      break;
    }
    case 'ritsu_opening_dance': {
      summonToken(state, owner, 'token_stick');
      break;
    }
    case 'blue_accompanist_shiori': {
      const hasOtherDefense = unitsOf(state, owner).some(
        (u) => u.uid !== unit.uid && u.position === 'defense',
      );
      if (hasOtherDefense) {
        addLog(state, `「伴奏者·诗织」：控制其他守备表示角色，抽 1 张牌`, 'effect');
        drawOne(state, owner);
      }
      break;
    }
    case 'mio_tuning_fork': {
      openPickTop2(
        state,
        owner,
        '澪·音叉：选择 1 张加入手牌，另 1 张置于牌库底',
        '「澪·音叉」',
      );
      break;
    }
    case 'mio_keyboard_duo': {
      const hasOtherDefense = unitsOf(state, owner).some(
        (u) => u.uid !== unit.uid && u.position === 'defense',
      );
      if (hasOtherDefense) {
        grantUnitStats(state, unit, 0, 1000, { temp: true });
        addLog(state, `「澪·双人键盘」：控制其他守备表示角色，本回合舞台经验 +1000`, 'effect');
      }
      break;
    }
    case 'purple_standin_shizuku': {
      if (p.backstage.length > 0) {
        addLog(state, `「替角·雫」：后台有卡，抽 1 张牌`, 'effect');
        drawOne(state, owner);
      }
      break;
    }
    case 'yoru_masked_act': {
      if (p.backstage.length > 0) {
        const idx = Math.floor(rand(state) * p.backstage.length);
        const [card] = p.backstage.splice(idx, 1);
        addCardToHand(state, owner, card);
        addLog(state, `「夜·假面怪演」：从后台随机将 1 张卡加入手牌`, 'effect');
      }
      break;
    }
    // ── 神宫寺其方专属角色登场效果 ──
    case 'kihou_fog_moon': {
      const candidates = [...p.deck, ...p.backstage]
        .filter((c) => (CARD_MAP[c.cardId]?.text ?? '').includes('雾气指示物'))
        .map((c) => c.uid);
      if (candidates.length > 0) {
        state.pending = {
          kind: 'select_fog_card',
          player: owner,
          prompt: '雾月-神宫寺其方：从卡组或后台选择 1 张记述有「雾气指示物」的卡加入手牌',
          candidates,
        };
      } else {
        addLog(state, `「雾月-神宫寺其方」：卡组与后台没有记述有「雾气指示物」的卡`, 'system');
      }
      break;
    }
    case 'kihou_sakura_path': {
      addFog(state, opponent, 1, '「樱途之上-神宫寺其方」登场');
      break;
    }
    // ── 天隙凛音专属角色登场效果 ──
    case 'rinne_storm_thunder': {
      const all = [...unitsOf(state, owner), ...unitsOf(state, opponent)];
      const rested: string[] = [];
      for (const u of all) {
        if (isResting(state, u)) continue;
        u.disabledUntilTurn = Math.max(u.disabledUntilTurn, state.turnNumber + 2);
        rested.push(`「${u.name}」`);
      }
      addLog(
        state,
        rested.length > 0
          ? `「暴雨狂雷-天隙凛音」：${rested.join('、')} 进入休止状态（直到你的下回合开始）`
          : `「暴雨狂雷-天隙凛音」：场上没有不处于休止状态的角色`,
        'effect',
      );
      break;
    }
    case 'rinne_swift_thunder': {
      resolveSwiftThunderDraw(state, owner, '「迅雷疾行-天隙凛音」登场');
      break;
    }
    // ── 月城澪专属角色登场效果 ──
    case 'mio_lake_fairy': {
      const opened = openDiscoverBlueSpell(state, owner, '湖中仙女-月城澪');
      if (!opened) addLog(state, `「湖中仙女-月城澪」：没有可发现的蓝色法术卡`, 'system');
      break;
    }
    case 'mio_moon_shadow': {
      openMoonShadowPay(state, owner, unit.uid, '对影邀月-月城澪');
      break;
    }
    case 'akane_opening_curtain': {
      refreshAkaneOpeningBonus(state);
      const bonus = unit.kaikaBonus ?? 0;
      addLog(
        state,
        bonus > 0
          ? `「开幕曲-桐生茜」：后台中卡名不同的法术使其获得 +${bonus} 舞台能力和舞台经验（当前 ${atkOf(unit)}/${defOf(unit)}）`
          : `「开幕曲-桐生茜」：后台暂无可计数的法术，未获得加成`,
        'effect',
      );
      break;
    }
    case 'mio_moon_wave': {
      const progs = p.programs.filter((c): c is CardInstance => c !== null);
      const cost = progs.length * 100;
      if (cost > 0 && p.aura <= cost) {
        addLog(
          state,
          `「月浪-月城澪」：气场不足（需要多于 ${cost} 点才能支付），未能添加潮汐指示物`,
          'system',
        );
        break;
      }
      if (cost > 0) loseAura(state, owner, cost, `「月浪-月城澪」登场支付 ${cost} 点气场`);
      if (isEnded(state)) break;
      if (progs.length === 0) {
        addLog(state, `「月浪-月城澪」：己方场上没有节目法术`, 'system');
        break;
      }
      for (const prog of progs) prog.tideCounters = (prog.tideCounters ?? 0) + 1;
      addLog(
        state,
        `「月浪-月城澪」：支付 ${cost} 点气场，为己方场上 ${progs.length} 个节目法术各添加 1 个潮汐指示物`,
        'effect',
      );
      break;
    }
    case 'neutral_lighting_director': {
      const ids = unitsOf(state, owner)
        .filter((u) => u.uid !== unit.uid)
        .map((u) => u.uid);
      setTargetPending(
        state,
        owner,
        '灯光总监·澈：选择 1 个其他友方角色，本回合其舞台能力 +500 并可额外攻击 1 次',
        ids,
        { op: 'temp_atk_extra', value: 500 },
      );
      break;
    }
    case 'neutral_chief_director': {
      const candidates = p.deck
        .filter((c) => {
          const d = CARD_MAP[c.cardId];
          return !!d && (d.type === 'program' || d.type === 'field');
        })
        .map((c) => c.uid);
      if (candidates.length > 0) {
        state.pending = {
          kind: 'select_deck',
          player: owner,
          prompt: '总导演·昴：从卡组选择 1 张节目或场地法术卡加入手牌',
          candidates,
          meta: { searchProgramOrField: true, sourceName: '总导演·昴' },
        };
      } else {
        addLog(state, `「总导演·昴」：卡组中没有节目或场地法术卡`, 'system');
      }
      break;
    }
    case 'neutral_star_legend_ling': {
      const critical = isCriticalAura(p.aura, MAX_AURA);
      const amount = critical ? 2000 : 1000;
      if (critical) {
        addLog(
          state,
          `「星见传说·翎」：垂危生效（己方气场 ${p.aura} ＜ 上限的一半 ${MAX_AURA / 2}），追加为回复 2000 / 减少 2000`,
          'effect',
        );
      }
      addAuraUncapped(state, owner, amount, '「星见传说·翎」');
      if (isEnded(state)) break;
      loseAura(state, opponent, amount, '「星见传说·翎」');
      break;
    }
    case 'neutral_keyboard_seiwa': {
      if (p.hand.length < 3) {
        addLog(state, `「键盘手·青禾」：登场时手牌少于 3 张（当前 ${p.hand.length} 张），抽 1 张牌`, 'effect');
        drawOne(state, owner);
      }
      break;
    }
    case 'neutral_chorus_mentor': {
      const ids = unitsOf(state, owner)
        .filter((u) => u.uid !== unit.uid && u.marks < maxMarksOf(u.cardId))
        .map((u) => u.uid);
      setTargetPending(
        state,
        owner,
        '和声指导·书琴：选择要放置 1 枚喝彩标记的其他友方角色',
        ids,
        { op: 'add_mark' },
      );
      break;
    }
    case 'neutral_star_conductor': {
      const others = unitsOf(state, owner).filter((u) => u.uid !== unit.uid);
      let added = 0;
      for (const u of others) added += addMarkToUnit(state, owner, u, 1);
      addLog(
        state,
        added > 0
          ? `「星见指挥·朔」：指挥开演，为其他友方角色共放置 ${added} 枚喝彩标记`
          : `「星见指挥·朔」登场：场上没有可放置喝彩标记的其他友方角色`,
        'effect',
      );
      break;
    }
    default:
      break;
  }
}

function triggerDeath(state: GameState, unit: Unit): void {
  if (state.phase === 'ended') return;
  switch (unit.cardId) {
    case 'mio_trial_song': {
      grantRandomBlueCharToHand(state, unit.owner, '「试唱-月城澪」谢幕');
      break;
    }
    case 'blue_harmony_cheng':
      addLog(state, `「和声·澄」谢幕：抽 1 张牌`, 'effect');
      drawOne(state, unit.owner);
      break;
    case 'blue_bass_na':
      healHero(state, unit.owner, 1000, '「镇场贝斯·凪」谢幕');
      break;
    case 'kihou_i_gaze': {
      const opponent = other(unit.owner);
      addFog(state, opponent, 1, '「我望我-神宫寺其方」谢幕');
      if (isEnded(state)) break;
      const layers = state.players[opponent].fog;
      addAuraUncapped(state, unit.owner, layers * 500, '「我望我-神宫寺其方」谢幕');
      break;
    }
    case 'kihou_sakura_path':
      addFog(state, other(unit.owner), 1, '「樱途之上-神宫寺其方」谢幕');
      break;
    case 'rinne_swift_thunder':
      resolveSwiftThunderDraw(state, unit.owner, '「迅雷疾行-天隙凛音」谢幕');
      break;
    case 'akane_early_bus': {
      const p = state.players[unit.owner];
      const selfName = CARD_MAP[unit.cardId]?.name ?? '';
      const cands = p.deck.filter((c) => {
        const d = CARD_MAP[c.cardId];
        return !!d && d.type === 'character' && d.name.includes('桐生茜') && d.name !== selfName;
      });
      if (cands.length > 0) {
        const pick = cands[Math.floor(rand(state) * cands.length)];
        const di = p.deck.findIndex((c) => c.uid === pick.uid);
        if (di >= 0) p.deck.splice(di, 1);
        addLog(
          state,
          `「赶早班-桐生茜」谢幕：随机将「${CARD_MAP[pick.cardId]?.name ?? '角色卡'}」加入手牌`,
          'effect',
        );
        addCardToHand(state, unit.owner, pick);
      } else {
        addLog(state, `「赶早班-桐生茜」谢幕：卡组中没有其他名字带有「桐生茜」的角色卡`, 'system');
      }
      break;
    }
    case 'neutral_stagehand_trainee': {
      healHero(state, unit.owner, 500, '「场务学徒·小栗」谢幕');
      break;
    }
    case 'neutral_stage_foreman': {
      const token = summonToken(state, unit.owner, 'token_sub', {
        keywords: ['spotlight'],
        text: '聚光。由场务主任调度的替补，守备表示登场。',
      });
      if (token) {
        addLog(state, `「场务主任·铁也」谢幕：立即调度 1 个带「聚光」的替补顶上（${atkOf(token)}/${defOf(token)}）`, 'effect');
      } else {
        addLog(state, `「场务主任·铁也」谢幕：角色位已满，未能召唤替补`, 'system');
      }
      break;
    }
    default:
      break;
  }
}

function destroyUnits(state: GameState, units: Unit[], reason: 'battle' | 'effect'): void {
  const removed: Unit[] = [];
  for (const target of units) {
    const loc = findUnit(state, target.uid);
    if (!loc) continue;
    const p = state.players[loc.player];
    p.units[loc.slot] = null;
    removed.push(loc.unit);
    if (loc.unit.isToken) {
      addLog(state, `「${loc.unit.name}」Token 离场消失`, 'system');
    } else {
      p.backstage.push({ uid: loc.unit.uid, cardId: loc.unit.cardId, owner: loc.player });
      addLog(
        state,
        `「${loc.unit.name}」被${reason === 'battle' ? '战斗' : '效果'}破坏，送入后台`,
        'system',
      );
    }
  }
  const ordered = [...removed].sort((a, b) => {
    const av = a.owner === state.active ? 0 : 1;
    const bv = b.owner === state.active ? 0 : 1;
    return av - bv;
  });
  for (const unit of ordered) {
    if (unit.isToken) continue;
    if (state.phase === 'ended') break;
    triggerDeath(state, unit);
  }
}

/**
 * 关键词「快闪」：离场（非破坏，不触发谢幕）。
 * - 攻击一次后离场（攻击结算完毕后立即触发）；
 * - 或登场的下个我方回合结束时离场（在该回合结束时的效果全部结算之后触发）。
 * Token 直接消失；其他角色卡送入后台。
 */
function leaveFieldByFlash(state: GameState, unit: Unit, when: 'attack' | 'endTurn'): void {
  const loc = findUnit(state, unit.uid);
  if (!loc) return;
  const p = state.players[loc.player];
  p.units[loc.slot] = null;
  const timing = when === 'attack' ? '攻击后' : '下个我方回合结束时';
  if (loc.unit.isToken) {
    addLog(state, `「${loc.unit.name}」快闪：${timing}离场消失`, 'effect');
  } else {
    p.backstage.push({ uid: loc.unit.uid, cardId: loc.unit.cardId, owner: loc.player });
    addLog(state, `「${loc.unit.name}」快闪：${timing}离场，送入后台（非破坏）`, 'effect');
  }
}

/** 快闪：攻击结算后检查攻击者是否仍在场，若在则离场 */
function triggerFlashAfterAttack(state: GameState, attacker: Unit): void {
  if (isEnded(state)) return;
  const loc = findUnit(state, attacker.uid);
  if (!loc || !loc.unit.keywords.includes('flash')) return;
  leaveFieldByFlash(state, loc.unit, 'attack');
}

/**
 * 快闪：己方回合结束时，离场本回合之前登场的快闪单位。
 * 用 enteredTurn !== turnNumber 判定「登场的下个我方回合结束时」：
 * 登场当回合结束时 enteredTurn 与当前回合相同 → 留场；到下一个己方回合结束时才离场。
 */
function triggerFlashEndTurn(state: GameState, player: PlayerIndex): void {
  if (isEnded(state)) return;
  const p = state.players[player];
  const outgoing = p.units.filter(
    (u): u is Unit => !!u && u.keywords.includes('flash') && u.enteredTurn !== state.turnNumber,
  );
  for (const unit of outgoing) {
    if (isEnded(state)) return;
    leaveFieldByFlash(state, unit, 'endTurn');
  }
}

// ────────────────────────── 行动：表示形式 / 攻击 ──────────────────────────

// ────────────────────────── 月城澪 / 潮汐 / 发现 / 垂危辅助 ──────────────────────────

/** 「旧事与海风」发现候选：本局对战中该玩家使用过的其他即兴法术（按卡牌去重，排除自身） */
function akaneUsedInstantCandidates(state: GameState, player: PlayerIndex): string[] {
  const used = state.players[player].usedInstantIds ?? [];
  const out: string[] = [];
  for (const id of used) {
    if (id === 'akane_old_tales_sea') continue;
    const d = CARD_MAP[id];
    if (!d || d.type !== 'instant') continue;
    if (!out.includes(id)) out.push(id);
  }
  return out;
}

/** 「回忆的月光」/「旧事与海风」的发现：从指定牌池随机展示最多 3 张不同卡牌，选 1 张加入手牌（不取自卡组） */
function openDiscoverAkane(
  state: GameState,
  player: PlayerIndex,
  pool: 'akaneBlueInstant' | 'akaneUsedInstant',
  sourceName: string,
): boolean {
  const defs =
    pool === 'akaneBlueInstant'
      ? discoverBlueInstantForAkanePool()
      : akaneUsedInstantCandidates(state, player)
          .map((id) => CARD_MAP[id])
          .filter((d): d is CardDef => !!d);
  if (defs.length === 0) return false;
  const remaining = [...defs];
  const picks: CardDef[] = [];
  while (picks.length < 3 && remaining.length > 0) {
    const idx = Math.floor(rand(state) * remaining.length);
    picks.push(remaining.splice(idx, 1)[0]);
  }
  state.pending = {
    kind: 'discover',
    player,
    prompt:
      pool === 'akaneBlueInstant'
        ? `${sourceName}：发现 1 张来自苍色通用或其他苍系角色的即兴法术（三选一）`
        : `${sourceName}：发现 1 张本局对战中你使用过的其他即兴法术（三选一）`,
    candidates: picks.map((c) => c.id),
    meta: {
      sourceName,
      discoverPool: pool,
      ...(pool === 'akaneBlueInstant' ? { shuffleCopies: 4 } : { spreadCopies: true }),
    },
  };
  return true;
}

/** 发现（「湖中仙女-月城澪」）：从任意蓝色法术池随机展示最多 3 张不同卡牌，选 1 张加入手牌（不取自卡组） */
function openDiscoverBlueSpell(state: GameState, player: PlayerIndex, sourceName: string): boolean {
  const remaining = [...discoverBlueSpellPool()];
  if (remaining.length === 0) return false;
  const picks: CardDef[] = [];
  while (picks.length < 3 && remaining.length > 0) {
    const idx = Math.floor(rand(state) * remaining.length);
    picks.push(remaining.splice(idx, 1)[0]);
  }
  state.pending = {
    kind: 'discover',
    player,
    prompt: `${sourceName}：发现 1 张任意蓝色法术卡（三选一）`,
    candidates: picks.map((c) => c.id),
    meta: { sourceName },
  };
  return true;
}

/** 发现（「现场点歌」）：从「中立通用法术」牌池随机展示最多 3 张不同卡牌，选 1 张加入手牌（不取自卡组） */
function openDiscoverNeutralSpell(state: GameState, player: PlayerIndex, sourceName: string): boolean {
  const remaining = discoverNeutralSpellPool('neutral_song_request');
  if (remaining.length === 0) return false;
  const picks: CardDef[] = [];
  while (picks.length < 3 && remaining.length > 0) {
    const idx = Math.floor(rand(state) * remaining.length);
    picks.push(remaining.splice(idx, 1)[0]);
  }
  state.pending = {
    kind: 'discover',
    player,
    prompt: `${sourceName}：发现 1 张中立通用法术卡（三选一）`,
    candidates: picks.map((c) => c.id),
    meta: { sourceName, discoverPool: 'neutralSpell' },
  };
  return true;
}

/** 潮汐指示物为己方偶像恢复气场时：己方场上的「月浪-月城澪」获得等量舞台能力 / 舞台经验 */
function triggerMoonWaveTideGain(state: GameState, player: PlayerIndex, gained: number): void {
  if (gained <= 0 || isEnded(state)) return;
  for (const u of unitsOf(state, player)) {
    if (u.cardId !== 'mio_moon_wave') continue;
    grantUnitStats(state, u, gained, gained);
    addLog(
      state,
      `「${u.name}」：潮汐指示物为己方回复 ${gained} 点气场，获得 +${gained}/+${gained}（当前 ${atkOf(u)}/${defOf(u)}）`,
      'effect',
    );
  }
}

/** 回合开始时的潮汐指示物回复：每个持有潮汐指示物的节目法术分别恢复「计数 × 100」点气场（不超过上限） */
function triggerTideCounters(state: GameState, player: PlayerIndex): void {
  const p = state.players[player];
  for (const prog of p.programs) {
    if (!prog || isEnded(state)) continue;
    const count = prog.tideCounters ?? 0;
    if (count <= 0) continue;
    const nm = CARD_MAP[prog.cardId]?.name ?? '节目';
    const before = p.aura;
    healHero(state, player, count * 100, `节目「${nm}」的潮汐指示物`);
    const gained = p.aura - before;
    if (gained > 0) triggerMoonWaveTideGain(state, player, gained);
  }
}

/** 「对影邀月-月城澪」：选择 100～600 六档中当前可支付（气场多于该数值）的档位 */
function openMoonShadowPay(state: GameState, player: PlayerIndex, unitUid: string, sourceName: string): void {
  const p = state.players[player];
  const candidates = ['100', '200', '300', '400', '500', '600'].filter((v) => p.aura > Number(v));
  if (candidates.length === 0) {
    addLog(state, `「${sourceName}」：气场不足（至少需要多于 100 点才能支付），无法选择支付档位`, 'system');
    return;
  }
  state.pending = {
    kind: 'select_pay_tier',
    player,
    prompt: `「${sourceName}」：选择要支付的档位（100～600 点气场）`,
    candidates,
    meta: { sourceName, sourceUid: unitUid },
  };
}

/** 「深海鱼宫-月城澪」：本回合下次使用即兴法术时，支付队列中指定气场并将其 1 张复制加入手牌 */
function triggerInstantCopyQueue(state: GameState, player: PlayerIndex, castCard: CardInstance): void {
  if (isEnded(state)) return;
  const p = state.players[player];
  const queue = p.instantCopyQueue ?? [];
  if (queue.length === 0) return;
  const cost = queue[0];
  p.instantCopyQueue = queue.slice(1);
  const nm = CARD_MAP[castCard.cardId]?.name ?? '法术';
  if (p.aura <= cost) {
    addLog(
      state,
      `「深海鱼宫-月城澪」：气场不足（需要多于 ${cost} 点才能支付），未能复制「${nm}」`,
      'system',
    );
    return;
  }
  loseAura(state, player, cost, `「深海鱼宫-月城澪」支付 ${cost} 点气场`);
  if (isEnded(state)) return;
  const copy: CardInstance = { uid: `c${state.nextUid++}`, cardId: castCard.cardId, owner: player };
  addCardToHand(state, player, copy);
  addLog(
    state,
    `「深海鱼宫-月城澪」：支付 ${cost} 点气场，将「${nm}」的 1 张复制加入手牌`,
    'effect',
  );
}

function handleChangePosition(
  state: GameState,
  action: Extract<GameAction, { type: 'CHANGE_POSITION' }>,
): string | null {
  const err = getChangePositionError(state, action.unitUid);
  if (err) return err;
  const loc = findUnit(state, action.unitUid)!;
  const unit = loc.unit;
  unit.position = unit.position === 'attack' ? 'defense' : 'attack';
  unit.positionChanged = true;
  addLog(
    state,
    `「${nameOf(state, state.active)}」将「${unit.name}」切换为${positionLabel(unit.position)}`,
    'effect',
  );
  return null;
}

function handleDeclareAttack(
  state: GameState,
  action: Extract<GameAction, { type: 'DECLARE_ATTACK' }>,
): string | null {
  const err =
    getAttackerError(state, action.attackerUid) ??
    getAttackTargetError(state, action.attackerUid, action.targetUid, action.targetHero);
  if (err) return err;

  const active = state.active;
  const foe = other(active);
  const attackerLoc = findUnit(state, action.attackerUid)!;
  const attacker = attackerLoc.unit;

  const otherAttacked = unitsOf(state, active).some(
    (u) => u.uid !== attacker.uid && u.attacksUsed > 0,
  );
  attacker.attacksUsed += 1;

  // 活力舞者·葵：本回合有其他角色已攻击过 → 本卡本回合舞台能力 +500
  if (attacker.cardId === 'yellow_dancer_aoi' && otherAttacked) {
    grantUnitStats(state, attacker, 500, 0, { temp: true });
    addLog(state, `「活力舞者·葵」：连击生效，本回合舞台能力 +500`, 'effect');
  }

  triggerFieldOnAttack(state, active);
  if (state.phase === 'ended') return null;

  if (attacker.keywords.includes('haste') || attacker.keywords.includes('flash')) {
    for (const fp of [0, 1] as const) {
      if (state.players[fp].field?.cardId !== 'ritsu_center_stage') continue;
      grantUnitStats(state, attacker, 1000, 0, { temp: true });
      addLog(state, `场地「律·全场焦点」：速演/快闪角色「${attacker.name}」攻击，本回合舞台能力 +1000`, 'effect');
    }
  }

  const a = atkOf(attacker);

  if (action.targetHero) {
    const foeBefore = state.players[foe].aura;
    damageHero(
      state,
      foe,
      a,
      `「${attacker.name}」（舞台能力 ${a}）直接攻击「${nameOf(state, foe)}」，造成 ${a} 点战斗伤害`,
    );
    // 迷人：攻击伤害打到对方气场后，为己方英雄回复等量气场
    const dealt = Math.min(a, foeBefore);
    if (attacker.keywords.includes('charm') && dealt > 0) {
      healHero(state, active, dealt, `「${attacker.name}」的迷人`);
    }
  } else {
    const targetLoc = findUnit(state, action.targetUid!)!;
    const target = targetLoc.unit;

    if (target.position === 'attack') {
      const t = atkOf(target);
      if (a > t) {
        addLog(
          state,
          `「${attacker.name}」（舞台能力 ${a}）击破攻击表示的「${target.name}」（舞台能力 ${t}）`,
          'battle',
        );
        destroyUnits(state, [target], 'battle');
        damageHero(state, foe, a - t, `击破攻击表示的差值战斗伤害（${a} − ${t} = ${a - t}）`);
        if (attacker.keywords.includes('charm')) {
          healHero(state, active, a - t, `「${attacker.name}」的迷人`);
        }
      } else if (a < t) {
        addLog(
          state,
          `「${attacker.name}」（舞台能力 ${a}）不敌攻击表示的「${target.name}」（舞台能力 ${t}），被破坏`,
          'battle',
        );
        destroyUnits(state, [attacker], 'battle');
        damageHero(
          state,
          active,
          t - a,
          `「${target.name}」的战斗伤害 ${t - a} 点`,
        );
      } else {
        addLog(
          state,
          `「${attacker.name}」与「${target.name}」舞台能力同为 ${a}——相杀！双方破坏`,
          'battle',
        );
        destroyUnits(state, [attacker, target], 'battle');
      }
    } else {
      const d = defOf(target);
      if (a > d) {
        addLog(
          state,
          `「${attacker.name}」（舞台能力 ${a}）击破守备表示的「${target.name}」（舞台经验 ${d}）`,
          'battle',
        );
        destroyUnits(state, [target], 'battle');
        const hasPierce = attacker.keywords.includes('pierce');
        const hasClear = attacker.keywords.includes('clearflow');
        if (hasPierce || hasClear) {
          const hurt = a - d;
          const foeBefore = state.players[foe].aura;
          const kwLabel = hasPierce && hasClear ? '破防与清透' : hasPierce ? '破防' : '清透';
          if (hurt > 0) {
            damageHero(state, foe, hurt, `「${attacker.name}」的${kwLabel}效果造成 ${hurt} 点战斗伤害`);
            const dealt = Math.min(hurt, foeBefore);
            if (attacker.keywords.includes('charm') && dealt > 0) {
              healHero(state, active, dealt, `「${attacker.name}」的迷人`);
            }
          }
        }
      } else if (a < d) {
        addLog(
          state,
          `「${attacker.name}」（舞台能力 ${a}）未能击破守备表示的「${target.name}」（舞台经验 ${d}）`,
          'battle',
        );
        damageHero(state, active, d - a, `「${attacker.name}」受到 ${d - a} 点战斗伤害`);
      } else {
        addLog(
          state,
          `「${attacker.name}」（舞台能力 ${a}）与守备表示的「${target.name}」（舞台经验 ${d}）相抵，无事发生`,
          'battle',
        );
      }
    }
  }

  // 快闪：无论攻击结果（除攻击者已被破坏 / 对局结束外），攻击结算完毕后离场
  triggerFlashAfterAttack(state, attacker);
  return null;
}

// ────────────────────────── 行动：施放法术 ──────────────────────────

function handleCastSpell(
  state: GameState,
  action: Extract<GameAction, { type: 'CAST_SPELL' }>,
): string | null {
  const active = state.active;
  const p = state.players[active];
  const card = p.hand.find((c) => c.uid === action.handUid);
  if (!card) return '手牌中没有这张卡';
  const def = CARD_MAP[card.cardId];
  if (!def) return '未知卡牌';

  let slot = action.slot;
  if (def.type === 'program' && slot === undefined) {
    const empty = p.programs.findIndex((s) => s === null);
    if (empty < 0) return `法术位已满（${PROGRAM_SLOTS} 格），无法施放节目`;
    slot = empty;
  }
  const err = getSpellCastError(state, action.handUid, slot);
  if (err) return err;

  p.hand = p.hand.filter((c) => c.uid !== card.uid);
  p.cardsPlayedThisTurn = (p.cardsPlayedThisTurn ?? 0) + 1;

  if (def.type === 'program') {
    if (def.duration !== undefined) card.duration = def.duration;
    if (def.id === 'akane_hype_peak') card.hypeStep = 500;
    p.programs[slot!] = card;
    addLog(state, `「${nameOf(state, active)}」施放节目「${def.name}」到法术位 ${slot! + 1}`, 'effect');
    return null;
  }

  if (def.type === 'field') {
    if (p.field) {
      const oldName = CARD_MAP[p.field.cardId]?.name ?? '场地';
      p.backstage.push(p.field);
      addLog(state, `场地「${oldName}」被替换，送入后台（非破坏）`, 'system');
    }
    if (def.duration !== undefined) card.duration = def.duration;
    p.field = card;
    addLog(state, `「${nameOf(state, active)}」施放场地「${def.name}」`, 'effect');
    return null;
  }

  // 即兴法术：通常直接进后台；「不易的安静夜晚」「真正的谢幕」「星见大合唱」改为从游戏中除外
  if (
    def.id === 'kihou_quiet_night' ||
    def.id === 'mio_true_curtain' ||
    def.id === 'neutral_star_chorus' ||
    def.id === 'neutral_retire_order'
  ) {
    p.banished.push(card);
    addLog(state, `「${nameOf(state, active)}」施放即兴法术「${def.name}」（使用后从游戏中除外）`, 'effect');
  } else {
    p.backstage.push(card);
    addLog(state, `「${nameOf(state, active)}」施放即兴法术「${def.name}」`, 'effect');
  }
  // 「旧事与海风」：记录本局对战中使用过的即兴法术
  p.usedInstantIds = [...(p.usedInstantIds ?? []), def.id];
  p.instantIdsThisTurn = [...(p.instantIdsThisTurn ?? []), def.id];
  p.spellsCastThisTurn = (p.spellsCastThisTurn ?? 0) + 1;
  // 「完美谢幕-桐生茜」：在手牌中时，每当你使用 1 张即兴法术，获得 +100/+100
  let finaleBuffed = 0;
  for (const hc of p.hand) {
    if (hc.cardId !== 'akane_perfect_finale') continue;
    hc.bonusAtk = (hc.bonusAtk ?? 0) + 100;
    hc.bonusDef = (hc.bonusDef ?? 0) + 100;
    finaleBuffed += 1;
  }
  if (finaleBuffed > 0) {
    addLog(
      state,
      `「完美谢幕-桐生茜」：使用即兴法术「${def.name}」，手牌中的 ${finaleBuffed} 张各获得 +100/+100`,
      'effect',
    );
  }
  resolveInstant(state, active, def.id, card.uid);
  triggerInstantCopyQueue(state, active, card);
  triggerAfterInstantCast(state, active);
  return null;
}

/** 即兴法术结算后触发：咏唱者·涟等「每当你使用即兴法术时」效果（多个同名角色各自触发） */
function triggerAfterInstantCast(state: GameState, player: PlayerIndex): void {
  if (isEnded(state)) return;
  const singers = unitsOf(state, player).filter((u) => u.cardId === 'blue_spell_singer');
  for (const s of singers) {
    if (isEnded(state)) break;
    if (!findUnit(state, s.uid)) continue;
    addLog(state, `「咏唱者·涟」：即兴法术余波共鸣，对对方造成 200 点效果伤害`, 'effect');
    loseAura(state, other(player), 200, '「咏唱者·涟」的法术共鸣');
  }
}

function resolveInstant(
  state: GameState,
  player: PlayerIndex,
  cardId: string,
  sourceUid?: string,
): void {
  const p = state.players[player];
  switch (cardId) {
    case 'red_cute_declaration': {
      const ids = unitsOf(state, player)
        .filter((u) => u.marks < maxMarksOf(u.cardId))
        .map((u) => u.uid);
      setTargetPending(state, player, '可爱宣言：选择要放置喝彩标记的友方角色', ids, {
        op: 'add_mark',
        drawIfTwo: true,
      });
      break;
    }
    case 'red_full_cheer': {
      healHero(state, player, 1000, '「满心应援」');
      if (state.phase === 'ended') break;
      const ids = unitsOf(state, player)
        .filter((u) => u.marks < maxMarksOf(u.cardId))
        .map((u) => u.uid);
      setTargetPending(state, player, '满心应援：选择要放置喝彩标记的友方角色', ids, {
        op: 'add_mark',
      });
      break;
    }
    case 'yellow_stick_sea': {
      for (let i = 0; i < 2; i++) {
        if (state.phase === 'ended') break;
        const t = summonToken(state, player, 'token_stick');
        if (!t) break;
      }
      break;
    }
    case 'yellow_rhythm': {
      const ids = unitsOf(state, player).map((u) => u.uid);
      setTargetPending(state, player, '连击律动：选择本回合可额外攻击 1 次的友方角色', ids, {
        op: 'extra_attack',
        value: 1,
      });
      break;
    }
    case 'blue_gaze': {
      const ids = unitsOf(state, other(player)).map((u) => u.uid);
      setTargetPending(state, player, '苍色视线：选择要休止的敌方角色', ids, {
        op: 'disable',
        drawIfAttack: true,
      });
      break;
    }
    case 'blue_silence_requiem': {
      const ids = unitsOf(state, other(player))
        .filter((u) => u.position === 'defense')
        .map((u) => u.uid);
      setTargetPending(state, player, '静默镇魂曲：选择要破坏的敌方守备表示角色', ids, {
        op: 'destroy',
      });
      break;
    }
    case 'purple_secret_deal': {
      loseAura(state, player, 1000, '「秘密交易」');
      if (state.phase === 'ended') break;
      addLog(state, `「秘密交易」：抽 2 张牌`, 'effect');
      drawCards(state, player, 2);
      break;
    }
    case 'purple_twin_stand_in': {
      const ids = unitsOf(state, player).map((u) => u.uid);
      setTargetPending(state, player, '双生替身：选择要复制的友方角色', ids, {
        op: 'make_token_copy',
      });
      break;
    }
    case 'purple_encore_song': {
      const candidates = p.backstage
        .filter((c) => CARD_MAP[c.cardId]?.type === 'character')
        .map((c) => c.uid);
      if (candidates.length > 0) {
        state.pending = {
          kind: 'select_backstage_character',
          player,
          prompt: '安可曲：选择 1 张后台角色卡加入手牌',
          candidates,
        };
      }
      break;
    }
    case 'white_universal_cheer': {
      const ids = unitsOf(state, player).map((u) => u.uid);
      setTargetPending(state, player, '万能应援：选择本回合 +500/+500 的友方角色', ids, {
        op: 'temp_buff',
        value: 500,
      });
      break;
    }
    case 'white_stage_support': {
      addLog(state, `「场务支援」：抽 2 张牌`, 'effect');
      drawCards(state, player, 2);
      break;
    }
    case 'white_temp_sub': {
      summonToken(state, player, 'token_sub');
      break;
    }
    case 'white_rehearsal': {
      addLog(state, `「彩排时间」：抽 1 张牌`, 'effect');
      drawOne(state, player);
      break;
    }
    case 'white_encore_call': {
      const ids = unitsOf(state, player).map((u) => u.uid);
      setTargetPending(state, player, '安可呼声：选择本回合舞台能力 +1000 的友方角色', ids, {
        op: 'temp_atk',
        value: 1000,
      });
      break;
    }
    // ── M2 新卡：即兴法术 ──
    case 'white_double_rehearsal': {
      addLog(state, `「连番彩排」：抽 1 张牌`, 'effect');
      drawOne(state, player);
      if (state.phase === 'ended') break;
      if (unitsOf(state, player).filter((u) => u.position === 'defense').length >= 2) {
        addLog(state, `「连番彩排」：有 2 个以上守备表示角色，再抽 1 张牌`, 'effect');
        drawOne(state, player);
      }
      break;
    }
    case 'white_stage_rig': {
      const ids = unitsOf(state, player).map((u) => u.uid);
      setTargetPending(state, player, '舞台装置：选择本回合舞台经验 +1000 的友方角色', ids, {
        op: 'temp_def',
        value: 1000,
        drawAfter: 1,
      });
      break;
    }
    case 'red_heartbeat': {
      healHero(state, player, 500, '「心跳节拍」');
      if (state.phase === 'ended') break;
      const ids = unitsOf(state, player).map((u) => u.uid);
      setTargetPending(state, player, '心跳节拍：选择本回合舞台能力 +500 的友方角色', ids, {
        op: 'temp_atk',
        value: 500,
      });
      break;
    }
    case 'akari_sweet_encore': {
      const ids = unitsOf(state, player)
        .filter((u) => u.marks >= 2)
        .map((u) => u.uid);
      setTargetPending(
        state,
        player,
        '灯·甜心安可：选择带 2 枚喝彩标记的友方角色',
        ids,
        { op: 'mark_extra', value: 500 },
      );
      break;
    }
    case 'yellow_encore_beat': {
      const ids = unitsOf(state, player).map((u) => u.uid);
      setTargetPending(state, player, '安可节拍：选择本回合舞台能力 +500 且可额外攻击 1 次的友方角色', ids, {
        op: 'temp_atk_extra',
        value: 500,
      });
      break;
    }
    case 'ritsu_double_encore': {
      const ids = unitsOf(state, player).map((u) => u.uid);
      setTargetPending(state, player, '律·二段安可：选择可额外攻击 1 次的友方角色', ids, {
        op: 'extra_attack_haste',
        value: 500,
      });
      break;
    }
    case 'ritsu_wave': {
      for (let i = 0; i < 2; i++) {
        if (state.phase === 'ended') break;
        const t = summonToken(state, player, 'token_stick');
        if (!t) break;
      }
      if (state.phase === 'ended') break;
      if (unitsOf(state, player).filter((u) => u.keywords.includes('spotlight')).length >= 3) {
        addLog(state, `「律·人浪」：场上有 3 个以上聚光角色，抽 1 张牌`, 'effect');
        drawOne(state, player);
      }
      break;
    }
    case 'blue_cool_judgment': {
      const ids = unitsOf(state, other(player))
        .filter((u) => u.position === 'attack')
        .map((u) => u.uid);
      setTargetPending(state, player, '冷静判断：选择要休止的敌方攻击表示角色', ids, {
        op: 'disable',
        drawAfter: 1,
      });
      break;
    }
    case 'mio_cool_encore': {
      const ids = unitsOf(state, other(player))
        .filter((u) => u.position === 'defense')
        .map((u) => u.uid);
      setTargetPending(state, player, '澪·冷静谢幕：选择要破坏的敌方守备表示角色', ids, {
        op: 'destroy',
        drawIfTwoDefense: true,
      });
      break;
    }
    case 'purple_curtain_swap': {
      const ids = unitsOf(state, player).map((u) => u.uid);
      setTargetPending(state, player, '幕后换场：选择要送入后台的友方角色', ids, {
        op: 'backstage_draw',
        drawAfter: 1,
      });
      break;
    }
    case 'yoru_secret_script': {
      loseAura(state, player, 500, '「夜·秘密剧本」');
      if (state.phase === 'ended') break;
      const candidates = p.backstage
        .filter((c) => c.uid !== sourceUid && CARD_MAP[c.cardId]?.type !== 'character')
        .map((c) => c.uid);
      if (candidates.length > 0) {
        state.pending = {
          kind: 'select_backstage_spell',
          player,
          prompt: '夜·秘密剧本：选择 1 张后台法术卡加入手牌',
          candidates,
        };
      }
      break;
    }
    case 'yoru_curtain_call': {
      const ids = unitsOf(state, other(player))
        .filter((u) => u.position === 'defense')
        .map((u) => u.uid);
      setTargetPending(state, player, '夜·谢幕退场：选择要送入后台的敌方守备表示角色', ids, {
        op: 'bounce_enemy_draw',
        drawAfter: 1,
      });
      break;
    }
    // ── 神宫寺其方专属即兴法术 ──
    case 'kihou_quiet_night': {
      const candidates = p.deck
        .filter((c) => {
          const d = CARD_MAP[c.cardId];
          return !!d && d.color === 'purple' && d.type === 'character';
        })
        .map((c) => c.uid);
      if (candidates.length > 0) {
        state.pending = {
          kind: 'select_deck',
          player,
          prompt: '不易的安静夜晚：从卡组选择 1 张紫色角色卡加入手牌',
          candidates,
          meta: {
            searchColor: 'purple',
            searchType: 'character',
            sourceName: '不易的安静夜晚',
            fogIfNameIncludes: '神宫寺其方',
            fogAmount: 2,
          },
        };
      }
      break;
    }
    case 'kihou_fading_curtain': {
      let sent = 0;
      for (const unit of [...unitsOf(state, player)]) {
        if (state.phase === 'ended') break;
        const loc = findUnit(state, unit.uid);
        if (!loc) continue;
        p.units[loc.slot] = null;
        if (unit.isToken) {
          addLog(state, `「${unit.name}」Token 退场消失（非破坏）`, 'system');
          continue;
        }
        p.backstage.push({ uid: unit.uid, cardId: unit.cardId, owner: player });
        sent += 1;
        addLog(state, `「淡出的谢幕」：「${unit.name}」被送入后台（非破坏）`, 'system');
        addFog(state, other(player), 1, '「淡出的谢幕」');
        if (isEnded(state)) break;
        healHero(state, player, 200, '「淡出的谢幕」');
      }
      if (sent === 0 && !isEnded(state)) {
        addLog(state, `「淡出的谢幕」：没有可送入后台的角色卡`, 'system');
      }
      break;
    }
    case 'kihou_light_fog': {
      const ids = unitsOf(state, player).map((u) => u.uid);
      setTargetPending(state, player, '光雾：选择要送入后台的我方角色（发动代价）', ids, {
        op: 'send_self_then_enemy',
      });
      break;
    }
    case 'kihou_like_smoke': {
      const opponent = other(player);
      addAuraUncapped(state, opponent, 1000, '「如烟如炫」');
      if (state.phase === 'ended') break;
      addFog(state, opponent, 1, '「如烟如炫」');
      break;
    }
    // ── 天隙凛音专属即兴法术 ──
    case 'rinne_electro_beat': {
      const n = unitsOf(state, player).filter((u) => isResting(state, u)).length;
      addLog(state, `「电子节拍」：己方场上休止角色 ${n} 个，抽 ${n} 张牌`, 'effect');
      if (n > 0) drawCards(state, player, n);
      break;
    }
    case 'rinne_no_homework': {
      const ids = [...unitsOf(state, player), ...unitsOf(state, other(player))].map((u) => u.uid);
      setTargetPending(state, player, '课无忧：选择 1 个角色（未休止则休止并 +200/+300，已休止则 +400/+600）', ids, {
        op: 'rest_buff',
        value: 200,
        defValue: 300,
        restAtk: 400,
        restDef: 600,
      });
      break;
    }
    // ── 中立新一批即兴法术 ──
    case 'neutral_wake_up': {
      const ids = unitsOf(state, player)
        .filter(
          (u) =>
            !isResting(state, u) &&
            p.deck.some((c) => {
              const d = CARD_MAP[c.cardId];
              return !!d && d.type === 'character' && d.color === u.color;
            }),
        )
        .map((u) => u.uid);
      setTargetPending(
        state,
        player,
        '不想起床：选择 1 个未休止的友方角色（休止并 +200/+200，随机加入 1 张同色角色卡）',
        ids,
        { op: 'wakeup_rest', sourceName: '不想起床' },
      );
      break;
    }
    case 'neutral_clear_tea': {
      const ids = [...unitsOf(state, player), ...unitsOf(state, other(player))]
        .filter((u) => isResting(state, u))
        .map((u) => u.uid);
      setTargetPending(
        state,
        player,
        '请用清茶：选择 1 个休止状态的角色（获得速演与 +300 舞台能力）',
        ids,
        { op: 'tea_haste', value: 300, sourceName: '请用清茶' },
      );
      break;
    }
    case 'neutral_agency_leisure': {
      const candidates = p.deck.filter((c) => {
        const d = CARD_MAP[c.cardId];
        return !!d && d.type === 'character' && UNSETTLED_WEATHER_MEMBERS.some((n) => d.name.includes(n));
      });
      if (candidates.length > 0) {
        const chosen = candidates[Math.floor(rand(state) * candidates.length)];
        const di = p.deck.findIndex((c) => c.uid === chosen.uid);
        if (di >= 0) p.deck.splice(di, 1);
        chosen.bonusDef = (chosen.bonusDef ?? 0) + 500;
        addCardToHand(state, player, chosen);
        addLog(
          state,
          `「事务所闲情」：从卡组随机将「${CARD_MAP[chosen.cardId]?.name ?? '角色卡'}」加入手牌，并使其舞台经验 +500`,
          'effect',
        );
      } else {
        addLog(state, `「事务所闲情」：卡组中没有符合条件的角色卡`, 'system');
      }
      break;
    }
    case 'neutral_study_practice': {
      const candidates: string[] = [];
      if (unitsOf(state, player).length > 0) candidates.push('atk');
      if (p.deck.some((c) => CARD_MAP[c.cardId]?.type === 'character')) candidates.push('draw');
      if (candidates.length === 0) {
        addLog(state, `「学识修行」：场上没有友方角色且卡组没有角色卡`, 'system');
        break;
      }
      state.pending = {
        kind: 'select_study_mode',
        player,
        prompt: '学识修行：选择 1 项效果',
        candidates,
        meta: { sourceName: '学识修行' },
      };
      break;
    }
    case 'neutral_breakfast_service': {
      addAuraUncapped(state, 0, 1000, '「早餐服务」');
      addAuraUncapped(state, 1, 1000, '「早餐服务」');
      break;
    }
    case 'neutral_after_school': {
      const diff = Math.abs(state.players[0].aura - state.players[1].aura);
      const n = Math.min(3, Math.floor(diff / 1000));
      addLog(state, `「放课后」：双方偶像气场相差 ${diff}，抽 ${n} 张卡`, 'effect');
      if (n > 0) drawCards(state, player, n);
      break;
    }
    // ── 和泉渚专属即兴法术 ──
    case 'nagisa_thanks_day': {
      const candidates = p.deck
        .filter((c) => {
          const d = CARD_MAP[c.cardId];
          return !!d && d.type === 'character' && d.name.includes('和泉渚');
        })
        .map((c) => c.uid);
      if (candidates.length > 0) {
        state.pending = {
          kind: 'select_deck',
          player,
          prompt: '报恩与入职日：从卡组选择 1 张名字带有「和泉渚」的角色卡加入手牌',
          candidates,
          meta: {
            searchNameIncludes: ['和泉渚'],
            searchType: 'character',
            drawAfter: 1,
            sourceName: '报恩与入职日',
          },
        };
      }
      break;
    }
    case 'nagisa_confluence': {
      const candidates = p.deck
        .filter((c) => {
          const d = CARD_MAP[c.cardId];
          return (
            !!d &&
            d.type !== 'character' &&
            (d.text.includes('喝彩标记') || d.text.includes('喝彩指示物'))
          );
        })
        .map((c) => c.uid);
      if (candidates.length > 0) {
        state.pending = {
          kind: 'select_deck',
          player,
          prompt: '汇流：从卡组选择 1 张记述有「喝彩标记」或「喝彩指示物」的法术卡加入手牌',
          candidates,
          meta: { searchCheerSpell: true, sourceName: '汇流' },
        };
      }
      break;
    }
    case 'nagisa_gentle_meeting': {
      addAuraUncapped(state, player, 500, '「温柔的相遇」');
      if (state.phase === 'ended') break;
      const ids = p.programs.filter((c): c is CardInstance => c !== null).map((c) => c.uid);
      if (ids.length > 0) {
        state.pending = {
          kind: 'select_program',
          player,
          prompt: '温柔的相遇：选择自己场上 1 张节目法术，为其放置 1 枚喝彩指示物',
          candidates: ids,
          meta: { programOp: 'program_counter', value: 1, sourceName: '温柔的相遇' },
        };
      }
      break;
    }
    // ── 中立新一批：即兴法术 ──
    case 'neutral_shopping_street': {
      const candidates = shoppingCandidates(state, player, []);
      if (candidates.length <= 2) {
        for (const c of candidates) {
          applyShoppingEffect(state, player, c);
          if (state.phase === 'ended') break;
        }
      } else {
        state.pending = {
          kind: 'select_shopping_mode',
          player,
          prompt: '商店街采购：选择 1 项效果（共选择 2 项，不可重复）',
          candidates,
          meta: { remaining: 2, sourceName: '商店街采购' },
        };
      }
      break;
    }
    case 'neutral_camp_breakfast': {
      const zones = [...p.deck, ...p.backstage];
      const ids = zones
        .filter((c) => CARD_MAP[c.cardId]?.type === 'character')
        .map((c) => c.uid);
      if (ids.length > 0) {
        state.pending = {
          kind: 'select_zone_card',
          player,
          prompt: '合宿日的早餐：从卡组或后台选择 1 张角色卡加入手牌',
          candidates: ids,
          meta: { zoneStage: 'character', sourceName: '合宿日的早餐', sourceUid },
        };
      }
      break;
    }
    case 'neutral_care': {
      const ids = unitsOf(state, player)
        .filter((u) => !isResting(state, u))
        .map((u) => u.uid);
      setTargetPending(
        state,
        player,
        '呵护：选择 1 个不处于休止状态的友方角色（使其休止，并从卡组检索 1 张同色法术卡）',
        ids,
        { op: 'care_rest', sourceName: '呵护' },
      );
      break;
    }
    case 'neutral_holiday_rain': {
      const ids: string[] = [];
      for (const pi of [0, 1] as const) {
        const pl = state.players[pi];
        for (const prog of pl.programs) {
          if (prog) ids.push(prog.uid);
        }
        if (pl.field) ids.push(pl.field.uid);
      }
      if (ids.length > 0) {
        state.pending = {
          kind: 'select_program',
          player,
          prompt: '假期与雨：选择双方场上任意 1 张法术卡（节目 / 场地）并将其破坏',
          candidates: ids,
          meta: { programOp: 'destroy_spell', sourceName: '假期与雨' },
        };
      }
      break;
    }
    // ── 月城澪专属即兴法术 ──
    case 'mio_desire': {
      loseAura(state, player, 500, '「渴求」');
      if (state.phase === 'ended') break;
      const candidates = p.deck
        .filter((c) => {
          const d = CARD_MAP[c.cardId];
          return !!d && d.type === 'instant' && d.id !== 'mio_desire';
        })
        .map((c) => c.uid);
      if (candidates.length === 0) {
        addLog(state, `「渴求」：卡组中没有「渴求」以外的即兴法术卡`, 'system');
        break;
      }
      state.pending = {
        kind: 'select_deck',
        player,
        prompt: '渴求：从卡组选择 1 张「渴求」以外的即兴法术卡（复制 2 张加入手牌，原卡留在卡组）',
        candidates,
        meta: {
          sourceName: '渴求',
          searchInstantSpell: true,
          excludeCardId: 'mio_desire',
          copyToHand: 2,
          keepInDeck: true,
        },
      };
      break;
    }
    case 'mio_sunset_longing': {
      loseAura(state, player, 500, '「憧憬夕阳」');
      if (isEnded(state)) break;
      loseAura(state, other(player), 600, '「憧憬夕阳」');
      if (isEnded(state)) break;
      if (isCriticalAura(p.aura, MAX_AURA)) {
        addLog(
          state,
          `「憧憬夕阳」：垂危生效（己方气场 ${p.aura} ＜ 上限的一半 ${MAX_AURA / 2}），额外扣除对方 600 点气场`,
          'effect',
        );
        loseAura(state, other(player), 600, '「憧憬夕阳」的垂危效果');
      }
      break;
    }
    case 'mio_stage_tide': {
      const progs = p.programs.filter((c): c is CardInstance => c !== null);
      if (progs.length === 0) {
        addLog(state, `「舞台潮汐」：己方场上没有节目法术`, 'system');
        break;
      }
      for (const prog of progs) prog.tideCounters = (prog.tideCounters ?? 0) + 1;
      addLog(
        state,
        `「舞台潮汐」：为己方场上 ${progs.length} 个节目法术各添加 1 点潮汐指示物（${progs
          .map((c) => `「${CARD_MAP[c.cardId]?.name ?? '节目'}」${c.tideCounters ?? 0} 点`)
          .join('、')}）`,
        'effect',
      );
      break;
    }
    case 'mio_true_curtain': {
      const before = p.aura;
      const paid = Math.max(0, before - 100);
      if (paid > 0) {
        p.aura = 100;
        addLog(state, `「真正的谢幕」：将己方气场支付至 100 点（支付 ${paid} 点，${before} → 100）`, 'effect');
      } else {
        addLog(state, `「真正的谢幕」：己方气场不高于 100 点，无需支付`, 'effect');
      }
      const progs = p.programs.filter((c): c is CardInstance => c !== null);
      const times = Math.floor(paid / 200);
      if (times > 0) {
        if (progs.length > 0) {
          for (let i = 0; i < times; i += 1) {
            const target = progs[Math.floor(rand(state) * progs.length)];
            target.tideCounters = (target.tideCounters ?? 0) + 1;
          }
          addLog(
            state,
            `「真正的谢幕」：每失去 200 点气场添加 1 次潮汐指示物，共 ${times} 次随机分配到己方节目法术（${progs
              .map((c) => `「${CARD_MAP[c.cardId]?.name ?? '节目'}」${c.tideCounters ?? 0} 点`)
              .join('、')}）`,
            'effect',
          );
        } else {
          addLog(state, `「真正的谢幕」：己方场上没有节目法术，未能添加潮汐指示物`, 'system');
        }
      }
      if (paid > 0) {
        const own = unitsOf(state, player);
        for (const u of own) grantUnitStats(state, u, paid, 0);
        if (own.length > 0) {
          addLog(state, `「真正的谢幕」：己方场上所有角色获得 +${paid} 舞台能力`, 'effect');
        }
      }
      break;
    }
    // ── 桐生茜专属即兴法术 ──
    case 'akane_memory_moonlight': {
      const opened = openDiscoverAkane(state, player, 'akaneBlueInstant', '回忆的月光');
      if (!opened) addLog(state, `「回忆的月光」：没有可发现的即兴法术卡`, 'system');
      break;
    }
    case 'akane_old_tales_sea': {
      const opened = openDiscoverAkane(state, player, 'akaneUsedInstant', '旧事与海风');
      if (!opened) addLog(state, `「旧事与海风」：本局对战中尚未使用过其他即兴法术`, 'system');
      break;
    }
    case 'akane_celebration_solace': {
      addAuraUncapped(state, player, 2000, '「庆贺与慰藉」');
      p.griefCount = (p.griefCount ?? 0) + 1;
      addLog(
        state,
        `「庆贺与慰藉」：此后每个己方回合开始时自身失去 500 点气场（当前 ${p.griefCount} 份）`,
        'effect',
      );
      break;
    }
    case 'akane_midnight_overtime': {
      loseAura(state, player, 500, '「深夜加班」');
      if (state.phase === 'ended') break;
      const spells = p.deck.filter((c) => {
        const d = CARD_MAP[c.cardId];
        return !!d && d.type !== 'character';
      });
      if (spells.length === 0) {
        addLog(state, `「深夜加班」：卡组中没有法术卡`, 'system');
        break;
      }
      const chosen = spells[Math.floor(rand(state) * spells.length)];
      const di = p.deck.findIndex((c) => c.uid === chosen.uid);
      if (di >= 0) p.deck.splice(di, 1);
      addCardToHand(state, player, chosen);
      addCardToHand(state, player, { uid: `c${state.nextUid++}`, cardId: chosen.cardId, owner: player });
      addLog(
        state,
        `「深夜加班」：支付 500 点气场，抽 1 张法术卡「${CARD_MAP[chosen.cardId]?.name ?? '法术卡'}」并获得其 1 张复制`,
        'effect',
      );
      break;
    }
    case 'neutral_hot_coffee': {
      healHero(state, player, 500, '「热罐咖啡」');
      if (state.phase === 'ended') break;
      addLog(state, '「热罐咖啡」：抽 1 张牌', 'effect');
      drawOne(state, player);
      break;
    }
    case 'neutral_night_store': {
      state.pending = {
        kind: 'select_option',
        player,
        prompt: '深夜便利店：选择 1 项效果',
        candidates: ['heal', 'loot'],
        meta: {
          optionGroup: 'night_store',
          sourceName: '深夜便利店',
          optionLabels: {
            heal: '回复 1000 点气场',
            loot: '抽 2 张牌并弃置 1 张手牌',
          },
          optionNotes: {
            heal: '为己方偶像回复 1000 点气场（不超过上限 8000）',
            loot: '先抽 2 张牌，然后从手牌选择 1 张弃置进入后台',
          },
        },
      };
      break;
    }
    case 'neutral_song_request': {
      const opened = openDiscoverNeutralSpell(state, player, '现场点歌');
      if (!opened) addLog(state, `「现场点歌」：没有可发现的中立通用法术卡`, 'system');
      break;
    }
    case 'neutral_star_chorus': {
      const own = unitsOf(state, player);
      for (const u of own) {
        grantUnitStats(state, u, 300, 0, { temp: true });
        u.extraAttacks += 1;
      }
      addLog(
        state,
        `「星见大合唱」：己方场上 ${own.length} 个角色本回合舞台能力 +300，并可额外攻击 1 次`,
        'effect',
      );
      if (own.length >= 3 && state.phase !== 'ended') {
        addLog(state, '「星见大合唱」：己方角色不少于 3 个，再抽 2 张牌', 'effect');
        drawCards(state, player, 2);
      }
      break;
    }
    case 'neutral_retire_order': {
      const ids = [...unitsOf(state, player), ...unitsOf(state, other(player))].map((u) => u.uid);
      setTargetPending(state, player, '清台指令：选择 1 个要直接送入后台退场的角色（非破坏，不触发谢幕）', ids, {
        op: 'retire_unit_backstage',
      });
      break;
    }
    case 'neutral_temp_exit': {
      const ids = [...unitsOf(state, player), ...unitsOf(state, other(player))].map((u) => u.uid);
      setTargetPending(state, player, '临时撤场：选择 1 个要弹回手牌的角色', ids, {
        op: 'bounce_unit_hand',
      });
      break;
    }
    case 'red_baton_touch': {
      const ids = unitsOf(state, player).filter((u) => u.marks > 0).map((u) => u.uid);
      setTargetPending(state, player, '应援传递：选择要移出 1 枚喝彩标记的角色', ids, {
        op: 'transfer_mark',
      });
      break;
    }
    case 'red_counter_bloom': {
      setTargetPending(state, player, '荧光花海：选择自己场上 1 个角色获得标记/指示物合计 ×200 舞台能力与迷人', unitsOf(state, player).map((u) => u.uid), {
        op: 'bloom_charm_buff',
      });
      break;
    }
    case 'yellow_sr_sac_heal':
    case 'yellow_sr_sac_def': {
      const isHeal = cardId === 'yellow_sr_sac_heal';
      setTargetPending(
        state,
        player,
        isHeal
          ? '激昂共鸣：选择己方场上 1 个角色送入后台，恢复其原本舞台能力的点数气场'
          : '同频共振：选择己方场上 1 个角色送入后台，提升己方角色舞台经验',
        unitsOf(state, player).map((u) => u.uid),
        { op: isHeal ? 'sac_heal_base' : 'sac_def_base' },
      );
      break;
    }
    case 'blue_rain_blade': {
      loseAura(state, other(player), 300, '「冷雨锋刃」的效果伤害');
      break;
    }
    case 'blue_frost_recoil': {
      loseAura(state, other(player), 400, '「寒霜反震」的效果伤害');
      if (!isEnded(state)) loseAura(state, player, 100, '「寒霜反震」的自身代价');
      break;
    }
    case 'blue_tide_siphon': {
      loseAura(state, other(player), 200, '「潮息回流」的效果伤害');
      if (!isEnded(state)) healHero(state, player, 200, '「潮息回流」的回复');
      break;
    }
    case 'blue_ripple_draw': {
      loseAura(state, other(player), 200, '「涟漪余波」的效果伤害');
      if (!isEnded(state)) drawOne(state, player);
      break;
    }
    case 'neutral_grant_clearflow': {
      const ids = [...unitsOf(state, player), ...unitsOf(state, other(player))].map((u) => u.uid);
      setTargetPending(state, player, '澄音加持：选择 1 个要获得「清透」的角色', ids, { op: 'grant_clearflow' });
      break;
    }
    case 'neutral_destroy_max_atk':
    case 'neutral_destroy_min_atk': {
      const isMax = cardId === 'neutral_destroy_max_atk';
      const foes = unitsOf(state, other(player));
      if (foes.length === 0) break;
      let pickU = foes[0];
      for (const u of foes) {
        if (isMax ? atkOf(u) > atkOf(pickU) : atkOf(u) < atkOf(pickU)) pickU = u;
      }
      addLog(state, `「${CARD_MAP[cardId]?.name ?? ''}」：破坏对方舞台能力最${isMax ? '高' : '低'}的角色「${pickU.name}」（${atkOf(pickU)}）`, 'effect');
      destroyUnits(state, [pickU], 'effect');
      break;
    }
    case 'yellow_temp_troupe': {
      const summonOne = () => {
        if (findEmptySlot(p) < 0) return false;
        const t = summonToken(state, player, 'token_sub', {
          atk: 1500,
          def: 500,
          name: '伴舞替身',
          keywords: ['haste'],
          text: '临时单位：速演。在你的下个回合结束时退场消失（非破坏）。',
        });
        if (!t) return false;
        t.position = 'attack';
        t.fixedPosition = false;
        t.tempLeaveAt = state.turnNumber + 2;
        addLog(state, `「临时班底」：「伴舞替身」（1500/500，速演）攻击表示登场`, 'effect');
        return true;
      };
      summonOne();
      if (unitsOf(state, player).length === 1) {
        summonOne();
      }
      break;
    }
    case 'blue_spell_pulse': {
      const pos = p.cardsPlayedThisTurn ?? 1;
      const opp = other(player);
      if (pos === 2 || pos === 3 || pos === 5) {
        addLog(state, `「苍蓝脉冲」：本回合打出的第 ${pos} 张牌（命中 2/3/5），减少对方 500 点气场并抽 1 张牌`, 'effect');
        loseAura(state, opp, 500, '「苍蓝脉冲」的强化效果伤害');
        if (!isEnded(state)) drawOne(state, player);
      } else {
        loseAura(state, opp, 200, '「苍蓝脉冲」的效果伤害');
      }
      break;
    }
    case 'blue_arcane_burst': {
      const kinds = new Set(p.instantIdsThisTurn ?? []).size;
      const count = Math.max(1, kinds);
      const amount = 300 * count;
      addLog(state, `「苍蓝轰鸣」：本回合使用了 ${count} 种即兴法术，造成 ${amount} 点效果伤害！`, 'effect');
      loseAura(state, other(player), amount, '「苍蓝轰鸣」的连锁效果伤害');
      break;
    }
    case 'purple_backstage_offer': {
      state.pending = {
        kind: 'select_backstage_spell',
        player,
        prompt: '幕后献祭：选择后台中 1 张卡从游戏中除外（随后抽 1 张牌并回复 500 气场）',
        candidates: p.backstage.map((c) => c.uid),
        meta: { banishThenDraw: true, sourceName: '幕后献祭' },
      };
      break;
    }
    case 'purple_stage_burial': {
      const ids = p.deck.filter((c) => CARD_MAP[c.cardId]?.type === 'character').map((c) => c.uid);
      state.pending = {
        kind: 'select_deck',
        player,
        prompt: '幕后布置：选择卡组中 1 张角色卡直接送入后台（随后抽 1 张牌）',
        candidates: ids,
        meta: { searchType: 'character', toBackstage: true, sourceName: '幕后布置' },
      };
      break;
    }
    case 'purple_revive_encore': {
      loseAura(state, player, 500, '「返场安可」支付代价');
      if (isEnded(state)) break;
      const ids = p.backstage
        .filter((c) => CARD_MAP[c.cardId]?.type === 'character' && !CARD_MAP[c.cardId]?.key)
        .map((c) => c.uid);
      if (ids.length === 0 || findEmptySlot(p) < 0) break;
      state.pending = {
        kind: 'select_backstage_character',
        player,
        prompt: '返场安可：选择 1 张后台非 KEY 角色卡以守备表示特殊登场',
        candidates: ids,
        meta: { specialSummon: true, sourceName: '返场安可' },
      };
      break;
    }
    default:
      break;
  }
}

// ────────────────────────── 行动：英雄技能 ──────────────────────────

// ────────────────────────── 行动：词条「发动」 ──────────────────────────

interface ActivateSourceLoc {
  player: PlayerIndex;
  cardId: string;
  usedTurn?: number;
  dormantUntilTurn?: number;
}

function locateActivateSource(state: GameState, sourceUid: string): ActivateSourceLoc | null {
  for (const pi of [0, 1] as const) {
    const p = state.players[pi];
    for (const prog of p.programs) {
      if (prog && prog.uid === sourceUid) {
        return { player: pi, cardId: prog.cardId, usedTurn: prog.usedTurn, dormantUntilTurn: prog.dormantUntilTurn };
      }
    }
    if (p.field && p.field.uid === sourceUid) {
      return { player: pi, cardId: p.field.cardId, usedTurn: p.field.usedTurn, dormantUntilTurn: p.field.dormantUntilTurn };
    }
    for (const unit of unitsOf(state, pi)) {
      if (unit.uid === sourceUid) {
        return {
          player: pi,
          cardId: unit.cardId,
          usedTurn: unit.activateUsedTurn ?? 0,
          dormantUntilTurn: unit.dormantUntilTurn,
        };
      }
    }
  }
  return null;
}

/** 词条「发动」：校验某张己方场上节目 / 场地能否主动发动其「发动：」效果 */
export function getActivateError(state: GameState, sourceUid: string): string | null {
  const base = baseActionError(state);
  if (base) return base;
  const active = state.active;
  const src = locateActivateSource(state, sourceUid);
  if (!src) return '找不到要发动的卡牌';
  if (src.player !== active && src.cardId !== 'purple_mystery_duel_stage') return '只能发动自己的卡牌效果';
  const def = CARD_MAP[src.cardId];
  if (!def?.activate) return '这张卡没有「发动」效果';
  if (src.usedTurn === state.turnNumber) return '这张卡的发动效果本回合已经使用过了';
  if (src.dormantUntilTurn !== undefined && state.turnNumber < src.dormantUntilTurn) {
    const left = Math.max(1, Math.ceil((src.dormantUntilTurn - state.turnNumber) / 2));
    return `「${def.name}」处于休眠中（还需冷却 ${left} 个己方回合才能再次发动）`;
  }
  const p = state.players[active];
  if (src.cardId === 'rinne_thunder_echo') {
    if (
      !p.deck.some((c) => {
        const d = CARD_MAP[c.cardId];
        return !!d && d.type === 'character' && d.color === 'yellow';
      })
    ) {
      return '卡组中没有黄色角色卡';
    }
  }
  if (src.cardId === 'rinne_homecoming') {
    if (findEmptySlot(p) < 0) return '角色位已满，无法创建替身';
  }
  if (src.cardId === 'rinne_flash_thunder') {
    if (!unitsOf(state, active).some((u) => isResting(state, u))) return '己方场上没有休止中的角色';
  }
  if (src.cardId === 'neutral_mist_arc') {
    if (!unitsOf(state, active).some((u) => isResting(state, u))) return '己方场上没有休止中的角色';
  }
  if (src.cardId === 'neutral_hazy_heartbeat') {
    const dmg = countRestingAll(state) * 200 + (state.players[0].fog + state.players[1].fog) * 100;
    if (dmg <= 0) return '场上没有休止角色或雾气指示物';
  }
  if (src.cardId === 'nagisa_turn_light') {
    const friendly = unitsOf(state, active);
    const canAdd = friendly.some((u) => u.marks < maxMarksOf(u.cardId));
    const canRemove = friendly.some((u) => u.marks >= 1);
    if (!canAdd && !canRemove) return '没有可以放置或摘除喝彩标记的友方角色';
  }
  if (src.cardId === 'nagisa_moon_reflection') {
    if (!state.players[active].programs.some((c) => c !== null)) return '自己场上没有节目法术';
  }
  if (src.cardId === 'neutral_sea_fog') {
    if (unitsOf(state, active).length === 0) return '己方场上没有可以退场的角色';
  }
  if (src.cardId === 'neutral_current_ionize') {
    if (unitsOf(state, active).length === 0) return '己方场上没有可以休止的角色';
  }
  if (src.cardId === 'mio_moon_shadow') {
    if (p.aura <= 100) return '气场不足（至少需要多于 100 点才能支付）';
  }
  if (src.cardId === 'mio_lake_fairy') {
    if (discoverBlueSpellPool().length === 0) return '没有可发现的蓝色法术卡';
  }
  if (src.cardId === 'akane_opening_curtain') {
    const p = state.players[active];
    if (!p.deck.some((c) => CARD_MAP[c.cardId]?.type === 'instant')) return '卡组中没有即兴法术卡';
  }
  if (src.cardId === 'akane_hype_peak') {
    const prog = state.players[active].programs.find((c) => c && c.uid === sourceUid);
    if ((prog?.hypeStep ?? 500) <= 200) return '「热调高潮」的加成条件已降至最低（200 点）';
  }
  if (src.cardId === 'neutral_composer_kanade') {
    if (!unitsOf(state, active).some((u) => isResting(state, u) && u.cardId !== 'rinne_homecoming')) {
      return '己方场上没有可解除休止的角色';
    }
  }
  if (src.cardId === 'red_maestro_rio') {
    if (!unitsOf(state, active).some((u) => u.marks > 0)) return '己方场上没有带喝彩标记的角色';
  }
  if (src.cardId === 'yellow_overdrive_queen') {
    if (unitsOf(state, active).length < 2) return '己方场上需要除这张卡以外的至少 1 个角色作为代价';
  }
  return null;
}

function handleActivate(
  state: GameState,
  action: Extract<GameAction, { type: 'ACTIVATE' }>,
): string | null {
  const err = getActivateError(state, action.sourceUid);
  if (err) return err;
  const active = state.active;
  const p = state.players[active];
  const src = locateActivateSource(state, action.sourceUid)!;
  const cardName = CARD_MAP[src.cardId]?.name ?? '卡牌';
  const variableDormant = !!CARD_MAP[src.cardId]?.dormantX;
  const dormantTurns = CARD_MAP[src.cardId]?.dormant ?? 0;
  const dormantUntil = state.turnNumber + dormantTurns * 2 + 2;
  for (const prog of p.programs) {
    if (prog && prog.uid === action.sourceUid) {
      prog.usedTurn = state.turnNumber;
      if (variableDormant) prog.dormantChargeTurn = state.turnNumber;
      else prog.dormantUntilTurn = dormantUntil;
    }
  }
  for (const pi of [0, 1] as const) {
    const f = state.players[pi].field;
    if (f && f.uid === action.sourceUid) {
      f.usedTurn = state.turnNumber;
      f.dormantUntilTurn = f.cardId === 'purple_mystery_duel_stage' ? undefined : dormantUntil;
    }
  }
  for (const unit of unitsOf(state, active)) {
    if (unit.uid === action.sourceUid) {
      unit.activateUsedTurn = state.turnNumber;
      unit.dormantUntilTurn = dormantUntil;
    }
  }
  addLog(state, `发动「${cardName}」的「发动」效果`, 'effect');
  if (src.cardId === 'purple_mystery_duel_stage') {
    const roll = Math.floor(rand(state) * 6) + 1;
    if (roll <= 2) {
      addLog(state, `场地「神秘对决式舞台」：掷出 ${roll} 点（1–2），发动方失去 1000 点气场`, 'effect');
      loseAura(state, active, 1000, '「神秘对决式舞台」骰子效果');
    } else if (roll <= 4) {
      addLog(state, `场地「神秘对决式舞台」：掷出 ${roll} 点（3–4），双方偶像各失去 600 点气场`, 'effect');
      loseAura(state, 0, 600, '「神秘对决式舞台」骰子效果');
      if (!isEnded(state)) loseAura(state, 1, 600, '「神秘对决式舞台」骰子效果');
    } else {
      addLog(state, `场地「神秘对决式舞台」：掷出 ${roll} 点（5–6），发动方的对手失去 1500 点气场`, 'effect');
      loseAura(state, other(active), 1500, '「神秘对决式舞台」骰子效果');
    }
  } else if (src.cardId === 'rinne_thunder_echo') {
    const candidates = p.deck
      .filter((c) => {
        const d = CARD_MAP[c.cardId];
        return !!d && d.type === 'character' && d.color === 'yellow';
      })
      .map((c) => c.uid);
    if (candidates.length === 0) {
      addLog(state, `「雷鸣余韵」：卡组中没有黄色角色卡`, 'effect');
      return null;
    }
    state.pending = {
      kind: 'select_deck',
      player: active,
      prompt: '雷鸣余韵：从卡组选择 1 张黄色角色卡加入手牌',
      candidates,
      meta: {
        searchColor: 'yellow',
        searchType: 'character',
        sourceName: '雷鸣余韵',
        echoBuffPerResting: 200,
      },
    };
  } else if (src.cardId === 'rinne_homecoming') {
    const self = unitsOf(state, active).find((u) => u.uid === action.sourceUid);
    if (!self) return null;
    const atk = atkOf(self);
    const def = defOf(self);
    const token = summonToken(state, active, 'token_copy', {
      atk,
      def,
      name: '替身',
      keywords: ['flash', 'spotlight'],
      text: `「归家-天隙凛音」创建的替身：聚光、快闪；舞台能力 ${atk} / 舞台经验 ${def}。`,
    });
    if (token) {
      addLog(
        state,
        `「归家-天隙凛音」：创建拥有快闪和聚光的替身（${atk}/${def}，与自身当前数值相同）`,
        'effect',
      );
    }
  } else if (src.cardId === 'rinne_flash_thunder') {
    const resting = unitsOf(state, active).filter((u) => isResting(state, u)).length;
    const dmg = resting * 200;
    addLog(state, `「一闪雷鸣-天隙凛音」：己方场上休止角色 ${resting} 个，减少敌方偶像 ${dmg} 点气场`, 'effect');
    loseAura(state, other(active), dmg, '「一闪雷鸣-天隙凛音」');
  } else if (src.cardId === 'neutral_mist_arc') {
    const ids = unitsOf(state, active)
      .filter((u) => isResting(state, u))
      .map((u) => u.uid);
    setTargetPending(state, active, '雾间电弧：选择 1 个休止中的友方角色送入后台', ids, {
      op: 'arc_bounce',
      sourceName: '雾间电弧',
    });
  } else if (src.cardId === 'neutral_hazy_heartbeat') {
    const resting = countRestingAll(state);
    const fog = state.players[0].fog + state.players[1].fog;
    const dmg = resting * 200 + fog * 100;
    addLog(
      state,
      `「朦胧的心跳」：场上休止角色 ${resting} 个 × 200 + 场上雾气指示物合计 ${fog} 层 × 100 = 减少敌方偶像 ${dmg} 点气场`,
      'effect',
    );
    loseAura(state, other(active), dmg, '「朦胧的心跳」');
  } else if (src.cardId === 'nagisa_turn_light') {
    const friendly = unitsOf(state, active);
    const candidates: string[] = [];
    if (friendly.some((u) => u.marks < maxMarksOf(u.cardId))) candidates.push('add');
    if (friendly.some((u) => u.marks >= 1)) candidates.push('remove');
    state.pending = {
      kind: 'select_turn_mode',
      player: active,
      prompt: '回转光流：选择 1 项效果',
      candidates,
      meta: { sourceUid: action.sourceUid, sourceName: '回转光流' },
    };
  } else if (src.cardId === 'nagisa_moon_reflection') {
    const ids = state.players[active].programs
      .filter((c): c is CardInstance => c !== null)
      .map((c) => c.uid);
    state.pending = {
      kind: 'select_program',
      player: active,
      prompt: '映月-和泉渚：选择自己场上 1 张节目法术，为其放置 1 枚喝彩指示物',
      candidates: ids,
      meta: { programOp: 'program_counter', value: 1, sourceName: '映月-和泉渚' },
    };
  } else if (src.cardId === 'neutral_birds_fish') {
    state.pending = {
      kind: 'select_bird_fish_mode',
      player: active,
      prompt: '飞鸟与游鱼：选择 1 项效果（还可选择 2 次）',
      candidates: ['reduce', 'gain'],
      meta: { remaining: 2, sourceName: '飞鸟与游鱼' },
    };
  } else if (src.cardId === 'neutral_mood_barometer') {
    const roll = 1 + Math.floor(rand(state) * 6);
    addLog(state, `「心情晴雨表」：抛掷 6 面骰子 → ${roll} 点`, 'effect');
    switch (roll) {
      case 1:
        loseAura(state, active, 500, '「心情晴雨表」');
        break;
      case 2:
        addLog(state, '「心情晴雨表」：对手抽 1 张牌', 'effect');
        drawOne(state, other(active));
        break;
      case 3: {
        const own = unitsOf(state, active);
        if (own.length === 0) {
          addLog(state, '「心情晴雨表」：己方场上没有角色，退场效果不处理', 'system');
        } else {
          const chosen = own[Math.floor(rand(state) * own.length)];
          const loc = findUnit(state, chosen.uid);
          if (loc) retireUnitFromField(state, loc, '「心情晴雨表」');
        }
        break;
      }
      case 4: {
        const foe = unitsOf(state, other(active));
        if (foe.length === 0) {
          addLog(state, '「心情晴雨表」：敌方场上没有角色，退场效果不处理', 'system');
        } else {
          const chosen = foe[Math.floor(rand(state) * foe.length)];
          const loc = findUnit(state, chosen.uid);
          if (loc) retireUnitFromField(state, loc, '「心情晴雨表」');
        }
        break;
      }
      case 5:
        addLog(state, '「心情晴雨表」：自己抽 1 张牌', 'effect');
        drawOne(state, active);
        break;
      case 6:
        healHero(state, active, 500, '「心情晴雨表」');
        break;
      default:
        break;
    }
  } else if (src.cardId === 'neutral_sea_fog') {
    const ids = unitsOf(state, active).map((u) => u.uid);
    setTargetPending(
      state,
      active,
      '海雾：选择己方场上 1 个角色退场（随后选择获得喝彩指示物或为对方添加雾气）',
      ids,
      { op: 'sea_fog_retire', sourceUid: action.sourceUid, sourceName: '海雾' },
    );
  } else if (src.cardId === 'neutral_current_ionize') {
    const ids = unitsOf(state, active).map((u) => u.uid);
    setTargetPending(
      state,
      active,
      '洋流电离：选择己方场上 1 个角色休止（随后按己方场上休止角色数量选择效果）',
      ids,
      { op: 'ionize_rest', sourceUid: action.sourceUid, sourceName: '洋流电离' },
    );
  } else if (src.cardId === 'neutral_dawn_fog_moon_rain') {
    p.extraSummonsLeft = (p.extraSummonsLeft ?? 0) + 2;
    addLog(state, '「天明雾月雨」：这个回合可以额外进行 2 次角色登场', 'effect');
  } else if (src.cardId === 'mio_lake_fairy') {
    const opened = openDiscoverBlueSpell(state, active, '湖中仙女-月城澪');
    if (!opened) addLog(state, '「湖中仙女-月城澪」：没有可发现的蓝色法术卡', 'system');
  } else if (src.cardId === 'mio_moon_shadow') {
    openMoonShadowPay(state, active, action.sourceUid, '对影邀月-月城澪');
  } else if (src.cardId === 'mio_deep_sea_palace') {
    p.instantCopyQueue = [...(p.instantCopyQueue ?? []), 500];
    addLog(
      state,
      '「深海鱼宫-月城澪」：本回合下次使用即兴法术时，支付 500 点气场，将其 1 张复制加入手牌',
      'effect',
    );
  } else if (src.cardId === 'akane_opening_curtain') {
    const candidates = p.deck
      .filter((c) => CARD_MAP[c.cardId]?.type === 'instant')
      .map((c) => c.uid);
    state.pending = {
      kind: 'select_deck',
      player: active,
      prompt: '开幕曲-桐生茜：从卡组选择 1 张即兴法术卡置入手牌（随后将其 1 张复制洗回卡组）',
      candidates,
      meta: { searchInstantSpell: true, sourceName: '开幕曲-桐生茜', copyShuffledBack: 1 },
    };
  } else if (src.cardId === 'akane_hype_peak') {
    const prog = p.programs.find((c) => c && c.uid === action.sourceUid);
    if (prog) {
      prog.hypeStep = Math.max(200, (prog.hypeStep ?? 500) - 100);
      addLog(
        state,
        `节目「热调高潮」：1 效果的加码条件降至每获得 ${prog.hypeStep} 点即额外 +200 点`,
        'effect',
      );
    }
  } else if (src.cardId === 'akane_perfect_finale') {
    const self = unitsOf(state, active).find((u) => u.uid === action.sourceUid);
    if (!self) return null;
    const atk = atkOf(self);
    const dmg = Math.floor(atk / 1000) * 100;
    const heal = Math.floor(atk / 500) * 100;
    addLog(
      state,
      `「完美谢幕-桐生茜」：当前舞台能力 ${atk}，减少对方偶像 ${dmg} 点气场、为己方偶像回复 ${heal} 点气场（可超过上限）`,
      'effect',
    );
    if (dmg > 0) loseAura(state, other(active), dmg, '「完美谢幕-桐生茜」');
    if (!isEnded(state) && heal > 0) addAuraUncapped(state, active, heal, '「完美谢幕-桐生茜」');
  } else if (src.cardId === 'neutral_tide_rhythm') {
    const prog = p.programs.find((c) => c && c.uid === action.sourceUid);
    if (prog) {
      prog.tideCounters = (prog.tideCounters ?? 0) + 2;
      addLog(
        state,
        `节目「星潮节拍」：为这张卡添加 2 个潮汐指示物（当前 ${prog.tideCounters} 个，回合开始时每个恢复 100 点气场）`,
        'effect',
      );
    }
  } else if (src.cardId === 'neutral_composer_kanade') {
    const ids = unitsOf(state, active)
      .filter((u) => isResting(state, u) && u.cardId !== 'rinne_homecoming')
      .map((u) => u.uid);
    setTargetPending(
      state,
      active,
      '编曲家·奏太：选择要解除休止并本回合 +200 舞台能力的角色',
      ids,
      { op: 'wake_buff' },
    );
  } else if (src.cardId === 'red_maestro_rio') {
    const ids = unitsOf(state, active).filter((u) => u.marks > 0).map((u) => u.uid);
    setTargetPending(state, active, '指挥家·梨绪：选择摘除 1 枚喝彩标记的角色', ids, {
      op: 'maestro_transfer',
    });
  } else if (src.cardId === 'yellow_overdrive_queen') {
    const ids = unitsOf(state, active)
      .filter((u) => u.uid !== action.sourceUid)
      .map((u) => u.uid);
    setTargetPending(state, active, '超频主唱·煌：选择送入后台的另 1 个角色（换取本回合 +1500 与额外攻击）', ids, {
      op: 'queen_overdrive_sac',
      sourceUid: action.sourceUid,
    });
  } else if (src.cardId === 'neutral_star_conductor') {
    setTargetPending(
      state,
      active,
      '星见指挥·朔：选择本回合 +600/+600 并抽 1 张牌的角色',
      unitsOf(state, active).map((u) => u.uid),
      { op: 'temp_buff', value: 600, drawAfter: 1 },
    );
  }
  return null;
}

function handleUseHeroSkill(state: GameState): string | null {
  const err = getHeroSkillError(state);
  if (err) return err;
  const active = state.active;
  const p = state.players[active];
  const hero = HERO_MAP[p.heroId];
  p.heroSkillUsed = true;
  addLog(state, `「${nameOf(state, active)}」发动英雄技能「${hero.skillName}」`, 'effect');

  switch (p.heroId) {
    case 'hero_nagisa': {
      const ids = unitsOf(state, active)
        .filter((u) => u.marks >= 1)
        .map((u) => u.uid);
      setTargetPending(state, active, '报恩的回礼：选择要摘除 1 枚喝彩标记的友方角色', ids, {
        op: 'izumi_skill',
        sourceName: '报恩的回礼',
      });
      break;
    }
    case 'hero_mio': {
      addLog(state, `「${nameOf(state, active)}」发动「${hero.skillName}」：抽 1 张牌`, 'effect');
      drawOne(state, active);
      if (isEnded(state)) break;
      if (p.hand.length === 0) break;
      state.pending = {
        kind: 'select_hand_discard',
        player: active,
        prompt: `「${hero.skillName}」：选择 1 张手牌弃置（进入后台）`,
        candidates: p.hand.map((c) => c.uid),
        meta: { sourceName: hero.skillName },
      };
      break;
    }
    case 'hero_kihou': {
      addFog(state, other(active), 1, '「雾气弥漫」');
      break;
    }
    case 'hero_akane': {
      state.pending = {
        kind: 'select_akane_skill',
        player: active,
        prompt: '抉择：选择 1 项——自己场上的所有角色获得 200 舞台能力，或获得 200 舞台经验',
        candidates: ['atk', 'def'],
        meta: { sourceName: '抉择' },
      };
      break;
    }
    default:
      break;
  }
  return null;
}

// ────────────────────────── 待选结算 ──────────────────────────

function applyPendingOp(
  state: GameState,
  player: PlayerIndex,
  target: Unit,
  op: PendingOp,
  meta: PendingChoice['meta'],
): void {
  const value = meta?.value ?? 1;
  switch (op) {
    case 'add_mark': {
      addMarkToUnit(state, player, target);
      addLog(state, `为「${target.name}」放置 1 枚喝彩标记（${target.marks}/${maxMarksOf(target.cardId)}）`, 'effect');
      if (meta?.drawIfTwo) {
        const hasTwo = unitsOf(state, player).some((u) => u.marks >= 2);
        if (hasTwo && state.phase !== 'ended') {
          addLog(state, `「可爱宣言」：场上已有 2 枚喝彩标记的角色，抽 1 张牌`, 'effect');
          drawOne(state, player);
        }
      }
      break;
    }
    case 'temp_atk': {
      grantUnitStats(state, target, value, 0, { temp: true });
      addLog(state, `「${target.name}」本回合舞台能力 +${value}（当前 ${atkOf(target)}）`, 'effect');
      break;
    }
    case 'extra_attack': {
      target.extraAttacks += value;
      addLog(
        state,
        `「${target.name}」本回合可额外攻击 ${value} 次（本回合最多 ${1 + target.extraAttacks} 次）`,
        'effect',
      );
      break;
    }
    case 'temp_buff': {
      grantUnitStats(state, target, value, value, { temp: true });
      addLog(
        state,
        `「${target.name}」本回合 +${value}/+${value}（当前 ${atkOf(target)}/${defOf(target)}）`,
        'effect',
      );
      break;
    }
    case 'wake_buff': {
      const prevUntil = target.disabledUntilTurn;
      target.disabledUntilTurn = 0;
      target.enteredTurn = Math.min(target.enteredTurn, state.turnNumber - 1);
      grantUnitStats(state, target, 200, 0, { temp: true });
      addLog(
        state,
        `「编曲家·奏太」：解除「${target.name}」的休止状态（原冷却至 ${prevUntil}，当前回合 ${state.turnNumber}），本回合舞台能力 +200（当前 ${atkOf(target)}）`,
        'effect',
      );
      break;
    }
    case 'bloom_charm_buff': {
      const markSum = unitsOf(state, player).reduce((sum, u) => sum + u.marks, 0);
      const counterSum = cheerCountersOf(state, player);
      const total = markSum + counterSum;
      const buff = total * 200;
      if (buff > 0) grantUnitStats(state, target, buff, 0, { temp: true });
      if (!target.keywords.includes('charm')) {
        target.keywords.push('charm');
        target.tempKeywords = [...(target.tempKeywords ?? []), 'charm'];
      }
      addLog(
        state,
        `「荧光花海」：「${target.name}」获得 (${markSum}+${counterSum}) × 200 = ${buff} 点本回合舞台能力${target.keywords.includes('charm') ? '与迷人' : ''}`,
        'effect',
      );
      break;
    }
    case 'sac_heal_base':
    case 'sac_def_base': {
      const loc = findUnit(state, target.uid);
      if (!loc || loc.player !== player) break;
      const rawAtk = CARD_MAP[target.cardId]?.atk ?? target.baseAtk;
      const pl = state.players[loc.player];
      pl.units[loc.slot] = null;
      if (target.isToken) {
        addLog(state, `送入后台：Token「${target.name}」退场消失（非破坏）`, 'system');
      } else {
        pl.backstage.push({ uid: target.uid, cardId: target.cardId, owner: loc.player });
        addLog(state, `「${target.name}」被送入后台（非破坏，不触发谢幕），原本舞台能力 ${rawAtk}`, 'system');
      }
      if (op === 'sac_heal_base') {
        healHero(state, player, rawAtk, `「激昂共鸣」恢复气场`);
      } else {
        const gain = Math.floor(rawAtk / 2);
        const remainUnits = unitsOf(state, player);
        for (const u of remainUnits) grantUnitStats(state, u, 0, gain);
        addLog(state, `「同频共振」：己方场上 ${remainUnits.length} 个角色舞台经验永久 +${gain}`, 'effect');
      }
      break;
    }
    case 'grant_clearflow': {
      if (!target.keywords.includes('clearflow')) target.keywords.push('clearflow');
      addLog(state, `「澄音加持」：「${target.name}」获得「清透」`, 'effect');
      break;
    }
    case 'retire_unit_backstage': {
      const loc = findUnit(state, target.uid);
      if (!loc) break;
      const ownerP = state.players[loc.player];
      ownerP.units[loc.slot] = null;
      if (target.isToken) {
        addLog(state, `「清台指令」：临时单位「${target.name}」直接退场消失（非破坏）`, 'system');
      } else {
        ownerP.backstage.push({ uid: target.uid, cardId: target.cardId, owner: loc.player });
        addLog(state, `「清台指令」：「${target.name}」被直接送入后台退场（非破坏，不触发谢幕）`, 'effect');
      }
      break;
    }
    case 'bounce_unit_hand': {
      const loc = findUnit(state, target.uid);
      if (!loc) break;
      const ownerP = state.players[loc.player];
      ownerP.units[loc.slot] = null;
      if (target.isToken) {
        addLog(state, `「临时撤场」：Token「${target.name}」退场消失（不进入手牌）`, 'system');
      } else {
        addCardToHand(state, loc.player, { uid: target.uid, cardId: target.cardId, owner: loc.player });
        addLog(state, `「临时撤场」：「${target.name}」被弹回持有者手牌（非破坏，不触发谢幕）`, 'effect');
      }
      break;
    }
    case 'transfer_mark': {
      const nextIds = unitsOf(state, player)
        .filter((u) => u.uid !== target.uid && u.marks < maxMarksOf(u.cardId))
        .map((u) => u.uid);
      setTargetPending(state, player, '应援传递：选择接收 1 枚喝彩标记的友方角色', nextIds, {
        op: 'transfer_mark_dest',
        sourceUid: target.uid,
      });
      break;
    }
    case 'transfer_mark_dest': {
      const srcLoc = findUnit(state, meta?.sourceUid ?? '');
      if (srcLoc && srcLoc.unit.marks > 0) {
        srcLoc.unit.marks -= 1;
      }
      addMarkToUnit(state, player, target);
      const emptied = srcLoc ? srcLoc.unit.marks === 0 : false;
      addLog(
        state,
        `「应援传递」：将 1 枚喝彩标记传递给「${target.name}」${emptied ? '，原角色标记归零，抽 1 张牌' : ''}`,
        'effect',
      );
      if (emptied && state.phase !== 'ended') drawOne(state, player);
      break;
    }
    case 'maestro_transfer': {
      target.marks = Math.max(0, target.marks - 1);
      addLog(state, `「指挥家·梨绪」：摘除「${target.name}」的 1 枚喝彩标记`, 'effect');
      const progs = state.players[player].programs
        .filter((c): c is CardInstance => c !== null)
        .map((c) => c.uid);
      if (progs.length > 0) {
        state.pending = {
          kind: 'select_program',
          player,
          prompt: '指挥家·梨绪：选择接收 1 个喝彩指示物的节目法术',
          candidates: progs,
          meta: { programOp: 'maestro_counter', value: 1, sourceName: '指挥家·梨绪' },
        };
      } else {
        addLog(state, '「指挥家·梨绪」：场上没有节目法术，改为抽 1 张牌', 'effect');
        drawOne(state, player);
      }
      break;
    }
    case 'queen_overdrive_sac': {
      const sacLoc = findUnit(state, target.uid);
      if (sacLoc) {
        const ownerP = state.players[sacLoc.player];
        ownerP.units[sacLoc.slot] = null;
        if (target.isToken) {
          addLog(state, `「超频主唱·煌」：临时单位「${target.name}」退场成为超频能量`, 'effect');
        } else {
          ownerP.backstage.push({ uid: target.uid, cardId: target.cardId, owner: sacLoc.player });
          addLog(state, `「超频主唱·煌」：「${target.name}」被送入后台化为超频能量（非破坏，不触发谢幕）`, 'effect');
        }
      }
      const queenLoc = meta?.sourceUid ? findUnit(state, meta.sourceUid) : undefined;
      if (queenLoc) {
        queenLoc.unit.extraAttacks += 1;
        grantUnitStats(state, queenLoc.unit, 1500, 0, { temp: true });
        addLog(state, `「超频主唱·煌」：舞台能力本回合 +1500（当前 ${atkOf(queenLoc.unit)}），并可额外攻击 1 次`, 'effect');
      }
      break;
    }
    case 'disable': {
      target.disabledUntilTurn = state.turnNumber + 2;
      addLog(
        state,
        `「${target.name}」被休止，直到「${nameOf(state, player)}」的下回合开始（不能攻击、不能切换表示）`,
        'effect',
      );
      if (meta?.drawIfAttack && target.position === 'attack' && state.phase !== 'ended') {
        addLog(state, `「苍色视线」：目标为攻击表示，抽 1 张牌`, 'effect');
        drawOne(state, player);
      }
      break;
    }
    case 'destroy': {
      addLog(state, `效果破坏「${target.name}」`, 'effect');
      destroyUnits(state, [target], 'effect');
      if (meta?.drawIfTwoDefense && state.phase !== 'ended') {
        const defenseCount = unitsOf(state, player).filter((u) => u.position === 'defense').length;
        if (defenseCount >= 2) {
          addLog(state, `「澪·冷静谢幕」：控制 2 个以上守备表示角色，抽 1 张牌`, 'effect');
          drawOne(state, player);
        }
      }
      break;
    }
    // ── M2 新待选操作 ──
    case 'temp_def': {
      grantUnitStats(state, target, 0, value, { temp: true });
      addLog(state, `「${target.name}」本回合舞台经验 +${value}（当前 ${defOf(target)}）`, 'effect');
      break;
    }
    case 'mark_extra': {
      target.extraAttacks += 1;
      grantUnitStats(state, target, value, 0, { temp: true });
      addLog(
        state,
        `「${target.name}」本回合可额外攻击 1 次，且舞台能力 +${value}（当前 ${atkOf(target)}）`,
        'effect',
      );
      break;
    }
    case 'temp_atk_extra': {
      grantUnitStats(state, target, value, 0, { temp: true });
      target.extraAttacks += 1;
      addLog(
        state,
        `「${target.name}」本回合舞台能力 +${value}，且可额外攻击 1 次（当前 ${atkOf(target)}）`,
        'effect',
      );
      break;
    }
    case 'extra_attack_haste': {
      target.extraAttacks += 1;
      let bonus = '';
      if (target.keywords.includes('haste')) {
        grantUnitStats(state, target, value, 0, { temp: true });
        bonus = `；速演加成舞台能力 +${value}（当前 ${atkOf(target)}）`;
      }
      addLog(state, `「${target.name}」本回合可额外攻击 1 次${bonus}`, 'effect');
      break;
    }
    case 'backstage_draw': {
      const loc = findUnit(state, target.uid);
      if (!loc) break;
      const ownerP = state.players[loc.player];
      ownerP.units[loc.slot] = null;
      if (target.isToken) {
        addLog(state, `「${target.name}」Token 退场消失（非破坏）`, 'system');
      } else {
        ownerP.backstage.push({ uid: target.uid, cardId: target.cardId, owner: loc.player });
        addLog(state, `「${target.name}」被送入后台（非破坏）`, 'system');
      }
      break;
    }
    case 'send_self_then_enemy': {
      const loc = findUnit(state, target.uid);
      if (!loc) break;
      const ownerP = state.players[loc.player];
      ownerP.units[loc.slot] = null;
      if (target.isToken) {
        addLog(state, `「光雾」：「${target.name}」Token 退场消失（非破坏）`, 'system');
      } else {
        ownerP.backstage.push({ uid: target.uid, cardId: target.cardId, owner: loc.player });
        addLog(state, `「光雾」：「${target.name}」被送入后台（非破坏）`, 'system');
      }
      if (state.phase === 'ended') break;
      const enemies = unitsOf(state, other(loc.player)).map((u) => u.uid);
      setTargetPending(state, player, '光雾：选择要送入后台的敌方角色', enemies, {
        op: 'send_enemy_backstage',
      });
      break;
    }
    case 'send_enemy_backstage': {
      const loc = findUnit(state, target.uid);
      if (!loc) break;
      const ownerP = state.players[loc.player];
      ownerP.units[loc.slot] = null;
      if (target.isToken) {
        addLog(state, `「光雾」：「${target.name}」Token 退场消失（非破坏）`, 'system');
      } else {
        ownerP.backstage.push({ uid: target.uid, cardId: target.cardId, owner: loc.player });
        addLog(state, `「光雾」：「${target.name}」被送入其持有者的后台（非破坏）`, 'system');
      }
      break;
    }
    case 'bounce_enemy_draw': {
      const loc = findUnit(state, target.uid);
      if (!loc) break;
      const ownerP = state.players[loc.player];
      ownerP.units[loc.slot] = null;
      if (target.isToken) {
        addLog(state, `「${target.name}」Token 退场消失（非破坏）`, 'system');
      } else {
        ownerP.backstage.push({ uid: target.uid, cardId: target.cardId, owner: loc.player });
        addLog(state, `「${target.name}」被退回持有者后台（非破坏）`, 'system');
      }
      break;
    }
    case 'make_token_copy': {
      const atk = atkOf(target);
      const def = defOf(target);
      addLog(state, `「双生替身」复制「${target.name}」的当前数值（${atk}/${def}）`, 'effect');
      summonToken(state, player, 'token_copy', {
        atk,
        def,
        name: '替身',
        text: `复制「${target.name}」的当前舞台能力与舞台经验（${atk}/${def}），守备表示登场，无效果。`,
      });
      break;
    }
    case 'rest_buff': {
      const wasResting = isResting(state, target);
      if (wasResting) {
        const atkGain = meta?.restAtk ?? 400;
        const defGain = meta?.restDef ?? 600;
        grantUnitStats(state, target, atkGain, defGain);
        addLog(
          state,
          `「课无忧」：「${target.name}」原本已处于休止状态，改为获得 +${atkGain}/+${defGain}（当前 ${atkOf(target)}/${defOf(target)}）`,
          'effect',
        );
      } else {
        target.disabledUntilTurn = Math.max(target.disabledUntilTurn, state.turnNumber + 2);
        const atkGain = value;
        const defGain = meta?.defValue ?? 300;
        grantUnitStats(state, target, atkGain, defGain);
        addLog(
          state,
          `「课无忧」：「${target.name}」进入休止状态（直到「${nameOf(state, player)}」的下回合开始），并获得 +${atkGain}/+${defGain}（当前 ${atkOf(target)}/${defOf(target)}）`,
          'effect',
        );
      }
      break;
    }
    case 'wakeup_rest': {
      target.disabledUntilTurn = Math.max(target.disabledUntilTurn, state.turnNumber + 2);
      grantUnitStats(state, target, 200, 200);
      addLog(
        state,
        `「不想起床」：「${target.name}」进入休止状态（直到「${nameOf(state, player)}」的下回合开始），并获得 +200/+200（当前 ${atkOf(target)}/${defOf(target)}）`,
        'effect',
      );
      const p = state.players[player];
      const sameColorChars = p.deck.filter((c) => {
        const d = CARD_MAP[c.cardId];
        return !!d && d.type === 'character' && d.color === target.color;
      });
      if (sameColorChars.length > 0) {
        const chosen = sameColorChars[Math.floor(rand(state) * sameColorChars.length)];
        const di = p.deck.findIndex((c) => c.uid === chosen.uid);
        if (di >= 0) p.deck.splice(di, 1);
        chosen.bonusAtk = (chosen.bonusAtk ?? 0) + 200;
        chosen.bonusDef = (chosen.bonusDef ?? 0) + 200;
        addCardToHand(state, player, chosen);
        addLog(
          state,
          `「不想起床」：从卡组随机将同色角色卡「${CARD_MAP[chosen.cardId]?.name ?? '角色卡'}」加入手牌，并使其获得 +200/+200`,
          'effect',
        );
      } else {
        addLog(state, `「不想起床」：卡组中没有与「${target.name}」同色的角色卡`, 'system');
      }
      break;
    }
    case 'tea_haste': {
      if (!target.keywords.includes('haste')) target.keywords.push('haste');
      grantUnitStats(state, target, value, 0);
      addLog(
        state,
        `「请用清茶」：「${target.name}」获得速演，舞台能力 +${value}（当前 ${atkOf(target)}）`,
        'effect',
      );
      break;
    }
    case 'arc_bounce': {
      const loc = findUnit(state, target.uid);
      if (!loc) break;
      const ownerP = state.players[loc.player];
      const atk = atkOf(loc.unit);
      const def = defOf(loc.unit);
      ownerP.units[loc.slot] = null;
      if (loc.unit.isToken) {
        addLog(state, `「雾间电弧」：「${loc.unit.name}」Token 退场消失（非破坏）`, 'system');
      } else {
        ownerP.backstage.push({ uid: loc.unit.uid, cardId: loc.unit.cardId, owner: loc.player });
        addLog(state, `「雾间电弧」：「${loc.unit.name}」被送入后台（非破坏）`, 'system');
      }
      state.pending = {
        kind: 'select_arc_mode',
        player,
        prompt: '雾间电弧：选择 1 项效果生效',
        candidates: ['token', 'spell'],
        meta: { tokenAtk: atk, tokenDef: def, sourceName: '雾间电弧' },
      };
      break;
    }
    case 'izumi_skill': {
      target.marks = Math.max(0, target.marks - 1);
      addLog(
        state,
        `「报恩的回礼」：摘除「${target.name}」的 1 枚喝彩标记（剩余 ${target.marks} 枚）`,
        'effect',
      );
      state.pending = {
        kind: 'select_nagisa_mode',
        player,
        prompt: '报恩的回礼：选择 1 项效果',
        candidates: ['heal', 'draw'],
        meta: { sourceName: '报恩的回礼' },
      };
      break;
    }
    case 'turn_add_mark': {
      const added = addMarkToUnit(state, player, target, 1);
      addLog(
        state,
        added > 0
          ? `「回转光流」：为「${target.name}」添加 1 枚喝彩标记（${target.marks}/${maxMarksOf(target.cardId)}）`
          : `「回转光流」：「${target.name}」喝彩标记已达上限`,
        'effect',
      );
      break;
    }
    case 'turn_remove_mark': {
      target.marks = Math.max(0, target.marks - 1);
      const p = state.players[player];
      const prog = p.programs.find((c) => c && c.uid === meta?.sourceUid);
      if (prog) {
        prog.cheerCounters = (prog.cheerCounters ?? 0) + 1;
        addLog(
          state,
          `「回转光流」：摘除「${target.name}」的 1 枚喝彩标记，为自身添加 1 个喝彩指示物（当前 ${prog.cheerCounters} 个）`,
          'effect',
        );
      } else {
        addLog(state, `「回转光流」：摘除「${target.name}」的 1 枚喝彩标记`, 'effect');
      }
      break;
    }
    case 'care_rest': {
      target.disabledUntilTurn = Math.max(target.disabledUntilTurn, state.turnNumber + 2);
      addLog(
        state,
        `「呵护」：「${target.name}」进入休止状态（直到你的下回合开始）`,
        'effect',
      );
      const p = state.players[player];
      const spells = p.deck.filter((c) => {
        const d = CARD_MAP[c.cardId];
        return !!d && d.type !== 'character' && d.color === target.color;
      });
      if (spells.length > 0) {
        state.pending = {
          kind: 'select_deck',
          player,
          prompt: `呵护：从卡组选择 1 张与「${target.name}」相同颜色的法术卡加入手牌`,
          candidates: spells.map((c) => c.uid),
          meta: { searchColor: target.color, searchSpell: true, sourceName: '呵护' },
        };
      } else {
        addLog(
          state,
          `「呵护」：卡组中没有与「${target.name}」相同颜色的法术卡`,
          'system',
        );
      }
      break;
    }
    case 'sea_fog_retire': {
      const relay = CARD_MAP[target.cardId]?.relay ?? 0;
      const loc = findUnit(state, target.uid);
      if (loc) retireUnitFromField(state, loc, '「海雾」');
      addLog(
        state,
        `「海雾」：「${target.name}」的登场所需交接数为 ${relay}`,
        'effect',
      );
      if (relay > 0) {
        state.pending = {
          kind: 'select_sea_fog_mode',
          player,
          prompt: `海雾：选择 1 项效果（该角色登场所需交接数为 ${relay}）`,
          candidates: ['counter', 'fog'],
          meta: { value: relay, sourceUid: meta?.sourceUid, sourceName: '海雾' },
        };
      } else {
        addLog(state, '「海雾」：该角色不需要交接，没有可获得的喝彩指示物或雾气', 'system');
      }
      break;
    }
    case 'ionize_rest': {
      target.disabledUntilTurn = Math.max(target.disabledUntilTurn, state.turnNumber + 2);
      addLog(
        state,
        `「洋流电离」：「${target.name}」进入休止状态（直到你的下回合开始）`,
        'effect',
      );
      const resting = unitsOf(state, player).filter((u) => isResting(state, u)).length;
      addLog(
        state,
        `「洋流电离」：己方场上休止角色 ${resting} 个，获得 ${resting} 次选择机会`,
        'effect',
      );
      openIonizeChoice(state, player, meta?.sourceUid ?? '', resting);
      break;
    }
    default:
      break;
  }
}

function handleResolvePending(
  state: GameState,
  action: Extract<GameAction, { type: 'RESOLVE_PENDING' }>,
): string | null {
  const pending = state.pending;
  if (!pending) return '当前没有需要选择的效果';
  if (!pending.candidates.includes(action.uid)) return '无效的选择';

  if (pending.kind === 'select_deck') {
    const p = state.players[pending.player];
    const idx = p.deck.findIndex((c) => c.uid === action.uid);
    if (idx < 0) return '该卡已不在卡组';
    const card = p.deck[idx];
    const def = CARD_MAP[card.cardId];
    const filterNames = pending.meta?.searchNameIncludes;
    const filterColor = pending.meta?.searchColor;
    const filterType = pending.meta?.searchType;
    if (
      !def ||
      (filterType && def.type !== filterType) ||
      (filterColor && def.color !== filterColor) ||
      (filterNames && !filterNames.some((n) => def.name.includes(n))) ||
      (pending.meta?.searchSpell && def.type === 'character') ||
      (pending.meta?.searchInstantSpell && def.type !== 'instant') ||
      (pending.meta?.searchProgramOrField && def.type !== 'program' && def.type !== 'field') ||
      (pending.meta?.excludeCardId && def.id === pending.meta.excludeCardId) ||
      (pending.meta?.searchCheerSpell &&
        (def.type === 'character' ||
          !(def.text.includes('喝彩标记') || def.text.includes('喝彩指示物'))))
    ) {
      return '无效的选择';
    }
    const source = pending.meta?.sourceName ?? '检索';
    if (pending.meta?.keepInDeck) {
      state.pending = null;
      const copies = pending.meta.copyToHand ?? 0;
      for (let i = 0; i < copies; i += 1) {
        addCardToHand(state, pending.player, {
          uid: `c${state.nextUid++}`,
          cardId: card.cardId,
          owner: pending.player,
        });
      }
      addLog(
        state,
        `「${source}」：从卡组选择「${def.name}」，将它的 ${copies} 张复制加入手牌（原卡留在卡组）`,
        'effect',
      );
      return null;
    }
    p.deck.splice(idx, 1);
    state.pending = null;
    if (pending.meta?.toBackstage) {
      p.backstage.push(card);
      addLog(state, `「${source}」：从卡组将角色卡「${def.name}」送入后台（非破坏），随后抽 1 张牌`, 'effect');
      if (state.phase !== 'ended') drawOne(state, pending.player);
      return null;
    }
    addCardToHand(state, pending.player, card);
    addLog(state, `「${source}」：从卡组将「${def.name}」加入手牌`, 'effect');
    const backCopies = pending.meta?.copyShuffledBack ?? 0;
    if (backCopies > 0 && state.phase !== 'ended') {
      for (let i = 0; i < backCopies; i += 1) {
        p.deck.push({ uid: `c${state.nextUid++}`, cardId: card.cardId, owner: pending.player });
      }
      shuffle(state, p.deck);
      addLog(state, `「${source}」：将「${def.name}」的 ${backCopies} 张复制洗回卡组`, 'effect');
    }
    if (
      pending.meta?.fogIfNameIncludes &&
      def.name.includes(pending.meta.fogIfNameIncludes) &&
      state.phase !== 'ended'
    ) {
      addFog(state, other(pending.player), pending.meta.fogAmount ?? 0, `「${source}」`);
    }
    if (pending.meta?.echoBuffPerResting !== undefined && state.phase !== 'ended') {
      const resting = countRestingAll(state);
      state.pending = {
        kind: 'select_stat_buff',
        player: pending.player,
        prompt: `雷鸣余韵：为「${def.name}」选择 1 项强化（当前场上休止角色 ${resting} 个）`,
        candidates: ['atk', 'def'],
        meta: {
          targetUid: card.uid,
          buffPerResting: pending.meta.echoBuffPerResting,
          sourceName: source,
        },
      };
    }
    if (pending.meta?.drawAfter && state.phase !== 'ended') {
      addLog(state, `「${source}」：抽 ${pending.meta.drawAfter} 张牌`, 'effect');
      drawCards(state, pending.player, pending.meta.drawAfter);
    }
    return null;
  }

  if (pending.kind === 'discover') {
    const def = CARD_MAP[action.uid];
    const pool = pending.meta?.discoverPool ?? 'blueSpell';
    const poolDefs =
      pool === 'akaneBlueInstant'
        ? discoverBlueInstantForAkanePool()
        : pool === 'akaneUsedInstant'
          ? akaneUsedInstantCandidates(state, pending.player)
              .map((id) => CARD_MAP[id])
              .filter((d): d is CardDef => !!d)
          : pool === 'neutralSpell'
            ? discoverNeutralSpellPool('neutral_song_request')
            : discoverBlueSpellPool();
    if (!def || !poolDefs.some((c) => c.id === def.id)) return '无效的选择';
    state.pending = null;
    const p = state.players[pending.player];
    const sourceName = pending.meta?.sourceName ?? '发现';
    const card: CardInstance = { uid: `c${state.nextUid++}`, cardId: def.id, owner: pending.player };
    addCardToHand(state, pending.player, card);
    addLog(state, `「${sourceName}」：发现并选择「${def.name}」加入手牌`, 'effect');
    const shuffleCopies = pending.meta?.shuffleCopies ?? 0;
    if (shuffleCopies > 0) {
      for (let i = 0; i < shuffleCopies; i += 1) {
        p.deck.push({ uid: `c${state.nextUid++}`, cardId: def.id, owner: pending.player });
      }
      shuffle(state, p.deck);
      addLog(state, `「${sourceName}」：将「${def.name}」的 ${shuffleCopies} 张复制洗入牌库`, 'effect');
    }
    if (pending.meta?.spreadCopies) {
      p.deck.push({ uid: `c${state.nextUid++}`, cardId: def.id, owner: pending.player });
      shuffle(state, p.deck);
      p.backstage.push({ uid: `c${state.nextUid++}`, cardId: def.id, owner: pending.player });
      addLog(state, `「${sourceName}」：将「${def.name}」的复制分别置入牌库与后台`, 'effect');
    }
    return null;
  }

  if (pending.kind === 'select_hand_discard') {
    const p = state.players[pending.player];
    const idx = p.hand.findIndex((c) => c.uid === action.uid);
    if (idx < 0) return '该手牌已不在手中';
    state.pending = null;
    const [card] = p.hand.splice(idx, 1);
    p.backstage.push(card);
    addLog(
      state,
      `「${pending.meta?.sourceName ?? '效果'}」：弃置手牌「${CARD_MAP[card.cardId]?.name ?? '卡牌'}」进入后台`,
      'effect',
    );
    return null;
  }

  if (pending.kind === 'select_pay_tier') {
    const p = state.players[pending.player];
    const tier = Number(action.uid);
    if (!Number.isFinite(tier) || tier <= 0) return '无效的选择';
    const loc = pending.meta?.sourceUid ? findUnit(state, pending.meta.sourceUid) : null;
    if (!loc) return '目标角色已不在场上';
    if (p.aura <= tier) return '气场不足，无法支付该档位';
    state.pending = null;
    const sourceName = pending.meta?.sourceName ?? '对影邀月-月城澪';
    loseAura(state, pending.player, tier, `「${sourceName}」`);
    if (isEnded(state)) return null;
    grantUnitStats(state, loc.unit, tier, tier);
    addLog(
      state,
      `「${loc.unit.name}」：支付 ${tier} 点气场，舞台能力 / 舞台经验 +${tier}（当前 ${atkOf(loc.unit)}/${defOf(loc.unit)}）`,
      'effect',
    );
    if (isCriticalAura(p.aura, MAX_AURA)) {
      if (!loc.unit.keywords.includes('charm')) {
        loc.unit.keywords.push('charm');
        addLog(
          state,
          `「${loc.unit.name}」：垂危生效（己方气场 ${p.aura} ＜ ${MAX_AURA / 2}），获得「迷人」`,
          'effect',
        );
      }
    }
    return null;
  }

  if (pending.kind === 'select_cook_mode') {
    if (action.uid !== 'mark' && action.uid !== 'heal') return '无效的选择';
    const unitUid = pending.meta?.sourceUid;
    const remaining = pending.meta?.remaining ?? 1;
    if (!unitUid) return '无效的选择';
    state.pending = null;
    applyCookChoice(state, pending.player, unitUid, action.uid, remaining - 1);
    return null;
  }

  if (pending.kind === 'select_turn_mode') {
    if (action.uid !== 'add' && action.uid !== 'remove') return '无效的选择';
    const friendly = unitsOf(state, pending.player);
    const ids =
      action.uid === 'add'
        ? friendly.filter((u) => u.marks < maxMarksOf(u.cardId)).map((u) => u.uid)
        : friendly.filter((u) => u.marks >= 1).map((u) => u.uid);
    if (ids.length === 0) return '没有符合条件的目标角色';
    state.pending = {
      kind: 'select_target',
      player: pending.player,
      prompt:
        action.uid === 'add'
          ? '回转光流：选择要添加 1 枚喝彩标记的友方角色'
          : '回转光流：选择要摘除 1 枚喝彩标记的友方角色',
      candidates: ids,
      meta: {
        op: action.uid === 'add' ? 'turn_add_mark' : 'turn_remove_mark',
        sourceUid: pending.meta?.sourceUid,
        sourceName: '回转光流',
      },
    };
    return null;
  }

  if (pending.kind === 'select_nagisa_mode') {
    if (action.uid !== 'heal' && action.uid !== 'draw') return '无效的选择';
    state.pending = null;
    if (action.uid === 'heal') {
      healHero(state, pending.player, 500, '「报恩的回礼」');
    } else {
      addLog(state, '「报恩的回礼」：抽 1 张牌', 'effect');
      drawOne(state, pending.player);
    }
    return null;
  }

  if (pending.kind === 'select_program') {
    // 在双方场上定位节目 / 场地法术
    let loc:
      | { owner: PlayerIndex; zone: 'program'; idx: number; card: CardInstance }
      | { owner: PlayerIndex; zone: 'field'; card: CardInstance }
      | null = null;
    for (const pi of [0, 1] as const) {
      const pl = state.players[pi];
      const idx = pl.programs.findIndex((c) => c !== null && c.uid === action.uid);
      if (idx >= 0) {
        loc = { owner: pi, zone: 'program', idx, card: pl.programs[idx]! };
        break;
      }
      if (pl.field && pl.field.uid === action.uid) {
        loc = { owner: pi, zone: 'field', card: pl.field };
        break;
      }
    }
    if (!loc) return '目标法术卡已不在场上';
    state.pending = null;
    const sourceName = pending.meta?.sourceName ?? '效果';
    if (pending.meta?.programOp === 'destroy_spell') {
      const ownerP = state.players[loc.owner];
      if (loc.zone === 'program') ownerP.programs[loc.idx] = null;
      else ownerP.field = null;
      ownerP.backstage.push(loc.card);
      const zoneLabel = loc.zone === 'program' ? '节目' : '场地';
      addLog(
        state,
        `「${sourceName}」：破坏${zoneLabel}「${CARD_MAP[loc.card.cardId]?.name ?? '法术卡'}」并送入持有者后台`,
        'effect',
      );
      return null;
    }
    if (loc.zone !== 'program' || loc.owner !== pending.player) return '无效的选择';
    const n = pending.meta?.value ?? 1;
    loc.card.cheerCounters = (loc.card.cheerCounters ?? 0) + n;
    addLog(
      state,
      `「${sourceName}」：为节目「${CARD_MAP[loc.card.cardId]?.name ?? '节目'}」放置 ${n} 枚喝彩指示物（当前 ${loc.card.cheerCounters} 枚）`,
      'effect',
    );
    if (pending.meta?.programOp === 'maestro_counter' && !isEnded(state)) {
      const totalCounters = cheerCountersOf(state, pending.player);
      if (totalCounters >= 4) {
        addLog(state, `「指挥家·梨绪」：喝彩指示物合计已达 ${totalCounters} 个（≥4），额外抽 1 张牌`, 'effect');
        drawOne(state, pending.player);
      }
    }
    return null;
  }

  if (pending.kind === 'select_bird_fish_mode') {
    if (action.uid !== 'reduce' && action.uid !== 'gain') return '无效的选择';
    const remaining = pending.meta?.remaining ?? 1;
    state.pending = null;
    applyBirdFishChoice(state, pending.player, action.uid, remaining - 1);
    return null;
  }

  if (pending.kind === 'select_shopping_mode') {
    if (!(pending.candidates as string[]).includes(action.uid)) return '无效的选择';
    const remaining = pending.meta?.remaining ?? 1;
    state.pending = null;
    resolveShoppingChoice(state, pending.player, action.uid, pending.candidates, remaining - 1);
    return null;
  }

  if (pending.kind === 'select_zone_card') {
    const p = state.players[pending.player];
    const stage = pending.meta?.zoneStage ?? 'character';
    const sourceName = pending.meta?.sourceName ?? '合宿日的早餐';
    const dIdx = p.deck.findIndex((c) => c.uid === action.uid);
    const bIdx = p.backstage.findIndex((c) => c.uid === action.uid);
    if (dIdx < 0 && bIdx < 0) return '该卡已不在卡组或后台';
    const card = dIdx >= 0 ? p.deck[dIdx] : p.backstage[bIdx];
    const def = CARD_MAP[card.cardId];
    const ok =
      !!def &&
      (stage === 'character' ? def.type === 'character' : def.type !== 'character');
    if (!ok) return '无效的选择';
    if (dIdx >= 0) p.deck.splice(dIdx, 1);
    else p.backstage.splice(bIdx, 1);
    addCardToHand(state, pending.player, card);
    addLog(
      state,
      `「${sourceName}」：从${dIdx >= 0 ? '卡组' : '后台'}将${stage === 'character' ? '角色卡' : '法术卡'}「${def!.name}」加入手牌`,
      'effect',
    );
    if (stage === 'character') {
      const spellIds = [...p.deck, ...p.backstage]
        .filter((c) => {
          if (c.uid === pending.meta?.sourceUid) return false; // 不把正在结算的「合宿日的早餐」本身拿回手牌
          const d = CARD_MAP[c.cardId];
          return !!d && d.type !== 'character';
        })
        .map((c) => c.uid);
      if (spellIds.length > 0) {
        state.pending = {
          kind: 'select_zone_card',
          player: pending.player,
          prompt: '合宿日的早餐：从卡组或后台选择 1 张法术卡加入手牌',
          candidates: spellIds,
          meta: { zoneStage: 'spell', sourceName },
        };
      } else {
        state.pending = null;
      }
    } else {
      state.pending = null; // 法术卡选择完毕，结束结算
    }
    return null;
  }

  if (pending.kind === 'select_sea_fog_mode') {
    if (action.uid !== 'counter' && action.uid !== 'fog') return '无效的选择';
    const n = pending.meta?.value ?? 0;
    state.pending = null;
    if (action.uid === 'counter') {
      const p = state.players[pending.player];
      const prog = p.programs.find((c) => c && c.uid === pending.meta?.sourceUid);
      if (prog) {
        prog.cheerCounters = (prog.cheerCounters ?? 0) + n;
        addLog(
          state,
          `「海雾」：为自身添加 ${n} 个喝彩指示物（当前 ${prog.cheerCounters} 个）`,
          'effect',
        );
      }
    } else {
      addFog(state, other(pending.player), n, '「海雾」');
    }
    return null;
  }

  if (pending.kind === 'select_ionize_mode') {
    if (!pending.candidates.includes(action.uid)) return '无效的选择';
    const p = state.players[pending.player];
    const remaining = pending.meta?.remaining ?? 1;
    const sourceUid = pending.meta?.sourceUid ?? '';
    const sourceName = pending.meta?.sourceName ?? '洋流电离';
    if (action.uid === 'char') {
      const cands = ionizeBackstageCandidates(state, pending.player);
      if (cands.length === 0) return '后台没有符合条件的角色卡';
      state.pending = {
        kind: 'select_ionize_char',
        player: pending.player,
        prompt: '洋流电离：选择 1 张后台角色卡加入手牌',
        candidates: cands,
        meta: { remaining: remaining - 1, sourceUid, sourceName },
      };
      return null;
    }
    state.pending = null;
    if (action.uid === 'draw') {
      addLog(state, `「${sourceName}」：抽 1 张牌`, 'effect');
      drawOne(state, pending.player);
    } else if (action.uid === 'counter') {
      const prog = p.programs.find((c) => c && c.uid === sourceUid);
      if (prog) {
        prog.cheerCounters = (prog.cheerCounters ?? 0) + 1;
        addLog(
          state,
          `「${sourceName}」：为自身添加 1 个喝彩指示物（当前 ${prog.cheerCounters} 个）`,
          'effect',
        );
      }
    } else if (action.uid === 'reduce') {
      loseAura(state, other(pending.player), 400, `「${sourceName}」`);
    }
    if (!isEnded(state) && remaining - 1 > 0) {
      openIonizeChoice(state, pending.player, sourceUid, remaining - 1);
    }
    return null;
  }

  if (pending.kind === 'select_ionize_char') {
    const p = state.players[pending.player];
    const idx = p.backstage.findIndex((c) => c.uid === action.uid);
    if (idx < 0) return '该卡已不在后台';
    const card = p.backstage[idx];
    const def = CARD_MAP[card.cardId];
    if (
      !def ||
      def.type !== 'character' ||
      !UNSETTLED_WEATHER_MEMBERS.some((n) => def.name.replace(/\s+/g, '').includes(n))
    ) {
      return '无效的选择';
    }
    p.backstage.splice(idx, 1);
    addCardToHand(state, pending.player, card);
    addLog(
      state,
      `「${pending.meta?.sourceName ?? '洋流电离'}」：从后台将「${def.name}」加入手牌`,
      'effect',
    );
    const remaining = pending.meta?.remaining ?? 0;
    state.pending = null;
    if (remaining > 0 && !isEnded(state)) {
      openIonizeChoice(state, pending.player, pending.meta?.sourceUid ?? '', remaining);
    }
    return null;
  }

  if (pending.kind === 'select_study_mode') {
    if (action.uid !== 'atk' && action.uid !== 'draw') return '无效的选择';
    if (action.uid === 'atk') {
      const ids = unitsOf(state, pending.player).map((u) => u.uid);
      if (ids.length === 0) return '没有友方角色';
      state.pending = {
        kind: 'select_target',
        player: pending.player,
        prompt: '学识修行：选择直到回合结束舞台能力 +1000 的友方角色',
        candidates: ids,
        meta: { op: 'temp_atk', value: 1000, sourceName: '学识修行' },
      };
      return null;
    }
    state.pending = null;
    const p = state.players[pending.player];
    const charCandidates = p.deck.filter((c) => CARD_MAP[c.cardId]?.type === 'character');
    if (charCandidates.length > 0) {
      const drawn = charCandidates[Math.floor(rand(state) * charCandidates.length)];
      const di = p.deck.findIndex((c) => c.uid === drawn.uid);
      if (di >= 0) p.deck.splice(di, 1);
      drawn.bonusAtk = (drawn.bonusAtk ?? 0) + 400;
      drawn.bonusDef = (drawn.bonusDef ?? 0) + 200;
      addCardToHand(state, pending.player, drawn);
      addLog(
        state,
        `「学识修行」：从卡组随机将角色卡「${CARD_MAP[drawn.cardId]?.name ?? '角色卡'}」加入手牌，并使其获得 +400/+200`,
        'effect',
      );
    } else {
      addLog(state, `「学识修行」：卡组中没有角色卡`, 'system');
    }
    return null;
  }

  if (pending.kind === 'select_arc_mode') {
    if (action.uid !== 'token' && action.uid !== 'spell') return '无效的选择';
    const p = state.players[pending.player];
    state.pending = null;
    if (action.uid === 'token') {
      const atk = pending.meta?.tokenAtk ?? 0;
      const def = pending.meta?.tokenDef ?? 0;
      const tokenUnit = summonToken(state, pending.player, 'token_sub', {
        atk,
        def,
        name: '替补',
        keywords: ['flash', 'spotlight'],
        text: `「雾间电弧」创建的替补：聚光、快闪；舞台能力 ${atk} / 舞台经验 ${def}。`,
      });
      if (tokenUnit) addLog(state, `「雾间电弧」：创建拥有快闪和聚光的替补（${atk}/${def}）`, 'effect');
      const chars = p.deck.filter((c) => CARD_MAP[c.cardId]?.type === 'character');
      if (chars.length > 0) {
        const chosen = chars[Math.floor(rand(state) * chars.length)];
        const di = p.deck.findIndex((c) => c.uid === chosen.uid);
        if (di >= 0) p.deck.splice(di, 1);
        addCardToHand(state, pending.player, chosen);
        addLog(
          state,
          `「雾间电弧」：从卡组随机将角色卡「${CARD_MAP[chosen.cardId]?.name ?? '角色卡'}」加入手牌`,
          'effect',
        );
      } else {
        addLog(state, `「雾间电弧」：卡组中没有角色卡`, 'system');
      }
    } else {
      const spells = p.deck.filter((c) => {
        const d = CARD_MAP[c.cardId];
        return !!d && d.type !== 'character';
      });
      if (spells.length > 0) {
        const chosen = spells[Math.floor(rand(state) * spells.length)];
        const di = p.deck.findIndex((c) => c.uid === chosen.uid);
        if (di >= 0) p.deck.splice(di, 1);
        addCardToHand(state, pending.player, chosen);
        addLog(
          state,
          `「雾间电弧」：从卡组随机将法术卡「${CARD_MAP[chosen.cardId]?.name ?? '法术卡'}」加入手牌`,
          'effect',
        );
      } else {
        addLog(state, `「雾间电弧」：卡组中没有法术卡`, 'system');
      }
      addFog(state, other(pending.player), 1, '「雾间电弧」');
    }
    return null;
  }

  if (pending.kind === 'select_stat_buff') {
    if (action.uid !== 'atk' && action.uid !== 'def') return '无效的选择';
    const p = state.players[pending.player];
    const card = [...p.hand, ...p.backstage].find((c) => c.uid === pending.meta?.targetUid);
    if (!card) return '目标卡牌已不在手牌或后台';
    const per = pending.meta?.buffPerResting ?? 200;
    const resting = countRestingAll(state);
    const bonus = resting * per;
    const cardDef = CARD_MAP[card.cardId];
    const cardNm = cardDef?.name ?? '卡牌';
    if (action.uid === 'atk') card.bonusAtk = (card.bonusAtk ?? 0) + bonus;
    else card.bonusDef = (card.bonusDef ?? 0) + bonus;
    state.pending = null;
    addLog(
      state,
      `「${pending.meta?.sourceName ?? '雷鸣余韵'}」：使「${cardNm}」永久获得舞台${action.uid === 'atk' ? '能力' : '经验'} +${bonus}（场上休止角色 ${resting} 个 × ${per}）`,
      'effect',
    );
    return null;
  }

  if (pending.kind === 'select_fog_card') {
    const p = state.players[pending.player];
    let zone: 'deck' | 'backstage' | null = null;
    let card: CardInstance | undefined;
    const deckIdx = p.deck.findIndex((c) => c.uid === action.uid);
    if (deckIdx >= 0) {
      const d = CARD_MAP[p.deck[deckIdx].cardId];
      if (d && d.text.includes('雾气指示物') && d.text !== undefined) {
        card = p.deck[deckIdx];
        p.deck.splice(deckIdx, 1);
        zone = 'deck';
      }
    }
    if (!zone) {
      const bsIdx = p.backstage.findIndex((c) => c.uid === action.uid);
      if (bsIdx >= 0) {
        const d = CARD_MAP[p.backstage[bsIdx].cardId];
        if (d && d.text.includes('雾气指示物')) {
          card = p.backstage[bsIdx];
          p.backstage.splice(bsIdx, 1);
          zone = 'backstage';
        }
      }
    }
    if (!card || !zone) return '无效的选择';
    state.pending = null;
    addCardToHand(state, pending.player, card);
    addLog(
      state,
      `「雾月-神宫寺其方」：从${zone === 'deck' ? '卡组' : '后台'}将「${CARD_MAP[card.cardId]?.name ?? '卡牌'}」加入手牌`,
      'effect',
    );
    return null;
  }

  if (pending.kind === 'select_target') {
    const loc = findUnit(state, action.uid);
    if (!loc) return '目标角色已不在场上';
    state.pending = null;
    const op = pending.meta?.op;
    if (!op) return null;
    applyPendingOp(state, pending.player, loc.unit, op, pending.meta);
    const drawAfter = pending.meta?.drawAfter ?? 0;
    if (drawAfter > 0 && state.phase !== 'ended') {
      drawCards(state, pending.player, drawAfter);
    }
    return null;
  }

  if (pending.kind === 'pick_top2') {
    const top = pending.meta?.topCards ?? [];
    const chosen = top.find((c) => c.uid === action.uid);
    const otherCard = top.find((c) => c.uid !== action.uid);
    if (!chosen || !otherCard) return '无效的选择';
    state.pending = null;
    addCardToHand(state, pending.player, chosen);
    state.players[pending.player].deck.push(otherCard);
    addLog(state, `「${pending.meta?.sourceName ?? '调律'}」：选择 1 张加入手牌，另 1 张置于牌库底`, 'effect');
    return null;
  }

  if (pending.kind === 'select_backstage_character' && pending.meta?.specialSummon) {
    const p = state.players[pending.player];
    const idx = p.backstage.findIndex((c) => c.uid === action.uid);
    if (idx < 0) return '该卡已不在后台';
    if (!pending.candidates.includes(action.uid)) return '无效的选择';
    const card = p.backstage[idx];
    const def = CARD_MAP[card.cardId];
    if (!def || def.type !== 'character' || def.key) return '该角色不能通过返场安可特殊登场';
    const slot = findEmptySlot(p);
    if (slot < 0) return '场上没有空的角色位';
    p.backstage.splice(idx, 1);
    state.pending = null;
    const unit = makeUnitFromDef(def.id, pending.player, card.uid, {
      enteredTurn: state.turnNumber,
      position: 'defense',
      baseAtk: (def.atk ?? 0) + (card.bonusAtk ?? 0),
      baseDef: (def.def ?? 0) + (card.bonusDef ?? 0),
      keywords: Array.from(new Set([...(def.keywords ?? []), ...(card.grantKeywords ?? [])])),
    });
    p.units[slot] = unit;
    refreshFogStats(state);
    addLog(state, `「返场安可」：后台角色「${unit.name}」以守备表示特殊登场（不占常规登场次数）`, 'effect');
    triggerFieldOnDefenseEnter(state, pending.player);
    if (!isEnded(state)) triggerOnPlay(state, unit);
    return null;
  }

  if (pending.kind === 'select_backstage_spell' && pending.meta?.banishThenDraw) {
    const p = state.players[pending.player];
    const idx = p.backstage.findIndex((c) => c.uid === action.uid);
    if (idx < 0) return '该卡已不在后台';
    if (!pending.candidates.includes(action.uid)) return '无效的选择';
    const [card] = p.backstage.splice(idx, 1);
    state.pending = null;
    p.banished.push(card);
    const nm = CARD_MAP[card.cardId]?.name ?? '卡牌';
    addLog(state, `「幕后献祭」：后台的「${nm}」从游戏中除外`, 'effect');
    if (!isEnded(state)) drawOne(state, pending.player);
    if (!isEnded(state)) healHero(state, pending.player, 500, '「幕后献祭」');
    return null;
  }

  if (pending.kind === 'select_backstage_character') {
    const p = state.players[pending.player];
    const idx = p.backstage.findIndex((c) => c.uid === action.uid);
    if (idx < 0) return '该卡已不在后台';
    const [card] = p.backstage.splice(idx, 1);
    state.pending = null;
    addCardToHand(state, pending.player, card);
    addLog(state, `「安可曲」：从后台将 1 张角色卡加入手牌`, 'effect');
    return null;
  }

  if (pending.kind === 'select_backstage_spell') {
    const p = state.players[pending.player];
    const idx = p.backstage.findIndex(
      (c) => c.uid === action.uid && CARD_MAP[c.cardId]?.type !== 'character',
    );
    if (idx < 0) return '该法术卡已不在后台';
    const [card] = p.backstage.splice(idx, 1);
    state.pending = null;
    addCardToHand(state, pending.player, card);
    addLog(state, `「夜·秘密剧本」：从后台将 1 张法术卡加入手牌`, 'effect');
    return null;
  }

  if (pending.kind === 'select_akane_skill') {
    if (action.uid !== 'atk' && action.uid !== 'def') return '无效的选择';
    state.pending = null;
    const own = unitsOf(state, pending.player);
    for (const u of own) {
      if (action.uid === 'atk') grantUnitStats(state, u, 200, 0);
      else grantUnitStats(state, u, 0, 200);
    }
    addLog(
      state,
      `英雄技能「抉择」：己方场上 ${own.length} 个角色获得 ${
        action.uid === 'atk' ? '+200 舞台能力' : '+200 舞台经验'
      }`,
      'effect',
    );
    return null;
  }

  if (pending.kind === 'select_option') {
    if (pending.meta?.optionGroup !== 'night_store') return '无效的选项';
    if (action.uid !== 'heal' && action.uid !== 'loot') return '无效的选择';
    const player = pending.player;
    const p = state.players[player];
    state.pending = null;
    if (action.uid === 'heal') {
      healHero(state, player, 1000, '「深夜便利店」');
      return null;
    }
    addLog(state, '「深夜便利店」：抽 2 张牌', 'effect');
    drawCards(state, player, 2);
    if (isEnded(state)) return null;
    if (p.hand.length === 0) {
      addLog(state, '「深夜便利店」：手牌为空，跳过弃牌', 'system');
      return null;
    }
    state.pending = {
      kind: 'select_hand_discard',
      player,
      prompt: '深夜便利店：选择 1 张手牌弃置进入后台',
      candidates: p.hand.map((c) => c.uid),
      meta: { sourceName: '深夜便利店' },
    };
    return null;
  }

  return null;
}

// ────────────────────────── 回合结束 / 行动分发 ──────────────────────────

function triggerEndTurn(state: GameState, player: PlayerIndex): void {
  if (state.phase === 'ended') return;
  const p = state.players[player];
  const friendly = unitsOf(state, player);
  const defenseCount = friendly.filter((u) => u.position === 'defense').length;

  // 场上角色的回合结束效果
  for (const unit of friendly) {
    if (isEnded(state)) return;
    if (unit.cardId === 'red_cheer_leader') {
      if (friendly.some((u) => u.marks >= 2)) {
        healHero(state, player, 500, `「应援团长·杏」的回合结束效果`);
      }
    } else if (unit.cardId === 'yoru_backstage_fingers') {
      if (p.backstage.length >= 3) {
        healHero(state, player, 500, `「夜·幕后之手」的回合结束效果`);
      }
    }
  }

  // 法术位「节目」的回合结束效果
  for (const program of p.programs) {
    if (!program) continue;
    if (isEnded(state)) return;
    if (program.cardId === 'neutral_dawn_fog_moon_rain') {
      // 1. 处于休眠状态时，友方回合结束时抽 1 张牌（先结算本回合开始时已存在的休眠）
      if (
        program.dormantUntilTurn !== undefined &&
        state.turnNumber < program.dormantUntilTurn
      ) {
        addLog(state, `节目「天明雾月雨」：休眠中，回合结束时抽 1 张牌`, 'effect');
        drawOne(state, player);
        if (isEnded(state)) return;
      }
      // 2. 回合结束时按本回合实际使用的额外登场次数获得等量休眠回合数
      if (program.dormantChargeTurn === state.turnNumber) {
        const used = p.extraSummonsUsed ?? 0;
        if (used > 0) {
          program.dormantUntilTurn = state.turnNumber + used * 2 + 2;
          addLog(
            state,
            `节目「天明雾月雨」：本回合额外登场 ${used} 次，获得 ${used} 个休眠回合`,
            'effect',
          );
        } else {
          addLog(state, `节目「天明雾月雨」：本回合未进行额外登场，不获得休眠回合`, 'effect');
        }
      }
    }
    switch (program.cardId) {
      case 'blue_tuning_room':
        if (defenseCount >= 2) healHero(state, player, 500, `节目「调音室」`);
        break;
      case 'mio_etude':
        if (defenseCount >= 3) healHero(state, player, 1000, `节目「澪·练习曲」`);
        break;
      case 'blue_cool_style':
        if (defenseCount >= 2) {
          addLog(state, `节目「苍之美学」：控制 2 个以上守备表示角色，抽 1 张牌`, 'effect');
          drawOne(state, player);
        }
        break;
      case 'white_star_maker':
        if (friendly.length >= 3) healHero(state, player, 500, `节目「造星计划」`);
        break;
      case 'red_ribbon_stage':
        if (friendly.some((u) => u.marks >= 2)) {
          program.cheerCounters = (program.cheerCounters ?? 0) + 1;
          addLog(state, `节目「彩带舞台」：有带 2 枚喝彩标记的角色，抽 1 张牌并为这张卡放置 1 个喝彩指示物（当前 ${program.cheerCounters} 个）`, 'effect');
          drawOne(state, player);
        }
        break;
      case 'yellow_afterglow':
        if (friendly.some((u) => u.attacksUsed > 0)) {
          addLog(state, `节目「余韵舞台」：本回合有角色攻击过，抽 1 张牌`, 'effect');
          drawOne(state, player);
        }
        break;
      case 'neutral_tide_rhythm':
        healHero(state, player, 200, '节目「星潮节拍」');
        break;
      default:
        break;
    }
  }

  // 场地
  if (!isEnded(state) && p.field?.cardId === 'white_gala_stage' && p.normalSummonUsed) {
    healHero(state, player, 500, `场地「庆典舞台」`);
  }
  // 节目「聚光指挥台」：你的回合结束时若场上有带喝彩标记的角色，为自身放 1 个喝彩指示物
  for (let i = 0; i < p.programs.length; i += 1) {
    if (isEnded(state)) break;
    const prog = p.programs[i];
    if (!prog || prog.cardId !== 'red_counter_stage') continue;
    if (friendly.some((u) => u.marks > 0)) {
      prog.cheerCounters = (prog.cheerCounters ?? 0) + 1;
      addLog(state, `节目「聚光指挥台」：场上有带标记角色，放置 1 个喝彩指示物（当前 ${prog.cheerCounters} 个）`, 'effect');
    }
  }
  // 节目「共鸣调律室」：你的回合结束时若本回合使用过 ≥2 张即兴法术，减少对方 400 气场并抽 1 张
  for (let i = 0; i < p.programs.length; i += 1) {
    if (isEnded(state)) break;
    const prog = p.programs[i];
    if (!prog || prog.cardId !== 'blue_resonance_studio') continue;
    const used = p.spellsCastThisTurn ?? 0;
    if (used >= 2) {
      addLog(state, `节目「共鸣调律室」：本回合已使用 ${used} 张即兴法术，产生共鸣效果伤害`, 'effect');
      loseAura(state, other(player), 400, '节目「共鸣调律室」的效果伤害');
      if (!isEnded(state)) drawOne(state, player);
    }
  }

  // 本批全场环境型场地（对双方生效，遍历双方场地格，每个持有该场地的玩家各触发 1 次）
  for (const fieldOwner of [0, 1] as const) {
    if (isEnded(state)) break;
    const fid = state.players[fieldOwner].field?.cardId;
    if (!fid) continue;
    if (fid === 'neutral_rooftop_practice') {
      if (unitsOf(state, player).some((u) => u.positionChanged)) {
        addLog(state, '场地「天台练习场」：当前回合玩家本回合切换过表示形式，抽 1 张牌', 'effect');
        drawOne(state, player);
      }
    } else if (fid === 'neutral_old_port_depot') {
      for (const pi of [0, 1] as const) {
        if (isEnded(state)) break;
        const theirUnits = unitsOf(state, pi);
        if (theirUnits.length > 0 && theirUnits.every((u) => u.position === 'defense')) {
          healHero(state, pi, 300, '场地「旧港仓库剧场」');
        }
      }
    } else if (fid === 'neutral_tv_tower') {
      const attackers = unitsOf(state, player).filter((u) => u.position === 'attack');
      if (attackers.length > 0) {
        for (const u of attackers) grantUnitStats(state, u, 200, 0);
        addLog(
          state,
          `场地「星见电视塔」：转播信号增幅，${attackers.map((u) => `「${u.name}」`).join('、')} 舞台能力 +200`,
          'effect',
        );
      }
    } else if (fid === 'neutral_star_grand_theater') {
      addAuraUncapped(state, 0, 500, '场地「星见大剧场」');
      addAuraUncapped(state, 1, 500, '场地「星见大剧场」');
      if (!isEnded(state) && unitsOf(state, player).length >= 3) {
        addLog(state, '场地「星见大剧场」：当前回合玩家场上角色不少于 3 个，额外抽 1 张牌', 'effect');
        drawOne(state, player);
      }
    }
  }
  // 场地「甜点时光」：每个回合结束时，为双方偶像增加 +300 气场（可超过上限；每个持有该场地的玩家各触发 1 次）
  for (const fieldOwner of [0, 1] as const) {
    if (isEnded(state)) break;
    if (state.players[fieldOwner].field?.cardId !== 'neutral_dessert_time') continue;
    addAuraUncapped(state, 0, 300, '场地「甜点时光」');
    addAuraUncapped(state, 1, 300, '场地「甜点时光」');
  }
  // 场地「梦中舞台」：每个回合结束时，使回合对应偶像（当前回合行动方）场上所有处于休止状态的角色获得 +200/+200
  for (const fieldOwner of [0, 1] as const) {
    if (isEnded(state)) break;
    if (state.players[fieldOwner].field?.cardId !== 'rinne_dream_stage') continue;
    const restingUnits = unitsOf(state, player).filter((u) => isResting(state, u));
    for (const u of restingUnits) {
      grantUnitStats(state, u, 200, 200);
    }
    addLog(
      state,
      restingUnits.length > 0
        ? `场地「梦中舞台」：${restingUnits.map((u) => `「${u.name}」`).join('、')} 获得 +200/+200`
        : `场地「梦中舞台」：${nameOf(state, player)} 场上没有处于休止状态的角色`,
      'effect',
    );
  }
  // 临时单位 / 临时在场（tempLeaveAt）：回合结束效果全部结算完毕后退场（非破坏、不触发谢幕）
  if (!isEnded(state)) {
    for (const pi of [0, 1] as const) {
      const pl = state.players[pi];
      for (let s = 0; s < pl.units.length; s += 1) {
        const u = pl.units[s];
        if (!u || u.tempLeaveAt === undefined || state.turnNumber < u.tempLeaveAt) continue;
        pl.units[s] = null;
        if (u.isToken) {
          addLog(state, `临时单位「${u.name}」时限已到，退场消失（非破坏）`, 'system');
        } else {
          pl.backstage.push({ uid: u.uid, cardId: u.cardId, owner: pi });
          addLog(state, `「${u.name}」临时登场时限结束，送入后台（非破坏，不触发谢幕）`, 'system');
        }
      }
    }
  }

  // 英雄被动技能（天隙凛音）：你的回合结束时，为自身增加 100 × 场上休止角色数量 的气场（可超过上限）
  const endHero = HERO_MAP[p.heroId];
  if (!isEnded(state) && endHero?.passiveSkill && p.heroId === 'hero_rinne') {
    const restingCount = countRestingAll(state);
    const gain = restingCount * 100;
    addLog(
      state,
      `英雄被动「${endHero.skillName}」：场上休止角色 ${restingCount} 个，气场 +${gain}（可超过上限）`,
      'effect',
    );
    if (gain > 0) addAuraUncapped(state, player, gain, `「${endHero.skillName}」`);
  }
}

function handleEndTurn(state: GameState): string | null {
  const err = getEndTurnError(state);
  if (err) return err;
  const active = state.active;
  triggerEndTurn(state, active);
  if (state.phase === 'ended') return null;
  // 快闪：晚于「回合结束时」效果，离场上一个己方回合之前登场的快闪单位
  triggerFlashEndTurn(state, active);
  if (isEnded(state)) return null;
  destroyExpiredDurations(state, active);
  if (isEnded(state)) return null;
  state.players[active].instantCopyQueue = [];
  beginTurn(state, other(active), false);
  return null;
}

function dispatch(state: GameState, action: GameAction): string | null {
  if (action.type === 'MULLIGAN') return handleMulligan(state, action);
  if (state.phase === 'ended') return '对局已经结束';
  if (action.type === 'RESOLVE_PENDING') {
    if (state.phase !== 'playing') return '当前无法结算效果';
    return handleResolvePending(state, action);
  }
  if (state.phase === 'mulligan') return '请先完成开局调度';
  if (state.pending) return '请先完成当前效果的选择';
  if (state.phase !== 'playing') return '当前无法行动';

  switch (action.type) {
    case 'SUMMON':
      return handleSummon(state, action);
    case 'CHANGE_POSITION':
      return handleChangePosition(state, action);
    case 'DECLARE_ATTACK':
      return handleDeclareAttack(state, action);
    case 'CAST_SPELL':
      return handleCastSpell(state, action);
    case 'USE_HERO_SKILL':
      return handleUseHeroSkill(state);
    case 'ACTIVATE':
      return handleActivate(state, action);
    case 'END_TURN':
      return handleEndTurn(state);
    default:
      return '未知行动';
  }
}

/** 唯一入口：克隆状态后校验并执行；非法行动不改变任何状态。 */
export function applyAction(state: GameState, action: GameAction): ActionResult {
  const next = structuredClone(state);
  try {
    const err = dispatch(next, action);
    if (err) return { ok: false, error: err };
    syncCheerBuffs(next);
    refreshAkaneOpeningBonus(next);
    return { ok: true, state: next };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : '发生未知错误' };
  }
}

/** 供 UI 展示用的阵营颜色（保持类型导出） */
export type { Color, Keyword };
