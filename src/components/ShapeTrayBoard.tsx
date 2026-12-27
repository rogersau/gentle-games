import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  PanResponder,
  Platform,
  Pressable,
  StyleSheet,
  View,
  type ViewStyle,
} from 'react-native';
import Svg, { Circle, Defs, G, Line, Path, Pattern, Rect } from 'react-native-svg';
import { useTranslation } from 'react-i18next';
import type { TranslationKey } from '../i18n/types';
import { tintInkKey, type PebbleTint, type ThemeColors } from '../types';
import { CALM_EASING } from '../ui/animations';
import { HitTarget, Motion, Radius } from '../ui/tokens';
import { webGameDragSurface } from '../utils/pwaInteractionGuards';
import {
  buildShapeSvgPath,
  clampFreeBuildPoint,
  mapTrayRectToBoard,
  TRAY_VIEWBOX,
  type FreeBuildPiece,
  type ShapeKind,
  type ShapeTrayMode,
  type ShapeTrayPiece,
  type ShapeTrayPuzzle,
  type ShapeTraySlot,
} from '../utils/shapeTrayLogic';
import { useReducedMotion, useThemeColors } from '../utils/theme';

const webNoTouchAction: ViewStyle | undefined =
  Platform.OS === 'web' ? ({ touchAction: 'none', userSelect: 'none' } as ViewStyle) : undefined;

const supportsNativeDriver = Platform.OS !== 'web';

const getBoardScale = (boardWidth: number, boardHeight: number): number =>
  Math.min(
    Math.max(1, boardWidth) / TRAY_VIEWBOX.width,
    Math.max(1, boardHeight) / TRAY_VIEWBOX.height,
  );

interface ShapePreviewSvgProps {
  kind: ShapeKind;
  w: number;
  h: number;
  rotation?: number;
  tint: PebbleTint;
  size: number;
}

/**
 * Renders a single chunky wooden Montessori block inside a square SVG preview
 * for the puzzle piece shelf and free-build shape palette.
 */
export const ShapePreviewSvg: React.FC<ShapePreviewSvgProps> = ({
  kind,
  w,
  h,
  rotation = 0,
  tint,
  size,
}) => {
  const { colors, isDark } = useThemeColors();
  const rad = (rotation * Math.PI) / 180;
  const cos = Math.abs(Math.cos(rad));
  const sin = Math.abs(Math.sin(rad));
  const rotatedW = w * cos + h * sin;
  const rotatedH = w * sin + h * cos;
  const maxSpan = Math.max(rotatedW, rotatedH, 1);
  const scale = (size * 0.72) / maxSpan;
  const scaledW = Math.max(8, w * scale);
  const scaledH = Math.max(8, h * scale);
  const mainPath = useMemo(
    () => buildShapeSvgPath(kind, scaledW, scaledH),
    [kind, scaledH, scaledW],
  );
  const innerPath = useMemo(
    () => buildShapeSvgPath(kind, scaledW * 0.76, scaledH * 0.76),
    [kind, scaledH, scaledW],
  );
  const fill = colors[tint];
  const ink = colors[tintInkKey(tint)];
  const half = size / 2;

  return (
    <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden accessible={false}>
      <G transform={`translate(${half}, ${half}) rotate(${rotation})`}>
        <Path d={mainPath} fill={colors.lip} transform='translate(0, 2)' />
        <Path d={mainPath} fill={fill} stroke={ink} strokeWidth={1.6} />
        <Path
          d={innerPath}
          fill='none'
          stroke={colors.surface}
          strokeOpacity={isDark ? 0.16 : 0.44}
          strokeWidth={1}
        />
      </G>
    </Svg>
  );
};

interface DraggableFreePieceHitboxProps {
  piece: FreeBuildPiece;
  boardWidth: number;
  boardHeight: number;
  selected: boolean;
  label: string;
  hint: string;
  onSelect: (pieceId: string) => void;
  onDragStart: (pieceId: string) => void;
  onDragMove: (pieceId: string, x: number, y: number) => void;
  onDragEnd: (pieceId: string, x: number, y: number) => void;
}

const DraggableFreePieceHitbox: React.FC<DraggableFreePieceHitboxProps> = ({
  piece,
  boardWidth,
  boardHeight,
  selected,
  label,
  hint,
  onSelect,
  onDragStart,
  onDragMove,
  onDragEnd,
}) => {
  const draggedRef = useRef(false);
  const suppressPressUntilRef = useRef(0);
  const startPosRef = useRef({ x: piece.x, y: piece.y });
  const latestPosRef = useRef({ x: piece.x, y: piece.y });
  const propsRef = useRef({
    piece,
    boardWidth,
    boardHeight,
    onSelect,
    onDragStart,
    onDragMove,
    onDragEnd,
  });
  propsRef.current = {
    piece,
    boardWidth,
    boardHeight,
    onSelect,
    onDragStart,
    onDragMove,
    onDragEnd,
  };

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponderCapture: (_, gesture) => gesture.numberActiveTouches <= 1,
        onStartShouldSetPanResponder: (_, gesture) => gesture.numberActiveTouches <= 1,
        onPanResponderGrant: () => {
          const cur = propsRef.current;
          draggedRef.current = false;
          startPosRef.current = { x: cur.piece.x, y: cur.piece.y };
          latestPosRef.current = { x: cur.piece.x, y: cur.piece.y };
        },
        onPanResponderMove: (_, gesture) => {
          const cur = propsRef.current;
          if (!draggedRef.current) {
            if (Math.hypot(gesture.dx, gesture.dy) <= 6) return;
            draggedRef.current = true;
            cur.onDragStart(cur.piece.id);
          }
          const scale = getBoardScale(cur.boardWidth, cur.boardHeight);
          const next = clampFreeBuildPoint({
            x: startPosRef.current.x + gesture.dx / scale,
            y: startPosRef.current.y + gesture.dy / scale,
          });
          latestPosRef.current = next;
          cur.onDragMove(cur.piece.id, next.x, next.y);
        },
        onPanResponderRelease: () => {
          const cur = propsRef.current;
          suppressPressUntilRef.current = Date.now() + 400;
          if (draggedRef.current) {
            draggedRef.current = false;
            cur.onDragEnd(cur.piece.id, latestPosRef.current.x, latestPosRef.current.y);
          } else {
            cur.onSelect(cur.piece.id);
          }
        },
        onPanResponderTerminationRequest: () => false,
        onPanResponderTerminate: () => {
          const cur = propsRef.current;
          if (draggedRef.current) {
            draggedRef.current = false;
            cur.onDragEnd(cur.piece.id, latestPosRef.current.x, latestPosRef.current.y);
          }
        },
      }),
    [],
  );

  const rect = useMemo(
    () =>
      mapTrayRectToBoard(
        {
          cx: piece.x,
          cy: piece.y,
          w: piece.w,
          h: piece.h,
          rotation: piece.rotation,
        },
        boardWidth,
        boardHeight,
        HitTarget.min,
      ),
    [boardHeight, boardWidth, piece.h, piece.rotation, piece.w, piece.x, piece.y],
  );

  return (
    <View
      {...webGameDragSurface}
      collapsable={false}
      style={[
        styles.hitbox,
        webNoTouchAction,
        {
          left: rect.left,
          top: rect.top,
          width: rect.width,
          height: rect.height,
        },
      ]}
      {...panResponder.panHandlers}
    >
      <Pressable
        style={[styles.hitboxPressable, webNoTouchAction]}
        onPress={() => {
          if (Date.now() < suppressPressUntilRef.current) return;
          onSelect(piece.id);
        }}
        accessibilityRole='button'
        accessibilityLabel={label}
        accessibilityHint={hint}
        accessibilityState={{ selected }}
        testID={`shape-tray-free-piece-${piece.id}`}
      />
    </View>
  );
};

interface ShapeTrayBoardProps {
  width: number;
  height: number;
  mode: ShapeTrayMode;
  boardRef?: React.RefObject<View | null>;
  puzzle: ShapeTrayPuzzle;
  pieces: readonly ShapeTrayPiece[];
  placedSlots: Readonly<Record<string, string>>;
  selectedSlotId: string | null;
  hintedSlotId: string | null;
  hintModelled?: boolean;
  triedSlotIds: readonly string[];
  hoveredSlotId: string | null;
  recentSnapSlotId: string | null;
  onPressSlot: (slotId: string) => void;
  freeBuildPieces: readonly FreeBuildPiece[];
  selectedFreePieceId: string | null;
  onSelectFreePiece: (pieceId: string | null) => void;
  onMoveFreePiece: (pieceId: string, x: number, y: number) => void;
  accessibilityLabel: string;
}

const renderWoodenPiece = (
  key: string,
  shape: {
    cx: number;
    cy: number;
    w: number;
    h: number;
    rotation: number;
    kind: ShapeKind;
    tint: PebbleTint;
  },
  colors: ThemeColors,
  isDark: boolean,
  options?: {
    selected?: boolean;
    snapped?: boolean;
    testID?: string;
  },
) => {
  const path = buildShapeSvgPath(shape.kind, shape.w, shape.h);
  const innerPath = buildShapeSvgPath(shape.kind, shape.w * 0.8, shape.h * 0.8);
  const fill = colors[shape.tint];
  const ink = colors[tintInkKey(shape.tint)];

  const transform = `translate(${shape.cx.toFixed(1)}, ${shape.cy.toFixed(1)}) rotate(${shape.rotation})`;

  return (
    <G key={key} testID={options?.testID} transform={transform}>
      {/* Flat 2.5px tonal wooden thickness edge — no drop shadow */}
      <Path d={path} fill={colors.lip} transform='translate(0, 2.5)' />
      {/* Matte botanical gouache wooden block face */}
      <Path d={path} fill={fill} stroke={ink} strokeWidth={1.75} />
      {/* Quiet inner carved bevel line */}
      <Path
        d={innerPath}
        fill='none'
        stroke={colors.surface}
        strokeOpacity={isDark ? 0.16 : 0.42}
        strokeWidth={1.25}
      />
      {options?.selected ? (
        <Path d={path} fill='none' stroke={colors.focus} strokeWidth={2.5} strokeDasharray='6 4' />
      ) : null}
      {options?.snapped ? (
        <Path d={path} fill='none' stroke={colors.mossInk} strokeWidth={2.5} />
      ) : null}
    </G>
  );
};

export const ShapeTrayBoard: React.FC<ShapeTrayBoardProps> = ({
  width,
  height,
  mode,
  boardRef,
  puzzle,
  pieces,
  placedSlots,
  selectedSlotId,
  hintedSlotId,
  hintModelled = false,
  triedSlotIds,
  hoveredSlotId,
  recentSnapSlotId,
  onPressSlot,
  freeBuildPieces,
  selectedFreePieceId,
  onSelectFreePiece,
  onMoveFreePiece,
  accessibilityLabel,
}) => {
  const { t } = useTranslation();
  const { colors, isDark } = useThemeColors();
  const reducedMotion = useReducedMotion();
  const [liveDrag, setLiveDrag] = useState<{ id: string; x: number; y: number } | null>(null);
  const snapBadgeOpacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!recentSnapSlotId) {
      snapBadgeOpacity.stopAnimation();
      snapBadgeOpacity.setValue(0);
      return;
    }
    if (reducedMotion) {
      snapBadgeOpacity.stopAnimation();
      snapBadgeOpacity.setValue(1);
      return;
    }
    snapBadgeOpacity.setValue(0);
    const anim = Animated.timing(snapBadgeOpacity, {
      toValue: 1,
      duration: Motion.duration,
      easing: CALM_EASING,
      useNativeDriver: supportsNativeDriver,
    });
    anim.start();
    return () => anim.stop();
  }, [recentSnapSlotId, reducedMotion, snapBadgeOpacity]);

  const piecesById = useMemo(
    () => new Map<string, ShapeTrayPiece>(pieces.map((piece) => [piece.id, piece])),
    [pieces],
  );

  const displayedFreePieces = useMemo(() => {
    if (!liveDrag) return freeBuildPieces;
    return freeBuildPieces.map((piece) =>
      piece.id === liveDrag.id ? { ...piece, x: liveDrag.x, y: liveDrag.y } : piece,
    );
  }, [freeBuildPieces, liveDrag]);

  const handleDragStart = useCallback(
    (pieceId: string) => {
      onSelectFreePiece(pieceId);
    },
    [onSelectFreePiece],
  );

  const handleDragMove = useCallback((pieceId: string, x: number, y: number) => {
    setLiveDrag({ id: pieceId, x, y });
  }, []);

  const handleDragEnd = useCallback(
    (pieceId: string, x: number, y: number) => {
      setLiveDrag(null);
      onMoveFreePiece(pieceId, x, y);
    },
    [onMoveFreePiece],
  );

  const recentSnapSlot: ShapeTraySlot | undefined = useMemo(
    () =>
      recentSnapSlotId ? puzzle.slots.find((slot) => slot.id === recentSnapSlotId) : undefined,
    [puzzle.slots, recentSnapSlotId],
  );

  const sortedHitboxSlots = useMemo(
    () => [...puzzle.slots].sort((a, b) => b.w * b.h - a.w * a.h),
    [puzzle.slots],
  );

  const snapBadgeRect = useMemo(() => {
    if (!recentSnapSlot) return null;
    const scale = getBoardScale(width, height);
    const offsetX = (width - TRAY_VIEWBOX.width * scale) / 2;
    const offsetY = (height - TRAY_VIEWBOX.height * scale) / 2;
    return {
      left: offsetX + recentSnapSlot.cx * scale - 14,
      top: offsetY + recentSnapSlot.cy * scale - 14,
    };
  }, [height, recentSnapSlot, width]);

  const grainOpacity = isDark ? 0.1 : 0.16;
  const boardScale = getBoardScale(width, height);
  const extraY = Math.max(0, (height / boardScale - TRAY_VIEWBOX.height) / 2);
  const extraX = Math.max(0, (width / boardScale - TRAY_VIEWBOX.width) / 2);
  const frameX = -extraX;
  const frameY = -extraY;
  const frameW = TRAY_VIEWBOX.width + extraX * 2;
  const frameH = TRAY_VIEWBOX.height + extraY * 2;

  return (
    <View
      ref={boardRef}
      collapsable={false}
      style={[
        styles.container,
        {
          width,
          height,
          backgroundColor: colors.background,
          borderColor: colors.lip,
        },
        webNoTouchAction,
      ]}
      testID='shape-tray-board'
      accessibilityLabel={accessibilityLabel}
    >
      {/* Visual SVG wooden inset tray */}
      <View style={StyleSheet.absoluteFillObject} pointerEvents='none' accessible={false}>
        <Svg
          width={width}
          height={height}
          viewBox={`0 0 ${TRAY_VIEWBOX.width} ${TRAY_VIEWBOX.height}`}
          preserveAspectRatio='xMidYMid meet'
          pointerEvents='none'
          accessible={false}
        >
          <Defs>
            <Pattern id='woodenTrayGrain' width='48' height='18' patternUnits='userSpaceOnUse'>
              <Line
                x1='0'
                y1='5'
                x2='48'
                y2='5'
                stroke={colors.line}
                strokeWidth='1'
                strokeOpacity={grainOpacity * 1.6}
              />
              <Line
                x1='0'
                y1='13'
                x2='48'
                y2='13'
                stroke={colors.outline}
                strokeWidth='0.6'
                strokeOpacity={grainOpacity}
              />
            </Pattern>
          </Defs>

          {/* Outer birch/oat wooden tray frame extending cleanly edge-to-edge */}
          <Rect
            x={frameX}
            y={frameY}
            width={frameW}
            height={frameH}
            fill={colors.clay}
            fillOpacity={isDark ? 0.35 : 0.32}
          />
          <Rect x={frameX} y={frameY} width={frameW} height={frameH} fill='url(#woodenTrayGrain)' />

          {/* Inner wooden tray bed with balanced margin on all four sides */}
          <Rect
            x={frameX + 10}
            y={frameY + 10}
            width={Math.max(20, frameW - 20)}
            height={Math.max(20, frameH - 20)}
            rx='18'
            ry='18'
            fill={colors.surface}
            stroke={colors.lip}
            strokeWidth='2'
          />
          <Rect
            x={frameX + 10}
            y={frameY + 10}
            width={Math.max(20, frameW - 20)}
            height={Math.max(20, frameH - 20)}
            rx='18'
            ry='18'
            fill='url(#woodenTrayGrain)'
          />

          {mode === 'puzzles' ? (
            <G testID='shape-tray-puzzle-layer'>
              {/* Routed empty wooden recesses */}
              {puzzle.slots.map((slot) => {
                const placedPieceId = placedSlots[slot.id];
                if (placedPieceId) {
                  const placedPiece = piecesById.get(placedPieceId);
                  return renderWoodenPiece(
                    slot.id,
                    {
                      cx: slot.cx,
                      cy: slot.cy,
                      w: slot.w,
                      h: slot.h,
                      rotation: slot.rotation,
                      kind: slot.kind,
                      tint: placedPiece?.tint ?? slot.tint,
                    },
                    colors,
                    isDark,
                    {
                      snapped: recentSnapSlotId === slot.id,
                      testID: `shape-tray-placed-${slot.id}`,
                    },
                  );
                }

                const path = buildShapeSvgPath(slot.kind, slot.w, slot.h);
                const isHinted = hintedSlotId === slot.id;
                const isSelected = selectedSlotId === slot.id;
                const isHovered = hoveredSlotId === slot.id;
                const isTried = triedSlotIds.includes(slot.id);

                const recessFill = isHinted || isSelected ? colors.sea : colors.sunken;
                const recessStroke = isHovered
                  ? colors.text
                  : isHinted
                    ? colors.seaInk
                    : isSelected
                      ? colors.focus
                      : colors.outline;
                const strokeWidth = isHovered || isSelected || isHinted ? 2.4 : 1.5;

                const slotTransform = `translate(${slot.cx.toFixed(1)}, ${slot.cy.toFixed(1)}) rotate(${slot.rotation})`;

                return (
                  <G
                    key={slot.id}
                    testID={`shape-tray-recess-${slot.id}`}
                    opacity={isTried && !isHinted ? 0.48 : 1}
                    transform={slotTransform}
                  >
                    {/* Quiet top inner bevel showing depth into the wooden board */}
                    <Path
                      d={path}
                      fill='none'
                      stroke={colors.lip}
                      strokeWidth={2}
                      transform='translate(0, 1.5)'
                    />
                    <Path
                      d={path}
                      fill={recessFill}
                      fillOpacity={isHinted && !hintModelled ? 0.6 : 1}
                      stroke={recessStroke}
                      strokeWidth={strokeWidth}
                      strokeDasharray={isHinted ? '6 4' : undefined}
                    />
                    {isHinted && hintModelled ? (
                      <Circle cx='0' cy='0' r='5' fill={colors.seaInk} fillOpacity={0.75} />
                    ) : null}
                  </G>
                );
              })}
            </G>
          ) : (
            <G testID='shape-tray-freebuild-layer'>
              {displayedFreePieces.map((piece) =>
                renderWoodenPiece(
                  piece.id,
                  {
                    cx: piece.x,
                    cy: piece.y,
                    w: piece.w,
                    h: piece.h,
                    rotation: piece.rotation,
                    kind: piece.kind,
                    tint: piece.tint,
                  },
                  colors,
                  isDark,
                  {
                    selected: selectedFreePieceId === piece.id,
                    testID: `shape-tray-free-svg-${piece.id}`,
                  },
                ),
              )}
            </G>
          )}
        </Svg>
      </View>

      {/* Calm moss snap confirmation tick badge */}
      {mode === 'puzzles' && recentSnapSlotId && snapBadgeRect ? (
        <Animated.View
          pointerEvents='none'
          accessible={false}
          testID='shape-tray-snap-confirmation'
          style={[
            styles.snapBadge,
            {
              left: snapBadgeRect.left,
              top: snapBadgeRect.top,
              backgroundColor: colors.moss,
              borderColor: colors.mossInk,
              opacity: snapBadgeOpacity,
            },
          ]}
        >
          <Svg width={16} height={16} viewBox='0 0 24 24' aria-hidden accessible={false}>
            <Path
              d='M5 12l4 4 10-9'
              stroke={colors.mossInk}
              strokeWidth={2.6}
              fill='none'
              strokeLinecap='round'
              strokeLinejoin='round'
            />
          </Svg>
        </Animated.View>
      ) : null}

      {/* Accessible interactive hitboxes (smaller slots on top so thin pieces stay easy to tap) */}
      {mode === 'puzzles' ? (
        <View style={StyleSheet.absoluteFillObject} pointerEvents='box-none'>
          {sortedHitboxSlots.map((slot) => {
            const isPlaced = Boolean(placedSlots[slot.id]);
            const rect = mapTrayRectToBoard(slot, width, height, HitTarget.min);
            const shapeName = t(`games.shapeTray.shapes.${slot.kind}` as TranslationKey);
            return (
              <Pressable
                key={slot.id}
                onPress={() => onPressSlot(slot.id)}
                disabled={isPlaced}
                accessibilityRole='button'
                accessibilityLabel={t(
                  isPlaced
                    ? 'games.shapeTray.slotFilledAccessibilityLabel'
                    : 'games.shapeTray.slotAccessibilityLabel',
                  { shape: shapeName },
                )}
                accessibilityHint={
                  isPlaced ? undefined : t('games.shapeTray.slotAccessibilityHint')
                }
                accessibilityState={{
                  disabled: isPlaced,
                  selected: !isPlaced && selectedSlotId === slot.id,
                }}
                testID={`shape-tray-slot-${slot.id}`}
                style={[
                  styles.hitbox,
                  {
                    left: rect.left,
                    top: rect.top,
                    width: rect.width,
                    height: rect.height,
                  },
                ]}
              />
            );
          })}
        </View>
      ) : (
        <View style={StyleSheet.absoluteFillObject}>
          {/* Tapping empty wood deselects the current block */}
          <Pressable
            style={StyleSheet.absoluteFillObject}
            onPress={() => onSelectFreePiece(null)}
            accessible={false}
            testID='shape-tray-freebuild-backdrop'
          />
          {displayedFreePieces.map((piece) => {
            const shapeName = t(`games.shapeTray.shapes.${piece.kind}` as TranslationKey);
            return (
              <DraggableFreePieceHitbox
                key={piece.id}
                piece={piece}
                boardWidth={width}
                boardHeight={height}
                selected={selectedFreePieceId === piece.id}
                label={t('games.shapeTray.freePieceAccessibilityLabel', { shape: shapeName })}
                hint={t('games.shapeTray.freePieceAccessibilityHint')}
                onSelect={(id) => onSelectFreePiece(id)}
                onDragStart={handleDragStart}
                onDragMove={handleDragMove}
                onDragEnd={handleDragEnd}
              />
            );
          })}
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    borderRadius: Radius.well,
    borderWidth: 2,
    overflow: 'hidden',
  },
  hitbox: {
    position: 'absolute',
  },
  hitboxPressable: {
    flex: 1,
  },
  snapBadge: {
    position: 'absolute',
    width: 28,
    height: 28,
    borderRadius: Radius.full,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
