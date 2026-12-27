import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  createStarterPaperWorldScene,
  MAX_PAPER_STICKERS,
  type PaperWorldScene,
} from './paperWorldLogic';
import {
  clearSavedPaperWorldScene,
  loadPaperWorldScene,
  PAPER_WORLD_STORAGE_KEY,
  PaperWorldPersistenceError,
  sanitizePaperWorldScene,
  savePaperWorldScene,
  serializePaperWorldScene,
} from './paperWorldPersistence';

describe('paperWorldPersistence', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (AsyncStorage.getItem as jest.Mock).mockResolvedValue(null);
    (AsyncStorage.setItem as jest.Mock).mockResolvedValue(undefined);
    (AsyncStorage.removeItem as jest.Mock).mockResolvedValue(undefined);
  });

  it('serializes and restores a valid Paper World scene accurately', () => {
    const scene: PaperWorldScene = {
      backdrop: 'pond',
      stickers: [
        { id: 's1', picture: 'frog', x: 0.3333333, y: 0.6666666, size: 'medium', flipped: true },
        { id: 's2', picture: 'duck', x: 0.7, y: 0.52, size: 'small', flipped: false },
      ],
    };

    const serialized = serializePaperWorldScene(scene);
    const parsed = sanitizePaperWorldScene(JSON.parse(serialized));

    expect(parsed).toEqual({
      backdrop: 'pond',
      stickers: [
        { id: 's1', picture: 'frog', x: 0.3333, y: 0.6667, size: 'medium', flipped: true },
        { id: 's2', picture: 'duck', x: 0.7, y: 0.52, size: 'small', flipped: false },
      ],
    });
  });

  it('rejects malformed payloads, unknown pictures, and invalid coordinates', () => {
    expect(sanitizePaperWorldScene(null)).toBeNull();
    expect(sanitizePaperWorldScene({ version: 2, backdrop: 'meadow', stickers: [] })).toBeNull();
    expect(sanitizePaperWorldScene({ version: 1, backdrop: 'desert', stickers: [] })).toBeNull();
    expect(
      sanitizePaperWorldScene({ version: 1, backdrop: 'meadow', stickers: 'none' }),
    ).toBeNull();
    expect(
      sanitizePaperWorldScene({
        version: 1,
        backdrop: 'meadow',
        stickers: [
          { id: 's1', picture: 'unknown-pic', x: 0.5, y: 0.5, size: 'medium', flipped: false },
        ],
      }),
    ).toBeNull();
    expect(
      sanitizePaperWorldScene({
        version: 1,
        backdrop: 'meadow',
        stickers: [{ id: 's1', picture: 'fox', x: 10, y: 0.5, size: 'medium', flipped: false }],
      }),
    ).toBeNull();
    expect(
      sanitizePaperWorldScene({
        version: 1,
        backdrop: 'meadow',
        stickers: [{ id: 's1', picture: 'fox', x: 0.5, y: 0.5, size: 'huge', flipped: false }],
      }),
    ).toBeNull();
    expect(
      sanitizePaperWorldScene({
        version: 1,
        backdrop: 'meadow',
        stickers: [{ id: 's1', picture: 'fox', x: 0.5, y: 0.5, size: 'medium', flipped: 'yes' }],
      }),
    ).toBeNull();
  });

  it('deduplicates sticker ids and caps persisted stickers to MAX_PAPER_STICKERS', () => {
    const oversized = Array.from({ length: MAX_PAPER_STICKERS + 5 }, (_, index) => ({
      id: index === 1 ? 'dup-0' : `dup-${index}`,
      picture: 'star',
      x: 0.5,
      y: 0.5,
      size: 'small' as const,
      flipped: false,
    }));

    const sanitized = sanitizePaperWorldScene({
      version: 1,
      backdrop: 'night',
      stickers: oversized,
    });

    expect(sanitized).not.toBeNull();
    expect(sanitized!.stickers.length).toBeLessThanOrEqual(MAX_PAPER_STICKERS);
    const ids = new Set(sanitized!.stickers.map((s) => s.id));
    expect(ids.size).toBe(sanitized!.stickers.length);
  });

  it('enforces the serialized byte budget', () => {
    const starter = createStarterPaperWorldScene();
    expect(() => serializePaperWorldScene(starter, 24)).toThrow(PaperWorldPersistenceError);
  });

  it('loads, saves, clears, and recovers from corrupt storage entries', async () => {
    const scene = createStarterPaperWorldScene();
    await savePaperWorldScene(scene);
    expect(AsyncStorage.setItem).toHaveBeenCalledWith(
      PAPER_WORLD_STORAGE_KEY,
      serializePaperWorldScene(scene),
    );

    (AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce(serializePaperWorldScene(scene));
    expect(await loadPaperWorldScene()).toEqual(scene);

    const warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    (AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce('{broken json');
    expect(await loadPaperWorldScene()).toBeNull();
    expect(AsyncStorage.removeItem).toHaveBeenCalledWith(PAPER_WORLD_STORAGE_KEY);
    warnSpy.mockRestore();

    (AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce(
      JSON.stringify({ version: 1, backdrop: 'invalid', stickers: [] }),
    );
    expect(await loadPaperWorldScene()).toBeNull();
    expect(AsyncStorage.removeItem).toHaveBeenCalledTimes(2);

    await clearSavedPaperWorldScene();
    expect(AsyncStorage.removeItem).toHaveBeenCalledTimes(3);
  });
});
