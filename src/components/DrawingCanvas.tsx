import React, { forwardRef, memo, useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View, type NativeTouchEvent } from 'react-native';
import Svg, { Circle, Line, Path, Polygon, Rect } from 'react-native-svg';
import type { TranslationKey } from '../i18n/types';
import { AppButton, AppModal } from '../ui/components';
import { ControlIcon } from '../ui/components/ControlIcon';
import { GamePicture } from '../ui/components/GamePicture';
import { Lip, ON_ACCENT_TEXT, Radius, Space, TypeStyle } from '../ui/tokens';
import { compactDrawingHistory } from '../utils/drawingPersistence';
import { DRAWING_GLITTER_STROKE_WIDTH, DRAWING_GLITTER_TILE_SIZE } from './GlitterPaint';
import {
  appendStrokePoint,
  CanvasStrokeMark,
  createPaintStrokeEntry,
  PaintControls,
  paintStyles,
  PaintTouchOverlay,
  type PaintToolSpec,
  usePaintCanvas,
  useSharedBrushTools,
  useSingleTouchResponder,
} from './PaintCanvasShared';
import { DRAWING_RAINBOW_CYCLE_LENGTH, DRAWING_RAINBOW_STROKE_WIDTH } from './RainbowPaint';

export interface Point {
  x: number;
  y: number;
}
type BaseEntry = { id: string; actionId?: string };
export interface Stroke extends BaseEntry {
  kind: 'stroke';
  points: Point[];
  color: string;
  width: number;
  sparkle?: boolean;
  rainbow?: boolean;
  rainbowOffset?: number;
}
export interface Shape extends BaseEntry {
  kind: 'shape';
  type: 'circle' | 'square' | 'triangle';
  x: number;
  y: number;
  size: number;
  color: string;
}
export interface ErasedRegion extends BaseEntry {
  kind: 'erase';
  points: Point[];
  width: number;
}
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

const BRUSH_WIDTHS = {
  base: 5,
  sparkle: DRAWING_GLITTER_STROKE_WIDTH,
  rainbow: DRAWING_RAINBOW_STROKE_WIDTH,
  eraser: 30,
};
const EMPTY_HISTORY: HistoryEntry[] = [];
const TOOL_INSTRUCTION_KEYS: Record<Tool, TranslationKey> = {
  pen: 'games.drawing.instruction',
  rainbow: 'games.drawing.rainbowInstruction',
  sparkle: 'games.drawing.sparkleInstruction',
  eraser: 'games.drawing.eraseInstruction',
  shape: 'games.drawing.shapeInstruction',
};
const SHAPE_KEYS: Record<ShapeType, TranslationKey> = {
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
const SYMMETRY_MODES: readonly SymmetryMode[] = ['none', 'half', 'quarter'];
const SYMMETRY_OFFSETS: Record<SymmetryMode, ReadonlyArray<readonly [number, number]>> = {
  none: [[1, 1]],
  half: [
    [1, 1],
    [-1, 1],
  ],
  quarter: [
    [1, 1],
    [-1, 1],
    [1, -1],
    [-1, -1],
  ],
};
const SYMMETRY_KEYS: Record<SymmetryMode, TranslationKey> = {
  none: 'games.drawing.symmetryMode.none',
  half: 'games.drawing.symmetryMode.half',
  quarter: 'games.drawing.symmetryMode.quarter',
};

const getGestureEntries = ({
  entry,
  width,
  height,
  symmetryMode,
}: DrawingGesture): HistoryEntry[] =>
  SYMMETRY_OFFSETS[symmetryMode].map(([xMult, yMult], index) => {
    const mirror = ({ x, y }: Point): Point => ({
      x: xMult === 1 ? x : width - x,
      y: yMult === 1 ? y : height - y,
    });
    const id = `${entry.id}-${index}`;
    if (entry.kind === 'shape') return { ...entry, id, ...mirror(entry) };
    return { ...entry, id, points: index === 0 ? entry.points : entry.points.map(mirror) };
  });

const renderEntry = (
  entry: HistoryEntry,
  eraserColor: string,
  paint: (color: string) => string,
) => {
  if (entry.kind !== 'shape') {
    return (
      <CanvasStrokeMark
        key={entry.id}
        entry={entry}
        eraserColor={eraserColor}
        paintSparkle={paint}
        rainbowCycleLength={DRAWING_RAINBOW_CYCLE_LENGTH}
      />
    );
  }
  const half = entry.size / 2;
  if (entry.type === 'circle') {
    return <Circle key={entry.id} cx={entry.x} cy={entry.y} r={half} fill={entry.color} />;
  }
  if (entry.type === 'square') {
    return (
      <Rect
        key={entry.id}
        x={entry.x - half}
        y={entry.y - half}
        width={entry.size}
        height={entry.size}
        fill={entry.color}
      />
    );
  }
  const pts = `${entry.x},${entry.y - half} ${entry.x - half},${entry.y + half} ${entry.x + half},${entry.y + half}`;
  return <Polygon key={entry.id} points={pts} fill={entry.color} />;
};

const CommittedDrawingLayer = memo(function CommittedDrawingLayer({
  history,
  eraserColor,
  paint,
}: {
  history: readonly HistoryEntry[];
  eraserColor: string;
  paint: (color: string) => string;
}) {
  return <>{history.map((entry) => renderEntry(entry, eraserColor, paint))}</>;
});

const SymmetryGuides = memo(function SymmetryGuides({
  mode,
  width,
  height,
  color,
}: {
  mode: SymmetryMode;
  width: number;
  height: number;
  color: string;
}) {
  if (mode === 'none') return null;
  const line = { stroke: color, strokeOpacity: 0.55, strokeWidth: 1.5, strokeDasharray: '6,6' };
  return (
    <>
      <Line x1={width / 2} y1={0} x2={width / 2} y2={height} {...line} />
      {mode === 'quarter' && <Line x1={0} y1={height / 2} x2={width} y2={height / 2} {...line} />}
    </>
  );
});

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
    const [tool, setTool] = useState<Tool>('pen');
    const [shape, setShape] = useState<ShapeChoice>({ type: 'circle', size: 60 });
    const [shapeDraft, setShapeDraft] = useState<ShapeChoice | null>(null);
    const [symmetryMode, setSymmetryMode] = useState<SymmetryMode>('none');
    const [showClearConfirm, setShowClearConfirm] = useState(false);

    const {
      colors,
      t,
      themedPaint,
      history,
      canUndo,
      stateRef,
      activeGesture,
      activeGestureRef,
      nextActionIdRef,
      rainbowOffsetRef,
      replaceHistory,
      replaceActiveGesture,
      clearCanvas,
      undo,
      glitterDefs,
      paint,
      palette,
    } = usePaintCanvas<HistoryEntry, DrawingGesture, Tool, 'pen' | 'sparkle'>({
      ref,
      initialHistory,
      compact: compactDrawingHistory,
      onHistoryChange,
      glitterTileSize: DRAWING_GLITTER_TILE_SIZE,
      tool,
      baseTool: 'pen',
      eraserTool: 'eraser',
      rainbowTool: 'rainbow',
      setTool,
      announcements: {
        pen: 'games.drawing.penActivatedAnnouncement',
        sparkle: 'games.drawing.sparkleActivatedAnnouncement',
      },
    });

    const bgColor = canvasBackgroundColorProp ?? colors.surface;
    const activeInk = colors.actionInk ?? ON_ACCENT_TEXT;

    useEffect(
      () => onInstructionChange?.(TOOL_INSTRUCTION_KEYS[tool]),
      [tool, onInstructionChange],
    );

    const panResponder = useSingleTouchResponder<DrawingGesture>({
      activeGestureRef,
      replaceActiveGesture,
      onGrant: (point, touchId) => {
        const actionId = `action-${Date.now()}-${nextActionIdRef.current++}`;
        const entry: HistoryEntry =
          tool === 'shape'
            ? {
                id: actionId,
                actionId,
                kind: 'shape',
                ...shape,
                ...point,
                color: palette.selectedColor,
              }
            : createPaintStrokeEntry({
                id: actionId,
                point,
                tool: tool === 'pen' ? 'base' : tool,
                color: palette.selectedColor,
                widths: BRUSH_WIDTHS,
                rainbowOffsetRef,
              });
        replaceActiveGesture({ entry, touchId, width, height, symmetryMode });
      },
      onPoint: (gesture, point) => {
        if (gesture.entry.kind === 'shape') return gesture;
        const points = appendStrokePoint(gesture.entry.points, point, 4);
        return points ? { ...gesture, entry: { ...gesture.entry, points } } : gesture;
      },
      onRelease: (gesture) =>
        replaceHistory(
          compactDrawingHistory([...stateRef.current.history, ...getGestureEntries(gesture)]),
        ),
    });

    const handleUndo = () =>
      undo((prev) => {
        const lastActionId = prev[prev.length - 1].actionId;
        let cutoff = prev.length - 1;
        if (lastActionId) {
          while (cutoff > 0 && prev[cutoff - 1].actionId === lastActionId) cutoff -= 1;
        }
        return prev.slice(0, cutoff);
      });

    const handleToolSelect = (next: Tool) => {
      if (next === 'shape') {
        setShapeDraft(shape);
        return;
      }
      setTool(next);
      if (next === 'pen' || next === 'sparkle') palette.setLastPaintTool(next);
    };

    const shared = useSharedBrushTools({
      mode: 'drawing',
      tool,
      canUndo,
      undoUnavailableWhenDisabled: hideClear,
      onSelect: handleToolSelect,
      onUndo: handleUndo,
      testIDs: { rainbow: 'drawing-tool-rainbow', sparkle: 'drawing-tool-sparkle' },
    });

    const shapeChoice = shapeDraft ?? shape;
    const activeEntries = useMemo(
      () => (activeGesture ? getGestureEntries(activeGesture) : null),
      [activeGesture],
    );
    const canClear = history.length > 0;

    const toolButtons: PaintToolSpec[] = [
      {
        label: t('games.drawing.tools.pen'),
        accessibilityLabel: t('games.drawing.penTool'),
        selected: tool === 'pen',
        onPress: () => handleToolSelect('pen'),
        icon: () => <GamePicture name='pencil' size={26} />,
      },
      shared.rainbow,
      shared.sparkle,
      {
        label: t('games.drawing.tools.shapes'),
        accessibilityLabel: `${t('games.drawing.shapeTool')}, ${t(SHAPE_KEYS[shape.type])}`,
        selected: tool === 'shape',
        onPress: () => handleToolSelect('shape'),
        icon: (c) => <ControlIcon name={shape.type} color={c} size={26} />,
      },
      {
        label: t(`games.drawing.mirrorState.${symmetryMode}`),
        accessibilityLabel: t('games.drawing.symmetry', { mode: t(SYMMETRY_KEYS[symmetryMode]) }),
        accessibilityHint: t('games.drawing.symmetryHint'),
        active: symmetryMode !== 'none',
        onPress: () => setSymmetryMode((p) => SYMMETRY_MODES[(SYMMETRY_MODES.indexOf(p) + 1) % 3]),
        icon: () => <GamePicture name='butterfly' size={26} />,
      },
      shared.eraser,
      shared.undo,
      ...(!hideClear
        ? [
            {
              testID: 'clear-drawing-button',
              label: t('games.drawing.tools.clear'),
              accessibilityLabel: t('games.drawing.clearCanvas'),
              accessibilityHint: t('games.drawing.clearHint'),
              disabled: !canClear,
              onPress: () => setShowClearConfirm(true),
              icon: (c: string) => <ControlIcon name='bin' color={c} size={26} />,
            },
          ]
        : []),
    ];

    const renderPickerOption = (
      key: string | number,
      testID: string,
      selected: boolean,
      label: string,
      iconName: ShapeType,
      iconSize: number,
      btnStyle: object,
      lblStyle: object,
      onPress: () => void,
    ) => (
      <TouchableOpacity
        key={key}
        testID={testID}
        style={[btnStyle, themedPaint.toolButton, selected && themedPaint.toolButtonActive]}
        onPress={onPress}
        accessibilityRole='button'
        accessibilityLabel={label}
        accessibilityState={{ selected }}
      >
        <ControlIcon name={iconName} color={selected ? activeInk : colors.text} size={iconSize} />
        <Text style={[lblStyle, { color: selected ? activeInk : colors.text }]}>{label}</Text>
      </TouchableOpacity>
    );

    return (
      <View style={paintStyles.container}>
        <View
          style={[
            styles.canvasFrame,
            {
              backgroundColor: bgColor,
              borderColor: colors.line ?? colors.border,
              borderBottomColor: colors.lip ?? colors.border,
            },
          ]}
        >
          <View
            testID='drawing-canvas-container'
            style={[styles.canvasContainer, { width, height, backgroundColor: bgColor }]}
          >
            <Svg width={width} height={height} style={{ backgroundColor: bgColor }}>
              {glitterDefs}
              <Path d={`M 0 0 H ${width} V ${height} H 0 Z`} fill={bgColor} />
              <CommittedDrawingLayer history={history} eraserColor={bgColor} paint={paint} />
              {activeEntries?.map((entry) => renderEntry(entry, bgColor, paint))}
              <SymmetryGuides
                mode={symmetryMode}
                width={width}
                height={height}
                color={colors.seaInk ?? colors.outline}
              />
            </Svg>
            <PaintTouchOverlay panHandlers={panResponder.panHandlers} />
          </View>
        </View>

        {!onInstructionChange && (
          <Text style={[styles.instruction, { color: colors.textLight }]}>
            {t(TOOL_INSTRUCTION_KEYS[tool])}
          </Text>
        )}

        <PaintControls
          bottomInset={bottomInset}
          colors={colors}
          themed={themedPaint}
          palette={palette}
          hideSelection={tool === 'eraser' || tool === 'rainbow'}
          eraserHintKey='games.drawing.colourButtonEraserHint'
          tools={toolButtons}
        />

        <AppModal
          visible={showClearConfirm}
          onClose={() => setShowClearConfirm(false)}
          title={t('games.drawing.clearTitle')}
          showClose={false}
          dismissOnBackdropPress={false}
        >
          <Text style={[styles.modalText, { color: colors.text }]}>
            {t('games.drawing.clearConfirmMessage')}
          </Text>
          <View style={styles.modalButtons}>
            <AppButton
              label={t('common.cancel')}
              variant='secondary'
              onPress={() => setShowClearConfirm(false)}
              testID='clear-confirm-cancel'
            />
            <AppButton
              label={t('games.drawing.clearConfirm')}
              variant='danger'
              onPress={() => {
                clearCanvas();
                setShowClearConfirm(false);
              }}
              testID='clear-confirm-accept'
            />
          </View>
        </AppModal>

        <AppModal
          visible={shapeDraft !== null}
          onClose={() => setShapeDraft(null)}
          title={t('games.drawing.chooseShape')}
          showClose={false}
          dismissOnBackdropPress={true}
          contentStyle={{ maxHeight: '80%' }}
        >
          <View style={styles.shapeGrid}>
            {SHAPES.map((type) =>
              renderPickerOption(
                type,
                `shape-option-${type}`,
                shapeChoice.type === type,
                t(SHAPE_KEYS[type]),
                type,
                32,
                styles.shapeButton,
                styles.shapeLabel,
                () => setShapeDraft({ ...shapeChoice, type }),
              ),
            )}
          </View>
          <Text style={[styles.sizeLabel, { color: colors.text }]}>{t('games.drawing.size')}</Text>
          <View style={styles.sizeOptions}>
            {SHAPE_SIZES.map(({ size, iconSize, label, name }) =>
              renderPickerOption(
                size,
                `shape-size-${name}`,
                shapeChoice.size === size,
                t(label),
                shapeChoice.type,
                iconSize,
                styles.sizeControlButton,
                styles.sizeControlText,
                () => setShapeDraft({ ...shapeChoice, size }),
              ),
            )}
          </View>
          <View style={styles.modalButtons}>
            <AppButton
              icon='back'
              label={t('common.cancel')}
              variant='ghost'
              onPress={() => setShapeDraft(null)}
            />
            <AppButton
              icon='check'
              label={t('common.done')}
              variant='primary'
              size='md'
              onPress={() => {
                setShape(shapeChoice);
                setTool('shape');
                setShapeDraft(null);
              }}
            />
          </View>
        </AppModal>
      </View>
    );
  },
);

const styles = StyleSheet.create({
  canvasFrame: {
    borderRadius: Radius.card,
    borderWidth: 1.5,
    borderBottomWidth: Lip.width,
    overflow: 'hidden',
  },
  canvasContainer: { position: 'relative', borderRadius: Radius.card - 2, overflow: 'hidden' },
  instruction: { ...TypeStyle.bodySm, textAlign: 'center', marginTop: Space.sm },
  modalText: { ...TypeStyle.body, textAlign: 'center', marginBottom: Space.lg },
  modalButtons: { flexDirection: 'row', flexWrap: 'wrap', gap: Space.md, justifyContent: 'center' },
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
  shapeLabel: { ...TypeStyle.label, fontSize: 15 },
  sizeLabel: { ...TypeStyle.label, textAlign: 'center', marginBottom: Space.md },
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
  sizeControlText: { ...TypeStyle.body, fontSize: 15 },
});
