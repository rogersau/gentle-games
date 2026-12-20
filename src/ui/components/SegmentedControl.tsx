import React, { useMemo } from 'react';
import { StyleSheet, View, Text, TouchableOpacity } from 'react-native';
import { useThemeColors } from '../../utils/theme';
import { Space, Radius, TypeStyle, HitTarget } from '../tokens';
import { ThemeColors } from '../../types';

interface SegmentOption<T extends string | number> {
  value: T;
  label: string;
  testID?: string;
}

interface SegmentedControlProps<T extends string | number> {
  options: SegmentOption<T>[];
  value: T;
  onValueChange: (value: T) => void;
  /** Allow wrapping for many options */
  wrap?: boolean;
}

export const SegmentedControl = <T extends string | number>({
  options,
  value,
  onValueChange,
  wrap = false,
}: SegmentedControlProps<T>) => {
  const { colors } = useThemeColors();
  const styles = useMemo(() => createStyles(colors), [colors]);

  return (
    <View style={[styles.container, wrap && styles.containerWrap]} accessibilityRole='radiogroup'>
      {options.map((option) => {
        const isActive = option.value === value;
        return (
          <TouchableOpacity
            key={String(option.value)}
            testID={option.testID}
            activeOpacity={0.85}
            style={[styles.segment, isActive && styles.segmentActive, !wrap && styles.segmentFlex]}
            onPress={() => onValueChange(option.value)}
            accessibilityLabel={option.label}
            accessibilityRole='radio'
            accessibilityState={{ checked: isActive }}
            aria-checked={isActive}
          >
            <View style={styles.optionContent}>
              {isActive && (
                <Text style={styles.check} aria-hidden>
                  ✓
                </Text>
              )}
              <Text style={[styles.label, isActive && styles.labelActive]}>{option.label}</Text>
            </View>
          </TouchableOpacity>
        );
      })}
    </View>
  );
};

// Pebble & Paper: a sunken well track; the selected option is a raised paper sheet with a
// small tonal lip and `text` ink — never a brighter colour. Every option reserves the same
// border space so selection never moves content.
const SEGMENT_LIP = 2;

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    container: {
      flexDirection: 'row',
      gap: Space.xs,
      padding: Space.xs,
      borderRadius: Radius.control + Space.xs,
      borderWidth: 1,
      borderColor: colors.line ?? colors.border,
      backgroundColor: colors.sunken ?? colors.surface,
    },
    containerWrap: {
      flexWrap: 'wrap',
    },
    segment: {
      backgroundColor: 'transparent',
      borderWidth: 1,
      borderBottomWidth: SEGMENT_LIP + 1,
      borderColor: 'transparent',
      borderRadius: Radius.control,
      paddingVertical: Space.sm,
      paddingHorizontal: Space.md,
      minWidth: HitTarget.min,
      alignItems: 'center',
      justifyContent: 'center',
      minHeight: HitTarget.min,
    },
    segmentFlex: {
      flex: 1,
    },
    segmentActive: {
      backgroundColor: colors.surface,
      borderColor: colors.line ?? colors.border,
      borderBottomColor: colors.lip ?? colors.border,
    },
    optionContent: {
      flexDirection: 'row',
      gap: Space.xs,
      alignItems: 'center',
      justifyContent: 'center',
    },
    check: { ...TypeStyle.buttonSm, color: colors.mossInk ?? colors.text },
    label: {
      flexShrink: 1,
      textAlign: 'center',
      ...TypeStyle.body,
      color: colors.textLight,
    },
    labelActive: {
      ...TypeStyle.buttonSm,
      color: colors.text,
    },
  });
