/**
 * 巡演演出战斗引擎：玩家侧完整共演战场（4 角色位 / 4 节目位 / 1 场地格 / 后台格 / 攻守表示 / 休止 / 聚光 /
 * 交接 / 谢幕 / 喝彩标记 / 英雄技能 / 弃牌堆 / 后台 / 哑火）+ 敌方声势与可见意图 + 迎击判定 +
 * 三属性 + 高扬 / 破防 / 虚弱。
 * 所有函数都挂在 run（TourRunState）上操作：run.battle 为战斗状态，run.aura / maxAura / stats 为跨战斗资源。
 * 克隆 / 校验 / 分发由 run.ts 的 applyTourAction 统一负责。
 */
import {
  CARD_MAP,
  FATIGUE_STEP,
  FIELD_UNIT_SLOTS,
  FOG_WIN_THRESHOLD,
  HAND_LIMIT,
  HERO_MAP,
  MARK_ATK_BONUS,
  TOUR_PROGRAM_SLOTS,
  TOKENS,
  UNSETTLED_WEATHER_MEMBERS,
  cardsForHero,
  discoverBlueSpellPool,
  maxMarksOf,
} from '../data';
import { KEYWORD_TEXT, isCriticalAura } from '../keywords';
import type { Keyword, LogEntry, Position } from '../types';
import { ACCIDENT_IDS, tourCardInfo, tourVariant } from './cards';
import { ENEMIES, difficultyMods } from './data';
import { tourInt, tourShuffle } from './rng';
import type {
  AllyAction,
  TourAction,
  TourBattleState,
  TourCardInstance,
  TourCond,
  TourEffect,
  TourEnemyEffect,
  TourEnemyState,
  TourIntent,
  TourIntentKind,
  TourRunState,
  TourTrigger,
  TourUnit,
} from './types';

// ───────────────────────── 基础工具 ─────────────────────────

export function battleLog(b: TourBattleState, text: string, tone: LogEntry['tone'] = 'system'): void {
  b.log.push({ id: b.nextLogId++, turn: b.turn, text, tone });
  if (b.log.length > 180) b.log.splice(0, b.log.length - 180);
}

export function isOver(b: TourBattleState): boolean {
  return b.stage === 'ended';
}

export function friendlyUnits(b: TourBattleState): TourUnit[] {
  return b.units.filter((u): u is TourUnit => u !== null);
}

export function findUnit(b: TourBattleState, uid: string): { unit: TourUnit; slot: number } | null {
  for (let s = 0; s < b.units.length; s += 1) {
    const u = b.units[s];
    if (u && u.uid === uid) return { unit: u, slot: s };
  }
  return null;
}

export function cardName(cardId: string): string {
  return tourCardInfo(cardId)?.name ?? '卡牌';
}

function positionLabel(p: Position): string {
  return p === 'attack' ? '攻击表示' : '守备表示';
}

export function moodMult(b: TourBattleState): number {
  return 1 + 0.5 * b.goodMood;
}

/** 高扬缩放：牌面写明的舞台能力 / 舞台经验增减、气场回复、伤害 */
export function buffValue(b: TourBattleState, n: number): number {
  return Math.round(n * moodMult(b));
}

/** 攻击 / 效果伤害：先高扬，再破防（+50%） */
export function damageAmount(b: TourBattleState, base: number): number {
  let amount = Math.round(base * moodMult(b));
  if (b.enemy.breakLayers > 0) amount = Math.round(amount * 1.5);
  return amount;
}

/** 手牌中「错拍」等光环型事故牌造成的全体舞台能力 / 舞台经验削减 */
export function handAccidentPenalty(b: TourBattleState): number {
  return b.hand.reduce((sum, c) => sum + (tourCardInfo(c.cardId)?.accidentRule?.handAtkAura ?? 0), 0);
}

/** 三属性效果：声乐每点 +100（作用于所有打出角色）；事故牌与敌方效果造成的全体削减 */
function perfBonusOf(run: TourRunState): number {
  return run.stats.vo * 100;
}

function perfPenaltyOf(b: TourBattleState): number {
  return (b.allyAtkPenalty ?? 0) + handAccidentPenalty(b);
}

/** 通用道具 / 企划案：对全体角色舞台能力的常驻加成（第 1 回合类 + 逆境类） */
function globalAtkBonus(run: TourRunState, b: TourBattleState): number {
  let v = 0;
  if (b.turn === 1) {
    if (run.items.includes('item_whistle')) v += 500;
    if (run.plans.includes('plan_home_field')) v += 300;
  }
  if (run.aura * 2 <= run.maxAura) {
    if (run.items.includes('item_low_sigil')) v += 600;
    if (run.plans.includes('plan_hotblood')) v += 500;
  }
  return v;
}

/** 通用道具 / 企划案：对全体角色舞台经验的常驻加成（第 1 回合类） */
function globalDefBonus(run: TourRunState, b: TourBattleState): number {
  return b.turn === 1 && run.plans.includes('plan_home_field') ? 300 : 0;
}

export function atkOf(run: TourRunState, b: TourBattleState, unit: TourUnit): number {
  const cheer = unit.cheerAtkBuff ?? 0;
  const bonus = perfBonusOf(run) - perfPenaltyOf(b) + globalAtkBonus(run, b);
  if (unit.cardId === 'kihou_person_in_rain') {
    return Math.max(0, (b.fogPlayer + b.fogEnemy) * (unit.upgraded ? 400 : 300) + cheer + bonus);
  }
  let v = unit.baseAtk + unit.atkMod + unit.tempAtk + unit.marks * MARK_ATK_BONUS + cheer + bonus;
  return Math.max(0, v);
}

export function defOf(run: TourRunState, b: TourBattleState, unit: TourUnit): number {
  const cheer = unit.cheerDefBuff ?? 0;
  const bonus = perfBonusOf(run) - perfPenaltyOf(b) + globalDefBonus(run, b);
  if (unit.cardId === 'kihou_person_in_rain') {
    return Math.max(0, (b.fogPlayer + b.fogEnemy) * (unit.upgraded ? 400 : 300) + cheer + bonus);
  }
  let v = unit.baseDef + unit.defMod + unit.tempDef + cheer + bonus;
  if (run.items.includes('item_tuner') && b.turn === 1) v += 500;
  return Math.max(0, v);
}

/** 己方场上节目法术的喝彩指示物总数 */
export function cheerCountersOf(b: TourBattleState): number {
  return b.programs.reduce((sum, c) => sum + (c?.cheerCounters ?? 0), 0);
}

/** 己方可用喝彩素材总数：己方角色身上的喝彩标记 + 己方节目法术上的喝彩指示物 */
export function cheerTokensOf(b: TourBattleState): number {
  return friendlyUnits(b).reduce((sum, u) => sum + u.marks, 0) + cheerCountersOf(b);
}

/** 同步喝彩指示物的全局加成：每个指示物为己方场上所有角色 +100/+100；月下潭-和泉渚受到的增益翻倍 */
export function syncCheerBuffs(b: TourBattleState): void {
  const counters = cheerCountersOf(b);
  for (const unit of friendlyUnits(b)) {
    const mult = unit.cardId === 'nagisa_moonlit_pool' ? 2 : 1;
    unit.cheerAtkBuff = counters * 100 * mult;
    unit.cheerDefBuff = counters * 100 * mult;
  }
}

/** 消耗喝彩素材（优先消耗本次交接角色身上的标记，其次其他角色标记，再消耗节目法术上的喝彩指示物） */
function consumeCheerTokens(
  b: TourBattleState,
  count: number,
  preferRelayUids: string[] = [],
): { marks: number; counters: number } {
  let need = count;
  let marksUsed = 0;
  let countersUsed = 0;
  const order = [...friendlyUnits(b)].sort((a, c) => {
    const pa = preferRelayUids.includes(a.uid) ? 0 : 1;
    const pc = preferRelayUids.includes(c.uid) ? 0 : 1;
    if (pa !== pc) return pa - pc;
    return c.marks - a.marks;
  });
  for (const u of order) {
    while (need > 0 && u.marks > 0) {
      u.marks -= 1;
      need -= 1;
      marksUsed += 1;
    }
  }
  const progs = b.programs
    .filter((c): c is TourCardInstance => !!c && (c.cheerCounters ?? 0) > 0)
    .sort((a, c) => (c.cheerCounters ?? 0) - (a.cheerCounters ?? 0));
  for (const p of progs) {
    while (need > 0 && (p.cheerCounters ?? 0) > 0) {
      p.cheerCounters = (p.cheerCounters ?? 0) - 1;
      need -= 1;
      countersUsed += 1;
    }
  }
  return { marks: marksUsed, counters: countersUsed };
}

export function isResting(b: TourBattleState, unit: TourUnit): boolean {
  // 「归家-天隙凛音」：一直处于休止状态（不受回合经过 / 速演影响）
  if (unit.cardId === 'rinne_homecoming') return true;
  if (b.turn < unit.disabledUntilTurn) return true;
  if (unit.enteredTurn === b.turn && !unit.keywords.includes('haste')) return true;
  return false;
}

/** 己方场上处于休止状态的角色数量（巡演战场只有玩家侧角色） */
function restingCount(b: TourBattleState): number {
  return friendlyUnits(b).filter((u) => isResting(b, u)).length;
}

export function intentKindLabel(kind: TourIntentKind): string {
  switch (kind) {
    case 'pressure':
      return '压力';
    case 'interfere':
      return '干扰';
    case 'charge':
      return '蓄势';
    case 'special':
      return '特殊';
  }
}

// ───────────────────────── 气场 / 胜负 ─────────────────────────

function defeat(run: TourRunState, b: TourBattleState, reason: string): void {
  if (isOver(b)) return;
  run.aura = 0;
  b.stage = 'ended';
  b.winner = 'enemy';
  b.pending = null;
  b.resume = null;
  b.enemyAction = null;
  battleLog(b, `${reason}——气场归零，巡演中止`, 'system');
}

function loseAuraRaw(run: TourRunState, b: TourBattleState, amount: number, label: string): void {
  if (isOver(b) || amount <= 0) return;
  const before = run.aura;
  run.aura = Math.max(0, before - amount);
  battleLog(b, `${label}：气场 ${before} → ${run.aura}（-${before - run.aura}）`, 'battle');
  if (run.aura <= 0) {
    if (run.items.includes('item_encore_ticket') && !run.runFlags?.encoreUsed) {
      run.runFlags = { ...(run.runFlags ?? {}), encoreUsed: true };
      run.aura = Math.min(run.maxAura, 2000);
      battleLog(b, `道具「安可券」：气场归零——以 ${run.aura} 点气场继续本场演出（每局一次）`, 'effect');
      return;
    }
    defeat(run, b, '气场归零');
  }
}

function healAuraFlat(run: TourRunState, b: TourBattleState, amount: number, label: string): void {
  if (isOver(b) || amount <= 0) return;
  const before = run.aura;
  run.aura = Math.min(run.maxAura, before + amount);
  if (run.aura !== before) {
    battleLog(b, `${label}：气场回复 ${run.aura - before} 点（${before} → ${run.aura}）`, 'effect');
  }
}

/** 为敌方添加雾气指示物；达到 22 层时玩家直接获得本场战斗胜利 */
function addFogEnemyTour(run: TourRunState, b: TourBattleState, count: number, label: string): void {
  void run;
  if (isOver(b) || count <= 0) return;
  b.fogEnemy += count;
  battleLog(b, `${label}：为敌方添加 ${count} 层雾气指示物（当前 ${b.fogEnemy} 层）`, 'effect');
  if (b.fogEnemy >= FOG_WIN_THRESHOLD) {
    b.stage = 'ended';
    b.winner = 'player';
    b.pending = null;
    b.resume = null;
    b.enemyAction = null;
    battleLog(
      b,
      `敌方雾气指示物达到 ${b.fogEnemy} 层（≥ ${FOG_WIN_THRESHOLD}）——直接获得本场战斗胜利！`,
      'turn',
    );
  }
}

function healAuraUncappedTour(run: TourRunState, b: TourBattleState, amount: number, label: string): void {
  if (isOver(b) || amount <= 0) return;
  const before = run.aura;
  run.aura += amount;
  battleLog(b, `${label}：气场 +${amount}（${before} → ${run.aura}，可超过上限）`, 'effect');
}

function healByMood(run: TourRunState, b: TourBattleState, base: number, label: string): void {
  healAuraFlat(run, b, buffValue(b, base), label);
}

/** 供局外（如特调）调用的直接回复 */
export function tourHealFlat(run: TourRunState, amount: number): void {
  run.aura = Math.min(run.maxAura, run.aura + Math.max(0, amount));
}

export function gainMood(run: TourRunState, b: TourBattleState, n: number, label: string): void {
  if (isOver(b) || n <= 0) return;
  let total = n;
  if (run.items.includes('item_lucky_clip') && !b.flags.luckyClipUsed) {
    b.flags.luckyClipUsed = true;
    total += 1;
    battleLog(b, '道具「幸运发卡」：本场战斗首次获得高扬，额外 +1 层', 'effect');
  }
  const before = b.goodMood;
  b.goodMood = Math.min(3, before + total);
  if (b.goodMood > before) {
    battleLog(b, `${label}：获得 ${b.goodMood - before} 层高扬（${b.goodMood}/3，本回合有效）`, 'effect');
  } else {
    battleLog(b, `${label}：高扬已达上限（3 层）`, 'system');
  }
}

function damageEnemyFinal(run: TourRunState, b: TourBattleState, amount: number, label: string): void {
  if (isOver(b) || amount <= 0) return;
  const e = b.enemy;
  const before = e.momentum;
  e.momentum = Math.max(0, before - amount);
  battleLog(b, `${label}：敌方声势 ${before} → ${e.momentum}（-${before - e.momentum}）`, 'battle');
  if (e.momentum <= 0) {
    b.stage = 'ended';
    b.winner = 'player';
    b.pending = null;
    b.resume = null;
    b.enemyAction = null;
    battleLog(b, `敌方「${e.name}」声势归零——演出胜利！`, 'turn');
    return;
  }
  // Boss 安可阶段：声势首次 ≤ 50%
  const def = ENEMIES[e.id];
  if (e.kind === 'boss' && !e.encoreTriggered && e.momentum <= Math.floor(e.maxMomentum / 2)) {
    e.encoreTriggered = true;
    e.phase = 2;
    e.breakLayers = 0;
    e.weakLayers = 0;
    e.intentIndex = 0;
    battleLog(b, `【安可阶段】「${e.name}」清除破防 / 虚弱，并切换为安可意图循环！`, 'turn');
    if (def?.encoreOnEnter) applyEnemyEffects(run, b, def.encoreOnEnter);
  }
}

export function damageEnemyByEffect(run: TourRunState, b: TourBattleState, base: number, label: string): void {
  damageEnemyFinal(run, b, damageAmount(b, base), label);
}

// ───────────────────────── 抽牌 / 洗回 / 哑火 ─────────────────────────

export function addCardToHand(b: TourBattleState, card: TourCardInstance): void {
  if (b.hand.length >= HAND_LIMIT) {
    b.discard.push(card);
    battleLog(b, `手牌已满 ${HAND_LIMIT} 张：「${cardName(card.cardId)}」直接进入弃牌堆`, 'system');
  } else {
    b.hand.push(card);
  }
}

function drawOne(run: TourRunState, b: TourBattleState): TourCardInstance | null {
  if (isOver(b)) return null;
  if (b.deck.length === 0) {
    if (b.discard.length > 0) {
      b.deck = b.discard.splice(0, b.discard.length);
      tourShuffle(run, b.deck);
      battleLog(b, '牌库抽空：将弃牌堆洗回牌库', 'system');
    } else {
      b.fatigue += 1;
      const dmg = b.fatigue * FATIGUE_STEP;
      battleLog(b, `牌库与弃牌堆均为空：受到「哑火」${dmg} 点伤害`, 'effect');
      loseAuraRaw(run, b, dmg, '哑火');
      return null;
    }
  }
  if (isOver(b)) return null;
  const card = b.deck.shift()!;
  if (b.hand.length >= HAND_LIMIT) {
    b.discard.push(card);
    battleLog(b, `手牌已满 ${HAND_LIMIT} 张：抽到的「${cardName(card.cardId)}」直接进入弃牌堆`, 'system');
  } else {
    b.hand.push(card);
  }
  return card;
}

/** 「迅雷疾行-天隙凛音」：抽 1 张牌；若为角色卡，使其下次登场获得快闪 / 速演，已有对应关键词则每个改为气场 +200（可超过上限） */
function swiftThunderDrawTour(run: TourRunState, b: TourBattleState, sourceName: string): void {
  if (isOver(b)) return;
  const card = drawOne(run, b);
  if (!card || isOver(b)) return;
  const info = tourCardInfo(card.cardId);
  const variant = tourVariant(card.cardId, card.upgraded);
  if (!info || !variant || info.type !== 'character') return;
  const baseKeywords = variant.keywords ?? [];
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
  battleLog(b, `${sourceName}：抽到角色卡「${info.name}」${parts.length > 0 ? `，${parts.join('；')}` : ''}`, 'effect');
  if (auraGain > 0) healAuraUncappedTour(run, b, auraGain, sourceName);
}

export function tourDrawCards(run: TourRunState, b: TourBattleState, n: number): void {
  for (let i = 0; i < n; i += 1) {
    if (isOver(b)) return;
    drawOne(run, b);
  }
}

// ───────────────────────── 单位构建 / 召唤 / 破坏 ─────────────────────────

function makeUnitFromInstance(
  card: TourCardInstance,
  position: Position,
  enteredTurn: number,
): TourUnit | null {
  const info = tourCardInfo(card.cardId);
  const variant = tourVariant(card.cardId, card.upgraded);
  if (!info || !variant || info.type !== 'character') return null;
  return {
    uid: card.uid,
    cardId: card.cardId,
    name: info.name,
    color: info.color,
    isToken: false,
    perf: info.perf ?? null,
    baseAtk: (variant.atk ?? 0) + (card.bonusAtk ?? 0),
    baseDef: (variant.def ?? 0) + (card.bonusDef ?? 0),
    atkMod: 0,
    defMod: 0,
    tempAtk: 0,
    tempDef: 0,
    marks: 0,
    position,
    enteredTurn,
    fixedPosition: false,
    keywords: Array.from(new Set([...(variant.keywords ?? []), ...(card.grantKeywords ?? [])])),
    attacksUsed: 0,
    extraAttacks: 0,
    disabledUntilTurn: 0,
    positionChanged: false,
    text: variant.text,
    icon: info.icon,
    rarity: info.rarity,
    isKey: info.isKey,
    upgraded: card.upgraded,
  };
}

export interface TokenSummonOpts {
  atk?: number;
  def?: number;
  name?: string;
  text?: string;
  keywords?: Keyword[];
}

export function summonToken(
  run: TourRunState,
  b: TourBattleState,
  kind: 'stick' | 'sub' | 'copy',
  opts: TokenSummonOpts = {},
): TourUnit | null {
  if (isOver(b)) return null;
  const slot = b.units.findIndex((u) => u === null);
  if (slot < 0) return null;
  const meta =
    kind === 'stick'
      ? { baseId: 'token_stick', name: '荧光棒', atk: 0, def: 500, keywords: ['spotlight', 'flash'] as TourUnit['keywords'], icon: TOKENS.token_stick.icon, text: '聚光、快闪：登场的下个我方回合结束时，或攻击一次后离场。守备表示登场，无效果。', color: 'yellow' as const }
      : kind === 'sub'
        ? { baseId: 'token_sub', name: '替补', atk: 500, def: 1000, keywords: [] as TourUnit['keywords'], icon: '◆', text: '守备表示登场，无效果。', color: 'white' as const }
        : { baseId: 'token_copy', name: '替身', atk: 0, def: 0, keywords: [] as TourUnit['keywords'], icon: '❖', text: '复制 1 个友方角色的当前舞台能力与舞台经验；守备表示登场，无效果。', color: 'purple' as const };
  const atk = opts.atk ?? meta.atk;
  const def = opts.def ?? meta.def;
  const unit: TourUnit = {
    uid: `t${b.nextUid++}`,
    cardId: meta.baseId,
    name: opts.name ?? meta.name,
    color: meta.color,
    isToken: true,
    perf: null,
    baseAtk: atk,
    baseDef: def,
    atkMod: 0,
    defMod: 0,
    tempAtk: 0,
    tempDef: 0,
    marks: 0,
    position: 'defense',
    enteredTurn: b.turn,
    fixedPosition: true,
    keywords: [...(opts.keywords ?? meta.keywords)],
    attacksUsed: 0,
    extraAttacks: 0,
    disabledUntilTurn: 0,
    positionChanged: false,
    text: opts.text ?? meta.text,
    icon: meta.icon,
    upgraded: false,
  };
  b.units[slot] = unit;
  syncCheerBuffs(b);
  battleLog(
    b,
    `特殊登场：${unit.name}（${atk}/${def}，守备表示${unit.keywords.includes('spotlight') ? '，聚光' : ''}${unit.keywords.includes('flash') ? '，快闪' : ''}）`,
    'effect',
  );
  if (isResting(b, unit)) grantDreamcatcherBonus(run, b, unit);
  scanEffects(run, b, 'defenseEnter', unit);
  return unit;
}

export function addMark(run: TourRunState, b: TourBattleState, unit: TourUnit, count: number): number {
  const cap = maxMarksOf(unit.cardId);
  let total = count;
  if (run.items.includes('item_red_flower') && !b.flags.redFlowerMarkUsed && count > 0) {
    b.flags.redFlowerMarkUsed = true;
    total += 1;
    battleLog(b, '道具「洋溢红花」：本场战斗首次施加标记，额外 +1 枚', 'effect');
  }
  const before = unit.marks;
  unit.marks = Math.min(cap, before + total);
  const added = unit.marks - before;
  if (added > 0) {
    if (unit.cardId === 'nagisa_moonlit_pool') {
      unit.atkMod += 100 * added;
      unit.defMod += 100 * added;
      battleLog(b, `「${unit.name}」被添加喝彩标记，额外获得 +${100 * added}/+${100 * added}`, 'effect');
    }
    battleLog(b, `为「${unit.name}」放置 ${added} 枚喝彩标记（${unit.marks}/${cap}）`, 'effect');
    if (before < 2 && unit.marks >= 2 && !isOver(b)) {
      scanEffects(run, b, 'markTwo', unit);
    }
  }
  return added;
}

/** 为节目法术添加喝彩指示物并同步全局加成；「洋溢红花」使本场首次施加指示物额外 +1 */
export function addCheerCounter(run: TourRunState, b: TourBattleState, program: TourCardInstance, n: number): number {
  let total = n;
  if (run.items.includes('item_red_flower') && !b.flags.redFlowerCounterUsed && n > 0) {
    b.flags.redFlowerCounterUsed = true;
    total += 1;
    battleLog(b, '道具「洋溢红花」：本场战斗首次施加指示物，额外 +1 枚', 'effect');
  }
  program.cheerCounters = (program.cheerCounters ?? 0) + total;
  syncCheerBuffs(b);
  return program.cheerCounters;
}

/** 道具「捕梦网」：角色进入休止状态时获得 +500/+500 */
function grantDreamcatcherBonus(run: TourRunState, b: TourBattleState, unit: TourUnit): void {
  if (!run.items.includes('item_dreamcatcher')) return;
  unit.atkMod += 500;
  unit.defMod += 500;
  battleLog(
    b,
    `道具「捕梦网」：「${unit.name}」进入休止状态，获得 +500/+500（当前 ${atkOf(run, b, unit)}/${defOf(run, b, unit)}）`,
    'effect',
  );
}

/** 令角色进入休止状态（直到 untilTurn），仅在「未休止 → 休止」的首次转换时触发捕梦网 */
function putUnitToRest(run: TourRunState, b: TourBattleState, unit: TourUnit, untilTurn = b.turn + 2): void {
  const wasResting = isResting(b, unit);
  unit.disabledUntilTurn = Math.max(unit.disabledUntilTurn, untilTurn);
  if (!wasResting && isResting(b, unit)) grantDreamcatcherBonus(run, b, unit);
}

const BUILDABLE_SPELL_TYPES = new Set(['instant', 'program', 'field']);

/** 自身可构筑范围内的法术卡 / 即兴法术（已解锁 + 有巡演面） */
function heroSpellCandidates(run: TourRunState, kind: 'spell' | 'instant'): string[] {
  return cardsForHero(run.heroId)
    .filter((c) => {
      const info = tourCardInfo(c.id);
      if (!info) return false;
      return kind === 'instant' ? info.type === 'instant' : BUILDABLE_SPELL_TYPES.has(info.type);
    })
    .map((c) => c.id);
}

/** 从候选池随机抽取最多 n 张（不重复）用于「发现」 */
function pickDiscoverCandidates(run: TourRunState, ids: string[], n = 3): string[] {
  const pool = [...ids];
  tourShuffle(run, pool);
  return pool.slice(0, Math.min(n, pool.length));
}

/** 道具「雪花胸针」：每场战斗前 10 次使用即兴法术各回复 150 点气场 */
function triggerSnowBrooch(run: TourRunState, b: TourBattleState): void {
  if (!run.items.includes('item_snow_brooch') || isOver(b)) return;
  const used = b.flags.snowBroochUses ?? 0;
  if (used >= 10) return;
  b.flags.snowBroochUses = used + 1;
  const before = run.aura;
  run.aura = Math.min(run.maxAura, run.aura + 150);
  battleLog(
    b,
    `道具「雪花胸针」：使用即兴法术，气场回复 ${run.aura - before} 点（本场 ${b.flags.snowBroochUses}/10）`,
    'effect',
  );
}

function moveUnitToBackstage(_run: TourRunState, b: TourBattleState, unit: TourUnit): void {
  const loc = findUnit(b, unit.uid);
  if (!loc) return;
  b.units[loc.slot] = null;
  if (unit.isToken) {
    battleLog(b, `「${unit.name}」Token 退场消失（非破坏）`, 'system');
  } else {
    b.backstage.push({ uid: unit.uid, cardId: unit.cardId, upgraded: unit.upgraded });
    battleLog(b, `「${unit.name}」被送入后台（非破坏）`, 'system');
  }
}

/**
 * 关键词「快闪」：离场（非破坏，不触发谢幕 / 后台笔记）。
 * - 攻击一次后离场；
 * - 或登场的下个我方回合结束时离场（晚于该回合的回合结束时效果）。
 * Token 直接消失；其他角色卡送入后台。
 */
function leaveFieldByFlash(b: TourBattleState, unit: TourUnit, when: 'attack' | 'endTurn'): void {
  const loc = findUnit(b, unit.uid);
  if (!loc) return;
  b.units[loc.slot] = null;
  const timing = when === 'attack' ? '攻击后' : '下个我方回合结束时';
  if (unit.isToken) {
    battleLog(b, `「${unit.name}」快闪：${timing}离场消失`, 'effect');
  } else {
    b.backstage.push({ uid: unit.uid, cardId: unit.cardId, upgraded: unit.upgraded });
    battleLog(b, `「${unit.name}」快闪：${timing}离场，送入后台（非破坏）`, 'effect');
  }
}

/** 快闪：己方回合结束时，离场本回合之前登场的快闪单位 */
function leaveFlashUnitsAtEndTurn(b: TourBattleState): void {
  if (isOver(b)) return;
  const outgoing = friendlyUnits(b).filter((u) => u.keywords.includes('flash') && u.enteredTurn !== b.turn);
  for (const unit of outgoing) {
    if (isOver(b)) return;
    leaveFieldByFlash(b, unit, 'endTurn');
  }
}

function destroyUnit(run: TourRunState, b: TourBattleState, unit: TourUnit, reason: 'battle' | 'effect'): void {
  const loc = findUnit(b, unit.uid);
  if (!loc) return;
  b.units[loc.slot] = null;
  if (unit.isToken) {
    battleLog(b, `「${unit.name}」Token 离场消失`, 'system');
    return;
  }
  b.discard.push({ uid: unit.uid, cardId: unit.cardId, upgraded: unit.upgraded });
  battleLog(b, `「${unit.name}」被${reason === 'battle' ? '战斗' : '效果'}破坏，进入弃牌堆`, 'system');
  const variant = tourVariant(unit.cardId, unit.upgraded);
  if (variant) {
    executeEffects(
      run,
      b,
      variant.effects,
      { sourceName: `「${unit.name}」谢幕`, sourceUid: unit.uid, selfUnit: unit, trigger: 'death' },
      `${unit.uid}:death`,
    );
  }
  if (isOver(b)) return;
  if (run.items.includes('item_backstage_notes') && !b.flags.notesUsed) {
    b.flags.notesUsed = true;
    battleLog(b, '道具「后台笔记」：本场战斗第一次有己方角色被破坏，抽 1 张牌并回复 500 点气场', 'effect');
    drawOne(run, b);
    if (!isOver(b)) healAuraFlat(run, b, 500, '道具「后台笔记」');
  }
}

// ───────────────────────── 条件 / 效果 / 待选 ─────────────────────────

interface EffectCtx {
  sourceName: string;
  sourceUid: string;
  selfUnit?: TourUnit;
  trigger: TourTrigger;
}

function checkCond(run: TourRunState, b: TourBattleState, ctx: EffectCtx, cond: TourCond): boolean {
  const units = friendlyUnits(b);
  switch (cond.k) {
    case 'critical':
      return isCriticalAura(run.aura, run.maxAura);
    case 'defenseCountAtLeast':
      return units.filter((u) => u.position === 'defense').length >= cond.n;
    case 'allyCountAtLeast':
      return units.length >= cond.n;
    case 'spotlightCountAtLeast':
      return units.filter((u) => u.keywords.includes('spotlight')).length >= cond.n;
    case 'anyAllyMarksAtLeast':
      return units.some((u) => u.marks >= cond.n);
    case 'otherDefenseExists':
      return units.some((u) => u.uid !== ctx.selfUnit?.uid && u.position === 'defense');
    case 'otherAttacked':
      return units.some((u) => u.uid !== ctx.selfUnit?.uid && u.attacksUsed > 0);
    case 'anyAttackedThisTurn':
      return units.some((u) => u.attacksUsed > 0);
    case 'notSummonedThisTurn':
      return !b.summonedThisTurn;
    case 'summonedThisTurn':
      return b.summonedThisTurn;
    case 'backstageAtLeast':
      return b.backstage.length >= cond.n;
    case 'selfDefense':
      return ctx.selfUnit?.position === 'defense';
    case 'negate':
      return !checkCond(run, b, ctx, cond.cond);
    default:
      return false;
  }
}

function choosePrompt(sourceName: string, action: AllyAction): string {
  switch (action.k) {
    case 'mark':
      return `${sourceName}：选择要放置喝彩标记的友方角色`;
    case 'buffAtk':
      return `${sourceName}：选择本回合舞台能力提升的友方角色`;
    case 'buffDef':
      return `${sourceName}：选择本回合舞台经验提升的友方角色`;
    case 'buffBoth':
      return `${sourceName}：选择本回合获得增益的友方角色`;
    case 'extraAttack':
      return `${sourceName}：选择获得额外攻击次数的友方角色`;
    case 'tokenCopy':
      return `${sourceName}：选择要复制的友方角色`;
    case 'sendToBackstage':
      return `${sourceName}：选择要送入后台的友方角色`;
    case 'restBuff':
      return `${sourceName}：选择 1 个友方角色（未休止则休止并 +${action.atk}/+${action.def}；已休止则 +${action.restAtk}/+${action.restDef}）`;
    case 'wakeUpRest':
      return `${sourceName}：选择 1 个未休止的友方角色（休止并 +${action.buff}/+${action.buff}，随机加入 1 张同色角色卡并 +${action.buff}/+${action.buff}）`;
    case 'teaHaste':
      return `${sourceName}：选择 1 个休止状态的友方角色（获得速演并 +${action.atk} 舞台能力）`;
    case 'arcBounce':
      return `${sourceName}：选择 1 个休止中的友方角色送入后台`;
    case 'nagisaSkill':
      return `${sourceName}：选择要摘除 1 枚喝彩标记的友方角色`;
    case 'careRest':
      return `${sourceName}：选择 1 个不处于休止状态的友方角色（使其休止，并检索 1 张同色法术卡）`;
    case 'seaFogRetire':
      return `${sourceName}：选择己方场上 1 个角色退场`;
    case 'ionizeRest':
      return `${sourceName}：选择己方场上 1 个角色休止`;
    default:
      return `${sourceName}：选择目标`;
  }
}

function applyAllyAction(
  run: TourRunState,
  b: TourBattleState,
  unit: TourUnit,
  action: AllyAction,
  sourceName: string,
): void {
  switch (action.k) {
    case 'mark':
      addMark(run, b, unit, action.n);
      break;
    case 'buffAtk': {
      const v = buffValue(b, action.n);
      if (action.duration === 'turn') unit.tempAtk += v;
      else unit.atkMod += v;
      battleLog(b, `${sourceName}：「${unit.name}」${action.duration === 'turn' ? '本回合' : '本场战斗'}舞台能力 +${v}（当前 ${atkOf(run, b, unit)}）`, 'effect');
      break;
    }
    case 'buffDef': {
      const v = buffValue(b, action.n);
      if (action.duration === 'turn') unit.tempDef += v;
      else unit.defMod += v;
      battleLog(b, `${sourceName}：「${unit.name}」${action.duration === 'turn' ? '本回合' : '本场战斗'}舞台经验 +${v}（当前 ${defOf(run, b, unit)}）`, 'effect');
      break;
    }
    case 'buffBoth': {
      const v = buffValue(b, action.n);
      if (action.duration === 'turn') {
        unit.tempAtk += v;
        unit.tempDef += v;
      } else {
        unit.atkMod += v;
        unit.defMod += v;
      }
      battleLog(b, `${sourceName}：「${unit.name}」${action.duration === 'turn' ? '本回合' : '本场战斗'} +${v}/+${v}（当前 ${atkOf(run, b, unit)}/${defOf(run, b, unit)}）`, 'effect');
      break;
    }
    case 'extraAttack': {
      unit.extraAttacks += action.n;
      let bonus = 0;
      if (action.bonusAtk) bonus += buffValue(b, action.bonusAtk);
      if (action.hasteBonus && unit.keywords.includes('haste')) bonus += buffValue(b, action.hasteBonus);
      if (bonus > 0) unit.tempAtk += bonus;
      battleLog(
        b,
        `${sourceName}：「${unit.name}」本回合可额外攻击 ${action.n} 次${bonus > 0 ? `，舞台能力 +${bonus}（当前 ${atkOf(run, b, unit)}）` : ''}`,
        'effect',
      );
      break;
    }
    case 'tokenCopy': {
      const atk = atkOf(run, b, unit);
      const def = defOf(run, b, unit);
      summonToken(run, b, 'copy', {
        atk,
        def,
        name: '替身',
        text: `复制「${unit.name}」的当前舞台能力与舞台经验（${atk}/${def}），守备表示登场，无效果。`,
      });
      break;
    }
    case 'sendToBackstage':
      moveUnitToBackstage(run, b, unit);
      break;
    case 'restBuff': {
      const wasResting = isResting(b, unit);
      if (wasResting) {
        unit.atkMod += action.restAtk;
        unit.defMod += action.restDef;
        battleLog(
          b,
          `${sourceName}：「${unit.name}」原本已处于休止状态，改为获得 +${action.restAtk}/+${action.restDef}（当前 ${atkOf(run, b, unit)}/${defOf(run, b, unit)}）`,
          'effect',
        );
      } else {
        putUnitToRest(run, b, unit);
        unit.atkMod += action.atk;
        unit.defMod += action.def;
        battleLog(
          b,
          `${sourceName}：「${unit.name}」进入休止状态（直到你的下回合开始），并获得 +${action.atk}/+${action.def}（当前 ${atkOf(run, b, unit)}/${defOf(run, b, unit)}）`,
          'effect',
        );
      }
      break;
    }
    case 'wakeUpRest': {
      putUnitToRest(run, b, unit);
      unit.atkMod += action.buff;
      unit.defMod += action.buff;
      battleLog(
        b,
        `${sourceName}：「${unit.name}」进入休止状态（直到你的下回合开始），并获得 +${action.buff}/+${action.buff}（当前 ${atkOf(run, b, unit)}/${defOf(run, b, unit)}）`,
        'effect',
      );
      const chars = b.deck.filter((c) => {
        const info = tourCardInfo(c.cardId);
        return !!info && info.type === 'character' && info.color === unit.color;
      });
      if (chars.length > 0) {
        const chosen = chars[tourInt(run, chars.length)];
        const di = b.deck.findIndex((c) => c.uid === chosen.uid);
        if (di >= 0) b.deck.splice(di, 1);
        chosen.bonusAtk = (chosen.bonusAtk ?? 0) + action.buff;
        chosen.bonusDef = (chosen.bonusDef ?? 0) + action.buff;
        addCardToHand(b, chosen);
        battleLog(
          b,
          `${sourceName}：从卡组随机将同色角色卡「${cardName(chosen.cardId)}」加入手牌，并使其获得 +${action.buff}/+${action.buff}`,
          'effect',
        );
      } else {
        battleLog(b, `${sourceName}：卡组中没有与「${unit.name}」同色的角色卡`, 'system');
      }
      break;
    }
    case 'teaHaste': {
      if (!unit.keywords.includes('haste')) unit.keywords.push('haste');
      unit.atkMod += action.atk;
      battleLog(
        b,
        `${sourceName}：「${unit.name}」获得速演，舞台能力 +${action.atk}（当前 ${atkOf(run, b, unit)}）`,
        'effect',
      );
      break;
    }
    case 'arcBounce': {
      const atk = atkOf(run, b, unit);
      const def = defOf(run, b, unit);
      moveUnitToBackstage(run, b, unit);
      b.pending = {
        kind: 'select_arc',
        prompt: `${sourceName}：选择 1 项效果生效`,
        candidates: ['token', 'spell'],
        sourceName,
        tokenAtk: atk + action.tokenBonus,
        tokenDef: def + action.tokenBonus,
      };
      break;
    }
    case 'nagisaSkill': {
      unit.marks = Math.max(0, unit.marks - 1);
      battleLog(b, `${sourceName}：摘除「${unit.name}」的 1 枚喝彩标记（剩余 ${unit.marks} 枚）`, 'effect');
      b.pending = {
        kind: 'select_nagisa_mode',
        prompt: `${sourceName}：选择 1 项效果`,
        candidates: ['heal', 'draw'],
        sourceName,
      };
      break;
    }
    case 'careRest': {
      putUnitToRest(run, b, unit);
      const buff = action.buff ?? 0;
      if (buff > 0) {
        unit.atkMod += buff;
        unit.defMod += buff;
      }
      battleLog(
        b,
        `${sourceName}：「${unit.name}」进入休止状态（直到你的下回合开始）${buff > 0 ? `，并获得 +${buff}/+${buff}` : ''}`,
        'effect',
      );
      const spells = b.deck.filter((c) => {
        const info = tourCardInfo(c.cardId);
        return !!info && info.type !== 'character' && info.type !== 'accident' && info.color === unit.color;
      });
      if (spells.length > 0) {
        b.pending = {
          kind: 'select_deck',
          prompt: `${sourceName}：从卡组选择 1 张与「${unit.name}」相同颜色的法术卡加入手牌`,
          candidates: spells.map((c) => c.uid),
          sourceName,
          filter: 'spellColor',
          color: unit.color,
        };
      } else {
        battleLog(b, `${sourceName}：卡组中没有与「${unit.name}」相同颜色的法术卡`, 'system');
      }
      break;
    }
    case 'seaFogRetire': {
      const info = tourCardInfo(unit.cardId);
      const relay = info?.relay ?? 0;
      moveUnitToBackstage(run, b, unit);
      battleLog(b, `${sourceName}：「${unit.name}」的登场所需交接数为 ${relay}`, 'effect');
      if (relay > 0) {
        b.pending = {
          kind: 'select_sea_fog_mode',
          prompt: `${sourceName}：选择 1 项效果（该角色登场所需交接数为 ${relay}）`,
          candidates: ['counter', 'fog'],
          sourceName,
          value: relay,
          programUid: action.programUid ?? '',
        };
      } else {
        battleLog(b, `${sourceName}：该角色不需要交接，没有可获得的喝彩指示物或雾气`, 'system');
      }
      break;
    }
    case 'ionizeRest': {
      putUnitToRest(run, b, unit);
      battleLog(b, `${sourceName}：「${unit.name}」进入休止状态（直到你的下回合开始）`, 'effect');
      const resting = restingCount(b);
      battleLog(b, `${sourceName}：己方场上休止角色 ${resting} 个，获得 ${resting} 次选择机会`, 'effect');
      openIonizeTour(run, b, sourceName, action.programUid ?? '', resting);
      break;
    }
  }
}

function openCookChoiceTour(
  run: TourRunState,
  b: TourBattleState,
  sourceName: string,
  sourceUid: string,
  heal: number,
  remaining: number,
): void {
  const unit = findUnit(b, sourceUid)?.unit;
  const canMark = !!unit && unit.marks < maxMarksOf(unit.cardId);
  if (!canMark) {
    applyCookChoiceTour(run, b, sourceName, sourceUid, heal, 'heal', remaining - 1);
    return;
  }
  b.pending = {
    kind: 'select_cook',
    prompt: `${sourceName}：选择 1 项效果（还可选择 ${remaining} 次）`,
    candidates: ['mark', 'heal'],
    sourceName,
    sourceUid,
    remaining,
    heal,
  };
}

function applyCookChoiceTour(
  run: TourRunState,
  b: TourBattleState,
  sourceName: string,
  sourceUid: string,
  heal: number,
  choice: 'mark' | 'heal',
  remainingAfter: number,
): void {
  const unit = findUnit(b, sourceUid)?.unit;
  if (choice === 'mark' && unit) {
    addMark(run, b, unit, 1);
  } else {
    healAuraUncappedTour(run, b, heal, sourceName);
  }
  if (remainingAfter > 0) openCookChoiceTour(run, b, sourceName, sourceUid, heal, remainingAfter);
}

function shoppingCandidatesTour(b: TourBattleState, exclude: string[] = []): string[] {
  const out = ['heal', 'draw'].filter((c) => !exclude.includes(c));
  if (b.units.some((u) => u === null) && !exclude.includes('token')) out.push('token');
  return out;
}

function applyShoppingEffectTour(
  run: TourRunState,
  b: TourBattleState,
  sourceName: string,
  choice: string,
  heal: number,
): void {
  if (isOver(b)) return;
  if (choice === 'heal') {
    healAuraUncappedTour(run, b, heal, sourceName);
  } else if (choice === 'draw') {
    battleLog(b, `${sourceName}：抽 1 张牌`, 'effect');
    tourDrawCards(run, b, 1);
  } else if (choice === 'token') {
    const token = summonToken(run, b, 'sub', {
      atk: 500,
      def: 500,
      name: '替身',
      text: '「商店街采购」创建的 500/500 替身 Token：守备表示登场，无效果。',
      keywords: [],
    });
    if (token) battleLog(b, `${sourceName}：以守备表示创建 1 个 500/500 的替身 Token`, 'effect');
    else battleLog(b, `${sourceName}：角色位已满，无法创建替身 Token`, 'system');
  }
}

function resolveShoppingTour(
  run: TourRunState,
  b: TourBattleState,
  sourceName: string,
  choice: string,
  candidates: string[],
  remainingAfter: number,
  heal: number,
): void {
  applyShoppingEffectTour(run, b, sourceName, choice, heal);
  if (isOver(b)) {
    b.pending = null;
    return;
  }
  const next = candidates.filter((c) => c !== choice);
  if (remainingAfter <= 0) {
    b.pending = null;
    resumeEffects(run, b);
    return;
  }
  if (next.length <= remainingAfter) {
    for (const c of next) {
      applyShoppingEffectTour(run, b, sourceName, c, heal);
      if (isOver(b)) break;
    }
    b.pending = null;
    if (!isOver(b)) resumeEffects(run, b);
    return;
  }
  b.pending = {
    kind: 'select_shopping',
    prompt: `${sourceName}：选择 1 项效果（还可选择 ${remainingAfter} 项）`,
    candidates: next,
    sourceName,
    heal,
    remaining: remainingAfter,
  };
}

function ionizeBackstageCandidatesTour(run: TourRunState, b: TourBattleState): string[] {
  void run;
  return b.backstage
    .filter((c) => {
      const info = tourCardInfo(c.cardId);
      return (
        !!info &&
        info.type === 'character' &&
        UNSETTLED_WEATHER_MEMBERS.some((n) => info.name.replace(/\s+/g, '').includes(n))
      );
    })
    .map((c) => c.uid);
}

function openIonizeTour(
  run: TourRunState,
  b: TourBattleState,
  sourceName: string,
  programUid: string,
  remaining: number,
): void {
  void run;
  if (isOver(b) || remaining <= 0) {
    b.pending = null;
    return;
  }
  const candidates = ['draw', 'counter', 'reduce'];
  if (ionizeBackstageCandidatesTour(run, b).length > 0) candidates.push('char');
  b.pending = {
    kind: 'select_ionize_mode',
    prompt: `${sourceName}：选择 1 项效果（还可选择 ${remaining} 次）`,
    candidates,
    sourceName,
    remaining,
    programUid,
  };
}

function openBirdFishTour(
  run: TourRunState,
  b: TourBattleState,
  sourceName: string,
  n: number,
  remaining: number,
): void {
  void run;
  b.pending = {
    kind: 'select_bird_fish',
    prompt: `${sourceName}：选择 1 项效果（还可选择 ${remaining} 次）`,
    candidates: ['reduce', 'gain'],
    sourceName,
    n,
    remaining,
  };
}

type OpsResult = 'done' | 'pending' | 'over';

function openChoose(
  run: TourRunState,
  b: TourBattleState,
  ctx: EffectCtx,
  filter: 'other' | 'marks2' | 'resting' | 'wakeUpValid' | 'canRest' | undefined,
  action: AllyAction,
): OpsResult {
  let units = friendlyUnits(b);
  if (filter === 'other' && ctx.selfUnit) units = units.filter((u) => u.uid !== ctx.selfUnit!.uid);
  if (filter === 'marks2') units = units.filter((u) => u.marks >= 2);
  if (filter === 'resting') units = units.filter((u) => isResting(b, u));
  if (filter === 'canRest') units = units.filter((u) => !isResting(b, u));
  if (filter === 'wakeUpValid') {
    units = units.filter(
      (u) =>
        !isResting(b, u) &&
        b.deck.some((c) => {
          const info = tourCardInfo(c.cardId);
          return !!info && info.type === 'character' && info.color === u.color;
        }),
    );
  }
  if (action.k === 'mark') units = units.filter((u) => u.marks < maxMarksOf(u.cardId));
  if (units.length === 0) {
    battleLog(b, `${ctx.sourceName}：没有合法目标`, 'system');
    return 'done';
  }
  if (units.length === 1) {
    applyAllyAction(run, b, units[0], action, ctx.sourceName);
    return isOver(b) ? 'over' : 'done';
  }
  b.pending = {
    kind: 'select_target',
    prompt: choosePrompt(ctx.sourceName, action),
    candidates: units.map((u) => u.uid),
    action,
    sourceName: ctx.sourceName,
  };
  return 'pending';
}

function openPickTop2(run: TourRunState, b: TourBattleState, sourceName: string, charMood?: number): OpsResult {
  if (b.deck.length === 0 && b.discard.length > 0) {
    b.deck = b.discard.splice(0, b.discard.length);
    tourShuffle(run, b.deck);
    battleLog(b, '牌库已空：将弃牌堆洗回牌库', 'system');
  }
  if (b.deck.length >= 2) {
    const top = b.deck.splice(0, 2);
    b.pending = {
      kind: 'pick_top2',
      prompt: `${sourceName}：选择 1 张加入手牌，另 1 张置于牌库底`,
      candidates: top.map((c) => c.uid),
      topCards: top,
      charMood,
      sourceName,
    };
    return 'pending';
  }
  if (b.deck.length === 1) {
    const card = b.deck.shift()!;
    addCardToHand(b, card);
    battleLog(b, `${sourceName}：查看牌库顶 2 张，仅剩 1 张「${cardName(card.cardId)}」加入手牌`, 'effect');
    if (charMood && tourCardInfo(card.cardId)?.type === 'character') gainMood(run, b, charMood, sourceName);
  } else {
    battleLog(b, `${sourceName}：牌库与弃牌堆均为空，无法查看牌库顶`, 'system');
  }
  return 'done';
}

function runOps(run: TourRunState, b: TourBattleState, ops: TourEffect['ops'], ctx: EffectCtx): OpsResult {
  for (const op of ops) {
    if (isOver(b)) return 'over';
    switch (op.k) {
      case 'draw':
        tourDrawCards(run, b, op.n);
        break;
      case 'heal':
        healByMood(run, b, op.n, ctx.sourceName);
        break;
      case 'lose':
        loseAuraRaw(run, b, op.n, ctx.sourceName);
        break;
      case 'damage':
        damageEnemyByEffect(run, b, op.n, ctx.sourceName);
        break;
      case 'mood':
        gainMood(run, b, op.n, ctx.sourceName);
        break;
      case 'break':
        b.enemy.breakLayers += op.n;
        battleLog(b, `${ctx.sourceName}：使敌方获得 ${op.n} 层破防（当前 ${b.enemy.breakLayers} 层）`, 'effect');
        break;
      case 'weak':
        b.enemy.weakLayers += op.n;
        battleLog(b, `${ctx.sourceName}：使敌方获得 ${op.n} 层虚弱（当前 ${b.enemy.weakLayers} 层）`, 'effect');
        break;
      case 'markSelf':
        if (ctx.selfUnit) addMark(run, b, ctx.selfUnit, op.n ?? 1);
        break;
      case 'markAllOthers':
        if (ctx.selfUnit) {
          for (const u of friendlyUnits(b)) {
            if (u.uid !== ctx.selfUnit.uid) addMark(run, b, u, op.n ?? 1);
          }
        }
        break;
      case 'buffSelf':
        if (ctx.selfUnit) {
          const parts: string[] = [];
          if (op.atk) {
            const v = buffValue(b, op.atk);
            ctx.selfUnit.tempAtk += v;
            parts.push(`舞台能力 +${v}（当前 ${atkOf(run, b, ctx.selfUnit)}）`);
          }
          if (op.def) {
            const v = buffValue(b, op.def);
            ctx.selfUnit.tempDef += v;
            parts.push(`舞台经验 +${v}（当前 ${defOf(run, b, ctx.selfUnit)}）`);
          }
          if (parts.length > 0) battleLog(b, `${ctx.sourceName}：「${ctx.selfUnit.name}」本回合${parts.join('，')}`, 'effect');
        }
        break;
      case 'summonTokens': {
        for (let i = 0; i < op.n; i += 1) {
          if (isOver(b)) break;
          const atk = op.atk ?? (op.token === 'stick' ? 0 : 500);
          const def = op.def ?? (op.token === 'stick' ? 500 : 1000);
          const t = summonToken(run, b, op.token, { atk, def });
          if (!t) break;
        }
        break;
      }
      case 'choose': {
        const r = openChoose(run, b, ctx, op.filter, op.action);
        if (r === 'pending') return 'pending';
        if (r === 'over') return 'over';
        break;
      }
      case 'pickTop2': {
        const r = openPickTop2(run, b, ctx.sourceName, op.charMood);
        if (r === 'pending') return 'pending';
        if (r === 'over') return 'over';
        break;
      }
      case 'returnBackstage': {
        const cands = b.backstage.filter((c) => op.filter === 'any' || tourCardInfo(c.cardId)?.type === 'character');
        if (cands.length === 0) {
          battleLog(b, `${ctx.sourceName}：后台没有符合条件的卡牌`, 'system');
          break;
        }
        if (cands.length === 1) {
          const idx = b.backstage.findIndex((c) => c.uid === cands[0].uid);
          const [card] = b.backstage.splice(idx, 1);
          addCardToHand(b, card);
          battleLog(b, `${ctx.sourceName}：从后台将「${cardName(card.cardId)}」加入手牌`, 'effect');
        } else {
          b.pending = {
            kind: 'select_backstage',
            prompt: `${ctx.sourceName}：选择 1 张后台卡牌加入手牌`,
            candidates: cands.map((c) => c.uid),
            filter: op.filter,
          };
          return 'pending';
        }
        break;
      }
      case 'backstageRandomDraw': {
        for (let i = 0; i < op.n; i += 1) {
          if (b.backstage.length === 0) break;
          const idx = tourInt(run, b.backstage.length);
          const [card] = b.backstage.splice(idx, 1);
          addCardToHand(b, card);
          battleLog(b, `${ctx.sourceName}：从后台随机将「${cardName(card.cardId)}」加入手牌`, 'effect');
        }
        break;
      }
      case 'searchNameChar': {
        const cands = b.deck.filter((c) => {
          const info = tourCardInfo(c.cardId);
          return !!info && info.type === 'character' && op.nameIncludes.some((n) => info.name.includes(n));
        });
        if (cands.length === 0) {
          battleLog(b, `${ctx.sourceName}：卡组中没有符合条件的角色卡`, 'system');
          break;
        }
        b.pending = {
          kind: 'select_deck',
          prompt: `${ctx.sourceName}：从卡组选择 1 张角色卡加入手牌`,
          candidates: cands.map((c) => c.uid),
          sourceName: ctx.sourceName,
          filter: 'nameChar',
          nameIncludes: op.nameIncludes,
          drawAfter: op.drawAfter,
        };
        return 'pending';
      }
      case 'searchCheerSpell': {
        const cands = b.deck.filter((c) => {
          const info = tourCardInfo(c.cardId);
          const text = CARD_MAP[c.cardId]?.text ?? '';
          return (
            !!info &&
            info.type !== 'character' &&
            info.type !== 'accident' &&
            (text.includes('喝彩标记') || text.includes('喝彩指示物'))
          );
        });
        if (cands.length === 0) {
          battleLog(b, `${ctx.sourceName}：卡组中没有记述有「喝彩标记」或「喝彩指示物」的法术卡`, 'system');
          break;
        }
        b.pending = {
          kind: 'select_deck',
          prompt: `${ctx.sourceName}：从卡组选择 1 张记述有喝彩标记或喝彩指示物的法术卡`,
          candidates: cands.map((c) => c.uid),
          sourceName: ctx.sourceName,
          filter: 'cheerSpell',
          drawAfter: op.drawAfter,
        };
        return 'pending';
      }
      case 'cookChoose': {
        if (!ctx.selfUnit) break;
        openCookChoiceTour(run, b, ctx.sourceName, ctx.selfUnit.uid, op.heal, 2);
        return b.pending ? 'pending' : 'done';
      }
      case 'turnLightActivate': {
        const programUid = ctx.sourceUid;
        if (!b.programs.some((p) => p && p.uid === programUid)) break;
        const units = friendlyUnits(b);
        const candidates: string[] = [];
        if (units.some((u) => u.marks < maxMarksOf(u.cardId))) candidates.push('add');
        if (units.some((u) => u.marks >= 1)) candidates.push('remove');
        if (candidates.length === 0) {
          battleLog(b, `${ctx.sourceName}：没有可以放置或摘除喝彩标记的友方角色`, 'system');
          break;
        }
        b.pending = {
          kind: 'select_turn_light',
          prompt: `${ctx.sourceName}：选择 1 项效果`,
          candidates,
          sourceName: ctx.sourceName,
          programUid,
          drawOnRemove: op.drawOnRemove,
        };
        return 'pending';
      }
      case 'gentleMeeting': {
        healAuraUncappedTour(run, b, op.heal, ctx.sourceName);
        if (isOver(b)) return 'over';
        const progs = b.programs.filter((p): p is TourCardInstance => p !== null);
        if (progs.length === 0) {
          battleLog(b, `${ctx.sourceName}：自己场上没有节目法术`, 'system');
          break;
        }
        b.pending = {
          kind: 'select_program',
          prompt: `${ctx.sourceName}：选择自己场上 1 张节目法术，为其放置 1 枚喝彩指示物`,
          candidates: progs.map((p) => p.uid),
          sourceName: ctx.sourceName,
          n: 1,
          resumeAfter: true,
        };
        return 'pending';
      }
      case 'programCounterChoose': {
        const progs = b.programs.filter((p): p is TourCardInstance => p !== null);
        if (progs.length === 0) {
          battleLog(b, `${ctx.sourceName}：自己场上没有节目法术`, 'system');
          break;
        }
        b.pending = {
          kind: 'select_program',
          prompt: `${ctx.sourceName}：选择自己场上 1 张节目法术，为其放置 ${op.n ?? 1} 枚喝彩指示物`,
          candidates: progs.map((p) => p.uid),
          sourceName: ctx.sourceName,
          n: op.n ?? 1,
          drawAfter: op.drawAfter,
          resumeAfter: true,
        };
        return 'pending';
      }
      case 'searchPurpleCharFog': {
        const cands = b.deck.filter((c) => {
          const info = tourCardInfo(c.cardId);
          return !!info && info.type === 'character' && info.color === 'purple';
        });
        if (cands.length === 0) {
          battleLog(b, `${ctx.sourceName}：卡组中没有紫色角色卡`, 'system');
          break;
        }
        b.pending = {
          kind: 'select_deck',
          prompt: `${ctx.sourceName}：从卡组选择 1 张紫色角色卡加入手牌`,
          candidates: cands.map((c) => c.uid),
          sourceName: ctx.sourceName,
          filter: 'purpleChar',
          fogIfKihou: op.fog,
        };
        return 'pending';
      }
      case 'addFogEnemy': {
        addFogEnemyTour(run, b, op.n, ctx.sourceName);
        if (isOver(b)) return 'over';
        break;
      }
      case 'enemyMomentumPlus': {
        const before = b.enemy.momentum;
        b.enemy.momentum = before + op.n;
        battleLog(b, `${ctx.sourceName}：敌方声势 +${op.n}（${before} → ${b.enemy.momentum}，可超过上限）`, 'effect');
        break;
      }
      case 'fadeCurtain': {
        let sent = 0;
        for (const unit of [...friendlyUnits(b)]) {
          if (isOver(b)) break;
          if (unit.isToken) {
            moveUnitToBackstage(run, b, unit);
            continue;
          }
          moveUnitToBackstage(run, b, unit);
          sent += 1;
          addFogEnemyTour(run, b, 1, ctx.sourceName);
          if (isOver(b)) break;
          healAuraFlat(run, b, op.heal, ctx.sourceName);
        }
        if (sent === 0 && !isOver(b)) battleLog(b, `${ctx.sourceName}：没有可送入后台的角色卡`, 'system');
        if (isOver(b)) return 'over';
        break;
      }
      case 'healPerEnemyFog': {
        healAuraUncappedTour(run, b, b.fogEnemy * op.per, ctx.sourceName);
        break;
      }
      case 'searchFogCard': {
        const pool = [...b.deck, ...b.backstage].filter((c) =>
          (CARD_MAP[c.cardId]?.text ?? '').includes('雾气指示物'),
        );
        if (pool.length === 0) {
          battleLog(b, `${ctx.sourceName}：卡组与后台没有记述有「雾气指示物」的卡`, 'system');
          break;
        }
        b.pending = {
          kind: 'select_fog',
          prompt: `${ctx.sourceName}：从卡组或后台选择 1 张记述有「雾气指示物」的卡加入手牌`,
          candidates: pool.map((c) => c.uid),
          sourceName: ctx.sourceName,
        };
        return 'pending';
      }
      case 'restAllUnits': {
        const targets = friendlyUnits(b).filter((u) => !isResting(b, u));
        for (const u of targets) {
          putUnitToRest(run, b, u);
        }
        battleLog(
          b,
          targets.length > 0
            ? `${ctx.sourceName}：${targets.map((u) => `「${u.name}」`).join('、')} 进入休止状态（直到你的下回合开始）`
            : `${ctx.sourceName}：没有不处于休止状态的角色`,
          'effect',
        );
        break;
      }
      case 'drawPerResting': {
        const n = restingCount(b) + (op.bonus ?? 0);
        battleLog(b, `${ctx.sourceName}：己方场上休止角色 ${restingCount(b)} 个${op.bonus ? `，额外 +${op.bonus}` : ''}，抽 ${n} 张牌`, 'effect');
        if (n > 0) tourDrawCards(run, b, n);
        break;
      }
      case 'searchYellowCharBuff': {
        const cands = b.deck.filter((c) => {
          const info = tourCardInfo(c.cardId);
          return !!info && info.type === 'character' && info.color === 'yellow';
        });
        if (cands.length === 0) {
          battleLog(b, `${ctx.sourceName}：卡组中没有黄色角色卡`, 'system');
          break;
        }
        b.pending = {
          kind: 'select_deck',
          prompt: `${ctx.sourceName}：从卡组选择 1 张黄色角色卡加入手牌`,
          candidates: cands.map((c) => c.uid),
          sourceName: ctx.sourceName,
          filter: 'yellowChar',
          buffPerResting: op.per,
        };
        return 'pending';
      }
      case 'buffRestingAll': {
        const targets = friendlyUnits(b).filter((u) => isResting(b, u));
        for (const u of targets) {
          u.atkMod += op.atk;
          u.defMod += op.def;
        }
        battleLog(
          b,
          targets.length > 0
            ? `${ctx.sourceName}：${targets.map((u) => `「${u.name}」`).join('、')} 获得 +${op.atk}/+${op.def}`
            : `${ctx.sourceName}：己方场上没有处于休止状态的角色`,
          'effect',
        );
        break;
      }
      case 'swiftThunderDraw': {
        swiftThunderDrawTour(run, b, ctx.sourceName);
        if (isOver(b)) return 'over';
        break;
      }
      case 'tokenCopyFromSelf': {
        if (!ctx.selfUnit) break;
        const atk = atkOf(run, b, ctx.selfUnit);
        const def = defOf(run, b, ctx.selfUnit);
        const token = summonToken(run, b, 'copy', {
          atk,
          def,
          name: '替身',
          text: `「${ctx.sourceName}」创建的替身：拥有聚光与快闪；舞台能力 ${atk} / 舞台经验 ${def}。`,
          keywords: op.keywords,
        });
        if (token) {
          battleLog(
            b,
            `${ctx.sourceName}：创建替身（${atk}/${def}，聚光${token.keywords.includes('flash') ? '、快闪' : ''}，守备表示登场）`,
            'effect',
          );
        }
        break;
      }
      case 'losePerResting': {
        const n = restingCount(b);
        const dmg = n * op.per;
        battleLog(b, `${ctx.sourceName}：己方场上休止角色 ${n} 个，减少敌方 ${dmg} 点气场`, 'effect');
        if (dmg > 0) loseAuraRaw(run, b, dmg, ctx.sourceName);
        if (isOver(b)) return 'over';
        break;
      }
      case 'agencyLeisure': {
        const cands = b.deck.filter((c) => {
          const info = tourCardInfo(c.cardId);
          return !!info && info.type === 'character' && UNSETTLED_WEATHER_MEMBERS.some((n) => info.name.replace(/\s+/g, '').includes(n));
        });
        if (cands.length === 0) {
          battleLog(b, `${ctx.sourceName}：卡组中没有名字带有神宫寺其方 / 天隙凛音 / 和泉渚 的角色卡`, 'system');
          break;
        }
        const chosen = cands[tourInt(run, cands.length)];
        const di = b.deck.findIndex((c) => c.uid === chosen.uid);
        if (di >= 0) b.deck.splice(di, 1);
        chosen.bonusDef = (chosen.bonusDef ?? 0) + op.defBonus;
        addCardToHand(b, chosen);
        battleLog(
          b,
          `${ctx.sourceName}：从卡组随机将「${cardName(chosen.cardId)}」加入手牌，并使其舞台经验 +${op.defBonus}`,
          'effect',
        );
        break;
      }
      case 'studyChoose': {
        const cands: string[] = [];
        if (friendlyUnits(b).length > 0) cands.push('atk');
        if (b.deck.some((c) => tourCardInfo(c.cardId)?.type === 'character')) cands.push('draw');
        if (cands.length === 0) {
          battleLog(b, `${ctx.sourceName}：场上没有友方角色且卡组没有角色卡`, 'system');
          break;
        }
        b.pending = {
          kind: 'select_study',
          prompt: `${ctx.sourceName}：选择 1 项效果`,
          candidates: cands,
          sourceName: ctx.sourceName,
          turnAtk: op.turnAtk,
          cardAtk: op.cardAtk,
          cardDef: op.cardDef,
        };
        return 'pending';
      }
      case 'arcActivate': {
        const cands = friendlyUnits(b).filter((u) => isResting(b, u));
        if (cands.length === 0) {
          battleLog(b, `${ctx.sourceName}：己方场上没有休止中的角色`, 'system');
          break;
        }
        b.pending = {
          kind: 'select_target',
          prompt: `${ctx.sourceName}：选择 1 个休止中的友方角色送入后台`,
          candidates: cands.map((u) => u.uid),
          action: { k: 'arcBounce', tokenBonus: op.tokenBonus },
          sourceName: ctx.sourceName,
        };
        return 'pending';
      }
      case 'healUncapped': {
        healAuraUncappedTour(run, b, op.n, ctx.sourceName);
        break;
      }
      case 'akaneFinale': {
        const self = ctx.selfUnit ? findUnit(b, ctx.selfUnit.uid)?.unit : undefined;
        if (!self) break;
        const atk = atkOf(run, b, self);
        const dmg = Math.floor(atk / 1000) * 100;
        const heal = Math.floor(atk / 500) * 100;
        battleLog(
          b,
          `${ctx.sourceName}：当前舞台能力 ${atk}，减少敌方 ${dmg} 点声势、回复己方 ${heal} 点气场（可超过上限）`,
          'effect',
        );
        if (dmg > 0) damageEnemyFinal(run, b, dmg, ctx.sourceName);
        if (isOver(b)) return 'over';
        if (heal > 0) healAuraUncappedTour(run, b, heal, ctx.sourceName);
        break;
      }
      case 'drawMissingAura': {
        const missing = Math.max(0, run.maxAura - run.aura);
        const n = Math.min(op.max, Math.floor(missing / op.per));
        battleLog(b, `${ctx.sourceName}：己方已损失气场 ${missing}，每 ${op.per} 抽 1 张（最多 ${op.max} 张），抽 ${n} 张卡`, 'effect');
        if (n > 0) tourDrawCards(run, b, n);
        if (isOver(b)) return 'over';
        break;
      }
      case 'heartbeat': {
        const resting = restingCount(b);
        const fog = b.fogPlayer + b.fogEnemy;
        const dmg = resting * op.restPer + fog * op.fogPer;
        battleLog(
          b,
          `${ctx.sourceName}：己方场上休止角色 ${resting} 个 × ${op.restPer} + 双方雾气指示物合计 ${fog} 层 × ${op.fogPer} = 减少敌方 ${dmg} 点声势`,
          'effect',
        );
        if (dmg > 0) damageEnemyFinal(run, b, dmg, ctx.sourceName);
        if (isOver(b)) return 'over';
        break;
      }
      case 'birdFishChoose': {
        openBirdFishTour(run, b, ctx.sourceName, op.n, 2);
        return 'pending';
      }
      case 'shoppingChoose': {
        const candidates = shoppingCandidatesTour(b);
        if (candidates.length <= 2) {
          for (const c of candidates) {
            applyShoppingEffectTour(run, b, ctx.sourceName, c, op.heal);
            if (isOver(b)) return 'over';
          }
          break;
        }
        b.pending = {
          kind: 'select_shopping',
          prompt: `${ctx.sourceName}：选择 1 项效果（共选择 2 项，不可重复）`,
          candidates,
          sourceName: ctx.sourceName,
          heal: op.heal,
          remaining: 2,
        };
        return 'pending';
      }
      case 'campBreakfast': {
        const cands = [...b.deck, ...b.backstage].filter((c) => tourCardInfo(c.cardId)?.type === 'character');
        if (cands.length === 0) {
          battleLog(b, `${ctx.sourceName}：卡组与后台没有角色卡`, 'system');
          break;
        }
        b.pending = {
          kind: 'select_zone_card',
          prompt: `${ctx.sourceName}：从卡组或后台选择 1 张角色卡加入手牌`,
          candidates: cands.map((c) => c.uid),
          sourceName: ctx.sourceName,
          stage: 'character',
        };
        return 'pending';
      }
      case 'moodBarometer': {
        const roll = 1 + tourInt(run, 6);
        battleLog(b, `${ctx.sourceName}：抛掷 6 面骰子 → ${roll} 点`, 'effect');
        if (roll === 1) {
          loseAuraRaw(run, b, op.lose, ctx.sourceName);
          if (isOver(b)) return 'over';
        } else if (roll === 2) {
          b.enemy.poise += 1;
          battleLog(b, `${ctx.sourceName}：敌方抽 1 张牌 → 敌方获得 1 层气势（当前 ${b.enemy.poise} 层）`, 'effect');
        } else if (roll === 3) {
          const units = friendlyUnits(b);
          if (units.length === 0) {
            battleLog(b, `${ctx.sourceName}：己方场上没有角色，退场效果不处理`, 'system');
          } else {
            const chosen = units[tourInt(run, units.length)];
            battleLog(b, `${ctx.sourceName}：随机退场己方角色「${chosen.name}」`, 'effect');
            moveUnitToBackstage(run, b, chosen);
          }
        } else if (roll === 4) {
          battleLog(b, `${ctx.sourceName}：随机退场 1 个敌方角色 → 减少敌方 ${op.dmg} 点声势`, 'effect');
          damageEnemyFinal(run, b, op.dmg, ctx.sourceName);
          if (isOver(b)) return 'over';
        } else if (roll === 5) {
          battleLog(b, `${ctx.sourceName}：自己抽 1 张牌`, 'effect');
          tourDrawCards(run, b, 1);
          if (isOver(b)) return 'over';
        } else {
          healAuraFlat(run, b, op.heal, ctx.sourceName);
        }
        break;
      }
      case 'seaFogActivate': {
        const units = friendlyUnits(b);
        if (units.length === 0) {
          battleLog(b, `${ctx.sourceName}：己方场上没有可以退场的角色`, 'system');
          break;
        }
        b.pending = {
          kind: 'select_target',
          prompt: `${ctx.sourceName}：选择己方场上 1 个角色退场`,
          candidates: units.map((u) => u.uid),
          action: { k: 'seaFogRetire', programUid: ctx.sourceUid },
          sourceName: ctx.sourceName,
        };
        return 'pending';
      }
      case 'currentIonizeActivate': {
        const units = friendlyUnits(b);
        if (units.length === 0) {
          battleLog(b, `${ctx.sourceName}：己方场上没有可以休止的角色`, 'system');
          break;
        }
        b.pending = {
          kind: 'select_target',
          prompt: `${ctx.sourceName}：选择己方场上 1 个角色休止`,
          candidates: units.map((u) => u.uid),
          action: { k: 'ionizeRest', programUid: ctx.sourceUid },
          sourceName: ctx.sourceName,
        };
        return 'pending';
      }
      case 'dawnExtraSummons': {
        b.summonsLeft += op.n;
        b.extraSummonsLeft = (b.extraSummonsLeft ?? 0) + op.n;
        battleLog(b, `${ctx.sourceName}：这个回合可以额外进行 ${op.n} 次角色登场`, 'effect');
        break;
      }
      case 'holidayRain': {
        const cands: string[] = [];
        for (const prog of b.programs) if (prog) cands.push(prog.uid);
        if (b.field) cands.push(b.field.uid);
        if (cands.length === 0) {
          battleLog(b, `${ctx.sourceName}：己方场上没有法术卡`, 'system');
          break;
        }
        b.pending = {
          kind: 'select_program',
          prompt: `${ctx.sourceName}：选择己方场上任意 1 张法术卡（节目 / 场地）并将其破坏`,
          candidates: cands,
          sourceName: ctx.sourceName,
          n: 0,
          destroySpell: true,
          resumeAfter: true,
        };
        return 'pending';
      }
      case 'discoverBlueSpell': {
        const r = openDiscoverBlueSpellTour(run, b, ctx.sourceName);
        if (r === 'pending') return 'pending';
        if (r === 'over') return 'over';
        break;
      }
      case 'searchInstantCopy': {
        const cands = b.deck.filter((c) => {
          const info = tourCardInfo(c.cardId);
          return !!info && info.type === 'instant' && c.cardId !== op.excludeCardId;
        });
        if (cands.length === 0) {
          battleLog(b, `${ctx.sourceName}：卡组中没有「渴求」以外的即兴法术卡`, 'system');
          break;
        }
        b.pending = {
          kind: 'select_deck',
          prompt: `${ctx.sourceName}：从卡组选择 1 张「渴求」以外的即兴法术卡（复制 ${op.copies} 张加入手牌，原卡留在卡组）`,
          candidates: cands.map((c) => c.uid),
          sourceName: ctx.sourceName,
          filter: 'instantCopy',
          copies: op.copies,
          excludeCardId: op.excludeCardId,
        };
        return 'pending';
      }
      case 'moonShadowPay': {
        const self = ctx.selfUnit ? findUnit(b, ctx.selfUnit.uid)?.unit : undefined;
        if (!self) break;
        const candidates = ['100', '200', '300', '400', '500', '600'].filter((v) => run.aura > Number(v));
        if (candidates.length === 0) {
          battleLog(b, `${ctx.sourceName}：气场不足（至少需要多于 100 点才能支付），无法选择支付档位`, 'system');
          break;
        }
        b.pending = {
          kind: 'select_pay_tier',
          prompt: `${ctx.sourceName}：选择要支付的档位（100～600 点气场）`,
          candidates,
          sourceName: ctx.sourceName,
          sourceUid: self.uid,
        };
        return 'pending';
      }
      case 'grantKeywordSelf': {
        const self = ctx.selfUnit ? findUnit(b, ctx.selfUnit.uid)?.unit : undefined;
        if (self && !self.keywords.includes(op.keyword)) {
          self.keywords.push(op.keyword);
          battleLog(
            b,
            `${ctx.sourceName}：「${self.name}」获得「${KEYWORD_TEXT[op.keyword] ?? op.keyword}」`,
            'effect',
          );
        }
        break;
      }
      case 'armInstantCopy': {
        b.instantCopyQueue = [...(b.instantCopyQueue ?? []), op.cost];
        battleLog(
          b,
          `${ctx.sourceName}：本回合下次使用即兴法术时，支付 ${op.cost} 点气场，将其 1 张复制加入手牌`,
          'effect',
        );
        break;
      }
      case 'addTideAll': {
        const progs = b.programs.filter((c): c is TourCardInstance => c !== null);
        if (progs.length === 0) {
          battleLog(b, `${ctx.sourceName}：己方场上没有节目法术`, 'system');
          break;
        }
        for (const prog of progs) prog.tideCounters = (prog.tideCounters ?? 0) + op.n;
        battleLog(
          b,
          `${ctx.sourceName}：为己方场上 ${progs.length} 个节目法术各添加 ${op.n} 点潮汐指示物（${progs
            .map((c) => `「${cardName(c.cardId)}」${c.tideCounters ?? 0} 点`)
            .join('、')}）`,
          'effect',
        );
        break;
      }
      case 'moonWavePlay': {
        const progs = b.programs.filter((c): c is TourCardInstance => c !== null);
        const cost = progs.length * 100;
        if (cost > 0 && run.aura <= cost) {
          battleLog(b, `${ctx.sourceName}：气场不足（需要多于 ${cost} 点才能支付），未能添加潮汐指示物`, 'system');
          break;
        }
        if (cost > 0) loseAuraRaw(run, b, cost, `${ctx.sourceName}：登场支付 ${cost} 点气场`);
        if (isOver(b)) return 'over';
        if (progs.length === 0) {
          battleLog(b, `${ctx.sourceName}：己方场上没有节目法术`, 'system');
          break;
        }
        for (const prog of progs) prog.tideCounters = (prog.tideCounters ?? 0) + 1;
        battleLog(
          b,
          `${ctx.sourceName}：支付 ${cost} 点气场，为己方场上 ${progs.length} 个节目法术各添加 1 个潮汐指示物`,
          'effect',
        );
        break;
      }
      case 'trueCurtain': {
        const before = run.aura;
        const paid = Math.max(0, before - 100);
        if (paid > 0) {
          run.aura = 100;
          battleLog(b, `${ctx.sourceName}：将己方气场支付至 100 点（支付 ${paid} 点，${before} → 100）`, 'effect');
        } else {
          battleLog(b, `${ctx.sourceName}：己方气场不高于 100 点，无需支付`, 'effect');
        }
        const progs = b.programs.filter((c): c is TourCardInstance => c !== null);
        const times = Math.floor(paid / op.per);
        if (times > 0) {
          if (progs.length > 0) {
            for (let i = 0; i < times; i += 1) {
              const target = progs[tourInt(run, progs.length)];
              target.tideCounters = (target.tideCounters ?? 0) + 1;
            }
            battleLog(
              b,
              `${ctx.sourceName}：每失去 ${op.per} 点气场添加 1 次潮汐指示物，共 ${times} 次随机分配到己方节目法术（${progs
                .map((c) => `「${cardName(c.cardId)}」${c.tideCounters ?? 0} 点`)
                .join('、')}）`,
              'effect',
            );
          } else {
            battleLog(b, `${ctx.sourceName}：己方场上没有节目法术，未能添加潮汐指示物`, 'system');
          }
        }
        const own = friendlyUnits(b);
        if (paid > 0 && own.length > 0) {
          for (const u of own) u.atkMod += paid;
          battleLog(b, `${ctx.sourceName}：己方场上所有角色获得 +${paid} 舞台能力`, 'effect');
        }
        break;
      }
      default:
        break;
    }
  }
  return isOver(b) ? 'over' : 'done';
}

function executeEffects(
  run: TourRunState,
  b: TourBattleState,
  effects: TourEffect[],
  ctx: EffectCtx,
  keyPrefix: string,
  startIndex = 0,
): void {
  for (let i = startIndex; i < effects.length; i += 1) {
    if (isOver(b)) return;
    const eff = effects[i];
    if (eff.trigger !== ctx.trigger) continue;
    if (eff.cond && !checkCond(run, b, ctx, eff.cond)) continue;
    if (eff.oncePerTurn) {
      const key = `${keyPrefix}:${i}`;
      if (b.usedOnce.includes(key)) continue;
      b.usedOnce.push(key);
    }
    const r = runOps(run, b, eff.ops, ctx);
    if (r === 'pending') {
      b.resume = {
        effects,
        keyPrefix,
        nextIndex: i + 1,
        sourceName: ctx.sourceName,
        sourceUid: ctx.sourceUid,
        selfUnitUid: ctx.selfUnit?.uid,
        trigger: ctx.trigger,
      };
      return;
    }
    if (r === 'over') return;
  }
}

function resumeEffects(run: TourRunState, b: TourBattleState): void {
  const r = b.resume;
  if (!r || isOver(b)) return;
  b.resume = null;
  const selfUnit = r.selfUnitUid ? findUnit(b, r.selfUnitUid)?.unit : undefined;
  const ctx: EffectCtx = { sourceName: r.sourceName, sourceUid: r.sourceUid, selfUnit, trigger: r.trigger };
  executeEffects(run, b, r.effects, ctx, r.keyPrefix, r.nextIndex);
}

/** 扫描己方场上所有来源（角色 / 节目 / 场地）的指定触发效果 */
function scanEffects(run: TourRunState, b: TourBattleState, trigger: TourTrigger, eventUnit?: TourUnit): void {
  if (isOver(b)) return;
  const runSource = (sourceUid: string, sourceName: string, effects: TourEffect[], selfUnit?: TourUnit) => {
    executeEffects(run, b, effects, { sourceName, sourceUid, selfUnit, trigger }, `${sourceUid}:${trigger}`);
  };
  for (const u of friendlyUnits(b)) {
    const v = tourVariant(u.cardId, u.upgraded);
    if (!v) continue;
    const self = trigger === 'endTurn' || trigger === 'turnStart' ? u : eventUnit;
    runSource(u.uid, `「${u.name}」`, v.effects, self);
    if (isOver(b) || b.pending || b.resume) return;
  }
  for (const p of b.programs) {
    if (!p) continue;
    const v = tourVariant(p.cardId, p.upgraded);
    if (!v) continue;
    runSource(p.uid, `节目「${cardName(p.cardId)}」`, v.effects, eventUnit);
    if (isOver(b) || b.pending || b.resume) return;
  }
  if (b.field) {
    const v = tourVariant(b.field.cardId, b.field.upgraded);
    if (v) runSource(b.field.uid, `场地「${cardName(b.field.cardId)}」`, v.effects, eventUnit);
  }
}

/** 攻击时触发：攻击者自身 attack 效果 + 节目 / 场地的 attack、hasteAttack 效果（selfUnit 恒为攻击者） */
function runAttackTriggers(run: TourRunState, b: TourBattleState, attacker: TourUnit): void {
  const own = tourVariant(attacker.cardId, attacker.upgraded);
  if (own) {
    executeEffects(
      run,
      b,
      own.effects,
      { sourceName: `「${attacker.name}」`, sourceUid: attacker.uid, selfUnit: attacker, trigger: 'attack' },
      `${attacker.uid}:attack`,
    );
  }
  if (isOver(b)) return;
  const runSource = (sourceUid: string, sourceName: string, effects: TourEffect[], trigger: TourTrigger) => {
    executeEffects(run, b, effects, { sourceName, sourceUid, selfUnit: attacker, trigger }, `${sourceUid}:${trigger}`);
  };
  for (const p of b.programs) {
    if (!p) continue;
    const v = tourVariant(p.cardId, p.upgraded);
    if (v) runSource(p.uid, `节目「${cardName(p.cardId)}」`, v.effects, 'attack');
  }
  if (b.field) {
    const v = tourVariant(b.field.cardId, b.field.upgraded);
    if (v) {
      runSource(b.field.uid, `场地「${cardName(b.field.cardId)}」`, v.effects, 'attack');
      if (attacker.keywords.includes('haste')) {
        runSource(b.field.uid, `场地「${cardName(b.field.cardId)}」`, v.effects, 'hasteAttack');
      }
    }
  }
}

// ───────────────────────── 敌方意图 ─────────────────────────

function intentListOf(state: TourEnemyState): TourIntent[] {
  const def = ENEMIES[state.id];
  if (!def) return [];
  if (state.phase === 2 && def.encoreIntents && def.encoreIntents.length > 0) return def.encoreIntents;
  return def.intents;
}

function baseIntent(_run: TourRunState, b: TourBattleState): TourIntent {
  const list = intentListOf(b.enemy);
  if (list.length === 0) {
    return { id: 'none', kind: 'interfere', text: '什么也没有发生' };
  }
  return list[b.enemy.intentIndex % list.length];
}

export interface ScaledIntent {
  kind: TourIntentKind;
  pressure: number;
  hits: number;
  effects: TourEnemyEffect[];
  basePressure: number;
  poiseBonus: number;
  weakened: boolean;
  enhanced: boolean;
  text: string;
  detail: string;
}

const ACCIDENT_DEST_LABEL: Record<'hand' | 'discard' | 'draw', string> = {
  hand: '加入手牌',
  discard: '塞入弃牌堆',
  draw: '洗入牌库顶',
};

export function effectSummary(effects: TourEnemyEffect[]): string {
  const parts: string[] = [];
  for (const e of effects) {
    switch (e.k) {
      case 'addAccident':
        parts.push(`将 ${e.n} 张「${cardName(e.accident)}」${ACCIDENT_DEST_LABEL[e.to ?? 'hand']}`);
        break;
      case 'addAccidentRandom':
        parts.push(`将 ${e.n} 张随机事故牌${ACCIDENT_DEST_LABEL[e.to ?? 'hand']}`);
        break;
      case 'gainPoise':
        parts.push(`获得 ${e.n} 层气势`);
        break;
      case 'healSelf':
        parts.push(`回复 ${e.n} 点声势`);
        break;
      case 'loseAura':
        parts.push(`你失去 ${e.n} 点气场`);
        break;
      case 'weakenAllyAtk':
        parts.push(`你所有角色舞台能力与舞台经验 -${e.n}（本场战斗）`);
        break;
      case 'disableRandomUnit':
        parts.push('随机休止你 1 个角色');
        break;
      case 'destroyProgramRandom':
        parts.push('破坏你随机 1 个节目');
        break;
    }
  }
  return parts.join('；');
}

function scaleIntent(run: TourRunState, b: TourBattleState, intent: TourIntent): ScaledIntent {
  const e = b.enemy;
  const mods = difficultyMods(run.difficulty);
  const enhanced = mods.bossEnhanced && e.kind === 'boss';
  let basePressure = intent.pressure ?? 0;
  if (enhanced && basePressure > 0) basePressure += 500;
  const hits = intent.pressure ? (intent.hits ?? 1) : 0;
  const poiseBonus = basePressure > 0 ? e.poise * 500 : 0;
  const raw = basePressure + poiseBonus;
  const weakened = raw > 0 && e.weakLayers > 0;
  const pressure = weakened ? Math.round(raw * 0.75) : raw;
  let effects: TourEnemyEffect[] = (intent.effects ?? []).map((x) => ({ ...x }));
  if (enhanced) {
    effects = effects.map((x) =>
      x.k === 'addAccident' || x.k === 'addAccidentRandom' ? { ...x, n: x.n + 1 } : x,
    );
  }
  const parts: string[] = [];
  if (pressure > 0) parts.push(`压力 ${pressure}${hits > 1 ? ` × ${hits}` : ''}`);
  if (effects.length > 0) parts.push(effectSummary(effects));
  const text = parts.length > 0 ? parts.join(' + ') : intent.text;
  const detail = pressure > 0
    ? `基础 ${basePressure}${poiseBonus > 0 ? ` + 气势 ${e.poise}×500` : ''}${weakened ? '；虚弱 -25%' : ''}${enhanced ? '；难度 5 强化 +500' : ''}`
    : intent.text;
  return {
    kind: intent.kind,
    pressure,
    hits,
    effects,
    basePressure,
    poiseBonus,
    weakened,
    enhanced,
    text,
    detail,
  };
}

export interface IntentView {
  kind: TourIntentKind;
  kindLabel: string;
  text: string;
  detail: string;
  pressure: number;
  hits: number;
  totalPressure: number;
  weakened: boolean;
  enhanced: boolean;
  effects: TourEnemyEffect[];
}

export function getIntentView(run: TourRunState, b: TourBattleState): IntentView {
  const intent = baseIntent(run, b);
  const s = scaleIntent(run, b, intent);
  return {
    kind: s.kind,
    kindLabel: intentKindLabel(s.kind),
    text: s.text,
    detail: s.detail,
    pressure: s.pressure,
    hits: s.hits,
    totalPressure: s.pressure * s.hits,
    weakened: s.weakened,
    enhanced: s.enhanced,
    effects: s.effects,
  };
}

/** 将事故牌按指定去向投放：手牌 / 弃牌堆 / 牌库顶 */
function putAccident(run: TourRunState, b: TourBattleState, cardId: string, to: 'hand' | 'discard' | 'draw'): void {
  const card: TourCardInstance = { uid: `x${run.uidSeq++}`, cardId, upgraded: false };
  if (to === 'discard') b.discard.push(card);
  else if (to === 'draw') b.deck.unshift(card);
  else addCardToHand(b, card);
}

function applyEnemyEffects(run: TourRunState, b: TourBattleState, effects: TourEnemyEffect[]): void {
  for (const eff of effects) {
    if (isOver(b)) return;
    switch (eff.k) {
      case 'addAccident': {
        const to = eff.to ?? 'hand';
        for (let i = 0; i < eff.n; i += 1) putAccident(run, b, eff.accident, to);
        battleLog(b, `干扰：将 ${eff.n} 张「${cardName(eff.accident)}」${ACCIDENT_DEST_LABEL[to]}`, 'effect');
        break;
      }
      case 'addAccidentRandom': {
        const to = eff.to ?? 'hand';
        const pool = ACCIDENT_IDS;
        if (pool.length === 0) break;
        const names: string[] = [];
        for (let i = 0; i < eff.n; i += 1) {
          const id = pool[tourInt(run, pool.length)];
          putAccident(run, b, id, to);
          names.push(cardName(id));
        }
        battleLog(b, `干扰：将 ${eff.n} 张随机事故牌（${names.join('、')}）${ACCIDENT_DEST_LABEL[to]}`, 'effect');
        break;
      }
      case 'loseAura':
        loseAuraRaw(run, b, eff.n, '敌方干扰');
        break;
      case 'weakenAllyAtk':
        b.allyAtkPenalty = (b.allyAtkPenalty ?? 0) + eff.n;
        battleLog(b, `干扰：你所有角色的舞台能力与舞台经验 -${eff.n}（本场战斗累计 -${b.allyAtkPenalty}）`, 'effect');
        break;
      case 'gainPoise':
        b.enemy.poise += eff.n;
        battleLog(b, `蓄势：敌方获得 ${eff.n} 层气势（当前 ${b.enemy.poise} 层，此后每次压力 +${b.enemy.poise * 500}）`, 'effect');
        break;
      case 'healSelf': {
        const before = b.enemy.momentum;
        b.enemy.momentum = Math.min(b.enemy.maxMomentum, before + eff.n);
        battleLog(b, `敌方回复 ${b.enemy.momentum - before} 点声势（${before} → ${b.enemy.momentum}）`, 'effect');
        break;
      }
      case 'disableRandomUnit': {
        const units = friendlyUnits(b);
        if (units.length === 0) break;
        const target = units[tourInt(run, units.length)];
        putUnitToRest(run, b, target);
        battleLog(b, `干扰：「${target.name}」被休止（直到你的下回合开始，不能攻击与切换表示）`, 'effect');
        break;
      }
      case 'destroyProgramRandom': {
        const idxs: number[] = [];
        b.programs.forEach((p, i) => {
          if (p) idxs.push(i);
        });
        if (idxs.length === 0) break;
        const slot = idxs[tourInt(run, idxs.length)];
        const card = b.programs[slot]!;
        b.programs[slot] = null;
        b.discard.push(card);
        battleLog(b, `干扰：节目「${cardName(card.cardId)}」被破坏，进入弃牌堆`, 'effect');
        break;
      }
      default:
        break;
    }
  }
}

// ───────────────────────── 战斗创建 ─────────────────────────

export function createTourBattle(
  run: TourRunState,
  enemyId: string,
  nodeKind: 'performance' | 'elite' | 'boss',
): TourBattleState {
  const def = ENEMIES[enemyId];
  if (!def) throw new Error(`未知敌人：${enemyId}`);
  const mods = difficultyMods(run.difficulty);
  const mult =
    mods.momentumMult *
    (run.plans.includes('plan_variety') ? 1.1 : 1) *
    (run.plans.includes('plan_home_field') ? 1.08 : 1);
  const momentum = Math.max(1, Math.round(def.momentum * mult));
  const enemy: TourEnemyState = {
    id: def.id,
    name: def.name,
    title: def.title,
    kind: def.kind,
    act: def.act,
    icon: def.icon,
    color: def.color,
    maxMomentum: momentum,
    momentum,
    poise: 0,
    breakLayers: 0,
    weakLayers: 0,
    intentIndex: 0,
    phase: 1,
    encoreTriggered: false,
  };
  const b: TourBattleState = {
    enemy,
    turn: 0,
    stage: 'mulligan',
    winner: null,
    units: Array.from({ length: FIELD_UNIT_SLOTS }, () => null),
    programs: Array.from({ length: TOUR_PROGRAM_SLOTS }, () => null),
    field: null,
    hand: [],
    deck: run.deck.map((c) => ({ uid: c.uid, cardId: c.cardId, upgraded: c.upgraded })),
    discard: [],
    backstage: [],
    banished: [],
    fogPlayer: 0,
    fogEnemy: 0,
    goodMood: 0,
    allyAtkPenalty: 0,
    summonsLeft: 1,
    extraSummonsLeft: 0,
    extraSummonsUsed: 0,
    summonedThisTurn: false,
    heroSkillUsed: false,
    fatigue: 0,
    pending: null,
    enemyAction: null,
    resume: null,
    usedOnce: [],
    flags: {
      luckyClipUsed: false,
      towelUsed: false,
      notesUsed: false,
      attackDeclarationsThisTurn: 0,
      snowBroochUses: 0,
      redFlowerMarkUsed: false,
      redFlowerCounterUsed: false,
    },
    log: [],
    nextUid: 1,
    nextLogId: 1,
    nodeKind,
  };
  tourShuffle(run, b.deck);
  battleLog(b, `── 巡演演出开始：${def.name}（声势 ${momentum}）──`, 'turn');
  battleLog(b, def.intro, 'system');

  // 起手 4 张（星光胸针 / 综艺曝光可各 +1）
  let handN = 4;
  if (run.items.includes('item_heart_bento')) handN += 1;
  if (run.items.includes('item_starlight_pin')) handN += 1;
  if (run.plans.includes('plan_variety')) handN += 1;
  for (let i = 0; i < handN; i += 1) drawOne(run, b);

  // 战斗开始时效果：道具 → 属性 → 企划案
  if (run.items.includes('item_noise_earphone')) {
    enemy.weakLayers += 1;
    battleLog(b, '道具「降噪耳返」：敌方获得 1 层虚弱', 'effect');
  }
  if (run.items.includes('item_colored_balls')) {
    enemy.breakLayers += 2;
    battleLog(b, '道具「彩球」：敌方获得 2 层破防', 'effect');
  }
  if (run.items.includes('item_stick_box')) {
    const card: TourCardInstance = { uid: `x${run.uidSeq++}`, cardId: 'special_stick', upgraded: false };
    addCardToHand(b, card);
    battleLog(b, '道具「雷光应援箱」：将 1 张「荧光棒」加入手牌', 'effect');
  }
  if (run.plans.includes('plan_traffic')) gainMood(run, b, 1, '企划案「流量优先」');
  if (run.items.includes('item_heart_bento')) gainMood(run, b, 1, '道具「心形便当盒」');

  battleLog(b, '战斗开始调度：选择任意张手牌洗回并重抽等量（每场战斗 1 次，0 张 = 跳过）', 'system');
  return b;
}

// ───────────────────────── 查询：可行动 / 校验 ─────────────────────────

function playerActionError(b: TourBattleState): string | null {
  if (b.stage === 'ended') return '演出已经结束';
  if (b.stage === 'mulligan') return '请先完成战斗开始调度';
  if (b.stage === 'enemy') return '敌方行动中，请先选择迎击角色';
  if (b.pending) return '请先完成当前效果的选择';
  return null;
}

export function getTourSummonError(
  run: TourRunState,
  b: TourBattleState,
  handUid: string,
  slot?: number,
  position?: Position,
  relayUids: string[] = [],
  relayCheerSubs = 0,
): string | null {
  const base = playerActionError(b);
  if (base) return base;
  const card = b.hand.find((c) => c.uid === handUid);
  if (!card) return '手牌中没有这张卡';
  const info = tourCardInfo(card.cardId);
  if (!info || info.type !== 'character') return '只能常规登场角色卡';
  if (b.summonsLeft <= 0) return '本回合的常规登场次数已经用完了';
  if (position !== undefined && position !== 'attack' && position !== 'defense') return '请选择表示形式';
  const relay = info.relay ?? 0;
  const canCheerSub = !!info.relayCheerSubstitute;
  if (!Number.isInteger(relayCheerSubs) || relayCheerSubs < 0) return '无效的喝彩素材数量';
  if (relayCheerSubs > 0 && !canCheerSub) return '这张卡不能用喝彩标记或喝彩指示物代替交接';
  if (relayCheerSubs > relay) return `最多只能用喝彩素材代替 ${relay} 份交接素材`;
  const units = friendlyUnits(b);
  const uniqueRelay = Array.from(new Set(relayUids));
  if (uniqueRelay.length !== relayUids.length) return '交接对象不能重复';
  if (slot === undefined) {
    if (canCheerSub && relay > 0) {
      const maxSubs = Math.min(relay, Math.floor(cheerTokensOf(b) / 2));
      if (units.length + maxSubs < relay) {
        return `「${info.name}」需要合计 ${relay} 份交接素材，当前角色 ${units.length} 名、可用喝彩素材最多代替 ${maxSubs} 份`;
      }
    } else if (relay > 0 && units.length < relay) {
      return `「${info.name}」需要交接 ${relay} 名角色，但场上只有 ${units.length} 名`;
    }
    if (relay === 0 && units.length >= FIELD_UNIT_SLOTS) return '角色位已满，无法常规登场';
  } else {
    if (relayUids.length + relayCheerSubs !== relay) {
      if (canCheerSub && relay > 0) {
        return `「${info.name}」需要合计 ${relay} 份交接素材（角色 + 喝彩素材），当前 ${relayUids.length + relayCheerSubs} 份`;
      }
      return relay === 0 ? '这张卡不需要交接' : `这张卡需要交接 ${relay} 名角色`;
    }
    for (const uid of relayUids) {
      const loc = findUnit(b, uid);
      if (!loc) return '交接对象必须是自己的场上角色';
    }
    if (relayCheerSubs > 0) {
      const need = relayCheerSubs * 2;
      const tokens = cheerTokensOf(b);
      if (tokens < need) {
        return `喝彩标记与喝彩指示物不足（每份交接素材需要 2 枚，当前 ${tokens} 枚）`;
      }
    }
    if (!Number.isInteger(slot) || slot < 0 || slot >= FIELD_UNIT_SLOTS) return '无效的角色位';
    const slotUnit = b.units[slot];
    if (slotUnit && !uniqueRelay.includes(slotUnit.uid)) {
      return '目标角色位已被占用（可将其选为交接对象，或选择空位）';
    }
  }
  const cost = cardCost(card);
  if (cost > 0 && run.aura <= cost) return `气场不足（需要多于 ${cost} 点才能支付）`;
  return null;
}

function cardCost(card: TourCardInstance): number {
  const v = tourVariant(card.cardId, card.upgraded);
  if (!v) return 0;
  let cost = 0;
  for (const eff of v.effects) {
    if (eff.trigger !== 'play') continue;
    for (const op of eff.ops) if (op.k === 'lose') cost += op.n;
  }
  return cost;
}

function instantUsable(_run: TourRunState, b: TourBattleState, card: TourCardInstance): string | null {
  const units = friendlyUnits(b);
  const emptySlot = b.units.some((u) => u === null);
  const id = card.cardId;
  const needAlly = ['yellow_rhythm', 'ritsu_double_encore', 'yellow_encore_beat', 'white_universal_cheer', 'white_encore_call', 'white_stage_rig', 'rinne_no_homework'];
  if (needAlly.includes(id) && units.length === 0) return '没有友方角色';
  if (id === 'neutral_wake_up') {
    const ok = units.some(
      (u) =>
        !isResting(b, u) &&
        b.deck.some((c) => {
          const info = tourCardInfo(c.cardId);
          return !!info && info.type === 'character' && info.color === u.color;
        }),
    );
    return ok ? null : '没有可休止且卡组中有同色角色卡的友方角色';
  }
  if (id === 'neutral_agency_leisure') {
    const ok = b.deck.some((c) => {
      const info = tourCardInfo(c.cardId);
      return !!info && info.type === 'character' && UNSETTLED_WEATHER_MEMBERS.some((n) => info.name.replace(/\s+/g, '').includes(n));
    });
    return ok ? null : '卡组中没有名字带有神宫寺其方 / 天隙凛音 / 和泉渚 的角色卡';
  }
  if (id === 'nagisa_thanks_day') {
    const ok = b.deck.some((c) => {
      const info = tourCardInfo(c.cardId);
      return !!info && info.type === 'character' && info.name.replace(/\s+/g, '').includes('和泉渚');
    });
    return ok ? null : '卡组中没有名字带有「和泉渚」的角色卡';
  }
  if (id === 'nagisa_confluence') {
    const ok = b.deck.some((c) => {
      const info = tourCardInfo(c.cardId);
      const text = CARD_MAP[c.cardId]?.text ?? '';
      return (
        !!info &&
        info.type !== 'character' &&
        info.type !== 'accident' &&
        (text.includes('喝彩标记') || text.includes('喝彩指示物'))
      );
    });
    return ok ? null : '卡组中没有记述有「喝彩标记」或「喝彩指示物」的法术卡';
  }
  if (id === 'nagisa_gentle_meeting') {
    return b.programs.some((p) => p !== null) ? null : '自己场上没有节目法术';
  }
  if (id === 'neutral_camp_breakfast') {
    const zones = [...b.deck, ...b.backstage];
    const hasChar = zones.some((c) => tourCardInfo(c.cardId)?.type === 'character');
    const hasSpell = zones.some((c) => {
      const ci = tourCardInfo(c.cardId);
      return !!ci && ci.type !== 'character' && ci.type !== 'accident';
    });
    return hasChar && hasSpell ? null : '卡组与后台没有同时存在角色卡和法术卡';
  }
  if (id === 'neutral_care') {
    return units.some((u) => !isResting(b, u)) ? null : '没有不处于休止状态的友方角色';
  }
  if (id === 'neutral_holiday_rain') {
    return b.programs.some((p) => p !== null) || b.field !== null ? null : '自己场上没有法术卡';
  }
  switch (id) {
    case 'yellow_stick_sea':
    case 'ritsu_wave':
      return emptySlot ? null : '角色位已满，无法召唤荧光棒';
    case 'white_temp_sub':
      return emptySlot ? null : '角色位已满，无法召唤替补';
    case 'purple_twin_stand_in':
      if (units.length === 0) return '没有友方角色';
      return emptySlot ? null : '角色位已满，无法召唤替身';
    case 'purple_encore_song':
      return b.backstage.some((c) => tourCardInfo(c.cardId)?.type === 'character') ? null : '后台没有角色卡';
    case 'purple_curtain_swap':
      return units.length > 0 ? null : '没有可以送入后台的友方角色';
    case 'akari_sweet_encore':
      return units.some((u) => u.marks >= 2) ? null : '没有带 2 枚喝彩标记的友方角色';
    case 'red_cute_declaration':
      return units.some((u) => u.marks < maxMarksOf(u.cardId)) ? null : '没有可以放置喝彩标记的友方角色';
    case 'neutral_clear_tea':
      return units.some((u) => isResting(b, u)) ? null : '没有处于休止状态的友方角色';
    default:
      return null;
  }
}

export function getTourSpellError(
  run: TourRunState,
  b: TourBattleState,
  handUid: string,
  slot?: number,
): string | null {
  const base = playerActionError(b);
  if (base) return base;
  const card = b.hand.find((c) => c.uid === handUid);
  if (!card) return '手牌中没有这张卡';
  const info = tourCardInfo(card.cardId);
  if (!info) return '未知卡牌';
  if (info.type === 'character') return '角色卡需要通过登场使用';
  if (info.type === 'accident') {
    if (!info.accidentRule?.playable) return '事故牌无法打出';
    return null;
  }
  if (info.type === 'program') {
    if (slot === undefined) {
      return b.programs.some((s) => s === null)
      ? null
      : `法术位已满（${TOUR_PROGRAM_SLOTS} 格），无法施放节目`;
    }
    if (!Number.isInteger(slot) || slot < 0 || slot >= TOUR_PROGRAM_SLOTS) return '无效的法术位';
    if (b.programs[slot] !== null) return '该法术位已经被占用';
    return null;
  }
  if (info.type === 'field') return null;
  const cost = cardCost(card);
  if (cost > 0 && run.aura <= cost) return `气场不足（需要多于 ${cost} 点才能支付）`;
  if (card.cardId === 'mio_desire') {
    const ok = b.deck.some((c) => {
      const target = tourCardInfo(c.cardId);
      return !!target && target.type === 'instant' && c.cardId !== 'mio_desire';
    });
    return ok ? null : '卡组中没有「渴求」以外的即兴法术卡';
  }
  return instantUsable(run, b, card);
}

export function getTourChangePositionError(run: TourRunState, b: TourBattleState, unitUid: string): string | null {
  void run;
  const base = playerActionError(b);
  if (base) return base;
  const loc = findUnit(b, unitUid);
  if (!loc) return '找不到该角色';
  const unit = loc.unit;
  if (unit.fixedPosition) return '衍生角色不能切换表示形式';
  if (isResting(b, unit)) return `「${unit.name}」处于休止，不能切换表示形式`;
  if (unit.attacksUsed > 0) return `「${unit.name}」本回合已攻击过，不能切换表示形式`;
  if (unit.positionChanged) return `「${unit.name}」本回合已经切换过表示形式`;
  return null;
}

export function getTourAttackError(run: TourRunState, b: TourBattleState, unitUid: string): string | null {
  void run;
  const base = playerActionError(b);
  if (base) return base;
  const loc = findUnit(b, unitUid);
  if (!loc) return '找不到该角色';
  const unit = loc.unit;
  if (unit.position !== 'attack') return `「${unit.name}」是守备表示，不能攻击`;
  if (isResting(b, unit)) return `「${unit.name}」处于休止，不能攻击`;
  if (unit.attacksUsed >= 1 + unit.extraAttacks) return `「${unit.name}」本回合已没有可攻击次数`;
  return null;
}

export function getTourHeroSkillError(run: TourRunState, b: TourBattleState): string | null {
  const base = playerActionError(b);
  if (base) return base;
  const hero = HERO_MAP[run.heroId];
  if (hero?.passiveSkill) return `「${hero.skillName}」是被动技能，会在你的回合结束时自动发动`;
  if (b.heroSkillUsed) return '本回合的英雄技能已经使用过了';
  switch (run.heroId) {
    case 'hero_nagisa':
      return friendlyUnits(b).some((u) => u.marks >= 1) ? null : '没有带喝彩标记的友方角色';
    case 'hero_mio':
      return b.deck.length + b.discard.length > 0 || b.hand.length > 0
        ? null
        : '牌库、弃牌堆与手牌均为空，无法发动「月下低语」';
    case 'hero_kihou':
      return null;
    case 'hero_akane':
      return friendlyUnits(b).length > 0 ? null : '没有友方角色';
    default:
      return '未知英雄技能';
  }
}

export function getTourEndTurnError(run: TourRunState, b: TourBattleState): string | null {
  void run;
  return playerActionError(b);
}

export function getTourInterceptCandidates(b: TourBattleState): string[] {
  return b.pending?.kind === 'intercept' ? b.pending.candidates : [];
}

/** 预览：若由该角色迎击当前压力会怎样（供 UI 提示） */
export function previewIntercept(run: TourRunState, b: TourBattleState, unitUid: string): string {
  const loc = findUnit(b, unitUid);
  const pressure = b.pending?.kind === 'intercept' ? b.pending.pressure : 0;
  if (!loc || !pressure) return '';
  const unit = loc.unit;
  if (unit.position === 'defense') {
    const d = defOf(run, b, unit);
    return pressure > d ? `破坏（${pressure} > 舞台经验 ${d}），气场不受伤害` : `挡下（${pressure} ≤ 舞台经验 ${d}），无事发生`;
  }
  const a = atkOf(run, b, unit);
  return pressure > a
    ? `破坏（${pressure} > 舞台能力 ${a}），差值 ${pressure - a} 扣除气场`
    : `弹开（${pressure} ≤ 舞台能力 ${a}），无事发生`;
}

// ───────────────────────── 回合流程 ─────────────────────────

function startPlayerTurn(run: TourRunState, b: TourBattleState): void {
  if (isOver(b)) return;
  b.turn += 1;
  b.stage = 'player';
  b.summonsLeft = 1;
  b.extraSummonsLeft = 0;
  b.extraSummonsUsed = 0;
  b.instantCopyQueue = [];
  b.summonedThisTurn = false;
  b.heroSkillUsed = false;
  b.usedOnce = [];
  b.flags.attackDeclarationsThisTurn = 0;
  for (const u of friendlyUnits(b)) {
    u.attacksUsed = 0;
    u.extraAttacks = 0;
    u.positionChanged = false;
    u.tempAtk = 0;
    u.tempDef = 0;
  }
  battleLog(b, `── 第 ${b.turn} 回合 · 你的回合 ──`, 'turn');
  if (b.turn === 1 && run.plans.includes('plan_fast_start')) {
    b.summonsLeft += 1;
    battleLog(b, '企划案「速攻开场」：第 1 回合可额外进行 1 次常规登场', 'effect');
  }
  // 第 1 回合：起手 4 张后再抽 1 张（共 5 张）；之后每回合结束弃掉全部手牌，回合开始抽 5 张
  const drawCount = b.turn === 1 ? 1 : 5;
  tourDrawCards(run, b, drawCount);
  if (drawCount > 1 && !isOver(b)) battleLog(b, `回合开始：抽 ${drawCount} 张牌`, 'system');
  if (isOver(b)) return;
  // 持续：己方回合开始后计数 -1（归零者本回合仍在场，于回合结束阶段结束后破坏）
  tickDurations(b);
  // 潮汐指示物：每个持有潮汐指示物的节目法术为其持有者恢复「计数 × 100」点气场
  healTideCountersTour(run, b);
  if (isOver(b)) return;
  if (b.turn === 3 && run.items.includes('item_hourglass')) {
    battleLog(b, '道具「节拍沙漏」：第 3 回合开始时抽 2 张牌并获得 1 层高扬', 'effect');
    tourDrawCards(run, b, 2);
    if (!isOver(b)) gainMood(run, b, 1, '道具「节拍沙漏」');
  }
  scanEffects(run, b, 'turnStart', undefined);
}

/** 潮汐指示物：己方回合开始时逐张节目法术恢复气场；「月浪-月城澪」因实际恢复值获得等量舞台能力 / 舞台经验 */
function healTideCountersTour(run: TourRunState, b: TourBattleState): void {
  for (const prog of b.programs) {
    if (!prog || isOver(b)) continue;
    const count = prog.tideCounters ?? 0;
    if (count <= 0) continue;
    const before = run.aura;
    healAuraFlat(run, b, count * 100, `节目「${cardName(prog.cardId)}」的潮汐指示物`);
    const gained = run.aura - before;
    if (gained > 0) triggerMoonWaveTideGainTour(run, b, gained);
  }
}

function triggerMoonWaveTideGainTour(run: TourRunState, b: TourBattleState, gained: number): void {
  if (gained <= 0 || isOver(b)) return;
  for (const u of friendlyUnits(b)) {
    if (u.cardId !== 'mio_moon_wave') continue;
    u.atkMod += gained;
    u.defMod += gained;
    battleLog(
      b,
      `「${u.name}」：潮汐指示物为己方回复 ${gained} 点气场，获得 +${gained}/+${gained}（当前 ${atkOf(run, b, u)}/${defOf(run, b, u)}）`,
      'effect',
    );
  }
}

/** 发现（「湖中仙女-月城澪」）：从任意蓝色法术池随机展示最多 3 张基础面卡牌，选择 1 张加入手牌 */
function openDiscoverBlueSpellTour(run: TourRunState, b: TourBattleState, sourceName: string): OpsResult {
  const pool = discoverBlueSpellPool().map((c) => c.id);
  if (pool.length === 0) {
    battleLog(b, `${sourceName}：没有可发现的蓝色法术卡`, 'system');
    return 'done';
  }
  const picks: string[] = [];
  while (picks.length < 3 && pool.length > 0) {
    const idx = tourInt(run, pool.length);
    picks.push(pool.splice(idx, 1)[0]);
  }
  b.pending = {
    kind: 'discover',
    prompt: `${sourceName}：发现 1 张任意蓝色法术卡（三选一）`,
    candidates: picks,
    sourceName,
    pool: 'blueSpell',
  };
  return 'pending';
}

/** 「深海鱼宫-月城澪」：本回合下次使用即兴法术时，支付队列指定气场并将其 1 张复制加入手牌 */
function triggerInstantCopyQueueTour(run: TourRunState, b: TourBattleState, castCard: TourCardInstance): void {
  if (isOver(b)) return;
  const queue = b.instantCopyQueue ?? [];
  if (queue.length === 0) return;
  const cost = queue[0];
  b.instantCopyQueue = queue.slice(1);
  const nm = tourCardInfo(castCard.cardId)?.name ?? '法术';
  if (run.aura <= cost) {
    battleLog(b, `「深海鱼宫-月城澪」：气场不足（需要多于 ${cost} 点才能支付），未能复制「${nm}」`, 'system');
    return;
  }
  loseAuraRaw(run, b, cost, `「深海鱼宫-月城澪」支付 ${cost} 点气场`);
  if (isOver(b)) return;
  const copy: TourCardInstance = { uid: `c${b.nextUid++}`, cardId: castCard.cardId, upgraded: castCard.upgraded };
  addCardToHand(b, copy);
  battleLog(b, `「深海鱼宫-月城澪」：支付 ${cost} 点气场，将「${nm}」的 1 张复制加入手牌`, 'effect');
}

/** 法术关键词「持续」：己方回合开始时计数 -1 */
function tickDurations(b: TourBattleState): void {
  for (const p of b.programs) {
    if (!p || p.duration === undefined) continue;
    p.duration = Math.max(0, p.duration - 1);
    battleLog(b, `节目「${cardName(p.cardId)}」的持续计数减为 ${p.duration}`, 'system');
  }
  if (b.field && b.field.duration !== undefined) {
    b.field.duration = Math.max(0, b.field.duration - 1);
    battleLog(b, `场地「${cardName(b.field.cardId)}」的持续计数减为 ${b.field.duration}`, 'system');
  }
}

/** 法术关键词「持续」：计数归零的法术在本回合结束阶段（含回合结束时效果）结束后破坏并进入弃牌堆 */
function destroyExpiredDurations(b: TourBattleState): void {
  if (isOver(b)) return;
  for (let i = 0; i < b.programs.length; i += 1) {
    const p = b.programs[i];
    if (!p || p.duration === undefined || p.duration > 0) continue;
    b.programs[i] = null;
    b.discard.push(p);
    battleLog(b, `节目「${cardName(p.cardId)}」的持续计数归零，破坏并进入弃牌堆`, 'effect');
  }
  if (b.field && b.field.duration !== undefined && b.field.duration <= 0) {
    const f = b.field;
    b.field = null;
    b.discard.push(f);
    battleLog(b, `场地「${cardName(f.cardId)}」的持续计数归零，破坏并进入弃牌堆`, 'effect');
  }
}

function handleMulligan(run: TourRunState, b: TourBattleState, cardUids: string[]): string | null {
  if (b.stage !== 'mulligan') return '当前不在战斗开始调度阶段';
  const unique = Array.from(new Set(cardUids));
  if (unique.length !== cardUids.length) return '调度选择中存在重复卡牌';
  const handIds = new Set(b.hand.map((c) => c.uid));
  for (const uid of unique) {
    if (!handIds.has(uid)) return '选择的手牌无效';
  }
  if (unique.length > 0) {
    const chosen = new Set(unique);
    const returned = b.hand.filter((c) => chosen.has(c.uid));
    b.hand = b.hand.filter((c) => !chosen.has(c.uid));
    b.deck.push(...returned);
    tourShuffle(run, b.deck);
    for (let i = 0; i < returned.length; i += 1) drawOne(run, b);
    battleLog(b, `战斗开始调度：将 ${returned.length} 张手牌洗回牌库并重抽`, 'system');
  } else {
    battleLog(b, '战斗开始调度：跳过', 'system');
  }
  if (isOver(b)) return null;
  startPlayerTurn(run, b);
  if (!isOver(b) && !b.pending && run.items.includes('item_video_tape')) {
    const candidates = pickDiscoverCandidates(run, heroSpellCandidates(run, 'spell'), 3);
    if (candidates.length > 0) {
      b.pending = {
        kind: 'discover',
        prompt: '道具「训练用录像带」：从自身可构筑范围发现 1 张法术卡（三选一，仅本场战斗使用）',
        candidates,
        sourceName: '道具「训练用录像带」',
        pool: 'heroSpell',
        copies: 1,
      };
    } else {
      battleLog(b, '道具「训练用录像带」：自身可构筑范围内没有法术卡', 'system');
    }
  }
  return null;
}

function handleSummon(run: TourRunState, b: TourBattleState, action: Extract<TourAction, { type: 'SUMMON' }>): string | null {
  const relayUids = action.relayUids ?? [];
  const relayCheerSubs = action.relayCheerSubs ?? 0;
  const err = getTourSummonError(run, b, action.handUid, action.slot, action.position, relayUids, relayCheerSubs);
  if (err) return err;
  const card = b.hand.find((c) => c.uid === action.handUid)!;
  const info = tourCardInfo(card.cardId)!;
  const variant = tourVariant(card.cardId, card.upgraded)!;
  const relay = info.relay ?? 0;

  b.hand = b.hand.filter((c) => c.uid !== card.uid);
  const normalRemaining = b.summonsLeft - (b.extraSummonsLeft ?? 0);
  if (normalRemaining <= 0 && (b.extraSummonsLeft ?? 0) > 0) {
    b.extraSummonsLeft = Math.max(0, (b.extraSummonsLeft ?? 0) - 1);
    b.extraSummonsUsed = (b.extraSummonsUsed ?? 0) + 1;
    battleLog(b, `额外登场：本回合已额外登场 ${b.extraSummonsUsed} 次`, 'system');
  }
  b.summonsLeft -= 1;
  b.summonedThisTurn = true;

  if (relayCheerSubs > 0) {
    const used = consumeCheerTokens(b, relayCheerSubs * 2, relayUids);
    battleLog(
      b,
      `交接：以 ${relayCheerSubs * 2} 枚喝彩素材（喝彩标记 ${used.marks} / 喝彩指示物 ${used.counters}）代替 ${relayCheerSubs} 份交接素材`,
      'system',
    );
  }

  for (const ruid of relayUids) {
    const loc = findUnit(b, ruid);
    if (!loc) continue;
    const released = loc.unit;
    b.units[loc.slot] = null;
    if (released.isToken) {
      battleLog(b, `交接：「${released.name}」Token 退场`, 'system');
    } else {
      b.backstage.push({ uid: released.uid, cardId: released.cardId, upgraded: released.upgraded });
      battleLog(b, `交接：「${released.name}」送入后台（非破坏）`, 'system');
    }
  }

  const unit = makeUnitFromInstance(card, action.position, b.turn);
  if (!unit) return '无法创建角色';
  b.units[action.slot] = unit;
  syncCheerBuffs(b);
  battleLog(b, `常规登场「${info.name}」（${positionLabel(unit.position)}，舞台能力 ${atkOf(run, b, unit)} / 舞台经验 ${defOf(run, b, unit)}）`, 'effect');
  if (isResting(b, unit)) grantDreamcatcherBonus(run, b, unit);

  if (run.items.includes('item_support_towel') && !b.flags.towelUsed) {
    b.flags.towelUsed = true;
    battleLog(b, '道具「应援毛巾」：本场战斗第一次常规登场的角色获得 1 枚喝彩标记', 'effect');
    addMark(run, b, unit, 1);
  }
  if (isOver(b) || b.pending) return null;
  if (unit.position === 'defense') {
    scanEffects(run, b, 'defenseEnter', unit);
    if (isOver(b) || b.pending || b.resume) return null;
  }
  if (relay > 0) {
    scanEffects(run, b, 'relay', unit);
    if (isOver(b) || b.pending || b.resume) return null;
  }
  executeEffects(
    run,
    b,
    variant.effects,
    { sourceName: `「${unit.name}」`, sourceUid: unit.uid, selfUnit: unit, trigger: 'play' },
    `${unit.uid}:play`,
  );
  return null;
}

function handleChangePosition(run: TourRunState, b: TourBattleState, action: Extract<TourAction, { type: 'CHANGE_POSITION' }>): string | null {
  const err = getTourChangePositionError(run, b, action.unitUid);
  if (err) return err;
  const unit = findUnit(b, action.unitUid)!.unit;
  unit.position = unit.position === 'attack' ? 'defense' : 'attack';
  unit.positionChanged = true;
  battleLog(b, `将「${unit.name}」切换为${positionLabel(unit.position)}`, 'effect');
  return null;
}

function handleDeclareAttack(run: TourRunState, b: TourBattleState, action: Extract<TourAction, { type: 'DECLARE_ATTACK' }>): string | null {
  const err = getTourAttackError(run, b, action.attackerUid);
  if (err) return err;
  const attacker = findUnit(b, action.attackerUid)!.unit;
  attacker.attacksUsed += 1;

  if (run.items.includes('item_metronome') && b.flags.attackDeclarationsThisTurn === 0) {
    attacker.tempAtk += 500;
    battleLog(b, `道具「节拍器」：本回合首次攻击宣言，「${attacker.name}」本回合舞台能力 +500`, 'effect');
  }
  b.flags.attackDeclarationsThisTurn += 1;

  runAttackTriggers(run, b, attacker);
  if (isOver(b) || b.pending) return null;

  const raw = atkOf(run, b, attacker);
  const final = damageAmount(b, raw);
  const mods: string[] = [];
  if (b.goodMood > 0) mods.push(`高扬 ×${moodMult(b)}`);
  if (b.enemy.breakLayers > 0) mods.push('破防 +50%');
  battleLog(
    b,
    `「${attacker.name}」攻击（舞台能力 ${raw}${mods.length > 0 ? `，${mods.join('，')}` : ''}），造成 ${final} 点伤害`,
    'battle',
  );
  const actual = Math.min(final, b.enemy.momentum);
  damageEnemyFinal(run, b, final, `「${attacker.name}」的攻击`);
  // 迷人：攻击伤害打到敌方声势后，为己方回复等量气场（即使本次攻击终结演出也照常回复）
  if (attacker.keywords.includes('charm') && actual > 0) {
    const beforeAura = run.aura;
    run.aura = Math.min(run.maxAura, beforeAura + actual);
    if (run.aura !== beforeAura) {
      battleLog(b, `「${attacker.name}」的迷人：气场回复 ${run.aura - beforeAura} 点（${beforeAura} → ${run.aura}）`, 'effect');
    }
  }
  // 快闪：攻击一次后离场（攻击结算完毕后触发；若对局已结束则不再处理）
  if (!isOver(b)) {
    const loc = findUnit(b, attacker.uid);
    if (loc && loc.unit.keywords.includes('flash')) leaveFieldByFlash(b, loc.unit, 'attack');
  }
  return null;
}

function handleCastSpell(run: TourRunState, b: TourBattleState, action: Extract<TourAction, { type: 'CAST_SPELL' }>): string | null {
  const card = b.hand.find((c) => c.uid === action.handUid);
  if (!card) return '手牌中没有这张卡';
  const info = tourCardInfo(card.cardId);
  if (!info) return '未知卡牌';
  let slot = action.slot;
  if (info.type === 'program' && slot === undefined) {
    const empty = b.programs.findIndex((s) => s === null);
    if (empty >= 0) slot = empty;
  }
  const err = getTourSpellError(run, b, action.handUid, info.type === 'program' ? slot : undefined);
  if (err) return err;
  const variant = tourVariant(card.cardId, card.upgraded)!;
  b.hand = b.hand.filter((c) => c.uid !== card.uid);

  if (info.type === 'program') {
    if (info.duration !== undefined) card.duration = info.duration;
    b.programs[slot!] = card;
    battleLog(b, `施放节目「${info.name}」到节目位 ${slot! + 1}`, 'effect');
    return null;
  }
  if (info.type === 'field') {
    if (b.field) {
      const oldName = cardName(b.field.cardId);
      b.discard.push(b.field);
      battleLog(b, `场地「${oldName}」被替换，进入弃牌堆`, 'system');
    }
    if (info.duration !== undefined) card.duration = info.duration;
    b.field = card;
    battleLog(b, `施放场地「${info.name}」`, 'effect');
    return null;
  }
  // 可打出的事故牌（如「走神」）：打出后除外，并承受打出代价
  if (info.type === 'accident') {
    const rule = info.accidentRule;
    b.banished.push(card);
    battleLog(b, `打出事故牌「${info.name}」（除外）`, 'effect');
    if (rule?.onPlay?.k === 'weakenAllyAtk') {
      b.allyAtkPenalty = (b.allyAtkPenalty ?? 0) + rule.onPlay.n;
      battleLog(b, `「${info.name}」：你所有角色舞台能力与舞台经验 -${rule.onPlay.n}（本场战斗累计 -${b.allyAtkPenalty}）`, 'effect');
    }
    return null;
  }
  // 即兴法术：通常进入弃牌堆；「不易的安静夜晚」「真正的谢幕」使用后从游戏中除外
  const banish = card.cardId === 'kihou_quiet_night' || card.cardId === 'mio_true_curtain';
  battleLog(
    b,
    `施放即兴法术「${info.name}」${banish ? '（使用后从游戏中除外）' : ''}`,
    'effect',
  );
  executeEffects(
    run,
    b,
    variant.effects,
    { sourceName: `「${info.name}」`, sourceUid: card.uid, trigger: 'play' },
    `${card.uid}:play`,
  );
  triggerSnowBrooch(run, b);
  if (banish) b.banished.push(card);
  else b.discard.push(card);
  triggerInstantCopyQueueTour(run, b, card);
  return null;
}

// ───────────────────────── 行动：词条「发动」 ─────────────────────────

interface ActivateSource {
  cardId: string;
  upgraded: boolean;
  selfUnit?: TourUnit;
  dormantUntilTurn?: number;
}

function findActivateSource(b: TourBattleState, sourceUid: string): ActivateSource | null {
  for (const prog of b.programs) {
    if (prog && prog.uid === sourceUid) {
      return { cardId: prog.cardId, upgraded: prog.upgraded, dormantUntilTurn: prog.dormantUntilTurn };
    }
  }
  if (b.field && b.field.uid === sourceUid) {
    return { cardId: b.field.cardId, upgraded: b.field.upgraded, dormantUntilTurn: b.field.dormantUntilTurn };
  }
  for (const u of friendlyUnits(b)) {
    if (u.uid === sourceUid) {
      return { cardId: u.cardId, upgraded: u.upgraded, selfUnit: u, dormantUntilTurn: u.dormantUntilTurn };
    }
  }
  return null;
}

/** 词条「发动」：校验己方场上节目 / 场地能否主动发动其「发动：」效果 */
export function getTourActivateError(run: TourRunState, b: TourBattleState, sourceUid: string): string | null {
  const base = playerActionError(b);
  if (base) return base;
  if (b.resume) return '请先完成当前效果的选择';
  const src = findActivateSource(b, sourceUid);
  if (!src) return '找不到要发动的卡牌';
  const info = tourCardInfo(src.cardId);
  const variant = tourVariant(src.cardId, src.upgraded);
  if (!info || !variant || !variant.effects.some((e) => e.trigger === 'activate')) {
    return '这张卡没有「发动」效果';
  }
  if (b.usedOnce.includes(`${sourceUid}:activate`)) {
    return '这张卡的发动效果本回合已经使用过了';
  }
  if (src.dormantUntilTurn !== undefined && b.turn < src.dormantUntilTurn) {
    return `这张卡处于休眠中（还需冷却 ${Math.max(1, src.dormantUntilTurn - b.turn)} 个己方回合才能再次发动）`;
  }
  if (src.cardId === 'mio_moon_shadow' && run.aura <= 100) {
    return '气场不足（至少需要多于 100 点才能支付）';
  }
  if (src.cardId === 'rinne_thunder_echo') {
    if (
      !b.deck.some((c) => {
        const ci = tourCardInfo(c.cardId);
        return !!ci && ci.type === 'character' && ci.color === 'yellow';
      })
    ) {
      return '卡组中没有黄色角色卡';
    }
  }
  if (src.cardId === 'neutral_mist_arc') {
    if (restingCount(b) === 0) return '己方场上没有休止中的角色';
  }
  if (src.cardId === 'neutral_hazy_heartbeat') {
    const dmg = restingCount(b) * 200 + (b.fogPlayer + b.fogEnemy) * 100;
    if (dmg <= 0) return '场上没有休止角色或雾气指示物';
  }
  if (src.cardId === 'rinne_homecoming') {
    if (!b.units.some((u) => u === null)) return '角色位已满，无法创建替身';
  }
  if (src.cardId === 'rinne_flash_thunder') {
    if (restingCount(b) === 0) return '己方场上没有休止中的角色';
  }
  if (src.cardId === 'nagisa_turn_light') {
    const units = friendlyUnits(b);
    const canAdd = units.some((u) => u.marks < maxMarksOf(u.cardId));
    const canRemove = units.some((u) => u.marks >= 1);
    if (!canAdd && !canRemove) return '没有可以放置或摘除喝彩标记的友方角色';
  }
  if (src.cardId === 'nagisa_moon_reflection') {
    if (!b.programs.some((c) => c !== null)) return '自己场上没有节目法术';
  }
  return null;
}

function handleActivate(
  run: TourRunState,
  b: TourBattleState,
  action: Extract<TourAction, { type: 'ACTIVATE' }>,
): string | null {
  const err = getTourActivateError(run, b, action.sourceUid);
  if (err) return err;
  const src = findActivateSource(b, action.sourceUid)!;
  const info = tourCardInfo(src.cardId)!;
  const variant = tourVariant(src.cardId, src.upgraded)!;
  b.usedOnce.push(`${action.sourceUid}:activate`);
  const dormantTurns = info.dormant ?? 0;
  const dormantUntil = b.turn + dormantTurns + 1;
  for (const prog of b.programs) {
    if (!prog || prog.uid !== action.sourceUid) continue;
    if (info.dormantX) prog.dormantChargeTurn = b.turn;
    else prog.dormantUntilTurn = dormantUntil;
  }
  if (!info.dormantX) {
    if (b.field && b.field.uid === action.sourceUid) b.field.dormantUntilTurn = dormantUntil;
    for (const u of friendlyUnits(b)) {
      if (u.uid === action.sourceUid) u.dormantUntilTurn = dormantUntil;
    }
  }
  battleLog(b, `发动「${info.name}」的「发动」效果`, 'effect');
  executeEffects(
    run,
    b,
    variant.effects,
    { sourceName: `「${info.name}」`, sourceUid: action.sourceUid, selfUnit: src.selfUnit, trigger: 'activate' },
    `${action.sourceUid}:activate`,
  );
  return null;
}

function handleUseHeroSkill(run: TourRunState, b: TourBattleState): string | null {
  const err = getTourHeroSkillError(run, b);
  if (err) return err;
  const hero = HERO_MAP[run.heroId];
  if (!hero) return '未知英雄技能';
  b.heroSkillUsed = true;
  battleLog(b, `发动英雄技能「${hero.skillName}」（${hero.name}）`, 'effect');
  switch (run.heroId) {
    case 'hero_nagisa': {
      const cands = friendlyUnits(b).filter((u) => u.marks >= 1);
      b.pending = {
        kind: 'select_target',
        prompt: `英雄技能「${hero.skillName}」：选择要摘除 1 枚喝彩标记的友方角色`,
        candidates: cands.map((u) => u.uid),
        action: { k: 'nagisaSkill' },
        sourceName: `英雄技能「${hero.skillName}」`,
      };
      break;
    }
    case 'hero_mio': {
      battleLog(b, `英雄技能「${hero.skillName}」：抽 1 张牌`, 'effect');
      tourDrawCards(run, b, 1);
      if (isOver(b)) break;
      if (b.hand.length === 0) break;
      b.pending = {
        kind: 'select_hand_discard',
        prompt: `英雄技能「${hero.skillName}」：选择 1 张手牌弃置（进入弃牌堆）`,
        candidates: b.hand.map((c) => c.uid),
        sourceName: `英雄技能「${hero.skillName}」`,
      };
      break;
    }
    case 'hero_kihou': {
      addFogEnemyTour(run, b, 1, `英雄技能「${hero.skillName}」`);
      break;
    }
    case 'hero_akane': {
      b.pending = {
        kind: 'select_akane_skill',
        prompt: `英雄技能「${hero.skillName}」：选择 1 项——己方场上所有角色获得 200 舞台能力，或获得 200 舞台经验`,
        candidates: ['atk', 'def'],
        sourceName: `英雄技能「${hero.skillName}」`,
      };
      break;
    }
    default:
      break;
  }
  return null;
}

function handleResolvePending(run: TourRunState, b: TourBattleState, uid: string): string | null {
  if (b.stage === 'ended') return '演出已经结束';
  const p = b.pending;
  if (!p) return '当前没有需要选择的效果';
  if (p.kind === 'intercept') return '请先选择迎击角色';
  if (!p.candidates.includes(uid)) return '无效的选择';

  if (p.kind === 'discover') {
    if (p.pool === 'blueSpell' && !discoverBlueSpellPool().some((c) => c.id === uid)) return '无效的选择';
    if (p.pool === 'heroInstant' && !heroSpellCandidates(run, 'instant').includes(uid)) return '无效的选择';
    if (p.pool === 'heroSpell' && !heroSpellCandidates(run, 'spell').includes(uid)) return '无效的选择';
    b.pending = null;
    const info = tourCardInfo(uid);
    if (!info) return '未知卡牌';
    const copies = Math.max(1, p.copies ?? 1);
    for (let i = 0; i < copies; i += 1) {
      addCardToHand(b, { uid: `c${b.nextUid++}`, cardId: uid, upgraded: false });
    }
    battleLog(
      b,
      `${p.sourceName}：发现并选择「${info.name}」${copies > 1 ? `，将 ${copies} 张复制加入手牌` : '加入手牌'}`,
      'effect',
    );
    if (!isOver(b)) resumeEffects(run, b);
    return null;
  }
  if (p.kind === 'select_pay_tier') {
    const tier = Number(uid);
    if (!Number.isFinite(tier) || tier <= 0) return '无效的选择';
    const loc = findUnit(b, p.sourceUid);
    if (!loc) return '目标角色已不在场上';
    if (run.aura <= tier) return '气场不足，无法支付该档位';
    b.pending = null;
    loseAuraRaw(run, b, tier, `「${p.sourceName}」`);
    if (isOver(b)) return null;
    loc.unit.atkMod += tier;
    loc.unit.defMod += tier;
    battleLog(
      b,
      `「${loc.unit.name}」：支付 ${tier} 点气场，舞台能力 / 舞台经验 +${tier}（当前 ${atkOf(run, b, loc.unit)}/${defOf(run, b, loc.unit)}）`,
      'effect',
    );
    if (!isOver(b)) resumeEffects(run, b);
    return null;
  }
  if (p.kind === 'select_hand_discard') {
    const idx = b.hand.findIndex((c) => c.uid === uid);
    if (idx < 0) return '该手牌已不在手中';
    b.pending = null;
    const [card] = b.hand.splice(idx, 1);
    b.discard.push(card);
    battleLog(b, `${p.sourceName}：弃置手牌「${cardName(card.cardId)}」进入弃牌堆`, 'effect');
    if (!isOver(b)) resumeEffects(run, b);
    return null;
  }

  if (p.kind === 'select_study') {
    if (uid !== 'atk' && uid !== 'draw') return '无效的选择';
    if (uid === 'atk') {
      const cands = friendlyUnits(b).map((u) => u.uid);
      if (cands.length === 0) return '没有友方角色';
      b.pending = {
        kind: 'select_target',
        prompt: `${p.sourceName}：选择直到回合结束舞台能力 +${p.turnAtk} 的友方角色`,
        candidates: cands,
        action: { k: 'buffAtk', n: p.turnAtk, duration: 'turn' },
        sourceName: p.sourceName,
      };
      return null;
    }
    b.pending = null;
    const chars = b.deck.filter((c) => tourCardInfo(c.cardId)?.type === 'character');
    if (chars.length > 0) {
      const chosen = chars[tourInt(run, chars.length)];
      const di = b.deck.findIndex((c) => c.uid === chosen.uid);
      if (di >= 0) b.deck.splice(di, 1);
      chosen.bonusAtk = (chosen.bonusAtk ?? 0) + p.cardAtk;
      chosen.bonusDef = (chosen.bonusDef ?? 0) + p.cardDef;
      addCardToHand(b, chosen);
      battleLog(
        b,
        `${p.sourceName}：从卡组随机将角色卡「${cardName(chosen.cardId)}」加入手牌，并使其 +${p.cardAtk}/+${p.cardDef}`,
        'effect',
      );
    } else {
      battleLog(b, `${p.sourceName}：卡组中没有角色卡`, 'system');
    }
    if (!isOver(b)) resumeEffects(run, b);
    return null;
  }
  if (p.kind === 'select_arc') {
    if (uid !== 'token' && uid !== 'spell') return '无效的选择';
    b.pending = null;
    if (uid === 'token') {
      const tokenUnit = summonToken(run, b, 'sub', {
        atk: p.tokenAtk,
        def: p.tokenDef,
        name: '替补',
        keywords: ['flash', 'spotlight'],
        text: `「雾间电弧」创建的替补：聚光、快闪；舞台能力 ${p.tokenAtk} / 舞台经验 ${p.tokenDef}。`,
      });
      if (tokenUnit) {
        battleLog(b, `${p.sourceName}：创建拥有快闪和聚光的替补（${p.tokenAtk}/${p.tokenDef}）`, 'effect');
      }
      const chars = b.deck.filter((c) => tourCardInfo(c.cardId)?.type === 'character');
      if (chars.length > 0) {
        const chosen = chars[tourInt(run, chars.length)];
        const di = b.deck.findIndex((c) => c.uid === chosen.uid);
        if (di >= 0) b.deck.splice(di, 1);
        addCardToHand(b, chosen);
        battleLog(b, `${p.sourceName}：从卡组随机将角色卡「${cardName(chosen.cardId)}」加入手牌`, 'effect');
      } else {
        battleLog(b, `${p.sourceName}：卡组中没有角色卡`, 'system');
      }
    } else {
      const spells = b.deck.filter((c) => {
        const info = tourCardInfo(c.cardId);
        return !!info && info.type !== 'character' && info.type !== 'accident';
      });
      if (spells.length > 0) {
        const chosen = spells[tourInt(run, spells.length)];
        const di = b.deck.findIndex((c) => c.uid === chosen.uid);
        if (di >= 0) b.deck.splice(di, 1);
        addCardToHand(b, chosen);
        battleLog(b, `${p.sourceName}：从卡组随机将法术卡「${cardName(chosen.cardId)}」加入手牌`, 'effect');
      } else {
        battleLog(b, `${p.sourceName}：卡组中没有法术卡`, 'system');
      }
      addFogEnemyTour(run, b, 1, p.sourceName);
    }
    if (!isOver(b)) resumeEffects(run, b);
    return null;
  }
  if (p.kind === 'select_cook') {
    if (uid !== 'mark' && uid !== 'heal') return '无效的选择';
    b.pending = null;
    applyCookChoiceTour(run, b, p.sourceName, p.sourceUid, p.heal, uid, p.remaining - 1);
    if (!b.pending && !isOver(b)) resumeEffects(run, b);
    return null;
  }
  if (p.kind === 'select_turn_light') {
    if (uid !== 'add' && uid !== 'remove') return '无效的选择';
    const units = friendlyUnits(b);
    const cands =
      uid === 'add'
        ? units.filter((u) => u.marks < maxMarksOf(u.cardId))
        : units.filter((u) => u.marks >= 1);
    if (cands.length === 0) return '没有符合条件的目标角色';
    b.pending = {
      kind: 'select_turn_light_target',
      prompt:
        uid === 'add'
          ? `${p.sourceName}：选择要添加 1 枚喝彩标记的友方角色`
          : `${p.sourceName}：选择要摘除 1 枚喝彩标记的友方角色`,
      candidates: cands.map((u) => u.uid),
      sourceName: p.sourceName,
      programUid: p.programUid,
      mode: uid,
      drawOnRemove: p.drawOnRemove,
    };
    return null;
  }
  if (p.kind === 'select_turn_light_target') {
    const loc = findUnit(b, uid);
    if (!loc) return '目标角色已不在场上';
    b.pending = null;
    if (p.mode === 'add') {
      addMark(run, b, loc.unit, 1);
    } else {
      const prog = b.programs.find((c) => c && c.uid === p.programUid);
      if (!prog) {
        battleLog(b, `${p.sourceName}：节目法术已不在场上`, 'system');
      } else {
        loc.unit.marks = Math.max(0, loc.unit.marks - 1);
        const cnt = addCheerCounter(run, b, prog, 1);
        battleLog(
          b,
          `${p.sourceName}：摘除「${loc.unit.name}」的 1 枚喝彩标记，为自身添加 1 个喝彩指示物（当前 ${cnt} 个）`,
          'effect',
        );
        if (p.drawOnRemove) {
          battleLog(b, `${p.sourceName}：抽 ${p.drawOnRemove} 张牌`, 'effect');
          tourDrawCards(run, b, p.drawOnRemove);
        }
      }
    }
    if (!isOver(b)) resumeEffects(run, b);
    return null;
  }
  if (p.kind === 'select_program') {
    if (p.destroySpell) {
      let removed: TourCardInstance | null = null;
      let zone: 'program' | 'field' | null = null;
      const idx = b.programs.findIndex((c) => c !== null && c.uid === uid);
      if (idx >= 0) {
        removed = b.programs[idx]!;
        b.programs[idx] = null;
        zone = 'program';
      } else if (b.field && b.field.uid === uid) {
        removed = b.field;
        b.field = null;
        zone = 'field';
      }
      if (!removed || !zone) return '目标法术卡已不在场上';
      b.discard.push(removed);
      battleLog(
        b,
        `${p.sourceName}：破坏${zone === 'program' ? '节目' : '场地'}「${cardName(removed.cardId)}」并送入弃牌堆`,
        'effect',
      );
      b.pending = null;
      if (p.drawAfter && !isOver(b)) {
        battleLog(b, `${p.sourceName}：抽 ${p.drawAfter} 张牌`, 'effect');
        tourDrawCards(run, b, p.drawAfter);
      }
      if (!isOver(b)) resumeEffects(run, b);
      return null;
    }
    const prog = b.programs.find((c) => c && c.uid === uid);
    if (!prog) return '目标节目法术已不在场上';
    b.pending = null;
    const cnt = addCheerCounter(run, b, prog, p.n);
    battleLog(
      b,
      `${p.sourceName}：为节目「${cardName(prog.cardId)}」放置 ${p.n} 枚喝彩指示物（当前 ${cnt} 枚）`,
      'effect',
    );
    if (p.drawAfter && !isOver(b)) {
      battleLog(b, `${p.sourceName}：抽 ${p.drawAfter} 张牌`, 'effect');
      tourDrawCards(run, b, p.drawAfter);
    }
    if (!isOver(b)) resumeEffects(run, b);
    return null;
  }
  if (p.kind === 'select_bird_fish') {
    if (uid !== 'reduce' && uid !== 'gain') return '无效的选择';
    b.pending = null;
    if (uid === 'reduce') {
      battleLog(b, `${p.sourceName}：减少敌方 ${p.n} 点声势`, 'effect');
      damageEnemyFinal(run, b, p.n, p.sourceName);
    } else {
      healAuraUncappedTour(run, b, p.n, p.sourceName);
    }
    if (isOver(b)) return null;
    if (p.remaining - 1 > 0) {
      openBirdFishTour(run, b, p.sourceName, p.n, p.remaining - 1);
    } else {
      resumeEffects(run, b);
    }
    return null;
  }
  if (p.kind === 'select_shopping') {
    if (!p.candidates.includes(uid)) return '无效的选择';
    b.pending = null;
    resolveShoppingTour(run, b, p.sourceName, uid, p.candidates, p.remaining - 1, p.heal);
    return null;
  }
  if (p.kind === 'select_zone_card') {
    const dIdx = b.deck.findIndex((c) => c.uid === uid);
    const bIdx = b.backstage.findIndex((c) => c.uid === uid);
    if (dIdx < 0 && bIdx < 0) return '该卡已不在卡组或后台';
    const card = dIdx >= 0 ? b.deck[dIdx] : b.backstage[bIdx];
    const info = tourCardInfo(card.cardId);
    const ok =
      !!info &&
      (p.stage === 'character'
        ? info.type === 'character'
        : info.type !== 'character' && info.type !== 'accident');
    if (!ok) return '无效的选择';
    if (dIdx >= 0) b.deck.splice(dIdx, 1);
    else b.backstage.splice(bIdx, 1);
    addCardToHand(b, card);
    battleLog(
      b,
      `${p.sourceName}：从${dIdx >= 0 ? '卡组' : '后台'}将${p.stage === 'character' ? '角色卡' : '法术卡'}「${info!.name}」加入手牌`,
      'effect',
    );
    if (p.stage === 'character') {
      const spells = [...b.deck, ...b.backstage].filter((c) => {
        const ci = tourCardInfo(c.cardId);
        return !!ci && ci.type !== 'character' && ci.type !== 'accident';
      });
      if (spells.length > 0) {
        b.pending = {
          kind: 'select_zone_card',
          prompt: `${p.sourceName}：从卡组或后台选择 1 张法术卡加入手牌`,
          candidates: spells.map((c) => c.uid),
          sourceName: p.sourceName,
          stage: 'spell',
        };
      } else {
        b.pending = null;
        if (!isOver(b)) resumeEffects(run, b);
      }
    } else {
      b.pending = null;
      if (!isOver(b)) resumeEffects(run, b);
    }
    return null;
  }
  if (p.kind === 'select_sea_fog_mode') {
    if (uid !== 'counter' && uid !== 'fog') return '无效的选择';
    b.pending = null;
    if (uid === 'counter') {
      const prog = b.programs.find((c) => c && c.uid === p.programUid);
      if (prog) {
        const bonus = prog.upgraded ? 1 : 0;
        const cnt = addCheerCounter(run, b, prog, p.value + bonus);
        battleLog(
          b,
          `${p.sourceName}：为自身添加 ${p.value + bonus} 个喝彩指示物（当前 ${cnt} 个）`,
          'effect',
        );
      }
    } else {
      const bonus = p.programUid && b.programs.find((c) => c && c.uid === p.programUid)?.upgraded ? 1 : 0;
      addFogEnemyTour(run, b, p.value + bonus, p.sourceName);
    }
    if (!isOver(b)) resumeEffects(run, b);
    return null;
  }
  if (p.kind === 'select_ionize_mode') {
    if (!p.candidates.includes(uid)) return '无效的选择';
    if (uid === 'char') {
      const cands = ionizeBackstageCandidatesTour(run, b);
      if (cands.length === 0) return '后台没有符合条件的角色卡';
      b.pending = {
        kind: 'select_ionize_char',
        prompt: `${p.sourceName}：选择 1 张后台角色卡加入手牌`,
        candidates: cands,
        sourceName: p.sourceName,
        remaining: p.remaining - 1,
        programUid: p.programUid,
      };
      return null;
    }
    b.pending = null;
    if (uid === 'draw') {
      battleLog(b, `${p.sourceName}：抽 1 张牌`, 'effect');
      tourDrawCards(run, b, 1);
    } else if (uid === 'counter') {
      const prog = b.programs.find((c) => c && c.uid === p.programUid);
      if (prog) {
        const cnt = addCheerCounter(run, b, prog, 1);
        battleLog(b, `${p.sourceName}：为自身添加 1 个喝彩指示物（当前 ${cnt} 个）`, 'effect');
      }
    } else if (uid === 'reduce') {
      const prog = b.programs.find((c) => c && c.uid === p.programUid);
      const dmg = prog?.upgraded ? 500 : 400;
      battleLog(b, `${p.sourceName}：减少敌方 ${dmg} 点声势`, 'effect');
      damageEnemyFinal(run, b, dmg, p.sourceName);
    }
    if (isOver(b)) return null;
    if (p.remaining - 1 > 0) {
      openIonizeTour(run, b, p.sourceName, p.programUid, p.remaining - 1);
    } else {
      resumeEffects(run, b);
    }
    return null;
  }
  if (p.kind === 'select_ionize_char') {
    const idx = b.backstage.findIndex((c) => c.uid === uid);
    if (idx < 0) return '该卡已不在后台';
    const card = b.backstage[idx];
    const info = tourCardInfo(card.cardId);
    if (
      !info ||
      info.type !== 'character' ||
      !UNSETTLED_WEATHER_MEMBERS.some((n) => info.name.replace(/\s+/g, '').includes(n))
    ) {
      return '无效的选择';
    }
    b.backstage.splice(idx, 1);
    addCardToHand(b, card);
    battleLog(b, `${p.sourceName}：从后台将「${info.name}」加入手牌`, 'effect');
    if (p.remaining > 0) {
      openIonizeTour(run, b, p.sourceName, p.programUid, p.remaining);
    } else {
      b.pending = null;
      if (!isOver(b)) resumeEffects(run, b);
    }
    return null;
  }
  if (p.kind === 'select_akane_skill') {
    if (uid !== 'atk' && uid !== 'def') return '无效的选择';
    b.pending = null;
    const own = friendlyUnits(b);
    for (const u of own) {
      if (uid === 'atk') u.atkMod += 200;
      else u.defMod += 200;
    }
    battleLog(
      b,
      `${p.sourceName}：己方场上 ${own.length} 个角色获得 ${uid === 'atk' ? '+200 舞台能力' : '+200 舞台经验'}`,
      'effect',
    );
    if (!isOver(b)) resumeEffects(run, b);
    return null;
  }
  if (p.kind === 'select_nagisa_mode') {
    if (uid !== 'heal' && uid !== 'draw') return '无效的选择';
    b.pending = null;
    if (uid === 'heal') {
      if (!isOver(b)) healAuraFlat(run, b, 500, p.sourceName);
    } else {
      battleLog(b, `${p.sourceName}：抽 1 张牌`, 'effect');
      if (!isOver(b)) tourDrawCards(run, b, 1);
    }
    if (!isOver(b)) resumeEffects(run, b);
    return null;
  }
  if (p.kind === 'select_stat') {
    if (uid !== 'atk' && uid !== 'def') return '无效的选择';
    const card = [...b.hand, ...b.discard, ...b.backstage].find((c) => c.uid === p.targetUid);
    if (!card) return '目标卡牌已不在手牌或弃牌堆';
    const n = restingCount(b);
    const bonus = n * p.buffPerResting;
    if (uid === 'atk') card.bonusAtk = (card.bonusAtk ?? 0) + bonus;
    else card.bonusDef = (card.bonusDef ?? 0) + bonus;
    b.pending = null;
    battleLog(
      b,
      `${p.sourceName}：使「${cardName(card.cardId)}」永久获得舞台${uid === 'atk' ? '能力' : '经验'} +${bonus}（己方场上休止角色 ${n} 个 × ${p.buffPerResting}）`,
      'effect',
    );
    if (!isOver(b)) resumeEffects(run, b);
    return null;
  }
  if (p.kind === 'select_target') {
    const loc = findUnit(b, uid);
    if (!loc) return '目标角色已不在场上';
    b.pending = null;
    applyAllyAction(run, b, loc.unit, p.action, p.sourceName);
    if (!isOver(b) && !b.pending) resumeEffects(run, b);
    return null;
  }
  if (p.kind === 'pick_top2') {
    const chosen = p.topCards.find((c) => c.uid === uid);
    const other = p.topCards.find((c) => c.uid !== uid);
    if (!chosen || !other) return '无效的选择';
    b.pending = null;
    addCardToHand(b, chosen);
    b.deck.push(other);
    battleLog(b, `查看牌库顶 2 张：将「${cardName(chosen.cardId)}」加入手牌，另 1 张置于牌库底`, 'effect');
    if (p.charMood && tourCardInfo(chosen.cardId)?.type === 'character') {
      gainMood(run, b, p.charMood, p.sourceName ?? '检索');
    }
    if (!isOver(b)) resumeEffects(run, b);
    return null;
  }
  if (p.kind === 'select_backstage') {
    const idx = b.backstage.findIndex((c) => c.uid === uid);
    if (idx < 0) return '该卡已不在后台';
    b.pending = null;
    const [card] = b.backstage.splice(idx, 1);
    addCardToHand(b, card);
    battleLog(b, `从后台将「${cardName(card.cardId)}」加入手牌`, 'effect');
    if (!isOver(b)) resumeEffects(run, b);
    return null;
  }
  if (p.kind === 'select_deck') {
    const idx = b.deck.findIndex((c) => c.uid === uid);
    if (idx < 0) return '该卡已不在卡组';
    const card = b.deck[idx];
    const info = tourCardInfo(card.cardId);
    if (p.filter === 'instantCopy') {
      if (!info || info.type !== 'instant' || (p.excludeCardId && card.cardId === p.excludeCardId)) {
        return '无效的选择';
      }
      b.pending = null;
      const copies = p.copies ?? 2;
      for (let i = 0; i < copies; i += 1) {
        addCardToHand(b, { uid: `c${b.nextUid++}`, cardId: card.cardId, upgraded: card.upgraded });
      }
      battleLog(
        b,
        `${p.sourceName}：从卡组选择「${info.name}」，将它的 ${copies} 张复制加入手牌（原卡留在卡组）`,
        'effect',
      );
      if (!isOver(b)) resumeEffects(run, b);
      return null;
    }
    if (p.filter === 'purpleChar') {
      if (!info || info.type !== 'character' || info.color !== 'purple') return '无效的选择';
      b.pending = null;
      b.deck.splice(idx, 1);
      addCardToHand(b, card);
      battleLog(b, `${p.sourceName}：从卡组将「${info.name}」加入手牌`, 'effect');
      if (p.fogIfKihou && info.name.includes('神宫寺其方')) {
        addFogEnemyTour(run, b, p.fogIfKihou, p.sourceName);
      }
      if (!isOver(b)) resumeEffects(run, b);
      return null;
    }
    if (p.filter === 'yellowChar') {
      if (!info || info.type !== 'character' || info.color !== 'yellow') return '无效的选择';
      b.pending = null;
      b.deck.splice(idx, 1);
      addCardToHand(b, card);
      battleLog(b, `${p.sourceName}：从卡组将「${info.name}」加入手牌`, 'effect');
      if (p.buffPerResting !== undefined) {
        b.pending = {
          kind: 'select_stat',
          prompt: `${p.sourceName}：为「${info.name}」选择 1 项强化（当前己方场上休止角色 ${restingCount(b)} 个）`,
          candidates: ['atk', 'def'],
          sourceName: p.sourceName,
          targetUid: card.uid,
          buffPerResting: p.buffPerResting,
        };
        return null;
      }
      if (!isOver(b)) resumeEffects(run, b);
      return null;
    }
    if (p.filter === 'cheerSpell') {
      const text = CARD_MAP[card.cardId]?.text ?? '';
      if (
        !info ||
        info.type === 'character' ||
        info.type === 'accident' ||
        !(text.includes('喝彩标记') || text.includes('喝彩指示物'))
      ) {
        return '无效的选择';
      }
      b.pending = null;
      b.deck.splice(idx, 1);
      addCardToHand(b, card);
      battleLog(b, `${p.sourceName}：从卡组将「${info.name}」加入手牌`, 'effect');
      if (p.drawAfter && !isOver(b)) {
        battleLog(b, `${p.sourceName}：抽 ${p.drawAfter} 张牌`, 'effect');
        tourDrawCards(run, b, p.drawAfter);
      }
      if (!isOver(b)) resumeEffects(run, b);
      return null;
    }
    if (p.filter === 'spellColor') {
      if (
        !info ||
        info.type === 'character' ||
        info.type === 'accident' ||
        (p.color && info.color !== p.color)
      ) {
        return '无效的选择';
      }
      b.pending = null;
      b.deck.splice(idx, 1);
      addCardToHand(b, card);
      battleLog(b, `${p.sourceName}：从卡组将法术卡「${info.name}」加入手牌`, 'effect');
      if (!isOver(b)) resumeEffects(run, b);
      return null;
    }
    if (
      !info ||
      info.type !== 'character' ||
      !(p.nameIncludes ?? []).some((n) => info.name.includes(n))
    ) {
      return '无效的选择';
    }
    b.pending = null;
    b.deck.splice(idx, 1);
    addCardToHand(b, card);
    battleLog(b, `${p.sourceName}：从卡组将「${info.name}」加入手牌`, 'effect');
    if (p.drawAfter && !isOver(b)) {
      battleLog(b, `${p.sourceName}：抽 ${p.drawAfter} 张牌`, 'effect');
      tourDrawCards(run, b, p.drawAfter);
    }
    if (!isOver(b)) resumeEffects(run, b);
    return null;
  }
  if (p.kind === 'select_fog') {
    let card: TourCardInstance | undefined;
    const di = b.deck.findIndex((c) => c.uid === uid);
    if (di >= 0) {
      const d = CARD_MAP[b.deck[di].cardId];
      if (d && d.text.includes('雾气指示物')) {
        card = b.deck[di];
        b.deck.splice(di, 1);
      }
    }
    if (!card) {
      const bi = b.backstage.findIndex((c) => c.uid === uid);
      if (bi >= 0) {
        const d = CARD_MAP[b.backstage[bi].cardId];
        if (d && d.text.includes('雾气指示物')) {
          card = b.backstage[bi];
          b.backstage.splice(bi, 1);
        }
      }
    }
    if (!card) return '无效的选择';
    b.pending = null;
    addCardToHand(b, card);
    battleLog(b, `${p.sourceName}：将「${cardName(card.cardId)}」加入手牌`, 'effect');
    if (!isOver(b)) resumeEffects(run, b);
    return null;
  }
  return null;
}

function continueEnemyAction(run: TourRunState, b: TourBattleState): void {
  while (!isOver(b) && b.enemyAction) {
    const act = b.enemyAction;
    if (act.hitsLeft > 0) {
      const units = friendlyUnits(b);
      if (units.length > 0) {
        const spots = units.filter((u) => u.keywords.includes('spotlight'));
        const pool = spots.length > 0 ? spots : units;
        b.pending = {
          kind: 'intercept',
          prompt: `敌方「压力 ${act.pressure}」：选择迎击角色${
            spots.length > 0
              ? '（场上有聚光角色，必须从聚光角色中选择）'
              : '（守备表示比舞台经验 / 攻击表示比舞台能力）'
          }`,
          candidates: pool.map((u) => u.uid),
          pressure: act.pressure,
        };
        return;
      }
      battleLog(b, `场上没有角色迎击：气场直接受到 ${act.pressure} 点压力`, 'battle');
      loseAuraRaw(run, b, act.pressure, '未迎击的压力');
      act.hitsLeft -= 1;
      if (isOver(b)) return;
    } else {
      const effects = act.effects;
      b.enemyAction = null;
      applyEnemyEffects(run, b, effects);
      if (isOver(b)) return;
      finishEnemyTurn(run, b);
      return;
    }
  }
}

function finishEnemyTurn(run: TourRunState, b: TourBattleState): void {
  const e = b.enemy;
  if (e.breakLayers > 0) {
    e.breakLayers -= 1;
    battleLog(b, `破防回合结束：敌方破防剩余 ${e.breakLayers} 层`, 'system');
  }
  if (e.weakLayers > 0) {
    e.weakLayers -= 1;
    battleLog(b, `虚弱回合结束：敌方虚弱剩余 ${e.weakLayers} 层`, 'system');
  }
  const list = intentListOf(e);
  e.intentIndex = (e.intentIndex + 1) % Math.max(1, list.length);
  b.enemyAction = null;
  if (isOver(b)) return;
  startPlayerTurn(run, b);
}

function beginEnemyAction(run: TourRunState, b: TourBattleState): void {
  if (isOver(b)) return;
  const intent = baseIntent(run, b);
  const scaled = scaleIntent(run, b, intent);
  b.stage = 'enemy';
  b.enemyAction = {
    pressure: scaled.pressure,
    hitsLeft: scaled.hits,
    totalHits: scaled.hits,
    effects: scaled.effects,
  };
  battleLog(b, `敌方行动：${scaled.text}`, 'turn');
  continueEnemyAction(run, b);
}

function handleResolveIntercept(run: TourRunState, b: TourBattleState, unitUid: string): string | null {
  if (b.stage !== 'enemy') return '当前不在敌方行动阶段';
  const p = b.pending;
  if (!p || p.kind !== 'intercept') return '当前不需要选择迎击角色';
  if (!p.candidates.includes(unitUid)) {
    return '该角色不能迎击（有聚光角色时必须从聚光角色中选择）';
  }
  const loc = findUnit(b, unitUid);
  if (!loc) return '该角色已不在场上';
  const act = b.enemyAction;
  if (!act) return '当前没有待结算的敌方压力';
  const unit = loc.unit;
  const X = act.pressure;
  b.pending = null;

  if (unit.position === 'defense') {
    const d = defOf(run, b, unit);
    if (X > d) {
      battleLog(b, `迎击：「${unit.name}」（守备表示，舞台经验 ${d}）被压力 ${X} 破坏（气场不受伤害）`, 'battle');
      destroyUnit(run, b, unit, 'battle');
    } else {
      battleLog(b, `迎击：「${unit.name}」（守备表示，舞台经验 ${d}）挡下了 ${X} 点压力，无事发生`, 'battle');
    }
  } else {
    const a = atkOf(run, b, unit);
    if (X > a) {
      const diff = X - a;
      battleLog(b, `迎击：「${unit.name}」（攻击表示，舞台能力 ${a}）被压力 ${X} 破坏，差值 ${diff} 扣除气场`, 'battle');
      destroyUnit(run, b, unit, 'battle');
      if (!isOver(b)) loseAuraRaw(run, b, diff, '迎击失败的反噬');
    } else {
      battleLog(b, `迎击：「${unit.name}」（攻击表示，舞台能力 ${a}）弹开了 ${X} 点压力（不反伤敌方）`, 'battle');
    }
  }
  if (isOver(b)) return null;
  act.hitsLeft = Math.max(0, act.hitsLeft - 1);
  continueEnemyAction(run, b);
  return null;
}

function handleEndTurn(run: TourRunState, b: TourBattleState): string | null {
  const err = getTourEndTurnError(run, b);
  if (err) return err;
  battleLog(b, '你结束了回合', 'system');

  // 1) 手牌中的事故牌惩罚 / 自毁烧牌
  for (const card of [...b.hand]) {
    const sp = tourCardInfo(card.cardId);
    if (!sp?.accident) continue;
    const cheat = sp.accidentEndTurn;
    if (!cheat) continue;
    if (cheat.k === 'burn') {
      b.hand = b.hand.filter((c) => c.uid !== card.uid);
      b.banished.push(card);
      battleLog(b, `事故牌「${sp.name}」：回合结束自行烧掉（除外）`, 'effect');
      if (cheat.n) loseAuraRaw(run, b, cheat.n, `事故牌「${sp.name}」`);
      if (cheat.poise) {
        b.enemy.poise += cheat.poise;
        battleLog(b, `事故牌「${sp.name}」：敌方获得 ${cheat.poise} 层气势（当前 ${b.enemy.poise} 层）`, 'effect');
      }
    } else if (cheat.k === 'loseAura') {
      loseAuraRaw(run, b, cheat.n ?? 0, `事故牌「${sp.name}」`);
    } else if (cheat.k === 'enemyPoise') {
      b.enemy.poise += cheat.n ?? 0;
      battleLog(b, `事故牌「${sp.name}」：敌方获得 ${cheat.n ?? 0} 层气势（当前 ${b.enemy.poise} 层）`, 'effect');
    } else if (cheat.k === 'enemyHeal') {
      const before = b.enemy.momentum;
      b.enemy.momentum = Math.min(b.enemy.maxMomentum, before + (cheat.n ?? 0));
      battleLog(b, `事故牌「${sp.name}」：敌方回复 ${b.enemy.momentum - before} 点声势`, 'effect');
    }
    if (isOver(b)) return null;
  }

  // 2) 回合结束：弃掉全部手牌（先于回合结束效果结算，让「回合结束时抽牌」类效果留给下回合使用）
  if (b.hand.length > 0) {
    const discarded = b.hand.length;
    b.discard.push(...b.hand);
    b.hand = [];
    battleLog(b, `回合结束：弃掉全部手牌（${discarded} 张）进入弃牌堆`, 'system');
  }

  // 3) 回合结束效果（部分节目 / 场地会回复或抽牌，抽到的牌保留至下回合开始）
  scanEffects(run, b, 'endTurn', undefined);
  if (isOver(b)) return null;

  // 3.05) 天明雾月雨：休眠中回合结束抽 1；发动当回合结束时按实际额外登场次数获得等量休眠回合
  for (const prog of b.programs) {
    if (!prog || prog.cardId !== 'neutral_dawn_fog_moon_rain') continue;
    if (prog.dormantUntilTurn !== undefined && b.turn < prog.dormantUntilTurn) {
      battleLog(b, '节目「天明雾月雨」：休眠中，回合结束时抽 1 张牌', 'effect');
      tourDrawCards(run, b, 1);
      if (isOver(b)) return null;
    }
    if (prog.dormantChargeTurn === b.turn) {
      const used = b.extraSummonsUsed ?? 0;
      if (used > 0) {
        prog.dormantUntilTurn = b.turn + used + 1;
        battleLog(b, `节目「天明雾月雨」：本回合额外登场 ${used} 次，获得 ${used} 个休眠回合`, 'effect');
      } else {
        battleLog(b, '节目「天明雾月雨」：本回合未进行额外登场，不获得休眠回合', 'effect');
      }
    }
  }

  // 3.1) 英雄被动技能（天隙凛音）：你的回合结束时，为自身增加 100 × 己方场上休止角色数量 的气场（可超过上限）
  const endHero = HERO_MAP[run.heroId];
  if (endHero?.passiveSkill && run.heroId === 'hero_rinne') {
    const count = restingCount(b);
    const gain = count * 100;
    battleLog(b, `英雄被动「${endHero.skillName}」：己方场上休止角色 ${count} 个，气场 +${gain}（可超过上限）`, 'effect');
    if (gain > 0) healAuraUncappedTour(run, b, gain, `「${endHero.skillName}」`);
    if (isOver(b)) return null;
  }

  // 3.5) 持续：计数归零的法术在回合结束阶段（含回合结束时效果）结束后破坏并进入弃牌堆
  destroyExpiredDurations(b);
  if (isOver(b)) return null;

  // 3.6) 快闪：登场的下个我方回合结束时离场（晚于回合结束时效果）
  leaveFlashUnitsAtEndTurn(b);
  if (isOver(b)) return null;

  // 4) 高扬清空
  if (b.goodMood > 0) {
    battleLog(b, `回合结束：高扬清空（${b.goodMood} 层 → 0）`, 'system');
    b.goodMood = 0;
  }
  // 「深海鱼宫-月城澪」的即兴法术复制仅限本回合，未使用则失效
  b.instantCopyQueue = [];

  // 5) 敌方执行意图
  beginEnemyAction(run, b);
  return null;
}

// ───────────────────────── 统一入口 ─────────────────────────

/** 在 run.battle 上执行战斗行动；失败返回中文原因且不做补偿（调用方需在克隆上操作） */
export function applyBattleAction(run: TourRunState, action: TourAction): string | null {
  const b = run.battle;
  if (!b) return '当前不在演出中';
  const err = dispatchBattleAction(run, b, action);
  if (!err) syncCheerBuffs(b);
  return err;
}

function dispatchBattleAction(run: TourRunState, b: TourBattleState, action: TourAction): string | null {
  if (action.type === 'MULLIGAN') return handleMulligan(run, b, action.cardUids);
  if (action.type === 'RESOLVE_PENDING') return handleResolvePending(run, b, action.uid);
  if (action.type === 'RESOLVE_INTERCEPT') return handleResolveIntercept(run, b, action.unitUid);

  const guard = playerActionError(b);
  if (guard) return guard;
  switch (action.type) {
    case 'SUMMON':
      return handleSummon(run, b, action);
    case 'CHANGE_POSITION':
      return handleChangePosition(run, b, action);
    case 'DECLARE_ATTACK':
      return handleDeclareAttack(run, b, action);
    case 'CAST_SPELL':
      return handleCastSpell(run, b, action);
    case 'USE_HERO_SKILL':
      return handleUseHeroSkill(run, b);
    case 'ACTIVATE':
      return handleActivate(run, b, action);
    case 'END_TURN':
      return handleEndTurn(run, b);
    default:
      return '未知战斗行动';
  }
}
