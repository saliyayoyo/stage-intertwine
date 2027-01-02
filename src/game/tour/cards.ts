/**
 * 巡演模式卡牌数据：64 张收集卡的巡演面（一卡两面）+ 巡演专属牌（基础牌 / 荧光棒卡 / 事故牌）。
 * 巡演面共享共演的身份信息（卡名 / 颜色 / 稀有度 / 类型 / 卡池归属 / KEY），
 * 但拥有独立的演出类型、舞台能力 / 舞台经验、效果、升级与文案。
 */
import { CARD_MAP, cardToView } from '../data';
import type { CardScope, CardType, CardView, Color, Keyword, PerfType, Rarity, UnitTag } from '../types';
import type { AllyAction, TourCardFace, TourCond, TourEffect, TourFaceVariant, TourOp, TourSpecialDef } from './types';

export const PERF_META: Record<PerfType, { label: string; short: string; icon: string; desc: string }> = {
  vo: { label: '声乐', short: 'Vo', icon: '♪', desc: '每点：所有打出角色的舞台能力与舞台经验 +100' },
  da: { label: '舞蹈', short: 'Da', icon: '✧', desc: '每点：气场上限 +200（提升时同步回复等量气场）' },
  vi: { label: '表现', short: 'Vi', icon: '★', desc: '每点：星屑获得数量 +5%' },
};

// ───────────────────────── 编写辅助 ─────────────────────────

const play = (...ops: TourOp[]): TourEffect => ({ trigger: 'play', ops });
const endTurn = (ops: TourOp[], cond?: TourCond, oncePerTurn?: boolean): TourEffect => ({
  trigger: 'endTurn',
  ops,
  cond,
  oncePerTurn,
});
const onAttack = (ops: TourOp[], cond?: TourCond, oncePerTurn?: boolean): TourEffect => ({
  trigger: 'attack',
  ops,
  cond,
  oncePerTurn,
});
const onDeath = (...ops: TourOp[]): TourEffect => ({ trigger: 'death', ops });
/** 词条「发动」：在场上时每回合可主动发动 1 次的效果（由 ACTIVATE 行动触发） */
const onActivate = (...ops: TourOp[]): TourEffect => ({ trigger: 'activate', ops });
const V = (text: string, effects: TourEffect[], extra: Partial<TourFaceVariant> = {}): TourFaceVariant => ({
  text,
  effects,
  ...extra,
});
const F = (
  perf: PerfType,
  base: TourFaceVariant,
  upgraded: TourFaceVariant,
  relay?: number,
  duration?: number,
  dormant?: number,
  dormantX?: boolean,
): TourCardFace => ({
  perf,
  base,
  upgraded,
  relay,
  duration,
  dormant,
  dormantX,
});

const draw = (n: number): TourOp => ({ k: 'draw', n });
const heal = (n: number): TourOp => ({ k: 'heal', n });
const lose = (n: number): TourOp => ({ k: 'lose', n });
const dmg = (n: number): TourOp => ({ k: 'damage', n });
const mood = (n: number): TourOp => ({ k: 'mood', n });
const brk = (n: number): TourOp => ({ k: 'break', n });
const weak = (n: number): TourOp => ({ k: 'weak', n });
const choose = (action: AllyAction, filter?: 'other' | 'marks2' | 'resting' | 'wakeUpValid' | 'canRest'): TourOp => ({ k: 'choose', action, filter });

const C_MARKS1: TourCond = { k: 'anyAllyMarksAtLeast', n: 1 };
const C_MARKS2: TourCond = { k: 'anyAllyMarksAtLeast', n: 2 };
const C_DEF2: TourCond = { k: 'defenseCountAtLeast', n: 2 };
const C_DEF3: TourCond = { k: 'defenseCountAtLeast', n: 3 };
const C_OTHER_DEF: TourCond = { k: 'otherDefenseExists' };
const C_OTHER_ATTACKED: TourCond = { k: 'otherAttacked' };
const C_ATTACKED: TourCond = { k: 'anyAttackedThisTurn' };
const C_NOT_SUMMONED: TourCond = { k: 'notSummonedThisTurn' };
const C_SUMMONED: TourCond = { k: 'summonedThisTurn' };
const C_SELF_DEF: TourCond = { k: 'selfDefense' };
const C_SPOT1: TourCond = { k: 'spotlightCountAtLeast', n: 1 };
const C_SPOT3: TourCond = { k: 'spotlightCountAtLeast', n: 3 };
const C_ALLY3: TourCond = { k: 'allyCountAtLeast', n: 3 };
/** 关键词「垂危」：己方气场不足上限的一半 */
const C_CRITICAL: TourCond = { k: 'critical' };

// ───────────────────────── 收集卡巡演面（一卡两面） ─────────────────────────

export const TOUR_FACES: Record<string, TourCardFace> = {
  // ═════════════ 桃 ═════════════
  red_sweet_singer: F(
    'vo',
    V('登场：本回合获得 1 层高扬。', [play(mood(1))], { atk: 1000, def: 1500 }),
    V('登场：本回合获得 2 层高扬。', [play(mood(2))], { atk: 1000, def: 1500 }),
  ),
  red_cheer_leader: F(
    'vi',
    V('你的回合结束时：若你场上有带 2 枚喝彩标记的角色，气场回复 1000 点。', [endTurn([heal(1000)], C_MARKS2)], {
      atk: 500,
      def: 1500,
    }),
    V('你的回合结束时：若你场上有带 2 枚喝彩标记的角色，气场回复 1500 点。', [endTurn([heal(1500)], C_MARKS2)], {
      atk: 500,
      def: 1500,
    }),
  ),
  red_cute_declaration: F(
    'vi',
    V('给 1 个友方角色放置 1 枚喝彩标记；若你场上有带 2 枚喝彩标记的角色，抽 1 张牌。', [
      play(choose({ k: 'mark', n: 1 })),
      { trigger: 'play', cond: C_MARKS2, ops: [draw(1)] },
    ]),
    V('给 1 个友方角色放置 1 枚喝彩标记；若你场上有带 2 枚喝彩标记的角色，抽 1 张牌，本回合获得 1 层高扬。', [
      play(choose({ k: 'mark', n: 1 })),
      { trigger: 'play', cond: C_MARKS2, ops: [draw(1), mood(1)] },
    ]),
  ),
  red_full_cheer: F(
    'vi',
    V('气场回复 1000 点，并给 1 个友方角色放置 1 枚喝彩标记（最多 2 枚）。', [play(heal(1000)), play(choose({ k: 'mark', n: 1 }))]),
    V('气场回复 1500 点，并给 1 个友方角色放置 1 枚喝彩标记（最多 2 枚）。', [play(heal(1500)), play(choose({ k: 'mark', n: 1 }))]),
  ),
  red_center_sayo: F(
    'vo',
    V('登场：本回合获得 2 层高扬。', [play(mood(2))], { atk: 2000, def: 1500 }),
    V('登场：本回合获得 2 层高扬。', [play(mood(2))], { atk: 2500, def: 1500 }),
    1,
  ),
  red_cheer_squad: F(
    'vi',
    V('登场：若你场上有带喝彩标记的角色，抽 1 张牌。', [{ trigger: 'play', cond: C_MARKS1, ops: [draw(1)] }], {
      atk: 1000,
      def: 1500,
    }),
    V('登场：若你场上有带喝彩标记的角色，抽 1 张牌。', [{ trigger: 'play', cond: C_MARKS1, ops: [draw(1)] }], {
      atk: 1000,
      def: 2000,
    }),
  ),
  red_heartbeat: F(
    'vi',
    V('气场回复 500 点；本回合 1 个友方角色舞台能力 +500。', [
      play(heal(500)),
      play(choose({ k: 'buffAtk', n: 500, duration: 'turn' })),
    ]),
    V('气场回复 1000 点；本回合 1 个友方角色舞台能力 +1000。', [
      play(heal(1000)),
      play(choose({ k: 'buffAtk', n: 1000, duration: 'turn' })),
    ]),
  ),
  red_ribbon_stage: F(
    'vi',
    V('你的回合结束时：若你有带 2 枚喝彩标记的角色，抽 1 张牌。', [endTurn([draw(1)], C_MARKS2)]),
    V('你的回合结束时：若你有带 2 枚喝彩标记的角色，抽 1 张牌，气场回复 500 点。', [endTurn([draw(1), heal(500)], C_MARKS2)]),
  ),
  akari_solo_spotlight: F(
    'vo',
    V('登场：给自己放置 1 枚喝彩标记（每名角色最多 2 枚）。', [play({ k: 'markSelf', n: 1 })], { atk: 1500, def: 1000 }),
    V('登场：给自己放置 1 枚喝彩标记（每名角色最多 2 枚）。', [play({ k: 'markSelf', n: 1 })], { atk: 2000, def: 1000 }),
  ),
  akari_sweet_encore: F(
    'vi',
    V('选择 1 个带 2 枚喝彩标记的友方角色：本回合其可额外攻击 1 次，且舞台能力 +1000。', [
      play(choose({ k: 'extraAttack', n: 1, bonusAtk: 1000 }, 'marks2')),
    ]),
    V('选择 1 个带 2 枚喝彩标记的友方角色：本回合其可额外攻击 1 次，且舞台能力 +1500。', [
      play(choose({ k: 'extraAttack', n: 1, bonusAtk: 1500 }, 'marks2')),
    ]),
  ),
  akari_heart_stage: F(
    'vo',
    V('你给角色放置喝彩标记时，若该角色因此达到 2 枚，抽 1 张牌（每回合 1 次）。', [
      { trigger: 'markTwo', oncePerTurn: true, ops: [draw(1)] },
    ]),
    V('你给角色放置喝彩标记时，若该角色因此达到 2 枚，抽 1 张牌，本回合获得 1 层高扬（每回合 1 次）。', [
      { trigger: 'markTwo', oncePerTurn: true, ops: [draw(1), mood(1)] },
    ]),
  ),
  akari_first_live: F(
    'vo',
    V('登场：若你场上有带喝彩标记的角色，气场回复 1000 点。', [{ trigger: 'play', cond: C_MARKS1, ops: [heal(1000)] }], {
      atk: 1500,
      def: 1500,
    }),
    V('登场：若你场上有带喝彩标记的角色，气场回复 1500 点。', [{ trigger: 'play', cond: C_MARKS1, ops: [heal(1500)] }], {
      atk: 1500,
      def: 1500,
    }),
  ),

  // ───────────── 桃 · 和泉 渚 专属（8） ─────────────
  nagisa_cook: F(
    'vi',
    V('登场：选择两次：为自身添加 1 枚喝彩标记，或回复己方 800 点气场（可以超过上限）。', [
      play({ k: 'cookChoose', heal: 800 }),
    ], { atk: 2000, def: 500 }),
    V('登场：选择两次：为自身添加 1 枚喝彩标记，或回复己方 1200 点气场（可以超过上限）。', [
      play({ k: 'cookChoose', heal: 1200 }),
    ], { atk: 2500, def: 1000 }),
    1,
  ),
  nagisa_moonlit_pool: F(
    'vi',
    V('这张卡被添加喝彩标记时额外获得 +100/+100；这张卡受到喝彩指示物的增益翻倍。', [], { atk: 1000, def: 1000 }),
    V('这张卡被添加喝彩标记时额外获得 +100/+100；这张卡受到喝彩指示物的增益翻倍。', [], { atk: 1500, def: 1500 }),
  ),
  nagisa_moon_reflection: F(
    'vi',
    V('发动：选择自己场上 1 张节目法术，为其放置 1 枚喝彩指示物。', [onActivate({ k: 'programCounterChoose', n: 1 })], { atk: 500, def: 1000 }),
    V('发动：选择自己场上 1 张节目法术，为其放置 1 枚喝彩指示物，然后抽 1 张牌。', [
      onActivate({ k: 'programCounterChoose', n: 1, drawAfter: 1 }),
    ], { atk: 1000, def: 1500 }),
  ),
  nagisa_underwater_stage: F(
    'vo',
    V('迷人。交接 3（也可以将 2 枚喝彩标记或喝彩指示物当作 1 个交接素材使用）。这张卡可以被放置最多 4 个喝彩标记。', [], {
      atk: 3000,
      def: 3000,
      keywords: ['charm'],
    }),
    V('迷人。交接 3（也可以将 2 枚喝彩标记或喝彩指示物当作 1 个交接素材使用）。这张卡可以被放置最多 4 个喝彩标记。登场：获得 2 枚喝彩标记。', [
      play({ k: 'markSelf', n: 2 }),
    ], { atk: 3500, def: 3500, keywords: ['charm'] }),
    3,
  ),
  nagisa_thanks_day: F(
    'vi',
    V('从卡组将 1 张名字中带有「和泉渚」的角色卡加入手牌，然后抽 1 张牌。', [
      play({ k: 'searchNameChar', nameIncludes: ['和泉渚'], drawAfter: 1 }),
    ]),
    V('从卡组将 1 张名字中带有「和泉渚」的角色卡加入手牌，然后抽 2 张牌。', [
      play({ k: 'searchNameChar', nameIncludes: ['和泉渚'], drawAfter: 2 }),
    ]),
  ),
  nagisa_confluence: F(
    'vi',
    V('从卡组将 1 张记述有「喝彩标记」或「喝彩指示物」的法术卡加入手牌。', [
      play({ k: 'searchCheerSpell' }),
    ]),
    V('从卡组将 1 张记述有「喝彩标记」或「喝彩指示物」的法术卡加入手牌，然后抽 1 张牌。', [
      play({ k: 'searchCheerSpell', drawAfter: 1 }),
    ]),
  ),
  nagisa_gentle_meeting: F(
    'vi',
    V('选择自己场上 1 张节目法术，为其放置 1 枚喝彩指示物；回复己方 500 点气场（可以超过上限）。', [
      play({ k: 'gentleMeeting', heal: 500 }),
    ]),
    V('选择自己场上 1 张节目法术，为其放置 1 枚喝彩指示物；回复己方 1000 点气场（可以超过上限）。', [
      play({ k: 'gentleMeeting', heal: 1000 }),
    ]),
  ),
  nagisa_turn_light: F(
    'vo',
    V('发动：选择 1 项：为 1 个友方角色添加 1 枚喝彩标记；或摘除 1 枚友方角色的喝彩标记，为这张卡添加 1 个喝彩指示物。', [
      onActivate({ k: 'turnLightActivate' }),
    ]),
    V('发动：选择 1 项：为 1 个友方角色添加 1 枚喝彩标记；或摘除 1 枚友方角色的喝彩标记，为这张卡添加 1 个喝彩指示物并抽 1 张牌。', [
      onActivate({ k: 'turnLightActivate', drawOnRemove: 1 }),
    ]),
  ),

  // ───────────── 中立 新一批（9）· unsettled weather / 喝彩指示物 / 骰子 ─────────────
  neutral_birds_fish: F(
    'vi',
    V('发动：选择 2 次：减少敌方 300 点声势，或回复己方 300 点气场（可以突破上限）。', [
      onActivate({ k: 'birdFishChoose', n: 300 }),
    ]),
    V('发动：选择 2 次：减少敌方 500 点声势，或回复己方 500 点气场（可以突破上限）。', [
      onActivate({ k: 'birdFishChoose', n: 500 }),
    ]),
  ),
  neutral_shopping_street: F(
    'vi',
    V('从以下 3 个选项中选择 2 个：1. 回复己方 500 点气场（可以超过上限）；2. 抽 1 张卡；3. 在己方场上以守备表示创建 1 个 500/500 的「替身」Token。', [
      play({ k: 'shoppingChoose', heal: 500 }),
    ]),
    V('从以下 3 个选项中选择 2 个：1. 回复己方 800 点气场（可以超过上限）；2. 抽 1 张卡；3. 在己方场上以守备表示创建 1 个 500/500 的「替身」Token。', [
      play({ k: 'shoppingChoose', heal: 800 }),
    ]),
  ),
  neutral_camp_breakfast: F(
    'vi',
    V('从卡组和后台选择 1 张角色卡与 1 张法术卡加入手牌。', [play({ k: 'campBreakfast' })]),
    V('从卡组和后台选择 1 张角色卡与 1 张法术卡加入手牌，然后抽 1 张牌。', [
      play({ k: 'campBreakfast' }),
      play(draw(1)),
    ]),
  ),
  neutral_care: F(
    'vi',
    V('选择己方场上 1 个不处于休止状态的角色，使其进入休止状态；然后从卡组将 1 张与其相同颜色的法术卡加入手牌。', [
      play(choose({ k: 'careRest' }, 'canRest')),
    ]),
    V('选择己方场上 1 个不处于休止状态的角色，使其进入休止状态并获得 +300/+300；然后从卡组将 1 张与其相同颜色的法术卡加入手牌。', [
      play(choose({ k: 'careRest', buff: 300 }, 'canRest')),
    ]),
  ),
  neutral_mood_barometer: F(
    'vi',
    V('发动：抛掷 1 枚 6 面骰子：1. 失去己方 500 点气场；2. 敌方获得 1 层气势；3. 随机退场 1 个己方角色；4. 减少敌方 1000 点声势；5. 自己抽 1 张牌；6. 回复己方 500 点气场。', [
      onActivate({ k: 'moodBarometer', lose: 500, dmg: 1000, heal: 500 }),
    ]),
    V('发动：抛掷 1 枚 6 面骰子：1. 失去己方 300 点气场；2. 敌方获得 1 层气势；3. 随机退场 1 个己方角色；4. 减少敌方 1500 点声势；5. 自己抽 1 张牌；6. 回复己方 800 点气场。', [
      onActivate({ k: 'moodBarometer', lose: 300, dmg: 1500, heal: 800 }),
    ]),
  ),
  neutral_sea_fog: F(
    'vi',
    V('休眠 2。发动：退场己方 1 个角色，随后选择 1 项：这张卡获得等同于其登场所需交接数的喝彩指示物，或为敌方添加等同于其登场所需交接数的雾气指示物。', [
      onActivate({ k: 'seaFogActivate' }),
    ]),
    V('休眠 2。发动：退场己方 1 个角色，随后选择 1 项：这张卡获得等同于其登场所需交接数 +1 的喝彩指示物，或为敌方添加等同于其登场所需交接数 +1 的雾气指示物。', [
      onActivate({ k: 'seaFogActivate' }),
    ]),
    undefined,
    undefined,
    2,
  ),
  neutral_current_ionize: F(
    'vi',
    V('休眠 2。发动：休止己方 1 个角色，然后获得等同于己方场上休止角色数量的选择次数，从以下效果中选择对应次数：1. 抽 1 张；2. 为这张卡添加 1 个喝彩指示物；3. 从后台将 1 张成员角色卡加入手牌；4. 减少敌方 400 点声势。', [
      onActivate({ k: 'currentIonizeActivate' }),
    ]),
    V('休眠 2。发动：休止己方 1 个角色，然后获得等同于己方场上休止角色数量的选择次数，从以下效果中选择对应次数：1. 抽 1 张；2. 为这张卡添加 1 个喝彩指示物；3. 从后台将 1 张成员角色卡加入手牌；4. 减少敌方 500 点声势。', [
      onActivate({ k: 'currentIonizeActivate' }),
    ]),
    undefined,
    undefined,
    2,
  ),
  neutral_dawn_fog_moon_rain: F(
    'vi',
    V('休眠 X。1. 这张卡处于休眠状态时，己方回合结束时抽 1 张牌。2. 发动：这个回合可以额外进行 2 次角色登场；回合结束时，这张卡根据这个回合进行的额外登场次数获得等量休眠回合数。', [
      onActivate({ k: 'dawnExtraSummons', n: 2 }),
    ]),
    V('休眠 X。1. 这张卡处于休眠状态时，己方回合结束时抽 1 张牌。2. 发动：这个回合可以额外进行 3 次角色登场；回合结束时，这张卡根据这个回合进行的额外登场次数获得等量休眠回合数。', [
      onActivate({ k: 'dawnExtraSummons', n: 3 }),
    ]),
    undefined,
    undefined,
    undefined,
    true,
  ),
  neutral_holiday_rain: F(
    'vi',
    V('选择己方场上任意 1 张法术卡（节目 / 场地）并将其破坏。', [play({ k: 'holidayRain' })]),
    V('选择己方场上任意 1 张法术卡（节目 / 场地）并将其破坏，然后抽 1 张牌。', [
      play({ k: 'holidayRain' }),
      play(draw(1)),
    ]),
  ),

  // ═════════════ 橙 ═════════════
  yellow_dancer_aoi: F(
    'vo',
    V('速演。此卡攻击时：若你本回合有其他角色已攻击过，此卡本回合舞台能力 +1000。', [
      onAttack([{ k: 'buffSelf', atk: 1000 }], C_OTHER_ATTACKED),
    ], { atk: 1000, def: 500, keywords: ['haste'] }),
    V('速演。此卡攻击时：若你本回合有其他角色已攻击过，此卡本回合舞台能力 +1500。', [
      onAttack([{ k: 'buffSelf', atk: 1500 }], C_OTHER_ATTACKED),
    ], { atk: 1000, def: 500, keywords: ['haste'] }),
  ),
  yellow_stage_manager_yuzu: F(
    'da',
    V('登场：召唤 1 个 0/500「荧光棒」（聚光、快闪）；若你已有其他聚光角色，本回合获得 1 层高扬。', [
      { trigger: 'play', cond: C_SPOT1, ops: [mood(1)] },
      play({ k: 'summonTokens', token: 'stick', n: 1 }),
    ], { atk: 1000, def: 1500 }),
    V('登场：召唤 1 个 0/500「荧光棒」（聚光、快闪）；若你已有其他聚光角色，本回合获得 1 层高扬。', [
      { trigger: 'play', cond: C_SPOT1, ops: [mood(1)] },
      play({ k: 'summonTokens', token: 'stick', n: 1 }),
    ], { atk: 1500, def: 1500 }),
  ),
  yellow_stick_sea: F(
    'da',
    V('召唤最多 2 个 0/500「荧光棒」（聚光、快闪，守备表示）；若你场上有 3 个以上聚光角色，抽 1 张牌。', [
      play({ k: 'summonTokens', token: 'stick', n: 2 }),
      { trigger: 'play', cond: C_SPOT3, ops: [draw(1)] },
    ]),
    V('召唤最多 3 个 0/500「荧光棒」（聚光、快闪，守备表示）；若你场上有 3 个以上聚光角色，抽 1 张牌。', [
      play({ k: 'summonTokens', token: 'stick', n: 3 }),
      { trigger: 'play', cond: C_SPOT3, ops: [draw(1)] },
    ]),
  ),
  yellow_rhythm: F(
    'da',
    V('本回合 1 个友方角色可额外攻击 1 次；若其为速演角色，本回合舞台能力 +500。', [
      play(choose({ k: 'extraAttack', n: 1, hasteBonus: 500 })),
    ]),
    V('本回合 1 个友方角色可额外攻击 1 次；若其为速演角色，本回合舞台能力 +1000。', [
      play(choose({ k: 'extraAttack', n: 1, hasteBonus: 1000 })),
    ]),
  ),
  yellow_flash_live: F(
    'da',
    V('你的角色每回合首次攻击时，本回合其舞台能力 +1000。', [onAttack([{ k: 'buffSelf', atk: 1000 }], undefined, true)]),
    V('你的角色每回合首次攻击时，本回合其舞台能力 +1500。', [onAttack([{ k: 'buffSelf', atk: 1500 }], undefined, true)]),
  ),
  yellow_step_dancer: F(
    'da',
    V('速演。登场：若你本回合有其他角色攻击过，抽 1 张牌。', [{ trigger: 'play', cond: C_OTHER_ATTACKED, ops: [draw(1)] }], {
      atk: 1000,
      def: 1000,
      keywords: ['haste'],
    }),
    V('速演。登场：若你本回合有其他角色攻击过，抽 1 张牌。', [{ trigger: 'play', cond: C_OTHER_ATTACKED, ops: [draw(1)] }], {
      atk: 1500,
      def: 1000,
      keywords: ['haste'],
    }),
  ),
  yellow_encore_beat: F(
    'da',
    V('本回合 1 个友方角色舞台能力 +500，且可额外攻击 1 次。', [play(choose({ k: 'extraAttack', n: 1, bonusAtk: 500 }))]),
    V('本回合 1 个友方角色舞台能力 +1000，且可额外攻击 1 次。', [play(choose({ k: 'extraAttack', n: 1, bonusAtk: 1000 }))]),
  ),
  yellow_afterglow: F(
    'vi',
    V('你的回合结束时：若本回合有友方角色攻击过，抽 1 张牌。', [endTurn([draw(1)], C_ATTACKED)]),
    V('你的回合结束时：若本回合有友方角色攻击过，抽 2 张牌。', [endTurn([draw(2)], C_ATTACKED)]),
  ),
  ritsu_opening_dance: F(
    'da',
    V('速演。登场：在你空的角色位召唤 1 个 0/500「荧光棒」（聚光、快闪，守备表示登场）。', [
      play({ k: 'summonTokens', token: 'stick', n: 1 }),
    ], { atk: 1500, def: 500, keywords: ['haste'] }),
    V('速演。登场：在你空的角色位召唤 1 个 0/500「荧光棒」（聚光、快闪，守备表示登场）。', [
      play({ k: 'summonTokens', token: 'stick', n: 1 }),
    ], { atk: 2000, def: 500, keywords: ['haste'] }),
  ),
  ritsu_double_encore: F(
    'da',
    V('选择 1 个友方角色：本回合其可额外攻击 1 次；若它是速演角色，再 +1000 舞台能力。', [
      play(choose({ k: 'extraAttack', n: 1, hasteBonus: 1000 })),
    ]),
    V('选择 1 个友方角色：本回合其可额外攻击 1 次；若它是速演角色，再 +1500 舞台能力。', [
      play(choose({ k: 'extraAttack', n: 1, hasteBonus: 1500 })),
    ]),
  ),
  ritsu_wave: F(
    'da',
    V('召唤最多 2 个 0/500「荧光棒」（聚光、快闪，守备表示登场）；若你场上有 3 个以上聚光角色，抽 1 张牌。', [
      play({ k: 'summonTokens', token: 'stick', n: 2 }),
      { trigger: 'play', cond: C_SPOT3, ops: [draw(1)] },
    ]),
    V('召唤最多 3 个 0/500「荧光棒」（聚光、快闪，守备表示登场）；若你场上有 3 个以上聚光角色，抽 1 张牌。', [
      play({ k: 'summonTokens', token: 'stick', n: 3 }),
      { trigger: 'play', cond: C_SPOT3, ops: [draw(1)] },
    ]),
  ),
  ritsu_center_stage: F(
    'da',
    V('你的速演角色攻击时，本回合其舞台能力 +1000（每回合 1 次）。', [
      { trigger: 'hasteAttack', oncePerTurn: true, ops: [{ k: 'buffSelf', atk: 1000 }] },
    ]),
    V('你的速演角色攻击时，本回合其舞台能力 +1500（每回合 1 次）。', [
      { trigger: 'hasteAttack', oncePerTurn: true, ops: [{ k: 'buffSelf', atk: 1500 }] },
    ]),
  ),

  // ── 橙 天隙 凛音 专属 ──
  rinne_storm_thunder: F(
    'vo',
    V('交接 1。迷人、聚光。登场：所有不处于休止状态的友方角色进入休止状态。', [
      play({ k: 'restAllUnits' }),
    ], { atk: 1500, def: 2000, keywords: ['charm', 'spotlight'] }),
    V('交接 1。迷人、聚光。登场：所有不处于休止状态的友方角色进入休止状态。', [
      play({ k: 'restAllUnits' }),
    ], { atk: 2000, def: 2500, keywords: ['charm', 'spotlight'] }),
    1,
  ),
  rinne_electro_beat: F(
    'da',
    V('抽等同于自己场上休止角色数量的卡。', [play({ k: 'drawPerResting' })]),
    V('抽等同于自己场上休止角色数量的卡，再额外抽 1 张。', [play({ k: 'drawPerResting', bonus: 1 })]),
  ),
  rinne_homecoming: F(
    'vi',
    V('这张卡一直处于休止状态。发动：创建 1 个拥有快闪和聚光的替身，其舞台能力和舞台经验与自身数值相同。', [
      onActivate({ k: 'tokenCopyFromSelf', keywords: ['flash', 'spotlight'] }),
    ], { atk: 500, def: 1500 }),
    V('这张卡一直处于休止状态。发动：创建 1 个拥有快闪和聚光的替身，其舞台能力和舞台经验与自身数值相同。', [
      onActivate({ k: 'tokenCopyFromSelf', keywords: ['flash', 'spotlight'] }),
    ], { atk: 1000, def: 2000 }),
  ),
  rinne_no_homework: F(
    'vi',
    V('使 1 个友方角色进入休止状态并使其获得 +200/+300；若该角色原本就处于休止状态，则改为使其获得 +400/+600。', [
      play(choose({ k: 'restBuff', atk: 200, def: 300, restAtk: 400, restDef: 600 })),
    ]),
    V('使 1 个友方角色进入休止状态并使其获得 +300/+400；若该角色原本就处于休止状态，则改为使其获得 +500/+700。', [
      play(choose({ k: 'restBuff', atk: 300, def: 400, restAtk: 500, restDef: 700 })),
    ]),
  ),
  rinne_thunder_echo: F(
    'vo',
    V('发动：从卡组选 1 张黄色角色卡加入手牌，并从「使其舞台能力 +（场上休止角色数量 × 200）」与「使其舞台经验 +（场上休止角色数量 × 200）」中选择 1 项。', [
      onActivate({ k: 'searchYellowCharBuff', per: 200 }),
    ]),
    V('发动：从卡组选 1 张黄色角色卡加入手牌，并从「使其舞台能力 +（场上休止角色数量 × 300）」与「使其舞台经验 +（场上休止角色数量 × 300）」中选择 1 项。', [
      onActivate({ k: 'searchYellowCharBuff', per: 300 }),
    ]),
  ),
  rinne_dream_stage: F(
    'vi',
    V('每个回合结束时，使己方场上所有处于休止状态的角色获得 +200/+200。', [
      endTurn([{ k: 'buffRestingAll', atk: 200, def: 200 }]),
    ]),
    V('每个回合结束时，使己方场上所有处于休止状态的角色获得 +300/+300。', [
      endTurn([{ k: 'buffRestingAll', atk: 300, def: 300 }]),
    ]),
  ),
  rinne_swift_thunder: F(
    'da',
    V('登场，谢幕：抽 1 张牌。若抽到的是角色卡，使其下次登场后获得快闪和速演；若其原本就有对应关键词，则每个对应关键词改为为我方偶像添加 200 点气场（可超出上限）。', [
      play({ k: 'swiftThunderDraw' }),
      onDeath({ k: 'swiftThunderDraw' }),
    ], { atk: 1000, def: 1500 }),
    V('登场，谢幕：抽 1 张牌。若抽到的是角色卡，使其下次登场后获得快闪和速演；若其原本就有对应关键词，则每个对应关键词改为为我方偶像添加 200 点气场（可超出上限）。', [
      play({ k: 'swiftThunderDraw' }),
      onDeath({ k: 'swiftThunderDraw' }),
    ], { atk: 1500, def: 2000 }),
  ),
  rinne_flash_thunder: F(
    'vi',
    V('发动：减少敌方偶像 200 × 己方场上休止角色数量的气场。', [
      onActivate({ k: 'losePerResting', per: 200 }),
    ], { atk: 0, def: 1000 }),
    V('发动：减少敌方偶像 300 × 己方场上休止角色数量的气场。', [
      onActivate({ k: 'losePerResting', per: 300 }),
    ], { atk: 0, def: 1500 }),
  ),

  // ═════════════ 苍 ═════════════
  blue_harmony_cheng: F(
    'da',
    V('聚光。谢幕：抽 1 张牌，气场回复 500 点。', [onDeath(draw(1), heal(500))], {
      atk: 500,
      def: 2500,
      keywords: ['spotlight'],
    }),
    V('聚光。谢幕：抽 1 张牌，气场回复 1000 点。', [onDeath(draw(1), heal(1000))], {
      atk: 500,
      def: 2500,
      keywords: ['spotlight'],
    }),
  ),
  blue_gaze: F(
    'vi',
    V('使敌方获得 1 层虚弱，抽 1 张牌。', [play(weak(1), draw(1))]),
    V('使敌方获得 2 层虚弱，抽 1 张牌。', [play(weak(2), draw(1))]),
  ),
  blue_silence_requiem: F(
    'vo',
    V('对敌方造成 1500 点伤害。', [play(dmg(1500))]),
    V('对敌方造成 2000 点伤害。', [play(dmg(2000))]),
  ),
  blue_tuning_room: F(
    'vi',
    V('你的回合结束时：若你控制 2 个以上守备表示角色，气场回复 500 点。', [endTurn([heal(500)], C_DEF2)]),
    V('你的回合结束时：若你控制 2 个以上守备表示角色，气场回复 1000 点。', [endTurn([heal(1000)], C_DEF2)]),
  ),
  blue_bass_na: F(
    'da',
    V('谢幕：气场回复 1000 点。', [onDeath(heal(1000))], { atk: 1000, def: 2500 }),
    V('谢幕：气场回复 1500 点。', [onDeath(heal(1500))], { atk: 1000, def: 2500 }),
  ),
  blue_accompanist_shiori: F(
    'da',
    V('登场：若你控制其他守备表示角色，抽 1 张牌。', [{ trigger: 'play', cond: C_OTHER_DEF, ops: [draw(1)] }], {
      atk: 500,
      def: 2000,
    }),
    V('登场：若你控制其他守备表示角色，抽 1 张牌。', [{ trigger: 'play', cond: C_OTHER_DEF, ops: [draw(1)] }], {
      atk: 1000,
      def: 2000,
    }),
  ),
  blue_cool_judgment: F(
    'vi',
    V('使敌方获得 2 层虚弱；若你控制 2 个以上守备表示角色，抽 1 张牌。', [
      play(weak(2)),
      { trigger: 'play', cond: C_DEF2, ops: [draw(1)] },
    ]),
    V('使敌方获得 3 层虚弱；若你控制 2 个以上守备表示角色，抽 1 张牌。', [
      play(weak(3)),
      { trigger: 'play', cond: C_DEF2, ops: [draw(1)] },
    ]),
  ),
  blue_cool_style: F(
    'vi',
    V('你的回合结束时：若你控制 2 个以上守备表示角色，抽 1 张牌。', [endTurn([draw(1)], C_DEF2)]),
    V('你的回合结束时：若你控制 2 个以上守备表示角色，抽 1 张牌，气场回复 500 点。', [endTurn([draw(1), heal(500)], C_DEF2)]),
  ),
  mio_tuning_fork: F(
    'vi',
    V('登场：查看牌库顶 2 张，选 1 张加入手牌，另 1 张置于牌库底；若选的是角色卡，本回合获得 1 层高扬。', [
      play({ k: 'pickTop2', charMood: 1 }),
    ], { atk: 1000, def: 2000 }),
    V('登场：查看牌库顶 2 张，选 1 张加入手牌，另 1 张置于牌库底；若选的是角色卡，本回合获得 1 层高扬。', [
      play({ k: 'pickTop2', charMood: 1 }),
    ], { atk: 1500, def: 2000 }),
  ),
  mio_cool_encore: F(
    'vi',
    V('使敌方获得 2 层破防，抽 1 张牌；若你控制 2 个以上守备表示角色，本回合获得 1 层高扬。', [
      play(brk(2), draw(1)),
      { trigger: 'play', cond: C_DEF2, ops: [mood(1)] },
    ]),
    V('使敌方获得 3 层破防，抽 1 张牌；若你控制 2 个以上守备表示角色，本回合获得 1 层高扬。', [
      play(brk(3), draw(1)),
      { trigger: 'play', cond: C_DEF2, ops: [mood(1)] },
    ]),
  ),
  mio_keyboard_duo: F(
    'da',
    V('登场：若你控制其他守备表示角色，本回合此卡舞台经验 +1000。', [
      { trigger: 'play', cond: C_OTHER_DEF, ops: [{ k: 'buffSelf', def: 1000 }] },
    ], { atk: 1500, def: 1500 }),
    V('登场：若你控制其他守备表示角色，本回合此卡舞台经验 +1000。', [
      { trigger: 'play', cond: C_OTHER_DEF, ops: [{ k: 'buffSelf', def: 1000 }] },
    ], { atk: 2000, def: 1500 }),
  ),
  mio_etude: F(
    'da',
    V('你的回合结束时：若你控制 3 个以上守备表示角色，气场回复 1000 点。', [endTurn([heal(1000)], C_DEF3)]),
    V('你的回合结束时：若你控制 3 个以上守备表示角色，气场回复 1500 点。', [endTurn([heal(1500)], C_DEF3)]),
  ),
  // ── 月城 澪专属（8） ──
  mio_lake_fairy: F(
    'vo',
    V('交接 1。登场，发动：发现 1 张任意蓝色法术卡。', [
      play({ k: 'discoverBlueSpell' }),
      onActivate({ k: 'discoverBlueSpell' }),
    ], { atk: 2000, def: 100 }),
    V('交接 1。登场，发动：发现 1 张任意蓝色法术卡。', [
      play({ k: 'discoverBlueSpell' }),
      onActivate({ k: 'discoverBlueSpell' }),
    ], { atk: 2500, def: 500 }),
    1,
  ),
  mio_trial_song: F(
    'vo',
    V('登场：抽 1 张牌；谢幕：对敌方造成 1000 点声势伤害。', [
      play(draw(1)),
      onDeath(dmg(1000)),
    ], { atk: 1200, def: 1200 }),
    V('登场：抽 1 张牌并获得 1 层高扬；谢幕：对敌方造成 1600 点声势伤害。', [
      play(draw(1)),
      play(mood(1)),
      onDeath(dmg(1600)),
    ], { atk: 1500, def: 1500 }),
  ),
  mio_desire: F(
    'vi',
    V('支付 500 点气场，从卡组选择 1 张「渴求」以外的即兴法术卡，将它的 2 张复制加入手牌（原卡留在卡组）。', [
      play(lose(500), { k: 'searchInstantCopy', copies: 2, excludeCardId: 'mio_desire' }),
    ]),
    V('支付 300 点气场，从卡组选择 1 张「渴求」以外的即兴法术卡，将它的 2 张复制加入手牌（原卡留在卡组）。', [
      play(lose(300), { k: 'searchInstantCopy', copies: 2, excludeCardId: 'mio_desire' }),
    ]),
  ),
  mio_sunset_longing: F(
    'vi',
    V('支付 500 点气场，减少敌方 600 点声势。垂危：额外减少敌方 600 点声势。', [
      play(lose(500), dmg(600)),
      { trigger: 'play', cond: C_CRITICAL, ops: [dmg(600)] },
    ]),
    V('支付 500 点气场，减少敌方 900 点声势。垂危：额外减少敌方 900 点声势。', [
      play(lose(500), dmg(900)),
      { trigger: 'play', cond: C_CRITICAL, ops: [dmg(900)] },
    ]),
  ),
  mio_moon_shadow: F(
    'vi',
    V('登场，发动：选择支付 100～600 点气场中的 1 个档位，这张卡的舞台能力与舞台经验上升那个数值。垂危：这张卡获得迷人。', [
      play({ k: 'moonShadowPay' }),
      { trigger: 'play', cond: C_CRITICAL, ops: [{ k: 'grantKeywordSelf', keyword: 'charm' }] },
      onActivate({ k: 'moonShadowPay' }),
      { trigger: 'activate', cond: C_CRITICAL, ops: [{ k: 'grantKeywordSelf', keyword: 'charm' }] },
    ], { atk: 1200, def: 100 }),
    V('登场，发动：选择支付 100～600 点气场中的 1 个档位，这张卡的舞台能力与舞台经验上升那个数值。垂危：这张卡获得迷人。', [
      play({ k: 'moonShadowPay' }),
      { trigger: 'play', cond: C_CRITICAL, ops: [{ k: 'grantKeywordSelf', keyword: 'charm' }] },
      onActivate({ k: 'moonShadowPay' }),
      { trigger: 'activate', cond: C_CRITICAL, ops: [{ k: 'grantKeywordSelf', keyword: 'charm' }] },
    ], { atk: 1700, def: 500 }),
  ),
  mio_deep_sea_palace: F(
    'da',
    V('发动：本回合你下次使用即兴法术时，支付 500 点气场，将其 1 张复制置入你的手牌。', [
      onActivate({ k: 'armInstantCopy', cost: 500 }),
    ], { atk: 1000, def: 300 }),
    V('发动：本回合你下次使用即兴法术时，支付 300 点气场，将其 1 张复制置入你的手牌。', [
      onActivate({ k: 'armInstantCopy', cost: 300 }),
    ], { atk: 1500, def: 300 }),
  ),
  mio_stage_tide: F(
    'vi',
    V('为己方场上所有节目法术添加 1 点潮汐指示物。', [play({ k: 'addTideAll', n: 1 })]),
    V('为己方场上所有节目法术添加 2 点潮汐指示物。', [play({ k: 'addTideAll', n: 2 })]),
  ),
  mio_moon_wave: F(
    'vi',
    V('1. 登场：支付等同于己方场上节目法术数量 × 100 点的气场，为己方场上所有节目法术添加 1 个潮汐指示物。2. 这张卡在场上时，潮汐指示物为己方偶像恢复气场时，这张卡获得恢复值等量的舞台能力和舞台经验。', [
      play({ k: 'moonWavePlay' }),
    ], { atk: 400, def: 400 }),
    V('1. 登场：支付等同于己方场上节目法术数量 × 100 点的气场，为己方场上所有节目法术添加 1 个潮汐指示物。2. 这张卡在场上时，潮汐指示物为己方偶像恢复气场时，这张卡获得恢复值等量的舞台能力和舞台经验。', [
      play({ k: 'moonWavePlay' }),
    ], { atk: 800, def: 800 }),
  ),
  mio_true_curtain: F(
    'vi',
    V('这张卡使用后从游戏中除外。将己方气场支付至 100 点；每因此法失去 200 点气场，随机为己方场上 1 个节目法术添加 1 个潮汐指示物；己方场上所有角色获得等同于支付气场的舞台能力。', [
      play({ k: 'trueCurtain', per: 200 }),
    ]),
    V('这张卡使用后从游戏中除外。将己方气场支付至 100 点；每因此法失去 100 点气场，随机为己方场上 1 个节目法术添加 1 个潮汐指示物；己方场上所有角色获得等同于支付气场的舞台能力。', [
      play({ k: 'trueCurtain', per: 100 }),
    ]),
  ),

  // ═════════════ 堇 ═════════════
  purple_weird_actor_sho: F(
    'vi',
    V('登场：失去 500 点气场，本回合获得 2 层高扬。', [play(lose(500), mood(2))], { atk: 1500, def: 1500 }),
    V('登场：失去 500 点气场，本回合获得 2 层高扬。', [play(lose(500), mood(2))], { atk: 2000, def: 1500 }),
  ),
  purple_secret_deal: F(
    'vi',
    V('失去 500 点气场，抽 2 张牌，本回合获得 1 层高扬。', [play(lose(500), draw(2), mood(1))]),
    V('失去 500 点气场，抽 2 张牌，本回合获得 2 层高扬。', [play(lose(500), draw(2), mood(2))]),
  ),
  purple_finale_witch: F(
    'vo',
    V('交接 2。登场：对敌方造成 1500 点声势伤害并施加 2 层破防。', [
      play(dmg(1500), brk(2)),
    ], { atk: 1600, def: 2000 }),
    V('交接 2。登场：对敌方造成 2200 点声势伤害并施加 3 层破防。', [
      play(dmg(2200), brk(3)),
    ], { atk: 2000, def: 2400 }),
    2,
  ),
  purple_twin_stand_in: F(
    'vi',
    V('选择 1 个友方角色：在空的角色位召唤 1 个「替身」Token（舞台能力 / 舞台经验与其当前数值相同，守备表示登场，无效果）。', [
      play(choose({ k: 'tokenCopy' })),
    ]),
    V('选择 1 个友方角色：在空的角色位召唤 1 个「替身」Token（舞台能力 / 舞台经验与其当前数值相同，守备表示登场，无效果）；然后抽 1 张牌。', [
      play(choose({ k: 'tokenCopy' })),
      play(draw(1)),
    ]),
  ),
  purple_encore_song: F(
    'vi',
    V('从你的后台将 1 张角色卡加入手牌，气场回复 500 点；本回合获得 1 层高扬。', [play({ k: 'returnBackstage', filter: 'character' }, heal(500)), play(mood(1))]),
    V('从你的后台将 1 张角色卡加入手牌，气场回复 500 点；本回合获得 2 层高扬。', [play({ k: 'returnBackstage', filter: 'character' }, heal(500)), play(mood(2))]),
  ),
  purple_standin_shizuku: F(
    'vi',
    V('交接 1。登场：抽 1 张牌，气场回复 500 点。', [play(draw(1), heal(500))], { atk: 1000, def: 1500 }),
    V('交接 1。登场：抽 1 张牌，气场回复 500 点。', [play(draw(1), heal(500))], { atk: 1500, def: 1500 }),
    1,
  ),
  purple_curtain_swap: F(
    'vi',
    V('将 1 个友方角色送入后台（非破坏），然后抽 1 张牌，气场回复 500 点。', [play(choose({ k: 'sendToBackstage' })), play(draw(1), heal(500))]),
    V('将 1 个友方角色送入后台（非破坏），然后抽 2 张牌，气场回复 500 点。', [play(choose({ k: 'sendToBackstage' })), play(draw(2), heal(500))]),
  ),
  purple_relay_echo: F(
    'vi',
    V('你以交接登场角色时，抽 1 张牌。', [{ trigger: 'relay', ops: [draw(1)] }]),
    V('你以交接登场角色时，抽 1 张牌，气场回复 500 点。', [{ trigger: 'relay', ops: [draw(1), heal(500)] }]),
  ),
  yoru_masked_act: F(
    'vi',
    V('登场：若你的后台没有卡，气场回复 500 点；然后从后台随机将 1 张卡加入手牌。', [
      { trigger: 'play', cond: { k: 'negate', cond: { k: 'backstageAtLeast', n: 1 } }, ops: [heal(500)] },
      play({ k: 'backstageRandomDraw', n: 1 }),
    ], { atk: 1500, def: 2000 }),
    V('登场：若你的后台没有卡，气场回复 1000 点；然后从后台随机将 1 张卡加入手牌。', [
      { trigger: 'play', cond: { k: 'negate', cond: { k: 'backstageAtLeast', n: 1 } }, ops: [heal(1000)] },
      play({ k: 'backstageRandomDraw', n: 1 }),
    ], { atk: 2000, def: 2000 }),
  ),
  yoru_secret_script: F(
    'vi',
    V('抽 2 张牌，本回合获得 1 层高扬。', [play(draw(2), mood(1))]),
    V('抽 3 张牌，本回合获得 1 层高扬。', [play(draw(3), mood(1))]),
  ),
  yoru_backstage_fingers: F(
    'vi',
    V('你的回合结束时：若你的后台有 1 张以上卡，气场回复 500 点。', [endTurn([heal(500)], { k: 'backstageAtLeast', n: 1 })], { atk: 1500, def: 1500 }),
    V('你的回合结束时：若你的后台有 1 张以上卡，气场回复 1000 点。', [endTurn([heal(1000)], { k: 'backstageAtLeast', n: 1 })], { atk: 1500, def: 2000 }),
  ),
  yoru_curtain_call: F(
    'vi',
    V('使敌方获得 2 层破防与 1 层虚弱，抽 1 张牌。', [play(brk(2), weak(1), draw(1))]),
    V('使敌方获得 2 层破防与 2 层虚弱，抽 1 张牌。', [play(brk(2), weak(2), draw(1))]),
  ),

  // ═════════════ 堇 · 神宫寺 其方 ═════════════
  kihou_quiet_night: F(
    'vi',
    V('从卡组将 1 张紫色角色卡加入手牌。若加入的卡名字中带有「神宫寺其方」，为敌方添加 2 层雾气指示物。这张卡使用后从游戏中除外。', [
      play({ k: 'searchPurpleCharFog', fog: 2 }),
    ]),
    V('从卡组将 1 张紫色角色卡加入手牌。若加入的卡名字中带有「神宫寺其方」，为敌方添加 3 层雾气指示物；然后抽 1 张牌。这张卡使用后从游戏中除外。', [
      play({ k: 'searchPurpleCharFog', fog: 3 }),
      play(draw(1)),
    ]),
  ),
  kihou_fading_curtain: F(
    'vi',
    V('将所有我方场上的角色卡送入后台。每送入 1 个，为敌方添加 1 层雾气指示物并恢复自身 200 点气场。', [
      play({ k: 'fadeCurtain', heal: 200 }),
    ]),
    V('将所有我方场上的角色卡送入后台。每送入 1 个，为敌方添加 1 层雾气指示物并恢复自身 300 点气场。', [
      play({ k: 'fadeCurtain', heal: 300 }),
    ]),
  ),
  kihou_light_fog: F(
    'vi',
    V('将 1 个友方角色送入后台（非破坏）；若如此做，使敌方获得 2 层破防与 1 层虚弱。', [
      play(choose({ k: 'sendToBackstage' })),
      play(brk(2), weak(1)),
    ]),
    V('将 1 个友方角色送入后台（非破坏）；若如此做，使敌方获得 2 层破防与 2 层虚弱。', [
      play(choose({ k: 'sendToBackstage' })),
      play(brk(2), weak(2)),
    ]),
  ),
  kihou_like_smoke: F(
    'vi',
    V('使敌方声势 +1000（可超过上限），并为敌方添加 1 层雾气指示物。', [
      play({ k: 'enemyMomentumPlus', n: 1000 }),
      play({ k: 'addFogEnemy', n: 1 }),
    ]),
    V('使敌方声势 +1500（可超过上限），并为敌方添加 1 层雾气指示物。', [
      play({ k: 'enemyMomentumPlus', n: 1500 }),
      play({ k: 'addFogEnemy', n: 1 }),
    ]),
  ),
  kihou_i_gaze: F(
    'vi',
    V('交接 2。谢幕：为敌方添加 1 层雾气指示物，然后其每有 1 层雾气指示物，就为我方增加 500 点气场（可超过上限）。', [
      onDeath({ k: 'addFogEnemy', n: 1 }, { k: 'healPerEnemyFog', per: 500 }),
    ], { atk: 3000, def: 2500 }),
    V('交接 2。谢幕：为敌方添加 1 层雾气指示物，然后其每有 1 层雾气指示物，就为我方增加 800 点气场（可超过上限）。', [
      onDeath({ k: 'addFogEnemy', n: 1 }, { k: 'healPerEnemyFog', per: 800 }),
    ], { atk: 3500, def: 3000 }),
    2,
  ),
  kihou_fog_moon: F(
    'vi',
    V('登场：从卡组和后台中将 1 张记述有「雾气指示物」的卡加入手牌。', [
      play({ k: 'searchFogCard' }),
    ], { atk: 1000, def: 1500 }),
    V('登场：从卡组和后台中将 1 张记述有「雾气指示物」的卡加入手牌，气场回复 500 点。', [
      play({ k: 'searchFogCard' }),
      play(heal(500)),
    ], { atk: 1500, def: 1500 }),
  ),
  kihou_sakura_path: F(
    'vi',
    V('交接 1。登场、谢幕：为敌方添加 1 层雾气指示物。', [
      play({ k: 'addFogEnemy', n: 1 }),
      onDeath({ k: 'addFogEnemy', n: 1 }),
    ], { atk: 2000, def: 2000 }),
    V('交接 1。登场、谢幕：为敌方添加 1 层雾气指示物；登场时气场回复 500 点。', [
      play({ k: 'addFogEnemy', n: 1 }, heal(500)),
      onDeath({ k: 'addFogEnemy', n: 1 }),
    ], { atk: 2500, def: 2000 }),
    1,
  ),
  kihou_person_in_rain: F(
    'vi',
    V('这张卡的舞台能力和舞台经验始终等于双方雾气指示物总和数量 × 300 点。', [], { atk: 0, def: 0 }),
    V('这张卡的舞台能力和舞台经验始终等于双方雾气指示物总和数量 × 400 点。', [], { atk: 0, def: 0 }),
  ),

  // ═════════════ 苍 · 桐生茜 专属（8，巡演面独立设计） ═════════════
  akane_memory_moonlight: F(
    'vi',
    V('发现 1 张任意蓝色法术卡（三选一）。', [play({ k: 'discoverBlueSpell' })]),
    V('发现 1 张任意蓝色法术卡（三选一）；本回合获得 1 层高扬。', [play({ k: 'discoverBlueSpell' }, mood(1))]),
  ),
  akane_early_bus: F(
    'vi',
    V('谢幕：回复 800 点气场。', [onDeath(heal(800))], { atk: 300, def: 1500 }),
    V('谢幕：回复 1200 点气场。', [onDeath(heal(1200))], { atk: 300, def: 1500 }),
  ),
  akane_old_tales_sea: F(
    'vi',
    V('从后台选择 1 张法术卡加入手牌，并抽 1 张牌。', [play({ k: 'returnBackstage', filter: 'any' }, draw(1))]),
    V('从后台选择 1 张法术卡加入手牌，并抽 2 张牌。', [play({ k: 'returnBackstage', filter: 'any' }, draw(2))]),
  ),
  akane_opening_curtain: F(
    'vi',
    V('交接 2。登场：这张卡获得 +300/+300。发动：从卡组选择 1 张即兴法术卡，将它的 1 张复制加入手牌。', [
      play({ k: 'buffSelf', atk: 300, def: 300 }),
      onActivate({ k: 'searchInstantCopy', copies: 1, excludeCardId: 'akane_opening_curtain' }),
    ], { atk: 1800, def: 1800 }),
    V('交接 2。登场：这张卡获得 +500/+500。发动：从卡组选择 1 张即兴法术卡，将它的 1 张复制加入手牌。', [
      play({ k: 'buffSelf', atk: 500, def: 500 }),
      onActivate({ k: 'searchInstantCopy', copies: 1, excludeCardId: 'akane_opening_curtain' }),
    ], { atk: 1800, def: 1800 }),
    2,
  ),
  akane_celebration_solace: F(
    'vi',
    V('回复 2000 点气场（可以超过上限）。', [play({ k: 'healUncapped', n: 2000 })]),
    V('回复 2600 点气场（可以超过上限）。', [play({ k: 'healUncapped', n: 2600 })]),
  ),
  akane_hype_peak: F(
    'vi',
    V('发动：选择 1 个友方角色，本场战斗中其获得 +200/+200。', [
      onActivate(choose({ k: 'buffBoth', n: 200, duration: 'battle' })),
    ]),
    V('发动：选择 1 个友方角色，本场战斗中其获得 +300/+300。', [
      onActivate(choose({ k: 'buffBoth', n: 300, duration: 'battle' })),
    ]),
  ),
  akane_midnight_overtime: F(
    'vi',
    V('支付 500 点气场，抽 2 张牌。', [play(lose(500), draw(2))]),
    V('支付 300 点气场，抽 2 张牌。', [play(lose(300), draw(2))]),
  ),
  akane_perfect_finale: F(
    'vi',
    V('迷人、速演、聚光。发动：这张卡每有 1000 点舞台能力，减少敌方 100 点声势；每有 500 点舞台能力，回复己方 100 点气场（可以超过上限）。', [
      onActivate({ k: 'akaneFinale' }),
    ], { atk: 100, def: 100, keywords: ['charm', 'haste', 'spotlight'] }),
    V('迷人、速演、聚光。发动：这张卡每有 1000 点舞台能力，减少敌方 100 点声势；每有 500 点舞台能力，回复己方 100 点气场（可以超过上限）。', [
      onActivate({ k: 'akaneFinale' }),
    ], { atk: 300, def: 300, keywords: ['charm', 'haste', 'spotlight'] }),
  ),

  // ── 中立 · 新一批（9） ──
  neutral_wake_up: F(
    'vi',
    V('休止 1 个未休止的友方角色，从卡组随机将 1 张与其相同颜色的角色卡加入手牌；被休止的角色与加入手牌的角色均获得 +200/+200。', [
      play(choose({ k: 'wakeUpRest', buff: 200 }, 'wakeUpValid')),
    ]),
    V('休止 1 个未休止的友方角色，从卡组随机将 1 张与其相同颜色的角色卡加入手牌；被休止的角色与加入手牌的角色均获得 +300/+300。', [
      play(choose({ k: 'wakeUpRest', buff: 300 }, 'wakeUpValid')),
    ]),
  ),
  neutral_clear_tea: F(
    'vi',
    V('使 1 个休止状态的友方角色获得速演，并使其获得 +300 舞台能力。', [
      play(choose({ k: 'teaHaste', atk: 300 }, 'resting')),
    ]),
    V('使 1 个休止状态的友方角色获得速演，并使其获得 +500 舞台能力。', [
      play(choose({ k: 'teaHaste', atk: 500 }, 'resting')),
    ]),
  ),
  neutral_agency_leisure: F(
    'vi',
    V('从卡组随机将 1 张名字中带有「神宫寺其方」「天隙凛音」或「和泉渚」的角色卡加入手牌，并使其获得 +500 舞台经验。', [
      play({ k: 'agencyLeisure', defBonus: 500 }),
    ]),
    V('从卡组随机将 1 张名字中带有「神宫寺其方」「天隙凛音」或「和泉渚」的角色卡加入手牌，并使其获得 +800 舞台经验。', [
      play({ k: 'agencyLeisure', defBonus: 800 }),
    ]),
  ),
  neutral_study_practice: F(
    'vi',
    V('从以下 2 个效果中选择 1 个：选择自己场上 1 个友方角色，直到回合结束其舞台能力 +1000；或从卡组随机将 1 张角色卡加入手牌，并使其获得 +400/+200。', [
      play({ k: 'studyChoose', turnAtk: 1000, cardAtk: 400, cardDef: 200 }),
    ]),
    V('从以下 2 个效果中选择 1 个：选择自己场上 1 个友方角色，直到回合结束其舞台能力 +1500；或从卡组随机将 1 张角色卡加入手牌，并使其获得 +600/+400。', [
      play({ k: 'studyChoose', turnAtk: 1500, cardAtk: 600, cardDef: 400 }),
    ]),
  ),
  neutral_mist_arc: F(
    'vo',
    V('发动：选择己方场上 1 个休止状态的角色送入后台，然后选择 1 项生效：· 创建 1 个具有其属性值、拥有快闪与聚光的「替补」，并从卡组随机将 1 张角色卡加入手牌；· 从卡组随机将 1 张法术卡加入手牌，并为敌方添加 1 点雾气指示物。', [
      onActivate({ k: 'arcActivate', tokenBonus: 0 }),
    ]),
    V('发动：选择己方场上 1 个休止状态的角色送入后台，然后选择 1 项生效：· 创建 1 个具有其属性值 +500、拥有快闪与聚光的「替补」，并从卡组随机将 1 张角色卡加入手牌；· 从卡组随机将 1 张法术卡加入手牌，并为敌方添加 1 点雾气指示物。', [
      onActivate({ k: 'arcActivate', tokenBonus: 500 }),
    ]),
  ),
  neutral_breakfast_service: F(
    'vi',
    V('己方气场 +1000（可超过上限）。', [play({ k: 'healUncapped', n: 1000 })]),
    V('己方气场 +1500（可超过上限）。', [play({ k: 'healUncapped', n: 1500 })]),
  ),
  neutral_dessert_time: F(
    'vi',
    V('每个回合结束时，己方气场 +300（可超过上限）。', [endTurn([{ k: 'healUncapped', n: 300 }])]),
    V('每个回合结束时，己方气场 +500（可超过上限）。', [endTurn([{ k: 'healUncapped', n: 500 }])]),
  ),
  neutral_after_school: F(
    'vi',
    V('己方已损失气场每满 1000，抽 1 张卡（最多抽 3 张）。', [
      play({ k: 'drawMissingAura', per: 1000, max: 3 }),
    ]),
    V('己方已损失气场每满 800，抽 1 张卡（最多抽 4 张）。', [
      play({ k: 'drawMissingAura', per: 800, max: 4 }),
    ]),
  ),
  neutral_hazy_heartbeat: F(
    'vo',
    V('休眠 1。发动：减少敌方声势等同于 200 × 己方场上休止角色数量 + 100 × 双方雾气指示物总和。', [
      onActivate({ k: 'heartbeat', restPer: 200, fogPer: 100 }),
    ]),
    V('休眠 1。发动：减少敌方声势等同于 300 × 己方场上休止角色数量 + 150 × 双方雾气指示物总和。', [
      onActivate({ k: 'heartbeat', restPer: 300, fogPer: 150 }),
    ]),
    undefined,
    undefined,
    1,
  ),

  // ═════════════ 白 · 中立 Neutral ═════════════
  white_guest_star: F(
    'vi',
    V('登场：本回合另 1 个友方角色舞台能力 +500。', [play(choose({ k: 'buffAtk', n: 500, duration: 'turn' }, 'other'))], {
      atk: 1000,
      def: 1500,
    }),
    V('登场：本回合另 1 个友方角色舞台能力 +1000。', [play(choose({ k: 'buffAtk', n: 1000, duration: 'turn' }, 'other'))], {
      atk: 1000,
      def: 1500,
    }),
  ),
  white_universal_cheer: F(
    'vi',
    V('本回合 1 个友方角色 +500/+500。', [play(choose({ k: 'buffBoth', n: 500, duration: 'turn' }))]),
    V('本回合 1 个友方角色 +1000/+1000。', [play(choose({ k: 'buffBoth', n: 1000, duration: 'turn' }))]),
  ),
  white_stage_support: F(
    'vi',
    V('抽 2 张牌。', [play(draw(2))]),
    V('抽 2 张牌，气场回复 500 点。', [play(draw(2), heal(500))]),
  ),
  white_daylight_theater: F(
    'da',
    V('你的角色以守备表示登场的回合，你抽 1 张牌（每回合 1 次）。', [
      { trigger: 'defenseEnter', oncePerTurn: true, ops: [draw(1)] },
    ]),
    V('你的角色以守备表示登场的回合，你抽 1 张牌，且该角色本回合舞台经验 +500（每回合 1 次）。', [
      { trigger: 'defenseEnter', oncePerTurn: true, ops: [draw(1), { k: 'buffSelf', def: 500 }] },
    ]),
  ),
  white_temp_sub: F(
    'da',
    V('在你空的角色位召唤 1 个 500/1000「替补」（守备表示登场，无效果）。', [
      play({ k: 'summonTokens', token: 'sub', n: 1 }),
    ]),
    V('在你空的角色位召唤 1 个 1000/1500「替补」（守备表示登场，无效果）。', [
      play({ k: 'summonTokens', token: 'sub', n: 1, atk: 1000, def: 1500 }),
    ]),
  ),
  white_trainee_rin: F(
    'vo',
    V('没有特殊效果。', [], { atk: 1500, def: 1500 }),
    V('没有特殊效果。', [], { atk: 2000, def: 1500 }),
  ),
  white_backstage_staff: F(
    'da',
    V('没有特殊效果。', [], { atk: 500, def: 2000 }),
    V('没有特殊效果。', [], { atk: 1000, def: 2000 }),
  ),
  white_rehearsal: F(
    'vi',
    V('抽 1 张牌；若你本回合尚未进行常规登场，获得 1 层高扬。', [
      play(draw(1)),
      { trigger: 'play', cond: C_NOT_SUMMONED, ops: [mood(1)] },
    ]),
    V('抽 2 张牌；若你本回合尚未进行常规登场，获得 1 层高扬。', [
      play(draw(2)),
      { trigger: 'play', cond: C_NOT_SUMMONED, ops: [mood(1)] },
    ]),
  ),
  white_encore_call: F(
    'vo',
    V('本回合 1 个友方角色舞台能力 +1000。', [play(choose({ k: 'buffAtk', n: 1000, duration: 'turn' }))]),
    V('本回合 1 个友方角色舞台能力 +1500。', [play(choose({ k: 'buffAtk', n: 1500, duration: 'turn' }))]),
  ),
  white_stage_novice: F(
    'vo',
    V('没有特殊效果。', [], { atk: 1500, def: 500 }),
    V('没有特殊效果。', [], { atk: 2000, def: 500 }),
  ),
  white_light_crew: F(
    'da',
    V('登场：若此卡以守备表示登场，抽 1 张牌。', [{ trigger: 'play', cond: C_SELF_DEF, ops: [draw(1)] }], {
      atk: 500,
      def: 1000,
    }),
    V('登场：若此卡以守备表示登场，抽 1 张牌。', [{ trigger: 'play', cond: C_SELF_DEF, ops: [draw(1)] }], {
      atk: 1000,
      def: 1000,
    }),
  ),
  white_double_rehearsal: F(
    'vi',
    V('抽 1 张牌；若你场上有 2 个以上守备表示角色，再抽 1 张牌。', [
      play(draw(1)),
      { trigger: 'play', cond: C_DEF2, ops: [draw(1)] },
    ]),
    V('抽 2 张牌；若你场上有 2 个以上守备表示角色，再抽 1 张牌。', [
      play(draw(2)),
      { trigger: 'play', cond: C_DEF2, ops: [draw(1)] },
    ]),
  ),
  white_star_maker: F(
    'vi',
    V('你的回合结束时：若你控制 3 个以上角色，气场回复 500 点。', [endTurn([heal(500)], C_ALLY3)]),
    V('你的回合结束时：若你控制 3 个以上角色，气场回复 1000 点。', [endTurn([heal(1000)], C_ALLY3)]),
  ),
  white_stage_rig: F(
    'da',
    V('选择 1 个友方角色：本回合其舞台经验 +1000，然后抽 1 张牌。', [
      play(choose({ k: 'buffDef', n: 1000, duration: 'turn' })),
      play(draw(1)),
    ]),
    V('选择 1 个友方角色：本回合其舞台经验 +1500，然后抽 1 张牌。', [
      play(choose({ k: 'buffDef', n: 1500, duration: 'turn' })),
      play(draw(1)),
    ]),
  ),
  white_mc_chan: F(
    'vo',
    V('登场：抽 1 张牌。', [play(draw(1))], { atk: 1000, def: 1000 }),
    V('登场：抽 1 张牌。', [play(draw(1))], { atk: 1500, def: 1000 }),
  ),
  white_gala_stage: F(
    'vi',
    V('你的回合结束时：若本回合你进行过常规登场，气场回复 500 点。', [endTurn([heal(500)], C_SUMMONED)]),
    V('你的回合结束时：若本回合你进行过常规登场，气场回复 1000 点。', [endTurn([heal(1000)], C_SUMMONED)]),
  ),
  // ───────────── 中立扩充：星见幕间（12 张巡演面，独立设计） ─────────────
  neutral_stagehand_iwa: F(
    'da',
    V('聚光。没有额外效果。', [], { atk: 500, def: 2000, keywords: ['spotlight'] }),
    V('聚光。没有额外效果。', [], { atk: 500, def: 2500, keywords: ['spotlight'] }),
  ),
  neutral_harmony_trainee: F(
    'da',
    V('速演。登场：本回合获得 1 层高扬。', [play(mood(1))], {
      atk: 1000,
      def: 500,
      keywords: ['haste'],
    }),
    V('速演。登场：本回合获得 2 层高扬。', [play(mood(2))], {
      atk: 1000,
      def: 500,
      keywords: ['haste'],
    }),
  ),
  neutral_hot_coffee: F(
    'vo',
    V('气场回复 500 点，抽 1 张牌。', [play(heal(500), draw(1))]),
    V('气场回复 1000 点，抽 1 张牌。', [play(heal(1000), draw(1))]),
  ),
  neutral_rock_guitar: F(
    'vo',
    V('登场：使敌方获得 2 层破防（敌方受到的伤害 +50%）。', [play(brk(2))], { atk: 1500, def: 1000 }),
    V('登场：使敌方获得 3 层破防（敌方受到的伤害 +50%）。', [play(brk(3))], { atk: 2000, def: 1000 }),
  ),
  neutral_night_store: F(
    'vi',
    V('气场回复 1000 点。垂危：再获得 1 层高扬并抽 1 张牌。', [
      play(heal(1000)),
      { trigger: 'play', cond: C_CRITICAL, ops: [mood(1), draw(1)] },
    ]),
    V('气场回复 1500 点。垂危：再获得 1 层高扬并抽 1 张牌。', [
      play(heal(1500)),
      { trigger: 'play', cond: C_CRITICAL, ops: [mood(1), draw(1)] },
    ]),
  ),
  neutral_rain_studio: F(
    'vo',
    V('持续 3。你的回合开始时：抽 1 张牌，气场回复 300 点。', [
      { trigger: 'turnStart', ops: [draw(1), heal(300)] },
    ]),
    V('持续 3。你的回合开始时：抽 1 张牌，气场回复 500 点。', [
      { trigger: 'turnStart', ops: [draw(1), heal(500)] },
    ]),
    undefined,
    3,
  ),
  neutral_lighting_director: F(
    'vi',
    V('聚光。登场：选择 1 个友方角色本回合舞台能力 +500，己方获得 1 层高扬。', [
      play(choose({ k: 'buffAtk', n: 500, duration: 'turn' })),
      play(mood(1)),
    ], { atk: 1500, def: 1500, keywords: ['spotlight'] }),
    V('聚光。登场：选择 1 个友方角色本回合舞台能力 +1000，己方获得 1 层高扬。', [
      play(choose({ k: 'buffAtk', n: 1000, duration: 'turn' })),
      play(mood(1)),
    ], { atk: 2000, def: 1500, keywords: ['spotlight'] }),
  ),
  neutral_chief_director: F(
    'da',
    V('登场：选择 1 个其他友方角色，本回合其舞台经验 +1000；若你场上有不少于 2 个守备表示的角色，抽 1 张牌。', [
      play(choose({ k: 'buffDef', n: 1000, duration: 'turn' }, 'other')),
      { trigger: 'play', cond: C_DEF2, ops: [draw(1)] },
    ], { atk: 2000, def: 1500 }),
    V('登场：选择 1 个其他友方角色，本回合其舞台经验 +1500；若你场上有不少于 2 个守备表示的角色，抽 1 张牌。', [
      play(choose({ k: 'buffDef', n: 1500, duration: 'turn' }, 'other')),
      { trigger: 'play', cond: C_DEF2, ops: [draw(1)] },
    ], { atk: 2500, def: 1500 }),
    1,
  ),
  neutral_song_request: F(
    'vi',
    V('查看牌库顶 2 张，选择 1 张加入手牌（另 1 张置于牌库底），并获得 1 层高扬。', [
      play({ k: 'pickTop2' }),
      play(mood(1)),
    ]),
    V('查看牌库顶 2 张，选择 1 张加入手牌（另 1 张置于牌库底），抽 1 张牌并获得 2 层高扬。', [
      play({ k: 'pickTop2' }),
      play(draw(1)),
      play(mood(2)),
    ]),
  ),
  neutral_tide_rhythm: F(
    'vo',
    V('你的回合结束时：气场回复 300 点。发动：为己方所有节目法术各添加 1 个潮汐指示物。', [
      endTurn([heal(300)]),
      onActivate({ k: 'addTideAll', n: 1 }),
    ]),
    V('你的回合结束时：气场回复 500 点。发动：为己方所有节目法术各添加 2 个潮汐指示物。', [
      endTurn([heal(500)]),
      onActivate({ k: 'addTideAll', n: 2 }),
    ]),
  ),
  neutral_star_legend_ling: F(
    'vo',
    V('交接 2。聚光、迷人。登场：减少敌方 1500 点声势，气场回复 1000 点；垂危：改为减少敌方 2500 点声势，气场回复 2000 点。', [
      { trigger: 'play', cond: { k: 'negate', cond: C_CRITICAL }, ops: [dmg(1500), heal(1000)] },
      { trigger: 'play', cond: C_CRITICAL, ops: [dmg(2500), heal(2000)] },
    ], { atk: 2500, def: 2500, keywords: ['spotlight', 'charm'] }),
    V('交接 2。聚光、迷人。登场：减少敌方 2000 点声势，气场回复 1500 点；垂危：改为减少敌方 3500 点声势，气场回复 2500 点。', [
      { trigger: 'play', cond: { k: 'negate', cond: C_CRITICAL }, ops: [dmg(2000), heal(1500)] },
      { trigger: 'play', cond: C_CRITICAL, ops: [dmg(3500), heal(2500)] },
    ], { atk: 3000, def: 3000, keywords: ['spotlight', 'charm'] }),
    2,
  ),
  neutral_star_chorus: F(
    'vi',
    V('对敌方造成 1500 点声势伤害，并获得 1 层高扬；若你场上角色不少于 3 个，再对敌方造成 500 点声势伤害并抽 1 张牌。', [
      play(dmg(1500), mood(1)),
      { trigger: 'play', cond: C_ALLY3, ops: [dmg(500), draw(1)] },
    ]),
    V('对敌方造成 2000 点声势伤害，并获得 2 层高扬；若你场上角色不少于 3 个，再对敌方造成 1000 点声势伤害并抽 1 张牌。', [
      play(dmg(2000), mood(2)),
      { trigger: 'play', cond: C_ALLY3, ops: [dmg(1000), draw(1)] },
    ]),
  ),
  // ───────────── 中立扩充：星见风物与群像（场地 5 / 角色 7 独立巡演面） ─────────────
  neutral_rooftop_practice: F(
    'da',
    V('你的回合开始时：若你场上有守备表示的角色，回复 300 点气场并获得 1 层高扬。', [
      { trigger: 'turnStart', cond: { k: 'defenseCountAtLeast', n: 1 }, ops: [heal(300), mood(1)] },
    ]),
    V('你的回合开始时：若你场上有守备表示的角色，回复 500 点气场并获得 2 层高扬。', [
      { trigger: 'turnStart', cond: { k: 'defenseCountAtLeast', n: 1 }, ops: [heal(500), mood(2)] },
    ]),
  ),
  neutral_weekend_street: F(
    'vi',
    V('你的回合结束时：若你场上的角色不少于 2 个，回复 500 点气场并抽 1 张牌（回合结束抽牌保留至下回合）。', [
      endTurn([heal(500), draw(1)], { k: 'allyCountAtLeast', n: 2 }),
    ]),
    V('你的回合结束时：若你场上的角色不少于 2 个，回复 800 点气场并抽 1 张牌（回合结束抽牌保留至下回合）。', [
      endTurn([heal(800), draw(1)], { k: 'allyCountAtLeast', n: 2 }),
    ]),
  ),
  neutral_old_port_depot: F(
    'vo',
    V('你的回合结束时：若你场上守备表示的角色不少于 2 个，回复 500 点气场。', [endTurn([heal(500)], C_DEF2)]),
    V('你的回合结束时：若你场上守备表示的角色不少于 2 个，回复 800 点气场。', [endTurn([heal(800)], C_DEF2)]),
  ),
  neutral_tv_tower: F(
    'vi',
    V('你的回合结束时：若你场上角色不少于 2 个，对敌方造成 600 点声势伤害并回复 300 点气场。', [
      endTurn([dmg(600), heal(300)], { k: 'allyCountAtLeast', n: 2 }),
    ]),
    V('你的回合结束时：若你场上角色不少于 2 个，对敌方造成 900 点声势伤害并回复 500 点气场。', [
      endTurn([dmg(900), heal(500)], { k: 'allyCountAtLeast', n: 2 }),
    ]),
  ),
  neutral_star_grand_theater: F(
    'vo',
    V('你的回合结束时：若你场上角色不少于 3 个，对敌方造成 1000 点声势伤害并回复 800 点气场；否则回复 400 点气场。', [
      endTurn([dmg(1000), heal(800)], C_ALLY3),
      { trigger: 'endTurn', cond: { k: 'negate', cond: C_ALLY3 }, ops: [heal(400)] },
    ]),
    V('你的回合结束时：若你场上角色不少于 3 个，对敌方造成 1500 点声势伤害并回复 1200 点气场；否则回复 600 点气场。', [
      endTurn([dmg(1500), heal(1200)], C_ALLY3),
      { trigger: 'endTurn', cond: { k: 'negate', cond: C_ALLY3 }, ops: [heal(600)] },
    ]),
  ),
  neutral_stagehand_trainee: F(
    'vi',
    V('谢幕：回复 800 点气场。', [onDeath(heal(800))], { atk: 1000, def: 1500 }),
    V('谢幕：回复 1200 点气场。', [onDeath(heal(1200))], { atk: 1000, def: 2000 }),
  ),
  neutral_keyboard_seiwa: F(
    'da',
    V('登场：回复 500 点气场；若你场上守备表示的角色不少于 2 个，再抽 1 张牌。', [
      play(heal(500)),
      { trigger: 'play', cond: C_DEF2, ops: [draw(1)] },
    ], { atk: 1000, def: 1500 }),
    V('登场：回复 800 点气场；若你场上守备表示的角色不少于 2 个，再抽 1 张牌。', [
      play(heal(800)),
      { trigger: 'play', cond: C_DEF2, ops: [draw(1)] },
    ], { atk: 1000, def: 2000 }),
  ),
  neutral_bassist_kure: F(
    'vo',
    V('迷人。登场：本回合舞台能力 +200。', [play({ k: 'buffSelf', atk: 200 })], {
      atk: 1500,
      def: 1500,
      keywords: ['charm'],
    }),
    V('迷人。登场：本回合舞台能力 +400。', [play({ k: 'buffSelf', atk: 400 })], {
      atk: 2000,
      def: 1500,
      keywords: ['charm'],
    }),
  ),
  neutral_chorus_mentor: F(
    'vi',
    V('登场：选择 1 个其他友方角色，为其放置 1 枚喝彩标记。', [
      play(choose({ k: 'mark', n: 1 }, 'other')),
    ], { atk: 1500, def: 1500 }),
    V('登场：给自己放置 1 枚喝彩标记，再选择 1 个其他友方角色为其放置 1 枚喝彩标记。', [
      play({ k: 'markSelf', n: 1 }),
      play(choose({ k: 'mark', n: 1 }, 'other')),
    ], { atk: 2000, def: 1500 }),
  ),
  neutral_composer_kanade: F(
    'vo',
    V('发动：选择 1 个处于休止状态的友方角色，使其获得速演，舞台能力 +300（本场战斗）。', [
      onActivate(choose({ k: 'teaHaste', atk: 300 }, 'resting')),
    ], { atk: 1500, def: 1500 }),
    V('发动：选择 1 个处于休止状态的友方角色，使其获得速演，舞台能力 +500（本场战斗）。', [
      onActivate(choose({ k: 'teaHaste', atk: 500 }, 'resting')),
    ], { atk: 2000, def: 1500 }),
  ),
  neutral_stage_foreman: F(
    'da',
    V('交接 1。聚光。谢幕：召唤 1 个「替补」Token（500/1000）。', [
      onDeath({ k: 'summonTokens', token: 'sub', n: 1 }),
    ], { atk: 2000, def: 2000, keywords: ['spotlight'] }),
    V('交接 1。聚光。谢幕：召唤 2 个「替补」Token（各 500/1000，受空位限制）。', [
      onDeath({ k: 'summonTokens', token: 'sub', n: 2 }),
    ], { atk: 2500, def: 2000, keywords: ['spotlight'] }),
    1,
  ),
  neutral_star_conductor: F(
    'vo',
    V('交接 2。聚光。登场：为己方所有其他角色各放置 1 枚喝彩标记。发动：选择 1 个友方角色，本场战斗中其舞台能力与舞台经验 +500。', [
      play({ k: 'markAllOthers', n: 1 }),
      onActivate(choose({ k: 'buffBoth', n: 500, duration: 'battle' })),
    ], { atk: 2500, def: 2500, keywords: ['spotlight'] }),
    V('交接 2。聚光。登场：为己方所有其他角色各放置 1 枚喝彩标记。发动：选择 1 个友方角色，本场战斗中其舞台能力与舞台经验 +800。', [
      play({ k: 'markAllOthers', n: 1 }),
      onActivate(choose({ k: 'buffBoth', n: 800, duration: 'battle' })),
    ], { atk: 3000, def: 3000, keywords: ['spotlight'] }),
    2,
  ),

  // ───────────── 扩池批次（18 张）：中立解牌 2 + 桃 4 + 橙 4 + 苍 4 + 堇 4 独立巡演面 ─────────────
  neutral_retire_order: F(
    'vo',
    V('对敌方造成 1800 点声势伤害，并施加 2 层破防。', [play(dmg(1800), brk(2))]),
    V('对敌方造成 2600 点声势伤害，并施加 3 层破防。', [play(dmg(2600), brk(3))]),
  ),
  neutral_temp_exit: F(
    'da',
    V('对敌方造成 1000 点声势伤害并抽 1 张牌。', [play(dmg(1000), draw(1))]),
    V('对敌方造成 1500 点声势伤害并抽 1 张牌。', [play(dmg(1500), draw(1))]),
  ),
  red_counter_stage: F(
    'vi',
    V('你的回合结束时：若你场上有带喝彩标记的角色，回复 300 点气场并获得 1 层高扬。', [
      endTurn([heal(300), mood(1)], C_MARKS1),
    ]),
    V('你的回合结束时：若你场上有带喝彩标记的角色，回复 500 点气场并获得 2 层高扬。', [
      endTurn([heal(500), mood(2)], C_MARKS1),
    ]),
  ),
  red_baton_touch: F(
    'da',
    V('抽 1 张牌，并选择 1 个友方角色为其放置 1 枚喝彩标记。', [play(draw(1), choose({ k: 'mark', n: 1 }))]),
    V('抽 1 张牌，并选择 1 个友方角色为其放置 2 枚喝彩标记。', [play(draw(1), choose({ k: 'mark', n: 2 }))]),
  ),
  red_counter_bloom: F(
    'vi',
    V('对敌方造成 800 点声势伤害；若你场上有带 2 枚喝彩标记的角色，改为共造成 1600 点声势伤害并抽 1 张牌。', [
      { trigger: 'play', cond: C_MARKS2, ops: [dmg(800), dmg(800), draw(1)] },
      { trigger: 'play', cond: { k: 'negate', cond: C_MARKS2 }, ops: [dmg(800)] },
    ]),
    V('对敌方造成 1200 点声势伤害；若你场上有带 2 枚喝彩标记的角色，改为共造成 2400 点声势伤害并抽 1 张牌。', [
      { trigger: 'play', cond: C_MARKS2, ops: [dmg(1200), dmg(1200), draw(1)] },
      { trigger: 'play', cond: { k: 'negate', cond: C_MARKS2 }, ops: [dmg(1200)] },
    ]),
  ),
  red_maestro_rio: F(
    'vo',
    V('登场：为 1 个友方角色放置 1 枚喝彩标记，并回复 600 点气场。', [
      play(choose({ k: 'mark', n: 1 })),
      play(heal(600)),
    ], { atk: 1700, def: 1900 }),
    V('登场：为 1 个友方角色放置 2 枚喝彩标记，并回复 900 点气场。', [
      play(choose({ k: 'mark', n: 2 })),
      play(heal(900)),
    ], { atk: 2000, def: 2200 }),
  ),
  yellow_flash_star: F(
    'da',
    V('速演。登场：本回合舞台能力 +200。', [play({ k: 'buffSelf', atk: 200 })], { atk: 1700, def: 600, keywords: ['haste'] }),
    V('速演。登场：本回合舞台能力 +400。', [play({ k: 'buffSelf', atk: 400 })], { atk: 2100, def: 800, keywords: ['haste'] }),
  ),
  yellow_temp_troupe: F(
    'da',
    V('召唤 2 个「替补」Token（各 500/1000，守备表示，受空位限制），并获得 1 层高扬。', [
      play({ k: 'summonTokens', token: 'sub', n: 2 }, mood(1)),
    ]),
    V('召唤最多 3 个「替补」Token（各 500/1000，守备表示，受空位限制），并获得 1 层高扬。', [
      play({ k: 'summonTokens', token: 'sub', n: 3 }, mood(1)),
    ]),
  ),
  yellow_overlimit_rei: F(
    'vo',
    V('登场：己方失去 600 点气场。', [play(lose(600))], { atk: 2000, def: 1200 }),
    V('登场：己方失去 400 点气场。', [play(lose(400))], { atk: 2500, def: 1500 }),
  ),
  yellow_overdrive_queen: F(
    'vo',
    V('交接 1。登场：召唤 1 个「替补」Token（500/1000，受空位限制），本场战斗中此卡舞台能力 +500。', [
      play({ k: 'summonTokens', token: 'sub', n: 1 }),
      play({ k: 'buffSelf', atk: 500 }),
    ], { atk: 1700, def: 2000 }),
    V('交接 1。登场：召唤最多 2 个「替补」Token（各 500/1000，受空位限制），本场战斗中此卡舞台能力 +800。', [
      play({ k: 'summonTokens', token: 'sub', n: 2 }),
      play({ k: 'buffSelf', atk: 800 }),
    ], { atk: 2000, def: 2400 }),
    1,
  ),
  blue_spell_pulse: F(
    'vo',
    V('对敌方造成 900 点声势伤害。', [play(dmg(900))]),
    V('对敌方造成 1300 点声势伤害并抽 1 张牌。', [play(dmg(1300), draw(1))]),
  ),
  blue_spell_singer: F(
    'vo',
    V('登场：对敌方造成 1000 点声势伤害并获得 1 层高扬。', [play(dmg(1000), mood(1))], { atk: 1000, def: 1500 }),
    V('登场：对敌方造成 1500 点声势伤害并获得 1 层高扬。', [play(dmg(1500), mood(1))], { atk: 1400, def: 1900 }),
  ),
  blue_resonance_studio: F(
    'vo',
    V('你的回合结束时：若本回合有友方角色攻击过，对敌方造成 600 点声势伤害。', [
      endTurn([dmg(600)], C_ATTACKED),
    ]),
    V('你的回合结束时：若本回合有友方角色攻击过，对敌方造成 1000 点声势伤害并抽 1 张牌。', [
      endTurn([dmg(1000), draw(1)], C_ATTACKED),
    ]),
  ),
  blue_arcane_burst: F(
    'vo',
    V('对敌方造成 1700 点声势伤害，并施加 1 层破防。', [play(dmg(1700), brk(1))]),
    V('对敌方造成 2500 点声势伤害，并施加 2 层破防。', [play(dmg(2500), brk(2))]),
  ),
  purple_backstage_offer: F(
    'vi',
    V('回复 400 点气场；若你的后台有角色卡，从后台选择 1 张角色卡加入手牌。', [
      play(heal(400), { k: 'returnBackstage', filter: 'character' }),
    ]),
    V('回复 600 点气场；若你的后台有卡牌，从后台选择 1 张卡加入手牌。', [
      play(heal(600), { k: 'returnBackstage', filter: 'any' }),
    ]),
  ),
  purple_stage_burial: F(
    'da',
    V('抽 2 张牌，随后己方失去 300 点气场。', [play(draw(2), lose(300))]),
    V('抽 2 张牌，随后己方失去 150 点气场。', [play(draw(2), lose(150))]),
  ),
  purple_archivist_mei: F(
    'vi',
    V('登场：回复 500 点气场；若你的后台卡牌不少于 5 张，再对敌方造成 1000 点声势伤害。', [
      play(heal(500)),
      { trigger: 'play', cond: { k: 'backstageAtLeast', n: 5 }, ops: [dmg(1000)] },
    ], { atk: 1300, def: 1500 }),
    V('登场：回复 800 点气场；若你的后台卡牌不少于 4 张，再对敌方造成 1400 点声势伤害。', [
      play(heal(800)),
      { trigger: 'play', cond: { k: 'backstageAtLeast', n: 4 }, ops: [dmg(1400)] },
    ], { atk: 1700, def: 1900 }),
  ),
  blue_rain_blade: F(
    'vi',
    V('对敌方造成 800 点声势伤害。', [play(dmg(800))]),
    V('对敌方造成 1200 点声势伤害。', [play(dmg(1200))]),
  ),
  blue_frost_recoil: F(
    'vo',
    V('对敌方造成 1100 点声势伤害，己方失去 200 点气场。', [play(dmg(1100), lose(200))]),
    V('对敌方造成 1600 点声势伤害，己方失去 150 点气场。', [play(dmg(1600), lose(150))]),
  ),
  blue_tide_siphon: F(
    'da',
    V('回复 400 点气场，并对敌方造成 600 点声势伤害。', [play(heal(400), dmg(600))]),
    V('回复 600 点气场，并对敌方造成 900 点声势伤害。', [play(heal(600), dmg(900))]),
  ),
  blue_ripple_draw: F(
    'vi',
    V('对敌方造成 700 点声势伤害并抽 1 张牌。', [play(dmg(700), draw(1))]),
    V('对敌方造成 1000 点声势伤害并抽 1 张牌。', [play(dmg(1000), draw(1))]),
  ),
  yellow_sr_sac_heal: F(
    'vo',
    V('回复 800 点气场，并对敌方造成 900 点声势伤害。', [play(heal(800), dmg(900))]),
    V('回复 1200 点气场，并对敌方造成 1400 点声势伤害。', [play(heal(1200), dmg(1400))]),
  ),
  yellow_sr_sac_def: F(
    'da',
    V('对敌方造成 700 点声势伤害、抽 1 张牌并获得 1 层高扬。', [play(dmg(700), draw(1), mood(1))]),
    V('对敌方造成 1000 点声势伤害、抽 1 张牌并获得 2 层高扬。', [play(dmg(1000), draw(1), mood(2))]),
  ),
  neutral_grant_clearflow: F(
    'vo',
    V('对敌方造成 1400 点声势伤害，并施加 2 层破防。', [play(dmg(1400), brk(2))]),
    V('对敌方造成 2000 点声势伤害，并施加 2 层破防。', [play(dmg(2000), brk(2))]),
  ),
  neutral_destroy_max_atk: F(
    'vo',
    V('对敌方造成 1800 点声势伤害，并施加 1 层破防。', [play(dmg(1800), brk(1))]),
    V('对敌方造成 2500 点声势伤害，并施加 2 层破防。', [play(dmg(2500), brk(2))]),
  ),
  neutral_destroy_min_atk: F(
    'da',
    V('对敌方造成 1300 点声势伤害并抽 1 张牌。', [play(dmg(1300), draw(1))]),
    V('对敌方造成 1800 点声势伤害并抽 1 张牌。', [play(dmg(1800), draw(1))]),
  ),
  purple_mystery_duel_stage: F(
    'vi',
    V('发动：对敌方造成 1500 点声势伤害，己方回复 800 点气场。', [
      onActivate(dmg(1500), heal(800)),
    ]),
    V('发动：对敌方造成 2200 点声势伤害，己方回复 1200 点气场并获得 1 层高扬。', [
      onActivate(dmg(2200), heal(1200), mood(1)),
    ]),
  ),
  purple_revive_encore: F(
    'vo',
    V('回复 600 点气场；若你的后台有角色卡，从后台选择 1 张角色卡加入手牌。', [
      play(heal(600), { k: 'returnBackstage', filter: 'character' }),
    ]),
    V('回复 900 点气场并获得 1 层高扬；若你的后台有角色卡，从后台选择 1 张角色卡加入手牌。', [
      play(heal(900), mood(1), { k: 'returnBackstage', filter: 'character' }),
    ]),
  ),
};

// ───────────────────────── 巡演专属牌（基础牌 / 荧光棒卡 / 事故牌） ─────────────────────────

const basic = (
  id: string,
  name: string,
  type: TourSpecialDef['type'],
  perf: PerfType | undefined,
  icon: string,
  color: Color,
  base: TourFaceVariant,
  upgraded?: TourFaceVariant,
  accidentEndTurn?: TourSpecialDef['accidentEndTurn'],
  accidentRule?: TourSpecialDef['accidentRule'],
): TourSpecialDef => ({
  id,
  name,
  color,
  type,
  rarity: 'N',
  icon,
  perf,
  text: base.text,
  upgradedText: upgraded?.text,
  base,
  upgraded,
  accidentEndTurn,
  accidentRule,
});

export const TOUR_SPECIALS: Record<string, TourSpecialDef> = {
  // ── 巡演基础牌组（取代旧「基础声乐 / 基础舞蹈 / 基础彩排」） ──
  basic_haruchun: basic('basic_haruchun', '舞台新手小春', 'character', 'vo', '♪', 'white',
    V('刚登上舞台的新人，还没有特殊效果。', [], { atk: 1000, def: 1000 }),
    V('精进提升基础数值。', [], { atk: 1500, def: 1000 }),
  ),
  staff_rin: basic('staff_rin', '幕后staff凛', 'character', 'da', '✧', 'white',
    V('在幕布后稳住灯与音响，没有特殊效果。', [], { atk: 500, def: 1500 }),
    V('精进提升基础数值。', [], { atk: 500, def: 2000 }),
  ),
  rehearsal_time: basic('rehearsal_time', '彩排时间', 'instant', 'vi', '♢', 'white',
    V('抽 1 张牌。', [play(draw(1))]),
    V('抽 2 张牌。', [play(draw(2))]),
  ),
  special_stick: basic('special_stick', '荧光棒', 'instant', 'da', '☆', 'yellow',
    V('召唤 1 个 0/500「荧光棒」（聚光、快闪，守备表示登场）。', [play({ k: 'summonTokens', token: 'stick', n: 1 })]),
  ),
  // ── 事故牌：参考《杀戮尖塔》状态/诅咒牌的分层设计 ──
  // A. 占位自毁型（一次多塞几张，下回合自行烧掉，不污染后续循环）
  accident_stagefright: basic('accident_stagefright', '怯场', 'accident', undefined, '！', 'purple',
    V('事故牌：不可打出。回合结束时若仍在手牌，自行烧掉（从本场战斗除外）。', []),
    undefined,
    { k: 'burn' },
  ),
  accident_hot_light: basic('accident_hot_light', '灼热灯光', 'accident', undefined, '☀', 'purple',
    V('事故牌：不可打出。回合结束时若仍在手牌，自行烧掉并失去 150 点气场。', []),
    undefined,
    { k: 'burn', n: 150 },
  ),
  accident_static: basic('accident_static', '啸叫', 'accident', undefined, '⚡', 'purple',
    V('事故牌：不可打出。回合结束时若仍在手牌，自行烧掉并使敌方获得 1 层气势。', []),
    undefined,
    { k: 'burn', poise: 1 },
  ),
  // B. 留手持续惩罚型（不烧掉，逼迫玩家处理）
  accident_offkey: basic('accident_offkey', '走音', 'accident', undefined, '♯', 'purple',
    V('事故牌：不可打出。你的回合结束时：若此牌仍在手牌，失去 200 点气场。战斗结束时自动清除（永久的除外）。', []),
    undefined,
    { k: 'loseAura', n: 200 },
  ),
  accident_deadair: basic('accident_deadair', '冷场', 'accident', undefined, '…', 'purple',
    V('事故牌：不可打出。你的回合结束时：若此牌仍在手牌，敌方获得 1 层气势。战斗结束时自动清除（永久的除外）。', []),
    undefined,
    { k: 'enemyPoise', n: 1 },
  ),
  accident_slipup: basic('accident_slipup', '失误', 'accident', undefined, '✕', 'purple',
    V('事故牌：不可打出。你的回合结束时：若此牌仍在手牌，敌方回复 300 点声势。战斗结束时自动清除（永久的除外）。', []),
    undefined,
    { k: 'enemyHeal', n: 300 },
  ),
  // C. 手牌光环型（在手里就压制全场，类似 Clumsy）
  accident_clumsy: basic('accident_clumsy', '错拍', 'accident', undefined, '≋', 'purple',
    V('事故牌：不可打出。此牌在你的手牌中时，你所有角色的舞台能力与舞台经验 -300（每张叠加）。', []),
    undefined,
    undefined,
    { handAtkAura: 300 },
  ),
  // D. 可打出代价型（留手有罚，打出也有罚：把「怎么处理」变成决策，类似 Regret）
  accident_regret: basic('accident_regret', '走神', 'accident', undefined, '◌', 'purple',
    V('事故牌：可打出（打出后除外）。在你的手牌中时回合结束失去 150 点气场；打出时你所有角色舞台能力与舞台经验 -400（本场战斗）。', []),
    undefined,
    { k: 'loseAura', n: 150 },
    { playable: true, onPlay: { k: 'weakenAllyAtk', n: 400 } },
  ),
};

export const ACCIDENT_IDS = Object.keys(TOUR_SPECIALS).filter((id) => TOUR_SPECIALS[id].type === 'accident');

/** 初始牌组 10 张：舞台新手小春×3 / 幕后staff凛×3 / 彩排时间×2 / 角色专属非 KEY ×2（各 1 张不同） */
export const STARTER_HERO_CARDS: Record<string, [string, string]> = {
  hero_nagisa: ['nagisa_cook', 'nagisa_moonlit_pool'],
  hero_rinne: ['rinne_swift_thunder', 'rinne_no_homework'],
  hero_mio: ['mio_moon_shadow', 'mio_sunset_longing'],
  hero_kihou: ['kihou_sakura_path', 'kihou_fog_moon'],
  hero_akane: ['akane_early_bus', 'akane_celebration_solace'],
};

export function starterDeckList(heroId: string): string[] {
  const pair = STARTER_HERO_CARDS[heroId];
  if (!pair) return [];
  return [
    'basic_haruchun', 'basic_haruchun', 'basic_haruchun',
    'staff_rin', 'staff_rin', 'staff_rin',
    'rehearsal_time', 'rehearsal_time',
    pair[0], pair[1],
  ];
}

// ───────────────────────── 统一查询 ─────────────────────────

export interface TourCardInfo {
  id: string;
  name: string;
  color: Color;
  type: CardType | 'accident';
  rarity: Rarity;
  icon: string;
  flavor?: string;
  scope?: CardScope;
  heroId?: string;
  unitTag?: UnitTag;
  isKey?: boolean;
  perf?: PerfType;
  relay?: number;
  /** 交接时可用 2 枚喝彩标记 / 喝彩指示物替代 1 份交接素材（水下舞台） */
  relayCheerSubstitute?: boolean;
  duration?: number;
  dormant?: number;
  dormantX?: boolean;
  /** 词条「发动」：卡面是否拥有可主动发动的「发动：」效果 */
  activate?: boolean;
  special: boolean;
  accident: boolean;
  base: TourFaceVariant;
  upgraded?: TourFaceVariant;
  accidentEndTurn?: TourSpecialDef['accidentEndTurn'];
  accidentRule?: TourSpecialDef['accidentRule'];
}

const INFO_CACHE: Record<string, TourCardInfo> = {};

function buildInfo(cardId: string): TourCardInfo | null {
  const def = CARD_MAP[cardId];
  const face = TOUR_FACES[cardId];
  if (def && face) {
    return {
      id: def.id,
      name: def.name,
      color: def.color,
      type: def.type,
      rarity: def.rarity,
      icon: def.icon,
      flavor: def.flavor,
      scope: def.scope,
      heroId: def.heroId,
      unitTag: def.unitTag,
      isKey: def.key,
      perf: face.perf,
      relay: face.relay,
      relayCheerSubstitute: def.relayCheerSubstitute,
      duration: face.duration,
      dormant: face.dormant,
      dormantX: face.dormantX,
      activate:
        face.base.effects.some((e) => e.trigger === 'activate') ||
        face.upgraded.effects.some((e) => e.trigger === 'activate'),
      special: false,
      accident: false,
      base: face.base,
      upgraded: face.upgraded,
    };
  }
  const sp = TOUR_SPECIALS[cardId];
  if (sp) {
    return {
      id: sp.id,
      name: sp.name,
      color: sp.color,
      type: sp.type === 'accident' ? 'accident' : sp.type,
      rarity: sp.rarity,
      icon: sp.icon,
      perf: sp.perf,
      special: true,
      accident: sp.type === 'accident',
      base: sp.base,
      upgraded: sp.upgraded,
      accidentEndTurn: sp.accidentEndTurn,
      accidentRule: sp.accidentRule,
    };
  }
  return null;
}

export function tourCardInfo(cardId: string): TourCardInfo | null {
  if (!(cardId in INFO_CACHE)) {
    const info = buildInfo(cardId);
    if (info) INFO_CACHE[cardId] = info;
    else return null;
  }
  return INFO_CACHE[cardId] ?? null;
}

export function tourVariant(cardId: string, upgraded: boolean): TourFaceVariant | null {
  const info = tourCardInfo(cardId);
  if (!info) return null;
  return upgraded && info.upgraded ? info.upgraded : info.base;
}

/** 巡演面 → 展示用 CardView（CardFace / 详情弹窗 / 图鉴翻面共用） */
export function tourCardView(cardId: string, upgraded = false): CardView | null {
  const info = tourCardInfo(cardId);
  const v = tourVariant(cardId, upgraded);
  if (!info || !v) return null;
  return {
    name: info.name,
    color: info.color,
    type: info.accident ? 'accident' : info.type,
    rarity: info.rarity,
    isKey: info.isKey,
    relay: info.relay,
    duration: info.duration,
    dormant: info.dormant,
    dormantX: info.dormantX,
    activate: info.activate,
    unitTag: info.unitTag,
    icon: info.icon,
    text: v.text,
    flavor: info.flavor,
    atk: v.atk,
    def: v.def,
    keywords: v.keywords,
    isToken: false,
    scope: info.scope,
    heroId: info.heroId,
    cardId: info.special ? undefined : info.id,
    face: 'tour',
    perf: info.perf,
    upgraded,
    accident: info.accident,
  };
}

/** 共演面 → 展示用 CardView（巡演详情里的「翻回共演面」对照用） */
export function duelCardView(cardId: string): CardView | null {
  const def = CARD_MAP[cardId];
  return def ? cardToView(def) : null;
}

/** 巡演面是否可被本次巡演抽取（来自卡池的收集卡必须存在巡演面） */
export function hasTourFace(cardId: string): boolean {
  return !!TOUR_FACES[cardId];
}

export function isAccidentCard(cardId: string): boolean {
  return !!TOUR_SPECIALS[cardId]?.accidentEndTurn || TOUR_SPECIALS[cardId]?.type === 'accident';
}

export function cardAuraCost(cardId: string, upgraded: boolean): number {
  const v = tourVariant(cardId, upgraded);
  if (!v) return 0;
  let cost = 0;
  for (const eff of v.effects) {
    if (eff.trigger !== 'play') continue;
    for (const op of eff.ops) {
      if (op.k === 'lose') cost += op.n;
    }
  }
  return cost;
}

export type { Keyword };
