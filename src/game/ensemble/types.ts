/**
 * 合演模式（ENSEMBLE · 自走棋）类型定义。
 * 与共演 / 巡演 / 放映馆完全隔离：本模块的规则与状态不影响其它模式的 types / data / engine。
 *
 * 规则依据：合演·自走棋 设计案（2026-12 商定）。
 * - 8 人同场淘汰大乱斗（本 Phase 先跑通引擎 + 单人 vs AI 骨架）。
 * - 专属精简卡池；每张卡在图鉴里单独有【合演】面。
 * - 英雄沿用现有 4 位企划人，各有不同合演技能（部分消耗资金）。
 * - 棋盘：前排 4 + 后排 4，共 8 个角色格；无节目 / 场地占位。
 * - 战斗为正常离散对撞；角色默认不休止，休止者不主动攻击但被攻击时按舞台能力反伤。
 * - 颜色 = 阵营（桃 / 橙 / 苍 / 堇 + 通用）；每局随机 ban 一色（该色英雄与该色卡本局不可选）。
 * - 羁绊（组合标记 + 颜色阵营）是可叠层、可交互、可消耗、并按已叠层数给额外效果的协议槽。
 */
import type { Color, Keyword, Rarity, UnitTag } from '../types';

/** 合演阵营：桃(red) / 橙(yellow) / 苍(blue) / 堇(purple) / 通用(white) */
export type Faction = Color;
/** 可被 ban 的四种颜色（通用不在内） */
export const BANNABLE_FACTIONS: Faction[] = ['red', 'yellow', 'blue', 'purple'];

export type CardType = 'character' | 'instant'; // 合演商店：角色 + 法术（法术全为即兴）

/** 合演经济：所有角色统一 3 资金买入、1 资金卖出；法术卖出不返还资金。 */
export const UNIT_BUY_COST = 3;
export const UNIT_SELL_FUNDS = 1;
export const SPELL_SELL_FUNDS = 0;
/** 稀有度只由应援等级解锁（升本才能刷出更高稀有度）：N 1 / R 2 / SR 4 / UR 6。 */
export const RARITY_UNLOCK_LEVEL: Record<Rarity, number> = { N: 1, R: 2, SR: 4, UR: 6 };
export function rarityForLevel(level: number): Rarity {
  if (level >= RARITY_UNLOCK_LEVEL.UR) return 'UR';
  if (level >= RARITY_UNLOCK_LEVEL.SR) return 'SR';
  if (level >= RARITY_UNLOCK_LEVEL.R) return 'R';
  return 'N';
}

export const BOARD_COLS = 4;
export const BOARD_SLOTS = 8; // 前 4 后 4

/** ── 战斗期单位（从卡牌实例结算出的场上实体） ── */
export interface BattleUnit {
  uid: string;
  cardId: string;
  name: string;
  faction: Faction;
  rarity: Rarity;
  key?: boolean;
  combo?: UnitTag; // 组合标记（羁绊轴之一）
  atk: number; // 舞台能力
  def: number; // 舞台经验（当前，受扣减）
  maxDef: number;
  keywords: Keyword[]; // 复用：spotlight 聚光 / haste 速演 / charm 迷人 / flash 快闪 / pierce 穿透
  resting: boolean; // 休止：不主动攻击，被攻击按 atk 反伤
  row: 0 | 1; // 0=前排 1=后排
  col: number; // 0..3
  side: 0 | 1; // 本场对局内两侧
  alive: boolean;
  onDeath?: CombatOp; // 谢幕（死亡时结算，最小集）
}

/** 战斗期效果原语（合演面里可被自动战斗执行的一小组动作，非共演描述文案） */
export type CombatOp =
  | { k: 'buffAllies'; atk?: number; def?: number; filter?: TargetFilter }
  | { k: 'debuffEnemies'; atk?: number; def?: number; filter?: TargetFilter }
  | { k: 'damage'; n: number; filter?: TargetFilter }
  | { k: 'healHero'; n: number }
  | { k: 'protocol'; faction?: Faction; combo?: UnitTag; add?: number; consume?: number; all?: number }
  | { k: 'summon'; atk: number; def: number; resting?: boolean; keywords?: Keyword[] };

export type TargetFilter = 'all' | 'front' | 'back' | 'sameFaction' | 'resting' | 'lowestDef' | 'highestAtk';

/** ── 商店 / 卡牌数据 ── */
export interface EnsembleCardDef {
  id: string;
  name: string;
  /** 沿用共演现成卡面时指向共演卡 id（名称 / 台词同共演；效果与数值仍为合演面独立设计） */
  artCardId?: string;
  type: CardType;
  faction: Faction;
  rarity: Rarity;
  key?: boolean;
  combo?: UnitTag;
  atk?: number; // 角色卡
  def?: number;
  keywords?: Keyword[];
  /** 合演面：自动战斗语义的效果（登场 / 常驻 / 死亡触发），与共演效果解耦 */
  onPlay?: CombatOp[]; // 上场时（备战期即时结算一次）
  passive?: CombatOp[]; // 每个战斗开始时的常驻光环（简化：一次性施加）
  onDeath?: CombatOp; // 谢幕
  /** 即兴法术：打出即结算的自动战斗语义效果 */
  instant?: CombatOp[];
  /** 图鉴【合演】面展示的中文效果说明 */
  text: string;
  flavor: string;
}

/** ── 英雄（企划人）合演技能 ── */
export type HeroSkill =
  | { kind: 'active'; cost: number; text: string; apply: (p: EnsemblePlayer, state: EnsembleState) => void }
  | { kind: 'passive'; text: string; onRecruit: (p: EnsemblePlayer, state: EnsembleState) => void };

/** ── 玩家（席位）状态 ── */
export interface OwnedUnit {
  uid: string;
  cardId: string;
  name: string;
  faction: Faction;
  rarity: Rarity;
  key?: boolean;
  combo?: UnitTag;
  atk: number;
  def: number; // 最大舞台经验（战斗期作为初始 def）
  keywords: Keyword[];
  resting: boolean; // 默认 false
  row: 0 | 1; // 站位（0 前排 / 1 后排）
  col: number; // 0..3（同一 row 内唯一）
  onDeath?: CombatOp;
  /** 同名累计张数（用于三连进阶，Phase 后置） */
  copies?: number;
}

export interface EnsemblePlayer {
  seat: number; // 0..7
  heroId: string;
  alive: boolean;
  aura: number; // 气场 = 本模式生命值
  funds: number; // 资金
  interestStreak?: number; // 存钱利息（Phase 后置）
  level: number; // 应援等级（决定商店出率 / 场上上限）
  xp: number; // 升等经验
  bench: OwnedUnit[]; // 手牌 / 待命角色（可上场 / 可卖出）
  field: OwnedUnit[]; // 场上角色（≤ 8：前 4 后 4）
  handSpells: EnsembleCardDef[]; // 手上未打出的即兴法术（可卖出）
  /** 协议槽：key = `f:${faction}` | `c:${combo}` → 已叠层数 */
  protocols: Record<string, number>;
  /** 备战期打出的即兴法术，留待下一场战斗开场结算后清空 */
  pendingSpells: EnsembleCardDef[];
  /** 英雄光环等对某阵营的永久加值（和泉渚桃色 +100/+100 累加） */
  auraByFaction?: Partial<Record<Color, { atk: number; def: number }>>;
  heroUsesThisPhase?: number; // 主动技本阶段已用次数（防无限刷）
  rank?: number; // 淘汰名次（1..8）
}

/** ── 一局（match）状态 ── */
export interface EnsembleState {
  seed: number;
  round: number; // 当前轮次（招募阶段计数）
  bannedFaction: Faction | null; // 每局随机 ban 的颜色
  players: EnsemblePlayer[];
  shop: (EnsembleCardDef | null)[]; // 当前招募阶段的商店（5 格）
  log: string[];
}

/** 招募阶段可执行的操作（供 UI / AI / 测试复用） */
export type RecruitAction =
  | { t: 'buy'; shopIndex: number; toField?: { row: 0 | 1; col: number } }
  | { t: 'sell'; from: 'field' | 'bench'; uid: string }
  | { t: 'reroll' }
  | { t: 'buyXp' }
  | { t: 'place'; uid: string; row: 0 | 1; col: number } // bench → field
  | { t: 'move'; uid: string; row: 0 | 1; col: number } // field 内自由移动 / 交换
  | { t: 'cast'; handIndex: number; targetUid?: string } // 打出手上即兴法术
  | { t: 'heroSkill'; targetUid?: string }; // 发动英雄主动技

export interface CombatOutcome {
  /** 两侧本回合结束后剩余战力（用于对英雄的气场溢出伤害） */
  heroDamage: [number, number];
  /** 开场治疗（healHero 累加），由上层应用 */
  auraHeal: [number, number];
  survivors: [BattleUnit[], BattleUnit[]];
  ended: 'winner' | 'cap';
  winnerSide: 0 | 1 | null;
  log: string[];
}
