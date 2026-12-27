import React, { useMemo } from 'react';
import { StyleSheet, Text } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import { QuietShadowsBoard } from '../components/QuietShadowsBoard';
import { useSettings } from '../context/SettingsContext';
import { getGameSettings, type QuietShadowsShelfSize } from '../games/settings';
import type { ThemeColors } from '../types';
import { SegmentedControl } from '../ui/components';
import { GameShell } from '../ui/components/GameShell';
import { calculateGameBoardSize, useMeasuredGameViewport } from '../ui/gameLayout';
import { Space, TypeStyle } from '../ui/tokens';
import { useThemeColors } from '../utils/theme';

const SHELF_SIZE_OPTIONS: readonly QuietShadowsShelfSize[] = [3, 4];

export const QuietShadowsScreen: React.FC = () => {
  const navigation = useNavigation();
  const { colors } = useThemeColors();
  const { settings, updateGameSettings } = useSettings();
  const { t } = useTranslation();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const quietShadowsSettings = getGameSettings(settings, 'quiet-shadows');
  const { viewport, onLayout } = useMeasuredGameViewport();

  const boardSize = useMemo(
    () =>
      calculateGameBoardSize(viewport, {
        horizontalPadding: (Space.md + Space.sm) * 2 + 3,
        verticalReserve: 30,
        compactMinHeight: 300,
        maxHeightRatio: 0.72,
      }),
    [viewport],
  );

  const handleHome = () => navigation.goBack();

  const renderShell = (
    prompt: string,
    actions: React.ReactNode,
    body: React.ReactNode,
    roundMore?: (close: () => void) => React.ReactNode,
  ) => (
    <GameShell
      title={t('games.quietShadows.title')}
      prompt={prompt}
      actions={actions}
      onHome={handleHome}
      onLayout={onLayout}
      testID='quiet-shadows-screen'
      more={(close) => (
        <>
          <Text style={styles.moreTitle} accessibilityRole='header'>
            {t('games.quietShadows.chooseShelfSize')}
          </Text>
          <SegmentedControl<QuietShadowsShelfSize>
            options={SHELF_SIZE_OPTIONS.map((value) => ({
              value,
              label: t(
                value === 3
                  ? 'settings.quietShadows.shelfSize.three'
                  : 'settings.quietShadows.shelfSize.four',
              ),
              testID: `quiet-shadows-shelf-size-${value}`,
            }))}
            value={quietShadowsSettings.shelfSize}
            onValueChange={(shelfSize) => {
              if (shelfSize !== quietShadowsSettings.shelfSize) {
                void updateGameSettings('quiet-shadows', { shelfSize });
              }
              close();
            }}
          />
          {roundMore?.(close)}
        </>
      )}
    >
      {body}
    </GameShell>
  );

  return (
    <QuietShadowsBoard
      key={quietShadowsSettings.shelfSize}
      width={boardSize.width}
      height={boardSize.height}
      shelfSize={quietShadowsSettings.shelfSize}
      onHome={handleHome}
      renderShell={renderShell}
    />
  );
};

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    moreTitle: {
      ...TypeStyle.label,
      color: colors.text,
      marginBottom: Space.xs,
    },
  });
