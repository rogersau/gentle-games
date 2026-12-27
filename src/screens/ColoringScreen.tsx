import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Image, StyleSheet, Text, TouchableOpacity, useWindowDimensions, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { COLORING_PAGE_BY_ID, COLORING_PAGES, ColoringPageId } from '../assets/coloring-pages';
import { ColoringCanvas, ColoringCanvasRef } from '../components/ColoringCanvas';
import type { TranslationKey } from '../i18n/types';
import { ThemeColors } from '../types';
import { AppButton } from '../ui/components';
import { ControlIcon } from '../ui/components/ControlIcon';
import { GameShell } from '../ui/components/GameShell';
import { Lip, Radius, Space, TypeStyle } from '../ui/tokens';
import {
  COLORING_PAPER_DARK,
  COLORING_PAPER_LIGHT,
  ColoringHistoryEntry,
  coloringPageStorageKey,
  sanitizeColoringHistory,
  serializeColoringHistory,
} from '../utils/coloringLogic';
import { useThemeColors } from '../utils/theme';
import {
  DEFAULT_DRAWING_SAVE_DEBOUNCE_MS,
  useDebouncedDrawingSave,
  useSaveOnExit,
} from './useDebouncedDrawingSave';

const CHROME_HEIGHT = 68 + 120 + 32;
const LAYOUT_PADDING = 32;
const TOOLBAR_WIDE = 156;
const TOOLBAR_COMPACT = 252;

const PAGE_NAME_KEYS: Record<ColoringPageId, TranslationKey> = {
  butterfly: 'games.coloringIn.pages.butterfly',
  dinosaur: 'games.coloringIn.pages.dinosaur',
  cottage: 'games.coloringIn.pages.cottage',
  rocket: 'games.coloringIn.pages.rocket',
  submarine: 'games.coloringIn.pages.submarine',
  train: 'games.coloringIn.pages.train',
  cat: 'games.coloringIn.pages.cat',
  'garden-snail': 'games.coloringIn.pages.gardenSnail',
};

export const ColoringScreen: React.FC = () => {
  const navigation = useNavigation();
  const { colors, resolvedMode, isDark } = useThemeColors();
  const { t } = useTranslation();
  const { width: screenWidth, height: screenHeight } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const styles = useMemo(
    () => createStyles(colors, isDark ?? resolvedMode === 'dark'),
    [colors, isDark, resolvedMode],
  );

  const canvasRef = useRef<ColoringCanvasRef>(null);
  const loadRequestRef = useRef(0);
  const [selectedPageId, setSelectedPageId] = useState<ColoringPageId | null>(null);
  const [savedHistory, setSavedHistory] = useState<ColoringHistoryEntry[]>([]);
  const [loadVersion, setLoadVersion] = useState(0);
  const [isLoadingPage, setIsLoadingPage] = useState(false);
  const [canClear, setCanClear] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [showSaveNotice, setShowSaveNotice] = useState(false);
  const [startedPages, setStartedPages] = useState<ReadonlySet<ColoringPageId>>(new Set());

  const selectedPageIdRef = useRef<ColoringPageId | null>(selectedPageId);
  selectedPageIdRef.current = selectedPageId;

  const activePage = selectedPageId ? COLORING_PAGE_BY_ID[selectedPageId] : null;
  const isWideGallery = screenWidth >= 640;

  const canvasSize = useMemo(() => {
    const width = Math.min(screenWidth, 760) - LAYOUT_PADDING;
    const toolbar = width >= 560 ? TOOLBAR_WIDE : TOOLBAR_COMPACT;
    const height = screenHeight - insets.top - insets.bottom - CHROME_HEIGHT - toolbar;
    return { width, height: Math.max(200, height) };
  }, [screenWidth, screenHeight, insets.top, insets.bottom]);

  useEffect(() => {
    let active = true;
    void Promise.all(
      COLORING_PAGES.map(async (page) =>
        (await AsyncStorage.getItem(coloringPageStorageKey(page.id))) ? page.id : null,
      ),
    )
      .then((entries) => {
        if (active) setStartedPages(new Set(entries.filter((id): id is ColoringPageId => !!id)));
      })
      .catch(() => {
        // Ignore storage read errors when building gallery badges.
      });
    return () => {
      active = false;
    };
  }, []);

  const handleSaveError = useCallback((error: unknown) => {
    console.warn('Error saving drawing:', error);
    setShowSaveNotice(true);
  }, []);
  const handleSaveSuccess = useCallback(() => setShowSaveNotice(false), []);

  const { scheduleSave, flushPendingSave } = useDebouncedDrawingSave<ColoringHistoryEntry>({
    storageKey: coloringPageStorageKey(selectedPageId ?? 'butterfly'),
    debounceMs: DEFAULT_DRAWING_SAVE_DEBOUNCE_MS,
    serialize: serializeColoringHistory,
    onError: handleSaveError,
    onSuccess: handleSaveSuccess,
  });

  const flushLatestHistory = useCallback(async () => {
    const pageId = selectedPageIdRef.current;
    if (!pageId) return;
    scheduleSave(canvasRef.current?.getHistory() ?? [], coloringPageStorageKey(pageId));
    await flushPendingSave();
  }, [flushPendingSave, scheduleSave]);

  useSaveOnExit(navigation, flushLatestHistory);

  const handleHistoryChange = useCallback(
    (history: ColoringHistoryEntry[]) => {
      const pageId = selectedPageIdRef.current;
      if (!pageId) return;
      const hasProgress = history.length > 0;
      setCanClear(hasProgress);
      setStartedPages((prev) => {
        if (prev.has(pageId) === hasProgress) return prev;
        const next = new Set(prev);
        if (hasProgress) next.add(pageId);
        else next.delete(pageId);
        return next;
      });
      scheduleSave(history, coloringPageStorageKey(pageId));
    },
    [scheduleSave],
  );

  const handleSelectPage = useCallback(
    async (pageId: ColoringPageId) => {
      await flushLatestHistory();
      const requestId = ++loadRequestRef.current;
      setSelectedPageId(pageId);
      setIsLoadingPage(true);

      const storageKey = coloringPageStorageKey(pageId);
      let loaded: ColoringHistoryEntry[] = [];
      try {
        const saved = await AsyncStorage.getItem(storageKey);
        if (saved) {
          const parsed = sanitizeColoringHistory(JSON.parse(saved), pageId);
          if (parsed === null) await AsyncStorage.removeItem(storageKey);
          else loaded = parsed;
        }
      } catch (error) {
        console.warn('Error loading saved drawing:', error);
        await AsyncStorage.removeItem(storageKey);
      }

      if (loadRequestRef.current !== requestId) return;
      setSavedHistory(loaded);
      setLoadVersion((prev) => prev + 1);
      setCanClear(loaded.length > 0);
      setIsLoadingPage(false);
    },
    [flushLatestHistory],
  );

  const handleOpenGallery = useCallback(async () => {
    await flushLatestHistory();
    setConfirmClear(false);
    setSelectedPageId(null);
  }, [flushLatestHistory]);

  const handleHomePress = async () => {
    await flushLatestHistory();
    navigation.goBack();
  };

  const renderMore = (close: () => void) =>
    confirmClear ? (
      <>
        <Text accessibilityRole='header' style={[TypeStyle.title, { color: colors.text }]}>
          {t('games.coloringIn.clearTitle')}
        </Text>
        <Text style={[TypeStyle.body, { color: colors.text }]}>
          {t('games.coloringIn.clearConfirmMessage')}
        </Text>
        <AppButton
          icon='back'
          label={t('common.cancel')}
          variant='ghost'
          onPress={() => setConfirmClear(false)}
          testID='clear-confirm-cancel'
        />
        <AppButton
          label={t('games.drawing.clearConfirm')}
          icon='bin'
          variant='danger'
          testID='clear-confirm-accept'
          onPress={() => {
            canvasRef.current?.clear();
            close();
          }}
        />
      </>
    ) : (
      <AppButton
        label={t('games.drawing.tools.clear')}
        accessibilityLabel={t('games.drawing.clearCanvas')}
        disabledLabel={t('games.drawing.clearUnavailable')}
        icon='bin'
        variant='danger'
        disabled={!canClear}
        onPress={() => setConfirmClear(true)}
        testID='clear-drawing-button'
      />
    );

  return (
    <GameShell
      title={t('games.coloringIn.title')}
      onHome={handleHomePress}
      stageStyle={activePage ? { padding: 2 } : undefined}
      onMoreClose={() => setConfirmClear(false)}
      actions={
        activePage ? (
          <AppButton
            icon='pages'
            label={t('games.coloringIn.choosePage')}
            variant='secondary'
            size='sm'
            onPress={() => void handleOpenGallery()}
            testID='coloring-choose-page-button'
          />
        ) : undefined
      }
      more={activePage ? renderMore : undefined}
    >
      <View style={styles.content}>
        {showSaveNotice && (
          <Text
            testID='drawing-save-notice'
            accessibilityRole='alert'
            accessibilityLiveRegion='polite'
            style={styles.saveNotice}
          >
            {t('games.drawing.saveError')}
          </Text>
        )}

        {!activePage ? (
          <View style={styles.galleryGrid} testID='coloring-page-gallery'>
            {COLORING_PAGES.map((page) => {
              const label = t(PAGE_NAME_KEYS[page.id]);
              const isStarted = startedPages.has(page.id);
              return (
                <TouchableOpacity
                  key={page.id}
                  testID={`coloring-page-option-${page.id}`}
                  style={[
                    styles.pageCard,
                    isWideGallery ? styles.pageCardWide : styles.pageCardNarrow,
                  ]}
                  onPress={() => void handleSelectPage(page.id)}
                  accessibilityRole='button'
                  accessibilityLabel={
                    isStarted ? t('games.coloringIn.pageInProgressLabel', { page: label }) : label
                  }
                  accessibilityHint={t('games.coloringIn.choosePageHint')}
                >
                  <View style={styles.thumbnailFrame}>
                    <Image
                      source={page.overlay}
                      style={styles.thumbnail}
                      resizeMode='contain'
                      fadeDuration={0}
                      accessible={false}
                    />
                    {isStarted && (
                      <View
                        style={styles.startedPill}
                        testID={`coloring-page-started-${page.id}`}
                        accessible={false}
                      >
                        <ControlIcon
                          name='check'
                          color={colors.mossInk ?? colors.sageInk ?? colors.text}
                          size={16}
                          strokeWidth={2.4}
                        />
                      </View>
                    )}
                  </View>
                  <Text style={styles.pageLabel} numberOfLines={1}>
                    {label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        ) : isLoadingPage ? (
          <View style={[styles.loadingContainer, canvasSize]}>
            <Text style={styles.loadingText}>{t('common.loading')}</Text>
          </View>
        ) : (
          <ColoringCanvas
            key={`coloring-${activePage.id}-${loadVersion}`}
            ref={canvasRef}
            page={activePage}
            width={canvasSize.width}
            height={canvasSize.height}
            bottomInset={insets.bottom}
            initialHistory={savedHistory}
            onHistoryChange={handleHistoryChange}
          />
        )}
      </View>
    </GameShell>
  );
};

const createStyles = (colors: ThemeColors, isDark: boolean) =>
  StyleSheet.create({
    content: { flex: 1, alignItems: 'center', justifyContent: 'flex-start', width: '100%' },
    loadingContainer: { justifyContent: 'center', alignItems: 'center' },
    loadingText: { ...TypeStyle.body, color: colors.text },
    saveNotice: {
      ...TypeStyle.helper,
      color: colors.textLight,
      textAlign: 'center',
      marginBottom: Space.sm,
    },
    galleryGrid: {
      width: '100%',
      flexDirection: 'row',
      flexWrap: 'wrap',
      justifyContent: 'space-between',
      rowGap: Space.md,
      paddingVertical: Space.xs,
    },
    pageCard: {
      backgroundColor: colors.surface,
      borderRadius: Radius.card,
      borderWidth: 1.5,
      borderColor: colors.line ?? colors.border,
      borderBottomWidth: Lip.width,
      borderBottomColor: colors.lip ?? colors.border,
      padding: Space.sm,
      alignItems: 'center',
      gap: Space.sm,
    },
    pageCardNarrow: { width: '48.5%' },
    pageCardWide: { width: '23.5%' },
    thumbnailFrame: {
      position: 'relative',
      width: '100%',
      aspectRatio: 1,
      borderRadius: Radius.control,
      borderWidth: 1.5,
      borderColor: colors.line ?? colors.border,
      backgroundColor: isDark ? COLORING_PAPER_DARK : COLORING_PAPER_LIGHT,
      padding: Space.sm,
      alignItems: 'center',
      justifyContent: 'center',
      overflow: 'hidden',
    },
    thumbnail: { width: '100%', height: '100%' },
    startedPill: {
      position: 'absolute',
      top: Space.xs,
      right: Space.xs,
      minWidth: 28,
      height: 28,
      paddingHorizontal: Space.xs,
      borderRadius: Radius.full,
      backgroundColor: colors.moss ?? colors.sage ?? colors.success,
      borderWidth: 1.5,
      borderColor: colors.mossInk ?? colors.sageInk ?? colors.text,
      alignItems: 'center',
      justifyContent: 'center',
    },
    pageLabel: { ...TypeStyle.label, fontSize: 15, color: colors.text, textAlign: 'center' },
  });
