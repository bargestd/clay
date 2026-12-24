// A building's openings: its front door, its windows and their burglar bars, sills and hoods (Kobina, 12 Dec 2026:
// "balconies, doors, windows, porches, garage etc. each of these should be customisable"). Kinds, sizes and shares from
// docs/research/houses/parts-research.md §3 and §4 (shares there are estimates: [I]).
//
// Planned once a building in the generation worker (planOpenings), from its type, district, roof and seed, with the
// editor's settings over them (BuildingEdit.door / windows), and written as one record of OPEN_W texels (RGBA8) a
// building (writeRecord). The facade shader (src/render/materials.ts FACADE_GLSL, src/render/openingsGlsl.ts) finds a
// wall's record by the tag the roof kernel puts on every vertex (wasm/accra-gen roof.rs Mesh::open: the building's
// index in the chunk, the chunk, the wall's edge) and the chunk's rows (src/render/openings.ts).
//
// The bay layout (facadeBays) is the shader's own, in TypeScript: what sits on a door, a window pier or a bay (door
// canopies, wall units, balconies, porches) is placed from it. Keep the two in step.
import { hash32, rand01 } from '../core/hash';
import type { BuildingEdit } from '../data/worldEdits';
import { CTX, TYP } from './typology';

/** texels (RGBA8) a building's record:
 *   0 door [kind, flags, edge (255 none), bay]          1 door colour [r, g, b, age]   (sRGB bytes)
 *   2 windows [kind, glass tint, sill | hood << 4, bars pattern]   3 frame colour [r, g, b, age]
 *   4 bars [floors (0 none, 1 ground, 2 all), 0, 0, 0]  5 bars colour [r, g, b, rust]
 *   6 garage [kind, edge, bay, width in 0.1 m] (porches and garages: next steps)   7 garage colour [r, g, b, age]
 *   8..11 balcony doors (the balconies session, addBalconyDoor) [edge, first bay, last bay, floors bitmask (bit f: floor f)]
 *   4's other two bytes and 12..14, where the building is concrete (src/gen/buildingConcrete.ts; writeConcrete): [what of
 *     it (BC) | its walls' top's high bits << 2, the top's low byte (5 cm steps, the city's datum)], the look's twelve
 *     bytes (src/surface/look.ts packConcrete); zero everywhere else
 *   15 what its shops sell (src/render/shopStock.ts): [the kind + 1 (SHOP_KINDS; 0: each bay's own by its hash), how full
 *     (0..255), the building's number, the rooms' depth in 0.1 m] */
export const OPEN_W = 16;
/** buildings a row of the records' texture (src/render/openings.ts) */
export const OPEN_PER_ROW = 128;
/** the most a chunk's records hold (the kernel's tag carries 12 bits of index) */
export const OPEN_MAX = 4096;
export const BALCONY_SLOTS = 4;

/** front door kinds (§3) */
export const DOOR = { none: 0, timberDouble: 1, timberSingle: 2, steelSingle: 3, steelOneHalf: 4, steelDouble: 5, glass: 6, flush: 7 } as const;
export const DOOR_KEYS = Object.keys(DOOR) as (keyof typeof DOOR)[];
/** door flags: a burglar-proof grille gate hung outside it, a fanlight over it, brass (not chrome) handles */
export const DF = { grille: 1, fanlight: 2, brass: 4 } as const;
/** window kinds (§4): aluminium sliders, louvre ("naco") blades, casements, fixed picture glass, timber shutters */
export const WIN = { slider: 1, louvre: 2, casement: 3, picture: 4, shutters: 5 } as const;
export const WIN_KEYS = Object.keys(WIN) as (keyof typeof WIN)[];
/** glass (§4 colours) */
export const TINT = { clear: 0, bronze: 1, grey: 2, blue: 3, green: 4, silver: 5, obscure: 6 } as const;
export const TINT_KEYS = Object.keys(TINT) as (keyof typeof TINT)[];
/** burglar bar patterns (§4) */
export const BARS = { none: 0, verticals: 1, grid: 2, diamond: 3, scroll: 4, sunburst: 5, unionJack: 6, band: 7 } as const;
export const BARS_KEYS = Object.keys(BARS) as (keyof typeof BARS)[];
export const SILL = { none: 0, render: 1, tile: 2 } as const;
export const SILL_KEYS = Object.keys(SILL) as (keyof typeof SILL)[];
/** over the window: nothing, a concrete sunshade hood (era B), a raised render surround (era C), a keystone arch head */
export const HOOD = { none: 0, sunshade: 1, surround: 2, keystone: 3 } as const;
export const HOOD_KEYS = Object.keys(HOOD) as (keyof typeof HOOD)[];

/** the finishes a door, frame or bars come in (sRGB hex): what Accra's doors and frames are sold in (§3, §4) */
export const DOOR_FINISHES: Record<string, string> = {
  walnut: '#4a2c1c', cherry: '#6b2e22', teak: '#8a5531', darkBrown: '#2e1d16', mahogany: '#5a2a1e', black: '#1b1b1d', anthracite: '#33363a',
  bronze: '#5b4a3a', white: '#e6e4de', cream: '#d9cfb4', green: '#2f4a34', maroon: '#4e1c20', blue: '#253b5a', grey: '#7a7c7e',
};
export const FRAME_FINISHES: Record<string, string> = {
  silver: '#a9adb1', bronze: '#5a4334', white: '#e4e3de', black: '#1d1e20', charcoal: '#3b3e42', timber: '#5a3a24', green: '#3a5a40', cream: '#d8cfb6',
};
export const BAR_FINISHES: Record<string, string> = { black: '#1a1a1c', white: '#e2e0da', cream: '#d6cbb0', brown: '#4a3326', grey: '#6d6f71', green: '#2f4632' };

/** what a building's openings are (the record's fields; colours sRGB '#rrggbb') */
export interface OpeningsPlan {
  era: number;
  door: { kind: number; flags: number; colour: string; age: number; edge: number; bay: number };
  win: { kind: number; tint: number; sill: number; hood: number; frame: string; age: number };
  bars: { pattern: number; floors: number; colour: string; rust: number };
  garage: { kind: number; edge: number; bay: number; width: number; colour: string; age: number };
  balcony: [number, number, number, number][];
}

// ------------------------------------------------------------------ the bays (the shader's facade(), in step)
const INST: readonly number[] = [TYP.school, TYP.hospital, TYP.hotel, TYP.midrise, TYP.retail, TYP.civic, TYP.stadium, TYP.transport];
const ARCH: readonly number[] = [TYP.church, TYP.mosque];
const SHOP: readonly number[] = [TYP.mixed, TYP.market];
const fract = (x: number) => x - Math.floor(x);

/** The bays the facade shader lays along one wall segment (`facade()` in FACADE_GLSL, src/render/materials.ts). `edge`
 *  the outer ring's edge index, `seed` the building's seed byte; `length` (m) as the kernel measures it. */
export interface Bays { margin: number; nb: number; bw: number; hs: number; sd: number; hash: number; inst: boolean; fh: number; ww: number; wh: number; sill: number; doorBay: number }
export function facadeBays(typ: number, glass: boolean, length: number, seed: number, edge: number): Bays {
  const hash = (seed * 31 + edge * 97) & 255;                       // roof.rs wall_segments
  const hs = hash / 255, sd = seed / 255;
  const L = Math.min(Math.round(length * 4), 255) * 0.25;           // the attribute stores quarter metres
  const tower = typ === TYP.tower || glass;
  const inst = INST.includes(typ), arch = ARCH.includes(typ), shop = SHOP.includes(typ);
  const margin = tower ? 0 : 0.55 + 0.45 * hs;
  const usable = Math.max(L - 2 * margin, 0);
  const bw0 = tower ? 1.5 : inst ? 2.7 + 0.9 * sd : arch ? 3.4 + 1.2 * sd : 2.6 + 1.3 * sd;
  const nb = Math.max(1, Math.floor(usable / bw0 + 0.5));
  const bw = usable / nb;
  const ww = tower ? bw : inst ? bw - (0.5 + 0.4 * sd) : arch ? 1.05 : Math.min(Math.max(bw * (0.34 + 0.14 * sd), 0.8), 1.55);
  const wh = tower ? 2.35 : inst ? 1.3 : arch ? 2.5 : 1.1 + 0.35 * sd;
  const sill = tower ? 0.8 : inst ? 0.95 : arch ? 1.1 : 0.9 + 0.15 * sd;
  return { margin, nb, bw, hs, sd, hash, inst, ww, wh, sill, fh: tower ? 3.6 : inst ? 3.5 : shop ? 3.4 : arch ? 6.5 : 3.0,
    doorBay: Math.floor(fract(sd * 7.31 + hs) * nb) };
}

/** a door's width (m) by kind (§3 sizes) and its height to the head (a fanlight adds 0.45 m over it) */
export const DOOR_W = [0, 1.4, 0.95, 0.91, 1.25, 1.6, 1.8, 0.86];
export const DOOR_H = [0, 2.3, 2.1, 2.13, 2.13, 2.2, 2.25, 2.05];

// ------------------------------------------------------------------ eras and their shares
/** A colonial bungalow, B post-independence modern, C the storey house, D contemporary (§0) */
export const ERA = { A: 0, B: 1, C: 2, D: 3 } as const;

/** a share table's pick: `rows` [value, weight] */
function pick<T>(rows: readonly (readonly [T, number])[], u: number): T {
  let t = 0;
  for (const r of rows) t += r[1];
  let acc = 0;
  for (const r of rows) { acc += r[1] / t; if (u < acc) return r[0]; }
  return rows[rows.length - 1][0];
}

/** a building's era from its district and type (§0's weighting by area, read onto the districts the pipeline knows;
 *  estimates): a flat or secret roof leans to D, a pitched long-span one to C */
export function eraOf(typ: number, ctx: number, flatRoof: boolean, floors: number, seed: number): number {
  const u = rand01(seed, 401);
  if (typ === TYP.villa) return pick([[ERA.A, 5], [ERA.B, 10], [ERA.C, 40], [ERA.D, flatRoof ? 70 : 35]], u);
  if (typ === TYP.compound) return pick([[ERA.A, 8], [ERA.B, 65], [ERA.C, 27]], u);
  if (typ === TYP.block || typ === TYP.midrise) return pick([[ERA.B, 45], [ERA.C, 30], [ERA.D, flatRoof ? 40 : 20]], u);
  const w = ctx === CTX.informal ? [5, 60, 35, 0] : ctx === CTX.estate ? [0, 65, 30, 5] : ctx === CTX.commercial ? [3, 40, 35, 22]
    : [4, 28, 50, 18];
  if (flatRoof) w[3] *= 2;
  if (floors >= 2) w[2] *= 1.4;
  return pick([[ERA.A, w[0]], [ERA.B, w[1]], [ERA.C, w[2]], [ERA.D, w[3]]], u);
}

// (§3's table of the main door by era: hardwood double 50/40/10, steel 20/45/50, glass 0/0/30; grille gate 60/30/5)
const DOOR_BY_ERA: readonly (readonly (readonly [number, number])[])[] = [
  [[DOOR.timberDouble, 45], [DOOR.timberSingle, 20], [DOOR.flush, 15], [DOOR.steelSingle, 20]],
  [[DOOR.timberDouble, 35], [DOOR.timberSingle, 15], [DOOR.flush, 30], [DOOR.steelSingle, 15], [DOOR.steelOneHalf, 5]],
  [[DOOR.timberDouble, 40], [DOOR.steelSingle, 25], [DOOR.steelOneHalf, 12], [DOOR.steelDouble, 8], [DOOR.timberSingle, 15]],
  [[DOOR.timberDouble, 10], [DOOR.steelSingle, 30], [DOOR.steelOneHalf, 12], [DOOR.steelDouble, 8], [DOOR.glass, 30], [DOOR.timberSingle, 10]],
];
const GRILLE_BY_ERA = [0.6, 0.6, 0.3, 0.05];
// (§4: louvres A 50%, B 70%, C 25% (sides and backs: fronts less), D 5%; sliders the C and D window; casements 15% of A, 10% of D)
const WIN_BY_ERA: readonly (readonly (readonly [number, number])[])[] = [
  [[WIN.louvre, 40], [WIN.shutters, 30], [WIN.casement, 20], [WIN.slider, 10]],
  [[WIN.louvre, 70], [WIN.casement, 10], [WIN.slider, 20]],
  [[WIN.slider, 72], [WIN.louvre, 18], [WIN.casement, 6], [WIN.picture, 4]],
  [[WIN.slider, 45], [WIN.picture, 35], [WIN.casement, 15], [WIN.louvre, 5]],
];
// (§4 glass on C fronts: bronze 45, grey 20, reflective 15, clear 20; D clear or light grey; louvres clear or bronze)
const TINT_BY_ERA: readonly (readonly (readonly [number, number])[])[] = [
  [[TINT.clear, 80], [TINT.obscure, 10], [TINT.bronze, 10]],
  [[TINT.clear, 60], [TINT.bronze, 25], [TINT.obscure, 10], [TINT.green, 5]],
  [[TINT.bronze, 45], [TINT.grey, 20], [TINT.blue, 7], [TINT.green, 4], [TINT.silver, 4], [TINT.clear, 20]],
  [[TINT.clear, 50], [TINT.grey, 35], [TINT.blue, 8], [TINT.silver, 7]],
];
const FRAME_BY_ERA: readonly (readonly (readonly [string, number])[])[] = [
  [['timber', 50], ['white', 25], ['green', 15], ['cream', 10]],
  [['silver', 45], ['white', 20], ['timber', 15], ['green', 10], ['bronze', 10]],
  [['bronze', 50], ['silver', 25], ['white', 15], ['black', 10]],
  [['charcoal', 40], ['black', 30], ['silver', 15], ['white', 15]],
];
const DOOR_COL_TIMBER: readonly (readonly [string, number])[] = [['teak', 30], ['mahogany', 25], ['walnut', 20], ['darkBrown', 15], ['cherry', 10]];
const DOOR_COL_STEEL: readonly (readonly [string, number])[] = [['walnut', 25], ['cherry', 15], ['darkBrown', 15], ['black', 15], ['anthracite', 10], ['bronze', 10], ['grey', 5], ['white', 5]];
const DOOR_COL_FLUSH: readonly (readonly [string, number])[] = [['green', 20], ['maroon', 20], ['blue', 15], ['cream', 15], ['darkBrown', 15], ['white', 15]];
// (§4: bars on the ground floor of about 85% of A, B and C houses, upper floors of 50% of C, about 30% of D)
const BARS_GROUND = [0.85, 0.85, 0.85, 0.3], BARS_ALL = [0.25, 0.35, 0.5, 0.1];
const BARS_PATTERN: readonly (readonly [number, number])[] = [[BARS.verticals, 30], [BARS.grid, 15], [BARS.diamond, 15], [BARS.scroll, 12], [BARS.sunburst, 8], [BARS.unionJack, 8], [BARS.band, 12]];
const BARS_COL: readonly (readonly [string, number])[] = [['black', 55], ['white', 20], ['cream', 8], ['brown', 10], ['grey', 4], ['green', 3]];

/** types with a house's front door and windows: the rest keep the shader's own (shops, offices, towers, worship) */
const HOUSE: readonly number[] = [TYP.unknown, TYP.compound, TYP.bungalow, TYP.villa, TYP.block, TYP.unfinished, TYP.midrise, TYP.hotel];

/** the edge the door goes in: the front, else the longest edge that is not a party wall; `wall` (editor) picks the
 *  front, back, left or right of the building by its edges' facing (so a reshaped outline keeps the choice) */
function doorEdge(ring: Float64Array, n: number, front: number, party: number, wall: string | undefined): number {
  let best = -1, bestL = 0;
  const fx = front < n ? ring[2 * ((front + 1) % n)] - ring[2 * front] : 0, fy = front < n ? ring[2 * ((front + 1) % n) + 1] - ring[2 * front + 1] : 0;
  const fl = Math.hypot(fx, fy) || 1;
  // (the wanted facing, as the front's direction along the ring turned: back -1, left and right the cross products)
  const want = wall === 'back' ? 0 : wall === 'left' ? 1 : wall === 'right' ? 2 : -1;
  let bestS = -Infinity;
  for (let e = 0; e < n; e++) {
    if (e < 16 && (party >> e) & 1) continue;
    const dx = ring[2 * ((e + 1) % n)] - ring[2 * e], dy = ring[2 * ((e + 1) % n) + 1] - ring[2 * e + 1], L = Math.hypot(dx, dy);
    if (L < 1.8) continue;
    if (want < 0 || front >= n) { if ((want < 0 && e === front)) return e; if (L > bestL) { bestL = L; best = e; } continue; }
    const c = (fx * dx + fy * dy) / (fl * L), s = (fx * dy - fy * dx) / (fl * L);
    // (counter-clockwise ring: an edge running against the front's direction is the back; turning left of it, the left side)
    const score = (want === 0 ? -c : want === 1 ? s : -s) * 4 + Math.min(L, 8) / 8;
    if (score > bestS) { bestS = score; best = e; }
  }
  return best;
}

/** sRGB hex to bytes */
function hexBytes(hex: string, o: Uint8Array, at: number): void {
  const v = parseInt(hex.replace('#', ''), 16) || 0;
  o[at] = (v >> 16) & 255; o[at + 1] = (v >> 8) & 255; o[at + 2] = v & 255;
}

/**
 * A building's openings as generated, with the editor's settings over them. `ring` its outer ring (world x, y pairs,
 * counter-clockwise: the kernel's own edges), `front` its street edge (255 none), `party` its party walls (bit e),
 * `floors`, `flatRoof` (flat or secret), `glass` (curtain walls). Seeded: the same every time.
 */
export function planOpenings(o: OpeningsPlan, typ: number, ctx: number, seed: number, ring: Float64Array, n: number, front: number, party: number,
  floors: number, flatRoof: boolean, glass: boolean, ed?: BuildingEdit | null): OpeningsPlan {
  const era = ed?.era !== undefined ? ed.era : eraOf(typ, ctx, flatRoof, floors, seed);
  o.era = era;
  const house = HOUSE.includes(typ) && !glass;
  // ---- the door
  const dEd = ed?.door;
  let kind: number = house ? pick(DOOR_BY_ERA[era], rand01(seed, 402)) : DOOR.none;
  if (dEd?.kind) kind = DOOR[dEd.kind as keyof typeof DOOR] ?? kind;
  const timber = kind === DOOR.timberDouble || kind === DOOR.timberSingle;
  const steel = kind === DOOR.steelSingle || kind === DOOR.steelOneHalf || kind === DOOR.steelDouble;
  let flags = (rand01(seed, 403) < GRILLE_BY_ERA[era] && kind !== DOOR.glass ? DF.grille : 0)
    | (timber && rand01(seed, 404) < (era === ERA.A ? 0.6 : 0.3) ? DF.fanlight : 0) | (steel && rand01(seed, 405) < 0.35 ? DF.brass : 0);
  if (dEd?.grille !== undefined) flags = dEd.grille ? flags | DF.grille : flags & ~DF.grille;
  if (dEd?.fanlight !== undefined) flags = dEd.fanlight ? flags | DF.fanlight : flags & ~DF.fanlight;
  const fin = timber ? DOOR_COL_TIMBER : steel ? DOOR_COL_STEEL : kind === DOOR.glass ? [['black', 40], ['silver', 35], ['bronze', 25]] as const : DOOR_COL_FLUSH;
  const fname = pick(fin, rand01(seed, 406));
  o.door.kind = kind; o.door.flags = flags;
  o.door.colour = dEd?.colour ?? DOOR_FINISHES[fname] ?? FRAME_FINISHES[fname] ?? '#4a2c1c';
  o.door.age = dEd?.age ?? Math.min(1, (era === ERA.A ? 0.65 : era === ERA.B ? 0.5 : era === ERA.C ? 0.3 : 0.12) + 0.3 * rand01(seed, 407));
  o.door.edge = kind ? doorEdge(ring, n, front, party, dEd?.wall) : -1;
  o.door.bay = 255;
  if (o.door.edge >= 0) {
    const e = o.door.edge, dx = ring[2 * ((e + 1) % n)] - ring[2 * e], dy = ring[2 * ((e + 1) % n) + 1] - ring[2 * e + 1];
    const B = facadeBays(typ, glass, Math.hypot(dx, dy), seed & 255, e);
    // (as the shader always put it, unless set: the editor's 0..1 along the wall's bays)
    o.door.bay = dEd?.at !== undefined ? Math.min(B.nb - 1, Math.max(0, Math.round(dEd.at * (B.nb - 1)))) : B.doorBay;
    // a door wider than its bay takes the single leaf of its kind
    if (DOOR_W[kind] > B.bw - 0.25 && !dEd?.kind) o.door.kind = timber ? DOOR.timberSingle : steel ? DOOR.steelSingle : kind === DOOR.glass ? DOOR.steelSingle : kind;
  } else o.door.kind = DOOR.none;
  // ---- the windows
  const wEd = ed?.windows;
  o.win.kind = wEd?.kind ? WIN[wEd.kind as keyof typeof WIN] ?? 0 : house ? pick(WIN_BY_ERA[era], rand01(seed, 410)) : 0;
  o.win.tint = wEd?.glass ? TINT[wEd.glass as keyof typeof TINT] ?? 0 : pick(TINT_BY_ERA[era], rand01(seed, 411));
  if (o.win.kind === WIN.louvre && !wEd?.glass && o.win.tint > TINT.bronze && o.win.tint !== TINT.obscure) o.win.tint = TINT.clear;
  o.win.sill = wEd?.sill ? SILL[wEd.sill as keyof typeof SILL] ?? 0 : house ? (era === ERA.D ? (rand01(seed, 412) < 0.6 ? SILL.tile : SILL.none) : rand01(seed, 412) < 0.85 ? SILL.render : SILL.tile) : 0;
  o.win.hood = wEd?.hood ? HOOD[wEd.hood as keyof typeof HOOD] ?? 0 : !house ? 0
    : era === ERA.B ? (rand01(seed, 413) < 0.45 ? HOOD.sunshade : 0) : era === ERA.C ? (rand01(seed, 413) < 0.4 ? HOOD.surround : rand01(seed, 414) < 0.15 ? HOOD.keystone : 0)
    : era === ERA.A ? (rand01(seed, 413) < 0.3 ? HOOD.surround : 0) : 0;
  o.win.frame = wEd?.frame ?? FRAME_FINISHES[pick(FRAME_BY_ERA[era], rand01(seed, 415))];
  o.win.age = o.door.age;
  // ---- the bars
  const bEd = ed?.bars;
  const groundBars = house && rand01(seed, 420) < BARS_GROUND[era], allBars = groundBars && rand01(seed, 421) < BARS_ALL[era] / BARS_GROUND[era];
  o.bars.pattern = bEd?.pattern ? BARS[bEd.pattern as keyof typeof BARS] ?? 0 : groundBars ? pick(BARS_PATTERN, rand01(seed, 422)) : BARS.none;
  o.bars.floors = bEd?.floors !== undefined ? bEd.floors : o.bars.pattern ? (allBars ? 2 : 1) : 0;
  if (!o.bars.pattern) o.bars.floors = 0;
  o.bars.colour = bEd?.colour ?? BAR_FINISHES[pick(BARS_COL, rand01(seed, 423))];
  o.bars.rust = Math.min(1, o.door.age * (0.6 + 0.6 * rand01(seed, 424)));
  // ---- garage and balconies: none yet (their steps)
  o.garage.kind = 0; o.garage.edge = -1;
  o.balcony.length = 0;
  return o;
}

export function newOpenings(): OpeningsPlan {
  return { era: 0, door: { kind: 0, flags: 0, colour: '#000000', age: 0, edge: -1, bay: 255 }, win: { kind: 0, tint: 0, sill: 0, hood: 0, frame: '#000000', age: 0 },
    bars: { pattern: 0, floors: 0, colour: '#000000', rust: 0 }, garage: { kind: 0, edge: -1, bay: 0, width: 0, colour: '#000000', age: 0 }, balcony: [] };
}

/** a door behind a balcony (the balconies session): bays `bay0..bay1` of outer edge `edge` on the floors in `floors`
 *  (bit f: floor f) get a glazed sliding door in place of the window. At most BALCONY_SLOTS spans a building. */
export function addBalconyDoor(o: OpeningsPlan, edge: number, bay0: number, bay1: number, floors: number): boolean {
  if (o.balcony.length >= BALCONY_SLOTS) return false;
  o.balcony.push([edge & 255, Math.max(0, bay0) & 255, Math.max(0, bay1) & 255, floors & 255]);
  return true;
}

/** a building's concrete into its record: what of it (BC), its walls' top (m, the city's datum) and its look's bytes */
export function writeConcrete(out: Uint8Array, k: number, flags: number, top: number, look: Uint8Array): void {
  const a = k * OPEN_W * 4, t = Math.min(16383, Math.max(0, Math.round(top * 20)));
  out[a + 18] = flags | ((t >> 8) << 2); out[a + 19] = t & 255;
  out.set(look, a + 48);
}

/** a building's number for its shops (0..255) */
export const shopNumber = (seed: number): number => (hash32(seed ^ 0x5409) >> 8) & 255;
/** what the shop in bay `bay` of a building of number `num` sells, its building choosing none (an index of SHOP_KINDS):
 *  the facade's shader does the same sum with small exact floats (src/render/materials.ts, SHOP_ROOM) */
export function shopSells(num: number, bay: number): number {
  const h = (num * 97 + bay * 61) & 255;
  return h < 102 ? 0 : h < 138 ? 1 : h < 169 ? 2 : h < 215 ? 3 : h < 241 ? 4 : 5;
}
/** what a building's shops sell into its record: `kind` an index of SHOP_KINDS (-1: each bay its own), `stock` 0..1 (-1: by
 *  the building's number) */
export function writeShop(out: Uint8Array, k: number, kind: number, stock: number, seed: number): void {
  const a = k * OPEN_W * 4 + 60, h = hash32(seed ^ 0x5409);
  out[a] = kind < 0 ? 0 : kind + 1;
  out[a + 1] = Math.round((stock < 0 ? 0.62 + 0.38 * ((h & 255) / 255) : Math.min(1, stock)) * 255);
  out[a + 2] = shopNumber(seed);
  out[a + 3] = 24 + (((h >> 16) & 255) % 22);
}

/** the plan as its record, at building `k` of `out` (OPEN_W texels a building) */
export function writeRecord(o: OpeningsPlan, out: Uint8Array, k: number): void {
  const a = k * OPEN_W * 4;
  out[a] = o.door.kind; out[a + 1] = o.door.flags; out[a + 2] = o.door.edge < 0 ? 255 : o.door.edge; out[a + 3] = o.door.bay;
  hexBytes(o.door.colour, out, a + 4); out[a + 7] = Math.round(o.door.age * 255);
  out[a + 8] = o.win.kind; out[a + 9] = o.win.tint; out[a + 10] = o.win.sill | (o.win.hood << 4); out[a + 11] = o.bars.pattern;
  hexBytes(o.win.frame, out, a + 12); out[a + 15] = Math.round(o.win.age * 255);
  out[a + 16] = o.bars.floors; out[a + 17] = o.balcony.length;
  hexBytes(o.bars.colour, out, a + 20); out[a + 23] = Math.round(o.bars.rust * 255);
  out[a + 24] = o.garage.kind; out[a + 25] = o.garage.edge < 0 ? 255 : o.garage.edge; out[a + 26] = o.garage.bay; out[a + 27] = Math.round(o.garage.width * 10);
  hexBytes(o.garage.colour, out, a + 28); out[a + 31] = Math.round(o.garage.age * 255);
  for (let s = 0; s < BALCONY_SLOTS; s++) {
    const b = o.balcony[s], at = a + 32 + s * 4;
    if (b) { out[at] = b[0]; out[at + 1] = b[1]; out[at + 2] = b[2]; out[at + 3] = b[3]; } else out[at] = out[at + 1] = out[at + 2] = out[at + 3] = 0;
    if (!b) out[at] = 255;
  }
}
