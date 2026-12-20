import React from 'react';
import { AccessibilityState, Pressable, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { useThemeColors } from '../../utils/theme';
import { HitTarget, Radius, Space, TypeStyle, tonalLip } from '../tokens';
import { GameArtwork } from './GameArtwork';
import { useTranslation } from 'react-i18next';
import type { GameId } from '../../games/registry';

interface GameCardProps {
  gameId: GameId;
  title: string;
  description: string;
  onPress: () => void;
  artworkSize?: number;
  /** Show the description under the title. Off by default: Home tiles stay calm and short. */
  showDescription?: boolean;
  style?: ViewStyle;
  accessibilityState?: AccessibilityState;
  disabled?: boolean;
  testID?: string;
}

/**
 * Pebble & Paper Home tile: a warm paper sheet with a hairline and a solid tonal lip.
 * Only the gouache pebble carries colour. Presses sink 2px into the lip.
 */
export const GameCard: React.FC<GameCardProps> = ({
  gameId,
  title,
  description,
  onPress,
  artworkSize = 90,
  showDescription = false,
  style,
  accessibilityState,
  disabled,
  testID,
}) => {
  const { colors } = useThemeColors();
  const { t } = useTranslation();
  const line = colors.line ?? colors.border;
  const lip = colors.lip ?? colors.border;
  const flatStyle = StyleSheet.flatten(style);
  const baseMarginBottom = typeof flatStyle?.marginBottom === 'number' ? flatStyle.marginBottom : 0;

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.card,
        {
          backgroundColor: colors.surface,
          borderColor: line,
        },
        style,
        tonalLip(lip, pressed && !disabled, baseMarginBottom),
        disabled && styles.disabled,
      ]}
      accessibilityLabel={t('accessibility.gameCardLabel', { title, description })}
      accessibilityHint={t('accessibility.gameCardHint')}
      accessibilityRole='button'
      accessibilityState={{ ...accessibilityState, disabled }}
      disabled={disabled}
      testID={testID}
    >
      <GameArtwork gameId={gameId} size={artworkSize} />
      <View style={styles.textBlock}>
        <Text style={[TypeStyle.label, styles.title, { color: colors.text }]}>{title}</Text>
        {showDescription ? (
          <Text style={[TypeStyle.helper, styles.description, { color: colors.textLight }]}>
            {description}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
};

const styles = StyleSheet.create({
  card: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: Space.md,
    borderRadius: Radius.tile,
    borderWidth: 1,
    paddingTop: Space.base,
    paddingBottom: Space.md,
    paddingHorizontal: Space.md,
    minHeight: HitTarget.comfortable * 2,
    flex: 1,
  },
  textBlock: {
    alignItems: 'center',
    gap: Space.xxs,
  },
  title: { textAlign: 'center' },
  description: { textAlign: 'center' },
  disabled: { opacity: 0.55 },
});
