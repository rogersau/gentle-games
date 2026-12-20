import { DUSK_COLORS, OAT_COLORS, SEAGLASS_COLORS, STONE_COLORS, ThemeColors } from '../types';
import { ON_ACCENT_TEXT, SWITCH_ON_THUMB, SWITCH_ON_TRACK } from './tokens';

const luminance = (hex: string) => {
  const channels = hex
    .slice(1)
    .match(/../g)!
    .map((channel) => {
      const value = parseInt(channel, 16) / 255;
      return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
    });
  return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
};

const contrast = (foreground: string, background: string) => {
  const values = [luminance(foreground), luminance(background)].sort((a, b) => b - a);
  return (values[0] + 0.05) / (values[1] + 0.05);
};

const TEXT_PAIRS = [
  // Botanical tints with their paired inks
  ['mossInk', 'moss'],
  ['seaInk', 'sea'],
  ['duskInk', 'dusk'],
  ['clayInk', 'clay'],
  ['honeyInk', 'honey'],
  ['roseInk', 'rose'],
  ['actionInk', 'action'],
  // Legacy accent aliases
  ['skyInk', 'sky'],
  ['lavenderInk', 'lavender'],
  ['sageInk', 'sage'],
  ['peachInk', 'peach'],
  // Ink on paper layers
  ['text', 'background'],
  ['text', 'surface'],
  ['text', 'surfaceElevated'],
  ['text', 'sunken'],
  ['text', 'cardFront'],
  ['text', 'cardBack'],
  ['text', 'matched'],
  ['textLight', 'background'],
  ['textLight', 'surface'],
  ['textLight', 'surfaceGame'],
  ['textLight', 'sunken'],
  ['text', 'rose'],
  ['text', 'butter'],
] as const satisfies readonly (readonly [keyof ThemeColors, keyof ThemeColors])[];

const CONTROL_PAIRS = [
  ['outline', 'background'],
  ['outline', 'surface'],
  ['outline', 'sunken'],
  ['skyInk', 'surface'],
  ['skyInk', 'sky'],
  ['mossInk', 'matched'],
  ['mossInk', 'surface'],
  ['focus', 'background'],
  ['focus', 'surface'],
] as const satisfies readonly (readonly [keyof ThemeColors, keyof ThemeColors])[];

describe.each([
  ['oat', OAT_COLORS],
  ['dusk', DUSK_COLORS],
  ['seaglass', SEAGLASS_COLORS],
  ['stone', STONE_COLORS],
] as const)('%s palette readability', (_name, colors) => {
  it.each(TEXT_PAIRS)('gives %s text on %s at least 4.5:1 contrast', (ink, fill) => {
    expect(contrast(colors[ink], colors[fill])).toBeGreaterThanOrEqual(4.5);
  });

  it.each(CONTROL_PAIRS)('keeps %s perceivable on %s at least 3:1', (stroke, fill) => {
    expect(contrast(colors[stroke], colors[fill])).toBeGreaterThanOrEqual(3);
  });

  it('keeps the primary action pill label readable', () => {
    expect(contrast(colors.actionInk, colors.action)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(ON_ACCENT_TEXT, colors.primary)).toBeGreaterThanOrEqual(4.5);
  });

  it('never uses pure white or pure black', () => {
    Object.values(colors).forEach((value) => {
      expect(['#FFFFFF', '#FFF', '#000000', '#000']).not.toContain(value.toUpperCase());
    });
  });
});

describe('switch tokens', () => {
  it('keeps the switch thumb perceivable on its track', () => {
    expect(contrast(SWITCH_ON_THUMB, SWITCH_ON_TRACK)).toBeGreaterThanOrEqual(3);
  });

  it('uses a warm matte thumb rather than pure white', () => {
    expect(SWITCH_ON_THUMB.toUpperCase()).not.toBe('#FFFFFF');
  });
});
