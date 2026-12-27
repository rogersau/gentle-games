import React, { useMemo, useRef, useState } from 'react';
import {
  PanResponder,
  Pressable,
  StyleSheet,
  View,
  type GestureResponderEvent,
} from 'react-native';
import Svg, { Circle, Defs, Ellipse, G, Line, Path, Pattern, Rect } from 'react-native-svg';
import type { ThemeColors } from '../types';
import { GamePicture } from '../ui/components/GamePicture';
import { Radius } from '../ui/tokens';
import { WEB_DRAG_STYLE } from '../utils/dragGeometry';
import {
  clampNormalizedPosition,
  STICKER_PIXEL_SIZES,
  type PaperBackdropId,
  type PaperSticker,
  type PaperStickerSize,
} from '../utils/paperWorldLogic';
import { webGameDragSurface } from '../utils/pwaInteractionGuards';
import { useThemeColors } from '../utils/theme';

interface PaperWorldBoardProps {
  width: number;
  height: number;
  backdrop: PaperBackdropId;
  stickers: readonly PaperSticker[];
  selectedStickerId: string | null;
  isDropHovered?: boolean;
  reducedMotion: boolean;
  onSelectSticker: (stickerId: string) => void;
  onMoveSticker: (stickerId: string, x: number, y: number) => void;
  onRegisterBoardView?: (view: View | null) => void;
  getStickerAccessibilityLabel: (sticker: PaperSticker) => string;
  stickerHint: string;
  boardAccessibilityLabel: string;
  moveHereAccessibilityLabel?: string;
  moveHereHint?: string;
}

interface DragCandidate {
  id: string;
  startX: number;
  startY: number;
  size: PaperStickerSize;
}

interface DragPreview {
  id: string;
  x: number;
  y: number;
}

const DRAG_THRESHOLD = 6;
const RING_BORDER_WIDTH = 2.5;
const RING_PADDING = 4;
const RING_TOTAL_INSET = (RING_BORDER_WIDTH + RING_PADDING) * 2;
const DUSK_STICKER_OPACITY = 0.92;

const fmt = (value: number): string => value.toFixed(1);

const NIGHT_STARS: readonly (readonly [number, number, number])[] = [
  [0.14, 0.16, 2.2],
  [0.28, 0.11, 1.7],
  [0.44, 0.2, 2.0],
  [0.62, 0.13, 2.4],
  [0.77, 0.24, 1.8],
  [0.88, 0.14, 2.1],
  [0.52, 0.09, 1.5],
  [0.36, 0.29, 1.6],
];

interface BackdropLayerProps {
  width: number;
  height: number;
  backdrop: PaperBackdropId;
  colors: ThemeColors;
  isDark: boolean;
}

const PaperBackdropLayers: React.FC<BackdropLayerProps> = ({
  width: w,
  height: h,
  backdrop,
  colors,
  isDark,
}) => {
  switch (backdrop) {
    case 'pond':
      return (
        <G testID='paper-world-backdrop-pond'>
          {/* Warm oat upper sky / far shore */}
          <Rect x='0' y='0' width={w} height={h} fill={colors.background} />
          {/* Far soft moss bank */}
          <Path
            d={`M 0 0 L ${fmt(w)} 0 L ${fmt(w)} ${fmt(h * 0.34)} Q ${fmt(w * 0.72)} ${fmt(h * 0.28)}, ${fmt(w * 0.48)} ${fmt(h * 0.35)} Q ${fmt(w * 0.22)} ${fmt(h * 0.41)}, 0 ${fmt(h * 0.33)} Z`}
            fill={colors.moss}
          />
          {/* Wide calm sea water pond */}
          <Path
            d={`M 0 ${fmt(h * 0.32)} Q ${fmt(w * 0.25)} ${fmt(h * 0.39)}, ${fmt(w * 0.5)} ${fmt(h * 0.34)} Q ${fmt(w * 0.76)} ${fmt(h * 0.28)}, ${fmt(w)} ${fmt(h * 0.34)} L ${fmt(w)} ${fmt(h * 0.84)} Q ${fmt(w * 0.68)} ${fmt(h * 0.78)}, ${fmt(w * 0.4)} ${fmt(h * 0.84)} Q ${fmt(w * 0.18)} ${fmt(h * 0.88)}, 0 ${fmt(h * 0.8)} Z`}
            fill={colors.sea}
          />
          {/* Quiet cut-paper water ripples */}
          <Path
            d={`M ${fmt(w * 0.16)} ${fmt(h * 0.52)} Q ${fmt(w * 0.26)} ${fmt(h * 0.5)}, ${fmt(w * 0.36)} ${fmt(h * 0.52)}`}
            fill='none'
            stroke={colors.surface}
            strokeOpacity={isDark ? 0.18 : 0.52}
            strokeWidth='3'
            strokeLinecap='round'
          />
          <Path
            d={`M ${fmt(w * 0.56)} ${fmt(h * 0.6)} Q ${fmt(w * 0.68)} ${fmt(h * 0.58)}, ${fmt(w * 0.8)} ${fmt(h * 0.6)}`}
            fill='none'
            stroke={colors.surface}
            strokeOpacity={isDark ? 0.18 : 0.48}
            strokeWidth='3'
            strokeLinecap='round'
          />
          <Path
            d={`M ${fmt(w * 0.32)} ${fmt(h * 0.69)} Q ${fmt(w * 0.42)} ${fmt(h * 0.67)}, ${fmt(w * 0.52)} ${fmt(h * 0.69)}`}
            fill='none'
            stroke={colors.seaInk}
            strokeOpacity={0.16}
            strokeWidth='2'
            strokeLinecap='round'
          />
          {/* Calm lily pads */}
          <Ellipse
            cx={w * 0.24}
            cy={h * 0.63}
            rx={Math.min(28, w * 0.075)}
            ry={Math.min(11, h * 0.042)}
            fill={colors.moss}
            fillOpacity={0.85}
          />
          <Ellipse
            cx={w * 0.76}
            cy={h * 0.48}
            rx={Math.min(22, w * 0.06)}
            ry={Math.min(9, h * 0.036)}
            fill={colors.moss}
            fillOpacity={0.78}
          />
          {/* Foreground mossy shore */}
          <Path
            d={`M 0 ${fmt(h * 0.79)} Q ${fmt(w * 0.22)} ${fmt(h * 0.86)}, ${fmt(w * 0.48)} ${fmt(h * 0.81)} Q ${fmt(w * 0.76)} ${fmt(h * 0.75)}, ${fmt(w)} ${fmt(h * 0.82)} L ${fmt(w)} ${fmt(h)} L 0 ${fmt(h)} Z`}
            fill={colors.moss}
          />
          {/* Smooth river pebbles on the near bank */}
          <Ellipse cx={w * 0.14} cy={h * 0.9} rx='14' ry='8' fill={colors.mochi} />
          <Ellipse cx={w * 0.21} cy={h * 0.92} rx='9' ry='5.5' fill={colors.mochiHighlight} />
          <Ellipse cx={w * 0.85} cy={h * 0.89} rx='12' ry='7' fill={colors.mochi} />
        </G>
      );

    case 'town':
      return (
        <G testID='paper-world-backdrop-town'>
          {/* Warm oat sky */}
          <Rect x='0' y='0' width={w} height={h} fill={colors.background} />
          {/* Soft horizontal paper sky band */}
          <Path
            d={`M 0 ${fmt(h * 0.34)} Q ${fmt(w * 0.35)} ${fmt(h * 0.28)}, ${fmt(w * 0.7)} ${fmt(h * 0.35)} Q ${fmt(w * 0.88)} ${fmt(h * 0.38)}, ${fmt(w)} ${fmt(h * 0.33)} L ${fmt(w)} ${fmt(h * 0.56)} L 0 ${fmt(h * 0.56)} Z`}
            fill={colors.surface}
            fillOpacity={isDark ? 0.24 : 0.55}
          />
          {/* Distant honey ridge */}
          <Path
            d={`M 0 ${fmt(h * 0.52)} Q ${fmt(w * 0.28)} ${fmt(h * 0.44)}, ${fmt(w * 0.58)} ${fmt(h * 0.51)} Q ${fmt(w * 0.82)} ${fmt(h * 0.56)}, ${fmt(w)} ${fmt(h * 0.48)} L ${fmt(w)} ${fmt(h)} L 0 ${fmt(h)} Z`}
            fill={colors.honey}
            fillOpacity={isDark ? 0.68 : 0.82}
          />
          {/* Gentle town lawn */}
          <Path
            d={`M 0 ${fmt(h * 0.56)} Q ${fmt(w * 0.5)} ${fmt(h * 0.52)}, ${fmt(w)} ${fmt(h * 0.57)} L ${fmt(w)} ${fmt(h)} L 0 ${fmt(h)} Z`}
            fill={colors.moss}
          />
          {/* Winding soft clay path */}
          <Path
            d={`M ${fmt(w * 0.44)} ${fmt(h * 0.55)} Q ${fmt(w * 0.36)} ${fmt(h * 0.74)}, ${fmt(w * 0.24)} ${fmt(h)} L ${fmt(w * 0.78)} ${fmt(h)} Q ${fmt(w * 0.62)} ${fmt(h * 0.75)}, ${fmt(w * 0.54)} ${fmt(h * 0.55)} Z`}
            fill={colors.clay}
          />
          {/* Quiet stepping stones along the path */}
          <Ellipse
            cx={w * 0.49}
            cy={h * 0.66}
            rx='13'
            ry='5'
            fill={colors.surface}
            fillOpacity={isDark ? 0.24 : 0.55}
          />
          <Ellipse
            cx={w * 0.52}
            cy={h * 0.78}
            rx='17'
            ry='6.5'
            fill={colors.surface}
            fillOpacity={isDark ? 0.24 : 0.55}
          />
          <Ellipse
            cx={w * 0.48}
            cy={h * 0.9}
            rx='20'
            ry='7.5'
            fill={colors.surface}
            fillOpacity={isDark ? 0.24 : 0.55}
          />
        </G>
      );

    case 'night':
      return (
        <G testID='paper-world-backdrop-night'>
          {/* Dusk twilight sky */}
          <Rect x='0' y='0' width={w} height={h} fill={colors.dusk} />
          {/* Deep calm upper night wash */}
          <Rect
            x='0'
            y='0'
            width={w}
            height={h * 0.55}
            fill={colors.duskInk}
            fillOpacity={isDark ? 0.14 : 0.16}
          />
          {/* Quiet matte paper pinprick stars */}
          {NIGHT_STARS.map(([sx, sy, r], index) => (
            <Circle
              key={index}
              cx={w * sx}
              cy={h * sy}
              r={r}
              fill={isDark ? colors.honeyInk : colors.surface}
              fillOpacity={isDark ? 0.55 : 0.72}
            />
          ))}
          {/* Distant twilight hill */}
          <Path
            d={`M 0 ${fmt(h * 0.62)} Q ${fmt(w * 0.26)} ${fmt(h * 0.52)}, ${fmt(w * 0.56)} ${fmt(h * 0.6)} Q ${fmt(w * 0.82)} ${fmt(h * 0.66)}, ${fmt(w)} ${fmt(h * 0.56)} L ${fmt(w)} ${fmt(h)} L 0 ${fmt(h)} Z`}
            fill={colors.sea}
            fillOpacity={isDark ? 0.78 : 0.72}
          />
          {/* Calm sleeping foreground hill */}
          <Path
            d={`M 0 ${fmt(h * 0.72)} Q ${fmt(w * 0.34)} ${fmt(h * 0.64)}, ${fmt(w * 0.68)} ${fmt(h * 0.73)} Q ${fmt(w * 0.86)} ${fmt(h * 0.78)}, ${fmt(w)} ${fmt(h * 0.7)} L ${fmt(w)} ${fmt(h)} L 0 ${fmt(h)} Z`}
            fill={colors.moss}
            fillOpacity={isDark ? 0.82 : 0.68}
          />
          <Path
            d={`M 0 ${fmt(h * 0.86)} Q ${fmt(w * 0.45)} ${fmt(h * 0.8)}, ${fmt(w)} ${fmt(h * 0.88)} L ${fmt(w)} ${fmt(h)} L 0 ${fmt(h)} Z`}
            fill={colors.dusk}
            fillOpacity={isDark ? 0.72 : 0.42}
          />
        </G>
      );

    case 'room':
      return (
        <G testID='paper-world-backdrop-room'>
          {/* Warm oat playroom wall */}
          <Rect x='0' y='0' width={w} height={h * 0.6} fill={colors.background} />
          {/* Soft wall wainscoting band */}
          <Rect
            x='0'
            y={h * 0.42}
            width={w}
            height={h * 0.18}
            fill={colors.surface}
            fillOpacity={isDark ? 0.28 : 0.62}
          />
          {/* Cosy calm wall window */}
          <Rect
            x={w * 0.12}
            y={h * 0.11}
            width={w * 0.22}
            height={h * 0.24}
            rx='10'
            ry='10'
            fill={colors.sea}
            stroke={colors.surface}
            strokeWidth='4'
          />
          <Line
            x1={w * 0.23}
            y1={h * 0.11}
            x2={w * 0.23}
            y2={h * 0.35}
            stroke={colors.surface}
            strokeWidth='3'
          />
          <Line
            x1={w * 0.12}
            y1={h * 0.23}
            x2={w * 0.34}
            y2={h * 0.23}
            stroke={colors.surface}
            strokeWidth='3'
          />
          {/* Soft clay floor */}
          <Rect x='0' y={h * 0.6} width={w} height={h * 0.4} fill={colors.clay} />
          {/* Baseboard trim */}
          <Line x1='0' y1={h * 0.6} x2={w} y2={h * 0.6} stroke={colors.lip} strokeWidth='3' />
          {/* Subtle floorboard lines */}
          <Line
            x1='0'
            y1={h * 0.73}
            x2={w}
            y2={h * 0.73}
            stroke={colors.lip}
            strokeOpacity={0.45}
            strokeWidth='1.2'
          />
          <Line
            x1='0'
            y1={h * 0.87}
            x2={w}
            y2={h * 0.87}
            stroke={colors.lip}
            strokeOpacity={0.45}
            strokeWidth='1.2'
          />
          {/* Soft oval woven rug */}
          <Ellipse
            cx={w * 0.52}
            cy={h * 0.8}
            rx={w * 0.34}
            ry={h * 0.13}
            fill={colors.rose}
            stroke={colors.line}
            strokeWidth='1.5'
          />
          <Ellipse
            cx={w * 0.52}
            cy={h * 0.8}
            rx={w * 0.24}
            ry={h * 0.085}
            fill={colors.honey}
            fillOpacity={isDark ? 0.72 : 0.85}
          />
        </G>
      );

    case 'meadow':
    default:
      return (
        <G testID='paper-world-backdrop-meadow'>
          {/* Soft sea sky */}
          <Rect x='0' y='0' width={w} height={h} fill={colors.sea} />
          {/* Gentle cut-paper sky glow band */}
          <Path
            d={`M 0 ${fmt(h * 0.38)} Q ${fmt(w * 0.3)} ${fmt(h * 0.32)}, ${fmt(w * 0.65)} ${fmt(h * 0.38)} Q ${fmt(w * 0.86)} ${fmt(h * 0.41)}, ${fmt(w)} ${fmt(h * 0.35)} L ${fmt(w)} ${fmt(h * 0.64)} L 0 ${fmt(h * 0.64)} Z`}
            fill={colors.surface}
            fillOpacity={isDark ? 0.14 : 0.36}
          />
          {/* Distant gentle moss hill */}
          <Path
            d={`M 0 ${fmt(h * 0.58)} Q ${fmt(w * 0.28)} ${fmt(h * 0.48)}, ${fmt(w * 0.58)} ${fmt(h * 0.57)} Q ${fmt(w * 0.82)} ${fmt(h * 0.63)}, ${fmt(w)} ${fmt(h * 0.54)} L ${fmt(w)} ${fmt(h)} L 0 ${fmt(h)} Z`}
            fill={colors.moss}
          />
          {/* Mid rolling hill */}
          <Path
            d={`M 0 ${fmt(h * 0.68)} Q ${fmt(w * 0.34)} ${fmt(h * 0.6)}, ${fmt(w * 0.7)} ${fmt(h * 0.69)} Q ${fmt(w * 0.88)} ${fmt(h * 0.73)}, ${fmt(w)} ${fmt(h * 0.66)} L ${fmt(w)} ${fmt(h)} L 0 ${fmt(h)} Z`}
            fill={colors.action}
            fillOpacity={isDark ? 0.42 : 0.48}
          />
          {/* Foreground calm meadow */}
          <Path
            d={`M 0 ${fmt(h * 0.78)} Q ${fmt(w * 0.42)} ${fmt(h * 0.72)}, ${fmt(w * 0.78)} ${fmt(h * 0.8)} Q ${fmt(w * 0.9)} ${fmt(h * 0.82)}, ${fmt(w)} ${fmt(h * 0.77)} L ${fmt(w)} ${fmt(h)} L 0 ${fmt(h)} Z`}
            fill={colors.moss}
          />
          {/* Quiet meadow footpath ribbon */}
          <Path
            d={`M ${fmt(w * 0.42)} ${fmt(h * 0.74)} Q ${fmt(w * 0.54)} ${fmt(h * 0.84)}, ${fmt(w * 0.46)} ${fmt(h)} L ${fmt(w * 0.62)} ${fmt(h)} Q ${fmt(w * 0.64)} ${fmt(h * 0.84)}, ${fmt(w * 0.5)} ${fmt(h * 0.74)} Z`}
            fill={colors.background}
            fillOpacity={isDark ? 0.32 : 0.5}
          />
        </G>
      );
  }
};

const PaperBackdropSvg: React.FC<BackdropLayerProps> = ({
  width,
  height,
  backdrop,
  colors,
  isDark,
}) => {
  const w = Math.max(120, width);
  const h = Math.max(120, height);
  const grainOpacity = isDark ? 0.09 : 0.12;

  return (
    <Svg width={w} height={h} pointerEvents='none' accessible={false}>
      <Defs>
        <Pattern id='paperWorldGrain' width='22' height='22' patternUnits='userSpaceOnUse'>
          <Circle cx='5' cy='6' r='0.9' fill={colors.outline} opacity={grainOpacity} />
          <Circle cx='16' cy='14' r='0.8' fill={colors.outline} opacity={grainOpacity * 0.8} />
          <Circle cx='10' cy='19' r='0.75' fill={colors.surface} opacity={isDark ? 0.08 : 0.25} />
        </Pattern>
      </Defs>

      <PaperBackdropLayers
        width={w}
        height={h}
        backdrop={backdrop}
        colors={colors}
        isDark={isDark}
      />

      {/* Matte cut-paper texture veil */}
      <Rect x='0' y='0' width={w} height={h} fill='url(#paperWorldGrain)' />

      {/* Quiet inner frame hairline */}
      <Rect
        x='5'
        y='5'
        width={Math.max(0, w - 10)}
        height={Math.max(0, h - 10)}
        rx='22'
        ry='22'
        fill='none'
        stroke={colors.line}
        strokeOpacity={0.75}
        strokeWidth='1.5'
      />
    </Svg>
  );
};

export const PaperWorldBoard: React.FC<PaperWorldBoardProps> = ({
  width,
  height,
  backdrop,
  stickers,
  selectedStickerId,
  isDropHovered = false,
  reducedMotion,
  onSelectSticker,
  onMoveSticker,
  onRegisterBoardView,
  getStickerAccessibilityLabel,
  stickerHint,
  boardAccessibilityLabel,
  moveHereAccessibilityLabel,
  moveHereHint,
}) => {
  const { colors, isDark } = useThemeColors();
  const [dragPreview, setDragPreview] = useState<DragPreview | null>(null);

  const dragCandidateRef = useRef<DragCandidate | null>(null);
  const activeDragRef = useRef<DragCandidate | null>(null);
  const latestRef = useRef({
    width,
    height,
    stickers,
    selectedStickerId,
    onSelectSticker,
    onMoveSticker,
  });
  latestRef.current = {
    width,
    height,
    stickers,
    selectedStickerId,
    onSelectSticker,
    onMoveSticker,
  };

  const [panResponder] = useState(() => {
    const clearDrag = () => {
      dragCandidateRef.current = null;
      activeDragRef.current = null;
      setDragPreview(null);
    };

    const computeNormalizedFromGesture = (candidate: DragCandidate, dx: number, dy: number) => {
      const { width: w, height: h } = latestRef.current;
      const safeW = Math.max(1, w);
      const safeH = Math.max(1, h);
      return clampNormalizedPosition(
        (candidate.startX + dx) / safeW,
        (candidate.startY + dy) / safeH,
        candidate.size,
        safeW,
        safeH,
      );
    };

    return PanResponder.create({
      onStartShouldSetPanResponder: () => false,
      onMoveShouldSetPanResponderCapture: (_event, gestureState) =>
        dragCandidateRef.current !== null &&
        gestureState.numberActiveTouches <= 1 &&
        Math.hypot(gestureState.dx, gestureState.dy) >= DRAG_THRESHOLD,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => {
        const candidate = dragCandidateRef.current;
        if (!candidate) return;
        activeDragRef.current = candidate;
        const cur = latestRef.current;
        if (cur.selectedStickerId !== candidate.id) {
          cur.onSelectSticker(candidate.id);
        }
        const initial = computeNormalizedFromGesture(candidate, 0, 0);
        setDragPreview({ id: candidate.id, x: initial.x, y: initial.y });
      },
      onPanResponderMove: (_event, gestureState) => {
        const active = activeDragRef.current;
        if (!active) return;
        const pos = computeNormalizedFromGesture(active, gestureState.dx, gestureState.dy);
        setDragPreview({ id: active.id, x: pos.x, y: pos.y });
      },
      onPanResponderRelease: (_event, gestureState) => {
        const active = activeDragRef.current;
        clearDrag();
        if (!active) return;
        const finalPos = computeNormalizedFromGesture(active, gestureState.dx, gestureState.dy);
        latestRef.current.onMoveSticker(active.id, finalPos.x, finalPos.y);
      },
      onPanResponderTerminate: clearDrag,
    });
  });

  const displayedStickers = useMemo(() => {
    if (!dragPreview) return stickers;
    return stickers.map((sticker) =>
      sticker.id === dragPreview.id ? { ...sticker, x: dragPreview.x, y: dragPreview.y } : sticker,
    );
  }, [dragPreview, stickers]);

  const handleCanvasSurfacePress = (event: GestureResponderEvent) => {
    dragCandidateRef.current = null;
    if (!selectedStickerId) return;
    const touch = event?.nativeEvent;
    if (!touch || !Number.isFinite(touch.locationX) || !Number.isFinite(touch.locationY)) {
      return;
    }
    const selected = stickers.find((item) => item.id === selectedStickerId);
    if (!selected || width <= 0 || height <= 0) return;
    const clamped = clampNormalizedPosition(
      touch.locationX / width,
      touch.locationY / height,
      selected.size,
      width,
      height,
    );
    onMoveSticker(selectedStickerId, clamped.x, clamped.y);
  };

  return (
    <View
      ref={onRegisterBoardView}
      {...webGameDragSurface}
      collapsable={false}
      style={[
        styles.board,
        {
          width,
          height,
          borderColor: isDropHovered ? colors.mossInk : colors.lip,
          backgroundColor: colors.surface,
        },
        WEB_DRAG_STYLE,
      ]}
      testID='paper-world-board'
      {...panResponder.panHandlers}
    >
      <View style={StyleSheet.absoluteFillObject} pointerEvents='none' accessible={false}>
        <PaperBackdropSvg
          width={width}
          height={height}
          backdrop={backdrop}
          colors={colors}
          isDark={isDark}
        />
      </View>

      <Pressable
        style={StyleSheet.absoluteFillObject}
        testID='paper-world-canvas-surface'
        accessibilityRole={selectedStickerId ? 'button' : 'image'}
        accessibilityLabel={
          selectedStickerId && moveHereAccessibilityLabel
            ? moveHereAccessibilityLabel
            : boardAccessibilityLabel
        }
        accessibilityHint={selectedStickerId ? moveHereHint : undefined}
        onPressIn={() => {
          dragCandidateRef.current = null;
        }}
        onPress={handleCanvasSurfacePress}
      />

      {displayedStickers.map((sticker) => {
        const pixelSize = STICKER_PIXEL_SIZES[sticker.size];
        const frameSize = pixelSize + RING_TOTAL_INSET;
        const centerX = sticker.x * width;
        const centerY = sticker.y * height;
        const isSelected = sticker.id === selectedStickerId;
        const isDragging = dragPreview?.id === sticker.id;

        return (
          <Pressable
            key={sticker.id}
            testID={`paper-world-sticker-${sticker.id}`}
            accessibilityRole='button'
            accessibilityLabel={getStickerAccessibilityLabel(sticker)}
            accessibilityHint={stickerHint}
            accessibilityState={{ selected: isSelected }}
            onPressIn={() => {
              dragCandidateRef.current = {
                id: sticker.id,
                startX: sticker.x * width,
                startY: sticker.y * height,
                size: sticker.size,
              };
            }}
            onPress={() => {
              dragCandidateRef.current = null;
              onSelectSticker(sticker.id);
            }}
            style={[
              styles.stickerFrame,
              {
                width: frameSize,
                height: frameSize,
                left: centerX - frameSize / 2,
                top: centerY - frameSize / 2,
                borderColor: isSelected ? colors.textLight : 'transparent',
                opacity: isDragging && !reducedMotion ? 0.92 : 1,
              },
            ]}
          >
            <View
              pointerEvents='none'
              style={[sticker.flipped && styles.flipped, isDark && styles.duskSticker]}
            >
              <GamePicture name={sticker.picture} size={pixelSize} />
            </View>
          </Pressable>
        );
      })}
    </View>
  );
};

const styles = StyleSheet.create({
  board: {
    borderRadius: Radius.well,
    borderWidth: 2,
    overflow: 'hidden',
    position: 'relative',
  },
  stickerFrame: {
    position: 'absolute',
    borderWidth: RING_BORDER_WIDTH,
    padding: RING_PADDING,
    borderRadius: Radius.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  flipped: {
    transform: [{ scaleX: -1 }],
  },
  duskSticker: {
    opacity: DUSK_STICKER_OPACITY,
  },
});
