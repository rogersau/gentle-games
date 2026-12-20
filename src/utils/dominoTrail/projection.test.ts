import { DOMINO_HEIGHT } from './path';
import { DominoBody } from './physics';
import {
  createBoardViewport,
  projectAllDominoes,
  projectDominoBody,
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
});
