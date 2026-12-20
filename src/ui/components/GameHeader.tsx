import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useTranslation } from 'react-i18next';
import { useSettings } from '../../context/SettingsContext';
import { useThemeColors } from '../../utils/theme';
import { HitTarget, Radius, Space, TypeStyle, tonalLip } from '../tokens';

/**
 * The same quiet top bar in every activity (Pebble & Paper `.topbar`).
 * Back always sits top-left and Sound top-right; both are round paper sheets with a
 * solid tonal lip that sink 2px when pressed. When sound is on, the control takes the
 * calm moss tint and its paired ink. The title sits calmly in the middle.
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
  const soundInk = soundEnabled ? mossInk : (colors.textLight ?? colors.text);

  return (
    <View style={[styles.header, { backgroundColor: colors.background }]}>
      <Pressable
        onPress={onBack}
        hitSlop={4}
        style={({ pressed }) => [
          styles.control,
          { backgroundColor: colors.surface, borderColor: line },
          tonalLip(lip, pressed),
        ]}
        accessibilityRole='button'
        accessibilityLabel={t('common.home')}
        testID='game-home'
      >
        <Svg width={24} height={24} viewBox='0 0 24 24' aria-hidden accessible={false}>
          <Path
            d='M15 5.5 8.5 12 15 18.5'
            fill='none'
            stroke={colors.text}
            strokeWidth={2.2}
            strokeLinecap='round'
            strokeLinejoin='round'
          />
        </Svg>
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
        hitSlop={4}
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
        <Svg width={24} height={24} viewBox='0 0 24 24' aria-hidden accessible={false}>
          <Path
            d='M4 9.5h3.5L12 5.5v13l-4.5-4H4Z'
            fill={soundEnabled ? mossInk : 'none'}
            fillOpacity={soundEnabled ? 0.18 : 0}
            stroke={soundInk}
            strokeWidth={1.9}
            strokeLinejoin='round'
          />
          <Path
            d={soundEnabled ? 'M15.5 9q2.5 3 0 6 M18.5 6.5q5 5.5 0 11' : 'M16 10l4 4 M20 10l-4 4'}
            fill='none'
            stroke={soundInk}
            strokeWidth={1.9}
            strokeLinecap='round'
          />
        </Svg>
      </Pressable>
    </View>
  );
};

const CONTROL_SIZE = HitTarget.comfortable;

const styles = StyleSheet.create({
  header: {
    minHeight: CONTROL_SIZE + Space.md + Space.xs,
    flexShrink: 0,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Space.base,
    paddingTop: Space.xs,
    paddingBottom: Space.sm,
    gap: Space.md,
  },
  control: {
    width: CONTROL_SIZE,
    height: CONTROL_SIZE,
    flexShrink: 0,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radius.full,
    borderWidth: 1,
  },
  title: { ...TypeStyle.title, flex: 1, textAlign: 'center' },
});
