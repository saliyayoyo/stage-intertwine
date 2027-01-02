import { useMemo, useRef, useState } from 'react';
import { Icon } from './Icon';
import { CardFace } from './CardFace';
import { ensembleCardView, ensembleUnitView } from '../game/ensemble/cardView';
import {
  BUY_XP_COST,
  FACTION_LABEL,
  FIELD_CAP_BY_LEVEL,
  HERO_BY_ID,
  RARITY_UNLOCK_LEVEL,
  REROLL_COST,
  SPELL_SELL_FUNDS,
  UNIT_BUY_COST,
  UNIT_SELL_FUNDS,
  activateHeroSkill,
  aiTakeTurn,
  battlePhaseDetailed,
  buy,
  buyXp,
  cast,
  computeFinalRanks,
  createMatchForHero,
  heroesFor,
  move,
  mulberry32,
  place,
  reroll,
  sell,
  sellSpell,
  startRecruitPhase,
  type BattleRoundReport,
  type EnsembleCardDef,
  type EnsembleState,
  type Faction,
  type OwnedUnit,
  type Rng,
} from '../game/ensemble';

type Phase = 'setup' | 'recruit' | 'battle' | 'result';
type Selection =
  | { kind: 'bench'; uid: string }
  | { kind: 'field'; uid: string }
  | { kind: 'spell'; index: number }
  | null;

export function EnsembleScreen({ onBack }: { onBack: () => void }) {
  const [seed, setSeed] = useState(() => (Date.now() % 2147483647) || 2026);
  const [phase, setPhase] = useState<Phase>('setup');
  const [heroId, setHeroId] = useState<string | null>(null);
  const [state, setState] = useState<EnsembleState | null>(null);
  const [, setTick] = useState(0);
  const rngRef = useRef<Rng | null>(null);
  const [report, setReport] = useState<BattleRoundReport | null>(null);
  const [selection, setSelection] = useState<Selection>(null);
  const [toast, setToast] = useState<string | null>(null);
  const bump = () => setTick((t) => t + 1);

  const preview = useMemo(() => {
    const st = createMatchForHero(seed, '');
    return { banned: st.bannedFaction as Faction, heroes: heroesFor(st.bannedFaction) };
  }, [seed]);

  const startMatch = (chosen: string) => {
    const st = createMatchForHero(seed, chosen);
    const rng = mulberry32((seed ^ 0x51ed270b) >>> 0);
    rngRef.current = rng;
    startRecruitPhase(st, rng);
    setState(st);
    setHeroId(chosen);
    setSelection(null);
    setReport(null);
    setToast(null);
    setPhase('recruit');
    bump();
  };

  const newSetup = () => {
    setSeed((s) => (s * 1664525 + 1013904223) % 2147483647);
    setHeroId(null);
    setState(null);
    setReport(null);
    setSelection(null);
    setToast(null);
    setPhase('setup');
  };

  const say = (msg: string) => setToast(msg);

  // ───────────── 招募期操作 ─────────────
  const handleBuy = (index: number) => {
    if (!state) return;
    const r = buy(state, 0, index);
    if (!r.ok) return say(r.reason ?? '无法购买');
    const c = state.shop[index];
    say(c ? `已招募「${c.name}」（${UNIT_BUY_COST} 资金）` : '已购买');
    bump();
  };

  const handleReroll = () => {
    if (!state || !rngRef.current) return;
    const r = reroll(state, 0, rngRef.current);
    if (!r.ok) return say(r.reason ?? '无法刷新');
    setSelection(null);
    say(`已刷新商店（${REROLL_COST} 资金）`);
    bump();
  };

  const handleBuyXp = () => {
    if (!state) return;
    const before = state.players[0].level;
    const r = buyXp(state, 0);
    if (!r.ok) return say(r.reason ?? '无法购买经验');
    const after = state.players[0].level;
    say(after > before ? `应援等级提升至 Lv.${after}（解锁更高稀有度与更多格子）` : '经验 +4');
    bump();
  };

  const handleSlot = (row: 0 | 1, col: number) => {
    if (!state) return;
    const me = state.players[0];
    const occ = me.field.find((u) => u.row === row && u.col === col);
    if (selection?.kind === 'bench') {
      const r = place(state, 0, selection.uid, row, col);
      if (!r.ok) return say(r.reason ?? '无法上场');
      setSelection(null);
      say('已上场：己方阵营 / 组合协议 +1 层');
      bump();
      return;
    }
    if (selection?.kind === 'field') {
      if (occ && occ.uid === selection.uid) {
        setSelection(null);
        return;
      }
      const r = move(state, 0, selection.uid, row, col);
      if (!r.ok) return say(r.reason ?? '无法移动');
      setSelection(null);
      say(occ ? '已交换站位' : '已移动');
      bump();
      return;
    }
    if (occ) {
      setSelection({ kind: 'field', uid: occ.uid });
      setToast(null);
    }
  };

  const handleSell = () => {
    if (!state || !selection) return;
    if (selection.kind === 'spell') {
      const r = sellSpell(state, 0, selection.index);
      if (!r.ok) return say(r.reason ?? '无法卖出');
      setSelection(null);
      say(`已卖出法术（返还 ${SPELL_SELL_FUNDS} 资金）`);
      bump();
      return;
    }
    const r = sell(state, 0, selection.kind, selection.uid);
    if (!r.ok) return say(r.reason ?? '无法卖出');
    setSelection(null);
    say(`已卖出角色（+${UNIT_SELL_FUNDS} 资金，回收 1 层协议）`);
    bump();
  };

  const handleCast = () => {
    if (!state || selection?.kind !== 'spell') return;
    const card = state.players[0].handSpells[selection.index];
    const r = cast(state, 0, selection.index);
    if (!r.ok) return say(r.reason ?? '无法施放');
    setSelection(null);
    say(`「${card?.name ?? '法术'}」已施放：下一场战斗开场生效`);
    bump();
  };

  const handleHero = () => {
    if (!state) return;
    const hero = HERO_BY_ID[state.players[0].heroId];
    if (!hero || hero.skill.kind !== 'active') return say('该英雄技能为被动');
    const target = selection?.kind === 'field' ? selection.uid : undefined;
    const r = activateHeroSkill(state, 0, target);
    if (!r.ok) return say(r.reason ?? '无法发动');
    if (state.players[0].heroId === 'hero_rinne') setSelection(null);
    say(`已发动「${hero.name}」的英雄技能`);
    bump();
  };

  const handleEndRecruit = () => {
    if (!state || !rngRef.current) return;
    const rng = rngRef.current;
    for (const p of state.players) if (p.alive && p.seat !== 0) aiTakeTurn(state, p.seat, rng);
    const rep = battlePhaseDetailed(state, rng);
    setReport(rep);
    setSelection(null);
    setToast(null);
    setPhase('battle');
    bump();
  };

  const handleNextRound = () => {
    if (!state || !rngRef.current) return;
    const me = state.players[0];
    const aliveCount = state.players.filter((p) => p.alive).length;
    if (!me.alive || aliveCount <= 1) {
      setPhase('result');
      return;
    }
    startRecruitPhase(state, rngRef.current);
    setReport(null);
    setSelection(null);
    setToast(null);
    setPhase('recruit');
    bump();
  };

  // ───────────── 渲染 ─────────────
  if (phase === 'setup' || !state) {
    return (
      <div className="subscreen ens-screen">
        <header className="sub-top">
          <div className="sub-top__left">
            <button type="button" className="ghost-btn small icon-gap" onClick={onBack}>
              <Icon name="arrow-left" size={13} /> 返回模式选择
            </button>
            <div className="builder-title">
              <strong>合演 · 自走棋</strong>
              <small>ENSEMBLE · AUTO BATTLE</small>
            </div>
          </div>
          <div className="sub-top__right">
            <span className="ens-banned-chip">
              <Icon name="close" size={11} /> 本局禁用：{preview.banned ? FACTION_LABEL[preview.banned] : '—'}
            </span>
          </div>
        </header>

        <main className="ens-setup">
          <section className="panel ens-setup__intro">
            <span className="eyebrow">8 人淘汰 · 资金 3 买 1 卖 · 升本解锁稀有度</span>
            <h1>选择你的企划人，开始一场 8 人合演</h1>
            <p>
              每局随机禁用四色之一（该色卡牌与该色英雄均不可选）。商店购买角色与即兴法术，编排前 4 / 后 4
              共 8 格舞台；备战结束后自动与其余 7 位企划人对撞，气场归零出局，最后存活者夺冠。
            </p>
            <div className="ens-setup__rules">
              <span><b>3</b> 资金买角色</span>
              <span><b>1</b> 资金卖角色</span>
              <span>法术卖出 <b>0</b> 资金</span>
              <span>休止：不攻击，但被攻击时<b>反伤</b></span>
              <span>羁绊按层数<b>累加</b>增益</span>
            </div>
            <button
              type="button"
              className="ghost-btn small icon-gap"
              onClick={() => {
                setSeed((s) => (s * 48271 + 11) % 2147483647);
                setHeroId(null);
              }}
            >
              <Icon name="refresh" size={12} /> 重新随机禁用颜色
            </button>
          </section>

          <section className="ens-hero-pick">
            <h2>可选英雄（{preview.heroes.length}）</h2>
            <div className="ens-hero-pick__grid">
              {preview.heroes.map((h) => (
                <button
                  key={h.id}
                  type="button"
                  className={`ens-hero-card ens-hero-card--${h.faction} ${heroId === h.id ? 'is-active' : ''}`}
                  onClick={() => setHeroId(h.id)}
                >
                  <span className="ens-hero-card__faction">{FACTION_LABEL[h.faction]}</span>
                  <strong>{h.name}</strong>
                  <small>{h.skill.kind === 'passive' ? '被动' : `主动 · ${h.skill.cost} 资金`}</small>
                  <p>{h.skill.text}</p>
                </button>
              ))}
            </div>
            <button
              type="button"
              className="primary-btn ens-setup__go icon-gap"
              disabled={!heroId}
              onClick={() => heroId && startMatch(heroId)}
            >
              开始合演 <Icon name="arrow-right" size={14} />
            </button>
          </section>
        </main>
      </div>
    );
  }

  const me = state.players[0];
  const hero = HERO_BY_ID[me.heroId];
  const cap = Math.min(8, FIELD_CAP_BY_LEVEL[Math.min(8, me.level)] ?? 4);

  if (phase === 'result') {
    const ranks = computeFinalRanks(state);
    const rank = ranks[0];
    return (
      <div className="subscreen ens-screen">
        <header className="sub-top">
          <div className="sub-top__left">
            <button type="button" className="ghost-btn small icon-gap" onClick={onBack}>
              <Icon name="arrow-left" size={13} /> 返回模式选择
            </button>
            <div className="builder-title">
              <strong>合演结算</strong>
              <small>ENSEMBLE RESULT</small>
            </div>
          </div>
        </header>
        <main className="ens-result">
          <div className="panel ens-result__card">
            <span className="eyebrow">第 {state.round} 轮结束</span>
            <h1>
              {rank === 1 ? '冠军！' : `第 ${rank} 名`}
              <small>{hero?.name ?? ''} · {FACTION_LABEL[(hero?.faction ?? 'white') as Faction]}</small>
            </h1>
            <p>
              {rank === 1
                ? '全场只剩你的舞台还亮着——这一届合演，由你谢幕。'
                : `止步第 ${rank} 名。换个英雄或调整羁绊协议，再来一场。`}
            </p>
            <ul className="ens-result__stats">
              <li><b>{state.round}</b><span>进行轮次</span></li>
              <li><b>{Math.max(0, Math.round(me.aura))}</b><span>剩余气场</span></li>
              <li><b>{me.level}</b><span>应援等级</span></li>
              <li><b>{me.protocols['f:red'] ?? 0}/{me.protocols['f:yellow'] ?? 0}/{me.protocols['f:blue'] ?? 0}/{me.protocols['f:purple'] ?? 0}</b><span>四色协议层</span></li>
            </ul>
            <div className="ens-result__actions">
              <button type="button" className="primary-btn icon-gap" onClick={newSetup}>
                <Icon name="refresh" size={13} /> 再来一局
              </button>
              <button type="button" className="ghost-btn icon-gap" onClick={onBack}>
                <Icon name="arrow-left" size={13} /> 返回模式选择
              </button>
            </div>
          </div>
        </main>
      </div>
    );
  }

  if (phase === 'battle' && report) {
    const myPair = report.pairs.find((p) => p.a === 0 || p.b === 0);
    const iAmA = myPair?.a === 0;
    const oppSeat = myPair ? (iAmA ? myPair.b : myPair.a) : null;
    const opp = oppSeat != null ? state.players[oppSeat] : null;
    const oppHero = opp ? HERO_BY_ID[opp.heroId] : null;
    const dmgToMe = myPair ? myPair.heroDamage[iAmA ? 0 : 1] : 0;
    const dmgToOpp = myPair ? myPair.heroDamage[iAmA ? 1 : 0] : 0;
    const iWon = myPair ? myPair.winnerSide === 0 : false;
    const myBye = report.bye === 0;
    const aliveCount = state.players.filter((p) => p.alive).length;
    return (
      <div className="subscreen ens-screen">
        <header className="sub-top">
          <div className="sub-top__left">
            <button type="button" className="ghost-btn small icon-gap" onClick={onBack}>
              <Icon name="arrow-left" size={13} /> 返回模式选择
            </button>
            <div className="builder-title">
              <strong>第 {state.round} 轮 · 演出结果</strong>
              <small>ENSEMBLE · AUTO BATTLE</small>
            </div>
          </div>
          <div className="sub-top__right">
            <span className="ens-banned-chip"><Icon name="heart" size={11} /> 气场 {Math.max(0, Math.round(me.aura))}</span>
          </div>
        </header>

        <main className="ens-battle">
          <section className="panel ens-battle__mine">
            {myBye ? (
              <>
                <h1>本轮轮空</h1>
                <p>没有匹配到对手，气场小幅损耗（当前 {Math.max(0, Math.round(me.aura))}）。</p>
              </>
            ) : myPair ? (
              <>
                <span className="eyebrow">你的对手</span>
                <h1>
                  {oppHero?.name ?? '对手'}
                  <small>{oppHero ? FACTION_LABEL[oppHero.faction] : ''} · 剩余气场 {Math.max(0, Math.round(opp?.aura ?? 0))}</small>
                </h1>
                <div className={`ens-battle__verdict ${iWon ? 'is-win' : myPair.winnerSide == null ? 'is-draw' : 'is-lose'}`}>
                  {iWon ? '本场胜利' : myPair.winnerSide == null ? '双方清场' : '本场落败'}
                </div>
                <ul className="ens-battle__numbers">
                  <li><b>-{dmgToMe}</b><span>你承受的伤害</span></li>
                  <li><b>-{dmgToOpp}</b><span>对方承受的伤害</span></li>
                  <li><b>{Math.max(0, Math.round(me.aura))}</b><span>你的剩余气场</span></li>
                </ul>
              </>
            ) : (
              <p>本轮没有你的对局记录。</p>
            )}
            <div className="ens-battle__eliminated">
              {aliveCount <= 1
                ? '全场只剩一位企划人——合演即将结束。'
                : `目前存活 ${aliveCount} 人（含你）。`}
            </div>
            <button type="button" className="primary-btn icon-gap" onClick={handleNextRound}>
              {!me.alive || aliveCount <= 1 ? '查看最终结果' : '进入下一轮招募'} <Icon name="arrow-right" size={14} />
            </button>
          </section>

          <section className="panel ens-battle__others">
            <h2>本轮其他对局</h2>
            <ul>
              {report.pairs
                .filter((p) => p.a !== 0 && p.b !== 0)
                .map((p) => {
                  const ha = HERO_BY_ID[state.players[p.a].heroId];
                  const hb = HERO_BY_ID[state.players[p.b].heroId];
                  return (
                    <li key={`${p.a}-${p.b}`}>
                      <span>{ha?.name}</span>
                      <b>{p.heroDamage[0] > 0 || p.heroDamage[1] > 0 ? `${p.heroDamage[0]} : ${p.heroDamage[1]}` : '—'}</b>
                      <span>{hb?.name}</span>
                    </li>
                  );
                })}
            </ul>
          </section>
        </main>
      </div>
    );
  }

  // ───────────── 招募 / 编排界面 ─────────────
  const selectedFieldUid = selection?.kind === 'field' ? selection.uid : null;
  const nextXp = me.level < 8 ? [0, 0, 2, 6, 12, 20, 32, 48, 70][me.level + 1] : 0;
  const heroSkill = hero?.skill;

  return (
    <div className="subscreen ens-screen">
      <header className="sub-top">
        <div className="sub-top__left">
          <button type="button" className="ghost-btn small icon-gap" onClick={onBack}>
            <Icon name="arrow-left" size={13} /> 返回模式选择
          </button>
          <div className="builder-title">
            <strong>合演 · 第 {state.round} 轮</strong>
            <small>ENSEMBLE · 招募与编排</small>
          </div>
        </div>
        <div className="sub-top__right ens-hud">
          <span className="ens-hud__chip"><Icon name="coins" size={12} /> <b>{me.funds}</b> 资金</span>
          <span className="ens-hud__chip"><Icon name="heart" size={12} /> <b>{Math.max(0, Math.round(me.aura))}</b> 气场</span>
          <span className="ens-hud__chip"><Icon name="level" size={12} /> Lv.{me.level}{me.level < 8 ? `（${me.xp}/${nextXp}）` : ''}</span>
          <span className="ens-hud__chip"><Icon name="grid" size={12} /> {me.field.length}/{cap} 上场</span>
          <span className="ens-banned-chip"><Icon name="close" size={11} /> 禁用 {state.bannedFaction ? FACTION_LABEL[state.bannedFaction] : '—'}</span>
        </div>
      </header>

      <main className="ens-main">
        {toast ? <div className="ens-toast" role="status">{toast}</div> : null}

        <div className="ens-layout">
          <section className="panel ens-hero">
            <div className="ens-hero__head">
              <span className={`ens-faction ens-faction--${hero?.faction ?? 'white'}`}>{hero ? FACTION_LABEL[hero.faction] : ''}</span>
              <div>
                <strong>{hero?.name}</strong>
                <small>{heroSkill?.kind === 'passive' ? '被动技能' : `主动技能 · ${heroSkill?.cost ?? 0} 资金`}</small>
              </div>
            </div>
            <p className="ens-hero__skill">{heroSkill?.text}</p>
            {heroSkill?.kind === 'active' ? (
              <button
                type="button"
                className="primary-btn small icon-gap ens-hero__btn"
                disabled={me.funds < heroSkill.cost}
                title={me.heroId === 'hero_rinne' ? '先在场上选中 1 个友方角色，再发动技能' : undefined}
                onClick={handleHero}
              >
                <Icon name="sparkles" size={12} /> 发动技能（{heroSkill.cost} 资金）
              </button>
            ) : (
              <div className="ens-hero__passive"><Icon name="check" size={12} /> 每个招募阶段开始自动获得 1 张法术</div>
            )}
            <div className="ens-hero__hint">
              稀有度解锁：N Lv.{RARITY_UNLOCK_LEVEL.N} / R Lv.{RARITY_UNLOCK_LEVEL.R} / SR Lv.{RARITY_UNLOCK_LEVEL.SR} / UR Lv.{RARITY_UNLOCK_LEVEL.UR}
            </div>
          </section>

          <section className="panel ens-board">
            <div className="ens-board__head">
              <h3>舞台站位 <small>后排保护 · 前排先被选中</small></h3>
              {selection ? (
                <div className="ens-selection">
                  <span>
                    {selection.kind === 'bench' ? '已选手中角色：点击场上格子让它上场' : null}
                    {selection.kind === 'field' ? '已选场上角色：点击另一格移动 / 交换' : null}
                    {selection.kind === 'spell' ? '已选手牌法术：可施放（下场开场生效）或卖出' : null}
                  </span>
                  {selection.kind === 'spell' ? (
                    <button type="button" className="primary-btn small icon-gap" onClick={handleCast}>
                      <Icon name="sparkles" size={11} /> 施放
                    </button>
                  ) : null}
                  <button type="button" className="ghost-btn small icon-gap" onClick={handleSell}>
                    <Icon name="coins" size={11} /> 卖出 {selection.kind === 'spell' ? `(+${SPELL_SELL_FUNDS})` : `(+${UNIT_SELL_FUNDS})`}
                  </button>
                  <button type="button" className="ghost-btn small" onClick={() => setSelection(null)}>取消</button>
                </div>
              ) : (
                <span className="ens-board__hint">点击手牌上场，点击场上角色后再点格子可移动 / 交换</span>
              )}
            </div>

            {([1, 0] as const).map((row) => (
              <div key={row} className={`ens-row ens-row--${row === 0 ? 'front' : 'back'}`}>
                <span className="ens-row__label">{row === 0 ? '前排' : '后排'}</span>
                <div className="ens-row__slots">
                  {[0, 1, 2, 3].map((col) => {
                    const u = me.field.find((x) => x.row === row && x.col === col);
                    return (
                      <button
                        key={col}
                        type="button"
                        className={`ens-slot ${u ? `is-filled ens-unit--${u.faction}` : ''} ${
                          selectedFieldUid && u?.uid === selectedFieldUid ? 'is-selected' : ''
                        }${u?.resting ? ' is-resting' : ''}`}
                        onClick={() => handleSlot(row, col)}
                        aria-label={u ? `${u.name} ${u.atk}/${u.def}` : '空位'}
                      >
                        {u ? <UnitTile unit={u} /> : <span className="ens-slot__empty">空位</span>}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}

            <div className="ens-bench">
              <div className="ens-bench__col">
                <h4>手牌角色 <small>{me.bench.length}</small></h4>
                <div className="ens-bench__list">
                  {me.bench.length === 0 ? <span className="ens-bench__empty">暂无待命角色</span> : null}
                  {me.bench.map((u) => (
                      <button
                        key={u.uid}
                        type="button"
                        className={`ens-minicard ${selection?.kind === 'bench' && selection.uid === u.uid ? 'is-selected' : ''}`}
                        onClick={() => setSelection({ kind: 'bench', uid: u.uid })}
                        aria-label={`选中手牌角色 ${u.name}`}
                        title={`${u.name} · ${u.atk}/${u.def}`}
                      >
                        <CardFace view={ensembleUnitView(u)} />
                      </button>
                  ))}
                </div>
              </div>
              <div className="ens-bench__col">
                <h4>手牌法术 <small>{me.handSpells.length}</small></h4>
                <div className="ens-bench__list">
                  {me.handSpells.length === 0 ? <span className="ens-bench__empty">暂无即兴法术</span> : null}
                  {me.handSpells.map((c, idx) => (
                    <button
                      key={`${c.id}-${idx}`}
                      type="button"
                      className={`ens-minicard ${
                        selection?.kind === 'spell' && selection.index === idx ? 'is-selected' : ''
                      }`}
                      onClick={() => setSelection({ kind: 'spell', index: idx })}
                      aria-label={`选中手牌法术 ${c.name}`}
                      title={`${c.name} · ${c.rarity} 即兴`}
                    >
                      <CardFace view={ensembleCardView(c)} />
                    </button>
                  ))}
                </div>
                {me.pendingSpells.length > 0 ? (
                  <small className="ens-bench__pending">下一场开场将结算 {me.pendingSpells.length} 张法术</small>
                ) : null}
              </div>
            </div>
          </section>
        </div>

        <section className="panel ens-shop">
          <div className="ens-shop__head">
            <h3>招募商店 <small>角色统一 {UNIT_BUY_COST} 资金 · 买入后角色入手牌</small></h3>
            <div className="ens-shop__actions">
              <button type="button" className="ghost-btn small icon-gap" onClick={handleReroll} disabled={me.funds < REROLL_COST}>
                <Icon name="refresh" size={12} /> 刷新（{REROLL_COST}）
              </button>
              <button type="button" className="ghost-btn small icon-gap" onClick={handleBuyXp} disabled={me.funds < BUY_XP_COST || me.level >= 8}>
                <Icon name="level" size={12} /> 买经验（{BUY_XP_COST}）
              </button>
              <button type="button" className="primary-btn icon-gap" onClick={handleEndRecruit}>
                结束招募 · 开始演出 <Icon name="arrow-right" size={14} />
              </button>
            </div>
          </div>
          <div className="ens-shop__grid">
            {state.shop.map((c, idx) => (
              <ShopSlot key={idx} card={c} funds={me.funds} onClick={() => handleBuy(idx)} />
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}

function UnitTile({ unit }: { unit: OwnedUnit }) {
  return (
    <span className="ens-unit">
      <CardFace view={ensembleUnitView(unit)} />
      {unit.resting ? <span className="ens-unit__rest">休止</span> : null}
    </span>
  );
}

function ShopSlot({ card, funds, onClick }: { card: EnsembleCardDef | null; funds: number; onClick: () => void }) {
  if (!card) {
    return (
      <div className="ens-shopcard is-empty">
        <span>已售出</span>
      </div>
    );
  }
  const canAfford = funds >= UNIT_BUY_COST;
  return (
    <button
      type="button"
      className="ens-shopcard"
      disabled={!canAfford}
      onClick={onClick}
      title={canAfford ? `花费 ${UNIT_BUY_COST} 资金招募「${card.name}」` : '资金不足'}
      aria-label={`花费 ${UNIT_BUY_COST} 资金招募 ${card.name}`}
    >
      <CardFace view={ensembleCardView(card)} className="ens-shopcard__face" />
      <span className="ens-shopcard__buy"><Icon name="coins" size={11} /> {UNIT_BUY_COST} 资金</span>
    </button>
  );
}
