import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import { LittleGardenBoard, type GardenEffect } from '../components/LittleGardenBoard';
import { useSettings } from '../context/SettingsContext';
import type { TranslationKey } from '../i18n/types';
import { tintInkKey, type ThemeColors } from '../types';
import { AppButton } from '../ui/components';
import { ControlIcon } from '../ui/components/ControlIcon';
import { GamePicture } from '../ui/components/GamePicture';
import { GameShell } from '../ui/components/GameShell';
import { HitTarget, Lip, Radius, Space, TypeStyle, tonalLip } from '../ui/tokens';
import {
  applyGardenTool,
  createEmptyWindowsill,
  createStarterWindowsill,
  cycleGardenVisitor,
  getRecommendedTool,
  getSelectedPot,
  POT_TINTS,
  selectPot,
  setPotTint,
  type GardenTool,
  type LittleGardenState,
  type PotTint,
} from '../utils/littleGardenLogic';
import { playCompleteSound, playFlipSound, playMatchSound } from '../utils/sounds';
import { useReducedMotion, useThemeColors } from '../utils/theme';

const MAX_UNDO_STEPS = 20;
const EFFECT_DISPLAY_MS = 950;

const TOOLS: ReadonlyArray<{
  readonly id: GardenTool;
  readonly picture: 'trowel' | 'watering-can' | 'sun';
  readonly accent: 'moss' | 'sea' | 'honey';
}> = [
  { id: 'plant', picture: 'trowel', accent: 'moss' },
  { id: 'water', picture: 'watering-can', accent: 'sea' },
  { id: 'sun', picture: 'sun', accent: 'honey' },
];

const resolveToolAccent = (
  accent: 'moss' | 'sea' | 'honey',
  colors: ThemeColors,
): { fill: string; ink: string } => ({
  fill: colors[accent],
  ink: colors[tintInkKey(accent)],
});

export const LittleGardenScreen: React.FC = () => {
  const navigation = useNavigation();
  const { t } = useTranslation();
  const { colors, isDark } = useThemeColors();
  const { settings } = useSettings();
  const reducedMotion = useReducedMotion();
  const livelyMotion = settings.movement === 'lively' && !reducedMotion;

  const [garden, setGarden] = useState<LittleGardenState>(createStarterWindowsill);
  const [undoStack, setUndoStack] = useState<LittleGardenState[]>([]);
  const [showVisitor, setShowVisitor] = useState(true);
  const [activeEffect, setActiveEffect] = useState<GardenEffect | null>(null);
  const [promptOverride, setPromptOverride] = useState<string | null>(null);

  const gardenRef = useRef(garden);
  gardenRef.current = garden;
  const effectNonceRef = useRef(0);
  const effectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearEffectTimer = useCallback(() => {
    if (effectTimerRef.current !== null) {
      clearTimeout(effectTimerRef.current);
      effectTimerRef.current = null;
    }
  }, []);

  useEffect(() => clearEffectTimer, [clearEffectTimer]);

  const showCareEffect = useCallback(
    (potId: string, kind: GardenEffect['kind']) => {
      clearEffectTimer();
      effectNonceRef.current += 1;
      setActiveEffect({ potId, kind, nonce: effectNonceRef.current });
      effectTimerRef.current = setTimeout(() => {
        setActiveEffect(null);
        effectTimerRef.current = null;
      }, EFFECT_DISPLAY_MS);
    },
    [clearEffectTimer],
  );

  const commitGarden = useCallback((next: LittleGardenState) => {
    const previous = gardenRef.current;
    gardenRef.current = next;
    setUndoStack((prev) => [...prev.slice(-(MAX_UNDO_STEPS - 1)), previous]);
    setGarden(next);
  }, []);

  const handleSelectPot = useCallback(
    (potId: string) => {
      const cur = gardenRef.current;
      const next = selectPot(cur, potId);
      gardenRef.current = next;
      setGarden(next);
      setPromptOverride(null);
      void playFlipSound(settings);
    },
    [settings],
  );

  const handleToolPress = useCallback(
    (tool: GardenTool) => {
      const cur = gardenRef.current;
      const result = applyGardenTool(cur, tool);
      const targetPot = getSelectedPot(result.state);
      const potNumber = targetPot.index + 1;
      const varietyName = t(`games.littleGarden.varieties.${targetPot.variety}` as TranslationKey);

      showCareEffect(result.targetPotId, result.effect);

      if (result.needsSeed) {
        setPromptOverride(t('games.littleGarden.prompts.needsSeed', { number: potNumber }));
        void playFlipSound(settings);
        return;
      }

      commitGarden(result.state);

      if (tool === 'plant') {
        setPromptOverride(
          t('games.littleGarden.prompts.planted', { number: potNumber, variety: varietyName }),
        );
        void playFlipSound(settings);
        return;
      }

      if (result.bloomedNow) {
        setPromptOverride(
          t('games.littleGarden.prompts.justBloomed', { number: potNumber, variety: varietyName }),
        );
        void playCompleteSound(settings);
        return;
      }

      if (result.refreshedBloom) {
        setPromptOverride(t('games.littleGarden.prompts.refreshed', { variety: varietyName }));
        void playMatchSound(settings);
        return;
      }

      setPromptOverride(
        t(
          tool === 'water'
            ? 'games.littleGarden.prompts.watered'
            : 'games.littleGarden.prompts.warmed',
          { number: potNumber },
        ),
      );
      void playMatchSound(settings);
    },
    [commitGarden, settings, showCareEffect, t],
  );

  const handleSelectPotTint = useCallback(
    (tint: PotTint) => {
      const cur = gardenRef.current;
      const next = setPotTint(cur, tint);
      if (next === cur) return;
      commitGarden(next);
      void playFlipSound(settings);
    },
    [commitGarden, settings],
  );

  const handlePressVisitor = useCallback(() => {
    const cur = gardenRef.current;
    const next = cycleGardenVisitor(cur);
    if (!next.visitor || !next.visitorPotId) return;
    commitGarden(next);
    const hostPot = next.pots.find((pot) => pot.id === next.visitorPotId);
    const potNumber = (hostPot?.index ?? 0) + 1;
    const visitorName = t(`games.littleGarden.visitors.${next.visitor}` as TranslationKey);
    setPromptOverride(
      t('games.littleGarden.prompts.visitorChanged', { visitor: visitorName, number: potNumber }),
    );
    void playFlipSound(settings);
  }, [commitGarden, settings, t]);

  const handleUndo = useCallback(() => {
    setUndoStack((prev) => {
      if (prev.length === 0) return prev;
      const previous = prev[prev.length - 1];
      gardenRef.current = previous;
      setGarden(previous);
      setPromptOverride(null);
      return prev.slice(0, -1);
    });
    clearEffectTimer();
    setActiveEffect(null);
  }, [clearEffectTimer]);

  const handleNewWindowsill = useCallback(() => {
    commitGarden(createEmptyWindowsill());
    clearEffectTimer();
    setActiveEffect(null);
    setPromptOverride(null);
    void playFlipSound(settings);
  }, [clearEffectTimer, commitGarden, settings]);

  const handleStarterWindowsill = useCallback(() => {
    commitGarden(createStarterWindowsill());
    clearEffectTimer();
    setActiveEffect(null);
    setPromptOverride(null);
    void playFlipSound(settings);
  }, [clearEffectTimer, commitGarden, settings]);

  const selectedPot = getSelectedPot(garden);
  const selectedPotNumber = selectedPot.index + 1;
  const selectedVariety = t(
    `games.littleGarden.varieties.${selectedPot.variety}` as TranslationKey,
  );
  const recommendedTool = getRecommendedTool(selectedPot.stage);

  const defaultPrompt =
    selectedPot.stage === 'bloomed'
      ? t('games.littleGarden.prompts.bloomed', {
          number: selectedPotNumber,
          variety: selectedVariety,
        })
      : t(`games.littleGarden.prompts.${selectedPot.stage}` as TranslationKey, {
          number: selectedPotNumber,
        });

  const prompt = promptOverride ?? defaultPrompt;

  return (
    <GameShell
      testID='little-garden-screen'
      title={t('games.littleGarden.title')}
      prompt={prompt}
      onHome={() => navigation.goBack()}
      stageStyle={styles.stage}
      actions={
        <View style={styles.row} testID='little-garden-actions'>
          <AppButton
            size='sm'
            variant='ghost'
            icon='undo'
            label={t('games.littleGarden.undo')}
            accessibilityHint={t('games.littleGarden.undoHint')}
            disabled={undoStack.length === 0}
            onPress={handleUndo}
            testID='little-garden-undo'
          />
          <AppButton
            size='sm'
            variant='secondary'
            icon='repeat'
            label={t('games.littleGarden.newWindowsill')}
            accessibilityHint={t('games.littleGarden.newWindowsillHint')}
            onPress={handleNewWindowsill}
            testID='little-garden-new'
          />
        </View>
      }
      more={(close) => (
        <>
          <Text accessibilityRole='header' style={[TypeStyle.label, { color: colors.textLight }]}>
            {t('games.littleGarden.windowsillOptions')}
          </Text>
          <AppButton
            icon='repeat'
            variant='secondary'
            label={t('games.littleGarden.newWindowsill')}
            accessibilityHint={t('games.littleGarden.newWindowsillHint')}
            onPress={() => {
              handleNewWindowsill();
              close();
            }}
            testID='little-garden-more-new'
          />
          <AppButton
            icon='sparkle'
            variant='secondary'
            label={t('games.littleGarden.starterWindowsill')}
            accessibilityHint={t('games.littleGarden.starterWindowsillHint')}
            onPress={() => {
              handleStarterWindowsill();
              close();
            }}
            testID='little-garden-starter'
          />
          <AppButton
            icon='eye'
            variant='ghost'
            label={t(
              showVisitor
                ? 'games.littleGarden.visitorToggleHide'
                : 'games.littleGarden.visitorToggleShow',
            )}
            accessibilityHint={t('games.littleGarden.visitorToggleHint')}
            onPress={() => {
              setShowVisitor((prev) => !prev);
              close();
            }}
            testID='little-garden-toggle-visitor'
          />
        </>
      )}
    >
      <LittleGardenBoard
        pots={garden.pots}
        selectedPotId={garden.selectedPotId}
        visitor={garden.visitor}
        visitorPotId={garden.visitorPotId}
        showVisitor={showVisitor}
        activeEffect={activeEffect}
        reducedMotion={reducedMotion}
        livelyMotion={livelyMotion}
        onSelectPot={handleSelectPot}
        onPressVisitor={handlePressVisitor}
        accessibilityLabel={t('games.littleGarden.boardAccessibility')}
      />

      {/* Chunky child-paced potting tools (>= 56px targets) */}
      <View
        style={styles.toolsRow}
        accessibilityLabel={t('games.littleGarden.toolsLabel')}
        testID='little-garden-tools'
      >
        {TOOLS.map((tool) => {
          const isSuggested = recommendedTool === tool.id;
          const accent = resolveToolAccent(tool.accent, colors);
          return (
            <Pressable
              key={tool.id}
              onPress={() => handleToolPress(tool.id)}
              accessibilityRole='button'
              accessibilityLabel={t(`games.littleGarden.tools.${tool.id}` as TranslationKey)}
              accessibilityHint={t(`games.littleGarden.toolHints.${tool.id}` as TranslationKey)}
              testID={`little-garden-tool-${tool.id}`}
              style={({ pressed }) => [
                styles.toolChip,
                {
                  backgroundColor: isSuggested ? accent.fill : colors.surface,
                  borderColor: isSuggested ? accent.ink : colors.line,
                },
                tonalLip(isSuggested ? accent.ink : colors.lip, pressed),
              ]}
            >
              <View style={isDark ? styles.duskArt : undefined}>
                <GamePicture name={tool.picture} size={28} />
              </View>
              <Text style={[TypeStyle.button, { color: isSuggested ? accent.ink : colors.text }]}>
                {t(`games.littleGarden.tools.${tool.id}` as TranslationKey)}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {/* Matte pot colour picker strip */}
      <View
        style={[
          styles.colorStrip,
          { backgroundColor: colors.background, borderColor: colors.line },
        ]}
        testID='little-garden-color-picker'
      >
        <Text style={[TypeStyle.helper, styles.colorLabel, { color: colors.textLight }]}>
          {t('games.littleGarden.potColors.label')}
        </Text>
        <View
          style={styles.swatchRow}
          accessibilityRole='radiogroup'
          accessibilityLabel={t('games.littleGarden.potColors.label')}
        >
          {POT_TINTS.map((tint) => {
            const selected = selectedPot.tint === tint;
            const fill = colors[tint];
            const ink = colors[tintInkKey(tint)];
            return (
              <Pressable
                key={tint}
                onPress={() => handleSelectPotTint(tint)}
                accessibilityRole='radio'
                accessibilityState={{ checked: selected }}
                accessibilityLabel={t(`games.littleGarden.potColors.${tint}` as TranslationKey)}
                testID={`little-garden-color-${tint}`}
                style={[styles.swatchButton, selected && { borderColor: colors.text }]}
              >
                <View
                  accessible={false}
                  style={[styles.swatchFace, { backgroundColor: fill, borderColor: ink }]}
                >
                  {selected ? (
                    <ControlIcon name='check' size={16} color={ink} strokeWidth={2.4} />
                  ) : null}
                </View>
              </Pressable>
            );
          })}
        </View>
      </View>
    </GameShell>
  );
};

const styles = StyleSheet.create({
  stage: {
    gap: Space.md,
    paddingHorizontal: Space.sm,
    paddingVertical: Space.md,
  },
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    alignItems: 'center',
    gap: Space.sm,
  },
  toolsRow: {
    width: '100%',
    maxWidth: 580,
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    alignItems: 'center',
    gap: Space.sm,
  },
  toolChip: {
    flexGrow: 1,
    minWidth: 104,
    minHeight: HitTarget.comfortable,
    paddingHorizontal: Space.base,
    paddingVertical: Space.sm,
    borderRadius: Radius.full,
    borderWidth: 1.5,
    borderBottomWidth: Lip.width,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Space.sm,
  },
  duskArt: {
    opacity: 0.9,
  },
  colorStrip: {
    width: '100%',
    maxWidth: 580,
    borderRadius: Radius.card,
    borderWidth: 1,
    paddingHorizontal: Space.md,
    paddingVertical: Space.xs,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Space.sm,
  },
  colorLabel: {
    textAlign: 'center',
  },
  swatchRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'center',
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
