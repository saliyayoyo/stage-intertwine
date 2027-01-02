import { describe, expect, it } from 'vitest';
import type { BattleUnit, OwnedUnit } from '../src/game/ensemble/types';
import { CARDS } from '../src/game/data';
import {
  HERO_BY_ID,
  POOL,
  POOL_BY_ID,
  heroesFor,
} from '../src/game/ensemble/data';
import {
  applyCombatResult,
  comboKey,
  computeTeamBonus,
  factionKey,
  mulberry32,
  pickTarget,
  runCombat,
} from '../src/game/ensemble/battle';
import {
  buy,
  buyXp,
  cast,
  createMatch,
  makePlayer,
  move,
  place,
  reroll,
  rollShop,
  sell,
  sellSpell,
  startRecruitPhase,
} from '../src/game/ensemble/economy';
import { activateHeroSkill } from '../src/game/ensemble/heroes';
import { simulateMatch } from '../src/game/ensemble/match';

let seq = 1;
function unit(over: Partial<OwnedUnit> & { cardId?: string } = {}): OwnedUnit {
  const def = over.cardId ? POOL_BY_ID[over.cardId] : undefined;
  return {
    uid: over.uid ?? `u${seq++}`,
    cardId: over.cardId ?? 'en_trainee',
    name: over.name ?? def?.name ?? '测试',
    faction: over.faction ?? def?.faction ?? 'white',
    rarity: over.rarity ?? def?.rarity ?? 'N',
    combo: over.combo ?? def?.combo,
    atk: over.atk ?? def?.atk ?? 100,
    def: over.def ?? def?.def ?? 100,
    keywords: over.keywords ?? [...(def?.keywords ?? [])],
    resting: over.resting ?? false,
    row: over.row ?? 0,
    col: over.col ?? 0,
    onDeath: over.onDeath,
  };
}

function bu(over: Partial<BattleUnit> = {}): BattleUnit {
  return {
    uid: over.uid ?? `b${seq++}`,
    cardId: 'x',
    name: 'b',
    faction: 'white',
    rarity: 'N',
    atk: 100,
    def: 100,
    maxDef: 100,
    keywords: [],
    resting: false,
    row: 0,
    col: 0,
    side: 0,
    alive: true,
    ...over,
  };
}

describe('合演 · 开局与 ban 色', () => {
  it('每局随机 ban 四色之一，被 ban 颜色的英雄不可选', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const st = createMatch(seed);
      expect(['red', 'yellow', 'blue', 'purple']).toContain(st.bannedFaction);
      expect(st.players).toHaveLength(8);
      expect(heroesFor(st.bannedFaction)).toHaveLength(3);
      for (const p of st.players) {
        expect(HERO_BY_ID[p.heroId].faction).not.toBe(st.bannedFaction);
      }
    }
  });

  it('商店不会刷出被 ban 颜色的卡（通用不受影响）', () => {
    const st = createMatch(7);
    st.bannedFaction = 'red';
    st.players[0].level = 8;
    const rng = mulberry32(99);
    for (let i = 0; i < 40; i++) {
      rollShop(st, 0, rng);
      for (const c of st.shop) if (c) expect(c.faction).not.toBe('red');
    }
  });
});

describe('合演 · 资金 / 商店 / 买卖 / 站位', () => {
  it('购买入手 → 上场叠协议 → 场上/手牌均可卖 → 卖出回收叠层', () => {
    const st = createMatch(5);
    const p = st.players[0];
    p.heroId = 'hero_nagisa';
    p.funds = 20;
    p.bench = [];
    p.field = [];
    p.protocols = {};
    st.shop = [POOL_BY_ID['en_peach_idol'], POOL_BY_ID['en_step'], POOL_BY_ID['en_peach_song'], null, null];

    expect(buy(st, 0, 0).ok).toBe(true); // 桃 N 入手 → bench（统一 3 资金）
    expect(p.funds).toBe(17);
    expect(p.bench).toHaveLength(1);
    expect(st.shop[0]).toBeNull();
    const uid = p.bench[0].uid;

    expect(place(st, 0, uid, 0, 0).ok).toBe(true); // bench → field
    expect(p.field).toHaveLength(1);
    expect(p.protocols[factionKey('red')]).toBe(1);

    expect(buy(st, 0, 1, { row: 0, col: 1 }).ok).toBe(true); // 橙 N 直接上场
    expect(p.field).toHaveLength(2);
    expect(p.protocols[factionKey('yellow')]).toBe(1);
    expect(p.funds).toBe(14);

    // 场上自由移动 / 交换
    const peachUid = p.field.find((u) => u.cardId === 'en_peach_idol')!.uid;
    expect(move(st, 0, peachUid, 0, 1).ok).toBe(true);
    expect(p.field.find((u) => u.cardId === 'en_peach_idol')!.col).toBe(1);
    expect(p.field.find((u) => u.cardId === 'en_step')!.col).toBe(0);

    // 卖场上角色 → 返还成本、回收协议叠层
    expect(sell(st, 0, 'field', peachUid).ok).toBe(true);
    expect(p.funds).toBe(15); // 角色统一卖 1 资金
    expect(p.protocols[factionKey('red')]).toBe(0);
    expect(p.field.some((u) => u.uid === peachUid)).toBe(false);

    // 手里的角色也可以卖（月圆之夜式）
    st.shop = [POOL_BY_ID['en_cool_idol'], null, null, null, null];
    expect(buy(st, 0, 0).ok).toBe(true);
    const benchUid = p.bench[0].uid;
    expect(sell(st, 0, 'bench', benchUid).ok).toBe(true);
    expect(p.funds).toBe(13);
    expect(p.bench).toHaveLength(0);

    // 即兴法术进手牌 → 打出挂入 pendingSpells；也可直接从手牌卖出
    st.shop = [POOL_BY_ID['en_hush'], null, null, null, null];
    expect(buy(st, 0, 0).ok).toBe(true);
    expect(p.handSpells).toHaveLength(1);
    expect(cast(st, 0, 0).ok).toBe(true);
    expect(p.handSpells).toHaveLength(0);
    expect(p.pendingSpells).toHaveLength(1);
    p.handSpells = [POOL_BY_ID['en_hush']];
    const fundsBefore = p.funds;
    expect(sellSpell(st, 0, 0).ok).toBe(true);
    expect(p.handSpells).toHaveLength(0);
    expect(p.funds).toBe(fundsBefore); // 法术卖出不返还资金
  });

  it('刷新扣 2 资金；购买经验 4 资金并从 1 级升到 2 级', () => {
    const st = createMatch(9);
    const p = st.players[0];
    p.funds = 20;
    p.level = 1;
    p.xp = 0;
    expect(reroll(st, 0, mulberry32(1)).ok).toBe(true);
    expect(p.funds).toBe(18);
    expect(buyXp(st, 0).ok).toBe(true);
    expect(p.funds).toBe(14);
    expect(p.level).toBe(2);
    p.funds = 0;
    expect(reroll(st, 0, mulberry32(1)).ok).toBe(false);
    expect(buyXp(st, 0).ok).toBe(false);
  });

  it('稀有度只由等级解锁：1 级只出 N，2 级起出 R，4 级起出 SR，6 级起出 UR', () => {
    const st = createMatch(17);
    st.bannedFaction = 'purple';
    const p = st.players[0];
    const seen = new Set<string>();
    const rng = mulberry32(2026);
    for (const [level, allowed] of [
      [1, ['N']],
      [2, ['N', 'R']],
      [4, ['N', 'R', 'SR']],
      [6, ['N', 'R', 'SR', 'UR']],
    ] as [number, string[]][]) {
      p.level = level;
      let sawAnyRarity = new Set<string>();
      for (let i = 0; i < 120; i++) {
        rollShop(st, 0, rng);
        for (const c of st.shop) {
          if (!c) continue;
          expect(allowed).toContain(c.rarity);
          sawAnyRarity.add(c.rarity);
          seen.add(c.rarity);
        }
      }
      if (level === 1) expect([...sawAnyRarity]).toEqual(['N']);
    }
    expect(seen.has('SR')).toBe(true);
    expect(seen.has('UR')).toBe(true);
  });

  it('同一次商店刷新不会出现重复卡牌', () => {
    const st = createMatch(19);
    st.players[0].level = 8;
    const rng = mulberry32(77);
    for (let i = 0; i < 40; i++) {
      rollShop(st, 0, rng);
      const ids = st.shop.filter((c): c is NonNullable<typeof c> => !!c).map((c) => c.id);
      expect(new Set(ids).size).toBe(ids.length);
    }
  });

  it('1 级场上上限为 4，满员后无法再上场', () => {
    const st = createMatch(13);
    const p = st.players[0];
    p.level = 1;
    p.field = [0, 1, 2, 3].map((c) => unit({ row: 0, col: c }));
    p.bench = [unit({ uid: 'need place' })];
    expect(place(st, 0, 'need place', 1, 0).ok).toBe(false);
  });
});

describe('合演 · 英雄技能', () => {
  it('和泉渚：2 资金 → 桃色角色 +100/+100 永久光环（可叠加）', () => {
    const st = createMatch(11);
    const p = st.players[0];
    p.heroId = 'hero_nagisa';
    p.funds = 10;
    p.auraByFaction = {};
    expect(activateHeroSkill(st, 0).ok).toBe(true);
    expect(p.funds).toBe(8);
    expect(p.auraByFaction?.red).toEqual({ atk: 100, def: 100 });
    expect(activateHeroSkill(st, 0).ok).toBe(true);
    expect(p.funds).toBe(6);
    expect(p.auraByFaction?.red).toEqual({ atk: 200, def: 200 });
    expect(computeTeamBonus(p).factionAtk.red).toBe(200);
  });

  it('天隙凛音：1 资金 → 选 1 友方休止并 +500/+500', () => {
    const st = createMatch(12);
    const p = st.players[0];
    p.heroId = 'hero_rinne';
    p.funds = 5;
    const u = unit({ uid: 't1', cardId: 'en_peach_idol' });
    p.field = [u];
    expect(activateHeroSkill(st, 0).ok).toBe(false); // 未选目标
    expect(activateHeroSkill(st, 0, 't1').ok).toBe(true);
    expect(u.resting).toBe(true);
    expect(u.atk).toBe(900); // 400 + 500
    expect(u.def).toBe(900);
    expect(p.funds).toBe(4);
  });

  it('月城澪：0 资金 → 扣 200 气场换 1 资金', () => {
    const st = createMatch(14);
    const p = st.players[0];
    p.heroId = 'hero_mio';
    p.funds = 2;
    p.aura = 12000;
    expect(activateHeroSkill(st, 0).ok).toBe(true);
    expect(p.funds).toBe(3);
    expect(p.aura).toBe(11800);
  });

  it('神宫寺其方：被动，招募阶段开始获得一张法术', () => {
    const st = createMatch(21, Array(8).fill('hero_kihou'));
    st.bannedFaction = 'red';
    const p = st.players[0];
    p.handSpells = [];
    startRecruitPhase(st, mulberry32(1));
    expect(p.handSpells).toHaveLength(1);
    expect(p.handSpells[0].type).toBe('instant');
  });
});

describe('合演 · 战斗规则', () => {
  it('休止：不主动攻击，但被攻击时按舞台能力反伤（可反杀）', () => {
    const A = makePlayer(0, 'hero_mio');
    const B = makePlayer(1, 'hero_mio');
    A.field = [unit({ atk: 500, def: 2000, resting: true })];
    B.field = [unit({ atk: 800, def: 600, resting: false })];
    const out = runCombat(A, B, mulberry32(3));
    expect(out.winnerSide).toBe(0);
    expect(out.survivors[0]).toHaveLength(1);
    expect(out.survivors[1]).toHaveLength(0);
    expect(out.heroDamage).toEqual([0, 500]); // 反伤打死对面，余力 500 溢出
  });

  it('聚光（合演语义）：嘲讽——优先于前排被选中', () => {
    const foe = [
      bu({ uid: 'front', row: 0, col: 0 }),
      bu({ uid: 'backLit', row: 1, col: 0, keywords: ['spotlight'] }),
    ];
    const attacker = bu({ keywords: [] });
    expect(pickTarget(foe, attacker)?.uid).toBe('backLit');
  });

  it('破防：超过目标剩余舞台经验的伤害溢出打向对方企划人气场', () => {
    const A = makePlayer(0, 'hero_mio');
    const B = makePlayer(1, 'hero_mio');
    A.field = [unit({ atk: 1000, def: 1000, keywords: ['pierce'] })];
    B.field = [unit({ atk: 100, def: 400 })];
    const out = runCombat(A, B, mulberry32(1));
    expect(out.winnerSide).toBe(0);
    expect(out.survivors[1]).toHaveLength(0);
    // 余力 1000 + 破防溢出 (1000-400)=600
    expect(out.heroDamage).toEqual([0, 1600]);
  });

  it('快闪：攻击一次后离场（非破坏，不触发谢幕）', () => {
    const A = makePlayer(0, 'hero_mio');
    const B = makePlayer(1, 'hero_mio');
    A.field = [unit({ atk: 800, def: 800, keywords: ['flash'], onDeath: { k: 'healHero', n: 999 } })];
    B.field = [unit({ atk: 100, def: 3000 })];
    const out = runCombat(A, B, mulberry32(1));
    expect(out.survivors[0]).toHaveLength(0); // 快闪攻击后离场
    expect(out.auraHeal[0]).toBe(0); // 未触发谢幕（否则会有 999 回复）
    expect(out.winnerSide).toBe(1);
  });

  it('迷人：攻击造成伤害后为己方企划人回复等量气场', () => {
    const A = makePlayer(0, 'hero_mio');
    const B = makePlayer(1, 'hero_mio');
    A.field = [unit({ atk: 600, def: 800, keywords: ['charm'] })];
    B.field = [unit({ atk: 100, def: 600 })];
    const out = runCombat(A, B, mulberry32(1));
    expect(out.winnerSide).toBe(0);
    expect(out.auraHeal[0]).toBe(600);
  });

  it('清场后余力溢出扣减对方气场（applyCombatResult）', () => {
    const A = makePlayer(0, 'hero_mio');
    const B = makePlayer(1, 'hero_mio');
    A.field = [0, 1, 2].map((c) => unit({ atk: 1000, def: 1000, row: 0, col: c }));
    B.field = [unit({ atk: 100, def: 100 })];
    const out = runCombat(A, B, mulberry32(5));
    expect(out.winnerSide).toBe(0);
    expect(out.heroDamage).toEqual([0, 3000]);
    applyCombatResult(A, B, out);
    expect(A.aura).toBe(12000);
    expect(B.aura).toBe(9000);
  });

  it('即兴法术在开场结算：增益己方 / 治疗气场', () => {
    const A = makePlayer(0, 'hero_mio');
    const B = makePlayer(1, 'hero_mio');
    A.field = [unit({ atk: 500, def: 1000 })];
    A.pendingSpells = [POOL_BY_ID['en_encore'], POOL_BY_ID['en_peach_song']];
    B.field = [];
    const out = runCombat(A, B, mulberry32(7));
    expect(out.survivors[0][0].atk).toBe(800); // 安可 +300
    expect(out.auraHeal[0]).toBe(800); // 献给你的歌回复 800
    expect(out.heroDamage).toEqual([0, 800]);
    applyCombatResult(A, B, out);
    expect(A.pendingSpells).toHaveLength(0);
    expect(A.aura).toBe(12000 + 800);
    expect(B.aura).toBe(11200);
  });
});

describe('合演 · 羁绊协议叠层与阈值', () => {
  it('按其已叠层数给额外效果：2 层 / 4 层累加；组合标记另计', () => {
    const p = makePlayer(0, 'hero_nagisa');
    p.protocols = { [factionKey('red')]: 2 };
    let b = computeTeamBonus(p);
    expect(b.flatAtk).toBe(100);
    expect(b.flatDef).toBe(100);

    p.protocols[factionKey('red')] = 4;
    b = computeTeamBonus(p);
    expect(b.flatAtk).toBe(300); // 100 + 200
    expect(b.flatDef).toBe(300);

    p.protocols = { [comboKey('unsettled weather')]: 2 };
    b = computeTeamBonus(p);
    expect(b.flatAtk).toBe(200);
    expect(b.flatDef).toBe(200);
  });

  it('协议阈值加值进入战斗单位（桃 2 层 → 红卡 +100/+100）', () => {
    const A = makePlayer(0, 'hero_mio');
    const B = makePlayer(1, 'hero_mio');
    A.protocols = { [factionKey('red')]: 2 };
    A.field = [unit({ cardId: 'en_peach_idol' })]; // 桃 400/400
    B.field = [];
    const out = runCombat(A, B, mulberry32(3));
    expect(out.survivors[0][0].atk).toBe(500);
    expect(out.survivors[0][0].def).toBe(500);
    expect(out.heroDamage).toEqual([0, 500]);
  });
});

describe('合演 · 8 人淘汰自走（全 AI 回归）', () => {
  it('能在有限轮次内决出冠军并给出 1..8 完整名次', () => {
    for (const seed of [42, 7, 2026]) {
      const s = simulateMatch(seed);
      expect(s.rounds).toBeGreaterThan(0);
      expect(s.rounds).toBeLessThanOrEqual(40);
      expect([...s.ranks].sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
      expect(s.ranks[s.winnerSeat]).toBe(1);
    }
  });
});

describe('合演 · 卡池 v0.2（60 张）', () => {
  it('中立 16 / 四色各 11，稀有度上限 UR，KEY 为独立标记而非稀有度', () => {
    expect(POOL).toHaveLength(60);
    const byFaction: Record<string, number> = { white: 0, red: 0, yellow: 0, blue: 0, purple: 0 };
    for (const c of POOL) byFaction[c.faction] += 1;
    expect(byFaction).toEqual({ white: 16, red: 11, yellow: 11, blue: 11, purple: 11 });
    expect(POOL.every((c) => ['N', 'R', 'SR', 'UR'].includes(c.rarity))).toBe(true);
    expect(POOL.every((c) => c.text.trim().length > 0)).toBe(true);
    const keys = POOL.filter((c) => c.key);
    expect(keys.length).toBeGreaterThanOrEqual(3);
    expect(keys.every((c) => ['UR', 'SR', 'R', 'N'].includes(c.rarity))).toBe(true);
    const ids = new Set(POOL.map((c) => c.id));
    expect(ids.size).toBe(POOL.length);
  });

  it('两张组合标记均已有足够成员可凑出 3 层阈值', () => {
    const unsettled = POOL.filter((c) => c.combo === 'unsettled weather');
    const stars = POOL.filter((c) => c.combo === 'starlit overture');
    expect(unsettled.length).toBeGreaterThanOrEqual(3);
    expect(stars.length).toBeGreaterThanOrEqual(3);
  });

  it('角色 / 即兴均备，四色都有法术', () => {
    expect(POOL.some((c) => c.type === 'character')).toBe(true);
    expect(POOL.some((c) => c.type === 'instant')).toBe(true);
    for (const f of ['red', 'yellow', 'blue', 'purple', 'white'] as const) {
      expect(POOL.some((c) => c.faction === f && c.type === 'instant')).toBe(true);
    }
  });
});

describe('合演 · 共演现成卡面替换批次', () => {
  it('55 张卡沿用共演现成卡面（artCardId 均存在且不重复），其余 5 张通用角色用程序化舞台插画；全明星主唱替换原 I=We', () => {
    const coopIds = new Set(CARDS.map((c) => c.id));
    const withArt = POOL.filter((c) => c.artCardId);
    expect(withArt.length).toBe(55);
    const artIds = withArt.map((c) => c.artCardId!);
    expect(new Set(artIds).size).toBe(55);
    for (const c of withArt) {
      expect(coopIds.has(c.artCardId!)).toBe(true);
      const coop = CARDS.find((x) => x.id === c.artCardId)!;
      expect(c.faction).toBe(coop.color);
      expect(c.name).toBe(coop.name);
      expect(c.text.length).toBeGreaterThan(0);
    }
    const noArtIds = POOL.filter((c) => !c.artCardId).map((c) => c.id).sort();
    expect(noArtIds).toEqual(['en_baton', 'en_encore_crew', 'en_standing', 'en_star_guard', 'en_star_lead'].sort());
    expect(POOL_BY_ID.en_star_lead).toMatchObject({ name: '全明星主唱', faction: 'white', rarity: 'UR', key: true });
    expect(artIds).not.toContain('i_we');
  });
});
