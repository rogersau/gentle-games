import {
  BREATHING_CYCLE_DURATION_MS,
  BREATHING_PHASE_DURATION_MS,
  getBreathingPhase,
  getBreathingPhaseProgress,
  getCompletedBreathingCycles,
} from './breathingGardenLogic';

describe('breathingGardenLogic', () => {
  it('clamps negative elapsed time to inhale at the start', () => {
    expect(getBreathingPhase(-100)).toBe('inhale');
  });

  it('transitions between inhale and exhale at phase and cycle boundaries', () => {
    expect(getBreathingPhase(0)).toBe('inhale');
    expect(getBreathingPhase(BREATHING_PHASE_DURATION_MS - 1)).toBe('inhale');
    expect(getBreathingPhase(BREATHING_PHASE_DURATION_MS)).toBe('exhale');
    expect(getBreathingPhase(BREATHING_CYCLE_DURATION_MS - 1)).toBe('exhale');
    expect(getBreathingPhase(BREATHING_CYCLE_DURATION_MS)).toBe('inhale');
    expect(getBreathingPhase(BREATHING_CYCLE_DURATION_MS * 3 + BREATHING_PHASE_DURATION_MS)).toBe(
      'exhale',
    );
  });

  it('reports phase progress from 0 to 1 and resets across cycles', () => {
    expect(getBreathingPhaseProgress(0)).toBe(0);
    expect(getBreathingPhaseProgress(BREATHING_PHASE_DURATION_MS / 2)).toBeCloseTo(0.5, 2);
    expect(getBreathingPhaseProgress(BREATHING_PHASE_DURATION_MS - 1)).toBeCloseTo(1, 1);
    expect(getBreathingPhaseProgress(BREATHING_PHASE_DURATION_MS)).toBe(0);
    expect(
      getBreathingPhaseProgress(BREATHING_PHASE_DURATION_MS + BREATHING_PHASE_DURATION_MS / 2),
    ).toBeCloseTo(0.5, 2);
    expect(getBreathingPhaseProgress(BREATHING_CYCLE_DURATION_MS - 1)).toBeCloseTo(1, 1);
    expect(getBreathingPhaseProgress(BREATHING_CYCLE_DURATION_MS)).toBe(0);
  });

  it('counts only completed breathing cycles', () => {
    expect(getCompletedBreathingCycles(0)).toBe(0);
    expect(getCompletedBreathingCycles(BREATHING_CYCLE_DURATION_MS - 1)).toBe(0);
    expect(getCompletedBreathingCycles(BREATHING_CYCLE_DURATION_MS)).toBe(1);
    expect(getCompletedBreathingCycles(BREATHING_CYCLE_DURATION_MS * 1.5)).toBe(1);
    expect(getCompletedBreathingCycles(BREATHING_CYCLE_DURATION_MS * 5 + 100)).toBe(5);
  });
});
