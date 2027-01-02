/**
 * 巡演模式内容表：敌人与意图、演出道具、特调、企划案、外景事件、幕信息、档案档位、难度与评级。
 * 所有文本均为巡演面独立文案（与共演同名卡 / 规则不混淆）。
 */
import { HERO_MAP } from '../data';
import type {
  ArchiveTierId,
  RunResultKind,
  TourActMap,
  TourAffinity,
  TourDrinkDef,
  TourEnemyDef,
  TourEventDef,
  TourItemDef,
  TourPlanDef,
  TourRating,
  TourRunResult,
  TourRunState,
} from './types';

// ───────────────────────── 三幕信息 ─────────────────────────

export interface ActMeta {
  act: 1 | 2 | 3;
  title: string;
  venue: string;
  en: string;
  bossId: string;
  bossName: string;
  summary: string;
}

export const ACT_META: ActMeta[] = [
  {
    act: 1,
    title: '地方巡演',
    venue: '地下 Livehouse',
    en: 'LOCAL TOUR',
    bossId: 'enemy_boss_1',
    bossName: 'Livehouse 压轴夜',
    summary: '从地方 Livehouse 起步的七日巡演。',
  },
  {
    act: 2,
    title: '夏日巡演',
    venue: '户外音乐节',
    en: 'SUMMER TOUR',
    bossId: 'enemy_boss_2',
    bossName: '音乐节主舞台竞演',
    summary: '烈日与音浪之间的七日舞台。',
  },
  {
    act: 3,
    title: '周年巡演',
    venue: '星见剧场',
    en: 'ANNIVERSARY TOUR',
    bossId: 'enemy_boss_3',
    bossName: '周年祭压轴专场',
    summary: '站上星见剧场的七日，只为唱完最后一曲。',
  },
];

export function actMeta(act: number): ActMeta {
  return ACT_META[Math.max(0, Math.min(2, act - 1))];
}

// ───────────────────────── 敌人 ─────────────────────────

export const ENEMIES: Record<string, TourEnemyDef> = {
  // ═════════════ 第 1 幕 ═════════════
  enemy_warmup_band: {
    id: 'enemy_warmup_band',
    name: '暖场乐队',
    title: '临时拼凑的开场乐队',
    act: 1,
    kind: 'normal',
    momentum: 3000,
    icon: '♬',
    color: 'yellow',
    intro: '鼓点还不太齐，但嗓门很大——先把场子热起来吧。',
    intents: [
      { id: 'a', kind: 'pressure', pressure: 1500, text: '压力 1500' },
      {
        id: 'b',
        kind: 'interfere',
        effects: [{ k: 'addAccident', accident: 'accident_stagefright', n: 1 }],
        text: '干扰：将 1 张「怯场」加入你的手牌',
      },
      { id: 'c', kind: 'pressure', pressure: 2000, text: '压力 2000' },
      {
        id: 'd',
        kind: 'interfere',
        effects: [{ k: 'addAccident', accident: 'accident_stagefright', n: 3, to: 'discard' }],
        text: '干扰：将 3 张「怯场」塞入弃牌堆',
      },
    ],
  },
  enemy_critic: {
    id: 'enemy_critic',
    name: '毒舌乐评人',
    title: '笔比话筒更锋利的评论家',
    act: 1,
    kind: 'normal',
    momentum: 2800,
    icon: '✎',
    color: 'blue',
    intro: '「就这？」——他的专栏从不留情面。',
    intents: [
      {
        id: 'a',
        kind: 'pressure',
        pressure: 1000,
        effects: [{ k: 'addAccident', accident: 'accident_stagefright', n: 1 }],
        text: '压力 1000 + 干扰：将 1 张「怯场」加入你的手牌',
      },
      { id: 'b', kind: 'pressure', pressure: 2000, text: '压力 2000' },
      {
        id: 'c',
        kind: 'charge',
        effects: [{ k: 'gainPoise', n: 1 }],
        text: '蓄势：获得 1 层气势（此后每次压力 +500）',
      },
      {
        id: 'd',
        kind: 'pressure',
        pressure: 1200,
        effects: [{ k: 'weakenAllyAtk', n: 300 }],
        text: '压力 1200 + 你所有角色舞台能力与舞台经验 -300',
      },
    ],
  },
  enemy_echo_band: {
    id: 'enemy_echo_band',
    name: '人气地下团·回声',
    title: '口碑爆棚的地下偶像团',
    act: 1,
    kind: 'elite',
    momentum: 5000,
    icon: '★',
    color: 'purple',
    intro: '她们的应援色铺满了整条街——加演，比想象中更难打。',
    intents: [
      { id: 'a', kind: 'pressure', pressure: 2000, text: '压力 2000' },
      {
        id: 'b',
        kind: 'charge',
        effects: [{ k: 'gainPoise', n: 1 }],
        text: '蓄势：获得 1 层气势（此后每次压力 +500）',
      },
      { id: 'c', kind: 'pressure', pressure: 1500, hits: 2, text: '压力 1500 × 2' },
      {
        id: 'd',
        kind: 'interfere',
        effects: [{ k: 'addAccidentRandom', n: 2, to: 'draw' }],
        text: '干扰：将 2 张随机事故牌洗入牌库顶',
      },
    ],
  },
  enemy_boss_1: {
    id: 'enemy_boss_1',
    name: 'Livehouse 压轴夜',
    title: '第 1 幕 · 专场 Live',
    act: 1,
    kind: 'boss',
    momentum: 8000,
    icon: '♛',
    color: 'red',
    intro: '压轴夜的主角不是你——至少现在还不是。',
    passiveText: '安可阶段（声势首次 ≤ 50%）：清除自身破防 / 虚弱，并切换意图循环。',
    intents: [
      { id: 'a', kind: 'pressure', pressure: 2500, text: '压力 2500' },
      {
        id: 'b',
        kind: 'interfere',
        effects: [{ k: 'addAccident', accident: 'accident_stagefright', n: 2 }],
        text: '干扰：将 2 张「怯场」加入你的手牌',
      },
      { id: 'c', kind: 'pressure', pressure: 3000, text: '压力 3000' },
    ],
    encoreIntents: [
      { id: 'e1', kind: 'pressure', pressure: 3500, text: '压力 3500' },
      {
        id: 'e2',
        kind: 'charge',
        effects: [{ k: 'gainPoise', n: 2 }],
        text: '蓄势：获得 2 层气势（此后每次压力 +500）',
      },
      { id: 'e3', kind: 'pressure', pressure: 2000, hits: 2, text: '压力 2000 × 2' },
      {
        id: 'e4',
        kind: 'interfere',
        effects: [
          { k: 'addAccident', accident: 'accident_hot_light', n: 3, to: 'discard' },
          { k: 'loseAura', n: 200 },
        ],
        text: '干扰：将 3 张「灼热灯光」塞入弃牌堆，你失去 200 点气场',
      },
    ],
  },

  // ═════════════ 第 2 幕 ═════════════
  enemy_street_band: {
    id: 'enemy_street_band',
    name: '街头即兴团',
    title: '音乐节外围的野生乐队',
    act: 2,
    kind: 'normal',
    momentum: 4200,
    icon: '♪',
    color: 'yellow',
    intro: '音箱接的是路边电源，围观的人却里三层外三层。',
    intents: [
      { id: 'a', kind: 'pressure', pressure: 2200, text: '压力 2200' },
      {
        id: 'b',
        kind: 'interfere',
        effects: [{ k: 'addAccident', accident: 'accident_stagefright', n: 2 }],
        text: '干扰：将 2 张「怯场」加入你的手牌',
      },
      { id: 'c', kind: 'pressure', pressure: 2800, text: '压力 2800' },
      {
        id: 'd',
        kind: 'pressure',
        pressure: 1800,
        effects: [{ k: 'addAccident', accident: 'accident_hot_light', n: 2, to: 'discard' }],
        text: '压力 1800 + 将 2 张「灼热灯光」塞入弃牌堆',
      },
    ],
  },
  enemy_sound_engineer: {
    id: 'enemy_sound_engineer',
    name: '音响故障师',
    title: '总在副歌掉链子的调音台',
    act: 2,
    kind: 'normal',
    momentum: 4500,
    icon: '⚙',
    color: 'blue',
    intro: '耳返里传来刺耳的啸叫——今天的设备似乎不太听话。',
    intents: [
      {
        id: 'a',
        kind: 'pressure',
        pressure: 2000,
        effects: [{ k: 'addAccident', accident: 'accident_offkey', n: 1 }],
        text: '压力 2000 + 干扰：将 1 张「走音」加入你的手牌',
      },
      {
        id: 'b',
        kind: 'interfere',
        effects: [
          { k: 'addAccident', accident: 'accident_offkey', n: 1 },
          { k: 'disableRandomUnit' },
        ],
        text: '干扰：将 1 张「走音」加入你的手牌，随机休止你 1 个角色',
      },
      { id: 'c', kind: 'pressure', pressure: 3000, text: '压力 3000' },
      {
        id: 'd',
        kind: 'interfere',
        effects: [
          { k: 'addAccident', accident: 'accident_static', n: 1 },
          { k: 'addAccident', accident: 'accident_clumsy', n: 1 },
        ],
        text: '干扰：将 1 张「啸叫」与 1 张「错拍」加入手牌',
      },
    ],
  },
  enemy_idol_group: {
    id: 'enemy_idol_group',
    name: '人气投票组合·星屑',
    title: '票数遥遥领先的人气组合',
    act: 2,
    kind: 'elite',
    momentum: 6500,
    icon: '✧',
    color: 'red',
    intro: '大屏幕上的票数每刷新一次，她们的应援声就高一分。',
    intents: [
      { id: 'a', kind: 'pressure', pressure: 2500, text: '压力 2500' },
      {
        id: 'b',
        kind: 'charge',
        effects: [{ k: 'gainPoise', n: 1 }],
        text: '蓄势：获得 1 层气势（此后每次压力 +500）',
      },
      { id: 'c', kind: 'pressure', pressure: 2000, hits: 2, text: '压力 2000 × 2' },
      {
        id: 'd',
        kind: 'interfere',
        effects: [{ k: 'addAccident', accident: 'accident_stagefright', n: 2 }],
        text: '干扰：将 2 张「怯场」加入你的手牌',
      },
      {
        id: 'e',
        kind: 'interfere',
        effects: [{ k: 'addAccidentRandom', n: 2 }, { k: 'loseAura', n: 200 }],
        text: '干扰：将 2 张随机事故牌加入手牌，你失去 200 点气场',
      },
    ],
  },
  enemy_boss_2: {
    id: 'enemy_boss_2',
    name: '音乐节主舞台竞演',
    title: '第 2 幕 · 主舞台竞演',
    act: 2,
    kind: 'boss',
    momentum: 10000,
    icon: '☀',
    color: 'yellow',
    intro: '数万人的荧光海面前，主舞台只容得下一个主角。',
    passiveText: '安可阶段（声势首次 ≤ 50%）：清除自身破防 / 虚弱，并切换意图循环。',
    intents: [
      { id: 'a', kind: 'pressure', pressure: 3000, text: '压力 3000' },
      {
        id: 'b',
        kind: 'interfere',
        effects: [{ k: 'addAccident', accident: 'accident_stagefright', n: 2 }],
        text: '干扰：将 2 张「怯场」加入你的手牌',
      },
      { id: 'c', kind: 'pressure', pressure: 4000, text: '压力 4000' },
    ],
    encoreIntents: [
      { id: 'e1', kind: 'pressure', pressure: 4500, text: '压力 4500' },
      {
        id: 'e2',
        kind: 'charge',
        effects: [{ k: 'gainPoise', n: 2 }],
        text: '蓄势：获得 2 层气势（此后每次压力 +500）',
      },
      { id: 'e3', kind: 'pressure', pressure: 2500, hits: 2, text: '压力 2500 × 2' },
      {
        id: 'e4',
        kind: 'interfere',
        effects: [{ k: 'addAccidentRandom', n: 2 }, { k: 'weakenAllyAtk', n: 300 }],
        text: '干扰：将 2 张随机事故牌加入手牌，你所有角色舞台能力与舞台经验 -300',
      },
    ],
  },

  // ═════════════ 第 3 幕 ═════════════
  enemy_theater_critics: {
    id: 'enemy_theater_critics',
    name: '星见剧场评审团',
    title: '决定周年祭名额的评审席',
    act: 3,
    kind: 'normal',
    momentum: 5800,
    icon: '◈',
    color: 'blue',
    intro: '台下的每一双眼睛，都在用最挑剔的标准打分。',
    intents: [
      { id: 'a', kind: 'pressure', pressure: 2800, text: '压力 2800' },
      {
        id: 'b',
        kind: 'interfere',
        effects: [
          { k: 'addAccident', accident: 'accident_slipup', n: 1 },
          { k: 'addAccident', accident: 'accident_stagefright', n: 1 },
        ],
        text: '干扰：将 1 张「失误」与 1 张「怯场」加入你的手牌',
      },
      { id: 'c', kind: 'pressure', pressure: 3200, text: '压力 3200' },
      {
        id: 'd',
        kind: 'pressure',
        pressure: 2000,
        effects: [{ k: 'weakenAllyAtk', n: 300 }],
        text: '压力 2000 + 你所有角色舞台能力与舞台经验 -300',
      },
    ],
  },
  enemy_mirror_idol: {
    id: 'enemy_mirror_idol',
    name: '镜面偶像·倒影',
    title: '与你一模一样的舞台倒影',
    act: 3,
    kind: 'normal',
    momentum: 6200,
    icon: '❖',
    color: 'purple',
    intro: '镜中的那个你，正做着和你完全相反的动作。',
    intents: [
      { id: 'a', kind: 'pressure', pressure: 3000, text: '压力 3000' },
      {
        id: 'b',
        kind: 'charge',
        effects: [{ k: 'gainPoise', n: 1 }],
        text: '蓄势：获得 1 层气势（此后每次压力 +500）',
      },
      {
        id: 'c',
        kind: 'interfere',
        effects: [{ k: 'addAccident', accident: 'accident_deadair', n: 2 }],
        text: '干扰：将 2 张「冷场」加入你的手牌',
      },
      { id: 'd', kind: 'pressure', pressure: 3000, text: '压力 3000' },
      {
        id: 'e',
        kind: 'interfere',
        effects: [{ k: 'addAccident', accident: 'accident_regret', n: 2, to: 'draw' }],
        text: '干扰：将 2 张「走神」洗入牌库顶',
      },
    ],
  },
  enemy_guest_star: {
    id: 'enemy_guest_star',
    name: '压轴嘉宾·流星',
    title: '临时空降的压轴嘉宾',
    act: 3,
    kind: 'elite',
    momentum: 8000,
    icon: '☄',
    color: 'purple',
    intro: '海报上她的名字比谁都大——这一场，是正面对决。',
    intents: [
      { id: 'a', kind: 'pressure', pressure: 3000, text: '压力 3000' },
      { id: 'b', kind: 'pressure', pressure: 2500, hits: 2, text: '压力 2500 × 2' },
      {
        id: 'c',
        kind: 'charge',
        effects: [{ k: 'gainPoise', n: 2 }],
        text: '蓄势：获得 2 层气势（此后每次压力 +500）',
      },
      {
        id: 'd',
        kind: 'interfere',
        effects: [{ k: 'addAccident', accident: 'accident_slipup', n: 2 }],
        text: '干扰：将 2 张「失误」加入你的手牌',
      },
      {
        id: 'e',
        kind: 'interfere',
        effects: [
          { k: 'addAccident', accident: 'accident_hot_light', n: 3, to: 'discard' },
          { k: 'gainPoise', n: 1 },
        ],
        text: '干扰：将 3 张「灼热灯光」塞入弃牌堆，获得 1 层气势',
      },
    ],
  },
  enemy_boss_3: {
    id: 'enemy_boss_3',
    name: '周年祭压轴专场',
    title: '第 3 幕 · 周年祭压轴专场',
    act: 3,
    kind: 'boss',
    momentum: 12000,
    icon: '♛',
    color: 'purple',
    intro: '整座星见剧场座无虚席。聚光灯的最后落点，由你决定。',
    passiveText: '安可阶段（声势首次 ≤ 50%）：清除自身破防 / 虚弱，并切换意图循环。',
    intents: [
      { id: 'a', kind: 'pressure', pressure: 3500, text: '压力 3500' },
      {
        id: 'b',
        kind: 'interfere',
        effects: [
          { k: 'addAccident', accident: 'accident_stagefright', n: 2 },
          { k: 'addAccident', accident: 'accident_deadair', n: 1 },
        ],
        text: '干扰：将 2 张「怯场」与 1 张「冷场」加入你的手牌',
      },
      { id: 'c', kind: 'pressure', pressure: 4500, text: '压力 4500' },
      {
        id: 'd',
        kind: 'charge',
        effects: [{ k: 'gainPoise', n: 1 }],
        text: '蓄势：获得 1 层气势（此后每次压力 +500）',
      },
    ],
    encoreIntents: [
      { id: 'e1', kind: 'pressure', pressure: 5000, text: '压力 5000' },
      {
        id: 'e2',
        kind: 'charge',
        effects: [{ k: 'gainPoise', n: 2 }],
        text: '蓄势：获得 2 层气势（此后每次压力 +500）',
      },
      { id: 'e3', kind: 'pressure', pressure: 3000, hits: 2, text: '压力 3000 × 2' },
      { id: 'e4', kind: 'pressure', pressure: 4000, text: '压力 4000' },
      {
        id: 'e5',
        kind: 'interfere',
        effects: [
          { k: 'addAccident', accident: 'accident_regret', n: 2 },
          { k: 'addAccident', accident: 'accident_clumsy', n: 2 },
          { k: 'gainPoise', n: 1 },
        ],
        text: '干扰：将 2 张「走神」与 2 张「错拍」加入手牌，获得 1 层气势',
      },
    ],
  },

  // ═════════════ 扩充敌人：尖塔式事故牌分层策略 ═════════════
  // 第 1 幕
  enemy_stagehand: {
    id: 'enemy_stagehand',
    name: '灯光助理·阿诚',
    title: '总把聚光灯打歪的现场助手',
    act: 1,
    kind: 'normal',
    momentum: 3200,
    icon: '☀',
    color: 'yellow',
    intro: '「灯我调好了！……咦，怎么全打在后台了？」',
    passiveText: '擅长把成叠的「灼热灯光」与「怯场」塞进弃牌堆，让牌库循环不断发烫。',
    intents: [
      {
        id: 'a',
        kind: 'pressure',
        pressure: 1200,
        effects: [{ k: 'addAccident', accident: 'accident_hot_light', n: 3, to: 'discard' }],
        text: '压力 1200 + 将 3 张「灼热灯光」塞入弃牌堆',
      },
      {
        id: 'b',
        kind: 'interfere',
        effects: [{ k: 'addAccident', accident: 'accident_stagefright', n: 3, to: 'discard' }],
        text: '干扰：将 3 张「怯场」塞入弃牌堆',
      },
      {
        id: 'c',
        kind: 'pressure',
        pressure: 2000,
        effects: [{ k: 'addAccident', accident: 'accident_static', n: 1 }],
        text: '压力 2000 + 将 1 张「啸叫」加入手牌',
      },
    ],
  },
  enemy_rival_solo: {
    id: 'enemy_rival_solo',
    name: '独唱对手·栞',
    title: '从不与别人合唱的独行者',
    act: 1,
    kind: 'elite',
    momentum: 5200,
    icon: '♭',
    color: 'blue',
    intro: '「舞台不需要两个人。你退场，或者我退场。」',
    passiveText: '「错拍」压低全场发挥，「走神」逼你在留手惩罚与打出代价之间做取舍。',
    intents: [
      {
        id: 'a',
        kind: 'pressure',
        pressure: 1800,
        effects: [{ k: 'addAccident', accident: 'accident_clumsy', n: 1 }],
        text: '压力 1800 + 将 1 张「错拍」加入手牌',
      },
      {
        id: 'b',
        kind: 'interfere',
        effects: [
          { k: 'addAccident', accident: 'accident_regret', n: 2 },
          { k: 'weakenAllyAtk', n: 200 },
        ],
        text: '干扰：将 2 张「走神」加入手牌，你所有角色舞台能力与舞台经验 -200',
      },
      { id: 'c', kind: 'pressure', pressure: 1600, hits: 2, text: '压力 1600 × 2' },
      {
        id: 'd',
        kind: 'charge',
        effects: [
          { k: 'gainPoise', n: 1 },
          { k: 'addAccident', accident: 'accident_hot_light', n: 2, to: 'draw' },
        ],
        text: '蓄势：获得 1 层气势，将 2 张「灼热灯光」洗入牌库顶',
      },
    ],
  },
  // 第 2 幕
  enemy_festival_mc: {
    id: 'enemy_festival_mc',
    name: '音乐节主持·阿博',
    title: '最爱临时加塞环节的主持人',
    act: 2,
    kind: 'normal',
    momentum: 4600,
    icon: '✦',
    color: 'yellow',
    intro: '「接下来是惊喜环节！具体内容嘛……连我也不知道！」',
    passiveText: '每次都能随机翻出不同事故牌，并把「灼热灯光」直接压到牌库顶。',
    intents: [
      {
        id: 'a',
        kind: 'pressure',
        pressure: 1800,
        effects: [{ k: 'addAccidentRandom', n: 2 }],
        text: '压力 1800 + 将 2 张随机事故牌加入手牌',
      },
      {
        id: 'b',
        kind: 'interfere',
        effects: [{ k: 'addAccident', accident: 'accident_hot_light', n: 3, to: 'draw' }],
        text: '干扰：将 3 张「灼热灯光」洗入牌库顶',
      },
      {
        id: 'c',
        kind: 'pressure',
        pressure: 2600,
        effects: [{ k: 'loseAura', n: 200 }],
        text: '压力 2600 + 你失去 200 点气场',
      },
    ],
  },
  enemy_pyro_tech: {
    id: 'enemy_pyro_tech',
    name: '烟火特效师·凛斗',
    title: '把彩排现场当成焰火试验场',
    act: 2,
    kind: 'elite',
    momentum: 6800,
    icon: '✺',
    color: 'red',
    intro: '「倒计时三、二、一——喂，后撤了吗？」',
    passiveText: '成批投放灼热灯光与啸叫，并在多段压力下压低我方全场能力。',
    intents: [
      {
        id: 'a',
        kind: 'pressure',
        pressure: 2200,
        effects: [
          { k: 'addAccident', accident: 'accident_hot_light', n: 2 },
          { k: 'addAccident', accident: 'accident_static', n: 1 },
        ],
        text: '压力 2200 + 将 2 张「灼热灯光」与 1 张「啸叫」加入手牌',
      },
      {
        id: 'b',
        kind: 'interfere',
        effects: [{ k: 'addAccidentRandom', n: 3, to: 'discard' }],
        text: '干扰：将 3 张随机事故牌塞入弃牌堆',
      },
      {
        id: 'c',
        kind: 'pressure',
        pressure: 1800,
        hits: 2,
        effects: [{ k: 'weakenAllyAtk', n: 300 }],
        text: '压力 1800 × 2 + 你所有角色舞台能力与舞台经验 -300',
      },
      {
        id: 'd',
        kind: 'charge',
        effects: [{ k: 'gainPoise', n: 1 }, { k: 'healSelf', n: 600 }],
        text: '蓄势：获得 1 层气势，回复 600 点声势',
      },
    ],
  },
  // 第 3 幕
  enemy_backstage_chief: {
    id: 'enemy_backstage_chief',
    name: '后台总管·宗介',
    title: '连空气都按排程表流动的人',
    act: 3,
    kind: 'normal',
    momentum: 6000,
    icon: '▤',
    color: 'blue',
    intro: '「所有失误都已写进预案。包括你现在的这份。」',
    passiveText: '直接削弱全场能力，并投放「走神」制造留手 / 打出两难。',
    intents: [
      {
        id: 'a',
        kind: 'pressure',
        pressure: 2400,
        effects: [{ k: 'addAccident', accident: 'accident_regret', n: 2 }],
        text: '压力 2400 + 将 2 张「走神」加入手牌',
      },
      {
        id: 'b',
        kind: 'interfere',
        effects: [
          { k: 'weakenAllyAtk', n: 400 },
          { k: 'addAccidentRandom', n: 1 },
        ],
        text: '干扰：你所有角色舞台能力与舞台经验 -400，将 1 张随机事故牌加入手牌',
      },
      {
        id: 'c',
        kind: 'pressure',
        pressure: 3000,
        effects: [{ k: 'loseAura', n: 300 }],
        text: '压力 3000 + 你失去 300 点气场',
      },
    ],
  },
  enemy_grand_diva: {
    id: 'enemy_grand_diva',
    name: '传奇歌姬·白夜',
    title: '让整座剧场屏息的压轴之名',
    act: 3,
    kind: 'elite',
    momentum: 8200,
    icon: '✧',
    color: 'purple',
    intro: '「想站到这里？先让我看看，你接得住几段安可。」',
    passiveText: '「错拍」+「走神」+ 弃牌堆灼热灯光：从手牌、牌库、发挥三条线同时施压。',
    intents: [
      {
        id: 'a',
        kind: 'pressure',
        pressure: 2800,
        effects: [{ k: 'addAccident', accident: 'accident_clumsy', n: 2 }],
        text: '压力 2800 + 将 2 张「错拍」加入手牌',
      },
      {
        id: 'b',
        kind: 'interfere',
        effects: [
          { k: 'addAccident', accident: 'accident_regret', n: 2 },
          { k: 'addAccident', accident: 'accident_hot_light', n: 3, to: 'discard' },
        ],
        text: '干扰：将 2 张「走神」加入手牌，将 3 张「灼热灯光」塞入弃牌堆',
      },
      {
        id: 'c',
        kind: 'pressure',
        pressure: 2200,
        hits: 2,
        effects: [{ k: 'weakenAllyAtk', n: 300 }],
        text: '压力 2200 × 2 + 你所有角色舞台能力与舞台经验 -300',
      },
      {
        id: 'd',
        kind: 'charge',
        effects: [
          { k: 'gainPoise', n: 2 },
          { k: 'addAccidentRandom', n: 2, to: 'draw' },
        ],
        text: '蓄势：获得 2 层气势，将 2 张随机事故牌洗入牌库顶',
      },
    ],
  },
};

export interface EnemyPools {
  normal: string[];
  elite: string[];
  boss: string;
}

export const ENEMY_POOLS: Record<number, EnemyPools> = {
  1: {
    normal: ['enemy_warmup_band', 'enemy_critic', 'enemy_stagehand'],
    elite: ['enemy_echo_band', 'enemy_rival_solo'],
    boss: 'enemy_boss_1',
  },
  2: {
    normal: ['enemy_street_band', 'enemy_sound_engineer', 'enemy_festival_mc'],
    elite: ['enemy_idol_group', 'enemy_pyro_tech'],
    boss: 'enemy_boss_2',
  },
  3: {
    normal: ['enemy_theater_critics', 'enemy_mirror_idol', 'enemy_backstage_chief'],
    elite: ['enemy_guest_star', 'enemy_grand_diva'],
    boss: 'enemy_boss_3',
  },
};

// ───────────────────────── 构筑分类（道具 / 特调 / 企划案通用） ─────────────────────────

export const AFFINITY_META: Record<TourAffinity, { label: string; short: string; desc: string }> = {
  exclusive: { label: '专属', short: '专', desc: '仅对应偶像的专属内容' },
  red: { label: '桃', short: '桃', desc: '桃色偶像可随机到' },
  yellow: { label: '橙', short: '橙', desc: '橙色偶像可随机到' },
  blue: { label: '苍', short: '苍', desc: '苍色偶像可随机到' },
  purple: { label: '堇', short: '堇', desc: '堇色偶像可随机到' },
  white: { label: '通用', short: '通', desc: '所有偶像通用' },
};

/** 该偶像的道具 / 特调 / 企划案随机池是否可使用此条目：专属 + 同色 + 通用 */
export function isAffinityEligible(heroId: string, def: { affinity: TourAffinity; heroId?: string }): boolean {
  if (def.affinity === 'white') return true;
  if (def.affinity === 'exclusive') return def.heroId === heroId;
  const hero = HERO_MAP[heroId];
  return !!hero && hero.color === def.affinity;
}

// ───────────────────────── 演出道具（29 件） ─────────────────────────

export const ITEMS: TourItemDef[] = [
  {
    id: 'item_heart_bento',
    name: '心形便当盒',
    icon: '♡',
    text: '战斗开始时获得 1 层高扬，并额外抽 1 张牌（起手 5 张）。',
    tier: 'trainee',
    price: 90,
    centerHeroId: 'hero_nagisa',
    affinity: 'white',
    flavor: '打开便当盒，热气裹着熟悉的香味涌出来——那是她一直记着的味道。',
  },
  {
    id: 'item_stick_box',
    name: '雷光应援箱',
    icon: '⚡',
    text: '战斗开始时将 1 张「荧光棒」加入手牌。',
    tier: 'trainee',
    price: 90,
    centerHeroId: 'hero_rinne',
    affinity: 'yellow',
    flavor: '打开箱子，里面整整齐齐码着应援荧光棒，还有一块永远满电的备用电源。',
  },
  {
    id: 'item_tuner',
    name: '校音器',
    icon: '◎',
    text: '每场战斗第一回合，你的角色舞台经验 +500。',
    tier: 'trainee',
    price: 90,
    centerHeroId: 'hero_mio',
    affinity: 'white',
    flavor: 'A 音落下，一切误差都被校准到半拍以内。',
  },
  {
    id: 'item_backstage_notes',
    name: '后台笔记',
    icon: '✎',
    text: '每场战斗第一次有己方角色被破坏时，抽 1 张牌并回复 500 点气场。',
    tier: 'trainee',
    price: 90,
    centerHeroId: 'hero_kihou',
    affinity: 'purple',
    flavor: '「谢幕也是剧本的一部分。」',
  },
  {
    id: 'item_lucky_clip',
    name: '幸运发卡',
    icon: '✦',
    text: '每场战斗第一次获得高扬时，额外 +1 层。',
    tier: 'trainee',
    price: 110,
    affinity: 'white',
    flavor: '别在刘海上的那一刻，今天就会是好日子。',
  },
  {
    id: 'item_support_towel',
    name: '应援毛巾',
    icon: '❀',
    text: '每场战斗你第一次常规登场的角色获得 1 枚喝彩标记。',
    tier: 'trainee',
    price: 100,
    affinity: 'red',
    flavor: '挥舞起来的时候，台上的她一定能看见。',
  },
  {
    id: 'item_tour_bus',
    name: '巡演巴士模型',
    icon: '◈',
    text: '每次进入下一幕时回复 1000 点气场。',
    tier: 'rookie',
    price: 120,
    affinity: 'white',
    flavor: '摇一摇，车窗里似乎还能听见一路的歌声。',
  },
  {
    id: 'item_noise_earphone',
    name: '降噪耳返',
    icon: '◐',
    text: '每场战斗开始时，敌方获得 1 层虚弱。',
    tier: 'rookie',
    price: 130,
    affinity: 'white',
    flavor: '世界安静下来的瞬间，只剩下节拍与你。',
  },
  {
    id: 'item_metronome',
    name: '节拍器',
    icon: '♩',
    text: '每回合首次攻击宣言时，本回合该角色舞台能力 +500。',
    tier: 'trouper',
    price: 120,
    affinity: 'white',
    flavor: '哒、哒、哒——第一拍永远最有力。',
  },
  {
    id: 'item_route_pass',
    name: '巡回通行证',
    icon: '✧',
    text: '每场战斗胜利额外获得 5 星屑。',
    tier: 'trouper',
    price: 110,
    affinity: 'white',
    flavor: '盖满印章的通行证，每一页都是一场演出。',
  },
  {
    id: 'item_starlight_pin',
    name: '星光胸针',
    icon: '★',
    text: '每场战斗开始时，额外抽 1 张牌（起手 +1）。',
    tier: 'star',
    price: 140,
    affinity: 'white',
    flavor: '据说戴上它的人，总能在开场前想到最好的点子。',
  },
  {
    id: 'item_fan_letter',
    name: '粉丝来信',
    icon: '✉',
    text: '每场战斗胜利额外获得 10 粉丝。',
    tier: 'star',
    price: 110,
    affinity: 'white',
    flavor: '「谢谢你们，让我看到了今天的舞台。」',
  },
  {
    id: 'item_meal_pack',
    name: '营养料理包',
    icon: '✚',
    text: '获得时：气场上限 +2500，并额外回复 1000 点气场。',
    tier: 'trainee',
    price: 100,
    affinity: 'white',
    flavor: '「演出前要好好吃饭——这是最重要的彩排。」',
  },
  {
    id: 'item_red_flower',
    name: '洋溢红花',
    icon: '❁',
    text: '每场战斗第一次施加标记和第一次施加指示物时，都额外增加 1 枚。',
    tier: 'trainee',
    price: 110,
    affinity: 'red',
    flavor: '别在胸口的那一朵，让笑容也比平时更响亮一点。',
  },
  {
    id: 'item_dreamcatcher',
    name: '捕梦网',
    icon: '⊛',
    text: '每当你使一个角色进入休止状态时，使其获得 +500/+500。',
    tier: 'trainee',
    price: 110,
    affinity: 'white',
    flavor: '把喧嚣的梦筛过去，只留下安静的节拍。',
  },
  {
    id: 'item_video_tape',
    name: '训练用录像带',
    icon: '▶',
    text: '初始调度结束后，从自身可构筑范围发现 1 张法术卡，这张卡仅限本场战斗使用。',
    tier: 'rookie',
    price: 120,
    affinity: 'blue',
    flavor: '「把老师最严格的那次点评，倒带重放了三遍。」',
  },
  {
    id: 'item_snow_brooch',
    name: '雪花胸针',
    icon: '❋',
    text: '每当你使用 1 张即兴法术，回复 150 点气场（每场战斗最多触发 10 次）。',
    tier: 'rookie',
    price: 120,
    affinity: 'blue',
    flavor: '雪落无声，却在每一次呼吸里留下清凉的回响。',
  },
  {
    id: 'item_snow_music_box',
    name: '双雪八音盒',
    icon: '♬',
    text: '每当你在休整节点选择「休息」时，随机使声乐 / 舞蹈 / 表现中的 2 项 +1。',
    tier: 'trouper',
    price: 120,
    affinity: 'white',
    flavor: '拧紧发条，两片雪花在旋律里慢慢转起来。',
  },
  {
    id: 'item_practice_gear',
    name: '上限练习器材',
    icon: '⚙',
    text: '获得时：声乐、舞蹈、表现的上限提升到 18 点；已经达到 12 点的属性额外 +1。',
    tier: 'star',
    price: 140,
    affinity: 'white',
    flavor: '「极限不是天花板，是下一组训练的起点。」',
  },
  // ── 通用 · 参考市面肉鸽补充（10 件） ──
  {
    id: 'item_thermos',
    name: '保温杯',
    icon: '♨',
    text: '每场战斗胜利后，回复 500 点气场。',
    tier: 'trainee',
    price: 100,
    affinity: 'white',
    flavor: '「演出结束也要记得喝口热的。」杯壁上还贴着巡演日程的贴纸。',
  },
  {
    id: 'item_energy_bar',
    name: '能量棒',
    icon: '▰',
    text: '每场战斗胜利时，若气场不高于上限的 50%，额外回复 900 点气场。',
    tier: 'rookie',
    price: 120,
    affinity: 'white',
    flavor: '「最后一口，留给谢幕之后的自己。」',
  },
  {
    id: 'item_colored_balls',
    name: '彩球',
    icon: '◍',
    text: '每场战斗开始时，敌方获得 2 层破防。',
    tier: 'trainee',
    price: 110,
    affinity: 'white',
    flavor: '抛起来的时候，连对手的视线也会被一起抛上去。',
  },
  {
    id: 'item_whistle',
    name: '开场哨',
    icon: '♮',
    text: '每场战斗第 1 回合，己方全体角色舞台能力 +500。',
    tier: 'trainee',
    price: 110,
    affinity: 'white',
    flavor: '哨声一响，第一拍就绝对不会慢。',
  },
  {
    id: 'item_hourglass',
    name: '节拍沙漏',
    icon: '◔',
    text: '每场战斗第 3 回合开始时，抽 2 张牌并获得 1 层高扬。',
    tier: 'rookie',
    price: 120,
    affinity: 'white',
    flavor: '沙粒落完一遍，正好是一个完整的乐句。',
  },
  {
    id: 'item_low_sigil',
    name: '逆境勋章',
    icon: '◆',
    text: '气场不高于上限的 50% 时，己方全体角色舞台能力 +600。',
    tier: 'trouper',
    price: 140,
    affinity: 'white',
    flavor: '别在快要撑不住的时候，反而比平时更亮。',
  },
  {
    id: 'item_first_aid',
    name: '急救箱',
    icon: '⊞',
    text: '每当你饮用 1 杯特调，回复 400 点气场。',
    tier: 'rookie',
    price: 120,
    affinity: 'white',
    flavor: '「嗓子是偶像的本钱。」',
  },
  {
    id: 'item_membership',
    name: '会员卡',
    icon: '▤',
    text: '事务所所有商品与服务价格 -20%（向下取整）。',
    tier: 'trouper',
    price: 130,
    affinity: 'white',
    flavor: '盖满消费章的卡片，边角已经被翻得有点起毛。',
  },
  {
    id: 'item_vending',
    name: '自动贩卖机',
    icon: '▦',
    text: '每次进入事务所时，获得 1 杯随机特调；特调栏已满则转化为 25 星屑。',
    tier: 'trouper',
    price: 130,
    affinity: 'white',
    flavor: '「叮」的一声，掉出来的总是今天最需要的那一杯。',
  },
  {
    id: 'item_encore_ticket',
    name: '安可券',
    icon: '✸',
    text: '每局一次：当你在战斗中气场归零时，以 2000 点气场继续该场战斗（不视为失败）。',
    tier: 'star',
    price: 150,
    affinity: 'white',
    flavor: '「安可——！」她攥紧那张早已被汗水浸软的票根。',
  },
];

export const ITEM_MAP: Record<string, TourItemDef> = Object.fromEntries(ITEMS.map((i) => [i.id, i]));

export function centerStarterItem(heroId: string): string {
  return ITEMS.find((i) => i.centerHeroId === heroId)?.id ?? 'item_lucky_clip';
}

// ───────────────────────── 特调（16 种） ─────────────────────────

export const DRINKS: TourDrinkDef[] = [
  {
    id: 'drink_honey_lemon',
    name: '蜂蜜柠檬水',
    icon: '✿',
    text: '任意时机（战斗外 / 战斗内）：回复 1000 点气场。',
    price: 25,
    timing: 'any',
    effect: 'heal1000',
    affinity: 'white',
  },
  {
    id: 'drink_energy',
    name: '能量饮料',
    icon: '⚡',
    text: '自己的回合：本回合可额外进行 1 次常规登场。',
    price: 30,
    timing: 'turn',
    effect: 'extraSummon',
    affinity: 'white',
  },
  {
    id: 'drink_mint',
    name: '薄荷糖',
    icon: '❄',
    text: '自己的回合：抽 2 张牌。',
    price: 20,
    timing: 'turn',
    effect: 'draw2',
    affinity: 'white',
  },
  {
    id: 'drink_sunny_mary',
    name: '暖阳玛丽',
    icon: '☀',
    text: '自己的回合：获得 1 层高扬。',
    price: 30,
    timing: 'turn',
    effect: 'mood1',
    affinity: 'white',
  },
  {
    id: 'drink_peach_soda',
    name: '桃桃气泡',
    icon: '✾',
    text: '自己的回合：为己方场上所有角色各放置 1 枚喝彩标记。',
    price: 32,
    timing: 'turn',
    effect: 'allMarks1',
    affinity: 'red',
  },
  {
    id: 'drink_summer_soda',
    name: '清夏苏打',
    icon: '◇',
    text: '自己的回合：从自身可构筑范围发现 1 张即兴法术，将它的 2 张复制加入手牌。',
    price: 35,
    timing: 'turn',
    effect: 'discoverInstant2',
    affinity: 'blue',
  },
  {
    id: 'drink_citrus_pulp',
    name: '柑橘果粒',
    icon: '✹',
    text: '自己的回合：随机将 1 张自身可构筑范围内需要交接的角色置入手牌，并召唤 2 个「荧光棒」。',
    price: 35,
    timing: 'turn',
    effect: 'relayCharSticks2',
    affinity: 'yellow',
  },
  {
    id: 'drink_iced_tea',
    name: '冰红茶',
    icon: '❖',
    text: '任意时机（战斗外 / 战斗内）：气场上限 +1100。',
    price: 28,
    timing: 'any',
    effect: 'maxAura1100',
    affinity: 'white',
  },
  // ── 通用 · 参考市面肉鸽补充（8 种） ──
  {
    id: 'drink_warm_spray',
    name: '暖身喷雾',
    icon: '✺',
    text: '自己的回合：本回合己方全体角色舞台经验 +800。',
    price: 30,
    timing: 'turn',
    effect: 'tempDef800',
    affinity: 'white',
  },
  {
    id: 'drink_fizz_soda',
    name: '弹跳汽水',
    icon: '◌',
    text: '自己的回合：本回合己方全体角色舞台能力 +800。',
    price: 30,
    timing: 'turn',
    effect: 'tempAtk800',
    affinity: 'white',
  },
  {
    id: 'drink_stage_incense',
    name: '台前香薰',
    icon: '☁',
    text: '自己的回合：敌方获得 2 层破防。',
    price: 28,
    timing: 'turn',
    effect: 'break2',
    affinity: 'white',
  },
  {
    id: 'drink_mute_spray',
    name: '消音喷雾',
    icon: '◍',
    text: '自己的回合：敌方获得 2 层虚弱。',
    price: 28,
    timing: 'turn',
    effect: 'weak2',
    affinity: 'white',
  },
  {
    id: 'drink_pop_candy',
    name: '跳跳糖',
    icon: '✸',
    text: '自己的回合：对敌方造成 800 点声势伤害（受高扬与破防加成）。',
    price: 32,
    timing: 'turn',
    effect: 'damage800',
    affinity: 'white',
  },
  {
    id: 'drink_clear_spray',
    name: '清扫喷雾',
    icon: '✦',
    text: '自己的回合：将手牌中所有事故牌除外（不触发其回合结束效果）。',
    price: 30,
    timing: 'turn',
    effect: 'banishAccidents',
    affinity: 'white',
  },
  {
    id: 'drink_wake_coffee',
    name: '醒神咖啡',
    icon: '☕',
    text: '自己的回合：抽 3 张牌。',
    price: 26,
    timing: 'turn',
    effect: 'draw3',
    affinity: 'white',
  },
  {
    id: 'drink_pear_soup',
    name: '冰糖雪梨',
    icon: '❉',
    text: '任意时机（战斗外 / 战斗内）：回复 1500 点气场。',
    price: 34,
    timing: 'any',
    effect: 'heal1500',
    affinity: 'white',
  },
];

export const DRINK_MAP: Record<string, TourDrinkDef> = Object.fromEntries(DRINKS.map((d) => [d.id, d]));

export const DRINK_SLOTS = 3;

// ───────────────────────── 企划案（11 个，当前全部归入通用） ─────────────────────────

export const PLANS: TourPlanDef[] = [
  {
    id: 'plan_strength',
    name: '实力至上',
    icon: '✎',
    gain: '每次「排练」获得的属性 +1（+2 → +3；SP 排练 +3 → +4，仍受属性上限约束）。',
    cost: '事务所所有商品与服务价格 +25%（向上取整）。',
    text: '用最笨的办法，把每一拍练成肌肉记忆。',
    tier: 'trainee',
    affinity: 'white',
  },
  {
    id: 'plan_traffic',
    name: '流量优先',
    icon: '♪',
    gain: '每场战斗开始时获得 1 层高扬。',
    cost: '休整时「休息」的回复量从 30% 降为 20%。',
    text: '话题与曝光，能换来开场那一下最响的欢呼。',
    tier: 'trainee',
    affinity: 'white',
  },
  {
    id: 'plan_steady',
    name: '稳健经营',
    icon: '◈',
    gain: '最大气场 +1000，并立刻回复 1000 点气场。',
    cost: '卡牌奖励从三选一变为二选一（多个同类来源不叠加）。',
    text: '细水长流，也是一种走完三站巡演的方式。',
    tier: 'trainee',
    affinity: 'white',
  },
  {
    id: 'plan_word_of_mouth',
    name: '口碑路线',
    icon: '✿',
    gain: '外景事件获得的粉丝 +50%（向上取整）。',
    cost: '每场战斗胜利获得的星屑 -25%（向下取整）。',
    text: '「比起广告，我更相信看过演出的人说出的那句话。」',
    tier: 'rookie',
    affinity: 'white',
  },
  {
    id: 'plan_indie_label',
    name: '地下厂牌',
    icon: '☽',
    gain: '事务所「删牌」与「精进」的费用减半（向下取整）。',
    cost: '最大气场 -1000（上限与当前气场同步降低）。',
    text: '没有大公司的预算，就把每一张牌磨到最锋利。',
    tier: 'trouper',
    affinity: 'white',
  },
  {
    id: 'plan_variety',
    name: '综艺曝光',
    icon: '☀',
    gain: '每场战斗开始时额外抽 1 张牌（起手 +1）。',
    cost: '敌方声势 +10%。',
    text: '综艺带来了人气，也把更强大的对手引到了台前。',
    tier: 'star',
    affinity: 'white',
  },
  // ── 通用 · 参考市面肉鸽补充（5 个） ──
  {
    id: 'plan_fast_start',
    name: '速攻开场',
    icon: '»',
    gain: '每场战斗第 1 回合，可额外进行 1 次常规登场。',
    cost: '休整时「休息」的回复量从 30% 降为 15%。',
    text: '开场就连发两首，把观众的情绪一口气推到最高点。',
    tier: 'rookie',
    affinity: 'white',
  },
  {
    id: 'plan_hype',
    name: '饥饿营销',
    icon: '◐',
    gain: '每场战斗胜利获得的星屑 +40%。',
    cost: '外景事件获得的粉丝 -50%。',
    text: '越难抢到的票，越有人愿意在门口多等一夜。',
    tier: 'rookie',
    affinity: 'white',
  },
  {
    id: 'plan_frugal',
    name: '精算经营',
    icon: '▣',
    gain: '事务所所有商品与服务价格 -20%（向下取整）。',
    cost: '每场战斗胜利获得的星屑 -20%。',
    text: '每一枚星屑都记在账本上，连手续费也不放过。',
    tier: 'trouper',
    affinity: 'white',
  },
  {
    id: 'plan_home_field',
    name: '主场优势',
    icon: '⌂',
    gain: '每场战斗第 1 回合，己方全体角色获得 +300/+300。',
    cost: '敌方声势 +8%。',
    text: '熟悉的灯光、熟悉的应援色——这里就是我们的主场。',
    tier: 'star',
    affinity: 'white',
  },
  {
    id: 'plan_hotblood',
    name: '热血舞台',
    icon: '♥',
    gain: '气场不高于上限的 50% 时，己方全体角色舞台能力 +500。',
    cost: '最大气场 -1000（上限与当前气场同步降低）。',
    text: '越是被逼到墙角，越要唱出让全场起立的那个高音。',
    tier: 'trouper',
    affinity: 'white',
  },
];

export const PLAN_MAP: Record<string, TourPlanDef> = Object.fromEntries(PLANS.map((p) => [p.id, p]));

// ───────────────────────── 外景事件（10 个） ─────────────────────────

export const EVENTS: TourEventDef[] = [
  {
    id: 'event_street_live',
    title: '街头路演',
    icon: '♪',
    tier: 'trainee',
    text: '巡演巴士在商店街抛锚，热情的街坊围了上来——干脆就地来一场？',
    options: [
      {
        outcome: {
          label: '全力唱一首 · 声乐 +2 · 粉丝 +10',
          text: '一曲唱罢，围观的人越来越多，有人当场记下了你的名字。',
          stats: { vo: 2 },
          fans: 10,
        },
      },
      {
        outcome: {
          label: '发传单 · 星屑 +25',
          text: '传单发完了，还顺手卖出了几件周边。',
          stardust: 25,
        },
      },
      {
        outcome: {
          label: '赶路 · 回复 600 点气场',
          text: '趁天黑前赶到下一站，好好养精蓄锐。',
          aura: 600,
        },
      },
    ],
  },
  {
    id: 'event_night_practice',
    title: '深夜加练',
    icon: '☽',
    tier: 'trainee',
    text: '排练室的灯还亮着。是再抠一遍细节，还是早点休息？',
    options: [
      {
        outcome: {
          label: '加练 · 任选一项属性 +3 · 气场 -500',
          text: '一个人练到深夜，某些东西悄悄进步了。',
          chooseStat: 3,
          aura: -500,
        },
      },
      {
        outcome: {
          label: '早点睡 · 回复 1000 点气场',
          text: '一夜好眠，嗓子状态回来了。',
          aura: 1000,
        },
      },
    ],
  },
  {
    id: 'event_sponsor',
    title: '赞助商来访',
    icon: '✉',
    tier: 'trainee',
    text: '一位西装革履的赞助商递来名片：「我们可以谈谈合作。」',
    options: [
      {
        outcome: {
          label: '接受赞助 · 随机演出道具 ×1 · 牌组永久加入 1 张「怯场」',
          text: '一笔赞助到账，还送来了一件演出道具——附带一份苛刻的「宣传义务」。',
          randomItem: true,
          permanentAccident: 1,
        },
      },
      {
        outcome: {
          label: '婉拒 · 星屑 +20',
          text: '礼貌地谢绝了，对方留下了一点车马费。',
          stardust: 20,
        },
      },
      {
        outcome: {
          label: '协商 · 粉丝 +15 · 星屑 +10',
          text: '谈成了一个双方都能接受的小合作。',
          fans: 15,
          stardust: 10,
        },
      },
    ],
  },
  {
    id: 'event_handshake',
    title: '粉丝握手会',
    icon: '♡',
    tier: 'trainee',
    text: '事务所临时安排了一场粉丝见面活动，行程表上只剩半天。',
    options: [
      {
        outcome: {
          label: '全员参加 · 粉丝 +25 · 气场 -400',
          text: '握到手都酸了，但看到粉丝的笑脸，一切都值了。',
          fans: 25,
          aura: -400,
        },
      },
      {
        outcome: {
          label: '只签专辑 · 星屑 +20',
          text: '签售环节顺利卖出了一批专辑。',
          stardust: 20,
        },
      },
      {
        outcome: {
          label: '抽空彩排 · 任选一项属性 +1',
          text: '把时间留给了排练。',
          chooseStat: 1,
        },
      },
    ],
  },
  {
    id: 'event_radio',
    title: '电台夜话',
    icon: '♫',
    tier: 'trainee',
    text: '深夜电台邀请你聊聊这一路巡演的故事。',
    options: [
      {
        outcome: {
          label: '敞开心扉 · 表现 +2 · 回复 500 点气场',
          text: '深夜电波里，你讲了巡演一路走来的心情，听众的留言让你心里暖暖的。',
          stats: { vi: 2 },
          aura: 500,
        },
      },
      {
        outcome: {
          label: '宣传巡演 · 粉丝 +15',
          text: '节目播出后，巡演的关注度涨了一截。',
          fans: 15,
        },
      },
      {
        outcome: {
          label: '点歌放松 · 星屑 +15',
          text: '在直播间听到了久违的点歌环节，收到了一笔小赞助。',
          stardust: 15,
        },
      },
    ],
  },
  {
    id: 'event_gear_trouble',
    title: '器材故障',
    icon: '⚙',
    tier: 'trainee',
    text: '开场前两小时，调音台突然冒出了一缕青烟。',
    options: [
      {
        outcome: {
          label: '亲手修理 · 舞蹈 +2',
          text: '对着说明书鼓捣了一下午，居然真的修好了。',
          stats: { da: 2 },
        },
      },
      {
        outcome: {
          label: '临时租借 · 星屑 -15 · 随机加入 1 张已解锁卡牌',
          text: '花了一笔星屑租来备用设备，还意外结识了一位乐手，收到一张卡片。',
          stardust: -15,
          randomCard: true,
        },
      },
      {
        outcome: {
          label: '将就一下 · 气场 -300 · 星屑 +20',
          text: '凑合着完成了今天的演出，还收到了一点临时补助。',
          aura: -300,
          stardust: 20,
        },
      },
    ],
  },
  {
    id: 'event_rookie_welcome',
    title: '新人欢迎会',
    icon: '✦',
    tier: 'rookie',
    text: '当地的演出同行办了一场小型欢迎会，邀请你一起参加。',
    options: [
      {
        outcome: {
          label: '主动上台 · 粉丝 +30 · 表现 +1',
          text: '欢迎会上临时上台唱了一首，气氛瞬间点燃。',
          fans: 30,
          stats: { vi: 1 },
        },
      },
      {
        outcome: {
          label: '帮忙筹备 · 星屑 +25 · 舞蹈 +1',
          text: '从布置会场到搬运器材，忙碌却充实。',
          stardust: 25,
          stats: { da: 1 },
        },
      },
      {
        outcome: {
          label: '交换联系方式 · 随机加入 1 张已解锁卡牌',
          text: '和一位前辈交换了联系方式，对方回赠了一张卡片。',
          randomCard: true,
        },
      },
    ],
  },
  {
    id: 'event_festival_soundcheck',
    title: '音乐节试音',
    icon: '☀',
    tier: 'trouper',
    text: '音乐节主舞台空无一人，正好可以上去试一遍音。',
    options: [
      {
        outcome: {
          label: '全开麦 · 表现 +3 · 气场 -500',
          text: '对着满场空座椅全开麦唱了一遍，嗓子有些累，但状态前所未有的好。',
          stats: { vi: 3 },
          aura: -500,
        },
      },
      {
        outcome: {
          label: '稳中求胜 · 舞蹈 +2 · 粉丝 +15',
          text: '按部就班地完成了试音，还和场地方聊了几句。',
          stats: { da: 2 },
          fans: 15,
        },
      },
      {
        outcome: {
          label: '即兴加词 · 星屑 +30',
          text: '临时改动的一段歌词被路过的记者拍了下来，获得了额外收入。',
          stardust: 30,
        },
      },
    ],
  },
  {
    id: 'event_veteran_producer',
    title: '老牌企划人',
    icon: '◎',
    tier: 'trouper',
    text: '后台角落里，一位做过无数场演唱会的企划人正打量着你。',
    options: [
      {
        outcome: {
          label: '虚心请教 · 表现 +2 · 星屑 +15',
          text: '前辈的几句点拨让你受益匪浅，临走还塞给你一个红包。',
          stats: { vi: 2 },
          stardust: 15,
        },
      },
      {
        outcome: {
          label: '请他喝咖啡 · 星屑 -20 · 粉丝 +30',
          text: '咖啡还没喝完，前辈就把你的巡演推荐给了不少人。',
          stardust: -20,
          fans: 30,
        },
      },
      {
        outcome: {
          label: '畅谈梦想 · 随机获得 1 杯特调',
          text: '聊到最后，前辈把自己珍藏的特调分了你一杯。',
          randomDrink: true,
        },
      },
    ],
  },
  {
    id: 'event_anniversary_eve',
    title: '周年祭前夕',
    icon: '♛',
    tier: 'star',
    text: '周年祭前夜，整座剧场都在为明天的演出做最后的准备。',
    options: [
      {
        outcome: {
          label: '全力冲刺 · 声乐 / 舞蹈 / 表现各 +1 · 气场 -500',
          text: '在周年祭前夜把最后一点力气也榨了出来。',
          stats: { vo: 1, da: 1, vi: 1 },
          aura: -500,
        },
      },
      {
        outcome: {
          label: '保存体力 · 回复 1500 点气场',
          text: '早早休息，为明天养足精神。',
          aura: 1500,
        },
      },
      {
        outcome: {
          label: '接受专访 · 粉丝 +40 · 随机获得 1 杯特调',
          text: '一篇专访让周年祭的关注度达到了顶点，还收到了后台送来的特调。',
          fans: 40,
          randomDrink: true,
        },
      },
    ],
  },
];

export const EVENT_MAP: Record<string, TourEventDef> = Object.fromEntries(EVENTS.map((e) => [e.id, e]));

// ───────────────────────── 巡演档案（5 档） ─────────────────────────

export interface ArchiveTierDef {
  id: ArchiveTierId;
  name: string;
  en: string;
  condition: string;
  addSR: string[];
  addPlans: string[];
  addItems: string[];
  addEvents: string[];
  maxDifficulty: number;
  honors?: string[];
  stories?: { heroId: string; title: string; text: string }[];
}

export const ARCHIVE_TIERS: ArchiveTierDef[] = [
  {
    id: 'trainee',
    name: '见习',
    en: 'TRAINEE',
    condition: '默认档案',
    addSR: [],
    addPlans: ['plan_strength', 'plan_traffic', 'plan_steady'],
    addItems: [
      'item_heart_bento',
      'item_stick_box',
      'item_tuner',
      'item_backstage_notes',
      'item_lucky_clip',
      'item_support_towel',
      'item_meal_pack',
      'item_red_flower',
      'item_dreamcatcher',
      'item_thermos',
      'item_colored_balls',
      'item_whistle',
    ],
    addEvents: [
      'event_street_live',
      'event_night_practice',
      'event_sponsor',
      'event_handshake',
      'event_radio',
      'event_gear_trouble',
    ],
    maxDifficulty: 0,
  },
  {
    id: 'rookie',
    name: '新人',
    en: 'ROOKIE',
    condition: '首次击败第 1 幕 Boss',
    addSR: ['akari_heart_stage', 'nagisa_cook', 'nagisa_turn_light', 'ritsu_opening_dance', 'mio_tuning_fork', 'mio_moon_shadow', 'yoru_curtain_call', 'rinne_swift_thunder', 'rinne_homecoming', 'neutral_clear_tea', 'neutral_after_school', 'neutral_shopping_street', 'neutral_camp_breakfast', 'neutral_care', 'akane_hype_peak', 'neutral_lighting_director', 'neutral_chief_director', 'neutral_old_port_depot', 'neutral_stage_foreman', 'neutral_retire_order', 'yellow_overdrive_queen', 'neutral_grant_clearflow', 'yellow_sr_sac_heal'],
    addPlans: ['plan_word_of_mouth', 'plan_fast_start', 'plan_hype'],
    addItems: ['item_tour_bus', 'item_noise_earphone', 'item_video_tape', 'item_snow_brooch', 'item_energy_bar', 'item_first_aid', 'item_hourglass'],
    addEvents: ['event_rookie_welcome'],
    maxDifficulty: 0,
  },
  {
    id: 'trouper',
    name: '巡演者',
    en: 'TROUPER',
    condition: '首次通关 0 级巡演（击败第 3 幕 Boss）',
    addSR: ['akari_first_live', 'nagisa_moonlit_pool', 'yellow_encore_beat', 'ritsu_center_stage', 'mio_etude', 'mio_sunset_longing', 'mio_deep_sea_palace', 'rinne_electro_beat', 'neutral_wake_up', 'neutral_agency_leisure', 'neutral_sea_fog', 'neutral_current_ionize', 'akane_midnight_overtime', 'neutral_song_request', 'neutral_composer_kanade', 'blue_arcane_burst', 'yellow_sr_sac_def', 'neutral_destroy_min_atk'],
    addPlans: ['plan_indie_label', 'plan_frugal', 'plan_hotblood'],
    addItems: ['item_metronome', 'item_route_pass', 'item_snow_music_box', 'item_low_sigil', 'item_membership', 'item_vending'],
    addEvents: ['event_festival_soundcheck', 'event_veteran_producer'],
    maxDifficulty: 2,
  },
  {
    id: 'star',
    name: '明星',
    en: 'STAR',
    condition: '使用 2 位不同 Center 通关 0 级巡演',
    addSR: ['red_center_sayo', 'nagisa_thanks_day', 'nagisa_underwater_stage', 'purple_finale_witch', 'yellow_flash_live', 'kihou_quiet_night', 'kihou_fading_curtain', 'kihou_i_gaze', 'kihou_sakura_path', 'kihou_person_in_rain', 'rinne_storm_thunder', 'rinne_thunder_echo', 'rinne_dream_stage', 'mio_lake_fairy', 'mio_stage_tide', 'mio_true_curtain', 'neutral_study_practice', 'neutral_mist_arc', 'neutral_hazy_heartbeat', 'neutral_mood_barometer', 'neutral_dawn_fog_moon_rain', 'akane_memory_moonlight', 'akane_opening_curtain', 'akane_perfect_finale', 'neutral_tide_rhythm', 'neutral_star_legend_ling', 'neutral_star_chorus', 'neutral_tv_tower', 'neutral_star_grand_theater', 'neutral_star_conductor', 'red_maestro_rio', 'purple_revive_encore', 'mio_desire', 'akane_old_tales_sea', 'mio_trial_song', 'neutral_destroy_max_atk', 'purple_mystery_duel_stage'],
    addPlans: ['plan_variety', 'plan_home_field'],
    addItems: ['item_starlight_pin', 'item_fan_letter', 'item_practice_gear', 'item_encore_ticket'],
    addEvents: ['event_anniversary_eve'],
    maxDifficulty: 4,
  },
  {
    id: 'legend',
    name: '传说',
    en: 'LEGEND',
    condition: '使用 4 位不同 Center 通关 0 级巡演，或通关巡演等级 3',
    addSR: [],
    addPlans: [],
    addItems: [],
    addEvents: [],
    maxDifficulty: 5,
    honors: ['荣誉徽章 · 巡演传说', '纪念卡套 · 星见剧场'],
    stories: [
      {
        heroId: 'hero_nagisa',
        title: '和泉渚 · 把每一份心意都热腾腾地端上来',
        text: '巡演最后一站的后台，她照例支起了小锅。热汤的雾气漫过化妆镜，也漫过每一张写满感谢的便签。「我啊，是因为被很多人帮过，才站到这里来的。」她给每个工作人员都盛了一碗，最后一个才轮到自己——汤还热着，舞台的灯也还亮着。',
      },
      {
        heroId: 'hero_rinne',
        title: '天隙凛音 · 雷声停下之后，灯还亮着',
        text: '巡演最后一站的暴雨在安可前停了。她没有急着谢幕，只是站在舞台中央，听远处的雷声一层层退去。「原来安静下来的时候，大家的心跳也像节拍器一样整齐。」她抬手比了个收声的手势，台下最后一排的应援灯跟着她一起亮到了最后。',
      },
      {
        heroId: 'hero_mio',
        title: '月城澪 · 月光落进湖里的声音',
        text: '巡演最后一站的夜里，她独自坐在后台的化妆镜前，轻轻哼着那出未完成的戏里的旋律。「舞台不会等人，但这一次，我想演一个属于自己的故事。」她把那张泛黄的票根夹进剧本，合上灯，走向亮着追光的舞台。',
      },
      {
        heroId: 'hero_kihou',
        title: '神宫寺其方 · 雾散之后，灯还亮着',
        text: '巡演最后一站的夜里起了薄雾。她站在空舞台中央，把最后一盏灯调暗又调亮。「雾会记住每一个认真唱过的人。」她轻轻合上幕布，像把一场梦妥帖地收进口袋。',
      },
    ],
  },
];

export const TIER_ORDER: ArchiveTierId[] = ['trainee', 'rookie', 'trouper', 'star', 'legend'];

export const TIER_MAP: Record<ArchiveTierId, ArchiveTierDef> = Object.fromEntries(
  ARCHIVE_TIERS.map((t) => [t.id, t]),
) as Record<ArchiveTierId, ArchiveTierDef>;

// ───────────────────────── 难度、评级、结算 ─────────────────────────

export interface DifficultyLevel {
  level: number;
  name: string;
  desc: string;
}

export const DIFFICULTY_LEVELS: DifficultyLevel[] = [
  { level: 0, name: '标准巡演', desc: '没有额外修正。' },
  { level: 1, name: '声势加压', desc: '1 级效果：敌人声势 +10%。' },
  { level: 2, name: '紧缩预算', desc: '累加：星屑获取 -20%。' },
  { level: 3, name: '精简曲目', desc: '累加：卡牌奖励由三选一变为二选一。' },
  { level: 4, name: '严酷日程', desc: '累加：休整回复量降为 20%。' },
  { level: 5, name: '传说舞台', desc: '累加：Boss 额外强化（压力 +500 / 额外事故牌）。' },
];

export interface DifficultyMods {
  /** 敌人声势倍率（1 级起） */
  momentumMult: number;
  /** 战斗星屑倍率（2 级起 0.8） */
  stardustMult: number;
  /** 卡牌奖励二选一（3 级起） */
  twoChoiceReward: boolean;
  /** 休整回复上限 20%（4 级起） */
  restCap20: boolean;
  /** Boss 强化（5 级） */
  bossEnhanced: boolean;
}

export function difficultyMods(difficulty: number): DifficultyMods {
  const d = Math.max(0, Math.min(5, Math.floor(difficulty)));
  return {
    momentumMult: d >= 1 ? 1.1 : 1,
    stardustMult: d >= 2 ? 0.8 : 1,
    twoChoiceReward: d >= 3,
    restCap20: d >= 4,
    bossEnhanced: d >= 5,
  };
}

export const RATING_THRESHOLDS: { rating: TourRating; min: number; label: string }[] = [
  { rating: 'S', min: 950, label: '传说的舞台' },
  { rating: 'A', min: 750, label: '座无虚席' },
  { rating: 'B', min: 550, label: '满堂喝彩' },
  { rating: 'C', min: 0, label: '顺利谢幕' },
];

export function computeRating(score: number): TourRating {
  if (score >= 950) return 'S';
  if (score >= 750) return 'A';
  if (score >= 550) return 'B';
  return 'C';
}

export function ratingLabel(rating: TourRating): string {
  return RATING_THRESHOLDS.find((r) => r.rating === rating)?.label ?? '';
}

/** 终场评分：粉丝 + 三属性之和 × 30 + ⌊剩余气场 ÷ 100⌋ × 2 */
export function evaluateRunResult(run: TourRunState, result: RunResultKind): TourRunResult {
  const fansTerm = run.fans;
  const statsTerm = (run.stats.vo + run.stats.da + run.stats.vi) * 30;
  const auraTerm = Math.floor(run.aura / 100) * 2;
  const score = fansTerm + statsTerm + auraTerm;
  const bossesDefeated: number[] = [];
  for (let a = 1; a < run.act; a += 1) bossesDefeated.push(a);
  if (result === 'clear') bossesDefeated.push(3);
  return {
    result,
    rating: computeRating(score),
    score,
    fansTerm,
    statsTerm,
    auraTerm,
    bossesDefeated,
  };
}

/** 给测试与地图展示用：幕信息辅助 */
export function actOfMap(map: TourActMap): ActMeta {
  return actMeta(map.act);
}
