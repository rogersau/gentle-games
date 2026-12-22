import { BEDTIME_CALM_PRESET, DAYTIME_CALM_PRESET, isBedtimeCalmActive } from './bedtimeCalm';
import { defaultSettings } from '../context/SettingsContext';

describe('bedtimeCalm', () => {
  it('detects when Bedtime Calm is active versus default settings', () => {
    expect(isBedtimeCalmActive(defaultSettings)).toBe(false);

    const bedtime = { ...defaultSettings, ...BEDTIME_CALM_PRESET };
    expect(isBedtimeCalmActive(bedtime)).toBe(true);
    expect(bedtime.colorMode).toBe('dark');
    expect(bedtime.movement).toBe('still');
    expect(bedtime.soundEnabled).toBe(false);
    expect(bedtime.pressureFreeMode).toBe(true);
    expect(bedtime.showMochiInGames).toBe(false);
  });

  it('reports inactive if any Bedtime Calm comfort setting changes', () => {
    const base = { ...defaultSettings, ...BEDTIME_CALM_PRESET };
    expect(isBedtimeCalmActive({ ...base, colorMode: 'light' })).toBe(false);
    expect(isBedtimeCalmActive({ ...base, movement: 'gentle' })).toBe(false);
    expect(isBedtimeCalmActive({ ...base, soundEnabled: true })).toBe(false);
    expect(isBedtimeCalmActive({ ...base, pressureFreeMode: false })).toBe(false);
    expect(isBedtimeCalmActive({ ...base, showMochiInGames: true })).toBe(false);
  });

  it('returns to Oat daylight and gentle movement with daytime preset', () => {
    const restored = { ...defaultSettings, ...BEDTIME_CALM_PRESET, ...DAYTIME_CALM_PRESET };
    expect(restored.colorMode).toBe('light');
    expect(restored.movement).toBe('gentle');
    expect(isBedtimeCalmActive(restored)).toBe(false);
  });
});
