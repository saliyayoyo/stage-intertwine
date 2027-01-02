/**
 * 合演（自走棋）—— 数值常量、阵营 / 羁绊阈值、英雄表、精简卡池（合演面，v0.2 共 60 张）。
 * 与共演 / 巡演数据完全隔离。数值为 Phase-0 初值，需平衡后再定稿。
 */
import type { UnitTag } from '../types';
import type { EnsembleCardDef, Faction, HeroSkill } from './types';

// ───────────────────────── 常量 ─────────────────────────
export const START_FUNDS = 10; // 第 1 轮参考资金（实际按 recruitIncome 发放）
export const START_LEVEL = 1;
export const START_AURA = 12000; // 气场（本模式生命值）；溢出伤害 = 存活单位剩余舞台能力
export const SHOP_SIZE = 5;
export const REROLL_COST = 2;
export const BUY_XP_COST = 4;
export const BUY_XP_GAIN = 4;
export const MAX_FIELD = 8; // 前 4 后 4

/** 场上单位上限随应援等级提升（1 级 4 格 … 5 级起 8 格） */
export const FIELD_CAP_BY_LEVEL = [0, 4, 5, 6, 7, 8, 8, 8, 8];
/** 升到下一级所需累计经验 */
export const XP_TO_LEVEL = [0, 0, 2, 6, 12, 20, 32, 48, 70];
/** 各等级的商店稀有度权重（N/R/SR/UR）；未解锁档位在 rollShop 中会被清零。 */
export const SHOP_ODDS: Record<number, [number, number, number, number]> = {
  1: [100, 0, 0, 0],
  2: [70, 30, 0, 0],
  3: [55, 40, 5, 0],
  4: [40, 38, 22, 0],
  5: [32, 35, 27, 6],
  6: [24, 32, 32, 12],
  7: [18, 28, 36, 18],
  8: [12, 24, 38, 26],
};

export const FACTION_LABEL: Record<Faction, string> = {
  red: '桃',
  yellow: '橙',
  blue: '苍',
  purple: '堇',
  white: '通用',
};

/** 羁绊阈值：达到 at 层时给全队 flat atk/def 加值（可累加）；体现“叠了多少层就有额外效果”。 */
export const FACTION_THRESHOLDS: Record<Faction, { at: number; atk: number; def: number }[]> = {
  red: [
    { at: 2, atk: 100, def: 100 },
    { at: 4, atk: 200, def: 200 },
    { at: 6, atk: 400, def: 300 },
  ],
  yellow: [
    { at: 2, atk: 100, def: 0 },
    { at: 4, atk: 250, def: 0 },
    { at: 6, atk: 500, def: 100 },
  ],
  blue: [
    { at: 2, atk: 0, def: 150 },
    { at: 4, atk: 100, def: 300 },
    { at: 6, atk: 200, def: 500 },
  ],
  purple: [
    { at: 2, atk: 150, def: 100 },
    { at: 4, atk: 300, def: 200 },
    { at: 6, atk: 600, def: 300 },
  ],
  white: [],
};

export const COMBO_THRESHOLDS: Record<UnitTag, { at: number; atk: number; def: number }[]> = {
  'unsettled weather': [
    { at: 2, atk: 200, def: 200 },
    { at: 3, atk: 400, def: 400 },
  ],
  'starlit overture': [
    { at: 2, atk: 300, def: 100 },
    { at: 3, atk: 500, def: 300 },
  ],
};

/** 合演关键词说明（沿用共演词条名，语义在合演战斗中有对应体现） */
export const ENSEMBLE_KEYWORD_NOTE: Record<string, string> = {
  spotlight: '聚光：嘲讽——敌方必须优先选择带聚光的角色作为目标。',
  haste: '速演：每回合优先行动。',
  charm: '迷人：攻击造成伤害后，己方企划人回复等量气场。',
  flash: '快闪：攻击一次后离场（不触发谢幕）。',
  pierce: '破防：超过目标剩余舞台经验的伤害溢出打向对方企划人气场。',
};

// ───────────────────────── 英雄（沿用 4 位企划人） ─────────────────────────
export interface HeroDef {
  id: string;
  name: string;
  faction: Faction;
  skill: HeroSkill;
}

export const HEROES: HeroDef[] = [
  {
    id: 'hero_nagisa',
    name: '和泉渚',
    faction: 'red',
    skill: { kind: 'active', cost: 2, text: '本局内你的桃色角色 +100/+100（光环，可重复购买叠加）', apply: () => {} },
  },
  {
    id: 'hero_rinne',
    name: '天隙凛音',
    faction: 'yellow',
    skill: { kind: 'active', cost: 1, text: '选 1 个友方角色休止，并使其 +500/+500', apply: () => {} },
  },
  {
    id: 'hero_mio',
    name: '月城澪',
    faction: 'blue',
    skill: { kind: 'active', cost: 0, text: '扣减自身 200 点气场，获得 1 资金', apply: () => {} },
  },
  {
    id: 'hero_kihou',
    name: '神宫寺其方',
    faction: 'purple',
    skill: { kind: 'passive', text: '被动：每个招募阶段开始时，获得一张当前等级稀有度的法术', onRecruit: () => {} },
  },
];

export const HERO_BY_ID = Object.fromEntries(HEROES.map((h) => [h.id, h])) as Record<string, HeroDef>;
/** 英雄选择池 = 未被 ban 颜色的英雄（ban 掉某色则该色英雄不可选） */
export const heroesFor = (banned: Faction | null): HeroDef[] => HEROES.filter((h) => h.faction !== banned);

// ───────────────────────── 精简卡池（合演面）60 张 ─────────────────────────
// 其中 56 张沿用共演现成卡面（artCardId 指向共演卡 id，名称 / 台词同共演；效果 / 数值仍为合演面独立设计）；
// 5 张通用角色（en_baton / en_standing / en_encore_crew / en_star_guard / en_star_lead）不绑定共演卡图，由统一卡面程序化舞台插画呈现。
// 说明：atk/def = 舞台能力 / 舞台经验；keywords 沿用共演词条名（合演语义见 ENSEMBLE_KEYWORD_NOTE）。
// 效果原语：onPlay = 上场即时一次；passive = 每场战斗开始常驻一次；onDeath = 谢幕；instant = 即兴法术开场结算。
// 组合标记：unsettled weather（红 1 / 苍 1 / 堇 3）；starlit overture（通用 2 / 橙 2）。
export const POOL: EnsembleCardDef[] = [
  // ═════════════ 通用 16 ═════════════
  { id: 'en_trainee', name: '舞台新手·小春', type: 'character', faction: 'white', rarity: 'N', artCardId: 'white_stage_novice', atk: 300, def: 300, keywords: [], text: '无特殊效果。', flavor: '第一次站上大舞台，手心全是汗，但眼睛是亮的。' },
  { id: 'en_support', name: '幕后 Staff·凛', type: 'character', faction: 'white', rarity: 'N', artCardId: 'white_backstage_staff', atk: 200, def: 400, keywords: ['spotlight'], text: '聚光：嘲讽——敌方必须优先攻击它。', flavor: '灯光、耳返、麦克风，全都交给我。' },
  { id: 'en_chorus', name: '串场 MC·小满', type: 'character', faction: 'white', rarity: 'N', artCardId: 'white_mc_chan', atk: 250, def: 350, keywords: [], onPlay: [{ k: 'buffAllies', def: 150, filter: 'all' }], text: '上场：己方所有角色 +150 舞台经验。', flavor: '“接下来的时间，交给我来暖场吧！”' },
  { id: 'en_light_stick', name: '灯光组·萤', type: 'character', faction: 'white', rarity: 'N', artCardId: 'white_light_crew', atk: 300, def: 250, keywords: ['haste'], text: '速演：每回合优先行动。', flavor: '灯亮起来的那一秒，就是我存在的意义。' },
  { id: 'en_lead', name: '练习生·铃', type: 'character', faction: 'white', rarity: 'R', artCardId: 'white_trainee_rin', combo: 'starlit overture', atk: 500, def: 300, keywords: ['haste'], text: '速演：每回合优先行动。', flavor: '每一场大舞台，都从练习室的第一拍开始。' },
  { id: 'en_backup', name: '客串嘉宾', type: 'character', faction: 'white', rarity: 'R', artCardId: 'white_guest_star', atk: 400, def: 600, keywords: ['spotlight'], onPlay: [{ k: 'buffAllies', atk: 100, def: 100, filter: 'front' }], text: '上场：己方前排角色 +100/+100。聚光：嘲讽。', flavor: '路过一下，也把气氛拉满。' },
  { id: 'en_mixer', name: '场务支援', type: 'character', faction: 'white', rarity: 'R', artCardId: 'white_stage_support', atk: 300, def: 600, keywords: ['spotlight'], passive: [{ k: 'healHero', n: 300 }], text: '常驻：每场战斗开始时，企划人回复 300 气场。聚光：嘲讽。', flavor: '看不见的幕后，才是演出的地基。' },
  { id: 'en_baton', name: '指挥棒交接', type: 'character', faction: 'white', rarity: 'R', atk: 450, def: 500, keywords: [], onDeath: { k: 'summon', atk: 400, def: 400 }, text: '谢幕：召唤一个 400/400 的「伴舞」。', flavor: '棒子落下，总有人接。' },
  { id: 'en_veteran', name: '万能应援', type: 'character', faction: 'white', rarity: 'SR', artCardId: 'white_universal_cheer', atk: 700, def: 700, keywords: ['spotlight'], onDeath: { k: 'buffAllies', atk: 200 }, text: '谢幕：己方所有角色 +200 舞台能力。聚光：嘲讽。', flavor: '不管谁在台上，应援都不会缺席。' },
  { id: 'en_standing', name: '起立鼓掌', type: 'character', faction: 'white', rarity: 'SR', atk: 700, def: 600, keywords: [], onPlay: [{ k: 'buffAllies', atk: 200, filter: 'all' }], text: '上场：己方所有角色 +200 舞台能力。', flavor: '全场起立的那一刻，才叫演出。' },
  { id: 'en_encore_crew', name: '谢幕之后', type: 'character', faction: 'white', rarity: 'SR', atk: 600, def: 800, keywords: [], onDeath: { k: 'buffAllies', atk: 300, def: 300 }, text: '谢幕：己方所有角色 +300/+300。', flavor: '灯灭了，余韵还在。' },
  { id: 'en_star_lead', name: '全明星主唱', type: 'character', faction: 'white', rarity: 'UR', key: true, combo: 'starlit overture', atk: 1000, def: 1000, keywords: ['spotlight'], onPlay: [{ k: 'buffAllies', atk: 200, def: 200, filter: 'all' }], text: '上场：己方所有角色 +200/+200。聚光：嘲讽。', flavor: '“一个人的追光会孤单，所有人的目光汇在一起，就是整片星海。”' },
  { id: 'en_star_guard', name: '全明星护卫', type: 'character', faction: 'white', rarity: 'UR', atk: 900, def: 1100, keywords: ['spotlight'], onPlay: [{ k: 'buffAllies', def: 300, filter: 'all' }], text: '上场：己方所有角色 +300 舞台经验。聚光：嘲讽。', flavor: '主角只要安心发光就好。' },
  { id: 'en_hush', name: '舞台装置', type: 'instant', faction: 'white', rarity: 'R', artCardId: 'white_stage_rig', instant: [{ k: 'debuffEnemies', atk: 200, filter: 'all' }], text: '开场：敌方所有角色 -200 舞台能力（本场战斗）。', flavor: '升降台、干冰机、旋转灯——全都就位！' },
  { id: 'en_usher', name: '临时替补', type: 'instant', faction: 'white', rarity: 'R', artCardId: 'white_temp_sub', instant: [{ k: 'summon', atk: 500, def: 500, keywords: ['spotlight'] }], text: '开场：召唤一个 500/500 的「引导员」（聚光）。', flavor: '“交给我吧，站位我都记好了！”' },
  { id: 'en_curtain_call', name: '安可呼声', type: 'instant', faction: 'white', rarity: 'UR', artCardId: 'white_encore_call', key: true, instant: [{ k: 'buffAllies', atk: 400, def: 400, filter: 'all' }, { k: 'healHero', n: 400 }], text: '开场：己方所有角色 +400/+400；企划人回复 400 气场。', flavor: '“安可！安可！安可！”' },

  // ═════════════ 桃 11 ═════════════
  { id: 'en_peach_idol', name: '应援团·咲', type: 'character', faction: 'red', rarity: 'N', artCardId: 'red_cheer_squad', atk: 400, def: 400, keywords: [], text: '无特殊效果。', flavor: '应援色是桃色，口号是“最喜欢你了”！' },
  { id: 'en_peach_choir', name: '应援团长·杏', type: 'character', faction: 'red', rarity: 'N', artCardId: 'red_cheer_leader', atk: 350, def: 350, keywords: [], onPlay: [{ k: 'buffAllies', def: 100, filter: 'all' }], text: '上场：己方所有角色 +100 舞台经验。', flavor: '大家的应援，由我来统整！' },
  { id: 'en_peach_heart', name: '甜心主唱·心', type: 'character', faction: 'red', rarity: 'R', artCardId: 'red_sweet_singer', atk: 300, def: 700, keywords: ['spotlight'], passive: [{ k: 'healHero', n: 200 }], text: '常驻：战斗开始时企划人回复 200 气场。聚光：嘲讽。', flavor: '要把心意，唱到最后一排！' },
  { id: 'en_peach_dancer', name: '灯·聚光独唱', type: 'character', faction: 'red', rarity: 'R', artCardId: 'akari_solo_spotlight', atk: 500, def: 500, keywords: [], onPlay: [{ k: 'buffAllies', atk: 150, filter: 'all' }], text: '上场：己方所有角色 +150 舞台能力。', flavor: '“聚光灯只打在我一个人身上……那也不能输！”' },
  { id: 'en_peach_club', name: '映月-和泉渚', type: 'character', faction: 'red', rarity: 'R', artCardId: 'nagisa_moon_reflection', atk: 400, def: 600, keywords: ['charm'], text: '迷人：攻击造成伤害后，己方企划人回复等量气场。', flavor: '“水面上的月亮不是假的——它也在认真发亮。”' },
  { id: 'en_peach_duet', name: '厨娘-和泉渚', type: 'character', faction: 'red', rarity: 'SR', artCardId: 'nagisa_cook', combo: 'unsettled weather', atk: 600, def: 600, keywords: [], onPlay: [{ k: 'protocol', faction: 'red', add: 1 }], text: '上场：己方桃色协议 +1 层。', flavor: '“多吃一点——今天也要在舞台上发光。”' },
  { id: 'en_peach_bridge', name: '月下潭-和泉渚', type: 'character', faction: 'red', rarity: 'SR', artCardId: 'nagisa_moonlit_pool', atk: 700, def: 700, keywords: [], onPlay: [{ k: 'protocol', faction: 'red', add: 1 }], text: '上场：己方桃色协议 +1 层。', flavor: '“月亮落进潭水的声音，像极了他人的善意。”' },
  { id: 'en_peach_star', name: '水下舞台-和泉渚', type: 'character', faction: 'red', rarity: 'UR', artCardId: 'nagisa_underwater_stage', atk: 1000, def: 900, keywords: ['spotlight'], onPlay: [{ k: 'buffAllies', atk: 200, def: 200, filter: 'all' }], text: '上场：己方所有角色 +200/+200。聚光：嘲讽。', flavor: '“灯光沉入水底，喝彩却浮上来——这一次，换我来回应大家。”' },
  { id: 'en_peach_song', name: '灯·甜心安可', type: 'instant', faction: 'red', rarity: 'SR', artCardId: 'akari_sweet_encore', instant: [{ k: 'healHero', n: 800 }], text: '开场：企划人回复 800 气场。', flavor: '“再唱一首！……只给你们哦。”' },
  { id: 'en_peach_harmony', name: '满心应援', type: 'instant', faction: 'red', rarity: 'SR', artCardId: 'red_full_cheer', instant: [{ k: 'buffAllies', def: 400, filter: 'all' }, { k: 'healHero', n: 500 }], text: '开场：己方所有角色 +400 舞台经验；企划人回复 500 气场。', flavor: '这份心意，请一定收下。' },
  { id: 'en_peach_anthem', name: '报恩与入职日', type: 'instant', faction: 'red', rarity: 'UR', artCardId: 'nagisa_thanks_day', instant: [{ k: 'buffAllies', atk: 300, def: 300, filter: 'all' }, { k: 'protocol', faction: 'red', add: 1 }], text: '开场：己方所有角色 +300/+300；己方桃色协议 +1 层。', flavor: '“入职资料的第一页，写满了要感谢的名字。”' },

  // ═════════════ 橙 11 ═════════════
  { id: 'en_step', name: '活力舞者·葵', type: 'character', faction: 'yellow', rarity: 'N', artCardId: 'yellow_dancer_aoi', atk: 500, def: 200, keywords: ['haste'], text: '速演：每回合优先行动。', flavor: '跟上拍子，就现在！' },
  { id: 'en_beat', name: '跃动舞者·小步', type: 'character', faction: 'yellow', rarity: 'N', artCardId: 'yellow_step_dancer', atk: 420, def: 280, keywords: [], text: '无特殊效果。', flavor: '一步、两步、三步——追上我的节奏！' },
  { id: 'en_spin', name: '一闪雷鸣-天隙凛音', type: 'character', faction: 'yellow', rarity: 'R', artCardId: 'rinne_flash_thunder', atk: 600, def: 400, keywords: ['haste'], onPlay: [{ k: 'protocol', faction: 'yellow', add: 1 }], text: '上场：己方橙色协议 +1 层。速演：优先行动。', flavor: '“只要一瞬，就够照亮整片夜空。”' },
  { id: 'en_spin_duo', name: '舞台监督·柚', type: 'character', faction: 'yellow', rarity: 'R', artCardId: 'yellow_stage_manager_yuzu', atk: 520, def: 480, keywords: ['haste'], onPlay: [{ k: 'buffAllies', atk: 150, filter: 'front' }], text: '上场：己方前排 +150 舞台能力。速演：优先行动。', flavor: '荧光棒举起来，这边这边！' },
  { id: 'en_acrobat', name: '律·开场舞', type: 'character', faction: 'yellow', rarity: 'R', artCardId: 'ritsu_opening_dance', atk: 600, def: 300, keywords: ['flash'], onDeath: { k: 'buffAllies', atk: 150 }, text: '谢幕：己方所有角色 +150 舞台能力。快闪：攻击一次后离场。', flavor: '“音乐起——大家，跟我一起跳！”' },
  { id: 'en_stage_diver', name: '归家-天隙凛音', type: 'character', faction: 'yellow', rarity: 'SR', artCardId: 'rinne_homecoming', combo: 'starlit overture', atk: 800, def: 300, keywords: ['haste', 'flash'], text: '速演：优先行动。快闪：攻击一次后离场。', flavor: '“门没锁。灯还亮着——只是今天，我想在门口多站一会儿。”' },
  { id: 'en_dance_captain', name: '迅雷疾行-天隙凛音', type: 'character', faction: 'yellow', rarity: 'SR', artCardId: 'rinne_swift_thunder', atk: 850, def: 600, keywords: ['haste'], onPlay: [{ k: 'buffAllies', atk: 200, filter: 'all' }], text: '上场：己方所有角色 +200 舞台能力。速演：优先行动。', flavor: '“追不上我的，不只有雷声。”' },
  { id: 'en_swift_star', name: '暴雨狂雷-天隙凛音', type: 'character', faction: 'yellow', rarity: 'UR', artCardId: 'rinne_storm_thunder', combo: 'starlit overture', atk: 1100, def: 700, keywords: ['haste', 'flash'], onPlay: [{ k: 'buffAllies', atk: 200, filter: 'front' }], text: '上场：己方前排 +200 舞台能力。速演：优先行动。快闪：攻击一次后离场。', flavor: '“雷声落下之前，整片舞台都会先安静下来。”' },
  { id: 'en_encore', name: '安可节拍', type: 'instant', faction: 'yellow', rarity: 'SR', artCardId: 'yellow_encore_beat', instant: [{ k: 'buffAllies', atk: 300, filter: 'all' }], text: '开场：己方所有角色 +300 舞台能力。', flavor: '拍手声再响一点，副歌还能再飙一次！' },
  { id: 'en_rush', name: '电子节拍', type: 'instant', faction: 'yellow', rarity: 'SR', artCardId: 'rinne_electro_beat', instant: [{ k: 'buffAllies', atk: 400, filter: 'all' }], text: '开场：己方所有角色 +400 舞台能力。', flavor: '“滴、答、滴、答——把心跳接进节拍器里。”' },
  { id: 'en_spotlight_rig', name: '律·人浪', type: 'instant', faction: 'yellow', rarity: 'UR', artCardId: 'ritsu_wave', instant: [{ k: 'buffAllies', atk: 200, filter: 'all' }, { k: 'debuffEnemies', atk: 300, filter: 'all' }], text: '开场：己方所有角色 +200 舞台能力；敌方所有角色 -300 舞台能力。', flavor: '“左边的朋友！右边的朋友！一起——举起来！”' },

  // ═════════════ 苍 11 ═════════════
  { id: 'en_cool_idol', name: '伴奏者·诗织', type: 'character', faction: 'blue', rarity: 'N', artCardId: 'blue_accompanist_shiori', atk: 300, def: 500, keywords: ['spotlight'], text: '聚光：嘲讽——敌方必须优先攻击它。', flavor: '站在队伍最后面，才能看清整个声部。' },
  { id: 'en_blue_note', name: '和声·澄', type: 'character', faction: 'blue', rarity: 'N', artCardId: 'blue_harmony_cheng', atk: 250, def: 500, keywords: [], text: '无特殊效果。', flavor: '只要和声还在，舞台就不会倾斜。' },
  { id: 'en_frost_step', name: '澪·双人键盘', type: 'character', faction: 'blue', rarity: 'R', artCardId: 'mio_keyboard_duo', atk: 450, def: 750, keywords: ['spotlight'], onPlay: [{ k: 'protocol', faction: 'blue', add: 1 }], text: '上场：己方苍色协议 +1 层。聚光：嘲讽。', flavor: '两台键盘叠在一起，和声就有了厚度。' },
  { id: 'en_mist_guard', name: '镇场贝斯·凪', type: 'character', faction: 'blue', rarity: 'R', artCardId: 'blue_bass_na', atk: 300, def: 850, keywords: ['spotlight'], onPlay: [{ k: 'buffAllies', def: 150, filter: 'front' }], text: '上场：己方前排 +150 舞台经验。聚光：嘲讽。', flavor: '风平浪静，是因为有人守住了低音。' },
  { id: 'en_mirror_duet', name: '月浪-月城澪', type: 'character', faction: 'blue', rarity: 'R', artCardId: 'mio_moon_wave', atk: 400, def: 700, keywords: ['charm'], onDeath: { k: 'healHero', n: 300 }, text: '谢幕：企划人回复 300 气场。迷人：攻击造成伤害后回复等量气场。', flavor: '浪花翻上礁石，把月光碎成一地银鳞。' },
  { id: 'en_moon_idol', name: '澪·音叉', type: 'character', faction: 'blue', rarity: 'SR', artCardId: 'mio_tuning_fork', combo: 'unsettled weather', atk: 550, def: 850, keywords: ['spotlight'], onDeath: { k: 'damage', n: 400, filter: 'all' }, text: '谢幕：对敌方所有角色造成 400 伤害。聚光：嘲讽。', flavor: '“先听一下 A 音……好，现在可以开始了。”' },
  { id: 'en_tide_singer', name: '对影邀月-月城澪', type: 'character', faction: 'blue', rarity: 'SR', artCardId: 'mio_moon_shadow', atk: 600, def: 900, keywords: ['spotlight'], onPlay: [{ k: 'protocol', faction: 'blue', add: 1 }], text: '上场：己方苍色协议 +1 层。聚光：嘲讽。', flavor: '“对影成三人——今晚，连月亮也来赴我的约。”' },
  { id: 'en_moon_star', name: '湖中仙女-月城澪', type: 'character', faction: 'blue', rarity: 'UR', artCardId: 'mio_lake_fairy', atk: 800, def: 1200, keywords: ['spotlight'], onDeath: { k: 'debuffEnemies', atk: 200, filter: 'all' }, passive: [{ k: 'healHero', n: 400 }], text: '常驻：战斗开始时企划人回复 400 气场。谢幕：敌方所有角色 -200 舞台能力。聚光：嘲讽。', flavor: '“湖心的月亮，是留给迷路之人的一封信。”' },
  { id: 'en_freeze', name: '静默镇魂曲', type: 'instant', faction: 'blue', rarity: 'SR', artCardId: 'blue_silence_requiem', instant: [{ k: 'debuffEnemies', atk: 300, filter: 'all' }], text: '开场：敌方所有角色 -300 舞台能力。', flavor: '最安静的那个小节，往往最锋利。' },
  { id: 'en_frost_curtain', name: '澪·冷静谢幕', type: 'instant', faction: 'blue', rarity: 'SR', artCardId: 'mio_cool_encore', instant: [{ k: 'debuffEnemies', atk: 300, def: 300, filter: 'all' }], text: '开场：敌方所有角色 -300/-300。', flavor: '“结束得干净利落，才不会留下多余的余音。”' },
  { id: 'en_still_water', name: '真正的谢幕', type: 'instant', faction: 'blue', rarity: 'UR', artCardId: 'mio_true_curtain', instant: [{ k: 'debuffEnemies', atk: 500, filter: 'all' }, { k: 'healHero', n: 500 }], text: '开场：敌方所有角色 -500 舞台能力；企划人回复 500 气场。', flavor: '灯暗下去之前，她要把最后一声谢幕，留给真正重要的人。' },

  // ═════════════ 堇 11 ═════════════
  { id: 'en_mist_idol', name: '替角·雫', type: 'character', faction: 'purple', rarity: 'N', artCardId: 'purple_standin_shizuku', atk: 600, def: 300, keywords: [], text: '无特殊效果。', flavor: '“主角缺席？没关系，台词我全都背下来了。”' },
  { id: 'en_nocturne', name: '夜·假面怪演', type: 'character', faction: 'purple', rarity: 'N', artCardId: 'yoru_masked_act', atk: 500, def: 300, keywords: [], text: '无特殊效果。', flavor: '“猜猜面具下面是谁？——猜对了也没奖。”' },
  { id: 'en_arc', name: '雾月-神宫寺其方', type: 'character', faction: 'purple', rarity: 'R', artCardId: 'kihou_fog_moon', combo: 'unsettled weather', atk: 700, def: 500, keywords: ['flash'], onPlay: [{ k: 'protocol', combo: 'unsettled weather', add: 1 }], text: '上场：己方 unsettled weather 协议 +1 层。快闪：攻击一次后离场。', flavor: '“月亮泡在雾里，连影子都变得温柔。”' },
  { id: 'en_veil', name: '怪演·宵', type: 'character', faction: 'purple', rarity: 'R', artCardId: 'purple_weird_actor_sho', atk: 600, def: 400, keywords: ['flash'], text: '快闪：攻击一次后离场。', flavor: '“剧本？我更喜欢即兴发挥。”' },
  { id: 'en_bolt', name: '夜·幕后之手', type: 'character', faction: 'purple', rarity: 'R', artCardId: 'yoru_backstage_fingers', combo: 'unsettled weather', atk: 700, def: 300, keywords: ['haste'], onPlay: [{ k: 'protocol', combo: 'unsettled weather', add: 1 }], text: '上场：己方 unsettled weather 协议 +1 层。速演：优先行动。', flavor: '看不见的手，才最会操纵舞台。' },
  { id: 'en_fog_idol', name: '樱途之上-神宫寺其方', type: 'character', faction: 'purple', rarity: 'SR', artCardId: 'kihou_sakura_path', combo: 'unsettled weather', atk: 900, def: 500, keywords: ['flash'], text: '快闪：攻击一次后离场。', flavor: '“花瓣落尽之前，我会沿着这条路把雾走成春天。”' },
  { id: 'en_abyss', name: '终幕魔女', type: 'character', faction: 'purple', rarity: 'SR', artCardId: 'purple_finale_witch', atk: 900, def: 600, keywords: ['flash'], onDeath: { k: 'damage', n: 500, filter: 'all' }, text: '谢幕：对敌方所有角色造成 500 伤害。快闪：攻击一次后离场。', flavor: '谢幕不是结束，是下一场怪演的开场。' },
  { id: 'en_phantom', name: '我望我-神宫寺其方', type: 'character', faction: 'purple', rarity: 'UR', artCardId: 'kihou_i_gaze', atk: 1000, def: 700, keywords: ['flash', 'pierce'], onPlay: [{ k: 'buffAllies', atk: 200, filter: 'all' }], text: '上场：己方所有角色 +200 舞台能力。快闪：攻击一次后离场。破防：溢出伤害打向企划人气场。', flavor: '“我望着我，像隔着一整片雾望着一盏不肯熄的灯。”' },
  { id: 'en_thunder', name: '不易的安静夜晚', type: 'instant', faction: 'purple', rarity: 'UR', artCardId: 'kihou_quiet_night', key: true, instant: [{ k: 'damage', n: 1200, filter: 'highestAtk' }], text: '开场：对敌方舞台能力最高的角色造成 1200 伤害。', flavor: '“夜越安静，雾就越清楚——它记得每一个没说完的名字。”' },
  { id: 'en_mist_wave', name: '夜·谢幕退场', type: 'instant', faction: 'purple', rarity: 'SR', artCardId: 'yoru_curtain_call', instant: [{ k: 'damage', n: 600, filter: 'highestAtk' }, { k: 'protocol', combo: 'unsettled weather', add: 1 }], text: '开场：对敌方舞台能力最高的角色造成 600 伤害；己方 unsettled weather 协议 +1 层。', flavor: '“灯光暗下——这位演员，该退场了。”' },
  { id: 'en_eclipse', name: '如烟如炫', type: 'instant', faction: 'purple', rarity: 'UR', artCardId: 'kihou_like_smoke', instant: [{ k: 'damage', n: 800, filter: 'highestAtk' }, { k: 'debuffEnemies', atk: 200, filter: 'all' }], text: '开场：对敌方舞台能力最高的角色造成 800 伤害；敌方所有角色 -200 舞台能力。', flavor: '“像烟，像眩目的灯——越靠近，越看不清。”' },
];

export const POOL_BY_ID = Object.fromEntries(POOL.map((c) => [c.id, c])) as Record<string, EnsembleCardDef>;
