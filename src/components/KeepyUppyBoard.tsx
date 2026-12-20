import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { AppState, GestureResponderEvent, Pressable, StyleSheet, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { useTranslation } from 'react-i18next';
import {
  addBalloon,
  BALLOON_HEIGHT_RATIO,
  BALLOON_RADIUS,
  BALLOON_WIDTH_RATIO,
  containBalloon,
  createBalloon,
  flickBalloon,
  GROUND_HEIGHT,
  KeepyUppyBalloon,
  KeepyUppyBounds,
  moveStillBalloon,
  stepBalloons,
  tapBalloon,
} from '../utils/keepyUppyLogic';
import { useThemeColors } from '../utils/theme';
import { Radius } from '../ui/tokens';
import { crescentPath } from '../ui/svgGeometry';
import { ThemeColors } from '../types';

export interface KeepyUppyBoardRef {
  addBalloon: () => void;
  resetBalloons: () => void;
  getBalloonCount: () => number;
}

interface KeepyUppyBoardProps {
  bounds: KeepyUppyBounds;
  onScoreChange?: (score: number) => void;
  onBalloonCountChange?: (count: number) => void;
  onPoppedChange?: (popped: number) => void;
  onBalloonTap?: () => void;
  easyMode?: boolean;
  motionEnabled?: boolean;
  allowPopping?: boolean;
}

interface BalloonPress {
  balloonId: string;
  pageX: number;
  pageY: number;
  offsetX: number;
  offsetY: number;
  startedAt: number;
}

const STEP_MS = 1000 / 30;
const BALLOON_STRING_HEIGHT = 22;
const BALLOON_KNOT_HEIGHT = 8;
const MIN_FLICK_DISTANCE = 16;
const MAX_FLICK_DURATION_MS = 500;
const BALLOON_WIDTH = BALLOON_RADIUS * BALLOON_WIDTH_RATIO;
const BALLOON_HEIGHT = BALLOON_RADIUS * BALLOON_HEIGHT_RATIO;
const BALLOON_SVG_HEIGHT = BALLOON_HEIGHT + BALLOON_KNOT_HEIGHT + BALLOON_STRING_HEIGHT;

const isActiveState = (state: string) => state !== 'background' && state !== 'inactive';

const cloudPath = (x: number, y: number, width: number): string => {
  const h = width * 0.38;
  const lobe = h * 0.6;
  return [
    `M ${x} ${y}`,
    `A ${h * 0.45} ${h * 0.45} 0 0 1 ${x + width * 0.22} ${y - h * 0.55}`,
    `A ${lobe} ${lobe} 0 0 1 ${x + width * 0.62} ${y - h * 0.62}`,
    `A ${lobe} ${lobe} 0 0 1 ${x + width} ${y}`,
    `Q ${x + width / 2} ${y + h * 0.18} ${x} ${y} Z`,
  ].join(' ');
};

const createScene = (w: number, h: number) => {
  const g = h - GROUND_HEIGHT;
  const sun = { x: w - 42, y: 40, r: 18 };
  return {
    sun,
    sunShade: crescentPath(sun.x, sun.y, sun.r, sun.r * 1.3, 20, 110),
    moon: crescentPath(sun.x, sun.y, 16, 16 * 1.3, 100, 260),
    stars: [
      { x: w - 96, y: 26, r: 1.8 },
      { x: w * 0.46, y: 32, r: 1.5 },
      { x: w - 70, y: 78, r: 1.4 },
    ],
    clouds: [
      { d: cloudPath(22, 58, 86), opacity: 1 },
      { d: cloudPath(Math.max(90, w - 150), 92, 66), opacity: 0.85 },
      { d: cloudPath(w * 0.32, 132, 74), opacity: 0.7 },
    ],
    backHill: `M 0 ${g - 6} C ${w * 0.22} ${g - 24} ${w * 0.42} ${g + 2} ${w * 0.66} ${g - 10} S ${w * 0.92} ${g - 16} ${w} ${g - 6} L ${w} ${h} L 0 ${h} Z`,
    frontHill: `M 0 ${g + 8} C ${w * 0.18} ${g - 4} ${w * 0.38} ${g + 4} ${w * 0.56} ${g + 6} S ${w * 0.86} ${g - 6} ${w} ${g + 4} L ${w} ${h} L 0 ${h} Z`,
    frontHillWash: `M 0 ${g + 8} C ${w * 0.18} ${g - 4} ${w * 0.38} ${g + 4} ${w * 0.56} ${g + 6} S ${w * 0.86} ${g - 6} ${w} ${g + 4} L ${w} ${g + 12} C ${w * 0.8} ${g + 6} ${w * 0.6} ${g + 14} ${w * 0.4} ${g + 12} S ${w * 0.12} ${g + 10} 0 ${g + 16} Z`,
    blossoms: [
      { x: w * 0.14, y: g + 26, honey: true },
      { x: w * 0.36, y: g + 36, honey: false },
      { x: w * 0.63, y: g + 28, honey: true },
      { x: w * 0.84, y: g + 38, honey: false },
    ],
  };
};

const createBalloonArt = (w: number, h: number) => {
  const cx = w / 2;
  return {
    body: `M ${cx} 1 C ${w * 1.1} 1 ${w * 1.1} ${h * 0.7} ${cx + w * 0.06} ${h * 0.97} Q ${cx} ${h} ${cx - w * 0.06} ${h * 0.97} C ${w * -0.1} ${h * 0.7} ${w * -0.1} 1 ${cx} 1 Z`,
    shade: `M ${w * 0.14} ${h * 0.55} Q ${cx} ${h * 1.02} ${w * 0.86} ${h * 0.55} Q ${cx} ${h * 0.86} ${w * 0.14} ${h * 0.55} Z`,
    sheen: `M ${w * 0.22} ${h * 0.38} Q ${w * 0.2} ${h * 0.12} ${w * 0.46} ${h * 0.08} Q ${w * 0.3} ${h * 0.17} ${w * 0.22} ${h * 0.38} Z`,
    knot: `M ${cx - 1.5} ${h - 1} L ${cx + 1.5} ${h - 1} Q ${cx + 5} ${h + 6} ${cx + 3.5} ${h + 7} Q ${cx} ${h + 5.5} ${cx - 3.5} ${h + 7} Q ${cx - 5} ${h + 6} ${cx - 1.5} ${h - 1} Z`,
    string: `M ${cx} ${h + BALLOON_KNOT_HEIGHT - 1} C ${cx + 6} ${h + 13} ${cx - 6} ${h + 19} ${cx + 1} ${h + 23} S ${cx + 3} ${h + 28} ${cx - 1} ${h + BALLOON_KNOT_HEIGHT + BALLOON_STRING_HEIGHT - 1}`,
  };
};

const BALLOON_ART = createBalloonArt(BALLOON_WIDTH, BALLOON_HEIGHT);

export const KeepyUppyBoard = forwardRef<KeepyUppyBoardRef, KeepyUppyBoardProps>(
  (
    {
      bounds,
      onScoreChange,
      onBalloonCountChange,
      onPoppedChange,
      onBalloonTap,
      easyMode = false,
      motionEnabled = true,
      allowPopping = true,
    },
    ref,
  ) => {
    const { colors, resolvedMode, isDark: themeIsDark } = useThemeColors();
    const isDark = themeIsDark ?? resolvedMode === 'dark';
    const { t } = useTranslation();
    const styles = useMemo(() => createStyles(colors, isDark), [colors, isDark]);
    const scene = useMemo(
      () => createScene(bounds.width, bounds.height),
      [bounds.width, bounds.height],
    );

    const paper = colors.surface ?? colors.cardFront;
    const sunFill = colors.honey ?? colors.butter ?? paper;
    const sunInk = colors.honeyInk ?? colors.textLight;
    const moonFill = colors.honeyInk ?? colors.mochiHighlight ?? paper;
    const meadow = colors.moss ?? colors.sage ?? colors.success;
    const meadowInk = colors.mossInk ?? colors.sageInk ?? colors.textLight;
    const balloonShadeInk = isDark ? (colors.lip ?? colors.background) : colors.text;
    const stringInk = colors.outline ?? colors.textLight;

    const createBoardBalloon = useCallback(
      () => createBalloon(bounds, { colors }),
      [bounds, colors],
    );
    const [isAppActive, setIsAppActive] = useState(() => isActiveState(AppState.currentState));
    const [{ balloons, score, popped }, setBoard] = useState(() => ({
      balloons: [createBoardBalloon()],
      score: 0,
      popped: 0,
    }));

    const touchStartRef = useRef<BalloonPress | null>(null);
    const elapsedPlayMs = useRef(0);
    const previousBoundsRef = useRef(bounds);
    const balloonCountRef = useRef(balloons.length);
    const emittedRef = useRef<{ count?: number; score?: number; popped?: number }>({});
    const callbacks = { onBalloonCountChange, onScoreChange, onPoppedChange, onBalloonTap };
    const callbacksRef = useRef(callbacks);

    balloonCountRef.current = balloons.length;
    callbacksRef.current = callbacks;

    useEffect(() => {
      const sub = AppState.addEventListener('change', (s) => setIsAppActive(isActiveState(s)));
      return () => sub?.remove?.();
    }, []);

    useEffect(() => {
      const emitted = emittedRef.current;
      const cb = callbacksRef.current;
      if (balloons.length > 0 && emitted.count !== balloons.length) {
        emitted.count = balloons.length;
        cb.onBalloonCountChange?.(balloons.length);
      }
      if (emitted.score !== score) {
        emitted.score = score;
        cb.onScoreChange?.(score);
      }
      if (emitted.popped !== popped) {
        emitted.popped = popped;
        cb.onPoppedChange?.(popped);
      }
    }, [balloons.length, score, popped]);

    useLayoutEffect(() => {
      const prev = previousBoundsRef.current;
      if (prev.width === bounds.width && prev.height === bounds.height) return;
      previousBoundsRef.current = bounds;
      touchStartRef.current = null;
      setBoard((board) => ({
        ...board,
        balloons: board.balloons.map((b) =>
          containBalloon(
            { ...b, x: (b.x * bounds.width) / prev.width, y: (b.y * bounds.height) / prev.height },
            bounds,
          ),
        ),
      }));
    }, [bounds]);

    useEffect(() => {
      if (!motionEnabled || !isAppActive) return;
      const timer = setInterval(() => {
        // Count active play time only so pausing also pauses the ground grace period.
        if (allowPopping) elapsedPlayMs.current += STEP_MS;
        const now = elapsedPlayMs.current;
        setBoard((prev) => {
          if (prev.balloons.length === 0) return prev;
          if (!allowPopping && prev.balloons.every((b) => b.groundedAt !== null)) return prev;
          const stepped = stepBalloons(prev.balloons, bounds, STEP_MS / 1000, now, allowPopping);
          return {
            ...prev,
            balloons: stepped.balloons.length === 0 ? [createBoardBalloon()] : stepped.balloons,
            popped: prev.popped + stepped.popped,
          };
        });
      }, STEP_MS);
      return () => clearInterval(timer);
    }, [allowPopping, bounds, createBoardBalloon, isAppActive, motionEnabled]);

    useImperativeHandle(
      ref,
      () => ({
        addBalloon: () =>
          setBoard((prev) => {
            const next = addBalloon(prev.balloons, bounds, { colors });
            return next === prev.balloons ? prev : { ...prev, balloons: next };
          }),
        resetBalloons: () => {
          touchStartRef.current = null;
          setBoard({ balloons: [createBoardBalloon()], score: 0, popped: 0 });
        },
        getBalloonCount: () => balloonCountRef.current,
      }),
      [bounds, colors, createBoardBalloon],
    );

    const handleBalloonPress = (balloonId: string, event: GestureResponderEvent) => {
      const nativeEvent = event?.nativeEvent as GestureResponderEvent['nativeEvent'] & {
        detail?: number;
      };
      const start = touchStartRef.current;
      touchStartRef.current = null;
      // Keyboard and assistive activations may omit pointer coordinates.
      const ptr =
        start?.balloonId === balloonId &&
        nativeEvent?.detail !== 0 &&
        Number.isFinite(nativeEvent?.pageX) &&
        Number.isFinite(nativeEvent?.pageY)
          ? start
          : null;
      const dx = ptr ? nativeEvent.pageX - ptr.pageX : 0;
      const dy = ptr ? nativeEvent.pageY - ptr.pageY : 0;
      const dt = ptr ? Date.now() - ptr.startedAt : 0;
      const isFlick = dt <= MAX_FLICK_DURATION_MS && Math.hypot(dx, dy) >= MIN_FLICK_DISTANCE;

      setBoard((prev) => {
        const balloon = prev.balloons.find((b) => b.id === balloonId);
        if (!balloon) return prev;
        let lifted: KeepyUppyBalloon;
        if (!motionEnabled) lifted = moveStillBalloon(balloon, bounds);
        else if (isFlick) lifted = flickBalloon(balloon, dx, dy, dt);
        else {
          const x = balloon.x + (ptr?.offsetX ?? 0);
          const y = balloon.y + (ptr?.offsetY ?? 0);
          lifted = tapBalloon(balloon, x, y, easyMode);
        }
        return {
          ...prev,
          balloons: prev.balloons.map((b) => (b === balloon ? lifted : b)),
          score: prev.score + 1,
        };
      });
      callbacksRef.current.onBalloonTap?.();
    };

    const { sun } = scene;
    return (
      <View style={[styles.board, { width: bounds.width, height: bounds.height }]}>
        <View pointerEvents='none' style={StyleSheet.absoluteFill}>
          <Svg width={bounds.width} height={bounds.height}>
            {isDark ? (
              <>
                <Path d={scene.moon} fill={moonFill} opacity={0.72} />
                {scene.stars.map((star, i) => (
                  <Circle
                    key={`star-${i}`}
                    cx={star.x}
                    cy={star.y}
                    r={star.r}
                    fill={moonFill}
                    opacity={0.5}
                  />
                ))}
              </>
            ) : (
              <>
                <Circle cx={sun.x} cy={sun.y} r={sun.r * 1.65} fill={sunFill} opacity={0.4} />
                <Circle cx={sun.x} cy={sun.y} r={sun.r} fill={sunFill} />
                <Path d={scene.sunShade} fill={sunInk} opacity={0.12} />
              </>
            )}
            {scene.clouds.map((cloud, i) => (
              <Path
                key={`cloud-${i}`}
                d={cloud.d}
                fill={paper}
                opacity={cloud.opacity * (isDark ? 0.22 : 0.78)}
              />
            ))}
            <Path d={scene.backHill} fill={meadow} />
            <Path d={scene.backHill} fill={meadowInk} opacity={isDark ? 0.12 : 0.16} />
            <Path d={scene.frontHill} fill={meadow} />
            <Path d={scene.frontHillWash} fill={paper} opacity={isDark ? 0.06 : 0.22} />
            {scene.blossoms.map(({ x, y, honey }, i) => (
              <React.Fragment key={`blossom-${i}`}>
                <Circle
                  cx={x}
                  cy={y}
                  r={honey ? 3 : 2.4}
                  fill={honey ? sunFill : paper}
                  opacity={isDark ? 0.6 : 0.9}
                />
                {honey ? <Circle cx={x} cy={y} r={1.1} fill={sunInk} opacity={0.45} /> : null}
              </React.Fragment>
            ))}
          </Svg>
        </View>
        {balloons.map((balloon, index) => (
          <Pressable
            key={balloon.id}
            accessibilityRole='button'
            accessibilityLabel={t('games.keepyUppy.balloonAccessibility', { number: index + 1 })}
            accessibilityHint={t(
              motionEnabled ? 'games.keepyUppy.liftHint' : 'games.keepyUppy.moveHint',
            )}
            android_disableSound
            hitSlop={12}
            testID={`balloon-${balloon.id}`}
            onPressIn={({ nativeEvent: { pageX, pageY, locationX, locationY } }) => {
              touchStartRef.current =
                Number.isFinite(pageX) && Number.isFinite(pageY)
                  ? {
                      balloonId: balloon.id,
                      pageX,
                      pageY,
                      offsetX: Number.isFinite(locationX) ? locationX - BALLOON_WIDTH / 2 : 0,
                      offsetY: Number.isFinite(locationY) ? locationY - BALLOON_HEIGHT / 2 : 0,
                      startedAt: Date.now(),
                    }
                  : null;
            }}
            onPress={(event) => handleBalloonPress(balloon.id, event)}
            style={[
              styles.balloonHitArea,
              {
                left: balloon.x - BALLOON_WIDTH / 2,
                top: balloon.y - BALLOON_HEIGHT / 2,
                width: BALLOON_WIDTH,
                height: BALLOON_SVG_HEIGHT,
                opacity: allowPopping && balloon.groundedAt !== null ? 0.72 : 1,
              },
            ]}
          >
            <View pointerEvents='none'>
              <Svg width={BALLOON_WIDTH} height={BALLOON_SVG_HEIGHT}>
                <Path
                  d={BALLOON_ART.string}
                  fill='none'
                  stroke={stringInk}
                  strokeWidth={1.4}
                  strokeLinecap='round'
                  opacity={0.75}
                />
                <Path d={BALLOON_ART.knot} fill={balloon.color} />
                <Path d={BALLOON_ART.knot} fill={balloonShadeInk} opacity={0.14} />
                <Path d={BALLOON_ART.body} fill={balloon.color} />
                <Path d={BALLOON_ART.shade} fill={balloonShadeInk} opacity={0.12} />
                <Path d={BALLOON_ART.sheen} fill={paper} opacity={isDark ? 0.32 : 0.5} />
              </Svg>
            </View>
          </Pressable>
        ))}
      </View>
    );
  },
);

const createStyles = (colors: ThemeColors, isDark: boolean) =>
  StyleSheet.create({
    board: {
      borderRadius: Radius.well,
      overflow: 'hidden',
      position: 'relative',
      backgroundColor: isDark
        ? (colors.dusk ?? colors.lavender ?? colors.sunken ?? colors.background)
        : (colors.sea ?? colors.sky ?? colors.surfaceGame ?? colors.background),
    },
    balloonHitArea: { position: 'absolute' },
  });
