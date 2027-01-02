import type { CardView, Keyword } from './types';

/** 词条生效模式：duel = 共演面，tour = 巡演面 */
export type GlossaryMode = 'duel' | 'tour';

export interface GlossaryEntry {
  id: string;
  label: string;
  /** 共演 / 通用描述 */
  desc: string;
  /** 巡演面覆写描述（未填则沿用 desc） */
  tourDesc?: string;
  modes: GlossaryMode[];
}

/** 版本特有称呼：原创版使用「喝彩标记 / 高扬」 */
export const TERM_LABELS = {
  marks: '喝彩标记',
  mood: '高扬',
} as const;

/** 关键词枚举 → 中文显示名（与 data.ts 的 KEYWORD_LABEL 保持一致） */
export const KEYWORD_TEXT: Record<Keyword, string> = {
  spotlight: '聚光',
  haste: '速演',
  pierce: '破防',
  charm: '迷人',
  flash: '快闪',
  clearflow: '清透',
};

/**
 * 全部规则词条（规则速览与卡牌详情共用，避免多处描述不同步）。
 * 顺带修正 / 补全：快闪、持续 N、KEY 主役、交接、谢幕、标记、高扬、破防（状态）、虚弱、事故牌等。
 */
export const GLOSSARY: GlossaryEntry[] = [
  {
    id: 'spotlight',
    label: '聚光',
    modes: ['duel', 'tour'],
    desc: '对手场上存在带「聚光」的角色时：不能直接攻击对方英雄，且攻击角色时必须优先选择带「聚光」的角色。',
    tourDesc: '敌方迎击时，带「聚光」的角色必须优先被选为迎击角色（多段压力要分别选择，同一角色可连续迎击）。',
  },
  {
    id: 'haste',
    label: '速演',
    modes: ['duel', 'tour'],
    desc: '登场当回合不受「休止」影响，可立即攻击或切换表示形式；但登场当回合只能攻击敌方角色或切换表示形式，不能直接攻击对方英雄。',
    tourDesc: '登场当回合不受「休止」影响，可立即攻击敌方或切换表示形式（巡演没有敌方角色区，不受共演「登场当回合不能直接攻击英雄」的限制）。',
  },
  {
    id: 'charm',
    label: '迷人',
    modes: ['duel', 'tour'],
    desc: '此角色攻击造成的伤害实际扣到对方气场上后，己方英雄回复等量气场（直接攻击与破防伤害均触发，回复不超过上限）。',
    tourDesc: '此角色攻击造成的伤害实际扣到敌方声势上后，为己方回复等量气场（回复不超过上限）。',
  },
  {
    id: 'flash',
    label: '快闪',
    modes: ['duel', 'tour'],
    desc: '带此关键词的角色在「登场的下个我方回合结束时」或「攻击一次后」离场（非破坏，不触发谢幕）：攻击后离场在攻击结算完毕后立即处理；回合结束时离场晚于回合结束效果。Token 直接消失；说明中写明混洗回卡组的角色按其说明处理，其他角色卡送入后台。',
    tourDesc: '带此关键词的角色在「登场的下个我方回合结束时」或「攻击一次后」离场（非破坏，不触发谢幕 / 后台笔记）：处理时点同共演；Token 直接消失，写明混洗回卡组的角色按其说明处理，其他角色卡送入后台。',
  },
  {
    id: 'pierce',
    label: '破防',
    modes: ['duel'],
    desc: '攻击被守备表示的角色挡下、且自身舞台能力高于其舞台经验时，将超出的差值作为战斗伤害给予对方英雄（目标仍被破坏）。注意与巡演状态「破防」区分。',
  },
  {
    id: 'critical',
    label: '垂危',
    modes: ['duel', 'tour'],
    desc: '条件触发词：己方气场不足上限的一半（当前气场 ＜ 上限的一半）时，带有「垂危：」标记的后续效果才会触发 / 生效。在效果结算到「垂危：」条款时检查当时的气场（先结算同一效果中的支付、扣除等前后续操作）。',
  },
  {
    id: 'activate',
    label: '发动',
    modes: ['duel', 'tour'],
    desc: '主动效果关键词：带有「发动：」的角色、节目法术或场地法术在场上时，每个你的回合可以主动发动 1 次其后续效果（每张卡各自每回合 1 次，到你的下个回合开始时重置）。',
  },
  {
    id: 'discover',
    label: '发现',
    modes: ['duel', 'tour'],
    desc: '从指定牌池中随机展示 3 张不同的卡牌，选择 1 张加入手牌（牌池不足 3 张时展示全部）。发现生成的卡牌不取自卡组，也不消耗卡组中的卡牌。',
    tourDesc: '从指定牌池中随机展示 3 张不同的卡牌，选择 1 张加入手牌（牌池不足 3 张时展示全部；以基础版生成，不取自牌库）。',
  },
  {
    id: 'tideCounter',
    label: '潮汐指示物',
    modes: ['duel', 'tour'],
    desc: '节目法术上的指示物：每点潮汐指示物在持有者回合开始时为其恢复 100 点气场（不超过气场上限）；节目法术离场时其上的潮汐指示物一并消失。',
  },
  {
    id: 'relay',
    label: '交接 N',
    modes: ['duel', 'tour'],
    desc: '登场条件关键词：登场时将 N 个其他己方角色送入后台（非破坏，不触发谢幕），否则不能登场。交接登场计入每回合 1 次常规登场。',
  },
  {
    id: 'death',
    label: '谢幕',
    modes: ['duel', 'tour'],
    desc: '触发词：拥有「谢幕：」效果的角色被战斗破坏或因卡牌效果被破坏时触发。因交接、送入后台、快闪离场等非破坏方式离场不触发。',
  },
  {
    id: 'duration',
    label: '持续 N',
    modes: ['duel', 'tour'],
    desc: '法术关键词（节目 / 场地）：己方回合开始时计数 -1；计数归零后，在该回合结束阶段结束后破坏（共演进入后台，巡演进入弃牌堆）。',
  },
  {
    id: 'dormant',
    label: '休眠 N',
    modes: ['duel', 'tour'],
    desc: '关键词（带有「发动」效果的角色 / 节目 / 场地）：发动效果执行后进入休眠，接下来 N 个己方回合不能再次发动「发动」效果；经过 N 个己方回合后自动恢复，无需额外行动。没有「休眠 N / 休眠 X」的发动卡每回合可发动 1 次。「休眠 X」不固定回合数，而是在回合结束时按本回合实际使用的额外登场次数获得等量休眠回合（未额外登场则不进入休眠）。',
  },
  {
    id: 'key',
    label: 'KEY 主役',
    modes: ['duel', 'tour'],
    desc: '构筑词条：同名 KEY 卡在卡组中最多投入 1 张；通常为卡组的核心主役牌。',
  },
  {
    id: 'oncePerTurn',
    label: '每回合 1 次',
    modes: ['duel', 'tour'],
    desc: '限制词条：该效果在每个你的回合中只能触发 / 使用 1 次（按来源分别计数），到你的下个回合开始时重置。',
  },
  {
    id: 'marks',
    label: TERM_LABELS.marks,
    modes: ['duel', 'tour'],
    desc: '角色身上的标记：每枚使该角色舞台能力 +500，每名角色默认最多 3 枚（「水下舞台-和泉渚」最多 5 枚），永久有效（不会随回合结束清除）。',
  },
  {
    id: 'clearflow',
    label: '清透',
    modes: ['duel', 'tour'],
    desc: '关键词：带有「清透」的角色攻击并破坏守备表示的角色时，使对方减少等同于「该攻击者舞台能力 − 被攻击角色舞台经验」差值的战斗伤害（差值 ≤0 时不扣减）。',
    tourDesc: '关键词（共演战斗机制）：共演面中，带「清透」的角色攻击并破坏守备表示角色时，以双方差值对对方造成战斗伤害；巡演面按该卡独立巡演面效果结算。',
  },
  {
    id: 'cheerCounter',
    label: '喝彩指示物',
    modes: ['duel', 'tour'],
    desc: '节目法术上的指示物：每个喝彩指示物为己方场上所有角色提供 +100 舞台能力与 +100 舞台经验；节目法术离场时其上的喝彩指示物一并消失。',
    tourDesc: '节目法术上的指示物：每个喝彩指示物为己方场上所有角色提供 +100 舞台能力与 +100 舞台经验（含 Token；「月下潭-和泉渚」受到的增益翻倍）；节目法术离场时一并消失。',
  },
  {
    id: 'mood',
    label: TERM_LABELS.mood,
    modes: ['tour'],
    desc: `巡演状态：每层使你的伤害、气场回复、牌面写明的舞台能力 / 舞台经验数值增减 +50%，上限 3 层；你的回合结束时清空（不影响${TERM_LABELS.marks}与属性常驻加成）。`,
  },
  {
    id: 'break',
    label: '破防',
    modes: ['tour'],
    desc: '巡演状态：敌方受到的伤害 +50%，敌方回合结束时 -1 层。注意与共演预留关键词「破防」同名但机制不同。',
  },
  {
    id: 'weak',
    label: '虚弱',
    modes: ['tour'],
    desc: '巡演状态：敌方「压力」伤害 -25%，敌方回合结束时 -1 层。',
  },
  {
    id: 'accident',
    label: '事故牌',
    modes: ['tour'],
    desc: '巡演专属状态牌：不可打出、占 1 个手牌位；部分事故牌在回合结束时给予惩罚；战斗结束时自动清除（被事件永久加入牌组的除外）。',
  },
];

export const GLOSSARY_MAP: Record<string, GlossaryEntry> = Object.fromEntries(
  GLOSSARY.map((e) => [e.id, e]),
);

/** 关键词「垂危」：己方气场不足上限的一半时成立（共演 / 巡演通用） */
export function isCriticalAura(aura: number, maxAura: number): boolean {
  return aura < maxAura / 2;
}

export function glossaryForMode(mode: GlossaryMode): GlossaryEntry[] {
  return GLOSSARY.filter((e) => e.modes.includes(mode));
}

export function glossaryDesc(entry: GlossaryEntry, face?: 'duel' | 'tour'): string {
  return face === 'tour' && entry.tourDesc ? entry.tourDesc : entry.desc;
}

/**
 * 根据卡牌视图自动识别应展示的词条解释：
 * - 结构化字段：keywords、relay、duration、isKey、accident（或 type === 'accident'）
 * - 卡面文本：谢幕、交接、持续、每回合 1 次、喝彩标记、聚光 / 速演 / 迷人 / 快闪、事故牌，
 *   以及巡演面文本中的 高扬 / 破防 / 虚弱。
 * 返回顺序与 GLOSSARY 顺序一致，避免详情里词条乱序。
 */
export function glossaryForView(view: CardView): GlossaryEntry[] {
  const face: GlossaryMode = view.face === 'tour' ? 'tour' : 'duel';
  const ids = new Set<string>();
  const text = view.text ?? '';
  const keywords = view.keywords ?? [];

  for (const kw of keywords) ids.add(kw);
  if (view.isKey) ids.add('key');
  if (view.activate || text.includes('发动')) ids.add('activate');
  if (text.includes('垂危')) ids.add('critical');
  if (text.includes('发现')) ids.add('discover');
  if (text.includes('潮汐指示物')) ids.add('tideCounter');
  if (view.accident || view.type === 'accident') ids.add('accident');
  if (view.relay || text.includes('交接')) ids.add('relay');
  if (text.includes('谢幕')) ids.add('death');
  if (view.duration !== undefined || text.includes('持续')) ids.add('duration');
  if (view.dormant !== undefined || view.dormantX || text.includes('休眠')) ids.add('dormant');
  if (text.includes('每回合 1 次') || text.includes('每回合1次')) ids.add('oncePerTurn');
  if (text.includes(TERM_LABELS.marks)) ids.add('marks');
  if (text.includes('喝彩指示物')) ids.add('cheerCounter');
  if (text.includes('清透')) ids.add('clearflow');
  for (const kw of ['spotlight', 'haste', 'charm', 'flash'] as const) {
    if (text.includes(KEYWORD_TEXT[kw])) ids.add(kw);
  }
  if (face === 'tour') {
    if (text.includes(TERM_LABELS.mood)) ids.add('mood');
    if (text.includes('虚弱')) ids.add('weak');
    if (text.includes('破防')) ids.add('break');
  }

  return GLOSSARY.filter((e) => e.modes.includes(face) && ids.has(e.id));
}
