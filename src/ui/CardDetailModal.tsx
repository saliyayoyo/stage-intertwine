import { useEffect, useState, type ReactNode } from 'react';
import {
  CARD_MAP,
  COLOR_META,
  KEYWORD_LABEL,
  TYPE_LABEL,
  scopeLabel,
} from '../game/data';
import { glossaryDesc, glossaryForView } from '../game/keywords';
import { PERF_META } from '../game/tour/cards';
import type { CardView } from '../game/types';
import { loadStoryProgress } from '../game/story';
import { isStoryCardUnlocked, storyCardUnlockHint } from '../game/storyUnlock';
import { CardFace } from './CardFace';

/**
 * 通用卡牌详情弹窗：构筑 / 图鉴 / 大厅 / 对局 / 巡演中点击卡牌上的 ⓘ（或右键）打开。
 * 展示大卡面、归属卡池、类型 / 稀有度 / 关键词、当前舞台能力 / 舞台经验、完整效果文本与风味台词。
 * 一卡两面：传入 flipView 时可翻到另一面（巡演入口默认展示巡演面并可翻回共演面，只读对照）。
 */
export function CardDetailModal({
  view,
  onClose,
  actions,
  flipView,
  flipLabel,
  flipBackLabel,
}: {
  view: CardView | null;
  onClose: () => void;
  /** 底部左侧的操作按钮（如「加入卡组」「减少一张」） */
  actions?: ReactNode;
  /** 情境提示（如对局中的「当前不可用：……」） */
  note?: string;
  /** 另一面的视图（翻面用） */
  flipView?: CardView | null;
  /** 未翻面时按钮文字（如「翻到巡演面」） */
  flipLabel?: string;
  /** 翻面后按钮文字（如「翻回共演面」） */
  flipBackLabel?: string;
}) {
  const [flipped, setFlipped] = useState(false);

  useEffect(() => {
    setFlipped(false);
  }, [view?.cardId, view?.face, view?.upgraded, view?.name]);

  useEffect(() => {
    if (!view) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [view, onClose]);

  if (!view) return null;

  const shown = flipped && flipView ? flipView : view;
  const def = shown.face !== 'ensemble' && shown.cardId ? CARD_MAP[shown.cardId] : undefined;
  const color = COLOR_META[shown.color];
  const isCharacter = shown.type === 'character' || shown.type === 'token';
  const keywords = shown.keywords ?? [];
  const keywordGlossary = glossaryForView(shown);
  const face = shown.face === 'tour' ? 'tour' : 'duel';
  const faceLabel = shown.face === 'tour' ? '巡演面' : shown.face === 'ensemble' ? '合演面' : '';
  const poolText = def
    ? scopeLabel(def)
    : shown.face === 'ensemble'
      ? '合演面 · 自走棋专属'
      : shown.face === 'tour'
        ? shown.accident
          ? '巡演专属 · 事故牌'
          : '巡演专属牌'
        : '衍生 Token';

  const rawTags: string[] = [
    color.label,
    TYPE_LABEL[shown.type],
    shown.rarity ?? (shown.isToken ? 'Token' : 'N'),
  ];
  if (faceLabel) rawTags.push(faceLabel);
  if (shown.perf) rawTags.push(`演出类型 · ${PERF_META[shown.perf].label}`);
  if (shown.upgraded) rawTags.push('已精进');
  if (shown.isKey) rawTags.push('KEY 主役');
  if (shown.unitTag) rawTags.push(`组合 · ${shown.unitTag}`);
  if (shown.activate) rawTags.push('发动');
  if (shown.relay) rawTags.push(`交接 ${shown.relay}`);
  if (shown.duration !== undefined) rawTags.push(`持续 ${shown.duration}`);
  if (shown.dormantX) rawTags.push('休眠 X');
  else if (shown.dormant !== undefined) rawTags.push(`休眠 ${shown.dormant}`);
  for (const kw of keywords) rawTags.push(KEYWORD_LABEL[kw]);
  rawTags.push(poolText);
  const tagTips = new Map<string, string>();
  for (const item of keywordGlossary) {
    const desc = glossaryDesc(item, face);
    tagTips.set(item.label, desc);
    if (item.id === 'relay' && shown.relay) tagTips.set(`交接 ${shown.relay}`, desc);
    if (item.id === 'duration' && shown.duration !== undefined) {
      tagTips.set(`持续 ${shown.duration}`, desc);
    }
    if (item.id === 'dormant' && shown.dormant !== undefined) {
      tagTips.set(`休眠 ${shown.dormant}`, desc);
    }
    if (item.id === 'dormant' && shown.dormantX) {
      tagTips.set('休眠 X', desc);
    }
    if (item.id === 'key') tagTips.set('KEY 主役', desc);
  }
  const tags = Array.from(new Set(rawTags)).map((text) => ({ text, tip: tagTips.get(text) }));

  return (
    <div
      className="modal-backdrop card-detail-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={`卡牌详情：${shown.name}`}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className={`modal card-detail-modal card-detail-modal--${shown.color}`}>
        <header className="card-detail__head">
          <div>
            <span className="eyebrow">
              CARD DETAIL · 卡牌详情{faceLabel ? ` · ${faceLabel}` : ''}
            </span>
            <h2>{shown.name}</h2>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="关闭卡牌详情">
            ✕
          </button>
        </header>

        <div className="card-detail__body">
          <div className="card-detail__stage">
            <div className="card-detail__card">
              <CardFace view={shown} />
            </div>
            <span className="card-detail__pool">{poolText}</span>
          </div>

          <div className="card-detail__info">
            <div className="card-detail__tags">
              {tags.map(({ text, tip }) => (
                <span key={text} title={tip} className={tip ? 'card-detail__tag--term' : undefined}>
                  {text}
                </span>
              ))}
            </div>

            {def?.unlockEpisodeId && (() => {
              const unlocked = isStoryCardUnlocked(def, loadStoryProgress().completedEver);
              return (
                <div className={`story-card-unlock-note ${unlocked ? 'is-unlocked' : 'is-locked'}`} role="status">
                  <b>{unlocked ? '✓ 剧情卡牌已解锁' : '🔒 剧情卡牌未解锁'}</b>
                  <span>
                    {unlocked
                      ? `已在放映馆看完《${storyCardUnlockHint(def).match(/《(.+)》/)?.[1] ?? '月城澪篇 01'}》，可在对应角色卡组构筑中使用（UR · KEY，同名限 1 张）。`
                      : `解锁条件：${storyCardUnlockHint(def)}（当前仅可预览，不能加入卡组）。`}
                  </span>
                </div>
              );
            })()}

            {isCharacter && (
              <div className="card-detail__stats">
                <div className="card-detail__stat card-detail__stat--atk">
                  <small>舞台能力</small>
                  <b>{shown.atk ?? 0}</b>
                </div>
                <div className="card-detail__stat card-detail__stat--def">
                  <small>舞台经验</small>
                  <b>{shown.def ?? 0}</b>
                </div>
              </div>
            )}

            <section className="card-detail__section">
              <h3>{faceLabel ? `${faceLabel}效果` : '卡牌效果'}</h3>
              <p>{shown.text}</p>
            </section>

            {keywordGlossary.length > 0 && (
              <section className="card-detail__section card-detail__section--glossary" aria-label="词条解释">
                <h3>词条解释</h3>
                <ul className="card-detail__glossary">
                  {keywordGlossary.map((item) => (
                    <li key={item.id}>
                      <b>{item.label}</b>
                      <span>{glossaryDesc(item, face)}</span>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {shown.flavor && (
              <section className="card-detail__section card-detail__section--flavor">
                <h3>舞台台词</h3>
                <p>“{shown.flavor}”</p>
              </section>
            )}

            <dl className="card-detail__meta">
              <div>
                <dt>卡池归属</dt>
                <dd>{poolText}</dd>
              </div>
              <div>
                <dt>卡牌编号</dt>
                <dd>{shown.cardId ?? '—'}</dd>
              </div>
              <div>
                <dt>颜色</dt>
                <dd>{color.label}</dd>
              </div>
            </dl>
          </div>
        </div>

        <footer className="modal__foot card-detail__foot">
          <div className="card-detail__actions">
            {actions}
            {flipView && (
              <button
                type="button"
                className="ghost-btn small card-detail__flip"
                onClick={() => setFlipped((f) => !f)}
              >
                {flipped ? flipBackLabel ?? '翻回上一面' : flipLabel ?? '翻到另一面'}
              </button>
            )}
          </div>
          <button type="button" className="primary-btn" onClick={onClose}>
            关闭
          </button>
        </footer>
      </div>
    </div>
  );
}
