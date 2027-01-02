/**
 * 合演（自走棋）—— 招募 / 经济 / 编排。
 * 资金、商店、ban 色、购买、卖出（参考月圆之夜：手牌与场上皆可卖）、刷新、升级、
 * bench↔field 上场、场内自由移动 / 交换、即兴法术打出（挂入下一场开场结算）、协议叠层。
 */
import { RARITY_UNLOCK_LEVEL, SPELL_SELL_FUNDS, UNIT_BUY_COST, UNIT_SELL_FUNDS } from './types';
import type { CombatOp, EnsembleCardDef, EnsemblePlayer, EnsembleState, Faction, OwnedUnit } from './types';
import {
  BUY_XP_COST,
  BUY_XP_GAIN,
  FIELD_CAP_BY_LEVEL,
  MAX_FIELD,
  POOL,
  REROLL_COST,
  SHOP_ODDS,
  SHOP_SIZE,
  START_FUNDS,
  START_LEVEL,
  START_AURA,
  XP_TO_LEVEL,
  heroesFor,
} from './data';
import { comboKey, factionKey, mulberry32, type Rng } from './battle';
import { heroPassiveOnRecruit } from './heroes';

let uidSeq = 1;
const nextUid = () => `u${uidSeq++}`;

export function makePlayer(seat: number, heroId: string): EnsemblePlayer {
  return {
    seat,
    heroId,
    alive: true,
    aura: START_AURA,
    funds: 0,
    level: START_LEVEL,
    xp: 0,
    bench: [],
    field: [],
    handSpells: [],
    pendingSpells: [],
    protocols: {},
    heroUsesThisPhase: 0,
    auraByFaction: {},
  };
}

export function createMatch(seed: number, heroIds?: string[]): EnsembleState {
  const rng = mulberry32(seed);
  const banned = pickBan(rng);
  const heroes = heroesFor(banned).map((h) => h.id);
  const players: EnsemblePlayer[] = Array.from({ length: 8 }, (_, seat) => {
    const heroId = heroIds?.[seat] ?? heroes[seat % heroes.length];
    return makePlayer(seat, heroId);
  });
  return { seed, round: 0, bannedFaction: banned, players, shop: [], log: [] };
}

/** 以指定英雄开局（seat 0 为人类所选英雄；其余席位沿用未被 ban 的英雄）。 */
export function createMatchForHero(seed: number, heroId: string): EnsembleState {
  const st = createMatch(seed);
  const allowed = heroesFor(st.bannedFaction).map((h) => h.id);
  if (allowed.includes(heroId)) st.players[0].heroId = heroId;
  return st;
}

/** 每局随机 ban 一种颜色（通用不 ban）。 */
export function pickBan(rng: Rng): Faction {
  const opts: Faction[] = ['red', 'yellow', 'blue', 'purple'];
  return opts[Math.floor(rng() * opts.length)] ?? 'red';
}

/** 招募阶段收入：基础随轮次增长 + 存钱利息（每 10 存 1，最多 5）。 */
export function recruitIncome(p: EnsemblePlayer, round: number): number {
  const base = Math.min(12, 9 + Math.floor(round / 2));
  const interest = Math.min(5, Math.floor(p.funds / 10));
  return base + interest;
}

export function rollShop(state: EnsembleState, seat: number, rng: Rng): void {
  const p = state.players[seat];
  const oddsBase = SHOP_ODDS[Math.min(8, Math.max(1, p.level))] ?? SHOP_ODDS[1];
  // 稀有度只由等级解锁：未达解锁等级的档位权重清零
  const odds: [number, number, number, number] = [
    RARITY_UNLOCK_LEVEL.N <= p.level ? oddsBase[0] : 0,
    RARITY_UNLOCK_LEVEL.R <= p.level ? oddsBase[1] : 0,
    RARITY_UNLOCK_LEVEL.SR <= p.level ? oddsBase[2] : 0,
    RARITY_UNLOCK_LEVEL.UR <= p.level ? oddsBase[3] : 0,
  ];
  const pool = POOL.filter((c) => c.faction !== state.bannedFaction);
  const byRarity: Record<string, EnsembleCardDef[]> = { N: [], R: [], SR: [], UR: [] };
  for (const c of pool) byRarity[c.rarity].push(c);
  const usedIds = new Set<string>();
  const pick = (): EnsembleCardDef | null => {
    for (let attempt = 0; attempt < 40; attempt++) {
      const r = weightedRarity(odds, rng);
      const arr = (byRarity[r].length ? byRarity[r] : byRarity.N).filter((c) => !usedIds.has(c.id));
      if (!arr.length) continue;
      const c = arr[Math.floor(rng() * arr.length)];
      usedIds.add(c.id);
      return c;
    }
    const rest = pool.filter((c) => !usedIds.has(c.id));
    if (!rest.length) return null;
    const c = rest[Math.floor(rng() * rest.length)];
    usedIds.add(c.id);
    return c;
  };
  state.shop = Array.from({ length: SHOP_SIZE }, () => pick());
  void p;
}

function weightedRarity(odds: [number, number, number, number], rng: Rng) {
  const roll = rng() * 100;
  let acc = 0;
  const rar = (['N', 'R', 'SR', 'UR'] as const).map((r, i) => ({ r, w: odds[i] }));
  for (const { r, w } of rar) {
    acc += w;
    if (roll < acc) return r;
  }
  return 'N' as const;
}

/** 招募阶段开始：发收入、英雄被动、重置本阶段英雄使用、刷新商店。 */
export function startRecruitPhase(state: EnsembleState, rng: Rng): void {
  state.round += 1;
  for (const p of state.players) {
    if (!p.alive) continue;
    p.funds += recruitIncome(p, state.round);
    p.heroUsesThisPhase = 0;
    heroPassiveOnRecruit(p, state);
  }
  rollShop(state, 0, rng);
}

function addStack(p: EnsemblePlayer, faction: Faction, combo?: EnsembleCardDef['combo'], delta = 1) {
  p.protocols[factionKey(faction)] = Math.max(0, (p.protocols[factionKey(faction)] ?? 0) + delta);
  if (combo) p.protocols[comboKey(combo)] = Math.max(0, (p.protocols[comboKey(combo)] ?? 0) + delta);
}

function fieldCap(p: EnsemblePlayer): number {
  return Math.min(MAX_FIELD, FIELD_CAP_BY_LEVEL[Math.min(8, p.level)] ?? 4);
}

function toOwned(c: EnsembleCardDef): OwnedUnit {
  return {
    uid: nextUid(),
    cardId: c.id,
    name: c.name,
    faction: c.faction,
    rarity: c.rarity,
    key: c.key,
    combo: c.combo,
    atk: c.atk ?? 0,
    def: c.def ?? 0,
    keywords: [...(c.keywords ?? [])],
    resting: false,
    row: 0,
    col: 0,
    onDeath: c.onDeath,
  };
}

export interface ActResult {
  ok: boolean;
  reason?: string;
}

const canAfford = (p: EnsemblePlayer, cost: number): boolean => p.funds >= cost;

/** 商店购买：角色进 bench 或直接上场；法术进手牌。 */
export function buy(state: EnsembleState, seat: number, shopIndex: number, to?: { row: 0 | 1; col: number }): ActResult {
  const p = state.players[seat];
  const card = state.shop[shopIndex];
  if (!card) return { ok: false, reason: '空格' };
  const cost = UNIT_BUY_COST;
  if (!canAfford(p, cost)) return { ok: false, reason: '资金不足' };
  if (card.type === 'character') {
    if (to) return placeFromShop(state, seat, shopIndex, to);
    p.bench.push(toOwned(card));
    p.funds -= cost;
    state.shop[shopIndex] = null;
    if (card.onPlay) for (const op of card.onPlay) applyPrepOp(p, op);
    return { ok: true };
  }
  p.handSpells.push(card);
  p.funds -= cost;
  state.shop[shopIndex] = null;
  return { ok: true };
}

function placeFromShop(state: EnsembleState, seat: number, shopIndex: number, to: { row: 0 | 1; col: number }): ActResult {
  const p = state.players[seat];
  const card = state.shop[shopIndex]!;
  const cost = UNIT_BUY_COST;
  if (p.field.length >= fieldCap(p)) return { ok: false, reason: '场上已满' };
  if (p.field.some((u) => u.row === to.row && u.col === to.col)) return { ok: false, reason: '该格已有单位' };
  const owned = toOwned(card);
  owned.row = to.row;
  owned.col = to.col;
  p.field.push(owned);
  p.funds -= cost;
  state.shop[shopIndex] = null;
  addStack(p, owned.faction, owned.combo, 1);
  if (card.onPlay) for (const op of card.onPlay) applyPrepOp(p, op);
  return { ok: true };
}

/** 备战期即时结算 onPlay（仅作用于自身；无对手时跳过敌方类）。 */
function applyPrepOp(p: EnsemblePlayer, op: CombatOp): void {
  if (op.k === 'protocol') {
    const key = op.combo ? comboKey(op.combo) : op.faction ? factionKey(op.faction) : null;
    if (!key) return;
    const cur = p.protocols[key] ?? 0;
    if (op.add != null) p.protocols[key] = cur + op.add;
    else if (op.consume != null) p.protocols[key] = Math.max(0, cur - op.consume);
    return;
  }
  if (op.k === 'buffAllies') {
    const list = p.field.filter((u) =>
      op.filter === 'front' ? u.row === 0 : op.filter === 'back' ? u.row === 1 : true,
    );
    for (const u of list) {
      if (op.atk) u.atk += op.atk;
      if (op.def) u.def += op.def;
    }
  }
}

/** 卖出场上 / 手牌角色：返还 = 该稀有度成本；场上卖出回收其协议叠层。 */
export function sell(state: EnsembleState, seat: number, from: 'field' | 'bench', uid: string): ActResult {
  const p = state.players[seat];
  if (from === 'field') {
    const i = p.field.findIndex((u) => u.uid === uid);
    if (i < 0) return { ok: false, reason: '场上没有该单位' };
    const u = p.field[i];
    p.funds += UNIT_SELL_FUNDS;
    addStack(p, u.faction, u.combo, -1);
    p.field.splice(i, 1);
    return { ok: true };
  }
  const bi = p.bench.findIndex((u) => u.uid === uid);
  if (bi < 0) return { ok: false, reason: '找不到角色' };
  p.funds += UNIT_SELL_FUNDS;
  p.bench.splice(bi, 1);
  return { ok: true };
}

/** 卖出手上的即兴法术。 */
export function sellSpell(state: EnsembleState, seat: number, handIndex: number): ActResult {
  const p = state.players[seat];
  const card = p.handSpells[handIndex];
  if (!card) return { ok: false, reason: '没有该手牌' };
  p.funds += SPELL_SELL_FUNDS;
  p.handSpells.splice(handIndex, 1);
  return { ok: true };
}

export function reroll(state: EnsembleState, seat: number, rng: Rng): ActResult {
  const p = state.players[seat];
  if (!canAfford(p, REROLL_COST)) return { ok: false, reason: '资金不足' };
  p.funds -= REROLL_COST;
  rollShop(state, seat, rng);
  return { ok: true };
}

export function buyXp(state: EnsembleState, seat: number): ActResult {
  const p = state.players[seat];
  if (p.level >= 8) return { ok: false, reason: '已满级' };
  if (!canAfford(p, BUY_XP_COST)) return { ok: false, reason: '资金不足' };
  p.funds -= BUY_XP_COST;
  p.xp += BUY_XP_GAIN;
  while (p.level < 8 && p.xp >= (XP_TO_LEVEL[p.level + 1] ?? Infinity)) p.level += 1;
  return { ok: true };
}

/** bench → field 上场（受等级上限与占位约束），叠 1 层阵营 / 组合协议。 */
export function place(state: EnsembleState, seat: number, uid: string, row: 0 | 1, col: number): ActResult {
  const p = state.players[seat];
  const bi = p.bench.findIndex((u) => u.uid === uid);
  if (bi < 0) return { ok: false, reason: '手牌无此角色' };
  if (p.field.length >= fieldCap(p)) return { ok: false, reason: '场上已满' };
  if (p.field.some((u) => u.row === row && u.col === col)) return { ok: false, reason: '该格已有单位' };
  const [u] = p.bench.splice(bi, 1);
  u.row = row;
  u.col = col;
  p.field.push(u);
  addStack(p, u.faction, u.combo, 1);
  return { ok: true };
}

/** 场上自由移动 / 交换（不影响协议，仅改站位）。 */
export function move(state: EnsembleState, seat: number, uid: string, row: 0 | 1, col: number): ActResult {
  const p = state.players[seat];
  const u = p.field.find((x) => x.uid === uid);
  if (!u) return { ok: false, reason: '场上无此单位' };
  if (col < 0 || col > 3) return { ok: false, reason: '位置越界' };
  const occupant = p.field.find((x) => x !== u && x.row === row && x.col === col);
  if (occupant) {
    occupant.row = u.row;
    occupant.col = u.col;
  }
  u.row = row;
  u.col = col;
  return { ok: true };
}

/** 打出手上即兴法术：挂入下一场战斗开场结算后清空。 */
export function cast(state: EnsembleState, seat: number, handIndex: number): ActResult {
  const p = state.players[seat];
  const card = p.handSpells[handIndex];
  if (!card) return { ok: false, reason: '没有该手牌' };
  p.handSpells.splice(handIndex, 1);
  p.pendingSpells.push(card);
  return { ok: true };
}

export { START_FUNDS };
