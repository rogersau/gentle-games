import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import Svg, { Line, Path } from 'react-native-svg';
import { PaperWorldBoard } from '../components/PaperWorldBoard';
import { useSettings } from '../context/SettingsContext';
import type { TranslationKey } from '../i18n/types';
import { AppButton, AppScreen, SegmentedControl } from '../ui/components';
import { ControlIcon } from '../ui/components/ControlIcon';
import { GamePicture } from '../ui/components/GamePicture';
import { GameShell } from '../ui/components/GameShell';
import { calculateGameBoardSize, useMeasuredGameViewport } from '../ui/gameLayout';
import { HitTarget, Lip, Radius, Space, TypeStyle, tonalLip } from '../ui/tokens';
import {
  addStickerToScene,
  clearSceneStickers,
  createStarterPaperWorldScene,
  getNextBackdrop,
  MAX_PAPER_STICKERS,
  MAX_PAPER_UNDO_STEPS,
  moveStickerInScene,
  PAPER_BACKDROPS,
  PAPER_STICKER_CATEGORIES,
  PAPER_STICKER_SIZES,
  removeStickerFromScene,
  resizeStickerInScene,
  setSceneBackdrop,
  toggleFlipStickerInScene,
  type PaperBackdropId,
  type PaperSticker,
  type PaperStickerCategoryId,
  type PaperStickerSize,
  type PaperWorldScene,
} from '../utils/paperWorldLogic';
import { loadPaperWorldScene, savePaperWorldScene } from '../utils/paperWorldPersistence';
import { playFlipSound } from '../utils/sounds';
import { useReducedMotion, useThemeColors } from '../utils/theme';

export const PAPER_WORLD_SAVE_DEBOUNCE_MS = 300;

type SaveStatus = 'idle' | 'saving' | 'saved' | 'error';

const FlipGlyph: React.FC<{ color: string; size?: number }> = ({ color, size = 18 }) => (
  <Svg width={size} height={size} viewBox='0 0 24 24' aria-hidden accessible={false}>
    <Line
      x1='12'
      y1='4'
      x2='12'
      y2='20'
      stroke={color}
      strokeWidth='1.8'
      strokeLinecap='round'
      strokeDasharray='2 2.5'
    />
    <Path
      d='M9 7L4 12l5 5Z M15 7l5 5-5 5Z'
      fill='none'
      stroke={color}
      strokeWidth='1.8'
      strokeLinecap='round'
      strokeLinejoin='round'
    />
  </Svg>
);

export const PaperWorldScreen: React.FC = () => {
  const navigation = useNavigation();
  const { t } = useTranslation();
  const { colors } = useThemeColors();
  const { settings } = useSettings();
  const reducedMotion = useReducedMotion();
  const { viewport, onLayout } = useMeasuredGameViewport();

  const [isLoading, setIsLoading] = useState(true);
  const [scene, setScene] = useState<PaperWorldScene>(() => createStarterPaperWorldScene());
  const [undoStack, setUndoStack] = useState<PaperWorldScene[]>([]);
  const [selectedStickerId, setSelectedStickerId] = useState<string | null>(null);
  const [activeCategory, setActiveCategory] = useState<PaperStickerCategoryId>('animals');
  const [confirmClear, setConfirmClear] = useState(false);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('idle');

  const sceneRef = useRef(scene);
  sceneRef.current = scene;

  const undoStackRef = useRef(undoStack);
  undoStackRef.current = undoStack;

  const mountedRef = useRef(true);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingSaveRef = useRef<{ scene: PaperWorldScene; generation: number } | null>(null);
  const saveGenerationRef = useRef(0);
  const writeQueueRef = useRef<Promise<void>>(Promise.resolve());
  const allowNextBeforeRemoveRef = useRef(false);

  const boardSize = useMemo(
    () =>
      calculateGameBoardSize(viewport, {
        horizontalPadding: Space.md * 2 + Space.base * 2 + 6,
        verticalReserve: 300,
        compactMinHeight: 220,
        maxHeightRatio: 0.48,
      }),
    [viewport],
  );

  const flushPendingSave = useCallback(async () => {
    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    const pending = pendingSaveRef.current;
    pendingSaveRef.current = null;
    if (!pending) {
      await writeQueueRef.current;
      return;
    }

    writeQueueRef.current = writeQueueRef.current
      .catch(() => undefined)
      .then(async () => {
        try {
          await savePaperWorldScene(pending.scene);
          if (mountedRef.current && saveGenerationRef.current === pending.generation) {
            setSaveStatus('saved');
          }
        } catch (error) {
          console.warn('Error saving Paper World scene:', error);
          if (mountedRef.current) {
            setSaveStatus('error');
          }
        }
      });

    await writeQueueRef.current;
  }, []);

  const scheduleSave = useCallback(
    (nextScene: PaperWorldScene) => {
      const generation = ++saveGenerationRef.current;
      pendingSaveRef.current = { scene: nextScene, generation };
      if (mountedRef.current) {
        setSaveStatus('saving');
      }
      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current);
      }
      saveTimerRef.current = setTimeout(() => {
        void flushPendingSave();
      }, PAPER_WORLD_SAVE_DEBOUNCE_MS);
    },
    [flushPendingSave],
  );

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      void flushPendingSave();
    };
  }, [flushPendingSave]);

  useEffect(() => {
    let active = true;
    void loadPaperWorldScene().then((saved) => {
      if (!active) return;
      const initial = saved ?? createStarterPaperWorldScene();
      sceneRef.current = initial;
      setScene(initial);
      setIsLoading(false);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (typeof navigation.addListener !== 'function') return undefined;
    return navigation.addListener('beforeRemove', async (event) => {
      if (allowNextBeforeRemoveRef.current) {
        allowNextBeforeRemoveRef.current = false;
        return;
      }
      event.preventDefault();
      await flushPendingSave();
      allowNextBeforeRemoveRef.current = true;
      navigation.dispatch(event.data.action);
    });
  }, [flushPendingSave, navigation]);

  const commitScene = useCallback(
    (nextScene: PaperWorldScene) => {
      const previous = sceneRef.current;
      const nextStack = [...undoStackRef.current.slice(-(MAX_PAPER_UNDO_STEPS - 1)), previous];
      undoStackRef.current = nextStack;
      sceneRef.current = nextScene;
      setUndoStack(nextStack);
      setScene(nextScene);
      scheduleSave(nextScene);
    },
    [scheduleSave],
  );

  const getPictureName = useCallback(
    (picture: string): string => t(`games.memorySnap.cardValues.${picture}` as TranslationKey),
    [t],
  );

  const handleBackPress = useCallback(async () => {
    await flushPendingSave();
    navigation.goBack();
  }, [flushPendingSave, navigation]);

  const handleAddSticker = useCallback(
    (picture: string) => {
      const { scene: nextScene, added } = addStickerToScene(sceneRef.current, picture);
      if (!added) return;
      commitScene(nextScene);
      setSelectedStickerId(added.id);
      void playFlipSound(settings);
    },
    [commitScene, settings],
  );

  const handleSelectSticker = useCallback(
    (stickerId: string) => {
      setSelectedStickerId(stickerId);
      void playFlipSound(settings);
    },
    [settings],
  );

  const handleMoveSticker = useCallback(
    (stickerId: string, x: number, y: number) => {
      const cur = sceneRef.current;
      const currentSticker = cur.stickers.find((item) => item.id === stickerId);
      if (!currentSticker) return;
      const nextScene = moveStickerInScene(cur, stickerId, x, y, boardSize.width, boardSize.height);
      const movedSticker = nextScene.stickers.find((item) => item.id === stickerId);
      if (
        movedSticker &&
        movedSticker.x === currentSticker.x &&
        movedSticker.y === currentSticker.y
      ) {
        return;
      }
      commitScene(nextScene);
      void playFlipSound(settings);
    },
    [boardSize.height, boardSize.width, commitScene, settings],
  );

  const handleResizeSticker = useCallback(
    (size: PaperStickerSize) => {
      if (!selectedStickerId) return;
      const current = sceneRef.current.stickers.find((item) => item.id === selectedStickerId);
      if (!current || current.size === size) return;
      commitScene(resizeStickerInScene(sceneRef.current, selectedStickerId, size));
      void playFlipSound(settings);
    },
    [commitScene, selectedStickerId, settings],
  );

  const handleFlipSticker = useCallback(() => {
    if (!selectedStickerId) return;
    commitScene(toggleFlipStickerInScene(sceneRef.current, selectedStickerId));
    void playFlipSound(settings);
  }, [commitScene, selectedStickerId, settings]);

  const handleRemoveSticker = useCallback(() => {
    if (!selectedStickerId) return;
    commitScene(removeStickerFromScene(sceneRef.current, selectedStickerId));
    setSelectedStickerId(null);
    void playFlipSound(settings);
  }, [commitScene, selectedStickerId, settings]);

  const handleCycleBackdrop = useCallback(() => {
    const nextBackdrop = getNextBackdrop(sceneRef.current.backdrop);
    commitScene(setSceneBackdrop(sceneRef.current, nextBackdrop));
    void playFlipSound(settings);
  }, [commitScene, settings]);

  const handleSelectBackdrop = useCallback(
    (backdrop: PaperBackdropId) => {
      if (sceneRef.current.backdrop === backdrop) return;
      commitScene(setSceneBackdrop(sceneRef.current, backdrop));
      void playFlipSound(settings);
    },
    [commitScene, settings],
  );

  const handleResetStarter = useCallback(() => {
    commitScene(createStarterPaperWorldScene());
    setSelectedStickerId(null);
    void playFlipSound(settings);
  }, [commitScene, settings]);

  const handleClearScene = useCallback(() => {
    if (sceneRef.current.stickers.length === 0) return;
    commitScene(clearSceneStickers(sceneRef.current));
    setSelectedStickerId(null);
    void playFlipSound(settings);
  }, [commitScene, settings]);

  const handleUndo = useCallback(() => {
    const stack = undoStackRef.current;
    if (stack.length === 0) return;
    const previous = stack[stack.length - 1];
    const nextStack = stack.slice(0, -1);
    undoStackRef.current = nextStack;
    sceneRef.current = previous;
    setUndoStack(nextStack);
    setScene(previous);
    setSelectedStickerId((currentId) =>
      currentId && previous.stickers.some((item) => item.id === currentId) ? currentId : null,
    );
    scheduleSave(previous);
    void playFlipSound(settings);
  }, [scheduleSave, settings]);

  const selectedSticker = useMemo(
    () => scene.stickers.find((item) => item.id === selectedStickerId) ?? null,
    [scene.stickers, selectedStickerId],
  );

  const currentCategory = useMemo(
    () =>
      PAPER_STICKER_CATEGORIES.find((category) => category.id === activeCategory) ??
      PAPER_STICKER_CATEGORIES[0],
    [activeCategory],
  );

  const getStickerAccessibilityLabel = useCallback(
    (sticker: PaperSticker): string => {
      const item = getPictureName(sticker.picture);
      const size = t(`games.paperWorld.sizes.${sticker.size}` as TranslationKey);
      return t(
        sticker.flipped
          ? 'games.paperWorld.stickerAccessibilityFlipped'
          : 'games.paperWorld.stickerAccessibility',
        { item, size },
      );
    },
    [getPictureName, t],
  );

  if (isLoading) {
    return (
      <AppScreen>
        <View style={styles.loadingContainer}>
          <Text style={[TypeStyle.body, { color: colors.text }]}>{t('common.loading')}</Text>
        </View>
      </AppScreen>
    );
  }

  const backdropLabel = t(`games.paperWorld.backdrops.${scene.backdrop}` as TranslationKey);
  const sceneFull = scene.stickers.length >= MAX_PAPER_STICKERS;
  const selectedItemName = selectedSticker ? getPictureName(selectedSticker.picture) : undefined;
  const sheetStyle = { backgroundColor: colors.surface, borderColor: colors.line };

  const prompt = sceneFull
    ? t('games.paperWorld.sceneFull')
    : selectedItemName
      ? t('games.paperWorld.selectedInstruction', { item: selectedItemName })
      : t('games.paperWorld.instruction');

  const boardAccessibilityLabel =
    scene.stickers.length === 0
      ? t('games.paperWorld.boardAccessibilityEmpty', { backdrop: backdropLabel })
      : t('games.paperWorld.boardAccessibility', {
          backdrop: backdropLabel,
          count: scene.stickers.length,
        });

  const statusText =
    saveStatus === 'saving'
      ? t('games.paperWorld.saving')
      : saveStatus === 'saved'
        ? t('games.paperWorld.saved')
        : saveStatus === 'error'
          ? t('games.paperWorld.saveError')
          : ' ';

  return (
    <GameShell
      onLayout={onLayout}
      testID='paper-world-screen'
      title={t('games.paperWorld.title')}
      prompt={prompt}
      onHome={() => void handleBackPress()}
      onMoreClose={() => setConfirmClear(false)}
      stageStyle={styles.stage}
      actions={
        <View style={styles.row} testID='paper-world-actions'>
          <AppButton
            size='sm'
            variant='secondary'
            icon='pages'
            label={t('games.paperWorld.backdropButton', { backdrop: backdropLabel })}
            accessibilityHint={t('games.paperWorld.backdropHint')}
            onPress={handleCycleBackdrop}
            testID='paper-world-backdrop-cycle'
          />
          <AppButton
            size='sm'
            variant='ghost'
            icon='undo'
            label={t('games.paperWorld.undo')}
            accessibilityHint={t('games.paperWorld.undoHint')}
            disabled={undoStack.length === 0}
            onPress={handleUndo}
            testID='paper-world-undo'
          />
        </View>
      }
      more={(close) =>
        confirmClear ? (
          <>
            <Text accessibilityRole='header' style={[TypeStyle.title, { color: colors.text }]}>
              {t('games.paperWorld.clearTitle')}
            </Text>
            <Text style={[TypeStyle.body, { color: colors.text }]}>
              {t('games.paperWorld.clearConfirmMessage')}
            </Text>
            <AppButton
              icon='back'
              label={t('common.cancel')}
              variant='ghost'
              onPress={() => setConfirmClear(false)}
              testID='paper-world-clear-cancel'
            />
            <AppButton
              icon='bin'
              label={t('games.paperWorld.clearConfirm')}
              variant='danger'
              onPress={() => {
                handleClearScene();
                setConfirmClear(false);
                close();
              }}
              testID='paper-world-clear-accept'
            />
          </>
        ) : (
          <>
            <Text accessibilityRole='header' style={[TypeStyle.label, { color: colors.textLight }]}>
              {t('games.paperWorld.chooseBackdrop')}
            </Text>
            <SegmentedControl<PaperBackdropId>
              value={scene.backdrop}
              wrap
              onValueChange={(next) => {
                handleSelectBackdrop(next);
                close();
              }}
              options={PAPER_BACKDROPS.map((backdropId) => ({
                value: backdropId,
                label: t(`games.paperWorld.backdrops.${backdropId}` as TranslationKey),
                testID: `paper-world-more-backdrop-${backdropId}`,
              }))}
            />
            <AppButton
              icon='repeat'
              variant='secondary'
              label={t('games.paperWorld.resetStarter')}
              accessibilityHint={t('games.paperWorld.resetStarterHint')}
              onPress={() => {
                handleResetStarter();
                close();
              }}
              testID='paper-world-reset-starter'
            />
            <AppButton
              icon='bin'
              variant='danger'
              label={t('games.paperWorld.clear')}
              disabled={scene.stickers.length === 0}
              onPress={() => setConfirmClear(true)}
              testID='paper-world-clear'
            />
          </>
        )
      }
    >
      <PaperWorldBoard
        width={boardSize.width}
        height={boardSize.height}
        backdrop={scene.backdrop}
        stickers={scene.stickers}
        selectedStickerId={selectedStickerId}
        reducedMotion={reducedMotion}
        onSelectSticker={handleSelectSticker}
        onMoveSticker={handleMoveSticker}
        getStickerAccessibilityLabel={getStickerAccessibilityLabel}
        stickerHint={t('games.paperWorld.stickerHint')}
        boardAccessibilityLabel={boardAccessibilityLabel}
        moveHereAccessibilityLabel={
          selectedItemName
            ? t('games.paperWorld.moveHereAccessibility', { item: selectedItemName })
            : undefined
        }
        moveHereHint={t('games.paperWorld.moveHereHint')}
      />

      <Text
        style={[TypeStyle.helper, styles.saveStatus, { color: colors.textLight }]}
        accessibilityLiveRegion='polite'
        testID='paper-world-save-status'
      >
        {statusText}
      </Text>

      <View style={styles.inspectorSlot} testID='paper-world-inspector'>
        {selectedSticker ? (
          <View
            style={[styles.inspectorCard, sheetStyle, tonalLip(colors.lip)]}
            testID='paper-world-selected-controls'
          >
            <View style={styles.inspectorHeader}>
              <View style={styles.inspectorIdentity}>
                <GamePicture name={selectedSticker.picture} size={32} />
                <Text style={[TypeStyle.label, { color: colors.text }]}>{selectedItemName}</Text>
              </View>
              <Pressable
                onPress={() => setSelectedStickerId(null)}
                accessibilityRole='button'
                accessibilityLabel={t('games.paperWorld.done')}
                accessibilityHint={t('games.paperWorld.doneHint')}
                testID='paper-world-deselect'
                style={({ pressed }) => [
                  styles.pillControl,
                  sheetStyle,
                  tonalLip(colors.lip, pressed),
                ]}
              >
                <ControlIcon name='check' size={18} color={colors.text} />
                <Text style={[TypeStyle.buttonSm, { color: colors.text }]}>
                  {t('games.paperWorld.done')}
                </Text>
              </Pressable>
            </View>

            <View style={styles.row}>
              <View
                style={styles.row}
                accessibilityRole='radiogroup'
                accessibilityLabel={t('games.paperWorld.sizes.label')}
              >
                {PAPER_STICKER_SIZES.map((size) => {
                  const active = selectedSticker.size === size;
                  return (
                    <Pressable
                      key={size}
                      onPress={() => handleResizeSticker(size)}
                      accessibilityRole='radio'
                      accessibilityState={{ checked: active }}
                      accessibilityLabel={t(`games.paperWorld.sizes.${size}` as TranslationKey)}
                      testID={`paper-world-size-${size}`}
                      style={({ pressed }) => [
                        styles.pillControl,
                        sheetStyle,
                        tonalLip(colors.lip, pressed),
                        active && {
                          backgroundColor: colors.moss,
                          borderColor: colors.mossInk,
                          borderBottomColor: colors.mossInk,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          TypeStyle.buttonSm,
                          { color: active ? colors.mossInk : colors.text },
                        ]}
                      >
                        {t(`games.paperWorld.sizes.${size}` as TranslationKey)}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <Pressable
                onPress={handleFlipSticker}
                accessibilityRole='switch'
                accessibilityState={{ checked: selectedSticker.flipped }}
                accessibilityLabel={t('games.paperWorld.flip')}
                accessibilityHint={t('games.paperWorld.flipHint')}
                testID='paper-world-flip'
                style={({ pressed }) => [
                  styles.pillControl,
                  sheetStyle,
                  tonalLip(colors.lip, pressed),
                  selectedSticker.flipped && {
                    backgroundColor: colors.sea,
                    borderColor: colors.seaInk,
                    borderBottomColor: colors.seaInk,
                  },
                ]}
              >
                <FlipGlyph color={selectedSticker.flipped ? colors.seaInk : colors.text} />
                <Text
                  style={[
                    TypeStyle.buttonSm,
                    { color: selectedSticker.flipped ? colors.seaInk : colors.text },
                  ]}
                >
                  {t('games.paperWorld.flip')}
                </Text>
              </Pressable>

              <Pressable
                onPress={handleRemoveSticker}
                accessibilityRole='button'
                accessibilityLabel={t('games.paperWorld.remove')}
                accessibilityHint={t('games.paperWorld.removeHint')}
                testID='paper-world-remove'
                style={({ pressed }) => [
                  styles.pillControl,
                  {
                    backgroundColor: colors.clay,
                    borderColor: colors.clayInk,
                  },
                  tonalLip(colors.lip, pressed),
                ]}
              >
                <ControlIcon name='bin' size={18} color={colors.clayInk} />
                <Text style={[TypeStyle.buttonSm, { color: colors.clayInk }]}>
                  {t('games.paperWorld.remove')}
                </Text>
              </Pressable>
            </View>
          </View>
        ) : (
          <View style={styles.inspectorHint}>
            <Text style={[TypeStyle.helper, styles.hintText, { color: colors.textLight }]}>
              {t('games.paperWorld.tapStickerHint')}
            </Text>
          </View>
        )}
      </View>

      <View style={styles.traySection} testID='paper-world-tray'>
        <SegmentedControl<PaperStickerCategoryId>
          value={activeCategory}
          wrap
          onValueChange={setActiveCategory}
          options={PAPER_STICKER_CATEGORIES.map((category) => ({
            value: category.id,
            label: t(`games.paperWorld.categories.${category.id}` as TranslationKey),
            testID: `paper-world-category-${category.id}`,
          }))}
        />

        <View style={styles.stickerGrid} testID='paper-world-tray-grid'>
          {currentCategory.pictures.map((picture) => {
            const label = getPictureName(picture);
            return (
              <Pressable
                key={picture}
                disabled={sceneFull}
                onPress={() => handleAddSticker(picture)}
                accessibilityRole='button'
                accessibilityLabel={t('games.paperWorld.addStickerLabel', { item: label })}
                accessibilityHint={t('games.paperWorld.addStickerHint')}
                accessibilityState={{ disabled: sceneFull }}
                testID={`paper-world-tray-${picture}`}
                style={({ pressed }) => [
                  styles.stickerTile,
                  sheetStyle,
                  !sceneFull && tonalLip(colors.lip, pressed),
                  sceneFull && {
                    backgroundColor: colors.sunken,
                    borderColor: colors.line,
                    borderBottomWidth: 1.5,
                    opacity: 0.6,
                  },
                ]}
              >
                <GamePicture name={picture} size={40} />
              </Pressable>
            );
          })}
        </View>
      </View>
    </GameShell>
  );
};

const styles = StyleSheet.create({
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  stage: {
    gap: Space.sm,
    padding: Space.sm,
  },
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    alignItems: 'center',
    gap: Space.sm,
  },
  saveStatus: {
    minHeight: 22,
    textAlign: 'center',
  },
  inspectorSlot: {
    width: '100%',
    minHeight: HitTarget.comfortable,
    justifyContent: 'center',
  },
  inspectorHint: {
    minHeight: HitTarget.comfortable,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: Space.md,
  },
  hintText: {
    textAlign: 'center',
  },
  inspectorCard: {
    width: '100%',
    borderRadius: Radius.card,
    borderWidth: 1.5,
    padding: Space.md,
    gap: Space.sm,
  },
  inspectorHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Space.sm,
    flexWrap: 'wrap',
  },
  inspectorIdentity: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Space.sm,
  },
  pillControl: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Space.xs,
    minHeight: HitTarget.min,
    minWidth: HitTarget.min,
    paddingHorizontal: Space.md,
    paddingVertical: Space.xs,
    borderRadius: Radius.full,
    borderWidth: 1.5,
    borderBottomWidth: Lip.width,
  },
  traySection: {
    width: '100%',
    gap: Space.sm,
  },
  stickerGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: Space.sm,
  },
  stickerTile: {
    width: HitTarget.comfortable,
    height: HitTarget.comfortable,
    borderRadius: Radius.control,
    borderWidth: 1.5,
    borderBottomWidth: Lip.width,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
