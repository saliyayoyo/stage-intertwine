import { HEROES } from '../game/data';
import { HeroAvatar } from './HeroPortrait';
import { Icon } from './Icon';
import { POKER_BACK_IMG, POKER_CARD_IMGS } from './pokerCards';

/**
 * 休息室 · 主要模式之外的小游戏大厅
 * 当前开放：21 点（2–4 人 · 先选偶像入座）；翻牌记忆 / 抽鬼牌为筹备中占位。
 */
export function LoungeScreen({
  onBack,
  onOpenBlackjack,
}: {
  onBack: () => void;
  onOpenBlackjack: () => void;
}) {
  const fanA = POKER_CARD_IMGS['spades-A'];
  const fanB = POKER_CARD_IMGS['hearts-K'];

  return (
    <div className="subscreen lounge-screen">
      <div className="lounge-bg" aria-hidden="true">
        <span className="lounge-bg__glow lounge-bg__glow--a" />
        <span className="lounge-bg__glow lounge-bg__glow--b" />
        <span className="lounge-bg__suit lounge-bg__suit--a"><Icon name="suit-spade" size="1em" /></span>
        <span className="lounge-bg__suit lounge-bg__suit--b"><Icon name="suit-heart" size="1em" /></span>
        <span className="lounge-bg__suit lounge-bg__suit--c"><Icon name="suit-club" size="1em" /></span>
        <span className="lounge-bg__suit lounge-bg__suit--d"><Icon name="suit-diamond" size="1em" /></span>
      </div>

      <header className="sub-top">
        <div className="sub-top__left">
          <button type="button" className="ghost-btn small icon-gap" onClick={onBack}>
            <Icon name="arrow-left" size={13} /> 返回模式选择
          </button>
          <div className="builder-title">
            <strong>休息室</strong>
            <small>LOUNGE · MINIGAMES</small>
          </div>
        </div>
        <div className="sub-top__right">
          <span className="lounge-top__tag">
            <Icon name="rest" size={13} /> 主要模式之外的轻松角落
          </span>
        </div>
      </header>

      <main className="lounge-main">
        <section className="lounge-hero panel" aria-label="休息室">
          <div className="lounge-hero__text">
            <span className="eyebrow">BETWEEN STAGES · 幕间休息</span>
            <h1>先歇一会儿，来局小游戏吧</h1>
            <p>
              这里是独立于共演与巡演的休息室：不消耗卡组、不影响巡演档案。
              开局前先为每位玩家选好偶像，然后围着同一张牌桌热座开局。
            </p>
            <div className="lounge-hero__heroes" aria-label="可入座的偶像">
              {HEROES.map((h) => (
                <span
                  key={h.id}
                  className={`lounge-hero__hero lounge-hero__hero--${h.color}`}
                  title={`${h.name} · ${h.title}`}
                >
                  <HeroAvatar heroId={h.id} fallback={h.icon} />
                </span>
              ))}
              <small>5 位偶像可在小游戏里入座</small>
            </div>
          </div>
          <div className="lounge-hero__fan" aria-hidden="true">
            <span className="lounge-chip lounge-chip--a" />
            <span className="lounge-chip lounge-chip--b" />
            <span className="lounge-chip lounge-chip--c" />
            <img className="lounge-hero__card lounge-hero__card--a" src={fanA} alt="" draggable={false} />
            <img className="lounge-hero__card lounge-hero__card--b" src={fanB} alt="" draggable={false} />
            <img className="lounge-hero__card lounge-hero__card--c" src={POKER_BACK_IMG} alt="" draggable={false} />
          </div>
        </section>

        <section className="lounge-games" aria-label="小游戏列表">
          <article className="lounge-game lounge-game--live panel">
            <div className="lounge-game__head">
              <span className="lounge-game__tag is-live">小游戏 01 · 开放中</span>
              <span className="lounge-game__players">
                <Icon name="user" size={12} /> 2–4 人
              </span>
            </div>
            <div className="lounge-game__art" aria-hidden="true">
              <span className="lounge-chip lounge-chip--a" />
              <span className="lounge-chip lounge-chip--d" />
              <img src={fanA} alt="" draggable={false} />
              <img src={fanB} alt="" draggable={false} />
              <img src={POKER_BACK_IMG} alt="" draggable={false} />
            </div>
            <h2>
              21 点 <small>BLACKJACK</small>
            </h2>
            <p className="lounge-game__desc">
              常规 21 点 · 积分制 · 全员手操。小偶像轮流坐庄：每人初始 1 张，之后所有偶像每轮各要牌 / 停牌一次，未停牌且未爆牌者进入下一轮，庄家每轮最后行动；每完成一整轮坐庄可从 3 个强化中选 1 个。
              未爆牌的手牌点数计入总分、爆牌本局 0 分；全部局数后总分最高的偶像获胜。开局可设置牌局轮数与行动思考时间。
            </p>
            <ul className="lounge-game__facts">
              <li>
                <b>2–4 人</b>同设备热座
              </li>
              <li>
                <b>轮流坐庄</b>可调轮数
              </li>
              <li>
                <b>21 点</b>手牌点数计分
              </li>
              <li>
                <b>爆牌</b>本局 0 分
              </li>
            </ul>
            <button type="button" className="primary-btn huge lounge-game__cta icon-gap" onClick={onOpenBlackjack}>
              入座 · 选择偶像 <Icon name="arrow-right" size={16} />
            </button>
            <small className="lounge-game__foot">
              开场前先设轮数与思考时间、为每位玩家选择偶像；小偶像轮流坐庄，庄家也由本人手操、积分排行。每位偶像自带专属初始特长，选偶像就是选打法。
            </small>
          </article>

          <div className="lounge-soon-col">
            <article className="lounge-game lounge-game--soon panel" aria-disabled="true">
              <div className="lounge-game__head">
                <span className="lounge-game__tag">小游戏 02</span>
                <span className="lounge-game__soon">筹备中</span>
              </div>
              <span className="lounge-game__icon lounge-game__icon--sky" aria-hidden="true">
                <Icon name="puzzle" size={30} />
              </span>
              <h2>
                翻牌记忆 <small>MEMORY</small>
              </h2>
              <p className="lounge-game__desc">翻开两张相同的牌配对，记住偶像们的代表曲与舞台站位。</p>
              <em className="lounge-game__wait">敬请期待</em>
            </article>
            <article className="lounge-game lounge-game--soon panel" aria-disabled="true">
              <div className="lounge-game__head">
                <span className="lounge-game__tag">小游戏 03</span>
                <span className="lounge-game__soon">筹备中</span>
              </div>
              <span className="lounge-game__icon lounge-game__icon--pink" aria-hidden="true">
                <Icon name="heart" size={30} />
              </span>
              <h2>
                抽鬼牌 <small>OLD MAID</small>
              </h2>
              <p className="lounge-game__desc">轮流传牌、成对弃牌，最后拿着鬼牌的人要接受小小惩罚。</p>
              <em className="lounge-game__wait">敬请期待</em>
            </article>
          </div>
        </section>

        <p className="lounge-foot">
          休息室小游戏独立于主模式：不消耗卡组、不影响巡演档案与进度。21 点牌面来自 Kenney Playing Cards（CC0）。
        </p>
      </main>
    </div>
  );
}
