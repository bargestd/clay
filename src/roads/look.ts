// What a road drawn in the editor is made of and how it has aged (Kobina, 22 Oct 2026: "the road lacks texture
// material, the curbs are basic": the drawn roads in the city's own materials, src/render/roadMaterial.ts). Kept on the
// road entity as `data.look`, apart from Clay's `surface` (which still sets Clay's own geometry: concrete's slab joints);
// a road without it looks as its Clay surface says (lookOf). Its kerbs, footways and verges are its sides'
// (src/roads/sides.ts). The worker meshes the roads in the city's layout from this (src/roads/cityMesh.ts); the panel
// sets it (src/editor/panels/roads.tsx). Pure data: no three.js, no worker code, so the editor's panel can read it.
import { L } from '../gen/roadKinds';

/** what a carriageway (or a footway, a car park) can be made of: the city's texture layers */
export const ROAD_MATERIALS = ['asphalt', 'asphaltWorn', 'asphaltDusty', 'concrete', 'concreteOld', 'pavers', 'laterite', 'gravel'] as const;
export type RoadMaterial = (typeof ROAD_MATERIALS)[number];
export const MATERIAL_LABELS: Record<RoadMaterial, string> = {
  asphalt: 'New asphalt', asphaltWorn: 'Asphalt (as the city\'s)', asphaltDusty: 'Dusty asphalt', concrete: 'Concrete', concreteOld: 'Old concrete',
  pavers: 'Block paving', laterite: 'Laterite', gravel: 'Gravel',
};
export const MATERIAL_LAYER: Record<RoadMaterial, number> = {
  asphalt: L.asphalt, asphaltWorn: L.asphaltWorn, asphaltDusty: L.asphaltLight, concrete: L.concrete, concreteOld: L.concreteOld,
  pavers: L.pavers, laterite: L.laterite, gravel: L.gravel,
};
/** what every asphalt road is made of unless it is given another: the city's (pipeline roads.py CITY_ASPHALT), the drawn
 *  roads and the bridges (Kobina, 18 Dec 2026: roads of one area in different colours "when in real life they're all the
 *  same") */
export const CITY_ASPHALT: RoadMaterial = 'asphaltWorn';
/** Clay's surface for a material (its slab joints on concrete, nothing else of it shows): src/editor/vendor/roads/surfaces.ts */
export const CLAY_SURFACE: Record<RoadMaterial, 'asphalt' | 'concrete' | 'gravel' | 'dirt'> = {
  asphalt: 'asphalt', asphaltWorn: 'asphalt', asphaltDusty: 'asphalt', concrete: 'concrete', concreteOld: 'concrete', pavers: 'asphalt',
  laterite: 'dirt', gravel: 'gravel',
};
/** sealed surfaces: worn by the road-wear shader, painted, given gully grates and manholes */
export const isSealed = (m: RoadMaterial): boolean => m !== 'laterite' && m !== 'gravel';
export const isAsphalt = (m: RoadMaterial): boolean => m === 'asphalt' || m === 'asphaltWorn' || m === 'asphaltDusty';

/** interlocking concrete pavers as the road shader draws them (src/gen/roadKinds.ts paverParams) */
export const PAVER_PATTERNS = ['herringbone', 'uni', 'stretcher', 'herringbone45'] as const;
export type PaverPattern = (typeof PAVER_PATTERNS)[number];
export const PATTERN_LABELS: Record<PaverPattern, string> = { herringbone: 'Herringbone', herringbone45: 'Herringbone 45°', uni: 'Zig-zag (uni)', stretcher: 'Stretcher bond' };
/** the shader's colour schemes, in its order (roadMaterial.ts PAVERS: scheme 0..5) */
export const PAVER_SCHEMES = ['grey', 'terracotta', 'greyRedBands', 'greyCharcoal', 'redGreySquares', 'greyOchre'] as const;
export type PaverScheme = (typeof PAVER_SCHEMES)[number];
export const SCHEME_LABELS: Record<PaverScheme, string> = {
  grey: 'Grey', terracotta: 'Terracotta', greyRedBands: 'Grey, red bands', greyCharcoal: 'Grey and charcoal', redGreySquares: 'Red and grey squares',
  greyOchre: 'Grey and ochre',
};
export interface PaverLook { pattern: PaverPattern; scheme: PaverScheme; tone: number }
export const DEFAULT_PAVERS: PaverLook = { pattern: 'uni', scheme: 'redGreySquares', tone: 0.55 };

/** the island of a raised median */
export const MEDIAN_FILLS = ['grass', 'earth', 'pavers', 'concrete'] as const;
export type MedianFill = (typeof MEDIAN_FILLS)[number];
/** (earth: bare laterite, as a city median's island whose grass was deleted in the editor, 17 Dec 2026) */
export const MEDIAN_LABELS: Record<MedianFill, string> = { grass: 'Grass', earth: 'Bare earth', pavers: 'Block paving', concrete: 'Concrete' };

export interface RoadLook {
  /** the carriageway */
  material: RoadMaterial;
  /** the shoulders ('same': as the carriageway) */
  shoulder: RoadMaterial | 'same';
  /** 0 new .. 1 neglected: stretch tones, cracks, patches, potholes (High and Ultra: the road-wear shader; below, patch
   *  and pothole decals) */
  wear: number;
  /** 0 a quiet street .. 1 a trunk road: wheel paths polished, oil down the lanes */
  traffic: number;
  /** the paint: 0 nearly gone .. 1 fresh */
  paint: number;
  /** the lines' colours: Clay's road class's (a yellow centre line on some), or all white as Ghana paints them */
  lines: 'class' | 'white';
  /** the variation (0..255): another stretch pattern, crack layout, grate spacing */
  seed: number;
  /** gully grates in front of the kerbs, manhole covers down the middle, dust along edges with no kerb, wheel ruts on
   *  laterite and gravel */
  grates: boolean;
  manholes: boolean;
  dust: boolean;
  ruts: boolean;
  /** how much laterite dust lies on it, over its surface and against its edges: 0 none, 1 as the city's roads, 2 twice
   *  (Kobina, 13 Nov 2026: "so much dust but not a way to control the dust amount") */
  dustAmount: number;
  /** a raised median's island */
  median: MedianFill;
  /** a carriageway of block paving */
  pavers: PaverLook;
  /** the share of its street lights that work, 0..1 (Kobina, 27 Dec 2026: "a share set for each road"): the same ones stay
   *  dark every night (wasm/accra-gen/src/roads/furn.rs) */
  lamps: number;
}
/** three in four, until a road is given its own */
export const LAMPS_WORKING = 0.75;

const num = (v: unknown, d: number, lo: number, hi: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);
const rec = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' ? (v as Record<string, unknown>) : {});
const pick = <T extends string>(list: readonly T[], v: unknown, d: T): T => (list as readonly unknown[]).includes(v) ? (v as T) : d;

export function readPavers(raw: unknown, d: PaverLook = DEFAULT_PAVERS): PaverLook {
  const r = rec(raw);
  return { pattern: pick(PAVER_PATTERNS, r.pattern, d.pattern), scheme: pick(PAVER_SCHEMES, r.scheme, d.scheme), tone: num(r.tone, d.tone, 0, 1) };
}

/** a stable number for a road (its id): its variation until one is chosen */
export function seedOf(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  return (h >>> 0) % 256;
}

/** the material a Clay surface stands for, when the road has no look of its own */
function fromClay(surface: unknown): RoadMaterial {
  return surface === 'concrete' ? 'concrete' : surface === 'gravel' ? 'gravel' : surface === 'dirt' ? 'laterite' : CITY_ASPHALT;
}

/** a road's (or a car park's) look, made whole: its own, and what it leaves unset as `base` has it (a bridge's: the road
 *  it carries; a city road's: the city's look, src/roads/cityLook.ts), or as the city's asphalt roads are */
export function lookOf(id: string, data: Readonly<Record<string, unknown>>, base?: RoadLook): RoadLook {
  const r = rec(data.look), yes = (v: unknown, d: boolean | undefined): boolean => (typeof v === 'boolean' ? v : d ?? true);
  return {
    material: pick(ROAD_MATERIALS, r.material, base?.material ?? fromClay(data.surface)),
    shoulder: r.shoulder === 'same' ? 'same' : pick(ROAD_MATERIALS, r.shoulder, (base?.shoulder ?? 'same') as RoadMaterial),
    wear: num(r.wear, base?.wear ?? 0.5, 0, 1),
    traffic: num(r.traffic, base?.traffic ?? 0.4, 0, 1),
    paint: num(r.paint, base?.paint ?? 0.6, 0, 1),
    lines: r.lines === 'white' || r.lines === 'class' ? r.lines : base?.lines ?? 'white',
    seed: Math.round(num(r.seed, base?.seed ?? seedOf(id), 0, 255)),
    grates: yes(r.grates, base?.grates),
    manholes: yes(r.manholes, base?.manholes),
    dust: yes(r.dust, base?.dust),
    ruts: yes(r.ruts, base?.ruts),
    dustAmount: num(r.dustAmount, base?.dustAmount ?? 1, 0, 2),
    median: pick(MEDIAN_FILLS, r.median, base?.median ?? 'grass'),
    pavers: readPavers(r.pavers, base?.pavers),
    lamps: num(r.lamps, base?.lamps ?? LAMPS_WORKING, 0, 1),
  };
}
