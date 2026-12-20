import AsyncStorage from '@react-native-async-storage/async-storage';
import { DOMINO_PALETTE, MAX_DOMINO_COUNT, type DominoStroke, type DominoTile } from './path';

export const DOMINO_TRAIL_STORAGE_KEY = '@gentle_games_domino_trail_v1';

interface SavedDominoTrailPayload {
  version: 1;
  strokes: DominoStroke[];
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function sanitizeTile(value: unknown): DominoTile | null {
  if (!value || typeof value !== 'object') return null;
  const candidate = value as Record<string, unknown>;
  if (!isFiniteNumber(candidate.x) || !isFiniteNumber(candidate.z)) return null;
  if (!isFiniteNumber(candidate.yaw) || !isFiniteNumber(candidate.color)) return null;
  if (Math.abs(candidate.x) > 50 || Math.abs(candidate.z) > 50) return null;

  const count = DOMINO_PALETTE.length;
  const color = ((Math.floor(candidate.color) % count) + count) % count;

  const tile: DominoTile = {
    x: Number(candidate.x.toFixed(4)),
    z: Number(candidate.z.toFixed(4)),
    yaw: Number(candidate.yaw.toFixed(4)),
    color,
  };
  if (isFiniteNumber(candidate.field)) {
    tile.field = candidate.field;
  }
  return tile;
}

export function sanitizeDominoStrokes(raw: unknown): DominoStroke[] | null {
  if (!raw || typeof raw !== 'object') return null;
  const payload = raw as Record<string, unknown>;
  if (payload.version !== 1 || !Array.isArray(payload.strokes)) return null;

  const result: DominoStroke[] = [];
  let total = 0;

  for (const rawStroke of payload.strokes) {
    if (!Array.isArray(rawStroke)) return null;
    const stroke: DominoTile[] = [];
    for (const rawTile of rawStroke) {
      if (total >= MAX_DOMINO_COUNT) break;
      const tile = sanitizeTile(rawTile);
      if (!tile) return null;
      stroke.push(tile);
      total += 1;
    }
    if (stroke.length > 0) {
      result.push(stroke);
    }
  }

  return result;
}

export function serializeDominoStrokes(strokes: readonly DominoStroke[]): string {
  const payload: SavedDominoTrailPayload = {
    version: 1,
    strokes: strokes.map((stroke) =>
      stroke.map((t) => ({
        x: Number(t.x.toFixed(4)),
        z: Number(t.z.toFixed(4)),
        yaw: Number(t.yaw.toFixed(4)),
        color: t.color,
      })),
    ),
  };
  return JSON.stringify(payload);
}

export async function loadDominoStrokes(): Promise<DominoStroke[] | null> {
  try {
    const raw = await AsyncStorage.getItem(DOMINO_TRAIL_STORAGE_KEY);
    if (!raw) return null;
    const parsed = sanitizeDominoStrokes(JSON.parse(raw));
    if (parsed === null) {
      await AsyncStorage.removeItem(DOMINO_TRAIL_STORAGE_KEY);
      return null;
    }
    return parsed;
  } catch (error) {
    console.warn('Error loading saved domino trail:', error);
    await AsyncStorage.removeItem(DOMINO_TRAIL_STORAGE_KEY).catch(() => undefined);
    return null;
  }
}

export async function saveDominoStrokes(strokes: readonly DominoStroke[]): Promise<void> {
  if (strokes.length === 0) {
    await AsyncStorage.setItem(DOMINO_TRAIL_STORAGE_KEY, serializeDominoStrokes([]));
    return;
  }
  await AsyncStorage.setItem(DOMINO_TRAIL_STORAGE_KEY, serializeDominoStrokes(strokes));
}
