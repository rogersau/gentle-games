import { DOMINO_HEIGHT } from './path';
import { DominoBody } from './physics';
import {
  createBoardViewport,
  createDominoProjectionCache,
  fitBoardViewport,
  isViewportClose,
  lerpBoardViewport,
  projectAllDominoes,
  projectDominoBody,
  projectDominoesCached,
  projectPoint3D,
  screenToWorld,
} from './projection';

describe('dominoTrail 2.5D projection', () => {
  it('round-trips tabletop ground points between world and screen coordinates', () => {
    const vp = createBoardViewport(400, 320);
    const world = { x: 1.35, z: -0.95 };
    const screen = projectPoint3D({ x: world.x, y: 0, z: world.z }, vp);
    const back = screenToWorld(screen.x, screen.y, vp);
    expect(back.x).toBeCloseTo(world.x, 4);
    expect(back.z).toBeCloseTo(world.z, 4);

    const elevatedScreen = projectPoint3D({ x: world.x, y: DOMINO_HEIGHT * 0.5, z: world.z }, vp);
    const elevatedBack = screenToWorld(elevatedScreen.x, elevatedScreen.y, vp, DOMINO_HEIGHT * 0.5);
    expect(elevatedBack.x).toBeCloseTo(world.x, 4);
    expect(elevatedBack.z).toBeCloseTo(world.z, 4);
  });

  it('projects upright and fallen dominoes with visible faces and ground shadows', () => {
    const vp = createBoardViewport(400, 320);
    const body = new DominoBody(0, { x: 0, z: 0, yaw: 0, color: 2 });

    const upright = projectDominoBody(body, vp);
    expect(upright.faces.length).toBeGreaterThanOrEqual(2);
    expect(upright.faces.some((f) => f.kind === 'top')).toBe(true);
    expect(upright.faces.some((f) => f.kind === 'broad')).toBe(true);
    expect(upright.shadowPoints.split(' ').length).toBeGreaterThanOrEqual(4);

    body.angle = Math.PI / 2;
    body.state = 'fallen';
    const fallen = projectDominoBody(body, vp);
    expect(fallen.faces.length).toBeGreaterThanOrEqual(1);
    expect(fallen.faces.some((f) => f.kind === 'broad')).toBe(true);
    expect(fallen.shadowPoints).not.toEqual(upright.shadowPoints);
  });

  it('sorts dominoes back-to-front along the camera ray for clean shingling', () => {
    const vp = createBoardViewport(400, 320);
    const backTile = new DominoBody(1, { x: 0, z: -2, yaw: 0, color: 0 });
    const frontTile = new DominoBody(2, { x: 0, z: 2, yaw: 0, color: 1 });

    const sorted = projectAllDominoes([frontTile, backTile], vp);
    expect(sorted.map((item) => item.id)).toEqual([1, 2]);
  });

  it('keeps the default viewport unchanged when tiles are comfortably inside the board', () => {
    const base = createBoardViewport(360, 320);
    const fitted = fitBoardViewport(360, 320, [
      { x: -1.8, z: 0 },
      { x: 1.8, z: 0 },
    ]);
    expect(fitted).toEqual(base);
  });

  it('grows the play space with breathing room when tiles approach any board edge', () => {
    const base = createBoardViewport(360, 320);
    const edgePoints = [
      { x: 5.5, z: 0 },
      { x: -5.5, z: 0 },
      { x: 0, z: -5.2 },
      { x: 0, z: 5.0 },
    ];

    for (const point of edgePoints) {
      const grown = fitBoardViewport(360, 320, [{ x: 0, z: 0 }, point]);
      expect(grown.scale).toBeLessThan(base.scale);

      const baseScreen = projectPoint3D({ x: point.x, y: 0, z: point.z }, grown);
      const topScreen = projectPoint3D({ x: point.x, y: DOMINO_HEIGHT, z: point.z }, grown);
      // Every outer domino stays cleanly inside the board with open room ahead of it
      expect(baseScreen.x).toBeGreaterThan(20);
      expect(baseScreen.x).toBeLessThan(340);
      expect(topScreen.y).toBeGreaterThan(10);
      expect(baseScreen.y).toBeLessThan(300);
    }
  });

  it('interpolates smoothly between base and expanded viewports', () => {
    const base = createBoardViewport(360, 320);
    const grown = fitBoardViewport(360, 320, [
      { x: 0, z: 0 },
      { x: 8, z: 4 },
    ]);

    expect(lerpBoardViewport(base, grown, 0)).toEqual(base);
    expect(lerpBoardViewport(base, grown, 1)).toEqual(grown);

    const mid = lerpBoardViewport(base, grown, 0.5);
    expect(mid.scale).toBeLessThan(base.scale);
    expect(mid.scale).toBeGreaterThan(grown.scale);
    expect(isViewportClose(base, grown)).toBe(false);
    expect(isViewportClose(grown, grown)).toBe(true);
  });

  it('reuses cached projections for stationary dominoes and invalidates on pose or view change', () => {
    const vp = createBoardViewport(400, 320);
    const cache = createDominoProjectionCache();
    const still = new DominoBody(1, { x: 0, z: -1, yaw: 0, color: 0 });
    const falling = new DominoBody(2, { x: 0, z: 1, yaw: 0, color: 1 });

    const first = projectDominoesCached([falling, still], vp, false, cache);
    expect(first).toEqual(projectAllDominoes([falling, still], vp));

    falling.angle = 0.45;
    const second = projectDominoesCached([falling, still], vp, false, cache);
    expect(second[0]).toBe(first[0]);
    expect(second[1]).not.toBe(first[1]);
    expect(second[1]).toEqual(projectDominoBody(falling, vp));

    falling.sign = -1;
    const flipped = projectDominoesCached([falling, still], vp, false, cache);
    expect(flipped[0]).toBe(first[0]);
    expect(flipped[1]).not.toBe(second[1]);

    const afterThemeChange = projectDominoesCached([falling, still], vp, true, cache);
    expect(afterThemeChange[0]).not.toBe(first[0]);

    const zoomed = fitBoardViewport(400, 320, [
      { x: 0, z: 0 },
      { x: 9, z: 0 },
    ]);
    const afterZoom = projectDominoesCached([falling, still], zoomed, true, cache);
    expect(afterZoom[0]).not.toBe(afterThemeChange[0]);
    expect(afterZoom).toEqual(projectAllDominoes([falling, still], zoomed));
  });
});
