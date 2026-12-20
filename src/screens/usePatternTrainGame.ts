import { useCallback, useRef, useState } from 'react';
import { GuidedRoundState, useGuidedRound } from '../guided-practice/controller';
import { Difficulty } from '../types';
import {
  generateTrainPattern,
  generateTransferPattern,
  isTrainChoiceCorrect,
  TrainPattern,
} from '../utils/patternTrainLogic';

export interface PatternTrainGameState {
  pattern: TrainPattern;
  completedRounds: number;
  showDifficultySelector: boolean;
  showMilestone: boolean;
  attachedCarriage: string | null;
  guidedRound: GuidedRoundState;
  feedback: string;
}

export interface ChoiceResult {
  isCorrect: boolean;
  guidedRound: GuidedRoundState;
}

export interface PatternTrainGameActions {
  handleDifficultySelect: (difficulty: Difficulty) => void;
  handleCloseDifficultySelector: () => void;
  openDifficultySelector: () => void;
  startNewRound: () => void;
  submitChoice: (choice: string) => ChoiceResult | null;
  showHint: () => void;
  skipRound: () => void;
}

export interface UsePatternTrainGameReturn {
  state: PatternTrainGameState;
  actions: PatternTrainGameActions;
}

interface UsePatternTrainGameOptions {
  difficulty: Difficulty;
  t: (key: string, options?: Record<string, unknown>) => string;
  showMilestones?: boolean;
}

export function usePatternTrainGame({
  difficulty: initialDifficulty,
  t,
  showMilestones = true,
}: UsePatternTrainGameOptions) {
  const [pattern, setPattern] = useState(() => generateTrainPattern(initialDifficulty));
  const currentPattern = useRef(pattern);
  const [completedRounds, setCompletedRounds] = useState(0);
  const [showDifficultySelector, setShowDifficultySelector] = useState(false);
  const [attachedCarriage, setAttachedCarriage] = useState<string | null>(null);
  const {
    guidedRound,
    getState: getGuidedState,
    attempt: attemptGuided,
    showHint,
    skip: skipGuided,
    startNextExample,
    reset: resetGuided,
  } = useGuidedRound({ hintAfter: 1, modelAfter: 2 });

  const replacePattern = useCallback((nextPattern: TrainPattern) => {
    currentPattern.current = nextPattern;
    setPattern(nextPattern);
    setAttachedCarriage(null);
  }, []);

  const handleDifficultySelect = useCallback(
    (nextDifficulty: Difficulty) => {
      replacePattern(generateTrainPattern(nextDifficulty));
      setShowDifficultySelector(false);
      resetGuided();
    },
    [replacePattern, resetGuided],
  );

  const startNewRound = useCallback(() => {
    const currentGuidedRound = getGuidedState();
    if (
      currentPattern.current !== pattern ||
      (currentGuidedRound.phase !== 'corrected' && currentGuidedRound.phase !== 'skipped')
    ) {
      return;
    }
    const nextPattern =
      currentGuidedRound.exampleNumber % 2 === 1
        ? generateTransferPattern(pattern)
        : generateTrainPattern(pattern.difficulty);
    replacePattern(nextPattern);
    startNextExample();
  }, [getGuidedState, pattern, replacePattern, startNextExample]);

  const submitChoice = useCallback(
    (choice: string): ChoiceResult | null => {
      const previousRound = getGuidedState();
      if (
        currentPattern.current !== pattern ||
        previousRound.phase === 'corrected' ||
        previousRound.phase === 'skipped'
      ) {
        return null;
      }

      const isCorrect = isTrainChoiceCorrect(pattern, choice);
      const nextGuidedRound = attemptGuided(isCorrect);
      if (nextGuidedRound === previousRound) return null;

      if (isCorrect) {
        setAttachedCarriage(choice);
        setCompletedRounds((count) => count + 1);
      }

      return { isCorrect, guidedRound: nextGuidedRound };
    },
    [attemptGuided, getGuidedState, pattern],
  );

  const skipRound = useCallback(() => {
    if (currentPattern.current !== pattern) return;
    if (skipGuided().phase === 'skipped') startNewRound();
  }, [pattern, skipGuided, startNewRound]);

  const state: PatternTrainGameState = {
    pattern,
    completedRounds,
    showDifficultySelector,
    showMilestone: showMilestones && guidedRound.phase === 'corrected' && completedRounds % 5 === 0,
    attachedCarriage,
    guidedRound,
    feedback:
      guidedRound.phase === 'corrected'
        ? t('games.patternTrain.feedback.correct')
        : guidedRound.incorrectAttempts > 0
          ? t('games.patternTrain.feedback.incorrect')
          : '',
  };

  const actions: PatternTrainGameActions = {
    handleDifficultySelect,
    handleCloseDifficultySelector: () => setShowDifficultySelector(false),
    openDifficultySelector: () => setShowDifficultySelector(true),
    startNewRound,
    submitChoice,
    showHint,
    skipRound,
  };

  return { state, actions };
}
