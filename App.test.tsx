import React from 'react';
import { render, waitFor } from '@testing-library/react-native';
import { AppContent } from './App';
import { useSettings } from './src/context/SettingsContext';
import type { Settings } from './src/types';
import { APP_ROUTES } from './src/types/navigation';
import { trackScreenView } from './src/utils/analytics';
import { reconcileObservability } from './src/utils/observabilityBootstrap';
import { initializeSounds, unloadSounds } from './src/utils/sounds';

const mockNavigationContainer = jest.fn();
const mockSyncSystemColorScheme = jest.fn();
const renderedScreenNames: string[] = [];

jest.mock('expo-splash-screen', () => ({
  preventAutoHideAsync: jest.fn(() => Promise.resolve()),
  hideAsync: jest.fn(() => Promise.resolve()),
}));

jest.mock('./src/i18n', () => ({}));

jest.mock('./src/context/SettingsContext', () => ({
  SettingsProvider: ({ children }: { children: React.ReactNode }) => children,
  useSettings: jest.fn(),
}));

jest.mock('./src/context/ParentTimerContext', () => ({
  ParentTimerProvider: ({ children }: { children: React.ReactNode }) => children,
}));

jest.mock('./src/ui/fonts', () => ({
  useFonts: jest.fn(() => ({ fontsLoaded: true, fontError: null })),
}));

jest.mock('./src/utils/theme', () => ({
  useReducedMotion: () => false,
  SystemColorSchemeProvider: ({ children }: { children: React.ReactNode }) => children,
  SystemMotionProvider: ({ children }: { children: React.ReactNode }) => children,
  useSystemColorScheme: jest.fn(() => 'light'),
  useSyncSystemColorScheme: () => mockSyncSystemColorScheme,
  useThemeColors: jest.fn(() => ({
    resolvedMode: 'light',
    isDark: false,
    colors: {
      background: '#ffffff',
      surface: '#f8f5ef',
      text: '#000000',
      textLight: '#666666',
      primary: '#4A90E2',
      action: '#B9C7AC',
      line: '#DAD2C4',
      clay: '#EDD9CC',
    },
  })),
}));

jest.mock('./src/utils/sounds', () => ({
  initializeSounds: jest.fn(),
  unloadSounds: jest.fn(),
}));

jest.mock('./src/utils/pwaBackGuard', () => ({
  installPwaBackNavigationGuard: jest.fn(() => jest.fn()),
}));

jest.mock('./src/utils/pwaInteractionGuards', () => ({
  installPwaInteractionGuards: jest.fn(() => jest.fn()),
}));

jest.mock('./src/utils/analytics', () => ({
  getPostHogClient: jest.fn(() => null),
  trackScreenView: jest.fn(),
}));

jest.mock('./src/utils/observabilityBootstrap', () => ({
  reconcileObservability: jest.fn(() => Promise.resolve()),
}));

jest.mock('posthog-react-native', () => ({
  PostHogProvider: ({ children }: { children: React.ReactNode }) => children,
}));

jest.mock('@react-navigation/native', () => {
  const actual = jest.requireActual('@react-navigation/native');
  return {
    DefaultTheme: actual.DefaultTheme,
    DarkTheme: actual.DarkTheme,
    NavigationContainer: (props: { children: React.ReactNode }) => {
      mockNavigationContainer(props);
      return props.children;
    },
  };
});

jest.mock('@react-navigation/stack', () => ({
  createStackNavigator: () => {
    return {
      Navigator: ({ children }: { children: React.ReactNode }) => children,
      Screen: ({ name, children }: { name: string; children: () => React.ReactNode }) => {
        renderedScreenNames.push(name);
        return children();
      },
    };
  },
}));

jest.mock('./src/components/GentleErrorBoundary', () => ({
  GentleErrorBoundary: ({ children }: { children: React.ReactNode }) => children,
}));

jest.mock('./src/screens/HomeScreen', () => ({
  HomeScreen: () => {
    const ReactNative = require('react-native');
    return <ReactNative.Text testID='app-shell'>Home</ReactNative.Text>;
  },
}));

jest.mock('./src/screens/GameScreen', () => ({
  GameScreen: () => {
    const ReactNative = require('react-native');
    return <ReactNative.Text>Game</ReactNative.Text>;
  },
}));

jest.mock('./src/screens/SettingsScreen', () => ({
  SettingsScreen: () => {
    const ReactNative = require('react-native');
    return <ReactNative.Text>Settings</ReactNative.Text>;
  },
}));

jest.mock('./src/screens/DrawingScreen', () => ({
  DrawingScreen: () => {
    const ReactNative = require('react-native');
    return <ReactNative.Text>Drawing</ReactNative.Text>;
  },
}));

jest.mock('./src/screens/ColoringScreen', () => ({
  ColoringScreen: () => {
    const ReactNative = require('react-native');
    return <ReactNative.Text>ColoringIn</ReactNative.Text>;
  },
}));

jest.mock('./src/screens/GlitterScreen', () => ({
  GlitterScreen: () => {
    const ReactNative = require('react-native');
    return <ReactNative.Text>Glitter</ReactNative.Text>;
  },
}));

jest.mock('./src/screens/BubbleScreen', () => ({
  BubbleScreen: () => {
    const ReactNative = require('react-native');
    return <ReactNative.Text>Bubble</ReactNative.Text>;
  },
}));

jest.mock('./src/screens/CategoryMatchScreen', () => ({
  CategoryMatchScreen: () => {
    const ReactNative = require('react-native');
    return <ReactNative.Text>CategoryMatch</ReactNative.Text>;
  },
}));

jest.mock('./src/screens/KeepyUppyScreen', () => ({
  KeepyUppyScreen: () => {
    const ReactNative = require('react-native');
    return <ReactNative.Text>KeepyUppy</ReactNative.Text>;
  },
}));

jest.mock('./src/screens/BreathingGardenScreen', () => ({
  BreathingGardenScreen: () => {
    const ReactNative = require('react-native');
    return <ReactNative.Text>BreathingGarden</ReactNative.Text>;
  },
}));

jest.mock('./src/screens/PatternTrainScreen', () => ({
  PatternTrainScreen: () => {
    const ReactNative = require('react-native');
    return <ReactNative.Text>PatternTrain</ReactNative.Text>;
  },
}));

jest.mock('./src/screens/NumberPicnicScreen', () => ({
  NumberPicnicScreen: () => {
    const ReactNative = require('react-native');
    return <ReactNative.Text>NumberPicnic</ReactNative.Text>;
  },
}));

jest.mock('./src/screens/DominoTrailScreen', () => ({
  DominoTrailScreen: () => {
    const ReactNative = require('react-native');
    return <ReactNative.Text>DominoTrail</ReactNative.Text>;
  },
}));

jest.mock('./src/screens/ZenSandScreen', () => ({
  ZenSandScreen: () => {
    const ReactNative = require('react-native');
    return <ReactNative.Text>ZenSand</ReactNative.Text>;
  },
}));

jest.mock('./src/screens/SoftChimesScreen', () => ({
  SoftChimesScreen: () => {
    const ReactNative = require('react-native');
    return <ReactNative.Text>SoftChimes</ReactNative.Text>;
  },
}));

jest.mock('./src/screens/ShapeTrayScreen', () => ({
  ShapeTrayScreen: () => {
    const ReactNative = require('react-native');
    return <ReactNative.Text>ShapeTray</ReactNative.Text>;
  },
}));

jest.mock('./src/screens/PaperWorldScreen', () => ({
  PaperWorldScreen: () => {
    const ReactNative = require('react-native');
    return <ReactNative.Text>PaperWorld</ReactNative.Text>;
  },
}));

jest.mock('./src/screens/GardenStreamScreen', () => ({
  GardenStreamScreen: () => {
    const ReactNative = require('react-native');
    return <ReactNative.Text>GardenStream</ReactNative.Text>;
  },
}));

jest.mock('./src/screens/QuietShadowsScreen', () => ({
  QuietShadowsScreen: () => {
    const ReactNative = require('react-native');
    return <ReactNative.Text>QuietShadows</ReactNative.Text>;
  },
}));

jest.mock('./src/screens/StarDotsScreen', () => ({
  StarDotsScreen: () => {
    const ReactNative = require('react-native');
    return <ReactNative.Text>StarDots</ReactNative.Text>;
  },
}));

jest.mock('./src/screens/LittleGardenScreen', () => ({
  LittleGardenScreen: () => {
    const ReactNative = require('react-native');
    return <ReactNative.Text>LittleGarden</ReactNative.Text>;
  },
}));

jest.mock('./src/screens/LittleToBigScreen', () => ({
  LittleToBigScreen: () => {
    const ReactNative = require('react-native');
    return <ReactNative.Text>LittleToBig</ReactNative.Text>;
  },
}));

const mockedUseSettings = jest.mocked(useSettings);
const mockedTrackScreenView = jest.mocked(trackScreenView);
const mockedReconcileObservability = jest.mocked(reconcileObservability);
type SettingsValue = ReturnType<typeof useSettings>;

const createSettingsValue = (overrides?: {
  settings?: Partial<Settings>;
  isLoading?: boolean;
}): SettingsValue => {
  const settings: Settings = {
    movement: 'lively',
    grownUpsHoldGate: true,
    soundEnabled: true,
    soundVolume: 0.5,
    difficulty: 'medium',
    theme: 'mixed',
    showCardPreview: true,
    keepyUppyEasyMode: true,
    colorMode: 'system',
    hiddenGames: [],
    parentTimerMinutes: 0,
    enableUnfinishedGames: true,
    language: 'en-US',

    telemetryEnabled: false,
    showMochiInGames: true,
    ...overrides?.settings,
  };

  return {
    settings,
    updateSettings: jest.fn(),
    updateGameSettings: jest.fn(),
    resetGameSettings: jest.fn(),
    resetAllSettings: jest.fn(),
    isLoading: overrides?.isLoading ?? false,
    isSaving: false,
    persistenceError: null,
  };
};

describe('AppContent observability bootstrap', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    renderedScreenNames.length = 0;
    mockedUseSettings.mockReturnValue(createSettingsValue());
  });

  it('does not reconcile observability until settings finish loading, then reconciles once when ready', async () => {
    let currentSettings = createSettingsValue({
      isLoading: true,
      settings: {
        telemetryEnabled: true,
      },
    });
    mockedUseSettings.mockImplementation(() => currentSettings);

    const { queryByTestId, rerender, getByTestId } = render(<AppContent />);

    expect(mockedReconcileObservability).not.toHaveBeenCalled();
    expect(queryByTestId('app-shell')).toBeNull();

    currentSettings = createSettingsValue({
      isLoading: false,
      settings: {
        telemetryEnabled: true,
      },
    });

    rerender(<AppContent />);

    await waitFor(() => {
      expect(mockedReconcileObservability).toHaveBeenCalledTimes(1);
      expect(mockedReconcileObservability).toHaveBeenCalledWith(true);
    });

    rerender(<AppContent />);

    expect(mockedReconcileObservability).toHaveBeenCalledTimes(1);
    expect(getByTestId('app-shell')).toBeTruthy();
  });

  it('logs a warning and keeps rendering when bootstrap fails', async () => {
    const warningSpy = jest.spyOn(console, 'warn').mockImplementation(() => {});
    mockedReconcileObservability.mockRejectedValueOnce(new Error('bootstrap failed'));

    const { getByTestId } = render(<AppContent />);

    await waitFor(() => {
      expect(warningSpy).toHaveBeenCalledWith(
        'Observability bootstrap failed. Continuing without analytics or crash reporting.',
        expect.any(Error),
      );
    });

    expect(getByTestId('app-shell')).toBeTruthy();
    warningSpy.mockRestore();
  });

  it('reconciles disabled startup first and then enabled telemetry after consent changes', async () => {
    let currentSettings = createSettingsValue({
      settings: {
        telemetryEnabled: false,
      },
    });
    mockedUseSettings.mockImplementation(() => currentSettings);

    const { rerender, getByTestId } = render(<AppContent />);

    await waitFor(() => {
      expect(mockedReconcileObservability).toHaveBeenNthCalledWith(1, false);
    });

    currentSettings = createSettingsValue({
      settings: {
        telemetryEnabled: true,
      },
    });

    rerender(<AppContent />);

    await waitFor(() => {
      expect(mockedReconcileObservability).toHaveBeenCalledTimes(2);
      expect(mockedReconcileObservability).toHaveBeenNthCalledWith(2, true);
    });

    expect(getByTestId('app-shell')).toBeTruthy();
  });

  it('anchors stack screens and route tracking to the shared app route contract', async () => {
    const { getByTestId, findByText } = render(<AppContent />);

    expect(getByTestId('app-shell')).toBeTruthy();
    expect(renderedScreenNames).toEqual(Object.values(APP_ROUTES));
    expect(await findByText('Settings')).toBeTruthy();
    expect(await findByText('DominoTrail')).toBeTruthy();
    expect(await findByText('ZenSand')).toBeTruthy();
    expect(await findByText('SoftChimes')).toBeTruthy();
    expect(await findByText('ShapeTray')).toBeTruthy();
    expect(await findByText('PaperWorld')).toBeTruthy();
    expect(await findByText('GardenStream')).toBeTruthy();
    expect(await findByText('QuietShadows')).toBeTruthy();
    expect(await findByText('StarDots')).toBeTruthy();
    expect(await findByText('LittleGarden')).toBeTruthy();
    expect(await findByText('LittleToBig')).toBeTruthy();

    const navigationContainerProps = mockNavigationContainer.mock.calls.at(-1)?.[0];
    expect(navigationContainerProps).toBeTruthy();

    navigationContainerProps?.onStateChange?.({
      index: 0,
      routes: [{ key: 'home', name: APP_ROUTES.Home }],
    });
    navigationContainerProps?.onStateChange?.({
      index: 0,
      routes: [{ key: 'unknown', name: 'SurpriseRoute' }],
    });
    navigationContainerProps?.onStateChange?.({
      index: 0,
      routes: [{ key: 'settings', name: APP_ROUTES.Settings }],
    });

    expect(mockedTrackScreenView).toHaveBeenCalledTimes(2);
    expect(mockedTrackScreenView).toHaveBeenNthCalledWith(1, APP_ROUTES.Home);
    expect(mockedTrackScreenView).toHaveBeenNthCalledWith(2, APP_ROUTES.Settings);
    expect(mockSyncSystemColorScheme).toHaveBeenCalledTimes(3);
  });

  it('passes a matching dark navigation theme when Dusk is active', async () => {
    const { useThemeColors } = require('./src/utils/theme') as {
      useThemeColors: jest.Mock;
    };
    useThemeColors.mockReturnValueOnce({
      resolvedMode: 'dark',
      isDark: true,
      colors: {
        background: '#1F2328',
        surface: '#2A2F35',
        text: '#E4DFD6',
        textLight: '#A8A39A',
        primary: '#93A684',
        action: '#93A684',
        line: '#3A4048',
        clay: '#47362D',
      },
    });

    const screen = render(<AppContent />);
    expect(await screen.findByText('Settings')).toBeTruthy();

    const navProps = mockNavigationContainer.mock.calls.at(-1)?.[0];
    expect(navProps?.theme?.dark).toBe(true);
    expect(navProps?.theme?.colors?.background).toBe('#1F2328');
    expect(navProps?.theme?.colors?.card).toBe('#2A2F35');
  });

  it('syncs web theme-color, document background, and colorScheme with active palette', async () => {
    const { Platform } = require('react-native') as typeof import('react-native');
    const originalOS = Platform.OS;
    const originalDocument = (globalThis as Record<string, unknown>).document;
    const { useThemeColors } = require('./src/utils/theme') as { useThemeColors: jest.Mock };
    const metaTag = { setAttribute: jest.fn() };
    const doc = {
      querySelector: jest.fn(() => metaTag),
      documentElement: { style: { backgroundColor: '', colorScheme: '' } },
      body: { style: { backgroundColor: '' } },
    };
    (globalThis as Record<string, unknown>).document = doc;
    Object.defineProperty(Platform, 'OS', { value: 'web', configurable: true });
    useThemeColors.mockReturnValueOnce({
      resolvedMode: 'dark',
      isDark: true,
      colors: {
        background: '#1F2328',
        surface: '#2A2F35',
        text: '#E4DFD6',
        textLight: '#A8A39A',
        primary: '#93A684',
        action: '#93A684',
        line: '#3A4048',
        clay: '#47362D',
      },
    });

    try {
      const screen = render(<AppContent />);
      expect(await screen.findByText('Settings')).toBeTruthy();
      expect(metaTag.setAttribute).toHaveBeenCalledWith('content', '#1F2328');
      expect(doc.documentElement.style.backgroundColor).toBe('#1F2328');
      expect(doc.documentElement.style.colorScheme).toBe('dark');
      expect(doc.body.style.backgroundColor).toBe('#1F2328');
    } finally {
      Object.defineProperty(Platform, 'OS', { value: originalOS, configurable: true });
      (globalThis as Record<string, unknown>).document = originalDocument;
    }
  });

  it('waits for hydration and enabled sound before loading players, then unloads on mute', async () => {
    let currentSettings = createSettingsValue({
      isLoading: true,
      settings: { soundEnabled: true },
    });
    mockedUseSettings.mockImplementation(() => currentSettings);
    const screen = render(<AppContent />);
    expect(initializeSounds).not.toHaveBeenCalled();
    currentSettings = createSettingsValue({ settings: { soundEnabled: false } });
    screen.rerender(<AppContent />);
    expect(initializeSounds).not.toHaveBeenCalled();
    currentSettings = createSettingsValue({ settings: { soundEnabled: true } });
    screen.rerender(<AppContent />);
    expect(initializeSounds).toHaveBeenCalledTimes(1);
    currentSettings = createSettingsValue({ settings: { soundEnabled: false } });
    screen.rerender(<AppContent />);
    expect(unloadSounds).toHaveBeenCalledTimes(1);
    expect(await screen.findByText('Settings')).toBeTruthy();
  });
});
