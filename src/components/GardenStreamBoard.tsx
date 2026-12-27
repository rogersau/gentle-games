import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  PanResponder,
  Platform,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';
import Svg, { Circle, Ellipse, G, Path } from 'react-native-svg';
import { useTranslation } from 'react-i18next';
import type { TranslationKey } from '../i18n/types';
import type { ThemeColors } from '../types';
import { HitTarget, Lip, Motion, Radius, Space } from '../ui/tokens';
import {
  measureViewportRect,
  readWebViewportRect,
  resolveViewportPoint,
  WEB_DRAG_STYLE,
  type ViewportPoint,
  type ViewportRect,
} from '../utils/dragGeometry';
import {
  isRotatableInPuzzle,
  type FreeBuildTool,
  type GardenStreamBoardState,
  type GardenStreamMode,
  type StreamDirection,
  type StreamTile,
  type WaterFlowResult,
} from '../utils/gardenStreamLogic';
import { webGameDragSurface } from '../utils/pwaInteractionGuards';
import { useThemeColors } from '../utils/theme';

interface GardenStreamBoardProps {
  board: GardenStreamBoardState;
  flow: WaterFlowResult;
  mode: GardenStreamMode;
  freeBuildTool: FreeBuildTool;
  tileSize: number;
  transposed?: boolean;
  hintedIndex: number | null;
  reducedMotion: boolean;
  onTilePress: (index: number) => void;
  onTileSwipe?: (index: number, direction: 'cw' | 'ccw') => void;
  onPaintStreamStep?: (
    fromIndex: number,
    toIndex: number,
    fromFreshEntry: StreamDirection | null,
  ) => StreamDirection | null;
  accessibilityLabel: string;
}

const CALM_CURVE = Easing.bezier(...Motion.bezier);
const TILE_GAP = 4;
const BOARD_PADDING = Space.sm;
const BOARD_BORDER = 1.5;
const PAINT_DRAG_THRESHOLD = 10;
const SWIPE_ROTATE_THRESHOLD = 16;

const BLOSSOM_PETAL_CENTERS: readonly (readonly [number, number])[] = [
  [30, 21.8],
  [37.8, 27.5],
  [34.8, 36.6],
  [25.2, 36.6],
  [22.2, 27.5],
];

const isTileInteractive = (
  tile: StreamTile,
  mode: GardenStreamMode,
  freeBuildTool: FreeBuildTool,
): boolean => {
  if (mode === 'puzzles') {
    return isRotatableInPuzzle(tile);
  }
  if (tile.kind === 'spring') return false;
  if (freeBuildTool === 'change') return true;
  return tile.kind !== 'empty' && tile.kind !== 'decor-stone' && tile.kind !== 'decor-leaf';
};

const resolveTileStateKey = (
  tile: StreamTile,
  isWatered: boolean,
  isHinted: boolean,
): TranslationKey => {
  if (isHinted) return 'games.gardenStream.tileStates.hinted';
  if (tile.kind === 'bloom') {
    return isWatered
      ? 'games.gardenStream.tileStates.bloomed'
      : 'games.gardenStream.tileStates.bud';
  }
  if (
    tile.kind === 'spring' ||
    tile.kind === 'straight' ||
    tile.kind === 'elbow' ||
    tile.kind === 'tee'
  ) {
    return isWatered
      ? 'games.gardenStream.tileStates.watered'
      : 'games.gardenStream.tileStates.dry';
  }
  return 'games.gardenStream.tileStates.still';
};

interface TileArtworkProps {
  tile: StreamTile;
  index: number;
  isWatered: boolean;
  transposed: boolean;
  colors: ThemeColors;
  size: number;
}

const TRANSPOSE_MATRIX = 'matrix(0 1 1 0 0 0)';

const TileArtwork: React.FC<TileArtworkProps> = ({
  tile,
  index,
  isWatered,
  transposed,
  colors,
  size,
}) => {
  const bankColor = isWatered ? colors.seaInk : colors.outline;
  const bankOpacity = isWatered ? 0.9 : 0.45;
  const channelFill = isWatered ? colors.sea : colors.sunken;
  const rotateTransform = `rotate(${tile.rotation} 30 30)`;
  const channelTransform = transposed ? `${TRANSPOSE_MATRIX} ${rotateTransform}` : rotateTransform;

  return (
    <Svg width={size} height={size} viewBox='0 0 60 60' pointerEvents='none' accessible={false}>
      {tile.kind === 'empty' ? (
        <G>
          <Circle cx='22' cy='24' r='1.6' fill={colors.line} />
          <Circle cx='38' cy='28' r='1.4' fill={colors.line} />
          <Circle cx='29' cy='38' r='1.5' fill={colors.line} />
        </G>
      ) : null}

      {tile.kind === 'decor-stone' ? (
        <G>
          <Ellipse
            cx='25'
            cy='33'
            rx='11'
            ry='8'
            fill={colors.mochi}
            stroke={colors.outline}
            strokeWidth='1.5'
          />
          <Ellipse cx='23' cy='30' rx='4.5' ry='2.4' fill={colors.mochiHighlight} opacity={0.65} />
          <Ellipse
            cx='38'
            cy='26'
            rx='7'
            ry='5.5'
            fill={colors.mochiHighlight}
            stroke={colors.outline}
            strokeWidth='1.4'
          />
          <Circle
            cx='37'
            cy='37'
            r='3'
            fill={colors.moss}
            stroke={colors.mossInk}
            strokeWidth='1.1'
          />
        </G>
      ) : null}

      {tile.kind === 'decor-leaf' ? (
        <G>
          <Path
            d='M 18 39 C 17 25 27 17 41 18 C 42 32 32 42 18 39 Z'
            fill={colors.moss}
            stroke={colors.mossInk}
            strokeWidth='1.6'
            strokeLinejoin='round'
          />
          <Path
            d='M 20 37 Q 29 29 38 21'
            fill='none'
            stroke={colors.mossInk}
            strokeWidth='1.4'
            strokeLinecap='round'
          />
          <Path
            d='M 29 38 C 34 33 41 32 45 36 C 41 42 33 42 29 38 Z'
            fill={colors.moss}
            stroke={colors.mossInk}
            strokeWidth='1.3'
            strokeLinejoin='round'
          />
        </G>
      ) : null}

      {tile.kind === 'straight' ? (
        <G transform={channelTransform}>
          <Path
            d='M 0 30 L 60 30'
            fill='none'
            stroke={bankColor}
            strokeOpacity={bankOpacity}
            strokeWidth='22'
            strokeLinecap='butt'
          />
          <Path
            d='M 0 30 L 60 30'
            fill='none'
            stroke={channelFill}
            strokeWidth='18'
            strokeLinecap='butt'
          />
          {isWatered ? (
            <Path
              testID={`garden-stream-water-${index}`}
              d='M 4 30 L 56 30'
              fill='none'
              stroke={colors.seaInk}
              strokeWidth='3'
              strokeDasharray='5 5'
              strokeLinecap='round'
            />
          ) : null}
        </G>
      ) : null}

      {tile.kind === 'elbow' ? (
        <G transform={channelTransform}>
          <Path
            d='M 30 0 A 30 30 0 0 0 60 30'
            fill='none'
            stroke={bankColor}
            strokeOpacity={bankOpacity}
            strokeWidth='22'
            strokeLinecap='butt'
          />
          <Path
            d='M 30 0 A 30 30 0 0 0 60 30'
            fill='none'
            stroke={channelFill}
            strokeWidth='18'
            strokeLinecap='butt'
          />
          {isWatered ? (
            <Path
              testID={`garden-stream-water-${index}`}
              d='M 30 0 A 30 30 0 0 0 60 30'
              fill='none'
              stroke={colors.seaInk}
              strokeWidth='3'
              strokeDasharray='5 5'
              strokeDashoffset='2'
              strokeLinecap='round'
            />
          ) : null}
        </G>
      ) : null}

      {tile.kind === 'tee' ? (
        <G transform={channelTransform}>
          <Path
            d='M 0 30 L 60 30'
            fill='none'
            stroke={bankColor}
            strokeOpacity={bankOpacity}
            strokeWidth='22'
            strokeLinecap='butt'
          />
          <Path
            d='M 30 30 L 30 60'
            fill='none'
            stroke={bankColor}
            strokeOpacity={bankOpacity}
            strokeWidth='22'
            strokeLinecap='butt'
          />
          <Path
            d='M 0 30 L 60 30'
            fill='none'
            stroke={channelFill}
            strokeWidth='18'
            strokeLinecap='butt'
          />
          <Path
            d='M 30 30 L 30 60'
            fill='none'
            stroke={channelFill}
            strokeWidth='18'
            strokeLinecap='butt'
          />
          <Circle cx='30' cy='30' r='9' fill={channelFill} />
          {isWatered ? (
            <G testID={`garden-stream-water-${index}`}>
              <Path
                d='M 4 30 L 56 30'
                fill='none'
                stroke={colors.seaInk}
                strokeWidth='3'
                strokeDasharray='5 5'
                strokeLinecap='round'
              />
              <Path
                d='M 30 34 L 30 56'
                fill='none'
                stroke={colors.seaInk}
                strokeWidth='3'
                strokeDasharray='5 5'
                strokeLinecap='round'
              />
              <Circle cx='30' cy='30' r='2.2' fill={colors.seaInk} />
            </G>
          ) : null}
        </G>
      ) : null}

      {tile.kind === 'spring' ? (
        <G transform={channelTransform}>
          <Path
            d='M 30 30 L 60 30'
            fill='none'
            stroke={colors.seaInk}
            strokeOpacity={0.9}
            strokeWidth='22'
            strokeLinecap='butt'
          />
          <Path
            d='M 30 30 L 60 30'
            fill='none'
            stroke={colors.sea}
            strokeWidth='18'
            strokeLinecap='butt'
          />
          <Path
            testID={`garden-stream-water-${index}`}
            d='M 42 30 L 56 30'
            fill='none'
            stroke={colors.seaInk}
            strokeWidth='3'
            strokeDasharray='4 4'
            strokeLinecap='round'
          />
          <Circle
            cx='27'
            cy='30'
            r='16'
            fill={colors.mochi}
            stroke={colors.seaInk}
            strokeWidth='2'
          />
          <Circle cx='27' cy='30' r='11.5' fill={colors.sea} />
          <Circle cx='27' cy='30' r='6.5' fill='none' stroke={colors.seaInk} strokeWidth='1.8' />
          <Circle cx='27' cy='30' r='2.5' fill={colors.seaInk} />
        </G>
      ) : null}

      {tile.kind === 'bloom' ? (
        <G>
          <G transform={channelTransform}>
            <Path
              d='M 0 30 L 30 30'
              fill='none'
              stroke={bankColor}
              strokeOpacity={bankOpacity}
              strokeWidth='22'
              strokeLinecap='butt'
            />
            <Path
              d='M 0 30 L 30 30'
              fill='none'
              stroke={channelFill}
              strokeWidth='18'
              strokeLinecap='butt'
            />
            {isWatered ? (
              <Path
                testID={`garden-stream-water-${index}`}
                d='M 4 30 L 18 30'
                fill='none'
                stroke={colors.seaInk}
                strokeWidth='3'
                strokeDasharray='4 4'
                strokeLinecap='round'
              />
            ) : null}
          </G>
          {isWatered ? (
            <G testID={`garden-stream-bloom-open-${index}`}>
              <Circle
                cx='30'
                cy='30'
                r='16'
                fill={colors.moss}
                stroke={colors.mossInk}
                strokeWidth='2'
              />
              {BLOSSOM_PETAL_CENTERS.map(([cx, cy], petalIndex) => (
                <Circle
                  key={petalIndex}
                  cx={cx}
                  cy={cy}
                  r='5.4'
                  fill={colors.honey}
                  stroke={colors.honeyInk}
                  strokeWidth='1.5'
                />
              ))}
              <Circle
                cx='30'
                cy='30'
                r='4.8'
                fill={colors.moss}
                stroke={colors.mossInk}
                strokeWidth='1.8'
              />
              <Circle cx='30' cy='30' r='2' fill={colors.honeyInk} />
            </G>
          ) : (
            <G testID={`garden-stream-bloom-bud-${index}`}>
              <Circle
                cx='30'
                cy='30'
                r='13.5'
                fill={colors.surface}
                stroke={colors.outline}
                strokeWidth='1.8'
              />
              <Ellipse
                cx='24.5'
                cy='35'
                rx='5.2'
                ry='2.8'
                transform='rotate(-25 24.5 35)'
                fill={colors.moss}
                stroke={colors.mossInk}
                strokeWidth='1.3'
              />
              <Ellipse
                cx='35.5'
                cy='35'
                rx='5.2'
                ry='2.8'
                transform='rotate(25 35.5 35)'
                fill={colors.moss}
                stroke={colors.mossInk}
                strokeWidth='1.3'
              />
              <Path
                d='M 30 19.5 C 34.8 24.5 35.2 31 30 34.8 C 24.8 31 25.2 24.5 30 19.5 Z'
                fill={colors.sunken}
                stroke={colors.outline}
                strokeWidth='1.8'
                strokeLinejoin='round'
              />
              <Path
                d='M 30 22.5 L 30 31.8'
                stroke={colors.outline}
                strokeWidth='1.3'
                strokeLinecap='round'
              />
            </G>
          )}
        </G>
      ) : null}
    </Svg>
  );
};

export const GardenStreamBoard: React.FC<GardenStreamBoardProps> = ({
  board,
  flow,
  mode,
  freeBuildTool,
  tileSize,
  transposed = false,
  hintedIndex,
  reducedMotion,
  onTilePress,
  onTileSwipe,
  onPaintStreamStep,
  accessibilityLabel,
}) => {
  const { colors } = useThemeColors();
  const { t } = useTranslation();
  const [waterShimmer] = useState(() => new Animated.Value(0));
  const boardViewRef = useRef<View | null>(null);
  const boardRectRef = useRef<ViewportRect | null>(null);
  const lastPaintIndexRef = useRef<number | null>(null);
  const freshEntryRef = useRef<StreamDirection | null>(null);
  const swipeStartIndexRef = useRef<number | null>(null);
  const swipeHandledRef = useRef(false);

  const resolvedTileSize = Math.max(HitTarget.min, Math.floor(tileSize));
  const innerSvgSize = Math.max(40, resolvedTileSize - 4);
  const displayCols = transposed ? board.rows : board.cols;
  const displayRows = transposed ? board.cols : board.rows;

  const latestRef = useRef({
    board,
    mode,
    freeBuildTool,
    transposed,
    resolvedTileSize,
    displayCols,
    displayRows,
    onTilePress,
    onTileSwipe,
    onPaintStreamStep,
  });
  latestRef.current = {
    board,
    mode,
    freeBuildTool,
    transposed,
    resolvedTileSize,
    displayCols,
    displayRows,
    onTilePress,
    onTileSwipe,
    onPaintStreamStep,
  };

  const refreshBoardRect = () => {
    const webRect = readWebViewportRect(boardViewRef.current);
    if (webRect) {
      boardRectRef.current = webRect;
      return webRect;
    }
    measureViewportRect(boardViewRef.current, (rect) => {
      if (rect) boardRectRef.current = rect;
    });
    return boardRectRef.current;
  };

  const findTileIndexAtPoint = (point: ViewportPoint | null): number | null => {
    if (!point) return null;
    const rect = readWebViewportRect(boardViewRef.current) ?? boardRectRef.current;
    if (!rect) return null;
    const cur = latestRef.current;
    const localX = point.x - rect.x - BOARD_PADDING - BOARD_BORDER;
    const localY = point.y - rect.y - BOARD_PADDING - BOARD_BORDER;
    const stride = cur.resolvedTileSize + TILE_GAP;
    const displayCol = Math.floor(localX / stride);
    const displayRow = Math.floor(localY / stride);
    if (
      displayCol < 0 ||
      displayCol >= cur.displayCols ||
      displayRow < 0 ||
      displayRow >= cur.displayRows
    ) {
      return null;
    }
    const logicalRow = cur.transposed ? displayCol : displayRow;
    const logicalCol = cur.transposed ? displayRow : displayCol;
    const index = logicalRow * cur.board.cols + logicalCol;
    return index >= 0 && index < cur.board.tiles.length ? index : null;
  };

  const [panResponder] = useState(() => {
    const resetGesture = () => {
      lastPaintIndexRef.current = null;
      freshEntryRef.current = null;
      swipeStartIndexRef.current = null;
      swipeHandledRef.current = false;
    };

    return PanResponder.create({
      onStartShouldSetPanResponder: () => false,
      onMoveShouldSetPanResponderCapture: (event, gesture) => {
        if (gesture.numberActiveTouches > 1) return false;
        const cur = latestRef.current;
        const dist = Math.hypot(gesture.dx, gesture.dy);
        if (cur.mode === 'free-build' && cur.freeBuildTool === 'change' && cur.onPaintStreamStep) {
          return dist >= PAINT_DRAG_THRESHOLD;
        }
        if (dist < SWIPE_ROTATE_THRESHOLD) return false;
        refreshBoardRect();
        const startPoint: ViewportPoint = { x: gesture.x0, y: gesture.y0 };
        const hitIndex =
          findTileIndexAtPoint(startPoint) ??
          findTileIndexAtPoint(resolveViewportPoint(event, gesture));
        if (hitIndex === null) return false;
        const tile = cur.board.tiles[hitIndex];
        return Boolean(tile && isTileInteractive(tile, cur.mode, cur.freeBuildTool));
      },
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (event, gesture) => {
        resetGesture();
        refreshBoardRect();
        const startPoint: ViewportPoint = { x: gesture.x0, y: gesture.y0 };
        const hitIndex =
          findTileIndexAtPoint(startPoint) ??
          findTileIndexAtPoint(resolveViewportPoint(event, gesture));
        lastPaintIndexRef.current = hitIndex;
        swipeStartIndexRef.current = hitIndex;
      },
      onPanResponderMove: (event, gesture) => {
        const cur = latestRef.current;
        if (cur.mode === 'free-build' && cur.freeBuildTool === 'change' && cur.onPaintStreamStep) {
          const point = resolveViewportPoint(event, gesture);
          const nextIndex = findTileIndexAtPoint(point);
          if (nextIndex === null) return;
          if (lastPaintIndexRef.current === null) {
            lastPaintIndexRef.current = nextIndex;
            freshEntryRef.current = null;
            return;
          }
          if (nextIndex === lastPaintIndexRef.current) return;
          const prevTile = cur.board.tiles[lastPaintIndexRef.current];
          const nextTile = cur.board.tiles[nextIndex];
          if (
            prevTile &&
            nextTile &&
            Math.abs(prevTile.row - nextTile.row) + Math.abs(prevTile.col - nextTile.col) === 1
          ) {
            const nextFresh = cur.onPaintStreamStep(
              lastPaintIndexRef.current,
              nextIndex,
              freshEntryRef.current,
            );
            lastPaintIndexRef.current = nextIndex;
            freshEntryRef.current = nextFresh;
          } else {
            lastPaintIndexRef.current = nextIndex;
            freshEntryRef.current = null;
          }
          return;
        }

        if (swipeHandledRef.current || swipeStartIndexRef.current === null) return;
        const dist = Math.hypot(gesture.dx, gesture.dy);
        if (dist < SWIPE_ROTATE_THRESHOLD) return;
        swipeHandledRef.current = true;
        const direction: 'cw' | 'ccw' =
          Math.abs(gesture.dx) >= Math.abs(gesture.dy)
            ? gesture.dx >= 0
              ? 'cw'
              : 'ccw'
            : gesture.dy >= 0
              ? 'cw'
              : 'ccw';
        if (cur.onTileSwipe) {
          cur.onTileSwipe(swipeStartIndexRef.current, direction);
        } else {
          cur.onTilePress(swipeStartIndexRef.current);
        }
      },
      onPanResponderRelease: (_event, gesture) => {
        const cur = latestRef.current;
        if (
          !(cur.mode === 'free-build' && cur.freeBuildTool === 'change') &&
          !swipeHandledRef.current &&
          swipeStartIndexRef.current !== null
        ) {
          const direction: 'cw' | 'ccw' =
            Math.abs(gesture.dx) >= Math.abs(gesture.dy)
              ? gesture.dx >= 0
                ? 'cw'
                : 'ccw'
              : gesture.dy >= 0
                ? 'cw'
                : 'ccw';
          if (cur.onTileSwipe) {
            cur.onTileSwipe(swipeStartIndexRef.current, direction);
          } else {
            cur.onTilePress(swipeStartIndexRef.current);
          }
        }
        resetGesture();
      },
      onPanResponderTerminate: resetGesture,
    });
  });

  useEffect(() => {
    if (reducedMotion || flow.wateredIndices.size === 0) {
      waterShimmer.setValue(0);
      return;
    }

    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(waterShimmer, {
          toValue: 1,
          duration: 1400,
          easing: CALM_CURVE,
          useNativeDriver: Platform.OS !== 'web',
          isInteraction: false,
        }),
        Animated.timing(waterShimmer, {
          toValue: 0,
          duration: 1400,
          easing: CALM_CURVE,
          useNativeDriver: Platform.OS !== 'web',
          isInteraction: false,
        }),
      ]),
    );
    loop.start();
    return () => {
      loop.stop();
      waterShimmer.setValue(0);
    };
  }, [flow.wateredIndices.size, reducedMotion, waterShimmer]);

  const shimmerOpacity = useMemo(
    () => waterShimmer.interpolate({ inputRange: [0, 1], outputRange: [0, 0.14] }),
    [waterShimmer],
  );

  const gridRows = useMemo(() => {
    const rows: { row: number; items: { tile: StreamTile; index: number }[] }[] = [];
    for (let displayRow = 0; displayRow < displayRows; displayRow += 1) {
      const items: { tile: StreamTile; index: number }[] = [];
      for (let displayCol = 0; displayCol < displayCols; displayCol += 1) {
        const logicalRow = transposed ? displayCol : displayRow;
        const logicalCol = transposed ? displayRow : displayCol;
        const index = logicalRow * board.cols + logicalCol;
        items.push({ tile: board.tiles[index], index });
      }
      rows.push({ row: displayRow, items });
    }
    return rows;
  }, [board, displayCols, displayRows, transposed]);

  return (
    <View
      ref={boardViewRef}
      collapsable={false}
      onLayout={refreshBoardRect}
      {...webGameDragSurface}
      style={[
        styles.tray,
        {
          backgroundColor: colors.background,
          borderColor: colors.line,
        },
        WEB_DRAG_STYLE,
      ]}
      accessibilityLabel={accessibilityLabel}
      testID='garden-stream-board'
      {...panResponder.panHandlers}
    >
      {gridRows.map(({ row, items }) => (
        <View key={row} style={styles.gridRow}>
          {items.map(({ tile, index }) => {
            const isWatered = flow.wateredIndices.has(index);
            const isHinted = hintedIndex === index;
            const interactive = isTileInteractive(tile, mode, freeBuildTool);
            const isBloomed = tile.kind === 'bloom' && isWatered;
            const isDecor =
              tile.kind === 'decor-stone' ||
              tile.kind === 'decor-leaf' ||
              (tile.kind === 'empty' && mode === 'puzzles');

            let tileBackground = colors.surface;
            let tileBorder = colors.line;
            let lipColor = colors.lip;

            if (isHinted) {
              tileBackground = colors.honey;
              tileBorder = colors.honeyInk;
              lipColor = colors.honeyInk;
            } else if (isBloomed) {
              tileBackground = colors.moss;
              tileBorder = colors.mossInk;
              lipColor = colors.mossInk;
            } else if (tile.kind === 'spring') {
              tileBackground = colors.sea;
              tileBorder = colors.seaInk;
              lipColor = colors.seaInk;
            } else if (isDecor) {
              tileBackground = colors.background;
              tileBorder = colors.borderSubtle;
            }

            const kindLabel = t(`games.gardenStream.tileKinds.${tile.kind}` as TranslationKey);
            const stateLabel = t(resolveTileStateKey(tile, isWatered, isHinted));
            const hintText = interactive
              ? t(
                  mode === 'free-build' && freeBuildTool === 'change'
                    ? 'games.gardenStream.tileCycleHint'
                    : 'games.gardenStream.tileRotateHint',
                )
              : t('games.gardenStream.tileFixedHint');

            return (
              <Pressable
                key={tile.id}
                onPress={() => onTilePress(index)}
                disabled={!interactive}
                accessibilityRole={interactive ? 'button' : 'image'}
                accessibilityLabel={t('games.gardenStream.tileAccessibilityLabel', {
                  row: tile.row + 1,
                  column: tile.col + 1,
                  kind: kindLabel,
                  state: stateLabel,
                })}
                accessibilityHint={hintText}
                accessibilityState={{ disabled: !interactive, selected: isHinted }}
                testID={`garden-stream-tile-${index}`}
                style={({ pressed }) => [
                  styles.tile,
                  {
                    width: resolvedTileSize,
                    height: resolvedTileSize,
                    backgroundColor: tileBackground,
                    borderColor: tileBorder,
                  },
                  interactive
                    ? {
                        borderBottomWidth: pressed ? Lip.pressedWidth : Lip.width,
                        borderBottomColor: lipColor,
                        transform: [{ translateY: pressed ? Lip.pressSink : 0 }],
                      }
                    : {
                        borderBottomWidth: isDecor ? 2 : Lip.width,
                        borderBottomColor: tileBorder,
                      },
                ]}
              >
                {!reducedMotion && isWatered ? (
                  <Animated.View
                    pointerEvents='none'
                    accessible={false}
                    style={[
                      StyleSheet.absoluteFillObject,
                      { backgroundColor: colors.sea, opacity: shimmerOpacity },
                    ]}
                  />
                ) : null}
                <TileArtwork
                  tile={tile}
                  index={index}
                  isWatered={isWatered}
                  transposed={transposed}
                  colors={colors}
                  size={innerSvgSize}
                />
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
};

const styles = StyleSheet.create({
  tray: {
    borderRadius: Radius.card,
    borderWidth: 1.5,
    padding: Space.sm,
    gap: TILE_GAP,
    alignItems: 'center',
    justifyContent: 'center',
  },
  gridRow: {
    flexDirection: 'row',
    gap: TILE_GAP,
  },
  tile: {
    minWidth: HitTarget.min,
    minHeight: HitTarget.min,
    borderRadius: Radius.sm,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
});
