import type { Point } from '../components/DrawingCanvas';

export interface SparkleFlecksOptions {
  /** Stable identifier used to seed deterministic sparkle placement. */
  id: string;
  points: readonly Point[];
  width: number;
  color: string;
}

export interface SparkleFleck {
  key: string;
  kind: 'star' | 'dot';
  x: number;
  y: number;
  size: number;
  color: string;
  opacity: number;
}

export const DRAWING_SPARKLE_STROKE_WIDTH = 10;
export const COLORING_SPARKLE_STROKE_WIDTH = 28;
export const MAX_SPARKLES_PER_STROKE = 80;

/** FNV-1a 32-bit hash for deterministic PRNG seeding from a stroke id. */
const hashString = (input: string): number => {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
};

/** Small, fast deterministic PRNG (Mulberry32). */
const createRng = (seed: number): (() => number) => {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

const parseHexColor = (hex: string): [number, number, number] | null => {
  const cleaned = hex.trim().replace(/^#/, '');
  if (cleaned.length === 3) {
    const r = Number.parseInt(cleaned[0] + cleaned[0], 16);
    const g = Number.parseInt(cleaned[1] + cleaned[1], 16);
    const b = Number.parseInt(cleaned[2] + cleaned[2], 16);
    if (Number.isFinite(r) && Number.isFinite(g) && Number.isFinite(b)) return [r, g, b];
    return null;
  }
  if (cleaned.length === 6) {
    const r = Number.parseInt(cleaned.slice(0, 2), 16);
    const g = Number.parseInt(cleaned.slice(2, 4), 16);
    const b = Number.parseInt(cleaned.slice(4, 6), 16);
    if (Number.isFinite(r) && Number.isFinite(g) && Number.isFinite(b)) return [r, g, b];
    return null;
  }
  return null;
};

const toHex = (value: number): string =>
  Math.max(0, Math.min(255, Math.round(value)))
    .toString(16)
    .padStart(2, '0');

const mixWithTarget = (
  rgb: [number, number, number],
  target: [number, number, number],
  amount: number,
): string =>
  `#${toHex(rgb[0] + (target[0] - rgb[0]) * amount)}${toHex(rgb[1] + (target[1] - rgb[1]) * amount)}${toHex(rgb[2] + (target[2] - rgb[2]) * amount)}`;

/**
 * Derive a small palette of harmonious sparkle tints for a given base colour.
 * Includes crisp white, warm gold shimmer, a lightened tint of the base colour,
 * and (when the base colour is very pale) a soft contrasting glint so sparkles stay visible.
 */
export const getSparkleTints = (baseColor: string): readonly string[] => {
  const rgb = parseHexColor(baseColor);
  if (!rgb) {
    return ['#FFFFFF', '#FFF4C2', '#E8F7FF'];
  }

  const luminance = (0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2]) / 255;
  const lightTint = mixWithTarget(rgb, [255, 255, 255], 0.72);

  if (luminance > 0.78) {
    // Pale base colours (e.g. butter yellow) benefit from a soft warm-gold / tinted glint
    const deeperGlint = mixWithTarget(rgb, [120, 90, 140], 0.32);
    return ['#FFFFFF', '#FFF8DC', deeperGlint, lightTint];
  }

  return ['#FFFFFF', '#FFF4C2', lightTint, '#F2FAFF'];
};

/** Build a smooth 4-point sparkle star SVG path centered at (cx, cy) with radius r. */
export const createSparkleStarPath = (cx: number, cy: number, radius: number): string => {
  const r = Math.max(0.5, Math.round(radius * 10) / 10);
  const x = Math.round(cx * 10) / 10;
  const y = Math.round(cy * 10) / 10;
  return (
    `M ${x} ${y - r} ` +
    `Q ${x} ${y} ${x + r} ${y} ` +
    `Q ${x} ${y} ${x} ${y + r} ` +
    `Q ${x} ${y} ${x - r} ${y} ` +
    `Q ${x} ${y} ${x} ${y - r} Z`
  );
};

/**
 * Generate deterministic sparkle flecks (4-point stars and bright micro-glints)
 * distributed smoothly along a stroke's points.
 */
export const generateSparkleFlecks = ({
  id,
  points,
  width,
  color,
}: SparkleFlecksOptions): SparkleFleck[] => {
  if (points.length === 0 || width <= 0) return [];

  const rng = createRng(hashString(id));
  const tints = getSparkleTints(color);
  const flecks: SparkleFleck[] = [];

  if (points.length === 1) {
    const [origin] = points;
    const count = 4;
    for (let i = 0; i < count; i += 1) {
      const angle = (Math.PI * 2 * i) / count + rng() * 0.6;
      const dist = i === 0 ? 0 : width * (0.18 + rng() * 0.24);
      const isStar = i === 0 || i === 2;
      flecks.push({
        key: `${id}-sp-${i}`,
        kind: isStar ? 'star' : 'dot',
        x: Math.round((origin.x + Math.cos(angle) * dist) * 10) / 10,
        y: Math.round((origin.y + Math.sin(angle) * dist) * 10) / 10,
        size: isStar ? width * (0.28 + rng() * 0.14) : width * (0.09 + rng() * 0.06),
        color: tints[Math.floor(rng() * tints.length)],
        opacity: 0.78 + rng() * 0.2,
      });
    }
    return flecks;
  }

  // Compute total arc length to keep sparkle density consistent and bounded.
  const segmentLengths: number[] = [];
  let totalLength = 0;
  for (let i = 1; i < points.length; i += 1) {
    const dx = points[i].x - points[i - 1].x;
    const dy = points[i].y - points[i - 1].y;
    const len = Math.hypot(dx, dy);
    segmentLengths.push(len);
    totalLength += len;
  }

  if (totalLength < 0.5) {
    return generateSparkleFlecks({ id, points: [points[0]], width, color });
  }

  const baseSpacing = Math.max(width * 0.95, 9);
  const spacing = Math.max(baseSpacing, totalLength / MAX_SPARKLES_PER_STROKE);
  const maxOffset = width * 0.36;

  let nextDistance = spacing * 0.35;
  let traversed = 0;
  let fleckIndex = 0;

  for (
    let seg = 0;
    seg < segmentLengths.length && flecks.length < MAX_SPARKLES_PER_STROKE;
    seg += 1
  ) {
    const segLen = segmentLengths[seg];
    if (segLen <= 0) continue;

    const p0 = points[seg];
    const p1 = points[seg + 1];
    // Unit perpendicular vector for lateral scatter inside the texter ribbon
    const nx = -(p1.y - p0.y) / segLen;
    const ny = (p1.x - p0.x) / segLen;

    while (nextDistance <= traversed + segLen && flecks.length < MAX_SPARKLES_PER_STROKE) {
      const t = (nextDistance - traversed) / segLen;
      const baseX = p0.x + (p1.x - p0.x) * t;
      const baseY = p0.y + (p1.y - p0.y) * t;
      const lateral = (rng() * 2 - 1) * maxOffset;
      const isStar = fleckIndex % 2 === 0 || rng() < 0.35;

      flecks.push({
        key: `${id}-sp-${fleckIndex}`,
        kind: isStar ? 'star' : 'dot',
        x: Math.round((baseX + nx * lateral) * 10) / 10,
        y: Math.round((baseY + ny * lateral) * 10) / 10,
        size: isStar ? width * (0.24 + rng() * 0.2) : width * (0.08 + rng() * 0.08),
        color: tints[Math.floor(rng() * tints.length)],
        opacity: 0.72 + rng() * 0.26,
      });

      fleckIndex += 1;
      nextDistance += spacing * (0.75 + rng() * 0.5);
    }

    traversed += segLen;
  }

  return flecks;
};
