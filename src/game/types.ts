export type PlayerIndex = 0 | 1;
export type Color = 'red' | 'yellow' | 'blue' | 'purple' | 'white';
/** 组合标记：带此标记的中立卡仅限对应偶像组合的成员携带 */
export type UnitTag = 'unsettled weather' | 'starlit overture';
/** 巡演演出类型：声乐 / 舞蹈 / 表现（共演不使用） */
export type PerfType = 'vo' | 'da' | 'vi';
export type CardType = 'character' | 'instant' | 'program' | 'field';
export type Position = 'attack' | 'defense';
export type Keyword = 'spotlight' | 'haste' | 'pierce' | 'charm' | 'flash' | 'clearflow';
export type Rarity = 'N' | 'R' | 'SR' | 'UR';
/**
 * 卡池归属：
 * - neutral  中立卡池（白色，所有英雄可用）
 * - color    颜色通用卡池（同色英雄都可用）
 * - character 角色专属卡池（仅 heroId 对应英雄可用）
 */
export type CardScope = 'neutral' | 'color' | 'character';

export interface CardDef {
  id: string;
  name: string;
  color: Color;
  scope: CardScope;
  /** scope === 'character' 时：仅该英雄可用 */
  heroId?: string;
  /** 组合标记：带此标记的中立卡仅限对应偶像组合成员携带 */
  unitTag?: UnitTag;
  type: CardType;
  rarity: Rarity;
  key?: boolean;
  relay?: number;
  /** 法术关键词「持续 N」：己方回合开始时计数 -1，归零后在该回合结束阶段结束后破坏 */
  duration?: number;
  /** 词条「发动」：在场上时每回合可主动发动 1 次其「发动：」后续效果 */
  activate?: boolean;
  /** 关键词「休眠 N」：发动效果执行后需要休眠 N 个己方回合（冷却）才能再次发动 */
  dormant?: number;
  /** 关键词「休眠 X」：发动时不立即进入休眠，而是在回合结束按本回合额外登场次数获得等量休眠回合 */
  dormantX?: boolean;
  /** 这张卡可以被放置的喝彩标记上限（默认 MAX_MARKS = 3） */
  maxMarks?: number;
  /** 交接时可以将 2 枚喝彩标记 / 喝彩指示物当作 1 个交接素材使用 */
  relayCheerSubstitute?: boolean;
  atk?: number;
  def?: number;
  keywords?: Keyword[];
  /** 剧情解锁卡：需在放映馆首次完整看完该集剧集（记入 completedEver）后解锁构筑；缺省为默认可用 */
  unlockEpisodeId?: string;
  text: string;
  flavor: string;
  icon: string;
}

export interface HeroDef {
  id: string;
  name: string;
  color: Color;
  title: string;
  colorLabel: string;
  skillName: string;
  skillText: string;
  /** 被动技能：不在己方行动阶段主动发动，而是在回合结束时自动触发（天隙凛音） */
  passiveSkill?: boolean;
  icon: string;
  quote: string;
}

export interface TokenDef {
  id: string;
  name: string;
  color: Color;
  atk: number;
  def: number;
  keywords: Keyword[];
  text: string;
  icon: string;
}

export interface CardInstance {
  uid: string;
  cardId: string;
  owner: PlayerIndex;
  /** 持续计数（剩余）；仅带「持续」关键词的法术进入场上（节目 / 场地）时初始化 */
  duration?: number;
  /** 节目 / 场地「发动」效果：本回合已使用过的回合数（每张卡独立，每回合 1 次） */
  usedTurn?: number;
  /** 关键词「休眠 N」：冷却结束前（全局回合数小于该值）不能再次发动 */
  dormantUntilTurn?: number;
  /** 「休眠 X」：本回合发动、等待在回合结束按额外登场次数写入休眠的记录回合 */
  dormantChargeTurn?: number;
  /** 喝彩指示物：仅节目法术持有；每个指示物为己方场上所有角色 +100/+100 */
  cheerCounters?: number;
  /** 潮汐指示物：仅节目法术持有；每点于持有者回合开始时为其恢复 100 点气场 */
  tideCounters?: number;
  /** 获得后永久加入舞台能力 / 舞台经验的加成（离场 / 登场结算后保留在卡牌实例上） */
  bonusAtk?: number;
  bonusDef?: number;
  /** 「迅雷疾行-天隙凛音」：下次登场时额外获得的关键词（快闪 / 速演） */
  grantKeywords?: Keyword[];
  /** 「热调高潮」：1 效果的加码条件（每满该点数额外 +200），初始 500，每次发动 -100，最低 200 */
  hypeStep?: number;
}

export interface Unit {
  uid: string;
  cardId: string;
  name: string;
  color: Color;
  isToken: boolean;
  owner: PlayerIndex;
  baseAtk: number;
  baseDef: number;
  atkMod: number;
  defMod: number;
  tempAtk: number;
  tempDef: number;
  /** 喝彩标记：每枚 +500 舞台能力（MARK_ATK_BONUS），每名角色默认最多 3 枚（水下舞台 5 枚） */
  marks: number;
  position: Position;
  /** 进入战场时的全局回合数（用于召唤失调 / 休止判定） */
  enteredTurn: number;
  fixedPosition: boolean;
  keywords: Keyword[];
  attacksUsed: number;
  extraAttacks: number;
  /** 被「休止」效果影响：全局回合数小于此值时不能攻击、不能切换 */
  disabledUntilTurn: number;
  /** 词条「发动」：该角色本回合发动效果的回合数（每名角色每回合 1 次） */
  activateUsedTurn?: number;
  /** 关键词「休眠 N」：冷却结束前（全局回合数小于该值）不能再次发动 */
  dormantUntilTurn?: number;
  positionChanged: boolean;
  text: string;
  icon: string;
  rarity?: Rarity;
  isKey?: boolean;
  /** 「雨中人-神宫寺其方」：按双方雾气指示物总和动态计算的舞台能力 / 舞台经验 */
  fogStats?: number;
  /** 喝彩指示物提供的全局舞台能力 / 舞台经验加成（由 syncCheerBuffs 同步；月下潭翻倍） */
  cheerAtkBuff?: number;
  cheerDefBuff?: number;
  /** 「开幕曲-桐生茜」：后台卡名不同的法术数量 × 100（由 refreshAkaneOpeningBonus 同步） */
  kaikaBonus?: number;
  /** 临时单位 / 临时在场：全局回合数达到该值的回合结束时退场（非破坏、不触发谢幕；Token 直接消失） */
  tempLeaveAt?: number;
  /** 本回合效果临时赋予的关键词（如「荧光花海」临时迷人）：下个回合开始时移除，不删原生关键词 */
  tempKeywords?: Keyword[];
}

export interface PlayerState {
  heroId: string;
  aura: number;
  /** 神宫寺其方机制：该玩家偶像身上的雾气指示物层数（敌方达到 22 层时对方直接获胜） */
  fog: number;
  deck: CardInstance[];
  hand: CardInstance[];
  backstage: CardInstance[];
  /** 从游戏中除外（如「不易的安静夜晚」使用后不进入后台） */
  banished: CardInstance[];
  units: (Unit | null)[];
  programs: (CardInstance | null)[];
  field: CardInstance | null;
  normalSummonUsed: boolean;
  /** 「天明雾月雨」等：本回合剩余的额外常规登场次数 */
  extraSummonsLeft?: number;
  /** 「天明雾月雨」：本回合已使用的额外常规登场次数（回合结束用于计算休眠 X） */
  extraSummonsUsed?: number;
  /** 「深海鱼宫-月城澪」：本回合待触发的即兴法术复制队列（每个元素为需支付的气场） */
  instantCopyQueue?: number[];
  /** 「旧事与海风」：本局对战中使用过的即兴法术卡牌 id（按使用顺序记录，可重复） */
  usedInstantIds?: string[];
  /** 本回合使用过的即兴法术张数（你的回合开始时重置，供苍色法术连锁效果读取） */
  spellsCastThisTurn?: number;
  /** 本回合自己从手牌打出的牌张数（角色登场与法术均计数，回合开始重置） */
  cardsPlayedThisTurn?: number;
  /** 本回合使用过的即兴法术 id 列表（苍蓝轰鸣按去重种类计算） */
  instantIdsThisTurn?: string[];
  /** 本回合已进行的交接次数（供「交接回响」判定本回合第一次交接） */
  relaysThisTurn?: number;
  /** 「庆贺与慰藉」：本局对战中每个己方回合开始时需失去 500 点气场的份数 */
  griefCount?: number;
  heroSkillUsed: boolean;
  fieldUsedThisTurn: boolean;
  fatigue: number;
}

export type PendingOp =
  | 'add_mark'
  | 'temp_atk'
  | 'extra_attack'
  | 'temp_buff'
  | 'temp_def'
  | 'mark_extra'
  | 'temp_atk_extra'
  | 'extra_attack_haste'
  | 'backstage_draw'
  | 'bounce_enemy_draw'
  | 'disable'
  | 'destroy'
  | 'make_token_copy'
  | 'send_self_then_enemy'
  | 'send_enemy_backstage'
  | 'rest_buff'
  | 'wakeup_rest'
  | 'tea_haste'
  | 'arc_bounce'
  | 'program_counter'
  | 'izumi_skill'
  | 'turn_add_mark'
  | 'turn_remove_mark'
  | 'care_rest'
  | 'sea_fog_retire'
  | 'ionize_rest'
  | 'wake_buff'
  | 'retire_unit_backstage'
  | 'bounce_unit_hand'
  | 'transfer_mark'
  | 'transfer_mark_dest'
  | 'maestro_transfer'
  | 'queen_overdrive_sac'
  | 'bloom_charm_buff'
  | 'sac_heal_base'
  | 'sac_def_base'
  | 'grant_clearflow';

export interface PendingChoice {
  kind:
    | 'select_target'
    | 'pick_top2'
    | 'select_backstage_character'
    | 'select_backstage_spell'
    | 'select_deck'
    /** 「雾月-神宫寺其方」：从卡组与后台中选择 1 张记述有「雾气指示物」的卡加入手牌 */
    | 'select_fog_card'
    /** 「雷鸣余韵」：选择赋予检索到的黄色角色卡舞台能力或舞台经验加成 */
    | 'select_stat_buff'
    /** 「学识修行」：选择 1 项效果（直到回合结束 +1000 舞台能力 / 抽 1 张角色卡并 +400/+200） */
    | 'select_study_mode'
    /** 「雾间电弧」：选择 1 项效果（创建替补并抽 1 张角色卡 / 抽 1 张法术卡并 +1 雾气） */
    | 'select_arc_mode'
    /** 「回转光流」：选择为角色添加喝彩标记 / 摘除喝彩标记转为喝彩指示物 */
    | 'select_turn_mode'
    /** 「厨娘-和泉渚」：选择添加喝彩标记或回复气场（共 2 次） */
    | 'select_cook_mode'
    /** 「报恩的回礼」：摘除喝彩标记后选择回复 500 气场或抽 1 张牌 */
    | 'select_nagisa_mode'
    /** 选择场上 1 张节目法术（为其放置喝彩指示物，或由「假期与雨」破坏） */
    | 'select_program'
    /** 「飞鸟与游鱼」：连续 2 次选择减少对方气场或增加我方气场 */
    | 'select_bird_fish_mode'
    /** 「商店街采购」：从 3 个选项中不重复选择 2 个 */
    | 'select_shopping_mode'
    /** 「合宿日的早餐」：依次从卡组 / 后台选择角色卡与法术卡 */
    | 'select_zone_card'
    /** 「海雾」：退场角色后选择获得喝彩指示物或为对方添加雾气 */
    | 'select_sea_fog_mode'
    /** 「洋流电离」：按休止角色数量选择相应次数的效果 */
    | 'select_ionize_mode'
    /** 「洋流电离」：从后台选择 1 张 unsettled weather 成员角色卡加入手牌 */
    | 'select_ionize_char'
    /** 发现（「湖中仙女-月城澪」）：从 3 张随机展示的蓝色法术中选择 1 张加入手牌（candidates 为卡牌 id） */
    | 'discover'
    /** 弃置手牌（月城澪英雄技能）：从手牌选择 1 张弃置进入后台 */
    | 'select_hand_discard'
    /** 支付档位（「对影邀月-月城澪」）：选择 100～600 六档之一支付等量气场 */
    | 'select_pay_tier'
    /** 英雄技能「抉择」（桐生茜）：选择全队 +200 舞台能力 / +200 舞台经验 */
    | 'select_akane_skill'
    /** 通用选项弹窗：candidates 为选项键，文案取自 meta.optionLabels / meta.optionNotes，由 meta.optionGroup 区分结算 */
    | 'select_option';
  player: PlayerIndex;
  prompt: string;
  candidates: string[];
  meta?: {
    op?: PendingOp;
    value?: number;
    drawIfTwo?: boolean;
    drawIfAttack?: boolean;
    /** 结算后抽 N 张牌（即兴法术/效果统一处理） */
    drawAfter?: number;
    /** destroy：结算后若控制 2 个以上守备表示角色，抽 1 张牌 */
    drawIfTwoDefense?: boolean;
    topCards?: CardInstance[];
    /** select_deck：仅可检索名字中带有任一关键词的角色卡（「报恩与入职日」等） */
    searchNameIncludes?: string[];
    /** select_deck：按颜色 / 类型筛选（「不易的安静夜晚」检索紫色角色卡） */
    searchColor?: Color;
    searchType?: 'character';
    /** select_deck：若加入的卡名包含该关键词，则为对方偶像施加 fogAmount 层雾气（「不易的安静夜晚」） */
    fogIfNameIncludes?: string;
    fogAmount?: number;
    /** select_deck：检索完成后按「场上休止角色数量 × echoBuffPerResting」赋予该卡能力 / 经验加成（雷鸣余韵） */
    echoBuffPerResting?: number;
    /** select_target rest_buff：未休止时的 +atk/+def 与已休止时的替代加成 */
    defValue?: number;
    restAtk?: number;
    restDef?: number;
    /** select_stat_buff：目标手牌 uid 与每名休止角色的加成值 */
    targetUid?: string;
    buffPerResting?: number;
    /** select_arc_mode：雾间电弧送入后台角色的当前攻防 */
    tokenAtk?: number;
    tokenDef?: number;
    /** select_deck：检索记述有「喝彩标记」或「喝彩指示物」的法术卡（汇流） */
    searchCheerSpell?: boolean;
    /** select_deck：仅检索法术卡（呵护）；可与 searchColor 组合 */
    searchSpell?: boolean;
    /** select_deck：仅检索即兴法术卡（「渴求」） */
    searchInstantSpell?: boolean;
    /** select_deck：排除指定卡牌 id（「渴求」排除自身） */
    excludeCardId?: string;
    /** select_deck：不取走原卡，而是将 N 张复制加入手牌（「渴求」） */
    copyToHand?: number;
    /** select_deck：原卡保留在卡组中（不 splice） */
    keepInDeck?: boolean;
    /** select_zone_card：'character' 先选角色卡，'spell' 再选法术卡 */
    zoneStage?: 'character' | 'spell';
    /** select_program：'destroy_spell' 为「假期与雨」破坏场上法术卡 */
    programOp?: 'program_counter' | 'destroy_spell' | 'maestro_counter';
    /** select_backstage_character：从后台直接以守备表示特殊登场（返场安可） */
    specialSummon?: boolean;
    /** select_deck：检索到的卡不入手牌，改为直接送入后台（幕后布置） */
    toBackstage?: boolean;
    /** select_backstage_spell：从后台选择任意卡将其从游戏中除外，再抽 1 张并回复气场（幕后献祭） */
    banishThenDraw?: boolean;
    /** 待选来源卡 uid（厨娘 / 回转光流）与剩余可选次数 */
    sourceUid?: string;
    remaining?: number;
    sourceName?: string;
    /** 发现牌池：「湖中仙女」任意蓝色法术 / 「回忆的月光」苍色通用或其他苍系角色的即兴法术 / 「旧事与海风」本局使用过的其他即兴法术 */
    discoverPool?: 'blueSpell' | 'akaneBlueInstant' | 'akaneUsedInstant' | 'neutralSpell';
    /** 发现选择后额外将该卡的 N 张复制洗入牌库（「回忆的月光」= 4） */
    shuffleCopies?: number;
    /** 发现选择后将其复制分别置入牌库与后台（「旧事与海风」） */
    spreadCopies?: boolean;
    /** select_deck：取走原卡后，额外将其 N 张复制洗回卡组（「开幕曲-桐生茜」= 1） */
    copyShuffledBack?: number;
    /** select_deck：仅检索节目或场地法术卡（「总导演·昴」） */
    searchProgramOrField?: boolean;
    /** select_option：选项键 → 标题 / 说明文案；optionGroup 标记本次选项的业务来源 */
    optionLabels?: Record<string, string>;
    optionNotes?: Record<string, string>;
    optionGroup?: string;
  };
}

export interface LogEntry {
  id: number;
  turn: number;
  text: string;
  tone?: 'turn' | 'battle' | 'effect' | 'system';
}

export interface MulliganState {
  step: number;
  sequence: PlayerIndex[];
}

export interface GameState {
  seed: number;
  rngState: number;
  phase: 'mulligan' | 'playing' | 'ended';
  turnNumber: number;
  active: PlayerIndex;
  players: [PlayerState, PlayerState];
  pending: PendingChoice | null;
  mulligan: MulliganState | null;
  winner: PlayerIndex | null;
  log: LogEntry[];
  nextUid: number;
  nextLogId: number;
}

export type GameAction =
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
  | { type: 'DECLARE_ATTACK'; attackerUid: string; targetUid?: string; targetHero?: boolean }
  | { type: 'CAST_SPELL'; handUid: string; slot?: number }
  | { type: 'USE_HERO_SKILL' }
  /** 词条「发动」：主动发动场上角色 / 节目 / 场地的「发动：」效果（每张卡每回合 1 次） */
  | { type: 'ACTIVATE'; sourceUid: string }
  | { type: 'RESOLVE_PENDING'; uid: string }
  | { type: 'END_TURN' };

export type ActionResult =
  | { ok: true; state: GameState }
  | { ok: false; error: string };

export interface CardView {
  name: string;
  color: Color;
  type: CardType | 'token' | 'accident';
  rarity?: Rarity;
  isKey?: boolean;
  relay?: number;
  /** 法术关键词「持续 N」 */
  duration?: number;
  /** 关键词「休眠 N」：发动后需要休眠 N 个己方回合才能再次发动 */
  dormant?: number;
  /** 关键词「休眠 X」 */
  dormantX?: boolean;
  /** 词条「发动」：是否拥有可主动发动的「发动：」效果 */
  activate?: boolean;
  /** 组合标记（带此标记的中立卡仅限对应组合成员携带） */
  unitTag?: UnitTag;
  icon: string;
  text: string;
  flavor?: string;
  atk?: number;
  def?: number;
  keywords?: Keyword[];
  isToken?: boolean;
  /** 仅构筑/卡池界面展示用 */
  scope?: CardScope;
  heroId?: string;
  cardId?: string;
  /** 巡演面展示字段（共演面不填） */
  face?: 'duel' | 'tour' | 'ensemble';
  perf?: PerfType;
  upgraded?: boolean;
  accident?: boolean;
}
