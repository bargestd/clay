// The models of what lives under the water (species.ts), made once in the place worker as plain arrays: each plant
// kind at three levels of detail and each fish at two, the same plant on every level (the same blades, branches or
// shape, fewer of them and coarser; the far level a few broad pieces with the near one's outline), so the dithered
// fade between two levels cannot be seen as a change of plant. One model a kind, drawn instanced: a placement is its
// position, turn, size, stretch, phase and colour (species.ts SEA_INST). In metres, Y up, a plant standing on y = 0 at
// unit height (its size scales it), a rock formation a unit long, a fish nose to +x at unit length.
// Each vertex: position, normal (bytes), colour (bytes, multiplied by the placement's colour), and four bytes: how far
// the surge moves it (0 at the root to 1 at a tip; for a fish its place along its body), the phase of its own blade or
// branch (a fish: how far its body swings there, in fifths of its length), its roughness and its metalness. A fish's
// vertices also say where round its body they are (0 the back, 1 the belly) and whether they are a fin's, for the
// marks its fragment shader draws (a tuna's golden band, a mackerel's bars, a marlin's stripes, a shark's gill slits).
// The four rocks are made in Rust, in steps (wasm/accra-sea/src/reefrock.rs, since 23 Dec 2026): `rockLevels` hands them over.
import * as THREE from 'three';
import init, { ReefRock } from '../../wasm/sea/accra_sea.js';
import { FISH, PLANTS } from './species';

export interface SeaMesh {
  pos: Float32Array; nrm: Int8Array; col: Uint8Array; ext: Uint8Array; idx: Uint16Array;
  /** a fish's: where round its body (0 back .. 255 belly) and fin (255) or eye (128) or body (0), per vertex */
  body?: Uint8Array;
  /** triangles; the box's top (m, at unit size) for the bounds */
  tris: number; top: number;
}
/** every plant kind's levels ([kind][level]) and every fish's */
export interface SeaModels { plants: SeaMesh[][]; fish: SeaMesh[][]; bytes: number }

export type V3 = [number, number, number];
export const lin = (hex: number): V3 => { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; };
export const mix3 = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const sc3 = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const smooth = (a: number, b: number, x: number) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };

export function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** a mesh being made: vertices and triangles, packed at the end (also the rivers' plants: src/render/fountain/riverModels.ts) */
export class Mesh {
  readonly p: number[] = []; readonly n: number[] = []; readonly c: number[] = []; readonly e: number[] = []; readonly i: number[] = [];
  /** a fish's (round its body, part): none for a plant */
  readonly b: number[] = [];
  /** a vertex; its normal may be left at zero and made from the faces (normals()) */
  v(p: V3, n: V3, c: V3, flex: number, phase: number, rough = 0.8, metal = 0): number {
    this.p.push(p[0], p[1], p[2]); this.n.push(n[0], n[1], n[2]); this.c.push(c[0], c[1], c[2]);
    this.e.push(clamp01(flex), phase - Math.floor(phase), clamp01(rough), clamp01(metal));
    return this.p.length / 3 - 1;
  }
  tri(a: number, b: number, c: number): void { this.i.push(a, b, c); }
  quad(a: number, b: number, c: number, d: number): void { this.i.push(a, b, c, a, c, d); }
  /** the normals of the vertices given none, from their faces */
  normals(from = 0): void {
    const p = this.p, n = this.n, acc = new Float64Array(p.length);
    for (let t = 0; t < this.i.length; t += 3) {
      const a = this.i[t], b = this.i[t + 1], c = this.i[t + 2];
      if (a < from && b < from && c < from) continue;
      const ux = p[b * 3] - p[a * 3], uy = p[b * 3 + 1] - p[a * 3 + 1], uz = p[b * 3 + 2] - p[a * 3 + 2];
      const wx = p[c * 3] - p[a * 3], wy = p[c * 3 + 1] - p[a * 3 + 1], wz = p[c * 3 + 2] - p[a * 3 + 2];
      const nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx;
      for (const k of [a, b, c]) { acc[k * 3] += nx; acc[k * 3 + 1] += ny; acc[k * 3 + 2] += nz; }
    }
    for (let k = from; k < p.length / 3; k++) {
      if (n[k * 3] || n[k * 3 + 1] || n[k * 3 + 2]) continue;
      const l = Math.hypot(acc[k * 3], acc[k * 3 + 1], acc[k * 3 + 2]) || 1;
      n[k * 3] = acc[k * 3] / l; n[k * 3 + 1] = acc[k * 3 + 1] / l; n[k * 3 + 2] = acc[k * 3 + 2] / l;
    }
  }
  done(): SeaMesh {
    const nv = this.p.length / 3, nrm = new Int8Array(nv * 3), col = new Uint8Array(nv * 3), ext = new Uint8Array(nv * 4);
    let top = 0;
    for (let k = 0; k < nv; k++) {
      const l = Math.hypot(this.n[k * 3], this.n[k * 3 + 1], this.n[k * 3 + 2]) || 1;
      for (let j = 0; j < 3; j++) {
        nrm[k * 3 + j] = Math.round((this.n[k * 3 + j] / l) * 127);
        col[k * 3 + j] = Math.round(clamp01(this.c[k * 3 + j]) * 255);
      }
      for (let j = 0; j < 4; j++) ext[k * 4 + j] = Math.round(this.e[k * 4 + j] * 255);
      top = Math.max(top, this.p[k * 3 + 1]);
    }
    const body = this.b.length === nv * 2 ? Uint8Array.from(this.b, (x) => Math.round(clamp01(x) * 255)) : undefined;
    return { pos: new Float32Array(this.p), nrm, col, ext, idx: new Uint16Array(this.i), ...(body ? { body } : {}), tris: this.i.length / 3, top };
  }
}

const norm = (a: V3): V3 => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const add = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];

/** a ribbon along a centre line (a blade, a frond): its points, its width at each, the way across it at the root, a
 *  twist along it (rad), and its colour and sway at each point */
export function ribbon(m: Mesh, pts: V3[], width: (f: number) => number, across: V3, twist: number, colour: (f: number) => V3, flex: (f: number) => number, phase: number, rough = 0.75): void {
  const n = pts.length;
  let prev = -1;
  for (let s = 0; s < n; s++) {
    const f = s / (n - 1), t = norm(s < n - 1 ? add(pts[s + 1], pts[s], -1) : add(pts[s], pts[s - 1], -1));
    // (the way across, kept square to the line and turned by the twist)
    const side0 = norm(cross(t, cross(across, t))), face0 = norm(cross(side0, t)), tw = twist * f;
    const side = norm(add(sc3(side0, Math.cos(tw)), face0, Math.sin(tw))), face = norm(cross(side, t)), w = width(f) / 2;
    const a = m.v(add(pts[s], side, -w), face, colour(f), flex(f), phase, rough), b = m.v(add(pts[s], side, w), face, colour(f), flex(f), phase, rough);
    if (prev >= 0) m.quad(prev, prev + 1, b, a);
    prev = a;
  }
}

/** a tube along a centre line (a stalk, a whip, a branch): `sides` round it (3 or more), its radius at each point */
export function tube(m: Mesh, pts: V3[], radius: (f: number) => number, sides: number, colour: (f: number) => V3, flex: (f: number) => number, phase: number, rough = 0.7, cap = true): void {
  const n = pts.length, base = m.p.length / 3;
  let ref: V3 = [0, 0, 1];
  for (let s = 0; s < n; s++) {
    const f = s / (n - 1), t = norm(s < n - 1 ? add(pts[s + 1], pts[s], -1) : add(pts[s], pts[s - 1], -1));
    if (Math.abs(t[2]) > 0.9) ref = [1, 0, 0];
    const u = norm(cross(t, ref)), w = cross(t, u), r = radius(f);
    for (let k = 0; k < sides; k++) {
      const a = (k / sides) * Math.PI * 2, nn = add(sc3(u, Math.cos(a)), w, Math.sin(a));
      m.v(add(pts[s], nn, r), nn, colour(f), flex(f), phase, rough);
    }
  }
  for (let s = 0; s < n - 1; s++) for (let k = 0; k < sides; k++) {
    const a = base + s * sides + k, b = base + s * sides + ((k + 1) % sides);
    m.quad(a, b, b + sides, a + sides);
  }
  if (cap) {
    const t = norm(add(pts[n - 1], pts[n - 2], -1)), c = m.v(add(pts[n - 1], t, radius(1) * 0.8), t, colour(1), flex(1), phase, rough);
    for (let k = 0; k < sides; k++) m.tri(base + (n - 1) * sides + k, base + (n - 1) * sides + ((k + 1) % sides), c);
  }
}

// ------------------------------------------------------------------ the plants (unit height; level 0 near, 2 far)

/** a tuft of narrow blades from a short rhizome, leaning out and drooping towards their tips: seagrass, or (`tape`)
 *  the longer, wider, ribbon leaves of tape grass, which arch up and over towards the surface */
function grassTuft(lod: number, tape = false): Mesh {
  const m = new Mesh(), r = rng(tape ? 8807 : 1101), [N, S, W] = (tape ? [[22, 9, 1], [10, 4, 1.7], [5, 2, 2.6]] : [[30, 7, 1], [12, 3, 1.8], [6, 2, 2.8]] as const)[lod];
  const total = tape ? 22 : 30;
  for (let b = 0; b < total; b++) {
    // (the same blades on every level: the far ones are the first few, wider)
    const a = r() * Math.PI * 2, rad = Math.sqrt(r()) * (tape ? 0.1 : 0.07), len = 0.62 + 0.38 * r(), lean = (tape ? 0.05 : 0.1) + (tape ? 0.3 : 0.42) * r(), az = a + (r() - 0.5) * 1.1;
    const ph = r(), tw = (r() - 0.5) * (tape ? 2.4 : 1.6), brown = r() < (tape ? 0.18 : 0.3), w = (tape ? 0.016 : 0.024) * (0.8 + 0.4 * r());
    if (b >= N) continue;
    const pts: V3[] = [];
    let p: V3 = [Math.cos(a) * rad, 0, Math.sin(a) * rad], tilt = lean * 0.4;
    for (let s = 0; s <= S; s++) {
      pts.push(p);
      const step = len / S;
      p = add(p, [Math.cos(az) * Math.sin(tilt), Math.cos(tilt), Math.sin(az) * Math.sin(tilt)], step);
      tilt += ((tape ? lean * 1.6 : lean * 1.1) + (tape ? 0.15 : 0.25)) * step / len * 1.6;
    }
    const tip: V3 = brown ? [1, 0.82, 0.5] : tape ? [0.85, 1, 0.66] : [0.92, 1, 0.78];
    ribbon(m, pts, (f) => w * W * (tape ? 1 - 0.25 * f * f * f : 1 - 0.6 * f * f), [-Math.sin(az), 0, Math.cos(az)], tw,
      (f) => mix3([0.5, 0.56, 0.45], tip, Math.pow(f, 0.8)), (f) => Math.pow(f, tape ? 1.1 : 1.4), ph);
  }
  return m;
}
const seagrass = (lod: number) => grassTuft(lod);
const tapegrass = (lod: number) => grassTuft(lod, true);

/** sargassum: stalks from a holdfast with narrow toothed leaves turning round them and berry-like floats in their
 *  angles, golden brown */
function sargassum(lod: number): Mesh {
  const m = new Mesh(), [stalks, segs, leaves, floats] = ([[4, 8, 14, 9], [3, 4, 6, 0], [4, 2, 0, 0]] as const)[lod];
  for (let k = 0; k < 4; k++) {
    // (each stalk its own numbers, so a level with fewer leaves has the same stalks)
    const r = rng(2203 + k * 977);
    const az = (k / 4) * Math.PI * 2 + r() * 0.8, lean = 0.08 + 0.25 * r(), H = 0.7 + 0.3 * r(), ph = r(), curl = (r() - 0.5) * 0.3;
    if (k >= stalks) continue;
    const at = (f: number): V3 => [Math.cos(az) * (lean * f * H + Math.sin(f * 2.6) * curl * 0.3), f * H, Math.sin(az) * (lean * f * H + Math.cos(f * 2.2) * curl * 0.3)];
    const pts = Array.from({ length: segs + 1 }, (_, s) => at(s / segs));
    if (lod === 2) {
      // (far: a frond for each stalk, its leaves' colour, as wide as its leaves reach)
      ribbon(m, pts, (f) => 0.1 * (1 - 0.4 * f), [-Math.sin(az), 0, Math.cos(az)], 0.6, (f) => mix3([0.6, 0.55, 0.45], [1, 0.95, 0.85], f), (f) => Math.pow(f, 1.2), ph);
      continue;
    }
    // (its stalk round near; a flat strip at the middle level)
    if (lod === 0) tube(m, pts, (f) => 0.009 * (1 - 0.5 * f), 3, () => [0.55, 0.48, 0.38], (f) => Math.pow(f, 1.2), ph, 0.7);
    else ribbon(m, pts, (f) => 0.03 * (1 - 0.5 * f), [-Math.sin(az), 0, Math.cos(az)], 1.2, () => [0.55, 0.48, 0.38], (f) => Math.pow(f, 1.2), ph, 0.7);
    for (let j = 0; j < leaves; j++) {
      const f = 0.12 + (0.86 * (j + 0.5)) / leaves, o = at(f), ga = j * 2.39996 + az, out: V3 = [Math.cos(ga), 0.55 + 0.3 * r(), Math.sin(ga)];
      const len = (0.09 + 0.05 * r()) * (lod ? 1.7 : 1), wd = (0.024 + 0.01 * r()) * (lod ? 1.7 : 1), d = norm(out);
      // (a lanceolate leaf: its stalk end, two shoulders, its tip; folded a little along its midrib)
      const side = norm(cross(d, [0, 1, 0])), up = norm(cross(side, d)), tip = add(o, d, len), mid = add(add(o, d, len * 0.42), up, wd * 0.18);
      const c: V3 = mix3([0.78, 0.74, 0.62], [1, 1, 0.92], r());
      const a = m.v(o, up, c, f, ph), b = m.v(add(mid, side, wd / 2), up, c, Math.min(1, f + 0.05), ph), e = m.v(tip, up, c, Math.min(1, f + 0.08), ph), g = m.v(add(mid, side, -wd / 2), up, c, Math.min(1, f + 0.05), ph);
      m.quad(a, b, e, g);
    }
    for (let j = 0; j < floats; j++) {
      const f = 0.25 + (0.7 * (j + 0.3)) / floats, ga = j * 2.1 + az + 1.2, c = add(at(f), [Math.cos(ga), 0.2, Math.sin(ga)], 0.02), rr = 0.011 + 0.004 * r();
      const base = m.p.length / 3;
      for (const d of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]] as V3[]) m.v(add(c, d, rr), d, [0.72, 0.6, 0.42], f, ph, 0.5);
      for (const [a, b, cc] of [[0, 2, 4], [4, 2, 1], [1, 2, 5], [5, 2, 0], [4, 3, 0], [1, 3, 4], [5, 3, 1], [0, 3, 5]]) m.tri(base + a, base + b, base + cc);
    }
  }
  return m;
}

/** sea lettuce: thin bright green sheets, cupped and ruffled at their edges, in a low clump */
function ulva(lod: number): Mesh {
  const m = new Mesh(), r = rng(3307), [sheets, rings, segs] = ([[6, 5, 10], [4, 2, 5], [3, 1, 2]] as const)[lod];
  for (let k = 0; k < 6; k++) {
    const az = (k / 6) * Math.PI * 2 + r() * 0.6, tilt = 0.55 + 0.6 * r(), R = 0.55 + 0.4 * r(), spread = 1.8 + 0.8 * r(), ph = r();
    if (k >= sheets) continue;
    const out: V3 = [Math.cos(az), 0, Math.sin(az)], side: V3 = [-Math.sin(az), 0, Math.cos(az)], base = m.p.length / 3;
    const from = m.p.length / 3;
    for (let i = 0; i <= rings; i++) for (let j = 0; j <= segs; j++) {
      const rr = (R * i) / rings, th = -spread / 2 + (spread * j) / segs, u = rr * Math.cos(th), v = rr * Math.sin(th) * 0.8;
      const ruffle = 0.07 * Math.sin(th * 7 + ph * 6) * Math.pow(rr / R, 2);
      const p = add(add(add([0, 0.02, 0], out, u * Math.cos(tilt)), [0, 1, 0], u * Math.sin(tilt) * 0.8 + ruffle), side, v);
      m.v(p, [0, 0, 0], mix3([0.7, 0.78, 0.62], [1, 1, 0.9], rr / R), Math.pow(rr / R, 1.5) * 0.7, ph, 0.55);
    }
    for (let i = 0; i < rings; i++) for (let j = 0; j < segs; j++) {
      const a = base + i * (segs + 1) + j;
      m.quad(a, a + 1, a + segs + 2, a + segs + 1);
    }
    m.normals(from);
  }
  return m;
}

/** a sea fan (a gorgonian, Leptogorgia as off West Africa): a short trunk branching again and again in one plane into
 *  a fan; far, its first forks */
function seafan(lod: number): Mesh {
  // (far: the trunk and its first two forks, thick: a fan's branching still, not a solid shape)
  const m = new Mesh(), depth = [5, 3, 2][lod];
  // (a branch's numbers from its place in the tree, so a level that stops sooner has the same branches)
  const rb = (id: number, k: number) => rng(4409 + id * 131 + k * 7)();
  const inFan = (p: V3) => Math.hypot(p[0] / 0.6, (p[1] - 0.45) / 0.55) <= 1 && p[1] >= 0;
  const branch = (p: V3, a: number, len0: number, d: number, rad: number, id: number) => {
    // (a tip of a level that stops sooner reaches as far as the branches it stands for: the fan's outline is the same)
    let len = len0;
    if (d >= depth) for (let k = d + 1, l = len0; k <= 5; k++) { l *= 0.8; len += l; }
    let q: V3 = [p[0] + Math.cos(a) * len, p[1] + Math.sin(a) * len, (rb(id, 0) - 0.5) * 0.02];
    // (kept inside the fan: a branch that would leave it stops short)
    for (let k = 0; k < 4 && !inFan(q); k++) q = add(p, add(q, p, -1), 0.6);
    const ph = rb(id, 1), tip = d >= depth, col = (f: number) => mix3([0.72, 0.72, 0.72], [1, 1, 1], f * 0.6 + 0.3 * (1 - d / 5));
    // (the trunk and the first forks round; the fine twigs flat strips in the fan's plane, which is all a fan shows of
    // them, and the far level's few forks too)
    if (d < [3, 2, 0][lod]) tube(m, [p, q], (f) => rad * (1 - 0.3 * f), 3, col, () => q[1] * 0.6, ph, 0.75, tip);
    else ribbon(m, [p, q], (f) => 2.2 * rad * (1 - 0.3 * f), [0, 0, 1], 0, col, () => q[1] * 0.6, ph, 0.75);
    if (tip) return;
    // (three ways at the trunk and the next fork, so the fan fills out; two after)
    const kids = d <= 1 ? 3 : 2, spread = d === 0 ? 0.95 : d === 1 ? 0.5 : 0.36 + 0.2 * rb(id, 2);
    for (let k = 0; k < kids; k++) {
      const ka = a + (kids === 3 ? (k - 1) * spread : (k - 0.5) * spread) + (rb(id, 3 + k) - 0.5) * 0.18;
      branch(q, ka, len * (0.74 + 0.12 * rb(id, 6 + k)), d + 1, rad * 0.74, id * 3 + k + 1);
    }
  };
  branch([0, 0, 0], Math.PI / 2, 0.14, 0, [0.02, 0.03, 0.042][lod], 0);
  return m;
}

/** sea whips: long slender rods from one base, unbranched, arching and drooping at their tips */
function seawhip(lod: number): Mesh {
  const m = new Mesh(), r = rng(5501), [whips, segs, sides] = ([[7, 8, 4], [4, 4, 3], [3, 2, 0]] as const)[lod];
  for (let k = 0; k < 7; k++) {
    const az = r() * Math.PI * 2, lean = 0.05 + 0.4 * r(), len = 0.6 + 0.4 * r(), ph = r(), droop = 0.4 + 0.6 * r();
    if (k >= whips) continue;
    const pts: V3[] = [];
    let p: V3 = [Math.cos(az) * 0.02, 0, Math.sin(az) * 0.02], tilt = lean;
    for (let s = 0; s <= segs; s++) {
      pts.push(p);
      p = add(p, [Math.cos(az) * Math.sin(tilt), Math.cos(tilt), Math.sin(az) * Math.sin(tilt)], len / segs);
      tilt += (droop * 0.5) / segs;
    }
    if (!sides) ribbon(m, pts, (f) => 0.05 * (1 - 0.5 * f), [-Math.sin(az), 0, Math.cos(az)], 1.5, (f) => mix3([0.75, 0.75, 0.75], [1, 1, 1], f), (f) => Math.pow(f, 1.2), ph);
    else tube(m, pts, (f) => (lod ? 0.018 : 0.013) * (1 - 0.6 * f), sides, (f) => mix3([0.72, 0.7, 0.68], [1, 1, 1], f), (f) => Math.pow(f, 1.2), ph, 0.7);
  }
  return m;
}

/** a rock's surface colours in its vertices: the stone, its layers lighter and darker, darker in its hollows (`hollow`
 *  0..1 a vertex). What grows on it (the turf on its tops, coralline crusts, sponges) is the rock material's, a pixel at a
 *  time (index.ts SL_ROCK), finer than the vertices could hold */
function stoneColours(m: Mesh, from: number, layers: number, hollow: (v: number) => number): void {
  for (let v = from; v < m.p.length / 3; v++) {
    const x = m.p[v * 3], y = m.p[v * 3 + 1], z = m.p[v * 3 + 2];
    // (the layers: bands of the sandstone, wavy)
    const band = layers > 0 ? 0.86 + 0.14 * Math.sin((y + 0.03 * Math.sin(x * 9 + z * 7)) * layers * Math.PI * 2) : 1;
    const h = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453, r = h - Math.floor(h);
    const c: V3 = [band * (0.94 + 0.08 * r), band * (0.93 + 0.07 * r), band * (0.9 + 0.06 * r)];
    m.c.splice(v * 3, 3, ...sc3(c, 1 - 0.5 * hollow(v)));
  }
}

/** a mass from a sphere of directions (the sponges'; the rocks are Rust's): `shape` moves each direction to its point (the same on every
 *  level), the vertices shared where the sphere's are, normals from the faces, the hollows (where a point lies inside its direction's mean
 *  radius) darker */
function rockMass(m: Mesh, detail: number, shape: (d: V3) => V3, layers: number, centre: V3 = [0, 0, 0], scale = 1): void {
  const g = new THREE.IcosahedronGeometry(1, detail), pos = g.getAttribute('position');
  const seen = new Map<string, number>(), at: number[] = [], from = m.p.length / 3, sink: number[] = [];
  for (let k = 0; k < pos.count; k++) {
    const x = pos.getX(k), y = pos.getY(k), z = pos.getZ(k), key = `${x.toFixed(4)},${y.toFixed(4)},${z.toFixed(4)}`;
    let v = seen.get(key);
    if (v === undefined) {
      const p = shape(norm([x, y, z]));
      v = m.v(add(centre, p, scale), [0, 0, 0], [1, 1, 1], 0, 0, 0.92);
      sink.push(Math.hypot(p[0], p[1], p[2]));
      seen.set(key, v);
    }
    at.push(v);
  }
  for (let k = 0; k < at.length; k += 3) m.tri(at[k], at[k + 1], at[k + 2]);
  m.normals(from);
  // (a hollow: a vertex nearer the middle than its neighbours on average, roughly, from the noise's own low part)
  const mean = sink.reduce((s, x) => s + x, 0) / sink.length;
  stoneColours(m, from, layers, (v) => smooth(0.02, -0.12, sink[v - from] - mean) * 0.6 + smooth(0.0, -0.3, m.n[v * 3 + 1]) * 0.35);
  g.dispose();
}

/** sponges of the Gulf's reefs, a cluster of shapes: a vase with a ragged rim, leaning tubes, a lobed mound
 *  encrusting the rock at their feet, their surfaces lumpy and pitted, dull (the placement's colour: orange, ochre,
 *  dull purple, brown), the insides dark */
function spongeCluster(lod: number): Mesh {
  const m = new Mesh(), r = rng(6611), seg = [14, 7, 5][lod];
  // the tubes and the vase: [x, z, height, radius at the foot, at the middle, at the rim, lean x, lean z]
  const parts: number[][] = [[0, 0, 0.95, 0.12, 0.19, 0.16, 0.06, -0.04], [0.2, 0.08, 0.6, 0.06, 0.075, 0.07, 0.22, 0.12], [-0.12, 0.17, 0.48, 0.05, 0.06, 0.06, -0.18, 0.2],
    [0.05, -0.2, 0.38, 0.05, 0.055, 0.05, 0.1, -0.25]];
  const nParts = [4, 3, 2][lod];
  parts.slice(0, nParts).forEach(([cx, cz, H, r0, r1, r2, lx, lz], k) => {
    const ph = r(), rows = [8, 4, 3][lod], from = m.p.length / 3;
    const prof = (f: number) => (f < 0.5 ? r0 + (r1 - r0) * smooth(0, 0.5, f) : r1 + (r2 - r1) * smooth(0.5, 1, f));
    // up the outside, over the lip, down inside (dark)
    const ring = (f: number, inside: boolean) => {
      const y = H * f, base = m.p.length / 3;
      for (let j = 0; j < seg; j++) {
        const a = (j / seg) * Math.PI * 2;
        // (lumpy: low bumps round and up it; the rim ragged)
        const bump = 1 + 0.12 * Math.sin(a * 3 + k + f * 5) * Math.sin(f * 11 + k * 2) + 0.06 * Math.sin(a * 7 + f * 17) + (f > 0.95 ? 0.08 * Math.sin(a * 5 + k) : 0);
        const rr = (inside ? prof(f) * 0.72 : prof(f)) * bump, tx = lx * f * f, tz = lz * f * f;
        const dark = inside ? 0.28 : 0.72 + 0.28 * f;
        m.v([cx + tx + Math.cos(a) * rr, inside ? y - 0.02 : y, cz + tz + Math.sin(a) * rr], [0, 0, 0], [dark, dark * 0.97, dark * 0.93], f * 0.06, ph, 0.95);
      }
      return base;
    };
    const rowsIdx: number[] = [];
    for (let i = 0; i <= rows; i++) rowsIdx.push(ring(i / rows, false));
    rowsIdx.push(ring(0.92, true), ring(0.55, true));
    for (let i = 0; i < rowsIdx.length - 1; i++) for (let j = 0; j < seg; j++) {
      const a = rowsIdx[i] + j, b = rowsIdx[i] + ((j + 1) % seg), c2 = rowsIdx[i + 1] + j, d2 = rowsIdx[i + 1] + ((j + 1) % seg);
      m.quad(a, c2, d2, b);
    }
    m.normals(from);
  });
  // the lobed mound encrusting the foot: a flattened lumpy dome
  if (lod < 2) rockMass(m, [3, 1, 1][lod], (d) => {
    const lob = 1 + 0.25 * Math.sin(d[0] * 5 + 1.1) * Math.sin(d[2] * 4 + 0.3) + 0.1 * Math.sin(d[0] * 13 + d[2] * 11);
    return [d[0] * 0.34 * lob, Math.max(-0.02, d[1] * 0.12 * lob), d[2] * 0.3 * lob];
  }, 0, [0.02, 0, 0.02], 1);
  return m;
}

/** an encrusting sponge: low lobes spread over the rock, a few short chimneys with their mouths open */
function spongeLobe(lod: number): Mesh {
  const m = new Mesh();
  rockMass(m, [6, 3, 1][lod], (d) => {
    const lob = 1 + 0.3 * Math.sin(d[0] * 4 + 0.5) * Math.sin(d[2] * 5 + 1.7) + 0.15 * Math.sin(d[0] * 9 - d[2] * 7) + 0.08 * Math.sin(d[0] * 21 + d[2] * 17);
    return [d[0] * 0.5 * lob, Math.max(-0.03, d[1] * 0.22 * lob), d[2] * 0.42 * lob];
  }, 0);
  if (lod < 2) {
    const seg = [8, 5][lod];
    for (const [cx, cz, h, rr] of [[0.12, 0.05, 0.32, 0.05], [-0.15, -0.08, 0.28, 0.045], [0.02, -0.18, 0.24, 0.04]]) {
      const from = m.p.length / 3;
      tube(m, [[cx, 0.05, cz], [cx * 1.05, 0.05 + h * 0.6, cz * 1.05], [cx * 1.1, 0.05 + h, cz * 1.1]], (f) => rr * (1.2 - 0.3 * f), seg, (f) => [0.75 + 0.2 * f, 0.72 + 0.2 * f, 0.7 + 0.2 * f], () => 0.03, 0, 0.95, false);
      // (the open mouth: a dark ring inside the top)
      const top = m.p.length / 3 - seg, c = m.v([cx * 1.1, 0.05 + h - 0.03, cz * 1.1], [0, 1, 0], [0.18, 0.16, 0.15], 0.03, 0, 0.95);
      for (let k = 0; k < seg; k++) m.tri(top + k, top + ((k + 1) % seg), c);
      void from;
    }
  }
  return m;
}

// ------------------------------------------------------------------ the rocks (made in Rust: wasm/accra-sea/src/reefrock.rs)

/** the four of them, by reefrock.rs's numbers: the loose rock, then the formations */
const ROCKS = ['rock', 'outcrop', 'ledge', 'boulders'];
/** the top of each rock formation (its highest surface over a grid across its footprint, at unit size, before its
 *  turn), for the plants that grow on it (src/gen/place/seaAmbient.ts): from the near level's mesh */
export interface TopField { n: number; x0: number; step: number; h: Float32Array }
let tops: Record<string, TopField> | null = null;
/** (each is put in when its rock is made, `rockLevels`; until then it is far down everywhere, and nothing grows there) */
export const formationTops = (): Record<string, TopField> =>
  (tops ??= Object.fromEntries(ROCKS.slice(1).map((id) => [id, { n: 64, x0: -0.65, step: 1.3 / 63, h: new Float32Array(64 * 64).fill(-1e9) }])));

/** a rock's three levels, a step at a time: this worker rides the hulls on the waves as well (src/gen/place/buoy.ts), so after every few
 *  milliseconds of a rock it gets back to its other jobs */
async function rockLevels(id: string): Promise<SeaMesh[]> {
  const r = new ReefRock(ROCKS.indexOf(id));
  for (let t = performance.now(); r.step(4000);) {
    if (performance.now() - t < 6) continue;
    await new Promise((on) => setTimeout(on, 0));
    t = performance.now();
  }
  const levels = [0, 1, 2].map((l): SeaMesh => {
    const idx = r.indices(l);
    return { pos: r.places(l), nrm: r.normals(l), col: r.colours(l), ext: r.ext(l), idx, tris: idx.length / 3, top: r.top(l) };
  });
  if (id !== 'rock') formationTops()[id].h = r.tops();
  r.free();
  return levels;
}

const PLANT_MAKERS: Record<string, (lod: number) => Mesh> = { seagrass, sargassum, ulva, seafan, seawhip, sponge: spongeCluster, tapegrass, spongeLobe };

// ------------------------------------------------------------------ the fish (unit length, nose to +x)

type TailKind = 'forked' | 'lunate' | 'shark' | 'round' | 'emarginate';
/** a fin's outline: points (along its base as a share of its length, which may run past it to sweep back; up as a
 *  share of its height), from its base's front round to its base's back */
type Outline = [number, number][];
const TRI: Outline = [[0, 0], [0.35, 1], [1, 0.25], [1, 0]];
const SAIL: Outline = [[0, 0], [0.07, 1], [0.13, 0.78], [0.22, 0.36], [0.4, 0.2], [0.75, 0.15], [1, 0.12], [1, 0]];
const FALCATE: Outline = [[0, 0], [0.4, 0.75], [0.85, 1], [0.75, 0.55], [1, 0]];
const LOW: Outline = [[0, 0], [0.12, 0.8], [0.5, 1], [0.9, 0.85], [1, 0]];
const SPINY: Outline = [[0, 0], [0.1, 0.85], [0.25, 1], [0.5, 0.9], [0.75, 0.75], [1, 0.4], [1, 0]];

interface FinDef { u: [number, number]; h: number; shape?: Outline; colour?: number }
interface FishShape {
  /** half the body's height and width at their deepest (body lengths) */
  H: number; W: number;
  /** the body's profile: where it is deepest (u), how blunt its nose (share of the deepest), its tail's root (share),
   *  the head's and the tail's curves; where the body ends and the tail fin begins (u) */
  peak: number; nose: number; root: number; ha: number; tb: number; end: number;
  /** its width's own profile (catfish: the head wider than deep) */
  wPeak?: number; wNose?: number;
  /** the belly flatter than the back (0 round .. 1 flat) */
  flat?: number;
  tail: TailKind; span: number; fork: number;
  dorsal: FinDef[]; anal: FinDef[];
  /** pectoral fins: where (u), how long, swept back (share), how far out and down (shares of its length) */
  pect: { u: number; len: number; sweep: number; out: number; down: number; colour?: number };
  pelvic?: { u: number; len: number };
  /** finlets between the second dorsal and anal fins and the tail: (from u, how many, their height, colour) */
  finlets?: { u: number; n: number; h: number; colour: number };
  adipose?: [number, number, number];
  keel?: boolean;
  /** barbels: how many pairs and the longest's length (body lengths) */
  barbels?: [number, number];
  /** a marlin's bill (body lengths beyond the nose) */
  bill?: number;
  /** a hammerhead's head: half its span and its depth fore and aft (body lengths) */
  hammer?: [number, number];
  /** the eyes: where (u, round from the back as a share of half a turn), radius (body lengths), iris colour */
  eye: [number, number, number, number];
  /** colours: back, flank, belly, fins; and the flank's shine */
  back: number; flank: number; belly: number; fins: number; metal: number;
  /** where round the body the back gives way to the flank and the flank to the belly (shares of half a turn) */
  bands?: [number, number, number, number];
  /** marks on the body at (u, round from the back) */
  mark?: (u: number, phi: number) => V3 | null;
  /** how far the body swings at u (body lengths) */
  amp: (u: number) => number;
}

const small = (u: number) => 0.015 + 0.13 * u * u;
const SHAPES: Record<string, FishShape> = {
  sardinella: { H: 0.105, W: 0.055, peak: 0.38, nose: 0.06, root: 0.2, ha: 0.65, tb: 1.1, end: 0.8, tail: 'forked', span: 0.15, fork: 0.1,
    dorsal: [{ u: [0.36, 0.52], h: 0.07 }], anal: [{ u: [0.66, 0.78], h: 0.025 }], pect: { u: 0.22, len: 0.09, sweep: 0.8, out: 0.3, down: 0.25 }, pelvic: { u: 0.48, len: 0.05 },
    eye: [0.075, 0.36, 0.021, 0xb4b4a8], back: 0x1f4c5e, flank: 0xb4c2c8, belly: 0xe6eaea, fins: 0x8c9a9c, metal: 0.55, amp: small },
  pandora: { H: 0.165, W: 0.06, peak: 0.36, nose: 0.1, root: 0.18, ha: 0.55, tb: 1.1, end: 0.8, tail: 'forked', span: 0.17, fork: 0.09,
    dorsal: [{ u: [0.28, 0.66], h: 0.08, shape: SPINY }], anal: [{ u: [0.6, 0.76], h: 0.05 }], pect: { u: 0.24, len: 0.14, sweep: 0.85, out: 0.25, down: 0.2 }, pelvic: { u: 0.32, len: 0.07 },
    eye: [0.09, 0.4, 0.028, 0xb4b4a8], back: 0xbe5f5c, flank: 0xdaa69e, belly: 0xf0e0da, fins: 0xd48a82, metal: 0.3,
    mark: (u, phi) => (Math.abs(u - 0.26) < 0.025 && Math.abs(phi - 1.5) < 0.22 ? lin(0x50302e) : null), amp: (u) => 0.012 + 0.1 * u * u },
  trigger: { H: 0.24, W: 0.07, peak: 0.42, nose: 0.15, root: 0.16, ha: 0.5, tb: 1, end: 0.8, tail: 'emarginate', span: 0.15, fork: 0.03,
    dorsal: [{ u: [0.27, 0.33], h: 0.13 }, { u: [0.48, 0.76], h: 0.1, shape: LOW }], anal: [{ u: [0.5, 0.76], h: 0.09, shape: LOW }], pect: { u: 0.3, len: 0.07, sweep: 0.6, out: 0.35, down: 0.1 },
    eye: [0.17, 0.4, 0.032, 0x7a7a5a], back: 0x6e6e5a, flank: 0x86866e, belly: 0xa8a892, fins: 0x666654, metal: 0.08,
    mark: (u, phi) => (phi < 1.4 && [0.27, 0.47, 0.66].some((c) => Math.abs(u - c) < 0.045) ? lin(0x55554a) : null), amp: (u) => 0.005 + 0.04 * u * u },
  tilapia: { H: 0.18, W: 0.075, peak: 0.38, nose: 0.12, root: 0.2, ha: 0.5, tb: 1, end: 0.8, tail: 'emarginate', span: 0.14, fork: 0.01,
    dorsal: [{ u: [0.25, 0.74], h: 0.085, shape: SPINY }], anal: [{ u: [0.58, 0.76], h: 0.06 }], pect: { u: 0.25, len: 0.12, sweep: 0.8, out: 0.25, down: 0.2 }, pelvic: { u: 0.3, len: 0.08 },
    eye: [0.1, 0.38, 0.028, 0x8c6a1e], back: 0x4c4c2c, flank: 0x7c7646, belly: 0xc6b67e, fins: 0x56553a, metal: 0.1,
    mark: (u, phi) => (u < 0.13 && phi > 1.9 ? lin(0x1a1a14) : u > 0.3 && u < 0.75 && phi < 2 && Math.sin(u * 40) > 0.75 ? lin(0x5c5834) : null), amp: (u) => 0.012 + 0.1 * u * u },
  maderensis: { H: 0.12, W: 0.05, peak: 0.4, nose: 0.06, root: 0.19, ha: 0.62, tb: 1.1, end: 0.8, tail: 'forked', span: 0.16, fork: 0.11,
    dorsal: [{ u: [0.37, 0.52], h: 0.075 }], anal: [{ u: [0.66, 0.78], h: 0.025 }], pect: { u: 0.22, len: 0.09, sweep: 0.8, out: 0.3, down: 0.25 }, pelvic: { u: 0.48, len: 0.05 },
    eye: [0.075, 0.36, 0.021, 0xb4b4a8], back: 0x2a4a5a, flank: 0xbcc6c6, belly: 0xeaecea, fins: 0x9aa4a0, metal: 0.6, amp: small },
  mackerel: { H: 0.09, W: 0.065, peak: 0.4, nose: 0.03, root: 0.1, ha: 0.8, tb: 1.3, end: 0.82, tail: 'forked', span: 0.17, fork: 0.13,
    dorsal: [{ u: [0.25, 0.38], h: 0.06, shape: TRI }, { u: [0.5, 0.58], h: 0.045, shape: TRI }], anal: [{ u: [0.53, 0.6], h: 0.04, shape: TRI }],
    finlets: { u: 0.62, n: 5, h: 0.02, colour: 0x4e6a64 }, keel: true, pect: { u: 0.22, len: 0.1, sweep: 0.9, out: 0.2, down: 0.2 }, pelvic: { u: 0.3, len: 0.05 },
    eye: [0.07, 0.36, 0.017, 0x3c3c34], back: 0x24646a, flank: 0x9cb8b4, belly: 0xeef0ea, fins: 0x5e7a74, metal: 0.65, bands: [0.26, 0.42, 0.55, 0.75], amp: (u) => 0.01 + 0.12 * u * u * u },
  tuna: { H: 0.13, W: 0.105, peak: 0.42, nose: 0.03, root: 0.07, ha: 0.75, tb: 1.5, end: 0.84, tail: 'lunate', span: 0.3, fork: 0.14,
    dorsal: [{ u: [0.27, 0.41], h: 0.055, shape: TRI, colour: 0x2a3446 }, { u: [0.47, 0.54], h: 0.16, shape: FALCATE, colour: 0xe6b81c }],
    anal: [{ u: [0.5, 0.57], h: 0.15, shape: FALCATE, colour: 0xe6b81c }], finlets: { u: 0.6, n: 8, h: 0.016, colour: 0xf2c420 }, keel: true,
    pect: { u: 0.25, len: 0.22, sweep: 0.92, out: 0.16, down: 0.12, colour: 0x2a3446 }, pelvic: { u: 0.3, len: 0.05 },
    eye: [0.08, 0.38, 0.016, 0x2a2a24], back: 0x13234a, flank: 0xa8b4c2, belly: 0xe2e6ea, fins: 0x3a4456, metal: 0.75, bands: [0.18, 0.4, 0.55, 0.75],
    amp: (u) => 0.004 + 0.12 * Math.pow(smooth(0.55, 1, u), 1.6) },
  snapper: { H: 0.17, W: 0.07, peak: 0.36, nose: 0.12, root: 0.2, ha: 0.48, tb: 1.1, end: 0.8, tail: 'emarginate', span: 0.16, fork: 0.04,
    dorsal: [{ u: [0.27, 0.69], h: 0.075, shape: SPINY }], anal: [{ u: [0.6, 0.74], h: 0.06 }], pect: { u: 0.25, len: 0.15, sweep: 0.85, out: 0.25, down: 0.2 }, pelvic: { u: 0.3, len: 0.08 },
    eye: [0.1, 0.36, 0.024, 0xb06a30], back: 0x8e2a1e, flank: 0xc4503e, belly: 0xe89a88, fins: 0xb4483a, metal: 0.22,
    amp: (u) => 0.012 + 0.1 * u * u },
  catfish: { H: 0.1, W: 0.085, peak: 0.28, nose: 0.38, root: 0.22, ha: 0.45, tb: 0.95, end: 0.82, wPeak: 0.15, wNose: 0.55, flat: 0.45, tail: 'forked', span: 0.15, fork: 0.11,
    dorsal: [{ u: [0.28, 0.36], h: 0.11, shape: TRI }], anal: [{ u: [0.62, 0.76], h: 0.05 }], adipose: [0.62, 0.74, 0.035], pect: { u: 0.2, len: 0.12, sweep: 0.7, out: 0.4, down: 0.1 }, pelvic: { u: 0.45, len: 0.06 },
    barbels: [4, 0.28], eye: [0.07, 0.42, 0.01, 0x6a6a52], back: 0x55543e, flank: 0x9a9884, belly: 0xe2dccc, fins: 0x6a6650, metal: 0.25, amp: (u) => 0.015 + 0.1 * u * u },
  mudfish: { H: 0.075, W: 0.072, peak: 0.2, nose: 0.5, root: 0.4, ha: 0.4, tb: 0.6, end: 0.9, wPeak: 0.1, wNose: 0.6, flat: 0.6, tail: 'round', span: 0.07, fork: 0,
    dorsal: [{ u: [0.27, 0.89], h: 0.04, shape: LOW }], anal: [{ u: [0.47, 0.89], h: 0.032, shape: LOW }], pect: { u: 0.17, len: 0.07, sweep: 0.6, out: 0.4, down: 0.1 }, pelvic: { u: 0.42, len: 0.04 },
    barbels: [4, 0.2], eye: [0.045, 0.45, 0.007, 0x5a5a40], back: 0x34382a, flank: 0x5c5e46, belly: 0xc6c0a2, fins: 0x3a3c2c, metal: 0.12, amp: (u) => 0.03 + 0.08 * u },
  white: { H: 0.11, W: 0.1, peak: 0.4, nose: 0.05, root: 0.1, ha: 0.85, tb: 1.4, end: 0.74, tail: 'shark', span: 0.21, fork: 0.12,
    dorsal: [{ u: [0.33, 0.46], h: 0.14, shape: [[0, 0], [0.45, 0.9], [0.62, 1], [0.7, 0.85], [0.78, 0.4], [1, 0]] }, { u: [0.68, 0.705], h: 0.022, shape: TRI }],
    anal: [{ u: [0.69, 0.715], h: 0.02, shape: TRI }], keel: true, pect: { u: 0.26, len: 0.2, sweep: 0.55, out: 0.75, down: 0.35, colour: 0x4a5258 }, pelvic: { u: 0.55, len: 0.06 },
    eye: [0.07, 0.5, 0.011, 0x050505], back: 0x58626a, flank: 0x6a747a, belly: 0xe8ecec, fins: 0x56606a, metal: 0.05, bands: [0.4, 0.5, 0.5, 0.56],
    amp: (u) => 0.008 + 0.1 * Math.pow(smooth(0.15, 1, u), 1.4) },
  hammerhead: { H: 0.085, W: 0.075, peak: 0.38, nose: 0.2, root: 0.1, ha: 0.7, tb: 1.3, end: 0.73, tail: 'shark', span: 0.24, fork: 0.2,
    dorsal: [{ u: [0.3, 0.4], h: 0.15, shape: [[0, 0], [0.4, 0.95], [0.55, 1], [0.6, 0.8], [0.62, 0.25], [1, 0]] }, { u: [0.66, 0.69], h: 0.03, shape: TRI }],
    anal: [{ u: [0.64, 0.68], h: 0.03, shape: TRI }], pect: { u: 0.24, len: 0.14, sweep: 0.55, out: 0.75, down: 0.3, colour: 0x5e5a4c }, pelvic: { u: 0.52, len: 0.05 },
    hammer: [0.13, 0.07], eye: [0.03, 0.5, 0.01, 0x0a0a06], back: 0x6c6858, flank: 0x86806e, belly: 0xe4e2da, fins: 0x6c6858, metal: 0.05, bands: [0.38, 0.5, 0.5, 0.58],
    amp: (u) => 0.02 * (1 - smooth(0, 0.28, u)) + 0.1 * Math.pow(smooth(0.2, 1, u), 1.4) },
  marlin: { H: 0.1, W: 0.055, peak: 0.34, nose: 0.02, root: 0.08, ha: 0.95, tb: 1.3, end: 0.84, tail: 'lunate', span: 0.3, fork: 0.15,
    dorsal: [{ u: [0.17, 0.66], h: 0.15, shape: SAIL, colour: 0x1a2440 }, { u: [0.72, 0.75], h: 0.03, shape: TRI }],
    anal: [{ u: [0.6, 0.68], h: 0.07, shape: FALCATE }, { u: [0.73, 0.76], h: 0.025, shape: TRI }], keel: true,
    pect: { u: 0.22, len: 0.2, sweep: 0.95, out: 0.12, down: 0.2, colour: 0x24304c }, pelvic: { u: 0.26, len: 0.08 },
    bill: 0.24, eye: [0.06, 0.42, 0.014, 0x1a1a14], back: 0x14306a, flank: 0x8aa2c4, belly: 0xe2e8ee, fins: 0x1e2c4c, metal: 0.6, bands: [0.2, 0.42, 0.55, 0.72],
    amp: (u) => 0.006 + 0.1 * Math.pow(smooth(0.5, 1, u), 1.5) },
};

/** a body's profile at u (0 nose, 1 at its deepest, down to its tail's root) */
function profile(u: number, peak: number, end: number, nose: number, root: number, a: number, b: number): number {
  if (u <= peak) return nose + (1 - nose) * Math.pow(Math.sin((Math.PI / 2) * Math.min(1, Math.max(0, u) / peak)), a);
  const t = Math.min(1, (u - peak) / (end - peak));
  return root + (1 - root) * Math.pow(Math.cos((Math.PI / 2) * t), b);
}

/** a fish of `id` at level `lod` (0 near, 1 far) */
function fishModel(id: string, lod: number): Mesh {
  const sh = SHAPES[id], m = new Mesh(), big = id === 'white' || id === 'hammerhead' || id === 'marlin' || id === 'tuna';
  const rings = lod ? (big ? 7 : 5) : big ? 24 : id === 'mudfish' ? 20 : 14, sides = lod ? (big ? 6 : 4) : big ? 14 : 10;
  const back = lin(sh.back), flank = lin(sh.flank), belly = lin(sh.belly), fins = lin(sh.fins);
  const END = sh.end, bands = sh.bands ?? [0.15, 0.48, 0.55, 0.85];
  // (a fish's vertex: where round it, which part, and how far it swings there: in fifths of its length)
  const fv = (p: V3, n: V3, c: V3, u: number, phi: number, part: number, rough: number, metal: number) => {
    const k = m.v(p, n, c, clamp01(u), sh.amp(clamp01(u)) * 5, rough, metal);
    m.b.push(phi / Math.PI, part);
    return k;
  };
  const hh = (u: number) => sh.H * profile(u, sh.peak, END, sh.nose, sh.root, sh.ha, sh.tb);
  const ww = (u: number) => sh.W * profile(u, sh.wPeak ?? sh.peak, END, sh.wNose ?? sh.nose, sh.root, sh.ha, sh.tb);
  const flat = sh.flat ?? 0;
  const at = (u: number, phi: number): V3 => {
    const h = hh(u), c = Math.cos(phi), s = Math.sin(phi);
    // (a flat belly: the lower half's height pressed up and its sides squared off)
    const yc = c < 0 ? c * (1 - flat * 0.55) : c, zs = c < 0 ? Math.sign(s) * Math.pow(Math.abs(s), 1 - flat * 0.5) : s;
    return [0.5 - u, -0.08 * h + h * yc, ww(u) * zs];
  };
  const colour = (u: number, phi: number): V3 => {
    const t = phi / Math.PI, c = t < bands[2] ? mix3(back, flank, smooth(bands[0], bands[1], t)) : mix3(flank, belly, smooth(bands[2], bands[3], t));
    return sh.mark?.(u, phi) ?? c;
  };
  // the body: rings from the nose to the tail's root (closer near the head and the tail), each round its outline
  const body = m.p.length / 3, u0 = sh.hammer ? 0.03 : 0;
  for (let i = 0; i <= rings; i++) {
    const f = i / rings, u = u0 + (END - u0) * (f < 0.5 ? 0.5 * Math.pow(2 * f, 1.25) : 1 - 0.5 * Math.pow(2 * (1 - f), 1.1)) + (i === 0 ? 0.004 : 0);
    for (let j = 0; j < sides; j++) {
      const phi = ((j + 0.5) / sides) * Math.PI * 2, ph = phi > Math.PI ? Math.PI * 2 - phi : phi;
      fv(at(u, phi), [0, 0, 0], colour(u, ph), u, ph, 0, 0.35, sh.metal * (ph > 0.6 && ph < 2.4 ? 1 : 0.4));
    }
  }
  for (let i = 0; i < rings; i++) for (let j = 0; j < sides; j++) {
    const a = body + i * sides + j, b = body + i * sides + ((j + 1) % sides);
    m.quad(a, a + sides, b + sides, b);
  }
  // (the tail's root closed by a low cone: open, the body was a pipe one could look into from behind, 23 Dec 2026)
  const end = fv([0.5 - END - 0.4 * hh(END), -0.08 * hh(END), 0], [0, 0, 0], colour(END, 1), END, 1, 0, 0.35, sh.metal * 0.6), last = body + rings * sides;
  for (let j = 0; j < sides; j++) m.tri(end, last + ((j + 1) % sides), last + j);
  const noseX = 0.5 - u0 + 0.012, nose = fv([noseX, -0.08 * hh(u0) * 0.5, 0], [1, 0, 0], colour(0, 0.6), 0, 0.6, 0, 0.4, 0);
  for (let j = 0; j < sides; j++) m.tri(nose, body + j, body + ((j + 1) % sides));
  m.normals(body);
  // a fin: a flat fan from a point on its base, its outline's points round it. `shut`: the fan's middle lies behind its
  // first and last points (a tail's), and the wedge between them is filled as well: left out, there was a hole between
  // the body and its tail fin (Kobina's fish, 23 Dec 2026)
  const fin = (pts: V3[], c: V3, centre?: V3, shut = false) => {
    const base = m.p.length / 3, mid = centre ?? pts[0];
    const n = norm(cross(add(pts[1], mid, -1), add(pts[Math.min(2, pts.length - 1)], mid, -1)));
    const cu = 0.5 - mid[0];
    fv(mid, n, c, cu, 0, 1, 0.6, 0);
    for (const p of pts) fv(p, n, c, 0.5 - p[0], 0, 1, 0.6, 0);
    for (let k = 0; k < pts.length - 1; k++) m.tri(base, base + 1 + k, base + 2 + k);
    if (shut) m.tri(base, base + pts.length, base + 1);
  };
  const finColour = (hex?: number) => (hex === undefined ? fins : lin(hex));
  // the tail fin, in the body's middle plane, from the tail's root
  const ped = hh(END), x0 = 0.5 - END, L = 1 - END, sp = sh.span, tailC = fins;
  if (sh.tail === 'forked' || sh.tail === 'emarginate') {
    fin([[x0 + 0.02, ped, 0], [x0 - L * 0.6, sp * 0.7, 0], [x0 - L, sp, 0], [x0 - L + sh.fork, 0, 0], [x0 - L, -sp, 0], [x0 - L * 0.6, -sp * 0.7, 0], [x0 + 0.02, -ped, 0]], tailC, [x0 - L * 0.15, 0, 0], true);
  } else if (sh.tail === 'lunate') {
    // (a crescent: tall, swept back, a narrow chord)
    fin([[x0 + 0.02, ped * 1.05, 0], [x0 - L * 0.45, sp * 0.62, 0], [x0 - L * 0.95, sp, 0], [x0 - L * 0.7, sp * 0.62, 0], [x0 - L + sh.fork, 0, 0],
      [x0 - L * 0.7, -sp * 0.62, 0], [x0 - L * 0.95, -sp, 0], [x0 - L * 0.45, -sp * 0.62, 0], [x0 + 0.02, -ped * 1.05, 0]], tailC, [x0 - L * 0.2, 0, 0], true);
  } else if (sh.tail === 'shark') {
    // (the backbone runs up into the upper lobe, long and swept; the lower lobe shorter; a notch near the upper tip)
    fin([[x0 + 0.02, ped, 0], [x0 - L * 0.55, sp * 0.55, 0], [x0 - L * 0.98, sp * 1.05, 0], [x0 - L * 0.9, sp * 0.8, 0], [x0 - L * 0.78, sp * 0.62, 0], [x0 - L * 0.8, sp * 0.45, 0],
      [x0 - L * 0.42, ped * 0.2, 0], [x0 - L * 0.62, -sp * (id === 'white' ? 0.82 : 0.45), 0], [x0 - L * 0.3, -sp * 0.2, 0], [x0 + 0.02, -ped, 0]], tailC, [x0 - L * 0.12, ped * 0.3, 0], true);
  } else {
    // (round: a fan)
    const pts: V3[] = [];
    for (let k = 0; k <= 8; k++) { const a = -Math.PI / 2 + (k / 8) * Math.PI; pts.push([x0 - L * 0.4 - Math.cos(a) * L * 0.55, Math.sin(a) * Math.max(sp, ped * 1.3), 0]); }
    fin([[x0 + 0.02, ped, 0], ...pts.reverse(), [x0 + 0.02, -ped, 0]], tailC, [x0 - L * 0.1, 0, 0], true);
  }
  // the dorsal and anal fins on the body's line, each from its outline
  const top = (u: number) => at(Math.min(END, u), 0)[1], bot = (u: number) => at(Math.min(END, u), Math.PI)[1];
  for (const d of sh.dorsal) {
    const o = d.shape ?? TRI, len = d.u[1] - d.u[0];
    fin(o.map(([a, b]) => { const u = d.u[0] + a * len; return [0.5 - u, top(Math.min(u, d.u[1])) - 0.002 + b * d.h, 0] as V3; }), finColour(d.colour), [0.5 - (d.u[0] + len * 0.5), top(d.u[0] + len * 0.5) - 0.004, 0]);
  }
  for (const d of sh.anal) {
    const o = d.shape ?? [[0, 0], [0.4, 1], [1, 0]] as Outline, len = d.u[1] - d.u[0];
    fin(o.map(([a, b]) => { const u = d.u[0] + a * len; return [0.5 - u, bot(Math.min(u, d.u[1])) + 0.002 - b * d.h, 0] as V3; }).reverse(), finColour(d.colour), [0.5 - (d.u[0] + len * 0.5), bot(d.u[0] + len * 0.5) + 0.004, 0]);
  }
  if (lod === 0) {
    // finlets: small triangles on the back and the belly down to the tail
    if (sh.finlets) {
      const f = sh.finlets, c = lin(f.colour), step = (END - f.u) / f.n;
      for (let k = 0; k < f.n; k++) {
        const u = f.u + k * step;
        fin([[0.5 - u, top(u) - 0.002, 0], [0.5 - u - step * 0.9, top(u) + f.h, 0], [0.5 - u - step * 0.8, top(u + step * 0.8) - 0.002, 0]], c);
        if (k < f.n - 1) fin([[0.5 - u - step * 0.8, bot(u + step * 0.8) + 0.002, 0], [0.5 - u - step * 0.9, bot(u) - f.h, 0], [0.5 - u, bot(u) + 0.002, 0]], c);
      }
    }
    if (sh.adipose) {
      const [a0, a1, h] = sh.adipose;
      fin([[0.5 - a0, top(a0) - 0.002, 0], [0.5 - a0 - (a1 - a0) * 0.35, top(a0) + h, 0], [0.5 - a1 + 0.01, top(a1) + h * 0.6, 0], [0.5 - a1, top(a1) - 0.002, 0]], fins);
    }
    // the keels each side of the tail's root
    if (sh.keel) for (const s of [-1, 1]) {
      const kw = ww(END) + 0.012;
      fin([[x0 + 0.08, 0, ww(END - 0.08) * s * 0.98], [x0 + 0.02, 0, kw * s], [x0 - 0.01, 0, ww(END) * s * 0.9]], lin(sh.back));
    }
    // the pelvic fins under the belly
    if (sh.pelvic) for (const s of [-1, 1]) {
      const p = at(sh.pelvic.u, Math.PI * 0.86), b0: V3 = [p[0], p[1], p[2] * s];
      fin([b0, [b0[0] - sh.pelvic.len, b0[1] - sh.pelvic.len * 0.35, b0[2] + sh.pelvic.len * 0.3 * s], [b0[0] - sh.pelvic.len * 0.8, b0[1] - 0.004, b0[2]]], fins);
    }
  }
  // the pectoral fins, swept back from low on the flanks (a shark's out like wings)
  for (const s of [-1, 1]) {
    const pc = sh.pect, r0 = at(pc.u, Math.PI * 0.66), base: V3 = [r0[0], r0[1], r0[2] * s], L2 = pc.len;
    const tip: V3 = [base[0] - L2 * pc.sweep, base[1] - L2 * pc.down, base[2] + L2 * pc.out * s];
    fin([base, [base[0] - L2 * 0.12, base[1] + 0.004, base[2]], tip, [base[0] - L2 * 0.32, base[1] - 0.006, base[2] + 0.004 * s]], finColour(pc.colour));
  }
  // a marlin's bill: a cone from the nose
  if (sh.bill) {
    const n = lod ? 4 : 7, b0 = m.p.length / 3, r = hh(0.02) * 0.7;
    for (let k = 0; k < n; k++) { const a = (k / n) * Math.PI * 2; fv([0.5 + 0.004, -0.008 + Math.cos(a) * r, Math.sin(a) * r], [0, Math.cos(a), Math.sin(a)], lin(0x1c2232), 0, 0.5, 1, 0.5, 0.2); }
    const tip = fv([0.5 + sh.bill, -0.004, 0], [1, 0, 0], lin(0x1c2232), 0, 0.5, 1, 0.5, 0.2);
    for (let k = 0; k < n; k++) m.tri(b0 + k, b0 + ((k + 1) % n), tip);
  }
  // a hammerhead's head: a flat wing across the front, scalloped, a notch at its middle, the eyes at its ends
  if (sh.hammer) {
    const [S, C] = sh.hammer, n = lod ? 4 : 10, t = 0.012, b0 = m.p.length / 3, c = lin(sh.back), cb = lin(sh.belly);
    const front = (z: number) => 0.5 - 0.035 * (z / S) * (z / S) - 0.006 * (1 - smooth(0, 0.18, Math.abs(z / S))) + 0.004 * Math.cos((z / S) * Math.PI * 4);
    for (let k = 0; k <= 2 * n; k++) {
      const z = -S + (k / (2 * n)) * 2 * S, xf = front(z), xb = xf - C * (1 - 0.35 * (z / S) * (z / S)), xm = (xf + xb) / 2, fy = -0.012;
      fv([xf, fy, z], [0, 0, 0], c, 0, 0, 0, 0.4, 0.05);
      fv([xm, fy + t, z], [0, 0, 0], c, 0.03, 0, 0, 0.4, 0.05);
      fv([xb, fy, z], [0, 0, 0], c, 0.06, 0, 0, 0.4, 0.05);
      fv([xm, fy - t * 0.6, z], [0, 0, 0], cb, 0.03, Math.PI, 0, 0.4, 0.05);
    }
    for (let k = 0; k < 2 * n; k++) {
      const a = b0 + k * 4, b = a + 4;
      m.quad(a, b, b + 1, a + 1); m.quad(a + 1, b + 1, b + 2, a + 2);
      m.quad(a + 2, b + 2, b + 3, a + 3); m.quad(a + 3, b + 3, b, a);
    }
    m.normals(b0);
  }
  // barbels: thin strands from round the mouth, swept back and down (the longest from the upper jaw's corners)
  if (sh.barbels && lod === 0) {
    const [pairs, longest] = sh.barbels;
    for (let k = 0; k < pairs; k++) for (const s of [-1, 1]) {
      const len = longest * [1, 0.45, 0.6, 0.35][k % 4], up = [0.3, 0.9, -0.6, -0.8][k % 4], ang = [0.9, 0.6, 0.4, 0.2][k % 4] * s;
      const o: V3 = [0.5 - u0 - 0.01 - 0.008 * k, -0.08 * hh(0.02) + up * hh(0.02) * 0.6, s * ww(0.02) * 0.6];
      const pts: V3[] = [];
      for (let q = 0; q <= 4; q++) { const f = q / 4; pts.push([o[0] - len * f * 0.8, o[1] - len * f * f * 0.35 + up * 0.01 * f, o[2] + Math.sin(ang) * len * f * 0.6]); }
      const b0 = m.p.length / 3;
      tube(m, pts, (f) => 0.004 * (1 - 0.7 * f), 3, () => lin(sh.back), (f) => 0.05 + 0.1 * f, 0, 0.6, false);
      for (let v = b0; v < m.p.length / 3; v++) { m.e[v * 4] = clamp01(0.5 - m.p[v * 3]); m.e[v * 4 + 1] = sh.amp(0) * 5; m.b.push(0, 1); }
    }
  }
  // the eyes: dark, a ring round them (a shark's small and black)
  if (lod === 0 || big) {
    for (const s of [-1, 1]) {
      const [eu, ephi, er, iris] = sh.eye;
      const e = sh.hammer ? [0.5 - 0.02, -0.012, sh.hammer[0] * 0.98] as V3 : at(eu, Math.PI * ephi), c: V3 = [e[0], e[1], e[2] * s * (sh.hammer ? 1 : 1.02)];
      const nn: V3 = sh.hammer ? [0, 0, s] : [0.3, 0.1, s], segs = lod ? 4 : 6;
      const ring = fv(add(c, nn, 0.002), nn, [0.03, 0.03, 0.035], eu, ephi * Math.PI, 0.5, 0.1, 0.2), cs = m.p.length / 3;
      for (let k = 0; k < segs; k++) {
        const a = (k / segs) * Math.PI * 2, rx = sh.hammer ? [Math.cos(a) * er, Math.sin(a) * er, 0] : [Math.cos(a) * er, Math.sin(a) * er, -0.004 * s];
        fv([c[0] + rx[0], c[1] + rx[1], c[2] + rx[2]], nn, lin(iris), eu, ephi * Math.PI, 0.5, 0.3, 0.3);
      }
      for (let k = 0; k < segs; k++) s > 0 ? m.tri(ring, cs + k, cs + ((k + 1) % segs)) : m.tri(ring, cs + ((k + 1) % segs), cs + k);
    }
  }
  return m;
}

/** every model, once (the place worker's `sealife.models`); `rocks` false: without the rocks, whose levels are left empty (the rivers draw
 *  none of them: src/render/fountain/riverLifeDraw.ts) */
export async function seaModels(rocks = true): Promise<SeaModels> {
  if (rocks) await init();
  const plants: SeaMesh[][] = [];
  for (const p of PLANTS) {
    if (ROCKS.includes(p.id)) { plants.push(rocks ? await rockLevels(p.id) : []); continue; }
    // (a plant's surge is its vertices' flex times its kind's sway)
    plants.push([0, 1, 2].map((lod) => {
      const g = PLANT_MAKERS[p.id](lod).done();
      for (let v = 0; v < g.ext.length; v += 4) g.ext[v] = Math.round(g.ext[v] * p.sway);
      return g;
    }));
  }
  const fish = FISH.map((f) => [0, 1].map((lod) => fishModel(f.id, lod).done()));
  let bytes = 0;
  for (const g of [...plants.flat(), ...fish.flat()]) bytes += g.pos.byteLength + g.nrm.byteLength + g.col.byteLength + g.ext.byteLength + g.idx.byteLength + (g.body?.byteLength ?? 0);
  return { plants, fish, bytes };
}

/** the arrays of the models, to transfer */
export function seaModelsTransfer(s: SeaModels): ArrayBuffer[] {
  return [...s.plants.flat(), ...s.fish.flat()].flatMap((g) => [g.pos.buffer, g.nrm.buffer, g.col.buffer, g.ext.buffer, g.idx.buffer, ...(g.body ? [g.body.buffer] : [])]) as ArrayBuffer[];
}
