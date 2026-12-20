import { Tile, TileType, Difficulty, ANIMALS, MEMORY_SNAP_OBJECTS } from '../types';
import type { MemorySnapPairCount } from '../games/settings';

export type RandomSource = () => number;

export const shuffle = <T>(array: T[], random: RandomSource = Math.random): T[] => {
  const result = [...array];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
};

const MEMORY_SNAP_GRID_CONFIGS: Record<
  MemorySnapPairCount,
  { cols: number; rows: number; pairs: MemorySnapPairCount }
> = {
  2: { cols: 2, rows: 2, pairs: 2 },
  3: { cols: 2, rows: 3, pairs: 3 },
  4: { cols: 2, rows: 4, pairs: 4 },
  6: { cols: 3, rows: 4, pairs: 6 },
  10: { cols: 4, rows: 5, pairs: 10 },
  15: { cols: 5, rows: 6, pairs: 15 },
};

const DIFFICULTY_PAIRS: Record<Difficulty, MemorySnapPairCount> = {
  easy: 6,
  medium: 10,
  hard: 15,
};

export const getMemorySnapGridConfig = (pairCount: MemorySnapPairCount) =>
  MEMORY_SNAP_GRID_CONFIGS[pairCount];

export const calculateMemorySnapBoardSize = (
  viewport: { width: number; height: number },
  pairCount: MemorySnapPairCount,
  bottomInset = 0,
) => {
  const { cols, rows } = getMemorySnapGridConfig(pairCount);
  const width = Math.min(Math.max(viewport.width - 32, 1), 640);
  const height = Math.max(viewport.height - 220 - bottomInset, 1);
  const tileSize = Math.max(
    1,
    Math.floor(Math.min((width - cols * 8) / cols, Math.max(48, (height - rows * 8) / rows))),
  );

  return {
    cols,
    rows,
    tileSize,
    width: cols * (tileSize + 8),
    height: rows * (tileSize + 8),
  };
};

export const getGridConfig = (
  difficulty: Difficulty,
): { cols: number; rows: number; pairs: number } => {
  return MEMORY_SNAP_GRID_CONFIGS[DIFFICULTY_PAIRS[difficulty]];
};

export const generateTiles = (
  difficultyOrPairCount: Difficulty | MemorySnapPairCount,
  theme: 'animals' | 'shapes' | 'mixed',
  random: RandomSource = Math.random,
): Tile[] => {
  const pairCount =
    typeof difficultyOrPairCount === 'number'
      ? difficultyOrPairCount
      : DIFFICULTY_PAIRS[difficultyOrPairCount];
  return generateMemorySnapTiles(pairCount, theme, random);
};

export const generateMemorySnapTiles = (
  pairCount: MemorySnapPairCount,
  theme: 'animals' | 'shapes' | 'mixed',
  random: RandomSource = Math.random,
): Tile[] => {
  const { pairs } = getMemorySnapGridConfig(pairCount);

  let availableItems: { emoji: string; name: string; color: string }[] = [];

  if (theme === 'animals') {
    availableItems = shuffle(ANIMALS, random);
  } else if (theme === 'shapes') {
    availableItems = shuffle(MEMORY_SNAP_OBJECTS, random);
  } else {
    const shapePairs = Math.max(1, Math.floor(pairs * 0.25));
    const animalPairs = pairs - shapePairs;
    availableItems = shuffle(
      [
        ...shuffle(ANIMALS, random).slice(0, animalPairs),
        ...shuffle(MEMORY_SNAP_OBJECTS, random).slice(0, shapePairs),
      ],
      random,
    );
  }

  const selected = availableItems.slice(0, pairs);

  const tiles: Tile[] = [];
  selected.forEach((item, index) => {
    const isAnimal = ANIMALS.some((a) => a.name === item.name);
    const type: TileType = isAnimal ? 'animal' : 'shape';

    tiles.push({
      id: `${index}-a`,
      value: item.emoji,
      name: item.name,
      type,
      isFlipped: false,
      isMatched: false,
    });

    tiles.push({
      id: `${index}-b`,
      value: item.emoji,
      name: item.name,
      type,
      isFlipped: false,
      isMatched: false,
    });
  });

  return shuffle(tiles, random);
};

export const formatTime = (milliseconds: number): string => {
  const totalSeconds = Math.floor(milliseconds / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;

  if (minutes > 0) {
    return `${minutes}:${seconds.toString().padStart(2, '0')}`;
  }
  return `${seconds}s`;
};

export const checkMatch = (tiles: Tile[], selectedIds: string[]): boolean => {
  if (selectedIds.length !== 2) return false;

  const tile1 = tiles.find((t) => t.id === selectedIds[0]);
  const tile2 = tiles.find((t) => t.id === selectedIds[1]);

  if (!tile1 || !tile2) return false;

  return tile1.value === tile2.value;
};

export const checkGameComplete = (tiles: Tile[]): boolean => {
  return tiles.every((tile) => tile.isMatched);
};
