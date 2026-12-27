import React, { useEffect, useRef } from 'react';
import { Animated, Platform, Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import Svg, { Circle, Ellipse, G, Line, Path, Rect } from 'react-native-svg';
import type { TranslationKey } from '../i18n/types';
import { tintInkKey } from '../types';
import { CALM_EASING } from '../ui/animations';
import { GamePicture } from '../ui/components/GamePicture';
import { HitTarget, Lip, Motion, Radius, Space, tonalLip } from '../ui/tokens';
import {
  getPlantPictureName,
  getStageIndex,
  type GardenEffectKind,
  type GardenPot,
  type GardenVisitor,
  type PlantStage,
} from '../utils/littleGardenLogic';
import { useThemeColors } from '../utils/theme';

export interface GardenEffect {
  readonly potId: string;
  readonly kind: GardenEffectKind;
  readonly nonce: number;
}

interface LittleGardenBoardProps {
  pots: readonly GardenPot[];
  selectedPotId: string;
  hoveredPotId?: string | null;
  visitor: GardenVisitor | null;
  visitorPotId: string | null;
  showVisitor: boolean;
  activeEffect: GardenEffect | null;
  reducedMotion: boolean;
  livelyMotion: boolean;
  onSelectPot: (potId: string) => void;
  onPressVisitor: () => void;
  onRegisterPotView?: (potId: string, node: View | null) => void;
  accessibilityLabel: string;
}

const supportsNativeDriver = Platform.OS !== 'web';
const STAGE_PIP_COUNT = 4;

const getPictureSize = (stage: PlantStage): number => {
  switch (stage) {
    case 'sprout':
      return 44;
    case 'budding':
      return 56;
    case 'bloomed':
      return 74;
    case 'empty':
    case 'seeded':
      return 0;
  }
};

const CareEffectArt: React.FC<{
  kind: GardenEffectKind;
  nonce: number;
  reducedMotion: boolean;
}> = ({ kind, nonce, reducedMotion }) => {
  const { colors } = useThemeColors();
  const progress = useRef(new Animated.Value(reducedMotion ? 1 : 0)).current;

  useEffect(() => {
    if (reducedMotion) {
      progress.stopAnimation();
      progress.setValue(1);
      return;
    }

    progress.stopAnimation();
    progress.setValue(0);
    const anim = Animated.timing(progress, {
      toValue: 1,
      duration: Motion.duration,
      easing: CALM_EASING,
      useNativeDriver: supportsNativeDriver,
    });
    anim.start();

    return () => {
      anim.stop();
    };
  }, [kind, nonce, progress, reducedMotion]);

  const opacity = reducedMotion
    ? 1
    : progress.interpolate({
        inputRange: [0, 0.35, 1],
        outputRange: [0, 1, 0.92],
      });

  const translateY = reducedMotion
    ? 0
    : progress.interpolate({
        inputRange: [0, 1],
        outputRange: kind === 'water' ? [-8, 2] : [5, -2],
      });

  return (
    <Animated.View
      pointerEvents='none'
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility='no-hide-descendants'
      testID={`little-garden-effect-${kind}`}
      style={[styles.effectOverlay, { opacity, transform: [{ translateY }] }]}
    >
      <Svg width={72} height={36} viewBox='0 0 72 36'>
        {kind === 'water' ? (
          <G>
            <Path
              d='M18 8 C18 8 13 15 13 19 a5 5 0 0 0 10 0 C23 15 18 8 18 8 Z'
              fill={colors.sea}
              stroke={colors.seaInk}
              strokeWidth='1.6'
            />
            <Path
              d='M36 4 C36 4 30.5 12 30.5 16.5 a5.5 5.5 0 0 0 11 0 C41.5 12 36 4 36 4 Z'
              fill={colors.sea}
              stroke={colors.seaInk}
              strokeWidth='1.6'
            />
            <Path
              d='M54 9 C54 9 49 16 49 20 a5 5 0 0 0 10 0 C59 16 54 9 54 9 Z'
              fill={colors.sea}
              stroke={colors.seaInk}
              strokeWidth='1.6'
            />
          </G>
        ) : null}
        {kind === 'sun' ? (
          <G>
            <Circle
              cx='36'
              cy='14'
              r='7'
              fill={colors.honey}
              stroke={colors.honeyInk}
              strokeWidth='1.6'
            />
            <Line
              x1='14'
              y1='14'
              x2='24'
              y2='14'
              stroke={colors.honeyInk}
              strokeWidth='2'
              strokeLinecap='round'
            />
            <Line
              x1='48'
              y1='14'
              x2='58'
              y2='14'
              stroke={colors.honeyInk}
              strokeWidth='2'
              strokeLinecap='round'
            />
            <Line
              x1='21'
              y1='24'
              x2='28'
              y2='19'
              stroke={colors.honeyInk}
              strokeWidth='2'
              strokeLinecap='round'
            />
            <Line
              x1='51'
              y1='24'
              x2='44'
              y2='19'
              stroke={colors.honeyInk}
              strokeWidth='2'
              strokeLinecap='round'
            />
            <Line
              x1='36'
              y1='25'
              x2='36'
              y2='32'
              stroke={colors.honeyInk}
              strokeWidth='2'
              strokeLinecap='round'
            />
          </G>
        ) : null}
        {kind === 'soil' ? (
          <G>
            <Ellipse
              cx='24'
              cy='20'
              rx='5'
              ry='3.5'
              fill={colors.clay}
              stroke={colors.clayInk}
              strokeWidth='1.4'
            />
            <Ellipse
              cx='36'
              cy='14'
              rx='5.5'
              ry='3.8'
              fill={colors.honey}
              stroke={colors.honeyInk}
              strokeWidth='1.4'
            />
            <Ellipse
              cx='48'
              cy='21'
              rx='4.8'
              ry='3.4'
              fill={colors.clay}
              stroke={colors.clayInk}
              strokeWidth='1.4'
            />
          </G>
        ) : null}
        {kind === 'bloom' ? (
          <G>
            <Circle
              cx='20'
              cy='18'
              r='4.5'
              fill={colors.moss}
              stroke={colors.mossInk}
              strokeWidth='1.5'
            />
            <Circle
              cx='36'
              cy='11'
              r='5.5'
              fill={colors.honey}
              stroke={colors.honeyInk}
              strokeWidth='1.5'
            />
            <Circle
              cx='52'
              cy='18'
              r='4.5'
              fill={colors.moss}
              stroke={colors.mossInk}
              strokeWidth='1.5'
            />
          </G>
        ) : null}
      </Svg>
    </Animated.View>
  );
};

const VisitorBadge: React.FC<{
  visitor: GardenVisitor;
  potNumber: number;
  reducedMotion: boolean;
  livelyMotion: boolean;
  onPress: () => void;
}> = ({ visitor, potNumber, reducedMotion, livelyMotion, onPress }) => {
  const { colors, isDark } = useThemeColors();
  const { t } = useTranslation();
  const drift = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (reducedMotion || !livelyMotion) {
      drift.stopAnimation();
      drift.setValue(0);
      return;
    }

    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(drift, {
          toValue: -2,
          duration: 2400,
          easing: CALM_EASING,
          useNativeDriver: supportsNativeDriver,
        }),
        Animated.timing(drift, {
          toValue: 0,
          duration: 2400,
          easing: CALM_EASING,
          useNativeDriver: supportsNativeDriver,
        }),
      ]),
    );
    loop.start();

    return () => {
      loop.stop();
      drift.stopAnimation();
    };
  }, [drift, livelyMotion, reducedMotion]);

  const visitorName = t(`games.littleGarden.visitors.${visitor}` as TranslationKey);

  return (
    <Animated.View
      style={[
        styles.visitorWrap,
        livelyMotion && !reducedMotion ? { transform: [{ translateY: drift }] } : null,
      ]}
    >
      <Pressable
        onPress={onPress}
        accessibilityRole='button'
        accessibilityLabel={t('games.littleGarden.visitorLabel', {
          visitor: visitorName,
          number: potNumber,
        })}
        accessibilityHint={t('games.littleGarden.visitorHint')}
        testID='little-garden-visitor'
        style={({ pressed }) => [
          styles.visitorButton,
          { backgroundColor: colors.surface, borderColor: colors.line },
          tonalLip(colors.lip, pressed),
        ]}
      >
        <View style={isDark ? styles.duskArt : undefined}>
          <GamePicture name={visitor} size={30} />
        </View>
      </Pressable>
    </Animated.View>
  );
};

const MattePotSvg: React.FC<{ pot: GardenPot }> = ({ pot }) => {
  const { colors, isDark } = useThemeColors();
  const potFill = colors[pot.tint];
  const potInk = colors[tintInkKey(pot.tint)];
  const hasSoil = pot.stage !== 'empty';
  const showSeeds = pot.stage === 'seeded';

  return (
    <Svg width={88} height={68} viewBox='0 0 88 68' aria-hidden accessible={false}>
      {/* Flat 2.5px tonal base ledge (no blurred shadow) */}
      <Path d='M22 61 H66 L64 65 H24 Z' fill={colors.lip} />

      {/* Soil mound or recessed empty pot mouth behind the rim */}
      {hasSoil ? (
        <G>
          <Ellipse cx='44' cy='16' rx='29' ry='9' fill={colors.outline} fillOpacity={0.92} />
          <Ellipse cx='44' cy='14' rx='22' ry='5.5' fill={colors.mochi} fillOpacity={0.34} />
          {showSeeds ? (
            <G>
              <Ellipse
                cx='34'
                cy='13'
                rx='3.6'
                ry='2.3'
                fill={colors.honey}
                stroke={colors.honeyInk}
                strokeWidth='1.1'
              />
              <Ellipse
                cx='44'
                cy='11'
                rx='3.8'
                ry='2.4'
                fill={colors.honey}
                stroke={colors.honeyInk}
                strokeWidth='1.1'
              />
              <Ellipse
                cx='54'
                cy='13.5'
                rx='3.5'
                ry='2.2'
                fill={colors.honey}
                stroke={colors.honeyInk}
                strokeWidth='1.1'
              />
            </G>
          ) : null}
        </G>
      ) : (
        <Ellipse
          cx='44'
          cy='17'
          rx='29'
          ry='6.5'
          fill={colors.sunken}
          stroke={colors.outline}
          strokeWidth='1.4'
        />
      )}

      {/* Tapered matte terracotta / ceramic pot body */}
      <Path
        d='M16 25 H72 L65 59 Q64.2 63 60 63 H28 Q23.8 63 23 59 Z'
        fill={potFill}
        stroke={potInk}
        strokeWidth='1.6'
        strokeLinejoin='round'
      />

      {/* Quiet pottery ridge & tactile matte dots */}
      <Line
        x1='21'
        y1='40'
        x2='67'
        y2='40'
        stroke={potInk}
        strokeOpacity={0.28}
        strokeWidth='1.4'
        strokeLinecap='round'
      />
      <Circle cx='34' cy='49' r='2' fill={potInk} fillOpacity={0.34} />
      <Circle cx='44' cy='49' r='2' fill={potInk} fillOpacity={0.34} />
      <Circle cx='54' cy='49' r='2' fill={potInk} fillOpacity={0.34} />

      {/* Rounded matte collar rim */}
      <Rect
        x='10'
        y='15'
        width='68'
        height='12'
        rx='6'
        fill={potFill}
        stroke={potInk}
        strokeWidth='1.6'
      />
      {/* Subtle flat paper light strip along top of rim */}
      <Rect
        x='15'
        y='17.5'
        width='58'
        height='3.5'
        rx='1.75'
        fill={colors.surface}
        fillOpacity={isDark ? 0.14 : 0.3}
      />
    </Svg>
  );
};

const PotSlot: React.FC<{
  pot: GardenPot;
  isSelected: boolean;
  isHovered: boolean;
  visitor: GardenVisitor | null;
  activeEffect: GardenEffect | null;
  reducedMotion: boolean;
  livelyMotion: boolean;
  onSelect: () => void;
  onPressVisitor: () => void;
  onRegisterView?: (node: View | null) => void;
}> = ({
  pot,
  isSelected,
  isHovered,
  visitor,
  activeEffect,
  reducedMotion,
  livelyMotion,
  onSelect,
  onPressVisitor,
  onRegisterView,
}) => {
  const { colors, isDark } = useThemeColors();
  const { t } = useTranslation();

  const potNumber = pot.index + 1;
  const potInk = colors[tintInkKey(pot.tint)];
  const stageIndex = getStageIndex(pot.stage);
  const pictureName = getPlantPictureName(pot.stage, pot.variety);
  const pictureSize = getPictureSize(pot.stage);

  const colorLabel = t(`games.littleGarden.potColors.${pot.tint}` as TranslationKey);
  const stageLabel = t(`games.littleGarden.stages.${pot.stage}` as TranslationKey);
  const varietyLabel = t(`games.littleGarden.varieties.${pot.variety}` as TranslationKey);
  const accessibilityLabel =
    pot.stage === 'empty'
      ? t('games.littleGarden.potLabel', {
          number: potNumber,
          color: colorLabel,
          stage: stageLabel,
        })
      : t('games.littleGarden.potPlantedLabel', {
          number: potNumber,
          color: colorLabel,
          variety: varietyLabel,
          stage: stageLabel,
        });

  return (
    <View style={styles.potColumn} collapsable={false} ref={onRegisterView}>
      {visitor ? (
        <VisitorBadge
          visitor={visitor}
          potNumber={potNumber}
          reducedMotion={reducedMotion}
          livelyMotion={livelyMotion}
          onPress={onPressVisitor}
        />
      ) : null}

      {activeEffect ? (
        <CareEffectArt
          kind={activeEffect.kind}
          nonce={activeEffect.nonce}
          reducedMotion={reducedMotion}
        />
      ) : null}

      <Pressable
        onPress={onSelect}
        accessibilityRole='button'
        accessibilityState={{ selected: isSelected }}
        accessibilityLabel={accessibilityLabel}
        accessibilityHint={t(
          isSelected ? 'games.littleGarden.potSelectedHint' : 'games.littleGarden.potSelectHint',
        )}
        testID={`little-garden-pot-${pot.id}`}
        style={({ pressed }) => [
          styles.potPressable,
          {
            borderColor: isHovered ? colors.seaInk : isSelected ? colors.focus : 'transparent',
            backgroundColor: isHovered ? colors.sea : isSelected ? colors.surface : 'transparent',
            opacity: pressed ? 0.92 : 1,
          },
        ]}
      >
        <View
          style={styles.plantCanopy}
          testID={`little-garden-plant-${pot.id}-${pot.stage}`}
          accessible={false}
          accessibilityElementsHidden
          importantForAccessibility='no-hide-descendants'
        >
          {pot.stage === 'budding' || pot.stage === 'bloomed' ? (
            <Svg width={44} height={28} viewBox='0 0 44 28' style={styles.stemSvg}>
              <Path
                d={pot.stage === 'bloomed' ? 'M22 28 V6' : 'M22 28 V12'}
                stroke={colors.mossInk}
                strokeWidth='3'
                strokeLinecap='round'
              />
              <Path
                d='M22 21 Q12 18 10 12 Q16 12 22 18'
                fill={colors.moss}
                stroke={colors.mossInk}
                strokeWidth='1.5'
              />
              <Path
                d='M22 20 Q32 17 34 11 Q28 11 22 17'
                fill={colors.moss}
                stroke={colors.mossInk}
                strokeWidth='1.5'
              />
            </Svg>
          ) : null}

          {pictureName ? (
            <View
              style={[
                styles.plantPictureWrap,
                pot.stage === 'bloomed' && styles.plantPictureBloomed,
                isDark && styles.duskArt,
              ]}
            >
              <GamePicture name={pictureName} size={pictureSize} />
            </View>
          ) : null}
        </View>

        <MattePotSvg pot={pot} />

        {/* Shape-based growth stage pips so every stage reads clearly in Stone mode too */}
        <View
          style={styles.stagePips}
          accessible={false}
          accessibilityElementsHidden
          importantForAccessibility='no-hide-descendants'
        >
          {Array.from({ length: STAGE_PIP_COUNT }, (_, pipIdx) => {
            const filled = pipIdx < stageIndex;
            return (
              <View
                key={pipIdx}
                style={[
                  styles.stagePip,
                  {
                    backgroundColor: filled ? potInk : 'transparent',
                    borderColor: filled ? potInk : colors.outline,
                  },
                ]}
              />
            );
          })}
        </View>
      </Pressable>
    </View>
  );
};

export const LittleGardenBoard: React.FC<LittleGardenBoardProps> = ({
  pots,
  selectedPotId,
  hoveredPotId = null,
  visitor,
  visitorPotId,
  showVisitor,
  activeEffect,
  reducedMotion,
  livelyMotion,
  onSelectPot,
  onPressVisitor,
  onRegisterPotView,
  accessibilityLabel,
}) => {
  const { colors, isDark } = useThemeColors();
  const isWarmGlow = activeEffect?.kind === 'sun' || activeEffect?.kind === 'bloom';

  return (
    <View
      style={[styles.windowFrame, { backgroundColor: colors.background, borderColor: colors.line }]}
      accessibilityLabel={accessibilityLabel}
      testID='little-garden-board'
    >
      {/* Quiet sunlit windowpane backdrop */}
      <View
        style={StyleSheet.absoluteFill}
        pointerEvents='none'
        accessible={false}
        accessibilityElementsHidden
        importantForAccessibility='no-hide-descendants'
      >
        <View
          style={[styles.skyPane, { backgroundColor: colors.sea, opacity: isDark ? 0.34 : 0.46 }]}
        />
        <View
          style={[
            styles.sunBand,
            {
              backgroundColor: colors.honey,
              opacity: isWarmGlow ? (isDark ? 0.28 : 0.46) : isDark ? 0.14 : 0.24,
            },
          ]}
        />
        {/* Subtle wooden window mullions */}
        <View
          style={[
            styles.mullionVertical,
            styles.mullionLeft,
            { backgroundColor: colors.surface, borderColor: colors.line },
          ]}
        />
        <View
          style={[
            styles.mullionVertical,
            styles.mullionRight,
            { backgroundColor: colors.surface, borderColor: colors.line },
          ]}
        />
        <View
          style={[
            styles.mullionHorizontal,
            { backgroundColor: colors.surface, borderColor: colors.line },
          ]}
        />
      </View>

      {/* Three matte botanical pots resting above the wooden sill */}
      <View style={styles.potsRow}>
        {pots.map((pot) => (
          <PotSlot
            key={pot.id}
            pot={pot}
            isSelected={pot.id === selectedPotId}
            isHovered={pot.id === hoveredPotId}
            visitor={showVisitor && visitorPotId === pot.id ? visitor : null}
            activeEffect={activeEffect?.potId === pot.id ? activeEffect : null}
            reducedMotion={reducedMotion}
            livelyMotion={livelyMotion}
            onSelect={() => onSelectPot(pot.id)}
            onPressVisitor={onPressVisitor}
            onRegisterView={
              onRegisterPotView ? (node) => onRegisterPotView(pot.id, node) : undefined
            }
          />
        ))}
      </View>

      {/* Warm matte wooden windowsill ledge */}
      <View
        style={styles.sill}
        accessible={false}
        accessibilityElementsHidden
        importantForAccessibility='no-hide-descendants'
      >
        <View
          style={[
            styles.sillTop,
            { backgroundColor: colors.mochiHighlight, borderTopColor: colors.line },
          ]}
        />
        <View
          style={[
            styles.sillFront,
            { backgroundColor: colors.mochi, borderBottomColor: colors.lip },
          ]}
        >
          <View style={[styles.sillGrain, { backgroundColor: colors.outline }]} />
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  windowFrame: {
    width: '100%',
    maxWidth: 580,
    borderRadius: Radius.card,
    borderWidth: 1.5,
    overflow: 'hidden',
  },
  skyPane: {
    ...StyleSheet.absoluteFillObject,
  },
  sunBand: {
    position: 'absolute',
    top: -18,
    right: -24,
    width: 220,
    height: 180,
    borderRadius: Radius.full,
  },
  mullionVertical: {
    position: 'absolute',
    top: 0,
    bottom: 28,
    width: 8,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    opacity: 0.72,
  },
  mullionLeft: {
    left: '33%',
  },
  mullionRight: {
    left: '66%',
  },
  mullionHorizontal: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 78,
    height: 8,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    opacity: 0.72,
  },
  potsRow: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-around',
    paddingHorizontal: Space.sm,
    paddingTop: Space['2xl'],
    paddingBottom: Space.xs,
    gap: Space.xs,
  },
  potColumn: {
    flex: 1,
    minWidth: 92,
    maxWidth: 172,
    alignItems: 'center',
    position: 'relative',
  },
  visitorWrap: {
    position: 'absolute',
    top: -12,
    right: 2,
    zIndex: 4,
  },
  visitorButton: {
    minWidth: HitTarget.min,
    minHeight: HitTarget.min,
    borderRadius: Radius.full,
    borderWidth: 1.5,
    borderBottomWidth: Lip.width,
    alignItems: 'center',
    justifyContent: 'center',
  },
  effectOverlay: {
    position: 'absolute',
    top: 6,
    alignSelf: 'center',
    zIndex: 3,
  },
  potPressable: {
    width: '100%',
    alignItems: 'center',
    justifyContent: 'flex-end',
    borderRadius: Radius.lg,
    borderWidth: 2.5,
    paddingTop: Space.sm,
    paddingBottom: Space.xs,
    paddingHorizontal: Space.xs,
  },
  plantCanopy: {
    height: 98,
    width: '100%',
    alignItems: 'center',
    justifyContent: 'flex-end',
    marginBottom: -18,
    position: 'relative',
    zIndex: 2,
  },
  stemSvg: {
    position: 'absolute',
    bottom: 2,
  },
  plantPictureWrap: {
    marginBottom: 0,
  },
  plantPictureBloomed: {
    marginBottom: 6,
  },
  duskArt: {
    opacity: 0.9,
  },
  stagePips: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    marginTop: 2,
  },
  stagePip: {
    width: 7,
    height: 7,
    borderRadius: Radius.full,
    borderWidth: 1.4,
  },
  sill: {
    width: '100%',
  },
  sillTop: {
    height: 8,
    borderTopWidth: 1.5,
  },
  sillFront: {
    height: 20,
    borderBottomWidth: Lip.width,
    justifyContent: 'center',
    paddingHorizontal: Space.lg,
  },
  sillGrain: {
    height: 1.5,
    borderRadius: Radius.full,
    opacity: 0.22,
  },
});
