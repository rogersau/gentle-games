import type { GameId } from '../games/registry';

export type SettingsPage =
  | 'hub'
  | 'games'
  | 'game'
  | 'break'
  | 'language'
  | 'privacy'
  | 'appearance';

export type AppStackParamList = {
  Home: undefined;
  Game: undefined;
  Settings: { page: SettingsPage; gameId?: GameId } | undefined;
  Drawing: undefined;
  ColoringIn: undefined;
  Glitter: undefined;
  Bubble: undefined;
  CategoryMatch: undefined;
  KeepyUppy: undefined;
  BreathingGarden: undefined;
  PatternTrain: undefined;
  NumberPicnic: undefined;
  DominoTrail: undefined;
  ZenSand: undefined;
  SoftChimes: undefined;
  ShapeTray: undefined;
  PaperWorld: undefined;
  GardenStream: undefined;
  QuietShadows: undefined;
  StarDots: undefined;
  LittleGarden: undefined;
  LittleToBig: undefined;
};

export type AppRouteName = keyof AppStackParamList;

export const APP_ROUTES = {
  Home: 'Home',
  Game: 'Game',
  Settings: 'Settings',
  Drawing: 'Drawing',
  ColoringIn: 'ColoringIn',
  Glitter: 'Glitter',
  Bubble: 'Bubble',
  CategoryMatch: 'CategoryMatch',
  KeepyUppy: 'KeepyUppy',
  BreathingGarden: 'BreathingGarden',
  PatternTrain: 'PatternTrain',
  NumberPicnic: 'NumberPicnic',
  DominoTrail: 'DominoTrail',
  ZenSand: 'ZenSand',
  SoftChimes: 'SoftChimes',
  ShapeTray: 'ShapeTray',
  PaperWorld: 'PaperWorld',
  GardenStream: 'GardenStream',
  QuietShadows: 'QuietShadows',
  StarDots: 'StarDots',
  LittleGarden: 'LittleGarden',
  LittleToBig: 'LittleToBig',
} as const satisfies Record<AppRouteName, AppRouteName>;

export function isAppRouteName(routeName: string | undefined): routeName is AppRouteName {
  return !!routeName && Object.prototype.hasOwnProperty.call(APP_ROUTES, routeName);
}
