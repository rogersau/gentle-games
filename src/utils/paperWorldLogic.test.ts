import { gamePictures } from '../assets/game-pictures';
import {
  addStickerToScene,
  clampNormalizedPosition,
  clearSceneStickers,
  createStarterPaperWorldScene,
  findOpenStickerPosition,
  findStickerAtPoint,
  getNextBackdrop,
  isPaperBackdropId,
  isPaperStickerSize,
  isValidPaperPicture,
  MAX_PAPER_STICKERS,
  moveStickerInScene,
  PAPER_BACKDROPS,
  PAPER_STICKER_CATEGORIES,
  removeStickerFromScene,
  resizeStickerInScene,
  setSceneBackdrop,
  STICKER_PIXEL_SIZES,
  toggleFlipStickerInScene,
  type PaperSticker,
} from './paperWorldLogic';

describe('paperWorldLogic', () => {
  it('only references curated sticker pictures that exist in gamePictures', () => {
    const allPictures = PAPER_STICKER_CATEGORIES.flatMap((category) => category.pictures);
    expect(allPictures.length).toBeGreaterThanOrEqual(40);
    for (const picture of allPictures) {
      expect(gamePictures[picture]).toBeDefined();
      expect(isValidPaperPicture(picture)).toBe(true);
    }
    expect(isValidPaperPicture('not-a-real-picture')).toBe(false);
    expect(isValidPaperPicture('toString')).toBe(false);
  });

  it('creates an inviting starter meadow scene with valid stickers', () => {
    const starter = createStarterPaperWorldScene();
    expect(starter.backdrop).toBe('meadow');
    expect(starter.stickers.map((s) => s.picture)).toEqual([
      'sun',
      'cloud',
      'house',
      'fox',
      'flower',
      'snail',
    ]);
    const ids = new Set(starter.stickers.map((s) => s.id));
    expect(ids.size).toBe(starter.stickers.length);
    for (const sticker of starter.stickers) {
      expect(isValidPaperPicture(sticker.picture)).toBe(true);
      expect(sticker.x).toBeGreaterThan(0);
      expect(sticker.x).toBeLessThan(1);
      expect(sticker.y).toBeGreaterThan(0);
      expect(sticker.y).toBeLessThan(1);
    }
  });

  it('validates backdrop ids, sticker sizes, and cycles through all five backdrops', () => {
    expect(PAPER_BACKDROPS).toEqual(['meadow', 'pond', 'town', 'night', 'room']);
    expect(isPaperBackdropId('night')).toBe(true);
    expect(isPaperBackdropId('ocean')).toBe(false);
    expect(isPaperStickerSize('medium')).toBe(true);
    expect(isPaperStickerSize('giant')).toBe(false);

    expect(getNextBackdrop('meadow')).toBe('pond');
    expect(getNextBackdrop('pond')).toBe('town');
    expect(getNextBackdrop('town')).toBe('night');
    expect(getNextBackdrop('night')).toBe('room');
    expect(getNextBackdrop('room')).toBe('meadow');
  });

  it('clamps normalized positions safely inside board bounds', () => {
    const edgeDefault = clampNormalizedPosition(-0.4, 1.8);
    expect(edgeDefault.x).toBeGreaterThanOrEqual(0.06);
    expect(edgeDefault.y).toBeLessThanOrEqual(0.94);

    const sizedEdge = clampNormalizedPosition(0, 1, 'large', 320, 240);
    expect(sizedEdge.x * 320).toBeGreaterThanOrEqual(STICKER_PIXEL_SIZES.large / 2);
    expect(sizedEdge.y * 240).toBeLessThanOrEqual(240 - STICKER_PIXEL_SIZES.large / 2);

    const nonFinite = clampNormalizedPosition(Number.NaN, Number.POSITIVE_INFINITY);
    expect(nonFinite).toEqual({ x: 0.5, y: 0.5 });
  });

  it('chooses sky spots for sky stickers and ground spots for ground stickers', () => {
    const skySpot = findOpenStickerPosition([], 'sun');
    expect(skySpot.y).toBeLessThan(0.4);

    const groundSpot = findOpenStickerPosition([], 'fox');
    expect(groundSpot.y).toBeGreaterThan(0.45);

    const occupied: PaperSticker[] = [
      {
        id: 's1',
        picture: 'fox',
        x: groundSpot.x,
        y: groundSpot.y,
        size: 'medium',
        flipped: false,
      },
    ];
    const nextSpot = findOpenStickerPosition(occupied, 'bunny');
    expect(Math.hypot(nextSpot.x - groundSpot.x, nextSpot.y - groundSpot.y)).toBeGreaterThanOrEqual(
      0.14,
    );
  });

  it('adds, moves, resizes, flips, removes, and caps stickers cleanly', () => {
    let scene = clearSceneStickers(createStarterPaperWorldScene());
    expect(scene.stickers).toHaveLength(0);

    const invalidAdd = addStickerToScene(scene, 'imaginary-dragon');
    expect(invalidAdd.added).toBeNull();
    expect(invalidAdd.scene.stickers).toHaveLength(0);

    const addedResult = addStickerToScene(scene, 'koala');
    expect(addedResult.added).not.toBeNull();
    const koalaId = addedResult.added!.id;
    scene = addedResult.scene;

    scene = moveStickerInScene(scene, koalaId, 0.75, 0.4, 360, 260);
    expect(scene.stickers[0].x).toBe(0.75);
    expect(scene.stickers[0].y).toBe(0.4);

    scene = resizeStickerInScene(scene, koalaId, 'large');
    expect(scene.stickers[0].size).toBe('large');

    scene = toggleFlipStickerInScene(scene, koalaId);
    expect(scene.stickers[0].flipped).toBe(true);
    scene = toggleFlipStickerInScene(scene, koalaId);
    expect(scene.stickers[0].flipped).toBe(false);

    scene = setSceneBackdrop(scene, 'night');
    expect(scene.backdrop).toBe('night');

    scene = removeStickerFromScene(scene, koalaId);
    expect(scene.stickers).toHaveLength(0);

    for (let i = 0; i < MAX_PAPER_STICKERS; i += 1) {
      const next = addStickerToScene(scene, 'star');
      expect(next.added).not.toBeNull();
      scene = next.scene;
    }
    expect(scene.stickers).toHaveLength(MAX_PAPER_STICKERS);
    expect(addStickerToScene(scene, 'star').added).toBeNull();
  });

  it('finds the top-most sticker at a board point', () => {
    const bottom: PaperSticker = {
      id: 'bottom',
      picture: 'house',
      x: 0.5,
      y: 0.5,
      size: 'large',
      flipped: false,
    };
    const top: PaperSticker = {
      id: 'top',
      picture: 'fox',
      x: 0.5,
      y: 0.5,
      size: 'medium',
      flipped: false,
    };
    const hit = findStickerAtPoint([bottom, top], 180, 130, 360, 260);
    expect(hit?.id).toBe('top');
    expect(findStickerAtPoint([bottom, top], 10, 10, 360, 260)).toBeUndefined();
  });

  it('places a dragged sticker at the clamped custom drop position', () => {
    const empty = clearSceneStickers(createStarterPaperWorldScene());
    const dropped = addStickerToScene(empty, 'owl', {
      x: 0.35,
      y: 0.42,
      boardWidth: 340,
      boardHeight: 340,
    });
    expect(dropped.added?.x).toBe(0.35);
    expect(dropped.added?.y).toBe(0.42);
  });
});
