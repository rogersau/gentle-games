import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { RouteProp, useNavigation, useRoute } from '@react-navigation/native';
import type { StackNavigationProp } from '@react-navigation/stack';
import * as Application from 'expo-application';
import { useTranslation } from 'react-i18next';
import { CategoryMatchPackPicker } from '../components/CategoryMatchPackPicker';
import { useSettings } from '../context/SettingsContext';
import { GLITTER_PRESETS } from '../games/glitterSettings';
import { GAME_REGISTRY, GameId } from '../games/registry';
import { getGameSettings, stageToMaxQuantity } from '../games/settings';
import type { TranslationKey } from '../i18n/types';
import {
  ColorMode,
  DUSK_COLORS,
  Movement,
  OAT_COLORS,
  PebbleTint,
  SEAGLASS_COLORS,
  STONE_COLORS,
  ThemeColors,
  tintInkKey,
} from '../types';
import { SUPPORTED_LANGUAGES } from '../types/i18n';
import { APP_ROUTES, AppStackParamList, SettingsPage } from '../types/navigation';
import {
  AppButton,
  AppModal,
  AppScreen,
  GameArtwork,
  SegmentedControl,
  SettingToggle,
  VolumeControl,
} from '../ui/components';
import { ControlIcon, ControlIconName } from '../ui/components/ControlIcon';
import { HitTarget, Radius, Space, tonalLip, TypeStyle } from '../ui/tokens';
import { openExternalUrl } from '../utils/externalLinks';
import {
  BEDTIME_CALM_PRESET,
  DAYTIME_CALM_PRESET,
  isBedtimeCalmActive,
} from '../utils/bedtimeCalm';
import { useNumberPicnicSpeechAvailable } from '../utils/numberPicnicNarration';
import {
  applyPwaUpdate,
  checkForPwaUpdate,
  hasWaitingPwaUpdate,
  isPwaUpdateSupported,
} from '../utils/pwaUpdates';
import { useSystemReducedMotion, useThemeColors } from '../utils/theme';

const PACKAGE_VERSION: string = require('../../package.json').version;
const PAGE_TITLE_KEYS: Record<SettingsPage, TranslationKey> = {
  hub: 'settings.title',
  games: 'settings.games.title',
  game: 'settings.games.title',
  break: 'settings.parentTimer.title',
  language: 'settings.language.title',
  privacy: 'settings.privacy.title',
  appearance: 'settings.appearance.title',
};
const MOVEMENT_VALUES: readonly Movement[] = ['still', 'gentle', 'lively'];
const BREAK_DURATIONS = [0, 5, 10, 15, 20, 30] as const;
const GLITTER_TOGGLES: readonly (
  | readonly ['ripples' | 'shakeResponse' | 'backgroundMotion', TranslationKey]
  | readonly ['sound', TranslationKey, TranslationKey]
)[] = [
  ['ripples', 'settings.glitterFall.ripples'],
  ['shakeResponse', 'settings.glitterFall.shakeResponse'],
  ['backgroundMotion', 'settings.glitterFall.backgroundMotion'],
  ['sound', 'settings.glitterFall.sound', 'settings.glitterFall.soundDescription'],
];

type PwaUpdateState = 'idle' | 'checking' | 'up-to-date' | 'update-ready' | 'updating' | 'offline';
type PaletteSwatches = readonly [paper: string, sheet: string, accent: string];
type RowExtras = { desc?: TranslationKey; icon?: ControlIconName; tint?: PebbleTint };
type ChoiceOption<T> = { value: T; label: string };

const swatchesFor = (palette: ThemeColors): PaletteSwatches => [
  palette.background,
  palette.surface,
  palette.action ?? palette.primary,
];
const PALETTE_CHOICES: readonly { value: ColorMode; swatches: PaletteSwatches }[] = [
  { value: 'light', swatches: swatchesFor(OAT_COLORS) },
  { value: 'dark', swatches: swatchesFor(DUSK_COLORS) },
  { value: 'seaglass', swatches: swatchesFor(SEAGLASS_COLORS) },
  { value: 'stone', swatches: swatchesFor(STONE_COLORS) },
  // Match device: half Oat, half Dusk.
  { value: 'system', swatches: [OAT_COLORS.background, DUSK_COLORS.background, OAT_COLORS.action] },
];

export const SettingsScreen: React.FC = () => {
  const navigation = useNavigation<StackNavigationProp<AppStackParamList>>();
  const route = useRoute<RouteProp<AppStackParamList, 'Settings'>>();
  const { settings, updateSettings, persistenceError } = useSettings();
  const { colors } = useThemeColors();
  const systemReduced = useSystemReducedMotion();
  const { t } = useTranslation();
  const [websiteFallback, setWebsiteFallback] = useState(false);
  const pwaUpdatesSupported = isPwaUpdateSupported();
  const [pwaUpdateState, setPwaUpdateState] = useState<PwaUpdateState>('idle');

  useEffect(() => {
    if (!pwaUpdatesSupported) return;
    let active = true;
    void hasWaitingPwaUpdate().then((waiting) => {
      if (active && waiting) setPwaUpdateState('update-ready');
    });
    return () => {
      active = false;
    };
  }, [pwaUpdatesSupported]);

  const handleCheckForUpdates = async () => {
    if (pwaUpdateState === 'checking' || pwaUpdateState === 'updating') return;
    setPwaUpdateState('checking');
    const { status } = await checkForPwaUpdate();
    const settled = status === 'update-ready' || status === 'up-to-date' || status === 'offline';
    setPwaUpdateState(settled ? status : 'idle');
  };

  const handleApplyUpdate = async () => {
    if (pwaUpdateState === 'updating') return;
    setPwaUpdateState('updating');
    if (!(await applyPwaUpdate())) setPwaUpdateState('offline');
  };

  const page = route.params?.page ?? 'hub';
  const gameId = route.params?.gameId;
  const game = GAME_REGISTRY.find((item) => item.id === gameId);
  const open = (next: SettingsPage, id?: GameId) =>
    navigation.push(APP_ROUTES.Settings, { page: next, gameId: id });
  const games = GAME_REGISTRY.filter((i) => !i.isUnfinished || settings.enableUnfinishedGames);
  const title = page === 'game' && game ? t(game.nameKey) : t(PAGE_TITLE_KEYS[page]);
  const timerLabel = (count: number) =>
    count ? t('settings.parentTimer.duration', { count }) : t('settings.parentTimer.off');
  const updateValue =
    pwaUpdateState === 'checking'
      ? t('settings.updates.checkingShort')
      : pwaUpdateState === 'update-ready'
        ? t('settings.updates.readyShort')
        : undefined;
  const toggleRow = (
    labelKey: TranslationKey,
    value: boolean,
    onChange: (next: boolean) => void,
    opts?: RowExtras,
  ) => (
    <SettingToggle
      label={t(labelKey)}
      description={opts?.desc ? t(opts.desc) : undefined}
      artwork={art(opts)}
      value={value}
      onValueChange={onChange}
    />
  );
  const navRow = (
    target: SettingsPage,
    labelKey: TranslationKey,
    value?: string,
    opts?: RowExtras,
  ) => (
    <SettingsRow
      label={t(labelKey)}
      description={opts?.desc ? t(opts.desc) : undefined}
      artwork={art(opts)}
      value={value}
      onPress={() => open(target)}
    />
  );

  return (
    <AppScreen
      scroll
      contentContainerStyle={styles.content}
      testID={`settings-${page}`}
      header={
        <View style={styles.header}>
          {page !== 'hub' && (
            <AppButton
              label={t('common.backPlain')}
              icon='back'
              variant='ghost'
              size='sm'
              onPress={() => navigation.goBack()}
            />
          )}
          <Text
            accessibilityRole='header'
            style={[TypeStyle.title, styles.headerTitle, { color: colors.text }]}
          >
            {title}
          </Text>
          <AppButton label={t('common.done')} size='sm' onPress={() => navigation.popToTop()} />
        </View>
      }
    >
      {persistenceError && (
        <Text
          testID='settings-persistence-status'
          accessibilityRole='alert'
          accessibilityLiveRegion='polite'
          style={[
            TypeStyle.body,
            styles.error,
            {
              color: colors.clayInk ?? colors.peachInk,
              backgroundColor: colors.clay ?? colors.peach,
            },
          ]}
        >
          {t('settings.persistenceError')}
        </Text>
      )}
      {page === 'hub' && (
        <>
          <BedtimeCalmCard
            active={isBedtimeCalmActive(settings)}
            onActivate={() => void updateSettings(BEDTIME_CALM_PRESET)}
            onReturnToDaytime={() => void updateSettings(DAYTIME_CALM_PRESET)}
          />
          <Group title={t('settings.comfort')}>
            <View style={styles.groupItem}>
              {toggleRow(
                'settings.sound.label',
                settings.soundEnabled,
                (soundEnabled) => updateSettings({ soundEnabled }),
                { icon: 'sound', tint: 'sea' },
              )}
              {settings.soundEnabled && (
                <View style={styles.volumeWrap}>
                  <VolumeControl
                    value={settings.soundVolume}
                    onValueChange={(soundVolume) => updateSettings({ soundVolume })}
                  />
                </View>
              )}
            </View>
            <ChoiceSection
              label={t('settings.movement.title')}
              description={t(
                systemReduced ? 'settings.movement.device' : 'settings.movement.description',
              )}
              descriptionAbove
              options={MOVEMENT_VALUES.map((value) => ({
                value,
                label: t(`settings.movement.${value}`),
              }))}
              value={settings.movement}
              onValueChange={(movement) => updateSettings({ movement })}
            />
            {navRow(
              'appearance',
              'settings.appearance.title',
              t(`settings.appearance.${settings.colorMode}`),
              { icon: 'eye', tint: 'dusk' },
            )}
            {toggleRow(
              'settings.pressureFreeMode.label',
              settings.pressureFreeMode !== false,
              (pressureFreeMode) => updateSettings({ pressureFreeMode }),
              { desc: 'settings.pressureFreeMode.description', icon: 'check', tint: 'moss' },
            )}
            {toggleRow(
              'settings.showMochiInGames.label',
              settings.showMochiInGames,
              (showMochiInGames) => updateSettings({ showMochiInGames }),
              { icon: 'circle', tint: 'rose' },
            )}
            {toggleRow(
              'settings.grownUpsHoldGate.label',
              settings.grownUpsHoldGate !== false,
              (grownUpsHoldGate) => updateSettings({ grownUpsHoldGate }),
              { desc: 'settings.grownUpsHoldGate.description', icon: 'lock', tint: 'sea' },
            )}
          </Group>
          <Group title={t('settings.play')}>
            {toggleRow(
              'settings.autoAdvance.label',
              settings.autoAdvance !== false,
              (autoAdvance) => updateSettings({ autoAdvance }),
              { desc: 'settings.autoAdvance.description', icon: 'next', tint: 'moss' },
            )}
            {navRow(
              'break',
              'settings.parentTimer.title',
              timerLabel(settings.parentTimerMinutes),
              { icon: 'pause', tint: 'clay' },
            )}
            {navRow('games', 'settings.games.title', String(games.length), {
              desc: 'settings.games.description',
              icon: 'cards',
              tint: 'honey',
            })}
          </Group>
          <Group title={t('settings.app')}>
            {navRow(
              'language',
              'settings.language.title',
              t(`settings.language.${settings.language}`),
            )}
            {pwaUpdatesSupported && (
              <View style={styles.groupItem} testID='settings-pwa-updates'>
                <SettingsRow
                  label={t('settings.updates.title')}
                  description={t(`settings.updates.status.${pwaUpdateState}`)}
                  artwork={<RowIcon icon='repeat' tint='moss' />}
                  value={updateValue}
                  onPress={() => void handleCheckForUpdates()}
                  testID='settings-check-updates-button'
                />
                {pwaUpdateState === 'update-ready' && (
                  <View style={styles.updateActionWrap}>
                    <AppButton
                      icon='repeat'
                      label={t('settings.updates.installNow')}
                      size='sm'
                      onPress={() => void handleApplyUpdate()}
                      testID='settings-apply-update-button'
                    />
                  </View>
                )}
              </View>
            )}
            {navRow('privacy', 'settings.privacy.title')}
          </Group>
        </>
      )}
      {page === 'appearance' && (
        <Group>
          <Text style={[styles.description, { color: colors.textLight }]}>
            {t('settings.appearance.description')}
          </Text>
          <View style={styles.paletteList} accessibilityRole='radiogroup'>
            {PALETTE_CHOICES.map(({ value, swatches }) => (
              <PaletteSwatch
                key={value}
                label={t(`settings.appearance.${value}`)}
                description={t(`settings.appearance.${value}Description`)}
                swatches={swatches}
                checked={settings.colorMode === value}
                onPress={() => updateSettings({ colorMode: value })}
                testID={`settings-appearance-${value}`}
              />
            ))}
          </View>
        </Group>
      )}
      {page === 'break' && (
        <Group>
          <ChoiceSection
            description={t('settings.parentTimer.description')}
            descriptionAbove
            options={BREAK_DURATIONS.map((value) => ({ value, label: timerLabel(value) }))}
            value={settings.parentTimerMinutes}
            onValueChange={(parentTimerMinutes) => updateSettings({ parentTimerMinutes })}
            wrap
          />
        </Group>
      )}
      {page === 'language' && (
        <Group>
          <ChoiceSection
            description={t('settings.language.description')}
            descriptionAbove
            options={SUPPORTED_LANGUAGES.map((value) => ({
              value,
              label: t(`settings.language.${value}`),
            }))}
            value={settings.language}
            onValueChange={(language) => updateSettings({ language })}
            wrap
          />
        </Group>
      )}
      {page === 'privacy' && (
        <Group>
          {toggleRow(
            'settings.telemetry.label',
            settings.telemetryEnabled,
            (telemetryEnabled) => updateSettings({ telemetryEnabled }),
            { desc: 'settings.telemetry.description' },
          )}
          {toggleRow(
            'settings.unfinishedGames.label',
            settings.enableUnfinishedGames,
            (enableUnfinishedGames) => updateSettings({ enableUnfinishedGames }),
            { desc: 'settings.unfinishedGames.description' },
          )}
          <SettingsRow
            label={t('settings.privacy.websiteLink')}
            link
            onPress={() =>
              void openExternalUrl('https://gentlegames.org').then((result) => {
                if (result !== 'opened') setWebsiteFallback(true);
              })
            }
          />
          <Text style={[styles.description, { color: colors.textLight }]}>
            {t('settings.privacy.version', {
              version: Application.nativeApplicationVersion ?? PACKAGE_VERSION,
            })}
          </Text>
          <AppModal
            visible={websiteFallback}
            onClose={() => setWebsiteFallback(false)}
            title={t('settings.privacy.websiteFallback.title')}
          >
            <Text style={[styles.description, { color: colors.textLight }]}>
              {t('settings.privacy.websiteFallback.message')}
            </Text>
          </AppModal>
        </Group>
      )}
      {page === 'games' && (
        <Group>
          {games.map((item) => (
            <SettingsRow
              key={item.id}
              label={t(item.nameKey)}
              artwork={<GameArtwork gameId={item.id} size={36} />}
              value={t(
                settings.hiddenGames.includes(item.id)
                  ? 'settings.games.hidden'
                  : 'settings.games.shown',
              )}
              onPress={() => open('game', item.id)}
            />
          ))}
        </Group>
      )}
      {page === 'game' && game && (
        <>
          <View style={styles.hero}>
            <View style={styles.heroArt}>
              <GameArtwork gameId={game.id} size={64} />
            </View>
            <View style={styles.rowCopy}>
              <Text style={[TypeStyle.title, { color: colors.text }]}>{t(game.nameKey)}</Text>
              <Text style={[TypeStyle.body, { color: colors.textLight }]}>
                {t(game.descriptionKey)}
              </Text>
            </View>
          </View>
          <Group title={t('settings.games.onHome')}>
            {toggleRow(
              'settings.games.showOnHome',
              !settings.hiddenGames.includes(game.id),
              (show) =>
                updateSettings({
                  hiddenGames: show
                    ? settings.hiddenGames.filter((id) => id !== game.id)
                    : [...settings.hiddenGames, game.id],
                }),
            )}
          </Group>
          <GameOptions gameId={game.id} />
        </>
      )}
    </AppScreen>
  );
};

function ChoiceSection<T extends string | number>({
  label,
  description,
  descriptionAbove,
  options,
  value,
  onValueChange,
  wrap,
}: {
  label?: string;
  description?: string;
  descriptionAbove?: boolean;
  options: readonly ChoiceOption<T>[];
  value: T;
  onValueChange: (value: T) => void;
  wrap?: boolean;
}) {
  const { colors } = useThemeColors();
  const desc = description ? (
    <Text style={[styles.description, { color: colors.textLight }]}>{description}</Text>
  ) : null;
  return (
    <View style={styles.groupSegment}>
      {label && <Text style={[TypeStyle.label, { color: colors.text }]}>{label}</Text>}
      {descriptionAbove && desc}
      <SegmentedControl
        options={[...options]}
        value={value}
        onValueChange={onValueChange}
        wrap={wrap}
      />
      {!descriptionAbove && desc}
    </View>
  );
}

const RowIcon: React.FC<{ icon: ControlIconName; tint: PebbleTint }> = ({ icon, tint }) => {
  const { colors } = useThemeColors();
  return (
    <View
      style={[styles.rowIcon, { backgroundColor: colors[tint] }]}
      accessibilityElementsHidden
      importantForAccessibility='no-hide-descendants'
      aria-hidden
    >
      <ControlIcon name={icon} size={18} color={colors[tintInkKey(tint)]} />
    </View>
  );
};

const art = (opts?: RowExtras) =>
  opts?.icon && opts.tint ? <RowIcon icon={opts.icon} tint={opts.tint} /> : undefined;

const BedtimeCalmCard: React.FC<{
  active: boolean;
  onActivate: () => void;
  onReturnToDaytime: () => void;
}> = ({ active, onActivate, onReturnToDaytime }) => {
  const { colors } = useThemeColors();
  const { t } = useTranslation();
  const iconFill = active ? colors.moss : colors.dusk;
  const iconInk = active ? colors.mossInk : colors.duskInk;

  return (
    <View
      testID='settings-bedtime-calm'
      style={[
        styles.bedtimeCard,
        {
          backgroundColor: colors.surface,
          borderColor: active ? colors.mossInk : (colors.line ?? colors.border),
        },
        tonalLip(colors.lip ?? colors.border),
      ]}
    >
      <View style={styles.bedtimeTop}>
        <View
          style={[styles.bedtimeIcon, { backgroundColor: iconFill }]}
          accessibilityElementsHidden
          importantForAccessibility='no-hide-descendants'
          aria-hidden
        >
          <ControlIcon name='moon' size={22} color={iconInk} />
        </View>
        <View style={styles.rowCopy}>
          <View style={styles.bedtimeTitleRow}>
            <Text style={[TypeStyle.label, { color: colors.text }]}>
              {t('settings.bedtimeCalm.title')}
            </Text>
            {active ? (
              <View
                style={[
                  styles.bedtimeBadge,
                  { backgroundColor: colors.moss, borderColor: colors.mossInk },
                ]}
              >
                <Text
                  style={[TypeStyle.helper, styles.bedtimeBadgeText, { color: colors.mossInk }]}
                >
                  {t('settings.bedtimeCalm.activeBadge')}
                </Text>
              </View>
            ) : null}
          </View>
          <Text style={[TypeStyle.helper, { color: colors.textLight }]}>
            {t(
              active
                ? 'settings.bedtimeCalm.activeDescription'
                : 'settings.bedtimeCalm.description',
            )}
          </Text>
        </View>
      </View>
      <View style={styles.bedtimeAction}>
        {active ? (
          <AppButton
            size='sm'
            variant='secondary'
            icon='sun'
            label={t('settings.bedtimeCalm.returnToDaytime')}
            accessibilityHint={t('settings.bedtimeCalm.returnToDaytimeHint')}
            onPress={onReturnToDaytime}
            testID='settings-bedtime-calm-daytime'
          />
        ) : (
          <AppButton
            size='sm'
            variant='primary'
            icon='moon'
            label={t('settings.bedtimeCalm.activate')}
            accessibilityHint={t('settings.bedtimeCalm.activateHint')}
            onPress={onActivate}
            testID='settings-bedtime-calm-button'
          />
        )}
      </View>
    </View>
  );
};

// Tactile paper card per palette; reserved border width keeps selection from shifting layout.
const PaletteSwatch: React.FC<{
  label: string;
  description: string;
  swatches: PaletteSwatches;
  checked: boolean;
  testID?: string;
  onPress: () => void;
}> = ({ label, description, swatches, checked, testID, onPress }) => {
  const { colors } = useThemeColors();
  return (
    <Pressable
      testID={testID}
      accessibilityRole='radio'
      accessibilityLabel={label}
      accessibilityHint={description}
      accessibilityState={{ checked }}
      aria-checked={checked}
      onPress={onPress}
      style={({ pressed }) => [
        styles.palette,
        {
          backgroundColor: colors.surface,
          borderColor: checked ? colors.textLight : (colors.line ?? colors.border),
        },
        tonalLip(colors.lip ?? colors.border, pressed),
      ]}
    >
      <View
        style={styles.paletteDots}
        accessibilityElementsHidden
        importantForAccessibility='no-hide-descendants'
        aria-hidden
      >
        {swatches.map((swatch, index) => (
          <View
            key={index}
            style={[
              styles.paletteDot,
              index > 0 && styles.paletteDotOverlap,
              { backgroundColor: swatch, borderColor: colors.outline ?? colors.border },
            ]}
          />
        ))}
      </View>
      <View style={styles.rowCopy}>
        <Text style={[TypeStyle.label, { color: colors.text }]}>{label}</Text>
        <Text style={[TypeStyle.helper, { color: colors.textLight }]}>{description}</Text>
      </View>
      <View style={styles.paletteCheck} aria-hidden>
        {checked && (
          <ControlIcon
            name='check'
            size={18}
            color={colors.mossInk ?? colors.sageInk ?? colors.text}
          />
        )}
      </View>
    </Pressable>
  );
};

const Group: React.FC<{ title?: string; children: React.ReactNode }> = ({ title, children }) => {
  const { colors } = useThemeColors();
  const items = React.Children.toArray(children).filter(Boolean);
  return (
    <View style={styles.group}>
      {title && (
        <Text accessibilityRole='header' style={[styles.groupTitle, { color: colors.textLight }]}>
          {title}
        </Text>
      )}
      <View
        style={[
          styles.groupBody,
          { backgroundColor: colors.surface, borderColor: colors.line ?? colors.border },
          tonalLip(colors.lip ?? colors.border),
        ]}
      >
        {items.map((child, i) => (
          <View key={i} style={i > 0 ? [styles.divider, { borderTopColor: colors.line }] : null}>
            {child}
          </View>
        ))}
      </View>
    </View>
  );
};

const SettingsRow: React.FC<{
  label: string;
  description?: string;
  value?: string;
  artwork?: React.ReactNode;
  link?: boolean;
  testID?: string;
  onPress: () => void;
}> = ({ label, description, value, artwork, link, testID, onPress }) => {
  const { colors } = useThemeColors();
  return (
    <Pressable
      testID={testID}
      accessibilityRole={link ? 'link' : 'button'}
      accessibilityLabel={label}
      accessibilityHint={description ?? value}
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        { backgroundColor: pressed ? colors.sunken : 'transparent' },
      ]}
    >
      {artwork}
      <View style={styles.rowCopy}>
        <Text style={[TypeStyle.label, { color: colors.text }]}>{label}</Text>
        {description && (
          <Text style={[TypeStyle.helper, { color: colors.textLight }]}>{description}</Text>
        )}
      </View>
      {value && <Text style={[styles.rowValue, { color: colors.textLight }]}>{value}</Text>}
      <View style={!link && styles.chevron}>
        <ControlIcon name={link ? 'next' : 'back'} size={16} color={colors.textLight} />
      </View>
    </Pressable>
  );
};

const GameOptions: React.FC<{ gameId: GameId }> = ({ gameId }) => {
  const { t } = useTranslation();
  const { colors } = useThemeColors();
  const { settings, updateGameSettings } = useSettings();
  const picnicSpeechAvailable = useNumberPicnicSpeechAvailable(
    settings.language,
    gameId === 'number-picnic',
  );
  const scoped = <T extends string | number>(
    prefix: string,
    entries: readonly (readonly [T, string])[],
  ): ChoiceOption<T>[] =>
    entries.map(([value, key]) => ({ value, label: t(`${prefix}.${key}` as TranslationKey) }));
  const seg = <T extends string | number>(
    titleKey: TranslationKey,
    options: readonly ChoiceOption<T>[],
    value: T,
    onChange: (value: T) => void,
    extra?: { descKey?: TranslationKey; wrap?: boolean },
  ) => (
    <ChoiceSection
      label={t(titleKey)}
      description={extra?.descKey ? t(extra.descKey) : undefined}
      options={options}
      value={value}
      onValueChange={onChange}
      wrap={extra?.wrap}
    />
  );
  const tog = (
    labelKey: TranslationKey,
    value: boolean,
    onChange: (v: boolean) => void,
    desc?: TranslationKey,
  ) => (
    <SettingToggle
      key={labelKey}
      label={t(labelKey)}
      description={desc ? t(desc) : undefined}
      value={value}
      onValueChange={onChange}
    />
  );

  switch (gameId) {
    case 'memory-snap': {
      const s = getGameSettings(settings, gameId);
      const set = (patch: Partial<typeof s>) => updateGameSettings(gameId, patch);
      return (
        <>
          <Group title={t('settings.challenge')}>
            {seg(
              'settings.memorySnap.pairs.title',
              scoped('settings.memorySnap.pairs', [
                [2, 'two'],
                [3, 'three'],
                [4, 'four'],
                [6, 'six'],
                [10, 'ten'],
                [15, 'fifteen'],
              ] as const),
              s.pairCount,
              (pairCount) => set({ pairCount }),
              { descKey: 'settings.memorySnap.pairs.description', wrap: true },
            )}
            {seg(
              'settings.memorySnap.preview.title',
              scoped('settings.memorySnap.preview', [
                ['none', 'none'],
                ['until-ready', 'untilReady'],
                ['4-seconds', 'fourSeconds'],
                ['8-seconds', 'eightSeconds'],
              ] as const),
              s.previewMode,
              (previewMode) => set({ previewMode }),
              { descKey: 'settings.memorySnap.preview.description', wrap: true },
            )}
            {seg(
              'settings.memorySnap.mismatch.title',
              scoped('settings.memorySnap.mismatch', [
                [1000, 'oneSecond'],
                [2000, 'twoSeconds'],
                [3000, 'threeSeconds'],
              ] as const),
              s.mismatchDuration,
              (mismatchDuration) => set({ mismatchDuration }),
              { descKey: 'settings.memorySnap.mismatch.description' },
            )}
          </Group>
          <Group title={t('settings.help')}>
            {tog(
              'settings.memorySnap.hint.label',
              s.hintEnabled,
              (hintEnabled) => set({ hintEnabled }),
              'settings.memorySnap.hint.description',
            )}
          </Group>
        </>
      );
    }
    case 'category-match': {
      const s = getGameSettings(settings, gameId);
      const set = (patch: Partial<typeof s>) => updateGameSettings(gameId, patch);
      return (
        <Group title={t('settings.challenge')}>
          <View style={styles.groupSegment}>
            <Text style={[TypeStyle.label, { color: colors.text }]}>
              {t('settings.categoryMatch.pack.title')}
            </Text>
            <CategoryMatchPackPicker />
          </View>
          {seg(
            'settings.categoryMatch.categories.title',
            scoped('settings.categoryMatch.categories', [
              [2, 'two'],
              [3, 'three'],
            ] as const),
            s.categoryCount,
            (categoryCount) => set({ categoryCount }),
            { descKey: 'settings.categoryMatch.categories.description' },
          )}
          {tog('settings.categoryMatch.showPreview', s.showPreview, (showPreview) =>
            set({ showPreview }),
          )}
        </Group>
      );
    }
    case 'number-picnic': {
      const s = getGameSettings(settings, gameId);
      const set = (patch: Partial<typeof s>) => updateGameSettings(gameId, patch);
      const speechDesc = picnicSpeechAvailable
        ? 'settings.numberPicnic.spokenCounting.description'
        : 'settings.numberPicnic.spokenCounting.unavailable';
      return (
        <Group title={t('settings.challenge')}>
          {seg(
            'settings.numberPicnic.stage.title',
            scoped('settings.numberPicnic.stage', [
              ['1-3', 'oneToThree'],
              ['1-5', 'oneToFive'],
              ['6-10', 'sixToTen'],
            ] as const),
            s.stage,
            (stage) =>
              set({
                stage,
                maxQuantity: stageToMaxQuantity(stage),
                mode: stage !== '6-10' && s.mode === 'add-one-more' ? 'make-amount' : s.mode,
              }),
            { descKey: 'settings.numberPicnic.stage.description', wrap: true },
          )}
          {seg(
            'settings.numberPicnic.mode.title',
            scoped('settings.numberPicnic.modes', [
              ['make-amount', 'makeAmount'],
              ['find-amount', 'findAmount'],
              ['match-numeral', 'matchNumeral'],
              ['more-fewer', 'moreFewer'],
              ['add-one-more', 'addOneMore'],
            ] as const).filter((o) => o.value !== 'add-one-more' || s.stage === '6-10'),
            s.mode,
            (mode) => set({ mode }),
            { descKey: 'settings.numberPicnic.mode.description', wrap: true },
          )}
          {tog(
            'settings.numberPicnic.spokenCounting.label',
            s.spokenCounting,
            (spokenCounting) => set({ spokenCounting }),
            speechDesc,
          )}
        </Group>
      );
    }
    case 'keepy-uppy':
      return (
        <Group title={t('settings.challenge')}>
          {tog(
            'settings.keepyUppyEasyMode.label',
            getGameSettings(settings, gameId).liftMode === 'gentle',
            (v) => updateGameSettings(gameId, { liftMode: v ? 'gentle' : 'precise' }),
            'settings.keepyUppyEasyMode.description',
          )}
        </Group>
      );
    case 'bubble-pop': {
      const s = getGameSettings(settings, gameId);
      const set = (patch: Partial<typeof s>) => updateGameSettings(gameId, patch);
      return (
        <Group title={t('settings.challenge')}>
          {tog(
            'settings.bubblePop.moving.label',
            s.motion === 'moving',
            (v) => set({ motion: v ? 'moving' : 'still' }),
            'settings.bubblePop.moving.description',
          )}
          {tog(
            'settings.bubblePop.fullField.label',
            s.density === 'full',
            (v) => set({ density: v ? 'full' : 'sparse' }),
            'settings.bubblePop.fullField.description',
          )}
        </Group>
      );
    }
    case 'glitter-fall': {
      const s = getGameSettings(settings, gameId);
      const set = (patch: Partial<typeof s>) => updateGameSettings(gameId, patch);
      return (
        <Group title={t('settings.challenge')}>
          {seg(
            'settings.glitterFall.density.title',
            scoped('settings.glitterFall.density', [
              ['very-sparse', 'verySparse'],
              ['sparse', 'sparse'],
              ['medium', 'medium'],
              ['dense', 'dense'],
            ] as const),
            s.particleDensity,
            (particleDensity) => set({ particleDensity }),
            { wrap: true },
          )}
          {seg(
            'settings.glitterFall.speed.title',
            scoped('settings.glitterFall.speed', [
              ['very-slow', 'verySlow'],
              ['slow', 'slow'],
              ['normal', 'normal'],
            ] as const),
            s.fallSpeed,
            (fallSpeed) => set({ fallSpeed }),
          )}
          {seg(
            'settings.glitterFall.colors.title',
            scoped('settings.glitterFall.colors', [
              [1, 'one'],
              [3, 'three'],
              [6, 'six'],
            ] as const),
            s.colorCount,
            (colorCount) => set({ colorCount }),
          )}
          {GLITTER_TOGGLES.map(([key, label, desc]) =>
            tog(label, s[key], (next) => set({ [key]: next }), desc),
          )}
          <AppButton
            label={t('settings.glitterFall.resetPreset')}
            variant='ghost'
            size='sm'
            onPress={() => set(GLITTER_PRESETS[s.preset])}
          />
        </Group>
      );
    }
    case 'pattern-train':
      return (
        <Group title={t('settings.challenge')}>
          {seg(
            'games.patternTrain.chooseDifficulty',
            scoped('games.patternTrain.difficulty', [
              ['starter', 'easy.label'],
              ['growing', 'medium.label'],
              ['challenge', 'hard.label'],
            ] as const),
            getGameSettings(settings, gameId).level,
            (level) => updateGameSettings(gameId, { level }),
            { wrap: true },
          )}
        </Group>
      );
    case 'breathing-garden': {
      const s = getGameSettings(settings, gameId);
      const set = (patch: Partial<typeof s>) => updateGameSettings(gameId, patch);
      return (
        <Group title={t('settings.help')}>
          {seg(
            'games.breathingGarden.session.title',
            ([3, 5, 10, 'open-ended'] as const).map((value) => ({
              value,
              label:
                value === 'open-ended'
                  ? t('games.breathingGarden.session.openEnded')
                  : t('games.breathingGarden.session.breaths', { count: value }),
            })),
            s.sessionLength,
            (sessionLength) => set({ sessionLength }),
            { wrap: true },
          )}
          {tog('games.breathingGarden.visualLabel', s.visualCue, (visualCue) => set({ visualCue }))}
        </Group>
      );
    }
    case 'zen-sand': {
      const s = getGameSettings(settings, gameId);
      const set = (patch: Partial<typeof s>) => updateGameSettings(gameId, patch);
      return (
        <Group title={t('settings.challenge')}>
          {seg(
            'settings.zenSand.rakeSize.title',
            scoped('games.zenSand.rakeSize', [
              ['single', 'single'],
              ['medium', 'medium'],
              ['wide', 'wide'],
            ] as const),
            s.rakeSize,
            (rakeSize) => set({ rakeSize }),
            { descKey: 'settings.zenSand.rakeSize.description' },
          )}
        </Group>
      );
    }
    case 'soft-chimes': {
      const s = getGameSettings(settings, gameId);
      const set = (patch: Partial<typeof s>) => updateGameSettings(gameId, patch);
      return (
        <Group title={t('settings.challenge')}>
          {seg(
            'settings.softChimes.voice.title',
            scoped('games.softChimes.voices', [
              ['bamboo', 'bamboo'],
              ['bell', 'bell'],
              ['harp', 'harp'],
            ] as const),
            s.voice,
            (voice) => set({ voice }),
            { descKey: 'settings.softChimes.voice.description' },
          )}
          {seg(
            'settings.softChimes.scale.title',
            scoped('games.softChimes.scales', [
              ['morning', 'morning'],
              ['evening', 'evening'],
              ['meadow', 'meadow'],
            ] as const),
            s.scale,
            (scale) => set({ scale }),
            { descKey: 'settings.softChimes.scale.description', wrap: true },
          )}
        </Group>
      );
    }
    case 'shape-tray': {
      const s = getGameSettings(settings, gameId);
      const set = (patch: Partial<typeof s>) => updateGameSettings(gameId, patch);
      return (
        <Group title={t('settings.challenge')}>
          {seg(
            'settings.shapeTray.level.title',
            scoped('games.shapeTray.levels', [
              ['simple', 'simple'],
              ['storybook', 'storybook'],
            ] as const),
            s.level,
            (level) => set({ level }),
            { descKey: 'settings.shapeTray.level.description' },
          )}
        </Group>
      );
    }
    case 'garden-stream': {
      const s = getGameSettings(settings, gameId);
      const set = (patch: Partial<typeof s>) => updateGameSettings(gameId, patch);
      return (
        <Group title={t('settings.challenge')}>
          {seg(
            'settings.gardenStream.gridSize.title',
            scoped('games.gardenStream.gridSizes', [
              ['small', 'small'],
              ['medium', 'medium'],
            ] as const),
            s.gridSize,
            (gridSize) => set({ gridSize }),
            { descKey: 'settings.gardenStream.gridSize.description' },
          )}
        </Group>
      );
    }
    case 'quiet-shadows': {
      const s = getGameSettings(settings, gameId);
      const set = (patch: Partial<typeof s>) => updateGameSettings(gameId, patch);
      return (
        <Group title={t('settings.challenge')}>
          {seg(
            'settings.quietShadows.shelfSize.title',
            scoped('settings.quietShadows.shelfSize', [
              [3, 'three'],
              [4, 'four'],
            ] as const),
            s.shelfSize,
            (shelfSize) => set({ shelfSize }),
            { descKey: 'settings.quietShadows.shelfSize.description' },
          )}
        </Group>
      );
    }
    case 'star-dots': {
      const s = getGameSettings(settings, gameId);
      const set = (patch: Partial<typeof s>) => updateGameSettings(gameId, patch);
      return (
        <Group title={t('settings.challenge')}>
          {seg(
            'settings.starDots.labelMode.title',
            scoped('games.starDots.modes', [
              ['numbers', 'numbers'],
              ['dots', 'dots'],
            ] as const),
            s.labelMode,
            (labelMode) => set({ labelMode }),
            { descKey: 'settings.starDots.labelMode.description' },
          )}
        </Group>
      );
    }
    case 'little-to-big': {
      const s = getGameSettings(settings, gameId);
      const set = (patch: Partial<typeof s>) => updateGameSettings(gameId, patch);
      return (
        <Group title={t('settings.challenge')}>
          {seg(
            'settings.littleToBig.itemCount.title',
            scoped('games.littleToBig.counts', [
              [3, '3'],
              [4, '4'],
              [5, '5'],
            ] as const),
            s.itemCount,
            (itemCount) => set({ itemCount }),
            { descKey: 'settings.littleToBig.itemCount.description' },
          )}
          {seg(
            'settings.littleToBig.order.title',
            scoped('games.littleToBig.orders', [
              ['smallest-first', 'smallest-first'],
              ['biggest-first', 'biggest-first'],
            ] as const),
            s.order,
            (order) => set({ order }),
            { descKey: 'settings.littleToBig.order.description', wrap: true },
          )}
        </Group>
      );
    }
    default:
      return null;
  }
};

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Space.sm,
    paddingHorizontal: Space.base,
    paddingVertical: Space.sm,
  },
  headerTitle: { flex: 1 },
  content: {
    width: '100%',
    maxWidth: 680,
    alignSelf: 'center',
    paddingHorizontal: Space.base,
    paddingTop: Space.xs,
    paddingBottom: Space.xl,
    gap: Space.base,
  },
  group: { gap: Space.xs + 2 },
  groupTitle: { ...TypeStyle.label, marginLeft: Space.xs },
  groupBody: {
    borderWidth: 1,
    borderRadius: Radius.card,
    paddingHorizontal: Space.md,
    overflow: 'hidden',
  },
  divider: { borderTopWidth: 1 },
  groupItem: { paddingBottom: Space.xs },
  volumeWrap: { paddingBottom: Space.sm },
  updateActionWrap: { paddingBottom: Space.sm, alignItems: 'flex-start' },
  groupSegment: { paddingVertical: Space.md, gap: Space.xs },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Space.md,
    minHeight: HitTarget.comfortable,
    paddingVertical: Space.sm,
  },
  rowIcon: {
    width: 36,
    height: 36,
    borderRadius: Radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  rowCopy: { flex: 1, gap: 2 },
  rowValue: { ...TypeStyle.helper, fontFamily: TypeStyle.label.fontFamily },
  chevron: { transform: [{ rotate: '180deg' }] },
  hero: { flexDirection: 'row', alignItems: 'center', gap: Space.md, paddingHorizontal: Space.xs },
  heroArt: { flexShrink: 0 },
  paletteList: { gap: Space.md, paddingTop: Space.xs, paddingBottom: Space.md },
  palette: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Space.md,
    minHeight: HitTarget.comfortable + Space.base,
    paddingHorizontal: Space.md,
    paddingVertical: Space.md,
    borderRadius: Radius.card,
    borderWidth: 2.5,
  },
  paletteDots: { flexDirection: 'row', alignItems: 'center', flexShrink: 0 },
  paletteDot: { width: 28, height: 28, borderRadius: Radius.full, borderWidth: 1 },
  paletteDotOverlap: { marginLeft: -Space.sm },
  paletteCheck: { width: 24, alignItems: 'center', flexShrink: 0 },
  description: { ...TypeStyle.helper, marginBottom: Space.xs },
  error: { borderRadius: Radius.control, padding: Space.md },
  bedtimeCard: {
    borderWidth: 1.5,
    borderRadius: Radius.card,
    padding: Space.base,
    gap: Space.md,
  },
  bedtimeTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Space.md,
  },
  bedtimeIcon: {
    width: 44,
    height: 44,
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  bedtimeTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Space.sm,
  },
  bedtimeBadge: {
    borderWidth: 1,
    borderRadius: Radius.full,
    paddingHorizontal: Space.sm,
    paddingVertical: 1,
  },
  bedtimeBadgeText: {
    fontFamily: TypeStyle.label.fontFamily,
  },
  bedtimeAction: {
    alignItems: 'flex-start',
  },
});
