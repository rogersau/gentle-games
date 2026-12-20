import React, { useEffect, useRef } from 'react';
import { Animated, Easing, Image, Platform, StyleSheet } from 'react-native';
import { Motion } from '../ui/tokens';

export type MochiVariant = 'floating' | 'idle' | 'happy';
export type MochiSize = 'sm' | 'md' | 'lg';

// Container sizes are unchanged from the original Mochi so surrounding layouts stay put.
const SIZE_MAP: Record<MochiSize, { width: number; height: number }> = {
  sm: { width: 60, height: 70 },
  md: { width: 100, height: 116 },
  lg: { width: 150, height: 174 },
};

/** Soft Matte Gouache river stone on a transparent background (DESIGN.md → Mochi). */
const MOCHI_ART = require('../assets/game-icons/mochi.png');

/** Breathing Garden range: Mochi gently grows on the in-breath and settles on the out-breath. */
const BREATH_MIN_SCALE = 0.82;
const BREATH_MAX_SCALE = 1.0;
/** Ambient rest breath for idle / floating: 1 → 1.03 → 1, slow and calm, no overshoot. */
const REST_SCALE = 1.03;
const REST_HALF_MS = 3000;
/** One soft acknowledgement breath for `happy` (no bounce, no sparkles). */
const HAPPY_HALF_MS = 210;

const supportsNativeDriver = Platform.OS !== 'web';
/** The one Pebble & Paper curve (same as `CALM_EASING`), built locally to keep Mochi light. */
const CALM_EASING = Easing.bezier(...Motion.bezier);

export type MochiProps = {
  variant?: MochiVariant;
  size?: MochiSize;
  /** @deprecated Mochi is now painted artwork; colour props are accepted but not used. */
  color?: string;
  /** @deprecated See `color`. */
  highlightColor?: string;
  /** @deprecated See `color`. Pebble & Paper has no shadows. */
  shadowColor?: string;
  /** @deprecated See `color`. */
  blushColor?: string;
  /** When false (Still), Mochi stays completely still. */
  animate?: boolean;
  className?: string;
  testID?: string;
  breathingPhase?: 'inhale' | 'exhale' | null;
  /** 0 → 1 through the current breathing phase. */
  breathingProgress?: number;
};

export const breathingScale = (
  phase: 'inhale' | 'exhale',
  progress: number,
  min = BREATH_MIN_SCALE,
  max = BREATH_MAX_SCALE,
): number => {
  const p = Math.max(0, Math.min(1, Number.isFinite(progress) ? progress : 0));
  return phase === 'inhale' ? min + p * (max - min) : max - p * (max - min);
};

export const Mochi: React.FC<MochiProps> = ({
  variant = 'idle',
  size = 'md',
  animate = true,
  className,
  testID = 'mochi',
  breathingPhase = null,
  breathingProgress = 0,
}) => {
  const { width, height } = SIZE_MAP[size];
  const scale = useRef(
    new Animated.Value(breathingPhase ? breathingScale(breathingPhase, breathingProgress) : 1),
  ).current;
  const isBreathing = breathingPhase !== null && breathingPhase !== undefined;

  // Guided breathing follows the parent's progress directly, so it is as smooth as the
  // breathing ring itself and never runs ahead of it.
  useEffect(() => {
    if (!breathingPhase) return;
    scale.stopAnimation();
    scale.setValue(breathingScale(breathingPhase, breathingProgress));
  }, [breathingPhase, breathingProgress, scale]);

  useEffect(() => {
    if (isBreathing) return;

    if (!animate) {
      scale.stopAnimation();
      scale.setValue(1);
      return;
    }

    if (variant === 'happy') {
      const breath = Animated.sequence([
        Animated.timing(scale, {
          toValue: REST_SCALE,
          duration: HAPPY_HALF_MS,
          easing: CALM_EASING,
          useNativeDriver: supportsNativeDriver,
        }),
        Animated.timing(scale, {
          toValue: 1,
          duration: HAPPY_HALF_MS,
          easing: CALM_EASING,
          useNativeDriver: supportsNativeDriver,
        }),
      ]);
      breath.start();
      return () => breath.stop();
    }

    const rest = Animated.loop(
      Animated.sequence([
        Animated.timing(scale, {
          toValue: REST_SCALE,
          duration: REST_HALF_MS,
          easing: CALM_EASING,
          useNativeDriver: supportsNativeDriver,
        }),
        Animated.timing(scale, {
          toValue: 1,
          duration: REST_HALF_MS,
          easing: CALM_EASING,
          useNativeDriver: supportsNativeDriver,
        }),
      ]),
    );
    rest.start();
    return () => {
      rest.stop();
      scale.setValue(1);
    };
  }, [animate, isBreathing, variant, scale]);

  return (
    <Animated.View
      style={[styles.container, { width, height, transform: [{ scale }] }]}
      // @ts-expect-error className not supported in RN but kept for API parity
      className={className}
      testID={testID}
      pointerEvents='none'
      accessible={false}
    >
      <Image
        source={MOCHI_ART}
        style={{ width, height: width }}
        resizeMode='contain'
        fadeDuration={0}
        accessible={false}
        testID={`${testID}-art`}
      />
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
