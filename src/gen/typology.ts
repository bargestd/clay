// M5 typology on the runtime side: the type and district codes written by pipeline/accra_pipeline/typology.py, and what
// each type looks like (roof style odds, pitch, wall finish, parapets). Content only: tuning a look never needs a
// data rebuild or the wasm kernel. All draws come from the building's seed, so a building looks the same every time.
import { rand01 } from '../core/hash';
import {
  CONCRETE_ROOF, KIOSK_WALL, RES_BRIGHT, RES_DULL, SHEET_ESTATE, SHEET_INFORMAL, SHEET_PLANNED, TILE_ROOF, TOWER_WALL, COM_WALL, IND_WALL,
  INST_WALL, WORSHIP_WALL, type RGB,
} from './palettes';

export const TYP = {
  unknown: 0, compound: 1, bungalow: 2, villa: 3, block: 4, mixed: 5, unfinished: 6, kiosk: 7, hut: 8, shed: 9, warehouse: 10,
  church: 11, mosque: 12, school: 13, hospital: 14, hotel: 15, tower: 16, midrise: 17, retail: 18, civic: 19, market: 20, fuel: 21,
  carport: 22, construction: 23, stadium: 24, transport: 25,
} as const;
export const CTX = { informal: 0, commercial: 1, planned: 2, estate: 3, industrial: 4, sparse: 5 } as const;
/** flag bits of the `fl` column */
export const FL = { shop: 1, court: 2, corner: 4, landmark: 8 } as const;

/** Surface classes written to the style attribute (src/render/materials.ts reads them). */
/** Surface classes (wasm/accra-gen roof.rs CLS_*; trim: a roof's parts, roofparts.rs, Quality.roofParts) */
export const CLS = { wall: 0, block: 1, glass: 2, metal: 3, gable: 4, parapet: 5, sheet: 6, tile: 7, concrete: 8, underside: 9, fence: 10, trim: 11 } as const;
/** Roof styles understood by the kernel (wasm/accra-gen/src/roof.rs). */
/** roof styles (wasm roof.rs STYLE_*): a secret roof is a low hip (or gable) of sheet hidden behind its parapet on a
 *  concrete deck */
export const ST = { flat: 0, hip: 1, gable: 2, skillion: 3, secret: 4, secretGable: 5 } as const;

type WallGroup = 'res' | 'com' | 'ind' | 'kiosk' | 'worship' | 'tower' | 'inst';

interface Spec {
  /** roof style odds: flat, hip, gable, skillion */
  roof: [number, number, number, number];
  /** rise / run of sheet roofs */
  pitch: [number, number];
  /** probability of a clay-tile roof, by district profile (informal, commercial, planned, estate, industrial, sparse) */
  tile: [number, number, number, number, number, number];
  parapet: number;
  wall: WallGroup;
  /** wall finish odds: glass curtain, metal sheeting, bare block (the rest is plaster) */
  glass: number; metal: number; block: number;
  storey: number;
}

const NO_TILE: Spec['tile'] = [0, 0, 0, 0, 0, 0];
const R = (...a: number[]) => a as [number, number, number, number];

const SPEC: Record<number, Spec> = {
  [TYP.unknown]: { roof: R(0.2, 0.4, 0.3, 0.1), pitch: [0.16, 0.27], tile: [0, 0.05, 0.12, 0.3, 0, 0.1], parapet: 0.55, wall: 'res', glass: 0, metal: 0, block: 0.2, storey: 3 },
  [TYP.compound]: { roof: R(0.08, 0.40, 0.38, 0.14), pitch: [0.14, 0.26], tile: [0, 0.03, 0.08, 0.2, 0, 0.05], parapet: 0.45, wall: 'res', glass: 0, metal: 0, block: 0.38, storey: 3 },
  [TYP.bungalow]: { roof: R(0.12, 0.50, 0.32, 0.06), pitch: [0.17, 0.28], tile: [0, 0.1, 0.2, 0.5, 0, 0.2], parapet: 0.5, wall: 'res', glass: 0, metal: 0, block: 0.12, storey: 3 },
  [TYP.villa]: { roof: R(0.16, 0.66, 0.14, 0.04), pitch: [0.2, 0.3], tile: [0, 0.2, 0.4, 0.62, 0, 0.35], parapet: 0.6, wall: 'res', glass: 0, metal: 0, block: 0.03, storey: 3.2 },
  [TYP.block]: { roof: R(0.84, 0.08, 0.08, 0), pitch: [0.14, 0.24], tile: NO_TILE, parapet: 0.8, wall: 'res', glass: 0, metal: 0, block: 0.15, storey: 3 },
  [TYP.mixed]: { roof: R(0.9, 0.04, 0.06, 0), pitch: [0.14, 0.24], tile: NO_TILE, parapet: 0.8, wall: 'com', glass: 0.02, metal: 0, block: 0.08, storey: 3.4 },
  [TYP.unfinished]: { roof: R(1, 0, 0, 0), pitch: [0.14, 0.2], tile: NO_TILE, parapet: 0.35, wall: 'res', glass: 0, metal: 0, block: 0.45, storey: 3 },
  [TYP.kiosk]: { roof: R(0.12, 0, 0.3, 0.58), pitch: [0.08, 0.16], tile: NO_TILE, parapet: 0, wall: 'kiosk', glass: 0, metal: 1, block: 0, storey: 2.6 },
  [TYP.hut]: { roof: R(0, 0, 0.4, 0.6), pitch: [0.12, 0.2], tile: NO_TILE, parapet: 0, wall: 'res', glass: 0, metal: 0.45, block: 0.4, storey: 2.6 },
  [TYP.shed]: { roof: R(0.1, 0.08, 0.37, 0.45), pitch: [0.1, 0.2], tile: NO_TILE, parapet: 0, wall: 'res', glass: 0, metal: 0.2, block: 0.4, storey: 2.8 },
  [TYP.warehouse]: { roof: R(0.08, 0, 0.87, 0.05), pitch: [0.07, 0.14], tile: NO_TILE, parapet: 0.5, wall: 'ind', glass: 0, metal: 0.6, block: 0.1, storey: 6 },
  [TYP.church]: { roof: R(0, 0, 1, 0), pitch: [0.38, 0.55], tile: [0, 0.1, 0.25, 0.4, 0, 0.2], parapet: 0, wall: 'worship', glass: 0, metal: 0, block: 0, storey: 7 },
  [TYP.mosque]: { roof: R(1, 0, 0, 0), pitch: [0.2, 0.3], tile: NO_TILE, parapet: 0.9, wall: 'worship', glass: 0, metal: 0, block: 0, storey: 5 },
  [TYP.school]: { roof: R(0.1, 0.45, 0.45, 0), pitch: [0.17, 0.3], tile: [0, 0.1, 0.25, 0.5, 0, 0.2], parapet: 0.5, wall: 'inst', glass: 0, metal: 0, block: 0.05, storey: 3.4 },
  [TYP.hospital]: { roof: R(0.75, 0.25, 0, 0), pitch: [0.17, 0.26], tile: NO_TILE, parapet: 0.8, wall: 'inst', glass: 0.05, metal: 0, block: 0, storey: 3.6 },
  [TYP.hotel]: { roof: R(0.95, 0.05, 0, 0), pitch: [0.2, 0.3], tile: NO_TILE, parapet: 0.9, wall: 'com', glass: 0.25, metal: 0, block: 0, storey: 3.3 },
  [TYP.tower]: { roof: R(1, 0, 0, 0), pitch: [0.2, 0.3], tile: NO_TILE, parapet: 1.0, wall: 'tower', glass: 0.85, metal: 0, block: 0, storey: 3.6 },
  [TYP.midrise]: { roof: R(0.95, 0.05, 0, 0), pitch: [0.2, 0.3], tile: NO_TILE, parapet: 0.9, wall: 'com', glass: 0.4, metal: 0, block: 0, storey: 3.6 },
  [TYP.retail]: { roof: R(0.6, 0, 0.4, 0), pitch: [0.07, 0.12], tile: NO_TILE, parapet: 0.8, wall: 'com', glass: 0.1, metal: 0.25, block: 0, storey: 5 },
  [TYP.civic]: { roof: R(0.45, 0.4, 0.15, 0), pitch: [0.2, 0.32], tile: [0, 0.2, 0.3, 0.5, 0, 0.3], parapet: 0.7, wall: 'inst', glass: 0.05, metal: 0, block: 0, storey: 3.6 },
  [TYP.market]: { roof: R(0.2, 0, 0.8, 0), pitch: [0.08, 0.16], tile: NO_TILE, parapet: 0.5, wall: 'ind', glass: 0, metal: 0.5, block: 0.2, storey: 5 },
  [TYP.fuel]: { roof: R(1, 0, 0, 0), pitch: [0.1, 0.15], tile: NO_TILE, parapet: 0, wall: 'com', glass: 0, metal: 0, block: 0, storey: 5 },
  [TYP.carport]: { roof: R(1, 0, 0, 0), pitch: [0.1, 0.15], tile: NO_TILE, parapet: 0, wall: 'ind', glass: 0, metal: 0.8, block: 0, storey: 3 },
  [TYP.construction]: { roof: R(1, 0, 0, 0), pitch: [0.14, 0.2], tile: NO_TILE, parapet: 0.2, wall: 'res', glass: 0, metal: 0, block: 0.9, storey: 3.2 },
  [TYP.stadium]: { roof: R(1, 0, 0, 0), pitch: [0.1, 0.15], tile: NO_TILE, parapet: 0.8, wall: 'ind', glass: 0, metal: 0, block: 0, storey: 8 },
  [TYP.transport]: { roof: R(0.7, 0, 0.3, 0), pitch: [0.1, 0.2], tile: NO_TILE, parapet: 0.8, wall: 'com', glass: 0.2, metal: 0.2, block: 0, storey: 6 },
};

export function specOf(typ: number): Spec {
  return SPEC[typ] ?? SPEC[TYP.unknown];
}

const WALL_PAL: Record<WallGroup, RGB[]> = {
  res: RES_DULL, com: COM_WALL, ind: IND_WALL, kiosk: KIOSK_WALL, worship: WORSHIP_WALL, tower: TOWER_WALL, inst: INST_WALL,
};

/** Wall colour: the neighbour-aware index picks within the type's palette (estates use the brighter residential one). */
export function wallColour(spec: Spec, ctx: number, idx: number): RGB {
  const pal = spec.wall === 'res' && (ctx === CTX.estate || ctx === CTX.sparse) ? RES_BRIGHT : WALL_PAL[spec.wall];
  return pal[idx % pal.length];
}

export function roofColour(cls: number, ctx: number, idx: number): RGB {
  if (cls === CLS.tile) return TILE_ROOF[idx % TILE_ROOF.length];
  if (cls === CLS.concrete) return CONCRETE_ROOF[idx % CONCRETE_ROOF.length];
  const pal = ctx === CTX.informal ? SHEET_INFORMAL : ctx === CTX.estate || ctx === CTX.sparse ? SHEET_ESTATE : SHEET_PLANNED;
  return pal[idx % pal.length];
}

/** `tankDeck`: a secret roof's open deck for the water tanks, the side (m) of the corner cut out of it (0 none) */
export interface RoofPlan { style: number; pitch: number; overhang: number; maxRise: number; roofCls: number; parapet: number; tankDeck: number }

function pick(odds: number[], u: number): number {
  let acc = 0;
  for (let i = 0; i < odds.length; i++) { acc += odds[i]; if (u < acc) return i; }
  return odds.length - 1;
}

/** OSM roof:shape codes (pipeline common.py ROOF_SHAPE) and roof:material codes (ROOF_MATERIAL). */
const RS = { flat: 1, gabled: 2, hipped: 3, pyramidal: 4, skillion: 5, halfHipped: 7, gambrel: 8, mansard: 9, saltbox: 13, gabledRow: 14 } as const;
const RM = { metal: 1, concrete: 2, tile: 3 } as const;

/** Roof for one building: tagged shape and material first, then the type's odds; every draw is seeded. */
export function planRoof(typ: number, ctx: number, shapeTag: number, roofMat: number, hgt: number, area: number, seed: number): RoofPlan {
  const spec = specOf(typ);
  const ua = rand01(seed, 31), ub = rand01(seed, 32), uc = rand01(seed, 33), ud = rand01(seed, 34);
  let style: number = [ST.flat, ST.hip, ST.gable, ST.skillion][pick(spec.roof, ua)];
  switch (shapeTag) {
    case RS.flat: style = ST.flat; break;
    case RS.gabled: case RS.saltbox: case RS.gabledRow: style = ST.gable; break;
    case RS.hipped: case RS.pyramidal: case RS.halfHipped: case RS.gambrel: case RS.mansard: style = ST.hip; break;
    case RS.skillion: style = ST.skillion; break;
    default: if (typ !== TYP.kiosk && typ !== TYP.hut && typ !== TYP.shed && area < 9) style = ST.skillion;
  }
  // tall buildings do not get pitched roofs unless tagged
  if (shapeTag === 0 && hgt > 12 && typ !== TYP.church && typ !== TYP.warehouse) style = ST.flat;
  const tileP = spec.tile[Math.min(ctx, 5)];
  const tile = roofMat === RM.tile || (roofMat === 0 && style !== ST.flat && style !== ST.skillion && ub < tileP);
  let roofCls: number = tile ? CLS.tile : CLS.sheet;
  if (roofMat === RM.concrete) roofCls = CLS.concrete;
  let pitch = spec.pitch[0] + uc * (spec.pitch[1] - spec.pitch[0]);
  if (tile) pitch = Math.max(pitch, 0.4) + ud * 0.1;
  let overhang = tile ? 0.4 + ud * 0.15 : 0.25 + ud * 0.15;
  let parapet = 0;
  if (style === ST.flat) {
    roofCls = CLS.concrete;
    overhang = 0;
    parapet = spec.parapet * (0.8 + 0.4 * ud);
  }
  if (style === ST.skillion) overhang = 0.15;
  const maxRise = style === ST.hip || style === ST.gable ? (typ === TYP.warehouse || typ === TYP.market || typ === TYP.retail ? 2.2 : 2.6) : 3;
  return { style, pitch, overhang, maxRise, roofCls, parapet, tankDeck: 0 };
}

/** Wall surface class and finish for the building's type. */
export function planWall(typ: number, ctx: number, seed: number): number {
  const spec = specOf(typ);
  const u = rand01(seed, 41);
  if (u < spec.glass) return CLS.glass;
  if (u < spec.glass + spec.metal) return CLS.metal;
  const dull = ctx === CTX.informal || ctx === CTX.planned || ctx === CTX.industrial;
  if (u < spec.glass + spec.metal + spec.block * (dull ? 1 : 0.5)) return CLS.block;
  return CLS.wall;
}

// ---------------------------------------------------------------------------------------------- roof kinds
// Quality.roofKit (Kobina, 10 Dec 2026; research and sources in docs/research/houses): what a pitched roof is made of,
// drawn by the shader from the profile's real dimensions (src/render/materials.ts ROOF_GLSL). The kind and an age ride
// to the shader on the roof faces' aWall bytes (wasm/accra-gen roof.rs). Rates by district from the census (metal 83% of
// Ghana's roofs in 2021, asbestos 48% of Greater Accra's in 2000 and falling, tiles under 2%) and what is sold now.

/** Roof kinds (0: none, the roof class's look before the kinds). Thatch is never dealt: only the editor gives it */
export const RK = { none: 0, zinc: 1, ibr: 2, step: 3, seam: 4, stone: 5, clay: 6, shingle: 7, asbestos: 8, thatch: 9 } as const;
/** the surface class each kind keeps for everything that reads classes (clutter, the M0 fallbacks) */
export const RK_CLS: readonly number[] = [CLS.sheet, CLS.sheet, CLS.sheet, CLS.sheet, CLS.sheet, CLS.tile, CLS.tile, CLS.tile, CLS.sheet, CLS.tile];
/** kinds laid as courses of tiles (steeper pitch, wider eaves, never a mono-pitch) */
export const RK_TILED = (k: number) => k === RK.stone || k === RK.clay || k === RK.shingle;

// columns: zinc, long-span bare, long-span painted, step tile, standing seam, stone-coated, asbestos, clay, shingle (%)
const RK_COL = [RK.zinc, RK.ibr, RK.ibr, RK.step, RK.seam, RK.stone, RK.asbestos, RK.clay, RK.shingle];
const ROOF_RATES = {
  informal:   [72, 14, 4, 1, 0, 0, 8, 0, 0],
  estate:     [12, 22, 14, 6, 3, 3, 38, 2, 0],
  planned:    [8, 26, 22, 14, 14, 12, 2, 1, 1],
  upscale:    [1, 8, 12, 12, 26, 30, 4, 5, 2],
  commercial: [25, 35, 15, 6, 6, 4, 8, 1, 0],
  industrial: [30, 50, 8, 0, 4, 0, 8, 0, 0],
};
/** a roof's age (0 new to 1 old) about this, by district: rust, chalking, algae and dust in the shader */
const ROOF_AGE = { informal: 0.62, estate: 0.6, planned: 0.28, upscale: 0.16, commercial: 0.42, industrial: 0.5 };

/** sRGB colours a kind is sold in (sellers' charts and his pictures), the first weight the most common */
const RK_COLOURS: Record<number, [string, number][]> = {
  [RK.zinc]: [['#9a9ea2', 3], ['#aeb0ac', 1]],
  [RK.step]: [['#701e26', 3], ['#963426', 2], ['#2c4a80', 1], ['#285234', 1], ['#343438', 1]],
  [RK.seam]: [['#2c2c32', 3], ['#602228', 2], ['#2e4260', 1], ['#462e24', 1], ['#96462e', 1]],
  [RK.stone]: [['#3a3634', 2], ['#5c3e2e', 2], ['#8c3e2c', 2], ['#384c6e', 1], ['#3e503c', 1]],
  [RK.clay]: [['#b05434', 2], ['#8c4a32', 1]],
  [RK.shingle]: [['#4e443c', 2], ['#282626', 1], ['#583e30', 1]],
  [RK.asbestos]: [['#a0a098', 4], ['#8c4a3c', 1], ['#7e7e76', 1]],
};
/** long-span sheets: bare aluzinc or galvanised, else painted */
const IBR_BARE: [string, number][] = [['#a9aba9', 2], ['#979a9c', 1]];
const IBR_PAINT: [string, number][] = [['#963428', 3], ['#681e24', 2], ['#285234', 1], ['#2c4a80', 1], ['#343438', 1], ['#4e3226', 1]];

const srgbLin = (v: number) => Math.round(Math.pow(v / 255, 2.2) * 255);
const kindPal = new Map<[string, number][], { c: RGB[]; w: number[]; t: number }>();
function pickColour(list: [string, number][], u: number): RGB {
  let p = kindPal.get(list);
  if (!p) {
    const c = list.map(([h]) => { const v = parseInt(h.slice(1), 16); return [srgbLin((v >> 16) & 255), srgbLin((v >> 8) & 255), srgbLin(v & 255)] as RGB; });
    const w = list.map(([, x]) => Math.max(x, 0.001));
    p = { c, w, t: w.reduce((a, b) => a + b, 0) };
    kindPal.set(list, p);
  }
  let acc = 0;
  for (let i = 0; i < p.c.length; i++) { acc += p.w[i] / p.t; if (u < acc) return p.c[i]; }
  return p.c[p.c.length - 1];
}

export interface RoofKind { kind: number; age: number; colour: RGB }
type RoofRow = keyof typeof ROOF_RATES;
/** which row of the rates a building's roof is planned from (planRoofKind, planRoofParts) */
function roofRow(typ: number, ctx: number, area: number, hgt: number): RoofRow {
  return typ === TYP.villa ? 'upscale'
    : typ === TYP.kiosk || typ === TYP.hut || typ === TYP.shed || typ === TYP.market ? (ctx === CTX.industrial ? 'industrial' : 'informal')
    : typ === TYP.warehouse ? 'industrial'
    : ctx === CTX.informal ? 'informal' : ctx === CTX.estate ? 'estate' : ctx === CTX.commercial ? 'commercial' : ctx === CTX.industrial ? 'industrial'
    : area < SMALL_HOUSE_M2 && hgt < 7.5 ? 'informal' : 'planned';
}
/** below this footprint (m2) a one- or two-storey house in a planned district is roofed as the informal ones are */
const SMALL_HOUSE_M2 = 300;

/** A pitched roof's kind, age and colour for a building of type `typ` in district `ctx`. `tag`: the OSM roof material
 *  (1 metal, 3 tile; 0 none). `mono`: a mono-pitch roof (no tiles). `area` (m2) and `hgt` (m): a small low house in a
 *  "planned" district takes the informal row (the pipeline calls a district informal only where buildings cover more
 *  than about half the ground, so Nima, Chorkor and the old towns came out planned, 10% zinc: measured 10 Dec 2026).
 *  Seeded: the same every time. */
export function planRoofKind(o: RoofKind, typ: number, ctx: number, tag: number, mono: boolean, seed: number, area = 1e9, hgt = 99): RoofKind {
  const row = roofRow(typ, ctx, area, hgt);
  const rates = ROOF_RATES[row];
  const ua = rand01(seed, 51), ub = rand01(seed, 52), uc = rand01(seed, 53);
  let tot = 0;
  for (let i = 0; i < rates.length; i++) {
    const k = RK_COL[i], tiled = RK_TILED(k);
    if ((mono || tag === 1) && tiled) continue;
    if (tag === 3 && !tiled) continue;
    tot += rates[i];
  }
  let col = 0;
  if (tot > 0) {
    let acc = 0, u = ua * tot;
    for (let i = 0; i < rates.length; i++) {
      const k = RK_COL[i], tiled = RK_TILED(k);
      if ((mono || tag === 1) && tiled) continue;
      if (tag === 3 && !tiled) continue;
      acc += rates[i];
      if (u < acc) { col = i; break; }
    }
  } else col = tag === 3 ? 7 : 0;          // a tile roof where the district has none: clay
  const kind = RK_COL[col];
  let age = ROOF_AGE[row] + (ub - 0.5) * 0.7;
  if (kind === RK.asbestos) age = Math.max(age, 0.5);        // none put up since the early 2000s
  o.kind = kind;
  o.age = Math.min(1, Math.max(0, age));
  o.colour = pickColour(col === 1 ? IBR_BARE : col === 2 ? IBR_PAINT : RK_COLOURS[kind], uc);
  return o;
}

/** the byte the kernel takes for a roof's kind (low 4 bits) and age (high 4 bits) */
export const roofKindByte = (r: RoofKind) => r.kind | (Math.round(r.age * 15) << 4);

/** a kind's colour new (the editor's choice of kind on a roof with no colour of its own): `u` picks among its colours */
export function roofKindColour(kind: number, u: number): RGB {
  return pickColour(kind === RK.ibr ? IBR_PAINT : RK_COLOURS[kind] ?? RK_COLOURS[RK.zinc], u);
}

/** thatch's straw (sRGB): cut this year, a few rains old, old and grey (blender/lib/thatch.py's three) */
const STRAW = [[0xa2, 0x84, 0x5a], [0x8b, 0x74, 0x57], [0x77, 0x68, 0x5c]];
/** a thatch roof's colour at its `age` (0 to 1), each house's (`u`, 0 to 1) a shade off the next one's: wasm thatch.rs
 *  and the shader (src/surface/thatch.ts) grey it bundle by bundle from there */
export function thatchColour(age: number, u: number): RGB {
  const t = Math.min(1, Math.max(0, age)) * 2, k = t < 1 ? 0 : 1, f = t - k, s = 0.95 + 0.1 * u;
  return STRAW[k].map((a, i) => srgbLin(Math.min(255, (a + (STRAW[k + 1][i] - a) * f) * s))) as RGB;
}
/** a thatch roof's pitch over a plan whose short side is `short` m: steep, or the rain stands in it, but less so over a
 *  wide house, whose roof would tower over its walls (the ridge about 6.5 m up at the most, never flatter than 24°) */
export const thatchPitch = (short: number): number => Math.min(0.8, Math.max(0.45, 6.5 / (short / 2 + THATCH_EAVE)));
/** how far its eaves reach past the walls (m) */
export const THATCH_EAVE = 0.55;

// ---------------------------------------------------------------------------------------------- roof parts
// Quality.roofParts (Kobina, 10 Dec 2026: "joint caps, rain gutters and drain pipes"; docs/research/houses): every
// pitched roof gets its ridge and hip caps and valley flashing; the fascia, barge boards, gutters and downpipes by
// district. Many ordinary Accra houses have neither fascia nor gutter: the sheet's edge over open rafters, the rain
// dropping onto a concrete apron [Mine, from the reference pictures and Street View]; better houses a painted timber
// fascia, white PVC gutters at the corners' pipes. The rates are estimates, the editor's Roof settings override them.

/** roofparts.rs PF_*: fascia, gutter, the gutter's colour (2 bits), a box profile, downpipes (3 bits) */
export const PF = { fascia: 1, gutter: 2, gcolShift: 2, box: 16, pipesShift: 5, coping: 256 } as const;
/** the gutters' colours, as roofparts.rs GUTTER_RGB: white, black, grey PVC, galvanised */
export const GUTTER_COLOURS = ['white', 'black', 'grey', 'galvanised'] as const;
const PART_RATES: Record<RoofRow, { fascia: number; gutter: number; galv: number }> = {
  informal:   { fascia: 0.4, gutter: 0.07, galv: 0.35 },
  estate:     { fascia: 0.75, gutter: 0.25, galv: 0.25 },
  planned:    { fascia: 0.85, gutter: 0.35, galv: 0.15 },
  upscale:    { fascia: 0.95, gutter: 0.6, galv: 0.05 },
  commercial: { fascia: 0.7, gutter: 0.25, galv: 0.3 },
  industrial: { fascia: 0.5, gutter: 0.4, galv: 0.7 },
};
/** fascia paints (sRGB; '' the roof's own colour), the first weight the most common */
const FASCIA_COLOURS: [string, number][] = [['#e6e3da', 30], ['#d6cbaa', 12], ['#45291a', 22], ['#764628', 8], ['', 15], ['#2e5638', 5], ['#2a4676', 4], ['#857d72', 8]];

const FASCIA_W = FASCIA_COLOURS.reduce((a, [, w]) => a + w, 0);
/** the paints alone, evenly weighted (pickColour by position: each one's own slot) */
const FASCIA_PAINTS: [string, number][] = FASCIA_COLOURS.filter(([h]) => h !== '').map(([h]) => [h, 1]);

export interface RoofParts { flags: number; fascia: RGB }
/** A pitched roof's parts (kernel bits) and its fascia's colour, for a building of type `typ` in `ctx` with a roof of
 *  `roofC`. Seeded: the same every time. */
export function planRoofParts(o: RoofParts, typ: number, ctx: number, roofC: RGB, seed: number, area: number, hgt: number, perimeter: number): RoofParts {
  const r = PART_RATES[roofRow(typ, ctx, area, hgt)];
  let f = 0;
  if (rand01(seed, 61) < r.fascia) f |= PF.fascia;
  if (rand01(seed, 62) < r.gutter * (f & PF.fascia ? 1.15 : 0.5)) {
    f |= PF.gutter;
    const galv = rand01(seed, 63) < r.galv;
    const u = rand01(seed, 64);
    const col = galv ? 3 : u < 0.68 ? 0 : u < 0.88 ? 1 : 2;
    f |= col << PF.gcolShift;
    if (galv ? rand01(seed, 65) < 0.8 : rand01(seed, 65) < 0.15) f |= PF.box;
    f |= (perimeter < 40 ? 2 : perimeter < 75 ? 3 : 4) << PF.pipesShift;
  }
  // (painted to match the roof, the roof's colour; else one of the paints)
  const u = rand01(seed, 66) * FASCIA_W;
  let acc = 0, pick = FASCIA_PAINTS.length - 1;
  for (let i = 0; i < FASCIA_COLOURS.length; i++) { acc += FASCIA_COLOURS[i][1]; if (u < acc) { pick = i; break; } }
  const hex = FASCIA_COLOURS[pick][0];
  o.flags = f;
  o.fascia = hex ? pickColour(FASCIA_PAINTS, FASCIA_PAINTS.findIndex(([h]) => h === hex) / FASCIA_PAINTS.length + 0.5 / FASCIA_PAINTS.length) : roofC;
  return o;
}

// ---------------------------------------------------------------------------------------------- secret roofs, parapets
// Quality.secretRoofs (Kobina, 11 Dec 2026; docs/research/houses): a low-pitched sheet roof hidden behind a parapet, on
// the concrete deck, a box gutter round it, the fashion in better Accra houses since the 1970s. Some leave a back
// corner of the deck open for the water tanks (Kobina: "some parapets hosting secret roof have a roof cut out for water
// tanks"). The rates below are estimates from the reference pictures and aerial views (East Legon, Airport Residential,
// Cantonments, Dzorwulu, Tesano), not counts; the editor's Roof settings override them.

/** the share of a district row's houses with a secret roof */
const SECRET_RATES: Record<RoofRow, number> = { upscale: 0.24, planned: 0.12, estate: 0.07, commercial: 0.04, informal: 0.015, industrial: 0 };
/** by type: the houses take the row's rate, flats, compounds and institutions less, the rest none */
const SECRET_TYP: Partial<Record<number, number>> = {
  [TYP.villa]: 1, [TYP.bungalow]: 1, [TYP.unknown]: 0.8, [TYP.compound]: 0.5, [TYP.block]: 0.5, [TYP.mixed]: 0.3,
  [TYP.school]: 0.35, [TYP.civic]: 0.4, [TYP.hospital]: 0.3,
};

export interface SecretPlan { style: number; parapet: number; pitch: number; tankDeck: number }
/** Whether a building gets a secret roof (scaled by Quality.secretRoofs `scale`), and its shape: hip or gable, a
 *  parapet of 0.9 to 1.5 m, a pitch of 7 to 12 degrees, and in 45% of them the side of the open deck left for the tanks
 *  (2.6 to 3.6 m; 0 none). `tag`: the OSM roof shape code (a tagged shape stands). False when it gets none. */
export function planSecret(o: SecretPlan, typ: number, ctx: number, tag: number, roofMat: number, area: number, hgt: number, seed: number, scale: number): boolean {
  if (scale <= 0 || tag !== 0 || roofMat === RM.tile || roofMat === RM.concrete || hgt > 12 || area < 50) return false;
  const rate = SECRET_RATES[roofRow(typ, ctx, area, hgt)] * (SECRET_TYP[typ] ?? 0) * scale;
  if (!(rand01(seed, 81) < rate)) return false;
  o.style = rand01(seed, 82) < 0.22 ? ST.secretGable : ST.secret;
  o.parapet = 0.9 + 0.6 * rand01(seed, 83);
  o.pitch = 0.12 + 0.09 * rand01(seed, 84);
  o.tankDeck = rand01(seed, 85) < 0.45 ? 2.6 + rand01(seed, 86) : 0;
  return true;
}

/** a secret roof's sheet: long-span (IBR), standing seam, step tile, as the houses that have them do (RK) */
export function secretKind(kind: number, typ: number, ctx: number, area: number, hgt: number, seed: number): number {
  if (!RK_TILED(kind) && kind !== RK.zinc && kind !== RK.asbestos && kind !== RK.thatch) return kind;
  const row = roofRow(typ, ctx, area, hgt), u = rand01(seed, 87);
  return row === 'upscale' ? (u < 0.5 ? RK.seam : u < 0.8 ? RK.step : RK.ibr) : (u < 0.65 ? RK.ibr : u < 0.85 ? RK.step : RK.seam);
}

/** coping on a parapet, and outlets through it with downpipes, by district row (estimates, as above) */
const PARAPET_RATES: Record<RoofRow, { coping: number; pipes: number }> = {
  upscale: { coping: 0.7, pipes: 0.75 }, planned: { coping: 0.45, pipes: 0.6 }, estate: { coping: 0.35, pipes: 0.5 },
  commercial: { coping: 0.4, pipes: 0.45 }, informal: { coping: 0.1, pipes: 0.3 }, industrial: { coping: 0.15, pipes: 0.4 },
};
/** A parapet's parts (kernel bits, roofparts.rs parts_parapet): its coping, its outlets and their downpipes (PVC:
 *  white, grey or black) for a flat or secret roof of a building of type `typ` in `ctx`. A secret roof nearly always
 *  has both; buildings over 15 m drain inside. Seeded: the same every time. */
export function planParapetParts(typ: number, ctx: number, secret: boolean, seed: number, area: number, hgt: number, perimeter: number): number {
  const r = PARAPET_RATES[roofRow(typ, ctx, area, hgt)];
  let f = 0;
  if (rand01(seed, 91) < (secret ? 0.85 : r.coping)) f |= PF.coping;
  if (hgt <= 15 && rand01(seed, 92) < (secret ? 0.95 : r.pipes)) {
    const u = rand01(seed, 93);
    f |= (u < 0.5 ? 2 : u < 0.8 ? 0 : 1) << PF.gcolShift;
    f |= (perimeter < 40 ? 2 : perimeter < 75 ? 3 : 4) << PF.pipesShift;
  }
  return f;
}
