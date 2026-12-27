import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Image,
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
import { getGamePresentationPolicy } from '../utils/gamePresentationPolicy';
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
  const [feedback, setFeedback] = useState<string | null>(null);
  const [completedShelves, setCompletedShelves] = useState(0);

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

  const gap = shelfSize === 4 && width < 360 ? Space.sm : Space.md;
  const maxSlot = shelfSize === 4 ? 120 : 136;
  const maxFromWidth = Math.floor((width - gap * (shelfSize - 1)) / shelfSize);
  const maxFromHeight = Math.max(
    HitTarget.comfortable,
    Math.floor((height - Space.xl * 2 - Space.lg) / 2.2),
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
      <View style={[styles.row, { gap }]} testID='quiet-shadows-shelf'>
        {round.shadows.map((item, index) => {
          const isMatched = matchedSet.has(item.id);
          const isSelected = !isMatched && selectedShadowId === item.id;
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
            <Pressable
              key={item.id}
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
                isTargetHint && styles.shadowSlotHinted,
                isTargetHint && isModelled && styles.shadowSlotModelled,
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
                    tintColor={isTargetHint ? seaInk : outlineColor}
                    resolvedMode={resolvedMode}
                    emphasized={isSelected || isTargetHint}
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

      {/* Bottom tray: raised shuffled picture cards */}
      <View style={[styles.row, styles.trayRow, { gap }]} testID='quiet-shadows-tray'>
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
            <Pressable
              key={item.id}
              onPress={() => handleCardPress(item.id)}
              disabled={isMatched || isComplete}
              accessibilityRole='button'
              accessibilityLabel={label}
              accessibilityHint={accessibilityHint}
              accessibilityState={{ selected: isSelected, disabled: isMatched || isComplete }}
              testID={`quiet-shadows-card-${item.id}`}
              style={({ pressed }) => [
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
            </Pressable>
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
      ? { alignItems: 'center', paddingVertical: Space.xs }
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
    trayRow: {
      alignItems: 'flex-start',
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
      marginVertical: Space.lg,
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
