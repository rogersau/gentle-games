import {
  createSparkleStarPath,
  generateSparkleFlecks,
  getSparkleTints,
  MAX_SPARKLES_PER_STROKE,
} from './sparkleStroke';

describe('sparkleStroke', () => {
  it('generates deterministic sparkles for the same stroke id and points', () => {
    const input = {
      id: 'stroke-1',
      points: [
        { x: 10, y: 20 },
        { x: 80, y: 60 },
        { x: 160, y: 90 },
      ],
      width: 10,
      color: '#45B7D1',
    };

    const first = generateSparkleFlecks(input);
    const second = generateSparkleFlecks(input);

    expect(first.length).toBeGreaterThan(0);
    expect(first).toEqual(second);
    expect(first.some((fleck) => fleck.kind === 'star')).toBe(true);
    expect(first.some((fleck) => fleck.kind === 'dot')).toBe(true);
  });

  it('generates a small sparkle cluster for a single-point tap', () => {
    const flecks = generateSparkleFlecks({
      id: 'dot-1',
      points: [{ x: 50, y: 50 }],
      width: 12,
      color: '#FF6B6B',
    });

    expect(flecks).toHaveLength(4);
    expect(flecks.every((fleck) => fleck.size > 0 && fleck.opacity > 0)).toBe(true);
  });

  it('bounds sparkle count on very long strokes', () => {
    const longPoints = Array.from({ length: 100 }, (_, i) => ({ x: i * 100, y: 50 }));
    const flecks = generateSparkleFlecks({
      id: 'long-stroke',
      points: longPoints,
      width: 10,
      color: '#DDA0DD',
    });

    expect(flecks.length).toBeLessThanOrEqual(MAX_SPARKLES_PER_STROKE);
    expect(flecks.length).toBeGreaterThan(20);
  });

  it('returns empty flecks for empty points or non-positive width', () => {
    expect(generateSparkleFlecks({ id: 'empty', points: [], width: 10, color: '#FF6B6B' })).toEqual(
      [],
    );
    expect(
      generateSparkleFlecks({
        id: 'zero',
        points: [{ x: 10, y: 10 }],
        width: 0,
        color: '#FF6B6B',
      }),
    ).toEqual([]);
  });

  it('derives visible sparkle tints for both pale and saturated colours', () => {
    const paleTints = getSparkleTints('#FFEAA7');
    const darkTints = getSparkleTints('#4169E1');
    const fallbackTints = getSparkleTints('not-a-hex');

    expect(paleTints.length).toBeGreaterThanOrEqual(3);
    expect(darkTints.length).toBeGreaterThanOrEqual(3);
    expect(fallbackTints.length).toBeGreaterThanOrEqual(3);
  });

  it('builds a closed 4-point star SVG path', () => {
    const path = createSparkleStarPath(20, 30, 5);
    expect(path.startsWith('M 20 25')).toBe(true);
    expect(path.endsWith('Z')).toBe(true);
  });
});
