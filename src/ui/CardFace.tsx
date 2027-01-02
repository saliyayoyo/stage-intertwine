import { useRef } from 'react';
import { KEYWORD_LABEL, TYPE_LABEL } from '../game/data';
import type { CardView } from '../game/types';
import { PERF_META } from '../game/tour/cards';
import { CardArt, hasCustomCardArt } from './CardArt';
import { Icon } from './Icon';

export function CardFace({
  view,
  className = '',
}: {
  view: CardView;
  className?: string;
}) {
  const isCharacter = view.type === 'character' || view.type === 'token';
  const rarity = view.rarity ?? 'N';
  const isTour = view.face === 'tour';
  const isEnsemble = view.face === 'ensemble';
  const typeParts: string[] = [TYPE_LABEL[view.type]];
  for (const kw of view.keywords ?? []) typeParts.push(KEYWORD_LABEL[kw]);
  if (view.relay) typeParts.push(`交接 ${view.relay}`);
  if (view.duration !== undefined) typeParts.push(`持续 ${view.duration}`);
  if (view.dormantX) typeParts.push('休眠 X');
  else if (view.dormant !== undefined) typeParts.push(`休眠 ${view.dormant}`);
  if (view.activate) typeParts.push('发动');
  const typeText = typeParts.join(' · ');
  const perf = view.perf ? PERF_META[view.perf] : null;

  // 长效果：悬停时按实际溢出量纵向滚动播放；离开时回到顶部
  const effectViewRef = useRef<HTMLDivElement>(null);
  const effectTrackRef = useRef<HTMLDivElement>(null);
  const startScroll = () => {
    const box = effectViewRef.current;
    const track = effectTrackRef.current;
    if (!box || !track) return;
    const dist = track.scrollHeight - box.clientHeight;
    if (dist > 2) {
      box.style.setProperty('--card-scroll', `${dist}px`);
      box.style.setProperty('--card-scroll-dur', `${Math.min(9, Math.max(2.4, dist / 16))}s`);
      box.classList.add('is-overflow');
    }
  };
  const stopScroll = () => {
    effectViewRef.current?.classList.remove('is-overflow');
  };

  return (
    <div
      className={`card card--${view.color} card--${view.type} card--rarity-${rarity.toLowerCase()} ${
        view.isKey ? 'card--key' : ''
      } ${isTour ? 'card--tour' : ''} ${isEnsemble ? 'card--ensemble' : ''} ${
        view.upgraded ? 'card--upgraded' : ''
      } ${
        view.accident ? 'card--accident' : ''
      } ${className}`}
      onMouseEnter={startScroll}
      onMouseLeave={stopScroll}
    >
      <div
        className={`card__art ${hasCustomCardArt(view.cardId, view.name) ? 'card__art--photo' : ''}`}
        aria-hidden="true"
      >
        <CardArt view={view} />
        <span className="card__spark card__spark--a">✦</span>
        <span className="card__spark card__spark--b">✧</span>
        <span className="card__spark card__spark--c">✧</span>
        <span className={`card__glyph ${isCharacter ? 'card__glyph--mini' : ''}`}>
          {view.icon}
        </span>
        <span className="card__beam" />
        {view.unitTag && (
          <span className="card__unit-tag" title={`组合标记：${view.unitTag}`}>
            {view.unitTag}
          </span>
        )}
        <span className="card__foil" />
      </div>

      <div className="card__namebar" title={view.name}>
        <span>{view.name}</span>
      </div>

      {isTour && perf && (
        <div
          className={`card__perf card__perf--${view.perf} ${view.accident ? 'card__perf--accident' : ''}`}
          title={`演出类型：${perf.label}`}
        >
          {view.accident ? '事故' : `${perf.icon} ${perf.label}`}
        </div>
      )}

      <div className="card__typebar">
        <span>{typeText}</span>
      </div>

      <div className="card__effect">
        <div className="card__effect-view" ref={effectViewRef}>
          <div className="card__effect-track" ref={effectTrackRef}>
            {isTour && !view.accident && (
              <em className="card__face-note">巡演面{view.upgraded ? ' · 已精进' : ''}</em>
            )}
            {isEnsemble && <em className="card__face-note">合演面</em>}
            <p>
              {view.isKey && (
                <span className="card__k-mark" title="KEY 主役" aria-label="KEY 主役">
                  K
                </span>
              )}
              {view.text}
            </p>
          </div>
        </div>
      </div>

      {isCharacter && (
        <div className="card__statbar" title="舞台能力 / 舞台经验">
          <div className="card__statbar-side card__statbar-side--atk">
            <span className="card__statbar-icon" aria-hidden="true">
              <Icon name="megaphone" size="1em" />
            </span>
            <small>舞台能力</small>
            <b>{view.atk ?? 0}</b>
          </div>
          <div className="card__statbar-side card__statbar-side--def">
            <span className="card__statbar-icon" aria-hidden="true">
              <Icon name="shield" size="1em" />
            </span>
            <small>舞台经验</small>
            <b>{view.def ?? 0}</b>
          </div>
        </div>
      )}

      <div
        className="card__rarity-tag"
        title={`稀有度：${rarity}`}
        aria-label={`稀有度 ${rarity}`}
      >
        {view.isToken ? 'TOKEN' : rarity}
      </div>
    </div>
  );
}
