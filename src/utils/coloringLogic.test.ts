import { COLORING_PAGES, COLORING_PAGE_BY_ID } from '../assets/coloring-pages';
import {
  canvasPointToPagePoint,
  ColoringHistoryEntry,
  coloringPageStorageKey,
  coloringPointsToSmoothPath,
  compactColoringHistory,
  computePageRect,
  decodeHitGrid,
  findRegionAtPagePoint,
  isRedundantRegionFill,
  sanitizeColoringHistory,
  serializeColoringHistory,
} from './coloringLogic';

describe('coloringLogic', () => {
  it('provides valid generated colouring pages with regions and decodable hit grids', () => {
    expect(COLORING_PAGES.length).toBe(8);
    for (const page of COLORING_PAGES) {
      expect(page.viewBoxSize).toBe(600);
      expect(page.gridSize).toBe(128);
      const foregroundRegions = page.regions.filter((region) => !region.isBackground);
      expect(foregroundRegions.length).toBeGreaterThanOrEqual(15);

      const grid = decodeHitGrid(page.hitGridRle, page.gridSize);
      expect(grid.length).toBe(page.gridSize * page.gridSize);
      const maxIndex = Math.max(...page.regions.map((region) => region.index));
      expect(grid.some((value) => value > 0 && value <= maxIndex)).toBe(true);
    }
  });

  it('decodes RLE hit grids and handles empty or malformed segments gracefully', () => {
    const grid = decodeHitGrid('1:2,2:3,bad,3:4', 3);
    expect(Array.from(grid)).toEqual([1, 1, 2, 2, 2, 3, 3, 3, 3]);
    expect(Array.from(decodeHitGrid('', 2))).toEqual([0, 0, 0, 0]);
  });

  it('centers a square page inside portrait and landscape canvases', () => {
    expect(computePageRect(400, 300)).toEqual({ x: 50, y: 0, size: 300 });
    expect(computePageRect(300, 500)).toEqual({ x: 0, y: 100, size: 300 });
  });

  it('maps canvas coordinates into page viewBox space and clamps only when requested', () => {
    const rect = computePageRect(400, 300); // x: 50, y: 0, size: 300
    expect(canvasPointToPagePoint({ x: 200, y: 150 }, rect, 600, false)).toEqual({
      x: 300,
      y: 300,
    });
    expect(canvasPointToPagePoint({ x: 10, y: 150 }, rect, 600, false)).toBeNull();
    expect(canvasPointToPagePoint({ x: 10, y: 150 }, rect, 600, true)).toEqual({
      x: 0,
      y: 300,
    });
  });

  it('resolves both background and foreground regions on generated pages', () => {
    const butterfly = COLORING_PAGE_BY_ID.butterfly;
    const cornerRegion = findRegionAtPagePoint(butterfly, { x: 10, y: 10 });
    expect(cornerRegion).not.toBeNull();
    expect(cornerRegion?.isBackground).toBe(true);

    const centerRegion = findRegionAtPagePoint(butterfly, { x: 300, y: 200 });
    expect(centerRegion).not.toBeNull();
    expect(centerRegion?.isBackground).toBe(false);
  });

  it('detects redundant consecutive region fills while allowing re-fill after strokes', () => {
    const history: ColoringHistoryEntry[] = [
      { kind: 'fill', id: 'f1', regionId: 'r2', color: '#FF6B6B' },
    ];
    expect(isRedundantRegionFill(history, 'r2', '#ff6b6b')).toBe(true);
    expect(isRedundantRegionFill(history, 'r2', '#4ECDC4')).toBe(false);
    expect(isRedundantRegionFill(history, 'r3', '#FF6B6B')).toBe(false);

    const withStroke: ColoringHistoryEntry[] = [
      ...history,
      {
        kind: 'stroke',
        id: 's1',
        regionId: 'r2',
        points: [{ x: 10, y: 10 }],
        color: '#4ECDC4',
        width: 28,
      },
    ];
    expect(isRedundantRegionFill(withStroke, 'r2', '#FF6B6B')).toBe(false);
  });

  it('builds smooth SVG paths for 1, 2, and multi-point strokes', () => {
    expect(coloringPointsToSmoothPath([])).toBe('');
    expect(coloringPointsToSmoothPath([{ x: 5, y: 6 }])).toBe('M 5 6');
    expect(
      coloringPointsToSmoothPath([
        { x: 0, y: 0 },
        { x: 10, y: 20 },
      ]),
    ).toBe('M 0 0 L 10 20');
    expect(
      coloringPointsToSmoothPath([
        { x: 0, y: 0 },
        { x: 10, y: 10 },
        { x: 20, y: 0 },
      ]),
    ).toContain('Q 10 10');
  });

  it('validates, compacts, and serializes per-page colouring history safely', () => {
    expect(coloringPageStorageKey('dinosaur')).toBe('@gentle_games_coloring_page_dinosaur');

    const valid: ColoringHistoryEntry[] = [
      { kind: 'fill', id: 'f1', regionId: 'r1', color: '#FF6B6B' },
      {
        kind: 'stroke',
        id: 's1',
        regionId: 'r2',
        points: [
          { x: 100, y: 120 },
          { x: 140, y: 160 },
        ],
        color: '#4ECDC4',
        width: 28,
        sparkle: true,
      },
      {
        kind: 'stroke',
        id: 's2',
        regionId: 'r2',
        points: [
          { x: 120, y: 130 },
          { x: 180, y: 190 },
        ],
        color: '#F27D72',
        width: 28,
        rainbow: true,
        rainbowOffset: 0.1429,
      },
      {
        kind: 'erase',
        id: 'e1',
        points: [{ x: 200, y: 200 }],
        width: 34,
      },
    ];

    const serialized = serializeColoringHistory(valid);
    expect(sanitizeColoringHistory(JSON.parse(serialized), 'butterfly')).toEqual(valid);

    expect(sanitizeColoringHistory([{ ...valid[2], rainbowOffset: 2 }], 'butterfly')).toBeNull();

    // Rejects unknown region IDs
    expect(
      sanitizeColoringHistory(
        [{ kind: 'fill', id: 'bad', regionId: 'r9999', color: '#FF6B6B' }],
        'butterfly',
      ),
    ).toBeNull();

    // Compacts huge action histories cleanly
    const manyEntries: ColoringHistoryEntry[] = Array.from({ length: 300 }, (_, i) => ({
      kind: 'fill',
      id: `f-${i}`,
      regionId: 'r1',
      color: '#FF6B6B',
    }));
    expect(compactColoringHistory(manyEntries).length).toBeLessThanOrEqual(256);
  });
});
