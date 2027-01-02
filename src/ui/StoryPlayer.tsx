import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  STORY_CHARACTERS,
  STORY_NARRATOR,
  episodeNumber,
  episodeScene,
  formatStoryDate,
  getAgency,
  getStoryCharacter,
  type StoryEpisode,
  type StorySpeakerId,
} from '../game/story';
import { CARD_MAP } from '../game/data';
import { Icon } from './Icon';
import { MioPortrait } from './MioPortrait';
import { AkanePortrait } from './AkanePortrait';

/**
 * 剧情播放器（Galgame 式）
 * ─ 舞台式对话栏：脚灯、幕布、追光、检票口式姓名牌
 * ─ 制作人没有立绘：只在台词栏以姓名牌发声，画面保持空舞台 / 立绘角色聆听
 * ─ 立绘角色（月城澪 / 桐生茜）按场景使用正式差分立绘，显示最近一次发言的那一位
 */
export function StoryPlayer({
  episode,
  initialLine = 0,
  onClose,
  onProgress,
  onComplete,
  onRestart,
}: {
  episode: StoryEpisode;
  initialLine?: number;
  onClose: () => void;
  onProgress: (lineIndex: number) => void;
  onComplete: () => void;
  onRestart: () => void;
}) {
  const total = episode.lines.length;
  const safeStart = Math.max(0, Math.min(total - 1, Math.floor(initialLine)));
  const [index, setIndex] = useState(safeStart);
  const [ended, setEnded] = useState(false);
  const [auto, setAuto] = useState(false);
  const [fast, setFast] = useState(false);

  const indexRef = useRef(index);
  indexRef.current = index;
  const endedRef = useRef(ended);
  endedRef.current = ended;

  const line = episode.lines[Math.min(index, total - 1)];
  const scene = episodeScene(episode, line.scene);
  const speaker: StorySpeakerId = line.speaker;
  const isProducer = speaker === 'producer';
  // 立绘位显示最近一次发言的立绘角色（月城澪 / 桐生茜）
  const spriteSpeaker = useMemo<'mio' | 'akane' | null>(() => {
    for (let i = index; i >= 0; i--) {
      const sp = episode.lines[i].speaker;
      if (sp === 'mio' || sp === 'akane') return sp;
    }
    return null;
  }, [episode, index]);
  const agency = getAgency(episode.agencyId);
  const number = Math.max(1, episodeNumber(episode));

  // 入场 / 退场时锁定页面滚动
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  const finish = useCallback(() => {
    setAuto(false);
    setFast(false);
    setEnded(true);
    onComplete();
  }, [onComplete]);

  const advance = useCallback(() => {
    if (endedRef.current) return;
    const cur = indexRef.current;
    if (cur >= total - 1) {
      finish();
      return;
    }
    const next = cur + 1;
    setIndex(next);
    onProgress(next);
  }, [finish, onComplete, onProgress, total]);

  const back = useCallback(() => {
    setAuto(false);
    setFast(false);
    if (endedRef.current) return;
    const cur = indexRef.current;
    if (cur <= 0) return;
    const next = cur - 1;
    setIndex(next);
    onProgress(next);
  }, [onProgress]);

  const restart = useCallback(() => {
    setAuto(false);
    setFast(false);
    setEnded(false);
    setIndex(0);
    onRestart();
  }, [onRestart]);

  // 自动播放 / 快进
  useEffect(() => {
    if (ended || (!auto && !fast)) return;
    const delay = fast ? 150 : 2500;
    const timer = window.setTimeout(() => {
      advance();
    }, delay);
    return () => window.clearTimeout(timer);
  }, [index, ended, auto, fast, advance]);

  // 键盘操作：空格 / 回车下一句，← 回看，Esc 退出，A 自动，F 快进
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === ' ' || e.key === 'Enter' || e.key === 'ArrowRight' || e.key === 'ArrowDown') {
        e.preventDefault();
        advance();
      } else if (e.key === 'ArrowLeft' || e.key === 'Backspace') {
        e.preventDefault();
        back();
      } else if (e.key === 'a' || e.key === 'A') {
        if (!endedRef.current) {
          setAuto((v) => !v);
          setFast(false);
        }
      } else if (e.key === 'f' || e.key === 'F') {
        if (!endedRef.current) {
          setFast((v) => !v);
          setAuto(false);
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [advance, back, onClose]);

  const speakerLabel = speaker === 'narrator' ? STORY_NARRATOR.name : getStoryCharacter(speaker).name;
  const speakerEn = speaker === 'narrator' ? STORY_NARRATOR.nameEn : getStoryCharacter(speaker).nameEn;
  const speakerRole = speaker === 'narrator' ? STORY_NARRATOR.role : getStoryCharacter(speaker).role;
  const speakerTone = speaker === 'narrator' ? 'note' : getStoryCharacter(speaker).tone;
  const progressPct = ((index + 1) / total) * 100;
  const isLastLine = index >= total - 1;

  return (
    <div
      className={`story-player story-player--${scene.id} story-tone--${speakerTone}`}
      role="dialog"
      aria-modal="true"
      aria-label={`${episode.title} · 剧情放映`}
      onClick={() => {
        if (!ended) advance();
      }}
    >
      {/* 舞台背景层 */}
      <div className="story-bg" aria-hidden="true">
        <div className="story-bg__wash" />
        <div className="story-bg__moon" />
        <div className="story-bg__rain" />
        <div className="story-bg__windows" />
        <div className="story-bg__curtain story-bg__curtain--l" />
        <div className="story-bg__curtain story-bg__curtain--r" />
        <div className="story-bg__beam story-bg__beam--a" />
        <div className="story-bg__beam story-bg__beam--b" />
        <div className="story-bg__floor" />
        <div className="story-bg__grain" />
        <div className="story-bg__dust">
          <span /><span /><span /><span /><span /><span /><span /><span />
        </div>
      </div>

      {/* 顶部 HUD */}
      <header className="story-hud" onClick={(e) => e.stopPropagation()}>
        <button type="button" className="story-exit" onClick={onClose} aria-label="退出放映，返回放映馆">
          <Icon name="close" size={14} /> 退出放映
        </button>
        <div className="story-hud__meta">
          <span className="story-hud__eyebrow">
            SCREENING HALL · {agency?.name ?? '剧情'} · 第 {String(number).padStart(2, '0')} 期
          </span>
          <strong>{episode.title}</strong>
          <span className="story-hud__scene">
            <i>{scene.label}</i> {scene.title}
          </span>
        </div>
        <div className="story-hud__progress" aria-label={`放映进度 ${index + 1} / ${total}`}>
          <div className="story-hud__count">
            <span>{String(index + 1).padStart(2, '0')}</span>
            <small>/ {total}</small>
          </div>
          <div className="story-hud__bar">
            <span style={{ width: `${progressPct}%` }} />
          </div>
        </div>
      </header>

      {/* 幕布上沿与舞台框 */}
      <div className="story-valance" aria-hidden="true">
        <span className="story-valance__fringe" />
        <span className="story-valance__bulbs">
          {Array.from({ length: 16 }).map((_, i) => (
            <i key={i} style={{ animationDelay: `${(i % 5) * 0.22}s` }} />
          ))}
        </span>
      </div>

      {/* 场景标题：进入新场景时淡入淡出 */}
      {!ended && (
        <div className="story-scene-title" key={scene.id} aria-hidden="true">
          <small>{scene.label}</small>
          <strong>{scene.title}</strong>
          <em>{scene.subtitle}</em>
        </div>
      )}

      {/* 角色立绘位 */}
      {!ended && (
        <div className={`story-cast ${spriteSpeaker ? 'has-mio' : 'is-empty'}`} aria-hidden="true">
          {!spriteSpeaker && (
            <div className="story-empty-stage">
              <span className="story-empty-stage__spot" />
              <span className="story-empty-stage__line">追光已就位 · 等待演员入场</span>
            </div>
          )}
          {spriteSpeaker && (
            <div className={`story-sprite ${speaker === spriteSpeaker ? 'is-speaking' : 'is-listening'}`}>
              <div className="story-sprite__halo" />
              {spriteSpeaker === 'mio' ? (
                <MioPortrait scene={scene.id} expr={line.expr} speaking={speaker === 'mio'} />
              ) : (
                <AkanePortrait scene={scene.id} expr={line.expr} speaking={speaker === 'akane'} />
              )}
              <div className="story-sprite__plate">
                <span className="story-sprite__name">{STORY_CHARACTERS[spriteSpeaker].name}</span>
                <span className="story-sprite__en">{STORY_CHARACTERS[spriteSpeaker].nameEn}</span>
              </div>
            </div>
          )}
        </div>
      )}

      {/* 对话栏 */}
      {!ended && (
        <section
          className={`story-dialogue story-dialogue--${speaker}`}
          aria-live="polite"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="story-dialogue__bulbs" aria-hidden="true">
            {Array.from({ length: 22 }).map((_, i) => <i key={i} />)}
          </div>
          {isProducer && (
            <div className="story-offstage">
              <span className="story-offstage__icon"><Icon name="mic" size={14} /></span>
              <span>
                <strong>制作人</strong>
                <small>无立绘角色 · 画外发声</small>
              </span>
            </div>
          )}
          <div className="story-nameplate">
            <span className="story-nameplate__badge">
              {speaker === 'narrator' ? <Icon name="book" size={14} /> : speaker === 'producer' ? <Icon name="mic" size={14} /> : <Icon name="star" size={14} />}
            </span>
            <span className="story-nameplate__text">
              <small>{speakerRole}{speaker === 'producer' ? ' · 无立绘' : ''}</small>
              <strong>
                {speakerLabel}
                <em>{speakerEn}</em>
              </strong>
            </span>
            <span className="story-nameplate__ticket" aria-hidden="true">
              <Icon name="sparkles" size={12} />
              {String(number).padStart(2, '0')}-{String(index + 1).padStart(2, '0')}
            </span>
          </div>

          <div className="story-dialogue__body">
            <span className="story-dialogue__quote" aria-hidden="true">“</span>
            <p key={`${scene.id}-${index}`} className="story-line">{line.text}</p>
          </div>

          <div className="story-dialogue__foot">
            <span className="story-dialogue__hint">
              点击任意处 / 空格 · 继续
            </span>
            <div className="story-controls" role="group" aria-label="放映控制">
              <button
                type="button"
                className="story-ctrl"
                onClick={back}
                disabled={index <= 0}
                aria-label="回看上一句"
              >
                <Icon name="arrow-left" size={13} /> 回看
              </button>
              <button
                type="button"
                className={`story-ctrl story-ctrl--auto ${auto ? 'is-active' : ''}`}
                onClick={() => {
                  setAuto((v) => !v);
                  setFast(false);
                }}
                aria-pressed={auto}
                aria-label="自动播放"
              >
                {auto ? <Icon name="pause" size={13} /> : <span className="story-ctrl__dot" aria-hidden="true" />}
                自动
              </button>
              <button
                type="button"
                className={`story-ctrl story-ctrl--fast ${fast ? 'is-active' : ''}`}
                onClick={() => {
                  setFast((v) => !v);
                  setAuto(false);
                }}
                aria-pressed={fast}
                aria-label="快进播放"
              >
                <Icon name="double" size={13} /> 快进
              </button>
              <button
                type="button"
                className="story-ctrl story-ctrl--next"
                onClick={advance}
                aria-label={isLastLine ? '结束放映' : '下一句'}
              >
                {isLastLine ? '谢幕' : '下一句'} <Icon name="arrow-right" size={13} />
              </button>
            </div>
          </div>
        </section>
      )}

      {/* 放映结束卡 */}
      {ended && (
        <div className="story-endcard" role="document" onClick={(e) => e.stopPropagation()}>
          <div className="story-endcard__inner">
            <span className="story-endcard__eyebrow">THE END · 本集完</span>
            <div className="story-endcard__mark" aria-hidden="true">✦</div>
            <h2>{episode.title}</h2>
            <p className="story-endcard__en">{episode.titleEn}</p>
            <blockquote>{episode.tagline}</blockquote>
            {Object.values(CARD_MAP)
              .filter((c) => c.unlockEpisodeId === episode.id)
              .map((rc) => (
                <div key={rc.id} className="story-unlock-reward" role="status">
                  <span className="story-unlock-reward__badge">剧情奖励 · 已解锁构筑卡牌</span>
                  <strong>【{rc.name}】</strong>
                  <small>{rc.rarity} · KEY 主役（同名构筑限 1 张）· 已可在月城澪的卡组构筑中投入使用</small>
                </div>
              ))}
            <div className="story-endcard__meta">
              <span>{agency?.name ?? '剧情'}</span>
              <i />
              <span>第 {String(number).padStart(2, '0')} 期</span>
              <i />
              <span>{formatStoryDate(episode.addedAt)} 上映</span>
            </div>
            <div className="story-endcard__actions">
              <button type="button" className="story-endcard__primary" onClick={restart}>
                <Icon name="refresh" size={14} /> 重新放映
              </button>
              <button type="button" className="story-endcard__ghost" onClick={onClose}>
                <Icon name="arrow-left" size={14} /> 返回放映馆
              </button>
            </div>
            <p className="story-endcard__next">NEXT FEATURE · 下一期即将开机</p>
          </div>
        </div>
      )}
    </div>
  );
}
