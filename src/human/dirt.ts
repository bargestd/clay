// Dirt and stains on the skin, the clothes and the hair (Kobina, 2 Dec 2026: "let's make clothing and body dirt and
// stains. let's do thorough research to achieve the best AAA like GTA 6 results at the lowest cost possible"; the
// research and the choice: docs/adam/adr/0045-dirt-and-stains.md).
//
// What AAA games show, and what it is here:
// - dirt that builds up (dust, grime, mud, sand, a sweat's salt): an order for each vertex, the level at which it shows
//   there, as the wet's (wet.ts): grime on what touches things first (palms, soles, knees, elbows, the seat, hems,
//   cuffs, collars), dust on what faces up, mud from the ground with spatter over it and up the backs of the legs;
// - stains where something happened (blood, a spill, oil, grass, paint): each a place on the rest, a size, a drip. Their
//   signed distance is written a vertex, the nearest stain's, in one of four channels (a channel a kind of stuff); the
//   pixel reads the interpolated distance and gives it its edge: wandering by noise, running down in streaks, drops
//   round it. An interpolated distance keeps a sharp edge between vertices a centimetre apart, and any number of stains
//   costs a pixel the same;
// - what a liquid does to what it is on: it takes light by its thickness (the surface's own colour times the liquid's
//   transmittance to the thickness), so wine on white reads wine and blood on black cloth is only a sheen. Mud, sand,
//   paint and dust cover instead;
// - wet or dry: mud and blood are dark and glossy fresh, matte and lighter (mud) or browner (blood) dried, mud cracked;
// - water: the wet's rain and waterline rinse what they reach (the pixel's own water share), the levels wash down with
//   it, and what the water's line took stays off (washed).
//
// Cost: nothing while clean (a branch on uniforms). No texture unit, no render target, no extra pass, no draw: the
// orders and fields are two bytes-quads an attribute on a garment (8 B a vertex) and one more texel a vertex in the
// wet's body texture (the skin's program has no attribute and no texture unit to spare). Made once when first dirty, and
// the fields again when a stain is added or grows. A pixel: three value noises, and what is on (each behind its
// uniform); the drops' lattices only where mud or a stain spatters, the grains only up close.
import * as THREE from 'three';
import { BODY_REGIONS, landmarkAt, type BodyContract, type LandmarkName } from './contract';
import { wetGrid, type WetGrid } from './wet';

type RGB = [number, number, number];

// ---- what it is made of (linear colours)

export interface Soil { id: string; name: string; rgb: RGB }
/** the ground it comes from, dry (mud is its wet, darker) */
export const SOILS: readonly Soil[] = [
  { id: 'earth', name: 'Brown earth', rgb: [0.205, 0.137, 0.082] },
  { id: 'laterite', name: 'Laterite', rgb: [0.318, 0.117, 0.045] },
  { id: 'clay', name: 'Pale clay', rgb: [0.361, 0.291, 0.205] },
  { id: 'ash', name: 'Cement, ash', rgb: [0.296, 0.287, 0.270] },
  { id: 'black', name: 'Black soil', rgb: [0.062, 0.051, 0.040] },
];
const SAND: RGB = [0.485, 0.386, 0.246];

/** a kind of stain: `t` its colour on white at a thickness of one (fresh, and aged: Kubelka and Munk's tint), `body` the colour it scatters itself
 *  where thick (and how much of it shows: `cover`), `ring` how much darker the edge it dried at, `gloss` fresh and aged,
 *  `run` how it lies (1 runs down in streaks, 0 a pool, -1 a smear), `spatter` how far drops fly, `thick` how much lies */
export interface StainKind {
  name: string; t: [RGB, RGB]; body: [RGB, RGB]; cover: number; ring: number; gloss: [number, number]; run: number; spatter: number; thick: number;
  /** its colour is the stain's own (paint) */
  own?: boolean;
}
export const STAIN_KINDS = {
  blood: { name: 'Blood', t: [[0.26, 0.011, 0.011], [0.1, 0.026, 0.017]], body: [[0.105, 0.0038, 0.0034], [0.04, 0.0105, 0.0072]], cover: 0.45, ring: 0.25, gloss: [0.9, 0.1], run: 1, spatter: 1, thick: 1.1 },
  coffee: { name: 'Coffee', t: [[0.23, 0.12, 0.058], [0.3, 0.175, 0.095]], body: [[0.06, 0.032, 0.015], [0.06, 0.032, 0.015]], cover: 0, ring: 1.1, gloss: [0.5, 0], run: 0.9, spatter: 0.4, thick: 1 },
  wine: { name: 'Wine', t: [[0.25, 0.035, 0.06], [0.24, 0.07, 0.1]], body: [[0.07, 0.006, 0.014], [0.05, 0.012, 0.02]], cover: 0, ring: 0.65, gloss: [0.5, 0], run: 0.9, spatter: 0.5, thick: 0.9 },
  sauce: { name: 'Sauce', t: [[0.5, 0.1, 0.05], [0.42, 0.12, 0.06]], body: [[0.33, 0.036, 0.012], [0.2, 0.03, 0.013]], cover: 0.9, ring: 0.15, gloss: [0.6, 0.15], run: 0.25, spatter: 0.35, thick: 1.3 },
  oil: { name: 'Oil, grease', t: [[0.1, 0.088, 0.07], [0.11, 0.095, 0.075]], body: [[0.014, 0.0125, 0.011], [0.016, 0.0145, 0.0125]], cover: 0.4, ring: 0.1, gloss: [0.6, 0.35], run: -0.75, spatter: 0.15, thick: 0.9 },
  grass: { name: 'Grass', t: [[0.3, 0.37, 0.1], [0.36, 0.37, 0.14]], body: [[0.06, 0.085, 0.015], [0.07, 0.075, 0.022]], cover: 0.12, ring: 0, gloss: [0, 0], run: -1, spatter: 0, thick: 1.5 },
  paint: { name: 'Paint', t: [[0.9, 0.9, 0.9], [0.9, 0.9, 0.9]], body: [[0.8, 0.8, 0.78], [0.8, 0.8, 0.78]], cover: 1, ring: 0, gloss: [0.5, 0.3], run: 0.45, spatter: 0.9, thick: 1.4, own: true },
} as const satisfies Record<string, StainKind>;
export type StainKindId = keyof typeof STAIN_KINDS;
export const STAIN_IDS = Object.keys(STAIN_KINDS) as StainKindId[];

/** a stain on the character: where it struck the rest (m) and the surface's normal there, its radius (m), how far it
 *  runs down (m), how much of it there is (0..1), how far its drops fly (0..1, its kind's at 1) */
export interface Stain {
  kind: StainKindId; at: RGB; n: RGB; r: number; drip: number; spatter: number;
  /** from inside out (a wound: the skin's part smaller than the cloth's), or from outside in (the inner layers' smaller) */
  from: 'in' | 'out';
  /** a wound's soak growing: the radius it ends at and its pace (s; none: as it is) */
  grow?: { r: number; seconds: number };
  /** how long it has been there (s) */
  age?: number;
  /** the body's render vertex it was put by, and how far it is from it: it goes with it to another body */
  by?: { v: number; d: RGB };
}

// ---- the levels

/** a surface's dirt: dust, grime, sand, salt (0..1), mud (0..1) to its line (m on the rest) with its spatter's reach
 *  over it (m) and how wet it is (0 dried), the line water washed to (m) and how much it took there (0..1) */
export interface DirtLevels { dust: number; grime: number; sand: number; salt: number; mud: number; line: number; reach: number; mudWet: number; washLine: number; washed: number }
export const CLEAN: Readonly<DirtLevels> = { dust: 0, grime: 0, sand: 0, salt: 0, mud: 0, line: 0, reach: 0, mudWet: 0, washLine: 0, washed: 0 };
export const isDirty = (l: DirtLevels): boolean => l.dust > 0 || l.grime > 0 || l.sand > 0 || l.salt > 0 || l.mud > 0;
export type DirtSurface = 'skin' | 'cloth' | 'hair';

/** what dirties a character, now: the dust in the air (0..1), the work they do with their hands and knees (0..1), how
 *  deep they stand in mud (m) and how fast they go through it (0..1: the spatter), the sand they lie or fall in (0..1),
 *  how hard it rains (0..1), the water's height on them (m) and the sweat dried on them so far (0..1) */
export interface DirtWeather { dust: number; work: number; mud: number; speed: number; sand: number; rain: number; water: number; sweat: number }
export const NO_DIRT: Readonly<DirtWeather> = { dust: 0, work: 0, mud: 0, speed: 0, sand: 0, rain: 0, water: 0, sweat: 0 };

/** each surface's pace (seconds): dust settling, grime from work, rain washing each off, mud drying */
const PACE = {
  skin: { dust: 900, grime: 1500, wash: 45, washMud: 90, washGrime: 600, sandFall: 400, dry: 500 },
  cloth: { dust: 600, grime: 2400, wash: 120, washMud: 400, washGrime: 6000, sandFall: 900, dry: 900 },
  hair: { dust: 700, grime: 4000, wash: 120, washMud: 300, washGrime: 3000, sandFall: 1200, dry: 600 },
} as const;
/** blood and spills: matte in this long, brown in this (s) */
const STAIN_DRY = 300, STAIN_OLD = 2400;

export class DirtSim {
  readonly skin: DirtLevels = { ...CLEAN };
  readonly cloth: DirtLevels = { ...CLEAN };
  readonly hair: DirtLevels = { ...CLEAN };
  stains: Stain[] = [];
  soil: Soil = SOILS[0];
  /** the paint's colour (linear) */
  paint: RGB = [0.8, 0.8, 0.78];
  /** how dried the stains are (0 fresh, 1 old): the editor's, over each stain's own age */
  stainAge = 0;
  /** the stains' number: a surface's fields are made again when it changes */
  stamp = 0;

  set(l: Partial<Record<DirtSurface, Partial<DirtLevels>>>): void { for (const s of ['skin', 'cloth', 'hair'] as const) Object.assign(this[s], CLEAN, l[s]); }
  add(s: Stain): void { this.stains = [...this.stains, s]; this.stamp++; }
  setStains(s: Stain[]): void { this.stains = s; this.stamp++; }
  get dirty(): boolean { return this.stains.length > 0 || isDirty(this.skin) || isDirty(this.cloth) || isDirty(this.hair); }

  /** a rinse of the levels: `share` of what water takes off taken off, what sets (grime, cloth's mud) less of it */
  wash(share: number): void {
    const k = Math.min(1, Math.max(0, share));
    for (const s of ['skin', 'cloth', 'hair'] as const) {
      const l = this[s], set = s === 'cloth' ? 0.35 : 0.8;
      l.dust *= 1 - k; l.sand *= 1 - 0.9 * k; l.mud *= 1 - (s === 'cloth' ? 0.75 : 0.95) * k; l.salt *= 1 - k; l.grime *= 1 - set * k;
      for (const f of ['dust', 'sand', 'mud', 'salt', 'grime'] as const) if (l[f] < 0.01) l[f] = 0;
    }
  }

  /** `dt` seconds of it. True when anything changed */
  step(dt: number, w: DirtWeather): boolean {
    if (dt <= 0) return false;
    let changed = false;
    const to = (v: number, want: number, tau: number) => v + (want - v) * (1 - Math.exp(-dt / tau));
    for (const s of ['skin', 'cloth', 'hair'] as const) {
      const l = this[s], p = PACE[s], was = JSON.stringify(l);
      if (w.dust > l.dust) l.dust = to(l.dust, w.dust, p.dust / Math.max(0.05, w.dust));
      if (w.work > l.grime) l.grime = to(l.grime, w.work, p.grime / Math.max(0.05, w.work));
      if (w.sand > l.sand) l.sand = to(l.sand, w.sand, 2);
      else if (l.sand > 0) l.sand = to(l.sand, 0, p.sandFall);
      if (w.mud > 0) { l.mud = to(l.mud, 1, 1.5); l.line = Math.max(l.line, w.mud); l.reach = Math.max(l.reach, 0.04 + 0.5 * w.speed); l.mudWet = 1; }
      else if (l.mudWet > 0) l.mudWet = to(l.mudWet, 0, p.dry);
      if (s === 'cloth' && w.sweat > l.salt) l.salt = w.sweat;
      if (w.rain > 0) { l.dust = to(l.dust, 0, p.wash / w.rain); l.mud = to(l.mud, 0, p.washMud / w.rain); l.sand = to(l.sand, 0, p.wash / w.rain); l.grime = to(l.grime, 0, p.washGrime / w.rain); if (l.mud > 0) l.mudWet = Math.max(l.mudWet, w.rain); }
      if (w.water > 0) { l.washLine = Math.max(l.washLine, w.water); l.washed = to(l.washed, s === 'cloth' ? 0.8 : 0.97, 12); }
      if (l.mudWet < 0.01) l.mudWet = 0;
      for (const f of ['dust', 'sand', 'mud', 'grime'] as const) if (l[f] < 0.004) l[f] = 0;
      // (nothing left for the washed line to keep off)
      if (!isDirty(l)) { l.washLine = l.washed = 0; l.line = l.reach = l.mudWet = 0; }
      if (JSON.stringify(l) !== was) changed = true;
    }
    if (this.stains.length) {
      let grew = false;
      for (const s of this.stains) {
        const a = s.age ?? 0;
        s.age = a + dt;
        if (s.grow && a < 4 * s.grow.seconds) grew = true;
      }
      if (grew) this.stamp++;
      const old = Math.max(this.stainAge, Math.min(1, this.stains.reduce((m, s) => Math.min(m, s.age ?? 0), Infinity) / STAIN_OLD));
      if (old !== this.stainAge) { this.stainAge = old; changed = true; }
      changed = changed || grew;
    }
    return changed;
  }
}

/** the stains washed by `k`: smaller, fainter past them, never wholly off (a stain sets) */
export const washStains = (stains: Stain[], k: number): Stain[] => (k <= 0 ? stains
  : stains.map((x) => ({ ...x, r: x.r * (1 - 0.35 * k), drip: x.drip * (1 - 0.5 * k), spatter: x.spatter * (1 - k), ...(x.grow ? { grow: { ...x.grow, r: x.grow.r * (1 - 0.35 * k) } } : {}) })));

/** a stain's radius now (its soak grown) */
export function stainRadius(s: Stain): number {
  if (!s.grow) return s.r;
  return s.r + (s.grow.r - s.r) * (1 - Math.exp(-(s.age ?? 0) / s.grow.seconds));
}

// ---- the uniforms

/** the channels: which kinds lie in which (the first four kinds on the character, in order) */
export function stainChannels(stains: readonly Stain[]): StainKindId[] {
  const out: StainKindId[] = [];
  for (const s of stains) if (!out.includes(s.kind) && out.length < 4) out.push(s.kind);
  return out;
}

export interface DirtUniforms {
  /** x dust, y grime, z sand, w salt */
  uDirtK: { value: THREE.Vector4 };
  /** x mud, y its line (m), z how wet, w its spatter's reach (m) */
  uDirtM: { value: THREE.Vector4 };
  /** x the washed line (m), y how much it took, z unused, w any stain */
  uDirtW: { value: THREE.Vector4 };
  /** the soil's and the sand's colours */
  uDirtSoil: { value: THREE.Vector3 };
  uDirtSand: { value: THREE.Vector3 };
  /** a channel's: its colour on white rgb, how much its own colour covers; its own colour rgb, its ring; its gloss, run,
   *  spatter and thickness */
  uDirtA: { value: THREE.Vector4[] };
  uDirtB: { value: THREE.Vector4[] };
  uDirtP: { value: THREE.Vector4[] };
}
const four = () => Array.from({ length: 4 }, () => new THREE.Vector4());
export function dirtUniforms(): DirtUniforms {
  return {
    uDirtK: { value: new THREE.Vector4() }, uDirtM: { value: new THREE.Vector4() }, uDirtW: { value: new THREE.Vector4() },
    uDirtSoil: { value: new THREE.Vector3(...SOILS[0].rgb) }, uDirtSand: { value: new THREE.Vector3(...SAND) },
    uDirtA: { value: four() }, uDirtB: { value: four() }, uDirtP: { value: four() },
  };
}
/** a surface's uniforms from the sim */
export function setDirtUniforms(u: DirtUniforms, sim: DirtSim, s: 'skin' | 'cloth'): void {
  const l = sim[s], any = sim.stains.length > 0;
  u.uDirtK.value.set(l.dust, l.grime, l.sand, l.salt);
  u.uDirtM.value.set(l.mud, l.line, l.mudWet, l.reach);
  u.uDirtW.value.set(l.washLine, l.washed, 0, any ? 1 : 0);
  u.uDirtSoil.value.set(...sim.soil.rgb);
  const ch = stainChannels(sim.stains), old = sim.stainAge;
  // (gloss goes in minutes, long before the colour turns)
  const dry = Math.min(1, (old * STAIN_OLD) / STAIN_DRY), mix = (a: number, b: number, k: number) => a + (b - a) * k;
  for (let c = 0; c < 4; c++) {
    const A = u.uDirtA.value[c], B = u.uDirtB.value[c], P = u.uDirtP.value[c];
    if (!ch[c]) { A.set(1, 1, 1, 0); B.set(0, 0, 0, 0); P.set(0, 0, 0, 0); continue; }
    const k: StainKind = STAIN_KINDS[ch[c]];
    A.set(mix(k.t[0][0], k.t[1][0], old), mix(k.t[0][1], k.t[1][1], old), mix(k.t[0][2], k.t[1][2], old), k.cover);
    const b: RGB = k.own ? sim.paint : [mix(k.body[0][0], k.body[1][0], old), mix(k.body[0][1], k.body[1][1], old), mix(k.body[0][2], k.body[1][2], old)];
    B.set(b[0], b[1], b[2], k.ring * (0.4 + 0.6 * dry));
    P.set(mix(k.gloss[0], k.gloss[1], dry), k.run, k.spatter, k.thick);
  }
}

// ---- the orders: where dirt shows first

/** the signed distance a field's byte spans (m): 0 is R outside every stain, 255 R inside one */
export const STAIN_R = 0.06;

/** the body for its orders: as the wet's (wet.ts WetBodyIn), with its triangles */
export interface DirtBodyIn { pos: Float32Array; nrm: Float32Array; count: number; src: Uint32Array | null; contract: BodyContract | null; height: number; index: ArrayLike<number>; tris: number }

/** how hollow the surface is at each vertex (0.5 flat or a limb's round, 1 a crease, 0 a ridge): its curvature (1/m), by
 *  its neighbours' mean along its normal over their distance. `weld` the vertex each is a copy of (a UV seam's) */
export function hollows(pos: ArrayLike<number>, nrm: ArrayLike<number>, n: number, index: ArrayLike<number>, tris: number, weld: ArrayLike<number> | null): Float32Array {
  const m = weld ? Math.max(0, ...maxOf(weld, n)) + 1 : n;
  const sx = new Float32Array(m), sy = new Float32Array(m), sz = new Float32Array(m), k = new Float32Array(m), e2 = new Float32Array(m);
  const of = (v: number) => (weld ? weld[v] : v);
  for (let t = 0; t < tris; t++) for (let e = 0; e < 3; e++) {
    const a = index[3 * t + e], b = index[3 * t + ((e + 1) % 3)];
    if (a >= n || b >= n || a === b) continue;
    const i = of(a), j = of(b), q = (pos[3 * a] - pos[3 * b]) ** 2 + (pos[3 * a + 1] - pos[3 * b + 1]) ** 2 + (pos[3 * a + 2] - pos[3 * b + 2]) ** 2;
    sx[i] += pos[3 * b]; sy[i] += pos[3 * b + 1]; sz[i] += pos[3 * b + 2]; k[i]++; e2[i] += q;
    sx[j] += pos[3 * a]; sy[j] += pos[3 * a + 1]; sz[j] += pos[3 * a + 2]; k[j]++; e2[j] += q;
  }
  const out = new Float32Array(n).fill(0.5);
  for (let v = 0; v < n; v++) {
    const i = of(v);
    if (!k[i] || !(e2[i] > 0)) continue;
    const dx = sx[i] / k[i] - pos[3 * v], dy = sy[i] / k[i] - pos[3 * v + 1], dz = sz[i] / k[i] - pos[3 * v + 2];
    const c = (2 * k[i] * (dx * nrm[3 * v] + dy * nrm[3 * v + 1] + dz * nrm[3 * v + 2])) / e2[i];
    // (a limb is round at 15 to 30 a metre, a finger at 100: a ridge is sharper; any hollow of 15 and more is a crease)
    out[v] = c > 0 ? 0.5 + 0.5 * Math.min(1, c / 45) : 0.5 - 0.5 * Math.min(1, Math.max(0, -c - 60) / 240);
  }
  return out;
}
/** [the largest of the first n] (a spread of thousands would overflow the stack) */
function maxOf(a: ArrayLike<number>, n: number): [number] { let m = 0; for (let i = 0; i < n; i++) if (a[i] > m) m = a[i]; return [m]; }

/** The body's orders, four a vertex (0..1): x when grime shows (small first), y how much dust settles, z how hollow,
 *  w how much mud is thrown up it from behind */
export function bodyDirtOrders(b: DirtBodyIn): Float32Array {
  const n = b.pos.length / 3, out = new Float32Array(4 * n), p = b.pos, N = b.nrm, c = b.contract, src = b.src;
  const region = new Uint8Array(n).fill(255);
  const blobs: [RGB, RGB, number, (nx: number, ny: number, nz: number) => boolean][] = [];
  const any = () => true;
  let nose: RGB | null = null;
  if (c && src) {
    const base = new Float32Array(3 * c.labels.length);
    for (let v = 0; v < Math.min(b.count, src.length); v++) { const s = src[v]; base[3 * s] = p[3 * v]; base[3 * s + 1] = p[3 * v + 1]; base[3 * s + 2] = p[3 * v + 2]; region[v] = c.labels[s] ?? 255; }
    const at = (k: LandmarkName) => landmarkAt(c.json.landmarks[k], base) as unknown as RGB;
    const h = b.height / 1.75, crotch = at('crotch');
    for (const s of ['L', 'R'] as const) {
      const knee = at(`knee.${s}`), elbow = at(`elbow.${s}`), hip = at(`hip.${s}`), heel = at(`heel.${s}`);
      blobs.push([knee, [0.085 * h, 0.1 * h, 0.1 * h], 0.1, (_x, _y, z) => z > 0.1]);
      blobs.push([elbow, [0.055 * h, 0.06 * h, 0.06 * h], 0.16, any]);
      blobs.push([[hip[0] * 0.55, crotch[1] + 0.09 * h, crotch[2] - 0.11 * h], [0.1 * h, 0.1 * h, 0.1 * h], 0.22, (_x, _y, z) => z < -0.1]);
      blobs.push([heel, [0.045 * h, 0.045 * h, 0.05 * h], 0.06, any]);
    }
    nose = at('noseBridge');
  }
  const R = (id: (typeof BODY_REGIONS)[number]) => BODY_REGIONS.indexOf(id);
  const FACE = R('face'), SCALP = R('scalp'), NECK = R('neck'), TORSO = R('torso');
  const hollow = hollows(p, N, Math.min(n, b.count), b.index, b.tris, src);
  for (let v = 0; v < Math.min(n, b.count); v++) {
    const x = p[3 * v], y = p[3 * v + 1], z = p[3 * v + 2], nx = N[3 * v], ny = N[3 * v + 1], nz = N[3 * v + 2], r = region[v];
    let o = 0.75, back = 0;
    if (r === 255) { const h = y / b.height; o = h < 0.1 ? 0.15 : h < 0.3 ? 0.4 : 0.75; back = h < 0.35 ? Math.max(0, -nz) : 0; }
    else if (r === FACE) {
      // (the cheeks, the brow and the bridge catch what a forearm wipes; round the eyes and the lips stays cleaner)
      o = 0.5;
      if (nose) { const dx = Math.abs(x - nose[0]), dy = y - nose[1]; if (dy > 0.025) o = 0.44; else if (dx > 0.03 && dy > -0.07) o = 0.42; else if (dx < 0.018 && dy > -0.045) o = 0.4; if (dx > 0.012 && dx < 0.045 && Math.abs(dy) < 0.016) o = 0.72; }
    } else if (r === SCALP) o = 0.7;
    else if (r === NECK) o = 0.42;
    else if (r === TORSO) o = 0.72;
    else {
      const name = BODY_REGIONS[r], side = name.endsWith('.L') ? 1 : -1;
      if (name.startsWith('hand')) o = nx * side < -0.1 || ny < -0.3 ? 0.06 : 0.24;
      else if (name.startsWith('forearm')) o = 0.42;
      else if (name.startsWith('upperArm')) o = 0.68;
      else if (name.startsWith('thigh')) { o = nz > 0.2 ? 0.5 : 0.62; back = 0.45 * Math.max(0, -nz); }
      else if (name.startsWith('shin')) { o = 0.42; back = Math.max(0.15, -nz); }
      else if (name.startsWith('toes')) { o = ny < -0.3 ? 0.03 : 0.12; back = 0.6; }
      else { o = ny < -0.3 ? 0.03 : 0.22; back = 0.7; }
    }
    for (const [at, rad, w, facing] of blobs) {
      if (!facing(nx, ny, nz)) continue;
      const dx = (x - at[0]) / rad[0], dy = (y - at[1]) / rad[1], dz = (z - at[2]) / rad[2], d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (d < 1.6) o = Math.min(o, w + 0.6 * Math.max(0, d - 0.45));
    }
    out[4 * v] = Math.min(1, Math.max(0.01, o));
    out[4 * v + 1] = settles(ny, hollow[v]);
    out[4 * v + 2] = hollow[v];
    out[4 * v + 3] = Math.min(1, back);
  }
  return out;
}
/** how much dust settles on a facing: what faces up, a little on every side, more in a hollow */
const settles = (ny: number, hollow: number) => Math.min(1, Math.max(0, 0.16 + 0.84 * smooth(-0.15, 0.85, ny) + 0.25 * (hollow - 0.5)));
const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** how far from an opening (a hem, a cuff, a collar) the cloth is soiled by it (m) */
const EDGE = 0.045;

/** A garment's orders, as the body's: its grime the skin's under it and its own edges' (hems, cuffs, the collar), a
 *  shoe's from its sole up; its dust by its own facing. `flip` (out) is each vertex's facing turned outward */
export function garmentDirtOrders(g: { pos: Float32Array; nrm: Float32Array; index: ArrayLike<number>; layer: string; openings: { name: string; loopVertexIds: ArrayLike<number> }[] },
  body: { pos: Float32Array; nrm: Float32Array; order: Float32Array; count: number; grid?: WetGrid }, height: number, flip: Int8Array): Uint8Array {
  const n = g.pos.length / 3, out = new Uint8Array(4 * n), grid = body.grid ?? wetGrid(body.pos, body.count);
  body.grid = grid;
  const shoe = g.layer === 'feet';
  let low = Infinity, high = -Infinity;
  if (shoe) for (let v = 0; v < n; v++) { low = Math.min(low, g.pos[3 * v + 1]); high = Math.max(high, g.pos[3 * v + 1]); }
  // (each opening's loop, thinned: a few centimetres between its points do for a band of four)
  const loops = g.openings.map((o) => {
    const at: number[] = [], k = Math.max(1, Math.floor(o.loopVertexIds.length / 96));
    for (let i = 0; i < o.loopVertexIds.length; i += k) { const v = o.loopVertexIds[i]; if (v < n) at.push(g.pos[3 * v], g.pos[3 * v + 1], g.pos[3 * v + 2]); }
    const leg = /^(leg|ankle|hem)/.test(o.name);
    return { at, order: /^(cuff|sleeve)/.test(o.name) ? 0.2 : /^neck|collar/.test(o.name) ? 0.26 : leg ? 0.14 : 0.4 };
  });
  const nrm = new Float32Array(3 * n);
  const near = new Int32Array(n);
  for (let v = 0; v < n; v++) {
    const [k] = grid.nearest(g.pos[3 * v], g.pos[3 * v + 1], g.pos[3 * v + 2], body.pos);
    near[v] = k;
    const f = k >= 0 && g.nrm[3 * v] * body.nrm[3 * k] + g.nrm[3 * v + 1] * body.nrm[3 * k + 1] + g.nrm[3 * v + 2] * body.nrm[3 * k + 2] < 0 ? -1 : 1;
    flip[v] = f;
    nrm[3 * v] = f * g.nrm[3 * v]; nrm[3 * v + 1] = f * g.nrm[3 * v + 1]; nrm[3 * v + 2] = f * g.nrm[3 * v + 2];
  }
  const weld = new Map<string, number>(), id = new Int32Array(n);
  for (let v = 0; v < n; v++) {
    const q = `${Math.round(g.pos[3 * v] * 1e4)},${Math.round(g.pos[3 * v + 1] * 1e4)},${Math.round(g.pos[3 * v + 2] * 1e4)}`;
    let i = weld.get(q);
    if (i === undefined) { i = weld.size; weld.set(q, i); }
    id[v] = i;
  }
  const hollow = hollows(g.pos, nrm, n, g.index, g.index.length / 3, id);
  for (let v = 0; v < n; v++) {
    const x = g.pos[3 * v], y = g.pos[3 * v + 1], z = g.pos[3 * v + 2], k = near[v], ny = nrm[3 * v + 1], nz = nrm[3 * v + 2];
    let o = k >= 0 ? body.order[4 * k] : 0.7, back = k >= 0 ? body.order[4 * k + 3] : 0;
    if (shoe) { o = 0.04 + 0.5 * Math.min(1, (y - low) / Math.max(0.08, Math.min(0.16, high - low))); back = 0.75; }
    else {
      for (const l of loops) {
        let d2 = Infinity;
        for (let i = 0; i < l.at.length; i += 3) { const dx = x - l.at[i], dy = y - l.at[i + 1], dz = z - l.at[i + 2], d = dx * dx + dy * dy + dz * dz; if (d < d2) d2 = d; }
        const d = Math.sqrt(d2);
        if (d < 2 * EDGE) o = Math.min(o, l.order + 0.55 * Math.max(0, d - 0.25 * EDGE) / EDGE);
      }
      if (y < 0.5 * height && back === 0) back = 0.5 * Math.max(0, -nz);
    }
    out[4 * v] = Math.round(255 * Math.min(1, Math.max(0.01, o)));
    out[4 * v + 1] = Math.round(255 * settles(ny, hollow[v]));
    out[4 * v + 2] = Math.round(255 * hollow[v]);
    out[4 * v + 3] = Math.round(255 * Math.min(1, back));
  }
  return out;
}

// ---- the stains' fields

/** The stains' fields on a surface, four bytes a vertex (a channel a kind): the signed distance into the nearest stain
 *  (m) over ±STAIN_R, 0 past it. A drip's way down is a shallow tail under the edge which the pixel's streaks come up
 *  through, fewer the further down; a spattered stain falls off slower outside, which is where its drops are */
export function stainField(stains: readonly Stain[], pos: ArrayLike<number>, nrm: ArrayLike<number>, n: number, surface: 'skin' | 'cloth', out: Uint8Array, flip: Int8Array | null = null): boolean {
  out.fill(0);
  const ch = stainChannels(stains);
  let any = false;
  for (const s of stains) {
    const c = ch.indexOf(s.kind);
    if (c < 0) continue;
    const k: StainKind = STAIN_KINDS[s.kind];
    const r = stainRadius(s) * (surface === 'skin' ? (s.from === 'in' ? 0.45 : 0.85) : 1), drip = s.drip * (surface === 'cloth' ? 0.8 : 1);
    const sp = Math.min(1, s.spatter * (k.spatter > 0 ? 1 : 0)), out1 = sp > 0.02 ? 0.28 + 3.2 * (1 - sp) ** 4 : 4;
    const reach = Math.max(1.5 * r + STAIN_R / Math.min(1, out1), r + drip + 0.02);
    const [ax, ay, az] = s.at, [nx, ny, nz] = s.n;
    // (across the body, level: the drip's own breadth is along it)
    // (its outline: lobes of its own a third of its radius in and out; a smear longer one way)
    const seed = 12.9898 * ax + 78.233 * ay + 37.719 * az, ph = [seed * 7, seed * 13, seed * 29], rub = Math.max(0, -k.run);
    let tx = nz, tz = -nx; const tl = Math.hypot(tx, tz) || 1; tx /= tl; tz /= tl;
    for (let v = 0; v < n; v++) {
      const dx = pos[3 * v] - ax, dy = pos[3 * v + 1] - ay, dz = pos[3 * v + 2] - az;
      if (dx > reach || dx < -reach || dy > reach || dy < -reach || dz > reach || dz < -reach) continue;
      const f = flip ? flip[v] : 1;
      // (what faces the other way is another part of the body: the arm's inside by the chest)
      const face = f * (nrm[3 * v] * nx + nrm[3 * v + 1] * ny + nrm[3 * v + 2] * nz);
      if (face < -0.25) continue;
      const h = dx * nx + dy * ny + dz * nz;
      // (an inner layer's part of a spill, an outer one's of a wound: smaller by how far through)
      const through = s.from === 'out' ? Math.max(0, -h - 0.004) : 0;
      const side = Math.sqrt(Math.max(0, dx * dx + dy * dy + dz * dz - 0.6 * h * h));
      const lx = dx * tx + dz * tz, an = Math.atan2(dy, lx), la = Math.cos(an - ph[0]);
      const lobe = 1 + 0.16 * Math.sin(2 * an + ph[0]) + 0.13 * Math.sin(3 * an + ph[1]) + 0.1 * Math.sin(5 * an + ph[2]);
      let d = r * lobe - side * (1 - 0.3 * rub * (2 * la * la - 1)) - Math.min(0.6 * r, 0.8 * through);
      if (d < 0) d *= out1;
      if (drip > 0 && dy < 0 && -dy < r + drip) {
        const a = Math.max(0, -dy - 0.35 * r) / (drip + 0.65 * r), l = Math.abs(dx * tx + dz * tz);
        const w = r * (0.72 - 0.3 * a);
        const t = -0.0035 - 0.0135 * a - 1.2 * Math.max(0, l - w) - 0.25 * Math.max(0, Math.abs(h) - 0.07);
        d = Math.max(d, t);
        // (on skin, which soaks nothing up, one run of its own: a few millimetres across, wandering, breaking up as it thins)
        if (surface === 'skin') {
          const lw = Math.abs(dx * tx + dz * tz - 0.0016 * a * Math.sin(95 * dy + ph[0])), w1 = Math.max(0.0012, Math.min(0.45 * r, 0.004) * (1 - 0.6 * a));
          d = Math.max(d, 0.0032 - 0.0085 * a * a - 1.2 * Math.max(0, lw - w1) - 0.25 * Math.max(0, Math.abs(h) - 0.07));
        }
      }
      d -= 0.06 * Math.max(0, 0.25 - face);
      const b = Math.round(255 * Math.min(1, Math.max(0, 0.5 + d / (2 * STAIN_R))));
      if (b > out[4 * v + c]) { out[4 * v + c] = b; any = true; }
    }
  }
  return any;
}

/** the body's orders and fields packed a texel a vertex (RGBA32F, two bytes a channel), written into the wet's body
 *  texture after its own two a vertex (wet.ts bodyWetTexture) */
export function packDirt(order: Float32Array, field: Uint8Array, n: number, out: Float32Array, at: number): void {
  for (let v = 0; v < n; v++) for (let k = 0; k < 4; k++) out[at + 4 * v + k] = Math.round(255 * order[4 * v + k]) + 256 * field[4 * v + k];
}

// ---- stains by name, on any body

/** a place on the body: a landmark, then so far across (outward), up and forward (m at 1.75 m tall) */
export interface StainPlace { mark: LandmarkName; off?: RGB; kind: StainKindId; r: number; drip?: number; spatter?: number; from?: 'in' | 'out'; grow?: { r: number; seconds: number } }

/** the stains of a preset on this body: each place's nearest skin vertex, by its region's facing */
export function placeStains(places: readonly StainPlace[], b: { pos: Float32Array; nrm: Float32Array; count: number; src: Uint32Array; contract: BodyContract; height: number }): Stain[] {
  const base = new Float32Array(3 * b.contract.labels.length), k = b.height / 1.75;
  for (let v = 0; v < Math.min(b.count, b.src.length); v++) { const s = b.src[v]; base[3 * s] = b.pos[3 * v]; base[3 * s + 1] = b.pos[3 * v + 1]; base[3 * s + 2] = b.pos[3 * v + 2]; }
  return places.map((pl) => {
    const m = landmarkAt(b.contract.json.landmarks[pl.mark], base), side = pl.mark.endsWith('.R') ? -1 : 1, o = pl.off ?? [0, 0, 0];
    const x = m[0] + side * o[0] * k, y = m[1] + o[1] * k, z = m[2] + o[2] * k;
    let best = 0, bd = Infinity;
    for (let v = 0; v < b.count; v++) { const dx = b.pos[3 * v] - x, dy = b.pos[3 * v + 1] - y, dz = b.pos[3 * v + 2] - z, d = dx * dx + dy * dy + dz * dz; if (d < bd) { bd = d; best = v; } }
    const K: StainKind = STAIN_KINDS[pl.kind];
    return { kind: pl.kind, at: [b.pos[3 * best], b.pos[3 * best + 1], b.pos[3 * best + 2]], n: [b.nrm[3 * best], b.nrm[3 * best + 1], b.nrm[3 * best + 2]],
      r: pl.r * k, drip: (pl.drip ?? 0) * k, spatter: pl.spatter ?? Math.min(0.6, K.spatter), from: pl.from ?? 'out', by: { v: best, d: [0, 0, 0] }, ...(pl.grow ? { grow: { ...pl.grow, r: pl.grow.r * k } } : {}) };
  });
}

/** the editor's presets: the levels (on the clothes and the skin alike), the soil, and the stains */
export interface DirtPreset { id: string; name: string; dust: number; grime: number; mud: number; sand: number; salt: number; dry?: number; soil?: string; stains?: readonly StainPlace[] }
export const DIRT_PRESETS: readonly DirtPreset[] = [
  { id: 'clean', name: 'Clean', dust: 0, grime: 0, mud: 0, sand: 0, salt: 0 },
  { id: 'dusty', name: 'Dusty road', dust: 0.6, grime: 0.15, mud: 0, sand: 0, salt: 0, soil: 'laterite' },
  { id: 'work', name: 'A day\'s work', dust: 0.25, grime: 0.6, mud: 0, sand: 0, salt: 0.5, soil: 'earth' },
  { id: 'mud', name: 'Muddy', dust: 0.1, grime: 0.3, mud: 0.4, sand: 0, salt: 0, soil: 'earth' },
  { id: 'filthy', name: 'Rolled in mud', dust: 0.2, grime: 0.7, mud: 1, sand: 0, salt: 0, soil: 'earth' },
  { id: 'beach', name: 'Off the beach', dust: 0, grime: 0, mud: 0, sand: 0.6, salt: 0.2 },
  { id: 'mechanic', name: 'Mechanic', dust: 0, grime: 0.5, mud: 0, sand: 0, salt: 0, stains: [
    { mark: 'wrist.L', off: [0, -0.1, 0.01], kind: 'oil', r: 0.06 }, { mark: 'wrist.R', off: [0, -0.1, 0.01], kind: 'oil', r: 0.07 },
    { mark: 'wrist.R', off: [0, 0.1, 0], kind: 'oil', r: 0.04 }, { mark: 'waistFront', off: [0.06, 0.08, 0], kind: 'oil', r: 0.05 },
    { mark: 'waistFront', off: [-0.08, 0.16, 0], kind: 'oil', r: 0.035 }, { mark: 'hip.R', off: [0, -0.16, 0.06], kind: 'oil', r: 0.05 },
    { mark: 'hip.L', off: [0, -0.24, 0.06], kind: 'oil', r: 0.04 }, { mark: 'eye.R', off: [0.03, -0.045, 0], kind: 'oil', r: 0.018 } ] },
  { id: 'fight', name: 'After a fight', dust: 0.25, grime: 0.35, mud: 0, sand: 0, salt: 0.3, stains: [
    { mark: 'noseBridge', off: [0.007, -0.052, 0.01], kind: 'blood', r: 0.0045, drip: 0.03, spatter: 0.06, from: 'out' },
    { mark: 'eye.R', off: [0.018, 0.03, 0], kind: 'blood', r: 0.009, drip: 0.05, spatter: 0.1 },
    { mark: 'wrist.R', off: [0.01, -0.085, 0.01], kind: 'blood', r: 0.022, spatter: 0.3 },
    { mark: 'waistFront', off: [0.03, 0.26, 0.02], kind: 'blood', r: 0.018, drip: 0.05, spatter: 0.9 },
    { mark: 'knee.L', kind: 'blood', r: 0.02, drip: 0.03, spatter: 0.1 } ] },
  { id: 'shot', name: 'Wounded', dust: 0.15, grime: 0.2, mud: 0, sand: 0, salt: 0, stains: [
    { mark: 'shoulderTip.L', off: [-0.06, -0.08, 0.06], kind: 'blood', r: 0.03, drip: 0.2, spatter: 0.5, from: 'in', grow: { r: 0.07, seconds: 5 } },
    { mark: 'waist.R', off: [-0.02, 0.05, 0.05], kind: 'blood', r: 0.02, drip: 0.16, spatter: 0.2, from: 'in', grow: { r: 0.055, seconds: 6 } } ] },
  { id: 'coffee', name: 'Spilt coffee', dust: 0, grime: 0, mud: 0, sand: 0, salt: 0, stains: [
    { mark: 'waistFront', off: [0.05, 0.22, 0.03], kind: 'coffee', r: 0.055, drip: 0.22, spatter: 0.5 }, { mark: 'hip.L', off: [-0.02, -0.14, 0.08], kind: 'coffee', r: 0.028, drip: 0.06 } ] },
  { id: 'grass', name: 'Fell on grass', dust: 0.1, grime: 0.25, mud: 0.05, sand: 0, salt: 0.2, soil: 'earth', stains: [
    { mark: 'knee.L', kind: 'grass', r: 0.055 }, { mark: 'knee.R', off: [0, -0.02, 0], kind: 'grass', r: 0.07 }, { mark: 'elbow.R', kind: 'grass', r: 0.04 },
    { mark: 'hip.R', off: [0, 0.02, 0], kind: 'grass', r: 0.075 } ] },
  { id: 'painter', name: 'Painter', dust: 0.15, grime: 0.15, mud: 0, sand: 0, salt: 0.2, soil: 'ash', stains: [
    { mark: 'waistFront', off: [0.09, 0.2, 0], kind: 'paint', r: 0.014, drip: 0.05, spatter: 1 }, { mark: 'waistFront', off: [-0.1, 0.06, 0], kind: 'paint', r: 0.02, drip: 0.03, spatter: 1 },
    { mark: 'knee.R', off: [0, 0.14, 0], kind: 'paint', r: 0.018, drip: 0.06, spatter: 1 }, { mark: 'wrist.R', off: [0, -0.06, 0], kind: 'paint', r: 0.028, spatter: 0.8 },
    { mark: 'ankle.L', off: [0, 0.16, 0.03], kind: 'paint', r: 0.01, spatter: 1 } ] },
];

/** the surfaces' levels for the editor's amounts: the mud's line by how much (the ankles to the chest), wet unless
 *  dried (`dry` 0..1) */
export function dirtFrom(a: { dust: number; grime: number; mud: number; sand: number; salt: number; dry: number }, height: number): Record<DirtSurface, DirtLevels> {
  const m = a.mud, line = m > 0 ? height * (0.02 + 0.66 * m ** 1.35) : 0, reach = m > 0 ? 0.1 + 0.4 * Math.min(1, 1.6 * m) : 0;
  const l = { ...CLEAN, dust: a.dust, grime: a.grime, sand: a.sand, mud: m > 0 ? 0.35 + 0.65 * m : 0, line, reach, mudWet: m > 0 ? 1 - a.dry : 0 };
  return { skin: { ...l }, cloth: { ...l, salt: a.salt }, hair: { ...l, mud: Math.max(0, (m - 0.75) * 4) } };
}

// ---- the shaders

const DIRT_FUNCS = /* glsl */ `
uniform vec4 uDirtK;
uniform vec4 uDirtM;
uniform vec4 uDirtW;
uniform vec3 uDirtSoil;
uniform vec3 uDirtSand;
uniform vec4 uDirtA[4];
uniform vec4 uDirtB[4];
uniform vec4 uDirtP[4];
// value noise (0..1) with its gradient (yzw)
vec4 chmDirtNoiseD(vec3 x) {
	vec3 i = floor(x), f = fract(x), u = f * f * (3.0 - 2.0 * f), du = 6.0 * f * (1.0 - f);
	// (the eight corners' hashes from the two of each axis)
	vec3 p0 = fract(i * 0.3183099 + 0.1) * 17.0, p1 = fract((i + 1.0) * 0.3183099 + 0.1) * 17.0;
	vec4 X = vec4(p0.x, p1.x, p0.x, p1.x), Y = vec4(p0.yy, p1.yy), XY = X * Y, S = X + Y;
	vec4 lo = fract(XY * p0.z * (S + p0.z)), hi = fract(XY * p1.z * (S + p1.z));
	float a = lo.x, b = lo.y, c = lo.z, d = lo.w, e = hi.x, g = hi.y, h = hi.z, k = hi.w;
	float k1 = b - a, k2 = c - a, k3 = e - a, k4 = a - b - c + d, k5 = a - c - e + h, k6 = a - b - e + g, k7 = -a + b + c - d + e - g - h + k;
	return vec4(a + k1 * u.x + k2 * u.y + k3 * u.z + k4 * u.x * u.y + k5 * u.y * u.z + k6 * u.z * u.x + k7 * u.x * u.y * u.z,
		du * vec3(k1 + k4 * u.y + k6 * u.z + k7 * u.y * u.z, k2 + k5 * u.z + k4 * u.x + k7 * u.z * u.x, k3 + k6 * u.x + k5 * u.y + k7 * u.x * u.y));
}
// (each size's lattice turned its own way: a value noise's cells show along its axes)
const mat3 chmDirtT1 = mat3(0.0, 0.8, 0.6, -0.8, 0.36, -0.48, -0.6, -0.48, 0.64);
const mat3 chmDirtT2 = mat3(0.36, 0.48, -0.8, -0.8, 0.6, 0.0, 0.48, 0.64, 0.6);
vec4 chmDirtTurned(vec3 x, mat3 m) { vec4 q = chmDirtNoiseD(m * x); return vec4(q.x, q.yzw * m); }
float chmDirtNoise(vec3 x) { return chmDirtNoiseD(x).x; }
vec3 chmDirtHash3(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
// drops in a lattice (c in cells): a share \`a\` of the cells has one, each its own size (smaller as the share runs out:
// never cut), longer one way; x its cap's height (0..1), yzw the cap's gradient in cells
vec4 chmDirtDrops(vec3 c, float a, float size) {
	vec3 b = floor(c - 0.5);
	vec4 m = vec4(0.0);
	if (a < 0.015) return m;
	for (int k = 0; k < 8; k++) {
		vec3 cell = b + vec3(float(k & 1), float((k >> 1) & 1), float((k >> 2) & 1));
		vec3 h = chmDirtHash3(cell);
		float q = a - fract(h.x * 5.31 + h.y * 2.17);
		if (q <= 0.0) continue;
		vec3 d = c - cell - 0.5 - (h - 0.5) * 0.6, ax = normalize(h.yzx - 0.5);
		d -= ax * dot(d, ax) * 0.42;
		float r = size * (0.1 + 0.36 * h.z * h.z) * sqrt(min(1.0, q / (0.15 + 0.5 * a)));
		float s = 1.0 - dot(d, d) / (r * r);
		if (s > m.x) m = vec4(s, -2.0 * d / (r * r));
	}
	return m;
}
// dried mud's cracks: how near the edge between two cells of a jittered lattice (0 on it)
float chmDirtCrack(vec3 c) {
	vec3 b = floor(c - 0.5);
	float d1 = 9.0, d2 = 9.0;
	for (int k = 0; k < 8; k++) {
		vec3 cell = b + vec3(float(k & 1), float((k >> 1) & 1), float((k >> 2) & 1));
		vec3 d = c - cell - 0.5 - (chmDirtHash3(cell) - 0.5) * 0.8;
		float q = dot(d, d);
		if (q < d1) { d2 = d1; d1 = q; } else if (q < d2) d2 = q;
	}
	return sqrt(d2) - sqrt(d1);
}
// a colour through it: \`t\` the stain's colour on white at a thickness of one, \`k\` how thick. Kubelka and Munk's: their
// absorptions over scatterings add, so wine on white is wine and on navy nearly nothing
vec3 chmDirtTint(vec3 a, vec3 t, float k) {
	a = clamp(a, 0.006, 0.97);
	vec3 ks = (1.0 - a) * (1.0 - a) / (2.0 * a) + k * (1.0 - t) * (1.0 - t) / (2.0 * max(t, 0.004));
	return 1.0 + ks - sqrt(ks * (ks + 2.0));
}
// what it left: dry matter over the surface (0..1: its light is the matter's own), a gloss (a liquid's film), the
// matter's slope (its height's gradient on the rest)
float chmDirtFilm;
float chmDirtGloss;
vec3 chmDirtG;
// a: the surface's colour; rough: its roughness; p the rest's place; o the orders; s the fields; wet, water: the wet's;
// sweat: its order here (a cloth's salt; 0 none); cav: how deep in the surface's own relief (0..1); por: how it soaks
void chmDirt(inout vec3 a, inout float rough, vec3 p, vec4 o, vec4 s, float wet, float water, float sweat, float cav, float por, bool cloth) {
	chmDirtFilm = 0.0; chmDirtGloss = 0.0; chmDirtG = vec3(0.0);
	float px = max(length(dFdx(p)), length(dFdy(p)));
	// (none of it reaches here: clean skin over muddy boots costs its test alone)
	bool here = uDirtK.x > 0.0 || uDirtK.y > o.x - 0.45 || (uDirtK.z > 0.0 && uDirtK.z > 0.6 * o.x - 0.5) || (cloth && uDirtK.w > 0.0 && sweat > 0.0)
		|| (uDirtW.w > 0.5 && max(max(s.x, s.y), max(s.z, s.w)) > 0.002) || (uDirtM.x > 0.0 && p.y < uDirtM.y + 0.2 + 1.5 * uDirtM.w);
	if (!here) return;
	float nA = chmDirtNoise(p * 7.0);
	vec4 nb = chmDirtTurned(p * 26.0, chmDirtT1), nc = vec4(0.5, 0.0, 0.0, 0.0), nf = nc;
	// (finer than a pixel it is its mean: 0.5)
	float cK = 1.0 - smoothstep(0.004, 0.012, px), fK = 1.0 - smoothstep(0.0009, 0.0026, px);
	if (cK > 0.0) nc = mix(nc, chmDirtTurned(p * 95.0 + 11.0, chmDirtT2), cK);
	if (fK > 0.0) nf = mix(nf, chmDirtTurned(p * 430.0, chmDirtT1), fK);
	float nB = nb.x, nC = nc.x, nF = nf.x;
	float hollow = clamp((o.z - 0.5) * 2.0, -1.0, 1.0);
	// (what water has taken off: where the wet's water lies now, and under the line it once reached)
	float rinse = max((cloth ? 0.6 : 0.85) * water, uDirtW.y * smoothstep(-0.015, 0.015, uDirtW.x - p.y + (nB - 0.5) * 0.06));
	vec3 soil = uDirtSoil;

	// grime: worked in, darkest in the creases and the weave, its edge a wide patchy fade
	if (uDirtK.y > 0.0) {
		float q = o.x + (nA * 0.5 + nB * 0.32 + nC * 0.18 - 0.5) * (cloth ? 0.62 : 0.5) - 0.1 * max(hollow, 0.0);
		float g = smoothstep(q - 0.08, q + (cloth ? 0.55 : 0.42), uDirtK.y);
		// (smudges: rubbed on in patches and fingers' breadths)
		if (cloth) g *= 0.5 + 0.35 * nB + 0.3 * nC;
		else {
			float swipe = chmDirtNoise(vec3(dot(p, vec3(0.75, 0.55, 0.36)) * 13.0, dot(p, vec3(-0.6, 0.79, 0.1)) * 48.0, dot(p, vec3(0.28, -0.26, 0.92)) * 26.0) + 1.6 * nA);
			g *= 0.28 + 1.05 * smoothstep(0.4, 0.66, 0.5 * swipe + 0.3 * nB + 0.2 * nC) + 0.3 * (nF - 0.5) + 0.2 * (nC - 0.5);
		}
		g *= 0.72 + 0.75 * cav + 0.5 * max(hollow, 0.0) - 0.35 * max(-hollow, 0.0);
		g *= 1.0 - rinse * (cloth ? 0.22 : 0.75);
		g = clamp(g, 0.0, 1.3);
		vec3 tint = mix(vec3(0.33, 0.26, 0.19), soil / max(max(soil.r, soil.g), soil.b) * 0.42, 0.3);
		a = chmDirtTint(a, tint, g * (cloth ? 1.0 : 2.4));
		// (on dark cloth it reads lighter: what lies on it is)
		a = mix(a, soil * 0.6, 0.16 * g);
		rough = mix(rough, cloth ? 0.92 : 0.68, 0.55 * min(1.0, g));
		chmDirtFilm = max(chmDirtFilm, 0.35 * min(1.0, g));
	}

	// the stains: four kinds at most, each its distance here
	if (uDirtW.w > 0.5 && max(max(s.x, s.y), max(s.z, s.w)) > 0.002) {
		for (int c = 0; c < 4; c++) {
			float f = s[c];
			vec4 P = uDirtP[c];
			if (f < 0.002 || P.w <= 0.0) continue;
			float d = (f - 0.5) * STAIN_SPAN;
			// the edge: down in streaks for what runs, along the rub for a smear, a pool's wandering otherwise
			float run = max(P.y, 0.0), rub = max(-P.y, 0.0), sc = float(c) * 17.0;
			float streak = run > 0.0 ? chmDirtNoise(p * (cloth ? vec3(62.0, 7.0, 62.0) : vec3(210.0, 9.0, 210.0)) + sc) : nB;
			float in01 = smoothstep(-0.02, 0.012, d);
			float e = d + run * (streak - 0.5) * 0.034 * smoothstep(0.012, -0.006, d) + ((nB - 0.5) * (cloth ? 0.015 : 0.006) + (nC - 0.5) * (cloth ? 0.008 : 0.0045)) * mix(0.45, 1.0, in01) + (nF - 0.5) * (cloth ? 0.003 : 0.0012);
			float aa = max(px * 0.7, cloth ? 0.0018 : 0.0005);
			float t = smoothstep(-aa, aa, e);
			float dep = smoothstep(0.0, 0.03, e);
			// (the cloth's wick: a paler margin past the edge)
			float wick = cloth ? 0.3 * smoothstep(-0.007, 0.0, e) * por * (1.0 - rub) : 0.0;
			float thick = t * (0.5 + 0.35 * nB + 0.2 * nC + 0.45 * dep) + wick * (1.0 - t);
			// (where it dried: a darker rim just inside the edge)
			float rimW = 0.0035 + px;
			thick += uDirtB[c].w * t * (1.0 - smoothstep(rimW * 0.5, rimW * 1.6, e)) * 0.75;
			if (rub > 0.0) {
				// (rubbed on: streaks along the rub, broken by the weave's tops, faint at its ends)
				float sm = chmDirtNoise(vec3(dot(p, vec3(0.8, 0.35, 0.5)) * 24.0, dot(p, vec3(-0.45, 0.88, 0.15)) * 150.0, dot(p, vec3(0.4, -0.3, 0.85)) * 60.0) + nB * 1.5 + sc);
				float k = smoothstep(0.22, 0.8, sm * 0.75 + 0.4 * nC + 0.25 * dep - 0.18 + 0.2 * (nF - 0.5));
				thick = mix(thick, smoothstep(-0.014, 0.012, e) * k * (0.45 + 0.6 * dep + 0.2 * nB), rub);
			}
			// the drops round it, fewer and smaller the further out
			vec4 dg = vec4(0.0);
			if (P.z > 0.0 && d < 0.006 && f > 0.02 && px < 0.008) {
				float near = clamp(1.0 + d / STAIN_REACH, 0.0, 1.0);
				vec3 w = vec3(nB, nC, nb.y) * 0.22;
				vec4 big = chmDirtDrops(p * 58.0 + w + sc, P.z * (cloth ? 0.3 : 0.1) * near * near, 1.0);
				vec4 small = px < 0.0028 ? chmDirtDrops(p * 165.0 + w + sc, P.z * 0.42 * near, 1.0) : vec4(0.0);
				float bk = smoothstep(0.0, 0.25, big.x), sk = smoothstep(0.0, 0.35, small.x), dr = max(bk, sk);
				dg = bk > sk ? vec4(dr, big.yzw * 58.0 * 0.0004) : vec4(dr, small.yzw * 165.0 * 0.0002);
				thick = max(thick, dr * (0.75 + 0.35 * nC));
			}
			thick *= P.w * (1.0 - rinse * (cloth ? 0.35 : 0.85));
			if (thick <= 0.003) continue;
			float depth = cloth ? thick * mix(0.5, 1.15, por) : 2.0 * thick;
			float cover = (cloth ? uDirtA[c].a : mix(uDirtA[c].a, 1.0, 0.35 * uDirtA[c].a)) * (1.0 - exp(-depth * (cloth ? 1.6 : 2.6)));
			a = mix(chmDirtTint(a, uDirtA[c].rgb, depth), uDirtB[c].rgb * (0.8 + 0.4 * nB), cover);
			float k = min(1.0, thick);
			rough = mix(rough, mix(cloth ? 0.88 : 0.62, cloth ? 0.5 : 0.16, P.x), k * (cloth ? 0.6 : 0.85));
			chmDirtGloss = max(chmDirtGloss, P.x * k * (cloth ? 0.35 * (1.0 - por * 0.6) : 0.45));
			// (on skin it lies over it: no sheen, no light through)
			chmDirtFilm = max(chmDirtFilm, cloth ? cover * k : mix(cover, 0.9, min(1.0, uDirtA[c].a * 2.0)) * k);
			chmDirtG += dg.yzw * (cloth ? 0.25 : 1.0) * (0.3 + 0.7 * uDirtA[c].a) + (cloth ? 0.0 : k * cover * 0.0003) * nc.yzw * 95.0;
		}
	}

	// a sweat's salt on cloth: where each patch stopped a tide line, broken and pale on dark cloth, the patch a little
	// yellow on light
	if (cloth && uDirtK.w > 0.0 && sweat > 0.0) {
		float q = sweat + (chmDirtNoise(p * 14.0) * 0.6 + chmDirtNoise(p * 40.0) * 0.4 - 0.5) * 0.2;
		float e = uDirtK.w * 0.9 - q, lum = dot(a, vec3(0.3, 0.6, 0.1));
		float x = e / 0.011, y = (e - 0.08) / 0.014, line = (exp(-x * x) + 0.45 * exp(-y * y)) * (1.0 - smoothstep(0.4, 0.7, sweat));
		line *= smoothstep(0.35, 0.65, 0.4 * nA + 0.25 * nB + 0.35 * nC) * (0.45 + 0.8 * nC) * (1.0 - rinse) * por;
		float patchy = smoothstep(-0.02, 0.16, e) * (1.0 - smoothstep(0.4, 0.7, sweat)) * (0.6 + 0.6 * nB) * (1.0 - rinse) * por, pale = smoothstep(0.08, 0.4, lum);
		a = chmDirtTint(a, vec3(0.83, 0.76, 0.55), (0.55 * patchy + 0.35 * line) * pale);
		a = mix(a, vec3(0.55, 0.53, 0.49), clamp(0.26 * line * (1.0 - pale), 0.0, 0.4));
		rough = mix(rough, 0.95, 0.4 * line);
	}

	// dust: a thin cover of what settled, lighter than the soil, streaked to grime where sweat ran through it
	float dust = uDirtK.x;
	if (dust > 0.0) {
		float lay = (0.12 + 0.88 * o.y) * (0.45 + 0.6 * nA + 0.35 * nB) + 0.25 * max(hollow, 0.0) - 0.15 * max(-hollow, 0.0) + 0.3 * cav;
		// (kicked up: thicker toward the ground)
		lay += 0.5 * exp(-max(p.y, 0.0) * 3.0) * (0.4 + 0.8 * nB);
		// (patted and brushed: swipes of it gone)
		lay *= 0.75 + 0.35 * smoothstep(0.25, 0.7, 0.5 * nB + 0.5 * nC);
		float k = clamp(dust * 1.25 * lay * (0.6 + 0.45 * nC + 0.35 * (nF - 0.5)), 0.0, 1.0) * (1.0 - rinse);
		k *= 0.55 + 0.65 * smoothstep(0.05, 0.6, k);
		float ran = cloth ? 0.0 : wet * (1.0 - water);
		float runs = ran > 0.0 ? ran * smoothstep(0.35, 0.62, chmDirtNoise(p * vec3(95.0, 6.0, 95.0))) : 0.0;
		vec3 dc = mix(soil, vec3(dot(soil, vec3(0.333))), 0.32) * 1.25 + 0.012;
		a = chmDirtTint(a, clamp(dc * 2.0, 0.1, 0.9), 0.8 * k * (1.0 - runs));
		a = mix(a, dc, 0.8 * min(1.0, k) * (1.0 - 0.75 * runs));
		a *= mix(vec3(1.0), vec3(0.62, 0.52, 0.43), 0.35 * k * ran * (1.0 - runs));
		rough = mix(rough, 0.97, k * (1.0 - 0.6 * ran));
		chmDirtFilm = max(chmDirtFilm, 0.8 * k * (1.0 - runs));
	}

	// sand: grains where it was lain in or is wet, each its own colour; further off their clumps
	if (uDirtK.z > 0.0) {
		float q = o.x * 0.6 + 0.3 * smoothstep(0.25, 1.3, p.y) + (nA * 0.6 + nB * 0.4 - 0.5) * 0.7 - 0.25 * wet;
		float den = smoothstep(q - 0.08, q + 0.5, uDirtK.z) * (1.0 - 0.9 * rinse);
		den *= smoothstep(0.1, 0.8, 0.5 * nB + 0.4 * nC + 0.1 * nF + 0.35 * max(hollow, 0.0) + 0.3 * cav + 0.5 * (den - 0.5));
		if (den > 0.004) {
			float close = 1.0 - smoothstep(0.0004, 0.0011, px);
			float on = den * smoothstep(0.0, 0.9, den * 0.7 + 0.55 * nF) * 0.85, shade = 0.8 + 0.4 * nF;
			if (close > 0.0) {
				vec3 g = p * 1250.0, cell = floor(g), h = chmDirtHash3(cell);
				vec3 q3 = g - cell - 0.5 - (h - 0.5) * 0.5;
				float grain = step(h.x, den * 0.9) * smoothstep(0.5, 0.28, length(q3));
				on = mix(on, grain, close);
				shade = mix(shade, 0.55 + 0.9 * h.y, close);
				chmDirtG += (h.yzx - 0.5) * 0.9 * grain * close;
				if (h.z > 0.94) rough = mix(rough, 0.15, grain * close);
			}
			a = mix(a, uDirtSand * shade * (0.85 + 0.3 * nC) * mix(1.0, 0.62, wet), min(1.0, on));
			rough = mix(rough, 0.9, on * 0.8);
			chmDirtFilm = max(chmDirtFilm, on);
		}
	}

	// mud: caked toward the ground, in patches up to its line, a thin smear between, thrown over it in drops, thickest up
	// the backs of the legs; the cloth damp round it while it is wet
	if (uDirtM.x > 0.0) {
		float M = max(uDirtM.z, 0.85 * wet), keep = 1.0 - rinse;
		float line = uDirtM.y + (nA - 0.5) * 0.2 + (nB - 0.5) * 0.06;
		float d = line - p.y;
		float lump = 0.5 * nB + 0.32 * nC + 0.18 * nA;
		vec3 gl = 0.5 * 26.0 * nb.yzw + 0.32 * 95.0 * nc.yzw;
		float u = clamp(d / max(0.14, 0.62 * uDirtM.y), 0.0, 1.0);
		float xr = (u * (0.62 + 0.62 * uDirtM.x) + (lump - 0.5) * 1.7 - 0.3 + 0.1 * hollow + 0.08 * cav) / 0.3, x = clamp(xr, 0.0, 1.0);
		x *= smoothstep(-0.005, 0.02, d);
		float t = x * x * (3.0 - 2.0 * x), dt = 6.0 * x * (1.0 - x) / 0.3 * 1.7;
		// (the thin of it: muddy water dried in the cloth or on the skin, run down from the cakes)
		float ran = chmDirtNoise(p * vec3(48.0, 7.0, 48.0) + 3.0);
		float thin = smoothstep(-0.05, 0.06, d + 0.09 * (ran - 0.5)) * uDirtM.x * (0.35 + 0.4 * nA + 0.5 * ran) * keep;
		thin = max(thin, (0.55 + 0.5 * nC + 0.35 * (ran - 0.5)) * smoothstep(-1.7, 0.2, xr) * smoothstep(-0.02, 0.03, d) * keep);
		float reach = uDirtM.w * (0.5 + o.w);
		float up = reach > 0.0 ? clamp(1.0 + d / reach, 0.0, 1.0) : 0.0;
		vec4 drop = vec4(0.0);
		if (up > 0.0 && u < 0.9 && px < 0.008) {
			vec3 w = vec3(nB, nC, nb.y) * 0.25;
			vec4 big = chmDirtDrops(p * 34.0 + w, 0.36 * up * up * uDirtM.x, 1.0);
			vec4 small = px < 0.004 ? chmDirtDrops(p * 110.0 + w, 0.5 * up * uDirtM.x, 1.0) : vec4(0.0);
			float bk = smoothstep(0.0, 0.3, big.x), sk = 0.9 * smoothstep(0.0, 0.4, small.x);
			drop = bk > sk ? vec4(bk, big.yzw * 34.0 * 0.0009) : vec4(sk, small.yzw * 110.0 * 0.0003);
		}
		bool caked = t >= drop.x;
		t = max(t, drop.x) * keep;
		float crack = 0.0, dryK = 1.0 - M;
		if (dryK > 0.2 && t > 0.2 && px < 0.0025) crack = (1.0 - smoothstep(0.0, 0.03 + 0.05 * nC, chmDirtCrack(p * 48.0 + 0.9 * vec3(nB, nC, nb.y * 0.5) + 0.3 * nf.yzw * 0.2))) * smoothstep(0.5, 0.62, lump) * smoothstep(0.6, 0.95, t) * smoothstep(0.3, 0.9, dryK) * (1.0 - smoothstep(0.0012, 0.0025, px)) * step(0.02, d);
		// (a cake dries from its thin edges: paler there first)
		float damp = clamp(M * 1.5 - dryK * (1.0 - lump * t) * 1.1, 0.0, 1.0) * (0.82 + 0.25 * nB);
		float halo = cloth ? M * smoothstep(-0.05 - 0.05 * nB, 0.0, d) * por * keep : 0.0;
		a *= 1.0 - 0.45 * halo * (1.0 - t);
		a = chmDirtTint(a, clamp(soil * 1.6, 0.05, 0.8), thin * (cloth ? 1.0 : 0.7));
		a = mix(a, soil * mix(1.0, 0.5, damp), 0.4 * min(1.0, thin));
		vec3 mc = soil * mix(0.92, 0.27, damp) * (0.62 + 0.34 * nB + 0.26 * nC + 0.2 * nF) * (1.0 - 0.5 * crack);
		float cov = smoothstep(0.02, 0.5, t);
		a = mix(a, mc, 0.97 * cov);
		rough = mix(rough, mix(0.96, 0.42 + 0.3 * nC, damp), max(cov, 0.5 * min(1.0, thin)));
		chmDirtFilm = max(chmDirtFilm, max(cov, 0.5 * min(1.0, thin)));
		chmDirtGloss = max(chmDirtGloss * (1.0 - cov), 0.35 * damp * smoothstep(0.3, 0.8, t));
		chmDirtG = mix(chmDirtG, vec3(0.0), cov) + (caked ? (dt * 0.0016 + t * 0.0035) * gl * keep + t * 0.00025 * 430.0 * nf.yzw : drop.yzw);
	}
	float gm = length(chmDirtG);
	if (gm > 0.9) chmDirtG *= 0.9 / gm;
}
// the matter's slope into a normal: the height's change across the pixel by the rest's own change across it (smooth over
// the pixels' quads), then Mikkelsen's surface gradient on the view's positions
vec3 chmDirtBump(vec3 n, vec3 p, vec3 vp, float faceDir) {
	vec3 sx = dFdx(vp), sy = dFdy(vp);
	vec2 dh = vec2(dot(chmDirtG, dFdx(p)), dot(chmDirtG, dFdy(p)));
	vec3 r1 = cross(sy, n), r2 = cross(n, sx);
	float det = dot(sx, r1) * faceDir;
	vec3 grad = sign(det) * (dh.x * r1 + dh.y * r2);
	return normalize(abs(det) * n - grad);
}
`.replace(/STAIN_SPAN/g, (2 * STAIN_R).toFixed(3)).replace(/STAIN_REACH/g, STAIN_R.toFixed(3));

/** anything on it at all (a uniform branch) */
const ANY = 'uDirtK.x + uDirtK.y + uDirtK.z + uDirtK.w + uDirtM.x + uDirtW.w > 0.0';

/** the wet's shares at this pixel, for the dirt: how wet, and how much of it water (its functions are in the program:
 *  patched before) */
const wetAt = (o: string, p: string, cloth: boolean) => `float dWater = 0.0, dWet = 0.0;
		if (uWet.x + uWet.y + uWet.w > 0.0) dWet = chmWetness(${o}, ${p}, ${cloth}, dWater);`;

type Sh = { vertexShader: string; fragmentShader: string; uniforms: Record<string, unknown> };

/** the materials whose programs have the dirt in them, compiled in (CHM_DIRT) only while the character is dirty: a clean
 *  one's program is as it was before there was dirt. Three keeps both, so only the first turn compiles */
export class DirtPrograms {
  private on = false;
  private readonly mats = new Set<THREE.Material>();
  add(m: THREE.Material): void {
    if (this.mats.has(m)) return;
    this.mats.add(m);
    m.addEventListener('dispose', () => this.mats.delete(m));
    this.put(m);
  }
  /** dirty or clean: true when that turned */
  turn(on: boolean): boolean {
    if (on === this.on) return false;
    this.on = on;
    for (const m of this.mats) this.put(m);
    return true;
  }
  private put(m: THREE.Material): void {
    const d: Record<string, unknown> = (m.defines ??= {});
    if ('CHM_DIRT' in d === this.on) return;
    if (this.on) d.CHM_DIRT = 1; else delete d.CHM_DIRT;
    m.needsUpdate = true;
  }
}
const ifDirt = (s: string, or = '') => `\n#ifdef CHM_DIRT\n${s}\n${or ? `#else\n${or}\n` : ''}#endif\n`;

/** the body's texel of dirt (after the wet's two a vertex, at uDirtAt: the first texel of them, 0 none yet) unpacked */
const TEX_VERTEX = 'uniform float uDirtAt;\nvarying vec4 vDirtO;\nvarying vec4 vDirtS;\n';
const TEX_VERTEX_MAIN = /* glsl */ `
	vDirtO = vec4(0.0); vDirtS = vec4(0.0);
	if (uDirtAt > 0.0) {
		int dI = int(uDirtAt) + gl_VertexID, dW = textureSize(uWetTex, 0).x;
		if (dI < dW * textureSize(uWetTex, 0).y) {
			vec4 q = texelFetch(uWetTex, ivec2(dI % dW, dI / dW), 0);
			vDirtS = floor(q / 256.0) / 255.0;
			vDirtO = (q - 256.0 * floor(q / 256.0)) / 255.0;
		}
	}`;

/** the skin's program (after wet.ts patchSkinWet: its functions and varyings) */
export function patchSkinDirt(sh: Sh, u: DirtUniforms & { uDirtAt: { value: number } }): void {
  const albedo = 'diffuseColor.rgb = chmSkinAlbedo(vChmUv);', normal = 'normal = chmSkinNormal(-vViewPosition, normal, faceDirection, vChmUv);';
  const rough = 'roughnessFactor = mix(clamp(chmSkRough, 0.18, 0.95), 0.1, chmSkWet);';
  const coatK = 'material.clearcoatRoughness = mix(material.clearcoatRoughness, 0.05, chmSkWet);';
  const sss = 'chmSkSss( dot( chmSkMacroN, directLight.direction ) )';
  if (![albedo, normal, rough, coatK, sss, 'uniform vec4 uWet;'].every((l) => sh.fragmentShader.includes(l))) throw new Error('dirt: the skin\'s lines are not as expected');
  Object.assign(sh.uniforms, u);
  sh.vertexShader = ifDirt(TEX_VERTEX) + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>' + ifDirt(TEX_VERTEX_MAIN));
  sh.fragmentShader = ifDirt('varying vec4 vDirtO;\nvarying vec4 vDirtS;\n' + DIRT_FUNCS + 'float chmDirtR;') + sh.fragmentShader
    .replace(albedo, albedo + ifDirt(/* glsl */ `
	chmDirtFilm = 0.0; chmDirtGloss = 0.0; chmDirtG = vec3(0.0); chmDirtR = clamp(chmSkRough, 0.18, 0.95);
	if (${ANY}) {
		${wetAt('vWetO', 'vWetP', false)}
		chmDirt(diffuseColor.rgb, chmDirtR, vWetP, vDirtO, vDirtS, dWet, dWater, 0.0, clamp(chmSkCav, 0.0, 1.0), 1.0, false);
	}`))
    .replace(rough, ifDirt('roughnessFactor = mix(chmDirtR, 0.1, chmSkWet * (1.0 - chmDirtFilm));', rough))
    .replace(coatK, coatK + ifDirt(`
	material.clearcoat *= 1.0 - 0.95 * chmDirtFilm;
	material.clearcoat = max(material.clearcoat, 0.2 * chmDirtGloss);
	material.clearcoatRoughness = mix(material.clearcoatRoughness, 0.18, chmDirtGloss);
	#ifdef USE_SHEEN
	material.sheenColor *= 1.0 - chmDirtFilm;
	#endif`))
    .replace(normal, normal + ifDirt(`	if (${ANY}) normal = chmDirtBump(normal, vWetP, -vViewPosition, faceDirection);`))
    // (matter over the skin scatters as matter, not through the skin)
    .replace(sss, ifDirt(`mix(${sss}, vec3(clamp(dot(chmSkMacroN, directLight.direction), 0.0, 1.0)), 0.9 * chmDirtFilm)`, sss));
}

/** a cloth's program (after wet.ts patchClothWet): from the garment's `aDirt` and `aStain`, or the body's texture (the
 *  base layer) */
export function patchClothDirt(sh: Sh, u: DirtUniforms & { uDirtAt?: { value: number } }, from: 'attribute' | 'texture'): void {
  if (!sh.fragmentShader.includes('uniform vec4 uWet;')) throw new Error('dirt: the cloth has no wet (patchClothWet first)');
  Object.assign(sh.uniforms, u);
  if (from === 'attribute') sh.vertexShader = ifDirt('attribute vec4 aDirt;\nattribute vec4 aStain;\nvarying vec4 vDirtO;\nvarying vec4 vDirtS;') + sh.vertexShader.replace('vArtPos = artPos;', 'vArtPos = artPos;' + ifDirt('\tvDirtO = aDirt;\n\tvDirtS = aStain;'));
  else sh.vertexShader = ifDirt(TEX_VERTEX) + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>' + ifDirt(TEX_VERTEX_MAIN));
  const p = from === 'attribute' ? 'vArtPos' : 'vWetP', o = from === 'attribute' ? 'vWetO' : 'vec4(vWetO.xy, 0.045, 1.0)';
  // (before the wet's own darkening, which goes over it: its lines start at the branch on uWet in the main)
  const wetMain = `if (uWet.x + uWet.y + uWet.w > 0.0 && ${o}.w > 0.0) {`;
  if (!sh.fragmentShader.includes(wetMain)) throw new Error('dirt: the wet\'s lines are not as expected');
  sh.fragmentShader = ifDirt('varying vec4 vDirtO;\nvarying vec4 vDirtS;\n' + DIRT_FUNCS) + sh.fragmentShader.replace(wetMain, ifDirt(`
	if (${ANY}) {
		${wetAt(o, p, true)}
		// (the weave's own relief: the dirt lies in it, where its normal leans)
		float dLean = clamp(1.6 * (1.0 - dot(normal, nonPerturbedNormal)) * 4.0, 0.0, 1.0);
		float dPor = ${from === 'attribute' ? 'clamp(vWetO.w * 1.0, 0.1, 1.0)' : '1.0'};
		chmDirt(diffuseColor.rgb, roughnessFactor, ${p}, vDirtO, vDirtS, dWet, dWater, vWetO.x, dLean, dPor, true);
		normal = normalize(mix(normal, nonPerturbedNormal, 0.7 * smoothstep(0.4, 1.0, chmDirtFilm)));
		normal = chmDirtBump(normal, ${p}, -vViewPosition, faceDirection);
		metalnessFactor *= 1.0 - chmDirtFilm;
	}`) + '\t' + wetMain);
}

/** a placed shoe's attributes (the Wardrobe's rigid models, not fitted garments): its place in metres from its sole
 *  (`aDirtP`: local times `scale`, its lowest at 0, each foot its own way off for the noise) and its orders (the sole
 *  and the welt first, the upper's top last; dust on what faces up, mud thrown up the heel) */
export function placedDirt(geo: THREE.BufferGeometry, scale: number, side: number): void {
  const p = geo.attributes.position, N = geo.attributes.normal, n = p.count, at = new Float32Array(3 * n), o = new Uint8Array(4 * n);
  let low = Infinity, high = -Infinity, back = Infinity, front = -Infinity;
  for (let v = 0; v < n; v++) { low = Math.min(low, p.getY(v)); high = Math.max(high, p.getY(v)); back = Math.min(back, p.getZ(v)); front = Math.max(front, p.getZ(v)); }
  const weld = new Map<string, number>(), id = new Int32Array(n);
  const lp = new Float32Array(3 * n), ln = new Float32Array(3 * n);
  for (let v = 0; v < n; v++) {
    at[3 * v] = lp[3 * v] = p.getX(v) * scale; at[3 * v + 1] = lp[3 * v + 1] = (p.getY(v) - low) * scale; at[3 * v + 2] = lp[3 * v + 2] = p.getZ(v) * scale;
    at[3 * v] += side;
    ln[3 * v] = N.getX(v); ln[3 * v + 1] = N.getY(v); ln[3 * v + 2] = N.getZ(v);
    const q = `${Math.round(lp[3 * v] * 1e4)},${Math.round(lp[3 * v + 1] * 1e4)},${Math.round(lp[3 * v + 2] * 1e4)}`;
    let i = weld.get(q);
    if (i === undefined) { i = weld.size; weld.set(q, i); }
    id[v] = i;
  }
  const ix = geo.index!.array, hollow = hollows(lp, ln, n, ix, ix.length / 3, id);
  const h = Math.max(0.05, Math.min(0.16, (high - low) * scale));
  for (let v = 0; v < n; v++) {
    const ny = N.getY(v), heel = 1 - Math.min(1, Math.max(0, (p.getZ(v) - back) / Math.max(1e-3, front - back) / 0.45));
    o[4 * v] = Math.round(255 * Math.min(1, 0.04 + (ny < -0.5 ? 0 : 0.5 * (at[3 * v + 1] / h))));
    o[4 * v + 1] = Math.round(255 * settles(ny, hollow[v]));
    o[4 * v + 2] = Math.round(255 * hollow[v]);
    o[4 * v + 3] = Math.round(255 * (0.4 + 0.6 * heel));
  }
  geo.setAttribute('aDirtP', new THREE.BufferAttribute(at, 3));
  geo.setAttribute('aDirt', new THREE.BufferAttribute(o, 4, true));
}

/** a placed shoe's program: dust, grime, mud and sand by its own place and orders (it has no wet and takes no stains) */
export function patchPlacedDirt(sh: Sh, u: DirtUniforms): void {
  Object.assign(sh.uniforms, u);
  sh.vertexShader = ifDirt('attribute vec3 aDirtP;\nattribute vec4 aDirt;\nvarying vec3 vDirtP;\nvarying vec4 vDirtO;') + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>' + ifDirt('\tvDirtP = aDirtP;\n\tvDirtO = aDirt;'));
  sh.fragmentShader = ifDirt('varying vec3 vDirtP;\nvarying vec4 vDirtO;\n' + DIRT_FUNCS) + sh.fragmentShader.replace('#include <emissivemap_fragment>', ifDirt(`
	if (${ANY}) {
		chmDirt(diffuseColor.rgb, roughnessFactor, vDirtP, vDirtO, vec4(0.0), 0.0, 0.0, 0.0, 0.0, 0.3, true);
		normal = normalize(mix(normal, nonPerturbedNormal, 0.7 * smoothstep(0.4, 1.0, chmDirtFilm)));
		normal = chmDirtBump(normal, vDirtP, -vViewPosition, faceDirection);
		metalnessFactor *= 1.0 - chmDirtFilm;
	}`) + '\t#include <emissivemap_fragment>');
}
