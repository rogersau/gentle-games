import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  Animated,
  AppState,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useTranslation } from 'react-i18next';
import { ThemeColors } from '../types';
import { useThemeColors } from '../utils/theme';
import { useAnimationEnabled } from '../ui/animations';
import { GamePicture } from '../ui/components/GamePicture';
import { paperVeil } from '../ui/components/GrownUpsGate';
import { FontFamily } from '../ui/fonts';
import { HitTarget, Lip, ON_ACCENT_TEXT, Radius, Space, tonalLip, TypeStyle } from '../ui/tokens';
import { generateMathQuestion, isMathAnswer } from '../utils/grownUpsChallenge';
import { useSettings } from './SettingsContext';

interface ParentTimerContextType {
  /** Seconds remaining; 0 when disabled or paused */
  secondsRemaining: number;
  /** Whether the lock screen is currently showing */
  isLocked: boolean;
}

interface PersistedTimerSession {
  expiresAt: number;
  durationMinutes: number;
  locked: boolean;
}

const ParentTimerContext = createContext<ParentTimerContextType>({
  secondsRemaining: 0,
  isLocked: false,
});

const STORAGE_KEY = 'gentleGames.parentTimerSession';
const MAX_TIMEOUT_MS = 2_147_483_647;
const SHAKE_OFFSETS = [10, -10, 8, -8, 0];

const parseSession = (value: string | null): PersistedTimerSession | null => {
  if (!value) return null;
  try {
    const p: unknown = JSON.parse(value);
    if (!p || typeof p !== 'object' || Array.isArray(p)) return null;
    const { expiresAt, durationMinutes, locked } = p as Record<string, unknown>;
    return typeof expiresAt === 'number' &&
      Number.isFinite(expiresAt) &&
      typeof durationMinutes === 'number' &&
      Number.isFinite(durationMinutes) &&
      durationMinutes > 0
      ? { expiresAt, durationMinutes, locked: locked === true }
      : null;
  } catch {
    return null;
  }
};

const writeSession = (session: PersistedTimerSession | null) => {
  void (
    session
      ? AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(session))
      : AsyncStorage.removeItem(STORAGE_KEY)
  ).catch(() => undefined);
};

export const ParentTimerProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { settings } = useSettings();
  const animationsEnabled = useAnimationEnabled();
  const { colors } = useThemeColors();
  const { t } = useTranslation();
  const initialDuration = settings.parentTimerMinutes;
  const [secondsRemaining, setSecondsRemaining] = useState(initialDuration * 60);
  const [isLocked, setIsLocked] = useState(false);
  const [isHydrated, setIsHydrated] = useState(false);
  const [mathChallenge, setMathChallenge] = useState(generateMathQuestion);
  const [userAnswer, setUserAnswer] = useState('');
  const [shakeAnim] = useState(() => new Animated.Value(0));
  const [showError, setShowError] = useState(false);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const expiryRef = useRef<number | null>(null);
  const durationRef = useRef(initialDuration);
  const hydratedRef = useRef(false);
  const mountedRef = useRef(true);

  const clearScheduledTimeout = useCallback(() => {
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
  }, []);

  const lockSession = useCallback(
    (expiresAt: number, durationMinutes: number, persist: boolean) => {
      clearScheduledTimeout();
      expiryRef.current = expiresAt;
      if (mountedRef.current) {
        setSecondsRemaining(0);
        setIsLocked(true);
        setMathChallenge(generateMathQuestion());
        setUserAnswer('');
        setShowError(false);
      }
      if (persist) writeSession({ expiresAt, durationMinutes, locked: true });
    },
    [clearScheduledTimeout],
  );

  const startFreshSession = useCallback(
    (durationMinutes: number) => {
      clearScheduledTimeout();
      const expiresAt = durationMinutes > 0 ? Date.now() + durationMinutes * 60_000 : null;
      expiryRef.current = expiresAt;
      if (mountedRef.current) {
        setSecondsRemaining(expiresAt !== null ? durationMinutes * 60 : 0);
        setIsLocked(false);
      }
      writeSession(expiresAt !== null ? { expiresAt, durationMinutes, locked: false } : null);
    },
    [clearScheduledTimeout],
  );

  const reconcileTimer = useCallback(() => {
    clearScheduledTimeout();
    if (!hydratedRef.current || !mountedRef.current) return;
    const durationMinutes = durationRef.current;
    const expiresAt = expiryRef.current;
    if (durationMinutes <= 0 || expiresAt === null) return;
    const remainingMs = expiresAt - Date.now();
    if (remainingMs <= 0) {
      lockSession(expiresAt, durationMinutes, true);
      return;
    }
    setSecondsRemaining(Math.ceil(remainingMs / 1000));
    // Single wake-up at expiry instead of polling at 1 Hz.
    timeoutRef.current = setTimeout(reconcileTimer, Math.min(remainingMs, MAX_TIMEOUT_MS));
  }, [clearScheduledTimeout, lockSession]);

  // Hydrate persisted deadline before starting a new session so relaunches preserve allowance.
  useEffect(() => {
    let cancelled = false;
    const onRaw = (raw: string | null) => {
      if (cancelled || !mountedRef.current) return;
      const duration = durationRef.current;
      hydratedRef.current = true;
      setIsHydrated(true);
      if (duration <= 0) return startFreshSession(0);
      const saved = parseSession(raw);
      if (saved && saved.durationMinutes === duration) {
        const remainingMs = saved.expiresAt - Date.now();
        if (saved.locked || remainingMs <= 0) {
          return lockSession(saved.expiresAt, duration, !saved.locked);
        }
        expiryRef.current = saved.expiresAt;
        setSecondsRemaining(Math.ceil(remainingMs / 1000));
        setIsLocked(false);
        return;
      }
      if (raw) writeSession(null);
      startFreshSession(duration);
    };
    void AsyncStorage.getItem(STORAGE_KEY).then(onRaw, () => onRaw(null));
    return () => {
      cancelled = true;
    };
  }, [lockSession, startFreshSession]);

  useEffect(() => {
    const duration = settings.parentTimerMinutes;
    const prev = durationRef.current;
    durationRef.current = duration;
    if (hydratedRef.current && prev !== duration) startFreshSession(duration);
  }, [settings.parentTimerMinutes, startFreshSession]);

  useEffect(() => {
    if (!isHydrated || settings.parentTimerMinutes <= 0 || isLocked) {
      clearScheduledTimeout();
      return;
    }
    reconcileTimer();
    return clearScheduledTimeout;
  }, [clearScheduledTimeout, isHydrated, isLocked, reconcileTimer, settings.parentTimerMinutes]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') reconcileTimer();
    });
    const hasWeb = Platform.OS === 'web' && typeof document !== 'undefined';
    const onVisible = () => {
      if (document.visibilityState === 'visible') reconcileTimer();
    };
    if (hasWeb) {
      document.addEventListener('visibilitychange', onVisible);
      window.addEventListener('focus', reconcileTimer);
    }
    return () => {
      sub?.remove?.();
      if (hasWeb) {
        document.removeEventListener('visibilitychange', onVisible);
        window.removeEventListener('focus', reconcileTimer);
      }
    };
  }, [reconcileTimer]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      clearScheduledTimeout();
    };
  }, [clearScheduledTimeout]);

  const dismissAttempt = useCallback(() => {
    Keyboard.dismiss();
    setUserAnswer('');
    setShowError(false);
  }, []);

  const continueSession = useCallback(() => {
    dismissAttempt();
    startFreshSession(durationRef.current);
  }, [dismissAttempt, startFreshSession]);

  const handleUnlock = useCallback(() => {
    if (isMathAnswer(userAnswer, mathChallenge.answer)) return continueSession();
    setShowError(true);
    setUserAnswer('');
    if (!animationsEnabled) {
      shakeAnim.setValue(0);
      setMathChallenge(generateMathQuestion());
      return;
    }
    Animated.sequence(
      SHAKE_OFFSETS.map((toValue) =>
        Animated.timing(shakeAnim, {
          toValue,
          duration: 50,
          useNativeDriver: Platform.OS !== 'web',
        }),
      ),
    ).start(() => setMathChallenge(generateMathQuestion()));
  }, [animationsEnabled, continueSession, mathChallenge.answer, shakeAnim, userAnswer]);

  const styles = useMemo(() => createStyles(colors), [colors]);
  const value = useMemo(() => ({ secondsRemaining, isLocked }), [secondsRemaining, isLocked]);

  return (
    <ParentTimerContext.Provider value={value}>
      {children}
      {isLocked && (
        <Modal
          animationType={animationsEnabled ? 'fade' : 'none'}
          transparent
          visible
          // Back dismisses the keyboard/answer attempt without resetting the allowance.
          onRequestClose={dismissAttempt}
        >
          <KeyboardAvoidingView
            style={styles.veil}
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          >
            <ScrollView
              contentContainerStyle={styles.container}
              keyboardShouldPersistTaps='handled'
            >
              <View style={styles.icon}>
                <GamePicture name='alarm-clock' size={64} />
              </View>
              <Text style={styles.title}>{t('parentTimer.lockTitle')}</Text>
              <Text style={styles.subtitle}>{t('parentTimer.lockSubtitle')}</Text>

              <Animated.View style={[styles.card, { transform: [{ translateX: shakeAnim }] }]}>
                <Text style={styles.label}>{t('parentTimer.challengeLabel')}</Text>
                <Text style={styles.question}>{mathChallenge.question} = ?</Text>
                <TextInput
                  style={styles.input}
                  value={userAnswer}
                  onChangeText={(text) => {
                    setUserAnswer(text.replace(/[^0-9-]/g, ''));
                    setShowError(false);
                  }}
                  keyboardType='number-pad'
                  placeholder={t('parentTimer.answerPlaceholder')}
                  placeholderTextColor={colors.textLight}
                  accessibilityLabel={t('parentTimer.answerLabel', {
                    question: mathChallenge.question,
                  })}
                  onSubmitEditing={handleUnlock}
                  testID='parent-timer-answer-input'
                />
                {showError && (
                  <Text accessibilityLiveRegion='polite' style={styles.error}>
                    {t('parentTimer.error')}
                  </Text>
                )}
              </Animated.View>

              <TouchableOpacity
                style={styles.button}
                onPress={handleUnlock}
                accessibilityRole='button'
                accessibilityLabel={t('parentTimer.continue')}
                testID='parent-timer-unlock-button'
              >
                <Text style={styles.buttonText}>{t('parentTimer.continue')}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.hold}
                onLongPress={continueSession}
                delayLongPress={3000}
                accessibilityRole='button'
                accessibilityLabel={t('parentTimer.holdToContinue')}
                accessibilityHint={t('parentTimer.holdToContinueHint')}
                onAccessibilityTap={continueSession}
                accessibilityActions={[{ name: 'activate', label: t('parentTimer.continue') }]}
                onAccessibilityAction={({ nativeEvent }) => {
                  if (nativeEvent.actionName === 'activate') continueSession();
                }}
                testID='parent-timer-hold-button'
              >
                <Text style={styles.holdText}>{t('parentTimer.holdToContinue')}</Text>
              </TouchableOpacity>
            </ScrollView>
          </KeyboardAvoidingView>
        </Modal>
      )}
    </ParentTimerContext.Provider>
  );
};

export const useParentTimer = () => useContext(ParentTimerContext);

// Pebble & Paper break screen: calm paper veil, moss pebble, tonal-lip sheet card, moss-sage pill.
const createStyles = (colors: ThemeColors) => {
  const lip = colors.lip ?? colors.border ?? colors.cardBack;
  const surface = colors.surface ?? colors.cardFront;
  const center = { textAlign: 'center' as const };
  const flexCenter = { justifyContent: 'center' as const, alignItems: 'center' as const };
  return StyleSheet.create({
    veil: { flex: 1, backgroundColor: paperVeil(colors.background, 0.98) },
    container: { ...flexCenter, flexGrow: 1, padding: Space['2xl'] },
    icon: {
      ...flexCenter,
      width: 104,
      height: 104,
      borderRadius: Radius.full,
      backgroundColor: colors.moss ?? colors.sage ?? surface,
      marginBottom: Space.base,
    },
    title: {
      ...TypeStyle.display,
      ...center,
      color: colors.mossInk ?? colors.sageInk ?? colors.text,
      marginBottom: Space.sm,
    },
    subtitle: {
      ...TypeStyle.bodyLg,
      ...center,
      color: colors.textLight,
      marginBottom: Space['2xl'],
    },
    card: {
      backgroundColor: surface,
      borderRadius: Radius.card,
      borderWidth: 1,
      borderColor: colors.line ?? colors.border ?? colors.cardBack,
      borderBottomWidth: Lip.width,
      borderBottomColor: lip,
      padding: Space.xl + Space.xs,
      width: '100%',
      maxWidth: 340,
      alignItems: 'center',
      marginBottom: Space.xl + Space.xs,
    },
    label: { ...TypeStyle.body, color: colors.textLight, marginBottom: Space.sm },
    question: {
      fontFamily: FontFamily.semiBold,
      fontSize: 36,
      lineHeight: 44,
      color: colors.text,
      marginBottom: Space.lg,
    },
    input: {
      ...center,
      width: '80%',
      height: HitTarget.comfortable,
      borderRadius: Radius.control,
      borderWidth: 2,
      borderColor: colors.outline ?? colors.textLight,
      backgroundColor: colors.background,
      fontFamily: FontFamily.semiBold,
      fontSize: 24,
      color: colors.text,
      paddingHorizontal: Space.base,
    },
    error: {
      ...TypeStyle.label,
      ...center,
      marginTop: Space.md,
      color: colors.clayInk ?? colors.peachInk ?? colors.textLight,
    },
    button: {
      minHeight: HitTarget.button,
      justifyContent: 'center',
      backgroundColor: colors.action ?? colors.primary,
      paddingHorizontal: Space['3xl'],
      paddingVertical: Space.md,
      borderRadius: Radius.full,
      ...tonalLip(colors.actionLip ?? lip),
    },
    buttonText: { ...TypeStyle.button, ...center, color: colors.actionInk ?? ON_ACCENT_TEXT },
    hold: {
      marginTop: Space.base,
      minHeight: HitTarget.min,
      minWidth: HitTarget.min,
      padding: Space.base,
      justifyContent: 'center',
    },
    holdText: {
      ...TypeStyle.body,
      ...center,
      color: colors.textLight,
      textDecorationLine: 'underline',
    },
  });
};
