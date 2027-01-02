import { useCallback, useMemo, useState } from 'react';
import { HERO_MAP } from '../game/data';
import {
  CINEMA_SECTIONS,
  STORY_CHARACTERS,
  STORY_EPISODES,
  completeStoryEpisode,
  episodeNumber,
  episodesForAgency,
  episodesForHero,
  formatStoryDate,
  getEpisode,
  loadStoryProgress,
  recordStoryPosition,
  restartStoryEpisode,
  saveStoryProgress,
  sortAgencies,
  type CinemaSectionId,
  type StoryEpisode,
  type StoryProgress,
} from '../game/story';
import { Icon } from './Icon';
import { MioPortrait } from './MioPortrait';
import { AkanePortrait } from './AkanePortrait';
import { StoryPlayer } from './StoryPlayer';
import { CollectionScreen } from './CollectionScreen';

/**
 * 放映馆 · 剧情分栏
 * 可按事务所切换，事务所内先列出旗下偶像（尚无个人剧情），再列出事务所剧集。
 * 剧集按期数（addedAt 升序）顺延上映；播放器支持回看 / 自动 / 快进 / 进度记忆。
 */
export function CinemaScreen({
  onBack,
  initialSection = 'story',
}: {
  onBack: () => void;
  /** 从底部导航「图鉴」进入时直接定位到卡池图鉴分栏 */
  initialSection?: CinemaSectionId;
}) {
  const agencies = useMemo(() => sortAgencies(), []);
  const [section, setSection] = useState<CinemaSectionId>(initialSection);
  const [agencyId, setAgencyId] = useState(agencies[0]?.id ?? 'agency_990');
  const [progress, setProgress] = useState<StoryProgress>(() => loadStoryProgress());
  const [activeId, setActiveId] = useState<string | null>(null);

  const agency = agencies.find((a) => a.id === agencyId) ?? agencies[0];
  const episodes = agency ? episodesForAgency(agency.id) : [];
  const activeEpisode = activeId ? getEpisode(activeId) : undefined;
  const totalEpisodes = STORY_EPISODES.length;
  const completedCount = progress.completed.length;

  const commit = useCallback((next: StoryProgress) => {
    saveStoryProgress(next);
    return next;
  }, []);

  const openEpisode = (ep: StoryEpisode) => {
    setActiveId(ep.id);
  };

  const closeEpisode = () => setActiveId(null);

  const handleProgress = (lineIndex: number) => {
    if (!activeEpisode) return;
    setProgress((prev) => commit(recordStoryPosition(prev, activeEpisode, lineIndex)));
  };

  const handleComplete = () => {
    if (!activeEpisode) return;
    setProgress((prev) => commit(completeStoryEpisode(prev, activeEpisode)));
  };

  const handleRestart = () => {
    if (!activeEpisode) return;
    setProgress((prev) => commit(restartStoryEpisode(prev, activeEpisode.id)));
  };

  if (activeEpisode) {
    return (
      <StoryPlayer
        key={activeEpisode.id}
        episode={activeEpisode}
        initialLine={progress.positions[activeEpisode.id] ?? 0}
        onClose={closeEpisode}
        onProgress={handleProgress}
        onComplete={handleComplete}
        onRestart={handleRestart}
      />
    );
  }

  return (
    <div className="subscreen cinema-screen">
      {/* 与主页同一套舞台装饰：光束 / 追光 / 地面 / 星屑 / 音符 */}
      <div className="home-bg cinema-bg" aria-hidden="true">
        <span className="deco-beam deco-beam--a" />
        <span className="deco-beam deco-beam--b" />
        <span className="home-bg__spot home-bg__spot--a" />
        <span className="home-bg__spot home-bg__spot--b" />
        <span className="home-bg__floor" />
        <span className="deco-star deco-star--a">✦</span>
        <span className="deco-star deco-star--b">✧</span>
        <span className="deco-star deco-star--c">♡</span>
        <span className="deco-star deco-star--d">♪</span>
        <span className="home-bg__note home-bg__note--a">♪</span>
        <span className="home-bg__note home-bg__note--b">♫</span>
        <span className="home-bg__note home-bg__note--c">♩</span>
      </div>

      <header className="sub-top cinema-top">
        <div className="sub-top__left">
          <button type="button" className="ghost-btn small icon-gap" onClick={onBack}>
            <Icon name="arrow-left" size={13} /> 返回主界面
          </button>
          <div className="builder-title">
            <strong>放映馆</strong>
            <small>{section === 'collection' ? 'SCREENING HALL · CARD COLLECTION' : 'SCREENING HALL · 剧情放映'}</small>
          </div>
        </div>
        <div className="sub-top__right">
          {section === 'collection' ? (
            <>
              <span className="cinema-top__stat">
                <i aria-hidden="true" />
                共演 / 巡演 <b>175</b> 张 · 合演 <b>60</b> 张
              </span>
              <span className="cinema-top__badge">CARD ARCHIVE</span>
            </>
          ) : (
            <>
              <span className="cinema-top__stat">
                <i aria-hidden="true" />
                已上映 <b>{totalEpisodes}</b> 期 · 已看完 <b>{completedCount}</b> 期
              </span>
              <span className="cinema-top__badge">STORY ARCHIVE</span>
            </>
          )}
        </div>
      </header>

      <main className="cinema-main">
        {/* 影院门楣 */}
        <section className="cinema-marquee" aria-label="放映馆">
          <div className="cinema-marquee__bulbs" aria-hidden="true">
            {Array.from({ length: 18 }).map((_, i) => <i key={i} />)}
          </div>
          <div className="cinema-marquee__left">
            <span className="cinema-eyebrow">STAGE INTERTWINE · SCREENING HALL</span>
            <h1>
              放映<span>馆</span>
            </h1>
            <p>{section === 'collection' ? '三面卡池——共演 / 巡演 / 合演，一次看全。' : '把灯光调暗，让故事从第一句台词开始。'}</p>
          </div>
          {section === 'collection' ? (
            <div className="cinema-marquee__ticket" aria-hidden="true">
              <div className="cinema-marquee__ticket-head">
                <span>CARD ARCHIVE</span>
                <small>175 + 60</small>
              </div>
              <strong>卡池图鉴</strong>
              <div className="cinema-marquee__ticket-foot">
                <span>COLLECTION · THREE FACES</span>
                <i>✦</i>
              </div>
              <span className="cinema-marquee__stub">ADMIT ONE</span>
            </div>
          ) : (
            <div className="cinema-marquee__ticket" aria-hidden="true">
              <div className="cinema-marquee__ticket-head">
                <span>NOW SHOWING</span>
                <small>990 · 第 01 期</small>
              </div>
              <strong>{episodes[0]?.title ?? '待映'}</strong>
              <div className="cinema-marquee__ticket-foot">
                <span>{episodes[0]?.titleEn ?? 'COMING SOON'}</span>
                <i>✦</i>
              </div>
              <span className="cinema-marquee__stub">ADMIT ONE</span>
            </div>
          )}
          <div className="cinema-marquee__strip" aria-hidden="true">
            <span>STORY</span><i>✦</i><span>SCENE</span><i>✦</i><span>SPOTLIGHT</span><i>✦</i><span>ENCORE</span>
          </div>
        </section>

        {/* 分栏：目前只开放「剧情」，为后续分栏预留位置 */}
        <nav className="cinema-sections" role="tablist" aria-label="放映馆分栏">
          {CINEMA_SECTIONS.map((s, idx) => (
            <button
              key={s.id}
              type="button"
              role="tab"
              aria-selected={section === s.id}
              className={`cinema-section-tab ${section === s.id ? 'is-active' : ''}`}
              onClick={() => setSection(s.id)}
            >
              <span className="cinema-section-tab__icon">
                <Icon name={s.id === 'collection' ? 'cards-multi' : 'display'} size={17} />
              </span>
              <span className="cinema-section-tab__text">
                <strong>{s.label}<small>{s.labelEn}</small></strong>
                <em>{s.blurb}</em>
              </span>
              <span className="cinema-section-tab__no">{String(idx + 1).padStart(2, '0')}</span>
            </button>
          ))}
          <div className="cinema-section-tab cinema-section-tab--soon" aria-disabled="true">
            <span className="cinema-section-tab__icon"><Icon name="plus" size={16} /></span>
            <span className="cinema-section-tab__text">
              <strong>更多分栏<small>COMING SOON</small></strong>
              <em>后续分栏正在布景，敬请期待。</em>
            </span>
          </div>
        </nav>

        {section === 'collection' ? (
          <CollectionScreen embedded onBack={onBack} />
        ) : (
        <div className="cinema-layout">
          {/* 事务所列表 */}
          <aside className="cinema-agencies" aria-label="事务所列表">
            <div className="cinema-aside-head">
              <span>按事务所</span>
              <small>AGENCIES</small>
            </div>
            {agencies.map((a, i) => {
              const count = episodesForAgency(a.id).length;
              return (
                <button
                  key={a.id}
                  type="button"
                  className={`cinema-agency-tab ${a.id === agency?.id ? 'is-active' : ''}`}
                  onClick={() => setAgencyId(a.id)}
                  aria-pressed={a.id === agency?.id}
                >
                  <span className="cinema-agency-tab__no">{String(i + 1).padStart(2, '0')}</span>
                  <span className="cinema-agency-tab__mark">{a.mark}</span>
                  <span className="cinema-agency-tab__text">
                    <strong>{a.name}</strong>
                    <small>{a.nameEn}</small>
                    <em>{count} 期已上映</em>
                  </span>
                  <Icon name="arrow-right" size={13} className="cinema-agency-tab__arrow" />
                </button>
              );
            })}
            <div className="cinema-agency-soon">
              <Icon name="plus" size={14} />
              <span>
                <strong>新事务所</strong>
                <small>档期筹备中</small>
              </span>
            </div>
            <div className="cinema-order-note">
              <span className="cinema-order-note__icon"><Icon name="info" size={13} /></span>
              <p>
                <strong>上映顺序</strong>
                各事务所剧情按添加时间顺延编号，期数顺序不一定对应故事内的时间先后。
              </p>
            </div>
          </aside>

          {/* 当前事务所 */}
          {agency && (
            <section className="cinema-agency" aria-label={`${agency.name} 剧情`}>
              <header className="cinema-agency-head">
                <div className="cinema-agency-head__mark" aria-hidden="true">
                  <span>{agency.mark}</span>
                  <small>PRODUCTION</small>
                </div>
                <div className="cinema-agency-head__text">
                  <span className="cinema-eyebrow">AGENCY FILE · {agency.nameEn}</span>
                  <h2>{agency.name}</h2>
                  <p className="cinema-agency-head__tagline">「{agency.tagline}」</p>
                  <p className="cinema-agency-head__desc">{agency.description}</p>
                </div>
                <dl className="cinema-agency-head__stats">
                  <div>
                    <dt>旗下偶像</dt>
                    <dd>{agency.members.length}<small>位</small></dd>
                  </div>
                  <div>
                    <dt>已上映</dt>
                    <dd>{episodes.length}<small>期</small></dd>
                  </div>
                  <div>
                    <dt>建档</dt>
                    <dd className="is-date">{formatStoryDate(agency.addedAt)}</dd>
                  </div>
                </dl>
              </header>

              {/* 旗下偶像：暂未添加个人剧情 */}
              <section className="cinema-block" aria-label="旗下偶像">
                <div className="cinema-block__head">
                  <div>
                    <span className="cinema-block__no">01</span>
                    <h3>旗下偶像</h3>
                    <small>IDOLS</small>
                  </div>
                  <p>个人剧情按所属事务所归档；目前三位偶像的专属篇章尚未开机。</p>
                </div>
                <div className="cinema-idols">
                  {agency.members.map((m) => {
                    const hero = HERO_MAP[m.heroId];
                    const personal = episodesForHero(m.heroId).length;
                    return (
                      <article
                        key={m.heroId}
                        className={`cinema-idol cinema-idol--${hero?.color ?? 'purple'}`}
                      >
                        <div className="cinema-idol__glyph" aria-hidden="true">
                          <span>{hero?.icon ?? '✦'}</span>
                        </div>
                        <div className="cinema-idol__text">
                          <span className="cinema-idol__org">{agency.name} · 旗下偶像</span>
                          <strong>{m.name}</strong>
                          <small>{hero?.title ?? '偶像'}</small>
                        </div>
                        <span className="cinema-idol__status">
                          <Icon name="lock" size={11} /> 个人剧情筹备中
                        </span>
                        <span className="cinema-idol__count">{String(personal).padStart(2, '0')} 期</span>
                      </article>
                    );
                  })}
                </div>
              </section>

              {/* 角色个人线 · 往事档案（月城澪与桐生茜共同的大学往事系列） */}
              <section className="cinema-block" aria-label="个人线往事档案">
                <div className="cinema-block__head">
                  <div>
                    <span className="cinema-block__no">02</span>
                    <h3>个人线 · 往事档案</h3>
                    <small>PERSONAL STORIES</small>
                  </div>
                  <p>属于她们的过去。月城澪与桐生茜的大学音乐社团往事，从这一页开始放映。</p>
                </div>
                <div className="story-lines-grid">
                  {([
                    {
                      heroId: 'hero_mio',
                      name: '月城澪',
                      badge: '月城澪个人线',
                      desc: '原音乐社团主唱，毕业后与桐生茜组成【赤金之月】出道。大学冬天那场没有伴奏的试唱，是一切的起点。',
                      useAkaneArt: false,
                    },
                    {
                      heroId: 'hero_akane',
                      name: '桐生茜',
                      badge: '桐生茜个人线 · 共通往事',
                      desc: '原【赤金之月】成员，现 990 事务所事务员。她与月城澪、制作人在社团活动室相识的故事，同步收录于此线档案。',
                      useAkaneArt: true,
                    },
                  ] as const).map((line) => {
                    const lineEps = episodesForHero(line.heroId);
                    const firstEp = lineEps[0];
                    const completed = firstEp ? progress.completed.includes(firstEp.id) : false;
                    const pos = firstEp ? progress.positions[firstEp.id] ?? 0 : 0;
                    return (
                      <article key={line.heroId} className="story-line-card" data-story-line={line.heroId}>
                        <div className="story-line-card__art" aria-hidden="true">
                          {line.useAkaneArt ? (
                            <AkanePortrait scene="club_room" speaking={false} />
                          ) : (
                            <MioPortrait scene="rehearsal" speaking={false} />
                          )}
                        </div>
                        <div className="story-line-card__body">
                          <span className="story-line-card__badge">{line.badge}</span>
                          <h4>{line.name}</h4>
                          <p>{line.desc}</p>
                          {firstEp && (
                            <button
                              type="button"
                              className="cinema-play-btn"
                              onClick={() => openEpisode(firstEp)}
                              aria-label={`从个人线放映《${firstEp.title}》`}
                            >
                              <span className="cinema-play-btn__tri" aria-hidden="true" />
                              {completed ? '重温' : pos > 0 ? '继续放映' : '开始放映'}《{firstEp.title}》
                            </button>
                          )}
                          <small className="story-line-card__count">本线已上映 {lineEps.length} 话</small>
                        </div>
                      </article>
                    );
                  })}
                </div>
              </section>

              {/* 事务所剧集：按添加时间顺序 */}
              <section className="cinema-block" aria-label="事务所剧集">
                <div className="cinema-block__head">
                  <div>
                    <span className="cinema-block__no">03</span>
                    <h3>事务所剧集</h3>
                    <small>EPISODES</small>
                  </div>
                  <p>按期数顺延上映，每一期都是独立成篇的舞台故事。</p>
                </div>

                <div className="cinema-episodes">
                  {episodes.map((ep) => {
                    const no = episodeNumber(ep);
                    const pos = progress.positions[ep.id] ?? 0;
                    const completed = progress.completed.includes(ep.id);
                    const inProgress = !completed && pos > 0;
                    const actionLabel = completed ? '重新放映' : inProgress ? '继续放映' : '开始放映';
                    return (
                      <article key={ep.id} className="cinema-episode">
                        <button
                          type="button"
                          className="cinema-poster"
                          onClick={() => openEpisode(ep)}
                          aria-label={`${actionLabel}《${ep.title}》`}
                        >
                          <span className="cinema-poster__sky" aria-hidden="true">
                            <span className="cinema-poster__moon" />
                            <span className="cinema-poster__beam" />
                            <span className="cinema-poster__curtain cinema-poster__curtain--l" />
                            <span className="cinema-poster__curtain cinema-poster__curtain--r" />
                            <span className="cinema-poster__art">
                              <MioPortrait scene="rehearsal" speaking={false} />
                            </span>
                            <span className="cinema-poster__floor" />
                          </span>
                          <span className="cinema-poster__top">
                            <i>990 PRODUCTION</i>
                            <i>第 {String(no).padStart(2, '0')} 期</i>
                          </span>
                          <span className="cinema-poster__title">
                            <strong>{ep.title}</strong>
                            <small>{ep.titleEn}</small>
                          </span>
                          <span className="cinema-poster__foot">
                            <span>{ep.featuredHeroIds.length ? '个人线往事 · 音乐社团' : '990事务所 · 剧场'}</span>
                            <i aria-hidden="true">✦</i>
                          </span>
                          <span className="cinema-poster__play" aria-hidden="true">
                            <Icon name="arrow-right" size={17} />
                          </span>
                        </button>

                        <div className="cinema-episode__info">
                          <div className="cinema-episode__meta">
                            <span className="cinema-episode__no">第 {String(no).padStart(2, '0')} 期</span>
                            {completed ? (
                              <span className="cinema-episode__state is-done"><Icon name="check" size={11} /> 已看完</span>
                            ) : inProgress ? (
                              <span className="cinema-episode__state is-watching"><i aria-hidden="true" /> 放映中 · 第 {pos + 1} 句</span>
                            ) : (
                              <span className="cinema-episode__state"><Icon name="sparkle" size={11} /> 已上映</span>
                            )}
                            <span className="cinema-episode__dot" aria-hidden="true">·</span>
                            <span>{formatStoryDate(ep.addedAt)} 添加</span>
                            <span className="cinema-episode__dot" aria-hidden="true">·</span>
                            <span>{ep.runtime} · {ep.lines.length} 句台词</span>
                          </div>

                          <h4>{ep.title}<small>{ep.titleEn}</small></h4>
                          <p className="cinema-episode__summary">{ep.summary}</p>

                          <div className="cinema-cast" aria-label="参演人物">
                            <span className="cinema-cast__label">CAST</span>
                            {ep.cast.map((id) => {
                              const c = STORY_CHARACTERS[id];
                              return (
                                <span key={id} className={`cinema-cast__chip cinema-cast__chip--${c.tone}`}>
                                  <span className="cinema-cast__icon">
                                    <Icon name={id === 'producer' ? 'mic' : 'star'} size={12} />
                                  </span>
                                  <span className="cinema-cast__text">
                                    <strong>{c.name}</strong>
                                    <small>{c.role}</small>
                                  </span>
                                  <em>{c.hasPortrait ? '差分立绘' : '无立绘'}</em>
                                </span>
                              );
                            })}
                          </div>

                          <p className="cinema-episode__tagline">「{ep.tagline}」</p>

                          <div className="cinema-episode__actions">
                            <button type="button" className="cinema-play-btn" onClick={() => openEpisode(ep)}>
                              <span className="cinema-play-btn__tri" aria-hidden="true" />
                              {actionLabel}
                              <Icon name="arrow-right" size={15} />
                            </button>
                            {inProgress && (
                              <span className="cinema-episode__resume">
                                上次看到第 {pos + 1} / {ep.lines.length} 句
                              </span>
                            )}
                            {completed && (
                              <span className="cinema-episode__resume">本期已完整放映，可随时重温</span>
                            )}
                          </div>
                        </div>
                      </article>
                    );
                  })}

                  <div className="cinema-next-episode">
                    <span className="cinema-next-episode__reel" aria-hidden="true">
                      {Array.from({ length: 6 }).map((_, i) => <i key={i} />)}
                    </span>
                    <div>
                      <strong>第 {String(episodes.length + 1).padStart(2, '0')} 期 · 等待开机</strong>
                      <p>后续剧集将按添加时间顺延上映，下一束追光正在准备。</p>
                    </div>
                    <span className="cinema-next-episode__tag">COMING SOON</span>
                  </div>
                </div>
              </section>
            </section>
          )}
        </div>
        )}
      </main>
    </div>
  );
}
