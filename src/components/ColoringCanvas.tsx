import React, { forwardRef, memo, useEffect, useMemo, useState } from 'react';
import { Image, StyleSheet, View, type NativeTouchEvent } from 'react-native';
import Svg, { ClipPath, Defs, G, Path, Rect } from 'react-native-svg';
import type { ColoringPageDefinition, ColoringRegion } from '../assets/coloring-pages';
import type { TranslationKey } from '../i18n/types';
import { ControlIcon } from '../ui/components/ControlIcon';
import { GamePicture } from '../ui/components/GamePicture';
import { Radius } from '../ui/tokens';
import {
  canvasPointToPagePoint,
  COLORING_BRUSH_WIDTH,
  COLORING_ERASER_WIDTH,
  COLORING_PAPER_DARK,
  COLORING_PAPER_LIGHT,
  ColoringHistoryEntry,
  compactColoringHistory,
  computePageRect,
  findRegionAtPagePoint,
  isRedundantRegionFill,
  PageRect,
} from '../utils/coloringLogic';
import { COLORING_GLITTER_STROKE_WIDTH, COLORING_GLITTER_TILE_SIZE } from './GlitterPaint';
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
import { COLORING_RAINBOW_CYCLE_LENGTH, COLORING_RAINBOW_STROKE_WIDTH } from './RainbowPaint';

type ColoringTool = 'crayon' | 'rainbow' | 'sparkle' | 'fill' | 'eraser';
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

const BRUSH_WIDTHS = {
  base: COLORING_BRUSH_WIDTH,
  sparkle: COLORING_GLITTER_STROKE_WIDTH,
  rainbow: COLORING_RAINBOW_STROKE_WIDTH,
  eraser: COLORING_ERASER_WIDTH,
};
const EMPTY_HISTORY: ColoringHistoryEntry[] = [];
const INSTRUCTION_KEYS: Record<ColoringTool, TranslationKey | [TranslationKey, TranslationKey]> = {
  fill: 'games.coloringIn.fillInstruction',
  eraser: 'games.coloringIn.eraseInstruction',
  rainbow: [
    'games.coloringIn.rainbowInLinesInstruction',
    'games.coloringIn.rainbowFreeInstruction',
  ],
  sparkle: [
    'games.coloringIn.sparkleInLinesInstruction',
    'games.coloringIn.sparkleFreeInstruction',
  ],
  crayon: ['games.coloringIn.crayonInLinesInstruction', 'games.coloringIn.crayonFreeInstruction'],
};

const getClipId = (pageId: string, regionId: string) => `clip-${pageId}-${regionId}`;

const renderEntry = (
  entry: ColoringHistoryEntry,
  pageId: string,
  paperColor: string,
  regionMap: ReadonlyMap<string, ColoringRegion>,
  paint: (color: string) => string,
) => {
  if (entry.kind === 'fill') {
    const region = regionMap.get(entry.regionId);
    return region ? (
      <Path key={entry.id} d={region.path} fill={entry.color} fillRule='evenodd' />
    ) : null;
  }
  if (entry.points.length === 0) return null;
  const clipPath =
    entry.regionId && regionMap.has(entry.regionId)
      ? `url(#${getClipId(pageId, entry.regionId)})`
      : undefined;
  return (
    <G key={entry.id} clipPath={clipPath}>
      <CanvasStrokeMark
        entry={entry}
        eraserColor={paperColor}
        paintSparkle={paint}
        rainbowCycleLength={COLORING_RAINBOW_CYCLE_LENGTH}
      />
    </G>
  );
};

const CommittedColoringLayer = memo(function CommittedColoringLayer({
  history,
  pageId,
  paperColor,
  regionMap,
  paint,
}: {
  history: readonly ColoringHistoryEntry[];
  pageId: string;
  paperColor: string;
  regionMap: ReadonlyMap<string, ColoringRegion>;
  paint: (color: string) => string;
}) {
  return <>{history.map((entry) => renderEntry(entry, pageId, paperColor, regionMap, paint))}</>;
});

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
    const [tool, setTool] = useState<ColoringTool>('crayon');
    const [stayInLines, setStayInLines] = useState(true);

    const {
      colors,
      resolvedMode,
      isDark,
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
      undo,
      glitterDefs,
      paint,
      palette,
    } = usePaintCanvas<
      ColoringHistoryEntry,
      ActiveColoringGesture,
      ColoringTool,
      'crayon' | 'sparkle' | 'fill'
    >({
      ref,
      initialHistory,
      resetKey: page.id,
      compact: compactColoringHistory,
      onHistoryChange,
      glitterTileSize: COLORING_GLITTER_TILE_SIZE,
      tool,
      baseTool: 'crayon',
      eraserTool: 'eraser',
      rainbowTool: 'rainbow',
      setTool,
      announcements: {
        crayon: 'games.coloringIn.crayonActivatedAnnouncement',
        sparkle: 'games.coloringIn.sparkleActivatedAnnouncement',
        fill: 'games.coloringIn.fillActivatedAnnouncement',
      },
    });

    // Keep the page warm matte drawing paper (never pure white) so every crayon reads true.
    const paperColor =
      (isDark ?? resolvedMode === 'dark') ? COLORING_PAPER_DARK : COLORING_PAPER_LIGHT;
    const pageRect = useMemo(() => computePageRect(width, height), [width, height]);
    const regionMap = useMemo(
      () => new Map(page.regions.map((region) => [region.id, region])),
      [page.regions],
    );

    useEffect(() => {
      const key = INSTRUCTION_KEYS[tool];
      onInstructionChange?.(Array.isArray(key) ? key[stayInLines ? 0 : 1] : key);
    }, [tool, stayInLines, onInstructionChange]);

    const panResponder = useSingleTouchResponder<ActiveColoringGesture>({
      activeGestureRef,
      replaceActiveGesture,
      onGrant: (rawPoint, touchId) => {
        const pagePoint = canvasPointToPagePoint(rawPoint, pageRect, page.viewBoxSize, false);
        if (!pagePoint) return;
        const actionId = `color-${Date.now()}-${nextActionIdRef.current++}`;
        const color = palette.selectedColor;
        if (tool === 'fill') {
          const region = findRegionAtPagePoint(page, pagePoint);
          if (!region || isRedundantRegionFill(stateRef.current.history, region.id, color)) return;
          replaceHistory(
            compactColoringHistory([
              ...stateRef.current.history,
              { kind: 'fill', id: actionId, actionId, regionId: region.id, color },
            ]),
          );
          return;
        }
        let lockedRegionId: string | undefined;
        if (stayInLines) {
          const region = findRegionAtPagePoint(page, pagePoint);
          if (!region) return;
          lockedRegionId = region.id;
        }
        const entry = createPaintStrokeEntry({
          id: actionId,
          point: pagePoint,
          tool: tool === 'crayon' ? 'base' : tool,
          color,
          widths: BRUSH_WIDTHS,
          rainbowOffsetRef,
          regionId: lockedRegionId,
        });
        replaceActiveGesture({ entry, touchId, pageRect, viewBoxSize: page.viewBoxSize });
      },
      onPoint: (gesture, rawPoint) => {
        const pagePoint = canvasPointToPagePoint(
          rawPoint,
          gesture.pageRect,
          gesture.viewBoxSize,
          true,
        );
        if (!pagePoint) return gesture;
        const points = appendStrokePoint(gesture.entry.points, pagePoint, 9);
        return points ? { ...gesture, entry: { ...gesture.entry, points } } : gesture;
      },
      onRelease: (gesture) =>
        replaceHistory(compactColoringHistory([...stateRef.current.history, gesture.entry])),
    });

    const handleToolSelect = (next: ColoringTool) => {
      setTool(next);
      if (next === 'crayon' || next === 'sparkle' || next === 'fill')
        palette.setLastPaintTool(next);
    };

    const handleToggleStayInLines = () =>
      setStayInLines((prev) => {
        const next = !prev;
        palette.setAnnouncement(
          t(
            next
              ? 'games.coloringIn.stayInLinesOnAnnouncement'
              : 'games.coloringIn.stayInLinesOffAnnouncement',
          ),
        );
        return next;
      });

    // Mount ClipPath defs lazily only for regions referenced by strokes or the live gesture.
    const historyClipIds = useMemo(() => {
      const ids = new Set<string>();
      for (const entry of history) {
        if (entry.kind !== 'fill' && entry.regionId && regionMap.has(entry.regionId)) {
          ids.add(entry.regionId);
        }
      }
      return ids;
    }, [history, regionMap]);

    const activeRegionId = activeGesture?.entry.regionId;
    const activeClipId =
      activeRegionId && regionMap.has(activeRegionId) && !historyClipIds.has(activeRegionId)
        ? activeRegionId
        : null;

    const clipDefs = useMemo(() => {
      if (historyClipIds.size === 0 && !activeClipId) return null;
      const ids = activeClipId ? [...historyClipIds, activeClipId] : Array.from(historyClipIds);
      return (
        <Defs>
          {ids.map((regionId) => {
            const region = regionMap.get(regionId);
            return region ? (
              <ClipPath key={regionId} id={getClipId(page.id, regionId)}>
                <Path d={region.path} clipRule='evenodd' />
              </ClipPath>
            ) : null;
          })}
        </Defs>
      );
    }, [historyClipIds, activeClipId, page.id, regionMap]);

    const shared = useSharedBrushTools({
      mode: 'coloringIn',
      tool,
      canUndo,
      undoUnavailableWhenDisabled: true,
      onSelect: handleToolSelect,
      onUndo: () => undo(),
      testIDs: {
        rainbow: 'coloring-tool-rainbow',
        sparkle: 'coloring-tool-sparkle',
        eraser: 'coloring-tool-eraser',
        undo: 'coloring-undo-button',
      },
    });

    const toolButtons: PaintToolSpec[] = [
      {
        testID: 'coloring-tool-crayon',
        label: t('games.coloringIn.tools.crayon'),
        accessibilityLabel: t('games.coloringIn.crayonTool'),
        selected: tool === 'crayon',
        onPress: () => handleToolSelect('crayon'),
        icon: () => <GamePicture name='crayon' size={26} />,
      },
      shared.rainbow,
      shared.sparkle,
      {
        testID: 'coloring-tool-fill',
        label: t('games.coloringIn.tools.fill'),
        accessibilityLabel: t('games.coloringIn.fillTool'),
        selected: tool === 'fill',
        onPress: () => handleToolSelect('fill'),
        icon: (c) => <ControlIcon name='fill' color={c} size={26} />,
      },
      {
        testID: 'coloring-stay-in-lines-toggle',
        label: t(
          stayInLines ? 'games.coloringIn.stayInLinesOn' : 'games.coloringIn.stayInLinesOff',
        ),
        accessibilityRole: 'switch',
        accessibilityLabel: t('games.coloringIn.stayInLinesLabel'),
        accessibilityHint: t('games.coloringIn.stayInLinesHint'),
        checked: stayInLines,
        numberOfLines: 1,
        onPress: handleToggleStayInLines,
        icon: (c) => <ControlIcon name='stayInLines' color={c} size={26} />,
      },
      shared.eraser,
      shared.undo,
    ];

    return (
      <View style={paintStyles.container}>
        <View
          testID='coloring-canvas-container'
          style={[
            styles.canvasContainer,
            { width, height, backgroundColor: colors.sunken ?? colors.surfaceGame },
          ]}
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
                borderColor: colors.line ?? colors.border,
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
              {glitterDefs}
              <Rect
                x={0}
                y={0}
                width={page.viewBoxSize}
                height={page.viewBoxSize}
                fill={paperColor}
              />
              <CommittedColoringLayer
                history={history}
                pageId={page.id}
                paperColor={paperColor}
                regionMap={regionMap}
                paint={paint}
              />
              {activeGesture &&
                renderEntry(activeGesture.entry, page.id, paperColor, regionMap, paint)}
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
          <PaintTouchOverlay
            testID='coloring-touch-overlay'
            panHandlers={panResponder.panHandlers}
          />
        </View>

        <PaintControls
          bottomInset={bottomInset}
          colors={colors}
          themed={themedPaint}
          palette={palette}
          hideSelection={tool === 'eraser' || tool === 'rainbow'}
          eraserHintKey='games.coloringIn.colourButtonEraserHint'
          tools={toolButtons}
        />
      </View>
    );
  },
);

const styles = StyleSheet.create({
  canvasContainer: { position: 'relative', borderRadius: Radius.well, overflow: 'hidden' },
  pageFrame: {
    position: 'absolute',
    overflow: 'hidden',
    borderRadius: Radius.md,
    borderWidth: 1.5,
  },
  inkOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: '100%',
    height: '100%',
    pointerEvents: 'none',
  },
});
