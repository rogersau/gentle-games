import React, {
  forwardRef,
  memo,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  PanResponder,
  Platform,
  StyleSheet,
  View,
  type GestureResponderEvent,
  type NativeTouchEvent,
  type ViewStyle,
} from 'react-native';
import Svg, {
  Circle,
  Defs,
  G,
  Line,
  LinearGradient,
  Pattern,
  Polygon,
  Polyline,
  Rect,
  Stop,
} from 'react-native-svg';
import { useThemeColors } from '../utils/theme';
import { webGameDragSurface } from '../utils/pwaInteractionGuards';
import { Radius } from '../ui/tokens';
import {
  DEFAULT_ERASER_RADIUS,
  distance,
  DOMINO_HEIGHT,
  flattenStrokes,
  isPointNearPath,
  MAX_DOMINO_COUNT,
  MAX_TRACK_BOUNDS,
  track,
  type DominoPoint,
  type DominoStroke,
  type DominoTile,
} from '../utils/dominoTrail/path';
import { DominoBody, DominoSimulation } from '../utils/dominoTrail/physics';
import {
  createBoardViewport,
  createDominoProjectionCache,
  fitBoardViewport,
  isViewportClose,
  lerpBoardViewport,
  projectDominoesCached,
  projectPoint3D,
  PROJECTION_TILT_Y,
  screenToWorld,
  type BoardViewport,
  type ProjectedDomino,
} from '../utils/dominoTrail/projection';

export type DominoMode = 'build' | 'play';
export type DominoBuildTool = 'draw' | 'erase';

export interface DominoSimulationSummary {
  hasActive: boolean;
  hasFallen: boolean;
  hasUpright: boolean;
}

export interface DominoTrailBoardProps {
  width: number;
  height: number;
  strokes: readonly DominoStroke[];
  mode: DominoMode;
  tool: DominoBuildTool;
  selectedColor: number;
  slowMode: boolean;
  reducedMotion: boolean;
  onCommitStroke: (tiles: DominoTile[]) => void;
  onErasePath: (eraserPoints: DominoPoint[], radius?: number) => void;
  onSimulationStateChange: (summary: DominoSimulationSummary) => void;
  onDominoHit: (placing: boolean) => void;
  accessibilityLabel?: string;
}

export interface DominoTrailBoardRef {
  pushNext: () => boolean;
  resetDominoes: () => void;
}

const ERASER_PLANE_Y = DOMINO_HEIGHT * 0.5;
const PHYSICS_SUBSTEP = 1 / 120;
const CAMERA_SMOOTHING_TAU = 0.14;
const EDGE_DRAG_OVERSHOOT_PX = 24;

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));
const webNoTouchAction: ViewStyle | undefined =
  Platform.OS === 'web' ? ({ touchAction: 'none', userSelect: 'none' } as ViewStyle) : undefined;

const BoardSurfaceDefs = memo(function BoardSurfaceDefs(p: {
  width: number;
  height: number;
  colors: ReturnType<typeof useThemeColors>['colors'];
  originX: number;
  originY: number;
  dotStepX: number;
  dotStepY: number;
  dotRadius: number;
}) {
  const { width, height, colors, originX, originY, dotStepX, dotStepY, dotRadius } = p;
  return (
    <>
      <Defs>
        <LinearGradient id='dominoFeltGrad' x1='0' y1='0' x2='0' y2='1'>
          <Stop offset='0' stopColor={colors.surface} />
          <Stop offset='1' stopColor={colors.sunken} />
        </LinearGradient>
        <Pattern
          id='dominoFeltDots'
          x={originX}
          y={originY}
          width={dotStepX}
          height={dotStepY}
          patternUnits='userSpaceOnUse'
        >
          <Circle
            cx={dotStepX / 2}
            cy={dotStepY / 2}
            r={dotRadius}
            fill={colors.outline}
            opacity={0.28}
          />
        </Pattern>
      </Defs>
      <Rect x='0' y='0' width={width} height={height} fill='url(#dominoFeltGrad)' />
      <Rect x='0' y='0' width={width} height={height} fill='url(#dominoFeltDots)' />
      <Rect
        x='5'
        y='5'
        width={Math.max(0, width - 10)}
        height={Math.max(0, height - 10)}
        rx='14'
        ry='14'
        fill='none'
        stroke={colors.line}
        strokeWidth='2'
      />
    </>
  );
});

const DominoShadowItem = memo(function DominoShadowItem({
  item,
  fill,
  opacity,
  strokeWidth,
}: {
  item: ProjectedDomino;
  fill: string;
  opacity: number;
  strokeWidth: number;
}) {
  return (
    <Polygon
      points={item.shadowPoints}
      fill={fill}
      stroke={fill}
      fillOpacity={opacity}
      strokeOpacity={opacity}
      strokeWidth={strokeWidth}
      strokeLinejoin='round'
    />
  );
});

const DominoTileItem = memo(function DominoTileItem({
  item,
  topStrokeWidth,
  sideStrokeWidth,
}: {
  item: ProjectedDomino;
  topStrokeWidth: number;
  sideStrokeWidth: number;
}) {
  return (
    <G testID={`domino-tile-${item.id}`}>
      {item.faces.map((face, i) => {
        const poly = (
          <Polygon
            key={face.divider ? undefined : i}
            points={face.points}
            fill={face.fill}
            stroke={face.stroke}
            strokeWidth={face.kind === 'top' ? topStrokeWidth : sideStrokeWidth}
            strokeLinejoin='round'
          />
        );
        if (!face.divider) return poly;
        return (
          <G key={i}>
            {poly}
            <Line
              {...face.divider}
              stroke={face.stroke}
              strokeWidth='1'
              strokeLinecap='round'
              opacity={0.32}
            />
          </G>
        );
      })}
    </G>
  );
});

export const DominoTrailBoard = forwardRef<DominoTrailBoardRef, DominoTrailBoardProps>(
  (props, ref) => {
    const { width, height, strokes, mode, tool, selectedColor, slowMode, reducedMotion } = props;
    const { onCommitStroke, onErasePath, onSimulationStateChange, onDominoHit } = props;
    const { accessibilityLabel } = props;
    const { colors, resolvedMode, isDark: themeIsDark } = useThemeColors();
    const isDark = themeIsDark ?? resolvedMode === 'dark';

    const baseViewport = useMemo(() => createBoardViewport(width, height), [width, height]);
    const committedTiles = useMemo(() => flattenStrokes(strokes), [strokes]);
    const simRef = useRef<DominoSimulation>(new DominoSimulation(committedTiles));
    const projectionCacheRef = useRef(createDominoProjectionCache());
    const rafRef = useRef<number | null>(null);
    const lastFrameTimeRef = useRef<number | null>(null);
    const physicsActiveRef = useRef(false);
    const [, setRenderTick] = useState(0);

    const [draftPoints, setDraftPoints] = useState<DominoPoint[]>([]);
    const [eraserPoints, setEraserPoints] = useState<DominoPoint[]>([]);
    const draftPointsRef = useRef<DominoPoint[]>([]);
    const eraserPointsRef = useRef<DominoPoint[]>([]);
    const activeTouchIdRef = useRef<NativeTouchEvent['identifier'] | undefined>(undefined);
    const lastPreviewCountRef = useRef(0);
    const playStartPointRef = useRef<DominoPoint | null>(null);
    const playSwipedRef = useRef(false);

    // Grow viewport smoothly whenever committed tiles or the active trail approach an edge
    const targetViewport = useMemo(
      () =>
        fitBoardViewport(
          width,
          height,
          mode === 'build' && tool === 'draw' && draftPoints.length > 0
            ? [...committedTiles, ...draftPoints]
            : committedTiles,
        ),
      [width, height, committedTiles, draftPoints, mode, tool],
    );

    const [viewport, setViewport] = useState<BoardViewport>(() => targetViewport);
    const viewportRef = useRef(viewport);
    viewportRef.current = viewport;
    const targetViewportRef = useRef(targetViewport);
    targetViewportRef.current = targetViewport;
    const prevDimensionsRef = useRef({ width, height });
    const effectiveEraserRadius = Math.max(DEFAULT_ERASER_RADIUS, 24 / viewport.scale);

    const latest = {
      mode,
      tool,
      selectedColor,
      slowMode,
      reducedMotion,
      viewport,
      effectiveEraserRadius,
      committedTiles,
      onCommitStroke,
      onErasePath,
      onSimulationStateChange,
      onDominoHit,
    };
    const latestRef = useRef(latest);
    latestRef.current = latest;

    const emitSummary = useCallback(() => {
      const sim = simRef.current;
      latestRef.current.onSimulationStateChange({
        hasActive: sim.hasActive(),
        hasFallen: sim.hasAnyFallenOrFalling(),
        hasUpright: sim.hasAnyUpright(),
      });
    }, []);

    const clearGesture = useCallback(() => {
      if (draftPointsRef.current.length > 0) setDraftPoints([]);
      if (eraserPointsRef.current.length > 0) setEraserPoints([]);
      draftPointsRef.current = [];
      eraserPointsRef.current = [];
      activeTouchIdRef.current = undefined;
      playStartPointRef.current = null;
      playSwipedRef.current = false;
    }, []);

    const stopLoop = useCallback(() => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
      lastFrameTimeRef.current = null;
      physicsActiveRef.current = false;
    }, []);

    // Single shared frame loop stepping physics and easing camera (at most one commit/frame)
    const startLoop = useCallback(() => {
      if (rafRef.current !== null) return;
      lastFrameTimeRef.current = null;
      const tick = (timestamp: number) => {
        const prevTs = lastFrameTimeRef.current ?? timestamp;
        const rawDt = clamp((timestamp - prevTs) / 1000, 0.001, 0.05);
        lastFrameTimeRef.current = timestamp;
        const { slowMode: isSlow, reducedMotion: isReduced } = latestRef.current;
        const sim = simRef.current;
        let needsRender = false;
        let emitSettled = false;

        if (sim.hasActive()) {
          physicsActiveRef.current = true;
          const speed = isReduced ? (isSlow ? 0.36 : 0.58) : isSlow ? 0.48 : 1.0;
          for (let rem = rawDt * speed; rem > 0; rem -= PHYSICS_SUBSTEP) {
            sim.step(Math.min(PHYSICS_SUBSTEP, rem));
          }
          needsRender = true;
          if (!sim.hasActive()) {
            physicsActiveRef.current = false;
            emitSettled = true;
          }
        } else if (physicsActiveRef.current) {
          physicsActiveRef.current = false;
          emitSettled = true;
        }

        const target = targetViewportRef.current;
        const current = viewportRef.current;
        let cameraSettled = true;
        if (!isViewportClose(current, target)) {
          const lerped = isReduced
            ? target
            : lerpBoardViewport(current, target, 1 - Math.exp(-rawDt / CAMERA_SMOOTHING_TAU));
          const next = isViewportClose(lerped, target) ? target : lerped;
          viewportRef.current = next;
          setViewport(next);
          cameraSettled = isViewportClose(next, target);
          needsRender = false;
        }

        if (needsRender) setRenderTick((t) => t + 1);
        if (emitSettled) emitSummary();
        if (sim.hasActive() || !cameraSettled) {
          rafRef.current = requestAnimationFrame(tick);
        } else {
          rafRef.current = null;
          lastFrameTimeRef.current = null;
        }
      };
      rafRef.current = requestAnimationFrame(tick);
    }, [emitSummary]);

    // Rebuild simulation whenever committed strokes change (runs before camera easing effect)
    useEffect(() => {
      stopLoop();
      projectionCacheRef.current.entries.clear();
      const sim = new DominoSimulation(committedTiles);
      sim.onHit = () => latestRef.current.onDominoHit(false);
      simRef.current = sim;
      setRenderTick((t) => t + 1);
      emitSummary();
    }, [committedTiles, emitSummary, stopLoop]);

    // Snap viewport on resize/reduced-motion; otherwise ease smoothly in the shared loop
    useEffect(() => {
      const resized =
        prevDimensionsRef.current.width !== width || prevDimensionsRef.current.height !== height;
      prevDimensionsRef.current = { width, height };
      if (isViewportClose(viewportRef.current, targetViewport)) return;
      if (resized || reducedMotion) {
        viewportRef.current = targetViewport;
        setViewport(targetViewport);
        return;
      }
      startLoop();
    }, [width, height, reducedMotion, targetViewport, startLoop]);

    // Stand dominoes back up when entering Build mode
    useEffect(() => {
      if (mode === 'build' && simRef.current.hasAnyFallenOrFalling()) {
        simRef.current.reset();
        physicsActiveRef.current = false;
        setRenderTick((t) => t + 1);
        emitSummary();
      }
    }, [mode, emitSummary]);

    useEffect(clearGesture, [mode, tool, clearGesture]);
    useEffect(() => stopLoop, [stopLoop]);

    const startPhysicsTick = useCallback(() => {
      physicsActiveRef.current = true;
      setRenderTick((t) => t + 1);
      emitSummary();
      startLoop();
    }, [emitSummary, startLoop]);

    useImperativeHandle(
      ref,
      () => ({
        pushNext: () => {
          const pushed = Boolean(simRef.current.pushNextUpright());
          if (pushed) startPhysicsTick();
          return pushed;
        },
        resetDominoes: () => {
          stopLoop();
          simRef.current.reset();
          setRenderTick((t) => t + 1);
          emitSummary();
        },
      }),
      [emitSummary, startPhysicsTick, stopLoop],
    );

    const previewTiles = useMemo(
      () =>
        mode === 'build' && tool === 'draw' && draftPoints.length > 0
          ? track(draftPoints, committedTiles, selectedColor, MAX_TRACK_BOUNDS, MAX_DOMINO_COUNT)
          : [],
      [mode, tool, draftPoints, committedTiles, selectedColor],
    );
    const previewStateRef = useRef({ draft: draftPoints, tiles: previewTiles });
    previewStateRef.current = { draft: draftPoints, tiles: previewTiles };

    useEffect(() => {
      if (previewTiles.length > lastPreviewCountRef.current) latestRef.current.onDominoHit(true);
      lastPreviewCountRef.current = previewTiles.length;
    }, [previewTiles.length]);

    const [panResponder] = useState(() => {
      const eventWorldPoint = (
        event: GestureResponderEvent | undefined,
        matchActive: boolean,
        clampToBoard = false,
      ): { touch: NativeTouchEvent; point: DominoPoint } | null => {
        const native = event?.nativeEvent;
        if (!native) return null;
        const activeId = activeTouchIdRef.current;
        const touch =
          matchActive && activeId !== undefined
            ? (native.changedTouches?.find((t) => t.identifier === activeId) ??
              (native.identifier === activeId ? native : undefined))
            : (native.changedTouches?.[0] ?? native);
        if (!touch || !Number.isFinite(touch.locationX) || !Number.isFinite(touch.locationY)) {
          return null;
        }
        const cur = latestRef.current;
        const vp = cur.viewport;
        const worldY = cur.mode === 'build' && cur.tool === 'erase' ? ERASER_PLANE_Y : 0;
        const bound = (v: number, max: number) =>
          clampToBoard ? clamp(v, -EDGE_DRAG_OVERSHOOT_PX, max + EDGE_DRAG_OVERSHOOT_PX) : v;
        const sx = bound(touch.locationX, vp.width);
        const sy = bound(touch.locationY, vp.height);
        return { touch, point: screenToWorld(sx, sy, vp, worldY) };
      };

      return PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: (event) => {
          const hit = eventWorldPoint(event, false);
          if (!hit) return;
          activeTouchIdRef.current = hit.touch.identifier;
          const cur = latestRef.current;
          if (cur.mode === 'play') {
            playStartPointRef.current = hit.point;
            playSwipedRef.current = false;
          } else if (cur.tool === 'erase') {
            eraserPointsRef.current = [hit.point];
            setEraserPoints([hit.point]);
          } else {
            draftPointsRef.current = [hit.point];
            lastPreviewCountRef.current = 0;
            setDraftPoints([hit.point]);
          }
        },
        onPanResponderMove: (event) => {
          const cur = latestRef.current;
          const hit = eventWorldPoint(event, true, cur.mode === 'build');
          if (!hit) return;
          if (cur.mode === 'play') {
            const start = playStartPointRef.current;
            if (!start || distance(start, hit.point) <= Math.max(0.28, 10 / cur.viewport.scale)) {
              return;
            }
            const radius = Math.max(0.95, 32 / cur.viewport.scale);
            const target =
              simRef.current.findNearestBody(start, radius) ??
              simRef.current.findNearestBody(hit.point, radius);
            if (target && target.state === 'upright') {
              const fwd = target.forward(hit.point) - target.forward(start);
              const sign: -1 | 0 | 1 = Math.abs(fwd) < 0.08 ? 0 : fwd > 0 ? 1 : -1;
              if (simRef.current.push(target, sign)) startPhysicsTick();
              playSwipedRef.current = true;
              playStartPointRef.current = hit.point;
            }
            return;
          }
          const isErase = cur.tool === 'erase';
          const pointsRef = isErase ? eraserPointsRef : draftPointsRef;
          const prev = pointsRef.current[pointsRef.current.length - 1];
          if (!prev || distance(prev, hit.point) >= (isErase ? 0.1 : 0.12)) {
            const next = [...pointsRef.current, hit.point];
            pointsRef.current = next;
            (isErase ? setEraserPoints : setDraftPoints)(next);
          }
        },
        onPanResponderRelease: (event) => {
          const cur = latestRef.current;
          const worldPt = eventWorldPoint(event, true, cur.mode === 'build')?.point ?? null;
          if (cur.mode === 'play') {
            const tapPt = worldPt ?? playStartPointRef.current;
            if (!playSwipedRef.current && tapPt) {
              const tapRadius = Math.max(1.05, 36 / cur.viewport.scale);
              const body = simRef.current.findNearestBody(tapPt, tapRadius);
              if (body && body.state === 'upright' && simRef.current.push(body, 0)) {
                startPhysicsTick();
              }
            }
            clearGesture();
            return;
          }
          if (cur.tool === 'erase') {
            const pts = worldPt ? [...eraserPointsRef.current, worldPt] : eraserPointsRef.current;
            clearGesture();
            if (pts.length > 0) cur.onErasePath(pts, cur.effectiveEraserRadius);
            return;
          }
          const raw = draftPointsRef.current;
          const preview = previewStateRef.current;
          clearGesture();
          if (raw.length > 0) {
            const built =
              preview.draft === raw
                ? preview.tiles
                : track(
                    raw,
                    cur.committedTiles,
                    cur.selectedColor,
                    MAX_TRACK_BOUNDS,
                    MAX_DOMINO_COUNT,
                  );
            if (built.length > 0) cur.onCommitStroke(built);
          }
        },
        onPanResponderTerminate: clearGesture,
      });
    });

    const previewBodies = useMemo(
      () => previewTiles.map((tile, index) => new DominoBody(10000 + index, tile)),
      [previewTiles],
    );
    const bodiesToRender =
      eraserPoints.length > 0
        ? simRef.current.bodies.filter(
            (b) => !isPointNearPath(b.tile, eraserPoints, effectiveEraserRadius),
          )
        : previewBodies.length > 0
          ? [...simRef.current.bodies, ...previewBodies]
          : simRef.current.bodies;

    const projected = projectDominoesCached(
      bodiesToRender,
      viewport,
      isDark,
      projectionCacheRef.current,
    );
    const draftPolyline = useMemo(
      () =>
        draftPoints.length < 2
          ? ''
          : draftPoints
              .map((pt) => {
                const s = projectPoint3D({ x: pt.x, y: 0, z: pt.z }, viewport);
                return `${s.x.toFixed(1)},${s.y.toFixed(1)}`;
              })
              .join(' '),
      [draftPoints, viewport],
    );
    const eraserCursor = useMemo(() => {
      if (eraserPoints.length === 0) return null;
      const last = eraserPoints[eraserPoints.length - 1];
      return projectPoint3D({ x: last.x, y: ERASER_PLANE_Y, z: last.z }, viewport);
    }, [eraserPoints, viewport]);

    const rootZoom = Math.sqrt(viewport.scale / baseViewport.scale);
    const dotStepX = Math.max(8, 0.72 * viewport.scale);
    const dotStepY = Math.max(7, 0.72 * PROJECTION_TILT_Y * viewport.scale);
    const topStrokeWidth = Math.max(0.65, 1.1 * rootZoom);
    const sideStrokeWidth = Math.max(0.75, 1.25 * rootZoom);
    const shadowStrokeWidth = Math.max(1.2, 2.5 * rootZoom);

    return (
      <View
        style={[
          styles.container,
          { width, height, borderColor: colors.lip, backgroundColor: colors.surface },
          webNoTouchAction,
        ]}
        testID='domino-trail-board'
        accessibilityLabel={accessibilityLabel}
      >
        <View style={StyleSheet.absoluteFillObject} pointerEvents='none' accessible={false}>
          <Svg width={width} height={height} pointerEvents='none' accessible={false}>
            <BoardSurfaceDefs
              width={width}
              height={height}
              colors={colors}
              originX={viewport.originX}
              originY={viewport.originY}
              dotStepX={dotStepX}
              dotStepY={dotStepY}
              dotRadius={Math.max(0.75, 1.15 * rootZoom)}
            />
            {draftPolyline.length > 0 && (
              <Polyline
                points={draftPolyline}
                fill='none'
                stroke={colors.duskInk}
                strokeOpacity={isDark ? 0.6 : 0.45}
                strokeWidth='3'
                strokeDasharray='6 6'
                strokeLinecap='round'
                strokeLinejoin='round'
              />
            )}
            <G testID='domino-shadows-layer'>
              {projected.map((item) => (
                <DominoShadowItem
                  key={`shadow-${item.id}`}
                  item={item}
                  fill={colors.lip}
                  opacity={isDark ? 0.7 : 0.55}
                  strokeWidth={shadowStrokeWidth}
                />
              ))}
            </G>
            <G testID='domino-tiles-layer'>
              {projected.map((item) => (
                <DominoTileItem
                  key={`tile-${item.id}`}
                  item={item}
                  topStrokeWidth={topStrokeWidth}
                  sideStrokeWidth={sideStrokeWidth}
                />
              ))}
            </G>
            {eraserCursor && (
              <Circle
                cx={eraserCursor.x}
                cy={eraserCursor.y}
                r={effectiveEraserRadius * viewport.scale}
                fill={colors.clay}
                fillOpacity={0.45}
                stroke={colors.clayInk}
                strokeWidth='2'
                strokeDasharray='5 5'
              />
            )}
          </Svg>
        </View>
        <View
          {...webGameDragSurface}
          collapsable={false}
          testID='domino-trail-touch-overlay'
          style={[styles.touchOverlay, webNoTouchAction]}
          {...panResponder.panHandlers}
        />
      </View>
    );
  },
);

const styles = StyleSheet.create({
  container: { borderRadius: Radius.well, borderWidth: 2, overflow: 'hidden' },
  touchOverlay: StyleSheet.absoluteFillObject,
});
