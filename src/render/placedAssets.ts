// Assets placed in the editor (Clay's asset library: its procedural props, models dropped into its folder, models
// imported in the editor, and the props kit's Accra models), drawn in the game. One of each: every model is made or
// loaded once, and each of its parts is one InstancedMesh per 500 m block holding every placement of it there, so the
// draws follow the number of different models in view, not the number placed, and a block's batch is culled by the
// frustum and by the draw range (Quality.placedAssets, and the model's size) like any chunk. Saved in world.json
// `assets`; with none nothing is loaded, built or drawn. The models and the batches (which placements, their matrices
// and colours, their bounds) are made in the place worker (src/render/assetGeo.ts, src/workers/place.worker.ts): this
// page wraps the arrays in buffers, compiles the programs before anything shows, and draws. Rebuilt when the placements
// change (the editor) or the ground under them does, never per frame. The boats have levels of detail (src/render/levels.ts,
// Quality.assetLods): a batch of them is a draw a level that has any in it.
import * as THREE from 'three';
import { assetStore, type AssetDef } from '../vendor/sculptor/modules/assets/assetRegistry';
import type { AssetFile, AssetPlace } from '../data/worldEdits';
import type { TerrainSampler } from '../gen/terrainSampler';
import { DATA_ROOT } from '../data/manifest';
import { project } from '../data/project';
import { memory } from '../stream/memory';
import { STREETLIGHT_GLSL, streetLightUniforms, type SharedUniforms } from './materials';
import { Kit, L } from './kit/build';
import { catchMaterial, catchPictures, fishMap, isCatch } from './catch';
import { FLOAT_FRAG_PARS, FLOAT_MARK, FLOAT_NORMAL, FLOAT_PARS, FLOAT_VERTEX, buoyLift, buoyOn, craftPaints, craftTextures, kitMaterial, kitTextures } from './kit/material';
import { BUOY_DRAFT, folded, modelOf, placementMatrix, BLOCK, FLOATER, type BatchData, type MatData, type PartData, type Slot, type TemplateData } from './assetGeo';
import { place } from './placeWorker';
import { hash32 } from '../core/hash';
import { DRAWN_UP, isCraft, tilts, type CraftData } from './craft';
import { Levels, sharing, unshare, type Leveled } from './levels';
import { CraftShade } from './craftShade';
import { CANOE_DESIGNS } from './flags/designs';
import type { FlagRec } from './flags/flags';
import { gamePropAt, gamePropBox, gamePropFrame, isGameProp, sendGameProps, type GamePropSinks } from './gameProps';

export { drawnAsset } from './assetGeo';
/** what a model of the library is called */
export const nameOfAsset = (id: string): string => assetStore.get(id)?.name ?? id;

interface Part { geometry: THREE.BufferGeometry; material: THREE.Material; slot: Slot }
interface Template { parts: Part[]; box: THREE.Box3; boxA: number[]; fit: number; bytes: number; lods?: { far: number[]; parts: Part[][] }; hull?: Float32Array; craft?: CraftData; draft?: number }
/** (`mesh`: one of a batch's parts; `levels`: the batch, where it has levels of detail) */
interface Batch { mesh: THREE.InstancedMesh | null; levels: Leveled | null; x: number; z: number; r: number; reach: number }
/** the open boats of a batch as the boats that take on water find them (src/render/shore/boats.ts): what they are, their placements, their
 *  matrices (what is drawn), their buoyancy with its place in the order the place worker has, and each one's hull there (assetGeo.ts
 *  FLOATER; afloat where `rest` is a number), waterlines and flags */
export interface BoatBatch {
  craft: CraftData; ids: string[]; im: THREE.InstancedBufferAttribute; meshes: THREE.InstancedMesh[]; flags: FlagRec[];
  float: { at: number; a: THREE.InstancedBufferAttribute; v: THREE.InstancedBufferAttribute; hulls: Float32Array; rest: Float32Array; wl: THREE.InstancedBufferAttribute } | null;
}

const NONE = new Float32Array(0);
/** a canoe's flags: `F` her poles (craft.ts CraftData.flags), `frame` what she stands in, `h` which she flies */
export const craftFlags = (F: Float32Array, frame: THREE.Matrix4, h: number, float?: FlagRec['float']): FlagRec[] =>
  Array.from({ length: F.length / 5 }, (_, j) => ({ frame, foot: [F[j * 5], F[j * 5 + 1], 0], height: F[j * 5 + 2], diameter: 0.045, finish: 2, fly: F[j * 5 + 3], hoist: F[j * 5 + 4],
    design: CANOE_DESIGNS[((h >>> (j * 5)) & 31) % CANOE_DESIGNS.length], seed: ((h >>> 3) % 97) / 10 + j * 2.1, float }));

/** how far a model is drawn by its size (m): a chair stops at a few hundred metres, a mast is seen as far as the draw
 *  range goes (a thing a few pixels high is not worth its draw) */
const reachOf = (box: THREE.Box3) => (box.isEmpty() ? Infinity : 150 + 70 * box.max.distanceTo(box.min));

export class PlacedAssets {
  readonly group = new THREE.Group();
  /** what each instance of each batch is (for picking: the placement it belongs to) */
  private owners = new Map<THREE.InstancedMesh, string[]>();
  private batches: Batch[] = [];
  private templates = new Map<string, Promise<Template | null>>();
  private pending: AssetPlace[] | null = null;
  private last: AssetPlace[] = [];
  private busy = false;
  private bytes = 0;
  /** the placements drawn, and the batches in range (for the readout) */
  count = 0;
  drawn = 0;

  constructor(private readonly scene: THREE.Scene, private readonly renderer: THREE.WebGLRenderer, private readonly camera: THREE.Camera,
    private readonly terrain: TerrainSampler, private readonly shared: SharedUniforms,
    /** the draw range (m): batches whose block is farther are not drawn; 0 draws none */
    public range: number, private readonly shadows: boolean,
    /** the props kit's textures (Quality.kitTex: 2 all, 1 the colours, 0 its layers' mean colours) */
    private readonly kitTex = 2,
    /** Quality.floodBodies: boats may have holes, and are drawn by a program that cuts them */
    private readonly holes = false,
    /** Quality.assetLods: how many times as far as designed the leaner levels of detail begin (0: the near model everywhere) */
    readonly lods = 0) {
    this.group.name = 'placed_assets';
    this.group.matrixAutoUpdate = false;
    this.look = [lookMaterial(shared, THREE.FrontSide), lookMaterial(shared, THREE.DoubleSide)];
    this.kit = [kitMaterial(shared, THREE.FrontSide, false, false, true), kitMaterial(shared, THREE.DoubleSide, false, false, true)];
    this.kitFloat = [kitMaterial(shared, THREE.FrontSide, true, holes, true), kitMaterial(shared, THREE.DoubleSide, true, holes, true)];
    this.lookFloat = [lookMaterial(shared, THREE.FrontSide, true), lookMaterial(shared, THREE.DoubleSide, true)];
    // the look and kit materials' programs (each side, instanced, in every pass that draws street furniture) are used
    // now, by a triangle of no size each with the real vertex layout, not on the frame the first asset appears
    const tri = folded(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3)), new THREE.Matrix4(), this.look[0]);
    const ktri = new Kit().add(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3)), new THREE.Matrix4(), { layer: L.steel }).done().single!;
    this.warming = warm(scene, [
      ...[...this.look, ...this.lookFloat].map((m) => { const w = new THREE.InstancedMesh(tri, m, 1); w.name = 'props'; return w; }),
      ...[...this.kit, ...this.kitFloat].map((m) => { const w = new THREE.InstancedMesh(ktri, m, 1); w.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array([1, 1, 1]), 3); w.name = 'props'; return w; }),
    ]);
  }
  /** the props kit's material, one-sided and two-sided (src/render/kit/material.ts), and for things afloat */
  private readonly kit: [THREE.MeshStandardMaterial, THREE.MeshStandardMaterial];
  readonly kitFloat: [THREE.MeshStandardMaterial, THREE.MeshStandardMaterial];
  /** the look material afloat (a mooring buoy) */
  private readonly lookFloat: [THREE.MeshStandardMaterial, THREE.MeshStandardMaterial];
  /** the catch's (src/render/catch.ts), made with the first of them; the side of its pictures (px, Quality.fishPictures) */
  private fish: THREE.Material | null = null;
  pictures = 512;
  private warming: () => boolean;
  /** the floating batches' buoyancy attributes, in the order the place worker has their hulls (src/gen/place/buoy.ts),
   *  and the generation of those batches */
  private floats: { a: THREE.InstancedBufferAttribute; v: THREE.InstancedBufferAttribute; w: THREE.InstancedBufferAttribute | null; levels: Leveled | null }[] = [];
  /** the batches with levels of detail (null: none) */
  private levels: Levels | null = null;
  /** the water stands against their sides as it is (Quality.surf 2 and up: src/gen/place/buoy.ts Ridden `w`), not at their still waterline */
  waved = false;
  buoyGen = 0;
  /** how many batches float (the page asks for their buoyancy only when some do) */
  get floating(): number { return this.floats.length; }
  /** the floating batches' hulls' places (x, z a hull, three.js), in the order of their buoyancy */
  hullXZ: Float32Array[] = [];
  /** and which model each of them is, with its placements' matrices, and a boat's inside as a volume (src/render/water/floats.ts) */
  floatBatches: { asset: string; m: Float32Array; hull: Float32Array | null }[] = [];
  /** the placements afloat at the last build, and the height each one's model's origin floats at (its lift on top) */
  private rests = new Map<string, number>();
  /** the boats (with Quality.floodBodies), those with a hole in them (they are drawn afloat even on land), and what is told when
   *  they were built again, when one is dragged and when their buoyancy came */
  boats: BoatBatch[] = [];
  holed: ReadonlySet<string> = new Set();
  boatHook: { built: () => void; dragged: (id: string, m: THREE.Matrix4) => void; rode: () => void; stands: (id: string) => THREE.Matrix4 | null } | null = null;
  /** called after each build (the editor puts the gizmo of what floats at its height), and for the game, which may have one of the boats */
  onBuilt: (() => void) | null = null;
  onPlaced: (() => void) | null = null;
  /** the placements as they are just now, where the game has moved some (src/game/craftLink.ts) */
  now: ((list: AssetPlace[]) => AssetPlace[]) | null = null;
  /** all that were placed, as they were asked for */
  get placed(): readonly AssetPlace[] { return this.last; }
  /** the beached craft's shadows laid flat, where street furniture casts none: `sun` is where it stands (asked a few times a second) */
  private shade: CraftShade | null = null;
  shadeBy(sun: () => THREE.Vector3, upTo: number, lit: () => boolean): void { this.shade ??= new CraftShade(this.shared, sun, this.terrain, upTo, lit); }
  /** they cast shadows */
  get casts(): boolean { return this.shadows; }
  /** where a placement afloat floats at rest (the height of its model's origin, before its lift); undefined: it does
   *  not float (on land, made not to, or not built yet) */
  restOf(id: string): number | undefined { return this.rests.get(id); }
  /** the placement as drawn: afloat, at its height on the water */
  private drawnAs(p: AssetPlace): AssetPlace {
    const r = p.buoyant === false ? undefined : this.rests.get(p.id);
    return r === undefined ? p : { ...p, abs: r };
  }

  /** the floating batches' heave, pitch, roll (and their rates) from the place worker: the arrays swapped in */
  setBuoy(gen: number, r: { a: Float32Array; v: Float32Array; w?: Float32Array }[]): void {
    if (gen !== this.buoyGen || r.length !== this.floats.length) return;
    r.forEach((x, i) => {
      const f = this.floats[i];
      if (x.a.length !== f.a.array.length) return;
      f.a.array = x.a; f.a.needsUpdate = true;
      f.v.array = x.v; f.v.needsUpdate = true;
      if (f.w && x.w) { f.w.array = x.w; f.w.needsUpdate = true; }
      if (f.levels) this.levels!.ride(f.levels, x);
    });
    this.onBuoy?.();
    this.boatHook?.rode();
  }

  /** the canoes' flags as the flag asset's (src/render/flags; Quality.flags on): the canoes are then made without
   *  theirs, and after each build their flags are handed to `onFlags`, riding their hulls' buoyancy (`onBuoy` when it
   *  comes in) */
  flagsOn = false;
  onFlags: ((list: FlagRec[]) => void) | null = null;
  onBuoy: (() => void) | null = null;
  /** the flags themselves, for a canoe the player takes out (src/render/water/driven.ts); and which flags each canoe flies (a number for craftFlags):
   *  by where she lay when first drawn, and the same from then on wherever she is left */
  flagsTo: { setGroup(key: string, list: FlagRec[] | null): void; moved(recs: readonly FlagRec[]): void } | null = null;
  readonly flies = new Map<string, number>();
  /** the game's own props placed from the library (the waste bins, the AC units: src/render/gameProps.ts) go to the
   *  renderers that draw the city's own, not built here */
  gameProps: GamePropSinks | null = null;
  private gameOwn: AssetPlace[] = [];
  /** the one material of every untextured model, one-sided and two-sided: its colour, roughness, metalness and glow
   *  are the vertices' (so a model of many plain materials is one draw) */
  private readonly look: [THREE.MeshStandardMaterial, THREE.MeshStandardMaterial];

  /** the placements to draw (built off the frame, shown when ready; a newer list replaces one still building) */
  set(list: readonly AssetPlace[]): Promise<void> {
    this.pending = [...list];
    return this.kick();
  }

  /** the same placements again (the ground under them changed) */
  rebuild(): void { if (this.last.length) void this.set(this.last); }

  /** a model from this address in place of what `id` was drawn with: made first, shown once it is ready, the old one then let go. False: it
   *  could not be read, and what was there stays */
  async renew(id: string, url: string): Promise<boolean> {
    const old = this.made.get(id), next = await this.make(id, { id, name: id, category: 'Imported', icon: '', kind: 'gltf', tags: [], url });
    if (!next) return false;
    this.templates.set(id, Promise.resolve(next));
    if (!old) return true;
    if (this.last.some((p) => modelOf(p) === id)) await this.set(this.last);
    memory.remove('assets', old.bytes);
    // (the shared materials stay; its own, and the pictures they hold, go with it)
    const shared = new Set<THREE.Material>([...this.kit, ...this.look, ...(this.fish ? [this.fish] : [])]);
    for (const p of old.parts) {
      p.geometry.dispose();
      if (shared.has(p.material)) continue;
      for (const t of Object.values(p.material)) if ((t as THREE.Texture | null)?.isTexture) (t as THREE.Texture).dispose();
      p.material.dispose();
    }
    return true;
  }

  private done: Promise<void> = Promise.resolve();
  private kick(): Promise<void> {
    if (this.busy) return this.done.then(() => this.kick());
    if (!this.pending) return Promise.resolve();
    this.busy = true;
    const list = this.pending;
    this.pending = null;
    this.last = list;
    this.done = this.build(list).catch((e: unknown) => console.error('placed assets', e)).finally(() => { this.busy = false; });
    return this.done.then(() => this.kick());
  }

  /** a part's material on this page: the kit's, the look's, or its own (its images uploaded as bytes) */
  private materialOf(p: PartData): THREE.Material {
    switch (p.slot) {
      case 'kit': return this.kit[0];
      case 'kitD': return this.kit[1];
      case 'look': return this.look[0];
      case 'lookD': return this.look[1];
      case 'fish': return (this.fish ??= catchMaterial(this.shared, fishMap));
      default: return ownMaterial(p.material!);
    }
  }

  /** the model of a library asset, made once in the place worker: its parts merged by material (one draw a material,
   *  however many parts it is made of), its box, and the scale that brings it to its category's size (Clay's fit: models
   *  from anywhere agree on no unit; the procedural ones are made in metres). A piece the library does not have is
   *  Clay's placeholder box */
  template(id: string): Promise<Template | null> {
    let t = this.templates.get(id);
    if (t) return t;
    t = this.make(id, (assetStore.get(id) ?? carDef(id)) as AssetDef | undefined);
    this.templates.set(id, t);
    return t;
  }
  private make(id: string, def: AssetDef | undefined): Promise<Template | null> {
    return (async (): Promise<Template | null> => {
      if (isCatch(id)) await catchPictures(this.renderer, this.pictures);
      else if (id.startsWith('accra/') || def?.kind === 'procedural') await kitTextures(this.renderer, this.kitTex);
      const boat = isCraft(id);
      if (boat) await craftTextures(this.renderer, this.kitTex, this.kitTex > 1 && (this.lods === 0 || this.lods >= 1));
      const d = await place<TemplateData | null>({ type: 'template', asset: id, def: def ? { kind: def.kind, proto: def.proto, url: def.url ? new URL(def.url, location.href).href : undefined, category: def.category } : null,
        noFlags: this.flagsOn, ...(boat ? { craft: new URL(`${import.meta.env.BASE_URL}textures/craft.bin`, location.href).href } : {}) });
      if (!d) return null;
      const partOf = (p: PartData): Part => {
        const g = new THREE.BufferGeometry();
        for (const [k, a] of Object.entries(p.attrs)) g.setAttribute(k, new THREE.BufferAttribute(a.array, a.itemSize, a.normalized));
        if (p.index) g.setIndex(new THREE.BufferAttribute(p.index, 1));
        return { geometry: g, material: this.materialOf(p), slot: p.slot };
      };
      const parts = d.parts.map(partOf);
      if (d.craft?.paints) craftPaints.value.set(d.craft.paints);
      memory.add('assets', d.bytes);
      const box = new THREE.Box3(new THREE.Vector3(d.box[0], d.box[1], d.box[2]), new THREE.Vector3(d.box[3], d.box[4], d.box[5]));
      if (d.box.every((v) => v === 0)) box.makeEmpty();
      const made: Template = { parts, box, boxA: d.box, fit: d.fit, bytes: d.bytes, ...(d.lods ? { lods: { far: d.lods.far, parts: d.lods.parts.map((l) => l.map(partOf)) } } : {}), ...(d.hull ? { hull: d.hull } : {}), ...(d.craft ? { craft: d.craft } : {}), ...(d.draft !== undefined ? { draft: d.draft } : {}) };
      this.made.set(id, made);
      return made;
    })().catch((e: unknown) => { console.error('asset', id, e); return null; });
  }

  /** the program of what floats, for a part of this material (its own where it has none) */
  floatOf(m: THREE.Material): THREE.Material {
    return m === this.kit[0] ? this.kitFloat[0] : m === this.kit[1] ? this.kitFloat[1] : m === this.look[0] ? this.lookFloat[0] : m === this.look[1] ? this.lookFloat[1] : m;
  }
  /** things of this drawer's models that somebody else moves (src/render/water/boatRuns.ts), into the picture, their programs made first */
  async show(group: THREE.Group): Promise<void> {
    if (group.children.length) await this.renderer.compileAsync(group, this.camera, this.scene);
    this.scene.add(group);
  }

  private async build(list: AssetPlace[]): Promise<void> {
    if (this.now) list = this.now(list);
    // (the game's own props to their renderers; the rest built here)
    const own = list.filter((p) => isGameProp(p.asset));
    if (own.length || this.gameOwn.length) {
      this.gameOwn = own;
      if (this.gameProps) sendGameProps(own, this.gameProps, this.terrain);
      list = list.filter((p) => !isGameProp(p.asset));
    }
    // every model first (the worker batches what it has made), then the batches
    const assets = new Set<string>();
    for (const p of list) { const a = modelOf(p); if (a && !p.hidden) assets.add(a); }
    await Promise.all([...assets].map((a) => this.template(a)));
    const gen = this.buoyGen + 1;
    const data = await place<BatchData[]>({ type: 'batches', list, gen, ...(this.holed.size ? { holed: [...this.holed] } : {}) });
    const next = new THREE.Group(), owners = new Map<THREE.InstancedMesh, string[]>(), batches: Batch[] = [];
    const floats: PlacedAssets['floats'] = [];
    const hulls: Float32Array[] = [], boats: PlacedAssets['floatBatches'] = [];
    const rests = new Map<string, number>(), sinkable: BoatBatch[] = [];
    let bytes = 0, count = 0;
    const flags: FlagRec[] = [];
    // (a boat with something about her, a hole or a load, is drawn in a batch that src/render/shore/boats.ts moves boat by boat: the near
    // model, whole)
    const about = new Set(list.filter((p) => p.boat || this.holed.has(p.id)).map((p) => p.id));
    let levels: Levels | null = null;
    if (this.lods > 0 && data.some((b) => isCraft(b.asset) || isCatch(b.asset))) { await Levels.ready(); levels = new Levels(this.lods); }
    for (const b of data) {
      const own = await this.template(b.asset), craft = own?.craft ?? null;
      if (b.rest) b.ids.forEach((id, k) => { if (b.rest![k] === b.rest![k]) rests.set(id, b.rest![k]); });
      // (a floating batch's buoyancy, in the order the worker has the hulls: one pair of attributes for its parts)
      const fa = b.float && b.fl ? { a: new THREE.InstancedBufferAttribute(new Float32Array(b.ids.length * 4), 4), v: new THREE.InstancedBufferAttribute(new Float32Array(b.ids.length * 3), 3),
        w: this.waved ? new THREE.InstancedBufferAttribute(new Float32Array(b.ids.length * 4), 4) : null, levels: null as Leveled | null } : null;
      // (and each one's waterline in its model's frame: its draft less its lift, through its stretch; kit/material.ts
      // FLOAT_MARK)
      const wl = fa ? new THREE.InstancedBufferAttribute(Float32Array.from(b.ids, (_, k) => {
        const e = b.m, o = k * 16, sy = Math.hypot(e[o + 4], e[o + 5], e[o + 6]) || 1, dz = b.rest ? e[o + 13] - b.rest[k] : 0;
        return ((own?.draft ?? BUOY_DRAFT) - (Number.isFinite(dz) ? dz : 0)) / sy;
      }), 1) : null;
      if (fa) {
        fa.a.setUsage(THREE.DynamicDrawUsage); fa.v.setUsage(THREE.DynamicDrawUsage); fa.w?.setUsage(THREE.DynamicDrawUsage); floats.push(fa);
        boats.push({ asset: b.asset, m: b.m, hull: own?.hull ?? null });
        hulls.push(Float32Array.from({ length: b.ids.length * 2 }, (_, k) => b.fl![(k >> 1) * FLOATER + (k & 1)]));
      }
      const whole = b.ids.some((id) => about.has(id));
      const boat: BoatBatch | null = this.holes && craft?.open && whole ? { craft, ids: b.ids, im: null!, meshes: [], flags: [], float: fa ? { at: floats.length - 1, a: fa.a, v: fa.v, hulls: b.fl!, rest: b.rest!, wl: wl! } : null } : null;
      // a whole canoe's flags (the 14 m one's three, a purse-seiner's four, a dugout's none: craft.rs FITS): on its hull, riding its buoyancy (each canoe its designs, by where it lies)
      const F = craft?.flags ?? NONE, poles = F.length / 5;
      if (this.flagsOn && poles) {
        for (let k = 0; k < b.ids.length; k++) {
          const id = b.ids[k];
          if (!this.flies.has(id)) this.flies.set(id, hash32(((b.m[k * 16 + 12] * 10) ^ (b.m[k * 16 + 14] * 31)) >>> 0));
          flags.push(...craftFlags(F, new THREE.Matrix4().fromArray(b.m, k * 16), this.flies.get(id)!, fa ? { a: fa.a, v: fa.v, k } : undefined));
        }
      }
      if (boat && this.flagsOn && poles) boat.flags = flags.slice(-poles * b.ids.length);
      // (a canoe that does not float has her motor tilted up out of the sand)
      const ashore = tilts(b.asset) && (!b.float || b.rest!.every((r) => r !== r));
      const t = ashore ? await this.template(`${b.asset}${DRAWN_UP}`) : own;
      if (!t || !t.parts.length) continue;
      count += b.ids.length;
      const reach = reachOf(t.box) * b.scale;
      // (one buffer of matrices for all the model's parts, one of colours for its kit parts; with levels of detail each level has its own)
      const lv = levels && t.lods && !whole ? levels.add(b.ids, b.m, b.c, wl ? (wl.array as Float32Array) : null, !!fa?.w, t.lods.far) : null;
      if (lv && fa) fa.levels = lv;
      const im = lv ? null : new THREE.InstancedBufferAttribute(b.m, 16), ic = b.c && !lv ? new THREE.InstancedBufferAttribute(b.c, 3) : null;
      if (boat) { boat.im = im!; sinkable.push(boat); }
      const sphere = new THREE.Sphere(new THREE.Vector3(b.sphere[0], b.sphere[1], b.sphere[2]), b.sphere[3]), r = Math.max(BLOCK * 0.71, b.sphere[3]);
      // the craft of it that lie ashore (on land, or where the ground is over the water they would float on), if they are of a height whose shadow is laid flat
      // on the sand: of her far model; of a ski's or a rod's middle one, whose far one's edge is ragged from where the player stands
      const half = (t.boxA[3] - t.boxA[0]) / 2;
      const dry = this.shade && isCraft(b.asset) && t.boxA[4] - t.boxA[1] <= this.shade.upTo ? b.ids.flatMap((_, k) => {
        const y = b.rest ? b.rest[k] : NaN, o = k * 16;
        return !b.float || y !== y || this.terrain.heightAt(b.m[o + 12], -b.m[o + 14]) > y + (own?.draft ?? BUOY_DRAFT) ? [k] : [];
      }) : [];
      const casts = this.shadows && dry.length < b.ids.length;
      const draw = (part: Part, level: number): THREE.InstancedMesh => {
        // (afloat: the kit's or the look's floating program, on the model's geometry with the batch's buoyancy)
        const material = b.float ? this.floatOf(part.material) : part.material;
        const own = fa && material !== part.material, geometry = own ? sharing(part.geometry) : part.geometry;
        if (own && !lv) {
          geometry.setAttribute('aBuoy', fa.a);
          geometry.setAttribute('aBuoyV', fa.v);
          geometry.setAttribute('aWL', wl!);
          if (fa.w) geometry.setAttribute('aWave', fa.w);
        }
        const mesh = new THREE.InstancedMesh(geometry, material, lv ? 0 : b.ids.length);
        if (own) mesh.userData.ownGeometry = true;
        if (lv) levels!.dress(lv, level, mesh); else mesh.instanceMatrix = im!;
        // (a kit material's batch always has its placements' colours, white for their own paint: one program)
        if ((part.slot === 'kit' || part.slot === 'kitD') && ic) mesh.instanceColor = ic;
        mesh.boundingSphere = sphere.clone();
        mesh.castShadow = casts;
        mesh.receiveShadow = true;
        mesh.matrixAutoUpdate = false;
        // (named as street furniture: the lighting gives it the props' shadows, nearest cascades only, and the
        // reflection probes skip it)
        mesh.name = 'props';
        mesh.userData.asset = b.asset;
        next.add(mesh);
        return mesh;
      };
      const at = { x: (b.bx + 0.5) * BLOCK, z: -(b.by + 0.5) * BLOCK, r, reach };
      if (lv) {
        [t.parts, ...t.lods!.parts].forEach((parts, l) => { for (const p of parts) draw(p, l); });
        batches.push({ mesh: null, levels: lv, ...at });
      } else for (const part of t.parts) {
        const mesh = draw(part, 0);
        owners.set(mesh, b.ids);
        boat?.meshes.push(mesh);
        batches.push({ mesh, levels: null, ...at });
      }
      for (const p of dry.length ? t.lods?.parts.at(half < 2.5 ? 0 : -1) ?? [] : []) {
        const m = new Float32Array(dry.length * 16);
        dry.forEach((k, i) => m.set(b.m.subarray(k * 16, k * 16 + 16), i * 16));
        const mesh = this.shade!.add(p.geometry, dry.map((k) => b.ids[k]), m, half);
        mesh.boundingSphere = sphere.clone();
        next.add(mesh);
        batches.push({ mesh, levels: null, ...at });
        bytes += dry.length * 80;
      }
      bytes += b.ids.length * (lv ? 124 * lv.levels.length : 64);
    }
    levels?.pick(this.camera.getWorldPosition(new THREE.Vector3()));
    // the programs are made before the batches are shown (a new model's material compiles nothing in the frame)
    if (next.children.length) await this.renderer.compileAsync(next, this.camera, this.scene);
    // out of the scene with the old batches and back with the new: the lighting forgets the one and flags the other
    this.group.removeFromParent();
    for (const c of [...this.group.children]) {
      this.group.remove(c);
      this.shade?.forget(c);
      (c as THREE.InstancedMesh).dispose();
      // (a floating batch's own geometry: the model's buffers, with its buoyancy)
      if (c.userData.ownGeometry) unshare((c as THREE.InstancedMesh).geometry);
    }
    this.levels?.dispose();
    this.levels = levels;
    this.floats = floats;
    this.hullXZ = hulls;
    this.floatBatches = boats;
    this.rests = rests;
    this.boats = sinkable;
    this.buoyGen = gen;
    for (const c of [...next.children]) this.group.add(c);
    if (this.group.children.length) this.scene.add(this.group);
    this.owners = owners;
    this.batches = batches;
    this.count = count;
    memory.remove('assets', this.bytes);
    memory.add('assets', (this.bytes = bytes));
    this.lastX = NaN;
    this.boatHook?.built();
    if (this.flagsOn) this.onFlags?.(flags);
    this.onBuilt?.();
    this.onPlaced?.();
  }

  private lastX = NaN;
  private lastZ = NaN;
  /** the batches in range of the camera (called a few times a second: one distance per batch, and only when the
   *  camera has moved 25 m), and which model the boats among them are drawn with (when it has moved half a metre) */
  update(cam: THREE.Vector3): void {
    this.warming();
    this.levels?.pick(cam);
    this.shade?.turn();
    if (!this.batches.length || (Math.abs(cam.x - this.lastX) < 25 && Math.abs(cam.z - this.lastZ) < 25)) return;
    this.lastX = cam.x;
    this.lastZ = cam.z;
    let n = 0;
    for (const b of this.batches) {
      const d = Math.hypot(b.x - cam.x, b.z - cam.z) - b.r;
      const on = d < Math.min(this.range, b.reach);
      if (b.levels) this.levels!.show(b.levels, on); else b.mesh!.visible = on;
      if (on) n++;
    }
    this.drawn = n;
  }

  /** all of them for one picture from far above (`f` draws it), however far each is from the camera, at the leanest level that is enough from `eye` */
  fromAbove(eye: THREE.Vector3, f: () => void): void {
    const on = this.batches.map((b) => (b.levels ? b.levels.shown : b.mesh!.visible)), show = (b: Batch, v: boolean): void => { if (b.levels) this.levels!.show(b.levels, v); else b.mesh!.visible = v; };
    const was = this.levels?.from.clone();
    this.levels?.pick(eye, true);
    for (const b of this.batches) show(b, true);
    try { f(); } finally {
      this.batches.forEach((b, i) => show(b, on[i]));
      if (was && was.x === was.x) this.levels!.pick(was, true);
    }
  }

  /** a placement moved on screen without building anything (the gizmo's drag): its one instance's matrix in each of
   *  its model's batches (found when it is first dragged) */
  moveLive(p: AssetPlace): void { this.moveAll([p]); }
  /** several at once: the game's own props are sent once for all of them */
  moveAll(list: readonly AssetPlace[]): void {
    let own = false;
    for (const p of list) {
      if (!isGameProp(p.asset)) { this.moveOne(p); continue; }
      const i = this.gameOwn.findIndex((o) => o.id === p.id);
      if (i >= 0) { this.gameOwn[i] = p; own = true; }
    }
    if (own && this.gameProps) sendGameProps(this.gameOwn, this.gameProps, this.terrain);
  }
  /** where each placement is in the batches, found once a build */
  private spots: { of: unknown; by: Map<string, [THREE.InstancedMesh, number][]> } = { of: null, by: new Map() };
  private moveOne(p: AssetPlace): void {
    const t = this.made.get(modelOf(p) ?? p.asset);
    if (!t) return;
    const m = placementMatrix(this.drawnAs(p), t.boxA, t.fit, this.terrain, new THREE.Matrix4());
    this.boatHook?.dragged(p.id, m);
    this.shade?.move(p.id, m);
    const round = new THREE.Sphere(new THREE.Vector3().setFromMatrixPosition(m), t.box.isEmpty() ? 2 : t.box.max.distanceTo(t.box.min));
    if (this.spots.of !== this.owners) {
      const by = new Map<string, [THREE.InstancedMesh, number][]>();
      for (const [mesh, ids] of this.owners) ids.forEach((id, k) => { const l = by.get(id); if (l) l.push([mesh, k]); else by.set(id, [[mesh, k]]); });
      this.spots = { of: this.owners, by };
    }
    for (const [mesh, k] of this.spots.by.get(p.id) ?? []) {
      mesh.setMatrixAt(k, m);
      mesh.instanceMatrix.needsUpdate = true;
      mesh.boundingSphere!.union(round);
      mesh.visible = true;
    }
    for (const b of this.levels?.batches ?? []) {
      const k = b.ids.indexOf(p.id);
      if (k < 0) continue;
      this.levels!.put(b, k, m);
      for (const l of b.levels) for (const mesh of l.meshes) mesh.boundingSphere!.union(round);
      this.levels!.show(b, true);
    }
  }

  /** the placement whose model a ray meets first (on every layer: the lighting files street furniture on one the
   *  reflection probes do not draw) */
  private rc = (() => { const r = new THREE.Raycaster(); r.layers.enableAll(); return r; })();
  placementAt(ray: THREE.Ray): { id: string; distance: number; point: THREE.Vector3 } | null {
    const game = this.gameOwn.length && this.gameProps ? gamePropAt(ray, this.gameOwn, this.terrain) : null;
    if (!this.group.parent) return game;
    this.rc.ray.copy(ray);
    const hit = this.rc.intersectObjects(this.group.children.filter((c) => c.visible), false)[0];
    const id = hit && hit.instanceId != null ? this.owners.get(hit.object as THREE.InstancedMesh)?.[hit.instanceId] ?? this.levels?.whose(hit.object, hit.instanceId) : undefined;
    if (game && (!id || game.distance < hit!.distance)) return game;
    return id ? { id, distance: hit!.distance, point: hit!.point } : null;
  }

  /** a placement's box (three.js coordinates) as it is drawn, if its model is made already (the selection box asks) */
  boxNow(p: AssetPlace, out: THREE.Box3): boolean {
    if (isGameProp(p.asset)) return gamePropBox(p, this.terrain, out);
    const t = this.made.get(modelOf(p) ?? p.asset);
    if (!t || t.box.isEmpty()) return false;
    out.copy(t.box).applyMatrix4(this.boatHook?.stands(p.id) ?? placementMatrix(this.drawnAs(p), t.boxA, t.fit, this.terrain, new THREE.Matrix4()));
    return true;
  }
  /** where a placement's model stands against the same model at the size its library gives it, unturned, on level ground at the origin (the frame a
   *  model's own lights are kept in: src/render/lights/gameLights.ts); false: not made yet */
  standsBy(p: AssetPlace, out: THREE.Matrix4): boolean {
    // (an advert's stand, a mast, a bin: drawn by its own system)
    if (isGameProp(p.asset)) { gamePropFrame(p, this.terrain, out); return true; }
    const t = this.made.get(modelOf(p) ?? p.asset);
    if (!t) return false;
    placementMatrix(this.drawnAs(p), t.boxA, t.fit, this.terrain, out);
    out.multiply(new THREE.Matrix4().makeTranslation(0, t.boxA[1] === t.boxA[4] ? 0 : t.boxA[1], 0)).multiply(new THREE.Matrix4().makeScale(1 / t.fit, 1 / t.fit, 1 / t.fit));
    return true;
  }
  /** the models made so far */
  private made = new Map<string, Template>();
}

/** a textured part's own material, its images as data textures (bytes upload without waiting on the GPU process) */
function ownMaterial(d: MatData): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({
    color: d.color, roughness: d.roughness, metalness: d.metalness, emissive: d.emissive, emissiveIntensity: d.emissiveIntensity,
    side: d.side as THREE.Side, transparent: d.transparent, opacity: d.opacity, alphaTest: d.alphaTest, vertexColors: d.vertexColors,
  });
  for (const [k, t] of Object.entries(d.maps)) {
    const tx = new THREE.DataTexture(t.data, t.w, t.h, THREE.RGBAFormat, THREE.UnsignedByteType);
    tx.colorSpace = t.srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tx.wrapS = t.wrapS as THREE.Wrapping; tx.wrapT = t.wrapT as THREE.Wrapping;
    tx.generateMipmaps = true;
    tx.minFilter = THREE.LinearMipmapLinearFilter;
    tx.flipY = false;
    tx.needsUpdate = true;
    (m as unknown as Record<string, THREE.Texture>)[k] = tx;
    memory.add('assets', t.data.byteLength);
  }
  return m;
}

/** the library the placements name (Clay's: its procedural props and arrangements, the models of its folder), with the
 *  game's placeholder box and the models imported in the editor (public/edits/assets) */
export function registerAssetFiles(files: readonly AssetFile[]): void {
  assetStore.addMany([
    // (a proto no builder makes is Clay's 1 m placeholder box)
    { id: 'accra/placeholder', name: 'Placeholder box', category: 'Placeholders', icon: '⬜', kind: 'procedural', proto: 'placeholder', tags: ['placeholder', 'box', 'stand-in'] },
    ...files.map(importedDef),
  ]);
}

/** a car of public/data/v1/cars (tools/models/publish.py) placed as an asset (the editor's Assets panel, Cars:
 *  src/editor/carLibrary.ts): `car/<id>` its full model, `car/<id>/lod1`, `car/<id>/lod2` its lower levels. Known by
 *  the id alone (not listed in the library), so a saved placement draws in the game without the editor; real metres,
 *  so placed with fit off */
const CAR_ID = /^car\/([A-Za-z0-9._-]+)(?:\/lod(\d))?$/;
export function parseCar(id: string): { car: string; level: number } | null {
  const m = CAR_ID.exec(id);
  return m ? { car: m[1], level: Number(m[2] ?? 0) } : null;
}
export const carAsset = (car: string, level: number): string => (level ? `car/${car}/lod${level}` : `car/${car}`);
/** a car's model at a level, in the data folder's cars/ */
export const carFile = (car: string, level: number): string => `${DATA_ROOT}cars/${car}/${car}${level ? `-lod${level}` : ''}.glb`;
export function carDef(id: string): AssetDef | undefined {
  const c = parseCar(id);
  return c ? { id, name: id, category: 'Cars', icon: '🚗', kind: 'gltf', tags: ['car'], url: carFile(c.car, c.level) } : undefined;
}

/** a model imported in the editor, as a library entry */
export function importedDef(f: AssetFile): AssetDef {
  return { id: f.id, name: f.name, category: 'Imported', icon: '📥', kind: 'gltf', url: `${project().assets}${f.file}${f.v ? `?v=${f.v}` : ''}`, sizeBytes: f.bytes,
    tags: [...f.name.toLowerCase().split(/[^a-z0-9]+/).filter((t) => t.length > 1), 'imported'] };
}

/** the look material: three's standard lighting with the vertices' roughness, metalness and glow; lit at night by the
 *  street lights' pools as the street furniture is */
function lookMaterial(shared: SharedUniforms, side: THREE.Side, float = false): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, side });
  // (afloat: riding the water, as the kit's floating program does: kit/material.ts FLOAT_NORMAL)
  if (float) m.defines = { LOOK_FLOAT: 1 };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uNight: shared.uNight, uGrass: shared.uGrass, uBuoyOn: buoyOn, uBuoyLift: buoyLift }, streetLightUniforms(shared));
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\nattribute vec4 aLook;\nvarying vec4 vLook;\nvarying vec3 vPW;
        #ifdef LOOK_FLOAT
        uniform vec4 uGrass;
        ${FLOAT_PARS}
        #endif`)
      .replace('#include <beginnormal_vertex>', `#ifdef LOOK_FLOAT
        ${FLOAT_NORMAL}
        #else
        #include <beginnormal_vertex>
        #endif`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef LOOK_FLOAT
        ${FLOAT_VERTEX}
        #endif
        vLook = aLook;
        #ifdef USE_INSTANCING
          vPW = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;
        #else
          vPW = (modelMatrix * vec4(transformed, 1.0)).xyz;
        #endif`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform float uNight;\nvarying vec4 vLook;\nvarying vec3 vPW;\n${STREETLIGHT_GLSL}
        #ifdef LOOK_FLOAT
        ${FLOAT_FRAG_PARS}
        #endif`)
      .replace('#include <dithering_fragment>', `#ifdef LOOK_FLOAT
        ${FLOAT_MARK}
        #else
        #include <dithering_fragment>
        #endif`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vLook.x;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vLook.y;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance += diffuseColor.rgb * vLook.z * 2.0;
        if (uNight > 0.0) totalEmissiveRadiance += uNight * streetLit(diffuseColor.rgb, streetLight(vPW)) * 0.5;`);
  };
  m.customProgramCacheKey = () => (float ? 'placedassets-float' : 'placedassets');
  return m;
}

/** objects drawn with the scene (every pass that draws it) until each has been drawn 32 times over a second and a half,
 *  then taken away: a program is paid for on its first use, and that is now. (The hitch session's src/render/warm.ts
 *  `warmPrograms` does this for every system, and is not committed yet: this is to become a call of it.) Returns what
 *  to call now and then; true once done */
function warm(parent: THREE.Object3D, objects: THREE.InstancedMesh[]): () => boolean {
  const draws = new Uint32Array(objects.length), t0 = performance.now();
  objects.forEach((o, i) => {
    o.frustumCulled = false;
    o.matrixAutoUpdate = false;
    o.raycast = () => {};
    o.onAfterRender = () => { draws[i]++; };
    parent.add(o);
  });
  let done = false;
  return () => {
    if (done) return true;
    if (performance.now() - t0 < 1500 || draws.some((d) => d < 32)) return false;
    for (const o of objects) { parent.remove(o); o.dispose(); }
    objects[0]?.geometry.dispose();
    return (done = true);
  };
}
