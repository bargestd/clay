// The dummies: every item drawn from the primitives it was described with, one instanced mesh per primitive kind
// (boxes, spheres, cylinders; a capsule is a cylinder and two spheres), flat colours, no textures. Each frame the
// items' poses are read from two snapshots and drawn between them (the client's `between`).
//
// Cost (perf-gate): three draws (and three in each shadow pass) whatever the count; per frame one matrix product per
// primitive, written straight into the instance buffers; nothing allocated per frame.
import * as THREE from 'three';
import { H, ITEM_REC, P, SNAP_HEAD, genOf, stateOf, type ItemDesc, type Prim } from './protocol';

type Kind = 'box' | 'sphere' | 'cyl';
interface Inst { kind: Kind; index: number }
interface Drawn { desc: ItemDesc; insts: Inst[]; locals: THREE.Matrix4[] }

/** flat colours for the materials (protocol MATERIALS order) */
export const MATERIAL_COLOURS = [0xb8b8b8, 0x9a9c9f, 0xb07a45, 0x8f99a6, 0x2b2b2e, 0x9fd3e6, 0xe8603c, 0xd8f0ff, 0xe0b48a, 0xf2e6a0, 0x4a4a4f,
  0x6b4f33, 0x26262a, 0xc0c4c8, 0x3a3a3e, 0xd0d6dc];

/** tints a description can ask for (Prim.tint; 0: the material's colour) */
export const TINTS = [0, 0xf2c230, 0x2a2a2a, 0xe8e8e8, 0xd9483b, 0x3a7bd5, 0x4caf50, 0xff9800, 0x8e6bbf, 0x5d4037, 0x90a4ae, 0xffe082, 0x26a69a];

export class Dummies {
  readonly group = new THREE.Group();
  /** items not drawn (the page draws its own ground) */
  readonly skip = new Set<number>();
  private meshes: Record<Kind, THREE.InstancedMesh>;
  private owners: Record<Kind, Int32Array>;
  private used: Record<Kind, number> = { box: 0, sphere: 0, cyl: 0 };
  private drawn = new Map<number, Drawn>();
  /** each item's position as last drawn, by id */
  private at: Float32Array;
  private m = new THREE.Matrix4();
  private p = new THREE.Vector3();
  private q = new THREE.Quaternion();
  private q2 = new THREE.Quaternion();
  private s = new THREE.Vector3(1, 1, 1);
  private c = new THREE.Color();
  /** a colour for an item's primitive (the page may replace it) */
  colourOf = (d: ItemDesc, p: Prim): number => (p.tint > 0 ? TINTS[p.tint % TINTS.length] : MATERIAL_COLOURS[d.material] ?? 0xb8b8b8);

  constructor(readonly capacity = 8192) {
    this.at = new Float32Array(capacity * 3);
    const mat =() => new THREE.MeshStandardMaterial({ roughness: 0.78, metalness: 0.0, flatShading: true });
    const make = (g: THREE.BufferGeometry) => {
      const im = new THREE.InstancedMesh(g, mat(), capacity);
      im.count = 0;
      im.castShadow = true;
      im.receiveShadow = true;
      im.frustumCulled = false;
      im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      im.setColorAt(0, new THREE.Color(1, 1, 1));
      this.group.add(im);
      return im;
    };
    this.meshes = {
      box: make(new THREE.BoxGeometry(2, 2, 2)),
      sphere: make(new THREE.SphereGeometry(1, 18, 12)),
      cyl: make(new THREE.CylinderGeometry(1, 1, 2, 18, 1)),
    };
    this.owners = { box: new Int32Array(capacity), sphere: new Int32Array(capacity), cyl: new Int32Array(capacity) };
  }

  private alloc(kind: Kind, item: number, colour: number): number {
    const i = this.used[kind]++;
    if (i >= this.capacity) { this.used[kind]--; return -1; }
    this.owners[kind][i] = item;
    this.meshes[kind].setColorAt(i, this.c.set(colour));
    this.meshes[kind].count = this.used[kind];
    if (this.meshes[kind].instanceColor) this.meshes[kind].instanceColor!.needsUpdate = true;
    return i;
  }

  add(d: ItemDesc): void {
    this.remove(d.id);
    const insts: Inst[] = [], locals: THREE.Matrix4[] = [];
    const put = (kind: Kind, colour: number, pos: THREE.Vector3, rot: THREE.Quaternion, scale: THREE.Vector3) => {
      const index = this.alloc(kind, d.id, colour);
      if (index < 0) return;
      insts.push({ kind, index });
      locals.push(new THREE.Matrix4().compose(pos, rot, scale));
    };
    for (const p of d.prims) {
      const colour = this.colourOf(d, p);
      const pos = new THREE.Vector3(...p.pos), rot = new THREE.Quaternion(...p.rot);
      const [a, b, c] = p.dims;
      // (a plane without end is a floor: the page draws its own)
      if (p.shape === P.plane) continue;
      if (p.shape === P.sphere) put('sphere', colour, pos, rot, new THREE.Vector3(a, a, a));
      else if (p.shape === P.cylinder) put('cyl', colour, pos, rot, new THREE.Vector3(b, a, b));
      else if (p.shape === P.capsule) {
        put('cyl', colour, pos, rot, new THREE.Vector3(b, a, b));
        const up = new THREE.Vector3(0, a, 0).applyQuaternion(rot);
        put('sphere', colour, pos.clone().add(up), rot, new THREE.Vector3(b, b, b));
        put('sphere', colour, pos.clone().sub(up), rot, new THREE.Vector3(b, b, b));
      } else put('box', colour, pos, rot, new THREE.Vector3(a, b, c));
    }
    this.drawn.set(d.id, { desc: d, insts, locals });
  }

  remove(id: number): void {
    const dr = this.drawn.get(id);
    if (!dr) return;
    // (each instance's slot is filled with the last instance of its mesh)
    for (const inst of [...dr.insts].sort((x, y) => y.index - x.index)) {
      const mesh = this.meshes[inst.kind], owners = this.owners[inst.kind];
      const last = --this.used[inst.kind];
      if (inst.index !== last) {
        const moved = owners[last];
        owners[inst.index] = moved;
        mesh.instanceMatrix.array.copyWithin(inst.index * 16, last * 16, last * 16 + 16);
        if (mesh.instanceColor) mesh.instanceColor.array.copyWithin(inst.index * 3, last * 3, last * 3 + 3);
        const other = this.drawn.get(moved);
        if (other) for (const o of other.insts) if (o.kind === inst.kind && o.index === last) o.index = inst.index;
      }
      mesh.count = this.used[inst.kind];
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
    this.drawn.delete(id);
  }

  clear(): void {
    for (const id of [...this.drawn.keys()]) this.remove(id);
  }

  has(id: number): boolean {
    return this.drawn.has(id);
  }

  /** items drawn (the skipped ones not counted) */
  count(): number {
    return this.drawn.size - this.skip.size;
  }

  desc(id: number): ItemDesc | undefined {
    return this.drawn.get(id)?.desc;
  }

  /** Draws every item between the snapshots `a` (older) and `b` (newer), `t` of the way. */
  update(a: Float32Array, b: Float32Array, t: number): void {
    const slotsB = b[H.slots];
    const slotsA = a[H.slots];
    for (const [id, dr] of this.drawn) {
      if (this.skip.has(id) || id >= slotsB) { this.hide(dr); continue; }
      const ob = SNAP_HEAD + id * ITEM_REC;
      const sb = b[ob];
      if (stateOf(sb) === 0 || genOf(sb) !== dr.desc.gen) { this.hide(dr); continue; }
      const oa = SNAP_HEAD + id * ITEM_REC;
      const useA = id < slotsA && stateOf(a[oa]) !== 0 && genOf(a[oa]) === dr.desc.gen;
      const k = useA ? t : 1;
      this.p.set(b[ob + 1], b[ob + 2], b[ob + 3]);
      this.q.set(b[ob + 4], b[ob + 5], b[ob + 6], b[ob + 7]);
      if (useA && k < 1) {
        this.p.set(a[oa + 1] + (b[ob + 1] - a[oa + 1]) * k, a[oa + 2] + (b[ob + 2] - a[oa + 2]) * k, a[oa + 3] + (b[ob + 3] - a[oa + 3]) * k);
        this.q2.set(a[oa + 4], a[oa + 5], a[oa + 6], a[oa + 7]);
        this.q2.slerp(this.q, k);
        this.q.copy(this.q2);
      }
      if (id < this.capacity) this.p.toArray(this.at, id * 3);
      this.m.compose(this.p, this.q, this.s);
      for (let i = 0; i < dr.insts.length; i++) {
        const inst = dr.insts[i];
        const arr = this.meshes[inst.kind].instanceMatrix.array as Float32Array;
        this.tmp.multiplyMatrices(this.m, dr.locals[i]);
        this.tmp.toArray(arr, inst.index * 16);
      }
    }
    for (const k of ['box', 'sphere', 'cyl'] as Kind[]) this.meshes[k].instanceMatrix.needsUpdate = true;
  }
  private tmp = new THREE.Matrix4();
  private zero = new THREE.Matrix4().makeScale(0, 0, 0);

  private hide(dr: Drawn): void {
    for (const inst of dr.insts) this.zero.toArray(this.meshes[inst.kind].instanceMatrix.array as Float32Array, inst.index * 16);
  }

  /** Where an item was drawn by the last `update` (false when it is not drawn). */
  drawnAt(id: number, pos: THREE.Vector3): boolean {
    if (!this.drawn.has(id) || id >= this.capacity) return false;
    pos.fromArray(this.at, id * 3);
    return true;
  }

  /** The world pose of an item in the newest snapshot (null when it is not there). */
  poseOf(snap: Float32Array, id: number, pos: THREE.Vector3, rot?: THREE.Quaternion): boolean {
    if (id >= snap[H.slots]) return false;
    const o = SNAP_HEAD + id * ITEM_REC;
    if (stateOf(snap[o]) === 0) return false;
    pos.set(snap[o + 1], snap[o + 2], snap[o + 3]);
    rot?.set(snap[o + 4], snap[o + 5], snap[o + 6], snap[o + 7]);
    return true;
  }
}
