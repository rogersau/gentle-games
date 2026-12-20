import { OAT_COLORS, PebbleTint } from '../types';
import type { AppRouteName } from '../types/navigation';
import { APP_ROUTES } from '../types/navigation';
import type { TranslationKey } from '../i18n/types';
import { GAME_OUTCOMES, GameOutcomeDefinition } from './outcomes';

export type GameId =
  | 'memory-snap'
  | 'drawing'
  | 'coloring-in'
  | 'glitter-fall'
  | 'bubble-pop'
  | 'category-match'
  | 'keepy-uppy'
  | 'breathing-garden'
  | 'pattern-train'
  | 'number-picnic'
  | 'domino-trail';
export type GameLaunchMode = 'direct' | 'difficulty-select';

export interface VisibleGamesOptions {
  hiddenGames: readonly GameId[];
  enableUnfinishedGames: boolean;
}

export interface GameDefinition {
  id: GameId;
  route: AppRouteName;
  nameKey: TranslationKey;
  descriptionKey: TranslationKey;
  /**
   * Pebble & Paper botanical tint for this game's pebble/tile. It matches the flat
   * background of the game's gouache icon. Resolve per palette with `colors[tint]`
   * (fill) and `colors[tintInkKey(tint)]` (ink).
   */
  tint: PebbleTint;
  /** Oat-palette value of `tint`, kept for consumers that need a static colour. */
  accentColor: string;
  isUnfinished: boolean;
  launchMode: GameLaunchMode;
  outcome: GameOutcomeDefinition;
}

export const GAME_REGISTRY: readonly GameDefinition[] = [
  {
    id: 'memory-snap',
    route: APP_ROUTES.Game,
    nameKey: 'games.memorySnap.name',
    descriptionKey: 'games.memorySnap.description',
    tint: 'sea',
    accentColor: OAT_COLORS.sea,
    isUnfinished: false,
    launchMode: 'direct',
    outcome: GAME_OUTCOMES['memory-snap'],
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
    outcome: GAME_OUTCOMES.drawing,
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
    outcome: GAME_OUTCOMES['coloring-in'],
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
    outcome: GAME_OUTCOMES['glitter-fall'],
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
    outcome: GAME_OUTCOMES['bubble-pop'],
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
    outcome: GAME_OUTCOMES['category-match'],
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
    outcome: GAME_OUTCOMES['keepy-uppy'],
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
    outcome: GAME_OUTCOMES['breathing-garden'],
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
    outcome: GAME_OUTCOMES['pattern-train'],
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
    outcome: GAME_OUTCOMES['number-picnic'],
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
    outcome: GAME_OUTCOMES['domino-trail'],
  },
] as const;

const GAME_REGISTRY_BY_ID = new Map<GameId, GameDefinition>(
  GAME_REGISTRY.map((game) => [game.id, game]),
);

export function getVisibleGames({
  hiddenGames,
  enableUnfinishedGames,
}: VisibleGamesOptions): readonly GameDefinition[] {
  return GAME_REGISTRY.filter((game) => {
    if (hiddenGames.includes(game.id)) {
      return false;
    }

    if (!enableUnfinishedGames && game.isUnfinished) {
      return false;
    }

    return true;
  });
}

export function isGameId(gameId: string | undefined): gameId is GameId {
  return !!gameId && GAME_REGISTRY_BY_ID.has(gameId as GameId);
}

export function getGameById(gameId: string): GameDefinition | undefined {
  return GAME_REGISTRY_BY_ID.get(gameId as GameId);
}

export function getGameRoute(gameId: string): AppRouteName {
  const game = getGameById(gameId);

  if (!game) {
    throw new Error(`Unknown game id: ${gameId}`);
  }

  return game.route;
}
