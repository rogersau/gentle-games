import React, {
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  PanResponder,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  type GestureResponderEvent,
  type GestureResponderHandlers,
  type NativeTouchEvent,
  type ViewStyle,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import { Circle, Path } from 'react-native-svg';
import type { TranslationKey } from '../i18n/types';
import { ThemeColors } from '../types';
import { AppModal } from '../ui/components';
import { ControlIcon } from '../ui/components/ControlIcon';
import { GamePicture } from '../ui/components/GamePicture';
import { Lip, ON_ACCENT_TEXT, Radius, Space, TypeStyle, tonalLip } from '../ui/tokens';
import {
  DRAWING_COLOR_TRANSLATION_KEYS,
  DRAWING_PALETTE_COLORS,
  DRAWING_PRESET_COLORS,
} from '../utils/drawingColors';
import {
  decimateDrawingPoints,
  DRAWING_HISTORY_MAX_POINTS_PER_ENTRY,
  pointsToSmoothPath,
} from '../utils/drawingPersistence';
import { webGameDragSurface } from '../utils/pwaInteractionGuards';
import { useThemeColors } from '../utils/theme';
import type { Point } from './DrawingCanvas';
import { useGlitterPaint } from './GlitterPaint';
import { getRainbowColorAt, nextRainbowOffset, RainbowStrokeSvg } from './RainbowPaint';

export { pointsToSmoothPath };

export const COLOR_BUTTON_HIT_SLOP = 4;
export const GESTURE_DECIMATE_SLACK = 128;

export const getTouchPoint = (touch: NativeTouchEvent | undefined): Point | undefined => {
  if (!touch) return undefined;
  const { locationX: x, locationY: y } = touch;
  return Number.isFinite(x) && Number.isFinite(y) ? { x, y } : undefined;
};

export const resolveEventTouchPoint = (
  event: GestureResponderEvent | undefined,
  touchId: NativeTouchEvent['identifier'],
): Point | undefined => {
  const touch = event?.nativeEvent;
  if (!touch) return undefined;
  return getTouchPoint(
    touch.changedTouches?.find(({ identifier }) => identifier === touchId) ??
      (touch.identifier === touchId ? touch : undefined),
  );
};

/** Append a point if moved beyond `minDistanceSq`, deferring O(n) decimation past budget + slack. */
export const appendStrokePoint = (
  points: readonly Point[],
  candidate: Point,
  minDistanceSq: number,
): Point[] | null => {
  const prev = points[points.length - 1];
  if (prev) {
    const dx = candidate.x - prev.x;
    const dy = candidate.y - prev.y;
    if (dx * dx + dy * dy < minDistanceSq) return null;
  }
  const next = [...points, candidate];
  return next.length > DRAWING_HISTORY_MAX_POINTS_PER_ENTRY + GESTURE_DECIMATE_SLACK
    ? decimateDrawingPoints(next, DRAWING_HISTORY_MAX_POINTS_PER_ENTRY)
    : next;
};

export type BrushTool = 'base' | 'rainbow' | 'sparkle' | 'eraser';

type BaseStrokeEntry = {
  id: string;
  actionId: string;
  points: Point[];
  width: number;
  regionId?: string;
};

export type BrushStrokeEntry =
  | (BaseStrokeEntry & {
      kind: 'stroke';
      color: string;
      sparkle?: boolean;
      rainbow?: boolean;
      rainbowOffset?: number;
    })
  | (BaseStrokeEntry & { kind: 'erase' });

export const createPaintStrokeEntry = (params: {
  id: string;
  point: Point;
  tool: BrushTool;
  color: string;
  widths: Record<BrushTool, number>;
  rainbowOffsetRef: { current: number };
  regionId?: string;
}): BrushStrokeEntry => {
  const { id, point, tool, color, widths, rainbowOffsetRef, regionId } = params;
  const common = {
    id,
    actionId: id,
    points: [point],
    width: widths[tool],
    ...('regionId' in params ? { regionId } : {}),
  };
  if (tool === 'eraser') return { ...common, kind: 'erase' };
  if (tool === 'rainbow') {
    const rainbowOffset = rainbowOffsetRef.current;
    rainbowOffsetRef.current = nextRainbowOffset(rainbowOffset);
    return {
      ...common,
      kind: 'stroke',
      color: getRainbowColorAt(rainbowOffset),
      rainbow: true,
      rainbowOffset,
    };
  }
  return tool === 'sparkle'
    ? { ...common, kind: 'stroke', color, sparkle: true }
    : { ...common, kind: 'stroke', color };
};

export function useCanvasHistory<TEntry, TGesture>(opts: {
  initialHistory: TEntry[];
  resetKey?: string;
  compact: (entries: TEntry[]) => TEntry[];
  onHistoryChange?: (history: TEntry[]) => void;
}) {
  const { initialHistory, resetKey, compact, onHistoryChange } = opts;
  const [state, setState] = useState(() => ({
    history: compact(initialHistory),
    beforeClear: null as TEntry[] | null,
  }));
  const stateRef = useRef(state);
  const prevInitRef = useRef({ initialHistory, resetKey });
  const nextActionIdRef = useRef(0);
  const rainbowOffsetRef = useRef(0);
  const [activeGesture, setActiveGesture] = useState<TGesture | null>(null);
  const activeGestureRef = useRef<TGesture | null>(null);

  // Responder events and navigation can arrive before React renders the preceding update.
  const replaceHistory = useCallback(
    (history: TEntry[], beforeClear = stateRef.current.beforeClear) => {
      const next = { history, beforeClear };
      stateRef.current = next;
      setState(next);
    },
    [],
  );

  const replaceActiveGesture = useCallback((next: TGesture | null) => {
    activeGestureRef.current = next;
    setActiveGesture(next);
  }, []);

  useEffect(() => {
    const prev = prevInitRef.current;
    if (prev.initialHistory === initialHistory && prev.resetKey === resetKey) return;
    prevInitRef.current = { initialHistory, resetKey };
    replaceActiveGesture(null);
    replaceHistory(compact(initialHistory), null);
  }, [initialHistory, resetKey, compact, replaceActiveGesture, replaceHistory]);

  useEffect(() => {
    onHistoryChange?.(state.history);
  }, [state.history, onHistoryChange]);

  const clearCanvas = useCallback(() => {
    replaceActiveGesture(null);
    if (stateRef.current.history.length > 0) replaceHistory([], stateRef.current.history);
  }, [replaceActiveGesture, replaceHistory]);

  const undo = useCallback(
    (sliceLast?: (history: TEntry[]) => TEntry[]) => {
      const { history, beforeClear } = stateRef.current;
      if (history.length === 0) {
        if (beforeClear) replaceHistory(beforeClear, null);
        return;
      }
      replaceHistory(sliceLast ? sliceLast(history) : history.slice(0, -1));
    },
    [replaceHistory],
  );

  return {
    history: state.history,
    beforeClear: state.beforeClear,
    stateRef,
    activeGesture,
    activeGestureRef,
    nextActionIdRef,
    rainbowOffsetRef,
    replaceHistory,
    replaceActiveGesture,
    clearCanvas,
    undo,
  };
}

/** Single-touch PanResponder that locks onto the granting finger and reads latest callbacks via ref. */
export function useSingleTouchResponder<
  TGesture extends { touchId: NativeTouchEvent['identifier'] },
>(opts: {
  activeGestureRef: { current: TGesture | null };
  replaceActiveGesture: (next: TGesture | null) => void;
  onGrant: (point: Point, touchId: NativeTouchEvent['identifier']) => void;
  onPoint: (gesture: TGesture, point: Point) => TGesture;
  onRelease: (gesture: TGesture) => void;
}) {
  const { activeGestureRef, replaceActiveGesture, onGrant, onPoint, onRelease } = opts;
  const handlersRef = useRef({ onGrant, onPoint, onRelease });
  useLayoutEffect(() => {
    handlersRef.current = { onGrant, onPoint, onRelease };
  });

  const [panResponder] = useState(() => {
    const advance = (gesture: TGesture, event?: GestureResponderEvent) => {
      const point = resolveEventTouchPoint(event, gesture.touchId);
      return point ? handlersRef.current.onPoint(gesture, point) : gesture;
    };
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => activeGestureRef.current === null,
      onPanResponderGrant: ({ nativeEvent }) => {
        const touch = nativeEvent.changedTouches?.[0] ?? nativeEvent;
        const point = getTouchPoint(touch);
        if (point) handlersRef.current.onGrant(point, touch.identifier);
      },
      onPanResponderMove: (event) => {
        const gesture = activeGestureRef.current;
        if (!gesture) return;
        const updated = advance(gesture, event);
        if (updated !== gesture) replaceActiveGesture(updated);
      },
      onPanResponderRelease: (event) => {
        const gesture = activeGestureRef.current;
        if (!gesture) return;
        replaceActiveGesture(null);
        handlersRef.current.onRelease(advance(gesture, event));
      },
      onPanResponderTerminate: () => replaceActiveGesture(null),
    });
  });
  return panResponder;
}

export function usePaintPalette<TTool extends string, TPaint extends TTool>(opts: {
  tool: TTool;
  baseTool: TPaint;
  eraserTool: TTool;
  rainbowTool: TTool;
  setTool: (next: TTool) => void;
  announcements: Partial<Record<TPaint, TranslationKey>>;
}) {
  const { tool, baseTool, eraserTool, rainbowTool, setTool, announcements } = opts;
  const { t } = useTranslation();
  const [lastPaintTool, setLastPaintTool] = useState<TPaint>(baseTool);
  const [selectedColor, setSelectedColor] = useState<string>(DRAWING_PALETTE_COLORS[0]);
  const [customColors, setCustomColors] = useState<string[]>([]);
  const [showColorPicker, setShowColorPicker] = useState(false);
  const [announcement, setAnnouncement] = useState('');
  const allColors = useMemo(() => [...DRAWING_PALETTE_COLORS, ...customColors], [customColors]);

  const handleColorSelect = (color: string) => {
    setSelectedColor(color);
    const restore = tool === eraserTool ? lastPaintTool : tool === rainbowTool ? baseTool : null;
    if (!restore) return;
    setTool(restore);
    if (tool === rainbowTool) setLastPaintTool(baseTool);
    const key = announcements[restore];
    if (key) setAnnouncement(t(key));
  };

  const selectPresetColor = (color: string) => {
    const normalized = color.toUpperCase();
    setCustomColors((prev) =>
      [...DRAWING_PALETTE_COLORS, ...prev].some((c) => c.toUpperCase() === normalized)
        ? prev
        : [...prev.slice(-3), normalized],
    );
    handleColorSelect(normalized);
    setShowColorPicker(false);
  };

  return {
    selectedColor,
    customColors,
    allColors,
    showColorPicker,
    setShowColorPicker,
    announcement,
    setAnnouncement,
    setLastPaintTool,
    handleColorSelect,
    selectPresetColor,
  };
}

export type PaintPaletteState = Omit<
  ReturnType<typeof usePaintPalette>,
  'setLastPaintTool' | 'setAnnouncement'
>;

export const createPaintThemedStyles = (colors: ThemeColors) => {
  const line = colors.line ?? colors.border;
  const lip = colors.lip ?? colors.border;
  const actionFill = colors.action ?? colors.primary;
  const actionLip = colors.actionLip ?? actionFill;
  const sunken = colors.sunken ?? colors.surfaceGame;
  return StyleSheet.create({
    tray: { backgroundColor: sunken },
    swatch: { borderColor: line },
    swatchRingSelected: { borderColor: colors.text },
    customColorButton: { backgroundColor: colors.surface, borderColor: colors.outline ?? line },
    toolButton: { backgroundColor: colors.surface, borderColor: line, ...tonalLip(lip) },
    toolButtonActive: {
      backgroundColor: actionFill,
      borderColor: actionLip,
      borderBottomColor: actionLip,
    },
    toolButtonDisabled: {
      backgroundColor: sunken,
      borderColor: line,
      borderBottomColor: line,
      borderBottomWidth: 1.5,
      marginBottom: Lip.width - 1.5,
    },
  });
};

export type PaintThemedStyles = ReturnType<typeof createPaintThemedStyles>;

const ColorSwatch: React.FC<{
  testID: string;
  color: string;
  selected: boolean;
  label: string;
  hint: string;
  themed: PaintThemedStyles;
  onPress: () => void;
}> = ({ testID, color, selected, label, hint, themed, onPress }) => (
  <TouchableOpacity
    testID={testID}
    style={[paintStyles.colorButton, selected && themed.swatchRingSelected]}
    onPress={onPress}
    hitSlop={COLOR_BUTTON_HIT_SLOP}
    accessibilityRole='button'
    accessibilityLabel={label}
    accessibilityHint={hint}
    accessibilityState={{ selected }}
    {...{ 'aria-pressed': selected }}
  >
    <View style={[paintStyles.swatch, themed.swatch, { backgroundColor: color }]} />
  </TouchableOpacity>
);

export const PaintTouchOverlay: React.FC<{
  panHandlers: GestureResponderHandlers;
  testID?: string;
}> = ({ panHandlers, testID }) => (
  <View
    {...webGameDragSurface}
    collapsable={false}
    testID={testID}
    style={[
      paintStyles.touchOverlay,
      Platform.OS === 'web' && ({ touchAction: 'none' } as ViewStyle),
    ]}
    {...panHandlers}
  />
);

export interface PaintToolSpec {
  testID?: string;
  label: string;
  accessibilityLabel: string;
  accessibilityHint?: string;
  accessibilityRole?: 'button' | 'switch';
  selected?: boolean;
  checked?: boolean;
  active?: boolean;
  disabled?: boolean;
  numberOfLines?: number;
  onPress: () => void;
  icon: (iconColor: string) => React.ReactNode;
}

const SHARED_TOOL_KEYS = {
  drawing: {
    rainbowLabel: 'games.drawing.tools.rainbow',
    rainbowA11y: 'games.drawing.rainbowTool',
    sparkleLabel: 'games.drawing.tools.sparkle',
    sparkleA11y: 'games.drawing.sparkleTool',
  },
  coloringIn: {
    rainbowLabel: 'games.coloringIn.tools.rainbow',
    rainbowA11y: 'games.coloringIn.rainbowTool',
    sparkleLabel: 'games.coloringIn.tools.sparkle',
    sparkleA11y: 'games.coloringIn.sparkleTool',
  },
} as const satisfies Record<
  'drawing' | 'coloringIn',
  Record<'rainbowLabel' | 'rainbowA11y' | 'sparkleLabel' | 'sparkleA11y', TranslationKey>
>;

type GlitterMark = { kind: string; sparkle?: boolean; color?: string };

export function usePaintCanvas<
  TEntry extends GlitterMark,
  TGesture extends { entry: GlitterMark },
  TTool extends string,
  TPaint extends TTool,
>(opts: {
  ref: React.ForwardedRef<{ clear: () => void; getHistory: () => TEntry[] }>;
  initialHistory: TEntry[];
  resetKey?: string;
  compact: (entries: TEntry[]) => TEntry[];
  onHistoryChange?: (history: TEntry[]) => void;
  glitterTileSize: number;
  tool: TTool;
  baseTool: TPaint;
  eraserTool: TTool;
  rainbowTool: TTool;
  setTool: (next: TTool) => void;
  announcements: Partial<Record<TPaint, TranslationKey>>;
}) {
  const theme = useThemeColors();
  const { t } = useTranslation();
  const themedPaint = useMemo(() => createPaintThemedStyles(theme.colors), [theme.colors]);
  const canvas = useCanvasHistory<TEntry, TGesture>({
    initialHistory: opts.initialHistory,
    resetKey: opts.resetKey,
    compact: opts.compact,
    onHistoryChange: opts.onHistoryChange,
  });
  const glitter = useGlitterPaint(
    canvas.history,
    canvas.activeGesture?.entry,
    opts.glitterTileSize,
  );
  const palette = usePaintPalette({
    tool: opts.tool,
    baseTool: opts.baseTool,
    eraserTool: opts.eraserTool,
    rainbowTool: opts.rainbowTool,
    setTool: opts.setTool,
    announcements: opts.announcements,
  });
  useImperativeHandle(
    opts.ref,
    () => ({ clear: canvas.clearCanvas, getHistory: () => canvas.stateRef.current.history }),
    [canvas.clearCanvas, canvas.stateRef],
  );
  return {
    ...theme,
    t,
    themedPaint,
    ...canvas,
    canUndo: canvas.history.length > 0 || canvas.beforeClear !== null,
    glitterDefs: glitter.defs,
    paint: glitter.paint,
    palette,
  };
}

export function useSharedBrushTools(opts: {
  mode: 'drawing' | 'coloringIn';
  tool: string;
  canUndo: boolean;
  undoUnavailableWhenDisabled: boolean;
  onSelect: (tool: 'rainbow' | 'sparkle' | 'eraser') => void;
  onUndo: () => void;
  testIDs: { rainbow: string; sparkle: string; eraser?: string; undo?: string };
}): Record<'rainbow' | 'sparkle' | 'eraser' | 'undo', PaintToolSpec> {
  const { t } = useTranslation();
  const { mode, tool, canUndo, undoUnavailableWhenDisabled, onSelect, onUndo, testIDs } = opts;
  const k = SHARED_TOOL_KEYS[mode];
  return {
    rainbow: {
      testID: testIDs.rainbow,
      label: t(k.rainbowLabel),
      accessibilityLabel: t(k.rainbowA11y),
      selected: tool === 'rainbow',
      onPress: () => onSelect('rainbow'),
      icon: () => <GamePicture name='rainbow' size={26} />,
    },
    sparkle: {
      testID: testIDs.sparkle,
      label: t(k.sparkleLabel),
      accessibilityLabel: t(k.sparkleA11y),
      selected: tool === 'sparkle',
      onPress: () => onSelect('sparkle'),
      icon: (c) => <ControlIcon name='sparkle' color={c} size={26} />,
    },
    eraser: {
      testID: testIDs.eraser,
      label: t('games.drawing.tools.eraser'),
      accessibilityLabel: t('games.drawing.eraserTool'),
      selected: tool === 'eraser',
      onPress: () => onSelect('eraser'),
      icon: (c) => <ControlIcon name='eraser' color={c} size={26} />,
    },
    undo: {
      testID: testIDs.undo,
      label: t('games.drawing.undo'),
      accessibilityLabel: t(
        !canUndo && undoUnavailableWhenDisabled
          ? 'games.drawing.undoUnavailable'
          : 'games.drawing.undo',
      ),
      disabled: !canUndo,
      numberOfLines: 1,
      onPress: onUndo,
      icon: (c) => <ControlIcon name='undo' color={c} size={26} />,
    },
  };
}

export const PaintControls: React.FC<{
  bottomInset: number;
  colors: ThemeColors;
  themed: PaintThemedStyles;
  palette: PaintPaletteState;
  hideSelection: boolean;
  eraserHintKey: TranslationKey;
  tools: readonly PaintToolSpec[];
}> = ({ bottomInset, colors, themed, palette, hideSelection, eraserHintKey, tools }) => {
  const { t } = useTranslation();
  const colorLabel = (color: string, isCustom: boolean) => {
    const key = isCustom ? undefined : DRAWING_COLOR_TRANSLATION_KEYS[color.toUpperCase()];
    return key ? t(key) : t('games.drawing.customColour', { hex: color });
  };
  const {
    allColors,
    customColors,
    selectedColor,
    showColorPicker,
    setShowColorPicker,
    announcement,
    handleColorSelect,
    selectPresetColor,
  } = palette;
  const colorHint = t(hideSelection ? eraserHintKey : 'games.drawing.colourButtonHint');
  const upperSelected = selectedColor.toUpperCase();

  return (
    <>
      <View style={[paintStyles.toolbar, { paddingBottom: Math.max(8, bottomInset) }]}>
        <View style={[paintStyles.colorPalette, themed.tray]}>
          {allColors.map((color) => (
            <ColorSwatch
              key={color}
              testID='palette-color-button'
              color={color}
              selected={selectedColor === color && !hideSelection}
              label={colorLabel(color, customColors.includes(color))}
              hint={colorHint}
              themed={themed}
              onPress={() => handleColorSelect(color)}
            />
          ))}
          <TouchableOpacity
            testID='open-color-picker'
            style={[
              paintStyles.colorButton,
              paintStyles.customColorButton,
              themed.customColorButton,
            ]}
            onPress={() => setShowColorPicker(true)}
            hitSlop={COLOR_BUTTON_HIT_SLOP}
            accessibilityRole='button'
            accessibilityLabel={t('games.drawing.addColour')}
            accessibilityHint={t('games.drawing.addColourHint')}
          >
            <Text style={[paintStyles.plusText, { color: colors.text }]}>+</Text>
          </TouchableOpacity>
        </View>

        <View style={paintStyles.toolButtons}>
          {tools.map((btn, index) => {
            const active = btn.active ?? btn.selected ?? btn.checked ?? false;
            const ink = btn.disabled
              ? colors.textLight
              : active
                ? (colors.actionInk ?? ON_ACCENT_TEXT)
                : colors.text;
            const accessibilityState =
              btn.disabled !== undefined
                ? { disabled: btn.disabled }
                : btn.checked !== undefined
                  ? { checked: btn.checked }
                  : btn.selected !== undefined
                    ? { selected: btn.selected }
                    : undefined;
            return (
              <TouchableOpacity
                key={btn.testID ?? index}
                testID={btn.testID}
                style={[
                  paintStyles.toolButton,
                  themed.toolButton,
                  active && themed.toolButtonActive,
                  btn.disabled && themed.toolButtonDisabled,
                ]}
                onPress={btn.onPress}
                disabled={btn.disabled}
                accessibilityRole={btn.accessibilityRole ?? 'button'}
                accessibilityLabel={btn.accessibilityLabel}
                accessibilityHint={btn.accessibilityHint}
                accessibilityState={accessibilityState}
              >
                {btn.icon(ink)}
                <Text
                  numberOfLines={btn.numberOfLines}
                  style={[paintStyles.toolLabel, { color: ink }]}
                >
                  {btn.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      <Text
        accessibilityRole='alert'
        accessibilityLiveRegion='polite'
        style={paintStyles.accessibilityAnnouncement}
      >
        {announcement}
      </Text>

      <AppModal
        visible={showColorPicker}
        onClose={() => setShowColorPicker(false)}
        title={t('games.drawing.pickColour')}
        showClose={true}
        dismissOnBackdropPress={true}
      >
        <View style={paintStyles.colorGrid}>
          {DRAWING_PRESET_COLORS.map((color) => (
            <ColorSwatch
              key={color}
              testID='color-picker-preset-button'
              color={color}
              selected={upperSelected === color.toUpperCase() && !hideSelection}
              label={colorLabel(color, false)}
              hint={t('games.drawing.colourPickerPresetHint')}
              themed={themed}
              onPress={() => selectPresetColor(color)}
            />
          ))}
        </View>
      </AppModal>
    </>
  );
};

export type StrokeOrEraseMark = {
  kind: 'stroke' | 'erase';
  points: readonly Point[];
  width: number;
  color?: string;
  sparkle?: boolean;
  rainbow?: boolean;
  rainbowOffset?: number;
};

export const CanvasStrokeMark: React.FC<{
  entry: StrokeOrEraseMark;
  eraserColor: string;
  paintSparkle: (color: string) => string;
  rainbowCycleLength: number;
}> = ({ entry, eraserColor, paintSparkle, rainbowCycleLength }) => {
  const { points, width } = entry;
  if (points.length === 0) return null;
  if (entry.kind === 'stroke' && entry.rainbow) {
    return (
      <RainbowStrokeSvg
        points={points}
        width={width}
        cycleLength={rainbowCycleLength}
        startOffset={entry.rainbowOffset ?? 0}
      />
    );
  }
  const color =
    entry.kind === 'erase'
      ? eraserColor
      : entry.sparkle
        ? paintSparkle(entry.color ?? '')
        : (entry.color ?? eraserColor);
  return points.length === 1 ? (
    <Circle cx={points[0].x} cy={points[0].y} r={width / 2} fill={color} />
  ) : (
    <Path
      d={pointsToSmoothPath(points)}
      stroke={color}
      strokeWidth={width}
      strokeLinecap='round'
      strokeLinejoin='round'
      fill='none'
    />
  );
};

export const paintStyles = StyleSheet.create({
  container: { flex: 1, width: '100%', alignItems: 'center' },
  touchOverlay: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
  toolbar: { marginTop: Space.xs, width: '100%', alignItems: 'center', paddingBottom: Space.xs },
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
  colorButton: {
    width: 48,
    height: 48,
    borderRadius: Radius.full,
    borderWidth: 2.5,
    borderColor: 'transparent',
    padding: 2,
  },
  swatch: { flex: 1, borderRadius: Radius.full, borderWidth: 1.5 },
  customColorButton: {
    borderWidth: 1.5,
    padding: 0,
    justifyContent: 'center',
    alignItems: 'center',
  },
  plusText: { ...TypeStyle.title, textAlign: 'center' },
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
  toolLabel: { ...TypeStyle.label, fontSize: 15, textAlign: 'center' },
  colorGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: Space.sm,
    marginBottom: Space.lg,
  },
  accessibilityAnnouncement: { position: 'absolute', left: -1000, width: 1, height: 1 },
});
