import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ColorMode, Settings } from '../types';
import { DEFAULT_LANGUAGE } from '../types/i18n';
import { changeLanguage } from '../i18n';
import { GameId, isGameId } from '../games/registry';
import {
  DEFAULT_GAME_SETTINGS,
  GameSettingsMap,
  SETTINGS_VERSION,
  maxQuantityToStage,
  oneOf,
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

const COLOR_MODES: readonly ColorMode[] = ['light', 'dark', 'seaglass', 'stone', 'system'];
const SETTINGS_STORAGE_KEY = 'gentleMatchSettings';

const bool = (value: unknown, fallback: boolean): boolean => {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'string') {
    const normalized = value.trim().toLowerCase();
    if (normalized === 'true') return true;
    if (normalized === 'false') return false;
  }
  return fallback;
};

const clampUnit = (value: unknown, fallback: number): number =>
  typeof value === 'number' && !Number.isNaN(value) ? Math.min(1, Math.max(0, value)) : fallback;

const errorMessage = (error: unknown): string =>
  error instanceof Error && error.message ? error.message : 'Unable to save settings';

const sanitizeSettings = (candidate: unknown): Settings => {
  if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) {
    return defaultSettings;
  }
  const p = candidate as Record<string, unknown>;
  const d = defaultSettings;
  // Pressure-free play was introduced in v4. Do not reapply that migration to v4 profiles.
  const isLegacy = typeof p.settingsVersion !== 'number' || p.settingsVersion < 4;
  // An explicit legacy opt-out stays Still, even though Gentle is the new default.
  const legacyMovement =
    bool(p.reducedMotionEnabled, false) || !bool(p.animationsEnabled, true)
      ? 'still'
      : bool(p.animationsEnabled, false)
        ? 'lively'
        : d.movement;
  // Defensive aliases for the Pebble & Paper palette names.
  const rawColorMode =
    p.colorMode === 'oat' ? 'light' : p.colorMode === 'dusk' ? 'dark' : p.colorMode;

  return {
    settingsVersion: SETTINGS_VERSION,
    movement: oneOf(p.movement, ['still', 'gentle', 'lively'] as const, legacyMovement),
    grownUpsHoldGate: bool(p.grownUpsHoldGate, d.grownUpsHoldGate),
    autoAdvance: bool(p.autoAdvance, d.autoAdvance ?? true),
    soundEnabled: bool(p.soundEnabled, d.soundEnabled),
    soundVolume: clampUnit(p.soundVolume, d.soundVolume),
    difficulty: oneOf(p.difficulty, ['easy', 'medium', 'hard'] as const, d.difficulty),
    theme: oneOf(p.theme, ['animals', 'shapes', 'mixed'] as const, d.theme),
    showCardPreview: bool(p.showCardPreview, d.showCardPreview),
    keepyUppyEasyMode: bool(p.keepyUppyEasyMode, d.keepyUppyEasyMode),
    colorMode: oneOf(rawColorMode, COLOR_MODES, d.colorMode),
    hiddenGames: Array.isArray(p.hiddenGames)
      ? p.hiddenGames.filter((id): id is GameId => typeof id === 'string' && isGameId(id))
      : [],
    parentTimerMinutes:
      typeof p.parentTimerMinutes === 'number' && p.parentTimerMinutes > 0
        ? Math.floor(p.parentTimerMinutes)
        : 0,
    enableUnfinishedGames: bool(p.enableUnfinishedGames, d.enableUnfinishedGames),
    language: oneOf(p.language, ['en-AU', 'en-US'] as const, DEFAULT_LANGUAGE),
    telemetryEnabled: bool(p.telemetryEnabled, d.telemetryEnabled),
    showMochiInGames: bool(p.showMochiInGames, d.showMochiInGames),
    pressureFreeMode: bool(p.pressureFreeMode, isLegacy ? false : (d.pressureFreeMode ?? true)),
    gameSettings: sanitizeGameSettings(p.gameSettings, p),
  };
};

const noop = () => {};

const SettingsContext = createContext<SettingsContextType | undefined>(undefined);

export const SettingsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [settings, setSettings] = useState<Settings>(defaultSettings);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [persistenceError, setPersistenceError] = useState<string | null>(null);
  const settingsRef = useRef(defaultSettings);
  const mountedRef = useRef(true);
  const storageQueueRef = useRef(Promise.resolve());
  const pendingWritesRef = useRef(0);
  const writeVersionRef = useRef(0);
  const hydrationRef = useRef<{ promise: Promise<void>; resolve: () => void } | null>(null);
  if (!hydrationRef.current) {
    let resolve = noop;
    const promise = new Promise<void>((res) => {
      resolve = res;
    });
    hydrationRef.current = { promise, resolve };
  }

  const enqueue = useCallback((operation: () => Promise<void>): Promise<void> => {
    // Recover the chain after a failed operation so later changes still save.
    const next = storageQueueRef.current.catch(() => undefined).then(operation);
    storageQueueRef.current = next.catch(() => undefined);
    return next;
  }, []);

  const persistSettings = useCallback(
    (snapshot: Settings): Promise<void> => {
      const version = ++writeVersionRef.current;
      pendingWritesRef.current += 1;
      if (mountedRef.current) setIsSaving(true);
      const write = enqueue(() =>
        AsyncStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(snapshot)),
      );
      void write
        .then(() => {
          if (mountedRef.current && version === writeVersionRef.current) setPersistenceError(null);
        })
        .catch((error: unknown) => {
          console.warn('Failed to save settings:', error);
          if (mountedRef.current && version === writeVersionRef.current) {
            setPersistenceError(errorMessage(error));
          }
        })
        .finally(() => {
          if (--pendingWritesRef.current === 0 && mountedRef.current) setIsSaving(false);
        });
      return write;
    },
    [enqueue],
  );

  useEffect(() => {
    mountedRef.current = true;
    let cancelled = false;
    const loadSettings = async () => {
      let sanitized = defaultSettings;
      let shouldPersist = false;
      try {
        const raw = await AsyncStorage.getItem(SETTINGS_STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          sanitized = sanitizeSettings(parsed);
          shouldPersist = JSON.stringify(sanitized) !== JSON.stringify(parsed);
        }
      } catch (error) {
        console.warn('Failed to load settings:', error);
        try {
          await enqueue(() => AsyncStorage.removeItem(SETTINGS_STORAGE_KEY));
        } catch (removeError) {
          console.warn('Failed to clear settings:', removeError);
          if (mountedRef.current) setPersistenceError(errorMessage(removeError));
        }
      }
      if (cancelled) return;
      settingsRef.current = sanitized;
      setSettings(sanitized);
      if (shouldPersist) await persistSettings(sanitized).catch(() => undefined);
      if (mountedRef.current) setIsLoading(false);
      hydrationRef.current?.resolve();
    };
    void loadSettings();
    return () => {
      cancelled = true;
      mountedRef.current = false;
    };
  }, [enqueue, persistSettings]);

  useEffect(() => {
    if (!isLoading) void changeLanguage(settings.language);
  }, [isLoading, settings.language]);

  const applyUpdate = useCallback(
    async (derive: (current: Settings) => Settings) => {
      await hydrationRef.current?.promise;
      if (!mountedRef.current) return;
      // Single-pass sanitize against latest canonical snapshot so rapid updates merge cleanly.
      const next = sanitizeSettings(derive(settingsRef.current));
      settingsRef.current = next;
      setSettings(next);
      await persistSettings(next).catch(() => undefined);
    },
    [persistSettings],
  );

  const updateSettings = useCallback(
    (patch: Partial<Settings>) => applyUpdate((cur) => ({ ...cur, ...patch })),
    [applyUpdate],
  );

  const updateGameSettings = useCallback(
    <K extends GameId>(gameId: K, newSettings: Partial<GameSettingsMap[K]>) =>
      applyUpdate((cur) => {
        const games = cur.gameSettings ?? DEFAULT_GAME_SETTINGS;
        const maxQty = (newSettings as { maxQuantity?: unknown }).maxQuantity;
        const patch =
          gameId === 'number-picnic' && typeof maxQty === 'number' && !('stage' in newSettings)
            ? { ...newSettings, stage: maxQuantityToStage(maxQty as 3 | 5 | 8 | 10) }
            : newSettings;
        return {
          ...cur,
          gameSettings: sanitizeGameSettings({
            ...games,
            [gameId]: { ...games[gameId], ...patch },
          }),
        };
      }),
    [applyUpdate],
  );

  const resetGameSettings = useCallback(
    (gameId: GameId) =>
      applyUpdate((cur) => ({
        ...cur,
        gameSettings: {
          ...(cur.gameSettings ?? DEFAULT_GAME_SETTINGS),
          [gameId]: DEFAULT_GAME_SETTINGS[gameId],
        },
      })),
    [applyUpdate],
  );

  const resetAllSettings = useCallback(() => applyUpdate(() => defaultSettings), [applyUpdate]);

  const value = useMemo<SettingsContextType>(
    () => ({
      settings,
      updateSettings,
      updateGameSettings,
      resetGameSettings,
      resetAllSettings,
      isLoading,
      isSaving,
      persistenceError,
    }),
    [
      settings,
      updateSettings,
      updateGameSettings,
      resetGameSettings,
      resetAllSettings,
      isLoading,
      isSaving,
      persistenceError,
    ],
  );

  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
};

export const useSettings = () => {
  const context = useContext(SettingsContext);
  if (!context) throw new Error('useSettings must be used within a SettingsProvider');
  return context;
};
