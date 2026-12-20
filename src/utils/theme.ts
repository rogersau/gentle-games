import {
  AccessibilityInfo,
  Appearance,
  AppState,
  ColorSchemeName,
  Platform,
  useColorScheme,
} from 'react-native';
import {
  createContext,
  createElement,
  useContext,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from 'react';
import type { ReactNode } from 'react';
import { useSettings } from '../context/SettingsContext';
import {
  ColorMode,
  DUSK_COLORS,
  OAT_COLORS,
  SEAGLASS_COLORS,
  STONE_COLORS,
  ThemeColors,
} from '../types';

/**
 * The palette actually shown. 'light' is Oat and 'dark' is Dusk (legacy names kept for
 * persistence compatibility); 'seaglass' and 'stone' are the two extra sensory palettes.
 */
export type ResolvedThemeMode = 'light' | 'dark' | 'seaglass' | 'stone';

const PALETTES: Record<ResolvedThemeMode, ThemeColors> = {
  light: OAT_COLORS,
  dark: DUSK_COLORS,
  seaglass: SEAGLASS_COLORS,
  stone: STONE_COLORS,
};

const DARK_MEDIA_QUERY = '(prefers-color-scheme: dark)';
const noop = () => {};
const noopSubscribe = () => noop;
const getNullScheme = (): ColorSchemeName => null;

const webListeners = new Set<() => void>();
let cleanupWebListeners: (() => void) | null = null;

const readWebColorScheme = (): ColorSchemeName => {
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    const query = window.matchMedia(DARK_MEDIA_QUERY);
    if (query) return query.matches ? 'dark' : 'light';
  }
  return Appearance.getColorScheme?.() ?? 'light';
};

const notifyWebColorScheme = () => {
  webListeners.forEach((listener) => listener());
};

const startWebColorSchemeObservation = (): (() => void) => {
  const mql =
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia(DARK_MEDIA_QUERY)
      : null;

  const handleVisibilityChange = () => {
    if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
      notifyWebColorScheme();
    }
  };

  const handleAppStateChange = (nextState: string) => {
    if (nextState === 'active') notifyWebColorScheme();
  };

  if (mql) {
    if (typeof mql.addEventListener === 'function') {
      mql.addEventListener('change', notifyWebColorScheme);
    } else if (typeof mql.addListener === 'function') {
      mql.addListener(notifyWebColorScheme);
    }
  }

  const appearanceSub = Appearance.addChangeListener?.(notifyWebColorScheme);

  if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
    document.addEventListener('visibilitychange', handleVisibilityChange);
  }
  if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
    window.addEventListener('focus', notifyWebColorScheme);
    window.addEventListener('pageshow', notifyWebColorScheme);
  }
  const appStateSub = AppState.addEventListener?.('change', handleAppStateChange);

  return () => {
    if (mql) {
      if (typeof mql.removeEventListener === 'function') {
        mql.removeEventListener('change', notifyWebColorScheme);
      } else if (typeof mql.removeListener === 'function') {
        mql.removeListener(notifyWebColorScheme);
      }
    }
    appearanceSub?.remove?.();
    if (typeof document !== 'undefined' && typeof document.removeEventListener === 'function') {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    }
    if (typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
      window.removeEventListener('focus', notifyWebColorScheme);
      window.removeEventListener('pageshow', notifyWebColorScheme);
    }
    appStateSub?.remove?.();
  };
};

const subscribeWebColorScheme = (listener: () => void) => {
  webListeners.add(listener);
  if (webListeners.size === 1) {
    cleanupWebListeners = startWebColorSchemeObservation();
  }
  return () => {
    webListeners.delete(listener);
    if (webListeners.size === 0 && cleanupWebListeners) {
      cleanupWebListeners();
      cleanupWebListeners = null;
    }
  };
};

interface SystemColorSchemeContextValue {
  scheme: ColorSchemeName;
  sync: () => void;
}

const SystemColorSchemeContext = createContext<SystemColorSchemeContextValue | undefined>(
  undefined,
);

const WebSystemColorSchemeProvider = ({ children }: { children: ReactNode }) => {
  const scheme = useSyncExternalStore(subscribeWebColorScheme, readWebColorScheme, getNullScheme);
  const value = useMemo<SystemColorSchemeContextValue>(
    () => ({ scheme, sync: notifyWebColorScheme }),
    [scheme],
  );
  return createElement(SystemColorSchemeContext.Provider, { value }, children);
};

const NativeSystemColorSchemeProvider = ({ children }: { children: ReactNode }) => {
  const scheme = useColorScheme();
  const value = useMemo<SystemColorSchemeContextValue>(() => ({ scheme, sync: noop }), [scheme]);
  return createElement(SystemColorSchemeContext.Provider, { value }, children);
};

/**
 * Share one live device colour-scheme source across every screen so already-mounted routes
 * (such as Home) never stay stale when returning from OS settings or waking from background.
 */
export const SystemColorSchemeProvider = ({ children }: { children: ReactNode }) =>
  createElement(
    Platform.OS === 'web' ? WebSystemColorSchemeProvider : NativeSystemColorSchemeProvider,
    null,
    children,
  );

// Avoid invoking react-native-web's per-component useColorScheme() hook on web builds.
const useNativeFallbackColorScheme: () => ColorSchemeName =
  Platform.OS === 'web' ? getNullScheme : useColorScheme;

export const useSystemColorScheme = (): ColorSchemeName => {
  const shared = useContext(SystemColorSchemeContext);
  const observeLocalWeb = shared === undefined && Platform.OS === 'web';
  const webScheme = useSyncExternalStore(
    observeLocalWeb ? subscribeWebColorScheme : noopSubscribe,
    observeLocalWeb ? readWebColorScheme : getNullScheme,
    getNullScheme,
  );
  const nativeScheme = useNativeFallbackColorScheme();
  if (shared !== undefined) return shared.scheme;
  return Platform.OS === 'web' ? webScheme : nativeScheme;
};

export const useSyncSystemColorScheme = (): (() => void) => {
  const shared = useContext(SystemColorSchemeContext);
  return shared?.sync ?? (Platform.OS === 'web' ? notifyWebColorScheme : noop);
};

export const resolveThemeMode = (
  mode: ColorMode | undefined,
  systemScheme: ReturnType<typeof useColorScheme>,
): ResolvedThemeMode => {
  if (mode === 'light' || mode === 'dark' || mode === 'seaglass' || mode === 'stone') {
    return mode;
  }
  return systemScheme === 'dark' ? 'dark' : 'light';
};

export const getThemeColors = (mode: ResolvedThemeMode): ThemeColors =>
  PALETTES[mode] ?? OAT_COLORS;

export const useThemeColors = () => {
  const { settings } = useSettings();
  const systemScheme = useSystemColorScheme();
  const resolvedMode = resolveThemeMode(settings.colorMode, systemScheme);

  return {
    colors: getThemeColors(resolvedMode),
    resolvedMode,
    /** Only Dusk is a dim palette; Oat, Sea Glass and Stone are all light paper. */
    isDark: resolvedMode === 'dark',
    colorMode: settings.colorMode,
  };
};

const SystemMotionContext = createContext<boolean | undefined>(undefined);

const useObservedSystemMotion = (initialValue: boolean, observe = true) => {
  const [systemPrefersReducedMotion, setSystemPrefersReducedMotion] = useState(initialValue);

  useEffect(() => {
    if (!observe) return;
    let active = true;
    let receivedChange = false;
    Promise.resolve(AccessibilityInfo.isReduceMotionEnabled())
      .then((enabled) => {
        if (active && !receivedChange) setSystemPrefersReducedMotion(enabled === true);
      })
      .catch((error: unknown) => {
        console.warn('Unable to read system reduced motion preference.', error);
      });

    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', (enabled) => {
      receivedChange = true;
      setSystemPrefersReducedMotion(enabled === true);
    });

    return () => {
      active = false;
      subscription?.remove();
    };
  }, [observe]);

  return systemPrefersReducedMotion;
};

/** Share the device preference throughout the app and stay still until the first read. */
export const SystemMotionProvider = ({ children }: { children: ReactNode }) => {
  const reducedMotion = useObservedSystemMotion(true);
  return createElement(SystemMotionContext.Provider, { value: reducedMotion }, children);
};

export const useSystemReducedMotion = (): boolean => {
  const sharedPreference = useContext(SystemMotionContext);
  const localPreference = useObservedSystemMotion(false, sharedPreference === undefined);
  return sharedPreference ?? localPreference;
};

export const useReducedMotion = (): boolean => {
  const { settings } = useSettings();
  const systemPrefersReducedMotion = useSystemReducedMotion();
  return settings.movement === 'still' || systemPrefersReducedMotion;
};
