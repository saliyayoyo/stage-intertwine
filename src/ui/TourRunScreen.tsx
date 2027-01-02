import { NODE_ICONS, PERF_ICONS } from './icons';
import { TourIcon } from './TourIcon';
import { Icon } from './Icon';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { DRINK_MAP, ENEMIES, EVENT_MAP, ITEM_MAP, PLAN_MAP, actMeta } from '../game/tour/data';
import {
  perfCap,
  removeAccidentPrice,
  removeCardPrice,
  restHealAmount,
  restHealPercent,
  trainPrice,
} from '../game/tour/run';
import { isAccidentCard, tourCardInfo, tourCardView } from '../game/tour/cards';
import { LANE_META, NODE_META, availableNodes, mapNodesOfCol } from '../game/tour/map';
import type { SettleResult } from '../game/tour/archive';
import type { TourAction, TourDeckCard, TourRunState } from '../game/tour/types';
import type { CardView } from '../game/types';
import { playSfx } from '../game/audio';
import type { GameSettings } from '../game/settings';
import { CardDetailModal } from './CardDetailModal';
import { CardFace } from './CardFace';
import { TourBattleScreen } from './TourBattleScreen';
import { TourResultScreen } from './TourResultScreen';
import {
  PERF_META,
  duelFlip,
  heroColor,
  heroIcon,
  heroName,
  tierOf,
  tourDeckCardView,
} from './tourUi';

interface DetailState {
  view: CardView;
  flipView?: CardView | null;
  note?: string;
}

function useToast(): [string | null, (msg: string | null) => void] {
  const [toast, setToast] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const show = (msg: string | null) => {
    setToast(msg);
    if (timer.current) clearTimeout(timer.current);
    if (msg) timer.current = setTimeout(() => setToast(null), 2800);
  };
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);
  return [toast, show];
}

function ModalShell({
  eyebrow,
  title,
  children,
  className = '',
  onClose,
}: {
  eyebrow: string;
  title: string;
  children: ReactNode;
  className?: string;
  onClose?: () => void;
}) {
  return (
    <div
      className="modal-backdrop tour-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onMouseDown={(e) => {
        if (onClose && e.target === e.currentTarget) onClose();
      }}
    >
      <div className={`modal tour-modal ${className}`}>
        <header className="modal__head">
          <div>
            <span className="eyebrow">{eyebrow}</span>
            <h2>{title}</h2>
          </div>
          {onClose && (
            <button type="button" className="icon-btn" onClick={onClose} aria-label="关闭">
              ✕
            </button>
          )}
        </header>
        {children}
      </div>
    </div>
  );
}

// ───────────────────────── 企划案 ─────────────────────────

function PlanModal({ run, onPick }: { run: TourRunState; onPick: (id: string) => void }) {
  return (
    <ModalShell eyebrow={`ACT ${run.act} · 企划案`} title={`第 ${run.act} 幕 · 选择 1 个企划案`} className="tour-plan-modal">
      <p className="mulligan-lead">
        从已解锁的企划案池随机抽取（本局未选过的），选 1 个整局生效；每个企划案都有明确的增益与代价。
      </p>
      <div className="tour-plan-grid">
        {run.planChoices.map((id) => {
          const p = PLAN_MAP[id];
          if (!p) return null;
          return (
            <article key={id} className="tour-plan-card">
              <span className="tour-plan-card__icon">{p.icon}</span>
              <h3>{p.name}</h3>
              <p className="tour-plan-card__text">{p.text}</p>
              <div className="tour-plan-card__gain">
                <b>增益</b>
                <span>{p.gain}</span>
              </div>
              <div className="tour-plan-card__cost">
                <b>代价</b>
                <span>{p.cost}</span>
              </div>
              <button type="button" className="primary-btn" onClick={() => onPick(id)}>
                选择「{p.name}」
              </button>
            </article>
          );
        })}
      </div>
    </ModalShell>
  );
}

// ───────────────────────── 奖励 / SP 奖励 ─────────────────────────

function OfferModal({ run, onPick }: { run: TourRunState; onPick: (cardId: string | null) => void }) {
  const offer = run.offer;
  if (!offer) return null;
  return (
    <ModalShell eyebrow="REWARD · 卡牌奖励" title={offer.title} className="tour-offer-modal">
      {offer.rewardsText && <div className="tour-offer-rewards">✦ {offer.rewardsText}</div>}
      <p className="mulligan-lead">
        {offer.kind === 'sp'
          ? 'SP 排练奖励：从 2 张与所练属性匹配的巡演牌中选 1 张加入牌组（可跳过）。'
          : '选择 1 张卡牌加入牌组；奖励从当前档案已解锁的卡池中抽取，跳过不扣任何东西。'}
      </p>
      <div className="tour-offer-grid">
        {offer.choices.map((id) => {
          const view = tourCardView(id, false);
          const info = tourCardInfo(id);
          if (!view) return null;
          return (
            <button key={id} type="button" className="tour-offer-card" onClick={() => onPick(id)}>
              <CardFace view={view} />
              <span className="tour-offer-card__name">
                {view.name}
                {info?.isKey && <em>KEY</em>}
              </span>
              <span className="tour-offer-card__cta">选择加入牌组</span>
            </button>
          );
        })}
      </div>
      <footer className="modal__foot">
        <span className="muted">加入牌组的卡牌使用巡演面；KEY 每局最多持有 1 张。</span>
        {offer.allowSkip ? (
          <button type="button" className="ghost-btn" onClick={() => onPick(null)}>
            跳过奖励
          </button>
        ) : null}
      </footer>
    </ModalShell>
  );
}

// ───────────────────────── 排练 / 休整 / 精进 ─────────────────────────

function RehearsalModal({ run, onChoose }: { run: TourRunState; onChoose: (stat: 'vo' | 'da' | 'vi') => void }) {
  const gain = (run.rehearseSP ? 3 : 2) + (run.plans.includes('plan_strength') ? 1 : 0);
  const highest = Math.max(run.stats.vo, run.stats.da, run.stats.vi);
  return (
    <ModalShell
      eyebrow={`REHEARSAL · 排练${run.rehearseSP ? ' · SP' : ''}`}
      title={run.rehearseSP ? 'SP 排练 · 选择练习方向' : '排练 · 选择练习方向'}
      className="tour-rehearsal-modal"
    >
      <p className="mulligan-lead">
        {run.rehearseSP ? `SP 排练：所选属性 +${gain}，并从 2 张同演出类型的巡演牌中选 1 张（可跳过）。` : `所选属性 +${gain}；`}
        若选的是当前最高项（并列时任意一项），额外回复 200 点气场。属性上限 {perfCap(run)}（默认 12，「上限练习器材」提升到 18），全局生效（声乐 +100 全体攻防 / 舞蹈 +200 气场上限 / 表现 +5% 星屑）。
      </p>
      <div className="tour-rehearse-grid">
        {(['vo', 'da', 'vi'] as const).map((stat) => {
          const meta = PERF_META[stat];
          const cur = run.stats[stat];
          const next = Math.min(perfCap(run), cur + gain);
          const isHighest = cur >= highest;
          const tier = tierOf(next);
          return (
            <button key={stat} type="button" className={`tour-rehearse-card tour-rehearse-card--${stat}`} onClick={() => onChoose(stat)}>
              <span className="tour-rehearse-card__icon">{meta.icon}</span>
              <h3>{meta.label}练习</h3>
              <p>{meta.desc}</p>
              <div className="tour-rehearse-card__value">
                <small>当前</small>
                <b>{cur}</b>
                <span>→</span>
                <small>练习后</small>
                <b className="is-next">{next}</b>
              </div>
              <div className="tour-rehearse-card__dots">
                {[0, 1, 2].map((i) => (
                  <i key={i} className={tier > i ? 'is-on' : ''} />
                ))}
                <small>档位 {tier} / 3</small>
              </div>
              <div className="tour-rehearse-card__bonus">
                {isHighest ? '当前最高项：额外回复 200 气场' : '（非当前最高项，无额外回复）'}
              </div>
              <span className="tour-rehearse-card__cta">选择「{meta.label}练习」</span>
            </button>
          );
        })}
      </div>
    </ModalShell>
  );
}

function RestModal({ run, onChoose }: { run: TourRunState; onChoose: (choice: 'rest' | 'train' | 'leave') => void }) {
  const pct = Math.round(restHealPercent(run) * 100);
  const amount = restHealAmount(run);
  return (
    <ModalShell eyebrow="REST · 休整" title="休整 · 今天怎么安排？" className="tour-rest-modal">
      <p className="mulligan-lead">休整节点三选一：休息恢复气场、精进升级 1 张牌，或直接离开（不消耗任何东西）。</p>
      <div className="tour-rest-grid">
        <button type="button" className="tour-rest-card" onClick={() => onChoose('rest')}>
          <span>☕</span>
          <b>休息</b>
          <small>
            回复最大气场的 {pct}%（{amount} 点）
          </small>
          <em className="is-heal">{run.aura} → {Math.min(run.maxAura, run.aura + amount)}</em>
        </button>
        <button type="button" className="tour-rest-card" onClick={() => onChoose('train')}>
          <span>✎</span>
          <b>精进</b>
          <small>升级牌组里 1 张牌（数值提升 / 增加效果）</small>
          <em>{run.deck.filter((c) => !c.upgraded).length} 张可精进</em>
        </button>
        <button type="button" className="tour-rest-card tour-rest-card--leave" onClick={() => onChoose('leave')}>
          <span>→</span>
          <b>直接离开</b>
          <small>保留现状，继续巡演日程</small>
          <em>不回复、不精进</em>
        </button>
      </div>
    </ModalShell>
  );
}

function DeckCardGrid({
  cards,
  onSelect,
  selectable,
}: {
  cards: TourDeckCard[];
  onSelect: (card: TourDeckCard) => void;
  selectable: (card: TourDeckCard) => boolean;
}) {
  return (
    <div className="tour-card-grid">
      {cards.map((c) => {
        const view = tourDeckCardView(c);
        const info = tourCardInfo(c.cardId);
        if (!view) return null;
        const can = selectable(c);
        return (
          <button
            key={c.uid}
            type="button"
            className={`tour-card-grid__item ${c.upgraded ? 'is-upgraded' : ''} ${can ? '' : 'is-disabled'}`}
            disabled={!can}
            title={`${info?.name ?? c.cardId}${c.upgraded ? '（已精进）' : ''}`}
            onClick={() => can && onSelect(c)}
          >
            <CardFace view={view} />
            <span className="tour-card-grid__label">
              {info?.name ?? c.cardId}
              {c.upgraded && ' ★'}
            </span>
          </button>
        );
      })}
    </div>
  );
}

function TrainModal({
  run,
  onPick,
}: {
  run: TourRunState;
  onPick: (uid: string | null) => void;
}) {
  const fromShop = run.trainSource === 'shop';
  return (
    <ModalShell eyebrow={`TRAIN · 精进${fromShop ? ' · 事务所' : ' · 休整'}`} title="精进 · 选择要升级的卡牌" className="tour-train-modal">
      <p className="mulligan-lead">
        升级 1 张未精进的牌（数值提升 / 增加效果）。
        {fromShop ? ` 服务费用 ${trainPrice(run)} 星屑（当前 ${run.stardust}）。` : ' 休整精进免费。'}
      </p>
      <DeckCardGrid cards={run.deck} onSelect={(c) => onPick(c.uid)} selectable={(c) => !c.upgraded} />
      <footer className="modal__foot">
        <span className="muted">已精进的牌会显示 ★，不可重复精进。</span>
        <button type="button" className="ghost-btn" onClick={() => onPick(null)}>
          {fromShop ? '取消' : '跳过精进'}
        </button>
      </footer>
    </ModalShell>
  );
}

// ───────────────────────── 外景事件 ─────────────────────────

function EventModal({ run, onChoose }: { run: TourRunState; onChoose: (optionIndex: number, stat?: 'vo' | 'da' | 'vi') => void }) {
  const [statOption, setStatOption] = useState<number | null>(null);
  const ev = run.eventCtx ? EVENT_MAP[run.eventCtx.eventId] : null;
  if (!ev) return null;
  return (
    <ModalShell eyebrow="EVENT · 外景" title={`${ev.icon} ${ev.title}`} className="tour-event-modal">
      <p className="mulligan-lead">{ev.text}</p>
      <div className="tour-event-options">
        {ev.options.map((opt, i) => {
          const o = opt.outcome;
          const needStat = !!o.chooseStat;
          return (
            <div key={i} className="tour-event-option">
              <button
                type="button"
                className="tour-event-option__btn"
                onClick={() => {
                  if (needStat) setStatOption(statOption === i ? null : i);
                  else onChoose(i);
                }}
              >
                <b>{o.label}</b>
                {needStat && <small>需选择 1 项属性 →</small>}
              </button>
              {needStat && statOption === i && (
                <div className="tour-event-stat-pick">
                  {(['vo', 'da', 'vi'] as const).map((s) => (
                    <button key={s} type="button" className="ghost-btn small" onClick={() => onChoose(i, s)}>
                      {PERF_META[s].icon} {PERF_META[s].label} +{o.chooseStat}
                    </button>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
      <p className="choice-note">所有结果都在按钮上明示，不做盲选惩罚；需要星屑的选项在星屑不足时会被拒绝。</p>
    </ModalShell>
  );
}

function EventResultModal({ run, onContinue }: { run: TourRunState; onContinue: () => void }) {
  const ev = run.eventCtx ? EVENT_MAP[run.eventCtx.eventId] : null;
  const resolved = run.eventCtx?.resolved;
  if (!ev || !resolved) return null;
  return (
    <ModalShell eyebrow="EVENT · 结果" title={`${ev.icon} ${ev.title}`} className="tour-event-result-modal">
      <div className="tour-event-result">
        {resolved.lines.map((line, i) => (
          <p key={i} className={i === 0 ? 'tour-event-result__lead' : ''}>
            {i === 0 ? line : `· ${line}`}
          </p>
        ))}
      </div>
      <footer className="modal__foot">
        <span className="muted">事件结果已生效；继续后将进入下一日。</span>
        <button type="button" className="primary-btn" onClick={onContinue}>
          继续巡演 →
        </button>
      </footer>
    </ModalShell>
  );
}

// ───────────────────────── 事务所（商店） ─────────────────────────

function ShopModal({
  run,
  onBuy,
  onService,
  onLeave,
  onDetail,
}: {
  run: TourRunState;
  onBuy: (kind: 'card' | 'item' | 'drink', index: number) => void;
  onService: (service: 'remove' | 'train' | 'remove_accident') => void;
  onLeave: () => void;
  onDetail: (cardId: string) => void;
}) {
  const shop = run.shop;
  if (!shop) return null;
  const itemDef = shop.item ? ITEM_MAP[shop.item.itemId] : null;
  const removePrice = removeCardPrice(run);
  const tPrice = trainPrice(run);
  const accidentPrice = removeAccidentPrice(run);
  const hasAccident = run.deck.some((c) => isAccidentCard(c.cardId));
  const hasTrainable = run.deck.some((c) => !c.upgraded);
  return (
    <ModalShell eyebrow="OFFICE · 事务所" title={`事务所 · 当前星屑 ✦ ${run.stardust}`} className="tour-shop-modal">
      <div className="tour-shop-grid">
        <section className="tour-shop-section">
          <h3>卡牌（3 张）</h3>
          <div className="tour-shop-cards">
            {shop.cards.map((entry, i) => {
              const view = tourCardView(entry.cardId, false);
              if (!view) return null;
              const rarity = tourCardInfo(entry.cardId)?.rarity ?? 'N';
              return (
                <div key={i} className={`tour-shop-card ${entry.sold ? 'is-sold' : ''}`}>
                  <button type="button" className="tour-shop-card__face" onClick={() => onDetail(entry.cardId)} title="点击看详情">
                    <CardFace view={view} />
                  </button>
                  <div className="tour-shop-card__info">
                    <b>{view.name}</b>
                    <small>
                      {rarity} · {PERF_META[view.perf ?? 'vi'].label}
                    </small>
                    <button
                      type="button"
                      className="primary-btn small"
                      disabled={entry.sold || run.stardust < entry.price}
                      onClick={() => onBuy('card', i)}
                    >
                      {entry.sold ? '已售出' : `✦ ${entry.price}`}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <div className="tour-shop-side">
          <section className="tour-shop-section">
            <h3>演出道具</h3>
            {shop.item && itemDef ? (
              <div className={`tour-shop-row ${shop.item.sold ? 'is-sold' : ''}`}>
                <TourIcon id={itemDef.id} glyph={itemDef.icon} className="tour-shop-row__icon" />
                <div className="tour-shop-row__body">
                  <b>{itemDef.name}</b>
                  <small>{itemDef.text}</small>
                </div>
                <button
                  type="button"
                  className="primary-btn small"
                  disabled={shop.item.sold || run.stardust < shop.item.price}
                  onClick={() => onBuy('item', 0)}
                >
                  {shop.item.sold ? '已售出' : `✦ ${shop.item.price}`}
                </button>
              </div>
            ) : (
              <p className="muted">今日无道具在售。</p>
            )}
          </section>

          <section className="tour-shop-section">
            <h3>特调（2 杯）</h3>
            {shop.drinks.map((entry, i) => {
              const dr = DRINK_MAP[entry.drinkId];
              if (!dr) return null;
              return (
                <div key={i} className={`tour-shop-row ${entry.sold ? 'is-sold' : ''}`}>
                  <TourIcon id={dr.id} glyph={dr.icon} className="tour-shop-row__icon" />
                  <div className="tour-shop-row__body">
                    <b>{dr.name}</b>
                    <small>{dr.text}</small>
                  </div>
                  <button
                    type="button"
                    className="primary-btn small"
                    disabled={entry.sold || run.stardust < entry.price}
                    onClick={() => onBuy('drink', i)}
                  >
                    {entry.sold ? '已售出' : `✦ ${entry.price}`}
                  </button>
                </div>
              );
            })}
          </section>

          <section className="tour-shop-section">
            <h3>服务</h3>
            <div className="tour-shop-services">
              <button
                type="button"
                className="ghost-btn small"
                disabled={run.stardust < removePrice || run.deck.length <= 1}
                onClick={() => onService('remove')}
              >
                删牌 · ✦ {removePrice}
              </button>
              <button
                type="button"
                className="ghost-btn small"
                disabled={!hasTrainable || run.stardust < tPrice}
                onClick={() => onService('train')}
              >
                精进 · ✦ {tPrice}
              </button>
              <button
                type="button"
                className="ghost-btn small"
                disabled={!hasAccident || run.stardust < accidentPrice}
                onClick={() => onService('remove_accident')}
              >
                整理台本（移除事故牌）· ✦ {accidentPrice}
              </button>
            </div>
            <p className="muted">删牌每使用 1 次，之后的删牌费用 +15 星屑。</p>
          </section>
        </div>
      </div>
      <footer className="modal__foot">
        <span className="muted">库存只生成一次，离开即关闭；不出售 KEY 卡。</span>
        <button type="button" className="primary-btn" onClick={onLeave}>
          离开事务所 →（进入下一日）
        </button>
      </footer>
    </ModalShell>
  );
}

function RemoveModal({ run, onPick }: { run: TourRunState; onPick: (uid: string | null) => void }) {
  const price = removeCardPrice(run);
  return (
    <ModalShell eyebrow="OFFICE · 删牌" title={`删牌 · 选择要移除的卡牌（✦ ${price}）`} className="tour-remove-modal">
      <p className="mulligan-lead">
        移除 1 张牌组中的卡牌（进入本局移出区）。当前星屑 <b><Icon name="sparkles" size={12} /> {run.stardust}</b>；删牌次数 {run.removeCount}（每次 +15 星屑）。
      </p>
      <DeckCardGrid cards={run.deck} onSelect={(c) => onPick(c.uid)} selectable={() => true} />
      <footer className="modal__foot">
        <span className="muted">基础牌、收集牌、事故牌均可移除；牌组至少保留 1 张。</span>
        <button type="button" className="ghost-btn" onClick={() => onPick(null)}>
          取消
        </button>
      </footer>
    </ModalShell>
  );
}

function ChestModal({ run, onContinue }: { run: TourRunState; onContinue: () => void }) {
  const res = run.chestResult;
  if (!res) return null;
  const item = res.itemId ? ITEM_MAP[res.itemId] : null;
  return (
    <ModalShell eyebrow="SUPPLY · 物资" title="开箱 · 物资补给" className="tour-chest-modal">
      <div className="tour-chest-body">
        {item ? (
          <>
            <TourIcon id={item.id} glyph={item.icon} className="tour-chest-icon" />
            <h3>获得演出道具「{item.name}」</h3>
            <p>{item.text}</p>
            <p className="tour-chest-stardust">星屑 +{res.stardust}</p>
          </>
        ) : (
          <>
            <span className="tour-chest-icon">✦</span>
            <h3>已拥有全部可用演出道具</h3>
            <p>宝箱中的道具转化为星屑。</p>
            <p className="tour-chest-stardust">星屑 +{res.stardust}{res.dupConverted ? '（含重复道具转化 25）' : ''}</p>
          </>
        )}
      </div>
      <footer className="modal__foot">
        <span className="muted">道具无耐久、整局生效、同名不重复获得（重复时改为 25 星屑）。</span>
        <button type="button" className="primary-btn" onClick={onContinue}>
          收下并继续 →
        </button>
      </footer>
    </ModalShell>
  );
}

// ───────────────────────── 牌组 / 道具 / 特调 抽屉 ─────────────────────────

function DrawerModal({
  run,
  drawer,
  onClose,
  onUseDrink,
  onDetailCard,
}: {
  run: TourRunState;
  drawer: 'deck' | 'items' | 'drinks';
  onClose: () => void;
  onUseDrink: (index: number) => void;
  onDetailCard: (card: TourDeckCard) => void;
}) {
  const grouped = new Map<string, { card: TourDeckCard; count: number }>();
  for (const c of run.deck) {
    const key = `${c.cardId}:${c.upgraded ? '1' : '0'}`;
    const cur = grouped.get(key);
    if (cur) cur.count += 1;
    else grouped.set(key, { card: c, count: 1 });
  }
  return (
    <ModalShell
      eyebrow={drawer === 'deck' ? 'DECK' : drawer === 'items' ? 'ITEMS' : 'DRINKS'}
      title={drawer === 'deck' ? `牌组（${run.deck.length} 张）` : drawer === 'items' ? `演出道具（${run.items.length} 件）` : `特调（${run.drinks.length} / 3）`}
      className="tour-drawer-modal"
      onClose={onClose}
    >
      {drawer === 'deck' && (
        <div className="tour-deck-list">
          {Array.from(grouped.values()).map(({ card, count }) => {
            const view = tourDeckCardView(card);
            const info = tourCardInfo(card.cardId);
            if (!view) return null;
            return (
              <button key={card.uid} type="button" className="tour-deck-row" onClick={() => onDetailCard(card)}>
                <span className="tour-deck-row__name">
                  {info?.name ?? card.cardId}
                  {card.upgraded && <em>★ 已精进</em>}
                </span>
                <small>
                  {view.face === 'tour' && view.perf ? `${PERF_META[view.perf].label} · ` : ''}
                  {info?.type === 'character' ? `${view.atk}/${view.def}` : '法术'}
                </small>
                <b>×{count}</b>
              </button>
            );
          })}
        </div>
      )}

      {drawer === 'items' && (
        <div className="tour-item-list">
          {run.items.length === 0 ? (
            <p className="muted">还没有演出道具。</p>
          ) : (
            run.items.map((id) => {
              const it = ITEM_MAP[id];
              if (!it) return null;
              return (
                <div key={id} className="tour-item-row">
                  <TourIcon id={it.id} glyph={it.icon} className="tour-item-row__icon" />
                  <div>
                    <b>{it.name}</b>
                    <small>{it.text}</small>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {drawer === 'drinks' && (
        <div className="tour-drink-drawer">
          <div className="tour-drink-slots">
            {[0, 1, 2].map((i) => {
              const id = run.drinks[i];
              const dr = id ? DRINK_MAP[id] : null;
              return (
                <div key={i} className={`tour-drink-slot ${dr ? 'is-filled' : ''}`}>
                  {dr ? (
                    <>
                      <TourIcon id={dr.id} glyph={dr.icon} className="tour-drink-slot__icon" size={30} radius={9} />
                      <b>{dr.name}</b>
                      <small>{dr.text}</small>
                      <button
                        type="button"
                        className="primary-btn small"
                        disabled={dr.timing === 'turn'}
                        title={dr.timing === 'turn' ? '只能在战斗中的自己回合饮用' : '可在任意时机（战斗外 / 战斗内自己回合）饮用'}
                        onClick={() => onUseDrink(i)}
                      >
                        饮用
                      </button>
                    </>
                  ) : (
                    <>
                      <span className="tour-drink-slot__icon">＋</span>
                      <b>空位</b>
                      <small>可在事务所购买，或从事件 / 奖励获得</small>
                    </>
                  )}
                </div>
              );
            })}
          </div>
          <p className="muted">
            特调占 3 格，使用后消耗；战斗外只能饮用「任意时机」的特调（蜂蜜柠檬水 / 冰红茶 / 冰糖雪梨）；其余只能在自己的回合（战斗内）饮用；满 3 格拿到新特调时需选择替换或丢弃。
          </p>
        </div>
      )}

      <footer className="modal__foot">
        <span className="muted">{drawer === 'deck' ? '点击任意条目可查看巡演面详情并翻到共演面对照。' : ''}</span>
        <button type="button" className="primary-btn" onClick={onClose}>
          关闭
        </button>
      </footer>
    </ModalShell>
  );
}

function DrinkChoiceModal({ run, onChoice }: { run: TourRunState; onChoice: (choice: number | 'discard') => void }) {
  const id = run.pendingDrink;
  const dr = id ? DRINK_MAP[id] : null;
  if (!dr) return null;
  return (
    <ModalShell eyebrow="DRINK · 特调栏已满" title={`新获得「${dr.name}」，如何处理？`} className="tour-drink-modal">
      <div className="tour-drink-new">
        <TourIcon id={dr.id} glyph={dr.icon} size={46} radius={13} />
        <div>
          <b>{dr.name}</b>
          <small>{dr.text}</small>
        </div>
      </div>
      <div className="tour-drink-replace">
        {run.drinks.map((oldId, i) => {
          const old = DRINK_MAP[oldId];
          if (!old) return null;
          return (
            <button key={`${oldId}-${i}`} type="button" className="tour-drink-replace__btn" onClick={() => onChoice(i)}>
              <TourIcon id={old.id} glyph={old.icon} size={34} radius={10} />
              <div>
                <b>{old.name}</b>
                <small>{old.text}</small>
              </div>
              <em>替换</em>
            </button>
          );
        })}
      </div>
      <footer className="modal__foot">
        <span className="muted">也可以直接丢弃新获得的特调。</span>
        <button type="button" className="ghost-btn" onClick={() => onChoice('discard')}>
          丢弃「{dr.name}」
        </button>
      </footer>
    </ModalShell>
  );
}

// ───────────────────────── 主组件：巡演局内界面（地图 + 节点） ─────────────────────────

export function TourRunScreen({
  run,
  settings,
  settlement,
  onAction,
  onOpenRules,
  onOpenArchive,
  onRetry,
  onExitSetup,
}: {
  run: TourRunState;
  settings: GameSettings;
  settlement: SettleResult | null;
  onAction: (action: TourAction) => { ok: boolean; error?: string };
  onOpenRules: () => void;
  onOpenArchive: () => void;
  onRetry: () => void;
  onExitSetup: () => void;
}) {
  const [toast, showToast] = useToast();
  const [drawer, setDrawer] = useState<'deck' | 'items' | 'drinks' | null>(null);
  const [detail, setDetail] = useState<DetailState | null>(null);
  const [confirmAbandon, setConfirmAbandon] = useState(false);

  const perform = (action: TourAction): boolean => {
    const res = onAction(action);
    if (!res.ok) {
      showToast(res.error ?? '无法执行');
      playSfx('cancel');
      return false;
    }
    setDrawer(null);
    return true;
  };

  if (run.phase === 'result') {
    return (
      <TourResultScreen
        run={run}
        settlement={settlement}
        onRetry={onRetry}
        onSetup={onExitSetup}
        onArchive={onOpenArchive}
      />
    );
  }

  if (run.phase === 'battle' && run.battle) {
    return (
      <TourBattleScreen run={run} settings={settings} onAction={onAction} onOpenRules={onOpenRules} />
    );
  }

  const meta = actMeta(run.act);
  const map = run.maps[run.act - 1];
  const avail = availableNodes(map, run.column, run.currentNodeId);
  const availIds = new Set(avail.map((n) => n.id));
  const boss = ENEMIES[meta.bossId];

  const openDeckDetail = (card: TourDeckCard) => {
    const view = tourDeckCardView(card);
    if (!view) return;
    setDetail({
      view,
      flipView: duelFlip(card.cardId),
      note: card.upgraded ? '已精进：显示升级后的巡演面；可翻到共演面对照（共演面不随巡演精进变化）。' : '当前为巡演面；可翻到共演面对照。',
    });
  };

  const openOfferDetail = (cardId: string) => {
    const view = tourCardView(cardId, false);
    if (!view) return;
    setDetail({ view, flipView: duelFlip(cardId), note: '奖励预览：加入牌组后以巡演面使用；可翻到共演面对照。' });
  };

  return (
    <div className="tour-run-root">
      {/* HUD */}
      <header className="tour-hud">
        <div className="tour-hud__left">
          <div className={`tour-hud__hero tour-hud__hero--${heroColor(run.heroId)}`}>
            <span className="tour-hud__avatar">{heroIcon(run.heroId)}</span>
            <div>
              <strong>{heroName(run.heroId)}</strong>
              <small>
                第 {run.act} 幕 · {meta.title} · {meta.venue}
              </small>
            </div>
          </div>
          <div className="tour-hud__aura">
            <div className="tour-hud__aura-row">
              <span>气场</span>
              <b>
                {run.aura} <i>/ {run.maxAura}</i>
              </b>
            </div>
            <div className="aura-track">
              <div
                className={`aura-fill ${run.aura <= run.maxAura * 0.35 ? 'is-low' : ''}`}
                style={{ width: `${Math.max(0, Math.min(100, (run.aura / Math.max(1, run.maxAura)) * 100))}%` }}
              />
            </div>
          </div>
          <div className="tour-hud__stats">
            {(['vo', 'da', 'vi'] as const).map((k) => {
              const pm = PERF_META[k];
              const tier = tierOf(run.stats[k]);
              return (
                <div key={k} className={`tour-stat tour-stat--${k}`} title={`${pm.label}：${pm.desc}`}>
                  <span className="tour-stat__icon"><Icon name={PERF_ICONS[k]} size={13} /></span>
                  <div className="tour-stat__body">
                    <small>{pm.label}</small>
                    <b>{run.stats[k]}</b>
                  </div>
                  <span className="tour-stat__dots">
                    {[0, 1, 2].map((i) => (
                      <i key={i} className={tier > i ? 'is-on' : ''} />
                    ))}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
        <div className="tour-hud__right">
          <span className="tour-hud__res" title="星屑：事务所消费货币">
            <small>星屑</small>
            <b>✦ {run.stardust}</b>
          </span>
          <span className="tour-hud__res" title="粉丝：终场评价（不消费）">
            <small>粉丝</small>
            <b><Icon name="heart" size={12} /> {run.fans}</b>
          </span>
          <span className="tour-hud__res" title="巡演等级">
            <small>难度</small>
            <b><Icon name="level" size={12} /> Lv.{run.difficulty}</b>
          </span>
          <div className="tour-hud__btns">
            <button type="button" className="tour-hud-btn" onClick={() => setDrawer('deck')}>
              <Icon name="cards" size={11} />
              牌组 <b>{run.deck.length}</b>
            </button>
            <button type="button" className="tour-hud-btn" onClick={() => setDrawer('items')}>
              <Icon name="backpack" size={11} />
              道具 <b>{run.items.length}</b>
            </button>
            <button type="button" className="tour-hud-btn" onClick={() => setDrawer('drinks')}>
              <Icon name="potion" size={11} />
              特调 <b>{run.drinks.length}/3</b>
            </button>
            <button type="button" className="tour-hud-btn" onClick={onOpenRules}>
              <Icon name="book" size={11} />
              规则
            </button>
            <button type="button" className="tour-hud-btn tour-hud-btn--danger" onClick={() => setConfirmAbandon(true)}>
              <Icon name="close" size={11} />
              放弃
            </button>
          </div>
        </div>
      </header>

      {/* 地图 */}
      <main className="tour-map-main">
        <section className="tour-map-head panel">
          <div className="tour-map-head__title">
            <span className="eyebrow">
              ACT {run.act} · {meta.en}
            </span>
            <h1>
              第 {run.act} 幕 · {meta.title}
            </h1>
            <p>
              {meta.venue} · {meta.summary}
            </p>
          </div>
          <div className="tour-map-head__boss">
            <small>幕终 Boss · 第 7 日</small>
            <strong>
              {boss?.icon} {boss?.name}
            </strong>
            <span>声势 {boss?.momentum} · 二阶段安可</span>
          </div>
          <div className="tour-map-head__progress">
            <small>日程进度</small>
            <b>第 {Math.min(7, run.column + 1)} / 7 日</b>
            <span>已走过 {run.column} / 7 日</span>
          </div>
        </section>

        {run.lastOutcome && <div className="tour-outcome-banner">✦ {run.lastOutcome}</div>}

        <section className="tour-map-cols" aria-label="巡演日程表">
          {[0, 1, 2, 3, 4, 5, 6].map((col) => {
            const nodes = mapNodesOfCol(map, col);
            const isCurrentCol = col === run.column;
            const colLabel = col === 0 ? '首演' : col === 6 ? '专场' : col === 5 ? '调整日' : `第 ${col + 1} 日`;
            return (
              <div
                key={col}
                className={`tour-map-col ${isCurrentCol ? 'is-current' : ''} ${col < run.column ? 'is-past' : ''}`}
              >
                <header className="tour-map-col__head">
                  <small>第 {col + 1} 日</small>
                  <span>{colLabel}</span>
                </header>
                <div className="tour-map-col__nodes">
                  {nodes.map((node) => {
                    const isAvailable = isCurrentCol && availIds.has(node.id);
                    const visited = node.id === run.currentNodeId;
                    const nm = NODE_META[node.type];
                    const stateClass = visited ? 'is-visited' : isAvailable ? 'is-available' : col < run.column ? 'is-past' : 'is-locked';
                    return (
                      <button
                        key={node.id}
                        type="button"
                        className={`tour-node tour-node--${node.type} ${stateClass}`}
                        disabled={!isAvailable}
                        onClick={() => perform({ type: 'ENTER_NODE', nodeId: node.id })}
                        title={`${nm.label}：${nm.desc}`}
                      >
                        <span className="tour-node__icon"><Icon name={NODE_ICONS[node.type]} size={18} /></span>
                        <span className="tour-node__label">
                          {nm.label}
                          {node.sp && <em>SP</em>}
                          {node.lane && <em className={`tour-node__lane tour-node__lane--${node.lane}`}>{LANE_META[node.lane].short}</em>}
                        </span>
                        {node.type === 'boss' && <small>{boss?.name}</small>}
                        {node.type === 'elite' && <small>+演出道具</small>}
                        {node.type === 'rehearsal' && <small>属性 +{2 + (run.plans.includes('plan_strength') ? 1 : 0)}{node.sp ? ' → +' + (3 + (run.plans.includes('plan_strength') ? 1 : 0)) : ''}</small>}
                        {node.type === 'rest' && <small>回复 {Math.round(restHealPercent(run) * 100)}%</small>}
                        {node.type === 'shop' && <small>买牌 / 服务</small>}
                        {node.type === 'event' && <small>2–3 选 1</small>}
                        {node.type === 'chest' && <small>道具 + 星屑</small>}
                        {node.type === 'mystery' && <small>随机揭晓</small>}
                        {node.type === 'performance' && <small>星屑 +12–18</small>}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </section>

        <div className="tour-map-legend">
          {(Object.keys(NODE_META) as (keyof typeof NODE_META)[]).map((t) => (
            <span key={t} className={`tour-legend-chip tour-legend-chip--${t}`}>
              <i><Icon name={NODE_ICONS[t]} size={12} /></i>
              {NODE_META[t].label}
            </span>
          ))}
          <span className="tour-legend-chip tour-legend-chip--lane">{LANE_META.steady.short} {LANE_META.steady.label} · {LANE_META.risk.short} {LANE_META.risk.label}</span>
          <span className="tour-legend-hint">当前列发光的节点可进入（稳妥 / 冒险双轨分叉，无死路）</span>
        </div>
      </main>

      {/* 阶段弹窗 */}
      {run.phase === 'plan' && <PlanModal run={run} onPick={(id) => perform({ type: 'CHOOSE_PLAN', planId: id })} />}
      {run.phase === 'offer' && <OfferModal run={run} onPick={(cardId) => perform({ type: 'PICK_OFFER', cardId })} />}
      {run.phase === 'rehearsal' && <RehearsalModal run={run} onChoose={(stat) => perform({ type: 'REHEARSAL_CHOICE', stat })} />}
      {run.phase === 'rest' && <RestModal run={run} onChoose={(choice) => perform({ type: 'REST_CHOICE', choice })} />}
      {run.phase === 'train' && <TrainModal run={run} onPick={(uid) => perform({ type: 'TRAIN_PICK', uid })} />}
      {run.phase === 'event' && <EventModal run={run} onChoose={(optionIndex, stat) => perform({ type: 'EVENT_CHOICE', optionIndex, stat })} />}
      {run.phase === 'event_result' && <EventResultModal run={run} onContinue={() => perform({ type: 'EVENT_CONTINUE' })} />}
      {run.phase === 'shop' && (
        <ShopModal
          run={run}
          onBuy={(kind, index) => perform({ type: 'SHOP_BUY', kind, index })}
          onService={(service) => perform({ type: 'SHOP_SERVICE', service })}
          onLeave={() => perform({ type: 'SHOP_LEAVE' })}
          onDetail={openOfferDetail}
        />
      )}
      {run.phase === 'remove' && <RemoveModal run={run} onPick={(uid) => perform({ type: 'SHOP_REMOVE_PICK', uid })} />}
      {run.phase === 'chest' && <ChestModal run={run} onContinue={() => perform({ type: 'CHEST_CONTINUE' })} />}

      {drawer && (
        <DrawerModal
          run={run}
          drawer={drawer}
          onClose={() => setDrawer(null)}
          onUseDrink={(index) => perform({ type: 'USE_DRINK', index })}
          onDetailCard={openDeckDetail}
        />
      )}
      {run.pendingDrink && <DrinkChoiceModal run={run} onChoice={(choice) => perform({ type: 'DRINK_CHOICE', choice })} />}

      {confirmAbandon && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="放弃巡演确认"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setConfirmAbandon(false);
          }}
        >
          <div className="modal confirm-modal">
            <span className="eyebrow">ABANDON TOUR?</span>
            <h2>放弃本局巡演？</h2>
            <p>放弃后本局立即结算（记为「中止」），已击败的 Boss 与档案进度照常写入，但不会获得本局的通关评价。</p>
            <div className="confirm-modal__actions">
              <button type="button" className="ghost-btn" onClick={() => setConfirmAbandon(false)}>
                继续巡演
              </button>
              <button
                type="button"
                className="primary-btn"
                onClick={() => {
                  setConfirmAbandon(false);
                  perform({ type: 'ABANDON' });
                }}
              >
                确认放弃
              </button>
            </div>
          </div>
        </div>
      )}

      <CardDetailModal
        view={detail?.view ?? null}
        flipView={detail?.flipView ?? null}
        flipLabel="翻到共演面"
        flipBackLabel="翻回巡演面"
        note={detail?.note}
        onClose={() => setDetail(null)}
      />
      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}
