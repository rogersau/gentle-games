import React from 'react';
import { PanResponder } from 'react-native';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Svg, { Pattern } from 'react-native-svg';
import { DominoTrailScreen } from './DominoTrailScreen';
import { DOMINO_HEIGHT } from '../utils/dominoTrail/path';
import { serializeDominoStrokes } from '../utils/dominoTrail/persistence';
import { createBoardViewport, projectPoint3D } from '../utils/dominoTrail/projection';
import { playFlipSound } from '../utils/sounds';

const mockGoBack = jest.fn();
const mockDispatch = jest.fn();
const mockAddListener = jest.fn(() => jest.fn());

let mockSoundEnabled = false;
let mockColorMode: 'light' | 'dark' = 'light';
let mockReducedMotion = false;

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
      movement: mockReducedMotion ? 'still' : 'gentle',
      soundEnabled: mockSoundEnabled,
      soundVolume: 0.5,
      colorMode: mockColorMode,
      language: 'en-AU',
      hiddenGames: [],
      parentTimerMinutes: 0,
      enableUnfinishedGames: false,
      telemetryEnabled: false,
      showMochiInGames: false,
    },
  }),
}));

jest.mock('../utils/theme', () => {
  const { DARK_PASTEL_COLORS, PASTEL_COLORS } = require('../types');
  return {
    useReducedMotion: () => mockReducedMotion,
    useThemeColors: () => ({
      colors: mockColorMode === 'dark' ? DARK_PASTEL_COLORS : PASTEL_COLORS,
      resolvedMode: mockColorMode,
      colorMode: mockColorMode,
    }),
  };
});

describe('DominoTrailScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockSoundEnabled = false;
    mockColorMode = 'light';
    mockReducedMotion = false;
    jest.mocked(AsyncStorage.getItem).mockResolvedValue(null);
  });

  it('loads a cheerful starter track on first visit with build controls visible', async () => {
    const screen = render(<DominoTrailScreen />);

    await waitFor(() => {
      expect(screen.getByTestId('domino-trail-board')).toBeTruthy();
    });

    expect(screen.getByTestId('domino-build-toolbar')).toBeTruthy();
    expect(screen.getByTestId('domino-stamps-row')).toBeTruthy();
    expect(screen.getAllByTestId(/^domino-tile-/).length).toBeGreaterThan(8);
    expect(screen.queryByText(/Draw a trail or pick a shape/i)).toBeNull();
    expect(screen.queryByText('games.dominoTrail.buildPrompt')).toBeNull();
  });

  it('restores saved dominoes from AsyncStorage when available', async () => {
    const saved = [
      [
        { x: -0.5, z: 0, yaw: 1.57, color: 1 },
        { x: 0.1, z: 0, yaw: 1.57, color: 2 },
        { x: 0.7, z: 0, yaw: 1.57, color: 3 },
      ],
    ];
    jest.mocked(AsyncStorage.getItem).mockResolvedValueOnce(serializeDominoStrokes(saved));

    const screen = render(<DominoTrailScreen />);

    await waitFor(() => {
      expect(screen.getAllByTestId(/^domino-tile-/)).toHaveLength(3);
    });
  });

  it('supports one-tap preset shapes and whole-stroke Undo', async () => {
    const screen = render(<DominoTrailScreen />);

    await waitFor(() => {
      expect(screen.getByTestId('domino-trail-board')).toBeTruthy();
    });

    const initialCount = screen.getAllByTestId(/^domino-tile-/).length;
    expect(screen.getByTestId('domino-undo-button')).toBeDisabled();

    fireEvent.press(screen.getByTestId('domino-stamp-heart'));
    await waitFor(() => {
      expect(screen.getByTestId('domino-undo-button')).not.toBeDisabled();
    });

    fireEvent.press(screen.getByTestId('domino-undo-button'));
    await waitFor(() => {
      expect(screen.getAllByTestId(/^domino-tile-/)).toHaveLength(initialCount);
    });
  });

  it('switches to Play mode on Push, enables Reset, and toggles Slow speed', async () => {
    const screen = render(<DominoTrailScreen />);

    await waitFor(() => {
      expect(screen.getByTestId('domino-push-button')).toBeTruthy();
    });

    fireEvent.press(screen.getByTestId('domino-push-button'));

    await waitFor(() => {
      expect(screen.queryByTestId('domino-build-toolbar')).toBeNull();
      expect(screen.getByTestId('domino-reset-button')).not.toBeDisabled();
    });

    const slowBtn = screen.getByTestId('domino-slow-button');
    expect(slowBtn.props.accessibilityState.checked).toBe(false);
    fireEvent.press(slowBtn);
    expect(screen.getByTestId('domino-slow-button').props.accessibilityState.checked).toBe(true);

    fireEvent.press(screen.getByTestId('domino-reset-button'));
    await waitFor(() => {
      expect(screen.getByTestId('domino-reset-button')).toBeDisabled();
    });
  });

  it('keeps audio muted when global sound is off and supports dark theme + reduced motion', async () => {
    mockSoundEnabled = false;
    mockColorMode = 'dark';
    mockReducedMotion = true;

    const screen = render(<DominoTrailScreen />);

    await waitFor(() => {
      expect(screen.getByTestId('domino-trail-board')).toBeTruthy();
    });

    fireEvent.press(screen.getByTestId('domino-push-button'));
    expect(playFlipSound).not.toHaveBeenCalled();
  });

  it('confirms before clearing the board via the More sheet', async () => {
    const screen = render(<DominoTrailScreen />);

    await waitFor(() => {
      expect(screen.getAllByTestId(/^domino-tile-/).length).toBeGreaterThan(0);
    });

    fireEvent.press(screen.getByTestId('game-more'));
    fireEvent.press(screen.getByTestId('domino-clear-button'));
    fireEvent.press(screen.getByTestId('domino-clear-accept'));

    await waitFor(() => {
      expect(screen.queryAllByTestId(/^domino-tile-/)).toHaveLength(0);
    });
  });

  it('erases multiple dominoes in a single continuous drag over a persistent touch overlay', async () => {
    const panSpy = jest
      .spyOn(PanResponder, 'create')
      .mockImplementation((handlers: any) => ({ panHandlers: handlers }) as any);

    try {
      const saved = [
        [
          { x: -1.8, z: 0, yaw: 1.57, color: 0 },
          { x: -1.2, z: 0, yaw: 1.57, color: 1 },
          { x: -0.6, z: 0, yaw: 1.57, color: 2 },
          { x: 0.0, z: 0, yaw: 1.57, color: 3 },
          { x: 0.6, z: 0, yaw: 1.57, color: 4 },
          { x: 1.2, z: 0, yaw: 1.57, color: 5 },
          { x: 1.8, z: 0, yaw: 1.57, color: 6 },
        ],
      ];
      jest.mocked(AsyncStorage.getItem).mockResolvedValueOnce(serializeDominoStrokes(saved));

      const screen = render(<DominoTrailScreen />);

      await waitFor(() => {
        expect(screen.getAllByTestId(/^domino-tile-/)).toHaveLength(7);
      });

      const board = screen.getByTestId('domino-trail-board');
      const boardSvg = board.findByType(Svg);
      const touchOverlay = screen.getByTestId('domino-trail-touch-overlay');
      expect(boardSvg.props.pointerEvents).toBe('none');
      expect(typeof touchOverlay.props.onPanResponderGrant).toBe('function');

      const boardStyle = Array.isArray(board.props.style)
        ? Object.assign({}, ...board.props.style.filter(Boolean))
        : board.props.style;
      const vp = createBoardViewport(boardStyle.width, boardStyle.height);

      // Activate eraser tool
      fireEvent.press(screen.getByTestId('domino-eraser-button'));

      // Drag across the upper half of the domino row from left to right
      const startScreen = projectPoint3D({ x: -1.8, y: DOMINO_HEIGHT * 0.85, z: 0 }, vp);
      const midScreen = projectPoint3D({ x: 0.0, y: DOMINO_HEIGHT * 0.85, z: 0 }, vp);
      const endScreen = projectPoint3D({ x: 1.8, y: DOMINO_HEIGHT * 0.85, z: 0 }, vp);

      act(() => {
        touchOverlay.props.onPanResponderGrant({
          nativeEvent: { identifier: 1, locationX: startScreen.x, locationY: startScreen.y },
        });
      });

      // First domino(es) immediately hide while dragging, while later dominoes remain
      const countAfterGrant = screen.queryAllByTestId(/^domino-tile-/).length;
      expect(countAfterGrant).toBeLessThan(7);
      expect(countAfterGrant).toBeGreaterThan(0);

      act(() => {
        touchOverlay.props.onPanResponderMove({
          nativeEvent: { identifier: 1, locationX: midScreen.x, locationY: midScreen.y },
        });
        touchOverlay.props.onPanResponderMove({
          nativeEvent: { identifier: 1, locationX: endScreen.x, locationY: endScreen.y },
        });
      });

      // Live preview hides every domino swept along the drag path
      expect(screen.queryAllByTestId(/^domino-tile-/)).toHaveLength(0);

      act(() => {
        touchOverlay.props.onPanResponderRelease({
          nativeEvent: { identifier: 1, locationX: endScreen.x, locationY: endScreen.y },
        });
      });

      // Committed erase leaves 0 dominoes and can be reverted in a single Undo
      await waitFor(() => {
        expect(screen.queryAllByTestId(/^domino-tile-/)).toHaveLength(0);
      });

      fireEvent.press(screen.getByTestId('domino-undo-button'));
      await waitFor(() => {
        expect(screen.getAllByTestId(/^domino-tile-/)).toHaveLength(7);
      });
    } finally {
      panSpy.mockRestore();
    }
  });

  it('grows the board space instead of stopping when drawing near and past the edge', async () => {
    const panSpy = jest
      .spyOn(PanResponder, 'create')
      .mockImplementation((handlers: any) => ({ panHandlers: handlers }) as any);
    mockReducedMotion = true;

    try {
      jest.mocked(AsyncStorage.getItem).mockResolvedValueOnce(serializeDominoStrokes([]));

      const screen = render(<DominoTrailScreen />);

      await waitFor(() => {
        expect(screen.getByTestId('domino-trail-board')).toBeTruthy();
      });

      const board = screen.getByTestId('domino-trail-board');
      const boardStyle = Array.isArray(board.props.style)
        ? Object.assign({}, ...board.props.style.filter(Boolean))
        : board.props.style;
      const touchOverlay = screen.getByTestId('domino-trail-touch-overlay');
      const initialPatternWidth = Number(screen.UNSAFE_getByType(Pattern).props.width);
      const midY = boardStyle.height * 0.53;

      // Drag from the centre right up to the right border — the pattern must keep placing
      // tiles and expand the tabletop space so fresh room opens ahead of the finger.
      act(() => {
        touchOverlay.props.onPanResponderGrant({
          nativeEvent: { identifier: 1, locationX: boardStyle.width * 0.5, locationY: midY },
        });
        touchOverlay.props.onPanResponderMove({
          nativeEvent: { identifier: 1, locationX: boardStyle.width * 0.78, locationY: midY },
        });
        touchOverlay.props.onPanResponderMove({
          nativeEvent: { identifier: 1, locationX: boardStyle.width - 4, locationY: midY },
        });
      });

      const countAtFirstEdge = screen.getAllByTestId(/^domino-tile-/).length;
      const grownPatternWidth = Number(screen.UNSAFE_getByType(Pattern).props.width);
      expect(countAtFirstEdge).toBeGreaterThan(6);
      expect(grownPatternWidth).toBeLessThan(initialPatternWidth);

      // Keep dragging near the right edge into the newly grown space — more tiles continue to appear
      act(() => {
        touchOverlay.props.onPanResponderMove({
          nativeEvent: { identifier: 1, locationX: boardStyle.width - 2, locationY: midY },
        });
        touchOverlay.props.onPanResponderRelease({
          nativeEvent: { identifier: 1, locationX: boardStyle.width - 2, locationY: midY },
        });
      });

      await waitFor(() => {
        expect(screen.getAllByTestId(/^domino-tile-/).length).toBeGreaterThan(countAtFirstEdge);
      });
      expect(Number(screen.UNSAFE_getByType(Pattern).props.width)).toBeLessThan(grownPatternWidth);
    } finally {
      panSpy.mockRestore();
    }
  });
});
