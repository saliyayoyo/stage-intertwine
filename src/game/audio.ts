/**
 * 轻量 WebAudio 音频引擎：当前没有正式音源，
 * 用振荡器合成柔和的 UI 点击 / 战斗提示音与极轻的舞台 BGM 琶音。
 * 所有调用都在浏览器手势之后才初始化 AudioContext（自动播放策略）。
 */
import sampleDeal from '../assets/audio/sample_deal.ogg?inline';
import sampleChip from '../assets/audio/sample_chip.ogg?inline';
import { DEFAULT_SETTINGS, type GameSettings } from './settings';

export type SfxName =
  | 'click'
  | 'confirm'
  | 'cancel'
  | 'hover'
  | 'summon'
  | 'attack'
  | 'hit'
  | 'destroy'
  | 'cast'
  | 'turn'
  | 'heal'
  | 'victory'
  | 'deal'
  | 'chip'
  | 'shuffle';

let ctx: AudioContext | null = null;
let masterGain: GainNode | null = null;
let sfxGain: GainNode | null = null;
let bgmGain: GainNode | null = null;
let current: GameSettings = { ...DEFAULT_SETTINGS };
let bgmTimer: ReturnType<typeof setInterval> | null = null;
let bgmStep = 0;

// 柔和的大调琶音（MIDI 音高）：C – Am – F – G，16 步循环
const BGM_SEQUENCE = [72, 76, 79, 76, 69, 72, 76, 72, 65, 69, 72, 69, 67, 71, 74, 79];

function getAudioCtor(): typeof AudioContext | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext };
  return w.AudioContext ?? w.webkitAudioContext ?? null;
}

function applyGains(): void {
  if (!ctx || !masterGain || !sfxGain || !bgmGain) return;
  const t = ctx.currentTime;
  masterGain.gain.setTargetAtTime(current.muted ? 0 : current.masterVolume / 100, t, 0.02);
  sfxGain.gain.setTargetAtTime(current.sfxVolume / 100, t, 0.02);
  bgmGain.gain.setTargetAtTime((current.bgmVolume / 100) * 0.2, t, 0.06);
}

function ensureCtx(): AudioContext | null {
  const Ctor = getAudioCtor();
  if (!Ctor) return null;
  try {
    if (!ctx) {
      ctx = new Ctor();
      masterGain = ctx.createGain();
      sfxGain = ctx.createGain();
      bgmGain = ctx.createGain();
      masterGain.connect(ctx.destination);
      sfxGain.connect(masterGain);
      bgmGain.connect(masterGain);
      applyGains();
    }
    if (ctx.state === 'suspended') void ctx.resume().catch(() => undefined);
    return ctx;
  } catch {
    return null;
  }
}

function playBgmStep(): void {
  if (!ctx || !bgmGain || current.muted) return;
  const c = ctx;
  const midi = BGM_SEQUENCE[bgmStep % BGM_SEQUENCE.length];
  bgmStep += 1;
  const freq = 440 * Math.pow(2, (midi - 69) / 12);
  const osc = c.createOscillator();
  const gain = c.createGain();
  const t = c.currentTime;
  osc.type = 'sine';
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(0.15, t + 0.06);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.95);
  osc.connect(gain);
  gain.connect(bgmGain);
  osc.start(t);
  osc.stop(t + 1);
}

function syncBgm(): void {
  const shouldPlay = !!ctx && !current.muted && current.masterVolume > 0 && current.bgmVolume > 0;
  if (shouldPlay && bgmTimer === null) {
    bgmTimer = setInterval(playBgmStep, 420);
  } else if (!shouldPlay && bgmTimer !== null) {
    clearInterval(bgmTimer);
    bgmTimer = null;
  }
}

/** 设置变化时调用：更新音量并启停 BGM（若音频尚未解锁，仅记录设置） */
export function configureAudio(settings: GameSettings): void {
  current = { ...settings };
  if (ctx) {
    applyGains();
    syncBgm();
  }
}

/** 在首次用户手势时解锁音频并启动 BGM（幂等） */
export function unlockAudio(): void {
  const c = ensureCtx();
  if (!c) return;
  applyGains();
  syncBgm();
}

interface ToneSpec {
  freq: number;
  endFreq?: number;
  dur: number;
  type: OscillatorType;
  gain: number;
  delay?: number;
}

const SFX: Record<SfxName, ToneSpec[]> = {
  click: [{ freq: 880, endFreq: 1040, dur: 0.06, type: 'triangle', gain: 0.12 }],
  hover: [{ freq: 1180, dur: 0.035, type: 'sine', gain: 0.05 }],
  confirm: [
    { freq: 660, endFreq: 880, dur: 0.12, type: 'triangle', gain: 0.16 },
    { freq: 990, dur: 0.16, type: 'sine', gain: 0.12, delay: 0.07 },
  ],
  cancel: [{ freq: 360, endFreq: 240, dur: 0.14, type: 'triangle', gain: 0.14 }],
  summon: [
    { freq: 523, endFreq: 784, dur: 0.16, type: 'triangle', gain: 0.16 },
    { freq: 784, endFreq: 1046, dur: 0.2, type: 'sine', gain: 0.13, delay: 0.1 },
  ],
  cast: [
    { freq: 740, endFreq: 990, dur: 0.12, type: 'sine', gain: 0.14 },
    { freq: 1108, dur: 0.2, type: 'sine', gain: 0.1, delay: 0.08 },
  ],
  attack: [
    { freq: 220, endFreq: 110, dur: 0.16, type: 'sawtooth', gain: 0.13 },
    { freq: 180, endFreq: 80, dur: 0.18, type: 'triangle', gain: 0.14, delay: 0.02 },
  ],
  hit: [
    { freq: 150, endFreq: 60, dur: 0.2, type: 'square', gain: 0.1 },
    { freq: 320, endFreq: 120, dur: 0.12, type: 'triangle', gain: 0.12, delay: 0.01 },
  ],
  destroy: [
    { freq: 440, endFreq: 110, dur: 0.28, type: 'sawtooth', gain: 0.1 },
    { freq: 880, endFreq: 220, dur: 0.3, type: 'triangle', gain: 0.1, delay: 0.06 },
  ],
  turn: [
    { freq: 587, dur: 0.12, type: 'triangle', gain: 0.12 },
    { freq: 880, dur: 0.18, type: 'sine', gain: 0.1, delay: 0.1 },
  ],
  heal: [
    { freq: 660, endFreq: 880, dur: 0.16, type: 'sine', gain: 0.12 },
    { freq: 990, endFreq: 1320, dur: 0.22, type: 'sine', gain: 0.1, delay: 0.1 },
  ],
  victory: [
    { freq: 523, dur: 0.16, type: 'triangle', gain: 0.15 },
    { freq: 659, dur: 0.16, type: 'triangle', gain: 0.15, delay: 0.12 },
    { freq: 784, dur: 0.16, type: 'triangle', gain: 0.15, delay: 0.24 },
    { freq: 1046, dur: 0.34, type: 'sine', gain: 0.16, delay: 0.36 },
  ],
  deal: [{ freq: 520, endFreq: 760, dur: 0.09, type: 'triangle', gain: 0.1 }],
  chip: [
    { freq: 1200, dur: 0.03, type: 'triangle', gain: 0.1 },
    { freq: 1600, dur: 0.05, type: 'sine', gain: 0.08, delay: 0.03 },
  ],
  shuffle: [
    { freq: 380, dur: 0.05, type: 'triangle', gain: 0.1 },
    { freq: 460, dur: 0.05, type: 'triangle', gain: 0.1, delay: 0.07 },
    { freq: 540, dur: 0.06, type: 'triangle', gain: 0.1, delay: 0.14 },
  ],
};

const SAMPLES: Partial<Record<SfxName, string>> = { deal: sampleDeal, chip: sampleChip };

/** 真实样本音效（Kenney UI Audio，CC0）；无样本 / 非浏览器环境返回 false 走合成音 */
function playSample(name: SfxName): boolean {
  const src = SAMPLES[name];
  if (!src || typeof Audio === 'undefined') return false;
  try {
    const el = new Audio(src);
    el.volume = Math.max(0, Math.min(1, (current.masterVolume / 100) * (current.sfxVolume / 100)));
    void el.play().catch(() => undefined);
    return true;
  } catch {
    return false;
  }
}

export function playSfx(name: SfxName): void {
  if (current.muted || current.sfxVolume <= 0) return;
  if (playSample(name)) return;
  const c = ensureCtx();
  if (!c || !sfxGain) return;
  const tones = SFX[name];
  const base = c.currentTime;
  for (const tone of tones) {
    const osc = c.createOscillator();
    const gain = c.createGain();
    const start = base + (tone.delay ?? 0);
    const end = start + tone.dur;
    osc.type = tone.type;
    osc.frequency.setValueAtTime(tone.freq, start);
    if (tone.endFreq) osc.frequency.exponentialRampToValueAtTime(tone.endFreq, end);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(tone.gain, start + Math.min(0.02, tone.dur * 0.25));
    gain.gain.exponentialRampToValueAtTime(0.0001, end);
    osc.connect(gain);
    gain.connect(sfxGain);
    osc.start(start);
    osc.stop(end + 0.02);
  }
}

/** 测试 / 调试：当前音频上下文状态 */
export function audioState(): { ready: boolean; state: string | null; bgmRunning: boolean } {
  return {
    ready: !!ctx,
    state: ctx ? ctx.state : null,
    bgmRunning: bgmTimer !== null,
  };
}
