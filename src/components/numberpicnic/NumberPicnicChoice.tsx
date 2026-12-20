import React, { useMemo } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import type { NumberPicnicRepresentation as Representation, ThemeColors } from '../../types';
import { NumberPicnicRepresentation } from './NumberPicnicRepresentation';
import { Lip, Radius, Space, TypeStyle, tonalLip } from '../../ui/tokens';
import { useThemeColors } from '../../utils/theme';

/** Quiet visual feedback for a choice card. Never red: wrong picks only dim gently. */
export type NumberPicnicChoiceTone = 'idle' | 'matched' | 'hint' | 'dimmed';

interface NumberPicnicChoiceProps {
  representation: Representation;
  label: string;
  title?: string;
  display: 'quantity' | 'numeral';
  onPress: () => void;
  disabled?: boolean;
  tone?: NumberPicnicChoiceTone;
  accessibilityHint: string;
  testID?: string;
}

export const NumberPicnicChoice: React.FC<NumberPicnicChoiceProps> = ({
  representation,
  label,
  title,
  display,
  onPress,
  disabled = false,
  tone = 'idle',
  accessibilityHint,
  testID,
}) => {
  const { colors } = useThemeColors();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const ink = tone === 'matched' ? styles.matchedInk : styles.ink;

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole='button'
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled }}
      style={({ pressed }) => [
        styles.choice,
        tonalLip(colors.lip ?? colors.border, pressed && !disabled),
        tone === 'matched' && styles.matched,
        tone === 'hint' && styles.hint,
        tone === 'dimmed' && styles.dimmed,
        disabled && tone === 'idle' && styles.disabled,
      ]}
      testID={testID}
    >
      {title && <Text style={[styles.title, ink]}>{title}</Text>}
      {display === 'numeral' ? (
        <Text style={[styles.numeral, ink]}>{representation.numeral}</Text>
      ) : (
        <NumberPicnicRepresentation
          representation={representation}
          showNumeral={false}
          testID={testID ? `${testID}-representation` : undefined}
        />
      )}
    </Pressable>
  );
};

// Paper sheet card with a solid tonal lip. Every state keeps the same 2px ring width so
// the card never grows or shifts; only the ring colour and fill change.
const createStyles = (colors: ThemeColors) => {
  const line = colors.line ?? colors.border;
  const mossInk = colors.mossInk ?? colors.sageInk ?? colors.text;
  return StyleSheet.create({
    choice: {
      flexGrow: 1,
      flexBasis: 132,
      maxWidth: 180,
      minHeight: 96,
      backgroundColor: colors.surface,
      borderWidth: 2,
      borderColor: line,
      borderBottomWidth: Lip.width,
      borderRadius: Radius.card,
      padding: Space.md,
      alignItems: 'center',
      justifyContent: 'center',
      gap: Space.xs,
    },
    matched: {
      backgroundColor: colors.moss ?? colors.sage ?? colors.success,
      borderColor: mossInk,
      borderBottomColor: mossInk,
    },
    hint: {
      borderColor: colors.seaInk ?? colors.skyInk ?? colors.focus ?? line,
    },
    dimmed: { opacity: 0.55 },
    disabled: { opacity: 0.85 },
    ink: { color: colors.text },
    matchedInk: { color: mossInk },
    title: { ...TypeStyle.label, textAlign: 'center' },
    numeral: { ...TypeStyle.h2, textAlign: 'center' },
  });
};
