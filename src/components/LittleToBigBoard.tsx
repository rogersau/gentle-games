import React, { useMemo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Circle, Ellipse, Path, Rect } from 'react-native-svg';
import { useTranslation } from 'react-i18next';
import type { GuidedRoundState } from '../guided-practice/controller';
import type { TranslationKey } from '../i18n/types';
import type { ThemeColors } from '../types';
import { ControlIcon } from '../ui/components/ControlIcon';
import { GamePicture } from '../ui/components/GamePicture';
import { HitTarget, Radius, Space, tonalLip } from '../ui/tokens';
import {
  isItemPlaced,
  type LittleToBigHintTarget,
  type LittleToBigRound,
  type LittleToBigThemeId,
} from '../utils/littleToBigLogic';
import { useThemeColors } from '../utils/theme';

interface LittleToBigBoardProps {
  width: number;
  round: LittleToBigRound;
  selectedItemId: string | null;
  selectedSlotIndex: number | null;
  dimmedItemId: string | null;
  guidedPhase: GuidedRoundState['phase'];
  guidedTarget: LittleToBigHintTarget | null;
  reducedMotion: boolean;
  onSelectItem: (itemId: string) => void;
  onSelectSlot: (slotIndex: number) => void;
  accessibilityLabel: string;
}

const MISMATCH_DIM_OPACITY = 0.55;

const scaledStroke = (base: number, scale: number): number =>
  Math.min(7, Number((base / Math.max(0.35, scale)).toFixed(1)));

interface ArtProps {
  theme: LittleToBigThemeId;
  size: number;
  scale: number;
  colors: ThemeColors;
  isDark: boolean;
}

const LittleToBigArt: React.FC<ArtProps> = ({ theme, size, scale, colors, isDark }) => {
  const strokeWidth = scaledStroke(3.2, scale);

  switch (theme) {
    case 'pebbles':
      return (
        <Svg width={size} height={size} viewBox='0 0 100 100' aria-hidden accessible={false}>
          <Path
            d='M 14 71 C 10 49 24 29 51 27 C 76 25 92 45 88 69 C 85 87 68 94 49 94 C 28 94 17 85 14 71 Z'
            fill={colors.lip}
          />
          <Path
            d='M 14 67 C 10 45 24 25 51 23 C 76 21 92 41 88 65 C 85 83 68 90 49 90 C 28 90 17 81 14 67 Z'
            fill={colors.mochi}
            stroke={colors.outline}
            strokeWidth={strokeWidth}
            strokeLinejoin='round'
          />
          <Path
            d='M 28 45 C 33 35 46 31 59 33 C 52 39 39 43 28 45 Z'
            fill={colors.mochiHighlight}
            fillOpacity={isDark ? 0.35 : 0.72}
          />
        </Svg>
      );

    case 'blocks':
      return (
        <Svg width={size} height={size} viewBox='0 0 100 100' aria-hidden accessible={false}>
          <Rect x='13' y='21' width='74' height='73' rx='14' fill={colors.lip} />
          <Rect
            x='13'
            y='16'
            width='74'
            height='73'
            rx='14'
            fill={colors.clay}
            stroke={colors.clayInk}
            strokeWidth={strokeWidth}
          />
          <Path
            d='M 27 18 H 73 C 80 18 85 23 85 30 V 33 H 15 V 30 C 15 23 20 18 27 18 Z'
            fill={colors.surface}
            fillOpacity={isDark ? 0.14 : 0.36}
          />
          <Rect
            x='26'
            y='34'
            width='48'
            height='43'
            rx='8'
            fill='none'
            stroke={colors.clayInk}
            strokeOpacity={0.35}
            strokeWidth={scaledStroke(2.2, scale)}
          />
        </Svg>
      );

    case 'trees':
      return (
        <Svg width={size} height={size} viewBox='0 0 100 100' aria-hidden accessible={false}>
          <Rect x='42' y='65' width='16' height='29' rx='6' fill={colors.lip} />
          <Rect
            x='42'
            y='61'
            width='16'
            height='29'
            rx='6'
            fill={colors.clay}
            stroke={colors.clayInk}
            strokeWidth={strokeWidth}
          />
          <Circle cx='50' cy='47' r='28' fill={colors.lip} />
          <Path
            d='M 50 12 C 66 12 76 22 76 35 C 84 39 87 48 84 57 C 80 66 71 70 60 69 L 40 69 C 29 70 20 66 16 57 C 13 48 16 39 24 35 C 24 22 34 12 50 12 Z'
            fill={colors.moss}
            stroke={colors.mossInk}
            strokeWidth={strokeWidth}
            strokeLinejoin='round'
          />
          <Path
            d='M 35 27 C 42 21 52 20 60 24'
            fill='none'
            stroke={colors.surface}
            strokeOpacity={isDark ? 0.2 : 0.52}
            strokeWidth={scaledStroke(4, scale)}
            strokeLinecap='round'
          />
        </Svg>
      );

    case 'cups':
      return (
        <Svg width={size} height={size} viewBox='0 0 100 100' aria-hidden accessible={false}>
          <Rect x='19' y='86' width='52' height='8' rx='4' fill={colors.lip} />
          <Path
            d='M 73 42 H 80 C 88 42 92 48 92 56 C 92 64 87 70 79 70 H 70'
            fill='none'
            stroke={colors.seaInk}
            strokeWidth={scaledStroke(5.4, scale)}
            strokeLinecap='round'
            strokeLinejoin='round'
          />
          <Path
            d='M 15 32 H 75 L 71 72 C 70 83 61 90 45 90 C 29 90 20 83 19 72 Z'
            fill={colors.sea}
            stroke={colors.seaInk}
            strokeWidth={strokeWidth}
            strokeLinejoin='round'
          />
          <Ellipse
            cx='45'
            cy='32'
            rx='30'
            ry='7.5'
            fill={colors.surface}
            fillOpacity={isDark ? 0.22 : 0.56}
            stroke={colors.seaInk}
            strokeWidth={scaledStroke(2.6, scale)}
          />
          <Path
            d='M 20 56 Q 45 63 70 56'
            fill='none'
            stroke={colors.seaInk}
            strokeOpacity={0.35}
            strokeWidth={scaledStroke(2.8, scale)}
            strokeLinecap='round'
          />
        </Svg>
      );

    case 'bears':
      return <GamePicture name='bear' size={size} />;

    case 'turtles':
      return <GamePicture name='turtle' size={size} />;
  }
};

const RecessedOutline: React.FC<{
  theme: LittleToBigThemeId;
  size: number;
  scale: number;
  colors: ThemeColors;
  isDark: boolean;
}> = ({ theme, size, scale, colors, isDark }) => {
  const strokeWidth = scaledStroke(3.2, scale);
  const cornerRadius = theme === 'blocks' ? 14 : 30;
  return (
    <Svg width={size} height={size} viewBox='0 0 100 100' aria-hidden accessible={false}>
      <Rect
        x='14'
        y='18'
        width='72'
        height='72'
        rx={cornerRadius}
        fill={colors.background}
        fillOpacity={isDark ? 0.26 : 0.58}
        stroke={colors.outline}
        strokeOpacity={0.68}
        strokeWidth={strokeWidth}
        strokeDasharray='9 7'
      />
    </Svg>
  );
};

export const LittleToBigBoard: React.FC<LittleToBigBoardProps> = ({
  width,
  round,
  selectedItemId,
  selectedSlotIndex,
  dimmedItemId,
  guidedPhase,
  guidedTarget,
  reducedMotion,
  onSelectItem,
  onSelectSlot,
  accessibilityLabel,
}) => {
  const { t } = useTranslation();
  const { colors, isDark } = useThemeColors();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const itemNoun = t(`games.littleToBig.themeItems.${round.theme}` as TranslationKey);

  const metrics = useMemo(() => {
    const count = round.itemCount;
    const trayInnerWidth = Math.max(240, width - Space.sm * 2);
    const slotGap = count === 5 ? Space.xs + 2 : Space.sm;
    const rawSlotWidth = Math.floor((trayInnerWidth - slotGap * (count - 1)) / count);
    const slotWidth = Math.max(HitTarget.min, Math.min(120, rawSlotWidth));
    const maxArtSize = Math.max(44, Math.min(84, slotWidth - Space.sm));
    const slotHeight = Math.max(88, maxArtSize + Space.lg + Space.sm);
    const cardWidth = Math.max(HitTarget.comfortable, Math.min(116, slotWidth));
    const cardHeight = Math.max(84, maxArtSize + Space.base + Space.sm);

    return {
      slotGap,
      slotWidth,
      slotHeight,
      maxArtSize,
      cardWidth,
      cardHeight,
    };
  }, [round.itemCount, width]);

  const itemById = useMemo(
    () => new Map(round.items.map((item) => [item.id, item])),
    [round.items],
  );

  const showHintHighlight =
    (guidedPhase === 'hinted' || guidedPhase === 'modelled') && guidedTarget !== null;
  const isModelled = guidedPhase === 'modelled' && guidedTarget !== null;

  return (
    <View
      style={[styles.board, { width }]}
      accessibilityLabel={accessibilityLabel}
      testID='little-to-big-board'
    >
      {/* Top Montessori wooden/paper lineup tray with recessed base slots */}
      <View
        style={[
          styles.trayPanel,
          { backgroundColor: colors.surface, borderColor: colors.line },
          tonalLip(colors.lip),
        ]}
        testID='little-to-big-tray'
      >
        <View style={[styles.slotsRow, { gap: metrics.slotGap }]} testID='little-to-big-slots-row'>
          {round.slots.map((slot) => {
            const placedItem = slot.placedItemId ? itemById.get(slot.placedItemId) : undefined;
            const isPlaced = Boolean(placedItem);
            const isSelected = !isPlaced && selectedSlotIndex === slot.index;
            const isGuidedSlot =
              !isPlaced && showHintHighlight && guidedTarget?.slotIndex === slot.index;
            const isModelledSlot = isGuidedSlot && isModelled;
            const expectedSizeText = t(
              `games.littleToBig.sizes.${slot.expectedSizeWord}` as TranslationKey,
            );
            const artSize = Math.round(metrics.maxArtSize * slot.expectedScale);

            const slotLabel = isPlaced
              ? t('games.littleToBig.slotFilledAccessibilityLabel', {
                  spot: slot.index + 1,
                  total: round.itemCount,
                  size: expectedSizeText,
                  item: itemNoun,
                })
              : t('games.littleToBig.slotOpenAccessibilityLabel', {
                  spot: slot.index + 1,
                  total: round.itemCount,
                  size: expectedSizeText,
                });

            const slotHint = isPlaced
              ? undefined
              : selectedItemId
                ? t('games.littleToBig.slotPlaceSelectedHint')
                : t('games.littleToBig.slotSelectHint');

            return (
              <Pressable
                key={slot.index}
                onPress={() => onSelectSlot(slot.index)}
                disabled={isPlaced}
                accessibilityRole='button'
                accessibilityLabel={slotLabel}
                accessibilityHint={slotHint}
                accessibilityState={{ selected: isSelected, disabled: isPlaced }}
                testID={`little-to-big-slot-${slot.index}`}
                style={[
                  styles.slot,
                  {
                    width: metrics.slotWidth,
                    height: metrics.slotHeight,
                  },
                  isSelected && styles.slotSelected,
                  isGuidedSlot && styles.slotHinted,
                  isModelledSlot && styles.slotModelled,
                  isPlaced && styles.slotPlaced,
                ]}
              >
                {isPlaced ? (
                  <View
                    style={styles.cornerBadge}
                    aria-hidden
                    testID={`little-to-big-slot-check-${slot.index}`}
                  >
                    <ControlIcon name='check' size={15} color={colors.mossInk} strokeWidth={2.5} />
                  </View>
                ) : isModelledSlot ? (
                  <View
                    style={styles.cornerBadge}
                    aria-hidden
                    testID={`little-to-big-slot-cue-${slot.index}`}
                  >
                    <ControlIcon name='tap' size={15} color={colors.seaInk} strokeWidth={2} />
                  </View>
                ) : null}

                <View style={styles.artBaseline} pointerEvents='none' accessible={false}>
                  {placedItem ? (
                    <LittleToBigArt
                      theme={round.theme}
                      size={Math.round(metrics.maxArtSize * placedItem.scale)}
                      scale={placedItem.scale}
                      colors={colors}
                      isDark={isDark}
                    />
                  ) : (
                    <RecessedOutline
                      theme={round.theme}
                      size={artSize}
                      scale={slot.expectedScale}
                      colors={colors}
                      isDark={isDark}
                    />
                  )}
                </View>
              </Pressable>
            );
          })}
        </View>

        {/* Quiet shelf rail & graded size-guide dots underneath each slot */}
        <View style={[styles.shelfRail, { backgroundColor: colors.lip }]} aria-hidden />
        <View
          style={[styles.guideRow, { gap: metrics.slotGap }]}
          testID='little-to-big-size-guide'
          aria-hidden
          accessibilityElementsHidden
          importantForAccessibility='no-hide-descendants'
        >
          {round.slots.map((slot) => {
            const isPlaced = slot.placedItemId !== null;
            const isGuidedSlot =
              !isPlaced && showHintHighlight && guidedTarget?.slotIndex === slot.index;
            const dotDiameter = Math.round(6 + slot.expectedScale * 12);

            return (
              <View key={slot.index} style={[styles.guideCell, { width: metrics.slotWidth }]}>
                <View
                  testID={`little-to-big-guide-dot-${slot.index}`}
                  style={[
                    styles.guideDot,
                    {
                      width: dotDiameter,
                      height: dotDiameter,
                      borderRadius: Radius.full,
                      backgroundColor: isPlaced
                        ? colors.mossInk
                        : isGuidedSlot
                          ? colors.sea
                          : colors.sunken,
                      borderColor: isPlaced
                        ? colors.mossInk
                        : isGuidedSlot
                          ? colors.seaInk
                          : colors.outline,
                    },
                  ]}
                />
              </View>
            );
          })}
        </View>
      </View>

      {/* Bottom shuffled tray of raised paper piece cards */}
      <View style={styles.itemTray} testID='little-to-big-item-tray'>
        {round.items.map((item) => {
          const placed = isItemPlaced(round, item.id);
          const artSize = Math.round(metrics.maxArtSize * item.scale);

          if (placed) {
            // Keep slot positions stable so remaining cards never jump sideways.
            return (
              <View
                key={item.id}
                testID={`little-to-big-item-placed-${item.id}`}
                pointerEvents='none'
                accessible={false}
                aria-hidden
                style={[
                  styles.itemPlaceholder,
                  {
                    width: metrics.cardWidth,
                    height: metrics.cardHeight,
                    backgroundColor: colors.sunken,
                    borderColor: colors.line,
                  },
                ]}
              />
            );
          }

          const isSelected = selectedItemId === item.id;
          const isDimmed = dimmedItemId === item.id;
          const shouldHighlightItem =
            showHintHighlight &&
            guidedTarget?.itemId === item.id &&
            (isModelled || selectedItemId === null);
          const isModelledItem = shouldHighlightItem && isModelled;

          const sizeText = t(`games.littleToBig.sizes.${item.sizeWord}` as TranslationKey);
          const itemLabel = t('games.littleToBig.itemAccessibilityLabel', {
            size: sizeText,
            item: itemNoun,
          });
          const itemHint =
            selectedSlotIndex !== null
              ? t('games.littleToBig.itemPlaceInSelectedSlotHint', {
                  spot: selectedSlotIndex + 1,
                })
              : t('games.littleToBig.itemSelectHint');

          const lipColor = shouldHighlightItem
            ? colors.seaInk
            : isSelected
              ? colors.textLight
              : colors.lip;

          return (
            <Pressable
              key={item.id}
              onPress={() => onSelectItem(item.id)}
              accessibilityRole='button'
              accessibilityLabel={itemLabel}
              accessibilityHint={itemHint}
              accessibilityState={{ selected: isSelected }}
              testID={`little-to-big-item-${item.id}`}
              style={({ pressed }) => [
                styles.itemCard,
                {
                  width: metrics.cardWidth,
                  height: metrics.cardHeight,
                },
                isSelected && styles.itemCardSelected,
                shouldHighlightItem && styles.itemCardHinted,
                isModelledItem && styles.itemCardModelled,
                tonalLip(lipColor, pressed && !reducedMotion),
                isDimmed && styles.itemCardDimmed,
              ]}
            >
              {isModelledItem ? (
                <View
                  style={styles.cornerBadge}
                  aria-hidden
                  testID={`little-to-big-item-cue-${item.id}`}
                >
                  <ControlIcon name='tap' size={15} color={colors.seaInk} strokeWidth={2} />
                </View>
              ) : null}

              <View style={styles.artBaseline} pointerEvents='none' accessible={false}>
                <LittleToBigArt
                  theme={round.theme}
                  size={artSize}
                  scale={item.scale}
                  colors={colors}
                  isDark={isDark}
                />
              </View>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
};

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    board: {
      alignItems: 'center',
      gap: Space.base,
    },
    trayPanel: {
      width: '100%',
      borderRadius: Radius.card,
      borderWidth: 1.5,
      paddingHorizontal: Space.sm,
      paddingTop: Space.md,
      paddingBottom: Space.sm,
      alignItems: 'center',
    },
    slotsRow: {
      flexDirection: 'row',
      alignItems: 'flex-end',
      justifyContent: 'center',
    },
    slot: {
      borderRadius: Radius.control,
      borderWidth: 2.5,
      borderColor: colors.line,
      backgroundColor: colors.sunken,
      alignItems: 'center',
      justifyContent: 'flex-end',
      paddingBottom: Space.sm,
      paddingHorizontal: Space.xxs,
    },
    slotSelected: {
      borderColor: colors.textLight,
    },
    slotHinted: {
      backgroundColor: colors.sea,
      borderColor: colors.seaInk,
    },
    slotModelled: {
      borderStyle: 'dashed',
    },
    slotPlaced: {
      backgroundColor: colors.moss,
      borderColor: colors.mossInk,
    },
    shelfRail: {
      width: '94%',
      height: 2,
      borderRadius: Radius.full,
      marginTop: Space.sm,
      marginBottom: Space.xs + 2,
    },
    guideRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      minHeight: 20,
    },
    guideCell: {
      alignItems: 'center',
      justifyContent: 'center',
    },
    guideDot: {
      borderWidth: 2,
    },
    itemTray: {
      width: '100%',
      flexDirection: 'row',
      flexWrap: 'wrap',
      justifyContent: 'center',
      alignItems: 'center',
      gap: Space.sm,
    },
    itemCard: {
      borderRadius: Radius.card,
      borderWidth: 2.5,
      borderColor: colors.line,
      backgroundColor: colors.surface,
      alignItems: 'center',
      justifyContent: 'flex-end',
      paddingBottom: Space.sm,
      paddingHorizontal: Space.xxs,
    },
    itemCardSelected: {
      borderColor: colors.textLight,
    },
    itemCardHinted: {
      backgroundColor: colors.sea,
      borderColor: colors.seaInk,
    },
    itemCardModelled: {
      borderStyle: 'dashed',
    },
    itemCardDimmed: {
      opacity: MISMATCH_DIM_OPACITY,
    },
    itemPlaceholder: {
      borderRadius: Radius.card,
      borderWidth: 1.5,
      borderStyle: 'dashed',
      opacity: 0.45,
    },
    artBaseline: {
      alignItems: 'center',
      justifyContent: 'flex-end',
    },
    cornerBadge: {
      position: 'absolute',
      top: Space.xs,
      right: Space.xs,
    },
  });
