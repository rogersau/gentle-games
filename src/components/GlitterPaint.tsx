import React, { memo, useCallback, useId, useMemo } from 'react';
import { Defs, Path, Pattern, Rect } from 'react-native-svg';

export const DRAWING_GLITTER_STROKE_WIDTH = 14;
export const DRAWING_GLITTER_TILE_SIZE = 64;
export const COLORING_GLITTER_STROKE_WIDTH = 28;
export const COLORING_GLITTER_TILE_SIZE = 128;

export interface GlitterFinish {
  readonly fill: string;
  readonly opacity: number;
}

const parseHexColor = (hex: string): [number, number, number] | null => {
  const cleaned = hex.trim().replace(/^#/, '');
  if (cleaned.length === 3) {
    const r = Number.parseInt(cleaned[0] + cleaned[0], 16);
    const g = Number.parseInt(cleaned[1] + cleaned[1], 16);
    const b = Number.parseInt(cleaned[2] + cleaned[2], 16);
    if (Number.isFinite(r) && Number.isFinite(g) && Number.isFinite(b)) return [r, g, b];
    return null;
  }
  if (cleaned.length === 6) {
    const r = Number.parseInt(cleaned.slice(0, 2), 16);
    const g = Number.parseInt(cleaned.slice(2, 4), 16);
    const b = Number.parseInt(cleaned.slice(4, 6), 16);
    if (Number.isFinite(r) && Number.isFinite(g) && Number.isFinite(b)) return [r, g, b];
    return null;
  }
  return null;
};

const toHex = (value: number): string =>
  Math.max(0, Math.min(255, Math.round(value)))
    .toString(16)
    .padStart(2, '0');

const mixRgb = (
  rgb: [number, number, number],
  target: [number, number, number],
  amount: number,
): string =>
  `#${toHex(rgb[0] + (target[0] - rgb[0]) * amount)}${toHex(rgb[1] + (target[1] - rgb[1]) * amount)}${toHex(rgb[2] + (target[2] - rgb[2]) * amount)}`;

// Warm matte botanical shimmer tones (oat sheet, honey, sea, rose, moss). Never pure white.
const OAT_SHEEN: [number, number, number] = [248, 245, 239]; // #F8F5EF
const HONEY_SHEEN: [number, number, number] = [226, 200, 142];
const SHIMMER = {
  oat: '#F8F5EF',
  honey: '#EFE2C3',
  sea: '#D5E2E0',
  rose: '#ECD9D8',
  moss: '#DCE3D3',
} as const;

/**
 * Derive 6 hue-harmonized, softly shimmering glitter finishes for a base colour.
 * Pebble & Paper glitter reads like mica flakes in gouache: warm, matte and gentle,
 * with no pure-white glare. Pale yellows stay golden and dark tones get a pearly lift.
 */
export function getGlitterFinishes(baseColor: string): readonly GlitterFinish[] {
  const rgb = parseHexColor(baseColor);
  if (!rgb) {
    return [
      { fill: '#5B5670', opacity: 0.3 },
      { fill: SHIMMER.honey, opacity: 0.42 },
      { fill: SHIMMER.rose, opacity: 0.5 },
      { fill: SHIMMER.sea, opacity: 0.58 },
      { fill: SHIMMER.moss, opacity: 0.62 },
      { fill: SHIMMER.oat, opacity: 0.72 },
    ];
  }

  const luminance = (0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2]) / 255;
  // Deepen along the same hue so shadow facets read as soft pigment depth, not mud.
  const deepShade = mixRgb(rgb, [rgb[0] * 0.42, rgb[1] * 0.38, rgb[2] * 0.44], 0.7);
  const warmSheen = mixRgb(rgb, HONEY_SHEEN, luminance > 0.78 ? 0.46 : 0.3);
  const paperTint = mixRgb(rgb, OAT_SHEEN, luminance < 0.35 ? 0.5 : 0.6);

  if (luminance > 0.8) {
    // Pale colours (e.g. Butter Yellow, Yellow) get warm honey-gold facets for clear contrast
    const richGold = mixRgb(rgb, [176, 138, 62], 0.48);
    return [
      { fill: richGold, opacity: 0.46 },
      { fill: warmSheen, opacity: 0.5 },
      { fill: paperTint, opacity: 0.58 },
      { fill: SHIMMER.honey, opacity: 0.66 },
      { fill: SHIMMER.sea, opacity: 0.6 },
      { fill: SHIMMER.oat, opacity: 0.74 },
    ];
  }

  if (luminance < 0.35) {
    // Dark colours (e.g. Charcoal, Royal Blue, Dark Red) get a quiet pearly lift
    return [
      { fill: deepShade, opacity: 0.32 },
      { fill: warmSheen, opacity: 0.42 },
      { fill: paperTint, opacity: 0.52 },
      { fill: SHIMMER.rose, opacity: 0.58 },
      { fill: SHIMMER.sea, opacity: 0.62 },
      { fill: SHIMMER.oat, opacity: 0.7 },
    ];
  }

  return [
    { fill: deepShade, opacity: 0.38 },
    { fill: warmSheen, opacity: 0.44 },
    { fill: paperTint, opacity: 0.54 },
    { fill: SHIMMER.honey, opacity: 0.6 },
    { fill: SHIMMER.moss, opacity: 0.6 },
    { fill: SHIMMER.oat, opacity: 0.72 },
  ];
}

const fmt = (value: number) => value.toFixed(2);

/** Emit a shape wrapped across tile edges so the SVG pattern repeats seamlessly with no cuts. */
const wrapOffsets = (coord: number, bound: number, size: number): number[] => {
  const offsets = [0];
  if (coord - bound < 0) offsets.push(size);
  if (coord + bound > size) offsets.push(-size);
  return offsets;
};

/** Rotated hexagonal craft-glitter flake path. */
const hexFlakePath = (cx: number, cy: number, rx: number, ry: number, angle: number): string => {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  let d = '';
  for (let side = 0; side < 6; side += 1) {
    const theta = (Math.PI / 3) * side;
    const lx = Math.cos(theta) * rx;
    const ly = Math.sin(theta) * ry;
    const px = cx + lx * cos - ly * sin;
    const py = cy + lx * sin + ly * cos;
    d += `${side === 0 ? 'M' : 'L'}${fmt(px)} ${fmt(py)}`;
  }
  return `${d}Z`;
};

/** Soft 4-point glint, like a mica fleck catching daylight. */
const glintPath = (cx: number, cy: number, radius: number): string => {
  const inner = radius * 0.24;
  return (
    `M${fmt(cx)} ${fmt(cy - radius)}` +
    `L${fmt(cx + inner)} ${fmt(cy - inner)}` +
    `L${fmt(cx + radius)} ${fmt(cy)}` +
    `L${fmt(cx + inner)} ${fmt(cy + inner)}` +
    `L${fmt(cx)} ${fmt(cy + radius)}` +
    `L${fmt(cx - inner)} ${fmt(cy + inner)}` +
    `L${fmt(cx - radius)} ${fmt(cy)}` +
    `L${fmt(cx - inner)} ${fmt(cy - inner)}Z`
  );
};

/**
 * Generate 6 seamlessly tiled SVG path strings (one per finish layer) for a
 * dense, multi-angled craft-glitter texture anchored to canvas coordinates.
 */
export function glitterTile(size: number): string[] {
  let seed = 8421;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  const paths = ['', '', '', '', '', ''];
  const grid = 14;
  const cell = size / grid;

  // Primary layer: 196 jittered hexagonal flakes across 5 tonal finishes
  for (let i = 0; i < grid * grid; i += 1) {
    const gx = i % grid;
    const gy = Math.floor(i / grid);
    const x = (gx + 0.15 + random() * 0.7) * cell;
    const y = (gy + 0.15 + random() * 0.7) * cell;
    const rx = (0.2 + random() * 0.22) * cell;
    const ry = rx * (0.62 + random() * 0.42);
    const angle = random() * Math.PI;
    const bound = Math.max(rx, ry);

    // Weighted mix across deep shade, warm sheen, paper tint, honey and botanical pastels
    const roll = random();
    const finish = roll < 0.26 ? 0 : roll < 0.44 ? 1 : roll < 0.68 ? 2 : roll < 0.84 ? 3 : 4;

    const dxs = wrapOffsets(x, bound, size);
    const dys = wrapOffsets(y, bound, size);
    for (const dx of dxs) {
      for (const dy of dys) {
        paths[finish] += hexFlakePath(x + dx, y + dy, rx, ry, angle);
      }
    }

    // Soft glints on ~11% of cells for a gentle catching-the-light shimmer
    if (random() < 0.11) {
      const glintRadius = (0.34 + random() * 0.26) * cell;
      const gDxs = wrapOffsets(x, glintRadius, size);
      const gDys = wrapOffsets(y, glintRadius, size);
      for (const dx of gDxs) {
        for (const dy of gDys) {
          paths[5] += glintPath(x + dx, y + dy, glintRadius);
        }
      }
    }
  }

  // Secondary micro-glitter dust layer filling gaps between larger foil flakes
  const microGrid = 10;
  const microCell = size / microGrid;
  for (let i = 0; i < microGrid * microGrid; i += 1) {
    const gx = i % microGrid;
    const gy = Math.floor(i / microGrid);
    const x = (gx + 0.1 + random() * 0.8) * microCell;
    const y = (gy + 0.1 + random() * 0.8) * microCell;
    const r = (0.1 + random() * 0.09) * microCell;
    const angle = random() * Math.PI;
    const finish = random() < 0.3 ? 0 : random() < 0.65 ? 3 : 4;

    const dxs = wrapOffsets(x, r, size);
    const dys = wrapOffsets(y, r, size);
    for (const dx of dxs) {
      for (const dy of dys) {
        paths[finish] += hexFlakePath(x + dx, y + dy, r, r * 0.85, angle);
      }
    }
  }

  return paths;
}

const Tile = memo(function Tile({
  id,
  color,
  size,
  paths,
}: {
  id: string;
  color: string;
  size: number;
  paths: readonly string[];
}) {
  const finishes = useMemo(() => getGlitterFinishes(color), [color]);
  return (
    <Pattern
      id={id}
      x={0}
      y={0}
      width={size}
      height={size}
      patternUnits='userSpaceOnUse'
      patternContentUnits='userSpaceOnUse'
    >
      <Rect width={size} height={size} fill={color} />
      {finishes.map(({ fill, opacity }, index) => (
        <Path key={index} d={paths[index]} fill={fill} fillOpacity={opacity} />
      ))}
    </Pattern>
  );
});

type Mark = { kind: string; sparkle?: boolean; color?: string };

const normalizeColor = (color: string) => color.trim().toUpperCase();

const safeColorIdPart = (color: string) => {
  const cleaned = normalizeColor(color).replace(/[^A-Z0-9_-]/g, '');
  return cleaned || 'default';
};

const glitterColor = (mark?: Mark) =>
  mark?.kind === 'stroke' && mark.sparkle && mark.color ? normalizeColor(mark.color) : undefined;

/**
 * Provides canvas-anchored SVG glitter `<Pattern>` definitions and a `paint(color)`
 * resolver (`url(#...)`) shared across all glitter strokes of the same colour.
 */
export function useGlitterPaint(history: readonly Mark[], active: Mark | undefined, size: number) {
  const prefix = `glitter-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}-`;
  const id = useCallback((color: string) => prefix + safeColorIdPart(color), [prefix]);
  const paint = useCallback((color: string) => `url(#${id(color)})`, [id]);
  const paths = useMemo(() => glitterTile(size), [size]);
  const live = glitterColor(active);

  const defs = useMemo(() => {
    const colors = new Set<string>();
    for (const mark of history) {
      const c = glitterColor(mark);
      if (c) colors.add(c);
    }
    if (live) colors.add(live);
    if (colors.size === 0) return null;

    return (
      <Defs>
        {Array.from(colors, (color) => (
          <Tile key={color} color={color} id={id(color)} size={size} paths={paths} />
        ))}
      </Defs>
    );
  }, [history, live, id, size, paths]);

  return { defs, paint };
}
