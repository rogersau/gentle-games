import React from 'react';
import { act, render, fireEvent, waitFor } from '@testing-library/react-native';
import {
  Animated,
  GestureResponderEvent,
  PanResponder,
  PanResponderGestureState,
  StyleSheet,
  View,
} from 'react-native';
import { PatternTrainScreen } from '../screens/PatternTrainScreen';
import { playFlipSound, playMatchSound } from '../utils/sounds';

const mockGoBack = jest.fn();
const mockNavigate = jest.fn();

jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({
    goBack: mockGoBack,
    navigate: mockNavigate,
  }),
}));

jest.mock('../components/train/TrainEngine', () => ({
  TrainEngine: jest.fn(() => null),
}));
jest.mock('../components/train/Carriage', () => ({
  Carriage: jest.fn(() => null),
}));
jest.mock('../components/train/TrainTrack', () => ({
  TrainTrack: jest.fn(() => null),
}));

jest.mock('../utils/patternTrainLogic', () => ({
  generateTrainPattern: jest.fn(() => ({
    carriages: [
      { emoji: '🌟', isMissing: false },
      { emoji: '🌈', isMissing: true },
      { emoji: '🌟', isMissing: false },
      { emoji: '🌈', isMissing: false },
    ],
    answer: '🌈',
    choices: ['🌈', '🌸'],
    patternLabel: 'AB pattern',
    repeatUnit: ['🌟', '🌈'],
    templateId: 'ab',
    missingIndex: 1,
    difficulty: 'easy',
  })),
  generateTransferPattern: jest.fn((pattern) => ({ ...pattern })),
  isTrainChoiceCorrect: jest.fn((pattern, choice) => pattern.answer === choice),
}));

jest.mock('../utils/theme', () => ({
  useReducedMotion: () =>
    mockPatternSettings.movement === 'still' || mockPatternSettings.osReducedMotion,
  useThemeColors: () => ({
    colors: {
      background: '#FFFEF7',
      cardBack: '#E8E4E1',
      cardFront: '#FFFFFF',
      text: '#5A5A5A',
      textLight: '#8A8A8A',
      primary: '#A8D8EA',
      secondary: '#FFB6C1',
      success: '#B8E6B8',
      border: '#E8E4E1',
      surface: '#FFFFFF',
      surfaceElevated: '#FAFAFA',
    },
    resolvedMode: 'light',
    colorMode: 'light',
  }),
}));

const mockPatternSettings = {
  pressureFreeMode: false,
  osReducedMotion: false,
  movement: 'gentle',
  autoAdvance: true,
  difficulty: 'easy' as const,
};

const dragGesture = (dx: number, dy: number) =>
  ({ dx, dy, numberActiveTouches: 1 }) as PanResponderGestureState;

const touchEvent = (pageX: number, pageY: number) =>
  ({ nativeEvent: { pageX, pageY } }) as GestureResponderEvent;
jest.mock('../context/SettingsContext', () => ({
  useSettings: () => ({
    settings: mockPatternSettings,
    updateGameSettings: jest.fn(),
  }),
}));

jest.mock('../utils/sounds', () => ({
  playMatchSound: jest.fn(),
  playFlipSound: jest.fn(),
  playCompleteSound: jest.fn(),
}));

jest.mock('../ui/animations', () => ({
  CALM_EASING: (t: number) => t,
  useAnimationEnabled: () =>
    mockPatternSettings.movement === 'lively' && !mockPatternSettings.osReducedMotion,
  useScalePress: () => ({
    scale: { __getValue: () => 1 },
    onPressIn: jest.fn(),
    onPressOut: jest.fn(),
  }),
}));

describe('PatternTrainScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockPatternSettings.pressureFreeMode = false;
    mockPatternSettings.osReducedMotion = false;
    mockPatternSettings.movement = 'gentle';
    mockPatternSettings.autoAdvance = true;
    const createImmediateAnimation = (): Animated.CompositeAnimation => ({
      start: (callback?: Animated.EndCallback) => {
        callback?.({ finished: true });
      },
      stop: jest.fn(),
      reset: jest.fn(),
    });
    jest.spyOn(Animated, 'timing').mockImplementation(() => createImmediateAnimation());
    jest.spyOn(Animated, 'spring').mockImplementation(() => createImmediateAnimation());
    jest.spyOn(Animated, 'sequence').mockImplementation((animations) => ({
      start: (callback?: Animated.EndCallback) => {
        animations.forEach((anim) => anim.start?.());
        callback?.({ finished: true });
      },
      stop: jest.fn(),
      reset: jest.fn(),
    }));
    jest.spyOn(Animated, 'parallel').mockImplementation((animations) => ({
      start: (callback?: Animated.EndCallback) => {
        animations.forEach((anim) => anim.start?.());
        callback?.({ finished: true });
      },
      stop: jest.fn(),
      reset: jest.fn(),
    }));
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('opens with a playable pattern and keeps level choices optional', () => {
    const screen = render(<PatternTrainScreen />);
    expect(screen.queryByText('Starter')).toBeNull();
    expect(screen.getByRole('button', { name: 'Carriage with rainbow' })).toBeTruthy();
    fireEvent.press(screen.getByTestId('game-more'));
    fireEvent.press(screen.getByTestId('pattern-train-level'));
    expect(screen.getByText('Starter')).toBeTruthy();
    expect(screen.getByText('Growing')).toBeTruthy();
    expect(screen.getByText('Challenge')).toBeTruthy();
    fireEvent.press(screen.getByText('Growing'));
    expect(screen.queryByText('Growing')).toBeNull();
  });

  it('returns to the same pattern when level selection is cancelled', () => {
    const screen = render(<PatternTrainScreen />);
    fireEvent.press(screen.getByTestId('game-more'));
    fireEvent.press(screen.getByTestId('pattern-train-level'));
    fireEvent.press(screen.getAllByText('Close').at(-1)!);
    expect(mockGoBack).not.toHaveBeenCalled();
    expect(screen.queryByText('Starter')).toBeNull();
    expect(screen.getByLabelText('Carriage with rainbow')).toBeTruthy();
  });

  it('leaves carriage taps available while reserving drags for deliberate movement', () => {
    const responders = jest.spyOn(PanResponder, 'create');
    const screen = render(<PatternTrainScreen />);
    const [drag] = responders.mock.calls[0];

    expect(drag.onStartShouldSetPanResponderCapture?.(touchEvent(1, 1), dragGesture(0, 0))).toBe(
      false,
    );
    expect(drag.onMoveShouldSetPanResponder?.(touchEvent(1, 1), dragGesture(0, -5))).toBe(false);
    expect(drag.onMoveShouldSetPanResponder?.(touchEvent(1, 1), dragGesture(0, -12))).toBe(true);
    expect(screen.getByRole('button', { name: 'Carriage with rainbow' })).toBeEnabled();
  });

  it('measures the train at release and accepts a drop after the screen scrolls', () => {
    const responders = jest.spyOn(PanResponder, 'create');
    let zoneTop = 220;
    const screen = render(<PatternTrainScreen />);
    const zone = screen
      .UNSAFE_getAllByType(View)
      .find(({ props }) => props.testID === 'pattern-train-zone');
    const measure = jest.spyOn(zone?.instance as View, 'measure').mockImplementation((callback) => {
      callback(0, 0, 220, 64, 20, zoneTop);
    });
    const [drag] = responders.mock.calls[0];
    const release = touchEvent(100, 135);
    const movement = dragGesture(0, -110);

    act(() => drag.onPanResponderGrant?.(touchEvent(100, 245), movement));
    act(() => drag.onPanResponderRelease?.(release, movement));
    fireEvent.press(screen.getByLabelText('Carriage with rainbow'), { nativeEvent: { detail: 1 } });
    expect(screen.queryByText('The train is complete.')).toBeNull();
    expect(screen.queryByText('Look at the pictures that repeat.')).toBeNull();

    zoneTop = 110;
    act(() => drag.onPanResponderGrant?.(touchEvent(100, 245), movement));
    act(() => drag.onPanResponderRelease?.(release, movement));
    expect(measure).toHaveBeenCalledTimes(2);
    expect(
      screen.getByRole('image', {
        name: 'Train carriages in order. star, rainbow, star, rainbow.',
      }),
    ).toBeTruthy();
    expect(playMatchSound).toHaveBeenCalledTimes(1);
  });

  it('returns a cancelled drag home without submitting a choice', () => {
    const responders = jest.spyOn(PanResponder, 'create');
    const setPosition = jest.spyOn(Animated.ValueXY.prototype, 'setValue');
    const screen = render(<PatternTrainScreen />);
    const [drag] = responders.mock.calls[0];
    const movement = dragGesture(15, -35);
    const event = touchEvent(100, 135);

    act(() => drag.onPanResponderGrant?.(event, movement));
    act(() => drag.onPanResponderMove?.(event, movement));
    expect(setPosition).toHaveBeenLastCalledWith({ x: 15, y: -35 });
    act(() => drag.onPanResponderTerminate?.(event, movement));
    expect(Animated.timing).toHaveBeenCalledWith(
      expect.any(Animated.ValueXY),
      expect.objectContaining({ toValue: { x: 0, y: 0 }, duration: 160 }),
    );
    expect(screen.queryByText('The train is complete.')).toBeNull();
    expect(playMatchSound).not.toHaveBeenCalled();

    mockPatternSettings.movement = 'still';
    screen.rerender(<PatternTrainScreen />);
    const [stillDrag] = responders.mock.calls.at(-1)!;
    act(() => stillDrag.onPanResponderTerminate?.(event, movement));
    expect(setPosition).toHaveBeenLastCalledWith({ x: 0, y: 0 });
  });

  it('keeps the missing carriage label from overflowing across the train', async () => {
    const screen = render(<PatternTrainScreen />);

    await waitFor(() => expect(screen.queryByText('missing carriage')).toBeNull());

    const carriageMock = jest.requireMock('../components/train/Carriage').Carriage as jest.Mock;
    expect(
      carriageMock.mock.calls.some(([props]) => props.content === '?' && props.isMissing === true),
    ).toBe(true);
  });

  it('automatically advances to the next train after a gentle pause by default', () => {
    jest.useFakeTimers();
    const screen = render(<PatternTrainScreen />);

    expect(
      screen.getByRole('image', {
        name: 'Train carriages in order. star, missing carriage, star, rainbow.',
      }),
    ).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: 'Carriage with rainbow' }));

    expect(screen.queryByRole('button', { name: 'Play again' })).toBeNull();
    expect(
      screen.getByRole('image', {
        name: 'Train carriages in order. star, rainbow, star, rainbow.',
      }),
    ).toBeTruthy();
    act(() => jest.advanceTimersByTime(1600));
    expect(screen.getByRole('button', { name: 'Carriage with rainbow' })).toBeEnabled();
    expect(
      screen.getByRole('image', {
        name: 'Train carriages in order. star, missing carriage, star, rainbow.',
      }),
    ).toBeTruthy();
  });

  it('fills the gap and waits for Play again when automatic next round is off', () => {
    jest.useFakeTimers();
    mockPatternSettings.autoAdvance = false;
    const screen = render(<PatternTrainScreen />);

    fireEvent.press(screen.getByRole('button', { name: 'Carriage with rainbow' }));
    expect(screen.getByText('The train is complete.')).toBeTruthy();
    act(() => jest.advanceTimersByTime(2400));
    expect(screen.getByText('The train is complete.')).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: 'Play again' }));
    expect(screen.getByRole('button', { name: 'Carriage with rainbow' })).toBeEnabled();
    expect(screen.queryByText('The train is complete.')).toBeNull();
  });

  it('shows the staged hint and model before accepting the correct choice', async () => {
    const screen = render(<PatternTrainScreen />);

    const wrongChoice = await screen.findByLabelText('Carriage with flower');
    fireEvent.press(wrongChoice);
    expect(await screen.findByText('These pictures repeat: star, rainbow.')).toBeTruthy();

    fireEvent.press(wrongChoice);
    expect(
      await screen.findByText('Tap the rainbow to match the picture in the gap.'),
    ).toBeTruthy();
    const carriage = jest.requireMock('../components/train/Carriage').Carriage as jest.Mock;
    expect(carriage.mock.calls.some(([props]) => props.isMissing && props.content === '🌈')).toBe(
      true,
    );
    expect(screen.queryByText('The train is complete.')).toBeNull();

    fireEvent.press(await screen.findByLabelText('Carriage with rainbow'));
    expect(
      screen.getByRole('image', {
        name: 'Train carriages in order. star, rainbow, star, rainbow.',
      }),
    ).toBeTruthy();
  });

  it('lets the child show the pattern before making a choice', async () => {
    const screen = render(<PatternTrainScreen />);

    fireEvent.press(await screen.findByText('Show me'));

    expect(await screen.findByText('These pictures repeat: star, rainbow.')).toBeTruthy();
    expect(screen.getByLabelText('Carriage with rainbow')).toBeEnabled();
  });

  it('dims wrong choices, highlights the matching choice when modelled, and keeps More minimal', async () => {
    const screen = render(<PatternTrainScreen />);
    fireEvent.press(screen.getByTestId('game-more'));
    expect(screen.getByRole('button', { name: 'Skip' })).toBeTruthy();
    expect(screen.getByTestId('pattern-train-level')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Show instructions' })).toBeNull();
    fireEvent.press(screen.getAllByText('Close').at(-1)!);

    const wrongChoice = await screen.findByLabelText('Carriage with flower');
    fireEvent.press(wrongChoice);
    expect(
      StyleSheet.flatten(screen.getByLabelText('Carriage with flower').props.style),
    ).toMatchObject({ opacity: 0.45 });

    fireEvent.press(wrongChoice);
    expect(
      screen.getByRole('button', { name: 'Carriage with rainbow' }).props.accessibilityState,
    ).toMatchObject({ selected: true });
  });

  it.each([false, true])(
    'advances at milestones with pressure-free mode set to %s',
    (pressureFreeMode) => {
      jest.useFakeTimers();
      mockPatternSettings.pressureFreeMode = pressureFreeMode;
      mockPatternSettings.autoAdvance = false;
      const screen = render(<PatternTrainScreen />);

      for (let round = 0; round < 5; round += 1) {
        fireEvent.press(screen.getByRole('button', { name: 'Carriage with rainbow' }));
        if (round < 4) fireEvent.press(screen.getByRole('button', { name: 'Play again' }));
      }

      expect(screen.queryByText("You've completed 5 trains") !== null).toBe(!pressureFreeMode);
      expect(screen.queryByRole('button', { name: 'Carriage with rainbow' })).toBeNull();
      fireEvent.press(screen.getByRole('button', { name: 'Play again' }));
      expect(screen.getByRole('button', { name: 'Carriage with rainbow' })).toBeEnabled();
    },
  );

  it('does not play a negative sound for an incorrect choice', async () => {
    const screen = render(<PatternTrainScreen />);

    fireEvent.press(await screen.findByLabelText('Carriage with flower'));

    expect(screen.getByTestId('pattern-train-retry-cue')).toBeTruthy();
    expect(playFlipSound).not.toHaveBeenCalled();
  });

  it.each([
    ['gentle', false],
    ['lively', false],
  ] as const)('animates departure in %s mode (reducedMotion=%s)', (movement, reducedMotion) => {
    jest.useFakeTimers();
    mockPatternSettings.movement = movement;
    mockPatternSettings.osReducedMotion = reducedMotion;
    mockPatternSettings.autoAdvance = false;
    const screen = render(<PatternTrainScreen />);
    fireEvent.press(screen.getByRole('button', { name: 'Carriage with rainbow' }));
    expect(Animated.timing).not.toHaveBeenCalled();

    act(() => jest.advanceTimersByTime(1200));
    expect(jest.mocked(Animated.timing).mock.calls).toEqual([
      [expect.any(Animated.Value), expect.objectContaining({ toValue: 1, duration: 750 })],
    ]);
    expect(screen.getByRole('button', { name: 'Play again' })).toBeEnabled();
  });

  it.each([
    ['still', false],
    ['gentle', true],
  ] as const)(
    'skips departure animation in %s mode (reducedMotion=%s)',
    (movement, reducedMotion) => {
      jest.useFakeTimers();
      mockPatternSettings.movement = movement;
      mockPatternSettings.osReducedMotion = reducedMotion;
      mockPatternSettings.autoAdvance = false;
      const screen = render(<PatternTrainScreen />);
      fireEvent.press(screen.getByRole('button', { name: 'Carriage with rainbow' }));
      expect(Animated.timing).not.toHaveBeenCalled();

      act(() => jest.advanceTimersByTime(1200));
      expect(Animated.timing).not.toHaveBeenCalled();
      expect(screen.getByRole('button', { name: 'Play again' })).toBeEnabled();
    },
  );

  it('holds departure while the level picker is open', () => {
    jest.useFakeTimers();
    const screen = render(<PatternTrainScreen />);
    fireEvent.press(screen.getByRole('button', { name: 'Carriage with rainbow' }));
    fireEvent.press(screen.getByTestId('game-more'));
    fireEvent.press(screen.getByTestId('pattern-train-level'));

    const { generateTransferPattern } = jest.requireMock('../utils/patternTrainLogic');
    act(() => jest.advanceTimersByTime(2400));
    expect(generateTransferPattern).not.toHaveBeenCalled();
    fireEvent.press(screen.getAllByText('Close').at(-1)!);
    act(() => jest.advanceTimersByTime(1600));
    expect(generateTransferPattern).toHaveBeenCalledTimes(1);
  });
});
