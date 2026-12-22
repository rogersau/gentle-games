import React, { useMemo, useRef, useState } from 'react';
import {
  PanResponder,
  Platform,
  StyleSheet,
  View,
  type GestureResponderEvent,
  type ViewStyle,
} from 'react-native';
import Svg, { Circle, Defs, G, Path, Pattern, Rect } from 'react-native-svg';
import type { ZenSandRakeSize } from '../games/settings';
import type { ThemeColors } from '../types';
import { Radius } from '../ui/tokens';
import { webGameDragSurface } from '../utils/pwaInteractionGuards';
import { useThemeColors } from '../utils/theme';
import {
  appendPointIfFarEnough,
  buildParallelStrokePaths,
  clampToTray,
  createOrganicPebblePath,
  distanceBetween,
  findStoneAtPoint,
  RAKE_TINE_OFFSETS,
  type ZenPoint,
  type ZenRakeStroke,
  type ZenRipple,
  type ZenStone,
  type ZenStoneTint,
} from '../utils/zenSandLogic';

export type ZenSandMode = 'rake' | 'pebble';

interface ZenSandBoardProps {
  width: number;
  height: number;
  mode: ZenSandMode;
  rakeSize: ZenSandRakeSize;
  stoneTint: ZenStoneTint;
  removeMode: boolean;
  strokes: readonly ZenRakeStroke[];
  ripples: readonly ZenRipple[];
  stones: readonly ZenStone[];
  onCommitStroke: (points: ZenPoint[]) => void;
  onAddRipple: (x: number, y: number) => void;
  onAddStone: (x: number, y: number) => void;
  onMoveStone: (stoneId: string, x: number, y: number) => void;
  onRemoveStone: (stoneId: string) => void;
  onRakeMove?: () => void;
  accessibilityLabel: string;
}

const TAP_THRESHOLD = 9;
const webNoTouchAction: ViewStyle | undefined =
  Platform.OS === 'web' ? ({ touchAction: 'none', userSelect: 'none' } as ViewStyle) : undefined;

const resolveStonePalette = (
  tint: ZenStoneTint,
  colors: ThemeColors,
): { fill: string; edge: string; highlight: string } => {
  switch (tint) {
    case 'moss':
      return { fill: colors.moss, edge: colors.mossInk, highlight: colors.surface };
    case 'sea':
      return { fill: colors.sea, edge: colors.seaInk, highlight: colors.surface };
    case 'clay':
      return { fill: colors.clay, edge: colors.clayInk, highlight: colors.surface };
    case 'oat':
    default:
      return { fill: colors.mochi, edge: colors.outline, highlight: colors.mochiHighlight };
  }
};

export const ZenSandBoard: React.FC<ZenSandBoardProps> = ({
  width,
  height,
  mode,
  rakeSize,
  stoneTint,
  removeMode,
  strokes,
  ripples,
  stones,
  onCommitStroke,
  onAddRipple,
  onAddStone,
  onMoveStone,
  onRemoveStone,
  onRakeMove,
  accessibilityLabel,
}) => {
  const { colors, isDark } = useThemeColors();
  const [draftPoints, setDraftPoints] = useState<ZenPoint[]>([]);
  const [dragStone, setDragStone] = useState<{ id: string; x: number; y: number } | null>(null);

  const draftRef = useRef<ZenPoint[]>([]);
  const startPointRef = useRef<ZenPoint | null>(null);
  const draggingStoneIdRef = useRef<string | null>(null);

  const latestRef = useRef({
    width,
    height,
    mode,
    rakeSize,
    stoneTint,
    removeMode,
    stones,
    onCommitStroke,
    onAddRipple,
    onAddStone,
    onMoveStone,
    onRemoveStone,
    onRakeMove,
  });
  latestRef.current = {
    width,
    height,
    mode,
    rakeSize,
    stoneTint,
    removeMode,
    stones,
    onCommitStroke,
    onAddRipple,
    onAddStone,
    onMoveStone,
    onRemoveStone,
    onRakeMove,
  };

  const [panResponder] = useState(() => {
    const getPoint = (event: GestureResponderEvent): ZenPoint | null => {
      const touch = event?.nativeEvent?.changedTouches?.[0] ?? event?.nativeEvent;
      if (!touch || !Number.isFinite(touch.locationX) || !Number.isFinite(touch.locationY)) {
        return null;
      }
      const { width: w, height: h } = latestRef.current;
      return clampToTray({ x: touch.locationX, y: touch.locationY }, w, h, 10);
    };

    const clearActive = () => {
      draftRef.current = [];
      startPointRef.current = null;
      draggingStoneIdRef.current = null;
      setDraftPoints([]);
      setDragStone(null);
    };

    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (event) => {
        const pt = getPoint(event);
        if (!pt) return;
        const cur = latestRef.current;
        startPointRef.current = pt;

        if (cur.mode === 'rake') {
          draftRef.current = [pt];
          setDraftPoints([pt]);
          return;
        }

        const hit = findStoneAtPoint(cur.stones, pt.x, pt.y);
        if (cur.removeMode) {
          if (hit) cur.onRemoveStone(hit.id);
          return;
        }
        if (hit) {
          draggingStoneIdRef.current = hit.id;
          setDragStone({ id: hit.id, x: hit.x, y: hit.y });
        }
      },
      onPanResponderMove: (event) => {
        const pt = getPoint(event);
        if (!pt) return;
        const cur = latestRef.current;

        if (cur.mode === 'rake') {
          const next = appendPointIfFarEnough(draftRef.current, pt, 6);
          if (next.length !== draftRef.current.length) {
            draftRef.current = next;
            setDraftPoints(next);
            cur.onRakeMove?.();
          }
          return;
        }

        const activeStoneId = draggingStoneIdRef.current;
        if (activeStoneId) {
          const clamped = clampToTray(pt, cur.width, cur.height, 26);
          setDragStone({ id: activeStoneId, x: clamped.x, y: clamped.y });
        }
      },
      onPanResponderRelease: (event) => {
        const cur = latestRef.current;
        const pt = getPoint(event) ?? startPointRef.current;

        if (cur.mode === 'rake') {
          const raw = draftRef.current;
          const start = startPointRef.current;
          clearActive();
          if (raw.length >= 2 && start && pt && distanceBetween(start, pt) >= TAP_THRESHOLD) {
            cur.onCommitStroke(raw);
          } else if (pt) {
            cur.onAddRipple(pt.x, pt.y);
          }
          return;
        }

        const activeStoneId = draggingStoneIdRef.current;
        const start = startPointRef.current;
        clearActive();

        if (cur.removeMode) return;
        if (activeStoneId && pt) {
          cur.onMoveStone(activeStoneId, pt.x, pt.y);
        } else if (pt && start && distanceBetween(start, pt) < 24) {
          cur.onAddStone(pt.x, pt.y);
        }
      },
      onPanResponderTerminate: clearActive,
    });
  });

  const committedPaths = useMemo(
    () =>
      strokes.map((stroke) => ({
        id: stroke.id,
        paths: buildParallelStrokePaths(stroke.points, RAKE_TINE_OFFSETS[stroke.rakeSize]),
      })),
    [strokes],
  );

  const draftPaths = useMemo(
    () => buildParallelStrokePaths(draftPoints, RAKE_TINE_OFFSETS[rakeSize]),
    [draftPoints, rakeSize],
  );

  const displayedStones = useMemo(() => {
    if (!dragStone) return stones;
    return stones.map((s) =>
      s.id === dragStone.id ? { ...s, x: dragStone.x, y: dragStone.y } : s,
    );
  }, [stones, dragStone]);

  const grooveColor = colors.lip;
  const ridgeColor = colors.surface;
  const grainOpacity = isDark ? 0.14 : 0.18;

  return (
    <View
      style={[
        styles.container,
        { width, height, borderColor: colors.lip, backgroundColor: colors.background },
        webNoTouchAction,
      ]}
      testID='zen-sand-board'
      accessibilityLabel={accessibilityLabel}
    >
      <View style={StyleSheet.absoluteFillObject} pointerEvents='none' accessible={false}>
        <Svg width={width} height={height} pointerEvents='none' accessible={false}>
          <Defs>
            <Pattern id='zenSandGrain' width='20' height='20' patternUnits='userSpaceOnUse'>
              <Circle cx='4' cy='5' r='0.9' fill={colors.outline} opacity={grainOpacity} />
              <Circle cx='14' cy='12' r='0.8' fill={colors.outline} opacity={grainOpacity * 0.8} />
              <Circle cx='9' cy='17' r='0.75' fill={colors.surface} opacity={0.35} />
            </Pattern>
          </Defs>

          {/* Calm warm matte sand bed */}
          <Rect x='0' y='0' width={width} height={height} fill={colors.background} />
          <Rect x='0' y='0' width={width} height={height} fill='url(#zenSandGrain)' />
          {/* Quiet inner tray rim hairline */}
          <Rect
            x='6'
            y='6'
            width={Math.max(0, width - 12)}
            height={Math.max(0, height - 12)}
            rx='18'
            ry='18'
            fill='none'
            stroke={colors.line}
            strokeWidth='1.5'
          />

          {/* Concentric calm ripples */}
          <G testID='zen-sand-ripples'>
            {ripples.map((ripple) => (
              <G key={ripple.id}>
                {[1, 0.62].map((factor) => (
                  <G key={factor}>
                    <Circle
                      cx={ripple.cx}
                      cy={ripple.cy + 1.4}
                      r={ripple.radius * factor}
                      fill='none'
                      stroke={ridgeColor}
                      strokeOpacity={isDark ? 0.35 : 0.72}
                      strokeWidth='3'
                    />
                    <Circle
                      cx={ripple.cx}
                      cy={ripple.cy}
                      r={ripple.radius * factor}
                      fill='none'
                      stroke={grooveColor}
                      strokeOpacity={isDark ? 0.85 : 0.9}
                      strokeWidth='3'
                    />
                  </G>
                ))}
              </G>
            ))}
          </G>

          {/* Committed raked grooves */}
          <G testID='zen-sand-strokes'>
            {committedPaths.map(({ id, paths }) => (
              <G key={id}>
                {paths.map((d, idx) => (
                  <G key={idx}>
                    <Path
                      d={d}
                      fill='none'
                      stroke={ridgeColor}
                      strokeOpacity={isDark ? 0.34 : 0.78}
                      strokeWidth='5.5'
                      strokeLinecap='round'
                      strokeLinejoin='round'
                      transform='translate(0, 2)'
                    />
                    <Path
                      d={d}
                      fill='none'
                      stroke={grooveColor}
                      strokeOpacity={isDark ? 0.88 : 0.95}
                      strokeWidth='4.2'
                      strokeLinecap='round'
                      strokeLinejoin='round'
                    />
                    <Path
                      d={d}
                      fill='none'
                      stroke={colors.outline}
                      strokeOpacity={isDark ? 0.22 : 0.14}
                      strokeWidth='1.2'
                      strokeLinecap='round'
                      strokeLinejoin='round'
                    />
                  </G>
                ))}
              </G>
            ))}
          </G>

          {/* Live in-progress rake stroke */}
          {draftPaths.length > 0 && (
            <G testID='zen-sand-draft-stroke'>
              {draftPaths.map((d, idx) => (
                <G key={idx}>
                  <Path
                    d={d}
                    fill='none'
                    stroke={ridgeColor}
                    strokeOpacity={isDark ? 0.3 : 0.7}
                    strokeWidth='5.5'
                    strokeLinecap='round'
                    strokeLinejoin='round'
                    transform='translate(0, 2)'
                  />
                  <Path
                    d={d}
                    fill='none'
                    stroke={grooveColor}
                    strokeWidth='4.2'
                    strokeLinecap='round'
                    strokeLinejoin='round'
                  />
                </G>
              ))}
            </G>
          )}

          {/* Smooth matte river stones */}
          <G testID='zen-sand-stones'>
            {displayedStones.map((stone) => {
              const palette = resolveStonePalette(stone.tint, colors);
              const stonePath = createOrganicPebblePath(stone.rx, stone.ry, stone.shapeVariant);
              const hiPath = createOrganicPebblePath(
                stone.rx * 0.42,
                stone.ry * 0.28,
                stone.shapeVariant,
              );
              return (
                <G
                  key={stone.id}
                  testID={`zen-stone-${stone.id}`}
                  transform={`translate(${stone.x.toFixed(1)}, ${stone.y.toFixed(1)}) rotate(${stone.rotation})`}
                >
                  {/* Soft sand ring around resting stone */}
                  <Circle
                    cx='0'
                    cy='0'
                    r={Math.max(stone.rx, stone.ry) + 9}
                    fill='none'
                    stroke={grooveColor}
                    strokeOpacity={0.55}
                    strokeWidth='2'
                  />
                  {/* Flat 2.5px tonal bed lip (no blurred drop shadow) */}
                  <Path d={stonePath} fill={colors.lip} transform='translate(0, 2.5)' />
                  {/* Matte river stone face */}
                  <Path
                    d={stonePath}
                    fill={palette.fill}
                    stroke={palette.edge}
                    strokeOpacity={0.55}
                    strokeWidth='1.5'
                  />
                  {/* Quiet matte top highlight */}
                  <Path
                    d={hiPath}
                    fill={palette.highlight}
                    fillOpacity={isDark ? 0.24 : 0.42}
                    transform={`translate(${(-stone.rx * 0.2).toFixed(1)}, ${(-stone.ry * 0.28).toFixed(1)})`}
                  />
                </G>
              );
            })}
          </G>
        </Svg>
      </View>

      <View
        {...webGameDragSurface}
        collapsable={false}
        testID='zen-sand-touch-overlay'
        style={[styles.touchOverlay, webNoTouchAction]}
        {...panResponder.panHandlers}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    borderRadius: Radius.well,
    borderWidth: 2,
    overflow: 'hidden',
  },
  touchOverlay: StyleSheet.absoluteFillObject,
});
