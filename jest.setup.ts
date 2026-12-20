import type React from 'react';

jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(() => Promise.resolve(null)),
  setItem: jest.fn(() => Promise.resolve()),
  removeItem: jest.fn(() => Promise.resolve()),
  clear: jest.fn(() => Promise.resolve()),
  getAllKeys: jest.fn(() => Promise.resolve([])),
  multiGet: jest.fn(() => Promise.resolve([])),
  multiSet: jest.fn(() => Promise.resolve()),
  multiRemove: jest.fn(() => Promise.resolve()),
}));

const originalConsoleInfo = console.info;
console.info = (...args: Parameters<typeof console.info>) => {
  if (
    typeof args[0] === 'string' &&
    args[0].includes('i18next is maintained with support from Locize')
  ) {
    return;
  }
  originalConsoleInfo(...args);
};

// Suppress expected warnings during tests
const originalConsoleWarn = console.warn;
console.warn = (...args: Parameters<typeof console.warn>) => {
  // Suppress DrawingScreen error messages during intentional error testing
  if (
    typeof args[0] === 'string' &&
    (args[0].includes('Error loading saved drawing:') ||
      args[0].includes('Error saving drawing:') ||
      args[0].includes('Error clearing saved drawing:') ||
      args[0].includes('Error auto-saving drawing:'))
  ) {
    return;
  }
  originalConsoleWarn(...args);
};

jest.mock('./src/context/SettingsContext', () => {
  const actual = jest.requireActual('./src/context/SettingsContext');
  return {
    ...actual,
    useSettings: () => ({
      settings: {
        difficulty: 'medium',
        theme: 'animals',
        soundEnabled: true,
        soundVolume: 0.7,
        movement: 'lively',
        grownUpsHoldGate: true,
        colorMode: 'light' as const,
        showCardPreview: false,
        keepyUppyEasyMode: true,
        hiddenGames: [],
        parentTimerMinutes: 0,
        language: 'en-AU',
        telemetryEnabled: false,
      },
      updateSettings: jest.fn(),
      updateGameSettings: jest.fn(),
      resetGameSettings: jest.fn(),
      resetAllSettings: jest.fn(),
    }),
  };
});

// Mock react-i18next directly against the canonical en-AU locale
jest.mock('react-i18next', () => {
  const enAU = require('./src/i18n/locales/en-AU.json') as Record<string, unknown>;

  const resolvePath = (path: string): unknown =>
    path
      .split('.')
      .reduce<unknown>(
        (value, part) =>
          value && typeof value === 'object' ? (value as Record<string, unknown>)[part] : undefined,
        enAU,
      );

  const t = (key: string, options?: Record<string, unknown>): unknown => {
    const pluralKey =
      options && typeof options.count === 'number'
        ? `${key}_${options.count === 1 ? 'one' : 'other'}`
        : undefined;
    const raw =
      pluralKey !== undefined ? (resolvePath(pluralKey) ?? resolvePath(key)) : resolvePath(key);

    if (options?.returnObjects && raw !== undefined && typeof raw === 'object') {
      return raw;
    }

    if (typeof raw !== 'string') {
      return typeof options?.defaultValue === 'string' ? options.defaultValue : key;
    }

    if (options && typeof options === 'object') {
      return raw.replace(/\{\{\s*([^}\s]+)\s*\}\}/g, (match, name: string) =>
        Object.prototype.hasOwnProperty.call(options, name) ? String(options[name]) : match,
      );
    }

    return raw;
  };

  return {
    useTranslation: () => ({
      t,
      i18n: {
        changeLanguage: jest.fn(),
        language: 'en-AU',
      },
    }),
    I18nextProvider: ({ children }: { children: React.ReactNode }) => children,
    initReactI18next: {
      type: '3rdParty',
      init: jest.fn(),
    },
  };
});

jest.mock('posthog-react-native', () => {
  const mockPostHog = {
    capture: jest.fn(),
    screen: jest.fn(),
    identify: jest.fn(),
    reset: jest.fn(),
    flush: jest.fn(() => Promise.resolve()),
    optIn: jest.fn(),
    optOut: jest.fn(),
  };
  return {
    __esModule: true,
    default: jest.fn(() => mockPostHog),
    PostHogProvider: ({ children }: { children: React.ReactNode }) => children,
    usePostHog: () => mockPostHog,
  };
});

// Mock sounds
jest.mock('./src/utils/sounds', () => ({
  playMatchSound: jest.fn(() => Promise.resolve()),
  playFlipSound: jest.fn(() => Promise.resolve()),
  playCompleteSound: jest.fn(() => Promise.resolve()),
}));

// Animation mocks for GlitterGlobe
let mockRafId = 0;
(global as unknown as Record<string, unknown>).requestAnimationFrame = jest.fn(
  (callback: (time: number) => void) => {
    mockRafId += 1;
    return setTimeout(() => callback(mockRafId * 16), 16);
  },
);

(global as unknown as Record<string, unknown>).cancelAnimationFrame = jest.fn((id: number) => {
  clearTimeout(id);
});

// Mock performance.now()
let mockPerformanceNow = 0;
Object.defineProperty(global, 'performance', {
  value: {
    now: jest.fn(() => {
      mockPerformanceNow += 16;
      return mockPerformanceNow;
    }),
  },
});

// Mock expo-sensors Accelerometer
jest.mock('expo-sensors', () => ({
  Accelerometer: {
    isAvailableAsync: jest.fn(() => Promise.resolve(true)),
    setUpdateInterval: jest.fn(),
    addListener: jest.fn(() => ({
      remove: jest.fn(),
    })),
  },
}));

// Note: ui/animations module is not mocked globally to allow tests to use real implementation
// Individual tests can mock specific hooks as needed

// Mock expo-constants
jest.mock('expo-constants', () => ({
  expoConfig: {
    extra: {
      sentryDsn: 'https://test-dsn.sentry.io/12345',
      sentryDebug: false,
    },
  },
}));

// Mock @sentry/react-native
jest.mock('@sentry/react-native', () => ({
  init: jest.fn(),
  captureException: jest.fn(),
  captureMessage: jest.fn(),
  setContext: jest.fn(),
  addBreadcrumb: jest.fn(),
  setUser: jest.fn(),
  flush: jest.fn(() => Promise.resolve(true)),
}));

// Mock expo-audio
jest.mock('expo-audio', () => ({
  setAudioModeAsync: jest.fn(() => Promise.resolve()),
  createAudioPlayer: jest.fn((source) => ({
    source,
    volume: 0.5,
    loop: false,
    play: jest.fn(),
    pause: jest.fn(),
    remove: jest.fn(),
    seekTo: jest.fn(() => Promise.resolve()),
  })),
}));

// Mock @expo-google-fonts/lexend/useFonts
jest.mock('@expo-google-fonts/lexend/useFonts', () => ({
  useFonts: jest.fn(() => [true, null]),
}));
