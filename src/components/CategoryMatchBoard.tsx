import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  PanResponder,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { GamePicture } from '../ui/components/GamePicture';
import type { GestureResponderEvent, LayoutRectangle, ViewStyle } from 'react-native';
import { useTranslation } from 'react-i18next';
import type {
  CategoryMatchCategory,
  CategoryMatchCategoryCount,
  CategoryMatchPack,
  CategoryMatchItem,
  ThemeColors,
} from '../types';
import {
  createCategoryMatchRound,
  getCategoryMatchExamples,
  isCategoryMatchCorrect,
} from '../utils/categoryMatchLogic';
import { useReducedMotion, useThemeColors } from '../utils/theme';
import { useSettings } from '../context/SettingsContext';
import { playMatchSound } from '../utils/sounds';
import { Lip, Radius, Space, TypeStyle } from '../ui/tokens';
import { createGuidedRoundController } from '../guided-practice/controller';
import { GuidedPracticePrompt } from '../ui/components/GuidedPracticePrompt';
import { ControlIcon } from '../ui/components/ControlIcon';
import { webGameDragSurface } from '../utils/pwaInteractionGuards';
import { AppButton } from '../ui/components';

interface CategoryMatchBoardProps {
  renderShell?: (
    prompt: string,
    action: React.ReactNode,
    board: React.ReactNode,
    more?: (close: () => void) => React.ReactNode,
  ) => React.ReactNode;
  width: number;
  height: number;
  pack?: CategoryMatchPack;
  categoryCount?: CategoryMatchCategoryCount;
  onCorrectMatch?: (item: CategoryMatchItem, category: CategoryMatchCategory) => void;
  onIncorrectMatch?: () => void;
}

interface DragStart {
  pageX: number;
  pageY: number;
  x: number;
  y: number;
  dragging: boolean;
}

const DRAG_THRESHOLD = 8;
const DRAG_HOME = { x: 0, y: 0 };
const AUTO_ADVANCE_DELAY_MS = 1400;
const webDragStyle = Platform.OS === 'web' ? ({ touchAction: 'none' } as ViewStyle) : undefined;

export const CategoryMatchBoard: React.FC<CategoryMatchBoardProps> = ({
  renderShell,
  width,
  height,
  categoryCount = 2,
  pack = 'everyday',
  onCorrectMatch,
  onIncorrectMatch,
}) => {
  const { settings } = useSettings();
  const animationsEnabled = !useReducedMotion();
  const { t } = useTranslation();
  const { colors, resolvedMode, isDark: themeIsDark } = useThemeColors();
  const isDark = themeIsDark ?? resolvedMode === 'dark';
  const inShell = Boolean(renderShell);
  const styles = useMemo(() => createStyles(colors, isDark, inShell), [colors, isDark, inShell]);
  const [controller] = useState(() => createGuidedRoundController({ hintAfter: 1, modelAfter: 2 }));
  const [guidedRound, setGuidedRound] = useState(controller.getState);
  const [round, setRound] = useState(() =>
    createCategoryMatchRound(undefined, 0, Math.random, categoryCount, pack),
  );
  const [triedWrongCategories, setTriedWrongCategories] = useState<CategoryMatchCategory[]>([]);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [isTokenSelected, setIsTokenSelected] = useState(false);
  const [hoveredCategory, setHoveredCategory] = useState<CategoryMatchCategory | null>(null);
  const [dragPosition] = useState(() => new Animated.ValueXY(DRAG_HOME));
  const dragStart = useRef<DragStart | null>(null);
  const tokenLayout = useRef<LayoutRectangle | null>(null);
  const rowLayout = useRef<LayoutRectangle | null>(null);
  const zoneLayouts = useRef<Partial<Record<CategoryMatchCategory, LayoutRectangle>>>({});

  const tokenSize = Math.max(72, Math.min(104, Math.floor(width * 0.24)));
  const zoneMinHeight = Math.max(88, Math.min(110, Math.floor(height * 0.18)));
  const itemLabel = t(`games.categoryMatch.items.${round.item.name}`, {
    defaultValue: round.item.name,
  });
  const categoryLabel = t(`games.categoryMatch.categories.${round.item.category}`);
  const roundFinished = guidedRound.phase === 'corrected' || guidedRound.phase === 'skipped';

  const showFeedback = useCallback((message: string) => {
    setFeedback(message);
    if (Platform.OS === 'ios') {
      AccessibilityInfo.announceForAccessibility(message);
    }
  }, []);

  const resetDrag = useCallback(
    (animate: boolean) => {
      const wasDragging = dragStart.current?.dragging;
      dragStart.current = null;
      setHoveredCategory(null);
      if (animate && wasDragging && animationsEnabled) {
        Animated.timing(dragPosition, {
          toValue: DRAG_HOME,
          duration: 150,
          useNativeDriver: Platform.OS !== 'web',
        }).start();
      } else {
        dragPosition.setValue(DRAG_HOME);
      }
    },
    [animationsEnabled, dragPosition],
  );

  // Taps, keyboard activation and drag release share the same answer path.
  const answerCategory = useCallback(
    (category: CategoryMatchCategory) => {
      if (roundFinished || controller.getState() !== guidedRound) return;

      const isCorrect = isCategoryMatchCorrect(round.item, category);
      setGuidedRound(controller.attempt(isCorrect));
      setIsTokenSelected(false);
      resetDrag(!isCorrect);

      if (isCorrect) {
        showFeedback(
          t('games.categoryMatch.correctFeedback', { item: itemLabel, category: categoryLabel }),
        );
        void playMatchSound(settings);
        onCorrectMatch?.(round.item, category);
      } else {
        setTriedWrongCategories((prev) => (prev.includes(category) ? prev : [...prev, category]));
        showFeedback(t('games.categoryMatch.incorrectFeedback'));
        onIncorrectMatch?.();
      }
    },
    [
      categoryLabel,
      controller,
      guidedRound,
      itemLabel,
      onCorrectMatch,
      onIncorrectMatch,
      resetDrag,
      round.item,
      roundFinished,
      settings,
      showFeedback,
      t,
    ],
  );

  const handleNextRound = useCallback(() => {
    if (!roundFinished || controller.getState() !== guidedRound) return;
    const nextState = controller.startNextExample();
    setGuidedRound(nextState);
    setRound(
      createCategoryMatchRound(
        round.item,
        nextState.exampleNumber,
        Math.random,
        categoryCount,
        pack,
      ),
    );
    setTriedWrongCategories([]);
    setFeedback(null);
  }, [categoryCount, controller, guidedRound, pack, round.item, roundFinished]);

  const autoAdvance = settings.autoAdvance !== false;
  useEffect(() => {
    if (!autoAdvance || guidedRound.phase !== 'corrected') return;
    const timer = setTimeout(handleNextRound, AUTO_ADVANCE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [autoAdvance, guidedRound.phase, handleNextRound]);

  const handleHint = () => {
    setGuidedRound(controller.showHint());
  };

  const handleReplay = () => {
    setGuidedRound(controller.replayInstructions());
    showFeedback(t('games.categoryMatch.sortingInstruction'));
  };

  const handleSkip = () => {
    if (roundFinished || controller.getState() !== guidedRound) return;
    const skippedState = controller.skip();
    setIsTokenSelected(false);
    resetDrag(false);
    if (autoAdvance) {
      const nextState = controller.startNextExample();
      setGuidedRound(nextState);
      setRound(
        createCategoryMatchRound(
          round.item,
          nextState.exampleNumber,
          Math.random,
          categoryCount,
          pack,
        ),
      );
      setTriedWrongCategories([]);
      setFeedback(null);
    } else {
      setGuidedRound(skippedState);
      showFeedback(t('games.categoryMatch.skippedFeedback', { item: itemLabel }));
    }
  };

  const panResponder = useMemo(() => {
    const getDropCategory = (x: number, y: number) => {
      const row = rowLayout.current;
      if (!row) return null;
      return (
        round.categories.find(({ id }) => {
          const zone = zoneLayouts.current[id];
          if (!zone) return false;
          const zoneX = row.x + zone.x;
          const zoneY = row.y + zone.y;
          return x >= zoneX && x <= zoneX + zone.width && y >= zoneY && y <= zoneY + zone.height;
        })?.id ?? null
      );
    };

    const moveToken = ({ nativeEvent }: GestureResponderEvent) => {
      const start = dragStart.current;
      if (!start) return;
      start.dragging = true;
      const x = nativeEvent.pageX - start.pageX;
      const y = nativeEvent.pageY - start.pageY;
      dragPosition.setValue({ x, y });
      setHoveredCategory(getDropCategory(start.x + x, start.y + y));
    };

    return PanResponder.create({
      onStartShouldSetPanResponderCapture: ({ nativeEvent }) => {
        const layout = tokenLayout.current;
        if (nativeEvent.touches.length !== 1) {
          if (dragStart.current) resetDrag(true);
        } else if (!roundFinished && layout) {
          // The view stays in place while its picture moves. Capture the finger's
          // position in the play area before PanResponder takes over from the tap.
          dragStart.current = {
            pageX: nativeEvent.pageX,
            pageY: nativeEvent.pageY,
            x: layout.x + nativeEvent.locationX,
            y: layout.y + nativeEvent.locationY,
            dragging: false,
          };
        }
        return false;
      },
      onMoveShouldSetPanResponder: ({ nativeEvent }) => {
        const start = dragStart.current;
        return (
          !roundFinished &&
          !!start &&
          Math.hypot(nativeEvent.pageX - start.pageX, nativeEvent.pageY - start.pageY) >
            DRAG_THRESHOLD
        );
      },
      onPanResponderGrant: moveToken,
      onPanResponderMove: moveToken,
      onPanResponderStart: ({ nativeEvent }) => {
        if (nativeEvent.touches.length > 1) resetDrag(true);
      },
      onPanResponderRelease: ({ nativeEvent }) => {
        const start = dragStart.current;
        const category = start?.dragging
          ? getDropCategory(
              start.x + nativeEvent.pageX - start.pageX,
              start.y + nativeEvent.pageY - start.pageY,
            )
          : null;
        if (category) {
          answerCategory(category);
        } else {
          resetDrag(true);
        }
      },
      onPanResponderTerminate: () => resetDrag(true),
    });
  }, [answerCategory, dragPosition, resetDrag, round.categories, roundFinished]);

  const next = (
    <AppButton
      icon='next'
      size={autoAdvance ? 'md' : 'lg'}
      label={t('games.categoryMatch.next')}
      onPress={handleNextRound}
      testID='category-match-next'
      accessibilityHint={t('games.categoryMatch.nextHint')}
    />
  );
  const action = roundFinished ? (
    next
  ) : guidedRound.phase === 'independent' ? (
    <AppButton
      icon='eye'
      label={t('games.categoryMatch.showHint')}
      variant='secondary'
      onPress={handleHint}
    />
  ) : null;
  const more = roundFinished
    ? undefined
    : (close: () => void) => (
        <AppButton
          icon='next'
          label={t('games.categoryMatch.skip')}
          variant='ghost'
          onPress={() => {
            handleSkip();
            close();
          }}
        />
      );
  const prompt = t('games.categoryMatch.interactionInstruction');
  const board = (
    <View style={[styles.container, { width }]} testID='category-match-board'>
      {!renderShell && <Text style={styles.instruction}>{prompt}</Text>}

      <View>
        <View
          {...(!roundFinished && webGameDragSurface)}
          testID='category-drag-surface'
          onLayout={({ nativeEvent }) => {
            tokenLayout.current = nativeEvent.layout;
          }}
          style={[styles.dragSurface, { width: tokenSize, height: tokenSize }, webDragStyle]}
          {...panResponder.panHandlers}
        >
          <Pressable
            testID='category-draggable-token'
            accessibilityRole='button'
            accessibilityLabel={t('games.categoryMatch.itemAccessibilityLabel', {
              item: itemLabel,
            })}
            accessibilityHint={roundFinished ? undefined : t('games.categoryMatch.selectItemHint')}
            accessibilityState={{ selected: isTokenSelected, disabled: roundFinished }}
            disabled={roundFinished}
            onPress={() => setIsTokenSelected((selected) => !selected)}
            style={styles.tokenPressable}
          >
            {({ pressed }) => (
              <Animated.View
                pointerEvents='none'
                style={[
                  styles.draggableToken,
                  isTokenSelected && styles.selectedToken,
                  pressed && !roundFinished && styles.tokenPressed,
                  { transform: dragPosition.getTranslateTransform() },
                ]}
              >
                <GamePicture name={round.item.name} size={Math.floor(tokenSize * 0.62)} />
              </Animated.View>
            )}
          </Pressable>
        </View>

        <View
          style={styles.zoneRow}
          testID='category-zone-row'
          onLayout={({ nativeEvent }) => {
            rowLayout.current = nativeEvent.layout;
          }}
        >
          {round.categories.map(({ id }) => {
            const label = t(`games.categoryMatch.categories.${id}`);
            const examples = getCategoryMatchExamples(id, round.item.id, 3);
            const isMatch = id === round.item.category;
            const isMatched = isMatch && guidedRound.phase === 'corrected';
            const isHinted = isMatch && guidedRound.phase === 'hinted';
            const isModelled = isMatch && guidedRound.phase === 'modelled';
            const isTriedWrong = !roundFinished && triedWrongCategories.includes(id);
            return (
              <Pressable
                key={id}
                onLayout={({ nativeEvent }) => {
                  zoneLayouts.current[id] = nativeEvent.layout;
                }}
                onPress={() => answerCategory(id)}
                accessibilityRole='button'
                accessibilityLabel={t('games.categoryMatch.categoryAccessibilityLabel', {
                  category: label,
                })}
                accessibilityHint={
                  roundFinished ? undefined : t('games.categoryMatch.categoryActivationHint')
                }
                accessibilityState={{ disabled: roundFinished }}
                disabled={roundFinished}
                testID={`category-zone-${id}`}
                style={({ pressed }) => [
                  styles.zoneCard,
                  { minHeight: zoneMinHeight },
                  pressed &&
                    !roundFinished && [
                      styles.zoneCardPressed,
                      { minHeight: zoneMinHeight - Lip.pressSink },
                    ],
                  isTriedWrong && styles.zoneCardTried,
                  isHinted && styles.zoneCardHinted,
                  isModelled && styles.zoneCardModelled,
                  hoveredCategory === id && styles.zoneCardActive,
                  isMatched && styles.zoneCardMatched,
                ]}
              >
                {isMatched ? (
                  <Text aria-hidden style={styles.matchMark}>
                    ✓
                  </Text>
                ) : isModelled ? (
                  <View style={styles.modelCue} aria-hidden testID={`category-model-cue-${id}`}>
                    <ControlIcon
                      name='tap'
                      color={colors.seaInk ?? colors.skyInk ?? colors.text}
                      size={18}
                    />
                  </View>
                ) : null}
                <View style={styles.exampleRow} aria-hidden>
                  {examples.map((ex) => (
                    <GamePicture key={ex.id} name={ex.name} size={categoryCount === 3 ? 24 : 30} />
                  ))}
                </View>
                <Text style={styles.zoneLabel}>{label}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <View accessibilityLiveRegion={Platform.OS === 'ios' ? undefined : 'polite'}>
        {feedback ? (
          <View style={styles.feedbackRow}>
            {!roundFinished && guidedRound.incorrectAttempts > 0 && (
              <View testID='category-match-retry-cue'>
                <ControlIcon name='repeat' color={colors.text} size={18} />
              </View>
            )}
            <Text testID='category-match-feedback' style={styles.feedback}>
              {feedback}
            </Text>
          </View>
        ) : null}
      </View>

      {roundFinished ? (
        renderShell ? null : (
          next
        )
      ) : (
        <GuidedPracticePrompt
          state={guidedRound}
          hint={t('games.categoryMatch.hint')}
          model={
            <Text
              style={styles.feedback}
              accessibilityLabel={t('games.categoryMatch.modelAccessibilityLabel', {
                item: itemLabel,
                category: categoryLabel,
              })}
            >
              {t('games.categoryMatch.model', { item: itemLabel, category: categoryLabel })}
            </Text>
          }
          replayLabel={t('games.categoryMatch.replay')}
          skipLabel={t('games.categoryMatch.skip')}
          onReplay={handleReplay}
          onHint={handleHint}
          hintLabel={t('games.categoryMatch.showHint')}
          onSkip={handleSkip}
          hideActions={!!renderShell}
        />
      )}
    </View>
  );
  return renderShell ? renderShell(prompt, action, board, more) : board;
};

// Pebble & Paper: a sunken well holding paper group cards with a tonal lip. Hints and models
// use the calm sea pair, a match uses moss, and a wrong try simply dims. Never red.
const createStyles = (colors: ThemeColors, isDark: boolean, inShell: boolean) => {
  const cardText = colors.text;
  const paper = colors.surface ?? colors.cardFront;
  const lineBorder = colors.line ?? colors.border;
  const lip = colors.lip ?? colors.border;
  const hintFill = colors.sea ?? colors.sky ?? colors.primary;
  const hintBorder = colors.seaInk ?? colors.skyInk ?? cardText;
  const matchFill = colors.moss ?? colors.sage ?? colors.success;
  const matchInk = colors.mossInk ?? colors.sageInk ?? cardText;

  return StyleSheet.create({
    // Inside GameShell the stage is already the sunken well, so the board adds no second box.
    container: inShell
      ? { paddingVertical: Space.xs }
      : {
          borderRadius: Radius.well,
          backgroundColor: colors.sunken ?? colors.surfaceGame,
          borderWidth: isDark ? 1 : 0,
          borderColor: lineBorder,
          padding: Space.md,
        },
    instruction: {
      ...TypeStyle.body,
      color: colors.text,
      textAlign: 'center',
      marginBottom: Space.md,
    },
    feedback: {
      ...TypeStyle.bodySm,
      color: colors.text,
      textAlign: 'center',
      flexShrink: 1,
    },
    feedbackRow: {
      flexDirection: 'row',
      justifyContent: 'center',
      alignItems: 'center',
      gap: Space.xs,
      marginTop: Space.sm,
    },
    // Flat paper: no drop shadow or Android elevation on the card being sorted.
    dragSurface: { alignSelf: 'center', zIndex: 1 },
    tokenPressable: { flex: 1 },
    // The picture to sort: a raised paper sheet with a solid tonal lip.
    draggableToken: {
      flex: 1,
      borderRadius: Radius.card,
      backgroundColor: paper,
      borderWidth: 2,
      borderColor: lineBorder,
      borderBottomWidth: Lip.width,
      borderBottomColor: lip,
      alignItems: 'center',
      justifyContent: 'center',
    },
    // Selected: a calm 2px text-light ring; the lip stays put so nothing moves.
    selectedToken: { borderColor: colors.textLight ?? cardText },
    // Press = sink 2px into the lip without moving neighbours.
    tokenPressed: {
      marginTop: Lip.pressSink,
      borderBottomWidth: Lip.pressedWidth,
    },
    zoneRow: {
      flexDirection: 'row',
      gap: Space.md,
      marginTop: Space.lg,
    },
    // Group trays: paper sheets with a hairline edge and a solid 3px tonal lip.
    zoneCard: {
      flex: 1,
      minWidth: 0,
      borderRadius: Radius.card,
      borderWidth: 2,
      borderColor: lineBorder,
      borderBottomWidth: Lip.width,
      borderBottomColor: lip,
      backgroundColor: paper,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: Space.xs,
      paddingVertical: Space.md,
      gap: Space.xs,
    },
    zoneCardPressed: {
      marginTop: Lip.pressSink,
      borderBottomWidth: Lip.pressedWidth,
    },
    zoneCardActive: { borderColor: cardText, borderBottomColor: cardText },
    zoneCardTried: { opacity: 0.48, borderColor: lineBorder },
    zoneCardHinted: {
      backgroundColor: hintFill,
      borderColor: hintBorder,
      borderBottomColor: hintBorder,
    },
    zoneCardModelled: {
      backgroundColor: hintFill,
      borderColor: hintBorder,
      borderBottomColor: hintBorder,
      borderStyle: 'dashed',
    },
    zoneCardMatched: {
      borderColor: matchInk,
      borderBottomColor: matchInk,
      backgroundColor: matchFill,
    },
    exampleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: Space.xs,
    },
    modelCue: {
      position: 'absolute',
      top: Space.xs,
      end: Space.sm,
    },
    zoneLabel: {
      ...TypeStyle.buttonSm,
      color: cardText,
      textAlign: 'center',
    },
    matchMark: {
      position: 'absolute',
      top: Space.xs,
      end: Space.sm,
      fontSize: 16,
      fontFamily: TypeStyle.label.fontFamily,
      color: matchInk,
    },
    nextButton: {
      marginTop: Space.md,
      alignSelf: 'center',
      maxWidth: 320,
    },
  });
};
