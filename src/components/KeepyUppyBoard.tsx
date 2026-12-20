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
import { GestureResponderEvent, Pressable, StyleSheet, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import {
  addBalloon,
  BALLOON_HEIGHT_RATIO,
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
import { useTranslation } from 'react-i18next';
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

/** A soft multi-lobed gouache cloud with a gently rounded base, anchored at its lower left. */
const cloudPath = (x: number, y: number, width: number): string => {
  const h = width * 0.38;
  const lobe = h * 0.6;
  return [
    `M ${x} ${y}`,
    `A ${h * 0.45} ${h * 0.45} 0 0 1 ${x + width * 0.22} ${y - h * 0.55}`,
    `A ${lobe} ${lobe} 0 0 1 ${x + width * 0.62} ${y - h * 0.62}`,
    `A ${lobe} ${lobe} 0 0 1 ${x + width} ${y}`,
    `Q ${x + width / 2} ${y + h * 0.18} ${x} ${y}`,
    'Z',
  ].join(' ');
};

/** Picture-book sky and meadow, laid out once per board size (all decorative). */
const createScene = (width: number, height: number) => {
  const groundTop = height - GROUND_HEIGHT;
  const sun = { x: width - 42, y: 40, r: 18 };
  const moonR = 16;
  const moonX = width - 42;
  const moonY = 40;
  const polar = (radius: number, degrees: number) => {
    const radians = (degrees * Math.PI) / 180;
    return `${moonX + Math.cos(radians) * radius} ${moonY + Math.sin(radians) * radius}`;
  };
  const moonInner = moonR * 1.3;
  return {
    sun,
    sunShade: `M ${sun.x + sun.r * 0.94} ${sun.y + sun.r * 0.34} A ${sun.r} ${sun.r} 0 0 1 ${sun.x - sun.r * 0.34} ${sun.y + sun.r * 0.94} A ${sun.r * 1.3} ${sun.r * 1.3} 0 0 0 ${sun.x + sun.r * 0.94} ${sun.y + sun.r * 0.34} Z`,
    moon: `M ${polar(moonR, 100)} A ${moonR} ${moonR} 0 0 1 ${polar(moonR, 260)} A ${moonInner} ${moonInner} 0 0 0 ${polar(moonR, 100)} Z`,
    stars: [
      { x: width - 96, y: 26, r: 1.8 },
      { x: width * 0.46, y: 32, r: 1.5 },
      { x: width - 70, y: 78, r: 1.4 },
    ],
    clouds: [
      { d: cloudPath(22, 58, 86), opacity: 1 },
      { d: cloudPath(Math.max(90, width - 150), 92, 66), opacity: 0.85 },
      { d: cloudPath(width * 0.32, 132, 74), opacity: 0.7 },
    ],
    backHill: `M 0 ${groundTop - 6} C ${width * 0.22} ${groundTop - 24} ${width * 0.42} ${groundTop + 2} ${width * 0.66} ${groundTop - 10} S ${width * 0.92} ${groundTop - 16} ${width} ${groundTop - 6} L ${width} ${height} L 0 ${height} Z`,
    frontHill: `M 0 ${groundTop + 8} C ${width * 0.18} ${groundTop - 4} ${width * 0.38} ${groundTop + 4} ${width * 0.56} ${groundTop + 6} S ${width * 0.86} ${groundTop - 6} ${width} ${groundTop + 4} L ${width} ${height} L 0 ${height} Z`,
    frontHillWash: `M 0 ${groundTop + 8} C ${width * 0.18} ${groundTop - 4} ${width * 0.38} ${groundTop + 4} ${width * 0.56} ${groundTop + 6} S ${width * 0.86} ${groundTop - 6} ${width} ${groundTop + 4} L ${width} ${groundTop + 12} C ${width * 0.8} ${groundTop + 6} ${width * 0.6} ${groundTop + 14} ${width * 0.4} ${groundTop + 12} S ${width * 0.12} ${groundTop + 10} 0 ${groundTop + 16} Z`,
    blossoms: [
      { x: width * 0.14, y: groundTop + 26, kind: 'honey' as const },
      { x: width * 0.36, y: groundTop + 36, kind: 'oat' as const },
      { x: width * 0.63, y: groundTop + 28, kind: 'honey' as const },
      { x: width * 0.84, y: groundTop + 38, kind: 'oat' as const },
    ],
  };
};

/** Matte gouache balloon parts inside a box of the body's width and height. */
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
      () => createBalloon(bounds, { colors, resolvedMode }),
      [bounds, colors, resolvedMode],
    );
    const [{ balloons, score, popped }, setBoard] = useState(() => ({
      balloons: [createBoardBalloon()],
      score: 0,
      popped: 0,
    }));
    const touchStartRef = useRef<BalloonPress | null>(null);
    const elapsedPlayMs = useRef(0);
    const previousBoundsRef = useRef(bounds);
    const onBalloonCountChangeRef = useRef(onBalloonCountChange);
    const onScoreChangeRef = useRef(onScoreChange);
    const onPoppedChangeRef = useRef(onPoppedChange);
    const onBalloonTapRef = useRef(onBalloonTap);

    onBalloonCountChangeRef.current = onBalloonCountChange;
    onScoreChangeRef.current = onScoreChange;
    onPoppedChangeRef.current = onPoppedChange;
    onBalloonTapRef.current = onBalloonTap;

    useEffect(() => {
      if (balloons.length === 0) {
        const newBalloon = createBoardBalloon();
        setBoard((previous) =>
          previous.balloons.length === 0 ? { ...previous, balloons: [newBalloon] } : previous,
        );
      }
    }, [balloons.length, createBoardBalloon]);

    useEffect(() => {
      if (balloons.length > 0) {
        onBalloonCountChangeRef.current?.(balloons.length);
      }
    }, [balloons.length]);

    useEffect(() => {
      onScoreChangeRef.current?.(score);
    }, [score]);

    useEffect(() => {
      onPoppedChangeRef.current?.(popped);
    }, [popped]);

    useLayoutEffect(() => {
      const previousBounds = previousBoundsRef.current;
      if (previousBounds.width === bounds.width && previousBounds.height === bounds.height) return;
      previousBoundsRef.current = bounds;
      touchStartRef.current = null;
      setBoard((previous) => ({
        ...previous,
        balloons: previous.balloons.map((balloon) =>
          containBalloon(
            {
              ...balloon,
              x: (balloon.x * bounds.width) / previousBounds.width,
              y: (balloon.y * bounds.height) / previousBounds.height,
            },
            bounds,
          ),
        ),
      }));
    }, [bounds]);

    useEffect(() => {
      if (!motionEnabled) return;
      const timer = setInterval(() => {
        // Count simulated play time so a pause also pauses the ground grace period.
        if (allowPopping) elapsedPlayMs.current += STEP_MS;
        const now = elapsedPlayMs.current;
        setBoard((previous) => {
          if (previous.balloons.length === 0) return previous;
          if (!allowPopping && previous.balloons.every((balloon) => balloon.groundedAt !== null)) {
            return previous;
          }
          const stepped = stepBalloons(
            previous.balloons,
            bounds,
            STEP_MS / 1000,
            now,
            allowPopping,
          );
          return {
            ...previous,
            balloons: stepped.balloons,
            popped: previous.popped + stepped.popped,
          };
        });
      }, STEP_MS);

      return () => clearInterval(timer);
    }, [allowPopping, bounds, motionEnabled]);

    const resetBoard = useCallback(() => {
      touchStartRef.current = null;
      setBoard({ balloons: [createBoardBalloon()], score: 0, popped: 0 });
    }, [createBoardBalloon]);

    const addBoardBalloon = useCallback(() => {
      const balloon = createBoardBalloon();
      const colorSample = Math.random();
      setBoard((previous) => {
        const next = addBalloon(previous.balloons, bounds, {
          balloon,
          colors,
          resolvedMode,
          rng: () => colorSample,
        });
        return next === previous.balloons ? previous : { ...previous, balloons: next };
      });
    }, [bounds, colors, createBoardBalloon, resolvedMode]);

    useImperativeHandle(
      ref,
      () => ({
        addBalloon: addBoardBalloon,
        resetBalloons: resetBoard,
        getBalloonCount: () => balloons.length,
      }),
      [addBoardBalloon, balloons.length, resetBoard],
    );

    const handleBalloonPress = (balloonId: string, event: GestureResponderEvent) => {
      const nativeEvent = event?.nativeEvent as GestureResponderEvent['nativeEvent'] & {
        detail?: number;
      };
      const touchStart = touchStartRef.current;
      touchStartRef.current = null;
      // Keyboard and assistive activations may have no pointer coordinates.
      const pointerStart =
        touchStart?.balloonId === balloonId &&
        nativeEvent?.detail !== 0 &&
        Number.isFinite(nativeEvent?.pageX) &&
        Number.isFinite(nativeEvent?.pageY)
          ? touchStart
          : null;
      const deltaX = pointerStart ? nativeEvent.pageX - pointerStart.pageX : 0;
      const deltaY = pointerStart ? nativeEvent.pageY - pointerStart.pageY : 0;
      const durationMs = pointerStart ? Date.now() - pointerStart.startedAt : 0;
      const isFlick =
        durationMs <= MAX_FLICK_DURATION_MS && Math.hypot(deltaX, deltaY) >= MIN_FLICK_DISTANCE;

      setBoard((previous) => {
        const balloon = previous.balloons.find((current) => current.id === balloonId);
        if (!balloon) return previous;

        let lifted: KeepyUppyBalloon;
        if (!motionEnabled) {
          lifted = moveStillBalloon(balloon, bounds);
        } else if (isFlick) {
          lifted = flickBalloon(balloon, deltaX, deltaY, durationMs);
        } else {
          lifted = tapBalloon(
            balloon,
            balloon.x + (pointerStart?.offsetX ?? 0),
            balloon.y + (pointerStart?.offsetY ?? 0),
            easyMode,
          );
        }
        return {
          ...previous,
          balloons: previous.balloons.map((current) => (current === balloon ? lifted : current)),
          score: previous.score + 1,
        };
      });
      onBalloonTapRef.current?.();
    };

    return (
      <View style={[styles.board, { width: bounds.width, height: bounds.height }]}>
        <View pointerEvents='none' style={StyleSheet.absoluteFill}>
          <Svg width={bounds.width} height={bounds.height}>
            {isDark ? (
              <>
                {/* Quiet evening: a warm oat crescent moon and three tiny matte stars. */}
                <Path d={scene.moon} fill={moonFill} opacity={0.72} />
                {scene.stars.map((star, index) => (
                  <Circle
                    key={`star-${index}`}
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
                {/* Soft matte honey sun inside a translucent warm halo — no hard ring. */}
                <Circle
                  cx={scene.sun.x}
                  cy={scene.sun.y}
                  r={scene.sun.r * 1.65}
                  fill={sunFill}
                  opacity={0.4}
                />
                <Circle cx={scene.sun.x} cy={scene.sun.y} r={scene.sun.r} fill={sunFill} />
                <Path d={scene.sunShade} fill={sunInk} opacity={0.12} />
              </>
            )}
            {scene.clouds.map((cloud, index) => (
              <Path
                key={`cloud-${index}`}
                d={cloud.d}
                fill={paper}
                opacity={cloud.opacity * (isDark ? 0.22 : 0.78)}
              />
            ))}
            {/* Two rolling moss hills with a few tiny meadow blossoms. */}
            <Path d={scene.backHill} fill={meadow} />
            <Path d={scene.backHill} fill={meadowInk} opacity={isDark ? 0.12 : 0.16} />
            <Path d={scene.frontHill} fill={meadow} />
            <Path d={scene.frontHillWash} fill={paper} opacity={isDark ? 0.06 : 0.22} />
            {scene.blossoms.map((blossom, index) => (
              <React.Fragment key={`blossom-${index}`}>
                <Circle
                  cx={blossom.x}
                  cy={blossom.y}
                  r={blossom.kind === 'honey' ? 3 : 2.4}
                  fill={blossom.kind === 'honey' ? sunFill : paper}
                  opacity={isDark ? 0.6 : 0.9}
                />
                {blossom.kind === 'honey' ? (
                  <Circle cx={blossom.x} cy={blossom.y} r={1.1} fill={sunInk} opacity={0.45} />
                ) : null}
              </React.Fragment>
            ))}
          </Svg>
        </View>
        {balloons.map((balloon, index) => {
          const balloonW = balloon.radius * BALLOON_WIDTH_RATIO;
          const balloonH = balloon.radius * BALLOON_HEIGHT_RATIO;
          const art = createBalloonArt(balloonW, balloonH);
          return (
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
              onPressIn={(event) => {
                const { pageX, pageY, locationX, locationY } = event.nativeEvent;
                touchStartRef.current =
                  Number.isFinite(pageX) && Number.isFinite(pageY)
                    ? {
                        balloonId: balloon.id,
                        pageX,
                        pageY,
                        offsetX: Number.isFinite(locationX) ? locationX - balloonW / 2 : 0,
                        offsetY: Number.isFinite(locationY) ? locationY - balloonH / 2 : 0,
                        startedAt: Date.now(),
                      }
                    : null;
              }}
              onPress={(event) => handleBalloonPress(balloon.id, event)}
              style={[
                styles.balloonHitArea,
                {
                  left: balloon.x - balloonW / 2,
                  top: balloon.y - balloonH / 2,
                  width: balloonW,
                  height: balloonH + BALLOON_KNOT_HEIGHT + BALLOON_STRING_HEIGHT,
                  opacity: allowPopping && balloon.groundedAt !== null ? 0.72 : 1,
                },
              ]}
            >
              <View pointerEvents='none' style={styles.balloonArtwork}>
                <Svg
                  width={balloonW}
                  height={balloonH + BALLOON_KNOT_HEIGHT + BALLOON_STRING_HEIGHT}
                >
                  {/* A relaxed, gently curving string and a soft rounded knot. */}
                  <Path
                    d={art.string}
                    fill='none'
                    stroke={stringInk}
                    strokeWidth={1.4}
                    strokeLinecap='round'
                    opacity={0.75}
                  />
                  <Path d={art.knot} fill={balloon.color} />
                  <Path d={art.knot} fill={balloonShadeInk} opacity={0.14} />
                  {/* Plump matte gouache teardrop: tonal shade below, a cream sheen above. */}
                  <Path d={art.body} fill={balloon.color} />
                  <Path d={art.shade} fill={balloonShadeInk} opacity={0.12} />
                  <Path d={art.sheen} fill={paper} opacity={isDark ? 0.32 : 0.5} />
                </Svg>
              </View>
            </Pressable>
          );
        })}
      </View>
    );
  },
);

// Pebble & Paper sky well: a matte sea-glass sky by day (quiet dusk tint in Dusk). The sun or
// moon, clouds and meadow are painted in the SVG scene above; balloons are SVG gouache art.
// Every tone comes from the active palette, with legacy fallbacks for partial test themes.
const createStyles = (colors: ThemeColors, isDark: boolean) => {
  const sky = isDark
    ? (colors.dusk ?? colors.lavender ?? colors.sunken ?? colors.background)
    : (colors.sea ?? colors.sky ?? colors.surfaceGame ?? colors.background);
  return StyleSheet.create({
    board: {
      borderRadius: Radius.well,
      overflow: 'hidden',
      backgroundColor: sky,
      position: 'relative',
    },
    balloonHitArea: {
      position: 'absolute',
    },
    balloonArtwork: {
      flex: 1,
    },
  });
};
