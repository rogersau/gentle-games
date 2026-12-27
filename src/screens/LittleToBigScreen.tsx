import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Platform, StyleSheet, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import { LittleToBigBoard } from '../components/LittleToBigBoard';
import { useSettings } from '../context/SettingsContext';
import { getGameSettings, type LittleToBigCount, type LittleToBigOrder } from '../games/settings';
import { useGuidedRound } from '../guided-practice/controller';
import type { TranslationKey } from '../i18n/types';
import { AppButton, GuidedPracticePrompt, SegmentedControl } from '../ui/components';
import { ControlIcon } from '../ui/components/ControlIcon';
import { GameCompletion, GameShell } from '../ui/components/GameShell';
import { calculateGameBoardSize, useMeasuredGameViewport } from '../ui/gameLayout';
import { Radius, Space, TypeStyle } from '../ui/tokens';
import { getGamePresentationPolicy } from '../utils/gamePresentationPolicy';
import {
  createLittleToBigRound,
  getNextTheme,
  isItemPlaced,
  isLineupComplete,
  LITTLE_TO_BIG_COUNTS,
  LITTLE_TO_BIG_ORDERS,
  LITTLE_TO_BIG_THEMES,
  placeItemInSlot,
  resolveGuidedHintTarget,
  undoLastPlacement,
  type LittleToBigRound,
  type LittleToBigThemeId,
} from '../utils/littleToBigLogic';
import { playCompleteSound, playMatchSound } from '../utils/sounds';
import { useReducedMotion, useThemeColors } from '../utils/theme';

const MISMATCH_DIM_MS = 900;
const AUTO_ADVANCE_DELAY_MS = 1600;

export const LittleToBigScreen: React.FC = () => {
  const navigation = useNavigation();
  const { t } = useTranslation();
  const { colors } = useThemeColors();
  const { settings, updateGameSettings } = useSettings();
  const reducedMotion = useReducedMotion();
  const { viewport, onLayout } = useMeasuredGameViewport();

  const littleToBigSettings = getGameSettings(settings, 'little-to-big');
  const { showPressureMetrics } = getGamePresentationPolicy(settings);
  const autoAdvance = settings.autoAdvance !== false;

  const roundCounterRef = useRef(1);
  const dimTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const prevExternalSettingsRef = useRef({
    itemCount: littleToBigSettings.itemCount,
    order: littleToBigSettings.order,
  });

  const [round, setRound] = useState<LittleToBigRound>(() =>
    createLittleToBigRound({
      itemCount: littleToBigSettings.itemCount,
      order: littleToBigSettings.order,
      theme: 'pebbles',
      roundId: 1,
    }),
  );
  const roundRef = useRef(round);
  roundRef.current = round;
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);
  const [selectedSlotIndex, setSelectedSlotIndex] = useState<number | null>(null);
  const [dimmedItemId, setDimmedItemId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [guidedPreferredRank, setGuidedPreferredRank] = useState<number | null>(null);
  const [completedCount, setCompletedCount] = useState(0);

  const {
    guidedRound,
    attempt: attemptGuided,
    showHint: showHintGuided,
    reset: resetGuided,
  } = useGuidedRound({ hintAfter: 1, modelAfter: 2 });

  const boardSize = useMemo(
    () =>
      calculateGameBoardSize(viewport, {
        horizontalPadding: Space.md * 2 + Space.sm * 2 + 4,
        verticalReserve: 220,
        compactMinHeight: 220,
        maxHeightRatio: 0.62,
      }),
    [viewport],
  );

  const clearDimTimer = useCallback(() => {
    if (dimTimerRef.current !== null) {
      clearTimeout(dimTimerRef.current);
      dimTimerRef.current = null;
    }
  }, []);

  useEffect(() => () => clearDimTimer(), [clearDimTimer]);

  const startRound = useCallback(
    (nextCount: LittleToBigCount, nextOrder: LittleToBigOrder, nextTheme: LittleToBigThemeId) => {
      clearDimTimer();
      roundCounterRef.current += 1;
      setRound(
        createLittleToBigRound({
          itemCount: nextCount,
          order: nextOrder,
          theme: nextTheme,
          roundId: roundCounterRef.current,
        }),
      );
      setSelectedItemId(null);
      setSelectedSlotIndex(null);
      setDimmedItemId(null);
      setFeedback(null);
      setGuidedPreferredRank(null);
      resetGuided();
    },
    [clearDimTimer, resetGuided],
  );

  useEffect(() => {
    const prev = prevExternalSettingsRef.current;
    if (
      prev.itemCount === littleToBigSettings.itemCount &&
      prev.order === littleToBigSettings.order
    ) {
      return;
    }
    prevExternalSettingsRef.current = {
      itemCount: littleToBigSettings.itemCount,
      order: littleToBigSettings.order,
    };
    const current = roundRef.current;
    if (
      current.itemCount === littleToBigSettings.itemCount &&
      current.order === littleToBigSettings.order
    ) {
      return;
    }
    startRound(littleToBigSettings.itemCount, littleToBigSettings.order, current.theme);
  }, [littleToBigSettings.itemCount, littleToBigSettings.order, startRound]);

  const isComplete = isLineupComplete(round);
  const canUndo = !isComplete && round.history.length > 0;

  const handleNextLineup = useCallback(() => {
    startRound(round.itemCount, round.order, getNextTheme(round.theme));
  }, [round.itemCount, round.order, round.theme, startRound]);

  useEffect(() => {
    if (!isComplete || !autoAdvance) return;
    const timer = setTimeout(handleNextLineup, AUTO_ADVANCE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [autoAdvance, handleNextLineup, isComplete]);

  const tryPlace = useCallback(
    (itemId: string, slotIndex: number, preferredRankOnMismatch: number | null) => {
      clearDimTimer();
      const result = placeItemInSlot(round, itemId, slotIndex);
      setSelectedItemId(null);
      setSelectedSlotIndex(null);

      if (result.matched) {
        const finished = isLineupComplete(result.round);
        setRound(result.round);
        setDimmedItemId(null);
        setFeedback(null);
        setGuidedPreferredRank(null);

        if (finished) {
          attemptGuided(true);
          setCompletedCount((prev) => prev + 1);
          if (settings.soundEnabled && settings.soundVolume > 0) {
            void playCompleteSound(settings);
          }
          if (Platform.OS === 'ios') {
            AccessibilityInfo.announceForAccessibility(t('games.littleToBig.completed'));
          }
          return;
        }

        resetGuided();
        if (settings.soundEnabled && settings.soundVolume > 0) {
          void playMatchSound(settings);
        }
        return;
      }

      // Gentle mismatch: softly dim the card and return — never red, shake, or buzzer.
      setDimmedItemId(itemId);
      setGuidedPreferredRank(preferredRankOnMismatch);
      attemptGuided(false);
      const retryMessage = t('games.littleToBig.tryAnotherSpot');
      setFeedback(retryMessage);
      if (Platform.OS === 'ios') {
        AccessibilityInfo.announceForAccessibility(retryMessage);
      }
      dimTimerRef.current = setTimeout(() => {
        setDimmedItemId(null);
        dimTimerRef.current = null;
      }, MISMATCH_DIM_MS);
    },
    [attemptGuided, clearDimTimer, resetGuided, round, settings, t],
  );

  const handleSelectItem = useCallback(
    (itemId: string) => {
      if (isComplete || isItemPlaced(round, itemId)) return;
      clearDimTimer();
      setDimmedItemId(null);

      if (selectedSlotIndex !== null) {
        const targetSlot = round.slots[selectedSlotIndex];
        tryPlace(itemId, selectedSlotIndex, targetSlot ? targetSlot.expectedRank : null);
        return;
      }

      setFeedback(null);
      setSelectedItemId((prev) => (prev === itemId ? null : itemId));
    },
    [clearDimTimer, isComplete, round, selectedSlotIndex, tryPlace],
  );

  const handleSelectSlot = useCallback(
    (slotIndex: number) => {
      if (isComplete) return;
      const slot = round.slots[slotIndex];
      if (!slot || slot.placedItemId !== null) return;
      clearDimTimer();
      setDimmedItemId(null);

      if (selectedItemId !== null) {
        const chosenItem = round.items.find((item) => item.id === selectedItemId);
        tryPlace(selectedItemId, slotIndex, chosenItem ? chosenItem.sizeRank : null);
        return;
      }

      setFeedback(null);
      setSelectedSlotIndex((prev) => (prev === slotIndex ? null : slotIndex));
    },
    [clearDimTimer, isComplete, round, selectedItemId, tryPlace],
  );

  const handleDropItemOnSlot = useCallback(
    (itemId: string, slotIndex: number) => {
      if (isComplete) return;
      const slot = round.slots[slotIndex];
      if (!slot || slot.placedItemId !== null) return;
      const chosenItem = round.items.find((item) => item.id === itemId);
      tryPlace(itemId, slotIndex, chosenItem ? chosenItem.sizeRank : null);
    },
    [isComplete, round.items, round.slots, tryPlace],
  );

  const handleUndo = useCallback(() => {
    if (!canUndo) return;
    clearDimTimer();
    setRound((prev) => undoLastPlacement(prev));
    setSelectedItemId(null);
    setSelectedSlotIndex(null);
    setDimmedItemId(null);
    setFeedback(null);
    setGuidedPreferredRank(null);
    resetGuided();
  }, [canUndo, clearDimTimer, resetGuided]);

  const handleHint = useCallback(() => {
    if (isComplete) return;
    clearDimTimer();
    setDimmedItemId(null);
    setFeedback(null);
    showHintGuided();
  }, [clearDimTimer, isComplete, showHintGuided]);

  const handleChangeCount = useCallback(
    (nextCount: LittleToBigCount) => {
      void updateGameSettings('little-to-big', { itemCount: nextCount });
      startRound(nextCount, round.order, round.theme);
    },
    [round.order, round.theme, startRound, updateGameSettings],
  );

  const handleChangeOrder = useCallback(
    (nextOrder: LittleToBigOrder) => {
      void updateGameSettings('little-to-big', { order: nextOrder });
      startRound(round.itemCount, nextOrder, round.theme);
    },
    [round.itemCount, round.theme, startRound, updateGameSettings],
  );

  const handleChangeTheme = useCallback(
    (nextTheme: LittleToBigThemeId) => {
      startRound(round.itemCount, round.order, nextTheme);
    },
    [round.itemCount, round.order, startRound],
  );

  const guidedHintTarget = useMemo(
    () => resolveGuidedHintTarget(round, selectedItemId, selectedSlotIndex, guidedPreferredRank),
    [guidedPreferredRank, round, selectedItemId, selectedSlotIndex],
  );

  const guidedModelItem = guidedHintTarget
    ? round.items.find((item) => item.id === guidedHintTarget.itemId)
    : undefined;
  const guidedModelMessage =
    guidedHintTarget && guidedModelItem
      ? t('games.littleToBig.modelPrompt', {
          size: t(`games.littleToBig.sizes.${guidedModelItem.sizeWord}` as TranslationKey),
          item: t(`games.littleToBig.themeItems.${round.theme}` as TranslationKey),
          spot: guidedHintTarget.slotIndex + 1,
        })
      : null;

  const prompt = t(
    round.order === 'smallest-first'
      ? 'games.littleToBig.instructionSmallestFirst'
      : 'games.littleToBig.instructionBiggestFirst',
  );
  const hintActive = guidedRound.phase === 'hinted' || guidedRound.phase === 'modelled';

  return (
    <GameShell
      onLayout={onLayout}
      testID='little-to-big-screen'
      title={t('games.littleToBig.title')}
      prompt={prompt}
      onHome={() => navigation.goBack()}
      stageStyle={styles.stage}
      actions={
        isComplete ? (
          autoAdvance ? (
            <AppButton
              size='md'
              variant='primary'
              icon='next'
              label={t('games.littleToBig.nextLineup')}
              accessibilityHint={t('games.littleToBig.nextLineupHint')}
              onPress={handleNextLineup}
              testID='little-to-big-next'
            />
          ) : undefined
        ) : (
          <View style={styles.actionsRow} testID='little-to-big-actions'>
            <AppButton
              size='sm'
              variant='ghost'
              icon='undo'
              label={t('games.littleToBig.undo')}
              accessibilityHint={t('games.littleToBig.undoHint')}
              disabled={!canUndo}
              onPress={handleUndo}
              testID='little-to-big-undo'
            />
            <AppButton
              size='sm'
              variant='secondary'
              icon='eye'
              label={t('games.littleToBig.hint')}
              accessibilityHint={t('games.littleToBig.hintHint')}
              disabled={hintActive}
              onPress={handleHint}
              testID='little-to-big-hint'
            />
          </View>
        )
      }
      more={(close) => (
        <>
          <Text accessibilityRole='header' style={[TypeStyle.label, { color: colors.textLight }]}>
            {t('games.littleToBig.more.countTitle')}
          </Text>
          <SegmentedControl<LittleToBigCount>
            value={round.itemCount}
            onValueChange={(next) => {
              handleChangeCount(next);
              close();
            }}
            options={LITTLE_TO_BIG_COUNTS.map((count) => ({
              value: count,
              label: t(`games.littleToBig.counts.${count}` as TranslationKey),
              testID: `little-to-big-count-${count}`,
            }))}
          />

          <Text accessibilityRole='header' style={[TypeStyle.label, { color: colors.textLight }]}>
            {t('games.littleToBig.more.orderTitle')}
          </Text>
          <SegmentedControl<LittleToBigOrder>
            value={round.order}
            wrap
            onValueChange={(next) => {
              handleChangeOrder(next);
              close();
            }}
            options={LITTLE_TO_BIG_ORDERS.map((orderValue) => ({
              value: orderValue,
              label: t(`games.littleToBig.orders.${orderValue}` as TranslationKey),
              testID: `little-to-big-order-${orderValue}`,
            }))}
          />

          <Text accessibilityRole='header' style={[TypeStyle.label, { color: colors.textLight }]}>
            {t('games.littleToBig.more.themeTitle')}
          </Text>
          <SegmentedControl<LittleToBigThemeId>
            value={round.theme}
            wrap
            onValueChange={(next) => {
              handleChangeTheme(next);
              close();
            }}
            options={LITTLE_TO_BIG_THEMES.map((themeId) => ({
              value: themeId,
              label: t(`games.littleToBig.themes.${themeId}` as TranslationKey),
              testID: `little-to-big-theme-${themeId}`,
            }))}
          />
        </>
      )}
    >
      <LittleToBigBoard
        width={boardSize.width}
        round={round}
        selectedItemId={selectedItemId}
        selectedSlotIndex={selectedSlotIndex}
        dimmedItemId={dimmedItemId}
        guidedPhase={guidedRound.phase}
        guidedTarget={hintActive ? guidedHintTarget : null}
        reducedMotion={reducedMotion}
        onSelectItem={handleSelectItem}
        onSelectSlot={handleSelectSlot}
        onDropItemOnSlot={handleDropItemOnSlot}
        accessibilityLabel={t('games.littleToBig.boardAccessibility')}
      />

      <View accessibilityLiveRegion={Platform.OS === 'ios' ? undefined : 'polite'}>
        {feedback && !isComplete ? (
          <View style={styles.feedbackRow}>
            <View testID='little-to-big-retry-cue'>
              <ControlIcon name='repeat' color={colors.text} size={18} />
            </View>
            <Text
              testID='little-to-big-feedback'
              style={[TypeStyle.bodySm, styles.feedbackText, { color: colors.text }]}
            >
              {feedback}
            </Text>
          </View>
        ) : null}
      </View>

      {!isComplete ? (
        <GuidedPracticePrompt
          state={guidedRound}
          hint={t('games.littleToBig.hintPrompt')}
          model={
            guidedModelMessage ? (
              <Text
                testID='little-to-big-model-prompt'
                style={[TypeStyle.bodySm, styles.feedbackText, { color: colors.text }]}
              >
                {guidedModelMessage}
              </Text>
            ) : null
          }
          hideActions
        />
      ) : null}

      {isComplete ? (
        autoAdvance ? (
          <View
            style={[
              styles.completionBanner,
              { backgroundColor: colors.moss, borderColor: colors.mossInk },
            ]}
            testID='little-to-big-completion'
          >
            <ControlIcon name='check' size={20} color={colors.mossInk} strokeWidth={2.5} />
            <Text
              style={[TypeStyle.prompt, { color: colors.mossInk }]}
              accessibilityLiveRegion='polite'
            >
              {t('games.littleToBig.completed')}
            </Text>
          </View>
        ) : (
          <GameCompletion
            message={t('games.littleToBig.completed')}
            onReplay={handleNextLineup}
            onHome={() => navigation.goBack()}
            testID='little-to-big-completion'
          />
        )
      ) : null}

      {showPressureMetrics ? (
        <Text
          testID='little-to-big-counter'
          style={[TypeStyle.helper, styles.counterText, { color: colors.textLight }]}
          accessibilityLabel={t('games.littleToBig.completedCountAccessibility', {
            count: completedCount,
          })}
        >
          {t('games.littleToBig.completedCount', { count: completedCount })}
        </Text>
      ) : null}
    </GameShell>
  );
};

const styles = StyleSheet.create({
  stage: {
    gap: Space.md,
    paddingHorizontal: Space.sm,
    paddingVertical: Space.md,
  },
  actionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    alignItems: 'center',
    gap: Space.sm,
  },
  feedbackRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Space.xs,
  },
  feedbackText: {
    textAlign: 'center',
    flexShrink: 1,
  },
  completionBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Space.sm,
    paddingHorizontal: Space.lg,
    paddingVertical: Space.md,
    borderRadius: Radius.card,
    borderWidth: 2,
  },
  counterText: {
    textAlign: 'center',
  },
});
