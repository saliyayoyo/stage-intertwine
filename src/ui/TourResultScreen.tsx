import { Icon } from './Icon';
import { TourIcon } from './TourIcon';
import { useMemo } from 'react';
import { HERO_MAP } from '../game/data';
import { ITEM_MAP } from '../game/tour/data';
import { tourCardInfo } from '../game/tour/cards';
import type { SettleResult } from '../game/tour/archive';
import { unlockFlags } from '../game/tour/archive';
import type { TourRunState } from '../game/tour/types';
import { heroName, ratingLabelOf, resultLabel, tierName } from './tourUi';

export function TourResultScreen({
  run,
  settlement,
  onRetry,
  onSetup,
  onArchive,
}: {
  run: TourRunState;
  settlement: SettleResult | null;
  onRetry: () => void;
  onSetup: () => void;
  onArchive: () => void;
}) {
  const result = run.result;
  const hero = HERO_MAP[run.heroId];

  const groupedDeck = useMemo(() => {
    const map = new Map<string, { cardId: string; upgraded: boolean; count: number }>();
    for (const c of run.deck) {
      const key = `${c.cardId}:${c.upgraded ? '1' : '0'}`;
      const cur = map.get(key);
      if (cur) cur.count += 1;
      else map.set(key, { cardId: c.cardId, upgraded: c.upgraded, count: 1 });
    }
    return Array.from(map.values());
  }, [run.deck]);

  if (!result) return null;
  const isClear = result.result === 'clear';
  const title = isClear ? '巡演圆满谢幕' : result.result === 'defeat' ? '气场归零，巡演中止' : '巡演中止';

  return (
    <div className="subscreen tour-result-screen">
      <div className="home-bg" aria-hidden="true">
        <span className="deco-beam deco-beam--a" />
        <span className="deco-beam deco-beam--b" />
        <span className="deco-star deco-star--a">✦</span>
        <span className="deco-star deco-star--b">✧</span>
      </div>

      <header className="sub-top">
        <div className="sub-top__left">
          <div className="builder-title">
            <strong>巡演终场评价</strong>
            <small>TOUR RESULT · {isClear ? 'CLEAR' : 'INTERRUPTED'}</small>
          </div>
        </div>
        <div className="sub-top__right">
          <button type="button" className="ghost-btn small icon-gap" onClick={onArchive}>
            <Icon name="trophy" size={13} /> 巡演档案
          </button>
          <button type="button" className="ghost-btn small icon-gap" onClick={onSetup}>
            <Icon name="arrow-left" size={13} /> 巡演准备
          </button>
        </div>
      </header>

      <main className="tour-result-main">
        <section className={`panel tour-result-hero tour-result-hero--${result.result}`}>
          <div className="tour-result-hero__left">
            <span className="eyebrow">FINAL EVALUATION · 最终站</span>
            <h1>{title}</h1>
            <p>
              Center：<b>{heroName(run.heroId)}</b>（{hero?.title}） · 巡演等级 <b>{run.difficulty}</b> · 到达第{' '}
              <b>{run.act}</b> 幕 · 种子 {run.seed}
            </p>
            <p className="muted">
              击败 Boss：{result.bossesDefeated.length > 0 ? result.bossesDefeated.map((a) => `第 ${a} 幕`).join('、') : '无'}
              {' · '}本局结果：{resultLabel(result.result)}
            </p>
          </div>
          <div className="tour-result-hero__rating">
            <span className={`tour-rating tour-rating--big tour-rating--${result.rating.toLowerCase()}`}>
              {result.rating}
            </span>
            <strong>{ratingLabelOf(result.rating)}</strong>
            <small>综合评分 {result.score}</small>
          </div>
        </section>

        <div className="tour-result-grid">
          <section className="panel tour-result-breakdown">
            <header className="panel-head">
              <h3>评分明细</h3>
              <span className="panel-sub">SCORE</span>
            </header>
            <ul className="tour-score-list">
              <li>
                <span>粉丝</span>
                <b>+{result.fansTerm}</b>
              </li>
              <li>
                <span>
                  三属性之和 × 30（声乐 {run.stats.vo} + 舞蹈 {run.stats.da} + 表现 {run.stats.vi} ={' '}
                  {run.stats.vo + run.stats.da + run.stats.vi}）
                </span>
                <b>+{result.statsTerm}</b>
              </li>
              <li>
                <span>剩余气场 {run.aura} / {run.maxAura}（每 100 点 +2）</span>
                <b>+{result.auraTerm}</b>
              </li>
              <li className="is-total">
                <span>综合评分</span>
                <b>{result.score}</b>
              </li>
            </ul>
            <div className="tour-score-thresholds">
              <span className={result.rating === 'S' ? 'is-on' : ''}>S ≥ 950</span>
              <span className={result.rating === 'A' ? 'is-on' : ''}>A ≥ 750</span>
              <span className={result.rating === 'B' ? 'is-on' : ''}>B ≥ 550</span>
              <span className={result.rating === 'C' ? 'is-on' : ''}>C &lt; 550</span>
            </div>
            <div className="tour-result-stats">
              <div>
                <small>剩余气场</small>
                <b>
                  {run.aura} / {run.maxAura}
                </b>
              </div>
              <div>
                <small>星屑 / 粉丝</small>
                <b>
                  {run.stardust} / {run.fans}
                </b>
              </div>
              <div>
                <small>声乐 / 舞蹈 / 表现</small>
                <b>
                  {run.stats.vo} / {run.stats.da} / {run.stats.vi}
                </b>
              </div>
              <div>
                <small>最终牌组</small>
                <b>{run.deck.length} 张</b>
              </div>
            </div>
          </section>

          <section className="panel tour-result-archive">
            <header className="panel-head">
              <h3>巡演档案结算</h3>
              <span className="panel-sub">ARCHIVE</span>
            </header>
            <p className="muted">无论胜败与中止，本局都会写入档案并推进解锁条件；档案不提供任何永久数值成长。</p>
            {settlement ? (
              <>
                {settlement.newlyUnlockedTiers.length > 0 ? (
                  <div className="tour-unlock-banner is-new">
                    <b>✦ 档案晋升：{settlement.newlyUnlockedTiers.map((t) => tierName(t)).join(' → ')}</b>
                    <span>已解锁新的档位内容与抽取池！</span>
                  </div>
                ) : (
                  <div className="tour-unlock-banner">
                    <b>当前档案：{tierName(settlement.unlocksAfter.tier)}</b>
                    <span>本局未触发新的档位晋升。</span>
                  </div>
                )}
                {settlement.newSRCards.length > 0 && (
                  <div className="tour-unlock-cards">
                    <small>新解锁 SR 巡演面（{settlement.newSRCards.length} 张）</small>
                    <div>
                      {settlement.newSRCards.map((id) => (
                        <span key={id} className="tour-unlock-card">
                          {tourCardInfo(id)?.name ?? id}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
                <p className="tour-unlock-cond">
                  已通关 Center（0 级）：{unlockFlags(settlement.archive).clearedCenters.length} / 4 · 当前最高难度{' '}
                  {settlement.unlocksAfter.maxDifficulty}
                </p>
              </>
            ) : (
              <p className="muted">档案结算将在返回后写入。</p>
            )}
          </section>

          <section className="panel tour-result-deck">
            <header className="panel-head">
              <h3>最终牌组（{run.deck.length} 张）</h3>
              <span className="panel-sub">DECK</span>
            </header>
            <div className="tour-result-decklist">
              {groupedDeck.map((g) => (
                <span key={`${g.cardId}:${g.upgraded}`} className={`tour-deck-chip ${g.upgraded ? 'is-upgraded' : ''}`}>
                  {tourCardInfo(g.cardId)?.name ?? g.cardId}
                  {g.upgraded && ' ★'}
                  <i>×{g.count}</i>
                </span>
              ))}
            </div>
            <div className="tour-result-items">
              <small>演出道具（{run.items.length} 件）</small>
              <div>
                {run.items.length === 0 ? (
                  <span className="muted">—</span>
                ) : (
                  run.items.map((id) => (
                    <span key={id} className="tour-result-item" title={ITEM_MAP[id]?.text}>
                      <TourIcon id={id} glyph={ITEM_MAP[id]?.icon} size={16} radius="50%" /> {ITEM_MAP[id]?.name ?? id}
                    </span>
                  ))
                )}
              </div>
            </div>
          </section>
        </div>

        <footer className="tour-result-actions">
          <button type="button" className="primary-btn huge" onClick={onRetry}>
            再演一场（同 Center · 同难度）<span>✦</span>
          </button>
          <button type="button" className="ghost-btn icon-gap" onClick={onSetup}>
            <Icon name="arrow-left" size={13} /> 返回巡演准备
          </button>
          <button type="button" className="ghost-btn icon-gap" onClick={onArchive}>
            <Icon name="trophy" size={13} /> 查看巡演档案
          </button>
        </footer>
      </main>
    </div>
  );
}
