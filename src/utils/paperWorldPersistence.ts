import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  clampNormalizedPosition,
  isPaperBackdropId,
  isPaperStickerSize,
  isValidPaperPicture,
  MAX_PAPER_STICKERS,
  type PaperBackdropId,
  type PaperSticker,
  type PaperWorldScene,
} from './paperWorldLogic';

export const PAPER_WORLD_STORAGE_KEY = '@gentle_games_paper_world_v1';
export const PAPER_WORLD_MAX_SERIALIZED_BYTES = 32 * 1024;
const MAX_STICKER_ID_LENGTH = 80;

export interface SavedPaperWorldPayload {
  version: 1;
  backdrop: PaperBackdropId;
  stickers: PaperSticker[];
}

export class PaperWorldPersistenceError extends Error {
  readonly code = 'size';
  constructor(message = 'Paper World scene is too large to save') {
    super(message);
    this.name = 'PaperWorldPersistenceError';
  }
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isFiniteNumber = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value);

/** JSON byte estimate that works in React Native and Jest without Buffer. */
export const serializedPaperWorldBytes = (value: unknown): number => {
  const serialized = JSON.stringify(value);
  try {
    return encodeURIComponent(serialized).replace(/%[0-9A-F]{2}|./g, 'x').length;
  } catch {
    return serialized.length;
  }
};

const sanitizeSticker = (raw: unknown): PaperSticker | null => {
  if (!isRecord(raw)) return null;
  if (typeof raw.id !== 'string' || raw.id.length === 0 || raw.id.length > MAX_STICKER_ID_LENGTH) {
    return null;
  }
  if (!isValidPaperPicture(raw.picture)) return null;
  if (!isFiniteNumber(raw.x) || !isFiniteNumber(raw.y)) return null;
  if (raw.x < -0.5 || raw.x > 1.5 || raw.y < -0.5 || raw.y > 1.5) return null;
  if (!isPaperStickerSize(raw.size)) return null;
  if (typeof raw.flipped !== 'boolean') return null;

  const clamped = clampNormalizedPosition(raw.x, raw.y, raw.size);
  return {
    id: raw.id,
    picture: raw.picture,
    x: clamped.x,
    y: clamped.y,
    size: raw.size,
    flipped: raw.flipped,
  };
};

export const sanitizePaperWorldScene = (raw: unknown): PaperWorldScene | null => {
  if (!isRecord(raw)) return null;
  if (raw.version !== 1) return null;
  if (!isPaperBackdropId(raw.backdrop)) return null;
  if (!Array.isArray(raw.stickers)) return null;

  const seenIds = new Set<string>();
  const stickers: PaperSticker[] = [];

  for (const item of raw.stickers) {
    if (stickers.length >= MAX_PAPER_STICKERS) break;
    const sticker = sanitizeSticker(item);
    if (!sticker) return null;
    if (seenIds.has(sticker.id)) continue;
    seenIds.add(sticker.id);
    stickers.push(sticker);
  }

  return {
    backdrop: raw.backdrop,
    stickers,
  };
};

export const serializePaperWorldScene = (
  scene: PaperWorldScene,
  maxBytes = PAPER_WORLD_MAX_SERIALIZED_BYTES,
): string => {
  const payload: SavedPaperWorldPayload = {
    version: 1,
    backdrop: scene.backdrop,
    stickers: scene.stickers.slice(0, MAX_PAPER_STICKERS).map((sticker) => {
      const clamped = clampNormalizedPosition(sticker.x, sticker.y, sticker.size);
      return {
        id: sticker.id,
        picture: sticker.picture,
        x: clamped.x,
        y: clamped.y,
        size: sticker.size,
        flipped: sticker.flipped,
      };
    }),
  };

  const serialized = JSON.stringify(payload);
  if (serializedPaperWorldBytes(payload) > maxBytes) {
    throw new PaperWorldPersistenceError();
  }
  return serialized;
};

export const loadPaperWorldScene = async (): Promise<PaperWorldScene | null> => {
  try {
    const raw = await AsyncStorage.getItem(PAPER_WORLD_STORAGE_KEY);
    if (!raw) return null;
    const parsed = sanitizePaperWorldScene(JSON.parse(raw));
    if (parsed === null) {
      await AsyncStorage.removeItem(PAPER_WORLD_STORAGE_KEY).catch(() => undefined);
      return null;
    }
    return parsed;
  } catch (error) {
    console.warn('Error loading saved Paper World scene:', error);
    await AsyncStorage.removeItem(PAPER_WORLD_STORAGE_KEY).catch(() => undefined);
    return null;
  }
};

export const savePaperWorldScene = async (scene: PaperWorldScene): Promise<void> => {
  await AsyncStorage.setItem(PAPER_WORLD_STORAGE_KEY, serializePaperWorldScene(scene));
};

export const clearSavedPaperWorldScene = async (): Promise<void> => {
  await AsyncStorage.removeItem(PAPER_WORLD_STORAGE_KEY);
};
