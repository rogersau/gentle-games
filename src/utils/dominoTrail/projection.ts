import {
  DOMINO_HEIGHT,
  DOMINO_THICKNESS,
  DOMINO_WIDTH,
  getDominoSwatch,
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
export const PROJECTION_LIFT_Y = 0.72;
const SHADOW_OFFSET_X = 0.24;
const SHADOW_OFFSET_Z = 0.22;
const WORLD_SHORT_SPAN = 9.4;

export interface BoardViewport {
  width: number;
  height: number;
  originX: number;
  originY: number;
  scale: number;
  bounds: TrackBounds;
}

export interface ScreenPoint {
  x: number;
  y: number;
}

export interface Vec3 {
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

/**
 * Computes the 2D convex hull of a small set of screen points (Monotone Chain)
 * so ground shadows remain clean regardless of yaw or tilt angle.
 */
function convexHull(points: readonly ScreenPoint[]): ScreenPoint[] {
  if (points.length <= 3) return [...points];
  const sorted = [...points].sort((a, b) => (a.x === b.x ? a.y - b.y : a.x - b.x));
  const cross = (o: ScreenPoint, a: ScreenPoint, b: ScreenPoint) =>
    (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);

  const lower: ScreenPoint[] = [];
  for (const p of sorted) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) {
      lower.pop();
    }
    lower.push(p);
  }
  const upper: ScreenPoint[] = [];
  for (let i = sorted.length - 1; i >= 0; i--) {
    const p = sorted[i];
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) {
      upper.pop();
    }
    upper.push(p);
  }
  lower.pop();
  upper.pop();
  return [...lower, ...upper];
}

/**
 * Projects a single tilted 3D domino body into its 2.5D SVG shadow and visible shaded faces.
 */
export function projectDominoBody(body: DominoBody, vp: BoardViewport): ProjectedDomino {
  const { tile, angle, sign } = body;
  const swatch = getDominoSwatch(tile.color);

  const sinYaw = Math.sin(tile.yaw);
  const cosYaw = Math.cos(tile.yaw);
  const fx = sinYaw;
  const fz = cosYaw;
  const rx = cosYaw;
  const rz = -sinYaw;

  const cosA = Math.cos(angle);
  const sinA = Math.sin(angle);
  const halfW = DOMINO_WIDTH / 2;
  const halfT = DOMINO_THICKNESS / 2;
  const pivotF = sign * halfT;

  const corner3D = (r: number, f: number, u: number): Vec3 => {
    const lf = f - pivotF;
    const fRot = pivotF + lf * cosA + sign * u * sinA;
    const uRot = -sign * lf * sinA + u * cosA;
    return {
      x: tile.x + rx * r + fx * fRot,
      y: Math.max(0, uRot),
      z: tile.z + rz * r + fz * fRot,
    };
  };

  // 8 box corners in 3D world space
  const b00 = corner3D(-halfW, -halfT, 0);
  const b10 = corner3D(halfW, -halfT, 0);
  const b11 = corner3D(halfW, halfT, 0);
  const b01 = corner3D(-halfW, halfT, 0);

  const t00 = corner3D(-halfW, -halfT, DOMINO_HEIGHT);
  const t10 = corner3D(halfW, -halfT, DOMINO_HEIGHT);
  const t11 = corner3D(halfW, halfT, DOMINO_HEIGHT);
  const t01 = corner3D(-halfW, halfT, DOMINO_HEIGHT);

  const all3D = [b00, b10, b11, b01, t00, t10, t11, t01];

  // Screen projection of all 8 corners
  const sB00 = projectPoint3D(b00, vp);
  const sB10 = projectPoint3D(b10, vp);
  const sB11 = projectPoint3D(b11, vp);
  const sB01 = projectPoint3D(b01, vp);
  const sT00 = projectPoint3D(t00, vp);
  const sT10 = projectPoint3D(t10, vp);
  const sT11 = projectPoint3D(t11, vp);
  const sT01 = projectPoint3D(t01, vp);

  // Soft cast shadow on tabletop plane (y = 0)
  const shadowScreenPts = all3D.map((c) =>
    projectPoint3D(
      {
        x: c.x + c.y * SHADOW_OFFSET_X,
        y: 0,
        z: c.z + c.y * SHADOW_OFFSET_Z,
      },
      vp,
    ),
  );
  const shadowHull = convexHull(shadowScreenPts);

  // Rotated local axes (outward normals for the 6 box faces)
  // Forward normal (+F rotated by angle)
  const nFwd: Vec3 = {
    x: fx * cosA,
    y: -sign * sinA,
    z: fz * cosA,
  };
  const nBack: Vec3 = { x: -nFwd.x, y: -nFwd.y, z: -nFwd.z };
  // Up normal (+U rotated by angle)
  const nTop: Vec3 = {
    x: fx * sign * sinA,
    y: cosA,
    z: fz * sign * sinA,
  };
  const nBottom: Vec3 = { x: -nTop.x, y: -nTop.y, z: -nTop.z };
  // Right / Left normals (unchanged by pitch rotation)
  const nRight: Vec3 = { x: rx, y: 0, z: rz };
  const nLeft: Vec3 = { x: -rx, y: 0, z: -rz };

  const faces: ProjectedFace[] = [];

  const pushBroadFace = (normal: Vec3, quad: readonly ScreenPoint[], midA: Vec3, midB: Vec3) => {
    if (dotCamera(normal) <= 0.001) return;
    const pA = projectPoint3D(midA, vp);
    const pB = projectPoint3D(midB, vp);
    faces.push({
      kind: 'broad',
      points: formatPoints(quad),
      fill: swatch.fill,
      stroke: swatch.stroke,
      divider: { x1: pA.x, y1: pA.y, x2: pB.x, y2: pB.y },
    });
  };

  // Draw side faces first, then broad face, then top cap for clean stroke joins
  if (dotCamera(nRight) > 0.001) {
    faces.push({
      kind: 'side',
      points: formatPoints([sB10, sB11, sT11, sT10]),
      fill: swatch.sideFill,
      stroke: swatch.stroke,
    });
  }
  if (dotCamera(nLeft) > 0.001) {
    faces.push({
      kind: 'side',
      points: formatPoints([sB01, sB00, sT00, sT01]),
      fill: swatch.sideFill,
      stroke: swatch.stroke,
    });
  }

  pushBroadFace(
    nFwd,
    [sB01, sB11, sT11, sT01],
    corner3D(-halfW * 0.65, halfT, DOMINO_HEIGHT * 0.5),
    corner3D(halfW * 0.65, halfT, DOMINO_HEIGHT * 0.5),
  );
  pushBroadFace(
    nBack,
    [sB10, sB00, sT00, sT10],
    corner3D(-halfW * 0.65, -halfT, DOMINO_HEIGHT * 0.5),
    corner3D(halfW * 0.65, -halfT, DOMINO_HEIGHT * 0.5),
  );

  if (dotCamera(nBottom) > 0.001) {
    faces.push({
      kind: 'side',
      points: formatPoints([sB00, sB10, sB11, sB01]),
      fill: swatch.sideFill,
      stroke: swatch.stroke,
    });
  }
  if (dotCamera(nTop) > 0.001) {
    faces.push({
      kind: 'top',
      points: formatPoints([sT00, sT10, sT11, sT01]),
      fill: swatch.topFill,
      stroke: swatch.stroke,
    });
  }

  // Exact back-to-front painter's depth along the camera viewing ray
  const center3D = corner3D(0, 0, DOMINO_HEIGHT * 0.5);
  const depth = dotCamera(center3D);

  return {
    id: body.id,
    depth,
    shadowPoints: formatPoints(shadowHull),
    faces,
  };
}

export function projectAllDominoes(
  bodies: readonly DominoBody[],
  vp: BoardViewport,
): ProjectedDomino[] {
  return bodies.map((body) => projectDominoBody(body, vp)).sort((a, b) => a.depth - b.depth);
}
