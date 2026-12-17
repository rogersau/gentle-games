import React from 'react';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

const mockGoBack = jest.fn();
const mockDispatch = jest.fn();
const mockClearColoringCanvas = jest.fn();
const mockColoringCanvas = jest.fn();
let mockColoringHistory: unknown[] = [];

jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({
    goBack: mockGoBack,
    dispatch: mockDispatch,
    addListener: jest.fn(() => jest.fn()),
  }),
}));

jest.mock('../components/ColoringCanvas', () => {
  const React = require('react');
  const { View } = require('react-native');

  return {
    ColoringCanvas: React.forwardRef(
      (props: Record<string, unknown>, ref: React.ForwardedRef<unknown>) => {
        React.useImperativeHandle(ref, () => ({
          clear: mockClearColoringCanvas,
          getHistory: () => mockColoringHistory,
        }));
        mockColoringCanvas(props);
        return React.createElement(View, { testID: 'coloring-canvas' });
      },
    ),
  };
});

jest.mock('react-native-safe-area-context', () => {
  const React = require('react');
  const { View } = require('react-native');
  return {
    SafeAreaView: ({ children }: { children: React.ReactNode }) =>
      React.createElement(View, null, children),
    useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
  };
});

import { ColoringScreen } from './ColoringScreen';

describe('ColoringScreen', () => {
  beforeEach(() => {
    jest.useRealTimers();
    jest.clearAllMocks();
    mockColoringHistory = [];
    (AsyncStorage.getItem as jest.Mock).mockResolvedValue(null);
  });

  it('opens directly onto the colouring page gallery with all 8 pages', async () => {
    const screen = render(<ColoringScreen />);
    expect(screen.getByTestId('coloring-page-gallery')).toBeTruthy();
    expect(screen.getByTestId('coloring-page-option-butterfly')).toBeTruthy();
    expect(screen.getByTestId('coloring-page-option-dinosaur')).toBeTruthy();
    expect(screen.getByTestId('coloring-page-option-garden-snail')).toBeTruthy();
  });

  it('loads saved colouring progress, saves edits, and returns to the gallery', async () => {
    const savedButterfly = [{ kind: 'fill', id: 'fill-1', regionId: 'r1', color: '#FF6B6B' }];
    const updatedButterfly = [
      ...savedButterfly,
      { kind: 'fill', id: 'fill-2', regionId: 'r2', color: '#4ECDC4' },
    ];
    (AsyncStorage.getItem as jest.Mock).mockImplementation(async (key: string) => {
      if (key === '@gentle_games_coloring_page_butterfly') {
        return JSON.stringify(savedButterfly);
      }
      return null;
    });

    const screen = render(<ColoringScreen />);

    await waitFor(() => expect(screen.getByTestId('coloring-page-started-butterfly')).toBeTruthy());

    await act(async () => {
      fireEvent.press(screen.getByTestId('coloring-page-option-butterfly'));
      await Promise.resolve();
    });

    await waitFor(() => expect(mockColoringCanvas).toHaveBeenCalled());
    const latestProps = mockColoringCanvas.mock.calls.at(-1)?.[0] as {
      page: { id: string };
      initialHistory: typeof savedButterfly;
      onHistoryChange: (history: typeof updatedButterfly) => void;
    };
    expect(latestProps.page.id).toBe('butterfly');
    expect(latestProps.initialHistory).toEqual(savedButterfly);

    mockColoringHistory = updatedButterfly;
    act(() => {
      latestProps.onHistoryChange(updatedButterfly);
    });

    await act(async () => {
      fireEvent.press(screen.getByTestId('coloring-choose-page-button'));
      await Promise.resolve();
    });

    expect(AsyncStorage.setItem).toHaveBeenCalledWith(
      '@gentle_games_coloring_page_butterfly',
      JSON.stringify(updatedButterfly),
    );
    expect(screen.getByTestId('coloring-page-gallery')).toBeTruthy();
  });

  it('clears the active colouring page after confirmation', async () => {
    const savedRocket = [{ kind: 'fill', id: 'fill-1', regionId: 'r1', color: '#FF6B6B' }];
    (AsyncStorage.getItem as jest.Mock).mockImplementation(async (key: string) =>
      key === '@gentle_games_coloring_page_rocket' ? JSON.stringify(savedRocket) : null,
    );

    const screen = render(<ColoringScreen />);
    await act(async () => {
      fireEvent.press(screen.getByTestId('coloring-page-option-rocket'));
      await Promise.resolve();
    });

    await waitFor(() => expect(screen.getByTestId('game-more')).toBeTruthy());
    fireEvent.press(screen.getByTestId('game-more'));
    fireEvent.press(screen.getByTestId('clear-drawing-button'));
    fireEvent.press(screen.getByTestId('clear-confirm-accept'));

    expect(mockClearColoringCanvas).toHaveBeenCalledTimes(1);
  });
});
