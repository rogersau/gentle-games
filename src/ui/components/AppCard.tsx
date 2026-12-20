import React, { useMemo } from 'react';
import { AccessibilityState, Pressable, StyleSheet, View, ViewStyle } from 'react-native';
import { useThemeColors } from '../../utils/theme';
import { Space, Radius, tonalLip } from '../tokens';
import { ThemeColors } from '../../types';

type CardVariant = 'default' | 'elevated' | 'outlined';

interface AppCardProps {
  children: React.ReactNode;
  /** If provided, card is pressable */
  onPress?: () => void;
  /** Visual variant */
  variant?: CardVariant;
  /** Additional container style */
  style?: ViewStyle;
  /**
   * @deprecated Kept for API compatibility only. Pebble & Paper has no coloured accent
   * stripes or borders, so this value is intentionally not rendered.
   */
  accentColor?: string;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  accessibilityState?: AccessibilityState;
  disabled?: boolean;
  testID?: string;
}

/**
 * Pebble & Paper sheet: flat `surface` paper, 1px hairline, solid tonal lip.
 * `outlined` is a flat, lip-less sheet outline for quieter groupings.
 */
export const AppCard: React.FC<AppCardProps> = ({
  children,
  onPress,
  variant = 'default',
  style,
  accessibilityLabel,
  accessibilityHint,
  accessibilityState,
  disabled = false,
  testID,
}) => {
  const { colors } = useThemeColors();
  const styles = useMemo(() => createStyles(colors, variant), [colors, variant]);
  const lipColor = colors.lip ?? colors.border;
  const hasLip = variant !== 'outlined';
  const flatStyle = StyleSheet.flatten(style);
  const baseMarginBottom = typeof flatStyle?.marginBottom === 'number' ? flatStyle.marginBottom : 0;

  const renderSheet = (pressed: boolean) => (
    <View
      style={[
        styles.card,
        style,
        hasLip ? tonalLip(lipColor, pressed && !disabled, baseMarginBottom) : null,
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

const createStyles = (colors: ThemeColors, variant: CardVariant) =>
  StyleSheet.create({
    card: {
      backgroundColor: variant === 'outlined' ? 'transparent' : colors.surface,
      borderRadius: Radius.card,
      padding: Space.lg,
      borderWidth: variant === 'outlined' ? 1.5 : 1,
      borderColor: colors.line ?? colors.border,
    },
    disabled: { opacity: 0.55 },
  });
