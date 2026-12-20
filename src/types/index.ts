export type TileType = 'animal' | 'shape';

export interface Tile {
  id: string;
  value: string;
  name?: string;
  type: TileType;
  isFlipped: boolean;
  isMatched: boolean;
}

export type Difficulty = 'easy' | 'medium' | 'hard';
export type Movement = 'still' | 'gentle' | 'lively';
/**
 * Persisted colour preference. 'light' is the Oat palette and 'dark' is the Dusk palette;
 * the legacy names are kept so existing saved settings keep working unchanged.
 */
export type ColorMode = 'light' | 'dark' | 'seaglass' | 'stone' | 'system';

export interface ThemeColors {
  background: string;
  cardBack: string;
  cardFront: string;
  text: string;
  textLight: string;
  primary: string;
  secondary: string;
  success: string;
  matched: string;
  surfaceGame: string;
  // Extended semantic tokens
  surface: string;
  surfaceElevated: string;
  border: string;
  borderSubtle: string;
  overlay: string;
  accent: string;
  danger: string;
  sunken: string;
  line: string;
  outline: string;
  sky: string;
  skyInk: string;
  lavender: string;
  lavenderInk: string;
  sage: string;
  sageInk: string;
  peach: string;
  peachInk: string;
  butter: string;
  rose: string;
  // Pebble & Paper tokens (see DESIGN.md)
  /** Solid 3px tonal lip under raised sheets — replaces blurred drop shadows. */
  lip: string;
  /** Primary action pill fill, its ink and its lip. */
  action: string;
  actionInk: string;
  actionLip: string;
  /** Keyboard / switch-access focus ring. */
  focus: string;
  /** Botanical tints (fills) with paired inks for text and strokes on that tint. */
  moss: string;
  mossInk: string;
  sea: string;
  seaInk: string;
  dusk: string;
  duskInk: string;
  clay: string;
  clayInk: string;
  honey: string;
  honeyInk: string;
  roseInk: string;
  /** Mochi the sleepy river stone. */
  mochi: string;
  mochiHighlight: string;
}

export interface Settings {
  settingsVersion?: number;
  movement: Movement;
  grownUpsHoldGate: boolean;
  /** When enabled, round-based games move to the next round automatically after a gentle pause. */
  autoAdvance?: boolean;
  soundEnabled: boolean;
  soundVolume: number;
  difficulty: Difficulty;
  theme: 'animals' | 'shapes' | 'mixed';
  showCardPreview: boolean;
  keepyUppyEasyMode: boolean;
  colorMode: ColorMode;
  hiddenGames: import('../games/registry').GameId[];
  parentTimerMinutes: number;
  enableUnfinishedGames: boolean;
  language: import('./i18n').SupportedLanguage;
  telemetryEnabled: boolean;
  showMochiInGames: boolean;
  /** When enabled, hide non-essential scores, counters, and milestone celebrations in games. */
  pressureFreeMode?: boolean;
  /** Independently persisted challenge and assistance controls for each game. */
  gameSettings?: import('../games/settings').GameSettingsMap;
}

export type BreathingGardenPhase = 'inhale' | 'exhale';

export interface PatternTrainRound {
  sequence: string[];
  display: string[];
  choices: string[];
  answer: string;
  patternLabel: string;
}

export interface TrainCarriageType {
  emoji: string;
  isMissing: boolean;
}

export interface TrainPatternType {
  carriages: TrainCarriageType[];
  answer: string;
  choices: string[];
  patternLabel: string;
}

export type NumberPicnicStage = '1-3' | '1-5' | '6-10';

export type NumberPicnicMode =
  | 'make-amount'
  | 'find-amount'
  | 'match-numeral'
  | 'more-fewer'
  | 'add-one-more';

export interface NumberPicnicRepresentation {
  quantity: number;
  numeral: number;
  frameCapacity: 5 | 10;
  filledSlots: number[];
}

export interface NumberPicnicChoice {
  id: string;
  quantity: number;
  numeral: number;
  representation: NumberPicnicRepresentation;
}

export interface NumberPicnicGroup {
  id: 'left' | 'right';
  quantity: number;
  representation: NumberPicnicRepresentation;
}

export interface NumberPicnicPrompt {
  itemEmoji: string;
  itemName: string;
  targetCount: number;
  stage: NumberPicnicStage;
  mode: NumberPicnicMode;
  representation: NumberPicnicRepresentation;
  choices: NumberPicnicChoice[];
  groups: NumberPicnicGroup[];
  comparison: 'more' | 'fewer' | null;
}

export type CategoryMatchCategory =
  | 'food'
  | 'toys'
  | 'clothes'
  | 'vehicles'
  | 'buildings'
  | 'instruments'
  | 'animals'
  | 'plants'
  | 'sky';
export type CategoryMatchPack = 'everyday' | 'town' | 'outdoors';
export type CategoryMatchCategoryCount = 2 | 3;

export interface CategoryMatchCategoryConfig {
  id: CategoryMatchCategory;
  example: CategoryMatchItem;
}

export interface CategoryMatchItem {
  id: string;
  emoji: string;
  name: string;
  color: string;
  category: CategoryMatchCategory;
}

export const ANIMALS = [
  { emoji: '🐰', name: 'bunny', color: '#FFB6C1' },
  { emoji: '🐻', name: 'bear', color: '#D2B48C' },
  { emoji: '🐱', name: 'cat', color: '#FFDAB9' },
  { emoji: '🐶', name: 'dog', color: '#F5DEB3' },
  { emoji: '🦊', name: 'fox', color: '#FFA07A' },
  { emoji: '🐼', name: 'panda', color: '#E6E6FA' },
  { emoji: '🐨', name: 'koala', color: '#D3D3D3' },
  { emoji: '🦁', name: 'lion', color: '#F0E68C' },
  { emoji: '🐯', name: 'tiger', color: '#FFD700' },
  { emoji: '🐷', name: 'pig', color: '#FFC0CB' },
  { emoji: '🐸', name: 'frog', color: '#98FB98' },
  { emoji: '🐙', name: 'octopus', color: '#DDA0DD' },
  { emoji: '🦋', name: 'butterfly', color: '#E0FFFF' },
  { emoji: '🐢', name: 'turtle', color: '#90EE90' },
  { emoji: '🦉', name: 'owl', color: '#D8BFD8' },
  { emoji: '🦄', name: 'unicorn', color: '#E6E6FA' },
  { emoji: '🐝', name: 'bee', color: '#FFFACD' },
  { emoji: '🦕', name: 'dino', color: '#98D8C8' },
  { emoji: '🦔', name: 'hedgehog', color: '#D2B48C' },
  { emoji: '🦦', name: 'otter', color: '#C0C0C0' },
  { emoji: '🦥', name: 'sloth', color: '#DEB887' },
  { emoji: '🦫', name: 'beaver', color: '#CD853F' },
  { emoji: '🦨', name: 'skunk', color: '#D3D3D3' },
  { emoji: '🦡', name: 'badger', color: '#A9A9A9' },
  { emoji: '🦝', name: 'raccoon', color: '#C0C0C0' },
  { emoji: '🐓', name: 'rooster', color: '#FF6347' },
  { emoji: '🦆', name: 'duck', color: '#FFD700' },
  { emoji: '🦢', name: 'swan', color: '#FFFAFA' },
  { emoji: '🦜', name: 'parrot', color: '#7FFFD4' },
  { emoji: '🦎', name: 'lizard', color: '#8FBC8F' },
  { emoji: '🐌', name: 'snail', color: '#D2B48C' },
  { emoji: '🦒', name: 'giraffe', color: '#F0E68C' },
  { emoji: '🐞', name: 'ladybug', color: '#FF4500' },
  { emoji: '🪲', name: 'beetle', color: '#8B4513' },
  { emoji: '🦀', name: 'crab', color: '#FF6347' },
  { emoji: '🦞', name: 'lobster', color: '#CD5C5C' },
  { emoji: '🐠', name: 'fish', color: '#87CEEB' },
  { emoji: '🐟', name: 'fish2', color: '#4682B4' },
  { emoji: '🐡', name: 'blowfish', color: '#F4A460' },
  { emoji: '🐬', name: 'dolphin', color: '#00CED1' },
  { emoji: '🐳', name: 'whale', color: '#4169E1' },
  { emoji: '🦩', name: 'flamingo', color: '#FF69B4' },
  { emoji: '🦚', name: 'peacock', color: '#00FA9A' },
  { emoji: '🦤', name: 'dodo', color: '#FFFAFA' },
  { emoji: '🐦', name: 'bird', color: '#87CEEB' },
  { emoji: '🐇', name: 'rabbit', color: '#FFB6C1' },
  { emoji: '🐁', name: 'mouse', color: '#D3D3D3' },
  { emoji: '🐀', name: 'rat', color: '#A9A9A9' },
  { emoji: '🐿️', name: 'chipmunk', color: '#D2691E' },
];

export const CATEGORY_MATCH_FOOD: CategoryMatchItem[] = [
  { id: 'apple', emoji: '🍎', name: 'apple', color: '#FFB6C1', category: 'food' },
  { id: 'banana', emoji: '🍌', name: 'banana', color: '#FFFACD', category: 'food' },
  { id: 'carrot', emoji: '🥕', name: 'carrot', color: '#FFA07A', category: 'food' },
  { id: 'bread', emoji: '🍞', name: 'bread', color: '#DEB887', category: 'food' },
  { id: 'cheese', emoji: '🧀', name: 'cheese', color: '#FFD700', category: 'food' },
  { id: 'cookie', emoji: '🍪', name: 'cookie', color: '#D2B48C', category: 'food' },
  { id: 'strawberry', emoji: '🍓', name: 'strawberry', color: '#DA8278', category: 'food' },
  { id: 'pear', emoji: '🍐', name: 'pear', color: '#B6C883', category: 'food' },
];

export const CATEGORY_MATCH_TOYS: CategoryMatchItem[] = [
  { id: 'teddy', emoji: '🧸', name: 'teddy', color: '#DEB887', category: 'toys' },
  { id: 'ball', emoji: '⚽', name: 'ball', color: '#F5F5F5', category: 'toys' },
  { id: 'puzzle', emoji: '🧩', name: 'puzzle', color: '#FFDAB9', category: 'toys' },
  { id: 'kite', emoji: '🪁', name: 'kite', color: '#E6E6FA', category: 'toys' },
  { id: 'yo-yo', emoji: '🪀', name: 'yo-yo', color: '#DDA0DD', category: 'toys' },
  { id: 'game', emoji: '🎮', name: 'game', color: '#B0C4DE', category: 'toys' },
  { id: 'train', emoji: '🚂', name: 'train', color: '#CE956D', category: 'toys' },
  { id: 'rubber-duck', emoji: '🐤', name: 'rubber-duck', color: '#ECCA75', category: 'toys' },
];

export const CATEGORY_MATCH_CLOTHES: CategoryMatchItem[] = [
  { id: 'shirt', emoji: '👕', name: 'shirt', color: '#87CEEB', category: 'clothes' },
  { id: 'sock', emoji: '🧦', name: 'sock', color: '#F0F8FF', category: 'clothes' },
  { id: 'hat', emoji: '🧢', name: 'hat', color: '#98FB98', category: 'clothes' },
  { id: 'shoe', emoji: '👟', name: 'shoe', color: '#D3D3D3', category: 'clothes' },
  { id: 'dress', emoji: '👗', name: 'dress', color: '#FFB6C1', category: 'clothes' },
  { id: 'coat', emoji: '🧥', name: 'coat', color: '#D2B48C', category: 'clothes' },
  { id: 'mitten', emoji: '🧤', name: 'mitten', color: '#DB9D86', category: 'clothes' },
  { id: 'scarf', emoji: '🧣', name: 'scarf', color: '#9EBAC7', category: 'clothes' },
];

export const CATEGORY_MATCH_CATEGORIES_2: CategoryMatchCategoryConfig[] = [
  { id: 'food', example: CATEGORY_MATCH_FOOD[0] },
  { id: 'toys', example: CATEGORY_MATCH_TOYS[0] },
];

export const CATEGORY_MATCH_CATEGORIES_3: CategoryMatchCategoryConfig[] = [
  ...CATEGORY_MATCH_CATEGORIES_2,
  { id: 'clothes', example: CATEGORY_MATCH_CLOTHES[0] },
];

// The starter rule is deliberately limited to two concrete, familiar groups.
export const CATEGORY_MATCH_CATEGORIES = CATEGORY_MATCH_CATEGORIES_2;

// Memory Snap's non-animal pool contains familiar places, objects, food, and nature.
const familiarObjects = [
  { emoji: '🏠', name: 'house', color: '#FFE4C4' },
  { emoji: '🏫', name: 'school', color: '#F5DEB3' },
  { emoji: '🏰', name: 'castle', color: '#E6E6FA' },
  { emoji: '🏥', name: 'hospital', color: '#F0F8FF' },
  { emoji: '🏡', name: 'home-garden', color: '#FFE4E1' },
  { emoji: '🛖', name: 'hut', color: '#DEB887' },
  { emoji: '🚗', name: 'car', color: '#ADD8E6' },
  { emoji: '🚌', name: 'bus', color: '#FFDAB9' },
  { emoji: '🚜', name: 'tractor', color: '#F0E68C' },
  { emoji: '🚲', name: 'bike', color: '#B0E0E6' },
  { emoji: '🚤', name: 'boat', color: '#87CEEB' },
  { emoji: '🛸', name: 'ufo', color: '#E6E6FA' },
  { emoji: '🚁', name: 'helicopter', color: '#C0C0C0' },
  { emoji: '✈️', name: 'airplane', color: '#E0FFFF' },
  { emoji: '🎈', name: 'balloon', color: '#FFB6C1' },
  { emoji: '🎀', name: 'ribbon', color: '#FFC0CB' },
  { emoji: '🔔', name: 'bell', color: '#FFD700' },
  { emoji: '🎁', name: 'gift', color: '#FFB6C1' },
  { emoji: '📚', name: 'books', color: '#ADD8E6' },
  { emoji: '🖍️', name: 'crayon', color: '#FFA07A' },
  { emoji: '🧃', name: 'juice', color: '#FFFACD' },
  { emoji: '🌙', name: 'moon', color: '#E6E6FA' },
  { emoji: '☀️', name: 'sun', color: '#FFFACD' },
  { emoji: '☁️', name: 'cloud', color: '#F0F8FF' },
  { emoji: '🌸', name: 'flower', color: '#FFE4E1' },
  { emoji: '🍀', name: 'clover', color: '#98FB98' },
  { emoji: '🍁', name: 'leaf', color: '#FFDAB9' },
  { emoji: '🌈', name: 'rainbow', color: '#E6E6FA' },
  { emoji: '⚡', name: 'lightning', color: '#FFFACD' },
  { emoji: '❄️', name: 'snowflake', color: '#E0FFFF' },
  { emoji: '🎸', name: 'guitar', color: '#C7C5AB' },
  { emoji: '🥁', name: 'drum', color: '#C7C5AB' },
  { emoji: 'tambourine', name: 'tambourine', color: '#C7C5AB' },
  { emoji: 'xylophone', name: 'xylophone', color: '#C7C5AB' },
  { emoji: '🎺', name: 'trumpet', color: '#C7C5AB' },
  { emoji: '🪗', name: 'accordion', color: '#C7C5AB' },
  { emoji: '🌱', name: 'seedling', color: '#C7C5AB' },
  { emoji: 'pine-cone', name: 'pine-cone', color: '#C7C5AB' },
  { emoji: 'acorn', name: 'acorn', color: '#C7C5AB' },
  { emoji: '🌼', name: 'daisy', color: '#C7C5AB' },
  { emoji: '⭐', name: 'star', color: '#C7C5AB' },
  { emoji: 'watering-can', name: 'watering-can', color: '#C7C5AB' },
  { emoji: 'trowel', name: 'trowel', color: '#C7C5AB' },
  { emoji: 'beehive', name: 'beehive', color: '#C7C5AB' },
  { emoji: '⌛', name: 'hourglass', color: '#C7C5AB' },
  { emoji: '✏️', name: 'pencil', color: '#C7C5AB' },
  { emoji: '⏰', name: 'alarm-clock', color: '#C7C5AB' },
  { emoji: '🫧', name: 'bubbles', color: '#C7C5AB' },
];

type PictureItem = (typeof familiarObjects)[number];

function sortingGroup(
  category: CategoryMatchCategory,
  pictures: PictureItem[],
): CategoryMatchItem[] {
  return pictures.map((picture) => ({ ...picture, id: picture.name, category }));
}

const vehicles = sortingGroup(
  'vehicles',
  familiarObjects.filter((picture) =>
    ['car', 'bus', 'tractor', 'bike', 'boat', 'airplane', 'helicopter'].includes(picture.name),
  ),
);
const buildings = sortingGroup(
  'buildings',
  familiarObjects.filter((picture) =>
    ['house', 'school', 'castle', 'hospital', 'home-garden', 'hut'].includes(picture.name),
  ),
);
const instruments = sortingGroup(
  'instruments',
  familiarObjects.filter((picture) =>
    ['guitar', 'drum', 'tambourine', 'xylophone', 'trumpet', 'accordion'].includes(picture.name),
  ),
);
const animals = sortingGroup(
  'animals',
  ANIMALS.filter((picture) =>
    ['bunny', 'koala', 'fox', 'frog', 'giraffe', 'turtle', 'owl', 'butterfly'].includes(
      picture.name,
    ),
  ),
);
const plants = sortingGroup(
  'plants',
  familiarObjects.filter((picture) =>
    ['flower', 'clover', 'leaf', 'seedling', 'pine-cone', 'acorn', 'daisy'].includes(picture.name),
  ),
);
const sky = sortingGroup(
  'sky',
  familiarObjects.filter((picture) =>
    ['moon', 'sun', 'cloud', 'rainbow', 'lightning', 'snowflake', 'star'].includes(picture.name),
  ),
);

export const CATEGORY_MATCH_PACKS: Record<CategoryMatchPack, CategoryMatchCategoryConfig[]> = {
  everyday: CATEGORY_MATCH_CATEGORIES_3,
  town: [vehicles, buildings, instruments].map(([example]) => ({ id: example.category, example })),
  outdoors: [animals, plants, sky].map(([example]) => ({ id: example.category, example })),
};

export const CATEGORY_MATCH_ITEMS: CategoryMatchItem[] = [
  ...CATEGORY_MATCH_FOOD,
  ...CATEGORY_MATCH_TOYS,
  ...CATEGORY_MATCH_CLOTHES,
  ...vehicles,
  ...buildings,
  ...instruments,
  ...animals,
  ...plants,
  ...sky,
];

export const MEMORY_SNAP_OBJECTS = [
  ...CATEGORY_MATCH_FOOD,
  ...CATEGORY_MATCH_TOYS,
  ...CATEGORY_MATCH_CLOTHES,
  ...familiarObjects,
];

// Some older rounds store a symbol without a picture name.
export const pictureNameByValue = new Map(
  [...ANIMALS, ...MEMORY_SNAP_OBJECTS].map(({ emoji, name }) => [emoji, name]),
);
pictureNameByValue.set('🌟', 'star');

export const PATTERN_TRAIN_EMOJIS = ['🚂', '🌟', '🌈', '🌸', '☁️', '🫧', '🍓', '🧸'];

export const NUMBER_PICNIC_ITEMS = [
  { emoji: '🍓', name: 'berries' },
  { emoji: '🍎', name: 'apples' },
  { emoji: '🥕', name: 'carrots' },
  { emoji: '⭐', name: 'stars' },
  { emoji: '🌼', name: 'flowers' },
];

/**
 * Keepy Uppy balloon palette — calm matte botanical pigments (Pebble & Paper).
 * Mid-tone so every balloon stays clearly distinct from both the light paper/well
 * surfaces (Oat, Sea Glass, Stone) and the dim Dusk surfaces, without neon saturation.
 * None of these match a palette's primary, success or cardBack token exactly.
 */
export const BALLOON_PALETTE = [
  '#C98B6B', // Terracotta clay
  '#C49A4C', // Honey ochre
  '#C98F94', // Dusty rose
  '#8FA67E', // Moss
  '#7FA8A2', // Sea glass
  '#8D97BE', // Dusk slate
  '#A88AA6', // Heather plum
  '#D0946F', // Apricot
  '#9AA36F', // Olive sage
  '#7E9BB5', // Harbour blue
] as const;

/** Botanical tints shared by every palette; each has a paired `${tint}Ink` token. */
export type PebbleTint = 'moss' | 'sea' | 'dusk' | 'clay' | 'honey' | 'rose';

export const PEBBLE_TINTS: readonly PebbleTint[] = ['moss', 'sea', 'dusk', 'clay', 'honey', 'rose'];

/** Theme key of the readable ink paired with a tint (e.g. 'moss' → 'mossInk'). */
export const tintInkKey = (tint: PebbleTint): `${PebbleTint}Ink` => `${tint}Ink`;

// ─── Pebble & Paper sensory palettes ─────────────────────────────
// Matte, warm and calm. No pure white or pure black anywhere. Every ink/fill pair is
// verified in src/ui/contrast.test.ts (>= 4.5:1 text, >= 3:1 controls). See DESIGN.md.

/** Oat — warm daylight. The default light palette. */
export const OAT_COLORS: ThemeColors = {
  // Paper layers
  background: '#EFEAE1',
  surface: '#F8F5EF',
  surfaceElevated: '#F8F5EF',
  surfaceGame: '#E5DFD3',
  sunken: '#E5DFD3',
  line: '#DAD2C4',
  border: '#DAD2C4',
  borderSubtle: '#E3DCD0',
  lip: '#D6CDBD',
  outline: '#827A6D',
  // Ink
  text: '#3A3F3B',
  textLight: '#5C615B',
  // Action pill
  action: '#B9C7AC',
  actionInk: '#2E3A2B',
  actionLip: '#9DAD8F',
  focus: '#6E80A8',
  // Botanical tints and paired inks
  moss: '#DCE3D3',
  mossInk: '#4A6346',
  sea: '#D5E2E0',
  seaInk: '#3D615D',
  dusk: '#DDDFEA',
  duskInk: '#4D5679',
  clay: '#EDD9CC',
  clayInk: '#85513A',
  honey: '#EFE2C3',
  honeyInk: '#785D24',
  rose: '#ECD9D8',
  roseInk: '#844B4F',
  // Legacy accent aliases (sky = sea, lavender = dusk, sage = moss, peach = clay, butter = honey)
  sky: '#D5E2E0',
  skyInk: '#3D615D',
  lavender: '#DDDFEA',
  lavenderInk: '#4D5679',
  sage: '#DCE3D3',
  sageInk: '#4A6346',
  peach: '#EDD9CC',
  peachInk: '#85513A',
  butter: '#EFE2C3',
  // Mochi
  mochi: '#D9BFAE',
  mochiHighlight: '#EAD8CB',
  // Legacy semantic roles
  primary: '#B9C7AC',
  secondary: '#EDD9CC',
  accent: '#DDDFEA',
  success: '#C6D2BA',
  matched: '#DCE3D3',
  danger: '#EDD9CC',
  cardBack: '#DDDFEA',
  cardFront: '#F8F5EF',
  overlay: 'rgba(58, 63, 59, 0.36)',
};

/** Dusk — evening light that stays dim. The dark palette. */
export const DUSK_COLORS: ThemeColors = {
  // Paper layers
  background: '#1F2328',
  surface: '#2A2F35',
  surfaceElevated: '#2A2F35',
  surfaceGame: '#181B1F',
  sunken: '#181B1F',
  line: '#3A4048',
  border: '#3A4048',
  borderSubtle: '#30353C',
  lip: '#14171A',
  outline: '#8A857D',
  // Ink
  text: '#E4DFD6',
  textLight: '#A8A39A',
  // Action pill
  action: '#93A684',
  actionInk: '#1B2418',
  actionLip: '#6E8061',
  focus: '#9FB0D8',
  // Botanical tints and paired inks
  moss: '#323E2F',
  mossInk: '#C1D3B6',
  sea: '#2C3D3C',
  seaInk: '#B3D2CD',
  dusk: '#333950',
  duskInk: '#C3CAE6',
  clay: '#47362D',
  clayInk: '#E6C2AD',
  honey: '#47402F',
  honeyInk: '#E4D2A2',
  rose: '#463439',
  roseInk: '#E5BEC1',
  // Legacy accent aliases (sky = sea, lavender = dusk, sage = moss, peach = clay, butter = honey)
  sky: '#2C3D3C',
  skyInk: '#B3D2CD',
  lavender: '#333950',
  lavenderInk: '#C3CAE6',
  sage: '#323E2F',
  sageInk: '#C1D3B6',
  peach: '#47362D',
  peachInk: '#E6C2AD',
  butter: '#47402F',
  // Mochi
  mochi: '#8C7B70',
  mochiHighlight: '#A39184',
  // Legacy semantic roles
  primary: '#93A684',
  secondary: '#47362D',
  accent: '#333950',
  success: '#7F936F',
  matched: '#323E2F',
  danger: '#47362D',
  cardBack: '#333950',
  cardFront: '#2A2F35',
  overlay: 'rgba(16, 18, 20, 0.6)',
};

/** Sea Glass — cool, quiet and airy. */
export const SEAGLASS_COLORS: ThemeColors = {
  // Paper layers
  background: '#E3EBE9',
  surface: '#F0F5F3',
  surfaceElevated: '#F0F5F3',
  surfaceGame: '#D5E0DD',
  sunken: '#D5E0DD',
  line: '#C8D6D2',
  border: '#C8D6D2',
  borderSubtle: '#D3DFDB',
  lip: '#C0CFCA',
  outline: '#6C7D7A',
  // Ink
  text: '#30403F',
  textLight: '#506160',
  // Action pill
  action: '#AFCBC4',
  actionInk: '#203A36',
  actionLip: '#90B0A8',
  focus: '#5F76A5',
  // Botanical tints and paired inks
  moss: '#D6E4D6',
  mossInk: '#3F6447',
  sea: '#CFE3E1',
  seaInk: '#335F5B',
  dusk: '#D7DDEB',
  duskInk: '#475680',
  clay: '#E8DBD3',
  clayInk: '#7A5242',
  honey: '#E9E3CB',
  honeyInk: '#6C5D2C',
  rose: '#E7DADD',
  roseInk: '#7B4C57',
  // Legacy accent aliases (sky = sea, lavender = dusk, sage = moss, peach = clay, butter = honey)
  sky: '#CFE3E1',
  skyInk: '#335F5B',
  lavender: '#D7DDEB',
  lavenderInk: '#475680',
  sage: '#D6E4D6',
  sageInk: '#3F6447',
  peach: '#E8DBD3',
  peachInk: '#7A5242',
  butter: '#E9E3CB',
  // Mochi
  mochi: '#BFD0D6',
  mochiHighlight: '#D7E3E7',
  // Legacy semantic roles
  primary: '#AFCBC4',
  secondary: '#E8DBD3',
  accent: '#D7DDEB',
  success: '#BCD3BF',
  matched: '#D6E4D6',
  danger: '#E8DBD3',
  cardBack: '#D7DDEB',
  cardFront: '#F0F5F3',
  overlay: 'rgba(48, 64, 63, 0.36)',
};

/** Stone — low colour, for colour-sensitive play. */
export const STONE_COLORS: ThemeColors = {
  // Paper layers
  background: '#E9E7E3',
  surface: '#F4F3F0',
  surfaceElevated: '#F4F3F0',
  surfaceGame: '#DEDBD5',
  sunken: '#DEDBD5',
  line: '#D1CDC6',
  border: '#D1CDC6',
  borderSubtle: '#DCD9D3',
  lip: '#CBC7BF',
  outline: '#7A7874',
  // Ink
  text: '#3A3A39',
  textLight: '#5D5C59',
  // Action pill
  action: '#CFCCC4',
  actionInk: '#2E2E2D',
  actionLip: '#B3AFA6',
  focus: '#6B707E',
  // Botanical tints and paired inks
  moss: '#DEE0D9',
  mossInk: '#4D5449',
  sea: '#DBDFDE',
  seaInk: '#4A5553',
  dusk: '#DCDDE2',
  duskInk: '#4E505B',
  clay: '#E3DDD9',
  clayInk: '#5D544F',
  honey: '#E4E0D5',
  honeyInk: '#5B5546',
  rose: '#E3DCDB',
  roseInk: '#5D5151',
  // Legacy accent aliases (sky = sea, lavender = dusk, sage = moss, peach = clay, butter = honey)
  sky: '#DBDFDE',
  skyInk: '#4A5553',
  lavender: '#DCDDE2',
  lavenderInk: '#4E505B',
  sage: '#DEE0D9',
  sageInk: '#4D5449',
  peach: '#E3DDD9',
  peachInk: '#5D544F',
  butter: '#E4E0D5',
  // Mochi
  mochi: '#CDC8C1',
  mochiHighlight: '#DFDBD5',
  // Legacy semantic roles
  primary: '#CFCCC4',
  secondary: '#E3DDD9',
  accent: '#DCDDE2',
  success: '#CDD0C6',
  matched: '#DEE0D9',
  danger: '#E3DDD9',
  cardBack: '#DCDDE2',
  cardFront: '#F4F3F0',
  overlay: 'rgba(58, 58, 57, 0.36)',
};
/** Backwards-compatible alias for the default light palette (Oat). */
export const PASTEL_COLORS: ThemeColors = OAT_COLORS;

/** Backwards-compatible alias for the dark palette (Dusk). */
export const DARK_PASTEL_COLORS: ThemeColors = DUSK_COLORS;
