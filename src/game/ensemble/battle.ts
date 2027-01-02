/**
 * 合演（自走棋）—— 自动战斗解算器（正常离散对撞）。
 * 纯逻辑、无 UI 依赖，便于用 vitest 单测验证手感与平衡。
 *
 * 规则（Phase-0）：
 * - 双方各自「前排 4 + 后排 4」；战斗按回合进行，每回合每侧的【非休止】单位按序各出手一次。
 * - 休止：不主动攻击；但被攻击时按自身舞台能力向攻击者反伤（可能被反死）。
 * - 目标优先级：迷人(charm 嘲讽) > 存活前排 > 存活后排；聚光(spotlight) 单位在其他单位存活时不被选中（穿透 pierce 无视）；快闪(flash) 有 50% 概率被跳过。
 * - 伤害 = 攻击者舞台能力，扣减目标舞台经验；归零则退场并结算谢幕(onDeath)。
 * - 开场阶段：备战期攒下的即兴法术(pendingSpells)在此对战斗结算一次后清空。
 * - 一方清空 → 另一方剩余战力(存活单位舞台能力之和)溢出到败方英雄气场。
 */
import type { UnitTag } from '../types';
import {
  COMBO_THRESHOLDS,
  FACTION_THRESHOLDS,
  POOL_BY_ID,
} from './data';
import type {
  BattleUnit,
  CombatOp,
  CombatOutcome,
  EnsemblePlayer,
  Faction,
  OwnedUnit,
} from './types';

export type Rng = () => number;
export function mulberry32(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const factionKey = (f: Faction) => `f:${f}`;
export const comboKey = (c: UnitTag) => `c:${c}`;

export interface TeamBonus {
  flatAtk: number;
  flatDef: number;
  factionAtk: Record<Faction, number>;
  factionDef: Record<Faction, number>;
}

/** 由协议槽（阵营 / 组合已叠层数达阈值）与英雄光环汇总出的全队加值。 */
export function computeTeamBonus(p: EnsemblePlayer): TeamBonus {
  const zero = () => ({ red: 0, yellow: 0, blue: 0, purple: 0, white: 0 });
  const b: TeamBonus = { flatAtk: 0, flatDef: 0, factionAtk: zero(), factionDef: zero() };
  const add = (key: string, table: { at: number; atk: number; def: number }[]) => {
    const stacks = p.protocols[key] ?? 0;
    for (const th of table) if (stacks >= th.at) {
      b.flatAtk += th.atk;
      b.flatDef += th.def;
    }
  };
  (Object.keys(FACTION_THRESHOLDS) as Faction[]).forEach((f) => add(factionKey(f), FACTION_THRESHOLDS[f]));
  (Object.keys(COMBO_THRESHOLDS) as UnitTag[]).forEach((c) => add(comboKey(c), COMBO_THRESHOLDS[c]));
  if (p.auraByFaction) {
    for (const f of Object.keys(p.auraByFaction) as Faction[]) {
      const a = p.auraByFaction[f];
      if (a) {
        b.factionAtk[f] += a.atk;
        b.factionDef[f] += a.def;
      }
    }
  }
  return b;
}

export function buildBattleUnit(u: OwnedUnit, side: 0 | 1, bonus: TeamBonus): BattleUnit {
  const atk = Math.max(0, u.atk + bonus.flatAtk + bonus.factionAtk[u.faction]);
  const def = Math.max(1, u.def + bonus.flatDef + bonus.factionDef[u.faction]);
  return {
    uid: u.uid,
    cardId: u.cardId,
    name: u.name,
    faction: u.faction,
    rarity: u.rarity,
    key: u.key,
    combo: u.combo,
    atk,
    def,
    maxDef: def,
    keywords: [...u.keywords],
    resting: u.resting,
    row: u.row,
    col: u.col,
    side,
    alive: true,
    onDeath: u.onDeath,
  };
}

function targets(list: BattleUnit[], filter?: import('./types').TargetFilter): BattleUnit[] {
  const alive = list.filter((u) => u.alive);
  if (!filter || filter === 'all') return alive;
  if (filter === 'front') return alive.filter((u) => u.row === 0);
  if (filter === 'back') return alive.filter((u) => u.row === 1);
  if (filter === 'resting') return alive.filter((u) => u.resting);
  if (filter === 'sameFaction') return alive;
  if (filter === 'lowestDef') {
    if (!alive.length) return [];
    const m = Math.min(...alive.map((u) => u.def));
    return alive.filter((u) => u.def === m);
  }
  if (filter === 'highestAtk') {
    if (!alive.length) return [];
    const m = Math.max(...alive.map((u) => u.atk));
    return alive.filter((u) => u.atk === m);
  }
  return alive;
}

export interface ClashCtx {
  rng: Rng;
  selfPlayers: [EnsemblePlayer, EnsemblePlayer];
  auraHeal: [number, number];
  /** 破防（pierce）溢出到对方企划人气场的额外伤害 */
  heroBonus: [number, number];
  log: string[];
}

/** 在战斗 / 开场阶段应用一条效果原语。from = 施放方。 */
export function applyCombatOp(op: CombatOp, from: 0 | 1, sides: [BattleUnit[], BattleUnit[]], ctx: ClashCtx): void {
  const self = sides[from];
  const foe = sides[(1 - from) as 0 | 1];
  switch (op.k) {
    case 'buffAllies': {
      for (const u of targets(self, op.filter)) {
        if (op.atk) u.atk += op.atk;
        if (op.def) {
          u.def += op.def;
          u.maxDef += op.def;
        }
      }
      break;
    }
    case 'debuffEnemies': {
      for (const u of targets(foe, op.filter)) {
        if (op.atk) u.atk = Math.max(0, u.atk - op.atk);
        if (op.def) u.def = Math.max(1, u.def - op.def);
      }
      break;
    }
    case 'damage': {
      for (const u of targets(foe, op.filter)) {
        u.def -= op.n;
        if (u.def <= 0 && u.alive) killUnit(u, sides, ctx);
      }
      break;
    }
    case 'healHero': {
      ctx.auraHeal[from] += op.n;
      break;
    }
    case 'protocol': {
      const p = ctx.selfPlayers[from];
      const key = op.combo ? comboKey(op.combo) : op.faction ? factionKey(op.faction) : null;
      if (!key) break;
      const cur = p.protocols[key] ?? 0;
      if (op.all != null) p.protocols[key] = op.all;
      else if (op.add != null) p.protocols[key] = cur + op.add;
      else if (op.consume != null) p.protocols[key] = Math.max(0, cur - op.consume);
      break;
    }
    case 'summon': {
      const empty = [0, 1, 2, 3].some((c) => !self.some((u) => u.alive && u.row === 0 && u.col === c));
      const row: 0 | 1 = empty ? 0 : 1;
      const used = new Set(self.filter((u) => u.alive && u.row === row).map((u) => u.col));
      let col = 0;
      for (let c = 0; c < 4; c++) if (!used.has(c)) { col = c; break; }
      self.push({
        uid: `tok_${Math.floor(ctx.rng() * 1e9)}`,
        cardId: '__token',
        name: '伴舞',
        faction: 'white',
        rarity: 'N',
        atk: op.atk,
        def: op.def,
        maxDef: op.def,
        keywords: op.keywords ?? [],
        resting: op.resting ?? false,
        row,
        col,
        side: from,
        alive: true,
      });
      break;
    }
  }
}

function killUnit(u: BattleUnit, sides: [BattleUnit[], BattleUnit[]], ctx: ClashCtx): void {
  u.alive = false;
  u.def = 0;
  if (u.onDeath) applyCombatOp(u.onDeath, u.side, sides, ctx);
}

function orderUnits(list: BattleUnit[]): BattleUnit[] {
  const actors = list.filter((u) => u.alive && !u.resting);
  const sortRow = (a: BattleUnit, b: BattleUnit) => a.row - b.row || a.col - b.col;
  const haste = actors.filter((u) => u.keywords.includes('haste')).sort(sortRow);
  const rest = actors.filter((u) => !u.keywords.includes('haste')).sort(sortRow);
  return [...haste, ...rest];
}

export function pickTarget(foe: BattleUnit[], attacker: BattleUnit): BattleUnit | null {
  let cands = foe.filter((u) => u.alive);
  if (!cands.length) return null;
  // 聚光（合演语义）：嘲讽——敌方必须优先选它为目标
  const taunts = cands.filter((u) => u.keywords.includes('spotlight'));
  if (taunts.length) cands = taunts;
  const fronts = cands.filter((u) => u.row === 0);
  if (fronts.length) cands = fronts;
  void attacker;
  return cands.sort((a, b) => a.row - b.row || a.col - b.col)[0];
}

/** 执行一场 1v1 战斗。不修改传入的 EnsemblePlayer（healHero 走 auraHeal 由上层应用）。 */
export function runCombat(p0: EnsemblePlayer, p1: EnsemblePlayer, rng: Rng): CombatOutcome {
  const b0 = computeTeamBonus(p0);
  const b1 = computeTeamBonus(p1);
  const sides: [BattleUnit[], BattleUnit[]] = [
    p0.field.map((u) => buildBattleUnit(u, 0, b0)),
    p1.field.map((u) => buildBattleUnit(u, 1, b1)),
  ];
  const log: string[] = [];
  const ctx: ClashCtx = { rng, selfPlayers: [p0, p1], auraHeal: [0, 0], heroBonus: [0, 0], log };

  // 常驻光环（passive）：每个战斗开始时对己方单位结算一次（Phase-0 简化为一次性，逐回合触发后置）
  for (const s of [0, 1] as const) {
    for (const u of sides[s]) {
      const def = POOL_BY_ID[u.cardId];
      if (def?.passive) for (const op of def.passive) applyCombatOp(op, s, sides, ctx);
    }
  }

  // 开场：即兴法术结算
  for (const from of [0, 1] as const) {
    for (const sp of from === 0 ? p0.pendingSpells : p1.pendingSpells) {
      if (sp.instant) for (const op of sp.instant) applyCombatOp(op, from, sides, ctx);
    }
  }

  const hasActors = (s: 0 | 1) => sides[s].some((u) => u.alive && !u.resting && u.atk > 0);
  let ended: 'winner' | 'cap' = 'cap';
  for (let round = 0; round < 60; round++) {
    const first = (round % 2 === 0 ? 0 : 1) as 0 | 1;
    for (const active of [first, (1 - first) as 0 | 1]) {
      if (!sides[0].some((u) => u.alive) || !sides[1].some((u) => u.alive)) {
        ended = 'winner';
        break;
      }
      for (const att of orderUnits(sides[active])) {
        if (!att.alive || att.resting) continue;
        const tgt = pickTarget(sides[(1 - active) as 0 | 1], att);
        if (!tgt) break;
        const before = tgt.def;
        tgt.def -= att.atk;
        const dealt = Math.min(att.atk, Math.max(0, before));
        // 迷人：攻击造成伤害后，为己方企划人回复等量气场
        if (att.keywords.includes('charm') && dealt > 0) ctx.auraHeal[active] += dealt;
        // 破防：超过目标剩余舞台经验的伤害溢出打向对方企划人气场
        if (att.keywords.includes('pierce') && att.atk > before) {
          ctx.heroBonus[(1 - active) as 0 | 1] += att.atk - Math.max(0, before);
        }
        if (tgt.resting && tgt.alive) att.def -= tgt.atk;
        if (tgt.def <= 0 && tgt.alive) killUnit(tgt, sides, ctx);
        if (att.def <= 0 && att.alive) killUnit(att, sides, ctx);
        // 快闪：攻击一次后离场（非破坏、不触发谢幕）
        if (att.alive && att.keywords.includes('flash')) att.alive = false;
      }
      if (!sides[0].some((u) => u.alive) || !sides[1].some((u) => u.alive)) {
        ended = 'winner';
        break;
      }
    }
    if (ended === 'winner') break;
    if (!hasActors(0) && !hasActors(1)) break;
  }

  const leftover = (s: 0 | 1) => sides[s].filter((u) => u.alive).reduce((sum, u) => sum + u.atk, 0);
  const a0Alive = sides[0].some((u) => u.alive);
  const a1Alive = sides[1].some((u) => u.alive);
  let heroDamage: [number, number] = [0, 0];
  let winnerSide: 0 | 1 | null = null;
  if (a0Alive && !a1Alive) {
    heroDamage = [0, leftover(0)];
    winnerSide = 0;
    ended = 'winner';
  } else if (a1Alive && !a0Alive) {
    heroDamage = [leftover(1), 0];
    winnerSide = 1;
    ended = 'winner';
  } else if (!a0Alive && !a1Alive) {
    heroDamage = [0, 0];
    winnerSide = null;
    ended = 'winner';
  } else {
    // 双方均有存活（回合上限）：对拼剩余战力
    heroDamage = [leftover(1), leftover(0)];
    ended = 'cap';
  }

  // 破防溢出：无论胜负都直接扣到被溢出一方的企划人气场
  heroDamage = [heroDamage[0] + ctx.heroBonus[0], heroDamage[1] + ctx.heroBonus[1]];

  return {
    heroDamage,
    auraHeal: ctx.auraHeal,
    survivors: [sides[0].filter((u) => u.alive), sides[1].filter((u) => u.alive)],
    ended,
    winnerSide,
    log: [
      ...log,
      `auraHeal=[${ctx.auraHeal[0]},${ctx.auraHeal[1]}]`,
      `heroDamage=[${heroDamage[0]},${heroDamage[1]}]`,
      `ended=${ended}`,
    ],
  };
}

/** 结算一场对局对双方气场的影响（含开场治疗），并清空已打出的即兴法术。 */
export function applyCombatResult(p0: EnsemblePlayer, p1: EnsemblePlayer, out: CombatOutcome): void {
  p0.aura = p0.aura + out.auraHeal[0] - out.heroDamage[0];
  p1.aura = p1.aura + out.auraHeal[1] - out.heroDamage[1];
  p0.pendingSpells = [];
  p1.pendingSpells = [];
}
