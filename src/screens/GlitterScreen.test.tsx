import React from 'react';
import { act, fireEvent, render } from '@testing-library/react-native';
import { GlitterScreen } from './GlitterScreen';
import { GLITTER_PRESETS } from '../games/glitterSettings';

const mockGoBack = jest.fn();
const mockAddGlitter = jest.fn();
const mockSwirl = jest.fn();
const mockSettle = jest.fn();
const mockPlayBubblePopSound = jest.fn();
const mockUpdateGameSettings = jest.fn().mockResolvedValue(undefined);
let mockSettings: any;
let mockGlobeProps: Record<string, unknown> = {};

jest.mock('../utils/sounds', () => ({
  playBubblePopSound: (...args: unknown[]) => mockPlayBubblePopSound(...args),
}));

jest.mock('../utils/theme', () => ({
  useThemeColors: () => ({
    colors: {
      background: '#FFFEF7',
      cardBack: '#E8E4E1',
      cardFront: '#FFFFFF',
      text: '#5A5A5A',
      textLight: '#8A8A8A',
      primary: '#A8D8EA',
      secondary: '#FFB6C1',
      success: '#B8E6B8',
      matched: '#D3D3D3',
      surfaceGame: '#FFFFFF',
    },
    resolvedMode: 'light',
    colorMode: 'light',
  }),
  useReducedMotion: () => mockSettings.movement === 'still' || mockSettings.osReducedMotion,
}));

jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({
    goBack: mockGoBack,
  }),
}));

jest.mock('../context/SettingsContext', () => ({
  useSettings: () => ({
    settings: mockSettings,
    updateGameSettings: mockUpdateGameSettings,
  }),
}));

jest.mock('../components/GlitterGlobe', () => {
  const React = require('react');
  const { Text, View } = require('react-native');

  const GlitterGlobe = React.forwardRef((props: Record<string, unknown>, ref: any) => {
    mockGlobeProps = props;
    React.useImperativeHandle(ref, () => ({
      addGlitter: (count?: number) => mockAddGlitter(count),
      clearGlitter: jest.fn(),
      swirl: () => mockSwirl(),
      settle: () => mockSettle(),
    }));
    return (
      <View>
        <Text>Mock Globe</Text>
      </View>
    );
  });

  return { GlitterGlobe };
});

describe('GlitterScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers();
    mockAddGlitter.mockReturnValue(true);
    mockGlobeProps = {};
    mockSettings = {
      settingsVersion: 2,
      movement: 'lively',
      osReducedMotion: false,
      showMochiInGames: true,
      soundEnabled: true,
      soundVolume: 0.5,
      gameSettings: { 'glitter-fall': GLITTER_PRESETS.watch },
    };
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('goes back when back button is pressed', () => {
    const screen = render(<GlitterScreen />);
    fireEvent.press(screen.getByTestId('game-home'));

    expect(mockGoBack).toHaveBeenCalledTimes(1);
  });

  it('offers explicit add, swirl, and settle controls', () => {
    const screen = render(<GlitterScreen />);

    fireEvent.press(screen.getByTestId('glitter-add-few-button'));
    fireEvent.press(screen.getByTestId('glitter-swirl-button'));
    fireEvent.press(screen.getByTestId('game-more'));
    fireEvent.press(screen.getByTestId('glitter-settle-button'));

    expect(mockAddGlitter).toHaveBeenCalledWith(6);
    expect(mockSwirl).toHaveBeenCalledTimes(1);
    expect(mockSettle).toHaveBeenCalledTimes(1);
    expect(mockPlayBubblePopSound).not.toHaveBeenCalled();
  });

  it('persists a deterministic preset selection', () => {
    const screen = render(<GlitterScreen />);

    fireEvent.press(screen.getByTestId('game-more'));
    fireEvent.press(screen.getByTestId('glitter-preset-explore'));

    expect(mockUpdateGameSettings).toHaveBeenCalledWith('glitter-fall', {
      preset: 'explore',
      particleDensity: 'medium',
      fallSpeed: 'slow',
      colorCount: 3,
      ripples: true,
      shakeResponse: false,
      backgroundMotion: true,
      sound: false,
    });
  });

  it.each([{ movement: 'still' }, { osReducedMotion: true }])(
    'offers still play and disables motion-only buttons with %p',
    (motionSettings) => {
      Object.assign(mockSettings, motionSettings);
      const screen = render(<GlitterScreen />);
      const add = screen.getByTestId('glitter-add-few-button');
      expect(screen.queryByTestId('glitter-swirl-button')).toBeNull();
      fireEvent.press(screen.getByTestId('game-more'));
      const settle = screen.getByTestId('glitter-settle-button');

      expect(screen.getByText('games.glitterFall.stillSubtitle')).toBeTruthy();
      expect(add).toBeEnabled();
      expect(settle).toBeDisabled();
      fireEvent.press(settle);
      fireEvent.press(screen.getByText('Close'));
      fireEvent.press(add);
      expect(mockAddGlitter).toHaveBeenCalledWith(6);
      expect(mockSwirl).not.toHaveBeenCalled();
      expect(mockSettle).not.toHaveBeenCalled();
    },
  );

  it('plays optional Glitter sound when the game setting enables it', () => {
    mockSettings.gameSettings['glitter-fall'] = GLITTER_PRESETS.full;
    const screen = render(<GlitterScreen />);

    fireEvent.press(screen.getByTestId('glitter-add-few-button'));

    expect(mockPlayBubblePopSound).toHaveBeenCalledWith(mockSettings);
  });

  it('keeps a full globe quiet when the Add button cannot add any glitter', () => {
    mockSettings.gameSettings['glitter-fall'] = GLITTER_PRESETS.full;
    mockAddGlitter.mockReturnValue(false);
    const screen = render(<GlitterScreen />);

    fireEvent.press(screen.getByTestId('glitter-add-few-button'));

    expect(mockPlayBubblePopSound).not.toHaveBeenCalled();
  });

  it('exposes presets as selectable radio controls', () => {
    const screen = render(<GlitterScreen />);

    fireEvent.press(screen.getByTestId('game-more'));
    const watch = screen.getByRole('radio', { name: 'games.glitterFall.preset.watch' });
    expect(watch.props.accessibilityState.checked).toBe(true);
  });

  it('keeps the checked style in sync with the globe’s saved settings', () => {
    const screen = render(<GlitterScreen />);

    mockSettings.gameSettings['glitter-fall'] = GLITTER_PRESETS.explore;
    screen.rerender(<GlitterScreen />);

    fireEvent.press(screen.getByTestId('game-more'));
    expect(screen.getByTestId('glitter-preset-watch')).not.toBeChecked();
    expect(screen.getByTestId('glitter-preset-explore')).toBeChecked();
  });

  it('keeps preset motion features enabled in gentle mode', () => {
    mockSettings.movement = 'gentle';
    mockSettings.gameSettings['glitter-fall'] = GLITTER_PRESETS.full;
    render(<GlitterScreen />);

    expect(mockGlobeProps.motionEnabled).toBe(true);
    expect(mockGlobeProps.config).toMatchObject({
      backgroundMotion: true,
      shakeResponse: true,
    });
  });

  it('does not prompt after a long period without interaction', () => {
    const screen = render(<GlitterScreen />);

    act(() => {
      jest.advanceTimersByTime(60_000);
    });

    expect(screen.queryByText(/mascot|Mochi|check in/i)).toBeNull();
  });
});
