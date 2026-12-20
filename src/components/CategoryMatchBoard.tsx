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
  type GestureResponderEvent,
  type LayoutRectangle,
  type ViewStyle,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import { GamePicture } from '../ui/components/GamePicture';
import { AppButton } from '../ui/components';
import { GuidedPracticePrompt } from '../ui/components/GuidedPracticePrompt';
import { ControlIcon } from '../ui/components/ControlIcon';
import { Lip, Radius, Space, TypeStyle } from '../ui/tokens';
import type {
  CategoryMatchCategory,
  CategoryMatchCategoryCount,
  CategoryMatchItem,
  CategoryMatchPack,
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
import { useGuidedRound } from '../guided-practice/controller';
import { webGameDragSurface } from '../utils/pwaInteractionGuards';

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
  const {
    guidedRound,
    getState: getGuidedState,
    attempt: attemptGuided,
    showHint: handleHint,
    skip: skipGuided,
    startNextExample,
  } = useGuidedRound({ hintAfter: 1, modelAfter: 2 });

  const [round, setRound] = useState(() =>
    createCategoryMatchRound(undefined, Math.random, categoryCount, pack),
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

  const { item, categories } = round;
  const { phase } = guidedRound;
  const tokenSize = Math.max(72, Math.min(104, Math.floor(width * 0.24)));
  const zoneMinHeight = Math.max(88, Math.min(110, Math.floor(height * 0.18)));
  const itemLabel = t(`games.categoryMatch.items.${item.name}`, { defaultValue: item.name });
  const categoryLabel = t(`games.categoryMatch.categories.${item.category}`);
  const roundFinished = phase === 'corrected' || phase === 'skipped';
  const autoAdvance = settings.autoAdvance !== false;

  const showFeedback = useCallback((message: string) => {
    setFeedback(message);
    if (Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(message);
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
      if (roundFinished || getGuidedState() !== guidedRound) return;
      const isCorrect = isCategoryMatchCorrect(item, category);
      attemptGuided(isCorrect);
      setIsTokenSelected(false);
      resetDrag(!isCorrect);
      if (isCorrect) {
        showFeedback(
          t('games.categoryMatch.correctFeedback', { item: itemLabel, category: categoryLabel }),
        );
        void playMatchSound(settings);
        onCorrectMatch?.(item, category);
      } else {
        setTriedWrongCategories((prev) => (prev.includes(category) ? prev : [...prev, category]));
        showFeedback(t('games.categoryMatch.incorrectFeedback'));
        onIncorrectMatch?.();
      }
    },
    [
      attemptGuided,
      categoryLabel,
      getGuidedState,
      guidedRound,
      item,
      itemLabel,
      onCorrectMatch,
      onIncorrectMatch,
      resetDrag,
      roundFinished,
      settings,
      showFeedback,
      t,
    ],
  );

  const advanceRound = useCallback(() => {
    startNextExample();
    setRound(createCategoryMatchRound(item, Math.random, categoryCount, pack));
    setTriedWrongCategories([]);
    setFeedback(null);
  }, [categoryCount, item, pack, startNextExample]);

  const handleNextRound = useCallback(() => {
    if (!roundFinished || getGuidedState() !== guidedRound) return;
    advanceRound();
  }, [advanceRound, getGuidedState, guidedRound, roundFinished]);

  useEffect(() => {
    if (!autoAdvance || phase !== 'corrected') return;
    const timer = setTimeout(handleNextRound, AUTO_ADVANCE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [autoAdvance, handleNextRound, phase]);

  const handleSkip = () => {
    if (roundFinished || getGuidedState() !== guidedRound) return;
    skipGuided();
    setIsTokenSelected(false);
    resetDrag(false);
    if (autoAdvance) advanceRound();
    else showFeedback(t('games.categoryMatch.skippedFeedback', { item: itemLabel }));
  };

  const dragRef = useRef({ answerCategory, resetDrag, categories, roundFinished });
  dragRef.current = { answerCategory, resetDrag, categories, roundFinished };

  const panResponder = useMemo(() => {
    const getDropCategory = (x: number, y: number) => {
      const row = rowLayout.current;
      if (!row) return null;
      return (
        dragRef.current.categories.find(({ id }) => {
          const z = zoneLayouts.current[id];
          if (!z) return false;
          const zx = row.x + z.x;
          const zy = row.y + z.y;
          return x >= zx && x <= zx + z.width && y >= zy && y <= zy + z.height;
        })?.id ?? null
      );
    };
    const moveToken = ({ nativeEvent: e }: GestureResponderEvent) => {
      const start = dragStart.current;
      if (!start) return;
      start.dragging = true;
      const dx = e.pageX - start.pageX;
      const dy = e.pageY - start.pageY;
      dragPosition.setValue({ x: dx, y: dy });
      setHoveredCategory(getDropCategory(start.x + dx, start.y + dy));
    };

    return PanResponder.create({
      onStartShouldSetPanResponderCapture: ({ nativeEvent: e }) => {
        const layout = tokenLayout.current;
        if (e.touches.length !== 1) {
          if (dragStart.current) dragRef.current.resetDrag(true);
        } else if (!dragRef.current.roundFinished && layout) {
          // Capture finger position in the play area before PanResponder claims the gesture.
          dragStart.current = {
            pageX: e.pageX,
            pageY: e.pageY,
            x: layout.x + e.locationX,
            y: layout.y + e.locationY,
            dragging: false,
          };
        }
        return false;
      },
      onMoveShouldSetPanResponder: ({ nativeEvent: e }) => {
        const s = dragStart.current;
        return (
          !dragRef.current.roundFinished &&
          s !== null &&
          Math.hypot(e.pageX - s.pageX, e.pageY - s.pageY) > DRAG_THRESHOLD
        );
      },
      onPanResponderGrant: moveToken,
      onPanResponderMove: moveToken,
      onPanResponderStart: ({ nativeEvent: e }) => {
        if (e.touches.length > 1) dragRef.current.resetDrag(true);
      },
      onPanResponderRelease: ({ nativeEvent: e }) => {
        const s = dragStart.current;
        const category = s?.dragging
          ? getDropCategory(s.x + e.pageX - s.pageX, s.y + e.pageY - s.pageY)
          : null;
        if (category) dragRef.current.answerCategory(category);
        else dragRef.current.resetDrag(true);
      },
      onPanResponderTerminate: () => dragRef.current.resetDrag(true),
    });
  }, [dragPosition]);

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
  ) : phase === 'independent' ? (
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
                  pressed && !roundFinished && styles.pressed,
                  { transform: dragPosition.getTranslateTransform() },
                ]}
              >
                <GamePicture name={item.name} size={Math.floor(tokenSize * 0.62)} />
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
          {categories.map(({ id }) => {
            const label = t(`games.categoryMatch.categories.${id}`);
            const isMatch = id === item.category;
            const isMatched = isMatch && phase === 'corrected';
            const isHinted = isMatch && phase === 'hinted';
            const isModelled = isMatch && phase === 'modelled';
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
                      styles.pressed,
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
                  <View style={styles.cornerCue} aria-hidden testID={`category-model-cue-${id}`}>
                    <ControlIcon
                      name='tap'
                      color={colors.seaInk ?? colors.skyInk ?? colors.text}
                      size={18}
                    />
                  </View>
                ) : null}
                <View style={styles.exampleRow} aria-hidden>
                  {getCategoryMatchExamples(id, item.id, 3).map((ex) => (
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
        inShell ? null : (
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
          skipLabel={t('games.categoryMatch.skip')}
          onHint={handleHint}
          hintLabel={t('games.categoryMatch.showHint')}
          onSkip={handleSkip}
          hideActions={inShell}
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
  const lineBorder = colors.line ?? colors.border;
  const lip = colors.lip ?? colors.border;
  const hintBorder = colors.seaInk ?? colors.skyInk ?? cardText;
  const matchInk = colors.mossInk ?? colors.sageInk ?? cardText;
  const paperCard = {
    borderRadius: Radius.card,
    borderWidth: 2,
    borderColor: lineBorder,
    borderBottomWidth: Lip.width,
    borderBottomColor: lip,
    backgroundColor: colors.surface ?? colors.cardFront,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
  };
  const hintCard = {
    backgroundColor: colors.sea ?? colors.sky ?? colors.primary,
    borderColor: hintBorder,
    borderBottomColor: hintBorder,
  };
  const centerRow = {
    flexDirection: 'row' as const,
    justifyContent: 'center' as const,
    alignItems: 'center' as const,
    gap: Space.xs,
  };

  return StyleSheet.create({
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
      color: cardText,
      textAlign: 'center',
      marginBottom: Space.md,
    },
    feedback: { ...TypeStyle.bodySm, color: cardText, textAlign: 'center', flexShrink: 1 },
    feedbackRow: { ...centerRow, marginTop: Space.sm },
    dragSurface: { alignSelf: 'center', zIndex: 1 },
    tokenPressable: { flex: 1 },
    draggableToken: { ...paperCard, flex: 1 },
    selectedToken: { borderColor: colors.textLight ?? cardText },
    pressed: { marginTop: Lip.pressSink, borderBottomWidth: Lip.pressedWidth },
    zoneRow: { flexDirection: 'row', gap: Space.md, marginTop: Space.lg },
    zoneCard: {
      ...paperCard,
      flex: 1,
      minWidth: 0,
      paddingHorizontal: Space.xs,
      paddingVertical: Space.md,
      gap: Space.xs,
    },
    zoneCardActive: { borderColor: cardText, borderBottomColor: cardText },
    zoneCardTried: { opacity: 0.48, borderColor: lineBorder },
    zoneCardHinted: hintCard,
    zoneCardModelled: { ...hintCard, borderStyle: 'dashed' },
    zoneCardMatched: {
      backgroundColor: colors.moss ?? colors.sage ?? colors.success,
      borderColor: matchInk,
      borderBottomColor: matchInk,
    },
    exampleRow: centerRow,
    cornerCue: { position: 'absolute', top: Space.xs, end: Space.sm },
    zoneLabel: { ...TypeStyle.buttonSm, color: cardText, textAlign: 'center' },
    matchMark: {
      position: 'absolute',
      top: Space.xs,
      end: Space.sm,
      fontSize: 16,
      fontFamily: TypeStyle.label.fontFamily,
      color: matchInk,
    },
  });
};
