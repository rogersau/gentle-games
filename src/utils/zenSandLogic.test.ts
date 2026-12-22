import {
  appendPointIfFarEnough,
  buildParallelStrokePaths,
  clampToTray,
  createOrganicPebblePath,
  createPresetPattern,
  createStarterZenGarden,
  createZenRipple,
  createZenStone,
  findOpenStonePosition,
  findStoneAtPoint,
  moveZenStone,
  RAKE_TINE_OFFSETS,
  removeZenStone,
} from './zenSandLogic';

describe('zenSandLogic', () => {
  it('clamps points comfortably inside the tray bounds', () => {
    expect(clampToTray({ x: -10, y: 500 }, 300, 240, 20)).toEqual({ x: 20, y: 220 });
    expect(clampToTray({ x: 150, y: 120 }, 300, 240, 20)).toEqual({ x: 150, y: 120 });
  });

  it('filters closely spaced drag points to keep strokes lightweight', () => {
    const start = appendPointIfFarEnough([], { x: 10, y: 10 });
    expect(start).toHaveLength(1);
    expect(appendPointIfFarEnough(start, { x: 12, y: 11 }, 6)).toHaveLength(1);
    expect(appendPointIfFarEnough(start, { x: 20, y: 10 }, 6)).toHaveLength(2);
  });

  it('builds one SVG path per rake tine and handles degenerate strokes safely', () => {
    expect(buildParallelStrokePaths([{ x: 10, y: 10 }], RAKE_TINE_OFFSETS.medium)).toEqual([]);

    const pts = [
      { x: 20, y: 80 },
      { x: 100, y: 80 },
      { x: 180, y: 95 },
    ];
    const single = buildParallelStrokePaths(pts, RAKE_TINE_OFFSETS.single);
    const medium = buildParallelStrokePaths(pts, RAKE_TINE_OFFSETS.medium);
    const wide = buildParallelStrokePaths(pts, RAKE_TINE_OFFSETS.wide);

    expect(single).toHaveLength(1);
    expect(medium).toHaveLength(3);
    expect(wide).toHaveLength(5);
    expect(medium[0]).toMatch(/^M /);
    expect(medium[0]).not.toBe(medium[2]);
  });

  it('places, finds, moves, and removes river stones cleanly', () => {
    const stone = createZenStone(120, 100, 'moss', 0, 320, 260);
    expect(stone.tint).toBe('moss');
    expect(findStoneAtPoint([stone], 122, 98)?.id).toBe(stone.id);
    expect(findStoneAtPoint([stone], 10, 10)).toBeUndefined();

    const moved = moveZenStone([stone], stone.id, 240, 180, 320, 260);
    expect(moved[0].x).toBe(240);
    expect(moved[0].y).toBe(180);

    expect(removeZenStone(moved, stone.id)).toEqual([]);
  });

  it('finds open tray positions for accessible stone placement', () => {
    const first = createZenStone(160, 130, 'oat', 0, 320, 260);
    const open = findOpenStonePosition([first], 320, 260);
    expect(open.x).toBeGreaterThan(0);
    expect(open.x).toBeLessThan(320);
    expect(Math.hypot(open.x - first.x, open.y - first.y)).toBeGreaterThan(20);
  });

  it('creates starter garden, ripples, organic pebble paths, and calm presets', () => {
    const starter = createStarterZenGarden(360, 260);
    expect(starter.strokes.length).toBeGreaterThan(0);
    expect(starter.stones).toHaveLength(2);

    const ripple = createZenRipple(140, 120, 360, 260);
    expect(ripple.radius).toBe(30);

    for (const variant of [0, 1, 2] as const) {
      expect(createOrganicPebblePath(22, 16, variant)).toMatch(/^M .* Z$/);
    }

    expect(createPresetPattern('waves', 360, 260).strokes).toHaveLength(3);
    expect(createPresetPattern('ripples', 360, 260).ripples).toHaveLength(4);
    expect(createPresetPattern('spiral', 360, 260).strokes).toHaveLength(1);
  });
});
