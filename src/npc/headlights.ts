// Head lamps that light the street at night and show their beams in the air (Kobina, 23 Oct 2026: "the head light
// show no beam and doesn't shed light on the surroundings"). The lamps' own glow is the vehicle material's (part 7,
// src/npc/materials.ts). This turns the nearest moving vehicles' lamps into lights of the lit pipeline's night light
// pass (src/render/lighting/nightLights.ts, its dynamic block): a pool of light on the road and on whatever stands
// ahead of each pair of lamps, and for the nearest few the beam seen in the hazy air, which the pass integrates through
// the cones up to the surface.
//
// Cost (perf-gate). Once at load: where each model's lamps are, a pass over its near level's vertices. Per snapshot
// (20 a second): the records of the near and middle groups (the vehicles in view within the middle level's range,
// a few hundred at most) are measured against the camera and the nearest `lifeHeadlightMax` within `lifeHeadlights`
// metres kept, their two places copied out. Per frame: those few moved between their places as their shader moves
// them, and written into the pass's block (16 floats each), which is uploaded whole (at most cap x 64 bytes). Nothing
// allocated after load. By day, and on the presets without the lit pipeline (Low, Medium), nothing: no selection, no
// write, no draw. The GPU side is the pass's: at night, one instanced draw at half the resolution and a composite into
// the scene (Quality.lifeHeadlights, lifeBeams; their measured cost is written there).
import type * as THREE from 'three';
import type { Quality } from '../core/quality';
import type { VehicleModels } from './assets';
import { B, H, MODEL_STRIDE, MODELS, N_MODEL } from './layout';
import { F_HEADLAMP, F_TAIL, REC, TAIL_RGB } from '../render/lights/records';

/** the local lights (src/render/lights), as main.ts puts them in the scene's userData: room for moving lights a frame */
export interface LampLights {
  dyn(n: number): { a: Float32Array; o: number } | null;
  /** the head lamps' reach as a share of their look's length (Quality.lightsBeamReach) */
  readonly beamReach: number;
}

/** How a model's head lamps light, per model slot (setHeadlightLook; the car editor's to set) */
export interface HeadlightLook {
  /** how far the light reaches (m): the pool on the road fades to nothing by here (the beam in the air by 20 m at
   *  most: further along it the haze shows next to nothing) */
  length: number;
  /** half the cone's width across (degrees) */
  spread: number;
  /** how far below the aim the dim floor of light reaches (degrees); above the aim the beam is cut off within about
   *  half of this, as a low beam is */
  spreadV: number;
  /** how far below level the lamps aim (degrees): the brightest line, just under the cut-off */
  aim: number;
  /** how bright a lamp is (the night light pass's units: a lobby's spill is 14 at its brightest) */
  intensity: number;
  /** the light's colour: 0 a cool white LED .. 1 a warm old halogen bulb */
  warmth: number;
  /** how strongly the haze in front of the lamps shows the beam (1 the usual; 0 none). Times the global setHeadlightHaze */
  haze: number;
}

/** a look's numbers in the order the world edits keep them (src/npc/carEdits.ts `<id>:h`, -999 as by default) */
export const HEADLIGHT_FIELDS = ['length', 'spread', 'spreadV', 'aim', 'intensity', 'warmth', 'haze'] as const;
/** the edits' numbers as a look's (null: none set) */
export function headlightEditsOf(a: readonly number[] | undefined): Partial<HeadlightLook> | null {
  if (!a) return null;
  const o: Partial<HeadlightLook> = {};
  HEADLIGHT_FIELDS.forEach((k, i) => { const x = a[i]; if (typeof x === 'number' && x > -900) o[k] = x; });
  return Object.keys(o).length ? o : null;
}

/** the look a slot has until it is set: a halogen low beam, a little warm */
export const HEADLIGHT_DEFAULT: Readonly<HeadlightLook> = { length: 30, spread: 24, spreadV: 12, aim: 1, intensity: 200, warmth: 0.55, haze: 1 };

/** floats an entry of the pass's dynamic block (src/render/lighting/nightLights.ts LAMP_STRIDE: keep in step) */
const STRIDE = 16;
/** where the head lamps are: model vertices of this part (tools/npc/pack_models.py, cars.py) */
const LAMP_PART = 7;
/** per model slot: the lamps' x (ahead of the middle), height and z of their midpoint, half their separation (0: one
 *  lamp), the lens's radius (m) */
const LAMPS = new Float32Array(N_MODEL * 5);
/** the tail lamps likewise (part 8, behind the middle: x negative) */
const TAILS = new Float32Array(N_MODEL * 5);
/** where the tail and brake lamps are: model vertices of this part */
const TAIL_PART = 8;
/** per model slot: a head lamp's colour times candela for the local lights (one lamp's, at the beam's peak) */
const LCD = new Float32Array(N_MODEL * 3);
/** candela at a lamp's peak per unit of the look's intensity: 200 (the default) is 20,000 cd, a low beam's peak
 *  (halogen 15,000 to 20,000 cd, LED more; 7,000 and then 14,000 left the road ahead of a car near black next to a
 *  3,500 cd street lamp's pool, and the beams' haze in the air carried it, 10 Dec 2026) */
const CD_PER = 100;
/** a tail lamp's light (both lamps of a car as one: red, a few candela, seen on the road and what stands close behind)
 *  and a brake lamp's (the same lamps lit up, as a car behind sees them) */
const TAIL_CD = 3, BRAKE_CD = 18, TAIL_RANGE = 5, BRAKE_RANGE = 8;
/** per model slot, derived from its look: tangents of the half width, the half height and the aim, the reach, colour
 *  times intensity (3), haze */
const LOOK = new Float32Array(N_MODEL * 8);
const looks: HeadlightLook[] = Array.from({ length: N_MODEL }, () => ({ ...HEADLIGHT_DEFAULT }));
/** per model slot, what the editor set (src/npc/carEdits.ts `<id>:h`), over the slot's default by its role */
const edits: (Partial<HeadlightLook> | null)[] = new Array(N_MODEL).fill(null);
/** the slots' names and roles, once street life has loaded (the defaults by role need them) */
let slotNames: readonly (string | null)[] = [], slotRoles: Float32Array | null = null;
let hazeAll = 1;

const rad = Math.PI / 180;
/** the beam's in-scatter for haze 1 (0.05 until 10 Dec 2026, when the lamps lit the road themselves: the haze had
 *  carried the light on the road, as a white see-through wedge) */
const BEAM_K = 0.025;
function derive(m: number): void {
  const l = looks[m], o = m * 8;
  LOOK[o] = Math.tan(Math.min(60, Math.max(3, l.spread)) * rad);
  LOOK[o + 1] = Math.tan(Math.min(40, Math.max(1, l.spreadV)) * rad);
  LOOK[o + 2] = Math.tan(Math.min(20, Math.max(-10, l.aim)) * rad);
  LOOK[o + 3] = Math.min(120, Math.max(4, l.length));
  // warm halogen (about 3,200 K) to a cool LED (about 6,000 K), linear
  const w = Math.min(1, Math.max(0, l.warmth)), k = Math.max(0, l.intensity);
  LOOK[o + 4] = k * (0.9 + 0.1 * w);
  LOOK[o + 5] = k * (0.95 - 0.13 * w);
  LOOK[o + 6] = k * (1.0 - 0.4 * w);
  // (haze 1: about as much as a humid night by the sea shows, in the pass's units)
  LOOK[o + 7] = Math.max(0, l.haze) * BEAM_K;
  // the same colour of luminance 1, times candela, for the local lights
  const r = 0.9 + 0.1 * w, g = 0.95 - 0.13 * w, b = 1.0 - 0.4 * w, y = 0.2126 * r + 0.7152 * g + 0.0722 * b, cd = k * CD_PER / y;
  LCD[m * 3] = r * cd; LCD[m * 3 + 1] = g * cd; LCD[m * 3 + 2] = b * cd;
}
for (let m = 0; m < N_MODEL; m++) derive(m);

/** Set how a model slot's head lamps light (any of the look's numbers; the rest stay). Takes effect on the next frame. */
export function setHeadlightLook(model: number, look: Partial<HeadlightLook>): void {
  if (!(model >= 0 && model < N_MODEL)) return;
  edits[model] = { ...edits[model], ...look };
  apply(model);
}

/** a model slot's edits as a whole (null: none, its default by its role again) */
export function setHeadlightEdits(model: number, look: Partial<HeadlightLook> | null): void {
  if (!(model >= 0 && model < N_MODEL)) return;
  edits[model] = look;
  apply(model);
}

/** a model slot's look as it is now (a copy) */
export function headlightLook(model: number): HeadlightLook {
  return { ...looks[Math.min(N_MODEL - 1, Math.max(0, model | 0))] };
}

/** checking: each model slot's head lamps as found (ahead, height, side, half spacing, lens radius) and its name */
export function headlightLamps(): { name: string | null; lamp: number[]; tail: number[] }[] {
  return slotNames.map((name, m) => ({ name, lamp: [...LAMPS.subarray(m * 5, m * 5 + 5)], tail: [...TAILS.subarray(m * 5, m * 5 + 5)] }));
}

/** how much haze and dust there is in the air for every beam (1 the usual, 0 no beams seen) */
export function setHeadlightHaze(k: number): void { hazeAll = Math.max(0, k); }
export function headlightHaze(): number { return hazeAll; }

/** the defaults by what a model is: motorbikes' single lamp narrower and dimmer, the working vehicles' older bulbs
 *  warmer, the newest cars' LEDs cool and a little brighter; then what the editor set, over them */
function roleLook(m: number, l: HeadlightLook): HeadlightLook {
  const LED = /cybertruck|g-class|q7|2019|2020|tesla|benz/i;
  const r = slotRoles ? MODELS[slotRoles[m] | 0] : null, name = slotNames[m];
  Object.assign(l, HEADLIGHT_DEFAULT);
  if (r === 'moto') Object.assign(l, { length: 24, spread: 18, intensity: 130 });
  else if (r === 'trotro' || r === 'truck' || r === 'bus') Object.assign(l, { warmth: 0.75, aim: 1.5 });
  if (name && LED.test(name)) Object.assign(l, { warmth: 0.1, intensity: 230 });
  return l;
}
function apply(m: number): void {
  const l = roleLook(m, looks[m]);
  if (edits[m]) Object.assign(l, edits[m]);
  derive(m);
}
/** a model slot's look by its role, without the editor's (what its settings go back to; the plain default until street
 *  life has loaded and the roles are known) */
export const headlightDefault = (model: number): HeadlightLook => roleLook(Math.min(N_MODEL - 1, Math.max(0, model | 0)), { ...HEADLIGHT_DEFAULT });
function lookByRole(names: (string | null)[], role: Float32Array): void {
  slotNames = names; slotRoles = role;
  for (let m = 0; m < N_MODEL; m++) apply(m);
}

/** the lamps of one level's geometry: the part's vertices ahead of the middle, left (z < 0) and right; false: none */
function lampsOf(g: THREE.BufferGeometry | null, o: number, part = LAMP_PART, T: Float32Array = LAMPS): boolean {
  const pm = g?.getAttribute('aPM'), pos = g?.getAttribute('position');
  if (!pm || !pos) return false;
  const p = pm.array as ArrayLike<number>, v = pos.array as ArrayLike<number>, n = pos.count, s = pm.itemSize;
  // (head lamps ahead of the middle, tail lamps behind it)
  const side = part === LAMP_PART ? 1 : -1;
  const c = [0, 0, 0, 0, 0, 0, 0, 0];             // left: x, y, z, count; right: the same
  for (let i = 0; i < n; i++) {
    if ((p[i * s] & 31) !== part || v[i * 3] * side <= 0) continue;
    const k = v[i * 3 + 2] < 0 ? 0 : 4;
    c[k] += v[i * 3]; c[k + 1] += v[i * 3 + 1]; c[k + 2] += v[i * 3 + 2]; c[k + 3]++;
  }
  if (!c[3] && !c[7]) return false;
  for (const k of [0, 4]) if (c[k + 3]) { c[k] /= c[k + 3]; c[k + 1] /= c[k + 3]; c[k + 2] /= c[k + 3]; }
  // the lens: how far its vertices reach from their side's middle
  let r = 0;
  for (let i = 0; i < n; i++) {
    if ((p[i * s] & 31) !== part || v[i * 3] * side <= 0) continue;
    const k = v[i * 3 + 2] < 0 ? 0 : 4;
    r = Math.max(r, Math.hypot(v[i * 3] - c[k], v[i * 3 + 1] - c[k + 1], v[i * 3 + 2] - c[k + 2]));
  }
  const both = c[3] > 0 && c[7] > 0;
  const x = both ? (c[0] + c[4]) / 2 : c[3] ? c[0] : c[4], y = both ? (c[1] + c[5]) / 2 : c[3] ? c[1] : c[5];
  const zl = c[3] ? c[2] : -c[6], zr = c[7] ? c[6] : -c[2];
  // one lamp in the middle (a motorbike's), or a pair; a side missing is the other's mirror
  const single = Math.abs(zl) < 0.15 && Math.abs(zr) < 0.15;
  T[o] = x; T[o + 1] = y;
  T[o + 2] = single ? (both ? (c[2] + c[6]) / 2 : c[3] ? c[2] : c[6]) : both ? (zl + zr) / 2 : 0;
  T[o + 3] = single ? 0 : (Math.abs(zl) + Math.abs(zr)) / 2;
  T[o + 4] = Math.min(0.4, Math.max(0.05, r));
  return true;
}

/** the night light pass's dynamic block, as src/render/lighting/nightLights.ts has it (the lighting puts the pass in
 *  the scene's userData, so street life never imports the lighting's chunk) */
export interface HeadlightSink {
  /** the pass runs (at night) */
  readonly enabled: boolean;
  reserveDynamic(cap: number, half?: boolean): Float32Array;
  commitDynamic(n: number): void;
  /** 1: the pass lights the surfaces too; 0: only the beams in the air (the local lights light the surfaces) */
  readonly surf?: { value: number };
  warmDynamic(renderer: THREE.WebGLRenderer, target: THREE.WebGLRenderTarget | null): Promise<void>;
}

/** floats kept a chosen vehicle: its places at the last snapshot and now (x, y, z, yaw each), the climb with the
 *  steering, the model slot, the light's weight and the beam's, braking (1) or not */
const SEL = 14;

export class Headlights {
  private readonly cap: number;
  private readonly beams: number;
  /** beyond this (m) a vehicle's two head lamps are one light between them with both lamps' light
   *  (Quality.lightsMergeAt) */
  private readonly mergeAt: number;
  private readonly reach: number;
  private readonly beamReach: number;
  /** the night pass's dynamic block (null without the lit pipeline: Medium) */
  private readonly block: Float32Array | null;
  private readonly sel: Float32Array;
  /** the nearest candidates in order (one more than kept: the first left out says where the fade ends) */
  private readonly dist: Float32Array;
  private readonly cand: Int32Array;
  private n = 0;
  private ox = 0;
  private oy = 0;
  private drawn = 0;
  /** lights written to the local lights last frame (vehicles) */
  private lit = 0;
  /** the last frame's night (the snapshot looks at nothing by day) */
  private night = false;
  /** measuring and look-dev (tools: the profiler's on/off): the lights and the beams drawn or not */
  private lightsOn = true;
  private beamsOn = true;

  /** Null where there is nothing to do: the preset has the lights off, or nothing to draw them with (neither the local
   *  lights nor the lit pipeline's pass). */
  static create(veh: VehicleModels, q: Quality, sink: HeadlightSink | null | undefined, lights?: LampLights | null): Headlights | null {
    if ((!sink && !lights) || !(q.lifeHeadlights > 0) || !(q.lifeHeadlightMax > 0)) return null;
    return new Headlights(veh, q, sink ?? null, lights ?? null);
  }

  private constructor(veh: VehicleModels, q: Quality, private readonly sink: HeadlightSink | null, private readonly lights: LampLights | null) {
    this.cap = Math.max(1, Math.round(q.lifeHeadlightMax));
    this.beams = sink ? Math.min(this.cap, Math.max(0, Math.round(q.lifeBeams))) : 0;
    this.mergeAt = q.lightsMergeAt;
    this.reach = q.lifeHeadlights;
    // (a beam further off is a few pixels wide, and the lamp's own glow and bloom carry it)
    this.beamReach = Math.min(this.reach, 80);
    // (at half the resolution and composited, or straight into the scene: Quality.lifeHeadlightRes). With the local
    // lights the pass draws only the beams in the air, for the nearest `beams`
    this.block = sink ? sink.reserveDynamic(lights ? Math.max(1, this.beams) : this.cap, q.lifeHeadlightRes < 1) : null;
    if (sink?.surf) sink.surf.value = lights ? 0 : 1;
    this.sel = new Float32Array(this.cap * SEL);
    this.dist = new Float32Array(this.cap + 1);
    this.cand = new Int32Array(this.cap + 1);
    // where each model's lamps are: its near level, else its middle one, else a guess from its size
    for (let m = 0; m < N_MODEL; m++) {
      const o = m * 5, s = m * MODEL_STRIDE;
      if (!lampsOf(veh.near[m], o) && !lampsOf(veh.mid[m], o)) {
        LAMPS[o] = veh.sizes[s] * 0.5; LAMPS[o + 1] = veh.height[m] / 3; LAMPS[o + 2] = 0;
        LAMPS[o + 3] = 0.35 * veh.sizes[s + 1]; LAMPS[o + 4] = 0.1;
      }
      if (!lampsOf(veh.near[m], o, TAIL_PART, TAILS) && !lampsOf(veh.mid[m], o, TAIL_PART, TAILS)) {
        TAILS[o] = -veh.sizes[s] * 0.5; TAILS[o + 1] = veh.height[m] * 0.45; TAILS[o + 2] = 0;
        TAILS[o + 3] = 0.38 * veh.sizes[s + 1]; TAILS[o + 4] = 0.08;
      }
    }
    lookByRole(veh.names, veh.role);
  }

  /** the program compiled and used once, while street life loads (into the buffer the scene is drawn into) */
  warm(renderer: THREE.WebGLRenderer, target: THREE.WebGLRenderTarget | null): Promise<void> {
    return this.sink ? this.sink.warmDynamic(renderer, target) : Promise.resolve();
  }

  /** measuring and look-dev: the lights on the street and the beams, each drawn or not */
  debug(o: { lights?: boolean; beams?: boolean }): void {
    if (o.lights !== undefined) this.lightsOn = o.lights;
    if (o.beams !== undefined) this.beamsOn = o.beams;
  }

  stats(): { lamps: number; beams: number; lights: number } {
    let b = 0;
    for (let k = 0; k < this.n; k++) if (this.sel[k * SEL + 11] > 0) b++;
    return { lamps: this.n, beams: this.beamsOn ? Math.min(b, this.drawn) : 0, lights: this.lit };
  }

  /** A new snapshot (`f`, src/npc/layout.ts): the nearest vehicles with their lamps on, and their two places. `cam`: the
   *  camera (three's axes). By day nothing is looked at. */
  snap(f: Float32Array, cam: THREE.Vector3): void {
    this.n = 0;
    if (!(this.sink ? this.sink.enabled : this.night) || !this.lightsOn) return;
    const ox = f[H.ox], oy = f[H.oy];
    const cx = cam.x - ox, cy = cam.y, cz = cam.z + oy;
    const dist = this.dist, cand = this.cand, K = this.cap + 1, reach2 = this.reach * this.reach;
    let m = 0;
    // the near groups, the outer ones, then the middle ones (B.vehNear .. B.vehMid + N_MODEL - 1, one run of batches)
    for (let b = 0; b < B.vehMid + N_MODEL; b++) {
      const start = f[H.batch + b * 2], count = f[H.batch + b * 2 + 1];
      for (let i = 0; i < count; i++) {
        const r = (start + i * 3) * 4;
        // flags + 8 x kind; bit 2 of the flags: lamps on (night, and moving: a parked car's are out)
        const fk = f[r + 9], fl = fk - 8 * Math.floor(fk / 8);
        if (fl < 4) continue;
        const dx = f[r + 4] - cx, dy = f[r + 5] - cy, dz = f[r + 6] - cz;
        const d2 = dx * dx + dy * dy + dz * dz;
        if (d2 >= reach2 || (m === K && d2 >= dist[K - 1])) continue;
        let j = m < K ? m++ : K - 1;
        while (j > 0 && dist[j - 1] > d2) { dist[j] = dist[j - 1]; cand[j] = cand[j - 1]; j--; }
        dist[j] = d2; cand[j] = r;
      }
    }
    const n = Math.min(m, this.cap);
    // a light fades out as it nears the first vehicle left out (or the reach), so one taking another's place, or
    // coming into range, brightens from nothing instead of appearing; the beams the same at their own count
    const cutL = m > this.cap ? Math.sqrt(dist[this.cap]) : this.reach;
    const nb = this.beamsOn ? Math.min(this.beams, n) : 0;
    const cutB = Math.min(m > nb ? Math.sqrt(dist[nb]) : this.beamReach, this.beamReach);
    const fadeL = Math.max(6, this.reach * 0.15), fadeB = 6;
    const sel = this.sel;
    for (let k = 0; k < n; k++) {
      const r = cand[k], s = k * SEL, d = Math.sqrt(dist[k]);
      for (let t = 0; t < 8; t++) sel[s + t] = f[r + t];
      sel[s + 13] = d;
      sel[s + 8] = f[r + 10];
      sel[s + 9] = Math.floor(f[r + 9] / 8) % 64;
      // (its lights flashing to wave another through: the flag word's fraction, wasm/accra-sim mind.rs flashing; the
      // main beam, twice the light and half again the beam in the air)
      const fw = f[r + 9], flash = fw - Math.floor(fw) > 0.125;
      sel[s + 10] = Math.min(1, Math.max(0, (cutL - d) / fadeL)) * (flash ? 2 : 1);
      sel[s + 11] = k < nb ? Math.min(1, Math.max(0, (cutB - d) / fadeB)) * (flash ? 1.5 : 1) : 0;
      // (braking: bit 0 of the flags, as the vehicle's shader lights its brake lamps)
      const fl = fw - 8 * Math.floor(fw / 8);
      sel[s + 12] = Math.floor(fl) % 2;
    }
    this.n = n;
    this.ox = ox;
    this.oy = oy;
  }

  /** Once a frame: the chosen vehicles' lamps where their shader draws them (`alpha`: street life's uAlpha): into the
   *  local lights (two head lamps and the tail lamps a vehicle) and the pass's block (the beams in the air; with no
   *  local lights, the light on the surfaces too). `night`: the sky's; by day this is a comparison and nothing else. */
  frame(alpha: number, night: boolean): void {
    this.night = night;
    const n = night && (this.sink ? this.sink.enabled : true) ? this.n : 0;
    this.lit = 0;
    if (n === 0) {
      if (this.drawn) { this.sink?.commitDynamic(0); this.drawn = 0; }
      return;
    }
    const sel = this.sel, out = this.block, ox = this.ox, oy = this.oy, haze = this.beamsOn ? hazeAll : 0;
    const L3 = this.lights;
    // the pass's entries: every vehicle without the local lights, only those with a beam with them
    let np = 0;
    for (let k = 0; k < n; k++) {
      const s = k * SEL;
      // as the vehicle's vertex shader places it (src/npc/materials.ts vehicleMaterial): the yaw turns +Z onto the way
      // of travel and the models face +X; nose up on a climb; then turnY(p) = (c x + s z, y, -s x + c z)
      const yaw = sel[s + 3] + (sel[s + 7] - sel[s + 3]) * alpha - Math.PI / 2;
      const c = Math.cos(yaw), sn = Math.sin(yaw);
      const slope = Math.floor(sel[s + 8]) / 4000 - 0.5;
      const m = sel[s + 9] | 0, L = m * 5, M = m * 8;
      const px = sel[s] + (sel[s + 4] - sel[s]) * alpha + ox, py = sel[s + 1] + (sel[s + 5] - sel[s + 1]) * alpha;
      const pz = sel[s + 2] + (sel[s + 6] - sel[s + 2]) * alpha - oy;
      const lx = LAMPS[L], ly = LAMPS[L + 1] + lx * slope, lz = LAMPS[L + 2];
      const hx = px + c * lx + sn * lz, hy = py + ly, hz = pz - sn * lx + c * lz;
      const inv = 1 / Math.sqrt(1 + slope * slope);
      const fx = c * inv, fy = slope * inv, fz = -sn * inv;
      const w = sel[s + 10];
      if (out && (!L3 || sel[s + 11] > 0) && np < (L3 ? Math.max(1, this.beams) : this.cap)) {
        const o = np++ * STRIDE;
        out[o] = hx; out[o + 1] = hy; out[o + 2] = hz;
        out[o + 3] = LOOK[M + 3];
        out[o + 4] = fx; out[o + 5] = fy; out[o + 6] = fz;
        out[o + 7] = LAMPS[L + 3];
        out[o + 8] = LOOK[M + 4] * w; out[o + 9] = LOOK[M + 5] * w; out[o + 10] = LOOK[M + 6] * w;
        out[o + 11] = LOOK[M + 7] * haze * sel[s + 11];
        out[o + 12] = LOOK[M]; out[o + 13] = LOOK[M + 1]; out[o + 14] = LOOK[M + 2]; out[o + 15] = LAMPS[L + 4];
      }
      if (!L3 || w <= 0) continue;
      // ---- the local lights: each head lamp where it is (one on a motorbike), then the tail lamps as one
      // (its word 13 their half spacing: the coronas draw each lamp's glow where it is)
      const sep = LAMPS[L + 3], heads = sep > 0 && sel[s + 13] < this.mergeAt ? 2 : 1, both = sep > 0 && heads === 1 ? 2 : 1;
      const slot = L3.dyn(heads + 1);
      if (!slot) continue;
      const a = slot.a;
      let o = slot.o;
      for (let h = 0; h < heads; h++) {
        const e = heads === 2 ? (h === 0 ? -sep : sep) : 0;
        a[o] = hx + sn * e; a[o + 1] = hy; a[o + 2] = hz + c * e; a[o + 3] = LOOK[M + 3] * L3.beamReach;
        a[o + 4] = fx; a[o + 5] = fy; a[o + 6] = fz; a[o + 7] = LOOK[M + 2];
        a[o + 8] = LCD[m * 3] * w * both; a[o + 9] = LCD[m * 3 + 1] * w * both; a[o + 10] = LCD[m * 3 + 2] * w * both; a[o + 11] = 1 / LOOK[M];
        a[o + 12] = LAMPS[L + 4]; a[o + 13] = 1 / LOOK[M + 1]; a[o + 14] = F_HEADLAMP; a[o + 15] = 0;
        // (both lamps as one light: their half spacing, where the coronas draw each lamp's glow)
        a[o + 16] = both === 2 ? sep : 0; a[o + 17] = 0; a[o + 18] = 0; a[o + 19] = 0;
        o += REC;
      }
      const T = m * 5, tx = TAILS[T], ty = TAILS[T + 1] + tx * slope, tz = TAILS[T + 2];
      const brake = sel[s + 12] > 0, cd = (brake ? BRAKE_CD : TAIL_CD) * Math.min(1, w);
      a[o] = px + c * tx + sn * tz; a[o + 1] = py + ty; a[o + 2] = pz - sn * tx + c * tz; a[o + 3] = brake ? BRAKE_RANGE : TAIL_RANGE;
      // (a spot facing back: full to 40 degrees off its axis, gone by 85)
      a[o + 4] = -fx; a[o + 5] = -fy; a[o + 6] = -fz; a[o + 7] = 0.0872;
      a[o + 8] = TAIL_RGB[0] * cd; a[o + 9] = TAIL_RGB[1] * cd; a[o + 10] = TAIL_RGB[2] * cd; a[o + 11] = 0.766;
      a[o + 12] = Math.max(TAILS[T + 4], TAILS[T + 3] * 0.8); a[o + 13] = TAILS[T + 3]; a[o + 14] = F_TAIL; a[o + 15] = 0;
      a[o + 16] = 0; a[o + 17] = 0; a[o + 18] = 0; a[o + 19] = 0;
      this.lit += heads + 1;
    }
    if (this.sink) { if (np || this.drawn) this.sink.commitDynamic(np); this.drawn = np; }
  }

  /** nothing drawn (street life turned off) */
  clear(): void {
    this.n = 0;
    if (this.drawn) { this.sink?.commitDynamic(0); this.drawn = 0; }
  }
}
