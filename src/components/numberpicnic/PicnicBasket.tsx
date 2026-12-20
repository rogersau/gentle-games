import React, { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import { useTranslation } from 'react-i18next';
import { GamePicture } from '../../ui/components/GamePicture';
import { HitTarget, Lip, Radius, Space, TypeStyle } from '../../ui/tokens';
import type { ThemeColors } from '../../types';
import { useThemeColors } from '../../utils/theme';

interface PicnicBasketProps {
  items: string[];
  itemIds?: number[];
  removableItemIds?: readonly number[];
  dropZoneRef?: React.Ref<View>;
  targetCount: number;
  itemName?: string;
  onItemPress?: (itemId: number) => void;
  isDropTarget?: boolean;
  isDragging?: boolean;
  isSuccess?: boolean;
  compact?: boolean;
  style?: ViewStyle;
  accessibilityLabel?: string;
  testID?: string;
}

export const PicnicBasket: React.FC<PicnicBasketProps> = ({
  items,
  itemIds,
  removableItemIds,
  dropZoneRef,
  targetCount,
  itemName,
  onItemPress,
  isDropTarget = false,
  isDragging = false,
  isSuccess = false,
  compact = false,
  style,
  accessibilityLabel,
  testID,
}) => {
  const { colors } = useThemeColors();
  const { t } = useTranslation();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const ids = itemIds ?? items.map((_, index) => index);
  const removableIds = new Set(removableItemIds ?? ids);
  const displayedItems = items.slice(0, 12);
  const remainingCount = Math.max(0, items.length - displayedItems.length);
  const isFull = items.length >= targetCount;

  return (
    <View style={[styles.container, style]} accessible={false}>
      <View style={[styles.handle, compact && styles.handleCompact]} />
      <View
        ref={dropZoneRef}
        collapsable={false}
        testID={testID ? `${testID}-drop-zone` : undefined}
        style={[
          styles.basket,
          compact && styles.basketCompact,
          isDropTarget && styles.basketTarget,
          isSuccess && styles.basketCorrect,
          isFull && !isSuccess && styles.basketFull,
        ]}
      >
        <View style={styles.rim} />
        <View style={[styles.weave, styles.weaveUpper]} />
        <View style={[styles.weave, styles.weaveLower]} />
        <View style={[styles.itemsArea, compact && styles.itemsAreaCompact]}>
          {displayedItems.length > 0 ? (
            <View style={styles.itemsGrid}>
              {displayedItems.map((emoji, index) => {
                const itemId = ids[index] ?? index;
                const picture = <GamePicture name={emoji} size={24} />;
                return !onItemPress || !removableIds.has(itemId) ? (
                  <View
                    key={itemId}
                    accessible={false}
                    style={styles.placedItem}
                    testID={`picnic-placed-item-${itemId}`}
                  >
                    {picture}
                  </View>
                ) : (
                  <Pressable
                    key={itemId}
                    onPress={() => onItemPress(itemId)}
                    disabled={isDragging}
                    accessibilityRole='button'
                    accessibilityLabel={t('games.numberPicnic.removeItemAccessibilityLabel', {
                      item: itemName ?? emoji,
                      index: index + 1,
                    })}
                    accessibilityHint={t('games.numberPicnic.removeItemAccessibilityHint')}
                    style={styles.placedItem}
                    testID={`picnic-placed-item-${itemId}`}
                  >
                    {picture}
                  </Pressable>
                );
              })}
            </View>
          ) : (
            <Text style={styles.emptyText}>{t('games.numberPicnic.emptyBasket')}</Text>
          )}
          {remainingCount > 0 && (
            <Text style={styles.moreIndicator}>
              {t('games.numberPicnic.moreItems', { count: remainingCount })}
            </Text>
          )}
        </View>
        <View style={[styles.countBadge, isSuccess && styles.countBadgeCorrect]}>
          <Text
            style={[styles.countText, isSuccess && styles.countTextCorrect]}
            accessibilityLabel={accessibilityLabel}
          >
            {items.length}/{targetCount}
          </Text>
        </View>
      </View>
    </View>
  );
};

// Pebble & Paper basket: warm honey paper with a woven clay edge and solid tonal lip.
// Border widths stay fixed across states so the drop zone never shifts.
const createStyles = (colors: ThemeColors) => {
  const line = colors.line ?? colors.border;
  const lip = colors.lip ?? colors.border;
  const basketInk = colors.honeyInk ?? colors.textLight;
  const moss = colors.moss ?? colors.sage ?? colors.success;
  const mossInk = colors.mossInk ?? colors.sageInk ?? colors.text;
  const centered = { justifyContent: 'center' as const, alignItems: 'center' as const };

  return StyleSheet.create({
    container: { alignItems: 'center', width: '100%' },
    handle: {
      width: 100,
      height: 30,
      borderWidth: 4,
      borderBottomWidth: 0,
      borderRadius: 50,
      borderColor: colors.clayInk ?? colors.peachInk ?? colors.border,
      marginBottom: -15,
      zIndex: 1,
      opacity: 0.55,
    },
    handleCompact: { height: 20, marginBottom: -10 },
    basket: {
      width: '100%',
      maxWidth: 280,
      minHeight: 180,
      backgroundColor: colors.honey ?? colors.butter ?? colors.surface,
      borderRadius: Radius.card,
      borderWidth: 4,
      borderColor: lip,
      borderBottomWidth: 4 + Lip.width,
      paddingHorizontal: Space.md,
      paddingTop: Space.lg,
      paddingBottom: Space.md,
      position: 'relative',
      overflow: 'visible',
    },
    basketCompact: { minHeight: 106, paddingTop: Space.sm, paddingBottom: Space.md },
    basketTarget: { borderColor: colors.seaInk ?? colors.focus ?? colors.primary },
    basketCorrect: { borderColor: mossInk, backgroundColor: moss },
    basketFull: { borderColor: colors.outline ?? colors.textLight },
    rim: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      height: 8,
      backgroundColor: colors.clay ?? colors.peach ?? line,
      borderTopLeftRadius: Radius.card - 4,
      borderTopRightRadius: Radius.card - 4,
    },
    weave: {
      position: 'absolute',
      left: Space.md,
      right: Space.md,
      height: 1.5,
      backgroundColor: lip,
      opacity: 0.7,
    },
    weaveUpper: { top: '42%' },
    weaveLower: { top: '70%' },
    itemsArea: { ...centered, minHeight: 100 },
    itemsAreaCompact: { minHeight: 68 },
    itemsGrid: { ...centered, flexDirection: 'row', flexWrap: 'wrap', maxWidth: 240 },
    placedItem: { ...centered, minWidth: HitTarget.min, minHeight: HitTarget.min },
    moreIndicator: { ...TypeStyle.helper, color: basketInk, marginTop: Space.xs },
    emptyText: { ...TypeStyle.body, color: basketInk, textAlign: 'center' },
    countBadge: {
      position: 'absolute',
      bottom: -14,
      alignSelf: 'center',
      minWidth: 64,
      alignItems: 'center',
      backgroundColor: colors.surface,
      paddingHorizontal: Space.md,
      paddingVertical: Space.xs,
      borderRadius: Radius.full,
      borderWidth: 1.5,
      borderColor: line,
      borderBottomWidth: Lip.width,
      borderBottomColor: lip,
    },
    countBadgeCorrect: { backgroundColor: moss, borderColor: mossInk, borderBottomColor: mossInk },
    countText: { ...TypeStyle.label, color: colors.text },
    countTextCorrect: { color: mossInk },
  });
};
