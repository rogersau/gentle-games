import React from 'react';
import { Platform, StyleSheet } from 'react-native';
import { act, fireEvent, render } from '@testing-library/react-native';
import { QuietShadowsScreen } from './QuietShadowsScreen';
import { OAT_COLORS } from '../types';
import { playCompleteSound, playMatchSound } from '../utils/sounds';

const mockGoBack = jest.fn();
const mockUpdateGameSettings = jest.fn();

let mockSettings = {
  soundEnabled: true,
  soundVolume: 0.6,
  movement: 'still' as 'still' | 'gentle' | 'lively',
  colorMode: 'light' as 'light' | 'dark' | 'seaglass' | 'stone',
  pressureFreeMode: true,
  autoAdvance: false,
  showMochiInGames: false,
  language: 'en-AU' as const,
  gameSettings: {
    'quiet-shadows': { shelfSize: 3 as 3 | 4 },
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

const getSlotIds = (screen: ReturnType<typeof render>): string[] =>
  screen
    .getAllByTestId(/^quiet-shadows-slot-/)
    .map((node) => String(node.props.testID).replace('quiet-shadows-slot-', ''));

describe('QuietShadowsScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockSettings = {
      soundEnabled: true,
      soundVolume: 0.6,
      movement: 'still',
      colorMode: 'light',
      pressureFreeMode: true,
      autoAdvance: false,
      showMochiInGames: false,
      language: 'en-AU',
      gameSettings: {
        'quiet-shadows': { shelfSize: 3 },
      },
    };
  });

  it('renders 3 shadow slots and 3 cards with native silhouette tinting', () => {
    const screen = render(<QuietShadowsScreen />);

    const slotIds = getSlotIds(screen);
    expect(slotIds).toHaveLength(3);
    expect(screen.getAllByTestId(/^quiet-shadows-card-/)).toHaveLength(3);
    expect(screen.queryByTestId('quiet-shadows-stats')).toBeNull();

    const firstSilhouette = screen.getByTestId(`quiet-shadows-silhouette-${slotIds[0]}`, {
      includeHiddenElements: true,
    });
    expect(firstSilhouette.props.tintColor).toBe(OAT_COLORS.outline);
    expect(StyleSheet.flatten(firstSilhouette.props.style)).toMatchObject({ opacity: 0.62 });

    fireEvent.press(screen.getByTestId('game-home'));
    expect(mockGoBack).toHaveBeenCalledTimes(1);
  });

  it('renders a matte web CSS filter silhouette without tintColor on web', () => {
    const originalOS = Platform.OS;
    Object.defineProperty(Platform, 'OS', { value: 'web', configurable: true });
    try {
      const screen = render(<QuietShadowsScreen />);
      const [firstId] = getSlotIds(screen);
      const silhouette = screen.getByTestId(`quiet-shadows-silhouette-${firstId}`, {
        includeHiddenElements: true,
      });
      expect(silhouette.props.tintColor).toBeUndefined();
      expect(StyleSheet.flatten(silhouette.props.style)).toMatchObject({
        filter: expect.stringContaining('brightness(0)'),
      });
    } finally {
      Object.defineProperty(Platform, 'OS', { value: originalOS, configurable: true });
    }
  });

  it('matches in both tap orders and shows GameCompletion when autoAdvance is off', () => {
    const screen = render(<QuietShadowsScreen />);
    const [firstId, secondId, thirdId] = getSlotIds(screen);

    // Direction 1: card then shadow
    fireEvent.press(screen.getByTestId(`quiet-shadows-card-${firstId}`));
    fireEvent.press(screen.getByTestId(`quiet-shadows-slot-${firstId}`));
    expect(screen.getByTestId(`quiet-shadows-revealed-${firstId}`)).toBeTruthy();
    expect(
      screen.getByTestId(`quiet-shadows-check-${firstId}`, { includeHiddenElements: true }),
    ).toBeTruthy();
    expect(playMatchSound).toHaveBeenCalledTimes(1);
    expect(playCompleteSound).not.toHaveBeenCalled();

    // Direction 2: shadow then card
    fireEvent.press(screen.getByTestId(`quiet-shadows-slot-${secondId}`));
    fireEvent.press(screen.getByTestId(`quiet-shadows-card-${secondId}`));
    expect(screen.getByTestId(`quiet-shadows-revealed-${secondId}`)).toBeTruthy();
    expect(playMatchSound).toHaveBeenCalledTimes(2);

    // Final match completes the shelf
    fireEvent.press(screen.getByTestId(`quiet-shadows-card-${thirdId}`));
    fireEvent.press(screen.getByTestId(`quiet-shadows-slot-${thirdId}`));
    expect(screen.getByTestId(`quiet-shadows-revealed-${thirdId}`)).toBeTruthy();
    expect(playCompleteSound).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('quiet-shadows-completion')).toBeTruthy();

    // Play again deals a fresh shelf
    fireEvent.press(screen.getByTestId('game-play-again'));
    expect(screen.queryByTestId('quiet-shadows-completion')).toBeNull();
    expect(getSlotIds(screen)).toHaveLength(3);
  });

  it('gently dims on mismatch, guides with hints and modelling, and never uses red', () => {
    jest.useFakeTimers();
    try {
      const screen = render(<QuietShadowsScreen />);
      const [firstId, secondId] = getSlotIds(screen);

      // Select first card, tap wrong shadow
      fireEvent.press(screen.getByTestId(`quiet-shadows-card-${firstId}`));
      fireEvent.press(screen.getByTestId(`quiet-shadows-slot-${secondId}`));

      expect(screen.getByTestId('quiet-shadows-feedback')).toHaveTextContent(
        'Not quite that one. Try another.',
      );
      expect(screen.getByTestId('quiet-shadows-retry-cue')).toBeTruthy();
      expect(
        StyleSheet.flatten(screen.getByTestId(`quiet-shadows-card-${firstId}`).props.style),
      ).toMatchObject({ opacity: 0.55 });
      // Matching shadow slot is hinted in calm sea fill
      expect(
        StyleSheet.flatten(screen.getByTestId(`quiet-shadows-slot-${firstId}`).props.style),
      ).toMatchObject({ backgroundColor: OAT_COLORS.sea });

      // Dim clears smoothly
      act(() => {
        jest.advanceTimersByTime(700);
      });
      expect(
        StyleSheet.flatten(screen.getByTestId(`quiet-shadows-card-${firstId}`).props.style).opacity,
      ).toBeUndefined();

      // Second mismatch escalates to modelled guidance with tap cue
      fireEvent.press(screen.getByTestId(`quiet-shadows-slot-${secondId}`));
      expect(
        screen.getByTestId(`quiet-shadows-model-cue-${firstId}`, { includeHiddenElements: true }),
      ).toBeTruthy();
    } finally {
      jest.useRealTimers();
    }
  });

  it('supports hints, 4-shadow shelves, pressure metrics, and autoAdvance', () => {
    jest.useFakeTimers();
    try {
      mockSettings.autoAdvance = true;
      mockSettings.pressureFreeMode = false;
      const screen = render(<QuietShadowsScreen />);

      expect(screen.getByTestId('quiet-shadows-stats')).toHaveTextContent('Completed shelves: 0');

      const [firstId] = getSlotIds(screen);
      fireEvent.press(screen.getByTestId('quiet-shadows-hint'));
      expect(
        StyleSheet.flatten(screen.getByTestId(`quiet-shadows-slot-${firstId}`).props.style),
      ).toMatchObject({ backgroundColor: OAT_COLORS.sea });

      // Complete all 3 to verify auto-advance and counter update
      for (const id of getSlotIds(screen)) {
        fireEvent.press(screen.getByTestId(`quiet-shadows-card-${id}`));
        fireEvent.press(screen.getByTestId(`quiet-shadows-slot-${id}`));
      }
      expect(screen.getByTestId('quiet-shadows-next-shelf')).toBeTruthy();
      expect(screen.getByTestId('quiet-shadows-stats')).toHaveTextContent('Completed shelves: 1');

      const previousIds = getSlotIds(screen);
      act(() => {
        jest.advanceTimersByTime(1700);
      });
      expect(screen.queryByTestId('quiet-shadows-next-shelf')).toBeNull();
      expect(getSlotIds(screen)).not.toEqual(previousIds);

      // Switch to 4 shadows in More menu
      fireEvent.press(screen.getByTestId('game-more'));
      fireEvent.press(screen.getByTestId('quiet-shadows-shelf-size-4'));
      expect(mockUpdateGameSettings).toHaveBeenCalledWith('quiet-shadows', { shelfSize: 4 });

      mockSettings = {
        ...mockSettings,
        gameSettings: { 'quiet-shadows': { shelfSize: 4 } },
      };
      screen.rerender(<QuietShadowsScreen />);
      expect(getSlotIds(screen)).toHaveLength(4);
    } finally {
      jest.useRealTimers();
    }
  });
});
