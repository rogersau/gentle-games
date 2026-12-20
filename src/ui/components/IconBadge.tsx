import React, { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { useThemeColors } from '../../utils/theme';
import { Lip, Radius } from '../tokens';
import { ThemeColors } from '../../types';

import { GamePicture } from './GamePicture';

type BadgeSize = 'sm' | 'md' | 'lg';

interface IconBadgeProps {
  /** Catalogue picture name or a supported legacy game symbol */
  icon: string;
  /** Background color for the badge circle */
  backgroundColor?: string;
  size?: BadgeSize;
  /** Whether to show decorative border */
  showBorder?: boolean;
  accessibilityLabel?: string;
}

const sizeMap: Record<BadgeSize, { container: number; pictureSize: number; borderWidth: number }> =
  {
    sm: { container: 36, pictureSize: 18, borderWidth: 1.5 },
    md: { container: 52, pictureSize: 28, borderWidth: 1.5 },
    lg: { container: 68, pictureSize: 38, borderWidth: 1.5 },
  };

export const IconBadge: React.FC<IconBadgeProps> = ({
  icon,
  backgroundColor,
  size = 'md',
  showBorder = true,
  accessibilityLabel,
}) => {
  const { colors } = useThemeColors();
  const styles = useMemo(
    () => createStyles(colors, size, backgroundColor, showBorder),
    [colors, size, backgroundColor, showBorder],
  );

  return (
    <View
      style={styles.outerRing}
      accessibilityLabel={accessibilityLabel}
      accessibilityRole='image'
    >
      <View style={styles.innerCircle}>
        <GamePicture name={icon} size={sizeMap[size].pictureSize} />
      </View>
    </View>
  );
};

const createStyles = (
  colors: ThemeColors,
  size: BadgeSize,
  backgroundColor: string | undefined,
  showBorder: boolean,
) => {
  const s = sizeMap[size];
  const bg = backgroundColor ?? colors.surface ?? colors.surfaceElevated;
  const ring = showBorder ? s.borderWidth : 0;

  return StyleSheet.create({
    // Pebble & Paper: a paper pebble with a solid hairline and tonal lip (no dashes, no shadow).
    outerRing: {
      width: s.container + ring * 2,
      height: s.container + (showBorder ? ring + Lip.width : 0),
      borderRadius: Radius.full,
      borderWidth: ring,
      borderColor: colors.line ?? colors.border,
      borderBottomWidth: showBorder ? Lip.width : 0,
      borderBottomColor: colors.lip ?? colors.border,
      alignItems: 'center',
      justifyContent: 'center',
      overflow: 'hidden',
    },
    innerCircle: {
      width: s.container,
      height: s.container,
      borderRadius: Radius.full,
      backgroundColor: bg,
      alignItems: 'center',
      justifyContent: 'center',
    },
  });
};
