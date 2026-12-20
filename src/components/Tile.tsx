import React from 'react';
import { Pressable, Text, StyleSheet, Animated, Platform, View } from 'react-native';
import { GamePicture } from '../ui/components/GamePicture';
import { ThemeColors, Tile as TileType } from '../types';
import { useReducedMotion, useThemeColors } from '../utils/theme';
import { Lip, Radius, Space } from '../ui/tokens';
import { FontFamily } from '../ui/fonts';
import { useTranslation } from 'react-i18next';

interface TileProps {
  tile: TileType;
  onPress: () => void;
  size: number;
  position: number;
  locked?: boolean;
  isMismatch?: boolean;
}

const TileComponent: React.FC<TileProps> = ({
  tile,
  onPress,
  size,
  position,
  locked,
  isMismatch,
}) => {
  const animationsEnabled = !useReducedMotion();
  const { colors } = useThemeColors();
  const { t } = useTranslation();
  const translate = t as unknown as (key: string, options?: Record<string, unknown>) => string;
  const styles = React.useMemo(() => createStyles(colors), [colors]);
  const [scaleAnim] = React.useState(() => new Animated.Value(1));
  const isFaceUp = tile.isFlipped || tile.isMatched;
  const wasFaceUp = React.useRef(isFaceUp);
  const disabled = Boolean(locked || (isFaceUp && !isMismatch));

  React.useEffect(() => {
    const changed = wasFaceUp.current !== isFaceUp;
    wasFaceUp.current = isFaceUp;
    if (!animationsEnabled || !changed) {
      scaleAnim.setValue(1);
      return;
    }
    scaleAnim.setValue(0.95);
    const animation = Animated.timing(scaleAnim, {
      toValue: 1,
      duration: 160,
      useNativeDriver: Platform.OS !== 'web',
    });
    animation.start();
    return () => animation.stop();
  }, [isFaceUp, animationsEnabled, scaleAnim]);

  const tileStyle = tile.isMatched
    ? styles.tileMatched
    : isFaceUp
      ? styles.tileFaceUp
      : styles.tileFaceDown;

  const value = tile.name
    ? translate('games.memorySnap.cardValues.' + tile.name, { defaultValue: tile.name })
    : tile.value;
  const accessibilityLabel = tile.isMatched
    ? t('games.memorySnap.tileMatched', { position, value })
    : isFaceUp
      ? t('games.memorySnap.tileFaceUp', { position, value })
      : t('games.memorySnap.tileFaceDown', { position });
  const accessibilityHint = isMismatch
    ? t('games.memorySnap.tileDismissHint')
    : disabled
      ? undefined
      : t('games.memorySnap.tileFlipHint');

  const pictureSize = Math.max(16, Math.floor(size * 0.64));
  const markWidth = Math.max(10, Math.round(size * 0.26));
  const raised = !tile.isMatched;
  const badgeSize = Math.max(18, Math.min(24, Math.round(size * 0.3)));

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={[styles.container, { width: size, height: size }]}
      hitSlop={4}
      accessibilityRole='button'
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled }}
    >
      {({ pressed }) => {
        // Press = sink: the face moves 2px down into its 3px lip, the tile's box never moves.
        const sunk = pressed && raised && !disabled;
        return (
          <Animated.View
            style={[
              styles.tile,
              tileStyle,
              isMismatch && styles.tileMismatch,
              sunk && {
                marginTop: Lip.pressSink,
                height: size - Lip.pressSink,
                borderBottomWidth: Lip.pressedWidth,
              },
              { transform: [{ scale: scaleAnim }] },
            ]}
            accessibilityElementsHidden
            importantForAccessibility='no-hide-descendants'
            aria-hidden
          >
            {isFaceUp ? (
              <GamePicture name={tile.name ?? tile.value} size={pictureSize} />
            ) : (
              // A quiet painted pebble instead of a loud question mark.
              <View
                style={[
                  styles.pebbleMark,
                  {
                    width: markWidth,
                    height: Math.round(markWidth * 0.8),
                    borderRadius: markWidth / 2,
                  },
                ]}
              />
            )}
            {tile.isMatched ? (
              <View style={[styles.matchBadge, { width: badgeSize, height: badgeSize }]}>
                <Text allowFontScaling={false} style={styles.matchMark}>
                  ✓
                </Text>
              </View>
            ) : null}
          </Animated.View>
        );
      }}
    </Pressable>
  );
};

export const Tile = React.memo(TileComponent);

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    container: { margin: Space.xs },
    tile: {
      width: '100%',
      height: '100%',
      borderRadius: Radius.control,
      justifyContent: 'center',
      alignItems: 'center',
      overflow: 'hidden',
    },
    // Face down: a warm painted card back (dusk tint) with a hairline and a solid tonal lip.
    tileFaceDown: {
      backgroundColor: colors.cardBack ?? colors.surface,
      borderWidth: 1,
      borderColor: colors.line ?? colors.border,
      borderBottomWidth: Lip.width,
      borderBottomColor: colors.lip ?? colors.border,
    },
    // Face up: a clean paper sheet framing the gouache picture with generous space.
    tileFaceUp: {
      backgroundColor: colors.cardFront ?? colors.surface,
      borderWidth: 1,
      borderColor: colors.line ?? colors.border,
      borderBottomWidth: Lip.width,
      borderBottomColor: colors.lip ?? colors.border,
    },
    // Matched: settles flat into calm moss with a 2px moss-ink ring and tick.
    tileMatched: {
      backgroundColor: colors.moss ?? colors.sage ?? colors.matched,
      borderWidth: 2,
      borderColor: colors.mossInk ?? colors.sageInk ?? colors.text,
    },
    // Not a pair: a gentle dim on a neutral paper edge. Never red or peach.
    tileMismatch: {
      opacity: 0.65,
      borderColor: colors.line ?? colors.border,
      borderBottomColor: colors.lip ?? colors.border,
    },
    pebbleMark: {
      backgroundColor: colors.duskInk ?? colors.lavenderInk ?? colors.textLight ?? colors.text,
      opacity: 0.22,
    },
    matchBadge: {
      position: 'absolute',
      top: Space.xs,
      right: Space.xs,
      borderRadius: Radius.full,
      backgroundColor: colors.surface ?? colors.cardFront,
      alignItems: 'center',
      justifyContent: 'center',
    },
    matchMark: {
      color: colors.mossInk ?? colors.sageInk ?? colors.text,
      fontFamily: FontFamily.semiBold,
      fontSize: 15,
      lineHeight: 18,
    },
  });
