import React, { useEffect, useRef, useState } from 'react';
import {
  AppState,
  LayoutChangeEvent,
  Pressable,
  StyleSheet,
  Text,
  View,
  ViewStyle,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import { useSettings } from '../../context/SettingsContext';
import {
  speakOffline,
  stopOfflineNarration,
  useOfflineSpeechAvailable,
} from '../../utils/offlineNarration';
import { useThemeColors } from '../../utils/theme';
import { Mochi } from '../../components/Mochi';
import { HitTarget, Radius, Space, TypeStyle, tonalLip } from '../tokens';
import { AppButton } from './AppButton';
import { AppModal } from './AppModal';
import { AppScreen } from './AppScreen';
import { ControlIcon } from './ControlIcon';
import { GameHeader } from './GameHeader';

interface GameShellProps {
  title: string;
  prompt?: string;
  onHome: () => void;
  children: React.ReactNode;
  actions?: React.ReactNode;
  more?: (close: () => void) => React.ReactNode;
  stageStyle?: ViewStyle;
  onMoreClose?: () => void;
  onLayout?: (event: LayoutChangeEvent) => void;
  testID?: string;
}

export const GameShell: React.FC<GameShellProps> = ({
  title,
  prompt,
  onHome,
  children,
  actions,
  more,
  stageStyle,
  onMoreClose,
  onLayout,
  testID,
}) => {
  const { t } = useTranslation();
  const { colors } = useThemeColors();
  const [moreOpen, setMoreOpen] = useState(false);
  const closeMore = () => {
    setMoreOpen(false);
    onMoreClose?.();
  };

  return (
    <AppScreen
      scroll
      onLayout={onLayout}
      testID={testID}
      contentContainerStyle={styles.body}
      header={
        <>
          <GameHeader title={title} onBack={onHome} />
          {prompt ? (
            <View style={styles.promptWrap}>
              <GamePrompt prompt={prompt} />
            </View>
          ) : null}
        </>
      }
      footer={
        actions || more ? (
          <View
            style={[styles.actions, { backgroundColor: colors.background }]}
            testID='game-action-bar'
          >
            {actions}
            {more && (
              <AppButton
                size='sm'
                variant='ghost'
                icon='more'
                label={t('common.more')}
                accessibilityState={{ expanded: moreOpen }}
                onPress={() => setMoreOpen(true)}
                testID='game-more'
              />
            )}
          </View>
        ) : undefined
      }
    >
      <View
        style={[
          styles.stage,
          // Sunken play well: pressed into the paper, no lip (DESIGN.md → Surfaces).
          {
            backgroundColor: colors.sunken ?? colors.surfaceGame ?? colors.surface,
            borderColor: colors.line ?? colors.border,
          },
          stageStyle,
        ]}
        testID='game-play-surface'
      >
        {children}
      </View>
      {more && (
        <AppModal
          visible={moreOpen}
          placement='bottom'
          onClose={closeMore}
          title={t('common.more')}
        >
          <View style={styles.sheetItems}>{more(closeMore)}</View>
        </AppModal>
      )}
    </AppScreen>
  );
};

export const GamePrompt: React.FC<{ prompt: string }> = ({ prompt }) => {
  const { colors } = useThemeColors();
  const { t } = useTranslation();
  const { settings } = useSettings();
  const owner = useRef(Symbol('game-prompt')).current;
  const audible = settings.soundEnabled && settings.soundVolume > 0;
  const speechAvailable = useOfflineSpeechAvailable(settings.language, audible);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state !== 'active') stopOfflineNarration(owner);
    });
    return () => {
      subscription.remove();
      stopOfflineNarration(owner);
    };
  }, [owner, prompt, audible, settings.language]);

  // A quiet line of words above the well: no boxed sheet, just calm ink on paper.
  return (
    <View style={styles.prompt}>
      {speechAvailable && (
        <Pressable
          style={({ pressed }) => [
            styles.hearButton,
            {
              backgroundColor: colors.sea ?? colors.sky ?? colors.surface,
              borderColor: colors.line ?? colors.border,
            },
            tonalLip(colors.lip ?? colors.border, pressed),
          ]}
          hitSlop={4}
          accessibilityRole='button'
          accessibilityLabel={t('common.hearIt')}
          testID='game-hear-prompt'
          onPress={() => speakOffline(prompt, settings.language, settings.soundVolume, owner)}
        >
          <ControlIcon
            name='sound'
            color={colors.seaInk ?? colors.skyInk ?? colors.text}
            size={20}
          />
        </Pressable>
      )}
      <Text
        style={[TypeStyle.prompt, styles.promptText, { color: colors.text }]}
        accessibilityLiveRegion='polite'
      >
        {prompt}
      </Text>
    </View>
  );
};

export const GameCompletion: React.FC<{
  message: string;
  onReplay: () => void;
  onHome?: () => void;
  testID?: string;
}> = ({ message, onReplay, onHome, testID }) => {
  const { t } = useTranslation();
  const { colors } = useThemeColors();
  const { settings } = useSettings();
  // Pebble & Paper `.done`: a calm paper sheet with a moss tick (and sleepy Mochi when a
  // grown-up has Mochi turned on), the words, then one clear Play again pill.
  const mossInk = colors.mossInk ?? colors.sageInk ?? colors.text;
  const mossFill = colors.moss ?? colors.sage ?? colors.success;
  const showMochi = settings?.showMochiInGames === true;
  return (
    <View
      style={[
        styles.completion,
        { backgroundColor: colors.surface, borderColor: colors.line ?? colors.border },
        tonalLip(colors.lip ?? colors.border, false, Space.xs),
      ]}
      testID={testID}
    >
      <View
        style={styles.completionArt}
        aria-hidden
        accessibilityElementsHidden
        importantForAccessibility='no-hide-descendants'
      >
        {showMochi ? <Mochi size='sm' animate={false} testID='game-completion-mochi' /> : null}
        <View
          style={[
            styles.completionBadge,
            showMochi && styles.completionBadgeTucked,
            { backgroundColor: mossFill, borderColor: mossInk },
          ]}
        >
          <ControlIcon name='check' color={mossInk} size={showMochi ? 18 : 24} strokeWidth={2.5} />
        </View>
      </View>
      <Text
        style={[TypeStyle.title, styles.completionText, { color: colors.text }]}
        accessibilityLiveRegion='polite'
      >
        {message}
      </Text>
      <View style={styles.completionActions}>
        <AppButton
          label={t('common.playAgain')}
          icon='repeat'
          onPress={onReplay}
          variant='primary'
          size='lg'
          fullWidth
          testID='game-play-again'
        />
        {onHome ? (
          <AppButton label={t('common.home')} variant='ghost' onPress={onHome} size='sm' />
        ) : null}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  body: {
    alignItems: 'center',
    paddingHorizontal: Space.md,
    paddingTop: Space.xs,
    paddingBottom: Space.md,
  },
  promptWrap: { paddingHorizontal: Space.md, paddingTop: Space.xs },
  prompt: {
    width: '100%',
    maxWidth: 760,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: Space.md,
    paddingHorizontal: Space.xs,
    minHeight: HitTarget.min,
    paddingBottom: Space.sm,
  },
  hearButton: {
    width: HitTarget.min,
    height: HitTarget.min,
    borderRadius: Radius.full,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  promptText: { flex: 1 },
  stage: {
    width: '100%',
    maxWidth: 760,
    borderRadius: Radius.well,
    borderWidth: 1,
    padding: Space.base,
    alignItems: 'center',
    overflow: 'hidden',
  },
  actions: {
    width: '100%',
    maxWidth: 760,
    alignSelf: 'center',
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    alignItems: 'center',
    gap: Space.sm,
    paddingHorizontal: Space.base,
    paddingTop: Space.sm,
    paddingBottom: Space.base,
  },
  sheetItems: { gap: Space.sm },
  completion: {
    width: '100%',
    maxWidth: 460,
    borderRadius: Radius.card,
    borderWidth: 1,
    paddingHorizontal: Space.lg,
    paddingTop: Space.xl,
    paddingBottom: Space.lg,
    gap: Space.md,
    alignItems: 'center',
    marginTop: Space.xs,
  },
  completionArt: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  completionBadge: {
    width: HitTarget.min,
    height: HitTarget.min,
    borderRadius: Radius.full,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  completionBadgeTucked: {
    position: 'absolute',
    right: -Space.md,
    bottom: 0,
    width: 32,
    height: 32,
  },
  completionText: { textAlign: 'center' },
  completionActions: {
    width: '100%',
    flexDirection: 'column',
    alignItems: 'center',
    gap: Space.sm,
  },
});
