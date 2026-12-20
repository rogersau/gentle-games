import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useTranslation } from 'react-i18next';
import { ThemeColors, Tile as TileType } from '../types';
import {
  calculateMemorySnapBoardSize,
  checkGameComplete,
  checkMatch,
  formatTime,
  generateTiles,
} from '../utils/gameLogic';
import { playCompleteSound, playFlipSound, playMatchSound } from '../utils/sounds';
import { useSettings } from '../context/SettingsContext';
import { useThemeColors } from '../utils/theme';
import { AppButton } from '../ui/components';
import { GameCompletion } from '../ui/components/GameShell';
import { Space, TypeStyle } from '../ui/tokens';
import { useTrackedTimeouts } from '../utils/useTrackedTimeouts';
import { getGameSettings, MemorySnapPreviewMode } from '../games/settings';
import { Tile } from './Tile';

interface GameBoardProps {
  onGameComplete: (time: number) => void;
  onBackPress?: () => void;
  bottomInset?: number;
  renderStats?: (stats: { time: string; moves: number }) => React.ReactNode;
  onPositiveEvent?: () => void;
  renderShell?: (
    prompt: string,
    action: React.ReactNode,
    board: React.ReactNode,
  ) => React.ReactNode;
}
interface MemorySnapRound {
  tiles: TileType[];
  selectedTileIds: string[];
  seenTileIds: string[];
  hintedTileId: string | null;
  isPreview: boolean;
  startTime: number | null;
  endTime: number | null;
  moves: number;
}

const PREVIEW_MS: Record<MemorySnapPreviewMode, number | null> = {
  none: null,
  'until-ready': null,
  '4-seconds': 4000,
  '8-seconds': 8000,
};
const emptyRound: MemorySnapRound = {
  tiles: [],
  selectedTileIds: [],
  seenTileIds: [],
  hintedTileId: null,
  isPreview: false,
  startTime: null,
  endTime: null,
  moves: 0,
};
const unflipIds = (tiles: TileType[], ids: string[]) =>
  tiles.map((tile) => (ids.includes(tile.id) ? { ...tile, isFlipped: false } : tile));

export const GameBoard: React.FC<GameBoardProps> = ({
  onGameComplete,
  onBackPress,
  bottomInset = 0,
  renderStats,
  onPositiveEvent,
  renderShell,
}) => {
  const { width: screenWidth, height: screenHeight } = useWindowDimensions();
  const { settings } = useSettings();
  const { colors } = useThemeColors();
  const { t } = useTranslation();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const { pairCount, previewMode, mismatchDuration, hintEnabled } = getGameSettings(
    settings,
    'memory-snap',
  );
  const { theme, pressureFreeMode } = settings;
  const { queueTimeout, clearAllTimeouts } = useTrackedTimeouts();

  const [round, setRound] = useState(emptyRound);
  const [currentTime, setCurrentTime] = useState(Date.now);
  const roundRef = useRef(round);
  const commitRound = useCallback((nextRound: MemorySnapRound) => {
    // A second tap can arrive before React renders the result of the first.
    roundRef.current = nextRound;
    setRound(nextRound);
  }, []);

  const { tiles, selectedTileIds, isPreview, startTime, endTime, moves } = round;
  const isGameComplete = endTime !== null;
  const isMismatch = selectedTileIds.length === 2;
  const hintCandidate =
    hintEnabled && !isPreview && !isGameComplete && !selectedTileIds.length && !round.hintedTileId
      ? tiles.find(
          (tile) => !tile.isFlipped && !tile.isMatched && round.seenTileIds.includes(tile.id),
        )
      : undefined;

  const {
    tileSize,
    width: boardWidth,
    height: boardHeight,
  } = calculateMemorySnapBoardSize(
    { width: screenWidth - (renderShell ? 20 : 0), height: screenHeight },
    pairCount,
    bottomInset,
  );

  useEffect(() => {
    if (startTime === null || isGameComplete || pressureFreeMode) return;
    const interval = setInterval(() => setCurrentTime(Date.now()), 1000);
    return () => clearInterval(interval);
  }, [isGameComplete, pressureFreeMode, startTime]);

  const finishPreview = useCallback(() => {
    const current = roundRef.current;
    if (!current.isPreview) return;
    commitRound({
      ...current,
      isPreview: false,
      tiles: current.tiles.map((tile) => ({ ...tile, isFlipped: false })),
    });
  }, [commitRound]);

  const startNewGame = useCallback(() => {
    clearAllTimeouts();
    const newTiles = generateTiles(pairCount, theme);
    const preview = previewMode !== 'none';
    commitRound({
      ...emptyRound,
      isPreview: preview,
      tiles: preview ? newTiles.map((tile) => ({ ...tile, isFlipped: true })) : newTiles,
      seenTileIds: preview ? newTiles.map((tile) => tile.id) : [],
    });
    const duration = PREVIEW_MS[previewMode];
    if (duration !== null) queueTimeout(finishPreview, duration);
  }, [clearAllTimeouts, commitRound, finishPreview, pairCount, previewMode, queueTimeout, theme]);

  useEffect(() => {
    startNewGame();
    return () => clearAllTimeouts();
  }, [clearAllTimeouts, startNewGame]);

  const handleReady = () => {
    if (!roundRef.current.isPreview) return;
    clearAllTimeouts();
    finishPreview();
  };

  const handleHint = () => {
    const current = roundRef.current;
    if (!hintCandidate || current !== round) return;
    const { id } = hintCandidate;
    commitRound({
      ...current,
      hintedTileId: id,
      tiles: current.tiles.map((tile) => (tile.id === id ? { ...tile, isFlipped: true } : tile)),
    });
    queueTimeout(() => {
      const latest = roundRef.current;
      if (latest.hintedTileId !== id) return;
      commitRound({ ...latest, hintedTileId: null, tiles: unflipIds(latest.tiles, [id]) });
    }, mismatchDuration);
  };

  const dismissMismatch = useCallback(() => {
    const current = roundRef.current;
    commitRound({
      ...current,
      selectedTileIds: [],
      tiles: unflipIds(current.tiles, current.selectedTileIds),
    });
  }, [commitRound]);

  useEffect(() => {
    if (selectedTileIds.length !== 2) return;
    const timeout = setTimeout(() => {
      if (roundRef.current.selectedTileIds === selectedTileIds) dismissMismatch();
    }, mismatchDuration);
    return () => clearTimeout(timeout);
  }, [dismissMismatch, mismatchDuration, selectedTileIds]);

  const handleTilePress = (tileId: string) => {
    const current = roundRef.current;
    if (current.isPreview || current.endTime !== null) return;
    const tile = current.tiles.find((item) => item.id === tileId);
    if (!tile) return;

    let active = current;
    if (current.selectedTileIds.length === 2) {
      if (current.selectedTileIds.includes(tileId)) return dismissMismatch();
      if (tile.isFlipped || tile.isMatched) return;
      active = {
        ...current,
        selectedTileIds: [],
        tiles: unflipIds(current.tiles, current.selectedTileIds),
      };
    } else if (tile.isFlipped || tile.isMatched) return;

    if (active.hintedTileId !== null) clearAllTimeouts();

    const now = Date.now();
    const roundStart = active.startTime ?? now;
    if (active.startTime === null) setCurrentTime(now);
    const selection = [...active.selectedTileIds, tileId];
    const isTurn = selection.length === 2;
    const matched = isTurn && checkMatch(active.tiles, selection);
    const nextTiles = active.tiles.map((item) =>
      matched && selection.includes(item.id)
        ? { ...item, isFlipped: true, isMatched: true }
        : item.id === active.hintedTileId
          ? { ...item, isFlipped: false }
          : item.id === tileId
            ? { ...item, isFlipped: true }
            : item,
    );
    const complete = matched && checkGameComplete(nextTiles);
    commitRound({
      ...active,
      tiles: nextTiles,
      hintedTileId: null,
      startTime: roundStart,
      endTime: complete ? now : null,
      selectedTileIds: matched ? [] : selection,
      seenTileIds: active.seenTileIds.includes(tileId)
        ? active.seenTileIds
        : [...active.seenTileIds, tileId],
      moves: active.moves + Number(isTurn),
    });

    if (complete) {
      void playCompleteSound(settings);
      onGameComplete(Math.max(0, now - roundStart));
    } else if (matched) {
      void playMatchSound(settings);
      onPositiveEvent?.();
    } else {
      void playFlipSound(settings);
    }
  };

  const elapsed = startTime === null ? 0 : Math.max(0, (endTime ?? currentTime) - startTime);
  const timeString = startTime === null ? t('games.memorySnap.notStarted') : formatTime(elapsed);
  const instruction = isPreview
    ? t(
        previewMode === 'until-ready'
          ? 'games.memorySnap.previewUntilReady'
          : 'games.memorySnap.previewShowing',
      )
    : isMismatch
      ? t('games.memorySnap.mismatchWaiting')
      : selectedTileIds.length === 1
        ? t('games.memorySnap.chooseSecond')
        : t(isGameComplete ? 'common.againPrompt' : 'games.memorySnap.instruction');

  const completionCard = isGameComplete ? (
    <GameCompletion
      testID='memory-complete'
      message={t(pressureFreeMode ? 'games.memorySnap.completed' : 'games.memorySnap.completedIn', {
        time: formatTime(elapsed),
      })}
      onHome={() => onBackPress?.()}
      onReplay={startNewGame}
    />
  ) : null;

  const action = (
    <>
      {isPreview ? (
        <AppButton
          icon='play'
          label={t('games.memorySnap.ready')}
          onPress={handleReady}
          accessibilityHint={t('games.memorySnap.readyHint')}
          testID='memory-snap-ready'
        />
      ) : null}
      {!isPreview && !isGameComplete && hintEnabled && hintCandidate ? (
        <AppButton
          icon='eye'
          label={t('games.memorySnap.hint')}
          variant='secondary'
          onPress={handleHint}
          accessibilityHint={t('games.memorySnap.hintHint')}
          testID='memory-snap-hint'
        />
      ) : null}
      {renderShell ? completionCard : null}
    </>
  );

  const board = (
    <View style={styles.container}>
      {renderStats ? (
        renderStats({ time: timeString, moves })
      ) : !pressureFreeMode ? (
        <View style={styles.headerInfo}>
          <Text
            style={styles.timerText}
            accessibilityLabel={t('games.memorySnap.timeLabel', { time: timeString })}
            testID='memory-snap-timer'
          >
            {timeString}
          </Text>
          <Text
            style={styles.movesText}
            accessibilityLabel={t('games.memorySnap.moves', { count: moves })}
            testID='memory-snap-moves'
          >
            {t('games.memorySnap.moves', { count: moves })}
          </Text>
        </View>
      ) : null}
      {!renderShell && (
        <View style={styles.instructionArea}>
          <Text style={styles.instruction} accessibilityLiveRegion='polite' aria-live='polite'>
            {instruction}
          </Text>
        </View>
      )}
      <View
        style={[styles.board, { width: boardWidth, height: boardHeight }]}
        testID='memory-board'
      >
        {tiles.map((tile, index) => (
          <Tile
            key={tile.id}
            tile={tile}
            onPress={() => handleTilePress(tile.id)}
            size={tileSize}
            position={index + 1}
            locked={isPreview}
            isMismatch={isMismatch && selectedTileIds.includes(tile.id)}
          />
        ))}
      </View>
      {!renderShell && <View style={styles.controls}>{action}</View>}
      {!renderShell ? completionCard : null}
    </View>
  );

  return renderShell ? renderShell(instruction, action, board) : board;
};

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    container: { flex: 1, alignItems: 'center' },
    headerInfo: { flexDirection: 'row', alignItems: 'center', gap: Space.md },
    timerText: { ...TypeStyle.h3, color: colors.text, textAlign: 'center' },
    movesText: { ...TypeStyle.body, color: colors.textLight, textAlign: 'right' },
    instructionArea: {
      minHeight: TypeStyle.body.lineHeight * 2,
      justifyContent: 'center',
      marginBottom: Space.xs,
    },
    instruction: { ...TypeStyle.body, color: colors.textLight, textAlign: 'center' },
    board: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      justifyContent: 'center',
      alignItems: 'center',
    },
    controls: { justifyContent: 'center', alignItems: 'center', paddingTop: Space.sm },
  });
