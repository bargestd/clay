// Decoder for 2 km building packs (pipeline/accra_pipeline/pack.py: write_packs). Runs in generation workers.
import { Container } from './container';

export interface ChunkSlice { ci: number; cj: number; first: number; count: number }

export interface DecodedPack {
  pi: number;
  pj: number;
  chunks: ChunkSlice[];
  key: Uint32Array;        // OSM id (0 for Open Buildings)
  flags: Uint8Array;       // bits 0-1 footprint source (0 way, 1 relation, 2 Open Buildings, 3 part), 2-3 height source,
                           // 4 has name, 5 has roof colour, 6 has building colour
  type: Uint8Array;
  h: Uint16Array;          // height above ground, dm
  minh: Uint16Array;       // dm
  levels: Uint8Array;
  roof: Uint8Array;        // low nibble roof:shape, high nibble roof:material
  mat: Uint8Array;
  rcol: Uint16Array;       // RGB565
  col: Uint16Array;        // RGB565
  rings: Uint8Array;       // rings per building (1 = no courtyard)
  ringFirst: Uint32Array;  // per building: first ring index
  ringLen: Uint16Array;    // per ring: vertex count
  ringVert: Uint32Array;   // per ring: first vertex index
  verts: Int32Array;       // absolute quantised coordinates (x, y pairs) relative to the chunk centre
  quant: number;
  bytes: number;
}

export function decodePack(c: Container, bytes: number): DecodedPack {
  const [pi, pj] = c.meta.pack as [number, number];
  const per = 4;
  const ij = c.u8('chunk_ij'), cn = c.u32('chunk_n');
  const chunks: ChunkSlice[] = [];
  let first = 0;
  for (let k = 0; k < cn.length; k++) {
    chunks.push({ ci: pi * per + ij[2 * k], cj: pj * per + ij[2 * k + 1], first, count: cn[k] });
    first += cn[k];
  }
  const n = first;
  // keys: delta-coded per chunk for OSM buildings, 0 for Open Buildings
  const kd = c.u32('b_kdelta'), flags = c.u8('b_flags');
  const key = new Uint32Array(n);
  for (const ch of chunks) {
    let prev = 0;
    for (let b = ch.first; b < ch.first + ch.count; b++) {
      if ((flags[b] & 3) === 2) continue;
      prev = (prev + kd[b]) >>> 0;
      key[b] = prev;
    }
  }
  const rings = c.u8('b_rings'), ringLen = c.u16('r_len');
  const ringFirst = new Uint32Array(n);
  let r = 0;
  for (let b = 0; b < n; b++) { ringFirst[b] = r; r += rings[b]; }
  const ringVert = new Uint32Array(ringLen.length);
  let v = 0;
  for (let k = 0; k < ringLen.length; k++) { ringVert[k] = v; v += ringLen[k]; }
  // vertices: per ring, first value absolute then int16 deltas, byte planes
  const lo = c.u8('v_lo'), hi = c.u8('v_hi');
  const verts = new Int32Array(v * 2);
  let d = 0;
  for (let k = 0; k < ringLen.length; k++) {
    let x = 0, y = 0;
    for (let s = 0; s < ringLen[k]; s++) {
      x += ((hi[d] << 24) >> 16) | lo[d]; d++;
      y += ((hi[d] << 24) >> 16) | lo[d]; d++;
      const o = (ringVert[k] + s) * 2;
      verts[o] = x; verts[o + 1] = y;
    }
  }
  return {
    pi, pj, chunks, key, flags, type: c.u8('b_type'), h: c.u16('b_h'), minh: c.u16('b_minh'), levels: c.u8('b_levels'),
    roof: c.u8('b_roof'), mat: c.u8('b_mat'), rcol: c.u16('b_rcol'), col: c.u16('b_col'), rings, ringFirst, ringLen,
    ringVert, verts, quant: c.meta.quant as number, bytes,
  };
}
