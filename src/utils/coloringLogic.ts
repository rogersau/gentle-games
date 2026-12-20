import type {
  ColoringPageDefinition,
  ColoringPageId,
  ColoringRegion,
} from '../assets/coloring-pages';
import { COLORING_PAGE_BY_ID } from '../assets/coloring-pages';
import type { Point } from '../components/DrawingCanvas';
import {
  decimateDrawingPoints,
  DRAWING_HISTORY_MAX_ACTIONS,
  DRAWING_HISTORY_MAX_COORDINATE,
  DRAWING_HISTORY_MAX_POINTS,
  DRAWING_HISTORY_MAX_POINTS_PER_ENTRY,
  DRAWING_HISTORY_MAX_SERIALIZED_BYTES,
  DrawingPersistenceError,
} from './drawingPersistence';

export interface ColoringStroke {
  kind: 'stroke';
  id: string;
  actionId?: string;
  points: Point[];
  color: string;
  width: number;
  regionId?: string;
  sparkle?: boolean;
  rainbow?: boolean;
  rainbowOffset?: number;
}

export interface ColoringFill {
  kind: 'fill';
  id: string;
  actionId?: string;
  regionId: string;
  color: string;
}

export interface ColoringErase {
  kind: 'erase';
  id: string;
  actionId?: string;
  points: Point[];
  width: number;
  regionId?: string;
}

export type ColoringHistoryEntry = ColoringStroke | ColoringFill | ColoringErase;

export interface PageRect {
  x: number;
  y: number;
  size: number;
}

export const COLORING_BRUSH_WIDTH = 28;
export const COLORING_ERASER_WIDTH = 34;

export const coloringPageStorageKey = (pageId: ColoringPageId): string =>
  `@gentle_games_coloring_page_${pageId}`;

const decodedGridCache = new Map<string, Uint8Array>();

/** Decode a compact RLE string ("val:count,...") into a flat Uint8Array of size gridSize^2. */
export const decodeHitGrid = (rle: string, gridSize: number): Uint8Array => {
  const expectedLength = gridSize * gridSize;
  const grid = new Uint8Array(expectedLength);
  if (!rle) return grid;

  let offset = 0;
  let start = 0;
  while (start < rle.length && offset < expectedLength) {
    const commaIndex = rle.indexOf(',', start);
    const end = commaIndex === -1 ? rle.length : commaIndex;
    const colonIndex = rle.indexOf(':', start);
    if (colonIndex > start && colonIndex < end) {
      const value = Number.parseInt(rle.slice(start, colonIndex), 10);
      const count = Number.parseInt(rle.slice(colonIndex + 1, end), 10);
      if (Number.isFinite(value) && Number.isFinite(count) && count > 0) {
        const clampedEnd = Math.min(expectedLength, offset + count);
        grid.fill(value & 0xff, offset, clampedEnd);
        offset = clampedEnd;
      }
    }
    if (commaIndex === -1) break;
    start = commaIndex + 1;
  }

  return grid;
};

const getDecodedGridForPage = (page: ColoringPageDefinition): Uint8Array => {
  const cached = decodedGridCache.get(page.id);
  if (cached) return cached;
  const decoded = decodeHitGrid(page.hitGridRle, page.gridSize);
  decodedGridCache.set(page.id, decoded);
  return decoded;
};

/** Fit a square colouring page cleanly inside any canvas rectangle. */
export const computePageRect = (canvasWidth: number, canvasHeight: number): PageRect => {
  const size = Math.max(1, Math.min(canvasWidth, canvasHeight));
  return {
    x: (canvasWidth - size) / 2,
    y: (canvasHeight - size) / 2,
    size,
  };
};

/**
 * Convert canvas coordinates into normalized page viewBox coordinates (0..viewBoxSize).
 * When `clamp` is true (during an active stroke), touches near or past the page margin clamp
 * smoothly to the page edge instead of dropping points.
 */
export const canvasPointToPagePoint = (
  point: Point,
  rect: PageRect,
  viewBoxSize: number,
  clamp = false,
): Point | null => {
  if (rect.size <= 0) return null;
  const normX = (point.x - rect.x) / rect.size;
  const normY = (point.y - rect.y) / rect.size;

  if (!clamp && (normX < 0 || normX > 1 || normY < 0 || normY > 1)) {
    return null;
  }

  const clampedX = Math.max(0, Math.min(1, normX));
  const clampedY = Math.max(0, Math.min(1, normY));
  return {
    x: Math.round(clampedX * viewBoxSize * 10) / 10,
    y: Math.round(clampedY * viewBoxSize * 10) / 10,
  };
};

/**
 * Find the colourable region at a page coordinate using the precomputed hit-test grid.
 * If a touch lands directly on an unassigned ink pixel (0), search a small spiral radius
 * so young children tapping near an outline still smoothly select the adjacent shape.
 */
export const findRegionAtPagePoint = (
  page: ColoringPageDefinition,
  pagePoint: Point,
): ColoringRegion | null => {
  const { gridSize, viewBoxSize, regions } = page;
  if (gridSize <= 0 || viewBoxSize <= 0 || regions.length === 0) return null;

  const grid = getDecodedGridForPage(page);
  const gx = Math.max(
    0,
    Math.min(gridSize - 1, Math.floor((pagePoint.x / viewBoxSize) * gridSize)),
  );
  const gy = Math.max(
    0,
    Math.min(gridSize - 1, Math.floor((pagePoint.y / viewBoxSize) * gridSize)),
  );

  const regionByIndex = (regionIndex: number): ColoringRegion | null => {
    if (regionIndex <= 0) return null;
    return regions.find((region) => region.index === regionIndex) ?? null;
  };

  const direct = regionByIndex(grid[gy * gridSize + gx]);
  if (direct) return direct;

  // Small fallback spiral (up to 3 grid cells ≈ 14 viewBox units)
  for (let radius = 1; radius <= 3; radius += 1) {
    for (let dy = -radius; dy <= radius; dy += 1) {
      for (let dx = -radius; dx <= radius; dx += 1) {
        if (Math.abs(dx) !== radius && Math.abs(dy) !== radius) continue;
        const nx = gx + dx;
        const ny = gy + dy;
        if (nx < 0 || nx >= gridSize || ny < 0 || ny >= gridSize) continue;
        const found = regionByIndex(grid[ny * gridSize + nx]);
        if (found) return found;
      }
    }
  }

  return null;
};

/** Check whether a new fill entry is redundant with the most recent entry affecting that region. */
export const isRedundantRegionFill = (
  history: readonly ColoringHistoryEntry[],
  regionId: string,
  color: string,
): boolean => {
  const normalized = color.toUpperCase();
  for (let i = history.length - 1; i >= 0; i -= 1) {
    const entry = history[i];
    if (entry.kind === 'fill' && entry.regionId === regionId) {
      return entry.color.toUpperCase() === normalized;
    }
    // Any stroke or erase touching this region (or unclipped over the page) invalidates redundancy
    if (
      (entry.kind === 'stroke' || entry.kind === 'erase') &&
      (!entry.regionId || entry.regionId === regionId)
    ) {
      return false;
    }
  }
  return false;
};

/** Convert an array of page points into a smooth SVG quadratic path. */
export const coloringPointsToSmoothPath = (points: readonly Point[]): string => {
  if (points.length === 0) return '';
  if (points.length === 1) {
    return `M ${points[0].x} ${points[0].y}`;
  }
  if (points.length === 2) {
    return `M ${points[0].x} ${points[0].y} L ${points[1].x} ${points[1].y}`;
  }

  let path = `M ${points[0].x} ${points[0].y}`;
  for (let i = 1; i < points.length - 1; i += 1) {
    const midX = (points[i].x + points[i + 1].x) / 2;
    const midY = (points[i].y + points[i + 1].y) / 2;
    path += ` Q ${points[i].x} ${points[i].y} ${midX} ${midY}`;
  }
  const last = points[points.length - 1];
  path += ` L ${last.x} ${last.y}`;
  return path;
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isFiniteNumber = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value);

const isValidPoint = (value: unknown): value is Point =>
  isRecord(value) &&
  isFiniteNumber(value.x) &&
  isFiniteNumber(value.y) &&
  Math.abs(value.x) <= DRAWING_HISTORY_MAX_COORDINATE &&
  Math.abs(value.y) <= DRAWING_HISTORY_MAX_COORDINATE;

const isColoringHistoryEntry = (
  value: unknown,
  validRegionIds: ReadonlySet<string>,
): value is ColoringHistoryEntry => {
  if (!isRecord(value)) return false;
  if (typeof value.id !== 'string' || value.id.length === 0) return false;
  if (value.actionId !== undefined && typeof value.actionId !== 'string') return false;

  if (value.kind === 'fill') {
    return (
      typeof value.regionId === 'string' &&
      validRegionIds.has(value.regionId) &&
      typeof value.color === 'string' &&
      value.color.length > 0
    );
  }

  if (value.kind === 'stroke') {
    if (
      value.regionId !== undefined &&
      (typeof value.regionId !== 'string' || !validRegionIds.has(value.regionId))
    ) {
      return false;
    }
    return (
      Array.isArray(value.points) &&
      value.points.length > 0 &&
      value.points.every(isValidPoint) &&
      typeof value.color === 'string' &&
      value.color.length > 0 &&
      isFiniteNumber(value.width) &&
      value.width > 0 &&
      (value.sparkle === undefined || typeof value.sparkle === 'boolean') &&
      (value.rainbow === undefined || typeof value.rainbow === 'boolean') &&
      (value.rainbowOffset === undefined ||
        (isFiniteNumber(value.rainbowOffset) &&
          value.rainbowOffset >= 0 &&
          value.rainbowOffset <= 1))
    );
  }

  if (value.kind === 'erase') {
    if (
      value.regionId !== undefined &&
      (typeof value.regionId !== 'string' || !validRegionIds.has(value.regionId))
    ) {
      return false;
    }
    return (
      Array.isArray(value.points) &&
      value.points.length > 0 &&
      value.points.every(isValidPoint) &&
      isFiniteNumber(value.width) &&
      value.width > 0
    );
  }

  return false;
};

const countColoringPoints = (history: readonly ColoringHistoryEntry[]): number =>
  history.reduce(
    (total, entry) =>
      total + (entry.kind === 'stroke' || entry.kind === 'erase' ? entry.points.length : 0),
    0,
  );

const serializedBytes = (history: readonly ColoringHistoryEntry[]): number => {
  const serialized = JSON.stringify(history);
  try {
    return encodeURIComponent(serialized).replace(/%[0-9A-F]{2}|./g, 'x').length;
  } catch {
    return serialized.length;
  }
};

export const compactColoringHistory = (
  history: readonly ColoringHistoryEntry[],
): ColoringHistoryEntry[] => {
  let compacted: ColoringHistoryEntry[] = history.map((entry) =>
    entry.kind === 'stroke' || entry.kind === 'erase'
      ? {
          ...entry,
          points: decimateDrawingPoints(entry.points, DRAWING_HISTORY_MAX_POINTS_PER_ENTRY),
        }
      : entry,
  );

  while (compacted.length > DRAWING_HISTORY_MAX_ACTIONS) {
    compacted.shift();
  }

  while (compacted.length > 1 && countColoringPoints(compacted) > DRAWING_HISTORY_MAX_POINTS) {
    compacted.shift();
  }

  while (
    compacted.length > 1 &&
    serializedBytes(compacted) > DRAWING_HISTORY_MAX_SERIALIZED_BYTES
  ) {
    compacted.shift();
  }

  return compacted;
};

export const serializeColoringHistory = (history: readonly ColoringHistoryEntry[]): string => {
  const compacted = compactColoringHistory(history);
  if (serializedBytes(compacted) > DRAWING_HISTORY_MAX_SERIALIZED_BYTES) {
    throw new DrawingPersistenceError('Colouring page is too large to save');
  }
  return JSON.stringify(compacted);
};

export const sanitizeColoringHistory = (
  value: unknown,
  pageId: ColoringPageId,
): ColoringHistoryEntry[] | null => {
  const page = COLORING_PAGE_BY_ID[pageId];
  if (!page || !Array.isArray(value)) return null;
  const validRegionIds = new Set(page.regions.map((region) => region.id));
  if (!value.every((entry) => isColoringHistoryEntry(entry, validRegionIds))) {
    return null;
  }
  return compactColoringHistory(value);
};
