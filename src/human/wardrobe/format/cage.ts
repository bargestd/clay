// The body cage, HCAG v1 (§5; tools/human/wardrobe/cage.py writes it, wardrobe/body.rs reads it too): a coarse
// version of the universal topology whose every vertex is a base vertex, so a body's cage is its bake gathered there.

import type { BodyCage } from './types';

const pad4 = (x: number) => (x + 3) & ~3;

export function readCage(buf: ArrayBuffer): BodyCage {
  const dv = new DataView(buf);
  if (String.fromCharCode(...new Uint8Array(buf, 0, 4)) !== 'HCAG') throw new Error('cage.bin: not HCAG');
  if (dv.getUint16(4, true) !== 1) throw new Error(`cage.bin: HCAG v${dv.getUint16(4, true)}, this reads v1`);
  const n = dv.getUint32(8, true), check = dv.getUint32(12, true), cv = dv.getUint32(16, true), ct = dv.getUint32(20, true);
  let at = 24;
  const u16 = (len: number) => { const a = new Uint16Array(buf.slice(at, at + 2 * len)); at = pad4(at + 2 * len); return a; };
  const vertex = u16(cv), triangles = u16(3 * ct), mapTri = u16(n);
  const qa = u16(n), qb = u16(n);
  const region = new Uint8Array(buf.slice(at, at + ct));
  at = pad4(at + ct);
  if (at !== buf.byteLength) throw new Error('cage.bin: its sections do not fill it');
  return { vertex, triangles, mapTri, mapA: Float32Array.from(qa, (x) => x / 65535), mapB: Float32Array.from(qb, (x) => x / 65535), region, baseCheck: check };
}

/** a body's cage: its positions gathered at the cage's vertices */
export function cagePositions(cage: BodyCage, pos: ArrayLike<number>, out = new Float32Array(cage.vertex.length * 3)): Float32Array {
  for (let i = 0; i < cage.vertex.length; i++) {
    const v = cage.vertex[i] * 3;
    out[i * 3] = pos[v]; out[i * 3 + 1] = pos[v + 1]; out[i * 3 + 2] = pos[v + 2];
  }
  return out;
}
