import React, { useMemo } from 'react';
import {
  AccessibilityState,
  AccessibilityRole,
  StyleSheet,
  Text,
  Pressable,
  Animated,
  ViewStyle,
  TextStyle,
} from 'react-native';
import { useThemeColors } from '../../utils/theme';
import { useScalePress } from '../animations';
import { Space, Radius, TypeStyle, HitTarget, tonalLip } from '../tokens';
import { ThemeColors } from '../../types';
import { ControlIcon, ControlIconName } from './ControlIcon';

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
type ButtonSize = 'sm' | 'md' | 'lg';
const BUTTON_TOUCH_SLOP = { top: 6, bottom: 6, left: 6, right: 6 };
const BUTTON_PRESS_RETENTION = { top: 12, bottom: 12, left: 12, right: 12 };

interface AppButtonProps {
  label: string;
  icon?: ControlIconName;
  onPress: () => void;
  variant?: ButtonVariant;
  size?: ButtonSize;
  disabled?: boolean;
  disabledLabel?: string;
  fullWidth?: boolean;
  style?: ViewStyle;
  textStyle?: TextStyle;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  accessibilityState?: AccessibilityState;
  accessibilityRole?: AccessibilityRole;
  'aria-checked'?: boolean | 'mixed';
  testID?: string;
}

/**
 * Pebble & Paper pill button. Flat paper face with a solid 3px tonal lip that the face
 * sinks 2px into when pressed. No shadows, no bounce.
 */
export const AppButton: React.FC<AppButtonProps> = ({
  label,
  icon,
  onPress,
  variant = 'primary',
  size = 'md',
  disabled = false,
  disabledLabel,
  fullWidth = false,
  style,
  textStyle,
  accessibilityLabel,
  accessibilityHint,
  accessibilityState,
  accessibilityRole = 'button',
  'aria-checked': ariaChecked,
  testID,
}) => {
  const { colors } = useThemeColors();
  const { scale, onPressIn, onPressOut } = useScalePress();
  const palette = useMemo(() => resolveVariant(colors, variant), [colors, variant]);
  const styles = useMemo(() => createStyles(colors, palette, size), [colors, palette, size]);

  const displayedLabel = disabled ? (disabledLabel ?? label) : label;
  const iconMetrics = iconSizeMap[size];
  const inkColor = disabled ? colors.textLight : palette.text;
  const flatStyle = StyleSheet.flatten(style);
  const baseMarginBottom = typeof flatStyle?.marginBottom === 'number' ? flatStyle.marginBottom : 0;

  return (
    <Animated.View style={{ transform: [{ scale }], alignSelf: fullWidth ? 'stretch' : 'auto' }}>
      <Pressable
        style={({ pressed }) => [
          styles.button,
          fullWidth && styles.fullWidth,
          style,
          // Lip after the caller style so the press sink always compensates its margin.
          palette.lip ? tonalLip(palette.lip, pressed && !disabled, baseMarginBottom) : null,
          disabled && styles.disabled,
          pressed && !disabled && variant === 'ghost' ? styles.ghostPressed : null,
        ]}
        onPress={onPress}
        onPressIn={onPressIn}
        onPressOut={onPressOut}
        disabled={disabled}
        hitSlop={BUTTON_TOUCH_SLOP}
        pressRetentionOffset={BUTTON_PRESS_RETENTION}
        accessibilityLabel={
          disabled && disabledLabel ? displayedLabel : (accessibilityLabel ?? label)
        }
        accessibilityRole={accessibilityRole}
        accessibilityHint={accessibilityHint}
        accessibilityState={{ ...accessibilityState, disabled }}
        aria-checked={ariaChecked}
        aria-expanded={accessibilityState?.expanded}
        testID={testID}
      >
        {icon ? (
          <ControlIcon
            name={icon}
            color={inkColor}
            size={iconMetrics.size}
            strokeWidth={iconMetrics.strokeWidth}
          />
        ) : null}
        <Text style={[styles.label, textStyle, disabled && { color: colors.textLight }]}>
          {displayedLabel}
        </Text>
      </Pressable>
    </Animated.View>
  );
};

interface VariantPalette {
  bg: string;
  text: string;
  border: string;
  borderWidth: number;
  /** Tonal lip colour, or null for flat (quiet) buttons. */
  lip: string | null;
}

const resolveVariant = (colors: ThemeColors, variant: ButtonVariant): VariantPalette => {
  const line = colors.line ?? colors.border;
  const lip = colors.lip ?? colors.border;

  switch (variant) {
    case 'primary':
      return {
        bg: colors.action ?? colors.primary,
        text: colors.actionInk ?? colors.text,
        border: colors.actionLip ?? colors.action ?? colors.primary,
        borderWidth: 0,
        lip: colors.actionLip ?? lip,
      };
    case 'secondary':
      return {
        bg: colors.surface,
        text: colors.text,
        border: line,
        borderWidth: 1.5,
        lip,
      };
    case 'danger':
      // Soft clay — never a harsh red.
      return {
        bg: colors.clay ?? colors.peach ?? colors.surface,
        text: colors.clayInk ?? colors.peachInk ?? colors.text,
        border: colors.clay ?? colors.peach ?? line,
        borderWidth: 0,
        lip,
      };
    case 'ghost':
    default:
      return {
        bg: 'transparent',
        text: colors.text,
        border: 'transparent',
        borderWidth: 0,
        lip: null,
      };
  }
};

const iconSizeMap: Record<ButtonSize, { size: number; strokeWidth: number }> = {
  sm: { size: 20, strokeWidth: 1.8 },
  md: { size: 22, strokeWidth: 2 },
  lg: { size: 26, strokeWidth: 2.3 },
};

const sizeMap = {
  sm: { paddingVertical: Space.sm, paddingHorizontal: Space.base, minHeight: HitTarget.min },
  md: { paddingVertical: Space.md, paddingHorizontal: Space.xl, minHeight: HitTarget.button },
  lg: {
    paddingVertical: Space.base,
    paddingHorizontal: Space['2xl'],
    minHeight: HitTarget.comfortable + 4,
  },
};

const createStyles = (colors: ThemeColors, v: VariantPalette, size: ButtonSize) => {
  const sizeValues = sizeMap[size];
  const labelType =
    size === 'sm'
      ? TypeStyle.buttonSm
      : size === 'lg'
        ? { ...TypeStyle.button, fontSize: 18, lineHeight: 24 }
        : TypeStyle.button;

  return StyleSheet.create({
    button: {
      backgroundColor: v.bg,
      borderRadius: Radius.full,
      borderWidth: v.borderWidth,
      borderColor: v.border,
      flexDirection: 'row',
      gap: Space.sm,
      alignItems: 'center',
      justifyContent: 'center',
      ...sizeValues,
    },
    label: {
      ...labelType,
      color: v.text,
      textAlign: 'center',
      flexShrink: 1,
    },
    // Disabled: textLight ink on flat sunken, no lip (DESIGN.md → Feedback and states).
    disabled: {
      backgroundColor: colors.sunken ?? colors.surface,
      borderColor: colors.line ?? colors.border,
      borderWidth: 1.5,
      borderBottomWidth: 1.5,
    },
    ghostPressed: {
      backgroundColor: colors.sunken ?? colors.surface,
    },
    fullWidth: {
      width: '100%',
    },
  });
};
