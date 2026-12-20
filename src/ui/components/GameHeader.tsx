import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useTranslation } from 'react-i18next';
import { useSettings } from '../../context/SettingsContext';
import { useThemeColors } from '../../utils/theme';
import { HitTarget, Radius, Space, TypeStyle, tonalLip } from '../tokens';

/**
 * The same visible exit and sound control in every activity (Pebble & Paper top bar).
 * Home always sits top-left and Sound top-right; both are paper sheets with a tonal lip.
 * When sound is on, the control takes the calm moss tint and its paired ink.
 */
export const GameHeader: React.FC<{ title: string; onBack: () => void }> = ({ title, onBack }) => {
  const { t } = useTranslation();
  const { colors } = useThemeColors();
  const { settings, updateSettings } = useSettings();
  const soundEnabled = settings.soundEnabled === true;
  const line = colors.line ?? colors.border;
  const lip = colors.lip ?? colors.border;
  const mossFill = colors.moss ?? colors.sage ?? colors.surface;
  const mossInk = colors.mossInk ?? colors.sageInk ?? colors.text;
  const soundInk = soundEnabled ? mossInk : colors.text;

  return (
    <View style={[styles.header, { backgroundColor: colors.background }]}>
      <Pressable
        onPress={onBack}
        style={({ pressed }) => [
          styles.control,
          { backgroundColor: colors.surface, borderColor: line },
          tonalLip(lip, pressed),
        ]}
        accessibilityRole='button'
        accessibilityLabel={t('common.home')}
        testID='game-home'
      >
        <Svg width={22} height={22} viewBox='0 0 24 24' aria-hidden accessible={false}>
          <Path
            d='M3 10 12 3 21 10 M5 9v12h5v-7h4v7h5V9'
            fill='none'
            stroke={colors.text}
            strokeWidth={1.8}
            strokeLinecap='round'
            strokeLinejoin='round'
          />
        </Svg>
        <Text style={[styles.label, { color: colors.text }]} numberOfLines={1}>
          {t('common.home')}
        </Text>
      </Pressable>
      <Text
        style={[styles.title, { color: colors.text }]}
        accessibilityRole='header'
        numberOfLines={2}
      >
        {title}
      </Text>
      <Pressable
        onPress={() => void updateSettings({ soundEnabled: !soundEnabled })}
        style={({ pressed }) => [
          styles.control,
          soundEnabled
            ? { backgroundColor: mossFill, borderColor: mossInk }
            : { backgroundColor: colors.surface, borderColor: line },
          tonalLip(lip, pressed),
        ]}
        accessibilityRole='switch'
        accessibilityState={{ checked: soundEnabled }}
        aria-checked={soundEnabled}
        accessibilityLabel={t('settings.sound.label')}
        accessibilityHint={t(soundEnabled ? 'common.muteSound' : 'common.enableSound')}
        testID='game-sound'
      >
        <Svg width={22} height={22} viewBox='0 0 24 24' aria-hidden accessible={false}>
          <Path
            d='M3 9h4l5-5v16l-5-5H3Z'
            fill='none'
            stroke={soundInk}
            strokeWidth={1.8}
            strokeLinejoin='round'
          />
          <Path
            d={soundEnabled ? 'M16 8q4 4 0 8 M19 4q7 8 0 16' : 'M16 9l6 6 M22 9l-6 6'}
            fill='none'
            stroke={soundInk}
            strokeWidth={1.8}
            strokeLinecap='round'
          />
        </Svg>
        <Text style={[styles.label, { color: soundInk }]} numberOfLines={1}>
          {t('settings.sound.label')}
        </Text>
      </Pressable>
    </View>
  );
};

const styles = StyleSheet.create({
  header: {
    minHeight: 72,
    flexShrink: 0,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Space.md,
    paddingTop: Space.xs,
    paddingBottom: Space.sm,
    gap: Space.sm,
  },
  control: {
    minWidth: 72,
    minHeight: HitTarget.comfortable,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Space.xxs,
    borderRadius: Radius.lg,
    borderWidth: 1.5,
    paddingHorizontal: Space.sm,
    paddingVertical: Space.xs,
  },
  label: { ...TypeStyle.helper, fontFamily: TypeStyle.label.fontFamily, textAlign: 'center' },
  title: { ...TypeStyle.title, flex: 1, textAlign: 'center' },
});
