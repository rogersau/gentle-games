import React, { useMemo, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  PanResponder,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  type GestureResponderEvent,
  type ViewStyle,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import { tintInkKey } from '../types';
import { HitTarget, Lip, Motion, Radius, Space, TypeStyle, tonalLip } from '../ui/tokens';
import { webGameDragSurface } from '../utils/pwaInteractionGuards';
import { getChimeIndexAtX, type ChimeBar } from '../utils/softChimesLogic';
import { useThemeColors } from '../utils/theme';

interface SoftChimesBoardProps {
  chimes: readonly ChimeBar[];
  activeBarIndex: number | null;
  activeRippleNonce: number;
  reducedMotion: boolean;
  onRingBar: (bar: ChimeBar) => void;
  accessibilityLabel: string;
}

const webNoTouchAction: ViewStyle | undefined =
  Platform.OS === 'web' ? ({ touchAction: 'none', userSelect: 'none' } as ViewStyle) : undefined;
const CALM_CURVE = Easing.bezier(...Motion.bezier);

const ChimeColumn: React.FC<{
  bar: ChimeBar;
  total: number;
  isActive: boolean;
  rippleNonce: number;
  reducedMotion: boolean;
  onPress: () => void;
}> = ({ bar, total, isActive, rippleNonce, reducedMotion, onPress }) => {
  const { colors } = useThemeColors();
  const { t } = useTranslation();
  const fill = colors[bar.tint];
  const ink = colors[tintInkKey(bar.tint)];
  const [rippleAnim] = useState(() => new Animated.Value(0));
  const lastNonceRef = useRef(0);

  if (isActive && !reducedMotion && rippleNonce !== lastNonceRef.current) {
    lastNonceRef.current = rippleNonce;
    rippleAnim.setValue(0);
    Animated.timing(rippleAnim, {
      toValue: 1,
      duration: 680,
      easing: CALM_CURVE,
      useNativeDriver: Platform.OS !== 'web',
    }).start();
  }

  const barHeight = Math.round(92 + bar.heightRatio * 108);
  const rippleScale = rippleAnim.interpolate({ inputRange: [0, 1], outputRange: [0.85, 1.38] });
  const rippleOpacity = rippleAnim.interpolate({
    inputRange: [0, 0.25, 1],
    outputRange: [0, 0.36, 0],
  });

  return (
    <View style={styles.column}>
      <View
        style={[styles.string, { backgroundColor: colors.outline }]}
        accessibilityElementsHidden
        importantForAccessibility='no-hide-descendants'
      />
      <View style={styles.barWrap}>
        {!reducedMotion && isActive ? (
          <Animated.View
            pointerEvents='none'
            accessibilityElementsHidden
            style={[
              styles.rippleRing,
              {
                borderColor: ink,
                opacity: rippleOpacity,
                transform: [{ scale: rippleScale }],
              },
            ]}
          />
        ) : null}
        <Pressable
          onPress={onPress}
          accessibilityRole='button'
          accessibilityLabel={t('games.softChimes.chimeAccessibilityLabel', {
            note: bar.note,
            number: bar.index + 1,
            total,
          })}
          accessibilityHint={t('games.softChimes.chimeAccessibilityHint')}
          testID={`soft-chime-bar-${bar.index}`}
          style={({ pressed }) => [
            styles.bar,
            {
              height: barHeight,
              backgroundColor: fill,
              borderColor: isActive ? ink : colors.line,
            },
            tonalLip(isActive ? ink : colors.lip, pressed || isActive),
          ]}
        >
          <View
            style={[styles.eyelet, { backgroundColor: ink }]}
            accessibilityElementsHidden
            importantForAccessibility='no-hide-descendants'
          />
          <Text style={[TypeStyle.label, styles.noteLabel, { color: ink }]}>{bar.note}</Text>
          <View
            style={styles.dots}
            accessibilityElementsHidden
            importantForAccessibility='no-hide-descendants'
          >
            {Array.from({ length: Math.min(3, bar.index + 1) }, (_, idx) => (
              <View key={idx} style={[styles.dot, { backgroundColor: ink }]} />
            ))}
          </View>
        </Pressable>
      </View>
    </View>
  );
};

export const SoftChimesBoard: React.FC<SoftChimesBoardProps> = ({
  chimes,
  activeBarIndex,
  activeRippleNonce,
  reducedMotion,
  onRingBar,
  accessibilityLabel,
}) => {
  const { colors } = useThemeColors();
  const rackWidthRef = useRef(0);
  const lastGlidedIndexRef = useRef<number | null>(null);
  const latestRef = useRef({ chimes, onRingBar });
  latestRef.current = { chimes, onRingBar };

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => false,
        onMoveShouldSetPanResponder: (_, gesture) => Math.abs(gesture.dx) > 8,
        onPanResponderGrant: () => {
          lastGlidedIndexRef.current = null;
        },
        onPanResponderMove: (event: GestureResponderEvent) => {
          const touch = event?.nativeEvent?.changedTouches?.[0] ?? event?.nativeEvent;
          if (!touch || !Number.isFinite(touch.locationX)) return;
          const cur = latestRef.current;
          const idx = getChimeIndexAtX(touch.locationX, rackWidthRef.current, cur.chimes.length);
          if (idx !== null && idx !== lastGlidedIndexRef.current) {
            lastGlidedIndexRef.current = idx;
            cur.onRingBar(cur.chimes[idx]);
          }
        },
        onPanResponderRelease: () => {
          lastGlidedIndexRef.current = null;
        },
        onPanResponderTerminate: () => {
          lastGlidedIndexRef.current = null;
        },
      }),
    [],
  );

  return (
    <View style={styles.board} accessibilityLabel={accessibilityLabel} testID='soft-chimes-board'>
      {/* Calm wooden crossbar holding all chimes */}
      <View
        style={[
          styles.crossbar,
          { backgroundColor: colors.mochi, borderColor: colors.outline },
          tonalLip(colors.lip),
        ]}
        accessibilityElementsHidden
        importantForAccessibility='no-hide-descendants'
      />
      <View
        {...webGameDragSurface}
        style={[styles.rack, webNoTouchAction]}
        onLayout={(event) => {
          rackWidthRef.current = event.nativeEvent.layout.width;
        }}
        testID='soft-chimes-rack'
        {...panResponder.panHandlers}
      >
        {chimes.map((bar) => (
          <ChimeColumn
            key={bar.id}
            bar={bar}
            total={chimes.length}
            isActive={activeBarIndex === bar.index}
            rippleNonce={activeRippleNonce}
            reducedMotion={reducedMotion}
            onPress={() => onRingBar(bar)}
          />
        ))}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  board: {
    width: '100%',
    maxWidth: 560,
    alignItems: 'center',
    paddingVertical: Space.sm,
  },
  crossbar: {
    width: '96%',
    height: 16,
    borderRadius: Radius.full,
    borderWidth: 1.5,
    borderBottomWidth: Lip.width,
  },
  rack: {
    width: '96%',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: Space.xs,
    paddingBottom: Space.md,
  },
  column: {
    flex: 1,
    minWidth: HitTarget.min,
    alignItems: 'center',
  },
  string: {
    width: 2,
    height: 18,
    opacity: 0.55,
  },
  barWrap: {
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  rippleRing: {
    position: 'absolute',
    top: -6,
    bottom: -6,
    left: -4,
    right: -4,
    borderRadius: Radius.card + 4,
    borderWidth: 2,
  },
  bar: {
    width: '100%',
    minHeight: 120,
    borderRadius: Radius.card,
    borderWidth: 2,
    borderBottomWidth: Lip.width,
    paddingVertical: Space.md,
    paddingHorizontal: Space.xs,
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  eyelet: {
    width: 7,
    height: 7,
    borderRadius: Radius.full,
    opacity: 0.5,
  },
  noteLabel: {
    textAlign: 'center',
  },
  dots: {
    flexDirection: 'row',
    gap: 3,
    alignItems: 'center',
  },
  dot: {
    width: 5,
    height: 5,
    borderRadius: Radius.full,
    opacity: 0.55,
  },
});
