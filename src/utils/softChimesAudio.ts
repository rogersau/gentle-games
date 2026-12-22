import { AudioPlayer, createAudioPlayer } from 'expo-audio';
import { Platform } from 'react-native';
import type { SoftChimesVoice } from '../games/settings';
import type { Settings } from '../types';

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
  destination: unknown;
  resume: () => Promise<void> | void;
  createBiquadFilter: () => AudioNodeLike & { type: string; frequency: { value: number } };
  createGain: () => AudioNodeLike & { gain: AudioParamLike };
  createOscillator: () => AudioNodeLike & {
    type?: string;
    frequency: { value: number };
    start: (t?: number) => void;
    stop: (t?: number) => void;
  };
};

const CHIME_ASSETS = [
  require('../assets/sounds/chimes/chime-0.mp3'),
  require('../assets/sounds/chimes/chime-1.mp3'),
  require('../assets/sounds/chimes/chime-2.mp3'),
  require('../assets/sounds/chimes/chime-3.mp3'),
  require('../assets/sounds/chimes/chime-4.mp3'),
  require('../assets/sounds/chimes/chime-5.mp3'),
] as const;

let webAudioCtx: AudioCtxLike | null = null;
const nativePlayers: Array<AudioPlayer | null> = CHIME_ASSETS.map(() => null);
const lastBarPlayedAt: Record<number, number> = {};
const BAR_RETRIGGER_MIN_MS = 90;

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
      // Ignore autoplay blocks until user gesture unlocks audio.
    }
  }
  return webAudioCtx;
}

function getNativeChimePlayer(index: number): AudioPlayer | null {
  const safeIndex = Math.max(0, Math.min(CHIME_ASSETS.length - 1, index));
  if (nativePlayers[safeIndex]) return nativePlayers[safeIndex];
  try {
    const player = createAudioPlayer(CHIME_ASSETS[safeIndex], {
      keepAudioSessionActive: false,
    });
    player.loop = false;
    nativePlayers[safeIndex] = player;
    return player;
  } catch {
    return null;
  }
}

/**
 * Plays a calm, sensory-safe pentatonic chime note when global sound is enabled.
 * Respects the app's sound-off default strictly (silent whenever soundEnabled is false).
 */
export function playChimeNote(
  barIndex: number,
  frequency: number,
  voice: SoftChimesVoice,
  settings: Pick<Settings, 'soundEnabled' | 'soundVolume'>,
): void {
  if (!settings.soundEnabled || settings.soundVolume <= 0) return;

  const now = Date.now();
  if (now - (lastBarPlayedAt[barIndex] ?? 0) < BAR_RETRIGGER_MIN_MS) return;
  lastBarPlayedAt[barIndex] = now;

  // Soft sensory-safe volume cap so multi-note glissandos stay soothing
  const safeVolume = Math.max(0, Math.min(1, settings.soundVolume * 0.42));

  const ctx = getWebAudioContext();
  if (ctx) {
    try {
      const t = ctx.currentTime;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = voice === 'bell' ? 3000 : voice === 'harp' ? 1450 : 2100;
      filter.connect(ctx.destination);

      const addVoice = (
        hz: number,
        gainPeak: number,
        decaySec: number,
        waveType: string = 'sine',
      ) => {
        const osc = ctx.createOscillator();
        const env = ctx.createGain();
        osc.type = waveType;
        osc.frequency.value = hz;
        env.gain.setValueAtTime(0.0001, t);
        env.gain.linearRampToValueAtTime(Math.max(0.0002, gainPeak), t + 0.016);
        env.gain.exponentialRampToValueAtTime(0.0001, t + decaySec);
        osc.connect(env);
        env.connect(filter);
        osc.start(t);
        osc.stop(t + decaySec + 0.03);
      };

      if (voice === 'bell') {
        addVoice(frequency, safeVolume * 0.34, 1.75, 'sine');
        addVoice(frequency * 2.756, safeVolume * 0.06, 1.05, 'sine');
      } else if (voice === 'harp') {
        addVoice(frequency, safeVolume * 0.3, 1.35, 'triangle');
        addVoice(frequency * 2, safeVolume * 0.07, 0.7, 'sine');
      } else {
        // Bamboo / warm marimba
        addVoice(frequency, safeVolume * 0.36, 1.15, 'sine');
        addVoice(frequency * 2, safeVolume * 0.09, 0.55, 'sine');
        addVoice(frequency * 3, safeVolume * 0.03, 0.32, 'sine');
      }
      return;
    } catch {
      // Fall through to native audio player fallback.
    }
  }

  const player = getNativeChimePlayer(barIndex);
  if (!player) return;
  try {
    player.volume = safeVolume;
    void Promise.resolve(player.seekTo(0)).then(() => {
      player.play();
    });
  } catch {
    // Ignore transient audio playback errors.
  }
}

export function unloadChimeSounds(): void {
  for (let i = 0; i < nativePlayers.length; i += 1) {
    nativePlayers[i]?.remove();
    nativePlayers[i] = null;
  }
}
