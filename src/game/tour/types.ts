/**
 * 巡演模式（TOUR STAGE）类型定义。
 * 与共演完全隔离：共演 types.ts / data.ts / engine.ts 的规则与状态不受影响。
 * 规则依据：巡演模式策划案_v1.1.md。
 */
import type {
  CardScope,
  CardType,
  Color,
  Keyword,
  LogEntry,
  PerfType,
  Position,
  Rarity,
} from '../types';

export type { PerfType };

// ───────────────────────── 巡演面（一卡两面） ─────────────────────────

export type TourTrigger =
  | 'play' // 角色登场 / 即兴法术结算
  | 'turnStart' // 你的回合开始时
  | 'endTurn' // 你的回合结束时
  | 'death' // 谢幕
  | 'attack' // 此卡攻击时（仅攻击者自身）
  | 'defenseEnter' // 友方角色以守备表示登场时
  | 'markTwo' // 给角色放置喝彩标记并因此达到 2 枚时
  | 'relay' // 以交接登场角色时
  | 'hasteAttack' // 速演角色攻击时
  | 'activate'; // 词条「发动」：在场上时每回合可主动发动 1 次的效果

export type TourCond =
  | { k: 'defenseCountAtLeast'; n: number }
  | { k: 'allyCountAtLeast'; n: number }
  | { k: 'spotlightCountAtLeast'; n: number }
  | { k: 'anyAllyMarksAtLeast'; n: number }
  | { k: 'otherDefenseExists' }
  | { k: 'otherAttacked' }
  | { k: 'anyAttackedThisTurn' }
  | { k: 'notSummonedThisTurn' }
  | { k: 'summonedThisTurn' }
  | { k: 'backstageAtLeast'; n: number }
  | { k: 'selfDefense' }
  /** 关键词「垂危」：己方气场不足上限的一半 */
  | { k: 'critical' }
  | { k: 'negate'; cond: TourCond };

export type AllyAction =
  | { k: 'mark'; n: number }
  | { k: 'buffAtk'; n: number; duration: 'turn' | 'battle' }
  | { k: 'buffDef'; n: number; duration: 'turn' | 'battle' }
  | { k: 'buffBoth'; n: number; duration: 'turn' | 'battle' }
  | { k: 'extraAttack'; n: number; bonusAtk?: number; hasteBonus?: number }
  | { k: 'tokenCopy' }
  | { k: 'sendToBackstage' }
  /** 「课无忧」：未休止则休止并 +atk/+def；原本已休止则改为 +restAtk/+restDef */
  | { k: 'restBuff'; atk: number; def: number; restAtk: number; restDef: number }
  /** 「不想起床」：休止并 +buff/+buff，从卡组随机将 1 张同色角色卡加入手牌并 +buff/+buff */
  | { k: 'wakeUpRest'; buff: number }
  /** 「请用清茶」：赋予速演并永久 +atk 舞台能力 */
  | { k: 'teaHaste'; atk: number }
  /** 「雾间电弧」：送入后台后选择 1 项效果（携带替补的属性加成） */
  | { k: 'arcBounce'; tokenBonus: number }
  /** 「报恩的回礼」：摘除 1 枚喝彩标记后选择回复 500 气场或抽 1 张牌 */
  | { k: 'nagisaSkill' }
  /** 「呵护」：使 1 个未休止的友方角色休止（升级面可附带 buff 永久加成），再从卡组检索 1 张同色法术卡 */
  | { k: 'careRest'; buff?: number }
  /** 「海雾」：退场 1 个友方角色 */
  | { k: 'seaFogRetire'; programUid?: string }
  /** 「洋流电离」：休止 1 个友方角色 */
  | { k: 'ionizeRest'; programUid?: string };

export type TourOp =
  | { k: 'draw'; n: number }
  | { k: 'heal'; n: number }
  | { k: 'lose'; n: number }
  | { k: 'damage'; n: number }
  | { k: 'mood'; n: number }
  | { k: 'break'; n: number }
  | { k: 'weak'; n: number }
  | { k: 'markSelf'; n?: number }
  | { k: 'markAllOthers'; n?: number }
  | { k: 'buffSelf'; atk?: number; def?: number }
  | { k: 'summonTokens'; token: 'stick' | 'sub'; n: number; atk?: number; def?: number }
  | { k: 'choose'; filter?: 'other' | 'marks2' | 'resting' | 'wakeUpValid' | 'canRest'; action: AllyAction }
  | { k: 'pickTop2'; charMood?: number }
  | { k: 'returnBackstage'; filter: 'character' | 'any' }
  | { k: 'backstageRandomDraw'; n: number }
  /** 「报恩与入职日」等：从卡组检索 1 张名字中带有任一指定关键词的角色卡加入手牌，可再抽 drawAfter 张 */
  | { k: 'searchNameChar'; nameIncludes: string[]; drawAfter?: number }
  /** 「汇流」：从卡组检索 1 张记述有「喝彩标记」或「喝彩指示物」的法术卡加入手牌，可再抽 drawAfter 张 */
  | { k: 'searchCheerSpell'; drawAfter?: number }
  /** 「厨娘-和泉渚」：连续 2 次选择添加喝彩标记或回复气场（可超过上限） */
  | { k: 'cookChoose'; heal: number }
  /** 「回转光流」：选择添加喝彩标记，或摘除喝彩标记为自身添加喝彩指示物 */
  | { k: 'turnLightActivate'; drawOnRemove?: number }
  /** 「温柔的相遇」：选择自己 1 张节目法术放置喝彩指示物，并回复气场（可超过上限） */
  | { k: 'gentleMeeting'; heal: number }
  /** 「映月-和泉渚」：选择自己 1 张节目法术，为其放置 n 枚喝彩指示物，可再抽 drawAfter 张 */
  | { k: 'programCounterChoose'; n?: number; drawAfter?: number }
  /** 「不易的安静夜晚」：检索 1 张紫色角色卡；若为神宫寺其方则对敌方施加 fog 层雾气 */
  | { k: 'searchPurpleCharFog'; fog: number }
  /** 为敌方添加雾气指示物（达到 22 层直接胜利） */
  | { k: 'addFogEnemy'; n: number }
  /** 敌方声势 +n（可超过上限，如烟如炫） */
  | { k: 'enemyMomentumPlus'; n: number }
  /** 「淡出的谢幕」：将所有友方角色送入后台；每送入 1 个，敌方 +1 雾气并回复自身 heal 点气场 */
  | { k: 'fadeCurtain'; heal: number }
  /** 「我望我」：己方气场 + 敌方雾气层数 × per（可超过上限） */
  | { k: 'healPerEnemyFog'; per: number }
  /** 「雾月」：从卡组与后台检索 1 张记述有「雾气指示物」的卡加入手牌 */
  | { k: 'searchFogCard' }
  /** 「暴雨狂雷」：所有不处于休止状态的友方角色进入休止状态（直到自己的下回合开始） */
  | { k: 'restAllUnits' }
  /** 「电子节拍」：抽等同于己方场上休止角色数量的卡，可再额外抽 bonus 张 */
  | { k: 'drawPerResting'; bonus?: number }
  /** 「雷鸣余韵」：检索 1 张黄色角色卡，并按场上休止数 × per 选择赋予其舞台能力或舞台经验加成 */
  | { k: 'searchYellowCharBuff'; per: number }
  /** 「梦中舞台」：使己方场上所有处于休止状态的角色获得 +atk/+def（永久） */
  | { k: 'buffRestingAll'; atk: number; def: number }
  /** 「迅雷疾行」：抽 1 张牌；若为角色卡，使其下次登场获得快闪 / 速演，已有对应关键词则改为气场 +200 */
  | { k: 'swiftThunderDraw' }
  /** 「归家」：创建 1 个拥有指定关键词、攻防等于自身当前数值的替身（守备表示登场） */
  | { k: 'tokenCopyFromSelf'; keywords: Keyword[] }
  /** 「一闪雷鸣」：减少敌方偶像（己方场上休止角色数量 × per）点气场 */
  | { k: 'losePerResting'; per: number }
  /** 「事务所闲情」：从卡组随机将 1 张 unsettled weather 成员角色卡加入手牌并 +defBonus 舞台经验 */
  | { k: 'agencyLeisure'; defBonus: number }
  /** 「学识修行」：选择 1 项效果（回合内 +turnAtk / 随机角色卡 +cardAtk/+cardDef） */
  | { k: 'studyChoose'; turnAtk: number; cardAtk: number; cardDef: number }
  /** 「雾间电弧」：选择 1 个休止友方送入后台，再选创建替补 / 抽法术卡加雾气 */
  | { k: 'arcActivate'; tokenBonus: number }
  /** 回复己方气场（可超过上限，如早餐服务 / 甜点时光） */
  | { k: 'healUncapped'; n: number }
  /** 「放课后」：己方每损失 per 点气场抽 1 张，最多 max 张 */
  | { k: 'drawMissingAura'; per: number; max: number }
  /** 「朦胧的心跳」：减少敌方声势（场上休止角色数 × restPer + 雾气合计 × fogPer） */
  | { k: 'heartbeat'; restPer: number; fogPer: number }
  /** 「飞鸟与游鱼」：连续 2 次选择减少敌方声势或回复己方气场（可超过上限） */
  | { k: 'birdFishChoose'; n: number }
  /** 「商店街采购」：从 3 个选项中选择 2 个（回复气场 heal / 抽 1 / 500/500 替身 Token） */
  | { k: 'shoppingChoose'; heal: number }
  /** 「合宿日的早餐」：依次从卡组 / 后台选择角色卡与法术卡加入手牌 */
  | { k: 'campBreakfast' }
  /** 「心情晴雨表」：抛掷 6 面骰子（1 失去 lose 气场；4 减少 dmg 声势；6 回复 heal 气场） */
  | { k: 'moodBarometer'; lose: number; dmg: number; heal: number }
  /** 「海雾」：选择退场友方角色，随后选择喝彩指示物或雾气 */
  | { k: 'seaFogActivate' }
  /** 「洋流电离」：选择休止友方角色，随后按休止数量选择效果 */
  | { k: 'currentIonizeActivate' }
  /** 「天明雾月雨」：本回合额外增加 n 次角色登场 */
  | { k: 'dawnExtraSummons'; n: number }
  /** 「假期与雨」：选择己方场上 1 张法术卡（节目 / 场地）并破坏 */
  | { k: 'holidayRain' }
  /** 「湖中仙女-月城澪」：发现 1 张任意蓝色法术卡（随机 3 张基础面选择 1 张加入手牌） */
  | { k: 'discoverBlueSpell' }
  /** 「渴求」：从卡组选择 1 张「渴求」以外的即兴法术卡，将 copies 张复制加入手牌（原卡留在卡组） */
  | { k: 'searchInstantCopy'; copies: number; excludeCardId: string }
  /** 「对影邀月-月城澪」：选择 100～600 档位支付等量气场，这张卡舞台能力 / 舞台经验上升该数值 */
  | { k: 'moonShadowPay' }
  /** 「对影邀月-月城澪」垂危：这张卡获得指定关键词 */
  | { k: 'grantKeywordSelf'; keyword: Keyword }
  /** 「深海鱼宫-月城澪」发动：本回合下次使用即兴法术时支付 cost 气场，将其 1 张复制加入手牌 */
  | { k: 'armInstantCopy'; cost: number }
  /** 「舞台潮汐」：为己方场上所有节目法术添加 n 点潮汐指示物 */
  | { k: 'addTideAll'; n: number }
  /** 「月浪-月城澪」登场：支付节目法术数量×100 气场，为己方所有节目法术添加 1 点潮汐指示物 */
  | { k: 'moonWavePlay' }
  /** 「真正的谢幕」：气场支付至 100；每失去 per 点气场随机为节目法术添加潮汐指示物；己方角色获得等量舞台能力 */
  | { k: 'trueCurtain'; per: number }
  /** 「完美谢幕-桐生茜」发动：每有 1000 舞台能力减少敌方 100 声势；每有 500 舞台能力回复己方 100 气场（可超过上限） */
  | { k: 'akaneFinale' };

export interface TourEffect {
  trigger: TourTrigger;
  cond?: TourCond;
  /** 每回合 1 次（按来源与效果序号记忆） */
  oncePerTurn?: boolean;
  ops: TourOp[];
}

export interface TourFaceVariant {
  atk?: number;
  def?: number;
  keywords?: Keyword[];
  text: string;
  effects: TourEffect[];
}

export interface TourCardFace {
  perf: PerfType;
  /** 交接 N（巡演面独立定义；未写则无交接） */
  relay?: number;
  /** 法术关键词「持续 N」：己方回合开始时计数 -1，归零后在该回合结束阶段结束后破坏 */
  duration?: number;
  /** 关键词「休眠 N」：发动后需要休眠 N 个己方回合（冷却）才能再次发动 */
  dormant?: number;
  /** 关键词「休眠 X」：回合结束按本回合额外登场次数获得等量休眠回合 */
  dormantX?: boolean;
  base: TourFaceVariant;
  upgraded: TourFaceVariant;
}

/** 巡演专属牌（基础牌 / 荧光棒卡 / 事故牌）：不计入 64 张收集卡池，也没有共演面 */
export interface TourSpecialDef {
  id: string;
  name: string;
  color: Color;
  type: 'character' | 'instant' | 'accident';
  rarity: Rarity;
  icon: string;
  perf?: PerfType;
  text: string;
  upgradedText?: string;
  base: TourFaceVariant;
  upgraded?: TourFaceVariant;
  /** 事故牌：回合结束时仍在手牌中的惩罚 / 自毁行为 */
  accidentEndTurn?: {
    k: 'loseAura' | 'enemyPoise' | 'enemyHeal' | 'burn';
    n?: number;
    poise?: number;
  };
  /** 事故牌扩展规则：可打出、手牌光环、打出代价 */
  accidentRule?: {
    playable?: boolean;
    handAtkAura?: number;
    onPlay?: { k: 'weakenAllyAtk'; n: number };
  };
}

// ───────────────────────── 敌人与意图 ─────────────────────────

export type TourEnemyKind = 'normal' | 'elite' | 'boss';

export type TourEnemyEffect =
  | { k: 'addAccident'; accident: string; n: number; to?: 'hand' | 'discard' | 'draw' }
  | { k: 'addAccidentRandom'; n: number; to?: 'hand' | 'discard' | 'draw' }
  | { k: 'gainPoise'; n: number }
  | { k: 'healSelf'; n: number }
  | { k: 'loseAura'; n: number }
  | { k: 'weakenAllyAtk'; n: number }
  | { k: 'disableRandomUnit' }
  | { k: 'destroyProgramRandom' };

export type TourIntentKind = 'pressure' | 'interfere' | 'charge' | 'special';

export interface TourIntent {
  id: string;
  kind: TourIntentKind;
  /** 每次压力基础值（含气势与虚弱前的数值） */
  pressure?: number;
  /** 多段次数，默认 1 */
  hits?: number;
  effects?: TourEnemyEffect[];
  /** 完整说明文本 */
  text: string;
}

export interface TourEnemyDef {
  id: string;
  name: string;
  title: string;
  act: 1 | 2 | 3;
  kind: TourEnemyKind;
  momentum: number;
  icon: string;
  color: Color;
  intents: TourIntent[];
  /** Boss 安可阶段（声势首次 ≤ 50%）的意图循环 */
  encoreIntents?: TourIntent[];
  encoreOnEnter?: TourEnemyEffect[];
  passiveText?: string;
  intro: string;
}

export interface TourEnemyState {
  id: string;
  name: string;
  title: string;
  kind: TourEnemyKind;
  act: 1 | 2 | 3;
  icon: string;
  color: Color;
  maxMomentum: number;
  momentum: number;
  /** 气势：每层使此后每次压力 +500 */
  poise: number;
  /** 破防：剩余回合数（敌方受到的伤害 +50%） */
  breakLayers: number;
  /** 虚弱：剩余回合数（敌方压力伤害 -25%） */
  weakLayers: number;
  intentIndex: number;
  phase: 1 | 2;
  encoreTriggered: boolean;
}

// ───────────────────────── 道具 / 特调 / 企划案 / 事件 ─────────────────────────

export type ArchiveTierId = 'trainee' | 'rookie' | 'trouper' | 'star' | 'legend';

/** 道具 / 特调 / 企划案的构筑分类：专属（按 heroId）/ 桃橙苍堇（按偶像颜色）/ 通用(white) */
export type TourAffinity = 'exclusive' | 'red' | 'yellow' | 'blue' | 'purple' | 'white';

export interface TourItemDef {
  id: string;
  name: string;
  icon: string;
  text: string;
  /** 解锁档位：trainee / rookie / trouper / star */
  tier: ArchiveTierId;
  price: number;
  /** 初始道具所属 Center（仅 4 件初始道具） */
  centerHeroId?: string;
  /** 构筑分类：选择偶像后，只会出现其专属 / 同色 / 通用的道具 */
  affinity: TourAffinity;
  /** 专属分类对应的偶像 id（仅 affinity === 'exclusive' 时有效） */
  heroId?: string;
  flavor?: string;
}

export interface TourDrinkDef {
  id: string;
  name: string;
  icon: string;
  text: string;
  price: number;
  /** 使用时机：any=任意（战斗外 / 战斗内）；turn=自己的回合 */
  timing: 'any' | 'turn';
  effect:
    | 'heal1000'
    | 'extraSummon'
    | 'draw2'
    | 'mood1'
    | 'allMarks1'
    | 'discoverInstant2'
    | 'relayCharSticks2'
    | 'maxAura1100'
    | 'heal1500'
    | 'tempDef800'
    | 'tempAtk800'
    | 'break2'
    | 'weak2'
    | 'damage800'
    | 'banishAccidents'
    | 'draw3';
  affinity: TourAffinity;
  heroId?: string;
}

export interface TourPlanDef {
  id: string;
  name: string;
  icon: string;
  gain: string;
  cost: string;
  text: string;
  tier: ArchiveTierId;
  affinity: TourAffinity;
  heroId?: string;
}

export interface TourEventOutcome {
  label: string;
  text: string;
  stats?: Partial<Record<PerfType, number>>;
  chooseStat?: number;
  stardust?: number;
  fans?: number;
  aura?: number;
  randomItem?: boolean;
  randomCard?: boolean;
  randomDrink?: boolean;
  permanentAccident?: number;
}

export interface TourEventOption {
  outcome: TourEventOutcome;
}

export interface TourEventDef {
  id: string;
  title: string;
  icon: string;
  text: string;
  tier: ArchiveTierId;
  options: TourEventOption[];
}

// ───────────────────────── 巡演档案 ─────────────────────────

export type RunResultKind = 'clear' | 'defeat' | 'aborted';
export type TourRating = 'S' | 'A' | 'B' | 'C';

export interface TourDeckCard {
  uid: string;
  cardId: string;
  upgraded: boolean;
}

export interface TourRecord {
  id: string;
  at: number;
  heroId: string;
  difficulty: number;
  result: RunResultKind;
  actReached: number;
  bossesDefeated: number[];
  rating: TourRating;
  score: number;
  fans: number;
  stats: { vo: number; da: number; vi: number };
  deck: { cardId: string; upgraded: boolean }[];
  items: string[];
  seed: number;
  /** 局内耗时（毫秒），未知时为 0 */
  durationMs: number;
}

export interface TourArchiveState {
  version: 1;
  records: TourRecord[];
}

export interface ArchiveUnlocks {
  tier: ArchiveTierId;
  tiers: ArchiveTierId[];
  /** 已解锁的 SR 卡牌 id（N / R 恒为解锁） */
  srCards: string[];
  plans: string[];
  items: string[];
  events: string[];
  maxDifficulty: number;
}

// ───────────────────────── 日程表（地图） ─────────────────────────

export type TourNodeType =
  | 'performance'
  | 'elite'
  | 'rehearsal'
  | 'rest'
  | 'shop'
  | 'event'
  | 'chest'
  | 'mystery'
  | 'boss';

export interface TourMapNode {
  id: string;
  col: number;
  row: number;
  type: TourNodeType;
  /** 路线倾向：稳妥线（补给 / 属性） vs 冒险线（战斗 / 高收益 / 未知） */
  lane?: 'steady' | 'risk';
  /** SP 排练：+3 并二选一拿 1 张训练相关牌 */
  sp?: boolean;
  /** 第 7 列 Boss 的敌人 id */
  enemyId?: string;
  /** 可达的下一列节点 id */
  next: string[];
}

export interface TourActMap {
  act: number;
  title: string;
  venue: string;
  bossId: string;
  nodes: TourMapNode[];
}

// ───────────────────────── 战斗状态 ─────────────────────────

export interface TourCardInstance {
  uid: string;
  cardId: string;
  upgraded: boolean;
  /** 持续计数（剩余）；仅带「持续」关键词的节目 / 场地进入场上时初始化 */
  duration?: number;
  /** 关键词「休眠 N」：冷却结束前（己方回合数小于该值）不能再次发动 */
  dormantUntilTurn?: number;
  /** 「休眠 X」：记录发动回合，于回合结束按额外登场次数写入休眠回合 */
  dormantChargeTurn?: number;
  /** 喝彩指示物：仅节目法术持有；每个指示物为己方场上所有角色 +100/+100 */
  cheerCounters?: number;
  /** 潮汐指示物：仅节目法术持有；每点于持有者回合开始时为其恢复 100 点气场 */
  tideCounters?: number;
  /** 「雷鸣余韵」等：永久加入舞台能力 / 舞台经验的加成（登场时生效） */
  bonusAtk?: number;
  bonusDef?: number;
  /** 「迅雷疾行」：下次登场时额外获得的关键词（快闪 / 速演） */
  grantKeywords?: Keyword[];
}

export interface TourUnit {
  uid: string;
  cardId: string;
  name: string;
  color: Color;
  isToken: boolean;
  /** 演出类型；衍生 Token 为 null（不吃三属性加成） */
  perf: PerfType | null;
  baseAtk: number;
  baseDef: number;
  atkMod: number;
  defMod: number;
  tempAtk: number;
  tempDef: number;
  marks: number;
  position: Position;
  enteredTurn: number;
  fixedPosition: boolean;
  keywords: Keyword[];
  attacksUsed: number;
  extraAttacks: number;
  disabledUntilTurn: number;
  /** 关键词「休眠 N」：冷却结束前（己方回合数小于该值）不能再次发动 */
  dormantUntilTurn?: number;
  positionChanged: boolean;
  text: string;
  icon: string;
  rarity?: Rarity;
  isKey?: boolean;
  upgraded: boolean;
  /** 喝彩指示物提供的全局舞台能力 / 舞台经验加成（月下潭翻倍） */
  cheerAtkBuff?: number;
  cheerDefBuff?: number;
}

export type TourPending =
  | {
      kind: 'select_target';
      prompt: string;
      candidates: string[];
      action: AllyAction;
      sourceName: string;
    }
  | {
      kind: 'pick_top2';
      prompt: string;
      candidates: string[];
      topCards: TourCardInstance[];
      charMood?: number;
      sourceName?: string;
    }
  | {
      kind: 'select_backstage';
      prompt: string;
      candidates: string[];
      filter: 'character' | 'any';
    }
  | {
      kind: 'intercept';
      prompt: string;
      candidates: string[];
      pressure: number;
    }
  | {
      kind: 'select_deck';
      prompt: string;
      candidates: string[];
      sourceName: string;
      /** 仅可检索名字中带有任一关键词的角色卡 */
      nameIncludes?: string[];
      /** purpleChar=「不易的安静夜晚」；yellowChar=「雷鸣余韵」；cheerSpell=「汇流」；spellColor=「呵护」；instantCopy=「渴求」 */
      filter?: 'nameChar' | 'purpleChar' | 'yellowChar' | 'cheerSpell' | 'spellColor' | 'instantCopy';
      /** spellColor：仅检索该颜色的法术卡 */
      color?: Color;
      /** instantCopy：复制的份数与原卡保留 / 排除 id */
      copies?: number;
      excludeCardId?: string;
      fogIfKihou?: number;
      /** yellowChar：检索加入手牌后，按「场上休止数 × buffPerResting」选择能力 / 经验加成（雷鸣余韵） */
      buffPerResting?: number;
      /** 检索加入手牌后额外抽牌（报恩与入职日 / 汇流升级面） */
      drawAfter?: number;
    }
  | {
      kind: 'select_fog';
      prompt: string;
      candidates: string[];
      sourceName: string;
    }
  | {
      kind: 'select_stat';
      prompt: string;
      candidates: string[];
      sourceName: string;
      targetUid: string;
      buffPerResting: number;
    }
  | {
      kind: 'select_study';
      prompt: string;
      candidates: string[];
      sourceName: string;
      turnAtk: number;
      cardAtk: number;
      cardDef: number;
    }
  | {
      kind: 'select_arc';
      prompt: string;
      candidates: string[];
      sourceName: string;
      tokenAtk: number;
      tokenDef: number;
    }
  | {
      kind: 'select_cook';
      prompt: string;
      candidates: string[];
      sourceName: string;
      /** 厨娘-和泉渚自身 uid */
      sourceUid: string;
      remaining: number;
      heal: number;
    }
  | {
      kind: 'select_turn_light';
      prompt: string;
      candidates: string[];
      sourceName: string;
      /** 回转光流（节目法术）uid */
      programUid: string;
      drawOnRemove?: number;
    }
  | {
      kind: 'select_turn_light_target';
      prompt: string;
      candidates: string[];
      sourceName: string;
      programUid: string;
      mode: 'add' | 'remove';
      drawOnRemove?: number;
    }
  | {
      kind: 'select_program';
      prompt: string;
      candidates: string[];
      sourceName: string;
      n: number;
      drawAfter?: number;
      /** true 时破坏所选法术卡（「假期与雨」） */
      destroySpell?: boolean;
      /** 场上有多个节目位时完成选择后恢复剩余效果（仅用于通用 op 触发） */
      resumeAfter?: boolean;
    }
  | {
      kind: 'select_bird_fish';
      prompt: string;
      candidates: string[];
      sourceName: string;
      n: number;
      remaining: number;
    }
  | {
      kind: 'select_shopping';
      prompt: string;
      candidates: string[];
      sourceName: string;
      heal: number;
      remaining: number;
    }
  | {
      kind: 'select_zone_card';
      prompt: string;
      candidates: string[];
      sourceName: string;
      stage: 'character' | 'spell';
    }
  | {
      kind: 'select_sea_fog_mode';
      prompt: string;
      candidates: string[];
      sourceName: string;
      value: number;
      programUid: string;
    }
  | {
      kind: 'select_ionize_mode';
      prompt: string;
      candidates: string[];
      sourceName: string;
      remaining: number;
      programUid: string;
    }
  | {
      kind: 'select_ionize_char';
      prompt: string;
      candidates: string[];
      sourceName: string;
      remaining: number;
      programUid: string;
    }
  | {
      kind: 'select_nagisa_mode';
      prompt: string;
      candidates: string[];
      sourceName: string;
    }
  | {
      kind: 'discover';
      prompt: string;
      candidates: string[];
      sourceName: string;
      /** blueSpell=「湖中仙女-月城澪」任意蓝色法术；heroSpell=自身可构筑范围法术；heroInstant=自身可构筑范围即兴法术 */
      pool?: 'blueSpell' | 'heroSpell' | 'heroInstant';
      /** 选择后加入手牌的复制数量（默认 1；清夏苏打为 2） */
      copies?: number;
    }
  | {
      kind: 'select_pay_tier';
      prompt: string;
      candidates: string[];
      sourceName: string;
      sourceUid: string;
    }
  | {
      kind: 'select_hand_discard';
      prompt: string;
      candidates: string[];
      sourceName: string;
    }
  | {
      /** 英雄技能「抉择」（桐生茜）：全队 +200 舞台能力 / +200 舞台经验 */
      kind: 'select_akane_skill';
      prompt: string;
      candidates: string[];
      sourceName: string;
    };

export interface TourEnemyActionState {
  pressure: number;
  hitsLeft: number;
  totalHits: number;
  effects: TourEnemyEffect[];
}

export interface TourResumeState {
  effects: TourEffect[];
  keyPrefix: string;
  nextIndex: number;
  sourceName: string;
  sourceUid: string;
  selfUnitUid?: string;
  trigger: TourTrigger;
}

export interface TourBattleFlags {
  luckyClipUsed: boolean;
  towelUsed: boolean;
  notesUsed: boolean;
  attackDeclarationsThisTurn: number;
  /** 道具「雪花胸针」：本场战斗已触发的即兴法术回气次数（上限 10） */
  snowBroochUses?: number;
  /** 道具「洋溢红花」：本场战斗首次施加标记是否已触发额外 +1 */
  redFlowerMarkUsed?: boolean;
  /** 道具「洋溢红花」：本场战斗首次施加指示物是否已触发额外 +1 */
  redFlowerCounterUsed?: boolean;
}

export interface TourBattleState {
  enemy: TourEnemyState;
  turn: number;
  /** mulligan=战斗开始调度；player=玩家回合；enemy=敌方行动中（等待迎击）；ended=已分胜负 */
  stage: 'mulligan' | 'player' | 'enemy' | 'ended';
  winner: 'player' | 'enemy' | null;
  units: (TourUnit | null)[];
  programs: (TourCardInstance | null)[];
  field: TourCardInstance | null;
  hand: TourCardInstance[];
  deck: TourCardInstance[];
  discard: TourCardInstance[];
  backstage: TourCardInstance[];
  banished: TourCardInstance[];
  /** 神宫寺其方机制：双方雾气指示物层数（敌方达到 22 层时玩家直接获胜） */
  fogPlayer: number;
  fogEnemy: number;
  goodMood: number;
  /** 本场战斗中敌方 / 事故牌造成的我方全体舞台能力与舞台经验下降总量 */
  allyAtkPenalty: number;
  summonsLeft: number;
  /** 「天明雾月雨」：本回合剩余的额外登场次数 */
  extraSummonsLeft?: number;
  /** 「天明雾月雨」：本回合已使用的额外登场次数 */
  extraSummonsUsed?: number;
  /** 「深海鱼宫-月城澪」：本回合待触发的即兴法术复制队列（每个元素为需支付的气场） */
  instantCopyQueue?: number[];
  summonedThisTurn: boolean;
  heroSkillUsed: boolean;
  fatigue: number;
  pending: TourPending | null;
  enemyAction: TourEnemyActionState | null;
  resume: TourResumeState | null;
  usedOnce: string[];
  flags: TourBattleFlags;
  log: LogEntry[];
  nextUid: number;
  nextLogId: number;
  nodeKind: 'performance' | 'elite' | 'boss';
}

// ───────────────────────── 单局状态 ─────────────────────────

export type TourPhase =
  | 'plan'
  | 'map'
  | 'battle'
  | 'offer'
  | 'rehearsal'
  | 'rest'
  | 'train'
  | 'event'
  | 'event_result'
  | 'shop'
  | 'remove'
  | 'chest'
  | 'result';

export interface TourNodeContext {
  nodeId: string;
  type: TourNodeType;
  col: number;
}

export type TourOfferKind = 'battle' | 'elite' | 'boss' | 'sp';

export interface TourOffer {
  kind: TourOfferKind;
  title: string;
  choices: string[];
  allowSkip: boolean;
  /** 战斗奖励的即时收益说明（星屑 / 粉丝 / 道具） */
  rewardsText?: string;
}

export interface TourShopCard {
  cardId: string;
  price: number;
  sold: boolean;
}

export interface TourShopItem {
  itemId: string;
  price: number;
  sold: boolean;
}

export interface TourShopDrink {
  drinkId: string;
  price: number;
  sold: boolean;
}

export interface TourShopState {
  cards: TourShopCard[];
  item: TourShopItem | null;
  drinks: TourShopDrink[];
}

export interface TourEventCtx {
  eventId: string;
  resolved?: { optionIndex: number; lines: string[] };
}

export interface TourChestResult {
  itemId: string | null;
  stardust: number;
  dupConverted: boolean;
}

export interface TourRunResult {
  result: RunResultKind;
  rating: TourRating;
  score: number;
  fansTerm: number;
  statsTerm: number;
  auraTerm: number;
  bossesDefeated: number[];
}

export interface TourRunState {
  seed: number;
  rngState: number;
  difficulty: number;
  heroId: string;
  act: number;
  /** 下一列要选择的节点列（0–6 对应第 1–7 日） */
  column: number;
  maps: TourActMap[];
  currentNodeId: string | null;
  phase: TourPhase;
  aura: number;
  maxAura: number;
  stardust: number;
  fans: number;
  stats: { vo: number; da: number; vi: number };
  deck: TourDeckCard[];
  items: string[];
  drinks: string[];
  plans: string[];
  pickedPlans: string[];
  planChoices: string[];
  removeCount: number;
  uidSeq: number;
  seenEvents: string[];
  nodeCtx: TourNodeContext | null;
  offer: TourOffer | null;
  eventCtx: TourEventCtx | null;
  shop: TourShopState | null;
  trainSource: 'rest' | 'shop' | null;
  chestResult: TourChestResult | null;
  rehearseSP: boolean;
  /** 特调满 3 格时暂存的新特调，等待玩家选择替换 / 丢弃 */
  pendingDrink: string | null;
  battle: TourBattleState | null;
  result: TourRunResult | null;
  startedAt: number;
  lastOutcome: string | null;
  /** 单局跨战斗的一次性标记（如「安可券」本局已触发） */
  runFlags?: { encoreUsed?: boolean };
  /** 开局时的档案解锁快照（本局内不变） */
  unlocks: ArchiveUnlocks;
}

// ───────────────────────── 行动 ─────────────────────────

export type TourAction =
  // 战斗行动
  | { type: 'MULLIGAN'; cardUids: string[] }
  | {
      type: 'SUMMON';
      handUid: string;
      slot: number;
      position: Position;
      relayUids?: string[];
      /** 水下舞台：以喝彩标记 / 喝彩指示物代替的交接素材数量（每份消耗 2 枚） */
      relayCheerSubs?: number;
    }
  | { type: 'CHANGE_POSITION'; unitUid: string }
  | { type: 'DECLARE_ATTACK'; attackerUid: string }
  | { type: 'CAST_SPELL'; handUid: string; slot?: number }
  | { type: 'USE_HERO_SKILL' }
  /** 词条「发动」：主动发动场上节目 / 场地的「发动：」效果（每张卡每回合 1 次） */
  | { type: 'ACTIVATE'; sourceUid: string }
  | { type: 'RESOLVE_PENDING'; uid: string }
  | { type: 'RESOLVE_INTERCEPT'; unitUid: string }
  | { type: 'END_TURN' }
  // 单局流程行动
  | { type: 'CHOOSE_PLAN'; planId: string }
  | { type: 'ENTER_NODE'; nodeId: string }
  | { type: 'PICK_OFFER'; cardId: string | null }
  | { type: 'REHEARSAL_CHOICE'; stat: PerfType }
  | { type: 'REST_CHOICE'; choice: 'rest' | 'train' | 'leave' }
  | { type: 'SHOP_REMOVE_PICK'; uid: string | null }
  | { type: 'TRAIN_PICK'; uid: string | null }
  | { type: 'EVENT_CHOICE'; optionIndex: number; stat?: PerfType }
  | { type: 'EVENT_CONTINUE' }
  | { type: 'CHEST_CONTINUE' }
  | { type: 'SHOP_BUY'; kind: 'card' | 'item' | 'drink'; index: number }
  | { type: 'SHOP_SERVICE'; service: 'remove' | 'train' | 'remove_accident' }
  | { type: 'SHOP_LEAVE' }
  | { type: 'USE_DRINK'; index: number }
  | { type: 'DRINK_CHOICE'; choice: number | 'discard' }
  | { type: 'ABANDON' };

export type TourActionResult =
  | { ok: true; state: TourRunState }
  | { ok: false; error: string };

export const BATTLE_ACTION_TYPES: TourAction['type'][] = [
  'MULLIGAN',
  'SUMMON',
  'CHANGE_POSITION',
  'DECLARE_ATTACK',
  'CAST_SPELL',
  'USE_HERO_SKILL',
  'ACTIVATE',
  'RESOLVE_PENDING',
  'RESOLVE_INTERCEPT',
  'END_TURN',
];

export function isBattleAction(action: TourAction): boolean {
  return BATTLE_ACTION_TYPES.includes(action.type);
}

export type { CardScope, CardType, Color, Keyword, LogEntry, Position, Rarity };
