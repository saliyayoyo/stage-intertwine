import { afterEach, describe, expect, it } from 'vitest';
import { applyAction, createGame, makeUnitFromDef } from '../src/game/engine';
import { CARD_MAP, CARDS, MAX_AURA, buildDemoDeck, cardsForHero, isCardInHeroPool, validateDeck } from '../src/game/data';
import { tourCardInfo } from '../src/game/tour';
import {
  completeStoryEpisode,
  emptyStoryProgress,
  episodeNumber,
  episodesForAgency,
  episodesForHero,
  getEpisode,
  loadStoryProgress,
  restartStoryEpisode,
  saveStoryProgress,
  validateStoryData,
} from '../src/game/story';
import { isStoryCardUnlocked, loadUnlockedStoryCardIds, unlockedStoryCardIds } from '../src/game/storyUnlock';
import type { GameAction, GameState } from '../src/game/types';

function expectOk(state: GameState, action: GameAction): GameState {
  const res = applyAction(state, action);
  expect(res.ok, res.ok ? '' : res.error).toBe(true);
  if (!res.ok) throw new Error(res.error);
  return res.state;
}

function blank(): GameState {
  let s = createGame(['hero_mio', 'hero_kihou'], 20270102);
  for (let i = 0; i < 3; i++) s = expectOk(s, { type: 'MULLIGAN', cardUids: [] });
  s.turnNumber = 10;
  s.active = 0;
  s.phase = 'playing';
  s.pending = null;
  s.mulligan = null;
  s.winner = null;
  for (const pi of [0, 1] as const) {
    const p = s.players[pi];
    p.aura = MAX_AURA;
    p.deck = Array.from({ length: 20 }, (_, i) => ({ uid: `d${pi}_${i}`, cardId: 'white_trainee_rin', owner: pi }));
    p.hand = [];
    p.backstage = [];
    p.banished = [];
    p.units = [null, null, null, null];
    p.programs = [null, null, null, null];
    p.field = null;
    p.normalSummonUsed = false;
  }
  return s;
}

const originalStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
function mockStorage() {
  const store = new Map<string, string>();
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (k: string) => (store.has(k) ? store.get(k) ?? null : null),
      setItem: (k: string, v: string) => store.set(k, String(v)),
      removeItem: (k: string) => store.delete(k),
    },
  });
  return store;
}

afterEach(() => {
  if (originalStorage) Object.defineProperty(globalThis, 'localStorage', originalStorage);
  else delete (globalThis as { localStorage?: unknown }).localStorage;
});

describe('《月城澪篇 01》个人线剧集与剧情解锁卡【试唱-月城澪】', () => {
  it('剧集数据自检通过，归属 990 第 01 期，同时属于月城澪与桐生茜两位个人线，内容覆盖指定剧情要素', () => {
    expect(validateStoryData()).toEqual([]);
    const ep = getEpisode('ep_990_mio_01');
    expect(ep).toBeTruthy();
    expect(ep!.title).toBe('月城澪篇 01');
    expect(episodesForAgency('agency_990')).toHaveLength(1);
    expect(episodeNumber(ep!)).toBe(1);
    expect(episodesForHero('hero_mio').map((e) => e.id)).toContain(ep!.id);
    expect(episodesForHero('hero_akane').map((e) => e.id)).toContain(ep!.id);

    const fullText = ep!.lines.map((l) => l.text).join('');
    // 要素 1：制作人科制作人看试唱/清唱被吸引、递交入社申请
    expect(fullText).toContain('制作人科');
    expect(fullText).toMatch(/清唱|试唱/);
    expect(fullText).toContain('入社申请表');
    // 要素 2：这一届新人只有月城澪、桐生茜与制作人三人
    expect(fullText).toContain('一共三个');
    expect(fullText).toContain('桐生茜');
    // 要素 3：前辈半年后毕业
    expect(fullText).toMatch(/六月份就毕业|半年后|半年/);
    // 首集伏笔留白（用户改稿将直白组合名剧透收为结尾留白，此处仅校验首集三要素与合法收尾）
    expect(ep!.lines.at(-1)!.text.length).toBeGreaterThan(0);
    // 演员表完整（制作人无立绘在台词姓名牌发声，两位偶像有立绘）
    expect(ep!.cast).toEqual(expect.arrayContaining(['producer', 'mio', 'akane']));
  });

  it('人设与表情差分覆盖：月城澪温柔白月光、桐生茜冷静傲娇，两人均使用多种表情差分立绘', () => {
    const ep = getEpisode('ep_990_mio_01')!;
    const mioLines = ep.lines.filter((l) => l.speaker === 'mio');
    const akaneLines = ep.lines.filter((l) => l.speaker === 'akane');
    const mioExprs = new Set(mioLines.map((l) => l.expr).filter(Boolean));
    const akaneExprs = new Set(akaneLines.map((l) => l.expr).filter(Boolean));
    expect(mioExprs.size).toBeGreaterThanOrEqual(5);
    expect(akaneExprs.size).toBeGreaterThanOrEqual(6);
    expect(mioExprs.has('shy')).toBe(true);
    expect(akaneExprs.has('tsun')).toBe(true);
    expect(akaneExprs.has('shy')).toBe(true);
    const mioText = mioLines.map((l) => l.text).join('');
    const akaneText = akaneLines.map((l) => l.text).join('');
    expect(mioText).toContain('谢谢');
    expect(akaneText).toContain('顺路');
    expect(validateStoryData()).toEqual([]);
  });

  it('默认未解锁 → 首次完整看完解锁 → 重温（重新放映）不会重新锁回 → 刷新 localStorage 持久化保留', () => {
    const ep = getEpisode('ep_990_mio_01')!;
    const card = CARD_MAP.mio_trial_song;
    expect(card.unlockEpisodeId).toBe(ep.id);

    const initial = emptyStoryProgress();
    expect(isStoryCardUnlocked(card, initial.completedEver)).toBe(false);

    const store = mockStorage();
    const completed = completeStoryEpisode(initial, ep);
    saveStoryProgress(completed);
    expect(isStoryCardUnlocked(card, completed.completedEver)).toBe(true);
    expect(loadUnlockedStoryCardIds()).toContain('mio_trial_song');

    // 重温并重置放映状态：completed 状态标记被清掉，但 completedEver 永不清除，卡保持已解锁
    const restarted = restartStoryEpisode(completed, ep.id);
    expect(restarted.completed).toEqual([]);
    expect(restarted.completedEver).toContain(ep.id);
    saveStoryProgress(restarted);
    const reloaded = loadStoryProgress();
    expect(isStoryCardUnlocked(card, reloaded.completedEver)).toBe(true);
    expect(unlockedStoryCardIds(reloaded)).toEqual(['mio_trial_song']);
    void store;
  });

  it('卡牌规格：苍色角色 UR KEY 1000/1000 月城澪专属，专属池 9 张，独立巡演面齐备', () => {
    const def = CARD_MAP.mio_trial_song;
    expect(def).toMatchObject({
      name: '试唱-月城澪',
      color: 'blue',
      scope: 'character',
      heroId: 'hero_mio',
      type: 'character',
      rarity: 'UR',
      key: true,
      atk: 1000,
      def: 1000,
    });
    expect(isCardInHeroPool(def, 'hero_mio')).toBe(true);
    expect(isCardInHeroPool(def, 'hero_akane')).toBe(false);
    expect(cardsForHero('hero_mio').filter((c) => c.scope === 'character')).toHaveLength(9);
    expect(CARDS).toHaveLength(175);
    expect(tourCardInfo('mio_trial_song')).toBeTruthy();
  });

  it('登场随机给 1 张苍色角色卡（卡池生成不消耗牌库）；被破坏谢幕再给 1 张；被弹手回手（非破坏）不触发谢幕', () => {
    // 1. 登场：生成 1 张蓝色角色卡进手牌，牌库 20 张不变
    let s = blank();
    const c = { uid: 'trial1', cardId: 'mio_trial_song', owner: 0 as const };
    s.players[0].hand = [c];
    s = expectOk(s, { type: 'SUMMON', handUid: 'trial1', slot: 0, position: 'defense' });
    expect(s.players[0].hand).toHaveLength(1);
    const summonedCardId = s.players[0].hand[0]!.cardId;
    expect(CARD_MAP[summonedCardId].color).toBe('blue');
    expect(CARD_MAP[summonedCardId].type).toBe('character');
    expect(s.players[0].deck).toHaveLength(20); // 不消耗牌库

    // 2. 谢幕：被对手高攻单位战斗破坏时，再生成 1 张苍色角色卡（本体进后台）
    s.active = 1;
    s.players[1].units[0] = makeUnitFromDef('blue_harmony_cheng', 1, 'foe', {
      position: 'attack',
      baseAtk: 2500,
      enteredTurn: 0,
    });
    s = expectOk(s, { type: 'DECLARE_ATTACK', attackerUid: 'foe', targetUid: s.players[0].units[0]!.uid });
    expect(s.players[0].units[0]).toBeNull(); // 已被破坏离场
    expect(s.players[0].backstage.some((x) => x.cardId === 'mio_trial_song')).toBe(true);
    expect(s.players[0].hand).toHaveLength(2); // 登场 1 张 + 谢幕 1 张
    expect(CARD_MAP[s.players[0].hand[1]!.cardId].color).toBe('blue');
    expect(CARD_MAP[s.players[0].hand[1]!.cardId].type).toBe('character');

    // 3. 非破坏离场（用「临时撤场」弹回手牌）：不触发谢幕，只拿回本体
    let s2 = blank();
    s2.players[0].units[0] = makeUnitFromDef('mio_trial_song', 0, 'trial2', { enteredTurn: 0 });
    const exit = { uid: 'exit1', cardId: 'neutral_temp_exit', owner: 0 as const };
    s2.players[0].hand = [exit];
    s2 = expectOk(s2, { type: 'CAST_SPELL', handUid: 'exit1' });
    expect(s2.pending?.kind).toBe('select_target');
    s2 = expectOk(s2, { type: 'RESOLVE_PENDING', uid: 'trial2' });
    expect(s2.players[0].units[0]).toBeNull();
    expect(s2.players[0].hand).toHaveLength(1); // 只有弹回的本体（「临时撤场」进了后台）
    expect(s2.players[0].hand[0]!.cardId).toBe('mio_trial_song');
  });

  it('构筑解锁拦截与 KEY 限 1：未解锁时禁止入组且默认演示卡组不含它，解锁后可带 1 张不可带 2 张', () => {
    const base = buildDemoDeck('hero_mio');
    expect(base).not.toContain('mio_trial_song');
    expect(validateDeck('hero_mio', base, { unlockedStoryCardIds: [] }).ok).toBe(true);

    // 把 1 张非 KEY 卡替换为 mio_trial_song：未解锁列表下报错，解锁列表下通过
    const nonKeyIdx = base.findIndex((cid) => !CARD_MAP[cid]?.key);
    const withTrial = base.map((cid, i) => (i === nonKeyIdx ? 'mio_trial_song' : cid));
    const locked = validateDeck('hero_mio', withTrial, { unlockedStoryCardIds: [] });
    expect(locked.ok).toBe(false);
    expect(locked.errors.join(' ')).toContain('月城澪篇 01');
    expect(validateDeck('hero_mio', withTrial, { unlockedStoryCardIds: ['mio_trial_song'] }).ok).toBe(true);

    // 解锁状态下放 2 张仍受 KEY 同名限 1 拦截
    const anotherIdx = withTrial.findIndex((cid, i) => i !== nonKeyIdx && !CARD_MAP[cid]?.key);
    const withTwo = withTrial.map((cid, i) => (i === anotherIdx ? 'mio_trial_song' : cid));
    expect(validateDeck('hero_mio', withTwo, { unlockedStoryCardIds: ['mio_trial_song'] }).ok).toBe(false);
  });

  it('巡演面归属明星档解锁，高稀有度总数 78 张（51 SR + 27 UR）', () => {
    expect(CARDS.filter((c) => c.rarity === 'UR')).toHaveLength(27);
    expect(CARDS.filter((c) => c.rarity === 'SR')).toHaveLength(51);
    expect(CARDS.filter((c) => c.rarity === 'UR' || c.rarity === 'SR')).toHaveLength(78);
  });
});
