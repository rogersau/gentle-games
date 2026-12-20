import React from 'react';
import { View, StyleSheet } from 'react-native';
import Svg, { Rect, Circle } from 'react-native-svg';
import { useThemeColors } from '../../utils/theme';

interface TrainEngineProps {
  size?: number;
  color?: string;
}

export const TrainEngine: React.FC<TrainEngineProps> = ({ size = 64, color }) => {
  const { colors } = useThemeColors();
  // A matte clay engine with a paper window and soft outline wheels (never pure white/black).
  const trainColor = color || colors.clay || colors.peach || colors.primary;
  const trim = colors.clayInk ?? colors.peachInk ?? colors.textLight;
  const windowFill = colors.surface ?? colors.cardFront ?? colors.border;
  const wheel = colors.outline ?? colors.textLight ?? colors.text;
  const hub = colors.sunken ?? colors.border ?? colors.surfaceGame;

  return (
    <View style={[styles.container, { width: size, height: size * 0.75 }]}>
      <Svg width={size} height={size * 0.75} viewBox='0 0 80 60'>
        {/* Main body */}
        <Rect
          x='10'
          y='20'
          width='50'
          height='30'
          rx='4'
          fill={trainColor}
          stroke={trim}
          strokeWidth='1.5'
        />

        {/* Cabin */}
        <Rect
          x='50'
          y='10'
          width='20'
          height='40'
          rx='3'
          fill={trainColor}
          stroke={trim}
          strokeWidth='1.5'
        />

        {/* Window */}
        <Rect x='55' y='15' width='10' height='10' rx='2' fill={windowFill} />

        {/* Chimney */}
        <Rect x='35' y='5' width='8' height='15' rx='2' fill={trainColor} />
        <Rect x='33' y='2' width='12' height='6' rx='2' fill={trainColor} />

        {/* Wheels */}
        <Circle cx='20' cy='52' r='8' fill={wheel} />
        <Circle cx='20' cy='52' r='4' fill={hub} />
        <Circle cx='50' cy='52' r='8' fill={wheel} />
        <Circle cx='50' cy='52' r='4' fill={hub} />
        <Circle cx='70' cy='52' r='6' fill={wheel} />
        <Circle cx='70' cy='52' r='3' fill={hub} />
      </Svg>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    justifyContent: 'center',
    alignItems: 'center',
  },
});
