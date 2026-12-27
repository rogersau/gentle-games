import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, PanResponder, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import { LittleGardenBoard, type GardenEffect } from '../components/LittleGardenBoard';
import { useSettings } from '../context/SettingsContext';
import type { TranslationKey } from '../i18n/types';
import { tintInkKey, type ThemeColors } from '../types';
import { CALM_EASING } from '../ui/animations';
import { AppButton } from '../ui/components';
import { ControlIcon } from '../ui/components/ControlIcon';
import { GamePicture } from '../ui/components/GamePicture';
import { GameShell } from '../ui/components/GameShell';
import { HitTarget, Lip, Motion, Radius, Space, TypeStyle, tonalLip } from '../ui/tokens';
import {
  findRectKeyAtPoint,
  measureViewportRect,
  readWebViewportRect,
  resolveViewportPoint,
  WEB_DRAG_STYLE,
  type ViewportRect,
} from '../utils/dragGeometry';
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
import { webGameDragSurface } from '../utils/pwaInteractionGuards';
import { playCompleteSound, playFlipSound, playMatchSound } from '../utils/sounds';
import { useReducedMotion, useThemeColors } from '../utils/theme';

const MAX_UNDO_STEPS = 20;
const EFFECT_DISPLAY_MS = 950;
const TOOL_DRAG_THRESHOLD = 6;
const supportsNativeDriver = Platform.OS !== 'web';

interface DraggableGardenToolProps {
  toolId: GardenTool;
  picture: 'trowel' | 'watering-can' | 'sun';
  label: string;
  hint: string;
  isSuggested: boolean;
  accentFill: string;
  accentInk: string;
  isDark: boolean;
  reducedMotion: boolean;
  onPress: (tool: GardenTool) => void;
  onDragStart: () => void;
  onDragMove: (clientX: number, clientY: number) => void;
  onDragDrop: (tool: GardenTool, clientX: number, clientY: number) => void;
  onDragCancel: () => void;
}

const DraggableGardenTool: React.FC<DraggableGardenToolProps> = ({
  toolId,
  picture,
  label,
  hint,
  isSuggested,
  accentFill,
  accentInk,
  isDark,
  reducedMotion,
  onPress,
  onDragStart,
  onDragMove,
  onDragDrop,
  onDragCancel,
}) => {
  const { colors } = useThemeColors();
  const [position] = useState(() => new Animated.ValueXY());
  const [isDragging, setIsDragging] = useState(false);
  const draggedRef = useRef(false);
  const suppressPressUntilRef = useRef(0);
  const lastPointRef = useRef<{ x: number; y: number } | null>(null);
  const propsRef = useRef({
    toolId,
    reducedMotion,
    onPress,
    onDragStart,
    onDragMove,
    onDragDrop,
    onDragCancel,
  });
  propsRef.current = {
    toolId,
    reducedMotion,
    onPress,
    onDragStart,
    onDragMove,
    onDragDrop,
    onDragCancel,
  };

  const panResponder = useMemo(() => {
    const resetPosition = () => {
      setIsDragging(false);
      lastPointRef.current = null;
      if (propsRef.current.reducedMotion) {
        position.setValue({ x: 0, y: 0 });
        return;
      }
      Animated.timing(position, {
        toValue: { x: 0, y: 0 },
        duration: Math.round(Motion.duration / 2),
        easing: CALM_EASING,
        useNativeDriver: supportsNativeDriver,
      }).start();
    };

    return PanResponder.create({
      onStartShouldSetPanResponderCapture: (_, gesture) => gesture.numberActiveTouches <= 1,
      onStartShouldSetPanResponder: (_, gesture) => gesture.numberActiveTouches <= 1,
      onPanResponderGrant: (event, gesture) => {
        draggedRef.current = false;
        const pt = resolveViewportPoint(event, gesture);
        if (pt) lastPointRef.current = pt;
      },
      onPanResponderMove: (event, gesture) => {
        if (!draggedRef.current) {
          if (Math.hypot(gesture.dx, gesture.dy) <= TOOL_DRAG_THRESHOLD) return;
          draggedRef.current = true;
          setIsDragging(true);
          propsRef.current.onDragStart();
        }
        position.setValue({ x: gesture.dx, y: gesture.dy });
        const pt = resolveViewportPoint(event, gesture);
        if (pt) {
          lastPointRef.current = pt;
          propsRef.current.onDragMove(pt.x, pt.y);
        }
      },
      onPanResponderRelease: (event, gesture) => {
        const wasDragging = draggedRef.current;
        const pt = resolveViewportPoint(event, gesture) ?? lastPointRef.current;
        draggedRef.current = false;
        suppressPressUntilRef.current = Date.now() + 400;
        if (!wasDragging) {
          lastPointRef.current = null;
          propsRef.current.onPress(propsRef.current.toolId);
          return;
        }
        resetPosition();
        if (pt) {
          propsRef.current.onDragDrop(propsRef.current.toolId, pt.x, pt.y);
        } else {
          propsRef.current.onDragCancel();
        }
      },
      onPanResponderTerminationRequest: () => false,
      onPanResponderTerminate: () => {
        const wasDragging = draggedRef.current;
        draggedRef.current = false;
        if (wasDragging) {
          resetPosition();
          propsRef.current.onDragCancel();
        } else {
          lastPointRef.current = null;
        }
      },
    });
  }, [position]);

  return (
    <View
      {...webGameDragSurface}
      collapsable={false}
      style={[styles.toolWrap, WEB_DRAG_STYLE, isDragging && styles.toolWrapDragging]}
      {...panResponder.panHandlers}
    >
      <Pressable
        style={WEB_DRAG_STYLE}
        onPress={() => {
          if (Date.now() < suppressPressUntilRef.current) return;
          onPress(toolId);
        }}
        accessibilityRole='button'
        accessibilityLabel={label}
        accessibilityHint={hint}
        testID={`little-garden-tool-${toolId}`}
      >
        {({ pressed }) => (
          <Animated.View
            pointerEvents='none'
            style={[
              styles.toolChip,
              {
                backgroundColor: isSuggested || isDragging ? accentFill : colors.surface,
                borderColor: isSuggested || isDragging ? accentInk : colors.line,
              },
              tonalLip(isSuggested || isDragging ? accentInk : colors.lip, pressed),
              { transform: [{ translateX: position.x }, { translateY: position.y }] },
            ]}
          >
            <View style={isDark ? styles.duskArt : undefined}>
              <GamePicture name={picture} size={24} />
            </View>
            <Text
              numberOfLines={1}
              style={[
                TypeStyle.buttonSm,
                { color: isSuggested || isDragging ? accentInk : colors.text },
              ]}
            >
              {label}
            </Text>
          </Animated.View>
        )}
      </Pressable>
    </View>
  );
};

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
  const [hoveredPotId, setHoveredPotId] = useState<string | null>(null);

  const gardenRef = useRef(garden);
  gardenRef.current = garden;
  const potViewRefs = useRef<Record<string, View | null>>({});
  const potRectsRef = useRef<Record<string, ViewportRect>>({});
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

  const handleRegisterPotView = useCallback((potId: string, node: View | null) => {
    potViewRefs.current[potId] = node;
  }, []);

  const measurePotRects = useCallback(() => {
    const next: Record<string, ViewportRect> = {};
    for (const pot of gardenRef.current.pots) {
      measureViewportRect(potViewRefs.current[pot.id] ?? null, (rect) => {
        if (rect) {
          next[pot.id] = rect;
          potRectsRef.current = { ...potRectsRef.current, [pot.id]: rect };
        }
      });
    }
    potRectsRef.current = next;
  }, []);

  const resolveHoveredPot = useCallback((clientX: number, clientY: number): string | null => {
    const liveRects: Record<string, ViewportRect> = {};
    for (const pot of gardenRef.current.pots) {
      const rect =
        readWebViewportRect(potViewRefs.current[pot.id] ?? null) ?? potRectsRef.current[pot.id];
      if (rect) liveRects[pot.id] = rect;
    }
    return findRectKeyAtPoint<string>(liveRects, { x: clientX, y: clientY }, 18);
  }, []);

  const applyToolToState = useCallback(
    (baseState: LittleGardenState, tool: GardenTool) => {
      const result = applyGardenTool(baseState, tool);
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

  const handleToolPress = useCallback(
    (tool: GardenTool) => {
      applyToolToState(gardenRef.current, tool);
    },
    [applyToolToState],
  );

  const handleToolDragStart = useCallback(() => {
    measurePotRects();
  }, [measurePotRects]);

  const handleToolDragMove = useCallback(
    (clientX: number, clientY: number) => {
      setHoveredPotId(resolveHoveredPot(clientX, clientY));
    },
    [resolveHoveredPot],
  );

  const handleToolDragDrop = useCallback(
    (tool: GardenTool, clientX: number, clientY: number) => {
      const targetPotId = resolveHoveredPot(clientX, clientY);
      setHoveredPotId(null);
      if (!targetPotId) return;
      const nextWithPot = selectPot(gardenRef.current, targetPotId);
      applyToolToState(nextWithPot, tool);
    },
    [applyToolToState, resolveHoveredPot],
  );

  const handleToolDragCancel = useCallback(() => {
    setHoveredPotId(null);
  }, []);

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
        <>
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
            label={t('games.littleGarden.newPots')}
            accessibilityHint={t('games.littleGarden.newWindowsillHint')}
            onPress={handleNewWindowsill}
            testID='little-garden-new'
          />
        </>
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
        hoveredPotId={hoveredPotId}
        visitor={garden.visitor}
        visitorPotId={garden.visitorPotId}
        showVisitor={showVisitor}
        activeEffect={activeEffect}
        reducedMotion={reducedMotion}
        livelyMotion={livelyMotion}
        onSelectPot={handleSelectPot}
        onPressVisitor={handlePressVisitor}
        onRegisterPotView={handleRegisterPotView}
        accessibilityLabel={t('games.littleGarden.boardAccessibility')}
      />

      {/* Chunky child-paced potting tools (tap OR drag straight onto any pot) */}
      <View
        style={styles.toolsRow}
        accessibilityLabel={t('games.littleGarden.toolsLabel')}
        testID='little-garden-tools'
      >
        {TOOLS.map((tool) => {
          const isSuggested = recommendedTool === tool.id;
          const accent = resolveToolAccent(tool.accent, colors);
          return (
            <DraggableGardenTool
              key={tool.id}
              toolId={tool.id}
              picture={tool.picture}
              label={t(`games.littleGarden.tools.${tool.id}` as TranslationKey)}
              hint={t(`games.littleGarden.toolHints.${tool.id}` as TranslationKey)}
              isSuggested={isSuggested}
              accentFill={accent.fill}
              accentInk={accent.ink}
              isDark={isDark}
              reducedMotion={reducedMotion}
              onPress={handleToolPress}
              onDragStart={handleToolDragStart}
              onDragMove={handleToolDragMove}
              onDragDrop={handleToolDragDrop}
              onDragCancel={handleToolDragCancel}
            />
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
  toolsRow: {
    width: '100%',
    maxWidth: 580,
    flexDirection: 'row',
    flexWrap: 'nowrap',
    justifyContent: 'center',
    alignItems: 'center',
    gap: Space.xs,
    zIndex: 20,
  },
  toolWrap: {
    flex: 1,
    minWidth: 0,
  },
  toolWrapDragging: {
    zIndex: 40,
  },
  toolChip: {
    width: '100%',
    minHeight: HitTarget.comfortable,
    paddingHorizontal: Space.sm,
    paddingVertical: Space.sm,
    borderRadius: Radius.full,
    borderWidth: 1.5,
    borderBottomWidth: Lip.width,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Space.xs,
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
