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

/**
 * Derive 6 hue-harmonized metallic/iridescent glitter finishes for a base colour.
 * Keeps pale yellows golden instead of muddy, and makes dark tones shine with silver/pearl.
 */
export function getGlitterFinishes(baseColor: string): readonly GlitterFinish[] {
  const rgb = parseHexColor(baseColor);
  if (!rgb) {
    return [
      { fill: '#5B4B6B', opacity: 0.35 },
      { fill: '#FFE599', opacity: 0.45 },
      { fill: '#FFFFFF', opacity: 0.58 },
      { fill: '#FFF4CC', opacity: 0.78 },
      { fill: '#F0F7FF', opacity: 0.88 },
      { fill: '#FFFFFF', opacity: 0.98 },
    ];
  }

  const luminance = (0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2]) / 255;
  // Deepen along the same hue so shadow facets look like angled metallic foil, not mud.
  const deepShade = mixRgb(rgb, [rgb[0] * 0.38, rgb[1] * 0.34, rgb[2] * 0.42], 0.78);
  const warmMetallic = mixRgb(rgb, [255, 226, 138], luminance > 0.78 ? 0.52 : 0.34);
  const pastelFoil = mixRgb(rgb, [255, 255, 255], luminance < 0.35 ? 0.55 : 0.68);

  if (luminance > 0.8) {
    // Pale colours (e.g. Butter Yellow, Yellow) get richer warm-gold facets for clear contrast
    const richGold = mixRgb(rgb, [196, 146, 36], 0.52);
    return [
      { fill: richGold, opacity: 0.5 },
      { fill: warmMetallic, opacity: 0.55 },
      { fill: pastelFoil, opacity: 0.68 },
      { fill: '#FFF7D6', opacity: 0.85 },
      { fill: '#F4FAFF', opacity: 0.9 },
      { fill: '#FFFFFF', opacity: 1 },
    ];
  }

  if (luminance < 0.35) {
    // Dark colours (e.g. Charcoal, Royal Blue, Dark Red) shine like galaxy/metallic foil
    return [
      { fill: deepShade, opacity: 0.34 },
      { fill: warmMetallic, opacity: 0.48 },
      { fill: pastelFoil, opacity: 0.66 },
      { fill: '#FFF3CC', opacity: 0.82 },
      { fill: '#EEF6FF', opacity: 0.9 },
      { fill: '#FFFFFF', opacity: 1 },
    ];
  }

  return [
    { fill: deepShade, opacity: 0.44 },
    { fill: warmMetallic, opacity: 0.48 },
    { fill: pastelFoil, opacity: 0.66 },
    { fill: '#FFF4CC', opacity: 0.8 },
    { fill: '#F2F8FF', opacity: 0.88 },
    { fill: '#FFFFFF', opacity: 0.98 },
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

/** Sharp 4-point specular glint catching the light. */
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

  // Primary layer: 196 jittered hexagonal foil flakes across 5 tonal/metallic finishes
  for (let i = 0; i < grid * grid; i += 1) {
    const gx = i % grid;
    const gy = Math.floor(i / grid);
    const x = (gx + 0.15 + random() * 0.7) * cell;
    const y = (gy + 0.15 + random() * 0.7) * cell;
    const rx = (0.2 + random() * 0.22) * cell;
    const ry = rx * (0.62 + random() * 0.42);
    const angle = random() * Math.PI;
    const bound = Math.max(rx, ry);

    // Weighted mix across deep shadow, metallic warm, pastel tint, champagne, and silver-ice
    const roll = random();
    const finish = roll < 0.26 ? 0 : roll < 0.44 ? 1 : roll < 0.68 ? 2 : roll < 0.84 ? 3 : 4;

    const dxs = wrapOffsets(x, bound, size);
    const dys = wrapOffsets(y, bound, size);
    for (const dx of dxs) {
      for (const dy of dys) {
        paths[finish] += hexFlakePath(x + dx, y + dy, rx, ry, angle);
      }
    }

    // Specular glints on ~11% of cells for crisp catching-the-light sparkle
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
