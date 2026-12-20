import React, {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, G, Path } from 'react-native-svg';
import {
  getBreathingPhase,
  getBreathingPhaseProgress,
  getCompletedBreathingCycles,
  type BreathingGardenPhase,
} from '../utils/breathingGardenLogic';
import { useTranslation } from 'react-i18next';

export interface BreathingBallRef {
  getPhase: () => BreathingGardenPhase;
  getCycleCount: () => number;
  getElapsedMs: () => number;
  reset: () => void;
  pause: () => void;
  resume: () => void;
}

export interface BallColorScheme {
  primary: string;
  accent: string;
  name: string;
}

// Pebble & Paper botanical pigments: a pale matte fill with a mid-tone of the same tint.
// The pale tone tints the halo and inner petals; the mid-tone paints the outer petals.
// Names are kept stable for saved preferences and tests (Ocean = sea, Mint = moss,
// Sunset = honey, Lavender = dusk slate).
export const defaultColorSchemes: BallColorScheme[] = [
  { primary: '#D5E2E0', accent: '#9FBDB8', name: 'Ocean' },
  { primary: '#ECD9D8', accent: '#C9A3A5', name: 'Rose' },
  { primary: '#DCE3D3', accent: '#A9B99C', name: 'Mint' },
  { primary: '#EFE2C3', accent: '#D1B985', name: 'Sunset' },
  { primary: '#DDDFEA', accent: '#A9AFC8', name: 'Lavender' },
];

interface BreathingBallProps {
  size: number;
  baseSize?: number;
  expandSize?: number;
  colorScheme?: BallColorScheme;
  autoStart?: boolean;
  reducedMotion?: boolean;
  onPhaseChange?: (phase: BreathingGardenPhase) => void;
  onCycleComplete?: (cycleCount: number) => void;
  onProgress?: (progress: number) => void;
  showCycleCount?: boolean;
  showVisual?: boolean;
}

const FRAME_INTERVAL_MS = 1000 / 30;

export const BreathingBall = forwardRef<BreathingBallRef, BreathingBallProps>(
  (
    {
      size,
      baseSize = 120,
      expandSize = 210,
      colorScheme = defaultColorSchemes[0],
      autoStart = true,
      reducedMotion = false,
      onPhaseChange,
      onCycleComplete,
      onProgress,
      showCycleCount = true,
      showVisual = true,
    },
    ref,
  ) => {
    const { t } = useTranslation();
    const translate = t as unknown as (key: string, options?: Record<string, unknown>) => string;
    const [isRunning, setIsRunning] = useState(autoStart);
    const [elapsedMs, setElapsedMs] = useState(0);
    const elapsedMsRef = useRef(0);
    const lastCommitTimeRef = useRef<number | null>(null);
    const lastTimeRef = useRef<number | null>(null);
    const previousPhaseRef = useRef<BreathingGardenPhase | null>(null);
    const previousCycleRef = useRef<number>(0);

    const { phase, phaseProgress, cycleCount } = useMemo(() => {
      const currentPhase = getBreathingPhase(elapsedMs);
      const progress = getBreathingPhaseProgress(elapsedMs);
      const cycles = getCompletedBreathingCycles(elapsedMs);

      return {
        phase: currentPhase,
        phaseProgress: progress,
        cycleCount: cycles,
      };
    }, [elapsedMs]);

    // How open the flower is: 0 = a soft folded bud, 1 = fully bloomed. Opens through the
    // in-breath and folds through the out-breath on a calm ease-in-out (no overshoot).
    // Still mode holds a steady half-open flower.
    const openness = useMemo(() => {
      if (reducedMotion) return 0.5;
      const linear = phase === 'inhale' ? phaseProgress : 1 - phaseProgress;
      return 0.5 - 0.5 * Math.cos(Math.PI * Math.max(0, Math.min(1, linear)));
    }, [phase, phaseProgress, reducedMotion]);

    // Handle phase changes
    useEffect(() => {
      if (previousPhaseRef.current !== null && previousPhaseRef.current !== phase) {
        onPhaseChange?.(phase);
      }
      previousPhaseRef.current = phase;
    }, [phase, onPhaseChange]);

    // Handle cycle completion
    useEffect(() => {
      if (cycleCount > previousCycleRef.current) {
        previousCycleRef.current = cycleCount;
        if (cycleCount > 0) {
          onCycleComplete?.(cycleCount);
        }
      }
    }, [cycleCount, onCycleComplete]);

    // Report progress
    useEffect(() => {
      onProgress?.(phaseProgress);
    }, [phaseProgress, onProgress]);

    useImperativeHandle(
      ref,
      () => ({
        getPhase: () => getBreathingPhase(elapsedMsRef.current),
        getCycleCount: () => getCompletedBreathingCycles(elapsedMsRef.current),
        getElapsedMs: () => elapsedMsRef.current,
        reset: () => {
          elapsedMsRef.current = 0;
          lastCommitTimeRef.current = null;
          setElapsedMs(0);
          if (lastTimeRef.current !== null) lastTimeRef.current = performance.now();
          previousCycleRef.current = 0;
        },
        pause: () => {
          lastTimeRef.current = null;
          setElapsedMs(elapsedMsRef.current);
          setIsRunning(false);
        },
        resume: () => {
          lastTimeRef.current ??= performance.now();
          setIsRunning(true);
        },
      }),
      [],
    );

    useEffect(() => {
      if (!isRunning) return;

      lastTimeRef.current ??= performance.now();
      const tick = (commitImmediately = false) => {
        const lastTime = lastTimeRef.current;
        if (lastTime === null) return;
        const now = performance.now();
        const deltaMs = Math.max(0, now - lastTime);
        lastTimeRef.current = now;
        const prevElapsed = elapsedMsRef.current;
        const nextElapsed = prevElapsed + deltaMs;
        elapsedMsRef.current = nextElapsed;

        const phaseOrCycleChanged =
          getBreathingPhase(nextElapsed) !== getBreathingPhase(prevElapsed) ||
          getCompletedBreathingCycles(nextElapsed) !== getCompletedBreathingCycles(prevElapsed);
        const commitDue =
          lastCommitTimeRef.current === null ||
          now - lastCommitTimeRef.current >= FRAME_INTERVAL_MS;

        if (commitImmediately || phaseOrCycleChanged || commitDue) {
          lastCommitTimeRef.current = now;
          setElapsedMs(nextElapsed);
        }
      };

      if (reducedMotion || !showVisual) {
        const interval = setInterval(() => tick(true), 250);
        return () => clearInterval(interval);
      }

      const animate = () => {
        tick(false);
        frame = requestAnimationFrame(animate);
      };
      let frame = requestAnimationFrame(animate);
      return () => cancelAnimationFrame(frame);
    }, [isRunning, reducedMotion, showVisual]);

    const center = size / 2;
    const maxRadius = Math.max(1, Math.min(size / 2 - 4, expandSize / 2));
    const minRadius = Math.max(1, Math.min(maxRadius, baseSize / 2));
    const haloRadius = Math.max(1, Math.min(size / 2 - 2, maxRadius * 1.06));
    const petalLength = minRadius * 0.82 + openness * (maxRadius * 0.94 - minRadius * 0.82);
    const petalWidth = petalLength * (0.3 + 0.08 * openness);
    const innerLength = petalLength * 0.62;
    const innerWidth = innerLength * 0.34;
    const centreRadius = Math.max(6, minRadius * 0.3 + openness * minRadius * 0.04);
    // The whole flower turns a few degrees as it opens, then turns back as it folds.
    const turn = openness * 14;
    const centreScheme = colorScheme.name === honeyScheme.name ? roseScheme : honeyScheme;
    const outerPetal = petalPath(center, petalLength, petalWidth);
    const innerPetal = petalPath(center, innerLength, innerWidth);

    if (!showVisual) return null;
    return (
      <View
        style={[styles.container, { width: size, height: size }]}
        accessible={true}
        accessibilityRole='progressbar'
        accessibilityLabel={
          showCycleCount
            ? translate('games.breathingGarden.progressLabel', {
                phase: translate('games.breathingGarden.' + phase),
                count: cycleCount,
              })
            : translate('games.breathingGarden.phaseProgressLabel', {
                phase: translate('games.breathingGarden.' + phase),
              })
        }
        accessibilityValue={{ min: 0, max: 100, now: Math.round(phaseProgress * 100) }}
      >
        <Svg width={size} height={size}>
          {/* Soft tinted halo: a flat matte disc the flower rests on. */}
          <Circle cx={center} cy={center} r={haloRadius} fill={colorScheme.primary} opacity={0.6} />
          <G transform={`rotate(${turn} ${center} ${center})`}>
            {OUTER_PETAL_ANGLES.map((angle) => (
              <Path
                key={`outer-${angle}`}
                d={outerPetal}
                transform={`rotate(${angle} ${center} ${center})`}
                fill={colorScheme.accent}
                opacity={0.82}
              />
            ))}
            {INNER_PETAL_ANGLES.map((angle) => (
              <Path
                key={`inner-${angle}`}
                d={innerPetal}
                transform={`rotate(${angle} ${center} ${center})`}
                fill={colorScheme.primary}
              />
            ))}
          </G>
          {/* Warm honey centre (rose when the petals are already honey). */}
          <Circle cx={center} cy={center} r={centreRadius} fill={centreScheme.primary} />
          <Circle
            cx={center}
            cy={center}
            r={centreRadius * 0.55}
            fill={centreScheme.accent}
            opacity={0.7}
          />
        </Svg>
      </View>
    );
  },
);

const honeyScheme =
  defaultColorSchemes.find((scheme) => scheme.name === 'Sunset') ?? defaultColorSchemes[0];
const roseScheme =
  defaultColorSchemes.find((scheme) => scheme.name === 'Rose') ?? defaultColorSchemes[0];

const OUTER_PETAL_ANGLES = [0, 45, 90, 135, 180, 225, 270, 315];
const INNER_PETAL_ANGLES = OUTER_PETAL_ANGLES.map((angle) => angle + 22.5);

/**
 * One organic matte petal pointing straight up from the flower centre: a soft rounded
 * teardrop, widest about two thirds of the way out, with a gently rounded tip.
 */
const petalPath = (center: number, length: number, width: number) => {
  const half = width / 2;
  const tip = center - length;
  const shoulder = center - length * 0.62;
  return [
    `M ${center} ${center}`,
    `C ${center + half * 0.9} ${center - length * 0.22} ${center + half * 1.1} ${shoulder} ${center + half * 0.72} ${center - length * 0.86}`,
    `Q ${center} ${tip - length * 0.06} ${center - half * 0.72} ${center - length * 0.86}`,
    `C ${center - half * 1.1} ${shoulder} ${center - half * 0.9} ${center - length * 0.22} ${center} ${center}`,
    'Z',
  ].join(' ');
};

const styles = StyleSheet.create({
  container: {
    justifyContent: 'center',
    alignItems: 'center',
  },
});
