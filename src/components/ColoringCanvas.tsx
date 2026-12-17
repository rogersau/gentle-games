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
import {
  Image,
  PanResponder,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  type GestureResponderEvent,
  type NativeTouchEvent,
  type ViewStyle,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import Svg, { Circle, ClipPath, Defs, G, Path, Rect } from 'react-native-svg';
import type { ColoringPageDefinition } from '../assets/coloring-pages';
import type { TranslationKey } from '../i18n/types';
import { ThemeColors } from '../types';
import { AppModal } from '../ui/components';
import { ControlIcon } from '../ui/components/ControlIcon';
import { GamePicture } from '../ui/components/GamePicture';
import { ON_ACCENT_TEXT, Radius, Space, TypeStyle } from '../ui/tokens';
import {
  canvasPointToPagePoint,
  COLORING_BRUSH_WIDTH,
  COLORING_ERASER_WIDTH,
  ColoringHistoryEntry,
  coloringPointsToSmoothPath,
  compactColoringHistory,
  computePageRect,
  findRegionAtPagePoint,
  isRedundantRegionFill,
  PageRect,
} from '../utils/coloringLogic';
import {
  DRAWING_COLOR_TRANSLATION_KEYS,
  DRAWING_PALETTE_COLORS,
  DRAWING_PRESET_COLORS,
} from '../utils/drawingColors';
import {
  decimateDrawingPoints,
  DRAWING_HISTORY_MAX_POINTS_PER_ENTRY,
} from '../utils/drawingPersistence';
import { webGameDragSurface } from '../utils/pwaInteractionGuards';
import { COLORING_SPARKLE_STROKE_WIDTH } from '../utils/sparkleStroke';
import { useThemeColors } from '../utils/theme';
import type { Point } from './DrawingCanvas';
import { SparkleStrokeSvg } from './SparkleStrokeSvg';

type ColoringTool = 'crayon' | 'sparkle' | 'fill' | 'eraser';

type ActiveColoringGesture = {
  entry: Extract<ColoringHistoryEntry, { kind: 'stroke' | 'erase' }>;
  touchId: NativeTouchEvent['identifier'];
  pageRect: PageRect;
  viewBoxSize: number;
};

export interface ColoringCanvasRef {
  clear: () => void;
  getHistory: () => ColoringHistoryEntry[];
}

interface ColoringCanvasProps {
  page: ColoringPageDefinition;
  width: number;
  height: number;
  bottomInset?: number;
  initialHistory?: ColoringHistoryEntry[];
  onHistoryChange?: (history: ColoringHistoryEntry[]) => void;
  onInstructionChange?: (key: TranslationKey) => void;
}

const EMPTY_HISTORY: ColoringHistoryEntry[] = [];
const COLOR_BUTTON_HIT_SLOP = 4;
const LIGHT_PAPER_COLOR = '#FFFFFF';
const DARK_PAPER_COLOR = '#D8D3C8';

const getTouchPoint = (touch: NativeTouchEvent | undefined): Point | undefined => {
  if (!touch) return undefined;
  const { locationX: x, locationY: y } = touch;
  if (Number.isFinite(x) && Number.isFinite(y)) return { x, y };
  return undefined;
};

const getClipId = (pageId: string, regionId: string): string => `clip-${pageId}-${regionId}`;

const getInstructionKey = (tool: ColoringTool, stayInLines: boolean): TranslationKey => {
  if (tool === 'fill') return 'games.coloringIn.fillInstruction';
  if (tool === 'eraser') return 'games.coloringIn.eraseInstruction';
  if (tool === 'sparkle') {
    return stayInLines
      ? 'games.coloringIn.sparkleInLinesInstruction'
      : 'games.coloringIn.sparkleFreeInstruction';
  }
  return stayInLines
    ? 'games.coloringIn.crayonInLinesInstruction'
    : 'games.coloringIn.crayonFreeInstruction';
};

export const ColoringCanvas = forwardRef<ColoringCanvasRef, ColoringCanvasProps>(
  (
    {
      page,
      width,
      height,
      bottomInset = 0,
      initialHistory = EMPTY_HISTORY,
      onHistoryChange,
      onInstructionChange,
    },
    ref,
  ) => {
    const { colors, resolvedMode } = useThemeColors();
    const { t } = useTranslation();
    const themedStyles = useMemo(() => createThemedStyles(colors), [colors]);
    const paperColor = resolvedMode === 'dark' ? DARK_PAPER_COLOR : LIGHT_PAPER_COLOR;

    const [state, setState] = useState(() => ({
      history: compactColoringHistory(initialHistory),
      beforeClear: null as ColoringHistoryEntry[] | null,
    }));
    const { history, beforeClear } = state;
    const stateRef = useRef(state);
    const initialHistoryRef = useRef(initialHistory);
    const pageIdRef = useRef(page.id);
    const nextActionIdRef = useRef(0);

    const [activeGesture, setActiveGesture] = useState<ActiveColoringGesture | null>(null);
    const activeGestureRef = useRef<ActiveColoringGesture | null>(null);

    const [selectedColor, setSelectedColor] = useState<string>(DRAWING_PALETTE_COLORS[0]);
    const [tool, setTool] = useState<ColoringTool>('crayon');
    const [lastPaintTool, setLastPaintTool] = useState<'crayon' | 'sparkle' | 'fill'>('crayon');
    const [stayInLines, setStayInLines] = useState(true);
    const [showColorPicker, setShowColorPicker] = useState(false);
    const [customColors, setCustomColors] = useState<string[]>([]);
    const [accessibilityAnnouncement, setAccessibilityAnnouncement] = useState('');

    const pageRect = useMemo(() => computePageRect(width, height), [width, height]);
    const regionMap = useMemo(
      () => new Map(page.regions.map((region) => [region.id, region])),
      [page.regions],
    );

    useEffect(() => {
      onInstructionChange?.(getInstructionKey(tool, stayInLines));
    }, [tool, stayInLines, onInstructionChange]);

    const settingsRef = useRef({
      page,
      pageRect,
      selectedColor,
      tool,
      stayInLines,
    });
    useLayoutEffect(() => {
      settingsRef.current = { page, pageRect, selectedColor, tool, stayInLines };
    }, [page, pageRect, selectedColor, tool, stayInLines]);

    const replaceHistory = useCallback(
      (nextHistory: ColoringHistoryEntry[], nextBeforeClear = stateRef.current.beforeClear) => {
        const next = { history: nextHistory, beforeClear: nextBeforeClear };
        stateRef.current = next;
        setState(next);
      },
      [],
    );

    const replaceActiveGesture = useCallback((next: ActiveColoringGesture | null) => {
      activeGestureRef.current = next;
      setActiveGesture(next);
    }, []);

    useEffect(() => {
      if (initialHistoryRef.current === initialHistory && pageIdRef.current === page.id) return;
      initialHistoryRef.current = initialHistory;
      pageIdRef.current = page.id;
      replaceActiveGesture(null);
      replaceHistory(compactColoringHistory(initialHistory), null);
    }, [initialHistory, page.id, replaceActiveGesture, replaceHistory]);

    useEffect(() => {
      onHistoryChange?.(history);
    }, [history, onHistoryChange]);

    const clearCanvas = useCallback(() => {
      replaceActiveGesture(null);
      const { history: current } = stateRef.current;
      if (current.length > 0) replaceHistory([], current);
    }, [replaceActiveGesture, replaceHistory]);

    useImperativeHandle(
      ref,
      () => ({
        clear: clearCanvas,
        getHistory: () => stateRef.current.history,
      }),
      [clearCanvas],
    );

    const [panResponder] = useState(() => {
      const appendPoint = (gesture: ActiveColoringGesture, event?: GestureResponderEvent) => {
        if (!event) return gesture;
        const { entry, touchId, pageRect: rect, viewBoxSize } = gesture;
        const touch = event.nativeEvent;
        const rawPoint = getTouchPoint(
          touch.changedTouches?.find(({ identifier }) => identifier === touchId) ??
            (touch.identifier === touchId ? touch : undefined),
        );
        if (!rawPoint) return gesture;

        const pagePoint = canvasPointToPagePoint(rawPoint, rect, viewBoxSize, true);
        if (!pagePoint) return gesture;

        const previous = entry.points[entry.points.length - 1];
        const dx = pagePoint.x - previous.x;
        const dy = pagePoint.y - previous.y;
        if (dx * dx + dy * dy < 9) return gesture;

        const points = decimateDrawingPoints(
          [...entry.points, pagePoint],
          DRAWING_HISTORY_MAX_POINTS_PER_ENTRY,
        );
        return { ...gesture, entry: { ...entry, points } };
      };

      return PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onPanResponderTerminationRequest: () => activeGestureRef.current === null,
        onPanResponderGrant: ({ nativeEvent }) => {
          const touch = nativeEvent.changedTouches?.[0] ?? nativeEvent;
          const rawPoint = getTouchPoint(touch);
          if (!rawPoint) return;

          const {
            page: currentPage,
            pageRect: rect,
            selectedColor: color,
            tool: currentTool,
            stayInLines: assistInLines,
          } = settingsRef.current;

          const pagePoint = canvasPointToPagePoint(rawPoint, rect, currentPage.viewBoxSize, false);
          if (!pagePoint) return;

          const actionId = `color-${Date.now()}-${nextActionIdRef.current++}`;

          if (currentTool === 'fill') {
            const region = findRegionAtPagePoint(currentPage, pagePoint);
            if (!region) return;
            if (isRedundantRegionFill(stateRef.current.history, region.id, color)) return;
            const fillEntry: ColoringHistoryEntry = {
              kind: 'fill',
              id: actionId,
              actionId,
              regionId: region.id,
              color,
            };
            replaceHistory(compactColoringHistory([...stateRef.current.history, fillEntry]));
            return;
          }

          let lockedRegionId: string | undefined;
          if (assistInLines) {
            const region = findRegionAtPagePoint(currentPage, pagePoint);
            if (!region) return;
            lockedRegionId = region.id;
          }

          const entry: ActiveColoringGesture['entry'] =
            currentTool === 'eraser'
              ? {
                  kind: 'erase',
                  id: actionId,
                  actionId,
                  points: [pagePoint],
                  width: COLORING_ERASER_WIDTH,
                  regionId: lockedRegionId,
                }
              : currentTool === 'sparkle'
                ? {
                    kind: 'stroke',
                    id: actionId,
                    actionId,
                    points: [pagePoint],
                    width: COLORING_SPARKLE_STROKE_WIDTH,
                    color,
                    regionId: lockedRegionId,
                    sparkle: true,
                  }
                : {
                    kind: 'stroke',
                    id: actionId,
                    actionId,
                    points: [pagePoint],
                    width: COLORING_BRUSH_WIDTH,
                    color,
                    regionId: lockedRegionId,
                  };

          replaceActiveGesture({
            entry,
            touchId: touch.identifier,
            pageRect: rect,
            viewBoxSize: currentPage.viewBoxSize,
          });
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
          const finalGesture = appendPoint(gesture, event);
          replaceHistory(compactColoringHistory([...stateRef.current.history, finalGesture.entry]));
        },
        onPanResponderTerminate: () => replaceActiveGesture(null),
      });
    });

    const handleUndo = () => {
      const { history: previous, beforeClear: savedBeforeClear } = stateRef.current;
      if (previous.length === 0) {
        if (savedBeforeClear) replaceHistory(savedBeforeClear, null);
        return;
      }
      replaceHistory(previous.slice(0, -1));
    };

    const handleColorSelect = (color: string) => {
      const wasEraserActive = tool === 'eraser';
      setSelectedColor(color);
      if (wasEraserActive) {
        setTool(lastPaintTool);
        setAccessibilityAnnouncement(
          t(
            lastPaintTool === 'fill'
              ? 'games.coloringIn.fillActivatedAnnouncement'
              : lastPaintTool === 'sparkle'
                ? 'games.coloringIn.sparkleActivatedAnnouncement'
                : 'games.coloringIn.crayonActivatedAnnouncement',
          ),
        );
      }
    };

    const handleToolSelect = (nextTool: ColoringTool) => {
      setTool(nextTool);
      if (nextTool === 'crayon' || nextTool === 'sparkle' || nextTool === 'fill') {
        setLastPaintTool(nextTool);
      }
    };

    const handleToggleStayInLines = () => {
      setStayInLines((prev) => {
        const next = !prev;
        setAccessibilityAnnouncement(
          t(
            next
              ? 'games.coloringIn.stayInLinesOnAnnouncement'
              : 'games.coloringIn.stayInLinesOffAnnouncement',
          ),
        );
        return next;
      });
    };

    const selectPresetColor = (color: string) => {
      const normalized = color.toUpperCase();
      setCustomColors((prev) => {
        const normalizedExisting = [...DRAWING_PALETTE_COLORS, ...prev].map((item) =>
          item.toUpperCase(),
        );
        if (normalizedExisting.includes(normalized)) return prev;
        return [...prev.slice(-3), normalized];
      });
      handleColorSelect(normalized);
      setShowColorPicker(false);
    };

    const allColors = [...DRAWING_PALETTE_COLORS, ...customColors];

    const getColorLabel = (color: string, isCustom: boolean) => {
      if (isCustom) {
        return t('games.drawing.customColour', { hex: color });
      }
      const translationKey = DRAWING_COLOR_TRANSLATION_KEYS[color.toUpperCase()];
      return translationKey ? t(translationKey) : t('games.drawing.customColour', { hex: color });
    };

    const colorButtonHint =
      tool === 'eraser'
        ? t('games.coloringIn.colourButtonEraserHint')
        : t('games.drawing.colourButtonHint');

    // Memoize ClipPath definitions per page so dragging never re-registers clip paths
    const clipDefs = useMemo(
      () => (
        <Defs>
          {page.regions.map((region) => (
            <ClipPath key={region.id} id={getClipId(page.id, region.id)}>
              <Path d={region.path} clipRule='evenodd' />
            </ClipPath>
          ))}
        </Defs>
      ),
      [page],
    );

    const renderEntry = useCallback(
      (entry: ColoringHistoryEntry) => {
        if (entry.kind === 'fill') {
          const region = regionMap.get(entry.regionId);
          if (!region) return null;
          return <Path key={entry.id} d={region.path} fill={entry.color} fillRule='evenodd' />;
        }

        const { id, points, width: strokeWidth, regionId } = entry;
        const strokeColor = entry.kind === 'erase' ? paperColor : entry.color;
        if (points.length === 0) return null;

        const mark =
          entry.kind === 'stroke' && entry.sparkle ? (
            <SparkleStrokeSvg
              id={id}
              points={points}
              color={entry.color}
              width={strokeWidth}
              pathD={points.length > 1 ? coloringPointsToSmoothPath(points) : ''}
            />
          ) : points.length === 1 ? (
            <Circle cx={points[0].x} cy={points[0].y} r={strokeWidth / 2} fill={strokeColor} />
          ) : (
            <Path
              d={coloringPointsToSmoothPath(points)}
              stroke={strokeColor}
              strokeWidth={strokeWidth}
              strokeLinecap='round'
              strokeLinejoin='round'
              fill='none'
            />
          );

        if (regionId && regionMap.has(regionId)) {
          return (
            <G key={id} clipPath={`url(#${getClipId(page.id, regionId)})`}>
              {mark}
            </G>
          );
        }

        return <G key={id}>{mark}</G>;
      },
      [page.id, paperColor, regionMap],
    );

    const renderedHistory = useMemo(
      () => history.map((entry) => renderEntry(entry)),
      [history, renderEntry],
    );

    const canUndo = history.length > 0 || beforeClear !== null;

    return (
      <View style={styles.container}>
        <View
          testID='coloring-canvas-container'
          style={[styles.canvasContainer, { width, height, backgroundColor: colors.surfaceGame }]}
        >
          <View
            testID='coloring-page-frame'
            style={[
              styles.pageFrame,
              {
                left: pageRect.x,
                top: pageRect.y,
                width: pageRect.size,
                height: pageRect.size,
                backgroundColor: paperColor,
              },
            ]}
          >
            <Svg
              width={pageRect.size}
              height={pageRect.size}
              viewBox={`0 0 ${page.viewBoxSize} ${page.viewBoxSize}`}
              testID='coloring-svg'
            >
              {clipDefs}
              <Rect
                x={0}
                y={0}
                width={page.viewBoxSize}
                height={page.viewBoxSize}
                fill={paperColor}
              />
              {renderedHistory}
              {activeGesture && renderEntry(activeGesture.entry)}
            </Svg>

            <Image
              source={page.overlay}
              style={styles.inkOverlay}
              resizeMode='contain'
              fadeDuration={0}
              accessible={false}
              testID='coloring-ink-overlay'
            />
          </View>

          <View
            {...webGameDragSurface}
            collapsable={false}
            testID='coloring-touch-overlay'
            style={[
              styles.touchOverlay,
              Platform.OS === 'web' && ({ touchAction: 'none' } as ViewStyle),
            ]}
            {...panResponder.panHandlers}
          />
        </View>

        <View style={[styles.toolbar, { paddingBottom: Math.max(8, bottomInset) }]}>
          <View style={styles.colorPalette}>
            {allColors.map((color) => {
              const isCustomColor = customColors.includes(color);
              const isSelected = selectedColor === color && tool !== 'eraser';
              return (
                <TouchableOpacity
                  key={color}
                  testID='palette-color-button'
                  style={[
                    styles.colorButton,
                    { backgroundColor: color },
                    isSelected ? styles.selectedColor : undefined,
                  ]}
                  onPress={() => handleColorSelect(color)}
                  hitSlop={COLOR_BUTTON_HIT_SLOP}
                  accessibilityRole='button'
                  accessibilityLabel={getColorLabel(color, isCustomColor)}
                  accessibilityHint={colorButtonHint}
                  accessibilityState={{ selected: isSelected }}
                  {...{ 'aria-pressed': isSelected }}
                />
              );
            })}

            <TouchableOpacity
              testID='open-color-picker'
              style={[styles.colorButton, styles.customColorButton, themedStyles.toolButton]}
              onPress={() => setShowColorPicker(true)}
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
              testID='coloring-tool-crayon'
              style={[
                styles.toolButton,
                themedStyles.toolButton,
                tool === 'crayon' ? themedStyles.toolButtonActive : undefined,
              ]}
              onPress={() => handleToolSelect('crayon')}
              accessibilityRole='button'
              accessibilityLabel={t('games.coloringIn.crayonTool')}
              accessibilityState={{ selected: tool === 'crayon' }}
            >
              <GamePicture name='crayon' size={26} />
              <Text
                style={[
                  styles.toolLabel,
                  { color: tool === 'crayon' ? ON_ACCENT_TEXT : colors.text },
                ]}
              >
                {t('games.coloringIn.tools.crayon')}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              testID='coloring-tool-sparkle'
              style={[
                styles.toolButton,
                themedStyles.toolButton,
                tool === 'sparkle' ? themedStyles.toolButtonActive : undefined,
              ]}
              onPress={() => handleToolSelect('sparkle')}
              accessibilityRole='button'
              accessibilityLabel={t('games.coloringIn.sparkleTool')}
              accessibilityState={{ selected: tool === 'sparkle' }}
            >
              <ControlIcon
                name='sparkle'
                color={tool === 'sparkle' ? ON_ACCENT_TEXT : colors.text}
                size={26}
              />
              <Text
                style={[
                  styles.toolLabel,
                  { color: tool === 'sparkle' ? ON_ACCENT_TEXT : colors.text },
                ]}
              >
                {t('games.coloringIn.tools.sparkle')}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              testID='coloring-tool-fill'
              style={[
                styles.toolButton,
                themedStyles.toolButton,
                tool === 'fill' ? themedStyles.toolButtonActive : undefined,
              ]}
              onPress={() => handleToolSelect('fill')}
              accessibilityRole='button'
              accessibilityLabel={t('games.coloringIn.fillTool')}
              accessibilityState={{ selected: tool === 'fill' }}
            >
              <ControlIcon
                name='fill'
                color={tool === 'fill' ? ON_ACCENT_TEXT : colors.text}
                size={26}
              />
              <Text
                style={[
                  styles.toolLabel,
                  { color: tool === 'fill' ? ON_ACCENT_TEXT : colors.text },
                ]}
              >
                {t('games.coloringIn.tools.fill')}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              testID='coloring-stay-in-lines-toggle'
              style={[
                styles.toolButton,
                themedStyles.toolButton,
                stayInLines ? themedStyles.toolButtonActive : undefined,
              ]}
              onPress={handleToggleStayInLines}
              accessibilityRole='switch'
              accessibilityLabel={t('games.coloringIn.stayInLinesLabel')}
              accessibilityHint={t('games.coloringIn.stayInLinesHint')}
              accessibilityState={{ checked: stayInLines }}
            >
              <ControlIcon
                name='stayInLines'
                color={stayInLines ? ON_ACCENT_TEXT : colors.text}
                size={26}
              />
              <Text
                numberOfLines={1}
                style={[styles.toolLabel, { color: stayInLines ? ON_ACCENT_TEXT : colors.text }]}
              >
                {t(
                  stayInLines
                    ? 'games.coloringIn.stayInLinesOn'
                    : 'games.coloringIn.stayInLinesOff',
                )}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              testID='coloring-tool-eraser'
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
                color={tool === 'eraser' ? ON_ACCENT_TEXT : colors.text}
                size={26}
              />
              <Text
                style={[
                  styles.toolLabel,
                  { color: tool === 'eraser' ? ON_ACCENT_TEXT : colors.text },
                ]}
              >
                {t('games.drawing.tools.eraser')}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              testID='coloring-undo-button'
              style={[
                styles.toolButton,
                themedStyles.toolButton,
                !canUndo && { backgroundColor: colors.sunken, borderColor: colors.line },
              ]}
              onPress={handleUndo}
              disabled={!canUndo}
              accessibilityRole='button'
              accessibilityLabel={t(
                !canUndo ? 'games.drawing.undoUnavailable' : 'games.drawing.undo',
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
          visible={showColorPicker}
          onClose={() => setShowColorPicker(false)}
          title={t('games.drawing.pickColour')}
          showClose={true}
          dismissOnBackdropPress={true}
        >
          <View style={styles.colorGrid}>
            {DRAWING_PRESET_COLORS.map((color) => {
              const isSelected =
                selectedColor.toUpperCase() === color.toUpperCase() && tool !== 'eraser';
              return (
                <TouchableOpacity
                  key={color}
                  testID='color-picker-preset-button'
                  style={[
                    styles.gridColorButton,
                    { backgroundColor: color },
                    isSelected ? styles.gridColorSelected : undefined,
                  ]}
                  onPress={() => selectPresetColor(color)}
                  hitSlop={COLOR_BUTTON_HIT_SLOP}
                  accessibilityRole='button'
                  accessibilityLabel={getColorLabel(color, false)}
                  accessibilityHint={t('games.drawing.colourPickerPresetHint')}
                  accessibilityState={{ selected: isSelected }}
                  {...{ 'aria-pressed': isSelected }}
                />
              );
            })}
          </View>
        </AppModal>
      </View>
    );
  },
);

const createThemedStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    toolButton: { backgroundColor: colors.surface, borderColor: colors.border },
    toolButtonActive: {
      backgroundColor: colors.primary,
      borderColor: colors.primary,
    },
  });

const styles = StyleSheet.create({
  container: {
    flex: 1,
    width: '100%',
    alignItems: 'center',
  },
  canvasContainer: {
    position: 'relative',
    borderRadius: Radius.lg,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  pageFrame: {
    position: 'absolute',
    overflow: 'hidden',
    borderRadius: Radius.md,
  },
  inkOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: '100%',
    height: '100%',
    pointerEvents: 'none',
  },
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
    paddingHorizontal: Space.xs,
    paddingVertical: Space.xs,
    gap: Space.sm,
    alignItems: 'center',
  },
  colorButton: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 2,
    borderColor: '#E8E4E1',
  },
  customColorButton: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  plusText: {
    fontSize: 24,
    fontWeight: '600',
  },
  selectedColor: {
    borderColor: '#5A5A5A',
    borderWidth: 3,
    transform: [{ scale: 1.1 }],
  },
  toolButtons: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    width: '100%',
    gap: 8,
    marginTop: 8,
    paddingHorizontal: Space.xs,
    alignItems: 'center',
  },
  toolButton: {
    width: '30%',
    maxWidth: 112,
    minHeight: 60,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
    paddingVertical: 10,
    borderRadius: Radius.full,
    borderWidth: 2,
  },
  toolLabel: {
    ...TypeStyle.bodySm,
    textAlign: 'center',
  },
  colorGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 8,
    marginBottom: 16,
  },
  gridColorButton: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 2,
    borderColor: '#E8E4E1',
  },
  gridColorSelected: {
    borderColor: '#5A5A5A',
    borderWidth: 3,
    transform: [{ scale: 1.1 }],
  },
  accessibilityAnnouncement: {
    position: 'absolute',
    left: -1000,
    width: 1,
    height: 1,
  },
});
