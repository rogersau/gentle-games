import React from 'react';
import { fireEvent, render } from '@testing-library/react-native';
import { ZenSandScreen } from './ZenSandScreen';

const mockGoBack = jest.fn();
const mockUpdateGameSettings = jest.fn();
const mockUpdateSettings = jest.fn();

jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ goBack: mockGoBack }),
}));

jest.mock('../context/SettingsContext', () => ({
  useSettings: () => ({
    settings: {
      soundEnabled: false,
      soundVolume: 0.5,
      movement: 'gentle',
      colorMode: 'light',
      pressureFreeMode: true,
      gameSettings: {
        'zen-sand': { rakeSize: 'medium' },
      },
    },
    updateSettings: mockUpdateSettings,
    updateGameSettings: mockUpdateGameSettings,
  }),
}));

describe('ZenSandScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('renders the starter sand garden with stones and lets the player switch rake widths and patterns', () => {
    const screen = render(<ZenSandScreen />);

    expect(screen.getByTestId('zen-sand-screen')).toBeTruthy();
    expect(screen.getByTestId('zen-sand-board')).toBeTruthy();
    expect(screen.getAllByTestId(/^zen-stone-/)).toHaveLength(2);

    fireEvent.press(screen.getByTestId('zen-sand-rake-wide'));
    expect(mockUpdateGameSettings).toHaveBeenCalledWith('zen-sand', { rakeSize: 'wide' });

    fireEvent.press(screen.getByTestId('zen-sand-pattern-ripples'));
    expect(screen.getByTestId('zen-sand-undo')).toBeEnabled();

    fireEvent.press(screen.getByTestId('zen-sand-smooth'));
    expect(screen.getByTestId('zen-sand-smooth')).toBeDisabled();
    // Smoothing sand preserves placed river stones
    expect(screen.getAllByTestId(/^zen-stone-/)).toHaveLength(2);
  });

  it('switches to Pebble mode, adds stones via accessible button, and supports undo', () => {
    const screen = render(<ZenSandScreen />);

    fireEvent.press(screen.getByTestId('zen-sand-mode-pebble'));
    expect(screen.getByTestId('zen-sand-pebble-toolbar')).toBeTruthy();

    fireEvent.press(screen.getByTestId('zen-sand-stone-sea'));
    fireEvent.press(screen.getByTestId('zen-sand-add-stone'));
    expect(screen.getAllByTestId(/^zen-stone-/)).toHaveLength(3);

    fireEvent.press(screen.getByTestId('zen-sand-undo'));
    expect(screen.getAllByTestId(/^zen-stone-/)).toHaveLength(2);
  });

  it('asks for confirmation before clearing the entire tray in More', () => {
    const screen = render(<ZenSandScreen />);

    fireEvent.press(screen.getByTestId('game-more'));
    fireEvent.press(screen.getByTestId('zen-sand-clear'));
    fireEvent.press(screen.getByTestId('zen-sand-clear-accept'));

    expect(screen.queryAllByTestId(/^zen-stone-/)).toHaveLength(0);
    expect(screen.getByTestId('zen-sand-smooth')).toBeDisabled();
  });
});
