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

/** Decorative motion is reserved for Lively. Still also disables user-directed motion. */
export const useAnimationEnabled = (): boolean => {
  const { settings } = useSettings();
  const reducedMotion = useReducedMotion();
  return settings.movement === 'lively' && !reducedMotion;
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
