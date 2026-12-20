import React, { memo, useMemo } from 'react';
import { Circle, G, Path } from 'react-native-svg';
import { parseHexColor, toHex } from '../utils/drawingColors';
import type { Point } from './DrawingCanvas';

export const DRAWING_RAINBOW_STROKE_WIDTH = 10;
export const DRAWING_RAINBOW_CYCLE_LENGTH = 260;
export const COLORING_RAINBOW_STROKE_WIDTH = 28;
export const COLORING_RAINBOW_CYCLE_LENGTH = 520;
export const RAINBOW_MAX_SEGMENTS = 120;

/**
 * Soft matte-pastel rainbow stops tuned for Pebble & Paper: joyful and clear on
 * both light drawing paper and Dusk dark surfaces, with no neon glare.
 */
export const RAINBOW_STOPS = [
  '#F27D72', // coral
  '#F4A974', // apricot
  '#F2D379', // butter honey
  '#8CD19D', // mint sage
  '#78BFE0', // soft sky
  '#A99BE0', // gentle lavender
  '#EC9AC2', // blossom pink
] as const;

export const RAINBOW_OFFSET_STEP = 1 / RAINBOW_STOPS.length;

const PARSED_STOPS: ReadonlyArray<readonly [number, number, number]> = RAINBOW_STOPS.map(
  (hex) => parseHexColor(hex) ?? [0, 0, 0],
);

const wrap01 = (value: number): number => {
  if (!Number.isFinite(value)) return 0;
  return ((value % 1) + 1) % 1;
};

/** Smoothly sample the cyclic pastel rainbow at any normalised position in [0, 1). */
export function getRainbowColorAt(progress: number): string {
  const count = PARSED_STOPS.length;
  const scaled = wrap01(progress) * count;
  const index = Math.floor(scaled) % count;
  const nextIndex = (index + 1) % count;
  const t = scaled - Math.floor(scaled);
  const a = PARSED_STOPS[index];
  const b = PARSED_STOPS[nextIndex];
  return `#${toHex(a[0] + (b[0] - a[0]) * t)}${toHex(a[1] + (b[1] - a[1]) * t)}${toHex(a[2] + (b[2] - a[2]) * t)}`;
}

/** Advance to the next rainbow band for consecutive taps or strokes. */
export function nextRainbowOffset(currentOffset: number): number {
  return Number(wrap01(currentOffset + RAINBOW_OFFSET_STEP).toFixed(4));
}

export interface RainbowStrokeSegment {
  readonly d: string;
  readonly color: string;
}

const fmt = (value: number): string => Number(value.toFixed(2)).toString();

const appendQuadraticSamples = (
  coords: number[],
  p0x: number,
  p0y: number,
  cx: number,
  cy: number,
  p2x: number,
  p2y: number,
  sampleStep: number,
): number => {
  const approxLength = Math.hypot(cx - p0x, cy - p0y) + Math.hypot(p2x - cx, p2y - cy);
  const steps = Math.max(1, Math.min(16, Math.ceil(approxLength / sampleStep)));
  let prevX = p0x;
  let prevY = p0y;
  let addedLength = 0;
  for (let step = 1; step <= steps; step += 1) {
    const t = step / steps;
    const inv = 1 - t;
    const x = inv * inv * p0x + 2 * inv * t * cx + t * t * p2x;
    const y = inv * inv * p0y + 2 * inv * t * cy + t * t * p2y;
    addedLength += Math.hypot(x - prevX, y - prevY);
    coords.push(x, y);
    prevX = x;
    prevY = y;
  }
  return addedLength;
};

/**
 * Flatten a stroke using the same midpoint quadratic spline as standard drawing paths
 * into packed `[x0, y0, x1, y1, ...]` coordinates while measuring arc length in one pass.
 */
const flattenSmoothCoords = (
  points: readonly Point[],
  sampleStep: number,
): { coords: number[]; totalLength: number } => {
  const first = points[0];
  const last = points[points.length - 1];
  const coords = [first.x, first.y];
  let totalLength = 0;
  let prevX = first.x;
  let prevY = first.y;

  for (let i = 1; i < points.length - 1; i += 1) {
    const control = points[i];
    const next = points[i + 1];
    const midX = (control.x + next.x) / 2;
    const midY = (control.y + next.y) / 2;
    totalLength += appendQuadraticSamples(
      coords,
      prevX,
      prevY,
      control.x,
      control.y,
      midX,
      midY,
      sampleStep,
    );
    prevX = midX;
    prevY = midY;
  }

  totalLength += Math.hypot(last.x - prevX, last.y - prevY);
  coords.push(last.x, last.y);
  return { coords, totalLength };
};

/**
 * Partition a stroke into smooth arc-length-anchored colour segments so the rainbow
 * glides continuously along the drawn curve without flickering as the stroke grows.
 */
export function buildRainbowStrokeSegments(
  points: readonly Point[],
  cycleLength: number,
  startOffset = 0,
  maxSegments = RAINBOW_MAX_SEGMENTS,
): RainbowStrokeSegment[] {
  if (points.length < 2) return [];

  const safeCycle = Math.max(1, cycleLength);
  const safeMaxSegments = Math.max(1, Math.floor(maxSegments));
  const sampleStep = Math.max(4, safeCycle / 60);

  let coords: number[] | null = null;
  let totalLength: number;
  if (points.length === 2) {
    totalLength = Math.hypot(points[1].x - points[0].x, points[1].y - points[0].y);
  } else {
    ({ coords, totalLength } = flattenSmoothCoords(points, sampleStep));
  }
  if (totalLength < 1e-4) return [];

  const chunkLength = Math.max(safeCycle / 24, totalLength / safeMaxSegments);
  const segments: RainbowStrokeSegment[] = [];
  const pointCount = coords ? coords.length / 2 : 2;
  const xAt = (idx: number) => (coords ? coords[idx * 2] : points[idx].x);
  const yAt = (idx: number) => (coords ? coords[idx * 2 + 1] : points[idx].y);

  let chunkStartDist = 0;
  let currentDist = 0;
  let nextSplitDist = chunkLength;
  let chunkD = `M ${fmt(xAt(0))} ${fmt(yAt(0))}`;
  let chunkHasEdge = false;

  const flushChunk = (endDist: number) => {
    if (!chunkHasEdge) return;
    const midDist = (chunkStartDist + endDist) / 2;
    segments.push({ d: chunkD, color: getRainbowColorAt(startOffset + midDist / safeCycle) });
    chunkHasEdge = false;
  };

  for (let i = 1; i < pointCount; i += 1) {
    let ax = xAt(i - 1);
    let ay = yAt(i - 1);
    const bx = xAt(i);
    const by = yAt(i);
    let edgeLen = Math.hypot(bx - ax, by - ay);
    if (edgeLen < 1e-6) continue;

    while (currentDist + edgeLen >= nextSplitDist && segments.length < safeMaxSegments - 1) {
      const ratio = Math.max(0, Math.min(1, (nextSplitDist - currentDist) / edgeLen));
      const sx = ax + (bx - ax) * ratio;
      const sy = ay + (by - ay) * ratio;
      chunkD += ` L ${fmt(sx)} ${fmt(sy)}`;
      chunkHasEdge = true;
      flushChunk(nextSplitDist);

      chunkStartDist = nextSplitDist;
      chunkD = `M ${fmt(sx)} ${fmt(sy)}`;
      currentDist = nextSplitDist;
      nextSplitDist += chunkLength;
      ax = sx;
      ay = sy;
      edgeLen = Math.hypot(bx - ax, by - ay);
      if (edgeLen < 1e-6) break;
    }

    if (edgeLen >= 1e-6) {
      chunkD += ` L ${fmt(bx)} ${fmt(by)}`;
      chunkHasEdge = true;
      currentDist += edgeLen;
    }
  }

  flushChunk(currentDist);
  return segments;
}

export interface RainbowStrokeSvgProps {
  points: readonly Point[];
  width: number;
  cycleLength: number;
  startOffset?: number;
}

export const RainbowStrokeSvg = memo(function RainbowStrokeSvg({
  points,
  width,
  cycleLength,
  startOffset = 0,
}: RainbowStrokeSvgProps) {
  const segments = useMemo(
    () => buildRainbowStrokeSegments(points, cycleLength, startOffset),
    [points, cycleLength, startOffset],
  );

  if (points.length === 0) return null;

  if (points.length === 1 || segments.length === 0) {
    const [point] = points;
    return <Circle cx={point.x} cy={point.y} r={width / 2} fill={getRainbowColorAt(startOffset)} />;
  }

  return (
    <G>
      {segments.map((segment, index) => (
        <Path
          key={index}
          d={segment.d}
          stroke={segment.color}
          strokeWidth={width}
          strokeLinecap='round'
          strokeLinejoin='round'
          fill='none'
        />
      ))}
    </G>
  );
});
