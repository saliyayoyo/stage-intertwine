import { describe, expect, it } from 'vitest';
import { makeUnit } from './tourTestKit';
import {
  ARCHIVE_STORAGE_KEY,
  RUN_STORAGE_KEY,
  applyTourAction,
  clearTourRun,
  computeUnlocks,
  createTourRun,
  emptyArchive,
  evaluateRunResult,
  generateCardChoices,
  loadArchive,
  loadTourRun,
  removeAccidentPrice,
  removeCardPrice,
  restHealAmount,
  restHealPercent,
  rewardChoiceCount,
  saveArchive,
  saveTourRun,
  settleTourRun,
  trainPrice,
  goodsPrice,
  tourCardInfo,
  STARTER_HERO_CARDS,
} from '../src/game/tour';
import type {
  RunResultKind,
  TourAction,
  TourArchiveState,
  TourMapNode,
  TourRecord,
  TourRunState,
} from '../src/game/tour';

// ───────────────────────── 测试辅助 ─────────────────────────

function newRun(seed = 20261216, heroId = 'hero_nagisa', archive: TourArchiveState = emptyArchive(), difficulty = 0): TourRunState {
  return createTourRun(heroId, difficulty, seed, archive, 1000);
}

function act(run: TourRunState, action: TourAction): TourRunState {
  const res = applyTourAction(run, action);
  if (!res.ok) throw new Error(`行动失败（${action.type}）：${res.error}`);
  return res.state;
}

function tryAct(run: TourRunState, action: TourAction): { ok: boolean; error?: string; state?: TourRunState } {
  const res = applyTourAction(run, action);
  if (res.ok) return { ok: true, state: res.state };
  return { ok: false, error: res.error };
}

function startToMap(seed = 20261216, heroId = 'hero_nagisa'): TourRunState {
  const run = newRun(seed, heroId);
  // 固定选择「实力至上」（不影响战斗 / 奖励 / 休整），需要验证其他企划案时单独覆盖 plans
  const pick = run.planChoices.includes('plan_strength') ? 'plan_strength' : run.planChoices[0];
  return act(run, { type: 'CHOOSE_PLAN', planId: pick });
}

function findNode(run: TourRunState, type: TourMapNode['type'], actNum = 1): TourMapNode {
  const map = run.maps[actNum - 1];
  const node = map.nodes.find((n) => n.type === type);
  if (!node) throw new Error(`第 ${actNum} 幕没有 ${type} 节点（seed=${run.seed}）`);
  return node;
}

function jumpTo(run: TourRunState, actNum: number, col: number): void {
  run.act = actNum;
  run.column = col;
  run.currentNodeId = null;
  run.phase = 'map';
  run.nodeCtx = null;
}

function enter(run: TourRunState, actNum: number, node: TourMapNode): TourRunState {
  const r = structuredClone(run);
  jumpTo(r, actNum, node.col);
  return act(r, { type: 'ENTER_NODE', nodeId: node.id });
}

function withSp(run: TourRunState, actNum: number, nodeId: string, sp: boolean): TourRunState {
  const r = structuredClone(run);
  const n = r.maps[actNum - 1].nodes.find((x) => x.id === nodeId);
  if (n) n.sp = sp;
  return r;
}

/** 秒杀当前战斗（把敌方声势一次性打到 0），返回结算后的状态（通常为 offer） */
function winCurrentBattle(run: TourRunState): TourRunState {
  let cur = act(run, { type: 'MULLIGAN', cardUids: [] });
  cur.battle!.units[0] = makeUnit('killer', 'basic_haruchun', false, 'attack', { baseAtk: 99999, enteredTurn: 0 });
  return act(cur, { type: 'DECLARE_ATTACK', attackerUid: 'killer' });
}

function recordFor(
  heroId: string,
  opts: { result: RunResultKind; difficulty?: number; bosses: number[]; actReached?: number },
): TourRecord {
  return {
    id: `rec_${heroId}_${opts.result}_${opts.difficulty ?? 0}_${opts.bosses.join('')}`,
    at: 1,
    heroId,
    difficulty: opts.difficulty ?? 0,
    result: opts.result,
    actReached: opts.actReached ?? 3,
    bossesDefeated: opts.bosses,
    rating: 'A',
    score: 800,
    fans: 100,
    stats: { vo: 4, da: 4, vi: 0 },
    deck: [],
    items: [],
    seed: 7,
    durationMs: 0,
  };
}

function archiveWith(records: TourRecord[]): TourArchiveState {
  return { version: 1, records };
}

const LEGEND_ARCHIVE = archiveWith(
  ['hero_nagisa', 'hero_rinne', 'hero_mio', 'hero_kihou'].map((h) => recordFor(h, { result: 'clear', bosses: [1, 2, 3] })),
);

// ───────────────────────── 开场 ─────────────────────────

describe('巡演开局：Center / 难度 / 初始状态', () => {
  it('初始状态：气场 8000、星屑 / 粉丝 / 属性为 0、10 张初始牌组、专属初始道具、企划案三选一', () => {
    for (const hero of [
      { id: 'hero_nagisa', item: 'item_heart_bento', sig: 'nagisa_cook' },
      { id: 'hero_rinne', item: 'item_stick_box', sig: 'rinne_flash_thunder' },
      { id: 'hero_mio', item: 'item_tuner', sig: 'blue_harmony_cheng' },
      { id: 'hero_kihou', item: 'item_backstage_notes', sig: 'kihou_fog_moon' },
    ]) {
      const run = newRun(20261216, hero.id);
      expect(run.aura).toBe(8000);
      expect(run.maxAura).toBe(8000);
      expect(run.stardust).toBe(0);
      expect(run.fans).toBe(0);
      expect(run.stats).toEqual({ vo: 0, da: 0, vi: 0 });
      expect(run.drinks).toEqual([]);
      expect(run.items).toEqual([hero.item]);
      expect(run.deck).toHaveLength(10);
      expect(run.deck.filter((c) => c.cardId === 'basic_haruchun')).toHaveLength(3);
      expect(run.deck.filter((c) => c.cardId === 'staff_rin')).toHaveLength(3);
      expect(run.deck.filter((c) => c.cardId === 'rehearsal_time')).toHaveLength(2);
      for (const id of STARTER_HERO_CARDS[hero.id]) {
        expect(run.deck.filter((c) => c.cardId === id)).toHaveLength(1);
      }
      expect(run.phase).toBe('plan');
      expect(run.plans).toEqual([]);
      expect(run.act).toBe(1);
      expect(run.column).toBe(0);
      expect(run.currentNodeId).toBeNull();
      expect(run.maps).toHaveLength(3);
      expect(run.planChoices).toHaveLength(3);
      expect(new Set(run.planChoices).size).toBe(3);
      expect(run.planChoices.every((id) => run.unlocks.plans.includes(id))).toBe(true);
      expect(run.unlocks.tier).toBe('trainee');
      expect(run.difficulty).toBe(0);
    }
  });

  it('难度受档案限制：见习只能选 0 级；明星最高 4 级；传说 5 级', () => {
    expect(newRun(1, 'hero_nagisa', emptyArchive(), 5).difficulty).toBe(0);
    const starArchive = archiveWith([
      recordFor('hero_nagisa', { result: 'clear', bosses: [1, 2, 3] }),
      recordFor('hero_rinne', { result: 'clear', bosses: [1, 2, 3] }),
    ]);
    expect(computeUnlocks(starArchive).maxDifficulty).toBe(4);
    expect(newRun(1, 'hero_nagisa', starArchive, 5).difficulty).toBe(4);
    expect(newRun(1, 'hero_nagisa', LEGEND_ARCHIVE, 5).difficulty).toBe(5);
  });

  it('企划案：三选一写入 plans / pickedPlans 并进入日程表；非法企划案被拒绝', () => {
    const run = newRun();
    const bad = tryAct(run, { type: 'CHOOSE_PLAN', planId: 'plan_variety' });
    expect(bad.ok).toBe(false);
    const pick = run.planChoices[0];
    const after = act(run, { type: 'CHOOSE_PLAN', planId: pick });
    expect(after.phase).toBe('map');
    expect(after.column).toBe(0);
    expect(after.plans).toEqual([pick]);
    expect(after.pickedPlans).toEqual([pick]);
    expect(after.planChoices).toEqual([]);
  });

  it('企划案即时效果：稳健经营 +1000 上限并回复；地下厂牌 -1000 上限并同步当前气场', () => {
    const run = newRun();
    run.planChoices = ['plan_steady'];
    const steady = act(run, { type: 'CHOOSE_PLAN', planId: 'plan_steady' });
    expect(steady.maxAura).toBe(9000);
    expect(steady.aura).toBe(9000);

    const run2 = newRun();
    run2.planChoices = ['plan_indie_label'];
    run2.aura = 7500;
    const indie = act(run2, { type: 'CHOOSE_PLAN', planId: 'plan_indie_label' });
    expect(indie.maxAura).toBe(7000);
    expect(indie.aura).toBe(7000);
  });
});

// ───────────────────────── 战斗节点与奖励 ─────────────────────────

describe('巡演流程：演出 / 加演 / Boss 与卡牌奖励', () => {
  it('第 1 列只能进入演出节点；进入后创建战斗（战斗开始调度 → 回合 1）', () => {
    const run = startToMap();
    const perf = findNode(run, 'performance', 1);
    const bad = tryAct(run, { type: 'ENTER_NODE', nodeId: 'not-exist' });
    expect(bad.ok).toBe(false);
    const inBattle = act(run, { type: 'ENTER_NODE', nodeId: perf.id });
    expect(inBattle.phase).toBe('battle');
    expect(inBattle.nodeCtx).toMatchObject({ nodeId: perf.id, type: 'performance' });
    expect(inBattle.battle!.stage).toBe('mulligan');
    expect(inBattle.battle!.hand).toHaveLength(5); // 和泉渚初始道具「心形便当盒」：起手 4 + 1
    const playing = act(inBattle, { type: 'MULLIGAN', cardUids: [] });
    expect(playing.battle!.stage).toBe('player');
    expect(playing.battle!.turn).toBe(1);
    expect(playing.battle!.hand).toHaveLength(6); // 起手 5 + 第 1 回合抽 1
  });

  it('战斗开始调度：选择任意张手牌洗回并重抽等量', () => {
    const run = startToMap();
    const perf = findNode(run, 'performance', 1);
    const inBattle = act(run, { type: 'ENTER_NODE', nodeId: perf.id });
    const chosen = inBattle.battle!.hand.slice(0, 2).map((c) => c.uid);
    const after = act(inBattle, { type: 'MULLIGAN', cardUids: chosen });
    expect(after.battle!.stage).toBe('player');
    expect(after.battle!.hand).toHaveLength(6);
    expect(after.battle!.deck).toHaveLength(4); // 牌库 10：手牌 5 + 牌库 5；洗回 2 重抽 2 仍为 5；回合开始再抽 1 → 4
  });

  it('演出胜利：星屑 12–18、粉丝 +10、卡牌三选一（可跳过）；选中卡牌加入牌组并推进到下一列', () => {
    const run = startToMap();
    const perf = findNode(run, 'performance', 1);
    const inBattle = act(run, { type: 'ENTER_NODE', nodeId: perf.id });
    const done = winCurrentBattle(inBattle);
    expect(done.phase).toBe('offer');
    expect(done.battle).toBeNull();
    expect(done.offer!.kind).toBe('battle');
    expect(done.offer!.choices).toHaveLength(3);
    expect(new Set(done.offer!.choices).size).toBe(3);
    expect(done.offer!.choices.every((id) => tourCardInfo(id)!.isKey !== true)).toBe(true);
    expect(done.stardust).toBeGreaterThanOrEqual(12);
    expect(done.stardust).toBeLessThanOrEqual(18);
    expect(done.fans).toBe(10);

    const picked = done.offer!.choices[0];
    const afterPick = act(done, { type: 'PICK_OFFER', cardId: picked });
    expect(afterPick.phase).toBe('map');
    expect(afterPick.column).toBe(1);
    expect(afterPick.currentNodeId).toBe(perf.id);
    expect(afterPick.deck).toHaveLength(11);
    expect(afterPick.deck.some((c) => c.cardId === picked)).toBe(true);
    expect(afterPick.offer).toBeNull();

    // 跳过不拿牌
    const skip = act(done, { type: 'PICK_OFFER', cardId: null });
    expect(skip.phase).toBe('map');
    expect(skip.deck).toHaveLength(10);
  });

  it('稳健经营 / 难度 3：卡牌奖励改为二选一（不叠加）', () => {
    const steady = startToMap();
    steady.plans = ['plan_steady'];
    const perf = findNode(steady, 'performance', 1);
    const done = winCurrentBattle(act(steady, { type: 'ENTER_NODE', nodeId: perf.id }));
    expect(done.offer!.choices).toHaveLength(2);
    expect(done.offer!.title).toContain('2 选 1');
    expect(rewardChoiceCount(steady)).toBe(2);

    const hard = startToMap();
    hard.difficulty = 3;
    const perfNode = findNode(hard, 'performance', 1);
    const doneHard = winCurrentBattle(act(hard, { type: 'ENTER_NODE', nodeId: perfNode.id }));
    expect(doneHard.offer!.choices).toHaveLength(2);
    // 稳健经营 + 难度 3 同时存在仍为二选一（不叠加）
    expect(rewardChoiceCount({ ...hard, plans: ['plan_steady'] })).toBe(2);
  });

  it('加演（精英）：星屑 25–30、粉丝 +25、掉落 1 件演出道具、卡牌奖励高稀有度权重', () => {
    const run = startToMap();
    const elite = findNode(run, 'elite', 1);
    const inBattle = enter(run, 1, elite);
    expect(inBattle.battle!.nodeKind).toBe('elite');
    expect(inBattle.battle!.enemy.maxMomentum).toBe(5000);
    const done = winCurrentBattle(inBattle);
    expect(done.phase).toBe('offer');
    expect(done.offer!.kind).toBe('elite');
    expect(done.stardust).toBeGreaterThanOrEqual(25);
    expect(done.stardust).toBeLessThanOrEqual(30);
    expect(done.fans).toBe(25);
    expect(done.items).toHaveLength(2);
    expect(done.offer!.rewardsText).toContain('演出道具');
    expect(done.offer!.choices).toHaveLength(3);
  });

  it('Boss：星屑 40–50、粉丝 +50、稀有牌三选一；击败后进入下一幕（+1000 气场并重新三选一企划案）', () => {
    const run = startToMap();
    const boss = findNode(run, 'boss', 1);
    const r = structuredClone(run);
    r.aura = 5000;
    const inBattle = enter(r, 1, boss);
    expect(inBattle.battle!.nodeKind).toBe('boss');
    expect(inBattle.battle!.enemy.name).toBe('Livehouse 压轴夜');
    const done = winCurrentBattle(inBattle);
    expect(done.phase).toBe('offer');
    expect(done.offer!.kind).toBe('boss');
    expect(done.offer!.title).toContain('稀有牌');
    expect(done.fans).toBe(50);
    expect(done.stardust).toBeGreaterThanOrEqual(40);
    expect(done.stardust).toBeLessThanOrEqual(50);
    // Boss 奖励在见习档以 R 为主（没有已解锁 SR）
    expect(done.offer!.choices.every((id) => tourCardInfo(id)!.rarity === 'R')).toBe(true);

    const nextAct = act(done, { type: 'PICK_OFFER', cardId: null });
    expect(nextAct.phase).toBe('plan');
    expect(nextAct.act).toBe(2);
    expect(nextAct.column).toBe(0);
    expect(nextAct.currentNodeId).toBeNull();
    expect(nextAct.aura).toBe(5000 + 1000);
    expect(nextAct.planChoices).toHaveLength(2); // 3 个见习企划案中已选 1 个
    expect(nextAct.planChoices.every((id) => !nextAct.pickedPlans.includes(id))).toBe(true);
    expect(nextAct.pickedPlans).toHaveLength(1);
  });

  it('巡演巴士模型：进入下一幕时额外回复 1000 点气场', () => {
    const run = startToMap();
    const boss = findNode(run, 'boss', 1);
    const r = structuredClone(run);
    r.aura = 5000;
    r.items.push('item_tour_bus');
    const done = winCurrentBattle(enter(r, 1, boss));
    const nextAct = act(done, { type: 'PICK_OFFER', cardId: null });
    expect(nextAct.aura).toBe(5000 + 2000);
  });

  it('第 3 幕 Boss 胜利并领取奖励 → 终场评价（通关），bossesDefeated = [1,2,3]', () => {
    const run = startToMap();
    const boss3 = findNode(run, 'boss', 3);
    const r = structuredClone(run);
    r.act = 3;
    r.fans = 200;
    r.stats = { vo: 6, da: 4, vi: 2 };
    const done = winCurrentBattle(enter(r, 3, boss3));
    expect(done.fans).toBe(250);
    const result = act(done, { type: 'PICK_OFFER', cardId: null });
    expect(result.phase).toBe('result');
    expect(result.result!.result).toBe('clear');
    expect(result.result!.bossesDefeated).toEqual([1, 2, 3]);
    expect(result.result!.fansTerm).toBe(250);
    expect(result.result!.statsTerm).toBe(12 * 30);
    expect(result.result!.score).toBe(result.result!.fansTerm + result.result!.statsTerm + result.result!.auraTerm);
    expect(result.result!.rating).toBeDefined();
    // 已结束的巡演拒绝继续行动
    const blocked = tryAct(result, { type: 'ABANDON' });
    expect(blocked.ok).toBe(false);
  });

  it('战斗失败 → 气场归零、本局中止（result=defeat），已击败的幕数记入 bossesDefeated', () => {
    const run = startToMap();
    const perf = findNode(run, 'performance', 1);
    let inBattle = act(run, { type: 'ENTER_NODE', nodeId: perf.id });
    inBattle = act(inBattle, { type: 'MULLIGAN', cardUids: [] });
    inBattle.aura = 200;
    const defeated = act(inBattle, { type: 'END_TURN' });
    expect(defeated.phase).toBe('result');
    expect(defeated.result!.result).toBe('defeat');
    expect(defeated.result!.bossesDefeated).toEqual([]);
    expect(defeated.aura).toBe(0);

    // 第 2 幕失败：记录已击败第 1 幕 Boss
    const run2 = startToMap();
    run2.act = 2;
    const perf2 = findNode(run2, 'performance', 2);
    let b2 = act(run2, { type: 'ENTER_NODE', nodeId: perf2.id });
    b2 = act(b2, { type: 'MULLIGAN', cardUids: [] });
    b2.aura = 100;
    const d2 = act(b2, { type: 'END_TURN' });
    expect(d2.phase).toBe('result');
    expect(d2.result!.bossesDefeated).toEqual([1]);
  });

  it('放弃巡演 → result=aborted', () => {
    const run = startToMap();
    const aborted = act(run, { type: 'ABANDON' });
    expect(aborted.phase).toBe('result');
    expect(aborted.result!.result).toBe('aborted');
    expect(aborted.aura).toBe(8000);
  });

  it('奖励中的 KEY 限制：每局最多持有 1 张 KEY', () => {
    const run = startToMap();
    run.phase = 'offer';
    run.offer = { kind: 'battle', title: '测试', choices: ['red_center_sayo'], allowSkip: true };
    run.deck.push({ uid: 'key1', cardId: 'red_center_sayo', upgraded: false });
    const bad = tryAct(run, { type: 'PICK_OFFER', cardId: 'red_center_sayo' });
    expect(bad.ok).toBe(false);
    expect(bad.error).toContain('KEY');
    // 未持有 KEY 时可正常获得
    const okRun = startToMap();
    okRun.phase = 'offer';
    okRun.offer = { kind: 'battle', title: '测试', choices: ['red_center_sayo'], allowSkip: true };
    const ok = act(okRun, { type: 'PICK_OFFER', cardId: 'red_center_sayo' });
    expect(ok.deck.some((c) => c.cardId === 'red_center_sayo')).toBe(true);
  });

  it('难度 2：战斗星屑获取 -20%；口碑路线：星屑 -25%、外景粉丝 +50%', () => {
    const normal = startToMap();
    const perf = findNode(normal, 'performance', 1);
    const d0 = winCurrentBattle(act(normal, { type: 'ENTER_NODE', nodeId: perf.id }));
    expect(d0.stardust).toBeGreaterThanOrEqual(12);
    expect(d0.stardust).toBeLessThanOrEqual(18);

    const hard = startToMap();
    hard.difficulty = 2;
    const perf2 = findNode(hard, 'performance', 1);
    const d2 = winCurrentBattle(act(hard, { type: 'ENTER_NODE', nodeId: perf2.id }));
    expect(d2.stardust).toBeGreaterThanOrEqual(9);
    expect(d2.stardust).toBeLessThanOrEqual(14);
    expect(d2.fans).toBe(10);

    const word = startToMap();
    word.plans = ['plan_word_of_mouth'];
    const perf3 = findNode(word, 'performance', 1);
    const dw = winCurrentBattle(act(word, { type: 'ENTER_NODE', nodeId: perf3.id }));
    expect(dw.stardust).toBeGreaterThanOrEqual(9);
    expect(dw.stardust).toBeLessThanOrEqual(13);
  });
});

// ───────────────────────── 排练 / 休整 / 外景 / 物资 ─────────────────────────

describe('巡演流程：排练节点（属性 +2 / 最高项奖励 / SP 排练）', () => {
  it('排练：选择属性 +2；选择当前最高项（并列亦可）额外回复 200 气场；上限 12', () => {
    const base = startToMap();
    const node = findNode(base, 'rehearsal', 1);
    const r = withSp(base, 1, node.id, false);
    r.aura = 5000;
    r.plans = [];
    const inNode = enter(r, 1, node);
    expect(inNode.phase).toBe('rehearsal');
    const after = act(inNode, { type: 'REHEARSAL_CHOICE', stat: 'vo' });
    expect(after.stats.vo).toBe(2);
    expect(after.aura).toBe(5200); // 并列最高项，额外回复 200
    expect(after.phase).toBe('map');
    expect(after.column).toBe(node.col + 1);
  });

  it('选择的不是当前最高项时不回复；实力至上每次排练额外 +1；属性不超过 12', () => {
    const base = startToMap();
    const node = findNode(base, 'rehearsal', 1);
    const r = withSp(base, 1, node.id, false);
    r.aura = 5000;
    r.plans = [];
    r.stats = { vo: 4, da: 2, vi: 0 };
    const after = act(enter(r, 1, node), { type: 'REHEARSAL_CHOICE', stat: 'da' });
    expect(after.stats.da).toBe(4);
    expect(after.maxAura).toBe(8400); // 舞蹈 +2 → 气场上限 +400
    expect(after.aura).toBe(5400); // 同步回复 400

    const r2 = withSp(base, 1, node.id, false);
    r2.plans = ['plan_strength'];
    r2.stats = { vo: 10, da: 0, vi: 0 };
    const after2 = act(enter(r2, 1, node), { type: 'REHEARSAL_CHOICE', stat: 'vo' });
    expect(after2.stats.vo).toBe(12); // 10 + (2+1) 但封顶 12
  });

  it('SP 排练：属性 +3 并从 2 张匹配演出类型的巡演牌中二选一（可跳过）', () => {
    const base = startToMap();
    const node = findNode(base, 'rehearsal', 1);
    const r = withSp(base, 1, node.id, true);
    r.plans = [];
    r.stats = { vo: 0, da: 4, vi: 0 };
    const inNode = enter(r, 1, node);
    const offer = act(inNode, { type: 'REHEARSAL_CHOICE', stat: 'vo' });
    expect(offer.stats.vo).toBe(3);
    expect(offer.phase).toBe('offer');
    expect(offer.offer!.kind).toBe('sp');
    expect(offer.offer!.title).toContain('SP');
    expect(offer.offer!.choices).toHaveLength(2);
    expect(new Set(offer.offer!.choices).size).toBe(2);
    for (const id of offer.offer!.choices) {
      expect(tourCardInfo(id)!.perf).toBe('vo');
    }
    const picked = act(offer, { type: 'PICK_OFFER', cardId: offer.offer!.choices[0] });
    expect(picked.phase).toBe('map');
    expect(picked.deck).toHaveLength(11);
    expect(picked.deck.some((c) => c.cardId === offer.offer!.choices[0])).toBe(true);
    // 跳过
    const skipped = act(offer, { type: 'PICK_OFFER', cardId: null });
    expect(skipped.phase).toBe('map');
    expect(skipped.deck).toHaveLength(10);
  });
});

describe('巡演流程：休整节点（休息 / 精进 / 离开）', () => {
  it('休息：回复最大气场 30%（向上取整）；流量优先或难度 4 降为 20%', () => {
    const base = startToMap();
    const node = findNode(base, 'rest', 1);
    const r = structuredClone(base);
    r.aura = 1000;
    const rest = act(enter(r, 1, node), { type: 'REST_CHOICE', choice: 'rest' });
    expect(rest.aura).toBe(1000 + Math.ceil(8000 * 0.3));
    expect(rest.phase).toBe('map');

    const traffic = structuredClone(r);
    traffic.plans = ['plan_traffic'];
    expect(restHealPercent(traffic)).toBe(0.2);
    expect(restHealAmount(traffic)).toBe(Math.ceil(8000 * 0.2));
    const rest2 = act(enter(traffic, 1, node), { type: 'REST_CHOICE', choice: 'rest' });
    expect(rest2.aura).toBe(1000 + 1600);

    const hard = structuredClone(r);
    hard.difficulty = 4;
    expect(restHealPercent(hard)).toBe(0.2);
  });

  it('精进：升级牌组中 1 张牌（基础牌 / 收集牌均可），升级后可被抽到时使用升级面', () => {
    const base = startToMap();
    const node = findNode(base, 'rest', 1);
    const inNode = enter(base, 1, node);
    const trainPhase = act(inNode, { type: 'REST_CHOICE', choice: 'train' });
    expect(trainPhase.phase).toBe('train');
    const target = trainPhase.deck.find((c) => !c.upgraded)!;
    const trained = act(trainPhase, { type: 'TRAIN_PICK', uid: target.uid });
    expect(trained.deck.find((c) => c.uid === target.uid)!.upgraded).toBe(true);
    expect(trained.phase).toBe('map');
    // 取消（跳过选牌）→ 直接离开休整点
    const cancel = act(trainPhase, { type: 'TRAIN_PICK', uid: null });
    expect(cancel.phase).toBe('map');
  });

  it('直接离开：不回复也不精进；没有可精进的卡牌时提示', () => {
    const base = startToMap();
    const node = findNode(base, 'rest', 1);
    const r = structuredClone(base);
    r.aura = 2000;
    const left = act(enter(r, 1, node), { type: 'REST_CHOICE', choice: 'leave' });
    expect(left.aura).toBe(2000);
    expect(left.phase).toBe('map');

    const r2 = structuredClone(base);
    r2.deck.forEach((c) => {
      c.upgraded = true;
    });
    const inNode = enter(r2, 1, node);
    const err = tryAct(inNode, { type: 'REST_CHOICE', choice: 'train' });
    expect(err.ok).toBe(false);
    expect(err.error).toContain('没有可精进');
  });
});

describe('巡演流程：外景事件', () => {
  function enterEventWith(run: TourRunState, eventId: string): TourRunState {
    const node = findNode(run, 'event', 1);
    const inNode = enter(run, 1, node);
    expect(inNode.phase).toBe('event');
    inNode.eventCtx = { eventId };
    return inNode;
  }

  it('进入外景随机抽取已解锁事件并记录；事件结果需先选结果确认才继续', () => {
    const base = startToMap();
    const node = findNode(base, 'event', 1);
    const inNode = enter(base, 1, node);
    expect(inNode.eventCtx?.eventId).toBeTruthy();
    expect(inNode.seenEvents).toContain(inNode.eventCtx!.eventId);
    expect(inNode.unlocks.events).toContain(inNode.eventCtx!.eventId);
  });

  it('街头路演：声乐 +2 / 粉丝 +10；口碑路线下粉丝 +50%（向上取整）', () => {
    const base = startToMap();
    const r = structuredClone(base);
    r.aura = 5000;
    const ev = enterEventWith(r, 'event_street_live');
    const after = act(ev, { type: 'EVENT_CHOICE', optionIndex: 0 });
    expect(after.phase).toBe('event_result');
    expect(after.stats.vo).toBe(2);
    expect(after.fans).toBe(10);
    expect(after.eventCtx!.resolved!.lines.length).toBeGreaterThanOrEqual(2);
    const back = act(after, { type: 'EVENT_CONTINUE' });
    expect(back.phase).toBe('map');
    expect(back.eventCtx).toBeNull();

    const word = structuredClone(base);
    word.plans = ['plan_word_of_mouth'];
    const ev2 = enterEventWith(word, 'event_street_live');
    const after2 = act(ev2, { type: 'EVENT_CHOICE', optionIndex: 0 });
    expect(after2.fans).toBe(15); // ceil(10 × 1.5)
  });

  it('需要「任选一项属性」的事件：未指定属性时报错；指定后生效', () => {
    const base = startToMap();
    const r = structuredClone(base);
    r.aura = 5000;
    const ev = enterEventWith(r, 'event_night_practice');
    const missing = tryAct(ev, { type: 'EVENT_CHOICE', optionIndex: 0 });
    expect(missing.ok).toBe(false);
    expect(missing.error).toContain('属性');
    const after = act(ev, { type: 'EVENT_CHOICE', optionIndex: 0, stat: 'vi' });
    expect(after.stats.vi).toBe(3);
    expect(after.aura).toBe(4500);
    const after2 = act(ev, { type: 'EVENT_CHOICE', optionIndex: 1 });
    expect(after2.aura).toBe(6000);
  });

  it('赞助商来访：接受赞助获得随机演出道具并把 1 张「怯场」永久加入牌组', () => {
    const base = startToMap();
    const ev = enterEventWith(base, 'event_sponsor');
    const after = act(ev, { type: 'EVENT_CHOICE', optionIndex: 0 });
    expect(after.items).toHaveLength(2);
    expect(after.deck).toHaveLength(11);
    expect(after.deck.some((c) => c.cardId === 'accident_stagefright')).toBe(true);
  });

  it('星屑不足时不能选择需要花费星屑的选项；星屑足够时扣费并获得随机已解锁卡牌', () => {
    const base = startToMap();
    const ev = enterEventWith(base, 'event_gear_trouble');
    const poor = tryAct(ev, { type: 'EVENT_CHOICE', optionIndex: 1 });
    expect(poor.ok).toBe(false);
    expect(poor.error).toContain('星屑不足');
    const rich = structuredClone(ev);
    rich.stardust = 20;
    const after = act(rich, { type: 'EVENT_CHOICE', optionIndex: 1 });
    expect(after.stardust).toBe(5);
    expect(after.deck).toHaveLength(11);
  });

  it('事件的气场代价可使气场归零并直接中止巡演', () => {
    const base = startToMap();
    const r = structuredClone(base);
    r.aura = 300;
    const ev = enterEventWith(r, 'event_handshake');
    const after = act(ev, { type: 'EVENT_CHOICE', optionIndex: 0 });
    expect(after.phase).toBe('result');
    expect(after.result!.result).toBe('defeat');
    expect(after.aura).toBe(0);
  });
});

describe('巡演流程：物资节点（宝箱）', () => {
  function runWithChest(): { run: TourRunState; node: TourMapNode } {
    for (let seed = 1; seed <= 200; seed += 1) {
      const run = startToMap(seed);
      for (const actNum of [1, 2, 3]) {
        const node = run.maps[actNum - 1].nodes.find((n) => n.type === 'chest');
        if (node) return { run: { ...run, act: actNum }, node };
      }
    }
    throw new Error('找不到带物资节点的种子');
  }

  it('开箱：随机演出道具 ×1 + 星屑 10–20；重复道具转化为 25 星屑', () => {
    const { run, node } = runWithChest();
    const actNum = run.act;
    const inNode = enter(run, actNum, node);
    expect(inNode.phase).toBe('chest');
    expect(inNode.chestResult!.itemId).toBeTruthy();
    expect(inNode.items).toHaveLength(2);
    expect(inNode.chestResult!.stardust).toBeGreaterThanOrEqual(10);
    expect(inNode.chestResult!.stardust).toBeLessThanOrEqual(20);
    expect(inNode.chestResult!.dupConverted).toBe(false);
    const after = act(inNode, { type: 'CHEST_CONTINUE' });
    expect(after.phase).toBe('map');
    expect(after.chestResult).toBeNull();

    // 已拥有全部见习道具时重复 → 转化为 25 星屑
    const owned = structuredClone(run);
    owned.items = [...owned.unlocks.items];
    const dup = enter(owned, actNum, node);
    expect(dup.chestResult!.dupConverted).toBe(true);
    expect(dup.chestResult!.itemId).toBeNull();
    expect(dup.chestResult!.stardust).toBeGreaterThanOrEqual(35);
    expect(dup.items).toHaveLength(owned.items.length);
  });
});

// ───────────────────────── 未知行程 ─────────────────────────

describe('巡演流程：未知行程（随机揭晓）', () => {
  it('进入神秘节点后随机揭晓为外景 / 物资 / 排练 / 演出之一，且阶段与结果一致', () => {
    const revealed = new Set<string>();
    for (let seed = 1; seed <= 40 && revealed.size < 4; seed += 1) {
      const run = startToMap(seed);
      for (const actNum of [1, 2, 3]) {
        const node = run.maps[actNum - 1].nodes.find((n) => n.type === 'mystery');
        if (!node) continue;
        const after = enter({ ...run, act: actNum }, actNum, node);
        const t = after.nodeCtx?.type;
        expect(['event', 'chest', 'rehearsal', 'performance']).toContain(t);
        expect(after.lastOutcome).toContain('未知行程揭晓');
        expect(after.phase).toBe(t === 'performance' ? 'battle' : t);
        revealed.add(t!);
      }
    }
    expect(revealed.size).toBe(4);
  });
});

// ───────────────────────── 事务所（商店） ─────────────────────────

describe('巡演流程：事务所（商店）', () => {
  function runWithShop(): { run: TourRunState; node: TourMapNode; actNum: number } {
    for (let seed = 1; seed <= 300; seed += 1) {
      const run = startToMap(seed);
      for (const actNum of [1, 2, 3]) {
        const node = run.maps[actNum - 1].nodes.find((n) => n.type === 'shop');
        if (node) {
          const base = structuredClone(run);
          base.plans = []; // 默认按基准价格测试；价格修正单独覆盖 plans
          return { run: base, node, actNum };
        }
      }
    }
    throw new Error('找不到带事务所的种子');
  }

  it('进入事务所：3 张卡牌（2 普通 + 1 罕见）+ 1 件道具 + 2 杯特调，价格按稀有度', () => {
    const { run, node, actNum } = runWithShop();
    const inShop = enter(run, actNum, node);
    expect(inShop.phase).toBe('shop');
    const shop = inShop.shop!;
    expect(shop.cards).toHaveLength(3);
    expect(new Set(shop.cards.map((c) => c.cardId)).size).toBe(3);
    expect(shop.item).toBeTruthy();
    expect(shop.drinks).toHaveLength(2);
    expect(new Set(shop.drinks.map((d) => d.drinkId)).size).toBe(2);
    for (const c of shop.cards) {
      const rarity = tourCardInfo(c.cardId)!.rarity;
      const expected = rarity === 'SR' ? 80 : rarity === 'R' ? 55 : 35;
      expect(c.price).toBe(expected);
      expect(c.sold).toBe(false);
    }
  });

  it('购买卡牌 / 道具 / 特调：扣星屑、加入对应区域、售罄后不可重复购买；星屑不足报错', () => {
    const { run, node, actNum } = runWithShop();
    const inShop = enter(run, actNum, node);
    const card = inShop.shop!.cards[0];
    expect(tryAct(inShop, { type: 'SHOP_BUY', kind: 'card', index: 0 }).ok).toBe(false);
    const rich = structuredClone(inShop);
    rich.stardust = 500;
    const bought = act(rich, { type: 'SHOP_BUY', kind: 'card', index: 0 });
    expect(bought.stardust).toBe(500 - card.price);
    expect(bought.deck).toHaveLength(11);
    expect(bought.shop!.cards[0].sold).toBe(true);
    expect(tryAct(bought, { type: 'SHOP_BUY', kind: 'card', index: 0 }).ok).toBe(false);

    const withItem = act(bought, { type: 'SHOP_BUY', kind: 'item', index: 0 });
    expect(withItem.items).toHaveLength(2);
    expect(withItem.shop!.item!.sold).toBe(true);

    const withDrink = act(withItem, { type: 'SHOP_BUY', kind: 'drink', index: 0 });
    expect(withDrink.drinks).toHaveLength(1);
    expect(withDrink.shop!.drinks[0].sold).toBe(true);
  });

  it('删牌服务：45 星屑（每次 +15），选择要移除的卡牌或取消；星屑不足不可开始', () => {
    const { run, node, actNum } = runWithShop();
    const inShop = enter(run, actNum, node);
    expect(removeCardPrice(inShop)).toBe(45);
    expect(tryAct(inShop, { type: 'SHOP_SERVICE', service: 'remove' }).ok).toBe(false);
    const rich = structuredClone(inShop);
    rich.stardust = 200;
    const removing = act(rich, { type: 'SHOP_SERVICE', service: 'remove' });
    expect(removing.phase).toBe('remove');
    // 取消不扣费
    const cancelled = act(removing, { type: 'SHOP_REMOVE_PICK', uid: null });
    expect(cancelled.phase).toBe('shop');
    expect(cancelled.stardust).toBe(200);
    // 选择移除
    const target = removing.deck[0];
    const removed = act(removing, { type: 'SHOP_REMOVE_PICK', uid: target.uid });
    expect(removed.phase).toBe('shop');
    expect(removed.deck).toHaveLength(9);
    expect(removed.deck.some((c) => c.uid === target.uid)).toBe(false);
    expect(removed.stardust).toBe(200 - 45);
    expect(removed.removeCount).toBe(1);
    expect(removeCardPrice(removed)).toBe(60);
  });

  it('精进服务：40 星屑升级 1 张牌，返回商店；整理台本：移除 1 张事故牌（20 星屑）', () => {
    const { run, node, actNum } = runWithShop();
    const rich = structuredClone(enter(run, actNum, node));
    rich.stardust = 200;
    const train = act(rich, { type: 'SHOP_SERVICE', service: 'train' });
    expect(train.phase).toBe('train');
    const target = train.deck.find((c) => !c.upgraded)!;
    const trained = act(train, { type: 'TRAIN_PICK', uid: target.uid });
    expect(trained.phase).toBe('shop');
    expect(trained.deck.find((c) => c.uid === target.uid)!.upgraded).toBe(true);
    expect(trained.stardust).toBe(200 - 40);

    // 无事故牌时不可整理台本
    expect(tryAct(rich, { type: 'SHOP_SERVICE', service: 'remove_accident' }).ok).toBe(false);
    const withAccident = structuredClone(rich);
    withAccident.deck.push({ uid: 'acc1', cardId: 'accident_stagefright', upgraded: false });
    const cleaned = act(withAccident, { type: 'SHOP_SERVICE', service: 'remove_accident' });
    expect(cleaned.stardust).toBe(180);
    expect(cleaned.deck.some((c) => c.uid === 'acc1')).toBe(false);
    expect(cleaned.deck).toHaveLength(10);
  });

  it('企划案价格修正：实力至上全价 +25%（向上取整）；地下厂牌删牌 / 精进减半（向下取整）', () => {
    const { run, node, actNum } = runWithShop();
    const inShop = enter(run, actNum, node);
    const strong = structuredClone(inShop);
    strong.plans = ['plan_strength'];
    expect(goodsPrice(strong, 35)).toBe(44);
    expect(goodsPrice(strong, 55)).toBe(69);
    expect(removeCardPrice(strong)).toBe(57);
    expect(trainPrice(strong)).toBe(50);
    expect(removeAccidentPrice(strong)).toBe(25);

    const indie = structuredClone(inShop);
    indie.plans = ['plan_indie_label'];
    expect(removeCardPrice(indie)).toBe(22);
    expect(trainPrice(indie)).toBe(20);
    expect(goodsPrice(indie, 35)).toBe(35);
  });

  it('离开事务所：进入下一列；特调满 3 格时购买新特调需先替换或丢弃', () => {
    const { run, node, actNum } = runWithShop();
    const rich = structuredClone(enter(run, actNum, node));
    rich.stardust = 500;
    rich.drinks = ['drink_honey_lemon', 'drink_honey_lemon', 'drink_mint'];
    const bought = act(rich, { type: 'SHOP_BUY', kind: 'drink', index: 0 });
    expect(bought.pendingDrink).toBe(bought.shop!.drinks[0].drinkId);
    expect(bought.drinks).toHaveLength(3);
    // 未处理替换前不能进行其他行动
    const blocked = tryAct(bought, { type: 'SHOP_LEAVE' });
    expect(blocked.ok).toBe(false);
    expect(blocked.error).toContain('特调');
    const replaced = act(bought, { type: 'DRINK_CHOICE', choice: 1 });
    expect(replaced.pendingDrink).toBeNull();
    expect(replaced.drinks[1]).toBe(bought.pendingDrink);
    const left = act(replaced, { type: 'SHOP_LEAVE' });
    expect(left.phase).toBe('map');
    expect(left.shop).toBeNull();
    expect(left.column).toBe(node.col + 1);

    // 丢弃
    const bought2 = act(rich, { type: 'SHOP_BUY', kind: 'drink', index: 0 });
    const discarded = act(bought2, { type: 'DRINK_CHOICE', choice: 'discard' });
    expect(discarded.pendingDrink).toBeNull();
    expect(discarded.drinks).toHaveLength(3);
  });
});

// ───────────────────────── 特调（局外使用） ─────────────────────────

describe('巡演流程：特调（战斗外）', () => {
  it('蜂蜜柠檬水可在战斗外使用（回复 1000）；能量饮料 / 薄荷糖只能在战斗中自己的回合使用', () => {
    const run = startToMap();
    run.aura = 3000;
    run.drinks = ['drink_honey_lemon', 'drink_energy', 'drink_mint'];
    const after = act(run, { type: 'USE_DRINK', index: 0 });
    expect(after.aura).toBe(4000);
    expect(after.drinks).toEqual(['drink_energy', 'drink_mint']);
    const e1 = tryAct(after, { type: 'USE_DRINK', index: 0 });
    expect(e1.ok).toBe(false);
    expect(e1.error).toContain('战斗中');
    const e2 = tryAct(after, { type: 'USE_DRINK', index: 1 });
    expect(e2.ok).toBe(false);
  });
});

// ───────────────────────── 巡演档案 / 结算 / 存读档 ─────────────────────────

describe('巡演档案：结算与解锁（A+B 轻量解锁）', () => {
  function resultRun(heroId: string, result: RunResultKind, opts: { act?: number; difficulty?: number } = {}): TourRunState {
    const run = newRun(555, heroId, emptyArchive(), 0);
    run.act = opts.act ?? (result === 'clear' ? 3 : 2);
    run.difficulty = opts.difficulty ?? 0;
    run.aura = 4000;
    run.fans = 120;
    run.stats = { vo: 4, da: 2, vi: 2 };
    run.phase = 'result';
    run.result = evaluateRunResult(run, result);
    return run;
  }

  it('首次击败第 1 幕 Boss（即使随后中止）→ 新人档：+23 张 SR / 企划案 6 / 道具 19 / 事件 7', () => {
    const run = resultRun('hero_nagisa', 'defeat', { act: 2 });
    const s = settleTourRun(emptyArchive(), run, 5000);
    expect(s.record.bossesDefeated).toEqual([1]);
    expect(s.record.result).toBe('defeat');
    expect(s.record.durationMs).toBe(4000);
    expect(s.newlyUnlockedTiers).toEqual(['rookie']);
    expect(s.newSRCards.sort()).toEqual(['akari_heart_stage', 'nagisa_cook', 'nagisa_turn_light', 'mio_tuning_fork', 'mio_moon_shadow', 'ritsu_opening_dance', 'yoru_curtain_call', 'rinne_swift_thunder', 'rinne_homecoming', 'neutral_clear_tea', 'neutral_after_school', 'neutral_shopping_street', 'neutral_camp_breakfast', 'neutral_care', 'akane_hype_peak', 'neutral_lighting_director', 'neutral_chief_director', 'neutral_old_port_depot', 'neutral_stage_foreman', 'neutral_retire_order', 'yellow_overdrive_queen', 'neutral_grant_clearflow', 'yellow_sr_sac_heal'].sort());
    expect(s.unlocksAfter.tier).toBe('rookie');
    expect(s.unlocksAfter.maxDifficulty).toBe(0);
    expect(s.unlocksAfter.plans).toHaveLength(6);
    expect(s.unlocksAfter.items).toHaveLength(19);
    expect(s.unlocksAfter.events).toHaveLength(7);
    expect(s.unlocksAfter.srCards).toHaveLength(23);
  });

  it('首次通关 0 级 → 巡演者档：+18 张 SR、难度 1–2 解锁；第二位 Center 通关 → 明星档：+37 张高稀有度（UR/KEY 解锁）', () => {
    // 见习 → 新人 → 巡演者
    const s1 = settleTourRun(emptyArchive(), resultRun('hero_nagisa', 'defeat', { act: 2 }));
    const s2 = settleTourRun(s1.archive, resultRun('hero_nagisa', 'clear', { act: 3, difficulty: 0 }));
    expect(s2.newlyUnlockedTiers).toEqual(['trouper']);
    expect(s2.newSRCards.sort()).toEqual(['akari_first_live', 'nagisa_moonlit_pool', 'mio_etude', 'mio_sunset_longing', 'mio_deep_sea_palace', 'ritsu_center_stage', 'yellow_encore_beat', 'rinne_electro_beat', 'neutral_wake_up', 'neutral_agency_leisure', 'neutral_sea_fog', 'neutral_current_ionize', 'akane_midnight_overtime', 'neutral_song_request', 'neutral_composer_kanade', 'blue_arcane_burst', 'yellow_sr_sac_def', 'neutral_destroy_min_atk'].sort());
    expect(s2.unlocksAfter.tier).toBe('trouper');
    expect(s2.unlocksAfter.maxDifficulty).toBe(2);
    expect(s2.unlocksAfter.srCards).toHaveLength(41);
    expect(s2.unlocksAfter.plans).toHaveLength(9);
    expect(s2.unlocksAfter.items).toHaveLength(25);
    expect(s2.unlocksAfter.events).toHaveLength(9);

    // 不同 Center 通关 → 明星
    const s3 = settleTourRun(s2.archive, resultRun('hero_rinne', 'clear', { act: 3, difficulty: 0 }));
    expect(s3.newlyUnlockedTiers).toEqual(['star']);
    expect(s3.newSRCards.sort()).toEqual([
      'purple_finale_witch',
      'red_center_sayo',
      'nagisa_thanks_day',
      'nagisa_underwater_stage',
      'yellow_flash_live',
      'kihou_quiet_night',
      'kihou_fading_curtain',
      'kihou_i_gaze',
      'kihou_sakura_path',
      'kihou_person_in_rain',
      'rinne_storm_thunder',
      'rinne_thunder_echo',
      'rinne_dream_stage',
      'neutral_study_practice',
      'neutral_mist_arc',
      'neutral_hazy_heartbeat',
      'neutral_mood_barometer',
      'neutral_dawn_fog_moon_rain',
      'mio_lake_fairy',
      'mio_stage_tide',
      'mio_true_curtain',
      'akane_memory_moonlight',
      'akane_opening_curtain',
      'akane_perfect_finale',
      'neutral_tide_rhythm',
      'neutral_star_legend_ling',
      'neutral_star_chorus',
      'neutral_tv_tower',
      'neutral_star_grand_theater',
      'neutral_star_conductor',
      'red_maestro_rio',
      'purple_revive_encore',
      'mio_desire',
      'akane_old_tales_sea',
      'mio_trial_song',
      'neutral_destroy_max_atk',
      'purple_mystery_duel_stage',
    ].sort());
    expect(s3.unlocksAfter.tier).toBe('star');
    expect(s3.unlocksAfter.maxDifficulty).toBe(4);
    expect(s3.unlocksAfter.srCards).toHaveLength(78);
    expect(s3.unlocksAfter.plans).toHaveLength(11);
    expect(s3.unlocksAfter.items).toHaveLength(29);
    expect(s3.unlocksAfter.events).toHaveLength(10);
  });

  it('同一位 Center 重复通关不解锁明星；4 位不同 Center 通关 0 级 → 传说档（难度 5）', () => {
    const records = [recordFor('hero_nagisa', { result: 'clear', bosses: [1, 2, 3] })];
    let archive = archiveWith(records);
    expect(computeUnlocks(archive).tier).toBe('trouper');
    // 同一 Center 再次通关：仍停在巡演者
    const same = settleTourRun(archive, resultRun('hero_nagisa', 'clear', { act: 3 }));
    expect(same.newlyUnlockedTiers).toEqual([]);
    expect(same.unlocksAfter.tier).toBe('trouper');
    // 第二、三、四位 Center 依次通关
    archive = archiveWith([
      ...records,
      recordFor('hero_rinne', { result: 'clear', bosses: [1, 2, 3] }),
      recordFor('hero_mio', { result: 'clear', bosses: [1, 2, 3] }),
    ]);
    expect(computeUnlocks(archive).tier).toBe('star');
    const legend = settleTourRun(archive, resultRun('hero_kihou', 'clear', { act: 3 }));
    expect(legend.newlyUnlockedTiers).toEqual(['legend']);
    expect(legend.unlocksAfter.tier).toBe('legend');
    expect(legend.unlocksAfter.maxDifficulty).toBe(5);
    expect(legend.unlocksAfter.srCards).toHaveLength(78);
  });

  it('以巡演等级 3 通关也可解锁传说档', () => {
    const starArchive = archiveWith([
      recordFor('hero_nagisa', { result: 'clear', bosses: [1, 2, 3] }),
      recordFor('hero_rinne', { result: 'clear', bosses: [1, 2, 3] }),
    ]);
    expect(computeUnlocks(starArchive).tier).toBe('star');
    const legend = settleTourRun(starArchive, resultRun('hero_nagisa', 'clear', { act: 3, difficulty: 3 }));
    expect(legend.newlyUnlockedTiers).toEqual(['legend']);
    expect(legend.unlocksAfter.maxDifficulty).toBe(5);
  });

  it('终场评分：粉丝 + 三属性之和 × 30 + ⌊剩余气场 ÷ 100⌋ × 2；失败也写入记录', () => {
    const run = resultRun('hero_nagisa', 'clear', { act: 3 });
    expect(run.result!.fansTerm).toBe(120);
    expect(run.result!.statsTerm).toBe(8 * 30);
    expect(run.result!.auraTerm).toBe(40 * 2);
    expect(run.result!.score).toBe(120 + 240 + 80);
    const aborted = resultRun('hero_mio', 'aborted', { act: 1 });
    aborted.result = evaluateRunResult(aborted, 'aborted');
    const settled = settleTourRun(emptyArchive(), aborted);
    expect(settled.archive.records).toHaveLength(1);
    expect(settled.record.result).toBe('aborted');
    expect(settled.record.bossesDefeated).toEqual([]);
    expect(settled.newlyUnlockedTiers).toEqual([]);
  });

  it('奖励池：见习档只能抽到 N/R；全部解锁后可抽到 SR / KEY；SP 奖励按演出类型筛选', () => {
    const trainee = newRun();
    for (let i = 0; i < 20; i += 1) {
      const choices = generateCardChoices(trainee, 'normal', 3);
      expect(choices.length).toBe(3);
      for (const id of choices) {
        expect(tourCardInfo(id)!.rarity).not.toBe('SR');
      }
    }
    const legendRun = newRun(20261216, 'hero_nagisa', LEGEND_ARCHIVE);
    let sawSR = false;
    for (let i = 0; i < 40; i += 1) {
      const choices = generateCardChoices(legendRun, 'elite', 3);
      if (choices.some((id) => tourCardInfo(id)!.rarity === 'SR')) sawSR = true;
    }
    expect(sawSR).toBe(true);
    // Boss 奖励：全解锁时以 SR 为主体（KEY 可入池）
    let bossSawSR = false;
    for (let i = 0; i < 20; i += 1) {
      const bossChoices = generateCardChoices(legendRun, 'boss', 3);
      expect(bossChoices.length).toBe(3);
      if (bossChoices.some((id) => tourCardInfo(id)!.rarity === 'SR')) bossSawSR = true;
    }
    expect(bossSawSR).toBe(true);
    // SP 奖励：与所练属性匹配
    for (const perf of ['vo', 'da', 'vi'] as const) {
      const sp = generateCardChoices(legendRun, 'sp', 2, perf);
      expect(sp.length).toBeGreaterThanOrEqual(1);
      expect(sp.every((id) => tourCardInfo(id)!.perf === perf)).toBe(true);
    }
  });
});

describe('局内存档与档案持久化（localStorage 安全降级 / 读写往返）', () => {
  it('无 localStorage 环境（Node）下读返回空且写入不抛错', () => {
    expect(loadTourRun()).toBeNull();
    const run = newRun();
    expect(() => saveTourRun(run)).not.toThrow();
    expect(() => clearTourRun()).not.toThrow();
    expect(() => saveArchive(emptyArchive())).not.toThrow();
    expect(loadArchive().records).toEqual([]);
  });

  it('注入 localStorage 后：局内存档往返一致、清除生效；档案读写往返一致', () => {
    const store = new Map<string, string>();
    const fake = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => {
        store.set(k, v);
      },
      removeItem: (k: string) => {
        store.delete(k);
      },
      clear: () => store.clear(),
      key: () => null,
      length: 0,
    };
    const desc = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
    Object.defineProperty(globalThis, 'localStorage', { value: fake, configurable: true });
    try {
      const run = startToMap(4242);
      saveTourRun(run);
      expect(store.has(RUN_STORAGE_KEY)).toBe(true);
      const loaded = loadTourRun();
      expect(loaded).toBeTruthy();
      expect(loaded!.seed).toBe(run.seed);
      expect(loaded!.heroId).toBe(run.heroId);
      expect(loaded!.phase).toBe(run.phase);
      expect(loaded!.deck).toEqual(run.deck);
      expect(loaded!.maps).toEqual(run.maps);
      clearTourRun();
      expect(store.has(RUN_STORAGE_KEY)).toBe(false);
      expect(loadTourRun()).toBeNull();

      const archive = archiveWith([recordFor('hero_nagisa', { result: 'defeat', bosses: [1], actReached: 2 })]);
      saveArchive(archive);
      expect(store.has(ARCHIVE_STORAGE_KEY)).toBe(true);
      const loadedArchive = loadArchive();
      expect(loadedArchive.records).toHaveLength(1);
      expect(loadedArchive.records[0].bossesDefeated).toEqual([1]);
      expect(computeUnlocks(loadedArchive).tier).toBe('rookie');
    } finally {
      if (desc) Object.defineProperty(globalThis, 'localStorage', desc);
      else delete (globalThis as { localStorage?: unknown }).localStorage;
    }
  });
});
