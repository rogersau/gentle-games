import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import {
  type BallColorScheme,
  BreathingBall,
  type BreathingBallRef,
  defaultColorSchemes,
} from '../components/BreathingBall';
import { Mochi } from '../components/Mochi';
import { useReducedMotion, useThemeColors } from '../utils/theme';
import { useBackgroundMusic } from '../utils/music';
import { useSettings } from '../context/SettingsContext';
import type { ThemeColors } from '../types';
import { AppButton } from '../ui/components';
import { ControlIcon } from '../ui/components/ControlIcon';
import { Radius, Space, TypeStyle, tonalLip } from '../ui/tokens';
import { GameShell, GameCompletion } from '../ui/components/GameShell';
import { getGameSettings } from '../games/settings';

type Activity = { mode: 'opening' | 'complete' } | { mode: 'active'; paused: boolean };

const MAX_BALL_SIZE = 250;
const STATIC_PROGRESS_THRESHOLDS = [0.25, 0.5, 0.75, 1] as const;
const A11Y_HIDDEN = {
  'aria-hidden': true as const,
  accessibilityElementsHidden: true,
  importantForAccessibility: 'no-hide-descendants' as const,
};

const getGardenPalette = (colors: ThemeColors) => {
  const mossInk = colors.mossInk ?? colors.sageInk ?? colors.textLight ?? colors.text;
  return {
    mossInk,
    mossFill: colors.moss ?? colors.sage ?? colors.surface ?? colors.background,
    playLip: colors.lip ?? colors.border ?? mossInk,
  };
};

const getBallSizeProps = (size: number) => ({
  size,
  baseSize: Math.min(120, size * 0.5),
  expandSize: Math.min(230, size * 0.92),
  showCycleCount: false as const,
});

interface BreathingVisualStageProps {
  ballRef: React.RefObject<BreathingBallRef | null>;
  ballSize: number;
  colorScheme: BallColorScheme;
  visualCue: boolean;
  paused: boolean;
  phase: 'inhale' | 'exhale';
  onPhaseChange: (phase: 'inhale' | 'exhale') => void;
  onCycleComplete: (count: number) => void;
  onTogglePause: () => void;
}

const BreathingVisualStage: React.FC<BreathingVisualStageProps> = ({
  ballRef,
  ballSize,
  colorScheme,
  visualCue,
  paused,
  phase,
  onPhaseChange,
  onCycleComplete,
  onTogglePause,
}) => {
  const { t } = useTranslation();
  const { colors } = useThemeColors();
  const { settings } = useSettings();
  const motionEnabled = !useReducedMotion();
  const showMochi = settings.showMochiInGames;
  const [progress, setProgress] = useState(0);
  const { mossInk, mossFill } = getGardenPalette(colors);
  const phasePrompt = t(
    paused
      ? 'games.breathingGarden.paused'
      : phase === 'inhale'
        ? 'games.breathingGarden.inhale'
        : 'games.breathingGarden.exhale',
  );

  return (
    <>
      <Pressable
        onPress={onTogglePause}
        accessibilityRole='button'
        accessibilityLabel={t(
          paused ? 'games.breathingGarden.resume' : 'games.breathingGarden.pause',
        )}
        testID='breathing-ball-toggle'
        style={[styles.center, styles.garden]}
      >
        <View
          {...A11Y_HIDDEN}
          pointerEvents='none'
          style={[
            styles.center,
            styles.ballContainer,
            { width: ballSize, height: ballSize },
            !visualCue && styles.hiddenCue,
          ]}
          testID={visualCue ? 'breathing-ball' : undefined}
        >
          <BreathingBall
            ref={ballRef}
            {...getBallSizeProps(ballSize)}
            colorScheme={colorScheme}
            autoStart
            reducedMotion={!motionEnabled}
            showVisual={visualCue}
            onPhaseChange={onPhaseChange}
            onCycleComplete={onCycleComplete}
            onProgress={visualCue && (!motionEnabled || showMochi) ? setProgress : undefined}
          />
        </View>
        {visualCue && showMochi ? (
          <View {...A11Y_HIDDEN} pointerEvents='none' style={styles.breathingMochi}>
            <Mochi
              size='sm'
              breathingPhase={motionEnabled ? phase : null}
              breathingProgress={progress}
              animate={motionEnabled}
            />
          </View>
        ) : null}
      </Pressable>
      <Text
        style={[TypeStyle.h3, styles.phasePrompt, { color: colors.text }]}
        accessibilityLiveRegion='polite'
      >
        {phasePrompt}
      </Text>
      <View {...A11Y_HIDDEN} style={styles.phaseRow} testID='breathing-phase-chips'>
        {(['inhale', 'exhale'] as const).map((chipPhase) => {
          const active = !paused && phase === chipPhase;
          return (
            <View
              key={chipPhase}
              style={[
                styles.center,
                styles.phaseChip,
                active
                  ? { backgroundColor: mossFill, borderColor: mossInk }
                  : {
                      backgroundColor: colors.surface ?? colors.background,
                      borderColor: colors.line ?? colors.border ?? colors.background,
                    },
              ]}
            >
              <Text style={[TypeStyle.label, { color: active ? mossInk : colors.textLight }]}>
                {t(
                  chipPhase === 'inhale'
                    ? 'games.breathingGarden.phaseIn'
                    : 'games.breathingGarden.phaseOut',
                )}
              </Text>
            </View>
          );
        })}
      </View>
      {!motionEnabled && visualCue ? (
        <View style={styles.phaseDots} testID='breathing-static-progress'>
          {STATIC_PROGRESS_THRESHOLDS.map((threshold) => (
            <View
              key={threshold}
              style={[
                styles.dot,
                { borderColor: mossInk, backgroundColor: mossFill },
                progress >= threshold && { backgroundColor: mossInk },
              ]}
            />
          ))}
        </View>
      ) : null}
    </>
  );
};

export const BreathingGardenScreen: React.FC = () => {
  const navigation = useNavigation();
  const { width: windowWidth } = useWindowDimensions();
  const { colors } = useThemeColors();
  const { settings } = useSettings();
  const { sessionLength, visualCue } = getGameSettings(settings, 'breathing-garden');
  const motionEnabled = !useReducedMotion();
  const { t } = useTranslation();
  const { isPlaying, toggleMusic, stopMusic } = useBackgroundMusic();

  const [colorIndex, setColorIndex] = useState(0);
  const [activity, setActivity] = useState<Activity>({ mode: 'opening' });
  const [phase, setPhase] = useState<'inhale' | 'exhale'>('inhale');
  const [completedBreaths, setCompletedBreaths] = useState(0);
  const activityRef = useRef(activity);
  const ballRef = useRef<BreathingBallRef>(null);

  const isPaced = activity.mode === 'active';
  const paused = isPaced && activity.paused;
  const ballSize = Math.max(1, Math.min(MAX_BALL_SIZE, windowWidth - Space.lg * 4));
  const colorScheme = defaultColorSchemes[colorIndex];
  const { mossInk, mossFill, playLip } = getGardenPalette(colors);

  const changeActivity = useCallback((next: Activity) => {
    activityRef.current = next;
    setActivity(next);
  }, []);

  const pause = useCallback(() => {
    const current = activityRef.current;
    if (current.mode === 'active' && !current.paused) {
      ballRef.current?.pause();
      changeActivity({ mode: 'active', paused: true });
    }
    stopMusic();
  }, [changeActivity, stopMusic]);

  useFocusEffect(useCallback(() => pause, [pause]));

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state !== 'active') pause();
    });
    return () => sub.remove();
  }, [pause]);

  const begin = () => {
    setCompletedBreaths(0);
    setPhase('inhale');
    changeActivity({ mode: 'active', paused: false });
  };

  const finishActivity = useCallback(() => {
    ballRef.current?.pause();
    stopMusic();
    changeActivity({ mode: 'complete' });
  }, [changeActivity, stopMusic]);

  const handleCycleComplete = useCallback(
    (count: number) => {
      if (activityRef.current.mode === 'active' && sessionLength !== 'open-ended') {
        if (count >= sessionLength) finishActivity();
        else setCompletedBreaths(count);
      }
    },
    [finishActivity, sessionLength],
  );

  const handleBack = () => {
    pause();
    navigation.goBack();
  };

  const togglePause = useCallback(() => {
    const current = activityRef.current;
    if (current.mode !== 'active') return;
    if (current.paused) {
      ballRef.current?.resume();
      changeActivity({ mode: 'active', paused: false });
    } else {
      pause();
    }
  }, [changeActivity, pause]);

  const playBadge = (
    <View
      style={[
        styles.center,
        styles.playBadge,
        visualCue && styles.playOverlay,
        { backgroundColor: mossFill, borderColor: mossInk },
        tonalLip(playLip),
      ]}
    >
      <ControlIcon name='play' size={34} strokeWidth={2.2} color={mossInk} />
    </View>
  );

  return (
    <GameShell
      testID='breathing-garden-screen'
      title={t('games.breathingGarden.title')}
      onHome={handleBack}
      actions={
        activity.mode === 'opening' ? (
          <AppButton
            icon='play'
            size='lg'
            label={t('games.breathingGarden.start')}
            onPress={begin}
            testID='breathing-start'
          />
        ) : isPaced ? (
          <AppButton
            icon={paused ? 'play' : 'pause'}
            label={t(paused ? 'games.breathingGarden.resume' : 'games.breathingGarden.pause')}
            onPress={togglePause}
            variant={paused ? 'primary' : 'secondary'}
            size='md'
            testID={paused ? 'breathing-resume' : 'breathing-pause'}
          />
        ) : null
      }
      more={
        activity.mode === 'complete'
          ? undefined
          : (close) => (
              <>
                {isPaced && (
                  <AppButton
                    icon='stop'
                    variant='ghost'
                    label={t('games.breathingGarden.stop')}
                    onPress={() => {
                      close();
                      finishActivity();
                    }}
                    testID='breathing-stop'
                  />
                )}
                <AppButton
                  icon='circle'
                  label={t('games.breathingGarden.changeColor')}
                  disabled={!visualCue}
                  onPress={() => setColorIndex((i) => (i + 1) % defaultColorSchemes.length)}
                  variant='ghost'
                />
                <AppButton
                  icon='sound'
                  label={t(
                    isPlaying ? 'games.breathingGarden.musicOff' : 'games.breathingGarden.musicOn',
                  )}
                  onPress={toggleMusic}
                  variant='ghost'
                  disabled={!settings.soundEnabled}
                  testID='breathing-music'
                />
              </>
            )
      }
    >
      {activity.mode === 'opening' && (
        <Pressable
          onPress={begin}
          accessibilityRole='button'
          accessibilityLabel={t('games.breathingGarden.start')}
          testID='breathing-start-ball'
          style={[styles.center, styles.opening]}
        >
          {visualCue ? (
            <View
              {...A11Y_HIDDEN}
              pointerEvents='none'
              style={[styles.center, styles.ballContainer, { width: ballSize, height: ballSize }]}
            >
              <BreathingBall
                {...getBallSizeProps(ballSize)}
                colorScheme={colorScheme}
                autoStart={false}
                reducedMotion={!motionEnabled}
                showVisual
              />
              {playBadge}
            </View>
          ) : (
            playBadge
          )}
        </Pressable>
      )}
      {activity.mode === 'complete' && (
        <GameCompletion
          testID='breathing-complete'
          message={t('games.breathingGarden.finished')}
          onReplay={begin}
          onHome={handleBack}
        />
      )}
      {isPaced && (
        <View style={[styles.center, styles.breathCard]}>
          <BreathingVisualStage
            ballRef={ballRef}
            ballSize={ballSize}
            colorScheme={colorScheme}
            visualCue={visualCue}
            paused={paused}
            phase={phase}
            onPhaseChange={setPhase}
            onCycleComplete={handleCycleComplete}
            onTogglePause={togglePause}
          />
          {sessionLength !== 'open-ended' && (
            <View
              style={styles.progressDots}
              accessible
              accessibilityRole='progressbar'
              accessibilityLabel={t('games.breathingGarden.sessionProgress')}
              accessibilityValue={{ min: 0, max: sessionLength, now: completedBreaths }}
            >
              {Array.from({ length: sessionLength }, (_, index) => (
                <View
                  key={index}
                  testID={`breathing-session-dot-${index}`}
                  style={[
                    styles.dot,
                    { borderColor: mossInk },
                    index < completedBreaths && { backgroundColor: mossInk },
                  ]}
                />
              ))}
            </View>
          )}
        </View>
      )}
    </GameShell>
  );
};

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center' },
  opening: { width: '100%', paddingVertical: Space.lg },
  breathCard: {
    width: '100%',
    maxWidth: 620,
    paddingTop: Space.sm,
    paddingBottom: Space.base,
    gap: Space.md,
  },
  garden: { width: '100%', position: 'relative', paddingVertical: Space.sm },
  phasePrompt: { textAlign: 'center', marginTop: Space.xs },
  ballContainer: { position: 'relative' },
  playBadge: { width: 84, height: 84, borderRadius: Radius.full, borderWidth: 2 },
  playOverlay: { position: 'absolute', width: 76, height: 76 },
  breathingMochi: { position: 'absolute', right: Space.xs, bottom: 0 },
  phaseRow: { flexDirection: 'row', justifyContent: 'center', gap: Space.sm },
  phaseChip: {
    minWidth: 76,
    minHeight: 36,
    paddingHorizontal: Space.base,
    paddingVertical: Space.xs,
    borderRadius: Radius.full,
    borderWidth: 1.5,
  },
  hiddenCue: { display: 'none' },
  progressDots: { flexDirection: 'row', justifyContent: 'center', flexWrap: 'wrap', gap: Space.sm },
  dot: { width: 14, height: 14, borderRadius: 7, borderWidth: 2 },
  phaseDots: { flexDirection: 'row', gap: Space.sm },
});
