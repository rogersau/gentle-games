import React, { useMemo, useRef, useState } from 'react';
import {
  Animated,
  PanResponder,
  Platform,
  Pressable,
  StyleSheet,
  View,
  ViewStyle,
} from 'react-native';
import { GamePicture } from '../ui/components/GamePicture';
import { useThemeColors } from '../utils/theme';
import { HitTarget, Lip, Radius } from '../ui/tokens';
import { webGameDragSurface } from '../utils/pwaInteractionGuards';

interface PatternTrainChoiceProps {
  emoji: string;
  label: string;
  hint: string;
  size: number;
  disabled: boolean;
  dimmed?: boolean;
  highlighted?: boolean;
  animationsEnabled: boolean;
  onChoose: (emoji: string) => void;
  onDrop: (emoji: string, x: number, y: number) => void;
}

export function PatternTrainChoice({
  emoji,
  label,
  hint,
  size,
  disabled,
  dimmed = false,
  highlighted = false,
  animationsEnabled,
  onChoose,
  onDrop,
}: PatternTrainChoiceProps) {
  const [position] = useState(() => new Animated.ValueXY());
  const { colors } = useThemeColors();
  const dragged = useRef(false);
  const panResponder = useMemo(() => {
    const resetPosition = () => {
      if (animationsEnabled) {
        Animated.timing(position, {
          toValue: { x: 0, y: 0 },
          duration: 160,
          useNativeDriver: Platform.OS !== 'web',
        }).start();
      } else {
        position.setValue({ x: 0, y: 0 });
      }
    };

    return PanResponder.create({
      onStartShouldSetPanResponderCapture: (_, gesture) => {
        if (gesture.numberActiveTouches === 1) dragged.current = false;
        return false;
      },
      onMoveShouldSetPanResponder: (_, gesture) =>
        !disabled &&
        gesture.numberActiveTouches === 1 &&
        (Math.abs(gesture.dx) > 8 || Math.abs(gesture.dy) > 8),
      onPanResponderGrant: () => {
        dragged.current = true;
        position.setValue({ x: 0, y: 0 });
      },
      onPanResponderMove: (_, gesture) => {
        position.setValue({ x: gesture.dx, y: gesture.dy });
      },
      onPanResponderRelease: (event) => {
        const { pageX, pageY } = event.nativeEvent;
        resetPosition();
        if (!disabled) onDrop(emoji, pageX, pageY);
      },
      onPanResponderTerminationRequest: () => false,
      onPanResponderTerminate: resetPosition,
    });
  }, [animationsEnabled, disabled, emoji, onDrop, position]);

  return (
    <View
      {...(!disabled && webGameDragSurface)}
      collapsable={false}
      style={Platform.OS === 'web' ? webDragStyle : undefined}
      {...panResponder.panHandlers}
    >
      <Pressable
        onPress={(event) => {
          // React Native Web can dispatch a pointer click after the drag has ended.
          const nativeEvent = event?.nativeEvent;
          if (
            dragged.current &&
            nativeEvent &&
            'detail' in nativeEvent &&
            typeof nativeEvent.detail === 'number' &&
            nativeEvent.detail > 0
          ) {
            return;
          }
          onChoose(emoji);
        }}
        disabled={disabled}
        accessibilityRole='button'
        accessibilityLabel={label}
        accessibilityHint={hint}
        accessibilityState={{ disabled, selected: highlighted }}
        style={[styles.button, dimmed && styles.dimmed]}
      >
        {({ pressed }) => {
          // Press = sink: the face drops 2px into its 3px lip inside the same outer box.
          const sunk = pressed && !disabled && !highlighted;
          return (
            <Animated.View
              pointerEvents='none'
              style={[
                { width: size, height: size },
                { transform: [{ translateX: position.x }, { translateY: position.y }] },
              ]}
            >
              <View
                style={[
                  styles.picture,
                  {
                    width: size,
                    height: sunk ? size - Lip.pressSink : size,
                    marginTop: sunk ? Lip.pressSink : 0,
                    borderRadius: Math.min(Radius.card, Math.round(size * 0.26)),
                  },
                  highlighted
                    ? {
                        backgroundColor:
                          colors.moss ?? colors.sage ?? colors.success ?? colors.primary,
                        borderWidth: 2,
                        borderColor: colors.mossInk ?? colors.sageInk ?? colors.text,
                      }
                    : {
                        backgroundColor: colors.surface ?? colors.surfaceElevated,
                        borderWidth: 1,
                        borderColor: colors.line ?? colors.border,
                        borderBottomWidth: sunk ? Lip.pressedWidth : Lip.width,
                        borderBottomColor: colors.lip ?? colors.border,
                      },
                ]}
              >
                <GamePicture name={emoji} size={Math.round(size * 0.66)} />
              </View>
            </Animated.View>
          );
        }}
      </Pressable>
    </View>
  );
}

const webDragStyle = { touchAction: 'none' } as ViewStyle;

const styles = StyleSheet.create({
  button: { minHeight: HitTarget.min, justifyContent: 'center' },
  // Tactile paper choice card: hairline edge plus a solid 3px tonal lip, no shadow.
  // Revealed answers settle into calm moss; wrong tries gently dim.
  picture: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  dimmed: { opacity: 0.45 },
});
