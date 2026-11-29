import { craniumSdf } from '../../../head/headSdf';
import type { ScalpPoint } from '../../../head/scalp';
import type { BraidRow, CardLayer, HairColor, Vec3 } from '../../style';

/** Deep, cool black-brown. */
export const BLACK: HairColor = { melanin: 0.96, redness: 0.0, grey: 0 };
export const SOFT_BLACK: HairColor = { melanin: 0.93, redness: 0.03, grey: 0 };

/** Middle of the head, for round shapes. */
export const HEAD_CENTRE: Vec3 = [0, 0.012, -0.008];

/**
 * Coil cards stacked through the depth of the hair: an afro is a volume, so layers sit
 * at a third, two thirds and the full height, each rising off the scalp and then lying
 * along the hair's surface. Cards flare towards the tip, because the surface they cover
 * is much larger than the scalp they grow from.
 */
export function coilLayers(o: { density?: number; width?: number; scatter?: number; flyaways?: number } = {}): CardLayer[] {
  const d = o.density ?? 1, w = o.width ?? 1, sc = o.scatter ?? 1;
  const mk = (name: string, density: number, width: number, rootHeight: number, lengthScale: number, liftScale: number, strips: CardLayer['strips'], maxLod: number): CardLayer => ({
    name, density: density * d, width: width * w, rootHeight, lengthScale, lengthJitter: 0.14, strips, scatter: 1.1 * sc, twist: 0.9, liftScale, maxLod,
  });
  return [
    mk('base', 0.6, 0.015, 0.0008, 0.5, 0.4, [['base', 'curly']], 3),
    mk('mid', 0.8, 0.013, 0.0026, 0.78, 0.72, [['curly']], 3),
    mk('top', 1.0, 0.012, 0.0042, 1.0, 1.0, [['top', 'curly'], ['curly']], 3),
    mk('flyaway', 0.22 * (o.flyaways ?? 1), 0.008, 0.005, 1.07, 1.08, [['curly']], 1),
  ];
}

/** Round the head at constant height: hair that travels this way stays on the surface of a rounded shape. */
export function around(sp: ScalpPoint, out: Vec3, lean = 0): Vec3 {
  const l = Math.hypot(sp.x, sp.z) || 1;
  out[0] = -sp.z / l;
  out[1] = lean;
  out[2] = sp.x / l;
  return out;
}

/** How far a sphere of radius r about `c` stands off the scalp at a point (m, never negative). */
export function sphereHeight(sp: ScalpPoint, c: Vec3, rx: number, ry = rx, rz = rx): number {
  const dx = sp.x - c[0], dy = sp.y - c[1], dz = sp.z - c[2];
  const l = Math.hypot(dx, dy, dz) || 1;
  // Radius of the ellipsoid along this direction.
  const r = 1 / Math.hypot(dx / l / rx, dy / l / ry, dz / l / rz);
  return Math.max(0, r - l);
}

/** The point of the reference head's surface in a direction from its centre. */
export function onHead(dir: Vec3, lift = 0): Vec3 {
  const l = Math.hypot(dir[0], dir[1], dir[2]) || 1;
  const d: Vec3 = [dir[0] / l, dir[1] / l, dir[2] / l];
  let t = 0.03;
  for (let i = 0; i < 60; i++) {
    const s = craniumSdf(HEAD_CENTRE[0] + d[0] * t, HEAD_CENTRE[1] + d[1] * t, HEAD_CENTRE[2] + d[2] * t);
    if (s > -1e-4) break;
    t += Math.max(-s * 0.9, 2e-4);
  }
  t += lift;
  return [HEAD_CENTRE[0] + d[0] * t, HEAD_CENTRE[1] + d[1] * t, HEAD_CENTRE[2] + d[2] * t];
}

/** Straight-back cornrow rows over the top of the head, mirrored: [x at the front, x over the crown, x at the back]. */
export function straightBacks(xs: Array<[number, number, number]>, width: number, extra: Partial<BraidRow> = {}): BraidRow[] {
  return xs.flatMap(([f, c, b]) => {
    const row = (s: number): BraidRow => ({ xFront: s * f, xCrown: s * c, xBack: s * b, width, ...extra });
    return f === 0 ? [row(1)] : [row(1), row(-1)];
  });
}
