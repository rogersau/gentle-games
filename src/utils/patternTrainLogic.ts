import { Difficulty, PATTERN_TRAIN_EMOJIS } from '../types';
import { shuffle } from './gameLogic';

export interface PatternTemplate {
  id: string;
  label: string;
  indexes: number[];
}

const PATTERN_POOLS: Record<Difficulty, PatternTemplate[]> = {
  easy: [{ id: 'ab', label: 'AB pattern', indexes: [0, 1] }],
  medium: [
    { id: 'abc', label: 'ABC pattern', indexes: [0, 1, 2] },
    { id: 'aab', label: 'AAB pattern', indexes: [0, 0, 1] },
    { id: 'abb', label: 'ABB pattern', indexes: [0, 1, 1] },
  ],
  hard: [
    {
      id: 'aabb',
      label: 'AABB pattern',
      indexes: [0, 0, 1, 1],
    },
    {
      id: 'abba',
      label: 'ABBA pattern',
      indexes: [0, 1, 1, 0],
    },
    {
      id: 'abcb',
      label: 'ABCB pattern',
      indexes: [0, 1, 2, 1],
    },
  ],
};

const CHOICE_COUNTS: Record<Difficulty, number> = { easy: 2, medium: 3, hard: 4 };

export interface TrainCarriage {
  emoji: string;
  isMissing: boolean;
}

export interface TrainPattern {
  carriages: TrainCarriage[];
  answer: string;
  choices: string[];
  patternLabel: string;
  repeatUnit: string[];
  templateId: string;
  missingIndex: number;
  difficulty: Difficulty;
}

const getRandomPatternTemplate = (difficulty: Difficulty, rng: () => number): PatternTemplate => {
  const pool = PATTERN_POOLS[difficulty];
  return pool[Math.min(pool.length - 1, Math.floor(rng() * pool.length))];
};

const getMissingIndex = (template: PatternTemplate, rng: () => number): number => {
  // Let children see the whole repeating unit before they need to fill a gap.
  const length = template.indexes.length;
  if (template.id === 'ab') return 2 * length - 1;
  return length + Math.min(length - 1, Math.floor(rng() * length));
};

const chooseTokens = (
  tokenCount: number,
  rng: () => number,
  excludedTokens: string[] = [],
): string[] => {
  const available = PATTERN_TRAIN_EMOJIS.filter((emoji) => !excludedTokens.includes(emoji));
  return shuffle(available, rng).slice(0, tokenCount);
};

const createPattern = (
  difficulty: Difficulty,
  template: PatternTemplate,
  rng: () => number,
  excludedTokens: string[] = [],
): TrainPattern => {
  const tokenCount = Math.max(...template.indexes) + 1;
  const tokens = chooseTokens(tokenCount, rng, excludedTokens);
  const repeatUnit = template.indexes.map((index) => tokens[index]);
  const sequence = [...repeatUnit, ...repeatUnit];
  const missingIndex = getMissingIndex(template, rng);
  const answer = sequence[missingIndex];
  const distractors =
    difficulty === 'easy'
      ? tokens.filter((token) => token !== answer)
      : shuffle(
          PATTERN_TRAIN_EMOJIS.filter((emoji) => emoji !== answer),
          rng,
        ).slice(0, CHOICE_COUNTS[difficulty] - 1);

  return {
    carriages: sequence.map((emoji, index) => ({ emoji, isMissing: index === missingIndex })),
    answer,
    choices: shuffle([answer, ...distractors], rng),
    patternLabel: template.label,
    repeatUnit,
    templateId: template.id,
    missingIndex,
    difficulty,
  };
};

export const generateTrainPattern = (
  difficulty: Difficulty,
  rng: () => number = Math.random,
): TrainPattern => createPattern(difficulty, getRandomPatternTemplate(difficulty, rng), rng);

/** Reuses the same rule while changing every symbol for a transfer example. */
export const generateTransferPattern = (
  pattern: TrainPattern,
  rng: () => number = Math.random,
): TrainPattern => {
  const template = PATTERN_POOLS[pattern.difficulty].find(({ id }) => id === pattern.templateId);
  if (!template) return generateTrainPattern(pattern.difficulty, rng);
  return createPattern(pattern.difficulty, template, rng, pattern.repeatUnit);
};

export const isTrainChoiceCorrect = (pattern: TrainPattern, choice: string): boolean =>
  pattern.answer === choice;
