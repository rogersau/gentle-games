import {
  createStarterTrack,
  distance,
  DOMINO_CLEARANCE,
  DOMINO_PALETTE,
  DOMINO_STAMPS,
  eraseTilesNearPoints,
  flattenStrokes,
  RAINBOW_COLOR_INDEX,
  shape,
  smooth,
  track,
} from './path';

describe('dominoTrail path utilities', () => {
  it('smooths raw touch points into evenly resampled world coordinates', () => {
    const raw = [
      { x: -2, z: 0 },
      { x: 0, z: 0.5 },
      { x: 2, z: 0 },
    ];
    const smoothed = smooth(raw);
    expect(smoothed.length).toBeGreaterThan(20);
    expect(smoothed[0]).toEqual(raw[0]);
    expect(smoothed[smoothed.length - 1]).toEqual(raw[raw.length - 1]);
  });

  it('builds an auto-spaced track respecting clearance and bounds', () => {
    const raw = Array.from({ length: 40 }, (_, i) => ({
      x: -4 + i * 0.2,
      z: Math.sin(i * 0.2) * 0.8,
    }));
    const bounds = { halfWidth: 3.5, halfHeight: 3.0 };
    const tiles = track(raw, [], RAINBOW_COLOR_INDEX, bounds);

    expect(tiles.length).toBeGreaterThan(6);
    for (const t of tiles) {
      expect(Math.abs(t.x)).toBeLessThanOrEqual(bounds.halfWidth);
      expect(Math.abs(t.z)).toBeLessThanOrEqual(bounds.halfHeight);
      expect(t.color).toBeGreaterThanOrEqual(0);
      expect(t.color).toBeLessThan(DOMINO_PALETTE.length);
    }

    for (let i = 0; i < tiles.length; i++) {
      for (let j = i + 1; j < tiles.length; j++) {
        expect(distance(tiles[i], tiles[j])).toBeGreaterThanOrEqual(DOMINO_CLEARANCE - 1e-6);
      }
    }
  });

  it('uses a fixed color index when a solid pastel swatch is chosen', () => {
    const raw = [
      { x: -2, z: 0 },
      { x: 2, z: 0 },
    ];
    const tiles = track(raw, [], 3);
    expect(tiles.length).toBeGreaterThan(4);
    expect(tiles.every((t) => t.color === 3)).toBe(true);
  });

  it('generates valid tracks for every preset stamp shape', () => {
    const bounds = { halfWidth: 4.5, halfHeight: 4.5 };
    for (const stamp of DOMINO_STAMPS) {
      const pts = shape(stamp, { x: 0, z: 0 }, 0.85);
      const tiles = track(pts, [], RAINBOW_COLOR_INDEX, bounds);
      expect(tiles.length).toBeGreaterThan(10);
    }
  });

  it('creates a short cheerful starter track for both portrait and landscape', () => {
    const landscape = createStarterTrack(false);
    const portrait = createStarterTrack(true);
    expect(landscape.length).toBeGreaterThanOrEqual(10);
    expect(landscape.length).toBeLessThanOrEqual(40);
    expect(portrait.length).toBeGreaterThanOrEqual(10);
    expect(portrait.length).toBeLessThanOrEqual(40);
  });

  it('erases dominoes along an eraser sweep while preserving remaining strokes', () => {
    const strokeA = track(
      [
        { x: -2, z: 0 },
        { x: 2, z: 0 },
      ],
      [],
      0,
    );
    const strokeB = track(
      [
        { x: -2, z: 2.2 },
        { x: 2, z: 2.2 },
      ],
      strokeA,
      2,
    );
    const { nextStrokes, removedCount } = eraseTilesNearPoints(
      [strokeA, strokeB],
      [{ x: 0, z: 0 }],
    );
    expect(removedCount).toBeGreaterThan(0);
    expect(flattenStrokes(nextStrokes).length).toBe(strokeA.length + strokeB.length - removedCount);
    // Stroke B far from eraser remains intact
    expect(nextStrokes[nextStrokes.length - 1]).toHaveLength(strokeB.length);
  });

  it('erases every domino crossed by a fast drag segment without skipping tiles between samples', () => {
    const row = track(
      [
        { x: -3, z: 0 },
        { x: 3, z: 0 },
      ],
      [],
      0,
    );
    expect(row.length).toBeGreaterThan(6);

    const { nextStrokes, removedCount } = eraseTilesNearPoints(
      [row],
      [
        { x: -3.2, z: 0 },
        { x: 3.2, z: 0 },
      ],
    );
    expect(removedCount).toBe(row.length);
    expect(nextStrokes).toHaveLength(0);
  });
});
