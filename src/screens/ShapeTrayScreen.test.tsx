import React from 'react';
import { act, fireEvent, render } from '@testing-library/react-native';
import { ShapeTrayScreen } from './ShapeTrayScreen';
import { playDominoClack } from '../utils/dominoTrail/sound';
import { playCompleteSound } from '../utils/sounds';
import type { ShapeTrayLevel } from '../games/settings';

const mockGoBack = jest.fn();
const mockUpdateGameSettings = jest.fn();
const mockUpdateSettings = jest.fn();

let mockSettings = {
  soundEnabled: false,
  soundVolume: 0.5,
  movement: 'gentle' as 'still' | 'gentle' | 'lively',
  colorMode: 'light' as const,
  pressureFreeMode: true,
  autoAdvance: false,
  showMochiInGames: false,
  language: 'en-AU' as const,
  gameSettings: {
    'shape-tray': { level: 'simple' as ShapeTrayLevel },
  },
};

jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ goBack: mockGoBack }),
}));

jest.mock('../context/SettingsContext', () => ({
  useSettings: () => ({
    settings: mockSettings,
    updateSettings: mockUpdateSettings,
    updateGameSettings: mockUpdateGameSettings,
  }),
}));

jest.mock('../utils/dominoTrail/sound', () => ({
  playDominoClack: jest.fn(),
}));

describe('ShapeTrayScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockSettings = {
      soundEnabled: false,
      soundVolume: 0.5,
      movement: 'gentle',
      colorMode: 'light',
      pressureFreeMode: true,
      autoAdvance: false,
      showMochiInGames: false,
      language: 'en-AU',
      gameSettings: {
        'shape-tray': { level: 'simple' },
      },
    };
  });

  it('renders Simple puzzle tray and supports piece-first and slot-first placement', () => {
    const screen = render(<ShapeTrayScreen />);

    expect(screen.getByTestId('shape-tray-screen')).toBeTruthy();
    expect(screen.getByTestId('shape-tray-board')).toBeTruthy();
    expect(screen.getByTestId('shape-tray-puzzle-title')).toHaveTextContent('Sailboat');
    expect(screen.getByTestId('shape-tray-puzzle-title')).not.toHaveTextContent('1 of 4');

    // Piece-first tap placement: select hull piece, then tap hull slot
    fireEvent.press(screen.getByTestId('shape-tray-piece-sailboat-hull'));
    fireEvent.press(screen.getByTestId('shape-tray-slot-hull'));
    expect(screen.queryByTestId('shape-tray-piece-sailboat-hull')).toBeNull();
    expect(screen.getByTestId('shape-tray-placed-hull')).toBeTruthy();

    // Slot-first tap placement: tap sun slot, then tap sun piece
    fireEvent.press(screen.getByTestId('shape-tray-slot-sun'));
    fireEvent.press(screen.getByTestId('shape-tray-piece-sailboat-sun'));
    expect(screen.queryByTestId('shape-tray-piece-sailboat-sun')).toBeNull();
    expect(screen.getByTestId('shape-tray-placed-sun')).toBeTruthy();

    // Sound is off, so no wooden clack plays
    expect(playDominoClack).not.toHaveBeenCalled();
  });

  it('gives neutral feedback on wrong tries and hints after two tries or Hint button', () => {
    const screen = render(<ShapeTrayScreen />);

    // Select hull piece and tap wrong slots twice
    fireEvent.press(screen.getByTestId('shape-tray-piece-sailboat-hull'));
    fireEvent.press(screen.getByTestId('shape-tray-slot-sun'));
    expect(screen.getByTestId('shape-tray-feedback')).toHaveTextContent('Try another space.');

    fireEvent.press(screen.getByTestId('shape-tray-slot-mast'));
    expect(screen.getByTestId('shape-tray-feedback')).toHaveTextContent(
      'Look at the outlined space for the Trapezoid.',
    );

    // Pressing the hinted slot snaps the piece cleanly in
    fireEvent.press(screen.getByTestId('shape-tray-slot-hull'));
    expect(screen.getByTestId('shape-tray-placed-hull')).toBeTruthy();

    // Explicit Hint button highlights a remaining piece and slot
    fireEvent.press(screen.getByTestId('shape-tray-hint'));
    expect(screen.getByTestId('shape-tray-feedback')).toHaveTextContent(
      /Look at the outlined space/,
    );
  });

  it('completes a puzzle, plays gated sound, shows GameCompletion, and switches levels', () => {
    mockSettings.soundEnabled = true;
    mockSettings.soundVolume = 0.6;
    mockSettings.pressureFreeMode = false;

    const screen = render(<ShapeTrayScreen />);
    expect(screen.getByTestId('shape-tray-puzzle-title')).toHaveTextContent('Sailboat · 1 of 4');

    for (const slotId of ['hull', 'mast', 'sail', 'sun']) {
      fireEvent.press(screen.getByTestId(`shape-tray-piece-sailboat-${slotId}`));
      fireEvent.press(screen.getByTestId(`shape-tray-slot-${slotId}`));
    }

    expect(playDominoClack).toHaveBeenCalledTimes(3);
    expect(playCompleteSound).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('shape-tray-completion')).toBeTruthy();

    // Advance to next puzzle via Next puzzle pill
    fireEvent.press(screen.getByTestId('shape-tray-next-puzzle'));
    expect(screen.getByTestId('shape-tray-puzzle-title')).toHaveTextContent(
      'Cosy cottage · 2 of 4',
    );

    // Switch to Storybook level in More
    fireEvent.press(screen.getByTestId('game-more'));
    fireEvent.press(screen.getByTestId('shape-tray-level-storybook'));
    expect(mockUpdateGameSettings).toHaveBeenCalledWith('shape-tray', { level: 'storybook' });
    expect(screen.getByTestId('shape-tray-puzzle-title')).toHaveTextContent(
      'Woodland fox · 1 of 4',
    );
  });

  it('respects autoAdvance when enabled on puzzle completion', () => {
    jest.useFakeTimers();
    mockSettings.autoAdvance = true;

    try {
      const screen = render(<ShapeTrayScreen />);

      for (const slotId of ['hull', 'mast', 'sail', 'sun']) {
        fireEvent.press(screen.getByTestId(`shape-tray-piece-sailboat-${slotId}`));
        fireEvent.press(screen.getByTestId(`shape-tray-slot-${slotId}`));
      }

      expect(screen.getByTestId('shape-tray-completion-banner')).toBeTruthy();

      act(() => {
        jest.advanceTimersByTime(1900);
      });

      expect(screen.getByTestId('shape-tray-puzzle-title')).toHaveTextContent('Cosy cottage');
    } finally {
      jest.useRealTimers();
    }
  });

  it('supports Free build mode with add, nudge, rotate, recolor, remove, undo, and clear', () => {
    const screen = render(<ShapeTrayScreen />);

    fireEvent.press(screen.getByTestId('shape-tray-mode-freebuild'));
    expect(screen.getByTestId('shape-tray-freebuild-toolbar')).toBeTruthy();
    expect(screen.getAllByTestId(/^shape-tray-free-piece-/)).toHaveLength(3);

    // Add a semicircle block in sea tint
    fireEvent.press(screen.getByTestId('shape-tray-tint-sea'));
    fireEvent.press(screen.getByTestId('shape-tray-add-semicircle'));
    expect(screen.getAllByTestId(/^shape-tray-free-piece-/)).toHaveLength(4);
    expect(screen.getByTestId('shape-tray-selected-controls')).toBeTruthy();

    // Nudge and rotate the newly added selected block
    fireEvent.press(screen.getByTestId('shape-tray-nudge-right'));
    fireEvent.press(screen.getByTestId('shape-tray-rotate'));
    expect(screen.getByTestId('shape-tray-undo')).toBeEnabled();

    // Lift off selected block, then undo to bring it back
    fireEvent.press(screen.getByTestId('shape-tray-remove'));
    expect(screen.getAllByTestId(/^shape-tray-free-piece-/)).toHaveLength(3);

    fireEvent.press(screen.getByTestId('shape-tray-undo'));
    expect(screen.getAllByTestId(/^shape-tray-free-piece-/)).toHaveLength(4);

    // Clear tray with confirmation in More
    fireEvent.press(screen.getByTestId('game-more'));
    fireEvent.press(screen.getByTestId('shape-tray-clear'));
    fireEvent.press(screen.getByTestId('shape-tray-clear-accept'));
    expect(screen.queryAllByTestId(/^shape-tray-free-piece-/)).toHaveLength(0);
  });
});
