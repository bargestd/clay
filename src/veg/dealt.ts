// Which tree stands at a placement (Kobina, 11 Dec 2026: "now let's get them in the game ... all eden trees as well as
// the ones from ez tree"; "small, medium and large variations ... should control height too"). The pipeline settles a
// plant's species (street, park, umbrella, small, conifer, palm), its tone and its size; this deals it one of the
// playground's kinds from its species' pool for its colour (tools/veg/plants/kinds.json, src/veg/eden.gen.ts
// VEG_TREE_POOLS), by 70 m patch so an avenue or a compound is mostly one kind, as they are planted, and the size of that
// kind nearest the height the pipeline gave it (extra small to extra large: each its own model, grown to that height in
// the playground, so a smaller tree is a younger one, not a shrunk copy). The model rides in the scale the plant's
// record keeps (`VEG_MODEL_STEP` a model), with the scale left to make up the rest of the height.
import { hash32 } from '../core/hash';
import { VEG_TREE_GEO, VEG_TREE_KINDS, VEG_TREE_MODELS, VEG_TREE_PALMS, VEG_TREE_POOLS } from './eden.gen';
import { VEG_HT, VEG_S0, VEG_SPECIES, VEG_SSTEP } from './species';

/** a tree's model rides in its record's scale, this much a model (wasm/accra-veg MODEL_STEP: keep in step) */
export const VEG_MODEL_STEP = 32;
/** the species' heights (m) the pipeline's sizes are a share of: the trees each species was drawn with until 11 Dec 2026
 *  (neem 10.6, khaya 16.2, flamboyant 12.5, mango 7.6, casuarina 14.3; the shrub's are its kinds'; the palms 15, 17.3) */
export const VEG_SPECIES_H = [10.6, 16.2, 12.5, 7.6, 14.3, 1, 15, 17.3] as const;
/** a tone's colour group (the pools' keys) */
const GROUP = ['green', 'green', 'green', 'green', 'yellow', 'pink', 'white', 'red'] as const;
/** a kind fits a plant this many times taller or shorter than its extra large or extra small */
const REACH = 1.45;

/** a model's height at scale 1 (m) */
export const vegModelH = (m: number): number => VEG_TREE_GEO[VEG_TREE_MODELS[m]?.geo ?? 0]?.height ?? 10;
/** a record's scale: its model and its own scale */
export const vegModelOf = (s: number): { model: number; scale: number } => {
  const model = Math.floor(s / VEG_MODEL_STEP);
  return { model, scale: s - model * VEG_MODEL_STEP };
};

// (each pool as its entries' kinds, looks and running weights, made once)
export interface Pool { kind: Int16Array; look: Uint8Array; acc: Float32Array; total: number }
const POOLS = new Map<string, Pool>();
const poolOf = (sp: number, tone: number): Pool | null => {
  const name = VEG_SPECIES[sp], group = GROUP[tone & 7], key = `${name}.${group}`;
  let p = POOLS.get(key);
  if (p) return p;
  const list = VEG_TREE_POOLS[name]?.[group] ?? VEG_TREE_POOLS['*']?.[group] ?? VEG_TREE_POOLS[name]?.green;
  if (!list?.length) return null;
  p = { kind: new Int16Array(list.length), look: new Uint8Array(list.length), acc: new Float32Array(list.length), total: 0 };
  list.forEach(([k, l, w], i) => { p!.kind[i] = k; p!.look[i] = l; p!.total += w; p!.acc[i] = p!.total; });
  POOLS.set(key, p);
  return p;
};
/** the kind's sizes that a plant `hp` m tall can be (its range, with REACH beyond each end) */
const fits = (k: number, hp: number): boolean => {
  if (k < 0) return true;
  const m = VEG_TREE_KINDS[k].metres;
  let lo = Infinity, hi = 0;
  for (const v of m) if (v > 0) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
  return hp >= lo / REACH && hp <= hi * REACH;
};
/** the entry of `p` at `u` (0..1) of its weight, among those that fit `hp` where any do */
function pick(p: Pool, u: number, hp: number): number {
  let total = 0;
  for (let i = 0; i < p.kind.length; i++) if (fits(p.kind[i], hp)) total += p.acc[i] - (i ? p.acc[i - 1] : 0);
  const all = total <= 0, t = u * (all ? p.total : total);
  let run = 0;
  for (let i = 0; i < p.kind.length; i++) {
    if (!all && !fits(p.kind[i], hp)) continue;
    run += p.acc[i] - (i ? p.acc[i - 1] : 0);
    if (t < run) return i;
  }
  return p.kind.length - 1;
}

/**
 * The model and the record's scale for a tree: species `sp`, tone `tone`, standing at (x, y) (m, the city's), its own
 * hash `h`, and `hp` its height (m) as the pipeline sized it. A palm keeps its own model and scale (`s`).
 */
export function vegDeal(sp: number, tone: number, x: number, y: number, h: number, hp: number, s: number): number {
  const palm = (VEG_TREE_PALMS as Record<number, number>)[sp];
  if (palm !== undefined) return s + palm * VEG_MODEL_STEP;
  const p = poolOf(sp, tone);
  if (!p) return s;
  // (the patch's kind, and one tree in eight its own)
  const ph = hash32((Math.imul(Math.floor(x / 70), 73856093) ^ Math.imul(Math.floor(y / 70), 19349663) ^ Math.imul(sp * 8 + (tone & 7) + 7, 83492791)) >>> 0);
  const own = ((h >>> 5) & 7) === 0;
  const e = pick(p, (own ? hash32((h ^ 0x3c6ef372) >>> 0) : ph) / 4294967296, hp);
  const k = p.kind[e];
  if (k < 0) {
    const m = (VEG_TREE_PALMS as Record<number, number>)[k === -1 ? 6 : 7];
    return Math.max(0.05, Math.min(3, hp / vegModelH(m))) + m * VEG_MODEL_STEP;
  }
  // its size: the nearest in height
  const kind = VEG_TREE_KINDS[k], row = kind.models[Math.min(p.look[e], kind.models.length - 1)];
  let best = -1, bd = Infinity;
  for (let z = 0; z < row.length; z++) {
    if (row[z] < 0) continue;
    const d = Math.abs(Math.log(hp / vegModelH(row[z])));
    if (d < bd) { bd = d; best = row[z]; }
  }
  if (best < 0) return s;
  return Math.max(0.05, Math.min(3, hp / vegModelH(best))) + best * VEG_MODEL_STEP;
}

/** a plant's tree as the chunk builder deals it (the editor's crown and pane): its model's geometry and its own scale;
 *  `k` its size step, `hc` its height class; `placed` a plant placed in the editor (its tone as set), else the
 *  pipeline's (its colour the city's, vegDealCity) */
export function vegTreeAt(sp: number, tone: number, x: number, y: number, h: number, k: number, hc: number, placed = false): { geo: (typeof VEG_TREE_GEO)[number]; model: number; scale: number } {
  const s = VEG_S0 * Math.pow(VEG_SSTEP, k & 31), hp = VEG_SPECIES_H[sp] * s * (VEG_HT[hc & 3] ?? 1);
  const { model, scale } = vegModelOf(placed ? vegDeal(sp, tone & 7, x, y, h, hp, s) : vegDealCity(sp, tone & 7, x, y, h, hp, s));
  return { geo: VEG_TREE_GEO[VEG_TREE_MODELS[model]?.geo ?? 0], model, scale };
}

// ---------------------------------------------------------------------------------------------- the city's colours
// Kobina, 12 Dec 2026: "make only 10% of the trees in the city the colored ones. 3% yellow and white, 3% green and white
// and the rest 84% green and 10 of the green with flowers". The pipeline's tones had made 93% of the trees green (0.8%
// of them in flower), 1.4% the white look, 1.2% the green and yellow one and 4.5% the coloured ones (measured over the
// 3.68 million trees of the 300 packs). The pipeline's trees (not the palms, not a plant placed in the editor, whose
// tone is as set) are now dealt their colour here, by 70 m patch as their kinds are (one tree in eight its own), and
// in flower tree by tree:
//   green (84%): its species' green kinds, as before (the same kind as before where it was green); a tenth of them in
//     flower (a flowering tone: the red for the flamboyant, the white for the rest, the shader's own test), each tree
//     by its own hash. Only the kinds that flower show it (neem, almond, flamboyant, rain tree, ceiba, mango, orange:
//     two thirds of the green), so those flower at FLOWERING, a tenth of the green over two thirds;
//   green and yellow (3%): the colour kind's yellow-and-green variegated leaf (his "yellow and white");
//   green and white (3%): its white look, the white-and-green variegated leaf;
//   coloured (10%): its red, red maple, copper, pink, bougainvillea, purple, yellow and orange looks, each colour (the
//     reds, the pinks, the yellows) as common as the others, within each as their pools weighed them.
/** the shares of the city's trees: coloured, green and yellow, green and white (the rest green) */
export const VEG_CITY_SHARES = [0.10, 0.03, 0.03] as const;
/** of the green trees whose kind flowers, the share in flower (a tenth of all the green) */
export const VEG_FLOWERING = 0.15;
/** the colour kind (src/veg/eden.gen.ts VEG_TREE_KINDS 'colour') and its looks: [look, weight, tone] */
export const COLOUR_KIND = VEG_TREE_KINDS.findIndex((k) => k.id === 'colour');
const COLOURED: readonly (readonly [number, number, number])[] = [
  [0, 40 / 300, 7], [6, 35 / 300, 7], [7, 25 / 300, 7],            // red, red maple, copper
  [1, 45 / 300, 5], [8, 30 / 300, 5], [4, 25 / 300, 5],            // pink, bougainvillea, purple
  [5, 40 / 195, 4], [3, 25 / 195, 4],                              // yellow, orange
];
const YELLOW_GREEN: readonly (readonly [number, number, number])[] = [[9, 1, 4]];
const WHITE_GREEN: readonly (readonly [number, number, number])[] = [[2, 1, 6]];
/** the flamboyant blooms red: its flowering tone the red's */
export const FLAMBOYANT = VEG_TREE_KINDS.findIndex((k) => k.id === 'flamboyant');
/** the colour's pools as the deal's pools, made once */
const colourPool = (list: readonly (readonly [number, number, number])[], key: string): Pool => {
  let p = POOLS.get(key);
  if (p) return p;
  p = { kind: new Int16Array(list.length), look: new Uint8Array(list.length), acc: new Float32Array(list.length), total: 0 };
  list.forEach(([l, w], i) => { p!.kind[i] = COLOUR_KIND; p!.look[i] = l; p!.total += w; p!.acc[i] = p!.total; });
  POOLS.set(key, p);
  return p;
};
/** the tone the last vegDealCity dealt (0 to 3 a green stand's own tint, 4 to 7 a colour or a flowering tree) */
export let vegCityTone = 0;

/** the size of kind `k` in look row `look` nearest a plant `hp` m tall, as the record's scale (or `s` where none) */
export function sized(k: number, look: number, hp: number, s: number): number {
  const kind = VEG_TREE_KINDS[k], row = kind.models[Math.min(look, kind.models.length - 1)];
  let best = -1, bd = Infinity;
  for (let z = 0; z < row.length; z++) {
    if (row[z] < 0) continue;
    const d = Math.abs(Math.log(hp / vegModelH(row[z])));
    if (d < bd) { bd = d; best = row[z]; }
  }
  if (best < 0) return s;
  return Math.max(0.05, Math.min(3, hp / vegModelH(best))) + best * VEG_MODEL_STEP;
}

/**
 * The model and the record's scale for one of the pipeline's trees, with its colour the city's (above): as vegDeal,
 * and the tone its record keeps left in `vegCityTone`. `tone` the pipeline's (its low two bits a green stand's tint).
 */
export function vegDealCity(sp: number, tone: number, x: number, y: number, h: number, hp: number, s: number): number {
  const palm = (VEG_TREE_PALMS as Record<number, number>)[sp];
  vegCityTone = tone & 7;
  if (palm !== undefined) return s + palm * VEG_MODEL_STEP;
  const px = Math.floor(x / 70), py = Math.floor(y / 70);
  // (the patch's colour, and one tree in eight its own: hashes of their own, apart from the kind's)
  const own = ((h >>> 5) & 7) === 0;
  const pc = hash32((Math.imul(px, 73856093) ^ Math.imul(py, 19349663) ^ Math.imul(sp * 8 + 5, 83492791) ^ 0x2545f491) >>> 0);
  const uc = (own ? hash32((h ^ 0x6a09e667) >>> 0) : pc) / 4294967296;
  const [sc, sy, sw] = VEG_CITY_SHARES;
  const list = uc < sc ? COLOURED : uc < sc + sy ? YELLOW_GREEN : uc < sc + sy + sw ? WHITE_GREEN : null;
  if (list) {
    const p = colourPool(list, list === COLOURED ? 'city.coloured' : list === YELLOW_GREEN ? 'city.yellow' : 'city.white');
    const e = pick(p, (own ? hash32((h ^ 0x3c6ef372) >>> 0) : hash32((pc ^ 0x510e527f) >>> 0)) / 4294967296, hp);
    vegCityTone = list[e][2];
    return sized(COLOUR_KIND, p.look[e], hp, s);
  }
  // green: its species' green kinds, dealt as before; in flower a share of the time where its kind flowers, tree by
  // tree (by its own hash: a 70 m patch drawn at once put whole stands in flower and none round them, which read as
  // most trees flowering wherever one stood; look check, 13 Dec 2026)
  const t = tone & 3;
  vegCityTone = t;
  const v = vegDeal(sp, t, x, y, h, hp, s);
  const m = VEG_TREE_MODELS[Math.floor(v / VEG_MODEL_STEP)];
  if (m && m.flower > 0 && hash32((h ^ 0x5be0cd19) >>> 0) / 4294967296 < VEG_FLOWERING) vegCityTone = m.kind === FLAMBOYANT ? 7 : 6;
  return v;
}

/** for wasm/accra-veg plants.rs (src/veg/dealTables.ts): the pool a species and tone deal from (null none), as vegDeal
 *  finds it */
export const vegPoolFor = (sp: number, tone: number): Pool | null => poolOf(sp, tone);
/** and the city's three colour pools (coloured, green and yellow, green and white), each entry's tone with them */
export const vegCityPools = (): { pool: Pool; tone: Uint8Array }[] =>
  ([[COLOURED, 'city.coloured'], [YELLOW_GREEN, 'city.yellow'], [WHITE_GREEN, 'city.white']] as const)
    .map(([list, key]) => ({ pool: colourPool(list, key), tone: Uint8Array.from(list.map((e) => e[2])) }));
