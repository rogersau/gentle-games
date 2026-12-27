import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Platform, StyleSheet, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import { GardenStreamBoard } from '../components/GardenStreamBoard';
import { Mochi } from '../components/Mochi';
import { useSettings } from '../context/SettingsContext';
import { getGameSettings, type GardenStreamGridSize } from '../games/settings';
import type { TranslationKey } from '../i18n/types';
import { AppButton, SegmentedControl } from '../ui/components';
import { ControlIcon } from '../ui/components/ControlIcon';
import { GameShell } from '../ui/components/GameShell';
import { calculateGameBoardSize, useMeasuredGameViewport } from '../ui/gameLayout';
import { HitTarget, Radius, Space, TypeStyle, tonalLip } from '../ui/tokens';
import { getGamePresentationPolicy } from '../utils/gamePresentationPolicy';
import {
  computeWaterFlow,
  connectAdjacentFreeBuildTiles,
  createEmptyFreeBuildBoard,
  createPuzzleBoard,
  createStarterFreeBuildBoard,
  cycleFreeBuildTile,
  findHintTileIndex,
  getPuzzlesForGridSize,
  rotateBoardTile,
  rotateBoardTileCounterClockwise,
  rotateFreeBuildTile,
  rotateFreeBuildTileCounterClockwise,
  type FreeBuildTool,
  type GardenStreamBoardState,
  type GardenStreamMode,
  type StreamDirection,
} from '../utils/gardenStreamLogic';
import { playCompleteSound, playFlipSound, playMatchSound } from '../utils/sounds';
import { useReducedMotion, useThemeColors } from '../utils/theme';

const AUTO_ADVANCE_DELAY_MS = 1800;
const TILE_GAP = 4;
const MAX_TILE_SIZE = 104;
const GRID_SIZES: readonly GardenStreamGridSize[] = ['small', 'medium'];

export const GardenStreamScreen: React.FC = () => {
  const navigation = useNavigation();
  const { t } = useTranslation();
  const { colors } = useThemeColors();
  const { settings, updateGameSettings } = useSettings();
  const reducedMotion = useReducedMotion();
  const { viewport, onLayout } = useMeasuredGameViewport();
  const streamSettings = getGameSettings(settings, 'garden-stream');
  const { showPressureMetrics } = getGamePresentationPolicy(settings);
  const autoAdvance = settings.autoAdvance !== false;
  const audioEnabled = settings.soundEnabled && settings.soundVolume > 0;

  const [mode, setMode] = useState<GardenStreamMode>('puzzles');
  const [freeBuildTool, setFreeBuildTool] = useState<FreeBuildTool>('change');
  const [gridSize, setGridSize] = useState<GardenStreamGridSize>(streamSettings.gridSize);
  const [puzzleIndex, setPuzzleIndex] = useState(0);
  const [completedCount, setCompletedCount] = useState(0);
  const [hintedIndex, setHintedIndex] = useState<number | null>(null);
  const [hasChanges, setHasChanges] = useState(false);

  const puzzles = useMemo(() => getPuzzlesForGridSize(gridSize), [gridSize]);
  const activePuzzle = puzzles[puzzleIndex % puzzles.length];

  const [puzzleBoard, setPuzzleBoard] = useState<GardenStreamBoardState>(() =>
    createPuzzleBoard(activePuzzle),
  );
  const [freeBuildBoard, setFreeBuildBoard] = useState<GardenStreamBoardState>(() =>
    createStarterFreeBuildBoard(gridSize),
  );
  const freeBuildBoardRef = useRef(freeBuildBoard);
  freeBuildBoardRef.current = freeBuildBoard;

  // Sync grid size when updated from Settings screen.
  const prevSettingsGridSizeRef = useRef(streamSettings.gridSize);
  useEffect(() => {
    if (prevSettingsGridSizeRef.current !== streamSettings.gridSize) {
      prevSettingsGridSizeRef.current = streamSettings.gridSize;
      const nextSize = streamSettings.gridSize;
      const nextPuzzles = getPuzzlesForGridSize(nextSize);
      setGridSize(nextSize);
      setPuzzleIndex(0);
      setPuzzleBoard(createPuzzleBoard(nextPuzzles[0]));
      setFreeBuildBoard(createStarterFreeBuildBoard(nextSize));
      setHintedIndex(null);
      setHasChanges(false);
    }
  }, [streamSettings.gridSize]);

  const activeBoard = mode === 'puzzles' ? puzzleBoard : freeBuildBoard;
  const flow = useMemo(() => computeWaterFlow(activeBoard), [activeBoard]);
  const isPuzzleComplete = mode === 'puzzles' && flow.isComplete;

  const handleNextStream = useCallback(() => {
    const nextIdx = (puzzleIndex + 1) % puzzles.length;
    setPuzzleIndex(nextIdx);
    setPuzzleBoard(createPuzzleBoard(puzzles[nextIdx]));
    setHintedIndex(null);
    setHasChanges(false);
  }, [puzzleIndex, puzzles]);

  useEffect(() => {
    if (!isPuzzleComplete || !autoAdvance) return;
    const timer = setTimeout(handleNextStream, AUTO_ADVANCE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [autoAdvance, handleNextStream, isPuzzleComplete]);

  const handleSelectGridSize = useCallback(
    (nextSize: GardenStreamGridSize) => {
      if (nextSize === gridSize) return;
      const nextPuzzles = getPuzzlesForGridSize(nextSize);
      setGridSize(nextSize);
      setPuzzleIndex(0);
      setPuzzleBoard(createPuzzleBoard(nextPuzzles[0]));
      setFreeBuildBoard(createStarterFreeBuildBoard(nextSize));
      setHintedIndex(null);
      setHasChanges(false);
      prevSettingsGridSizeRef.current = nextSize;
      void updateGameSettings('garden-stream', { gridSize: nextSize });
    },
    [gridSize, updateGameSettings],
  );

  const handleTileRotate = useCallback(
    (index: number, direction: 'cw' | 'ccw' = 'cw') => {
      if (mode === 'puzzles') {
        if (flow.isComplete) return;
        const nextBoard =
          direction === 'ccw'
            ? rotateBoardTileCounterClockwise(puzzleBoard, index)
            : rotateBoardTile(puzzleBoard, index);
        if (nextBoard === puzzleBoard) return;

        const nextFlow = computeWaterFlow(nextBoard);
        setPuzzleBoard(nextBoard);
        setHasChanges(true);
        if (hintedIndex === index || nextFlow.isComplete) {
          setHintedIndex(null);
        }

        if (nextFlow.isComplete) {
          setCompletedCount((prev) => prev + 1);
          if (audioEnabled) void playCompleteSound(settings);
        } else if (
          nextFlow.bloomedIndices.length > flow.bloomedIndices.length ||
          nextFlow.wateredIndices.size > flow.wateredIndices.size
        ) {
          if (audioEnabled) void playMatchSound(settings);
        } else if (audioEnabled) {
          void playFlipSound(settings);
        }
        return;
      }

      const nextBoard =
        direction === 'ccw'
          ? rotateFreeBuildTileCounterClockwise(freeBuildBoardRef.current, index)
          : rotateFreeBuildTile(freeBuildBoardRef.current, index);
      if (nextBoard === freeBuildBoardRef.current) return;

      const prevFlow = computeWaterFlow(freeBuildBoardRef.current);
      const nextFlow = computeWaterFlow(nextBoard);
      freeBuildBoardRef.current = nextBoard;
      setFreeBuildBoard(nextBoard);

      if (nextFlow.bloomedIndices.length > prevFlow.bloomedIndices.length) {
        if (audioEnabled) void playMatchSound(settings);
      } else if (audioEnabled) {
        void playFlipSound(settings);
      }
    },
    [audioEnabled, flow, hintedIndex, mode, puzzleBoard, settings],
  );

  const handleTilePress = useCallback(
    (index: number) => {
      if (mode === 'puzzles' || freeBuildTool === 'rotate') {
        handleTileRotate(index, 'cw');
        return;
      }

      const currentBoard = freeBuildBoardRef.current;
      const nextBoard = cycleFreeBuildTile(currentBoard, index);
      if (nextBoard === currentBoard) return;

      const prevFlow = computeWaterFlow(currentBoard);
      const nextFlow = computeWaterFlow(nextBoard);
      freeBuildBoardRef.current = nextBoard;
      setFreeBuildBoard(nextBoard);

      if (nextFlow.bloomedIndices.length > prevFlow.bloomedIndices.length) {
        if (audioEnabled) void playMatchSound(settings);
      } else if (audioEnabled) {
        void playFlipSound(settings);
      }
    },
    [audioEnabled, freeBuildTool, handleTileRotate, mode, settings],
  );

  const handlePaintStreamStep = useCallback(
    (
      fromIndex: number,
      toIndex: number,
      fromFreshEntry: StreamDirection | null,
    ): StreamDirection | null => {
      const currentBoard = freeBuildBoardRef.current;
      const { board: nextBoard, toEntryDirection } = connectAdjacentFreeBuildTiles(
        currentBoard,
        fromIndex,
        toIndex,
        fromFreshEntry,
      );
      if (nextBoard === currentBoard) return toEntryDirection;

      const prevFlow = computeWaterFlow(currentBoard);
      const nextFlow = computeWaterFlow(nextBoard);
      freeBuildBoardRef.current = nextBoard;
      setFreeBuildBoard(nextBoard);

      if (
        nextFlow.bloomedIndices.length > prevFlow.bloomedIndices.length ||
        nextFlow.wateredIndices.size > prevFlow.wateredIndices.size
      ) {
        if (audioEnabled) void playMatchSound(settings);
      } else if (audioEnabled) {
        void playFlipSound(settings);
      }
      return toEntryDirection;
    },
    [audioEnabled, settings],
  );

  const handleHint = useCallback(() => {
    if (mode !== 'puzzles' || flow.isComplete) return;
    const hintIdx = findHintTileIndex(puzzleBoard, flow);
    setHintedIndex(hintIdx);
    if (hintIdx !== null && Platform.OS === 'ios') {
      const tile = puzzleBoard.tiles[hintIdx];
      AccessibilityInfo.announceForAccessibility(
        t('games.gardenStream.hintAnnouncement', { row: tile.row + 1, column: tile.col + 1 }),
      );
    }
  }, [flow, mode, puzzleBoard, t]);

  const handleResetPuzzle = useCallback(() => {
    setPuzzleBoard(createPuzzleBoard(activePuzzle));
    setHintedIndex(null);
    setHasChanges(false);
  }, [activePuzzle]);

  const handleClearFreeBuild = useCallback(() => {
    setFreeBuildBoard(createEmptyFreeBuildBoard(gridSize));
  }, [gridSize]);

  const handleStarterFreeBuild = useCallback(() => {
    setFreeBuildBoard(createStarterFreeBuildBoard(gridSize));
  }, [gridSize]);

  const hasFreeBuildPieces = useMemo(
    () => freeBuildBoard.tiles.some((tile) => tile.kind !== 'spring' && tile.kind !== 'empty'),
    [freeBuildBoard.tiles],
  );

  const isPortrait = viewport.height > viewport.width;
  const transposed = isPortrait && activeBoard.cols > activeBoard.rows;
  const displayCols = transposed ? activeBoard.rows : activeBoard.cols;
  const displayRows = transposed ? activeBoard.cols : activeBoard.rows;

  const tileSize = useMemo(() => {
    const boardSpace = calculateGameBoardSize(viewport, {
      horizontalPadding: Space.md * 2 + Space.base * 2 + Space.sm * 2 + 8,
      verticalReserve: 230,
      compactMinHeight: 240,
      maxHeightRatio: 0.6,
    });
    const maxByWidth = (boardSpace.width - TILE_GAP * (displayCols - 1)) / displayCols;
    const maxByHeight = (boardSpace.height - TILE_GAP * (displayRows - 1)) / displayRows;
    const rawSize = Math.floor(Math.min(maxByWidth, maxByHeight));
    return Math.max(HitTarget.min, Math.min(MAX_TILE_SIZE, rawSize));
  }, [displayCols, displayRows, viewport]);

  const prompt = useMemo(() => {
    if (mode === 'puzzles') {
      if (isPuzzleComplete) return t('games.gardenStream.completed');
      return t(
        flow.bloomIndices.length > 1
          ? 'games.gardenStream.puzzleInstructionPlural'
          : 'games.gardenStream.puzzleInstruction',
      );
    }
    return t(
      freeBuildTool === 'change'
        ? 'games.gardenStream.freeBuildChangeInstruction'
        : 'games.gardenStream.freeBuildRotateInstruction',
    );
  }, [flow.bloomIndices.length, freeBuildTool, isPuzzleComplete, mode, t]);

  return (
    <GameShell
      onLayout={onLayout}
      testID='garden-stream-screen'
      title={t('games.gardenStream.title')}
      prompt={prompt}
      onHome={() => navigation.goBack()}
      stageStyle={styles.stage}
      actions={
        mode === 'puzzles' ? (
          <>
            <AppButton
              size='sm'
              variant='secondary'
              icon='eye'
              label={t('games.gardenStream.hint')}
              accessibilityHint={t('games.gardenStream.hintHint')}
              disabled={isPuzzleComplete}
              onPress={handleHint}
              testID='garden-stream-hint'
            />
            <AppButton
              size='sm'
              variant='ghost'
              icon='repeat'
              label={t('games.gardenStream.reset')}
              accessibilityHint={t('games.gardenStream.resetHint')}
              disabled={!hasChanges}
              onPress={handleResetPuzzle}
              testID='garden-stream-reset'
            />
          </>
        ) : (
          <>
            <AppButton
              size='sm'
              variant='secondary'
              icon='settle'
              label={t('games.gardenStream.clearFreeBuild')}
              accessibilityHint={t('games.gardenStream.clearFreeBuildHint')}
              disabled={!hasFreeBuildPieces}
              onPress={handleClearFreeBuild}
              testID='garden-stream-clear'
            />
            <AppButton
              size='sm'
              variant='ghost'
              icon='waves'
              label={t('games.gardenStream.starterStream')}
              accessibilityHint={t('games.gardenStream.starterStreamHint')}
              onPress={handleStarterFreeBuild}
              testID='garden-stream-starter'
            />
          </>
        )
      }
      more={(close) => (
        <>
          <Text accessibilityRole='header' style={[TypeStyle.label, { color: colors.textLight }]}>
            {t('games.gardenStream.gridSizeTitle')}
          </Text>
          <SegmentedControl<GardenStreamGridSize>
            value={gridSize}
            onValueChange={(next) => {
              handleSelectGridSize(next);
              close();
            }}
            options={GRID_SIZES.map((value) => ({
              value,
              label: t(`games.gardenStream.gridSizes.${value}` as TranslationKey),
              testID: `garden-stream-size-${value}`,
            }))}
          />
          {mode === 'puzzles' ? (
            <AppButton
              icon='next'
              variant='ghost'
              label={t('games.gardenStream.nextStream')}
              accessibilityHint={t('games.gardenStream.nextStreamHint')}
              onPress={() => {
                handleNextStream();
                close();
              }}
              testID='garden-stream-more-next'
            />
          ) : null}
        </>
      )}
    >
      <View style={styles.modeRow}>
        <SegmentedControl<GardenStreamMode>
          value={mode}
          onValueChange={(next) => {
            setMode(next);
            setHintedIndex(null);
          }}
          options={[
            {
              value: 'puzzles',
              label: t('games.gardenStream.modes.puzzles'),
              testID: 'garden-stream-mode-puzzles',
            },
            {
              value: 'free-build',
              label: t('games.gardenStream.modes.freeBuild'),
              testID: 'garden-stream-mode-free-build',
            },
          ]}
        />
      </View>

      <GardenStreamBoard
        board={activeBoard}
        flow={flow}
        mode={mode}
        freeBuildTool={freeBuildTool}
        tileSize={tileSize}
        transposed={transposed}
        hintedIndex={mode === 'puzzles' ? hintedIndex : null}
        reducedMotion={reducedMotion}
        onTilePress={handleTilePress}
        onTileSwipe={handleTileRotate}
        onPaintStreamStep={handlePaintStreamStep}
        accessibilityLabel={t('games.gardenStream.boardAccessibility')}
      />

      {mode === 'free-build' ? (
        <View style={styles.toolRow} testID='garden-stream-freebuild-tools'>
          <SegmentedControl<FreeBuildTool>
            value={freeBuildTool}
            onValueChange={setFreeBuildTool}
            options={[
              {
                value: 'change',
                label: t('games.gardenStream.freeBuildTools.change'),
                testID: 'garden-stream-tool-change',
              },
              {
                value: 'rotate',
                label: t('games.gardenStream.freeBuildTools.rotate'),
                testID: 'garden-stream-tool-rotate',
              },
            ]}
          />
        </View>
      ) : null}

      {isPuzzleComplete ? (
        <View
          style={[
            styles.completionCard,
            { backgroundColor: colors.surface, borderColor: colors.mossInk },
            tonalLip(colors.lip, false, Space.xs),
          ]}
          testID='garden-stream-completion'
        >
          <View
            style={styles.completionArt}
            accessibilityElementsHidden
            importantForAccessibility='no-hide-descendants'
            aria-hidden
          >
            {settings.showMochiInGames ? (
              <Mochi size='sm' animate={false} testID='garden-stream-completion-mochi' />
            ) : null}
            <View
              style={[
                styles.completionBadge,
                { backgroundColor: colors.moss, borderColor: colors.mossInk },
              ]}
            >
              <ControlIcon name='check' color={colors.mossInk} size={22} strokeWidth={2.5} />
            </View>
          </View>
          <Text
            style={[TypeStyle.title, styles.completionText, { color: colors.text }]}
            accessibilityLiveRegion='polite'
          >
            {t('games.gardenStream.completed')}
          </Text>
          <AppButton
            label={t('games.gardenStream.nextStream')}
            accessibilityHint={t('games.gardenStream.nextStreamHint')}
            icon='next'
            variant='primary'
            size='md'
            onPress={handleNextStream}
            testID='garden-stream-next'
          />
        </View>
      ) : null}

      {mode === 'puzzles' && showPressureMetrics ? (
        <Text
          style={[TypeStyle.helper, styles.progressText, { color: colors.textLight }]}
          testID='garden-stream-progress'
        >
          {`${t('games.gardenStream.streamProgress', {
            current: (puzzleIndex % puzzles.length) + 1,
            total: puzzles.length,
          })} · ${t('games.gardenStream.completedCount', { count: completedCount })}`}
        </Text>
      ) : null}
    </GameShell>
  );
};

const styles = StyleSheet.create({
  stage: {
    gap: Space.md,
    padding: Space.sm,
  },
  modeRow: {
    width: '100%',
    maxWidth: 340,
  },
  toolRow: {
    width: '100%',
    maxWidth: 340,
  },
  completionCard: {
    width: '100%',
    maxWidth: 420,
    borderRadius: Radius.card,
    borderWidth: 1.5,
    paddingHorizontal: Space.lg,
    paddingVertical: Space.base,
    gap: Space.sm,
    alignItems: 'center',
  },
  completionArt: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Space.sm,
  },
  completionBadge: {
    width: HitTarget.min,
    height: HitTarget.min,
    borderRadius: Radius.full,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  completionText: {
    textAlign: 'center',
  },
  progressText: {
    textAlign: 'center',
  },
});
