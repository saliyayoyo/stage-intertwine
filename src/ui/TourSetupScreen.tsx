import { Icon } from './Icon';
import { useMemo, useState } from 'react';
import { HEROES, HERO_MAP, cardsForHero } from '../game/data';
import type { CardView } from '../game/types';
import { ARCHIVE_TIERS, PLANS } from '../game/tour/data';
import { computeUnlocks, isCardUnlocked, tierConditionMet } from '../game/tour/archive';
import { starterDeckList, tourCardInfo, tourCardView } from '../game/tour/cards';
import type { TourArchiveState, TourRunState } from '../game/tour/types';
import { CardDetailModal } from './CardDetailModal';
import { CardFace } from './CardFace';
import { duelFlip, heroName, tierName } from './tourUi';

const DIFF_UNLOCK_TIER: Record<number, string> = { 1: '巡演者', 2: '巡演者', 3: '明星', 4: '明星', 5: '传说' };

export function TourSetupScreen({
  archive,
  savedRun,
  onBack,
  onStart,
  onContinue,
  onOpenArchive,
  onOpenCodex,
  onOpenRules,
}: {
  archive: TourArchiveState;
  savedRun: TourRunState | null;
  onBack: () => void;
  onStart: (heroId: string, difficulty: number) => void;
  onContinue: () => void;
  onOpenArchive: () => void;
  onOpenCodex: () => void;
  onOpenRules: () => void;
}) {
  const unlocks = useMemo(() => computeUnlocks(archive), [archive]);
  const [heroId, setHeroId] = useState('hero_nagisa');
  const [difficulty, setDifficulty] = useState(0);
  const [mobilePane, setMobilePane] = useState<'setup' | 'deck'>('setup');
  const [detail, setDetail] = useState<{
    view: CardView;
    flipView?: CardView | null;
    flipLabel?: string;
    flipBackLabel?: string;
  } | null>(null);

  const hero = HERO_MAP[heroId] ?? HEROES[0];
  const deckList = starterDeckList(heroId);
  const pool = cardsForHero(heroId);
  const unlockedPool = pool.filter((c) => isCardUnlocked(unlocks, c.id));
  const lockedSR = pool.filter((c) => c.rarity === 'SR' && !isCardUnlocked(unlocks, c.id));
  const nextTier = ARCHIVE_TIERS.find((t) => !tierConditionMet(archive, t.id));

  const openCard = (cardId: string) => {
    const view = tourCardView(cardId, false);
    if (!view) return;
    setDetail({
      view,
      flipView: duelFlip(cardId),
      flipLabel: '翻到共演面',
      flipBackLabel: '翻回巡演面',
    });
  };

  const diffEffects =
    difficulty === 0
      ? '没有额外修正，标准巡演体验。'
      : [1, 2, 3, 4, 5]
          .filter((l) => l <= difficulty)
          .map((l) =>
            l === 1
              ? '敌人声势 +10%'
              : l === 2
                ? '星屑获取 -20%'
                : l === 3
                  ? '卡牌奖励二选一'
                  : l === 4
                    ? '休整回复 20%'
                    : 'Boss 强化（压力 +500 / 额外事故牌）',
          )
          .join('；');

  return (
    <div className="subscreen tour-setup-screen">
      <header className="sub-top">
        <div className="sub-top__left">
          <button type="button" className="ghost-btn small icon-gap" onClick={onBack}>
            <Icon name="arrow-left" size={13} /> 返回模式选择
          </button>
          <div className="builder-title">
            <strong>巡演准备</strong>
            <small>TOUR SETUP · ROGUELIKE</small>
          </div>
        </div>
        <div className="sub-top__right">
          <button type="button" className="ghost-btn small icon-gap" onClick={onOpenArchive}>
            <Icon name="trophy" size={13} /> 巡演档案
          </button>
          <button type="button" className="ghost-btn small icon-gap" onClick={onOpenCodex}>
            <Icon name="book" size={13} /> 巡演图鉴
          </button>
          <button type="button" className="ghost-btn small icon-gap" onClick={onOpenRules}>
            <Icon name="book" size={13} /> 规则速览
          </button>
        </div>
      </header>

      <div className="mobile-tabs tour-setup-tabs" role="tablist" aria-label="巡演准备分栏">
        <button
          type="button"
          role="tab"
          aria-selected={mobilePane === 'setup'}
          className={`mobile-tab ${mobilePane === 'setup' ? 'is-active' : ''}`}
          onClick={() => setMobilePane('setup')}
        >
          <span className="mobile-tab__icon"><Icon name="idol" size={16} /></span>
          <span className="mobile-tab__text">
            <b>出发设置</b>
            <small>Center · 难度 · 档案</small>
          </span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mobilePane === 'deck'}
          className={`mobile-tab ${mobilePane === 'deck' ? 'is-active' : ''}`}
          onClick={() => setMobilePane('deck')}
        >
          <span className="mobile-tab__icon"><Icon name="cards-multi" size={16} /></span>
          <span className="mobile-tab__text">
            <b>卡组与能力</b>
            <small>初始牌组 · 道具 · 牌池</small>
          </span>
        </button>
      </div>

      <main className="tour-setup-main" data-mobile-pane={mobilePane}>
        <section className="tour-setup-left panel">
          <div className="tour-setup-block">
            <div className="tour-setup-block__head">
              <h2>选择 Center</h2>
              <small>5 位偶像各有专属共演技能；初始牌组与专属道具不同</small>
            </div>
            <div className="tour-hero-grid">
              {HEROES.map((h) => {
                const active = h.id === heroId;
                const sig = tourCardInfo(starterDeckList(h.id)[8]);
                return (
                  <button
                    key={h.id}
                    type="button"
                    className={`tour-hero-option tour-hero-option--${h.color} ${active ? 'is-active' : ''}`}
                    aria-pressed={active}
                    onClick={() => setHeroId(h.id)}
                  >
                    <span className="tour-hero-option__icon">{h.icon}</span>
                    <span className="tour-hero-option__body">
                      <strong>{h.name}</strong>
                      <small>{h.title}</small>
                      <em>
                        {h.colorLabel} · 招牌「{sig?.name ?? '—'}」
                      </em>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="tour-setup-block">
            <div className="tour-setup-block__head">
              <h2>选择巡演等级</h2>
              <small>随巡演档案解锁；每级效果累加，不强制逐级通关</small>
            </div>
            <div className="tour-diff-row">
              {[0, 1, 2, 3, 4, 5].map((lv) => {
                const locked = lv > unlocks.maxDifficulty;
                const active = lv === difficulty;
                return (
                  <button
                    key={lv}
                    type="button"
                    className={`tour-diff-btn ${active ? 'is-active' : ''} ${locked ? 'is-locked' : ''}`}
                    disabled={locked}
                    title={locked ? `${DIFF_UNLOCK_TIER[lv]}档案解锁` : `巡演等级 ${lv}`}
                    onClick={() => setDifficulty(lv)}
                  >
                    <b>{lv}</b>
                    <small>{locked ? (<><Icon name="lock" size={9} /> {DIFF_UNLOCK_TIER[lv]}</>) : lv === 0 ? '标准' : `+${lv} 级`}</small>
                  </button>
                );
              })}
            </div>
            <p className="tour-diff-desc">
              当前：<b>巡演等级 {difficulty}</b> —— {diffEffects}
            </p>
          </div>

          <div className="tour-setup-block tour-setup-archive">
            <div className="tour-setup-block__head">
              <h2>巡演档案</h2>
              <small>只解锁内容与难度，不做数值成长</small>
            </div>
            <div className="tour-archive-chip-row">
              <span className="tour-archive-chip">
                当前档案 <b>{tierName(unlocks.tier)}</b>
              </span>
              <span className="tour-archive-chip">
                可用卡池 <b>{unlockedPool.length}</b> / {pool.length}
              </span>
              <span className="tour-archive-chip">
                企划案 <b>{unlocks.plans.length}</b> / {PLANS.length}
              </span>
              <span className="tour-archive-chip">
                道具 <b>{unlocks.items.length}</b> / 12 · 事件 <b>{unlocks.events.length}</b> / 10
              </span>
            </div>
            <p className="tour-archive-next">
              {nextTier ? (
                <>
                  下一档 <b>{nextTier.name}</b>：{nextTier.condition}
                  {lockedSR.length > 0 && `（本 Center 尚有 ${lockedSR.length} 张 SR 巡演面待解锁）`}
                </>
              ) : (
                <>已达成最高档案「传说」——全部 165 张巡演面与 29 件道具均已解锁。</>
              )}
            </p>
          </div>

          <div className="tour-setup-actions">
            <button
              type="button"
              className="primary-btn huge tour-start-btn"
              onClick={() => onStart(heroId, difficulty)}
            >
              开始巡演 <span>✦</span>
            </button>
            {savedRun && (
              <button type="button" className="ghost-btn tour-continue-btn icon-gap" onClick={onContinue}>
                <Icon name="refresh" size={12} /> 继续上次巡演：{heroName(savedRun.heroId)} · 第 {savedRun.act} 幕
              </button>
            )}
            <small className="tour-setup-seed">
              每局使用新的随机种子：三站巡演地图、事件与奖励都会不同。
            </small>
          </div>
        </section>

        <section className="tour-setup-right">
          <div className="panel tour-setup-preview">
            <div className="tour-setup-block__head">
              <h2>
                {hero.icon} {hero.name} · 初始牌组（10 张）
              </h2>
              <small>舞台新手小春 ×3 / 幕后staff凛 ×3 / 彩排时间 ×2 / 角色专属非 KEY ×2（点击可看详情并翻面）</small>
            </div>
            <div className="tour-starter-grid">
              {deckList.map((cardId, i) => {
                const view = tourCardView(cardId, false);
                if (!view) return null;
                const info = tourCardInfo(cardId);
                return (
                  <button
                    key={`${cardId}-${i}`}
                    type="button"
                    className="tour-mini-card"
                    title={`${info?.name ?? cardId}｜点击看详情并翻面`}
                    onClick={() => openCard(cardId)}
                  >
                    <CardFace view={view} />
                  </button>
                );
              })}
            </div>
          </div>

          <div className="panel tour-setup-preview">
            <div className="tour-setup-block__head">
              <h2>初始演出道具与能力</h2>
              <small>道具整局生效，同名不重复获得</small>
            </div>
            <div className="tour-hero-brief">
              <div className={`tour-hero-brief__skill tour-hero-brief__skill--${hero.color}`}>
                <span>{hero.icon}</span>
                <div>
                  <b>英雄技能 · {hero.skillName}</b>
                  <small>{hero.skillText}</small>
                </div>
              </div>
              <div className="tour-hero-brief__quote">“{hero.quote}”</div>
            </div>
            <div className="tour-setup-pool">
              <p>
                本局可获得的巡演牌池：<b>{unlockedPool.length}</b> 张（中立 {pool.filter((c) => c.scope === 'neutral').length} + 本颜色通用{' '}
                {pool.filter((c) => c.scope === 'color').length} + 专属 {pool.filter((c) => c.scope === 'character').length}{' '}
                中已解锁部分）
                {lockedSR.length > 0 && <>；还有 {lockedSR.length} 张 SR 随档案解锁</>}。
              </p>
              <p className="muted">
                共 3 幕 × 7 日日程，9–12 场演出；每幕至少 2 次排练、1 次加演、1 次休整与 1 次外景，Boss 拥有二阶段「安可」。
              </p>
            </div>
          </div>
        </section>
      </main>

      <CardDetailModal
        view={detail?.view ?? null}
        flipView={detail?.flipView ?? null}
        flipLabel={detail?.flipLabel}
        flipBackLabel={detail?.flipBackLabel}
        onClose={() => setDetail(null)}
        note="初始牌组与巡演面只读预览；可在底部翻到共演面对照。"
      />
    </div>
  );
}
