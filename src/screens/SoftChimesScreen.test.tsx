import React from 'react';
import { act, fireEvent, render } from '@testing-library/react-native';
import { SoftChimesScreen } from './SoftChimesScreen';
import { playChimeNote } from '../utils/softChimesAudio';

const mockGoBack = jest.fn();
const mockUpdateSettings = jest.fn();
const mockUpdateGameSettings = jest.fn();
let mockSoundEnabled = false;

jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ goBack: mockGoBack }),
  useFocusEffect: () => {},
}));

jest.mock('../utils/softChimesAudio', () => ({
  playChimeNote: jest.fn(),
  unloadChimeSounds: jest.fn(),
}));

jest.mock('../context/SettingsContext', () => ({
  useSettings: () => ({
    settings: {
      soundEnabled: mockSoundEnabled,
      soundVolume: 0.5,
      movement: 'gentle',
      colorMode: 'light',
      pressureFreeMode: true,
      gameSettings: {
        'soft-chimes': { voice: 'bamboo', scale: 'morning' },
      },
    },
    updateSettings: mockUpdateSettings,
    updateGameSettings: mockUpdateGameSettings,
  }),
}));

describe('SoftChimesScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockSoundEnabled = false;
  });

  it('shows a calm sound-off banner by default and lets the child turn sound on in one tap', () => {
    const screen = render(<SoftChimesScreen />);

    expect(screen.getByTestId('soft-chimes-muted-banner')).toBeTruthy();
    fireEvent.press(screen.getByTestId('soft-chimes-enable-sound'));
    expect(mockUpdateSettings).toHaveBeenCalledWith({ soundEnabled: true });

    // Tapping a chime still updates the visual note readout even while muted
    fireEvent.press(screen.getByTestId('soft-chime-bar-0'));
    expect(screen.getByTestId('soft-chimes-note-readout')).toHaveTextContent('Note C');
  });

  it('hides the muted banner when sound is on, plays notes, switches voices and scales, and runs a gentle breeze', () => {
    jest.useFakeTimers();
    try {
      mockSoundEnabled = true;
      const screen = render(<SoftChimesScreen />);

      expect(screen.queryByTestId('soft-chimes-muted-banner')).toBeNull();
      expect(screen.getAllByTestId(/^soft-chime-bar-/)).toHaveLength(6);

      fireEvent.press(screen.getByTestId('soft-chimes-voice-bell'));
      expect(mockUpdateGameSettings).toHaveBeenCalledWith('soft-chimes', { voice: 'bell' });

      fireEvent.press(screen.getByTestId('soft-chime-bar-3'));
      expect(playChimeNote).toHaveBeenCalledWith(
        3,
        392,
        'bell',
        expect.objectContaining({ soundEnabled: true }),
      );

      fireEvent.press(screen.getByTestId('game-more'));
      fireEvent.press(screen.getByTestId('soft-chimes-scale-evening'));
      expect(mockUpdateGameSettings).toHaveBeenCalledWith('soft-chimes', { scale: 'evening' });

      jest.mocked(playChimeNote).mockClear();
      fireEvent.press(screen.getByTestId('soft-chimes-breeze'));
      act(() => {
        jest.advanceTimersByTime(700);
      });
      expect(playChimeNote).toHaveBeenCalled();

      fireEvent.press(screen.getByTestId('soft-chimes-breeze'));
    } finally {
      jest.useRealTimers();
    }
  });
});
