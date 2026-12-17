import React, { useMemo } from 'react';
import { Image, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { COLORING_PAGES, ColoringPageId } from '../assets/coloring-pages';
import type { TranslationKey } from '../i18n/types';
import { ThemeColors } from '../types';
import { AppModal } from '../ui/components';
import { Radius, Space, TypeStyle } from '../ui/tokens';
import { useThemeColors } from '../utils/theme';

interface ColoringPagePickerModalProps {
  visible: boolean;
  selectedPageId: ColoringPageId | null;
  onSelectPage: (pageId: ColoringPageId) => void;
  onClose: () => void;
}

const PAGE_NAME_KEYS: Record<ColoringPageId, TranslationKey> = {
  butterfly: 'games.drawing.coloring.pages.butterfly',
  dinosaur: 'games.drawing.coloring.pages.dinosaur',
  cottage: 'games.drawing.coloring.pages.cottage',
  rocket: 'games.drawing.coloring.pages.rocket',
  submarine: 'games.drawing.coloring.pages.submarine',
  train: 'games.drawing.coloring.pages.train',
  cat: 'games.drawing.coloring.pages.cat',
  'garden-snail': 'games.drawing.coloring.pages.gardenSnail',
};

export const ColoringPagePickerModal: React.FC<ColoringPagePickerModalProps> = ({
  visible,
  selectedPageId,
  onSelectPage,
  onClose,
}) => {
  const { colors, resolvedMode } = useThemeColors();
  const { t } = useTranslation();
  const styles = useMemo(
    () => createStyles(colors, resolvedMode === 'dark'),
    [colors, resolvedMode],
  );

  return (
    <AppModal
      visible={visible}
      onClose={onClose}
      title={t('games.drawing.coloring.choosePageTitle')}
      showClose={true}
      dismissOnBackdropPress={true}
      contentStyle={styles.modalContent}
    >
      <ScrollView
        showsVerticalScrollIndicator={true}
        contentContainerStyle={styles.grid}
        testID='coloring-page-picker-list'
      >
        {COLORING_PAGES.map((page) => {
          const isSelected = selectedPageId === page.id;
          const label = t(PAGE_NAME_KEYS[page.id]);
          return (
            <TouchableOpacity
              key={page.id}
              testID={`coloring-page-option-${page.id}`}
              style={[styles.card, isSelected && styles.cardSelected]}
              onPress={() => onSelectPage(page.id)}
              accessibilityRole='button'
              accessibilityLabel={label}
              accessibilityHint={t('games.drawing.coloring.choosePageHint')}
              accessibilityState={{ selected: isSelected }}
            >
              <View style={styles.thumbnailFrame}>
                <Image
                  source={page.overlay}
                  style={styles.thumbnail}
                  resizeMode='contain'
                  fadeDuration={0}
                  accessible={false}
                />
              </View>
              <Text style={styles.cardLabel} numberOfLines={1}>
                {label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>
    </AppModal>
  );
};

const createStyles = (colors: ThemeColors, isDark: boolean) =>
  StyleSheet.create({
    modalContent: {
      maxHeight: '82%',
      maxWidth: 460,
    },
    grid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      justifyContent: 'space-between',
      rowGap: Space.sm,
      paddingBottom: Space.sm,
    },
    card: {
      width: '48%',
      backgroundColor: colors.surface,
      borderRadius: Radius.lg,
      borderWidth: 2,
      borderColor: colors.border,
      padding: Space.xs,
      alignItems: 'center',
      gap: Space.xs,
    },
    cardSelected: {
      borderColor: colors.primary,
      borderWidth: 3,
      backgroundColor: colors.sky,
    },
    thumbnailFrame: {
      width: '100%',
      aspectRatio: 1,
      borderRadius: Radius.md,
      backgroundColor: isDark ? '#D8D3C8' : '#FFFFFF',
      padding: 4,
      alignItems: 'center',
      justifyContent: 'center',
    },
    thumbnail: {
      width: '100%',
      height: '100%',
    },
    cardLabel: {
      ...TypeStyle.bodySm,
      color: colors.text,
      fontWeight: '600',
      textAlign: 'center',
    },
  });
