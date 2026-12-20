import { useRef, useCallback, useEffect } from 'react';
import { Animated, Easing, Platform } from 'react-native';
import { useSettings } from '../context/SettingsContext';
import { useReducedMotion } from '../utils/theme';
import { Motion } from './tokens';

const supportsNativeDriver = Platform.OS !== 'web';

/**
 * Pebble & Paper motion: one ease-in-out curve at 420ms, crossfades only.
 * No springs, overshoot, bounce or shake (see DESIGN.md → Motion).
 */
export const CALM_EASING = Easing.bezier(...Motion.bezier);
export const CALM_DURATION = Motion.duration;

/** Decorative motion is reserved for Lively. Still also disables user-directed motion. */
export const useAnimationEnabled = (): boolean => {
  const { settings } = useSettings();
  const reducedMotion = useReducedMotion();
  return settings.movement === 'lively' && !reducedMotion;
};

/** Crossfade in from 0 to 1 on the calm curve. Still mode shows content immediately. */
export const useFadeIn = (duration: number = CALM_DURATION) => {
  const opacity = useRef(new Animated.Value(0)).current;
  const enabled = useAnimationEnabled();

  const fadeIn = useCallback(() => {
    if (!enabled) {
      opacity.setValue(1);
      return;
    }
    opacity.setValue(0);
    Animated.timing(opacity, {
      toValue: 1,
      duration,
      easing: CALM_EASING,
      useNativeDriver: supportsNativeDriver,
    }).start();
  }, [opacity, duration, enabled]);

  return { opacity, fadeIn };
};

/**
 * Gentle "breath" acknowledgement (1 → 1.03 → 1). The name is kept for compatibility,
 * but there is no bounce: both halves use the same ease-in-out curve with no overshoot,
 * totalling the standard 420ms.
 */
export const useGentleBounce = () => {
  const scale = useRef(new Animated.Value(1)).current;
  const enabled = useAnimationEnabled();

  const bounce = useCallback(() => {
    if (!enabled) return;
    Animated.sequence([
      Animated.timing(scale, {
        toValue: 1.03,
        duration: CALM_DURATION / 2,
        easing: CALM_EASING,
        useNativeDriver: supportsNativeDriver,
      }),
      Animated.timing(scale, {
        toValue: 1,
        duration: CALM_DURATION / 2,
        easing: CALM_EASING,
        useNativeDriver: supportsNativeDriver,
      }),
    ]).start();
  }, [scale, enabled]);

  return { scale, bounce };
};

/**
 * Soft press feedback (1 → 0.98 → 1) for buttons. Pebble & Paper surfaces primarily
 * show presses by sinking 2px into their tonal lip (see `tonalLip` in tokens); this
 * subtle scale is an optional Lively-only companion.
 */
export const useScalePress = () => {
  const scale = useRef(new Animated.Value(1)).current;
  const enabled = useAnimationEnabled();

  useEffect(() => {
    if (!enabled) {
      scale.stopAnimation();
      scale.setValue(1);
    }
  }, [enabled, scale]);

  const onPressIn = useCallback(() => {
    if (!enabled) return;
    Animated.timing(scale, {
      toValue: 0.98,
      duration: 120,
      easing: CALM_EASING,
      useNativeDriver: supportsNativeDriver,
    }).start();
  }, [scale, enabled]);

  const onPressOut = useCallback(() => {
    if (!enabled) return;
    Animated.timing(scale, {
      toValue: 1,
      duration: 180,
      easing: CALM_EASING,
      useNativeDriver: supportsNativeDriver,
    }).start();
  }, [scale, enabled]);

  return { scale, onPressIn, onPressOut };
};
