// The beaches' beds as data: what the waves break on (wasm/accra-sea bed.rs, surf.rs), what everybody stands on
// (wasm/accra-ground terrain.rs, through TerrainData.beach) and what the terrain draws (beachGlsl.ts), from one row of
// numbers (Quality.surf; docs/research/sea-shore/01, "The bed for calmer waves"). Nothing here where there is no surf:
// the ground runs down at 1:29 as it did.
import { SWELL, swellRow, type SwellRec } from './swell';

/** metres off the still waterline at mean tide, and metres under it: a foreshore on the beach's own slope down to `step`, a
 *  steep face to a terrace, a trough, a bar and the shelf past it (bed.rs Bed) */
export interface BeachBed { step: number; face: number; terrace: number; wide: number; trough: number; barAt: number; barTop: number; barWide: number; past: number; shelf: number }
export const BED: Readonly<BeachBed> = { step: 0.5, face: 0.2, terrace: 0.95, wide: 9, trough: 2.8, barAt: 46, barTop: 2.2, barWide: 13, past: 2.9, shelf: 3.5 };

/** a node of something drawn on the shore: east, north, a number of its own (the surf's height there, a share), broken after it */
export type ShorePt = readonly [number, number, number, boolean];
/** the coast's own bed, waves and bars, and what is drawn on it in their stead (local metres, east and north) */
export interface Beach {
  bed: BeachBed;
  /** the coast's own swell (none: SWELL; no height: it only laps), and whether it has bars of its own (none: it has) */
  waves?: Readonly<SwellRec>;
  ownBars?: boolean;
  surf?: { pts: readonly ShorePt[]; swell: Readonly<SwellRec> }[];
  /** a bar: m off the shore, the depth over its top, how high it stands, half its width; its breaks are its rip gaps */
  bars?: { pts: readonly ShorePt[]; at: number; top: number; high: number; wide: number }[];
  /** beds of their own inside an outline, going over into the coast's over `join` m; cusps `cusps` m deep every `every` m along
   *  `dir` */
  beds?: { pts: readonly ShorePt[]; bed: Pick<BeachBed, 'step' | 'face' | 'terrace' | 'wide'>; join: number; cusps: number; every: number; dir: readonly [number, number] }[];
  /** rip currents: half their width, how strong */
  rips?: { pts: readonly ShorePt[]; half: number; strong: number }[];
  /** rock shelves: m over the mean sea, m of ups and downs, how cracked, how many pools */
  rocks?: { pts: readonly ShorePt[]; top: number; rough: number; cracks: number; pools: number; seed: number }[];
  /** harbour water: its floor's depth, the slope of its sides */
  harbours?: { pts: readonly ShorePt[]; depth: number; face: number; join: number }[];
  /** water looks: colour (linear), how cloudy, foam, how calm, the net of light */
  looks?: { pts: readonly ShorePt[]; colour: readonly [number, number, number]; cloud: number; foam: number; calm: number; light: number; join: number }[];
}

const ten = (b: BeachBed): number[] => [b.step, b.face, b.terrace, b.wide, b.trough, b.barAt, b.barTop, b.barWide, b.past, b.shelf];

/** a beach as the kernels read it (bed.rs Beach::read) */
export function beachRow(b: Beach): Float64Array {
  const out = [...ten(b.bed), ...swellRow(b.waves ?? SWELL), b.ownBars === false ? 0 : 1];
  const list = <T extends { pts: readonly ShorePt[] }>(l: readonly T[] | undefined, k: (t: T) => number[]) => {
    out.push(l?.length ?? 0);
    for (const t of l ?? []) { out.push(...k(t), t.pts.length); for (const q of t.pts) out.push(q[0], q[1], q[2], q[3] ? 1 : 0); }
  };
  list(b.surf, (s) => swellRow(s.swell));
  list(b.bars, (q) => [q.at, q.top, q.high, q.wide]);
  list(b.beds, (d) => [d.bed.step, d.bed.face, d.bed.terrace, d.bed.wide, d.join, d.cusps, d.every, d.dir[0], d.dir[1]]);
  list(b.rips, (r) => [r.half, r.strong]);
  list(b.rocks, (r) => [r.top, r.rough, r.cracks, r.pools, r.seed]);
  list(b.harbours, (h) => [h.depth, h.face, h.join]);
  list(b.looks, (l) => [...l.colour, l.cloud, l.foam, l.calm, l.light, l.join]);
  return Float64Array.from(out);
}

/** the way up the beach and down its foreshore (terrainSampler.ts COAST.up, bed.rs SHORE_SLOPE) */
export const SHORE_SLOPE = 0.06;

/** a bed as the shaders have it: three vectors into `out` from `o` (beachGlsl.ts uBeach) */
export function bedVectors(b: BeachBed, out: Float32Array, o: number): void {
  const a = b.step / SHORE_SLOPE, e = a + Math.max(0, b.terrace - b.step) / Math.max(b.face, 0.02);
  const w = Math.max(b.wide, 1), at = Math.min(Math.max(b.barAt, e + w + 1 - b.barWide), 114 - b.barWide);   // (bed.rs Bed::bar)
  out.set([b.step, a, e, b.terrace, b.trough, at, b.barTop, b.barWide, b.past, b.shelf, Math.max(e + w, at - b.barWide), e + b.wide * 0.4], o);
}
/** the drawn bed near the camera as the waves' kernel has it (swell.rs own_bed) into the shaders' (uBeach, seven vectors: the coast's
 *  own bed, that one, its cusps) */
export function ownBedVectors(own: Float64Array, out: Float32Array): void {
  if (own.length < 14) { out.copyWithin(12, 0, 12); out.fill(0, 24, 28); return; }
  bedVectors({ step: own[0], face: own[1], terrace: own[2], wide: own[3], trough: own[4], barAt: own[5], barTop: own[6], barWide: own[7], past: own[8], shelf: own[9] }, out, 12);
  out.set([own[10], (Math.PI * 2) / own[11], own[12], own[13]], 24);
}
