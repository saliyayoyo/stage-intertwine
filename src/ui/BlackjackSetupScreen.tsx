import { useState } from 'react';
import { HEROES, HERO_MAP } from '../game/data';
import { BJ_PERK_MAP, BJ_THINK_OPTIONS } from '../game/lounge/blackjack';
import { HeroAvatar } from './HeroPortrait';
import { Icon } from './Icon';
import { BJ_PERK_RULES, BJ_RULES } from './blackjackRules';

const ALL_HERO_IDS = HEROES.map((h) => h.id);
const BASE_HEROES = ALL_HERO_IDS.slice(0, 4);
/** 开局可选牌局轮数：1 轮 = 每位偶像各坐庄 1 局 */
const LAP_OPTIONS = [1, 2, 3] as const;

/** 为指定座位选择偶像；若该偶像已被其他座位占用，则自动交换座位，保证偶像互不重复 */
function assignHero(list: string[], seat: number, heroId: string): string[] {
  const next = [...list];
  const cur = next[seat];
  if (cur === heroId) return next;
  const other = next.indexOf(heroId);
  if (other >= 0) next[other] = cur;
  next[seat] = heroId;
  return next;
}

function resolveInitial(initialHeroIds?: string[]): { count: number; heroes: string[] } {
  let list = [...BASE_HEROES];
  let count = 2;
  if (initialHeroIds && initialHeroIds.length >= 2) {
    count = Math.min(4, initialHeroIds.length);
    initialHeroIds.slice(0, 4).forEach((id, seat) => {
      if (HERO_MAP[id]) list = assignHero(list, seat, id);
    });
  }
  return { count, heroes: list };
}

const COUNT_META: Record<number, { title: string; desc: string }> = {
  2: { title: '两位偶像互坐庄', desc: '各坐庄 1 局' },
  3: { title: '三位偶像轮流', desc: '各坐庄 1 局' },
  4: { title: '四位偶像轮流', desc: '各坐庄 1 局' },
};

/**
 * 21 点 · 入座准备：选择 2–4 人 → 牌局轮数与行动思考时间 → 为每位玩家选择偶像 → 开始牌局
 * 每位偶像自带专属初始特长（开局即生效、不占强化位），入座页实时预览所选偶像特长。
 */
export function BlackjackSetupScreen({
  initialHeroIds,
  initialLaps,
  initialThinkSeconds,
  onBack,
  onEnterOnline,
  onlineEnabled = true,
  onStart,
}: {
  initialHeroIds?: string[];
  initialLaps?: number;
  initialThinkSeconds?: number;
  onBack: () => void;
  onEnterOnline: () => void;
  onlineEnabled?: boolean;
  onStart: (
    heroIds: string[],
    options: { laps: number; thinkSeconds: number; aiSeats?: number[] },
  ) => void;
}) {
  const [count, setCount] = useState(() => resolveInitial(initialHeroIds).count);
  const [heroes, setHeroes] = useState<string[]>(() => resolveInitial(initialHeroIds).heroes);
  const [laps, setLaps] = useState<number>(() => LAP_OPTIONS.find((v) => v === initialLaps) ?? 1);
  const [thinkSeconds, setThinkSeconds] = useState<number>(
    () => BJ_THINK_OPTIONS.find((v) => v === initialThinkSeconds) ?? 0,
  );
  const [playMode, setPlayMode] = useState<'self' | 'ai' | 'online'>('self');

  const picked = heroes.slice(0, count).map((id) => HERO_MAP[id] ?? HEROES[0]);
  const totalRounds = count * laps;
  const aiSeats = playMode === 'ai' ? Array.from({ length: count - 1 }, (_, i) => i + 1) : [];

  return (
    <div className="subscreen lounge-screen bj-setup-screen">
      <div className="lounge-bg" aria-hidden="true">
        <span className="lounge-bg__glow lounge-bg__glow--a" />
        <span className="lounge-bg__glow lounge-bg__glow--b" />
        <span className="lounge-bg__suit lounge-bg__suit--a"><Icon name="suit-spade" size="1em" /></span>
        <span className="lounge-bg__suit lounge-bg__suit--b"><Icon name="suit-heart" size="1em" /></span>
      </div>

      <header className="sub-top">
        <div className="sub-top__left">
          <button type="button" className="ghost-btn small icon-gap" onClick={onBack}>
            <Icon name="arrow-left" size={13} /> 返回休息室
          </button>
          <div className="builder-title">
            <strong>21 点 · 入座准备</strong>
            <small>BLACKJACK · CHOOSE IDOLS</small>
          </div>
        </div>
        <div className="sub-top__right">
          <span className="bj-top-pill">
            <Icon name="user" size={12} /> 2–4 人同桌
          </span>
          <span className="bj-top-pill">
            <Icon name="crown" size={12} /> 轮流坐庄 · 积分制
          </span>
        </div>
      </header>

      <div className="play-modes play-modes--compact" role="tablist" aria-label="21 点模式">
        <button
          type="button"
          role="tab"
          aria-selected={playMode === 'self'}
          className={playMode === 'self' ? 'is-active' : ''}
          onClick={() => setPlayMode('self')}
        >
          自我练习
          <small>所有座位都由本机玩家操控</small>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={playMode === 'ai'}
          className={playMode === 'ai' ? 'is-active' : ''}
          onClick={() => setPlayMode('ai')}
        >
          人机练习
          <small>你坐 1 席，其余由 AI 操控</small>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={playMode === 'online'}
          className={playMode === 'online' ? 'is-active' : ''}
          disabled={!onlineEnabled}
          onClick={() => setPlayMode('online')}
        >
          联机模式
          <small>{onlineEnabled ? '多人分别入座，房间码加入' : '联机服务已关闭'}</small>
        </button>
      </div>

      {playMode === 'online' ? (
        <main className="bj-setup-main bj-setup-main--online">
          <section className="panel lobby-online-card">
            <span className="eyebrow">ONLINE BLACKJACK · 2–4 人</span>
            <h2>远程联机 · 21 点</h2>
            <p>
              房主创建房间并设置人数、坐庄轮数与思考时限；每位玩家用自己的设备入座，
              只操作自己的手牌。房主负责发牌与进入下一局。
            </p>
            <ul className="lobby-online-facts">
              <li>每位玩家初始只发 1 张，庄家暗置</li>
              <li>服务端权威结算，超时自动停牌</li>
              <li>支持观战与战报</li>
            </ul>
            <button
              type="button"
              className="primary-btn huge"
              disabled={!onlineEnabled}
              onClick={onEnterOnline}
            >
              进入联机大厅 <Icon name="arrow-right" size={15} />
            </button>
            {!onlineEnabled && (
              <p className="lobby-online-hint">
                桌面版可在「设置 → 其他 → 桌面版 · 联机服务」开启；网页版需先启动中继。
              </p>
            )}
          </section>
        </main>
      ) : (
      <main className="bj-setup-main">
        <section className="bj-setup-left panel">
          <div className="bj-setup-block">
            <div className="tour-setup-block__head">
              <h2>牌桌人数</h2>
              <small>2–4 人同设备热座；每位玩家以自己选的偶像入座，按座位轮流坐庄（庄家也由本人手操）</small>
            </div>
            <div className="bj-count-row" role="group" aria-label="牌桌人数">
              {[2, 3, 4].map((n) => (
                <button
                  key={n}
                  type="button"
                  className={`bj-count-btn ${count === n ? 'is-active' : ''}`}
                  aria-pressed={count === n}
                  onClick={() => setCount(n)}
                >
                  <span className="bj-count-btn__num">{n}</span>
                  <span className="bj-count-btn__body">
                    <b>{n} 人</b>
                    <small>{COUNT_META[n].title}</small>
                  </span>
                </button>
              ))}
            </div>
          </div>

          <div className="bj-setup-block">
            <div className="tour-setup-block__head">
              <h2>牌局设置</h2>
              <small>轮数决定总共打几局 · 思考时间用于每位玩家行动时倒计时</small>
            </div>
            <div className="bj-option-grid">
              <div className="bj-option">
                <div className="bj-option__head">
                  <b>牌局轮数</b>
                  <small>1 轮 = 每位偶像各坐庄 1 局</small>
                </div>
                <div className="bj-option__chips" role="group" aria-label="牌局轮数">
                  {LAP_OPTIONS.map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      className={`bj-choice-chip ${laps === opt ? 'is-active' : ''}`}
                      aria-pressed={laps === opt}
                      onClick={() => setLaps(opt)}
                    >
                      <b>{opt} 轮</b>
                      <small>共 {count * opt} 局</small>
                    </button>
                  ))}
                </div>
              </div>
              <div className="bj-option">
                <div className="bj-option__head">
                  <b>行动思考时间</b>
                  <small>轮到行动时倒计时，超时自动停牌</small>
                </div>
                <div className="bj-option__chips" role="group" aria-label="行动思考时间">
                  {BJ_THINK_OPTIONS.map((sec) => (
                    <button
                      key={sec}
                      type="button"
                      className={`bj-choice-chip ${thinkSeconds === sec ? 'is-active' : ''}`}
                      aria-pressed={thinkSeconds === sec}
                      onClick={() => setThinkSeconds(sec)}
                    >
                      <b>{sec === 0 ? '不限时' : `${sec} 秒`}</b>
                      <small>{sec === 0 ? '手动操作' : '超时停牌'}</small>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          <div className="bj-setup-block">
            <div className="tour-setup-block__head">
              <h2>为每位玩家选择偶像</h2>
              <small>点击切换；已被其他座位占用的偶像会自动交换座位（同一桌偶像不重复，轮流坐庄）</small>
            </div>
            <div className="bj-seat-list">
              {picked.map((hero, seat) => {
                const perk = BJ_PERK_MAP[hero.id];
                return (
                <div key={seat} className={`bj-setup-seat bj-seat-color--${hero.color}`}>
                  <div className="bj-setup-seat__label">
                    <span className="bj-setup-seat__floor">
                      {playMode === 'ai' && seat > 0 ? `AI ${seat}` : `玩家 ${seat + 1}`}
                    </span>
                    <span className="bj-setup-seat__avatar">
                      <HeroAvatar heroId={hero.id} fallback={hero.icon} />
                    </span>
                    <div className="bj-setup-seat__who">
                      <strong>{hero.name}</strong>
                      <em>
                        {hero.colorLabel} · {hero.title}
                      </em>
                    </div>
                  </div>
                  {perk && (
                    <div className="bj-seat-perk" data-perk-id={perk.id}>
                      <div className="bj-seat-perk__head">
                        <Icon name="sparkles" size={12} />
                        <b>初始特长 · {perk.name}</b>
                        <em>{perk.limitLabel}</em>
                      </div>
                      <p>{perk.text}</p>
                    </div>
                  )}
                  <div className="bj-setup-seat__picks" role="group" aria-label={`玩家 ${seat + 1} 选择偶像`}>
                    {HEROES.map((h) => {
                      const active = h.id === hero.id;
                      return (
                        <button
                          key={h.id}
                          type="button"
                          className={`bj-hero-pick bj-seat-color--${h.color} ${active ? 'is-active' : ''}`}
                          aria-pressed={active}
                          title={`选择 ${h.name}`}
                          onClick={() => setHeroes((prev) => assignHero(prev, seat, h.id))}
                        >
                          <span className="bj-hero-pick__avatar">
                            <HeroAvatar heroId={h.id} fallback={h.icon} />
                          </span>
                          <span className="bj-hero-pick__name">{h.name}</span>
                          {active && <Icon name="star" size={10} className="bj-hero-pick__mark" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
                );
              })}
            </div>
            <p className="bj-setup-note">
              <Icon name="info" size={12} /> 每位偶像都自带专属初始特长：被动特长自动触发，主动特长在轮到你行动时点右侧「发动特长」使用；鼠标悬停牌桌与座位上的特长名可查看详细说明。
            </p>
          </div>

          <section className="bj-setup-rules panel">
            <div className="bj-setup-rules__head">
              <h2>
                <Icon name="book" size={14} /> 21 点 · 基础规则（积分制）
              </h2>
              <small>先看一眼，入座不迷路</small>
            </div>
            <ul className="bj-rule-list">
              {BJ_RULES.map((r) => (
                <li key={r.title}>
                  <b>{r.title}</b>
                  <span>{r.text}</span>
                </li>
              ))}
            </ul>
            <div className="bj-rule-perks">
              <h3>
                <Icon name="sparkles" size={13} /> 本店偶像初始特长一览
              </h3>
              <ul className="bj-rule-list" data-perk-rule-list="setup">
                {BJ_PERK_RULES.map((r) => (
                  <li key={r.title}>
                    <b>{r.title}</b>
                    <span>{r.text}</span>
                  </li>
                ))}
              </ul>
            </div>
          </section>
        </section>

        <aside className="bj-setup-right">
          <section className="bj-setup-side panel">
            <div className="bj-setup-side__head">
              <span className="eyebrow">READY TO DEAL</span>
              <h2>牌桌已布置</h2>
            </div>
            <div className="bj-setup-seats-preview" aria-label="本桌配置">
              {picked.map((hero, seat) => (
                <span key={seat} className={`bj-seat-chip bj-seat-chip--${hero.color}`}>
                  <span className="bj-seat-chip__avatar">
                    <HeroAvatar heroId={hero.id} fallback={hero.icon} />
                  </span>
                  <small>{playMode === 'ai' && seat > 0 ? `AI ${seat}` : `玩家 ${seat + 1}`}</small>
                  <b>{hero.name}</b>
                </span>
              ))}
            </div>
            <ul className="bj-setup-summary">
              <li>
                <span>
                  <Icon name="crown" size={13} /> 坐庄方式
                </span>
                <b>轮流坐庄 · 各 {laps} 局</b>
              </li>
              <li>
                <span>
                  <Icon name="cards" size={13} /> 牌局轮数
                </span>
                <b>
                  {laps} 轮 · 共 {totalRounds} 局
                </b>
              </li>
              <li>
                <span>
                  <Icon name="pause" size={13} /> 思考时间
                </span>
                <b>{thinkSeconds > 0 ? `${thinkSeconds} 秒 / 回合 · 超时停牌` : '不限时'}</b>
              </li>
              <li>
                <span>
                  <Icon name="star" size={13} /> 计分方式
                </span>
                <b>未爆牌点数计入总分</b>
              </li>
              <li>
                <span>
                  <Icon name="sparkles" size={13} /> 爆牌处理
                </span>
                <b>本局记 0 分</b>
              </li>
              <li>
                <span>
                  <Icon name="trophy" size={13} /> 获胜条件
                </span>
                <b>总分最高者胜</b>
              </li>
            </ul>
            <button
              type="button"
              className="primary-btn huge bj-setup-start icon-gap"
              onClick={() => onStart(heroes.slice(0, count), { laps, thinkSeconds, aiSeats })}
            >
              {playMode === 'ai' ? '开始人机练习' : '开始牌局'} · 共 {totalRounds} 局{' '}
              <Icon name="arrow-right" size={16} />
            </button>
            <small className="bj-setup-start__hint">
              第 1 局由 玩家 1 坐庄；共 {totalRounds} 局（每人坐庄 {laps} 局），轮流坐庄。点击发牌开始：每人初始 1 张（庄家暗置），之后所有偶像每轮各选择一次要牌 / 停牌，未停牌且未爆牌者进入下一轮，庄家每轮最后行动。每完成一整轮坐庄（2 / 3 轮局）可 3 选 1 强化（积分制，无筹码）
              {thinkSeconds > 0 ? `；每位玩家行动限时 ${thinkSeconds} 秒，超时自动停牌。` : '；本桌不限思考时间。'}
            </small>
          </section>

        </aside>
      </main>
      )}
    </div>
  );
}
