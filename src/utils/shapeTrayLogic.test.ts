import {
  bringFreeBuildPieceToFront,
  buildShapeSvgPath,
  clampFreeBuildPoint,
  createFreeBuildPiece,
  createStarterFreeBuildPieces,
  createTrayPieces,
  doesPieceFitSlot,
  findFreeBuildPieceAtPoint,
  findHintPair,
  findSlotAtTrayPoint,
  FREE_BUILD_MARGIN,
  FREE_BUILD_ROTATE_STEP,
  getNextPuzzle,
  getPuzzleById,
  getPuzzlesForLevel,
  getRemainingPieces,
  isPuzzleComplete,
  mapBoardPointToTray,
  mapTrayRectToBoard,
  moveFreeBuildPiece,
  nudgeFreeBuildPiece,
  recolorFreeBuildPiece,
  removeFreeBuildPiece,
  rotateFreeBuildPiece,
  SHAPE_KINDS,
  SHAPE_TRAY_PUZZLES,
  TRAY_VIEWBOX,
} from './shapeTrayLogic';

describe('shapeTrayLogic', () => {
  it('provides four simple puzzles and four storybook puzzles cleanly within tray bounds', () => {
    const simple = getPuzzlesForLevel('simple');
    const storybook = getPuzzlesForLevel('storybook');

    expect(simple).toHaveLength(4);
    expect(storybook).toHaveLength(4);

    for (const puzzle of simple) {
      expect(puzzle.slots.length).toBeGreaterThanOrEqual(3);
      expect(puzzle.slots.length).toBeLessThanOrEqual(4);
    }

    for (const puzzle of storybook) {
      expect(puzzle.slots.length).toBeGreaterThanOrEqual(5);
      expect(puzzle.slots.length).toBeLessThanOrEqual(7);
    }

    for (const puzzle of SHAPE_TRAY_PUZZLES) {
      const slotIds = puzzle.slots.map((slot) => slot.id);
      expect(new Set(slotIds).size).toBe(slotIds.length);
      for (const slot of puzzle.slots) {
        expect(slot.cx).toBeGreaterThan(20);
        expect(slot.cx).toBeLessThan(TRAY_VIEWBOX.width - 20);
        expect(slot.cy).toBeGreaterThan(20);
        expect(slot.cy).toBeLessThan(TRAY_VIEWBOX.height - 20);
      }
    }
  });

  it('cycles deterministically through puzzles in a level and builds matching tray pieces', () => {
    const simple = getPuzzlesForLevel('simple');
    expect(getNextPuzzle(simple[0].id, 'simple').id).toBe(simple[1].id);
    expect(getNextPuzzle(simple[simple.length - 1].id, 'simple').id).toBe(simple[0].id);
    expect(getNextPuzzle('fox', 'simple').id).toBe(simple[0].id);

    const sailboat = getPuzzleById('sailboat')!;
    const pieces = createTrayPieces(sailboat);
    expect(pieces).toHaveLength(sailboat.slots.length);
    expect(new Set(pieces.map((p) => p.targetSlotId))).toEqual(
      new Set(sailboat.slots.map((s) => s.id)),
    );
  });

  it('matches pieces by shape geometry, including congruent slots', () => {
    const sailboat = getPuzzleById('sailboat')!;
    const sailboatPieces = createTrayPieces(sailboat);
    const hullSlot = sailboat.slots.find((slot) => slot.id === 'hull')!;
    const sunSlot = sailboat.slots.find((slot) => slot.id === 'sun')!;
    const hullPiece = sailboatPieces.find((piece) => piece.targetSlotId === 'hull')!;
    const sunPiece = sailboatPieces.find((piece) => piece.targetSlotId === 'sun')!;

    expect(doesPieceFitSlot(hullPiece, hullSlot)).toBe(true);
    expect(doesPieceFitSlot(hullPiece, sunSlot)).toBe(false);
    expect(doesPieceFitSlot(sunPiece, hullSlot)).toBe(false);

    const fox = getPuzzleById('fox')!;
    const foxPieces = createTrayPieces(fox);
    const earLeftPiece = foxPieces.find((piece) => piece.targetSlotId === 'earLeft')!;
    const earRightSlot = fox.slots.find((slot) => slot.id === 'earRight')!;
    const headSlot = fox.slots.find((slot) => slot.id === 'head')!;

    expect(doesPieceFitSlot(earLeftPiece, earRightSlot)).toBe(true);
    expect(doesPieceFitSlot(earLeftPiece, headSlot)).toBe(false);

    const train = getPuzzleById('train')!;
    const trainPieces = createTrayPieces(train);
    const backWheelPiece = trainPieces.find((piece) => piece.targetSlotId === 'wheelBack')!;
    const frontWheelSlot = train.slots.find((slot) => slot.id === 'wheelFront')!;
    expect(doesPieceFitSlot(backWheelPiece, frontWheelSlot)).toBe(true);
  });

  it('tracks remaining pieces, completion, and smart hint pairs even after congruent swaps', () => {
    const fox = getPuzzleById('fox')!;
    const pieces = createTrayPieces(fox);
    const earLeftPiece = pieces.find((piece) => piece.targetSlotId === 'earLeft')!;
    const earRightPiece = pieces.find((piece) => piece.targetSlotId === 'earRight')!;

    // Place earLeft piece into earRight slot; hint for earRight should point to earLeft.
    const partial = { earRight: earLeftPiece.id };
    expect(isPuzzleComplete(fox, partial)).toBe(false);
    expect(getRemainingPieces(pieces, partial)).toHaveLength(fox.slots.length - 1);

    const hint = findHintPair(fox, pieces, partial, earRightPiece.id, null);
    expect(hint?.piece.id).toBe(earRightPiece.id);
    expect(hint?.slot.id).toBe('earLeft');

    const slotHint = findHintPair(fox, pieces, partial, null, 'moon');
    expect(slotHint?.slot.id).toBe('moon');
    expect(slotHint?.piece.targetSlotId).toBe('moon');

    const fullPlaced = Object.fromEntries(
      fox.slots.map((slot) => [slot.id, `${fox.id}-${slot.id}`]),
    );
    expect(isPuzzleComplete(fox, fullPlaced)).toBe(true);
    expect(findHintPair(fox, pieces, fullPlaced, null, null)).toBeNull();
  });

  it('maps board coordinates accurately and locates open slots at tray points', () => {
    const boardW = 360;
    const boardH = 250;
    const sailboat = getPuzzleById('sailboat')!;
    const sunSlot = sailboat.slots.find((slot) => slot.id === 'sun')!;

    expect(mapBoardPointToTray({ x: sunSlot.cx, y: sunSlot.cy }, boardW, boardH)).toEqual({
      x: sunSlot.cx,
      y: sunSlot.cy,
    });

    const rect = mapTrayRectToBoard(sunSlot, boardW, boardH, 48);
    expect(rect.width).toBeGreaterThanOrEqual(48);
    expect(rect.height).toBeGreaterThanOrEqual(48);

    const hit = findSlotAtTrayPoint(sailboat, {}, { x: sunSlot.cx + 4, y: sunSlot.cy - 3 });
    expect(hit?.id).toBe('sun');

    const hitWhenFilled = findSlotAtTrayPoint(
      sailboat,
      { sun: 'sailboat-sun' },
      { x: sunSlot.cx, y: sunSlot.cy },
    );
    expect(hitWhenFilled).toBeUndefined();
  });

  it('generates valid closed SVG paths for every wooden shape kind', () => {
    for (const kind of SHAPE_KINDS) {
      const path = buildShapeSvgPath(kind, 64, 48);
      expect(path).toMatch(/^M .* Z$/);
      expect(path).not.toContain('NaN');
    }
  });

  it('creates, clamps, moves, nudges, rotates, recolors, and removes free-build pieces', () => {
    const starter = createStarterFreeBuildPieces();
    expect(starter.length).toBeGreaterThanOrEqual(2);

    expect(clampFreeBuildPoint({ x: -20, y: 999 })).toEqual({
      x: FREE_BUILD_MARGIN,
      y: TRAY_VIEWBOX.height - FREE_BUILD_MARGIN,
    });

    const added = createFreeBuildPiece('semicircle', 'sea', starter, 'test-semi');
    expect(added.id).toBe('test-semi');
    expect(added.tint).toBe('sea');

    const all = [...starter, added];
    const hit = findFreeBuildPieceAtPoint(all, { x: added.x, y: added.y });
    expect(hit?.id).toBe('test-semi');

    const moved = moveFreeBuildPiece(all, 'test-semi', 180, 125);
    expect(moved.find((p) => p.id === 'test-semi')).toMatchObject({ x: 180, y: 125 });

    const nudged = nudgeFreeBuildPiece(moved, 'test-semi', 16, -16);
    expect(nudged.find((p) => p.id === 'test-semi')).toMatchObject({ x: 196, y: 109 });

    const rotated = rotateFreeBuildPiece(nudged, 'test-semi');
    expect(rotated.find((p) => p.id === 'test-semi')?.rotation).toBe(FREE_BUILD_ROTATE_STEP);

    const recolored = recolorFreeBuildPiece(rotated, 'test-semi', 'dusk');
    expect(recolored.find((p) => p.id === 'test-semi')?.tint).toBe('dusk');

    const broughtFront = bringFreeBuildPieceToFront(recolored, starter[0].id);
    expect(broughtFront[broughtFront.length - 1].id).toBe(starter[0].id);

    const removed = removeFreeBuildPiece(broughtFront, 'test-semi');
    expect(removed.some((p) => p.id === 'test-semi')).toBe(false);
    expect(removed).toHaveLength(starter.length);
  });
});
