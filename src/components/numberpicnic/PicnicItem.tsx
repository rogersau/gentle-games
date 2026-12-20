import { GamePicture } from '../../ui/components/GamePicture';
import React, { useEffect, useRef, useMemo } from 'react';
import { Animated, TouchableOpacity, StyleSheet, View, ViewStyle, Easing } from 'react-native';
import { Lip, Radius, Space } from '../../ui/tokens';
import type { ThemeColors } from '../../types';
import { useThemeColors } from '../../utils/theme';
import { useAnimationEnabled } from '../../ui/animations';

interface PicnicItemProps {
  emoji: string;
  onPress: () => void;
  isAnimating: boolean;
  onAnimationComplete?: () => void;
  style?: ViewStyle;
  accessible?: boolean;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  testID?: string;
}

export const PicnicItem: React.FC<PicnicItemProps> = ({
  emoji,
  onPress,
  isAnimating,
  onAnimationComplete,
  style,
  accessible = true,
  accessibilityLabel,
  accessibilityHint,
  testID,
}) => {
  const animationsEnabled = useAnimationEnabled();
  const { colors } = useThemeColors();
  const themed = useMemo(() => createThemedStyles(colors), [colors]);
  const scaleAnim = useRef(new Animated.Value(1)).current;
  const translateY = useRef(new Animated.Value(0)).current;
  const opacity = useRef(new Animated.Value(1)).current;

  const handlePress = () => {
    if (isAnimating) return;
    onPress();
  };

  useEffect(() => {
    if (isAnimating) {
      const duration = animationsEnabled ? 300 : 50;

      Animated.parallel([
        Animated.timing(scaleAnim, {
          toValue: 0,
          duration,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(translateY, {
          toValue: -50,
          duration,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(opacity, {
          toValue: 0,
          duration,
          useNativeDriver: true,
        }),
      ]).start(() => {
        // Reset for next use
        scaleAnim.setValue(1);
        translateY.setValue(0);
        opacity.setValue(1);
        onAnimationComplete?.();
      });
    }
  }, [isAnimating, animationsEnabled, onAnimationComplete, opacity, scaleAnim, translateY]);

  const animatedStyle = useMemo(
    () => ({
      transform: [{ scale: scaleAnim }, { translateY }],
      opacity,
    }),
    [scaleAnim, translateY, opacity],
  );

  return (
    <TouchableOpacity
      onPress={handlePress}
      activeOpacity={0.7}
      disabled={isAnimating}
      accessible={accessible}
      accessibilityLabel={accessibilityLabel || emoji}
      accessibilityRole='button'
      accessibilityHint={accessibilityHint}
      testID={testID}
    >
      <Animated.View style={[styles.container, themed.tile, animatedStyle, style]}>
        <GamePicture name={emoji} size={36} />
      </Animated.View>
    </TouchableOpacity>
  );
};

interface PicnicItemPlaceholderProps {
  style?: ViewStyle;
}

export const PicnicItemPlaceholder: React.FC<PicnicItemPlaceholderProps> = ({ style }) => {
  const { colors } = useThemeColors();
  const themed = useMemo(() => createThemedStyles(colors), [colors]);
  return (
    <View style={[styles.container, styles.placeholder, themed.placeholder, style]}>
      <View style={[styles.placeholderInner, themed.placeholderInner]} />
    </View>
  );
};

// Paper tiles with a solid tonal lip; empty spots are quiet dashed wells (no black tints).
const createThemedStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    tile: {
      backgroundColor: colors.surface,
      borderColor: colors.line ?? colors.border,
      borderBottomColor: colors.lip ?? colors.border,
    },
    placeholder: {
      backgroundColor: colors.sunken ?? colors.surfaceGame,
      borderColor: colors.line ?? colors.border,
    },
    placeholderInner: {
      backgroundColor: colors.lip ?? colors.border,
    },
  });

const styles = StyleSheet.create({
  container: {
    width: 56,
    height: 56,
    justifyContent: 'center',
    alignItems: 'center',
    margin: Space.xs,
    borderRadius: Radius.control,
    borderWidth: 1.5,
    borderBottomWidth: Lip.width,
  },
  placeholder: {
    borderBottomWidth: 1.5,
    borderStyle: 'dashed',
  },
  placeholderInner: {
    width: 24,
    height: 24,
    borderRadius: Radius.full,
    opacity: 0.6,
  },
});
