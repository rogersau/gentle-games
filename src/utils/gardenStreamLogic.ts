import type { GardenStreamGridSize } from '../games/settings';

export type StreamDirection = 'N' | 'E' | 'S' | 'W';
export type TileRotation = 0 | 90 | 180 | 270;

export type StreamTileKind =
  | 'empty'
  | 'spring'
  | 'bloom'
  | 'straight'
  | 'elbow'
  | 'tee'
  | 'decor-stone'
  | 'decor-leaf';

export type GardenStreamMode = 'puzzles' | 'free-build';
export type FreeBuildTool = 'change' | 'rotate';

export interface StreamTile {
  id: string;
  row: number;
  col: number;
  kind: StreamTileKind;
  rotation: TileRotation;
  fixed: boolean;
  /** Target rotation used only for calm hints in curated puzzles. */
  solutionRotation?: TileRotation;
}

export interface GardenStreamBoardState {
  cols: number;
  rows: number;
  tiles: readonly StreamTile[];
}

export interface GardenStreamPuzzle extends GardenStreamBoardState {
  id: string;
  gridSize: GardenStreamGridSize;
}

export interface WaterFlowResult {
  wateredIndices: ReadonlySet<number>;
  distanceByIndex: ReadonlyMap<number, number>;
  bloomIndices: readonly number[];
  bloomedIndices: readonly number[];
  isComplete: boolean;
}

export const GRID_DIMENSIONS: Record<GardenStreamGridSize, { cols: number; rows: number }> = {
  small: { cols: 4, rows: 3 },
  medium: { cols: 4, rows: 4 },
};

export const FREE_BUILD_CYCLE: readonly StreamTileKind[] = [
  'empty',
  'straight',
  'elbow',
  'tee',
  'bloom',
];

const DIRECTIONS: readonly StreamDirection[] = ['N', 'E', 'S', 'W'];

const OPPOSITE_DIRECTION: Record<StreamDirection, StreamDirection> = {
  N: 'S',
  E: 'W',
  S: 'N',
  W: 'E',
};

const DIRECTION_DELTA: Record<StreamDirection, { dRow: number; dCol: number }> = {
  N: { dRow: -1, dCol: 0 },
  E: { dRow: 0, dCol: 1 },
  S: { dRow: 1, dCol: 0 },
  W: { dRow: 0, dCol: -1 },
};

/**
 * Base openings when rotation === 0°.
 * Positive rotation turns clockwise (N → E → S → W), matching SVG `rotate(deg 30 30)`.
 */
const BASE_OPENINGS: Record<StreamTileKind, readonly StreamDirection[]> = {
  empty: [],
  'decor-stone': [],
  'decor-leaf': [],
  spring: ['E'],
  bloom: ['W'],
  straight: ['W', 'E'],
  elbow: ['N', 'E'],
  tee: ['W', 'E', 'S'],
};

export const rotateTileClockwise = (rotation: TileRotation): TileRotation =>
  ((rotation + 90) % 360) as TileRotation;

export const rotateTileCounterClockwise = (rotation: TileRotation): TileRotation =>
  ((((rotation - 90) % 360) + 360) % 360) as TileRotation;

export const rotateDirectionClockwise = (
  direction: StreamDirection,
  rotation: TileRotation,
): StreamDirection => {
  const steps = (((rotation / 90) % 4) + 4) % 4;
  return DIRECTIONS[(DIRECTIONS.indexOf(direction) + steps) % 4];
};

export const getTileOpenings = (
  kind: StreamTileKind,
  rotation: TileRotation,
): readonly StreamDirection[] => {
  const base = BASE_OPENINGS[kind];
  if (base.length === 0) return base;
  return base.map((dir) => rotateDirectionClockwise(dir, rotation));
};

export const tileOpeningsMatch = (
  kind: StreamTileKind,
  a: TileRotation,
  b: TileRotation,
): boolean => {
  const openingsA = getTileOpenings(kind, a);
  const openingsB = getTileOpenings(kind, b);
  if (openingsA.length !== openingsB.length) return false;
  return openingsA.every((dir) => openingsB.includes(dir));
};

export const tapsBetweenRotations = (
  kind: StreamTileKind,
  from: TileRotation,
  to: TileRotation,
): number => {
  let current = from;
  for (let taps = 0; taps < 4; taps += 1) {
    if (tileOpeningsMatch(kind, current, to)) return taps;
    current = rotateTileClockwise(current);
  }
  return 0;
};

export const isChannelTile = (kind: StreamTileKind): boolean =>
  kind === 'straight' || kind === 'elbow' || kind === 'tee';

export const isRotatableInPuzzle = (tile: StreamTile): boolean =>
  !tile.fixed && isChannelTile(tile.kind);

export const computeWaterFlow = (board: GardenStreamBoardState): WaterFlowResult => {
  const { cols, rows, tiles } = board;
  const wateredIndices = new Set<number>();
  const distanceByIndex = new Map<number, number>();
  const queue: number[] = [];
  const bloomIndices: number[] = [];

  for (let index = 0; index < tiles.length; index += 1) {
    const tile = tiles[index];
    if (tile.kind === 'spring') {
      wateredIndices.add(index);
      distanceByIndex.set(index, 0);
      queue.push(index);
    } else if (tile.kind === 'bloom') {
      bloomIndices.push(index);
    }
  }

  let head = 0;
  while (head < queue.length) {
    const currentIndex = queue[head];
    head += 1;
    const currentTile = tiles[currentIndex];
    const currentDistance = distanceByIndex.get(currentIndex) ?? 0;
    const openings = getTileOpenings(currentTile.kind, currentTile.rotation);

    for (const dir of openings) {
      const { dRow, dCol } = DIRECTION_DELTA[dir];
      const nextRow = currentTile.row + dRow;
      const nextCol = currentTile.col + dCol;
      if (nextRow < 0 || nextRow >= rows || nextCol < 0 || nextCol >= cols) continue;

      const nextIndex = nextRow * cols + nextCol;
      if (wateredIndices.has(nextIndex)) continue;

      const neighbor = tiles[nextIndex];
      const neighborOpenings = getTileOpenings(neighbor.kind, neighbor.rotation);
      if (!neighborOpenings.includes(OPPOSITE_DIRECTION[dir])) continue;

      wateredIndices.add(nextIndex);
      distanceByIndex.set(nextIndex, currentDistance + 1);
      queue.push(nextIndex);
    }
  }

  const bloomedIndices = bloomIndices.filter((idx) => wateredIndices.has(idx));
  const isComplete = bloomIndices.length > 0 && bloomedIndices.length === bloomIndices.length;

  return {
    wateredIndices,
    distanceByIndex,
    bloomIndices,
    bloomedIndices,
    isComplete,
  };
};

export const rotateBoardTile = (
  board: GardenStreamBoardState,
  index: number,
): GardenStreamBoardState => {
  const target = board.tiles[index];
  if (!target || !isRotatableInPuzzle(target)) return board;
  const nextTiles = board.tiles.map((tile, idx) =>
    idx === index ? { ...tile, rotation: rotateTileClockwise(tile.rotation) } : tile,
  );
  return { ...board, tiles: nextTiles };
};

export const rotateBoardTileCounterClockwise = (
  board: GardenStreamBoardState,
  index: number,
): GardenStreamBoardState => {
  const target = board.tiles[index];
  if (!target || !isRotatableInPuzzle(target)) return board;
  const nextTiles = board.tiles.map((tile, idx) =>
    idx === index ? { ...tile, rotation: rotateTileCounterClockwise(tile.rotation) } : tile,
  );
  return { ...board, tiles: nextTiles };
};

const pickFriendlyBloomRotation = (
  board: GardenStreamBoardState,
  row: number,
  col: number,
): TileRotation => {
  const { cols, rows, tiles } = board;
  const flow = computeWaterFlow(board);
  let fallbackRotation: TileRotation | null = null;

  for (const dir of DIRECTIONS) {
    const { dRow, dCol } = DIRECTION_DELTA[dir];
    const nRow = row + dRow;
    const nCol = col + dCol;
    if (nRow < 0 || nRow >= rows || nCol < 0 || nCol >= cols) continue;

    const nIndex = nRow * cols + nCol;
    const neighbor = tiles[nIndex];
    const neighborOpenings = getTileOpenings(neighbor.kind, neighbor.rotation);
    if (!neighborOpenings.includes(OPPOSITE_DIRECTION[dir])) continue;

    // Bloom's base opening is W (0°), so rotate until its single opening matches `dir`.
    const candidate = (['W', 'N', 'E', 'S'].indexOf(dir) * 90) as TileRotation;
    if (flow.wateredIndices.has(nIndex)) return candidate;
    if (fallbackRotation === null) fallbackRotation = candidate;
  }

  return fallbackRotation ?? 0;
};

export const cycleFreeBuildTile = (
  board: GardenStreamBoardState,
  index: number,
): GardenStreamBoardState => {
  const target = board.tiles[index];
  if (!target || target.kind === 'spring') return board;

  const currentCycleIndex = FREE_BUILD_CYCLE.indexOf(target.kind);
  const nextKind = FREE_BUILD_CYCLE[(currentCycleIndex + 1) % FREE_BUILD_CYCLE.length];
  let nextRotation: TileRotation = target.rotation;

  if (nextKind === 'empty') {
    nextRotation = 0;
  } else if (nextKind === 'bloom') {
    nextRotation = pickFriendlyBloomRotation(board, target.row, target.col);
  } else if (target.kind === 'empty') {
    nextRotation = 0;
  }

  const nextTiles = board.tiles.map((tile, idx) =>
    idx === index ? { ...tile, kind: nextKind, rotation: nextRotation, fixed: false } : tile,
  );
  return { ...board, tiles: nextTiles };
};

export const rotateFreeBuildTile = (
  board: GardenStreamBoardState,
  index: number,
): GardenStreamBoardState => {
  const target = board.tiles[index];
  if (
    !target ||
    target.kind === 'spring' ||
    target.kind === 'empty' ||
    target.kind === 'decor-stone' ||
    target.kind === 'decor-leaf'
  ) {
    return board;
  }
  const nextTiles = board.tiles.map((tile, idx) =>
    idx === index ? { ...tile, rotation: rotateTileClockwise(tile.rotation) } : tile,
  );
  return { ...board, tiles: nextTiles };
};

export const rotateFreeBuildTileCounterClockwise = (
  board: GardenStreamBoardState,
  index: number,
): GardenStreamBoardState => {
  const target = board.tiles[index];
  if (
    !target ||
    target.kind === 'spring' ||
    target.kind === 'empty' ||
    target.kind === 'decor-stone' ||
    target.kind === 'decor-leaf'
  ) {
    return board;
  }
  const nextTiles = board.tiles.map((tile, idx) =>
    idx === index ? { ...tile, rotation: rotateTileCounterClockwise(tile.rotation) } : tile,
  );
  return { ...board, tiles: nextTiles };
};

const ALL_ROTATIONS: readonly TileRotation[] = [0, 90, 180, 270];

const resolveChannelForOpenings = (
  directions: readonly StreamDirection[],
): { kind: 'straight' | 'elbow' | 'tee'; rotation: TileRotation } => {
  const unique: StreamDirection[] = [];
  for (const dir of directions) {
    if (!unique.includes(dir)) unique.push(dir);
  }
  const trimmed = unique.length > 3 ? unique.slice(-3) : unique;

  if (trimmed.length <= 1) {
    const dir = trimmed[0] ?? 'E';
    return { kind: 'straight', rotation: dir === 'N' || dir === 'S' ? 90 : 0 };
  }

  if (trimmed.length === 2) {
    const [a, b] = trimmed;
    if (OPPOSITE_DIRECTION[a] === b) {
      return { kind: 'straight', rotation: a === 'N' || a === 'S' ? 90 : 0 };
    }
    for (const rot of ALL_ROTATIONS) {
      const openings = getTileOpenings('elbow', rot);
      if (openings.includes(a) && openings.includes(b)) {
        return { kind: 'elbow', rotation: rot };
      }
    }
  }

  for (const rot of ALL_ROTATIONS) {
    const openings = getTileOpenings('tee', rot);
    if (trimmed.every((dir) => openings.includes(dir))) {
      return { kind: 'tee', rotation: rot };
    }
  }

  return { kind: 'tee', rotation: 0 };
};

const applyDirectionToFreeBuildTile = (
  tile: StreamTile,
  neededDir: StreamDirection,
  freshEntryDir: StreamDirection | null,
): StreamTile => {
  if (tile.kind === 'spring') return tile;

  if (tile.kind === 'bloom') {
    const rotation = (['W', 'N', 'E', 'S'].indexOf(neededDir) * 90) as TileRotation;
    if (tile.rotation === rotation) return tile;
    return { ...tile, rotation };
  }

  const desired: StreamDirection[] =
    freshEntryDir !== null
      ? freshEntryDir === neededDir
        ? [neededDir]
        : [freshEntryDir, neededDir]
      : isChannelTile(tile.kind)
        ? [...getTileOpenings(tile.kind, tile.rotation), neededDir]
        : [neededDir];

  const resolved = resolveChannelForOpenings(desired);
  if (tile.kind === resolved.kind && tile.rotation === resolved.rotation) {
    return tile;
  }
  return {
    ...tile,
    kind: resolved.kind,
    rotation: resolved.rotation,
    fixed: false,
  };
};

/**
 * Connects two orthogonally adjacent tiles while dragging a continuous stream in Free Build.
 * Newly painted tiles automatically bend into straight or elbow channels, while existing
 * channels naturally upgrade into branching tees.
 */
export const connectAdjacentFreeBuildTiles = (
  board: GardenStreamBoardState,
  fromIndex: number,
  toIndex: number,
  fromFreshEntry: StreamDirection | null = null,
): { board: GardenStreamBoardState; toEntryDirection: StreamDirection | null } => {
  const fromTile = board.tiles[fromIndex];
  const toTile = board.tiles[toIndex];
  if (!fromTile || !toTile || fromIndex === toIndex) {
    return { board, toEntryDirection: null };
  }

  const dRow = toTile.row - fromTile.row;
  const dCol = toTile.col - fromTile.col;
  if (Math.abs(dRow) + Math.abs(dCol) !== 1) {
    return { board, toEntryDirection: null };
  }

  const dirFromTo: StreamDirection = dRow === -1 ? 'N' : dRow === 1 ? 'S' : dCol === 1 ? 'E' : 'W';
  const dirToFrom = OPPOSITE_DIRECTION[dirFromTo];

  const toWasFreshlyEmpty =
    toTile.kind === 'empty' || toTile.kind === 'decor-stone' || toTile.kind === 'decor-leaf';

  const updatedFrom = applyDirectionToFreeBuildTile(fromTile, dirFromTo, fromFreshEntry);
  const updatedTo = applyDirectionToFreeBuildTile(toTile, dirToFrom, null);

  if (updatedFrom === fromTile && updatedTo === toTile) {
    return { board, toEntryDirection: toWasFreshlyEmpty ? dirToFrom : null };
  }

  const nextTiles = board.tiles.map((tile, idx) => {
    if (idx === fromIndex) return updatedFrom;
    if (idx === toIndex) return updatedTo;
    return tile;
  });

  return {
    board: { ...board, tiles: nextTiles },
    toEntryDirection: toWasFreshlyEmpty ? dirToFrom : null,
  };
};

export const getSolvedPuzzleBoard = (puzzle: GardenStreamPuzzle): GardenStreamBoardState => ({
  cols: puzzle.cols,
  rows: puzzle.rows,
  tiles: puzzle.tiles.map((tile) =>
    tile.solutionRotation !== undefined ? { ...tile, rotation: tile.solutionRotation } : tile,
  ),
});

export const countMinimumPuzzleTaps = (puzzle: GardenStreamPuzzle): number =>
  puzzle.tiles.reduce((sum, tile) => {
    if (!isRotatableInPuzzle(tile) || tile.solutionRotation === undefined) return sum;
    return sum + tapsBetweenRotations(tile.kind, tile.rotation, tile.solutionRotation);
  }, 0);

/**
 * Find one misaligned rotatable tile to softly highlight as a calm hint.
 * Prefers a misaligned tile adjacent to the current water frontier so the
 * very next tap sends water noticeably forward.
 */
export const findHintTileIndex = (
  board: GardenStreamBoardState,
  existingFlow?: WaterFlowResult,
): number | null => {
  const flow = existingFlow ?? computeWaterFlow(board);
  if (flow.isComplete) return null;

  const { cols, rows, tiles } = board;
  const misalignedIndices: number[] = [];

  for (let index = 0; index < tiles.length; index += 1) {
    const tile = tiles[index];
    if (
      isRotatableInPuzzle(tile) &&
      tile.solutionRotation !== undefined &&
      !tileOpeningsMatch(tile.kind, tile.rotation, tile.solutionRotation)
    ) {
      misalignedIndices.push(index);
    }
  }

  if (misalignedIndices.length === 0) return null;

  // Prefer a misaligned tile directly facing an already-watered neighbor's open edge.
  for (const index of misalignedIndices) {
    const tile = tiles[index];
    const { solutionRotation } = tile;
    if (solutionRotation === undefined) continue;
    const solutionOpenings = getTileOpenings(tile.kind, solutionRotation);
    for (const dir of solutionOpenings) {
      const { dRow, dCol } = DIRECTION_DELTA[dir];
      const nRow = tile.row + dRow;
      const nCol = tile.col + dCol;
      if (nRow < 0 || nRow >= rows || nCol < 0 || nCol >= cols) continue;
      const nIndex = nRow * cols + nCol;
      if (!flow.wateredIndices.has(nIndex)) continue;
      const neighbor = tiles[nIndex];
      if (getTileOpenings(neighbor.kind, neighbor.rotation).includes(OPPOSITE_DIRECTION[dir])) {
        return index;
      }
    }
  }

  return misalignedIndices[0];
};

// ─── Curated Puzzle Builder Helpers ──────────────────────────────────────────

interface TileSpec {
  kind: StreamTileKind;
  rotation?: TileRotation;
  solution?: TileRotation;
}

const emptySpec = (): TileSpec => ({ kind: 'empty' });
const stoneSpec = (): TileSpec => ({ kind: 'decor-stone' });
const leafSpec = (): TileSpec => ({ kind: 'decor-leaf' });
const springSpec = (rotation: TileRotation): TileSpec => ({ kind: 'spring', rotation });
const bloomSpec = (rotation: TileRotation): TileSpec => ({ kind: 'bloom', rotation });
const pathSpec = (
  kind: 'straight' | 'elbow' | 'tee',
  solution: TileRotation,
  start: TileRotation,
): TileSpec => ({ kind, rotation: start, solution });

const buildPuzzle = (
  id: string,
  gridSize: GardenStreamGridSize,
  grid: readonly (readonly TileSpec[])[],
): GardenStreamPuzzle => {
  const { cols, rows } = GRID_DIMENSIONS[gridSize];
  const tiles: StreamTile[] = [];

  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      const spec = grid[row][col];
      const fixed = !isChannelTile(spec.kind);
      tiles.push({
        id: `${id}-${row}-${col}`,
        row,
        col,
        kind: spec.kind,
        rotation: spec.rotation ?? 0,
        fixed,
        solutionRotation: fixed ? undefined : spec.solution,
      });
    }
  }

  return { id, gridSize, cols, rows, tiles };
};

// ─── 6 Small Puzzles (4×3, 1 flower each, 2–5 taps) ───────────────────────────

export const SMALL_PUZZLES: readonly GardenStreamPuzzle[] = [
  // Small 1: Quiet Brook (2 taps)
  buildPuzzle('small-1', 'small', [
    [emptySpec(), leafSpec(), emptySpec(), stoneSpec()],
    [springSpec(0), pathSpec('straight', 0, 90), pathSpec('straight', 0, 90), bloomSpec(0)],
    [stoneSpec(), emptySpec(), leafSpec(), emptySpec()],
  ]),
  // Small 2: Corner Bend (3 taps)
  buildPuzzle('small-2', 'small', [
    [springSpec(0), pathSpec('straight', 0, 90), pathSpec('elbow', 180, 90), leafSpec()],
    [stoneSpec(), emptySpec(), pathSpec('straight', 90, 0), emptySpec()],
    [emptySpec(), leafSpec(), pathSpec('elbow', 0, 0), bloomSpec(0)],
  ]),
  // Small 3: Stepping Stones (3 taps)
  buildPuzzle('small-3', 'small', [
    [emptySpec(), pathSpec('elbow', 90, 0), pathSpec('straight', 0, 0), pathSpec('elbow', 180, 90)],
    [leafSpec(), pathSpec('straight', 90, 0), stoneSpec(), bloomSpec(90)],
    [emptySpec(), springSpec(270), emptySpec(), leafSpec()],
  ]),
  // Small 4: Little Bend (4 taps)
  buildPuzzle('small-4', 'small', [
    [leafSpec(), pathSpec('elbow', 90, 0), pathSpec('straight', 0, 90), bloomSpec(0)],
    [emptySpec(), pathSpec('straight', 90, 0), stoneSpec(), emptySpec()],
    [springSpec(0), pathSpec('elbow', 270, 180), emptySpec(), leafSpec()],
  ]),
  // Small 5: Winding Creek (4 taps)
  buildPuzzle('small-5', 'small', [
    [
      pathSpec('elbow', 90, 0),
      pathSpec('straight', 0, 90),
      pathSpec('straight', 0, 0),
      pathSpec('elbow', 180, 90),
    ],
    [pathSpec('straight', 90, 90), stoneSpec(), leafSpec(), pathSpec('straight', 90, 0)],
    [springSpec(270), emptySpec(), emptySpec(), bloomSpec(90)],
  ]),
  // Small 6: Garden Zigzag (5 taps)
  buildPuzzle('small-6', 'small', [
    [springSpec(90), leafSpec(), pathSpec('elbow', 90, 0), pathSpec('elbow', 180, 90)],
    [
      pathSpec('elbow', 0, 270),
      pathSpec('straight', 0, 90),
      pathSpec('elbow', 270, 180),
      pathSpec('straight', 90, 90),
    ],
    [stoneSpec(), emptySpec(), leafSpec(), bloomSpec(90)],
  ]),
];

// ─── 6 Medium Puzzles (4×4, 1–2 flowers each, 3–5 taps) ───────────────────────

export const MEDIUM_PUZZLES: readonly GardenStreamPuzzle[] = [
  // Medium 1: Twin Blossoms (2 flowers, 3 taps)
  buildPuzzle('medium-1', 'medium', [
    [leafSpec(), springSpec(90), emptySpec(), stoneSpec()],
    [emptySpec(), pathSpec('straight', 90, 0), emptySpec(), emptySpec()],
    [bloomSpec(180), pathSpec('tee', 180, 90), pathSpec('straight', 0, 90), bloomSpec(0)],
    [stoneSpec(), emptySpec(), leafSpec(), emptySpec()],
  ]),
  // Medium 2: Long Meander (1 flower, 4 taps)
  buildPuzzle('medium-2', 'medium', [
    [springSpec(0), pathSpec('straight', 0, 90), pathSpec('elbow', 180, 90), leafSpec()],
    [stoneSpec(), emptySpec(), pathSpec('straight', 90, 90), emptySpec()],
    [emptySpec(), pathSpec('elbow', 90, 0), pathSpec('elbow', 270, 270), stoneSpec()],
    [leafSpec(), pathSpec('elbow', 0, 270), pathSpec('straight', 0, 0), bloomSpec(0)],
  ]),
  // Medium 3: Split Stream (2 flowers, 4 taps)
  buildPuzzle('medium-3', 'medium', [
    [stoneSpec(), pathSpec('elbow', 90, 0), pathSpec('straight', 0, 0), bloomSpec(0)],
    [springSpec(0), pathSpec('tee', 90, 0), leafSpec(), emptySpec()],
    [emptySpec(), pathSpec('straight', 90, 0), emptySpec(), stoneSpec()],
    [leafSpec(), pathSpec('elbow', 0, 270), pathSpec('straight', 0, 0), bloomSpec(0)],
  ]),
  // Medium 4: Fern Terraces (2 flowers, 4 taps)
  buildPuzzle('medium-4', 'medium', [
    [
      pathSpec('elbow', 90, 0),
      pathSpec('straight', 0, 90),
      pathSpec('straight', 0, 0),
      bloomSpec(0),
    ],
    [pathSpec('straight', 90, 90), leafSpec(), emptySpec(), stoneSpec()],
    [pathSpec('tee', 270, 180), pathSpec('straight', 0, 90), bloomSpec(0), emptySpec()],
    [springSpec(270), emptySpec(), leafSpec(), emptySpec()],
  ]),
  // Medium 5: Mossy Courtyard (2 flowers, 5 taps)
  buildPuzzle('medium-5', 'medium', [
    [stoneSpec(), pathSpec('elbow', 90, 0), pathSpec('straight', 0, 90), springSpec(180)],
    [emptySpec(), pathSpec('tee', 270, 180), pathSpec('elbow', 180, 90), leafSpec()],
    [leafSpec(), pathSpec('straight', 90, 90), pathSpec('straight', 90, 0), emptySpec()],
    [emptySpec(), bloomSpec(90), bloomSpec(90), stoneSpec()],
  ]),
  // Medium 6: Quiet Delta (2 flowers, 5 taps)
  buildPuzzle('medium-6', 'medium', [
    [bloomSpec(270), stoneSpec(), leafSpec(), bloomSpec(270)],
    [
      pathSpec('elbow', 0, 270),
      pathSpec('straight', 0, 90),
      pathSpec('tee', 0, 270),
      pathSpec('elbow', 270, 180),
    ],
    [leafSpec(), emptySpec(), pathSpec('straight', 90, 0), stoneSpec()],
    [emptySpec(), emptySpec(), springSpec(270), emptySpec()],
  ]),
];

export const getPuzzlesForGridSize = (
  gridSize: GardenStreamGridSize,
): readonly GardenStreamPuzzle[] => (gridSize === 'medium' ? MEDIUM_PUZZLES : SMALL_PUZZLES);

export const createPuzzleBoard = (puzzle: GardenStreamPuzzle): GardenStreamBoardState => ({
  cols: puzzle.cols,
  rows: puzzle.rows,
  tiles: puzzle.tiles.map((tile) => ({ ...tile })),
});

export const createEmptyFreeBuildBoard = (
  gridSize: GardenStreamGridSize,
): GardenStreamBoardState => {
  const { cols, rows } = GRID_DIMENSIONS[gridSize];
  const springRow = Math.floor(rows / 2);
  const tiles: StreamTile[] = [];

  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      const isSpring = row === springRow && col === 0;
      tiles.push({
        id: `free-${gridSize}-${row}-${col}`,
        row,
        col,
        kind: isSpring ? 'spring' : 'empty',
        rotation: 0,
        fixed: isSpring,
      });
    }
  }

  return { cols, rows, tiles };
};

export const createStarterFreeBuildBoard = (
  gridSize: GardenStreamGridSize,
): GardenStreamBoardState => {
  const base = createEmptyFreeBuildBoard(gridSize);
  const springRow = Math.floor(base.rows / 2);

  const tiles = base.tiles.map((tile) => {
    if (tile.row === springRow && tile.col === 1) {
      return { ...tile, kind: 'straight' as const, rotation: 0 as TileRotation, fixed: false };
    }
    if (tile.row === springRow && tile.col === 2) {
      return { ...tile, kind: 'bloom' as const, rotation: 0 as TileRotation, fixed: false };
    }
    return tile;
  });

  return { ...base, tiles };
};
