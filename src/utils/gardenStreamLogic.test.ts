import {
  computeWaterFlow,
  connectAdjacentFreeBuildTiles,
  countMinimumPuzzleTaps,
  createEmptyFreeBuildBoard,
  createPuzzleBoard,
  createStarterFreeBuildBoard,
  cycleFreeBuildTile,
  findHintTileIndex,
  FREE_BUILD_CYCLE,
  getPuzzlesForGridSize,
  getSolvedPuzzleBoard,
  getTileOpenings,
  GRID_DIMENSIONS,
  MEDIUM_PUZZLES,
  rotateBoardTile,
  rotateBoardTileCounterClockwise,
  rotateDirectionClockwise,
  rotateFreeBuildTile,
  rotateFreeBuildTileCounterClockwise,
  rotateTileClockwise,
  rotateTileCounterClockwise,
  SMALL_PUZZLES,
  tapsBetweenRotations,
  tileOpeningsMatch,
  type GardenStreamBoardState,
} from './gardenStreamLogic';

describe('gardenStreamLogic', () => {
  it('rotates directions and tile openings 90 degrees clockwise seamlessly', () => {
    expect(rotateTileClockwise(0)).toBe(90);
    expect(rotateTileClockwise(270)).toBe(0);
    expect(rotateDirectionClockwise('N', 90)).toBe('E');
    expect(rotateDirectionClockwise('W', 90)).toBe('N');

    expect(getTileOpenings('spring', 0)).toEqual(['E']);
    expect(getTileOpenings('spring', 90)).toEqual(['S']);
    expect(getTileOpenings('bloom', 0)).toEqual(['W']);
    expect(getTileOpenings('bloom', 90)).toEqual(['N']);
    expect(getTileOpenings('straight', 0)).toEqual(['W', 'E']);
    expect(getTileOpenings('straight', 90)).toEqual(['N', 'S']);
    expect(getTileOpenings('elbow', 0)).toEqual(['N', 'E']);
    expect(getTileOpenings('elbow', 180)).toEqual(['S', 'W']);
    expect(getTileOpenings('tee', 0)).toEqual(['W', 'E', 'S']);
    expect(getTileOpenings('tee', 270)).toEqual(['S', 'N', 'E']);
    expect(getTileOpenings('decor-stone', 90)).toEqual([]);
    expect(getTileOpenings('decor-leaf', 180)).toEqual([]);
    expect(getTileOpenings('empty', 0)).toEqual([]);
  });

  it('recognizes 180-degree symmetry on straight channels when comparing orientations', () => {
    expect(tileOpeningsMatch('straight', 0, 180)).toBe(true);
    expect(tileOpeningsMatch('straight', 90, 270)).toBe(true);
    expect(tileOpeningsMatch('straight', 0, 90)).toBe(false);
    expect(tapsBetweenRotations('straight', 90, 0)).toBe(1);
    expect(tapsBetweenRotations('straight', 180, 0)).toBe(0);
    expect(tapsBetweenRotations('elbow', 270, 0)).toBe(1);
    expect(tapsBetweenRotations('elbow', 0, 180)).toBe(2);
  });

  it('computes BFS water flow across branches and loops without failure states', () => {
    // 3x2 closed loop with spring feeding a tee that branches to a bloom and a loop
    const loopBoard: GardenStreamBoardState = {
      cols: 3,
      rows: 2,
      tiles: [
        { id: '0', row: 0, col: 0, kind: 'spring', rotation: 0, fixed: true },
        { id: '1', row: 0, col: 1, kind: 'tee', rotation: 0, fixed: false }, // W, E, S
        { id: '2', row: 0, col: 2, kind: 'elbow', rotation: 180, fixed: false }, // S, W
        { id: '3', row: 1, col: 0, kind: 'bloom', rotation: 180, fixed: true }, // E
        { id: '4', row: 1, col: 1, kind: 'tee', rotation: 180, fixed: false }, // E, W, N
        { id: '5', row: 1, col: 2, kind: 'elbow', rotation: 270, fixed: false }, // W, N
      ],
    };

    const flow = computeWaterFlow(loopBoard);
    expect(flow.wateredIndices.size).toBe(6);
    expect(flow.isComplete).toBe(true);
    expect(flow.bloomedIndices).toEqual([3]);

    // Rotating tile 1 three times (270°: S, N, E) disconnects it from the west spring cleanly
    const partialBoard = rotateBoardTile(rotateBoardTile(rotateBoardTile(loopBoard, 1), 1), 1);
    const partialFlow = computeWaterFlow(partialBoard);
    expect(partialFlow.wateredIndices.has(0)).toBe(true);
    expect(partialFlow.wateredIndices.size).toBe(1);
    expect(partialFlow.isComplete).toBe(false);
  });

  it('provides at least 6 small and 6 medium hand-verified solvable puzzles taking 2 to 5 taps', () => {
    expect(SMALL_PUZZLES.length).toBeGreaterThanOrEqual(6);
    expect(MEDIUM_PUZZLES.length).toBeGreaterThanOrEqual(6);
    expect(getPuzzlesForGridSize('small')).toBe(SMALL_PUZZLES);
    expect(getPuzzlesForGridSize('medium')).toBe(MEDIUM_PUZZLES);

    const allPuzzles = [...SMALL_PUZZLES, ...MEDIUM_PUZZLES];
    for (const puzzle of allPuzzles) {
      const dims = GRID_DIMENSIONS[puzzle.gridSize];
      expect(puzzle.cols).toBe(dims.cols);
      expect(puzzle.rows).toBe(dims.rows);
      expect(puzzle.tiles).toHaveLength(dims.cols * dims.rows);

      const springs = puzzle.tiles.filter((tile) => tile.kind === 'spring');
      const blooms = puzzle.tiles.filter((tile) => tile.kind === 'bloom');
      expect(springs).toHaveLength(1);
      expect(springs[0].fixed).toBe(true);
      expect(blooms.length).toBeGreaterThanOrEqual(1);
      expect(blooms.every((tile) => tile.fixed)).toBe(true);

      const initialFlow = computeWaterFlow(createPuzzleBoard(puzzle));
      expect(initialFlow.isComplete).toBe(false);

      const solvedFlow = computeWaterFlow(getSolvedPuzzleBoard(puzzle));
      expect(solvedFlow.isComplete).toBe(true);
      expect(solvedFlow.bloomedIndices).toHaveLength(blooms.length);

      const minTaps = countMinimumPuzzleTaps(puzzle);
      expect(minTaps).toBeGreaterThanOrEqual(2);
      expect(minTaps).toBeLessThanOrEqual(5);
    }

    // Medium puzzles include multi-flower streams
    expect(
      MEDIUM_PUZZLES.some(
        (puzzle) => puzzle.tiles.filter((tile) => tile.kind === 'bloom').length === 2,
      ),
    ).toBe(true);
  });

  it('solves every curated puzzle by following findHintTileIndex until complete', () => {
    for (const puzzle of [...SMALL_PUZZLES, ...MEDIUM_PUZZLES]) {
      let board = createPuzzleBoard(puzzle);
      let steps = 0;
      while (!computeWaterFlow(board).isComplete && steps < 20) {
        const hintIdx = findHintTileIndex(board);
        expect(hintIdx).not.toBeNull();
        board = rotateBoardTile(board, hintIdx ?? -1);
        steps += 1;
      }
      expect(computeWaterFlow(board).isComplete).toBe(true);
      expect(findHintTileIndex(board)).toBeNull();
    }
  });

  it('does not rotate fixed tiles in puzzle mode', () => {
    const board = createPuzzleBoard(SMALL_PUZZLES[0]);
    const springIdx = board.tiles.findIndex((tile) => tile.kind === 'spring');
    const stoneIdx = board.tiles.findIndex((tile) => tile.kind === 'decor-stone');
    expect(rotateBoardTile(board, springIdx)).toBe(board);
    expect(rotateBoardTile(board, stoneIdx)).toBe(board);
  });

  it('supports Free Build cycling, rotating, clearing, and protecting the fixed spring', () => {
    const starter = createStarterFreeBuildBoard('small');
    expect(starter.cols).toBe(4);
    expect(starter.rows).toBe(3);
    expect(computeWaterFlow(starter).isComplete).toBe(true);

    const empty = createEmptyFreeBuildBoard('medium');
    expect(empty.cols).toBe(4);
    expect(empty.rows).toBe(4);
    const springIdx = empty.tiles.findIndex((tile) => tile.kind === 'spring');
    expect(cycleFreeBuildTile(empty, springIdx)).toBe(empty);
    expect(rotateFreeBuildTile(empty, springIdx)).toBe(empty);

    // Cycle an open tile adjacent to the spring through the full Free Build shape cycle
    const targetIdx = springIdx + 1;
    let current = empty;
    for (const expectedKind of [...FREE_BUILD_CYCLE.slice(1), 'empty'] as const) {
      current = cycleFreeBuildTile(current, targetIdx);
      expect(current.tiles[targetIdx].kind).toBe(expectedKind);
    }

    // Place a straight piece and turn it clockwise
    const placed = cycleFreeBuildTile(empty, targetIdx);
    expect(placed.tiles[targetIdx].kind).toBe('straight');
    const turned = rotateFreeBuildTile(placed, targetIdx);
    expect(turned.tiles[targetIdx].rotation).toBe(90);

    // Rotating an empty tile in Free Build is a calm no-op
    expect(rotateFreeBuildTile(empty, targetIdx)).toBe(empty);
  });

  it('supports counter-clockwise rotation and drag-to-paint connected streams in Free Build', () => {
    expect(rotateTileCounterClockwise(0)).toBe(270);
    expect(rotateTileCounterClockwise(90)).toBe(0);

    const puzzleBoard = createPuzzleBoard(SMALL_PUZZLES[0]);
    const ccwBoard = rotateBoardTileCounterClockwise(puzzleBoard, 5);
    expect(ccwBoard.tiles[5].rotation).toBe(0);

    // Drag from spring (row 1, col 0 -> idx 4) -> (1, 1 -> idx 5) -> (2, 1 -> idx 9) -> (2, 2 -> idx 10)
    const empty = createEmptyFreeBuildBoard('small');
    const step1 = connectAdjacentFreeBuildTiles(empty, 4, 5, null);
    expect(step1.board.tiles[4].kind).toBe('spring');
    expect(step1.board.tiles[5].kind).toBe('straight');
    expect(step1.toEntryDirection).toBe('W');

    const step2 = connectAdjacentFreeBuildTiles(step1.board, 5, 9, step1.toEntryDirection);
    expect(step2.board.tiles[5].kind).toBe('elbow');
    expect(
      [...getTileOpenings(step2.board.tiles[5].kind, step2.board.tiles[5].rotation)].sort(),
    ).toEqual(['S', 'W']);
    expect(step2.board.tiles[9].kind).toBe('straight');
    expect(step2.toEntryDirection).toBe('N');

    const step3 = connectAdjacentFreeBuildTiles(step2.board, 9, 10, step2.toEntryDirection);
    expect(step3.board.tiles[9].kind).toBe('elbow');
    expect(computeWaterFlow(step3.board).wateredIndices.has(10)).toBe(true);

    // Branching off an already-painted elbow upgrades it cleanly to a tee
    const branch = connectAdjacentFreeBuildTiles(step3.board, 5, 1, null);
    expect(branch.board.tiles[5].kind).toBe('tee');
    expect(computeWaterFlow(branch.board).wateredIndices.has(1)).toBe(true);

    // Counter-clockwise free-build rotation works on non-empty user pieces
    const turnedBack = rotateFreeBuildTileCounterClockwise(branch.board, 10);
    expect(turnedBack.tiles[10].rotation).toBe(270);
  });
});
