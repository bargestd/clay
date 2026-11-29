import { hairCollisionSdf } from '../head/headSdf';
import { scalpPoint, type ScalpPoint } from '../head/scalp';
import { noise3 } from '../math/noise';
import { hash2, type Random } from '../math/random';
import { smoothstep } from '../math/scalar';
import type { GuideCurl } from './settings';
import type { CardLayer, HairStyle, Vec3 } from './style';
import { restAt, shoulderShare, supportAt, swingProfile, type SwingProfile } from './swing';
import { NECK_ABOVE, neckShare } from '../head/neck';

/** A grown guide strand: one per card. Points are spaced evenly along the strand. */
export interface Guide {
  /** xyz per point, root first. */
  points: Float32Array;
  /** Outward head normal at each point (orients the card so it lies in its layer). */
  normals: Float32Array;
  length: number;
  root: ScalpPoint;
  layer: number;
  /** Coarsest LOD that keeps this guide (0..3). */
  lod: number;
  random: number;
  /** Height of the root above the scalp (the layer's), metres: the floor for collisions. */
  rootHeight: number;
  /** Length as grown, before any grooming (the card's strip is chosen from it). */
  baseLength: number;
  /** A rope's section of the scalp: the middles of its sides, for the hair gathered in to its root. */
  knot?: { corners: Vec3[] };
  /** The guide was curled into a helix or wave: its card needs more rows to follow it. */
  curled?: boolean;
  /** Grooming: card width multiplier, extra roll about the strand (radians), removed. */
  widthScale?: number;
  roll?: number;
  hidden?: boolean;
  /** The guide holds its place whatever gravity does (a bun's wrap, a puff's coil). */
  fixed?: boolean;
  /** The guide hangs free of the head from its first point (a ponytail's hair): nothing holds it up. */
  loose?: boolean;
}

const sdf = hairCollisionSdf;

/** Normalized gradient with the 4-tap tetrahedron stencil. */
export function collisionNormal(x: number, y: number, z: number, out: Vec3, h = 3e-4): Vec3 {
  const a = sdf(x + h, y - h, z - h);
  const b = sdf(x - h, y - h, z + h);
  const c = sdf(x - h, y + h, z - h);
  const d = sdf(x + h, y + h, z + h);
  const gx = a - b - c + d, gy = -a - b + c + d, gz = -a + b - c + d;
  const l = Math.hypot(gx, gy, gz) || 1;
  out[0] = gx / l;
  out[1] = gy / l;
  out[2] = gz / l;
  return out;
}

function projectTangent(v: Vec3, n: Vec3): Vec3 {
  const d = v[0] * n[0] + v[1] * n[1] + v[2] * n[2];
  v[0] -= n[0] * d;
  v[1] -= n[1] * d;
  v[2] -= n[2] * d;
  return normalize(v);
}

function normalize(v: Vec3): Vec3 {
  const l = Math.hypot(v[0], v[1], v[2]);
  if (l > 1e-9) {
    v[0] /= l;
    v[1] /= l;
    v[2] /= l;
  }
  return v;
}

/** Rotate v about unit axis k by angle a (Rodrigues). */
function rotate(v: Vec3, k: Vec3, a: number): Vec3 {
  const c = Math.cos(a), s = Math.sin(a);
  const d = (k[0] * v[0] + k[1] * v[1] + k[2] * v[2]) * (1 - c);
  const x = v[0] * c + (k[1] * v[2] - k[2] * v[1]) * s + k[0] * d;
  const y = v[1] * c + (k[2] * v[0] - k[0] * v[2]) * s + k[1] * d;
  const z = v[2] * c + (k[0] * v[1] - k[1] * v[0]) * s + k[2] * d;
  v[0] = x;
  v[1] = y;
  v[2] = z;
  return v;
}

const STEP = 0.0025;

/**
 * How a guide gives way to gravity when the head turns (see swing.ts): hanging free from
 * its root, and with the head holding it up wherever it lies on top of it. `hold`: the
 * hold length of its hair (m).
 */
export function guideSwing(guide: Pick<Guide, 'points' | 'normals' | 'loose'>, hold: number): { free: SwingProfile; held: SwingProfile; rest: Float32Array } {
  const p = guide.points, n = p.length / 3;
  const free = swingProfile(p, hold);
  const rest = looseRest(shoulderRest(p, 0, guide.normals), free);
  if (guide.loose) return { free, held: free, rest };
  const support = new Float32Array(n);
  for (let i = 0; i < n; i++) support[i] = supportAt(sdf(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]), guide.normals[i * 3 + 1]);
  return { free, held: swingProfile(p, hold, 0, support), rest };
}

/**
 * Only hair that hangs rests on the shoulders: hair stiff enough to hold its own shape
 * there goes with the head (and is pushed aside by a shoulder that turns in under it).
 * `rest`: a strand's shares (shoulderRest), scaled here by how freely each point hangs.
 */
export function looseRest(rest: Float32Array, swing: SwingProfile): Float32Array {
  for (let i = 0; i < rest.length; i++) if (rest[i] > 0) rest[i] *= Math.min(1, swing.turn[i] / 0.3);
  return rest;
}

/**
 * How far each point of a strand stays with the shoulders when the head turns on them
 * (hair/swing.ts: shoulderShare), from where the strand lies on the head and the shoulders.
 * `points`: xyz per point, root first. `from`: the first point free to move. `normals`: the
 * head's outward direction at each point (worked out here where not given).
 */
export function shoulderRest(points: ArrayLike<number>, from = 0, normals?: ArrayLike<number>): Float32Array {
  const n = Math.floor(points.length / 3);
  // (Most hair never comes down to the neck.)
  let low = false;
  for (let i = 0; i < n && !low; i++) low = points[i * 3 + 1] < NECK_ABOVE;
  if (!low) return new Float32Array(n);
  const resting = new Float32Array(n), onHead = new Float32Array(n);
  const at: Vec3 = [0, 0, 0], nrm: Vec3 = [0, 0, 0];
  for (let i = 0; i < n; i++) {
    at[0] = points[i * 3];
    at[1] = points[i * 3 + 1];
    at[2] = points[i * 3 + 2];
    const d = sdf(at[0], at[1], at[2]), share = neckShare(at);
    if (share === 0) {
      onHead[i] = d < 0.02 ? 1 : 0;
      continue;
    }
    if (d >= 0.07) continue;
    const up = normals ? normals[i * 3 + 1] : collisionNormal(at[0], at[1], at[2], nrm)[1];
    resting[i] = restAt(d, up, share);
  }
  return shoulderShare(points, resting, onHead, from);
}

/**
 * Grows one guide from a root on the scalp. The strand travels along the style's
 * direction field (combing), projected onto the head, while a spring holds it at a
 * target height above the scalp: it rises to its volume over the first part of the
 * strand, then holds or settles towards the tip. Gravity bends it down, low-frequency
 * noise keeps neighbours from running parallel, and the collision field keeps every
 * layer at or above its own height so layers stack instead of interpenetrating.
 */
export function growGuide(
  style: HairStyle,
  layer: CardLayer,
  layerIndex: number,
  root: Vec3,
  rng: Random,
): Guide | null {
  const sp = scalpPoint(root[0], root[1], root[2]);
  const length = style.length(sp) * layer.lengthScale * (1 + rng.gauss() * layer.lengthJitter);
  if (!(length > 0.004)) return null;
  // Nothing grows out of a razor line or a hard part.
  if (style.cutEdge && style.cutEdge(root[0], root[1], root[2]) < 0.3) return null;

  const g = style.growth;
  const steps = Math.min(64, Math.max(4, Math.ceil(length / STEP)));
  const ds = length / steps;
  const n: Vec3 = [0, 0, 0];
  collisionNormal(root[0], root[1], root[2], n);

  const rootDir = projectTangent(style.direction(sp, [0, 0, 0]), n);
  rotate(rootDir, n, rng.gauss() * layer.scatter);
  const lift = Math.min(1, Math.max(0, style.lift(sp) * layer.liftScale * (1 + rng.gauss() * 0.12)));
  const volume = Math.min(lift * g.volume, length * (g.stand ?? 0.45));

  const points = new Float32Array((steps + 1) * 3);
  const normals = new Float32Array((steps + 1) * 3);
  const p: Vec3 = [root[0] + n[0] * layer.rootHeight, root[1] + n[1] * layer.rootHeight, root[2] + n[2] * layer.rootHeight];
  points.set(p, 0);
  normals.set(n, 0);

  const d: Vec3 = [rootDir[0], rootDir[1], rootDir[2]];
  const field: Vec3 = [0, 0, 0];
  const desired: Vec3 = [0, 0, 0];
  const raw: Vec3 = [0, 0, 0];
  const seed = rng.int(1 << 20);
  const flick = g.tipFlick * rng.range(0.4, 1.3);
  const turn = 1 - Math.exp(-ds / 0.008);
  const rise = Math.max(0.05, g.rise);

  for (let k = 1; k <= steps; k++) {
    const t = k / steps;
    collisionNormal(p[0], p[1], p[2], n);
    // Combing: the root direction gives way to the field as the strand grows.
    style.direction(scalpPoint(p[0], p[1], p[2]), field);
    projectTangent(field, n);
    const f = g.fieldFollow * smoothstep(0, 0.6, t);
    desired[0] = rootDir[0] * (1 - f) + field[0] * f;
    desired[1] = rootDir[1] * (1 - f) + field[1] * f;
    desired[2] = rootDir[2] * (1 - f) + field[2] * f;
    normalize(desired);
    // Below the hang line long hair leaves the head and falls freely, except in front of
    // the face (below the brows), where it stays on the head and is steered aside.
    let free = 0;
    if (g.hang !== undefined) {
      const face = smoothstep(0.0, 0.03, p[2]) * (1 - smoothstep(0.045, 0.072, Math.abs(p[0]))) * smoothstep(0.03, 0.005, p[1]);
      free = smoothstep(g.hang + 0.01, g.hang - 0.03, p[1]) * (1 - face);
      desired[0] += (p[0] >= 0 ? 1 : -1) * face * 2.5;
      desired[2] -= face * 1.5;
    }
    // Gravity and wander are tangential nudges; height is handled by the spring below.
    desired[1] -= g.gravity * t + free * 1.4;
    if (g.wander > 0) {
      const q = g.wanderFreq;
      desired[0] += g.wander * noise3(p[0] * q, p[1] * q, p[2] * q, seed);
      desired[1] += g.wander * noise3(p[0] * q, p[1] * q, p[2] * q, seed + 17) * 0.5;
      desired[2] += g.wander * noise3(p[0] * q, p[1] * q, p[2] * q, seed + 31);
    }
    if (free < 1) {
      raw[0] = desired[0];
      raw[1] = desired[1];
      raw[2] = desired[2];
      projectTangent(desired, n);
      for (let a = 0; a < 3; a++) desired[a] += (raw[a] - desired[a]) * free;
    }
    d[0] += (desired[0] - d[0]) * turn;
    d[1] += (desired[1] - d[1]) * turn;
    d[2] += (desired[2] - d[2]) * turn;
    const h0 = sdf(p[0], p[1], p[2]);
    if (free <= 0) projectTangent(d, n);
    else {
      // Free hair keeps its direction, but never heads into the head near the surface.
      const dn = d[0] * n[0] + d[1] * n[1] + d[2] * n[2];
      const near = 1 - smoothstep(0.002, 0.01, h0);
      const k = dn < 0 ? Math.max(1 - free, near) : 1 - free;
      d[0] -= n[0] * dn * k;
      d[1] -= n[1] * dn * k;
      d[2] -= n[2] * dn * k;
      normalize(d);
    }

    // Target height: rise to the volume, then hold (liftHold) or settle; tips may flick.
    const up = smoothstep(0, rise, t);
    const settle = 1 - (1 - g.liftHold) * smoothstep(rise, 1, t);
    const target = layer.rootHeight * (1 - 0.3 * t) + volume * up * settle + flick * smoothstep(0.65, 1, t);
    // Step along the surface and towards the target height at once (free hair just falls).
    const dh = (target - h0) * Math.min(1, g.follow * 0.9 + 0.1) * (1 - free);
    const climb = Math.max(-ds * 0.95, Math.min(ds * 0.95, dh));
    const along = Math.sqrt(Math.max(0, ds * ds - climb * climb));
    p[0] += d[0] * along + n[0] * climb;
    p[1] += d[1] * along + n[1] * climb;
    p[2] += d[2] * along + n[2] * climb;

    // Never inside the head, never below the layer.
    const minH = layer.rootHeight * (1 - 0.35 * t) + 0.0006;
    const h = sdf(p[0], p[1], p[2]);
    if (h < minH) {
      p[0] += n[0] * (minH - h);
      p[1] += n[1] * (minH - h);
      p[2] += n[2] * (minH - h);
    }
    points.set(p, k * 3);
    normals.set(n, k * 3);
  }

  // Blunt cuts: trim where the strand first crosses a cut plane.
  let end = steps;
  if (g.cuts) {
    const jitter = rng.gauss();
    search: for (let k = Math.ceil(steps * 0.2); k <= steps; k++) {
      const x = points[k * 3], y = points[k * 3 + 1], z = points[k * 3 + 2];
      for (const c of g.cuts) {
        if (c.zMin !== undefined && z < c.zMin) continue;
        if (c.zMax !== undefined && z > c.zMax) continue;
        const line = c.y + (c.tilt ?? 0) * z + (c.side ?? 0) * x + jitter * (c.jitter ?? 0.0015);
        if (c.above ? y > line : y < line) {
          end = k;
          break search;
        }
      }
    }
  }
  if (end < 2) return null;
  // Re-space points evenly: the height spring and collisions change segment lengths.
  const r = resample(points.subarray(0, (end + 1) * 3), normals.subarray(0, (end + 1) * 3), Math.max(2, end));
  if (r.length < 0.004) return null;
  const random = rng.next();
  const curled = !!style.guideCurl && r.length > 0.012;
  if (curled) curlGuide(r.points, r.normals, r.length, style.guideCurl!, root, rng, layer.rootHeight);
  return { ...r, root: sp, layer: layerIndex, lod: 0, random, rootHeight: layer.rootHeight, baseLength: r.length, curled };
}

/**
 * Curls a grown guide around its own path: a helix for curls and coils, a flat S-wave
 * for wavy hair. Strands rooted in the same lock share a phase and a handedness, so
 * neighbouring cards nest into one ringlet instead of fighting each other.
 */
export function curlGuide(points: Float32Array, normals: Float32Array, length: number, c: GuideCurl, root: Vec3, rng: Random, rootHeight: number) {
  const n = points.length / 3;
  if (n < 4) return;
  const cell = Math.max(0.002, c.clump);
  const lock = hash2(hash2(Math.floor(root[0] / cell), Math.floor(root[1] / cell)), Math.floor(root[2] / cell));
  const phase = (lock / 4294967296) * Math.PI * 2 + rng.gauss() * 0.4;
  const hand = lock & 1 ? 1 : -1;
  const seg = length / (n - 1);
  // The guide has a fixed number of points: never ask for more than a turn per five of them.
  const pitch = Math.max(c.pitch, seg * 5);
  const ramp = Math.max(0.004, Math.min(0.025, length * 0.3));
  const src = points.slice();
  const t: Vec3 = [0, 0, 0], nn: Vec3 = [0, 0, 0];
  for (let k = 1; k < n; k++) {
    const i0 = Math.max(0, k - 1) * 3, i1 = Math.min(n - 1, k + 1) * 3;
    t[0] = src[i1] - src[i0];
    t[1] = src[i1 + 1] - src[i0 + 1];
    t[2] = src[i1 + 2] - src[i0 + 2];
    normalize(t);
    nn[0] = normals[k * 3];
    nn[1] = normals[k * 3 + 1];
    nn[2] = normals[k * 3 + 2];
    const d = nn[0] * t[0] + nn[1] * t[1] + nn[2] * t[2];
    nn[0] -= t[0] * d;
    nn[1] -= t[1] * d;
    nn[2] -= t[2] * d;
    if (Math.hypot(nn[0], nn[1], nn[2]) < 0.05) {
      // Strand runs along the head normal: any perpendicular will do.
      const ax = Math.abs(t[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
      nn[0] = ax[1] * t[2] - ax[2] * t[1];
      nn[1] = ax[2] * t[0] - ax[0] * t[2];
      nn[2] = ax[0] * t[1] - ax[1] * t[0];
    }
    normalize(nn);
    const bx = t[1] * nn[2] - t[2] * nn[1], by = t[2] * nn[0] - t[0] * nn[2], bz = t[0] * nn[1] - t[1] * nn[0];
    const s = k * seg;
    const th = phase + (hand * 2 * Math.PI * s) / pitch;
    const r = c.radius * smoothstep(0, ramp, s);
    const cn = Math.cos(th) * (1 - c.flat) * r, sb = Math.sin(th) * r;
    let x = src[k * 3] + nn[0] * cn + bx * sb, y = src[k * 3 + 1] + nn[1] * cn + by * sb, z = src[k * 3 + 2] + nn[2] * cn + bz * sb;
    const minH = rootHeight * (1 - 0.35 * (k / (n - 1))) + 0.0006;
    const h = sdf(x, y, z);
    if (h < minH) {
      collisionNormal(x, y, z, nn);
      x += nn[0] * (minH - h);
      y += nn[1] * (minH - h);
      z += nn[2] * (minH - h);
    }
    points[k * 3] = x;
    points[k * 3 + 1] = y;
    points[k * 3 + 2] = z;
  }
}

/** Even arc-length resampling of a polyline (and its per-point normals). */
export function resample(points: Float32Array, normals: Float32Array, segments: number) {
  const n = points.length / 3;
  const cum = new Float32Array(n);
  for (let i = 1; i < n; i++) {
    cum[i] = cum[i - 1] + Math.hypot(
      points[i * 3] - points[i * 3 - 3],
      points[i * 3 + 1] - points[i * 3 - 2],
      points[i * 3 + 2] - points[i * 3 - 1],
    );
  }
  const total = cum[n - 1];
  const outP = new Float32Array((segments + 1) * 3);
  const outN = new Float32Array((segments + 1) * 3);
  let j = 0;
  for (let s = 0; s <= segments; s++) {
    const target = (total * s) / segments;
    while (j < n - 2 && cum[j + 1] < target) j++;
    const span = cum[j + 1] - cum[j] || 1;
    const t = Math.min(1, Math.max(0, (target - cum[j]) / span));
    for (let a = 0; a < 3; a++) {
      outP[s * 3 + a] = points[j * 3 + a] + (points[(j + 1) * 3 + a] - points[j * 3 + a]) * t;
      outN[s * 3 + a] = normals[j * 3 + a] + (normals[(j + 1) * 3 + a] - normals[j * 3 + a]) * t;
    }
    const l = Math.hypot(outN[s * 3], outN[s * 3 + 1], outN[s * 3 + 2]) || 1;
    outN[s * 3] /= l;
    outN[s * 3 + 1] /= l;
    outN[s * 3 + 2] /= l;
  }
  return { points: outP, normals: outN, length: total };
}
