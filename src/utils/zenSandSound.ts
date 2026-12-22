import { Platform } from 'react-native';
import type { Settings } from '../types';
import { playFlipSound } from './sounds';

type AudioNodeLike = { connect: (dest: unknown) => unknown };
type AudioParamLike = {
  value: number;
  setValueAtTime: (v: number, t: number) => void;
  linearRampToValueAtTime: (v: number, t: number) => void;
  exponentialRampToValueAtTime: (v: number, t: number) => void;
};
type AudioCtxLike = {
  state: string;
  currentTime: number;
  sampleRate: number;
  destination: unknown;
  resume: () => Promise<void> | void;
  createBuffer: (
    ch: number,
    len: number,
    sr: number,
  ) => { getChannelData: (c: number) => Float32Array };
  createBufferSource: () => AudioNodeLike & { buffer: unknown; start: (t?: number) => void };
  createBiquadFilter: () => AudioNodeLike & { type: string; frequency: { value: number } };
  createGain: () => AudioNodeLike & { gain: AudioParamLike };
  createOscillator: () => AudioNodeLike & {
    type?: string;
    frequency: { value: number };
    start: (t?: number) => void;
    stop: (t?: number) => void;
  };
};

let webAudioCtx: AudioCtxLike | null = null;
let sandNoiseBuffer: ReturnType<AudioCtxLike['createBuffer']> | null = null;
let lastStoneMs = 0;
let lastRakeMs = 0;
let lastSmoothMs = 0;

function getWebAudioContext(): AudioCtxLike | null {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return null;
  const AudioCtx = (window as unknown as { AudioContext?: new () => AudioCtxLike }).AudioContext;
  if (!AudioCtx) return null;

  if (!webAudioCtx) {
    try {
      webAudioCtx = new AudioCtx();
    } catch {
      return null;
    }
  }
  if (webAudioCtx.state !== 'running') {
    try {
      void webAudioCtx.resume();
    } catch {
      // Ignore autoplay blocks until gesture unlocks audio.
    }
  }
  if (!sandNoiseBuffer && webAudioCtx) {
    const length = Math.max(1, Math.floor(webAudioCtx.sampleRate * 0.24));
    const buffer = webAudioCtx.createBuffer(1, length, webAudioCtx.sampleRate);
    const data = buffer.getChannelData(0);
    let smooth = 0;
    for (let i = 0; i < data.length; i += 1) {
      const white = Math.random() * 2 - 1;
      smooth = smooth * 0.82 + white * 0.18;
      const env = Math.sin((Math.PI * i) / data.length);
      data[i] = smooth * env;
    }
    sandNoiseBuffer = buffer;
  }
  return webAudioCtx;
}

/**
 * Plays a muted, earthy river-stone tap when global sound is enabled.
 */
export function playZenStoneSound(settings: Settings): void {
  if (!settings.soundEnabled || settings.soundVolume <= 0) return;
  const now = Date.now();
  if (now - lastStoneMs < 75) return;
  lastStoneMs = now;

  const ctx = getWebAudioContext();
  if (ctx) {
    try {
      const t = ctx.currentTime;
      const vol = Math.max(0, Math.min(1, settings.soundVolume * 0.4));
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = 215 + Math.random() * 35;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(Math.max(0.0002, vol * 0.28), t + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.15);
      return;
    } catch {
      // Fall through to gentle sound fallback.
    }
  }
  void playFlipSound(settings);
}

/**
 * Plays an ultra-quiet sand-brush whisper while raking (throttled and muted by default).
 */
export function playZenRakeSound(settings: Settings): void {
  if (!settings.soundEnabled || settings.soundVolume <= 0) return;
  const now = Date.now();
  if (now - lastRakeMs < 240) return;
  lastRakeMs = now;

  const ctx = getWebAudioContext();
  if (ctx && sandNoiseBuffer) {
    try {
      const t = ctx.currentTime;
      const vol = Math.max(0, Math.min(1, settings.soundVolume * 0.35));
      const src = ctx.createBufferSource();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      src.buffer = sandNoiseBuffer;
      filter.type = 'lowpass';
      filter.frequency.value = 950;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(Math.max(0.0002, vol * 0.14), t + 0.05);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      src.start(t);
    } catch {
      // Quietly ignore Web Audio errors.
    }
  }
}

/**
 * Plays a gentle sand-smoothing sweep when flattening the tray.
 */
export function playZenSmoothSound(settings: Settings): void {
  if (!settings.soundEnabled || settings.soundVolume <= 0) return;
  const now = Date.now();
  if (now - lastSmoothMs < 260) return;
  lastSmoothMs = now;

  const ctx = getWebAudioContext();
  if (ctx && sandNoiseBuffer) {
    try {
      const t = ctx.currentTime;
      const vol = Math.max(0, Math.min(1, settings.soundVolume * 0.4));
      const src = ctx.createBufferSource();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      src.buffer = sandNoiseBuffer;
      filter.type = 'lowpass';
      filter.frequency.value = 1200;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(Math.max(0.0002, vol * 0.22), t + 0.06);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.24);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      src.start(t);
      return;
    } catch {
      // Fall through to standard sound fallback.
    }
  }
  void playFlipSound(settings);
}
