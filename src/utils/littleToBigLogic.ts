import type { LittleToBigCount, LittleToBigOrder } from '../games/settings';

export type LittleToBigThemeId = 'pebbles' | 'blocks' | 'trees' | 'cups' | 'bears' | 'turtles';

export type LittleToBigSizeWord = 'tiny' | 'little' | 'medium' | 'big' | 'biggest';

export const LITTLE_TO_BIG_THEMES: readonly LittleToBigThemeId[] = [
  'pebbles',
  'blocks',
  'trees',
  'cups',
  'bears',
  'turtles',
];

export const LITTLE_TO_BIG_COUNTS: readonly LittleToBigCount[] = [3, 4, 5];

export const LITTLE_TO_BIG_ORDERS: readonly LittleToBigOrder[] = [
  'smallest-first',
  'biggest-first',
];

/**
 * Unmistakable visual scale steps for each item count so adjacent sizes are
 * immediately clear by shape alone, including in Stone (low-colour) mode.
 */
export const SIZE_SCALES: Record<LittleToBigCount, readonly number[]> = {
  3: [0.44, 0.72, 1.0],
  4: [0.4, 0.58, 0.78, 1.0],
  5: [0.36, 0.5, 0.66, 0.82, 1.0],
};

const SIZE_WORDS: Record<LittleToBigCount, readonly LittleToBigSizeWord[]> = {
  3: ['little', 'medium', 'big'],
  4: ['tiny', 'little', 'big', 'biggest'],
  5: ['tiny', 'little', 'medium', 'big', 'biggest'],
};

export interface LittleToBigItem {
  readonly id: string;
  /** 0 = smallest piece, itemCount - 1 = largest piece. */
  readonly sizeRank: number;
  /** Visual scale ratio in (0, 1]. */
  readonly scale: number;
  readonly sizeWord: LittleToBigSizeWord;
}

export interface LittleToBigSlot {
  readonly index: number;
  /** Expected item sizeRank for this slot. */
  readonly expectedRank: number;
  /** Expected visual scale ratio for the slot's recessed size outline. */
  readonly expectedScale: number;
  readonly expectedSizeWord: LittleToBigSizeWord;
  /** Placed item id, or null while open. */
  readonly placedItemId: string | null;
}

export interface LittleToBigPlacementRecord {
  readonly slotIndex: number;
  readonly itemId: string;
}

export interface LittleToBigRound {
  readonly id: number;
  readonly theme: LittleToBigThemeId;
  readonly itemCount: LittleToBigCount;
  readonly order: LittleToBigOrder;
  /** Shuffled pieces waiting in the bottom tray. */
  readonly items: readonly LittleToBigItem[];
  /** Ordered recessed slots across the top tray. */
  readonly slots: readonly LittleToBigSlot[];
  /** Placement history stack for Undo. */
  readonly history: readonly LittleToBigPlacementRecord[];
}

export interface CreateLittleToBigRoundOptions {
  itemCount: LittleToBigCount;
  order: LittleToBigOrder;
  theme?: LittleToBigThemeId;
  roundId?: number;
  random?: () => number;
}

export interface LittleToBigPlacementResult {
  readonly matched: boolean;
  readonly round: LittleToBigRound;
}

export interface LittleToBigHintTarget {
  readonly itemId: string;
  readonly slotIndex: number;
}

const MAX_SHUFFLE_ATTEMPTS = 6;

const clampUnitRandom = (value: number): number => {
  if (!Number.isFinite(value)) return 0;
  return Math.min(0.999999, Math.max(0, value));
};

export const getSizeWord = (sizeRank: number, itemCount: LittleToBigCount): LittleToBigSizeWord => {
  const words = SIZE_WORDS[itemCount];
  const clampedIndex = Math.max(0, Math.min(words.length - 1, Math.floor(sizeRank)));
  return words[clampedIndex];
};

export const getExpectedRanks = (
  itemCount: LittleToBigCount,
  order: LittleToBigOrder,
): readonly number[] => {
  const ascending = Array.from({ length: itemCount }, (_, index) => index);
  return order === 'biggest-first' ? ascending.toReversed() : ascending;
};

export const getNextTheme = (current: LittleToBigThemeId): LittleToBigThemeId => {
  const index = LITTLE_TO_BIG_THEMES.indexOf(current);
  if (index < 0) return LITTLE_TO_BIG_THEMES[0];
  return LITTLE_TO_BIG_THEMES[(index + 1) % LITTLE_TO_BIG_THEMES.length];
};

const matchesExpectedOrder = (
  items: readonly LittleToBigItem[],
  expectedRanks: readonly number[],
): boolean =>
  items.length === expectedRanks.length &&
  items.every((item, index) => item.sizeRank === expectedRanks[index]);

export const shuffleTrayItems = (
  items: readonly LittleToBigItem[],
  expectedRanks: readonly number[],
  random: () => number = Math.random,
): LittleToBigItem[] => {
  if (items.length <= 1) return [...items];

  let candidate = [...items];
  for (let attempt = 0; attempt < MAX_SHUFFLE_ATTEMPTS; attempt += 1) {
    candidate = [...items];
    for (let i = candidate.length - 1; i > 0; i -= 1) {
      const j = Math.floor(clampUnitRandom(random()) * (i + 1));
      const tmp = candidate[i];
      candidate[i] = candidate[j];
      candidate[j] = tmp;
    }
    if (!matchesExpectedOrder(candidate, expectedRanks)) {
      return candidate;
    }
  }

  // Deterministic fallback when the RNG produces the target order repeatedly.
  return [...candidate.slice(1), candidate[0]];
};

export const createLittleToBigRound = ({
  itemCount,
  order,
  theme = 'pebbles',
  roundId = 1,
  random = Math.random,
}: CreateLittleToBigRoundOptions): LittleToBigRound => {
  const scales = SIZE_SCALES[itemCount];
  const expectedRanks = getExpectedRanks(itemCount, order);

  const orderedItems: LittleToBigItem[] = scales.map((scale, sizeRank) => ({
    id: `r${roundId}-size-${sizeRank}`,
    sizeRank,
    scale,
    sizeWord: getSizeWord(sizeRank, itemCount),
  }));

  const slots: LittleToBigSlot[] = expectedRanks.map((expectedRank, index) => ({
    index,
    expectedRank,
    expectedScale: scales[expectedRank],
    expectedSizeWord: getSizeWord(expectedRank, itemCount),
    placedItemId: null,
  }));

  return {
    id: roundId,
    theme,
    itemCount,
    order,
    items: shuffleTrayItems(orderedItems, expectedRanks, random),
    slots,
    history: [],
  };
};

export const isItemPlaced = (round: LittleToBigRound, itemId: string): boolean =>
  round.slots.some((slot) => slot.placedItemId === itemId);

export const getUnplacedItems = (round: LittleToBigRound): LittleToBigItem[] =>
  round.items.filter((item) => !isItemPlaced(round, item.id));

export const getNextOpenSlotIndex = (round: LittleToBigRound): number | null => {
  const openSlot = round.slots.find((slot) => slot.placedItemId === null);
  return openSlot ? openSlot.index : null;
};

export const canPlaceItemInSlot = (
  round: LittleToBigRound,
  itemId: string,
  slotIndex: number,
): boolean => {
  const slot = round.slots[slotIndex];
  if (!slot || slot.placedItemId !== null) return false;
  if (isItemPlaced(round, itemId)) return false;

  const item = round.items.find((entry) => entry.id === itemId);
  if (!item) return false;

  return item.sizeRank === slot.expectedRank;
};

export const placeItemInSlot = (
  round: LittleToBigRound,
  itemId: string,
  slotIndex: number,
): LittleToBigPlacementResult => {
  if (!canPlaceItemInSlot(round, itemId, slotIndex)) {
    return { matched: false, round };
  }

  const slots = round.slots.map((slot) =>
    slot.index === slotIndex ? { ...slot, placedItemId: itemId } : slot,
  );
  const history: readonly LittleToBigPlacementRecord[] = [...round.history, { slotIndex, itemId }];

  return {
    matched: true,
    round: {
      ...round,
      slots,
      history,
    },
  };
};

export const undoLastPlacement = (round: LittleToBigRound): LittleToBigRound => {
  if (round.history.length === 0) return round;

  const last = round.history[round.history.length - 1];
  const slots = round.slots.map((slot) =>
    slot.index === last.slotIndex ? { ...slot, placedItemId: null } : slot,
  );

  return {
    ...round,
    slots,
    history: round.history.slice(0, -1),
  };
};

export const isLineupComplete = (round: LittleToBigRound): boolean =>
  round.slots.every((slot) => slot.placedItemId !== null);

export const resolveGuidedHintTarget = (
  round: LittleToBigRound,
  selectedItemId: string | null,
  selectedSlotIndex: number | null,
  preferredRank: number | null = null,
): LittleToBigHintTarget | null => {
  if (isLineupComplete(round)) return null;

  if (selectedItemId && !isItemPlaced(round, selectedItemId)) {
    const selectedItem = round.items.find((entry) => entry.id === selectedItemId);
    if (selectedItem) {
      const matchingSlot = round.slots.find(
        (slot) => slot.placedItemId === null && slot.expectedRank === selectedItem.sizeRank,
      );
      if (matchingSlot) {
        return { itemId: selectedItem.id, slotIndex: matchingSlot.index };
      }
    }
  }

  if (selectedSlotIndex !== null) {
    const selectedSlot = round.slots[selectedSlotIndex];
    if (selectedSlot && selectedSlot.placedItemId === null) {
      const matchingItem = round.items.find(
        (item) => item.sizeRank === selectedSlot.expectedRank && !isItemPlaced(round, item.id),
      );
      if (matchingItem) {
        return { itemId: matchingItem.id, slotIndex: selectedSlot.index };
      }
    }
  }

  if (preferredRank !== null) {
    const preferredSlot = round.slots.find(
      (slot) => slot.placedItemId === null && slot.expectedRank === preferredRank,
    );
    const preferredItem = round.items.find(
      (item) => item.sizeRank === preferredRank && !isItemPlaced(round, item.id),
    );
    if (preferredSlot && preferredItem) {
      return { itemId: preferredItem.id, slotIndex: preferredSlot.index };
    }
  }

  const nextSlotIndex = getNextOpenSlotIndex(round);
  if (nextSlotIndex === null) return null;
  const nextSlot = round.slots[nextSlotIndex];
  const nextItem = round.items.find(
    (item) => item.sizeRank === nextSlot.expectedRank && !isItemPlaced(round, item.id),
  );
  if (!nextItem) return null;

  return { itemId: nextItem.id, slotIndex: nextSlot.index };
};
