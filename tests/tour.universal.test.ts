import { describe, expect, it } from 'vitest';
import {
  DRINK_MAP,
  ITEM_MAP,
  PLANS,
  PLAN_MAP,
  atkOf,
  createTourBattle,
  createTourRun,
  defOf,
  emptyArchive,
  goodsPrice,
  removeCardPrice,
  restHealAmount,
  restHealPercent,
  trainPrice,
  removeAccidentPrice,
} from '../src/game/tour';
import type { TourMapNode, TourRunState } from '../src/game/tour';
import { buildCodexEntries } from '../src/ui/TourCodexScreen';
import { act, endTurnWithIntercept, freshBattle, makeUnit, putUnit } from './tourTestKit';

const HERO = 'hero_nagisa';

function battleRun(
  items: string[] = [],
  opts: { aura?: number; maxAura?: number; plans?: string[]; drinks?: string[]; seed?: number } = {},
): TourRunState {
  const run = createTourRun(HERO, 0, opts.seed ?? 4242, emptyArchive(), 1000);
  run.items = [...items];
  run.plans = [...(opts.plans ?? [])];
  if (opts.drinks) run.drinks = [...opts.drinks];
  if (opts.aura !== undefined) run.aura = opts.aura;
  if (opts.maxAura !== undefined) run.maxAura = opts.maxAura;
  run.phase = 'battle';
  run.nodeCtx = { nodeId: 'test', type: 'performance', col: 0 };
  run.battle = createTourBattle(run, 'enemy_warmup_band', 'performance');
  return run;
}

function winBattle(run: TourRunState): TourRunState {
  const cur = act(run, { type: 'MULLIGAN', cardUids: [] });
  cur.battle!.units[0] = makeUnit('killer', 'basic_haruchun', false, 'attack', { baseAtk: 99999, enteredTurn: 0 });
  return act(cur, { type: 'DECLARE_ATTACK', attackerUid: 'killer' });
}

function startToMap(seed = 20261216): TourRunState {
  const run = createTourRun(HERO, 0, seed, emptyArchive(), 1000);
  const pick = run.planChoices[0];
  return structuredClone(act(run, { type: 'CHOOSE_PLAN', planId: pick }));
}

function findNode(run: TourRunState, type: TourMapNode['type']): { actNum: number; node: TourMapNode } {
  for (let actNum = 1; actNum <= 3; actNum += 1) {
    const node = run.maps[actNum - 1].nodes.find((n) => n.type === type);
    if (node) return { actNum, node };
  }
  throw new Error(`没有 ${type} 节点`);
}

function enterNode(run: TourRunState, actNum: number, node: TourMapNode): TourRunState {
  const r = structuredClone(run);
  r.act = actNum;
  r.column = node.col;
  r.currentNodeId = null;
  r.phase = 'map';
  r.nodeCtx = null;
  return act(r, { type: 'ENTER_NODE', nodeId: node.id });
}

describe('巡演通用补充：10 件通用道具', () => {
  it('新增道具 / 特调 / 企划案全部归通用，图鉴同步显示「通用」标签', () => {
    const newItems = [
      'item_thermos',
      'item_energy_bar',
      'item_colored_balls',
      'item_whistle',
      'item_hourglass',
      'item_low_sigil',
      'item_first_aid',
      'item_membership',
      'item_vending',
      'item_encore_ticket',
    ];
    for (const id of newItems) expect(ITEM_MAP[id].affinity, id).toBe('white');
    const newDrinks = [
      'drink_warm_spray',
      'drink_fizz_soda',
      'drink_stage_incense',
      'drink_mute_spray',
      'drink_pop_candy',
      'drink_clear_spray',
      'drink_wake_coffee',
      'drink_pear_soup',
    ];
    for (const id of newDrinks) expect(DRINK_MAP[id].affinity, id).toBe('white');
    for (const id of ['plan_fast_start', 'plan_hype', 'plan_frugal', 'plan_home_field', 'plan_hotblood']) {
      expect(PLAN_MAP[id].affinity, id).toBe('white');
    }
    expect(PLANS).toHaveLength(11);
    const entries = buildCodexEntries(emptyArchive());
    const tagsOf = (id: string) => entries.find((e) => e.id === id)?.tags ?? [];
    expect(tagsOf('item_thermos')).toContain('通用');
    expect(tagsOf('item_encore_ticket')).toContain('通用');
    expect(tagsOf('drink_pear_soup')).toContain('通用');
    expect(tagsOf('plan_hotblood')).toContain('通用');
  });

  it('保温杯：每场战斗胜利后回复 500 点气场（不超过上限）', () => {
    const run = winBattle(battleRun(['item_thermos'], { aura: 5000, maxAura: 8000 }));
    expect(run.phase).toBe('offer');
    expect(run.aura).toBe(5500);
    // 接近上限时只回复到上限
    const capped = winBattle(battleRun(['item_thermos'], { aura: 7900, maxAura: 8000 }));
    expect(capped.aura).toBe(8000);
  });

  it('能量棒：胜利时气场不高于上限 50% 才额外回复 900；与保温杯可叠加', () => {
    const low = winBattle(battleRun(['item_energy_bar'], { aura: 3000, maxAura: 8000 }));
    expect(low.aura).toBe(3900);
    const high = winBattle(battleRun(['item_energy_bar'], { aura: 5000, maxAura: 8000 }));
    expect(high.aura).toBe(5000);
    const both = winBattle(battleRun(['item_energy_bar', 'item_thermos'], { aura: 3000, maxAura: 8000 }));
    expect(both.aura).toBe(4400);
  });

  it('彩球：战斗开始时敌方获得 2 层破防', () => {
    const run = battleRun(['item_colored_balls']);
    expect(run.battle!.enemy.breakLayers).toBe(2);
    const plain = battleRun([]);
    expect(plain.battle!.enemy.breakLayers).toBe(0);
  });

  it('开场哨：第 1 回合己方全体角色舞台能力 +500，第 2 回合失效', () => {
    const run = freshBattle({ items: ['item_whistle'] });
    const u = putUnit(run, 0, makeUnit('u1', 'basic_haruchun', false, 'attack'));
    expect(atkOf(run, run.battle!, u)).toBe(u.baseAtk + 500);
    run.battle!.turn = 2;
    expect(atkOf(run, run.battle!, u)).toBe(u.baseAtk);
  });

  it('节拍沙漏：第 3 回合开始时抽 2 张牌并获得 1 层高扬', () => {
    const run = freshBattle({ items: ['item_hourglass'] });
    const t2 = endTurnWithIntercept(run);
    expect(t2.battle!.turn).toBe(2);
    expect(t2.battle!.goodMood).toBe(0);
    const t3 = endTurnWithIntercept(t2);
    expect(t3.battle!.turn).toBe(3);
    expect(t3.battle!.goodMood).toBe(1);
    // 第 3 回合正常抽 5 张 + 沙漏额外 2 张：手牌 5+2+1（敌方干扰塞入的怯场）
    expect(t3.battle!.hand.length).toBe(8);
  });

  it('逆境勋章：气场不高于上限 50% 时全体舞台能力 +600，高于 50% 不触发', () => {
    const low = freshBattle({ items: ['item_low_sigil'], aura: 4000, maxAura: 8000 });
    const u1 = putUnit(low, 0, makeUnit('u1', 'basic_haruchun', false, 'attack'));
    expect(atkOf(low, low.battle!, u1)).toBe(u1.baseAtk + 600);
    const high = freshBattle({ items: ['item_low_sigil'], aura: 4001, maxAura: 8000 });
    const u2 = putUnit(high, 0, makeUnit('u2', 'basic_haruchun', false, 'attack'));
    expect(atkOf(high, high.battle!, u2)).toBe(u2.baseAtk);
  });

  it('急救箱：战斗内外每饮用 1 杯特调都回复 400 点气场', () => {
    const inBattle = freshBattle({ items: ['item_first_aid'], aura: 5000, maxAura: 8000 });
    inBattle.drinks = ['drink_pear_soup'];
    const afterIn = act(inBattle, { type: 'USE_DRINK', index: 0 });
    expect(afterIn.aura).toBe(5000 + 1500 + 400);

    const outside = createTourRun(HERO, 0, 20261216, emptyArchive(), 1000);
    outside.items = ['item_first_aid'];
    outside.drinks = ['drink_pear_soup'];
    outside.aura = 2000;
    const afterOut = act(outside, { type: 'USE_DRINK', index: 0 });
    expect(afterOut.aura).toBe(2000 + 1500 + 400);
  });

  it('会员卡：事务所商品与服务价格 -20%（向下取整），可与地下厂牌叠加', () => {
    const run = createTourRun(HERO, 0, 20261216, emptyArchive(), 1000);
    run.items = ['item_membership'];
    expect(goodsPrice(run, 100)).toBe(80);
    expect(trainPrice(run)).toBe(32);
    expect(removeCardPrice(run)).toBe(36);
    expect(removeAccidentPrice(run)).toBe(16);
    run.plans = ['plan_indie_label'];
    expect(trainPrice(run)).toBe(16); // floor(40/2)=20 → ×0.8=16
    expect(removeCardPrice(run)).toBe(17); // floor(45/2)=22 → ×0.8=floor(17.6)=17
    const plain = createTourRun(HERO, 0, 20261216, emptyArchive(), 1000);
    plain.items = [];
    expect(goodsPrice(plain, 100)).toBe(100);
    expect(trainPrice(plain)).toBe(40);
  });

  it('自动贩卖机：每次进入事务所获得 1 杯随机特调；特调栏已满则转化为 25 星屑', () => {
    const base = startToMap();
    base.items = ['item_vending'];
    const { actNum, node } = findNode(base, 'shop');
    const inShop = enterNode(base, actNum, node);
    expect(inShop.phase).toBe('shop');
    expect(inShop.drinks).toHaveLength(1);
    expect(inShop.lastOutcome).toContain('自动贩卖机');

    const full = startToMap();
    full.items = ['item_vending'];
    full.drinks = ['drink_mint', 'drink_mint', 'drink_mint'];
    const stardustBefore = full.stardust;
    const inFull = enterNode(full, actNum, node);
    expect(inFull.drinks).toHaveLength(3);
    expect(inFull.stardust).toBe(stardustBefore + 25);

    const noMachine = startToMap();
    noMachine.items = [];
    const noDrink = enterNode(noMachine, actNum, node);
    expect(noDrink.drinks).toHaveLength(0);
  });

  it('安可券：每局一次，战斗中气场归零以 2000 点继续；同局第二次归零仍失败', () => {
    const run = freshBattle({ items: ['item_encore_ticket'], aura: 500, maxAura: 8000 });
    const saved = endTurnWithIntercept(run);
    expect(saved.aura).toBe(2000);
    expect(saved.phase).toBe('battle');
    expect(saved.battle!.winner).toBeNull();
    expect(saved.runFlags?.encoreUsed).toBe(true);
    // 第二次归零：不再触发
    const again = structuredClone(saved);
    again.aura = 500;
    again.battle!.enemy.intentIndex = 0; // 压力 1500
    const dead = endTurnWithIntercept(again);
    expect(dead.phase).toBe('result');
    expect(dead.result?.result).toBe('defeat');
  });
});

describe('巡演通用补充：8 种通用特调', () => {
  it('暖身喷雾 / 弹跳汽水：本回合全体角色舞台经验 / 舞台能力 +800，下回合重置', () => {
    const run = freshBattle({ drinks: ['drink_warm_spray'] });
    const u = putUnit(run, 0, makeUnit('u1', 'basic_haruchun', false, 'defense'));
    const defBefore = defOf(run, run.battle!, u);
    const after = act(run, { type: 'USE_DRINK', index: 0 });
    expect(after.battle!.units[0]!.tempDef).toBe(800);
    expect(defOf(after, after.battle!, after.battle!.units[0]!)).toBe(defBefore + 800);
    const next = endTurnWithIntercept(after);
    expect(next.battle!.units[0]!.tempDef).toBe(0);

    const run2 = freshBattle({ drinks: ['drink_fizz_soda'] });
    const u2 = putUnit(run2, 0, makeUnit('u2', 'basic_haruchun', false, 'attack'));
    const atkBefore = atkOf(run2, run2.battle!, u2);
    const after2 = act(run2, { type: 'USE_DRINK', index: 0 });
    expect(after2.battle!.units[0]!.tempAtk).toBe(800);
    expect(atkOf(after2, after2.battle!, after2.battle!.units[0]!)).toBe(atkBefore + 800);
  });

  it('台前香薰 / 消音喷雾：敌方获得 2 层破防 / 2 层虚弱', () => {
    const breakRun = freshBattle({ drinks: ['drink_stage_incense'] });
    const afterBreak = act(breakRun, { type: 'USE_DRINK', index: 0 });
    expect(afterBreak.battle!.enemy.breakLayers).toBe(2);

    const weakRun = freshBattle({ drinks: ['drink_mute_spray'] });
    const afterWeak = act(weakRun, { type: 'USE_DRINK', index: 0 });
    expect(afterWeak.battle!.enemy.weakLayers).toBe(2);
  });

  it('跳跳糖：对敌方造成 800 点声势伤害（受高扬 / 破防加成）', () => {
    const plain = freshBattle({ drinks: ['drink_pop_candy'] });
    const a1 = act(plain, { type: 'USE_DRINK', index: 0 });
    expect(a1.battle!.enemy.momentum).toBe(3000 - 800);

    const mood = freshBattle({ drinks: ['drink_pop_candy'], goodMood: 1 });
    const a2 = act(mood, { type: 'USE_DRINK', index: 0 });
    expect(a2.battle!.enemy.momentum).toBe(3000 - 1200);

    const brk = freshBattle({ drinks: ['drink_pop_candy'] });
    brk.battle!.enemy.breakLayers = 1;
    const a3 = act(brk, { type: 'USE_DRINK', index: 0 });
    expect(a3.battle!.enemy.momentum).toBe(3000 - 1200);
  });

  it('清扫喷雾：将手牌中所有事故牌除外（不进入弃牌堆、不触发回合结束惩罚）', () => {
    const run = freshBattle({
      drinks: ['drink_clear_spray'],
      hand: ['accident_stagefright', 'accident_offkey', 'basic_haruchun'],
    });
    const after = act(run, { type: 'USE_DRINK', index: 0 });
    expect(after.battle!.hand.map((c) => c.cardId)).toEqual(['basic_haruchun']);
    expect(after.battle!.banished.map((c) => c.cardId).sort()).toEqual(['accident_offkey', 'accident_stagefright']);
    expect(after.battle!.discard).toHaveLength(0);
  });

  it('醒神咖啡：自己的回合抽 3 张牌', () => {
    const run = freshBattle({ drinks: ['drink_wake_coffee'] });
    const after = act(run, { type: 'USE_DRINK', index: 0 });
    expect(after.battle!.hand).toHaveLength(3);
    expect(after.drinks).toHaveLength(0);
  });

  it('冰糖雪梨：任意时机回复 1500 点气场（战斗外 / 战斗内均可）', () => {
    const outside = createTourRun(HERO, 0, 20261216, emptyArchive(), 1000);
    outside.drinks = ['drink_pear_soup'];
    outside.aura = 3000;
    const afterOut = act(outside, { type: 'USE_DRINK', index: 0 });
    expect(afterOut.aura).toBe(4500);
    expect(afterOut.drinks).toHaveLength(0);

    const inBattle = freshBattle({ drinks: ['drink_pear_soup'], aura: 3000, maxAura: 8000 });
    const afterIn = act(inBattle, { type: 'USE_DRINK', index: 0 });
    expect(afterIn.aura).toBe(4500);
  });
});

describe('巡演通用补充：5 个通用企划案', () => {
  it('速攻开场：第 1 回合可额外进行 1 次常规登场；休息回复降为 15%', () => {
    const run = battleRun([], { plans: ['plan_fast_start'] });
    const after = act(run, { type: 'MULLIGAN', cardUids: [] });
    expect(after.battle!.turn).toBe(1);
    expect(after.battle!.summonsLeft).toBe(2);
    const control = act(battleRun([]), { type: 'MULLIGAN', cardUids: [] });
    expect(control.battle!.summonsLeft).toBe(1);

    const rest = createTourRun(HERO, 0, 20261216, emptyArchive(), 1000);
    rest.plans = ['plan_fast_start'];
    expect(restHealPercent(rest)).toBeCloseTo(0.15);
    expect(restHealAmount(rest)).toBe(Math.ceil(8000 * 0.15));
    rest.plans = ['plan_fast_start', 'plan_traffic'];
    expect(restHealPercent(rest)).toBeCloseTo(0.15);
  });

  it('饥饿营销：战斗胜利星屑 +40%，外景事件粉丝 -50%', () => {
    const seed = 777;
    const base = winBattle(battleRun([], { seed }));
    const hyped = winBattle(battleRun([], { plans: ['plan_hype'], seed }));
    expect(hyped.phase).toBe('offer');
    expect(hyped.stardust).toBe(Math.floor(base.stardust * 1.4));

    const plainEvent = createTourRun(HERO, 0, 20261216, emptyArchive(), 1000);
    plainEvent.phase = 'event';
    plainEvent.eventCtx = { eventId: 'event_street_live' };
    const plainDone = act(plainEvent, { type: 'EVENT_CHOICE', optionIndex: 0 });
    expect(plainDone.fans).toBe(10);

    const hypeEvent = createTourRun(HERO, 0, 20261216, emptyArchive(), 1000);
    hypeEvent.phase = 'event';
    hypeEvent.eventCtx = { eventId: 'event_street_live' };
    hypeEvent.plans = ['plan_hype'];
    const hypeDone = act(hypeEvent, { type: 'EVENT_CHOICE', optionIndex: 0 });
    expect(hypeDone.fans).toBe(5);
  });

  it('精算经营：事务所价格 -20%，战斗胜利星屑 -20%', () => {
    const run = createTourRun(HERO, 0, 20261216, emptyArchive(), 1000);
    run.plans = ['plan_frugal'];
    expect(goodsPrice(run, 100)).toBe(80);
    expect(trainPrice(run)).toBe(32);
    expect(removeCardPrice(run)).toBe(36);

    const seed = 778;
    const base = winBattle(battleRun([], { seed }));
    const frugal = winBattle(battleRun([], { plans: ['plan_frugal'], seed }));
    expect(frugal.stardust).toBe(Math.floor(base.stardust * 0.8));
  });

  it('主场优势：敌方声势 +8%；第 1 回合全体 +300/+300（第 2 回合失效）', () => {
    const control = battleRun([]);
    const home = battleRun([], { plans: ['plan_home_field'] });
    expect(control.battle!.enemy.maxMomentum).toBe(3000);
    expect(home.battle!.enemy.maxMomentum).toBe(Math.round(3000 * 1.08));

    const run = freshBattle({ plans: ['plan_home_field'] });
    const u = putUnit(run, 0, makeUnit('u1', 'basic_haruchun', false, 'attack'));
    expect(atkOf(run, run.battle!, u)).toBe(u.baseAtk + 300);
    expect(defOf(run, run.battle!, u)).toBe(u.baseDef + 300);
    run.battle!.turn = 2;
    expect(atkOf(run, run.battle!, u)).toBe(u.baseAtk);
    expect(defOf(run, run.battle!, u)).toBe(u.baseDef);
  });

  it('热血舞台：选择时最大气场 -1000；气场不高于上限 50% 时全体舞台能力 +500', () => {
    const created = createTourRun(HERO, 0, 20261216, emptyArchive(), 1000);
    created.planChoices = ['plan_hotblood'];
    const picked = act(created, { type: 'CHOOSE_PLAN', planId: 'plan_hotblood' });
    expect(picked.maxAura).toBe(7000);
    expect(picked.aura).toBe(7000);
    expect(picked.plans).toContain('plan_hotblood');

    const low = freshBattle({ plans: ['plan_hotblood'], aura: 3500, maxAura: 7000 });
    const u1 = putUnit(low, 0, makeUnit('u1', 'basic_haruchun', false, 'attack'));
    expect(atkOf(low, low.battle!, u1)).toBe(u1.baseAtk + 500);
    const high = freshBattle({ plans: ['plan_hotblood'], aura: 3600, maxAura: 7000 });
    const u2 = putUnit(high, 0, makeUnit('u2', 'basic_haruchun', false, 'attack'));
    expect(atkOf(high, high.battle!, u2)).toBe(u2.baseAtk);
  });
});
