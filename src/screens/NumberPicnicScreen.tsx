import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import type { NumberPicnicMode, NumberPicnicStage, ThemeColors } from '../types';
import { useSettings } from '../context/SettingsContext';
import { getNumberPicnicPoolSize, useNumberPicnicGame } from '../utils/numberPicnicLogic';
import { playCompleteSound, playFlipSound, playMatchSound } from '../utils/sounds';
import { useThemeColors } from '../utils/theme';
import {
  AppButton,
  AppCard,
  AppModal,
  AppScreen,
  GameHeader,
  GuidedPracticePrompt,
  SegmentedControl,
} from '../ui/components';
import { Mochi } from '../components/Mochi';
import { ControlIcon } from '../ui/components/ControlIcon';
import { GamePrompt } from '../ui/components/GameShell';
import { Radius, Space, TypeStyle } from '../ui/tokens';
import {
  NumberPicnicChoice,
  type NumberPicnicChoiceTone,
} from '../components/numberpicnic/NumberPicnicChoice';
import { NumberPicnicRepresentation } from '../components/numberpicnic/NumberPicnicRepresentation';
import { PicnicBasket } from '../components/numberpicnic/PicnicBasket';
import { PicnicBlanket } from '../components/numberpicnic/PicnicBlanket';
import { getGameSettings, maxQuantityToStage, stageToMaxQuantity } from '../games/settings';
import type { TranslationKey } from '../i18n/types';

export const NumberPicnicScreen: React.FC = () => {
  const navigation = useNavigation();
  const { settings, updateGameSettings } = useSettings();
  const { colors } = useThemeColors();
  const { t } = useTranslation();
  const { height: screenHeight } = useWindowDimensions();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const basketRef = useRef<View>(null);
  const [showComparisonExample, setShowComparisonExample] = useState(false);
  const [optionsOpen, setOptionsOpen] = useState(false);
  const picnicSettings = getGameSettings(settings, 'number-picnic');
  const autoAdvance = settings.autoAdvance !== false;
  const stage = picnicSettings.stage ?? maxQuantityToStage(picnicSettings.maxQuantity);
  const {
    prompt,
    basketCount,
    isDragging,
    isOverBasket,
    blanketItemIds,
    basketItems,
    basketItemIds,
    isComplete,
    hasCompletionAnnouncement,
    guidedRound,
    handleDropStart,
    handleItemDrop,
    handleBasketItemPress,
    handleUndo,
    handleReset,
    handleDropEnd,
    handleDragOverBasket,
    handleChoice,
    showHint,
    startNewRound,
  } = useNumberPicnicGame(stage, {
    mode: picnicSettings.mode,
    settings,
    spokenCounting: picnicSettings.spokenCounting,
  });

  const { mode, targetCount, representation, comparison } = prompt;
  const [lastPick, setLastPick] = useState<{
    prompt: typeof prompt;
    id: string;
    correct: boolean;
  } | null>(null);
  const wrongPickId = lastPick?.prompt === prompt && !lastPick.correct ? lastPick.id : null;

  useEffect(() => {
    if (!wrongPickId) return;
    const timer = setTimeout(() => setLastPick(null), 1200);
    return () => clearTimeout(timer);
  }, [wrongPickId]);

  useEffect(() => {
    if (!autoAdvance || !isComplete) return;
    const timer = setTimeout(() => {
      setShowComparisonExample(false);
      startNewRound();
    }, 1600);
    return () => clearTimeout(timer);
  }, [autoAdvance, isComplete, startNewRound]);

  const getItemName = (count: number) => {
    const form = count === 1 ? 'itemsSingular' : 'items';
    return t(`games.numberPicnic.${form}.${prompt.itemName}` as TranslationKey);
  };
  const countWord = (count: number) =>
    t(`games.numberPicnic.itemCount.${count === 1 ? 'one' : 'other'}`);
  const targetItemName = getItemName(targetCount);
  const singleItemName = getItemName(1);
  const isPlacementMode = mode === 'make-amount' || mode === 'add-one-more';
  const compactPlacement = isPlacementMode && screenHeight <= 560;
  const initialCount = mode === 'add-one-more' ? targetCount - 1 : 0;
  const comparisonWord = comparison ? t(`games.numberPicnic.comparison.${comparison}`) : '';

  const instruction =
    mode === 'match-numeral'
      ? t('games.numberPicnic.modes.matchNumeral.instruction')
      : mode === 'more-fewer'
        ? t('games.numberPicnic.modes.moreFewer.instruction', { comparison: comparisonWord })
        : mode === 'add-one-more'
          ? t('games.numberPicnic.modes.addOneMore.instruction', {
              count: initialCount,
              target: targetCount,
              item: getItemName(initialCount),
            })
          : t(
              mode === 'find-amount'
                ? 'games.numberPicnic.modes.findAmount.instruction'
                : 'games.numberPicnic.modes.makeAmount.instruction',
              { count: targetCount, item: targetItemName },
            );

  const repLabelKey =
    mode === 'match-numeral'
      ? 'games.numberPicnic.representation.quantityAccessibilityLabel'
      : 'games.numberPicnic.representation.accessibilityLabel';
  const targetLabel = t(repLabelKey, { count: targetCount, itemWord: countWord(targetCount) });

  const { phase } = guidedRound;
  const choices = mode === 'more-fewer' ? prompt.groups : prompt.choices;
  const bestGroup =
    mode === 'more-fewer' && comparison && prompt.groups.length > 0
      ? prompt.groups.reduce((best, g) =>
          (comparison === 'more' ? g.quantity > best.quantity : g.quantity < best.quantity)
            ? g
            : best,
        )
      : undefined;
  const modelGroup = phase === 'modelled' ? bestGroup : undefined;
  const correctChoiceId =
    mode === 'more-fewer'
      ? bestGroup?.id
      : prompt.choices.find((choice) => choice.quantity === targetCount)?.id;

  const choiceTone = (id: string): NumberPicnicChoiceTone =>
    isComplete
      ? id === correctChoiceId
        ? 'matched'
        : 'idle'
      : id === wrongPickId
        ? 'dimmed'
        : phase === 'modelled' && id === correctChoiceId
          ? 'hint'
          : 'idle';
  const groupTitle = (id: string) =>
    t(id === 'left' ? 'games.numberPicnic.groups.left' : 'games.numberPicnic.groups.right');
  const groupLabel = (group: { id: string; quantity: number }) =>
    t('games.numberPicnic.groupAccessibilityLabel', {
      group: groupTitle(group.id),
      count: group.quantity,
      itemWord: countWord(group.quantity),
    });

  const choiceFeedback = isComplete
    ? t('games.numberPicnic.feedback.complete')
    : mode === 'more-fewer'
      ? t('games.numberPicnic.guidance.comparisonNeutral', { comparison: comparisonWord })
      : mode === 'match-numeral'
        ? t('games.numberPicnic.guidance.matchNumeralNeutral')
        : t('games.numberPicnic.guidance.neutral', { target: targetCount, item: targetItemName });
  const hint =
    mode === 'more-fewer'
      ? t('games.numberPicnic.guidance.comparisonHint', { comparison: comparisonWord })
      : mode === 'match-numeral'
        ? t('games.numberPicnic.guidance.matchNumeralHint')
        : t('games.numberPicnic.guidance.findAmountHint', { target: targetCount });

  const controlSize = compactPlacement ? 'sm' : 'md';
  const nothingAdded = isDragging || basketCount === initialCount;
  const resetAndAdvance = () => {
    setShowComparisonExample(false);
    startNewRound();
  };
  const choiceHint = t(
    mode === 'match-numeral'
      ? 'games.numberPicnic.numeralChoiceHint'
      : 'games.numberPicnic.choiceHint',
  );
  const choiceLabel = (choice: { id: string; quantity: number }) =>
    mode === 'more-fewer'
      ? groupLabel(choice)
      : mode === 'match-numeral'
        ? t('games.numberPicnic.numeralChoiceAccessibilityLabel', { numeral: choice.quantity })
        : t('games.numberPicnic.choiceAccessibilityLabel', {
            count: choice.quantity,
            itemWord: countWord(choice.quantity),
          });
  const modelLabel = modelGroup
    ? groupLabel(modelGroup)
    : t('games.numberPicnic.representation.accessibilityLabel', {
        count: targetCount,
        itemWord: countWord(targetCount),
      });

  const handleDropWithSound = (itemId: number) => {
    const nextCount = basketCount + 1;
    handleItemDrop(itemId);
    if (nextCount >= targetCount) {
      void playCompleteSound(settings);
    } else {
      void playFlipSound(settings);
    }
  };

  const handleChoiceWithSound = (choiceId: string) => {
    const correct = handleChoice(choiceId);
    setLastPick({ prompt, id: choiceId, correct });
    if (correct) {
      void playMatchSound(settings);
    }
  };

  const stageOptions: { value: NumberPicnicStage; label: string }[] = [
    { value: '1-3', label: t('settings.numberPicnic.stage.oneToThree') },
    { value: '1-5', label: t('settings.numberPicnic.stage.oneToFive') },
    { value: '6-10', label: t('settings.numberPicnic.stage.sixToTen') },
  ];

  const modeOptions: { value: NumberPicnicMode; label: string }[] = (
    [
      ['make-amount', 'settings.numberPicnic.modes.makeAmount'],
      ['find-amount', 'settings.numberPicnic.modes.findAmount'],
      ['match-numeral', 'settings.numberPicnic.modes.matchNumeral'],
      ['more-fewer', 'settings.numberPicnic.modes.moreFewer'],
      ['add-one-more', 'settings.numberPicnic.modes.addOneMore'],
    ] as const
  )
    .filter(([value]) => value !== 'add-one-more' || stage === '6-10')
    .map(([value, labelKey]) => ({ value, label: t(labelKey) }));

  const placementControls = isPlacementMode && (
    <View style={[styles.controls, compactPlacement && styles.fixedControls]}>
      <AppButton
        label={t('games.numberPicnic.undo')}
        onPress={handleUndo}
        variant='ghost'
        size={controlSize}
        disabled={nothingAdded}
        accessibilityHint={t('games.numberPicnic.undoHint')}
        testID='number-picnic-undo'
      />
      <AppButton
        label={t('games.numberPicnic.reset')}
        onPress={handleReset}
        variant='ghost'
        size={controlSize}
        disabled={nothingAdded}
        accessibilityHint={t('games.numberPicnic.resetHint')}
        testID='number-picnic-reset'
      />
      <AppButton
        label={t('games.numberPicnic.nextPicnic')}
        onPress={startNewRound}
        variant={isComplete ? 'primary' : 'ghost'}
        size={controlSize}
        disabled={isDragging}
        accessibilityHint={t('games.numberPicnic.nextPicnicHint')}
        testID='number-picnic-next'
      />
      <AppButton
        label={t('games.numberPicnic.moreOptions')}
        icon='more'
        onPress={() => setOptionsOpen(true)}
        variant='ghost'
        size={controlSize}
        disabled={isDragging}
        testID='number-picnic-options'
      />
    </View>
  );

  return (
    <AppScreen
      header={
        <GameHeader title={t('games.numberPicnic.title')} onBack={() => navigation.goBack()} />
      }
    >
      <ScrollView
        testID='number-picnic-scroll'
        contentContainerStyle={[styles.scrollContent, compactPlacement && styles.compactScroll]}
        scrollEnabled={!isDragging}
      >
        <AppCard variant='elevated' style={compactPlacement ? styles.compactCard : styles.card}>
          <GamePrompt prompt={instruction} />
          {(isPlacementMode || mode === 'match-numeral') && (
            <NumberPicnicRepresentation
              representation={representation}
              accessibilityLabel={targetLabel}
              showNumeral={isPlacementMode}
              horizontal={compactPlacement}
              testID={
                isPlacementMode
                  ? 'number-picnic-target-representation'
                  : 'number-picnic-match-quantity'
              }
            />
          )}
          {mode === 'more-fewer' && comparison && (
            <>
              <AppButton
                icon='eye'
                variant='ghost'
                size='sm'
                label={t(
                  showComparisonExample
                    ? 'games.numberPicnic.guidance.hideComparisonExample'
                    : 'games.numberPicnic.guidance.showComparisonExample',
                )}
                accessibilityState={{ expanded: showComparisonExample }}
                onPress={() => setShowComparisonExample((visible) => !visible)}
              />
              {showComparisonExample && (
                <View
                  accessible
                  accessibilityRole='image'
                  accessibilityLabel={t(
                    comparison === 'more'
                      ? 'games.numberPicnic.guidance.moreExample'
                      : 'games.numberPicnic.guidance.fewerExample',
                  )}
                  style={styles.comparisonExample}
                  testID='number-picnic-comparison-example'
                >
                  {[2, 6].map((quantity) => {
                    const isAnswer = quantity === (comparison === 'more' ? 6 : 2);
                    return (
                      <View
                        key={quantity}
                        aria-hidden
                        style={[styles.exampleGroup, isAnswer && styles.exampleAnswer]}
                      >
                        {Array.from({ length: quantity }, (_, i) => (
                          <View key={i} style={styles.exampleDot} />
                        ))}
                        {isAnswer && (
                          <ControlIcon
                            name='check'
                            color={colors.mossInk ?? colors.sageInk ?? colors.text}
                            size={18}
                          />
                        )}
                      </View>
                    );
                  })}
                </View>
              )}
            </>
          )}
        </AppCard>

        {isPlacementMode ? (
          <>
            <PicnicBasket
              items={basketItems}
              itemIds={basketItemIds}
              itemName={singleItemName}
              removableItemIds={basketItemIds.slice(initialCount)}
              dropZoneRef={basketRef}
              targetCount={targetCount}
              onItemPress={handleBasketItemPress}
              isDragging={isDragging}
              isDropTarget={isOverBasket}
              isSuccess={isComplete}
              compact={compactPlacement}
              style={compactPlacement ? styles.compactBasket : styles.basket}
              accessibilityLabel={t('games.numberPicnic.basketAccessibilityLabel', {
                count: basketCount,
                target: targetCount,
                item: getItemName(basketCount),
              })}
              testID='picnic-basket'
            />
            <View style={styles.feedbackRow}>
              {isComplete && settings.showMochiInGames ? (
                <Mochi size='sm' animate={false} testID='number-picnic-completion-mochi' />
              ) : null}
              <Text
                style={styles.feedback}
                accessibilityLiveRegion={hasCompletionAnnouncement ? 'polite' : 'none'}
                testID={
                  hasCompletionAnnouncement ? 'number-picnic-completion-announcement' : undefined
                }
              >
                {t(
                  isComplete
                    ? 'games.numberPicnic.feedback.complete'
                    : 'games.numberPicnic.instruction',
                )}
              </Text>
            </View>
            <PicnicBlanket
              key={`${prompt.stage}-${mode}`}
              itemEmoji={prompt.itemEmoji}
              itemName={singleItemName}
              itemIds={blanketItemIds}
              firstItemId={initialCount}
              poolSize={getNumberPicnicPoolSize(targetCount)}
              onItemDrop={handleDropWithSound}
              onDropStart={handleDropStart}
              onDragOverBasket={handleDragOverBasket}
              onDropEnd={handleDropEnd}
              basketRef={basketRef}
              isComplete={isComplete}
              compact={compactPlacement}
              style={compactPlacement ? undefined : styles.blanket}
              testID='picnic-blanket'
            />
            {!compactPlacement && placementControls}
          </>
        ) : (
          <>
            <View style={styles.choices} testID='number-picnic-choices'>
              {choices.map((choice) => (
                <NumberPicnicChoice
                  key={choice.id}
                  representation={choice.representation}
                  display={mode === 'match-numeral' ? 'numeral' : 'quantity'}
                  title={mode === 'more-fewer' ? groupTitle(choice.id) : undefined}
                  label={choiceLabel(choice)}
                  accessibilityHint={choiceHint}
                  onPress={() => handleChoiceWithSound(choice.id)}
                  disabled={isComplete}
                  tone={choiceTone(choice.id)}
                  testID={`number-picnic-choice-${choice.id}`}
                />
              ))}
            </View>
            <GuidedPracticePrompt
              state={guidedRound}
              neutralFeedback={choiceFeedback}
              hint={hint}
              model={
                <View style={styles.model}>
                  {modelGroup && <Text style={styles.feedback}>{groupTitle(modelGroup.id)}</Text>}
                  <NumberPicnicRepresentation
                    representation={modelGroup?.representation ?? representation}
                    accessibilityLabel={modelLabel}
                    showNumeral={!modelGroup}
                    testID='number-picnic-model'
                  />
                </View>
              }
              hideActions
            />
            <View style={[styles.controls, styles.choiceControls]}>
              <AppButton
                label={t('games.numberPicnic.guidance.hintButton')}
                onPress={showHint}
                variant='ghost'
                disabled={phase !== 'independent'}
                testID='number-picnic-hint'
              />
              <AppButton
                label={t('games.numberPicnic.transfer')}
                onPress={resetAndAdvance}
                variant={isComplete ? 'primary' : 'ghost'}
                accessibilityHint={t('games.numberPicnic.transferHint')}
                testID='number-picnic-transfer'
              />
              <AppButton
                label={t('games.numberPicnic.moreOptions')}
                icon='more'
                onPress={() => setOptionsOpen(true)}
                variant='ghost'
                testID='number-picnic-options'
              />
            </View>
          </>
        )}
      </ScrollView>
      {compactPlacement && placementControls}
      <AppModal
        visible={optionsOpen}
        placement='bottom'
        onClose={() => setOptionsOpen(false)}
        title={t('games.numberPicnic.optionsTitle')}
      >
        <View style={styles.optionsSheet}>
          <Text style={[TypeStyle.label, { color: colors.text }]}>
            {t('settings.numberPicnic.stage.title')}
          </Text>
          <SegmentedControl<NumberPicnicStage>
            options={stageOptions}
            value={stage}
            wrap
            onValueChange={(nextStage) => {
              void updateGameSettings?.('number-picnic', {
                stage: nextStage,
                maxQuantity: stageToMaxQuantity(nextStage),
                mode:
                  nextStage !== '6-10' && picnicSettings.mode === 'add-one-more'
                    ? 'make-amount'
                    : picnicSettings.mode,
              });
            }}
          />
          <Text style={[TypeStyle.label, { color: colors.text }]}>
            {t('settings.numberPicnic.mode.title')}
          </Text>
          <SegmentedControl<NumberPicnicMode>
            options={modeOptions}
            value={picnicSettings.mode}
            wrap
            onValueChange={(nextMode) => {
              void updateGameSettings?.('number-picnic', { mode: nextMode });
              setOptionsOpen(false);
            }}
          />
        </View>
      </AppModal>
    </AppScreen>
  );
};

const createStyles = (colors: ThemeColors) => {
  const full = { width: '100%' as const, maxWidth: 432 };
  const centerFull = { ...full, alignItems: 'center' as const };
  return StyleSheet.create({
    scrollContent: {
      alignItems: 'center',
      paddingHorizontal: Space.md,
      paddingTop: Space.base,
      paddingBottom: Space.xl,
    },
    compactScroll: { paddingTop: Space.xs, paddingBottom: Space.sm },
    card: { ...centerFull, marginBottom: Space.md, gap: Space.xs },
    compactCard: { ...centerFull, marginBottom: Space.xs, padding: Space.xs },
    basket: { marginBottom: Space.lg, zIndex: 1 },
    compactBasket: { marginBottom: Space.base, zIndex: 1 },
    blanket: { marginBottom: Space.md },
    feedbackRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: Space.sm,
      marginBottom: Space.sm,
      maxWidth: 432,
    },
    feedback: {
      ...TypeStyle.body,
      color: colors.text,
      textAlign: 'center',
      flexShrink: 1,
    },
    optionsSheet: {
      gap: Space.md,
    },
    controls: {
      ...full,
      flexDirection: 'row',
      flexWrap: 'wrap',
      justifyContent: 'center',
      gap: Space.sm,
    },
    choiceControls: { marginTop: Space.sm },
    fixedControls: {
      alignSelf: 'center',
      padding: Space.xs,
      backgroundColor: colors.background,
      borderTopWidth: 1.5,
      borderTopColor: colors.line ?? colors.borderSubtle,
    },
    choices: {
      width: '100%',
      maxWidth: 568,
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: Space.md,
      justifyContent: 'center',
      marginBottom: Space.md,
    },
    model: { alignItems: 'center', marginBottom: Space.sm },
    comparisonExample: { alignItems: 'stretch', gap: Space.xs },
    exampleGroup: {
      minHeight: 32,
      flexDirection: 'row',
      alignItems: 'center',
      borderWidth: 2,
      borderColor: 'transparent',
      borderRadius: Radius.control,
      paddingHorizontal: Space.sm,
      gap: Space.xs,
    },
    exampleAnswer: {
      backgroundColor: colors.moss ?? colors.sage ?? colors.success,
      borderColor: colors.mossInk ?? colors.sageInk ?? colors.text,
    },
    exampleDot: {
      width: 12,
      height: 12,
      borderRadius: Radius.full,
      backgroundColor: colors.honeyInk ?? colors.textLight,
    },
  });
};
