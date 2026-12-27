import type { ShapeTrayLevel } from '../games/settings';
import type { PebbleTint } from '../types';

export const TRAY_VIEWBOX = {
  width: 360,
  height: 250,
} as const;

export const FREE_BUILD_MARGIN = 34;
export const MAX_FREE_BUILD_PIECES = 16;
export const FREE_BUILD_ROTATE_STEP = 45;
export const FREE_BUILD_NUDGE_STEP = 16;

export const SHAPE_KINDS = [
  'circle',
  'square',
  'triangle',
  'rightTriangle',
  'trapezoid',
  'semicircle',
  'bar',
] as const;

export type ShapeKind = (typeof SHAPE_KINDS)[number];
export type ShapeTrayMode = 'puzzles' | 'freebuild';

export type ShapeTrayPuzzleId =
  | 'sailboat'
  | 'cottage'
  | 'rocket'
  | 'snail'
  | 'fox'
  | 'whale'
  | 'train'
  | 'lighthouse';

export interface ShapeTrayPoint {
  x: number;
  y: number;
}

export interface ShapeTraySlot {
  id: string;
  kind: ShapeKind;
  cx: number;
  cy: number;
  w: number;
  h: number;
  rotation: number;
  tint: PebbleTint;
}

export interface ShapeTrayPiece {
  id: string;
  targetSlotId: string;
  kind: ShapeKind;
  w: number;
  h: number;
  rotation: number;
  tint: PebbleTint;
}

export interface ShapeTrayPuzzle {
  id: ShapeTrayPuzzleId;
  level: ShapeTrayLevel;
  slots: readonly ShapeTraySlot[];
}

export interface FreeBuildPiece {
  id: string;
  kind: ShapeKind;
  x: number;
  y: number;
  w: number;
  h: number;
  rotation: number;
  tint: PebbleTint;
}

export interface BoardRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

export const SHAPE_TRAY_PUZZLES: readonly ShapeTrayPuzzle[] = [
  // Simple (pre-reader friendly): 4 distinct geometric pieces per puzzle.
  {
    id: 'sailboat',
    level: 'simple',
    slots: [
      {
        id: 'hull',
        kind: 'trapezoid',
        cx: 180,
        cy: 186,
        w: 168,
        h: 46,
        rotation: 180,
        tint: 'clay',
      },
      { id: 'mast', kind: 'bar', cx: 174, cy: 112, w: 16, h: 98, rotation: 0, tint: 'honey' },
      {
        id: 'sail',
        kind: 'rightTriangle',
        cx: 224,
        cy: 108,
        w: 78,
        h: 92,
        rotation: 0,
        tint: 'sea',
      },
      { id: 'sun', kind: 'circle', cx: 92, cy: 68, w: 46, h: 46, rotation: 0, tint: 'honey' },
    ],
  },
  {
    id: 'cottage',
    level: 'simple',
    slots: [
      { id: 'roof', kind: 'triangle', cx: 150, cy: 84, w: 146, h: 68, rotation: 0, tint: 'clay' },
      { id: 'walls', kind: 'square', cx: 150, cy: 166, w: 112, h: 86, rotation: 0, tint: 'honey' },
      {
        id: 'treeCrown',
        kind: 'circle',
        cx: 266,
        cy: 118,
        w: 66,
        h: 66,
        rotation: 0,
        tint: 'moss',
      },
      { id: 'treeTrunk', kind: 'bar', cx: 266, cy: 181, w: 22, h: 56, rotation: 0, tint: 'clay' },
    ],
  },
  {
    id: 'rocket',
    level: 'simple',
    slots: [
      { id: 'nose', kind: 'triangle', cx: 180, cy: 62, w: 68, h: 56, rotation: 0, tint: 'rose' },
      { id: 'body', kind: 'bar', cx: 180, cy: 138, w: 68, h: 90, rotation: 0, tint: 'sea' },
      {
        id: 'thruster',
        kind: 'trapezoid',
        cx: 180,
        cy: 204,
        w: 84,
        h: 34,
        rotation: 0,
        tint: 'honey',
      },
      { id: 'planet', kind: 'circle', cx: 92, cy: 86, w: 48, h: 48, rotation: 0, tint: 'dusk' },
    ],
  },
  {
    id: 'snail',
    level: 'simple',
    slots: [
      { id: 'shell', kind: 'circle', cx: 162, cy: 120, w: 92, h: 92, rotation: 0, tint: 'clay' },
      { id: 'body', kind: 'bar', cx: 182, cy: 188, w: 150, h: 32, rotation: 0, tint: 'moss' },
      {
        id: 'head',
        kind: 'semicircle',
        cx: 238,
        cy: 151,
        w: 48,
        h: 32,
        rotation: 0,
        tint: 'honey',
      },
      {
        id: 'sprout',
        kind: 'triangle',
        cx: 296,
        cy: 182,
        w: 44,
        h: 44,
        rotation: 0,
        tint: 'moss',
      },
    ],
  },
  // Storybook: richer 6-piece picture tangrams with chunky matte botanical pieces.
  {
    id: 'fox',
    level: 'storybook',
    slots: [
      { id: 'earLeft', kind: 'triangle', cx: 114, cy: 58, w: 30, h: 36, rotation: 0, tint: 'clay' },
      {
        id: 'earRight',
        kind: 'triangle',
        cx: 158,
        cy: 58,
        w: 30,
        h: 36,
        rotation: 0,
        tint: 'clay',
      },
      {
        id: 'head',
        kind: 'triangle',
        cx: 136,
        cy: 108,
        w: 78,
        h: 56,
        rotation: 180,
        tint: 'honey',
      },
      { id: 'torso', kind: 'trapezoid', cx: 152, cy: 176, w: 86, h: 68, rotation: 0, tint: 'clay' },
      {
        id: 'tail',
        kind: 'semicircle',
        cx: 236,
        cy: 184,
        w: 74,
        h: 48,
        rotation: 0,
        tint: 'rose',
      },
      { id: 'moon', kind: 'circle', cx: 268, cy: 76, w: 42, h: 42, rotation: 0, tint: 'dusk' },
    ],
  },
  {
    id: 'whale',
    level: 'storybook',
    slots: [
      { id: 'body', kind: 'semicircle', cx: 164, cy: 154, w: 156, h: 82, rotation: 0, tint: 'sea' },
      {
        id: 'flukeTop',
        kind: 'triangle',
        cx: 278,
        cy: 126,
        w: 48,
        h: 40,
        rotation: 30,
        tint: 'dusk',
      },
      {
        id: 'flukeBottom',
        kind: 'triangle',
        cx: 282,
        cy: 185,
        w: 42,
        h: 34,
        rotation: 150,
        tint: 'sea',
      },
      {
        id: 'spoutLeft',
        kind: 'circle',
        cx: 142,
        cy: 82,
        w: 28,
        h: 28,
        rotation: 0,
        tint: 'sea',
      },
      {
        id: 'spoutRight',
        kind: 'circle',
        cx: 184,
        cy: 74,
        w: 42,
        h: 42,
        rotation: 0,
        tint: 'dusk',
      },
      { id: 'wave', kind: 'bar', cx: 168, cy: 222, w: 184, h: 18, rotation: 0, tint: 'moss' },
    ],
  },
  {
    id: 'train',
    level: 'storybook',
    slots: [
      { id: 'cab', kind: 'square', cx: 108, cy: 118, w: 74, h: 86, rotation: 0, tint: 'clay' },
      { id: 'boiler', kind: 'bar', cx: 206, cy: 132, w: 112, h: 58, rotation: 0, tint: 'sea' },
      {
        id: 'funnel',
        kind: 'trapezoid',
        cx: 226,
        cy: 76,
        w: 42,
        h: 42,
        rotation: 180,
        tint: 'honey',
      },
      {
        id: 'cowcatcher',
        kind: 'rightTriangle',
        cx: 286,
        cy: 144,
        w: 38,
        h: 36,
        rotation: 0,
        tint: 'rose',
      },
      {
        id: 'wheelBack',
        kind: 'circle',
        cx: 114,
        cy: 192,
        w: 48,
        h: 48,
        rotation: 0,
        tint: 'honey',
      },
      {
        id: 'wheelFront',
        kind: 'circle',
        cx: 214,
        cy: 192,
        w: 48,
        h: 48,
        rotation: 0,
        tint: 'honey',
      },
    ],
  },
  {
    id: 'lighthouse',
    level: 'storybook',
    slots: [
      {
        id: 'lanternRoof',
        kind: 'triangle',
        cx: 180,
        cy: 48,
        w: 54,
        h: 32,
        rotation: 0,
        tint: 'clay',
      },
      {
        id: 'lantern',
        kind: 'square',
        cx: 180,
        cy: 84,
        w: 42,
        h: 32,
        rotation: 0,
        tint: 'honey',
      },
      { id: 'tower', kind: 'trapezoid', cx: 180, cy: 150, w: 82, h: 90, rotation: 0, tint: 'rose' },
      {
        id: 'rock',
        kind: 'semicircle',
        cx: 180,
        cy: 214,
        w: 146,
        h: 30,
        rotation: 0,
        tint: 'moss',
      },
      { id: 'beamLeft', kind: 'bar', cx: 106, cy: 84, w: 80, h: 20, rotation: 0, tint: 'honey' },
      { id: 'beamRight', kind: 'bar', cx: 254, cy: 84, w: 80, h: 20, rotation: 0, tint: 'honey' },
    ],
  },
];

let freePieceSeq = 0;
const nextFreePieceId = (): string => `free-piece-${(freePieceSeq += 1)}`;

const normalizeAngle = (deg: number): number => ((deg % 360) + 360) % 360;

const round2 = (n: number): string => Number(n.toFixed(2)).toString();

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value));

export function getPuzzlesForLevel(level: ShapeTrayLevel): readonly ShapeTrayPuzzle[] {
  return SHAPE_TRAY_PUZZLES.filter((puzzle) => puzzle.level === level);
}

export function getPuzzleById(id: ShapeTrayPuzzleId): ShapeTrayPuzzle | undefined {
  return SHAPE_TRAY_PUZZLES.find((puzzle) => puzzle.id === id);
}

export function getNextPuzzle(
  currentId: ShapeTrayPuzzleId,
  level: ShapeTrayLevel,
): ShapeTrayPuzzle {
  const pool = getPuzzlesForLevel(level);
  const index = pool.findIndex((puzzle) => puzzle.id === currentId);
  if (index === -1) return pool[0];
  return pool[(index + 1) % pool.length];
}

/**
 * Create the wooden pieces for a puzzle in a calm, deterministic shelf order
 * that mixes top and bottom slots without requiring randomness.
 */
export function createTrayPieces(puzzle: ShapeTrayPuzzle): ShapeTrayPiece[] {
  const raw: ShapeTrayPiece[] = puzzle.slots.map((slot) => ({
    id: `${puzzle.id}-${slot.id}`,
    targetSlotId: slot.id,
    kind: slot.kind,
    w: slot.w,
    h: slot.h,
    rotation: slot.rotation,
    tint: slot.tint,
  }));

  const ordered: ShapeTrayPiece[] = [];
  let left = 0;
  let right = raw.length - 1;
  let takeRight = true;
  while (left <= right) {
    if (takeRight) {
      ordered.push(raw[right]);
      right -= 1;
    } else {
      ordered.push(raw[left]);
      left += 1;
    }
    takeRight = !takeRight;
  }
  return ordered;
}

/**
 * Checks whether a wooden piece fits cleanly into a recessed tray slot.
 * Accepts both the piece's own slot and any geometrically congruent slot
 * (such as matching ears, train wheels, or light beams) so shapes alone solve every puzzle.
 */
export function doesPieceFitSlot(piece: ShapeTrayPiece, slot: ShapeTraySlot): boolean {
  if (piece.targetSlotId === slot.id) return true;
  if (piece.kind !== slot.kind) return false;
  if (Math.abs(piece.w - slot.w) > 2 || Math.abs(piece.h - slot.h) > 2) return false;
  if (piece.kind === 'circle') return true;

  const diff = Math.abs(normalizeAngle(piece.rotation) - normalizeAngle(slot.rotation));
  const angularDist = Math.min(diff, 360 - diff);
  if (piece.kind === 'square' || piece.kind === 'bar') {
    const mod180 = angularDist % 180;
    return Math.min(mod180, 180 - mod180) <= 5;
  }
  return angularDist <= 5;
}

export function isPuzzleComplete(
  puzzle: ShapeTrayPuzzle,
  placedSlots: Readonly<Record<string, string>>,
): boolean {
  return puzzle.slots.every((slot) => Boolean(placedSlots[slot.id]));
}

export function getRemainingPieces(
  pieces: readonly ShapeTrayPiece[],
  placedSlots: Readonly<Record<string, string>>,
): ShapeTrayPiece[] {
  const placedIds = new Set(Object.values(placedSlots));
  return pieces.filter((piece) => !placedIds.has(piece.id));
}

export function findHintPair(
  puzzle: ShapeTrayPuzzle,
  pieces: readonly ShapeTrayPiece[],
  placedSlots: Readonly<Record<string, string>>,
  selectedPieceId: string | null,
  selectedSlotId: string | null,
): { piece: ShapeTrayPiece; slot: ShapeTraySlot } | null {
  const remaining = getRemainingPieces(pieces, placedSlots);
  const openSlots = puzzle.slots.filter((slot) => !placedSlots[slot.id]);
  if (remaining.length === 0 || openSlots.length === 0) return null;

  if (selectedPieceId) {
    const piece = remaining.find((candidate) => candidate.id === selectedPieceId);
    if (piece) {
      const slot = openSlots.find((candidate) => doesPieceFitSlot(piece, candidate));
      if (slot) return { piece, slot };
    }
  }

  if (selectedSlotId) {
    const slot = openSlots.find((candidate) => candidate.id === selectedSlotId);
    if (slot) {
      const piece = remaining.find((candidate) => doesPieceFitSlot(candidate, slot));
      if (piece) return { piece, slot };
    }
  }

  for (const piece of remaining) {
    const slot = openSlots.find((candidate) => doesPieceFitSlot(piece, candidate));
    if (slot) return { piece, slot };
  }

  return null;
}

const getBoardTransform = (boardWidth: number, boardHeight: number) => {
  const safeW = Math.max(1, boardWidth);
  const safeH = Math.max(1, boardHeight);
  const scale = Math.min(safeW / TRAY_VIEWBOX.width, safeH / TRAY_VIEWBOX.height);
  const offsetX = (safeW - TRAY_VIEWBOX.width * scale) / 2;
  const offsetY = (safeH - TRAY_VIEWBOX.height * scale) / 2;
  return { scale, offsetX, offsetY };
};

export function mapBoardPointToTray(
  point: ShapeTrayPoint,
  boardWidth: number,
  boardHeight: number,
): ShapeTrayPoint {
  const { scale, offsetX, offsetY } = getBoardTransform(boardWidth, boardHeight);
  return {
    x: clamp((point.x - offsetX) / scale, 0, TRAY_VIEWBOX.width),
    y: clamp((point.y - offsetY) / scale, 0, TRAY_VIEWBOX.height),
  };
}

export function mapTrayRectToBoard(
  slot: Pick<ShapeTraySlot, 'cx' | 'cy' | 'w' | 'h' | 'rotation'>,
  boardWidth: number,
  boardHeight: number,
  minHitSize = 48,
): BoardRect {
  const { scale, offsetX, offsetY } = getBoardTransform(boardWidth, boardHeight);
  const rad = (slot.rotation * Math.PI) / 180;
  const cos = Math.abs(Math.cos(rad));
  const sin = Math.abs(Math.sin(rad));
  const bboxW = (slot.w * cos + slot.h * sin) * scale;
  const bboxH = (slot.w * sin + slot.h * cos) * scale;
  const width = Math.max(minHitSize, bboxW);
  const height = Math.max(minHitSize, bboxH);
  const centerX = offsetX + slot.cx * scale;
  const centerY = offsetY + slot.cy * scale;
  return {
    left: clamp(centerX - width / 2, 0, Math.max(0, boardWidth - width)),
    top: clamp(centerY - height / 2, 0, Math.max(0, boardHeight - height)),
    width,
    height,
  };
}

const isPointInsideRotatedShape = (
  point: ShapeTrayPoint,
  shape: { cx: number; cy: number; w: number; h: number; rotation: number; kind: ShapeKind },
  pad: number,
): boolean => {
  const dx = point.x - shape.cx;
  const dy = point.y - shape.cy;
  if (shape.kind === 'circle') {
    const r = Math.max(shape.w, shape.h) / 2 + pad;
    return dx * dx + dy * dy <= r * r;
  }
  const rad = (-shape.rotation * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const lx = dx * cos - dy * sin;
  const ly = dx * sin + dy * cos;
  return Math.abs(lx) <= shape.w / 2 + pad && Math.abs(ly) <= shape.h / 2 + pad;
};

export function findSlotAtTrayPoint(
  puzzle: ShapeTrayPuzzle,
  placedSlots: Readonly<Record<string, string>>,
  point: ShapeTrayPoint,
  tolerance = 18,
): ShapeTraySlot | undefined {
  let best: ShapeTraySlot | undefined;
  let bestDistSq = Number.POSITIVE_INFINITY;

  for (const slot of puzzle.slots) {
    if (placedSlots[slot.id]) continue;
    if (!isPointInsideRotatedShape(point, slot, tolerance)) continue;
    const dx = point.x - slot.cx;
    const dy = point.y - slot.cy;
    const distSq = dx * dx + dy * dy;
    if (distSq < bestDistSq) {
      bestDistSq = distSq;
      best = slot;
    }
  }

  return best;
}

const buildRoundedPolygonPath = (
  points: readonly ShapeTrayPoint[],
  cornerRadius: number,
): string => {
  const n = points.length;
  if (n < 3) return '';

  const segments: string[] = [];
  for (let i = 0; i < n; i += 1) {
    const prev = points[(i - 1 + n) % n];
    const curr = points[i];
    const next = points[(i + 1) % n];

    const v1x = prev.x - curr.x;
    const v1y = prev.y - curr.y;
    const len1 = Math.hypot(v1x, v1y) || 1;

    const v2x = next.x - curr.x;
    const v2y = next.y - curr.y;
    const len2 = Math.hypot(v2x, v2y) || 1;

    const r = Math.min(cornerRadius, len1 * 0.32, len2 * 0.32);
    const inX = curr.x + (v1x / len1) * r;
    const inY = curr.y + (v1y / len1) * r;
    const outX = curr.x + (v2x / len2) * r;
    const outY = curr.y + (v2y / len2) * r;

    if (i === 0) {
      segments.push(`M ${round2(inX)} ${round2(inY)}`);
    } else {
      segments.push(`L ${round2(inX)} ${round2(inY)}`);
    }
    segments.push(`Q ${round2(curr.x)} ${round2(curr.y)} ${round2(outX)} ${round2(outY)}`);
  }

  return `${segments.join(' ')} Z`;
};

const buildRoundedRectPath = (w: number, h: number, radius: number): string => {
  const hw = w / 2;
  const hh = h / 2;
  const r = Math.min(radius, hw, hh);
  return [
    `M ${round2(-hw + r)} ${round2(-hh)}`,
    `L ${round2(hw - r)} ${round2(-hh)}`,
    `Q ${round2(hw)} ${round2(-hh)} ${round2(hw)} ${round2(-hh + r)}`,
    `L ${round2(hw)} ${round2(hh - r)}`,
    `Q ${round2(hw)} ${round2(hh)} ${round2(hw - r)} ${round2(hh)}`,
    `L ${round2(-hw + r)} ${round2(hh)}`,
    `Q ${round2(-hw)} ${round2(hh)} ${round2(-hw)} ${round2(hh - r)}`,
    `L ${round2(-hw)} ${round2(-hh + r)}`,
    `Q ${round2(-hw)} ${round2(-hh)} ${round2(-hw + r)} ${round2(-hh)}`,
    'Z',
  ].join(' ');
};

/**
 * Generates a soft-cornered Montessori wooden block SVG path centered at (0, 0)
 * spanning [-w/2, w/2] horizontally and [-h/2, h/2] vertically.
 */
export function buildShapeSvgPath(kind: ShapeKind, w: number, h: number): string {
  const safeW = Math.max(4, w);
  const safeH = Math.max(4, h);
  const hw = safeW / 2;
  const hh = safeH / 2;

  switch (kind) {
    case 'circle': {
      const r = Math.min(hw, hh);
      const rs = round2(r);
      return `M ${round2(-r)} 0 A ${rs} ${rs} 0 1 0 ${rs} 0 A ${rs} ${rs} 0 1 0 ${round2(-r)} 0 Z`;
    }
    case 'square':
      return buildRoundedRectPath(safeW, safeH, Math.min(12, Math.min(safeW, safeH) * 0.16));
    case 'bar':
      return buildRoundedRectPath(safeW, safeH, Math.min(safeW, safeH) * 0.42);
    case 'triangle':
      return buildRoundedPolygonPath(
        [
          { x: 0, y: -hh },
          { x: hw, y: hh },
          { x: -hw, y: hh },
        ],
        Math.min(10, Math.min(safeW, safeH) * 0.15),
      );
    case 'rightTriangle':
      return buildRoundedPolygonPath(
        [
          { x: -hw, y: -hh },
          { x: hw, y: hh },
          { x: -hw, y: hh },
        ],
        Math.min(9, Math.min(safeW, safeH) * 0.14),
      );
    case 'trapezoid':
      return buildRoundedPolygonPath(
        [
          { x: -safeW * 0.31, y: -hh },
          { x: safeW * 0.31, y: -hh },
          { x: hw, y: hh },
          { x: -hw, y: hh },
        ],
        Math.min(9, Math.min(safeW, safeH) * 0.15),
      );
    case 'semicircle': {
      const cr = Math.min(6, safeW * 0.08, safeH * 0.16);
      const ry = Math.max(2, safeH - cr);
      return [
        `M ${round2(-hw)} ${round2(hh - cr)}`,
        `A ${round2(hw)} ${round2(ry)} 0 0 1 ${round2(hw)} ${round2(hh - cr)}`,
        `Q ${round2(hw)} ${round2(hh)} ${round2(hw - cr)} ${round2(hh)}`,
        `L ${round2(-hw + cr)} ${round2(hh)}`,
        `Q ${round2(-hw)} ${round2(hh)} ${round2(-hw)} ${round2(hh - cr)}`,
        'Z',
      ].join(' ');
    }
  }
}

export function getFreeBuildDefaultSize(kind: ShapeKind): { w: number; h: number } {
  switch (kind) {
    case 'circle':
      return { w: 54, h: 54 };
    case 'square':
      return { w: 56, h: 56 };
    case 'triangle':
      return { w: 68, h: 56 };
    case 'rightTriangle':
      return { w: 60, h: 56 };
    case 'trapezoid':
      return { w: 78, h: 44 };
    case 'semicircle':
      return { w: 74, h: 42 };
    case 'bar':
      return { w: 86, h: 24 };
  }
}

export function clampFreeBuildPoint(point: ShapeTrayPoint): ShapeTrayPoint {
  return {
    x: clamp(point.x, FREE_BUILD_MARGIN, TRAY_VIEWBOX.width - FREE_BUILD_MARGIN),
    y: clamp(point.y, FREE_BUILD_MARGIN, TRAY_VIEWBOX.height - FREE_BUILD_MARGIN),
  };
}

export function findOpenFreeBuildPosition(existing: readonly FreeBuildPiece[]): ShapeTrayPoint {
  const cols = [0.25, 0.42, 0.58, 0.75];
  const rows = [0.3, 0.52, 0.72];
  let best: ShapeTrayPoint = { x: TRAY_VIEWBOX.width * 0.5, y: TRAY_VIEWBOX.height * 0.5 };
  let bestMinDist = -1;

  for (const ry of rows) {
    for (const rx of cols) {
      const candidate = clampFreeBuildPoint({
        x: TRAY_VIEWBOX.width * rx,
        y: TRAY_VIEWBOX.height * ry,
      });
      const minDist =
        existing.length === 0
          ? Number.POSITIVE_INFINITY
          : Math.min(
              ...existing.map((piece) => Math.hypot(piece.x - candidate.x, piece.y - candidate.y)),
            );
      if (minDist > bestMinDist) {
        bestMinDist = minDist;
        best = candidate;
      }
    }
  }

  return best;
}

export function createFreeBuildPiece(
  kind: ShapeKind,
  tint: PebbleTint,
  existing: readonly FreeBuildPiece[],
  id?: string,
): FreeBuildPiece {
  const size = getFreeBuildDefaultSize(kind);
  const pos = findOpenFreeBuildPosition(existing);
  return {
    id: id ?? nextFreePieceId(),
    kind,
    x: pos.x,
    y: pos.y,
    w: size.w,
    h: size.h,
    rotation: 0,
    tint,
  };
}

export function createStarterFreeBuildPieces(): FreeBuildPiece[] {
  return [
    {
      id: 'starter-square',
      kind: 'square',
      x: 146,
      y: 152,
      w: 58,
      h: 58,
      rotation: 0,
      tint: 'honey',
    },
    {
      id: 'starter-triangle',
      kind: 'triangle',
      x: 146,
      y: 94,
      w: 72,
      h: 52,
      rotation: 0,
      tint: 'clay',
    },
    {
      id: 'starter-circle',
      kind: 'circle',
      x: 236,
      y: 126,
      w: 52,
      h: 52,
      rotation: 0,
      tint: 'moss',
    },
  ];
}

export function moveFreeBuildPiece(
  pieces: readonly FreeBuildPiece[],
  pieceId: string,
  x: number,
  y: number,
): FreeBuildPiece[] {
  const clamped = clampFreeBuildPoint({ x, y });
  return pieces.map((piece) =>
    piece.id === pieceId ? { ...piece, x: clamped.x, y: clamped.y } : piece,
  );
}

export function nudgeFreeBuildPiece(
  pieces: readonly FreeBuildPiece[],
  pieceId: string,
  dx: number,
  dy: number,
): FreeBuildPiece[] {
  return pieces.map((piece) => {
    if (piece.id !== pieceId) return piece;
    const clamped = clampFreeBuildPoint({ x: piece.x + dx, y: piece.y + dy });
    return { ...piece, x: clamped.x, y: clamped.y };
  });
}

export function rotateFreeBuildPiece(
  pieces: readonly FreeBuildPiece[],
  pieceId: string,
  deltaDeg = FREE_BUILD_ROTATE_STEP,
): FreeBuildPiece[] {
  return pieces.map((piece) =>
    piece.id === pieceId
      ? { ...piece, rotation: normalizeAngle(piece.rotation + deltaDeg) }
      : piece,
  );
}

export function recolorFreeBuildPiece(
  pieces: readonly FreeBuildPiece[],
  pieceId: string,
  tint: PebbleTint,
): FreeBuildPiece[] {
  return pieces.map((piece) => (piece.id === pieceId ? { ...piece, tint } : piece));
}

export function removeFreeBuildPiece(
  pieces: readonly FreeBuildPiece[],
  pieceId: string,
): FreeBuildPiece[] {
  return pieces.filter((piece) => piece.id !== pieceId);
}

export function bringFreeBuildPieceToFront(
  pieces: readonly FreeBuildPiece[],
  pieceId: string,
): FreeBuildPiece[] {
  const target = pieces.find((piece) => piece.id === pieceId);
  if (!target) return [...pieces];
  return [...pieces.filter((piece) => piece.id !== pieceId), target];
}

export function findFreeBuildPieceAtPoint(
  pieces: readonly FreeBuildPiece[],
  point: ShapeTrayPoint,
  pad = 12,
): FreeBuildPiece | undefined {
  for (let i = pieces.length - 1; i >= 0; i -= 1) {
    const piece = pieces[i];
    if (
      isPointInsideRotatedShape(
        point,
        {
          cx: piece.x,
          cy: piece.y,
          w: piece.w,
          h: piece.h,
          rotation: piece.rotation,
          kind: piece.kind,
        },
        pad,
      )
    ) {
      return piece;
    }
  }
  return undefined;
}
