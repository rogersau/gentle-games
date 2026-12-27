import { gamePictures } from '../assets/game-pictures';

export type PaperBackdropId = 'meadow' | 'pond' | 'town' | 'night' | 'room';

export const PAPER_BACKDROPS: readonly PaperBackdropId[] = [
  'meadow',
  'pond',
  'town',
  'night',
  'room',
];

export type PaperStickerCategoryId = 'animals' | 'nature' | 'places' | 'cosy';

export const PAPER_STICKER_CATEGORY_IDS: readonly PaperStickerCategoryId[] = [
  'animals',
  'nature',
  'places',
  'cosy',
];

export type PaperStickerSize = 'small' | 'medium' | 'large';

export const PAPER_STICKER_SIZES: readonly PaperStickerSize[] = ['small', 'medium', 'large'];

/** Pixel dimensions for placed stickers; even 'small' satisfies the 48px accessible hit target. */
export const STICKER_PIXEL_SIZES: Record<PaperStickerSize, number> = {
  small: 48,
  medium: 64,
  large: 84,
};

export interface PaperPoint {
  x: number;
  y: number;
}

export interface PaperSticker {
  id: string;
  picture: string;
  /** Normalized horizontal center within the scene [0..1]. */
  x: number;
  /** Normalized vertical center within the scene [0..1]. */
  y: number;
  size: PaperStickerSize;
  flipped: boolean;
}

export interface PaperWorldScene {
  backdrop: PaperBackdropId;
  stickers: PaperSticker[];
}

export interface PaperStickerCategory {
  id: PaperStickerCategoryId;
  pictures: readonly string[];
}

export const MAX_PAPER_STICKERS = 24;
export const MAX_PAPER_UNDO_STEPS = 20;

const MIN_NORMALIZED_EDGE = 0.06;
const MAX_NORMALIZED_EDGE = 0.94;
const STICKER_FRAME_PADDING = 6;

export const PAPER_STICKER_CATEGORIES: readonly PaperStickerCategory[] = [
  {
    id: 'animals',
    pictures: [
      'fox',
      'bunny',
      'bear',
      'cat',
      'dog',
      'koala',
      'owl',
      'turtle',
      'frog',
      'snail',
      'butterfly',
      'duck',
      'whale',
      'dino',
      'hedgehog',
      'bee',
    ],
  },
  {
    id: 'nature',
    pictures: [
      'sun',
      'moon',
      'cloud',
      'star',
      'rainbow',
      'flower',
      'daisy',
      'clover',
      'leaf',
      'seedling',
      'acorn',
      'pine-cone',
      'snowflake',
    ],
  },
  {
    id: 'places',
    pictures: [
      'house',
      'castle',
      'hut',
      'school',
      'train',
      'car',
      'bus',
      'boat',
      'airplane',
      'bike',
      'tractor',
      'balloon',
    ],
  },
  {
    id: 'cosy',
    pictures: [
      'teddy',
      'kite',
      'apple',
      'strawberry',
      'cookie',
      'gift',
      'books',
      'guitar',
      'drum',
      'watering-can',
      'rubber-duck',
      'hat',
    ],
  },
];

const SKY_PICTURES = new Set<string>([
  'sun',
  'moon',
  'cloud',
  'star',
  'rainbow',
  'airplane',
  'balloon',
  'kite',
  'snowflake',
]);

const SKY_CANDIDATES: readonly PaperPoint[] = [
  { x: 0.5, y: 0.22 },
  { x: 0.24, y: 0.22 },
  { x: 0.76, y: 0.22 },
  { x: 0.38, y: 0.3 },
  { x: 0.64, y: 0.3 },
  { x: 0.16, y: 0.32 },
  { x: 0.84, y: 0.32 },
];

const GROUND_CANDIDATES: readonly PaperPoint[] = [
  { x: 0.5, y: 0.62 },
  { x: 0.36, y: 0.72 },
  { x: 0.66, y: 0.58 },
  { x: 0.24, y: 0.66 },
  { x: 0.76, y: 0.72 },
  { x: 0.52, y: 0.8 },
  { x: 0.32, y: 0.52 },
  { x: 0.68, y: 0.46 },
  { x: 0.18, y: 0.78 },
  { x: 0.82, y: 0.6 },
];

let nextStickerCounter = 1;

const makeStickerId = (): string => `sticker-${nextStickerCounter++}`;

const round4 = (value: number): number => Math.round(value * 10_000) / 10_000;

export const isPaperBackdropId = (value: unknown): value is PaperBackdropId =>
  typeof value === 'string' && (PAPER_BACKDROPS as readonly string[]).includes(value);

export const isPaperStickerSize = (value: unknown): value is PaperStickerSize =>
  typeof value === 'string' && (PAPER_STICKER_SIZES as readonly string[]).includes(value);

export const isValidPaperPicture = (value: unknown): value is string =>
  typeof value === 'string' &&
  Object.prototype.hasOwnProperty.call(gamePictures, value) &&
  Boolean(gamePictures[value]);

export const getNextBackdrop = (current: PaperBackdropId): PaperBackdropId => {
  const index = PAPER_BACKDROPS.indexOf(current);
  const nextIndex = index < 0 ? 0 : (index + 1) % PAPER_BACKDROPS.length;
  return PAPER_BACKDROPS[nextIndex];
};

/**
 * Keeps a sticker center cleanly within the scene frame so it never clips outside the board.
 */
export const clampNormalizedPosition = (
  x: number,
  y: number,
  size: PaperStickerSize = 'medium',
  boardWidth?: number,
  boardHeight?: number,
): PaperPoint => {
  const safeX = Number.isFinite(x) ? x : 0.5;
  const safeY = Number.isFinite(y) ? y : 0.5;
  const halfPx = STICKER_PIXEL_SIZES[size] / 2 + STICKER_FRAME_PADDING;

  const padX =
    boardWidth && Number.isFinite(boardWidth) && boardWidth > 0
      ? Math.min(0.35, Math.max(MIN_NORMALIZED_EDGE, halfPx / boardWidth))
      : MIN_NORMALIZED_EDGE;
  const padY =
    boardHeight && Number.isFinite(boardHeight) && boardHeight > 0
      ? Math.min(0.35, Math.max(MIN_NORMALIZED_EDGE, halfPx / boardHeight))
      : MIN_NORMALIZED_EDGE;

  const minX = Math.min(padX, 0.5);
  const maxX = Math.max(1 - padX, 0.5);
  const minY = Math.min(padY, 0.5);
  const maxY = Math.max(1 - padY, 0.5);

  return {
    x: round4(Math.max(minX, Math.min(maxX, safeX))),
    y: round4(Math.max(minY, Math.min(maxY, safeY))),
  };
};

/**
 * Picks a calm open spot on the scene for one-tap sticker placement.
 * Sky items naturally prefer the upper sky first; ground items prefer the lower scene.
 */
export const findOpenStickerPosition = (
  stickers: readonly PaperSticker[],
  picture?: string,
): PaperPoint => {
  const orderedCandidates =
    picture && SKY_PICTURES.has(picture)
      ? [...SKY_CANDIDATES, ...GROUND_CANDIDATES]
      : [...GROUND_CANDIDATES, ...SKY_CANDIDATES];

  for (const candidate of orderedCandidates) {
    const tooClose = stickers.some((s) => Math.hypot(s.x - candidate.x, s.y - candidate.y) < 0.14);
    if (!tooClose) {
      return candidate;
    }
  }

  const angle = stickers.length * 1.35;
  const radius = 0.14 + (stickers.length % 4) * 0.055;
  return {
    x: round4(
      Math.max(
        MIN_NORMALIZED_EDGE + 0.06,
        Math.min(MAX_NORMALIZED_EDGE - 0.06, 0.5 + Math.cos(angle) * radius),
      ),
    ),
    y: round4(
      Math.max(
        MIN_NORMALIZED_EDGE + 0.08,
        Math.min(MAX_NORMALIZED_EDGE - 0.08, 0.54 + Math.sin(angle) * radius),
      ),
    ),
  };
};

export const createPaperSticker = (
  picture: string,
  existingStickers: readonly PaperSticker[],
  overrides?: Partial<Pick<PaperSticker, 'id' | 'x' | 'y' | 'size' | 'flipped'>>,
): PaperSticker => {
  const size = overrides?.size ?? 'medium';
  const open = findOpenStickerPosition(existingStickers, picture);
  const pos = clampNormalizedPosition(overrides?.x ?? open.x, overrides?.y ?? open.y, size);
  return {
    id: overrides?.id ?? makeStickerId(),
    picture,
    x: pos.x,
    y: pos.y,
    size,
    flipped: overrides?.flipped ?? false,
  };
};

export const addStickerToScene = (
  scene: PaperWorldScene,
  picture: string,
  position?: { x: number; y: number; boardWidth?: number; boardHeight?: number },
): { scene: PaperWorldScene; added: PaperSticker | null } => {
  if (scene.stickers.length >= MAX_PAPER_STICKERS || !isValidPaperPicture(picture)) {
    return { scene, added: null };
  }
  const overrides = position
    ? clampNormalizedPosition(
        position.x,
        position.y,
        'medium',
        position.boardWidth,
        position.boardHeight,
      )
    : undefined;
  const added = createPaperSticker(picture, scene.stickers, overrides);
  return {
    scene: {
      ...scene,
      stickers: [...scene.stickers, added],
    },
    added,
  };
};

export const moveStickerInScene = (
  scene: PaperWorldScene,
  stickerId: string,
  x: number,
  y: number,
  boardWidth?: number,
  boardHeight?: number,
): PaperWorldScene => ({
  ...scene,
  stickers: scene.stickers.map((sticker) => {
    if (sticker.id !== stickerId) return sticker;
    const clamped = clampNormalizedPosition(x, y, sticker.size, boardWidth, boardHeight);
    return { ...sticker, x: clamped.x, y: clamped.y };
  }),
});

export const resizeStickerInScene = (
  scene: PaperWorldScene,
  stickerId: string,
  size: PaperStickerSize,
): PaperWorldScene => ({
  ...scene,
  stickers: scene.stickers.map((sticker) => {
    if (sticker.id !== stickerId) return sticker;
    return { ...sticker, size };
  }),
});

export const toggleFlipStickerInScene = (
  scene: PaperWorldScene,
  stickerId: string,
): PaperWorldScene => ({
  ...scene,
  stickers: scene.stickers.map((sticker) => {
    if (sticker.id !== stickerId) return sticker;
    return { ...sticker, flipped: !sticker.flipped };
  }),
});

export const removeStickerFromScene = (
  scene: PaperWorldScene,
  stickerId: string,
): PaperWorldScene => ({
  ...scene,
  stickers: scene.stickers.filter((sticker) => sticker.id !== stickerId),
});

export const setSceneBackdrop = (
  scene: PaperWorldScene,
  backdrop: PaperBackdropId,
): PaperWorldScene => ({
  ...scene,
  backdrop,
});

export const clearSceneStickers = (scene: PaperWorldScene): PaperWorldScene => ({
  ...scene,
  stickers: [],
});

/**
 * Finds the top-most placed sticker containing the board pixel coordinate (px, py).
 */
export const findStickerAtPoint = (
  stickers: readonly PaperSticker[],
  px: number,
  py: number,
  boardWidth: number,
  boardHeight: number,
  slop = 10,
): PaperSticker | undefined => {
  if (boardWidth <= 0 || boardHeight <= 0) return undefined;
  for (let i = stickers.length - 1; i >= 0; i -= 1) {
    const sticker = stickers[i];
    const centerX = sticker.x * boardWidth;
    const centerY = sticker.y * boardHeight;
    const half = STICKER_PIXEL_SIZES[sticker.size] / 2 + slop;
    if (Math.abs(px - centerX) <= half && Math.abs(py - centerY) <= half) {
      return sticker;
    }
  }
  return undefined;
};

/**
 * Inviting starter meadow scene so Paper World feels cosy right away.
 */
export const createStarterPaperWorldScene = (): PaperWorldScene => ({
  backdrop: 'meadow',
  stickers: [
    { id: 'starter-sun', picture: 'sun', x: 0.82, y: 0.2, size: 'medium', flipped: false },
    { id: 'starter-cloud', picture: 'cloud', x: 0.25, y: 0.22, size: 'medium', flipped: false },
    { id: 'starter-house', picture: 'house', x: 0.3, y: 0.56, size: 'large', flipped: false },
    { id: 'starter-fox', picture: 'fox', x: 0.62, y: 0.68, size: 'medium', flipped: false },
    { id: 'starter-flower', picture: 'flower', x: 0.16, y: 0.78, size: 'small', flipped: false },
    { id: 'starter-snail', picture: 'snail', x: 0.82, y: 0.8, size: 'small', flipped: false },
  ],
});
