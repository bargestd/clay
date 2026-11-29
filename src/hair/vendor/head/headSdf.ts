/**
 * Distance to the head, for hair.
 *
 * Units are metres. +Y is up, +Z is forward (the face looks down +Z), +X is the
 * character's left. The origin sits near the centre of the cranium, so the top of
 * the head is at y ≈ 0.10 and the chin at y ≈ -0.13.
 *
 * Hair collides with the real head mesh: scripts/bake-head.ts bakes its signed
 * distance onto a grid (public/assets/head_sdf.bin), which is installed here with
 * setHeadField before any hair is generated. The same field drives collision while
 * guide strands grow and the "height above scalp" used for layering and occlusion.
 *
 * craniumSdf is the analytic reference skull the hairstyles were designed on. The
 * bake fits imported heads to it, so styles, the hairline and the crown land in the
 * same places on any head.
 */
import type { SdfGrid } from './sdfGrid';

export type Sdf = (x: number, y: number, z: number) => number;

let field: SdfGrid | null = null;

/** Installs the baked head distance field that hair collides with. */
export function setHeadField(grid: SdfGrid) {
  field = grid;
}

export function headField(): SdfGrid {
  if (!field) throw new Error('head distance field not loaded: call setHeadField first');
  return field;
}

/** Signed distance to the head surface (negative inside), from the baked field. */
export function hairCollisionSdf(x: number, y: number, z: number): number {
  if (!field) throw new Error('head distance field not loaded: call setHeadField first');
  return field.sample(x, y, z);
}

function sdEllipsoid(x: number, y: number, z: number, rx: number, ry: number, rz: number): number {
  const ax = x / rx, ay = y / ry, az = z / rz;
  const k0 = Math.sqrt(ax * ax + ay * ay + az * az);
  const bx = x / (rx * rx), by = y / (ry * ry), bz = z / (rz * rz);
  const k1 = Math.sqrt(bx * bx + by * by + bz * bz);
  if (k1 < 1e-12) return -Math.min(rx, ry, rz);
  return (k0 * (k0 - 1)) / k1;
}

function smin(a: number, b: number, k: number): number {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
}

function smax(a: number, b: number, k: number): number {
  return -smin(-a, -b, k);
}

function sstep(e0: number, e1: number, v: number): number {
  const t = Math.min(1, Math.max(0, (v - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
}

/** Reference skull (cranium only, no facial features) that imported heads are fitted to. */
export function craniumSdf(x: number, y: number, z: number): number {
  // Narrow the skull towards the temples and widen the parietal region behind the ears.
  const temple = 1 - 0.13 * sstep(-0.01, 0.085, z) * sstep(-0.06, 0.04, y);
  const parietal = 1 + 0.04 * sstep(0.02, -0.06, z) * sstep(-0.02, 0.05, y);
  const qx = x / (temple * parietal);
  let d = sdEllipsoid(qx, y - 0.008, z + 0.008, 0.0728, 0.094, 0.098);
  // Occipital bulge at the back.
  d = smin(d, sdEllipsoid(qx, y + 0.012, z + 0.045, 0.066, 0.07, 0.065), 0.03);
  // Flatten the sides a touch above the ears.
  d = smax(d, Math.abs(x) - 0.0765, 0.02);
  return d;
}
