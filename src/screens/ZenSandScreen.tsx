import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import { ZenSandBoard, type ZenSandMode } from '../components/ZenSandBoard';
import { useSettings } from '../context/SettingsContext';
import { getGameSettings, type ZenSandRakeSize } from '../games/settings';
import type { TranslationKey } from '../i18n/types';
import type { ThemeColors } from '../types';
import { AppButton, SegmentedControl } from '../ui/components';
import { ControlIcon } from '../ui/components/ControlIcon';
import { GameShell } from '../ui/components/GameShell';
import { calculateGameBoardSize, useMeasuredGameViewport } from '../ui/gameLayout';
import { HitTarget, Lip, Radius, Space, TypeStyle, tonalLip } from '../ui/tokens';
import { useThemeColors } from '../utils/theme';
import {
  createPresetPattern,
  createRakeStroke,
  createStarterZenGarden,
  createZenRipple,
  createZenStone,
  findOpenStonePosition,
  MAX_ZEN_RIPPLES,
  MAX_ZEN_STONES,
  MAX_ZEN_STROKES,
  moveZenStone,
  removeZenStone,
  ZEN_PATTERNS,
  ZEN_STONE_TINTS,
  type ZenGardenState,
  type ZenPatternKind,
  type ZenPoint,
  type ZenStoneTint,
} from '../utils/zenSandLogic';
import { playZenRakeSound, playZenSmoothSound, playZenStoneSound } from '../utils/zenSandSound';

const MAX_UNDO_STEPS = 20;
const RAKE_SIZES: readonly ZenSandRakeSize[] = ['single', 'medium', 'wide'];

const stoneSwatchColors = (
  tint: ZenStoneTint,
  colors: ThemeColors,
): { fill: string; edge: string } => {
  switch (tint) {
    case 'moss':
      return { fill: colors.moss, edge: colors.mossInk };
    case 'sea':
      return { fill: colors.sea, edge: colors.seaInk };
    case 'clay':
      return { fill: colors.clay, edge: colors.clayInk };
    case 'oat':
    default:
      return { fill: colors.mochi, edge: colors.outline };
  }
};

export const ZenSandScreen: React.FC = () => {
  const navigation = useNavigation();
  const { t } = useTranslation();
  const { colors } = useThemeColors();
  const { settings, updateGameSettings } = useSettings();
  const { viewport, onLayout } = useMeasuredGameViewport();
  const zenSettings = getGameSettings(settings, 'zen-sand');

  const [mode, setMode] = useState<ZenSandMode>('rake');
  const [rakeSize, setRakeSize] = useState<ZenSandRakeSize>(zenSettings.rakeSize);
  const [stoneTint, setStoneTint] = useState<ZenStoneTint>('oat');
  const [removeMode, setRemoveMode] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [undoStack, setUndoStack] = useState<ZenGardenState[]>([]);

  const boardSize = useMemo(
    () =>
      calculateGameBoardSize(viewport, {
        horizontalPadding: Space.md * 2 + Space.base * 2 + 6,
        verticalReserve: 252,
        compactMinHeight: 220,
        maxHeightRatio: 0.56,
      }),
    [viewport],
  );

  const [garden, setGarden] = useState<ZenGardenState>(() =>
    createStarterZenGarden(boardSize.width, boardSize.height),
  );
  const gardenRef = useRef(garden);
  gardenRef.current = garden;

  useEffect(() => {
    setRakeSize(zenSettings.rakeSize);
  }, [zenSettings.rakeSize]);

  const commitGarden = useCallback((next: ZenGardenState) => {
    const previous = gardenRef.current;
    gardenRef.current = next;
    setUndoStack((prev) => [...prev.slice(-(MAX_UNDO_STEPS - 1)), previous]);
    setGarden(next);
  }, []);

  const handleSelectRakeSize = useCallback(
    (next: ZenSandRakeSize) => {
      setRakeSize(next);
      void updateGameSettings('zen-sand', { rakeSize: next });
    },
    [updateGameSettings],
  );

  const handleCommitStroke = useCallback(
    (points: ZenPoint[]) => {
      const cur = gardenRef.current;
      const stroke = createRakeStroke(points, rakeSize);
      commitGarden({
        ...cur,
        strokes: [...cur.strokes.slice(-(MAX_ZEN_STROKES - 1)), stroke],
      });
    },
    [commitGarden, rakeSize],
  );

  const handleAddRipple = useCallback(
    (x: number, y: number) => {
      const cur = gardenRef.current;
      const ripple = createZenRipple(x, y, boardSize.width, boardSize.height);
      commitGarden({
        ...cur,
        ripples: [...cur.ripples.slice(-(MAX_ZEN_RIPPLES - 1)), ripple],
      });
      playZenRakeSound(settings);
    },
    [boardSize.height, boardSize.width, commitGarden, settings],
  );

  const handleAddStone = useCallback(
    (x: number, y: number) => {
      const cur = gardenRef.current;
      if (cur.stones.length >= MAX_ZEN_STONES) return;
      const stone = createZenStone(
        x,
        y,
        stoneTint,
        cur.stones.length,
        boardSize.width,
        boardSize.height,
      );
      commitGarden({ ...cur, stones: [...cur.stones, stone] });
      playZenStoneSound(settings);
    },
    [boardSize.height, boardSize.width, commitGarden, settings, stoneTint],
  );

  const handleAddStoneQuick = useCallback(() => {
    const cur = gardenRef.current;
    if (cur.stones.length >= MAX_ZEN_STONES) return;
    const pos = findOpenStonePosition(cur.stones, boardSize.width, boardSize.height);
    handleAddStone(pos.x, pos.y);
  }, [boardSize.height, boardSize.width, handleAddStone]);

  const handleMoveStone = useCallback(
    (stoneId: string, x: number, y: number) => {
      const cur = gardenRef.current;
      commitGarden({
        ...cur,
        stones: moveZenStone(cur.stones, stoneId, x, y, boardSize.width, boardSize.height),
      });
      playZenStoneSound(settings);
    },
    [boardSize.height, boardSize.width, commitGarden, settings],
  );

  const handleRemoveStone = useCallback(
    (stoneId: string) => {
      const cur = gardenRef.current;
      const nextStones = removeZenStone(cur.stones, stoneId);
      if (nextStones.length === cur.stones.length) return;
      commitGarden({ ...cur, stones: nextStones });
      playZenStoneSound(settings);
    },
    [commitGarden, settings],
  );

  const handleSmoothSand = useCallback(() => {
    const cur = gardenRef.current;
    if (cur.strokes.length === 0 && cur.ripples.length === 0) return;
    commitGarden({ ...cur, strokes: [], ripples: [] });
    playZenSmoothSound(settings);
  }, [commitGarden, settings]);

  const handleApplyPattern = useCallback(
    (kind: ZenPatternKind) => {
      const cur = gardenRef.current;
      const pattern = createPresetPattern(kind, boardSize.width, boardSize.height);
      commitGarden({ ...cur, strokes: pattern.strokes, ripples: pattern.ripples });
      playZenSmoothSound(settings);
    },
    [boardSize.height, boardSize.width, commitGarden, settings],
  );

  const handleUndo = useCallback(() => {
    setUndoStack((prev) => {
      if (prev.length === 0) return prev;
      const previous = prev[prev.length - 1];
      gardenRef.current = previous;
      setGarden(previous);
      return prev.slice(0, -1);
    });
  }, []);

  const handleClearTray = useCallback(() => {
    commitGarden({ strokes: [], ripples: [], stones: [] });
    playZenSmoothSound(settings);
  }, [commitGarden, settings]);

  const hasGrooves = garden.strokes.length > 0 || garden.ripples.length > 0;
  const hasAnything = hasGrooves || garden.stones.length > 0;
  const trayFull = garden.stones.length >= MAX_ZEN_STONES;
  const prompt = t(
    mode === 'rake' ? 'games.zenSand.rakeInstruction' : 'games.zenSand.pebbleInstruction',
  );
  const sheetStyle = { backgroundColor: colors.surface, borderColor: colors.line };

  return (
    <GameShell
      onLayout={onLayout}
      testID='zen-sand-screen'
      title={t('games.zenSand.title')}
      prompt={prompt}
      onHome={() => navigation.goBack()}
      onMoreClose={() => setConfirmClear(false)}
      stageStyle={styles.stage}
      actions={
        <View style={styles.row} testID='zen-sand-actions'>
          <AppButton
            size='sm'
            variant='secondary'
            icon='settle'
            label={t('games.zenSand.smooth')}
            accessibilityHint={t('games.zenSand.smoothHint')}
            disabled={!hasGrooves}
            onPress={handleSmoothSand}
            testID='zen-sand-smooth'
          />
          <AppButton
            size='sm'
            variant='ghost'
            icon='undo'
            label={t('games.zenSand.undo')}
            accessibilityHint={t('games.zenSand.undoHint')}
            disabled={undoStack.length === 0}
            onPress={handleUndo}
            testID='zen-sand-undo'
          />
        </View>
      }
      more={(close) =>
        confirmClear ? (
          <>
            <Text accessibilityRole='header' style={[TypeStyle.title, { color: colors.text }]}>
              {t('games.zenSand.clearTitle')}
            </Text>
            <Text style={[TypeStyle.body, { color: colors.text }]}>
              {t('games.zenSand.clearConfirmMessage')}
            </Text>
            <AppButton
              icon='back'
              label={t('common.cancel')}
              variant='ghost'
              onPress={() => setConfirmClear(false)}
              testID='zen-sand-clear-cancel'
            />
            <AppButton
              icon='bin'
              label={t('games.zenSand.clearConfirm')}
              variant='danger'
              onPress={() => {
                handleClearTray();
                setConfirmClear(false);
                close();
              }}
              testID='zen-sand-clear-accept'
            />
          </>
        ) : (
          <>
            <Text accessibilityRole='header' style={[TypeStyle.label, { color: colors.textLight }]}>
              {t('games.zenSand.patternsTitle')}
            </Text>
            {ZEN_PATTERNS.map((kind) => (
              <AppButton
                key={kind}
                icon='waves'
                variant='ghost'
                label={t(`games.zenSand.patterns.${kind}` as TranslationKey)}
                accessibilityHint={t('games.zenSand.patternHint')}
                onPress={() => {
                  handleApplyPattern(kind);
                  close();
                }}
                testID={`zen-sand-more-pattern-${kind}`}
              />
            ))}
            <AppButton
              icon='bin'
              variant='danger'
              label={t('games.zenSand.clear')}
              disabled={!hasAnything}
              onPress={() => setConfirmClear(true)}
              testID='zen-sand-clear'
            />
          </>
        )
      }
    >
      <View style={styles.modeRow}>
        <SegmentedControl<ZenSandMode>
          value={mode}
          onValueChange={(next) => {
            setMode(next);
            if (next === 'rake') setRemoveMode(false);
          }}
          options={(['rake', 'pebble'] as const).map((value) => ({
            value,
            label: t(`games.zenSand.modes.${value}` as TranslationKey),
            testID: `zen-sand-mode-${value}`,
          }))}
        />
      </View>

      <ZenSandBoard
        width={boardSize.width}
        height={boardSize.height}
        mode={mode}
        rakeSize={rakeSize}
        stoneTint={stoneTint}
        removeMode={removeMode}
        strokes={garden.strokes}
        ripples={garden.ripples}
        stones={garden.stones}
        onCommitStroke={handleCommitStroke}
        onAddRipple={handleAddRipple}
        onAddStone={handleAddStone}
        onMoveStone={handleMoveStone}
        onRemoveStone={handleRemoveStone}
        onRakeMove={() => playZenRakeSound(settings)}
        accessibilityLabel={t('games.zenSand.boardAccessibility')}
      />

      {mode === 'rake' ? (
        <View style={styles.toolbar} testID='zen-sand-rake-toolbar'>
          <View style={styles.row}>
            {RAKE_SIZES.map((size) => {
              const selected = rakeSize === size;
              return (
                <Pressable
                  key={size}
                  onPress={() => handleSelectRakeSize(size)}
                  accessibilityRole='radio'
                  accessibilityState={{ checked: selected }}
                  accessibilityLabel={t(`games.zenSand.rakeSize.${size}` as TranslationKey)}
                  testID={`zen-sand-rake-${size}`}
                  style={({ pressed }) => [
                    styles.pillOption,
                    sheetStyle,
                    tonalLip(colors.lip, pressed),
                    selected && {
                      backgroundColor: colors.moss,
                      borderColor: colors.mossInk,
                      borderBottomColor: colors.mossInk,
                    },
                  ]}
                >
                  <ControlIcon
                    name='waves'
                    size={18}
                    color={selected ? colors.mossInk : colors.textLight}
                  />
                  <Text
                    style={[TypeStyle.buttonSm, { color: selected ? colors.mossInk : colors.text }]}
                  >
                    {t(`games.zenSand.rakeSize.${size}` as TranslationKey)}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          <View style={styles.row} testID='zen-sand-patterns-row'>
            {ZEN_PATTERNS.map((kind) => (
              <Pressable
                key={kind}
                onPress={() => handleApplyPattern(kind)}
                accessibilityRole='button'
                accessibilityLabel={t(`games.zenSand.patterns.${kind}` as TranslationKey)}
                accessibilityHint={t('games.zenSand.patternHint')}
                testID={`zen-sand-pattern-${kind}`}
                style={({ pressed }) => [
                  styles.pillOption,
                  sheetStyle,
                  tonalLip(colors.lip, pressed),
                ]}
              >
                <Text style={[TypeStyle.buttonSm, { color: colors.text }]}>
                  {t(`games.zenSand.patterns.${kind}` as TranslationKey)}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>
      ) : (
        <View style={styles.toolbar} testID='zen-sand-pebble-toolbar'>
          <View
            style={[styles.row, styles.swatchStrip, { backgroundColor: colors.sunken }]}
            accessibilityRole='radiogroup'
            accessibilityLabel={t('games.zenSand.stoneColors.label')}
          >
            {ZEN_STONE_TINTS.map((tint) => {
              const selected = !removeMode && stoneTint === tint;
              const swatch = stoneSwatchColors(tint, colors);
              return (
                <Pressable
                  key={tint}
                  onPress={() => {
                    setStoneTint(tint);
                    setRemoveMode(false);
                  }}
                  accessibilityRole='radio'
                  accessibilityState={{ checked: selected }}
                  accessibilityLabel={t(`games.zenSand.stoneColors.${tint}` as TranslationKey)}
                  testID={`zen-sand-stone-${tint}`}
                  style={[styles.swatchButton, selected && { borderColor: colors.text }]}
                >
                  <View
                    accessible={false}
                    style={[
                      styles.swatchFace,
                      { backgroundColor: swatch.fill, borderColor: swatch.edge },
                    ]}
                  >
                    {selected ? (
                      <ControlIcon name='check' size={16} color={swatch.edge} strokeWidth={2.4} />
                    ) : null}
                  </View>
                </Pressable>
              );
            })}
            <Pressable
              onPress={() => setRemoveMode((prev) => !prev)}
              accessibilityRole='switch'
              accessibilityState={{ checked: removeMode }}
              accessibilityLabel={t('games.zenSand.removeMode')}
              accessibilityHint={t('games.zenSand.removeModeHint')}
              testID='zen-sand-remove-toggle'
              style={({ pressed }) => [
                styles.pillOption,
                sheetStyle,
                tonalLip(colors.lip, pressed),
                removeMode && {
                  backgroundColor: colors.clay,
                  borderColor: colors.clayInk,
                  borderBottomColor: colors.clayInk,
                },
              ]}
            >
              <ControlIcon
                name='eraser'
                size={18}
                color={removeMode ? colors.clayInk : colors.text}
              />
              <Text
                style={[TypeStyle.buttonSm, { color: removeMode ? colors.clayInk : colors.text }]}
              >
                {t('games.zenSand.removeMode')}
              </Text>
            </Pressable>
          </View>
          <View style={styles.row}>
            <AppButton
              size='sm'
              variant='secondary'
              icon='pebble'
              label={t('games.zenSand.addStone')}
              accessibilityHint={t('games.zenSand.addStoneHint')}
              disabled={trayFull}
              onPress={handleAddStoneQuick}
              testID='zen-sand-add-stone'
            />
          </View>
          {trayFull ? (
            <Text style={[TypeStyle.helper, { color: colors.textLight }]}>
              {t('games.zenSand.trayFull')}
            </Text>
          ) : null}
        </View>
      )}
    </GameShell>
  );
};

const styles = StyleSheet.create({
  stage: { gap: Space.sm, padding: Space.sm },
  modeRow: { width: '100%', maxWidth: 340 },
  toolbar: { width: '100%', gap: Space.sm, alignItems: 'center' },
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    alignItems: 'center',
    gap: Space.sm,
  },
  pillOption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Space.xs,
    minHeight: HitTarget.min,
    paddingHorizontal: Space.md,
    paddingVertical: Space.xs,
    borderRadius: Radius.full,
    borderWidth: 1.5,
    borderBottomWidth: Lip.width,
  },
  swatchStrip: {
    paddingHorizontal: Space.sm,
    paddingVertical: Space.xs,
    borderRadius: Radius.card,
    gap: Space.xs,
  },
  swatchButton: {
    width: HitTarget.min,
    height: HitTarget.min,
    borderRadius: Radius.full,
    borderWidth: 2.5,
    borderColor: 'transparent',
    padding: 3,
  },
  swatchFace: {
    flex: 1,
    borderRadius: Radius.full,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
