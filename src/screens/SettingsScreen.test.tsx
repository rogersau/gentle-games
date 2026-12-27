import React from 'react';
import { AccessibilityInfo } from 'react-native';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import { SettingsScreen } from './SettingsScreen';
import type { GameId } from '../games/registry';
import type { AppStackParamList, SettingsPage } from '../types/navigation';
import { openExternalUrl } from '../utils/externalLinks';
import * as pwaUpdates from '../utils/pwaUpdates';
import { DEFAULT_GAME_SETTINGS } from '../games/settings';
import { GLITTER_PRESETS } from '../games/glitterSettings';

const mockGoBack = jest.fn();
const mockPush = jest.fn();
const mockDone = jest.fn();
let mockParams: AppStackParamList['Settings'];
jest.mock('../utils/externalLinks', () => ({ openExternalUrl: jest.fn() }));
const renderPage = (page: SettingsPage, gameId?: GameId) => {
  mockParams = { page, gameId };
  return render(<SettingsScreen />);
};
const mockUpdateSettings = jest.fn();
let mockIsSaving = false;
let mockPersistenceError: string | null = null;
type MockSettings = {
  movement: 'lively' | 'gentle' | 'still';
  grownUpsHoldGate: boolean;
  soundEnabled: boolean;
  soundVolume: number;
  difficulty: 'easy' | 'medium' | 'hard';
  theme: 'animals' | 'shapes' | 'mixed';
  showCardPreview: boolean;
  keepyUppyEasyMode: boolean;
  colorMode: 'light' | 'dark' | 'seaglass' | 'stone' | 'system';
  hiddenGames: string[];
  parentTimerMinutes: number;
  enableUnfinishedGames: boolean;
  language: 'en-AU' | 'en-US';
  telemetryEnabled: boolean;
  showMochiInGames: boolean;
  pressureFreeMode: boolean;
  gameSettings?: Partial<typeof DEFAULT_GAME_SETTINGS>;
};
const createMockSettings = (): MockSettings => ({
  movement: 'lively',
  grownUpsHoldGate: true,
  soundEnabled: true,
  soundVolume: 0.5,
  difficulty: 'medium',
  theme: 'mixed',
  showCardPreview: true,
  keepyUppyEasyMode: true,
  colorMode: 'system',
  hiddenGames: [],
  parentTimerMinutes: 0,
  enableUnfinishedGames: true,
  language: 'en-AU',
  telemetryEnabled: false,
  showMochiInGames: true,
  pressureFreeMode: false,
});
let mockSettings: MockSettings = createMockSettings();

jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({
    goBack: mockGoBack,
    push: mockPush,
    popToTop: mockDone,
  }),
  useRoute: () => ({ params: mockParams }),
}));

jest.mock('../context/SettingsContext', () => ({
  useSettings: () => ({
    settings: mockSettings,
    updateSettings: mockUpdateSettings,
    updateGameSettings: mockUpdateSettings,
    isSaving: mockIsSaving,
    persistenceError: mockPersistenceError,
  }),
}));

describe('SettingsScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockParams = undefined;
    mockIsSaving = false;
    mockPersistenceError = null;
    mockSettings = createMockSettings();
  });

  it('offers all five palette choices as radios and selects Sea Glass and Stone', () => {
    const screen = renderPage('appearance');
    for (const name of ['Oat', 'Dusk', 'Sea Glass', 'Stone', 'Match device']) {
      expect(screen.getByRole('radio', { name })).toBeTruthy();
    }
    expect(screen.getByRole('radio', { name: 'Match device' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'Oat' })).not.toBeChecked();

    fireEvent.press(screen.getByRole('radio', { name: 'Sea Glass' }));
    expect(mockUpdateSettings).toHaveBeenCalledWith({ colorMode: 'seaglass' });

    fireEvent.press(screen.getByRole('radio', { name: 'Stone' }));
    expect(mockUpdateSettings).toHaveBeenCalledWith({ colorMode: 'stone' });
  });

  it('marks the saved palette as checked', () => {
    mockSettings.colorMode = 'stone';
    const screen = renderPage('appearance');
    expect(screen.getByRole('radio', { name: 'Stone' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'Match device' })).not.toBeChecked();
  });

  it('updates volume using controls', () => {
    const screen = render(React.createElement(SettingsScreen));

    fireEvent.press(screen.getByText('+'));

    expect(mockUpdateSettings).toHaveBeenCalledWith({ soundVolume: 0.6 });
  });

  it('updates Memory Snap preview setting', () => {
    const screen = renderPage('game', 'memory-snap');
    fireEvent.press(screen.getByRole('radio', { name: 'None' }));

    expect(mockUpdateSettings).toHaveBeenCalledWith('memory-snap', { previewMode: 'none' });
  });

  it('keeps Category Match at two groups by default and allows the explicit third group', () => {
    const screen = renderPage('game', 'category-match');
    expect(screen.getByRole('radio', { name: 'Two groups' })).toBeTruthy();
    fireEvent.press(screen.getByRole('radio', { name: 'Three groups' }));

    expect(mockUpdateSettings).toHaveBeenCalledWith('category-match', { categoryCount: 3 });
  });

  it('selects an Outdoors picture set independently of the group count', () => {
    const screen = renderPage('game', 'category-match');
    expect(screen.getByRole('radio', { name: 'Everyday things' })).toBeChecked();
    fireEvent.press(screen.getByRole('radio', { name: 'Outdoors' }));
    expect(mockUpdateSettings).toHaveBeenCalledWith('category-match', { pack: 'outdoors' });
  });

  it('persists Number Picnic quantity independently from global difficulty', () => {
    mockSettings.gameSettings = { ...DEFAULT_GAME_SETTINGS };
    const screen = renderPage('game', 'number-picnic');

    fireEvent.press(screen.getByRole('radio', { name: '6–10' }));

    expect(mockUpdateSettings).toHaveBeenCalledWith('number-picnic', {
      stage: '6-10',
      maxQuantity: 10,
      mode: 'make-amount',
    });
  });

  it('selects a Number Picnic mode and optional spoken counting independently', () => {
    mockSettings.gameSettings = { ...DEFAULT_GAME_SETTINGS };
    const screen = renderPage('game', 'number-picnic');

    fireEvent.press(screen.getByRole('radio', { name: 'Find the amount' }));
    expect(mockUpdateSettings).toHaveBeenCalledWith('number-picnic', { mode: 'find-amount' });

    fireEvent.press(screen.getByRole('switch', { name: /Speak each count/i }));
    expect(mockUpdateSettings).toHaveBeenCalledWith('number-picnic', { spokenCounting: true });
  });

  it('does not show theme or difficulty controls', () => {
    const screen = render(React.createElement(SettingsScreen));

    expect(screen.queryByText('Theme')).toBeNull();
    expect(screen.queryByText('Difficulty')).toBeNull();
  });

  it('toggles Keepy Uppy easy mode setting', () => {
    const screen = renderPage('game', 'keepy-uppy');
    const keepyUppySwitch = screen.getByRole('switch', { name: /Keepy Uppy Easy Mode/i });
    fireEvent.press(keepyUppySwitch);

    expect(mockUpdateSettings).toHaveBeenCalledWith('keepy-uppy', { liftMode: 'precise' });
  });

  it('persists individual Glitter Fall overrides', () => {
    mockSettings.gameSettings = {
      ...DEFAULT_GAME_SETTINGS,
      'glitter-fall': GLITTER_PRESETS.explore,
    };
    const screen = renderPage('game', 'glitter-fall');

    fireEvent.press(screen.getByRole('switch', { name: /Touch ripples/i }));
    expect(mockUpdateSettings).toHaveBeenCalledWith('glitter-fall', { ripples: false });
  });

  it('resets Glitter Fall overrides to the selected preset', () => {
    mockSettings.gameSettings = {
      ...DEFAULT_GAME_SETTINGS,
      'glitter-fall': { ...GLITTER_PRESETS.watch, colorCount: 6, ripples: true },
    };
    const screen = renderPage('game', 'glitter-fall');

    fireEvent.press(screen.getByText('Reset individual choices to selected preset'));
    expect(mockUpdateSettings).toHaveBeenCalledWith('glitter-fall', GLITTER_PRESETS.watch);
  });

  it('gives the hub a single Done action and opens Games as a child page', () => {
    const screen = render(<SettingsScreen />);
    expect(screen.queryByText('Save')).toBeNull();
    expect(screen.queryByText('Back')).toBeNull();
    fireEvent.press(screen.getByRole('button', { name: 'Games' }));
    expect(mockPush).toHaveBeenCalledWith('Settings', { page: 'games', gameId: undefined });
    fireEvent.press(screen.getByRole('button', { name: 'Done' }));
    expect(mockDone).toHaveBeenCalledTimes(1);
  });

  it('only shows an accessible persistence banner on failure', () => {
    const screen = render(<SettingsScreen />);
    expect(screen.queryByTestId('settings-persistence-status')).toBeNull();
    mockIsSaving = true;
    screen.rerender(<SettingsScreen />);
    expect(screen.queryByTestId('settings-persistence-status')).toBeNull();
    mockIsSaving = false;
    mockPersistenceError = 'storage failed';
    screen.rerender(<SettingsScreen />);
    expect(screen.getByTestId('settings-persistence-status')).toHaveTextContent(
      /Settings could not be saved/,
    );
    expect(screen.getByTestId('settings-persistence-status').props.accessibilityRole).toBe('alert');
  });

  it('toggles game visibility via switch', () => {
    const screen = renderPage('game', 'memory-snap');
    const memorySnapSwitch = screen.getByRole('switch', { name: 'Show this game on Home' });
    fireEvent.press(memorySnapSwitch);

    expect(mockUpdateSettings).toHaveBeenCalledWith({
      hiddenGames: ['memory-snap'],
    });
  });

  it('lists Number Picnic, Zen Sand & Pebbles, and Soft Chimes without unfinished opt-in', () => {
    mockSettings.enableUnfinishedGames = false;
    const screen = renderPage('games');
    expect(screen.getByRole('button', { name: 'Number Picnic' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Zen Sand & Pebbles' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Soft Chimes' })).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: 'Number Picnic' }));
    expect(mockPush).toHaveBeenCalledWith('Settings', { page: 'game', gameId: 'number-picnic' });
    expect(screen.queryByRole('radio', { name: '6–10' })).toBeNull();
    fireEvent.press(screen.getByRole('button', { name: 'Back' }));
    expect(mockGoBack).toHaveBeenCalled();
  });

  it('activates Bedtime Calm in one tap and offers Return to daytime when active', () => {
    const screen = render(<SettingsScreen />);
    fireEvent.press(screen.getByTestId('settings-bedtime-calm-button'));
    expect(mockUpdateSettings).toHaveBeenCalledWith({
      colorMode: 'dark',
      movement: 'still',
      soundEnabled: false,
      pressureFreeMode: true,
      showMochiInGames: false,
    });

    mockUpdateSettings.mockClear();
    mockSettings = {
      ...mockSettings,
      colorMode: 'dark',
      movement: 'still',
      soundEnabled: false,
      pressureFreeMode: true,
      showMochiInGames: false,
    };
    screen.rerender(<SettingsScreen />);
    fireEvent.press(screen.getByTestId('settings-bedtime-calm-daytime'));
    expect(mockUpdateSettings).toHaveBeenCalledWith({
      colorMode: 'light',
      movement: 'gentle',
    });
  });

  it('persists Zen Sand and Soft Chimes per-game settings', () => {
    mockSettings.gameSettings = { ...DEFAULT_GAME_SETTINGS };
    const zen = renderPage('game', 'zen-sand');
    fireEvent.press(zen.getByRole('radio', { name: '5 lines' }));
    expect(mockUpdateSettings).toHaveBeenCalledWith('zen-sand', { rakeSize: 'wide' });

    mockUpdateSettings.mockClear();
    const chimes = renderPage('game', 'soft-chimes');
    fireEvent.press(chimes.getByRole('radio', { name: 'Harp' }));
    expect(mockUpdateSettings).toHaveBeenCalledWith('soft-chimes', { voice: 'harp' });
    fireEvent.press(chimes.getByRole('radio', { name: 'Meadow' }));
    expect(mockUpdateSettings).toHaveBeenCalledWith('soft-chimes', { scale: 'meadow' });
  });

  it('persists per-game settings for the newly added games', () => {
    mockSettings.gameSettings = { ...DEFAULT_GAME_SETTINGS };

    const shapeTray = renderPage('game', 'shape-tray');
    fireEvent.press(shapeTray.getByRole('radio', { name: 'Storybook' }));
    expect(mockUpdateSettings).toHaveBeenCalledWith('shape-tray', { level: 'storybook' });

    mockUpdateSettings.mockClear();
    const gardenStream = renderPage('game', 'garden-stream');
    fireEvent.press(gardenStream.getByRole('radio', { name: 'Medium · 4×4' }));
    expect(mockUpdateSettings).toHaveBeenCalledWith('garden-stream', { gridSize: 'medium' });

    mockUpdateSettings.mockClear();
    const quietShadows = renderPage('game', 'quiet-shadows');
    fireEvent.press(quietShadows.getByRole('radio', { name: '4 shadows' }));
    expect(mockUpdateSettings).toHaveBeenCalledWith('quiet-shadows', { shelfSize: 4 });

    mockUpdateSettings.mockClear();
    const starDots = renderPage('game', 'star-dots');
    fireEvent.press(starDots.getByRole('radio', { name: 'Dots' }));
    expect(mockUpdateSettings).toHaveBeenCalledWith('star-dots', { labelMode: 'dots' });

    mockUpdateSettings.mockClear();
    const littleToBig = renderPage('game', 'little-to-big');
    fireEvent.press(littleToBig.getByRole('radio', { name: '5 pieces' }));
    expect(mockUpdateSettings).toHaveBeenCalledWith('little-to-big', { itemCount: 5 });
    fireEvent.press(littleToBig.getByRole('radio', { name: 'Big to little' }));
    expect(mockUpdateSettings).toHaveBeenCalledWith('little-to-big', { order: 'biggest-first' });
  });

  it('removes a game from hidden games when re-enabled', () => {
    mockSettings.hiddenGames = ['memory-snap'];

    const screen = renderPage('game', 'memory-snap');
    const memorySnapSwitch = screen.getByRole('switch', { name: 'Show this game on Home' });
    fireEvent.press(memorySnapSwitch);

    expect(mockUpdateSettings).toHaveBeenCalledWith({
      hiddenGames: [],
    });
  });

  it('selects parent timer duration', () => {
    const screen = renderPage('break');
    fireEvent.press(screen.getByText('15 min'));

    expect(mockUpdateSettings).toHaveBeenCalledWith({ parentTimerMinutes: 15 });
  });

  it('saves one movement preference, with a visible current state and OS override notice', async () => {
    const motion = jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
    const screen = render(<SettingsScreen />);
    expect(screen.getByRole('radio', { name: 'Lively' })).toBeChecked();
    expect(screen.queryByRole('switch', { name: 'Animations' })).toBeNull();
    fireEvent.press(screen.getByRole('radio', { name: 'Still' }));
    expect(mockUpdateSettings).toHaveBeenCalledWith({ movement: 'still' });
    await screen.findByText(/device’s reduced-motion setting/);
    motion.mockRestore();
  });

  it('allows a family to turn the hold gate off', () => {
    const screen = render(<SettingsScreen />);
    fireEvent.press(screen.getByRole('switch', { name: 'Grown-ups hold gate' }));
    expect(mockUpdateSettings).toHaveBeenCalledWith({ grownUpsHoldGate: false });
  });

  it('toggles sound setting', () => {
    const screen = render(React.createElement(SettingsScreen));
    const soundSwitch = screen.getByRole('switch', { name: 'Sound' });
    fireEvent.press(soundSwitch);

    expect(mockUpdateSettings).toHaveBeenCalledWith({ soundEnabled: false });
  });

  it('updates volume by decreasing', () => {
    mockSettings.soundVolume = 0.7;
    const screen = render(React.createElement(SettingsScreen));

    fireEvent.press(screen.getByLabelText('Decrease volume'));

    expect(mockUpdateSettings).toHaveBeenCalledWith({ soundVolume: 0.6 });
  });

  it('toggles telemetry consent on and off', () => {
    const firstScreen = renderPage('privacy');
    const telemetryOffSwitch = firstScreen.getByRole('switch', {
      name: /Share anonymous app updates/i,
    });
    fireEvent.press(telemetryOffSwitch);

    expect(mockUpdateSettings).toHaveBeenCalledWith({ telemetryEnabled: true });

    mockUpdateSettings.mockClear();
    mockSettings.telemetryEnabled = true;

    const secondScreen = renderPage('privacy');
    const telemetryOnSwitch = secondScreen.getByRole('switch', {
      name: /Share anonymous app updates/i,
    });
    fireEvent.press(telemetryOnSwitch);

    expect(mockUpdateSettings).toHaveBeenCalledWith({ telemetryEnabled: false });
  });

  it('keeps the website in Privacy & about and explains offline failures', async () => {
    jest.mocked(openExternalUrl).mockResolvedValueOnce('failed');
    const screen = renderPage('privacy');
    fireEvent.press(screen.getByRole('link', { name: 'Visit gentlegames.org' }));
    expect(openExternalUrl).toHaveBeenCalledWith('https://gentlegames.org');
    await waitFor(() => expect(screen.getByText('Website unavailable')).toBeTruthy());
    fireEvent.press(screen.getByText('Close'));
    expect(screen.getByText(/^Version /)).toBeTruthy();
  });

  it('toggles pressure-free play mode', () => {
    const screen = render(React.createElement(SettingsScreen));
    const pressureSwitch = screen.getByRole('switch', { name: /pressure-free play/i });
    fireEvent.press(pressureSwitch);
    expect(mockUpdateSettings).toHaveBeenCalledWith({ pressureFreeMode: true });
  });

  it('shows PWA update check in Settings when supported and lets grown-ups install an update', async () => {
    jest.spyOn(pwaUpdates, 'isPwaUpdateSupported').mockReturnValue(true);
    jest.spyOn(pwaUpdates, 'hasWaitingPwaUpdate').mockResolvedValue(false);
    jest.spyOn(pwaUpdates, 'checkForPwaUpdate').mockResolvedValue({ status: 'update-ready' });
    const applySpy = jest.spyOn(pwaUpdates, 'applyPwaUpdate').mockResolvedValue(true);

    const screen = render(React.createElement(SettingsScreen));
    expect(screen.getByTestId('settings-pwa-updates')).toBeTruthy();

    fireEvent.press(screen.getByTestId('settings-check-updates-button'));

    await waitFor(() => expect(screen.getByTestId('settings-apply-update-button')).toBeTruthy());

    fireEvent.press(screen.getByTestId('settings-apply-update-button'));
    await waitFor(() => expect(applySpy).toHaveBeenCalledTimes(1));
  });
});
