import React from 'react';
import { StyleSheet } from 'react-native';
import { render, screen } from '@testing-library/react-native';
import { Mochi, breathingScale } from './Mochi';

describe('Mochi', () => {
  it('renders with sm size', () => {
    render(<Mochi variant='idle' size='sm' animate={false} />);
    expect(screen.getByTestId('mochi')).toBeTruthy();
  });

  it('renders floating variant', () => {
    render(<Mochi variant='floating' size='md' animate={false} />);
    expect(screen.getByTestId('mochi')).toBeTruthy();
  });

  it('renders happy variant', () => {
    render(<Mochi variant='happy' size='lg' animate={false} />);
    expect(screen.getByTestId('mochi')).toBeTruthy();
  });

  it('paints the gouache river stone instead of the old vector blob', () => {
    render(<Mochi animate={false} testID='stone' />);
    expect(screen.getByTestId('stone-art').props.source).toEqual(
      require('../assets/game-icons/mochi.png'),
    );
  });

  it('accepts the legacy colour props without breaking callers', () => {
    render(
      <Mochi animate={false} color='#123456' highlightColor='#234567' shadowColor='#345678' />,
    );
    expect(screen.getByTestId('mochi')).toBeTruthy();
  });

  it('stays completely still when animate is false', () => {
    render(<Mochi variant='idle' animate={false} />);
    const style = StyleSheet.flatten(screen.getByTestId('mochi').props.style);
    expect(style.transform).toEqual([{ scale: 1 }]);
  });

  it('follows breathing progress between 0.82 and 1.0', () => {
    expect(breathingScale('inhale', 0)).toBeCloseTo(0.82);
    expect(breathingScale('inhale', 1)).toBeCloseTo(1);
    expect(breathingScale('exhale', 0)).toBeCloseTo(1);
    expect(breathingScale('exhale', 1)).toBeCloseTo(0.82);
    expect(breathingScale('inhale', 0.5)).toBeCloseTo(0.91);
    expect(breathingScale('inhale', 4)).toBeCloseTo(1);
    expect(breathingScale('exhale', Number.NaN)).toBeCloseTo(1);
  });

  it('scales with the breathing phase', () => {
    render(<Mochi breathingPhase='inhale' breathingProgress={0} animate />);
    const style = StyleSheet.flatten(screen.getByTestId('mochi').props.style);
    expect(style.transform).toEqual([{ scale: 0.82 }]);
  });
});
