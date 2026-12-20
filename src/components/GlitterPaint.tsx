import React, { memo, useCallback, useId, useMemo } from 'react';
import { Defs, Path, Pattern, Rect } from 'react-native-svg';
import { parseHexColor, toHex } from '../utils/drawingColors';

export const DRAWING_GLITTER_STROKE_WIDTH = 14;
export const DRAWING_GLITTER_TILE_SIZE = 64;
export const COLORING_GLITTER_STROKE_WIDTH = 28;
export const COLORING_GLITTER_TILE_SIZE = 128;

export interface GlitterFinish {
  readonly fill: string;
  readonly opacity: number;
}

const mixRgb = (
  rgb: [number, number, number],
  target: [number, number, number],
  amount: number,
): string => `#${[0, 1, 2].map((i) => toHex(rgb[i] + (target[i] - rgb[i]) * amount)).join('')}`;

// Warm matte botanical shimmer tones (oat sheet, honey, sea, rose, moss). Never pure white.
const OAT_SHEEN: [number, number, number] = [248, 245, 239];
const HONEY_SHEEN: [number, number, number] = [226, 200, 142];
const SHIMMER = {
  oat: '#F8F5EF',
  honey: '#EFE2C3',
  sea: '#D5E2E0',
  rose: '#ECD9D8',
  moss: '#DCE3D3',
} as const;

const FALLBACK_FINISHES: readonly GlitterFinish[] = [
  { fill: '#5B5670', opacity: 0.3 },
  { fill: SHIMMER.honey, opacity: 0.42 },
  { fill: SHIMMER.rose, opacity: 0.5 },
  { fill: SHIMMER.sea, opacity: 0.58 },
  { fill: SHIMMER.moss, opacity: 0.62 },
  { fill: SHIMMER.oat, opacity: 0.72 },
];

/** Derive 6 hue-harmonized, matte mica glitter finishes for a base colour. */
export function getGlitterFinishes(baseColor: string): readonly GlitterFinish[] {
  const rgb = parseHexColor(baseColor);
  if (!rgb) return FALLBACK_FINISHES;

  const lum = (0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2]) / 255;
  const deepShade = mixRgb(rgb, [rgb[0] * 0.42, rgb[1] * 0.38, rgb[2] * 0.44], 0.7);
  const warmSheen = mixRgb(rgb, HONEY_SHEEN, lum > 0.78 ? 0.46 : 0.3);
  const paperTint = mixRgb(rgb, OAT_SHEEN, lum < 0.35 ? 0.5 : 0.6);

  // Pale yellows stay warm gold; dark colours get a pearly lift.
  const [depth, accentA, accentB, opacities]: [string, string, string, readonly number[]] =
    lum > 0.8
      ? [
          mixRgb(rgb, [176, 138, 62], 0.48),
          SHIMMER.honey,
          SHIMMER.sea,
          [0.46, 0.5, 0.58, 0.66, 0.6, 0.74],
        ]
      : lum < 0.35
        ? [deepShade, SHIMMER.rose, SHIMMER.sea, [0.32, 0.42, 0.52, 0.58, 0.62, 0.7]]
        : [deepShade, SHIMMER.honey, SHIMMER.moss, [0.38, 0.44, 0.54, 0.6, 0.6, 0.72]];

  return [depth, warmSheen, paperTint, accentA, accentB, SHIMMER.oat].map((fill, i) => ({
    fill,
    opacity: opacities[i],
  }));
}

const fmt = (value: number) => value.toFixed(2);

const wrapOffsets = (coord: number, bound: number, size: number): number[] => {
  const offsets = [0];
  if (coord - bound < 0) offsets.push(size);
  if (coord + bound > size) offsets.push(-size);
  return offsets;
};

const hexFlakePath = (cx: number, cy: number, rx: number, ry: number, angle: number): string => {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  let d = '';
  for (let side = 0; side < 6; side += 1) {
    const theta = (Math.PI / 3) * side;
    const lx = Math.cos(theta) * rx;
    const ly = Math.sin(theta) * ry;
    d += `${side === 0 ? 'M' : 'L'}${fmt(cx + lx * cos - ly * sin)} ${fmt(cy + lx * sin + ly * cos)}`;
  }
  return `${d}Z`;
};

const glintPath = (cx: number, cy: number, r: number): string => {
  const i = r * 0.24;
  const pts: ReadonlyArray<readonly [number, number]> = [
    [0, -r],
    [i, -i],
    [r, 0],
    [i, i],
    [0, r],
    [-i, i],
    [-r, 0],
    [-i, -i],
  ];
  return `${pts.map(([dx, dy], idx) => `${idx === 0 ? 'M' : 'L'}${fmt(cx + dx)} ${fmt(cy + dy)}`).join('')}Z`;
};

/** Generate 6 seamlessly tiled SVG path strings (one per finish layer) anchored to canvas space. */
export function glitterTile(size: number): string[] {
  let seed = 8421;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  const paths = ['', '', '', '', '', ''];
  const append = (
    finish: number,
    x: number,
    y: number,
    bound: number,
    draw: (px: number, py: number) => string,
  ) => {
    for (const dx of wrapOffsets(x, bound, size)) {
      for (const dy of wrapOffsets(y, bound, size)) paths[finish] += draw(x + dx, y + dy);
    }
  };

  // Primary layer: 196 jittered hexagonal flakes across 5 tonal finishes + ~11% glints
  const cell = size / 14;
  for (let i = 0; i < 196; i += 1) {
    const x = ((i % 14) + 0.15 + random() * 0.7) * cell;
    const y = (Math.floor(i / 14) + 0.15 + random() * 0.7) * cell;
    const rx = (0.2 + random() * 0.22) * cell;
    const ry = rx * (0.62 + random() * 0.42);
    const angle = random() * Math.PI;
    const roll = random();
    const finish = roll < 0.26 ? 0 : roll < 0.44 ? 1 : roll < 0.68 ? 2 : roll < 0.84 ? 3 : 4;
    append(finish, x, y, Math.max(rx, ry), (px, py) => hexFlakePath(px, py, rx, ry, angle));
    if (random() < 0.11) {
      const r = (0.34 + random() * 0.26) * cell;
      append(5, x, y, r, (px, py) => glintPath(px, py, r));
    }
  }

  // Secondary micro-glitter dust layer filling gaps between larger flakes
  const microCell = size / 10;
  for (let i = 0; i < 100; i += 1) {
    const x = ((i % 10) + 0.1 + random() * 0.8) * microCell;
    const y = (Math.floor(i / 10) + 0.1 + random() * 0.8) * microCell;
    const r = (0.1 + random() * 0.09) * microCell;
    const angle = random() * Math.PI;
    const finish = random() < 0.3 ? 0 : random() < 0.65 ? 3 : 4;
    append(finish, x, y, r, (px, py) => hexFlakePath(px, py, r, r * 0.85, angle));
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

const glitterColor = (mark?: Mark) =>
  mark?.kind === 'stroke' && mark.sparkle && mark.color
    ? mark.color.trim().toUpperCase()
    : undefined;

/** Provides canvas-anchored SVG glitter `<Pattern>` defs and a shared `paint(color)` resolver. */
export function useGlitterPaint(history: readonly Mark[], active: Mark | undefined, size: number) {
  const prefix = `glitter-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}-`;
  const id = useCallback(
    (color: string) =>
      prefix +
      (color
        .trim()
        .toUpperCase()
        .replace(/[^A-Z0-9_-]/g, '') || 'default'),
    [prefix],
  );
  const paint = useCallback((color: string) => `url(#${id(color)})`, [id]);
  const paths = useMemo(() => glitterTile(size), [size]);
  const live = glitterColor(active);

  const historyColors = useMemo(() => {
    const colors = new Set<string>();
    for (const mark of history) {
      const c = glitterColor(mark);
      if (c) colors.add(c);
    }
    return colors;
  }, [history]);

  const defs = useMemo(() => {
    const allColors =
      live !== undefined && !historyColors.has(live)
        ? [...historyColors, live]
        : Array.from(historyColors);
    return allColors.length === 0 ? null : (
      <Defs>
        {allColors.map((color) => (
          <Tile key={color} color={color} id={id(color)} size={size} paths={paths} />
        ))}
      </Defs>
    );
  }, [historyColors, live, id, size, paths]);

  return { defs, paint };
}
