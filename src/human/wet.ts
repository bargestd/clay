// Wet skin, cloth and hair (Kobina, 28 Nov 2026: "let's implement sweating, body and clothes wetness for when a
// character gets wet from emerging from water of rain drenched. a version of this has been implemented in clay, look
// at it and reuse and improve the code. eventually this is gonna go into clay any way").
//
// Clay's hero (accra-above-1-files src/npc/hero.ts sweatOrder, materials.ts heroMaterial) sweats by an order for each
// vertex: the level at which it shows. His skin shines by where on him it is. His top darkens from the spine, the
// collar, the armpits and the breastbone outward. That is kept here, and extended:
// - three sources, each an order compared with a level:
//   - sweat, as Clay's, its places found on any body by the contract's landmarks rather than one man's numbers;
//   - rain: what faces the sky first and the top before the bottom, in drops that join up as more falls;
//   - the water's line: everything below it at once, the cloth wicking a few centimetres above it, then drying from the
//     top down as the water drains;
// - each kind of surface its own levels (skin, cloth, hair), because each dries at its own pace (WetSim: the skin in
//   minutes, the hair in ten, the cloth in twenty and more);
// - the skin's water in beads: a drop in some cells of a lattice of a few millimetres on the rest, its highlight on the
//   clearcoat, faded out where a pixel spans a bead;
// - the hair darker and shinier (the hair runtime's setWet).
//
// Wet cloth is darker and its colour deeper (Clay's: the dark channels darken most), a little shinier, and its weave's
// relief flattened (the water fills it). Wet skin is a tenth darker, its sweat a film (the skin's own wet: roughness
// toward 0.1, the clearcoat up) and its rain and water in beads.
//
// Cost: nothing while dry (the shaders' wet code is behind a branch on the levels, a uniform). The orders are made once
// for a body (one pass over its vertices) and once for a garment (a lookup of the nearest skin vertex in a grid), and
// only when it first gets wet. The body's orders are a vertex texture (two texels a vertex, read by gl_VertexID: its
// program has no attribute to spare); a garment's are an attribute.
import * as THREE from 'three';
import { BODY_REGIONS, landmarkAt, type BodyContract, type LandmarkName } from './contract';

// ---- the levels

/** one surface's wetness (each 0..1 but `line`): sweat, rain, the water's line (m, on the rest: the highest it
 *  reaches now, receding as the cloth drains) and how wet it left what it covered (soak) */
export interface WetLevels { sweat: number; rain: number; line: number; soak: number }
export const DRY: Readonly<WetLevels> = { sweat: 0, rain: 0, line: 0, soak: 0 };

/** a surface's levels as its shader reads them (uWet: x sweat, y rain, z line, w soak) */
export function wetUniform(): { value: THREE.Vector4 } { return { value: new THREE.Vector4(0, 0, 0, 0) }; }
export function setWetUniform(u: { value: THREE.Vector4 }, l: WetLevels): boolean {
  const v = u.value;
  if (v.x === l.sweat && v.y === l.rain && v.z === l.line && v.w === l.soak) return false;
  v.set(l.sweat, l.rain, l.line, l.soak);
  return true;
}
export const isWet = (l: WetLevels): boolean => l.sweat > 0 || l.rain > 0 || l.soak > 0;

/** what makes a character wet, now: how hard they work (0..1, the heat in it), how hard it rains (0..1), and the
 *  water's height on their body (m on the rest, 0 out of it) */
export interface WetWeather { exertion: number; rain: number; water: number }

/** each surface's pace (seconds): sweat building and drying, rain soaking in (heavy rain) and drying, water drying */
const PACE = {
  skin: { sweatUp: 150, sweatDry: 240, rainUp: 20, rainDry: 300, soakDry: 240 },
  cloth: { sweatUp: 360, sweatDry: 1200, rainUp: 90, rainDry: 1800, soakDry: 2400 },
  hair: { sweatUp: 400, sweatDry: 600, rainUp: 40, rainDry: 900, soakDry: 1200 },
} as const;
export type WetSurface = keyof typeof PACE;

/** The wetness over time: each surface's levels from the weather. Clay steps it every frame from its own (a run's
 *  exertion, the weather's rain, the sea's height on the body); the editor sets the levels (its presets) and steps it
 *  with no weather to watch it dry. */
export class WetSim {
  readonly skin: WetLevels = { ...DRY };
  readonly cloth: WetLevels = { ...DRY };
  readonly hair: WetLevels = { ...DRY };
  /** the highest the water reached since it was last dry (m), and how much of it each surface still holds (0..1) */
  private reached = 0;
  private held: Record<WetSurface, number> = { skin: 0, cloth: 0, hair: 0 };

  /** all three at once (a preset) */
  set(l: Partial<Record<WetSurface, Partial<WetLevels>>>): void {
    for (const s of ['skin', 'cloth', 'hair'] as const) { Object.assign(this[s], DRY, l[s]); this.held[s] = this[s].soak; }
    this.reached = Math.max(this.skin.line, this.cloth.line, this.hair.line);
  }

  /** `dt` seconds of the weather. True when anything changed */
  step(dt: number, w: WetWeather): boolean {
    if (dt <= 0) return false;
    let changed = false;
    if (w.water > 0) this.reached = Math.max(this.reached, w.water);
    for (const s of ['skin', 'cloth', 'hair'] as const) {
      const l = this[s], p = PACE[s], was = l.sweat + l.rain + l.line + l.soak;
      // (sweat toward the exertion as it builds, and away as it dries; the cloth wets only past a skin's worth)
      const want = s === 'cloth' ? Math.max(0, (w.exertion - 0.25) / 0.75) : s === 'hair' ? w.exertion * 0.5 : w.exertion;
      l.sweat += (want - l.sweat) * (1 - Math.exp(-dt / (want > l.sweat ? p.sweatUp : p.sweatDry)));
      // (rain soaks in at its rate, more slowly as it fills; dries when it stops, slower in a drizzle)
      if (w.rain > 0) l.rain += (1 - l.rain) * (1 - Math.exp((-dt * w.rain) / p.rainUp));
      else l.rain *= Math.exp(-dt / p.rainDry);
      // (in the water: everything below its line soaked; out of it, what it holds dries, the skin and the hair all
      // over, the cloth draining down: soaked below a line that falls from the top, lighter only at the last)
      if (w.water > 0) { this.held[s] = l.soak = 1; l.line = Math.max(l.line, w.water); }
      else if (this.held[s] > 0) {
        const q = (this.held[s] *= Math.exp(-dt / p.soakDry));
        l.soak = s === 'cloth' ? Math.min(1, 3 * q) : q;
        l.line = this.reached * (s === 'cloth' ? Math.sqrt(q) : 1);
        if (q < 0.01) { this.held[s] = l.soak = 0; l.line = 0; }
      }
      if (l.sweat < 0.002) l.sweat = 0;
      if (l.rain < 0.002) l.rain = 0;
      if (l.sweat + l.rain + l.line + l.soak !== was) changed = true;
    }
    if (!isWet(this.skin) && !isWet(this.cloth) && !isWet(this.hair)) this.reached = 0;
    return changed;
  }

  /** the hair's wetness as one share (the runtime's setWet): its rain, its soak if the water was over the head
   *  (`scalp`: the scalp's height, m), its sweat at the hairline */
  hairShare(scalp: number): number {
    const h = this.hair;
    const dunk = h.soak > 0 ? h.soak * Math.min(1, Math.max(0, (h.line - (scalp - 0.12)) / 0.12)) : 0;
    return Math.min(1, Math.max(h.rain, dunk, h.sweat * 0.35));
  }
}

/** the editor's presets: each surface's levels; `water` the share of the body's height the water came up to */
export interface WetPreset { id: string; name: string; sweat: number; rain: number; water: number }
export const WET_PRESETS: readonly WetPreset[] = [
  { id: 'dry', name: 'Dry', sweat: 0, rain: 0, water: 0 },
  { id: 'glow', name: 'A glow', sweat: 0.3, rain: 0, water: 0 },
  { id: 'sweaty', name: 'Sweaty', sweat: 0.6, rain: 0, water: 0 },
  { id: 'drenched', name: 'Drenched in sweat', sweat: 1, rain: 0, water: 0 },
  { id: 'drizzle', name: 'Caught in a shower', sweat: 0, rain: 0.35, water: 0 },
  { id: 'rain', name: 'Soaked by the rain', sweat: 0, rain: 1, water: 0 },
  { id: 'wade', name: 'Waded in to the waist', sweat: 0, rain: 0, water: 0.58 },
  { id: 'swim', name: 'Out of the water', sweat: 0, rain: 0, water: 1.1 },
];
/** the surfaces' levels for the editor's three amounts (sweat, rain: 0..1; the water's line in m, 0 none): each
 *  surface as much as it would be had it been in them a while */
export function wetFrom(sweat: number, rain: number, line: number): Record<WetSurface, WetLevels> {
  const soak = line > 0 ? 1 : 0;
  return {
    skin: { sweat, rain, line, soak },
    cloth: { sweat: Math.max(0, (sweat - 0.2) / 0.8) ** 1.1, rain, line, soak },
    hair: { sweat: sweat * 0.5, rain, line, soak },
  };
}

// ---- the orders

/** Clay's places a top wets from (hero.ts WET_FROM: x, y, z, the radii, the level it starts at), on his body: the
 *  spine at the back z -0.15 and the front at +0.16 at chest height (1.30), the collar at 1.45 to 1.51, the armpits at
 *  x ±0.175, the waist 1.0. Put on any body by its landmarks (torsoFrame) */
const WET_FROM: readonly (readonly number[])[] = [
  [0, 1.28, -0.15, 0.05, 0.19, 0.08, 0.04],    // down the spine
  [0.075, 1.37, -0.15, 0.06, 0.07, 0.08, 0.06], // over each shoulder blade
  [-0.075, 1.37, -0.15, 0.06, 0.07, 0.08, 0.06],
  [0, 1.47, -0.02, 0.13, 0.045, 0.11, 0.08],   // the collar
  [0.175, 1.27, 0, 0.05, 0.075, 0.08, 0.10],   // the armpits
  [-0.175, 1.27, 0, 0.05, 0.075, 0.08, 0.10],
  [0, 1.30, 0.16, 0.055, 0.11, 0.08, 0.14],    // the breastbone
  [0, 1.0, -0.14, 0.09, 0.08, 0.07, 0.30],     // the small of the back
  [0, 1.08, 0.17, 0.08, 0.08, 0.08, 0.46],     // the belly
];
const WET_GROW = 0.17;
/** within this many radii of a place the wet comes all at once (in the blotches the shader's noise makes of it) */
const WET_CORE = 0.7;

/** Clay's places on this body: x by the armpits' spread, y from the waist to the neck's base, z by the waist's front
 *  and back (each radius scaled as its axis), and the crotch's for the legs */
function wetPlaces(c: BodyContract, base: ArrayLike<number>): number[][] {
  const L = c.json.landmarks, at = (n: LandmarkName) => landmarkAt(L[n], base);
  const aL = at('armpit.L'), aR = at('armpit.R'), nb = at('neckBase'), wf = at('waistFront'), wb = at('waistBack'), cr = at('crotch');
  const halfW = Math.abs(aL[0] - aR[0]) / 2, waistY = (wf[1] + wb[1]) / 2, mid = (wf[2] + wb[2]) / 2;
  const sx = halfW / 0.175, sy = (nb[1] - waistY) / 0.47, front = (wf[2] - mid) / 0.155, back = (mid - wb[2]) / 0.16, sz = (wf[2] - wb[2]) / 0.31;
  const out = WET_FROM.map(([x, y, z, rx, ry, rz, o]) => [
    x * sx, waistY + (y - 1.0) * sy, mid + (z >= 0.01 ? (z - 0.01) * front : (z - 0.01) * back), rx * sx, ry * sy, rz * sz, o,
  ]);
  // (the crotch and the inner thighs, under a pair of trousers)
  out.push([cr[0], cr[1], cr[2], 0.08 * sx, 0.08 * sy, 0.11 * sz, 0.34]);
  return out;
}
function placeOrder(places: number[][], x: number, y: number, z: number): number {
  let o = 1;
  for (const s of places) {
    const dx = (x - s[0]) / s[3], dy = (y - s[1]) / s[4], dz = (z - s[2]) / s[5];
    o = Math.min(o, s[6] + WET_GROW * Math.max(0, Math.sqrt(dx * dx + dy * dy + dz * dz) - WET_CORE));
  }
  return o;
}

/** the rain's order at a point: what faces the sky first (the crown, the shoulders), what faces down last (under
 *  the chin, the soles), and the top before the bottom as the water runs down */
const rainOrder = (ny: number, y: number, height: number) => Math.min(1, Math.max(0.002, 0.62 * (0.5 - 0.5 * ny) + 0.38 * (1 - y / height)));

/** the body's input: its rest (render order), its body vertices' count (the face's parts after them get none), each
 *  render vertex's base vertex and the contract (null: by height alone), its height */
export interface WetBodyIn { pos: Float32Array; nrm: Float32Array; count: number; src: Uint32Array | null; contract: BodyContract | null; height: number }

/** The body's orders, four for each vertex: when its sweat shows (0 never), when the rain wets it, how far over the
 *  water's line it wets (0: the skin; a base layer's cloth has its own), how much it darkens (0 the skin's own) */
export function bodyWetOrders(b: WetBodyIn): Float32Array {
  const n = b.pos.length / 3, out = new Float32Array(4 * n), p = b.pos;
  const c = b.contract, src = b.src;
  let places: number[][] | null = null, eyeY = 0;
  const region = new Uint8Array(n).fill(255);
  if (c && src) {
    // (the landmarks are on the base mesh: its vertices from the render's)
    const base = new Float32Array(3 * c.labels.length);
    for (let v = 0; v < Math.min(b.count, src.length); v++) { const s = src[v]; base[3 * s] = p[3 * v]; base[3 * s + 1] = p[3 * v + 1]; base[3 * s + 2] = p[3 * v + 2]; region[v] = c.labels[s] ?? 255; }
    places = wetPlaces(c, base);
    const L = c.json.landmarks;
    eyeY = (landmarkAt(L['eye.L'], base)[1] + landmarkAt(L['eye.R'], base)[1]) / 2;
  }
  const R = (id: (typeof BODY_REGIONS)[number]) => BODY_REGIONS.indexOf(id);
  const FACE = R('face'), SCALP = R('scalp'), NECK = R('neck'), TORSO = R('torso');
  for (let v = 0; v < Math.min(n, b.count); v++) {
    const x = p[3 * v], y = p[3 * v + 1], z = p[3 * v + 2];
    let o: number;
    const r = region[v];
    if (!places || r === 255) {
      // (Clay's by height: the forehead, the rest of the head, the neck, the arms, the body, the legs)
      const h = y / b.height * 1.75;
      o = h > 1.5 ? (z > 0 && h > 1.6 ? 0.06 : 0.12) : h > 1.38 ? 0.16 : Math.abs(x) > 0.19 ? 0.28 + Math.min(1, Math.max(0, (1.35 - h) / 0.6)) * 0.3 : h > 0.9 ? 0.2 : 0.6;
    } else if (r === FACE) {
      // (the forehead first, then the upper lip and the nose, then the rest of the face)
      o = y > eyeY + 0.02 ? 0.03 : Math.abs(x) < 0.025 && z > 0 ? 0.08 : 0.13;
    } else if (r === SCALP) o = 0.1;
    else if (r === NECK) o = 0.15;
    else {
      const name = BODY_REGIONS[r];
      const by = name.startsWith('upperArm') ? 0.36 : name.startsWith('forearm') ? 0.46 : name.startsWith('hand') ? 0.42
        : name.startsWith('thigh') ? 0.56 : name.startsWith('shin') ? 0.66 : name.startsWith('foot') ? 0.5 : name.startsWith('toes') ? 0.55 : 0.5;
      o = Math.min(r === TORSO ? 0.55 : by, placeOrder(places, x, y, z));
    }
    out[4 * v] = Math.max(1 / 255, Math.min(1, o));
    out[4 * v + 1] = rainOrder(b.nrm[3 * v + 1], y, b.height);
  }
  return out;
}

/** the body's orders and rest as a vertex texture: two texels for each vertex (its orders, its rest place), rows of
 *  WET_TEX_W, and room for `more` texels after them (dirt.ts's, one a vertex) */
export const WET_TEX_W = 2048;
export function bodyWetTexture(order: Float32Array, pos: Float32Array, was: THREE.DataTexture | null, more = 0): THREE.DataTexture {
  const n = pos.length / 3, h = Math.max(1, Math.ceil((2 * n + more) / WET_TEX_W));
  const data = was && was.image.height === h ? (was.image.data as Float32Array) : new Float32Array(4 * WET_TEX_W * h);
  for (let v = 0; v < n; v++) {
    data.set(order.subarray(4 * v, 4 * v + 4), 8 * v);
    data[8 * v + 4] = pos[3 * v]; data[8 * v + 5] = pos[3 * v + 1]; data[8 * v + 6] = pos[3 * v + 2]; data[8 * v + 7] = 1;
  }
  if (was && was.image.height === h) { was.needsUpdate = true; return was; }
  was?.dispose();
  const t = new THREE.DataTexture(data, WET_TEX_W, h, THREE.RGBAFormat, THREE.FloatType);
  t.minFilter = t.magFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  t.needsUpdate = true;
  return t;
}

/** a garment's place among the layers: how much later its sweat shows (the cloth over another wets through it) and how
 *  much it darkens (glasses not at all: their rain is a gloss) */
const LAYER = { base: [0, 1], inner: [0.04, 1], mid: [0.16, 1], outer: [0.3, 1], head: [0.02, 1], face: [0.6, 0.1], feet: [0.1, 0.6] } as const;
/** how far a cloth wicks the water up over its line (m) */
const WICK = 0.045;

/** A garment's orders, four for each vertex (as the body's: sweat, rain, wick, how much it darkens): its sweat the
 *  skin's under it (the nearest body vertex's), later by how far off the skin it hangs and by its layer; its rain by
 *  its own facing and height; its rigid parts (buttons, a zip's teeth) a little only */
export function garmentWetOrders(pos: Float32Array, nrm: Float32Array, rigid: Uint8Array | null, layer: keyof typeof LAYER,
  body: { pos: Float32Array; nrm: Float32Array; order: Float32Array; count: number; grid?: WetGrid }, height: number): Float32Array {
  const n = pos.length / 3, out = new Float32Array(4 * n);
  const grid = body.grid ?? wetGrid(body.pos, body.count);
  body.grid = grid;
  const [late, dark] = LAYER[layer] ?? [0.1, 1];
  for (let v = 0; v < n; v++) {
    const x = pos[3 * v], y = pos[3 * v + 1], z = pos[3 * v + 2];
    const [k, d] = grid.nearest(x, y, z, body.pos);
    const skin = k >= 0 ? body.order[4 * k] : 0.6;
    // (a cloth off the skin wets from it later: 3 cm off is a fifth of the way later, past 10 none of its own; and
    // the limbs' later than their skin's, as a top wets through long before the trouser legs do)
    const o = d > 0.1 ? 0 : Math.min(1.2, skin + late + 0.2 * Math.max(0, d - 0.004) / 0.03 + 0.8 * Math.max(0, skin - 0.3));
    out[4 * v] = o > 0 ? Math.max(1 / 255, o) : 0;
    // (its facing turned outward by the skin's under it: a garment's faces are not all wound alike, Clay's hero's
    // aren't either)
    const flip = k >= 0 && nrm[3 * v] * body.nrm[3 * k] + nrm[3 * v + 1] * body.nrm[3 * k + 1] + nrm[3 * v + 2] * body.nrm[3 * k + 2] < 0 ? -1 : 1;
    out[4 * v + 1] = rainOrder(flip * nrm[3 * v + 1], y, height);
    out[4 * v + 2] = layer === 'face' ? 0 : WICK;
    out[4 * v + 3] = rigid && rigid[v] ? 0.15 : dark;
  }
  return out;
}

/** the body's vertices in a grid of 4 cm cells, for each garment vertex's nearest */
export interface WetGrid { nearest(x: number, y: number, z: number, pos: Float32Array): [number, number] }
export function wetGrid(pos: Float32Array, count: number): WetGrid {
  const C = 0.04, cells = new Map<number, number[]>();
  const key = (i: number, j: number, k: number) => ((i + 512) * 1024 + (j + 512)) * 1024 + (k + 512);
  for (let v = 0; v < count; v++) {
    const q = key(Math.floor(pos[3 * v] / C), Math.floor(pos[3 * v + 1] / C), Math.floor(pos[3 * v + 2] / C));
    const l = cells.get(q);
    if (l) l.push(v); else cells.set(q, [v]);
  }
  return {
    nearest(x, y, z, p) {
      const i0 = Math.floor(x / C), j0 = Math.floor(y / C), k0 = Math.floor(z / C);
      let best = -1, bd = Infinity;
      for (let r = 1; r <= 3 && best < 0; r++) {
        for (let i = i0 - r; i <= i0 + r; i++) for (let j = j0 - r; j <= j0 + r; j++) for (let k = k0 - r; k <= k0 + r; k++) {
          const l = cells.get(key(i, j, k));
          if (!l) continue;
          for (const v of l) { const dx = p[3 * v] - x, dy = p[3 * v + 1] - y, dz = p[3 * v + 2] - z, d = dx * dx + dy * dy + dz * dz; if (d < bd) { bd = d; best = v; } }
        }
      }
      return [best, Math.sqrt(bd)];
    },
  };
}

// ---- the shaders

/** the wetness at a point: `o` its orders (x sweat, 0 never; y rain; z its wick over the line, m; w how much it
 *  darkens, 0 for the skin), `p` its rest place, `cloth` whether its sweat has an edge (cloth) or eases in (skin);
 *  `water` the rain's and the water's share alone (the skin's beads) */
const WET_FUNCS = /* glsl */ `
uniform vec4 uWet;
// (Clay's value noise in the rest's space: an edge wanders the same on the body however it stands)
float chmWetHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float chmWetNoise(vec3 x) {
	vec3 i = floor(x), f = fract(x);
	f = f * f * (3.0 - 2.0 * f);
	return mix(mix(mix(chmWetHash(i), chmWetHash(i + vec3(1.0, 0.0, 0.0)), f.x), mix(chmWetHash(i + vec3(0.0, 1.0, 0.0)), chmWetHash(i + vec3(1.0, 1.0, 0.0)), f.x), f.y),
		mix(mix(chmWetHash(i + vec3(0.0, 0.0, 1.0)), chmWetHash(i + vec3(1.0, 0.0, 1.0)), f.x), mix(chmWetHash(i + vec3(0.0, 1.0, 1.0)), chmWetHash(i + vec3(1.0, 1.0, 1.0)), f.x), f.y), f.z);
}
vec3 chmWetHash3(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
// the rain's drops, c in cells: a drop near each cell's middle, each its own size, as big as a lets them (0..1);
// 1 in one (the nearest eight cells: a drop is at most a cell across)
float chmWetDrops(vec3 c, float a) {
	vec3 b = floor(c - 0.5);
	float m = 1e9;
	for (int k = 0; k < 8; k++) {
		vec3 cell = b + vec3(float(k & 1), float((k >> 1) & 1), float((k >> 2) & 1));
		vec3 h = chmWetHash3(cell);
		vec3 d = c - cell - 0.5 - (h - 0.5) * 0.6;
		m = min(m, length(d) / max(1e-3, a * (0.2 + 0.8 * h.z) * 1.15));
	}
	return 1.0 - smoothstep(0.6, 1.0, m);
}
float chmWetness(vec4 o, vec3 p, bool cloth, out float water) {
	float w = 0.0;
	water = 0.0;
	if (uWet.x > 0.0 && o.x > 0.0) {
		float q = o.x;
		if (cloth) {
			// (Clay's: the edge wanders by a few centimetres in blobs of seven and two and a half, a centimetre wide, a
			// little damper than the soaked cloth a hand in from it; softer and a patch reads as a shadow)
			q += (chmWetNoise(p * 14.0) * 0.6 + chmWetNoise(p * 40.0) * 0.4 - 0.5) * 0.16;
			w = smoothstep(q - 0.012, q + 0.012, uWet.x) * (0.82 + 0.18 * smoothstep(q, q + 0.12, uWet.x));
		} else w = smoothstep(q - 0.1, q + 0.75, uWet.x);
	}
	if (uWet.y > 0.0) {
		// (how far the rain has come here: what faces the sky and the top first, in blobs a little ahead or behind; then
		// in drops, round, each its own size, growing until they join)
		float a = clamp((uWet.y * 1.15 - o.y * 0.8 - (chmWetNoise(p * 9.0) - 0.5) * 0.2) / 0.35, 0.0, 1.0);
		if (a > 0.0) water = max(chmWetDrops(p * (cloth ? 70.0 : 110.0), a), smoothstep(0.75, 1.0, a));
	}
	if (uWet.w > 0.0) {
		// (under the water's line, and a cloth's wick over it, with an edge that wanders a few centimetres in broad
		// waves and one or two in fine ones)
		float line = uWet.z + o.z * (0.6 + 0.8 * chmWetNoise(p * 6.0)) + (chmWetNoise(p * 3.5) - 0.5) * 0.07 + (chmWetNoise(p * 31.0) - 0.5) * 0.02;
		water = max(water, uWet.w * smoothstep(p.y - 0.006, p.y + 0.006, line));
	}
	return max(w, water);
}
`;

/** the skin's beads: in some cells of a lattice of 150 a metre (6.7 mm) on the rest, a drop, a smooth cap a third to
 *  four fifths of its cell across, wholly in it (so one cell is all a point need look at). Its height's gradient at p
 *  (dimensionless: its slope), w whether p is on one */
const BEAD_FUNCS = /* glsl */ `
vec4 chmWetBead(vec3 p, float share) {
	vec3 c = p * 150.0, cell = floor(c), h = chmWetHash3(cell);
	if (fract(h.x * 7.13 + h.y * 3.71 + h.z * 1.37) > share) return vec4(0.0);
	float r = 0.17 + 0.22 * h.z;
	vec3 d = c - cell - 0.5 - (h - 0.5) * (1.0 - 2.0 * r);
	float s = dot(d, d) / (r * r);
	if (s >= 1.0) return vec4(0.0);
	return vec4(-1.8 * (1.0 - s) * d / r, 1.0);
}
// (the bead's slope into a normal: the height's change across the pixel, by the rest's own change across it, then
// Mikkelsen's surface gradient on the view's positions)
vec3 chmWetBump(vec3 n, vec3 g, vec3 dpx, vec3 dpy, vec3 dvx, vec3 dvy, float faceDir) {
	vec2 dh = vec2(dot(g, dpx), dot(g, dpy));
	vec3 r1 = cross(dvy, n), r2 = cross(n, dvx);
	float det = dot(dvx, r1) * faceDir;
	vec3 grad = sign(det) * (dh.x * r1 + dh.y * r2);
	return normalize(abs(det) * n - grad);
}
`;

/** the vertex stage's reading of the body's texture into the varyings (by gl_VertexID: a level's index is in render
 *  vertices, so the same texture serves every level and the base layer) */
const TEX_VERTEX = /* glsl */ `
uniform highp sampler2D uWetTex;
varying vec4 vWetO;
varying vec3 vWetP;
`;
const TEX_VERTEX_MAIN = /* glsl */ `
	{
		int wI = gl_VertexID * 2, wW = textureSize(uWetTex, 0).x;
		if (wI + 1 < wW * textureSize(uWetTex, 0).y) {
			vWetO = texelFetch(uWetTex, ivec2(wI % wW, wI / wW), 0);
			vWetP = texelFetch(uWetTex, ivec2((wI + 1) % wW, (wI + 1) / wW), 0).xyz;
		} else { vWetO = vec4(0.0); vWetP = vec3(0.0); }
	}`;

export interface WetBodyUniforms { uWet: { value: THREE.Vector4 }; uWetTex: { value: THREE.Texture | null } }

/** the skin's program (after skin.ts patchSkin: these anchors are its lines): its wet a film over it (the skin's own
 *  wet, the eyelids': its roughness to 0.1 and its clearcoat up), a tenth darker, and its water in beads */
export function patchSkinWet(sh: { vertexShader: string; fragmentShader: string; uniforms: Record<string, unknown> }, u: WetBodyUniforms): void {
  const albedo = 'diffuseColor.rgb = chmSkinAlbedo(vChmUv);';
  const normal = 'normal = chmSkinNormal(-vViewPosition, normal, faceDirection, vChmUv);';
  const coat = 'clearcoatNormal = normalize(mix(chmSkMacroN, normal, 0.5 * chmSkLipM * uSkLipG.w));';
  const rough = 'roughnessFactor = mix(clamp(chmSkRough, 0.18, 0.95), 0.1, chmSkWet);';
  const coatK = 'material.clearcoatRoughness = mix(material.clearcoatRoughness, 0.05, chmSkWet);';
  if (![albedo, normal, coat, rough, coatK].every((l) => sh.fragmentShader.includes(l))) throw new Error('wet: the skin\'s lines are not as expected');
  Object.assign(sh.uniforms, u);
  sh.vertexShader = TEX_VERTEX + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>' + TEX_VERTEX_MAIN);
  sh.fragmentShader = 'varying vec4 vWetO;\nvarying vec3 vWetP;\n' + WET_FUNCS + BEAD_FUNCS + 'float chmWetW;\nfloat chmWetWater;\nvec4 chmWetB;\nvec3 chmWetDp[4];\n' + sh.fragmentShader
    .replace(albedo, albedo + /* glsl */ `
	chmWetW = 0.0; chmWetWater = 0.0; chmWetB = vec4(0.0);
	if (uWet.x + uWet.y + uWet.w > 0.0) {
		chmWetW = chmWetness(vWetO, vWetP, false, chmWetWater);
		diffuseColor.rgb *= 1.0 - 0.1 * chmWetW;
		// (the beads where a pixel is smaller than a third of one: their slopes, on the rest's and the view's change
		// across the pixel, all in the wet's uniform branch)
		chmWetDp[0] = dFdx(vWetP); chmWetDp[1] = dFdy(vWetP); chmWetDp[2] = dFdx(-vViewPosition); chmWetDp[3] = dFdy(-vViewPosition);
		float px = max(length(chmWetDp[0]), length(chmWetDp[1])) * 150.0;
		float fade = 1.0 - smoothstep(0.12, 0.35, px);
		// (the water's beads, and the sweat's on the forehead when it runs)
		float share = 0.55 * chmWetWater + 0.4 * step(vWetO.x, 0.05) * smoothstep(0.7, 1.0, uWet.x);
		if (fade > 0.0 && share > 0.0) { chmWetB = chmWetBead(vWetP, share); chmWetB *= fade; }
	}`)
    // (a film over the skin: sweat a thin one, its roughness to 0.3 (Clay's: lower and he is polished bronze), the
    // water a thicker one to 0.16, and a clearcoat on it; not the eyelids' wet (to 0.1, a coat of 0.9), which over the
    // whole face read as plastic)
    .replace(rough, rough + '\n\troughnessFactor = mix(roughnessFactor, mix(0.3, 0.16, chmWetWater), chmWetW);')
    .replace(coatK, coatK + '\n\tmaterial.clearcoat = mix(material.clearcoat, mix(0.35, 0.6, chmWetWater), chmWetW);'
      + '\n\tmaterial.clearcoatRoughness = mix(material.clearcoatRoughness, mix(0.2, 0.1, chmWetWater), chmWetW);')
    .replace(normal, normal + '\n\tif (chmWetB.w > 0.0) normal = chmWetBump(normal, chmWetB.xyz, chmWetDp[0], chmWetDp[1], chmWetDp[2], chmWetDp[3], faceDirection);')
    // (the film's highlight on the skin's pores and lines, not on its smooth shape: a sheen over the smooth normal read
    // as plastic; then on the beads)
    .replace(coat, coat + '\n\tif (chmWetW > 0.0) clearcoatNormal = normalize(mix(clearcoatNormal, normal, 0.7 * chmWetW));'
      + '\n\tif (chmWetB.w > 0.0) clearcoatNormal = chmWetBump(clearcoatNormal, chmWetB.xyz, chmWetDp[0], chmWetDp[1], chmWetDp[2], chmWetDp[3], faceDirection);');
}

/** a cloth's program: its wet darker and deeper in colour (Clay's), a little shinier, its weave's relief half filled.
 *  `from` where its orders come from: the garment's `aWet` attribute and its fitted rest (paint.ts patchArt's
 *  `vArtPos`), or the body's texture (the base layer, a cloth on the body's vertices, wicking as a cloth) */
export function patchClothWet(sh: { vertexShader: string; fragmentShader: string; uniforms: Record<string, unknown> }, u: { uWet: { value: THREE.Vector4 }; uWetTex?: { value: THREE.Texture | null } }, from: 'attribute' | 'texture'): void {
  Object.assign(sh.uniforms, u);
  if (from === 'attribute') {
    if (!sh.vertexShader.includes('vArtPos = artPos;')) throw new Error('wet: the garment has no fitted rest (patchArt first)');
    sh.vertexShader = 'attribute vec4 aWet;\nvarying vec4 vWetO;\n' + sh.vertexShader.replace('vArtPos = artPos;', 'vArtPos = artPos;\n\tvWetO = aWet;');
  } else sh.vertexShader = TEX_VERTEX + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>' + TEX_VERTEX_MAIN);
  const p = from === 'attribute' ? 'vArtPos' : 'vWetP', o = from === 'attribute' ? 'vWetO' : 'vec4(vWetO.xy, 0.045, 1.0)';
  sh.fragmentShader = (from === 'attribute' ? 'varying vec4 vWetO;\n' : 'varying vec4 vWetO;\nvarying vec3 vWetP;\n') + WET_FUNCS + sh.fragmentShader
    .replace('#include <emissivemap_fragment>', /* glsl */ `
	if (uWet.x + uWet.y + uWet.w > 0.0 && ${o}.w > 0.0) {
		float wWater;
		float wW = chmWetness(${o}, ${p}, true, wWater) * ${o}.w;
		diffuseColor.rgb *= mix(vec3(1.0), 0.36 + 0.36 * diffuseColor.rgb, wW);
		roughnessFactor = mix(roughnessFactor, 0.6, 0.7 * wW);
		normal = normalize(mix(normal, nonPerturbedNormal, 0.45 * wW));
	}
	#include <emissivemap_fragment>`);
}
