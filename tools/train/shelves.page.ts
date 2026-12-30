// Runs in the train's page (tools/train/shelfshot.mjs): each shelf's rows of goods (the mall's own), laid as station.rs lays them, taken by the supermarket's camera (tools/mall/racks.page.ts).
import * as THREE from 'three';
import { Goods } from '../../src/mall/goods';
import { SHELF_CELL, SHELF_TILT, SHELF_VIEWS, shelfAt } from '../../src/rail/shelves';
import { take } from '../mall/racks.page';
export async function shoot(renderer: THREE.WebGLRenderer, v: { rows: number[][]; shows: number[][]; pieces: number[][]; bin: string }): Promise<{ colour: string; inside: string }[]> {
  const goods = await Goods.load(renderer, 2, { value: 1 }), bin = Uint8Array.from(atob(v.bin), (c) => c.charCodeAt(0)).buffer;
  const near = v.pieces.map(([o, nv, ni]) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(bin, o, nv * 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(bin, o + nv * 12, nv * 4), 4, true)); g.setAttribute('tint', new THREE.BufferAttribute(new Uint8Array(bin, o + nv * 16, nv * 4), 4, true)); g.setIndex(new THREE.BufferAttribute(new Uint16Array(bin, o + nv * 20, ni), 1)); return g; });
  // (a row: its shelf, its kind, where, its turn, then the three numbers its shader reads)
  const to = v.shows.map((s) => shelfAt(s).invert()), of = (i: number, k: number): number[][] => v.rows.filter((r) => r[0] === i && r[1] === k), m = new THREE.Matrix4();
  const core = { rack_design: (k: number) => k, rack_designs: () => Float32Array.from(v.shows.flatMap((s, i) => [i, s[4], s[5], s[6]])), rack_goods: (i: number, k: number) => Float32Array.from(of(i, k).flatMap(([, , x, y, z, turn]) => m.makeRotationY(turn).setPosition(x, z, -y).premultiply(to[i]).elements.slice())), rack_goods_looks: (i: number, k: number) => Uint8Array.from(of(i, k).flatMap((r) => [r[6], r[7], r[8], 0])) };
  console.log(`shelves: ${v.shows.length}, ${v.rows.length} rows, ${v.rows.reduce((t, r) => t + near[r[1]].index!.count / 3, 0)} triangles as they are made`);
  return take(renderer, core, goods.rows, near, 0, v.shows.map((_, i) => i), { views: SHELF_VIEWS, cell: SHELF_CELL, tilt: SHELF_TILT, more: [], fine: true });
}
