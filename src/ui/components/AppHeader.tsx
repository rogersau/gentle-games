import React from 'react';
import { StyleSheet, View, Text, Pressable, ViewStyle } from 'react-native';
import { useMemo } from 'react';
import { useThemeColors } from '../../utils/theme';
import { Space, Radius, TypeStyle, HitTarget, tonalLip } from '../tokens';
import { ThemeColors } from '../../types';
import { useTranslation } from 'react-i18next';

interface AppHeaderProps {
  title: string;
  /** Show back button. Provide onBack handler. */
  onBack?: () => void;
  /** Custom back label (default: "← Back") */
  backLabel?: string;
  /** Right-side action */
  rightAction?: React.ReactNode;
  /** Additional container style */
  style?: ViewStyle;
}

const HEADER_TOUCH_SLOP = { top: 8, bottom: 8, left: 8, right: 8 };
const HEADER_PRESS_RETENTION = { top: 12, bottom: 12, left: 12, right: 12 };

export const AppHeader: React.FC<AppHeaderProps> = ({
  title,
  onBack,
  backLabel,
  rightAction,
  style,
}) => {
  const { colors } = useThemeColors();
  const { t } = useTranslation();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const lipColor = colors.lip ?? colors.border;

  const displayedBackLabel = backLabel ?? t('common.back');

  return (
    <View style={[styles.container, style]}>
      {onBack ? (
        <Pressable
          style={({ pressed }) => [styles.backButton, tonalLip(lipColor, pressed)]}
          onPress={onBack}
          accessibilityLabel={t('common.back')}
          accessibilityRole='button'
          hitSlop={HEADER_TOUCH_SLOP}
          pressRetentionOffset={HEADER_PRESS_RETENTION}
        >
          <Text style={styles.backText}>{displayedBackLabel}</Text>
        </Pressable>
      ) : (
        <View style={styles.placeholder} />
      )}

      <Text
        style={styles.title}
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.75}
        accessibilityRole='header'
      >
        {title}
      </Text>

      {rightAction ? (
        <View style={styles.rightSlot}>{rightAction}</View>
      ) : (
        <View style={styles.placeholder} />
      )}
    </View>
  );
};

// Pebble & Paper header: paper background, hairline divider, Back pill on the top-left.
const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    container: {
      minHeight: 72,
      flexShrink: 0,
      paddingHorizontal: Space.base,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      borderBottomWidth: 1,
      borderBottomColor: colors.line ?? colors.borderSubtle ?? colors.border,
      backgroundColor: colors.background,
    },
    backButton: {
      minWidth: 72,
      minHeight: HitTarget.button,
      borderRadius: Radius.full,
      borderWidth: 1.5,
      borderColor: colors.line ?? colors.border,
      backgroundColor: colors.surface,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: Space.md,
    },
    backText: {
      ...TypeStyle.buttonSm,
      color: colors.text,
    },
    title: {
      ...TypeStyle.title,
      color: colors.text,
      flex: 1,
      textAlign: 'center',
      marginHorizontal: Space.xs,
    },
    placeholder: {
      minWidth: 72,
    },
    rightSlot: {
      minWidth: 72,
      alignItems: 'flex-end',
    },
  });
