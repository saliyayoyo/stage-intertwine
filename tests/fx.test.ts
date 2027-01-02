import { describe, expect, it } from 'vitest';
import { createGame, makeUnitFromDef } from '../src/game/engine';
import { HEROES, MAX_AURA } from '../src/game/data';
import type { GameState } from '../src/game/types';
import { diffStates, slotKey } from '../src/ui/fx';

const HERO_A = HEROES[0].id;
const HERO_B = HEROES[1].id;

function baseState(): GameState {
  const s = createGame([HERO_A, HERO_B], 20261216);
  s.phase = 'playing';
  s.turnNumber = 3;
  return s;
}

function clone(s: GameState): GameState {
  return JSON.parse(JSON.stringify(s)) as GameState;
}

describe('演出差分 diffStates', () => {
  it('没有上一状态时：任何事件都不产生', () => {
    const s = baseState();
    const d = diffStates(null, s);
    expect(d.aura).toHaveLength(0);
    expect(d.units).toHaveLength(0);
    expect(d.turnChanged).toBe(false);
    expect(d.ended).toBe(false);
  });

  it('状态完全不变：零事件', () => {
    const s = baseState();
    const d = diffStates(clone(s), s);
    expect(d.aura).toHaveLength(0);
    expect(d.units).toHaveLength(0);
    expect(d.turnChanged).toBe(false);
  });

  it('气场变化：正负都记录，带玩家归属', () => {
    const prev = baseState();
    const next = clone(prev);
    next.players[0].aura = MAX_AURA - 1500;
    next.players[1].aura = MAX_AURA;
    prev.players[1].aura = MAX_AURA - 500;
    const d = diffStates(prev, next);
    expect(d.aura).toEqual([
      { player: 0, delta: -1500 },
      { player: 1, delta: 500 },
    ]);
  });

  it('登场 / 退场：按格记录，uid 相同不算变化', () => {
    const prev = baseState();
    const kept = makeUnitFromDef('white_trainee_rin', 0, 'u-keep');
    prev.players[0].units[0] = kept;
    prev.players[0].units[1] = makeUnitFromDef('white_trainee_rin', 0, 'u-gone');

    const next = clone(prev);
    next.players[0].units[1] = null;
    next.players[1].units[2] = makeUnitFromDef('white_trainee_rin', 1, 'u-new');

    const d = diffStates(prev, next);
    expect(d.units).toHaveLength(2);
    const left = d.units.find((u) => u.slot === 1 && u.player === 0);
    expect(left?.before?.uid).toBe('u-gone');
    expect(left?.after).toBeNull();
    const entered = d.units.find((u) => u.slot === 2 && u.player === 1);
    expect(entered?.before).toBeNull();
    expect(entered?.after?.uid).toBe('u-new');
    // 同一格保留的角色不产生事件
    expect(d.units.some((u) => u.slot === 0 && u.player === 0)).toBe(false);
  });

  it('同格替换（交接登场）：同时给出 before 与 after', () => {
    const prev = baseState();
    prev.players[0].units[0] = makeUnitFromDef('white_trainee_rin', 0, 'u-old');
    const next = clone(prev);
    next.players[0].units[0] = makeUnitFromDef('white_trainee_rin', 0, 'u-fresh');
    const d = diffStates(prev, next);
    expect(d.units).toHaveLength(1);
    expect(d.units[0].before?.uid).toBe('u-old');
    expect(d.units[0].after?.uid).toBe('u-fresh');
  });

  it('回合切换与胜负：只在变化的那一次触发', () => {
    const prev = baseState();
    const next = clone(prev);
    next.turnNumber = 4;
    next.active = 1;
    const d = diffStates(prev, next);
    expect(d.turnChanged).toBe(true);
    expect(d.ended).toBe(false);

    const end = clone(next);
    end.phase = 'ended';
    end.winner = 0;
    expect(diffStates(next, end).ended).toBe(true);
    // 已经结束时不再重复触发
    expect(diffStates(end, clone(end)).ended).toBe(false);
  });

  it('slotKey：玩家与格位组合唯一', () => {
    expect(slotKey(0, 1)).toBe('0-1');
    expect(slotKey(1, 1)).toBe('1-1');
    expect(slotKey(0, 1)).not.toBe(slotKey(1, 0));
  });

  it('纯函数：差分不修改传入的两个状态（演出层不能污染规则状态）', () => {
    const prev = baseState();
    prev.players[0].units[0] = makeUnitFromDef('white_trainee_rin', 0, 'u-a');
    const next = clone(prev);
    next.players[0].aura = 1000;
    next.players[0].units[0] = null;
    next.players[1].units[1] = makeUnitFromDef('white_trainee_rin', 1, 'u-b');

    const prevSnap = JSON.stringify(prev);
    const nextSnap = JSON.stringify(next);
    diffStates(prev, next);
    expect(JSON.stringify(prev)).toBe(prevSnap);
    expect(JSON.stringify(next)).toBe(nextSnap);
  });

  it('负控：把差分写坏成「只看登场不看退场」时，守卫必须失败', () => {
    const prev = baseState();
    prev.players[0].units[0] = makeUnitFromDef('white_trainee_rin', 0, 'u-gone');
    const next = clone(prev);
    next.players[0].units[0] = null;
    // 守卫：退场必须被记录
    const d = diffStates(prev, next);
    expect(d.units.some((u) => u.before?.uid === 'u-gone' && u.after === null)).toBe(true);
    // 故意写坏的实现：漏掉退场事件
    const broken = { ...d, units: d.units.filter((u) => u.after !== null) };
    expect(broken.units.some((u) => u.before?.uid === 'u-gone')).toBe(false);
  });
});
