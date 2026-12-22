import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import { SoftChimesBoard } from '../components/SoftChimesBoard';
import { useSettings } from '../context/SettingsContext';
import { getGameSettings, type SoftChimesScale, type SoftChimesVoice } from '../games/settings';
import type { TranslationKey } from '../i18n/types';
import { AppButton, SegmentedControl } from '../ui/components';
import { ControlIcon } from '../ui/components/ControlIcon';
import { GameShell } from '../ui/components/GameShell';
import { Radius, Space, TypeStyle, tonalLip } from '../ui/tokens';
import { playChimeNote, unloadChimeSounds } from '../utils/softChimesAudio';
import {
  CHIME_SCALES,
  generateGentleBreezeSequence,
  getChimesForScale,
  type ChimeBar,
} from '../utils/softChimesLogic';
import { useReducedMotion, useThemeColors } from '../utils/theme';

const CHIME_VOICES: readonly SoftChimesVoice[] = ['bamboo', 'bell', 'harp'];
const ACTIVE_HIGHLIGHT_MS = 650;
const BREEZE_STEP_MS = 680;

export const SoftChimesScreen: React.FC = () => {
  const navigation = useNavigation();
  const { t } = useTranslation();
  const { colors } = useThemeColors();
  const { settings, updateSettings, updateGameSettings } = useSettings();
  const reducedMotion = useReducedMotion();
  const chimeSettings = getGameSettings(settings, 'soft-chimes');

  const [voice, setVoice] = useState<SoftChimesVoice>(chimeSettings.voice);
  const [scale, setScale] = useState<SoftChimesScale>(chimeSettings.scale);
  const [activeBarIndex, setActiveBarIndex] = useState<number | null>(null);
  const [activeRippleNonce, setActiveRippleNonce] = useState(0);
  const [lastNote, setLastNote] = useState<string | null>(null);
  const [isBreezing, setIsBreezing] = useState(false);

  const highlightTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const breezeTimersRef = useRef<ReturnType<typeof setTimeout>[]>([]);

  const chimes = useMemo(() => getChimesForScale(scale), [scale]);

  useEffect(() => {
    setVoice(chimeSettings.voice);
    setScale(chimeSettings.scale);
  }, [chimeSettings.scale, chimeSettings.voice]);

  const stopBreeze = useCallback(() => {
    for (const timer of breezeTimersRef.current) clearTimeout(timer);
    breezeTimersRef.current = [];
    setIsBreezing(false);
  }, []);

  useEffect(() => {
    if (!settings.soundEnabled) unloadChimeSounds();
  }, [settings.soundEnabled]);

  useFocusEffect(
    useCallback(
      () => () => {
        stopBreeze();
        if (highlightTimerRef.current) clearTimeout(highlightTimerRef.current);
        unloadChimeSounds();
      },
      [stopBreeze],
    ),
  );

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state !== 'active') stopBreeze();
    });
    return () => {
      sub.remove();
      stopBreeze();
      if (highlightTimerRef.current) clearTimeout(highlightTimerRef.current);
    };
  }, [stopBreeze]);

  const ringBar = useCallback(
    (bar: ChimeBar) => {
      setActiveBarIndex(bar.index);
      setActiveRippleNonce((n) => n + 1);
      setLastNote(bar.note);
      if (highlightTimerRef.current) clearTimeout(highlightTimerRef.current);
      highlightTimerRef.current = setTimeout(() => {
        setActiveBarIndex(null);
      }, ACTIVE_HIGHLIGHT_MS);

      playChimeNote(bar.index, bar.frequency, voice, settings);
    },
    [settings, voice],
  );

  const handleToggleBreeze = useCallback(() => {
    if (isBreezing) {
      stopBreeze();
      return;
    }
    const sequence = generateGentleBreezeSequence(chimes.length);
    setIsBreezing(true);
    const timers: ReturnType<typeof setTimeout>[] = [];
    sequence.forEach((barIndex, step) => {
      const timer = setTimeout(() => {
        const bar = chimes[barIndex];
        if (bar) ringBar(bar);
        if (step === sequence.length - 1) {
          setIsBreezing(false);
          breezeTimersRef.current = [];
        }
      }, step * BREEZE_STEP_MS);
      timers.push(timer);
    });
    breezeTimersRef.current = timers;
  }, [chimes, isBreezing, ringBar, stopBreeze]);

  const handleVoiceChange = useCallback(
    (next: SoftChimesVoice) => {
      setVoice(next);
      void updateGameSettings('soft-chimes', { voice: next });
    },
    [updateGameSettings],
  );

  const handleScaleChange = useCallback(
    (next: SoftChimesScale) => {
      stopBreeze();
      setScale(next);
      void updateGameSettings('soft-chimes', { scale: next });
    },
    [stopBreeze, updateGameSettings],
  );

  return (
    <GameShell
      testID='soft-chimes-screen'
      title={t('games.softChimes.title')}
      prompt={t('games.softChimes.instruction')}
      onHome={() => {
        stopBreeze();
        navigation.goBack();
      }}
      stageStyle={styles.stage}
      actions={
        <AppButton
          size='sm'
          variant={isBreezing ? 'secondary' : 'primary'}
          icon={isBreezing ? 'stop' : 'waves'}
          label={t(isBreezing ? 'games.softChimes.breezeStop' : 'games.softChimes.breeze')}
          accessibilityHint={t('games.softChimes.breezeHint')}
          onPress={handleToggleBreeze}
          testID='soft-chimes-breeze'
        />
      }
      more={(close) => (
        <>
          <Text accessibilityRole='header' style={[TypeStyle.label, { color: colors.textLight }]}>
            {t('games.softChimes.scalesTitle')}
          </Text>
          <SegmentedControl<SoftChimesScale>
            value={scale}
            wrap
            onValueChange={(next) => {
              handleScaleChange(next);
              close();
            }}
            options={CHIME_SCALES.map((value) => ({
              value,
              label: t(`games.softChimes.scales.${value}` as TranslationKey),
              testID: `soft-chimes-scale-${value}`,
            }))}
          />
        </>
      )}
    >
      {!settings.soundEnabled ? (
        <View
          style={[
            styles.mutedNotice,
            { backgroundColor: colors.surface, borderColor: colors.line },
            tonalLip(colors.lip),
          ]}
          testID='soft-chimes-muted-banner'
        >
          <View style={styles.mutedLeft}>
            <View style={[styles.mutedIcon, { backgroundColor: colors.sea }]} aria-hidden>
              <ControlIcon name='sound' size={18} color={colors.seaInk} />
            </View>
            <Text style={[TypeStyle.helper, styles.mutedText, { color: colors.text }]}>
              {t('games.softChimes.mutedBanner')}
            </Text>
          </View>
          <AppButton
            size='sm'
            icon='sound'
            label={t('games.softChimes.turnSoundOn')}
            accessibilityHint={t('games.softChimes.turnSoundOnHint')}
            onPress={() => void updateSettings({ soundEnabled: true })}
            testID='soft-chimes-enable-sound'
          />
        </View>
      ) : null}

      <View style={styles.voiceRow}>
        <SegmentedControl<SoftChimesVoice>
          value={voice}
          onValueChange={handleVoiceChange}
          options={CHIME_VOICES.map((value) => ({
            value,
            label: t(`games.softChimes.voices.${value}` as TranslationKey),
            testID: `soft-chimes-voice-${value}`,
          }))}
        />
      </View>

      <SoftChimesBoard
        chimes={chimes}
        activeBarIndex={activeBarIndex}
        activeRippleNonce={activeRippleNonce}
        reducedMotion={reducedMotion}
        onRingBar={ringBar}
        accessibilityLabel={t('games.softChimes.boardAccessibility')}
      />

      <Text
        style={[TypeStyle.helper, styles.noteReadout, { color: colors.textLight }]}
        accessibilityLiveRegion='polite'
        testID='soft-chimes-note-readout'
      >
        {lastNote ? t('games.softChimes.lastNote', { note: lastNote }) : ' '}
      </Text>
    </GameShell>
  );
};

const styles = StyleSheet.create({
  stage: {
    gap: Space.sm,
    paddingHorizontal: Space.sm,
    paddingVertical: Space.sm,
  },
  mutedNotice: {
    width: '100%',
    maxWidth: 560,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Space.sm,
    paddingHorizontal: Space.md,
    paddingVertical: Space.sm,
    borderRadius: Radius.card,
    borderWidth: 1,
  },
  mutedLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Space.sm,
    flex: 1,
    minWidth: 200,
  },
  mutedIcon: {
    width: 36,
    height: 36,
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  mutedText: {
    flex: 1,
  },
  voiceRow: {
    width: '100%',
    maxWidth: 360,
  },
  noteReadout: {
    minHeight: 22,
    textAlign: 'center',
  },
});
