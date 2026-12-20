import {
  distance,
  DOMINO_THICKNESS,
  DOMINO_WIDTH,
  type DominoPoint,
  type DominoTile,
} from './path';

const halfW = DOMINO_WIDTH / 2;
const halfT = DOMINO_THICKNESS / 2;
// Require a small real face overlap so hairline grazes between separate tracks don't jump across.
const strikeHalfW = halfW - 0.06;
// Only transfer a topple while the falling domino still hits high enough to have leverage (~49°).
const maxStrikeAngle = 0.86;

const restAngle = (dist: number): number =>
  Math.acos(Math.min(1, DOMINO_THICKNESS / Math.max(DOMINO_THICKNESS, dist)));

export class DominoBody {
  state: 'upright' | 'falling' | 'fallen' = 'upright';
  angle = 0;
  speed = 0;
  sign: 1 | -1 = 1;
  rest = Math.PI / 2;
  neighbors: DominoBody[] = [];

  constructor(
    public readonly id: number,
    public readonly tile: DominoTile,
  ) {}

  forward(p: DominoPoint): number {
    return (
      Math.sin(this.tile.yaw) * (p.x - this.tile.x) + Math.cos(this.tile.yaw) * (p.z - this.tile.z)
    );
  }

  right(p: DominoPoint): number {
    return (
      Math.cos(this.tile.yaw) * (p.x - this.tile.x) - Math.sin(this.tile.yaw) * (p.z - this.tile.z)
    );
  }
}

// 2D SAT intersection between b's falling front-face sweep (at tilt `angle` in direction `sign`)
// and n's upright footprint OBB.
function intersects(b: DominoBody, n: DominoBody, angle: number, sign: 1 | -1): boolean {
  const along = b.forward(n.tile) * sign;
  if (along <= halfT) return false;
  const across = b.right(n.tile);
  const delta = n.tile.yaw - b.tile.yaw;
  const cos = Math.cos(delta);
  const sin = Math.sin(delta);
  const c = Math.abs(cos);
  const s = Math.abs(sin);

  const reach = Math.sin(angle);
  const bc = halfT + reach / 2;
  const bh = reach / 2;
  const tx = along - bc;

  // Axis 1: b's fall direction
  if (Math.abs(tx) > bh + halfT * c + halfW * s) return false;
  // Axis 2: b's width axis
  if (Math.abs(across) > strikeHalfW + halfT * s + halfW * c) return false;

  // Axis 3 & 4: n's forward and width axes
  const u0 = cos * sign;
  const u1 = sin;
  if (Math.abs(tx * u0 + across * u1) > halfT + bh * c + strikeHalfW * s) return false;

  const v0 = -sin * sign;
  const v1 = cos;
  if (Math.abs(tx * v0 + across * v1) > halfW + bh * s + strikeHalfW * c) return false;

  return true;
}

function canStrike(b: DominoBody, sign: 1 | -1): boolean {
  return b.neighbors.some((n) => n.state === 'upright' && intersects(b, n, maxStrikeAngle, sign));
}

export class DominoSimulation {
  readonly bodies: DominoBody[];
  readonly active = new Set<DominoBody>();
  onHit: (body: DominoBody) => void = () => {};

  constructor(tiles: readonly DominoTile[]) {
    this.bodies = tiles.map((t, index) => new DominoBody(index, t));
    for (let i = 0; i < this.bodies.length; i++) {
      const a = this.bodies[i];
      for (let j = i + 1; j < this.bodies.length; j++) {
        const b = this.bodies[j];
        if (
          Math.abs(a.tile.x - b.tile.x) <= 1 &&
          Math.abs(a.tile.z - b.tile.z) <= 1 &&
          distance(a.tile, b.tile) <= 1
        ) {
          a.neighbors.push(b);
          b.neighbors.push(a);
        }
      }
    }
  }

  push(b: DominoBody, sign: -1 | 0 | 1 = 0): boolean {
    if (b.state !== 'upright') return false;
    b.state = 'falling';
    if (sign !== 0) {
      b.sign = sign;
    } else {
      b.sign = canStrike(b, 1) || !canStrike(b, -1) ? 1 : -1;
    }
    b.speed = 4.3;
    this.active.add(b);
    this.onHit(b);
    return true;
  }

  /**
   * Nudges the best upright domino to start a satisfying run (preferring chain endpoints
   * so tap-only users can trigger an entire trail with one button press).
   */
  pushNextUpright(): DominoBody | null {
    const upright = this.bodies.filter((b) => b.state === 'upright');
    if (upright.length === 0) return null;

    // Prefer an upright domino that only strikes in one direction (a trail endpoint).
    const endpoint = upright.find((b) => canStrike(b, 1) !== canStrike(b, -1));

    const target = endpoint ?? upright[0];
    this.push(target, 0);
    return target;
  }

  findNearestBody(point: DominoPoint, maxRadius = 0.85): DominoBody | null {
    let best: DominoBody | null = null;
    let bestDist = maxRadius;
    for (const b of this.bodies) {
      const d = distance(b.tile, point);
      if (d < bestDist) {
        best = b;
        bestDist = d;
      }
    }
    return best;
  }

  step(dt: number): void {
    const activeSnapshot = Array.from(this.active);
    for (const b of activeSnapshot) {
      b.speed += dt * 31 * Math.sin(b.angle);
      b.angle += dt * b.speed;
      for (const n of b.neighbors) {
        if (!intersects(b, n, b.angle, b.sign)) continue;
        const d = distance(b.tile, n.tile);
        if (n.state !== 'upright') {
          b.rest = Math.min(b.rest, restAngle(d));
          continue;
        }
        if (b.angle > maxStrikeAngle) {
          // Physically reached n too low to tip it over: lean against it without clipping.
          b.rest = Math.min(b.rest, b.angle);
          continue;
        }
        b.rest = Math.min(b.rest, restAngle(d));
        const nf = n.forward(b.tile);
        this.push(n, Math.abs(nf) < 0.06 ? 0 : -nf < 0 ? -1 : 1);

        // A crosswise block at a real intersection passes the impulse to the aligned continuation behind it.
        if (Math.abs(Math.cos(n.tile.yaw - b.tile.yaw)) < 0.38) {
          const along = b.forward(n.tile) * b.sign;
          for (const out of n.neighbors) {
            if (out.state !== 'upright') continue;
            if (Math.abs(Math.cos(out.tile.yaw - b.tile.yaw)) < 0.75) continue;
            if (Math.abs(b.right(out.tile)) > DOMINO_WIDTH * 0.6) continue;
            const stepForward = b.sign * b.forward(out.tile) - along;
            if (stepForward > 0.25 && stepForward < 0.75 && distance(n.tile, out.tile) < 0.78) {
              this.push(out, Math.cos(out.tile.yaw - b.tile.yaw) * b.sign >= 0 ? 1 : -1);
            }
          }
        }
      }

      if (b.angle >= b.rest) {
        b.angle = b.rest;
        b.state = 'fallen';
        b.speed = 0;
        this.active.delete(b);
      }
    }
  }

  hasActive(): boolean {
    return this.active.size > 0;
  }

  hasAnyFallenOrFalling(): boolean {
    return this.bodies.some((b) => b.state !== 'upright');
  }

  hasAnyUpright(): boolean {
    return this.bodies.some((b) => b.state === 'upright');
  }

  reset(): void {
    this.active.clear();
    for (const b of this.bodies) {
      b.state = 'upright';
      b.angle = 0;
      b.speed = 0;
      b.sign = 1;
      b.rest = Math.PI / 2;
    }
  }
}
