export interface DominoPoint {
  x: number;
  z: number;
}

export interface DominoTile extends DominoPoint {
  yaw: number;
  color: number;
  field?: number;
}

export type DominoStroke = DominoTile[];

export interface DominoColorSwatch {
  id: string;
  nameKey: string;
  fill: string;
  topFill: string;
  sideFill: string;
  stroke: string;
  pip: string;
}

/**
 * Pebble & Paper domino palette: matte botanical painted-wood tones (terracotta clay, apricot,
 * honey, moss, sea mist, dusk slate and dusty rose) with warm oat pips — never pure white.
 * Ids and order are stable so saved trails keep their colours.
 */
export const DOMINO_PALETTE: readonly DominoColorSwatch[] = [
  {
    id: 'coral',
    nameKey: 'games.dominoTrail.colors.coral',
    fill: '#D9A08A',
    topFill: '#E6B9A6',
    sideFill: '#BF8570',
    stroke: '#85513A',
    pip: '#F6EEE6',
  },
  {
    id: 'apricot',
    nameKey: 'games.dominoTrail.colors.apricot',
    fill: '#DDB48C',
    topFill: '#E9C9A8',
    sideFill: '#C39A72',
    stroke: '#7E5A36',
    pip: '#F7F0E6',
  },
  {
    id: 'butter',
    nameKey: 'games.dominoTrail.colors.butter',
    fill: '#DCC58E',
    topFill: '#E8D6AA',
    sideFill: '#C2AB72',
    stroke: '#785D24',
    pip: '#F8F3E6',
  },
  {
    id: 'sage',
    nameKey: 'games.dominoTrail.colors.sage',
    fill: '#A9BC9B',
    topFill: '#C1CFB5',
    sideFill: '#8FA381',
    stroke: '#4A6346',
    pip: '#F2F4EC',
  },
  {
    id: 'sky',
    nameKey: 'games.dominoTrail.colors.sky',
    fill: '#9FBDBA',
    topFill: '#B9D0CD',
    sideFill: '#84A4A1',
    stroke: '#3D615D',
    pip: '#EEF4F2',
  },
  {
    id: 'lavender',
    nameKey: 'games.dominoTrail.colors.lavender',
    fill: '#A9AECB',
    topFill: '#C1C5DB',
    sideFill: '#8E93B2',
    stroke: '#4D5679',
    pip: '#F0F1F6',
  },
  {
    id: 'blush',
    nameKey: 'games.dominoTrail.colors.blush',
    fill: '#D4A9AB',
    topFill: '#E2C1C2',
    sideFill: '#BA8F91',
    stroke: '#844B4F',
    pip: '#F7EEEE',
  },
] as const;

export const RAINBOW_COLOR_INDEX = -1;
export const MAX_DOMINO_COUNT = 360;
export const MAX_WORLD_HALF_EXTENT = 18;
export const MAX_TRACK_BOUNDS: TrackBounds = {
  halfWidth: MAX_WORLD_HALF_EXTENT,
  halfHeight: MAX_WORLD_HALF_EXTENT,
};

export const DOMINO_CLEARANCE = 0.415;
export const DOMINO_WIDTH = 0.53;
export const DOMINO_THICKNESS = 0.17;
export const DOMINO_HEIGHT = 1.0;
export const DEFAULT_ERASER_RADIUS = 0.68;

export const distance = (a: DominoPoint, b: DominoPoint): number =>
  Math.hypot(a.x - b.x, a.z - b.z);

export function distanceToSegment(p: DominoPoint, a: DominoPoint, b: DominoPoint): number {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const lenSq = dx * dx + dz * dz;
  if (lenSq <= 1e-12) {
    return distance(p, a);
  }
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / lenSq));
  return Math.hypot(p.x - (a.x + dx * t), p.z - (a.z + dz * t));
}

export function isPointNearPath(
  point: DominoPoint,
  path: readonly DominoPoint[],
  radius: number,
): boolean {
  if (path.length === 0) return false;
  if (path.length === 1) return distance(point, path[0]) <= radius;
  for (let i = 1; i < path.length; i++) {
    if (distanceToSegment(point, path[i - 1], path[i]) <= radius) {
      return true;
    }
  }
  return false;
}

export const mix = (a: DominoPoint, b: DominoPoint, t: number): DominoPoint => ({
  x: a.x + (b.x - a.x) * t,
  z: a.z + (b.z - a.z) * t,
});

export function getDominoSwatch(colorIndex: number): DominoColorSwatch {
  const count = DOMINO_PALETTE.length;
  const wrapped = ((Math.floor(colorIndex) % count) + count) % count;
  return DOMINO_PALETTE[wrapped];
}

// Reject close corners on hairpins as well as centers at junctions.
function overlaps(a: DominoTile, b: DominoTile): boolean {
  const d = distance(a, b);
  if (d < DOMINO_CLEARANCE) return true;
  if (d > 0.56) return false;
  const c = Math.abs(Math.cos(a.yaw - b.yaw));
  const s = Math.abs(Math.sin(a.yaw - b.yaw));
  return [a, b].every(
    ({ yaw }) =>
      Math.abs((a.x - b.x) * Math.sin(yaw) + (a.z - b.z) * Math.cos(yaw)) <
      (DOMINO_THICKNESS * (1 + c) + DOMINO_WIDTH * s) / 2,
  );
}

// Resample in world units so smoothing is independent of touch event rate.
export function smooth(raw: readonly DominoPoint[]): DominoPoint[] {
  if (raw.length === 0) return [];
  const points = raw.slice(0, 1);
  for (const p of raw.slice(1)) {
    const a = points[points.length - 1];
    const dist = distance(a, p);
    const n = Math.floor(dist / 0.11);
    for (let j = 1; j <= n; j++) {
      points.push(mix(a, p, (j * 0.11) / dist));
    }
  }
  if (raw.length > 1) points.push(raw[raw.length - 1]);
  return points.map((p, i) => {
    const r = Math.min(5, i, points.length - 1 - i);
    let avg = p;
    for (let k = 1; k <= r; k++) {
      avg = mix(avg, mix(points[i - k], points[i + k], 0.5), 2 / (2 * k + 1));
    }
    return avg;
  });
}

export interface TrackBounds {
  halfWidth: number;
  halfHeight: number;
}

export function track(
  raw: readonly DominoPoint[],
  board: readonly DominoTile[] = [],
  color = RAINBOW_COLOR_INDEX,
  bounds?: TrackBounds,
  maxTotalTiles = MAX_DOMINO_COUNT,
): DominoTile[] {
  const path = smooth(raw);
  if (path.length === 0) return [];

  const remainingCapacity = Math.max(0, maxTotalTiles - board.length);
  if (remainingCapacity === 0) return [];

  const result: DominoTile[] = [];
  const occupied = new Map<number, DominoTile[]>();
  const key = (x: number, z: number) => Math.floor(x) * 10000 + Math.floor(z);

  function add(tile: DominoTile) {
    const k = key(tile.x, tile.z);
    const bucket = occupied.get(k);
    if (bucket) {
      bucket.push(tile);
    } else {
      occupied.set(k, [tile]);
    }
  }

  function blocked(tile: DominoTile): boolean {
    if (bounds) {
      if (Math.abs(tile.x) > bounds.halfWidth || Math.abs(tile.z) > bounds.halfHeight) {
        return true;
      }
    }
    const baseKey = key(tile.x, tile.z);
    for (let x = -1; x <= 1; x++) {
      for (let z = -1; z <= 1; z++) {
        if (occupied.get(baseKey + x * 10000 + z)?.some((t) => overlaps(tile, t))) {
          return true;
        }
      }
    }
    return false;
  }

  board.forEach(add);

  let last: DominoPoint | undefined;
  for (let i = 0; i < path.length; i++) {
    if (result.length >= remainingCapacity) break;
    const p = path[i];
    const a = path[Math.max(0, i - 4)];
    const b = path[Math.min(path.length - 1, i + 4)];
    const bend =
      a === p || b === p ? 0 : 1 - distance(a, b) / (distance(a, p) + distance(p, b) || 1);
    const step = 0.55 - Math.min(0.09, bend * 1.6);
    if (last && distance(last, p) < step) continue;
    const center: DominoPoint = last ? mix(last, p, step / distance(last, p)) : p;
    const tile: DominoTile = {
      ...center,
      yaw: Math.atan2(b.x - a.x, b.z - a.z),
      color: color < 0 ? Math.floor((result.length / 3.4) % DOMINO_PALETTE.length) : color,
    };

    // A tap used to repair a gap should face along the nearby track.
    if (path.length === 1) {
      const near = board.find((t) => distance(t, center) < 0.85);
      if (near) tile.yaw = near.yaw;
    }

    if (blocked(tile)) {
      last = undefined;
      continue;
    }
    add(tile);
    result.push(tile);
    last = center;
  }

  // Align each contiguous domino along the actual placed chain so tight corners stay connected.
  for (let i = 0; i < result.length; i++) {
    const cur = result[i];
    const prev = i > 0 && distance(result[i - 1], cur) < 0.72 ? result[i - 1] : undefined;
    const next =
      i + 1 < result.length && distance(cur, result[i + 1]) < 0.72 ? result[i + 1] : undefined;
    if (!prev && !next) continue;
    let vx = 0;
    let vz = 0;
    if (prev) {
      const d = distance(prev, cur);
      vx += (cur.x - prev.x) / d;
      vz += (cur.z - prev.z) / d;
    }
    if (next) {
      const d = distance(cur, next);
      vx += (next.x - cur.x) / d;
      vz += (next.z - cur.z) / d;
    }
    if (Math.hypot(vx, vz) > 1e-4) cur.yaw = Math.atan2(vx, vz);
  }

  return result;
}

export const DOMINO_STAMPS = ['spiral', 'heart', 'star', 'wave'] as const;
export type DominoStamp = (typeof DOMINO_STAMPS)[number];

export function shape(
  kind: DominoStamp,
  origin: DominoPoint = { x: 0, z: 0 },
  scale = 1,
): DominoPoint[] {
  return Array.from({ length: 241 }, (_, i) => {
    const t = (i * Math.PI) / 120;
    let x: number;
    let z: number;
    if (kind === 'spiral') {
      const r = 0.58 + 0.16 * t * 2.5;
      x = r * Math.cos(t * 2.5);
      z = r * Math.sin(t * 2.5);
    } else if (kind === 'heart') {
      x = 3.1 * Math.sin(t) ** 3;
      z =
        -0.19 * (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) -
        0.35;
    } else if (kind === 'star') {
      const r = 2.55 + 0.78 * Math.cos(5 * t);
      x = r * Math.sin(t);
      z = -r * Math.cos(t);
    } else {
      x = (t - Math.PI) * 1.25;
      z = 1.25 * Math.sin(1.5 * t);
    }
    return { x: x * scale + origin.x, z: z * scale + origin.z };
  });
}

/**
 * Generates a short, cheerful gentle wave track for first-time loads so the child
 * can immediately tap and watch dominoes cascade.
 */
export function createStarterTrack(portrait: boolean, bounds?: TrackBounds): DominoTile[] {
  const spanX = bounds ? Math.min(3.1, bounds.halfWidth * 0.72) : 3.2;
  const spanZ = bounds ? Math.min(1.6, bounds.halfHeight * 0.42) : 1.4;
  const path = Array.from({ length: 141 }, (_, i) => {
    const t = i / 140;
    const x = spanX * 2 * (t - 0.5);
    const z = spanZ * Math.sin(t * Math.PI * 2);
    return portrait ? { x: -z, z: x * 0.9 } : { x, z };
  });
  return track(path, [], RAINBOW_COLOR_INDEX, bounds);
}

export function flattenStrokes(strokes: readonly DominoStroke[]): DominoTile[] {
  const all: DominoTile[] = [];
  for (const stroke of strokes) {
    for (const tile of stroke) {
      all.push(tile);
    }
  }
  return all;
}

export function eraseTilesNearPoints(
  strokes: readonly DominoStroke[],
  eraserPath: readonly DominoPoint[],
  radius = DEFAULT_ERASER_RADIUS,
): { nextStrokes: DominoStroke[]; removedCount: number } {
  if (eraserPath.length === 0 || strokes.length === 0) {
    return { nextStrokes: [...strokes], removedCount: 0 };
  }
  let removedCount = 0;
  const nextStrokes: DominoStroke[] = [];
  for (const stroke of strokes) {
    const kept = stroke.filter((tile) => {
      const hit = isPointNearPath(tile, eraserPath, radius);
      if (hit) removedCount += 1;
      return !hit;
    });
    if (kept.length > 0) {
      nextStrokes.push(kept);
    }
  }
  return { nextStrokes, removedCount };
}
