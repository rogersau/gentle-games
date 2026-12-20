import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Platform,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import { Difficulty, ThemeColors } from '../types';
import { useSettings } from '../context/SettingsContext';
import { playMatchSound } from '../utils/sounds';
import { useReducedMotion, useThemeColors } from '../utils/theme';
import { AppButton, GuidedPracticePrompt, SegmentedControl } from '../ui/components';
import { GamePicture } from '../ui/components/GamePicture';
import { ControlIcon } from '../ui/components/ControlIcon';
import { GameCompletion, GameShell } from '../ui/components/GameShell';
import { HitTarget, Radius, Space, TypeStyle } from '../ui/tokens';
import { getGameSettings, patternLevelToDifficulty, PatternTrainLevel } from '../games/settings';
import { TrainEngine } from '../components/train/TrainEngine';
import { Carriage } from '../components/train/Carriage';
import { TrainTrack } from '../components/train/TrainTrack';
import { getGamePresentationPolicy } from '../utils/gamePresentationPolicy';
import { usePatternTrainGame } from './usePatternTrainGame';
import { PatternTrainChoice } from './PatternTrainChoice';

const PICTURE_KEYS: Record<string, string> = {
  '🚂': 'engine',
  '🌟': 'star',
  '🌈': 'rainbow',
  '🌸': 'flower',
  '☁️': 'cloud',
  '🫧': 'bubbles',
  '🍓': 'strawberry',
  '🧸': 'teddy',
};
const LEVEL_BY_DIFFICULTY: Record<Difficulty, PatternTrainLevel> = {
  easy: 'starter',
  medium: 'growing',
  hard: 'challenge',
};
const COMPLETION_PAUSE_MS = 1200;
const TRACK_INSET = Space.sm;
const DEPARTURE_DURATION_MS = 750;

export const PatternTrainScreen: React.FC = () => {
  const navigation = useNavigation();
  const { settings, updateGameSettings } = useSettings();
  const difficulty = patternLevelToDifficulty(getGameSettings(settings, 'pattern-train').level);
  const { showPressureMetrics, showMilestoneCelebrations } = getGamePresentationPolicy(settings);
  const motionEnabled = !useReducedMotion();
  const { colors } = useThemeColors();
  const { t } = useTranslation();
  const translate = t as unknown as (key: string) => string;
  const { width: windowWidth } = useWindowDimensions();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const { state, actions } = usePatternTrainGame({
    difficulty,
    t: t as (key: string, options?: Record<string, unknown>) => string,
    showMilestones: showMilestoneCelebrations,
  });
  const {
    pattern,
    completedRounds,
    showDifficultySelector,
    showMilestone,
    attachedCarriage,
    guidedRound,
    feedback,
  } = state;
  const {
    handleDifficultySelect: selectDifficulty,
    handleCloseDifficultySelector,
    startNewRound,
    submitChoice,
    showHint,
    skipRound,
  } = actions;

  const [triedWrongChoices, setTriedWrongChoices] = useState<string[]>([]);
  const trainZoneRef = useRef<View>(null);
  const [measuredTrainWidth, setMeasuredTrainWidth] = useState<number>();
  const trainWidth = measuredTrainWidth ?? Math.min(windowWidth, 760) - 2 * (Space.md + Space.lg);
  const [departure] = useState(() => new Animated.Value(0));
  const isComplete = guidedRound.phase === 'corrected';
  const autoAdvance = settings.autoAdvance !== false;

  useEffect(() => {
    setTriedWrongChoices([]);
  }, [pattern]);

  useEffect(() => {
    if (!isComplete || showDifficultySelector) return;
    let animation: Animated.CompositeAnimation | undefined;
    let advanceTimer: ReturnType<typeof setTimeout> | undefined;
    const timer = setTimeout(() => {
      if (motionEnabled) {
        animation = Animated.timing(departure, {
          toValue: 1,
          duration: DEPARTURE_DURATION_MS,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: Platform.OS !== 'web',
          isInteraction: false,
        });
        animation.start(({ finished }) => {
          if (finished && autoAdvance) startNewRound();
        });
      } else if (autoAdvance) {
        advanceTimer = setTimeout(startNewRound, 400);
      }
    }, COMPLETION_PAUSE_MS);

    return () => {
      clearTimeout(timer);
      if (advanceTimer !== undefined) clearTimeout(advanceTimer);
      animation?.stop();
      departure.setValue(0);
    };
  }, [autoAdvance, departure, isComplete, motionEnabled, showDifficultySelector, startNewRound]);

  const difficultyOptions = useMemo(
    () =>
      (['easy', 'medium', 'hard'] as const).map((value) => ({
        value,
        label: t(`games.patternTrain.difficulty.${value}.label`),
      })),
    [t],
  );

  const handleDifficultySelect = useCallback(
    (nextDifficulty: Difficulty) => {
      void updateGameSettings('pattern-train', { level: LEVEL_BY_DIFFICULTY[nextDifficulty] });
      selectDifficulty(nextDifficulty);
    },
    [selectDifficulty, updateGameSettings],
  );

  const handleChoice = useCallback(
    (choice: string) => {
      const result = submitChoice(choice);
      if (!result) return;
      if (result.isCorrect) void playMatchSound(settings);
      else setTriedWrongChoices((prev) => (prev.includes(choice) ? prev : [...prev, choice]));
      if (Platform.OS === 'ios') {
        AccessibilityInfo.announceForAccessibility(
          t(
            result.isCorrect
              ? 'games.patternTrain.feedback.correct'
              : 'games.patternTrain.feedback.incorrect',
          ),
        );
      }
    },
    [settings, submitChoice, t],
  );

  const handleDrop = useCallback(
    (choice: string, pageX: number, pageY: number) => {
      const zone = trainZoneRef.current;
      // Web measurement uses viewport coordinates, while responder events use page coordinates.
      const x = Platform.OS === 'web' ? pageX - window.scrollX : pageX;
      const y = Platform.OS === 'web' ? pageY - window.scrollY : pageY;
      zone?.measure((_l, _t, width, height, zoneX, zoneY) => {
        if (
          zone === trainZoneRef.current &&
          width > 0 &&
          height > 0 &&
          x >= zoneX &&
          x <= zoneX + width &&
          y >= zoneY &&
          y <= zoneY + height
        )
          handleChoice(choice);
      });
    },
    [handleChoice],
  );

  const pictureName = (emoji: string) =>
    PICTURE_KEYS[emoji] ? translate(`games.patternTrain.pictures.${PICTURE_KEYS[emoji]}`) : emoji;
  const trainSequence = pattern.carriages.map((c) =>
    c.isMissing
      ? attachedCarriage
        ? pictureName(attachedCarriage)
        : t('games.patternTrain.missingCarriage')
      : pictureName(c.emoji),
  );
  const showingAnswer = guidedRound.phase === 'modelled';
  const usableWidth = Math.max(1, trainWidth - Space.sm - TRACK_INSET * 2);
  const engineWidth = Math.min(36, usableWidth / 5);
  const split = (usableWidth - engineWidth) / pattern.carriages.length < 52;
  const rows = split
    ? [
        pattern.carriages.slice(0, pattern.repeatUnit.length),
        pattern.carriages.slice(pattern.repeatUnit.length),
      ]
    : [pattern.carriages];
  const carriageSize = Math.min(76, (usableWidth - engineWidth) / rows[0].length);
  const choiceWidth =
    (trainWidth - Space.md * (pattern.choices.length - 1)) / pattern.choices.length;
  const choiceSize = Math.max(HitTarget.min, Math.min(104, Math.floor(choiceWidth)));
  const trainOffset = departure.interpolate({ inputRange: [0, 1], outputRange: [0, -trainWidth] });

  return (
    <GameShell
      title={t('games.patternTrain.title')}
      onHome={() => navigation.goBack()}
      actions={
        !isComplete && guidedRound.phase === 'independent' ? (
          <AppButton
            icon='eye'
            label={t('games.patternTrain.guidance.showPatternButton')}
            variant='secondary'
            onPress={showHint}
          />
        ) : undefined
      }
      onMoreClose={handleCloseDifficultySelector}
      more={(close) =>
        showDifficultySelector ? (
          <>
            <Text style={styles.platformLabel} accessibilityRole='header'>
              {t('games.patternTrain.chooseDifficulty')}
            </Text>
            <SegmentedControl
              options={difficultyOptions}
              value={difficulty}
              wrap
              onValueChange={(value) => {
                handleDifficultySelect(value);
                close();
              }}
            />
          </>
        ) : (
          <>
            {!isComplete && (
              <AppButton
                icon='next'
                label={t('games.patternTrain.guidance.skip')}
                variant='ghost'
                onPress={() => {
                  skipRound();
                  close();
                }}
              />
            )}
            <AppButton
              icon='cards'
              label={t('games.patternTrain.changeLevel')}
              variant='ghost'
              onPress={actions.openDifficultySelector}
              testID='pattern-train-level'
            />
          </>
        )
      }
    >
      <View
        ref={trainZoneRef}
        collapsable={false}
        style={styles.trainZone}
        onLayout={(event) => setMeasuredTrainWidth(event.nativeEvent.layout.width)}
        accessible
        accessibilityLabel={t('games.patternTrain.train.accessibilityLabel', {
          sequence: trainSequence.join(', '),
        })}
        accessibilityRole='image'
        testID='pattern-train-zone'
      >
        <View style={styles.trainRows}>
          {rows.map((row, rowIndex) => (
            <View key={rowIndex} style={styles.trainRow}>
              <Animated.View
                style={[
                  styles.trainContainer,
                  {
                    width: engineWidth + rows[0].length * carriageSize,
                    transform: [{ translateX: isComplete ? trainOffset : 0 }],
                  },
                ]}
              >
                {rowIndex === 0 ? (
                  <TrainEngine size={engineWidth} />
                ) : (
                  <View style={{ width: engineWidth }} />
                )}
                {row.map((carriage, index) => (
                  <Carriage
                    key={index}
                    size={carriageSize}
                    isMissing={carriage.isMissing && !attachedCarriage}
                    isHighlighted={carriage.isMissing && Boolean(attachedCarriage)}
                    content={
                      carriage.isMissing && !attachedCarriage && !showingAnswer
                        ? '?'
                        : carriage.emoji
                    }
                  />
                ))}
              </Animated.View>
              <TrainTrack width={usableWidth} />
            </View>
          ))}
        </View>
      </View>

      {!isComplete && (
        <>
          <Text style={styles.platformLabel}>{t('games.patternTrain.platform.label')}</Text>
          <View style={styles.platform}>
            {pattern.choices.map((emoji) => (
              <PatternTrainChoice
                key={`${guidedRound.exampleNumber}-${pattern.difficulty}-${emoji}`}
                emoji={emoji}
                label={t('games.patternTrain.carriage.accessibilityLabel', {
                  picture: pictureName(emoji),
                })}
                hint={t('games.patternTrain.carriage.accessibilityHint')}
                size={choiceSize}
                disabled={isComplete}
                dimmed={!showingAnswer && triedWrongChoices.includes(emoji)}
                highlighted={showingAnswer && emoji === pattern.answer}
                animationsEnabled={motionEnabled}
                onChoose={handleChoice}
                onDrop={handleDrop}
              />
            ))}
          </View>
        </>
      )}

      <View aria-live='polite'>
        {feedback && !isComplete ? (
          <View style={styles.feedbackRow}>
            {guidedRound.incorrectAttempts > 0 && (
              <View testID='pattern-train-retry-cue'>
                <ControlIcon name='repeat' color={colors.text} size={18} />
              </View>
            )}
            <Text style={styles.feedback}>{feedback}</Text>
          </View>
        ) : null}
      </View>

      {showMilestone && (
        <Text style={styles.meta}>
          {t('games.patternTrain.milestone.rounds', { count: completedRounds })}
        </Text>
      )}
      {!isComplete && (
        <GuidedPracticePrompt
          state={guidedRound}
          hint={t('games.patternTrain.guidance.showPattern', {
            unit: pattern.repeatUnit.map(pictureName).join(', '),
          })}
          hintPicture={
            <View style={styles.pictureStrip} aria-hidden accessible={false}>
              {pattern.repeatUnit.map((value, index) => (
                <GamePicture key={index} name={value} size={26} />
              ))}
            </View>
          }
          model={
            <Text style={styles.modelText}>
              {t('games.patternTrain.guidance.matchCue', { picture: pictureName(pattern.answer) })}
            </Text>
          }
          hideActions
        />
      )}
      {isComplete && !autoAdvance && (
        <GameCompletion
          message={t('games.patternTrain.feedback.correct')}
          onReplay={startNewRound}
          onHome={() => navigation.goBack()}
        />
      )}
      {showPressureMetrics && !showMilestone ? (
        <Text
          style={styles.meta}
          accessibilityLabel={t('games.patternTrain.roundsAccessibilityLabel', {
            count: completedRounds,
          })}
        >
          {t('games.patternTrain.completedRounds')}: {completedRounds}
        </Text>
      ) : null}
    </GameShell>
  );
};

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    meta: { ...TypeStyle.helper, color: colors.textLight ?? colors.text, marginVertical: Space.sm },
    // A warm clay track strip inside the well: the train rides a crisp matte rail.
    trainZone: {
      width: '100%',
      minHeight: 64,
      justifyContent: 'center',
      alignItems: 'center',
      overflow: 'hidden',
      paddingHorizontal: Space.xs,
      paddingTop: Space.lg,
      paddingBottom: Space.base,
      borderRadius: Radius.card,
      backgroundColor: colors.clay ?? colors.peach ?? 'transparent',
    },
    trainRows: { gap: Space.md, alignItems: 'center' },
    trainRow: { alignItems: 'center', gap: Space.xxs },
    trainContainer: { flexDirection: 'row', alignItems: 'flex-end' },
    pictureStrip: {
      flexDirection: 'row',
      justifyContent: 'center',
      flexWrap: 'wrap',
      gap: Space.xs,
    },
    modelText: {
      ...TypeStyle.bodySm,
      color: colors.text,
      textAlign: 'center',
      marginTop: Space.xs,
    },
    platformLabel: {
      ...TypeStyle.label,
      color: colors.textLight ?? colors.text,
      marginTop: Space.base,
      marginBottom: Space.sm,
    },
    platform: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      justifyContent: 'center',
      gap: Space.md,
      width: '100%',
    },
    feedback: { ...TypeStyle.bodySm, color: colors.text, textAlign: 'center', flexShrink: 1 },
    feedbackRow: {
      flexDirection: 'row',
      justifyContent: 'center',
      alignItems: 'center',
      gap: Space.xs,
      marginTop: Space.sm,
    },
  });
