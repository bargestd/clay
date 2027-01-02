// Street life: the vehicles, people, dogs and birds round the camera. The simulation runs in a worker
// (src/workers/sim.worker.ts, wasm/accra-sim) at 20 steps a second and answers each step with a snapshot: one float
// texture of instance records, grouped by what draws them. This file owns the meshes (one per model per level of
// detail, instanced), hands each snapshot to the GPU as it is, and sounds the horns.
//
// Cost (perf-gate), on the main thread: per frame two uniforms and an accumulator; per snapshot (20 a second) one
// texture upload of 20 to 60 kB, the header's 45 (start, count) pairs copied into mesh counts, and a message each way.
// (Quality.lifeCull: and how far the camera has turned and moved since the snapshot was made, a dozen sums a frame, which
// says how many of each vehicles' group are drawn: cut().)
// Nothing per entity, nothing allocated but the snapshot's own typed-array view. Groups of a kind share one material
// (a group's place in the texture is a one-value attribute), so three changes no state between them. Draws: one per group that has
// anything in view (vehicles: 8 models near and middle, one draw for every far one; people: a draw per variant per
// level; dogs 2, the leash, birds, two for the ground shadows), none above the height ceilings or while a count is
// zero. No shadow pass, no extra pass, no read-back. Models and clips load after the city is flyable.
import * as THREE from 'three';
import type { Quality } from '../core/quality';
import type { RoadBed, TerrainData } from '../gen/terrainSampler';
import type { SharedUniforms } from '../render/materials';
import { solidWalls } from '../render/solidWalls';
import { memory } from '../stream/memory';
import { N_CLIP, VTAB, fetchOutfit, humanGeometry, loadHumans, loadPeople, loadVehicles, type Opened, type PeopleModels, type VehicleModels } from './assets';
import { OutfitWindow } from './outfits';
import { FlowLayer, flowCap } from './flow';
import { Horn } from './horn';
import { hairWeightsTo } from '../hair/library';
import { hairMaterial, loadStreetHair, type StreetHair } from '../hair/street';
import { clothingTo } from './clothing';
import { carDriversTo, carWeightsTo } from './carEdits';
import { B, BINS, C, COUNTS, countOf, DRV_CAP, H, HAIR_GROUPS, heldReach, LIST, MAX_VARIANT, MODEL_STRIDE, MOST_OF, N_MODEL, N_ROLE, PED_LEVELS, RIDES_MAX, STEP, TEXELS, TEX_W, TURNS, snapshotRows, type SimInit, type SimRequest, type SimResponse, type SimStep } from './layout';
import { INSIDE, InsidePool, loadInside, oneInside } from './cabin';
import { sendInStrips } from '../render/ktx2';
import { bayOf, cabinOf, skinOf, type Insides } from './cabinShader';
import { birdMaterial, castSun, dogMaterial, heroMaterial, leashMaterial, peopleMaterial, RIDE_AT, shadowMaterial, vehicleMaterial, type HeroTextures, type Laying, type LifeUniforms } from './materials';
import { lifeWarm, vehicleRole, type VehicleLook } from './vehicleLook';
import { OFFICIAL, official } from './wear';
import { DRIVERS, driverData, driverGeometry, driverMaterial, poseDriver } from './driver';
import { loadRiders, riderGroups, type QuadRiders } from './rider';
import { simSignals } from '../traffic/simSignals';
import { simPaths } from '../traffic/simPaths';
import { Headlights, type HeadlightSink, type LampLights } from './headlights';
import type { SoundMsg } from '../sound/bus';
import type { TouchAsk } from '../shore/touch';
import type { BridgeDef } from '../bridges/types';

export interface LifeOptions {
  scene: THREE.Scene; renderer: THREE.WebGLRenderer; camera: THREE.PerspectiveCamera; q: Quality; shared: SharedUniforms;
  dataRoot: string; terrain: TerrainData;
  /** the bridges (src/bridges): where one carries a road, its lanes take the deck's height */
  bridges?: BridgeDef[];
  /** the railway drawn and changed in the editor (src/rail/crossings.ts RailMade): its crossings are shut and driven over with the city's */
  rail?: import('../rail/crossings').RailMade | null;
  /** the ground laid flat under the roads (the road chunks' tiles as they are now; each change follows by bed()) */
  bed?: RoadBed;
  /** the layer its meshes are drawn on (the lighting's reflection probes leave one layer out: nothing that moves belongs in them) */
  layer: number;
  /** the sun's direction (towards it) */
  sun: () => THREE.Vector3;
  /** the buffer the scene is drawn into (the post chain's on High and Ultra; null = the screen) */
  sceneTarget: () => THREE.WebGLRenderTarget | null;
  /** the models and materials only (`kit`), no street simulation: the physics playground (src/playground/main.tsx),
   *  which draws the game's own people and vehicles with them and has no city */
  kitOnly?: boolean;
  /** the game is there to draw its own vehicles with the kit (src/game/draw.ts): on Low their middle levels are kept
   *  for it (assets.ts loadVehicles `game`); a page without the game keeps none */
  game?: boolean;
}

export interface FullInside { /** src/npc/cabins */ design: string; geom: THREE.InstancedBufferGeometry; body: THREE.BufferAttribute | null; mat: THREE.Material; /** what an open lid shows of it, and the engine bay's own program */ opened: Opened; bay: THREE.Material; free(): void }

/** What the game (src/game/draw.ts) needs to draw its own vehicles and people as street life draws them: the models,
 *  the sun and clock uniforms, and materials made exactly as street life makes its own but reading another set of
 *  records (`u`); and a copy of the last snapshot, to take a person's look from. */
export interface LifeKit {
  veh: VehicleModels | null;
  ppl: PeopleModels | null;
  u: LifeUniforms;
  /** a vehicle's near-level body (`pane`: its windows) */
  vehicle: ((u: LifeUniforms, pane: boolean) => THREE.Material) | null;
  /** The near cars' designed insides (Quality.carInside; src/npc/cabin.ts), null where the preset has none. `near`: a model's sheet is wanted; `light`: the street's own form's material;
   *  `full`: a model's full form with its own sheets, for the car the player is in (null: the preset has none, or the model), which `free` lets go of */
  inside: { /** (Low, Medium) no other car has one, and the player's own is there while it is looked out of: this is its body's far side then, dark and without its windows; null: every near car has one */ back: THREE.Material | null;
    near(m: number): void; light(u: LifeUniforms): THREE.Material; /** (the full form's one material, to be compiled ahead) */ whole(u: LifeUniforms): THREE.Material | null; /** the engine bay's own program, over the light form's sheets */ bay(u: LifeUniforms): THREE.Material; full(u: LifeUniforms, m: number): Promise<FullInside | null> } | null;
  /** the programs of what is in `o` made now, for the picture the scene is drawn into, and not on the frame that first shows it */
  compile(o: THREE.Object3D): Promise<void>;
  /** a person at `level` (`cut`: the Sketchfab people's hair), skinned from `anim` */
  person: ((u: LifeUniforms, anim: THREE.Texture, level: number, cut: boolean) => THREE.Material) | null;
  /** a driver at the wheel (src/npc/driver.ts), a man (sex 0) or a woman, at the near level: the geometry (the body, or
   *  `cut` the hair) and its material reading the vehicle records of `u`; null where the preset draws no drivers */
  driver: ((u: LifeUniforms, sex: number, cut: boolean) => { geom: THREE.InstancedBufferGeometry; mat: THREE.Material } | null) | null;
  /** the main character (src/npc/hero.ts), skinned from `anim` as a person is, his colours from `map` */
  hero: ((u: LifeUniforms, anim: THREE.Texture, tex: HeroTextures) => THREE.Material) | null;
  /** the shadows of the game's own (src/game/shade.ts), laid on the ground as `on` says: a vehicle's shape, a person's at
   *  `level`, the main character's; the soft patch under a vehicle or someone (`day`: how dark), its quad; and how much
   *  of the night there is, which the shadows go by */
  shade: {
    vehicle: ((u: LifeUniforms, on: Laying) => THREE.Material) | null;
    person: ((u: LifeUniforms, anim: THREE.Texture, level: number, on: Laying) => THREE.Material) | null;
    hero: ((u: LifeUniforms, anim: THREE.Texture, tex: HeroTextures, on: Laying) => THREE.Material) | null;
    patch: (u: LifeUniforms, vehicle: boolean, day: number, on: Laying) => THREE.Material;
    quad: () => THREE.InstancedBufferGeometry;
    night: { value: number };
  } | null;
  snapshot: () => Float32Array | null;
}

/** `start`: the group's first texel, as a one-value attribute every instance reads. `span`: how many of the snapshot's
 *  groups it draws, from `batch` on (a cast shadow draws a variant's three levels with one shape) */
interface Group { mesh: THREE.Mesh; geom: THREE.InstancedBufferGeometry; start: THREE.InstancedBufferAttribute; batch: number; texels: number; off: boolean; span: number;
  /** Quality.lifeCull, in the vehicles' own header row (layout.ts C): where its start and whole count stand (-1: with its
   *  batch's), its counts (-1: it is always drawn whole), its whole count now, and whether it is a shadow, whose place hangs
   *  on the sun too, and one the sun casts (not a soft patch). `any`: it goes over several groups' records one after the
   *  other, and is drawn whole while any in so many counts from `by` on is needed, else not at all (0: so many from the front) */
  at: number; by: number; n: number; dark: boolean; cast: boolean; any: number;
  /** a designed inside's: the model slot it is of */ inside?: number }

/** a turn's half angle as its sine, for each of the bins' (a hair less: what is summed in floats) */
const HALF_TURN = TURNS.map((d) => Math.sin(((d - 0.01) * Math.PI) / 360));
/** what of a group is drawn: a bin's, or BINS all of them and what is behind walls, or the whole of it */
const WHOLE = BINS + 1;
/** no vehicle stands lower than this (m over the sea); and a bus's half length with its way in a step (m): StreetLife.nearVehicles */
const LOWEST = -10, CAR_LONG = 10;
/** the most a ray of the picture has gone out (rad) when its half angle's tangent has grown by 1 / k */
const opened = (k: number): number => (k < 1 ? Math.atan((1 - k) / (2 * Math.sqrt(k))) : 0);

/** the same vertex buffers under another instance count and start (a model's shadow is drawn over a different run) */
function alias(g: THREE.BufferGeometry): THREE.InstancedBufferGeometry {
  const a = new THREE.InstancedBufferGeometry();
  for (const k in g.attributes) if (k !== 'aStart') a.setAttribute(k, g.attributes[k]);
  a.setIndex(g.index);
  a.boundingSphere = g.boundingSphere;
  a.instanceCount = 0;
  return a;
}

/** a bird of a few triangles: body, head, two wings the shader folds or beats (tags 0 .. 3), facing +Z */
function birdGeometry(): THREE.InstancedBufferGeometry {
  const pos: number[] = [], col: number[] = [], tag: number[] = [];
  const tri = (a: number[], b: number[], c: number[], rgb: number[], t: number) => {
    for (const p of [a, b, c]) { pos.push(p[0], p[1], p[2]); col.push(rgb[0], rgb[1], rgb[2]); tag.push(t); }
  };
  const body = [0.5, 0.5, 0.5], dark = [0.32, 0.32, 0.32], legs = [0.5, 0.3, 0.2];
  // body: a six-sided spindle from the tail to the breast
  const ring = (z: number, r: number) => Array.from({ length: 6 }, (_, k) => [Math.cos(k * 1.0472) * r, 0.13 + Math.sin(k * 1.0472) * r * 0.9, z]);
  const tail = [0, 0.13, -0.2], a = ring(-0.1, 0.04), b = ring(0.02, 0.052), nose = [0, 0.14, 0.1];
  for (let k = 0; k < 6; k++) {
    const k2 = (k + 1) % 6;
    tri(tail, a[k2], a[k], dark, 0);
    tri(a[k], a[k2], b[k2], body, 0); tri(a[k], b[k2], b[k], body, 0);
    tri(b[k], b[k2], nose, body, 0);
  }
  tri([-0.012, 0.09, 0.02], [-0.012, 0, 0.03], [-0.004, 0.09, 0.03], legs, 0);
  tri([0.012, 0.09, 0.02], [0.004, 0.09, 0.03], [0.012, 0, 0.03], legs, 0);
  // head and bill
  const h = [[0, 0.19, 0.08], [0.024, 0.2, 0.11], [-0.024, 0.2, 0.11], [0, 0.225, 0.115], [0, 0.185, 0.13]], bill = [0, 0.2, 0.17];
  tri(h[0], h[1], h[3], body, 1); tri(h[0], h[3], h[2], body, 1); tri(h[1], h[4], h[3], body, 1); tri(h[2], h[3], h[4], body, 1);
  tri(h[0], h[4], h[1], body, 1); tri(h[0], h[2], h[4], body, 1);
  tri(h[4], bill, h[3], dark, 1); tri(h[4], h[3], bill, dark, 1);
  // wings: two triangles each, darker at the tip
  for (const [t, s] of [[2, 1], [3, -1]]) {
    const r = [s * 0.03, 0.15, 0.06], q = [s * 0.03, 0.15, -0.1], e = [s * 0.3, 0.15, -0.07], f = [s * 0.25, 0.15, 0.03];
    tri(r, f, q, body, t); tri(q, f, e, dark, t);
  }
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('aTag', new THREE.Float32BufferAttribute(tag, 1));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 2);
  g.instanceCount = 0;
  return g;
}

/** The inside of the one car that is looked out of, on a preset whose street has none (Low, Medium: Quality.carInside): its whole form in the finish the near cars have on High, over the
 *  middle level's body, and that body's far side in black, so its posts and its roof are there from within. Nothing of it is fetched, held or drawn before the player asks for the
 *  driver's eyes */
function seatKit(renderer: THREE.WebGLRenderer, q: Quality, V: VehicleModels, shared: Parameters<typeof vehicleMaterial>[1], half: Parameters<typeof vehicleMaterial>[2], wheels: VehicleModels['wheels'][number]): NonNullable<LifeKit['inside']> {
  const look: VehicleLook = { gloss: 1, retro: false, pane: false, glassR: { value: 0 }, data: V.cabin }, blank = new THREE.DataTexture(new Uint8Array(4), 1, 1); blank.needsUpdate = true;
  let one: { u: LifeUniforms; mat: THREE.Material; put(i: Insides): void } | null = null, turn = 0;
  const whole = (u: LifeUniforms) => { if (one?.u !== u) { const o = oneInside(q); one = { u, mat: vehicleMaterial(u, shared, half, false, false, blank, wheels, look, 0, null, false, false, cabinOf({ ...o.insides, screens: true })), put: o.put }; } return one; };
  const back = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.022, 0.022, 0.022), side: THREE.BackSide });
  back.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aPM;').replace('#include <project_vertex>', '#include <project_vertex>\nfloat p = mod(aPM.x, 32.0); if ((p > 2.5 && p < 3.5) || aPM.x > 127.5) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);');
  };
  back.customProgramCacheKey = () => 'life-veh-back';
  return {
    back, near: () => {}, whole: (u) => whole(u).mat, light: (u) => whole(u).mat, bay: (u) => whole(u).mat,
    full: async (u, m) => {
      const own = INSIDE[V.names[m] ?? ''], me = ++turn; if (!own) return null;
      const [f, s] = await Promise.all([V.full(m), loadInside(renderer, q, own, m, V.steering[m]?.[6] ?? 0.19)]); if (!f || !s) return null;
      for (const t of [s.insides.colour, s.insides.relief]) if (t) await sendInStrips(renderer, t as THREE.CompressedArrayTexture);
      if (me !== turn) { f.geom.dispose(); return null; }
      memory.add('insides', f.bytes);
      const w = whole(u); w.put(s.insides); return { design: own.design, geom: f.geom, body: null, mat: w.mat, opened: f.opened, bay: w.mat, free: () => { f.geom.dispose(); memory.remove('insides', f.bytes); } };
    },
  };
}

/** the leash: a strip 0 .. 1 along Y, 1.4 cm wide, in eight pieces so it can sag */
function leashGeometry(): THREE.InstancedBufferGeometry {
  const pos: number[] = [], idx: number[] = [];
  for (let k = 0; k <= 8; k++) pos.push(-0.007, k / 8, 0, 0.007, k / 8, 0);
  for (let k = 0; k < 8; k++) idx.push(k * 2, k * 2 + 1, k * 2 + 3, k * 2, k * 2 + 3, k * 2 + 2);
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 2);
  g.instanceCount = 0;
  return g;
}

function quadGeometry(): THREE.InstancedBufferGeometry {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1], 3));
  g.setIndex([0, 2, 1, 0, 3, 2]);
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 2);
  g.instanceCount = 0;
  return g;
}

export class StreetLife {
  readonly group = new THREE.Group();
  /** the simulation is running */
  ready = false;
  /** why it is not, when it should be ('' while it is, or is starting) */
  note = '';
  private worker: Worker | null = null;
  /** hawkers at red lights at most (Quality.hawkers) */
  private readonly hawkers: number;
  private readonly standPeople: number;
  /** how far each mesh of what a drinker holds goes (m) */
  private readonly heldTo: number[];
  /** Adam's outfits in the people's slots (Quality.humanPeople; null: the built and Sketchfab people) */
  outfits: OutfitWindow | null = null;
  /** for the game's own vehicles and people (null until started): LifeKit */
  kit: LifeKit | null = null;
  private readonly u: LifeUniforms = { uSun: { value: new THREE.Vector3(0, 1, 0) }, uLife: { value: null }, uAlpha: { value: 0 }, uLifeTime: { value: 0 } };
  private tex: THREE.DataTexture | null = null;
  private readonly groups: Group[] = [];
  /** Quality.lifeCull, once the vehicles are there: the snapshot in use, the bins drawn now, and whether it has just come;
   *  how many walls had gone when it was asked for, and when the one on its way was */
  private culls: boolean;
  private snapped: Float32Array | null = null;
  private bin = -1;
  private darkBin = -1;
  private sunny = true;
  private fresh = false;
  private wallsGone = 0;
  private wallsAsked = 0;
  /** measuring (debugCull): every group whole */
  private whole = false;
  private readonly view = new Float32Array(12);
  private drawnRest = 0;
  private vehShadow: Group | null = null;
  private vehCast: Group | null = null;
  private pedShadow: Group | null = null;
  /** the far tier of traffic: dots on the major roads beyond the simulated radius (flow.ts) */
  private flow: FlowLayer | null = null;
  private readonly horn = new Horn();
  // pacing: game time since the last step was asked for; the last two snapshots' arrival and simulation times
  private acc = 0;
  private pending = false;
  private arrived = 0;
  private interval = STEP * 1000;
  private simT = 0;
  private simSpan = STEP;
  /** the game seconds between the snapshot's two places of each vehicle (the fallen leaves' wakes: src/render/leaves.ts) */
  get stepSeconds(): number { return this.simSpan; }
  /** How many of a snapshot's vehicles, from the first of their run (layout.ts H.vehRun), hold every one within `reach` m of the camera's foot, for
   *  what only a car near by touches (the grass it presses, the leaves it stirs). Those drawn as far models come last, and are left out where the
   *  far models begin further off than any such place can be: a straight line down to the city's lowest ground, what the camera has gone since the
   *  list was made, and the car's own length and way in a step. With the camera high up, on Low and with the culling off: all of them */
  nearVehicles(f: Float32Array, reach: number): number {
    const r = f[H.cull], n = f[H.vehRun + 1];
    if (!(r > 0)) return n;
    const p = this.o.camera.position, o = this.group.position, dx = p.x - o.x - f[r + C.at], dy = p.y - f[r + C.at + 1], dz = p.z - o.z - f[r + C.at + 2];
    const down = p.y - LOWEST, far = Math.sqrt(reach * reach + down * down) + Math.sqrt(dx * dx + dy * dy + dz * dz) + CAR_LONG;
    return far < f[r + C.mid] ? n - f[H.batch + B.vehFar * 2 + 1] : n;
  }
  private spare: ArrayBuffer | null = null;
  private current: ArrayBuffer | null = null;
  private readonly cam = new Float32Array(11);
  /** how high the sea stands at the beaches (main.ts, src/sea/live.ts; NaN: no waves on the beaches) */
  sea = NaN;
  private readonly msg: SimStep = { type: 'step', dt: 0, sigT: 0, sea: NaN, railT: 0, cam: this.cam, view: null, rail: null, spare: null };
  private readonly xfer: ArrayBuffer[] = [];
  private readonly none: ArrayBuffer[] = [];
  private readonly fwd = new THREE.Vector3();
  private readonly right = new THREE.Vector3();
  /** `stepMs`: the worker's time a step (the simulation and the copy out); `snapMs`: the main thread's a snapshot
   *  (the texture hand-over and the header); `frameMs`: the main thread's a frame in update() (moving averages) */
  /** the near cars' designed insides: their sheets, and their groups (Quality.carInside) */
  private insides: InsidePool | null = null;
  private readonly lined: Group[] = [];
  private counts = { vehicles: 0, people: 0, birds: 0, drawn: 0, stepMs: 0, snapMs: 0, frameMs: 0, loadMs: 0, downloadMB: 0, horns: 0 };
  private readonly rows: number;
  private readonly dogCap: number;
  /** parked cars drawn at most (they are places, not road users: six for every ten that drive) */
  private readonly parkCap: number;
  /** `?lifehide=ped,dog`: groups left undrawn from the start (what a group costs, or which one is at fault) */
  private readonly hidden = new URLSearchParams(location.search).get('lifehide')?.split(',').filter(Boolean) ?? [];

  constructor(private readonly o: LifeOptions) {
    const q = o.q;
    this.dogCap = q.people > 0 ? (q.lifeDetail === 0 ? 8 : 24) : 0;
    this.parkCap = Math.round(q.traffic * 0.6);
    // (the drivers' records: copies of the near vehicles' within their range, Quality.lifeDriver)
    this.driverR = q.lifeDriver > 0 && q.lifeGlass > 0 && q.lifeGloss > 0 && q.lifeDetail >= 2 && q.people > 0 ? q.lifeDriver : 0;
    // (the hawkers at red lights and the loads on heads: Quality.hawkers, wasm/accra-sim hawk.rs, drawn by src/render/trade.ts)
    this.hawkers = q.people > 0 && q.trade > 0 ? q.hawkers : 0;
    // (the hairstyles' lists: the people within Quality.hairCards by the style they wear, src/hair/street.ts)
    // (the stands' sellers and customers, on top of the street's people: Quality.tradePeople)
    this.standPeople = q.people > 0 && q.trade > 0 ? q.tradePeople : 0;
    // (what those who drink at the bars hold: src/render/heldDrinks.ts)
    this.heldTo = this.standPeople > 0 ? heldReach(q.drinks, q.drinksReal, q.barLife) : [0, 0, 0];
    // (its counts are kept twelve bits each: a street several times as busy as any preset's goes without)
    this.culls = q.lifeCull > 0 && q.traffic + this.parkCap + RIDES_MAX <= MOST_OF;
    this.rows = snapshotRows(q.traffic + this.parkCap, q.people + this.standPeople, this.dogCap, q.birds, this.driverR > 0 ? DRV_CAP : 0, q.hairCards > 0 && q.people > 0, this.hawkers, q.beachRides > 0, this.heldTo[2] > 0,
      q.lifeHeadlights > 0 ? q.lifeHeadlightMax : 0, this.culls);
    this.group.name = 'life';
    this.group.matrixAutoUpdate = false;
  }

  /** Fetch the models and the lane graph, build the meshes, start the simulation. Call once the city is flyable. */
  /** the street's hairstyles as loaded (src/hair/street.ts), and where from: the editor bakes them again (reloadHair) */
  private hair: StreetHair | null = null;
  private hairRoot = '';

  /** The street's hair baked again by the editor (src/editor/ui/hairTab.tsx, tools/hair/bake.ts): its pack fetched anew
   *  and each style's cards and scalp map swapped in under the draws there are (the atlas and the material stay). Dev
   *  only; false when there is no hair to swap. */
  async reloadHair(): Promise<boolean> {
    const old = this.hair;
    if (!old) return false;
    const fresh = await loadStreetHair(this.hairRoot, this.o.q.hairFull > 0, `?v=${Date.now()}`);
    if (!fresh) return false;
    fresh.atlas.dispose();
    old.scalp.dispose();
    for (const g of this.groups) {
      const m = /^life_hairs_(l?)(\d+)$/.exec(g.mesh.name);
      const geom = m ? (m[1] ? fresh.light : fresh.geoms)[Number(m[2])] : null;
      if (!m || !geom) continue;
      const was = g.geom;
      geom.setAttribute('aStart', g.start);
      geom.instanceCount = was.instanceCount;
      was.deleteAttribute('aStart');
      g.mesh.geometry = geom;
      g.geom = geom;
      was.dispose();
    }
    this.hair = { ...fresh, atlas: old.atlas };
    return true;
  }

  async start(): Promise<void> {
    const { q, shared, renderer } = this.o;
    const t0 = performance.now();
    const root = `${this.o.dataRoot}npc/`;
    // (Adam's people in Quality.humanPeople slots, in place of the people built here, Quality.peopleBuilt, and Kobina's
    // Sketchfab ones, Quality.peopleOwn: a draw each per level in view)
    const humans = q.people > 0 ? Math.min(q.humanPeople, MAX_VARIANT) : 0;
    const variants = humans ? 0 : q.peopleBuilt, own = humans ? 0 : q.peopleOwn;
    let veh: VehicleModels | null = null, ppl: PeopleModels | null = null, hair: StreetHair | null = null;
    // (the street's hairstyles, his hair project's cards: Quality.hairCards; without the pack the people go without them)
    const hairing = q.hairCards > 0 && q.people > 0 && variants + own + humans > 0 ? loadStreetHair(root, q.hairFull > 0) : Promise.resolve(null);
    let filling: Promise<void> | null = null;
    /** Adam's LOD 0 is in, for the nearest few */
    let full = false;
    // (the beach quads' riders, two of Adam's people: src/npc/rider.ts)
    let riders: QuadRiders | null = null;
    let drivers: { m: THREE.BufferGeometry[]; f: THREE.BufferGeometry[]; rest: Record<string, number[]> } | null = null;
    try {
      // (the windows a draw of their own where the near level is drawn and has its finish: Quality.lifeGlass, lifeGloss)
      [veh, ppl] = await Promise.all([q.traffic > 0 ? loadVehicles(root, q.lifeDetail, q.lifeArt, q.lifeGlass > 0 && q.lifeGloss > 0 && q.lifeDetail >= 2, q.lifeCars, q.lifeCarOuter > 0, q.lifePolice, q.lifeMotos, !!(this.o.game || this.o.kitOnly), q.beachRides > 0, q.carInside[2] > 0, q.carWear > 1) : null, q.people > 0 && variants + own + humans > 0 ? loadPeople(root, variants, own, q.lifeDetail, q.lifeArt, q.lifeClose > 0, q.faceShapes, q.lifeFingers, q.barLife) : null]);
      if (ppl && humans) {
        // the slots, empty, and the window's first outfits coming into them (the simulation starts once they are in);
        // the clips, the dog and the anim texture are still the people pack's
        // (Adam's LOD 0 for the nearest few, its face presets and fabrics: Quality.humanClose, lifeFull, humanFaces,
        // humanCloth)
        const hs = await loadHumans(root, humans, q.lifeDetail, q.humanClose > 0 && q.lifeFull > 0, q.humanFaces > 0, q.humanCloth);
        ppl.look.dm = hs.dm;
        full = hs.close;
        for (const b of Object.values(hs.meta.bodies)) this.crowns[b.skel]?.set(b.joints[13] + 0.149, b.joints[14] - 0.03);
        ppl.lods = hs.lods;
        ppl.cuts = hs.lods.map((l) => l.map(() => null));
        ppl.bytes += hs.bytes;
        this.outfits = new OutfitWindow(hs, root, ppl.look.frames, q.lifeDetail >= 2);
        filling = this.outfits.fill(performance.now() / 1000);
        if (veh?.quad && !this.o.kitOnly) riders = await loadRiders(root, hs.meta, veh.quad, q.lifeDetail >= 2, ppl.look.frames);
        // the drivers: a grown man's and woman's everyday outfit, the most common of each, near and middle levels of
        // their own, posed on their bodies' joints (src/npc/driver.ts). (`load` says an outfit goes with a load on the head, as every grown one of Adam's does, not that
        // one is there: asked for without it nobody was left, and no car had a driver)
        if (veh?.driver && this.driverR > 0 && q.lifeDetail >= 2) {
          const pickOf = (female: boolean) => hs.meta.outfits.filter((o) => !o.police && !o.beach && hs.meta.bodies[o.body].age === 2 && hs.meta.bodies[o.body].female === female)
            .sort((a, b) => b.weight - a.weight || a.file.localeCompare(b.file))[0];
          const [om, of] = [pickOf(false), pickOf(true)];
          if (om && of) {
            const [fm, ff] = await Promise.all([fetchOutfit(root, om, true), fetchOutfit(root, of, true)]);
            const levels = (o: typeof om, f: typeof fm) => [humanGeometry(f.near!, o.lods[0]).geom, humanGeometry(f.rest, o.lods[1]).geom];
            drivers = { m: levels(om, fm), f: levels(of, ff), rest: { m: hs.meta.bodies[om.body].joints, f: hs.meta.bodies[of.body].joints } };
          }
        }
      }
      hair = await hairing;
      this.hair = hair; this.hairRoot = root;
    } catch (e) {
      this.note = `no street life: its models are missing (${e instanceof Error ? e.message : String(e)})`;
      return;
    }
    // ---- the snapshot texture
    const tex = new THREE.DataTexture(new Float32Array(TEX_W * this.rows * 4), TEX_W, this.rows, THREE.RGBAFormat, THREE.FloatType);
    tex.minFilter = tex.magFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    tex.needsUpdate = true;
    this.tex = tex;
    this.u.uLife.value = tex;
    let bytes = TEX_W * this.rows * 16;
    // (Quality.lifeCull: the vehicles' groups' counts, by the group; the drivers', the beach riders', the people's and their hair's too)
    this.culls &&= !!veh;
    const byOf = (batch: number): number => (!this.culls || batch < 0 ? -1 : batch < B.vehFar ? C.cell + batch * COUNTS
      : batch >= B.drvM && batch <= B.drvF1 ? C.drv + (batch - B.drvM) * COUNTS : batch >= B.rider && batch < B.rider + 6 ? C.rider + (batch - B.rider) * COUNTS
      : batch >= B.ped && batch < B.dog ? C.ped + (batch - B.ped) * COUNTS : batch >= B.hair && batch < B.hair + HAIR_GROUPS ? C.hair + (batch - B.hair) * COUNTS
      : batch >= B.hairLight && batch < B.hairLight + HAIR_GROUPS ? C.hair + (HAIR_GROUPS + batch - B.hairLight) * COUNTS : -1);
    const add = (name: string, geom: THREE.InstancedBufferGeometry, material: THREE.Material, batch: number, texels: number): Group => {
      const start = new THREE.InstancedBufferAttribute(new Float32Array(1), 1, false, 1e9);
      start.setUsage(THREE.DynamicDrawUsage);
      geom.setAttribute('aStart', start);
      const mesh = new THREE.Mesh(geom, material);
      mesh.name = `life_${name}`;
      mesh.frustumCulled = false;                // its instances are all round the camera; the simulation leaves out what cannot be seen
      mesh.matrixAutoUpdate = false;
      mesh.visible = false;
      mesh.layers.set(this.o.layer);
      this.group.add(mesh);
      const g = { mesh, geom, start, batch, texels, off: this.hidden.some((h) => name.startsWith(h)), span: 1, at: -1, by: byOf(batch), n: 0, dark: false, cast: false, any: 0 };
      this.groups.push(g);
      return g;
    };
    // (Quality.lifeCull: a draw of one of the vehicles' shadows' lists; the material of those they cast)
    const shadowsOf = (name: string, geom: THREE.InstancedBufferGeometry, material: THREE.Material, at: number): Group => {
      const g = add(name, geom, material, -1, 3);
      g.at = at; g.by = at + 2; g.dark = true; g.cast = at < C.patch;
      return g;
    };
    const castMat = this.culls && q.lifeShadows >= 1 ? vehicleMaterial(this.u, shared, veh!.half, true, true, null, null, null, 0, null, true, true) : null;
    let vehKit: LifeKit['vehicle'] = null, inKit: LifeKit['inside'] = null, pplKit: LifeKit['person'] = null, drvKit: LifeKit['driver'] = null, heroKit: LifeKit['hero'] = null;
    const z8 = new Float32Array(8);
    const shadeKit: NonNullable<LifeKit['shade']> = { vehicle: null, person: null, hero: null, quad: quadGeometry, night: shared.uNight,
      patch: (u, vehicle, day, on) => shadowMaterial(u, shared.uNight, vehicle ? 3 : TEXELS.ped, z8, z8, z8, day, on) };
    if (veh) {
      const half = veh.half, halfW = veh.halfW, height = veh.height;
      // (which role each model slot plays, for every vehicle program: the far level draws the role's built model)
      vehicleRole.value.set(veh.role); veh.names.forEach((n, m) => { if (official(n)) vehicleRole.value[m] += OFFICIAL; });
      // (the quad bike's far level is its own, not its role's)
      if (veh.quad) vehicleRole.value[veh.quad.m] = veh.quad.m;
      // one material for all the middle groups and one for the near ones, which sample the atlas (lamp lenses, grilles,
      // number plates): three then changes no material state between the draws of a level
      // (wheels turn and steer on the near and the middle levels: Quality.lifeWheels)
      const nearWheels = q.lifeWheels && veh.near.some((g) => g) ? veh.wheels[0] : null;
      const midWheels = q.lifeWheels ? veh.wheels[1] : null;
      // (the finish of the near and middle levels, Quality.lifeGloss: src/npc/vehicleLook.ts)
      const cabin = veh.cabin;
      this.glassR.value = q.lifeGlass;
      const look = (pane: boolean): VehicleLook | null => q.lifeGloss > 0 ? { gloss: q.lifeGloss, retro: q.retro > 0, wear: q.carWear, pane, glassR: this.glassR, data: cabin } : q.carWear > 0 && !pane ? { gloss: 0, wear: q.carWear, pane, glassR: this.glassR, data: cabin } : null;   // (Medium: the dust in the corners, no finish)
      // (the converted cars' doors, lids and bumpers as a vehicle has them, on the near level: Quality.lifePanels)
      const panels = q.lifePanels > 0 && veh.near.some((g) => g) ? { table: veh.panels, check: q.lifePanels >= 2, inside: q.lifePanels >= 2 } : null;
      const gamePanels = panels ? { ...panels, inside: true } : null;
      const body = vehicleMaterial(this.u, shared, half, false, false, null, midWheels, look(false), q.lifeLamps);
      const bodyNear = veh.atlas || nearWheels || look(false) || q.lifeLamps || panels
        ? vehicleMaterial(this.u, shared, half, false, false, veh.atlas, nearWheels, look(false), q.lifeLamps, panels, q.lifeTread) : body;
      // (the game's own few turn and steer on every preset: on Low the quad's bars stood still under its rider's turning hands, 25 Dec 2026. The
      //  program is the one Low's quads on the beach have)
      const gameWheels = nearWheels ?? veh.wheels[veh.near.some((g) => g) ? 0 : 1];
      vehKit = (u, pane) => pane ? vehicleMaterial(u, shared, half, false, false, null, null, look(true), 0, gamePanels)
        : vehicleMaterial(u, shared, half, false, false, veh.atlas, gameWheels, look(false), q.lifeLamps, gamePanels, q.lifeTread, false, this.insides && skinOf(this.insides.insides));
      shadeKit.vehicle = (u, on) => vehicleMaterial(u, shared, half, false, on);
      for (let m = 0; m < N_MODEL; m++) {
        for (const [level, geom] of [[0, veh.near[m]], [1, veh.mid[m]]] as const) {
          // (the quad on Low: its bars and wheels turn there too, its rider's arms do)
          const mat = level ? (veh.quad?.m === m && !midWheels ? vehicleMaterial(this.u, shared, half, false, false, null, veh.wheels[1], look(false), q.lifeLamps) : body) : bodyNear;
          if (geom) add(`veh${level}_${m}`, geom as THREE.InstancedBufferGeometry, mat, (level ? B.vehMid : B.vehNear) + m, 3);
        }
      }
      // the beaches' quads' far level, and their shadows (the shared far geometry has none of theirs)
      if (veh.quad) {
        const { m, far } = veh.quad;
        add(`vehf_${m}`, far, body, B.vehOut + m, 3);
        if (castMat) shadowsOf('vehcast_quad', alias(far), castMat, C.cast + LIST * N_ROLE).mesh.renderOrder = 19;
        else if (q.lifeShadows >= 1) {
          const cast = vehicleMaterial(this.u, shared, half, true, true);
          for (const b of [B.vehNear, B.vehOut, B.vehMid]) add(`vehfcast_${b + m}`, alias(far), cast, b + m, 3).mesh.renderOrder = 19;
        }
      }
      // the converted cars' outer level beyond Quality.lifeCarOuter, with the near level's program; a built model there
      // draws its near level (only where the simulation was given the range: none of these groups otherwise)
      const outer = q.lifeCarOuter > 0 && veh.outer.some((g) => g);
      if (outer) for (let m = 0; m < N_MODEL; m++) {
        const geom = veh.outer[m] ?? veh.near[m];
        if (geom && m !== veh.quad?.m) add(`veh0_o${m}`, geom as THREE.InstancedBufferGeometry, bodyNear, B.vehOut + m, 3);
      }
      // the near cars' designed insides, a draw a model beside its body's, by a program of their own (Quality.carInside: src/npc/cabin.ts, cabinShader.ts)
      if (veh.inside.some((g) => g)) {
        const pool = this.insides = new InsidePool(renderer, q, veh.names.map((name, m) => (name && veh!.inside[m] ? { name, radius: veh!.steering[m]?.[6] ?? 0.19 } : null)), (n) => memory.add('insides', n));
        const cabMat = (u: LifeUniforms, i: Insides) => vehicleMaterial(u, shared, half, false, false, veh!.atlas, nearWheels, look(false), 0, panels, false, false, cabinOf(i)), cab = cabMat(this.u, pool.insides), V = veh;
        let one: { u: LifeUniforms; mat: THREE.Material; bay: THREE.Material; put(i: Insides): void } | null = null, turn = 0;
        const bayMat = (u: LifeUniforms, i: Insides) => vehicleMaterial(u, shared, half, false, false, veh!.atlas, nearWheels, look(false), 0, panels, false, false, bayOf(i));
        const whole = (u: LifeUniforms) => { if (one?.u !== u) { const o = oneInside(q); one = { u, mat: cabMat(u, { ...o.insides, screens: true }), bay: bayMat(u, o.insides), put: o.put }; } return one; };
        inKit = {
          back: null,
          whole: (u) => (q.carInside[3] ? whole(u).mat : null),
          near: (m) => pool.near(m), light: (u) => cabMat(u, pool.insides), bay: (u) => bayMat(u, pool.insides),
          full: async (u, m) => {
            const own = INSIDE[V.names[m] ?? ''], me = ++turn; if (!own || !q.carInside[3]) return null;
            const [f, s] = await Promise.all([V.full(m), loadInside(renderer, q, own, m, V.steering[m]?.[6] ?? 0.19)]); if (!f || !s) return null;
            // (its sheets to the card in strips, before the car that shows them)
            for (const t of [s.insides.colour, s.insides.relief]) if (t) await sendInStrips(renderer, t as THREE.CompressedArrayTexture);
            // (another car's turn by now: the one material is that one's)
            if (me !== turn) { f.geom.dispose(); return null; }
            memory.add('insides', f.bytes);
            const w = whole(u); w.put(s.insides); return { design: own.design, geom: f.geom, body: f.body, mat: w.mat, opened: f.opened, bay: w.bay, free: () => { f.geom.dispose(); memory.remove('insides', f.bytes); } };
          },
        };
        veh.inside.forEach((g, m) => { if (g) { const d = add(`vehin_${m}`, g, cab, B.vehNear + m, 3); d.inside = m; this.lined.push(d); } });
      }
      // (no insides on the street here: the whole one alone, for the car whose driver's eyes we look from; Quality.carInside's fourth on Low and Medium)
      else if (q.carInside[3] && this.o.game) inKit = seatKit(renderer, q, veh, shared, half, gameWheels);
      // the near windows, blended over the cabin behind them: a draw per model that has any, after the opaque scene
      // (their reflections are the city's probe, read through its own uniforms: src/render/surfaces.ts CITY_PROBE)
      if (veh.glass.some((g) => g)) {
        const pane = vehicleMaterial(this.u, shared, half, false, false, null, null, look(true), 0, panels);
        veh.glass.forEach((g, m) => { if (g) add(`vehglass_${m}`, g, pane, B.vehNear + m, 3).mesh.renderOrder = 21; });
        if (outer) veh.glass.forEach((g, m) => { const o = veh.outer[m] ? veh.outerGlass[m] : g; if (o) add(`vehglass_o${m}`, o, pane, B.vehOut + m, 3).mesh.renderOrder = 21; });
      }
      if (look(false) && new URLSearchParams(location.search).has('vehab')) {
        // the measuring switch (?vehab=1, tools/npc/vehprof.mjs): the plain programs, the closed glass and no cabin, swapped
        // in and out on one page so the finish's cost is read against the same scene
        const plainMid = vehicleMaterial(this.u, shared, half, false, false, null, midWheels, null, q.lifeLamps);
        const plainNear = veh.atlas || nearWheels ? vehicleMaterial(this.u, shared, half, false, false, veh.atlas, nearWheels, null, q.lifeLamps) : plainMid;
        const near = this.groups.filter((g) => g.mesh.name.startsWith('life_veh0_')), mid = this.groups.filter((g) => g.mesh.name.startsWith('life_veh1_'));
        const lookIdx = near.map((g) => g.geom.index), plainIdx = near.map((g) => g.geom.userData.plain as THREE.BufferAttribute | undefined);
        this.ab = (on: boolean) => {
          near.forEach((g, i) => { g.mesh.material = on ? bodyNear : plainNear; const ix = on ? lookIdx[i] : plainIdx[i]; if (ix) g.geom.setIndex(ix); });
          for (const g of mid) g.mesh.material = on ? body : plainMid;
          this.hide('vehglass', !on);
          this.hide('driver', !on || !this.drivers);
        };
      }
      if (panels && new URLSearchParams(location.search).has('panelab')) {
        const all = { ...panels, check: true, inside: true };
        const bodies = [vehicleMaterial(this.u, shared, half, false, false, veh.atlas, nearWheels, look(false), q.lifeLamps, null, q.lifeTread), bodyNear,
          vehicleMaterial(this.u, shared, half, false, false, veh.atlas, nearWheels, look(false), q.lifeLamps, all, q.lifeTread),
          vehicleMaterial(this.u, shared, half, false, false, veh.atlas, nearWheels, look(false), q.lifeLamps, panels, false)];
        const near = this.groups.filter((g) => g.mesh.name.startsWith('life_veh0_')), glass = this.groups.filter((g) => g.mesh.name.startsWith('life_vehglass_'));
        const panes = [vehicleMaterial(this.u, shared, half, false, false, null, null, look(true)), glass[0]?.mesh.material,
          vehicleMaterial(this.u, shared, half, false, false, null, null, look(true), 0, all)];
        this.panelAb = (mode: number) => {
          for (const g of near) g.mesh.material = bodies[mode];
          if (panes[1]) for (const g of glass) g.mesh.material = (panes[mode] ?? panes[1]) as THREE.Material;
        };
      }
      const farMat = vehicleMaterial(this.u, shared, half, true), dayPatch = q.lifeShadows >= 1 ? 0.2 : 0.5;
      if (this.culls) {
        // (Quality.lifeCull: a role at a time, its own model's triangles alone and not all eight models' for each vehicle;
        // the shadows, cast and soft, from their own lists)
        for (let r = 0; r < N_ROLE; r++) {
          const first = veh.farOf[r * 2], count = veh.farOf[r * 2 + 1];
          if (!count) continue;
          const part = (): THREE.InstancedBufferGeometry => {
            const geom = alias(veh!.far);
            geom.setDrawRange(first, count);
            return geom;
          };
          const g = add(`vehfar_${r}`, part(), farMat, -1, 3);
          g.at = C.far + 2 * r; g.by = C.cell + (3 * N_MODEL + r) * COUNTS;
          if (castMat) shadowsOf(`vehcast_${r}`, part(), castMat, C.cast + LIST * r).mesh.renderOrder = 19;
        }
        shadowsOf('vehshadow', quadGeometry(), shadowMaterial(this.u, shared.uNight, 3, half, halfW, height, dayPatch, undefined, true), C.patch).mesh.renderOrder = 20;
      } else {
        add('vehfar', veh.far as THREE.InstancedBufferGeometry, farMat, B.vehFar, 3);
        // the shadow every vehicle casts: its far model flattened along the sun's rays, one draw for all of them
        if (q.lifeShadows >= 1) {
          this.vehCast = add('vehcast', alias(veh.far), vehicleMaterial(this.u, shared, half, true, true), -1, 3);
          this.vehCast.mesh.renderOrder = 19;
        }
        this.vehShadow = add('vehshadow', quadGeometry(), shadowMaterial(this.u, shared.uNight, 3, half, halfW, height, dayPatch), -1, 3);
        this.vehShadow.mesh.renderOrder = 20;
      }
      bytes += veh.bytes;
      this.counts.downloadMB += veh.download / 1048576;
    }
    if (ppl) {
      // a material per level (the levels skin with four, two and one bone), shared by the variants
      const mats = [0, 1, 2, 3].map((level) => peopleMaterial(this.u, shared, ppl.anim, level, false, ppl.look));
      if (this.hawkers > 0) this.carry = { u: this.u, anim: ppl.anim, frames: ppl.look.frames, animW: ppl.look.animW ?? 0, group: this.group, crowns: this.crowns };
      const held = ppl.look.holds;
      if (held && this.heldTo[2] > 0) this.drink = { u: this.u, anim: ppl.anim, frames: ppl.look.frames, animW: ppl.look.animW ?? 0, legsAt: ppl.look.legsAt ?? 0, group: this.group, holds: held.tex, grips: held.grips };
      pplKit = (u, anim, level, cut) => peopleMaterial(u, shared, anim, level, false, ppl.look, cut);
      shadeKit.person = (u, anim, level, on) => peopleMaterial(u, shared, anim, level, on, ppl.look);
      shadeKit.hero = (u, anim, tex, on) => heroMaterial(u, shared, anim, tex, ppl.look.frames, undefined, 0, 0, 0, 0, on, q.heroHands);
      // (his own sum of the shop lights only where the pass that draws them is: the lighting chain's)
      const pools = this.o.scene.userData.nightLights ? q.heroPools : 0;
      heroKit = (u, anim, tex) => heroMaterial(u, shared, anim, tex, ppl.look.frames, undefined, 0, q.heroSweat, pools, tex.loose ? q.heroCloth : 0, null, q.heroHands);
      ppl.lods.forEach((levels, v) => levels.forEach((geom, level) => {
        if (geom) add(`ped${level}_${v}`, geom as THREE.InstancedBufferGeometry, mats[level], B.ped + v * PED_LEVELS + level, TEXELS.ped);
      }));
      // the Sketchfab people's hairstyles, beards, brows and lashes: a draw a variant a level, of the same people, which
      // cuts away what of them is not hair (assets.ts cutGeometry)
      const cutMats = [0, 1, 2].map((level) => peopleMaterial(this.u, shared, ppl.anim, level, false, ppl.look, true));
      ppl.cuts.forEach((levels, v) => levels.forEach((geom, level) => {
        if (geom) add(`pedcut${level}_${v}`, geom, cutMats[level === 3 ? 0 : level], B.ped + v * PED_LEVELS + level, TEXELS.ped);
      }));
      // the hairstyles' cards (src/hair/street.ts): a draw a style, over the people who wear it within Quality.hairCards
      if (hair) {
        const hm = hairMaterial(this.u, shared, ppl.anim, ppl.look, hair, q.hairCards);
        hair.geoms.forEach((geom, k) => { if (geom && k < HAIR_GROUPS) add(`hairs_${k}`, geom, hm, B.hair + k, 1); });
        hair.light.forEach((geom, k) => { if (geom && k < HAIR_GROUPS) add(`hairs_l${k}`, geom, hm, B.hairLight + k, 1); });
        bytes += hair.bytes;
        this.counts.downloadMB += hair.download / 1048576;
      }
      // the dog's two levels; on presets with no near level both groups draw the lower one
      const dogMat = dogMaterial(this.u, shared, ppl.dogParts, ppl.dogPivots);
      for (const level of [0, 1]) {
        const geom = (level === 1 ? ppl.dog[1] : q.lifeDetail >= 2 ? ppl.dog[0] : ppl.dog[1].clone()) as THREE.InstancedBufferGeometry;
        add(`dog${level}`, geom, dogMat, B.dog + level, TEXELS.ped);
      }
      add('leash', leashGeometry(), leashMaterial(this.u, shared), B.leash, 4);
      // people's and dogs' cast shadows: a draw per variant over its three levels, with the far model and one bone
      if (q.lifeShadows >= 2) {
        const cm = peopleMaterial(this.u, shared, ppl.anim, 2, true, ppl.look);
        ppl.lods.forEach((levels, v) => {
          const g = add(`pedcast_${v}`, alias(levels[2]!), cm, B.ped + v * PED_LEVELS, TEXELS.ped);
          g.span = PED_LEVELS;
          g.mesh.renderOrder = 19;
          if (g.by >= 0) { g.by = C.shade + v * COUNTS; g.any = 1; g.dark = g.cast = true; }
        });
        const dg = add('dogcast', alias(ppl.dog[1]), dogMaterial(this.u, shared, ppl.dogParts, ppl.dogPivots, true), B.dog, TEXELS.ped);
        dg.span = 2;
        dg.mesh.renderOrder = 19;
      }
      if (riders && veh) {
        for (const r of riderGroups(riders, veh, (level, cast) => peopleMaterial(this.u, shared, ppl.anim, level, cast, ppl.look), q.lifeShadows >= 2, alias,
          hair && q.hairCards > 0 ? { pack: hair, mat: () => hairMaterial(this.u, shared, ppl.anim, ppl.look, hair!, q.hairCards) } : null)) {
          const g = add(r.name, r.geom, r.mat, r.batch, 3);
          g.span = r.span;
          if (r.span === 1) continue;
          g.mesh.renderOrder = 19;
          // (their hair over two levels, their shadows over three: while any of those is needed, or any quad's shadow)
          g.any = r.span;
          if (r.cast && g.by >= 0) { g.by = C.cast + LIST * N_ROLE + 2; g.any = 1; g.dark = g.cast = true; }
        }
        bytes += riders.bytes;
        this.counts.downloadMB += riders.download / 1048576;
      }
      this.pedShadow = add('pedshadow', quadGeometry(), shadowMaterial(this.u, shared.uNight, TEXELS.ped, z8, z8, z8, q.lifeShadows >= 2 ? 0.2 : 0.5), -1, TEXELS.ped);
      this.pedShadow.mesh.renderOrder = 20;
      bytes += ppl.bytes;
      // the drivers of the near vehicles (src/npc/driver.ts; Quality.lifeDriver): two of the people's near levels, seated;
      // a draw for each one's body and one for its hair, over the simulation's run of the vehicles that have them
      const who = [ppl.names.indexOf(DRIVERS.m), ppl.names.indexOf(DRIVERS.f)];
      // (Adam's drivers: their own outfits' levels, posed on their own bodies' joints and with no finger bones)
      const driverOf = (sex: number, level: number): THREE.BufferGeometry | null => (drivers ? (sex ? drivers.f : drivers.m)[level] : ppl.lods[who[sex]]?.[level] ?? null);
      const cutOf = (sex: number, level: number) => (drivers ? null : ppl.cuts[who[sex]]?.[level] ?? null);
      const dd = veh?.driver && this.driverR > 0 && (drivers || !humans)
        ? driverData(drivers ? { ...veh.driver, rest: drivers.rest } : veh.driver, veh.cabin.seat, veh.steering, q.lifeDriverSteer, drivers ? { m: null, f: null } : ppl?.fingerRest) : null;
      if (veh && dd && [0, 1].every((sex) => driverOf(sex, 0) && driverOf(sex, 1))) {
        // (two levels: the people's near one within their near range, the middle one beyond, as the street's people have)
        for (const level of [0, 1]) {
          [0, 1].forEach((sex) => {
            const geo = driverGeometry(driverOf(sex, level)!, cutOf(sex, level));
            const batch = level ? (sex ? B.drvF1 : B.drvM1) : sex ? B.drvF : B.drvM;
            add(`driver${level}${sex}`, geo.body, driverMaterial(peopleMaterial(this.u, shared, ppl.anim, level, false, ppl.look), dd, sex, veh.cabin), batch, 3);
            if (geo.cut) add(`drivercut${level}${sex}`, geo.cut, driverMaterial(peopleMaterial(this.u, shared, ppl.anim, level, false, ppl.look, true), dd, sex, veh.cabin), batch, 3);
            bytes += geo.bytes;
          });
        }
        this.setDrivers(this.drivers);
        // (and for the game's own vehicles: src/game/draw.ts)
        drvKit = (u, sex, cut) => {
          const geo = driverGeometry(driverOf(sex, 0)!, cutOf(sex, 0));
          const g = cut ? geo.cut : geo.body;
          return g ? { geom: g, mat: driverMaterial(peopleMaterial(u, shared, ppl.anim, 0, false, ppl.look, cut), dd, sex, veh.cabin) } : null;
        };
        // (each car's driver as the editor's vehicles' viewer posed it: src/npc/carEdits.ts)
        carDriversTo((id, a) => { const m = veh.names.indexOf(id); if (m >= 0) poseDriver(dd, m, a); });
      } else this.driverR = 0;
      this.counts.downloadMB += ppl.download / 1048576;
    }
    if (q.birds > 0) add('birds', birdGeometry(), birdMaterial(this.u, shared), B.bird, 3);
    // the far traffic: one mesh, placed from its own origin (the group's moves with every snapshot)
    if (flowCap(q) > 0 && !this.hidden.includes('flow')) {
      this.flow = new FlowLayer({ q, shared, scene: this.o.scene, layer: this.o.layer, time: this.u.uLifeTime, sun: this.o.sun() });
      this.group.add(this.flow.mesh);
      bytes += this.flow.bytes;
    }
    memory.add('life', bytes);
    this.gpuBytes = bytes;
    const compile = async (o: THREE.Object3D): Promise<void> => {
      const had = renderer.getRenderTarget(); renderer.setRenderTarget(this.o.sceneTarget());
      const done = renderer.compileAsync(o, this.o.camera, this.o.scene).catch(() => {}); renderer.setRenderTarget(had); await done;
    };
    this.kit = { veh, ppl, u: this.u, compile, vehicle: vehKit, inside: inKit, person: pplKit, driver: drvKit, hero: heroKit, shade: veh || ppl ? shadeKit : null, snapshot: () => (this.current ? new Float32Array(this.current) : null) };
    this.o.scene.add(this.group);
    // every program now, not on the frame the first car comes into view
    for (const g of this.groups) g.mesh.visible = true;
    // (for the buffer the scene is drawn into: with the post chain that is another program variant than the screen's,
    // and each material would otherwise compile a second time on the frame its first instance appears)
    await compile(this.group);
    // (left drawn, with no instance, until the first snapshot says what each group holds: three's first use of a
    // program, which waits on the GPU process, happens then, while the simulation loads, and not on the frame a group's
    // first vehicle or driver comes near: docs/worklog/hitch-session.md)
    for (const g of this.groups) g.mesh.visible = !g.off;
    // (the vehicles' and the drivers' with one instance whose vertices are all sent off screen: the GPU's own first use
    // of each program, its pipeline, then too: vehicleLook.ts lifeWarm)
    lifeWarm.value = 1;
    for (const g of this.groups) if (/^life_(veh[01f]|vehin|vehglass|vehcast|driver|rider)/.test(g.mesh.name)) g.geom.instanceCount = 1;
    // (the headlights': the head lamps' light and beams at night, in the lighting's night light pass where there is one,
    // its program used once now: src/npc/headlights.ts, Quality.lifeHeadlights)
    if (veh) {
      this.headlights = await Headlights.create(veh, q, this.o.scene.userData.nightLights as HeadlightSink | undefined, this.o.scene.userData.localLights as LampLights | undefined);
      await this.headlights?.warm(renderer, this.o.sceneTarget());
    }

    if (this.o.kitOnly) {
      // (no street, so no first snapshot to end the warm-up with: the game's own vehicles and drivers drawn at once,
      // the street's groups not at all)
      lifeWarm.value = 0;
      this.o.scene.remove(this.group);
      // (the people's outfits in, so the game's are drawn from the start)
      await filling;
      return;
    }
    // ---- the simulation
    const worker = new Worker(new URL('../workers/sim.worker.ts', import.meta.url), { type: 'module', name: 'sim' });
    this.worker = worker;
    worker.onmessage = (e: MessageEvent) => {
      const m = e.data as SimResponse;
      if (m.type === 'snap') this.onSnap(m.buf, m.ms);
      else if (m.type === 'doors') this.riding?.doors(m.d);
      else if (m.type === 'flow') {
        // a new layout of the far traffic (every several seconds); the buffer it replaces goes back for the next
        const back = this.flow?.take(m);
        if (back) worker.postMessage({ type: 'flowSpare', buf: back } satisfies SimRequest, [back]);
      } else if (m.type === 'sigProbe' || m.type === 'raiseAt') simSignals.answer(m.id, m.out);
      else if (m.type === 'pathsNear') simPaths.answer(m.id, m.out, m.lines, m.ms, m.parts);
      else if (m.type === 'pathsLines') simPaths.answer(m.id, null, m.lines, m.ms);
      else if (m.type === 'pathsEdit') simPaths.answerEdit(m.id, m.out, m.ms, m.rustMs);
      else if (m.type === 'railProbe') { /* (read by the checks that ask for it, on the worker themselves) */ }
      else if (m.type === 'ready') {
        this.ready = true;
        simSignals.attach(worker);
        simPaths.attach(worker, true);
        this.counts.loadMs = Math.round(performance.now() - t0);
        this.counts.downloadMB += m.bytes / 1048576;
      } else {
        this.note = `no street life: ${m.message}`;
        console.error('sim worker', m.message);
      }
    };
    worker.onerror = (e) => { this.note = `no street life: ${e.message}`; };
    const cfg = new Float32Array([q.traffic, q.trafficRadius, q.people + this.standPeople, q.peopleRadius, q.birds, q.lifeDetail, TEX_W, this.rows, ppl?.lods.length ?? variants, this.dogCap,
      q.roadMaxAgl, q.peopleRadius * 1.3, this.parkCap, this.flow ? q.flowRadius : 0, this.flow ? this.flow.cap : 0, q.lifeClose, this.driverR,
      veh?.outer.some((g) => g) ? q.lifeCarOuter : 0, this.groups.some((g) => g.mesh.name.startsWith('life_hairs_')) ? q.hairCards : 0,
      // (with no near level of the stands, theirs is where a load's bottles are drawn one by one: src/render/tradeLoads.ts)
      this.hawkers, q.tradeNear || q.drinks, Math.min(q.trade, q.peopleRadius), this.standPeople, Math.min(q.tradeClose, q.tradeNear),
      full ? q.lifeFull : 0, q.lifeNear, hair?.geoms.some((g) => g) ? q.hairFull : 0, ...(ppl?.look.holds ? this.heldTo : [0, 0, 0])]);
    const init: SimInit = { type: 'init', dataRoot: this.o.dataRoot, terrain: this.o.terrain, cfg,
      models: veh?.sizes ?? new Float32Array(0), clips: ppl?.clips ?? new Float32Array(N_CLIP * 3), ...(ppl ? { motions: { table: ppl.motions.table, seats: ppl.motions.seats, looks: ppl.motions.looks, frames: ppl.motions.frames } } : {}), variants: ppl?.variants ?? new Float32Array(MAX_VARIANT * VTAB),
      seed: (Math.random() * 0xffffffff) >>> 0, ...(this.o.bridges?.length ? { bridges: this.o.bridges } : {}),
      // (the level crossings' tables: the wheels and feet ride them, src/rail/crossings.ts)
      ...(this.o.q.railCrossings > 0 ? { crossings: true, rail: this.o.rail ?? null } : {}),
      // (the beaches' quads: beach-rides.json; none ridden without their riders)
      ...(veh?.quad ? { rides: { model: veh.quad.m, most: riders ? q.beachRides : 0 } } : {}),
      // (whose lamps light the street at night, and which vehicles the camera can see: chosen there)
      ...(this.headlights ? { lamps: this.headlights.asks } : {}), ...(this.culls ? { cull: { heights: veh!.height, casts: q.lifeShadows >= 1 } } : {}) };
    // (Adam's window's first outfits in before the simulation starts, and its table from now on: src/npc/outfits.ts)
    if (filling && this.outfits) {
      await filling;
      this.outfits.attach((ver, t) => worker.postMessage({ type: 'slots', ver, t } satisfies SimRequest, [t.buffer]));
    }
    // (the street paths as edited in the editor, laid over the city's before the street fills: src/traffic/simPaths.ts)
    const paths = simPaths.initial();
    if (paths) init.paths = paths;
    if (this.ownMsg) worker.postMessage(this.ownMsg satisfies SimRequest);
    worker.postMessage(init);
    this.touchers?.((m, t) => worker.postMessage(m satisfies SimRequest, t));
    // (the road chunks' ground laid flat so far; the rest as it comes: bed())
    this.o.bed?.forEach((ci, cj, tile) => worker.postMessage({ type: 'bed', ci, cj, tile } satisfies SimRequest, [tile.buffer]));
    // (the solid walls so far, and the rest as they come and go: what stands behind them is left out)
    if (this.culls && q.lifeCull > 1) {
      solidWalls.follow((key, w) => worker.postMessage({ type: 'walls', key, w } satisfies SimRequest, w ? [('rings' in w ? w.rings : w.uprights).buffer] : []));
    }
    if (this.soundMsg) worker.postMessage(this.soundMsg satisfies SimRequest);
    // (how common each hairstyle is, as the editor's hair library has it: now and whenever it changes)
    hairWeightsTo((w) => worker.postMessage({ type: 'hairWeights', w } satisfies SimRequest));
    // (how common each car is, as the editor's vehicles' viewer has it: src/npc/carEdits.ts)
    if (veh) {
      carWeightsTo((w) => worker.postMessage({ type: 'modelWeights', w } satisfies SimRequest), (w) => worker.postMessage({ type: 'modelTaxi', w } satisfies SimRequest),
        veh.names, Float32Array.from({ length: N_MODEL }, (_, m) => veh.sizes[m * MODEL_STRIDE + 4]), veh.role, new URLSearchParams(location.search).has('car'));
    }
    // (and the clothing library's colours and outfits)
    clothingTo({
      palette: (k, colours) => worker.postMessage({ type: 'palette', k, colours } satisfies SimRequest),
      wardrobe: (w, men, beach) => worker.postMessage({ type: 'wardrobe', w, men, beach } satisfies SimRequest),
    });
  }

  /** what the goods on people's heads are drawn with (src/render/tradeLoads.ts): the people's records, their clips, and
   *  the group they stand in; null while there are none */
  get carriers(): { u: LifeUniforms; anim: THREE.Texture; frames: number; animW: number; group: THREE.Group; crowns: THREE.Vector2[] } | null { return this.carry; }
  private carry: { u: LifeUniforms; anim: THREE.Texture; frames: number; animW: number; group: THREE.Group; crowns: THREE.Vector2[] } | null = null;
  /** and what a glass in a hand needs (src/render/heldDrinks.ts); null: nobody drinks, or no drink is drawn */
  get drinkers(): { u: LifeUniforms; anim: THREE.Texture; frames: number; animW: number; legsAt: number; group: THREE.Group; holds: THREE.Texture; grips: readonly [number, number][] } | null { return this.drink; }
  private drink: { u: LifeUniforms; anim: THREE.Texture; frames: number; animW: number; legsAt: number; group: THREE.Group; holds: THREE.Texture; grips: readonly [number, number][] } | null = null;
  private readonly watchers: ((f: Float32Array) => void)[] = [];
  /** told each snapshot, after its buffer is on its way to the GPU */
  watch(f: (snapshot: Float32Array) => void): void { this.watchers.push(f); }
  /** the crown of each skeleton's body in its rest pose, height and how far forward (m), for what it carries
   *  (src/render/tradeLoads.ts): the rig's, and Adam's bodies' by their heads' joints (measured on the pack's ten: 0.142 to
   *  0.158 m over the joint, 0.03 behind it) */
  private readonly crowns = Array.from({ length: 16 }, () => new THREE.Vector2(1.7, 0));
  /** given each snapshot as it comes (its header: layout.ts H) */
  onSnapshot: ((f: Float32Array) => void) | null = null;

  private onSnap(buf: ArrayBuffer, ms: number): void {
    const t0 = performance.now();
    lifeWarm.value = 0;
    const f = new Float32Array(buf);
    const tex = this.tex!;
    // the snapshot before this one goes back to the worker with the next step
    this.spare = this.current;
    this.current = buf;
    (tex.image as { data: Float32Array }).data = f;
    tex.needsUpdate = true;
    const now = performance.now();
    this.interval = Math.min(150, Math.max(30, this.interval * 0.8 + (now - this.arrived) * 0.2));
    this.arrived = now;
    this.simSpan = Math.min(0.2, Math.max(STEP, f[H.time] - this.simT));
    this.simT = f[H.time];
    this.pending = false;
    this.outfits?.snapshot(f, now / 1000);
    this.group.position.set(f[H.ox], 0, -f[H.oy]);
    this.group.updateMatrix();
    let drawn = 0;
    const row = f[H.cull];
    this.snapped = f;
    this.fresh = true;
    this.wallsGone = this.wallsAsked;
    for (const g of this.groups) {
      if (g.batch < 0 && g.at < 0) continue;
      const h = g.at < 0 ? H.batch + g.batch * 2 : row + g.at, start = f[h];
      let count = f[h + 1];
      for (let k = 1; k < g.span; k++) count += f[H.batch + (g.batch + k) * 2 + 1];
      if (count > 0 && g.start.array[0] !== start) { g.start.array[0] = start; g.start.needsUpdate = true; }
      g.n = count;
      if (row > 0 && g.by >= 0) continue;                    // (how many of them each frame draws: cut)
      g.geom.instanceCount = count;
      g.mesh.visible = count > 0 && !g.off;
      if (g.span === 1) drawn += count;
    }
    for (const r of this.repeats) for (const c of r.c) { c.visible = r.g.mesh.visible; c.material = r.g.mesh.material; }
    // (the sheets of the insides that have come near)
    for (const g of this.lined) if (g.n > 0) this.insides!.near(g.inside!);
    this.onSnapshot?.(f);
    for (let i = 0; i < this.watchers.length; i++) this.watchers[i](f);
    this.run(this.vehShadow, f, H.vehRun);
    this.run(this.vehCast, f, H.vehRun);
    this.run(this.pedShadow, f, H.pedRun);
    this.headlights?.snap(f);                                // (the headlights': the nearest vehicles with lamps on)
    const c = this.counts;
    c.vehicles = f[H.vehicles]; c.people = f[H.people]; c.birds = f[H.birds]; c.drawn = this.drawnRest = drawn;
    c.stepMs += (ms - c.stepMs) * 0.1;
    // horns, heard from where the camera is
    const n = f[H.events], p = this.o.camera.position;
    for (let k = 0; k < n; k++) {
      const e = H.event + k * 4;
      const dx = f[e] - p.x, dy = f[e + 2] - p.y, dz = -f[e + 1] - p.z;
      const d = Math.hypot(dx, dy, dz);
      this.right.setFromMatrixColumn(this.o.camera.matrixWorld, 0);
      // (with the sound bus running its recorded horns are the street worker's: src/workers/sim.worker.ts)
      // (the voice's low two bits the vehicle's kind, the bits above its pattern: wasm/accra-sim mind.rs horn_voice)
      if (!this.soundMsg?.sab) this.horn.play(f[e + 3] & 3, d, d > 1 ? (dx * this.right.x + dz * this.right.z) / d : 0, f[e + 3] >> 2);
      c.horns++;
    }
    c.snapMs += (performance.now() - t0 - c.snapMs) * 0.1;
  }
  /** the shadows draw a whole run of records (every vehicle; every person and dog) */
  private run(g: Group | null, f: Float32Array, at: number): void {
    if (!g) return;
    if (f[at + 1] > 0 && g.start.array[0] !== f[at]) { g.start.array[0] = f[at]; g.start.needsUpdate = true; }
    g.geom.instanceCount = f[at + 1];
    g.mesh.visible = f[at + 1] > 0 && !g.off;
  }

  /** How many from the front of each of the vehicles' groups this frame can show (Quality.lifeCull; the snapshot's order:
   *  wasm/accra-sim/src/cull.rs): by how far the camera has turned, moved and opened since the snapshot in use was made for
   *  it. Past the last bin the groups are drawn whole, so whatever the camera does nothing it sees is missing or late. What
   *  is behind solid walls (2) is left out only of a snapshot whose walls all still stand, for a camera as near to where it was
   *  asked for as it holds: a step or so.
   *  Rate: these few sums a frame; one number a group (a hundred at most) when the bin changes or a snapshot has come */
  private cut(): void {
    const f = this.snapped, r = f ? f[H.cull] : 0;
    if (!f || !(r > 0)) return;
    const cam = this.o.camera, p = cam.position, q = cam.quaternion, e = cam.projectionMatrix.elements, o = this.group.position;
    // the turn between the two quaternions: the sine of its half is the length of the vector part of q x conj(q0)
    const x = f[r + C.quat], y = f[r + C.quat + 1], z = f[r + C.quat + 2], w = f[r + C.quat + 3];
    const ax = w * q.x - q.w * x - q.y * z + q.z * y, ay = w * q.y - q.w * y - q.z * x + q.x * z, az = w * q.z - q.w * z - q.x * y + q.y * x;
    let turn = Math.sqrt(ax * ax + ay * ay + az * az);
    // (a picture that has opened since, either way: as far as its rays have gone out, on top of the turn)
    const kx = f[r + C.tan] * e[0], ky = f[r + C.tan + 1] * e[5];
    if (kx < 0.9999 || ky < 0.9999) {
      turn = Math.sin(Math.min(Math.PI / 2, Math.asin(Math.min(1, turn)) + (opened(kx) + opened(ky)) / 2));
    }
    const dx = p.x - o.x - f[r + C.at], dy = p.y - f[r + C.at + 1], dz = p.z - o.z - f[r + C.at + 2], d = Math.sqrt(dx * dx + dy * dy + dz * dz);
    let b = this.whole ? BINS : 0;
    while (b < BINS && !(turn <= HALF_TURN[b] && d <= f[r + C.eps + b])) b++;
    if (b === BINS) b = WHOLE;
    else if (f[r + C.wall] < 1e6 && (d > f[r + C.wall] || cam.near > f[r + C.near] || kx < 0.98 || ky < 0.98 || solidWalls.off || this.wallsGone !== solidWalls.gone)) b = BINS;
    // (the shadows were listed for the sun of then: half a degree of it is allowed for)
    const s = this.u.uSun.value, sx = s.x - f[r + C.sun], sy = s.y - f[r + C.sun + 1], sz = s.z - f[r + C.sun + 2];
    const k = sx * sx + sy * sy + sz * sz > 7e-5 ? WHOLE : b;
    // (nothing casts at night, nor under full cloud: src/npc/materials.ts castFragment, src/game/shade.ts)
    const sunny = this.o.shared.uNight.value < 0.99 && castSun.value > 0.01;
    if (b === this.bin && k === this.darkBin && sunny === this.sunny && !this.fresh) return;
    this.bin = b; this.darkBin = k; this.sunny = sunny; this.fresh = false;
    let drawn = this.drawnRest;
    for (const g of this.groups) {
      if (g.by < 0) continue;
      const i = g.dark ? k : b, off = g.cast && !sunny && !this.whole;
      let n = off ? 0 : i === WHOLE ? g.n : countOf(f, r + g.by, i);
      if (g.any > 0 && i !== WHOLE && !off) {
        for (let l = 1; l < g.any; l++) n += countOf(f, r + g.by + l * COUNTS, i);
        if (n > 0) n = g.n;
      }
      g.geom.instanceCount = n;
      g.mesh.visible = n > 0 && !g.off;
      if (!g.dark && !g.any) drawn += n;
    }
    for (const c of this.repeats) for (const m of c.c) m.visible = c.g.mesh.visible;
    this.counts.drawn = drawn;
  }

  /** measuring (Quality.lifeCull): every group drawn whole, all round and near and far, or as the camera needs them */
  debugCull(on: boolean): void { this.whole = !on; this.fresh = true; }

  /** The game has taken the vehicle (or the person) at (x, z) (three.js): its record in the last snapshot, and a driver's
   *  copy of it, sunk out of sight until the next snapshot, which leaves it out. Once an event: a pass over the run's
   *  records and the texture uploaded again */
  hideAt(x: number, z: number, person: boolean): void {
    if (!this.current || !this.tex) return;
    const f = new Float32Array(this.current), ox = f[H.ox], oy = f[H.oy];
    const run = person ? H.pedRun : H.vehRun, texels = person ? TEXELS.ped : TEXELS.veh;
    const start = f[run], n = f[run + 1];
    let best = -1, bd = person ? 2.0 : 3.5;
    for (let k = 0; k < n; k++) {
      const o = (start + k * texels) * 4;
      const d = Math.min(Math.hypot(f[o] + ox - x, f[o + 2] - oy - z), Math.hypot(f[o + 4] + ox - x, f[o + 6] - oy - z));
      if (d < bd) { bd = d; best = o; }
    }
    if (best < 0) return;
    const [px, pz] = [f[best + 4], f[best + 6]];
    f[best + 1] = f[best + 5] = -1e4;
    if (!person) {
      // (its driver: a copy of its three texels in the drivers' groups)
      for (const b of [B.drvM, B.drvF, B.drvM1, B.drvF1, B.rider, B.rider + 1, B.rider + 2, B.rider + 3, B.rider + 4, B.rider + 5]) {
        const s0 = f[H.batch + b * 2], c = f[H.batch + b * 2 + 1];
        for (let k = 0; k < c; k++) { const o = (s0 + k * TEXELS.veh) * 4; if (f[o + 4] === px && f[o + 6] === pz) f[o + 1] = f[o + 5] = -1e4; }
      }
    }
    this.tex.needsUpdate = true;
  }

  /** The sound bus (src/sound/mixer.ts): the worker writes the engines heard into it after each step (null: stops) */
  private soundMsg: SoundMsg | null = null;
  private ownMsg: import('./layout').SimOwn | null = null;
  /** a project's own cars and traffic, in place of the city's (src/player/packs/cars.ts): before the start, and as they change */
  setOwn(m: Omit<import('./layout').SimOwn, 'type'>): void { this.ownMsg = { ...this.ownMsg, ...m, type: 'own' }; this.worker?.postMessage({ ...m, type: 'own' } satisfies SimRequest); }
  sound(m: SoundMsg): void {
    this.soundMsg = m;
    this.worker?.postMessage(m satisfies SimRequest);
  }

  /** the marks its feet and tyres leave asked for (src/shore/touch.ts Touchers; Quality.shorePrints) */
  private touchers: ((post: (m: TouchAsk, t: Transferable[]) => void) => void) | null = null;
  touch(join: (post: (m: TouchAsk, t: Transferable[]) => void) => void): void {
    this.touchers = join;
    if (this.worker) join((m, t) => this.worker?.postMessage(m satisfies SimRequest, t));
  }

  /** a road chunk's ground laid flat under its roads, as it now is (null: gone): the roads' heights there are taken again */
  bed(ci: number, cj: number, tile: Float32Array | null): void {
    this.worker?.postMessage({ type: 'bed', ci, cj, tile: tile ? tile.slice() : null } satisfies SimRequest);
  }

  /** The game's channel to the simulation (src/game/link.ts): its worker and this one talk without the page from now on */
  link(port: MessagePort, sab: SharedArrayBuffer | null): void {
    this.worker?.postMessage({ type: 'link', port, sab } satisfies SimRequest, [port]);
  }

  /** The stands near the player (layout.ts SimStands: STAND_F floats each), their sellers and customers with them; and the
   *  circles where porters go besides the markets. Sent when they change; the arrays go with the message */
  /** The trains' passengers (wasm/accra-sim board.rs): `at` the trains near, filled before each step (src/rail/city.ts `aboard`), and a car's place in this very frame; `doors` told which of the stations'
   *  doors and gates they need. Null until there is a railway */
  riding: { at: Float32Array; fill(): void; car(train: number, car: number, out: THREE.Matrix4): boolean; doors(d: Float32Array): void } | null = null;
  board(most: number, places: Float32Array | null, plans: Float32Array | null): void { this.worker?.postMessage({ type: 'board', most, places, plans } satisfies SimRequest, [places, plans].filter((a) => a !== null).map((a) => a.buffer as ArrayBuffer)); }
  private rideCars(): void {
    if (!this.riding) return;
    for (let k = 0; k < 4; k++) { const m = RIDE_AT.value[k]; if (this.riding.car(k >> 1, k & 1, m)) { m.elements[12] -= this.group.position.x; m.elements[14] -= this.group.position.z; } }
  }
  setStands(d: Float32Array): void {
    this.worker?.postMessage({ type: 'stands', d } satisfies SimRequest, [d.buffer]);
  }
  setPorters(d: Float32Array): void {
    this.worker?.postMessage({ type: 'porters', d } satisfies SimRequest, [d.buffer]);
  }

  /** Off: nothing drawn and no step asked of the worker, which is what the frame costs without street life (the
   *  same-build A/B the profiler interleaves, tools/npc/lifeprof.mjs). On again: the simulation carries on where it stood. */
  setEnabled(on: boolean): void {
    this.enabled = on;
    this.group.visible = on;
    if (!on) this.headlights?.clear();                       // (the headlights')
  }
  private enabled = true;
  /** the head lamps' light and beams (src/npc/headlights.ts; null: off on this preset, or no lit pipeline) */
  headlights: Headlights | null = null;
  private gpuBytes = 0;

  /** a train taken by the player, for the crossings it comes to (src/rail/city.ts); -1: none */
  /** the railway as the editor has just changed it: the street stops at its crossings, and its trains run, from now on */
  railLaid(made: import('../rail/crossings').RailMade): void { if (this.o.q.railCrossings <= 0) return; this.o.rail = made; this.worker?.postMessage({ type: 'railLaid', rail: made } satisfies SimRequest); }
  railHeld(i: number, s: number, v: number): void { this.worker?.postMessage({ type: 'railHeld', i, s, v }); }
  /** the drivers at the wheel (Quality.lifeDriver; the V key): drawn or not. The near windows close by the drivers' range
   *  while they are drawn (a driver ends where the glass is closed), and by their own range when not */
  setDrivers(on: boolean): void {
    this.drivers = on;
    try { localStorage.setItem('accra.drivers', on ? 'on' : 'off'); } catch { /* private mode */ }
    this.hide('driver', !on);
    this.glassR.value = on && this.driverR > 0 ? Math.min(this.o.q.lifeGlass, this.driverR) : this.o.q.lifeGlass;
  }
  /** measuring (?vehab=1): the vehicles' finish, windows, cabins and drivers on, or the plain programs and closed glass */
  debugLook(on: boolean): void { this.ab?.(on); }
  /** measuring: the groups whose names match `re` drawn `k` times a frame (the same geometry, material and instances), so
   *  a cost under the frame-to-frame noise is k times larger (tools/npc/vehprof.mjs --repeat) */
  debugRepeat(re: RegExp, k: number): void {
    for (const g of this.groups) {
      if (!re.test(g.mesh.name)) continue;
      const c = Array.from({ length: k - 1 }, () => {
        const m = new THREE.Mesh(g.geom, g.mesh.material);
        m.frustumCulled = false; m.matrixAutoUpdate = false; m.layers.mask = g.mesh.layers.mask; m.renderOrder = g.mesh.renderOrder;
        this.group.add(m);
        return m;
      });
      this.repeats.push({ g, c });
    }
  }
  private readonly repeats: { g: Group; c: THREE.Mesh[] }[] = [];
  private ab: ((on: boolean) => void) | null = null;
  /** the measuring switch for the panels' code (?panelab=1, tools/npc/jamprof.mjs `poff` / `pon` / `pall` / `ptread0`):
   *  the near level's programs without it (0), with it (1), with every panel open on both faces (2: Quality.lifePanels
   *  2), and with it but no tread on the tyres (3: Quality.lifeTread false), swapped on one page */
  panelAb: ((mode: number) => void) | null = null;
  /** whether the drivers are drawn (remembered per browser) */
  drivers = ((): boolean => { try { return localStorage.getItem('accra.drivers') !== 'off'; } catch { return true; } })();
  private driverR: number;
  /** the near windows' see-through range (m), the windows' programs' uniform */
  private readonly glassR = { value: 0 };

  /** Quality.lifeFull, lifeNear and hairFull changed while running: an A/B in one page (tools/trade/stands/busytest.mjs) */
  setNearLimits(full: number, near: number, hair: number): void {
    this.worker?.postMessage({ type: 'nearLimits', full, near, hair } satisfies SimRequest);
  }

  /** profiling and look-dev: leave the groups whose names start with `prefix` (veh0, vehfar, ped1, dog, birds, vehshadow, ...) undrawn */
  hide(prefix: string, off = true): void {
    for (const g of this.groups) if (g.mesh.name.startsWith(`life_${prefix}`)) { g.off = off; if (off) g.mesh.visible = false; }
  }

  /**
   * Once a frame. `dt`: game seconds; `sigT`: the signals' clock; `vel`: the camera's velocity (three's axes);
   * `railT`: the trains' clock (s), the level crossings shut from it in the worker.
   * Rate: two uniforms a frame; a step message to the worker every 50 ms of game time.
   * `still`: the freeze frame (src/core/freeze.ts): no game time passes, everything held at the last snapshot, and the
   * worker still asked every 50 ms (with no time) for what the camera now sees.
   */
  update(dt: number, sigT: number, agl: number, vel: THREE.Vector3, night: boolean, still = false, railT = 0): void {
    if (!this.ready || !this.worker || !this.enabled) return;
    const now = performance.now();
    const a = Math.min(1.2, (now - this.arrived) / this.interval);
    this.u.uAlpha.value = still ? 1 : Math.min(1, a);
    this.u.uLifeTime.value = still ? this.simT : this.simT - this.simSpan * (1 - a);
    this.rideCars();
    this.headlights?.frame(this.u.uAlpha.value, night);       // (the headlights': the lamps where the vehicles are drawn)
    this.flow?.frame(still ? 0 : dt, this.o.camera.position.x, this.o.camera.position.z, vel.x, vel.z, agl);
    this.acc += dt;
    if (this.pending || this.acc < STEP) { this.cut(); this.counts.frameMs += (performance.now() - now - this.counts.frameMs) * 0.02; return; }
    const cam = this.o.camera, p = cam.position, c = this.cam;
    cam.getWorldDirection(this.fwd);
    c[0] = p.x; c[1] = -p.z; c[2] = p.y;
    c[3] = vel.x; c[4] = -vel.z;
    c[5] = this.fwd.x; c[6] = -this.fwd.z; c[7] = this.fwd.y;
    // the cone that holds the view: the half angle to a corner of the frame
    c[8] = Math.cos(Math.atan(Math.tan((cam.fov * Math.PI) / 360) * Math.hypot(1, cam.aspect)));
    c[9] = agl; c[10] = night ? 1 : 0;
    this.u.uSun.value.copy(this.o.sun()).normalize();
    this.cut();
    const m = this.msg;
    if (this.culls) {
      const v = this.view, q = cam.quaternion, e = cam.projectionMatrix.elements, s = this.u.uSun.value;
      v[0] = solidWalls.off ? 1 : this.o.q.lifeCull; v[1] = q.x; v[2] = q.y; v[3] = q.z; v[4] = q.w;
      v[5] = 1 / e[0]; v[6] = 1 / e[5]; v[7] = cam.near; v[8] = vel.length();
      v[9] = s.x; v[10] = s.y; v[11] = s.z;
      m.view = v;
      this.wallsAsked = solidWalls.gone;
    }
    m.dt = still ? 0 : Math.min(this.acc, 0.15);
    m.sigT = sigT;
    m.railT = railT;
    if (this.riding) { this.riding.fill(); m.rail = this.riding.at; }
    m.sea = this.sea;
    m.spare = this.spare;
    this.acc = 0;
    this.pending = true;
    if (this.spare) {
      this.xfer[0] = this.spare;
      this.spare = null;
      this.worker.postMessage(m, this.xfer);
    } else this.worker.postMessage(m, this.none);
    this.counts.frameMs += (performance.now() - now - this.counts.frameMs) * 0.02;
  }

  stats(): Record<string, number | string> {
    const c = this.counts;
    let draws = 0;
    for (const g of this.groups) if (g.mesh.visible) draws++;
    return { ...c, stepMs: +c.stepMs.toFixed(3), snapMs: +c.snapMs.toFixed(3), frameMs: +c.frameMs.toFixed(4), downloadMB: +c.downloadMB.toFixed(2), draws,
      gpuMB: +(this.gpuBytes / 1048576).toFixed(2), note: this.note,
      ...(this.flow ? ((f) => ({ flow: f.records, flowLayouts: f.layouts, flowMs: +f.ms.toFixed(2), flowRustMs: +f.rustMs.toFixed(2), flowFill: +f.fill.toFixed(2) }))(this.flow.counts) : {}) };
  }
}
