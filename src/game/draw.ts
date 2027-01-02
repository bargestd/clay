// The game's vehicles and people drawn as street life draws its own (src/npc/life.ts): the same models and the same
// materials (LifeKit), reading a small record texture of the game's instead of the street's snapshot. Each one is a
// mesh of its own whose matrix carries its whole turn (a car rolls and flips, a person falls), so its record stands
// at the origin, unturned, and holds only what the shader needs besides: a vehicle's paint, lamps, steering and wheel
// turn; a person's look (copied from a pedestrian of the same variant in the street's last snapshot) and the row of
// live bone matrices the game worker wrote for them (anim.rs), in a texture laid out as the baked clips' rows are.
//
// A head load knocked off someone (wasm/accra-phys traffic.rs drop_loads) is drawn the same way with its person's own
// model under an index of the load's triangles alone, its head bone's row placing it where its body is.
//
// Cost (main thread, a frame): per vehicle a matrix and three texels, per person a matrix, six texels and its bone row
// (90 texels), per dropped load a matrix, six texels and a bone; one upload of each texture (8 kB and 23 kB) when
// anything is drawn. Draws: a vehicle's body and windows, a person's body and hair, a dropped load (at most 8). Nothing
// allocated per frame once the meshes exist (a load's look once, when it falls). Their shadows: shade.ts.
import * as THREE from 'three';
import type { Opened } from '../npc/assets';
import type { FullInside, LifeKit } from '../npc/life';
import type { LifeUniforms } from '../npc/materials';
import { B, H, PANEL_AT, PANEL_CAP, PED_LEVELS, PLATE_CD, PLATE_GV, TEX_W } from '../npc/layout';
import { BOX_OFF, BOX_REC, CHR_CAP, CHR_HEAD, CHR_OFF, CHR_REC, DEBRIS, HEALTH_OFF, HEALTH_REC, HL, LOOSE, LIDS_OFF, LIDS_REC, ROLE_BOAT, S, SHADE_LOADS, SHADE_OFF, SHADE_REC, V, VEH_CAP, VEH_OFF, VEH_REC } from './shared';
import { hash32 } from '../core/hash';
import { driverLook } from '../npc/driver';
import { memory } from '../stream/memory';
import type { CraftLink } from './craftLink';
import { GameShade, SHADE_LOADS_AT, SHADE_PEOPLE_AT } from './shade';
import { SHARD_GLASS, SHARD_HEAD, SHARD_SIGNAL, SHARD_TAIL, type Shards } from './shards';
import { heroGripUniform } from '../npc/heroGrip';
import { wheelBits, wheelLean } from '../npc/wear';
import { HERO_POOLS_MAX, heroPoolUniforms, heroSweatUniform, heroWindUniform, heroWorldWind, type HeroModel } from '../npc/hero';

const NB = 18;
/** texels of a person's live row: the rig's three a bone, then one a bone for each other skeleton */
const ROWS_RIG = NB * 12;
const VEH_AT = TEX_W, PED_AT = TEX_W + 48;
/** live rows and records: the game's people (CHR_CAP), then the head loads knocked off them (LOADS) */
const LOADS = 8;
const LIVE = CHR_CAP + LOADS;
/** a loose body that is a head load (wasm/accra-phys props.rs KIND_LOAD), and its part of a person's model: optional part
 *  64 (tools/npc/pack_models.py LOAD_BIT), on the head bone; as a bit of a street look (the mask from bit 9) */
const KIND_LOAD = 3, LOAD_BIT = 64, LOOK_LOAD = LOAD_BIT << 9, HEAD = 4;
/** a loose body that is an okada rider's helmet (props.rs KIND_HELMET): drawn with its bike model's helmet (part 19:
 *  blender/npc/accra_vehicles.py), its skin and trousers the rider's thrown off it (parts 16, 18); helmets drawn at most */
const KIND_HELMET = 4, HELMETS = 4, P_SKIN = 16, P_TROUSERS = 18;
/** each vehicle's condition as its program reads it (src/npc/wear.ts), two texels a slot, in a row of their own; after them the records of what came off the vehicles (shared.ts LOOSE: a
 *  mirror, a wheel, a bonnet or a boot), drawn at most. Their own wear is where the same sum finds it: (the record - VEH_AT) / 3 slots on from WEAR_AT, in the same row */
const WEAR_AT = TEX_W * 2, LOOSE_AT = WEAR_AT + VEH_CAP * 2, LOOSE_MAX = 24;
/** the parts of a model as wasm/accra-cars loose.rs has them, the first of each kind; the kernel, once it is here */
const PART = { helmet: 0, mirror: 1, wheel: 3, lid: 7, allButRider: 9 } as const;
const NO16 = new Uint16Array(0), NO32 = new Uint32Array(0);
let loosePart: typeof import('../wasm/cars/accra_cars.js').loose_part | null = null;
const takeApart = async (): Promise<void> => { if (!loosePart) { const m = await import('../wasm/cars/accra_cars.js'); await m.default(); loosePart = m.loose_part; } };

/** a person's build without the pose the street lays above it in the same float (src/npc/materials.ts POSE_GLSL) */
const plainBuild = (w: number): number => w - 2 * Math.floor((w + 1) * 0.5);

/** a Sketchfab person's hair and face hair carry data in their optional part's byte (src/npc/materials.ts lData) */
const hairData = (h: number) => h >= 0x8000 && ((h & 255) > 0 || ((h >> 8) & 127) > 0);

/** Each variant's head load in its rest pose, from its model: the centre and half extents of the vertices of its load
 *  (six floats a variant, 0 where it carries none), for the physics' body (wasm/accra-phys lib.rs set_loads) and for
 *  placing the model's load by it. Once a session. */
export function loadBoxes(kit: LifeKit): Float32Array {
  const lods = kit.ppl?.lods ?? [];
  const out = new Float32Array(lods.length * 6);
  lods.forEach((levels, v) => {
    const g = levels[0] ?? levels.find((x) => x);
    if (!g) return;
    const ra = g.attributes.aRA.array as Uint8Array, hair = g.attributes.aHair.array as Uint16Array, pos = g.attributes.position.array as Float32Array;
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < hair.length; i++) {
      if (ra[i * 4 + 2] !== LOAD_BIT || hairData(hair[i])) continue;
      for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], pos[i * 3 + k]); hi[k] = Math.max(hi[k], pos[i * 3 + k]); }
    }
    if (!(hi[0] > lo[0])) return;
    for (let k = 0; k < 3; k++) { out[v * 6 + k] = (lo[k] + hi[k]) / 2; out[v * 6 + 3 + k] = (hi[k] - lo[k]) / 2; }
  });
  return out;
}

/** a dropped load's look: its person's (texels 3 .. 5 of their record: look with the load, height, cloth colours) */
interface Dropped { look: number; look2: number; cloth: Float32Array }

/** A knocked-down piece's model, from its renderer (main.ts): an instanced mesh, placed by its instance matrices, or an
 *  object whose `userData` places its own instances (a tree: src/render/vegetation.ts debris) */
export type Debris = THREE.Object3D;
export interface DebrisPlacer {
  /** instance `k` at the model's origin `at` (three.js world), turned `q`; its loose body's record is `rec` at `o` */
  place(k: number, at: THREE.Vector3, q: THREE.Quaternion, rec: Float32Array, o: number): void;
  /** `n` instances drawn this frame */
  count(n: number): void;
}

/** the turn of the car one looks out of: before anything else solid */
const FIRST = -50;
interface VehMesh { body: THREE.Mesh; glass: THREE.Mesh | null; model: number;
  /** its designed inside (Quality.carInside), whether it is the full form, and the dented vertices last sent (baseOf) */
  inn: THREE.Mesh | null; /** (Low, Medium) its body's far side, while it is looked out of */ back: THREE.Mesh | null; whole: boolean; last: [Float32Array, Float32Array] | null; dented: boolean; drv: THREE.Mesh[]; sex: number; bytes: number;
  /** an okada's own rider shown (it is part of the model: nobody on it, the model is drawn without) */
  ridden: boolean;
  /** what of its lamps and glass is broken (wasm/accra-phys damage.rs, a byte a vertex), its own copy of its parts once
   *  a lamp has broken, its speed along its way (m/s), for the shards */
  broken: Uint8Array | null; parts: THREE.BufferAttribute | null; speed: number;
  /** what its open lids show (null: none opened yet): the corners beside its light inside, and the boot lid's back, the boot and the engine bay as they are drawn */
  lids: { shows: Opened | null; back: THREE.Mesh | null; boot: THREE.Mesh | null; bay: THREE.Mesh | null } | null }
interface PedMesh { body: THREE.Mesh; cut: THREE.Mesh | null; variant: number; look: Float32Array }

/** the same vertex buffers under another instance attribute (life's geometry keeps its own aStart) */
function alias(g: THREE.BufferGeometry, start: number): THREE.InstancedBufferGeometry {
  const a = new THREE.InstancedBufferGeometry();
  for (const k in g.attributes) if (k !== 'aStart') a.setAttribute(k, g.attributes[k]);
  a.setIndex(g.index);
  a.boundingSphere = g.boundingSphere;
  a.setAttribute('aStart', new THREE.InstancedBufferAttribute(new Float32Array([start]), 1, false, 1e9));
  a.instanceCount = 1;
  return a;
}

/** half a turn about up */
const ABOUT = new THREE.Quaternion(0, 1, 0, 0);

/** a float's bits, for the street's hash of a car's paint (no array made a frame) */
const f32 = new Float32Array(1), u32 = new Uint32Array(f32.buffer);

/** a car taken from the street has a woman at its wheel one time in three where it is a private car (not a taxi), as
 *  the street draws its drivers (wasm/accra-sim out.rs); the driver out of a jacked car is the same (wasm/accra-phys
 *  board.rs driver_look) */
function driverWoman(paint: number, role: number, street: number): boolean {
  f32[0] = paint;
  return paint > 0 && role <= 3 && (street & 2) === 0 && hash32(u32[0]) % 3 === 0;
}

/** a bicycle's role in the game's snapshot (wasm/accra-phys vehicle.rs ROLE_BIKE) */
const ROLE_BIKE = 8;
/** and a quad bike's: sat astride, nobody at a wheel */
const ROLE_QUAD = 9;

const pack = (r: number, g: number, b: number) => Math.round(Math.sqrt(r) * 255) * 65536 + Math.round(Math.sqrt(g) * 255) * 256 + Math.round(Math.sqrt(b) * 255);
/** the paint of the game's vehicles by slot: the player's first */
const PAINT = [pack(0.5, 0.03, 0.02), pack(0.02, 0.08, 0.3), pack(0.8, 0.8, 0.78), pack(0.03, 0.03, 0.03), pack(0.25, 0.3, 0.2)];
/** the colour a vehicle came in: the street's it was taken from, or the game's own by its slot */
export const paintOf = (c: ArrayLike<number>, o: number, slot: number): number => c[o + V.paint] || PAINT[slot % PAINT.length];
/** which number plate a colour gives a model: one of four, and whose (src/npc/materials.ts: the plates of the atlas, a diplomat's and the government's among them) */
function plateOf(p: number, kind: number): number {
  const f = (p * 0.0000277 + kind * 0.1731) % 1; return ((p & 3) + ((p >> 8) & 3) + (p >> 16) + kind) % 4 + (f < PLATE_CD ? 4 : f < PLATE_CD + PLATE_GV ? 8 : 0);
}
/** a respray that keeps the vehicle's number plate: the last two bits of each of its colour's three, which nobody sees, set so that it gives the plate the one it came in did. Once a respray */
function plated(p: number, was: number, kind: number): number {
  const want = plateOf(was, kind), q = p & 0xfcfcfc;
  for (let i = 0; i < 64; i++) { const t = q | (i & 3) | ((i & 12) << 6) | ((i & 48) << 12); if (plateOf(t, kind) === want) return t; }
  return p;
}

/** the night light pass, as far as the main character's own lights need it (src/render/lighting/nightLights.ts; the
 *  lighting puts the pass in the scene's userData): on at night, its lights' version, the ones that light a point most */
interface PoolSource {
  enabled: boolean; version: number;
  strongest(x: number, y: number, z: number, n: number, P: Float32Array, D: Float32Array, C: Float32Array): number;
}

export class GameDraw {
  private readonly u: LifeUniforms;
  private readonly rec = new Float32Array(TEX_W * 3 * 4);
  /** a respray being chosen (src/services): shown on the vehicle of this slot until it is taken, or not */
  trying: { slot: number; paint: number; finish: number } | null = null;
  /** a slot's respray, the colour it came in, and the two as one with its plate kept (plated) */
  private readonly sprayed = new Int32Array(VEH_CAP * 3);
  /** what smokes and burns, told where each vehicle that does is drawn (src/game/blaze.ts; null: none, Quality.gameFire) */
  blaze: { vehicle(slot: number, matrix: THREE.Matrix4, box: ArrayLike<number>, hl: ArrayLike<number>, at?: number): void } | null = null;
  private readonly box6 = new Float32Array(6);
  private readonly recTex: THREE.DataTexture;
  private readonly live: Float32Array;
  private readonly liveTex: THREE.DataTexture;
  private readonly width: number;
  private readonly veh = new Map<number, VehMesh>();
  /** each slot's doors, windows, lids and bumpers as the near level draws them (Quality.lifePanels; four texels of
   *  src/npc/layout.ts PANEL_AT a slot): the driver's door as the physics has it (V.door: someone getting in or out),
   *  the bumpers' halves from the knocks (0 to 1 dropped, 2 gone); the record's flags carry the slot while any is not 0 */
  private readonly panels = new Float32Array(PANEL_CAP * 16);
  private readonly inv = new THREE.Matrix4();
  private readonly ped = new Map<number, PedMesh>();
  /** the main character (src/npc/hero.ts, Quality.playerModel) and his mesh, drawn in the player's record in place of
   *  their variant's (its one aStart moved to whichever record that is) */
  private hero: { model: HeroModel; mesh: THREE.Mesh; start: THREE.InstancedBufferAttribute } | null = null;
  private readonly heroLook = new Float32Array([0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
  /** where he stands (his feet, the scene's axes), where he stood when the shop lights on him were last picked, and
   *  the lights' version then (pickPools) */
  private readonly heroAt = new THREE.Vector3();
  /** for the wind on his clothes: where he was a frame ago and when (the game's clock, s; 0: not yet), his speed over the ground eased
   *  (m/s, the world's axes), and his turn undone */
  private readonly heroWas = new THREE.Vector3();
  private heroWasT = 0;
  private readonly heroVel = new THREE.Vector3();
  private readonly heroTurn = new THREE.Quaternion();
  private readonly poolAt = new THREE.Vector3(1e9, 0, 0);
  private poolVersion = -1;
  private vehMat: THREE.Material | null = null;
  private glassMat: THREE.Material | null = null;
  private readonly pedMat = new Map<string, THREE.Material>();
  private readonly frames: number;
  private readonly m4 = new THREE.Matrix4();
  private readonly v0 = new THREE.Vector3();
  private readonly v1 = new THREE.Vector3();
  private readonly v2 = new THREE.Vector3();
  private readonly q0 = new THREE.Quaternion();
  private readonly q1 = new THREE.Quaternion();
  private readonly one = new THREE.Vector3(1, 1, 1);
  private readonly yAxis = new THREE.Vector3(0, 1, 0);
  private readonly seen = new Set<number>();
  /** the loose furniture's meshes, a model each (type * 256 + variant), made with the first of it, and how many of each
   *  are drawn this frame */
  private readonly loose = new Map<number, Debris | null>();
  private readonly looseN = new Map<number, number>();
  private readonly lift = new THREE.Matrix4();
  /** each variant's head load (loadBoxes), the loads knocked off people's heads by their number (what they look like,
   *  kept from when they fell, as their person is handed back), the load-only geometries by variant and record, and
   *  the meshes drawing them (record CHR_CAP + j) */
  readonly loadBox: Float32Array;
  private readonly dropped = new Map<number, Dropped>();
  private readonly droppedSeen = new Set<number>();
  private readonly loadGeom = new Map<number, THREE.InstancedBufferGeometry | null>();
  private readonly loadMesh: (THREE.Mesh | null)[] = new Array(LOADS).fill(null);
  private readonly loadIdx = new Map<number, THREE.BufferAttribute | null>();
  private readonly rot = new THREE.Matrix4();
  /** people.json's skeleton per variant name, for the people's rows */
  constructor(private readonly kit: LifeKit, private readonly scene: THREE.Scene, private readonly layer: number, skeletons: number,
    private readonly debris: (type: number, variant: number, cap: number) => Debris | null, shadows = 0) {
    void takeApart();
    this.recTex = new THREE.DataTexture(this.rec, TEX_W, 3, THREE.RGBAFormat, THREE.FloatType);
    this.width = NB * 3 + NB * Math.max(0, skeletons - 1);
    this.live = new Float32Array(this.width * LIVE * 4);
    this.liveTex = new THREE.DataTexture(this.live, this.width, LIVE, THREE.RGBAFormat, THREE.FloatType);
    for (const t of [this.recTex, this.liveTex]) { t.minFilter = t.magFilter = THREE.NearestFilter; t.generateMipmaps = false; t.needsUpdate = true; }
    // the street's sun and clock, the game's records, nothing to blend between (the matrix has the place)
    this.u = { uSun: kit.u.uSun, uLife: { value: this.recTex }, uAlpha: { value: 1 }, uLifeTime: kit.u.uLifeTime, uWearAt: { value: new THREE.Vector2(WEAR_AT, VEH_AT) } };
    this.frames = (kit.ppl?.look as { frames?: number } | undefined)?.frames ?? 2042;
    this.loadBox = loadBoxes(kit);
    this.ahead();
    if (shadows > 0 && kit.shade) this.shade = new GameShade(kit, scene, layer, shadows, this.u, this.liveTex, this.rec, alias);
  }
  /** its vehicles' materials made and compiled as the game starts, not on the frame the first car is got into */
  private ahead(): void {
    const { vehicle, inside, veh } = this.kit;
    if (inside?.back && veh) { const g = new THREE.Group(); g.add(new THREE.Mesh(veh.far, inside.whole(this.u)!), new THREE.Mesh(veh.far, inside.back)); void this.kit.compile(g); return; }
    const m = veh ? veh.near.findIndex((x) => x) : -1; if (!vehicle || !veh || m < 0) return;
    const g = new THREE.Group(), geom = veh.near[m] as THREE.InstancedBufferGeometry, put = (x: THREE.Material | null, of: THREE.BufferGeometry | null | undefined = geom): void => { if (x && of) g.add(new THREE.Mesh(of, x)); };
    put(this.vehMat = vehicle(this.u, false)); put(this.glassMat = vehicle(this.u, true), veh.glass.find((x) => x));
    if (inside) { const of = veh.inside.find((x) => x); put(this.innMat = inside.light(this.u), of); put(inside.whole(this.u), of); put(this.bayMat = inside.bay(this.u), of); }
    void this.kit.compile(g);
  }

  /** the craft among the vehicles, to what draws them (src/game/craftLink.ts) */
  craft: CraftLink | null = null;
  /** the view is not the player's own, whatever theirs is (photo mode) */
  outside = false;
  /** their shadows (Quality.gameShadows), null where the preset has none */
  readonly shade: GameShade | null = null;

  /** the main character, once his model has come (his material made now, his program with it); whether he is drawn */
  setHero(model: HeroModel): boolean {
    if (this.hero) return true;
    if (!this.kit.hero) return false;
    const geom = alias(model.geom, PED_AT);
    // (drawn as much of as his clothes leave uncovered: src/npc/hero.ts)
    model.use(geom);
    // (drawn after the rest of what is solid: what hides him has then laid its depth, so the stencil bit his material
    // writes for the night light pass is on the pixels he shows in and no others)
    const mesh = this.mesh('hero', geom, this.kit.hero(this.u, this.liveTex, model), 30);
    mesh.visible = false;
    this.hero = { model, mesh, start: geom.getAttribute('aStart') as THREE.InstancedBufferAttribute };
    this.shade?.hero(geom, model);
    return true;
  }

  /** The wind on the main character's clothes (Quality.heroCloth; src/npc/hero.ts heroWindUniform): the weather's
   *  over the ground less his own speed (from where he was a frame ago, eased over a fifth of a second; a jump of
   *  more than 40 m/s is a cut, not a run), turned into his mesh's axes. On the game's clock (`now`, s): in slow motion
   *  the cloth moves slowly too, and while the game is held it holds, the wind he felt kept. A dozen operations a
   *  frame, nothing made. */
  private heroWind(now: number): void {
    const dt = now - this.heroWasT, a = this.heroAt, v = this.heroVel;
    if (this.heroWasT > 0 && dt > 0.001 && dt < 0.25) {
      const vx = (a.x - this.heroWas.x) / dt, vy = (a.y - this.heroWas.y) / dt, vz = (a.z - this.heroWas.z) / dt;
      if (vx * vx + vy * vy + vz * vz < 1600) {
        const k = Math.min(1, dt * 5);
        v.set(v.x + (vx - v.x) * k, v.y + (vy - v.y) * k, v.z + (vz - v.z) * k);
      }
    } else if (dt >= 0.25 || dt < 0) v.set(0, 0, 0);
    // (held: the same moment again, nothing to take a speed from)
    if (dt > 0.001 || dt < 0 || this.heroWasT <= 0) { this.heroWas.copy(a); this.heroWasT = now; }
    const u = heroWindUniform.value, w = this.v2.set(heroWorldWind.x - v.x, -v.y, heroWorldWind.y - v.z).applyQuaternion(this.heroTurn);
    u.set(w.x, w.y, w.z, now % 600);
  }

  /** The shop and lobby lights on the main character (Quality.heroPools; src/npc/hero.ts heroPoolUniforms): the ones
   *  that light his chest most, picked again when he has moved half a metre or the lights known have changed, at night
   *  only. A walk over the lights known (the streamed authored buildings' lobbies: hundreds), so not a frame's work:
   *  at a run, ten times a second. */
  private pickPools(): void {
    const src = this.scene.userData.nightLights as PoolSource | undefined, h = this.hero;
    // (his material marks the stencil only where it adds these lights up itself: materials.ts heroMaterial)
    if (!src || !src.enabled || !h || !(h.mesh.material as THREE.Material).stencilWrite) return;
    const a = this.heroAt;
    if (src.version === this.poolVersion && a.distanceToSquared(this.poolAt) < 0.25) return;
    this.poolAt.copy(a);
    this.poolVersion = src.version;
    const u = heroPoolUniforms;
    src.strongest(a.x, a.y + 1.1, a.z, HERO_POOLS_MAX, u.uPoolP.value, u.uPoolD.value, u.uPoolC.value);
  }

  private mesh(name: string, geom: THREE.InstancedBufferGeometry, mat: THREE.Material, order = 0): THREE.Mesh {
    const m = new THREE.Mesh(geom, mat);
    m.name = `game_${name}`;
    m.frustumCulled = false;
    m.matrixAutoUpdate = false;
    m.layers.set(this.layer);
    m.renderOrder = order;
    this.scene.add(m);
    return m;
  }

  private vehicleMesh(slot: number, model: number): VehMesh | null {
    const have = this.veh.get(slot);
    if (have && have.model === model) return have;
    if (have) this.dropVehicle(have);
    this.shutPanels(slot);
    const k = this.kit, veh = k.veh;
    // (the nearest level the preset has; on Low, which has neither the near nor the middle one, the middle one made for
    // the game the first time it draws the model: assets.ts loadVehicles `game`)
    const geom = veh?.game(model) ?? null;
    if (!veh || !geom || !k.vehicle) return null;
    this.vehMat ??= k.vehicle(this.u, false);
    const at = VEH_AT + slot * 3;
    const body = this.mesh(`veh${slot}`, alias(geom, at), this.vehMat);
    let glass: THREE.Mesh | null = null;
    const g = veh.glass[model];
    if (g) {
      this.glassMat ??= k.vehicle(this.u, true);
      glass = this.mesh(`vehglass${slot}`, alias(g, at), this.glassMat, 21);
    }
    const ig = veh.inside[model], inn = ig && k.inside ? this.mesh(`vehin${slot}`, alias(ig, at), this.innMat ??= k.inside.light(this.u)) : null;
    if (inn) k.inside!.near(model);
    const v: VehMesh = { body, glass, inn, back: null, whole: false, last: null, model, dented: false, drv: [], sex: -1, bytes: 0, ridden: true, broken: null, parts: null, speed: 0, lids: null };
    this.veh.set(slot, v);
    return v;
  }

  private innMat: THREE.Material | null = null;
  /** The car the player is in or getting into: its inside whole, with its own sheets, once they are here (src/npc/life.ts `inside`), until it is another's turn. One at a time: two sheets of
   *  2,048 and about 7,000 triangles */
  private whole: { slot: number; model: number; has: FullInside | null } | null = null;
  private wholeFor(slot: number, model: number): void {
    const was = this.whole;
    if (!this.kit.inside || (was?.slot === slot && was.model === model)) return;
    const w = this.whole = { slot, model, has: null as FullInside | null }, vm = was && this.veh.get(was.slot);
    if (vm?.whole) this.form(vm, was!.slot, null);
    was?.has?.free();
    this.kit.inside.full(this.u, model).then((x) => { if (this.whole === w) w.has = x; else x?.free(); }).catch((e: unknown) => console.warn('the inside', model, e));
  }
  /** a vehicle's inside in its full form (null: the light one again), over the same record, and its body's corners with it; dented as the car is */
  private form(vm: VehMesh, slot: number, x: FullInside | null): void {
    if (!vm.inn) return;
    if (this.kit.inside?.back) { this.drop(vm.inn, null); this.scene.remove(vm.back!); vm.inn = vm.back = null; vm.whole = false; return; }
    (vm.inn.geometry as THREE.BufferGeometry).dispose();
    vm.inn.geometry = alias(x ? x.geom : this.kit.veh!.inside[vm.model]!, VEH_AT + slot * 3);
    vm.inn.material = x ? x.mat : this.innMat!;
    vm.whole = !!x;
    // (a car with glass gone has corners of its own)
    const ix = x ? x.body : this.kit.veh!.game(vm.model)?.index;
    if (ix && !vm.broken) vm.body.geometry.setIndex(ix);
    if (vm.last) this.dentInside(vm);
    this.lidsLaid(vm, slot);
  }

  /** On a preset whose street has no insides the car has its own while it is looked out of (life.ts seatKit): `on` this frame */
  private sat(vm: VehMesh, slot: number, model: number, on: boolean): void {
    if (on) this.wholeFor(slot, model);
    const w = this.whole, x = w?.slot === slot && w.model === model ? w.has : null;
    if (on && x && !vm.inn) {
      vm.inn = this.mesh(`vehin${slot}`, alias(x.geom, VEH_AT + slot * 3), x.mat); vm.back = this.mesh(`vehback${slot}`, vm.body.geometry as THREE.InstancedBufferGeometry, this.kit.inside!.back!); vm.whole = true;
      const b = this.bases.get(model); if (b && !b[2]) this.onBase?.(model); else if (vm.last) this.dentInside(vm);
    }
    if (!vm.inn) return;
    vm.whole = on;
    for (const m of [vm.inn, vm.back!]) { m.visible = on; if (on) { m.matrix.copy(this.m4); m.matrixWorldNeedsUpdate = true; } }
  }

  /** the design of the inside that is drawn whole, if one is */
  get screens(): string | null { const w = this.whole; return w?.has && this.veh.get(w.slot)?.whole ? w.has.design : null; }

  private bayMat: THREE.Material | null = null;
  /** A vehicle with its bonnet or its boot open (Quality.lifePanels; wasm/accra-phys lids.rs): what is behind them is drawn while they are, in the form its inside has: a draw each for the lid's back,
   *  the boot and the engine bay, over the vertices already there. Their corners are fetched at the first opening */
  private lidsShown(vm: VehMesh, slot: number, bonnet: boolean, boot: boolean): void {
    const veh = this.kit.veh;
    if (!vm.lids) {
      if (!(bonnet || boot) || !vm.inn || !veh) return;
      const l = vm.lids = { shows: null as Opened | null, back: null, boot: null, bay: null };
      this.wholeFor(slot, vm.model);
      veh.opened(vm.model).then((s) => { if (vm.lids !== l || this.veh.get(slot) !== vm) return; l.shows = s; this.lidsLaid(vm, slot); }).catch((e: unknown) => console.warn('its lids', vm.model, e));
    }
    const l = vm.lids;
    for (const [m, on] of [[l.back, boot], [l.boot, boot], [l.bay, bonnet]] as const) if (m) { m.visible = on; if (on) { m.matrix.copy(this.m4); m.matrixWorldNeedsUpdate = true; } }
  }
  /** those draws over the vertices its body and its inside have now (its other form, or dented) */
  private lidsLaid(vm: VehMesh, slot: number): void {
    const l = vm.lids, s = l?.shows; if (!l || !s || !vm.inn) return;
    const x = vm.whole && this.whole?.slot === slot ? this.whole.has : null, of = x?.opened ?? s;
    const lay = (had: THREE.Mesh | null, name: string, from: THREE.Mesh, ix: THREE.BufferAttribute | null | undefined, mat: THREE.Material): THREE.Mesh | null => {
      if (!ix) return null;
      const m = had ?? this.mesh(`${name}${slot}`, alias(from.geometry, VEH_AT + slot * 3), mat);
      for (const k in from.geometry.attributes) if (k !== 'aStart') m.geometry.setAttribute(k, from.geometry.attributes[k]);
      m.geometry.setIndex(ix); m.material = mat; if (!had) m.visible = false;
      return m;
    };
    l.back = lay(l.back, 'vehback', vm.body, s.back, this.vehMat!);
    l.boot = lay(l.boot, 'vehboot', vm.inn, of.boot, vm.inn.material as THREE.Material);
    l.bay = lay(l.bay, 'vehbay', vm.inn, of.bay, x ? x.bay : this.bayMat ??= this.kit.inside!.bay(this.u));
  }
  /** how many vertices of a model's base are its body's, its light inside's, its full one's (`baseOf`), and whether the worker was sent it with that */
  private readonly bases = new Map<number, [number, number, number]>();
  /** the worker's base of a model is out of date (its full inside has come): src/game/game.ts sends it again */
  onBase: ((model: number) => void) | null = null;
  private dentInside(vm: VehMesh): void {
    const b = this.bases.get(vm.model), l = vm.last; if (!vm.inn || !b || !l) return;
    const at = b[0] + (vm.whole ? b[1] : 0), n = b[vm.whole ? 2 : 1]; if (!n || l[0].length < (at + n) * 3) return;
    const g = vm.inn.geometry;
    ['position', 'normal'].forEach((k, i) => g.setAttribute(k, new THREE.BufferAttribute(l[i].subarray(at * 3, (at + n) * 3), 3)));
  }


  /** Someone at the wheel of `slot` (Quality.lifeDriver's drivers, src/npc/driver.ts): the player in their own car, a
   *  car taken from the street its driver as the street drew them; `sex` -1 nobody. The geometry and the materials are
   *  made once a sex, the meshes once a slot */
  private driverOf(vm: VehMesh, slot: number, sex: number): void {
    if (vm.sex === sex) return;
    for (const m of vm.drv) m.visible = false;
    vm.sex = sex;
    vm.drv = [];
    if (sex < 0 || !this.kit.driver) return;
    for (const cut of [false, true]) {
      const key = sex * 2 + (cut ? 1 : 0);
      let d = this.drvKit.get(key);
      if (d === undefined) { d = this.kit.driver(this.u, sex, cut); this.drvKit.set(key, d); }
      if (!d) continue;
      const name = `drv${slot}_${key}`;
      let m = this.drvMesh.get(name);
      if (!m) { m = this.mesh(name, alias(d.geom, VEH_AT + slot * 3), d.mat, cut ? 1 : 0); this.drvMesh.set(name, m); }
      vm.drv.push(m);
    }
  }
  private readonly drvKit = new Map<number, { geom: THREE.InstancedBufferGeometry; mat: THREE.Material } | null>();
  private readonly drvMesh = new Map<string, THREE.Mesh>();

  private personMesh(k: number, variant: number, skel: number): PedMesh | null {
    const have = this.ped.get(k);
    if (have && have.variant === variant) return have;
    if (have) this.drop(have.body, have.cut);
    const kit = this.kit, ppl = kit.ppl;
    if (!ppl || !kit.person) return null;
    const levels = ppl.lods[variant];
    if (!levels) return null;
    // the nearest level the preset has
    const level = levels[3] ? 3 : levels[0] ? 0 : levels[1] ? 1 : 2;
    const geom = levels[level];
    if (!geom) return null;
    const ml = level;
    const mat = (cut: boolean) => {
      const key = `${ml}${cut}`;
      let m = this.pedMat.get(key);
      if (!m) { m = kit.person!(this.u, this.liveTex, ml, cut); this.pedMat.set(key, m); }
      return m;
    };
    const at = PED_AT + k * 6;
    const body = this.mesh(`ped${k}`, alias(geom, at), mat(false));
    const cg = ppl.cuts[variant]?.[level] ?? null;
    const cut = cg ? this.mesh(`pedcut${k}`, alias(cg, at), mat(true)) : null;
    const p = { body, cut, variant, look: this.lookOf(variant) };
    this.ped.set(k, p);
    void skel;
    return p;
  }

  /** a person's look (texels 3 .. 5 less the clip's, and the height) from a pedestrian of the variant in the street's
   *  last snapshot; a plain one if none is about */
  private lookOf(variant: number): Float32Array {
    const out = new Float32Array([0, 0, 1, 0, pack(0.5, 0.1, 0.1), pack(0.1, 0.1, 0.3), pack(0.05, 0.05, 0.05), pack(0.3, 0.3, 0.3), pack(0.35, 0.2, 0.12), 0, pack(0.1, 0.1, 0.1), 0.5]);
    const f = this.kit.snapshot();
    if (!f) return out;
    for (let level = 0; level < PED_LEVELS; level++) {
      const b = B.ped + variant * PED_LEVELS + level;
      const start = f[16 + b * 2], count = f[16 + b * 2 + 1];
      if (!(count > 0)) continue;
      const o = start * 4;
      // D (y: look, z: height), E, F
      out[0] = f[o + 12]; out[1] = f[o + 13]; out[2] = f[o + 14]; out[3] = f[o + 15];
      out.set(f.subarray(o + 16, o + 24), 4);
      out[11] = plainBuild(out[11]);
      return out;
    }
    return out;
  }

  /** The look of the street's person of `variant` nearest (x, z) (world, three's) in its last snapshot: the one who let a
   *  head load fall there (wasm/accra-phys traffic.rs street_drops), as lookOf lays it out; theirs, else any of the
   *  variant's */
  private lookNear(variant: number, x: number, z: number): Float32Array {
    const f = this.kit.snapshot();
    if (!f) return this.lookOf(variant);
    let best = -1, bd = 36;
    for (let level = 0; level < PED_LEVELS; level++) {
      const b = B.ped + variant * PED_LEVELS + level;
      const start = f[16 + b * 2], count = f[16 + b * 2 + 1];
      for (let k = 0; k < count; k++) {
        const o = (start + k * 6) * 4;
        const d = (f[o + 4] + f[H.ox] - x) ** 2 + (f[o + 6] - f[H.oy] - z) ** 2;
        if (d < bd) { bd = d; best = o; }
      }
    }
    if (best < 0) return this.lookOf(variant);
    const out = this.lookOf(variant);
    out[0] = f[best + 12]; out[1] = f[best + 13]; out[2] = f[best + 14]; out[3] = f[best + 15];
    out.set(f.subarray(best + 16, best + 24), 4);
    out[11] = plainBuild(out[11]);
    return out;
  }

  /** a vehicle's meshes gone (its driver's kept for the slot, hidden), and its dented copy's bytes with them */
  private dropVehicle(vm: VehMesh): void {
    this.drop(vm.body, vm.glass);
    this.drop(vm.inn, null); if (vm.back) this.scene.remove(vm.back);
    // (the lids' draws are over others' vertices and corners: only what is their own goes)
    if (vm.lids) for (const m of [vm.lids.back, vm.lids.boot, vm.lids.bay]) if (m) { for (const k in m.geometry.attributes) if (k !== 'aStart') m.geometry.deleteAttribute(k); m.geometry.setIndex(null); this.drop(m, null); }
    for (const m of vm.drv) m.visible = false;
    if (vm.bytes) memory.remove('game', vm.bytes);
  }

  private drop(a: THREE.Mesh | null, b: THREE.Mesh | null): void {
    for (const m of [a, b]) if (m) { this.scene.remove(m); (m.geometry as THREE.BufferGeometry).dispose(); }
  }

  /** once a frame: the last two snapshots and where between them the frame is */
  update(p: Float32Array, c: Float32Array, f: number, night: boolean): void {
    const ox = c[S.ox], oy = c[S.oy], pox = p[S.ox], poy = p[S.oy];
    const r = this.rec;
    let dirty = false;
    // ---- vehicles
    const sh = this.shade;
    sh?.begin();
    this.seen.clear();
    // (the player drawn in their own car's seat, as themselves: wasm/accra-phys rage.rs; its stand-in driver is not)
    // (and in a car, whose own shadow is his too: not astride a bicycle or a quad)
    let seated = false, inCar = true;
    const now = performance.now();
    for (let i = 0; i < c[S.nChr]; i++) if (c[CHR_OFF + i * CHR_REC + 6] === 3) seated = true;
    for (let i = 0; i < c[S.nVeh]; i++) {
      const o = VEH_OFF + i * VEH_REC, slot = c[o + V.slot], model = c[o + V.model];
      if (c[o + V.role] === ROLE_BOAT) {
        // (a craft: drawn with the boats, src/render/water/driven.ts)
        let po = -1;
        let pk = -1;
        for (let j = 0; j < p[S.nVeh]; j++) if (p[VEH_OFF + j * VEH_REC + V.slot] === slot && p[VEH_OFF + j * VEH_REC + V.model] === model) { pk = j; po = VEH_OFF + j * VEH_REC; break; }
        this.craft?.put(p, po, c, o, f);
        // (sat in or astride her he is in the open: his shape on the sand, or none where she floats: wasm/accra-phys shade.rs)
        if ((c[o + V.flags] & 4) !== 0) inCar = false;
        const s = sh && c[SHADE_OFF + i * SHADE_REC + 8] > 0.02 && this.craft ? sh.craft(this.craft.whole(slot), slot) : null;
        if (s) {
          this.v1.set(c[o] + ox, c[o + 1], c[o + 2] - oy);
          this.q1.set(c[o + 3], c[o + 4], c[o + 5], c[o + 6]);
          if (po >= 0) {
            this.v0.set(p[po] + pox, p[po + 1], p[po + 2] - poy).lerp(this.v1, f);
            this.q0.set(p[po + 3], p[po + 4], p[po + 5], p[po + 6]).slerp(this.q1, f);
          } else { this.v0.copy(this.v1); this.q0.copy(this.q1); }
          // (her model's bow is at -x)
          this.m4.compose(this.v0, this.q0.multiply(ABOUT), this.one);
          sh!.put(slot, s, this.m4, p, pk, c, i, f);
          dirty = true;
        }
        continue;
      }
      const vm = this.vehicleMesh(slot, model);
      if (!vm) continue;
      this.seen.add(slot);
      let po = -1, pk = -1;
      for (let j = 0; j < p[S.nVeh]; j++) if (p[VEH_OFF + j * VEH_REC + V.slot] === slot) { pk = j; po = VEH_OFF + j * VEH_REC; break; }
      this.v1.set(c[o] + ox, c[o + 1], c[o + 2] - oy);
      this.q1.set(c[o + 3], c[o + 4], c[o + 5], c[o + 6]);
      if (po >= 0) {
        this.v0.set(p[po] + pox, p[po + 1], p[po + 2] - poy).lerp(this.v1, f);
        this.q0.set(p[po + 3], p[po + 4], p[po + 5], p[po + 6]).slerp(this.q1, f);
      } else { this.v0.copy(this.v1); this.q0.copy(this.q1); }
      this.m4.compose(this.v0, this.q0, this.one);
      vm.body.matrix.copy(this.m4);
      vm.body.matrixWorldNeedsUpdate = true;
      vm.body.visible = true;
      if (vm.glass) { vm.glass.matrix.copy(this.m4); vm.glass.matrixWorldNeedsUpdate = true; vm.glass.visible = true; }
      if (this.kit.inside?.back) this.sat(vm, slot, model, c[S.eyes] > 0 && !this.outside && (c[o + V.flags] & 4) !== 0 && seated);
      else if (vm.inn) {
        vm.inn.matrix.copy(this.m4); vm.inn.matrixWorldNeedsUpdate = true; vm.inn.visible = true;
        if ((c[o + V.flags] & 4) !== 0 || c[o + V.door] > 0) this.wholeFor(slot, model);
        const w = this.whole;
        if (!vm.whole && w?.has && w.slot === slot && w.model === model) {
          this.form(vm, slot, w.has);
          const b = this.bases.get(model); if (b && !b[2]) this.onBase?.(model);
        }
      }
      // (at the wheel: the player in their own car; a taken car's driver while they are at it (flags 64: not a parked
      // car's, nor once they are out of it, wasm/accra-phys board.rs), a woman one time in three in a private car, as the
      // street has it: wasm/accra-sim out.rs; nobody on a motorbike, whose rider is their own)
      const paint = c[o + V.paint], role = c[o + V.role];
      f32[0] = paint;
      const theirs = (c[o + V.flags] & 64) !== 0;
      const woman = theirs && driverWoman(paint, role, c[o + V.street]);
      const mine = (c[o + V.flags] & 4) !== 0;
      vm.speed = c[o + V.speed];
      this.driverOf(vm, slot, role === 7 || role === ROLE_QUAD || (mine && seated) || !(mine || theirs) ? -1 : woman ? 1 : 0);
      // (an okada nobody rides: its rider thrown off, or the player off it, is drawn without its model's own)
      const ridden = role !== 7 || (c[o + V.flags] & 16) !== 0;
      if (ridden !== vm.ridden) {
        const full = this.kit.veh?.game(model);
        const ix = ridden ? full?.index : this.partOf(model, PART.allButRider)?.index;
        if (ix) { vm.body.geometry.setIndex(ix); vm.ridden = ridden; }
      }
      // (looked out of, it covers half the picture: drawn before the street, which is then not shaded behind it. 0.44 ms of 14.2 on High)
      const turn = mine && seated && c[S.eyes] > 0 && !this.outside ? FIRST : 0;
      if (vm.body.renderOrder !== turn || vm.inn && vm.inn.renderOrder !== turn) for (const m of [vm.body, vm.inn, vm.back, ...vm.drv]) if (m) m.renderOrder = turn;
      for (const m of vm.drv) { m.matrix.copy(this.m4); m.matrixWorldNeedsUpdate = true; m.visible = true; }
      if (mine && (role === 7 || role === ROLE_BIKE || role === ROLE_QUAD)) inCar = false;
      if (sh && slot < VEH_CAP) sh.put(slot, sh.vehicle(slot, model, vm.body, role === 7 || role === ROLE_BIKE), this.m4, p, pk, c, i, f);
      const t = (VEH_AT + slot * 3) * 4;
      r[t] = r[t + 1] = r[t + 2] = 0; r[t + 3] = Math.PI / 2;
      r[t + 4] = r[t + 5] = r[t + 6] = 0; r[t + 7] = Math.PI / 2;
      if (role === ROLE_BIKE) {
        // (a bicycle's cranks, where the street's record has its last yaw, which the game's never blends from: the
        // vehicle program turns them by it, src/npc/materials.ts; the physics has them in place of the engine's speed)
        const now = c[o + V.rpm], was = po >= 0 ? p[po + V.rpm] : now;
        const d = ((now - was + 3 * Math.PI) % (2 * Math.PI)) - Math.PI;
        r[t + 3] = was + d * f;
      }
      const flags = c[o + V.flags];
      // (a car taken from the street keeps its paint and its taxi's colours: wasm/accra-phys traffic.rs)
      // (and a respray is over both; one being chosen at a workshop over that: `trying`)
      const h = HEALTH_OFF + slot * HEALTH_REC, tried = this.trying?.slot === slot ? this.trying : null;
      const own = paintOf(c, o, slot), put = tried?.paint || c[h + HL.paint];
      if (put && (this.sprayed[slot * 3] !== put || this.sprayed[slot * 3 + 1] !== own)) { this.sprayed[slot * 3] = put; this.sprayed[slot * 3 + 1] = own; this.sprayed[slot * 3 + 2] = plated(put, own, model); }
      r[t + 8] = put ? this.sprayed[slot * 3 + 2] : own;
      const w = (WEAR_AT + slot * 2) * 4;
      r[w] = c[h + HL.dirt]; r[w + 1] = c[h + HL.mud]; r[w + 2] = c[h + HL.age]; r[w + 3] = c[h + HL.rust];
      r[w + 4] = c[h + HL.burnt]; r[w + 5] = tried ? tried.finish : c[h + HL.finish]; r[w + 6] = wheelBits(c, h); r[w + 7] = wheelLean(c, h);
      if (this.blaze) {
        const V = this.kit.veh!, b = this.box6; b[3] = V.half[model]; b[0] = -b[3]; b[5] = V.halfW[model]; b[2] = -b[5]; b[4] = V.height[model];
        this.blaze.vehicle(slot, this.m4, b, c, h);
      }
      // (a burnt-out shell has no lamps; an alarm flashes them all: the fraction, as one waving another through)
      const shell = c[h + HL.burnt] > 0.5, flash = c[h + HL.alarm] > 0 && !shell && (c[h + HL.alarm] * 1.7) % 1 > 0.5;
      r[t + 9] = ((shell ? 0 : flags & 1) | (c[o + V.street] & 2) | (night && !shell ? 4 : 0)) + 8 * model + (flash ? 0.25 : 0);
      if (slot < PANEL_CAP) {
        // its doors, lids and bumpers (the driver's door's swing worked out here): a slot of panels while any is not shut
        const ps = this.panels, k = slot * 16, at = (PANEL_AT + slot * 4) * 4;
        ps[k] = po >= 0 ? p[po + V.door] + (c[o + V.door] - p[po + V.door]) * f : c[o + V.door];
        // (its bonnet and boot, both halves; a front window wound past its end is a door without its mirror: src/npc/materials.ts panelGlsl)
        const l = LIDS_OFF + slot * LIDS_REC, lid = (n: number): number => (po >= 0 ? p[l + n] + (c[l + n] - p[l + n]) * f : c[l + n]);
        const off = c[h + HL.off];
        ps[k + 8] = ps[k + 9] = (off & 1) !== 0 ? 2 : lid(0); ps[k + 10] = ps[k + 11] = (off & 2) !== 0 ? 2 : lid(1);
        ps[k + 4] = (c[l + 2] & 1) !== 0 ? 2 : 0; ps[k + 5] = (c[l + 2] & 2) !== 0 ? 2 : 0;
        if (vm.lids || ps[k + 8] > 0 || ps[k + 10] > 0) this.lidsShown(vm, slot, ps[k + 8] > 0, ps[k + 10] > 0);
        let any = false;
        for (let j = 0; j < 16; j++) { r[at + j] = ps[k + j]; if (ps[k + j] !== 0) any = true; }
        if (any) r[t + 9] += 512 * (slot + 1);
      }
      // (the street program's steering is to the left, the physics' to the right)
      r[t + 10] = 2000 + Math.min(0.999, Math.max(0, -c[o + V.steer] / 1.4 + 0.5));
      const spin = (po >= 0 ? p[po + V.spinF] + (c[o + V.spinF] - p[po + V.spinF]) * f : c[o + V.spinF]);
      r[t + 11] = ((-spin % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
      dirty = true;
    }
    this.craft?.end();
    // (a vehicle gone: its meshes go, so one spawned into its slot starts whole)
    for (const [slot, vm] of this.veh) if (!this.seen.has(slot)) { this.dropVehicle(vm); this.veh.delete(slot); this.shutPanels(slot); }
    // ---- people
    this.seen.clear();
    const live = this.live, w = this.width;
    let heroSeen = false;
    for (let i = 0; i < c[S.nChr]; i++) {
      const o = CHR_OFF + i * CHR_REC;
      const variant = c[o + 4], skel = c[o + 5];
      // (the player as the main character, where he has come and is on their skeleton)
      const hero = this.hero && c[o + 8] === c[S.player] && skel === this.hero.model.skeleton ? this.hero : null;
      const pm = hero ? null : this.personMesh(i, variant, skel);
      if (!hero && !pm) continue;
      this.seen.add(i);
      if (hero) {
        heroSeen = true;
        const at = PED_AT + i * 6;
        if (hero.start.getX(0) !== at) { hero.start.setX(0, at); hero.start.needsUpdate = true; }
        const was = this.ped.get(i);
        if (was) { was.body.visible = false; if (was.cut) was.cut.visible = false; }
      }
      // the previous snapshot's record for this person (by their slot: people come and go), unless the record jumped (a
      // cut: down to up)
      let po = -1, pk = -1;
      if (c[o + 7] < 0.5) for (let j = 0; j < p[S.nChr]; j++) if (p[CHR_OFF + j * CHR_REC + 8] === c[o + 8]) { pk = VEH_CAP + j; po = CHR_OFF + j * CHR_REC; break; }
      this.v1.set(c[o] + ox, c[o + 1], c[o + 2] - oy);
      this.q1.setFromAxisAngle(this.yAxis, c[o + 3]);
      const g = po >= 0 ? f : 1;
      if (po >= 0) {
        this.v0.set(p[po] + pox, p[po + 1], p[po + 2] - poy).lerp(this.v1, g);
        this.q0.setFromAxisAngle(this.yAxis, p[po + 3]).slerp(this.q1, g);
      } else { this.v0.copy(this.v1); this.q0.copy(this.q1); }
      this.m4.compose(this.v0, this.q0, this.one);
      if (hero) { this.heroAt.copy(this.v0); this.heroTurn.copy(this.q0).invert(); }
      for (const m of hero ? [hero.mesh] : [pm!.body, pm!.cut]) if (m) { m.matrix.copy(this.m4); m.matrixWorldNeedsUpdate = true; m.visible = true; }
      // the live row: the rig's matrices, then this skeleton's translations in its own columns
      const row = i * w * 4, src = o + CHR_HEAD, ps = po + CHR_HEAD;
      for (let k = 0; k < ROWS_RIG; k++) live[row + k] = po >= 0 ? p[ps + k] + (c[src + k] - p[ps + k]) * g : c[src + k];
      if (skel > 0) {
        const col = row + (NB * 3 + (skel - 1) * NB) * 4;
        for (let k = 0; k < NB * 4; k++) live[col + k] = po >= 0 ? p[ps + ROWS_RIG + k] + (c[src + ROWS_RIG + k] - p[ps + ROWS_RIG + k]) * g : c[src + ROWS_RIG + k];
      }
      // the record: placed at the origin unturned; the clip is the live row (a skeleton's rows sit `frames` apart)
      const t = (PED_AT + i * 6) * 4, clip = i + skel * this.frames;
      r.fill(0, t, t + 8);
      r[t + 8] = clip; r[t + 9] = 1; r[t + 10] = 0; r[t + 11] = 0;
      r[t + 12] = clip; r[t + 15] = -1e6;
      if (c[o + 9] > 1.5) {
        // (a jacked car's driver or a rider thrown off an okada: the look the street drew them in, from their vehicle)
        const lk = this.ownLook(c[o + 8], c[o + 10], c[o + 11], c[o + 12] > 0.5, c[o + 13] > 0.5, c[o + 14]);
        r[t + 13] = lk[0]; r[t + 14] = lk[1];
        r.set(lk.subarray(2, 10), t + 16);
      } else if (c[o + 9] > 0.5) {
        // (someone taken from the street: their own look, carried in the record)
        r[t + 13] = c[o + 10]; r[t + 14] = c[o + 11] || 1;
        r.set(c.subarray(o + 12, o + 20), t + 16);
      } else {
        const look = pm ? pm.look : this.heroLook;
        r[t + 13] = look[1]; r[t + 14] = look[2] || 1;
        r.set(look.subarray(4, 12), t + 16);
      }
      // (in a car, the car's; astride a bicycle or a quad, his shape and no patch of his own)
      if (sh && !(c[o + 6] === 3 && inCar)) {
        const s = sh.someone(i, variant, hero ? hero.mesh : null, c[o + 6] === 1 || c[o + 6] === 2, r[t + 14]);
        if (c[o + 6] === 3) s.patch = false;
        sh.put(SHADE_PEOPLE_AT + i, s, this.m4, p, pk, c, VEH_CAP + i, g);
      }
      dirty = true;
    }
    for (const [k, pm] of this.ped) if (!this.seen.has(k)) { pm.body.visible = false; if (pm.cut) pm.cut.visible = false; }
    if (this.hero) this.hero.mesh.visible = heroSeen;
    // (how much he sweats and how wet his top is, for his material: two numbers, as the newest snapshot has them)
    heroSweatUniform.value.set(c[S.sweat], c[S.wet]);
    // (and how closed his hands are round what they hold)
    heroGripUniform.value.set(p[S.grips] + (c[S.grips] - p[S.grips]) * f, p[S.grips + 1] + (c[S.grips + 1] - p[S.grips + 1]) * f);
    if (heroSeen) this.pickPools();
    if (heroSeen && this.hero!.model.loose) this.heroWind(p[S.time] + (c[S.time] - p[S.time]) * f);
    else this.heroWasT = 0;
    if (this.drawLoads(p, c, f)) dirty = true;
    this.drawHelmets(p, c, f);
    if (this.drawCameOff(p, c, f)) dirty = true;
    sh?.end();
    if (dirty) { this.recTex.needsUpdate = true; this.liveTex.needsUpdate = true; }
    this.drawLoose(p, c, f);
  }

  /** The look of someone of the game's own, made once a person (by their slot) from the vehicle they came out of: a
   *  jacked car's driver as the street drew them at its wheel (src/npc/driver.ts driverLook, from its paint, model and
   *  their sex), or an okada's rider (wasm/accra-phys traffic.rs throw_rider) in the rider's shirt (the bike's paint's
   *  hue, as materials.ts tints part 17), trousers and skin (its model's parts 18 and 16), plain, no cap: the same one
   *  who rode it */
  private ownLook(k: number, paint: number, model: number, woman: boolean, rider: boolean, bike: number): Float32Array {
    const key = `${paint}|${model}|${woman}|${rider}|${bike}`;
    let o = this.own.get(k);
    if (o && o.key === key) return o.look;
    const tint = paint || PAINT[bike % PAINT.length];
    const look = driverLook(tint, model, woman);
    if (rider) {
      const h = (tint * 0.000137 - Math.floor(tint * 0.000137)) * 6.2832;
      look[2] = pack(...([0, 2.1, 4.2].map((d) => (0.42 + 0.38 * Math.cos(h + d)) ** 2) as [number, number, number]));
      const col = this.bikeColours(model);
      if (col) { look[3] = col[1]; look[6] = col[0]; }
      // (plain: no print, no garment over the tee, no cap)
      look[0] -= (look[0] % 4194304) - (look[0] % 131072);
      if (Math.floor(look[0] / 2048) % 2 === 1) look[0] -= 2048;
      look[7] %= 1024;
    }
    o = { key, look };
    this.own.set(k, o);
    return look;
  }
  private readonly own = new Map<number, { key: string; look: Float32Array }>();

  /** an okada model's rider's skin and trousers as a person's packed cloth colours (the vertices' own, which the vehicles'
   *  shader squares: the people's packing is their square root, the same bytes), worked out once a model */
  private bikeColours(model: number): [number, number] | null {
    if (this.bikeCol.has(model)) return this.bikeCol.get(model)!;
    const g = this.kit.veh?.game(model);
    const pm = g?.getAttribute('aPM'), col = g?.getAttribute('aCol');
    let out: [number, number] | null = null;
    if (pm && col) {
      const sum = [[0, 0, 0, 0], [0, 0, 0, 0]];
      for (let v = 0; v < pm.count; v++) {
        const part = pm.getX(v) & 31, j = part === P_SKIN ? 0 : part === P_TROUSERS ? 1 : -1;
        if (j < 0) continue;
        sum[j][0] += col.getX(v); sum[j][1] += col.getY(v); sum[j][2] += col.getZ(v); sum[j][3]++;
      }
      if (sum[0][3] && sum[1][3]) {
        const b = (s: number[]) => s.slice(0, 3).reduce((a, x) => a * 256 + Math.round((x / s[3]) * 255), 0);
        out = [b(sum[0]), b(sum[1])];
      }
    }
    this.bikeCol.set(model, out);
    return out;
  }
  private readonly bikeCol = new Map<number, [number, number] | null>();

  /** The helmets off riders' heads (props.rs KIND_HELMET): each its bike model's helmet triangles alone (made once a
   *  model, over the same vertices) under the bike's record, placed by its body about the helmet's middle */
  private drawHelmets(p: Float32Array, c: Float32Array, f: number): void {
    const n = c[S.nBox], ox = c[S.ox], oy = c[S.oy], pox = p[S.ox], poy = p[S.oy];
    let j = 0;
    for (let i = 0; i < n && j < HELMETS; i++) {
      const o = BOX_OFF + i * BOX_REC;
      if (c[o + 7] !== KIND_HELMET) continue;
      const bike = c[o + 8], model = c[o + 9], id = c[o + 10];
      const h = this.partOf(model, PART.helmet);
      const g = this.kit.veh?.game(model);
      if (!h || !g || !this.vehMat) continue;
      // (over the bike's record: made once a model and slot)
      const gk = model * 16 + bike;
      let geom = this.helmetGeom.get(gk);
      if (!geom) {
        geom = alias(g, VEH_AT + bike * 3);
        geom.setIndex(h.index);
        geom.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 0.5);
        this.helmetGeom.set(gk, geom);
      }
      let m = this.helmet[j];
      if (!m) { m = this.mesh(`helmet${j}`, geom, this.vehMat); this.helmet[j] = m; }
      else if (m.geometry !== geom) m.geometry = geom;
      j++;
      this.v1.set(c[o] + ox, c[o + 1], c[o + 2] - oy);
      this.q1.set(c[o + 3], c[o + 4], c[o + 5], c[o + 6]);
      let q = -1;
      for (let i2 = 0; i2 < p[S.nBox]; i2++) { const o2 = BOX_OFF + i2 * BOX_REC; if (p[o2 + 7] === KIND_HELMET && p[o2 + 10] === id) { q = o2; break; } }
      if (q >= 0) {
        this.v0.set(p[q] + pox, p[q + 1], p[q + 2] - poy).lerp(this.v1, f);
        this.q0.set(p[q + 3], p[q + 4], p[q + 5], p[q + 6]).slerp(this.q1, f);
      } else { this.v0.copy(this.v1); this.q0.copy(this.q1); }
      m.matrix.compose(this.v0, this.q0, this.one).multiply(h.centre);
      m.matrixWorldNeedsUpdate = true;
      m.visible = true;
    }
    for (let i = j; i < HELMETS; i++) { const m = this.helmet[i]; if (m) m.visible = false; }
  }
  private readonly helmet: (THREE.Mesh | null)[] = new Array(HELMETS).fill(null);
  private readonly helmetGeom = new Map<number, THREE.InstancedBufferGeometry>();

  /** what comes off a model, as its triangles alone over the model's vertices, and the move that puts the middle it is turned about at the origin; null where it has none (or the kernel
   *  that takes it apart is still to come, which is asked for when the game starts). `what`: wasm/accra-cars loose.rs. Once a model and part */
  private partOf(model: number, what: number): { index: THREE.BufferAttribute; centre: THREE.Matrix4 } | null {
    const key = model * 16 + what, had = this.partsOf.get(key); if (had !== undefined) return had;
    if (!loosePart) return null;
    const g = this.kit.veh?.game(model), a = g?.index?.array;
    let out: { index: THREE.BufferAttribute; centre: THREE.Matrix4 } | null = null;
    if (g && a) {
      const wide = a instanceof Uint32Array;
      const r = loosePart(g.getAttribute('position').array as Float32Array, g.getAttribute('aPM').array as Uint8Array, g.getAttribute('aCol').array as Uint8Array,
        wide ? NO16 : a as Uint16Array, wide ? a : NO32, what);
      if (r.length > 3) {
        const m = new Float32Array(r.buffer, r.byteOffset, 3), lid = what - PART.lid, mids = this.kit.veh!.lidMid;
        if (lid === 0 || lid === 1) m.set(mids.subarray(model * 6 + lid * 3, model * 6 + lid * 3 + 3));
        out = { index: new THREE.BufferAttribute(wide ? r.slice(3) : Uint16Array.from(r.subarray(3)), 1), centre: new THREE.Matrix4().makeTranslation(-m[0], -m[1], -m[2]) };
      }
    }
    this.partsOf.set(key, out);
    return out;
  }
  private readonly partsOf = new Map<number, { index: THREE.BufferAttribute; centre: THREE.Matrix4 } | null>();

  /** What came off the vehicles (wasm/accra-phys lids.rs, health.rs): mirrors, wheels, bonnets and boots, each its vehicle's own triangles under a record of its own (its vehicle's as it
   *  was when it came off, its paint and wear with it, its doors shut and its wheels whole: the program leaves it out where its vehicle has lost it), placed by its body. Whether a record
   *  changed */
  private drawCameOff(p: Float32Array, c: Float32Array, f: number): boolean {
    const n = c[S.nBox], on = this.cameOff, r = this.rec;
    let fresh = false;
    for (const m of on) if (m) m.seen = false;
    for (let i = 0; i < n; i++) {
      const o = BOX_OFF + i * BOX_REC, kind = c[o + 7];
      if (kind < LOOSE.mirror || kind > LOOSE.lid) continue;
      const slot = c[o + 8], model = c[o + 9], which = c[o + 11], what = (kind === LOOSE.mirror ? PART.mirror : kind === LOOSE.wheel ? PART.wheel : PART.lid) + which, key = (model * 64 + slot) * 16 + what;
      let j = on.findIndex((m) => m?.key === key);
      if (j < 0) {
        const part = this.partOf(model, what), g = this.kit.veh?.game(model); j = on.indexOf(null);
        if (!part || !g || !this.vehMat || j < 0) continue;
        const at = LOOSE_AT + j * 3, geom = alias(g, at), from = (VEH_AT + slot * 3) * 4, to = at * 4, w = (WEAR_AT + slot * 2) * 4, mine = (WEAR_AT + ((LOOSE_AT - VEH_AT) / 3 + j) * 2) * 4;
        geom.setIndex(part.index); geom.boundingSphere = new THREE.Sphere(new THREE.Vector3(), kind === LOOSE.lid ? 1.6 : kind === LOOSE.wheel ? 0.8 : 0.5);
        r.copyWithin(to, from, from + 12); r[to + 9] = model * 8 + (Math.floor(r[to + 9]) & 2); r[to + 10] = 2000.5; r[to + 11] = 0;
        r.copyWithin(mine, w, w + 8); r[mine + 6] = r[mine + 7] = 0; fresh = true;
        on[j] = { key, seen: true, mesh: this.mesh(`cameoff${j}`, geom, this.vehMat), centre: part.centre };
      }
      const m = on[j]!; m.seen = true;
      this.v1.set(c[o] + c[S.ox], c[o + 1], c[o + 2] - c[S.oy]); this.q1.set(c[o + 3], c[o + 4], c[o + 5], c[o + 6]);
      let q = -1;
      for (let k = 0; k < p[S.nBox]; k++) { const o2 = BOX_OFF + k * BOX_REC; if (p[o2 + 7] === kind && p[o2 + 8] === slot && p[o2 + 9] === model && p[o2 + 11] === which) { q = o2; break; } }
      if (q >= 0) {
        this.v0.set(p[q] + p[S.ox], p[q + 1], p[q + 2] - p[S.oy]).lerp(this.v1, f);
        this.q0.set(p[q + 3], p[q + 4], p[q + 5], p[q + 6]).slerp(this.q1, f);
      } else { this.v0.copy(this.v1); this.q0.copy(this.q1); }
      m.mesh.matrix.compose(this.v0, this.q0, this.one).multiply(m.centre);
      m.mesh.matrixWorldNeedsUpdate = true;
    }
    for (let j = 0; j < on.length; j++) { const m = on[j]; if (m && !m.seen) { for (const k in m.mesh.geometry.attributes) if (k !== 'aStart') m.mesh.geometry.deleteAttribute(k); m.mesh.geometry.setIndex(null); this.drop(m.mesh, null); on[j] = null; } }
    return fresh;
  }
  private readonly cameOff: ({ key: number; seen: boolean; mesh: THREE.Mesh; centre: THREE.Matrix4 } | null)[] = new Array(LOOSE_MAX).fill(null);
  /** the glass out of a mirror as it goes: where (three.js world) */
  mirrorBroke(x: number, y: number, z: number): void {
    const s = this.shards; if (!s) return;
    for (let k = 0; k < 9; k++) s.add(x, y, z, (s.random() - 0.5) * 3, 0.8 + s.random() * 1.6, (s.random() - 0.5) * 3, y - 0.95, SHARD_GLASS);
  }

  /** The head loads knocked off people (wasm/accra-phys traffic.rs drop_loads), each drawn with its person's own model
   *  under an index of its load's triangles alone, so only those few dozen vertices are run: the head bone's row
   *  turns and places the load where its body is (the record and the mesh at the body's centre). Its look is its
   *  person's, taken when it falls. True when any was drawn. */
  private drawLoads(p: Float32Array, c: Float32Array, f: number): boolean {
    const n = c[S.nBox], ox = c[S.ox], oy = c[S.oy], pox = p[S.ox], poy = p[S.oy], r = this.rec, live = this.live, w = this.width;
    let j = 0, nth = -1;
    this.droppedSeen.clear();
    for (let i = 0; i < n && j < LOADS; i++) {
      const o = BOX_OFF + i * BOX_REC;
      if (c[o + 7] !== KIND_LOAD) continue;
      nth++;
      const slot = c[o + 8], variant = c[o + 9], id = c[o + 10], skel = c[o + 11];
      this.droppedSeen.add(id);
      let d = this.dropped.get(id);
      if (!d) {
        // (the person it fell from is in this snapshot: it fell this step)
        d = { look: 0, look2: 1, cloth: new Float32Array(8) };
        // (only someone taken off the street carries their street look in the record: a jacked driver's or a thrown
        // rider's (9 above 1.5) is their vehicle's paint and model, and the model's number as the look's height drew
        // the load ten to forty times its size: a white "bag" the size of a car, 7 Nov 2026)
        let po = -1;
        for (let k = 0; k < c[S.nChr]; k++) {
          const q = CHR_OFF + k * CHR_REC;
          if (c[q + 8] === slot && c[q + 9] > 0.5 && c[q + 9] < 1.5) { po = q; break; }
        }
        if (po >= 0) { d.look = c[po + 10]; d.look2 = c[po + 11] || 1; d.cloth.set(c.subarray(po + 12, po + 20)); }
        else {
          // (one the street let go, of nobody of the game's: the look of whoever of the street is nearest where it fell)
          const l = slot < 0 ? this.lookNear(variant, c[o] + ox, c[o + 2] - oy) : this.lookOf(variant);
          d.look = l[1]; d.look2 = l[2] || 1; d.cloth.set(l.subarray(4, 12));
        }
        d.look = (d.look | LOOK_LOAD) >>> 0;
        // (a person's height, whatever came: a child's to a tall adult's)
        d.look2 = Math.min(1.3, Math.max(0.5, d.look2));
        this.dropped.set(id, d);
      }
      const k = CHR_CAP + j;
      const m = this.loadMeshFor(j, variant);
      if (!m) continue;
      j++;
      // where it is: the same body in the previous snapshot (by its number), else where it is now
      this.v1.set(c[o] + ox, c[o + 1], c[o + 2] - oy);
      this.q1.set(c[o + 3], c[o + 4], c[o + 5], c[o + 6]);
      let q = -1, was = -1;
      for (let i2 = 0; i2 < p[S.nBox]; i2++) { const o2 = BOX_OFF + i2 * BOX_REC; if (p[o2 + 7] !== KIND_LOAD) continue; was++; if (p[o2 + 10] === id) { q = o2; break; } }
      if (q >= 0) {
        this.v0.set(p[q] + pox, p[q + 1], p[q + 2] - poy).lerp(this.v1, f);
        this.q0.set(p[q + 3], p[q + 4], p[q + 5], p[q + 6]).slerp(this.q1, f);
      } else { this.v0.copy(this.v1); this.q0.copy(this.q1); }
      m.matrix.makeTranslation(this.v0.x, this.v0.y, this.v0.z);
      m.matrixWorldNeedsUpdate = true;
      m.visible = true;
      // the head bone's row: the load's rest centre turned by its body, about the mesh's origin (its body's centre)
      const e = this.rot.makeRotationFromQuaternion(this.q0).elements, b = this.loadBox, bo = variant * 6;
      const cx = b[bo], cy = b[bo + 1], cz = b[bo + 2];
      const tx = -(e[0] * cx + e[4] * cy + e[8] * cz), ty = -(e[1] * cx + e[5] * cy + e[9] * cz), tz = -(e[2] * cx + e[6] * cy + e[10] * cz);
      const row = k * w * 4, h = row + HEAD * 12;
      live[h] = e[0]; live[h + 1] = e[4]; live[h + 2] = e[8]; live[h + 3] = tx;
      live[h + 4] = e[1]; live[h + 5] = e[5]; live[h + 6] = e[9]; live[h + 7] = ty;
      live[h + 8] = e[2]; live[h + 9] = e[6]; live[h + 10] = e[10]; live[h + 11] = tz;
      if (skel > 0) { const t = row + (NB * 3 + (skel - 1) * NB + HEAD) * 4; live[t] = tx; live[t + 1] = ty; live[t + 2] = tz; live[t + 3] = 0; }
      // its record, as a person's: at the origin, unturned, the live row its clip
      const t = (PED_AT + k * 6) * 4, clip = k + skel * this.frames;
      r.fill(0, t, t + 8);
      r[t + 8] = clip; r[t + 9] = 1; r[t + 10] = 0; r[t + 11] = 0;
      r[t + 12] = clip; r[t + 13] = d.look; r[t + 14] = d.look2; r[t + 15] = -1e6;
      r.set(d.cloth, t + 16);
      if (this.shade && nth < SHADE_LOADS) this.shade.put(SHADE_LOADS_AT + j - 1, this.shade.load(m, this.loadLevel), m.matrix, p, q >= 0 && was < SHADE_LOADS ? SHADE_LOADS_AT + was : -1, c, SHADE_LOADS_AT + nth, f);
    }
    for (let i = j; i < LOADS; i++) { const m = this.loadMesh[i]; if (m) m.visible = false; }
    if (this.dropped.size > this.droppedSeen.size) for (const id of this.dropped.keys()) if (!this.droppedSeen.has(id)) this.dropped.delete(id);
    return j > 0;
  }

  /** the level of its person's the last load asked for is drawn at */
  private loadLevel = 0;
  /** the mesh drawing load `j` (record CHR_CAP + j) of variant `variant`: its person's nearest level, its load's
   *  triangles alone (made once a variant and kept: the alias shares the street's vertex buffers, which disposing it
   *  would release) */
  private loadMeshFor(j: number, variant: number): THREE.Mesh | null {
    const kit = this.kit, ppl = kit.ppl;
    const levels = ppl?.lods[variant];
    if (!ppl || !kit.person || !levels) return null;
    const level = levels[3] ? 3 : levels[0] ? 0 : levels[1] ? 1 : 2;
    const g = levels[level];
    if (!g || !g.index) return null;
    const key = (variant * LOADS + j) * 4 + level;
    let geom = this.loadGeom.get(key);
    if (geom === undefined) {
      let ix = this.loadIdx.get(variant * 4 + level);
      if (ix === undefined) {
        const ra = g.attributes.aRA.array as Uint8Array, hair = g.attributes.aHair.array as Uint16Array, idx = g.index.array as ArrayLike<number>;
        const on = (i: number) => ra[i * 4 + 2] === LOAD_BIT && !hairData(hair[i]);
        const keep: number[] = [];
        for (let t = 0; t + 2 < idx.length; t += 3) if (on(idx[t]) && on(idx[t + 1]) && on(idx[t + 2])) keep.push(idx[t], idx[t + 1], idx[t + 2]);
        ix = keep.length ? new THREE.BufferAttribute(new Uint16Array(keep), 1) : null;
        this.loadIdx.set(variant * 4 + level, ix);
      }
      geom = ix ? alias(g, PED_AT + (CHR_CAP + j) * 6) : null;
      if (geom && ix) { geom.setIndex(ix); geom.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 0.6); }
      this.loadGeom.set(key, geom);
    }
    if (!geom) return null;
    this.loadLevel = level;
    const ml = level, mk = `${ml}false`;
    let mat = this.pedMat.get(mk);
    if (!mat) { mat = kit.person(this.u, this.liveTex, ml, false); this.pedMat.set(mk, mat); }
    let m = this.loadMesh[j];
    if (!m) { m = this.mesh(`load${j}`, geom, mat); this.loadMesh[j] = m; }
    else if (m.geometry !== geom) m.geometry = geom;
    return m;
  }

  /** the furniture knocked loose: its own model (its renderer's), placed by its body, its base under the body's centre */
  private drawLoose(p: Float32Array, c: Float32Array, f: number): void {
    this.looseN.clear();
    const n = c[S.nBox], ox = c[S.ox], oy = c[S.oy], pox = p[S.ox], poy = p[S.oy];
    for (let i = 0; i < n; i++) {
      const o = BOX_OFF + i * BOX_REC, kind = c[o + 7];
      if (kind < 10) continue;
      // (a crash's pieces, each its own mesh, are one batch of them: src/destruct/pieces.ts)
      // (a tree's variant is its model, and 128 where it stood in a flowering tone: src/gen/collide.ts trunks())
      const type = kind - 10, variant = c[o + 9];
      const key = type === DEBRIS && variant >= 64 ? DEBRIS * 512 + 64 : type * 512 + variant;
      let m = this.loose.get(key);
      if (m === undefined) {
        m = this.debris(type, variant, 16);
        // (every part of it on the layer street life draws on)
        if (m) { m.traverse((x) => x.layers.set(this.layer)); this.scene.add(m); }
        this.loose.set(key, m);
      }
      const k = this.looseN.get(key) ?? 0;
      if (!m || k >= ((m.userData as { cap?: number }).cap ?? 16)) continue;
      this.looseN.set(key, k + 1);
      this.v1.set(c[o] + ox, c[o + 1], c[o + 2] - oy);
      this.q1.set(c[o + 3], c[o + 4], c[o + 5], c[o + 6]);
      // (the same body in the previous snapshot when it is there, as the bodies keep their order)
      if (i < p[S.nBox] && p[o + 7] === kind) {
        this.v0.set(p[o] + pox, p[o + 1], p[o + 2] - poy).lerp(this.v1, f);
        this.q0.set(p[o + 3], p[o + 4], p[o + 5], p[o + 6]).slerp(this.q1, f);
      } else { this.v0.copy(this.v1); this.q0.copy(this.q1); }
      this.m4.compose(this.v0, this.q0, this.one).multiply(this.lift.makeTranslation(0, -c[o + 10], 0));
      const place = (m.userData as Partial<DebrisPlacer>).place;
      if (place) place(k, this.v0.set(0, 0, 0).applyMatrix4(this.m4), this.q0, c, o);
      else (m as THREE.InstancedMesh).setMatrixAt(k, this.m4);
    }
    for (const [key, m] of this.loose) {
      if (!m) continue;
      const k = this.looseN.get(key) ?? 0, u = m.userData as Partial<DebrisPlacer>;
      m.visible = k > 0;
      if (u.count) u.count(k);
      else { const im = m as THREE.InstancedMesh; im.count = k; im.instanceMatrix.needsUpdate = k > 0; }
    }
  }

  /** a vehicle model's own vertices, normals (as floats), triangles and wheel vertices, for its damage in the worker */
  baseOf(model: number): { pos: Float32Array; nrm: Float32Array; idx: Uint32Array; wheel: Uint8Array } | null {
    const g = this.kit.veh?.game(model) ?? null;
    if (!g || !g.index) return null;
    // (and after them its inside's, the light form's and the full one's where it is here: a door pushed in takes its card with it)
    const all = [g, this.kit.veh!.inside[model], this.whole?.model === model ? this.whole.has?.geom ?? null : null], of = all.map((x) => x?.getAttribute('position').count ?? 0) as [number, number, number];
    this.bases.set(model, of);
    const n = of[0] + of[1] + of[2], pos = new Float32Array(n * 3), nrm = new Float32Array(n * 3), wheel = new Uint8Array(n), idx = new Uint32Array(all.reduce((s, x) => s + (x?.index?.count ?? 0), 0));
    let v = 0, c = 0;
    for (const x of all) {
      if (!x?.index) continue;
      const P = x.getAttribute('position') as THREE.BufferAttribute, N = x.getAttribute('normal') as THREE.BufferAttribute, M = x.getAttribute('aPM') as THREE.BufferAttribute, first = v;
      for (const k of x.index.array) idx[c++] = k + first;
      for (let i = 0; i < P.count; i++, v++) {
        pos[3 * v] = P.getX(i); pos[3 * v + 1] = P.getY(i); pos[3 * v + 2] = P.getZ(i);
        nrm[3 * v] = N.getX(i); nrm[3 * v + 1] = N.getY(i); nrm[3 * v + 2] = N.getZ(i);
        // (each vertex's part byte: its part, 128 a wheel's: wasm/accra-phys damage.rs)
        wheel[v] = M ? M.getX(i) : 0;
      }
    }
    return { pos, nrm, idx, wheel };
  }

  /** where a broken lamp's or window's shards go (src/game/shards.ts) */
  shards: Shards | null = null;

  /** a vehicle's dented vertices and normals (wasm/accra-phys damage.rs) into its own copy of its model, and what of
   *  its lamps and windows is broken */

  /** the vehicle in `slot` knocked at (x, y, z) (three.js world) by `dv` m/s: at either end, that bumper's half drops,
   *  further the harder it was, and comes off from 9 m/s; it stays so while the vehicle is the game's */
  knock(slot: number, x: number, y: number, z: number, dv: number): void {
    const vm = this.veh.get(slot);
    if (!vm || slot >= PANEL_CAP) return;
    const p = this.v0.set(x, y, z).applyMatrix4(this.inv.copy(vm.body.matrix).invert());
    const half = this.kit.veh?.half[vm.model] ?? 2;
    if (Math.abs(p.x) < half - 0.9) return;
    const j = slot * 16 + 12 + (p.x > 0 ? 0 : 2) + (p.z > 0 ? 1 : 0);
    this.panels[j] = Math.max(this.panels[j], dv >= 9 ? 2 : Math.min(1, (dv - 3) / 6));
  }

  private shutPanels(slot: number): void {
    if (slot >= PANEL_CAP) return;
    this.panels.fill(0, slot * 16, slot * 16 + 16);
  }

  dent(slot: number, model: number, pos: Float32Array, nrm: Float32Array, broken?: Uint8Array): void {
    const vm = this.veh.get(slot);
    if (!vm || vm.model !== model) return;
    const g = vm.body.geometry as THREE.InstancedBufferGeometry;
    // (the body's own, and its inside's after them: baseOf)
    vm.last = [pos, nrm]; this.dentInside(vm);
    const nb = (this.bases.get(model)?.[0] ?? pos.length / 3) * 3;
    pos = pos.subarray(0, nb); nrm = nrm.subarray(0, nb); broken = broken?.subarray(0, nb / 3);
    if (!vm.dented) {
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
      vm.dented = true;
      // (its own copy of its model's vertices on the GPU from now on, until it goes; the panes, over the same vertices,
      // follow the body)
      memory.add('game', pos.byteLength + nrm.byteLength);
      vm.bytes = pos.byteLength + nrm.byteLength;
      if (vm.glass) for (const k of ['position', 'normal']) vm.glass.geometry.setAttribute(k, g.getAttribute(k));
    } else {
      const P = g.getAttribute('position') as THREE.BufferAttribute, N = g.getAttribute('normal') as THREE.BufferAttribute;
      if (P.array.length !== pos.length) return;
      (P.array as Float32Array).set(pos); P.needsUpdate = true;
      (N.array as Float32Array).set(nrm); N.needsUpdate = true;
    }
    if (broken && broken.length === pos.length / 3) this.breakParts(vm, broken);
    this.lidsLaid(vm, slot);
  }

  /** Lamps and windows newly broken: a lamp's lens drawn as the dark hollow behind it, unlit (the car's own copy of its
   *  parts says closed glass there, dark and glossy, and of its atlas places none: a converted car's lamp takes its look
   *  from its texture or its material's row whatever its part); a window's glass left out of the body's and the panes'
   *  triangles; their shards thrown (at most 40 a dent) from the broken triangles, outwards and on with the car */
  private breakParts(vm: VehMesh, b: Uint8Array): void {
    const was = vm.broken;
    let lamps = false, glass = false;
    for (let i = 0; i < b.length; i++) if (b[i] && !(was && was[i])) { if (b[i] === 1) lamps = true; else glass = true; }
    if (!lamps && !glass) return;
    const g = vm.body.geometry as THREE.InstancedBufferGeometry;
    const pm = (vm.parts ?? g.getAttribute('aPM')) as THREE.BufferAttribute;
    const kinds = new Uint8Array(b.length);
    for (let i = 0; i < b.length; i++) if (b[i] && !(was && was[i])) {
      const p = pm.getX(i) & 31;
      kinds[i] = b[i] === 2 ? 1 + SHARD_GLASS : 1 + (p === 8 ? SHARD_TAIL : p === 4 ? SHARD_SIGNAL : SHARD_HEAD);
    }
    if (lamps) {
      if (!vm.parts) {
        vm.parts = new THREE.BufferAttribute(new Uint8Array(pm.array as Uint8Array), 2);
        g.setAttribute('aPM', vm.parts);
        const uv = g.getAttribute('aUv') as THREE.BufferAttribute | undefined;
        if (uv) g.setAttribute('aUv', new THREE.BufferAttribute((uv.array as Uint16Array).slice(), 2, uv.normalized));
        const bytes = vm.parts.array.byteLength + (uv ? uv.array.byteLength : 0);
        memory.add('game', bytes);
        vm.bytes += bytes;
      }
      const a = vm.parts.array as Uint8Array;
      const uv = g.getAttribute('aUv') as THREE.BufferAttribute | undefined, u = uv?.array as Uint16Array | undefined;
      for (let i = 0; i < b.length; i++) if (b[i] === 1) {
        a[2 * i] = (a[2 * i] & ~31) | 3;
        if (u) u[2 * i] = u[2 * i + 1] = 0;
      }
      vm.parts.needsUpdate = true;
      if (uv) uv.needsUpdate = true;
    }
    // the shards: from the newly broken triangles (the body's and the panes'), a few each, outwards along the
    // triangle's face and on with the car
    const P = g.getAttribute('position') as THREE.BufferAttribute;
    const m = vm.body.matrix, sh = this.shards;
    const fwd = this.v0.set(1, 0, 0).transformDirection(m).multiplyScalar(vm.speed * 0.6);
    const ground = m.elements[13];
    let thrown = 0;
    const a = new THREE.Vector3(), e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), n = new THREE.Vector3(), w = new THREE.Vector3();
    const out = new THREE.Vector3();
    for (const mesh of [vm.body, vm.glass]) {
      if (!mesh) continue;
      const idx = mesh.geometry.index;
      if (!idx) continue;
      const src = idx.array, keep: number[] = [];
      for (let t = 0; t + 2 < src.length; t += 3) {
        const i0 = src[t], i1 = src[t + 1], i2 = src[t + 2];
        const k = kinds[i0] || kinds[i1] || kinds[i2];
        if (k && sh && thrown < 40 && sh.random() < 0.5) {
          a.set(P.getX(i0) + P.getX(i1) + P.getX(i2), P.getY(i0) + P.getY(i1) + P.getY(i2), P.getZ(i0) + P.getZ(i1) + P.getZ(i2)).multiplyScalar(1 / 3);
          e1.set(P.getX(i1) - P.getX(i0), P.getY(i1) - P.getY(i0), P.getZ(i1) - P.getZ(i0));
          e2.set(P.getX(i2) - P.getX(i0), P.getY(i2) - P.getY(i0), P.getZ(i2) - P.getZ(i0));
          n.crossVectors(e1, e2).normalize().transformDirection(m);
          // (outwards from the car's middle: a triangle's winding does not say which way its face is)
          w.copy(a).applyMatrix4(m);
          const s = 0.8 + 1.8 * sh.random();
          if (n.dot(out.set(w.x - m.elements[12], 0, w.z - m.elements[14])) < 0) n.negate();
          sh.add(w.x, w.y, w.z, fwd.x + n.x * s + (sh.random() - 0.5), 0.6 + n.y * s + sh.random(), fwd.z + n.z * s + (sh.random() - 0.5), ground, k - 1);
          thrown++;
        }
        // (broken glass's triangles left out)
        if (!(b[i0] === 2 || b[i1] === 2 || b[i2] === 2)) keep.push(i0, i1, i2);
      }
      if (glass && keep.length < src.length) mesh.geometry.setIndex(new THREE.BufferAttribute(src instanceof Uint32Array ? new Uint32Array(keep) : new Uint16Array(keep), 1));
    }
    vm.broken = b;
  }

  get drawn(): number { return this.veh.size + this.ped.size; }

  /** The game's vehicles as boxes on the ground, for the grass they press (src/render/grassPress.ts PRESS_BOX): each
   *  one drawn, its middle (three x, y, z), the way its length points (x, z: its model's x axis, as the street's
   *  records turn it), half its length and its width; at most `cap`, the number written */
  pressBoxes(out: Float32Array, cap: number): number {
    const v = this.kit.veh;
    if (!v) return 0;
    let n = 0;
    for (const vm of this.veh.values()) {
      if (n >= cap || !vm.body.visible) continue;
      const e = vm.body.matrix.elements, o = n * 8;
      out[o] = e[12]; out[o + 1] = e[13]; out[o + 2] = e[14];
      out[o + 3] = e[0]; out[o + 4] = e[2];
      out[o + 5] = v.half[vm.model]; out[o + 6] = v.halfW[vm.model]; out[o + 7] = 0;
      n++;
    }
    return n;
  }
}
