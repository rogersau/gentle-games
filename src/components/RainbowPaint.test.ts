import {
  buildRainbowStrokeSegments,
  DRAWING_RAINBOW_CYCLE_LENGTH,
  getRainbowColorAt,
  nextRainbowOffset,
  RAINBOW_MAX_SEGMENTS,
  RAINBOW_STOPS,
} from './RainbowPaint';

describe('RainbowPaint', () => {
  it('samples smooth cyclic hex colours across the full rainbow range', () => {
    expect(getRainbowColorAt(0)).toBe(RAINBOW_STOPS[0]);
    expect(getRainbowColorAt(1)).toBe(RAINBOW_STOPS[0]);
    expect(getRainbowColorAt(-1)).toBe(RAINBOW_STOPS[0]);
    expect(getRainbowColorAt(Number.NaN)).toBe(RAINBOW_STOPS[0]);

    const seen = new Set(
      Array.from({ length: RAINBOW_STOPS.length }, (_, index) =>
        getRainbowColorAt(index / RAINBOW_STOPS.length),
      ),
    );
    expect(seen.size).toBe(RAINBOW_STOPS.length);
  });

  it('advances consecutive rainbow offsets cleanly across all colour bands', () => {
    let offset = 0;
    const colors = new Set<string>();
    for (let i = 0; i < RAINBOW_STOPS.length; i += 1) {
      colors.add(getRainbowColorAt(offset));
      offset = nextRainbowOffset(offset);
    }
    expect(colors.size).toBe(RAINBOW_STOPS.length);
    expect(offset).toBeGreaterThanOrEqual(0);
    expect(offset).toBeLessThan(1);
  });

  it('splits even a 2-point drag into multi-colour rainbow segments along its length', () => {
    const segments = buildRainbowStrokeSegments(
      [
        { x: 0, y: 0 },
        { x: 200, y: 0 },
      ],
      DRAWING_RAINBOW_CYCLE_LENGTH,
      0,
    );

    expect(segments.length).toBeGreaterThanOrEqual(15);
    expect(new Set(segments.map((segment) => segment.color)).size).toBeGreaterThan(8);
    expect(segments[0].d.startsWith('M 0 0')).toBe(true);
    expect(segments.at(-1)?.d.endsWith('200 0')).toBe(true);
  });

  it('keeps segment counts bounded on marathon scribbles and handles degenerate inputs', () => {
    expect(buildRainbowStrokeSegments([], DRAWING_RAINBOW_CYCLE_LENGTH)).toEqual([]);
    expect(buildRainbowStrokeSegments([{ x: 10, y: 10 }], DRAWING_RAINBOW_CYCLE_LENGTH)).toEqual(
      [],
    );
    expect(
      buildRainbowStrokeSegments(
        [
          { x: 10, y: 10 },
          { x: 10, y: 10 },
        ],
        DRAWING_RAINBOW_CYCLE_LENGTH,
      ),
    ).toEqual([]);

    const longStroke = Array.from({ length: 600 }, (_, index) => ({
      x: index * 10,
      y: Math.sin(index * 0.2) * 40,
    }));
    const segments = buildRainbowStrokeSegments(longStroke, DRAWING_RAINBOW_CYCLE_LENGTH);
    expect(segments.length).toBeGreaterThan(20);
    expect(segments.length).toBeLessThanOrEqual(RAINBOW_MAX_SEGMENTS);
  });

  it('keeps initial segment colours anchored as a stroke grows', () => {
    const shortSegments = buildRainbowStrokeSegments(
      [
        { x: 0, y: 0 },
        { x: 60, y: 0 },
      ],
      DRAWING_RAINBOW_CYCLE_LENGTH,
      0.2,
    );
    const extendedSegments = buildRainbowStrokeSegments(
      [
        { x: 0, y: 0 },
        { x: 60, y: 0 },
        { x: 180, y: 0 },
      ],
      DRAWING_RAINBOW_CYCLE_LENGTH,
      0.2,
    );

    expect(extendedSegments[0].color).toBe(shortSegments[0].color);
    expect(extendedSegments[1].color).toBe(shortSegments[1].color);
  });
});
