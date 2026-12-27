import { GAME_REGISTRY, getGameById, getGameRoute, getVisibleGames, isGameId } from './registry';

describe('game registry', () => {
  it('filters hidden games from visible games', () => {
    const visibleGames = getVisibleGames({
      hiddenGames: ['drawing'],
      enableUnfinishedGames: false,
    });

    expect(visibleGames.map((game) => game.id)).not.toContain('drawing');
    expect(visibleGames.map((game) => game.id)).toContain('number-picnic');
    expect(visibleGames.map((game) => game.id)).toContain('zen-sand');
    expect(visibleGames.map((game) => game.id)).toContain('soft-chimes');
    expect(visibleGames.map((game) => game.id)).toContain('memory-snap');
  });

  it('includes all released new games on the home shelf', () => {
    for (const id of [
      'number-picnic',
      'zen-sand',
      'soft-chimes',
      'shape-tray',
      'paper-world',
      'garden-stream',
      'quiet-shadows',
      'star-dots',
      'little-garden',
      'little-to-big',
    ] as const) {
      expect(getGameById(id)?.isUnfinished).toBe(false);
      expect(
        getVisibleGames({ hiddenGames: [], enableUnfinishedGames: false }).map((game) => game.id),
      ).toContain(id);
    }
  });

  it('throws for invalid route lookups', () => {
    expect(() => getGameRoute('not-a-game')).toThrow('Unknown game id: not-a-game');
  });

  it('returns undefined for unknown game ids', () => {
    expect(getGameById('not-a-game')).toBeUndefined();
  });

  it('recognizes valid and invalid game ids', () => {
    expect(isGameId('memory-snap')).toBe(true);
    expect(isGameId('number-picnic')).toBe(true);
    expect(isGameId('zen-sand')).toBe(true);
    expect(isGameId('soft-chimes')).toBe(true);
    expect(isGameId('not-a-game')).toBe(false);
    expect(isGameId('toString')).toBe(false);
    expect(isGameId('constructor')).toBe(false);
    expect(isGameId(undefined)).toBe(false);
  });

  it('rejects prototype-chain keys during route lookup', () => {
    expect(() => getGameRoute('toString')).toThrow('Unknown game id: toString');
    expect(() => getGameRoute('constructor')).toThrow('Unknown game id: constructor');
  });

  it('does not include duplicate game ids', () => {
    const ids = GAME_REGISTRY.map((game) => game.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
