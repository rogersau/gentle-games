import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import { StarDotsBoard } from '../components/StarDotsBoard';
import { useSettings } from '../context/SettingsContext';
import { getGameSettings, type StarDotsLabelMode } from '../games/settings';
import type { TranslationKey } from '../i18n/types';
import { AppButton, SegmentedControl } from '../ui/components';
import { GameCompletion, GameShell } from '../ui/components/GameShell';
import { calculateGameBoardSize, useMeasuredGameViewport } from '../ui/gameLayout';
import { Space, TypeStyle } from '../ui/tokens';
import { getGamePresentationPolicy } from '../utils/gamePresentationPolicy';
import { playChimeNote, unloadChimeSounds } from '../utils/softChimesAudio';
import {
  CONSTELLATIONS,
  MAX_FREE_STARS,
  createFreeStar,
  evaluateStarTap,
  findOpenStarPosition,
  getNextConstellationIndex,
  getStarChimeNote,
  isConstellationComplete,
  stepBackStar,
  type FreeStar,
  type StarDotsPlayMode,
} from '../utils/starDotsLogic';
import { useReducedMotion, useThemeColors } from '../utils/theme';

const PLAY_MODES: readonly StarDotsPlayMode[] = ['numbers', 'dots', 'free'];
const MAX_FREE_UNDO_STEPS = 24;
const NUDGE_DURATION_MS = 2200;
const AUTO_ADVANCE_MS = 1800;

export const StarDotsScreen: React.FC = () => {
  const navigation = useNavigation();
  const { t } = useTranslation();
  const { colors } = useThemeColors();
  const { settings, updateGameSettings } = useSettings();
  const reducedMotion = useReducedMotion();
  const { viewport, onLayout } = useMeasuredGameViewport();
  const starDotsSettings = getGameSettings(settings, 'star-dots');
  const { showPressureMetrics } = getGamePresentationPolicy(settings);
  const autoAdvance = settings.autoAdvance !== false;

  const [mode, setMode] = useState<StarDotsPlayMode>(starDotsSettings.labelMode);
  const [constellationIndex, setConstellationIndex] = useState(0);
  const [connectedCount, setConnectedCount] = useState(0);
  const [nudged, setNudged] = useState(false);
  const [nudgeNonce, setNudgeNonce] = useState(0);

  const [freeStars, setFreeStars] = useState<FreeStar[]>([]);
  const [freeUndoStack, setFreeUndoStack] = useState<FreeStar[][]>([]);
  const freeStarsRef = useRef<FreeStar[]>(freeStars);
  freeStarsRef.current = freeStars;
  const freeStarCounterRef = useRef(0);
  const lastLabelModeRef = useRef<StarDotsLabelMode>(starDotsSettings.labelMode);
  const nudgeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const boardSize = useMemo(
    () =>
      calculateGameBoardSize(viewport, {
        horizontalPadding: Space.md * 2 + Space.base * 2 + 6,
        verticalReserve: 244,
        compactMinHeight: 230,
        maxHeightRatio: 0.56,
      }),
    [viewport],
  );

  const constellation = CONSTELLATIONS[constellationIndex] ?? CONSTELLATIONS[0];
  const totalStars = constellation.stars.length;
  const isComplete = mode !== 'free' && isConstellationComplete(connectedCount, totalStars);
  const constellationName = t(constellation.nameKey);

  const clearNudge = useCallback(() => {
    if (nudgeTimerRef.current) {
      clearTimeout(nudgeTimerRef.current);
      nudgeTimerRef.current = null;
    }
    setNudged(false);
  }, []);

  useEffect(() => {
    if (starDotsSettings.labelMode !== lastLabelModeRef.current) {
      lastLabelModeRef.current = starDotsSettings.labelMode;
      setMode((current) => (current === 'free' ? current : starDotsSettings.labelMode));
    }
  }, [starDotsSettings.labelMode]);

  useEffect(() => {
    if (!settings.soundEnabled) unloadChimeSounds();
  }, [settings.soundEnabled]);

  useEffect(
    () => () => {
      if (nudgeTimerRef.current) clearTimeout(nudgeTimerRef.current);
      unloadChimeSounds();
    },
    [],
  );

  const ringStarNote = useCallback(
    (starIndex: number) => {
      if (!settings.soundEnabled || settings.soundVolume <= 0) return;
      const note = getStarChimeNote(starIndex);
      playChimeNote(note.barIndex, note.frequency, 'harp', settings);
    },
    [settings],
  );

  const handleSelectConstellation = useCallback(
    (index: number) => {
      clearNudge();
      setConstellationIndex(index);
      setConnectedCount(0);
    },
    [clearNudge],
  );

  const handleNextConstellation = useCallback(() => {
    clearNudge();
    setConstellationIndex((prev) => getNextConstellationIndex(prev));
    setConnectedCount(0);
  }, [clearNudge]);

  useEffect(() => {
    if (!isComplete || !autoAdvance) return;
    const timer = setTimeout(() => {
      handleNextConstellation();
    }, AUTO_ADVANCE_MS);
    return () => clearTimeout(timer);
  }, [autoAdvance, handleNextConstellation, isComplete]);

  const handleModeChange = useCallback(
    (next: StarDotsPlayMode) => {
      clearNudge();
      setMode(next);
      if (next === 'numbers' || next === 'dots') {
        lastLabelModeRef.current = next;
        void updateGameSettings('star-dots', { labelMode: next });
      }
    },
    [clearNudge, updateGameSettings],
  );

  const handleTapStar = useCallback(
    (index: number) => {
      const result = evaluateStarTap(index, connectedCount, totalStars);
      if (result.accepted) {
        clearNudge();
        setConnectedCount(result.nextConnectedCount);
        ringStarNote(index);
        return;
      }
      if (!result.completed) {
        if (nudgeTimerRef.current) clearTimeout(nudgeTimerRef.current);
        setNudged(true);
        setNudgeNonce((n) => n + 1);
        nudgeTimerRef.current = setTimeout(() => {
          setNudged(false);
          nudgeTimerRef.current = null;
        }, NUDGE_DURATION_MS);
      }
    },
    [clearNudge, connectedCount, ringStarNote, totalStars],
  );

  const handleConnectNextStar = useCallback(() => {
    if (isComplete) return;
    handleTapStar(connectedCount);
  }, [connectedCount, handleTapStar, isComplete]);

  const handleUndo = useCallback(() => {
    clearNudge();
    setConnectedCount((prev) => stepBackStar(prev));
  }, [clearNudge]);

  const handleRestartSky = useCallback(() => {
    clearNudge();
    setConnectedCount(0);
  }, [clearNudge]);

  const commitFreeStars = useCallback((next: FreeStar[]) => {
    const previous = freeStarsRef.current;
    freeStarsRef.current = next;
    setFreeUndoStack((stack) => [...stack.slice(-(MAX_FREE_UNDO_STEPS - 1)), previous]);
    setFreeStars(next);
  }, []);

  const handleAddFreeStar = useCallback(
    (x: number, y: number) => {
      const current = freeStarsRef.current;
      if (current.length >= MAX_FREE_STARS) return;
      const counter = freeStarCounterRef.current;
      freeStarCounterRef.current += 1;
      const star = createFreeStar(x, y, counter, boardSize.width, boardSize.height);
      commitFreeStars([...current, star]);
      ringStarNote(current.length);
    },
    [boardSize.height, boardSize.width, commitFreeStars, ringStarNote],
  );

  const handleAddFreeStarAccessible = useCallback(() => {
    const current = freeStarsRef.current;
    if (current.length >= MAX_FREE_STARS) return;
    const pos = findOpenStarPosition(current, boardSize.width, boardSize.height);
    handleAddFreeStar(pos.x, pos.y);
  }, [boardSize.height, boardSize.width, handleAddFreeStar]);

  const handleFreeUndo = useCallback(() => {
    setFreeUndoStack((stack) => {
      if (stack.length === 0) return stack;
      const previous = stack[stack.length - 1];
      freeStarsRef.current = previous;
      setFreeStars(previous);
      return stack.slice(0, -1);
    });
  }, []);

  const handleClearFreeSky = useCallback(() => {
    if (freeStarsRef.current.length === 0) return;
    commitFreeStars([]);
  }, [commitFreeStars]);

  const prompt = useMemo(() => {
    if (mode === 'free') return t('games.starDots.freeInstruction');
    if (isComplete) return t('games.starDots.completed', { name: constellationName });
    if (nudged) {
      return mode === 'numbers'
        ? t('games.starDots.nudgeNumbers', { number: connectedCount + 1 })
        : t('games.starDots.nudgeDots');
    }
    return t(
      mode === 'numbers' ? 'games.starDots.numbersInstruction' : 'games.starDots.dotsInstruction',
    );
  }, [connectedCount, constellationName, isComplete, mode, nudged, t]);

  const freeSkyFull = freeStars.length >= MAX_FREE_STARS;

  return (
    <GameShell
      onLayout={onLayout}
      testID='star-dots-screen'
      title={t('games.starDots.title')}
      prompt={prompt}
      onHome={() => navigation.goBack()}
      stageStyle={styles.stage}
      actions={
        mode === 'free' ? (
          <View style={styles.actionRow} testID='star-dots-free-actions'>
            <AppButton
              size='sm'
              variant='primary'
              icon='sparkle'
              label={t('games.starDots.addStar')}
              accessibilityHint={t('games.starDots.addStarHint')}
              disabled={freeSkyFull}
              onPress={handleAddFreeStarAccessible}
              testID='star-dots-add-star'
            />
            <AppButton
              size='sm'
              variant='secondary'
              icon='undo'
              label={t('games.starDots.undo')}
              accessibilityHint={t('games.starDots.undoHint')}
              disabled={freeUndoStack.length === 0}
              onPress={handleFreeUndo}
              testID='star-dots-free-undo'
            />
            <AppButton
              size='sm'
              variant='ghost'
              icon='bin'
              label={t('games.starDots.clear')}
              accessibilityHint={t('games.starDots.clearHint')}
              disabled={freeStars.length === 0}
              onPress={handleClearFreeSky}
              testID='star-dots-free-clear'
            />
          </View>
        ) : (
          <View style={styles.actionRow} testID='star-dots-actions'>
            {isComplete ? (
              <AppButton
                size='sm'
                variant='primary'
                icon='moon'
                label={t('games.starDots.nextSky')}
                accessibilityHint={t('games.starDots.nextSkyHint')}
                onPress={handleNextConstellation}
                testID='star-dots-next-sky'
              />
            ) : (
              <AppButton
                size='sm'
                variant='primary'
                icon='sparkle'
                label={t('games.starDots.connectNext')}
                accessibilityHint={t('games.starDots.connectNextHint')}
                onPress={handleConnectNextStar}
                testID='star-dots-connect-next'
              />
            )}
            <AppButton
              size='sm'
              variant='ghost'
              icon='undo'
              label={t('games.starDots.undo')}
              accessibilityHint={t('games.starDots.undoHint')}
              disabled={connectedCount === 0}
              onPress={handleUndo}
              testID='star-dots-undo'
            />
            {!isComplete ? (
              <AppButton
                size='sm'
                variant='secondary'
                icon='moon'
                label={t('games.starDots.newSky')}
                accessibilityHint={t('games.starDots.newSkyHint')}
                onPress={handleNextConstellation}
                testID='star-dots-new-sky'
              />
            ) : null}
          </View>
        )
      }
      more={(close) => (
        <>
          <Text accessibilityRole='header' style={[TypeStyle.label, { color: colors.textLight }]}>
            {t('games.starDots.chooseSky')}
          </Text>
          {CONSTELLATIONS.map((item, idx) => {
            const isCurrent = mode !== 'free' && idx === constellationIndex;
            return (
              <AppButton
                key={item.id}
                icon={isCurrent ? 'check' : 'sparkle'}
                variant={isCurrent ? 'secondary' : 'ghost'}
                label={t(item.nameKey)}
                accessibilityHint={t('games.starDots.chooseSkyHint')}
                onPress={() => {
                  if (mode === 'free') setMode(lastLabelModeRef.current);
                  handleSelectConstellation(idx);
                  close();
                }}
                testID={`star-dots-pick-${item.id}`}
              />
            );
          })}
          {mode !== 'free' && connectedCount > 0 ? (
            <AppButton
              icon='repeat'
              variant='ghost'
              label={t('games.starDots.restartSky')}
              accessibilityHint={t('games.starDots.restartSkyHint')}
              onPress={() => {
                handleRestartSky();
                close();
              }}
              testID='star-dots-restart-sky'
            />
          ) : null}
        </>
      )}
    >
      <View style={styles.modeRow}>
        <SegmentedControl<StarDotsPlayMode>
          value={mode}
          onValueChange={handleModeChange}
          options={PLAY_MODES.map((value) => ({
            value,
            label: t(`games.starDots.modes.${value}` as TranslationKey),
            testID: `star-dots-mode-${value}`,
          }))}
        />
      </View>

      <StarDotsBoard
        width={boardSize.width}
        height={boardSize.height}
        mode={mode}
        constellation={constellation}
        connectedCount={connectedCount}
        isComplete={isComplete}
        nudged={nudged}
        nudgeNonce={nudgeNonce}
        freeStars={freeStars}
        reducedMotion={reducedMotion}
        onTapStar={handleTapStar}
        onAddFreeStar={handleAddFreeStar}
        onAddFreeStarAccessible={handleAddFreeStarAccessible}
        accessibilityLabel={t(
          mode === 'free'
            ? 'games.starDots.freeBoardAccessibility'
            : 'games.starDots.boardAccessibility',
        )}
      />

      {mode !== 'free' ? (
        <View style={styles.captionRow}>
          <Text
            style={[TypeStyle.label, styles.constellationName, { color: colors.text }]}
            testID='star-dots-constellation-name'
          >
            {constellationName}
          </Text>
          {showPressureMetrics ? (
            <Text
              style={[TypeStyle.helper, { color: colors.textLight }]}
              testID='star-dots-progress'
            >
              {t('games.starDots.progress', { count: connectedCount, total: totalStars })}
            </Text>
          ) : null}
        </View>
      ) : freeSkyFull ? (
        <Text style={[TypeStyle.helper, { color: colors.textLight }]} testID='star-dots-sky-full'>
          {t('games.starDots.skyFull')}
        </Text>
      ) : null}

      {isComplete && !autoAdvance ? (
        <GameCompletion
          message={t('games.starDots.completed', { name: constellationName })}
          onReplay={handleNextConstellation}
          onHome={() => navigation.goBack()}
          testID='star-dots-completion'
        />
      ) : null}
    </GameShell>
  );
};

const styles = StyleSheet.create({
  stage: {
    gap: Space.sm,
    padding: Space.sm,
  },
  modeRow: {
    width: '100%',
    maxWidth: 380,
  },
  actionRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    alignItems: 'center',
    gap: Space.sm,
  },
  captionRow: {
    width: '100%',
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    alignItems: 'center',
    gap: Space.sm,
  },
  constellationName: {
    textAlign: 'center',
  },
});
