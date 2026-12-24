// The waste bins' placement, the generation worker's glue to the Rust (wasm/accra-gen bins.rs, beside the Yard of
// src/gen/porchRoom.ts: Kobina, 13 Dec 2026, what computes is Rust). Per building-detail job:
//
//   binsBegin     after the Yard is gathered (porchRoomChunk): the chunk's gates (every width), its road surfaces and
//                 its carriageways' centre lines (for the junctions' skips), copied over in one call each
//   binsBuilding  as buildingDetail's loop meets a building: its outline and plan copied into the batch, nothing else
//   binsFinish    once a chunk: one call places them all; each record stood on the drawn ground (terrain.drawnAt:
//                 the compound ground's relief is in its shading only, so the drawn ground is where a bin stands); a
//                 skip also told which side of it is clear of drains, kerbs and walls for its litter (litterSides)
//
// Records in the Props format (type, x, y, z, heading clockwise from north, variant): 41 a bin, 42 a skip, 43 a heap of
// bags; src/render/wasteBins.ts draws them. On with Quality.wasteBins > 0 (the worker's init: setWasteBins).
import type { ChunkSlice, DecodedPack, WallData } from '../data/pack';
import type { TerrainSampler } from './terrainSampler';
import { BinSites } from '../wasm/pkg/accra_gen.js';
import { roomReady, yard } from './porchRoom';

/** what this job's chunk was begun with, for litterSides */
let about: { walls: WallData | null; s: ChunkSlice; centre: [number, number]; size: number; rp: DecodedPack | null } | null = null;

let on = false;
let sites: BinSites | null = null;
/** this job's chunk is begun (binsBuilding and binsFinish do nothing otherwise) */
let begun = false;

/** at the worker's init (Quality.wasteBins > 0) */
export function setWasteBins(want: boolean): void { on = want; }
export const binsOn = (): boolean => on;

/** the chunk's buildings, filled as buildingDetail's loop goes (grown as needed, kept between chunks) */
let meta = new Uint32Array(4 * 256), front = new Uint8Array(256), spots = new Float32Array(4 * 256), lens = new Uint16Array(256);
let rings = new Float32Array(8192);
let n = 0, nv = 0;

const NONE = new Float32Array(0);
/** the yard plants of the chunk's buildings, as the preset deals them (src/gen/yardPlants.ts yardTaken and yardGardens,
 *  from the chunk centre): no bin on them. After binsBegin, before the buildings */
export function binsPlants(taken: Float32Array | null, gardens: Float32Array | null, centre: [number, number]): void {
  if (!begun || (!taken && !gardens)) return;
  sites!.plants(taken ?? NONE, gardens ?? NONE, centre[0], centre[1]);
}

/** a chunk's job starts (after porchRoomChunk gathered the Yard): its gates, road surfaces and centre lines */
export function binsBegin(walls: WallData | null, s: ChunkSlice, centre: [number, number], size: number, rp: DecodedPack | null): void {
  begun = false; n = 0; nv = 0; about = null;
  if (!on || !roomReady()) return;
  sites ??= new BinSites();
  const st = sites, [ox, oy] = centre;
  st.begin(ox, oy, size);
  begun = true;
  about = { walls, s, centre, size, rp };
  if (walls) {
    for (const wc of walls.chunks) {
      // (the chunk's own gates: a neighbour's are its own job's)
      if (wc.ci !== s.ci || wc.cj !== s.cj) continue;
      const gf = wc.gt.first, gn = wc.gt.count;
      if (gn) st.gates(walls.gq.subarray(2 * gf, 2 * (gf + gn)), walls.gHead.subarray(gf, gf + gn), walls.gW.subarray(gf, gf + gn), ox, oy, walls.quant);
    }
  }
  const rd = rp?.roads;
  if (!rd) return;
  for (const sl of rp!.chunks) {
    if (Math.abs(sl.ci - s.ci) > 1 || Math.abs(sl.cj - s.cj) > 1) continue;
    const cx = ox + (sl.ci - s.ci) * size, cy = oy + (sl.cj - s.cj) * size;
    const sf = sl.surf;
    if (sf.count) {
      const f0 = sf.first, f1 = sf.first + sf.count, q0 = rd.rsRingFirst[f0], q1 = rd.rsRingFirst[f1 - 1] + rd.rsRings[f1 - 1];
      if (q1 > q0) {
        const w0 = rd.rsRingVert[q0], w1 = rd.rsRingVert[q1 - 1] + rd.rsRingLen[q1 - 1];
        st.surfaces(rd.rsKind.subarray(f0, f1), rd.rsRingFirst.subarray(f0, f1), rd.rsRings.subarray(f0, f1), rd.rsRingVert.subarray(q0, q1),
          rd.rsRingLen.subarray(q0, q1), rd.rsVerts.subarray(w0 * 2, w1 * 2), q0, w0, cx, cy, rp!.quant);
      }
    }
    const ln = sl.line;
    if (ln.count) {
      const l0 = ln.first, l1 = ln.first + ln.count, v0 = rd.lnVert[l0], v1 = rd.lnVert[l1 - 1] + rd.lnLen[l1 - 1];
      st.lines(rd.lnKind.subarray(l0, l1), rd.lnLen.subarray(l0, l1), rd.lnVert.subarray(l0, l1), rd.lnVerts.subarray(v0 * 2, v1 * 2), v0, cx, cy, rp!.quant);
    }
  }
}

/** a building of the chunk: its outline (world x, y pairs, `nv` of them), pack index, kind, context, seed, front edge
 *  (255 none), its door's spot and its yard tanks' (null: none or not known) */
export function binsBuilding(b: number, typ: number, ctx: number, seed: number, ring: Float64Array, nr: number, fr: number,
  door: [number, number] | null, tank: [number, number] | null): void {
  if (!begun) return;
  if (n === lens.length) {
    const k = n * 2;
    meta = grow(meta, k * 4); spots = grow(spots, k * 4); lens = grow(lens, k); front = grow(front, k);
  }
  if ((nv + nr) * 2 > rings.length) rings = grow(rings, Math.max(rings.length * 2, (nv + nr) * 2));
  for (let k = 0; k < nr * 2; k++) rings[nv * 2 + k] = ring[k];
  nv += nr;
  const i = n++;
  meta[4 * i] = b; meta[4 * i + 1] = typ; meta[4 * i + 2] = ctx; meta[4 * i + 3] = seed >>> 0;
  front[i] = fr; lens[i] = nr;
  spots[4 * i] = door ? door[0] : NaN; spots[4 * i + 1] = door ? door[1] : NaN;
  spots[4 * i + 2] = tank ? tank[0] : NaN; spots[4 * i + 3] = tank ? tank[1] : NaN;
}

/** the chunk's bins, skips and heaps: one call to place them, each pushed with its height on the drawn ground (the
 *  lowest of its middle and corners: on a slope its foot is in the ground on the high side, never floating) */
export function binsFinish(terrain: TerrainSampler, push: (type: number, x: number, y: number, z: number, head: number, variant: number) => void): void {
  if (!begun || !sites) return;
  begun = false;
  const y = yard();
  sites.buildings(y, meta.subarray(0, 4 * n), front.subarray(0, n), spots.subarray(0, 4 * n), lens.subarray(0, n), rings.subarray(0, nv * 2));
  sites.finish(y);
  litterSides(sites);
  const r = sites.take();
  for (let k = 0; k + 7 <= r.length; k += 7) {
    const x = r[k + 1], yy = r[k + 2], h = r[k + 3], hl = r[k + 5], hd = r[k + 6];
    const fx = Math.sin(h), fy = Math.cos(h), ux = fy, uy = -fx;
    let z = terrain.drawnAt(x, yy);
    for (let c = 0; c < 4; c++) {
      const a = c & 1 ? hl : -hl, d = c & 2 ? hd : -hd;
      z = Math.min(z, terrain.drawnAt(x + ux * a + fx * d, yy + uy * a + fy * d));
    }
    push(r[k], x, yy, z, h, r[k + 4]);
  }
  about = null;
}

/** where each skip's litter can lie, in the Rust: the chunk's and its neighbours' kerbs, drains and barriers, and their
 *  compound walls, handed over as the packs have them. Only for a chunk that got a skip (most have none) */
function litterSides(st: BinSites): void {
  if (!about || !st.litter_begin()) return;
  const { walls, s, centre, size, rp } = about, rd = rp?.roads;
  if (rd) for (const sl of rp!.chunks) {
    if (Math.abs(sl.ci - s.ci) > 1 || Math.abs(sl.cj - s.cj) > 1 || !sl.line.count) continue;
    const l0 = sl.line.first, l1 = l0 + sl.line.count, v0 = rd.lnVert[l0], v1 = rd.lnVert[l1 - 1] + rd.lnLen[l1 - 1];
    st.litter_lines(rd.lnKind.subarray(l0, l1), rd.lnLen.subarray(l0, l1), rd.lnVert.subarray(l0, l1), rd.lnW.subarray(l0, l1), rd.lnVerts.subarray(v0 * 2, v1 * 2), v0,
      centre[0] + (sl.ci - s.ci) * size, centre[1] + (sl.cj - s.cj) * size, rp!.quant);
  }
  if (walls) for (const wc of walls.chunks) {
    if (Math.abs(wc.ci - s.ci) > 1 || Math.abs(wc.cj - s.cj) > 1 || !wc.wl.count) continue;
    const l0 = wc.wl.first, l1 = l0 + wc.wl.count, v0 = walls.vert[l0], v1 = walls.vert[l1 - 1] + walls.len[l1 - 1];
    st.litter_walls(walls.len.subarray(l0, l1), walls.vert.subarray(l0, l1), walls.verts.subarray(v0 * 2, v1 * 2), v0,
      centre[0] + (wc.ci - s.ci) * size, centre[1] + (wc.cj - s.cj) * size, walls.quant);
  }
  st.litter_end();
}

function grow<T extends Float32Array | Uint16Array | Uint32Array | Uint8Array>(a: T, k: number): T {
  const b = new (a.constructor as new (n: number) => T)(k);
  b.set(a);
  return b;
}
