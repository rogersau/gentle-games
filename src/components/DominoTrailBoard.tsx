import React, {
  forwardRef,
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
  type TrackBounds,
} from '../utils/dominoTrail/path';
import { DominoBody, DominoSimulation } from '../utils/dominoTrail/physics';
import {
  createBoardViewport,
  fitBoardViewport,
  isViewportClose,
  lerpBoardViewport,
  projectAllDominoes,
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
  getViewportBounds: () => TrackBounds;
}

const ERASER_PLANE_Y = DOMINO_HEIGHT * 0.5;
const PHYSICS_SUBSTEP = 1 / 120;
const CAMERA_SMOOTHING_TAU = 0.14;
const EDGE_DRAG_OVERSHOOT_PX = 24;

const clampDragScreenPoint = (
  pt: { x: number; y: number },
  vp: BoardViewport,
): { x: number; y: number } => ({
  x: Math.max(-EDGE_DRAG_OVERSHOOT_PX, Math.min(vp.width + EDGE_DRAG_OVERSHOOT_PX, pt.x)),
  y: Math.max(-EDGE_DRAG_OVERSHOOT_PX, Math.min(vp.height + EDGE_DRAG_OVERSHOOT_PX, pt.y)),
});

const getTouchPoint = (touch: NativeTouchEvent | undefined): { x: number; y: number } | null => {
  if (!touch) return null;
  const { locationX: x, locationY: y } = touch;
  if (Number.isFinite(x) && Number.isFinite(y)) return { x, y };
  return null;
};

const webNoTouchAction: ViewStyle | undefined =
  Platform.OS === 'web' ? ({ touchAction: 'none', userSelect: 'none' } as ViewStyle) : undefined;

export const DominoTrailBoard = forwardRef<DominoTrailBoardRef, DominoTrailBoardProps>(
  (
    {
      width,
      height,
      strokes,
      mode,
      tool,
      selectedColor,
      slowMode,
      reducedMotion,
      onCommitStroke,
      onErasePath,
      onSimulationStateChange,
      onDominoHit,
      accessibilityLabel,
    },
    ref,
  ) => {
    const { colors, resolvedMode, isDark: themeIsDark } = useThemeColors();
    const isDark = themeIsDark ?? resolvedMode === 'dark';

    const baseViewport = useMemo(() => createBoardViewport(width, height), [width, height]);
    const committedTiles = useMemo(() => flattenStrokes(strokes), [strokes]);

    const simRef = useRef<DominoSimulation>(new DominoSimulation(committedTiles));
    const rafRef = useRef<number | null>(null);
    const lastFrameTimeRef = useRef<number | null>(null);
    const cameraRafRef = useRef<number | null>(null);
    const cameraLastTimeRef = useRef<number | null>(null);
    const [, setRenderTick] = useState(0);

    // Live interactive build preview state
    const [draftPoints, setDraftPoints] = useState<DominoPoint[]>([]);
    const [eraserPoints, setEraserPoints] = useState<DominoPoint[]>([]);
    const draftPointsRef = useRef<DominoPoint[]>([]);
    const eraserPointsRef = useRef<DominoPoint[]>([]);
    const activeTouchIdRef = useRef<NativeTouchEvent['identifier'] | undefined>(undefined);
    const lastPreviewCountRef = useRef(0);
    const playStartPointRef = useRef<DominoPoint | null>(null);
    const playSwipedRef = useRef(false);

    // Target viewport grows smoothly whenever committed tiles or the active trail approach an edge
    const targetViewport = useMemo(() => {
      if (mode === 'build' && tool === 'draw' && draftPoints.length > 0) {
        return fitBoardViewport(width, height, [...committedTiles, ...draftPoints]);
      }
      return fitBoardViewport(width, height, committedTiles);
    }, [width, height, committedTiles, draftPoints, mode, tool]);

    const [viewport, setViewport] = useState<BoardViewport>(() => targetViewport);
    const viewportRef = useRef<BoardViewport>(viewport);
    viewportRef.current = viewport;
    const targetViewportRef = useRef<BoardViewport>(targetViewport);
    targetViewportRef.current = targetViewport;
    const prevDimensionsRef = useRef({ width, height });

    const stopCameraLoop = useCallback(() => {
      if (cameraRafRef.current !== null) {
        cancelAnimationFrame(cameraRafRef.current);
        cameraRafRef.current = null;
      }
      cameraLastTimeRef.current = null;
    }, []);

    useEffect(() => {
      const resized =
        prevDimensionsRef.current.width !== width || prevDimensionsRef.current.height !== height;
      prevDimensionsRef.current = { width, height };

      if (resized || reducedMotion || isViewportClose(viewportRef.current, targetViewport)) {
        stopCameraLoop();
        if (!isViewportClose(viewportRef.current, targetViewport)) {
          viewportRef.current = targetViewport;
          setViewport(targetViewport);
        }
        return;
      }

      if (cameraRafRef.current !== null) return;

      const stepCamera = (timestamp: number) => {
        const prev = cameraLastTimeRef.current ?? timestamp;
        cameraLastTimeRef.current = timestamp;
        const dt = Math.min(0.05, Math.max(0.001, (timestamp - prev) / 1000));

        const target = targetViewportRef.current;
        const current = viewportRef.current;
        const alpha = 1 - Math.exp(-dt / CAMERA_SMOOTHING_TAU);
        const interpolated = lerpBoardViewport(current, target, alpha);
        const settled = isViewportClose(interpolated, target);
        const next = settled ? target : interpolated;

        viewportRef.current = next;
        setViewport(next);

        if (settled) {
          cameraRafRef.current = null;
          cameraLastTimeRef.current = null;
        } else {
          cameraRafRef.current = requestAnimationFrame(stepCamera);
        }
      };

      cameraRafRef.current = requestAnimationFrame(stepCamera);
    }, [width, height, reducedMotion, targetViewport, stopCameraLoop]);

    useEffect(() => stopCameraLoop, [stopCameraLoop]);

    const effectiveEraserRadius = Math.max(DEFAULT_ERASER_RADIUS, 24 / viewport.scale);

    // Keep fresh callbacks/props for PanResponder and animation loop
    const latestRef = useRef({
      mode,
      tool,
      selectedColor,
      slowMode,
      reducedMotion,
      baseViewport,
      viewport,
      effectiveEraserRadius,
      committedTiles,
      onCommitStroke,
      onErasePath,
      onSimulationStateChange,
      onDominoHit,
    });
    latestRef.current = {
      mode,
      tool,
      selectedColor,
      slowMode,
      reducedMotion,
      baseViewport,
      viewport,
      effectiveEraserRadius,
      committedTiles,
      onCommitStroke,
      onErasePath,
      onSimulationStateChange,
      onDominoHit,
    };

    const emitSummary = useCallback(() => {
      const sim = simRef.current;
      latestRef.current.onSimulationStateChange({
        hasActive: sim.hasActive(),
        hasFallen: sim.hasAnyFallenOrFalling(),
        hasUpright: sim.hasAnyUpright(),
      });
    }, []);

    const stopLoop = useCallback(() => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      lastFrameTimeRef.current = null;
    }, []);

    const startLoop = useCallback(() => {
      if (rafRef.current !== null) return;
      lastFrameTimeRef.current = null;

      const tick = (timestamp: number) => {
        const sim = simRef.current;
        if (!sim.hasActive()) {
          rafRef.current = null;
          lastFrameTimeRef.current = null;
          emitSummary();
          return;
        }

        const prev = lastFrameTimeRef.current ?? timestamp;
        lastFrameTimeRef.current = timestamp;
        const rawDt = Math.min(0.05, Math.max(0.001, (timestamp - prev) / 1000));

        const { slowMode: isSlow, reducedMotion: isReduced } = latestRef.current;
        const speedScale = isReduced ? (isSlow ? 0.36 : 0.58) : isSlow ? 0.48 : 1.0;
        let remaining = rawDt * speedScale;

        while (remaining > 0) {
          const stepDt = Math.min(PHYSICS_SUBSTEP, remaining);
          sim.step(stepDt);
          remaining -= stepDt;
        }

        setRenderTick((t) => t + 1);

        if (sim.hasActive()) {
          rafRef.current = requestAnimationFrame(tick);
        } else {
          rafRef.current = null;
          lastFrameTimeRef.current = null;
          emitSummary();
        }
      };

      rafRef.current = requestAnimationFrame(tick);
    }, [emitSummary]);

    // Rebuild simulation whenever committed strokes change
    useEffect(() => {
      stopLoop();
      const sim = new DominoSimulation(committedTiles);
      sim.onHit = () => {
        latestRef.current.onDominoHit(false);
      };
      simRef.current = sim;
      setRenderTick((t) => t + 1);
      emitSummary();
    }, [committedTiles, emitSummary, stopLoop]);

    // Stand dominoes cleanly back up when entering Build mode
    useEffect(() => {
      if (mode === 'build') {
        stopLoop();
        if (simRef.current.hasAnyFallenOrFalling()) {
          simRef.current.reset();
          setRenderTick((t) => t + 1);
          emitSummary();
        }
      }
    }, [mode, emitSummary, stopLoop]);

    // Clear any in-progress gesture preview if the active mode or tool changes
    useEffect(() => {
      draftPointsRef.current = [];
      eraserPointsRef.current = [];
      activeTouchIdRef.current = undefined;
      playStartPointRef.current = null;
      playSwipedRef.current = false;
      setDraftPoints([]);
      setEraserPoints([]);
    }, [mode, tool]);

    // Clean up animation frame on unmount
    useEffect(() => stopLoop, [stopLoop]);

    const pushBodyAndRun = useCallback(
      (body: DominoBody, sign: -1 | 0 | 1 = 0): boolean => {
        const pushed = simRef.current.push(body, sign);
        if (pushed) {
          setRenderTick((t) => t + 1);
          emitSummary();
          startLoop();
        }
        return pushed;
      },
      [emitSummary, startLoop],
    );

    useImperativeHandle(
      ref,
      () => ({
        pushNext: () => {
          const pushed = simRef.current.pushNextUpright();
          if (pushed) {
            setRenderTick((t) => t + 1);
            emitSummary();
            startLoop();
            return true;
          }
          return false;
        },
        resetDominoes: () => {
          stopLoop();
          simRef.current.reset();
          setRenderTick((t) => t + 1);
          emitSummary();
        },
        getViewportBounds: () => latestRef.current.baseViewport.bounds,
      }),
      [emitSummary, startLoop, stopLoop],
    );

    const previewTiles = useMemo(() => {
      if (mode !== 'build' || tool !== 'draw' || draftPoints.length === 0) {
        return [];
      }
      return track(draftPoints, committedTiles, selectedColor, MAX_TRACK_BOUNDS, MAX_DOMINO_COUNT);
    }, [mode, tool, draftPoints, committedTiles, selectedColor]);

    useEffect(() => {
      if (previewTiles.length > lastPreviewCountRef.current) {
        latestRef.current.onDominoHit(true);
      }
      lastPreviewCountRef.current = previewTiles.length;
    }, [previewTiles.length]);

    const [panResponder] = useState(() => {
      const resolveTouch = (
        event: GestureResponderEvent | undefined,
        matchActive: boolean,
      ): NativeTouchEvent | undefined => {
        const nativeEvent = event?.nativeEvent;
        if (!nativeEvent) return undefined;
        const activeId = activeTouchIdRef.current;
        if (matchActive && activeId !== undefined) {
          const matched = nativeEvent.changedTouches?.find(
            ({ identifier }) => identifier === activeId,
          );
          if (matched) return matched;
          return nativeEvent.identifier === activeId ? nativeEvent : undefined;
        }
        return nativeEvent.changedTouches?.[0] ?? nativeEvent;
      };

      const toWorldFromEvent = (
        event: GestureResponderEvent | undefined,
        matchActive: boolean,
        worldY = 0,
        clampToBoard = false,
      ): DominoPoint | null => {
        const touch = resolveTouch(event, matchActive);
        const pt = getTouchPoint(touch);
        if (!pt) return null;
        const vp = latestRef.current.viewport;
        const screenPt = clampToBoard ? clampDragScreenPoint(pt, vp) : pt;
        return screenToWorld(screenPt.x, screenPt.y, vp, worldY);
      };

      return PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: (event) => {
          const touch = resolveTouch(event, false);
          const pt = getTouchPoint(touch);
          if (!pt) return;

          activeTouchIdRef.current = touch?.identifier;
          const { mode: curMode, tool: curTool, viewport: curVp } = latestRef.current;
          const worldY = curMode === 'build' && curTool === 'erase' ? ERASER_PLANE_Y : 0;
          const worldPt = screenToWorld(pt.x, pt.y, curVp, worldY);

          if (curMode === 'play') {
            playStartPointRef.current = worldPt;
            playSwipedRef.current = false;
            return;
          }

          if (curTool === 'erase') {
            eraserPointsRef.current = [worldPt];
            setEraserPoints([worldPt]);
          } else {
            draftPointsRef.current = [worldPt];
            lastPreviewCountRef.current = 0;
            setDraftPoints([worldPt]);
          }
        },
        onPanResponderMove: (event) => {
          const { mode: curMode, tool: curTool, viewport: curVp } = latestRef.current;
          const worldY = curMode === 'build' && curTool === 'erase' ? ERASER_PLANE_Y : 0;
          const worldPt = toWorldFromEvent(event, true, worldY, curMode === 'build');
          if (!worldPt) return;

          if (curMode === 'play') {
            const start = playStartPointRef.current;
            if (!start) return;
            const d = distance(start, worldPt);
            const swipeThreshold = Math.max(0.28, 10 / curVp.scale);
            const swipeRadius = Math.max(0.95, 32 / curVp.scale);
            if (d > swipeThreshold) {
              const target =
                simRef.current.findNearestBody(start, swipeRadius) ??
                simRef.current.findNearestBody(worldPt, swipeRadius);
              if (target && target.state === 'upright') {
                const fwd = target.forward(worldPt) - target.forward(start);
                const sign: -1 | 0 | 1 = Math.abs(fwd) < 0.08 ? 0 : fwd > 0 ? 1 : -1;
                pushBodyAndRun(target, sign);
                playSwipedRef.current = true;
                playStartPointRef.current = worldPt;
              }
            }
            return;
          }

          if (curTool === 'erase') {
            const prev = eraserPointsRef.current[eraserPointsRef.current.length - 1];
            if (!prev || distance(prev, worldPt) >= 0.1) {
              const next = [...eraserPointsRef.current, worldPt];
              eraserPointsRef.current = next;
              setEraserPoints(next);
            }
          } else {
            const prev = draftPointsRef.current[draftPointsRef.current.length - 1];
            if (!prev || distance(prev, worldPt) >= 0.12) {
              const next = [...draftPointsRef.current, worldPt];
              draftPointsRef.current = next;
              setDraftPoints(next);
            }
          }
        },
        onPanResponderRelease: (event) => {
          const {
            mode: curMode,
            tool: curTool,
            selectedColor: curColor,
            committedTiles: curTiles,
            viewport: curVp,
            effectiveEraserRadius: curEraserRadius,
            onCommitStroke: commit,
            onErasePath: erase,
          } = latestRef.current;
          const worldY = curMode === 'build' && curTool === 'erase' ? ERASER_PLANE_Y : 0;
          const worldPt = toWorldFromEvent(event, true, worldY, curMode === 'build');
          activeTouchIdRef.current = undefined;

          if (curMode === 'play') {
            const tapPt = worldPt ?? playStartPointRef.current;
            if (!playSwipedRef.current && tapPt) {
              const tapRadius = Math.max(1.05, 36 / curVp.scale);
              const nearest = simRef.current.findNearestBody(tapPt, tapRadius);
              if (nearest && nearest.state === 'upright') {
                pushBodyAndRun(nearest, 0);
              }
            }
            playStartPointRef.current = null;
            playSwipedRef.current = false;
            return;
          }

          if (curTool === 'erase') {
            const points = worldPt
              ? [...eraserPointsRef.current, worldPt]
              : eraserPointsRef.current;
            eraserPointsRef.current = [];
            setEraserPoints([]);
            if (points.length > 0) {
              erase(points, curEraserRadius);
            }
            return;
          }

          const raw = draftPointsRef.current;
          draftPointsRef.current = [];
          setDraftPoints([]);
          if (raw.length > 0) {
            const built = track(raw, curTiles, curColor, MAX_TRACK_BOUNDS, MAX_DOMINO_COUNT);
            if (built.length > 0) {
              commit(built);
            }
          }
        },
        onPanResponderTerminate: () => {
          draftPointsRef.current = [];
          eraserPointsRef.current = [];
          activeTouchIdRef.current = undefined;
          playStartPointRef.current = null;
          playSwipedRef.current = false;
          setDraftPoints([]);
          setEraserPoints([]);
        },
      });
    });

    // Combine simulation bodies + live draw preview bodies for unified depth-sorted 2.5D rendering
    const previewBodies = useMemo(
      () => previewTiles.map((tile, index) => new DominoBody(10000 + index, tile)),
      [previewTiles],
    );

    const visibleSimBodies =
      eraserPoints.length === 0
        ? simRef.current.bodies
        : simRef.current.bodies.filter(
            (b) => !isPointNearPath(b.tile, eraserPoints, effectiveEraserRadius),
          );

    // Project all dominoes back-to-front on every frame
    const bodiesToRender =
      eraserPoints.length > 0
        ? visibleSimBodies
        : previewBodies.length > 0
          ? [...simRef.current.bodies, ...previewBodies]
          : simRef.current.bodies;

    const projected: ProjectedDomino[] = projectAllDominoes(bodiesToRender, viewport);

    // Subtle trail guide polyline while actively drawing
    const draftPolyline = useMemo(() => {
      if (draftPoints.length < 2) return '';
      return draftPoints
        .map((pt) => {
          const s = projectPoint3D({ x: pt.x, y: 0, z: pt.z }, viewport);
          return `${s.x.toFixed(1)},${s.y.toFixed(1)}`;
        })
        .join(' ');
    }, [draftPoints, viewport]);

    const eraserCursor = useMemo(() => {
      if (eraserPoints.length === 0) return null;
      const last = eraserPoints[eraserPoints.length - 1];
      return projectPoint3D({ x: last.x, y: ERASER_PLANE_Y, z: last.z }, viewport);
    }, [eraserPoints, viewport]);

    // Pebble & Paper table: a warm paper sheet fading into its sunken well, a tonal lip rim and a
    // flat tonal contact patch under each tile (no blurred or black shadows). Every tone follows
    // the active palette; the literal fallbacks are Oat / Dusk for partial test themes.
    const boardTheme = {
      feltTop: colors.surface ?? (isDark ? '#2A2F35' : '#F8F5EF'),
      feltBottom: colors.sunken ?? colors.surfaceGame ?? (isDark ? '#181B1F' : '#E5DFD3'),
      rimOuter: colors.lip ?? colors.border ?? (isDark ? '#14171A' : '#D6CDBD'),
      rimInner: colors.line ?? colors.border ?? (isDark ? '#3A4048' : '#DAD2C4'),
      dotColor: colors.outline ?? colors.textLight ?? (isDark ? '#8A857D' : '#827A6D'),
      shadowColor: colors.lip ?? colors.border ?? (isDark ? '#14171A' : '#D6CDBD'),
      shadowOpacity: isDark ? 0.7 : 0.55,
      guideStroke: colors.duskInk ?? colors.lavenderInk ?? colors.textLight,
      guideOpacity: isDark ? 0.6 : 0.45,
      eraserFill: colors.clay ?? colors.peach ?? (isDark ? '#47362D' : '#EDD9CC'),
      eraserStroke: colors.clayInk ?? colors.peachInk ?? (isDark ? '#E6C2AD' : '#85513A'),
    };

    const zoomRatio = viewport.scale / baseViewport.scale;
    const dotStepX = Math.max(8, 0.72 * viewport.scale);
    const dotStepY = Math.max(7, 0.72 * PROJECTION_TILT_Y * viewport.scale);
    const dotRadius = Math.max(0.75, 1.15 * Math.sqrt(zoomRatio));
    const topStrokeWidth = Math.max(0.65, 1.1 * Math.sqrt(zoomRatio));
    const sideStrokeWidth = Math.max(0.75, 1.25 * Math.sqrt(zoomRatio));
    const shadowStrokeWidth = Math.max(1.2, 2.5 * Math.sqrt(zoomRatio));

    return (
      <View
        style={[
          styles.container,
          {
            width,
            height,
            borderColor: boardTheme.rimOuter,
            backgroundColor: boardTheme.feltTop,
          },
          webNoTouchAction,
        ]}
        testID='domino-trail-board'
        accessibilityLabel={accessibilityLabel}
      >
        <View style={StyleSheet.absoluteFillObject} pointerEvents='none' accessible={false}>
          <Svg width={width} height={height} pointerEvents='none' accessible={false}>
            <Defs>
              <LinearGradient id='dominoFeltGrad' x1='0' y1='0' x2='0' y2='1'>
                <Stop offset='0' stopColor={boardTheme.feltTop} />
                <Stop offset='1' stopColor={boardTheme.feltBottom} />
              </LinearGradient>
              <Pattern
                id='dominoFeltDots'
                x={viewport.originX}
                y={viewport.originY}
                width={dotStepX}
                height={dotStepY}
                patternUnits='userSpaceOnUse'
              >
                <Circle
                  cx={dotStepX / 2}
                  cy={dotStepY / 2}
                  r={dotRadius}
                  fill={boardTheme.dotColor}
                  opacity={0.28}
                />
              </Pattern>
            </Defs>

            {/* Soft felt/wooden surface */}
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
              stroke={boardTheme.rimInner}
              strokeWidth='2'
            />

            {/* Subtle draw guide line */}
            {draftPolyline.length > 0 && (
              <Polyline
                points={draftPolyline}
                fill='none'
                stroke={boardTheme.guideStroke}
                strokeOpacity={boardTheme.guideOpacity}
                strokeWidth='3'
                strokeDasharray='6 6'
                strokeLinecap='round'
                strokeLinejoin='round'
              />
            )}

            {/* Flat tonal contact patches beneath all tiles (no blur, never black) */}
            <G testID='domino-shadows-layer'>
              {projected.map((item) => (
                <Polygon
                  key={`shadow-${item.id}`}
                  points={item.shadowPoints}
                  fill={boardTheme.shadowColor}
                  stroke={boardTheme.shadowColor}
                  fillOpacity={boardTheme.shadowOpacity}
                  strokeOpacity={boardTheme.shadowOpacity}
                  strokeWidth={shadowStrokeWidth}
                  strokeLinejoin='round'
                />
              ))}
            </G>

            {/* 2.5D rounded domino blocks depth-sorted back-to-front */}
            <G testID='domino-tiles-layer'>
              {projected.map((item) => (
                <G key={`tile-${item.id}`} testID={`domino-tile-${item.id}`}>
                  {item.faces.map((face, faceIndex) => (
                    <G key={faceIndex}>
                      <Polygon
                        points={face.points}
                        fill={face.fill}
                        stroke={face.stroke}
                        strokeWidth={face.kind === 'top' ? topStrokeWidth : sideStrokeWidth}
                        strokeLinejoin='round'
                      />
                      {face.divider && (
                        <Line
                          x1={face.divider.x1}
                          y1={face.divider.y1}
                          x2={face.divider.x2}
                          y2={face.divider.y2}
                          stroke={face.stroke}
                          strokeWidth='1'
                          strokeLinecap='round'
                          opacity={0.32}
                        />
                      )}
                    </G>
                  ))}
                </G>
              ))}
            </G>

            {/* Soft eraser ring indicator while sweeping */}
            {eraserCursor && (
              <Circle
                cx={eraserCursor.x}
                cy={eraserCursor.y}
                r={effectiveEraserRadius * viewport.scale}
                fill={boardTheme.eraserFill}
                fillOpacity={0.45}
                stroke={boardTheme.eraserStroke}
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
  touchOverlay: {
    ...StyleSheet.absoluteFillObject,
  },
});
