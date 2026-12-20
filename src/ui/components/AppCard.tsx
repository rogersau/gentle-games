import React, { useMemo } from 'react';
import { AccessibilityState, Pressable, StyleSheet, View, ViewStyle } from 'react-native';
import { useThemeColors } from '../../utils/theme';
import { Space, Radius, tonalLip } from '../tokens';
import { ThemeColors } from '../../types';

type CardVariant = 'default' | 'elevated';

interface AppCardProps {
  children: React.ReactNode;
  /** If provided, card is pressable */
  onPress?: () => void;
  /** Visual variant */
  variant?: CardVariant;
  /** Additional container style */
  style?: ViewStyle;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  accessibilityState?: AccessibilityState;
  disabled?: boolean;
  testID?: string;
}

/**
 * Pebble & Paper sheet: flat `surface` paper, 1px hairline, solid tonal lip.
 */
export const AppCard: React.FC<AppCardProps> = ({
  children,
  onPress,
  style,
  accessibilityLabel,
  accessibilityHint,
  accessibilityState,
  disabled = false,
  testID,
}) => {
  const { colors } = useThemeColors();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const lipColor = colors.lip ?? colors.border;
  const flatStyle = StyleSheet.flatten(style);
  const baseMarginBottom = typeof flatStyle?.marginBottom === 'number' ? flatStyle.marginBottom : 0;

  const renderSheet = (pressed: boolean) => (
    <View
      style={[
        styles.card,
        style,
        tonalLip(lipColor, pressed && !disabled, baseMarginBottom),
        disabled && styles.disabled,
      ]}
      testID={testID}
    >
      {children}
    </View>
  );

  if (onPress) {
    return (
      <Pressable
        onPress={onPress}
        disabled={disabled}
        accessibilityLabel={accessibilityLabel}
        accessibilityRole='button'
        accessibilityHint={accessibilityHint}
        accessibilityState={{ ...accessibilityState, disabled }}
      >
        {({ pressed }) => renderSheet(pressed)}
      </Pressable>
    );
  }

  return renderSheet(false);
};

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    card: {
      backgroundColor: colors.surface,
      borderRadius: Radius.card,
      padding: Space.lg,
      borderWidth: 1,
      borderColor: colors.line ?? colors.border,
    },
    disabled: { opacity: 0.55 },
  });
