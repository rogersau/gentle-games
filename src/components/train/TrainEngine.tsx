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
  // A matte painted clay engine: flat tonal shapes, a paper window, honey lamp and soft wheels.
  // No outlines and no gloss (Soft Matte Gouache), never pure white or black.
  const trainColor = color || colors.clay || colors.peach || colors.primary;
  const shade = colors.clayInk ?? colors.peachInk ?? colors.textLight;
  const windowFill = colors.surface ?? colors.cardFront ?? colors.border;
  const lamp = colors.honey ?? colors.butter ?? windowFill;
  const wheel = colors.textLight ?? colors.outline ?? colors.text;

  return (
    <View style={[styles.container, { width: size, height: size * 0.75 }]}>
      <Svg width={size} height={size * 0.75} viewBox='0 0 80 60'>
        {/* Chimney */}
        <Rect x='22' y='6' width='10' height='16' rx='4' fill={trainColor} />
        <Rect x='22' y='6' width='10' height='16' rx='4' fill={shade} opacity={0.18} />
        {/* Boiler */}
        <Rect x='8' y='20' width='50' height='28' rx='12' fill={trainColor} />
        {/* Soft tonal underside */}
        <Rect x='8' y='40' width='64' height='8' rx='4' fill={shade} opacity={0.2} />
        {/* Cab */}
        <Rect x='46' y='8' width='26' height='40' rx='8' fill={trainColor} />
        {/* Cab roof */}
        <Rect x='43' y='5' width='32' height='7' rx='3.5' fill={shade} opacity={0.35} />
        {/* Window */}
        <Rect x='52' y='16' width='14' height='12' rx='4' fill={windowFill} />
        {/* Lamp */}
        <Circle cx='10' cy='30' r='4' fill={lamp} />

        {/* Wheels */}
        <Circle cx='20' cy='51' r='7' fill={wheel} opacity={0.55} />
        <Circle cx='40' cy='51' r='7' fill={wheel} opacity={0.55} />
        <Circle cx='62' cy='51' r='7' fill={wheel} opacity={0.55} />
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
