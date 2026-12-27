import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import {
  DarkTheme,
  DefaultTheme,
  NavigationContainer,
  NavigationState,
} from '@react-navigation/native';
import { createStackNavigator } from '@react-navigation/stack';
import React, { useCallback, useEffect, useMemo, useRef } from 'react';
import { ActivityIndicator, Platform, StyleSheet, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
// Initialize i18n before app renders
import './src/i18n';
import { SettingsProvider, useSettings } from './src/context/SettingsContext';
import { ParentTimerProvider } from './src/context/ParentTimerContext';
import { HomeScreen } from './src/screens/HomeScreen';
import { initializeSounds, unloadSounds } from './src/utils/sounds';
import { installPwaBackNavigationGuard } from './src/utils/pwaBackGuard';
import { trackScreenView } from './src/utils/analytics';
import { DUSK_COLORS, OAT_COLORS } from './src/types';
import {
  SystemColorSchemeProvider,
  SystemMotionProvider,
  useReducedMotion,
  useSyncSystemColorScheme,
  useSystemColorScheme,
  useThemeColors,
} from './src/utils/theme';
import { useFonts } from './src/ui/fonts';
import { GentleErrorBoundary } from './src/components/GentleErrorBoundary';
import { installPwaInteractionGuards } from './src/utils/pwaInteractionGuards';
import { reconcileObservability } from './src/utils/observabilityBootstrap';
import {
  APP_ROUTES,
  AppRouteName,
  AppStackParamList,
  isAppRouteName,
} from './src/types/navigation';

// Keep HomeScreen eager for instant first paint; lazy-load secondary routes into split chunks.
const GameScreen = React.lazy(() =>
  import('./src/screens/GameScreen').then((m) => ({ default: m.GameScreen })),
);
const SettingsScreen = React.lazy(() =>
  import('./src/screens/SettingsScreen').then((m) => ({ default: m.SettingsScreen })),
);
const DrawingScreen = React.lazy(() =>
  import('./src/screens/DrawingScreen').then((m) => ({ default: m.DrawingScreen })),
);
const ColoringScreen = React.lazy(() =>
  import('./src/screens/ColoringScreen').then((m) => ({ default: m.ColoringScreen })),
);
const GlitterScreen = React.lazy(() =>
  import('./src/screens/GlitterScreen').then((m) => ({ default: m.GlitterScreen })),
);
const BubbleScreen = React.lazy(() =>
  import('./src/screens/BubbleScreen').then((m) => ({ default: m.BubbleScreen })),
);
const CategoryMatchScreen = React.lazy(() =>
  import('./src/screens/CategoryMatchScreen').then((m) => ({ default: m.CategoryMatchScreen })),
);
const KeepyUppyScreen = React.lazy(() =>
  import('./src/screens/KeepyUppyScreen').then((m) => ({ default: m.KeepyUppyScreen })),
);
const BreathingGardenScreen = React.lazy(() =>
  import('./src/screens/BreathingGardenScreen').then((m) => ({
    default: m.BreathingGardenScreen,
  })),
);
const PatternTrainScreen = React.lazy(() =>
  import('./src/screens/PatternTrainScreen').then((m) => ({ default: m.PatternTrainScreen })),
);
const NumberPicnicScreen = React.lazy(() =>
  import('./src/screens/NumberPicnicScreen').then((m) => ({ default: m.NumberPicnicScreen })),
);
const DominoTrailScreen = React.lazy(() =>
  import('./src/screens/DominoTrailScreen').then((m) => ({ default: m.DominoTrailScreen })),
);
const ZenSandScreen = React.lazy(() =>
  import('./src/screens/ZenSandScreen').then((m) => ({ default: m.ZenSandScreen })),
);
const SoftChimesScreen = React.lazy(() =>
  import('./src/screens/SoftChimesScreen').then((m) => ({ default: m.SoftChimesScreen })),
);
const ShapeTrayScreen = React.lazy(() =>
  import('./src/screens/ShapeTrayScreen').then((m) => ({ default: m.ShapeTrayScreen })),
);
const PaperWorldScreen = React.lazy(() =>
  import('./src/screens/PaperWorldScreen').then((m) => ({ default: m.PaperWorldScreen })),
);
const GardenStreamScreen = React.lazy(() =>
  import('./src/screens/GardenStreamScreen').then((m) => ({ default: m.GardenStreamScreen })),
);
const QuietShadowsScreen = React.lazy(() =>
  import('./src/screens/QuietShadowsScreen').then((m) => ({ default: m.QuietShadowsScreen })),
);
const StarDotsScreen = React.lazy(() =>
  import('./src/screens/StarDotsScreen').then((m) => ({ default: m.StarDotsScreen })),
);
const LittleGardenScreen = React.lazy(() =>
  import('./src/screens/LittleGardenScreen').then((m) => ({ default: m.LittleGardenScreen })),
);
const LittleToBigScreen = React.lazy(() =>
  import('./src/screens/LittleToBigScreen').then((m) => ({ default: m.LittleToBigScreen })),
);

void SplashScreen.preventAutoHideAsync().catch((error) => {
  console.warn('Unable to keep splash screen visible during app startup.', error);
});

const Stack = createStackNavigator<AppStackParamList>();

type ScreenComponent = React.ComponentType | React.LazyExoticComponent<React.ComponentType>;

const STACK_SCREENS: ReadonlyArray<{
  name: AppRouteName;
  component: ScreenComponent;
  eager?: boolean;
}> = [
  { name: APP_ROUTES.Home, component: HomeScreen, eager: true },
  { name: APP_ROUTES.Game, component: GameScreen },
  { name: APP_ROUTES.Settings, component: SettingsScreen },
  { name: APP_ROUTES.Drawing, component: DrawingScreen },
  { name: APP_ROUTES.ColoringIn, component: ColoringScreen },
  { name: APP_ROUTES.Glitter, component: GlitterScreen },
  { name: APP_ROUTES.Bubble, component: BubbleScreen },
  { name: APP_ROUTES.CategoryMatch, component: CategoryMatchScreen },
  { name: APP_ROUTES.KeepyUppy, component: KeepyUppyScreen },
  { name: APP_ROUTES.BreathingGarden, component: BreathingGardenScreen },
  { name: APP_ROUTES.PatternTrain, component: PatternTrainScreen },
  { name: APP_ROUTES.NumberPicnic, component: NumberPicnicScreen },
  { name: APP_ROUTES.DominoTrail, component: DominoTrailScreen },
  { name: APP_ROUTES.ZenSand, component: ZenSandScreen },
  { name: APP_ROUTES.SoftChimes, component: SoftChimesScreen },
  { name: APP_ROUTES.ShapeTray, component: ShapeTrayScreen },
  { name: APP_ROUTES.PaperWorld, component: PaperWorldScreen },
  { name: APP_ROUTES.GardenStream, component: GardenStreamScreen },
  { name: APP_ROUTES.QuietShadows, component: QuietShadowsScreen },
  { name: APP_ROUTES.StarDots, component: StarDotsScreen },
  { name: APP_ROUTES.LittleGarden, component: LittleGardenScreen },
  { name: APP_ROUTES.LittleToBig, component: LittleToBigScreen },
];

const LoadingScreen: React.FC<{ background?: string }> = ({ background }) => {
  const systemScheme = useSystemColorScheme();
  const palette = systemScheme === 'dark' ? DUSK_COLORS : OAT_COLORS;
  const spinnerColor = palette.mossInk ?? palette.action ?? palette.primary;
  return (
    <View style={[styles.loadingContainer, { backgroundColor: background ?? palette.background }]}>
      <ActivityIndicator size='large' color={spinnerColor} />
    </View>
  );
};

/**
 * Extract the active route name from the navigation state.
 */
function getActiveRouteName(state: NavigationState | undefined): string | undefined {
  if (!state) return undefined;
  const route = state.routes[state.index];
  // Dive into nested navigators
  return route.state ? getActiveRouteName(route.state as NavigationState) : route.name;
}

const AppNavigator: React.FC = () => {
  const { colors, resolvedMode, isDark } = useThemeColors();
  // Only Dusk is a dim palette; Oat, Sea Glass and Stone keep dark status-bar icons.
  const statusBarIsLight = isDark ?? resolvedMode === 'dark';
  const reducedMotion = useReducedMotion();
  const syncSystemColorScheme = useSyncSystemColorScheme();
  const routeNameRef = useRef<AppRouteName | undefined>(undefined);

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    let metaTag = document.querySelector('meta[name="theme-color"]');
    if (!metaTag) {
      metaTag = document.createElement('meta');
      metaTag.setAttribute('name', 'theme-color');
      document.head.appendChild(metaTag);
    }
    metaTag.setAttribute('content', colors.background);
    if (document.documentElement) {
      document.documentElement.style.backgroundColor = colors.background;
      document.documentElement.style.colorScheme = statusBarIsLight ? 'dark' : 'light';
    }
    if (document.body) {
      document.body.style.backgroundColor = colors.background;
    }
  }, [colors.background, statusBarIsLight]);

  const navigationTheme = useMemo(() => {
    const base = statusBarIsLight ? DarkTheme : DefaultTheme;
    return {
      ...base,
      dark: statusBarIsLight,
      colors: {
        ...base.colors,
        primary: colors.action ?? colors.primary,
        background: colors.background,
        card: colors.surface ?? colors.background,
        text: colors.text,
        border: colors.line ?? colors.border ?? base.colors.border,
        notification: colors.clay ?? colors.secondary ?? base.colors.notification,
      },
    };
  }, [statusBarIsLight, colors]);

  const handleStateChange = useCallback(
    (state: NavigationState | undefined) => {
      syncSystemColorScheme();
      const currentRouteName = getActiveRouteName(state);
      const typedRouteName = isAppRouteName(currentRouteName) ? currentRouteName : undefined;
      if (typedRouteName && typedRouteName !== routeNameRef.current) {
        trackScreenView(typedRouteName);
      }
      routeNameRef.current = typedRouteName;
    },
    [syncSystemColorScheme],
  );

  return (
    <NavigationContainer theme={navigationTheme} onStateChange={handleStateChange}>
      <Stack.Navigator
        screenOptions={{
          headerShown: false,
          animation: reducedMotion ? 'none' : 'fade',
          gestureEnabled: false,
          cardStyle: { flex: 1, minHeight: 0, backgroundColor: colors.background },
        }}
      >
        {STACK_SCREENS.map(({ name, component: Screen, eager }) => (
          <Stack.Screen key={name} name={name}>
            {() => (
              <GentleErrorBoundary screenName={name}>
                {eager ? (
                  <Screen />
                ) : (
                  <React.Suspense fallback={<LoadingScreen background={colors.background} />}>
                    <Screen />
                  </React.Suspense>
                )}
              </GentleErrorBoundary>
            )}
          </Stack.Screen>
        ))}
      </Stack.Navigator>
      <StatusBar style={statusBarIsLight ? 'light' : 'dark'} />
    </NavigationContainer>
  );
};

export const AppContent: React.FC = () => {
  const { settings, isLoading } = useSettings();

  useEffect(() => {
    if (isLoading || !settings.soundEnabled) return;
    void initializeSounds();
    return () => {
      void unloadSounds();
    };
  }, [isLoading, settings.soundEnabled]);

  useEffect(() => {
    if (isLoading) return;
    void reconcileObservability(settings.telemetryEnabled).catch((error: unknown) => {
      console.warn(
        'Observability bootstrap failed. Continuing without analytics or crash reporting.',
        error,
      );
    });
  }, [isLoading, settings.telemetryEnabled]);

  if (isLoading) {
    return <LoadingScreen />;
  }

  return (
    <SystemColorSchemeProvider>
      <SystemMotionProvider>
        <ParentTimerProvider>
          <AppNavigator />
        </ParentTimerProvider>
      </SystemMotionProvider>
    </SystemColorSchemeProvider>
  );
};

export default function App() {
  const { fontsLoaded, fontError } = useFonts();

  useEffect(() => {
    if (fontsLoaded || fontError) {
      SplashScreen.hideAsync().catch((error) => {
        console.warn('Unable to hide splash screen after startup.', error);
      });
    }
  }, [fontsLoaded, fontError]);

  useEffect(() => installPwaBackNavigationGuard(), []);

  useEffect(() => installPwaInteractionGuards(), []);

  if (!fontsLoaded && !fontError) {
    return <LoadingScreen />;
  }

  return (
    <SafeAreaProvider>
      <SettingsProvider>
        <AppContent />
      </SettingsProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: OAT_COLORS.background,
  },
});
