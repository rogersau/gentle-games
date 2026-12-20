import React from 'react';
import { StyleSheet } from 'react-native';
import { render, screen } from '@testing-library/react-native';
import { Mochi, breathingScale } from './Mochi';

describe('Mochi', () => {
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
