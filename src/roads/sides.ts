// The sides of a road drawn in the editor (Kobina, 16 Oct 2026): on each side a kerb, a footway, a drain and plants,
// each switched on or off, set, and put in the order they come out from the road (the Roads panel's Right & Left, Right
// and Left groups: src/editor/modules/roadSides.tsx). Kept on the road entity as `data.sides`; a road without it is
// furnished by Clay's own kerbs, footways and planting (src/editor/vendor/roads), and starts from them when its sides are
// first set (sidesFromClay). The worker that meshes the roads lays the sides out (src/roads/sideMeshes.ts); this file
// is what both agree on: the model, and the bands it makes across one side.
//
// Heights (Kobina): a footway is at the road's height with the kerb off, at the kerb's with it on; a drain before the
// footway is at the road's height, after it at the footway's. Plants stand on the ground.
import { DRAIN_DEFAULTS, type DrainSpec } from '../data/worldEdits';
import { readRoadFurniture } from '../editor/vendor/roads/three/furnitureConfig';
import { sidesOf } from '../editor/vendor/roads/three/pavedAreas';
import { DEFAULT_PAVERS, readPavers, type PaverLook, type RoadMaterial } from './look';

export const SIDE_ITEMS = ['curb', 'footway', 'drain', 'plants'] as const;
export type SideItem = (typeof SIDE_ITEMS)[number];
export const SIDE_LABELS: Record<SideItem, string> = { curb: 'Curb', footway: 'Footway', drain: 'Drain', plants: 'Plants' };

/** a kerb's section (Kobina, 22 Oct 2026: "the curbs are basic"): precast half-battered (the city's: a battered face, a
 *  rounded nose), bullnosed, square with an arris, splayed (mountable) */
export const CURB_STYLES = ['battered', 'bullnose', 'square', 'splayed'] as const;
export type CurbStyle = (typeof CURB_STYLES)[number];
export const CURB_STYLE_LABELS: Record<CurbStyle, string> = { battered: 'Half-battered', bullnose: 'Bullnose', square: 'Square', splayed: 'Splayed (mountable)' };
/** paint block by block (every other kerbstone black), as the city's roundabouts, medians and junctions have it */
export const CURB_PAINTS = ['none', 'yellow', 'white'] as const;
export type CurbPaint = (typeof CURB_PAINTS)[number];
export const CURB_PAINT_LABELS: Record<CurbPaint, string> = { none: 'Bare concrete', yellow: 'Black and yellow', white: 'Black and white' };
/** what a footway is paved with (the city's layers) */
export const FOOTWAY_MATERIALS = ['pavers', 'concrete', 'concreteOld', 'asphaltDusty', 'laterite', 'gravel'] as const satisfies readonly RoadMaterial[];
export type FootwayMaterial = (typeof FOOTWAY_MATERIALS)[number];
/** what the verge the trees stand in is: the ground as it is, grass, bare earth */
export const VERGE_GROUNDS = ['terrain', 'grass', 'earth'] as const;
export type VergeGround = (typeof VERGE_GROUNDS)[number];
export const VERGE_LABELS: Record<VergeGround, string> = { terrain: 'The ground as it is', grass: 'Grass', earth: 'Bare earth' };

/** one side of a road */
export interface SideSpec {
  /** every item, in the order they come out from the road */
  order: SideItem[];
  on: Record<SideItem, boolean>;
  /** the kerb's top above the road (m), its section, its paint, and a concrete gutter in front of it */
  curb: { h: number; style: CurbStyle; paint: CurbPaint; gutter: boolean };
  /** the footway's width (m), what it is paved with, and its pavers' pattern */
  footway: { w: number; pave: FootwayMaterial; pavers: PaverLook };
  /** the drain's section (its height is the rule's, not its own) */
  drain: DrainSpec;
  /** trees as Place Plant puts them: species (src/veg/species.ts VEG_SPECIES), size class (scale 0.15 x 1.1^k), how far
   *  apart (m), the verge they stand in (m wide), how much they wander (0..1) */
  plants: { sp: number; k: number; every: number; w: number; jitter: number; ground: VergeGround };
}
export interface RoadSides { l: SideSpec; r: SideSpec }

/** a band across one side: from and to (m past the carriageway's edge), and its top above the road surface (m) */
export interface SideBand { item: SideItem; from: number; to: number; rise: number }

/** the kerb's own width (Clay's: src/editor/vendor/roads/three/curbs.ts DEFAULT_CURB.topWidth), and the step from its
 *  top down to the paving behind it (its backDrop) */
export const CURB_W = 0.15, CURB_BACK = 0.02;
/** a drain's walls, each side of its channel (m): as src/gen/drains.ts builds them */
export const DRAIN_WALL: Record<DrainSpec['kind'], number> = { u: 0.12, v: 0.15, storm: 0.3, closed: 0.1 };

export const DEFAULT_SIDE: SideSpec = {
  order: ['curb', 'footway', 'drain', 'plants'],
  on: { curb: true, footway: true, drain: false, plants: false },
  curb: { h: 0.13, style: 'battered', paint: 'none', gutter: false },
  footway: { w: 2.4, pave: 'pavers', pavers: DEFAULT_PAVERS },
  drain: { ...DRAIN_DEFAULTS.u },
  plants: { sp: 0, k: 20, every: 12, w: 1.6, jitter: 0.35, ground: 'terrain' },
};

const num = (v: unknown, d: number, lo = -Infinity, hi = Infinity) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);
const rec = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' ? (v as Record<string, unknown>) : {});

/** one side as a road keeps it, made whole (an item missing from the order goes at the end) */
export function readSide(raw: unknown): SideSpec {
  const r = rec(raw), d = DEFAULT_SIDE;
  const order = (Array.isArray(r.order) ? r.order : []).filter((x): x is SideItem => (SIDE_ITEMS as readonly string[]).includes(x as string));
  for (const it of SIDE_ITEMS) if (!order.includes(it)) order.push(it);
  const on = rec(r.on), dr = rec(r.drain), pl = rec(r.plants), cb = rec(r.curb), fw = rec(r.footway);
  const kind = (['u', 'v', 'storm', 'closed'] as const).find((k) => k === dr.kind) ?? d.drain.kind;
  const one = <T extends string>(list: readonly T[], v: unknown, dv: T): T => (list as readonly unknown[]).includes(v) ? (v as T) : dv;
  return {
    order: [...new Set(order)],
    on: { curb: on.curb === true, footway: on.footway === true, drain: on.drain === true, plants: on.plants === true },
    curb: { h: num(cb.h, d.curb.h, 0.04, 0.4), style: one(CURB_STYLES, cb.style, d.curb.style), paint: one(CURB_PAINTS, cb.paint, d.curb.paint), gutter: cb.gutter === true },
    footway: { w: num(fw.w, d.footway.w, 0.5, 8), pave: one(FOOTWAY_MATERIALS, fw.pave, d.footway.pave), pavers: readPavers(fw.pavers, d.footway.pavers) },
    drain: { ...DRAIN_DEFAULTS[kind], ...dr, kind } as DrainSpec,
    plants: { sp: num(pl.sp, d.plants.sp, 0, 7), k: num(pl.k, d.plants.k, 0, 31), every: num(pl.every, d.plants.every, 2, 60), w: num(pl.w, d.plants.w, 0.6, 8), jitter: num(pl.jitter, d.plants.jitter, 0, 1),
      ground: one(VERGE_GROUNDS, pl.ground, d.plants.ground) },
  };
}

/** the road's sides, if it has them (null: Clay's furniture furnishes it); a road given drains before its sides could be
 *  set (16 Oct 2026, `data.drains`) has Clay's furniture's sides with those drains */
export function readSides(data: Readonly<Record<string, unknown>>): RoadSides | null {
  const s = rec(data.sides);
  if (data.sides) return { l: readSide(s.l), r: readSide(s.r) };
  return data.drains ? sidesFromClay(data) : null;
}

/** a road's sides as Clay's furniture has them: where its sides start from when they are first set (and a drain of
 *  the earlier drawn-road drains, `data.drains`, kept) */
export function sidesFromClay(data: Readonly<Record<string, unknown>>): RoadSides {
  const f = readRoadFurniture(data), kerbs = sidesOf(f.curbs), walks = f.sidewalkWidth > 0 ? sidesOf(f.sidewalks) : [];
  const trees = f.planting.species === 'streetTree' || f.planting.species === 'ornamental' || f.planting.species === 'conifer' || f.planting.species === 'shrub';
  const plantSides = trees ? sidesOf(f.planting.sides) : [];
  const legacy = rec(data.drains);
  const side = (s: -1 | 1, key: 'l' | 'r'): SideSpec => ({
    ...DEFAULT_SIDE,
    order: [...DEFAULT_SIDE.order],
    on: { curb: kerbs.includes(s), footway: walks.includes(s), drain: !!legacy[key], plants: plantSides.includes(s) },
    footway: { ...DEFAULT_SIDE.footway, w: f.sidewalkWidth > 0 ? f.sidewalkWidth : DEFAULT_SIDE.footway.w },
    drain: legacy[key] ? readSide({ drain: legacy[key] }).drain : { ...DEFAULT_SIDE.drain },
    plants: { ...DEFAULT_SIDE.plants, sp: f.planting.species === 'shrub' ? 5 : f.planting.species === 'conifer' ? 4 : f.planting.species === 'ornamental' ? 2 : 0,
      every: f.planting.spacing, jitter: f.planting.jitter },
  });
  return { l: side(-1, 'l'), r: side(1, 'r') };
}

/** the width a switched-on item takes across the side (m) */
export function itemWidth(s: SideSpec, it: SideItem): number {
  switch (it) {
    case 'curb': return CURB_W;
    case 'footway': return s.footway.w;
    case 'drain': return s.drain.w + 2 * DRAIN_WALL[s.drain.kind];
    case 'plants': return s.plants.w;
  }
}

/**
 * The bands of one side, out from the carriageway's edge, in its order, the switched-off items left out; each with its
 * top's height above the road surface by Kobina's rules: the kerb at its own height; the footway at the kerb's (less
 * the step behind a kerb) when the kerb is on, else at the road's; a drain before the footway at the road's, after it
 * at the footway's; plants on the ground (0: the caller grounds them).
 */
export function sideBands(s: SideSpec): SideBand[] {
  const out: SideBand[] = [];
  const walkRise = s.on.curb ? s.curb.h - CURB_BACK : 0;
  let at = 0, walked = false;
  for (const it of s.order) {
    if (!s.on[it]) continue;
    const w = itemWidth(s, it);
    const rise = it === 'curb' ? s.curb.h : it === 'footway' ? walkRise : it === 'drain' ? (walked && s.on.footway ? walkRise : 0) : 0;
    out.push({ item: it, from: at, to: at + w, rise });
    if (it === 'footway') walked = true;
    at += w;
  }
  return out;
}

/** the furniture Clay is to build for a road whose sides are its own: no kerbs, footways or planting (the rest stays) */
export function clayWithoutSides(data: Readonly<Record<string, unknown>>): Record<string, unknown> {
  const f = rec(data.furniture);
  return { ...data, furniture: { ...f, curbs: 'none', sidewalks: 'none', planting: { ...rec(f.planting), species: 'none' } } };
}
