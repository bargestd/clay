// A station (Kobina, 30 Dec 2026: "a nice, functional train station model with all the facilities"): made and lit once in Rust (wasm/accra-train station.rs, tools/train/station.mjs),
// drawn here, with the platform its line gives it (stage.rs), the mall's furniture and goods in its rooms, the city's own plants in its beds, and its doors, gates, boards and clocks at work.
//
// Cost: far off one mesh of 2,100 triangles and the platform; nearer the building in three draws, its lamps' and the sky's light read from one picture (2048 x 512), no lamp live; close by
// its furniture, a draw a kind. A frame's work on the CPU is a distance, and while somebody is near a call for the doors. Past its reach: nothing.
import * as THREE from 'three';
import { Goods, numberOf } from '../mall/goods';
import { shelves } from './shelves';
import { Home, homeMaterial } from '../mall/home';
import { loadKtx2 } from '../render/ktx2';
import { noShine } from '../mall/shine';
import type { SharedUniforms } from '../render/materials';
import type { Vegetation } from '../render/vegetation';
import { VEG_MODEL_STEP } from '../veg/dealt';
import { VEG_TREE_MODELS } from '../veg/eden.gen';
import { SHRUB_SCALE } from '../veg/shrubs';
import { SHRUB_MODEL_INFO } from '../veg/shrubs.gen';
import { F_BAKED, F_NIGHT, F_NO_GLOW, F_SIDE_GLOW } from '../render/lights/records';
import { memory } from '../stream/memory';
import { occlusion } from '../render/occlusion';
import { Approach, Planting, Stage, StationWork, type RailWay } from '../wasm/train/accra_train.js';
import { floats } from './pesaDesk';
import list from './station.json';
import { lit, stationMaterial, told, type StationTold } from './stationLook';
import { StationSigns, type Due } from './stationSigns';

/** how far each part is drawn (m): the building itself (past it, its far form, to `far`), its rooms' insides, its furniture whole, its furniture plain; `fit`, `goods`: how fine their pictures are (Quality.mallFit, mallGoods) */
export interface StationReach { whole: number; rooms: number; near: number; things: number; far: number; fit: number; goods: number; plants: boolean; /** what is on its shop's shelves at the full size (6.3 MB fetched, against 2.1) */ shelves: boolean; /** its tiles' depth (Quality.mallRelief) */ tiles: number; /** its depth drawn first */ first: boolean }
export const PARTS = ['building', 'rooms', 'glass', 'doors', 'furniture', 'goods', 'platform', 'plants'] as const;
type Part = (typeof PARTS)[number];
export const SPOT = ['Ticket machine', 'Ticket window', 'Cash machine', 'Mocha Chale', 'Seat', 'Water', 'Trains', 'Gate', 'Vending machine'] as const;
/** its toilets' fittings (station.rs FIXES) and its two machines, in the order their packs have them */
const FIX = ['fix-wc', 'fix-roll', 'fix-basin', 'fix-urinal', 'fix-soap', 'fix-towel', 'fix-dryer', 'fix-bin'], MACHINES = ['mach-ticket', 'mach-vend'];
export interface Spot { what: number; x: number; y: number; z: number; face: number; n: number }
interface Pack { shelves: THREE.InstancedMesh | null; bin: ArrayBuffer; light: THREE.Texture; goods: Goods | null; home: Home | null; machines: { geos: THREE.BufferGeometry[]; mat: THREE.MeshStandardMaterial } | null }
/** its shelves (station.rs `shows`) */
const SHOWS = (list as unknown as { shows: number[][] }).shows;
const OFF = 18, B = import.meta.env.BASE_URL, UP = new THREE.Vector3(0, 1, 0);
/** east, north and heading so far along a line */
const onWay = (w: RailWay, s: number): number[] => { w.at(s); return Array.from(new Float64Array(floats(0, 0).buffer as ArrayBuffer, w.out(), 4)); };
const flat = (a: number[][]): Float32Array => Float32Array.from(a.flat());

/** the ticket machine and the vending machine (tools/train/ticket.py), in the mall furniture's own material */
async function machines(renderer: THREE.WebGLRenderer, fit: number, lamps: { value: number }): Promise<Pack['machines']> {
  const at = `${B}models/train/machines`, names = fit > 0 ? ['color', 'normal', 'orm'] : ['color'], tag = fit > 1 ? '' : '_small';
  const [bin, art] = await Promise.all([fetch(`${at}.bin`).then((x) => { if (!x.ok) throw new Error(`machines.bin: HTTP ${x.status}`); return x.arrayBuffer(); }), loadKtx2(renderer, names.map((n) => `${at}_${n}${tag}.ktx2`), { color: names.map((n) => n === 'color'), aniso: fit > 1 ? 4 : 2 })]), v = new DataView(bin), geos: THREE.BufferGeometry[] = [];
  for (let o = 0; o < bin.byteLength;) { const nv = v.getUint32(o, true), ni = v.getUint32(o + 4, true), g = new THREE.BufferGeometry(); o += 8; g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(bin, o, nv * 3), 3)); o += nv * 12; g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(bin, o, nv * 4), 4, true)); o += nv * 4; g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(bin, o, nv * 2), 2)); o += nv * 8; g.setAttribute('tint', new THREE.BufferAttribute(new Uint8Array(bin, o, nv * 4), 4, true)); o += nv * 4; g.setIndex(new THREE.BufferAttribute(new Uint16Array(bin, o, ni), 1)); o += (ni * 2 + 3) & ~3; geos.push(g); }
  memory.add('trains', bin.byteLength + art.gpuBytes); return { geos, mat: homeMaterial({ color: art.textures[0], normal: art.textures[1] ?? null, orm: art.textures[2] ?? null }, fit, lamps, noShine(), 0) };
}
/** what every station shares: fetched once, when the first is put down */
let pack: Promise<Pack> | null = null;
function fetched(renderer: THREE.WebGLRenderer, r: StationReach, lamps: { value: number }): Promise<Pack> {
  return (pack ??= (async () => {
    const [bin, light, goods, home, mach, racks] = await Promise.all([fetch(`${B}models/train/station.bin`).then((x) => { if (!x.ok) throw new Error(`station.bin: HTTP ${x.status}`); return x.arrayBuffer(); }), new THREE.TextureLoader().loadAsync(`${B}models/train/station_light.webp`),
      r.things > 0 ? Goods.load(renderer, r.goods, lamps) : null, r.things > 0 ? Home.load(renderer, r.fit, lamps, noShine(), 0) : null, r.things > 0 ? machines(renderer, r.fit, lamps) : null, r.things > 0 ? shelves(renderer, r.shelves, SHOWS) : null]);
    if (goods && home) goods.join(home); light.colorSpace = THREE.NoColorSpace; light.generateMipmaps = false; light.minFilter = light.magFilter = THREE.LinearFilter; light.flipY = false; light.wrapS = light.wrapT = THREE.ClampToEdgeWrapping; light.needsUpdate = true; memory.add('trains', bin.byteLength + 2048 * 512 * 4); return { bin, light, goods, home, machines: mach, shelves: racks };
  })());
}
function geometry(bin: ArrayBuffer, [at, nv, ni]: number[]): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry(); let o = at; const p = new THREE.InterleavedBuffer(new Int16Array(bin, o, nv * 4), 4); o += nv * 8; g.setAttribute('position', new THREE.InterleavedBufferAttribute(p, 3, 0, false)); g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(bin, o, nv * 4), 4, true)); o += nv * 4; g.setAttribute('tint', new THREE.BufferAttribute(new Uint8Array(bin, o, nv * 4), 4, true)); o += nv * 4;
  g.setAttribute('aBake', new THREE.BufferAttribute(new Uint16Array(bin, o, nv * 2), 2, true)); o += nv * 4; g.setAttribute('aOwn', new THREE.BufferAttribute(new Uint8Array(bin, o, nv * 4), 4, true)); o += nv * 4; g.setIndex(new THREE.BufferAttribute(nv > 65535 ? new Uint32Array(bin, o, ni) : new Uint16Array(bin, o, ni), 1)); return g;
}

export interface StationSpec { name: string; way: RailWay; /** how far along it its middle is */ s: number; long: number; wide: number; side: 1 | -1; off: number; /** its platform's top over the rails */ top: number; /** where its drive meets the road: along, out (none: no drive) */ drive?: [number, number] | null; ground: (x: number, y: number) => number; stops: string[]; here: number }
export class Station {
  readonly root = new THREE.Group(); readonly t: StationTold; readonly signs: StationSigns; work!: StationWork; readonly spots: Spot[]; ready = false; hidden = new Set<Part>();
  /** something with lamps of its own is near: 1 by night outside (a train, a car): its outside alone, the platform and the walls, asks the light system. Asked by day with a train at the
   *  platform, every wall and floor cost Medium 4 ms for nothing to be seen (30 Dec 2026) */
  lampsAbout: 0 | 1 = 0; private asks = false; /** its outside, and what each is made of without the light system's loop and with it */ private readonly outside: [THREE.Mesh, THREE.Material, THREE.Material][] = [];
  /** what asks the lamps is compiled while it loads, not on the first evening with a train there */ private warmed = false; warm(c: THREE.Camera): void { if (this.warmed || !this.ready) return; this.warmed = true; const g = new THREE.Group(); for (const [m, , asks] of this.outside) { const o = new THREE.Mesh(m.geometry, asks); o.receiveShadow = true; g.add(o); } void this.renderer.compileAsync(g, c, this.scene); }
  /** its outside lamps for the game's light system: what has no baked light of its own (plants, trains, the track, the ground, people) is lit by them. The strips under the
   *  roof as eight, the posts one each, one over each bed indoors. Made once, when it is put down */
  lights(): Float32Array {
    const out: number[] = [], put = (x: number, y: number, z: number, cd: number, reach: number, flags: number): void => { const [e, n, u] = this.world(x, y, z); out.push(e, u, -n, reach, 0, -1, 0, 0.08, cd * 1.06, cd * 0.98, cd * 0.82, 0.55, 0.15, 0, flags | F_NIGHT | F_BAKED, 0, 0, 0, 0, 0); };
    for (const y of [3.2, 23]) for (const x of [-15, -5, 5, 15]) put(x, y, 4.7, 1700, 16, F_NO_GLOW); for (const x of [-3.1, 3.1]) put(x, 10.3, 4.4, 1400, 7, F_NO_GLOW);
    for (const l of list.lamps as number[][]) if (l[3] > 2000 && l[4]) put(l[0], l[1], l[2], l[3], 17, F_SIDE_GLOW); for (let i = 0; i < this.posts.length; i += 3) put(this.posts[i], this.posts[i + 1], this.posts[i + 2], 2600, 17, F_SIDE_GLOW);
    return Float32Array.from(out);
  }
  /** the lamps in its rooms, burning (0 to 1) */
  rooms = 1; readonly inverse = new THREE.Matrix4(); private readonly eye = new THREE.Vector3(); private readonly groups = {} as Record<Part, THREE.Group>; private far!: THREE.Mesh; private leaves: { m: THREE.InstancedMesh; of: number[] }[] = []; private levels: [THREE.InstancedMesh, THREE.InstancedMesh][] = []; /** the toilets' fittings, near and far; their doors' locks */ private fits: [THREE.InstancedMesh, THREE.InstancedMesh][] = []; private locks: { a: THREE.InstancedBufferAttribute; of: number[] } | null = null; private locked = 0n; private plain = false; private refused = 0; private refuseT = 0; private veg: Vegetation | null = null; private readonly key: number; private stage!: THREE.Mesh; private inside = 0;
  /** where it stands: east, north, its platform's top, its turn */
  readonly at: [number, number, number, number]; readonly planted: { records: Float32Array; looks: Uint8Array; cells: Uint16Array; ox: number; oz: number };
  constructor(private readonly scene: THREE.Scene, private readonly renderer: THREE.WebGLRenderer, shared: SharedUniforms, readonly spec: StationSpec, readonly reach: StationReach, aniso: number, private readonly shadows: boolean, /** the city's decals (roadMaterial.ts createDecalMaterial) */ private readonly marks: THREE.Material | null = null) {
    this.t = told(shared); this.signs = new StationSigns(this.t, aniso); this.key = 7_000_000 + Math.round(spec.s); const p = onWay(spec.way, spec.s), k = spec.side, [x, y, h] = p, e = x + k * spec.off * Math.sin(h), n = y - k * spec.off * Math.cos(h), z = spec.ground(x, y) + 0.51 + spec.top; this.at = [e, n, z, h + (k > 0 ? Math.PI : 0)];
    this.root.name = 'railside_station'; this.root.position.set(e, z, -n); this.root.quaternion.setFromAxisAngle(UP, this.at[3]); this.root.updateMatrixWorld(true); this.inverse.copy(this.root.matrixWorld).invert(); this.t.uStWay.value.setFromMatrix4(this.root.matrixWorld);
    this.spots = (list.spots as number[][]).map(([what, sx, sy, sz, face, i]) => ({ what, x: sx, y: sy, z: sz, face, n: i })); for (const q of PARTS) { const g = this.groups[q] = new THREE.Group(); g.name = `station ${q}`; this.root.add(g); } this.signs.write(spec.name, spec.stops, spec.here); this.signs.say(0, [], spec.stops, spec.here, []); scene.add(this.root);
    this.platform(); this.work = new StationWork(flat(list.stops), Float32Array.from((list.doors as number[][]).flatMap((d) => d.slice(0, 7))), flat(list.spots), Math.max(32, spec.long / 2), Math.max(6.5, spec.wide));
    const beds = [...(list.beds as number[][]).flatMap((b) => b.slice(0, 9)), ...this.bedsOut], trees = this.drive ? this.drive.spares(Float32Array.from(this.trees())) : this.trees(), high = Float32Array.from(SHRUB_MODEL_INFO, (m) => m.height * SHRUB_SCALE), P = new Planting(Float32Array.from(beds), Float32Array.from(trees), high, Float32Array.from(this.root.matrixWorld.elements), 500, VEG_MODEL_STEP);
    this.planted = { records: P.records(), looks: P.looks(), cells: P.cells(), ox: P.ox, oz: P.oz }; P.free();
  }
  private drive: Approach | null = null; private bedsOut: number[] = []; /** its platform's own lamps */ posts: Float32Array = new Float32Array(0);
  private platform(): void {
    const { way, s, long, side, off, wide, ground } = this.spec, n = Math.ceil(way.length() / 2) + 1, z = new Float32Array(n), half = Math.max(32, long / 2); for (let i = Math.max(0, Math.floor((s - half) / 2) - 12); i < Math.min(n, (s + half) / 2 + 12); i++) { const a = onWay(way, i * 2); z[i] = ground(a[0], a[1]) + 0.51 + this.spec.top - this.at[2]; }
    const P = new Stage(way, s, half, side, off, Math.max(6.5, wide), z, this.at[0], this.at[1], Float32Array.from(list.slab)), g = new THREE.BufferGeometry(); this.drive?.free(); this.drive = null; if (this.spec.drive) { const A = this.drive = new Approach(...this.spec.drive), q = A.asks(), h = new Float32Array(q.length / 2); for (let i = 0; i < h.length; i++) { const [e, n] = this.world(q[2 * i], q[2 * i + 1], 0); h[i] = ground(e, n) - this.at[2]; } A.on(h); P.approach(A, this.at[3]); } g.setAttribute('position', new THREE.BufferAttribute(P.places(), 3)); g.setAttribute('normal', new THREE.BufferAttribute(P.normals(), 4, true)); g.setAttribute('tint', new THREE.BufferAttribute(P.tints(), 4, true)); g.setAttribute('aBake', new THREE.BufferAttribute(P.spots(), 2, true)); g.setAttribute('aOwn', new THREE.BufferAttribute(P.light(), 4, true)); g.setIndex(new THREE.BufferAttribute(P.indices(), 1));
    // (given east and north from its middle: brought to the station's own axes, as all of it is)
    g.applyMatrix4(new THREE.Matrix4().makeRotationY(-this.at[3])); this.posts = P.lamps(); this.bedsOut = Array.from(P.beds()); P.free(); g.computeBoundingSphere(); const plain = stationMaterial(this.t, [1, 0]); this.stage = this.mesh('platform', g, plain, true); this.outside.push([this.stage, plain, stationMaterial(this.t, [1, 0], false, 0, true)]); memory.add('trains', g.index!.count * 4 + g.attributes.position.count * 28);
  }
  private mesh(part: Part, g: THREE.BufferGeometry, m: THREE.Material, casts: boolean): THREE.Mesh { const o = new THREE.Mesh(g, m); o.name = `railside_station_${part}`; o.castShadow = casts && this.shadows; o.receiveShadow = true; o.matrixAutoUpdate = false; this.groups[part].add(o); o.updateMatrixWorld(true); return o; }
  /** its walls hide the city behind them, seen from outside and from its rooms: the holes in its clay blocks are carved, not through (stationLook.ts). Its rooms' own only while they are drawn */
  private walls(part: 'building' | 'rooms', on: boolean): void { if (on === this.hides[part]) return; this.hides[part] = on; for (const o of this.groups[part].children as THREE.Mesh[]) if (o !== this.far && o.isMesh && (o.material as THREE.Material).colorWrite) occlusion.standing(o, on); }
  private readonly hides = { building: false, rooms: false };
  async load(): Promise<void> {
    const k = await fetched(this.renderer, this.reach, this.t.uMallLamps), J = list.meshes as Record<string, number[]>, solid = stationMaterial(this.t, [0.001, -OFF]), tiled = stationMaterial(this.t, [0.001, -OFF], false, this.reach.tiles), pane = stationMaterial(this.t, [0.001, -OFF], true), leaf = stationMaterial(this.t, [1, 0]), leafPane = stationMaterial(this.t, [1, 0], true); this.t.uStLight.value = k.light;
    const sized = (o: THREE.Object3D): void => { o.matrix.makeScale(0.001, 0.001, 0.001).setPosition(0, 0, -OFF); o.updateMatrixWorld(true); };
    // (whole millimetres on the card; the matrix makes them metres)
    // (its depth alone first, close by: what is behind a wall is then never shaded)
    const first = new THREE.MeshBasicMaterial({ colorWrite: false, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
    for (const [part, name, m, casts] of [['building', 'out', solid, true], ['rooms', 'rooms', tiled, false], ['glass', 'glass', pane, false]] as const) { const o = this.mesh(part, geometry(k.bin, J[name]), m, casts); o.geometry.computeBoundingSphere(); sized(o); if (part === 'glass') o.renderOrder = 3; else if (this.reach.first) { const e = this.mesh(part, o.geometry, first, false); e.receiveShadow = false; e.renderOrder = -2; sized(e); } }
    const asks = stationMaterial(this.t, [0.001, -OFF], false, 0, true); for (const o of this.groups.building.children) if ((o as THREE.Mesh).material === solid) this.outside.push([o as THREE.Mesh, solid, asks]);
    this.far = this.mesh('building', geometry(k.bin, J.far), solid, true); this.far.geometry.computeBoundingSphere(); sized(this.far);
    const doors = list.doors as number[][], kinds = this.work.kinds(), whole = (name: string): THREE.BufferGeometry => { const g = geometry(k.bin, J[name]), a = g.attributes.position, f = new Float32Array(a.count * 3); for (let i = 0; i < a.count; i++) f.set([a.getX(i) / 10000, a.getY(i) / 10000, a.getZ(i) / 10000], i * 3); g.setAttribute('position', new THREE.BufferAttribute(f, 3)); return g; }; // (a leaf's and a fitting's places are in tenths of a millimetre)
    for (let d = 0; d < 6; d++) { const of = doors.map((_, i) => i).filter((i) => kinds[i] === d); if (!of.length) continue; const g = whole(`leaf${d}`), m = new THREE.InstancedMesh(g, leaf, of.length); g.setAttribute('aLight', new THREE.InstancedBufferAttribute(Uint8Array.from(of.flatMap((i) => [...doors[i].slice(7, 10), 0])), 4, true)); m.name = 'railside_station_doors'; m.frustumCulled = false; m.castShadow = this.shadows; m.receiveShadow = true; m.matrixAutoUpdate = false; this.groups.doors.add(m); m.updateMatrixWorld(true); this.leaves.push({ m, of }); if (d === 5) this.locks = { a: g.attributes.aLight as THREE.InstancedBufferAttribute, of };
      // (the glass in it, turned with it)
      if (J[`pane${d}`]) { const q = whole(`pane${d}`); q.setAttribute('aLight', g.attributes.aLight); const o = new THREE.InstancedMesh(q, leafPane, of.length); o.name = 'railside_station_doorglass'; o.renderOrder = 3; o.frustumCulled = false; o.matrixAutoUpdate = false; this.groups.doors.add(o); o.updateMatrixWorld(true); this.leaves.push({ m: o, of }); } }
    this.stand(); this.walls('building', true);
    if (k.goods && k.home) {
      const mats = new Map<THREE.Material, THREE.Material>(), keep = (from: THREE.MeshStandardMaterial): THREE.MeshStandardMaterial => { const c = from.clone(); c.onBeforeCompile = from.onBeforeCompile; c.customProgramCacheKey = from.customProgramCacheKey; return c; }, look = (m: THREE.MeshStandardMaterial, key: string): THREE.Material => { let r = mats.get(m); if (!r) mats.set(m, r = lit(keep(m), this.t, key)); return r; };
      for (const [id, [at, n]] of Object.entries(list.sets as unknown as Record<string, [number, number]>)) {
        const name = id.slice(6), f = new Float32Array(k.bin, at, n * 18), u = new Uint8Array(k.bin, at, n * 72), fix = FIX.indexOf(name), mach = MACHINES.indexOf(name), num = fix >= 0 || mach >= 0 ? 0 : numberOf(name); if (num < 0) { console.warn(`station: no model called ${name}`); continue; }
        const geos = fix >= 0 ? [whole(`fix${fix}`), whole(`fixfar${fix}`)] : mach >= 0 ? [k.machines!.geos[mach]] : [k.goods.near[num], k.goods.far[num]], own = mach >= 0 ? k.machines!.mat : (k.goods.own[num] as THREE.MeshStandardMaterial | undefined), mat = own ?? k.goods.things, light = new Uint8Array(n * 4), pair: THREE.InstancedMesh[] = [];
        for (let i = 0; i < n; i++) light.set(u.subarray(i * 72 + 68, i * 72 + 72), i * 4);
        for (const g0 of geos) { const g = new THREE.BufferGeometry(); for (const [a, v] of Object.entries(g0.attributes)) g.setAttribute(a, v); g.setIndex(g0.index); g.setAttribute('aLight', new THREE.InstancedBufferAttribute(light, 4, true)); const m = new THREE.InstancedMesh(g, fix >= 0 ? leaf : look(mat, own ? 'home' : 'thing'), n); if (fix < 0) m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3);
          for (let i = 0; i < n; i++) { m.instanceMatrix.array.set(f.subarray(i * 18, i * 18 + 16), i * 16); if (m.instanceColor) for (let c = 0; c < 3; c++) m.instanceColor.array[i * 3 + c] = u[i * 72 + 64 + c] / 255; } m.name = `railside_station_${name}`; m.frustumCulled = false; m.receiveShadow = true; m.matrixAutoUpdate = false; this.groups.furniture.add(m); m.updateMatrixWorld(true); pair.push(m); }
        if (pair.length > 1) { pair[1].visible = false; (fix >= 0 ? this.fits : this.levels).push([pair[0], pair[1]]); }
      }
    }
    // (what is on the shop's shelves and in the vending machine: pictures)
    if (k.shelves) { const m = new THREE.InstancedMesh(k.shelves.geometry, lit(k.shelves.material as THREE.MeshStandardMaterial, this.t, 'shelf'), k.shelves.count); m.instanceMatrix = k.shelves.instanceMatrix; m.name = 'railside_station_shelves'; m.frustumCulled = false; m.receiveShadow = true; m.matrixAutoUpdate = false; this.groups.goods.add(m); m.updateMatrixWorld(true); }
    // (the forecourt's paint: the city's own road markings, in its own decal material, whose places are the world's)
    if (this.marks) { const [at, n] = list.marks as unknown as number[], g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(k.bin.slice(at, at + n * 12)), 3)); g.setAttribute('aUv', new THREE.BufferAttribute(new Float32Array(k.bin, at + n * 12, n * 2), 2)); g.setAttribute('aPrm', new THREE.BufferAttribute(new Uint8Array(k.bin, at + n * 20, n * 4), 4)); g.setIndex(Array.from({ length: n / 4 }, (_, i) => [0, 1, 2, 0, 2, 3].map((c) => i * 4 + c)).flat()); g.computeBoundingSphere(); const m = this.mesh('building', g, this.marks, false); m.name = 'railside_station_marks'; m.renderOrder = 2; }
    this.ready = true;
  }
  /** the doors where they stand now */
  private stand(): void { const a = floats(this.work.leaves_ptr(), this.work.leaves() * 16); for (const { m, of } of this.leaves) { of.forEach((i, j) => m.instanceMatrix.array.set(a.subarray(i * 16, i * 16 + 16), j * 16)); m.instanceMatrix.needsUpdate = true; } }
  /** its palms and shade trees: x, y, z, the model, its scale */
  private trees(): number[] { const palm = VEG_TREE_MODELS.findIndex((m) => m.name === 'palm'), royal = VEG_TREE_MODELS.findIndex((m) => m.name === 'royal'), z = -0.95; return ([[-23.5, 42.4, royal, 0.66], [-31.5, 35.0, royal, 0.72], [29.5, 39.5, royal, 0.68], [34.5, 33.5, palm, 0.72], [-24.2, 12, royal, 0.52], [24.4, 13, royal, 0.55], [-24.4, 19.5, royal, 0.6], [24.6, 20.5, royal, 0.58]] as const).flatMap(([x, y, m, s]) => [x, y, y > 41 ? -1.11 : z, m, s]); }
  /** the city's plant layer takes its plants as a chunk's */
  plant(v: Vegetation | null): void { if (this.veg) this.veg.detach({ key: this.key } as never, {} as never); this.veg = v; const p = this.planted; if (v && this.reach.plants) v.attach({ key: this.key } as never, { veg: { n: p.records.length / 4, inst: p.records.slice(), prm: p.looks.slice(), cells: p.cells.slice(), centre: [p.ox, -p.oz], genMs: 0 } } as never); }
  /** east, north, up to the station's own x, y, z, and back */
  local(e: number, n: number, u: number): [number, number, number] { this.eye.set(e, u, -n).applyMatrix4(this.inverse); return [this.eye.x, -this.eye.z, this.eye.y]; }
  world(x: number, y: number, z: number): [number, number, number] { this.eye.set(x, z, -y).applyMatrix4(this.root.matrixWorld); return [this.eye.x, -this.eye.z, this.eye.y]; }
  /** another name for it, or for a stop on its line: its boards alone are written again */
  named(name: string, stops: string[], here: number): void { Object.assign(this.spec, { name, stops, here }); this.signs.write(name, stops, here); }
  /** what of it is solid to the game's people and cars (wasm/accra-train stationwork.rs `solids`) */
  solids(): Float32Array { const a = this.work.solids(this.at[0], this.at[1], this.at[2], this.at[3]), b = this.drive?.solids(this.at[0], this.at[1], this.at[2], this.at[3]); if (!b?.length) return a; const o = new Float32Array(a.length + b.length); o.set(a); o.set(b, a.length); return o; }
  /** a cubicle taken by somebody, or free: its lock shows it */
  take(nth: number, on: boolean): void { this.work.take(nth, on); }
  /** each gate's leaf: its lane, and its middle */
  get gatesAt(): number[][] { return (list.doors as number[][]).filter((d) => d[0] === 3 || d[0] === 4).map((d) => [d[6], d[1] + d[3] * d[5], d[2] + d[4] * d[5]]); }
  /** a click or a tap along a ray (the page's axes): the leaf it meets, as wasm's `press` says */
  press(ray: THREE.Ray, far: number): number { const o = ray.origin.clone().applyMatrix4(this.inverse), d = ray.direction.clone().transformDirection(this.inverse); return this.work.press(o.x, -o.z, o.y, d.x, -d.z, d.y, far); }
  /** somebody walks here: the doors watch them, and not the eye */
  walked = false;
  /** a gate asked: opens with a ticket, says no without */
  gate(lane: number, ticket: boolean): void { if (ticket) this.work.pass(lane); else { this.refused = 1 << lane; this.refuseT = 1.4; } }
  /** a frame: what is drawn for where the eye is, and its doors */
  update(camera: THREE.Camera, dt: number, night: number): void {
    const [x, y, z] = this.local(camera.position.x, -camera.position.z, camera.position.y), d = Math.hypot(Math.max(0, Math.abs(x) - 20), Math.max(0, Math.abs(y - 13) - 14), Math.max(0, z - 6)), r = this.reach, on = (p: Part): boolean => !this.hidden.has(p), whole = this.ready && d < r.whole, g = this.groups;
    this.root.visible = Math.hypot(Math.max(0, Math.abs(x) - this.spec.long / 2), y, z) < r.far; if (!this.root.visible) return;
    if (this.ready) { for (const o of g.building.children) o.visible = (o === this.far) !== whole; } g.building.visible = on('building'); g.rooms.visible = whole && d < r.rooms && on('rooms'); if (this.ready) this.walls('rooms', g.rooms.visible); g.glass.visible = whole && on('glass'); g.doors.visible = whole && on('doors'); g.furniture.visible = d < r.things && on('furniture'); g.goods.visible = d < r.things && on('goods'); g.platform.visible = on('platform');
    const plain = d > r.near; if (plain !== this.plain) { this.plain = plain; for (const [a, b] of this.levels) { a.visible = !plain; b.visible = plain; } }
    // (the toilets' fittings: whole in the rooms that have them, plain from the passage outside, none past that; first aid's basin with them)
    const off = Math.min(Math.hypot(Math.max(0, 10.4 - x, x - 16.5), Math.max(0, 6.5 - y, y - 20.3), Math.max(0, z - 3)), Math.hypot(Math.max(0, -9.1 - x, x + 6), Math.max(0, 6.5 - y, y - 12), Math.max(0, z - 3))); for (const [a, b] of this.fits) { a.visible = off < 0.3; b.visible = !a.visible && off < 7; }
    // (under its roof the eye opens: slowly, as it does)
    const within = Math.abs(x) < 16.4 && y > 6.6 && y < 20.2 && z > -0.5 && z < 5 ? 1 : 0; this.inside += (within - this.inside) * Math.min(1, dt * 2.5); this.t.uStLamp.value.set(this.rooms * (this.shadows ? 1 : 0.62) * (1.05 + 0.35 * night + 0.95 * this.inside * (1 - night)), night * 1.1, this.inside * (1 - night), this.shadows ? 0 : 1); this.t.uMallLamps.value = this.rooms * (0.34 - 0.18 * night);
    this.t.uMallAt.value.copy(camera.position).sub(this.eye.set(x, z, -y));
    if (d < 60) { if (!this.walked) this.work.eye(x, y, z); if (this.work.step(dt)) this.stand(); const L = this.locks, now = L ? this.work.locked() : 0n; if (L && now !== this.locked) { this.locked = now; L.of.forEach((i, j) => { L.a.array[j * 4 + 3] = (now >> BigInt(i)) & 1n ? 255 : 0; }); L.a.needsUpdate = true; } if (this.refuseT > 0 && (this.refuseT -= dt) <= 0) this.refused = 0; this.t.uStGate.value.set(this.work.lanes(), this.refused, 0); }
    this.t.uStGate.value.z = this.lampsAbout; if ((this.lampsAbout > 0) !== this.asks) { this.asks = this.lampsAbout > 0; for (const [m, plain, asks] of this.outside) m.material = this.asks ? asks : plain; }
  }
  board(clock: number, due: Due[], trains: number[]): void { this.signs.say(clock, due, this.spec.stops, this.spec.here, trains); }
  stats(): { triangles: number; draws: number } { let t = 0, n = 0; this.root.traverseVisible((o) => { const m = o as THREE.InstancedMesh; if (m.isMesh) { n++; t += ((m.geometry.index?.count ?? 0) / 3) * (m.isInstancedMesh ? m.count : 1); } }); return { triangles: Math.round(t), draws: n }; }
  dispose(): void { this.walls('building', false); this.walls('rooms', false); this.plant(null); this.scene.remove(this.root); this.root.traverse((o) => { const m = o as THREE.InstancedMesh; if (m.isInstancedMesh) m.dispose(); }); this.stage.geometry.dispose(); this.signs.dispose(); this.work.free(); this.drive?.free(); }
}
