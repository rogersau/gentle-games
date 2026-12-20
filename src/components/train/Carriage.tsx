import { GamePicture } from '../../ui/components/GamePicture';
import React from 'react';
import { View, StyleSheet, Text } from 'react-native';
import { useThemeColors } from '../../utils/theme';
import { FontFamily } from '../../ui/fonts';
import { Lip } from '../../ui/tokens';

interface CarriageProps {
  content?: string;
  size?: number;
  color?: string;
  isMissing?: boolean;
  isHighlighted?: boolean;
}

/**
 * Pebble & Paper carriage: a rounded paper sheet with a solid tonal lip, resting on two soft
 * matte wheels. The missing slot is an empty dashed clay outline; a highlighted carriage
 * settles into the calm moss pair. No strokes on the art, no shadows.
 */
export const Carriage: React.FC<CarriageProps> = ({
  content,
  size = 56,
  color,
  isMissing = false,
  isHighlighted = false,
}) => {
  const { colors } = useThemeColors();
  const height = size * 0.8;
  const wheel = Math.max(6, Math.round(size * 0.15));
  const inset = Math.max(2, Math.round(size * 0.05));
  const bodyHeight = height - wheel / 2 - 1;
  const radius = Math.max(8, Math.round(size * 0.2));
  const wheelOffset = Math.round(size * 0.24);

  const line = colors.line ?? colors.border;
  const lip = colors.lip ?? colors.border;
  const mossFill = colors.moss ?? colors.sage ?? colors.surface ?? colors.primary;
  const mossInk = colors.mossInk ?? colors.sageInk ?? colors.text ?? colors.textLight;
  const clayInk = colors.clayInk ?? colors.peachInk ?? colors.textLight ?? colors.secondary;
  const sheet = colors.surface ?? colors.cardFront ?? colors.surfaceGame ?? colors.background;
  const wheelFill = colors.textLight ?? colors.outline ?? colors.text;

  const bodyStyle = isMissing
    ? {
        backgroundColor: 'transparent',
        borderWidth: 2,
        borderStyle: 'dashed' as const,
        borderColor: clayInk,
        opacity: 0.85,
      }
    : isHighlighted
      ? { backgroundColor: mossFill, borderWidth: 2, borderColor: mossInk }
      : {
          backgroundColor: sheet,
          borderWidth: 1,
          borderColor: color ?? line,
          borderBottomWidth: Lip.width,
          borderBottomColor: lip,
        };

  return (
    <View style={[styles.container, { width: size, height }]}>
      <View
        style={[
          styles.body,
          {
            left: inset,
            right: inset,
            height: bodyHeight,
            borderRadius: radius,
          },
          bodyStyle,
        ]}
      >
        {content ? (
          content === '?' ? (
            <Text
              allowFontScaling={false}
              style={[styles.contentText, { fontSize: Math.max(15, size * 0.36), color: clayInk }]}
            >
              ?
            </Text>
          ) : (
            <GamePicture
              name={content}
              size={Math.round(Math.min(size * 0.56, bodyHeight * 0.78))}
            />
          )
        ) : null}
      </View>
      {/* Soft coupling between carriages */}
      <View
        style={[
          styles.coupling,
          { top: bodyHeight / 2 - 1.5, width: inset + 1, backgroundColor: lip },
        ]}
      />
      {(['left', 'right'] as const).map((side) => (
        <View
          key={side}
          style={[
            styles.wheel,
            {
              width: wheel,
              height: wheel,
              borderRadius: wheel / 2,
              backgroundColor: wheelFill,
            },
            side === 'left' ? { left: wheelOffset } : { right: wheelOffset },
          ]}
        />
      ))}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    position: 'relative',
  },
  body: {
    position: 'absolute',
    top: 0,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  coupling: {
    position: 'absolute',
    left: 0,
    height: 3,
    borderRadius: 2,
  },
  wheel: {
    position: 'absolute',
    bottom: 0,
    opacity: 0.55,
  },
  contentText: {
    textAlign: 'center',
    fontFamily: FontFamily.semiBold,
  },
});
