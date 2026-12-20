import React, {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, RadialGradient, Stop } from 'react-native-svg';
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

// Pebble & Paper botanical pigments: a pale matte fill with a mid-tone ring of the same tint.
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

    const ballSize = useMemo(() => {
      if (reducedMotion) return baseSize + (expandSize - baseSize) / 2;
      const sizeMultiplier = phase === 'inhale' ? phaseProgress : 1 - phaseProgress;
      return baseSize + sizeMultiplier * (expandSize - baseSize);
    }, [phase, phaseProgress, baseSize, expandSize, reducedMotion]);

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
        getPhase: () => phase,
        getCycleCount: () => cycleCount,
        getElapsedMs: () => elapsedMs,
        reset: () => {
          setElapsedMs(0);
          if (lastTimeRef.current !== null) lastTimeRef.current = performance.now();
          previousCycleRef.current = 0;
        },
        pause: () => {
          lastTimeRef.current = null;
          setIsRunning(false);
        },
        resume: () => {
          lastTimeRef.current ??= performance.now();
          setIsRunning(true);
        },
      }),
      [phase, cycleCount, elapsedMs],
    );

    useEffect(() => {
      if (!isRunning) return;

      lastTimeRef.current ??= performance.now();
      const tick = () => {
        const lastTime = lastTimeRef.current;
        if (lastTime === null) return;
        const now = performance.now();
        const deltaMs = Math.max(0, now - lastTime);
        lastTimeRef.current = now;
        setElapsedMs((prev) => prev + deltaMs);
      };

      if (reducedMotion || !showVisual) {
        const interval = setInterval(tick, 250);
        return () => clearInterval(interval);
      }

      const animate = () => {
        tick();
        frame = requestAnimationFrame(animate);
      };
      let frame = requestAnimationFrame(animate);
      return () => cancelAnimationFrame(frame);
    }, [isRunning, reducedMotion, showVisual]);

    const center = size / 2;
    const ballRadius = ballSize / 2;
    // Rings expand to the edge of the container (size/2 minus padding for stroke)
    const maxRingRadius = size / 2 - 2;

    // Generate breathing rings that expand outward
    const ringCount = 5;
    const rings = useMemo(() => {
      if (reducedMotion || !showVisual) return [];
      return Array.from({ length: ringCount }, (_, index) => {
        // Each ring is offset in the breathing cycle
        const ringOffset = (index / ringCount) * 0.9; // 0 to 0.9 offset
        const adjustedProgress = (phaseProgress + ringOffset) % 1;

        // Ring expands during inhale, contracts/fades during exhale
        const ringPhase = phase === 'inhale' ? adjustedProgress : 1 - adjustedProgress;
        // Apply easing for smoother growth - faster at start, slower at end
        const easedPhase = Math.pow(ringPhase, 0.5);
        const ringRadius = ballRadius + easedPhase * (maxRingRadius - ballRadius);
        // Opacity fades to zero as ring reaches the edge
        const baseOpacity = phase === 'inhale' ? 1 - adjustedProgress : adjustedProgress;
        // Additional fade based on how close to edge (0 at edge, 1 at center)
        const edgeFade = 1 - ringRadius / maxRingRadius;
        const ringOpacity = baseOpacity * edgeFade * 0.6;
        const ringStrokeWidth = 5 * (1 - adjustedProgress * 0.7);

        return {
          key: `ring-${index}`,
          r: Math.max(0, ringRadius),
          opacity: Math.max(0, ringOpacity),
          strokeWidth: Math.max(0.5, ringStrokeWidth),
        };
      });
    }, [phase, phaseProgress, ballRadius, maxRingRadius, reducedMotion, showVisual]);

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
          <Defs>
            <RadialGradient id='ballFill' cx='35%' cy='35%' rx='60%' ry='60%'>
              <Stop offset='0%' stopColor={colorScheme.primary} stopOpacity='1' />
              <Stop offset='100%' stopColor={colorScheme.accent} stopOpacity='0.95' />
            </RadialGradient>
          </Defs>

          {/* Expanding breathing rings - render behind the main ball */}
          {rings.map((ring) => (
            <Circle
              key={ring.key}
              cx={center}
              cy={center}
              r={ring.r}
              fill='none'
              stroke={colorScheme.accent}
              strokeWidth={ring.strokeWidth}
              opacity={ring.opacity}
            />
          ))}

          {/* Main breathing ball */}
          <Circle
            cx={center}
            cy={center}
            r={ballRadius}
            fill='url(#ballFill)'
            stroke={colorScheme.accent}
            strokeWidth={4}
            opacity={0.9}
          />
        </Svg>
      </View>
    );
  },
);

const styles = StyleSheet.create({
  container: {
    justifyContent: 'center',
    alignItems: 'center',
  },
});
