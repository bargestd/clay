// Each kind of the sea's animals, plants and rocks as the editor's Sea rows have it (world.json `seaParts.kinds`,
// src/render/water/seaParts.ts), in the place worker: the numbers of a kind that was changed are written into this
// worker's own copy of the tables every layout reads (PLANTS, FISH: src/render/seaLife/species.ts), from the ones it was
// made with, which are kept here. The page's copy of the tables is never touched. Nothing changed: the tables are as
// they were made, to the bit, and so is everything laid out from them. The layer everywhere is always dealt from the
// tables as made (`asMade`), then only a changed kind's own are thinned, added to, sized or coloured over it
// (seaAmbient.ts), so a change to one kind never moves another.
import type { SeaKindRec } from '../../data/worldEdits';
import { FISH, PLANTS } from '../../render/seaLife/species';

const PLANT0 = PLANTS.map((p) => ({ depth: [...p.depth], size: [...p.size], colours: [...p.colours] }));
const FISH0 = FISH.map((f) => ({ len: [...f.len], depth: [...f.depth] }));

/** a kind that was changed: how many and how big against as made, whether its depths or its colour are its own now */
export interface KindSet { many: number; size: number; depth: boolean; colour: boolean }
/** the changed kinds (PLANTS', FISH's order), null as made */
export const PLANT_SET: (KindSet | null)[] = PLANTS.map(() => null);
export const FISH_SET: (KindSet | null)[] = FISH.map(() => null);
/** what of them is changed: a rock formation, a plant or loose rock, a fish */
export const changed = { rocks: false, plants: false, fish: false };
const setOf = (r: SeaKindRec | undefined): KindSet | null => {
  const s = { many: Math.max(0, r?.many ?? 1), size: r?.size ?? 1, depth: !!r?.depth, colour: !!r?.colour };
  return s.many !== 1 || s.size !== 1 || s.depth || s.colour ? s : null;
};
/** run `f` with the tables as they were made */
export function asMade<T>(f: () => T): T {
  if (!changed.rocks && !changed.plants && !changed.fish) return f();
  const p = PLANTS.map((q) => [q.depth, q.size, q.colours] as const), l = FISH.map((q) => [q.len, q.depth] as const);
  PLANTS.forEach((q, k) => { q.depth = PLANT0[k].depth as typeof q.depth; q.size = PLANT0[k].size as typeof q.size; q.colours = PLANT0[k].colours; });
  FISH.forEach((q, k) => { q.len = FISH0[k].len as typeof q.len; q.depth = FISH0[k].depth as typeof q.depth; });
  try { return f(); } finally {
    PLANTS.forEach((q, k) => { [q.depth, q.size, q.colours] = p[k]; });
    FISH.forEach((q, k) => { [q.len, q.depth] = l[k]; });
  }
}
/** a plant kind's four depths as made */
export const madeDepth = (k: number): readonly number[] => PLANT0[k].depth;

/** the kinds as they are now: `plants` and `fish` by the kind's index. The same for the same record */
export function setSeaKinds(plants: Record<number, SeaKindRec>, fish: Record<number, SeaKindRec>): void {
  PLANTS.forEach((p, k) => {
    const b = PLANT0[k], r = plants[k], s = r?.size ?? 1;
    PLANT_SET[k] = setOf(r);
    p.size = s === 1 ? [b.size[0], b.size[1]] : [b.size[0] * s, b.size[1] * s];
    // (its four depths: the ends as set, the two between them at the same shares of the way)
    const d = b.depth, span = d[3] - d[0], [lo, hi] = r?.depth ?? [d[0], d[3]];
    p.depth = r?.depth ? [lo, lo + ((d[1] - d[0]) / span) * (hi - lo), lo + ((d[2] - d[0]) / span) * (hi - lo), hi] : [d[0], d[1], d[2], d[3]];
    p.colours = r?.colour ? [parseInt(r.colour.replace('#', ''), 16)] : [...b.colours];
  });
  FISH.forEach((f, k) => {
    const b = FISH0[k], r = fish[k], s = r?.size ?? 1;
    FISH_SET[k] = setOf(r);
    f.len = s === 1 ? [b.len[0], b.len[1]] : [b.len[0] * s, b.len[1] * s];
    f.depth = r?.depth ? [r.depth[0], r.depth[1]] : [b.depth[0], b.depth[1]];
  });
  changed.rocks = PLANTS.some((p, k) => p.formation && PLANT_SET[k]);
  changed.plants = PLANTS.some((p, k) => !p.formation && PLANT_SET[k]);
  changed.fish = FISH_SET.some((s) => s);
}
