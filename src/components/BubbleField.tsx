import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  AppState,
  GestureResponderEvent,
  PanResponder,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Svg, { Circle, Ellipse, Path, Text as SvgText } from 'react-native-svg';
import { useTranslation } from 'react-i18next';
import { ThemeColors } from '../types';
import {
  Bubble,
  ensureMinimumBubbles,
  findBubbleAtPoint,
  getBubbleHitRadius,
  positionStillBubbles,
  spawnBubbles,
  stepBubbles,
} from '../utils/bubbleLogic';
import { useThemeColors } from '../utils/theme';
import { HitTarget, Radius, Space, tonalLip, TypeStyle } from '../ui/tokens';
import { FontFamily } from '../ui/fonts';
import { crescentPath } from '../ui/svgGeometry';

interface PopIndicator {
  id: string;
  x: number;
  y: number;
  radius: number;
  color: string;
  life: number;
}

interface BubbleFieldProps {
  width: number;
  height: number;
  minActiveBubbles?: number;
  maxActiveBubbles?: number;
  spawnIntervalMs?: number;
  onBubblePop?: () => void;
  motionEnabled?: boolean;
  accessibleMode?: boolean;
  isFocused?: boolean;
  showModeToggle?: boolean;
}

interface BubbleTouch {
  id: string;
  pageX: number;
  pageY: number;
}

const POP_DECAY_PER_S = 3;
const POP_FLOAT_PER_S = 28;
const SNAPSHOT_INTERVAL_MS = 1000 / 30;
const TAP_SLOP_SQ = 20 ** 2;
const FLECK_RAD = (292 * Math.PI) / 180;
const FLECK_COS = Math.cos(FLECK_RAD);
const FLECK_SIN = Math.sin(FLECK_RAD);
const POP_MIST_DIRS = Array.from({ length: 6 }, (_, step) => {
  const angle = (step * Math.PI) / 3 + Math.PI / 6;
  return { cos: Math.cos(angle), sin: Math.sin(angle) };
});

const isBackgrounded = (state: string) => state === 'background' || state === 'inactive';
const haveSameIds = <T extends { id: string }>(ids: string[], items: T[]) =>
  ids.length === items.length && ids.every((id, index) => id === items[index].id);

const createBasinBackdrop = (w: number, h: number) => ({
  lowWash: `M 0 ${h * 0.78} Q ${w * 0.28} ${h * 0.72} ${w * 0.52} ${h * 0.77} T ${w} ${h * 0.74} L ${w} ${h} L 0 ${h} Z`,
  deepWash: `M 0 ${h * 0.9} Q ${w * 0.34} ${h * 0.85} ${w * 0.62} ${h * 0.9} T ${w} ${h * 0.88} L ${w} ${h} L 0 ${h} Z`,
  mists: [
    [0.2, 0.18, 0.16, 0.05, 0.18],
    [0.78, 0.34, 0.13, 0.04, 0.14],
    [0.4, 0.58, 0.18, 0.045, 0.12],
  ].map(([cx, cy, rx, ry, opacity]) => ({
    cx: w * cx,
    cy: h * cy,
    rx: w * rx,
    ry: h * ry,
    opacity,
  })),
});

export const BubbleField: React.FC<BubbleFieldProps> = ({
  width,
  height,
  minActiveBubbles = 2,
  maxActiveBubbles = 12,
  spawnIntervalMs = 800,
  onBubblePop,
  motionEnabled = true,
  accessibleMode,
  isFocused = true,
  showModeToggle = true,
}) => {
  const { colors } = useThemeColors();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const { t } = useTranslation();
  const sheen = colors.surface ?? colors.cardFront;
  const basinShade = colors.dusk ?? colors.lavender ?? colors.sunken;
  const popInk = colors.textLight ?? colors.text;
  const backdrop = useMemo(() => createBasinBackdrop(width, height), [width, height]);
  const [screenReaderEnabled, setScreenReaderEnabled] = useState(false);
  const [manualAccessibleMode, setManualAccessibleMode] = useState(false);
  const isAccessibleMode =
    accessibleMode === true || manualAccessibleMode || screenReaderEnabled || !motionEnabled;

  const replenishBubbles = useCallback(
    (bubbles: Bubble[], lastPop?: Bubble) => {
      const limit = isAccessibleMode
        ? Math.min(minActiveBubbles, maxActiveBubbles)
        : maxActiveBubbles;
      const next = ensureMinimumBubbles(bubbles, minActiveBubbles, width, height, limit);
      return isAccessibleMode ? positionStillBubbles(next, width, height, lastPop) : next;
    },
    [height, isAccessibleMode, maxActiveBubbles, minActiveBubbles, width],
  );

  const [snapshot, setSnapshot] = useState<{ bubbles: Bubble[]; popIndicators: PopIndicator[] }>(
    () => ({ bubbles: replenishBubbles([]), popIndicators: [] }),
  );
  const frameRef = useRef<number | null>(null);
  const lastFrameTimeRef = useRef(0);
  const spawnAccumulatorRef = useRef(0);
  const widthRef = useRef(width);
  const heightRef = useRef(height);
  const bubblesRef = useRef(snapshot.bubbles);
  const visibleBubblesRef = useRef(snapshot.bubbles);
  const touchRef = useRef<BubbleTouch | null>(null);
  const popIndicatorsRef = useRef(snapshot.popIndicators);
  const nextPopIdRef = useRef(1);
  const renderedBubbleIdsRef = useRef(snapshot.bubbles.map((b) => b.id));
  const renderedPopIdsRef = useRef<string[]>([]);
  const lastSnapshotTimeRef = useRef(0);
  const appStateRef = useRef(AppState.currentState);
  const [appState, setAppState] = useState(AppState.currentState);
  const [announcement, setAnnouncement] = useState('');
  const [stillPop, setStillPop] = useState<Omit<PopIndicator, 'life'> | null>(null);
  const stillPopTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearStillPopTimer = useCallback(() => {
    if (stillPopTimerRef.current !== null) clearTimeout(stillPopTimerRef.current);
    stillPopTimerRef.current = null;
  }, []);

  useEffect(() => {
    if (!isAccessibleMode) {
      clearStillPopTimer();
      setStillPop(null);
    }
  }, [clearStillPopTimer, isAccessibleMode]);
  useEffect(() => clearStillPopTimer, [clearStillPopTimer]);
  useLayoutEffect(() => {
    visibleBubblesRef.current = snapshot.bubbles;
  }, [snapshot.bubbles]);

  useEffect(() => {
    // React Native Web reports screen-reader support as enabled for all browsers;
    // web players can still opt into stationary buttons via the toggle below.
    if (Platform.OS === 'web') {
      setScreenReaderEnabled(false);
      return;
    }
    let mounted = true;
    void AccessibilityInfo.isScreenReaderEnabled()
      .then((enabled) => {
        if (mounted && enabled) setScreenReaderEnabled(true);
      })
      .catch(() => {});
    const sub = AccessibilityInfo.addEventListener('screenReaderChanged', setScreenReaderEnabled);
    return () => {
      mounted = false;
      sub?.remove();
    };
  }, []);

  const publishSnapshot = useCallback(
    (nextBubbles: Bubble[], nextPops: PopIndicator[], force = false, frameTime?: number) => {
      bubblesRef.current = nextBubbles;
      popIndicatorsRef.current = nextPops;
      const due =
        frameTime !== undefined && frameTime - lastSnapshotTimeRef.current >= SNAPSHOT_INTERVAL_MS;
      if (
        force ||
        due ||
        !haveSameIds(renderedBubbleIdsRef.current, nextBubbles) ||
        !haveSameIds(renderedPopIdsRef.current, nextPops)
      ) {
        renderedBubbleIdsRef.current = nextBubbles.map((b) => b.id);
        renderedPopIdsRef.current = nextPops.map((p) => p.id);
        if (frameTime !== undefined) lastSnapshotTimeRef.current = frameTime;
        setSnapshot({ bubbles: nextBubbles, popIndicators: nextPops });
      }
    },
    [],
  );

  useLayoutEffect(() => {
    widthRef.current = width;
    heightRef.current = height;
    touchRef.current = null;
    publishSnapshot(
      replenishBubbles(bubblesRef.current),
      isAccessibleMode ? [] : popIndicatorsRef.current,
      true,
    );
  }, [height, isAccessibleMode, publishSnapshot, replenishBubbles, width]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (next) => {
      appStateRef.current = next;
      touchRef.current = null;
      lastFrameTimeRef.current = 0;
      setAppState(next);
    });
    return () => sub?.remove?.();
  }, []);

  useEffect(() => {
    if (!motionEnabled || isAccessibleMode || !isFocused || isBackgrounded(appState)) return;
    let cancelled = false;
    const tick = (now: number) => {
      if (cancelled || isBackgrounded(appStateRef.current)) return;
      if (!lastFrameTimeRef.current) lastFrameTimeRef.current = now;
      const elapsedMs = Math.min(now - lastFrameTimeRef.current, 50);
      const dt = elapsedMs / 1000;
      lastFrameTimeRef.current = now;
      spawnAccumulatorRef.current += elapsedMs;
      const spawnCount = Math.floor(spawnAccumulatorRef.current / spawnIntervalMs);
      if (spawnCount > 0) spawnAccumulatorRef.current -= spawnCount * spawnIntervalMs;

      let nextBubbles = stepBubbles(bubblesRef.current, dt, heightRef.current);
      if (spawnCount > 0 && nextBubbles.length < maxActiveBubbles) {
        nextBubbles = spawnBubbles(
          nextBubbles,
          Math.min(spawnCount, maxActiveBubbles - nextBubbles.length),
          widthRef.current,
          heightRef.current,
        );
      }
      nextBubbles = ensureMinimumBubbles(
        nextBubbles,
        minActiveBubbles,
        widthRef.current,
        heightRef.current,
        maxActiveBubbles,
      );
      const nextPops = popIndicatorsRef.current
        .map((p) => ({ ...p, y: p.y - dt * POP_FLOAT_PER_S, life: p.life - dt * POP_DECAY_PER_S }))
        .filter((p) => p.life > 0);
      publishSnapshot(nextBubbles, nextPops, false, now);
      frameRef.current = requestAnimationFrame(tick);
    };
    lastFrameTimeRef.current = 0;
    frameRef.current = requestAnimationFrame(tick);
    return () => {
      cancelled = true;
      touchRef.current = null;
      if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
      frameRef.current = null;
      lastFrameTimeRef.current = 0;
      lastSnapshotTimeRef.current = 0;
    };
  }, [
    appState,
    isAccessibleMode,
    isFocused,
    maxActiveBubbles,
    minActiveBubbles,
    motionEnabled,
    publishSnapshot,
    spawnIntervalMs,
  ]);

  const popBubble = useCallback(
    (bubbleId: string) => {
      if (!isFocused || isBackgrounded(appStateRef.current)) return;
      const idx = bubblesRef.current.findIndex((b) => b.id === bubbleId);
      const popped = bubblesRef.current[idx];
      if (!popped) return;
      const nextBubbles = replenishBubbles(
        bubblesRef.current.filter((b) => b.id !== bubbleId),
        popped,
      );
      // Keep the replacement in the same button slot so keyboard focus stays put.
      if (isAccessibleMode && nextBubbles.length === bubblesRef.current.length) {
        const replacement = nextBubbles.pop();
        if (replacement) nextBubbles.splice(idx, 0, replacement);
      }
      const { id, x, y, radius, color } = popped;
      const nextPops =
        motionEnabled && !isAccessibleMode
          ? [
              ...popIndicatorsRef.current,
              { id: 'pop-' + nextPopIdRef.current++, x, y, radius, color, life: 1 },
            ]
          : [];
      publishSnapshot(nextBubbles, nextPops, true);
      if (isAccessibleMode) {
        clearStillPopTimer();
        setStillPop({ id, x, y, radius, color });
        stillPopTimerRef.current = setTimeout(() => {
          stillPopTimerRef.current = null;
          setStillPop(null);
        }, 260);
        setAnnouncement(t('games.bubblePop.newBubbleAnnouncement'));
      }
      onBubblePop?.();
    },
    [
      clearStillPopTimer,
      isAccessibleMode,
      isFocused,
      motionEnabled,
      onBubblePop,
      publishSnapshot,
      replenishBubbles,
      t,
    ],
  );

  const panResponder = useMemo(() => {
    const findBubble = ({ nativeEvent }: GestureResponderEvent) =>
      findBubbleAtPoint(
        visibleBubblesRef.current,
        { x: nativeEvent.locationX, y: nativeEvent.locationY },
        widthRef.current,
        heightRef.current,
      );
    const inSlop = ({ nativeEvent }: GestureResponderEvent, touch: BubbleTouch) =>
      (nativeEvent.pageX - touch.pageX) ** 2 + (nativeEvent.pageY - touch.pageY) ** 2 <=
      TAP_SLOP_SQ;
    return PanResponder.create({
      onStartShouldSetPanResponder: (e) => isFocused && findBubble(e) !== undefined,
      onPanResponderGrant: (e) => {
        const bubble = findBubble(e);
        const { pageX, pageY } = e.nativeEvent;
        touchRef.current = bubble ? { id: bubble.id, pageX, pageY } : null;
      },
      onPanResponderStart: (_, gesture) => {
        if (gesture.numberActiveTouches > 1) touchRef.current = null;
      },
      onPanResponderMove: (e) => {
        if (touchRef.current && !inSlop(e, touchRef.current)) touchRef.current = null;
      },
      onPanResponderRelease: (e) => {
        const touch = touchRef.current;
        touchRef.current = null;
        if (touch && inSlop(e, touch)) popBubble(touch.id);
      },
      onPanResponderTerminate: () => {
        touchRef.current = null;
      },
      onShouldBlockNativeResponder: () => false,
    });
  }, [isFocused, popBubble]);

  return (
    <View
      style={[styles.container, { width, height }]}
      accessible={!isAccessibleMode}
      accessibilityLabel={isAccessibleMode ? undefined : t('games.bubblePop.accessibility')}
    >
      <Svg width={width} height={height}>
        <Path d={backdrop.lowWash} fill={sheen} opacity={0.16} />
        <Path d={backdrop.deepWash} fill={basinShade} opacity={0.45} />
        {backdrop.mists.map((m, i) => (
          <Ellipse key={`mist-${i}`} {...m} fill={sheen} />
        ))}
        {snapshot.bubbles.map(({ id, x, y, radius: r, color, opacity }) => {
          const fleckR = Math.max(1.4, r * 0.07);
          return (
            <React.Fragment key={id}>
              <Circle
                cx={x}
                cy={y}
                r={r}
                fill={color}
                fillOpacity={Math.min(0.52, Math.max(0.34, opacity * 0.75))}
                stroke={color}
                strokeOpacity={0.85}
                strokeWidth={2}
              />
              <Path d={crescentPath(x, y, r * 0.9, r * 1.3, 18, 122)} fill={color} opacity={0.5} />
              <Path
                d={crescentPath(x, y, r * 0.72, r * 1.6, 192, 268)}
                fill={sheen}
                opacity={0.55}
              />
              <Ellipse
                cx={x + FLECK_COS * r * 0.6}
                cy={y + FLECK_SIN * r * 0.6}
                rx={fleckR}
                ry={fleckR}
                fill={sheen}
                opacity={0.5}
              />
            </React.Fragment>
          );
        })}
        {snapshot.popIndicators.map(({ id, x, y, radius, color, life }) => {
          const spread = 1 - life;
          const dist = radius * 0.7 + spread * 18;
          const size = Math.max(1.5, 3.2 * life);
          return (
            <React.Fragment key={id}>
              <Circle
                cx={x}
                cy={y}
                r={Math.max(10, radius * 0.65) + spread * 16}
                fill='none'
                stroke={color}
                strokeWidth={2}
                opacity={life * 0.6}
              />
              {POP_MIST_DIRS.map(({ cos, sin }, step) => (
                <Ellipse
                  key={`${id}-m-${step}`}
                  cx={x + cos * dist}
                  cy={y + sin * dist}
                  rx={size}
                  ry={size * 0.8}
                  fill={color}
                  opacity={life * 0.55}
                />
              ))}
              <SvgText
                x={x}
                y={y - 2}
                fill={popInk}
                fontSize={16}
                fontFamily={FontFamily.semiBold}
                textAnchor='middle'
                opacity={life * 0.8}
              >
                {t('games.bubblePop.pop')}
              </SvgText>
            </React.Fragment>
          );
        })}
        {isAccessibleMode && stillPop ? (
          <Circle
            cx={stillPop.x}
            cy={stillPop.y}
            r={stillPop.radius + 8}
            fill='none'
            stroke={stillPop.color}
            strokeWidth={1.5}
            opacity={0.85}
          />
        ) : null}
      </Svg>

      {isAccessibleMode ? (
        <View
          style={StyleSheet.absoluteFill}
          accessibilityLabel={t('games.bubblePop.accessibility')}
        >
          {snapshot.bubbles.map((bubble, index) => {
            const size = Math.min(width, height, getBubbleHitRadius(bubble.radius) * 2);
            return (
              <Pressable
                key={index}
                testID={'bubble-button-' + bubble.id}
                style={[
                  styles.bubbleButton,
                  {
                    width: size,
                    height: size,
                    left: bubble.x - size / 2,
                    top: bubble.y - size / 2,
                    borderRadius: size / 2,
                  },
                ]}
                accessibilityRole='button'
                accessibilityLabel={t('games.bubblePop.bubbleAccessibilityLabel', {
                  number: index + 1,
                })}
                accessibilityHint={t('games.bubblePop.bubbleAccessibilityHint')}
                onPress={() => popBubble(bubble.id)}
              />
            );
          })}
          <View
            style={styles.announcement}
            accessibilityRole='text'
            accessibilityLiveRegion='polite'
            accessibilityLabel={announcement}
          >
            <Text>{announcement}</Text>
          </View>
        </View>
      ) : (
        <View
          testID='bubble-touch-layer'
          style={StyleSheet.absoluteFill}
          {...panResponder.panHandlers}
        />
      )}

      {showModeToggle && motionEnabled && !screenReaderEnabled && accessibleMode !== true ? (
        <Pressable
          testID='bubble-accessible-mode-toggle'
          style={styles.modeToggle}
          accessibilityRole='button'
          accessibilityState={{ selected: manualAccessibleMode }}
          accessibilityLabel={t(
            manualAccessibleMode
              ? 'games.bubblePop.useMovingMode'
              : 'games.bubblePop.useAccessibleMode',
          )}
          accessibilityHint={t('games.bubblePop.modeToggleHint')}
          onPress={() => setManualAccessibleMode((enabled) => !enabled)}
        >
          <Text style={styles.modeToggleText}>
            {t(
              manualAccessibleMode
                ? 'games.bubblePop.movingMode'
                : 'games.bubblePop.accessibleMode',
            )}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
};

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    container: {
      position: 'relative',
      borderRadius: Radius.well,
      overflow: 'hidden',
      backgroundColor: colors.sea ?? colors.sky ?? colors.sunken ?? colors.surfaceGame,
    },
    bubbleButton: { position: 'absolute', backgroundColor: 'transparent' },
    announcement: { position: 'absolute', width: 1, height: 1, opacity: 0 },
    modeToggle: {
      position: 'absolute',
      top: 8,
      right: 8,
      minHeight: HitTarget.min,
      minWidth: HitTarget.min,
      paddingHorizontal: Space.base,
      justifyContent: 'center',
      borderRadius: Radius.full,
      backgroundColor: colors.surface,
      borderWidth: 1.5,
      borderColor: colors.line ?? colors.border,
      ...tonalLip(colors.lip ?? colors.border),
      zIndex: 2,
    },
    modeToggleText: { ...TypeStyle.buttonSm, color: colors.text },
  });
