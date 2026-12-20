import React from 'react';
import { act, render, renderHook } from '@testing-library/react-native';
import { AppState, Platform, Text, useColorScheme } from 'react-native';
import { DUSK_COLORS, OAT_COLORS, SEAGLASS_COLORS, STONE_COLORS } from '../types';
import {
  getThemeColors,
  resolveThemeMode,
  SystemColorSchemeProvider,
  useSyncSystemColorScheme,
  useThemeColors,
} from './theme';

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

  it('falls back cleanly for missing system scheme or mode', () => {
    expect(resolveThemeMode('system', null)).toBe('light');
    expect(resolveThemeMode(undefined, 'dark')).toBe('dark');
    expect(resolveThemeMode(undefined, undefined)).toBe('light');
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

  describe('SystemColorSchemeProvider on web', () => {
    const originalOS = Platform.OS;
    const originalWindow = (globalThis as Record<string, unknown>).window;
    const originalDocument = (globalThis as Record<string, unknown>).document;

    afterEach(() => {
      Object.defineProperty(Platform, 'OS', { value: originalOS, configurable: true });
      (globalThis as Record<string, unknown>).window = originalWindow;
      (globalThis as Record<string, unknown>).document = originalDocument;
      jest.restoreAllMocks();
    });

    const installWebDomMock = (initialDark: boolean) => {
      let matches = initialDark;
      const mediaListeners = new Set<() => void>();
      const windowListeners = new Map<string, Set<() => void>>();
      const documentListeners = new Map<string, Set<() => void>>();
      let visibilityState = 'visible';

      const mql = {
        get matches() {
          return matches;
        },
        addEventListener: jest.fn((event: string, cb: () => void) => {
          if (event === 'change') mediaListeners.add(cb);
        }),
        removeEventListener: jest.fn((event: string, cb: () => void) => {
          if (event === 'change') mediaListeners.delete(cb);
        }),
      };

      const addTo = (map: Map<string, Set<() => void>>, event: string, cb: () => void) => {
        const set = map.get(event) ?? new Set();
        set.add(cb);
        map.set(event, set);
      };
      const removeFrom = (map: Map<string, Set<() => void>>, event: string, cb: () => void) => {
        map.get(event)?.delete(cb);
      };

      (globalThis as Record<string, unknown>).window = {
        matchMedia: jest.fn(() => mql),
        addEventListener: jest.fn((event: string, cb: () => void) =>
          addTo(windowListeners, event, cb),
        ),
        removeEventListener: jest.fn((event: string, cb: () => void) =>
          removeFrom(windowListeners, event, cb),
        ),
      };

      (globalThis as Record<string, unknown>).document = {
        get visibilityState() {
          return visibilityState;
        },
        addEventListener: jest.fn((event: string, cb: () => void) =>
          addTo(documentListeners, event, cb),
        ),
        removeEventListener: jest.fn((event: string, cb: () => void) =>
          removeFrom(documentListeners, event, cb),
        ),
      };

      Object.defineProperty(Platform, 'OS', { value: 'web', configurable: true });

      return {
        setDark(next: boolean) {
          matches = next;
        },
        emitMediaChange(next: boolean) {
          matches = next;
          mediaListeners.forEach((cb) => cb());
        },
        emitVisibility(next: 'visible' | 'hidden') {
          visibilityState = next;
          documentListeners.get('visibilitychange')?.forEach((cb) => cb());
        },
        emitWindowEvent(event: 'focus' | 'pageshow') {
          windowListeners.get(event)?.forEach((cb) => cb());
        },
        mql,
      };
    };

    it('re-syncs already-mounted screens on visibilitychange even if matchMedia change was missed', () => {
      const env = installWebDomMock(false);

      const Probe = ({ id }: { id: string }) => {
        const { colors, isDark } = useThemeColors();
        return React.createElement(Text, { testID: id }, `${isDark}:${colors.background}`);
      };

      const screen = render(
        React.createElement(
          SystemColorSchemeProvider,
          null,
          React.createElement(Probe, { id: 'home-probe' }),
        ),
      );

      expect(screen.getByTestId('home-probe').props.children).toBe(
        `false:${OAT_COLORS.background}`,
      );

      // Device switches to dark mode while backgrounded (no matchMedia change event fired).
      env.setDark(true);
      act(() => {
        env.emitVisibility('visible');
      });

      expect(screen.getByTestId('home-probe').props.children).toBe(
        `true:${DUSK_COLORS.background}`,
      );
    });

    it('keeps an already-mounted Home screen in sync with newly mounted screens on focus/AppState/sync', () => {
      const env = installWebDomMock(false);
      let appStateListener: ((state: string) => void) | undefined;
      jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, listener) => {
        appStateListener = listener as (state: string) => void;
        return { remove: jest.fn() };
      });

      let triggerSync: (() => void) | undefined;
      const HomeProbe = () => {
        const { colors } = useThemeColors();
        triggerSync = useSyncSystemColorScheme();
        return React.createElement(Text, { testID: 'home-bg' }, colors.background);
      };
      const GameProbe = () => {
        const { colors } = useThemeColors();
        return React.createElement(Text, { testID: 'game-bg' }, colors.background);
      };

      const screen = render(
        React.createElement(SystemColorSchemeProvider, null, React.createElement(HomeProbe)),
      );

      expect(screen.getByTestId('home-bg').props.children).toBe(OAT_COLORS.background);

      // Dark mode flips silently; navigating to a game triggers manual sync.
      env.setDark(true);
      act(() => {
        triggerSync?.();
      });
      screen.rerender(
        React.createElement(
          SystemColorSchemeProvider,
          null,
          React.createElement(HomeProbe),
          React.createElement(GameProbe),
        ),
      );

      expect(screen.getByTestId('home-bg').props.children).toBe(DUSK_COLORS.background);
      expect(screen.getByTestId('game-bg').props.children).toBe(DUSK_COLORS.background);

      // Switching back to light mode caught on AppState active resume.
      env.setDark(false);
      act(() => {
        appStateListener?.('active');
      });
      expect(screen.getByTestId('home-bg').props.children).toBe(OAT_COLORS.background);

      // Switching back to dark caught on pageshow / matchMedia change.
      env.setDark(true);
      act(() => {
        env.emitWindowEvent('pageshow');
      });
      expect(screen.getByTestId('home-bg').props.children).toBe(DUSK_COLORS.background);

      act(() => {
        env.emitMediaChange(false);
      });
      expect(screen.getByTestId('home-bg').props.children).toBe(OAT_COLORS.background);
    });
  });
});
