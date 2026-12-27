import React, { useEffect, useMemo, useRef } from 'react';
import {
  Animated,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  type GestureResponderEvent,
  type ViewStyle,
} from 'react-native';
import Svg, { Circle, G, Line, Path, Rect } from 'react-native-svg';
import { useTranslation } from 'react-i18next';
import { CALM_EASING } from '../ui/animations';
import { FontFamily } from '../ui/fonts';
import { HitTarget, Motion, Radius, Space, TypeStyle } from '../ui/tokens';
import {
  BACKGROUND_SPECKS,
  computeConstellationFrame,
  createFourPointStarPath,
  getConnectedSegments,
  getConstellationProgress,
  projectConstellationStars,
  type ConstellationDefinition,
  type FreeStar,
  type StarDotsPlayMode,
} from '../utils/starDotsLogic';
import { useThemeColors } from '../utils/theme';

export interface StarDotsBoardProps {
  width: number;
  height: number;
  mode: StarDotsPlayMode;
  constellation: ConstellationDefinition;
  connectedCount: number;
  isComplete: boolean;
  nudged: boolean;
  nudgeNonce: number;
  freeStars: readonly FreeStar[];
  reducedMotion: boolean;
  onTapStar: (index: number) => void;
  onAddFreeStar: (x: number, y: number) => void;
  onAddFreeStarAccessible: () => void;
  accessibilityLabel: string;
}

const webNoSelect: ViewStyle | undefined =
  Platform.OS === 'web' ? ({ userSelect: 'none' } as ViewStyle) : undefined;
const supportsNativeDriver = Platform.OS !== 'web';
const STAR_HIT_SIZE = HitTarget.min;

const clampHitOrigin = (center: number, maxExtent: number): number =>
  Math.max(0, Math.min(Math.max(0, maxExtent - STAR_HIT_SIZE), center - STAR_HIT_SIZE / 2));

export const StarDotsBoard: React.FC<StarDotsBoardProps> = ({
  width,
  height,
  mode,
  constellation,
  connectedCount,
  isComplete,
  nudged,
  nudgeNonce,
  freeStars,
  reducedMotion,
  onTapStar,
  onAddFreeStar,
  onAddFreeStarAccessible,
  accessibilityLabel,
}) => {
  const { colors, isDark } = useThemeColors();
  const { t } = useTranslation();

  // Gentle one-shot opacity transition when guiding back to the next star (0ms in Still mode).
  const nudgeOpacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!nudged) {
      nudgeOpacity.stopAnimation();
      nudgeOpacity.setValue(0);
      return;
    }
    if (reducedMotion) {
      nudgeOpacity.stopAnimation();
      nudgeOpacity.setValue(0.85);
      return;
    }
    nudgeOpacity.stopAnimation();
    nudgeOpacity.setValue(0.2);
    Animated.timing(nudgeOpacity, {
      toValue: 0.85,
      duration: Motion.duration,
      easing: CALM_EASING,
      useNativeDriver: supportsNativeDriver,
    }).start();
  }, [nudged, nudgeNonce, reducedMotion, nudgeOpacity]);

  const frame = useMemo(() => computeConstellationFrame(width, height), [width, height]);
  const projectedStars = useMemo(
    () => projectConstellationStars(constellation, width, height),
    [constellation, width, height],
  );
  const segments = useMemo(
    () => getConnectedSegments(projectedStars, connectedCount, constellation.closeLoop),
    [projectedStars, connectedCount, constellation.closeLoop],
  );
  const freeSegments = useMemo(
    () => getConnectedSegments(freeStars, freeStars.length, false),
    [freeStars],
  );
  const progress = getConstellationProgress(connectedCount, constellation.stars.length);

  // Calm matte sky tokens: every foreground/background pair stays >= WCAG AA across all 4 palettes.
  const skyFill = isDark ? colors.sunken : colors.dusk;
  const skyBorder =
    mode !== 'free' && isComplete ? colors.mossInk : isDark ? colors.dusk : colors.line;
  const innerRim = isDark ? colors.dusk : colors.surface;
  const lineColor =
    mode !== 'free' && isComplete ? colors.mossInk : isDark ? colors.honeyInk : colors.duskInk;
  const nextRingColor = isDark ? colors.honeyInk : colors.duskInk;
  const emptyHintInk = isDark ? colors.textLight : colors.duskInk;

  const silhouetteFill = isComplete ? colors.moss : isDark ? colors.dusk : colors.surface;
  const silhouetteStroke = isComplete ? colors.mossInk : colors.duskInk;
  const silhouetteFillOpacity = isComplete
    ? isDark
      ? 0.54
      : 0.62
    : progress > 0
      ? 0.08 + progress * 0.24
      : 0.05;
  const silhouetteStrokeOpacity = isComplete ? 0.85 : progress > 0 ? 0.14 + progress * 0.34 : 0.09;

  const handleFreeSkyPress = (event: GestureResponderEvent) => {
    const e = event?.nativeEvent as
      | (GestureResponderEvent['nativeEvent'] & { offsetX?: number; offsetY?: number })
      | undefined;
    const x = e?.locationX ?? e?.offsetX;
    const y = e?.locationY ?? e?.offsetY;
    if (
      typeof x === 'number' &&
      typeof y === 'number' &&
      Number.isFinite(x) &&
      Number.isFinite(y)
    ) {
      onAddFreeStar(x, y);
      return;
    }
    onAddFreeStarAccessible();
  };

  const silhouetteTransform = `translate(${frame.offsetX.toFixed(1)}, ${frame.offsetY.toFixed(1)}) scale(${frame.scale.toFixed(4)})`;

  const nextStarPoint =
    mode !== 'free' && !isComplete && connectedCount < projectedStars.length
      ? projectedStars[connectedCount]
      : null;

  return (
    <View
      style={[
        styles.container,
        {
          width,
          height,
          backgroundColor: skyFill,
          borderColor: skyBorder,
        },
        webNoSelect,
      ]}
      testID='star-dots-board'
      accessibilityLabel={accessibilityLabel}
    >
      <View style={StyleSheet.absoluteFillObject} pointerEvents='none' accessible={false}>
        <Svg width={width} height={height} pointerEvents='none' accessible={false}>
          {/* Quiet twilight sky bed */}
          <Rect x='0' y='0' width={width} height={height} fill={skyFill} />
          <Rect
            x='6'
            y='6'
            width={Math.max(0, width - 12)}
            height={Math.max(0, height - 12)}
            rx='20'
            ry='20'
            fill='none'
            stroke={innerRim}
            strokeOpacity={isDark ? 0.72 : 0.45}
            strokeWidth='1.5'
          />

          {/* Subtle matte background star specks (never flashing or twinkling) */}
          <G testID='star-dots-specks'>
            {BACKGROUND_SPECKS.map((speck, idx) => (
              <Circle
                key={idx}
                cx={(speck.x * width).toFixed(1)}
                cy={(speck.y * height).toFixed(1)}
                r={speck.r}
                fill={colors.duskInk}
                opacity={speck.opacity * (isDark ? 0.42 : 0.28)}
              />
            ))}
          </G>

          {mode !== 'free' ? (
            <>
              {/* Soft silhouette emerging as stars are connected */}
              <G testID='star-dots-silhouette' transform={silhouetteTransform}>
                <Path
                  d={constellation.silhouettePath}
                  fill={silhouetteFill}
                  fillOpacity={silhouetteFillOpacity}
                  stroke={silhouetteStroke}
                  strokeOpacity={silhouetteStrokeOpacity}
                  strokeWidth={2 / frame.scale}
                  strokeLinecap='round'
                  strokeLinejoin='round'
                />
                {constellation.detailPath && (progress >= 0.45 || isComplete) ? (
                  <Path
                    d={constellation.detailPath}
                    fill='none'
                    stroke={silhouetteStroke}
                    strokeOpacity={isComplete ? 0.72 : 0.34}
                    strokeWidth={1.6 / frame.scale}
                    strokeLinecap='round'
                    strokeLinejoin='round'
                  />
                ) : null}
              </G>

              {/* Connected constellation lines */}
              <G testID='star-dots-lines'>
                {segments.map((segment, idx) => (
                  <G key={idx}>
                    <Line
                      x1={segment.from.x}
                      y1={segment.from.y}
                      x2={segment.to.x}
                      y2={segment.to.y}
                      stroke={lineColor}
                      strokeOpacity={0.18}
                      strokeWidth={6}
                      strokeLinecap='round'
                    />
                    <Line
                      x1={segment.from.x}
                      y1={segment.from.y}
                      x2={segment.to.x}
                      y2={segment.to.y}
                      stroke={lineColor}
                      strokeWidth={2.8}
                      strokeLinecap='round'
                    />
                  </G>
                ))}
              </G>

              {/* Star medallions */}
              <G testID='star-dots-stars'>
                {projectedStars.map((point, index) => {
                  const isConnected = index < connectedCount;
                  const isNext = !isComplete && index === connectedCount;
                  const radius =
                    mode === 'numbers'
                      ? isConnected || isNext
                        ? 16
                        : 14
                      : isNext
                        ? 14
                        : isConnected
                          ? 12
                          : 9;
                  const fill = isComplete
                    ? colors.moss
                    : isConnected
                      ? colors.honey
                      : colors.surface;
                  const stroke = isComplete
                    ? colors.mossInk
                    : isConnected
                      ? colors.honeyInk
                      : isNext
                        ? nextRingColor
                        : colors.outline;
                  const strokeWidth = isConnected || isNext ? 2.2 : 1.5;
                  const dotInk = isComplete ? colors.mossInk : colors.honeyInk;

                  return (
                    <G key={index}>
                      {isNext ? (
                        <Circle
                          cx={point.x}
                          cy={point.y}
                          r={radius + 7}
                          fill='none'
                          stroke={nextRingColor}
                          strokeWidth={nudged ? 2.6 : 1.8}
                          strokeDasharray='5 4'
                        />
                      ) : null}
                      <Circle
                        cx={point.x}
                        cy={point.y}
                        r={radius}
                        fill={fill}
                        stroke={stroke}
                        strokeWidth={strokeWidth}
                      />
                      {mode === 'dots' ? (
                        isConnected ? (
                          <Path
                            d={createFourPointStarPath(point.x, point.y, 7.2, 3)}
                            fill={dotInk}
                          />
                        ) : isNext ? (
                          <Circle cx={point.x} cy={point.y} r={4.5} fill={nextRingColor} />
                        ) : (
                          <Circle cx={point.x} cy={point.y} r={2.6} fill={colors.outline} />
                        )
                      ) : null}
                    </G>
                  );
                })}
              </G>
            </>
          ) : (
            <>
              {/* Free sky lines */}
              <G testID='star-dots-free-lines'>
                {freeSegments.map((segment, idx) => (
                  <G key={idx}>
                    <Line
                      x1={segment.from.x}
                      y1={segment.from.y}
                      x2={segment.to.x}
                      y2={segment.to.y}
                      stroke={lineColor}
                      strokeOpacity={0.18}
                      strokeWidth={6}
                      strokeLinecap='round'
                    />
                    <Line
                      x1={segment.from.x}
                      y1={segment.from.y}
                      x2={segment.to.x}
                      y2={segment.to.y}
                      stroke={lineColor}
                      strokeWidth={2.6}
                      strokeLinecap='round'
                    />
                  </G>
                ))}
              </G>

              {/* Free sky stars */}
              <G testID='star-dots-free-stars'>
                {freeStars.map((star, index) => {
                  const isLatest = index === freeStars.length - 1;
                  return (
                    <G key={star.id} testID={`star-dots-free-star-${index}`}>
                      {isLatest ? (
                        <Circle
                          cx={star.x}
                          cy={star.y}
                          r={star.size + 8}
                          fill='none'
                          stroke={nextRingColor}
                          strokeWidth={1.6}
                          strokeDasharray='4 4'
                        />
                      ) : null}
                      <Circle
                        cx={star.x}
                        cy={star.y}
                        r={star.size + 3}
                        fill={colors.honey}
                        stroke={colors.honeyInk}
                        strokeWidth={1.8}
                      />
                      <Path
                        d={createFourPointStarPath(
                          star.x,
                          star.y,
                          star.size * 0.78,
                          star.size * 0.32,
                        )}
                        fill={colors.honeyInk}
                      />
                    </G>
                  );
                })}
              </G>
            </>
          )}
        </Svg>
      </View>

      {/* Calm soft focus halo around the expected star after a gentle nudge */}
      {nextStarPoint && nudged ? (
        <Animated.View
          pointerEvents='none'
          accessibilityElementsHidden
          importantForAccessibility='no-hide-descendants'
          testID='star-dots-nudge-ring'
          style={[
            styles.nudgeRing,
            {
              left: nextStarPoint.x - 28,
              top: nextStarPoint.y - 28,
              borderColor: nextRingColor,
              opacity: nudgeOpacity,
            },
          ]}
        />
      ) : null}

      {/* Interactive hit targets */}
      {mode !== 'free' ? (
        <View style={StyleSheet.absoluteFillObject} pointerEvents='box-none'>
          {projectedStars.map((point, index) => {
            const isConnected = index < connectedCount;
            const isNext = !isComplete && index === connectedCount;
            const number = index + 1;
            const labelColor = isComplete
              ? colors.mossInk
              : isConnected
                ? colors.honeyInk
                : isNext
                  ? colors.text
                  : colors.textLight;

            return (
              <Pressable
                key={index}
                testID={`star-dot-${index}`}
                onPress={() => onTapStar(index)}
                accessibilityRole='button'
                accessibilityLabel={t(
                  isConnected
                    ? 'games.starDots.starConnectedLabel'
                    : isNext
                      ? 'games.starDots.starNextLabel'
                      : 'games.starDots.starWaitingLabel',
                  { number },
                )}
                accessibilityHint={isNext ? t('games.starDots.starNextHint') : undefined}
                accessibilityState={{ selected: isConnected }}
                style={[
                  styles.starHitTarget,
                  {
                    left: clampHitOrigin(point.x, width),
                    top: clampHitOrigin(point.y, height),
                  },
                ]}
              >
                {mode === 'numbers' ? (
                  <Text style={[styles.starNumber, { color: labelColor }]}>{number}</Text>
                ) : null}
              </Pressable>
            );
          })}
        </View>
      ) : (
        <Pressable
          testID='star-dots-free-surface'
          onPress={handleFreeSkyPress}
          accessibilityRole='button'
          accessibilityLabel={accessibilityLabel}
          accessibilityHint={t('games.starDots.freeSkyHint')}
          style={styles.freeSurface}
        >
          {freeStars.length === 0 ? (
            <View style={styles.emptyFreeHint} pointerEvents='none'>
              <Text style={[TypeStyle.body, styles.emptyFreeText, { color: emptyHintInk }]}>
                {t('games.starDots.emptyFreeSky')}
              </Text>
            </View>
          ) : null}
        </Pressable>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    borderRadius: Radius.well,
    borderWidth: 2,
    overflow: 'hidden',
    position: 'relative',
  },
  starHitTarget: {
    position: 'absolute',
    width: STAR_HIT_SIZE,
    height: STAR_HIT_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  starNumber: {
    fontFamily: FontFamily.semiBold,
    fontSize: 15,
    lineHeight: 18,
    textAlign: 'center',
  },
  nudgeRing: {
    position: 'absolute',
    width: 56,
    height: 56,
    borderRadius: Radius.full,
    borderWidth: 2.5,
  },
  freeSurface: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyFreeHint: {
    paddingHorizontal: Space.lg,
  },
  emptyFreeText: {
    textAlign: 'center',
  },
});
