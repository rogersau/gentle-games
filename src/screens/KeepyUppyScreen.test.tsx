import React from 'react';
import { fireEvent, render, waitFor, act } from '@testing-library/react-native';
import { KeepyUppyScreen } from './KeepyUppyScreen';
import '../i18n';

const createSetStateDuringRenderSpy = (): jest.SpyInstance =>
  jest.spyOn(console, 'error').mockImplementation(() => {});

const getSetStateDuringRenderErrors = (consoleErrorSpy: jest.SpyInstance) =>
  consoleErrorSpy.mock.calls.filter(
    (call) => typeof call[0] === 'string' && call[0].includes('Cannot update a component'),
  );

const mockGoBack = jest.fn();

jest.unmock('react-i18next');

jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({
    goBack: mockGoBack,
  }),
}));

jest.mock('../utils/theme', () => ({
  useReducedMotion: () => mockKeepySettings.movement === 'still',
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
}));

const mockKeepySettings = {
  keepyUppyEasyMode: true,
  showMochiInGames: true,
  pressureFreeMode: false,
  movement: 'lively' as 'lively' | 'gentle' | 'still',
};
jest.mock('../context/SettingsContext', () => ({
  useSettings: () => ({
    settings: mockKeepySettings,
  }),
}));

describe('KeepyUppyScreen', () => {
  let consoleErrorSpy: jest.SpyInstance;

  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers();
    mockKeepySettings.movement = 'lively';
    mockKeepySettings.pressureFreeMode = false;
    consoleErrorSpy = createSetStateDuringRenderSpy();
  });

  afterEach(() => {
    jest.useRealTimers();
    consoleErrorSpy.mockRestore();
  });

  it('renders without setState during render errors', () => {
    render(<KeepyUppyScreen />);
    expect(getSetStateDuringRenderErrors(consoleErrorSpy)).toHaveLength(0);
  });

  it('adds balloons up to a max of three', async () => {
    const screen = render(<KeepyUppyScreen />);
    const addButton = screen.getByRole('button', { name: 'Add Balloon' });

    expect(screen.getByText('Balloons: 1')).toBeTruthy();

    await act(async () => {
      fireEvent.press(addButton);
    });
    await waitFor(() => {
      expect(screen.getByText('Balloons: 2')).toBeTruthy();
    });

    await act(async () => {
      fireEvent.press(addButton);
    });
    await waitFor(() => {
      expect(screen.getByText('Balloons: 3')).toBeTruthy();
    });

    await act(async () => {
      fireEvent.press(addButton);
    });
    await waitFor(() => {
      expect(screen.getByText('Balloons: 3')).toBeTruthy();
    });
  });

  it('hides score, balloon, and popped counters in pressure-free mode', () => {
    mockKeepySettings.pressureFreeMode = true;
    const screen = render(<KeepyUppyScreen />);
    expect(screen.queryByText('Taps: 0')).toBeNull();
    expect(screen.queryByText('Balloons: 1')).toBeNull();
    expect(screen.queryByText('Popped: 0')).toBeNull();
  });

  it('keeps play controls available when movement is paused', () => {
    const screen = render(<KeepyUppyScreen />);

    fireEvent.press(screen.getByRole('button', { name: 'Pause movement' }));
    fireEvent.press(screen.getByRole('button', { name: 'Add Balloon' }));
    fireEvent.press(screen.getByRole('button', { name: 'Balloon 2' }));
    expect(screen.getByText('Taps: 1')).toBeTruthy();

    fireEvent.press(screen.getByRole('button', { name: 'Resume movement' }));
    expect(screen.getByRole('button', { name: 'Pause movement' })).toBeTruthy();
  });

  it('offers still play from the start when Movement is Still', () => {
    mockKeepySettings.movement = 'still';
    const screen = render(<KeepyUppyScreen />);
    expect(screen.queryByRole('button', { name: 'Pause movement' })).toBeNull();
    fireEvent.press(screen.getByRole('button', { name: 'Balloon 1' }));
    expect(screen.getByText('Taps: 1')).toBeTruthy();
    const { playFlipSound } = require('../utils/sounds');
    expect(playFlipSound).toHaveBeenCalledWith(mockKeepySettings);
  });
});
