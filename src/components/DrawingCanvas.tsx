import { ControlIcon } from '../ui/components/ControlIcon';
import { GamePicture } from '../ui/components/GamePicture';
import React, {
  useState,
  useRef,
  useEffect,
  useLayoutEffect,
  forwardRef,
  useImperativeHandle,
  useMemo,
  useCallback,
} from 'react';
import {
  View,
  StyleSheet,
  PanResponder,
  TouchableOpacity,
  Text,
  Platform,
  type GestureResponderEvent,
  type NativeTouchEvent,
  type ViewStyle,
} from 'react-native';
import { AppModal, AppButton } from '../ui/components';
import { useTranslation } from 'react-i18next';
import Svg, { Path, Circle, Rect, Polygon, Line } from 'react-native-svg';
import { ThemeColors } from '../types';
import { useThemeColors } from '../utils/theme';
import { webGameDragSurface } from '../utils/pwaInteractionGuards';
import { Space, Radius, TypeStyle, ON_ACCENT_TEXT, Lip, tonalLip } from '../ui/tokens';
import type { TranslationKey } from '../i18n/types';
import {
  compactDrawingHistory,
  decimateDrawingPoints,
  DRAWING_HISTORY_MAX_POINTS_PER_ENTRY,
} from '../utils/drawingPersistence';
import {
  DRAWING_COLOR_TRANSLATION_KEYS,
  DRAWING_PALETTE_COLORS,
  DRAWING_PRESET_COLORS,
} from '../utils/drawingColors';
import {
  DRAWING_GLITTER_STROKE_WIDTH,
  DRAWING_GLITTER_TILE_SIZE,
  useGlitterPaint,
} from './GlitterPaint';
import {
  DRAWING_RAINBOW_CYCLE_LENGTH,
  DRAWING_RAINBOW_STROKE_WIDTH,
  getRainbowColorAt,
  nextRainbowOffset,
  RainbowStrokeSvg,
} from './RainbowPaint';

export interface Point {
  x: number;
  y: number;
}

export interface Stroke {
  kind: 'stroke';
  id: string;
  actionId?: string;
  points: Point[];
  color: string;
  width: number;
  sparkle?: boolean;
  rainbow?: boolean;
  rainbowOffset?: number;
}

export interface Shape {
  kind: 'shape';
  id: string;
  actionId?: string;
  type: 'circle' | 'square' | 'triangle';
  x: number;
  y: number;
  size: number;
  color: string;
}

export interface ErasedRegion {
  kind: 'erase';
  id: string;
  actionId?: string;
  points: Point[];
  width: number;
}

// A history entry is a drawable action
export type HistoryEntry = Stroke | Shape | ErasedRegion;

type Tool = 'pen' | 'rainbow' | 'sparkle' | 'eraser' | 'shape';
type ShapeType = Shape['type'];
type SymmetryMode = 'none' | 'half' | 'quarter';
type ShapeChoice = { type: ShapeType; size: number };

type DrawingGesture = {
  entry: HistoryEntry;
  touchId: NativeTouchEvent['identifier'];
  width: number;
  height: number;
  symmetryMode: SymmetryMode;
};

const EMPTY_HISTORY: HistoryEntry[] = [];

const TOOL_INSTRUCTION_KEYS: Record<Tool, TranslationKey> = {
  pen: 'games.drawing.instruction',
  rainbow: 'games.drawing.rainbowInstruction',
  sparkle: 'games.drawing.sparkleInstruction',
  eraser: 'games.drawing.eraseInstruction',
  shape: 'games.drawing.shapeInstruction',
};

const SHAPE_TRANSLATION_KEYS: Record<ShapeType, TranslationKey> = {
  circle: 'games.drawing.shape.circle',
  square: 'games.drawing.shape.square',
  triangle: 'games.drawing.shape.triangle',
};

const SHAPES = ['circle', 'square', 'triangle'] as const;
const SHAPE_SIZES = [
  { size: 30, iconSize: 16, label: 'games.drawing.sizeSmall', name: 'small' },
  { size: 60, iconSize: 26, label: 'games.drawing.sizeMedium', name: 'medium' },
  { size: 100, iconSize: 36, label: 'games.drawing.sizeLarge', name: 'large' },
] as const;

const SYMMETRY_MODE_TRANSLATION_KEYS: Record<SymmetryMode, TranslationKey> = {
  none: 'games.drawing.symmetryMode.none',
  half: 'games.drawing.symmetryMode.half',
  quarter: 'games.drawing.symmetryMode.quarter',
};

const COLORS = DRAWING_PALETTE_COLORS;
const PRESET_COLORS = DRAWING_PRESET_COLORS;

interface DrawingCanvasProps {
  width: number;
  height: number;
  bottomInset?: number;
  initialHistory?: HistoryEntry[];
  onHistoryChange?: (history: HistoryEntry[]) => void;
  onInstructionChange?: (key: TranslationKey) => void;
  hideClear?: boolean;
  canvasBackgroundColor?: string;
}

export interface DrawingCanvasRef {
  clear: () => void;
  getHistory: () => HistoryEntry[];
}

/**
 * Convert an array of points into a smooth SVG path using quadratic Bézier
 * curves through the midpoints between consecutive points.
 */
const pointsToSmoothPath = (points: Point[]): string => {
  if (points.length === 2) {
    return `M ${points[0].x} ${points[0].y} L ${points[1].x} ${points[1].y}`;
  }

  let path = `M ${points[0].x} ${points[0].y}`;
  for (let i = 1; i < points.length - 1; i++) {
    const midX = (points[i].x + points[i + 1].x) / 2;
    const midY = (points[i].y + points[i + 1].y) / 2;
    path += ` Q ${points[i].x} ${points[i].y} ${midX} ${midY}`;
  }
  // Line to last point
  const last = points[points.length - 1];
  path += ` L ${last.x} ${last.y}`;
  return path;
};

/**
 * Get all symmetry offsets for a given mode
 * Returns array of [xMultiplier, yMultiplier] pairs
 * where (1,1) = original, (-1,1) = mirrored horizontally, etc.
 */
const getSymmetryOffsets = (mode: SymmetryMode): Array<[number, number]> => {
  if (mode === 'none') return [[1, 1]];
  if (mode === 'half')
    return [
      [1, 1],
      [-1, 1],
    ];
  if (mode === 'quarter')
    return [
      [1, 1],
      [-1, 1],
      [1, -1],
      [-1, -1],
    ];
  return [[1, 1]];
};

const getGestureEntries = ({
  entry,
  width,
  height,
  symmetryMode,
}: DrawingGesture): HistoryEntry[] =>
  getSymmetryOffsets(symmetryMode).map(([xMult, yMult], index) => {
    const mirror = ({ x, y }: Point): Point => ({
      x: xMult === 1 ? x : width - x,
      y: yMult === 1 ? y : height - y,
    });
    const id = `${entry.id}-${index}`;
    if (entry.kind === 'shape') return { ...entry, id, ...mirror(entry) };
    const points = index === 0 ? entry.points : entry.points.map(mirror);
    return { ...entry, id, points };
  });

const getTouchPoint = (touch: NativeTouchEvent | undefined): Point | undefined => {
  if (!touch) return undefined;
  const { locationX: x, locationY: y } = touch;
  if (Number.isFinite(x) && Number.isFinite(y)) return { x, y };
  return undefined;
};

export const DrawingCanvas = forwardRef<DrawingCanvasRef, DrawingCanvasProps>(
  (
    {
      width,
      height,
      bottomInset = 0,
      initialHistory = EMPTY_HISTORY,
      onHistoryChange,
      onInstructionChange,
      hideClear = false,
      canvasBackgroundColor: canvasBackgroundColorProp,
    },
    ref,
  ) => {
    const { colors } = useThemeColors();
    const canvasBackgroundColor = canvasBackgroundColorProp ?? colors.surface;
    const activeInk = colors.actionInk ?? ON_ACCENT_TEXT;
    const guideColor = colors.seaInk ?? colors.outline;
    const { t } = useTranslation();
    const themedStyles = useMemo(() => createThemedStyles(colors), [colors]);
    const [drawing, setDrawing] = useState(() => ({
      history: compactDrawingHistory(initialHistory),
      beforeClear: null as HistoryEntry[] | null,
    }));
    const { history, beforeClear } = drawing;
    const drawingRef = useRef(drawing);
    const initialHistoryRef = useRef(initialHistory);
    const nextActionIdRef = useRef(0);
    const rainbowOffsetRef = useRef(0);
    const [activeGesture, setActiveGesture] = useState<DrawingGesture | null>(null);
    const { defs: glitterDefs, paint } = useGlitterPaint(
      history,
      activeGesture?.entry,
      DRAWING_GLITTER_TILE_SIZE,
    );
    const activeGestureRef = useRef<DrawingGesture | null>(null);

    const [selectedColor, setSelectedColor] = useState('#FF6B6B');
    const [tool, setTool] = useState<Tool>('pen');
    const [lastDrawTool, setLastDrawTool] = useState<'pen' | 'sparkle'>('pen');
    useEffect(
      () => onInstructionChange?.(TOOL_INSTRUCTION_KEYS[tool]),
      [tool, onInstructionChange],
    );
    const [shape, setShape] = useState<ShapeChoice>({ type: 'circle', size: 60 });
    const [shapeDraft, setShapeDraft] = useState<ShapeChoice | null>(null);
    const [symmetryMode, setSymmetryMode] = useState<SymmetryMode>('none');
    const [showClearConfirm, setShowClearConfirm] = useState(false);
    const [showColorPicker, setShowColorPicker] = useState(false);
    const [customColors, setCustomColors] = useState<string[]>([]);
    const [accessibilityAnnouncement, setAccessibilityAnnouncement] = useState('');

    const settingsRef = useRef({ width, height, selectedColor, tool, shape, symmetryMode });
    useLayoutEffect(() => {
      settingsRef.current = { width, height, selectedColor, tool, shape, symmetryMode };
    }, [width, height, selectedColor, tool, shape, symmetryMode]);

    // Responder events and navigation can arrive before React renders the preceding update.
    const replaceHistory = useCallback(
      (history: HistoryEntry[], beforeClear = drawingRef.current.beforeClear) => {
        const next = { history, beforeClear };
        drawingRef.current = next;
        setDrawing(next);
      },
      [],
    );
    const replaceActiveGesture = useCallback((next: DrawingGesture | null) => {
      activeGestureRef.current = next;
      setActiveGesture(next);
    }, []);

    useEffect(() => {
      if (initialHistoryRef.current === initialHistory) return;
      initialHistoryRef.current = initialHistory;
      replaceActiveGesture(null);
      replaceHistory(compactDrawingHistory(initialHistory), null);
    }, [initialHistory, replaceActiveGesture, replaceHistory]);

    useEffect(() => {
      onHistoryChange?.(history);
    }, [history, onHistoryChange]);

    const clearCanvas = useCallback(() => {
      replaceActiveGesture(null);
      const { history } = drawingRef.current;
      if (history.length > 0) replaceHistory([], history);
    }, [replaceActiveGesture, replaceHistory]);

    useImperativeHandle(
      ref,
      () => ({
        clear: clearCanvas,
        getHistory: () => drawingRef.current.history,
      }),
      [clearCanvas],
    );

    const [panResponder] = useState(() => {
      const appendPoint = (gesture: DrawingGesture, event?: GestureResponderEvent) => {
        const { entry, touchId } = gesture;
        if (entry.kind === 'shape' || !event) return gesture;

        const touch = event.nativeEvent;
        const point = getTouchPoint(
          touch.changedTouches?.find(({ identifier }) => identifier === touchId) ??
            (touch.identifier === touchId ? touch : undefined),
        );
        if (!point) return gesture;

        const previous = entry.points[entry.points.length - 1];
        const dx = point.x - previous.x;
        const dy = point.y - previous.y;
        if (dx * dx + dy * dy < 4) return gesture;

        const points = decimateDrawingPoints(
          [...entry.points, point],
          DRAWING_HISTORY_MAX_POINTS_PER_ENTRY,
        );
        return { ...gesture, entry: { ...entry, points } };
      };

      return PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onPanResponderTerminationRequest: () => activeGestureRef.current === null,
        onPanResponderGrant: ({ nativeEvent }) => {
          const touch = nativeEvent.changedTouches?.[0] ?? nativeEvent;
          const point = getTouchPoint(touch);
          if (!point) return;

          const { width, height, selectedColor, tool, shape, symmetryMode } = settingsRef.current;
          const actionId = `action-${Date.now()}-${nextActionIdRef.current++}`;
          const base = { id: actionId, actionId };
          const entry: HistoryEntry = (() => {
            if (tool === 'shape') {
              return { ...base, kind: 'shape', ...shape, ...point, color: selectedColor };
            }
            if (tool === 'eraser') {
              return { ...base, kind: 'erase', points: [point], width: 30 };
            }
            if (tool === 'rainbow') {
              const rainbowOffset = rainbowOffsetRef.current;
              rainbowOffsetRef.current = nextRainbowOffset(rainbowOffset);
              return {
                ...base,
                kind: 'stroke',
                points: [point],
                width: DRAWING_RAINBOW_STROKE_WIDTH,
                color: getRainbowColorAt(rainbowOffset),
                rainbow: true,
                rainbowOffset,
              };
            }
            if (tool === 'sparkle') {
              return {
                ...base,
                kind: 'stroke',
                points: [point],
                width: DRAWING_GLITTER_STROKE_WIDTH,
                color: selectedColor,
                sparkle: true,
              };
            }
            return { ...base, kind: 'stroke', points: [point], width: 5, color: selectedColor };
          })();

          replaceActiveGesture({ entry, touchId: touch.identifier, width, height, symmetryMode });
        },
        onPanResponderMove: (event) => {
          const gesture = activeGestureRef.current;
          if (!gesture) return;
          const updated = appendPoint(gesture, event);
          if (updated !== gesture) replaceActiveGesture(updated);
        },
        onPanResponderRelease: (event) => {
          const gesture = activeGestureRef.current;
          if (!gesture) return;

          replaceActiveGesture(null);
          const entries = getGestureEntries(appendPoint(gesture, event));
          replaceHistory(compactDrawingHistory([...drawingRef.current.history, ...entries]));
        },
        onPanResponderTerminate: () => replaceActiveGesture(null),
      });
    });

    const handleClear = () => {
      setShowClearConfirm(true);
    };

    const handleCancelClear = () => {
      setShowClearConfirm(false);
    };

    const handleConfirmClear = () => {
      clearCanvas();
      setShowClearConfirm(false);
    };

    const handleUndo = () => {
      const { history: previous, beforeClear } = drawingRef.current;
      if (previous.length === 0) {
        if (beforeClear) replaceHistory(beforeClear, null);
        return;
      }

      const lastEntry = previous[previous.length - 1];
      let cutoff = previous.length - 1;
      while (
        lastEntry.actionId &&
        cutoff > 0 &&
        previous[cutoff - 1].actionId === lastEntry.actionId
      ) {
        cutoff -= 1;
      }
      replaceHistory(previous.slice(0, cutoff));
    };

    const handleColorSelect = (color: string) => {
      const wasEraserActive = tool === 'eraser';
      const wasRainbowActive = tool === 'rainbow';
      setSelectedColor(color);
      if (wasEraserActive) {
        setTool(lastDrawTool);
        setAccessibilityAnnouncement(
          t(
            lastDrawTool === 'sparkle'
              ? 'games.drawing.sparkleActivatedAnnouncement'
              : 'games.drawing.penActivatedAnnouncement',
          ),
        );
      } else if (wasRainbowActive) {
        setTool('pen');
        setLastDrawTool('pen');
        setAccessibilityAnnouncement(t('games.drawing.penActivatedAnnouncement'));
      }
    };

    const handleToolSelect = (selectedTool: Tool) => {
      if (selectedTool === 'shape') {
        setShapeDraft(shape);
      } else {
        setTool(selectedTool);
        if (selectedTool === 'pen' || selectedTool === 'sparkle') {
          setLastDrawTool(selectedTool);
        }
      }
    };

    const handleOpenColorPicker = () => {
      setShowColorPicker(true);
    };

    const handleCloseColorPicker = () => setShowColorPicker(false);

    const selectPresetColor = (color: string) => {
      const normalized = color.toUpperCase();

      setCustomColors((prev) => {
        const normalizedExisting = [...COLORS, ...prev].map((item) => item.toUpperCase());
        if (normalizedExisting.includes(normalized)) {
          return prev;
        }

        return [...prev.slice(-3), normalized];
      });

      handleColorSelect(normalized);
      handleCloseColorPicker();
    };

    const shapeChoice = shapeDraft ?? shape;
    const handleCloseShapePicker = () => setShapeDraft(null);
    const handleConfirmShape = () => {
      setShape(shapeChoice);
      setTool('shape');
      handleCloseShapePicker();
    };

    const cycleSymmetryMode = () => {
      const modes: SymmetryMode[] = ['none', 'half', 'quarter'];
      const currentIndex = modes.indexOf(symmetryMode);
      const nextIndex = (currentIndex + 1) % modes.length;
      setSymmetryMode(modes[nextIndex]);
    };

    const allColors = [...COLORS, ...customColors];

    const getColorLabel = (color: string, isCustom: boolean) => {
      if (isCustom) {
        return t('games.drawing.customColour', { hex: color });
      }

      const translationKey = COLOR_TRANSLATION_KEYS[color.toUpperCase()];
      return translationKey ? t(translationKey) : t('games.drawing.customColour', { hex: color });
    };

    const colorButtonHint =
      tool === 'eraser' || tool === 'rainbow'
        ? t('games.drawing.colourButtonEraserHint')
        : t('games.drawing.colourButtonHint');

    // Build SVG content from unified history.
    const renderHistoryEntry = useCallback(
      (entry: HistoryEntry) => {
        if (entry.kind === 'stroke' || entry.kind === 'erase') {
          const { id, points, width } = entry;
          if (points.length === 0) return null;
          if (entry.kind === 'stroke' && entry.rainbow) {
            return (
              <RainbowStrokeSvg
                key={id}
                points={points}
                width={width}
                cycleLength={DRAWING_RAINBOW_CYCLE_LENGTH}
                startOffset={entry.rainbowOffset ?? 0}
              />
            );
          }
          const color =
            entry.kind === 'erase'
              ? canvasBackgroundColor
              : entry.sparkle
                ? paint(entry.color)
                : entry.color;
          if (points.length === 1) {
            const [point] = points;
            return <Circle key={id} cx={point.x} cy={point.y} r={width / 2} fill={color} />;
          }

          return (
            <Path
              key={id}
              d={pointsToSmoothPath(points)}
              stroke={color}
              strokeWidth={width}
              strokeLinecap='round'
              strokeLinejoin='round'
              fill='none'
            />
          );
        }

        if (entry.kind === 'shape') {
          const halfSize = entry.size / 2;
          switch (entry.type) {
            case 'circle':
              return (
                <Circle key={entry.id} cx={entry.x} cy={entry.y} r={halfSize} fill={entry.color} />
              );
            case 'square':
              return (
                <Rect
                  key={entry.id}
                  x={entry.x - halfSize}
                  y={entry.y - halfSize}
                  width={entry.size}
                  height={entry.size}
                  fill={entry.color}
                />
              );
            case 'triangle': {
              const pts = `${entry.x},${entry.y - halfSize} ${entry.x - halfSize},${entry.y + halfSize} ${entry.x + halfSize},${entry.y + halfSize}`;
              return <Polygon key={entry.id} points={pts} fill={entry.color} />;
            }
          }
        }
      },
      [canvasBackgroundColor, paint],
    );

    const canClear = history.length > 0;
    const canUndo = canClear || beforeClear !== null;

    // Path construction is memoized so pointer movement only renders the live preview.
    const renderedHistory = useMemo(
      () => history.map((entry) => renderHistoryEntry(entry)),
      [history, renderHistoryEntry],
    );

    // Render symmetry guide lines
    const renderSymmetryGuides = () => {
      if (symmetryMode === 'none') return null;

      const centerX = width / 2;
      const centerY = height / 2;

      if (symmetryMode === 'half') {
        return (
          <Line
            x1={centerX}
            y1={0}
            x2={centerX}
            y2={height}
            stroke={guideColor}
            strokeOpacity={0.55}
            strokeWidth={1.5}
            strokeDasharray='6,6'
          />
        );
      }

      if (symmetryMode === 'quarter') {
        return (
          <>
            <Line
              x1={centerX}
              y1={0}
              x2={centerX}
              y2={height}
              stroke={guideColor}
              strokeOpacity={0.55}
              strokeWidth={1.5}
              strokeDasharray='6,6'
            />
            <Line
              x1={0}
              y1={centerY}
              x2={width}
              y2={centerY}
              stroke={guideColor}
              strokeOpacity={0.55}
              strokeWidth={1.5}
              strokeDasharray='6,6'
            />
          </>
        );
      }

      return null;
    };

    return (
      <View style={styles.container}>
        {/* Canvas: a paper sheet resting on the table, with a solid tonal lip */}
        <View
          style={[
            styles.canvasFrame,
            themedStyles.canvasFrame,
            { backgroundColor: canvasBackgroundColor },
          ]}
        >
          <View
            testID='drawing-canvas-container'
            style={[
              styles.canvasContainer,
              { width, height, backgroundColor: canvasBackgroundColor },
            ]}
          >
            <Svg
              width={width}
              height={height}
              style={[styles.canvas, { backgroundColor: canvasBackgroundColor }]}
            >
              {glitterDefs}
              {/* Canvas background */}
              <Path d={`M 0 0 H ${width} V ${height} H 0 Z`} fill={canvasBackgroundColor} />

              {renderedHistory}

              {activeGesture && getGestureEntries(activeGesture).map(renderHistoryEntry)}

              {renderSymmetryGuides()}
            </Svg>

            <View
              {...webGameDragSurface}
              collapsable={false}
              style={[
                styles.touchOverlay,
                Platform.OS === 'web' && ({ touchAction: 'none' } as ViewStyle),
              ]}
              {...panResponder.panHandlers}
            />
          </View>
        </View>

        {!onInstructionChange && (
          <Text style={[styles.drawingInstruction, { color: colors.textLight }]}>
            {t(TOOL_INSTRUCTION_KEYS[tool])}
          </Text>
        )}
        {/* Toolbar */}
        <View style={[styles.toolbar, { paddingBottom: Math.max(8, bottomInset) }]}>
          <View style={[styles.colorPalette, themedStyles.tray]}>
            {allColors.map((color) => {
              const isCustomColor = customColors.includes(color);
              const isSelected = selectedColor === color && tool !== 'eraser' && tool !== 'rainbow';
              return (
                <TouchableOpacity
                  key={color}
                  testID='palette-color-button'
                  style={[
                    styles.colorButton,
                    isSelected ? themedStyles.swatchRingSelected : undefined,
                  ]}
                  onPress={() => handleColorSelect(color)}
                  hitSlop={COLOR_BUTTON_HIT_SLOP}
                  accessibilityRole='button'
                  accessibilityLabel={getColorLabel(color, isCustomColor)}
                  accessibilityHint={colorButtonHint}
                  accessibilityState={{ selected: isSelected }}
                  {...{ 'aria-pressed': isSelected }}
                >
                  <View style={[styles.swatch, themedStyles.swatch, { backgroundColor: color }]} />
                </TouchableOpacity>
              );
            })}

            <TouchableOpacity
              testID='open-color-picker'
              style={[styles.colorButton, styles.customColorButton, themedStyles.customColorButton]}
              onPress={handleOpenColorPicker}
              hitSlop={COLOR_BUTTON_HIT_SLOP}
              accessibilityRole='button'
              accessibilityLabel={t('games.drawing.addColour')}
              accessibilityHint={t('games.drawing.addColourHint')}
            >
              <Text style={[styles.plusText, { color: colors.text }]}>+</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.toolButtons}>
            <TouchableOpacity
              style={[
                styles.toolButton,
                themedStyles.toolButton,
                tool === 'pen' ? themedStyles.toolButtonActive : undefined,
              ]}
              onPress={() => handleToolSelect('pen')}
              accessibilityRole='button'
              accessibilityLabel={t('games.drawing.penTool')}
              accessibilityState={{ selected: tool === 'pen' }}
            >
              <GamePicture name='pencil' size={26} />
              <Text style={[styles.toolLabel, { color: tool === 'pen' ? activeInk : colors.text }]}>
                {t('games.drawing.tools.pen')}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              testID='drawing-tool-rainbow'
              style={[
                styles.toolButton,
                themedStyles.toolButton,
                tool === 'rainbow' ? themedStyles.toolButtonActive : undefined,
              ]}
              onPress={() => handleToolSelect('rainbow')}
              accessibilityRole='button'
              accessibilityLabel={t('games.drawing.rainbowTool')}
              accessibilityState={{ selected: tool === 'rainbow' }}
            >
              <GamePicture name='rainbow' size={26} />
              <Text
                style={[styles.toolLabel, { color: tool === 'rainbow' ? activeInk : colors.text }]}
              >
                {t('games.drawing.tools.rainbow')}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              testID='drawing-tool-sparkle'
              style={[
                styles.toolButton,
                themedStyles.toolButton,
                tool === 'sparkle' ? themedStyles.toolButtonActive : undefined,
              ]}
              onPress={() => handleToolSelect('sparkle')}
              accessibilityRole='button'
              accessibilityLabel={t('games.drawing.sparkleTool')}
              accessibilityState={{ selected: tool === 'sparkle' }}
            >
              <ControlIcon
                name='sparkle'
                color={tool === 'sparkle' ? activeInk : colors.text}
                size={26}
              />
              <Text
                style={[styles.toolLabel, { color: tool === 'sparkle' ? activeInk : colors.text }]}
              >
                {t('games.drawing.tools.sparkle')}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.toolButton,
                themedStyles.toolButton,
                tool === 'shape' ? themedStyles.toolButtonActive : undefined,
              ]}
              onPress={() => handleToolSelect('shape')}
              accessibilityRole='button'
              accessibilityLabel={`${t('games.drawing.shapeTool')}, ${t(SHAPE_TRANSLATION_KEYS[shape.type])}`}
              accessibilityState={{ selected: tool === 'shape' }}
            >
              <ControlIcon
                name={shape.type}
                color={tool === 'shape' ? activeInk : colors.text}
                size={26}
              />
              <Text
                style={[styles.toolLabel, { color: tool === 'shape' ? activeInk : colors.text }]}
              >
                {t('games.drawing.tools.shapes')}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.toolButton,
                themedStyles.toolButton,
                symmetryMode !== 'none' ? themedStyles.toolButtonActive : undefined,
              ]}
              onPress={cycleSymmetryMode}
              accessibilityRole='button'
              accessibilityLabel={t('games.drawing.symmetry', {
                mode: t(SYMMETRY_MODE_TRANSLATION_KEYS[symmetryMode]),
              })}
              accessibilityHint={t('games.drawing.symmetryHint')}
            >
              <GamePicture name='butterfly' size={26} />
              <Text
                style={[
                  styles.toolLabel,
                  { color: symmetryMode !== 'none' ? activeInk : colors.text },
                ]}
              >
                {t(`games.drawing.mirrorState.${symmetryMode}`)}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.toolButton,
                themedStyles.toolButton,
                tool === 'eraser' ? themedStyles.toolButtonActive : undefined,
              ]}
              onPress={() => handleToolSelect('eraser')}
              accessibilityRole='button'
              accessibilityLabel={t('games.drawing.eraserTool')}
              accessibilityState={{ selected: tool === 'eraser' }}
            >
              <ControlIcon
                name='eraser'
                color={tool === 'eraser' ? activeInk : colors.text}
                size={26}
              />
              <Text
                style={[styles.toolLabel, { color: tool === 'eraser' ? activeInk : colors.text }]}
              >
                {t('games.drawing.tools.eraser')}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.toolButton,
                themedStyles.toolButton,
                !canUndo && themedStyles.toolButtonDisabled,
              ]}
              onPress={handleUndo}
              disabled={!canUndo}
              accessibilityRole='button'
              accessibilityLabel={t(
                !canUndo && hideClear ? 'games.drawing.undoUnavailable' : 'games.drawing.undo',
              )}
              accessibilityState={{ disabled: !canUndo }}
            >
              <ControlIcon name='undo' color={canUndo ? colors.text : colors.textLight} size={26} />
              <Text
                numberOfLines={1}
                style={[styles.toolLabel, { color: canUndo ? colors.text : colors.textLight }]}
              >
                {t('games.drawing.undo')}
              </Text>
            </TouchableOpacity>

            {!hideClear && (
              <TouchableOpacity
                testID='clear-drawing-button'
                style={[
                  styles.toolButton,
                  themedStyles.toolButton,
                  !canClear && themedStyles.toolButtonDisabled,
                ]}
                onPress={handleClear}
                disabled={!canClear}
                accessibilityRole='button'
                accessibilityLabel={t('games.drawing.clearCanvas')}
                accessibilityHint={t('games.drawing.clearHint')}
                accessibilityState={{ disabled: !canClear }}
              >
                <ControlIcon
                  name='bin'
                  color={canClear ? colors.text : colors.textLight}
                  size={26}
                />
                <Text
                  style={[styles.toolLabel, { color: canClear ? colors.text : colors.textLight }]}
                >
                  {t('games.drawing.tools.clear')}
                </Text>
              </TouchableOpacity>
            )}
          </View>
        </View>
        <Text
          accessibilityRole='alert'
          accessibilityLiveRegion='polite'
          style={styles.accessibilityAnnouncement}
        >
          {accessibilityAnnouncement}
        </Text>

        <AppModal
          visible={showClearConfirm}
          onClose={handleCancelClear}
          title={t('games.drawing.clearTitle')}
          showClose={false}
          dismissOnBackdropPress={false}
        >
          <Text style={[styles.modalText, themedStyles.modalText]}>
            {t('games.drawing.clearConfirmMessage')}
          </Text>

          <View style={styles.modalButtons}>
            <AppButton
              label={t('common.cancel')}
              variant='secondary'
              onPress={handleCancelClear}
              testID='clear-confirm-cancel'
            />
            <AppButton
              label={t('games.drawing.clearConfirm')}
              variant='danger'
              onPress={handleConfirmClear}
              testID='clear-confirm-accept'
            />
          </View>
        </AppModal>

        {/* Color Picker Modal */}
        <AppModal
          visible={showColorPicker}
          onClose={handleCloseColorPicker}
          title={t('games.drawing.pickColour')}
          showClose={true}
          dismissOnBackdropPress={true}
        >
          <View style={styles.colorGrid}>
            {PRESET_COLORS.map((color) => {
              const isSelected =
                selectedColor.toUpperCase() === color.toUpperCase() &&
                tool !== 'eraser' &&
                tool !== 'rainbow';
              return (
                <TouchableOpacity
                  key={color}
                  testID='color-picker-preset-button'
                  style={[
                    styles.colorButton,
                    isSelected ? themedStyles.swatchRingSelected : undefined,
                  ]}
                  onPress={() => selectPresetColor(color)}
                  hitSlop={COLOR_BUTTON_HIT_SLOP}
                  accessibilityRole='button'
                  accessibilityLabel={getColorLabel(color, false)}
                  accessibilityHint={t('games.drawing.colourPickerPresetHint')}
                  accessibilityState={{ selected: isSelected }}
                  {...{ 'aria-pressed': isSelected }}
                >
                  <View style={[styles.swatch, themedStyles.swatch, { backgroundColor: color }]} />
                </TouchableOpacity>
              );
            })}
          </View>
        </AppModal>

        {/* Shape Picker Modal */}
        <AppModal
          visible={shapeDraft !== null}
          onClose={handleCloseShapePicker}
          title={t('games.drawing.chooseShape')}
          showClose={false}
          dismissOnBackdropPress={true}
          contentStyle={{ maxHeight: '80%' }}
        >
          <View style={styles.shapeGrid}>
            {SHAPES.map((type) => {
              const selected = shapeChoice.type === type;
              const label = t(SHAPE_TRANSLATION_KEYS[type]);
              return (
                <TouchableOpacity
                  key={type}
                  testID={`shape-option-${type}`}
                  style={[
                    styles.shapeButton,
                    themedStyles.toolButton,
                    selected && themedStyles.toolButtonActive,
                  ]}
                  onPress={() => setShapeDraft({ ...shapeChoice, type })}
                  accessibilityRole='button'
                  accessibilityLabel={label}
                  accessibilityState={{ selected }}
                >
                  <ControlIcon name={type} color={selected ? activeInk : colors.text} size={32} />
                  <Text
                    style={[
                      styles.shapeLabel,
                      selected ? themedStyles.selectedLabel : themedStyles.modalText,
                    ]}
                  >
                    {label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <Text style={[styles.sizeLabel, themedStyles.modalText]}>{t('games.drawing.size')}</Text>
          <View style={styles.sizeOptions}>
            {SHAPE_SIZES.map(({ size, iconSize, label, name }) => {
              const selected = shapeChoice.size === size;
              return (
                <TouchableOpacity
                  key={size}
                  testID={`shape-size-${name}`}
                  style={[
                    styles.sizeControlButton,
                    themedStyles.toolButton,
                    selected && themedStyles.toolButtonActive,
                  ]}
                  onPress={() => setShapeDraft({ ...shapeChoice, size })}
                  accessibilityRole='button'
                  accessibilityLabel={t(label)}
                  accessibilityState={{ selected }}
                >
                  <ControlIcon
                    name={shapeChoice.type}
                    color={selected ? activeInk : colors.text}
                    size={iconSize}
                  />
                  <Text
                    style={[
                      styles.sizeControlText,
                      selected ? themedStyles.selectedLabel : themedStyles.modalText,
                    ]}
                  >
                    {t(label)}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <View style={styles.modalButtons}>
            <AppButton
              icon='back'
              label={t('common.cancel')}
              variant='ghost'
              onPress={handleCloseShapePicker}
            />
            <AppButton
              icon='check'
              label={t('common.done')}
              variant='primary'
              size='md'
              onPress={handleConfirmShape}
            />
          </View>
        </AppModal>
      </View>
    );
  },
);

const createThemedStyles = (colors: ThemeColors) => {
  const line = colors.line ?? colors.border;
  const lip = colors.lip ?? colors.border;
  const actionFill = colors.action ?? colors.primary;
  const actionLip = colors.actionLip ?? actionFill;
  const sunken = colors.sunken ?? colors.surfaceGame;
  return StyleSheet.create({
    modalText: { color: colors.text },
    selectedLabel: { color: colors.actionInk ?? ON_ACCENT_TEXT },
    canvasFrame: { borderColor: line, borderBottomColor: lip },
    tray: { backgroundColor: sunken },
    swatch: { borderColor: line },
    swatchRingSelected: { borderColor: colors.text },
    customColorButton: { backgroundColor: colors.surface, borderColor: colors.outline ?? line },
    toolButton: {
      backgroundColor: colors.surface,
      borderColor: line,
      ...tonalLip(lip),
    },
    toolButtonActive: {
      backgroundColor: actionFill,
      borderColor: actionLip,
      borderBottomColor: actionLip,
    },
    // Disabled: flat on the well, no lip. The margin keeps neighbours from moving.
    toolButtonDisabled: {
      backgroundColor: sunken,
      borderColor: line,
      borderBottomColor: line,
      borderBottomWidth: 1.5,
      marginBottom: Lip.width - 1.5,
    },
  });
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    width: '100%',
    alignItems: 'center',
  },
  canvasFrame: {
    borderRadius: Radius.card,
    borderWidth: 1.5,
    borderBottomWidth: Lip.width,
    overflow: 'hidden',
  },
  canvasContainer: {
    position: 'relative',
    borderRadius: Radius.card - 2,
    overflow: 'hidden',
  },
  canvas: {},
  touchOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  toolbar: {
    marginTop: Space.xs,
    width: '100%',
    alignItems: 'center',
    paddingBottom: Space.xs,
  },
  colorPalette: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    alignSelf: 'center',
    maxWidth: '100%',
    paddingHorizontal: Space.sm,
    paddingVertical: Space.xs,
    gap: Space.sm,
    alignItems: 'center',
    borderRadius: Radius.card,
  },
  // A constant 2.5px ring: transparent until selected, so nothing grows or jumps.
  colorButton: {
    width: 48,
    height: 48,
    borderRadius: Radius.full,
    borderWidth: 2.5,
    borderColor: 'transparent',
    padding: 2,
  },
  swatch: {
    flex: 1,
    borderRadius: Radius.full,
    borderWidth: 1.5,
  },
  customColorButton: {
    borderWidth: 1.5,
    padding: 0,
    justifyContent: 'center',
    alignItems: 'center',
  },
  plusText: {
    ...TypeStyle.title,
    textAlign: 'center',
  },
  toolButtons: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    width: '100%',
    gap: Space.sm,
    marginTop: Space.sm,
    paddingHorizontal: Space.xs,
    alignItems: 'center',
  },
  toolButton: {
    minWidth: 76,
    flexBasis: '22%',
    flexGrow: 1,
    maxWidth: 112,
    minHeight: 60,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Space.xs,
    paddingVertical: Space.sm,
    borderRadius: Radius.full,
    borderWidth: 1.5,
  },
  drawingInstruction: { ...TypeStyle.bodySm, textAlign: 'center', marginTop: Space.sm },
  toolLabel: { ...TypeStyle.label, fontSize: 15, textAlign: 'center' },
  modalText: {
    ...TypeStyle.body,
    textAlign: 'center',
    marginBottom: Space.lg,
  },
  colorGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: Space.sm,
    marginBottom: Space.xl,
  },
  modalButtons: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Space.md,
    justifyContent: 'center',
  },
  shapeGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: Space.sm,
    marginBottom: Space.xl,
  },
  shapeButton: {
    padding: Space.md,
    borderRadius: Radius.card,
    borderWidth: 1.5,
    alignItems: 'center',
    minWidth: 88,
    minHeight: 104,
    justifyContent: 'center',
    gap: Space.xs,
  },
  shapeLabel: {
    ...TypeStyle.label,
    fontSize: 15,
  },
  sizeLabel: {
    ...TypeStyle.label,
    textAlign: 'center',
    marginBottom: Space.md,
  },
  sizeOptions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: Space.sm,
    marginBottom: Space.lg,
  },
  sizeControlButton: {
    minHeight: 56,
    minWidth: 80,
    paddingHorizontal: Space.md,
    paddingVertical: Space.sm,
    borderRadius: Radius.control,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Space.xs,
  },
  accessibilityAnnouncement: {
    position: 'absolute',
    left: -1000,
    width: 1,
    height: 1,
  },
  sizeControlText: {
    ...TypeStyle.body,
    fontSize: 15,
  },
});

const COLOR_TRANSLATION_KEYS = DRAWING_COLOR_TRANSLATION_KEYS;
const COLOR_BUTTON_HIT_SLOP = 4;
