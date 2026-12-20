import { renderHook } from '@testing-library/react-native';
import { useColorScheme } from 'react-native';
import {
  DARK_PASTEL_COLORS,
  DUSK_COLORS,
  OAT_COLORS,
  PASTEL_COLORS,
  SEAGLASS_COLORS,
  STONE_COLORS,
} from '../types';
import { getThemeColors, resolveThemeMode, useThemeColors } from './theme';

let mockColorMode = 'system';

jest.mock('../context/SettingsContext', () => ({
  useSettings: () => ({
    settings: {
      colorMode: mockColorMode,
    },
  }),
}));

jest.mock('react-native/Libraries/Utilities/useColorScheme', () => ({
  __esModule: true,
  default: jest.fn(() => 'light'),
}));

const mockUseColorScheme = useColorScheme as jest.MockedFunction<typeof useColorScheme>;

describe('theme utilities', () => {
  beforeEach(() => {
    mockColorMode = 'system';
    mockUseColorScheme.mockReturnValue('light');
  });

  it('resolves explicit color mode overrides', () => {
    expect(resolveThemeMode('light', 'dark')).toBe('light');
    expect(resolveThemeMode('dark', 'light')).toBe('dark');
    expect(resolveThemeMode('seaglass', 'dark')).toBe('seaglass');
    expect(resolveThemeMode('stone', 'dark')).toBe('stone');
  });

  it('resolves system mode from color scheme', () => {
    expect(resolveThemeMode('system', 'dark')).toBe('dark');
    expect(resolveThemeMode('system', 'light')).toBe('light');
    expect(resolveThemeMode('system', null)).toBe('light');
    expect(resolveThemeMode(undefined, 'dark')).toBe('dark');
    expect(resolveThemeMode(undefined, undefined)).toBe('light');
  });

  it('maps every resolved mode onto its Pebble & Paper palette', () => {
    expect(getThemeColors('light')).toBe(OAT_COLORS);
    expect(getThemeColors('dark')).toBe(DUSK_COLORS);
    expect(getThemeColors('seaglass')).toBe(SEAGLASS_COLORS);
    expect(getThemeColors('stone')).toBe(STONE_COLORS);
  });

  it('keeps the legacy palette names as aliases', () => {
    expect(PASTEL_COLORS).toBe(OAT_COLORS);
    expect(DARK_PASTEL_COLORS).toBe(DUSK_COLORS);
  });

  it('returns four distinct palettes with a gameplay surface color', () => {
    const palettes = [OAT_COLORS, DUSK_COLORS, SEAGLASS_COLORS, STONE_COLORS];
    palettes.forEach((palette) => expect(palette.surfaceGame).toBeTruthy());
    expect(new Set(palettes.map((palette) => palette.background)).size).toBe(4);
    expect(getThemeColors('dark').surfaceGame).not.toBe(getThemeColors('light').surfaceGame);
  });

  it('never uses pure white or pure black in any palette', () => {
    [OAT_COLORS, DUSK_COLORS, SEAGLASS_COLORS, STONE_COLORS].forEach((palette) => {
      Object.values(palette).forEach((value) => {
        expect(['#FFFFFF', '#FFF', '#000000', '#000']).not.toContain(value.toUpperCase());
      });
    });
  });

  it('gives every palette the same set of tokens', () => {
    const keys = Object.keys(OAT_COLORS).sort();
    [DUSK_COLORS, SEAGLASS_COLORS, STONE_COLORS].forEach((palette) => {
      expect(Object.keys(palette).sort()).toEqual(keys);
    });
  });

  describe('useThemeColors', () => {
    it.each([
      ['light', 'dark', 'light', OAT_COLORS, false],
      ['dark', 'light', 'dark', DUSK_COLORS, true],
      ['seaglass', 'dark', 'seaglass', SEAGLASS_COLORS, false],
      ['stone', 'dark', 'stone', STONE_COLORS, false],
      ['system', 'dark', 'dark', DUSK_COLORS, true],
      ['system', 'light', 'light', OAT_COLORS, false],
    ] as const)(
      'with colorMode %s and system scheme %s resolves %s',
      (colorMode, scheme, resolvedMode, colors, isDark) => {
        mockColorMode = colorMode;
        mockUseColorScheme.mockReturnValue(scheme);

        const { result } = renderHook(() => useThemeColors());

        expect(result.current.resolvedMode).toBe(resolvedMode);
        expect(result.current.colors).toBe(colors);
        expect(result.current.isDark).toBe(isDark);
        expect(result.current.colorMode).toBe(colorMode);
      },
    );
  });
});
