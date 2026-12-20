import type { TranslationKey } from '../i18n/types';

export const DRAWING_PALETTE_COLORS = [
  '#FF6B6B',
  '#4ECDC4',
  '#45B7D1',
  '#96CEB4',
  '#FFEAA7',
  '#DDA0DD',
  '#98D8C8',
  '#FFB6C1',
  '#5A5A5A',
] as const;

export const DRAWING_PRESET_COLORS = [
  '#FF0000',
  '#FF4500',
  '#FF8C00',
  '#FFD700',
  '#FFFF00',
  '#ADFF2F',
  '#7FFF00',
  '#00FF00',
  '#00FA9A',
  '#00CED1',
  '#00BFFF',
  '#1E90FF',
  '#4169E1',
  '#0000FF',
  '#8A2BE2',
  '#9932CC',
  '#FF00FF',
  '#FF1493',
  '#DC143C',
  '#8B0000',
  '#A0522D',
  '#D2691E',
  '#CD853F',
  '#DAA520',
  '#B8860B',
  '#556B2F',
  '#6B8E23',
  '#228B22',
  '#008B8B',
  '#5F9EA0',
] as const;

/** Friendly, localisable names for every built-in palette and picker colour. */
export const DRAWING_COLOR_TRANSLATION_KEYS: Record<string, TranslationKey> = {
  '#FF6B6B': 'games.drawing.colors.coral',
  '#4ECDC4': 'games.drawing.colors.turquoise',
  '#45B7D1': 'games.drawing.colors.skyBlue',
  '#96CEB4': 'games.drawing.colors.mint',
  '#FFEAA7': 'games.drawing.colors.butterYellow',
  '#DDA0DD': 'games.drawing.colors.lavender',
  '#98D8C8': 'games.drawing.colors.seafoam',
  '#FFB6C1': 'games.drawing.colors.softPink',
  '#5A5A5A': 'games.drawing.colors.charcoal',
  '#FF0000': 'games.drawing.colors.red',
  '#FF4500': 'games.drawing.colors.orangeRed',
  '#FF8C00': 'games.drawing.colors.orange',
  '#FFD700': 'games.drawing.colors.gold',
  '#FFFF00': 'games.drawing.colors.yellow',
  '#ADFF2F': 'games.drawing.colors.lime',
  '#7FFF00': 'games.drawing.colors.chartreuse',
  '#00FF00': 'games.drawing.colors.green',
  '#00FA9A': 'games.drawing.colors.springGreen',
  '#00CED1': 'games.drawing.colors.darkTurquoise',
  '#00BFFF': 'games.drawing.colors.deepSkyBlue',
  '#1E90FF': 'games.drawing.colors.dodgerBlue',
  '#4169E1': 'games.drawing.colors.royalBlue',
  '#0000FF': 'games.drawing.colors.blue',
  '#8A2BE2': 'games.drawing.colors.blueViolet',
  '#9932CC': 'games.drawing.colors.darkOrchid',
  '#FF00FF': 'games.drawing.colors.magenta',
  '#FF1493': 'games.drawing.colors.deepPink',
  '#DC143C': 'games.drawing.colors.crimson',
  '#8B0000': 'games.drawing.colors.darkRed',
  '#A0522D': 'games.drawing.colors.sienna',
  '#D2691E': 'games.drawing.colors.chocolate',
  '#CD853F': 'games.drawing.colors.peru',
  '#DAA520': 'games.drawing.colors.goldenrod',
  '#B8860B': 'games.drawing.colors.darkGoldenrod',
  '#556B2F': 'games.drawing.colors.darkOlive',
  '#6B8E23': 'games.drawing.colors.olive',
  '#228B22': 'games.drawing.colors.forestGreen',
  '#008B8B': 'games.drawing.colors.darkCyan',
  '#5F9EA0': 'games.drawing.colors.cadetBlue',
};

export const toHex = (value: number): string =>
  Math.max(0, Math.min(255, Math.round(value)))
    .toString(16)
    .padStart(2, '0')
    .toUpperCase();

export const parseHexColor = (hex: string): [number, number, number] | null => {
  const cleaned = hex.trim().replace(/^#/, '');
  if (cleaned.length === 3) {
    const r = Number.parseInt(cleaned[0] + cleaned[0], 16);
    const g = Number.parseInt(cleaned[1] + cleaned[1], 16);
    const b = Number.parseInt(cleaned[2] + cleaned[2], 16);
    return Number.isFinite(r) && Number.isFinite(g) && Number.isFinite(b) ? [r, g, b] : null;
  }
  if (cleaned.length === 6) {
    const r = Number.parseInt(cleaned.slice(0, 2), 16);
    const g = Number.parseInt(cleaned.slice(2, 4), 16);
    const b = Number.parseInt(cleaned.slice(4, 6), 16);
    return Number.isFinite(r) && Number.isFinite(g) && Number.isFinite(b) ? [r, g, b] : null;
  }
  return null;
};
