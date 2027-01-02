import { describe, expect, it } from 'vitest';
import {
  AFFINITY_META,
  DRINKS,
  DRINK_MAP,
  ITEMS,
  ITEM_MAP,
  PLANS,
  PLAN_MAP,
  addCheerCounter,
  addMark,
  addPerfStat,
  atkOf,
  createTourBattle,
  createTourRun,
  defOf,
  eligibleDrinks,
  emptyArchive,
  grantTourItem,
  isAffinityEligible,
  isResting,
  perfCap,
  tourCardInfo,
} from '../src/game/tour';
import type { TourMapNode, TourRunState } from '../src/game/tour';
import { HEROES, cardsForHero } from '../src/game/data';
import { buildCodexEntries } from '../src/ui/TourCodexScreen';
import { act, freshBattle, makeUnit, putUnit, tryAct } from './tourTestKit';

function startToMap(seed = 20261216, heroId = 'hero_nagisa', items?: string[]): TourRunState {
  const run = createTourRun(heroId, 0, seed, emptyArchive(), 1000);
  const pick = run.planChoices.includes('plan_strength') ? 'plan_strength' : run.planChoices[0];
  const after = structuredClone(act(run, { type: 'CHOOSE_PLAN', planId: pick }));
  if (items) after.items = [...items];
  return after;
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

describe('巡演构筑分类：道具 / 特调 / 企划案按专属 / 同色 / 通用随机', () => {
  it('分类定义完整，现有道具指定分类正确、其余归通用', () => {
    expect(Object.keys(AFFINITY_META)).toEqual(['exclusive', 'red', 'yellow', 'blue', 'purple', 'white']);
    expect(ITEM_MAP.item_stick_box.affinity).toBe('yellow'); // 雷光应援箱
    expect(ITEM_MAP.item_support_towel.affinity).toBe('red'); // 应援毛巾
    expect(ITEM_MAP.item_backstage_notes.affinity).toBe('purple'); // 后台笔记
    for (const id of ['item_heart_bento', 'item_tuner', 'item_lucky_clip', 'item_tour_bus', 'item_noise_earphone', 'item_metronome', 'item_route_pass', 'item_starlight_pin', 'item_fan_letter']) {
      expect(ITEM_MAP[id].affinity, id).toBe('white');
    }
    // 新增道具分类
    expect(ITEM_MAP.item_video_tape.affinity).toBe('blue');
    expect(ITEM_MAP.item_snow_brooch.affinity).toBe('blue');
    expect(ITEM_MAP.item_red_flower.affinity).toBe('red');
    for (const id of ['item_meal_pack', 'item_dreamcatcher', 'item_snow_music_box', 'item_practice_gear']) {
      expect(ITEM_MAP[id].affinity, id).toBe('white');
    }
    // 现有特调全部通用；新增特调按指定颜色
    for (const id of ['drink_honey_lemon', 'drink_energy', 'drink_mint', 'drink_sunny_mary', 'drink_iced_tea']) {
      expect(DRINK_MAP[id].affinity, id).toBe('white');
    }
    expect(DRINK_MAP.drink_peach_soda.affinity).toBe('red');
    expect(DRINK_MAP.drink_summer_soda.affinity).toBe('blue');
    expect(DRINK_MAP.drink_citrus_pulp.affinity).toBe('yellow');
    // 企划案当前全部归通用
    for (const plan of PLANS) expect(plan.affinity, plan.id).toBe('white');
    // 所有条目都带合法分类
    const valid = ['exclusive', 'red', 'yellow', 'blue', 'purple', 'white'];
    for (const x of [...ITEMS, ...DRINKS, ...PLANS]) expect(valid, x.id).toContain(x.affinity);
  });

  it('图鉴条目同步显示构筑分类（道具 / 特饮 / 企划案）', () => {
    const entries = buildCodexEntries(emptyArchive());
    const tagsOf = (id: string) => entries.find((e) => e.id === id)?.tags ?? [];
    expect(tagsOf('item_stick_box')).toContain('橙');
    expect(tagsOf('item_support_towel')).toContain('桃');
    expect(tagsOf('item_backstage_notes')).toContain('堇');
    expect(tagsOf('item_video_tape')).toContain('苍');
    expect(tagsOf('item_heart_bento')).toContain('通用');
    expect(tagsOf('drink_peach_soda')).toContain('桃');
    expect(tagsOf('drink_citrus_pulp')).toContain('橙');
    expect(tagsOf('drink_summer_soda')).toContain('苍');
    expect(tagsOf('plan_strength')).toContain('通用');
  });

  it('选择偶像后：专属 + 同色 + 通用可入池，其他颜色 / 他人专属被排除', () => {
    // nagisa 桃色
    expect(isAffinityEligible('hero_nagisa', ITEM_MAP.item_support_towel)).toBe(true);
    expect(isAffinityEligible('hero_nagisa', ITEM_MAP.item_stick_box)).toBe(false);
    expect(isAffinityEligible('hero_nagisa', ITEM_MAP.item_video_tape)).toBe(false);
    // rinne 橙色
    expect(isAffinityEligible('hero_rinne', ITEM_MAP.item_stick_box)).toBe(true);
    expect(isAffinityEligible('hero_rinne', ITEM_MAP.item_support_towel)).toBe(false);
    // mio 苍色
    expect(isAffinityEligible('hero_mio', ITEM_MAP.item_video_tape)).toBe(true);
    expect(isAffinityEligible('hero_mio', ITEM_MAP.item_stick_box)).toBe(false);
    // kihou 堇色
    expect(isAffinityEligible('hero_kihou', ITEM_MAP.item_backstage_notes)).toBe(true);
    expect(isAffinityEligible('hero_kihou', ITEM_MAP.item_video_tape)).toBe(false);
    // 专属只对对应偶像开放
    expect(isAffinityEligible('hero_nagisa', { affinity: 'exclusive', heroId: 'hero_nagisa' })).toBe(true);
    expect(isAffinityEligible('hero_nagisa', { affinity: 'exclusive', heroId: 'hero_rinne' })).toBe(false);
    expect(isAffinityEligible('hero_rinne', { affinity: 'exclusive', heroId: 'hero_rinne' })).toBe(true);
    // 通用对所有偶像开放
    for (const h of HEROES) expect(isAffinityEligible(h.id, ITEM_MAP.item_lucky_clip)).toBe(true);
  });

  it('特调池 / 企划案池按偶像过滤；商店与宝箱不会给出跨颜色条目', () => {
    const nagisa = createTourRun('hero_nagisa', 0, 20261216, emptyArchive(), 1000);
    const mio = createTourRun('hero_mio', 0, 20261216, emptyArchive(), 1000);
    expect(eligibleDrinks(nagisa).some((d) => d.id === 'drink_peach_soda')).toBe(true);
    expect(eligibleDrinks(nagisa).some((d) => d.id === 'drink_summer_soda')).toBe(false);
    expect(eligibleDrinks(nagisa).every((d) => isAffinityEligible('hero_nagisa', d))).toBe(true);
    expect(eligibleDrinks(mio).some((d) => d.id === 'drink_summer_soda')).toBe(true);
    expect(eligibleDrinks(mio).some((d) => d.id === 'drink_peach_soda')).toBe(false);
    for (const id of nagisa.planChoices) expect(isAffinityEligible('hero_nagisa', PLAN_MAP[id])).toBe(true);

    // 全量已解锁池下，逐个偶像检查商店与宝箱
    for (const hero of HEROES) {
      let shopChecked = false;
      let chestChecked = false;
      for (let seed = 1; seed <= 120 && !(shopChecked && chestChecked); seed += 1) {
        const base = startToMap(seed, hero.id);
        base.unlocks = {
          ...base.unlocks,
          items: ITEMS.map((x) => x.id),
          plans: PLANS.map((x) => x.id),
        };
        if (!shopChecked) {
          const hasShop = base.maps.some((m) => m.nodes.some((n) => n.type === 'shop'));
          if (hasShop) {
            const { actNum, node } = findNode(base, 'shop');
            const inShop = enterNode(base, actNum, node);
            const shop = inShop.shop!;
            expect(shop.item, `${hero.id} 商店道具`).toBeTruthy();
            expect(isAffinityEligible(hero.id, ITEM_MAP[shop.item!.itemId]), `${hero.id}/${shop.item!.itemId}`).toBe(true);
            expect(shop.drinks.every((d) => isAffinityEligible(hero.id, DRINK_MAP[d.drinkId])), hero.id).toBe(true);
            shopChecked = true;
          }
        }
        if (!chestChecked && base.maps.some((m) => m.nodes.some((n) => n.type === 'chest'))) {
          const { actNum, node } = findNode(base, 'chest');
          const inChest = enterNode(base, actNum, node);
          if (inChest.chestResult?.itemId) {
            expect(isAffinityEligible(hero.id, ITEM_MAP[inChest.chestResult.itemId]), `${hero.id}/${inChest.chestResult.itemId}`).toBe(true);
            chestChecked = true;
          }
        }
      }
      expect(shopChecked, `${hero.id} 应检查到商店`).toBe(true);
      expect(chestChecked, `${hero.id} 应检查到宝箱道具`).toBe(true);
    }
  });
});

describe('巡演新增道具：7 件效果', () => {
  it('营养料理包：获得时气场上限 +2500 并额外回复 1000 气场；重复获得只转星屑', () => {
    const run = freshBattle({ items: [], aura: 7000, maxAura: 8000 });
    const res = grantTourItem(run, 'item_meal_pack');
    expect(res.added).toBe(true);
    expect(run.maxAura).toBe(10500);
    expect(run.aura).toBe(8000);
    const stardustBefore = run.stardust;
    const dup = grantTourItem(run, 'item_meal_pack');
    expect(dup.added).toBe(false);
    expect(run.maxAura).toBe(10500);
    expect(run.stardust).toBe(stardustBefore + 25);
  });

  it('上限练习器材：获得时上限 12→18，已满 12 的属性额外 +1；之后可成长到 18 为止', () => {
    const run = freshBattle({ items: [], stats: { vo: 12, da: 11, vi: 12 } });
    expect(perfCap(run)).toBe(12);
    const res = grantTourItem(run, 'item_practice_gear');
    expect(res.added).toBe(true);
    expect(perfCap(run)).toBe(18);
    expect(run.stats.vo).toBe(13);
    expect(run.stats.da).toBe(11);
    expect(run.stats.vi).toBe(13);
    expect(addPerfStat(run, 'da', 10)).toBe(7); // 11 → 18
    expect(run.stats.da).toBe(18);
    expect(addPerfStat(run, 'da', 1)).toBe(0); // 不超过 18
    // 未持有道具时仍停在 12
    const plain = freshBattle({ items: [], stats: { vo: 12, da: 12, vi: 12 } });
    expect(addPerfStat(plain, 'vo', 1)).toBe(0);
    expect(plain.stats.vo).toBe(12);
  });

  it('雪花胸针：每使用 1 张即兴法术回复 150 气场，每场战斗最多 10 次', () => {
    const run = freshBattle({ items: ['item_snow_brooch'], hand: Array.from({ length: 11 }, () => 'rehearsal_time'), aura: 1000 });
    let cur = run;
    for (let i = 0; i < 10; i += 1) {
      cur = act(cur, { type: 'CAST_SPELL', handUid: `h${i}` });
    }
    expect(cur.aura).toBe(1000 + 150 * 10);
    expect(cur.battle!.flags.snowBroochUses).toBe(10);
    const extra = act(cur, { type: 'CAST_SPELL', handUid: 'h10' });
    expect(extra.aura).toBe(2500); // 第 11 次不再回复
    expect(extra.battle!.flags.snowBroochUses).toBe(10);
  });

  it('洋溢红花：每场战斗首次施加标记与首次施加指示物各额外 +1', () => {
    const run = freshBattle({ items: ['item_red_flower'] });
    const unit = putUnit(run, 0, makeUnit('u1', 'nagisa_underwater_stage', false, 'attack')); // 上限 4
    const b = run.battle!;
    expect(addMark(run, b, unit, 1)).toBe(2); // 1 + 额外 1
    expect(unit.marks).toBe(2);
    expect(addMark(run, b, unit, 1)).toBe(1); // 第二次不再加成
    expect(unit.marks).toBe(3);
    const prog = { uid: 'p1', cardId: 'red_ribbon_stage', upgraded: false };
    b.programs[0] = prog;
    expect(addCheerCounter(run, b, prog, 1)).toBe(2); // 首次指示物额外 +1
    expect(addCheerCounter(run, b, prog, 1)).toBe(3);
  });

  it('双雪八音盒：休整选择「休息」时随机 2 项属性 +1；未持有时不触发', () => {
    const withBox = startToMap(20261216, 'hero_nagisa', ['item_heart_bento', 'item_snow_music_box']);
    const r1 = withBox.maps[0].nodes.find((n) => n.type === 'rest') ?? findNode(withBox, 'rest').node;
    const inRest = enterNode(withBox, 1, r1);
    const rested = act(inRest, { type: 'REST_CHOICE', choice: 'rest' });
    const vals = [rested.stats.vo, rested.stats.da, rested.stats.vi];
    expect(vals.filter((v) => v === 1)).toHaveLength(2);
    expect(vals.filter((v) => v === 0)).toHaveLength(1);
    expect(rested.lastOutcome).toContain('双雪八音盒');

    const noBox = startToMap(20261216, 'hero_nagisa', ['item_heart_bento']);
    const inRest2 = enterNode(noBox, 1, r1);
    const rested2 = act(inRest2, { type: 'REST_CHOICE', choice: 'rest' });
    expect(rested2.stats).toEqual({ vo: 0, da: 0, vi: 0 });
  });

  it('捕梦网：使角色进入休止状态时 +500/+500；速演不休止的角色不触发', () => {
    const run = freshBattle({ items: ['item_dreamcatcher'], hand: ['basic_haruchun'] });
    const after = act(run, { type: 'SUMMON', handUid: 'h0', slot: 0, position: 'attack' });
    const unit = after.battle!.units[0]!;
    expect(isResting(after.battle!, unit)).toBe(true);
    expect(unit.atkMod).toBe(500);
    expect(unit.defMod).toBe(500);
    expect(atkOf(after, after.battle!, unit)).toBe(unit.baseAtk + 500);
    expect(defOf(after, after.battle!, unit)).toBe(unit.baseDef + 500);

    const hasteRun = freshBattle({ items: ['item_dreamcatcher'], hand: ['yellow_dancer_aoi'] });
    const afterHaste = act(hasteRun, { type: 'SUMMON', handUid: 'h0', slot: 0, position: 'attack' });
    const hasteUnit = afterHaste.battle!.units[0]!;
    expect(isResting(afterHaste.battle!, hasteUnit)).toBe(false);
    expect(hasteUnit.atkMod).toBe(0);
    expect(hasteUnit.defMod).toBe(0);
  });

  it('训练用录像带：初始调度结束后发现 1 张法术卡，仅本场战斗可用（不加入牌组）', () => {
    const run = createTourRun('hero_nagisa', 0, 4242, emptyArchive(), 1000);
    run.items = ['item_video_tape'];
    run.phase = 'battle';
    run.nodeCtx = { nodeId: 'test', type: 'performance', col: 0 };
    run.battle = createTourBattle(run, 'enemy_warmup_band', 'performance');
    const afterMull = act(run, { type: 'MULLIGAN', cardUids: [] });
    const pending = afterMull.battle!.pending!;
    expect(pending.kind).toBe('discover');
    if (pending.kind !== 'discover') return;
    expect(pending.pool).toBe('heroSpell');
    expect(pending.candidates).toHaveLength(3);
    const buildable = new Set(cardsForHero('hero_nagisa').map((c) => c.id));
    for (const id of pending.candidates) {
      expect(buildable.has(id), id).toBe(true);
      expect(['instant', 'program', 'field']).toContain(tourCardInfo(id)!.type);
    }
    const deckBefore = afterMull.battle!.deck.length;
    const chosen = pending.candidates[0];
    const resolved = act(afterMull, { type: 'RESOLVE_PENDING', uid: chosen });
    expect(resolved.battle!.pending).toBeNull();
    expect(resolved.battle!.hand.filter((c) => c.cardId === chosen)).toHaveLength(1);
    expect(resolved.battle!.deck.length).toBe(deckBefore);
  });
});

describe('巡演新增特调：5 种效果', () => {
  it('暖阳玛丽：自己的回合获得 1 层高扬（战斗外不可饮用）', () => {
    const run = freshBattle();
    run.drinks = ['drink_sunny_mary'];
    const after = act(run, { type: 'USE_DRINK', index: 0 });
    expect(after.battle!.goodMood).toBe(1);
    expect(after.drinks).toHaveLength(0);

    const outside = createTourRun('hero_nagisa', 0, 20261216, emptyArchive(), 1000);
    outside.drinks = ['drink_sunny_mary'];
    const bad = tryAct(outside, { type: 'USE_DRINK', index: 0 });
    expect(bad.ok).toBe(false);
    expect(bad.error).toContain('战斗');
  });

  it('桃桃气泡：为己方场上所有角色各放置 1 枚喝彩标记', () => {
    const run = freshBattle();
    putUnit(run, 0, makeUnit('u1', 'white_stage_novice', false, 'attack'));
    putUnit(run, 1, makeUnit('u2', 'white_stage_novice', false, 'defense'));
    run.drinks = ['drink_peach_soda'];
    const after = act(run, { type: 'USE_DRINK', index: 0 });
    expect(after.battle!.units[0]!.marks).toBe(1);
    expect(after.battle!.units[1]!.marks).toBe(1);
  });

  it('清夏苏打：发现 1 张自身可构筑范围内的即兴法术，将它的 2 张复制加入手牌', () => {
    const run = freshBattle({ heroId: 'hero_mio' });
    run.drinks = ['drink_summer_soda'];
    const after = act(run, { type: 'USE_DRINK', index: 0 });
    const pending = after.battle!.pending!;
    expect(pending.kind).toBe('discover');
    if (pending.kind !== 'discover') return;
    expect(pending.copies).toBe(2);
    expect(pending.pool).toBe('heroInstant');
    expect(pending.candidates).toHaveLength(3);
    for (const id of pending.candidates) expect(tourCardInfo(id)!.type).toBe('instant');
    const chosen = pending.candidates[0];
    const resolved = act(after, { type: 'RESOLVE_PENDING', uid: chosen });
    expect(resolved.battle!.hand.filter((c) => c.cardId === chosen)).toHaveLength(2);
  });

  it('柑橘果粒：随机将 1 张需要交接的角色置入手牌，并召唤 2 个荧光棒', () => {
    const run = freshBattle({ heroId: 'hero_rinne' });
    run.drinks = ['drink_citrus_pulp'];
    const after = act(run, { type: 'USE_DRINK', index: 0 });
    expect(after.battle!.hand).toHaveLength(1);
    const added = tourCardInfo(after.battle!.hand[0].cardId)!;
    expect(added.type).toBe('character');
    expect(added.relay ?? 0).toBeGreaterThan(0);
    const tokens = after.battle!.units.filter((u): u is NonNullable<typeof u> => u !== null);
    expect(tokens).toHaveLength(2);
    for (const t of tokens) {
      expect(t.isToken).toBe(true);
      expect(t.cardId).toBe('token_stick');
      expect(t.position).toBe('defense');
    }
  });

  it('冰红茶：任意时机气场上限 +1100（战斗内外均可）', () => {
    const outside = createTourRun('hero_nagisa', 0, 20261216, emptyArchive(), 1000);
    outside.drinks = ['drink_iced_tea'];
    const auraBefore = outside.aura;
    const maxBefore = outside.maxAura;
    const afterOut = act(outside, { type: 'USE_DRINK', index: 0 });
    expect(afterOut.maxAura).toBe(maxBefore + 1100);
    expect(afterOut.aura).toBe(auraBefore);
    expect(afterOut.drinks).toHaveLength(0);

    const inBattle = freshBattle({ aura: 7000, maxAura: 8000 });
    inBattle.drinks = ['drink_iced_tea'];
    const afterIn = act(inBattle, { type: 'USE_DRINK', index: 0 });
    expect(afterIn.maxAura).toBe(9100);
    expect(afterIn.aura).toBe(7000);
  });
});
