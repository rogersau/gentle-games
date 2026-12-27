import React from 'react';
import { act, fireEvent, render } from '@testing-library/react-native';
import { GardenStreamScreen } from './GardenStreamScreen';
import { playCompleteSound, playFlipSound, playMatchSound } from '../utils/sounds';

const mockGoBack = jest.fn();
const mockUpdateGameSettings = jest.fn();

let mockSettings = {
  soundEnabled: false,
  soundVolume: 0.5,
  movement: 'gentle' as 'still' | 'gentle' | 'lively',
  colorMode: 'light' as const,
  language: 'en-AU' as const,
  pressureFreeMode: true,
  autoAdvance: false,
  showMochiInGames: false,
  gameSettings: {
    'garden-stream': { gridSize: 'small' as 'small' | 'medium' },
  },
};

jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ goBack: mockGoBack }),
}));

jest.mock('../context/SettingsContext', () => ({
  useSettings: () => ({
    settings: mockSettings,
    updateSettings: jest.fn(),
    updateGameSettings: mockUpdateGameSettings,
  }),
}));

describe('GardenStreamScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockSettings = {
      soundEnabled: false,
      soundVolume: 0.5,
      movement: 'gentle',
      colorMode: 'light',
      language: 'en-AU',
      pressureFreeMode: true,
      autoAdvance: false,
      showMochiInGames: false,
      gameSettings: {
        'garden-stream': { gridSize: 'small' },
      },
    };
  });

  it('renders the small 4x3 puzzle, highlights a hint, blooms the flower on solve, and advances to Next stream', () => {
    const screen = render(<GardenStreamScreen />);

    expect(screen.getByTestId('garden-stream-screen')).toBeTruthy();
    expect(screen.getByTestId('garden-stream-board')).toBeTruthy();
    expect(screen.getAllByTestId(/^garden-stream-tile-/)).toHaveLength(12);
    expect(screen.queryByTestId('garden-stream-progress')).toBeNull();
    expect(screen.getByTestId('garden-stream-bloom-bud-7')).toBeTruthy();

    // Tap Hint to highlight the first misaligned channel tile (row 1, col 1 -> index 5)
    fireEvent.press(screen.getByTestId('garden-stream-hint'));
    expect(screen.getByTestId('garden-stream-tile-5').props.accessibilityState.selected).toBe(true);

    // Tap indices 5 and 6 once each to solve small-1 (2 taps total)
    fireEvent.press(screen.getByTestId('garden-stream-tile-5'));
    expect(screen.getByTestId('garden-stream-water-5')).toBeTruthy();

    fireEvent.press(screen.getByTestId('garden-stream-tile-6'));
    expect(screen.getByTestId('garden-stream-bloom-open-7')).toBeTruthy();
    expect(screen.getByTestId('garden-stream-completion')).toBeTruthy();

    // Silent when soundEnabled is false
    expect(playFlipSound).not.toHaveBeenCalled();
    expect(playMatchSound).not.toHaveBeenCalled();
    expect(playCompleteSound).not.toHaveBeenCalled();

    // Advance to small-2 via Next stream
    fireEvent.press(screen.getByTestId('garden-stream-next'));
    expect(screen.queryByTestId('garden-stream-completion')).toBeNull();
    expect(screen.getByTestId('garden-stream-bloom-bud-11')).toBeTruthy();
  });

  it('respects autoAdvance and pressureFreeMode=false and plays sounds only when soundEnabled && soundVolume > 0', () => {
    jest.useFakeTimers();
    try {
      mockSettings = {
        ...mockSettings,
        soundEnabled: true,
        soundVolume: 0.6,
        pressureFreeMode: false,
        autoAdvance: true,
      };
      const screen = render(<GardenStreamScreen />);

      expect(screen.getByTestId('garden-stream-progress')).toHaveTextContent(/Stream 1 of 6/);

      fireEvent.press(screen.getByTestId('garden-stream-tile-5'));
      expect(playMatchSound).toHaveBeenCalledTimes(1);

      // Turning tile 5 back away from the stream plays the gentle flip sound
      fireEvent.press(screen.getByTestId('garden-stream-tile-5'));
      expect(playFlipSound).toHaveBeenCalledTimes(1);

      // Turning tile 5 back connects water again, then tile 6 completes the stream
      fireEvent.press(screen.getByTestId('garden-stream-tile-5'));
      expect(playMatchSound).toHaveBeenCalledTimes(2);

      fireEvent.press(screen.getByTestId('garden-stream-tile-6'));
      expect(playCompleteSound).toHaveBeenCalledTimes(1);
      expect(screen.getByTestId('garden-stream-completion')).toBeTruthy();

      act(() => {
        jest.advanceTimersByTime(1900);
      });

      expect(screen.queryByTestId('garden-stream-completion')).toBeNull();
      expect(screen.getByTestId('garden-stream-progress')).toHaveTextContent(/Stream 2 of 6/);
      expect(screen.getByTestId('garden-stream-progress')).toHaveTextContent(/Streams bloomed: 1/);
    } finally {
      jest.useRealTimers();
    }
  });

  it('stays silent when soundEnabled is true but soundVolume is 0', () => {
    mockSettings = {
      ...mockSettings,
      soundEnabled: true,
      soundVolume: 0,
    };
    const screen = render(<GardenStreamScreen />);

    fireEvent.press(screen.getByTestId('garden-stream-tile-5'));
    fireEvent.press(screen.getByTestId('garden-stream-tile-6'));

    expect(playFlipSound).not.toHaveBeenCalled();
    expect(playMatchSound).not.toHaveBeenCalled();
    expect(playCompleteSound).not.toHaveBeenCalled();
  });

  it('supports Free build mode cycling shapes, turning pieces, clearing, and changing grid size in More', () => {
    const screen = render(<GardenStreamScreen />);

    fireEvent.press(screen.getByTestId('garden-stream-mode-free-build'));
    expect(screen.getByTestId('garden-stream-freebuild-tools')).toBeTruthy();
    expect(screen.getByTestId('garden-stream-bloom-open-6')).toBeTruthy();

    // Tap empty tile 0 to cycle empty -> straight -> elbow -> tee -> bloom -> empty
    const tile0 = screen.getByTestId('garden-stream-tile-0');
    fireEvent.press(tile0);
    expect(screen.getByTestId('garden-stream-tile-0').props.accessibilityLabel).toContain(
      'straight channel',
    );
    fireEvent.press(screen.getByTestId('garden-stream-tile-0'));
    expect(screen.getByTestId('garden-stream-tile-0').props.accessibilityLabel).toContain(
      'curved channel',
    );

    // Switch to Turn piece tool and rotate placed tile
    fireEvent.press(screen.getByTestId('garden-stream-tool-rotate'));
    fireEvent.press(screen.getByTestId('garden-stream-tile-0'));
    expect(screen.getByTestId('garden-stream-tile-0').props.accessibilityLabel).toContain(
      'curved channel',
    );

    // Clear removes user pieces while keeping the fixed spring
    fireEvent.press(screen.getByTestId('garden-stream-clear'));
    expect(screen.getByTestId('garden-stream-clear')).toBeDisabled();
    expect(screen.getByTestId('garden-stream-tile-4').props.accessibilityLabel).toContain(
      'water spring',
    );

    // Switch grid size to Medium (4x4 = 16 tiles) in More
    fireEvent.press(screen.getByTestId('game-more'));
    fireEvent.press(screen.getByTestId('garden-stream-size-medium'));
    expect(mockUpdateGameSettings).toHaveBeenCalledWith('garden-stream', { gridSize: 'medium' });
    expect(screen.getAllByTestId(/^garden-stream-tile-/)).toHaveLength(16);
  });
});
