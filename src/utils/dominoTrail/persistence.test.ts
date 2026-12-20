import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  DOMINO_TRAIL_STORAGE_KEY,
  loadDominoStrokes,
  sanitizeDominoStrokes,
  saveDominoStrokes,
  serializeDominoStrokes,
} from './persistence';

describe('dominoTrail persistence', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('round-trips valid domino strokes through serialization and sanitization', () => {
    const strokes = [
      [
        { x: -1.25, z: 0.5, yaw: 1.57, color: 0 },
        { x: -0.7, z: 0.5, yaw: 1.57, color: 3 },
      ],
    ];
    const json = serializeDominoStrokes(strokes);
    const sanitized = sanitizeDominoStrokes(JSON.parse(json));
    expect(sanitized).toEqual(strokes);
  });

  it('rejects malformed or out-of-range payloads', () => {
    expect(sanitizeDominoStrokes(null)).toBeNull();
    expect(sanitizeDominoStrokes({ version: 2, strokes: [] })).toBeNull();
    expect(
      sanitizeDominoStrokes({
        version: 1,
        strokes: [[{ x: 999, z: 0, yaw: 0, color: 0 }]],
      }),
    ).toBeNull();
  });

  it('saves and loads strokes from AsyncStorage', async () => {
    const strokes = [[{ x: 0, z: 0, yaw: 0, color: 2 }]];
    await saveDominoStrokes(strokes);
    expect(AsyncStorage.setItem).toHaveBeenCalledWith(
      DOMINO_TRAIL_STORAGE_KEY,
      serializeDominoStrokes(strokes),
    );

    jest.mocked(AsyncStorage.getItem).mockResolvedValueOnce(serializeDominoStrokes(strokes));
    const loaded = await loadDominoStrokes();
    expect(loaded).toEqual(strokes);
  });

  it('clears corrupt storage and returns null on invalid JSON', async () => {
    const warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => {});
    jest.mocked(AsyncStorage.getItem).mockResolvedValueOnce('{broken-json');

    const loaded = await loadDominoStrokes();
    expect(loaded).toBeNull();
    expect(AsyncStorage.removeItem).toHaveBeenCalledWith(DOMINO_TRAIL_STORAGE_KEY);
    warnSpy.mockRestore();
  });
});
