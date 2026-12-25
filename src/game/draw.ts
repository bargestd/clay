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
import type { LifeKit } from '../npc/life';
import type { LifeUniforms } from '../npc/materials';
import { B, H, PANEL_AT, PANEL_CAP, PED_LEVELS, TEX_W } from '../npc/layout';
import { BOX_OFF, BOX_REC, CHR_CAP, CHR_HEAD, CHR_OFF, CHR_REC, DEBRIS, ROLE_BOAT, S, SHADE_LOADS, SHADE_OFF, SHADE_REC, V, VEH_CAP, VEH_OFF, VEH_REC } from './shared';
import { hash32 } from '../core/hash';
import { driverLook } from '../npc/driver';
import { memory } from '../stream/memory';
import type { CraftLink } from './craftLink';
import { GameShade, SHADE_LOADS_AT, SHADE_PEOPLE_AT } from './shade';
import { SHARD_GLASS, SHARD_HEAD, SHARD_SIGNAL, SHARD_TAIL, type Shards } from './shards';
import { heroGripUniform } from '../npc/heroGrip';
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
const KIND_HELMET = 4, HELMETS = 4, P_SKIN = 16, P_TROUSERS = 18, P_HELMET = 19;
/** the helmet's visor (Kobina's full-face helmet since 7 Nov 2026: blender/npc/helmet.py), part of the helmet and the rider */
const P_VISOR = 26;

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

interface VehMesh { body: THREE.Mesh; glass: THREE.Mesh | null; model: number; dented: boolean; drv: THREE.Mesh[]; sex: number; bytes: number;
  /** an okada's own rider shown (it is part of the model: nobody on it, the model is drawn without) */
  ridden: boolean;
  /** what of its lamps and glass is broken (wasm/accra-phys damage.rs, a byte a vertex), its own copy of its parts once
   *  a lamp has broken, its speed along its way (m/s), for the shards */
  broken: Uint8Array | null; parts: THREE.BufferAttribute | null; speed: number }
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

/** the night light pass, as far as the main character's own lights need it (src/render/lighting/nightLights.ts; the
 *  lighting puts the pass in the scene's userData): on at night, its lights' version, the ones that light a point most */
interface PoolSource {
  enabled: boolean; version: number;
  strongest(x: number, y: number, z: number, n: number, P: Float32Array, D: Float32Array, C: Float32Array): number;
}

export class GameDraw {
  private readonly u: LifeUniforms;
  private readonly rec = new Float32Array(TEX_W * 2 * 4);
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
    this.recTex = new THREE.DataTexture(this.rec, TEX_W, 2, THREE.RGBAFormat, THREE.FloatType);
    this.width = NB * 3 + NB * Math.max(0, skeletons - 1);
    this.live = new Float32Array(this.width * LIVE * 4);
    this.liveTex = new THREE.DataTexture(this.live, this.width, LIVE, THREE.RGBAFormat, THREE.FloatType);
    for (const t of [this.recTex, this.liveTex]) { t.minFilter = t.magFilter = THREE.NearestFilter; t.generateMipmaps = false; t.needsUpdate = true; }
    // the street's sun and clock, the game's records, nothing to blend between (the matrix has the place)
    this.u = { uSun: kit.u.uSun, uLife: { value: this.recTex }, uAlpha: { value: 1 }, uLifeTime: kit.u.uLifeTime };
    this.frames = (kit.ppl?.look as { frames?: number } | undefined)?.frames ?? 2042;
    this.loadBox = loadBoxes(kit);
    if (shadows > 0 && kit.shade) this.shade = new GameShade(kit, scene, layer, shadows, this.u, this.liveTex, this.rec, alias);
  }
  /** the craft among the vehicles, to what draws them (src/game/craftLink.ts) */
  craft: CraftLink | null = null;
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
    const v = { body, glass, model, dented: false, drv: [], sex: -1, bytes: 0, ridden: true, broken: null, parts: null, speed: 0 };
    this.veh.set(slot, v);
    return v;
  }

  /** an okada model's triangles without its own rider (parts 16 to 19: blender/npc/accra_vehicles.py), made once a
   *  model, over the same vertices */
  private riderless(model: number): THREE.BufferAttribute | null {
    const have = this.noRider.get(model);
    if (have !== undefined) return have;
    const g = this.kit.veh?.game(model);
    const pm = g?.getAttribute('aPM'), idx = g?.index;
    let out: THREE.BufferAttribute | null = null;
    if (pm && idx) {
      const a = idx.array, keep: number[] = [];
      const rider = (v: number) => { const p = pm.getX(v) & 31; return (p >= 16 && p <= 19) || p === P_VISOR; };
      for (let t = 0; t + 2 < a.length; t += 3) if (!rider(a[t]) && !rider(a[t + 1]) && !rider(a[t + 2])) keep.push(a[t], a[t + 1], a[t + 2]);
      out = new THREE.BufferAttribute(a instanceof Uint32Array ? new Uint32Array(keep) : new Uint16Array(keep), 1);
    }
    this.noRider.set(model, out);
    return out;
  }
  private readonly noRider = new Map<number, THREE.BufferAttribute | null>();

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
    for (const m of vm.drv) m.visible = false;
    if (vm.bytes) memory.remove('game', vm.bytes);
  }

  private drop(a: THREE.Mesh, b: THREE.Mesh | null): void {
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
        const ix = ridden ? full?.index : this.riderless(model);
        if (ix) { vm.body.geometry.setIndex(ix); vm.ridden = ridden; }
      }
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
      r[t + 8] = c[o + V.paint] || PAINT[slot % PAINT.length];
      r[t + 9] = ((flags & 1) | (c[o + V.street] & 2) | (night ? 4 : 0)) + 8 * model;
      if (slot < PANEL_CAP) {
        // its doors, lids and bumpers (the driver's door's swing worked out here): a slot of panels while any is not shut
        const ps = this.panels, k = slot * 16, at = (PANEL_AT + slot * 4) * 4;
        ps[k] = po >= 0 ? p[po + V.door] + (c[o + V.door] - p[po + V.door]) * f : c[o + V.door];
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
      const h = this.helmetOf(model);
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

  /** an okada model's helmet: its triangles alone as an index over the model's vertices, and the move that puts its
   *  middle at the origin; null where it has none */
  private helmetOf(model: number): { index: THREE.BufferAttribute; centre: THREE.Matrix4 } | null {
    if (this.helmets.has(model)) return this.helmets.get(model)!;
    const g = this.kit.veh?.game(model);
    const pm = g?.getAttribute('aPM'), pos = g?.getAttribute('position'), idx = g?.index;
    let out: { index: THREE.BufferAttribute; centre: THREE.Matrix4 } | null = null;
    if (g && pm && pos && idx) {
      const a = idx.array, keep: number[] = [];
      const on = (v: number) => { const p = pm.getX(v) & 31; return p === P_HELMET || p === P_VISOR; };
      const mid = new THREE.Vector3(), seen = new Set<number>();
      for (let t = 0; t + 2 < a.length; t += 3) {
        if (!on(a[t]) || !on(a[t + 1]) || !on(a[t + 2])) continue;
        keep.push(a[t], a[t + 1], a[t + 2]);
        for (let e = 0; e < 3; e++) if (!seen.has(a[t + e])) { seen.add(a[t + e]); mid.x += pos.getX(a[t + e]); mid.y += pos.getY(a[t + e]); mid.z += pos.getZ(a[t + e]); }
      }
      if (keep.length) {
        mid.divideScalar(seen.size);
        const index = new THREE.BufferAttribute(a instanceof Uint32Array ? new Uint32Array(keep) : new Uint16Array(keep), 1);
        out = { index, centre: new THREE.Matrix4().makeTranslation(-mid.x, -mid.y, -mid.z) };
      }
    }
    this.helmets.set(model, out);
    return out;
  }
  private readonly helmets = new Map<number, { index: THREE.BufferAttribute; centre: THREE.Matrix4 } | null>();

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
    const P = g.getAttribute('position') as THREE.BufferAttribute, N = g.getAttribute('normal') as THREE.BufferAttribute, M = g.getAttribute('aPM') as THREE.BufferAttribute;
    const n = P.count, pos = new Float32Array(n * 3), nrm = new Float32Array(n * 3), wheel = new Uint8Array(n);
    for (let i = 0; i < n; i++) {
      pos[3 * i] = P.getX(i); pos[3 * i + 1] = P.getY(i); pos[3 * i + 2] = P.getZ(i);
      nrm[3 * i] = N.getX(i); nrm[3 * i + 1] = N.getY(i); nrm[3 * i + 2] = N.getZ(i);
      // (each vertex's part byte: its part, 128 a wheel's: wasm/accra-phys damage.rs)
      wheel[i] = M ? M.getX(i) : 0;
    }
    return { pos, nrm, idx: Uint32Array.from(g.index.array as ArrayLike<number>), wheel };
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
