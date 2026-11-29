import { hairCollisionSdf } from '../head/headSdf';
import type { OriginParams, SectionParams } from './settings';
import type { Vec3 } from './style';

/**
 * Parted sections. Braids, twists and locs are made by parting the scalp into a
 * grid of sections and gathering each section's hair into one rope, so the roots
 * sit in rows with clean lines of scalp between them, each rope rising from the
 * middle of its own box.
 *
 * The grid is laid out on a cube around the head (each face cut into n × n cells,
 * measured by angle so cells are the same size everywhere and lines carry on from
 * face to face): square boxes over the top, down the sides and round the back. The
 * cube's top points at the style's start point, so moving that moves the parting.
 */

const CENTRE: Vec3 = [0, 0.008, -0.008];
/** Radius of the head the cell size is measured on (m). */
const RADIUS = 0.095;
const QUARTER = Math.PI / 4;

/** Which axes of each cube face are "across" (a) and "up" (b): faces are +x −x +y −y +z −z. */
const FACE_AXES: Array<[number, number, number]> = [[0, 2, 1], [0, 2, 1], [1, 0, 2], [1, 0, 2], [2, 0, 1], [2, 0, 1]];

export interface SectionSample {
  /** Cell id (unique per section); −1 where the layout has no cells. */
  id: number;
  /** Distance to the nearest part line (m). */
  edge: number;
  /** About where the middle of the section is, at this point's distance from the head's centre. */
  cx: number;
  cy: number;
  cz: number;
}

export const emptySection = (): SectionSample => ({ id: -1, edge: 1, cx: 0, cy: 0, cz: 0 });

export class SectionGrid {
  /** Cells per cube face, along each side. */
  readonly n: number;
  /** Size of a cell on the head (m). */
  readonly cell: number;
  private readonly sx: number;
  private readonly cx: number;
  private readonly sz: number;
  private readonly cz: number;
  private readonly brick: boolean;
  private readonly diamond: boolean;
  private centreCache: Array<{ id: number; point: Vec3; corners: Vec3[] }> | null = null;

  constructor(readonly params: SectionParams, origin: OriginParams) {
    this.diamond = params.pattern === 'diamond';
    this.brick = params.pattern === 'brick';
    const size = Math.max(0.006, params.size) * (this.diamond ? Math.SQRT1_2 : 1);
    this.n = Math.max(2, Math.round((RADIUS * Math.PI * 0.5) / size));
    this.cell = (RADIUS * Math.PI * 0.5) / this.n;
    // Tilt the cube so its top faces the start point.
    const pitch = origin.z / RADIUS, roll = -origin.x / RADIUS;
    this.sx = Math.sin(pitch);
    this.cx = Math.cos(pitch);
    this.sz = Math.sin(roll);
    this.cz = Math.cos(roll);
  }

  /** World direction → the cube's frame (the inverse of out()). */
  private into(w: Vec3): Vec3 {
    const y1 = w[1] * this.cx + w[2] * this.sx, z1 = -w[1] * this.sx + w[2] * this.cx;
    return [w[0] * this.cz + y1 * this.sz, -w[0] * this.sz + y1 * this.cz, z1];
  }

  /** The cube's frame → world: a roll about z, then a pitch about x. */
  private out(d: Vec3): Vec3 {
    const x1 = d[0] * this.cz - d[1] * this.sz, y1 = d[0] * this.sz + d[1] * this.cz;
    return [x1, y1 * this.cx - d[2] * this.sx, y1 * this.sx + d[2] * this.cx];
  }

  /** Face and face coordinates (−1..1, equal steps of angle) of a direction in the cube's frame. */
  private face(d: Vec3): [number, number, number] {
    const ax = Math.abs(d[0]), ay = Math.abs(d[1]), az = Math.abs(d[2]);
    const f = ax >= ay && ax >= az ? (d[0] > 0 ? 0 : 1) : ay >= az ? (d[1] > 0 ? 2 : 3) : d[2] > 0 ? 4 : 5;
    const [m, a, b] = FACE_AXES[f];
    const w = Math.abs(d[m]) || 1e-9;
    return [f, Math.atan(d[a] / w) / QUARTER, Math.atan(d[b] / w) / QUARTER];
  }

  /** Cell coordinates within a face: column, row and position in the cell (0..1 each). */
  private cellOf(u: number, v: number): [number, number, number, number] {
    let p = (u + 1) * 0.5 * this.n, q = (v + 1) * 0.5 * this.n;
    if (this.diamond) {
      const r = (p + q) * 0.5, t = (p - q) * 0.5 + this.n;
      p = r;
      q = t;
    }
    const j = Math.floor(q);
    // Bricks: every other row slides half a cell along.
    if (this.brick && (j & 1) === 1) p += 0.5;
    const i = Math.floor(p);
    return [i, j, p - i, q - j];
  }

  /** Face coordinates of the middle of cell (i, j): the inverse of cellOf(). */
  private middle(i: number, j: number): [number, number] {
    let p = i + 0.5 - (this.brick && (j & 1) === 1 ? 0.5 : 0), q = j + 0.5;
    if (this.diamond) {
      const r = p, t = q - this.n;
      p = r + t;
      q = r - t;
    }
    return [(p / this.n) * 2 - 1, (q / this.n) * 2 - 1];
  }

  private direction(f: number, u: number, v: number): Vec3 {
    const [m, a, b] = FACE_AXES[f];
    const d: Vec3 = [0, 0, 0];
    d[m] = f === 0 || f === 2 || f === 4 ? 1 : -1;
    d[a] = Math.tan(u * QUARTER);
    d[b] = Math.tan(v * QUARTER);
    return d;
  }

  /** The section a scalp point belongs to, how far it is from the nearest part line, and roughly where the section's middle is. */
  at(x: number, y: number, z: number, out: SectionSample): SectionSample {
    const px = x - CENTRE[0], py = y - CENTRE[1], pz = z - CENTRE[2];
    const [f, u, v] = this.face(this.into([px, py, pz]));
    const [i, j, fu, fv] = this.cellOf(u, v);
    out.id = (f * 64 + j) * 64 + i + 4096;
    out.edge = Math.min(fu, 1 - fu, fv, 1 - fv) * this.cell * (this.diamond ? Math.SQRT2 : 1);
    const [cu, cv] = this.middle(i, j);
    const c = this.out(this.direction(f, cu, cv));
    const k = Math.hypot(px, py, pz) / (Math.hypot(c[0], c[1], c[2]) || 1);
    out.cx = CENTRE[0] + c[0] * k;
    out.cy = CENTRE[1] + c[1] * k;
    out.cz = CENTRE[2] + c[2] * k;
    return out;
  }

  /** The point of the head's surface in a direction (cube frame) from the middle of the head. */
  private surface(dir: Vec3): Vec3 | null {
    const w = this.out(dir);
    const l = Math.hypot(w[0], w[1], w[2]) || 1;
    let t = 0.03;
    for (let s = 0; s < 80 && t < 0.3; s++) {
      const dist = hairCollisionSdf(CENTRE[0] + (w[0] / l) * t, CENTRE[1] + (w[1] / l) * t, CENTRE[2] + (w[2] / l) * t);
      if (dist > -1.5e-4) return [CENTRE[0] + (w[0] / l) * t, CENTRE[1] + (w[1] / l) * t, CENTRE[2] + (w[2] / l) * t];
      t += Math.max(-dist * 0.9, 3e-4);
    }
    return null;
  }

  /** Every whole section over the upper head: its middle on the scalp and the middles of its four sides. */
  cells(): Array<{ id: number; point: Vec3; corners: Vec3[] }> {
    if (this.centreCache) return this.centreCache;
    const out: Array<{ id: number; point: Vec3; corners: Vec3[] }> = [];
    const n = this.n, span = this.diamond ? 2 * n : n;
    // A cell cut short by the edge of its face is too thin to hold a rope.
    const limit = 1 - 0.55 / n;
    const h = (this.diamond ? 1.3 : 0.92) / n;
    for (const f of [0, 1, 2, 4, 5]) {
      for (let j = 0; j < span; j++) {
        for (let i = -1; i <= span; i++) {
          const [u, v] = this.middle(i, j);
          if (Math.abs(u) > limit || Math.abs(v) > limit) continue;
          const point = this.surface(this.direction(f, u, v));
          if (!point) continue;
          const corners: Vec3[] = [];
          const steps: Array<[number, number]> = this.diamond ? [[h, h], [-h, -h], [h, -h], [-h, h]].map(([a, b]) => [a * 0.5, b * 0.5]) : [[h, 0], [-h, 0], [0, h], [0, -h]];
          for (const [du, dv] of steps) {
            const c = this.surface(this.direction(f, Math.max(-1, Math.min(1, u + du)), Math.max(-1, Math.min(1, v + dv))));
            if (c) corners.push(c);
          }
          out.push({ id: (f * 64 + j) * 64 + i + 4096, point, corners });
        }
      }
    }
    this.centreCache = out;
    return out;
  }
}

const grids = new Map<string, SectionGrid>();

/** The grid for a parting and a start point (kept, since the scalp map asks for it per texel). */
export function sectionGrid(params: SectionParams, origin: OriginParams): SectionGrid {
  const key = `${params.size.toFixed(5)}|${params.pattern}|${origin.x.toFixed(4)}|${origin.z.toFixed(4)}`;
  let g = grids.get(key);
  if (!g) {
    g = new SectionGrid(params, origin);
    if (grids.size > 12) grids.clear();
    grids.set(key, g);
  }
  return g;
}
