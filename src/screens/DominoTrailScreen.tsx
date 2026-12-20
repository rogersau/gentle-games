import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BackHandler, Pressable, StyleSheet, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import Svg, { Path } from 'react-native-svg';
import {
  DominoBuildTool,
  DominoMode,
  DominoSimulationSummary,
  DominoTrailBoard,
  DominoTrailBoardRef,
} from '../components/DominoTrailBoard';
import { useSettings } from '../context/SettingsContext';
import { useReducedMotion, useThemeColors } from '../utils/theme';
import { AppButton, AppScreen, SegmentedControl } from '../ui/components';
import { ControlIcon } from '../ui/components/ControlIcon';
import { GameShell } from '../ui/components/GameShell';
import { calculateGameBoardSize, useMeasuredGameViewport } from '../ui/gameLayout';
import { HitTarget, Lip, Radius, Space, TypeStyle, tonalLip } from '../ui/tokens';
import type { ThemeColors } from '../types';
import {
  createStarterTrack,
  DOMINO_PALETTE,
  DOMINO_STAMPS,
  eraseTilesNearPoints,
  MAX_DOMINO_COUNT,
  RAINBOW_COLOR_INDEX,
  shape,
  track,
  type DominoPoint,
  type DominoStamp,
  type DominoStroke,
  type DominoTile,
} from '../utils/dominoTrail/path';
import { loadDominoStrokes, saveDominoStrokes } from '../utils/dominoTrail/persistence';
import { createBoardViewport } from '../utils/dominoTrail/projection';
import { playDominoClack } from '../utils/dominoTrail/sound';

const MAX_UNDO_STEPS = 25;
const SAVE_DEBOUNCE_MS = 300;

// Rainbow brush preview: slices of the painted-wood palette (clay, honey, moss, sea, dusk).
const RAINBOW_PREVIEW = [0, 2, 3, 4, 5].map((index) => DOMINO_PALETTE[index].fill);

const STAMP_ICON_PATHS: Record<DominoStamp, string> = {
  spiral:
    'M12 12a1.5 1.5 0 1 1 2.2 1.3c-1.8 1-4-.2-4.2-2.2-.3-3 2.3-5.3 5.2-5 4 .4 6.6 4.2 5.9 8.1-.8 4.4-5.2 7.2-9.6 6.2-4.4-1-7.4-5.2-6.5-9.8',
  heart:
    'M12 20s-7-4.4-8.8-8.7C2 8.2 4.2 5 7.4 5c1.9 0 3.5 1 4.6 2.6C13.1 6 14.7 5 16.6 5 19.8 5 22 8.2 20.8 11.3 19 15.6 12 20 12 20Z',
  star: 'M12 3.5 14.6 9l6 .8-4.4 4.1 1.1 5.9L12 17l-5.3 2.8 1.1-5.9L3.4 9.8l6-.8Z',
  wave: 'M3 13c2.5-5 5.5-5 8 0s5.5 5 10-1',
};

export const DominoTrailScreen: React.FC = () => {
  const navigation = useNavigation();
  const { t } = useTranslation();
  const { colors } = useThemeColors();
  const themed = useMemo(() => createThemedStyles(colors), [colors]);
  const { settings } = useSettings();
  const reducedMotion = useReducedMotion();
  const { viewport, onLayout } = useMeasuredGameViewport();
  const translate = t as unknown as (key: string, options?: Record<string, unknown>) => string;

  const boardRef = useRef<DominoTrailBoardRef>(null);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingSaveRef = useRef<DominoStroke[] | null>(null);
  const allowNextBeforeRemoveRef = useRef(false);
  const hasLoadedRef = useRef(false);

  const [isLoading, setIsLoading] = useState(true);
  const [strokes, setStrokes] = useState<DominoStroke[]>([]);
  const [undoStack, setUndoStack] = useState<DominoStroke[][]>([]);
  const [mode, setMode] = useState<DominoMode>('build');
  const [tool, setTool] = useState<DominoBuildTool>('draw');
  const [selectedColor, setSelectedColor] = useState<number>(RAINBOW_COLOR_INDEX);
  const [slowMode, setSlowMode] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [simSummary, setSimSummary] = useState<DominoSimulationSummary>({
    hasActive: false,
    hasFallen: false,
    hasUpright: false,
  });

  const strokesRef = useRef(strokes);
  strokesRef.current = strokes;

  const isPortrait = viewport.height >= viewport.width;

  const boardSize = useMemo(() => {
    const verticalReserve = mode === 'build' ? 248 : 136;
    return calculateGameBoardSize(viewport, {
      horizontalPadding: Space.md * 2 + Space.base * 2 + 6,
      verticalReserve,
      compactMinHeight: 220,
      maxHeightRatio: mode === 'build' ? 0.56 : 0.72,
    });
  }, [viewport, mode]);

  const flushPendingSave = useCallback(async () => {
    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    if (!pendingSaveRef.current) return;
    const toSave = pendingSaveRef.current;
    pendingSaveRef.current = null;
    try {
      await saveDominoStrokes(toSave);
    } catch (error) {
      console.warn('Error saving domino trail:', error);
    }
  }, []);

  const scheduleSave = useCallback(
    (nextStrokes: DominoStroke[]) => {
      pendingSaveRef.current = nextStrokes;
      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current);
      }
      saveTimerRef.current = setTimeout(() => {
        void flushPendingSave();
      }, SAVE_DEBOUNCE_MS);
    },
    [flushPendingSave],
  );

  useEffect(() => {
    if (hasLoadedRef.current) return;
    hasLoadedRef.current = true;

    let active = true;
    const loadInitial = async () => {
      const saved = await loadDominoStrokes();
      if (!active) return;

      if (saved !== null) {
        setStrokes(saved);
      } else {
        const vp = createBoardViewport(boardSize.width, boardSize.height);
        const starterTiles = createStarterTrack(isPortrait, vp.bounds);
        setStrokes(starterTiles.length > 0 ? [starterTiles] : []);
      }
      setIsLoading(false);
    };

    void loadInitial();
    return () => {
      active = false;
    };
  }, [boardSize.height, boardSize.width, isPortrait]);

  useEffect(() => {
    return () => {
      void flushPendingSave();
    };
  }, [flushPendingSave]);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => false);
    return () => sub.remove();
  }, []);

  useEffect(() => {
    const unsubscribe = navigation.addListener('beforeRemove', async (event) => {
      if (allowNextBeforeRemoveRef.current) {
        allowNextBeforeRemoveRef.current = false;
        return;
      }
      event.preventDefault();
      await flushPendingSave();
      allowNextBeforeRemoveRef.current = true;
      navigation.dispatch(event.data.action);
    });
    return unsubscribe;
  }, [flushPendingSave, navigation]);

  const applyStrokesChange = useCallback(
    (nextStrokes: DominoStroke[]) => {
      setUndoStack((prev) => [...prev.slice(-(MAX_UNDO_STEPS - 1)), strokesRef.current]);
      setStrokes(nextStrokes);
      scheduleSave(nextStrokes);
    },
    [scheduleSave],
  );

  const handleCommitStroke = useCallback(
    (tiles: DominoTile[]) => {
      if (tiles.length === 0) return;
      applyStrokesChange([...strokesRef.current, tiles]);
    },
    [applyStrokesChange],
  );

  const handleErasePath = useCallback(
    (eraserPoints: DominoPoint[], radius?: number) => {
      const { nextStrokes, removedCount } = eraseTilesNearPoints(
        strokesRef.current,
        eraserPoints,
        radius,
      );
      if (removedCount > 0) {
        applyStrokesChange(nextStrokes);
      }
    },
    [applyStrokesChange],
  );

  const handleUndo = useCallback(() => {
    setUndoStack((prev) => {
      if (prev.length === 0) return prev;
      const previous = prev[prev.length - 1];
      setStrokes(previous);
      scheduleSave(previous);
      return prev.slice(0, -1);
    });
  }, [scheduleSave]);

  const handleStamp = useCallback(
    (stampKind: DominoStamp) => {
      const bounds =
        boardRef.current?.getViewportBounds() ??
        createBoardViewport(boardSize.width, boardSize.height).bounds;
      const minHalf = Math.min(bounds.halfWidth, bounds.halfHeight);
      const scale = Math.max(0.55, Math.min(1.0, (minHalf * 0.84) / 3.4));
      const pts = shape(stampKind, { x: 0, z: 0 }, scale);
      const tiles = track(pts, [], selectedColor, bounds, MAX_DOMINO_COUNT);
      if (tiles.length > 0) {
        applyStrokesChange([tiles]);
        playDominoClack(settings, true);
      }
    },
    [applyStrokesChange, boardSize.height, boardSize.width, selectedColor, settings],
  );

  const handleLoadStarter = useCallback(() => {
    const bounds =
      boardRef.current?.getViewportBounds() ??
      createBoardViewport(boardSize.width, boardSize.height).bounds;
    const starterTiles = createStarterTrack(isPortrait, bounds);
    applyStrokesChange(starterTiles.length > 0 ? [starterTiles] : []);
    setMode('build');
  }, [applyStrokesChange, boardSize.height, boardSize.width, isPortrait]);

  const handleClearBoard = useCallback(() => {
    if (strokesRef.current.length === 0) return;
    applyStrokesChange([]);
    setConfirmClear(false);
  }, [applyStrokesChange]);

  const handlePush = useCallback(() => {
    if (mode !== 'play') {
      setMode('play');
    }
    boardRef.current?.pushNext();
  }, [mode]);

  const handleReset = useCallback(() => {
    boardRef.current?.resetDominoes();
  }, []);

  const handleColorSelect = useCallback((colorIndex: number) => {
    setSelectedColor(colorIndex);
    setTool('draw');
  }, []);

  const handleDominoHit = useCallback(
    (placing: boolean) => {
      playDominoClack(settings, placing);
    },
    [settings],
  );

  const handleBack = useCallback(async () => {
    await flushPendingSave();
    navigation.goBack();
  }, [flushPendingSave, navigation]);

  const hasTiles = strokes.length > 0;
  const canUndo = undoStack.length > 0;

  if (isLoading) {
    return (
      <AppScreen>
        <View style={styles.loadingContainer}>
          <Text style={[TypeStyle.body, { color: colors.text }]}>{t('common.loading')}</Text>
        </View>
      </AppScreen>
    );
  }

  return (
    <GameShell
      onLayout={onLayout}
      testID='domino-trail-screen'
      title={translate('games.dominoTrail.title')}
      onHome={() => void handleBack()}
      onMoreClose={() => setConfirmClear(false)}
      stageStyle={styles.stage}
      actions={
        <View style={styles.actionRow} testID='domino-trail-actions'>
          <AppButton
            size='sm'
            icon='play'
            label={translate('games.dominoTrail.push')}
            accessibilityHint={translate('games.dominoTrail.pushHint')}
            disabled={!hasTiles || (simSummary.hasFallen && !simSummary.hasUpright)}
            onPress={handlePush}
            testID='domino-push-button'
          />
          {mode === 'play' ? (
            <>
              <AppButton
                size='sm'
                variant='secondary'
                icon='repeat'
                label={translate('games.dominoTrail.reset')}
                accessibilityHint={translate('games.dominoTrail.resetHint')}
                disabled={!simSummary.hasFallen}
                onPress={handleReset}
                testID='domino-reset-button'
              />
              <AppButton
                size='sm'
                variant={slowMode ? 'secondary' : 'ghost'}
                label={translate(
                  slowMode ? 'games.dominoTrail.slowOn' : 'games.dominoTrail.slowOff',
                )}
                accessibilityRole='switch'
                accessibilityState={{ checked: slowMode }}
                aria-checked={slowMode}
                accessibilityHint={translate('games.dominoTrail.slowHint')}
                onPress={() => setSlowMode((prev) => !prev)}
                testID='domino-slow-button'
              />
            </>
          ) : (
            <AppButton
              size='sm'
              variant='ghost'
              icon='undo'
              label={translate('games.dominoTrail.undo')}
              accessibilityHint={translate('games.dominoTrail.undoHint')}
              disabled={!canUndo}
              onPress={handleUndo}
              testID='domino-undo-button'
            />
          )}
        </View>
      }
      more={(close) =>
        confirmClear ? (
          <>
            <Text accessibilityRole='header' style={[TypeStyle.title, { color: colors.text }]}>
              {translate('games.dominoTrail.clearTitle')}
            </Text>
            <Text style={[TypeStyle.body, { color: colors.text }]}>
              {translate('games.dominoTrail.clearConfirmMessage')}
            </Text>
            <AppButton
              icon='back'
              label={t('common.cancel')}
              variant='ghost'
              onPress={() => setConfirmClear(false)}
              testID='domino-clear-cancel'
            />
            <AppButton
              icon='bin'
              label={translate('games.dominoTrail.clearConfirm')}
              variant='danger'
              onPress={() => {
                handleClearBoard();
                close();
              }}
              testID='domino-clear-accept'
            />
          </>
        ) : (
          <>
            <AppButton
              variant={slowMode ? 'secondary' : 'ghost'}
              label={translate(slowMode ? 'games.dominoTrail.slowOn' : 'games.dominoTrail.slowOff')}
              accessibilityRole='switch'
              accessibilityState={{ checked: slowMode }}
              aria-checked={slowMode}
              onPress={() => {
                setSlowMode((prev) => !prev);
                close();
              }}
              testID='domino-more-slow-button'
            />
            <AppButton
              icon='repeat'
              variant='ghost'
              label={translate('games.dominoTrail.starterTrack')}
              onPress={() => {
                handleLoadStarter();
                close();
              }}
              testID='domino-starter-button'
            />
            <AppButton
              icon='bin'
              variant='danger'
              label={translate('games.dominoTrail.clear')}
              disabled={!hasTiles}
              onPress={() => setConfirmClear(true)}
              testID='domino-clear-button'
            />
          </>
        )
      }
    >
      <View style={styles.modeRow}>
        <SegmentedControl<DominoMode>
          value={mode}
          onValueChange={setMode}
          options={[
            {
              value: 'build',
              label: translate('games.dominoTrail.modes.build'),
              testID: 'domino-mode-build',
            },
            {
              value: 'play',
              label: translate('games.dominoTrail.modes.play'),
              testID: 'domino-mode-play',
            },
          ]}
        />
      </View>

      <DominoTrailBoard
        ref={boardRef}
        width={boardSize.width}
        height={boardSize.height}
        strokes={strokes}
        mode={mode}
        tool={tool}
        selectedColor={selectedColor}
        slowMode={slowMode}
        reducedMotion={reducedMotion}
        onCommitStroke={handleCommitStroke}
        onErasePath={handleErasePath}
        onSimulationStateChange={setSimSummary}
        onDominoHit={handleDominoHit}
        accessibilityLabel={translate('games.dominoTrail.boardAccessibility')}
      />

      {mode === 'build' && (
        <View style={styles.buildToolbar} testID='domino-build-toolbar'>
          <View style={[styles.paletteRow, themed.tray]}>
            {/* Rainbow brush swatch */}
            <Pressable
              onPress={() => handleColorSelect(RAINBOW_COLOR_INDEX)}
              accessibilityRole='radio'
              accessibilityLabel={translate('games.dominoTrail.colors.rainbow')}
              accessibilityState={{
                checked: tool === 'draw' && selectedColor === RAINBOW_COLOR_INDEX,
              }}
              testID='domino-color-rainbow'
              style={[
                styles.swatchButton,
                tool === 'draw' && selectedColor === RAINBOW_COLOR_INDEX && themed.swatchSelected,
              ]}
            >
              <View style={[styles.swatchFace, themed.swatchFace]} accessible={false}>
                {RAINBOW_PREVIEW.map((fill) => (
                  <View key={fill} style={[styles.rainbowSlice, { backgroundColor: fill }]} />
                ))}
              </View>
            </Pressable>

            {DOMINO_PALETTE.map((swatch, index) => {
              const isSelected = tool === 'draw' && selectedColor === index;
              return (
                <Pressable
                  key={swatch.id}
                  onPress={() => handleColorSelect(index)}
                  accessibilityRole='radio'
                  accessibilityLabel={translate(swatch.nameKey)}
                  accessibilityState={{ checked: isSelected }}
                  testID={`domino-color-${swatch.id}`}
                  style={[styles.swatchButton, isSelected && themed.swatchSelected]}
                >
                  <View
                    accessible={false}
                    style={[
                      styles.swatchFace,
                      { backgroundColor: swatch.fill, borderColor: swatch.stroke },
                    ]}
                  />
                </Pressable>
              );
            })}

            {/* Eraser tool toggle */}
            <Pressable
              onPress={() => setTool((prev) => (prev === 'erase' ? 'draw' : 'erase'))}
              accessibilityRole='switch'
              accessibilityLabel={translate('games.dominoTrail.eraser')}
              accessibilityHint={translate('games.dominoTrail.eraserHint')}
              accessibilityState={{ checked: tool === 'erase' }}
              testID='domino-eraser-button'
              style={({ pressed }) => [
                styles.eraserButton,
                themed.sheet,
                tonalLip(colors.lip ?? colors.border, pressed),
                tool === 'erase' && themed.eraserActive,
              ]}
            >
              <ControlIcon
                name='eraser'
                size={20}
                color={tool === 'erase' ? (colors.clayInk ?? colors.peachInk) : colors.text}
              />
            </Pressable>
          </View>

          <View style={styles.stampsRow} testID='domino-stamps-row'>
            {DOMINO_STAMPS.map((stampKind) => (
              <Pressable
                key={stampKind}
                onPress={() => handleStamp(stampKind)}
                accessibilityRole='button'
                accessibilityLabel={translate(`games.dominoTrail.stamps.${stampKind}`)}
                accessibilityHint={translate('games.dominoTrail.stampHint')}
                testID={`domino-stamp-${stampKind}`}
                style={({ pressed }) => [
                  styles.stampButton,
                  themed.sheet,
                  tonalLip(colors.lip ?? colors.border, pressed),
                ]}
              >
                <Svg width={18} height={18} viewBox='0 0 24 24' accessible={false}>
                  <Path
                    d={STAMP_ICON_PATHS[stampKind]}
                    fill='none'
                    stroke={colors.duskInk ?? colors.skyInk}
                    strokeWidth='2'
                    strokeLinecap='round'
                    strokeLinejoin='round'
                  />
                </Svg>
                <Text style={[TypeStyle.buttonSm, { color: colors.text }]}>
                  {translate(`games.dominoTrail.stamps.${stampKind}`)}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>
      )}
    </GameShell>
  );
};

// Pebble & Paper toolbar: a sunken tray of painted-wood swatches, paper chips with a
// solid tonal lip, and a constant-width selection ring so nothing grows or jumps.
const createThemedStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    tray: { backgroundColor: colors.sunken ?? colors.surfaceGame },
    sheet: {
      backgroundColor: colors.surface,
      borderColor: colors.line ?? colors.border,
    },
    swatchSelected: { borderColor: colors.text },
    swatchFace: { borderColor: colors.line ?? colors.border },
    eraserActive: {
      backgroundColor: colors.clay ?? colors.peach,
      borderColor: colors.clayInk ?? colors.peachInk,
      borderBottomColor: colors.clayInk ?? colors.peachInk,
    },
  });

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
  modeRow: {
    width: '100%',
    maxWidth: 340,
  },
  actionRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    alignItems: 'center',
    gap: Space.sm,
  },
  buildToolbar: {
    width: '100%',
    gap: Space.sm,
    alignItems: 'center',
  },
  paletteRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    alignItems: 'center',
    gap: Space.xs,
    paddingHorizontal: Space.sm,
    paddingVertical: Space.xs,
    borderRadius: Radius.card,
    maxWidth: '100%',
  },
  swatchButton: {
    width: HitTarget.min,
    height: HitTarget.min,
    borderRadius: Radius.full,
    borderWidth: 2.5,
    borderColor: 'transparent',
    padding: 2,
  },
  swatchFace: {
    flex: 1,
    flexDirection: 'row',
    borderRadius: Radius.full,
    borderWidth: 1.5,
    overflow: 'hidden',
  },
  rainbowSlice: {
    flex: 1,
    height: '100%',
  },
  eraserButton: {
    width: HitTarget.min,
    height: HitTarget.min,
    borderRadius: Radius.full,
    borderWidth: 1.5,
    borderBottomWidth: Lip.width,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stampsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    alignItems: 'center',
    gap: Space.sm,
  },
  stampButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Space.xs,
    minHeight: HitTarget.min,
    paddingHorizontal: Space.md,
    paddingVertical: Space.xs,
    borderRadius: Radius.full,
    borderWidth: 1.5,
  },
});
