import { GamePicture } from '../ui/components/GamePicture';
import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  AppState,
  View,
  Animated,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  StyleSheet,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
} from 'react-native';
import { ThemeColors } from '../types';
import { useThemeColors } from '../utils/theme';
import { useAnimationEnabled } from '../ui/animations';
import { useSettings } from './SettingsContext';
import { HitTarget, Lip, ON_ACCENT_TEXT, Radius, Space, tonalLip, TypeStyle } from '../ui/tokens';
import { FontFamily } from '../ui/fonts';
import { paperVeil } from '../ui/components/GrownUpsGate';
import { generateMathQuestion, isMathAnswer } from '../utils/grownUpsChallenge';

interface ParentTimerContextType {
  /** Seconds remaining; 0 when disabled or paused */
  secondsRemaining: number;
  /** Whether the lock screen is currently showing */
  isLocked: boolean;
}

const ParentTimerContext = createContext<ParentTimerContextType>({
  secondsRemaining: 0,
  isLocked: false,
});

const PARENT_TIMER_STORAGE_KEY = 'gentleGames.parentTimerSession';

// Persisted session schema kept explicit for validation.
interface PersistedTimerSession {
  expiresAt: number;
  durationMinutes: number;
  locked: boolean;
}

const parsePersistedSession = (value: string | null): PersistedTimerSession | null => {
  if (!value) return null;
  try {
    const parsed: unknown = JSON.parse(value);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
    const candidate = parsed as Record<string, unknown>;
    if (
      typeof candidate.expiresAt !== 'number' ||
      !Number.isFinite(candidate.expiresAt) ||
      typeof candidate.durationMinutes !== 'number' ||
      !Number.isFinite(candidate.durationMinutes) ||
      candidate.durationMinutes <= 0
    )
      return null;
    return {
      expiresAt: candidate.expiresAt,
      durationMinutes: candidate.durationMinutes,
      locked: candidate.locked === true,
    };
  } catch {
    return null;
  }
};

export const ParentTimerProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { settings } = useSettings();
  const animationsEnabled = useAnimationEnabled();
  const { colors } = useThemeColors();
  const initialDurationMinutes = settings.parentTimerMinutes;
  const [secondsRemaining, setSecondsRemaining] = useState(initialDurationMinutes * 60);
  const [isLocked, setIsLocked] = useState(false);
  const [isHydrated, setIsHydrated] = useState(false);
  const [mathChallenge, setMathChallenge] = useState(generateMathQuestion);
  const [userAnswer, setUserAnswer] = useState('');
  const [shakeAnim] = useState(() => new Animated.Value(0));
  const [showError, setShowError] = useState(false);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const expiryRef = useRef<number | null>(null);
  const durationRef = useRef(initialDurationMinutes);
  const hydratedRef = useRef(false);
  const mountedRef = useRef(true);
  const storageQueueRef = useRef(Promise.resolve());

  const enqueueStorageOperation = useCallback((operation: () => Promise<void>) => {
    storageQueueRef.current = storageQueueRef.current
      .catch(() => undefined)
      .then(operation)
      .catch(() => undefined);
  }, []);

  const removePersistedSession = useCallback(() => {
    enqueueStorageOperation(async () => {
      await AsyncStorage.removeItem(PARENT_TIMER_STORAGE_KEY);
    });
  }, [enqueueStorageOperation]);

  const startFreshSession = useCallback(
    (durationMinutes: number) => {
      expiryRef.current = null;
      if (durationMinutes <= 0) {
        if (mountedRef.current) {
          setSecondsRemaining(0);
          setIsLocked(false);
        }
        removePersistedSession();
        return;
      }

      const expiresAt = Date.now() + durationMinutes * 60 * 1000;
      expiryRef.current = expiresAt;
      if (mountedRef.current) {
        setSecondsRemaining(durationMinutes * 60);
        setIsLocked(false);
      }
      enqueueStorageOperation(async () => {
        await AsyncStorage.setItem(
          PARENT_TIMER_STORAGE_KEY,
          JSON.stringify({ expiresAt, durationMinutes, locked: false }),
        );
      });
    },
    [enqueueStorageOperation, removePersistedSession],
  );

  const reconcileTimer = useCallback(() => {
    if (!hydratedRef.current || !mountedRef.current) return;
    const durationMinutes = durationRef.current;
    const expiresAt = expiryRef.current;
    if (durationMinutes <= 0 || expiresAt === null) return;

    const seconds = Math.max(0, Math.ceil((expiresAt - Date.now()) / 1000));
    setSecondsRemaining(seconds);
    if (seconds === 0) {
      setIsLocked(true);
      setMathChallenge(generateMathQuestion());
      setUserAnswer('');
      setShowError(false);
      enqueueStorageOperation(async () => {
        await AsyncStorage.setItem(
          PARENT_TIMER_STORAGE_KEY,
          JSON.stringify({ expiresAt, durationMinutes, locked: true }),
        );
      });
    }
  }, [enqueueStorageOperation]);

  // Load the deadline before starting a new session. This prevents a relaunch
  // from overwriting an existing allowance before AsyncStorage has hydrated.
  useEffect(() => {
    let cancelled = false;
    const hydrate = async () => {
      let raw: string | null = null;
      try {
        raw = await AsyncStorage.getItem(PARENT_TIMER_STORAGE_KEY);
      } catch {
        // A storage read failure should not prevent the timer from starting.
      }
      if (cancelled || !mountedRef.current) return;

      const durationMinutes = durationRef.current;
      hydratedRef.current = true;
      setIsHydrated(true);
      if (durationMinutes <= 0) {
        expiryRef.current = null;
        setSecondsRemaining(0);
        setIsLocked(false);
        removePersistedSession();
        return;
      }

      const persisted = parsePersistedSession(raw);
      if (persisted && persisted.durationMinutes === durationMinutes && persisted.locked) {
        expiryRef.current = persisted.expiresAt;
        setSecondsRemaining(0);
        setIsLocked(true);
        setMathChallenge(generateMathQuestion());
        setUserAnswer('');
        setShowError(false);
        return;
      }
      if (
        persisted &&
        persisted.durationMinutes === durationMinutes &&
        persisted.expiresAt > Date.now()
      ) {
        expiryRef.current = persisted.expiresAt;
        setSecondsRemaining(Math.max(0, Math.ceil((persisted.expiresAt - Date.now()) / 1000)));
        setIsLocked(false);
        return;
      }

      if (
        persisted &&
        persisted.durationMinutes === durationMinutes &&
        persisted.expiresAt <= Date.now()
      ) {
        expiryRef.current = persisted.expiresAt;
        setSecondsRemaining(0);
        setIsLocked(true);
        setMathChallenge(generateMathQuestion());
        setUserAnswer('');
        setShowError(false);
        enqueueStorageOperation(async () => {
          await AsyncStorage.setItem(
            PARENT_TIMER_STORAGE_KEY,
            JSON.stringify({ ...persisted, locked: true }),
          );
        });
        return;
      }
      if (raw) removePersistedSession();
      startFreshSession(durationMinutes);
    };

    void hydrate();
    return () => {
      cancelled = true;
    };
  }, [enqueueStorageOperation, removePersistedSession, startFreshSession]);

  useEffect(() => {
    const durationMinutes = settings.parentTimerMinutes;
    const previousDuration = durationRef.current;
    durationRef.current = durationMinutes;
    if (hydratedRef.current && previousDuration !== durationMinutes) {
      // Changing the configured duration intentionally starts a new allowance.
      startFreshSession(durationMinutes);
    }
  }, [settings.parentTimerMinutes, startFreshSession]);

  useEffect(() => {
    if (!isHydrated || settings.parentTimerMinutes <= 0 || isLocked) {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
      return;
    }

    reconcileTimer();
    intervalRef.current = setInterval(reconcileTimer, 1000);
    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
    };
  }, [isHydrated, isLocked, reconcileTimer, settings.parentTimerMinutes]);

  useEffect(() => {
    const handleAppStateChange = (nextState: string) => {
      if (nextState === 'active') reconcileTimer();
    };
    const appStateSubscription = AppState.addEventListener('change', handleAppStateChange);
    const removeAppStateSubscription = () => appStateSubscription?.remove?.();

    if (Platform.OS !== 'web' || typeof document === 'undefined') {
      return removeAppStateSubscription;
    }

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') reconcileTimer();
    };
    const handleWindowFocus = () => reconcileTimer();
    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('focus', handleWindowFocus);
    return () => {
      removeAppStateSubscription();
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('focus', handleWindowFocus);
    };
  }, [reconcileTimer]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, []);

  const continueSession = useCallback(() => {
    Keyboard.dismiss();
    startFreshSession(durationRef.current);
    setUserAnswer('');
    setShowError(false);
  }, [startFreshSession]);

  const handleUnlock = useCallback(() => {
    if (isMathAnswer(userAnswer, mathChallenge.answer)) {
      continueSession();
    } else {
      setShowError(true);
      setUserAnswer('');
      if (animationsEnabled) {
        Animated.sequence([
          Animated.timing(shakeAnim, {
            toValue: 10,
            duration: 50,
            useNativeDriver: Platform.OS !== 'web',
          }),
          Animated.timing(shakeAnim, {
            toValue: -10,
            duration: 50,
            useNativeDriver: Platform.OS !== 'web',
          }),
          Animated.timing(shakeAnim, {
            toValue: 8,
            duration: 50,
            useNativeDriver: Platform.OS !== 'web',
          }),
          Animated.timing(shakeAnim, {
            toValue: -8,
            duration: 50,
            useNativeDriver: Platform.OS !== 'web',
          }),
          Animated.timing(shakeAnim, {
            toValue: 0,
            duration: 50,
            useNativeDriver: Platform.OS !== 'web',
          }),
        ]).start(() => {
          setMathChallenge(generateMathQuestion());
        });
      } else {
        shakeAnim.setValue(0);
        setMathChallenge(generateMathQuestion());
      }
    }
  }, [mathChallenge.answer, animationsEnabled, shakeAnim, continueSession, userAnswer]);

  const { t } = useTranslation();
  const styles = React.useMemo(() => createStyles(colors), [colors]);

  return (
    <ParentTimerContext.Provider value={{ secondsRemaining, isLocked }}>
      {children}
      <Modal
        animationType={animationsEnabled ? 'fade' : 'none'}
        transparent
        visible={isLocked}
        onRequestClose={() => {
          // The device Back action dismisses the keyboard/answer attempt without
          // restarting the caregiver's allowance. The hold control remains available.
          Keyboard.dismiss();
          setUserAnswer('');
          setShowError(false);
        }}
      >
        <KeyboardAvoidingView
          style={styles.lockScreen}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <ScrollView
            contentContainerStyle={styles.lockContainer}
            keyboardShouldPersistTaps='handled'
          >
            <View style={styles.lockIcon}>
              <GamePicture name='alarm-clock' size={64} />
            </View>
            <Text style={styles.lockTitle}>{t('parentTimer.lockTitle')}</Text>
            <Text style={styles.lockSubtitle}>{t('parentTimer.lockSubtitle')}</Text>

            <Animated.View
              style={[styles.challengeCard, { transform: [{ translateX: shakeAnim }] }]}
            >
              <Text style={styles.challengeLabel}>{t('parentTimer.challengeLabel')}</Text>
              <Text style={styles.challengeQuestion}>{mathChallenge.question} = ?</Text>
              <TextInput
                style={styles.answerInput}
                value={userAnswer}
                onChangeText={(text) => {
                  setUserAnswer(text.replace(/[^0-9-]/g, ''));
                  setShowError(false);
                }}
                keyboardType='number-pad'
                placeholder={t('parentTimer.answerPlaceholder')}
                accessibilityLabel={t('parentTimer.answerLabel', {
                  question: mathChallenge.question,
                })}
                placeholderTextColor={colors.textLight}
                onSubmitEditing={handleUnlock}
                testID='parent-timer-answer-input'
              />
              {showError && (
                <Text accessibilityLiveRegion='polite' style={styles.errorText}>
                  {t('parentTimer.error')}
                </Text>
              )}
            </Animated.View>

            <TouchableOpacity
              style={styles.unlockButton}
              onPress={handleUnlock}
              accessibilityRole='button'
              accessibilityLabel={t('parentTimer.continue')}
              testID='parent-timer-unlock-button'
            >
              <Text style={styles.unlockButtonText}>{t('parentTimer.continue')}</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.holdButton}
              onLongPress={continueSession}
              delayLongPress={3000}
              accessibilityRole='button'
              accessibilityLabel={t('parentTimer.holdToContinue')}
              accessibilityHint={t('parentTimer.holdToContinueHint')}
              onAccessibilityTap={continueSession}
              accessibilityActions={[{ name: 'activate', label: t('parentTimer.continue') }]}
              onAccessibilityAction={(event) => {
                if (event.nativeEvent.actionName === 'activate') continueSession();
              }}
              testID='parent-timer-hold-button'
            >
              <Text style={styles.holdButtonText}>{t('parentTimer.holdToContinue')}</Text>
            </TouchableOpacity>
          </ScrollView>
        </KeyboardAvoidingView>
      </Modal>
    </ParentTimerContext.Provider>
  );
};

export const useParentTimer = () => useContext(ParentTimerContext);

// Pebble & Paper break screen: a calm paper veil, a moss pebble behind the clock, a sheet card
// with a tonal lip (no shadow), the moss-sage action pill and a quiet hold link. Errors use the
// clay ink, never red. Legacy fallbacks keep partial test themes rendering.
const createStyles = (colors: ThemeColors) => {
  const line = colors.line ?? colors.border ?? colors.cardBack;
  const lip = colors.lip ?? colors.border ?? colors.cardBack;
  return StyleSheet.create({
    lockScreen: { flex: 1, backgroundColor: paperVeil(colors.background, 0.98) },
    lockContainer: {
      flexGrow: 1,
      justifyContent: 'center',
      alignItems: 'center',
      padding: Space['2xl'],
    },
    lockIcon: {
      width: 104,
      height: 104,
      borderRadius: Radius.full,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.moss ?? colors.sage ?? colors.surface ?? colors.cardFront,
      marginBottom: Space.base,
    },
    lockTitle: {
      ...TypeStyle.display,
      color: colors.mossInk ?? colors.sageInk ?? colors.text,
      textAlign: 'center',
      marginBottom: Space.sm,
    },
    lockSubtitle: {
      ...TypeStyle.bodyLg,
      color: colors.textLight,
      textAlign: 'center',
      marginBottom: Space['2xl'],
    },
    challengeCard: {
      backgroundColor: colors.surface ?? colors.cardFront,
      borderRadius: Radius.card,
      borderWidth: 1,
      borderColor: line,
      borderBottomWidth: Lip.width,
      borderBottomColor: lip,
      padding: Space.xl + Space.xs,
      width: '100%',
      maxWidth: 340,
      alignItems: 'center',
      marginBottom: Space.xl + Space.xs,
    },
    challengeLabel: { ...TypeStyle.body, color: colors.textLight, marginBottom: Space.sm },
    challengeQuestion: {
      fontFamily: FontFamily.semiBold,
      fontSize: 36,
      lineHeight: 44,
      color: colors.text,
      marginBottom: Space.lg,
    },
    answerInput: {
      width: '80%',
      height: HitTarget.comfortable,
      borderRadius: Radius.control,
      borderWidth: 2,
      borderColor: colors.outline ?? colors.textLight,
      backgroundColor: colors.background,
      fontFamily: FontFamily.semiBold,
      fontSize: 24,
      color: colors.text,
      textAlign: 'center',
      paddingHorizontal: Space.base,
    },
    errorText: {
      ...TypeStyle.label,
      marginTop: Space.md,
      color: colors.clayInk ?? colors.peachInk ?? colors.textLight,
      textAlign: 'center',
    },
    unlockButton: {
      minHeight: HitTarget.button,
      justifyContent: 'center',
      backgroundColor: colors.action ?? colors.primary,
      paddingHorizontal: Space['3xl'],
      paddingVertical: Space.md,
      borderRadius: Radius.full,
      ...tonalLip(colors.actionLip ?? lip),
    },
    unlockButtonText: {
      ...TypeStyle.button,
      color: colors.actionInk ?? ON_ACCENT_TEXT,
      textAlign: 'center',
    },
    holdButton: {
      marginTop: Space.base,
      minHeight: HitTarget.min,
      minWidth: HitTarget.min,
      padding: Space.base,
      justifyContent: 'center',
    },
    holdButtonText: {
      ...TypeStyle.body,
      color: colors.textLight,
      textAlign: 'center',
      textDecorationLine: 'underline',
    },
  });
};
