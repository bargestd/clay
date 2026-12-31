// One store of placed things (docs/core/README.md part 5; the lists are made in wasm/accra-core copies.rs). A system that puts many of a few models all over the city makes a store, says its
// meshes and kinds, and hands over each chunk's placements as they come. The rest is the core's: which are near enough for which level, which the picture may show, which only throw a
// shadow into it, when the lists are due, a model made the first time it is wanted, its program drawn while the city loads, the meshes' room, what is sent to the GPU, what the game knocked
// down, the memory's account. Nobody writes a loop over placements, a view test or a refill again.
//
//   const s = new CopyStore('rooftanks', { own: 4, step: 20 });
//   const near = s.mesh({ geometry, material, name: 'props', casts: true, own: { aLook: [0, 1] } }), far = s.mesh({ geometry: () => far(), material: m2, name: 'detail_tanks', own: { color: [1, 3] } });
//   s.kind(0, { levels: [[near, 80], [far, Infinity]], lift: 0.62, ball: 0.9, high: 1.3 });
//   scene.add(s.group);  for (...) s.put(east, north, up, heading, sx, sy, sz, kind, ...own);  s.end(chunkKey);
import * as THREE from 'three';
import init, { Copies } from '../../wasm/core/accra_core.js';
import { broken } from '../../game/broken';
import { memory } from '../../stream/memory';
import { viewCull } from '../../render/viewCull';
import { warmPrograms } from '../../render/warm';
import { castApart, castCopies } from './told';

type Material = THREE.Material | THREE.Material[];
export interface CopyMesh {
  /** the model, or what makes it (once, the first time one of its kind is near); null: it comes later (`arrives`) */
  geometry: THREE.BufferGeometry | (() => THREE.BufferGeometry) | null; material: Material; /** what it casts by, where its shader moves or cuts it */ depth?: THREE.Material; name: string; casts?: boolean; receives?: boolean;
  /** what of the record's own floats goes to which attribute of a copy: from, how many. `color` is three's own instance colour */
  own?: Record<string, [number, number]>;
  /** the program is not drawn ahead while the city loads (another mesh of the store has the same one, or it stands somewhere else already) */
  cold?: boolean;
  /** with a `Chooser`: the list it draws (as many as there are meshes before it) */
  list?: number;
}
/** A kernel of a system's own that chooses its lists itself, by rules no other has (what lies in a bin, levels that overlap): the rest stays the core's. It makes them of wasm/accra-view's View
 *  and List: those the picture may show first, then those that only cast. */
export interface Chooser { count(list: number): number; seen(list: number): number; mats_ptr(list: number): number; own_ptr(list: number): number }
export interface CopyKind {
  /** each level's mesh and how far it goes (m); one with no mesh leaves a gap. Up to three, and beyond the last nothing is drawn */
  levels: [number | null, number][];
  /** for a size of 1: the middle of the ball round it over its foot, the ball, how high its shadow is thrown from (m; 0: not followed out of the picture) */
  lift: number; ball: number; high?: number;
  /** what each level's model is stretched by besides (a unit box as the far one) */
  stretch?: [number, number, number][];
}
export interface CopyOptions {
  /** floats of each record of the system's own */
  own?: number;
  /** the levels are chosen again after so much travel (m; 20) */
  step?: number;
  /** a level goes by the distance through the air, not over the ground */
  up?: boolean;
  /** records hold a whole matrix (`putWhole`): things that lean or lie on a slope */
  whole?: boolean;
  /** street things the game can knock down: left out where they stood (src/game/broken.ts) */
  breaks?: boolean;
  /** its lists come from a kernel of its own (`chooseBy`) */
  chosen?: boolean;
  /** called after each filling: what hangs on the lists */
  filled?: () => void;
}
interface Made extends CopyMesh { it: THREE.InstancedMesh | null; lie: THREE.InstancedInterleavedBuffer | null; model: THREE.BufferGeometry | null; n: number; room: number; off: boolean }

const stores: CopyStore[] = [], view = new Float32Array(33), NONE = new Float32Array(0);
/** the records of the chunk being handed over, one after another */
let hand = new Float32Array(4096), held = 0;
let mem: WebAssembly.Memory | null = null;
export const copiesReady: Promise<void> = init().then((o) => { mem = o.memory; for (const s of stores) s.begin(); });

export class CopyStore {
  readonly group = new THREE.Group();
  private core: Copies | null = null;
  private by: Chooser | null = null;
  private choose: ((view: Float32Array, eye: THREE.Vector3) => void) | null = null;
  private mem: WebAssembly.Memory | null = null;
  private readonly meshes: Made[] = [];
  private readonly kinds = new Map<number, CopyKind>();
  private readonly early = new Map<number, Float32Array>();
  private readonly own: number;
  private readonly rec: number;
  private dirty = true;
  private seenView = -1;
  private readonly at = new THREE.Vector3(Infinity, 0, 0);
  private on = true;
  private lazy = 0;
  private readonly warming: (() => boolean)[] = [];
  private readonly warmed = new Set<string>();
  /** for the tools: the last filling's time (us), placements looked at, fillings */
  readonly last = { us: 0, looked: 0, fills: 0 };

  constructor(name: string, private readonly o: CopyOptions = {}) {
    this.group.name = name; this.own = o.own ?? 0; this.rec = (o.whole ? 17 : 9) + this.own; stores.push(this); if (mem) this.begin();
    if (o.breaks) broken.onChange(() => { if (broken.near(broken.lastX, broken.lastY, 0.05)) { this.core?.lose(broken.lastX, -broken.lastY, 0.6); this.dirty = true; } });
  }
  /** @internal the module is in */
  begin(): void {
    if (this.core || this.o.chosen) return; const c = this.core = new Copies(this.own, this.o.whole === true);
    for (const m of this.meshes) c.mesh(m.casts === true); for (const [k, v] of this.kinds) this.tell(k, v); for (const [k, v] of this.early) c.set(k, v); this.early.clear(); this.dirty = true;
  }

  mesh(m: CopyMesh): number {
    const made: Made = { ...m, it: null, lie: null, model: null, n: 0, room: 0, off: false }; this.meshes.push(made); this.core?.mesh(m.casts === true);
    if (typeof m.geometry === 'function') this.lazy++; else if (m.geometry) this.model(made, m.geometry); return this.meshes.length - 1;
  }
  /** a mesh's model has come in */
  arrives(k: number, g: THREE.BufferGeometry): void { this.model(this.meshes[k], g); this.dirty = true; }
  /** the kernel its lists come from, that kernel's memory, and what has them chosen: `view` is viewCull's 33 floats, `eye` in three's axes */
  chooseBy(by: Chooser, memory: WebAssembly.Memory, choose: (view: Float32Array, eye: THREE.Vector3) => void): void { this.by = by; this.mem = memory; this.choose = choose; this.dirty = true; }
  /** what its lists are made of has changed: they are filled at the next frame */
  touch(): void { this.dirty = true; }
  /** a kind, or that kind from now on (its near model has come in) */
  kind(id: number, k: CopyKind): void { this.kinds.set(id, k); if (this.core) this.tell(id, k); }
  private tell(id: number, k: CopyKind): void {
    this.core!.kind(id, new Int32Array(k.levels.map((l) => l[0] ?? -1)), new Float32Array(k.levels.map((l) => Math.min(l[1], 1e6))), k.lift, k.ball, k.high ?? 0, new Float32Array(k.stretch?.flat() ?? [])); this.dirty = true;
  }

  /** one placement of the chunk being handed over: east, north, up (m), its heading (radians clockwise from north), its size, its kind and the system's own floats */
  put(x: number, y: number, z: number, heading: number, sx: number, sy: number, sz: number, kind: number, a = 0, b = 0, c = 0, d = 0): void {
    const n = this.rec; if (held + n > hand.length) { const h = new Float32Array(hand.length * 2); h.set(hand); hand = h; }
    const h = hand, i = held; h[i] = x; h[i + 1] = z; h[i + 2] = -y; h[i + 3] = Math.cos(heading); h[i + 4] = -Math.sin(heading); h[i + 5] = sx; h[i + 6] = sy; h[i + 7] = sz; h[i + 8] = kind;
    const w = this.own; if (w > 0) h[i + 9] = a; if (w > 1) h[i + 10] = b; if (w > 2) h[i + 11] = c; if (w > 3) h[i + 12] = d; held += n;
  }
  /** the same for a store of whole matrices: sixteen floats of `m` from `at`, in three's axes */
  putWhole(m: ArrayLike<number>, at: number, kind: number, a = 0, b = 0, c = 0, d = 0): void {
    const n = this.rec; if (held + n > hand.length) { const h = new Float32Array(hand.length * 2); h.set(hand); hand = h; }
    const h = hand, i = held; for (let k = 0; k < 16; k++) h[i + k] = m[at + k]; h[i + 16] = kind; const w = this.own; if (w > 0) h[i + 17] = a; if (w > 1) h[i + 18] = b; if (w > 2) h[i + 19] = c; if (w > 3) h[i + 20] = d; held += n;
  }
  /** all of a chunk's placements are handed over: they stand in place of what it had (none: it is empty) */
  end(chunk: number): void { const n = held; held = 0; this.set(chunk, n ? hand.subarray(0, n) : null); }
  /** a chunk's records already packed as the kernel wants them (docs in copies.rs); null: gone */
  set(chunk: number, recs: Float32Array | null): void {
    if (recs && recs.length % this.rec) throw new Error(`${this.group.name}: ${recs.length} floats are no whole records of ${this.rec}`);
    if (this.core) this.core.set(chunk, recs ?? NONE); else if (recs?.length) this.early.set(chunk, recs.slice()); else this.early.delete(chunk); this.dirty = true;
  }
  /** all of it drawn or not (an editor's eye, too high up): nothing is chosen for it meanwhile */
  setShown(on: boolean): void { if (on === this.on) return; this.on = on; this.dirty = true; for (const m of this.meshes) if (m.it) m.it.visible = on && !m.off && m.n > 0; }
  /** one of its meshes drawn or not */
  showMesh(k: number, on: boolean): void { const m = this.meshes[k]; m.off = !on; if (m.it) m.it.visible = this.on && on && m.n > 0; }
  /** copies in a mesh's list now, those of them the picture may show, and the mesh */
  count(m: number): number { return this.meshes[m].n; }
  seen(m: number): number { return this.meshes[m].it?.count ?? 0; }
  /** copies in the lists of these meshes together */
  counts(ms: readonly number[]): number { let n = 0; for (const m of ms) n += this.meshes[m].n; return n; }
  get draws(): number { let n = 0; for (const m of this.meshes) if (m.n) n++; return n; }
  get placed(): number { return this.core?.placed() ?? 0; }

  /** a mesh's model is here */
  private model(m: Made, g: THREE.BufferGeometry): void {
    m.model = g; if (!g.boundingSphere) g.computeBoundingSphere(); if (m.cold) return;
    // (one program a material, what a copy carries and whether it casts: one of no size drawn with the scene until the program and its shadow's have been used: src/render/warm.ts)
    const mats = Array.isArray(m.material) ? m.material : [m.material], key = `${mats.map((x) => x.uuid)}|${Object.keys(m.own ?? {})}|${!!m.casts}|${Object.keys(g.attributes)}`;
    if (this.warmed.has(key)) return; this.warmed.add(key); const w = this.make(m, 1); w.setMatrixAt(0, new THREE.Matrix4().makeScale(0, 0, 0)); w.count = 1; w.visible = true; this.warming.push(warmPrograms(this.group, [w], true));
  }
  private make(m: Made, cap: number): THREE.InstancedMesh {
    const src = m.model!, g = new THREE.BufferGeometry();
    for (const [k, a] of Object.entries(src.attributes)) g.setAttribute(k, a);
    g.setIndex(src.getIndex()); for (const a of src.groups) g.addGroup(a.start, a.count, a.materialIndex); g.boundingSphere = src.boundingSphere; g.boundingBox = src.boundingBox; g.drawRange = src.drawRange;
    const it = new THREE.InstancedMesh(g, m.material as THREE.Material, cap); it.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    // (the records' own floats lie in the GPU's buffer as the kernel lays them, each attribute a slice of every record)
    m.lie = null; if (m.own) { const b = m.lie = new THREE.InstancedInterleavedBuffer(new Float32Array(cap * this.own), this.own); b.setUsage(THREE.DynamicDrawUsage);
      for (const [k, [from, size]] of Object.entries(m.own)) { const a = new THREE.InterleavedBufferAttribute(b, size, from); if (k === 'color') it.instanceColor = a as unknown as THREE.InstancedBufferAttribute; else g.setAttribute(k, a); } }
    it.frustumCulled = false;     // core: its boxes are of its copies, not of the model at 0, 0 (src/core/scene)
    it.matrixAutoUpdate = false; it.name = m.name; it.castShadow = m.casts === true; it.receiveShadow = m.receives !== false; if (m.casts) castApart(it); if (m.depth) it.customDepthMaterial = m.depth; return it;
  }
  private grow(m: Made, n: number): void {
    if (m.it) { this.group.remove(m.it); m.it.dispose(); memory.remove(this.group.name, m.room * this.bytes(m)); }
    m.room = Math.max(16, Math.ceil(n * 1.5)); m.it = this.make(m, m.room); m.it.count = 0; m.it.visible = false; memory.add(this.group.name, m.room * this.bytes(m)); this.group.add(m.it);
  }
  private bytes(m: Made): number { return 64 + (m.own ? 4 * this.own : 0); }

  /** it is gone for good: its meshes, their room, its records */
  dispose(): void { for (const m of this.meshes) { if (m.it) { this.group.remove(m.it); m.it.dispose(); memory.remove(this.group.name, m.room * this.bytes(m)); } m.model?.dispose(); } const i = stores.indexOf(this); if (i >= 0) stores.splice(i, 1); this.core?.free(); this.core = null; }

  /** @internal */
  frame(p: THREE.Vector3): void {
    for (let i = this.warming.length - 1; i >= 0; i--) if (this.warming[i]()) this.warming.splice(i, 1);
    const c = this.by ?? this.core; if (!c || !this.on) return;
    // (a model still to be made, one a frame, once anything of the store stands somewhere: those wanted now first)
    if (this.lazy && this.core?.placed()) { let k = -1; for (let i = 0; i < this.meshes.length; i++) if (!this.meshes[i].model && (k < 0 || c.count(i) > c.count(k))) k = i; const m = this.meshes[k]; this.lazy--; this.model(m, (m.geometry as () => THREE.BufferGeometry)()); this.dirty = true; }
    if (!this.dirty && this.seenView === viewCull.version && this.at.distanceToSquared(p) < this.step * this.step) return;
    this.dirty = false; this.seenView = viewCull.version; this.at.copy(p); const t = performance.now(); viewCull.pack(view, 0); if (this.choose) this.choose(view, p); else this.core!.fill(view, p.x, p.y, p.z, !this.o.up); const from = this.mem ?? mem!;
    for (let k = 0; k < this.meshes.length; k++) {
      const m = this.meshes[k], l = m.list ?? k, n = m.model ? c.count(l) : 0, seen = c.seen(l); m.n = n; if (n > (m.it ? m.room : 0)) this.grow(m, n); const it = m.it; if (!it) continue;
      if (n) {
        // (whole: on this driver a part of a buffer in use costs a copy of the rest)
        const im = it.instanceMatrix, buf = from.buffer; (im.array as Float32Array).set(new Float32Array(buf, c.mats_ptr(l), n * 16)); im.needsUpdate = true;
        if (m.lie) { (m.lie.array as Float32Array).set(new Float32Array(buf, c.own_ptr(l), n * this.own)); m.lie.needsUpdate = true; }
      }
      it.count = n ? seen : 0; if (m.casts) castCopies(it, n); it.visible = !m.off && n > 0;
    }
    this.last.us = (performance.now() - t) * 1000; this.last.looked = this.core?.looked ?? 0; this.last.fills++; this.o.filled?.();
  }
  private get step(): number { return this.o.step ?? 20; }
}
/** once a frame, after viewCull has the camera: every store that is due */
export function fillCopies(eye: THREE.Vector3): void { for (const s of stores) s.frame(eye); }
/** for the tools */
export const copyStores: readonly CopyStore[] = stores;
