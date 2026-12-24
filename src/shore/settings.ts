// The beach's sand: its kinds and the patches drawn on it, as the world file keeps them and the shader takes them
// (Kobina, 22 Dec 2026: "I want sand varieties"; "this is a game engine where things are supposed to be
// creatable/editable/deletable"; docs/research/sea-shore/02-sand-and-wet-shore.md, 06-editable.md).
//
// A sand kind is a row of a table: its scan, its tint over the beach's own colour, its relief, and so on. Nine are made
// here (the beach is laid with them by where they lie: src/render/shore/sandGlsl.ts); any can be changed, copied, and the
// copies deleted. A sand patch is an outline with a kind and settings of its own laid over the beach.
import type { Quality } from '../core/quality';
import { WRACK_STEP, type WrackRec } from './lines';

export type SPt = [number, number];
/** the scans a kind can show: the ground's normal array's layers (pipeline sands.py, terrain.ts GTILE's order); how deep each
 *  is from its highest grain to its lowest (m): the depth whose slopes are its normals', as they are lit */
export const SAND_SCANS = {
  trodden: { label: 'Trodden, all prints', layer: 12, turn: true, depth: 0.041 },
  loose: { label: 'Loose, dips and creases', layer: 13, turn: true, depth: 0.033 },
  damp: { label: 'Damp, packed', layer: 14, turn: false, depth: 0 },
  packed: { label: 'Dense, grainy', layer: 15, turn: true, depth: 0.008 },
  wash: { label: 'Washed smooth, streaks', layer: 16, turn: false, depth: 0 },
  // (the ground's shingle, read with the ground's scans, in its own colours: terrain.ts gCell)
  shells: { label: 'Shells and shingle', layer: 10, turn: true, depth: 0 },
  plain: { label: 'None, bare grain', layer: -1, turn: true, depth: 0 },
} as const;
export type SandScan = keyof typeof SAND_SCANS;

export interface SandKindRec {
  id: string;
  name: string;
  scan: SandScan;
  /** its colour as the beach's dry sand times this (linear: red, green, blue) */
  tint: [number, number, number];
  /** the scan's relief (1: its own) and its tile (m) */
  relief: number;
  tile: number;
  /** how much of the scan's light and dark shows */
  grain: number;
  /** wind ripples, 12 cm apart (0..1) */
  ripples: number;
  /** dried weed, twigs and litter lying on it (0..1) */
  weed: number;
  /** grains to a square metre that can flash at once, in a bright sun */
  sparkle: number;
  /** how deep a foot goes in (cm, a person's weight, dry) */
  soft: number;
  /** how well it holds water (0..1): a patch of it is at least this damp by itself, and wet, it shines the sooner and the
   *  clearer (packed sand keeps the water at its top, loose sand lets it sink) */
  water: number;
  /** the kind it was copied from: patches of a deleted kind take it */
  from?: string;
  /** its patches are not drawn (its eye in Entities) */
  hidden?: boolean;
}
export interface SandPatchRec {
  id: string;
  name: string;
  ring: SPt[];
  /** how sharp the edge is at each node (0 natural .. 1 sharp; none: all natural), as the grass patches' */
  edge?: number[];
  kind: string;
  /** how much of the beach's own sand it covers (0..1) */
  cover: number;
  /** null: as the beach is there, or as the kind has it */
  damp: number | null;
  trodden: number | null;
  ripples: number | null;
  sparkle: number | null;
  /** how deep a foot goes in (cm) and how long a print lasts (minutes): the prints' (step 3) */
  sink: number | null;
  prints: number | null;
  hidden?: boolean;
}

const K = (id: string, name: string, scan: SandScan, tint: SandKindRec['tint'], o: Partial<SandKindRec> = {}): SandKindRec =>
  ({ id, name, scan, tint, relief: 1, tile: 2, grain: 1, ripples: 0, weed: 0, sparkle: 1, soft: 2, water: 0, ...o });
/** the kinds the beach is laid with, in the shader's order (sandGlsl.ts SD_*) */
export const SAND_KINDS: readonly SandKindRec[] = [
  K('trodden', 'Trodden', 'trodden', [1, 1, 1], { tile: 2.6, relief: 1.1, sparkle: 2, soft: 4.5 }),
  K('loose', 'Loose', 'loose', [1.07, 1.07, 1.06], { relief: 1.25, tile: 2.6, sparkle: 3, soft: 5.5 }),
  K('rippled', 'Wind-rippled', 'loose', [1.03, 1.03, 1.03], { relief: 0.35, ripples: 1, sparkle: 3, soft: 4 }),
  K('crusted', 'Crusted', 'packed', [0.9, 0.89, 0.86], { tile: 1.8, relief: 1.3, grain: 1.6, sparkle: 1, soft: 1.5 }),
  K('damp', 'Damp, packed', 'damp', [0.96, 0.96, 0.96], { tile: 1.87, grain: 1.3, sparkle: 0, soft: 1.5, water: 0.5 }),
  K('wash', 'The wash', 'wash', [1, 1, 1], { relief: 0.5, sparkle: 0, soft: 1, water: 0.85 }),
  K('wrack', 'Wrack line', 'damp', [0.93, 0.93, 0.92], { tile: 1.87, weed: 0.8, sparkle: 0.5, soft: 2, water: 0.2 }),
  K('shells', 'Shell drift', 'shells', [1.45, 1.47, 1.5], { sparkle: 5, soft: 1 }),
  K('stained', 'Stained', 'loose', [0.62, 0.62, 0.65], { relief: 0.6, sparkle: 1, soft: 2 }),
];
/** the beach's dry colour beside its aim in the terrain (terrain.ts, 178 159 143): what makes the ground under your feet
 *  the colour it is on the screen today (Kobina, 22 Dec 2026, Labadi's sand: "As now"), its red over blue 1.24 as in his
 *  pictures of it (1.18 to 1.31) */
export const SAND_WARM = [0.75, 0.695, 0.62] as const;
export const SAND_KIND_MOST = 32;
export const SAND_PATCH_MOST = 255;
const byId = new Map(SAND_KINDS.map((k) => [k.id, k]));
export const builtIn = (id: string): SandKindRec | undefined => byId.get(id);

const num = (v: unknown, d: number, lo: number, hi: number): number => { const n = Number(v); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; };
const opt = (v: unknown, lo: number, hi: number): number | null => (v === null || v === undefined ? null : num(v, lo, lo, hi));
/** the kinds as they stand: the nine, each as the world file has it changed, then the made ones (in its order) */
export function kindsOf(saved: readonly SandKindRec[] | undefined): SandKindRec[] {
  const clean = (r: SandKindRec): SandKindRec => {
    const d = byId.get(r.id) ?? byId.get(r.from ?? '') ?? SAND_KINDS[1], t = Array.isArray(r.tint) ? r.tint : d.tint;
    return { id: r.id, name: String(r.name || d.name), scan: r.scan in SAND_SCANS ? r.scan : d.scan, tint: [0, 1, 2].map((k) => num(t[k], 1, 0.05, 2.5)) as SandKindRec['tint'],
      relief: num(r.relief, d.relief, 0, 3), tile: num(r.tile, d.tile, 0.5, 8), grain: num(r.grain, d.grain, 0, 3), ripples: num(r.ripples, d.ripples, 0, 1), weed: num(r.weed, d.weed, 0, 1), sparkle: num(r.sparkle, d.sparkle, 0, 10),
      soft: num(r.soft, d.soft, 0, 12), water: num(r.water, d.water, 0, 1), ...(r.from ? { from: r.from } : {}), ...(r.hidden ? { hidden: true } : {}) };
  };
  const list = (saved ?? []).filter((r) => r && typeof r.id === 'string'), own = new Map(list.map((r) => [r.id, r]));
  return [...SAND_KINDS.map((k) => { const r = own.get(k.id); return r ? clean(r) : { ...k, tint: [...k.tint] as SandKindRec['tint'] }; }),
    ...list.filter((r) => !byId.has(r.id)).map(clean)].slice(0, SAND_KIND_MOST);
}
/** what of the kinds the world file keeps: the made ones, and the nine where they are not as made here */
export const kindsToSave = (all: readonly SandKindRec[]): SandKindRec[] => all.filter((k) => { const b = byId.get(k.id); return !b || (Object.keys({ ...b, ...k }) as (keyof SandKindRec)[]).some((f) => String(b[f]) !== String(k[f])); });

export function patchOf(r: Partial<SandPatchRec> & { ring: SPt[] }): SandPatchRec {
  return { id: r.id ?? '', name: r.name ?? 'Sand', ring: r.ring, ...(r.edge ? { edge: r.edge } : {}), kind: r.kind ?? 'loose', cover: num(r.cover, 1, 0, 1), damp: opt(r.damp, 0, 1), trodden: opt(r.trodden, 0, 1),
    ripples: opt(r.ripples, 0, 1), sparkle: opt(r.sparkle, 0, 10), sink: opt(r.sink, 0, 12), prints: opt(r.prints, 0, 120), ...(r.hidden ? { hidden: true } : {}) };
}
export const freshPatch = (id: string, ring: SPt[], like?: SandPatchRec): SandPatchRec => patchOf({ ...(like ?? {}), id, name: 'Sand', ring, edge: undefined, hidden: false });

/** the patches as they are laid, the last on top: the world file lists them as Entities does, the top one first; none
 *  hidden, itself or by its kind */
export function patchesLaid(saved: readonly SandPatchRec[] | undefined, kinds: readonly SandKindRec[]): SandPatchRec[] {
  const off = new Set(kinds.filter((k) => k.hidden).map((k) => k.id));
  return (saved ?? []).filter((p) => Array.isArray(p.ring) && p.ring.length >= 3 && !p.hidden && !off.has(p.kind)).map(patchOf).reverse();
}

/** a kind taken away: the patches of it go to the one it was copied from (a kind made here is never deleted) */
export function withoutKind(kinds: readonly SandKindRec[], patches: readonly SandPatchRec[], id: string): { kinds: SandKindRec[]; patches: SandPatchRec[] } {
  const k = kinds.find((x) => x.id === id);
  if (!k || byId.has(id)) return { kinds: [...kinds], patches: [...patches] };
  const to = kinds.some((x) => x.id === k.from) ? k.from! : 'loose';
  return { kinds: kinds.filter((x) => x.id !== id).map((x) => (x.from === id ? { ...x, from: to } : x)), patches: patches.map((p) => (p.kind === id ? { ...p, kind: to } : p)) };
}
/** a copy of a kind, its name the next free one */
export function copyKind(kinds: readonly SandKindRec[], id: string, newId: string): SandKindRec | null {
  const k = kinds.find((x) => x.id === id);
  if (!k || kinds.length >= SAND_KIND_MOST) return null;
  let n = 2;
  while (kinds.some((x) => x.name === `${k.name} ${n}`)) n++;
  return { ...k, tint: [...k.tint], id: newId, name: `${k.name} ${n}`, from: id };
}

/** the shader's table: three vectors a kind (sandGlsl.ts uSdK): tint and scan layer; tile (under 0: the scan may not be
 *  turned), relief, grain, sparkle; ripples, the scan's depth (m, for the look through it at an angle), how well it holds
 *  water, its weed */
export function kindsTable(kinds: readonly SandKindRec[], out: Float32Array): void {
  out.fill(0);
  kinds.slice(0, SAND_KIND_MOST).forEach((k, i) => {
    const s = SAND_SCANS[k.scan];
    out.set([...k.tint, s.layer, s.turn ? k.tile : -k.tile, k.relief, k.grain, k.sparkle, k.ripples, s.depth, k.water, k.weed], i * 12);
  });
}
/** a patch's row in the map's table (sandMap.ts): kind, cover; dampness, trodden; ripples, sparkle; how deep a foot goes in,
 *  how long a print lasts (255: not its own); nothing (a wrack line's: its width) */
export function patchRow(p: SandPatchRec, kinds: readonly SandKindRec[]): number[] {
  const b = (v: number | null, most = 1) => (v === null ? 255 : Math.round((Math.min(v, most) / most) * 200)), i = kinds.findIndex((k) => k.id === p.kind);
  return [i < 0 ? 1 : i, Math.round(p.cover * 200), b(p.damp), b(p.trodden), b(p.ripples), b(p.sparkle, 10), b(p.sink, 12), b(p.prints, 120), 0, 0];
}
/** a wrack line's row in the same table: 128 in the kind's place, its weed; its dampness; its shells; then half its width
 *  and how broken up it is */
export function wrackRow(w: WrackRec): number[] {
  const b = (v: number | null) => (v === null ? 255 : Math.round(v * 200));
  return [128, b(w.weed), b(w.damp), 255, b(w.shells), 255, 255, 255, Math.max(1, Math.min(255, Math.round(w.width / 2 / WRACK_STEP))), b(w.broken)];
}

/** The shore's values on each preset as they are to be once Kobina has seen it and said so; the live presets
 *  (src/core/quality.ts) are 0 until then. The shore playground runs with these */
export const SHORE_TRIAL: Record<Quality['preset'], Pick<Quality, 'sandKinds' | 'sandSparkle' | 'sandRelief' | 'shorePrints' | 'shoreSand' | 'shoreSplash' | 'shoreWater' | 'shoreRain' | 'shoreLitter' | 'floodBodies'>> = {
  low: { sandKinds: 1, sandSparkle: 0, sandRelief: 0, shorePrints: 8, shoreSand: 0, shoreSplash: 128, shoreWater: 16, shoreRain: 0, shoreLitter: 0, floodBodies: 2 }, medium: { sandKinds: 1, sandSparkle: 8, sandRelief: 4, shorePrints: 24, shoreSand: 1, shoreSplash: 400, shoreWater: 48, shoreRain: 150, shoreLitter: 16, floodBodies: 4 },
  high: { sandKinds: 1, sandSparkle: 14, sandRelief: 10, shorePrints: 64, shoreSand: 3, shoreSplash: 1500, shoreWater: 96, shoreRain: 400, shoreLitter: 28, floodBodies: 6 }, ultra: { sandKinds: 1, sandSparkle: 22, sandRelief: 18, shorePrints: 128, shoreSand: 4, shoreSplash: 4000, shoreWater: 192, shoreRain: 900, shoreLitter: 42, floodBodies: 8 },
};
