import { track } from './path';
import { DominoSimulation } from './physics';

describe('DominoSimulation physics', () => {
  it('cascades a straight trail cleanly and shingles tiles against neighbors', () => {
    const tiles = track(
      [
        { x: -2.5, z: 0 },
        { x: 2.5, z: 0 },
      ],
      [],
      0,
    );
    expect(tiles.length).toBeGreaterThanOrEqual(8);

    const sim = new DominoSimulation(tiles);
    const hitIds: number[] = [];
    sim.onHit = (body) => hitIds.push(body.id);

    const started = sim.pushNextUpright();
    expect(started).not.toBeNull();
    expect(sim.hasActive()).toBe(true);

    // Step simulation until settled (max 4 seconds simulated time)
    for (let i = 0; i < 480 && sim.hasActive(); i++) {
      sim.step(1 / 120);
    }

    expect(sim.hasActive()).toBe(false);
    expect(sim.bodies.every((b) => b.state === 'fallen')).toBe(true);
    expect(hitIds.length).toBe(sim.bodies.length);

    // Earlier dominoes rest shingled against their neighbors (< pi/2), while the final one lies flat
    const shingled = sim.bodies.slice(0, -1).some((b) => b.angle < Math.PI / 2 - 0.1);
    expect(shingled).toBe(true);
  });

  it('stands all dominoes cleanly back up on reset', () => {
    const tiles = track(
      [
        { x: -1.5, z: 0 },
        { x: 1.5, z: 0 },
      ],
      [],
      1,
    );
    const sim = new DominoSimulation(tiles);
    sim.pushNextUpright();
    for (let i = 0; i < 120; i++) {
      sim.step(1 / 120);
    }
    expect(sim.hasAnyFallenOrFalling()).toBe(true);

    sim.reset();
    expect(sim.hasActive()).toBe(false);
    expect(sim.hasAnyFallenOrFalling()).toBe(false);
    expect(sim.bodies.every((b) => b.state === 'upright' && b.angle === 0)).toBe(true);
  });
});
