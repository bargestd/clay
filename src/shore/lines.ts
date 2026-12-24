// What is laid on the beach along a line drawn by hand (docs/research/sea-shore/06-editable.md), as the world file keeps
// it: a wrack line, the weed, shells and rubbish a tide has left, and a track, somebody's or something's prints from one
// place to another. Both are worked out in Rust in the shore's worker (wasm/accra-shore lines.rs): the wrack's outline goes
// into the sand patches' map as a slot of its own, its rubbish is strewn along it, a track is walked step by step.
// (TypeScript: the records, and one pass over them when one is changed, to hand them over.)
import { runsOf } from '../gen/clip';
import type { SPt } from './settings';
import { PLAIN, type PrintShapeRec } from './prints';

const num = (v: unknown, d: number, lo: number, hi: number): number => { const n = Number(v); return v !== null && v !== undefined && Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; };
const gapsOf = (g: unknown, n: number): number[] | undefined => { const l = Array.isArray(g) ? g.filter((k: unknown) => Number.isInteger(k) && (k as number) >= 0 && (k as number) < n - 1) as number[] : []; return l.length ? l : undefined; };

export interface WrackRec {
  id: string;
  name: string;
  pts: SPt[];
  /** where it is broken (src/gen/clip.ts Gaps) */
  gaps?: number[];
  /** m */
  width: number;
  /** how much weed, twigs and seeds lie in it, how many shells (0..1) */
  weed: number;
  shells: number;
  /** pieces of rubbish to a metre of it */
  litter: number;
  /** how much of it is gone, for metres at a time (0..1) */
  broken: number;
  /** null: as damp as the beach is there */
  damp: number | null;
  hidden?: boolean;
}
export const WRACK_WIDE = 8;
/** half the width in the patches' table: 2.5 cm a step */
export const WRACK_STEP = 0.025;
export const wrackOf = (r: Partial<WrackRec> & { pts: SPt[] }): WrackRec => {
  const gaps = gapsOf(r.gaps, r.pts.length);
  return { id: r.id ?? '', name: r.name ?? 'Wrack line', pts: r.pts, ...(gaps ? { gaps } : {}), width: num(r.width, 1.4, 0.3, WRACK_WIDE), weed: num(r.weed, 0.7, 0, 1), shells: num(r.shells, 0.3, 0, 1), litter: num(r.litter, 1.5, 0, 6),
    broken: num(r.broken, 0.35, 0, 1), damp: r.damp === null || r.damp === undefined ? null : num(r.damp, 0.5, 0, 1), ...(r.hidden ? { hidden: true } : {}) };
};
/** what lies about in it, and how much of each: plastic is about three quarters of what is washed up on Accra's beaches,
 *  most of it water sachets, wrappers, bottles and their caps (docs/research/sea-shore/02-sand-and-wet-shore.md). The
 *  order of public/textures/wrack.bin (tools/shore/wrackbake.py) */
export const WRACK_PIECES = [15, 9, 6, 7, 6, 4, 12, 8, 5, 3, 4, 13, 5] as const;

/** the beach's own, where nothing is drawn: the last tide's weed line, the shells and the waves' ripples under the shallow water (1: as they were made) */
export interface BeachRec { weed: number; shells: number; ripples: number }
export const beachOf = (r: Partial<BeachRec> | undefined): BeachRec => ({ weed: num(r?.weed, 1, 0, 1.5), shells: num(r?.shells, 1, 0, 1.5), ripples: num(r?.ripples, 1, 0, 2) });

/** each line cut where it is broken: its runs, x and z in world metres */
function runs<T extends { pts: SPt[]; gaps?: number[] }>(list: readonly T[]): { of: T; q: SPt[] }[] {
  return list.flatMap((l) => runsOf(l.pts.length, l.gaps).map(([a, b]) => ({ of: l, q: l.pts.slice(a, b + 1) })).filter((r) => r.q.length >= 2));
}
const seedOf = (id: string): number => { let h = 7; for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) % 65521; return h + 1; };

export interface WrackRun { of: WrackRec; q: SPt[] }
export const wrackRuns = (list: readonly WrackRec[]): WrackRun[] => runs(list.filter((w) => !w.hidden).map(wrackOf));
/** the runs as lines.rs `Wrack.set` takes them */
export function strewnSet(l: readonly WrackRun[]): { pts: Float32Array; start: Uint32Array; lines: Float32Array; weights: Float32Array } {
  const start = new Uint32Array(l.length + 1), lines = new Float32Array(l.length * 4);
  l.forEach((r, k) => { start[k + 1] = start[k] + r.q.length; lines.set([r.of.width / 2, r.of.litter, r.of.broken, seedOf(r.of.id) + k * 0.37], k * 4); });
  return { pts: Float32Array.from(l.flatMap((r) => r.q.flatMap(([x, y]) => [x, -y]))), start, lines, weights: Float32Array.from(WRACK_PIECES) };
}

/** who made a track, in lines.rs MAKERS' order */
export const TRACK_MAKERS = [
  ['trainer', 'A person in trainers'], ['leather', 'A person in leather shoes'], ['flat', 'A person in sandals'], ['bare', 'A person barefoot'], ['horse', 'A horse'], ['cattle', 'Cattle'],
  ['dog', 'A dog'], ['hen', 'A hen'], ['car', 'A car'], ['quad', 'A quad bike'], ['bike', 'A motorbike'], ['canoe', 'A canoe, pushed down'],
] as const;
export type TrackWho = (typeof TRACK_MAKERS)[number][0];
export interface TrackRec {
  id: string;
  name: string;
  pts: SPt[];
  gaps?: number[];
  who: TrackWho;
  /** the print shape it leaves (src/shore/prints.ts), or null: its maker's own; one that is gone: a plain dent */
  shape: string | null;
  size: number;
  /** how many went that way, and how wide apart they went (m) */
  count: number;
  spread: number;
  /** how old: 0 just made, 1 as good as gone */
  worn: number;
  /** how hard they trod (1: as they weigh) */
  weight: number;
  seed: number;
  hidden?: boolean;
}
export const trackOf = (r: Partial<TrackRec> & { pts: SPt[] }): TrackRec => {
  const gaps = gapsOf(r.gaps, r.pts.length), who = TRACK_MAKERS.some(([w]) => w === r.who) ? r.who! : 'bare';
  return { id: r.id ?? '', name: r.name ?? 'Track', pts: r.pts, ...(gaps ? { gaps } : {}), who, shape: typeof r.shape === 'string' ? r.shape : null, size: num(r.size, 1, 0.5, 2), count: Math.round(num(r.count, 1, 1, 20)), spread: num(r.spread, 1.5, 0, 12),
    worn: num(r.worn, 0.15, 0, 0.95), weight: num(r.weight, 1, 0.2, 3), seed: Math.round(num(r.seed, 1, 0, 9999)), ...(r.hidden ? { hidden: true } : {}) };
};
const finer = (q: readonly SPt[]): SPt[] => q.flatMap((b, i) => {
  if (!i) return [b];
  const a = q[i - 1], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 3));
  return Array.from({ length: n }, (_, k): SPt => [a[0] + ((b[0] - a[0]) * (k + 1)) / n, a[1] + ((b[1] - a[1]) * (k + 1)) / n]);
});
/** the tracks as lines.rs `Touches.tracks` takes them; `heights`: the ground's at x, y pairs */
export function tracksSet(list: readonly TrackRec[], shapes: readonly PrintShapeRec[], heights: (xy: Float64Array) => ArrayLike<number>): { pts: Float32Array; start: Uint32Array; sets: Float32Array } {
  // (a node every 3 m at least, so each step knows how high it lies: wet or dry goes by that)
  const l = runs(list.filter((t) => !t.hidden).map(trackOf)).map((r) => ({ of: r.of, q: finer(r.q) })), start = new Uint32Array(l.length + 1), sets = new Float32Array(l.length * 8);
  l.forEach((r, k) => {
    const t = r.of, s = t.shape === null ? -1 : shapes.findIndex((x) => x.id === t.shape);
    start[k + 1] = start[k] + r.q.length;
    sets.set([TRACK_MAKERS.findIndex(([w]) => w === t.who), t.shape !== null && s < 0 ? PLAIN : s, t.size, t.count, t.spread, t.worn, t.weight, seedOf(t.id) + t.seed * 0.013 + k * 0.37], k * 8);
  });
  const xy = Float64Array.from(l.flatMap((r) => r.q.flat())), h = xy.length ? heights(xy) : [], pts = new Float32Array((xy.length / 2) * 3);
  for (let i = 0; i < xy.length / 2; i++) { pts[i * 3] = xy[i * 2]; pts[i * 3 + 1] = -xy[i * 2 + 1]; pts[i * 3 + 2] = h[i]; }
  return { pts, start, sets };
}
