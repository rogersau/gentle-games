import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Image,
  PanResponder,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  type ImageStyle,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import { gamePictures } from '../assets/game-pictures';
import { useSettings } from '../context/SettingsContext';
import type { QuietShadowsShelfSize } from '../games/settings';
import { useGuidedRound } from '../guided-practice/controller';
import type { ThemeColors } from '../types';
import { CALM_EASING } from '../ui/animations';
import { AppButton, GuidedPracticePrompt } from '../ui/components';
import { ControlIcon } from '../ui/components/ControlIcon';
import { GamePicture } from '../ui/components/GamePicture';
import { GameCompletion } from '../ui/components/GameShell';
import { HitTarget, Motion, Radius, Space, TypeStyle, tonalLip } from '../ui/tokens';
import {
  findRectKeyAtPoint,
  measureViewportRect,
  readWebViewportRect,
  resolveViewportPoint,
  WEB_DRAG_STYLE,
  type ViewportRect,
} from '../utils/dragGeometry';
import { getGamePresentationPolicy } from '../utils/gamePresentationPolicy';
import { webGameDragSurface } from '../utils/pwaInteractionGuards';
import {
  createQuietShadowsRound,
  isQuietShadowsMatch,
  isShelfComplete,
  resolveHintTarget,
  type QuietShadowsItemName,
  type QuietShadowsRound,
} from '../utils/quietShadowsLogic';
import { playCompleteSound, playMatchSound } from '../utils/sounds';
import { useReducedMotion, useThemeColors, type ResolvedThemeMode } from '../utils/theme';
import { useTrackedTimeouts } from '../utils/useTrackedTimeouts';

const MISMATCH_DIM_MS = 650;
const AUTO_ADVANCE_DELAY_MS = 1600;
const MISMATCH_OPACITY = 0.55;
const SILHOUETTE_OPACITY = 0.62;
const SILHOUETTE_EMPHASIS_OPACITY = 0.78;
const DRAG_THRESHOLD = 6;
const supportsNativeDriver = Platform.OS !== 'web';

interface DraggableShadowCardProps {
  itemId: QuietShadowsItemName;
  disabled: boolean;
  reducedMotion: boolean;
  onPress: () => void;
  onDragStart: (itemId: QuietShadowsItemName) => void;
  onDragMove: (itemId: QuietShadowsItemName, clientX: number, clientY: number) => void;
  onDragDrop: (itemId: QuietShadowsItemName, clientX: number, clientY: number) => void;
  onDragCancel: () => void;
  accessibilityLabel: string;
  accessibilityHint?: string;
  selected: boolean;
  testID: string;
  cardStyle: (pressed: boolean) => Array<unknown>;
  children: React.ReactNode;
}

const DraggableShadowCard: React.FC<DraggableShadowCardProps> = ({
  itemId,
  disabled,
  reducedMotion,
  onPress,
  onDragStart,
  onDragMove,
  onDragDrop,
  onDragCancel,
  accessibilityLabel,
  accessibilityHint,
  selected,
  testID,
  cardStyle,
  children,
}) => {
  const [position] = useState(() => new Animated.ValueXY());
  const [isDragging, setIsDragging] = useState(false);
  const draggedRef = useRef(false);
  const suppressPressUntilRef = useRef(0);
  const lastPointRef = useRef<{ x: number; y: number } | null>(null);
  const propsRef = useRef({
    itemId,
    disabled,
    reducedMotion,
    onPress,
    onDragStart,
    onDragMove,
    onDragDrop,
    onDragCancel,
  });
  propsRef.current = {
    itemId,
    disabled,
    reducedMotion,
    onPress,
    onDragStart,
    onDragMove,
    onDragDrop,
    onDragCancel,
  };

  const panResponder = useMemo(() => {
    const resetPosition = () => {
      setIsDragging(false);
      lastPointRef.current = null;
      if (propsRef.current.reducedMotion) {
        position.setValue({ x: 0, y: 0 });
        return;
      }
      Animated.timing(position, {
        toValue: { x: 0, y: 0 },
        duration: Math.round(Motion.duration / 2),
        easing: CALM_EASING,
        useNativeDriver: supportsNativeDriver,
      }).start();
    };

    return PanResponder.create({
      onStartShouldSetPanResponderCapture: (_, gesture) =>
        !propsRef.current.disabled && gesture.numberActiveTouches <= 1,
      onStartShouldSetPanResponder: (_, gesture) =>
        !propsRef.current.disabled && gesture.numberActiveTouches <= 1,
      onPanResponderGrant: (event, gesture) => {
        draggedRef.current = false;
        const pt = resolveViewportPoint(event, gesture);
        if (pt) lastPointRef.current = pt;
      },
      onPanResponderMove: (event, gesture) => {
        if (!draggedRef.current) {
          if (Math.hypot(gesture.dx, gesture.dy) <= DRAG_THRESHOLD) return;
          draggedRef.current = true;
          setIsDragging(true);
          propsRef.current.onDragStart(propsRef.current.itemId);
        }
        position.setValue({ x: gesture.dx, y: gesture.dy });
        const pt = resolveViewportPoint(event, gesture);
        if (pt) {
          lastPointRef.current = pt;
          propsRef.current.onDragMove(propsRef.current.itemId, pt.x, pt.y);
        }
      },
      onPanResponderRelease: (event, gesture) => {
        const wasDragging = draggedRef.current;
        const pt = resolveViewportPoint(event, gesture) ?? lastPointRef.current;
        draggedRef.current = false;
        suppressPressUntilRef.current = Date.now() + 400;
        if (!wasDragging) {
          lastPointRef.current = null;
          if (!propsRef.current.disabled) {
            propsRef.current.onPress();
          }
          return;
        }
        resetPosition();
        if (!propsRef.current.disabled && pt) {
          propsRef.current.onDragDrop(propsRef.current.itemId, pt.x, pt.y);
        } else {
          propsRef.current.onDragCancel();
        }
      },
      onPanResponderTerminationRequest: () => false,
      onPanResponderTerminate: () => {
        const wasDragging = draggedRef.current;
        draggedRef.current = false;
        if (wasDragging) {
          resetPosition();
          propsRef.current.onDragCancel();
        } else {
          lastPointRef.current = null;
        }
      },
    });
  }, [position]);

  return (
    <View
      {...(!disabled && webGameDragSurface)}
      collapsable={false}
      style={[WEB_DRAG_STYLE, isDragging && { zIndex: 40 }]}
      {...panResponder.panHandlers}
    >
      <Animated.View
        style={{ transform: [{ translateX: position.x }, { translateY: position.y }] }}
      >
        <Pressable
          onPress={() => {
            if (Date.now() < suppressPressUntilRef.current) return;
            onPress();
          }}
          disabled={disabled}
          accessibilityRole='button'
          accessibilityLabel={accessibilityLabel}
          accessibilityHint={accessibilityHint}
          accessibilityState={{ selected, disabled }}
          testID={testID}
          style={({ pressed }) => [WEB_DRAG_STYLE, ...(cardStyle(pressed) as never[])] as never}
        >
          {children}
        </Pressable>
      </Animated.View>
    </View>
  );
};

export interface QuietShadowsBoardProps {
  width: number;
  height: number;
  shelfSize?: QuietShadowsShelfSize;
  onHome?: () => void;
  onShelfComplete?: (completedShelves: number) => void;
  renderShell?: (
    prompt: string,
    actions: React.ReactNode,
    board: React.ReactNode,
    more?: (close: () => void) => React.ReactNode,
  ) => React.ReactNode;
}

const getWebSilhouetteFilter = (resolvedMode: ResolvedThemeMode, emphasized: boolean): string => {
  const alpha = emphasized ? 0.76 : SILHOUETTE_OPACITY;
  switch (resolvedMode) {
    case 'dark':
      return `brightness(0) invert(0.56) sepia(0.08) opacity(${alpha})`;
    case 'seaglass':
      return (
        'brightness(0) invert(0.47) sepia(0.14) hue-rotate(128deg) ' +
        `saturate(0.85) opacity(${alpha})`
      );
    case 'stone':
      return `brightness(0) invert(0.48) opacity(${alpha})`;
    case 'light':
    default:
      return `brightness(0) invert(0.49) sepia(0.18) saturate(0.85) opacity(${alpha})`;
  }
};

interface ShadowSilhouetteProps {
  name: QuietShadowsItemName;
  size: number;
  tintColor: string;
  resolvedMode: ResolvedThemeMode;
  emphasized: boolean;
  testID: string;
}

const ShadowSilhouette: React.FC<ShadowSilhouetteProps> = ({
  name,
  size,
  tintColor,
  resolvedMode,
  emphasized,
  testID,
}) => {
  const source = gamePictures[name];
  if (!source) return null;

  if (Platform.OS === 'web') {
    const webStyle = {
      width: size,
      height: size,
      filter: getWebSilhouetteFilter(resolvedMode, emphasized),
    } as unknown as ImageStyle;

    return (
      <Image
        source={source}
        style={webStyle}
        resizeMode='contain'
        fadeDuration={0}
        accessible={false}
        aria-hidden
        testID={testID}
      />
    );
  }

  return (
    <Image
      source={source}
      tintColor={tintColor}
      style={{
        width: size,
        height: size,
        opacity: emphasized ? SILHOUETTE_EMPHASIS_OPACITY : SILHOUETTE_OPACITY,
      }}
      resizeMode='contain'
      fadeDuration={0}
      accessible={false}
      aria-hidden
      testID={testID}
    />
  );
};

interface RevealedPictureProps {
  name: QuietShadowsItemName;
  size: number;
  animate: boolean;
  testID: string;
}

const RevealedPicture: React.FC<RevealedPictureProps> = ({ name, size, animate, testID }) => {
  const [opacity] = useState(() => new Animated.Value(animate ? 0.2 : 1));

  useEffect(() => {
    if (!animate) {
      opacity.setValue(1);
      return;
    }
    const animation = Animated.timing(opacity, {
      toValue: 1,
      duration: Motion.duration,
      easing: CALM_EASING,
      useNativeDriver: Platform.OS !== 'web',
      isInteraction: false,
    });
    animation.start();
    return () => {
      animation.stop();
    };
  }, [animate, opacity]);

  return (
    <Animated.View style={{ opacity }} testID={testID}>
      <GamePicture name={name} size={size} />
    </Animated.View>
  );
};

export const QuietShadowsBoard: React.FC<QuietShadowsBoardProps> = ({
  width,
  height,
  shelfSize = 3,
  onHome,
  onShelfComplete,
  renderShell,
}) => {
  const { settings } = useSettings();
  const { colors, resolvedMode } = useThemeColors();
  const reducedMotion = useReducedMotion();
  const { t } = useTranslation();
  const { showPressureMetrics } = getGamePresentationPolicy(settings);
  const autoAdvance = settings.autoAdvance !== false;
  const inShell = Boolean(renderShell);
  const styles = useMemo(() => createStyles(colors, inShell), [colors, inShell]);
  const { queueTimeout, clearAllTimeouts } = useTrackedTimeouts();
  const {
    guidedRound,
    attempt: attemptGuided,
    showHint: triggerHint,
    startNextExample,
    reset: resetGuided,
  } = useGuidedRound({ hintAfter: 1, modelAfter: 2 });

  const [round, setRound] = useState<QuietShadowsRound>(() => createQuietShadowsRound(shelfSize));
  const [matchedIds, setMatchedIds] = useState<QuietShadowsItemName[]>([]);
  const [selectedCardId, setSelectedCardId] = useState<QuietShadowsItemName | null>(null);
  const [selectedShadowId, setSelectedShadowId] = useState<QuietShadowsItemName | null>(null);
  const [dimmedCardId, setDimmedCardId] = useState<QuietShadowsItemName | null>(null);
  const [dimmedShadowId, setDimmedShadowId] = useState<QuietShadowsItemName | null>(null);
  const [hoveredShadowId, setHoveredShadowId] = useState<QuietShadowsItemName | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [completedShelves, setCompletedShelves] = useState(0);
  const slotViewRefs = useRef<Partial<Record<QuietShadowsItemName, View | null>>>({});
  const slotRectsRef = useRef<Partial<Record<QuietShadowsItemName, ViewportRect>>>({});

  const matchedSet = useMemo(() => new Set<string>(matchedIds), [matchedIds]);
  const isComplete = useMemo(() => isShelfComplete(round, matchedIds), [matchedIds, round]);
  const isGuidanceActive =
    !isComplete && (guidedRound.phase === 'hinted' || guidedRound.phase === 'modelled');
  const isModelled = !isComplete && guidedRound.phase === 'modelled';

  const hintTargetId = useMemo(
    () =>
      isGuidanceActive
        ? resolveHintTarget(round, matchedIds, selectedCardId, selectedShadowId)
        : null,
    [isGuidanceActive, matchedIds, round, selectedCardId, selectedShadowId],
  );

  const getItemLabel = useCallback(
    (name: QuietShadowsItemName) => t(`games.quietShadows.items.${name}`),
    [t],
  );

  const announceFeedback = useCallback((message: string) => {
    setFeedback(message);
    if (Platform.OS === 'ios') {
      AccessibilityInfo.announceForAccessibility(message);
    }
  }, []);

  const startNextShelf = useCallback(() => {
    clearAllTimeouts();
    const previousIds = round.shadows.map((item) => item.id);
    resetGuided();
    setRound(createQuietShadowsRound(shelfSize, previousIds));
    setMatchedIds([]);
    setSelectedCardId(null);
    setSelectedShadowId(null);
    setDimmedCardId(null);
    setDimmedShadowId(null);
    setFeedback(null);
  }, [clearAllTimeouts, resetGuided, round.shadows, shelfSize]);

  useEffect(() => {
    if (!isComplete || !autoAdvance) return;
    const timer = setTimeout(startNextShelf, AUTO_ADVANCE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [autoAdvance, isComplete, startNextShelf]);

  const evaluatePair = useCallback(
    (
      shadowId: QuietShadowsItemName,
      cardId: QuietShadowsItemName,
      tappedSource: 'card' | 'shadow',
    ) => {
      clearAllTimeouts();
      setDimmedCardId(null);
      setDimmedShadowId(null);

      if (isQuietShadowsMatch(shadowId, cardId)) {
        const nextMatchedIds = matchedSet.has(cardId) ? matchedIds : [...matchedIds, cardId];
        const shelfFinished = isShelfComplete(round, nextMatchedIds);

        setMatchedIds(nextMatchedIds);
        setSelectedCardId(null);
        setSelectedShadowId(null);

        if (shelfFinished) {
          attemptGuided(true);
          const nextCompletedShelves = completedShelves + 1;
          setCompletedShelves(nextCompletedShelves);
          announceFeedback(t('games.quietShadows.completed'));
          void playCompleteSound(settings);
          onShelfComplete?.(nextCompletedShelves);
        } else {
          attemptGuided(true);
          startNextExample();
          announceFeedback(t('games.quietShadows.matchedFeedback', { item: getItemLabel(cardId) }));
          void playMatchSound(settings);
        }
        return;
      }

      attemptGuided(false);
      setDimmedCardId(cardId);
      if (tappedSource === 'shadow') {
        setDimmedShadowId(shadowId);
      }
      announceFeedback(t('games.quietShadows.tryAgainFeedback'));
      queueTimeout(() => {
        setDimmedCardId(null);
        setDimmedShadowId(null);
      }, MISMATCH_DIM_MS);
    },
    [
      announceFeedback,
      attemptGuided,
      clearAllTimeouts,
      completedShelves,
      getItemLabel,
      matchedIds,
      matchedSet,
      onShelfComplete,
      queueTimeout,
      round,
      settings,
      startNextExample,
      t,
    ],
  );

  const handleCardPress = useCallback(
    (cardId: QuietShadowsItemName) => {
      if (isComplete || matchedSet.has(cardId)) return;
      if (selectedShadowId) {
        evaluatePair(selectedShadowId, cardId, 'card');
        return;
      }
      clearAllTimeouts();
      setDimmedCardId(null);
      setDimmedShadowId(null);
      setSelectedCardId((prev) => (prev === cardId ? null : cardId));
    },
    [clearAllTimeouts, evaluatePair, isComplete, matchedSet, selectedShadowId],
  );

  const handleShadowPress = useCallback(
    (shadowId: QuietShadowsItemName) => {
      if (isComplete || matchedSet.has(shadowId)) return;
      if (selectedCardId) {
        evaluatePair(shadowId, selectedCardId, 'shadow');
        return;
      }
      clearAllTimeouts();
      setDimmedCardId(null);
      setDimmedShadowId(null);
      setSelectedShadowId((prev) => (prev === shadowId ? null : shadowId));
    },
    [clearAllTimeouts, evaluatePair, isComplete, matchedSet, selectedCardId],
  );

  const measureShadowSlots = useCallback(() => {
    const next: Partial<Record<QuietShadowsItemName, ViewportRect>> = {};
    for (const item of round.shadows) {
      if (matchedSet.has(item.id)) continue;
      measureViewportRect(slotViewRefs.current[item.id] ?? null, (rect) => {
        if (rect) {
          next[item.id] = rect;
          slotRectsRef.current = { ...slotRectsRef.current, [item.id]: rect };
        }
      });
    }
    slotRectsRef.current = next;
  }, [matchedSet, round.shadows]);

  const resolveHoveredShadow = useCallback(
    (clientX: number, clientY: number): QuietShadowsItemName | null => {
      const liveRects: Partial<Record<QuietShadowsItemName, ViewportRect>> = {};
      for (const item of round.shadows) {
        if (matchedSet.has(item.id)) continue;
        const rect =
          readWebViewportRect(slotViewRefs.current[item.id] ?? null) ??
          slotRectsRef.current[item.id];
        if (rect) liveRects[item.id] = rect;
      }
      return findRectKeyAtPoint<QuietShadowsItemName>(liveRects, { x: clientX, y: clientY }, 16);
    },
    [matchedSet, round.shadows],
  );

  const handleCardDragStart = useCallback(
    (cardId: QuietShadowsItemName) => {
      if (isComplete || matchedSet.has(cardId)) return;
      clearAllTimeouts();
      setDimmedCardId(null);
      setDimmedShadowId(null);
      setSelectedCardId(cardId);
      setSelectedShadowId(null);
      measureShadowSlots();
    },
    [clearAllTimeouts, isComplete, matchedSet, measureShadowSlots],
  );

  const handleCardDragMove = useCallback(
    (_cardId: QuietShadowsItemName, clientX: number, clientY: number) => {
      setHoveredShadowId(resolveHoveredShadow(clientX, clientY));
    },
    [resolveHoveredShadow],
  );

  const handleCardDragDrop = useCallback(
    (cardId: QuietShadowsItemName, clientX: number, clientY: number) => {
      const targetShadow = resolveHoveredShadow(clientX, clientY);
      setHoveredShadowId(null);
      if (targetShadow && !matchedSet.has(targetShadow)) {
        evaluatePair(targetShadow, cardId, 'card');
      }
    },
    [evaluatePair, matchedSet, resolveHoveredShadow],
  );

  const handleCardDragCancel = useCallback(() => {
    setHoveredShadowId(null);
  }, []);

  const isPortraitTwoByTwo = shelfSize === 4 && width < 440;
  const colsPerRow = isPortraitTwoByTwo ? 2 : shelfSize;
  const gap = isPortraitTwoByTwo ? Space.md : shelfSize === 4 && width < 360 ? Space.sm : Space.md;
  const maxSlot = isPortraitTwoByTwo ? 128 : shelfSize === 4 ? 120 : 136;
  const maxFromWidth = Math.floor((width - gap * (colsPerRow - 1)) / colsPerRow);
  const maxFromHeight = Math.max(
    HitTarget.comfortable,
    Math.floor((height - Space.xl * 2 - Space.lg) / (isPortraitTwoByTwo ? 4.3 : 2.3)),
  );
  const slotSize = Math.max(HitTarget.comfortable, Math.min(maxSlot, maxFromWidth, maxFromHeight));
  const imageSize = Math.max(40, Math.floor(slotSize * 0.66));

  const outlineColor = colors.outline ?? colors.textLight ?? colors.text;
  const mossInk = colors.mossInk ?? colors.sageInk ?? colors.text;
  const seaInk = colors.seaInk ?? colors.skyInk ?? colors.text;
  const lipColor = colors.lip ?? colors.border ?? colors.textLight;

  const prompt = isComplete
    ? t('games.quietShadows.completed')
    : selectedCardId
      ? t('games.quietShadows.selectShadowInstruction', { item: getItemLabel(selectedCardId) })
      : selectedShadowId
        ? t('games.quietShadows.selectCardInstruction')
        : t('games.quietShadows.instruction');

  const hintMessage = selectedCardId
    ? t('games.quietShadows.hintShadow')
    : selectedShadowId
      ? t('games.quietShadows.hintCard')
      : t('games.quietShadows.hintPair');

  const hintShadowIndex = hintTargetId
    ? round.shadows.findIndex((item) => item.id === hintTargetId)
    : -1;
  const modelText =
    hintTargetId && hintShadowIndex >= 0
      ? t('games.quietShadows.modelCue', {
          item: getItemLabel(hintTargetId),
          position: hintShadowIndex + 1,
        })
      : '';

  const actions = isComplete ? (
    autoAdvance ? (
      <AppButton
        icon='next'
        size='md'
        label={t('games.quietShadows.nextShelf')}
        accessibilityHint={t('games.quietShadows.nextShelfHint')}
        onPress={startNextShelf}
        testID='quiet-shadows-next-shelf'
      />
    ) : null
  ) : guidedRound.phase === 'independent' ? (
    <AppButton
      icon='eye'
      variant='secondary'
      label={t('games.quietShadows.hintButton')}
      onPress={triggerHint}
      testID='quiet-shadows-hint'
    />
  ) : null;

  const more = isComplete
    ? undefined
    : (close: () => void) => (
        <AppButton
          icon='next'
          variant='ghost'
          label={t('games.quietShadows.newShelf')}
          onPress={() => {
            startNextShelf();
            close();
          }}
          testID='quiet-shadows-skip'
        />
      );

  const board = (
    <View style={[styles.container, { width }]} testID='quiet-shadows-board'>
      {!inShell && <Text style={styles.instruction}>{prompt}</Text>}

      {/* Top shelf: recessed shadow slots */}
      <View
        style={[
          styles.row,
          isPortraitTwoByTwo && styles.rowWrap,
          { gap, maxWidth: colsPerRow * slotSize + gap * (colsPerRow - 1) },
        ]}
        testID='quiet-shadows-shelf'
      >
        {round.shadows.map((item, index) => {
          const isMatched = matchedSet.has(item.id);
          const isSelected = !isMatched && selectedShadowId === item.id;
          const isHovered = !isMatched && hoveredShadowId === item.id;
          const isTargetHint =
            !isMatched &&
            hintTargetId === item.id &&
            (selectedCardId !== null || !selectedShadowId);
          const isDimmed = !isMatched && dimmedShadowId === item.id;
          const label = isMatched
            ? t('games.quietShadows.shadowMatchedLabel', {
                position: index + 1,
                item: getItemLabel(item.name),
              })
            : t('games.quietShadows.shadowSlotLabel', { position: index + 1 });
          const accessibilityHint = isMatched
            ? undefined
            : selectedCardId
              ? t('games.quietShadows.shadowMatchHint')
              : t('games.quietShadows.shadowSelectHint');

          return (
            <View
              key={item.id}
              collapsable={false}
              ref={(node) => {
                slotViewRefs.current[item.id] = node;
              }}
            >
              <Pressable
                onPress={() => handleShadowPress(item.id)}
                disabled={isMatched || isComplete}
                accessibilityRole='button'
                accessibilityLabel={label}
                accessibilityHint={accessibilityHint}
                accessibilityState={{ selected: isSelected, disabled: isMatched || isComplete }}
                testID={`quiet-shadows-slot-${item.id}`}
                style={({ pressed }) => [
                  styles.shadowSlot,
                  { width: slotSize, height: slotSize },
                  isSelected && styles.shadowSlotSelected,
                  (isTargetHint || isHovered) && styles.shadowSlotHinted,
                  (isTargetHint && isModelled) || isHovered ? styles.shadowSlotModelled : null,
                  isMatched && styles.shadowSlotMatched,
                  isDimmed && styles.dimmed,
                  pressed && !isMatched && !isComplete && styles.slotPressed,
                ]}
              >
                {isMatched ? (
                  <>
                    <RevealedPicture
                      name={item.name}
                      size={imageSize}
                      animate={!reducedMotion}
                      testID={`quiet-shadows-revealed-${item.id}`}
                    />
                    <View
                      style={styles.matchBadge}
                      aria-hidden
                      accessibilityElementsHidden
                      importantForAccessibility='no-hide-descendants'
                      testID={`quiet-shadows-check-${item.id}`}
                    >
                      <ControlIcon name='check' color={mossInk} size={14} strokeWidth={2.5} />
                    </View>
                  </>
                ) : (
                  <>
                    <ShadowSilhouette
                      name={item.name}
                      size={imageSize}
                      tintColor={isTargetHint || isHovered ? seaInk : outlineColor}
                      resolvedMode={resolvedMode}
                      emphasized={isSelected || isTargetHint || isHovered}
                      testID={`quiet-shadows-silhouette-${item.id}`}
                    />
                    {isTargetHint && isModelled ? (
                      <View
                        style={styles.cornerCue}
                        aria-hidden
                        testID={`quiet-shadows-model-cue-${item.id}`}
                      >
                        <ControlIcon name='tap' color={seaInk} size={16} />
                      </View>
                    ) : null}
                  </>
                )}
              </Pressable>
            </View>
          );
        })}
      </View>

      {/* Quiet tonal shelf ledge separating shadows above from picture cards below */}
      <View
        style={styles.shelfRail}
        aria-hidden
        accessibilityElementsHidden
        importantForAccessibility='no-hide-descendants'
      />

      {/* Bottom tray: raised shuffled picture cards (tap or drag up onto shadows) */}
      <View
        style={[
          styles.row,
          styles.trayRow,
          isPortraitTwoByTwo && styles.rowWrap,
          { gap, maxWidth: colsPerRow * slotSize + gap * (colsPerRow - 1) },
        ]}
        testID='quiet-shadows-tray'
      >
        {round.cards.map((item) => {
          const isMatched = matchedSet.has(item.id);
          const isSelected = !isMatched && selectedCardId === item.id;
          const isTargetHint =
            !isMatched &&
            hintTargetId === item.id &&
            (selectedShadowId !== null || !selectedCardId);
          const isDimmed = !isMatched && dimmedCardId === item.id;
          const itemLabel = getItemLabel(item.name);
          const label = isMatched
            ? t('games.quietShadows.cardMatchedLabel', { item: itemLabel })
            : t('games.quietShadows.cardLabel', { item: itemLabel });
          const accessibilityHint = isMatched
            ? undefined
            : selectedShadowId
              ? t('games.quietShadows.cardMatchHint')
              : t('games.quietShadows.cardSelectHint');

          return (
            <DraggableShadowCard
              key={item.id}
              itemId={item.id}
              disabled={isMatched || isComplete}
              reducedMotion={reducedMotion}
              onPress={() => handleCardPress(item.id)}
              onDragStart={handleCardDragStart}
              onDragMove={handleCardDragMove}
              onDragDrop={handleCardDragDrop}
              onDragCancel={handleCardDragCancel}
              accessibilityLabel={label}
              accessibilityHint={accessibilityHint}
              selected={isSelected}
              testID={`quiet-shadows-card-${item.id}`}
              cardStyle={(pressed) => [
                styles.pictureCard,
                { width: slotSize, height: slotSize },
                !isMatched && tonalLip(isTargetHint ? seaInk : lipColor, pressed && !isComplete),
                isSelected && styles.pictureCardSelected,
                isTargetHint && styles.pictureCardHinted,
                isDimmed && styles.dimmed,
                isMatched && styles.pictureCardMatched,
              ]}
            >
              {isMatched ? (
                <View aria-hidden accessibilityElementsHidden>
                  <ControlIcon name='check' color={mossInk} size={20} strokeWidth={2.2} />
                </View>
              ) : (
                <>
                  <GamePicture name={item.name} size={imageSize} />
                  {isTargetHint && isModelled && selectedShadowId !== null ? (
                    <View
                      style={styles.cornerCue}
                      aria-hidden
                      testID={`quiet-shadows-model-cue-${item.id}`}
                    >
                      <ControlIcon name='tap' color={seaInk} size={16} />
                    </View>
                  ) : null}
                </>
              )}
            </DraggableShadowCard>
          );
        })}
      </View>

      <View accessibilityLiveRegion={Platform.OS === 'ios' ? undefined : 'polite'}>
        {feedback && !(isComplete && !autoAdvance) ? (
          <View style={styles.feedbackRow}>
            {!isComplete && guidedRound.incorrectAttempts > 0 ? (
              <View testID='quiet-shadows-retry-cue'>
                <ControlIcon name='repeat' color={colors.text} size={18} />
              </View>
            ) : null}
            <Text style={styles.feedback} testID='quiet-shadows-feedback'>
              {feedback}
            </Text>
          </View>
        ) : null}
      </View>

      {!isComplete ? (
        <GuidedPracticePrompt
          state={guidedRound}
          hint={hintMessage}
          model={modelText ? <Text style={styles.feedback}>{modelText}</Text> : undefined}
          onHint={triggerHint}
          hintLabel={t('games.quietShadows.hintButton')}
          hideActions={inShell}
        />
      ) : null}

      {isComplete && !autoAdvance ? (
        <GameCompletion
          message={t('games.quietShadows.completed')}
          onReplay={startNextShelf}
          onHome={onHome}
          testID='quiet-shadows-completion'
        />
      ) : null}

      {showPressureMetrics ? (
        <Text
          style={styles.meta}
          accessibilityLabel={t('games.quietShadows.shelvesAccessibilityLabel', {
            count: completedShelves,
          })}
          testID='quiet-shadows-stats'
        >
          {t('games.quietShadows.completedShelves')}: {completedShelves}
        </Text>
      ) : null}
    </View>
  );

  return renderShell ? renderShell(prompt, actions, board, more) : board;
};

const createStyles = (colors: ThemeColors, inShell: boolean) => {
  const paper = colors.background;
  const sheet = colors.surface ?? colors.cardFront ?? paper;
  const well = colors.sunken ?? colors.surfaceGame ?? paper;
  const line = colors.line ?? colors.border ?? colors.textLight;
  const lip = colors.lip ?? colors.border ?? line;
  const outline = colors.outline ?? colors.textLight ?? colors.text;
  const mossFill = colors.moss ?? colors.sage ?? colors.success;
  const mossInk = colors.mossInk ?? colors.sageInk ?? colors.text;
  const seaFill = colors.sea ?? colors.sky ?? colors.primary;
  const seaInk = colors.seaInk ?? colors.skyInk ?? colors.text;
  const selectedRing = colors.textLight ?? colors.text;

  return StyleSheet.create({
    container: inShell
      ? {
          alignItems: 'center',
          justifyContent: 'space-evenly',
          paddingVertical: Space.xl,
          minHeight: 400,
        }
      : {
          alignItems: 'center',
          borderRadius: Radius.well,
          backgroundColor: well,
          borderWidth: 1,
          borderColor: line,
          padding: Space.md,
        },
    instruction: {
      ...TypeStyle.prompt,
      color: colors.text,
      textAlign: 'center',
      marginBottom: Space.md,
    },
    row: {
      flexDirection: 'row',
      justifyContent: 'center',
      alignItems: 'center',
      width: '100%',
    },
    rowWrap: {
      flexWrap: 'wrap',
    },
    trayRow: {
      alignItems: 'flex-start',
      zIndex: 20,
    },
    // Recessed shadow slots: flat paper inset with dashed outline border (no lip).
    shadowSlot: {
      borderRadius: Radius.card,
      borderWidth: 2,
      borderStyle: 'dashed',
      borderColor: outline,
      backgroundColor: paper,
      alignItems: 'center',
      justifyContent: 'center',
      minWidth: HitTarget.comfortable,
      minHeight: HitTarget.comfortable,
    },
    shadowSlotSelected: {
      borderStyle: 'solid',
      borderColor: selectedRing,
      backgroundColor: sheet,
    },
    shadowSlotHinted: {
      backgroundColor: seaFill,
      borderColor: seaInk,
    },
    shadowSlotModelled: {
      borderStyle: 'solid',
    },
    shadowSlotMatched: {
      backgroundColor: mossFill,
      borderColor: mossInk,
      borderStyle: 'solid',
    },
    slotPressed: {
      backgroundColor: well,
    },
    shelfRail: {
      width: '92%',
      height: 4,
      borderRadius: Radius.full,
      backgroundColor: lip,
      marginVertical: Space.xl,
    },
    // Raised picture cards: sheet with 2.5px constant border (so selection never jumps) + 3px lip.
    pictureCard: {
      borderRadius: Radius.card,
      borderWidth: 2.5,
      borderColor: line,
      backgroundColor: sheet,
      alignItems: 'center',
      justifyContent: 'center',
      minWidth: HitTarget.comfortable,
      minHeight: HitTarget.comfortable,
    },
    pictureCardSelected: {
      borderColor: selectedRing,
    },
    pictureCardHinted: {
      backgroundColor: seaFill,
      borderColor: seaInk,
    },
    pictureCardMatched: {
      backgroundColor: well,
      borderColor: line,
      borderStyle: 'dashed',
      opacity: 0.48,
    },
    dimmed: {
      opacity: MISMATCH_OPACITY,
    },
    matchBadge: {
      position: 'absolute',
      top: Space.xs,
      right: Space.xs,
      width: 24,
      height: 24,
      borderRadius: Radius.full,
      backgroundColor: mossFill,
      borderWidth: 1.5,
      borderColor: mossInk,
      alignItems: 'center',
      justifyContent: 'center',
    },
    cornerCue: {
      position: 'absolute',
      top: Space.xs,
      right: Space.xs,
    },
    feedbackRow: {
      flexDirection: 'row',
      justifyContent: 'center',
      alignItems: 'center',
      gap: Space.xs,
      marginTop: Space.base,
    },
    feedback: {
      ...TypeStyle.bodySm,
      color: colors.text,
      textAlign: 'center',
      flexShrink: 1,
    },
    meta: {
      ...TypeStyle.helper,
      color: colors.textLight ?? colors.text,
      marginTop: Space.sm,
      textAlign: 'center',
    },
  });
};
