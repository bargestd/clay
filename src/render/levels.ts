// Placements drawn at levels of detail (src/render/placedAssets.ts; the boats': src/render/craft.ts): a batch has a mesh a level, and
// each placement is in one of them, by how far off the eye is for its size. Which one, and each level's instances side by side, is
// Rust's (wasm/accra-sea levels.rs): one call when the eye has moved half a metre, one a batch when the water's answers come (some
// twenty times a second). Here are only the buffers: nothing is made after a batch is built, and a level with nothing in it is not
// drawn.
import * as THREE from 'three';
import * as built from '../wasm/sea/accra_sea.js';
import { initSea, seaMemory } from './gpuocean/sea';

/** an instance's numbers, stream by stream (levels.rs STREAMS), and the attributes they are in the kit's floating program */
export const MATRIX = 0, COLOUR = 1;
const NAMES = ['', '', 'aWL', 'aBuoy', 'aBuoyV', 'aWave'], RIDES = 3;
const NONE = new Float32Array(0);

export interface Level { meshes: THREE.InstancedMesh[]; attrs: (THREE.InstancedBufferAttribute | null)[]; views: (Float32Array | null)[] }
export interface Leveled { at: number; ids: string[]; levels: Level[]; /** in the draw range */ shown: boolean; /** boats under way */ goes?: boolean; /** the water has moved them while they were not shown */ late?: boolean }

export class Levels {
  static ready = initSea;
  private readonly k = new built.Levels();
  private readonly sizes = built.Levels.streams();
  private readonly list: Leveled[] = [];
  private readonly of = new Map<THREE.Object3D, [Leveled, number]>();
  private heap: ArrayBufferLike | null = null;
  private readonly eye = new THREE.Vector3(NaN, NaN, NaN);

  /** `times`: the distances of the models' levels so many times as far (Quality.assetLods) */
  constructor(private readonly times: number) {}

  /** a batch: its placements' matrices and colours, their waterlines (null: not afloat), whether the water stands at their sides, and
   *  from how far off its leaner levels are drawn */
  add(ids: string[], m: Float32Array, c: Float32Array | null, line: Float32Array | null, waved: boolean, far: readonly number[]): Leveled {
    const at = this.k.add(m, c ?? NONE, line ?? NONE, waved, Float32Array.from(far)), n = ids.length;
    const b: Leveled = { at, ids, shown: true, levels: Array.from({ length: far.length + 1 }, (_, l) => ({ meshes: [], views: [],
      attrs: [...this.sizes].map((size, s) => (this.k.ptr(at, l, s) ? new THREE.InstancedBufferAttribute(new Float32Array(n * size), size).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute : null)) })) };
    this.list.push(b);
    this.heap = null;
    return b;
  }
  /** a part of a batch's level: `mesh` has its matrices and colours, its geometry (its own) the rest */
  dress(b: Leveled, level: number, mesh: THREE.InstancedMesh): void {
    const l = b.levels[level];
    mesh.instanceMatrix = l.attrs[MATRIX]!;
    mesh.instanceColor = l.attrs[COLOUR];
    for (let s = COLOUR + 1; s < l.attrs.length; s++) if (l.attrs[s]) mesh.geometry.setAttribute(NAMES[s], l.attrs[s]!);
    l.meshes.push(mesh);
    this.of.set(mesh, [b, level]);
  }
  /** the kernel's memory is another when it has grown */
  private look(): void {
    const heap = seaMemory().buffer;
    if (heap === this.heap) return;
    this.heap = heap;
    for (const b of this.list) b.levels.forEach((l, i) => { l.views = l.attrs.map((a, s) => (a ? new Float32Array(heap, this.k.ptr(b.at, i, s), b.ids.length * this.sizes[s]) : null)); });
  }
  private send(l: Level, from: number, to = l.attrs.length): void {
    for (let s = from; s < to; s++) { const a = l.attrs[s]; if (a) { a.array.set(l.views[s]!); a.needsUpdate = true; } }
  }
  /** where the eye was last said to be */
  get from(): THREE.Vector3 { return this.eye; }
  /** the eye is at `eye` */
  pick(eye: THREE.Vector3, again = false): void {
    if (!again && eye.distanceToSquared(this.eye) < 0.25) return;
    this.eye.copy(eye);
    this.lay();
  }
  private lay(): void {
    const n = this.k.pick(this.eye.x, this.eye.y, this.eye.z, this.times);
    if (!n) return;
    this.look();
    for (let i = 0; i < n; i++) {
      const b = this.list[this.k.changed(i)];
      for (let j = 0; j < b.levels.length; j++) {
        const l = b.levels[j], count = this.k.count(b.at, j);
        for (const m of l.meshes) { m.count = count; m.visible = b.shown && count > 0; }
        if (count) this.send(l, 0);
      }
    }
  }
  show(b: Leveled, on: boolean): void {
    b.shown = on;
    for (const l of b.levels) for (const m of l.meshes) m.visible = on && m.count > 0;
  }
  /** what the water does with a floating batch (src/gen/place/buoy.ts) */
  ride(b: Leveled, r: { a: Float32Array; v: Float32Array; w?: Float32Array }): void {
    // (boats under way that are out of the picture for now are told all the same: they come back into it as the water has them)
    if (!b.shown && !b.goes) return;
    this.k.ride(b.at, r.a, r.v, r.w ?? NONE);
    if (!b.shown) { b.late = true; return; }
    this.look();
    for (const l of b.levels) if (l.meshes.length && l.meshes[0].count) this.send(l, RIDES);
  }
  /** boats under way (src/render/water/boatRuns.ts), `first` the batch's first among the runs': where they are now, every frame, seen from `eye` */
  go(b: Leveled, runs: InstanceType<typeof built.BoatRuns>, first: number, eye: { x: number; y: number; z: number }): void {
    b.goes = true;
    const other = this.k.go(b.at, runs, first, eye.x, eye.y, eye.z, this.times), all = other || b.late === true;
    b.late = false;
    this.look();
    for (let j = 0; j < b.levels.length; j++) {
      const l = b.levels[j], count = this.k.count(b.at, j);
      if (other) for (const m of l.meshes) { m.count = count; m.visible = b.shown && count > 0; }
      if (count) this.send(l, MATRIX, all ? undefined : MATRIX + 1);
    }
  }
  /** one of them dragged */
  put(b: Leveled, k: number, m: THREE.Matrix4): void { this.k.put(b.at, k, Float32Array.from(m.elements)); this.lay(); }
  /** whose the `i`th instance of a mesh is */
  whose(mesh: THREE.Object3D, i: number): string | undefined {
    const o = this.of.get(mesh);
    return o && o[0].ids[this.k.whose(o[0].at, o[1], i)];
  }
  get batches(): readonly Leveled[] { return this.list; }
  dispose(): void { this.k.free(); this.list.length = 0; this.of.clear(); }
}

/** a model's geometry once more, for streams of its own beside the model's: the model's buffers are shared, not copied */
export function sharing(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const o = new THREE.BufferGeometry();
  for (const [k, a] of Object.entries(g.attributes)) o.setAttribute(k, a);
  if (g.index) o.setIndex(g.index);
  o.boundingSphere = g.boundingSphere; o.boundingBox = g.boundingBox;
  o.userData.shared = Object.keys(g.attributes);
  return o;
}
/** gives back what is its own (three deletes every buffer a geometry still has when it goes) */
export function unshare(o: THREE.BufferGeometry): void {
  for (const k of (o.userData.shared as string[] | undefined) ?? []) o.deleteAttribute(k);
  if (o.userData.shared) o.index = null;
  o.dispose();
}
