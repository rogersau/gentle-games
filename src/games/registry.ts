import type { PebbleTint } from '../types';
import type { AppRouteName } from '../types/navigation';
import { APP_ROUTES } from '../types/navigation';
import type { TranslationKey } from '../i18n/types';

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
  | 'domino-trail'
  | 'zen-sand'
  | 'soft-chimes'
  | 'shape-tray'
  | 'paper-world'
  | 'garden-stream'
  | 'quiet-shadows'
  | 'star-dots'
  | 'little-garden'
  | 'little-to-big';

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
  isUnfinished: boolean;
}

export const GAME_REGISTRY: readonly GameDefinition[] = [
  {
    id: 'memory-snap',
    route: APP_ROUTES.Game,
    nameKey: 'games.memorySnap.name',
    descriptionKey: 'games.memorySnap.description',
    tint: 'sea',
    isUnfinished: false,
  },
  {
    id: 'drawing',
    route: APP_ROUTES.Drawing,
    nameKey: 'games.drawing.name',
    descriptionKey: 'games.drawing.description',
    tint: 'clay',
    isUnfinished: false,
  },
  {
    id: 'coloring-in',
    route: APP_ROUTES.ColoringIn,
    nameKey: 'games.coloringIn.name',
    descriptionKey: 'games.coloringIn.description',
    tint: 'rose',
    isUnfinished: false,
  },
  {
    id: 'glitter-fall',
    route: APP_ROUTES.Glitter,
    nameKey: 'games.glitterFall.name',
    descriptionKey: 'games.glitterFall.description',
    tint: 'dusk',
    isUnfinished: false,
  },
  {
    id: 'bubble-pop',
    route: APP_ROUTES.Bubble,
    nameKey: 'games.bubblePop.name',
    descriptionKey: 'games.bubblePop.description',
    tint: 'sea',
    isUnfinished: false,
  },
  {
    id: 'category-match',
    route: APP_ROUTES.CategoryMatch,
    nameKey: 'games.categoryMatch.name',
    descriptionKey: 'games.categoryMatch.description',
    tint: 'honey',
    isUnfinished: false,
  },
  {
    id: 'keepy-uppy',
    route: APP_ROUTES.KeepyUppy,
    nameKey: 'games.keepyUppy.name',
    descriptionKey: 'games.keepyUppy.description',
    tint: 'rose',
    isUnfinished: false,
  },
  {
    id: 'breathing-garden',
    route: APP_ROUTES.BreathingGarden,
    nameKey: 'games.breathingGarden.name',
    descriptionKey: 'games.breathingGarden.description',
    tint: 'moss',
    isUnfinished: false,
  },
  {
    id: 'pattern-train',
    route: APP_ROUTES.PatternTrain,
    nameKey: 'games.patternTrain.name',
    descriptionKey: 'games.patternTrain.description',
    tint: 'clay',
    isUnfinished: false,
  },
  {
    id: 'number-picnic',
    route: APP_ROUTES.NumberPicnic,
    nameKey: 'games.numberPicnic.name',
    descriptionKey: 'games.numberPicnic.description',
    tint: 'honey',
    isUnfinished: false,
  },
  {
    id: 'domino-trail',
    route: APP_ROUTES.DominoTrail,
    nameKey: 'games.dominoTrail.name',
    descriptionKey: 'games.dominoTrail.description',
    tint: 'dusk',
    isUnfinished: false,
  },
  {
    id: 'zen-sand',
    route: APP_ROUTES.ZenSand,
    nameKey: 'games.zenSand.name',
    descriptionKey: 'games.zenSand.description',
    tint: 'moss',
    isUnfinished: false,
  },
  {
    id: 'soft-chimes',
    route: APP_ROUTES.SoftChimes,
    nameKey: 'games.softChimes.name',
    descriptionKey: 'games.softChimes.description',
    tint: 'sea',
    isUnfinished: false,
  },
  {
    id: 'shape-tray',
    route: APP_ROUTES.ShapeTray,
    nameKey: 'games.shapeTray.name',
    descriptionKey: 'games.shapeTray.description',
    tint: 'clay',
    isUnfinished: false,
  },
  {
    id: 'paper-world',
    route: APP_ROUTES.PaperWorld,
    nameKey: 'games.paperWorld.name',
    descriptionKey: 'games.paperWorld.description',
    tint: 'rose',
    isUnfinished: false,
  },
  {
    id: 'garden-stream',
    route: APP_ROUTES.GardenStream,
    nameKey: 'games.gardenStream.name',
    descriptionKey: 'games.gardenStream.description',
    tint: 'sea',
    isUnfinished: false,
  },
  {
    id: 'quiet-shadows',
    route: APP_ROUTES.QuietShadows,
    nameKey: 'games.quietShadows.name',
    descriptionKey: 'games.quietShadows.description',
    tint: 'honey',
    isUnfinished: false,
  },
  {
    id: 'star-dots',
    route: APP_ROUTES.StarDots,
    nameKey: 'games.starDots.name',
    descriptionKey: 'games.starDots.description',
    tint: 'dusk',
    isUnfinished: false,
  },
  {
    id: 'little-garden',
    route: APP_ROUTES.LittleGarden,
    nameKey: 'games.littleGarden.name',
    descriptionKey: 'games.littleGarden.description',
    tint: 'moss',
    isUnfinished: false,
  },
  {
    id: 'little-to-big',
    route: APP_ROUTES.LittleToBig,
    nameKey: 'games.littleToBig.name',
    descriptionKey: 'games.littleToBig.description',
    tint: 'clay',
    isUnfinished: false,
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
