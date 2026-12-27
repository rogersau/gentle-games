import type { StarDotsLabelMode } from '../games/settings';
import type { TranslationKey } from '../i18n/types';

export type StarDotsPlayMode = StarDotsLabelMode | 'free';

export type ConstellationId =
  | 'moon'
  | 'sailboat'
  | 'house'
  | 'whale'
  | 'butterfly'
  | 'snail'
  | 'turtle'
  | 'star';

export interface NormalizedPoint {
  readonly x: number;
  readonly y: number;
}

export interface SkyPoint {
  readonly x: number;
  readonly y: number;
}

export interface ConstellationDefinition {
  readonly id: ConstellationId;
  readonly nameKey: TranslationKey;
  readonly stars: readonly NormalizedPoint[];
  readonly closeLoop: boolean;
  /** Soft storybook silhouette path in 120×100 virtual constellation space. */
  readonly silhouettePath: string;
  /** Optional delicate inner detail path in 120×100 virtual constellation space. */
  readonly detailPath?: string;
}

export interface ConstellationFrame {
  readonly offsetX: number;
  readonly offsetY: number;
  readonly width: number;
  readonly height: number;
  readonly scale: number;
}

export interface StarSegment {
  readonly from: SkyPoint;
  readonly to: SkyPoint;
}

export interface StarTapResult {
  readonly accepted: boolean;
  readonly nextConnectedCount: number;
  readonly completed: boolean;
  readonly expectedIndex: number;
}

export interface FreeStar {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly size: number;
}

export interface BackgroundSpeck {
  readonly x: number;
  readonly y: number;
  readonly r: number;
  readonly opacity: number;
}

export const CONSTELLATION_VIEW_WIDTH = 120;
export const CONSTELLATION_VIEW_HEIGHT = 100;
export const MAX_FREE_STARS = 24;

/** Calm evening A minor pentatonic frequencies rising gently across two octaves. */
export const STAR_DOTS_CHIME_FREQUENCIES: readonly number[] = [
  220.0, 261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25, 783.99,
];

const pt = (svgX: number, svgY: number): NormalizedPoint => ({
  x: Number((svgX / CONSTELLATION_VIEW_WIDTH).toFixed(4)),
  y: Number((svgY / CONSTELLATION_VIEW_HEIGHT).toFixed(4)),
});

/**
 * Eight hand-crafted, calm evening constellations in 120×100 virtual space.
 * Every star pair stays comfortably spaced (>= 20 virtual units) so 48px+
 * touch targets never crowd on compact screens.
 */
export const CONSTELLATIONS: readonly ConstellationDefinition[] = [
  {
    id: 'moon',
    nameKey: 'games.starDots.constellations.moon',
    stars: [pt(76, 16), pt(44, 22), pt(26, 48), pt(42, 76), pt(78, 84), pt(58, 62), pt(58, 38)],
    closeLoop: true,
    silhouettePath:
      'M 76 16 C 48 14 25 29 26 48 C 27 70 48 86 78 84 C 62 76 56 66 58 62 C 56 53 56 45 58 38 C 60 28 65 21 76 16 Z',
    detailPath:
      'M 40 44 A 4 4 0 1 0 40 52 A 4 4 0 1 0 40 44 M 46 62 A 2.5 2.5 0 1 0 46 67 A 2.5 2.5 0 1 0 46 62',
  },
  {
    id: 'sailboat',
    nameKey: 'games.starDots.constellations.sailboat',
    stars: [
      pt(18, 66),
      pt(36, 86),
      pt(84, 86),
      pt(102, 66),
      pt(62, 64),
      pt(94, 46),
      pt(60, 16),
      pt(32, 46),
    ],
    closeLoop: true,
    silhouettePath: 'M 18 66 L 36 86 L 84 86 L 102 66 L 62 64 L 94 46 L 60 16 L 32 46 Z',
    detailPath: 'M 61 18 L 61 65 M 20 93 Q 40 89 60 93 T 100 93',
  },
  {
    id: 'house',
    nameKey: 'games.starDots.constellations.house',
    stars: [pt(28, 84), pt(28, 48), pt(60, 18), pt(82, 28), pt(92, 48), pt(92, 84), pt(60, 84)],
    closeLoop: true,
    silhouettePath: 'M 28 84 L 28 48 L 60 18 L 76 33 L 76 24 L 84 24 L 84 40 L 92 48 L 92 84 Z',
    detailPath: 'M 52 84 L 52 66 Q 60 60 68 66 L 68 84 M 38 56 L 46 56 L 46 64 L 38 64 Z',
  },
  {
    id: 'whale',
    nameKey: 'games.starDots.constellations.whale',
    stars: [
      pt(18, 56),
      pt(28, 30),
      pt(56, 22),
      pt(82, 38),
      pt(104, 24),
      pt(102, 54),
      pt(74, 68),
      pt(40, 72),
    ],
    closeLoop: true,
    silhouettePath:
      'M 18 56 C 16 42 20 34 28 30 C 37 24 46 21 56 22 C 68 23 76 30 82 38 C 90 36 96 29 104 24 C 102 35 100 44 102 54 C 92 50 86 52 80 58 C 78 63 76 66 74 68 C 63 73 52 74 40 72 C 26 70 20 64 18 56 Z',
    detailPath: 'M 33 22 Q 29 12 22 14 M 35 22 Q 39 11 45 14 M 44 54 Q 54 62 66 56',
  },
  {
    id: 'butterfly',
    nameKey: 'games.starDots.constellations.butterfly',
    stars: [
      pt(60, 32),
      pt(34, 18),
      pt(18, 44),
      pt(36, 76),
      pt(60, 68),
      pt(84, 76),
      pt(102, 44),
      pt(86, 18),
    ],
    closeLoop: true,
    silhouettePath:
      'M 60 32 C 50 18 39 15 34 18 C 20 24 14 34 18 44 C 22 55 24 72 36 76 C 46 79 54 74 60 68 C 66 74 74 79 84 76 C 96 72 98 55 102 44 C 106 34 100 24 86 18 C 81 15 70 18 60 32 Z',
    detailPath: 'M 60 28 L 60 72 M 58 29 Q 52 16 47 14 M 62 29 Q 68 16 73 14',
  },
  {
    id: 'snail',
    nameKey: 'games.starDots.constellations.snail',
    stars: [
      pt(56, 46),
      pt(74, 34),
      pt(52, 18),
      pt(26, 36),
      pt(32, 68),
      pt(66, 78),
      pt(96, 72),
      pt(100, 46),
    ],
    closeLoop: false,
    silhouettePath:
      'M 32 68 C 20 56 18 38 28 26 C 38 14 60 14 72 26 C 82 36 80 54 68 64 C 78 66 88 64 96 54 C 102 48 106 54 102 64 C 99 72 92 76 76 78 C 56 80 38 76 32 68 Z',
    detailPath:
      'M 56 46 C 64 46 66 36 58 31 C 48 26 38 35 42 48 C 46 58 60 60 68 54 M 96 48 L 102 36 M 91 49 L 94 37',
  },
  {
    id: 'turtle',
    nameKey: 'games.starDots.constellations.turtle',
    stars: [
      pt(20, 56),
      pt(34, 32),
      pt(60, 22),
      pt(84, 34),
      pt(104, 48),
      pt(86, 68),
      pt(60, 74),
      pt(36, 76),
    ],
    closeLoop: true,
    silhouettePath:
      'M 20 56 C 24 44 28 36 34 32 C 44 24 52 22 60 22 C 72 22 79 28 84 34 C 92 38 100 41 104 48 C 105 55 96 60 88 60 C 89 65 88 68 86 68 C 78 72 68 74 60 74 C 50 75 42 78 36 76 C 30 72 24 64 20 56 Z',
    detailPath: 'M 44 48 L 54 38 L 68 38 L 76 48 L 68 58 L 54 58 Z M 34 56 L 84 56',
  },
  {
    id: 'star',
    nameKey: 'games.starDots.constellations.star',
    stars: [
      pt(60, 14),
      pt(71, 37),
      pt(96, 40),
      pt(78, 58),
      pt(82, 83),
      pt(60, 71),
      pt(38, 83),
      pt(42, 58),
      pt(24, 40),
      pt(49, 37),
    ],
    closeLoop: true,
    silhouettePath:
      'M 60 14 L 71 37 L 96 40 L 78 58 L 82 83 L 60 71 L 38 83 L 42 58 L 24 40 L 49 37 Z',
    detailPath: 'M 60 38 L 64 48 L 74 52 L 64 56 L 60 66 L 56 56 L 46 52 L 56 48 Z',
  },
];

/** Deterministic, calm background star specks for the twilight canvas. */
export const BACKGROUND_SPECKS: readonly BackgroundSpeck[] = [
  { x: 0.08, y: 0.14, r: 1.4, opacity: 0.7 },
  { x: 0.16, y: 0.09, r: 1.1, opacity: 0.5 },
  { x: 0.27, y: 0.12, r: 1.3, opacity: 0.6 },
  { x: 0.42, y: 0.08, r: 1.0, opacity: 0.5 },
  { x: 0.67, y: 0.09, r: 1.4, opacity: 0.65 },
  { x: 0.84, y: 0.13, r: 1.2, opacity: 0.55 },
  { x: 0.93, y: 0.21, r: 1.5, opacity: 0.7 },
  { x: 0.06, y: 0.38, r: 1.1, opacity: 0.45 },
  { x: 0.12, y: 0.62, r: 1.3, opacity: 0.55 },
  { x: 0.09, y: 0.84, r: 1.5, opacity: 0.65 },
  { x: 0.21, y: 0.91, r: 1.1, opacity: 0.5 },
  { x: 0.37, y: 0.92, r: 1.2, opacity: 0.45 },
  { x: 0.56, y: 0.93, r: 1.0, opacity: 0.5 },
  { x: 0.75, y: 0.91, r: 1.4, opacity: 0.6 },
  { x: 0.89, y: 0.85, r: 1.2, opacity: 0.65 },
  { x: 0.94, y: 0.64, r: 1.3, opacity: 0.55 },
  { x: 0.91, y: 0.41, r: 1.1, opacity: 0.5 },
  { x: 0.19, y: 0.28, r: 1.0, opacity: 0.4 },
  { x: 0.82, y: 0.29, r: 1.0, opacity: 0.4 },
  { x: 0.49, y: 0.51, r: 1.0, opacity: 0.35 },
];

export const getConstellationById = (id: ConstellationId): ConstellationDefinition =>
  CONSTELLATIONS.find((item) => item.id === id) ?? CONSTELLATIONS[0];

export const getNextConstellationIndex = (currentIndex: number): number => {
  if (!Number.isFinite(currentIndex) || currentIndex < 0) return 0;
  return (Math.floor(currentIndex) + 1) % CONSTELLATIONS.length;
};

/**
 * Computes a uniform, centered 120×100 constellation frame inside the sky canvas
 * so constellations keep their true proportions on every phone, tablet, or browser.
 */
export const computeConstellationFrame = (
  boardWidth: number,
  boardHeight: number,
): ConstellationFrame => {
  const safeW = Math.max(1, boardWidth);
  const safeH = Math.max(1, boardHeight);
  const margin = Math.min(8, safeW * 0.04, safeH * 0.04);
  const innerW = Math.max(1, safeW - margin * 2);
  const innerH = Math.max(1, safeH - margin * 2);
  const scale = Math.min(innerW / CONSTELLATION_VIEW_WIDTH, innerH / CONSTELLATION_VIEW_HEIGHT);
  const width = CONSTELLATION_VIEW_WIDTH * scale;
  const height = CONSTELLATION_VIEW_HEIGHT * scale;
  return {
    offsetX: (safeW - width) / 2,
    offsetY: (safeH - height) / 2,
    width,
    height,
    scale,
  };
};

export const projectConstellationStars = (
  constellation: ConstellationDefinition,
  boardWidth: number,
  boardHeight: number,
): SkyPoint[] => {
  const frame = computeConstellationFrame(boardWidth, boardHeight);
  return constellation.stars.map((star) => ({
    x: frame.offsetX + star.x * frame.width,
    y: frame.offsetY + star.y * frame.height,
  }));
};

export const getConnectedSegments = (
  points: readonly SkyPoint[],
  connectedCount: number,
  closeLoop: boolean,
): StarSegment[] => {
  const limit = Math.min(connectedCount, points.length);
  if (limit <= 1) return [];
  const segments: StarSegment[] = [];
  for (let i = 0; i < limit - 1; i += 1) {
    segments.push({ from: points[i], to: points[i + 1] });
  }
  if (closeLoop && limit >= points.length && points.length >= 3) {
    segments.push({ from: points[points.length - 1], to: points[0] });
  }
  return segments;
};

export const getConstellationProgress = (connectedCount: number, totalStars: number): number => {
  if (totalStars <= 0) return 0;
  return Math.max(0, Math.min(1, connectedCount / totalStars));
};

export const isConstellationComplete = (connectedCount: number, totalStars: number): boolean =>
  totalStars > 0 && connectedCount >= totalStars;

export const evaluateStarTap = (
  tappedIndex: number,
  connectedCount: number,
  totalStars: number,
): StarTapResult => {
  if (isConstellationComplete(connectedCount, totalStars)) {
    return {
      accepted: false,
      nextConnectedCount: connectedCount,
      completed: true,
      expectedIndex: totalStars,
    };
  }
  if (tappedIndex === connectedCount) {
    const nextConnectedCount = connectedCount + 1;
    return {
      accepted: true,
      nextConnectedCount,
      completed: isConstellationComplete(nextConnectedCount, totalStars),
      expectedIndex: nextConnectedCount,
    };
  }
  return {
    accepted: false,
    nextConnectedCount: connectedCount,
    completed: false,
    expectedIndex: connectedCount,
  };
};

export const stepBackStar = (connectedCount: number): number => Math.max(0, connectedCount - 1);

export const getStarChimeNote = (starIndex: number): { barIndex: number; frequency: number } => {
  const safe = Number.isFinite(starIndex) && starIndex >= 0 ? Math.floor(starIndex) : 0;
  return {
    barIndex: safe % 6,
    frequency: STAR_DOTS_CHIME_FREQUENCIES[safe % STAR_DOTS_CHIME_FREQUENCIES.length],
  };
};

export const clampToSky = (
  point: SkyPoint,
  width: number,
  height: number,
  padding = 24,
): SkyPoint => {
  const padX = Math.min(padding, Math.max(0, width / 2));
  const padY = Math.min(padding, Math.max(0, height / 2));
  return {
    x: Math.max(padX, Math.min(Math.max(padX, width - padX), point.x)),
    y: Math.max(padY, Math.min(Math.max(padY, height - padY), point.y)),
  };
};

export const createFreeStar = (
  x: number,
  y: number,
  index: number,
  width: number,
  height: number,
): FreeStar => {
  const clamped = clampToSky({ x, y }, width, height, 24);
  const size = index % 3 === 0 ? 11 : index % 3 === 1 ? 9 : 10;
  return {
    id: `free-star-${index}-${Math.round(clamped.x)}-${Math.round(clamped.y)}`,
    x: clamped.x,
    y: clamped.y,
    size,
  };
};

/**
 * Picks a calm, well-spaced open spot in the sky for accessible "Add star" placement.
 */
export const findOpenStarPosition = (
  existing: readonly FreeStar[],
  width: number,
  height: number,
): SkyPoint => {
  const candidates: SkyPoint[] = [
    { x: width * 0.28, y: height * 0.34 },
    { x: width * 0.52, y: height * 0.24 },
    { x: width * 0.74, y: height * 0.38 },
    { x: width * 0.64, y: height * 0.68 },
    { x: width * 0.36, y: height * 0.72 },
    { x: width * 0.18, y: height * 0.54 },
    { x: width * 0.48, y: height * 0.5 },
    { x: width * 0.82, y: height * 0.62 },
    { x: width * 0.34, y: height * 0.2 },
    { x: width * 0.68, y: height * 0.22 },
    { x: width * 0.22, y: height * 0.78 },
    { x: width * 0.78, y: height * 0.8 },
  ];

  let best = clampToSky(candidates[0], width, height, 24);
  let bestScore = -1;

  for (const raw of candidates) {
    const candidate = clampToSky(raw, width, height, 24);
    let minDistance = Number.POSITIVE_INFINITY;
    for (const star of existing) {
      const distance = Math.hypot(candidate.x - star.x, candidate.y - star.y);
      if (distance < minDistance) minDistance = distance;
    }
    if (minDistance > bestScore) {
      bestScore = minDistance;
      best = candidate;
    }
  }

  return best;
};

/** Builds a gentle matte 4-point storybook star path centered at (cx, cy). */
export const createFourPointStarPath = (
  cx: number,
  cy: number,
  outerR: number,
  innerR: number,
): string => {
  const top = `${cx.toFixed(1)} ${(cy - outerR).toFixed(1)}`;
  const tr = `${(cx + innerR).toFixed(1)} ${(cy - innerR).toFixed(1)}`;
  const right = `${(cx + outerR).toFixed(1)} ${cy.toFixed(1)}`;
  const br = `${(cx + innerR).toFixed(1)} ${(cy + innerR).toFixed(1)}`;
  const bottom = `${cx.toFixed(1)} ${(cy + outerR).toFixed(1)}`;
  const bl = `${(cx - innerR).toFixed(1)} ${(cy + innerR).toFixed(1)}`;
  const left = `${(cx - outerR).toFixed(1)} ${cy.toFixed(1)}`;
  const tl = `${(cx - innerR).toFixed(1)} ${(cy - innerR).toFixed(1)}`;
  return `M ${top} L ${tr} L ${right} L ${br} L ${bottom} L ${bl} L ${left} L ${tl} Z`;
};

/** Returns the smallest distance (px) between any two stars in a projected constellation. */
export const minimumPairwiseStarDistance = (
  constellation: ConstellationDefinition,
  boardWidth: number,
  boardHeight: number,
): number => {
  const projected = projectConstellationStars(constellation, boardWidth, boardHeight);
  if (projected.length < 2) return Number.POSITIVE_INFINITY;
  let min = Number.POSITIVE_INFINITY;
  for (let i = 0; i < projected.length; i += 1) {
    for (let j = i + 1; j < projected.length; j += 1) {
      const dist = Math.hypot(projected[i].x - projected[j].x, projected[i].y - projected[j].y);
      if (dist < min) min = dist;
    }
  }
  return min;
};
