import { useCallback, useEffect, useRef, useState } from 'react';
import {
  NUMBER_PICNIC_ITEMS,
  type Difficulty,
  type NumberPicnicChoice,
  type NumberPicnicGroup,
  type NumberPicnicMode,
  type NumberPicnicPrompt,
  type NumberPicnicStage,
  type Settings,
} from '../types';
import { GuidedRoundState, useGuidedRound } from '../guided-practice/controller';
import { narrateNumberPicnicCount, stopNumberPicnicNarration } from './numberPicnicNarration';
import { DEFAULT_LANGUAGE } from '../types/i18n';
import { shuffle } from './gameLogic';

const MAX_COUNT: Record<Difficulty, number> = { easy: 5, medium: 8, hard: 10 };
const STAGE_RANGES: Record<NumberPicnicStage, { min: number; max: number }> = {
  '1-3': { min: 1, max: 3 },
  '1-5': { min: 1, max: 5 },
  '6-10': { min: 6, max: 10 },
};
const DOT_PATTERNS: Record<number, number[]> = {
  1: [2],
  2: [1, 3],
  3: [0, 2, 4],
  4: [0, 1, 3, 4],
  5: [0, 1, 2, 3, 4],
};

export const getNumberPicnicMaxCount = (difficulty: Difficulty): number => MAX_COUNT[difficulty];
export const getNumberPicnicRange = (stage: NumberPicnicStage) => STAGE_RANGES[stage];
export const isNumberPicnicModeAvailable = (
  stage: NumberPicnicStage,
  mode: NumberPicnicMode,
): boolean => mode !== 'add-one-more' || stage === '6-10';
export const getNumberPicnicPoolSize = (targetCount: number): number =>
  Math.max(1, Math.floor(targetCount)) + 2;

const boundedRandom = (rng: () => number): number => {
  const value = rng();
  return Number.isFinite(value) ? Math.min(Math.max(value, 0), 0.999999) : 0;
};
const randomInteger = (rng: () => number, min: number, max: number): number =>
  Math.floor(boundedRandom(rng) * (max - min + 1)) + min;

export const createNumberPicnicRepresentation = (quantity: number) => {
  const safe = Math.max(1, Math.min(10, Math.floor(quantity)));
  const frameCapacity: 5 | 10 = safe <= 5 ? 5 : 10;
  const filledSlots =
    safe <= 5
      ? DOT_PATTERNS[safe]
      : Array.from({ length: safe }, (_, i) => i).slice(0, frameCapacity);
  return { quantity: safe, numeral: safe, frameCapacity, filledSlots };
};

const distinctQuantities = (target: number, min: number, max: number): number[] => {
  const values = [target];
  for (let q = min; q <= max && values.length < 3; q += 1) {
    if (q !== target) values.push(q);
  }
  return values;
};

export const generateNumberPicnicPrompt = (
  stage: NumberPicnicStage,
  rng: () => number = Math.random,
  requestedMode: NumberPicnicMode = 'make-amount',
): NumberPicnicPrompt => {
  const mode = isNumberPicnicModeAvailable(stage, requestedMode) ? requestedMode : 'make-amount';
  const { min, max } = STAGE_RANGES[stage];
  const item = NUMBER_PICNIC_ITEMS[randomInteger(rng, 0, NUMBER_PICNIC_ITEMS.length - 1)];
  const targetCount =
    mode === 'add-one-more'
      ? randomInteger(rng, min, Math.max(min, max - 1)) + 1
      : randomInteger(rng, min, max);
  const representation = createNumberPicnicRepresentation(targetCount);
  let choices: NumberPicnicChoice[] = [];
  let groups: NumberPicnicGroup[] = [];
  let comparison: 'more' | 'fewer' | null = null;

  if (mode === 'find-amount' || mode === 'match-numeral') {
    choices = shuffle(distinctQuantities(targetCount, min, max), () => boundedRandom(rng)).map(
      (quantity, index) => ({
        id: `choice-${index}`,
        quantity,
        numeral: quantity,
        representation: createNumberPicnicRepresentation(quantity),
      }),
    );
  } else if (mode === 'more-fewer') {
    const left = randomInteger(rng, min, max);
    const candidates = Array.from({ length: max - min + 1 }, (_, i) => min + i).filter(
      (q) => q !== left,
    );
    const right = candidates[randomInteger(rng, 0, candidates.length - 1)];
    comparison = boundedRandom(rng) < 0.5 ? 'more' : 'fewer';
    groups = (
      [
        ['left', left],
        ['right', right],
      ] as const
    ).map(([id, quantity]) => ({
      id,
      quantity,
      representation: createNumberPicnicRepresentation(quantity),
    }));
  }

  return {
    itemEmoji: item.emoji,
    itemName: item.name,
    targetCount,
    stage,
    mode,
    representation,
    choices,
    groups,
    comparison,
  };
};

export const isNumberPicnicPromptComplete = (
  currentCount: number,
  prompt: NumberPicnicPrompt,
): boolean => currentCount === prompt.targetCount;

export interface NumberPicnicGameState {
  prompt: NumberPicnicPrompt;
  poolItemIds: number[];
  placedItemIds: number[];
  round: number;
  completionAnnouncementRound: number | null;
  isDragging: boolean;
  isOverBasket: boolean;
}

export type NumberPicnicAction =
  | { type: 'add' | 'remove'; itemId: number }
  | { type: 'undo' | 'reset' | 'drag-start' | 'drag-end' }
  | { type: 'new-prompt' | 'next'; prompt: NumberPicnicPrompt }
  | { type: 'drag-over'; isOver: boolean };

export const createNumberPicnicState = (
  prompt: NumberPicnicPrompt,
  round = 0,
): NumberPicnicGameState => {
  const initialCount = prompt.mode === 'add-one-more' ? prompt.targetCount - 1 : 0;
  const allIds = Array.from({ length: getNumberPicnicPoolSize(prompt.targetCount) }, (_, id) => id);
  return {
    prompt,
    poolItemIds: allIds.slice(initialCount),
    placedItemIds: allIds.slice(0, initialCount),
    round,
    completionAnnouncementRound: null,
    isDragging: false,
    isOverBasket: false,
  };
};

export const numberPicnicReducer = (
  state: NumberPicnicGameState,
  action: NumberPicnicAction,
): NumberPicnicGameState => {
  switch (action.type) {
    case 'add': {
      if (
        !state.poolItemIds.includes(action.itemId) ||
        state.placedItemIds.length >= state.prompt.targetCount
      )
        return state;
      const placedItemIds = [...state.placedItemIds, action.itemId];
      return {
        ...state,
        poolItemIds: state.poolItemIds.filter((id) => id !== action.itemId),
        placedItemIds,
        completionAnnouncementRound:
          placedItemIds.length === state.prompt.targetCount ? state.round : null,
        isDragging: false,
        isOverBasket: false,
      };
    }
    case 'remove':
      if (
        !state.placedItemIds.includes(action.itemId) ||
        (state.prompt.mode === 'add-one-more' && action.itemId < state.prompt.targetCount - 1)
      )
        return state;
      return {
        ...state,
        poolItemIds: [...state.poolItemIds, action.itemId].sort((a, b) => a - b),
        placedItemIds: state.placedItemIds.filter((id) => id !== action.itemId),
        completionAnnouncementRound: null,
      };
    case 'undo': {
      const itemId = state.placedItemIds[state.placedItemIds.length - 1];
      return itemId === undefined ? state : numberPicnicReducer(state, { type: 'remove', itemId });
    }
    case 'reset':
      return createNumberPicnicState(state.prompt, state.round);
    case 'new-prompt':
      return createNumberPicnicState(action.prompt);
    case 'next':
      return createNumberPicnicState(action.prompt, state.round + 1);
    case 'drag-start':
      return { ...state, isDragging: true, isOverBasket: false };
    case 'drag-end':
      return { ...state, isDragging: false, isOverBasket: false };
    case 'drag-over':
      return !state.isDragging || state.isOverBasket === action.isOver
        ? state
        : { ...state, isOverBasket: action.isOver };
  }
};

export interface UseNumberPicnicGameOptions {
  mode?: NumberPicnicMode;
  rng?: () => number;
  settings?: Pick<Settings, 'soundEnabled'> & Partial<Pick<Settings, 'soundVolume' | 'language'>>;
  spokenCounting?: boolean;
  narrateCount?: (count: number) => void;
}

export interface UseNumberPicnicGameResult {
  prompt: NumberPicnicPrompt;
  basketCount: number;
  isDragging: boolean;
  isOverBasket: boolean;
  blanketItemIds: number[];
  basketItems: string[];
  basketItemIds: number[];
  isComplete: boolean;
  hasCompletionAnnouncement: boolean;
  guidedRound: GuidedRoundState;
  handleDropStart: () => void;
  handleItemDrop: (index: number) => void;
  handleBasketItemPress: (itemId: number) => void;
  handleUndo: () => void;
  handleReset: () => void;
  handleDropEnd: () => void;
  handleDragOverBasket: (isOver: boolean) => void;
  handleChoice: (choiceId: string) => boolean;
  showHint: () => void;
  startNewRound: () => void;
}

export const useNumberPicnicGame = (
  stage: NumberPicnicStage,
  options: UseNumberPicnicGameOptions = {},
): UseNumberPicnicGameResult => {
  const requestedMode = options.mode ?? 'make-amount';
  const mode = isNumberPicnicModeAvailable(stage, requestedMode) ? requestedMode : 'make-amount';
  const isPlacementMode = mode === 'make-amount' || mode === 'add-one-more';
  const rng = options.rng ?? Math.random;
  const [state, setState] = useState(() =>
    createNumberPicnicState(generateNumberPicnicPrompt(stage, rng, mode)),
  );
  const stateRef = useRef(state);
  const prevConfigRef = useRef({ stage, mode });
  const {
    guidedRound,
    getState: getGuidedState,
    attempt: attemptGuided,
    showHint,
    skip: skipGuided,
    startNextExample,
    reset: resetGuidance,
  } = useGuidedRound({ hintAfter: 1, modelAfter: 2 });

  const spokenCounting = options.spokenCounting === true;
  const soundEnabled = options.settings?.soundEnabled === true;
  const volume = options.settings?.soundVolume ?? 0.5;
  const locale = options.settings?.language ?? DEFAULT_LANGUAGE;
  const narrateCount = options.narrateCount;

  const dispatchGame = useCallback((action: NumberPicnicAction) => {
    const next = numberPicnicReducer(stateRef.current, action);
    if (next === stateRef.current) return;
    stateRef.current = next;
    setState(next);
  }, []);

  useEffect(() => {
    const previous = prevConfigRef.current;
    if (previous.stage === stage && previous.mode === mode) return;
    prevConfigRef.current = { stage, mode };
    dispatchGame({ type: 'new-prompt', prompt: generateNumberPicnicPrompt(stage, rng, mode) });
    resetGuidance();
  }, [dispatchGame, mode, resetGuidance, rng, stage]);

  useEffect(() => {
    if (isPlacementMode && spokenCounting && soundEnabled && volume > 0) {
      return stopNumberPicnicNarration;
    }
    return undefined;
  }, [isPlacementMode, spokenCounting, soundEnabled, volume, locale]);

  const handleItemDrop = useCallback(
    (itemId: number) => {
      if (!isPlacementMode) return;
      const current = stateRef.current;
      dispatchGame({ type: 'add', itemId });
      if (current === stateRef.current) return;
      narrateNumberPicnicCount(stateRef.current.placedItemIds.length, {
        spokenCounting,
        soundEnabled,
        volume,
        locale,
        narrate: narrateCount,
      });
    },
    [dispatchGame, isPlacementMode, spokenCounting, soundEnabled, volume, locale, narrateCount],
  );

  const handleRemove = useCallback(
    (itemId: number) => {
      if (!stateRef.current.isDragging) dispatchGame({ type: 'remove', itemId });
    },
    [dispatchGame],
  );

  const handleChoice = useCallback(
    (choiceId: string): boolean => {
      const { prompt } = stateRef.current;
      const { phase } = getGuidedState();
      if (isPlacementMode || phase === 'corrected' || phase === 'skipped') return false;
      const choices = prompt.mode === 'more-fewer' ? prompt.groups : prompt.choices;
      const choice = choices.find(({ id }) => id === choiceId);
      if (!choice) return false;
      const quantities = prompt.groups.map(({ quantity }) => quantity);
      const target =
        prompt.mode === 'more-fewer'
          ? prompt.comparison === 'more'
            ? Math.max(...quantities)
            : Math.min(...quantities)
          : prompt.targetCount;
      const isCorrect = choice.quantity === target;
      attemptGuided(isCorrect);
      return isCorrect;
    },
    [attemptGuided, getGuidedState, isPlacementMode],
  );

  const handleUndo = useCallback(() => {
    if (!stateRef.current.isDragging) dispatchGame({ type: 'undo' });
  }, [dispatchGame]);

  const handleReset = useCallback(() => {
    if (stateRef.current.isDragging) return;
    dispatchGame({ type: 'reset' });
    resetGuidance();
  }, [dispatchGame, resetGuidance]);

  const startNewRound = useCallback(() => {
    if (stateRef.current.isDragging) return;
    const nextPrompt = generateNumberPicnicPrompt(stage, rng, mode);
    dispatchGame({ type: isPlacementMode ? 'next' : 'new-prompt', prompt: nextPrompt });
    if (!isPlacementMode) {
      skipGuided();
      startNextExample();
    }
  }, [dispatchGame, isPlacementMode, mode, rng, skipGuided, stage, startNextExample]);

  return {
    prompt: state.prompt,
    basketCount: state.placedItemIds.length,
    isDragging: state.isDragging,
    isOverBasket: state.isOverBasket,
    blanketItemIds: state.poolItemIds,
    basketItems: state.placedItemIds.map(() => state.prompt.itemEmoji),
    basketItemIds: state.placedItemIds,
    isComplete: isPlacementMode
      ? state.placedItemIds.length === state.prompt.targetCount
      : guidedRound.phase === 'corrected',
    hasCompletionAnnouncement: isPlacementMode && state.completionAnnouncementRound === state.round,
    guidedRound,
    handleDropStart: () => dispatchGame({ type: 'drag-start' }),
    handleItemDrop,
    handleBasketItemPress: handleRemove,
    handleUndo,
    handleReset,
    handleDropEnd: () => dispatchGame({ type: 'drag-end' }),
    handleDragOverBasket: (isOver: boolean) => dispatchGame({ type: 'drag-over', isOver }),
    handleChoice,
    showHint,
    startNewRound,
  };
};
