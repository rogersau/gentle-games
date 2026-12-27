import type {
  CategoryMatchCategoryCount,
  CategoryMatchPack,
  Difficulty,
  NumberPicnicMode,
  NumberPicnicStage,
} from '../types';
import type { GameId } from './registry';
import {
  DEFAULT_GLITTER_SETTINGS,
  GLITTER_PRESETS,
  GlitterFallSettings,
  isRecord,
  resolveGlitterSettings,
} from './glitterSettings';

export const SETTINGS_VERSION = 5;

export type MemorySnapPairCount = 2 | 3 | 4 | 6 | 10 | 15;
export type MemorySnapPreviewMode = 'none' | 'until-ready' | '4-seconds' | '8-seconds';
export type MemorySnapMismatchDuration = 1000 | 2000 | 3000;
export type PatternTrainLevel = 'starter' | 'growing' | 'challenge';
export type NumberPicnicMaxQuantity = 3 | 5 | 8 | 10;
export type BreathingSessionLength = 3 | 5 | 10 | 'open-ended';
export type ZenSandRakeSize = 'single' | 'medium' | 'wide';
export type SoftChimesVoice = 'bamboo' | 'bell' | 'harp';
export type SoftChimesScale = 'morning' | 'evening' | 'meadow';
export type ShapeTrayLevel = 'simple' | 'storybook';
export type GardenStreamGridSize = 'small' | 'medium';
export type QuietShadowsShelfSize = 3 | 4;
export type StarDotsLabelMode = 'numbers' | 'dots';
export type LittleToBigCount = 3 | 4 | 5;
export type LittleToBigOrder = 'smallest-first' | 'biggest-first';

export interface ZenSandSettings {
  rakeSize: ZenSandRakeSize;
}

export interface SoftChimesSettings {
  voice: SoftChimesVoice;
  scale: SoftChimesScale;
}

export interface ShapeTraySettings {
  level: ShapeTrayLevel;
}

export interface GardenStreamSettings {
  gridSize: GardenStreamGridSize;
}

export interface QuietShadowsSettings {
  shelfSize: QuietShadowsShelfSize;
}

export interface StarDotsSettings {
  labelMode: StarDotsLabelMode;
}

export interface LittleToBigSettings {
  itemCount: LittleToBigCount;
  order: LittleToBigOrder;
}

export interface MemorySnapSettings {
  pairCount: MemorySnapPairCount;
  previewMode: MemorySnapPreviewMode;
  mismatchDuration: MemorySnapMismatchDuration;
  hintEnabled: boolean;
}
export interface CategoryMatchSettings {
  categoryCount: CategoryMatchCategoryCount;
  pack: CategoryMatchPack;
  showPreview: boolean;
}
export interface BreathingGardenSettings {
  sessionLength: BreathingSessionLength;
  visualCue: boolean;
}
export interface GameSettingsMap {
  'memory-snap': MemorySnapSettings;
  drawing: Record<string, never>;
  'coloring-in': Record<string, never>;
  'glitter-fall': GlitterFallSettings;
  'bubble-pop': { motion: 'still' | 'moving'; density: 'sparse' | 'full' };
  'category-match': CategoryMatchSettings;
  'keepy-uppy': { liftMode: 'gentle' | 'precise' };
  'breathing-garden': BreathingGardenSettings;
  'pattern-train': { level: PatternTrainLevel };
  'number-picnic': {
    maxQuantity: NumberPicnicMaxQuantity;
    stage: NumberPicnicStage;
    mode: NumberPicnicMode;
    spokenCounting: boolean;
  };
  'domino-trail': Record<string, never>;
  'zen-sand': ZenSandSettings;
  'soft-chimes': SoftChimesSettings;
  'shape-tray': ShapeTraySettings;
  'paper-world': Record<string, never>;
  'garden-stream': GardenStreamSettings;
  'quiet-shadows': QuietShadowsSettings;
  'star-dots': StarDotsSettings;
  'little-garden': Record<string, never>;
  'little-to-big': LittleToBigSettings;
}

export const DEFAULT_GAME_SETTINGS: GameSettingsMap = {
  'memory-snap': { pairCount: 2, previewMode: 'none', mismatchDuration: 2000, hintEnabled: true },
  drawing: {},
  'coloring-in': {},
  'glitter-fall': DEFAULT_GLITTER_SETTINGS,
  'bubble-pop': { motion: 'moving', density: 'sparse' },
  'category-match': { pack: 'everyday', categoryCount: 2, showPreview: false },
  'keepy-uppy': { liftMode: 'gentle' },
  'breathing-garden': { sessionLength: 5, visualCue: true },
  'pattern-train': { level: 'starter' },
  'number-picnic': { maxQuantity: 5, stage: '1-5', mode: 'make-amount', spokenCounting: false },
  'domino-trail': {},
  'zen-sand': { rakeSize: 'medium' },
  'soft-chimes': { voice: 'bamboo', scale: 'morning' },
  'shape-tray': { level: 'simple' },
  'paper-world': {},
  'garden-stream': { gridSize: 'small' },
  'quiet-shadows': { shelfSize: 3 },
  'star-dots': { labelMode: 'numbers' },
  'little-garden': {},
  'little-to-big': { itemCount: 3, order: 'smallest-first' },
};

const PREVIEW_MODES = ['none', 'until-ready', '4-seconds', '8-seconds'] as const;
const PICNIC_MODES: readonly NumberPicnicMode[] = [
  'make-amount',
  'find-amount',
  'match-numeral',
  'more-fewer',
  'add-one-more',
];

export const oneOf = <T extends string | number>(
  value: unknown,
  allowed: readonly T[],
  fallback: T,
): T => (allowed.includes(value as T) ? (value as T) : fallback);

const bool = (value: unknown, fallback: boolean): boolean =>
  typeof value === 'boolean' ? value : fallback;

const asRecord = (value: unknown): Record<string, unknown> => (isRecord(value) ? value : {});

const byDifficulty = <T extends string | number>(d: unknown, easy: T, med: T, hard: T): T =>
  d === 'hard' ? hard : d === 'medium' ? med : easy;

export const maxQuantityToStage = (maxQuantity: NumberPicnicMaxQuantity): NumberPicnicStage =>
  maxQuantity === 3 ? '1-3' : maxQuantity === 5 ? '1-5' : '6-10';

export const stageToMaxQuantity = (stage: NumberPicnicStage): NumberPicnicMaxQuantity =>
  stage === '1-3' ? 3 : stage === '1-5' ? 5 : 10;

export const patternLevelToDifficulty = (level: PatternTrainLevel): Difficulty =>
  level === 'challenge' ? 'hard' : level === 'growing' ? 'medium' : 'easy';

export function sanitizeGameSettings(
  value: unknown,
  legacy: Record<string, unknown> = {},
): GameSettingsMap {
  const c = asRecord(value);
  const isLegacy =
    !isRecord(value) &&
    (legacy.settingsVersion === undefined ||
      (typeof legacy.settingsVersion === 'number' && legacy.settingsVersion < 2)) &&
    Object.keys(legacy).length > 0;
  const d = DEFAULT_GAME_SETTINGS;
  const memory = asRecord(c['memory-snap']);
  const bubble = asRecord(c['bubble-pop']);
  const category = asRecord(c['category-match']);
  const breathing = asRecord(c['breathing-garden']);
  const picnic = asRecord(c['number-picnic']);
  const zenSand = asRecord(c['zen-sand']);
  const softChimes = asRecord(c['soft-chimes']);
  const shapeTray = asRecord(c['shape-tray']);
  const gardenStream = asRecord(c['garden-stream']);
  const quietShadows = asRecord(c['quiet-shadows']);
  const starDots = asRecord(c['star-dots']);
  const littleToBig = asRecord(c['little-to-big']);

  const previewFlag =
    typeof memory.showPreview === 'boolean'
      ? memory.showPreview
      : typeof legacy.showCardPreview === 'boolean'
        ? legacy.showCardPreview
        : undefined;
  const rawMax = oneOf(
    picnic.maxQuantity,
    [3, 5, 8, 10] as const,
    byDifficulty<NumberPicnicMaxQuantity>(legacy.difficulty, 5, 8, 10),
  );
  const hasStage = picnic.stage === '1-3' || picnic.stage === '1-5' || picnic.stage === '6-10';
  const stage: NumberPicnicStage = hasStage
    ? (picnic.stage as NumberPicnicStage)
    : maxQuantityToStage(rawMax);
  const mode = oneOf(picnic.mode, PICNIC_MODES, d['number-picnic'].mode);

  return {
    'memory-snap': {
      pairCount: oneOf(
        memory.pairCount,
        [2, 3, 4, 6, 10, 15] as const,
        isLegacy
          ? byDifficulty<MemorySnapPairCount>(legacy.difficulty, 6, 10, 15)
          : d['memory-snap'].pairCount,
      ),
      previewMode: oneOf(
        memory.previewMode,
        PREVIEW_MODES,
        previewFlag === undefined
          ? d['memory-snap'].previewMode
          : previewFlag
            ? '4-seconds'
            : 'none',
      ),
      mismatchDuration: oneOf(
        memory.mismatchDuration,
        [1000, 2000, 3000] as const,
        d['memory-snap'].mismatchDuration,
      ),
      hintEnabled: bool(memory.hintEnabled, d['memory-snap'].hintEnabled),
    },
    drawing: {},
    'coloring-in': {},
    'glitter-fall': isLegacy
      ? resolveGlitterSettings({ ...GLITTER_PRESETS.explore, shakeResponse: true })
      : resolveGlitterSettings(c['glitter-fall']),
    'bubble-pop': {
      motion: oneOf(bubble.motion, ['moving', 'still'] as const, 'moving'),
      density: oneOf(bubble.density, ['full', 'sparse'] as const, isLegacy ? 'full' : 'sparse'),
    },
    'category-match': {
      pack: oneOf(category.pack, ['everyday', 'town', 'outdoors'] as const, 'everyday'),
      categoryCount: oneOf(category.categoryCount, [2, 3] as const, 2),
      showPreview: bool(category.showPreview, d['category-match'].showPreview),
    },
    'keepy-uppy': {
      liftMode: oneOf(
        asRecord(c['keepy-uppy']).liftMode,
        ['gentle', 'precise'] as const,
        legacy.keepyUppyEasyMode === false ? 'precise' : 'gentle',
      ),
    },
    'breathing-garden': {
      sessionLength: oneOf(
        breathing.sessionLength,
        [3, 5, 10, 'open-ended'] as const,
        d['breathing-garden'].sessionLength,
      ),
      visualCue: bool(breathing.visualCue, true),
    },
    'pattern-train': {
      level: oneOf(
        asRecord(c['pattern-train']).level,
        ['starter', 'growing', 'challenge'] as const,
        byDifficulty<PatternTrainLevel>(legacy.difficulty, 'starter', 'growing', 'challenge'),
      ),
    },
    'number-picnic': {
      maxQuantity: hasStage ? stageToMaxQuantity(stage) : rawMax,
      stage,
      mode: mode === 'add-one-more' && stage !== '6-10' ? d['number-picnic'].mode : mode,
      spokenCounting: bool(picnic.spokenCounting, d['number-picnic'].spokenCounting),
    },
    'domino-trail': {},
    'zen-sand': {
      rakeSize: oneOf(
        zenSand.rakeSize,
        ['single', 'medium', 'wide'] as const,
        d['zen-sand'].rakeSize,
      ),
    },
    'soft-chimes': {
      voice: oneOf(softChimes.voice, ['bamboo', 'bell', 'harp'] as const, d['soft-chimes'].voice),
      scale: oneOf(
        softChimes.scale,
        ['morning', 'evening', 'meadow'] as const,
        d['soft-chimes'].scale,
      ),
    },
    'shape-tray': {
      level: oneOf(shapeTray.level, ['simple', 'storybook'] as const, d['shape-tray'].level),
    },
    'paper-world': {},
    'garden-stream': {
      gridSize: oneOf(
        gardenStream.gridSize,
        ['small', 'medium'] as const,
        d['garden-stream'].gridSize,
      ),
    },
    'quiet-shadows': {
      shelfSize: oneOf(quietShadows.shelfSize, [3, 4] as const, d['quiet-shadows'].shelfSize),
    },
    'star-dots': {
      labelMode: oneOf(starDots.labelMode, ['numbers', 'dots'] as const, d['star-dots'].labelMode),
    },
    'little-garden': {},
    'little-to-big': {
      itemCount: oneOf(littleToBig.itemCount, [3, 4, 5] as const, d['little-to-big'].itemCount),
      order: oneOf(
        littleToBig.order,
        ['smallest-first', 'biggest-first'] as const,
        d['little-to-big'].order,
      ),
    },
  };
}

export function getGameSettings<K extends GameId>(
  settings: {
    gameSettings?: GameSettingsMap;
    difficulty?: Difficulty;
    showCardPreview?: boolean;
    keepyUppyEasyMode?: boolean;
  },
  gameId: K,
): GameSettingsMap[K] {
  const all = settings.gameSettings ?? sanitizeGameSettings(undefined, settings);
  return all[gameId];
}
