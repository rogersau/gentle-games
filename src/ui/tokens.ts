import { FontFamily } from './fonts';

// Pebble & Paper design tokens. DESIGN.md is the canonical reference for every value here.

// ─── Spacing Scale ───────────────────────────────────────────────
export const Space = {
  xxs: 2,
  xs: 4,
  sm: 8,
  md: 12,
  base: 16,
  lg: 20,
  xl: 24,
  '2xl': 32,
  '3xl': 40,
  '4xl': 48,
  '5xl': 64,
} as const;

// ─── Border Radii ────────────────────────────────────────────────
// Pebble & Paper corners: 16 controls / 24 cards / 28 play wells, pills for buttons.
export const Radius = {
  xs: 8,
  sm: 12,
  md: 16,
  lg: 20,
  xl: 24,
  '2xl': 28,
  playSurface: 28,
  control: 16,
  card: 24,
  tile: 26,
  well: 28,
  full: 9999,
} as const;

// ─── Typography ──────────────────────────────────────────────────
// Lexend, two weights only (400 / 600), sentence case, left-aligned.
// Body and controls 15–18, headings 20–28. Nothing smaller than 15.
export const FontSize = {
  xs: 15,
  sm: 15,
  helper: 15,
  base: 16,
  md: 17,
  body: 18,
  lg: 20,
  xl: 24,
  '2xl': 26,
  '3xl': 28,
} as const;

export const LineHeight = {
  xs: 22,
  sm: 22,
  helper: 22,
  base: 24,
  md: 24,
  body: 28,
  lg: 26,
  xl: 30,
  '2xl': 32,
  '3xl': 34,
} as const;

// Pre-built type styles
export const TypeStyle = {
  /** Display — "What shall we play?" 28 / 34 · 600 */
  display: {
    fontFamily: FontFamily.semiBold,
    fontSize: FontSize['3xl'],
    lineHeight: LineHeight['3xl'],
  },
  /** Screen / game title — 20 / 26 · 600 */
  title: { fontFamily: FontFamily.semiBold, fontSize: FontSize.lg, lineHeight: LineHeight.lg },
  /** In-game prompt — 17 / 24 · 600 */
  prompt: { fontFamily: FontFamily.semiBold, fontSize: FontSize.md, lineHeight: LineHeight.md },
  /** Helper — 15 / 22 · 400 */
  helper: {
    fontFamily: FontFamily.regular,
    fontSize: FontSize.helper,
    lineHeight: LineHeight.helper,
  },
  h1: {
    fontFamily: FontFamily.semiBold,
    fontSize: FontSize['3xl'],
    lineHeight: LineHeight['3xl'],
  },
  h2: {
    fontFamily: FontFamily.semiBold,
    fontSize: FontSize['2xl'],
    lineHeight: LineHeight['2xl'],
  },
  h3: {
    fontFamily: FontFamily.semiBold,
    fontSize: FontSize.xl,
    lineHeight: LineHeight.xl,
  },
  h4: {
    fontFamily: FontFamily.semiBold,
    fontSize: FontSize.lg,
    lineHeight: LineHeight.lg,
  },
  /** Body — 18 / 28 · 400 (reading text) */
  bodyLg: {
    fontFamily: FontFamily.regular,
    fontSize: FontSize.body,
    lineHeight: LineHeight.body,
  },
  body: {
    fontFamily: FontFamily.regular,
    fontSize: FontSize.base,
    lineHeight: LineHeight.base,
  },
  bodyMedium: {
    fontFamily: FontFamily.medium,
    fontSize: FontSize.base,
    lineHeight: LineHeight.base,
  },
  bodySm: {
    fontFamily: FontFamily.regular,
    fontSize: FontSize.sm,
    lineHeight: LineHeight.sm,
  },
  /** Label — 16 / 22 · 600 */
  label: {
    fontFamily: FontFamily.semiBold,
    fontSize: FontSize.base,
    lineHeight: 22,
  },
  caption: {
    fontFamily: FontFamily.regular,
    fontSize: FontSize.xs,
    lineHeight: LineHeight.xs,
  },
  /** Pill button — 17 / 24 · 600 */
  button: {
    fontFamily: FontFamily.semiBold,
    fontSize: FontSize.md,
    lineHeight: LineHeight.md,
  },
  buttonSm: {
    fontFamily: FontFamily.semiBold,
    fontSize: FontSize.base,
    lineHeight: LineHeight.base,
  },
} as const;

// ─── Elevation: flat tonal paper, never blurred shadows ──────────
// Depth comes from stacked paper tones (Paper → Sheet → Well) plus a solid 3px lip.
// `Shadow` is kept so existing styles still spread it, but every level is now flat:
// no black shadow colour, no blur, no Android elevation. Use `tonalLip()` for depth.
const FLAT = {
  shadowColor: 'transparent',
  shadowOffset: { width: 0, height: 0 },
  shadowOpacity: 0,
  shadowRadius: 0,
  elevation: 0,
} as const;

export const Shadow = {
  sm: FLAT,
  md: FLAT,
  lg: FLAT,
} as const;

/** Solid tonal lip sizes. A pressed surface sinks 2px into its 3px lip. */
export const Lip = {
  width: 3,
  pressedWidth: 1,
  pressSink: 2,
} as const;

/**
 * Solid 3px bottom lip in a tonal colour (usually `colors.lip`, or `colors.actionLip`
 * for the primary pill). When pressed the surface sinks 2px into the lip: the lip
 * shrinks to 1px and the face moves down 2px. `marginBottom` compensates so the
 * surrounding layout never jumps; pass your own base margin if the element has one.
 */
export const tonalLip = (lipColor: string, pressed = false, baseMarginBottom = 0) => ({
  borderBottomWidth: pressed ? Lip.pressedWidth : Lip.width,
  borderBottomColor: lipColor,
  marginBottom: baseMarginBottom + (pressed ? Lip.pressSink : 0),
  transform: [{ translateY: pressed ? Lip.pressSink : 0 }],
});

// ─── Breakpoints ─────────────────────────────────────────────────
export const Breakpoint = {
  compact: 0, // phones
  medium: 600, // small tablets, large phones in landscape
  expanded: 900, // tablets
} as const;

// ─── Touch Targets ───────────────────────────────────────────────
// 48 is the absolute floor; Pebble & Paper controls aim for 56 (pill buttons >= 52).
export const HitTarget = {
  min: 48,
  button: 52,
  comfortable: 56,
} as const;

// ─── Motion ──────────────────────────────────────────────────────
// One curve (ease-in-out, cubic-bezier(0.4, 0, 0.2, 1)) at 420ms. Crossfades only.
// No springs, overshoot, bounce or shake. Still = 0ms.
export const Motion = {
  duration: 420,
  still: 0,
  bezier: [0.4, 0, 0.2, 1] as const,
} as const;

// Readable ink for the action pill / soft accent fills in every palette (>= 4.5:1).
export const ON_ACCENT_TEXT = '#232A20';

// Moss-ink track with a warm matte off-white thumb (never pure white), >= 3:1.
export const SWITCH_ON_TRACK = '#4A6346';
export const SWITCH_ON_THUMB = '#F7F4EE';
