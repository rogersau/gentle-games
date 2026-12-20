import React from 'react';
import { act, render } from '@testing-library/react-native';
import { afterAll, beforeAll, describe, expect, it, jest } from '@jest/globals';
import { BreathingBall, BreathingBallRef } from './BreathingBall';
import {
  BREATHING_CYCLE_DURATION_MS,
  BREATHING_PHASE_DURATION_MS,
} from '../utils/breathingGardenLogic';

const mockRequestAnimationFrame = jest.fn((callback: FrameRequestCallback) => {
  return setTimeout(() => callback(performance.now()), 16) as unknown as number;
});

const mockCancelAnimationFrame = jest.fn((id: number) => {
  clearTimeout(id);
});

describe('BreathingBall', () => {
  const originalRequestAnimationFrame = globalThis.requestAnimationFrame;
  const originalCancelAnimationFrame = globalThis.cancelAnimationFrame;

  beforeAll(() => {
    globalThis.requestAnimationFrame = mockRequestAnimationFrame;
    globalThis.cancelAnimationFrame = mockCancelAnimationFrame;
  });

  afterAll(() => {
    globalThis.requestAnimationFrame = originalRequestAnimationFrame;
    globalThis.cancelAnimationFrame = originalCancelAnimationFrame;
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('resets elapsed time and reports phases and cycles for the next breath', () => {
    jest.useFakeTimers();
    const ref = { current: null as BreathingBallRef | null };
    const onPhaseChange = jest.fn();
    const onCycleComplete = jest.fn();
    const ball = render(
      <BreathingBall
        size={300}
        reducedMotion
        ref={ref}
        onPhaseChange={onPhaseChange}
        onCycleComplete={onCycleComplete}
      />,
    );

    try {
      act(() =>
        jest.advanceTimersByTime(BREATHING_CYCLE_DURATION_MS + BREATHING_PHASE_DURATION_MS),
      );
      expect(onCycleComplete).toHaveBeenCalledWith(1);
      expect(onPhaseChange).toHaveBeenLastCalledWith('exhale');

      act(() => ref.current?.reset());
      expect(ref.current?.getElapsedMs()).toBe(0);
      expect(ref.current?.getCycleCount()).toBe(0);
      expect(onPhaseChange).toHaveBeenLastCalledWith('inhale');

      act(() => jest.advanceTimersByTime(BREATHING_CYCLE_DURATION_MS));
      expect(onCycleComplete.mock.calls).toEqual([[1], [1]]);
    } finally {
      ball.unmount();
      jest.useRealTimers();
    }
  });

  it('keeps elapsed time when the player hides the ball or changes motion settings', () => {
    jest.useFakeTimers();
    const ref = { current: null as BreathingBallRef | null };
    const ball = render(<BreathingBall size={300} ref={ref} />);

    try {
      act(() => jest.advanceTimersByTime(1999));
      expect(ref.current?.getElapsedMs()).toBe(1984);

      ball.rerender(<BreathingBall size={300} ref={ref} showVisual={false} />);
      expect(ball.queryByRole('progressbar')).toBeNull();
      act(() => jest.advanceTimersByTime(1000));
      expect(ref.current?.getElapsedMs()).toBe(2999);

      ball.rerender(<BreathingBall size={300} ref={ref} reducedMotion />);
      act(() => jest.advanceTimersByTime(750));
      expect(ref.current?.getPhase()).toBe('exhale');

      ball.rerender(<BreathingBall size={300} ref={ref} />);
      act(() => jest.advanceTimersByTime(250));
      expect(ref.current?.getElapsedMs()).toBeGreaterThanOrEqual(3984);
      expect(ref.current?.getElapsedMs()).toBeLessThanOrEqual(3999);
      expect(ref.current?.getCycleCount()).toBe(0);
    } finally {
      ball.unmount();
      jest.useRealTimers();
    }
  });
});
