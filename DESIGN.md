# Gentle Games design guide — Pebble & Paper

> Canonical visual reference for Gentle Games. If code and this guide disagree, fix the code
> (or update this guide in the same change). Tokens live in
> [`src/types/index.ts`](src/types/index.ts) (palettes), [`src/ui/tokens.ts`](src/ui/tokens.ts)
> (radii, type, lip, motion, hit targets), [`src/ui/fonts.ts`](src/ui/fonts.ts) and
> [`src/ui/animations.ts`](src/ui/animations.ts). Contrast is enforced by
> [`src/ui/contrast.test.ts`](src/ui/contrast.test.ts).

## 1. Philosophy

**Pebble & Paper** treats every screen like a quiet table of stacked paper and smooth river
stones, painted in soft matte gouache. Nothing glows, floats, flashes or hurries. It exists for
children with sensory sensitivities (particularly autistic children), so every decision follows
the core principles in [`AGENTS.md`](AGENTS.md): accessibility first, minimal visual noise,
soft palettes, optional sound, predictable motion and no time pressure.

### Sensory rules (non-negotiable)

| Rule | What it means in practice |
|---|---|
| **Matte and warm** | Paper tones only. **Never pure `#FFFFFF` or pure `#000000`** — not for surfaces, text, thumbs, overlays or illustrations. |
| **No drop shadows** | Depth comes from flat tonal steps and a solid 3px lip. No blur, no black `shadowColor`, no Android `elevation`. |
| **No harsh errors** | Nothing ever turns red. A mismatch gently dims; a wrong answer is simply "Try again". |
| **No bounce or shake** | One ease-in-out curve, crossfades only. No springs, overshoot, wobble or shake. |
| **Generous targets** | 48px absolute floor; pill buttons at least **52px** high, everyday controls **56px+**. |
| **Predictable layout** | Back sits top-left on every screen. Positions never jump. Selected states never move content. |
| **Calm words** | Sentence case, simple positive language, every string through `t()` (i18n-ready, en-AU and en-US kept identical in structure). |
| **Offline-first** | Fonts and artwork are bundled; nothing visual depends on the network. |

## 2. Four sensory palettes

A grown-up chooses a palette in **Settings → Appearance**. Every palette has exactly the same
token set, so components never branch on palette — they only read `colors.*` from
`useThemeColors()`.

| Palette | `ColorMode` value | Mood | Exported constant |
|---|---|---|---|
| **Oat** | `'light'` | Warm daylight. The default. | `OAT_COLORS` (alias `PASTEL_COLORS`) |
| **Dusk** | `'dark'` | Evening light that stays dim. | `DUSK_COLORS` (alias `DARK_PASTEL_COLORS`) |
| **Sea Glass** | `'seaglass'` | Cool, quiet and airy. | `SEAGLASS_COLORS` |
| **Stone** | `'stone'` | Low colour, for colour-sensitive play. | `STONE_COLORS` |
| Match device | `'system'` | Oat by day, Dusk by night. | — |

> `'light'` and `'dark'` keep their legacy names so existing saved settings load unchanged.
> `toColorMode` also accepts `'oat'` → `'light'` and `'dusk'` → `'dark'`; anything else falls
> back to `'system'`. `useThemeColors()` returns `{ colors, resolvedMode, isDark, colorMode }`
> where `isDark` is true only for Dusk.

### Surfaces and ink

| Role | Token | Oat | Dusk | Sea Glass | Stone |
|---|---|---|---|---|---|
| Paper (screen) | `background` | `#EFEAE1` | `#1F2328` | `#E3EBE9` | `#E9E7E3` |
| Sheet (card) | `surface` | `#F8F5EF` | `#2A2F35` | `#F0F5F3` | `#F4F3F0` |
| Well (sunken play area) | `sunken` | `#E5DFD3` | `#181B1F` | `#D5E0DD` | `#DEDBD5` |
| Lip (3px tonal ledge) | `lip` | `#D6CDBD` | `#14171A` | `#C0CFCA` | `#CBC7BF` |
| Line (hairline divider) | `line` | `#DAD2C4` | `#3A4048` | `#C8D6D2` | `#D1CDC6` |
| Outline (control boundary) | `outline` | `#827A6D` | `#8A857D` | `#6C7D7A` | `#7A7874` |
| Text | `text` | `#3A3F3B` | `#E4DFD6` | `#30403F` | `#3A3A39` |
| Text light (helper) | `textLight` | `#5C615B` | `#A8A39A` | `#506160` | `#5D5C59` |
| Action pill | `action` | `#B9C7AC` | `#93A684` | `#AFCBC4` | `#CFCCC4` |
| Action ink | `actionInk` | `#2E3A2B` | `#1B2418` | `#203A36` | `#2E2E2D` |
| Action lip | `actionLip` | `#9DAD8F` | `#6E8061` | `#90B0A8` | `#B3AFA6` |
| Focus ring | `focus` | `#6E80A8` | `#9FB0D8` | `#5F76A5` | `#6B707E` |
| Mochi | `mochi` | `#D9BFAE` | `#8C7B70` | `#BFD0D6` | `#CDC8C1` |
| Mochi highlight | `mochiHighlight` | `#EAD8CB` | `#A39184` | `#D7E3E7` | `#DFDBD5` |

### Botanical tints and paired inks

Each tint is a **fill**; its paired **ink** is the only colour used for text, strokes or glyphs
on that fill. Ratios shown are ink-on-fill contrast.

| Tint | Fill token | Ink token | Oat | Dusk | Sea Glass | Stone |
|---|---|---|---|---|---|---|
| **Moss** — success, matched, breathing | `moss` | `mossInk` | `#DCE3D3` / `#4A6346` (5.0:1) | `#323E2F` / `#C1D3B6` (7.1:1) | `#D6E4D6` / `#3F6447` (5.1:1) | `#DEE0D9` / `#4D5449` (5.9:1) |
| **Sea** — memory, bubbles | `sea` | `seaInk` | `#D5E2E0` / `#3D615D` (5.1:1) | `#2C3D3C` / `#B3D2CD` (7.1:1) | `#CFE3E1` / `#335F5B` (5.4:1) | `#DBDFDE` / `#4A5553` (5.8:1) |
| **Dusk** — card backs, glitter, dominoes | `dusk` | `duskInk` | `#DDDFEA` / `#4D5679` (5.4:1) | `#333950` / `#C3CAE6` (7.0:1) | `#D7DDEB` / `#475680` (5.3:1) | `#DCDDE2` / `#4E505B` (5.9:1) |
| **Clay** — drawing, trains | `clay` | `clayInk` | `#EDD9CC` / `#85513A` (4.8:1) | `#47362D` / `#E6C2AD` (6.9:1) | `#E8DBD3` / `#7A5242` (5.0:1) | `#E3DDD9` / `#5D544F` (5.5:1) |
| **Honey** — sorting, picnic | `honey` | `honeyInk` | `#EFE2C3` / `#785D24` (4.8:1) | `#47402F` / `#E4D2A2` (6.9:1) | `#E9E3CB` / `#6C5D2C` (5.0:1) | `#E4E0D5` / `#5B5546` (5.6:1) |
| **Rose** — colouring, balloon | `rose` | `roseInk` | `#ECD9D8` / `#844B4F` (5.0:1) | `#463439` / `#E5BEC1` (6.9:1) | `#E7DADD` / `#7B4C57` (5.1:1) | `#E3DCDB` / `#5D5151` (5.6:1) |

Use `PebbleTint` / `PEBBLE_TINTS` and `tintInkKey(tint)` from `src/types` to resolve a tint
generically: `colors[tint]` (fill) and `colors[tintInkKey(tint)]` (ink). Each game in
[`src/games/registry.ts`](src/games/registry.ts) declares its `tint`, which matches the flat
background of its gouache icon:

| Tint | Games |
|---|---|
| Moss | Breathing Garden, Zen Sand & Pebbles, Little Garden |
| Sea | Memory Snap, Bubble Pop, Soft Chimes, Garden Stream |
| Dusk | Glitter Fall, Domino Trail, Star Dots |
| Clay | Drawing Pad, Pattern Train, Wooden Shape Tray, Little to Big |
| Honey | Category Match, Number Picnic, Quiet Shadows |
| Rose | Colouring In, Keepy Uppy, Paper World |

### Legacy token mapping

Older components still read the pre-redesign names. They are kept as aliases, so they adopt
the new look without code changes:

| Legacy key | Pebble & Paper meaning |
|---|---|
| `background` / `surface` / `surfaceElevated` | Paper / Sheet / Sheet |
| `surfaceGame` / `sunken` | Well |
| `border` / `borderSubtle` | Line / slightly lighter line |
| `sky` / `skyInk` | Sea / sea ink |
| `lavender` / `lavenderInk` | Dusk tint / dusk ink |
| `sage` / `sageInk` | Moss / moss ink |
| `peach` / `peachInk` | Clay / clay ink |
| `butter` | Honey |
| `primary` | Action pill (moss-sage) |
| `secondary` / `danger` | Clay (danger is **never** red) |
| `accent` / `cardBack` | Dusk tint |
| `success` | Mid moss; `matched` = moss tint |
| `cardFront` | Sheet |

New code should prefer the Pebble & Paper names (`action`, `moss`, `mossInk`, `lip`, …).

### Contrast guarantees (WCAG 2.2 AA)

* **Text ≥ 4.5:1** on every surface and every tint, in every palette.
* **Controls ≥ 3:1** — outlines, switch track vs thumb, focus ring and selected borders.

| Pair | Minimum | Oat | Dusk | Sea Glass | Stone |
|---|---|---|---|---|---|
| `text` on `background` | 4.5:1 | 8.97 | 11.90 | 8.97 | 9.22 |
| `text` on `surface` | 4.5:1 | 9.88 | 10.17 | 9.87 | 10.26 |
| `text` on `sunken` | 4.5:1 | 8.10 | 13.02 | 8.05 | 8.24 |
| `textLight` on `background` | 4.5:1 | 5.29 | 6.30 | 5.38 | 5.41 |
| `textLight` on `surface` | 4.5:1 | 5.82 | 5.38 | 5.92 | 6.03 |
| `textLight` on `sunken` | 4.5:1 | 4.77 | 6.89 | 4.82 | 4.84 |
| `actionInk` on `action` | 4.5:1 | 6.73 | 6.12 | 7.07 | 8.47 |
| `outline` on `background` | 3:1 | 3.54 | 4.31 | 3.57 | 3.57 |
| `outline` on `surface` | 3:1 | 3.90 | 3.68 | 3.93 | 3.97 |
| `outline` on `sunken` | 3:1 | 3.19 | 4.72 | 3.20 | 3.19 |
| `mossInk` on `matched` | 3:1 | 5.05 | 7.11 | 5.10 | 5.88 |
| `focus` on `background` | 3:1 | 3.30 | 7.28 | 3.75 | 4.01 |
| `ON_ACCENT_TEXT` (`#232A20`) on `primary` | 4.5:1 | 8.31 | 5.64 | 8.54 | 9.19 |

Switch: `SWITCH_ON_THUMB` `#F7F4EE` (warm matte off-white) on `SWITCH_ON_TRACK` `#4A6346`
(moss ink) = 6.05:1.

> [!IMPORTANT]
> Adding or changing a colour? Add the pair to `src/ui/contrast.test.ts`. The test fails if any
> palette drops below the minimum or introduces pure white or black.

## 3. Typography — Lexend

Lexend was designed to reduce visual stress while reading, and its numerals and letters are easy
to tell apart (1 / l / 7). Loaded from `@expo-google-fonts/lexend`.

* **Two weights only:** `Lexend_400Regular` (reading text) and `Lexend_600SemiBold` (titles,
  labels, buttons). `FontFamily` keeps five keys for compatibility —
  `regular`/`medium` → 400, `semiBold`/`bold`/`extraBold` → 600.
* **Sentence case**, **left-aligned** (centre only for short celebratory lines and single-word
  buttons). No all-caps, no letter-spaced eyebrows in the child-facing UI.
* **Calm scale:** 15–18px for body and controls, 20–28px for headings. Nothing below 15px.
* Never disable font scaling; layouts must reflow at large accessibility sizes.

| Style (`TypeStyle`) | Size / line | Weight | Example |
|---|---|---|---|
| `display`, `h1` | 28 / 34 | 600 | What shall we play? |
| `h2` | 26 / 32 | 600 | Grown-ups |
| `h3` | 24 / 30 | 600 | Section heading |
| `title`, `h4` | 20 / 26 | 600 | Breathing Garden |
| `bodyLg` | 18 / 28 | 400 | Follow a calm breathing rhythm. |
| `prompt`, `button` | 17 / 24 | 600 | Play again |
| `label` | 16 / 22 | 600 | Pressure-free mode |
| `body`, `bodyMedium`, `buttonSm` | 16 / 24 | 400 (600 for buttonSm) | Settings row copy |
| `helper`, `caption`, `bodySm` | 15 / 22 | 400 | Hide counters and scores |

## 4. Surfaces and elevation

Depth comes from **flat tonal paper layers**, like stacked card on a table:

```
Paper  (colors.background)  ─ the screen
  └─ Sheet  (colors.surface) ─ cards, tiles, rows, buttons  + 3px solid lip (colors.lip)
       └─ Well (colors.sunken / surfaceGame) ─ the sunken play area inside a game
```

* **Lip, not shadow.** Raised sheets get `borderBottomWidth: 3` in `colors.lip` (the primary pill
  uses `colors.actionLip`). Use `tonalLip(lipColor, pressed?, baseMarginBottom?)` from
  `src/ui/tokens.ts`.
* **Press = sink.** On press the face sinks **2px** into its lip (lip 3px → 1px, face
  `translateY(2)`); `tonalLip` adds a 2px bottom margin so neighbours never move. If the element
  already animates `transform`, merge the transforms.
* **No shadows.** `Shadow.sm/md/lg` still exist so old styles compile, but they are flat
  (transparent, zero blur, zero elevation). Do not add new shadow styles.
* **Wells** are flat `colors.sunken`, radius 28, no lip (they are pressed *into* the paper).
* **Hairlines** use `colors.line` at 1.5px. Interactive boundaries that must be perceivable use
  `colors.outline` (≥ 3:1).

### Shape

| Use | Radius token | Value |
|---|---|---|
| Controls, inputs, segmented options | `Radius.control` / `Radius.md` | 16 |
| Cards, settings groups | `Radius.card` / `Radius.xl` | 24 |
| Home game tiles | `Radius.tile` | 26 |
| Play wells | `Radius.well` / `Radius.playSurface` | 28 |
| Buttons, chips, Back | `Radius.full` | pill / circle |
| Game icons | organic pebble mask | slightly uneven, unique per game |

### Spacing and targets

8pt grid (`Space`), 16px screen margins, 12px tile gaps. `HitTarget.min` = 48 (floor),
`HitTarget.button` = 52 (pill height), `HitTarget.comfortable` = 56 (default for controls,
tiles and Back).

### Components (summary for Phases 2 & 3)

* **One button shape:** a pill. Primary = `action` fill, `actionInk` label, `actionLip` lip.
  Secondary = sheet fill, 1.5px `line` ring, `lip` lip. Quiet = text only in `textLight`,
  underlined.
* **Back** always top-left: 56px sheet circle with lip.
* **Segmented controls:** a `well` track; the selected option is a **raised sheet** with lip and
  `text` ink — not a brighter colour. Unselected options are flat with `textLight`.
* **Switches:** off = `outline` track, on = `SWITCH_ON_TRACK`, thumb `SWITCH_ON_THUMB`.
* **Focus:** 3px `colors.focus` ring, 3px offset.
* **Overlays:** `colors.overlay` (tinted ink, never pure black).

## 5. Motion

| Rule | Value |
|---|---|
| The only curve | ease-in-out `cubic-bezier(0.4, 0, 0.2, 1)` (`CALM_EASING`) |
| Standard duration | **420ms** (`Motion.duration`, `CALM_DURATION`) |
| Screen changes | crossfade only — no sliding, zooming or flipping in Gentle mode |
| Forbidden | springs, overshoot, bounce, shake, wobble, flashing, parallax |
| Still (`movement: 'still'` or OS reduce-motion) | **0ms** — state changes are instant and conveyed by **words and fill**, e.g. the breathing ring shows "Breathe in" with a filled arc rather than growing |
| Gentle | functional transitions only (crossfades, press sink) |
| Lively | adds decorative ambient motion (e.g. Mochi drifts 2px over 6s) |

Hook names in `src/ui/animations.ts` are unchanged for compatibility. `useGentleBounce` is now
a soft 1 → 1.03 → 1 breath on the calm curve (no overshoot); `useScalePress` is a subtle
1 → 0.98 companion to the lip sink.

## 6. Feedback and states

| State | Treatment |
|---|---|
| Success / matched / done | **Moss**: `moss` fill with a 2px `mossInk` ring, or a `mossInk` tick. Same pair everywhere. |
| Neutral / mismatch / try again | Gently **dim** (opacity ≈ 0.55) and return. Never red, never shake, no buzzer. |
| Selected (segmented, palette picker) | Raised **sheet** with lip; for cards, a 2.5px `textLight` ring. |
| Disabled | `textLight` ink on flat `sunken`, no lip. Still ≥ 4.5:1 for any text. |
| Progress (hold gates, breathing) | Filling arc in `mossInk` on a `line` track, plus words. |
| Saving | Quiet "Saving…" / "Saved" text in `textLight` — no toasts that pop over play. |
| Errors (system) | Calm sheet card, clay tint at most, plain words and one clear next step. |

## 7. Illustration language — Soft Matte Gouache (Nano Banana)

All game icons, Mochi and future in-game illustrations share one hand-painted look, generated
with **Nano Banana** and stored in [`src/assets/game-icons/`](src/assets/game-icons/) (see its
[`README.md`](src/assets/game-icons/README.md) for the per-asset inventory).

### Style

* **Medium:** Scandinavian children's picture-book, **dry-brush matte gouache** with subtle
  paper and pigment texture.
* **Form:** organic, rounded, chunky shapes; soft tonal shading; flat calm lighting.
* **Never:** black outlines, 3D/plastic gloss, specular highlights, cast or drop shadows,
  text, sparkles/glow, neon, pure white or pure black. **No faces** — except Mochi.
* **Palette:** botanical Pebble & Paper pigments — oat, moss, sea, dusk slate, clay, honey,
  dusty rose — plus soft cocoa for small details.
* **Composition:** one **single centred subject** occupying ~**62%** of a 1:1 square, on a
  **flat, uniform** background in the game's tint (so it crops cleanly).
* **Presentation:** displayed inside an **organic pebble mask** (slightly uneven rounded shape,
  unique per game) on Home tiles and settings rows. 512×512 PNG source.

### Mochi

Mochi is a smooth, sleepy **oat-taupe river stone** with a closed-eye smile in soft cocoa,
painted in the same gouache style on a **transparent** background (`mochi.png`). Mochi never
bounces; in Lively it may drift by 2px over 6s. In-app vector Mochi uses `colors.mochi` /
`colors.mochiHighlight`.

### Reusable Nano Banana prompt template

```text
1:1 square icon in soft matte gouache / Scandinavian children's picture-book style.
Gentle dry-brush pigment texture, organic rounded shapes, flat calm lighting, subtle tonal
shading. ZERO black outlines, ZERO 3D gloss or drop shadows, ZERO text or faces.
Muted earthy botanical palette (never neon, never pure white or black).
Single centered [SUBJECT] taking ~62% of frame on a flat, solid, uniform [TINT HEX]
paper background.
```

For Mochi or other cut-outs, replace the last sentence with "…on a fully transparent
background" and allow Mochi's sleepy closed-eye smile.

### Colouring pages

Colouring pages in [`src/assets/coloring-pages/`](src/assets/coloring-pages/) translate the same
Scandinavian picture-book language into calm ink line art: organic chunky wooden-toy and botanical
silhouettes, warm soft cocoa ink (`#4F453D`) over warm matte paper (`#FCFBF8` in light palettes,
`#D8D3C8` in Dusk — never pure white or black), zero faces on inanimate objects or the butterfly,
and tiny calm dot eyes on living animals.

### Acceptance checklist (every new illustration)

- [ ] Single subject, centred, ~62% of frame; background flat and uniform in the tint hex.
- [ ] No outlines, gloss, cast shadows, text, sparkles or faces (Mochi excepted).
- [ ] No pure `#FFFFFF` / `#000000` pixels in the subject (sample the lightest/darkest areas).
- [ ] Reads clearly at 48px inside the pebble mask.
- [ ] **Dusk check:** view on `#2A2F35` (Dusk sheet). The tinted pebble should read as a calm
      lit stone, not a glowing sticker. If it is too bright, dim the image to ~88% opacity or
      place it on the Dusk tint pebble (`colors[tint]`) with a 6–8px inset.
- [ ] **Stone check:** view on `#F4F3F0` in greyscale. The subject must still be recognisable by
      shape alone (colour is never the only cue). If the tint feels too saturated for Stone,
      reduce saturation ~40% (a desaturated variant or a tint overlay of `colors[tint]`).
- [ ] Harmonises with the other icons side by side on the Home shelf in all four palettes.
- [ ] Added to `src/assets/game-icons/README.md` with its subject and tint.

## 8. Checklist for any UI change

- [ ] Colours come from `useThemeColors().colors` — no hard-coded hex in components.
- [ ] No pure white/black, no shadows/elevation, no red.
- [ ] Text uses `TypeStyle` (Lexend 400/600), sentence case, ≥ 15px.
- [ ] Targets ≥ 48px (aim 56); pill buttons ≥ 52px.
- [ ] Motion uses `CALM_EASING`/420ms, respects Still (0ms) and reduce-motion.
- [ ] Success uses moss; mismatch dims.
- [ ] All strings via `t()`, added to both `en-AU.json` and `en-US.json`.
- [ ] Looks calm in Oat, Dusk, Sea Glass and Stone.
