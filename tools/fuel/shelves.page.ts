// Runs in the stations' page (tools/fuel/shelves.mjs): the goods of each rack of src/fuel/shelves.ts as the supermarket has them, taken by the supermarket's camera (tools/mall/racks.page.ts).
import * as THREE from 'three';
import { SHELF_CELL, SHELF_VIEWS, SHELVES } from '../../src/fuel/shelves';
import { Branches } from '../../src/mall/branch';
import { SHOPS } from '../../src/mall';
import { take } from '../mall/racks.page';
type Inside = { fitout: { rowsNear: THREE.BufferGeometry[]; firstRow: number }; goods: { rows: THREE.Material } };
const b64 = (u: Uint8Array): string => { let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s); };
/** every design's goods as one mesh (src/fuel/shelves.ts ShelfGoods): of each row's piece only the things that are there; each vertex with the number of its row, whose place and products are in the table */
function baked(core: { rack_design(k: number): number; rack_goods(i: number, k: number): Float32Array; rack_goods_looks(i: number, k: number): Uint8Array }, near: THREE.BufferGeometry[], first: number): { bin: string; said: string } {
  const head: number[] = [SHELVES.length], parts: Uint8Array[] = [], said: string[] = []; let at = 0; const put = (a: ArrayBufferView): void => { const u = new Uint8Array(a.buffer, a.byteOffset, a.byteLength); parts.push(u); at += u.length; if (at % 4) { const p = new Uint8Array(4 - at % 4); parts.push(p); at += p.length; } };
  for (const [key] of SHELVES) {
    const i = core.rack_design(key), rows: number[] = [], pos: number[] = [], nrm: number[] = [], tint: number[] = [], ix: number[] = []; let row = 0;
    near.forEach((g, k) => {
      const m = core.rack_goods(i, first + k), c = core.rack_goods_looks(i, first + k), P = g.getAttribute('position'), N = g.getAttribute('normal') as THREE.InterleavedBufferAttribute, T = g.getAttribute('tint'), I = g.index!;
      for (let r = 0; r * 16 < m.length; r++, row++) {
        const q = m.subarray(r * 16, r * 16 + 16); if (Math.hypot(q[0] - 1, q[5] - 1, q[10] - 1, q[2], q[8]) > 1e-4) throw new Error(`shelves: a row of ${key.toString(16)} is turned`);
        const n = c[r * 4 + 1] & 15, deep = c[r * 4 + 1] >> 4 & 3; rows.push(q[12], q[13], q[14], 0, c[r * 4] / 255, c[r * 4 + 1] / 255, c[r * 4 + 2] / 255, 0);
        const to = new Map<number, number>(), B = (v: number, o: number): number => Math.round(T.getComponent(v, o) * 255);
        for (let t = 0; t < I.count; t += 3) { const v = I.getX(t); if (B(v, 3) !== 3 && (B(v, 0) >= n || B(v, 1) >= deep)) continue;
          for (let j = 0; j < 3; j++) { const u = I.getX(t + j); let w = to.get(u); if (w === undefined) { w = pos.length / 3; to.set(u, w); pos.push(P.getX(u), P.getY(u), P.getZ(u)); nrm.push(...[0, 1, 2].map((o) => Math.round(N.getComponent(u, o) * 127)), row); tint.push(...[0, 1, 2, 3].map((o) => B(u, o))); } ix.push(w); } }
      }
    });
    if (row > 127) throw new Error(`shelves: ${row} rows`);
    head.push(pos.length / 3, ix.length, row); put(new Float32Array(pos)); put(new Int8Array(nrm)); put(new Uint8Array(tint)); put(pos.length / 3 < 65536 ? new Uint16Array(ix) : new Uint32Array(ix)); put(new Float32Array(rows)); said.push(`${key.toString(16)} ${row} rows ${ix.length / 3} triangles`);
  }
  const h = new Uint8Array(Uint32Array.from(head).buffer), all = new Uint8Array(h.length + at); all.set(h); let o = h.length; for (const p of parts) { all.set(p, o); o += p.length; } return { bin: b64(all), said: said.join(', ') };
}
export async function shoot(renderer: THREE.WebGLRenderer): Promise<{ pictures: { colour: string; inside: string }[]; bin: string; said: string }> {
  const shop = SHOPS.findIndex((s) => s.trade === 'supermarket');
  const b = await Branches.make(renderer, [{ ring: [-14, -12, 14, -12, 14, 12, -14, 12], z: 0, tall: 3, shop, part: 0 }], null, 4, 4096, [0, 1, 0], [4, 0], [36, 4], { value: 1 });
  const { fitout: f, goods } = b as unknown as Inside, out: { colour: string; inside: string }[] = [];
  for (const [key, w, d, h, tilt] of SHELVES) {
    const size = (() => { const i = b.core.rack_design(key), q = b.core.rack_designs(); return [q[i * 4 + 1], q[i * 4 + 2], q[i * 4 + 3]]; })();
    if (Math.hypot(size[0] - w, size[1] - d, size[2] - h) > 2e-3) throw new Error(`shelves: ${key.toString(16)} is ${size}`);
    out.push(...(await take(renderer, b.core, goods.rows, f.rowsNear, f.firstRow, [key], { views: SHELF_VIEWS, cell: SHELF_CELL, tilt: (tilt * Math.PI) / 180, more: [], fine: true })));
  }
  return { pictures: out, ...baked(b.core, f.rowsNear, f.firstRow) };
}
