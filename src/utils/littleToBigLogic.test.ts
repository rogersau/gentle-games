import { DEFAULT_GAME_SETTINGS, sanitizeGameSettings } from '../games/settings';
import {
  canPlaceItemInSlot,
  createLittleToBigRound,
  getExpectedRanks,
  getNextOpenSlotIndex,
  getNextTheme,
  getUnplacedItems,
  isItemPlaced,
  isLineupComplete,
  LITTLE_TO_BIG_COUNTS,
  LITTLE_TO_BIG_THEMES,
  placeItemInSlot,
  resolveGuidedHintTarget,
  SIZE_SCALES,
  undoLastPlacement,
} from './littleToBigLogic';

describe('littleToBigLogic', () => {
  it('defines unmistakably separated visual scale steps for 3, 4, and 5 items', () => {
    for (const count of LITTLE_TO_BIG_COUNTS) {
      const scales = SIZE_SCALES[count];
      expect(scales).toHaveLength(count);
      expect(scales[scales.length - 1]).toBe(1);
      for (let index = 1; index < scales.length; index += 1) {
        expect(scales[index] - scales[index - 1]).toBeGreaterThanOrEqual(0.14);
      }
    }
  });

  it('builds ascending and descending slot orders and never starts pre-sorted', () => {
    expect(getExpectedRanks(3, 'smallest-first')).toEqual([0, 1, 2]);
    expect(getExpectedRanks(4, 'biggest-first')).toEqual([3, 2, 1, 0]);

    // Constant RNG tries to preserve input order; logic must still guarantee a real shuffle.
    const roundSmallest = createLittleToBigRound({
      itemCount: 3,
      order: 'smallest-first',
      theme: 'pebbles',
      roundId: 1,
      random: () => 0.99,
    });
    expect(roundSmallest.slots.map((slot) => slot.expectedRank)).toEqual([0, 1, 2]);
    expect(roundSmallest.items.map((item) => item.sizeRank)).not.toEqual([0, 1, 2]);
    expect(new Set(roundSmallest.items.map((item) => item.sizeRank))).toEqual(new Set([0, 1, 2]));

    const roundBiggest = createLittleToBigRound({
      itemCount: 4,
      order: 'biggest-first',
      theme: 'blocks',
      roundId: 2,
      random: () => 0.5,
    });
    expect(roundBiggest.slots.map((slot) => slot.expectedRank)).toEqual([3, 2, 1, 0]);
    expect(roundBiggest.slots[0].expectedScale).toBe(1);
    expect(roundBiggest.slots[3].expectedScale).toBe(0.4);
    expect(roundBiggest.items.map((item) => item.sizeRank)).not.toEqual([3, 2, 1, 0]);
  });

  it('places matching pieces, rejects mismatches, supports Undo, and detects completion', () => {
    let round = createLittleToBigRound({
      itemCount: 3,
      order: 'smallest-first',
      theme: 'trees',
      roundId: 1,
      random: () => 0.25,
    });

    const smallestId = 'r1-size-0';
    const mediumId = 'r1-size-1';
    const biggestId = 'r1-size-2';

    expect(canPlaceItemInSlot(round, biggestId, 0)).toBe(false);
    const mismatch = placeItemInSlot(round, biggestId, 0);
    expect(mismatch.matched).toBe(false);
    expect(mismatch.round).toBe(round);

    const first = placeItemInSlot(round, smallestId, 0);
    expect(first.matched).toBe(true);
    round = first.round;
    expect(isItemPlaced(round, smallestId)).toBe(true);
    expect(getUnplacedItems(round)).toHaveLength(2);
    expect(getNextOpenSlotIndex(round)).toBe(1);
    expect(isLineupComplete(round)).toBe(false);

    // Cannot place into an already-occupied slot or reuse an already-placed item.
    expect(canPlaceItemInSlot(round, smallestId, 0)).toBe(false);
    expect(canPlaceItemInSlot(round, mediumId, 0)).toBe(false);

    // Undo restores the last placed piece back to the tray.
    round = undoLastPlacement(round);
    expect(isItemPlaced(round, smallestId)).toBe(false);
    expect(getUnplacedItems(round)).toHaveLength(3);
    expect(getNextOpenSlotIndex(round)).toBe(0);
    expect(undoLastPlacement(round)).toBe(round);

    // Complete all three slots in any order.
    round = placeItemInSlot(round, biggestId, 2).round;
    round = placeItemInSlot(round, smallestId, 0).round;
    round = placeItemInSlot(round, mediumId, 1).round;
    expect(isLineupComplete(round)).toBe(true);
    expect(getNextOpenSlotIndex(round)).toBeNull();
  });

  it('cycles smoothly across all six Montessori object sets', () => {
    let current = LITTLE_TO_BIG_THEMES[0];
    const visited = [current];
    for (let step = 1; step < LITTLE_TO_BIG_THEMES.length; step += 1) {
      current = getNextTheme(current);
      visited.push(current);
    }
    expect(visited).toEqual([...LITTLE_TO_BIG_THEMES]);
    expect(getNextTheme(current)).toBe(LITTLE_TO_BIG_THEMES[0]);
  });

  it('resolves guided hint targets from selection, mismatch rank, or next open slot', () => {
    let round = createLittleToBigRound({
      itemCount: 3,
      order: 'smallest-first',
      theme: 'cups',
      roundId: 1,
      random: () => 0.1,
    });

    // Selected item points to its matching slot.
    expect(resolveGuidedHintTarget(round, 'r1-size-2', null, null)).toEqual({
      itemId: 'r1-size-2',
      slotIndex: 2,
    });

    // Selected open slot points to its matching unplaced item.
    expect(resolveGuidedHintTarget(round, null, 1, null)).toEqual({
      itemId: 'r1-size-1',
      slotIndex: 1,
    });

    // Preferred rank (e.g., from a recent mismatch) takes priority when nothing is selected.
    expect(resolveGuidedHintTarget(round, null, null, 2)).toEqual({
      itemId: 'r1-size-2',
      slotIndex: 2,
    });

    // Otherwise defaults to the next open slot left-to-right.
    round = placeItemInSlot(round, 'r1-size-0', 0).round;
    expect(resolveGuidedHintTarget(round, null, null, null)).toEqual({
      itemId: 'r1-size-1',
      slotIndex: 1,
    });

    // Completed lineup returns null.
    round = placeItemInSlot(round, 'r1-size-1', 1).round;
    round = placeItemInSlot(round, 'r1-size-2', 2).round;
    expect(resolveGuidedHintTarget(round, null, null, null)).toBeNull();
  });

  it('defaults and sanitizes little-to-big game settings cleanly', () => {
    expect(DEFAULT_GAME_SETTINGS['little-to-big']).toEqual({
      itemCount: 3,
      order: 'smallest-first',
    });

    expect(
      sanitizeGameSettings({
        'little-to-big': { itemCount: 5, order: 'biggest-first' },
      })['little-to-big'],
    ).toEqual({
      itemCount: 5,
      order: 'biggest-first',
    });

    expect(
      sanitizeGameSettings({
        'little-to-big': { itemCount: 9, order: 'random' },
      })['little-to-big'],
    ).toEqual({
      itemCount: 3,
      order: 'smallest-first',
    });
  });
});
