import React from 'react';
import { Text, Modal, StyleSheet } from 'react-native';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import { AppButton } from './AppButton';
import { AppCard } from './AppCard';
import { AppModal } from './AppModal';
import { GameArtwork } from './GameArtwork';
import { GameCard } from './GameCard';
import { SegmentedControl } from './SegmentedControl';
import { SettingToggle } from './SettingToggle';
import { paperVeil } from './GrownUpsGate';

// Mocks for grouped tests
jest.mock('../../utils/theme', () => ({
  useReducedMotion: () => false,
  useThemeColors: () => ({
    colors: {
      background: '#FFFEF7',
      surface: '#FFFFFF',
      surfaceElevated: '#F5F5F5',
      primary: '#A8D8EA',
      secondary: '#FFB6C1',
      text: '#5A5A5A',
      textLight: '#8A8A8A',
      border: '#E8E4E1',
      borderSubtle: '#F0EDE9',
    },
    resolvedMode: 'light',
    colorMode: 'light',
  }),
}));

describe('UI Components', () => {
  describe('AppButton', () => {
    it('calls onPress when pressed', () => {
      const onPress = jest.fn();
      const { getByText } = render(<AppButton label='Press Me' onPress={onPress} />);
      fireEvent.press(getByText('Press Me'));
      expect(onPress).toHaveBeenCalled();
    });

    it('does not call onPress when disabled', () => {
      const onPress = jest.fn();
      const { getByText } = render(<AppButton label='Press Me' onPress={onPress} disabled />);
      fireEvent.press(getByText('Press Me'));
      expect(onPress).not.toHaveBeenCalled();
    });
  });

  describe('AppCard', () => {
    it('handles press when onPress provided', () => {
      const onPress = jest.fn();
      const { getByText } = render(
        <AppCard onPress={onPress}>
          <Text>Pressable</Text>
        </AppCard>,
      );
      fireEvent.press(getByText('Pressable'));
      expect(onPress).toHaveBeenCalled();
    });
  });

  describe('AppModal', () => {
    it('removes the modal host immediately after dismissal without an animation callback', () => {
      const screen = render(
        <AppModal visible onClose={jest.fn()}>
          <Text>Dialog</Text>
        </AppModal>,
      );
      expect(screen.UNSAFE_queryByType(Modal)).toBeTruthy();
      screen.rerender(
        <AppModal visible={false} onClose={jest.fn()}>
          <Text>Dialog</Text>
        </AppModal>,
      );
      expect(screen.UNSAFE_queryByType(Modal)).toBeNull();
    });

    it('does not render when not visible', () => {
      const { queryByText } = render(
        <AppModal visible={false} onClose={jest.fn()} title='Modal Title'>
          <Text>Modal Content</Text>
        </AppModal>,
      );
      expect(queryByText('Modal Title')).toBeNull();
    });

    it('calls onClose when close button pressed', () => {
      const onClose = jest.fn();
      const { getAllByLabelText } = render(
        <AppModal visible={true} onClose={onClose} title='Title'>
          <Text>Content</Text>
        </AppModal>,
      );
      // Get the close button (second element with 'Close' label - backdrop is first)
      const closeButtons = getAllByLabelText('Close');
      fireEvent.press(closeButtons[closeButtons.length - 1]);
      expect(onClose).toHaveBeenCalled();
    });

    it('calls onClose when backdrop pressed', async () => {
      const onClose = jest.fn();
      const { getAllByLabelText } = render(
        <AppModal visible={true} onClose={onClose} dismissOnBackdropPress={true}>
          <Text>Content</Text>
        </AppModal>,
      );
      // Get the backdrop (first element with 'Close' label)
      const closeButtons = getAllByLabelText('Close');
      fireEvent.press(closeButtons[0]);
      await waitFor(() => expect(onClose).toHaveBeenCalled());
    });

    it('renders without close button', () => {
      const { queryAllByLabelText } = render(
        <AppModal visible={true} onClose={jest.fn()} showClose={false}>
          <Text>Content</Text>
        </AppModal>,
      );
      // Only backdrop should have 'Close' label
      expect(queryAllByLabelText('Close').length).toBeLessThanOrEqual(1);
    });
  });

  describe('GameCard', () => {
    it('renders game info', () => {
      const { getByText, queryByText, getByRole } = render(
        <GameCard
          gameId='memory-snap'
          title='Game Title'
          description='Game description'
          onPress={jest.fn()}
        />,
      );
      expect(getByText('Game Title')).toBeTruthy();
      expect(queryByText('Game description')).toBeNull();
      expect(getByRole('button', { name: 'Game Title. Game description' })).toBeTruthy();
    });

    it('calls onPress when pressed', () => {
      const onPress = jest.fn();
      const { getByText } = render(
        <GameCard gameId='memory-snap' title='Game' description='Desc' onPress={onPress} />,
      );
      fireEvent.press(getByText('Game'));
      expect(onPress).toHaveBeenCalled();
    });
  });

  describe('GameCard (Pebble & Paper)', () => {
    it('sits on a paper sheet rather than a full-bleed tint', () => {
      const { getByTestId } = render(
        <GameCard
          gameId='memory-snap'
          title='Game'
          description='Desc'
          onPress={jest.fn()}
          testID='tile'
        />,
      );
      const style = StyleSheet.flatten(getByTestId('tile').props.style);
      expect(style.backgroundColor).toBe('#FFFFFF');
      expect(style.borderBottomWidth).toBe(3);
    });
  });

  describe('GameArtwork', () => {
    it('falls back to an organic pebble when an asset cannot load', () => {
      const screen = render(<GameArtwork gameId='bubble-pop' />);

      fireEvent(screen.getByTestId('game-artwork-bubble-pop'), 'error');

      expect(screen.getByTestId('game-artwork-bubble-pop-fallback')).toBeTruthy();
    });
  });

  describe('SegmentedControl', () => {
    const mockOptions = [
      { value: 'a', label: 'Option A' },
      { value: 'b', label: 'Option B' },
    ];

    it('renders options', () => {
      const { getByText, getByRole } = render(
        <SegmentedControl options={mockOptions} value='a' onValueChange={jest.fn()} />,
      );
      expect(getByText('Option A')).toBeTruthy();
      expect(getByText('Option B')).toBeTruthy();
      const selected = getByRole('radio', { name: 'Option A' });
      expect(selected.props.accessibilityState.checked).toBe(true);
    });

    it('calls onValueChange when option pressed', () => {
      const onValueChange = jest.fn();
      const { getByText } = render(
        <SegmentedControl options={mockOptions} value='a' onValueChange={onValueChange} />,
      );
      fireEvent.press(getByText('Option B'));
      expect(onValueChange).toHaveBeenCalledWith('b');
    });

    it('raises the selected option as a paper sheet inside a sunken well', () => {
      const { getByRole } = render(
        <SegmentedControl options={mockOptions} value='a' onValueChange={jest.fn()} />,
      );
      const selected = StyleSheet.flatten(getByRole('radio', { name: 'Option A' }).props.style);
      const other = StyleSheet.flatten(getByRole('radio', { name: 'Option B' }).props.style);
      expect(selected.backgroundColor).toBe('#FFFFFF');
      expect(other.backgroundColor).toBe('transparent');
      // Selection never moves content: both options reserve the same border space.
      expect(selected.borderBottomWidth).toBe(other.borderBottomWidth);
    });
  });

  describe('GrownUpsGate paper veil', () => {
    it('derives a warm translucent veil from the active paper colour', () => {
      expect(paperVeil('#EFEAE1')).toBe('rgba(239, 234, 225, 0.94)');
      expect(paperVeil('#1F2328', 0.5)).toBe('rgba(31, 35, 40, 0.5)');
      expect(paperVeil(undefined)).toBe('transparent');
    });
  });

  describe('SettingToggle', () => {
    it('renders description', () => {
      const { getByText } = render(
        <SettingToggle
          label='Label'
          description='Setting description'
          value={true}
          onValueChange={jest.fn()}
        />,
      );
      expect(getByText('Setting description')).toBeTruthy();
    });

    it('calls onValueChange when toggled', () => {
      const onValueChange = jest.fn();
      const { getAllByRole, getByText } = render(
        <SettingToggle label='Toggle' value={false} onValueChange={onValueChange} />,
      );
      const switches = getAllByRole('switch', { name: 'Toggle' });
      expect(switches).toHaveLength(1);
      expect(switches[0]).not.toBeChecked();
      fireEvent.press(getByText('Toggle'));
      expect(onValueChange).toHaveBeenCalledTimes(1);
      expect(onValueChange).toHaveBeenLastCalledWith(true);
    });

    it('renders when disabled', () => {
      const { getByRole } = render(
        <SettingToggle label='Disabled' value={true} onValueChange={jest.fn()} disabled />,
      );
      expect(getByRole('switch')).toBeTruthy();
      expect(getByRole('switch')).toBeDisabled();
    });
  });
});
