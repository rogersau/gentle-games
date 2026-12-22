import type { Settings } from '../types';

/**
 * One-tap Bedtime Calm preset: dims to the Dusk palette, stops decorative/ambient
 * motion, mutes sound, hides Mochi cheers, and ensures pressure-free play.
 */
export const BEDTIME_CALM_PRESET: Partial<Settings> = {
  colorMode: 'dark',
  movement: 'still',
  soundEnabled: false,
  pressureFreeMode: true,
  showMochiInGames: false,
};

/** Gentle daylight baseline when returning from Bedtime Calm. */
export const DAYTIME_CALM_PRESET: Partial<Settings> = {
  colorMode: 'light',
  movement: 'gentle',
};

export const isBedtimeCalmActive = (
  settings: Pick<
    Settings,
    'colorMode' | 'movement' | 'soundEnabled' | 'pressureFreeMode' | 'showMochiInGames'
  >,
): boolean =>
  settings.colorMode === 'dark' &&
  settings.movement === 'still' &&
  settings.soundEnabled === false &&
  settings.pressureFreeMode !== false &&
  settings.showMochiInGames === false;
