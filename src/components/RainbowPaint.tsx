import React, { memo, useMemo } from 'react';
import { Circle, G, Path } from 'react-native-svg';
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

const PARSED_STOPS: ReadonlyArray<readonly [number, number, number]> = RAINBOW_STOPS.map((hex) => [
  Number.parseInt(hex.slice(1, 3), 16),
  Number.parseInt(hex.slice(3, 5), 16),
  Number.parseInt(hex.slice(5, 7), 16),
]);

const toHex = (value: number): string =>
  Math.max(0, Math.min(255, Math.round(value)))
    .toString(16)
    .padStart(2, '0')
    .toUpperCase();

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
  out: Point[],
  p0: Point,
  control: Point,
  p2: Point,
  sampleStep: number,
) => {
  const approxLength =
    Math.hypot(control.x - p0.x, control.y - p0.y) + Math.hypot(p2.x - control.x, p2.y - control.y);
  const steps = Math.max(1, Math.min(16, Math.ceil(approxLength / sampleStep)));
  for (let step = 1; step <= steps; step += 1) {
    const t = step / steps;
    const inv = 1 - t;
    out.push({
      x: inv * inv * p0.x + 2 * inv * t * control.x + t * t * p2.x,
      y: inv * inv * p0.y + 2 * inv * t * control.y + t * t * p2.y,
    });
  }
};

/** Flatten a stroke using the same midpoint quadratic spline as standard drawing paths. */
const flattenSmoothStroke = (points: readonly Point[], sampleStep: number): Point[] => {
  if (points.length <= 2) return [...points];

  const flattened: Point[] = [points[0]];
  let currentStart = points[0];

  for (let i = 1; i < points.length - 1; i += 1) {
    const control = points[i];
    const next = points[i + 1];
    const mid: Point = {
      x: (control.x + next.x) / 2,
      y: (control.y + next.y) / 2,
    };
    appendQuadraticSamples(flattened, currentStart, control, mid, sampleStep);
    currentStart = mid;
  }

  flattened.push(points[points.length - 1]);
  return flattened;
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
  const polyline = flattenSmoothStroke(points, sampleStep);

  let totalLength = 0;
  for (let i = 1; i < polyline.length; i += 1) {
    totalLength += Math.hypot(polyline[i].x - polyline[i - 1].x, polyline[i].y - polyline[i - 1].y);
  }
  if (totalLength < 1e-4) return [];

  const chunkLength = Math.max(safeCycle / 24, totalLength / safeMaxSegments);
  const segments: RainbowStrokeSegment[] = [];

  let chunkStartDist = 0;
  let chunkPoints: Point[] = [polyline[0]];
  let currentDist = 0;
  let nextSplitDist = chunkLength;

  const flushChunk = (endDist: number) => {
    if (chunkPoints.length < 2) return;
    const midDist = (chunkStartDist + endDist) / 2;
    const color = getRainbowColorAt(startOffset + midDist / safeCycle);
    let d = `M ${fmt(chunkPoints[0].x)} ${fmt(chunkPoints[0].y)}`;
    for (let i = 1; i < chunkPoints.length; i += 1) {
      d += ` L ${fmt(chunkPoints[i].x)} ${fmt(chunkPoints[i].y)}`;
    }
    segments.push({ d, color });
  };

  for (let i = 1; i < polyline.length; i += 1) {
    let a = polyline[i - 1];
    const b = polyline[i];
    let edgeLen = Math.hypot(b.x - a.x, b.y - a.y);
    if (edgeLen < 1e-6) continue;

    while (currentDist + edgeLen >= nextSplitDist && segments.length < safeMaxSegments - 1) {
      const remain = nextSplitDist - currentDist;
      const ratio = Math.max(0, Math.min(1, remain / edgeLen));
      const splitPoint: Point = {
        x: a.x + (b.x - a.x) * ratio,
        y: a.y + (b.y - a.y) * ratio,
      };
      chunkPoints.push(splitPoint);
      flushChunk(nextSplitDist);

      chunkStartDist = nextSplitDist;
      chunkPoints = [splitPoint];
      currentDist = nextSplitDist;
      nextSplitDist += chunkLength;
      a = splitPoint;
      edgeLen = Math.hypot(b.x - a.x, b.y - a.y);
      if (edgeLen < 1e-6) break;
    }

    if (edgeLen >= 1e-6) {
      chunkPoints.push(b);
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
