import type { SoftChimesScale } from '../games/settings';
import type { PebbleTint } from '../types';

export interface ChimeBar {
  id: string;
  index: number;
  note: string;
  frequency: number;
  tint: PebbleTint;
  heightRatio: number;
}

const CHIME_TINTS: readonly PebbleTint[] = ['clay', 'honey', 'moss', 'sea', 'dusk', 'rose'];
const CHIME_HEIGHT_RATIOS: readonly number[] = [1.0, 0.92, 0.84, 0.76, 0.68, 0.6];

const SCALE_DEFINITIONS: Record<SoftChimesScale, readonly { note: string; frequency: number }[]> = {
  // C major pentatonic (warm, open daylight mood)
  morning: [
    { note: 'C', frequency: 261.63 },
    { note: 'D', frequency: 293.66 },
    { note: 'E', frequency: 329.63 },
    { note: 'G', frequency: 392.0 },
    { note: 'A', frequency: 440.0 },
    { note: 'C′', frequency: 523.25 },
  ],
  // A minor pentatonic (cozy, mellow evening mood)
  evening: [
    { note: 'A', frequency: 220.0 },
    { note: 'C', frequency: 261.63 },
    { note: 'D', frequency: 293.66 },
    { note: 'E', frequency: 329.63 },
    { note: 'G', frequency: 392.0 },
    { note: 'A′', frequency: 440.0 },
  ],
  // F major pentatonic (deep, grounding meadow mood)
  meadow: [
    { note: 'F', frequency: 174.61 },
    { note: 'G', frequency: 196.0 },
    { note: 'A', frequency: 220.0 },
    { note: 'C', frequency: 261.63 },
    { note: 'D', frequency: 293.66 },
    { note: 'F′', frequency: 349.23 },
  ],
};

export const CHIME_SCALES: readonly SoftChimesScale[] = ['morning', 'evening', 'meadow'];

export const getChimesForScale = (scale: SoftChimesScale): readonly ChimeBar[] => {
  const notes = SCALE_DEFINITIONS[scale] ?? SCALE_DEFINITIONS.morning;
  return notes.map((entry, index) => ({
    id: `chime-${index}`,
    index,
    note: entry.note,
    frequency: entry.frequency,
    tint: CHIME_TINTS[index % CHIME_TINTS.length],
    heightRatio: CHIME_HEIGHT_RATIOS[index % CHIME_HEIGHT_RATIOS.length],
  }));
};

/**
 * Maps a horizontal touch position across the chime rack to a chime bar index.
 */
export const getChimeIndexAtX = (
  x: number,
  rackWidth: number,
  chimeCount: number,
): number | null => {
  if (!Number.isFinite(x) || rackWidth <= 0 || chimeCount <= 0) return null;
  if (x < 0 || x > rackWidth) return null;
  const idx = Math.floor((x / rackWidth) * chimeCount);
  return Math.max(0, Math.min(chimeCount - 1, idx));
};

const BREEZE_PHRASES: readonly (readonly number[])[] = [
  [0, 2, 3, 5, 4, 2],
  [2, 3, 4, 2, 1, 0],
  [0, 1, 3, 4, 3, 2],
  [5, 4, 3, 2, 1, 0],
];

/**
 * Generates a calm, melodic 6-note pentatonic breeze sequence without harsh leaps.
 */
export const generateGentleBreezeSequence = (
  chimeCount = 6,
  rng: () => number = Math.random,
): number[] => {
  const raw = rng();
  const safe = Number.isFinite(raw) ? Math.min(0.999999, Math.max(0, raw)) : 0;
  const phrase = BREEZE_PHRASES[Math.floor(safe * BREEZE_PHRASES.length)];
  return phrase.map((idx) => Math.max(0, Math.min(chimeCount - 1, idx)));
};
