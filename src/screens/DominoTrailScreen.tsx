import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import Svg, { Path } from 'react-native-svg';
import {
  DominoBuildTool,
  DominoMode,
  DominoSimulationSummary,
  DominoTrailBoard,
  DominoTrailBoardRef,
} from '../components/DominoTrailBoard';
import { useSettings } from '../context/SettingsContext';
import { useReducedMotion, useThemeColors } from '../utils/theme';
import { AppButton, AppScreen, SegmentedControl } from '../ui/components';
import { ControlIcon } from '../ui/components/ControlIcon';
import { GameShell } from '../ui/components/GameShell';
import { calculateGameBoardSize, useMeasuredGameViewport } from '../ui/gameLayout';
import { HitTarget, Lip, Radius, Space, TypeStyle, tonalLip } from '../ui/tokens';
import {
  createStarterTrack,
  DOMINO_PALETTE,
  DOMINO_STAMPS,
  eraseTilesNearPoints,
  MAX_DOMINO_COUNT,
  RAINBOW_COLOR_INDEX,
  shape,
  track,
  type DominoPoint,
  type DominoStamp,
  type DominoStroke,
  type DominoTile,
} from '../utils/dominoTrail/path';
import { loadDominoStrokes, saveDominoStrokes } from '../utils/dominoTrail/persistence';
import { createBoardViewport } from '../utils/dominoTrail/projection';
import { playDominoClack } from '../utils/dominoTrail/sound';

const MAX_UNDO_STEPS = 25;
const SAVE_DEBOUNCE_MS = 300;
const RAINBOW_PREVIEW = [0, 2, 3, 4, 5].map((index) => DOMINO_PALETTE[index].fill);

const SWATCHES: Array<{
  id: string;
  index: number;
  nameKey: string;
  fill?: string;
  stroke?: string;
}> = [
  { id: 'rainbow', index: RAINBOW_COLOR_INDEX, nameKey: 'games.dominoTrail.colors.rainbow' },
  ...DOMINO_PALETTE.map(({ id, nameKey, fill, stroke }, index) => ({
    id,
    index,
    nameKey,
    fill,
    stroke,
  })),
];

const STAMP_ICON_PATHS: Record<DominoStamp, string> = {
  spiral:
    'M12 12a1.5 1.5 0 1 1 2.2 1.3c-1.8 1-4-.2-4.2-2.2-.3-3 2.3-5.3 5.2-5 4 .4 6.6 4.2 5.9 8.1-.8 4.4-5.2 7.2-9.6 6.2-4.4-1-7.4-5.2-6.5-9.8',
  heart:
    'M12 20s-7-4.4-8.8-8.7C2 8.2 4.2 5 7.4 5c1.9 0 3.5 1 4.6 2.6C13.1 6 14.7 5 16.6 5 19.8 5 22 8.2 20.8 11.3 19 15.6 12 20 12 20Z',
  star: 'M12 3.5 14.6 9l6 .8-4.4 4.1 1.1 5.9L12 17l-5.3 2.8 1.1-5.9L3.4 9.8l6-.8Z',
  wave: 'M3 13c2.5-5 5.5-5 8 0s5.5 5 10-1',
};

export const DominoTrailScreen: React.FC = () => {
  const navigation = useNavigation();
  const { t } = useTranslation();
  const { colors } = useThemeColors();
  const { settings } = useSettings();
  const reducedMotion = useReducedMotion();
  const { viewport, onLayout } = useMeasuredGameViewport();
  const tr = t as unknown as (key: string) => string;

  const boardRef = useRef<DominoTrailBoardRef>(null);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingSaveRef = useRef<DominoStroke[] | null>(null);
  const allowNextBeforeRemoveRef = useRef(false);
  const hasLoadedRef = useRef(false);

  const [isLoading, setIsLoading] = useState(true);
  const [strokes, setStrokes] = useState<DominoStroke[]>([]);
  const [undoStack, setUndoStack] = useState<DominoStroke[][]>([]);
  const [mode, setMode] = useState<DominoMode>('build');
  const [tool, setTool] = useState<DominoBuildTool>('draw');
  const [selectedColor, setSelectedColor] = useState<number>(RAINBOW_COLOR_INDEX);
  const [slowMode, setSlowMode] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [simSummary, setSimSummary] = useState<DominoSimulationSummary>({
    hasActive: false,
    hasFallen: false,
    hasUpright: false,
  });

  const strokesRef = useRef(strokes);
  strokesRef.current = strokes;
  const isPortrait = viewport.height >= viewport.width;

  const boardSize = useMemo(
    () =>
      calculateGameBoardSize(viewport, {
        horizontalPadding: Space.md * 2 + Space.base * 2 + 6,
        verticalReserve: mode === 'build' ? 248 : 136,
        compactMinHeight: 220,
        maxHeightRatio: mode === 'build' ? 0.56 : 0.72,
      }),
    [viewport, mode],
  );
  const baseBounds = useMemo(
    () => createBoardViewport(boardSize.width, boardSize.height).bounds,
    [boardSize.width, boardSize.height],
  );
  const starterStrokes = useCallback(() => {
    const tiles = createStarterTrack(isPortrait, baseBounds);
    return tiles.length > 0 ? [tiles] : [];
  }, [baseBounds, isPortrait]);

  const flushPendingSave = useCallback(async () => {
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = null;
    const toSave = pendingSaveRef.current;
    pendingSaveRef.current = null;
    if (!toSave) return;
    try {
      await saveDominoStrokes(toSave);
    } catch (error) {
      console.warn('Error saving domino trail:', error);
    }
  }, []);

  const scheduleSave = useCallback(
    (next: DominoStroke[]) => {
      pendingSaveRef.current = next;
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
      saveTimerRef.current = setTimeout(() => void flushPendingSave(), SAVE_DEBOUNCE_MS);
    },
    [flushPendingSave],
  );

  useEffect(() => {
    if (hasLoadedRef.current) return;
    hasLoadedRef.current = true;
    let active = true;
    void loadDominoStrokes().then((saved) => {
      if (!active) return;
      setStrokes(saved ?? starterStrokes());
      setIsLoading(false);
    });
    return () => {
      active = false;
    };
  }, [starterStrokes]);

  useEffect(() => () => void flushPendingSave(), [flushPendingSave]);

  useEffect(
    () =>
      navigation.addListener('beforeRemove', async (event) => {
        if (allowNextBeforeRemoveRef.current) {
          allowNextBeforeRemoveRef.current = false;
          return;
        }
        event.preventDefault();
        await flushPendingSave();
        allowNextBeforeRemoveRef.current = true;
        navigation.dispatch(event.data.action);
      }),
    [flushPendingSave, navigation],
  );

  const applyStrokesChange = useCallback(
    (next: DominoStroke[]) => {
      setUndoStack((prev) => [...prev.slice(-(MAX_UNDO_STEPS - 1)), strokesRef.current]);
      setStrokes(next);
      scheduleSave(next);
    },
    [scheduleSave],
  );

  const handleCommitStroke = useCallback(
    (tiles: DominoTile[]) => {
      if (tiles.length > 0) applyStrokesChange([...strokesRef.current, tiles]);
    },
    [applyStrokesChange],
  );

  const handleErasePath = useCallback(
    (eraserPoints: DominoPoint[], radius?: number) => {
      const { nextStrokes, removedCount } = eraseTilesNearPoints(
        strokesRef.current,
        eraserPoints,
        radius,
      );
      if (removedCount > 0) applyStrokesChange(nextStrokes);
    },
    [applyStrokesChange],
  );

  const handleUndo = useCallback(() => {
    setUndoStack((prev) => {
      if (prev.length === 0) return prev;
      const previous = prev[prev.length - 1];
      setStrokes(previous);
      scheduleSave(previous);
      return prev.slice(0, -1);
    });
  }, [scheduleSave]);

  const handleStamp = useCallback(
    (stampKind: DominoStamp) => {
      const minHalf = Math.min(baseBounds.halfWidth, baseBounds.halfHeight);
      const scale = Math.max(0.55, Math.min(1.0, (minHalf * 0.84) / 3.4));
      const tiles = track(
        shape(stampKind, { x: 0, z: 0 }, scale),
        [],
        selectedColor,
        baseBounds,
        MAX_DOMINO_COUNT,
      );
      if (tiles.length > 0) {
        applyStrokesChange([tiles]);
        playDominoClack(settings, true);
      }
    },
    [applyStrokesChange, baseBounds, selectedColor, settings],
  );

  const handleDominoHit = useCallback(
    (placing: boolean) => playDominoClack(settings, placing),
    [settings],
  );

  const hasTiles = strokes.length > 0;
  const sheetStyle = { backgroundColor: colors.surface, borderColor: colors.line };
  const slowButtonProps = {
    variant: (slowMode ? 'secondary' : 'ghost') as 'secondary' | 'ghost',
    label: tr(slowMode ? 'games.dominoTrail.slowOn' : 'games.dominoTrail.slowOff'),
    accessibilityRole: 'switch' as const,
    accessibilityState: { checked: slowMode },
    'aria-checked': slowMode,
  };

  if (isLoading) {
    return (
      <AppScreen>
        <View style={styles.center}>
          <Text style={[TypeStyle.body, { color: colors.text }]}>{t('common.loading')}</Text>
        </View>
      </AppScreen>
    );
  }

  return (
    <GameShell
      onLayout={onLayout}
      testID='domino-trail-screen'
      title={tr('games.dominoTrail.title')}
      onHome={() => void flushPendingSave().then(() => navigation.goBack())}
      onMoreClose={() => setConfirmClear(false)}
      stageStyle={styles.stage}
      actions={
        <View style={styles.row} testID='domino-trail-actions'>
          <AppButton
            size='sm'
            icon='play'
            label={tr('games.dominoTrail.push')}
            accessibilityHint={tr('games.dominoTrail.pushHint')}
            disabled={!hasTiles || (simSummary.hasFallen && !simSummary.hasUpright)}
            onPress={() => {
              if (mode !== 'play') setMode('play');
              boardRef.current?.pushNext();
            }}
            testID='domino-push-button'
          />
          {mode === 'play' ? (
            <>
              <AppButton
                size='sm'
                variant='secondary'
                icon='repeat'
                label={tr('games.dominoTrail.reset')}
                accessibilityHint={tr('games.dominoTrail.resetHint')}
                disabled={!simSummary.hasFallen}
                onPress={() => boardRef.current?.resetDominoes()}
                testID='domino-reset-button'
              />
              <AppButton
                size='sm'
                {...slowButtonProps}
                accessibilityHint={tr('games.dominoTrail.slowHint')}
                onPress={() => setSlowMode((prev) => !prev)}
                testID='domino-slow-button'
              />
            </>
          ) : (
            <AppButton
              size='sm'
              variant='ghost'
              icon='undo'
              label={tr('games.dominoTrail.undo')}
              accessibilityHint={tr('games.dominoTrail.undoHint')}
              disabled={undoStack.length === 0}
              onPress={handleUndo}
              testID='domino-undo-button'
            />
          )}
        </View>
      }
      more={(close) =>
        confirmClear ? (
          <>
            <Text accessibilityRole='header' style={[TypeStyle.title, { color: colors.text }]}>
              {tr('games.dominoTrail.clearTitle')}
            </Text>
            <Text style={[TypeStyle.body, { color: colors.text }]}>
              {tr('games.dominoTrail.clearConfirmMessage')}
            </Text>
            <AppButton
              icon='back'
              label={t('common.cancel')}
              variant='ghost'
              onPress={() => setConfirmClear(false)}
              testID='domino-clear-cancel'
            />
            <AppButton
              icon='bin'
              label={tr('games.dominoTrail.clearConfirm')}
              variant='danger'
              onPress={() => {
                if (strokesRef.current.length > 0) applyStrokesChange([]);
                setConfirmClear(false);
                close();
              }}
              testID='domino-clear-accept'
            />
          </>
        ) : (
          <>
            <AppButton
              {...slowButtonProps}
              onPress={() => {
                setSlowMode((prev) => !prev);
                close();
              }}
              testID='domino-more-slow-button'
            />
            <AppButton
              icon='repeat'
              variant='ghost'
              label={tr('games.dominoTrail.starterTrack')}
              onPress={() => {
                applyStrokesChange(starterStrokes());
                setMode('build');
                close();
              }}
              testID='domino-starter-button'
            />
            <AppButton
              icon='bin'
              variant='danger'
              label={tr('games.dominoTrail.clear')}
              disabled={!hasTiles}
              onPress={() => setConfirmClear(true)}
              testID='domino-clear-button'
            />
          </>
        )
      }
    >
      <View style={styles.modeRow}>
        <SegmentedControl<DominoMode>
          value={mode}
          onValueChange={setMode}
          options={(['build', 'play'] as const).map((value) => ({
            value,
            label: tr(`games.dominoTrail.modes.${value}`),
            testID: `domino-mode-${value}`,
          }))}
        />
      </View>

      <DominoTrailBoard
        ref={boardRef}
        width={boardSize.width}
        height={boardSize.height}
        strokes={strokes}
        mode={mode}
        tool={tool}
        selectedColor={selectedColor}
        slowMode={slowMode}
        reducedMotion={reducedMotion}
        onCommitStroke={handleCommitStroke}
        onErasePath={handleErasePath}
        onSimulationStateChange={setSimSummary}
        onDominoHit={handleDominoHit}
        accessibilityLabel={tr('games.dominoTrail.boardAccessibility')}
      />

      {mode === 'build' && (
        <View style={styles.buildToolbar} testID='domino-build-toolbar'>
          <View style={[styles.row, styles.paletteRow, { backgroundColor: colors.sunken }]}>
            {SWATCHES.map((swatch) => {
              const isSelected = tool === 'draw' && selectedColor === swatch.index;
              return (
                <Pressable
                  key={swatch.id}
                  onPress={() => {
                    setSelectedColor(swatch.index);
                    setTool('draw');
                  }}
                  accessibilityRole='radio'
                  accessibilityLabel={tr(swatch.nameKey)}
                  accessibilityState={{ checked: isSelected }}
                  testID={`domino-color-${swatch.id}`}
                  style={[styles.swatchButton, isSelected && { borderColor: colors.text }]}
                >
                  <View
                    accessible={false}
                    style={[
                      styles.swatchFace,
                      swatch.fill
                        ? { backgroundColor: swatch.fill, borderColor: swatch.stroke }
                        : { borderColor: colors.line },
                    ]}
                  >
                    {!swatch.fill &&
                      RAINBOW_PREVIEW.map((fill) => (
                        <View key={fill} style={[styles.rainbowSlice, { backgroundColor: fill }]} />
                      ))}
                  </View>
                </Pressable>
              );
            })}
            <Pressable
              onPress={() => setTool((prev) => (prev === 'erase' ? 'draw' : 'erase'))}
              accessibilityRole='switch'
              accessibilityLabel={tr('games.dominoTrail.eraser')}
              accessibilityHint={tr('games.dominoTrail.eraserHint')}
              accessibilityState={{ checked: tool === 'erase' }}
              testID='domino-eraser-button'
              style={({ pressed }) => [
                styles.eraserButton,
                sheetStyle,
                tonalLip(colors.lip, pressed),
                tool === 'erase' && {
                  backgroundColor: colors.clay,
                  borderColor: colors.clayInk,
                  borderBottomColor: colors.clayInk,
                },
              ]}
            >
              <ControlIcon
                name='eraser'
                size={20}
                color={tool === 'erase' ? colors.clayInk : colors.text}
              />
            </Pressable>
          </View>

          <View style={styles.row} testID='domino-stamps-row'>
            {DOMINO_STAMPS.map((stampKind) => (
              <Pressable
                key={stampKind}
                onPress={() => handleStamp(stampKind)}
                accessibilityRole='button'
                accessibilityLabel={tr(`games.dominoTrail.stamps.${stampKind}`)}
                accessibilityHint={tr('games.dominoTrail.stampHint')}
                testID={`domino-stamp-${stampKind}`}
                style={({ pressed }) => [
                  styles.stampButton,
                  sheetStyle,
                  tonalLip(colors.lip, pressed),
                ]}
              >
                <Svg width={18} height={18} viewBox='0 0 24 24' accessible={false}>
                  <Path
                    d={STAMP_ICON_PATHS[stampKind]}
                    fill='none'
                    stroke={colors.duskInk}
                    strokeWidth='2'
                    strokeLinecap='round'
                    strokeLinejoin='round'
                  />
                </Svg>
                <Text style={[TypeStyle.buttonSm, { color: colors.text }]}>
                  {tr(`games.dominoTrail.stamps.${stampKind}`)}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>
      )}
    </GameShell>
  );
};

const styles = StyleSheet.create({
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  stage: { gap: Space.sm, padding: Space.sm },
  modeRow: { width: '100%', maxWidth: 340 },
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    alignItems: 'center',
    gap: Space.sm,
  },
  buildToolbar: { width: '100%', gap: Space.sm, alignItems: 'center' },
  paletteRow: {
    gap: Space.xs,
    paddingHorizontal: Space.sm,
    paddingVertical: Space.xs,
    borderRadius: Radius.card,
    maxWidth: '100%',
  },
  swatchButton: {
    width: HitTarget.min,
    height: HitTarget.min,
    borderRadius: Radius.full,
    borderWidth: 2.5,
    borderColor: 'transparent',
    padding: 2,
  },
  swatchFace: {
    flex: 1,
    flexDirection: 'row',
    borderRadius: Radius.full,
    borderWidth: 1.5,
    overflow: 'hidden',
  },
  rainbowSlice: { flex: 1, height: '100%' },
  eraserButton: {
    width: HitTarget.min,
    height: HitTarget.min,
    borderRadius: Radius.full,
    borderWidth: 1.5,
    borderBottomWidth: Lip.width,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stampButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Space.xs,
    minHeight: HitTarget.min,
    paddingHorizontal: Space.md,
    paddingVertical: Space.xs,
    borderRadius: Radius.full,
    borderWidth: 1.5,
  },
});
