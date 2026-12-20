import { useCallback, useEffect, useRef, useState } from 'react';

type GuidedRoundPhase = 'independent' | 'hinted' | 'modelled' | 'corrected' | 'skipped';

export interface GuidedRoundState {
  phase: GuidedRoundPhase;
  incorrectAttempts: number;
  exampleNumber: number;
}

interface GuidedRoundOptions {
  hintAfter?: number;
  modelAfter?: number;
}

interface GuidedRoundController {
  getState: () => GuidedRoundState;
  attempt: (isCorrect: boolean) => GuidedRoundState;
  showHint: () => GuidedRoundState;
  skip: () => GuidedRoundState;
  startNextExample: () => GuidedRoundState;
  dispose: () => void;
}

const initialState = (exampleNumber = 1): GuidedRoundState => ({
  phase: 'independent',
  incorrectAttempts: 0,
  exampleNumber,
});

export function createGuidedRoundController(
  options: GuidedRoundOptions = {},
): GuidedRoundController {
  const hintAfter = Math.max(1, Math.floor(options.hintAfter ?? 1));
  const modelAfter = Math.max(hintAfter + 1, Math.floor(options.modelAfter ?? 2));
  let state = initialState();
  let disposed = false;

  const attempt = (isCorrect: boolean): GuidedRoundState => {
    if (disposed || state.phase === 'corrected' || state.phase === 'skipped') return state;

    if (isCorrect) {
      state = { ...state, phase: 'corrected' };
      return state;
    }

    const incorrectAttempts = state.incorrectAttempts + 1;
    const phase: GuidedRoundPhase =
      incorrectAttempts >= modelAfter
        ? 'modelled'
        : incorrectAttempts >= hintAfter
          ? 'hinted'
          : 'independent';
    state = { ...state, incorrectAttempts, phase };
    return state;
  };

  return {
    getState: () => state,
    attempt,
    showHint: () => {
      if (!disposed && state.phase === 'independent') state = { ...state, phase: 'hinted' };
      return state;
    },
    skip: () => {
      if (!disposed && state.phase !== 'corrected') state = { ...state, phase: 'skipped' };
      return state;
    },
    startNextExample: () => {
      if (!disposed && (state.phase === 'corrected' || state.phase === 'skipped')) {
        state = initialState(state.exampleNumber + 1);
      }
      return state;
    },
    dispose: () => {
      disposed = true;
    },
  };
}

export function useGuidedRound(options: GuidedRoundOptions = {}) {
  const optionsRef = useRef({ hintAfter: options.hintAfter, modelAfter: options.modelAfter });
  optionsRef.current = { hintAfter: options.hintAfter, modelAfter: options.modelAfter };

  const controllerRef = useRef<GuidedRoundController | null>(null);
  if (controllerRef.current === null) {
    controllerRef.current = createGuidedRoundController(optionsRef.current);
  }

  const [guidedRound, setGuidedRound] = useState<GuidedRoundState>(() =>
    controllerRef.current!.getState(),
  );

  useEffect(() => () => controllerRef.current?.dispose(), []);

  const sync = useCallback((next: GuidedRoundState) => {
    setGuidedRound((prev) => (prev === next ? prev : next));
    return next;
  }, []);

  const getState = useCallback(() => controllerRef.current!.getState(), []);
  const attempt = useCallback(
    (isCorrect: boolean) => sync(controllerRef.current!.attempt(isCorrect)),
    [sync],
  );
  const showHint = useCallback(() => sync(controllerRef.current!.showHint()), [sync]);
  const skip = useCallback(() => sync(controllerRef.current!.skip()), [sync]);
  const startNextExample = useCallback(
    () => sync(controllerRef.current!.startNextExample()),
    [sync],
  );
  const reset = useCallback(() => {
    controllerRef.current?.dispose();
    const nextController = createGuidedRoundController(optionsRef.current);
    controllerRef.current = nextController;
    return sync(nextController.getState());
  }, [sync]);

  return { guidedRound, getState, attempt, showHint, skip, startNextExample, reset };
}
