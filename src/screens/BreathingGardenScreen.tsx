import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import { BreathingBall, BreathingBallRef, defaultColorSchemes } from '../components/BreathingBall';
import { Mochi } from '../components/Mochi';
import { useReducedMotion, useThemeColors } from '../utils/theme';
import { useBackgroundMusic } from '../utils/music';
import { useSettings } from '../context/SettingsContext';
import { AppButton } from '../ui/components';
import { ControlIcon } from '../ui/components/ControlIcon';
import { Radius, Space, TypeStyle, tonalLip } from '../ui/tokens';
import { GameShell, GameCompletion } from '../ui/components/GameShell';
import { getGameSettings } from '../games/settings';

type Activity = { mode: 'opening' | 'complete' } | { mode: 'active'; paused: boolean };

const MAX_BALL_SIZE = 250;

export const BreathingGardenScreen: React.FC = () => {
  const navigation = useNavigation();
  const { width: windowWidth } = useWindowDimensions();
  const { colors } = useThemeColors();
  const { settings } = useSettings();
  const breathingSettings = getGameSettings(settings, 'breathing-garden');
  const motionEnabled = !useReducedMotion();
  const { t } = useTranslation();
  const [colorIndex, setColorIndex] = useState(0);
  const [activity, setActivity] = useState<Activity>({ mode: 'opening' });
  const activityRef = useRef(activity);
  const [phase, setPhase] = useState<'inhale' | 'exhale'>('inhale');
  const [progress, setProgress] = useState(0);
  const [completedBreaths, setCompletedBreaths] = useState(0);
  const ballRef = useRef<BreathingBallRef>(null);
  const { isPlaying, toggleMusic, stopMusic } = useBackgroundMusic();
  const { sessionLength, visualCue } = breathingSettings;
  const { mode } = activity;
  const isPaced = mode === 'active';
  const paused = isPaced && activity.paused;
  const ballSize = Math.max(1, Math.min(MAX_BALL_SIZE, windowWidth - Space.lg * 4));
  const colorScheme = defaultColorSchemes[colorIndex];
  // Breathing is a moss activity: calm moss fills with moss-ink strokes (legacy fallbacks keep
  // partial test themes rendering).
  const mossInk = colors.mossInk ?? colors.sageInk ?? colors.textLight ?? colors.text;
  const mossFill = colors.moss ?? colors.sage ?? colors.surface ?? colors.background;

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
    const subscription = AppState.addEventListener('change', (state) => {
      if (state !== 'active') pause();
    });
    return () => subscription.remove();
  }, [pause]);

  const begin = () => {
    setCompletedBreaths(0);
    setPhase('inhale');
    setProgress(0);
    changeActivity({ mode: 'active', paused: false });
  };

  const finishActivity = useCallback(
    (nextMode: 'opening' | 'complete') => {
      ballRef.current?.pause();
      stopMusic();
      changeActivity({ mode: nextMode });
    },
    [changeActivity, stopMusic],
  );

  const handleCycleComplete = useCallback(
    (count: number) => {
      if (activityRef.current.mode === 'active' && sessionLength !== 'open-ended') {
        if (count >= sessionLength) {
          finishActivity('complete');
        } else {
          setCompletedBreaths(count);
        }
      }
    },
    [finishActivity, sessionLength],
  );

  const handleBack = () => {
    pause();
    navigation.goBack();
  };

  const togglePause = () => {
    if (activity.mode !== 'active') return;
    if (activity.paused) {
      ballRef.current?.resume();
      changeActivity({ mode: 'active', paused: false });
    } else {
      pause();
    }
  };

  const renderProgressDots = () => {
    if (sessionLength === 'open-ended' || mode !== 'active') return null;
    return (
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
              styles.progressDot,
              { borderColor: mossInk },
              index < completedBreaths && { backgroundColor: mossInk },
            ]}
          />
        ))}
      </View>
    );
  };

  const phasePrompt = t(
    paused
      ? 'games.breathingGarden.paused'
      : phase === 'inhale'
        ? 'games.breathingGarden.inhale'
        : 'games.breathingGarden.exhale',
  );
  const renderPhaseChips = () => (
    <View
      style={styles.phaseRow}
      aria-hidden
      accessibilityElementsHidden
      importantForAccessibility='no-hide-descendants'
      testID='breathing-phase-chips'
    >
      {(['inhale', 'exhale'] as const).map((chipPhase) => {
        const active = !paused && phase === chipPhase;
        return (
          <View
            key={chipPhase}
            style={[
              styles.phaseChip,
              active
                ? { backgroundColor: mossFill, borderColor: mossInk }
                : {
                    backgroundColor: colors.surface ?? colors.background,
                    borderColor: colors.line ?? colors.border ?? colors.background,
                  },
            ]}
          >
            <Text
              style={[
                TypeStyle.label,
                styles.phaseChipText,
                { color: active ? mossInk : colors.textLight },
              ]}
            >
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
  );

  const renderActivity = () => (
    <View style={styles.breathCard}>
      <Pressable
        onPress={togglePause}
        accessibilityRole='button'
        accessibilityLabel={t(
          paused ? 'games.breathingGarden.resume' : 'games.breathingGarden.pause',
        )}
        testID='breathing-ball-toggle'
        style={styles.garden}
      >
        <View
          style={[
            styles.ballContainer,
            { width: ballSize, height: ballSize },
            !visualCue && styles.hiddenCue,
          ]}
          pointerEvents='none'
          aria-hidden
          accessibilityElementsHidden
          importantForAccessibility='no-hide-descendants'
          testID={visualCue ? 'breathing-ball' : undefined}
        >
          <BreathingBall
            ref={ballRef}
            size={ballSize}
            baseSize={Math.min(120, ballSize * 0.5)}
            expandSize={Math.min(230, ballSize * 0.92)}
            colorScheme={colorScheme}
            autoStart
            reducedMotion={!motionEnabled}
            showVisual={visualCue}
            onPhaseChange={setPhase}
            onCycleComplete={handleCycleComplete}
            onProgress={
              visualCue && (!motionEnabled || settings.showMochiInGames) ? setProgress : undefined
            }
            showCycleCount={false}
          />
        </View>
        {visualCue && settings.showMochiInGames ? (
          <View
            style={styles.breathingMochi}
            pointerEvents='none'
            aria-hidden
            accessibilityElementsHidden
            importantForAccessibility='no-hide-descendants'
          >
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
      {renderPhaseChips()}
      {!motionEnabled && visualCue ? (
        <View style={styles.phaseDots} testID='breathing-static-progress'>
          {[0.25, 0.5, 0.75, 1].map((threshold) => (
            <View
              key={threshold}
              style={[
                styles.phaseDot,
                { borderColor: mossInk, backgroundColor: mossFill },
                progress >= threshold && { backgroundColor: mossInk },
              ]}
            />
          ))}
        </View>
      ) : null}
      {renderProgressDots()}
    </View>
  );

  const opening = mode === 'opening';
  const complete = mode === 'complete';

  const pauseOrResume = isPaced ? (
    <AppButton
      icon={paused ? 'play' : 'pause'}
      label={t(paused ? 'games.breathingGarden.resume' : 'games.breathingGarden.pause')}
      onPress={togglePause}
      variant={paused ? 'primary' : 'secondary'}
      size='md'
      testID={paused ? 'breathing-resume' : 'breathing-pause'}
    />
  ) : null;
  const playInk = mossInk;
  const playBg = mossFill;
  const playLip = colors.lip ?? colors.border ?? mossInk;

  return (
    <GameShell
      testID='breathing-garden-screen'
      title={t('games.breathingGarden.title')}
      onHome={handleBack}
      actions={
        opening ? (
          <AppButton
            icon='play'
            size='lg'
            label={t('games.breathingGarden.start')}
            onPress={begin}
            testID='breathing-start'
          />
        ) : (
          pauseOrResume
        )
      }
      more={
        complete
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
                      finishActivity('complete');
                    }}
                    testID='breathing-stop'
                  />
                )}
                <AppButton
                  icon='circle'
                  label={t('games.breathingGarden.changeColor')}
                  disabled={!visualCue}
                  onPress={() =>
                    setColorIndex((current) => (current + 1) % defaultColorSchemes.length)
                  }
                  variant='ghost'
                />
                <AppButton
                  icon='sound'
                  label={
                    isPlaying
                      ? t('games.breathingGarden.musicOff')
                      : t('games.breathingGarden.musicOn')
                  }
                  onPress={toggleMusic}
                  variant='ghost'
                  disabled={!settings.soundEnabled}
                  testID='breathing-music'
                />
              </>
            )
      }
    >
      {opening && (
        <Pressable
          onPress={begin}
          accessibilityRole='button'
          accessibilityLabel={t('games.breathingGarden.start')}
          testID='breathing-start-ball'
          style={styles.opening}
        >
          {visualCue ? (
            <View
              style={[styles.ballContainer, { width: ballSize, height: ballSize }]}
              pointerEvents='none'
              aria-hidden
              accessibilityElementsHidden
              importantForAccessibility='no-hide-descendants'
            >
              <BreathingBall
                size={ballSize}
                baseSize={Math.min(120, ballSize * 0.5)}
                expandSize={Math.min(230, ballSize * 0.92)}
                colorScheme={colorScheme}
                autoStart={false}
                reducedMotion={!motionEnabled}
                showVisual
                showCycleCount={false}
              />
              <View
                style={[
                  styles.playOverlay,
                  { backgroundColor: playBg, borderColor: playInk },
                  tonalLip(playLip),
                ]}
              >
                <ControlIcon name='play' size={34} strokeWidth={2.2} color={playInk} />
              </View>
            </View>
          ) : (
            <View
              style={[
                styles.playFallback,
                { backgroundColor: playBg, borderColor: playInk },
                tonalLip(playLip),
              ]}
            >
              <ControlIcon name='play' size={34} strokeWidth={2.2} color={playInk} />
            </View>
          )}
        </Pressable>
      )}
      {complete && (
        <GameCompletion
          testID='breathing-complete'
          message={t('games.breathingGarden.finished')}
          onReplay={begin}
          onHome={handleBack}
        />
      )}
      {isPaced && renderActivity()}
    </GameShell>
  );
};

const styles = StyleSheet.create({
  opening: {
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: Space.lg,
  },
  breathCard: {
    width: '100%',
    maxWidth: 620,
    paddingTop: Space.sm,
    paddingBottom: Space.base,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Space.md,
  },
  garden: {
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    paddingVertical: Space.sm,
  },
  phasePrompt: { textAlign: 'center', marginTop: Space.xs },
  ballContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  playOverlay: {
    position: 'absolute',
    width: 76,
    height: 76,
    borderRadius: Radius.full,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  playFallback: {
    width: 84,
    height: 84,
    borderRadius: Radius.full,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  breathingMochi: { position: 'absolute', right: Space.xs, bottom: 0 },
  phaseRow: { flexDirection: 'row', justifyContent: 'center', gap: Space.sm },
  phaseChip: {
    minWidth: 76,
    minHeight: 36,
    paddingHorizontal: Space.base,
    paddingVertical: Space.xs,
    borderRadius: Radius.full,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  phaseChipText: { textAlign: 'center' },
  hiddenCue: { display: 'none' },
  progressDots: {
    flexDirection: 'row',
    justifyContent: 'center',
    flexWrap: 'wrap',
    gap: Space.sm,
  },
  progressDot: { width: 14, height: 14, borderRadius: 7, borderWidth: 2 },
  phaseDots: { flexDirection: 'row', gap: Space.sm },
  phaseDot: { width: 14, height: 14, borderRadius: 7, borderWidth: 2 },
});
