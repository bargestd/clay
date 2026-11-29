import type { HairColor } from '../hair/style';
import { noise3 } from '../math/noise';
import { smoothstep } from '../math/scalar';

/**
 * Where hair can grow on the head, and the coordinates styles use to describe a
 * haircut. The hairline, the sideburns and the ears are data (a ScalpConfig) that the
 * editor reshapes; styles query any point (a card vertex, a guide sample, a texel of
 * the scalp map) through scalpPoint().
 *
 * The hairline is a free-form curve on the head, drawn in (azimuth, height): control
 * points run from the middle of the forehead round to the nape and may go anywhere
 * (azimuth need not increase, so edges can be vertical or overhang). The signed
 * distance to it is baked onto a grid, so a query is one bilinear lookup.
 */

/** A hairline control point: [|azimuth| (0 = mid forehead, π = nape), height y (m), corner (1 = sharp)]. */
export type HairlineKnot = [number, number] | [number, number, number];

export interface HairlineShape {
  /** Control points of the character's left side (+x), from mid forehead to the nape; mirrored unless `left` is set. */
  knots: HairlineKnot[];
  /** Control points of the other side (−x) when the hairline is not symmetric. */
  left?: HairlineKnot[];
  /** Raises (+) or lowers (−) the front hairline, fading out by the temples (m). */
  forehead: number;
  /** Recession at the temple corners (m, + = deeper). */
  temples: number;
  /** Widow's peak: how far the middle of the hairline dips (m). */
  peak: number;
  /** Raises (+) or lowers (−) the nape line (m). */
  nape: number;
  /** Width of the soft edge (m): ~0.002 is a crisp lineup, ~0.015 a soft natural edge. */
  softness: number;
  /** How far a natural edge wanders (m); 0 for a razor-straight line. */
  irregular?: number;
  /** Older files: sideburn length offset (m). Folded into the sideburn shape on load. */
  sideburns?: number;
}

/** The strip of hair in front of each ear. */
export interface SideburnShape {
  /** How far it reaches below the top of the ear (m); 0 = none. */
  length: number;
  /** Width in front of the ear (m). */
  width: number;
  /** 0..1: how much it narrows towards the bottom. */
  taper: number;
  /** Slant of the bottom edge (radians, + = lower at the front: pointed). */
  angle: number;
  /** Height over which it fades out at the bottom (m); 0 = a blunt edge. */
  fade: number;
  /** Hair density, 0..1. */
  fullness: number;
  /** How far above the top of the ear its front edge starts, where it meets the temple (m; default 14 mm). */
  top?: number;
  /** Its back edge, moved forward (+) or back (−) from just in front of the ear (m; default 0). */
  back?: number;
  /** Length of its hair (m); 0 leaves it as the hairstyle cuts it. */
  hairLength: number;
  /** The hair coils (tightly curled hair) instead of growing straight. */
  coil: boolean;
  /** How much the hair curls when it coils, 0..1. */
  curliness: number;
  /** Width of a curl (m). */
  coilSize: number;
  /** Frizz, 0..1: sleek and of one mind .. kinked and unruly. */
  frizz: number;
  /** Relaxed, 0..2: straightened by relaxer or heat. */
  relax: number;
  /** A colour of its own; absent, it takes the hair's. */
  color?: HairColor;
}

/** A corner of the sideburn that can be dragged on the head. */
export type SideburnCorner = 'top' | 'front' | 'back';

/** The region around each ear kept clear of hair (mirrored to both sides). */
export interface EarPlacement {
  /** Centre of the ear (m). */
  y: number;
  z: number;
  /** Half-height and half-depth of the cleared ellipse (m). */
  height: number;
  depth: number;
  /** Tilt of the ellipse, radians (+ = top leans back). */
  tilt: number;
  /** Points closer than this to the mid-plane (|x|, m) are never cleared. */
  inner: number;
}

export interface ScalpConfig {
  hairline: HairlineShape;
  ears: EarPlacement;
  sideburns: SideburnShape;
}

/** From the temple point round the ear to the nape (shared by every preset). */
const TAIL: HairlineKnot[] = [[0.95, 0.024], [1.13, 0.006], [1.5, -0.012], [1.95, -0.05], [2.4, -0.074], [Math.PI, -0.088]];

const shape = (front: HairlineKnot[], o: Partial<HairlineShape> = {}, tail: HairlineKnot[] = TAIL): HairlineShape => ({
  knots: [...front, ...tail], forehead: 0, temples: 0, peak: 0, nape: 0, softness: 0.01, irregular: 0.0012, ...o,
});

/** Front hairline shapes of the M / rectangular / wave / round classification. */
const FRONTS: Record<string, { name: string; front: HairlineKnot[]; tail?: HairlineKnot[] }> = {
  round: { name: 'Round', front: [[0, 0.066], [0.3, 0.064], [0.55, 0.058], [0.76, 0.046]] },
  rect: { name: 'Rectangular', front: [[0, 0.0645], [0.3, 0.0645], [0.52, 0.0635], [0.63, 0.061, 1], [0.72, 0.043]] },
  m: { name: 'M-shaped', front: [[0, 0.062], [0.14, 0.0635], [0.38, 0.071], [0.55, 0.0745], [0.69, 0.067], [0.82, 0.045]] },
  wave: {
    name: 'Wave',
    front: [[0, 0.0635], [0.1, 0.0668], [0.2, 0.0622], [0.31, 0.066], [0.42, 0.0605], [0.53, 0.0638], [0.64, 0.0555], [0.78, 0.045]],
  },
};
const LEVELS: Array<[string, string, number]> = [['low', 'low', -0.009], ['mid', 'middle', 0], ['high', 'high', 0.012]];

const LINEUP_TAIL: HairlineKnot[] = [[0.76, 0.0215], [0.95, 0.016], [1.13, 0.005], [1.5, -0.012], [1.95, -0.05], [2.4, -0.074], [Math.PI, -0.088]];

/** Hairline presets. Each is a complete shape; sliders and points then adjust it. */
export const HAIRLINE_PRESETS: Record<string, { name: string; group: string; shape: HairlineShape }> = {
  natural: { name: 'Natural', group: 'Natural', shape: shape(FRONTS.round.front) },
  juvenile: { name: 'Juvenile (low, rounded)', group: 'Natural', shape: shape(FRONTS.round.front, { forehead: -0.008, temples: -0.007, softness: 0.012 }) },
  mature: { name: 'Mature (temple recession)', group: 'Natural', shape: shape(FRONTS.round.front, { forehead: 0.003, temples: 0.01 }) },
  receding: { name: 'Receding', group: 'Natural', shape: shape(FRONTS.m.front, { forehead: 0.012, temples: 0.012, peak: 0.004, softness: 0.013 }) },
  widowsPeak: { name: "Widow's peak", group: 'Natural', shape: shape(FRONTS.round.front, { peak: 0.012, temples: 0.006, softness: 0.007 }) },
  ...Object.fromEntries(
    Object.entries(FRONTS).flatMap(([id, f]) =>
      LEVELS.map(([lv, label, forehead]) => [
        `${id}-${lv}`,
        { name: `${f.name}, ${label}`, group: 'Shape × height', shape: shape(f.front, { forehead }, f.tail) },
      ]),
    ),
  ),
  lineup: {
    name: 'Lineup (square)', group: 'Barbered',
    shape: shape([[0, 0.063], [0.5, 0.063], [0.62, 0.0625, 1], [0.66, 0.034]], { softness: 0.002, irregular: 0 }, LINEUP_TAIL),
  },
  lineupRound: {
    name: 'Lineup (rounded corners)', group: 'Barbered',
    shape: shape([[0, 0.063], [0.46, 0.063], [0.6, 0.059], [0.67, 0.04]], { softness: 0.002, irregular: 0 }, LINEUP_TAIL),
  },
  lineupPeak: {
    name: 'Lineup with a point', group: 'Barbered',
    shape: shape([[0, 0.058, 1], [0.12, 0.064], [0.5, 0.064], [0.62, 0.0635, 1], [0.66, 0.034]], { softness: 0.002, irregular: 0 }, LINEUP_TAIL),
  },
};

const NATURAL = HAIRLINE_PRESETS.natural.shape;

export const DEFAULT_EARS: EarPlacement = { y: -0.023, z: -0.025, height: 0.032, depth: 0.024, tilt: 0, inner: 0.045 };
/** Where a sideburn's front edge starts above the ear when the shape does not say (m). */
const SIDEBURN_TOP = 0.014;
export const DEFAULT_SIDEBURNS: SideburnShape = {
  length: 0.047, width: 0.026, taper: 0.25, angle: 0, fade: 0.006, fullness: 1,
  hairLength: 0, coil: false, curliness: 1, coilSize: 0.003, frizz: 0.5, relax: 0,
};

/** What belongs to the sideburn's hair itself rather than to its shape: a change of style leaves these as they are. */
const SIDEBURN_NATURE = ['hairLength', 'coil', 'curliness', 'coilSize', 'frizz', 'relax'] as const;

/** A sideburn style, keeping the hair's own nature (its length, curl and relaxing) from `current`. */
export function sideburnPreset(id: string, current: SideburnShape): SideburnShape {
  const out = { ...DEFAULT_SIDEBURNS, ...(SIDEBURN_PRESETS[id] ?? SIDEBURN_PRESETS.classic).shape };
  for (const k of SIDEBURN_NATURE) (out as unknown as Record<string, unknown>)[k] = current[k];
  if (current.color) out.color = { ...current.color };
  return out;
}

const plainSideburn = (o: SideburnShape) => {
  const c = { ...DEFAULT_SIDEBURNS, ...o } as unknown as Record<string, unknown>;
  for (const k of SIDEBURN_NATURE) c[k] = 0;
  delete c.color;
  return JSON.stringify(c);
};

/** The sideburn style in use, if the sideburn is exactly one of them (whatever its hair's nature). */
export function sideburnPresetOf(sb: SideburnShape): string | null {
  const key = plainSideburn(sb);
  return Object.keys(SIDEBURN_PRESETS).find((id) => plainSideburn(SIDEBURN_PRESETS[id].shape) === key) ?? null;
}

/** A saved sideburn style of one's own, keeping the hair's nature from `current`. */
export function sideburnStyle(data: object, current: SideburnShape): SideburnShape {
  const out = { ...DEFAULT_SIDEBURNS, ...(data as Partial<SideburnShape>) };
  for (const k of SIDEBURN_NATURE) (out as unknown as Record<string, unknown>)[k] = current[k];
  if (current.color) out.color = { ...current.color };
  else delete out.color;
  return out;
}

/** Whether the sideburns are exactly a saved style (whatever their hair's nature). */
export function isSideburnStyle(data: object, sb: SideburnShape): boolean {
  return plainSideburn(data as SideburnShape) === plainSideburn(sb);
}

/**
 * True if the sideburns have hair of their own (a length, a curl, or relaxing set on them):
 * they are then drawn strand by strand as a part of their own, not as the hairstyle cuts them.
 */
export function sideburnsOwnHair(sb: SideburnShape = config.sideburns): boolean {
  return sb.hairLength > 0 || sb.coil || sb.relax > 0 || !!sb.color;
}

/** Sideburn styles. */
export const SIDEBURN_PRESETS: Record<string, { name: string; shape: SideburnShape }> = {
  classic: { name: 'Classic', shape: DEFAULT_SIDEBURNS },
  none: { name: 'None', shape: { ...DEFAULT_SIDEBURNS, length: 0 } },
  short: { name: 'Short', shape: { ...DEFAULT_SIDEBURNS, length: 0.022, fade: 0.003 } },
  long: { name: 'Long', shape: { ...DEFAULT_SIDEBURNS, length: 0.068, width: 0.024, taper: 0.15 } },
  pointed: { name: 'Pointed', shape: { ...DEFAULT_SIDEBURNS, length: 0.05, angle: 0.5, taper: 0.5, fade: 0.002 } },
  slim: { name: 'Slim', shape: { ...DEFAULT_SIDEBURNS, length: 0.05, width: 0.013, taper: 0.1, fade: 0.003 } },
  wide: { name: 'Wide', shape: { ...DEFAULT_SIDEBURNS, length: 0.056, width: 0.038, taper: 0 } },
  faded: { name: 'Faded', shape: { ...DEFAULT_SIDEBURNS, length: 0.05, fade: 0.032, fullness: 0.75 } },
  flared: { name: 'To the jaw', shape: { ...DEFAULT_SIDEBURNS, length: 0.09, width: 0.03, taper: -0.3, fade: 0.008 } },
};

export const DEFAULT_SCALP: ScalpConfig = { hairline: NATURAL, ears: DEFAULT_EARS, sideburns: DEFAULT_SIDEBURNS };

const cloneKnots = (k: HairlineKnot[]) => k.map((p) => p.slice() as HairlineKnot);

export function cloneHairline(h: HairlineShape): HairlineShape {
  const out: HairlineShape = { ...h, knots: cloneKnots(h.knots) };
  if (h.left) out.left = cloneKnots(h.left);
  return out;
}

export function cloneScalpConfig(c: ScalpConfig): ScalpConfig {
  return { hairline: cloneHairline(c.hairline), ears: { ...c.ears }, sideburns: { ...DEFAULT_SIDEBURNS, ...c.sideburns } };
}

/** Fills in what older saved configurations lack. */
export function normalizeScalpConfig(c: Partial<ScalpConfig> | undefined): ScalpConfig {
  const hairline = cloneHairline({ ...NATURAL, ...c?.hairline, knots: c?.hairline?.knots?.length ? c.hairline.knots : NATURAL.knots });
  const sideburns = { ...DEFAULT_SIDEBURNS, ...c?.sideburns };
  // Before sideburns were a shape of their own they were a dip of the hairline plus an offset.
  if (hairline.sideburns && !c?.sideburns) sideburns.length = Math.max(0, sideburns.length + hairline.sideburns);
  delete hairline.sideburns;
  return { hairline, ears: { ...DEFAULT_EARS, ...c?.ears }, sideburns };
}

const gauss = (x: number, c: number, w: number) => Math.exp(-(((x - c) / w) ** 2));

/** The sliders' contribution to the hairline height at |azimuth| a. */
export function hairlineModifiers(h: HairlineShape, a: number): number {
  return (
    h.forehead * (1 - smoothstep(0.55, 1.0, a)) +
    h.temples * gauss(a, 0.72, 0.17) -
    h.peak * gauss(a, 0, 0.11) +
    h.nape * smoothstep(1.85, 2.5, a)
  );
}

// ----- the curve

/** Metres per radian of azimuth used to lay the control points out for the spline. */
const AZ_SCALE = 0.085;

/**
 * A smooth curve through the control points (centripetal Catmull–Rom, which neither
 * overshoots nor loops), with sharp turns at corner points. Returns [azimuth, y] pairs
 * including the sliders' offsets. `other` is the opposite side, for a smooth join at
 * the middle of the forehead.
 */
export function hairlineCurve(h: HairlineShape, side: 1 | -1 = 1): Float32Array {
  const own = side < 0 && h.left ? h.left : h.knots;
  const other = h.left ? (side < 0 ? h.knots : h.left) : own;
  const n = own.length;
  const P = (i: number): [number, number] => {
    if (i < 0) return [-other[Math.min(other.length - 1, 1)][0] * AZ_SCALE, other[Math.min(other.length - 1, 1)][1]];
    if (i >= n) return [(2 * Math.PI - other[Math.max(0, other.length - 2)][0]) * AZ_SCALE, other[Math.max(0, other.length - 2)][1]];
    return [(i === 0 ? 0 : i === n - 1 ? Math.PI : own[i][0]) * AZ_SCALE, own[i][1]];
  };
  const corner = (i: number) => i > 0 && i < n - 1 && own[i][2] === 1;
  const out: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    const p1 = P(i), p2 = P(i + 1);
    // A corner point ends the curve's memory: the tangent there points at the neighbour.
    const p0 = corner(i) ? [2 * p1[0] - p2[0], 2 * p1[1] - p2[1]] : P(i - 1);
    const p3 = corner(i + 1) ? [2 * p2[0] - p1[0], 2 * p2[1] - p1[1]] : P(i + 2);
    const gap = (a: number[], b: number[]) => Math.max(1e-5, Math.sqrt(Math.hypot(b[0] - a[0], b[1] - a[1])));
    const t0 = 0, t1 = t0 + gap(p0, p1), t2 = t1 + gap(p1, p2), t3 = t2 + gap(p2, p3);
    const steps = Math.min(28, Math.max(4, Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / 0.003)));
    for (let s = i === 0 ? 0 : 1; s <= steps; s++) {
      const t = t1 + ((t2 - t1) * s) / steps;
      for (let a = 0; a < 2; a++) {
        const A1 = ((t1 - t) * p0[a] + (t - t0) * p1[a]) / (t1 - t0);
        const A2 = ((t2 - t) * p1[a] + (t - t1) * p2[a]) / (t2 - t1);
        const A3 = ((t3 - t) * p2[a] + (t - t2) * p3[a]) / (t3 - t2);
        const B1 = ((t2 - t) * A1 + (t - t0) * A2) / (t2 - t0);
        const B2 = ((t3 - t) * A2 + (t - t1) * A3) / (t3 - t1);
        out.push(((t2 - t) * B1 + (t - t1) * B2) / (t2 - t1));
      }
    }
  }
  const curve = new Float32Array(out.length);
  for (let i = 0; i < out.length; i += 2) {
    const az = Math.min(Math.PI, Math.max(0, out[i] / AZ_SCALE));
    curve[i] = az;
    curve[i + 1] = out[i + 1] + hairlineModifiers(h, az);
  }
  curve[0] = 0;
  curve[curve.length - 2] = Math.PI;
  return curve;
}

// ----- signed distance grid

const GA = 256, GY = 232;
const Y0 = -0.125, Y1 = 0.106;
const BAND = 0.032;
const TABLE_SIZE = GA - 1;

/** A point of the reference head at (azimuth, y): only used to measure distances along the head. */
function metricPoint(az: number, y: number, out: Float32Array, o: number) {
  const s = Math.sin(az), c = Math.cos(az);
  const rz = c >= 0 ? 0.092 : 0.1;
  const e = 1 / Math.sqrt((s / 0.074) ** 2 + (c / rz) ** 2);
  const t = (y - 0.005) / 0.112;
  const r = e * Math.max(0.6, Math.sqrt(Math.max(0, 1 - t * t)));
  out[o] = r * s;
  out[o + 1] = y;
  out[o + 2] = r * c;
}

let gridPoints: Float32Array | null = null;
function gridPositions(): Float32Array {
  if (gridPoints) return gridPoints;
  gridPoints = new Float32Array(GA * GY * 3);
  for (let j = 0; j < GY; j++) {
    for (let i = 0; i < GA; i++) metricPoint((i / (GA - 1)) * Math.PI, Y0 + (j / (GY - 1)) * (Y1 - Y0), gridPoints, (i + j * GA) * 3);
  }
  return gridPoints;
}

/** Signed distance to one side's hairline (metres, positive where hair grows), on an (azimuth, y) grid. */
class HairlineGrid {
  readonly d = new Float32Array(GA * GY);
  /** Height of the hairline's upper boundary per column (for hairlineY). */
  readonly top = new Float32Array(GA);

  build(curve: Float32Array) {
    const Q = gridPositions();
    const d = this.d;
    d.fill(BAND);
    const n = curve.length / 2;
    const P = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) metricPoint(curve[i * 2], curve[i * 2 + 1], P, i * 3);
    const dAz = Math.PI / (GA - 1), dY = (Y1 - Y0) / (GY - 1);
    for (let s = 0; s < n - 1; s++) {
      const a0 = curve[s * 2], y0 = curve[s * 2 + 1], a1 = curve[s * 2 + 2], y1 = curve[s * 2 + 3];
      const ax = P[s * 3], ay = P[s * 3 + 1], az = P[s * 3 + 2];
      const bx = P[s * 3 + 3] - ax, by = P[s * 3 + 4] - ay, bz = P[s * 3 + 5] - az;
      const bb = bx * bx + by * by + bz * bz || 1e-12;
      // Columns are narrower in metres low on the head; widen the box accordingly.
      const r = Math.max(0.04, Math.hypot(ax, az) * 0.85);
      const cols = Math.ceil(BAND / (r * dAz)), rows = Math.ceil(BAND / dY);
      const i0 = Math.max(0, Math.floor(Math.min(a0, a1) / dAz) - cols), i1 = Math.min(GA - 1, Math.ceil(Math.max(a0, a1) / dAz) + cols);
      const j0 = Math.max(0, Math.floor((Math.min(y0, y1) - Y0) / dY) - rows), j1 = Math.min(GY - 1, Math.ceil((Math.max(y0, y1) - Y0) / dY) + rows);
      for (let j = j0; j <= j1; j++) {
        for (let i = i0; i <= i1; i++) {
          const o = i + j * GA, q = o * 3;
          const px = Q[q] - ax, py = Q[q + 1] - ay, pz = Q[q + 2] - az;
          const t = Math.max(0, Math.min(1, (px * bx + py * by + pz * bz) / bb));
          const ex = px - bx * t, ey = py - by * t, ez = pz - bz * t;
          const dist = Math.sqrt(ex * ex + ey * ey + ez * ez);
          if (dist < d[o]) d[o] = dist;
        }
      }
    }
    // Sign: hair grows above the curve. Going down a column, every crossing flips it.
    const cross: number[] = [];
    for (let i = 0; i < GA; i++) {
      const a = Math.min(Math.PI - 1e-6, i * dAz);
      cross.length = 0;
      for (let s = 0; s < n - 1; s++) {
        const a0 = curve[s * 2], a1 = curve[s * 2 + 2];
        if ((a0 <= a && a < a1) || (a1 <= a && a < a0)) cross.push(curve[s * 2 + 1] + ((curve[s * 2 + 3] - curve[s * 2 + 1]) * (a - a0)) / (a1 - a0));
      }
      cross.sort((p, q) => q - p);
      this.top[i] = cross.length ? cross[0] : Y0;
      let k = 0, inside = true;
      for (let j = GY - 1; j >= 0; j--) {
        const y = Y0 + j * dY;
        while (k < cross.length && cross[k] > y) {
          inside = !inside;
          k++;
        }
        if (!inside) d[i + j * GA] = -d[i + j * GA];
      }
    }
  }

  sample(az: number, y: number): number {
    const fa = Math.min(GA - 1.001, (az / Math.PI) * (GA - 1));
    const fy = Math.min(GY - 1.001, Math.max(0, ((y - Y0) / (Y1 - Y0)) * (GY - 1)));
    const i = fa | 0, j = fy | 0, u = fa - i, v = fy - j;
    const d = this.d, o = i + j * GA;
    const a = d[o] + (d[o + 1] - d[o]) * u, b = d[o + GA] + (d[o + GA + 1] - d[o + GA]) * u;
    return a + (b - a) * v;
  }

  topAt(az: number): number {
    const f = Math.min(TABLE_SIZE - 0.001, (az / Math.PI) * TABLE_SIZE);
    const i = f | 0;
    return this.top[i] + (this.top[i + 1] - this.top[i]) * (f - i);
  }
}

// ----- the active configuration

const gridRight = new HairlineGrid();
let gridLeft = gridRight;
let gridLeftOwn: HairlineGrid | null = null;
let config: ScalpConfig = cloneScalpConfig(DEFAULT_SCALP);
let earCos = 1, earSin = 0, soft = 0.01, softSb = 0.004, irregular = 0;
let sbTop = 0, sbEar = 0, sbBottom = 0, sbBack = 0, sbFront = 0, sbSlant = 0, sbOn = false;
let revision = 0;
/** The last point scalpPoint() was asked for, and its answer. */
let memo: ScalpPoint | null = null, memoX = 0, memoY = 0, memoZ = 0;

/** Install a scalp configuration for every later scalpPoint() / hairlineY() / earClearance() call. */
export function setScalpConfig(c: ScalpConfig) {
  config = normalizeScalpConfig(c);
  const h = config.hairline;
  gridRight.build(hairlineCurve(h, 1));
  if (h.left) {
    gridLeftOwn ??= new HairlineGrid();
    gridLeftOwn.build(hairlineCurve(h, -1));
    gridLeft = gridLeftOwn;
  } else gridLeft = gridRight;
  const e = config.ears;
  earCos = Math.cos(e.tilt);
  earSin = Math.sin(e.tilt);
  soft = Math.max(0.0005, h.softness);
  softSb = Math.min(soft, 0.004);
  irregular = Math.max(0, h.irregular ?? 0);
  const sb = config.sideburns;
  sbOn = sb.length > 0.001 && sb.width > 0.001;
  sbEar = e.y + e.height;
  sbTop = sbEar + (sb.top ?? SIDEBURN_TOP);
  sbBottom = sbEar - sb.length;
  sbBack = e.z + e.depth * 0.3 + (sb.back ?? 0);
  sbFront = e.z + e.depth * 0.95 + sb.width;
  sbSlant = Math.tan(sb.angle);
  revision++;
  memo = null;
}

/**
 * The sideburn's three corners as [z, y] on the side of the head: where its front edge
 * meets the temple, and the front and back ends of its bottom edge.
 */
export function sideburnCorners(c: ScalpConfig): Record<SideburnCorner, [number, number]> {
  const e = c.ears, sb = c.sideburns;
  const ear = e.y + e.height;
  const back = e.z + e.depth * 0.3 + (sb.back ?? 0);
  const front = e.z + e.depth * 0.95 + sb.width;
  const frontLow = front - sb.taper * sb.width;
  // The bottom edge slants about the middle of the sideburn's foot.
  const drop = (Math.tan(sb.angle) * (frontLow - back)) / 2;
  return { top: [front, ear + (sb.top ?? SIDEBURN_TOP)], front: [frontLow, ear - sb.length - drop], back: [back, ear - sb.length + drop] };
}

/** Move one corner of the sideburn to [z, y]: the shape's numbers follow, the other two corners stay. */
export function moveSideburnCorner(c: ScalpConfig, corner: SideburnCorner, z: number, y: number) {
  const e = c.ears, sb = c.sideburns;
  const ear = e.y + e.height;
  const at = sideburnCorners(c);
  at[corner] = [z, y];
  // Keep it a sideburn: in front of the ear, some width, its foot below its top.
  const back0 = e.z + e.depth * 0.3, front0 = e.z + e.depth * 0.95;
  const zBack = Math.min(back0 + 0.02, Math.max(back0 - 0.02, at.back[0]));
  const zTop = Math.max(front0 + 0.004, Math.max(zBack + 0.008, at.top[0]));
  const zFront = Math.max(zBack + 0.004, at.front[0]);
  sb.back = zBack - back0;
  sb.width = Math.min(0.06, zTop - front0);
  sb.top = Math.min(0.045, Math.max(0, at.top[1] - ear));
  sb.taper = Math.min(1, Math.max(-1, (front0 + sb.width - zFront) / sb.width));
  const yFront = Math.min(ear - 0.002, at.front[1]), yBack = Math.min(ear - 0.002, at.back[1]);
  sb.angle = Math.min(0.9, Math.max(-0.9, Math.atan2(yBack - yFront, zFront - zBack)));
  sb.length = Math.min(0.11, Math.max(0.002, ear - (yFront + yBack) / 2));
}

export function scalpConfig(): ScalpConfig {
  return cloneScalpConfig(config);
}

/** How much the hair's density wanders along the outline, in units of the soft edge (for the shaders). */
export function edgeUnevenness(): number {
  return irregular / soft;
}

/** The installed configuration itself, for hot paths. Do not modify it. */
export function activeScalp(): Readonly<ScalpConfig> {
  return config;
}

/** Increments whenever the configuration changes. */
export function scalpRevision(): number {
  return revision;
}

setScalpConfig(DEFAULT_SCALP);

/** Height (y, metres) of the hairline at an azimuth (0 = middle of the forehead, ±π = nape). */
export function hairlineY(azimuth: number): number {
  return (azimuth < 0 ? gridLeft : gridRight).topAt(Math.min(Math.PI, Math.abs(azimuth)));
}

/** 0 on and around the ears, 1 elsewhere. */
export function earClearance(x: number, y: number, z: number, margin = 0.003): number {
  return smoothstep(0, 1, earEdge(x, y, z, margin));
}

/** Position relative to the ear zone: 0 at its rim, 1 where hair is at full density again. */
function earEdge(x: number, y: number, z: number, margin: number): number {
  const e = config.ears;
  if (Math.abs(x) < e.inner) return 2;
  const dy = y - e.y, dz = z - e.z;
  const u = (dy * earCos + dz * earSin) / (e.height + margin);
  const v = (dz * earCos - dy * earSin) / (e.depth + margin);
  return (Math.sqrt(u * u + v * v) - 1) / 0.12;
}

export interface ScalpPoint {
  /** Position on (or near) the scalp. */
  x: number;
  y: number;
  z: number;
  /** atan2(x, z): 0 at the front, +π/2 on the character's left, ±π at the back. */
  azimuth: number;
  /** Distance inside the hair's outline, metres (negative outside it). */
  aboveHairline: number;
  /** Hair density at this point, 0..1, including the soft hairline, the sideburn's fullness and ear clearance. */
  density: number;
  /** The outline as a soft edge: density is smoothstep(−0.2, 0.8, edge) before fullness. */
  edge: number;
  /** 1 inside the sideburn (below the top of the ear), 0 on the scalp. */
  sideburn: number;
  /** Length multiplier: 1, falling to 0 at the bottom of a faded sideburn. */
  trim: number;
  /** Density multiplier apart from the edge: 1, less in a thinned sideburn. */
  fullness: number;
  /** 0 on the sides (|x| large), 1 on the top of the head. */
  top: number;
  /** 1 at the front hairline, falling to 0 by the crown. */
  front: number;
  /** 1 at the back of the head, 0 at the front. */
  back: number;
}

export function scalpPoint(x: number, y: number, z: number): ScalpPoint {
  // Asked for the same point again (a style's functions each ask in turn): the same answer. (Nothing changes a ScalpPoint.)
  if (memo && x === memoX && y === memoY && z === memoZ) return memo;
  memoX = x;
  memoY = y;
  memoZ = z;
  const azimuth = Math.atan2(x, z);
  const az = Math.abs(azimuth);
  let d = (x < 0 ? gridLeft : gridRight).sample(az, y);
  let edge = d / soft;
  let sideburn = 0, trim = 1, full = 1;
  if (sbOn && y < sbTop + 0.01 && y > sbBottom - 0.03 && Math.abs(x) > 0.035 && z > sbBack - 0.01 && z < sbFront + 0.02) {
    const sb = config.sideburns;
    const down = Math.min(1, Math.max(0, (sbEar - y) / sb.length));
    const front = sbFront - sb.taper * sb.width * down;
    const bottom = sbBottom - sbSlant * (z - (sbBack + front) * 0.5);
    const ds = Math.min(z - sbBack, front - z, y - bottom, sbTop - y);
    const es = ds / softSb;
    if (es > edge) {
      // Inside the sideburn rather than the scalp's own outline.
      const w = smoothstep(-0.2, 0.8, es) * (1 - smoothstep(-0.2, 0.8, edge));
      sideburn = w;
      const ramp = sb.fade > 1e-4 ? smoothstep(0, sb.fade, y - bottom) : 1;
      trim = 1 - w * (1 - ramp);
      full = 1 - w * (1 - sb.fullness * (0.35 + 0.65 * ramp));
      edge = es;
      d = Math.max(d, ds);
    }
  }
  edge = Math.min(edge, earEdge(x, y, z, 0.003) - 0.2);
  // The outline itself is a smooth line. A natural edge is uneven in how thickly hair
  // grows along it, not in where the line runs: the unevenness only thins the density.
  // (Only where it can change the density: further in the hair is full whatever the noise says, further out there is none.)
  const sway = irregular / soft;
  const uneven = sway > 0 && edge > Math.max(-1, -0.2 - sway) && edge < Math.min(2, 0.8 + sway) ? sway * noise3(x * 320, y * 320, z * 320, 7) : 0;
  return (memo = {
    x, y, z, azimuth, aboveHairline: d, edge, sideburn, trim, fullness: full,
    density: smoothstep(-0.2, 0.8, edge + uneven) * full,
    top: smoothstep(0.035, 0.085, y),
    front: smoothstep(0.0, 0.09, z) * smoothstep(-0.02, 0.05, y),
    back: smoothstep(0.02, -0.07, z),
  });
}

/** Crown whorl: the point hair radiates from at the top-back of the head. */
export const CROWN = [0.012, 0.094, -0.045] as const;
