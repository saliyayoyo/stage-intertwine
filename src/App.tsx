import { useEffect, useRef, useState } from 'react';
import { HEROES, HERO_MAP } from './game/data';
import { decideFirstSeat } from './game/engine';
import {
  type LobbySelection,
  type SavedDeck,
  loadDecks,
  loadLobbySelection,
  saveDecks,
  saveLobbySelection,
  starterDecks,
} from './game/decks';
import {
  type GameSettings,
  loadSettings,
  normalizeSettings,
  saveSettings,
} from './game/settings';
import { loadIdentity, saveIdentity, type PlayerIdentity } from './game/identity';
import { configureAudio, playSfx, unlockAudio } from './game/audio';
import { getDesktop, type DesktopState } from './desktop';
import {
  applyTourAction,
  clearTourRun,
  createTourRun,
  loadArchive,
  loadTourRun,
  saveArchive,
  saveTourRun,
  settleTourRun,
} from './game/tour';
import type { SettleResult } from './game/tour/archive';
import type { TourAction, TourArchiveState, TourRunState } from './game/tour/types';
import { TourArchiveScreen } from './ui/TourArchiveScreen';
import { TourCodexScreen } from './ui/TourCodexScreen';
import { TourRunScreen } from './ui/TourRunScreen';
import { TourSetupScreen } from './ui/TourSetupScreen';
import { LoungeScreen } from './ui/LoungeScreen';
import { OnlineScreen } from './ui/OnlineScreen';
import { BlackjackSetupScreen } from './ui/BlackjackSetupScreen';
import { BlackjackScreen } from './ui/BlackjackScreen';
import { CinemaScreen } from './ui/CinemaScreen';
import { EnsembleScreen } from './ui/EnsembleScreen';
import { DeckBuilder } from './ui/DeckBuilder';
import { GameScreen } from './ui/GameScreen';
import { HomeScreen } from './ui/HomeScreen';
import { ModeSelectScreen } from './ui/ModeSelectScreen';
import { MobileDock, type DockKey } from './ui/MobileDock';
import { RulesModal } from './ui/RulesModal';
import { SettingsScreen } from './ui/SettingsScreen';
import { StartScreen } from './ui/StartScreen';

type Screen =
  | { kind: 'home' }
  | { kind: 'modes' }
  | { kind: 'lobby' }
  | { kind: 'cinema'; section?: 'story' | 'collection' }
  | { kind: 'ensemble' }
  | { kind: 'builder'; heroId: string; deckId: string; from: 'home' | 'lobby' | 'modes'; seat: 0 | 1 | null }
  | { kind: 'settings'; from: 'home' | 'lobby' | 'modes' }
  | { kind: 'tour_setup' }
  | { kind: 'tour_codex' }
  | { kind: 'tour_archive'; from: 'setup' | 'result' }
  | { kind: 'tour_run' }
  | { kind: 'lounge' }
  | { kind: 'lounge_setup' }
  | { kind: 'online'; mode: 'duel' | 'blackjack' }
  | {
      kind: 'blackjack';
      heroIds: string[];
      seed: number;
      key: number;
      totalRounds: number;
      thinkSeconds: number;
      aiSeats?: number[];
    }
  | {
      kind: 'game';
      heroIds: [string, string];
      deckLists: [string[], string[]];
      seed: number;
      key: number;
      /** 人机练习：AI 在引擎中的座位 */
      aiSeat?: 0 | 1;
    };

function makeSeed(): number {
  const seed = (Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0;
  return seed || 1;
}

function sanitizeSelection(sel: LobbySelection, decks: SavedDeck[]): LobbySelection {
  const heroes = sel.heroes.map((id) => (HERO_MAP[id] ? id : HEROES[0].id)) as [string, string];
  const deckIds = ([0, 1] as const).map((seat) => {
    const heroId = heroes[seat];
    const mine = decks.filter((d) => d.heroId === heroId);
    return mine.find((d) => d.id === sel.deckIds[seat])?.id ?? mine[0]?.id ?? '';
  }) as [string, string];
  return { heroes, deckIds };
}

export default function App() {
  const [screen, setScreen] = useState<Screen>({ kind: 'home' });
  const [rulesOpen, setRulesOpen] = useState(false);
  const [seq, setSeq] = useState(0);
  const [decks, setDecks] = useState<SavedDeck[]>(() => loadDecks());
  const [selection, setSelection] = useState<LobbySelection>(() => {
    const list = loadDecks();
    return sanitizeSelection(loadLobbySelection(list), list);
  });
  const [settings, setSettings] = useState<GameSettings>(() => loadSettings());
  const [identity, setIdentity] = useState<PlayerIdentity>(() => loadIdentity());
  const [desktop, setDesktop] = useState<DesktopState | null>(null);
  const [archive, setArchive] = useState<TourArchiveState>(() => loadArchive());
  const archiveRef = useRef(archive);
  const [tourRun, setTourRun] = useState<TourRunState | null>(() => {
    const saved = loadTourRun();
    return saved && saved.phase !== 'result' ? saved : null;
  });
  const tourRunRef = useRef<TourRunState | null>(tourRun);
  const [tourSettlement, setTourSettlement] = useState<SettleResult | null>(null);
  const [loungeHeroIds, setLoungeHeroIds] = useState<string[] | null>(null);
  const [loungeConfig, setLoungeConfig] = useState<{ laps: number; thinkSeconds: number }>({
    laps: 1,
    thinkSeconds: 0,
  });

  // 切换界面时回到页首，避免从长页面的下方进入下一屏时顶栏被滚出视野
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [screen.kind]);

  const applyTour = (action: TourAction): { ok: boolean; error?: string } => {
    const cur = tourRunRef.current;
    if (!cur) return { ok: false, error: '没有进行中的巡演' };
    const res = applyTourAction(cur, action);
    if (!res.ok) return res;
    const next = res.state;
    tourRunRef.current = next;
    setTourRun(next);
    if (next.phase === 'result') {
      clearTourRun();
      const settle = settleTourRun(archiveRef.current, next, Date.now());
      archiveRef.current = settle.archive;
      setArchive(settle.archive);
      saveArchive(settle.archive);
      setTourSettlement(settle);
    } else {
      saveTourRun(next);
    }
    return { ok: true };
  };

  const startTourRun = (heroId: string, difficulty: number) => {
    const seed = makeSeed();
    const run = createTourRun(heroId, difficulty, seed, archiveRef.current);
    tourRunRef.current = run;
    setTourRun(run);
    setTourSettlement(null);
    saveTourRun(run);
    setScreen({ kind: 'tour_run' });
  };

  const retryTourRun = () => {
    const cur = tourRunRef.current;
    if (!cur) return;
    startTourRun(cur.heroId, cur.difficulty);
  };

  const exitTourToSetup = () => {
    tourRunRef.current = null;
    setTourRun(null);
    setTourSettlement(null);
    setScreen({ kind: 'tour_setup' });
  };

  // 桌面版：读取内置联机服务状态，并跟随主进程推送更新
  useEffect(() => {
    const bridge = getDesktop();
    if (!bridge) return;
    bridge.getState().then(setDesktop).catch(() => undefined);
    return bridge.onState(setDesktop);
  }, []);

  // 联机服务关闭时，不再停留在联机界面
  useEffect(() => {
    if (desktop && !desktop.online && screen.kind === 'online') {
      setScreen({ kind: 'modes' });
    }
  }, [desktop, screen.kind]);

  // 大厅出战选择持久化
  useEffect(() => {
    saveLobbySelection(selection);
  }, [selection]);

  // 设置生效：DOM 数据属性（动效 / 画质 / 灯光 / 手牌悬停） + 音频增益
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.motion = settings.reducedMotion ? 'reduced' : 'full';
    root.dataset.quality = settings.highQuality ? 'high' : 'low';
    root.dataset.lights = settings.stageLights ? 'on' : 'off';
    root.dataset.theme = settings.darkStage ? 'dark' : 'light';
    root.classList.toggle('no-hand-zoom', !settings.handHoverZoom);
    configureAudio(settings);
  }, [settings]);

  // 首次手势解锁音频；全站按钮点击播放轻量点击音
  useEffect(() => {
    const onPointerDown = () => unlockAudio();
    window.addEventListener('pointerdown', onPointerDown);
    const onClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      const btn = target?.closest('button');
      if (!btn || btn.hasAttribute('data-sfx')) return;
      if ((btn as HTMLButtonElement).disabled) return;
      playSfx('click');
    };
    document.addEventListener('click', onClick);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('click', onClick);
    };
  }, []);

  const nextSeq = () => {
    const next = seq + 1;
    setSeq(next);
    return next;
  };

  const startLoungeGame = (heroIds: string[], config: { laps: number; thinkSeconds: number; aiSeats?: number[] }) => {
    setLoungeHeroIds(heroIds);
    setLoungeConfig(config);
    setScreen({
      kind: 'blackjack',
      heroIds,
      seed: makeSeed(),
      key: nextSeq(),
      totalRounds: heroIds.length * config.laps,
      thinkSeconds: config.thinkSeconds,
      aiSeats: config.aiSeats,
    });
  };

  const restartLoungeGame = () => {
    if (screen.kind !== 'blackjack') return;
    setScreen({ ...screen, seed: makeSeed(), key: nextSeq() });
  };

  const applyDecks = (nextOrUpdater: SavedDeck[] | ((prev: SavedDeck[]) => SavedDeck[])) => {
    setDecks((prevDecks) => {
      const next = typeof nextOrUpdater === 'function' ? nextOrUpdater(prevDecks) : nextOrUpdater;
      saveDecks(next);
      setSelection((prevSel) => sanitizeSelection(prevSel, next));
      return next;
    });
  };

  const setActiveDeck = (seat: 0 | 1, heroId: string, deckId: string) => {
    setSelection((prev) => {
      const heroes: [string, string] = [...prev.heroes] as [string, string];
      const deckIds: [string, string] = [...prev.deckIds] as [string, string];
      heroes[seat] = heroId;
      deckIds[seat] = deckId;
      return sanitizeSelection({ heroes, deckIds }, decks);
    });
  };

  const updateSettings = (next: GameSettings) => {
    const normalized = normalizeSettings(next);
    setSettings(normalized);
    saveSettings(normalized);
  };

  const updateIdentity = (nickname: string) => {
    const next = saveIdentity({ nickname });
    setIdentity(next);
  };

  const resetDecksData = () => {
    const fresh = starterDecks();
    setDecks(fresh);
    saveDecks(fresh);
    setSelection((prev) => sanitizeSelection({ heroes: prev.heroes, deckIds: ['', ''] }, fresh));
  };

  const start = (
    heroIds: [string, string],
    deckIds: [string, string],
    aiRoomSeat?: 0 | 1,
  ) => {
    const deck0 = decks.find((d) => d.id === deckIds[0] && d.heroId === heroIds[0]);
    const deck1 = decks.find((d) => d.id === deckIds[1] && d.heroId === heroIds[1]);
    if (!deck0 || !deck1) return;
    const seed = makeSeed();
    // 先后手在局内随机决定：随机把某个席位的英雄 / 卡组作为引擎的「先手」（player 0）
    const firstSeat = decideFirstSeat(seed);
    const orderedHeroes: [string, string] =
      firstSeat === 0 ? [heroIds[0], heroIds[1]] : [heroIds[1], heroIds[0]];
    const orderedDecks: [string[], string[]] =
      firstSeat === 0
        ? [[...deck0.cards], [...deck1.cards]]
        : [[...deck1.cards], [...deck0.cards]];
    const aiSeat =
      aiRoomSeat === undefined ? undefined : aiRoomSeat === 0 ? firstSeat : ((1 - firstSeat) as 0 | 1);
    setScreen({
      kind: 'game',
      heroIds: orderedHeroes,
      deckLists: orderedDecks,
      seed,
      key: nextSeq(),
      aiSeat,
    });
  };

  const rematch = () => {
    if (screen.kind !== 'game') return;
    const seed = makeSeed();
    // 再演一场：沿用同一套英雄与卡组，但按新种子重新随机先后手
    const swap = decideFirstSeat(seed) === 1;
    setScreen({
      ...screen,
      heroIds: swap ? [screen.heroIds[1], screen.heroIds[0]] : screen.heroIds,
      deckLists: swap ? [screen.deckLists[1], screen.deckLists[0]] : screen.deckLists,
      aiSeat:
        screen.aiSeat === undefined ? undefined : swap ? ((1 - screen.aiSeat) as 0 | 1) : screen.aiSeat,
      seed,
      key: nextSeq(),
    });
  };

  const openBuilder = (
    from: 'home' | 'modes' | 'lobby',
    heroId?: string,
    deckId?: string,
    seat: 0 | 1 | null = null,
  ) => {
    // 从主页 / 模式选择进入：heroId 为空 → 先进入「按颜色选择角色」页；从大厅指定席位进入：直接进入该角色构筑页
    const targetHero = heroId ?? '';
    const mine = targetHero ? decks.filter((d) => d.heroId === targetHero) : [];
    const preferredId = deckId ?? (from === 'lobby' && seat !== null ? selection.deckIds[seat] : '');
    const deck = mine.find((d) => d.id === preferredId) ?? mine[0];
    setScreen({ kind: 'builder', heroId: targetHero, deckId: deck?.id ?? '', from, seat });
  };

  const closeBuilder = () => {
    if (screen.kind !== 'builder') return;
    if (screen.from === 'lobby') setScreen({ kind: 'lobby' });
    else if (screen.from === 'modes') setScreen({ kind: 'modes' });
    else setScreen({ kind: 'home' });
  };

  const closeSettings = () => {
    if (screen.kind !== 'settings') return;
    if (screen.from === 'lobby') setScreen({ kind: 'lobby' });
    else if (screen.from === 'modes') setScreen({ kind: 'modes' });
    else setScreen({ kind: 'home' });
  };

  const dockActive: DockKey | null =
    screen.kind === 'home'
      ? 'home'
      : screen.kind === 'builder'
        ? 'builder'
        : screen.kind === 'cinema'
          ? screen.section === 'collection'
            ? 'collection'
            : null
          : screen.kind === 'settings'
            ? 'settings'
            : screen.kind === 'modes' ||
                screen.kind === 'lobby' ||
                screen.kind === 'tour_setup' ||
                screen.kind === 'lounge' ||
                screen.kind === 'ensemble' ||
                screen.kind === 'lounge_setup'
              ? 'modes'
              : null;

  const handleDockNavigate = (key: DockKey) => {
    if (key === 'home') setScreen({ kind: 'home' });
    else if (key === 'modes') setScreen({ kind: 'modes' });
    else if (key === 'builder') openBuilder('home');
    else if (key === 'collection') setScreen({ kind: 'cinema', section: 'collection' });
    else setScreen({ kind: 'settings', from: 'home' });
  };

  return (
    <>
      {screen.kind === 'home' && (
        <HomeScreen
          settings={settings}
          decks={decks}
          identity={identity}
          onSaveIdentity={updateIdentity}
          onGoModes={() => setScreen({ kind: 'modes' })}
          onGoBuilder={() => openBuilder('home')}
          onGoCinema={() => setScreen({ kind: 'cinema' })}
          onOpenSettings={() => setScreen({ kind: 'settings', from: 'home' })}
          onOpenRules={() => setRulesOpen(true)}
        />
      )}
      {screen.kind === 'modes' && (
        <ModeSelectScreen
          decks={decks}
          selection={selection}
          onBack={() => setScreen({ kind: 'home' })}
          onEnterLobby={() => setScreen({ kind: 'lobby' })}
          onEnterTour={() => setScreen({ kind: 'tour_setup' })}
          onEnterEnsemble={() => setScreen({ kind: 'ensemble' })}
          onEnterLounge={() => setScreen({ kind: 'lounge' })}
          onGoBuilder={() => openBuilder('home')}
          onOpenRules={() => setRulesOpen(true)}
        />
      )}
      {screen.kind === 'lobby' && (
        <StartScreen
          decks={decks}
          selection={selection}
          onSelectionChange={(sel) => setSelection(sanitizeSelection(sel, decks))}
          onStart={start}
          onEnterOnline={() => setScreen({ kind: 'online', mode: 'duel' })}
          onlineEnabled={!desktop || desktop.online}
          onOpenBuilder={(heroId, deckId, seat) => openBuilder('lobby', heroId, deckId, seat)}
          onOpenRules={() => setRulesOpen(true)}
          onBackHome={() => setScreen({ kind: 'home' })}
          onOpenSettings={() => setScreen({ kind: 'settings', from: 'lobby' })}
        />
      )}
      {screen.kind === 'builder' && (
        <DeckBuilder
          decks={decks}
          initialHeroId={screen.heroId}
          initialDeckId={screen.deckId}
          activeSeat={screen.seat}
          selection={selection}
          onSetActiveDeck={setActiveDeck}
          onChangeDecks={applyDecks}
          onBack={closeBuilder}
          onOpenRules={() => setRulesOpen(true)}
        />
      )}
      {screen.kind === 'cinema' && (
        <CinemaScreen
          key={screen.section ?? 'story'}
          initialSection={screen.section ?? 'story'}
          onBack={() => setScreen({ kind: 'home' })}
        />
      )}
      {screen.kind === 'ensemble' && (
        <EnsembleScreen onBack={() => setScreen({ kind: 'modes' })} />
      )}
      {screen.kind === 'settings' && (
        <SettingsScreen
          settings={settings}
          desktop={desktop}
          identity={identity}
          onSaveIdentity={updateIdentity}
          onChange={updateSettings}
          onBack={closeSettings}
          onOpenRules={() => setRulesOpen(true)}
          onResetDecks={resetDecksData}
        />
      )}
      {screen.kind === 'tour_setup' && (
        <TourSetupScreen
          archive={archive}
          savedRun={tourRun && tourRun.phase !== 'result' ? tourRun : null}
          onBack={() => setScreen({ kind: 'modes' })}
          onStart={startTourRun}
          onContinue={() => setScreen({ kind: 'tour_run' })}
          onOpenArchive={() => setScreen({ kind: 'tour_archive', from: 'setup' })}
          onOpenCodex={() => setScreen({ kind: 'tour_codex' })}
          onOpenRules={() => setRulesOpen(true)}
        />
      )}
      {screen.kind === 'tour_codex' && (
        <TourCodexScreen
          archive={archive}
          onBack={() => setScreen({ kind: 'tour_setup' })}
        />
      )}
      {screen.kind === 'tour_archive' && (
        <TourArchiveScreen
          archive={archive}
          onBack={() => {
            if (screen.from === 'result' && tourRun) setScreen({ kind: 'tour_run' });
            else setScreen({ kind: 'tour_setup' });
          }}
        />
      )}
      {screen.kind === 'tour_run' && tourRun && (
        <TourRunScreen
          run={tourRun}
          settings={settings}
          settlement={tourSettlement}
          onAction={applyTour}
          onOpenRules={() => setRulesOpen(true)}
          onOpenArchive={() => setScreen({ kind: 'tour_archive', from: 'result' })}
          onRetry={retryTourRun}
          onExitSetup={exitTourToSetup}
        />
      )}
      {screen.kind === 'game' && (
        <GameScreen
          key={screen.key}
          heroIds={screen.heroIds}
          deckLists={screen.deckLists}
          seed={screen.seed}
          settings={settings}
          aiSeat={screen.aiSeat}
          humanSeat={
            screen.aiSeat === undefined ? undefined : screen.aiSeat === 0 ? 1 : 0
          }
          onRematch={rematch}
          onExit={() => setScreen({ kind: 'lobby' })}
          onOpenRules={() => setRulesOpen(true)}
        />
      )}
      {screen.kind === 'lounge' && (
        <LoungeScreen
          onBack={() => setScreen({ kind: 'modes' })}
          onOpenBlackjack={() => setScreen({ kind: 'lounge_setup' })}
        />
      )}
      {screen.kind === 'lounge_setup' && (
        <BlackjackSetupScreen
          initialHeroIds={loungeHeroIds ?? undefined}
          initialLaps={loungeConfig.laps}
          initialThinkSeconds={loungeConfig.thinkSeconds}
          onBack={() => setScreen({ kind: 'lounge' })}
          onEnterOnline={() => setScreen({ kind: 'online', mode: 'blackjack' })}
          onlineEnabled={!desktop || desktop.online}
          onStart={startLoungeGame}
        />
      )}
      {screen.kind === 'blackjack' && (
        <BlackjackScreen
          key={screen.key}
          heroIds={screen.heroIds}
          seed={screen.seed}
          totalRounds={screen.totalRounds}
          thinkSeconds={screen.thinkSeconds}
          aiSeats={screen.aiSeats}
          onBack={() => setScreen({ kind: 'lounge' })}
          onRestart={restartLoungeGame}
          onSetup={() => setScreen({ kind: 'lounge_setup' })}
        />
      )}
      {screen.kind === 'online' && (
        <OnlineScreen
          initialMode={screen.mode}
          decks={decks}
          settings={settings}
          desktop={desktop}
          identity={identity}
          onSaveIdentity={updateIdentity}
          onExit={() => setScreen({ kind: 'modes' })}
          onOpenRules={() => setRulesOpen(true)}
        />
      )}
      {dockActive && <MobileDock active={dockActive} onNavigate={handleDockNavigate} />}
      <RulesModal open={rulesOpen} onClose={() => setRulesOpen(false)} />
    </>
  );
}
