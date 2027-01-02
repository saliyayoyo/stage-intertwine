/**
 * 合演（自走棋）—— 英雄技能。沿用 4 位企划人，各有不同合演技能（部分消耗资金）。
 * 主动技在招募期发动；被动技在招募阶段开始时自动触发。
 */
import type { EnsembleCardDef, EnsemblePlayer, EnsembleState, Faction } from './types';
import { rarityForLevel } from './types';
import { HERO_BY_ID, POOL } from './data';
import type { ActResult } from './economy';

export function availableInstants(state: EnsembleState, rarity: EnsembleCardDef['rarity']): EnsembleCardDef[] {
  const pool = POOL.filter((c) => c.type === 'instant' && c.faction !== state.bannedFaction);
  return pool.filter((c) => c.rarity === rarity);
}

/** 发动英雄主动技（和泉渚 / 天隙凛音 / 月城澪）。 */
export function activateHeroSkill(state: EnsembleState, seat: number, targetUid?: string): ActResult {
  const p = state.players[seat];
  const hero = HERO_BY_ID[p.heroId];
  if (!hero) return { ok: false, reason: '无英雄' };
  if (hero.skill.kind !== 'active') return { ok: false, reason: '该英雄技能为被动' };
  if (!p.alive) return { ok: false, reason: '已淘汰' };
  const cost = hero.skill.cost;
  if (p.funds < cost) return { ok: false, reason: '资金不足' };

  switch (p.heroId) {
    case 'hero_nagisa': {
      p.funds -= cost;
      const f: Faction = 'red';
      const cur = p.auraByFaction?.[f] ?? { atk: 0, def: 0 };
      p.auraByFaction = { ...(p.auraByFaction ?? {}), [f]: { atk: cur.atk + 100, def: cur.def + 100 } };
      return { ok: true };
    }
    case 'hero_rinne': {
      if (!targetUid) return { ok: false, reason: '需选择目标' };
      const u = p.field.find((x) => x.uid === targetUid) ?? p.bench.find((x) => x.uid === targetUid);
      if (!u) return { ok: false, reason: '目标不存在' };
      p.funds -= cost;
      u.resting = true;
      u.atk += 500;
      u.def += 500;
      return { ok: true };
    }
    case 'hero_mio': {
      p.aura = Math.max(0, p.aura - 200);
      p.funds = p.funds - cost + 1;
      if (p.aura <= 0) p.alive = false;
      return { ok: true };
    }
    default:
      return { ok: false, reason: '未知英雄' };
  }
}

/** 被动技：神宫寺其方 —— 每个招募阶段开始获得一张当前等级稀有度的法术。 */
export function heroPassiveOnRecruit(p: EnsemblePlayer, state: EnsembleState): void {
  if (p.heroId !== 'hero_kihou') return;
  const rarity = rarityForLevel(p.level);
  let pool = availableInstants(state, rarity);
  if (!pool.length) pool = POOL.filter((c) => c.type === 'instant' && c.faction !== state.bannedFaction);
  if (!pool.length) return;
  const card = pool[p.seat % pool.length];
  p.handSpells.push(card);
}
