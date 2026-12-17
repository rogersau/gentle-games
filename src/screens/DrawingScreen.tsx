import React, { useMemo, useRef, useState, useEffect, useCallback } from 'react';
import { View, Text, StyleSheet, useWindowDimensions, BackHandler } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { DrawingCanvas, DrawingCanvasRef, HistoryEntry } from '../components/DrawingCanvas';
import { ColoringCanvas, ColoringCanvasRef } from '../components/ColoringCanvas';
import { ColoringPagePickerModal } from '../components/ColoringPagePickerModal';
import { COLORING_PAGE_BY_ID, ColoringPageId } from '../assets/coloring-pages';
import { ThemeColors } from '../types';
import { useThemeColors } from '../utils/theme';
import { AppScreen, AppButton } from '../ui/components';
import { GameShell } from '../ui/components/GameShell';
import type { TranslationKey } from '../i18n/types';
import { Space, TypeStyle } from '../ui/tokens';
import {
  DEFAULT_DRAWING_SAVE_DEBOUNCE_MS,
  useDebouncedDrawingSave,
} from './useDebouncedDrawingSave';
import { useMochi } from '../hooks/useMochi';
import { useSettings } from '../context/SettingsContext';
import { sanitizeDrawingHistory } from '../utils/drawingPersistence';
import {
  ColoringHistoryEntry,
  coloringPageStorageKey,
  sanitizeColoringHistory,
  serializeColoringHistory,
} from '../utils/coloringLogic';

const DRAWING_STORAGE_KEY = '@gentle_match_saved_drawing';
export const DRAWING_HEADER_HEIGHT = 68;
export const DRAWING_TOOLBAR_HEIGHT = 304;
export const DRAWING_LAYOUT_PADDING = 32;
export const DRAWING_SHELL_CHROME_HEIGHT = 120;
export const DRAWING_SAVE_DEBOUNCE_MS = DEFAULT_DRAWING_SAVE_DEBOUNCE_MS;

type DrawingMode = 'free' | 'coloring';

export const DrawingScreen: React.FC = () => {
  const navigation = useNavigation();
  const { colors } = useThemeColors();
  const { t } = useTranslation();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const { width: screenWidth, height: screenHeight } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const canvasRef = useRef<DrawingCanvasRef>(null);
  const coloringCanvasRef = useRef<ColoringCanvasRef>(null);
  const allowNextBeforeRemoveRef = useRef(false);
  const hasShownWelcomeMochiRef = useRef(false);
  const hasStartedSavedCheckRef = useRef(false);
  const latestFreeHistoryRef = useRef<HistoryEntry[]>([]);
  const pageLoadRequestRef = useRef(0);

  const { settings } = useSettings();
  const { showMochi } = useMochi();

  const [mode, setMode] = useState<DrawingMode>('free');
  const [selectedPageId, setSelectedPageId] = useState<ColoringPageId>('butterfly');
  const [showPagePicker, setShowPagePicker] = useState(false);
  const [promptKey, setPromptKey] = useState<TranslationKey>('games.drawing.instruction');
  const [canClear, setCanClear] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [savedHistory, setSavedHistory] = useState<HistoryEntry[]>([]);
  const [savedColoringHistory, setSavedColoringHistory] = useState<ColoringHistoryEntry[]>([]);
  const [coloringLoadVersion, setColoringLoadVersion] = useState(0);
  const [hasCheckedSaved, setHasCheckedSaved] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingPage, setIsLoadingPage] = useState(false);
  const [showSaveNotice, setShowSaveNotice] = useState(false);

  const activePage = COLORING_PAGE_BY_ID[selectedPageId];

  const canvasDimensions = useMemo(() => {
    const availableWidth = Math.min(screenWidth, 760) - DRAWING_LAYOUT_PADDING;
    const availableHeight =
      screenHeight -
      insets.top -
      insets.bottom -
      DRAWING_HEADER_HEIGHT -
      DRAWING_SHELL_CHROME_HEIGHT -
      DRAWING_TOOLBAR_HEIGHT -
      DRAWING_LAYOUT_PADDING;

    // The larger toolbar must not hide marks in drawings saved with a taller canvas.
    const savedContentHeight =
      mode === 'free'
        ? savedHistory.reduce((bottom, entry) => {
            if (entry.kind === 'shape')
              return Math.max(bottom, entry.y + entry.size / 2 + Space.sm);
            return entry.points.reduce(
              (edge, point) => Math.max(edge, point.y + entry.width / 2 + Space.sm),
              bottom,
            );
          }, 0)
        : 0;

    return {
      width: availableWidth,
      height: Math.max(160, availableHeight, savedContentHeight),
    };
  }, [screenWidth, screenHeight, insets.top, insets.bottom, savedHistory, mode]);

  useEffect(() => {
    if (hasStartedSavedCheckRef.current) {
      return;
    }

    hasStartedSavedCheckRef.current = true;

    const checkSavedDrawing = async () => {
      try {
        const saved = await AsyncStorage.getItem(DRAWING_STORAGE_KEY);
        if (saved) {
          const parsed = sanitizeDrawingHistory(JSON.parse(saved));
          if (parsed === null) {
            await AsyncStorage.removeItem(DRAWING_STORAGE_KEY);
          } else if (parsed.length > 0) {
            latestFreeHistoryRef.current = parsed;
            setSavedHistory(parsed);
            if (settings.showMochiInGames && !hasShownWelcomeMochiRef.current) {
              hasShownWelcomeMochiRef.current = true;
              const phrases = t('mascot.drawingWelcomePhrases', {
                returnObjects: true,
              }) as string[];
              const phrase = phrases[Math.floor(Math.random() * phrases.length)];
              showMochi(phrase, 'happy');
            }
          }
        }
      } catch (error) {
        console.warn('Error loading saved drawing:', error);
        await AsyncStorage.removeItem(DRAWING_STORAGE_KEY);
      } finally {
        setHasCheckedSaved(true);
        setIsLoading(false);
      }
    };

    checkSavedDrawing();
  }, [settings.showMochiInGames, showMochi, t]);

  const handleSaveError = useCallback((error: unknown) => {
    console.warn('Error saving drawing:', error);
    setShowSaveNotice(true);
  }, []);

  const handleSaveSuccess = useCallback(() => {
    setShowSaveNotice(false);
  }, []);

  const { scheduleSave, flushPendingSave } = useDebouncedDrawingSave({
    storageKey: DRAWING_STORAGE_KEY,
    debounceMs: DRAWING_SAVE_DEBOUNCE_MS,
    onError: handleSaveError,
    onSuccess: handleSaveSuccess,
  });

  const { scheduleSave: scheduleColoringSave, flushPendingSave: flushPendingColoringSave } =
    useDebouncedDrawingSave<ColoringHistoryEntry>({
      storageKey: coloringPageStorageKey(selectedPageId),
      debounceMs: DRAWING_SAVE_DEBOUNCE_MS,
      serialize: serializeColoringHistory,
      onError: handleSaveError,
      onSuccess: handleSaveSuccess,
    });

  const modeRef = useRef<DrawingMode>(mode);
  modeRef.current = mode;
  const selectedPageIdRef = useRef<ColoringPageId>(selectedPageId);
  selectedPageIdRef.current = selectedPageId;

  const flushLatestHistory = useCallback(async () => {
    if (modeRef.current === 'coloring') {
      const latestColoring = coloringCanvasRef.current?.getHistory() ?? [];
      scheduleColoringSave(latestColoring, coloringPageStorageKey(selectedPageIdRef.current));
      await flushPendingColoringSave();
      return;
    }

    const latestHistory = canvasRef.current?.getHistory() ?? [];
    latestFreeHistoryRef.current = latestHistory;
    scheduleSave(latestHistory);
    await flushPendingSave();
  }, [flushPendingColoringSave, flushPendingSave, scheduleColoringSave, scheduleSave]);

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
    (history: HistoryEntry[]) => {
      latestFreeHistoryRef.current = history;
      if (modeRef.current === 'free') {
        setCanClear(history.length > 0);
      }
      scheduleSave(history);
    },
    [scheduleSave],
  );

  const handleColoringHistoryChange = useCallback(
    (history: ColoringHistoryEntry[]) => {
      if (modeRef.current === 'coloring') {
        setCanClear(history.length > 0);
      }
      scheduleColoringSave(history, coloringPageStorageKey(selectedPageIdRef.current));
    },
    [scheduleColoringSave],
  );

  const handleSelectColoringPage = useCallback(
    async (pageId: ColoringPageId) => {
      setShowPagePicker(false);
      await flushLatestHistory();

      const requestId = ++pageLoadRequestRef.current;
      setSelectedPageId(pageId);
      setMode('coloring');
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
      setSavedColoringHistory(loadedHistory);
      setColoringLoadVersion((prev) => prev + 1);
      setCanClear(loadedHistory.length > 0);
      setIsLoadingPage(false);
    },
    [flushLatestHistory],
  );

  const handleSwitchToFreeDraw = useCallback(async () => {
    await flushLatestHistory();
    setSavedHistory(latestFreeHistoryRef.current);
    setCanClear(latestFreeHistoryRef.current.length > 0);
    setMode('free');
  }, [flushLatestHistory]);

  const handleBackPress = async () => {
    await flushLatestHistory();
    navigation.goBack();
  };

  if (isLoading) {
    return (
      <AppScreen>
        <View style={styles.loadingContainer}>
          <Text style={styles.loadingText}>{t('common.loading')}</Text>
        </View>
      </AppScreen>
    );
  }

  return (
    <GameShell
      title={t(mode === 'coloring' ? 'games.drawing.coloring.title' : 'games.drawing.title')}
      prompt={t(promptKey)}
      onHome={handleBackPress}
      stageStyle={{ padding: 2 }}
      onMoreClose={() => setConfirmClear(false)}
      actions={
        mode === 'coloring' ? (
          <>
            <AppButton
              icon='pages'
              label={t('games.drawing.coloring.choosePage')}
              variant='secondary'
              size='sm'
              onPress={() => setShowPagePicker(true)}
              testID='open-coloring-pages-button'
            />
            <AppButton
              icon='back'
              label={t('games.drawing.coloring.freeDraw')}
              variant='ghost'
              size='sm'
              onPress={() => void handleSwitchToFreeDraw()}
              testID='switch-to-free-draw-button'
            />
          </>
        ) : (
          <AppButton
            icon='pages'
            label={t('games.drawing.coloring.openColoring')}
            variant='secondary'
            size='sm'
            onPress={() => setShowPagePicker(true)}
            testID='open-coloring-pages-button'
          />
        )
      }
      more={(close) =>
        confirmClear ? (
          <>
            <Text accessibilityRole='header' style={[TypeStyle.title, { color: colors.text }]}>
              {t(
                mode === 'coloring'
                  ? 'games.drawing.coloring.clearTitle'
                  : 'games.drawing.clearTitle',
              )}
            </Text>
            <Text style={[TypeStyle.body, { color: colors.text }]}>
              {t(
                mode === 'coloring'
                  ? 'games.drawing.coloring.clearConfirmMessage'
                  : 'games.drawing.clearConfirmMessage',
              )}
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
                if (mode === 'coloring') {
                  coloringCanvasRef.current?.clear();
                } else {
                  canvasRef.current?.clear();
                }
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
        {hasCheckedSaved && mode === 'free' && (
          <DrawingCanvas
            key={`canvas-${savedHistory.length}`}
            ref={canvasRef}
            width={canvasDimensions.width}
            height={canvasDimensions.height}
            canvasBackgroundColor={colors.surfaceGame}
            bottomInset={insets.bottom}
            initialHistory={savedHistory}
            onHistoryChange={handleHistoryChange}
            onInstructionChange={setPromptKey}
            hideClear
          />
        )}
        {mode === 'coloring' &&
          (isLoadingPage ? (
            <View
              style={[
                styles.loadingPageContainer,
                { width: canvasDimensions.width, height: canvasDimensions.height },
              ]}
            >
              <Text style={styles.loadingText}>{t('common.loading')}</Text>
            </View>
          ) : (
            <ColoringCanvas
              key={`coloring-${selectedPageId}-${coloringLoadVersion}`}
              ref={coloringCanvasRef}
              page={activePage}
              width={canvasDimensions.width}
              height={canvasDimensions.height}
              bottomInset={insets.bottom}
              initialHistory={savedColoringHistory}
              onHistoryChange={handleColoringHistoryChange}
              onInstructionChange={setPromptKey}
            />
          ))}
      </View>

      <ColoringPagePickerModal
        visible={showPagePicker}
        selectedPageId={mode === 'coloring' ? selectedPageId : null}
        onSelectPage={(pageId) => void handleSelectColoringPage(pageId)}
        onClose={() => setShowPagePicker(false)}
      />
    </GameShell>
  );
};

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    loadingContainer: {
      flex: 1,
      justifyContent: 'center',
      alignItems: 'center',
    },
    loadingPageContainer: {
      justifyContent: 'center',
      alignItems: 'center',
    },
    loadingText: {
      ...TypeStyle.body,
      color: colors.text,
    },
    content: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'flex-start',
      width: '100%',
    },
    saveNotice: {
      ...TypeStyle.body,
      color: colors.textLight,
      textAlign: 'center',
      marginBottom: Space.sm,
    },
  });
