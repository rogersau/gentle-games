import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BackHandler,
  Image,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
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
  ColoringHistoryEntry,
  coloringPageStorageKey,
  sanitizeColoringHistory,
  serializeColoringHistory,
} from '../utils/coloringLogic';
import { useThemeColors } from '../utils/theme';
import {
  DEFAULT_DRAWING_SAVE_DEBOUNCE_MS,
  useDebouncedDrawingSave,
} from './useDebouncedDrawingSave';

const COLORING_HEADER_HEIGHT = 68;
const COLORING_SHELL_CHROME_HEIGHT = 120;
const COLORING_LAYOUT_PADDING = 32;
const COLORING_TOOLBAR_HEIGHT_WIDE = 156;
const COLORING_TOOLBAR_HEIGHT_COMPACT = 252;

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

  const coloringCanvasRef = useRef<ColoringCanvasRef>(null);
  const allowNextBeforeRemoveRef = useRef(false);
  const pageLoadRequestRef = useRef(0);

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

  const canvasDimensions = useMemo(() => {
    const availableWidth = Math.min(screenWidth, 760) - COLORING_LAYOUT_PADDING;
    const toolbarHeight =
      availableWidth >= 560 ? COLORING_TOOLBAR_HEIGHT_WIDE : COLORING_TOOLBAR_HEIGHT_COMPACT;
    const availableHeight =
      screenHeight -
      insets.top -
      insets.bottom -
      COLORING_HEADER_HEIGHT -
      COLORING_SHELL_CHROME_HEIGHT -
      toolbarHeight -
      COLORING_LAYOUT_PADDING;

    return {
      width: availableWidth,
      height: Math.max(200, availableHeight),
    };
  }, [screenWidth, screenHeight, insets.top, insets.bottom]);

  // Check which pages have saved colouring progress so the gallery shows a subtle saved cue.
  useEffect(() => {
    let active = true;
    const checkStartedPages = async () => {
      try {
        const entries = await Promise.all(
          COLORING_PAGES.map(async (page) => {
            const raw = await AsyncStorage.getItem(coloringPageStorageKey(page.id));
            return raw ? page.id : null;
          }),
        );
        if (!active) return;
        setStartedPages(new Set(entries.filter((id): id is ColoringPageId => id !== null)));
      } catch {
        // Ignore storage read errors when building gallery badges.
      }
    };
    void checkStartedPages();
    return () => {
      active = false;
    };
  }, []);

  const handleSaveError = useCallback((error: unknown) => {
    console.warn('Error saving drawing:', error);
    setShowSaveNotice(true);
  }, []);

  const handleSaveSuccess = useCallback(() => {
    setShowSaveNotice(false);
  }, []);

  const { scheduleSave, flushPendingSave } = useDebouncedDrawingSave<ColoringHistoryEntry>({
    storageKey: coloringPageStorageKey(selectedPageId ?? 'butterfly'),
    debounceMs: DEFAULT_DRAWING_SAVE_DEBOUNCE_MS,
    serialize: serializeColoringHistory,
    onError: handleSaveError,
    onSuccess: handleSaveSuccess,
  });

  const flushLatestHistory = useCallback(async () => {
    const currentPageId = selectedPageIdRef.current;
    if (!currentPageId) return;
    const latestHistory = coloringCanvasRef.current?.getHistory() ?? [];
    scheduleSave(latestHistory, coloringPageStorageKey(currentPageId));
    await flushPendingSave();
  }, [flushPendingSave, scheduleSave]);

  useEffect(() => {
    const backHandler = BackHandler.addEventListener('hardwareBackPress', () => false);
    return () => backHandler.remove();
  }, []);

  useEffect(() => {
    const unsubscribe = navigation.addListener('beforeRemove', async (e) => {
      if (allowNextBeforeRemoveRef.current) {
        allowNextBeforeRemoveRef.current = false;
        return;
      }

      e.preventDefault();
      await flushLatestHistory();
      allowNextBeforeRemoveRef.current = true;
      navigation.dispatch(e.data.action);
    });
    return unsubscribe;
  }, [flushLatestHistory, navigation]);

  const handleHistoryChange = useCallback(
    (history: ColoringHistoryEntry[]) => {
      const currentPageId = selectedPageIdRef.current;
      if (!currentPageId) return;
      setCanClear(history.length > 0);
      setStartedPages((prev) => {
        const hasProgress = history.length > 0;
        if (prev.has(currentPageId) === hasProgress) return prev;
        const next = new Set(prev);
        if (hasProgress) {
          next.add(currentPageId);
        } else {
          next.delete(currentPageId);
        }
        return next;
      });
      scheduleSave(history, coloringPageStorageKey(currentPageId));
    },
    [scheduleSave],
  );

  const handleSelectPage = useCallback(
    async (pageId: ColoringPageId) => {
      await flushLatestHistory();
      const requestId = ++pageLoadRequestRef.current;
      setSelectedPageId(pageId);
      setIsLoadingPage(true);

      const storageKey = coloringPageStorageKey(pageId);
      let loadedHistory: ColoringHistoryEntry[] = [];
      try {
        const saved = await AsyncStorage.getItem(storageKey);
        if (saved) {
          const parsed = sanitizeColoringHistory(JSON.parse(saved), pageId);
          if (parsed === null) {
            await AsyncStorage.removeItem(storageKey);
          } else {
            loadedHistory = parsed;
          }
        }
      } catch (error) {
        console.warn('Error loading saved drawing:', error);
        await AsyncStorage.removeItem(storageKey);
      }

      if (pageLoadRequestRef.current !== requestId) return;
      setSavedHistory(loadedHistory);
      setLoadVersion((prev) => prev + 1);
      setCanClear(loadedHistory.length > 0);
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
      more={
        activePage
          ? (close) =>
              confirmClear ? (
                <>
                  <Text
                    accessibilityRole='header'
                    style={[TypeStyle.title, { color: colors.text }]}
                  >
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
                      coloringCanvasRef.current?.clear();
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
              )
          : undefined
      }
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
          <View
            style={[
              styles.loadingContainer,
              { width: canvasDimensions.width, height: canvasDimensions.height },
            ]}
          >
            <Text style={styles.loadingText}>{t('common.loading')}</Text>
          </View>
        ) : (
          <ColoringCanvas
            key={`coloring-${activePage.id}-${loadVersion}`}
            ref={coloringCanvasRef}
            page={activePage}
            width={canvasDimensions.width}
            height={canvasDimensions.height}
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
    content: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'flex-start',
      width: '100%',
    },
    loadingContainer: {
      justifyContent: 'center',
      alignItems: 'center',
    },
    loadingText: {
      ...TypeStyle.body,
      color: colors.text,
    },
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
    // Each page is a paper sheet resting on the table: hairline edge and a solid tonal lip.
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
    pageCardNarrow: {
      width: '48.5%',
    },
    pageCardWide: {
      width: '23.5%',
    },
    // A warm, near-white paper inset so the line art reads clearly (dimmed paper in Dusk).
    thumbnailFrame: {
      position: 'relative',
      width: '100%',
      aspectRatio: 1,
      borderRadius: Radius.control,
      borderWidth: 1.5,
      borderColor: colors.line ?? colors.border,
      backgroundColor: isDark ? '#D8D3C8' : '#FCFBF8',
      padding: Space.sm,
      alignItems: 'center',
      justifyContent: 'center',
      overflow: 'hidden',
    },
    thumbnail: {
      width: '100%',
      height: '100%',
    },
    // Calm moss "in progress" pill with a moss-ink tick.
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
    pageLabel: {
      ...TypeStyle.label,
      fontSize: 15,
      color: colors.text,
      textAlign: 'center',
    },
  });
