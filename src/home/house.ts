// The hero's house (Kobina, 1 Jan 2027: "our hero needs a house ... a nice 2 storey house with interior and furnished for our hero"). Made and lit once in Rust (wasm/accra-home make/,
// tools/home/house.mjs), drawn here in the railway station's own material (src/rail/stationLook.ts) with the mall's furniture, its doors worked by wasm (accra-home work.rs).
//
// Cost: far off one mesh of 200 triangles; nearer the building in three draws, its light read from one picture, no lamp live; inside or at its windows its rooms and its furniture, a draw a
// kind. A frame's work on the CPU is a distance and, near it, one call for the doors. Past its reach (Quality.heroHouse): nothing.
import * as THREE from 'three';
import { Goods, numberOf } from '../mall/goods';
import { Home } from '../mall/home';
import { noShine } from '../mall/shine';
import { F_BAKED, F_NIGHT, F_NO_GLOW, F_SIDE_GLOW } from '../render/lights/records';
import type { LocalLights } from '../render/lights';
import type { SharedUniforms } from '../render/materials';
import { occlusion } from '../render/occlusion';
import type { Vegetation } from '../render/vegetation';
import { lit, stationMaterial, told, type StationTold } from '../rail/stationLook';
import { memory } from '../stream/memory';
import { VEG_MODEL_STEP } from '../veg/dealt';
import { VEG_TREE_MODELS } from '../veg/eden.gen';
import { SHRUB_SCALE } from '../veg/shrubs';
import { SHRUB_MODEL_INFO } from '../veg/shrubs.gen';
import initHome, { HomeWork } from '../wasm/home/accra_home.js';
import initTrain, { Planting } from '../wasm/train/accra_train.js';
import json from './house.json';
import { HomeMirror, type MirrorTold } from './mirror';

interface List { light: [number, number]; leaves: number; meshes: Record<string, [number, number, number]>; sets: Record<string, [number, number]>; /** each thing in `sets`, in its order: x, y, z, turn (degrees), size; what it stops a body with (which block, its width, depth, height) or 0; what it stands on or 0 */ stuff: Record<string, [number, number, number, number, number, [number, number, number, number] | 0, string | 0][]>; doors: number[][]; blocks: number[][]; floors: number[][]; beds: number[][]; pots: number[][]; trees: number[][]; mirrors: number[][]; lamps: number[][]; rooms: [string, number, number, number, number, number][]; area: number[]; down: number; dockBlocks: number[][]; dockFloors: number[][]; dockLamps: number[][]; dockBoats: number[][]; dock: { /** how far before the house its middle lies, and along it */ out: number; side: number; scale: number; area: number[]; boats: string[] } }
export const LIST = json as unknown as List;
/** how far each part is drawn (m), and how fine its furniture's pictures are (Quality.mallFit, mallGoods) */
export interface HouseReach { /** the building itself; past it its far form, to `far` */ whole: number; rooms: number; /** its furniture, whole up to `near` */ things: number; near: number; far: number; fit: number; goods: number; plants: boolean; tiles: number; first: boolean; /** its mirrors' picture (its longer side); 0: a plain room in each */ mirror: number }
/** Quality.heroHouse: whole, rooms, things, near, far */
export const houseReach = (q: { heroHouse: number[]; mallFit: number; mallGoods: number; veg: unknown; mallRelief: number; depthFirst?: boolean }): HouseReach => ({ whole: q.heroHouse[0], rooms: q.heroHouse[1], things: q.heroHouse[2], near: q.heroHouse[3], far: q.heroHouse[4], fit: q.mallFit, goods: q.mallGoods, plants: !!q.veg, tiles: q.mallRelief, first: q.mallFit > 0, mirror: q.heroHouse[5] ?? 0 });
export const PARTS = ['building', 'rooms', 'glass', 'doors', 'furniture', 'plants'] as const;
type Part = (typeof PARTS)[number];
/** where one of its things stands: x, y, z, its turn in degrees */
export type Spot = [number, number, number, number];
const FIX: Record<string, number> = { 'fix-wc': 0, 'fix-roll': 1, 'fix-towel': 5 }, FAN = 3, B = import.meta.env.BASE_URL, UP = new THREE.Vector3(0, 1, 0), flat = (a: number[][]): Float32Array => Float32Array.from(a.flat());

export class House {
  readonly root = new THREE.Group(); readonly t: StationTold & MirrorTold; mirror!: HomeMirror; readonly inverse = new THREE.Matrix4(); readonly reach: HouseReach; hidden = new Set<Part>(); ready = false; /** its rooms' lamps, 0 to 1 */ lamps = 1;
  private readonly groups = {} as Record<Part, THREE.Group>; private far!: THREE.Mesh; private leaves: { m: THREE.InstancedMesh; of: number[] }[] = []; private levels: [THREE.InstancedMesh, THREE.InstancedMesh][] = []; private plain = false; private veg: Vegetation | null = null; private inside = 0; private readonly eye = new THREE.Vector3(); private readonly hides = { building: false, rooms: false };
  private constructor(private readonly scene: THREE.Scene, shared: SharedUniforms, /** east, north, its ground floor's height, its turn */ readonly at: [number, number, number, number], readonly work: HomeWork, private readonly mem: WebAssembly.Memory, reach: HouseReach, private readonly shadows: boolean) {
    this.reach = reach; this.t = { ...told(shared), uStMirror: { value: null }, uStMir: { value: new THREE.Vector4(0, 0, 0, -1) }, uStMirU: { value: new THREE.Vector4() } }; this.root.name = 'hero_house'; this.root.position.set(at[0], at[2], -at[1]); this.root.quaternion.setFromAxisAngle(UP, at[3]); this.root.updateMatrixWorld(true); this.inverse.copy(this.root.matrixWorld).invert(); this.t.uStWay.value.setFromMatrix4(this.root.matrixWorld); for (const q of PARTS) { const g = this.groups[q] = new THREE.Group(); g.name = `hero_house ${q}`; this.root.add(g); } }
  static async make(scene: THREE.Scene, renderer: THREE.WebGLRenderer, shared: SharedUniforms, at: [number, number, number, number], reach: HouseReach, shadows: boolean): Promise<House> {
    const t0 = performance.now(), [bin, light, mem] = await Promise.all([fetch(`${B}models/home/house.bin`).then((x) => { if (!x.ok) throw new Error(`house.bin: HTTP ${x.status}`); return x.arrayBuffer(); }), new THREE.TextureLoader().loadAsync(`${B}models/home/house_light.webp`), initHome().then((m) => m.memory)]);
    light.colorSpace = THREE.NoColorSpace; light.generateMipmaps = false; light.minFilter = light.magFilter = THREE.LinearFilter; light.flipY = false; light.wrapS = light.wrapT = THREE.ClampToEdgeWrapping; light.needsUpdate = true; memory.add('hero house', bin.byteLength + LIST.light[0] * LIST.light[1] * 4);
    const h = new House(scene, shared, at, new HomeWork(flat(LIST.blocks), flat(LIST.floors), Float32Array.from(LIST.doors.flatMap((d) => d.slice(0, 7))), Float32Array.from(LIST.area)), mem, reach, shadows); h.t.uStLight.value = light; h.build(bin); scene.add(h.root); h.ready = true; console.info(`hero house: ${(performance.now() - t0).toFixed(0)} ms`);
    h.renderer = renderer; h.mirror = new HomeMirror(renderer, scene, h.root, h.t, LIST.mirrors, reach.mirror); return h; }
  private renderer!: THREE.WebGLRenderer; private asked = false;
  geometry(bin: ArrayBuffer, name: string, whole = 0): THREE.BufferGeometry {
    const [at, nv, ni] = LIST.meshes[name], g = new THREE.BufferGeometry(); let o = at; const s = new Int16Array(bin, o, nv * 4); o += nv * 8;
    if (whole) { const f = new Float32Array(nv * 3); for (let i = 0; i < nv; i++) for (let c = 0; c < 3; c++) f[i * 3 + c] = s[i * 4 + c] / whole; g.setAttribute('position', new THREE.BufferAttribute(f, 3)); } else g.setAttribute('position', new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(s, 4), 3, 0, false));
    g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(bin, o, nv * 4), 4, true)); o += nv * 4; g.setAttribute('tint', new THREE.BufferAttribute(new Uint8Array(bin, o, nv * 4), 4, true)); o += nv * 4; g.setAttribute('aBake', new THREE.BufferAttribute(new Uint16Array(bin, o, nv * 2), 2, true)); o += nv * 4; g.setAttribute('aOwn', new THREE.BufferAttribute(new Uint8Array(bin, o, nv * 4), 4, true)); o += nv * 4; g.setIndex(new THREE.BufferAttribute(nv > 65535 ? new Uint32Array(bin, o, ni) : new Uint16Array(bin, o, ni), 1)); return g; }
  private mesh(part: Part, g: THREE.BufferGeometry, m: THREE.Material, casts: boolean): THREE.Mesh { const o = new THREE.Mesh(g, m); o.name = `hero_house_${part}`; o.castShadow = casts && this.shadows; o.receiveShadow = true; o.matrixAutoUpdate = false; o.matrix.makeScale(0.001, 0.001, 0.001); o.geometry.computeBoundingSphere(); this.groups[part].add(o); o.updateMatrixWorld(true); return o; }
  /** one draw of many of a kind, its bounds its own */
  private many(part: Part, g: THREE.BufferGeometry, m: THREE.Material, n: number, name: string, light: Uint8Array): THREE.InstancedMesh { g.setAttribute('aLight', new THREE.InstancedBufferAttribute(light, 4, true)); const o = new THREE.InstancedMesh(g, m, n); o.name = `hero_house_${name}`; o.receiveShadow = true; o.matrixAutoUpdate = false; this.groups[part].add(o); o.updateMatrixWorld(true); return o; }
  private build(bin: ArrayBuffer): void {
    const t = this.t, rooms = LIST.mirrors.flatMap(([x0, y0, z0, x1, y1, z1]) => [new THREE.Vector3(x0, z0, -y1), new THREE.Vector3(x1, z1, -y0)]), solid = stationMaterial(t, [0.001, 0]), tiled = stationMaterial(t, [0.001, 0], false, this.reach.tiles, false, rooms), pane = stationMaterial(t, [0.001, 0], true), leaf = stationMaterial(t, [1, 0]), leafPane = stationMaterial(t, [1, 0], true), first = new THREE.MeshBasicMaterial({ colorWrite: false, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }); this.fitted = leaf;
    // (its depth alone first, close by: what is behind a wall is then never shaded)
    for (const [part, name, m, casts] of [['building', 'out', solid, true], ['rooms', 'rooms', tiled, false], ['glass', 'glass', pane, false]] as const) { const o = this.mesh(part, this.geometry(bin, name), m, casts); if (part === 'glass') o.renderOrder = 3; else if (this.reach.first) { const e = this.mesh(part, o.geometry, first, false); e.receiveShadow = false; e.renderOrder = -2; } }
    this.far = this.mesh('building', this.geometry(bin, 'far'), solid, true); const kinds = this.work.kinds();
    for (let d = 0; d < 4; d++) { const of = LIST.doors.map((_, i) => i).filter((i) => kinds[i] === d), light = Uint8Array.from(of.flatMap((i) => [...LIST.doors[i].slice(7, 10), 0])); if (!of.length) continue; const m = this.many('doors', this.geometry(bin, `leaf${d}`, LIST.leaves), leaf, of.length, 'doors', light); m.castShadow = this.shadows && d !== FAN; this.leaves.push({ m, of }); if (d === 2) { const o = this.many('doors', this.geometry(bin, 'pane2', LIST.leaves), leafPane, of.length, 'doorglass', light); o.renderOrder = 3; this.leaves.push({ m: o, of }); } }
    this.stand(); this.walls('building', true); this.bin = bin; }
  bin: ArrayBuffer | null = null; private fitted!: THREE.Material;
  private async furnish(bin: ArrayBuffer, renderer: THREE.WebGLRenderer): Promise<void> {
    const r = this.reach, [goods, home] = await Promise.all([Goods.load(renderer, r.goods, this.t.uMallLamps), Home.load(renderer, r.fit, this.t.uMallLamps, noShine(), 0)]); goods.join(home);
    const mats = new Map<THREE.Material, THREE.Material>(), keep = (from: THREE.MeshStandardMaterial): THREE.MeshStandardMaterial => { const c = from.clone(); c.onBeforeCompile = from.onBeforeCompile; c.customProgramCacheKey = from.customProgramCacheKey; return c; }, look = (m: THREE.MeshStandardMaterial, key: string): THREE.Material => { let q = mats.get(m); if (!q) mats.set(m, q = lit(keep(m), this.t, key)); return q; };
    for (const [name, [at, n]] of Object.entries(LIST.sets)) {
      const fix = FIX[name], num = fix === undefined ? numberOf(name) : 0; if (num < 0) { console.warn(`hero house: no model called ${name}`); continue; }
      const f = new Float32Array(bin, at, n * 18), u = new Uint8Array(bin, at, n * 72), own = goods.own[num] as THREE.MeshStandardMaterial | undefined, geos = fix !== undefined ? [this.geometry(bin, `fix${fix}`, LIST.leaves), this.geometry(bin, `fixfar${fix}`, LIST.leaves)] : [goods.near[num], goods.far[num]], light = new Uint8Array(n * 4), pair: THREE.InstancedMesh[] = []; for (let i = 0; i < n; i++) light.set(u.subarray(i * 72 + 68, i * 72 + 72), i * 4);
      for (const g0 of geos) { const g = new THREE.BufferGeometry(); for (const [a, v] of Object.entries(g0.attributes)) g.setAttribute(a, v); g.setIndex(g0.index); const m = this.many('furniture', g, fix !== undefined ? this.fitted : look(own ?? goods.things, own ? 'home' : 'thing'), n, name, light); if (fix === undefined) m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3);
        for (let i = 0; i < n; i++) { m.instanceMatrix.array.set(f.subarray(i * 18, i * 18 + 16), i * 16); if (m.instanceColor) for (let c = 0; c < 3; c++) m.instanceColor.array[i * 3 + c] = u[i * 72 + 64 + c] / 255; } m.computeBoundingSphere(); pair.push(m); }
      pair[1].visible = false; this.levels.push([pair[0], pair[1]]); } for (const key of this.put.keys()) this.one(key); }
  /** its things where the editor put them: `name.number` and x, y, z, turn (degrees), or null: taken away; all others where they were made */
  arrange(to: Map<string, Spot | null>): void { const keys = new Set([...this.put.keys(), ...to.keys()]); this.put = to; for (const key of keys) this.one(key); }
  private put = new Map<string, Spot | null>();
  private one(key: string): void { const k = key.lastIndexOf('.'), name = key.slice(0, k), i = +key.slice(k + 1), was = LIST.stuff[name]?.[i]; if (!was) return; const spot = this.put.get(key), [x, y, z, turn] = spot ?? was, a = turn * Math.PI / 180, size = spot === null ? 0 : was[4], c = Math.cos(a) * size, s = Math.sin(a) * size;
    if (was[5]) { const [n, w, d, high] = was[5]; this.work.place(n, x, y, z, w, d, spot === null ? 0 : high, a); }
    for (const m of this.levels.find(([m]) => m.name === `hero_house_${name}`) ?? []) { m.instanceMatrix.array.set([c, 0, -s, 0, 0, size, 0, 0, s, 0, c, 0, x, z, -y, 1], i * 16); m.instanceMatrix.needsUpdate = true; m.computeBoundingSphere(); m.boundingBox = null; } }
  /** which of its things a ray met */
  thingOf(o: THREE.Object3D, i: number | undefined): string | null { const l = i === undefined ? undefined : this.levels.find(([a, b]) => a === o || b === o); return l ? `${l[0].name.slice(11)}.${i}` : null; }
  isGlass(o: THREE.Object3D): boolean { return o.parent === this.groups.glass || o.name === 'hero_house_doorglass'; }
  /** the box of one of its things, in the world's axes */
  boxOf(key: string, out: THREE.Box3): boolean { const k = key.lastIndexOf('.'), i = +key.slice(k + 1), m = this.levels.find(([m]) => m.name === `hero_house_${key.slice(0, k)}`)?.[0]; if (!m) return false; if (!m.geometry.boundingBox) m.geometry.computeBoundingBox(); m.getMatrixAt(i, this.m4); out.copy(m.geometry.boundingBox!).applyMatrix4(this.m4.premultiply(this.root.matrixWorld)); return true; }
  private readonly m4 = new THREE.Matrix4();
  /** its walls hide what is behind them; its rooms' own only while they are drawn */
  private walls(part: 'building' | 'rooms', on: boolean): void { if (on === this.hides[part]) return; this.hides[part] = on; for (const o of this.groups[part].children as THREE.Mesh[]) if (o !== this.far && o.isMesh && (o.material as THREE.Material).colorWrite) occlusion.standing(o, on); }
  /** the doors where they stand now */
  private stand(): void { const a = new Float32Array(this.mem.buffer, this.work.leaves_ptr(), this.work.leaves() * 16); for (const { m, of } of this.leaves) { of.forEach((i, j) => m.instanceMatrix.array.set(a.subarray(i * 16, i * 16 + 16), j * 16)); m.instanceMatrix.needsUpdate = true; m.computeBoundingSphere(); } }
  /** the city's plant layer takes its beds, its pots and its palms as a chunk's */
  async plant(v: Vegetation | null): Promise<void> { const key = 7_900_001; if (this.veg) this.veg.detach({ key } as never, {} as never); this.veg = v; if (!v || !this.reach.plants) return; await initTrain(); const of = ['palm', 'royal'].map((n) => VEG_TREE_MODELS.findIndex((m) => m.name === n)), g = -LIST.down, beds = [...LIST.beds.map((b) => [...b, 0, 0, 0]), ...LIST.pots.map(([x, y, z, tall, ...l]) => [x - 0.1, y - 0.1, x + 0.1, y + 0.1, z, tall, ...l])];
    const P = new Planting(flat(beds), flat(LIST.trees.map(([x, y, s, k]) => [x, y, g, of[k], s])), Float32Array.from(SHRUB_MODEL_INFO, (m) => m.height * SHRUB_SCALE), Float32Array.from(this.root.matrixWorld.elements), 500, VEG_MODEL_STEP), inst = P.records(); v.attach({ key } as never, { veg: { n: inst.length / 4, inst, prm: P.looks(), cells: P.cells(), centre: [P.ox, -P.oz], genMs: 0 } } as never); P.free(); }
  /** its night lamps for the game's light system: what has no baked light (people, cars, plants, the ground about it) is lit by them; round each plant that stands indoors six, by turns near the ceiling and near the floor, for what a pale room sends at a leaf from every side (from above alone its lower fronds were black) */
  lights(): Float32Array { const out: number[] = [], pots = LIST.pots.filter(([x, y]) => x > -10 && x < 8 && Math.abs(y) < 5.5).flatMap(([x, y, z]) => { const f = z > 3 ? 3.3 : 0; return [0, 1, 2, 3, 4, 5].map((k) => { const a = 0.5 + k * 1.047; return [x + 1.7 * Math.cos(a), y + 1.7 * Math.sin(a), f + (k & 1 ? 0.06 : 2.7), 0, 0, k & 1 ? 1 : -1, k & 1 ? 120 : 190, 1]; }); }); for (const [x, y, z, dx, dy, dz, cd, round] of [...LIST.lamps, ...pots] as number[][]) { const [e, n, u] = this.world(x, y, z), c = Math.cos(this.at[3]), s = Math.sin(this.at[3]), d = [dx * c - dy * s, dx * s + dy * c]; out.push(e, u, -n, round ? 4.5 : 9, d[0], dz, -d[1], 0.05, cd * 1.06, cd * 0.95, cd * 0.75, round ? 0 : 0.55, round ? 1 : 0.15, 0, (round ? F_NO_GLOW : F_SIDE_GLOW) | F_NIGHT | F_BAKED, 0, 0, 0, 0, 0); } return Float32Array.from(out); }
  local(e: number, n: number, u: number): [number, number, number] { this.eye.set(e, u, -n).applyMatrix4(this.inverse); return [this.eye.x, -this.eye.z, this.eye.y]; }
  world(x: number, y: number, z: number): [number, number, number] { this.eye.set(x, z, -y).applyMatrix4(this.root.matrixWorld); return [this.eye.x, -this.eye.z, this.eye.y]; }
  /** which room a place is in */
  room(x: number, y: number, z: number): string | null { for (const [n, x0, y0, x1, y1, f] of LIST.rooms) if (x > x0 && x < x1 && y > y0 && y < y1 && z > f - 0.3 && z < f + 2.9) return n; return null; }
  /** its doors nearest the player as the physics has them: how many numbers changed since they were last asked for, and the numbers (a copy, to be sent) */
  bars(): number { return this.work.bars(this.at[0], this.at[1], this.at[2], this.at[3]); }
  barsNow(): Float64Array<ArrayBuffer> { return new Float64Array(this.mem.buffer as ArrayBuffer, this.work.bars_ptr(), 72).slice(); }
  solids(): Float64Array { return this.work.solids(this.at[0], this.at[1], this.at[2], this.at[3]); }
  /** a frame: what is drawn for where the eye is, and its doors */
  update(camera: THREE.Camera, dt: number, night: number): void {
    const [x, y, z] = this.local(camera.position.x, -camera.position.z, camera.position.y), d = Math.hypot(Math.max(0, -10 - x, x - 8), Math.max(0, Math.abs(y) - 5.5), Math.max(0, z - 7)), r = this.reach, g = this.groups, on = (p: Part): boolean => !this.hidden.has(p), whole = this.ready && d < r.whole;
    this.root.visible = d < r.far; if (!this.root.visible) return; for (const o of g.building.children) o.visible = (o === this.far) !== whole; g.building.visible = on('building'); g.rooms.visible = whole && d < r.rooms && on('rooms'); this.walls('rooms', g.rooms.visible); g.glass.visible = whole && on('glass'); g.doors.visible = whole && on('doors'); g.furniture.visible = d < r.things && on('furniture');
    // (what is in it comes in as one comes near it: 250 m on High)
    if (!this.asked && r.things > 0 && d < r.things * 3 + 100) { this.asked = true; void this.furnish(this.bin!, this.renderer).catch((e: unknown) => console.error('the house’s furniture', e)); }
    const plain = d > r.near; if (plain !== this.plain) { this.plain = plain; for (const [a, b] of this.levels) { a.visible = !plain; b.visible = plain; } }
    // (indoors the eye opens: slowly, as it does)
    const within = x > -10 && x < 8 && Math.abs(y) < 5.5 && z > -0.4 && z < 6.5 ? 1 : 0; this.inside += (within - this.inside) * Math.min(1, dt * 2.5); this.t.uStLamp.value.set(this.lamps * (this.shadows ? 1 : 0.62) * (0.35 + 1.0 * night + 2.6 * this.inside * (1 - night)), night * 2.0, this.inside * (1 - night), this.shadows ? 0 : 1); this.t.uMallLamps.value = this.lamps * (0.34 - 0.18 * night); this.t.uMallAt.value.copy(camera.position).sub(this.eye.set(x, z, -y)); this.t.uStGate.value.z = 0;
    if (d < 70 && this.work.tick(dt, within > 0)) this.stand(); else if (within) this.stand(); }
  /** what his mirrors show, after `update` and before the picture is drawn */
  reflect(camera: THREE.Camera, lights: LocalLights | null): void { if (!this.ready || this.hidden.has('rooms') || !this.root.visible) return; const [x, y, z] = this.local(camera.position.x, -camera.position.z, camera.position.y); if (x < -11 || x > 9 || Math.abs(y) > 6.5 || z < -0.5 || z > 7) { this.mirror.drop(); return; } this.mirror.step(x, y, z, lights); }
  stats(): { triangles: number; draws: number } { let t = 0, n = 0; this.root.traverseVisible((o) => { const m = o as THREE.InstancedMesh; if (m.isMesh) { n++; t += ((m.geometry.index?.count ?? 0) / 3) * (m.isInstancedMesh ? m.count : 1); } }); return { triangles: Math.round(t), draws: n }; }
  dispose(): void { this.mirror?.drop(); this.walls('building', false); this.walls('rooms', false); void this.plant(null); this.scene.remove(this.root); this.root.traverse((o) => { const m = o as THREE.InstancedMesh; if (m.isInstancedMesh) m.dispose(); }); this.work.free(); }
}
