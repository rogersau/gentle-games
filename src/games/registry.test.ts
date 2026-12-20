import { OAT_COLORS } from '../types';
import { APP_ROUTES } from '../types/navigation';
import { GAME_REGISTRY, getGameById, getGameRoute, getVisibleGames, isGameId } from './registry';
import { GAME_OUTCOMES } from './outcomes';

describe('game registry', () => {
  it('filters hidden and unfinished games from visible games', () => {
    const visibleGames = getVisibleGames({
      hiddenGames: ['drawing'],
      enableUnfinishedGames: false,
    });

    expect(visibleGames.map((game) => game.id)).not.toContain('drawing');
    expect(visibleGames.map((game) => game.id)).not.toContain('number-picnic');
    expect(visibleGames.map((game) => game.id)).toContain('memory-snap');
  });

  it('keeps Number Picnic behind the unfinished gate until child validation', () => {
    expect(getGameById('number-picnic')?.isUnfinished).toBe(true);
    expect(
      getVisibleGames({ hiddenGames: [], enableUnfinishedGames: false }).map((game) => game.id),
    ).not.toContain('number-picnic');
  });

  it('keeps every game route aligned with the registry contract', () => {
    expect(
      Object.fromEntries(GAME_REGISTRY.map((game) => [game.id, game.route])) as Record<
        string,
        string
      >,
    ).toEqual({
      'memory-snap': APP_ROUTES.Game,
      drawing: APP_ROUTES.Drawing,
      'coloring-in': APP_ROUTES.ColoringIn,
      'glitter-fall': APP_ROUTES.Glitter,
      'bubble-pop': APP_ROUTES.Bubble,
      'category-match': APP_ROUTES.CategoryMatch,
      'keepy-uppy': APP_ROUTES.KeepyUppy,
      'breathing-garden': APP_ROUTES.BreathingGarden,
      'pattern-train': APP_ROUTES.PatternTrain,
      'number-picnic': APP_ROUTES.NumberPicnic,
      'domino-trail': APP_ROUTES.DominoTrail,
    });

    for (const game of GAME_REGISTRY) {
      expect(game.route).toBe(APP_ROUTES[game.route]);
    }
  });

  it('returns routes for direct game id lookups', () => {
    expect(getGameRoute('memory-snap')).toBe(APP_ROUTES.Game);
    expect(getGameRoute('drawing')).toBe(APP_ROUTES.Drawing);
    expect(getGameRoute('number-picnic')).toBe(APP_ROUTES.NumberPicnic);
  });

  it('returns the full game definition for direct id lookups', () => {
    expect(getGameById('memory-snap')).toEqual(
      expect.objectContaining({
        id: 'memory-snap',
        route: APP_ROUTES.Game,
        nameKey: 'games.memorySnap.name',
        descriptionKey: 'games.memorySnap.description',
        tint: 'sea',
        accentColor: OAT_COLORS.sea,
        isUnfinished: false,
        launchMode: 'direct',
        outcome: GAME_OUTCOMES['memory-snap'],
      }),
    );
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

  it('includes required metadata for every game', () => {
    expect(GAME_REGISTRY.map(({ outcome: _outcome, ...game }) => game)).toEqual([
      {
        id: 'memory-snap',
        route: APP_ROUTES.Game,
        nameKey: 'games.memorySnap.name',
        descriptionKey: 'games.memorySnap.description',
        tint: 'sea',
        accentColor: OAT_COLORS.sea,
        isUnfinished: false,
        launchMode: 'direct',
      },
      {
        id: 'drawing',
        route: APP_ROUTES.Drawing,
        nameKey: 'games.drawing.name',
        descriptionKey: 'games.drawing.description',
        tint: 'clay',
        accentColor: OAT_COLORS.clay,
        isUnfinished: false,
        launchMode: 'direct',
      },
      {
        id: 'coloring-in',
        route: APP_ROUTES.ColoringIn,
        nameKey: 'games.coloringIn.name',
        descriptionKey: 'games.coloringIn.description',
        tint: 'rose',
        accentColor: OAT_COLORS.rose,
        isUnfinished: false,
        launchMode: 'direct',
      },
      {
        id: 'glitter-fall',
        route: APP_ROUTES.Glitter,
        nameKey: 'games.glitterFall.name',
        descriptionKey: 'games.glitterFall.description',
        tint: 'dusk',
        accentColor: OAT_COLORS.dusk,
        isUnfinished: false,
        launchMode: 'direct',
      },
      {
        id: 'bubble-pop',
        route: APP_ROUTES.Bubble,
        nameKey: 'games.bubblePop.name',
        descriptionKey: 'games.bubblePop.description',
        tint: 'sea',
        accentColor: OAT_COLORS.sea,
        isUnfinished: false,
        launchMode: 'direct',
      },
      {
        id: 'category-match',
        route: APP_ROUTES.CategoryMatch,
        nameKey: 'games.categoryMatch.name',
        descriptionKey: 'games.categoryMatch.description',
        tint: 'honey',
        accentColor: OAT_COLORS.honey,
        isUnfinished: false,
        launchMode: 'direct',
      },
      {
        id: 'keepy-uppy',
        route: APP_ROUTES.KeepyUppy,
        nameKey: 'games.keepyUppy.name',
        descriptionKey: 'games.keepyUppy.description',
        tint: 'rose',
        accentColor: OAT_COLORS.rose,
        isUnfinished: false,
        launchMode: 'direct',
      },
      {
        id: 'breathing-garden',
        route: APP_ROUTES.BreathingGarden,
        nameKey: 'games.breathingGarden.name',
        descriptionKey: 'games.breathingGarden.description',
        tint: 'moss',
        accentColor: OAT_COLORS.moss,
        isUnfinished: false,
        launchMode: 'direct',
      },
      {
        id: 'pattern-train',
        route: APP_ROUTES.PatternTrain,
        nameKey: 'games.patternTrain.name',
        descriptionKey: 'games.patternTrain.description',
        tint: 'clay',
        accentColor: OAT_COLORS.clay,
        isUnfinished: false,
        launchMode: 'direct',
      },
      {
        id: 'number-picnic',
        route: APP_ROUTES.NumberPicnic,
        nameKey: 'games.numberPicnic.name',
        descriptionKey: 'games.numberPicnic.description',
        tint: 'honey',
        accentColor: OAT_COLORS.honey,
        isUnfinished: true,
        launchMode: 'direct',
      },
      {
        id: 'domino-trail',
        route: APP_ROUTES.DominoTrail,
        nameKey: 'games.dominoTrail.name',
        descriptionKey: 'games.dominoTrail.description',
        tint: 'dusk',
        accentColor: OAT_COLORS.dusk,
        isUnfinished: false,
        launchMode: 'direct',
      },
    ]);

    for (const game of GAME_REGISTRY) {
      expect(game.outcome).toBe(GAME_OUTCOMES[game.id]);
      expect(game.outcome.prohibitedClaims).toContain('therapy or treatment');
      expect(game.outcome.usabilityIndicators.length).toBeGreaterThan(0);
      expect(game.outcome.accessibilityAndSensoryAssumptions.length).toBeGreaterThan(0);
      if (game.outcome.mode !== 'guided-practice') {
        expect(game.outcome.recordPerformance).toBe(false);
      }
    }
  });
});
