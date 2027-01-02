/**
 * 巡演自动对局 Bot（测试与 R3 平衡自测用，不进入生产代码）：
 * 贪心策略：优先排练 / 休整 / 事件；战斗内先过牌与削血、再登场、英雄技能、增益、攻击；
 * 迎击时优先保场、避免吃气场伤害。用于验证「见习档案下 4 位 Center 均可通关 0 级」与统计时长基线。
 */
import {
  applyTourAction,
  atkOf,
  availableNodes,
  cardAuraCost,
  cheerTokensOf,
  defOf,
  findUnit,
  friendlyUnits,
  getIntentView,
  getTourAttackError,
  getTourChangePositionError,
  getTourSpellError,
  getTourSummonError,
  isAccidentCard,
  isResting,
  tourCardInfo,
  tourVariant,
} from '../src/game/tour';
import { EVENT_MAP as EVENTS_MAP } from '../src/game/tour/data';
import type {
  AllyAction,
  PerfType,
  Position,
  TourAction,
  TourBattleState,
  TourCardInstance,
  TourEventOutcome,
  TourRunState,
  TourUnit,
} from '../src/game/tour';

export interface BotRunStats {
  seed: number;
  actions: number;
  battles: number;
  battleTurns: number;
}

function attempt(run: TourRunState, action: TourAction): TourRunState | null {
  const res = applyTourAction(run, action);
  return res.ok ? res.state : null;
}

function rarityBonus(r: string | undefined): number {
  return r === 'SR' ? 700 : r === 'R' ? 300 : 0;
}

export function cardValue(cardId: string, upgraded = false): number {
  const info = tourCardInfo(cardId);
  const v = tourVariant(cardId, upgraded);
  if (!info || !v) return 0;
  if (info.type === 'character') {
    const atk = v.atk ?? 0;
    const def = v.def ?? 0;
    let s = (atk + def) / 500 + atk / 2000;
    if (v.keywords?.includes('haste')) s += 2;
    if (v.keywords?.includes('spotlight')) s += 0.5;
    s -= (info.relay ?? 0) * 1.5;
    if (info.isKey) s += 2;
    s += rarityBonus(info.rarity) / 1000;
    return s;
  }
  let s = 4 + rarityBonus(info.rarity) / 2000;
  if (cardId === 'purple_secret_deal' || cardId === 'yoru_secret_script') s += 1;
  if (cardId === 'white_stage_support' || cardId === 'white_rehearsal' || cardId === 'rehearsal_time') s += 1.2;
  if (cardId === 'red_heartbeat' || cardId === 'red_full_cheer') s += 1;
  if (cardId === 'blue_silence_requiem') s += 1.5;
  if (cardId === 'yellow_stick_sea' || cardId === 'ritsu_wave' || cardId === 'purple_twin_stand_in') s += 1;
  // 新一批中立卡：按对当前贪心策略的实际收益调整估值
  if (cardId === 'neutral_study_practice') s += 2.2;
  if (cardId === 'neutral_agency_leisure') s += 1.0;
  if (cardId === 'neutral_wake_up') s += 0.8;
  if (cardId === 'neutral_after_school') s += 0.6;
  if (cardId === 'neutral_clear_tea') s -= 0.4;
  if (cardId === 'neutral_breakfast_service' || cardId === 'neutral_dessert_time') s -= 0.6;
  if (cardId === 'neutral_mist_arc' || cardId === 'neutral_hazy_heartbeat') s -= 1.0;
  // 和泉渚新卡：按对当前贪心策略的实际收益调整估值
  if (cardId === 'nagisa_thanks_day') s += 1.5;
  if (cardId === 'nagisa_confluence') s += 0.5;
  if (cardId === 'nagisa_gentle_meeting') s += 1.0;
  if (cardId === 'nagisa_cook' || cardId === 'nagisa_moonlit_pool') s += 0.6;
  return s;
}

function upgradeGain(cardId: string): number {
  const base = tourVariant(cardId, false);
  const up = tourVariant(cardId, true);
  if (!base || !up) return 0;
  let g = ((up.atk ?? 0) - (base.atk ?? 0) + (up.def ?? 0) - (base.def ?? 0)) / 500;
  if (up.text !== base.text) g += 1.5;
  return g + (cardValue(cardId, true) > cardValue(cardId, false) ? 0.2 : 0);
}

function unitValue(u: TourUnit): number {
  if (u.isToken) return 0;
  return u.baseAtk + u.baseDef + u.marks * 400 + (u.isKey ? 600 : 0);
}

const LATE_SPELLS = new Set([
  'yellow_rhythm',
  'ritsu_double_encore',
  'yellow_encore_beat',
  'akari_sweet_encore',
  'white_universal_cheer',
  'white_encore_call',
  'white_stage_rig',
  'red_heartbeat',
  'red_full_cheer',
  'red_cute_declaration',
]);

function pickTarget(run: TourRunState, b: TourBattleState, candidates: string[], action: AllyAction): string {
  const units = candidates
    .map((uid) => findUnit(b, uid)?.unit)
    .filter((u): u is TourUnit => !!u);
  const score = (u: TourUnit): number => {
    switch (action.k) {
      case 'mark':
        return (u.marks === 1 ? 500 : 0) + u.baseAtk * 0.6 + u.baseDef * 0.4 + (u.position === 'attack' ? 300 : 0);
      case 'buffAtk':
        return (u.position === 'attack' ? 500 : 0) + u.baseAtk + (u.keywords.includes('haste') ? 100 : 0);
      case 'extraAttack':
        return (
          (u.position === 'attack' ? 800 : -800) +
          u.baseAtk +
          (u.keywords.includes('haste') ? 150 : 0) -
          (isResting(b, u) && !u.keywords.includes('haste') ? 600 : 0)
        );
      case 'buffDef':
        return u.baseDef + (u.position === 'defense' ? 400 : 0);
      case 'buffBoth':
        return u.baseAtk + u.baseDef;
      case 'tokenCopy':
        return atkOf(run, b, u) + defOf(run, b, u) + u.marks * 400;
      case 'sendToBackstage':
        return -unitValue(u) + (u.isToken ? 1200 : 0) + (u.marks > 0 ? 40000 : 0);
      case 'nagisaSkill':
        return -(u.position === 'attack' ? 600 : 0) - atkOf(run, b, u) * 0.5 - u.marks * 100;
      default:
        return 0;
    }
  };
  return [...units].sort((a, c) => score(c) - score(a))[0]?.uid ?? candidates[0];
}

function chooseIntercept(run: TourRunState, b: TourBattleState, candidates: string[], pressure: number): string {
  const scored = candidates
    .map((uid) => {
      const u = findUnit(b, uid)?.unit;
      if (!u) return { uid, loss: 9999, def: 0 };
      if (u.position === 'defense') {
        const d = defOf(run, b, u);
        return { uid, loss: pressure <= d ? 0 : 10 + unitValue(u) / 1000, def: d };
      }
      const a = atkOf(run, b, u);
      return {
        uid,
        loss: pressure <= a ? 1 : 30 + (pressure - a) / 200 + unitValue(u) / 1000,
        def: 0,
      };
    })
    .sort((x, y) => x.loss - y.loss || x.def - y.def);
  return scored[0]?.uid ?? candidates[0];
}

function spellScore(run: TourRunState, b: TourBattleState, card: TourCardInstance): number {
  const id = card.cardId;
  const info = tourCardInfo(id);
  if (!info) return -1;
  const v = tourVariant(id, card.upgraded);
  if (!v) return -1;
  // 同一张即兴法术每回合只打 1 次（避免抽牌 / 破防法术在同回合反复循环，无实际进展）
  const castThisTurn = b.log.filter((l) => l.turn === b.turn && l.text === `施放即兴法术「${info.name}」`).length;
  if (castThisTurn >= 1) return -1;
  if (id === 'purple_secret_deal' || id === 'yoru_secret_script') {
    return run.aura > run.maxAura * 0.42 ? 7 : -1;
  }
  if (id === 'purple_curtain_swap') {
    return friendlyUnits(b).some((u) => u.isToken) ? 6 : -1;
  }
  if (id === 'purple_encore_song') {
    return b.backstage.some((c) => tourCardInfo(c.cardId)?.type === 'character') ? 4 : -1;
  }
  if (id === 'blue_silence_requiem') return 10;
  if (id === 'neutral_study_practice') return 8;
  if (id === 'neutral_wake_up' || id === 'neutral_after_school') return 6;
  if (id === 'neutral_agency_leisure') return 5.5;
  if (id === 'neutral_clear_tea') return 3.2;
  if (id === 'neutral_breakfast_service') return 3.5;
  if (id === 'neutral_holiday_rain') return -1; // 巡演中只能破坏己方法术卡，Bot 不主动使用
  if (id === 'nagisa_thanks_day') return 7;
  if (id === 'nagisa_confluence') return 5.5;
  if (id === 'nagisa_gentle_meeting') return 5;
  if (info.type === 'program') {
    // Bot 不主动发动「发动」效果：需要发动的节目不在手中空放
    if (
      id === 'neutral_mist_arc' ||
      id === 'neutral_hazy_heartbeat' ||
      id === 'neutral_birds_fish' ||
      id === 'neutral_mood_barometer' ||
      id === 'neutral_sea_fog' ||
      id === 'neutral_current_ionize' ||
      id === 'neutral_dawn_fog_moon_rain'
    ) return -1;
    return b.programs.every((p) => p === null) ? 6 : -1;
  }
  if (info.type === 'field') return b.field?.cardId === id ? -1 : 6;
  if (v.effects.some((e) => e.ops.some((op) => op.k === 'draw'))) {
    // 防无限循环 / 防哑火：可抽的牌太少或手牌接近上限时，抽牌只会原地打转或加速牌库枯竭
    if (b.deck.length + b.discard.length <= 3) return -1;
    if (b.hand.length >= 8) return -1;
    return b.hand.length <= 7 ? 8 : 5;
  }
  if (
    v.effects.some((e) =>
      e.ops.some((op) => op.k === 'summonTokens' || (op.k === 'choose' && op.action.k === 'tokenCopy')),
    )
  ) {
    return 7;
  }
  if (LATE_SPELLS.has(id)) {
    if (id === 'yellow_rhythm' || id === 'ritsu_double_encore' || id === 'yellow_encore_beat') {
      return friendlyUnits(b).some((u) => u.position === 'attack' && !isResting(b, u)) ? 6 : -1;
    }
    if (id === 'akari_sweet_encore') return 7;
    if (id === 'white_stage_rig') return 5;
    return 5;
  }
  return 4;
}

function chooseEarlySpell(run: TourRunState): TourCardInstance | null {
  const b = run.battle!;
  const candidates = b.hand
    .filter((c) => {
      const info = tourCardInfo(c.cardId);
      if (!info || info.type === 'character' || info.type === 'accident') return false;
      if (LATE_SPELLS.has(c.cardId)) return false;
      return getTourSpellError(run, b, c.uid) === null;
    })
    .map((c) => ({ c, s: spellScore(run, b, c) }))
    .filter((x) => x.s > 0)
    .sort((x, y) => y.s - x.s);
  return candidates[0]?.c ?? null;
}

function chooseLateSpell(run: TourRunState): TourCardInstance | null {
  const b = run.battle!;
  const candidates = b.hand
    .filter((c) => {
      if (!LATE_SPELLS.has(c.cardId)) return false;
      return getTourSpellError(run, b, c.uid) === null;
    })
    .map((c) => ({ c, s: spellScore(run, b, c) }))
    .filter((x) => x.s > 0)
    .sort((x, y) => y.s - x.s);
  return candidates[0]?.c ?? null;
}

function chooseSummon(run: TourRunState): Extract<TourAction, { type: 'SUMMON' }> | null {
  const b = run.battle!;
  if (b.summonsLeft <= 0) return null;
  let best: { action: Extract<TourAction, { type: 'SUMMON' }>; value: number } | null = null;
  for (const card of b.hand) {
    const info = tourCardInfo(card.cardId);
    const v = tourVariant(card.cardId, card.upgraded);
    if (!info || !v || info.type !== 'character') continue;
    if (getTourSummonError(run, b, card.uid) !== null) continue;
    const cost = cardAuraCost(card.cardId, card.upgraded);
    // 气场偏低时不使用自损登场的角色（保留至少 60% 气场）
    if (cost > 0 && run.aura - cost < run.maxAura * 0.6) continue;
    const relay = info.relay ?? 0;
    const units = friendlyUnits(b);
    let relayUids: string[] = [];
    let relayCheerSubs = 0;
    if (relay > 0) {
      if (info.relayCheerSubstitute) {
        const maxSubs = Math.min(relay, Math.floor(cheerTokensOf(b) / 2));
        const needUnits = Math.max(0, relay - maxSubs);
        if (units.length < needUnits) continue;
        relayUids = [...units]
          .sort((x, y) => unitValue(x) - unitValue(y))
          .slice(0, Math.min(relay, units.length))
          .map((u) => u.uid);
        relayCheerSubs = relay - relayUids.length;
      } else {
        if (units.length < relay) continue;
        relayUids = [...units]
          .sort((x, y) => unitValue(x) - unitValue(y))
          .slice(0, relay)
          .map((u) => u.uid);
      }
    }
    const slots =
      relay > 0
        ? b.units
            .map((u, i) => ({ u, i }))
            .filter(({ u }) => u === null || relayUids.includes(u.uid))
            .map(({ i }) => i)
        : [b.units.findIndex((u) => u === null)].filter((i) => i >= 0);
    if (slots.length === 0) continue;
    const atk = v.atk ?? 0;
    const def = v.def ?? 0;
    const hasHaste = !!v.keywords?.includes('haste');
    const nextPressure = getIntentView(run, b).pressure;
    let position: Position;
    if (hasHaste) position = 'attack';
    // 敌方本回合没有压力（干扰 / 蓄势）：先以攻击表示站场，下回合即可出手
    else if (nextPressure <= 0) position = 'attack';
    else if (def > atk) position = 'defense';
    else if (def === atk) position = nextPressure > atk ? 'defense' : 'attack';
    else {
      const hasShield = friendlyUnits(b).some((u) => u.position === 'defense');
      position = !hasShield && nextPressure > atk && (run.aura < run.maxAura * 0.6 || cost > 0) ? 'defense' : 'attack';
    }
    // 自损登场且有被下一回合压力击破风险时，改守备表示（守备被破坏不扣气场，少亏 1 份代价）
    if (!hasHaste && cost > 0 && nextPressure > atk && def >= 500) position = 'defense';
    // 气场偏低时，高守备单位守备迎击（守备破坏不扣气场）
    if (run.aura < run.maxAura * 0.25 && def >= atk * 0.8) position = 'defense';
    const slot = slots[0];
    if (getTourSummonError(run, b, card.uid, slot, position, relayUids, relayCheerSubs) !== null) continue;
    const value =
      atk +
      def +
      (v.keywords?.includes('haste') ? 600 : 0) +
      (v.keywords?.includes('spotlight') ? 150 : 0) +
      (info.isKey ? 400 : 0) +
      rarityBonus(info.rarity) -
      relay * 900;
    if (!best || value > best.value) {
      best = { action: { type: 'SUMMON', handUid: card.uid, slot, position, relayUids, relayCheerSubs }, value };
    }
  }
  return best?.action ?? null;
}

function wantHeroSkill(run: TourRunState, b: TourBattleState): boolean {
  switch (run.heroId) {
    case 'hero_nagisa':
      // 仅在需要回复时摘除标记（避免无谓削弱场上攻击力）
      return run.aura < run.maxAura * 0.8 && friendlyUnits(b).some((u) => u.marks >= 1);
    case 'hero_rinne':
      return false; // 被动技能，无需主动发动
    case 'hero_mio':
      // 抽 1 弃 1：手牌不为空且牌库还有牌时用来筛手牌
      return b.deck.length > 0 && b.hand.length >= 1 && b.hand.length <= 6;
    case 'hero_kihou':
      return true;
    default:
      return true;
  }
}

function attackPriority(u: TourUnit): number {
  // 先让其他角色攻击（活力舞者·葵需要「本回合有其他角色已攻击过」），高攻优先（快闪 Live 首次攻击 +1000）
  const isAoi = u.cardId === 'yellow_dancer_aoi';
  return (isAoi ? 100000 : 0) - u.baseAtk;
}

function battleStep(run: TourRunState): TourRunState | null {
  const b = run.battle!;
  if (b.stage === 'mulligan') {
    const shuffle = b.hand.filter((c) => isAccidentCard(c.cardId)).map((c) => c.uid);
    return attempt(run, { type: 'MULLIGAN', cardUids: shuffle });
  }
  if (b.pending) {
    const p = b.pending;
    if (p.kind === 'intercept') {
      return attempt(run, {
        type: 'RESOLVE_INTERCEPT',
        unitUid: chooseIntercept(run, b, p.candidates, p.pressure),
      });
    }
    if (p.kind === 'select_target') {
      return attempt(run, { type: 'RESOLVE_PENDING', uid: pickTarget(run, b, p.candidates, p.action) });
    }
    if (p.kind === 'pick_top2') {
      const sorted = [...p.topCards].sort(
        (x, y) =>
          cardValue(y.cardId, y.upgraded) +
          (tourCardInfo(y.cardId)?.type === 'character' && p.charMood ? 2 : 0) -
          (cardValue(x.cardId, x.upgraded) + (tourCardInfo(x.cardId)?.type === 'character' && p.charMood ? 2 : 0)),
      );
      return attempt(run, { type: 'RESOLVE_PENDING', uid: sorted[0].uid });
    }
    if (p.kind === 'select_backstage') {
      const cards = b.backstage
        .filter((c) => p.candidates.includes(c.uid))
        .sort((x, y) => cardValue(y.cardId, y.upgraded) - cardValue(x.cardId, x.upgraded));
      return attempt(run, { type: 'RESOLVE_PENDING', uid: cards[0]?.uid ?? p.candidates[0] });
    }
    if (p.kind === 'select_deck' || p.kind === 'select_fog') {
      const cards = [...b.deck, ...b.backstage]
        .filter((c) => p.candidates.includes(c.uid))
        .sort((x, y) => cardValue(y.cardId, y.upgraded) - cardValue(x.cardId, x.upgraded));
      return attempt(run, { type: 'RESOLVE_PENDING', uid: cards[0]?.uid ?? p.candidates[0] });
    }
    if (p.kind === 'select_stat') {
      return attempt(run, { type: 'RESOLVE_PENDING', uid: 'atk' });
    }
    if (p.kind === 'select_study') {
      const choice = friendlyUnits(b).length > 0 ? 'atk' : 'draw';
      return attempt(run, { type: 'RESOLVE_PENDING', uid: p.candidates.includes(choice) ? choice : p.candidates[0] });
    }
    if (p.kind === 'select_arc') {
      const choice = friendlyUnits(b).length < 3 ? 'token' : 'spell';
      return attempt(run, { type: 'RESOLVE_PENDING', uid: p.candidates.includes(choice) ? choice : p.candidates[0] });
    }
    if (p.kind === 'select_cook') {
      const needHeal = run.aura < run.maxAura * 0.6;
      const choice = needHeal ? 'heal' : p.candidates.includes('mark') ? 'mark' : 'heal';
      return attempt(run, { type: 'RESOLVE_PENDING', uid: choice });
    }
    if (p.kind === 'select_nagisa_mode') {
      const choice = run.aura < run.maxAura * 0.9 ? 'heal' : b.deck.length + b.discard.length > 0 ? 'draw' : 'heal';
      return attempt(run, { type: 'RESOLVE_PENDING', uid: choice });
    }
    if (p.kind === 'select_turn_light') {
      const choice = p.candidates.includes('add') ? 'add' : 'remove';
      return attempt(run, { type: 'RESOLVE_PENDING', uid: choice });
    }
    if (p.kind === 'select_turn_light_target') {
      return attempt(run, { type: 'RESOLVE_PENDING', uid: p.candidates[0] });
    }
    if (p.kind === 'select_program') {
      return attempt(run, { type: 'RESOLVE_PENDING', uid: p.candidates[0] });
    }
    if (p.kind === 'select_bird_fish') {
      return attempt(run, { type: 'RESOLVE_PENDING', uid: 'reduce' });
    }
    if (p.kind === 'select_shopping') {
      let choice = p.candidates[0];
      if (p.candidates.includes('token') && friendlyUnits(b).length < 4) choice = 'token';
      else if (run.aura < run.maxAura * 0.75 && p.candidates.includes('heal')) choice = 'heal';
      else if (p.candidates.includes('draw') && b.deck.length + b.discard.length > 2) choice = 'draw';
      return attempt(run, { type: 'RESOLVE_PENDING', uid: choice });
    }
    if (p.kind === 'select_zone_card') {
      const cards = [...b.deck, ...b.backstage]
        .filter((c) => p.candidates.includes(c.uid))
        .sort((x, y) => cardValue(y.cardId, y.upgraded) - cardValue(x.cardId, x.upgraded));
      return attempt(run, { type: 'RESOLVE_PENDING', uid: cards[0]?.uid ?? p.candidates[0] });
    }
    if (p.kind === 'select_sea_fog_mode') {
      return attempt(run, { type: 'RESOLVE_PENDING', uid: 'counter' });
    }
    if (p.kind === 'select_ionize_mode') {
      return attempt(run, { type: 'RESOLVE_PENDING', uid: 'counter' });
    }
    if (p.kind === 'select_ionize_char') {
      const cards = b.backstage
        .filter((c) => p.candidates.includes(c.uid))
        .sort((x, y) => cardValue(y.cardId, y.upgraded) - cardValue(x.cardId, x.upgraded));
      return attempt(run, { type: 'RESOLVE_PENDING', uid: cards[0]?.uid ?? p.candidates[0] });
    }
    if (p.kind === 'discover') {
      const best = [...p.candidates].sort((x, y) => cardValue(y) - cardValue(x))[0];
      return attempt(run, { type: 'RESOLVE_PENDING', uid: best ?? p.candidates[0] });
    }
    if (p.kind === 'select_pay_tier') {
      // 尽量选可负担的最高档位，但不把自己打进垂危（气场不足上限一半）
      const tiers = p.candidates.map((v) => Number(v)).sort((x, y) => y - x);
      const safe = tiers.find((t) => run.aura - t >= run.maxAura * 0.5);
      const pick = String(safe ?? tiers[tiers.length - 1] ?? tiers[0]);
      return attempt(run, { type: 'RESOLVE_PENDING', uid: pick });
    }
    if (p.kind === 'select_hand_discard') {
      const cards = b.hand
        .filter((c) => p.candidates.includes(c.uid))
        .sort((x, y) => cardValue(x.cardId, x.upgraded) - cardValue(y.cardId, y.upgraded));
      return attempt(run, { type: 'RESOLVE_PENDING', uid: cards[0]?.uid ?? p.candidates[0] });
    }
    // 兜底：其余待选类型统一选第一个合法候选，保证自动对局永不因新增待选而卡住
    if (p.candidates.length > 0) {
      return attempt(run, { type: 'RESOLVE_PENDING', uid: p.candidates[0] });
    }
  }
  if (b.stage === 'player' && !b.resume) {
    const early = chooseEarlySpell(run);
    if (early) {
      const next = attempt(run, { type: 'CAST_SPELL', handUid: early.uid });
      if (next) return next;
    }
    const summon = chooseSummon(run);
    if (summon) {
      const next = attempt(run, summon);
      if (next) return next;
    }
    if (!b.heroSkillUsed && wantHeroSkill(run, b)) {
      const next = attempt(run, { type: 'USE_HERO_SKILL' });
      if (next) return next;
    }
    // 攻击表示角色若会被本回合敌方压力击破且差值较大（反噬 ≥1000），在出手前先转回守备表示
    // （守备被破坏不扣气场）；若能直接击破敌方则保持攻击表示抢杀
    const threatView = getIntentView(run, b);
    if (threatView.pressure > 0) {
      const attackersPotential = friendlyUnits(b)
        .filter((u) => u.position === 'attack' && !isResting(b, u))
        .reduce((sum, u) => sum + atkOf(run, b, u), 0);
      const canFinish =
        Math.round(attackersPotential * (1 + 0.5 * b.goodMood) * (b.enemy.breakLayers > 0 ? 1.5 : 1)) >= b.enemy.momentum;
      if (!canFinish) {
        for (const u of friendlyUnits(b)) {
          if (u.position !== 'attack' || isResting(b, u)) continue;
          const a = atkOf(run, b, u);
          if (threatView.pressure <= a) continue;
          const diff = threatView.pressure - a;
          const def = defOf(run, b, u);
          // 仅在「转守备能活下来 / 反噬巨大（≥2000）/ 不转就会气场合计归零」时才转守备，避免过度保守导致零输出僵局
          const worthDefending = def >= threatView.pressure || diff >= 2000 || run.aura <= diff;
          if (worthDefending && getTourChangePositionError(run, b, u.uid) === null) {
            const next = attempt(run, { type: 'CHANGE_POSITION', unitUid: u.uid });
            if (next) return next;
          }
        }
      }
    }
    // 守备角色转攻击表示（守备→攻击后可立即攻击）：仅在有把握不因此损失气场时切换
    const defenseUnits = friendlyUnits(b).filter((u) => u.position === 'defense');
    const intentView = getIntentView(run, b);
    const curPressure = intentView.pressure;
    const curHits = curPressure > 0 ? Math.max(1, intentView.hits) : 0;
    const spotlightDefenseCount = defenseUnits.filter((u) => u.keywords.includes('spotlight')).length;
    const flipCandidate = defenseUnits
      .filter((u) => {
        if (isResting(b, u)) return false;
        if (getTourChangePositionError(run, b, u.uid) !== null) return false;
        const a = atkOf(run, b, u);
        if (a < 500) return false;
        // 本回合敌方没有压力：先转攻击输出，下回合若出现威胁再转回守备
        if (curHits === 0) return true;
        // 舞台能力足以弹开压力：攻击表示也很安全
        if (a >= curPressure) return true;
        // 聚光角色会被强制迎击：不能弹开压力时绝不贸然转攻击
        if (u.keywords.includes('spotlight')) return false;
        // 场上有足够的聚光守备墙吸收全部压力段数
        if (spotlightDefenseCount >= curHits) return true;
        // 或切走之后仍有足够的其他守备单位吸收全部压力段数
        return defenseUnits.length >= curHits + 1;
      })
      .sort((x, y) => atkOf(run, b, y) - atkOf(run, b, x))[0];
    if (flipCandidate) {
      const next = attempt(run, { type: 'CHANGE_POSITION', unitUid: flipCandidate.uid });
      if (next) return next;
    }
    const late = chooseLateSpell(run);
    if (late) {
      const next = attempt(run, { type: 'CAST_SPELL', handUid: late.uid });
      if (next) return next;
    }
    const attackers = friendlyUnits(b)
      .filter((u) => getTourAttackError(run, b, u.uid) === null)
      .sort((x, y) => attackPriority(x) - attackPriority(y));
    if (attackers.length > 0) {
      const next = attempt(run, { type: 'DECLARE_ATTACK', attackerUid: attackers[0].uid });
      if (next) return next;
    }
    return attempt(run, { type: 'END_TURN' });
  }
  return null;
}

function preferredStat(run: TourRunState): PerfType {
  const counts: Record<PerfType, number> = { vo: 0, da: 0, vi: 0 };
  for (const c of run.deck) {
    const p = tourCardInfo(c.cardId)?.perf;
    if (p) counts[p] += c.upgraded ? 1.5 : 1;
  }
  // 表现（Vi）只提供首回合高扬，对持续作战帮助较小 → 权重降低，优先堆声乐 / 舞蹈
  counts.vi *= 0.55;
  if (counts.vo >= counts.da && counts.vo >= counts.vi) return 'vo';
  if (counts.da >= counts.vi) return 'da';
  return 'vi';
}

function optionScore(run: TourRunState, outcome: TourEventOutcome): number {
  let s = 0;
  if (outcome.stats) for (const k of ['vo', 'da', 'vi'] as const) s += (outcome.stats[k] ?? 0) * 3;
  if (outcome.chooseStat) s += outcome.chooseStat * 3;
  if (outcome.stardust) {
    if (outcome.stardust < 0 && run.stardust + outcome.stardust < 0) return -999;
    s += outcome.stardust > 0 ? outcome.stardust * 0.25 : outcome.stardust * 0.6;
  }
  if (outcome.fans) s += outcome.fans * 0.5;
  if (outcome.aura) {
    if (outcome.aura < 0 && run.aura + outcome.aura <= 0) return -999;
    s += outcome.aura > 0 ? outcome.aura * 0.45 : outcome.aura * (run.aura < run.maxAura * 0.5 ? 1.6 : 0.5);
  }
  if (outcome.randomItem) s += 8;
  if (outcome.randomCard) s += 6;
  if (outcome.randomDrink) s += 3;
  if (outcome.permanentAccident) s -= 12;
  return s;
}

function nodeScore(run: TourRunState, type: string): number {
  switch (type) {
    case 'rehearsal':
      return 10;
    case 'rest':
      return run.aura < run.maxAura * 0.6 ? 12 : run.deck.some((c) => !c.upgraded) ? 5 : 3;
    case 'event':
      return 7.5;
    case 'chest':
      return 7.5;
    case 'shop':
      return run.stardust >= 60 ? 8 : run.stardust >= 35 ? 4 : 0.5;
    case 'performance':
      return 6.5;
    case 'elite':
      return 6;
    case 'boss':
      return 100;
    default:
      return 0;
  }
}

function chooseBestUpgrade(run: TourRunState): string | null {
  const cards = run.deck.filter((c) => !c.upgraded);
  if (cards.length === 0) return null;
  return [...cards].sort((a, c) => upgradeGain(c.cardId) - upgradeGain(a.cardId))[0].uid;
}

function handlePendingDrink(run: TourRunState): TourRunState | null {
  const newId = run.pendingDrink;
  if (!newId) return null;
  const rank = (id: string) => (id === 'drink_honey_lemon' ? 3 : id === 'drink_energy' ? 2 : 1);
  const worstIdx = run.drinks.reduce((best, id, i) => (rank(id) < rank(run.drinks[best]) ? i : best), 0);
  if (run.drinks.length > 0 && rank(newId) > rank(run.drinks[worstIdx])) {
    return attempt(run, { type: 'DRINK_CHOICE', choice: worstIdx });
  }
  return attempt(run, { type: 'DRINK_CHOICE', choice: 'discard' });
}

function shopStep(run: TourRunState): TourRunState | null {
  const shop = run.shop;
  if (!shop) return attempt(run, { type: 'SHOP_LEAVE' });
  // 1) 低气场先买蜂蜜柠檬水
  if (run.aura < run.maxAura * 0.6) {
    const idx = shop.drinks.findIndex((d) => d.drinkId === 'drink_honey_lemon' && !d.sold && run.stardust >= d.price);
    if (idx >= 0) {
      const next = attempt(run, { type: 'SHOP_BUY', kind: 'drink', index: idx });
      if (next) return next;
    }
  }
  // 2) 护理事故牌
  if (run.deck.some((c) => isAccidentCard(c.cardId))) {
    const next = attempt(run, { type: 'SHOP_SERVICE', service: 'remove_accident' });
    if (next) return next;
  }
  // 3) 道具
  if (shop.item && !shop.item.sold && run.stardust >= shop.item.price) {
    const next = attempt(run, { type: 'SHOP_BUY', kind: 'item', index: 0 });
    if (next) return next;
  }
  // 4) 最值得买的卡牌
  const buyable = shop.cards
    .map((c, i) => ({ c, i, v: cardValue(c.cardId) }))
    .filter((x) => !x.c.sold && run.stardust >= x.c.price && x.v >= 4.6)
    .sort((a, c) => c.v - a.v);
  if (buyable.length > 0) {
    const next = attempt(run, { type: 'SHOP_BUY', kind: 'card', index: buyable[0].i });
    if (next) return next;
  }
  // 5) 特调（有余钱时补充能量饮料）
  const energy = shop.drinks.findIndex((d) => d.drinkId === 'drink_energy' && !d.sold && run.stardust >= d.price + 20);
  if (energy >= 0 && run.drinks.length < 3) {
    const next = attempt(run, { type: 'SHOP_BUY', kind: 'drink', index: energy });
    if (next) return next;
  }
  return attempt(run, { type: 'SHOP_LEAVE' });
}

function runStep(run: TourRunState): TourRunState | null {
  if (run.pendingDrink) return handlePendingDrink(run);
  switch (run.phase) {
    case 'plan': {
      const pref = ['plan_steady', 'plan_traffic', 'plan_strength', 'plan_word_of_mouth', 'plan_variety', 'plan_indie_label'];
      const pick = [...run.planChoices].sort((a, c) => pref.indexOf(a) - pref.indexOf(c))[0];
      return pick ? attempt(run, { type: 'CHOOSE_PLAN', planId: pick }) : null;
    }
    case 'map': {
      const map = run.maps[run.act - 1];
      const avail = availableNodes(map, run.column, run.currentNodeId);
      if (avail.length === 0) return null;
      const pick = [...avail].sort((a, c) => nodeScore(run, c.type) - nodeScore(run, a.type))[0];
      return attempt(run, { type: 'ENTER_NODE', nodeId: pick.id });
    }
    case 'offer': {
      if (!run.offer) return null;
      const best = [...run.offer.choices].sort(
        (a, c) =>
          cardValue(c) + (tourCardInfo(c)?.type === 'character' ? 1.2 : 0) -
          (cardValue(a) + (tourCardInfo(a)?.type === 'character' ? 1.2 : 0)),
      )[0];
      const next = best ? attempt(run, { type: 'PICK_OFFER', cardId: best }) : null;
      return next ?? attempt(run, { type: 'PICK_OFFER', cardId: null });
    }
    case 'rehearsal':
      return attempt(run, { type: 'REHEARSAL_CHOICE', stat: preferredStat(run) });
    case 'rest': {
      if (run.aura < run.maxAura * 0.72) return attempt(run, { type: 'REST_CHOICE', choice: 'rest' });
      if (run.deck.some((c) => !c.upgraded)) return attempt(run, { type: 'REST_CHOICE', choice: 'train' });
      return attempt(run, { type: 'REST_CHOICE', choice: 'rest' });
    }
    case 'train': {
      const uid = chooseBestUpgrade(run);
      return attempt(run, { type: 'TRAIN_PICK', uid }) ?? attempt(run, { type: 'TRAIN_PICK', uid: null });
    }
    case 'event': {
      const eventId = run.eventCtx?.eventId;
      if (!eventId) return null;
      return eventStep(run, eventId);
    }
    case 'event_result':
      return attempt(run, { type: 'EVENT_CONTINUE' });
    case 'chest':
      return attempt(run, { type: 'CHEST_CONTINUE' });
    case 'shop':
      return shopStep(run);
    case 'remove':
      return attempt(run, { type: 'SHOP_REMOVE_PICK', uid: null });
    default:
      return null;
  }
}

function eventStep(run: TourRunState, eventId: string): TourRunState | null {
  const ev = EVENTS_MAP[eventId];
  if (!ev) return attempt(run, { type: 'EVENT_CHOICE', optionIndex: 0 });
  const ranked = ev.options
    .map((opt, i) => ({ i, score: optionScore(run, opt.outcome) }))
    .filter((x) => x.score > -900)
    .sort((a, c) => c.score - a.score);
  const pick = ranked[0] ?? { i: 0, score: 0 };
  const outcome = ev.options[pick.i].outcome;
  if (outcome.chooseStat) {
    return attempt(run, { type: 'EVENT_CHOICE', optionIndex: pick.i, stat: preferredStat(run) });
  }
  return attempt(run, { type: 'EVENT_CHOICE', optionIndex: pick.i });
}

/** 单步 Bot 行动（供完整模拟与调试使用） */
export function botStep(run: TourRunState): TourRunState | null {
  if (run.phase === 'result') return null;
  if (run.pendingDrink) return handlePendingDrink(run);
  if (run.phase === 'battle' && run.battle) return battleStep(run);
  return runStep(run);
}

/** 完整模拟一局；返回终局状态与统计 */
export function playFullRun(initial: TourRunState, maxSteps = 6000): { run: TourRunState; stats: BotRunStats } {
  let run = initial;
  const stats: BotRunStats = { seed: initial.seed, actions: 0, battles: 0, battleTurns: 0 };
  let lastBattleKey = '';
  let steps = 0;
  let lastSig = '';
  let sameSig = 0;
  while (run.phase !== 'result' && steps < maxSteps) {
    const b = run.battle;
    const sig = b
      ? `B|${run.act}|${run.column}|${b.stage}|${b.turn}|${b.pending?.kind ?? '-'}|${b.hand
          .map((c) => c.cardId)
          .join(',')}|${b.deck.length}|${b.discard.length}|${run.aura}|${b.enemy.momentum}|${b.units
          .map((u) => (u ? `${u.position}${u.baseAtk + u.tempAtk}/${u.baseDef}` : '-'))
          .join(';')}|${b.summonsLeft}|${b.heroSkillUsed}`
      : `R|${run.phase}|${run.act}|${run.column}|${run.currentNodeId ?? '-'}|${run.aura}|${run.stardust}|${run.deck.length}|${run.lastOutcome ?? ''}`;
    if (sig === lastSig) sameSig += 1;
    else {
      lastSig = sig;
      sameSig = 0;
    }
    if (sameSig > 24) break;
    let next: TourRunState | null = null;
    if (run.phase === 'battle' && run.battle) {
      const key = `${run.act}-${run.currentNodeId}-${run.battle.nodeKind}`;
      if (key !== lastBattleKey) {
        lastBattleKey = key;
        stats.battles += 1;
      }
      const prevTurn = run.battle.turn;
      next = botStep(run);
      if (next?.battle && next.battle.turn > prevTurn) stats.battleTurns += 1;
    } else {
      lastBattleKey = '';
      next = botStep(run);
    }
    if (!next) break;
    run = next;
    stats.actions += 1;
    steps += 1;
  }
  return { run, stats };
}

export { isResting };
