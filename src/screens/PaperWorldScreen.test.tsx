import React from 'react';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { PAPER_WORLD_SAVE_DEBOUNCE_MS, PaperWorldScreen } from './PaperWorldScreen';
import { PAPER_WORLD_STORAGE_KEY, serializePaperWorldScene } from '../utils/paperWorldPersistence';
import { playFlipSound } from '../utils/sounds';

const mockGoBack = jest.fn();
const mockDispatch = jest.fn();
const mockAddListener = jest.fn(() => jest.fn());
let mockSoundEnabled = false;

jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({
    goBack: mockGoBack,
    dispatch: mockDispatch,
    addListener: mockAddListener,
  }),
}));

jest.mock('../context/SettingsContext', () => ({
  useSettings: () => ({
    settings: {
      soundEnabled: mockSoundEnabled,
      soundVolume: 0.5,
      movement: 'gentle',
      colorMode: 'light',
      pressureFreeMode: true,
      language: 'en-AU',
      gameSettings: {
        'paper-world': {},
      },
    },
    updateSettings: jest.fn(),
    updateGameSettings: jest.fn(),
  }),
}));

const flushMicrotasks = async () => {
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
};

describe('PaperWorldScreen', () => {
  beforeEach(() => {
    jest.useRealTimers();
    jest.clearAllMocks();
    mockSoundEnabled = false;
    (AsyncStorage.getItem as jest.Mock).mockResolvedValue(null);
    (AsyncStorage.setItem as jest.Mock).mockResolvedValue(undefined);
    (AsyncStorage.removeItem as jest.Mock).mockResolvedValue(undefined);
  });

  it('opens with the starter meadow scene and supports adding, editing, and undoing', async () => {
    const screen = render(<PaperWorldScreen />);

    await waitFor(() => {
      expect(screen.getByTestId('paper-world-screen')).toBeTruthy();
    });

    expect(screen.getByTestId('paper-world-board')).toBeTruthy();
    expect(screen.getByTestId('paper-world-backdrop-meadow')).toBeTruthy();
    expect(screen.getAllByTestId(/^paper-world-sticker-/)).toHaveLength(6);

    // Switch sticker category and tap a sticker in the tray to place it
    fireEvent.press(screen.getByTestId('paper-world-category-places'));
    fireEvent.press(screen.getByTestId('paper-world-tray-train'));
    expect(screen.getAllByTestId(/^paper-world-sticker-/)).toHaveLength(7);
    expect(screen.getByTestId('paper-world-selected-controls')).toBeTruthy();

    // Resize and flip the newly placed sticker
    fireEvent.press(screen.getByTestId('paper-world-size-large'));
    expect(screen.getByTestId('paper-world-size-large').props.accessibilityState.checked).toBe(
      true,
    );

    fireEvent.press(screen.getByTestId('paper-world-flip'));
    expect(screen.getByTestId('paper-world-flip').props.accessibilityState.checked).toBe(true);

    // Tap on the canvas surface to move the selected sticker
    fireEvent.press(screen.getByTestId('paper-world-canvas-surface'), {
      nativeEvent: { locationX: 200, locationY: 140 },
    });

    // Remove the selected sticker and then undo to bring it back
    fireEvent.press(screen.getByTestId('paper-world-remove'));
    expect(screen.getAllByTestId(/^paper-world-sticker-/)).toHaveLength(6);
    expect(screen.queryByTestId('paper-world-selected-controls')).toBeNull();

    fireEvent.press(screen.getByTestId('paper-world-undo'));
    expect(screen.getAllByTestId(/^paper-world-sticker-/)).toHaveLength(7);
  });

  it('restores a previously saved scene from AsyncStorage', async () => {
    const saved = serializePaperWorldScene({
      backdrop: 'night',
      stickers: [
        { id: 'saved-owl', picture: 'owl', x: 0.4, y: 0.5, size: 'large', flipped: true },
        { id: 'saved-moon', picture: 'moon', x: 0.78, y: 0.2, size: 'medium', flipped: false },
      ],
    });
    (AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce(saved);

    const screen = render(<PaperWorldScreen />);

    await waitFor(() => {
      expect(screen.getByTestId('paper-world-backdrop-night')).toBeTruthy();
    });

    expect(screen.getAllByTestId(/^paper-world-sticker-/)).toHaveLength(2);
    expect(screen.getByTestId('paper-world-sticker-saved-owl')).toBeTruthy();
  });

  it('cycles backdrops, picks from More, resets starter scene, and confirms clear', async () => {
    const screen = render(<PaperWorldScreen />);

    await waitFor(() => {
      expect(screen.getByTestId('paper-world-screen')).toBeTruthy();
    });

    fireEvent.press(screen.getByTestId('paper-world-backdrop-cycle'));
    expect(screen.getByTestId('paper-world-backdrop-pond')).toBeTruthy();

    fireEvent.press(screen.getByTestId('game-more'));
    fireEvent.press(screen.getByTestId('paper-world-more-backdrop-room'));
    expect(screen.getByTestId('paper-world-backdrop-room')).toBeTruthy();

    fireEvent.press(screen.getByTestId('game-more'));
    fireEvent.press(screen.getByTestId('paper-world-clear'));
    fireEvent.press(screen.getByTestId('paper-world-clear-accept'));
    expect(screen.queryAllByTestId(/^paper-world-sticker-/)).toHaveLength(0);

    fireEvent.press(screen.getByTestId('game-more'));
    fireEvent.press(screen.getByTestId('paper-world-reset-starter'));
    expect(screen.getByTestId('paper-world-backdrop-meadow')).toBeTruthy();
    expect(screen.getAllByTestId(/^paper-world-sticker-/)).toHaveLength(6);
  });

  it('shows quiet Saving/Saved status, flushes on exit, and handles save errors', async () => {
    mockSoundEnabled = true;

    const screen = render(<PaperWorldScreen />);

    await waitFor(() => {
      expect(screen.getByTestId('paper-world-screen')).toBeTruthy();
    });

    jest.useFakeTimers();
    try {
      fireEvent.press(screen.getByTestId('paper-world-tray-bunny'));
      expect(playFlipSound).toHaveBeenCalled();
      expect(screen.getByTestId('paper-world-save-status').props.children).toBe('Saving…');
      expect(AsyncStorage.setItem).not.toHaveBeenCalled();

      await act(async () => {
        jest.advanceTimersByTime(PAPER_WORLD_SAVE_DEBOUNCE_MS);
        await flushMicrotasks();
      });

      expect(AsyncStorage.setItem).toHaveBeenCalledWith(
        PAPER_WORLD_STORAGE_KEY,
        expect.any(String),
      );
      expect(screen.getByTestId('paper-world-save-status').props.children).toBe('Saved');

      // Trigger a save failure and confirm scene stays intact with quiet error notice
      const warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
      (AsyncStorage.setItem as jest.Mock).mockRejectedValueOnce(new Error('disk full'));

      fireEvent.press(screen.getByTestId('paper-world-backdrop-cycle'));
      await act(async () => {
        jest.advanceTimersByTime(PAPER_WORLD_SAVE_DEBOUNCE_MS);
        await flushMicrotasks();
      });

      expect(screen.getByTestId('paper-world-save-status').props.children).toBe(
        'Your scene is still here, but could not be saved.',
      );
      expect(screen.getAllByTestId(/^paper-world-sticker-/)).toHaveLength(7);
      warnSpy.mockRestore();

      // Pending save flushes before navigating back home
      (AsyncStorage.setItem as jest.Mock).mockResolvedValueOnce(undefined);
      fireEvent.press(screen.getByTestId('paper-world-tray-owl'));
      await act(async () => {
        fireEvent.press(screen.getByTestId('game-home'));
        await flushMicrotasks();
      });

      expect(mockGoBack).toHaveBeenCalledTimes(1);
      expect(AsyncStorage.setItem).toHaveBeenCalledTimes(3);
      expect((AsyncStorage.setItem as jest.Mock).mock.invocationCallOrder[2]).toBeLessThan(
        mockGoBack.mock.invocationCallOrder[0],
      );
    } finally {
      jest.useRealTimers();
    }
  });
});
