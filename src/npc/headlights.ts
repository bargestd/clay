// Head lamps that light the street at night and show their beams in the air (Kobina, 23 Oct 2026: "the head light
// show no beam and doesn't shed light on the surroundings"). The lamps' own glow is the vehicle material's (part 7,
// src/npc/materials.ts). This turns the nearest moving vehicles' lamps into lights of the lit pipeline's night light
// pass (src/render/lighting/nightLights.ts, its dynamic block): a pool of light on the road and on whatever stands
// ahead of each pair of lamps, and for the nearest few the beam seen in the hazy air, which the pass integrates through
// the cones up to the surface.
//
// All of it that computes is Rust (Kobina, 25 Dec 2026: "the opportunity to move ts things there to rust"; here until then,
// the same numbers to the bit: tools/occlusion/lampcheck.mjs): where each model's lamps are is found as its level is
// unpacked (wasm/accra-cars, in the loading worker); which vehicles (the nearest `lifeHeadlightMax` within `lifeHeadlights`
// metres) is chosen in the simulation as it writes the snapshot (wasm/accra-sim lamps.rs) and stands at its end; and once a
// frame one call (wasm/accra-lights lamps.rs) moves those few between their places as their shader moves them and writes
// their lights straight among the local lights' moving ones, in the same module. Here: the looks the car editor sets, and
// the glue.
//
// Cost (perf-gate). A snapshot: at most 24 x 14 floats copied in. A frame: that call, and the pass's block (16 floats an
// entry, at most cap x 64 bytes), which is uploaded whole. Nothing allocated after load. By day nothing: no selection, no
// call, no draw. The GPU side is the pass's: at night, one instanced draw at half the resolution and a composite into the
// scene (Quality.lifeHeadlights, lifeBeams; their measured cost is written there).
import type * as THREE from 'three';
import type { Quality } from '../core/quality';
import type { VehicleModels } from './assets';
import { H, LAMP_F, LAMPS_MOST, MODELS, N_MODEL } from './layout';

/** the vehicles' lamps in Rust (wasm/accra-lights lamps.rs) */
export type LampsCore = InstanceType<typeof import('../wasm/lights/accra_lights.js')['Lamps']>;
/** the local lights (src/render/lights), as main.ts puts them in the scene's userData */
export interface LampLights {
  /** the chosen vehicles' lamps where they are now, among this frame's moving lights: how many lights */
  vehicles(lamps: LampsCore, alpha: number, haze: number): number;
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
/** the kernel, once street life has made it (null: none, and the looks below wait for it) */
let core: LampsCore | null = null;
const looks: HeadlightLook[] = Array.from({ length: N_MODEL }, () => ({ ...HEADLIGHT_DEFAULT }));
/** per model slot, what the editor set (src/npc/carEdits.ts `<id>:h`), over the slot's default by its role */
const edits: (Partial<HeadlightLook> | null)[] = new Array(N_MODEL).fill(null);
/** the slots' names and roles, once street life has loaded (the defaults by role need them) */
let slotNames: readonly (string | null)[] = [], slotRoles: Float32Array | null = null;
let hazeAll = 1;

function derive(m: number): void {
  const l = looks[m];
  core?.look(m, l.length, l.spread, l.spreadV, l.aim, l.intensity, l.warmth, l.haze);
}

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
  return slotNames.map((name, m) => { const p = [...(core?.placed(m) ?? [])]; return { name, lamp: p.slice(0, 5), tail: p.slice(5) }; });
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

/** floats a chosen vehicle: its places at the last snapshot and now (x, y, z, yaw each), the climb with the steering, the
 *  model slot, the light's weight and the beam's, braking (1) or not, how far off (wasm/accra-sim lamps.rs) */
const SEL = LAMP_F;

export class Headlights {
  private readonly cap: number;
  private readonly beams: number;
  private readonly reach: number;
  /** the night pass's dynamic block (null without the lit pipeline: Medium), and the kernel's, which it is a copy of */
  private readonly block: Float32Array | null;
  private from = new Float32Array(0);
  private sel = new Float32Array(0);
  private n = 0;
  private drawn = 0;
  /** lights written to the local lights last frame (vehicles) */
  private lit = 0;
  /** the last frame's night (the snapshot looks at nothing by day) */
  private night = false;
  /** measuring and look-dev (tools: the profiler's on/off): the lights and the beams drawn or not */
  private lightsOn = true;
  private beamsOn = true;

  /** Null where there is nothing to do: the preset has the lights off, or nothing to draw them with (neither the local
   *  lights nor the lit pipeline's pass); then nothing of theirs is fetched. */
  static async create(veh: VehicleModels, q: Quality, sink: HeadlightSink | null | undefined, lights?: LampLights | null): Promise<Headlights | null> {
    if ((!sink && !lights) || !(q.lifeHeadlights > 0) || !(q.lifeHeadlightMax > 0)) return null;
    // (the local lights' own module: made once a page, so its instance is theirs)
    const m = await import('../wasm/lights/accra_lights.js'), { memory } = await m.default();
    return new Headlights(veh, q, sink ?? null, lights ?? null, m.Lamps, memory);
  }

  private readonly k: LampsCore;
  private constructor(veh: VehicleModels, q: Quality, private readonly sink: HeadlightSink | null, private readonly lights: LampLights | null,
    Lamps: new (room: number, mergeAt: number) => LampsCore, private readonly mem: WebAssembly.Memory) {
    this.cap = Math.min(LAMPS_MOST, Math.max(1, Math.round(q.lifeHeadlightMax)));
    this.beams = sink ? Math.min(this.cap, Math.max(0, Math.round(q.lifeBeams))) : 0;
    this.reach = q.lifeHeadlights;
    // (at half the resolution and composited, or straight into the scene: Quality.lifeHeadlightRes). With the local
    // lights the pass draws only the beams in the air, for the nearest `beams`
    const room = sink ? (lights ? Math.max(1, this.beams) : this.cap) : 0;
    this.block = sink ? sink.reserveDynamic(room, q.lifeHeadlightRes < 1) : null;
    if (sink?.surf) sink.surf.value = lights ? 0 : 1;
    this.k = core = new Lamps(room, q.lightsMergeAt);
    this.k.places(veh.lamps, veh.sizes, veh.height);
    lookByRole(veh.names, veh.role);
  }

  /** the kernel's memory as arrays (made again where it has grown) */
  private views(): void {
    const b = this.mem.buffer;
    if (this.sel.buffer === b) return;
    this.sel = new Float32Array(b, this.k.sel_ptr(), LAMPS_MOST * SEL);
    this.from = new Float32Array(b, this.k.block_ptr(), this.block?.length ?? 0);
  }

  /** what the simulation is asked to choose (layout.ts SimInit.lamps): vehicles lit at most, beams at most, how far (m) */
  get asks(): [number, number, number] { return [this.cap, this.beams, this.reach]; }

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
    return { lamps: this.n, beams: this.beamsOn && this.n ? Math.min(this.k.beams, this.drawn) : 0, lights: this.lit };
  }

  /** A new snapshot (`f`, src/npc/layout.ts): the vehicles chosen in it, copied out. By day nothing is looked at. */
  snap(f: Float32Array): void {
    this.n = 0;
    if (!(this.sink ? this.sink.enabled : this.night) || !this.lightsOn) return;
    const at = f[H.lamps] * 4, n = Math.min(this.cap, f[H.lamps + 1]), sel = (this.views(), this.sel);
    for (let i = 0; i < n * SEL; i++) sel[i] = f[at + i];
    this.k.chosen(n, f[H.ox], f[H.oy], this.beamsOn);
    this.n = n;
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
    const haze = this.beamsOn ? hazeAll : 0;
    if (this.lights) this.lit = this.lights.vehicles(this.k, alpha, haze);
    else this.k.pass_only(alpha, haze);
    if (!this.sink) return;
    const np = this.k.passed;
    if (np) { this.views(); this.block!.set(this.from); }
    if (np || this.drawn) this.sink.commitDynamic(np);
    this.drawn = np;
  }

  /** nothing drawn (street life turned off) */
  clear(): void {
    this.n = 0;
    if (this.drawn) { this.sink?.commitDynamic(0); this.drawn = 0; }
  }
}
