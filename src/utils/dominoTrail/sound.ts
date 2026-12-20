import { Platform } from 'react-native';
import type { Settings } from '../../types';
import { playFlipSound } from '../sounds';

interface WebAudioContextLike {
  state: string;
  currentTime: number;
  sampleRate: number;
  destination: unknown;
  resume: () => Promise<void> | void;
  createBuffer: (channels: number, length: number, sampleRate: number) => AudioBufferLike;
  createBufferSource: () => BufferSourceLike;
  createBiquadFilter: () => BiquadFilterLike;
  createGain: () => GainNodeLike;
  createOscillator: () => OscillatorLike;
}

interface AudioBufferLike {
  getChannelData: (channel: number) => Float32Array;
}

interface AudioNodeLike {
  connect: (dest: unknown) => AudioNodeLike;
}

interface BufferSourceLike extends AudioNodeLike {
  buffer: AudioBufferLike | null;
  start: (when?: number) => void;
}

interface BiquadFilterLike extends AudioNodeLike {
  type: string;
  frequency: { value: number };
}

interface GainNodeLike extends AudioNodeLike {
  gain: {
    value: number;
    setValueAtTime: (value: number, time: number) => void;
    linearRampToValueAtTime: (value: number, time: number) => void;
    exponentialRampToValueAtTime: (value: number, time: number) => void;
  };
}

interface OscillatorLike extends AudioNodeLike {
  frequency: { value: number };
  start: (when?: number) => void;
  stop: (when?: number) => void;
}

let webAudioCtx: WebAudioContextLike | null = null;
let noiseBuffer: AudioBufferLike | null = null;
let lastClackMs = 0;

const MIN_CLACK_INTERVAL_MS = 40;
const NATIVE_CLACK_INTERVAL_MS = 95;

function getWebAudioContext(): WebAudioContextLike | null {
  if (Platform.OS !== 'web') return null;
  if (typeof window === 'undefined') return null;
  const AudioCtx = (window as unknown as { AudioContext?: new () => WebAudioContextLike })
    .AudioContext;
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
      // Ignore autoplay blocks until user gesture unlocks audio.
    }
  }
  if (!noiseBuffer && webAudioCtx) {
    const length = Math.max(1, Math.floor(webAudioCtx.sampleRate * 0.026));
    const buffer = webAudioCtx.createBuffer(1, length, webAudioCtx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp((-7.5 * i) / data.length);
    }
    noiseBuffer = buffer;
  }
  return webAudioCtx;
}

/**
 * Plays a gentle, sensory-friendly wooden clack when global sound is enabled.
 * Uses soft Web Audio synthesis on web and gracefully falls back to the gentle
 * flip sound effect on native platforms.
 */
export function playDominoClack(settings: Settings, placing = false): void {
  if (!settings.soundEnabled || settings.soundVolume <= 0) return;

  const now = Date.now();
  const minInterval = Platform.OS === 'web' ? MIN_CLACK_INTERVAL_MS : NATIVE_CLACK_INTERVAL_MS;
  if (now - lastClackMs < minInterval) return;
  lastClackMs = now;

  const ctx = getWebAudioContext();
  if (ctx && noiseBuffer) {
    try {
      const t = ctx.currentTime;
      const cappedVolume = Math.max(0, Math.min(1, settings.soundVolume * 0.5));
      const level = (placing ? 0.06 : 0.16) * cappedVolume;
      const pitch = 0.92 + 0.16 * Math.random();

      const tone = (hz: number, amplitude: number, decay: number) => {
        const osc = ctx.createOscillator();
        const env = ctx.createGain();
        osc.frequency.value = hz;
        env.gain.setValueAtTime(0.0001, t);
        env.gain.linearRampToValueAtTime(Math.max(0.0002, amplitude), t + 0.003);
        env.gain.exponentialRampToValueAtTime(0.0001, t + decay);
        osc.connect(env);
        env.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + decay);
      };

      const click = ctx.createBufferSource();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      click.buffer = noiseBuffer;
      filter.type = 'bandpass';
      filter.frequency.value = 1850 * pitch;
      gain.gain.value = level * 1.4;
      click.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      click.start(t);

      // Soft warm wooden resonant pair
      tone((placing ? 680 : 460) * pitch, level, 0.07);
      tone(1060 * pitch, level * 0.45, 0.045);
      return;
    } catch {
      // Fall through to standard sound fallback if Web Audio fails.
    }
  }

  void playFlipSound(settings);
}

export function resetDominoClackThrottle(): void {
  lastClackMs = 0;
}
