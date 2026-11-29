import type { ScalpPoint } from '../head/scalp';
import { noise3 } from '../math/noise';
import type { Vec3 } from './style';

/**
 * Coily hair as a mass. Afro-textured hair is not a fall of separate strands: each
 * strand is a tight coil a few millimetres across, and together they lock into a
 * dense, matte volume with a soft, fuzzy outline. It is drawn that way here: an
 * opaque, lumpy surface standing off the scalp (the body of the hair), with fur
 * shells of coiling strands growing out of it (the surface you see and its halo).
 * Cards are for hair that hangs; this is for hair that stands.
 */
export interface MassParams {
  /** How far the hair stands off the scalp at a point, to its tips (m). */
  height(sp: ScalpPoint): number;
  /** Length of the coiling strands on its surface (m). */
  shell: number;
  /** Unevenness of the surface, 0..1: an afro picked out smooth, or left in clumps. */
  lumps?: number;
  /** Clumps of coils laid over the surface, per cm² of scalp (default 3.4; 0 for a brushed, even surface). */
  tufts?: number;
  /** Above a fade, how far the sides lean out as they rise (m per m of height; default 0.2, 0 = straight up). */
  flare?: number;
}

/** Size of the lumps in a hair mass (m). */
export const LUMP_SIZE = 0.026;

/**
 * Height of the body of a mass above a scalp point, with its lumps. `lump` (−1..1) is
 * returned through `out` for shading: hollows are darker.
 */
export function massBody(height: number, x: number, y: number, z: number, lumps: number, seed: number, out?: { lump: number }): number {
  if (height <= 0) return 0;
  const lump = lumpNoise(x, y, z, LUMP_SIZE, seed) * 2 * lumps;
  if (out) out.lump = lump;
  return Math.max(0, height * (1 + 0.32 * lump * Math.min(1, height / 0.012)));
}

/** A separate ball of coily hair: a puff, a pom, the bulb of a bun. */
export interface MassBall {
  centre: Vec3;
  radius: Vec3;
  /** Length of the coiling strands on its surface (m). */
  shell: number;
  lumps?: number;
  /** Subdivision level of the sphere (default 3: 1280 triangles). */
  detail?: number;
}

/** Smooth lumps in −0.5..0.5, with features about `size` metres across. */
export function lumpNoise(x: number, y: number, z: number, size: number, seed = 0): number {
  const k = 1 / size;
  return 0.3 * noise3(x * k, y * k, z * k, seed) + 0.2 * noise3(x * k * 2.1, y * k * 2.1, z * k * 2.1, seed + 7);
}

export interface MeshData {
  positions: Float32Array;
  normals: Float32Array;
  indices: Uint32Array;
}

const spheres = new Map<number, { positions: Float32Array; indices: Uint32Array }>();

/** A unit icosphere, subdivided `detail` times (20·4^detail triangles). */
export function icosphere(detail: number): { positions: Float32Array; indices: Uint32Array } {
  const hit = spheres.get(detail);
  if (hit) return hit;
  const t = (1 + Math.sqrt(5)) / 2;
  let pos: number[] = [-1, t, 0, 1, t, 0, -1, -t, 0, 1, -t, 0, 0, -1, t, 0, 1, t, 0, -1, -t, 0, 1, -t, t, 0, -1, t, 0, 1, -t, 0, -1, -t, 0, 1];
  let idx: number[] = [0, 11, 5, 0, 5, 1, 0, 1, 7, 0, 7, 10, 0, 10, 11, 1, 5, 9, 5, 11, 4, 11, 10, 2, 10, 7, 6, 7, 1, 8, 3, 9, 4, 3, 4, 2, 3, 2, 6, 3, 6, 8, 3, 8, 9, 4, 9, 5, 2, 4, 11, 6, 2, 10, 8, 6, 7, 9, 8, 1];
  const unit = () => {
    for (let i = 0; i < pos.length; i += 3) {
      const l = Math.hypot(pos[i], pos[i + 1], pos[i + 2]);
      pos[i] /= l;
      pos[i + 1] /= l;
      pos[i + 2] /= l;
    }
  };
  unit();
  for (let d = 0; d < detail; d++) {
    const mids = new Map<number, number>();
    const mid = (a: number, b: number) => {
      const key = a < b ? a * 1e6 + b : b * 1e6 + a;
      let m = mids.get(key);
      if (m === undefined) {
        m = pos.length / 3;
        pos.push((pos[a * 3] + pos[b * 3]) / 2, (pos[a * 3 + 1] + pos[b * 3 + 1]) / 2, (pos[a * 3 + 2] + pos[b * 3 + 2]) / 2);
        mids.set(key, m);
      }
      return m;
    };
    const next: number[] = [];
    for (let i = 0; i < idx.length; i += 3) {
      const a = idx[i], b = idx[i + 1], c = idx[i + 2];
      const ab = mid(a, b), bc = mid(b, c), ca = mid(c, a);
      next.push(a, ab, ca, b, bc, ab, c, ca, bc, ab, bc, ca);
    }
    idx = next;
    unit();
  }
  const out = { positions: new Float32Array(pos), indices: new Uint32Array(idx) };
  spheres.set(detail, out);
  return out;
}

/** Area-weighted vertex normals of a triangle mesh. */
export function vertexNormals(positions: Float32Array, indices: ArrayLike<number>): Float32Array {
  const n = new Float32Array(positions.length);
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i] * 3, b = indices[i + 1] * 3, c = indices[i + 2] * 3;
    const ux = positions[b] - positions[a], uy = positions[b + 1] - positions[a + 1], uz = positions[b + 2] - positions[a + 2];
    const vx = positions[c] - positions[a], vy = positions[c + 1] - positions[a + 1], vz = positions[c + 2] - positions[a + 2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
    for (const o of [a, b, c]) {
      n[o] += x;
      n[o + 1] += y;
      n[o + 2] += z;
    }
  }
  for (let i = 0; i < n.length; i += 3) {
    const l = Math.hypot(n[i], n[i + 1], n[i + 2]) || 1;
    n[i] /= l;
    n[i + 1] /= l;
    n[i + 2] /= l;
  }
  return n;
}

/** The point of a ball's lumpy surface in a direction (unit vector) from its centre. */
export function ballPoint(b: MassBall, x: number, y: number, z: number, seed: number, out: Vec3): Vec3 {
  const r = Math.max(b.radius[0], b.radius[1], b.radius[2]);
  const k = 1 + (b.lumps ?? 0.5) * 0.64 * lumpNoise(x * r, y * r, z * r, r * 0.45, seed);
  out[0] = b.centre[0] + x * b.radius[0] * k;
  out[1] = b.centre[1] + y * b.radius[1] * k;
  out[2] = b.centre[2] + z * b.radius[2] * k;
  return out;
}

/** A ball of coily hair: an ellipsoid with a lumpy surface. */
export function buildBall(b: MassBall, seed = 0): MeshData {
  const s = icosphere(b.detail ?? 3);
  const positions = new Float32Array(s.positions.length);
  const p: Vec3 = [0, 0, 0];
  for (let i = 0; i < positions.length; i += 3) {
    ballPoint(b, s.positions[i], s.positions[i + 1], s.positions[i + 2], seed, p);
    positions.set(p, i);
  }
  return { positions, normals: vertexNormals(positions, s.indices), indices: s.indices };
}
