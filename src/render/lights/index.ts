// The local lights (the light system, Kobina 9 Dec 2026: "these lights should work like real light"): street lamps,
// signals, vehicles' lamps and placed lights as real point and spot lights in every lit material.
//
// How (perf-gate): three's own point and spot lights would cost every material a loop over every light, and a program
// per count. Instead the lights near the camera are chosen once a frame by wasm/accra-lights (one call, nothing
// allocated: a hash grid of the static lights, the moving ones written in place) and written as one uniform block
// (11 kB, binding point 0) that two pieces of GLSL in three's light chunks read (glsl.ts): a pixel finds its screen
// tile and depth bin and evaluates only the lights whose bits are set in both. The chunks are swapped in only while the
// game's renderer compiles or draws, so the editor's own previews (other renderers) never see the block.
//
// The block is bound only for the main view (`bind(true)` round the scene pass): the reflection probes, the picker and
// anything else drawn by the same renderer see an all-zero block (no lights), as their cameras are not the one the
// lights were put in view space for.
//
// Cost: main thread, the call and one upload a frame; GPU, per pixel the lights that reach it (at night). Quality.lights
// caps the count and Quality.lightsRadius the distance; 0 lights = none of this is installed.
import * as THREE from 'three';
import type { Quality } from '../../core/quality';
import { memory } from '../../stream/memory';
import { llFade } from '../materials';
import { LL_LOOP, LL_LUX_TAIL, LL_PARS, LL_ROOM_GLSL, LL_ROOM_LIGHT, LL_PARS_SHAPES, LL_SHADOW_GLSL, LL_SHAPE_GLSL } from './glsl';
import { ROOMS_AT, RoomLight } from './bounce';
import { Coronas } from './coronas';
import { LightBodies } from './bodies';
import { ShadowPool } from './shadowPool';
import { Fittings } from './fittings';

/** the block's size in 32-bit words (wasm/accra-lights WORDS) */
const WORDS = 2752;
/** and with the placed lights' shapes (WORDS_ALL) */
const WORDS_SHAPES = 3940;
const CAM = 32;

type Wasm = typeof import('../../wasm/lights/accra_lights.js');
type LightsCore = InstanceType<Wasm['Lights']>;
/** an owner's records, or what makes them in the module (wasm/accra-lights street.rs) once it is there */
export type Records = Float32Array | null | ((m: Wasm) => Float32Array);

/** the most light a surface gets from one head lamp (LocalLights.glare) */
const GLARE = 5;
/** a float's bits, without allocating (the per-pixel cap into the block) */
const ONE_F = new Float32Array(1), ONE_U = new Uint32Array(ONE_F.buffer);

export class LocalLights {
  private readonly gl: WebGL2RenderingContext;
  private readonly lit: WebGLBuffer;
  private readonly zero: WebGLBuffer;
  private core: LightsCore | null = null;
  private mem: WebAssembly.Memory | null = null;
  private camV = new Float32Array(0);
  private outV = new Uint32Array(0);
  /** checking: the block as the shaders get it (`__accra.lightsBlock`) */
  get block(): Uint32Array { return this.outV; }
  private readonly ids = new Map<string, number>();
  private nextId = 1;
  /** owners' lights sent before the module was ready */
  private readonly pending = new Map<string, Records>();
  private made: Wasm | null = null;
  /** measuring: the owners left out (their names' prefix before ':': 'lamp', 'signals', 'placed'; 'dyn' the moving
   *  lights), and what each left-out owner last sent, to give back */
  private skip: readonly string[] = [];
  private readonly skipped = new Map<string, Float32Array>();
  private readonly size = new THREE.Vector2();
  /** moving lights written this frame (`vehicles`) */
  private nDyn = 0;
  /** lights kept last frame, candidates looked at */
  kept = 0;
  looked = 0;
  /** the system draws its lights (the debug switch; off: the block is all zero) */
  on = true;
  /** a head lamp's light stops at the vehicle ahead (wasm stop_beams; off only to measure it) */
  stopBeams = true;
  /** how far the vehicles' head lamps reach, as a share of their look's length (Quality.lightsBeamReach) */
  beamReach: number;
  /** at most this many lights light one pixel (Quality.lightsPerPixel), sent in the block's head each frame (word 8,
   *  spare until 10 Dec 2026), so it changes with no shader compiled */
  perPixel: number;
  /** The most light a surface gets from one head lamp, however near, in the scene's units (a street lamp's pool on the road is about 4; 0:
   *  no such limit). Its 20,000 candela on somebody five metres in front of a car are some twenty times that pool: an eye or a camera draws back
   *  from it, the night's exposure here does not, and dark trousers came out white up to the beam's sharp top (Makola, 25 Dec 2026).
   *  What is well under it is left as it was: the road, which the beam only grazes. Sent in the block's head (word 9) */
  glare = GLARE;
  cap: number;
  radius: number;
  /** candela to the scene's light units (tuned by eye against the night grade: a sodium lamp's pool on the road) */
  units = 0.1;
  /** what is left of the painted wash (src/render/materials.ts streetLight) within the radius, where the lamps light */
  wash = 0.45;
  /** the glow round the lights seen (src/render/lights/coronas.ts), once the scene is there */
  coronas: Coronas | null = null;
  /** the main view's block is bound now */
  private bound = false;
  /** the shader chunks in force round the renderer's calls */
  private depth = 0;

  /** Installs the chunks and the buffers on the game's renderer, before anything is compiled; the module loads after
   *  (until then the block is zero). Null when the preset has no local lights. */
  static install(renderer: THREE.WebGLRenderer, q: Quality, shapes = false, lamps = false, rooms: boolean | 'asked' = false): LocalLights | null {
    if (!(q.lights > 0) && !(shapes && q.lightsGlow > 0)) return null;
    return new LocalLights(renderer, q, shapes, shapes && lamps && q.lampReach > 0 && q.lampsDrawn > 0, shapes ? rooms : false);
  }

  /** the placed lights' shapes, stop planes, behaviours and shadows are on (src/render/lights/doc.ts) */
  readonly shapes: boolean;
  /** the words sent a frame */
  private readonly words: number;
  /** s and the hour of the day (0 to 24), for how the lights burn and when they are lit */
  time = 0;
  hour = 20;
  /** the light on each surface as colours, in place of the picture */
  lux = false;
  /** the few shadows (Quality.lightShadows), and the lamps' lit faces */
  shadows: ShadowPool | null = null;
  bodies: LightBodies | null = null;
  /** the light that comes back off a room's walls (Quality.bounce) */
  rooms: RoomLight | null = null;
  /** the lamps themselves (fittings.ts), on a page that has them (`install`), and what they are put in: in the scene from the start, so the
   *  lighting has it in its layers and the picker leaves it out */
  readonly lampRoot = new THREE.Group();
  lamps: Fittings | null = null;

  private constructor(private readonly renderer: THREE.WebGLRenderer, private readonly q: Quality, shapes: boolean, private readonly withLamps: boolean, rooms: boolean | 'asked') {
    this.shapes = shapes;
    const words = (this.words = shapes ? WORDS_SHAPES : WORDS), casts = q.lights > 0;
    // (Low: the glow at each lamp and its lit face, no light cast)
    this.cap = Math.min(128, casts ? q.lights : q.lightsGlow);
    this.radius = casts ? q.lightsRadius : 60;
    this.beamReach = q.lightsBeamReach;
    this.perPixel = Math.max(1, q.lightsPerPixel | 0);
    const gl = (this.gl = renderer.getContext() as WebGL2RenderingContext);
    const mk = () => {
      const b = gl.createBuffer()!;
      gl.bindBuffer(gl.UNIFORM_BUFFER, b);
      gl.bufferData(gl.UNIFORM_BUFFER, words * 4, gl.DYNAMIC_DRAW);
      return b;
    };
    this.lit = mk();
    this.zero = mk();
    gl.bindBuffer(gl.UNIFORM_BUFFER, null);
    memory.add('lights', words * 8);
    gl.bindBufferBase(gl.UNIFORM_BUFFER, 0, this.zero);
    if (!casts) { void this.load(); return; }
    if (shapes && q.lightShadows > 0) this.shadows = new ShadowPool(renderer, q.lightShadows);
    if (rooms === true && q.bounce > 0) this.rooms = new RoomLight(renderer, q.bounce, q.bounceSpacing);
    // (the game: a building's baked light is read by its own materials alone, bounce.ts BAKED_GLSL)
    this.asked = rooms === 'asked' && q.bounce > 0;
    // three's chunks with the block and the loop, for this renderer's programs only
    const SC = THREE.ShaderChunk as unknown as Record<string, string>;
    // (measuring only: ?llrep=N runs each pixel's loop N times, so what a kind of light costs shows N times over the
    // frame's noise: tools/lights/lightsprof.mjs --llrep; the light is N times too bright then)
    const rep = Math.max(1, Math.min(16, Number(new URLSearchParams(location.search).get('llrep')) || 1));
    const P = SC.lights_pars_begin + (shapes ? (q.lightShine ? '\n#define LL_SHINE\n' : '') + LL_PARS_SHAPES + LL_SHAPE_GLSL + (this.shadows ? this.shadows.defines + LL_SHADOW_GLSL : '') + (this.rooms ? this.rooms.defines + LL_ROOM_GLSL : '') : LL_PARS);
    // (every one: the names are in the loop's comments too)
    // (LL_NONE in a material's defines: a surface that no lamp here ever lights is made without the loop. Not run, it still cost a
    // station's walls and floors 4 ms a picture on Medium by day: 30 Dec 2026, docs/worklog/train-session.md)
    const unless = (s: string): string => `\n#ifndef LL_NONE\n${s}\n#endif\n`, E = unless((q.lightsPerPixel > 0 ? LL_LOOP.replaceAll('LL_REP', String(rep)) : '\nfloat lllux = 0.0;\n') + (shapes ? LL_ROOM_LIGHT : '')) + SC.lights_fragment_end + (shapes ? unless(LL_LUX_TAIL) : '');
    let keepP = '', keepE = '';
    const enter = () => {
      if (this.depth++ === 0) { keepP = SC.lights_pars_begin; keepE = SC.lights_fragment_end; SC.lights_pars_begin = P; SC.lights_fragment_end = E; }
    };
    const leave = () => {
      if (--this.depth === 0) { SC.lights_pars_begin = keepP; SC.lights_fragment_end = keepE; }
    };
    const r = renderer as unknown as Record<'render' | 'compile', (...a: unknown[]) => unknown>;
    for (const k of ['render', 'compile'] as const) {
      const f = r[k];
      r[k] = function (this: unknown, ...a: unknown[]) {
        enter();
        try { return f.apply(this, a); } finally { leave(); }
      };
    }
    void this.load();
  }

  private sentEmpty = false;
  private readonly asked: boolean = false;
  /** a building's baked light comes in (src/mall/city.ts), or goes; null where this preset reads none */
  indoors(on: boolean): RoomLight | null {
    if (!this.asked) return null;
    if (on) this.rooms ??= new RoomLight(this.renderer, 2, 1, false);
    else this.rooms?.dropBaked();
    return this.rooms;
  }

  private async load(): Promise<void> {
    try {
      const m: Wasm = await import('../../wasm/lights/accra_lights.js');
      const out = await m.default();
      this.mem = out.memory;
      this.core = new m.Lights();
      this.made = m;
      if (this.shapes) this.core.set_shapes(true, this.shadows?.tiles ?? 0, this.q.lightShadows, this.q.lightShadowDraws);
      if (this.withLamps) {
        this.core.set_lamps(true);
        this.lamps = new Fittings(this.renderer, m, this.core, out.memory, this.q.lampsDrawn, this.q.lampReach);
        this.lamps.group.layers.mask = this.lampRoot.layers.mask;
        this.lampRoot.add(this.lamps.group);
      }
      for (const [k, v] of this.pendingPlaced) this.setPlaced(k, v);
      this.pendingPlaced.clear();
      for (const [k, v] of this.pending) this.set(k, v);
      this.pending.clear();
    } catch (e) {
      console.error('local lights', e);
    }
  }

  private views(): void {
    const c = this.core!, buf = this.mem!.buffer;
    if (this.camV.buffer === buf) return;
    this.camV = new Float32Array(buf, c.cam_ptr(), CAM);
    this.outV = new Uint32Array(buf, c.out_ptr(), this.words);
  }

  /** what of theirs is no surface to click on or to be fixed to (each has its own way to place its corners, which a pass that swaps the
   *  materials does not know: src/render/picker.ts) */
  get marks(): THREE.Object3D[] { return [this.lampRoot, this.bodies?.mesh, this.coronas?.mesh].filter((o): o is THREE.Mesh | THREE.Group => !!o); }

  /** the coronas into the scene (main.ts, once it has one) */
  private scene: THREE.Scene | null = null;
  attach(scene: THREE.Scene): void {
    this.scene = scene;
    this.lampRoot.name = 'lamps';
    if (this.withLamps) scene.add(this.lampRoot);
    if (!this.coronas) {
      this.coronas = new Coronas(scene, 128, this.shapes);
      // (Low: the glow is all there is of a placed light, and no bloom spreads it: a wider one)
      if (this.shapes && this.q.lights === 0) this.coronas.look.set(0.05, 5, 60);
    }
    if (this.shapes && !this.bodies) this.bodies = new LightBodies(scene, 128);
  }

  private readonly pendingPlaced = new Map<string, Float32Array | null>();
  /** an owner's placed lights (doc.ts `defsOf`), replacing what it had */
  setPlaced(owner: string, defs: Float32Array | null): void {
    if (!this.core) { this.pendingPlaced.set(owner, defs); return; }
    let id = this.ids.get(owner);
    if (!defs?.length) { if (id !== undefined) { this.core.remove_owner(id); this.ids.delete(owner); } return; }
    if (id === undefined) this.ids.set(owner, (id = this.nextId++));
    this.core.set_placed(id, defs);
  }

  /** the light at a place on a surface facing n, nothing in the way: lux, then key and lux of the lights that give the most */
  luxAt(p: THREE.Vector3, n: THREE.Vector3, night: boolean): Float32Array { return this.core?.lux_at(p.x, p.y, p.z, n.x, n.y, n.z, night) ?? new Float32Array(1); }

  /** candela straight ahead (doc.ts TYPES) */
  candela(type: number, lumens: number, full: number, gone: number): number { return this.core?.candela(type, lumens, full, gone) ?? 0; }

  /** something that throws a shadow moved within r of p */
  touch(p: THREE.Vector3, r: number): void { this.core?.shadow_touch(p.x, p.y, p.z, r); }

  /** after `frame`, before the scene: this frame's few shadow views drawn; how many */
  drawShadows(scene: THREE.Scene, camera: THREE.Camera): number {
    if (!this.shadows || !this.core) return 0;
    const n = this.core.jobs();
    if (n) this.shadows.draw(new Float32Array(this.mem!.buffer, this.core.jobs_ptr(), n * 16), n, scene, camera);
    return n;
  }

  /** an owner's lights (records of REC floats, records.ts), replacing what it had; null or empty: none */
  set(owner: string, from: Records): void {
    if (!this.core) { this.pending.set(owner, from); return; }
    let recs = typeof from === 'function' ? from(this.made!) : from;
    if (this.skip.length && this.skip.includes(owner.split(':')[0])) {
      if (recs && recs.length) this.skipped.set(owner, recs); else this.skipped.delete(owner);
      recs = null;
    }
    let id = this.ids.get(owner);
    if (!recs || !recs.length) {
      if (id !== undefined) { this.core.remove_owner(id); this.ids.delete(owner); }
      return;
    }
    if (id === undefined) this.ids.set(owner, (id = this.nextId++));
    this.core.set_owner(id, recs);
  }

  /** the street's vehicles' lamps among this frame's moving lights (src/npc/headlights.ts, once a frame): written in the
   *  module itself, from one of its objects to the other (wasm/accra-lights lamps.rs); how many lights */
  vehicles(lamps: InstanceType<Wasm['Lamps']>, alpha: number, haze: number): number {
    if (!this.core) return 0;
    const n = lamps.light(this.core, this.nDyn, alpha, haze, this.beamReach);
    this.nDyn += n;
    return n;
  }

  /** more of this frame's moving lights, as records (records.ts): a train's lamps (src/rail/pesaLamps.ts) */
  moving(recs: Float32Array): void { if (this.core) this.nDyn += this.core.put_dyn(this.nDyn, recs); }

  /** Once a frame before the scene is drawn: the lights chosen for this camera and uploaded. `sig`: the signals' clock
   *  and amber (s). `wide`, `high`: the size of a smaller picture this camera draws (from its target's own corner: a pixel
   *  finds its lights by where it lies), left out for the screen; the main view is then asked for again before it is drawn */
  frame(camera: THREE.PerspectiveCamera, night: boolean, sigTime: number, amber: number, wide = 0, high = 0): void {
    const core = this.core;
    if (!core) return;
    this.views();
    const c = this.camV;
    camera.updateMatrixWorld();
    const v = camera.matrixWorldInverse.elements;
    for (let i = 0; i < 16; i++) c[i] = v[i];
    const p = camera.matrixWorld.elements;
    c[16] = p[12]; c[17] = p[13]; c[18] = p[14];
    c[19] = Math.tan((camera.fov * Math.PI) / 360) / camera.zoom;
    c[20] = camera.aspect; c[21] = camera.near; c[22] = camera.far;
    c[23] = this.on ? this.cap : 0; c[24] = this.radius; c[25] = night ? 1 : 0; c[26] = this.units;
    if (wide) this.size.set(wide, high); else this.renderer.getDrawingBufferSize(this.size);
    c[27] = this.size.x; c[28] = this.size.y; c[29] = sigTime; c[30] = amber; c[31] = this.stopBeams ? 1 : 0;
    llFade.value.set(night && this.on && this.cap > 0 ? this.radius : 0, this.wash);
    if (this.testLamps) this.nDyn += core.put_dyn(this.nDyn, this.testLamps);
    if (this.shapes) core.clock(this.time, this.hour);
    this.kept = core.frame(this.skip.length && this.skip.includes('dyn') ? 0 : this.nDyn);
    this.looked = core.looked;
    this.coronas?.frame(this.on ? this.kept : 0, night, this.size.x, this.size.y);
    this.bodies?.frame(this.on ? this.kept : 0);
    this.nDyn = 0;
    // (the per-pixel cap into the head's spare word 8, as the float the shader reads: llHead[2].x)
    ONE_F[0] = this.perPixel;
    this.outV[8] = ONE_U[0];
    ONE_F[0] = this.glare > 0 ? 1 / this.glare : 0;
    this.outV[9] = ONE_U[0];
    if (this.shapes) { ONE_F[0] = this.lux ? 1 / this.units : 0; this.outV[15] = ONE_U[0]; }
    if (this.rooms) this.rooms.frame(camera, night, this.time, this.hour, this.units, this.outV, ROOMS_AT);
    const gl = this.gl;
    // (none lit, none lit when it was last sent, no room's light in it: what lies there says so already, and by day that is nearly every frame: 11 to 16 kB of it)
    const empty = this.kept === 0 && !this.rooms;
    if (empty && this.sentEmpty) { if (!this.bare) this.lamps?.frame(this.on); return; } this.sentEmpty = empty;
    gl.bindBuffer(gl.UNIFORM_BUFFER, this.lit);
    // (whole: on this driver a part of a buffer in use costs a new buffer and a copy of the rest)
    gl.bufferData(gl.UNIFORM_BUFFER, this.outV, gl.DYNAMIC_DRAW);
    gl.bindBuffer(gl.UNIFORM_BUFFER, null);
    // (last: a lamp's shape made on the way may grow the module's memory, and the block's view with it)
    if (!this.bare) this.lamps?.frame(this.on);
  }

  /** The lights for another view that is drawn beside the main one (a mirror's: src/home/mirror.ts): chosen for it, bound while `draw` runs, in a block of its own. `tx`, `ty`: the tangents of half its
   *  widest angles; its frustum may lie to one side, so every tile has every light of the view and the depth bins alone tell them apart. The main view's are chosen anew by `frame`, before or after */
  private beside: WebGLBuffer | null = null;
  aside(camera: THREE.PerspectiveCamera, tx: number, ty: number, draw: () => void): void {
    const core = this.core; if (!core) { draw(); return; } this.views(); const c = this.camV, o = this.outV, v = camera.matrixWorldInverse.elements, p = camera.matrixWorld.elements, gl = this.gl;
    for (let i = 0; i < 16; i++) c[i] = v[i]; c[16] = p[12]; c[17] = p[13]; c[18] = p[14]; c[19] = ty; c[20] = tx / ty; c[21] = camera.near; c[22] = camera.far; c[23] = this.on ? this.cap : 0; c[24] = this.radius; c[26] = this.units; c[27] = c[28] = 64;
    core.frame(0); for (let w = 0; w < 4; w++) { let all = 0; for (let i = 80 + w; i < 656; i += 4) all |= o[i]; for (let i = 80 + w; i < 656; i += 4) o[i] = all; }
    ONE_F[0] = this.perPixel; o[8] = ONE_U[0]; ONE_F[0] = 0; o[9] = ONE_U[0]; if (this.shapes) { ONE_F[0] = 1 / this.units; o[15] = this.lux ? ONE_U[0] : 0; if (this.rooms) o[ROOMS_AT] = 0; }
    this.beside ??= gl.createBuffer(); gl.bindBuffer(gl.UNIFORM_BUFFER, this.beside); gl.bufferData(gl.UNIFORM_BUFFER, o, gl.DYNAMIC_DRAW); gl.bindBuffer(gl.UNIFORM_BUFFER, null); gl.bindBufferBase(gl.UNIFORM_BUFFER, 0, this.beside);
    draw(); gl.bindBufferBase(gl.UNIFORM_BUFFER, 0, this.bound ? this.lit : this.zero);
  }

  /** the main view's lights bound (true) or none (false: probes, picker, overlays) */
  bind(on: boolean): void {
    if (on === this.bound) return;
    this.bound = on;
    this.gl.bindBufferBase(this.gl.UNIFORM_BUFFER, 0, on ? this.lit : this.zero);
  }

  stats(): { known: number; kept: number; looked: number; lamps: Fittings['drawn'] | null } {
    return { known: this.core ? this.core.count() : 0, kept: this.kept, looked: this.looked, lamps: this.lamps?.drawn ?? null };
  }

  /** measuring and look-dev: on/off, the cap, the radius, the units, the wash left within the radius, the kinds of
   *  light left out (`skip`: owners' prefixes, 'dyn' the moving lights; [] gives them all back) */
  /** measuring: the lights without their lamps (tools/lights/lampcost.mjs) */
  private bare = false;
  /** look-dev: a car's two head lamps that stay where they are put (tools/signs/signshots.mjs --lamps) */
  private testLamps: Float32Array | null = null;
  debug(o: { lamps?: number[] | null; on?: boolean; cap?: number; radius?: number; units?: number; wash?: number; corona?: number[]; skip?: string[]; bare?: boolean; stop?: boolean; reach?: number; perPixel?: number; glare?: number }): void {
    if (o.lamps !== undefined) this.testLamps = o.lamps ? new Float32Array(o.lamps) : null;
    if (o.bare !== undefined) { this.bare = o.bare; this.lampRoot.visible = !o.bare; }
    if (o.glare !== undefined) this.glare = o.glare;
    if (o.stop !== undefined) this.stopBeams = o.stop;
    if (o.perPixel !== undefined) this.perPixel = Math.max(1, o.perPixel | 0);
    if (o.reach !== undefined) this.beamReach = o.reach;
    if (o.skip && this.core) {
      const back = [...this.skipped];
      this.skipped.clear();
      // (those now left out taken from the core and held; those given back sent again)
      const out = [...this.ids.keys()].filter((k) => o.skip!.includes(k.split(':')[0]));
      this.skip = [];
      for (const [k, r] of back) this.set(k, r);
      this.skip = o.skip;
      for (const k of out) {
        const id = this.ids.get(k)!;
        this.skipped.set(k, this.core.owner_recs(id));
        this.core.remove_owner(id);
        this.ids.delete(k);
      }
    }
    if (o.wash !== undefined) this.wash = o.wash;
    if (o.corona && this.coronas) this.coronas.look.fromArray(o.corona);
    if (o.on !== undefined) this.on = o.on;
    if (o.cap !== undefined) this.cap = Math.max(0, Math.min(128, o.cap));
    if (o.radius !== undefined) this.radius = o.radius;
    if (o.units !== undefined) this.units = o.units;
  }
}
