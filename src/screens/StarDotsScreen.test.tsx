import React from 'react';
import { act, fireEvent, render } from '@testing-library/react-native';
import { StarDotsScreen } from './StarDotsScreen';
import { playChimeNote } from '../utils/softChimesAudio';
import { CONSTELLATIONS } from '../utils/starDotsLogic';

const mockGoBack = jest.fn();
const mockUpdateGameSettings = jest.fn();
const mockUpdateSettings = jest.fn();

type MockSettings = {
  soundEnabled: boolean;
  soundVolume: number;
  movement: 'still' | 'gentle' | 'lively';
  colorMode: 'light' | 'dark' | 'seaglass' | 'stone';
  pressureFreeMode: boolean;
  autoAdvance: boolean;
  showMochiInGames: boolean;
  language: 'en-AU' | 'en-US';
  gameSettings: {
    'star-dots': { labelMode: 'numbers' | 'dots' };
  };
};

let mockSettings: MockSettings;

const createMockSettings = (): MockSettings => ({
  soundEnabled: false,
  soundVolume: 0.5,
  movement: 'gentle',
  colorMode: 'dark',
  pressureFreeMode: true,
  autoAdvance: false,
  showMochiInGames: false,
  language: 'en-AU',
  gameSettings: {
    'star-dots': { labelMode: 'numbers' },
  },
});

jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ goBack: mockGoBack }),
}));

jest.mock('../utils/softChimesAudio', () => ({
  playChimeNote: jest.fn(),
  unloadChimeSounds: jest.fn(),
}));

jest.mock('../context/SettingsContext', () => ({
  useSettings: () => ({
    settings: mockSettings,
    updateSettings: mockUpdateSettings,
    updateGameSettings: mockUpdateGameSettings,
  }),
}));

describe('StarDotsScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockSettings = createMockSettings();
  });

  it('connects stars in order, supports Undo, and stays silent when sound is off', () => {
    const screen = render(<StarDotsScreen />);
    const firstConstellation = CONSTELLATIONS[0];

    expect(screen.getByTestId('star-dots-screen')).toBeTruthy();
    expect(screen.getByTestId('star-dots-board')).toBeTruthy();
    expect(screen.getAllByTestId(/^star-dot-\d+$/)).toHaveLength(firstConstellation.stars.length);
    expect(screen.getByText('1')).toBeTruthy();
    expect(screen.getByTestId('star-dots-undo')).toBeDisabled();

    // Tapping a non-next star softly highlights the expected star without advancing
    fireEvent.press(screen.getByTestId('star-dot-3'));
    expect(
      screen.getByTestId('star-dots-nudge-ring', { includeHiddenElements: true }),
    ).toBeTruthy();
    expect(screen.getByTestId('star-dots-undo')).toBeDisabled();

    // Tapping star 1 and then using the accessible Connect next star button connects two stars
    fireEvent.press(screen.getByTestId('star-dot-0'));
    expect(
      screen.queryByTestId('star-dots-nudge-ring', { includeHiddenElements: true }),
    ).toBeNull();
    expect(screen.getByTestId('star-dots-undo')).toBeEnabled();

    fireEvent.press(screen.getByTestId('star-dots-connect-next'));
    fireEvent.press(screen.getByTestId('star-dots-undo'));
    fireEvent.press(screen.getByTestId('star-dots-undo'));
    expect(screen.getByTestId('star-dots-undo')).toBeDisabled();

    // Sound is off by default, so pentatonic chimes must never fire
    expect(playChimeNote).not.toHaveBeenCalled();
  });

  it('shows calm GameCompletion when autoAdvance is off and respects pressureFreeMode', () => {
    mockSettings.pressureFreeMode = false;
    mockSettings.autoAdvance = false;

    const screen = render(<StarDotsScreen />);
    const starCount = CONSTELLATIONS[0].stars.length;

    expect(screen.getByTestId('star-dots-progress')).toHaveTextContent(`0 of ${starCount} stars`);

    for (let i = 0; i < starCount; i += 1) {
      fireEvent.press(screen.getByTestId('star-dots-connect-next'));
    }

    expect(screen.getByTestId('star-dots-completion')).toBeTruthy();
    expect(screen.getByTestId('star-dots-next-sky')).toBeTruthy();

    fireEvent.press(screen.getByTestId('star-dots-next-sky'));
    expect(screen.queryByTestId('star-dots-completion')).toBeNull();
    expect(screen.getByTestId('star-dots-constellation-name')).toHaveTextContent('Sailboat');
  });

  it('hides star progress counters in pressure-free mode and auto-advances when enabled', () => {
    jest.useFakeTimers();
    try {
      mockSettings.pressureFreeMode = true;
      mockSettings.autoAdvance = true;

      const screen = render(<StarDotsScreen />);
      expect(screen.queryByTestId('star-dots-progress')).toBeNull();

      for (let i = 0; i < CONSTELLATIONS[0].stars.length; i += 1) {
        fireEvent.press(screen.getByTestId('star-dots-connect-next'));
      }

      expect(screen.queryByTestId('star-dots-completion')).toBeNull();
      act(() => {
        jest.advanceTimersByTime(1900);
      });
      expect(screen.getByTestId('star-dots-constellation-name')).toHaveTextContent('Sailboat');
    } finally {
      jest.useRealTimers();
    }
  });

  it('switches to Dots pre-reader mode and lets the child choose a sky in More', () => {
    const screen = render(<StarDotsScreen />);

    fireEvent.press(screen.getByTestId('star-dots-mode-dots'));
    expect(mockUpdateGameSettings).toHaveBeenCalledWith('star-dots', { labelMode: 'dots' });
    expect(screen.queryByText('1')).toBeNull();
    expect(screen.getByTestId('star-dot-0')).toBeTruthy();

    fireEvent.press(screen.getByTestId('game-more'));
    fireEvent.press(screen.getByTestId('star-dots-pick-whale'));
    expect(screen.getByTestId('star-dots-constellation-name')).toHaveTextContent('Gentle whale');
  });

  it('supports Free sky taps, Add star, Undo, Clear, and optional pentatonic chimes', () => {
    mockSettings.soundEnabled = true;
    mockSettings.soundVolume = 0.6;

    const screen = render(<StarDotsScreen />);

    fireEvent.press(screen.getByTestId('star-dots-mode-free'));
    expect(screen.getByTestId('star-dots-free-surface')).toBeTruthy();
    expect(screen.getByTestId('star-dots-free-undo')).toBeDisabled();
    expect(screen.getByTestId('star-dots-free-clear')).toBeDisabled();

    fireEvent.press(screen.getByTestId('star-dots-free-surface'), {
      nativeEvent: { locationX: 110, locationY: 95 },
    });
    fireEvent.press(screen.getByTestId('star-dots-add-star'));

    expect(screen.getAllByTestId(/^star-dots-free-star-/)).toHaveLength(2);
    expect(playChimeNote).toHaveBeenCalledTimes(2);
    expect(screen.getByTestId('star-dots-free-undo')).toBeEnabled();
    expect(screen.getByTestId('star-dots-free-clear')).toBeEnabled();

    fireEvent.press(screen.getByTestId('star-dots-free-clear'));
    expect(screen.queryAllByTestId(/^star-dots-free-star-/)).toHaveLength(0);

    // Undo restores the cleared free sky cleanly
    fireEvent.press(screen.getByTestId('star-dots-free-undo'));
    expect(screen.getAllByTestId(/^star-dots-free-star-/)).toHaveLength(2);
  });

  it('works cleanly in Still / reduced-motion mode', () => {
    mockSettings.movement = 'still';
    const screen = render(<StarDotsScreen />);

    fireEvent.press(screen.getByTestId('star-dot-4'));
    expect(
      screen.getByTestId('star-dots-nudge-ring', { includeHiddenElements: true }),
    ).toBeTruthy();

    fireEvent.press(screen.getByTestId('star-dot-0'));
    expect(
      screen.queryByTestId('star-dots-nudge-ring', { includeHiddenElements: true }),
    ).toBeNull();
    expect(screen.getByTestId('star-dots-undo')).toBeEnabled();
  });
});
