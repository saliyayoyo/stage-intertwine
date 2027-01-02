import { useState } from 'react';
import { Icon } from './Icon';
import type { IconName } from './icons';
import { POKER_CARD_IMGS, POKER_BACK_IMG } from './pokerCards';
import { HEROES, HERO_MAP } from '../game/data';
import type { LobbySelection, SavedDeck } from '../game/decks';
import { isDeckPlayable } from '../game/decks';
import { HeroAvatar } from './HeroPortrait';

export function ModeSelectScreen({
  decks,
  selection,
  onBack,
  onEnterLobby,
  onEnterTour,
  onEnterEnsemble,
  onEnterLounge,
  onGoBuilder,
  onOpenRules,
}: {
  decks: SavedDeck[];
  selection: LobbySelection;
  onBack: () => void;
  onEnterLobby: () => void;
  onEnterTour: () => void;
  onEnterEnsemble: () => void;
  onEnterLounge: () => void;
  onGoBuilder: () => void;
  onOpenRules: () => void;
}) {
  const [mobileMode, setMobileMode] = useState<'duel' | 'tour' | 'ensemble' | 'lounge'>('duel');
  const MODE_TABS: { key: 'duel' | 'tour' | 'ensemble' | 'lounge'; label: string; en: string; icon: IconName; color: string }[] = [
    { key: 'duel', label: '共演', en: 'DUEL · PVP', icon: 'cards', color: 'red' },
    { key: 'tour', label: '巡演', en: 'TOUR · PVE', icon: 'tower', color: 'purple' },
    { key: 'ensemble', label: '合演', en: 'ENSEMBLE · AUTO BATTLE', icon: 'grid', color: 'blue' },
    { key: 'lounge', label: '休息室', en: 'LOUNGE', icon: 'rest', color: 'yellow' },
  ];
  const hero0 = HERO_MAP[selection.heroes[0]] ?? HEROES[0];
  const hero1 = HERO_MAP[selection.heroes[1]] ?? HEROES[1];
  const deck0 = decks.find((d) => d.id === selection.deckIds[0] && d.heroId === hero0.id);
  const deck1 = decks.find((d) => d.id === selection.deckIds[1] && d.heroId === hero1.id);
  const ready = !!deck0 && !!deck1 && isDeckPlayable(deck0) && isDeckPlayable(deck1);

  return (
    <div className="subscreen modes-screen">
      <div className="home-bg" aria-hidden="true">
        <span className="deco-beam deco-beam--a" />
        <span className="deco-beam deco-beam--b" />
        <span className="deco-star deco-star--a">✦</span>
        <span className="deco-star deco-star--b">✧</span>
      </div>

      <header className="sub-top">
        <div className="sub-top__left">
          <button type="button" className="ghost-btn small icon-gap" onClick={onBack}>
            <Icon name="arrow-left" size={13} /> 返回主界面
          </button>
          <div className="builder-title">
            <strong>模式选择</strong>
            <small>SELECT MODE</small>
          </div>
        </div>
        <div className="sub-top__right">
          <button type="button" className="ghost-btn small icon-gap" onClick={onOpenRules}>
            <Icon name="book" size={13} /> 规则速览
          </button>
        </div>
      </header>

      <main className="modes-main">
        <div className="modes-heading">
          <span className="eyebrow">CHOOSE YOUR STAGE</span>
          <h1>选择模式</h1>
          <p>共演与巡演共用 165 张双面卡牌，合演使用独立的 60 张卡池。</p>
        </div>

        <div className="mobile-tabs modes-tabs" role="tablist" aria-label="模式分栏">
          {MODE_TABS.map((tab) => {
            const on = mobileMode === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={on}
                className={`mobile-tab mobile-tab--${tab.color} ${on ? 'is-active' : ''}`}
                onClick={() => setMobileMode(tab.key)}
              >
                <span className="mobile-tab__icon">
                  <Icon name={tab.icon} size={16} />
                </span>
                <span className="mobile-tab__text">
                  <b>{tab.label}</b>
                  <small>{tab.en}</small>
                </span>
              </button>
            );
          })}
        </div>

        <div className="modes-grid" data-mobile-active={mobileMode}>
          <article className="mode-card mode-card--duel">
            <div className="mode-card__deco" aria-hidden="true">
              <span className="mode-card__glow" />
              <span className="mode-card__note mode-card__note--a">♪</span>
              <span className="mode-card__note mode-card__note--b">✦</span>
              <div className="mode-card__heroes">
                {HEROES.map((h) => (
                  <span key={h.id} className={`mode-card__hero mode-card__hero--${h.color}`}>
                    <HeroAvatar heroId={h.id} fallback={h.icon} />
                  </span>
                ))}
              </div>
            </div>
            <header className="mode-card__head">
              <div>
                <span className="mode-card__en"><Icon name="cards" size={11} /> DUEL STAGE · PVP</span>
                <h2>共演</h2>
              </div>
              <span className="mode-card__state is-open">
                <Icon name="check" size={10} /> 开放中
              </span>
            </header>
            <p className="mode-card__desc">
              双人同屏对战。无费用，每回合一次常规登场，把对手的 8000 气场打到熄灯。
            </p>
            <ul className="mode-card__features">
              <li>
                <b>双人热座</b>同一台设备轮流操作；开局随机决定先后手（先手 4 张 / 后手 5 张）
              </li>
              <li>
                <b>自选卡组</b>大厅内切换英雄与多套卡组，或随时进入构筑调整
              </li>
              <li>
                <b>核心机制</b>攻守表示、聚光 / 速演 / 迷人、交接与谢幕；165 张双面卡池
              </li>
            </ul>

            <div className="mode-card__stage" aria-hidden="true">
              <div className="mini-board">
                <div className="mini-board__side mini-board__side--foe">
                  <span className="mini-board__prog" />
                  <span className="mini-board__prog" />
                </div>
                <div className="mini-board__units">
                  <span />
                  <span />
                  <span />
                  <span />
                </div>
                <div className="mini-board__line">
                  <i className="mini-board__field" />
                  <em>中 线</em>
                  <i className="mini-board__field" />
                </div>
                <div className="mini-board__units">
                  <span className="is-filled" />
                  <span />
                  <span className="is-filled" />
                  <span />
                </div>
                <div className="mini-board__side mini-board__side--mine">
                  <span className="mini-board__prog is-filled" />
                  <span className="mini-board__prog" />
                </div>
              </div>
              <ul className="mode-card__facts">
                <li>
                  <b>8000</b>气场
                </li>
                <li>
                  <b>0</b>费用
                </li>
                <li>
                  <b>1</b>次常规登场 / 回合
                </li>
                <li>
                  <b>40</b>张卡组
                </li>
              </ul>
            </div>

            <div className="mode-card__matchup">
              <div>
                <small>玩家 1 · PLAYER 1</small>
                <strong>
                  {hero0.name}{' '}
                  <i>
                    <HeroAvatar heroId={hero0.id} fallback={hero0.icon} className="hero-avatar-img--inline" />
                  </i>
                </strong>
                <span>{deck0 ? deck0.name : '未选择卡组'}</span>
              </div>
              <b>VS</b>
              <div>
                <small>玩家 2 · PLAYER 2</small>
                <strong>
                  {hero1.name}{' '}
                  <i>
                    <HeroAvatar heroId={hero1.id} fallback={hero1.icon} className="hero-avatar-img--inline" />
                  </i>
                </strong>
                <span>{deck1 ? deck1.name : '未选择卡组'}</span>
              </div>
            </div>
            <div className="mode-card__foot">
              <span className={`mode-card__ready icon-gap ${ready ? 'is-ok' : 'is-bad'}`}>
                <Icon name={ready ? 'check' : 'alert'} size={12} />
                {ready ? '双方出战卡组已就绪' : '有一方尚未配置可出战的卡组'}
              </span>
              <div className="mode-card__actions">
                <button type="button" className="ghost-btn small icon-gap" onClick={onGoBuilder}>
                  <Icon name="pencil" size={12} /> 调整卡组
                </button>
                <button type="button" className="primary-btn mode-card__enter icon-gap" onClick={onEnterLobby}>
                  进入共演大厅 <Icon name="arrow-right" size={14} />
                </button>
              </div>
            </div>
          </article>

          <article className="mode-card mode-card--tour">
            <div className="mode-card__deco" aria-hidden="true">
              <span className="mode-card__glow" />
              <span className="mode-card__note mode-card__note--a">☽</span>
              <span className="mode-card__note mode-card__note--b">✧</span>
              <div className="mode-card__tower">
                {Array.from({ length: 7 }).map((_, i) => (
                  <span key={i} style={{ width: `${28 + i * 9}%` }} />
                ))}
              </div>
            </div>
            <header className="mode-card__head">
              <div>
                <span className="mode-card__en"><Icon name="tower" size={11} /> TOUR STAGE · PVE ROGUELIKE</span>
                <h2>巡演</h2>
              </div>
              <span className="mode-card__state is-open">
                <Icon name="check" size={10} /> 开放中
              </span>
            </header>
            <p className="mode-card__desc">
              单人爬塔。在 3 幕 7 日的日程里安排排练与演出，用双面卡组迎战可见意图的舞台对手。
            </p>
            <ul className="mode-card__features">
              <li>
                <b>一卡两面</b>165 张卡各自拥有独立的巡演面效果 / 数值 / 演出类型，与共演面只读对照
              </li>
              <li>
                <b>日程与构筑</b>3 幕 × 7 列分叉日程、2 次排练 / 1 次加演 / 1 次外景 / 休整事务所，9–12 场演出
              </li>
              <li>
                <b>完整共演战场</b>4 角色位 · 4 节目位 · 1 场地格 · 后台格 · 攻守表示 · 迎击判定 · 三属性 · 好调 / 破防 / 虚弱
              </li>
              <li>
                <b>局外成长</b>巡演档案 5 档只解锁内容与难度（无永久数值）；Boss 二阶段「安可」
              </li>
            </ul>

            <div className="mode-card__stage" aria-hidden="true">
              <div className="mini-route">
                {[0, 1, 2].map((act) => (
                  <div key={act} className="mini-route__act">
                    <small>第 {act + 1} 幕</small>
                    <div className="mini-route__cols">
                      {Array.from({ length: 7 }).map((_, i) => (
                        <span
                          key={i}
                          className={
                            i === 6
                              ? 'is-boss'
                              : i === 3
                                ? 'is-event'
                                : i === 0
                                  ? 'is-rest'
                                  : ''
                          }
                        />
                      ))}
                    </div>
                  </div>
                ))}
              </div>
              <ul className="mode-card__facts">
                <li>
                  <b>3×7</b>幕 × 巡演日程
                </li>
                <li>
                  <b>45–60</b>分钟 / 局
                </li>
                <li>
                  <b>4</b>位 Center
                </li>
                <li>
                  <b>165</b>张巡演面
                </li>
              </ul>
            </div>

            <div className="mode-card__teaser">
              <span className="mode-card__teaser-label">V1.1 · TOUR STAGE</span>
              <p>见习档案即可用 4 位 Center 读完三站巡演；6 企划案 · 12 演出道具 · 3 特饮 · 10 外景事件 · 5 级难度 · 4 种事故牌。</p>
            </div>
            <div className="mode-card__foot">
              <span className="mode-card__ready is-ok icon-gap">
                <Icon name="check" size={12} /> 完整共演战场 + 可见意图 + 迎击判定
              </span>
              <div className="mode-card__actions">
                <button type="button" className="primary-btn mode-card__enter icon-gap" onClick={onEnterTour}>
                  进入巡演准备 <Icon name="arrow-right" size={14} />
                </button>
              </div>
            </div>
          </article>

          <article className="mode-card mode-card--ensemble">
            <div className="mode-card__deco" aria-hidden="true">
              <span className="mode-card__glow" />
              <span className="mode-card__note mode-card__note--a">✦</span>
              <span className="mode-card__note mode-card__note--b">♬</span>
            </div>
            <header className="mode-card__head">
              <div>
                <span className="mode-card__en"><Icon name="grid" size={11} /> ENSEMBLE · AUTO BATTLE · 8P</span>
                <h2>合演</h2>
              </div>
              <span className="mode-card__state is-open">
                <Icon name="check" size={10} /> 开放中
              </span>
            </header>
            <p className="mode-card__desc">
              8 人淘汰自走棋。招募角色与法术、编排前后两排站位，自动对撞直至决出最后存活者。
            </p>
            <ul className="mode-card__features">
              <li>
                <b>资金经济</b>角色统一 3 资金买入 / 1 资金卖出，法术卖 0；升应援等级解锁更高稀有度与更多格子
              </li>
              <li>
                <b>阵营与组合</b>桃 / 橙 / 苍 / 堇 / 通用，四色各 11 + 通用 16 共 60 张合演专属卡；每局随机禁用一色（该色英雄也不可选）
              </li>
              <li>
                <b>羁绊协议</b>上场叠层、按已叠层数累加增益；组合标记另计（unsettled weather / starlit overture）
              </li>
              <li>
                <b>自动对撞</b>休止反伤 · 聚光嘲讽 · 迷人回复 · 快闪离场 · 破防溢出；4 位企划人各带合演英雄技能
              </li>
            </ul>

            <div className="mode-card__stage" aria-hidden="true">
              <div className="mini-board">
                <div className="mini-board__units">
                  <span className="is-filled" />
                  <span className="is-filled" />
                  <span />
                  <span className="is-filled" />
                </div>
                <div className="mini-board__line">
                  <i className="mini-board__field" />
                  <em>自动对撞</em>
                  <i className="mini-board__field" />
                </div>
                <div className="mini-board__units">
                  <span />
                  <span className="is-filled" />
                  <span className="is-filled" />
                  <span className="is-filled" />
                </div>
              </div>
              <ul className="mode-card__facts">
                <li>
                  <b>8</b>人淘汰
                </li>
                <li>
                  <b>8</b>格舞台
                </li>
                <li>
                  <b>60</b>张合演卡
                </li>
                <li>
                  <b>3</b>资金 / 角色
                </li>
              </ul>
            </div>

            <div className="mode-card__foot">
              <span className="mode-card__ready is-ok icon-gap">
                <Icon name="check" size={12} /> 单人 vs 7 AI · 图鉴【合演】面已收录
              </span>
              <div className="mode-card__actions">
                <button type="button" className="primary-btn mode-card__enter icon-gap" onClick={onEnterEnsemble}>
                  进入合演 <Icon name="arrow-right" size={14} />
                </button>
              </div>
            </div>
          </article>

          <article className="mode-card mode-card--lounge">
            <div className="mode-card__deco" aria-hidden="true">
              <span className="mode-card__glow" />
              <span className="mode-card__note mode-card__note--a">♠</span>
              <span className="mode-card__note mode-card__note--b">♦</span>
            </div>
            <header className="mode-card__head">
              <div>
                <span className="mode-card__en">
                  <Icon name="rest" size={11} /> LOUNGE · MINIGAMES
                </span>
                <h2>休息室</h2>
              </div>
              <span className="mode-card__state is-open">
                <Icon name="check" size={10} /> 开放中
              </span>
            </header>
            <p className="mode-card__desc">
              2–4 人同桌的积分制 21 点，轮流坐庄，每轮强化三选一。翻牌记忆与抽鬼牌筹备中。
            </p>
            <ul className="mode-card__features">
              <li>
                <b>21 点已开放</b>2–4 人热座、小偶像轮流坐庄（庄家手操）、可调轮数与思考时间、积分排行；翻牌记忆 / 抽鬼牌筹备中
              </li>
              <li>
                <b>先选偶像</b>开场前为每位玩家选偶像入座；每位偶像自带专属初始特长，策略各不相同
              </li>
              <li>
                <b>积分排行</b>未爆牌的手牌点数计入总分，爆牌本局 0 分；全部局数后按总分排行
              </li>
              <li>
                <b>与主线独立</b>不消耗卡组、不影响巡演档案与进度，随时来一局
              </li>
            </ul>

            <div className="mode-card__stage" aria-hidden="true">
              <div className="mini-lounge">
                <span className="mini-lounge__chip mini-lounge__chip--a" />
                <span className="mini-lounge__chip mini-lounge__chip--b" />
                <img className="mini-lounge__card mini-lounge__card--a" src={POKER_CARD_IMGS['spades-A']} alt="" draggable={false} />
                <img className="mini-lounge__card mini-lounge__card--b" src={POKER_CARD_IMGS['hearts-K']} alt="" draggable={false} />
                <img className="mini-lounge__card mini-lounge__card--c" src={POKER_BACK_IMG} alt="" draggable={false} />
              </div>
              <ul className="mode-card__facts">
                <li>
                  <b>2–4</b>人同桌
                </li>
                <li>
                  <b>轮流</b>坐庄
                </li>
                <li>
                  <b>积分</b>总分排行
                </li>
                <li>
                  <b>爆牌</b>本局 0 分
                </li>
              </ul>
            </div>

            <div className="mode-card__foot">
              <span className="mode-card__ready is-ok icon-gap">
                <Icon name="check" size={12} /> 21 点 · 2–4 人热座已开放
              </span>
              <div className="mode-card__actions">
                <button type="button" className="primary-btn mode-card__enter icon-gap" onClick={onEnterLounge}>
                  进入休息室 <Icon name="arrow-right" size={14} />
                </button>
              </div>
            </div>
          </article>
        </div>

        <div className="modes-quick">
          <button type="button" className="ghost-btn icon-gap" onClick={onGoBuilder}>
            <Icon name="pencil" size={13} /> 卡组构筑
          </button>
          <button type="button" className="ghost-btn icon-gap" onClick={onOpenRules}>
            <Icon name="book" size={13} /> 规则速览
          </button>
        </div>
      </main>
    </div>
  );
}
