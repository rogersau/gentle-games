import React from 'react';
import { fireEvent, render } from '@testing-library/react-native';
import { LittleGardenScreen } from './LittleGardenScreen';
import { playCompleteSound, playFlipSound, playMatchSound } from '../utils/sounds';

const mockGoBack = jest.fn();
let mockMovement: 'still' | 'gentle' | 'lively' = 'gentle';
let mockSoundEnabled = false;

jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ goBack: mockGoBack }),
}));

jest.mock('../context/SettingsContext', () => ({
  useSettings: () => ({
    settings: {
      soundEnabled: mockSoundEnabled,
      soundVolume: 0.5,
      movement: mockMovement,
      colorMode: 'light',
      pressureFreeMode: true,
      language: 'en-AU',
      gameSettings: {
        'little-garden': {},
      },
    },
    updateSettings: jest.fn(),
    updateGameSettings: jest.fn(),
  }),
}));

describe('LittleGardenScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockMovement = 'gentle';
    mockSoundEnabled = false;
  });

  it('renders the starter windowsill with 3 pots, visitor, and chunky tools', () => {
    const screen = render(<LittleGardenScreen />);

    expect(screen.getByTestId('little-garden-screen')).toBeTruthy();
    expect(screen.getByTestId('little-garden-board')).toBeTruthy();
    expect(
      screen.getByTestId('little-garden-plant-pot-1-sprout', { includeHiddenElements: true }),
    ).toBeTruthy();
    expect(
      screen.getByTestId('little-garden-plant-pot-2-budding', { includeHiddenElements: true }),
    ).toBeTruthy();
    expect(
      screen.getByTestId('little-garden-plant-pot-3-bloomed', { includeHiddenElements: true }),
    ).toBeTruthy();
    expect(screen.getByTestId('little-garden-visitor')).toBeTruthy();
    expect(screen.getByTestId('little-garden-tool-plant')).toBeTruthy();
    expect(screen.getByTestId('little-garden-tool-water')).toBeTruthy();
    expect(screen.getByTestId('little-garden-tool-sun')).toBeTruthy();
    expect(screen.getByTestId('little-garden-undo')).toBeDisabled();
  });

  it('grows pots via Water and Sun, shows effects, plays sounds, and supports Undo', () => {
    mockSoundEnabled = true;
    const screen = render(<LittleGardenScreen />);

    // Pot 1 starts as a sprout -> Water grows it to budding -> Sun blooms it
    fireEvent.press(screen.getByTestId('little-garden-tool-water'));
    expect(
      screen.getByTestId('little-garden-plant-pot-1-budding', { includeHiddenElements: true }),
    ).toBeTruthy();
    expect(
      screen.getByTestId('little-garden-effect-water', { includeHiddenElements: true }),
    ).toBeTruthy();
    expect(screen.getByTestId('little-garden-undo')).toBeEnabled();
    expect(playMatchSound).toHaveBeenCalled();

    fireEvent.press(screen.getByTestId('little-garden-tool-sun'));
    expect(
      screen.getByTestId('little-garden-plant-pot-1-bloomed', { includeHiddenElements: true }),
    ).toBeTruthy();
    expect(
      screen.getByTestId('little-garden-effect-bloom', { includeHiddenElements: true }),
    ).toBeTruthy();
    expect(playCompleteSound).toHaveBeenCalled();

    // Undo steps back to budding cleanly
    fireEvent.press(screen.getByTestId('little-garden-undo'));
    expect(
      screen.getByTestId('little-garden-plant-pot-1-budding', { includeHiddenElements: true }),
    ).toBeTruthy();
  });

  it('lets the child select pots, change pot colours, and plant on a new windowsill', () => {
    const screen = render(<LittleGardenScreen />);

    fireEvent.press(screen.getByTestId('little-garden-pot-pot-2'));
    expect(screen.getByTestId('little-garden-pot-pot-2').props.accessibilityState).toMatchObject({
      selected: true,
    });
    fireEvent.press(screen.getByTestId('little-garden-color-rose'));
    expect(screen.getByTestId('little-garden-color-rose')).toBeChecked();
    expect(playFlipSound).toHaveBeenCalled();

    fireEvent.press(screen.getByTestId('little-garden-new'));
    expect(
      screen.getByTestId('little-garden-plant-pot-1-empty', { includeHiddenElements: true }),
    ).toBeTruthy();
    expect(
      screen.getByTestId('little-garden-plant-pot-2-empty', { includeHiddenElements: true }),
    ).toBeTruthy();
    expect(
      screen.getByTestId('little-garden-plant-pot-3-empty', { includeHiddenElements: true }),
    ).toBeTruthy();
    expect(screen.queryByTestId('little-garden-visitor')).toBeNull();

    // Watering an empty pot shows droplets and guides gently without error
    fireEvent.press(screen.getByTestId('little-garden-tool-water'));
    expect(
      screen.getByTestId('little-garden-plant-pot-1-empty', { includeHiddenElements: true }),
    ).toBeTruthy();
    expect(
      screen.getByTestId('little-garden-effect-water', { includeHiddenElements: true }),
    ).toBeTruthy();

    // Planting tucks a seed into the pot
    fireEvent.press(screen.getByTestId('little-garden-tool-plant'));
    expect(
      screen.getByTestId('little-garden-plant-pot-1-seeded', { includeHiddenElements: true }),
    ).toBeTruthy();
    expect(
      screen.getByTestId('little-garden-effect-soil', { includeHiddenElements: true }),
    ).toBeTruthy();
  });

  it('toggles the visitor and restores the starter windowsill in Still and Lively modes', () => {
    mockMovement = 'still';
    const screen = render(<LittleGardenScreen />);

    expect(screen.getByTestId('little-garden-visitor')).toBeTruthy();
    fireEvent.press(screen.getByTestId('little-garden-visitor'));
    expect(screen.getByTestId('little-garden-visitor')).toBeTruthy();

    fireEvent.press(screen.getByTestId('game-more'));
    fireEvent.press(screen.getByTestId('little-garden-toggle-visitor'));
    expect(screen.queryByTestId('little-garden-visitor')).toBeNull();

    fireEvent.press(screen.getByTestId('little-garden-new'));
    expect(
      screen.getByTestId('little-garden-plant-pot-3-empty', { includeHiddenElements: true }),
    ).toBeTruthy();

    fireEvent.press(screen.getByTestId('game-more'));
    fireEvent.press(screen.getByTestId('little-garden-starter'));
    expect(
      screen.getByTestId('little-garden-plant-pot-3-bloomed', { includeHiddenElements: true }),
    ).toBeTruthy();

    mockMovement = 'lively';
    const lively = render(<LittleGardenScreen />);
    expect(lively.getByTestId('little-garden-visitor')).toBeTruthy();
  });
});
