import React from 'react';
import { gamePictures } from '../../assets/game-pictures';
import { Text, Modal, Image, StyleSheet } from 'react-native';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import { AppButton } from './AppButton';
import { AppCard } from './AppCard';
import { AppHeader } from './AppHeader';
import { AppModal } from './AppModal';
import { GameArtwork } from './GameArtwork';
import { GameCard } from './GameCard';
import { IconBadge } from './IconBadge';
import { SectionHeader } from './SectionHeader';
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
      danger: '#FF6B6B',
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
    it('renders with label', () => {
      const { getByText } = render(<AppButton label='Press Me' onPress={jest.fn()} />);
      expect(getByText('Press Me')).toBeTruthy();
    });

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

    it('renders different variants', () => {
      const { getByText } = render(
        <AppButton label='Primary' onPress={jest.fn()} variant='primary' />,
      );
      expect(getByText('Primary')).toBeTruthy();
    });

    it('renders different sizes', () => {
      const { getByText } = render(<AppButton label='Small' onPress={jest.fn()} size='sm' />);
      expect(getByText('Small')).toBeTruthy();
    });

    it('applies custom testID', () => {
      const { getByTestId } = render(
        <AppButton label='Test' onPress={jest.fn()} testID='test-button' />,
      );
      expect(getByTestId('test-button')).toBeTruthy();
    });
  });

  describe('AppCard', () => {
    it('renders children', () => {
      const { getByText } = render(
        <AppCard>
          <Text>Card Content</Text>
        </AppCard>,
      );
      expect(getByText('Card Content')).toBeTruthy();
    });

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

    it('renders different variants', () => {
      const { getByText } = render(
        <AppCard variant='outlined'>
          <Text>Outlined</Text>
        </AppCard>,
      );
      expect(getByText('Outlined')).toBeTruthy();
    });

    it('applies accent color', () => {
      const { getByText } = render(
        <AppCard accentColor='#FF0000'>
          <Text>Accent Card</Text>
        </AppCard>,
      );
      expect(getByText('Accent Card')).toBeTruthy();
    });
  });

  describe('AppHeader', () => {
    it('renders title', () => {
      const { getByText } = render(<AppHeader title='Page Title' />);
      expect(getByText('Page Title')).toBeTruthy();
    });

    it('shows back button when onBack provided', () => {
      const onBack = jest.fn();
      const { getByText } = render(<AppHeader title='Title' onBack={onBack} />);
      fireEvent.press(getByText('← Back'));
      expect(onBack).toHaveBeenCalled();
    });

    it('renders with custom back label', () => {
      const { getByText } = render(
        <AppHeader title='Title' onBack={jest.fn()} backLabel='Go Back' />,
      );
      expect(getByText('Go Back')).toBeTruthy();
    });

    it('renders right action', () => {
      const { getByText } = render(<AppHeader title='Title' rightAction={<Text>Action</Text>} />);
      expect(getByText('Action')).toBeTruthy();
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

    it('renders when visible', () => {
      const { getByText } = render(
        <AppModal visible={true} onClose={jest.fn()} title='Modal Title'>
          <Text>Modal Content</Text>
        </AppModal>,
      );
      expect(getByText('Modal Title')).toBeTruthy();
      expect(getByText('Modal Content')).toBeTruthy();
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

    it('applies accent color', () => {
      const { getByText, getByTestId } = render(
        <GameCard gameId='memory-snap' title='Game' description='Desc' onPress={jest.fn()} />,
      );
      expect(getByText('Game')).toBeTruthy();
      expect(getByTestId('game-artwork-memory-snap')).toBeTruthy();
    });
  });

  describe('GameCard (Pebble & Paper)', () => {
    it('shows the description only when asked, keeping it in the accessible name', () => {
      const { getByText, getByRole } = render(
        <GameCard
          gameId='domino-trail'
          title='Domino Trail'
          description='Line up dominoes'
          onPress={jest.fn()}
          showDescription
        />,
      );
      expect(getByText('Line up dominoes')).toBeTruthy();
      expect(getByRole('button', { name: 'Domino Trail. Line up dominoes' })).toBeTruthy();
    });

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

  describe('GameArtwork wiring', () => {
    const expected: Record<string, unknown> = {
      'memory-snap': require('../../assets/game-icons/memory-snap.png'),
      drawing: require('../../assets/game-icons/drawing.png'),
      'coloring-in': require('../../assets/game-icons/coloring-in.png'),
      'glitter-fall': require('../../assets/game-icons/glitter-fall.png'),
      'bubble-pop': require('../../assets/game-icons/bubble-pop.png'),
      'category-match': require('../../assets/game-icons/category-match.png'),
      'keepy-uppy': require('../../assets/game-icons/keepy-uppy.png'),
      'breathing-garden': require('../../assets/game-icons/breathing-garden.png'),
      'pattern-train': require('../../assets/game-icons/pattern-train.png'),
      'number-picnic': require('../../assets/game-icons/number-picnic.png'),
      'domino-trail': require('../../assets/game-icons/domino-trail.png'),
    };

    it.each(Object.keys(expected))('renders the matching gouache icon for %s', (gameId) => {
      const screen = render(<GameArtwork gameId={gameId as never} />);
      expect(screen.getByTestId(`game-artwork-${gameId}`).props.source).toEqual(expected[gameId]);
    });
  });

  describe('GameArtwork', () => {
    it('falls back to the code-native illustration when an asset cannot load', () => {
      const screen = render(<GameArtwork gameId='bubble-pop' />);

      fireEvent(screen.getByTestId('game-artwork-bubble-pop'), 'error');

      expect(screen.getByTestId('game-artwork-bubble-pop-fallback')).toBeTruthy();
    });
  });

  describe('IconBadge', () => {
    it('renders icon', () => {
      const screen = render(<IconBadge icon='🎮' />);
      expect(screen.UNSAFE_getByType(Image).props.source).toEqual(gamePictures.game);
    });

    it('renders different sizes', () => {
      const screen = render(<IconBadge icon='🎮' size='sm' />);
      expect(screen.UNSAFE_getByType(Image).props.source).toEqual(gamePictures.game);
    });

    it('renders without border', () => {
      const screen = render(<IconBadge icon='🎮' showBorder={false} />);
      expect(screen.UNSAFE_getByType(Image).props.source).toEqual(gamePictures.game);
    });

    it('applies custom background color', () => {
      const screen = render(<IconBadge icon='🎮' backgroundColor='#FF0000' />);
      expect(screen.UNSAFE_getByType(Image).props.source).toEqual(gamePictures.game);
    });
  });

  describe('SectionHeader', () => {
    it('renders title', () => {
      const { getByText } = render(<SectionHeader title='Section Title' />);
      expect(getByText('Section Title')).toBeTruthy();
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

    it('renders with wrap option', () => {
      const { getByText } = render(
        <SegmentedControl options={mockOptions} value='a' onValueChange={jest.fn()} wrap />,
      );
      expect(getByText('Option A')).toBeTruthy();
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
    it('renders label', () => {
      const { getByText } = render(
        <SettingToggle label='Setting Label' value={true} onValueChange={jest.fn()} />,
      );
      expect(getByText('Setting Label')).toBeTruthy();
    });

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
