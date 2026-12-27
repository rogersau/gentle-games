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
  DRAWING_HISTORY_MAX_POINTS,
  DRAWING_HISTORY_MAX_POINTS_PER_ENTRY,
  DRAWING_HISTORY_MAX_SERIALIZED_BYTES,
  DrawingPersistenceError,
  isFiniteNumber,
  isRecord,
  isValidPoint,
  pointsToSmoothPath,
  serializedJsonBytes,
} from './drawingPersistence';

export { pointsToSmoothPath as coloringPointsToSmoothPath };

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

/** Warm matte sketchbook paper (never pure #FFFFFF) so crayons read true while staying calm. */
export const COLORING_PAPER_LIGHT = '#FCFBF8';
export const COLORING_PAPER_DARK = '#D8D3C8';

export const coloringPageStorageKey = (pageId: ColoringPageId): string =>
  `@gentle_games_coloring_page_${pageId}`;

const decodedGridCache = new Map<string, Uint8Array>();
const regionIndexMapCache = new WeakMap<readonly ColoringRegion[], Map<number, ColoringRegion>>();

const getRegionIndexMap = (regions: readonly ColoringRegion[]): Map<number, ColoringRegion> => {
  const cached = regionIndexMapCache.get(regions);
  if (cached) return cached;
  const map = new Map<number, ColoringRegion>();
  for (const region of regions) {
    if (!map.has(region.index)) map.set(region.index, region);
  }
  regionIndexMapCache.set(regions, map);
  return map;
};

/** Decode a compact RLE string ("val:count,...") into a flat Uint8Array of size gridSize^2. */
export const decodeHitGrid = (rle: string, gridSize: number): Uint8Array => {
  const length = gridSize * gridSize;
  const grid = new Uint8Array(length);
  for (let start = 0, offset = 0; start < rle.length && offset < length; ) {
    const comma = rle.indexOf(',', start);
    const end = comma === -1 ? rle.length : comma;
    const colon = rle.indexOf(':', start);
    if (colon > start && colon < end) {
      const value = Number.parseInt(rle.slice(start, colon), 10);
      const count = Number.parseInt(rle.slice(colon + 1, end), 10);
      if (Number.isFinite(value) && Number.isFinite(count) && count > 0) {
        const next = Math.min(length, offset + count);
        grid.fill(value & 0xff, offset, next);
        offset = next;
      }
    }
    if (comma === -1) break;
    start = comma + 1;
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
  return { x: (canvasWidth - size) / 2, y: (canvasHeight - size) / 2, size };
};

const clampUnit = (v: number) => Math.max(0, Math.min(1, v));

/**
 * Convert canvas coordinates into normalized page viewBox coordinates (0..viewBoxSize).
 * When `clamp` is true, touches near or past the page margin clamp smoothly to the edge.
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
  if (!clamp && (normX < 0 || normX > 1 || normY < 0 || normY > 1)) return null;
  return {
    x: Math.round(clampUnit(normX) * viewBoxSize * 10) / 10,
    y: Math.round(clampUnit(normY) * viewBoxSize * 10) / 10,
  };
};

/**
 * Find the colourable region at a page coordinate using the precomputed hit-test grid.
 * Falls back to a small 3-cell spiral when a tap lands on an unassigned ink pixel.
 */
export const findRegionAtPagePoint = (
  page: ColoringPageDefinition,
  pagePoint: Point,
): ColoringRegion | null => {
  const { gridSize, viewBoxSize, regions } = page;
  if (gridSize <= 0 || viewBoxSize <= 0 || regions.length === 0) return null;

  const grid = getDecodedGridForPage(page);
  const toCell = (coord: number) =>
    Math.max(0, Math.min(gridSize - 1, Math.floor((coord / viewBoxSize) * gridSize)));
  const gx = toCell(pagePoint.x);
  const gy = toCell(pagePoint.y);
  const regionMap = getRegionIndexMap(regions);
  const lookup = (index: number) => (index > 0 ? (regionMap.get(index) ?? null) : null);

  const direct = lookup(grid[gy * gridSize + gx]);
  if (direct) return direct;

  for (let radius = 1; radius <= 3; radius += 1) {
    for (let dy = -radius; dy <= radius; dy += 1) {
      for (let dx = -radius; dx <= radius; dx += 1) {
        if (Math.abs(dx) !== radius && Math.abs(dy) !== radius) continue;
        const nx = gx + dx;
        const ny = gy + dy;
        if (nx < 0 || nx >= gridSize || ny < 0 || ny >= gridSize) continue;
        const found = lookup(grid[ny * gridSize + nx]);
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
    if (entry.kind !== 'fill' && (!entry.regionId || entry.regionId === regionId)) return false;
  }
  return false;
};

const isColoringHistoryEntry = (
  value: unknown,
  validRegionIds: ReadonlySet<string>,
): value is ColoringHistoryEntry => {
  if (!isRecord(value) || typeof value.id !== 'string' || value.id.length === 0) return false;
  if (value.actionId !== undefined && typeof value.actionId !== 'string') return false;

  if (value.kind === 'fill') {
    return (
      typeof value.regionId === 'string' &&
      validRegionIds.has(value.regionId) &&
      typeof value.color === 'string' &&
      value.color.length > 0
    );
  }
  if (value.kind !== 'stroke' && value.kind !== 'erase') return false;
  if (
    value.regionId !== undefined &&
    (typeof value.regionId !== 'string' || !validRegionIds.has(value.regionId))
  ) {
    return false;
  }
  if (
    !Array.isArray(value.points) ||
    value.points.length === 0 ||
    !value.points.every(isValidPoint) ||
    !isFiniteNumber(value.width) ||
    value.width <= 0
  ) {
    return false;
  }
  return (
    value.kind === 'erase' ||
    (typeof value.color === 'string' &&
      value.color.length > 0 &&
      (value.sparkle === undefined || typeof value.sparkle === 'boolean') &&
      (value.rainbow === undefined || typeof value.rainbow === 'boolean') &&
      (value.rainbowOffset === undefined ||
        (isFiniteNumber(value.rainbowOffset) &&
          value.rainbowOffset >= 0 &&
          value.rainbowOffset <= 1)))
  );
};

const countColoringPoints = (history: readonly ColoringHistoryEntry[]): number =>
  history.reduce((total, entry) => total + (entry.kind === 'fill' ? 0 : entry.points.length), 0);

export const compactColoringHistory = (
  history: readonly ColoringHistoryEntry[],
): ColoringHistoryEntry[] => {
  const compacted: ColoringHistoryEntry[] = history.map((entry) =>
    entry.kind === 'fill'
      ? entry
      : {
          ...entry,
          points: decimateDrawingPoints(entry.points, DRAWING_HISTORY_MAX_POINTS_PER_ENTRY),
        },
  );
  while (compacted.length > DRAWING_HISTORY_MAX_ACTIONS) compacted.shift();
  while (compacted.length > 1 && countColoringPoints(compacted) > DRAWING_HISTORY_MAX_POINTS) {
    compacted.shift();
  }
  while (
    compacted.length > 1 &&
    serializedJsonBytes(compacted) > DRAWING_HISTORY_MAX_SERIALIZED_BYTES
  ) {
    compacted.shift();
  }
  return compacted;
};

export const serializeColoringHistory = (history: readonly ColoringHistoryEntry[]): string => {
  const compacted = compactColoringHistory(history);
  if (serializedJsonBytes(compacted) > DRAWING_HISTORY_MAX_SERIALIZED_BYTES) {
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
  return value.every((entry) => isColoringHistoryEntry(entry, validRegionIds))
    ? compactColoringHistory(value)
    : null;
};
