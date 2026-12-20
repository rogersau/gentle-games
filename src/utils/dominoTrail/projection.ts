import {
  DOMINO_HEIGHT,
  DOMINO_THICKNESS,
  DOMINO_WIDTH,
  getDominoSwatch,
  MAX_WORLD_HALF_EXTENT,
  type DominoPoint,
  type TrackBounds,
} from './path';
import type { DominoBody } from './physics';

/**
 * 2.5D oblique projection constants.
 * World coordinates: +x right, +z toward viewer (down on screen), +y straight up.
 * Camera ray pointing toward viewer is (0, TILT_Y, LIFT_Y).
 */
export const PROJECTION_TILT_Y = 0.82;
const PROJECTION_LIFT_Y = 0.72;
const SHADOW_OFFSET_X = 0.24;
const SHADOW_OFFSET_Z = 0.22;
const WORLD_SHORT_SPAN = 9.4;
const EDGE_GROW_PAD_X = 1.8;
const EDGE_GROW_PAD_TOP = 2.4;
const EDGE_GROW_PAD_BOTTOM = 1.8;
const MAX_FIT_PAD = 3.8;
const MAX_VIEWPORT_HALF_EXTENT = MAX_WORLD_HALF_EXTENT + 2.5;

export interface BoardViewport {
  width: number;
  height: number;
  originX: number;
  originY: number;
  scale: number;
  bounds: TrackBounds;
}

interface ScreenPoint {
  x: number;
  y: number;
}

interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface ProjectedFace {
  kind: 'top' | 'broad' | 'side';
  points: string;
  fill: string;
  stroke: string;
  divider?: { x1: number; y1: number; x2: number; y2: number };
}

export interface ProjectedDomino {
  id: number;
  depth: number;
  shadowPoints: string;
  faces: ProjectedFace[];
}

export function createBoardViewport(width: number, height: number): BoardViewport {
  const safeWidth = Math.max(120, width);
  const safeHeight = Math.max(120, height);
  const scale = Math.min(safeWidth, safeHeight) / WORLD_SHORT_SPAN;
  const originX = safeWidth / 2;
  // Slightly lower origin so tall upright dominoes at the top edge stay comfortably inside the board.
  const originY = safeHeight * 0.53;
  const marginX = 0.72;
  const marginTop = 1.25;
  const marginBottom = 0.75;
  const halfWidth = Math.max(2.2, safeWidth / (2 * scale) - marginX);
  const halfHeightTop = (originY / scale - marginTop) / PROJECTION_TILT_Y;
  const halfHeightBottom = ((safeHeight - originY) / scale - marginBottom) / PROJECTION_TILT_Y;
  const halfHeight = Math.max(2.0, Math.min(halfHeightTop, halfHeightBottom));

  return {
    width: safeWidth,
    height: safeHeight,
    originX,
    originY,
    scale,
    bounds: { halfWidth, halfHeight },
  };
}

/**
 * Expands the board viewport smoothly around all placed tiles and live draft points so
 * drawing near any edge grows the play space instead of stopping the trail.
 */
export function fitBoardViewport(
  width: number,
  height: number,
  points: readonly DominoPoint[],
): BoardViewport {
  const base = createBoardViewport(width, height);
  if (points.length === 0) return base;

  const baseMinX = -base.originX / base.scale;
  const baseMaxX = (base.width - base.originX) / base.scale;
  const baseMinZ = -base.originY / (base.scale * PROJECTION_TILT_Y);
  const baseMaxZ = (base.height - base.originY) / (base.scale * PROJECTION_TILT_Y);

  let minPx = Infinity,
    maxPx = -Infinity,
    minPz = Infinity,
    maxPz = -Infinity;
  for (const pt of points) {
    minPx = Math.min(minPx, pt.x);
    maxPx = Math.max(maxPx, pt.x);
    minPz = Math.min(minPz, pt.z);
    maxPz = Math.max(maxPz, pt.z);
  }

  const padX = Math.min(MAX_FIT_PAD, Math.max(EDGE_GROW_PAD_X, (maxPx - minPx) * 0.16));
  const padBottom = Math.min(MAX_FIT_PAD, Math.max(EDGE_GROW_PAD_BOTTOM, (maxPz - minPz) * 0.16));
  const padTop = Math.min(
    MAX_FIT_PAD + 0.6,
    Math.max(EDGE_GROW_PAD_TOP, (maxPz - minPz) * 0.16 + 0.6),
  );

  const minX = Math.max(-MAX_VIEWPORT_HALF_EXTENT, Math.min(baseMinX, minPx - padX));
  const maxX = Math.min(MAX_VIEWPORT_HALF_EXTENT, Math.max(baseMaxX, maxPx + padX));
  const minZ = Math.max(-MAX_VIEWPORT_HALF_EXTENT, Math.min(baseMinZ, minPz - padTop));
  const maxZ = Math.min(MAX_VIEWPORT_HALF_EXTENT, Math.max(baseMaxZ, maxPz + padBottom));

  if (minX === baseMinX && maxX === baseMaxX && minZ === baseMinZ && maxZ === baseMaxZ) {
    return base;
  }

  const scale = Math.min(
    base.scale,
    base.width / Math.max(1e-4, maxX - minX),
    base.height / Math.max(1e-4, (maxZ - minZ) * PROJECTION_TILT_Y),
  );
  return {
    width: base.width,
    height: base.height,
    originX: base.width / 2 - ((minX + maxX) / 2) * scale,
    originY: base.height / 2 - ((minZ + maxZ) / 2) * PROJECTION_TILT_Y * scale,
    scale,
    bounds: {
      halfWidth: Math.max(base.bounds.halfWidth, base.width / (2 * scale) - 0.72),
      halfHeight: Math.max(
        base.bounds.halfHeight,
        base.height / (2 * scale * PROJECTION_TILT_Y) - 1.0,
      ),
    },
  };
}

const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

/** Smoothly interpolate camera origin, scale, and bounds between two board viewports. */
export function lerpBoardViewport(
  current: BoardViewport,
  target: BoardViewport,
  t: number,
): BoardViewport {
  const alpha = Math.max(0, Math.min(1, t));
  if (alpha <= 0) return current;
  if (alpha >= 1) return target;

  return {
    width: target.width,
    height: target.height,
    originX: lerp(current.originX, target.originX, alpha),
    originY: lerp(current.originY, target.originY, alpha),
    scale: lerp(current.scale, target.scale, alpha),
    bounds: {
      halfWidth: lerp(current.bounds.halfWidth, target.bounds.halfWidth, alpha),
      halfHeight: lerp(current.bounds.halfHeight, target.bounds.halfHeight, alpha),
    },
  };
}

export function isViewportClose(a: BoardViewport, b: BoardViewport): boolean {
  return (
    a.width === b.width &&
    a.height === b.height &&
    Math.abs(a.scale - b.scale) < 0.02 &&
    Math.abs(a.originX - b.originX) < 0.25 &&
    Math.abs(a.originY - b.originY) < 0.25
  );
}

export function projectPoint3D(p: Vec3, vp: BoardViewport): ScreenPoint {
  return {
    x: vp.originX + p.x * vp.scale,
    y: vp.originY + (p.z * PROJECTION_TILT_Y - p.y * PROJECTION_LIFT_Y) * vp.scale,
  };
}

export function screenToWorld(
  screenX: number,
  screenY: number,
  vp: BoardViewport,
  worldY = 0,
): DominoPoint {
  return {
    x: (screenX - vp.originX) / vp.scale,
    z: ((screenY - vp.originY) / vp.scale + worldY * PROJECTION_LIFT_Y) / PROJECTION_TILT_Y,
  };
}

function formatPoints(pts: readonly ScreenPoint[]): string {
  return pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
}

function dotCamera(n: Vec3): number {
  return n.y * PROJECTION_TILT_Y + n.z * PROJECTION_LIFT_Y;
}

const neg = (v: Vec3): Vec3 => ({ x: -v.x, y: -v.y, z: -v.z });

/**
 * Computes the exact 6-vertex projected shadow silhouette (Minkowski hexagon of the
 * box's 3 edge vectors on y = 0) with no 8-corner hull sorting.
 */
function buildShadowPolygon(
  s0: ScreenPoint,
  sR: ScreenPoint,
  sF: ScreenPoint,
  sU: ScreenPoint,
  center: ScreenPoint,
): ScreenPoint[] {
  const halfVec = (end: ScreenPoint): ScreenPoint => {
    const x = (end.x - s0.x) * 0.5;
    const y = (end.y - s0.y) * 0.5;
    return y < 0 || (y === 0 && x < 0) ? { x: -x, y: -y } : { x, y };
  };
  const [e0, e1, e2] = [halfVec(sR), halfVec(sF), halfVec(sU)].sort(
    (a, b) => Math.atan2(a.y, a.x) - Math.atan2(b.y, b.x),
  );
  const sx = center.x - e0.x - e1.x - e2.x;
  const sy = center.y - e0.y - e1.y - e2.y;
  return [
    { x: sx, y: sy },
    { x: sx + 2 * e0.x, y: sy + 2 * e0.y },
    { x: sx + 2 * (e0.x + e1.x), y: sy + 2 * (e0.y + e1.y) },
    { x: sx + 2 * (e0.x + e1.x + e2.x), y: sy + 2 * (e0.y + e1.y + e2.y) },
    { x: sx + 2 * (e1.x + e2.x), y: sy + 2 * (e1.y + e2.y) },
    { x: sx + 2 * e2.x, y: sy + 2 * e2.y },
  ];
}

/**
 * Projects a single tilted 3D domino body into its 2.5D SVG shadow and visible shaded faces.
 */
export function projectDominoBody(body: DominoBody, vp: BoardViewport): ProjectedDomino {
  const { tile, angle, sign } = body;
  const swatch = getDominoSwatch(tile.color);

  const fx = Math.sin(tile.yaw);
  const fz = Math.cos(tile.yaw);
  const rx = fz;
  const rz = -fx;
  const cosA = Math.cos(angle);
  const sinA = Math.sin(angle);
  const halfW = DOMINO_WIDTH / 2;
  const halfT = DOMINO_THICKNESS / 2;
  const pivotF = sign * halfT;

  const corner3D = (r: number, f: number, u: number): Vec3 => {
    const lf = f - pivotF;
    const fRot = pivotF + lf * cosA + sign * u * sinA;
    return {
      x: tile.x + rx * r + fx * fRot,
      y: Math.max(0, -sign * lf * sinA + u * cosA),
      z: tile.z + rz * r + fz * fRot,
    };
  };

  // 8 box corners: bottom [0..3] then top [4..7]
  const corners = [
    corner3D(-halfW, -halfT, 0),
    corner3D(halfW, -halfT, 0),
    corner3D(halfW, halfT, 0),
    corner3D(-halfW, halfT, 0),
    corner3D(-halfW, -halfT, DOMINO_HEIGHT),
    corner3D(halfW, -halfT, DOMINO_HEIGHT),
    corner3D(halfW, halfT, DOMINO_HEIGHT),
    corner3D(-halfW, halfT, DOMINO_HEIGHT),
  ];
  const s = corners.map((c) => projectPoint3D(c, vp));

  const center3D = corner3D(0, 0, DOMINO_HEIGHT * 0.5);
  const shadowOf = (c: Vec3) =>
    projectPoint3D({ x: c.x + c.y * SHADOW_OFFSET_X, y: 0, z: c.z + c.y * SHADOW_OFFSET_Z }, vp);
  const shadowPts = buildShadowPolygon(
    shadowOf(corners[0]),
    shadowOf(corners[1]),
    shadowOf(corners[3]),
    shadowOf(corners[4]),
    shadowOf(center3D),
  );

  // Outward face normals and table-driven projection (sides, broad faces, bottom, top)
  const nFwd: Vec3 = { x: fx * cosA, y: -sign * sinA, z: fz * cosA };
  const nTop: Vec3 = { x: fx * sign * sinA, y: cosA, z: fz * sign * sinA };
  const nRight: Vec3 = { x: rx, y: 0, z: rz };
  const faceDefs: readonly [
    ProjectedFace['kind'],
    Vec3,
    readonly [number, number, number, number],
    string,
    number?,
  ][] = [
    ['side', nRight, [1, 2, 6, 5], swatch.sideFill],
    ['side', neg(nRight), [3, 0, 4, 7], swatch.sideFill],
    ['broad', nFwd, [3, 2, 6, 7], swatch.fill, halfT],
    ['broad', neg(nFwd), [1, 0, 4, 5], swatch.fill, -halfT],
    ['side', neg(nTop), [0, 1, 2, 3], swatch.sideFill],
    ['top', nTop, [4, 5, 6, 7], swatch.topFill],
  ];

  const faces: ProjectedFace[] = [];
  for (const [kind, normal, indices, fill, dividerF] of faceDefs) {
    if (dotCamera(normal) <= 0.001) continue;
    const face: ProjectedFace = {
      kind,
      points: formatPoints(indices.map((i) => s[i])),
      fill,
      stroke: swatch.stroke,
    };
    if (dividerF !== undefined) {
      const pA = projectPoint3D(corner3D(-halfW * 0.65, dividerF, DOMINO_HEIGHT * 0.5), vp);
      const pB = projectPoint3D(corner3D(halfW * 0.65, dividerF, DOMINO_HEIGHT * 0.5), vp);
      face.divider = { x1: pA.x, y1: pA.y, x2: pB.x, y2: pB.y };
    }
    faces.push(face);
  }

  return {
    id: body.id,
    depth: dotCamera(center3D),
    shadowPoints: formatPoints(shadowPts),
    faces,
  };
}

export function projectAllDominoes(
  bodies: readonly DominoBody[],
  vp: BoardViewport,
): ProjectedDomino[] {
  return bodies.map((body) => projectDominoBody(body, vp)).sort((a, b) => a.depth - b.depth);
}

export interface DominoProjectionCache {
  viewport: BoardViewport | null;
  isDark: boolean;
  entries: Map<
    number,
    { tile: DominoBody['tile']; angle: number; sign: 1 | -1; projected: ProjectedDomino }
  >;
}

export const createDominoProjectionCache = (): DominoProjectionCache => ({
  viewport: null,
  isDark: false,
  entries: new Map(),
});

/** Reuses cached projections for tiles whose tile, angle, and fall direction are unchanged. */
export function projectDominoesCached(
  bodies: readonly DominoBody[],
  vp: BoardViewport,
  isDark: boolean,
  cache: DominoProjectionCache,
): ProjectedDomino[] {
  if (cache.viewport !== vp || cache.isDark !== isDark) {
    cache.viewport = vp;
    cache.isDark = isDark;
    cache.entries.clear();
  }
  return bodies
    .map((body) => {
      const hit = cache.entries.get(body.id);
      if (hit && hit.tile === body.tile && hit.angle === body.angle && hit.sign === body.sign) {
        return hit.projected;
      }
      const projected = projectDominoBody(body, vp);
      cache.entries.set(body.id, {
        tile: body.tile,
        angle: body.angle,
        sign: body.sign,
        projected,
      });
      return projected;
    })
    .sort((a, b) => a.depth - b.depth);
}
