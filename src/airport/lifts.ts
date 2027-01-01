// The terminal's lifts (wasm/accra-airport terminal.rs): the mall's own, doors, buttons and cabin model and all (wasm/accra-rooms lift.rs, public/textures/mall_home.bin), each in a shaft of the
// airport's. All of them are held by the check-in hall's core, which the other parts are joined to. What does not move is not sent again.
import * as THREE from 'three';
import { memory } from '../stream/memory';
import type { Hall as Core, Piece } from '../wasm/airport/accra_airport.js';

export class Lifts {
  readonly group = new THREE.Group();
  private readonly leaves: THREE.Object3D[][] = [];
  private readonly signs: THREE.Mesh[][] = [];
  private readonly lit: number[] = [];
  constructor(private readonly core: Core, solid: THREE.Material, cabin: { geometry: THREE.BufferGeometry; material: THREE.Material } | null) {
    this.group.name = 'airport lifts'; const at = new THREE.Matrix4();
    const mesh = (p: Piece, name: string): THREE.Mesh => {
      const g = new THREE.BufferGeometry(), pos = p.positions(), ix = p.index(), put = pos.length / 3 < 65536 ? Uint16Array.from(ix) : ix; g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(p.normals(), 4, true)); g.setAttribute('tint', new THREE.BufferAttribute(p.colours(), 4, true)); g.setIndex(new THREE.BufferAttribute(put, 1));
      p.free(); memory.add('airport lifts', pos.byteLength * 1.7 + put.byteLength); const m = new THREE.Mesh(g, solid); m.name = name; m.matrixAutoUpdate = false; return m;
    };
    for (let i = 0; i < core.lifts(); i++) {
      const n = core.lift_leaves(i), row: THREE.Object3D[] = []; this.group.add(mesh(core.lift_piece(i, 0), `lift ${i} shaft`));
      for (let k = 0; k < n; k++) { const m = mesh(core.lift_piece(i, k + 1), `lift ${i} leaf ${k}`); m.matrix.fromArray(core.leaf_place(i, k)); row.push(m); this.group.add(m); }
      // (the cabin's own model rides with its leaf, the one that only goes up and down: the mall's list has it last)
      const car = core.lift_car(i);
      if (cabin) { const o = new THREE.InstancedMesh(cabin.geometry, cabin.material, 1); o.setMatrixAt(0, at.fromArray(core.leaf_place(i, car)).invert().multiply(new THREE.Matrix4().fromArray(core.lift_cabin(i)))); o.setColorAt(0, new THREE.Color(1, 0.98, 1)); o.name = `lift ${i} cabin`; o.matrixAutoUpdate = false; row[car].add(o); }
      this.signs.push([...core.lift_signs(i)].map((rides, k) => { const s = mesh(core.lift_piece(i, n + 1 + k), `lift ${i} sign ${k}`); s.visible = false; (rides ? row[car] : this.group).add(s); return s; })); this.leaves.push(row); this.lit.push(-1);
    }
    this.group.updateMatrixWorld(true);
  }
  /** `dt` seconds later, who is about (x, y, z of their feet each) */
  tick(dt: number, who: Float32Array): void {
    const o = this.core.lifts_step(dt, who); for (let i = 0; i < o.length; i += 18) { const m = this.leaves[o[i]][o[i + 1]]; m.matrix.fromArray(o, i + 2); m.updateMatrixWorld(true); }
    for (let i = 0; i < this.lit.length; i++) { const l = this.core.lift_lit(i); if (l !== this.lit[i]) { this.lit[i] = l; this.signs[i].forEach((s, k) => { s.visible = (l >> k & 1) === 1; }); } }
  }
}
