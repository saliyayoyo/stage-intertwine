import { Icon } from './Icon';
import { useEffect, useMemo, useState } from 'react';
import { CARDS, HEROES, cardToView, cardsForHero } from '../game/data';
import type { SavedDeck } from '../game/decks';
import type { GameSettings } from '../game/settings';
import { CardFace } from './CardFace';
import { HeroAvatar } from './HeroPortrait';
import { IDENTITY_ROLE_EN, IDENTITY_ROLE_NAME, type PlayerIdentity } from '../game/identity';
import { IdentityDialog } from './IdentityDialog';

export function HomeScreen({
  settings,
  decks,
  identity,
  onSaveIdentity,
  onGoModes,
  onGoBuilder,
  onGoCinema,
  onOpenSettings,
  onOpenRules,
}: {
  settings: GameSettings;
  decks: SavedDeck[];
  identity: PlayerIdentity;
  onSaveIdentity: (nickname: string) => void;
  onGoModes: () => void;
  onGoBuilder: () => void;
  onGoCinema: () => void;
  onOpenSettings: () => void;
  onOpenRules: () => void;
}) {
  const [featured, setFeatured] = useState(0);
  const [identityOpen, setIdentityOpen] = useState(false);

  useEffect(() => {
    if (settings.reducedMotion) return;
    const timer = window.setInterval(() => {
      setFeatured((i) => (i + 1) % HEROES.length);
    }, 4800);
    return () => window.clearInterval(timer);
  }, [settings.reducedMotion]);

  const hero = HEROES[featured];
  const featuredCards = useMemo(() => {
    const exclusive = cardsForHero(hero.id).filter((c) => c.scope === 'character');
    return exclusive.slice(0, 2);
  }, [hero.id]);


  return (
    <div className="home">
      <div className="home-bg" aria-hidden="true">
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

      <header className="home-top">
        <div className="brand">
          <span className="brand__mark">✦</span>
          <div>
            <strong>舞台交织</strong>
            <small>STAGE INTERTWINE · 原创版</small>
          </div>
        </div>
        <div className="home-top__mid">
          <span className="lobby-mode">共演 · 双人热座</span>
          <span className="lobby-mode lobby-mode--ghost">V1.18.0 · 四色新声</span>
        </div>
        <div className="home-top__right">
          <button
            type="button"
            className="home-producer"
            onClick={() => setIdentityOpen(true)}
            title={`${IDENTITY_ROLE_NAME}身份 · 点击编辑（自动预填联机大厅昵称）`}
            aria-label={`编辑${IDENTITY_ROLE_NAME}身份，当前昵称：${identity.nickname}`}
          >
            <span className="home-producer__avatar"><Icon name="user" size={14} /></span>
            <span className="home-producer__text">
              <small>{IDENTITY_ROLE_EN}</small>
              <strong>{identity.nickname}</strong>
            </span>
            <span className="home-producer__edit" aria-hidden="true">
              <Icon name="pencil" size={10} />
            </span>
          </button>
          <button
            type="button"
            className="home-icon-btn"
            onClick={onOpenSettings}
            aria-label="打开设置"
            title="设置"
          >
            <Icon name="settings" size={17} />
          </button>
        </div>
      </header>

      <main className="home-main">
        <section className="home-hero">
          <div className="home-title">
            <span className="eyebrow">IDOL STAGE × CARD BATTLE</span>
            <h1>
              舞台<span>交织</span>
            </h1>
            <p className="home-sub">原创偶像卡牌 · 共演 / 巡演 / 合演</p>
            <p className="home-desc">
              40 张牌组，没有费用，每回合只有一次常规登场。把对手的 8000 气场打到熄灯。
            </p>
            <div className="home-cta">
              <button type="button" className="primary-btn huge home-cta__main icon-gap" onClick={onGoModes}>
                开始游戏 <Icon name="arrow-right" size={18} />
              </button>
              <button type="button" className="ghost-btn home-cta__sub icon-gap" onClick={onGoBuilder}>
                <Icon name="pencil" size={12} /> 继续构筑卡组
              </button>
            </div>
            <div className="home-badges" aria-label="内容概览">
              <span className="home-badge home-badge--red">
                <Icon name="cards-multi" size={12} /> {CARDS.length} 张双面卡
              </span>
              <span className="home-badge home-badge--purple">
                <Icon name="idol" size={12} /> {HEROES.length} 位偶像
              </span>
              <span className="home-badge home-badge--blue">
                <Icon name="tower" size={12} /> 巡演 Roguelike
              </span>
              <span className="home-badge home-badge--yellow">
                <Icon name="cards" size={12} /> 休息室 21 点
              </span>
              <span className="home-badge home-badge--red">
                <Icon name="grid" size={12} /> 合演 8 人自走棋
              </span>
            </div>
          </div>

          <div className={`home-showcase home-showcase--${hero.color}`}>
            <div className="home-showcase__halo" aria-hidden="true" />
            <div className="home-showcase__stage">
              <div className="home-showcase__cards" aria-hidden="true">
                {featuredCards.map((c, i) => (
                  <div key={c.id} className={`home-showcase__mini home-showcase__mini--${i}`}>
                    <CardFace view={cardToView(c)} />
                  </div>
                ))}
              </div>
              <div className="home-showcase__portrait">
                <span className="home-showcase__ring" />
                <span className="home-showcase__ring home-showcase__ring--b" />
                <HeroAvatar heroId={hero.id} fallback={hero.icon} fallbackClassName="home-showcase__glyph" />
                <span className="home-showcase__spark home-showcase__spark--a">✦</span>
                <span className="home-showcase__spark home-showcase__spark--b">✧</span>
              </div>
              <div className="home-showcase__caption">
                <span className="hero-color">{hero.colorLabel}</span>
                <strong>{hero.name}</strong>
                <p>{hero.quote}</p>
              </div>
            </div>
            <div className="home-showcase__dots" role="group" aria-label="切换展示偶像">
              {HEROES.map((h, i) => (
                <button
                  type="button"
                  key={h.id}
                  className={`home-showcase__dot home-showcase__dot--${h.color} ${
                    i === featured ? 'is-active' : ''
                  }`}
                  onClick={() => setFeatured(i)}
                  aria-label={`展示 ${h.name}`}
                  aria-pressed={i === featured}
                  title={h.name}
                >
                  <span>{h.icon}</span>
                </button>
              ))}
            </div>
          </div>
        </section>

        <nav className="home-menu" aria-label="主菜单">
          <button type="button" className="menu-tile menu-tile--featured" onClick={onGoModes}>
            <span className="menu-tile__badge">PLAY</span>
            <span className="menu-tile__icon"><Icon name="gamepad" size={22} /></span>
            <span className="menu-tile__text">
              <strong>模式选择</strong>
              <small>SELECT MODE</small>
              <em>共演（TCG） / 巡演（PVE 爬塔） / 合演（8 人自走棋）</em>
            </span>
            <span className="menu-tile__arrow" aria-hidden="true">
              <Icon name="arrow-right" size={16} />
            </span>
          </button>

          <button type="button" className="menu-tile menu-tile--builder" onClick={onGoBuilder}>
            <span className="menu-tile__icon"><Icon name="pencil" size={22} /></span>
            <span className="menu-tile__text">
              <strong>卡组构筑</strong>
              <small>DECK STUDIO</small>
              <em>已保存 {decks.length} 套卡组 · {CARDS.length} 张卡池</em>
            </span>
            <span className="menu-tile__arrow" aria-hidden="true">
              <Icon name="arrow-right" size={16} />
            </span>
          </button>

          <button type="button" className="menu-tile menu-tile--cinema" onClick={onGoCinema}>
            <span className="menu-tile__badge menu-tile__badge--new">NEW</span>
            <span className="menu-tile__icon"><Icon name="display" size={22} /></span>
            <span className="menu-tile__text">
              <strong>放映馆</strong>
              <small>SCREENING HALL</small>
              <em>剧情放映 · 卡池图鉴（共演 / 巡演 / 合演三面）</em>
            </span>
            <span className="menu-tile__arrow" aria-hidden="true">
              <Icon name="arrow-right" size={16} />
            </span>
          </button>

          <button type="button" className="menu-tile menu-tile--rules" onClick={onOpenRules}>
            <span className="menu-tile__icon"><Icon name="book" size={22} /></span>
            <span className="menu-tile__text">
              <strong>规则速览</strong>
              <small>RULE BOOK</small>
              <em>无费用 · 攻守表示 · 调度 · 关键词</em>
            </span>
            <span className="menu-tile__arrow" aria-hidden="true">
              <Icon name="arrow-right" size={16} />
            </span>
          </button>

          <button type="button" className="menu-tile menu-tile--settings" onClick={onOpenSettings}>
            <span className="menu-tile__icon"><Icon name="settings" size={22} /></span>
            <span className="menu-tile__text">
              <strong>设置</strong>
              <small>SETTINGS</small>
              <em>声音 · 画面 · 动效 · 游玩选项</em>
            </span>
            <span className="menu-tile__arrow" aria-hidden="true">
              <Icon name="arrow-right" size={16} />
            </span>
          </button>
        </nav>
      </main>

      <footer className="home-foot">
          <span>STAGE INTERTWINE · V1.18.0 · 共演 + 巡演 + 合演 + 放映馆</span>
        <span>卡池 {CARDS.length} 张 · {HEROES.length} 位偶像 · 卡组 40 张 / 同名 ≤3 / KEY ≤1</span>
        <span className="home-foot__vol"><Icon name={settings.muted ? 'mute' : 'volume'} size={12} /> {settings.muted ? '已静音' : `主音量 ${settings.masterVolume}%`}</span>
      </footer>

      <IdentityDialog
        open={identityOpen}
        nickname={identity.nickname}
        onClose={() => setIdentityOpen(false)}
        onSave={(nickname) => {
          onSaveIdentity(nickname);
          setIdentityOpen(false);
        }}
      />
    </div>
  );
}
