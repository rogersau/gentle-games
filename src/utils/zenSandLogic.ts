import type { ZenSandRakeSize } from '../games/settings';

export interface ZenPoint {
  x: number;
  y: number;
}

export interface ZenRakeStroke {
  id: string;
  points: ZenPoint[];
  rakeSize: ZenSandRakeSize;
}

export interface ZenRipple {
  id: string;
  cx: number;
  cy: number;
  radius: number;
}

export type ZenStoneTint = 'oat' | 'moss' | 'sea' | 'clay';

export const ZEN_STONE_TINTS: readonly ZenStoneTint[] = ['oat', 'moss', 'sea', 'clay'];

export interface ZenStone {
  id: string;
  x: number;
  y: number;
  rx: number;
  ry: number;
  rotation: number;
  tint: ZenStoneTint;
  shapeVariant: 0 | 1 | 2;
}

export type ZenPatternKind = 'waves' | 'ripples' | 'spiral';

export const ZEN_PATTERNS: readonly ZenPatternKind[] = ['waves', 'ripples', 'spiral'];

export interface ZenGardenState {
  strokes: ZenRakeStroke[];
  ripples: ZenRipple[];
  stones: ZenStone[];
}

export const MAX_ZEN_STONES = 16;
export const MAX_ZEN_STROKES = 45;
export const MAX_ZEN_RIPPLES = 18;
export const TRAY_PADDING = 22;

export const RAKE_TINE_OFFSETS: Record<ZenSandRakeSize, readonly number[]> = {
  single: [0],
  medium: [-11, 0, 11],
  wide: [-20, -10, 0, 10, 20],
};

const STONE_SIZES: readonly (readonly [number, number])[] = [
  [24, 18],
  [20, 15],
  [27, 20],
  [18, 14],
];

const STONE_ROTATIONS: readonly number[] = [-12, 8, -5, 14, -9, 4];

let nextItemId = 1;
const makeId = (prefix: string): string => `${prefix}-${nextItemId++}`;

export const clampToTray = (
  point: ZenPoint,
  width: number,
  height: number,
  padding = TRAY_PADDING,
): ZenPoint => {
  const safePadX = Math.min(padding, Math.max(4, width * 0.15));
  const safePadY = Math.min(padding, Math.max(4, height * 0.15));
  return {
    x: Math.max(safePadX, Math.min(width - safePadX, point.x)),
    y: Math.max(safePadY, Math.min(height - safePadY, point.y)),
  };
};

export const distanceBetween = (a: ZenPoint, b: ZenPoint): number =>
  Math.hypot(a.x - b.x, a.y - b.y);

export const appendPointIfFarEnough = (
  points: readonly ZenPoint[],
  next: ZenPoint,
  minDistance = 6,
): ZenPoint[] => {
  if (points.length === 0) return [next];
  const last = points[points.length - 1];
  if (distanceBetween(last, next) < minDistance) return [...points];
  return [...points, next];
};

const fmt = (n: number) => n.toFixed(1);

const pointsToSmoothPath = (points: readonly ZenPoint[]): string => {
  if (points.length < 2) return '';
  if (points.length === 2) {
    return `M ${fmt(points[0].x)} ${fmt(points[0].y)} L ${fmt(points[1].x)} ${fmt(points[1].y)}`;
  }
  const parts: string[] = [`M ${fmt(points[0].x)} ${fmt(points[0].y)}`];
  for (let i = 1; i < points.length - 1; i += 1) {
    const midX = (points[i].x + points[i + 1].x) / 2;
    const midY = (points[i].y + points[i + 1].y) / 2;
    parts.push(`Q ${fmt(points[i].x)} ${fmt(points[i].y)} ${fmt(midX)} ${fmt(midY)}`);
  }
  const last = points[points.length - 1];
  parts.push(`L ${fmt(last.x)} ${fmt(last.y)}`);
  return parts.join(' ');
};

/**
 * Generates smooth parallel SVG path strings for each tine of a Zen rake stroke.
 */
export const buildParallelStrokePaths = (
  points: readonly ZenPoint[],
  offsets: readonly number[],
): string[] => {
  if (points.length < 2) return [];
  const normals: ZenPoint[] = points.map((_pt, i) => {
    const prev = points[Math.max(0, i - 1)];
    const next = points[Math.min(points.length - 1, i + 1)];
    const dx = next.x - prev.x;
    const dy = next.y - prev.y;
    const len = Math.hypot(dx, dy);
    if (len < 0.001) return { x: 0, y: 1 };
    return { x: -dy / len, y: dx / len };
  });

  return offsets.map((offset) => {
    if (offset === 0) return pointsToSmoothPath(points);
    const shifted = points.map((pt, i) => ({
      x: pt.x + normals[i].x * offset,
      y: pt.y + normals[i].y * offset,
    }));
    return pointsToSmoothPath(shifted);
  });
};

export const createRakeStroke = (
  points: readonly ZenPoint[],
  rakeSize: ZenSandRakeSize,
): ZenRakeStroke => ({
  id: makeId('stroke'),
  points: [...points],
  rakeSize,
});

export const createZenRipple = (
  x: number,
  y: number,
  width: number,
  height: number,
  radius = 30,
): ZenRipple => {
  const clamped = clampToTray({ x, y }, width, height, Math.max(TRAY_PADDING, radius * 0.6));
  return {
    id: makeId('ripple'),
    cx: clamped.x,
    cy: clamped.y,
    radius,
  };
};

export const createZenStone = (
  x: number,
  y: number,
  tint: ZenStoneTint,
  existingCount: number,
  width: number,
  height: number,
): ZenStone => {
  const [rx, ry] = STONE_SIZES[existingCount % STONE_SIZES.length];
  const rotation = STONE_ROTATIONS[existingCount % STONE_ROTATIONS.length];
  const shapeVariant = (existingCount % 3) as 0 | 1 | 2;
  const clamped = clampToTray({ x, y }, width, height, Math.max(TRAY_PADDING, rx + 8));
  return {
    id: makeId('stone'),
    x: clamped.x,
    y: clamped.y,
    rx,
    ry,
    rotation,
    tint,
    shapeVariant,
  };
};

/**
 * Finds a calm open position for one-tap accessible stone placement.
 */
export const findOpenStonePosition = (
  stones: readonly ZenStone[],
  width: number,
  height: number,
): ZenPoint => {
  const candidates: ZenPoint[] = [
    { x: width * 0.5, y: height * 0.5 },
    { x: width * 0.34, y: height * 0.44 },
    { x: width * 0.66, y: height * 0.56 },
    { x: width * 0.42, y: height * 0.68 },
    { x: width * 0.58, y: height * 0.32 },
    { x: width * 0.28, y: height * 0.62 },
    { x: width * 0.72, y: height * 0.38 },
  ];
  for (const pt of candidates) {
    const tooClose = stones.some((s) => distanceBetween(s, pt) < s.rx + 28);
    if (!tooClose) return clampToTray(pt, width, height, 34);
  }
  const angle = stones.length * 1.15;
  const radius = Math.min(width, height) * 0.28;
  return clampToTray(
    { x: width * 0.5 + Math.cos(angle) * radius, y: height * 0.5 + Math.sin(angle) * radius },
    width,
    height,
    34,
  );
};

export const findStoneAtPoint = (
  stones: readonly ZenStone[],
  x: number,
  y: number,
  slop = 12,
): ZenStone | undefined => {
  for (let i = stones.length - 1; i >= 0; i -= 1) {
    const s = stones[i];
    const dx = x - s.x;
    const dy = y - s.y;
    const rx = s.rx + slop;
    const ry = s.ry + slop;
    if ((dx * dx) / (rx * rx) + (dy * dy) / (ry * ry) <= 1) {
      return s;
    }
  }
  return undefined;
};

export const moveZenStone = (
  stones: readonly ZenStone[],
  stoneId: string,
  x: number,
  y: number,
  width: number,
  height: number,
): ZenStone[] =>
  stones.map((stone) => {
    if (stone.id !== stoneId) return stone;
    const clamped = clampToTray({ x, y }, width, height, Math.max(TRAY_PADDING, stone.rx + 6));
    return { ...stone, x: clamped.x, y: clamped.y };
  });

export const removeZenStone = (stones: readonly ZenStone[], stoneId: string): ZenStone[] =>
  stones.filter((stone) => stone.id !== stoneId);

/**
 * Generates an organic, slightly uneven river-stone SVG path centered at (0, 0).
 */
export const createOrganicPebblePath = (rx: number, ry: number, variant: 0 | 1 | 2): string => {
  if (variant === 1) {
    return [
      `M ${fmt(-rx)} ${fmt(ry * 0.08)}`,
      `C ${fmt(-rx * 0.96)} ${fmt(-ry * 0.88)}, ${fmt(-rx * 0.12)} ${fmt(-ry * 1.04)}, ${fmt(rx * 0.45)} ${fmt(-ry * 0.82)}`,
      `C ${fmt(rx * 1.04)} ${fmt(-ry * 0.58)}, ${fmt(rx * 1.06)} ${fmt(ry * 0.42)}, ${fmt(rx * 0.52)} ${fmt(ry * 0.86)}`,
      `C ${fmt(0)} ${fmt(ry * 1.06)}, ${fmt(-rx * 0.98)} ${fmt(ry * 0.78)}, ${fmt(-rx)} ${fmt(ry * 0.08)} Z`,
    ].join(' ');
  }
  if (variant === 2) {
    return [
      `M ${fmt(-rx * 0.96)} ${fmt(-ry * 0.1)}`,
      `C ${fmt(-rx * 0.86)} ${fmt(-ry * 0.96)}, ${fmt(rx * 0.25)} ${fmt(-ry * 1.02)}, ${fmt(rx * 0.82)} ${fmt(-ry * 0.52)}`,
      `C ${fmt(rx * 1.08)} ${fmt(-ry * 0.1)}, ${fmt(rx * 0.92)} ${fmt(ry * 0.86)}, ${fmt(rx * 0.16)} ${fmt(ry * 0.98)}`,
      `C ${fmt(-rx * 0.56)} ${fmt(ry * 1.04)}, ${fmt(-rx * 1.04)} ${fmt(ry * 0.52)}, ${fmt(-rx * 0.96)} ${fmt(-ry * 0.1)} Z`,
    ].join(' ');
  }
  return [
    `M ${fmt(-rx)} ${fmt(0)}`,
    `C ${fmt(-rx)} ${fmt(-ry * 0.82)}, ${fmt(-rx * 0.36)} ${fmt(-ry)}, ${fmt(rx * 0.18)} ${fmt(-ry * 0.96)}`,
    `C ${fmt(rx * 0.84)} ${fmt(-ry * 0.9)}, ${fmt(rx * 1.04)} ${fmt(-ry * 0.26)}, ${fmt(rx * 0.94)} ${fmt(ry * 0.34)}`,
    `C ${fmt(rx * 0.82)} ${fmt(ry * 0.96)}, ${fmt(-rx * 0.28)} ${fmt(ry * 1.04)}, ${fmt(-rx * 0.78)} ${fmt(ry * 0.68)}`,
    `C ${fmt(-rx * 0.98)} ${fmt(ry * 0.44)}, ${fmt(-rx)} ${fmt(ry * 0.22)}, ${fmt(-rx)} ${fmt(0)} Z`,
  ].join(' ');
};

export const createPresetPattern = (
  kind: ZenPatternKind,
  width: number,
  height: number,
): Pick<ZenGardenState, 'strokes' | 'ripples'> => {
  const safeW = Math.max(120, width);
  const safeH = Math.max(120, height);
  const padX = Math.max(24, safeW * 0.08);
  const usableW = safeW - padX * 2;

  if (kind === 'waves') {
    const strokes: ZenRakeStroke[] = [0.24, 0.5, 0.76].map((yFrac, rowIndex) => {
      const baseY = safeH * yFrac;
      const amp = Math.min(18, safeH * 0.06);
      const pts: ZenPoint[] = [];
      const steps = 18;
      for (let i = 0; i <= steps; i += 1) {
        const t = i / steps;
        pts.push({
          x: padX + t * usableW,
          y: baseY + Math.sin(t * Math.PI * 2 + rowIndex * 0.5) * amp,
        });
      }
      return createRakeStroke(pts, 'medium');
    });
    return { strokes, ripples: [] };
  }

  if (kind === 'ripples') {
    const minDim = Math.min(safeW, safeH);
    const ripples: ZenRipple[] = [
      { id: makeId('ripple'), cx: safeW * 0.36, cy: safeH * 0.46, radius: minDim * 0.16 },
      { id: makeId('ripple'), cx: safeW * 0.36, cy: safeH * 0.46, radius: minDim * 0.28 },
      { id: makeId('ripple'), cx: safeW * 0.66, cy: safeH * 0.56, radius: minDim * 0.15 },
      { id: makeId('ripple'), cx: safeW * 0.66, cy: safeH * 0.56, radius: minDim * 0.25 },
    ];
    return { strokes: [], ripples };
  }

  // Calm spiral
  const cx = safeW * 0.5;
  const cy = safeH * 0.5;
  const maxR = Math.min(safeW, safeH) * 0.38;
  const pts: ZenPoint[] = [];
  const totalSteps = 52;
  for (let i = 0; i <= totalSteps; i += 1) {
    const t = i / totalSteps;
    const angle = t * Math.PI * 4.5;
    const r = 10 + t * maxR;
    pts.push({ x: cx + Math.cos(angle) * r, y: cy + Math.sin(angle) * r });
  }
  return { strokes: [createRakeStroke(pts, 'medium')], ripples: [] };
};

export const createStarterZenGarden = (width: number, height: number): ZenGardenState => {
  const safeW = Math.max(120, width);
  const safeH = Math.max(120, height);
  const pattern = createPresetPattern('waves', safeW, safeH);
  const stones: ZenStone[] = [
    createZenStone(safeW * 0.36, safeH * 0.46, 'oat', 0, safeW, safeH),
    createZenStone(safeW * 0.62, safeH * 0.55, 'moss', 1, safeW, safeH),
  ];
  return {
    strokes: pattern.strokes.slice(0, 2),
    ripples: [],
    stones,
  };
};
