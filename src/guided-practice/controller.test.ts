import { act, renderHook } from '@testing-library/react-native';
import { createGuidedRoundController, useGuidedRound } from './controller';

describe('guided round controller', () => {
  it('progresses from an independent attempt through hinting and modelling', () => {
    const controller = createGuidedRoundController({ hintAfter: 1, modelAfter: 2 });

    expect(controller.getState().phase).toBe('independent');
    expect(controller.attempt(false).phase).toBe('hinted');
    expect(controller.attempt(false).phase).toBe('modelled');
  });

  it('requires the corrected action after modelling before advancing', () => {
    const controller = createGuidedRoundController();
    controller.attempt(false);
    controller.attempt(false);

    expect(controller.startNextExample().exampleNumber).toBe(1);
    expect(controller.attempt(true).phase).toBe('corrected');
    expect(controller.startNextExample()).toMatchObject({
      phase: 'independent',
      exampleNumber: 2,
      incorrectAttempts: 0,
    });
  });

  it('supports an explicit skip', () => {
    const controller = createGuidedRoundController();

    expect(controller.skip().phase).toBe('skipped');
    expect(controller.startNextExample().phase).toBe('independent');
  });

  it('lets the child request a hint without counting an incorrect attempt', () => {
    const controller = createGuidedRoundController();

    expect(controller.showHint()).toMatchObject({ phase: 'hinted', incorrectAttempts: 0 });
    expect(controller.showHint().phase).toBe('hinted');
  });

  it('ignores later actions after dispose', () => {
    const controller = createGuidedRoundController();
    controller.dispose();

    expect(controller.attempt(false).phase).toBe('independent');
    expect(controller.showHint().phase).toBe('independent');
    expect(controller.skip().phase).toBe('independent');
  });
});

describe('useGuidedRound', () => {
  it('syncs guided transitions, supports reset, and disposes on unmount', () => {
    const { result, unmount } = renderHook(() => useGuidedRound({ hintAfter: 1, modelAfter: 2 }));

    expect(result.current.guidedRound.phase).toBe('independent');
    act(() => {
      result.current.showHint();
    });
    expect(result.current.guidedRound).toMatchObject({ phase: 'hinted', incorrectAttempts: 0 });

    act(() => {
      result.current.attempt(false);
      result.current.attempt(false);
    });
    expect(result.current.guidedRound.phase).toBe('modelled');

    act(() => {
      result.current.attempt(true);
      result.current.startNextExample();
    });
    expect(result.current.guidedRound).toMatchObject({
      phase: 'independent',
      exampleNumber: 2,
      incorrectAttempts: 0,
    });

    act(() => {
      result.current.skip();
      result.current.reset();
    });
    expect(result.current.guidedRound).toMatchObject({
      phase: 'independent',
      exampleNumber: 1,
      incorrectAttempts: 0,
    });

    const staleAttempt = result.current.attempt;
    unmount();
    expect(staleAttempt(false).phase).toBe('independent');
  });
});
