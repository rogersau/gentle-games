import { GamePrompt } from '../ui/components/GameShell';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import type { ThemeColors } from '../types';
import { useSettings } from '../context/SettingsContext';
import { getNumberPicnicPoolSize, useNumberPicnicGame } from '../utils/numberPicnicLogic';
import { useThemeColors } from '../utils/theme';
import { AppScreen, GameHeader, AppCard, AppButton } from '../ui/components';
import { Radius, Space, TypeStyle } from '../ui/tokens';
import { useLayout } from '../ui/useLayout';
import { ControlIcon } from '../ui/components/ControlIcon';
import {
  NumberPicnicChoice,
  NumberPicnicRepresentation,
  PicnicBasket,
  PicnicBlanket,
} from '../components/numberpicnic';
import type { NumberPicnicChoiceTone } from '../components/numberpicnic/NumberPicnicChoice';
import { getGameSettings, maxQuantityToStage } from '../games/settings';
import type { TranslationKey } from '../i18n/types';

export const NumberPicnicScreen: React.FC = () => {
  const navigation = useNavigation();
  const { settings } = useSettings();
  const { colors } = useThemeColors();
  const { t } = useTranslation();
  const { screenHeight } = useLayout();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const basketRef = useRef<View>(null);
  const [showComparisonExample, setShowComparisonExample] = useState(false);
  const picnicSettings = getGameSettings(settings, 'number-picnic');
  const autoAdvance = settings.autoAdvance !== false;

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
  } = useNumberPicnicGame(picnicSettings.stage ?? maxQuantityToStage(picnicSettings.maxQuantity), {
    mode: picnicSettings.mode,
    settings,
    spokenCounting: picnicSettings.spokenCounting,
  });

  const { mode, targetCount, representation, comparison } = prompt;
  // Visual-only memory of the last tapped choice, scoped to the current prompt.
  const [lastPick, setLastPick] = useState<{
    prompt: typeof prompt;
    id: string;
    correct: boolean;
  } | null>(null);
  const wrongPickId =
    lastPick && lastPick.prompt === prompt && !lastPick.correct ? lastPick.id : null;
  useEffect(() => {
    if (!wrongPickId) return;
    // A mismatch gently dims, then quietly returns.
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
  const getItemName = (count: number) =>
    t(
      `games.numberPicnic.${count === 1 ? 'itemsSingular' : 'items'}.${prompt.itemName}` as TranslationKey,
    );
  const getItemCountWord = (count: number) =>
    t(`games.numberPicnic.itemCount.${count === 1 ? 'one' : 'other'}`);
  const targetItemName = getItemName(targetCount);
  const singleItemName = getItemName(1);
  const isPlacementMode = mode === 'make-amount' || mode === 'add-one-more';
  const compactPlacement = isPlacementMode && screenHeight <= 560;
  const initialCount = mode === 'add-one-more' ? targetCount - 1 : 0;
  const comparisonWord = comparison ? t(`games.numberPicnic.comparison.${comparison}`) : '';
  const instruction = (() => {
    switch (mode) {
      case 'find-amount':
        return t('games.numberPicnic.modes.findAmount.instruction', {
          count: targetCount,
          item: targetItemName,
        });
      case 'match-numeral':
        return t('games.numberPicnic.modes.matchNumeral.instruction');
      case 'more-fewer':
        return t('games.numberPicnic.modes.moreFewer.instruction', { comparison: comparisonWord });
      case 'add-one-more':
        return t('games.numberPicnic.modes.addOneMore.instruction', {
          count: initialCount,
          target: targetCount,
          item: getItemName(initialCount),
        });
      default:
        return t('games.numberPicnic.modes.makeAmount.instruction', {
          count: targetCount,
          item: targetItemName,
        });
    }
  })();

  const targetLabel = t(
    mode === 'match-numeral'
      ? 'games.numberPicnic.representation.quantityAccessibilityLabel'
      : 'games.numberPicnic.representation.accessibilityLabel',
    { count: targetCount, itemWord: getItemCountWord(targetCount) },
  );
  const { phase, incorrectAttempts } = guidedRound;
  const choices = mode === 'more-fewer' ? prompt.groups : prompt.choices;
  const modelGroup =
    phase === 'modelled' && mode === 'more-fewer'
      ? prompt.groups.reduce((best, group) =>
          (comparison === 'more' ? group.quantity > best.quantity : group.quantity < best.quantity)
            ? group
            : best,
        )
      : undefined;
  const correctChoiceId = (() => {
    if (mode === 'more-fewer') {
      if (!comparison || prompt.groups.length === 0) return undefined;
      return prompt.groups.reduce((best, group) =>
        (comparison === 'more' ? group.quantity > best.quantity : group.quantity < best.quantity)
          ? group
          : best,
      ).id;
    }
    return prompt.choices.find((choice) => choice.quantity === targetCount)?.id;
  })();
  const choiceTone = (id: string): NumberPicnicChoiceTone => {
    if (isComplete) return id === correctChoiceId ? 'matched' : 'idle';
    if (id === wrongPickId) return 'dimmed';
    if (phase === 'modelled' && id === correctChoiceId) return 'hint';
    return 'idle';
  };
  const groupTitle = (id: string) =>
    t(id === 'left' ? 'games.numberPicnic.groups.left' : 'games.numberPicnic.groups.right');
  const groupLabel = (group: { id: string; quantity: number }) =>
    t('games.numberPicnic.groupAccessibilityLabel', {
      group: groupTitle(group.id),
      count: group.quantity,
      itemWord: getItemCountWord(group.quantity),
    });

  const choiceFeedback = (() => {
    if (isComplete) return t('games.numberPicnic.feedback.complete');
    if (incorrectAttempts === 0) return null;
    if (mode === 'more-fewer') {
      return t('games.numberPicnic.guidance.comparisonNeutral', { comparison: comparisonWord });
    }
    if (mode === 'match-numeral') return t('games.numberPicnic.guidance.matchNumeralNeutral');
    return t('games.numberPicnic.guidance.neutral', { target: targetCount, item: targetItemName });
  })();
  const hint = (() => {
    if (phase !== 'hinted') return null;
    if (mode === 'more-fewer') {
      return t('games.numberPicnic.guidance.comparisonHint', { comparison: comparisonWord });
    }
    if (mode === 'match-numeral') return t('games.numberPicnic.guidance.matchNumeralHint');
    return t('games.numberPicnic.guidance.findAmountHint', { target: targetCount });
  })();

  const placementControls = isPlacementMode && (
    <View style={[styles.controls, compactPlacement && styles.fixedControls]}>
      <AppButton
        label={t('games.numberPicnic.undo')}
        onPress={handleUndo}
        variant='ghost'
        size={compactPlacement ? 'sm' : 'md'}
        disabled={isDragging || basketCount === initialCount}
        accessibilityHint={t('games.numberPicnic.undoHint')}
        testID='number-picnic-undo'
      />
      <AppButton
        label={t('games.numberPicnic.reset')}
        onPress={handleReset}
        variant='ghost'
        size={compactPlacement ? 'sm' : 'md'}
        disabled={isDragging || basketCount === initialCount}
        accessibilityHint={t('games.numberPicnic.resetHint')}
        testID='number-picnic-reset'
      />
      <AppButton
        label={t('games.numberPicnic.nextPicnic')}
        onPress={startNewRound}
        disabled={isDragging}
        size={compactPlacement ? 'sm' : 'md'}
        variant={isComplete ? 'primary' : 'ghost'}
        accessibilityHint={t('games.numberPicnic.nextPicnicHint')}
        testID='number-picnic-next'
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
        <AppCard
          variant='elevated'
          style={compactPlacement ? styles.compactPromptCard : styles.promptCard}
        >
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
                label={t(
                  showComparisonExample
                    ? 'games.numberPicnic.guidance.hideComparisonExample'
                    : 'games.numberPicnic.guidance.showComparisonExample',
                )}
                variant='ghost'
                size='sm'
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
                    const isExampleAnswer = quantity === (comparison === 'more' ? 6 : 2);
                    return (
                      <View
                        key={quantity}
                        aria-hidden
                        style={[styles.exampleGroup, isExampleAnswer && styles.exampleAnswer]}
                      >
                        {Array.from({ length: quantity }, (_, index) => (
                          <View key={index} style={styles.exampleDot} />
                        ))}
                        {isExampleAnswer && (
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
            <PicnicBlanket
              key={`${prompt.stage}-${mode}`}
              itemEmoji={prompt.itemEmoji}
              itemName={singleItemName}
              itemIds={blanketItemIds}
              firstItemId={initialCount}
              poolSize={getNumberPicnicPoolSize(targetCount)}
              onItemDrop={handleItemDrop}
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
                  label={
                    mode === 'more-fewer'
                      ? groupLabel(choice)
                      : mode === 'match-numeral'
                        ? t('games.numberPicnic.numeralChoiceAccessibilityLabel', {
                            numeral: choice.quantity,
                          })
                        : t('games.numberPicnic.choiceAccessibilityLabel', {
                            count: choice.quantity,
                            itemWord: getItemCountWord(choice.quantity),
                          })
                  }
                  accessibilityHint={t(
                    mode === 'match-numeral'
                      ? 'games.numberPicnic.numeralChoiceHint'
                      : 'games.numberPicnic.choiceHint',
                  )}
                  onPress={() =>
                    setLastPick({ prompt, id: choice.id, correct: handleChoice(choice.id) })
                  }
                  disabled={isComplete}
                  tone={choiceTone(choice.id)}
                  testID={`number-picnic-choice-${choice.id}`}
                />
              ))}
            </View>
            {choiceFeedback && (
              <Text style={styles.feedback} accessibilityLiveRegion='polite'>
                {choiceFeedback}
              </Text>
            )}
            {hint && (
              <Text style={styles.feedback} accessibilityLiveRegion='polite'>
                {hint}
              </Text>
            )}
            {phase === 'modelled' && (
              <View style={styles.model}>
                {modelGroup && <Text style={styles.feedback}>{groupTitle(modelGroup.id)}</Text>}
                <NumberPicnicRepresentation
                  representation={modelGroup?.representation ?? representation}
                  accessibilityLabel={
                    modelGroup
                      ? groupLabel(modelGroup)
                      : t('games.numberPicnic.representation.accessibilityLabel', {
                          count: targetCount,
                          itemWord: getItemCountWord(targetCount),
                        })
                  }
                  showNumeral={!modelGroup}
                  testID='number-picnic-model'
                />
              </View>
            )}
            <View style={styles.controls}>
              <AppButton
                label={t('games.numberPicnic.guidance.hintButton')}
                onPress={showHint}
                variant='ghost'
                disabled={phase !== 'independent'}
                testID='number-picnic-hint'
              />
              <AppButton
                label={t('games.numberPicnic.transfer')}
                onPress={() => {
                  setShowComparisonExample(false);
                  startNewRound();
                }}
                variant={isComplete ? 'primary' : 'ghost'}
                accessibilityHint={t('games.numberPicnic.transferHint')}
                testID='number-picnic-transfer'
              />
            </View>
          </>
        )}
      </ScrollView>
      {compactPlacement && placementControls}
    </AppScreen>
  );
};

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    scrollContent: {
      alignItems: 'center',
      paddingHorizontal: Space.md,
      paddingTop: Space.base,
      paddingBottom: Space.xl,
    },
    compactScroll: { paddingTop: Space.xs, paddingBottom: Space.sm },
    promptCard: {
      width: '100%',
      maxWidth: 432,
      alignItems: 'center',
      marginBottom: Space.md,
      gap: Space.xs,
    },
    compactPromptCard: {
      width: '100%',
      maxWidth: 432,
      alignItems: 'center',
      marginBottom: Space.xs,
      padding: Space.xs,
    },
    basket: { marginBottom: Space.lg, zIndex: 1 },
    compactBasket: { marginBottom: Space.base, zIndex: 1 },
    blanket: { marginBottom: Space.md },
    feedback: {
      ...TypeStyle.body,
      color: colors.text,
      textAlign: 'center',
      marginBottom: Space.sm,
      maxWidth: 432,
    },
    controls: {
      width: '100%',
      maxWidth: 432,
      flexDirection: 'row',
      flexWrap: 'wrap',
      justifyContent: 'center',
      gap: Space.sm,
    },
    fixedControls: {
      alignSelf: 'center',
      paddingVertical: Space.xs,
      paddingHorizontal: Space.xs,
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
