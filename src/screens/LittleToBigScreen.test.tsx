import React from 'react';
import { StyleSheet } from 'react-native';
import { act, fireEvent, render } from '@testing-library/react-native';
import { LittleToBigScreen } from './LittleToBigScreen';
import { playCompleteSound, playMatchSound } from '../utils/sounds';

const mockGoBack = jest.fn();
const mockUpdateGameSettings = jest.fn();

interface MockScreenSettings {
  soundEnabled: boolean;
  soundVolume: number;
  movement: 'still' | 'gentle' | 'lively';
  colorMode: 'light' | 'dark' | 'seaglass' | 'stone' | 'system';
  pressureFreeMode: boolean;
  autoAdvance: boolean;
  showMochiInGames: boolean;
  language: 'en-AU' | 'en-US';
  gameSettings: {
    'little-to-big': {
      itemCount: 3 | 4 | 5;
      order: 'smallest-first' | 'biggest-first';
    };
  };
}

let mockSettings: MockScreenSettings = {
  soundEnabled: false,
  soundVolume: 0.5,
  movement: 'gentle',
  colorMode: 'light',
  pressureFreeMode: true,
  autoAdvance: true,
  showMochiInGames: false,
  language: 'en-AU',
  gameSettings: {
    'little-to-big': { itemCount: 3, order: 'smallest-first' },
  },
};

jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ goBack: mockGoBack }),
}));

jest.mock('../context/SettingsContext', () => ({
  useSettings: () => ({
    settings: mockSettings,
    updateGameSettings: mockUpdateGameSettings,
  }),
}));

describe('LittleToBigScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockSettings = {
      soundEnabled: false,
      soundVolume: 0.5,
      movement: 'gentle',
      colorMode: 'light',
      pressureFreeMode: true,
      autoAdvance: true,
      showMochiInGames: false,
      language: 'en-AU',
      gameSettings: {
        'little-to-big': { itemCount: 3, order: 'smallest-first' },
      },
    };
  });

  it('supports item-first and slot-first placement flows plus Undo', () => {
    const screen = render(<LittleToBigScreen />);

    expect(screen.getByTestId('little-to-big-screen')).toBeTruthy();
    expect(screen.getByTestId('little-to-big-board')).toBeTruthy();
    expect(screen.getAllByTestId(/^little-to-big-slot-\d+$/)).toHaveLength(3);
    expect(
      screen.getAllByTestId(/^little-to-big-guide-dot-\d+$/, { includeHiddenElements: true }),
    ).toHaveLength(3);
    expect(screen.getAllByTestId(/^little-to-big-item-r1-size-\d+$/)).toHaveLength(3);
    expect(screen.getByTestId('little-to-big-undo')).toBeDisabled();

    // Tap item card first, then tap its matching slot.
    fireEvent.press(screen.getByTestId('little-to-big-item-r1-size-0'));
    fireEvent.press(screen.getByTestId('little-to-big-slot-0'));
    expect(
      screen.getByTestId('little-to-big-slot-check-0', { includeHiddenElements: true }),
    ).toBeTruthy();
    expect(
      screen.getByTestId('little-to-big-item-placed-r1-size-0', { includeHiddenElements: true }),
    ).toBeTruthy();
    expect(screen.getByTestId('little-to-big-undo')).toBeEnabled();

    // Tap slot first, then tap its matching item card.
    fireEvent.press(screen.getByTestId('little-to-big-slot-2'));
    fireEvent.press(screen.getByTestId('little-to-big-item-r1-size-2'));
    expect(
      screen.getByTestId('little-to-big-slot-check-2', { includeHiddenElements: true }),
    ).toBeTruthy();

    // Undo returns the last placed piece calmly to the tray.
    fireEvent.press(screen.getByTestId('little-to-big-undo'));
    expect(
      screen.queryByTestId('little-to-big-slot-check-2', { includeHiddenElements: true }),
    ).toBeNull();
    expect(screen.getByTestId('little-to-big-item-r1-size-2')).toBeTruthy();
  });

  it('dims mismatched cards silently and escalates guided hints after two mismatches', () => {
    jest.useFakeTimers();
    try {
      mockSettings.soundEnabled = true;
      mockSettings.soundVolume = 0.6;

      const screen = render(<LittleToBigScreen />);

      // First mismatch: gently dims card to 0.55 and enters hinted phase with zero audio.
      fireEvent.press(screen.getByTestId('little-to-big-item-r1-size-2'));
      fireEvent.press(screen.getByTestId('little-to-big-slot-0'));

      expect(playMatchSound).not.toHaveBeenCalled();
      expect(playCompleteSound).not.toHaveBeenCalled();
      expect(screen.getByTestId('little-to-big-feedback')).toHaveTextContent('Try another spot.');
      expect(
        StyleSheet.flatten(screen.getByTestId('little-to-big-item-r1-size-2').props.style),
      ).toMatchObject({ opacity: 0.55 });
      expect(screen.getByText('Look at the highlighted spot.')).toBeTruthy();

      // Dimming clears softly after the brief beat.
      act(() => {
        jest.advanceTimersByTime(1000);
      });
      expect(
        StyleSheet.flatten(screen.getByTestId('little-to-big-item-r1-size-2').props.style),
      ).not.toMatchObject({ opacity: 0.55 });

      // Second mismatch escalates to modelled guidance with visual cues on both piece and slot.
      fireEvent.press(screen.getByTestId('little-to-big-item-r1-size-2'));
      fireEvent.press(screen.getByTestId('little-to-big-slot-0'));

      expect(
        screen.getByTestId('little-to-big-slot-cue-2', { includeHiddenElements: true }),
      ).toBeTruthy();
      expect(
        screen.getByTestId('little-to-big-item-cue-r1-size-2', { includeHiddenElements: true }),
      ).toBeTruthy();
      expect(screen.getByTestId('little-to-big-model-prompt')).toBeTruthy();
    } finally {
      jest.useRealTimers();
    }
  });

  it('supports one-tap Hint and switches item count, order, and object sets in More', () => {
    const screen = render(<LittleToBigScreen />);

    fireEvent.press(screen.getByTestId('little-to-big-hint'));
    expect(screen.getByText('Look at the highlighted spot.')).toBeTruthy();
    expect(screen.getByTestId('little-to-big-hint')).toBeDisabled();

    // Switch to 5 pieces in More.
    fireEvent.press(screen.getByTestId('game-more'));
    fireEvent.press(screen.getByTestId('little-to-big-count-5'));
    expect(mockUpdateGameSettings).toHaveBeenCalledWith('little-to-big', { itemCount: 5 });
    expect(screen.getAllByTestId(/^little-to-big-slot-\d+$/)).toHaveLength(5);

    // Switch to Big to little in More.
    fireEvent.press(screen.getByTestId('game-more'));
    fireEvent.press(screen.getByTestId('little-to-big-order-biggest-first'));
    expect(mockUpdateGameSettings).toHaveBeenCalledWith('little-to-big', {
      order: 'biggest-first',
    });
    expect(screen.getByText('Line them up from big to little.')).toBeTruthy();

    // Switch object set to Bears in More.
    fireEvent.press(screen.getByTestId('game-more'));
    fireEvent.press(screen.getByTestId('little-to-big-theme-bears'));
    expect(screen.getAllByLabelText(/bear/)).toHaveLength(5);
  });

  it('stays silent when sound is off or volume is zero, hides counters, and auto-advances', () => {
    jest.useFakeTimers();
    try {
      mockSettings.soundEnabled = true;
      mockSettings.soundVolume = 0;

      const screen = render(<LittleToBigScreen />);

      fireEvent.press(screen.getByTestId('little-to-big-item-r1-size-0'));
      fireEvent.press(screen.getByTestId('little-to-big-slot-0'));
      fireEvent.press(screen.getByTestId('little-to-big-item-r1-size-1'));
      fireEvent.press(screen.getByTestId('little-to-big-slot-1'));
      fireEvent.press(screen.getByTestId('little-to-big-item-r1-size-2'));
      fireEvent.press(screen.getByTestId('little-to-big-slot-2'));

      expect(playMatchSound).not.toHaveBeenCalled();
      expect(playCompleteSound).not.toHaveBeenCalled();
      expect(screen.getByTestId('little-to-big-completion')).toBeTruthy();
      expect(screen.getByTestId('little-to-big-next')).toBeTruthy();
      expect(screen.queryByTestId('little-to-big-counter')).toBeNull();

      // Auto-advance moves cleanly to the next Montessori object set (blocks).
      act(() => {
        jest.advanceTimersByTime(1700);
      });
      expect(screen.queryByTestId('little-to-big-completion')).toBeNull();
      expect(screen.getAllByLabelText(/block/)).toHaveLength(3);
    } finally {
      jest.useRealTimers();
    }
  });

  it('plays gated audio, renders GameCompletion without autoAdvance, and shows counter', () => {
    mockSettings.soundEnabled = true;
    mockSettings.soundVolume = 0.7;
    mockSettings.autoAdvance = false;
    mockSettings.pressureFreeMode = false;

    const screen = render(<LittleToBigScreen />);

    fireEvent.press(screen.getByTestId('little-to-big-item-r1-size-0'));
    fireEvent.press(screen.getByTestId('little-to-big-slot-0'));
    fireEvent.press(screen.getByTestId('little-to-big-item-r1-size-1'));
    fireEvent.press(screen.getByTestId('little-to-big-slot-1'));
    fireEvent.press(screen.getByTestId('little-to-big-item-r1-size-2'));
    fireEvent.press(screen.getByTestId('little-to-big-slot-2'));

    expect(playMatchSound).toHaveBeenCalledTimes(2);
    expect(playCompleteSound).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('little-to-big-completion')).toBeTruthy();
    expect(screen.getByTestId('little-to-big-counter')).toHaveTextContent('Lineups completed: 1');

    fireEvent.press(screen.getByTestId('game-play-again'));
    expect(screen.queryByTestId('little-to-big-completion')).toBeNull();
    expect(screen.getAllByLabelText(/block/)).toHaveLength(3);
  });
});
