/** 巡演引擎测试脚手架（非测试文件）：构造可控战斗状态与行动包装 */
import {
  applyTourAction,
  createTourBattle,
  createTourRun,
  emptyArchive,
  tourCardInfo,
  tourVariant,
} from '../src/game/tour';
import type { PerfType, Position, TourAction, TourRunState, TourUnit } from '../src/game/tour';

export function baseRun(heroId = 'hero_nagisa', seed = 4242): TourRunState {
  return createTourRun(heroId, 0, seed, emptyArchive(), 1000);
}

export interface BattleOpts {
  heroId?: string;
  enemyId?: string;
  seed?: number;
  items?: string[];
  plans?: string[];
  drinks?: string[];
  stats?: { vo: number; da: number; vi: number };
  difficulty?: number;
  aura?: number;
  maxAura?: number;
  hand?: string[];
  deck?: string[];
  discard?: string[];
  backstage?: string[];
  goodMood?: number;
}

/** 构造干净的测试战场：无随机起手 / 无道具效果残留；敌人回到初始意图与满声势 */
export function freshBattle(opts: BattleOpts = {}): TourRunState {
  const run = baseRun(opts.heroId ?? 'hero_nagisa', opts.seed ?? 4242);
  run.items = opts.items ? [...opts.items] : [];
  run.plans = opts.plans ? [...opts.plans] : [];
  if (opts.drinks) run.drinks = [...opts.drinks];
  if (opts.stats) run.stats = { ...opts.stats };
  if (opts.difficulty !== undefined) run.difficulty = opts.difficulty;
  if (opts.aura !== undefined) run.aura = opts.aura;
  if (opts.maxAura !== undefined) run.maxAura = opts.maxAura;
  run.phase = 'battle';
  run.nodeCtx = { nodeId: 'test', type: 'performance', col: 0 };
  const b = createTourBattle(run, opts.enemyId ?? 'enemy_warmup_band', 'performance');
  b.hand = [];
  b.deck = [];
  b.discard = [];
  b.backstage = [];
  b.banished = [];
  b.units = [null, null, null, null];
  b.programs = [null, null, null, null];
  b.field = null;
  b.pending = null;
  b.resume = null;
  b.enemyAction = null;
  b.goodMood = opts.goodMood ?? 0;
  b.usedOnce = [];
  b.heroSkillUsed = false;
  b.summonsLeft = 1;
  b.summonedThisTurn = false;
  b.fatigue = 0;
  b.stage = 'player';
  b.turn = 1;
  b.flags = {
    luckyClipUsed: false,
    towelUsed: false,
    notesUsed: false,
    attackDeclarationsThisTurn: 0,
    snowBroochUses: 0,
    redFlowerMarkUsed: false,
    redFlowerCounterUsed: false,
  };
  const e = b.enemy;
  e.poise = 0;
  e.breakLayers = 0;
  e.weakLayers = 0;
  e.intentIndex = 0;
  e.phase = 1;
  e.encoreTriggered = false;
  e.momentum = e.maxMomentum;
  run.battle = b;
  b.hand = (opts.hand ?? []).map((cardId, i) => ({ uid: `h${i}`, cardId, upgraded: false }));
  const defaultDeck = Array.from({ length: 16 }, (_, i) => (i % 2 === 0 ? 'basic_haruchun' : 'rehearsal_time'));
  b.deck = (opts.deck ?? defaultDeck).map((cardId, i) => ({ uid: `k${i}`, cardId, upgraded: false }));
  b.discard = (opts.discard ?? []).map((cardId, i) => ({ uid: `dc${i}`, cardId, upgraded: false }));
  b.backstage = (opts.backstage ?? []).map((cardId, i) => ({ uid: `bs${i}`, cardId, upgraded: false }));
  return run;
}

export function makeUnit(
  uid: string,
  cardId: string,
  upgraded = false,
  position: Position = 'attack',
  overrides: Partial<TourUnit> = {},
): TourUnit {
  const info = tourCardInfo(cardId);
  const v = tourVariant(cardId, upgraded);
  if (!info || !v) throw new Error(`无效卡牌：${cardId}`);
  return {
    uid,
    cardId,
    name: info.name,
    color: info.color,
    isToken: false,
    perf: (info.perf ?? null) as PerfType | null,
    baseAtk: v.atk ?? 0,
    baseDef: v.def ?? 0,
    atkMod: 0,
    defMod: 0,
    tempAtk: 0,
    tempDef: 0,
    marks: 0,
    position,
    enteredTurn: 0,
    fixedPosition: false,
    keywords: [...(v.keywords ?? [])],
    attacksUsed: 0,
    extraAttacks: 0,
    disabledUntilTurn: 0,
    positionChanged: false,
    text: v.text,
    icon: info.icon,
    rarity: info.rarity,
    isKey: info.isKey,
    upgraded,
    ...overrides,
  };
}

export function putUnit(run: TourRunState, slot: number, unit: TourUnit): TourUnit {
  run.battle!.units[slot] = unit;
  return unit;
}

export function act(run: TourRunState, action: TourAction): TourRunState {
  const res = applyTourAction(run, action);
  if (!res.ok) throw new Error(`行动失败（${action.type}）：${res.error}`);
  return res.state;
}

export function tryAct(run: TourRunState, action: TourAction): { ok: boolean; error?: string; state?: TourRunState } {
  const res = applyTourAction(run, action);
  if (res.ok) return { ok: true, state: res.state };
  return { ok: false, error: res.error };
}

/** 结束回合并在需要时自动选择迎击角色（默认总是选第一个合法候选） */
export function endTurnWithIntercept(
  run: TourRunState,
  chooser: (candidates: string[], pressure: number, round: number) => string = (c) => c[0],
): TourRunState {
  let cur = act(run, { type: 'END_TURN' });
  let round = 0;
  while (cur.battle && cur.battle.pending?.kind === 'intercept' && round < 20) {
    const p = cur.battle.pending;
    const pick = chooser(p.candidates, p.pressure, round);
    cur = act(cur, { type: 'RESOLVE_INTERCEPT', unitUid: pick });
    round += 1;
  }
  return cur;
}
