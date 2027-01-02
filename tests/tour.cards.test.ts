import { describe, expect, it } from 'vitest';
import { CARDS, HEROES, cardsForHero } from '../src/game/data';
import {
  PERF_META,
  TOUR_FACES,
  TOUR_SPECIALS,
  STARTER_HERO_CARDS,
  starterDeckList,
  tourCardInfo,
  tourCardView,
  tourVariant,
  duelCardView,
  cardAuraCost,
} from '../src/game/tour/cards';
import { ARCHIVE_TIERS, TIER_MAP, ITEMS, DRINKS, PLANS, EVENTS, ENEMIES, ACT_META, ENEMY_POOLS, computeRating, difficultyMods } from '../src/game/tour/data';
import { computeUnlocks, emptyArchive, isCardUnlocked } from '../src/game/tour/archive';
import { createTourRun, applyTourAction } from '../src/game/tour/run';
import { createTourBattle, friendlyUnits, isOver } from '../src/game/tour/battle';
import type { TourCardInstance, TourRunState, TourUnit } from '../src/game/tour/types';

function makeRun(heroId = 'hero_nagisa', seed = 20261216): TourRunState {
  return createTourRun(heroId, 0, seed, emptyArchive(), 1000);
}

function dummyUnit(uid: string, overrides: Partial<TourUnit> = {}): TourUnit {
  return {
    uid,
    cardId: 'basic_haruchun',
    name: '测试角色',
    color: 'white',
    isToken: false,
    perf: 'vo',
    baseAtk: 1000,
    baseDef: 1000,
    atkMod: 0,
    defMod: 0,
    tempAtk: 0,
    tempDef: 0,
    marks: 0,
    position: 'attack',
    enteredTurn: 0,
    fixedPosition: false,
    keywords: [],
    attacksUsed: 0,
    extraAttacks: 0,
    disabledUntilTurn: 0,
    positionChanged: false,
    text: '',
    icon: '♪',
    upgraded: false,
    ...overrides,
  };
}

/** 构造一个可控测试战场：2 个友方角色（其中一个带 2 枚标记）、1 个空位、后台 1 张角色卡、牌库 12 张 */
function harness(heroId: string, cardId: string, upgraded: boolean): { run: TourRunState; handUid: string } {
  const run = makeRun(heroId);
  run.phase = 'battle';
  run.nodeCtx = { nodeId: 'test', type: 'performance', col: 0 };
  const b = createTourBattle(run, 'enemy_warmup_band', 'performance');
  b.stage = 'player';
  b.turn = 1;
  b.summonsLeft = 1;
  b.heroSkillUsed = false;
  b.hand = [];
  b.discard = [];
  b.backstage = [{ uid: 'bs1', cardId: 'basic_haruchun', upgraded: false }];
  b.programs = [null, null, null, null];
  b.field = null;
  b.units = [null, null, null, null];
  b.units[0] = dummyUnit('u1', { cardId: 'white_stage_novice', name: '测试前锋', marks: 2, position: 'attack' });
  b.units[1] = dummyUnit('u2', { cardId: 'yellow_dancer_aoi', name: '测试舞者', keywords: [], enteredTurn: 1, baseAtk: 1000, baseDef: 500, position: 'defense', perf: 'da' });
  b.pending = null;
  b.resume = null;
  b.goodMood = 0;
  b.deck = Array.from({ length: 12 }, (_, i) => ({
    uid: `dk${i}`,
    cardId:
      i === 0
        ? 'rinne_swift_thunder'
        : i === 1
          ? 'nagisa_cook'
          : i === 2
            ? 'red_cute_declaration'
            : i % 2 === 0
              ? 'basic_haruchun'
              : 'white_rehearsal',
    upgraded: false,
  }));
  if (cardId === 'nagisa_gentle_meeting') {
    b.programs[0] = { uid: 'prog0', cardId: 'red_ribbon_stage', upgraded: false, cheerCounters: 0 };
  }
  if (cardId === 'neutral_holiday_rain') {
    b.field = { uid: 'field0', cardId: 'white_gala_stage', upgraded: false };
  }
  run.aura = 6000;
  run.maxAura = 8000;
  run.battle = b;
  const handCard: TourCardInstance = { uid: 'hc1', cardId, upgraded };
  b.hand = [handCard];
  return { run, handUid: handCard.uid };
}

function resolveAllPending(run: TourRunState): TourRunState {
  let cur = run;
  let guard = 0;
  while (cur.battle?.pending && cur.battle.pending.kind !== 'intercept' && guard < 10) {
    const p = cur.battle.pending;
    const uid = p.candidates[0];
    const res = applyTourAction(cur, { type: 'RESOLVE_PENDING', uid });
    expect(res.ok, res.ok ? '' : res.error).toBe(true);
    if (!res.ok) break;
    cur = res.state;
    guard += 1;
  }
  return cur;
}

describe('巡演面数据完整性（164 张，一卡两面）', () => {
  it('164 张卡全部拥有巡演面，且没有多余/缺失的 id', () => {
    const ids = CARDS.map((c) => c.id).sort();
    const faceIds = Object.keys(TOUR_FACES).sort();
    expect(faceIds).toEqual(ids);
    expect(CARDS).toHaveLength(175);
  });

  it('每张巡演面都有演出类型、类型一致的卡面、升级差异与合法数值', () => {
    for (const card of CARDS) {
      const face = TOUR_FACES[card.id];
      expect(face, card.id).toBeTruthy();
      expect(['vo', 'da', 'vi']).toContain(face.perf);
      expect(PERF_META[face.perf].label.length).toBeGreaterThan(0);
      const { base, upgraded } = face;
      for (const v of [base, upgraded]) {
        expect(v.text.trim().length).toBeGreaterThan(0);
        expect(Array.isArray(v.effects)).toBe(true);
        if (card.type === 'character') {
          expect(typeof v.atk).toBe('number');
          expect(typeof v.def).toBe('number');
          // 月城澪批次卡牌存在 100 档数值（如 1200/100、400/400），统一按 100 校验
          expect((v.atk ?? -1) % 100).toBe(0);
          expect((v.def ?? -1) % 100).toBe(0);
          expect(v.atk!).toBeGreaterThanOrEqual(0);
          expect(v.def!).toBeGreaterThanOrEqual(0);
        } else {
          expect(v.atk).toBeUndefined();
          expect(v.def).toBeUndefined();
        }
      }
      for (const eff of [...base.effects, ...upgraded.effects]) {
        expect(eff.ops.length).toBeGreaterThan(0);
      }
      // 升级至少改变文本 / 数值 / 关键词之一
      const changed =
        base.text !== upgraded.text ||
        base.atk !== upgraded.atk ||
        base.def !== upgraded.def ||
        JSON.stringify(base.keywords ?? []) !== JSON.stringify(upgraded.keywords ?? []);
      expect(changed, `${card.id} 的升级没有差异`).toBe(true);
      const info = tourCardInfo(card.id)!;
      expect(info.type).toBe(card.type);
      expect(info.special).toBe(false);
    }
  });

  it('巡演面视图可生成（含演出类型 / 升级 / 翻回共演面）', () => {
    const view = tourCardView('red_sweet_singer', false)!;
    expect(view.face).toBe('tour');
    expect(view.perf).toBe('vo');
    expect(view.atk).toBe(1000);
    expect(view.def).toBe(1500);
    expect(view.text).toContain('1 层高扬');
    expect(view.cardId).toBe('red_sweet_singer');
    const up = tourCardView('red_sweet_singer', true)!;
    expect(up.text).toContain('2 层高扬');
    expect(up.upgraded).toBe(true);
    const duel = duelCardView('red_sweet_singer')!;
    expect(duel.face).toBeUndefined();
    expect(duel.atk).toBe(1000);
    expect(duel.def).toBe(1000);
    // 巡演专属牌
    const basic = tourCardView('basic_haruchun')!;
    expect(basic.face).toBe('tour');
    expect(basic.cardId).toBeUndefined();
    const accident = tourCardView('accident_stagefright')!;
    expect(accident.accident).toBe(true);
    expect(accident.type).toBe('accident');
  });

  it('事故牌 / 基础牌 / 荧光棒卡数据完整', () => {
    for (const id of ['basic_haruchun', 'staff_rin', 'rehearsal_time', 'special_stick',
      'accident_stagefright', 'accident_hot_light', 'accident_static', 'accident_offkey',
      'accident_deadair', 'accident_slipup', 'accident_clumsy', 'accident_regret']) {
      expect(TOUR_SPECIALS[id], id).toBeTruthy();
      expect(tourCardInfo(id)).toBeTruthy();
    }
    expect(TOUR_SPECIALS.accident_stagefright.accidentEndTurn).toEqual({ k: 'burn' });
    expect(TOUR_SPECIALS.accident_offkey.accidentEndTurn).toEqual({ k: 'loseAura', n: 200 });
    expect(TOUR_SPECIALS.accident_regret.accidentRule).toEqual({
      playable: true,
      onPlay: { k: 'weakenAllyAtk', n: 400 },
    });
    expect(cardAuraCost('purple_secret_deal', false)).toBe(500);
    expect(cardAuraCost('red_sweet_singer', false)).toBe(0);
  });

  it('见习档案 97 张 N/R，各 Center 可用 46–52 张；明星档全部 175 张（5 位 Center 可构筑 87 / 89 / 85 / 88 / 84 张）', () => {
    const trainee = computeUnlocks(emptyArchive());
    const highIds = CARDS.filter((c) => c.rarity === 'SR' || c.rarity === 'UR').map((c) => c.id);
    expect(CARDS.filter((c) => c.rarity === 'SR')).toHaveLength(51);
    expect(CARDS.filter((c) => c.rarity === 'UR')).toHaveLength(27);
    expect(highIds).toHaveLength(78);
    const lockedHigh = highIds.filter((id) => !isCardUnlocked(trainee, id));
    expect(lockedHigh).toHaveLength(78);
    for (const hero of HEROES) {
      const pool = cardsForHero(hero.id);
      const available = pool.filter((c) => isCardUnlocked(trainee, c.id));
      const expected: Record<string, number> = { hero_nagisa: 48, hero_rinne: 46, hero_mio: 51, hero_kihou: 49, hero_akane: 52 };
      const expectedPools: Record<string, number> = { hero_nagisa: 87, hero_rinne: 89, hero_mio: 85, hero_kihou: 88, hero_akane: 84 };
      expect(pool, hero.id).toHaveLength(expectedPools[hero.id]);
      expect(available.length, hero.id).toBe(expected[hero.id]);
    }
    const totalAvailable = CARDS.filter((c) => isCardUnlocked(trainee, c.id));
    expect(totalAvailable).toHaveLength(97);
    expect(totalAvailable.filter((c) => c.rarity === 'N')).toHaveLength(36);
    expect(totalAvailable.filter((c) => c.rarity === 'R')).toHaveLength(61);

    // 逐档累积解锁
    const idsByTier: Record<string, string[]> = {
      rookie: ['akari_heart_stage', 'nagisa_cook', 'nagisa_turn_light', 'ritsu_opening_dance', 'mio_tuning_fork', 'yoru_curtain_call', 'rinne_swift_thunder', 'rinne_homecoming', 'neutral_clear_tea', 'neutral_after_school', 'neutral_shopping_street', 'neutral_camp_breakfast', 'neutral_care', 'mio_moon_shadow', 'akane_hype_peak', 'neutral_lighting_director', 'neutral_chief_director', 'neutral_old_port_depot', 'neutral_stage_foreman', 'neutral_retire_order', 'yellow_overdrive_queen', 'neutral_grant_clearflow', 'yellow_sr_sac_heal'],
      trouper: ['akari_first_live', 'nagisa_moonlit_pool', 'yellow_encore_beat', 'ritsu_center_stage', 'mio_etude', 'rinne_electro_beat', 'neutral_wake_up', 'neutral_agency_leisure', 'neutral_sea_fog', 'neutral_current_ionize', 'mio_sunset_longing', 'mio_deep_sea_palace', 'akane_midnight_overtime', 'neutral_song_request', 'neutral_composer_kanade', 'blue_arcane_burst', 'yellow_sr_sac_def', 'neutral_destroy_min_atk'],
      star: [
        'red_center_sayo',
        'nagisa_thanks_day',
        'nagisa_underwater_stage',
        'purple_finale_witch',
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
      ],
    };
    const expectSR = (tierId: string, list: string[]) => {
      const def = TIER_MAP[tierId as keyof typeof TIER_MAP];
      expect([...def.addSR].sort()).toEqual([...list].sort());
    };
    expectSR('rookie', idsByTier.rookie);
    expectSR('trouper', idsByTier.trouper);
    expectSR('star', idsByTier.star);
    // 三档高稀有度合并正好 78 张（51 SR + 27 UR）
    expect([...TIER_MAP.rookie.addSR, ...TIER_MAP.trouper.addSR, ...TIER_MAP.star.addSR].sort()).toEqual(highIds.sort());
  });

  it('初始牌组 10 张：舞台新手小春×3 / 幕后staff凛×3 / 彩排时间×2 / 角色专属非 KEY×2（不同）', () => {
    for (const hero of HEROES) {
      const list = starterDeckList(hero.id);
      expect(list).toHaveLength(10);
      expect(list.filter((id) => id === 'basic_haruchun')).toHaveLength(3);
      expect(list.filter((id) => id === 'staff_rin')).toHaveLength(3);
      expect(list.filter((id) => id === 'rehearsal_time')).toHaveLength(2);
      expect(list).not.toContain('basic_vo');
      expect(list).not.toContain('basic_da');
      expect(list).not.toContain('basic_rehearsal');
      const [a, b] = STARTER_HERO_CARDS[hero.id];
      expect(a).not.toBe(b);
      expect(list).toContain(a);
      expect(list).toContain(b);
      for (const id of [a, b]) {
        const def = CARDS.find((c) => c.id === id);
        expect(def, id).toBeTruthy();
        expect(def!.scope).toBe('character');
        expect(def!.heroId).toBe(hero.id);
        expect(def!.key, `${id} 不能是 KEY 卡`).toBeFalsy();
      }
    }
  });

  it('配套内容数量：11 企划案 / 29 道具 / 16 特调 / 10 事件 / 3 幕 Boss / 敌人池完整', () => {
    expect(PLANS).toHaveLength(11);
    expect(ITEMS).toHaveLength(29);
    expect(DRINKS).toHaveLength(16);
    expect(EVENTS).toHaveLength(10);
    expect(ACT_META).toHaveLength(3);
    expect(ARCHIVE_TIERS).toHaveLength(5);
    // 档位累积数量
    const cumulative = (tier: number) => {
      const tiers = ['trainee', 'rookie', 'trouper', 'star', 'legend'];
      const get = (field: 'addSR' | 'addPlans' | 'addItems' | 'addEvents') =>
        tiers.slice(0, tier).reduce((s, id) => s + TIER_MAP[id as keyof typeof TIER_MAP][field].length, 0);
      return { sr: get('addSR'), plans: get('addPlans'), items: get('addItems'), events: get('addEvents') };
    };
    expect(cumulative(1)).toEqual({ sr: 0, plans: 3, items: 12, events: 6 });
    expect(cumulative(2)).toEqual({ sr: 23, plans: 6, items: 19, events: 7 });
    expect(cumulative(3)).toEqual({ sr: 41, plans: 9, items: 25, events: 9 });
    expect(cumulative(4)).toEqual({ sr: 78, plans: 11, items: 29, events: 10 });
    expect(cumulative(5)).toEqual({ sr: 78, plans: 11, items: 29, events: 10 });
    // 敌人数
    expect(Object.keys(ENEMIES)).toHaveLength(18);
    for (const act of [1, 2, 3]) {
      const pools = ENEMY_POOLS[act];
      expect(pools.boss).toBe(ACT_META[act - 1].bossId);
      expect(ENEMIES[pools.boss].kind).toBe('boss');
      expect(pools.normal.length).toBeGreaterThanOrEqual(2);
      for (const id of [...pools.normal, ...pools.elite, pools.boss]) {
        expect(ENEMIES[id], id).toBeTruthy();
        expect(ENEMIES[id].act).toBe(act);
      }
    }
    for (const item of ITEMS) expect(['trainee', 'rookie', 'trouper', 'star']).toContain(item.tier);
    for (const ev of EVENTS) {
      expect(ev.options.length).toBeGreaterThanOrEqual(2);
      expect(ev.options.length).toBeLessThanOrEqual(3);
      for (const opt of ev.options) expect(opt.outcome.label.length).toBeGreaterThan(0);
    }
  });

  it('难度与评级函数边界', () => {
    expect(difficultyMods(0)).toEqual({ momentumMult: 1, stardustMult: 1, twoChoiceReward: false, restCap20: false, bossEnhanced: false });
    expect(difficultyMods(1).momentumMult).toBe(1.1);
    expect(difficultyMods(2).stardustMult).toBe(0.8);
    expect(difficultyMods(3).twoChoiceReward).toBe(true);
    expect(difficultyMods(4).restCap20).toBe(true);
    expect(difficultyMods(5).bossEnhanced).toBe(true);
    expect(computeRating(949)).toBe('A');
    expect(computeRating(950)).toBe('S');
    expect(computeRating(750)).toBe('A');
    expect(computeRating(749)).toBe('B');
    expect(computeRating(550)).toBe('B');
    expect(computeRating(549)).toBe('C');
  });
});

describe('146 张巡演面逐张可被规则引擎结算（基础面 + 升级面）', () => {
  const heroOfCard = (cardId: string) => {
    for (const hero of HEROES) {
      if (cardsForHero(hero.id).some((c) => c.id === cardId)) return hero.id;
    }
    return 'hero_nagisa';
  };

  for (const card of CARDS) {
    it(`${card.name}（${card.id}）：基础 / 升级均可登场或施放并完成所有待选`, () => {
      const heroId = card.id === 'red_center_sayo' ? 'hero_nagisa' : card.id === 'purple_finale_witch' ? 'hero_kihou' : heroOfCard(card.id);
      for (const upgraded of [false, true]) {
        const { run, handUid } = harness(heroId, card.id, upgraded);
        const info = tourCardInfo(card.id)!;
        const variant = tourVariant(card.id, upgraded)!;
        let res;
        if (card.type === 'character') {
          const relayUids = info.relay ? ['u1', 'u2'].slice(0, info.relay) : [];
          const relayCheerSubs = info.relayCheerSubstitute && relayUids.length < (info.relay ?? 0) ? 1 : 0;
          res = applyTourAction(run, { type: 'SUMMON', handUid, slot: 3, position: 'defense', relayUids, relayCheerSubs });
        } else if (card.type === 'program') {
          res = applyTourAction(run, { type: 'CAST_SPELL', handUid, slot: 0 });
        } else {
          res = applyTourAction(run, { type: 'CAST_SPELL', handUid });
        }
        expect(res.ok, `${card.id}${upgraded ? '+':''}: ${res.ok ? '' : res.error}`).toBe(true);
        if (!res.ok) continue;
        const after = resolveAllPending(res.state);
        const b = after.battle!;
        // 卡牌离开手牌
        expect(b.hand.some((c) => c.uid === handUid)).toBe(false);
        // 即兴法术通常进入弃牌堆；「不易的安静夜晚」「真正的谢幕」改为从游戏中除外
        if (card.type === 'instant') {
          if (card.id === 'kihou_quiet_night' || card.id === 'mio_true_curtain') {
            expect(b.banished.some((c) => c.uid === handUid)).toBe(true);
          } else {
            expect(b.discard.some((c) => c.uid === handUid)).toBe(true);
          }
        }
        if (card.type === 'program') expect(b.programs[0]?.uid).toBe(handUid);
        if (card.type === 'field') expect(b.field?.uid).toBe(handUid);
        if (card.type === 'character') {
          const unit = friendlyUnits(b).find((u) => u.uid === handUid);
          if (!b.pending && !isOver(b)) {
            expect(unit, `${card.id} 应已登场`).toBeTruthy();
            expect(unit!.baseAtk).toBe(variant.atk ?? 0);
            expect(unit!.baseDef).toBe(variant.def ?? 0);
          }
        }
        // 状态无 NaN / 负气场 / 负声势
        expect(Number.isFinite(after.aura)).toBe(true);
        expect(after.aura).toBeGreaterThanOrEqual(0);
        expect(Number.isFinite(b.enemy.momentum)).toBe(true);
        expect(b.enemy.momentum).toBeGreaterThanOrEqual(0);
        // 日志有内容
        expect(b.log.length).toBeGreaterThan(0);
      }
    });
  }
});
