// The compound round a house, for what stands in its yard: the glue to the Rust that holds it (wasm/accra-gen
// yard.rs: the grids of the compound walls, their vehicle gates, the buildings' outlines and the plants over 2 m, and
// the questions asked of them). Gathered once a building-detail job, for its chunk and the neighbours round it:
//
//   porches (src/gen/porches.ts)    porchRoom: how far out from the wall in front of a door the ground is free of
//                                   compound walls, other buildings, road surfaces and carports (look check p1, 12 Dec 2026: none
//                                   over its compound wall into the street)
//   carports (src/gen/carports.ts)  yard().carport: where a house's carport stands; placed, it is in the porches' way
//
// Only the copying is done here: every loop over walls, gates, outlines and plants is in the Rust (Kobina, 12 Dec
// 2026: "if there's anything you're doing that can be moved to rust/wasm, do it").
import type { ChunkSlice, DecodedPack, WallData } from '../data/pack';
import type { VegPack } from './vegetation';
import { VEG_HT, VEG_Q, VEG_S0, VEG_SSTEP } from '../veg/species';
import { VEG_SPECIES_H } from '../veg/dealt';
import { Yard } from '../wasm/pkg/accra_gen.js';

let theYard: Yard | null = null;
/** the yard (made at first use: the generation kernel is loaded before a building-detail job runs, with Quality.m5) */
export function yard(): Yard {
  if (!theYard) {
    theYard = new Yard();
    // (the plants' heights by their a byte, and the height classes': src/gen/vegetation.ts)
    const h = new Float32Array(256);
    for (let a = 0; a < 256; a++) h[a] = (VEG_SPECIES_H[a >> 5] ?? 0) * VEG_S0 * Math.pow(VEG_SSTEP, a & 31);
    theYard.tree_table(h, Float32Array.from(VEG_HT));
  }
  return theYard;
}

/** gathered for this job and chunk (roomBegin starts a job) */
let fresh = false, lastCi = NaN, lastCj = NaN;

/** whether a chunk is gathered: porchRoom answers; without, it answers `reach` */
export function roomReady(): boolean { return theYard !== null && theYard.ready(); }

/** a building-detail job starts: what porchRoomChunk gathers next is this job's, and nothing is placed yet */
export function roomBegin(): void { fresh = false; }

/**
 * Gathers a chunk's obstacles: `walls` the walls tile it is in (null: buildings only), `centre` its centre (world m),
 * `size` a chunk's size; `g` the pack (or its edited copy) for the outlines (the chunk's and, a house over its edge
 * being as much in the way, its neighbours' near it: look check c1).
 */
export function porchRoomChunk(walls: WallData | null, s: ChunkSlice, centre: [number, number], size: number, g: DecodedPack,
  rp: DecodedPack | null = null): void {
  // (once a job: the carports gather it before the porches ask; a job that began no new one, or another chunk, gathers)
  if (fresh && s.ci === lastCi && s.cj === lastCj) return;
  fresh = true; lastCi = s.ci; lastCj = s.cj;
  const y = yard(), [ox, oy] = centre;
  y.begin(ox, oy, size);
  if (walls) {
    const q = walls.quant;
    for (const wc of walls.chunks) {
      if (Math.abs(wc.ci - s.ci) > 1 || Math.abs(wc.cj - s.cj) > 1) continue;
      const cx = ox + (wc.ci - s.ci) * size, cy = oy + (wc.cj - s.cj) * size;
      const gf = wc.gt.first, gn = wc.gt.count;
      if (gn) y.gates(walls.gq.subarray(2 * gf, 2 * (gf + gn)), walls.gHead.subarray(gf, gf + gn), walls.gW.subarray(gf, gf + gn), cx, cy, q);
      const lf = wc.wl.first, ln = wc.wl.count;
      if (!ln) continue;
      // (a chunk's lines' vertices run on from one line to the next: src/data/pack.ts decodeRuns)
      const v0 = walls.vert[lf], v1 = walls.vert[lf + ln - 1] + walls.len[lf + ln - 1];
      y.walls(walls.verts.subarray(v0 * 2, v1 * 2), walls.len.subarray(lf, lf + ln), cx, cy, q);
    }
  }
  const q = g.quant;
  for (const sl of g.chunks ?? [s]) {
    if (Math.abs(sl.ci - s.ci) > 1 || Math.abs(sl.cj - s.cj) > 1 || !sl.count) continue;
    const cx = ox + (sl.ci - s.ci) * size, cy = oy + (sl.cj - s.cj) * size;
    // (its buildings' rings and vertices run on in order, as the pack decodes them)
    const b0 = sl.first, b1 = sl.first + sl.count;
    const r0 = g.ringFirst[b0], r1 = b1 < g.ringFirst.length ? g.ringFirst[b1] : g.ringLen.length;
    if (r1 <= r0) continue;
    const v0 = g.ringVert[r0], v1 = g.ringVert[r1 - 1] + g.ringLen[r1 - 1];
    y.outlines(g.ringFirst.subarray(b0, b1), g.ringVert.subarray(r0, r1), g.ringLen.subarray(r0, r1), g.verts.subarray(v0 * 2, v1 * 2),
      r0, v0, b0, cx, cy, q, sl.ci === s.ci && sl.cj === s.cj);
  }
  // (the road surfaces, from the roads' pack (`rp`, the buildings' pack holds none): no carport or porch over a
  // carriageway or pavement; look check r4, carports on the pavement before houses with no wall on the street)
  const rd = rp?.roads;
  if (rd) for (const sl of rp!.chunks) {
    const sf = sl.surf;
    if (Math.abs(sl.ci - s.ci) > 1 || Math.abs(sl.cj - s.cj) > 1 || !sf.count) continue;
    const cx = ox + (sl.ci - s.ci) * size, cy = oy + (sl.cj - s.cj) * size;
    const f0 = sf.first, f1 = sf.first + sf.count, q0 = rd.rsRingFirst[f0], q1 = rd.rsRingFirst[f1 - 1] + rd.rsRings[f1 - 1];
    if (q1 <= q0) continue;
    const w0 = rd.rsRingVert[q0], w1 = rd.rsRingVert[q1 - 1] + rd.rsRingLen[q1 - 1];
    y.roads(rd.rsRingFirst.subarray(f0, f1), rd.rsRings.subarray(f0, f1), rd.rsRingVert.subarray(q0, q1), rd.rsRingLen.subarray(q0, q1),
      rd.rsVerts.subarray(w0 * 2, w1 * 2), q0, w0, cx, cy, rp!.quant);
  }
  y.build();
}

/** the chunk's plants and its neighbours' in the same plants pack (`vd`, null: none), as the pipeline placed them
 *  (before the preset's thinning and the editor's plant edits): a carport is not put under a tree (look check c1) */
export function roomTrees(vd: VegPack | null, ci: number, cj: number, centre: [number, number], size: number): void {
  if (!vd || !theYard) return;
  for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
    const e = vd.chunks.get((ci + di) * 4096 + cj + dj);
    if (!e || !e[1]) continue;
    const a = e[0], b = e[0] + e[1];
    theYard.plants(vd.x.subarray(a, b), vd.y.subarray(a, b), vd.a.subarray(a, b), vd.b.subarray(a, b),
      centre[0] + di * size, centre[1] + dj * size, size, VEG_Q);
  }
  theYard.plants_done();
}

/**
 * How far out (m) from the wall line at (ax, ay) along (ux, uy), between u0 and u1 along it, the ground is free, up to
 * `reach`; outward is to the right of (ux, uy). `self` the building (its own outline is not in the way).
 */
export function porchRoom(ax: number, ay: number, ux: number, uy: number, u0: number, u1: number, reach: number, self: number): number {
  return theYard ? theYard.room(ax, ay, ux, uy, u0, u1, reach, self) : reach;
}
