// Decoder for 2 km packs (pipeline/accra_pipeline/pack.py: write_packs). Runs in generation workers.
// v1: building footprints. v2 adds roads: surface polygons, typed polylines, bridge decks, furniture, cable spans.
import { Container } from './container';

export interface Range { first: number; count: number }

export interface ChunkSlice {
  ci: number;
  cj: number;
  first: number;
  count: number;
  surf: Range;
  line: Range;
  bridge: Range;
  furn: Range;
  cable: Range;
}

/** Road data of a pack; all coordinates are 5 cm units relative to the owning chunk's centre. */
export interface RoadData {
  rsMat: Uint8Array;        // texture layer (pipeline roads.py M_*)
  rsKind: Uint8Array;       // 0 carriageway, 1 raised sidewalk, 2 laterite shoulder
  rsRings: Uint16Array;
  rsRingFirst: Uint32Array;
  rsRingLen: Uint16Array;
  rsRingVert: Uint32Array;
  rsVerts: Int32Array;
  lnKind: Uint8Array;       // pack.py LINE_KIND
  lnW: Uint8Array;          // width / parameter (dm; rail gauge in cm)
  lnLen: Uint16Array;
  lnVert: Uint32Array;
  lnVerts: Int32Array;
  /** wear axes (line kind 40: a paved carriageway's centre line, width in lnW). Per line: its index into the ax*
   *  arrays, -1 for other kinds; null in packs built before the wear pass */
  lnAx: Int32Array | null;
  axA: Uint8Array;          // lanes (bits 0-3) | one-way (bit 4) | traffic level 0..7 (bits 5-7)
  axB: Uint8Array;          // seed
  axC: Uint8Array;          // wear, 0 new .. 255 worn out
  axS: Float32Array;        // metres along the way at the line's first vertex
  brW: Uint16Array;         // deck width, dm
  brMat: Uint8Array;
  brKind: Uint8Array;       // 0 bridge span (deck slab on piers), 1 approach on an embankment (retaining walls),
                            // 2 bare: the road surface and markings only, what carries it is a model (pipeline drawn.py),
                            // 3 a railway's span, 4 a railway's bank (pipeline railbridges.py: the formation's heights)
  brLanes: Uint8Array;      // lanes, bit 7 one-way (a railway's: its gauge, cm)
  brF: Uint8Array;          // per vertex: bit 0 / 1 no parapet on the left / right (merging decks, near the ground);
                            // over another deck: bit 2 / 4 no edge line left / right, bit 3 / 5 a lane line there, bit 6
                            // sunk under it (pipeline roads.py parapet_flags);
                            // a railway's bank: bit 2 its abutment, bit 3 a join with the next piece
  brLen: Uint16Array;
  brVert: Uint32Array;
  brVerts: Int32Array;
  brZ: Float32Array;        // absolute deck elevation per vertex, metres
  fxType: Uint8Array;
  fxQ: Int16Array;
  fxHead: Uint8Array;       // heading, 256 steps per turn
  fxVar: Uint8Array;        // bit 7: stands on a raised sidewalk
  cbQ: Int16Array;          // cable spans x0, y0, x1, y1
}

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
  // M5 typology columns (pipeline typology.py); absent in packs built before M5
  typ?: Uint8Array;        // type code (src/gen/typology.ts TYP)
  fl?: Uint8Array;         // flag bits (FL)
  front?: Uint8Array;      // outer-ring edge facing the nearest street (255 = none)
  pal?: Uint8Array;        // wall colour index (low nibble), roof colour index (high nibble)
  rdd?: Uint8Array;        // distance to the nearest street in 0.5 m units (255 = far)
  ctx?: Uint8Array;        // district profile (CTX)
  party?: Uint16Array;     // bit k set: outer-ring edge k is shared with a neighbouring building
  rings: Uint8Array;       // rings per building (1 = no courtyard)
  ringFirst: Uint32Array;  // per building: first ring index
  ringLen: Uint16Array;    // per ring: vertex count
  ringVert: Uint32Array;   // per ring: first vertex index
  verts: Int32Array;       // absolute quantised coordinates (x, y pairs) relative to the chunk centre
  quant: number;
  bytes: number;
  roads: RoadData | null;
}

/** Ring / polyline vertices: per item, first value absolute then int16 deltas (byte planes). */
function decodeRuns(lo: Uint8Array, hi: Uint8Array, lens: ArrayLike<number>): { verts: Int32Array; first: Uint32Array } {
  let total = 0;
  const first = new Uint32Array(lens.length);
  for (let k = 0; k < lens.length; k++) { first[k] = total; total += lens[k]; }
  const verts = new Int32Array(total * 2);
  let d = 0;
  for (let k = 0; k < lens.length; k++) {
    let x = 0, y = 0;
    for (let s = 0; s < lens[k]; s++) {
      x += ((hi[d] << 24) >> 16) | lo[d]; d++;
      y += ((hi[d] << 24) >> 16) | lo[d]; d++;
      const o = (first[k] + s) * 2;
      verts[o] = x; verts[o + 1] = y;
    }
  }
  return { verts, first };
}

function decodeRoads(c: Container): RoadData | null {
  if (!c.has('rs_n')) return null;
  const rsRings = c.u16('rs_rings'), rsRingLen = c.u16('rs_rlen');
  const rsRingFirst = new Uint32Array(rsRings.length);
  for (let k = 0, r = 0; k < rsRings.length; k++) { rsRingFirst[k] = r; r += rsRings[k]; }
  const rs = decodeRuns(c.u8('rs_lo'), c.u8('rs_hi'), rsRingLen);
  const lnLen = c.u16('ln_len');
  const ln = decodeRuns(c.u8('ln_lo'), c.u8('ln_hi'), lnLen);
  const brLen = c.u16('br_len');
  const br = decodeRuns(c.u8('br_lo'), c.u8('br_hi'), brLen);
  const hOff = (c.meta.hOffset as number) ?? -50, hStep = (c.meta.hStep as number) ?? 0.02;
  const lnKind = c.u8('ln_kind');
  let lnAx: Int32Array | null = null;
  if (c.has('ln_ax_a')) {
    lnAx = new Int32Array(lnKind.length);
    for (let k = 0, a = 0; k < lnKind.length; k++) lnAx[k] = lnKind[k] === 40 ? a++ : -1;
  }
  const none = new Uint8Array(0);
  const zq = c.u16('br_z');
  const brZ = new Float32Array(zq.length);
  for (let k = 0; k < zq.length; k++) brZ[k] = hOff + zq[k] * hStep;
  return {
    rsMat: c.u8('rs_mat'), rsKind: c.u8('rs_kind'), rsRings, rsRingFirst, rsRingLen, rsRingVert: rs.first, rsVerts: rs.verts,
    lnKind, lnW: c.u8('ln_w'), lnLen, lnVert: ln.first, lnVerts: ln.verts,
    lnAx, axA: lnAx ? c.u8('ln_ax_a') : none, axB: lnAx ? c.u8('ln_ax_b') : none, axC: lnAx ? c.u8('ln_ax_c') : none,
    axS: lnAx ? c.f32('ln_ax_s') : new Float32Array(0),
    brW: c.u16('br_w'), brMat: c.u8('br_mat'), brKind: c.u8('br_kind'), brLanes: c.u8('br_lanes'), brF: c.u8('br_f'),
    brLen, brVert: br.first, brVerts: br.verts, brZ,
    fxType: c.u8('fx_type'), fxQ: c.i16('fx_q'), fxHead: c.u8('fx_head'), fxVar: c.u8('fx_var'), cbQ: c.i16('cb_q'),
  };
}

/** Compound walls and gates of a 2 km tile (pipeline pack.py write_walls); coordinates are 5 cm units relative to the owning chunk's centre. */
export interface WallChunk { ci: number; cj: number; wl: Range; gt: Range }
export interface WallData {
  chunks: WallChunk[];
  mat: Uint8Array;         // 0 white panel, 1 cement render, 2 bare block, 3 sheet, 4 hoarding
  h: Uint8Array;           // height, dm
  typ: Uint8Array;         // type of the owning building (colour group)
  cs: Uint8Array;          // district profile (low nibble) | source (high nibble: 0 generated, 1 mapped in OSM)
  pal: Uint8Array;         // wall colour index of the owning building
  len: Uint16Array;
  vert: Uint32Array;       // first vertex of each line
  verts: Int32Array;
  gq: Int16Array;          // gate x, y
  gHead: Uint8Array;       // heading, 256 steps per turn
  gW: Uint8Array;          // width, dm
  gTyp: Uint8Array;
  gCs: Uint8Array;
  gPal: Uint8Array;
  quant: number;
  bytes: number;
}

/** A pack tile's yard spots for the houses' water tanks (pipeline yards.py, y_i_j.bin): per house that has one, a
 *  stand's place in its yard (5 cm from its chunk's centre), the heading of its length and whether two tanks fit. */
export interface YardData {
  /** a building's record (its index in the pack), or -1 */
  at: Int32Array;
  q: Int16Array;
  head: Uint8Array;
  /** 1 one tank, 2 two side by side */
  fit: Uint8Array;
}

export function decodeYards(c: Container): YardData {
  const b = c.u16('y_b');
  let n = 0;
  for (let k = 0; k < b.length; k++) if (b[k] >= n) n = b[k] + 1;
  const at = new Int32Array(n).fill(-1);
  for (let k = 0; k < b.length; k++) at[b[k]] = k;
  return { at, q: c.i16('y_q'), head: c.u8('y_head'), fit: c.u8('y_fit') };
}

export function decodeWalls(c: Container, bytes: number): WallData {
  const [pi, pj] = c.meta.pack as [number, number];
  const per = 4;
  const ij = c.u8('chunk_ij'), wn = c.u32('wl_n'), gn = c.u32('gt_n');
  const chunks: WallChunk[] = [];
  let wl = 0, gt = 0;
  for (let k = 0; k < wn.length; k++) {
    chunks.push({ ci: pi * per + ij[2 * k], cj: pj * per + ij[2 * k + 1], wl: { first: wl, count: wn[k] }, gt: { first: gt, count: gn[k] } });
    wl += wn[k]; gt += gn[k];
  }
  const len = c.u16('wl_len');
  const r = decodeRuns(c.u8('wl_lo'), c.u8('wl_hi'), len);
  return {
    chunks, mat: c.u8('wl_mat'), h: c.u8('wl_h'), typ: c.u8('wl_typ'), cs: c.u8('wl_cs'), pal: c.u8('wl_pal'), len, vert: r.first, verts: r.verts,
    gq: c.i16('gt_q'), gHead: c.u8('gt_head'), gW: c.u8('gt_w'), gTyp: c.u8('gt_typ'), gCs: c.u8('gt_cs'), gPal: c.u8('gt_pal'),
    quant: c.meta.quant as number, bytes,
  };
}

export function decodePack(c: Container, bytes: number): DecodedPack {
  const [pi, pj] = c.meta.pack as [number, number];
  const per = 4;
  const ij = c.u8('chunk_ij'), cn = c.u32('chunk_n');
  const roads = decodeRoads(c);
  const counts = (name: string) => (roads ? c.u32(name) : new Uint32Array(cn.length));
  const rsN = counts('rs_n'), lnN = counts('ln_n'), brN = counts('br_n'), fxN = counts('fx_n'), cbN = counts('cb_n');
  const chunks: ChunkSlice[] = [];
  let first = 0;
  const acc = { rs: 0, ln: 0, br: 0, fx: 0, cb: 0 };
  for (let k = 0; k < cn.length; k++) {
    chunks.push({
      ci: pi * per + ij[2 * k], cj: pj * per + ij[2 * k + 1], first, count: cn[k],
      surf: { first: acc.rs, count: rsN[k] }, line: { first: acc.ln, count: lnN[k] }, bridge: { first: acc.br, count: brN[k] },
      furn: { first: acc.fx, count: fxN[k] }, cable: { first: acc.cb, count: cbN[k] },
    });
    first += cn[k];
    acc.rs += rsN[k]; acc.ln += lnN[k]; acc.br += brN[k]; acc.fx += fxN[k]; acc.cb += cbN[k];
  }
  const n = first;
  if (!c.has('b_type')) {           // a road pack (pack.py writes buildings and roads as separate files)
    const z8 = new Uint8Array(0), z16 = new Uint16Array(0), z32 = new Uint32Array(0);
    return { pi, pj, chunks, key: z32, flags: z8, type: z8, h: z16, minh: z16, levels: z8, roof: z8, mat: z8, rcol: z16, col: z16,
      rings: z8, ringFirst: z32, ringLen: z16, ringVert: z32, verts: new Int32Array(0), quant: c.meta.quant as number, bytes, roads };
  }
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
    ringVert, verts, quant: c.meta.quant as number, bytes, roads,
    ...(c.has('b_typ') ? { typ: c.u8('b_typ'), fl: c.u8('b_fl'), front: c.u8('b_front'), pal: c.u8('b_pal'), rdd: c.u8('b_rdd'), ctx: c.u8('b_ctx'), party: c.u16('b_party') } : {}),
  };
}
