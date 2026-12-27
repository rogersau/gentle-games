import { sanitizeGameSettings } from '../games/settings';
import {
  CONSTELLATIONS,
  MAX_FREE_STARS,
  clampToSky,
  computeConstellationFrame,
  createFourPointStarPath,
  createFreeStar,
  evaluateStarTap,
  findOpenStarPosition,
  getConnectedSegments,
  getConstellationById,
  getConstellationProgress,
  getNextConstellationIndex,
  getStarChimeNote,
  isConstellationComplete,
  minimumPairwiseStarDistance,
  projectConstellationStars,
  stepBackStar,
} from './starDotsLogic';

describe('starDotsLogic', () => {
  it('defines at least 8 unique constellations with 6 to 10 well-spaced stars each', () => {
    expect(CONSTELLATIONS.length).toBeGreaterThanOrEqual(8);
    const ids = new Set(CONSTELLATIONS.map((c) => c.id));
    expect(ids.size).toBe(CONSTELLATIONS.length);

    for (const constellation of CONSTELLATIONS) {
      expect(constellation.stars.length).toBeGreaterThanOrEqual(6);
      expect(constellation.stars.length).toBeLessThanOrEqual(10);
      expect(constellation.silhouettePath).toMatch(/^M /);

      for (const star of constellation.stars) {
        expect(star.x).toBeGreaterThanOrEqual(0.1);
        expect(star.x).toBeLessThanOrEqual(0.9);
        expect(star.y).toBeGreaterThanOrEqual(0.1);
        expect(star.y).toBeLessThanOrEqual(0.9);
      }

      // Even on a compact phone canvas, star centres stay comfortably clear of crowding.
      expect(minimumPairwiseStarDistance(constellation, 300, 240)).toBeGreaterThanOrEqual(42);
      expect(minimumPairwiseStarDistance(constellation, 360, 280)).toBeGreaterThanOrEqual(52);
    }
  });

  it('projects constellation points uniformly across portrait and landscape skies', () => {
    const portraitFrame = computeConstellationFrame(320, 280);
    const landscapeFrame = computeConstellationFrame(680, 360);

    expect(portraitFrame.width / portraitFrame.height).toBeCloseTo(1.2, 2);
    expect(landscapeFrame.width / landscapeFrame.height).toBeCloseTo(1.2, 2);

    const moon = getConstellationById('moon');
    const projected = projectConstellationStars(moon, 320, 280);
    expect(projected).toHaveLength(moon.stars.length);
    for (const point of projected) {
      expect(point.x).toBeGreaterThan(0);
      expect(point.x).toBeLessThan(320);
      expect(point.y).toBeGreaterThan(0);
      expect(point.y).toBeLessThan(280);
    }
  });

  it('builds connected segments sequentially and closes the loop only upon completion', () => {
    const points = [
      { x: 10, y: 10 },
      { x: 50, y: 10 },
      { x: 30, y: 50 },
    ];

    expect(getConnectedSegments(points, 0, true)).toEqual([]);
    expect(getConnectedSegments(points, 1, true)).toEqual([]);
    expect(getConnectedSegments(points, 2, true)).toHaveLength(1);
    expect(getConnectedSegments(points, 3, true)).toHaveLength(3);
    expect(getConnectedSegments(points, 3, false)).toHaveLength(2);
  });

  it('evaluates sequential taps gently, ignores out-of-order taps, and supports undo', () => {
    expect(evaluateStarTap(2, 0, 7)).toEqual({
      accepted: false,
      nextConnectedCount: 0,
      completed: false,
      expectedIndex: 0,
    });

    expect(evaluateStarTap(0, 0, 7)).toEqual({
      accepted: true,
      nextConnectedCount: 1,
      completed: false,
      expectedIndex: 1,
    });

    expect(evaluateStarTap(6, 6, 7)).toEqual({
      accepted: true,
      nextConnectedCount: 7,
      completed: true,
      expectedIndex: 7,
    });

    expect(evaluateStarTap(0, 7, 7)).toEqual({
      accepted: false,
      nextConnectedCount: 7,
      completed: true,
      expectedIndex: 7,
    });

    expect(stepBackStar(0)).toBe(0);
    expect(stepBackStar(4)).toBe(3);
    expect(getConstellationProgress(3, 6)).toBe(0.5);
    expect(isConstellationComplete(6, 6)).toBe(true);
    expect(isConstellationComplete(5, 6)).toBe(false);
  });

  it('cycles constellations cleanly and resolves gentle pentatonic chime notes', () => {
    expect(getNextConstellationIndex(0)).toBe(1);
    expect(getNextConstellationIndex(CONSTELLATIONS.length - 1)).toBe(0);
    expect(getNextConstellationIndex(-1)).toBe(0);

    const firstNote = getStarChimeNote(0);
    const wrappedNote = getStarChimeNote(12);
    expect(firstNote.barIndex).toBe(0);
    expect(firstNote.frequency).toBeGreaterThan(200);
    expect(wrappedNote.barIndex).toBe(0);
    expect(wrappedNote.frequency).toBeGreaterThan(200);
  });

  it('clamps, places, and finds open sky positions for Free sky stars', () => {
    expect(clampToSky({ x: -12, y: 999 }, 320, 260, 24)).toEqual({ x: 24, y: 236 });
    const first = createFreeStar(120, 110, 0, 320, 260);
    expect(first.x).toBe(120);
    expect(first.y).toBe(110);

    const open = findOpenStarPosition([first], 320, 260);
    expect(open.x).toBeGreaterThanOrEqual(24);
    expect(open.x).toBeLessThanOrEqual(296);
    expect(Math.hypot(open.x - first.x, open.y - first.y)).toBeGreaterThan(30);

    expect(createFourPointStarPath(50, 50, 10, 4)).toMatch(/^M .* Z$/);
    expect(MAX_FREE_STARS).toBeGreaterThanOrEqual(12);
  });

  it('sanitizes star-dots game settings safely', () => {
    expect(sanitizeGameSettings(undefined)['star-dots']).toEqual({ labelMode: 'numbers' });
    expect(sanitizeGameSettings({ 'star-dots': { labelMode: 'dots' } })['star-dots']).toEqual({
      labelMode: 'dots',
    });
    expect(sanitizeGameSettings({ 'star-dots': { labelMode: 'invalid' } })['star-dots']).toEqual({
      labelMode: 'numbers',
    });
  });
});
