import React, { useMemo } from 'react';
import { StyleSheet, Text, View, ViewStyle } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { NumberPicnicRepresentation as Representation, ThemeColors } from '../../types';
import { Space, TypeStyle } from '../../ui/tokens';
import { useThemeColors } from '../../utils/theme';

interface NumberPicnicRepresentationProps {
  representation: Representation;
  accessibilityLabel?: string;
  showNumeral?: boolean;
  horizontal?: boolean;
  style?: ViewStyle;
  testID?: string;
}

export const NumberPicnicRepresentation: React.FC<NumberPicnicRepresentationProps> = ({
  representation,
  accessibilityLabel,
  showNumeral = true,
  horizontal = false,
  style,
  testID,
}) => {
  const { colors } = useThemeColors();
  const themed = useMemo(() => createThemedStyles(colors), [colors]);
  const { t } = useTranslation();
  const filled = new Set(representation.filledSlots);
  const frameAccessibilityLabel = t('games.numberPicnic.representation.frameAccessibilityLabel', {
    capacity: representation.frameCapacity,
    count: representation.quantity,
    spaceWord: t(
      `games.numberPicnic.representation.spaceCount.${representation.quantity === 1 ? 'one' : 'other'}`,
    ),
  });

  return (
    <View
      style={[styles.container, horizontal && styles.horizontal, style]}
      accessible={Boolean(accessibilityLabel)}
      accessibilityElementsHidden={!accessibilityLabel}
      importantForAccessibility={accessibilityLabel ? 'auto' : 'no-hide-descendants'}
      accessibilityRole={accessibilityLabel ? 'image' : undefined}
      accessibilityLabel={
        accessibilityLabel ? `${accessibilityLabel}. ${frameAccessibilityLabel}` : undefined
      }
      testID={testID}
    >
      {showNumeral && (
        <Text style={[styles.numeral, themed.numeral]}>{representation.numeral}</Text>
      )}
      <View
        style={[styles.frame, representation.frameCapacity === 10 && styles.tenFrame]}
        testID={testID ? `${testID}-frame` : undefined}
      >
        {Array.from({ length: representation.frameCapacity }, (_, index) => (
          <View
            key={index}
            style={[styles.cell, themed.cell]}
            testID={testID ? `${testID}-cell-${index}` : undefined}
          >
            <View style={[styles.dot, themed.dot, !filled.has(index) && styles.emptyDot]} />
          </View>
        ))}
      </View>
    </View>
  );
};

// Ten-frame cells are small sunken wells; filled spots are soft honey-ink pebbles.
const createThemedStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    numeral: { color: colors.text },
    cell: {
      backgroundColor: colors.sunken ?? colors.surfaceGame,
      borderColor: colors.outline ?? colors.textLight,
    },
    dot: { backgroundColor: colors.honeyInk ?? colors.textLight },
  });

const styles = StyleSheet.create({
  container: { alignItems: 'center', gap: Space.xs },
  horizontal: { flexDirection: 'row', gap: Space.md },
  numeral: { ...TypeStyle.h2 },
  frame: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', maxWidth: 110 },
  tenFrame: { width: 110 },
  cell: {
    width: 18,
    height: 18,
    borderWidth: 1,
    borderRadius: 6,
    margin: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dot: { width: 12, height: 12, borderRadius: 6 },
  emptyDot: { opacity: 0 },
});
