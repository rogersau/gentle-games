import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { GuidedRoundState } from '../../guided-practice/controller';
import { AppButton } from './AppButton';
import { Space, TypeStyle } from '../tokens';
import { useThemeColors } from '../../utils/theme';

interface GuidedPracticePromptProps {
  state: GuidedRoundState;
  instruction?: string;
  neutralFeedback?: string;
  hint?: string;
  hintPicture?: React.ReactNode;
  model?: React.ReactNode;
  hintLabel?: string;
  replayLabel?: string;
  skipLabel?: string;
  onReplay?: () => void;
  onHint?: () => void;
  onSkip?: () => void;
  hideActions?: boolean;
}

export const GuidedPracticePrompt: React.FC<GuidedPracticePromptProps> = ({
  state,
  instruction,
  neutralFeedback,
  hint,
  hintPicture,
  model,
  hintLabel,
  replayLabel,
  skipLabel,
  onReplay,
  onHint,
  onSkip,
  hideActions = false,
}) => {
  const { colors } = useThemeColors();
  const supportText = state.phase === 'hinted' ? hint : undefined;

  return (
    <View accessibilityRole='summary'>
      {instruction ? (
        <Text accessibilityRole='text' style={[styles.instruction, { color: colors.text }]}>
          {instruction}
        </Text>
      ) : null}
      {(state.incorrectAttempts > 0 || state.phase === 'corrected') && neutralFeedback ? (
        <Text
          style={[styles.feedback, { color: colors.textLight }]}
          accessibilityLiveRegion='polite'
        >
          {neutralFeedback}
        </Text>
      ) : null}
      {supportText && hintPicture}
      {supportText ? (
        <Text style={[styles.support, { color: colors.text }]} accessibilityLiveRegion='polite'>
          {supportText}
        </Text>
      ) : null}
      {state.phase === 'modelled' ? <View style={styles.model}>{model}</View> : null}
      {!hideActions && state.phase !== 'corrected' && state.phase !== 'skipped' ? (
        <View style={styles.actions}>
          {hintLabel && onHint && state.phase === 'independent' ? (
            <AppButton
              icon='eye'
              label={hintLabel}
              variant='secondary'
              size='sm'
              onPress={onHint}
            />
          ) : null}
          {replayLabel && onReplay && (
            <AppButton
              icon='repeat'
              label={replayLabel}
              variant='ghost'
              size='sm'
              onPress={onReplay}
            />
          )}
          {skipLabel && onSkip && (
            <AppButton icon='next' label={skipLabel} variant='ghost' size='sm' onPress={onSkip} />
          )}
        </View>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  // Calm Pebble & Paper copy: reading text in Lexend 400, neutral feedback in textLight.
  instruction: { ...TypeStyle.bodyLg, textAlign: 'center' },
  feedback: { ...TypeStyle.helper, marginTop: Space.xs, textAlign: 'center' },
  support: { ...TypeStyle.body, marginTop: Space.sm, textAlign: 'center' },
  model: { marginTop: Space.sm, alignItems: 'center' },
  actions: {
    marginTop: Space.base,
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: Space.sm,
  },
});
