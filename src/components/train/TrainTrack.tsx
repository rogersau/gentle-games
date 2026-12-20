import React from 'react';
import { View, StyleSheet } from 'react-native';
import Svg, { Rect } from 'react-native-svg';
import { useThemeColors } from '../../utils/theme';

interface TrainTrackProps {
  width?: number;
}

/** A crisp matte rail with quiet sleepers beneath it (Pebble & Paper `.track`). */
export const TrainTrack: React.FC<TrainTrackProps> = ({ width = 400 }) => {
  const { colors } = useThemeColors();
  const safeWidth = Math.max(1, width);
  const sleeperSpacing = 14;
  const sleeperCount = Math.max(0, Math.floor((safeWidth - 4) / sleeperSpacing));
  const rail = colors.lip ?? colors.outline ?? colors.border ?? colors.textLight;
  const sleeper = colors.line ?? colors.border ?? colors.textLight;

  return (
    <View style={styles.container} aria-hidden accessible={false}>
      <Svg width={safeWidth} height={12} viewBox={`0 0 ${safeWidth} 12`}>
        <Rect x={0} y={0} width={safeWidth} height={3} rx={1.5} fill={rail} />
        {Array.from({ length: sleeperCount }, (_, i) => (
          <Rect
            key={i}
            x={2 + i * sleeperSpacing}
            y={5}
            width={5}
            height={5}
            rx={1.5}
            fill={sleeper}
          />
        ))}
      </Svg>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    height: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
});
