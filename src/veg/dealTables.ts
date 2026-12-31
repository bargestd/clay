// The Eden trees' deal as Rust takes it (wasm/accra-veg plants.rs; Kobina, 12 Dec 2026: "i need this rust migration for
// the entire eden tree"): the tables src/veg/dealt.ts deals from, handed to the module once a worker, as they are (the
// pools' running weights as their Float32Arrays, the sizes' scales as Math.pow makes them), so the Rust deals every
// tree to the bit as the TypeScript does (tools/veg/dealcheck.ts). The TypeScript stays the reference, and the editor's
// (src/editor/ext/plants: a crown's size on the main thread, where this module is not loaded).
import init, { Edits, Plants } from '../wasm/veg/accra_veg.js';
import { VEG_TREE_KINDS, VEG_TREE_MODELS, VEG_TREE_PALMS } from './eden.gen';
import { VEG_HT, VEG_S0, VEG_SSTEP } from './species';
import { COLOUR_KIND, FLAMBOYANT, VEG_CITY_SHARES, VEG_FLOWERING, VEG_SPECIES_H, vegCityPools, vegModelH, vegPoolFor, type Pool } from './dealt';
import { leafCrowns } from './fallen';
import { NEW_GARDEN, NEW_WILD, SHRUB_ANY, SHRUB_GARDEN } from './shrubs';

/** `kinds`: the kinds a planted tree can be of by name (src/data/worldEdits.ts PlantEdit `tree`), in the tables' order */
export interface PlantsKit { p: Plants; e: Edits; memory: WebAssembly.Memory; kinds: string[] }
/** a tree of somebody's own (src/veg/own.ts): a kind of one size, drawn from the model numbered `slot` */
export interface OwnKindRow { id: string; slot: number; height: number }

/** the models a record's scale can name (wasm/accra-veg N_MODEL is 120; 128 covers `only`'s seven bits) */
const MODELS = 128;

/** the tables handed over (again, when a project's own trees change) */
export function fill(p: Plants, own: readonly OwnKindRow[] = []): string[] {
  // the models: height at scale 1 (as vegModelH, past the last one too), kind, whether it flowers
  const mh = new Float64Array(MODELS), mk = new Int32Array(MODELS).fill(-1), mf = new Uint8Array(MODELS);
  for (let i = 0; i < MODELS; i++) {
    mh[i] = vegModelH(i);
    const m = VEG_TREE_MODELS[i];
    if (m) { mk[i] = m.kind; mf[i] = m.flower > 0 ? 1 : 0; }
  }
  own.forEach((t, i) => { mh[t.slot] = t.height; mk[t.slot] = VEG_TREE_KINDS.length + i; mf[t.slot] = 0; });
  p.set_models(mh, mk, mf);
  // the kinds: the heights their sizes span (as fits finds them), their look rows
  const kinds = [...VEG_TREE_KINDS, ...own.map((t) => ({ id: t.id, metres: [t.height], models: [[t.slot]] }))], nk = kinds.length;
  const lo = new Float64Array(nk), hi = new Float64Array(nk), at = new Uint32Array(nk), looks = new Uint32Array(nk), len = new Uint32Array(nk);
  const rows: number[] = [];
  kinds.forEach((k, i) => {
    let l = Infinity, h = 0;
    for (const v of k.metres) if (v > 0) { l = Math.min(l, v); h = Math.max(h, v); }
    lo[i] = l; hi[i] = h;
    at[i] = rows.length; looks[i] = k.models.length; len[i] = k.models[0].length;
    for (const r of k.models) {
      if (r.length !== len[i]) throw new Error(`kind ${k.id}: look rows of different lengths`);
      rows.push(...r);
    }
  });
  p.set_kinds(lo, hi, at, looks, len, Int32Array.from(rows));
  // the pools: each species and tone's, then the city's three colour pools; each pool once
  const pools: Pool[] = [], tones: (Uint8Array | null)[] = [];
  const id = (pool: Pool | null, tone: Uint8Array | null = null): number => {
    if (!pool) return -1;
    let i = pools.indexOf(pool);
    if (i < 0) { i = pools.length; pools.push(pool); tones.push(tone); }
    return i;
  };
  const of = new Int32Array(64);
  for (let sp = 0; sp < 8; sp++) for (let t = 0; t < 8; t++) of[sp * 8 + t] = id(vegPoolFor(sp, t));
  const city = Int32Array.from(vegCityPools().map((c) => id(c.pool, c.tone)));
  const pAt = new Uint32Array(pools.length), pN = new Uint32Array(pools.length), pTotal = new Float64Array(pools.length);
  const entries = pools.reduce((n, q) => n + q.kind.length, 0);
  const kind = new Int32Array(entries), look = new Uint8Array(entries), acc = new Float32Array(entries), tone = new Uint8Array(entries);
  let e = 0;
  pools.forEach((q, i) => {
    pAt[i] = e; pN[i] = q.kind.length; pTotal[i] = q.total;
    for (let j = 0; j < q.kind.length; j++, e++) { kind[e] = q.kind[j]; look[e] = q.look[j]; acc[e] = q.acc[j]; tone[e] = tones[i]?.[j] ?? 0; }
  });
  p.set_pools(of, pAt, pN, pTotal, kind, look, acc, tone);
  p.set_city(city, Float64Array.from(VEG_CITY_SHARES), VEG_FLOWERING, COLOUR_KIND, FLAMBOYANT);
  // the palms by species, the species' heights, the height classes, the size classes' scales
  const palms = new Int32Array(8).fill(-1);
  for (const [sp, m] of Object.entries(VEG_TREE_PALMS)) palms[Number(sp)] = m;
  p.set_misc(palms, Float64Array.from(VEG_SPECIES_H), Float64Array.from(VEG_HT), Float64Array.from({ length: 32 }, (_, k) => VEG_S0 * Math.pow(VEG_SSTEP, k)));
  const ks = (l: readonly (readonly [number, number])[]) => Uint32Array.from(l.map((x) => x[0]));
  const ws = (l: readonly (readonly [number, number])[]) => Float64Array.from(l.map((x) => x[1]));
  p.set_shrubs(ks(SHRUB_ANY), ws(SHRUB_ANY), ks(NEW_WILD), ws(NEW_WILD), ks(NEW_GARDEN), ws(NEW_GARDEN));
  p.set_garden(ks(SHRUB_GARDEN), ws(SHRUB_GARDEN));
  return kinds.map((k) => k.id);
}

let kit: Promise<PlantsKit> | null = null;
/** the module, loaded and filled once a worker */
export function plantsKit(): Promise<PlantsKit> {
  return (kit ??= init().then((w) => {
    const p = new Plants();
    const kinds = fill(p);
    const e = new Edits();
    e.set_crowns(...leafCrowns());
    return { p, e, memory: w.memory, kinds };
  }));
}
