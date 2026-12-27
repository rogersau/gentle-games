import React, { useState } from 'react';
import { Image, ImageSourcePropType, StyleSheet, View, ViewStyle } from 'react-native';
import type { GameId } from '../../games/registry';
import { useThemeColors } from '../../utils/theme';

interface GameArtworkProps {
  gameId: GameId;
  size?: number;
  fallbackColor?: string;
  style?: ViewStyle;
  testID?: string;
}

// Soft Matte Gouache icons (see src/assets/game-icons/README.md). One per game.
const GAME_ARTWORK: Record<GameId, ImageSourcePropType> = {
  'memory-snap': require('../../assets/game-icons/memory-snap.png'),
  drawing: require('../../assets/game-icons/drawing.png'),
  'coloring-in': require('../../assets/game-icons/coloring-in.png'),
  'glitter-fall': require('../../assets/game-icons/glitter-fall.png'),
  'bubble-pop': require('../../assets/game-icons/bubble-pop.png'),
  'category-match': require('../../assets/game-icons/category-match.png'),
  'keepy-uppy': require('../../assets/game-icons/keepy-uppy.png'),
  'breathing-garden': require('../../assets/game-icons/breathing-garden.png'),
  'pattern-train': require('../../assets/game-icons/pattern-train.png'),
  'number-picnic': require('../../assets/game-icons/number-picnic.png'),
  'domino-trail': require('../../assets/game-icons/domino-trail.png'),
  'zen-sand': require('../../assets/game-icons/zen-sand.png'),
  'soft-chimes': require('../../assets/game-icons/soft-chimes.png'),
  'shape-tray': require('../../assets/game-icons/shape-tray.png'),
  'paper-world': require('../../assets/game-icons/paper-world.png'),
  'garden-stream': require('../../assets/game-icons/garden-stream.png'),
  'quiet-shadows': require('../../assets/game-icons/quiet-shadows.png'),
  'star-dots': require('../../assets/game-icons/star-dots.png'),
  'little-garden': require('../../assets/game-icons/little-garden.png'),
  'little-to-big': require('../../assets/game-icons/little-to-big.png'),
};

/**
 * Organic pebble masks: each corner radius is a fraction of the artwork size
 * [topLeft, topRight, bottomRight, bottomLeft]. Slightly uneven and unique per game
 * so every icon reads like its own smooth river stone (DESIGN.md → Shape).
 */
const PEBBLE_CORNERS: Record<GameId, readonly [number, number, number, number]> = {
  'memory-snap': [0.46, 0.4, 0.44, 0.38],
  drawing: [0.4, 0.46, 0.38, 0.44],
  'coloring-in': [0.44, 0.38, 0.46, 0.42],
  'glitter-fall': [0.38, 0.44, 0.42, 0.46],
  'bubble-pop': [0.48, 0.42, 0.4, 0.44],
  'category-match': [0.42, 0.48, 0.44, 0.38],
  'keepy-uppy': [0.4, 0.42, 0.48, 0.44],
  'breathing-garden': [0.46, 0.44, 0.38, 0.42],
  'pattern-train': [0.38, 0.42, 0.44, 0.48],
  'number-picnic': [0.44, 0.46, 0.4, 0.38],
  'domino-trail': [0.42, 0.38, 0.46, 0.44],
  'zen-sand': [0.46, 0.38, 0.42, 0.46],
  'soft-chimes': [0.38, 0.46, 0.44, 0.4],
  'shape-tray': [0.44, 0.42, 0.38, 0.46],
  'paper-world': [0.42, 0.46, 0.44, 0.38],
  'garden-stream': [0.4, 0.44, 0.46, 0.38],
  'quiet-shadows': [0.44, 0.4, 0.46, 0.38],
  'star-dots': [0.46, 0.42, 0.38, 0.44],
  'little-garden': [0.44, 0.38, 0.42, 0.48],
  'little-to-big': [0.38, 0.44, 0.48, 0.42],
};

const DEFAULT_CORNERS = [0.44, 0.42, 0.44, 0.42] as const;

/** Dusk: bright daylight gouache sits ~88% so it reads as a calm lit stone, not a sticker. */
const DUSK_ARTWORK_OPACITY = 0.88;
/** Stone: a soft paper veil lowers saturation for colour-sensitive play. */
const STONE_VEIL_OPACITY = 0.32;

const pebbleRadii = (gameId: GameId, size: number): ViewStyle => {
  const [tl, tr, br, bl] = PEBBLE_CORNERS[gameId] ?? DEFAULT_CORNERS;
  return {
    borderTopLeftRadius: Math.round(size * tl),
    borderTopRightRadius: Math.round(size * tr),
    borderBottomRightRadius: Math.round(size * br),
    borderBottomLeftRadius: Math.round(size * bl),
  };
};

export const GameArtwork: React.FC<GameArtworkProps> = ({
  gameId,
  size = 64,
  fallbackColor,
  style,
  testID = `game-artwork-${gameId}`,
}) => {
  const { colors, resolvedMode } = useThemeColors();
  const [loadFailed, setLoadFailed] = useState(false);
  const source = GAME_ARTWORK[gameId];
  const radii = pebbleRadii(gameId, size);

  if (!source || loadFailed) {
    return (
      <View
        style={[
          styles.pebble,
          radii,
          {
            width: size,
            height: size,
            backgroundColor: fallbackColor ?? colors.sunken ?? colors.surface,
          },
          style,
        ]}
        testID={loadFailed ? `${testID}-fallback` : testID}
        pointerEvents='none'
      />
    );
  }

  const isDusk = resolvedMode === 'dark';
  const isStone = resolvedMode === 'stone';

  return (
    <View
      style={[
        styles.pebble,
        radii,
        { width: size, height: size, backgroundColor: colors.sunken ?? colors.surface },
        style,
      ]}
      pointerEvents='none'
    >
      <Image
        source={source}
        style={[styles.image, { width: size, height: size }, isDusk && styles.duskImage]}
        resizeMode='cover'
        fadeDuration={0}
        accessible={false}
        testID={testID}
        onError={() => setLoadFailed(true)}
      />
      {isStone ? (
        <View
          style={[
            StyleSheet.absoluteFill,
            styles.stoneVeil,
            { backgroundColor: colors.surface ?? colors.background },
          ]}
        />
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  pebble: {
    overflow: 'hidden',
    flexShrink: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  image: {
    flexShrink: 0,
  },
  duskImage: {
    opacity: DUSK_ARTWORK_OPACITY,
  },
  stoneVeil: {
    opacity: STONE_VEIL_OPACITY,
  },
});
