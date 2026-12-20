import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Mochi, MochiSize } from './Mochi';
import { useMochiContext } from '../context/MochiContext';
import { useThemeColors, useReducedMotion } from '../utils/theme';
import { Radius, Space, TypeStyle, tonalLip } from '../ui/tokens';

interface MochiPresenceProps {
  size?: MochiSize;
  showPhrase?: boolean;
  style?: object;
  testID?: string;
}

export const MochiPresence: React.FC<MochiPresenceProps> = ({
  size = 'md',
  showPhrase = true,
  style,
  testID = 'mochi-presence',
}) => {
  const { colors } = useThemeColors();
  const reducedMotion = useReducedMotion();
  const { t } = useTranslation();
  const { mochiProps } = useMochiContext();

  const { variant = 'idle', visible, phrase } = mochiProps;

  if (!visible) return null;

  return (
    <View style={[styles.container, style]} testID={testID}>
      {showPhrase && phrase && (
        <View
          style={[
            styles.phraseContainer,
            { backgroundColor: colors.surface, borderColor: colors.line ?? colors.border },
            tonalLip(colors.lip ?? colors.border, false, Space.xs),
          ]}
        >
          <Text style={[styles.phraseText, { color: colors.text }]}>{t(phrase as any)}</Text>
        </View>
      )}
      <Mochi variant={variant} size={size} animate={!reducedMotion} testID={`${testID}-mochi`} />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Pebble & Paper speech pill: paper sheet, hairline, solid tonal lip.
  phraseContainer: {
    borderRadius: Radius.lg,
    borderWidth: 1,
    paddingHorizontal: Space.md,
    paddingVertical: Space.xs + 2,
    maxWidth: 280,
  },
  phraseText: {
    ...TypeStyle.helper,
    textAlign: 'center',
  },
});
