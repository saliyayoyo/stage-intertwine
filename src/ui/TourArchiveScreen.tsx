import { Icon } from './Icon';
import { useMemo } from 'react';
import { HERO_MAP } from '../game/data';
import { ARCHIVE_TIERS, ITEM_MAP, EVENT_MAP, PLAN_MAP, TIER_MAP } from '../game/tour/data';
import { computeUnlocks, tierConditionMet, unlockFlags } from '../game/tour/archive';
import { tourCardInfo } from '../game/tour/cards';
import type { TourArchiveState, TourRating } from '../game/tour/types';
import { formatDate, formatDuration, heroIcon, heroName, ratingLabelOf, resultLabel, tierName } from './tourUi';

function ratingClass(r: TourRating): string {
  return `tour-rating tour-rating--${r.toLowerCase()}`;
}

export function TourArchiveScreen({
  archive,
  onBack,
}: {
  archive: TourArchiveState;
  onBack: () => void;
}) {
  const unlocks = useMemo(() => computeUnlocks(archive), [archive]);
  const flags = useMemo(() => unlockFlags(archive), [archive]);
  const records = useMemo(() => [...archive.records].reverse(), [archive]);
  const legendStories = TIER_MAP.legend.stories ?? [];

  return (
    <div className="subscreen tour-archive-screen">
      <header className="sub-top">
        <div className="sub-top__left">
          <button type="button" className="ghost-btn small icon-gap" onClick={onBack}>
            <Icon name="arrow-left" size={13} /> 返回
          </button>
          <div className="builder-title">
            <strong>巡演档案</strong>
            <small>TOUR ARCHIVE · 内容与难度解锁</small>
          </div>
        </div>
        <div className="sub-top__right">
          <span className="collection-count">
            当前档案 <b>{tierName(unlocks.tier)}</b> · 最高难度 <b>{unlocks.maxDifficulty}</b>
          </span>
        </div>
      </header>

      <main className="tour-archive-main">
        <section className="panel tour-archive-snmmary">
          <div className="tour-archive-snmmary__stats">
            <div>
              <small>已通关 Center（0 级）</small>
              <b>
                {flags.clearedCenters.length} / 4
                <span>
                  {flags.clearedCenters.map((h) => HERO_MAP[h]?.name ?? h).join('、') || '尚无'}
                </span>
              </b>
            </div>
            <div>
              <small>已解锁 SR / UR 巡演面</small>
              <b>
                {unlocks.srCards.length} / 42
                <span>{unlocks.srCards.length === 78 ? '全部 175 张可用' : '随档案逐档开放'}</span>
              </b>
            </div>
            <div>
              <small>可用内容</small>
              <b>
                企划案 {unlocks.plans.length}/6 · 道具 {unlocks.items.length}/12 · 事件 {unlocks.events.length}/10
              </b>
            </div>
            <div>
              <small>记录数</small>
              <b>{archive.records.length} 局</b>
            </div>
          </div>
          <p className="muted">
            档案只解锁内容与难度，不提供任何战斗数值成长；每局结束（胜败与放弃）都会结算并推进条件。
          </p>
        </section>

        <section className="tour-archive-tiers">
          {ARCHIVE_TIERS.map((tier) => {
            const met = tierConditionMet(archive, tier.id);
            const current = unlocks.tier === tier.id;
            return (
              <article
                key={tier.id}
                className={`panel tour-archive-tier ${met ? 'is-unlocked' : 'is-locked'} ${current ? 'is-current' : ''}`}
              >
                <header>
                  <div>
                    <span className="eyebrow">{tier.en}</span>
                    <h3>
                      {tier.name}
                      {current && <em>当前档案</em>}
                    </h3>
                  </div>
                  <span className={`tour-tier-state ${met ? 'is-ok' : 'is-lock'}`}>{met ? '已解锁' : '未解锁'}</span>
                </header>
                <p className="tour-tier-cond">{tier.condition}</p>
                <ul className="tour-tier-rewards">
                  {tier.addSR.length > 0 && (
                    <li>
                      <b>SR 巡演面 +{tier.addSR.length}</b>
                      <span>{tier.addSR.map((id) => tourCardInfo(id)?.name ?? id).join('、')}</span>
                    </li>
                  )}
                  {tier.addPlans.length > 0 && (
                    <li>
                      <b>企划案 +{tier.addPlans.length}</b>
                      <span>{tier.addPlans.map((id) => PLAN_MAP[id]?.name ?? id).join('、')}</span>
                    </li>
                  )}
                  {tier.addItems.length > 0 && (
                    <li>
                      <b>演出道具 +{tier.addItems.length}</b>
                      <span>{tier.addItems.map((id) => ITEM_MAP[id]?.name ?? id).join('、')}</span>
                    </li>
                  )}
                  {tier.addEvents.length > 0 && (
                    <li>
                      <b>外景事件 +{tier.addEvents.length}</b>
                      <span>{tier.addEvents.map((id) => EVENT_MAP[id]?.title ?? id).join('、')}</span>
                    </li>
                  )}
                  {tier.maxDifficulty > 0 && (
                    <li>
                      <b>难度解锁至 {tier.maxDifficulty} 级</b>
                      <span>{tier.id === 'trouper' ? '1–2 级' : tier.id === 'star' ? '3–4 级' : '5 级'}</span>
                    </li>
                  )}
                  {tier.honors && (
                    <li>
                      <b>荣誉</b>
                      <span>{tier.honors.join('、')}</span>
                    </li>
                  )}
                </ul>
              </article>
            );
          })}
        </section>

        <section className="panel tour-archive-records">
          <header className="panel-head">
            <h3>巡演回忆（最近记录）</h3>
            <span className="panel-sub">RECORDS</span>
          </header>
          {records.length === 0 ? (
            <div className="tour-record-empty">
              还没有巡演记录——去「巡演准备」开始第一场三站巡演吧。
            </div>
          ) : (
            <div className="tour-record-list">
              {records.map((rec) => (
                <article key={rec.id} className={`tour-record tour-record--${rec.result}`}>
                  <div className="tour-record__head">
                    <span className={`tour-record__hero tour-record__hero--${HERO_MAP[rec.heroId]?.color ?? 'white'}`}>
                      {heroIcon(rec.heroId)}
                    </span>
                    <div className="tour-record__title">
                      <strong>{heroName(rec.heroId)}</strong>
                      <small>
                        {formatDate(rec.at)} · 难度 {rec.difficulty} · 第 {rec.actReached} 幕 · 种子 {rec.seed}
                      </small>
                    </div>
                    <span className={`tour-record__result tour-record__result--${rec.result}`}>{resultLabel(rec.result)}</span>
                    <span className={ratingClass(rec.rating)} title={ratingLabelOf(rec.rating)}>
                      {rec.rating}
                    </span>
                  </div>
                  <div className="tour-record__meta">
                    <span>
                      评分 <b>{rec.score}</b>（{ratingLabelOf(rec.rating)}）
                    </span>
                    <span>
                      粉丝 <b>{rec.fans}</b>
                    </span>
                    <span>
                      声乐 {rec.stats.vo} / 舞蹈 {rec.stats.da} / 表现 {rec.stats.vi}
                    </span>
                    <span>击败 Boss：{rec.bossesDefeated.length > 0 ? rec.bossesDefeated.map((a) => `第 ${a} 幕`).join('、') : '无'}</span>
                    <span>牌组 {rec.deck.length} 张 · 道具 {rec.items.length} 件</span>
                    <span>耗时 {formatDuration(rec.durationMs)}</span>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        {flags.legend && legendStories.length > 0 && (
          <section className="panel tour-archive-stories">
            <header className="panel-head">
              <h3>Center 档案小故事</h3>
              <span className="panel-sub">LEGEND STORIES</span>
            </header>
            <div className="tour-story-grid">
              {legendStories.map((s) => (
                <article key={s.heroId} className={`tour-story tour-story--${HERO_MAP[s.heroId]?.color ?? 'white'}`}>
                  <h4>
                    {heroIcon(s.heroId)} {s.title}
                  </h4>
                  <p>{s.text}</p>
                </article>
              ))}
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
