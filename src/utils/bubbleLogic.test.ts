import {
  ensureMinimumBubbles,
  stepBubbles,
  spawnBubbles,
  Bubble,
  createBubble,
  findBubbleAtPoint,
} from './bubbleLogic';

const sequenceRng = (values: number[]) => {
  let index = 0;
  return () => {
    const value = values[index % values.length];
    index += 1;
    return value;
  };
};

describe('bubbleLogic', () => {
  it('ensures at least the minimum number of bubbles', () => {
    const bubbles = ensureMinimumBubbles([], 2, 300, 400, 10, sequenceRng([0.2, 0.4, 0.6]));
    expect(bubbles).toHaveLength(2);
  });

  it('respects max bubble cap while enforcing minimum', () => {
    const bubbles = ensureMinimumBubbles([], 4, 300, 400, 2, sequenceRng([0.1]));
    expect(bubbles).toHaveLength(2);
  });

  it('places immediately playable bubbles on the board while scheduled bubbles still enter from above', () => {
    const [initial] = ensureMinimumBubbles([], 1, 300, 400, 2, () => 0.5);
    const [scheduled] = spawnBubbles([], 1, 300, 400, () => 0.5);

    expect(initial.y - initial.radius).toBeGreaterThanOrEqual(0);
    expect(scheduled.y + scheduled.radius).toBeLessThan(0);
  });

  it('targets the frontmost visible circle before considering a nearby bubble’s padded target', () => {
    const bubble = { ...createBubble(300, 400, () => 0.5), x: 80, y: 80, radius: 20 };
    const overlap = { ...bubble, id: 'overlap', x: 110 };
    const hidden = { ...bubble, id: 'hidden', y: -21 };

    expect(findBubbleAtPoint([bubble, overlap], { x: 95, y: 80 }, 300, 400)).toBe(overlap);
    expect(findBubbleAtPoint([bubble, overlap], { x: 85, y: 80 }, 300, 400)).toBe(bubble);
    expect(findBubbleAtPoint([bubble, overlap], { x: 103, y: 105 }, 300, 400)).toBe(overlap);
    expect(findBubbleAtPoint([hidden], { x: 80, y: 0 }, 300, 400)).toBeUndefined();
  });

  it('can spawn a bubble lower in the field with a smaller initial size', () => {
    const fieldHeight = 400;
    const [bubble] = ensureMinimumBubbles(
      [],
      1,
      300,
      fieldHeight,
      3,
      sequenceRng([0.5, 0.2, 0.3, 0.4, 0.7]),
    );
    expect(bubble.y).toBeGreaterThanOrEqual(fieldHeight * 0.22);
    expect(bubble.y).toBeLessThanOrEqual(fieldHeight * 0.62);
    expect(bubble.radius).toBeLessThan(bubble.targetRadius);
    expect(bubble.growthPerSecond).toBeGreaterThan(0);
  });

  it('removes bubbles that leave the bottom of the field', () => {
    const input: Bubble[] = [
      {
        id: 'keep',
        x: 50,
        y: 10,
        radius: 20,
        targetRadius: 20,
        growthPerSecond: 0,
        speed: 30,
        color: '#A8D8EA',
        opacity: 0.5,
      },
      {
        id: 'drop',
        x: 50,
        y: 155,
        radius: 20,
        targetRadius: 20,
        growthPerSecond: 0,
        speed: 30,
        color: '#FFB6C1',
        opacity: 0.5,
      },
    ];

    const result = stepBubbles(input, 1 / 24, 120);
    expect(result.map((bubble) => bubble.id)).toEqual(['keep']);
  });

  it('grows bubble radius gradually while moving', () => {
    const input: Bubble[] = [
      {
        id: 'growing',
        x: 120,
        y: 120,
        radius: 10,
        targetRadius: 20,
        growthPerSecond: 12,
        speed: 24,
        color: '#A8D8EA',
        opacity: 0.5,
      },
    ];

    const [result] = stepBubbles(input, 1 / 24, 400);
    expect(result.radius).toBeGreaterThan(10);
    expect(result.radius).toBeLessThanOrEqual(20);
    expect(result.y).toBeGreaterThan(120);
  });

  it('handles negative deltaSeconds in stepBubbles', () => {
    const input: Bubble[] = [
      {
        id: 'test',
        x: 50,
        y: 50,
        radius: 20,
        targetRadius: 20,
        growthPerSecond: 10,
        speed: 30,
        color: '#A8D8EA',
        opacity: 0.5,
      },
    ];

    const [result] = stepBubbles(input, -1, 400);
    expect(result.y).toBe(50);
    expect(result.radius).toBe(20);
  });

  it('caps deltaSeconds at maximum in stepBubbles', () => {
    const input: Bubble[] = [
      {
        id: 'test',
        x: 50,
        y: 50,
        radius: 20,
        targetRadius: 100,
        growthPerSecond: 1000,
        speed: 1000,
        color: '#A8D8EA',
        opacity: 0.5,
      },
    ];

    const [result] = stepBubbles(input, 10, 400);
    expect(result.y).toBeGreaterThan(50);
    expect(result.y).toBeLessThan(500);
  });
});
