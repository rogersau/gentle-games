import type { QuietShadowsShelfSize } from '../games/settings';

/**
 * Curated silhouette-friendly pictures from `src/assets/game-pictures/index.ts`.
 * Every item belongs to a `silhouetteGroup` so two items with similar outlines
 * (e.g. banana & moon, crab & lobster, giraffe & flamingo) never share a shelf.
 */
export const QUIET_SHADOWS_POOL = [
  { id: 'turtle', name: 'turtle', silhouetteGroup: 'domed-walker' },
  { id: 'hedgehog', name: 'hedgehog', silhouetteGroup: 'domed-walker' },
  { id: 'snail', name: 'snail', silhouetteGroup: 'spiral-shell' },
  { id: 'owl', name: 'owl', silhouetteGroup: 'perched-bird' },
  { id: 'duck', name: 'duck', silhouetteGroup: 'water-bird' },
  { id: 'swan', name: 'swan', silhouetteGroup: 'water-bird' },
  { id: 'flamingo', name: 'flamingo', silhouetteGroup: 'long-neck' },
  { id: 'giraffe', name: 'giraffe', silhouetteGroup: 'long-neck' },
  { id: 'dino', name: 'dino', silhouetteGroup: 'long-neck' },
  { id: 'butterfly', name: 'butterfly', silhouetteGroup: 'winged-wide' },
  { id: 'airplane', name: 'airplane', silhouetteGroup: 'winged-wide' },
  { id: 'helicopter', name: 'helicopter', silhouetteGroup: 'rotor-craft' },
  { id: 'whale', name: 'whale', silhouetteGroup: 'sea-tail' },
  { id: 'dolphin', name: 'dolphin', silhouetteGroup: 'sea-tail' },
  { id: 'octopus', name: 'octopus', silhouetteGroup: 'tentacles' },
  { id: 'crab', name: 'crab', silhouetteGroup: 'clawed-sea' },
  { id: 'lobster', name: 'lobster', silhouetteGroup: 'clawed-sea' },
  { id: 'bunny', name: 'bunny', silhouetteGroup: 'long-ears' },
  { id: 'fox', name: 'fox', silhouetteGroup: 'tailed-mammal' },
  { id: 'cat', name: 'cat', silhouetteGroup: 'tailed-mammal' },
  { id: 'koala', name: 'koala', silhouetteGroup: 'round-bear' },
  { id: 'teddy', name: 'teddy', silhouetteGroup: 'round-bear' },
  { id: 'frog', name: 'frog', silhouetteGroup: 'crouched-animal' },
  { id: 'unicorn', name: 'unicorn', silhouetteGroup: 'horned-horse' },
  { id: 'car', name: 'car', silhouetteGroup: 'road-vehicle' },
  { id: 'bus', name: 'bus', silhouetteGroup: 'road-vehicle' },
  { id: 'train', name: 'train', silhouetteGroup: 'rail-farm-vehicle' },
  { id: 'tractor', name: 'tractor', silhouetteGroup: 'rail-farm-vehicle' },
  { id: 'bike', name: 'bike', silhouetteGroup: 'two-wheels' },
  { id: 'boat', name: 'boat', silhouetteGroup: 'boat' },
  { id: 'house', name: 'house', silhouetteGroup: 'building' },
  { id: 'castle', name: 'castle', silhouetteGroup: 'building' },
  { id: 'watering-can', name: 'watering-can', silhouetteGroup: 'spout-handle' },
  { id: 'trowel', name: 'trowel', silhouetteGroup: 'tapered-cone' },
  { id: 'carrot', name: 'carrot', silhouetteGroup: 'tapered-cone' },
  { id: 'guitar', name: 'guitar', silhouetteGroup: 'string-instrument' },
  { id: 'trumpet', name: 'trumpet', silhouetteGroup: 'horn-instrument' },
  { id: 'drum', name: 'drum', silhouetteGroup: 'box-with-top' },
  { id: 'gift', name: 'gift', silhouetteGroup: 'box-with-top' },
  { id: 'apple', name: 'apple', silhouetteGroup: 'teardrop-fruit' },
  { id: 'pear', name: 'pear', silhouetteGroup: 'teardrop-fruit' },
  { id: 'strawberry', name: 'strawberry', silhouetteGroup: 'teardrop-fruit' },
  { id: 'acorn', name: 'acorn', silhouetteGroup: 'teardrop-fruit' },
  { id: 'pine-cone', name: 'pine-cone', silhouetteGroup: 'teardrop-fruit' },
  { id: 'banana', name: 'banana', silhouetteGroup: 'crescent' },
  { id: 'moon', name: 'moon', silhouetteGroup: 'crescent' },
  { id: 'sun', name: 'sun', silhouetteGroup: 'radial-bloom' },
  { id: 'flower', name: 'flower', silhouetteGroup: 'radial-bloom' },
  { id: 'star', name: 'star', silhouetteGroup: 'pointed-star' },
  { id: 'snowflake', name: 'snowflake', silhouetteGroup: 'pointed-star' },
  { id: 'cloud', name: 'cloud', silhouetteGroup: 'sky-arc' },
  { id: 'rainbow', name: 'rainbow', silhouetteGroup: 'sky-arc' },
  { id: 'leaf', name: 'leaf', silhouetteGroup: 'leaf' },
  { id: 'balloon', name: 'balloon', silhouetteGroup: 'floating-string' },
  { id: 'kite', name: 'kite', silhouetteGroup: 'floating-string' },
  { id: 'hat', name: 'hat', silhouetteGroup: 'dome-shape' },
  { id: 'bell', name: 'bell', silhouetteGroup: 'dome-shape' },
  { id: 'beehive', name: 'beehive', silhouetteGroup: 'dome-shape' },
  { id: 'sock', name: 'sock', silhouetteGroup: 'footwear' },
  { id: 'shoe', name: 'shoe', silhouetteGroup: 'footwear' },
  { id: 'mitten', name: 'mitten', silhouetteGroup: 'mitten' },
  { id: 'dress', name: 'dress', silhouetteGroup: 'garment' },
  { id: 'coat', name: 'coat', silhouetteGroup: 'garment' },
  { id: 'hourglass', name: 'hourglass', silhouetteGroup: 'hourglass' },
  { id: 'alarm-clock', name: 'alarm-clock', silhouetteGroup: 'clock' },
] as const;

export type QuietShadowsItem = (typeof QUIET_SHADOWS_POOL)[number];
export type QuietShadowsItemName = QuietShadowsItem['name'];
export type QuietShadowsSilhouetteGroup = QuietShadowsItem['silhouetteGroup'];

export interface QuietShadowsRound {
  readonly shadows: readonly QuietShadowsItem[];
  readonly cards: readonly QuietShadowsItem[];
}

const clampUnitRandom = (value: number): number => {
  if (!Number.isFinite(value) || value < 0) return 0;
  if (value >= 1) return 1 - Number.EPSILON;
  return value;
};

export const shuffleWithRandom = <T>(
  items: readonly T[],
  random: () => number = Math.random,
): T[] => {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = Math.floor(clampUnitRandom(random()) * (i + 1));
    const current = result[i];
    result[i] = result[j];
    result[j] = current;
  }
  return result;
};

const pickDistinctSilhouetteItems = (
  candidates: readonly QuietShadowsItem[],
  count: number,
  usedGroups: Set<string>,
  usedIds: Set<string>,
): QuietShadowsItem[] => {
  const picked: QuietShadowsItem[] = [];
  for (const item of candidates) {
    if (picked.length >= count) break;
    if (usedIds.has(item.id) || usedGroups.has(item.silhouetteGroup)) continue;
    usedIds.add(item.id);
    usedGroups.add(item.silhouetteGroup);
    picked.push(item);
  }
  return picked;
};

/**
 * Create a calm shelf round with `shelfSize` unmistakable silhouettes.
 * - Never puts two items from the same `silhouetteGroup` on the same shelf.
 * - Prefers items not shown on the immediately preceding shelf.
 * - Shuffles the bottom tray cards so they are never aligned straight under their shadows.
 */
export const createQuietShadowsRound = (
  shelfSize: QuietShadowsShelfSize = 3,
  previousItemIds: readonly string[] = [],
  random: () => number = Math.random,
): QuietShadowsRound => {
  const previousSet = new Set(previousItemIds);
  const shuffledPool = shuffleWithRandom(QUIET_SHADOWS_POOL, random);
  const freshCandidates = shuffledPool.filter((item) => !previousSet.has(item.id));
  const usedGroups = new Set<string>();
  const usedIds = new Set<string>();

  const shadows = pickDistinctSilhouetteItems(freshCandidates, shelfSize, usedGroups, usedIds);
  if (shadows.length < shelfSize) {
    const fallback = pickDistinctSilhouetteItems(
      shuffledPool,
      shelfSize - shadows.length,
      usedGroups,
      usedIds,
    );
    shadows.push(...fallback);
  }

  let cards = shuffleWithRandom(shadows, random);
  const aligned = cards.length > 1 && cards.every((item, index) => item.id === shadows[index].id);
  if (aligned) {
    cards = [...cards.slice(1), cards[0]];
  }

  return { shadows, cards };
};

export const isQuietShadowsMatch = (shadowId: string, cardId: string): boolean =>
  shadowId === cardId;

export const isShelfComplete = (
  round: QuietShadowsRound,
  matchedIds: readonly string[],
): boolean => {
  if (round.shadows.length === 0) return false;
  const matched = new Set(matchedIds);
  return round.shadows.every((item) => matched.has(item.id));
};

export const getNextUnmatchedId = (
  round: QuietShadowsRound,
  matchedIds: readonly string[],
): QuietShadowsItemName | null => {
  const matched = new Set(matchedIds);
  return round.shadows.find((item) => !matched.has(item.id))?.id ?? null;
};

/**
 * Pick which item id a hint should illuminate:
 * - If the child selected an unmatched card, highlight its matching shadow.
 * - If the child selected an unmatched shadow, highlight its matching card.
 * - Otherwise highlight the next unmatched pair on the shelf.
 */
export const resolveHintTarget = (
  round: QuietShadowsRound,
  matchedIds: readonly string[],
  selectedCardId: QuietShadowsItemName | null,
  selectedShadowId: QuietShadowsItemName | null,
): QuietShadowsItemName | null => {
  const matched = new Set(matchedIds);
  const shelfIds = new Set<string>(round.shadows.map((item) => item.id));
  if (selectedCardId && shelfIds.has(selectedCardId) && !matched.has(selectedCardId)) {
    return selectedCardId;
  }
  if (selectedShadowId && shelfIds.has(selectedShadowId) && !matched.has(selectedShadowId)) {
    return selectedShadowId;
  }
  return getNextUnmatchedId(round, matchedIds);
};
