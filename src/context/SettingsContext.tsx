import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useRef,
  useCallback,
  useReducer,
} from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ColorMode, Settings } from '../types';
import { SupportedLanguage, DEFAULT_LANGUAGE } from '../types/i18n';
import { changeLanguage } from '../i18n';
import { GameId, isGameId } from '../games/registry';
import {
  DEFAULT_GAME_SETTINGS,
  GameSettingsMap,
  SETTINGS_VERSION,
  maxQuantityToStage,
  sanitizeGameSettings,
} from '../games/settings';

interface SettingsContextType {
  settings: Settings;
  updateSettings: (newSettings: Partial<Settings>) => Promise<void>;
  updateGameSettings: <K extends GameId>(
    gameId: K,
    newSettings: Partial<GameSettingsMap[K]>,
  ) => Promise<void>;
  resetGameSettings: (gameId: GameId) => Promise<void>;
  resetAllSettings: () => Promise<void>;
  isLoading: boolean;
  isSaving: boolean;
  persistenceError: string | null;
}

export const defaultSettings: Settings = {
  settingsVersion: SETTINGS_VERSION,
  movement: 'gentle',
  grownUpsHoldGate: true,
  autoAdvance: true,
  soundEnabled: false,
  soundVolume: 0.5,
  difficulty: 'easy',
  theme: 'mixed',
  showCardPreview: true,
  keepyUppyEasyMode: true,
  colorMode: 'system',
  hiddenGames: [],
  parentTimerMinutes: 0,
  enableUnfinishedGames: false,
  language: DEFAULT_LANGUAGE,
  telemetryEnabled: false,
  showMochiInGames: false,
  pressureFreeMode: true,
  gameSettings: DEFAULT_GAME_SETTINGS,
};

const toBoolean = (value: unknown, fallback: boolean): boolean => {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'string') {
    const normalized = value.trim().toLowerCase();
    if (normalized === 'true') return true;
    if (normalized === 'false') return false;
  }
  return fallback;
};

const toVolume = (value: unknown, fallback: number): number => {
  if (typeof value !== 'number' || Number.isNaN(value)) return fallback;
  if (value < 0) return 0;
  if (value > 1) return 1;
  return value;
};

const toDifficulty = (value: unknown, fallback: Settings['difficulty']): Settings['difficulty'] => {
  if (value === 'easy' || value === 'medium' || value === 'hard') return value;
  return fallback;
};

const toTheme = (value: unknown, fallback: Settings['theme']): Settings['theme'] => {
  if (value === 'animals' || value === 'shapes' || value === 'mixed') return value;
  return fallback;
};

const toColorMode = (value: unknown, fallback: ColorMode): ColorMode => {
  if (
    value === 'light' ||
    value === 'dark' ||
    value === 'seaglass' ||
    value === 'stone' ||
    value === 'system'
  ) {
    return value;
  }
  // Defensive aliases for the Pebble & Paper palette names.
  if (value === 'oat') return 'light';
  if (value === 'dusk') return 'dark';
  return fallback;
};

const toHiddenGames = (value: unknown): GameId[] => {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is GameId => typeof item === 'string' && isGameId(item));
};

const toParentTimerMinutes = (value: unknown): number => {
  if (typeof value !== 'number' || Number.isNaN(value)) return 0;
  if (value < 0) return 0;
  return Math.floor(value);
};

const toLanguage = (value: unknown): SupportedLanguage => {
  if (value === 'en-AU' || value === 'en-US') return value;
  return DEFAULT_LANGUAGE;
};

const sanitizeSettings = (candidate: unknown): Settings => {
  if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) {
    return defaultSettings;
  }

  const parsed = candidate as Record<string, unknown>;
  // Pressure-free play was introduced in v4. Do not reapply that migration to v4 profiles.
  const isLegacy = typeof parsed.settingsVersion !== 'number' || parsed.settingsVersion < 4;
  // An explicit legacy opt-out stays Still, even though Gentle is the new default.
  const movement =
    parsed.movement === 'still' || parsed.movement === 'gentle' || parsed.movement === 'lively'
      ? parsed.movement
      : toBoolean(parsed.reducedMotionEnabled, false) || !toBoolean(parsed.animationsEnabled, true)
        ? 'still'
        : toBoolean(parsed.animationsEnabled, false)
          ? 'lively'
          : defaultSettings.movement;

  return {
    settingsVersion: SETTINGS_VERSION,
    movement,
    grownUpsHoldGate: toBoolean(parsed.grownUpsHoldGate, defaultSettings.grownUpsHoldGate),
    autoAdvance: toBoolean(parsed.autoAdvance, defaultSettings.autoAdvance ?? true),
    soundEnabled: toBoolean(parsed.soundEnabled, defaultSettings.soundEnabled),
    soundVolume: toVolume(parsed.soundVolume, defaultSettings.soundVolume),
    difficulty: toDifficulty(parsed.difficulty, defaultSettings.difficulty),
    theme: toTheme(parsed.theme, defaultSettings.theme),
    showCardPreview: toBoolean(parsed.showCardPreview, defaultSettings.showCardPreview),
    keepyUppyEasyMode: toBoolean(parsed.keepyUppyEasyMode, defaultSettings.keepyUppyEasyMode),
    colorMode: toColorMode(parsed.colorMode, defaultSettings.colorMode),
    hiddenGames: toHiddenGames(parsed.hiddenGames),
    parentTimerMinutes: toParentTimerMinutes(parsed.parentTimerMinutes),
    enableUnfinishedGames: toBoolean(
      parsed.enableUnfinishedGames,
      defaultSettings.enableUnfinishedGames,
    ),
    language: toLanguage(parsed.language),
    telemetryEnabled: toBoolean(parsed.telemetryEnabled, defaultSettings.telemetryEnabled),
    showMochiInGames: toBoolean(parsed.showMochiInGames, defaultSettings.showMochiInGames),
    pressureFreeMode: toBoolean(
      parsed.pressureFreeMode,
      isLegacy ? false : (defaultSettings.pressureFreeMode ?? true),
    ),
    gameSettings: sanitizeGameSettings(parsed.gameSettings, parsed),
  };
};

const areSettingsEqual = (left: Settings, right: Settings): boolean => {
  return JSON.stringify(left) === JSON.stringify(right);
};

type SettingsAction =
  | { type: 'replace'; settings: Settings }
  | { type: 'merge'; values: Partial<Settings> };

const settingsReducer = (state: Settings, action: SettingsAction): Settings => {
  if (action.type === 'replace') return action.settings;
  return sanitizeSettings({ ...state, ...action.values });
};

const SettingsContext = createContext<SettingsContextType | undefined>(undefined);
const SETTINGS_STORAGE_KEY = 'gentleMatchSettings';

const errorMessage = (error: unknown): string => {
  if (error instanceof Error && error.message) return error.message;
  return 'Unable to save settings';
};

export const SettingsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [settings, dispatchSettings] = useReducer(settingsReducer, defaultSettings);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [persistenceError, setPersistenceError] = useState<string | null>(null);
  const settingsRef = useRef(defaultSettings);
  const mountedRef = useRef(true);
  const storageQueueRef = useRef(Promise.resolve());
  const pendingWritesRef = useRef(0);
  const writeVersionRef = useRef(0);
  const [hydrationGate] = useState(() => {
    let resolve: () => void = () => {};
    const promise = new Promise<void>((resolvePromise) => {
      resolve = resolvePromise;
    });
    return { promise, resolve };
  });

  const enqueueStorageOperation = useCallback((operation: () => Promise<void>): Promise<void> => {
    // Recover the chain after a failed operation so later changes still save.
    const operationPromise = storageQueueRef.current.catch(() => undefined).then(operation);
    storageQueueRef.current = operationPromise.catch(() => undefined);
    return operationPromise;
  }, []);

  const persistSettings = useCallback(
    (snapshot: Settings): Promise<void> => {
      const version = ++writeVersionRef.current;
      pendingWritesRef.current += 1;
      if (mountedRef.current) setIsSaving(true);

      const writePromise = enqueueStorageOperation(async () => {
        await AsyncStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(snapshot));
      });

      void writePromise
        .then(() => {
          if (mountedRef.current && version === writeVersionRef.current) {
            setPersistenceError(null);
          }
        })
        .catch((error: unknown) => {
          console.warn('Failed to save settings:', error);
          if (mountedRef.current && version === writeVersionRef.current) {
            setPersistenceError(errorMessage(error));
          }
        })
        .finally(() => {
          pendingWritesRef.current -= 1;
          if (mountedRef.current && pendingWritesRef.current === 0) setIsSaving(false);
        });

      return writePromise;
    },
    [enqueueStorageOperation],
  );

  useEffect(() => {
    mountedRef.current = true;
    let cancelled = false;
    const loadSettings = async () => {
      let sanitized = defaultSettings;
      let shouldPersistSanitized = false;

      try {
        const savedSettings = await AsyncStorage.getItem(SETTINGS_STORAGE_KEY);
        if (savedSettings) {
          const parsed = JSON.parse(savedSettings);
          sanitized = sanitizeSettings(parsed);
          shouldPersistSanitized = !areSettingsEqual(sanitized, parsed as Settings);
        }
      } catch (error) {
        console.warn('Failed to load settings:', error);
        try {
          await enqueueStorageOperation(async () => {
            await AsyncStorage.removeItem(SETTINGS_STORAGE_KEY);
          });
        } catch (removeError) {
          console.warn('Failed to clear settings:', removeError);
          if (mountedRef.current) setPersistenceError(errorMessage(removeError));
        }
      }

      if (cancelled) return;

      settingsRef.current = sanitized;
      dispatchSettings({ type: 'replace', settings: sanitized });

      if (shouldPersistSanitized) {
        try {
          await persistSettings(sanitized);
        } catch {
          // persistSettings records the error for the UI; hydration can finish.
        }
      }

      if (mountedRef.current) setIsLoading(false);
      hydrationGate.resolve();
    };

    void loadSettings();
    return () => {
      cancelled = true;
      mountedRef.current = false;
    };
  }, [enqueueStorageOperation, hydrationGate, persistSettings]);

  useEffect(() => {
    if (!isLoading) void changeLanguage(settings.language);
  }, [isLoading, settings.language]);

  const updateSettings = useCallback(
    async (newSettings: Partial<Settings>) => {
      await hydrationGate.promise;
      if (!mountedRef.current) return;

      // Keep a canonical latest snapshot so rapid updates merge with one another.
      const updated = sanitizeSettings({ ...settingsRef.current, ...newSettings });
      settingsRef.current = updated;
      dispatchSettings({ type: 'merge', values: newSettings });
      try {
        await persistSettings(updated);
      } catch {
        // Persistence failures are exposed through persistenceError without interrupting the UI.
      }
    },
    [hydrationGate, persistSettings],
  );

  const replaceAndPersist = useCallback(
    async (updated: Settings) => {
      await hydrationGate.promise;
      if (!mountedRef.current) return;
      settingsRef.current = updated;
      dispatchSettings({ type: 'replace', settings: updated });
      try {
        await persistSettings(updated);
      } catch {
        // Persistence failures are exposed through persistenceError without interrupting the UI.
      }
    },
    [hydrationGate, persistSettings],
  );

  const updateGameSettings = useCallback(
    async <K extends GameId>(gameId: K, newSettings: Partial<GameSettingsMap[K]>) => {
      await hydrationGate.promise;
      if (!mountedRef.current) return;
      const current = settingsRef.current.gameSettings ?? DEFAULT_GAME_SETTINGS;
      const requestedSettings =
        gameId === 'number-picnic' &&
        typeof (newSettings as { maxQuantity?: unknown }).maxQuantity === 'number' &&
        !('stage' in newSettings)
          ? {
              ...newSettings,
              stage: maxQuantityToStage(
                (newSettings as unknown as { maxQuantity: 3 | 5 | 8 | 10 }).maxQuantity,
              ),
            }
          : newSettings;
      const gameSettings = sanitizeGameSettings({
        ...current,
        [gameId]: { ...current[gameId], ...requestedSettings },
      });
      await replaceAndPersist(sanitizeSettings({ ...settingsRef.current, gameSettings }));
    },
    [hydrationGate, replaceAndPersist],
  );

  const resetGameSettings = useCallback(
    async (gameId: GameId) => {
      await hydrationGate.promise;
      if (!mountedRef.current) return;
      const current = settingsRef.current.gameSettings ?? DEFAULT_GAME_SETTINGS;
      await replaceAndPersist(
        sanitizeSettings({
          ...settingsRef.current,
          gameSettings: { ...current, [gameId]: DEFAULT_GAME_SETTINGS[gameId] },
        }),
      );
    },
    [hydrationGate, replaceAndPersist],
  );

  const resetAllSettings = useCallback(
    async () => replaceAndPersist(sanitizeSettings(defaultSettings)),
    [replaceAndPersist],
  );

  return (
    <SettingsContext.Provider
      value={{
        settings,
        updateSettings,
        updateGameSettings,
        resetGameSettings,
        resetAllSettings,
        isLoading,
        isSaving,
        persistenceError,
      }}
    >
      {children}
    </SettingsContext.Provider>
  );
};

export const useSettings = () => {
  const context = useContext(SettingsContext);
  if (context === undefined) {
    throw new Error('useSettings must be used within a SettingsProvider');
  }
  return context;
};
