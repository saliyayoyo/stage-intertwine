/**
 * 巡演单局流程：开场（选 Center / 难度）→ 企划案三选一 → 日程表 7 列 → 各节点结算（演出 / 加演 / 排练 /
 * 休整 / 事务所 / 外景 / 物资 / Boss）→ 幕间转场与终场评价。
 * 所有随机走独立种子随机（run.rngState）；applyTourAction 采用「克隆 → 校验 → 结算 → 返回」。
 */
import { cardsForHero, HERO_MAP, CARD_MAP } from '../data';
import type { CardDef, PerfType } from '../types';
import { computeUnlocks, isCardUnlocked, loadArchive } from './archive';
import {
  addCardToHand,
  addMark,
  applyBattleAction,
  battleLog,
  createTourBattle,
  damageEnemyByEffect,
  friendlyUnits,
  gainMood,
  summonToken,
  tourDrawCards,
  tourHealFlat,
} from './battle';
import { PERF_META, isAccidentCard, starterDeckList, tourCardInfo } from './cards';
import {
  DRINKS,
  DRINK_MAP,
  DRINK_SLOTS,
  ENEMY_POOLS,
  EVENTS,
  EVENT_MAP,
  ITEM_MAP,
  PLANS,
  actMeta,
  centerStarterItem,
  difficultyMods,
  evaluateRunResult,
  isAffinityEligible,
} from './data';
import { NODE_META, availableNodes, generateActMap } from './map';
import { tourInt, tourPick, tourRand, tourShuffle } from './rng';
import type {
  ArchiveUnlocks,
  PerfType as TourPerfType,
  TourAction,
  TourActionResult,
  TourArchiveState,
  TourBattleState,
  TourCardInstance,
  TourDeckCard,
  TourEventOutcome,
  TourOffer,
  TourRunState,
  TourShopState,
  TourNodeType,
  RunResultKind,
} from './types';
import { isBattleAction } from './types';

// ───────────────────────── 小工具 ─────────────────────────

function newUid(run: TourRunState, prefix = 'd'): string {
  const uid = `${prefix}${run.uidSeq}`;
  run.uidSeq += 1;
  return uid;
}

function runHasKey(run: TourRunState): boolean {
  return run.deck.some((c) => !!CARD_MAP[c.cardId]?.key);
}

/** 属性上限：默认 12；持有道具「上限练习器材」时提升到 18 */
export function perfCap(run: TourRunState): number {
  return run.items.includes('item_practice_gear') ? 18 : 12;
}

/** 统一属性成长入口：舞蹈每点使气场上限 +200，并同步回复等量气场 */
export function addPerfStat(run: TourRunState, stat: TourPerfType, delta: number): number {
  const before = run.stats[stat];
  const cap = perfCap(run);
  run.stats[stat] = Math.max(0, Math.min(cap, before + delta));
  const actual = run.stats[stat] - before;
  if (stat === 'da' && actual !== 0) {
    run.maxAura += actual * 200;
    run.aura = Math.max(0, Math.min(run.maxAura, run.aura + actual * 200));
  }
  return actual;
}

/** 统一星屑获得入口：表现每点使星屑获得 +5%（仅正向获得生效，花费不打折） */
export function gainStardust(run: TourRunState, amount: number): number {
  if (amount <= 0) {
    run.stardust += amount;
    return amount;
  }
  const gain = Math.round(amount * (1 + run.stats.vi * 0.05));
  run.stardust += gain;
  return gain;
}

interface WeightedCard {
  cardId: string;
  weight: number;
}

function pickWeighted(run: TourRunState, pool: WeightedCard[], count: number): string[] {
  const items = pool.filter((p) => p.weight > 0);
  const result: string[] = [];
  while (result.length < count && items.length > 0) {
    const total = items.reduce((s, i) => s + i.weight, 0);
    if (total <= 0) break;
    let r = tourRand(run) * total;
    let idx = 0;
    for (let i = 0; i < items.length; i += 1) {
      r -= items[i].weight;
      idx = i;
      if (r < 0) break;
    }
    result.push(items[idx].cardId);
    items.splice(idx, 1);
  }
  return result;
}

// ───────────────────────── 内容池 / 价格 ─────────────────────────

function heroPoolCards(run: TourRunState): CardDef[] {
  return cardsForHero(run.heroId).filter((c) => !!tourCardInfo(c.id) && isCardUnlocked(run.unlocks, c.id));
}

export function generateCardChoices(
  run: TourRunState,
  kind: 'normal' | 'elite' | 'boss' | 'sp',
  count: number,
  perfFilter?: TourPerfType,
): string[] {
  const base = heroPoolCards(run);
  const pool = base.filter((c) => !c.key);
  const keyAllowed = (kind === 'elite' || kind === 'boss') && !runHasKey(run);
  const rarityWeight = (c: CardDef, n: number, r: number, sr: number) =>
    c.rarity === 'N' ? n : c.rarity === 'R' ? r : c.rarity === 'SR' ? sr : 0;

  if (kind === 'sp') {
    const filtered = pool.filter((c) => tourCardInfo(c.id)?.perf === perfFilter);
    const weights = filtered.map((c) => ({ cardId: c.id, weight: rarityWeight(c, 5, 5, 3) }));
    return pickWeighted(run, weights, count);
  }
  if (kind === 'normal') {
    const weights = pool.map((c) => ({ cardId: c.id, weight: rarityWeight(c, 5, 5, 3) }));
    return pickWeighted(run, weights, count);
  }
  if (kind === 'elite') {
    const weights: WeightedCard[] = [
      ...pool.map((c) => ({ cardId: c.id, weight: rarityWeight(c, 1, 4, 4) })),
      ...(keyAllowed ? base.filter((c) => c.key).map((c) => ({ cardId: c.id, weight: 2 })) : []),
    ];
    return pickWeighted(run, weights, count);
  }
  // Boss：优先当前已解锁的最高稀有度（有 SR 时全 SR，否则 R 为主），KEY 可入池
  const hasSR = pool.some((c) => c.rarity === 'SR');
  const target = hasSR ? 'SR' : 'R';
  const primary = pool.filter((c) => c.rarity === target);
  const fallback = pool.filter((c) => c.rarity !== target);
  const weights: WeightedCard[] = [
    ...primary.map((c) => ({ cardId: c.id, weight: 3 })),
    ...(keyAllowed ? base.filter((c) => c.key).map((c) => ({ cardId: c.id, weight: 4 })) : []),
    ...fallback.map((c) => ({ cardId: c.id, weight: 1 })),
  ];
  return pickWeighted(run, weights, count);
}

function randomUnlockedItem(run: TourRunState): string | null {
  const pool = run.unlocks.items.filter((id) => !!ITEM_MAP[id] && isAffinityEligible(run.heroId, ITEM_MAP[id]));
  if (pool.length === 0) return null;
  const fresh = pool.filter((id) => !run.items.includes(id));
  const list = fresh.length > 0 ? fresh : pool;
  return tourPick(run, list);
}

/** 该偶像本局可饮用 / 可购入的特调（专属 + 同色 + 通用） */
export function eligibleDrinks(run: TourRunState): typeof DRINKS {
  return DRINKS.filter((d) => isAffinityEligible(run.heroId, d));
}

/** 获得道具时的即时效果（营养料理包 / 上限练习器材等） */
function applyItemAcquireEffect(run: TourRunState, itemId: string): string {
  if (itemId === 'item_meal_pack') {
    run.maxAura += 2500;
    const before = run.aura;
    tourHealFlat(run, 1000);
    return `（气场上限 +2500，气场回复 ${run.aura - before}）`;
  }
  if (itemId === 'item_practice_gear') {
    const gained: string[] = [];
    for (const s of ['vo', 'da', 'vi'] as const) {
      if (run.stats[s] === 12) {
        const actual = addPerfStat(run, s, 1);
        if (actual > 0) gained.push(`${PERF_META[s].label} +${actual}`);
      }
    }
    return `（属性上限提升到 18${gained.length > 0 ? `；已满 12 点的属性：${gained.join('、')}` : ''}）`;
  }
  return '';
}

/** 获得一件演出道具：重复则转化为 25 星屑；新道具立即结算「获得时」效果 */
export function grantTourItem(run: TourRunState, itemId: string): { added: boolean; text: string } {
  const def = ITEM_MAP[itemId];
  if (!def) return { added: false, text: `未知演出道具（${itemId}）` };
  if (run.items.includes(itemId)) {
    gainStardust(run, 25);
    return { added: false, text: `演出道具重复（${def.name}），转化为 25 星屑` };
  }
  run.items.push(itemId);
  const suffix = applyItemAcquireEffect(run, itemId);
  return { added: true, text: `获得演出道具「${def.name}」${suffix}` };
}

function addDrink(run: TourRunState, drinkId: string): void {
  if (!DRINK_MAP[drinkId]) return;
  if (run.drinks.length < DRINK_SLOTS) {
    run.drinks.push(drinkId);
  } else {
    run.pendingDrink = drinkId;
  }
}

function applyShopDiscount(run: TourRunState, p: number): number {
  let out = p;
  if (run.plans.includes('plan_frugal')) out = Math.floor(out * 0.8);
  if (run.items.includes('item_membership')) out = Math.floor(out * 0.8);
  return out;
}

export function goodsPrice(run: TourRunState, base: number): number {
  const p = run.plans.includes('plan_strength') ? Math.ceil(base * 1.25) : base;
  return applyShopDiscount(run, p);
}

export function removeCardPrice(run: TourRunState): number {
  let p = 45 + 15 * run.removeCount;
  if (run.plans.includes('plan_strength')) p = Math.ceil(p * 1.25);
  if (run.plans.includes('plan_indie_label')) p = Math.floor(p / 2);
  return applyShopDiscount(run, p);
}

export function trainPrice(run: TourRunState): number {
  let p = 40;
  if (run.plans.includes('plan_strength')) p = Math.ceil(p * 1.25);
  if (run.plans.includes('plan_indie_label')) p = Math.floor(p / 2);
  return applyShopDiscount(run, p);
}

export function removeAccidentPrice(run: TourRunState): number {
  return goodsPrice(run, 20);
}

export function restHealPercent(run: TourRunState): number {
  let pct = 0.3;
  if (run.plans.includes('plan_traffic') || difficultyMods(run.difficulty).restCap20) pct = 0.2;
  if (run.plans.includes('plan_fast_start')) pct = Math.min(pct, 0.15);
  return pct;
}

export function restHealAmount(run: TourRunState): number {
  return Math.ceil(run.maxAura * restHealPercent(run));
}

export function rewardChoiceCount(run: TourRunState): number {
  return run.plans.includes('plan_steady') || difficultyMods(run.difficulty).twoChoiceReward ? 2 : 3;
}

// ───────────────────────── 创建单局 ─────────────────────────

function rollPlanChoices(run: TourRunState): string[] {
  const pool = run.unlocks.plans.filter((id) => {
    const def = PLANS.find((p) => p.id === id);
    return !!def && !run.pickedPlans.includes(id) && isAffinityEligible(run.heroId, def);
  });
  tourShuffle(run, pool);
  return pool.slice(0, 3);
}

export function createTourRun(
  heroId: string,
  difficulty: number,
  seed: number,
  archive: TourArchiveState = loadArchive(),
  now = Date.now(),
): TourRunState {
  const hero = HERO_MAP[heroId];
  if (!hero) throw new Error(`未知 Center：${heroId}`);
  const unlocks: ArchiveUnlocks = computeUnlocks(archive);
  const safeSeed = (seed >>> 0) || 1;
  const d = Math.max(0, Math.min(unlocks.maxDifficulty, Math.floor(difficulty)));
  const maps = [1, 2, 3].map((act) => generateActMap(act, safeSeed));
  const run: TourRunState = {
    seed: safeSeed,
    rngState: safeSeed,
    difficulty: d,
    heroId,
    act: 1,
    column: 0,
    maps,
    currentNodeId: null,
    phase: 'plan',
    aura: 8000,
    maxAura: 8000,
    stardust: 0,
    fans: 0,
    stats: { vo: 0, da: 0, vi: 0 },
    deck: [],
    items: [centerStarterItem(heroId)],
    drinks: [],
    plans: [],
    pickedPlans: [],
    planChoices: [],
    removeCount: 0,
    uidSeq: 1,
    seenEvents: [],
    nodeCtx: null,
    offer: null,
    eventCtx: null,
    shop: null,
    trainSource: null,
    chestResult: null,
    rehearseSP: false,
    pendingDrink: null,
    battle: null,
    result: null,
    startedAt: now,
    lastOutcome: null,
    runFlags: {},
    unlocks,
  };
  run.deck = starterDeckList(heroId).map((cardId) => ({ uid: newUid(run), cardId, upgraded: false }));
  applyItemAcquireEffect(run, run.items[0]);
  run.planChoices = rollPlanChoices(run);
  return run;
}

// ───────────────────────── 商店 / 节点 ─────────────────────────

function generateShop(run: TourRunState): TourShopState {
  const all = heroPoolCards(run).filter((c) => !c.key);
  const commonWeights = all.map((c) => ({
    cardId: c.id,
    weight: c.rarity === 'N' ? 6 : c.rarity === 'R' ? 4 : 0,
  }));
  const first = pickWeighted(run, commonWeights, 1);
  const second = pickWeighted(
    run,
    commonWeights.filter((p) => !first.includes(p.cardId)),
    1,
  );
  const chosen = [...first, ...second];
  const rareWeights = all
    .filter((c) => !chosen.includes(c.id))
    .map((c) => ({ cardId: c.id, weight: c.rarity === 'SR' ? 4 : c.rarity === 'R' ? 5 : 1 }));
  const third = pickWeighted(run, rareWeights, 1);
  const cardIds = [...chosen, ...third];
  const cards = cardIds.map((cardId) => {
    const def = CARD_MAP[cardId];
    const base = def?.rarity === 'SR' ? 80 : def?.rarity === 'R' ? 55 : 35;
    return { cardId, price: goodsPrice(run, base), sold: false };
  });
  const itemId = randomUnlockedItem(run);
  const item = itemId
    ? { itemId, price: goodsPrice(run, ITEM_MAP[itemId].price), sold: false }
    : null;
  const drinkPool = [...eligibleDrinks(run)];
  tourShuffle(run, drinkPool);
  const drinks = drinkPool
    .slice(0, 2)
    .map((dr) => ({ drinkId: dr.id, price: goodsPrice(run, dr.price), sold: false }));
  return { cards, item, drinks };
}

function pickEvent(run: TourRunState): string {
  const pool = run.unlocks.events.filter((id) => !!EVENT_MAP[id]);
  if (pool.length === 0) return EVENTS[0].id;
  const unseen = pool.filter((id) => !run.seenEvents.includes(id));
  const list = unseen.length > 0 ? unseen : pool;
  const id = tourPick(run, list) ?? pool[0];
  if (!run.seenEvents.includes(id)) run.seenEvents.push(id);
  return id;
}

function advanceAfterNode(run: TourRunState): void {
  const node = run.nodeCtx
    ? run.maps[run.act - 1].nodes.find((n) => n.id === run.nodeCtx?.nodeId)
    : undefined;
  run.phase = 'map';
  run.offer = null;
  run.shop = null;
  run.eventCtx = null;
  run.chestResult = null;
  run.trainSource = null;
  run.rehearseSP = false;
  run.nodeCtx = null;
  if (node) run.column = Math.min(6, node.col + 1);
}

function enterNextAct(run: TourRunState): void {
  run.act += 1;
  run.column = 0;
  run.currentNodeId = null;
  run.nodeCtx = null;
  const heal = 1000 + (run.items.includes('item_tour_bus') ? 1000 : 0);
  const before = run.aura;
  tourHealFlat(run, heal);
  run.lastOutcome = `进入第 ${run.act} 幕 · ${actMeta(run.act).venue}：气场回复 ${run.aura - before} 点`;
  run.planChoices = rollPlanChoices(run);
  run.phase = 'plan';
}

function finishRun(run: TourRunState, result: RunResultKind): void {
  run.result = evaluateRunResult(run, result);
  run.battle = null;
  run.offer = null;
  run.shop = null;
  run.eventCtx = null;
  run.chestResult = null;
  run.trainSource = null;
  run.nodeCtx = null;
  run.pendingDrink = null;
  run.phase = 'result';
}

function handleEnterNode(run: TourRunState, nodeId: string): string | null {
  if (run.phase !== 'map') return '当前不在日程表选择阶段';
  const map = run.maps[run.act - 1];
  if (!map) return '地图数据缺失';
  const nodes = availableNodes(map, run.column, run.currentNodeId);
  const node = nodes.find((n) => n.id === nodeId);
  if (!node) return '该节点当前不可达';
  run.currentNodeId = node.id;
  run.nodeCtx = { nodeId: node.id, type: node.type, col: node.col };
  run.lastOutcome = null;
  // 未知行程：进场时按独立种子随机揭晓（外景 / 物资 / 排练 / 突发演出）
  let effectiveType = node.type;
  if (node.type === 'mystery') {
    const outcomes: TourNodeType[] = ['event', 'chest', 'rehearsal', 'performance'];
    effectiveType = outcomes[tourInt(run, outcomes.length)];
    run.nodeCtx.type = effectiveType;
    run.lastOutcome = `未知行程揭晓：${NODE_META[effectiveType].label}`;
  }
  const pools = ENEMY_POOLS[run.act];
  switch (effectiveType) {
    case 'performance': {
      const enemyId = tourPick(run, pools.normal) ?? pools.normal[0];
      run.battle = createTourBattle(run, enemyId, 'performance');
      run.phase = 'battle';
      break;
    }
    case 'elite': {
      const enemyId = tourPick(run, pools.elite) ?? pools.elite[0];
      run.battle = createTourBattle(run, enemyId, 'elite');
      run.phase = 'battle';
      break;
    }
    case 'boss': {
      run.battle = createTourBattle(run, map.bossId, 'boss');
      run.phase = 'battle';
      break;
    }
    case 'rehearsal':
      run.phase = 'rehearsal';
      run.rehearseSP = !!node.sp;
      break;
    case 'rest':
      run.phase = 'rest';
      break;
    case 'shop': {
      run.shop = generateShop(run);
      run.phase = 'shop';
      if (run.items.includes('item_vending')) {
        const pool = eligibleDrinks(run);
        const pick = tourPick(run, [...pool]);
        if (pick) {
          if (run.drinks.length < DRINK_SLOTS) {
            run.drinks.push(pick.id);
            run.lastOutcome = `道具「自动贩卖机」：获得特调「${pick.name}」`;
          } else {
            const gained = gainStardust(run, 25);
            run.lastOutcome = `道具「自动贩卖机」：特调栏已满，「${pick.name}」转化为 ${gained} 星屑`;
          }
        }
      }
      break;
    }
    case 'event':
      run.eventCtx = { eventId: pickEvent(run) };
      run.phase = 'event';
      break;
    case 'chest': {
      const sd = 10 + tourInt(run, 11);
      const itemId = randomUnlockedItem(run);
      if (!itemId) {
        gainStardust(run, sd + 25);
        run.chestResult = { itemId: null, stardust: sd + 25, dupConverted: true };
      } else if (run.items.includes(itemId)) {
        gainStardust(run, sd + 25);
        run.chestResult = { itemId: null, stardust: sd + 25, dupConverted: true };
      } else {
        run.items.push(itemId);
        applyItemAcquireEffect(run, itemId);
        gainStardust(run, sd);
        run.chestResult = { itemId, stardust: sd, dupConverted: false };
      }
      run.phase = 'chest';
      break;
    }
    default:
      return '未知节点类型';
  }
  return null;
}

function handleChoosePlan(run: TourRunState, planId: string): string | null {
  if (run.phase !== 'plan') return '当前不在企划案选择阶段';
  if (!run.planChoices.includes(planId)) return '该企划案不在本次候选中';
  const plan = PLANS.find((p) => p.id === planId);
  run.plans.push(planId);
  run.pickedPlans.push(planId);
  if (planId === 'plan_steady') {
    run.maxAura += 1000;
    tourHealFlat(run, 1000);
  } else if (planId === 'plan_indie_label' || planId === 'plan_hotblood') {
    run.maxAura = Math.max(1000, run.maxAura - 1000);
    run.aura = Math.min(run.aura, run.maxAura);
  }
  run.lastOutcome = `企划案「${plan?.name ?? planId}」生效：${plan?.gain ?? ''}`;
  run.planChoices = [];
  run.phase = 'map';
  run.column = 0;
  run.currentNodeId = null;
  run.nodeCtx = null;
  return null;
}

// ───────────────────────── 战斗结束结算 ─────────────────────────

function resolveBattleEnd(run: TourRunState): void {
  const b = run.battle;
  if (!b) return;
  if (b.winner === 'player') {
    const mods = difficultyMods(run.difficulty);
    let baseStardust: number;
    let fansGain: number;
    if (b.nodeKind === 'performance') {
      baseStardust = 12 + tourInt(run, 7);
      fansGain = 10;
    } else if (b.nodeKind === 'elite') {
      baseStardust = 25 + tourInt(run, 6);
      fansGain = 25;
    } else {
      baseStardust = 40 + tourInt(run, 11);
      fansGain = 50;
    }
    let mult = 1;
    if (mods.stardustMult < 1) mult *= mods.stardustMult;
    if (run.plans.includes('plan_word_of_mouth')) mult *= 0.75;
    if (run.plans.includes('plan_hype')) mult *= 1.4;
    if (run.plans.includes('plan_frugal')) mult *= 0.8;
    let stardustGain = Math.floor(baseStardust * mult);
    if (run.items.includes('item_route_pass')) stardustGain += 5;
    let fansTotal = fansGain;
    if (run.items.includes('item_fan_letter')) fansTotal += 10;
    gainStardust(run, stardustGain);
    run.fans += fansTotal;

    // 战后回复：能量棒（气场不高于 50% 时）→ 保温杯
    let healText = '';
    if (run.items.includes('item_energy_bar') && run.aura * 2 <= run.maxAura) {
      const beforeHeal = run.aura;
      tourHealFlat(run, 900);
      if (run.aura > beforeHeal) healText += ` · 能量棒回复 ${run.aura - beforeHeal} 点气场`;
    }
    if (run.items.includes('item_thermos')) {
      const beforeHeal = run.aura;
      tourHealFlat(run, 500);
      if (run.aura > beforeHeal) healText += ` · 保温杯回复 ${run.aura - beforeHeal} 点气场`;
    }

    let itemText = '';
    if (b.nodeKind === 'elite') {
      const itemId = randomUnlockedItem(run);
      if (itemId && !run.items.includes(itemId)) {
        run.items.push(itemId);
        itemText = ` · 获得演出道具「${ITEM_MAP[itemId]?.name ?? itemId}」${applyItemAcquireEffect(run, itemId)}`;
      } else {
        gainStardust(run, 25);
        itemText = ' · 演出道具重复转化为 25 星屑';
      }
    }

    const count = rewardChoiceCount(run);
    const kind = b.nodeKind === 'boss' ? 'boss' : b.nodeKind === 'elite' ? 'elite' : 'normal';
    const choices = generateCardChoices(run, kind, count);
    const label = b.nodeKind === 'boss' ? 'Boss 奖励 · 稀有牌' : b.nodeKind === 'elite' ? '加演奖励' : '演出奖励';
    run.offer = {
      kind: b.nodeKind === 'performance' ? 'battle' : b.nodeKind,
      title: `${label}（${count} 选 1，可跳过）`,
      choices,
      allowSkip: true,
      rewardsText: `星屑 +${stardustGain} · 粉丝 +${fansTotal}${itemText}${healText}`,
    };
    run.battle = null;
    run.phase = 'offer';
    run.lastOutcome = `演出胜利：星屑 +${stardustGain}，粉丝 +${fansTotal}${itemText}${healText}`;
    return;
  }
  run.battle = null;
  run.lastOutcome = '演出失败：气场归零，巡演中止';
  finishRun(run, 'defeat');
}

function finishOffer(run: TourRunState, offer: TourOffer, cardId: string | null): void {
  run.offer = null;
  if (cardId) run.lastOutcome = `获得卡牌「${tourCardInfo(cardId)?.name ?? cardId}」`;
  if (offer.kind === 'boss') {
    if (run.act < 3) enterNextAct(run);
    else finishRun(run, 'clear');
    return;
  }
  advanceAfterNode(run);
}

function handlePickOffer(run: TourRunState, cardId: string | null): string | null {
  if (run.phase !== 'offer' || !run.offer) return '当前没有可选择的奖励';
  const offer = run.offer;
  if (cardId === null) {
    if (!offer.allowSkip) return '本次奖励不能跳过';
    finishOffer(run, offer, null);
    return null;
  }
  if (!offer.choices.includes(cardId)) return '该卡牌不在本次候选中';
  const def = CARD_MAP[cardId];
  if (def?.key && runHasKey(run)) return '每局 KEY 最多持有 1 张';
  run.deck.push({ uid: newUid(run), cardId, upgraded: false });
  finishOffer(run, offer, cardId);
  return null;
}

function handleRehearsalChoice(run: TourRunState, stat: TourPerfType): string | null {
  if (run.phase !== 'rehearsal') return '当前不在排练阶段';
  if (stat !== 'vo' && stat !== 'da' && stat !== 'vi') return '无效的属性';
  const before = run.stats[stat];
  const highest = Math.max(run.stats.vo, run.stats.da, run.stats.vi);
  const wasHighest = before >= highest;
  const gain = (run.rehearseSP ? 3 : 2) + (run.plans.includes('plan_strength') ? 1 : 0);
  const actual = addPerfStat(run, stat, gain);
  const lines = [`${PERF_META[stat].label} +${actual}（当前 ${run.stats[stat]}）`];
  if (wasHighest) {
    const auraBefore = run.aura;
    tourHealFlat(run, 200);
    lines.push(`所选属性为当前最高项：气场回复 ${run.aura - auraBefore} 点`);
  }
  run.lastOutcome = lines.join(' · ');
  if (run.rehearseSP) {
    const choices = generateCardChoices(run, 'sp', 2, stat);
    if (choices.length > 0) {
      run.battle = null;
      run.phase = 'offer';
      run.offer = {
        kind: 'sp',
        title: `SP 排练 · ${PERF_META[stat].label}奖励（二选一，可跳过）`,
        choices,
        allowSkip: true,
        rewardsText: lines.join(' · '),
      };
      return null;
    }
  }
  advanceAfterNode(run);
  return null;
}

function handleRestChoice(run: TourRunState, choice: 'rest' | 'train' | 'leave'): string | null {
  if (run.phase !== 'rest') return '当前不在休整阶段';
  if (choice === 'rest') {
    const before = run.aura;
    tourHealFlat(run, restHealAmount(run));
    run.lastOutcome = `休息：气场回复 ${run.aura - before} 点（${Math.round(restHealPercent(run) * 100)}% 最大气场）`;
    if (run.items.includes('item_snow_music_box')) {
      const order: TourPerfType[] = ['vo', 'da', 'vi'];
      tourShuffle(run, order);
      const parts: string[] = [];
      for (const s of order.slice(0, 2)) {
        const actual = addPerfStat(run, s, 1);
        parts.push(`${PERF_META[s].label} +${actual}`);
      }
      run.lastOutcome += ` · 道具「双雪八音盒」：${parts.join('、')}`;
    }
    advanceAfterNode(run);
    return null;
  }
  if (choice === 'train') {
    if (!run.deck.some((c) => !c.upgraded)) return '没有可精进的卡牌';
    run.trainSource = 'rest';
    run.phase = 'train';
    return null;
  }
  if (choice === 'leave') {
    run.lastOutcome = '离开休整点，继续巡演';
    advanceAfterNode(run);
    return null;
  }
  return '无效的休整选项';
}

function handleTrainPick(run: TourRunState, uid: string | null): string | null {
  if (run.phase !== 'train') return '当前不在精进选牌阶段';
  if (uid === null) {
    if (run.trainSource === 'shop') {
      run.trainSource = null;
      run.phase = 'shop';
    } else {
      run.trainSource = null;
      advanceAfterNode(run);
    }
    return null;
  }
  const card = run.deck.find((c) => c.uid === uid);
  if (!card) return '找不到该卡牌';
  if (card.upgraded) return '这张卡已经精进过了';
  if (run.trainSource === 'shop') {
    const price = trainPrice(run);
    if (run.stardust < price) return `星屑不足（需要 ${price} 星屑）`;
    run.stardust -= price;
    card.upgraded = true;
    run.lastOutcome = `精进：「${tourCardInfo(card.cardId)?.name}」升级（花费 ${price} 星屑）`;
    run.trainSource = null;
    run.phase = 'shop';
    return null;
  }
  card.upgraded = true;
  run.lastOutcome = `精进：「${tourCardInfo(card.cardId)?.name}」升级`;
  run.trainSource = null;
  advanceAfterNode(run);
  return null;
}

function applyEventOutcome(
  run: TourRunState,
  outcome: TourEventOutcome,
  stat: PerfType | undefined,
): { lines: string[]; defeated: boolean } {
  const lines: string[] = [];
  if (outcome.stats) {
    for (const key of ['vo', 'da', 'vi'] as const) {
      const delta = outcome.stats[key];
      if (!delta) continue;
      const actual = addPerfStat(run, key, delta);
      lines.push(`${PERF_META[key].label} +${actual}`);
    }
  }
  if (outcome.chooseStat && stat) {
    const actual = addPerfStat(run, stat, outcome.chooseStat);
    lines.push(`${PERF_META[stat].label} +${actual}`);
  }
  if (outcome.stardust) {
    const gained = gainStardust(run, outcome.stardust);
    lines.push(`星屑 ${gained > 0 ? '+' : ''}${gained}（当前 ${run.stardust}）`);
  }
  if (outcome.fans) {
    let add = outcome.fans;
    let note = '';
    if (add > 0 && run.plans.includes('plan_word_of_mouth')) {
      add = Math.ceil(add * 1.5);
      note = '（口碑路线 +50%）';
    }
    if (add > 0 && run.plans.includes('plan_hype')) {
      add = Math.floor(add * 0.5);
      note = '（饥饿营销 -50%）';
    }
    run.fans += add;
    lines.push(`粉丝 +${add}${add !== outcome.fans ? note : ''}`);
  }
  if (outcome.aura) {
    if (outcome.aura > 0) {
      const before = run.aura;
      tourHealFlat(run, outcome.aura);
      lines.push(`气场回复 ${run.aura - before} 点`);
    } else {
      const dmg = -outcome.aura;
      run.aura = Math.max(0, run.aura - dmg);
      lines.push(`气场 -${dmg}（当前 ${run.aura}）`);
      if (run.aura <= 0) {
        lines.push('气场归零，巡演中止');
        return { lines, defeated: true };
      }
    }
  }
  if (outcome.randomItem) {
    const itemId = randomUnlockedItem(run);
    if (!itemId) {
      gainStardust(run, 25);
      lines.push('获得 25 星屑');
    } else if (run.items.includes(itemId)) {
      gainStardust(run, 25);
      lines.push(`演出道具重复（${ITEM_MAP[itemId]?.name}），转化为 25 星屑`);
    } else {
      run.items.push(itemId);
      lines.push(`获得演出道具「${ITEM_MAP[itemId]?.name ?? itemId}」${applyItemAcquireEffect(run, itemId)}`);
    }
  }
  if (outcome.randomCard) {
    const cardId = generateCardChoices(run, 'normal', 1)[0];
    if (cardId) {
      run.deck.push({ uid: newUid(run), cardId, upgraded: false });
      lines.push(`牌组加入卡牌「${tourCardInfo(cardId)?.name ?? cardId}」`);
    }
  }
  if (outcome.randomDrink) {
    const drink = tourPick(run, [...eligibleDrinks(run)]);
    if (drink) {
      addDrink(run, drink.id);
      lines.push(`获得特调「${drink.name}」${run.pendingDrink ? '（特调栏已满，请选择替换或丢弃）' : ''}`);
    }
  }
  if (outcome.permanentAccident) {
    for (let i = 0; i < outcome.permanentAccident; i += 1) {
      run.deck.push({ uid: newUid(run), cardId: 'accident_stagefright', upgraded: false });
    }
    lines.push(`牌组永久加入 ${outcome.permanentAccident} 张「怯场」`);
  }
  return { lines, defeated: run.aura <= 0 };
}

function handleEventChoice(run: TourRunState, optionIndex: number, stat?: PerfType): string | null {
  if (run.phase !== 'event' || !run.eventCtx) return '当前不在事件阶段';
  const ev = EVENT_MAP[run.eventCtx.eventId];
  if (!ev) return '未知事件';
  const opt = ev.options[optionIndex];
  if (!opt) return '无效的选项';
  const outcome = opt.outcome;
  if (outcome.chooseStat && !stat) return '请选择要提升的属性';
  if (outcome.stardust && outcome.stardust < 0 && run.stardust + outcome.stardust < 0) {
    return `星屑不足（需要 ${-outcome.stardust} 星屑）`;
  }
  const { lines, defeated } = applyEventOutcome(run, outcome, stat);
  run.eventCtx.resolved = { optionIndex, lines: [outcome.text, ...lines] };
  if (defeated) {
    finishRun(run, 'defeat');
    return null;
  }
  run.phase = 'event_result';
  return null;
}

// ───────────────────────── 商店行动 ─────────────────────────

function handleShopBuy(run: TourRunState, kind: 'card' | 'item' | 'drink', index: number): string | null {
  if (run.phase !== 'shop' || !run.shop) return '当前不在事务所';
  const shop = run.shop;
  if (kind === 'card') {
    const entry = shop.cards[index];
    if (!entry || entry.sold) return '该商品已售出或不存在';
    if (run.stardust < entry.price) return `星屑不足（需要 ${entry.price} 星屑）`;
    run.stardust -= entry.price;
    entry.sold = true;
    run.deck.push({ uid: newUid(run), cardId: entry.cardId, upgraded: false });
    run.lastOutcome = `购入卡牌「${tourCardInfo(entry.cardId)?.name ?? entry.cardId}」（-${entry.price} 星屑）`;
    return null;
  }
  if (kind === 'item') {
    const entry = shop.item;
    if (!entry || entry.sold) return '该商品已售出或不存在';
    if (run.stardust < entry.price) return `星屑不足（需要 ${entry.price} 星屑）`;
    run.stardust -= entry.price;
    entry.sold = true;
    const id = entry.itemId;
    if (run.items.includes(id)) {
      gainStardust(run, 25);
      run.lastOutcome = `购入演出道具「${ITEM_MAP[id]?.name ?? id}」（重复，转化为 25 星屑）`;
    } else {
      run.items.push(id);
      run.lastOutcome = `购入演出道具「${ITEM_MAP[id]?.name ?? id}」（-${entry.price} 星屑）${applyItemAcquireEffect(run, id)}`;
    }
    return null;
  }
  if (kind === 'drink') {
    const entry = shop.drinks[index];
    if (!entry || entry.sold) return '该商品已售出或不存在';
    if (run.stardust < entry.price) return `星屑不足（需要 ${entry.price} 星屑）`;
    run.stardust -= entry.price;
    entry.sold = true;
    addDrink(run, entry.drinkId);
    run.lastOutcome = `购入特调「${DRINK_MAP[entry.drinkId]?.name ?? entry.drinkId}」（-${entry.price} 星屑）${
      run.pendingDrink ? '：特调栏已满，请选择替换或丢弃' : ''
    }`;
    return null;
  }
  return '未知商品类型';
}

function handleShopService(run: TourRunState, service: 'remove' | 'train' | 'remove_accident'): string | null {
  if (run.phase !== 'shop' || !run.shop) return '当前不在事务所';
  if (service === 'remove') {
    const price = removeCardPrice(run);
    if (run.deck.length <= 1) return '牌组至少保留 1 张卡牌';
    if (run.stardust < price) return `星屑不足（需要 ${price} 星屑）`;
    run.phase = 'remove';
    return null;
  }
  if (service === 'train') {
    if (!run.deck.some((c) => !c.upgraded)) return '没有可精进的卡牌';
    const price = trainPrice(run);
    if (run.stardust < price) return `星屑不足（需要 ${price} 星屑）`;
    run.trainSource = 'shop';
    run.phase = 'train';
    return null;
  }
  if (service === 'remove_accident') {
    const idx = run.deck.findIndex((c) => isAccidentCard(c.cardId));
    if (idx < 0) return '牌组中没有事故牌';
    const price = removeAccidentPrice(run);
    if (run.stardust < price) return `星屑不足（需要 ${price} 星屑）`;
    run.stardust -= price;
    const [removed] = run.deck.splice(idx, 1);
    run.lastOutcome = `整理台本：移除「${tourCardInfo(removed.cardId)?.name ?? '事故牌'}」（-${price} 星屑）`;
    return null;
  }
  return '未知的服务';
}

function handleShopRemovePick(run: TourRunState, uid: string | null): string | null {
  if (run.phase !== 'remove') return '当前不在删牌选择阶段';
  if (uid === null) {
    run.phase = 'shop';
    return null;
  }
  const price = removeCardPrice(run);
  if (run.stardust < price) return `星屑不足（需要 ${price} 星屑）`;
  if (run.deck.length <= 1) return '牌组至少保留 1 张卡牌';
  const idx = run.deck.findIndex((c) => c.uid === uid);
  if (idx < 0) return '找不到该卡牌';
  run.stardust -= price;
  const [removed] = run.deck.splice(idx, 1);
  run.removeCount += 1;
  run.lastOutcome = `删牌：移除「${tourCardInfo(removed.cardId)?.name ?? '卡牌'}」（-${price} 星屑）`;
  run.phase = 'shop';
  return null;
}

function handleShopLeave(run: TourRunState): string | null {
  if (run.phase !== 'shop') return '当前不在事务所';
  run.shop = null;
  advanceAfterNode(run);
  return null;
}

// ───────────────────────── 特调 ─────────────────────────

function handleDrinkChoice(run: TourRunState, choice: number | 'discard'): string | null {
  if (!run.pendingDrink) return '当前没有待替换的特调';
  const id = run.pendingDrink;
  const name = DRINK_MAP[id]?.name ?? id;
  if (choice === 'discard') {
    run.pendingDrink = null;
    run.lastOutcome = `丢弃了新获得的特调「${name}」`;
    return null;
  }
  if (!Number.isInteger(choice) || choice < 0 || choice >= run.drinks.length) return '无效的替换位置';
  const oldName = DRINK_MAP[run.drinks[choice]]?.name ?? '特调';
  run.drinks[choice] = id;
  run.pendingDrink = null;
  run.lastOutcome = `用「${name}」替换了「${oldName}」`;
  return null;
}

/** 道具「急救箱」：每饮用 1 杯特调回复 400 点气场 */
function applyFirstAidHeal(run: TourRunState, b: TourBattleState | null, drinkName: string): void {
  if (!run.items.includes('item_first_aid')) return;
  const before = run.aura;
  tourHealFlat(run, 400);
  if (b && b.stage !== 'ended' && run.aura > before) {
    battleLog(b, `道具「急救箱」：饮用「${drinkName}」后气场回复 ${run.aura - before} 点`, 'effect');
  }
}

function handleUseDrink(run: TourRunState, index: number): string | null {
  if (run.phase === 'result') return '巡演已经结束';
  const id = run.drinks[index];
  if (!id) return '没有这杯特调';
  const def = DRINK_MAP[id];
  if (!def) return '未知特调';
  const b = run.battle;

  if (run.phase === 'battle' && b) {
    const playerReady = b.stage === 'player' && !b.pending && !b.resume;
    if (!playerReady) return '只能在你的回合（且没有待处理效果时）饮用特调';
    run.drinks.splice(index, 1);
    if (def.effect === 'heal1000' || def.effect === 'heal1500') {
      const amt = def.effect === 'heal1500' ? 1500 : 1000;
      const before = run.aura;
      tourHealFlat(run, amt);
      battleLog(b, `饮用特调「${def.name}」：气场回复 ${run.aura - before} 点（${before} → ${run.aura}）`, 'effect');
    } else if (def.effect === 'extraSummon') {
      b.summonsLeft += 1;
      battleLog(b, `饮用特调「${def.name}」：本回合可额外进行 1 次常规登场`, 'effect');
    } else if (def.effect === 'draw2' || def.effect === 'draw3') {
      const n = def.effect === 'draw3' ? 3 : 2;
      battleLog(b, `饮用特调「${def.name}」：抽 ${n} 张牌`, 'effect');
      tourDrawCards(run, b, n);
    } else if (def.effect === 'mood1') {
      gainMood(run, b, 1, `特调「${def.name}」`);
    } else if (def.effect === 'allMarks1') {
      const units = friendlyUnits(b);
      battleLog(
        b,
        units.length > 0
          ? `饮用特调「${def.name}」：为己方场上所有角色各放置 1 枚喝彩标记`
          : `饮用特调「${def.name}」：场上没有角色，没有可放置的喝彩标记`,
        'effect',
      );
      for (const u of units) addMark(run, b, u, 1);
    } else if (def.effect === 'discoverInstant2') {
      const ids = cardsForHero(run.heroId)
        .filter((c) => tourCardInfo(c.id)?.type === 'instant')
        .map((c) => c.id);
      tourShuffle(run, ids);
      const candidates = ids.slice(0, 3);
      if (candidates.length === 0) {
        battleLog(b, `饮用特调「${def.name}」：自身可构筑范围内没有即兴法术`, 'system');
      } else {
        b.pending = {
          kind: 'discover',
          prompt: `特调「${def.name}」：从自身可构筑范围发现 1 张即兴法术（三选一，将它的 2 张复制加入手牌）`,
          candidates,
          sourceName: `特调「${def.name}」`,
          pool: 'heroInstant',
          copies: 2,
        };
      }
    } else if (def.effect === 'relayCharSticks2') {
      const pool = cardsForHero(run.heroId).filter((c) => {
        const info = tourCardInfo(c.id);
        return !!info && info.type === 'character' && (info.relay ?? 0) > 0;
      });
      const pick = tourPick(run, pool);
      if (!pick) {
        battleLog(b, `饮用特调「${def.name}」：自身可构筑范围内没有需要交接的角色`, 'system');
      } else {
        addCardToHand(b, { uid: `x${run.uidSeq++}`, cardId: pick.id, upgraded: false });
        battleLog(
          b,
          `饮用特调「${def.name}」：随机将需要交接的角色「${tourCardInfo(pick.id)?.name ?? pick.id}」置入手牌`,
          'effect',
        );
      }
      let summoned = 0;
      for (let i = 0; i < 2; i += 1) {
        const token = summonToken(run, b, 'stick');
        if (token) summoned += 1;
      }
      battleLog(
        b,
        `饮用特调「${def.name}」：召唤 ${summoned} 个「荧光棒」${summoned < 2 ? '（角色位不足）' : ''}`,
        summoned > 0 ? 'effect' : 'system',
      );
    } else if (def.effect === 'maxAura1100') {
      const before = run.maxAura;
      run.maxAura += 1100;
      battleLog(b, `饮用特调「${def.name}」：气场上限 +1100（${before} → ${run.maxAura}）`, 'effect');
    } else if (def.effect === 'tempAtk800' || def.effect === 'tempDef800') {
      const units = friendlyUnits(b);
      const label = def.effect === 'tempAtk800' ? '舞台能力' : '舞台经验';
      if (units.length === 0) {
        battleLog(b, `饮用特调「${def.name}」：场上没有角色，没有可强化的目标`, 'system');
      } else {
        for (const u of units) {
          if (def.effect === 'tempAtk800') u.tempAtk += 800;
          else u.tempDef += 800;
        }
        battleLog(b, `饮用特调「${def.name}」：本回合己方全体角色${label} +800`, 'effect');
      }
    } else if (def.effect === 'break2') {
      b.enemy.breakLayers += 2;
      battleLog(b, `饮用特调「${def.name}」：敌方获得 2 层破防（当前 ${b.enemy.breakLayers} 层）`, 'effect');
    } else if (def.effect === 'weak2') {
      b.enemy.weakLayers += 2;
      battleLog(b, `饮用特调「${def.name}」：敌方获得 2 层虚弱（当前 ${b.enemy.weakLayers} 层）`, 'effect');
    } else if (def.effect === 'damage800') {
      damageEnemyByEffect(run, b, 800, `饮用特调「${def.name}」`);
    } else if (def.effect === 'banishAccidents') {
      const accidents = b.hand.filter((c) => tourCardInfo(c.cardId)?.accident);
      if (accidents.length === 0) {
        battleLog(b, `饮用特调「${def.name}」：手牌中没有事故牌`, 'system');
      } else {
        const ids = new Set(accidents.map((c) => c.uid));
        b.hand = b.hand.filter((c) => !ids.has(c.uid));
        b.banished.push(...accidents);
        battleLog(b, `饮用特调「${def.name}」：将手牌中 ${accidents.length} 张事故牌除外（不触发回合结束效果）`, 'effect');
      }
    }
    applyFirstAidHeal(run, b, def.name);
    return null;
  }

  if (def.effect === 'heal1000' || def.effect === 'heal1500') {
    run.drinks.splice(index, 1);
    const amt = def.effect === 'heal1500' ? 1500 : 1000;
    const before = run.aura;
    tourHealFlat(run, amt);
    let msg = `饮用特调「${def.name}」：气场回复 ${run.aura - before} 点`;
    if (run.items.includes('item_first_aid')) {
      const before2 = run.aura;
      tourHealFlat(run, 400);
      if (run.aura > before2) msg += ` · 道具「急救箱」回复 ${run.aura - before2} 点`;
    }
    run.lastOutcome = msg;
    return null;
  }
  if (def.effect === 'maxAura1100') {
    run.drinks.splice(index, 1);
    const before = run.maxAura;
    run.maxAura += 1100;
    let msg = `饮用特调「${def.name}」：气场上限 +1100（${before} → ${run.maxAura}）`;
    if (run.items.includes('item_first_aid')) {
      const before2 = run.aura;
      tourHealFlat(run, 400);
      if (run.aura > before2) msg += ` · 道具「急救箱」回复 ${run.aura - before2} 点`;
    }
    run.lastOutcome = msg;
    return null;
  }
  return '只能在战斗中的自己回合饮用';
}

// ───────────────────────── 统一入口 ─────────────────────────

function dispatch(run: TourRunState, action: TourAction): string | null {
  if (run.phase === 'result') return '巡演已经结束';
  if (run.pendingDrink && action.type !== 'DRINK_CHOICE') return '请先处理新获得特调的替换 / 丢弃';

  if (isBattleAction(action)) {
    if (run.phase !== 'battle' || !run.battle) return '当前不在演出中';
    return applyBattleAction(run, action);
  }

  switch (action.type) {
    case 'CHOOSE_PLAN':
      return handleChoosePlan(run, action.planId);
    case 'ENTER_NODE':
      return handleEnterNode(run, action.nodeId);
    case 'PICK_OFFER':
      return handlePickOffer(run, action.cardId);
    case 'REHEARSAL_CHOICE':
      return handleRehearsalChoice(run, action.stat);
    case 'REST_CHOICE':
      return handleRestChoice(run, action.choice);
    case 'TRAIN_PICK':
      return handleTrainPick(run, action.uid);
    case 'EVENT_CHOICE':
      return handleEventChoice(run, action.optionIndex, action.stat);
    case 'EVENT_CONTINUE':
      if (run.phase !== 'event_result') return '当前不在事件结果阶段';
      run.eventCtx = null;
      advanceAfterNode(run);
      return null;
    case 'CHEST_CONTINUE':
      if (run.phase !== 'chest') return '当前不在物资结算阶段';
      run.chestResult = null;
      advanceAfterNode(run);
      return null;
    case 'SHOP_BUY':
      return handleShopBuy(run, action.kind, action.index);
    case 'SHOP_SERVICE':
      return handleShopService(run, action.service);
    case 'SHOP_REMOVE_PICK':
      return handleShopRemovePick(run, action.uid);
    case 'SHOP_LEAVE':
      return handleShopLeave(run);
    case 'USE_DRINK':
      return handleUseDrink(run, action.index);
    case 'DRINK_CHOICE':
      return handleDrinkChoice(run, action.choice);
    case 'ABANDON':
      run.lastOutcome = '放弃巡演：本局中止';
      finishRun(run, 'aborted');
      return null;
    default:
      return '未知行动';
  }
}

/** 唯一入口：克隆状态后校验并执行；非法行动不改变任何状态。 */
export function applyTourAction(run: TourRunState, action: TourAction): TourActionResult {
  const next = structuredClone(run);
  try {
    const err = dispatch(next, action);
    if (err) return { ok: false, error: err };
    if (next.battle && next.battle.stage === 'ended' && next.battle.winner) {
      resolveBattleEnd(next);
    }
    return { ok: true, state: next };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : '发生未知错误' };
  }
}

export type { TourDeckCard, TourCardInstance };
