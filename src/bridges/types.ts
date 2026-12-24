// Bridges as paths of nodes (Kobina, 12 Nov 2026: "the bridges and interchanges that are not hand modelled in the game
// ... almost all broken, have disconnected parts, stepped in places, which blocks vehicles driving on them ... let's
// fix it such that we can [make] it a path and nodes system too like roads. it should work with roads, i.e roads should
// sit on its surface. it should have all the setting needed for a bridge. piers settings, retaining walls. make it
// possible to place piers by nodes and customise each pier. guard rails").
//
// A bridge is one entity: a line of nodes, each with its place and its deck's height (absolute, metres), the deck laid
// along a smooth curve through them (src/bridges/path.ts). What the old decks were made from (one record a road way, a
// chunk at a time, joined by guesses) is gone wherever bridges are on: the road chunks build each bridge whole, a
// chunk's part of it, and every chunk works out the same curve, so the parts meet with no step. The deck is the road:
// its carriageway, markings, shoulders, drains, kerbs and footways are drawn on it, and the deck is as wide as they are
// (Kobina, 12 Nov 2026: "widening the road widens the bridge, adding road infra like drains, side walk also does same.
// width should essentially be determined by road total width"). The cars take its height (src/workers/sim.worker.ts)
// and the game's collision is its own triangles. Saved in world.json `bridges`; the city's were made from the roads
// stage's decks by tools/roads/bridgeseed.py.
//
// Map coordinates: local metres, x east, y north, z up.

import { roadOf, type BridgeRoadRec } from './road';
import type { RoadLook } from '../roads/look';
import type { SurfaceLook } from '../surface/look';

/** what stands under a node of the deck */
export type PierShape = 'hammerhead' | 'column' | 'twin' | 'portal' | 'wall' | 'vee';
export const PIER_SHAPES: readonly PierShape[] = ['hammerhead', 'column', 'twin', 'portal', 'wall', 'vee'];
export const PIER_LABELS: Record<PierShape, string> = {
  hammerhead: 'Hammerhead (one column, a cap)', column: 'Round column', twin: 'Twin columns', portal: 'Portal frame (columns, cross beam)',
  wall: 'Wall pier (blade)', vee: 'V pier',
};
/** a pier's cap (Kobina, 12 Nov 2026: "need settings for the pier caps (style, height, width etc)"): flared out of the
 *  column (a hammerhead's), a square block (a portal's cross beam), or none (the columns run up to the girder) */
export type CapStyle = 'flared' | 'box' | 'none';
export const CAP_STYLES: readonly CapStyle[] = ['flared', 'box', 'none'];
export const CAP_LABELS: Record<CapStyle, string> = { flared: 'Flared (hammerhead)', box: 'Square block (beam)', none: 'None' };
/** the cap each shape has when it is chosen */
export const CAP_OF_SHAPE: Record<PierShape, CapStyle> = { hammerhead: 'flared', column: 'none', twin: 'none', portal: 'box', wall: 'none', vee: 'none' };

/** a pier: its shape and size (a node's own over the bridge's) */
export interface PierSpec {
  shape: PierShape;
  /** column size along the deck (m) */
  width: number;
  /** column size across the deck (m); a wall pier's length across is the deck's, times `reach` */
  thick: number;
  /** portal and twin: how many columns (2 to 4) */
  columns: number;
  /** how far across the deck the outer columns, a cap or a wall reach, as a fraction of the deck's width */
  reach: number;
  /** the cap's style, depth (its height, m) and size along the deck (m; 0: the column's and 0.3 m more) */
  capStyle: CapStyle;
  cap: number;
  capW: number;
  /** a flared cap's upright lip at its top (m; the rest flares out of the column) */
  capLip: number;
  /** bearing plinths on the cap under the girder */
  bearings: boolean;
  /** a footing pad at the ground */
  footing: boolean;
  /** turned from square to the deck (degrees: to stand along a road under it) */
  turn: number;
  /** moved across the deck (m, to the left of the way the bridge runs) */
  offset: number;
}

/** a node's pier: the bridge's (absent), none (`off`), or its own changes over the bridge's */
export type NodePier = { off: true } | Partial<PierSpec>;

export interface BridgeNode {
  x: number; y: number;
  /** the deck's road surface here, absolute (m) */
  z: number;
  /** the road surface's height here when the bridge was made from the city's decks (m): the lanes the traffic data
   *  gives this stretch are known by it after its heights are changed */
  z0?: number;
  /** its pier (absent: the bridge's pier, where the deck is high enough) */
  pier?: NodePier;
  /** from this node to the next: on fill between the sides of retaining wall `wall` (BridgeDef.walls; absent: open, on
   *  piers) */
  wall?: string;
  /** an older record's "on fill" (no wall of its own: the bridge's walls' look) */
  fill?: boolean;
  /** the guard rail on the left / right from this node to the next (BridgeDef.rails; absent: the bridge's) */
  rl?: string; rr?: string;
  /** an older record's "no guard rail" on the left / right from this node to the next */
  noL?: boolean; noR?: boolean;
}

export type RailKind = 'fshape' | 'parapet' | 'wbeam' | 'wall' | 'none';
export const RAIL_KINDS: readonly RailKind[] = ['fshape', 'parapet', 'wbeam', 'wall', 'none'];
export const RAIL_LABELS: Record<RailKind, string> = {
  fshape: 'Concrete barrier (F-shape)', parapet: 'Parapet and steel railing', wbeam: 'Steel guard rail (W-beam)', wall: 'Solid parapet wall', none: 'None',
};
/** a guard rail along a stretch of the deck's edge (Kobina, 13 Nov 2026: "I should be able to manage rails like
 *  retaining walls"): its kind, its height (times the kind's own) and how far apart its posts are (W-beam, railing) */
export interface RailSpec { kind: RailKind; height: number; posts: number }
export interface RailDef extends RailSpec { id: string }
export const RAIL_DEFAULTS: RailSpec = { kind: 'fshape', height: 1, posts: 4 };

/** a side of a stretch on fill: a retaining wall (its face) or a slope down to the ground (its cover) */
// (earth: a slope of bare laterite, as a grass slope whose grass was deleted in the editor, 17 Dec 2026)
export type WallKind = 'panel' | 'concrete' | 'riprap' | 'grass' | 'earth' | 'pitching';
export const WALL_KINDS: readonly WallKind[] = ['panel', 'concrete', 'riprap', 'grass', 'earth', 'pitching'];
export const WALL_LABELS: Record<WallKind, string> = {
  panel: 'Wall: precast panels', concrete: 'Wall: cast concrete', riprap: 'Wall: grouted riprap', grass: 'Slope: grass', earth: 'Slope: bare earth',
  pitching: 'Slope: stone pitching',
};
export const isSlope = (k: WallKind): boolean => k === 'grass' || k === 'earth' || k === 'pitching';

/** a retaining wall: the two sides of the fill under a stretch of deck (Kobina, 12 Nov 2026: "I should be able to
 *  select 2 or more nodes and add a retaining wall to that area. selecting a node associated with a retaining wall
 *  gives its settings") */
export interface WallSpec {
  left: WallKind;
  right: WallKind;
  /** a slope's run for each metre it falls (1.5: one in one and a half) */
  slope: number;
  /** a wall's lean back from upright (degrees) */
  batter: number;
  /** grouted riprap: how far its stones stand out of the grout (m) and how big they are (m across) */
  depth: number;
  stone: number;
  /** a concrete coping along a wall's top */
  coping: boolean;
}
export interface WallDef extends WallSpec { id: string; name?: string }
export const WALL_DEFAULTS: WallSpec = { left: 'panel', right: 'panel', slope: 1.5, batter: 0, depth: 0.08, stone: 0.45, coping: true };

export type CentreLine = 'auto' | 'none' | 'dash' | 'solid';

export type DeckKind = 'box' | 'girders' | 'slab';
export const DECK_KINDS: readonly DeckKind[] = ['box', 'girders', 'slab'];
export const DECK_LABELS: Record<DeckKind, string> = { box: 'Box girder', girders: 'I-girders', slab: 'Flat slab' };

export interface BridgeSettings {
  /** markings: the centre line (auto: as the road's class has it), lane lines, edge lines */
  marks: { centre: CentreLine; lanes: boolean; edges: boolean };
  /** the curve through the nodes: smooth, or straight from node to node */
  smooth: boolean;
  deck: { kind: DeckKind; /** girder depth (m; 0: from the width) */ depth: number };
  /** the bridge's pier, where a node has none of its own */
  pier: PierSpec;
  /** piers stand at nodes where the girder's underside is at least this far over the ground (m) */
  pierMin: number;
  /** a new retaining wall's look (and an older record's, whose stretches on fill have no wall of their own) */
  wall: WallSpec;
  /** the ends: an abutment (a face down to the ground and short wing walls) where an end is up in the air */
  abutments: boolean;
  /** the bridge's guard rails, where a stretch has none of its own: each side's kind, their height (times the kind's
   *  own), their posts' spacing */
  railL: RailKind;
  railR: RailKind;
  railScale: number;
  railPosts: number;
  /** lamp posts this far apart (m; 0: none) and on which side */
  lights: number;
  lightSide: 'left' | 'right' | 'alternate';
  /** how its concrete looks and has aged (src/surface/look.ts; absent: drawn from its id, defaultConcrete), on the
   *  presets that draw concrete with a look (Quality.concrete) */
  surfaceLook?: SurfaceLook;
}

/** what a bridge record may hold besides the settings (older records: `markings`, `wallBelow`, `wall` as a kind) */
export type BridgeSettingsRec = Partial<Omit<BridgeSettings, 'wall' | 'marks'>> & {
  wall?: Partial<WallSpec> | string;
  marks?: Partial<BridgeSettings['marks']>;
  /** an older record's road (now `road`: src/bridges/road.ts roadFromSettings) and other settings */
  width?: number; lanes?: number; oneway?: boolean; surface?: number; sides?: unknown;
  markings?: boolean;
  wallBelow?: number;
};

export interface BridgeDef {
  id: string;
  name?: string;
  hidden?: boolean;
  nodes: BridgeNode[];
  /** the road on it: a drawn road's data (src/bridges/road.ts) */
  road?: BridgeRoadRec;
  /** its retaining walls (the nodes' `wall` say which stretches each holds up) */
  walls?: WallDef[];
  /** its own guard rails (the nodes' `rl` and `rr` say which stretches each runs along, and on which side) */
  rails?: RailDef[];
  /** the city's road ways it was made from (tools/roads/bridgeseed.py), for reference */
  ways?: number[];
  /** the bridge's settings (absent fields: BRIDGE_DEFAULTS) */
  settings?: BridgeSettingsRec;
  /** the look set on the city road it carries, for the workers (src/roads/cityLook.ts carriedLook): put in as the
   *  bridges are given to them, never kept in world.json */
  carried?: Partial<RoadLook>;
}

export const PIER_DEFAULTS: PierSpec = {
  shape: 'hammerhead', width: 1.2, thick: 1.7, columns: 2, reach: 0.72, capStyle: 'flared', cap: 1.5, capW: 0, capLip: 0.35, bearings: true,
  footing: true, turn: 0, offset: 0,
};

export const BRIDGE_DEFAULTS: BridgeSettings = {
  marks: { centre: 'auto', lanes: true, edges: true },
  smooth: true,
  deck: { kind: 'box', depth: 0 },
  pier: PIER_DEFAULTS, pierMin: 2.2,
  wall: WALL_DEFAULTS, abutments: true,
  railL: 'fshape', railR: 'fshape', railScale: 1, railPosts: 4,
  lights: 36, lightSide: 'alternate',
};

/** an older record's wall kind as a side's */
const OLD_WALL: Record<string, WallKind> = { panel: 'panel', concrete: 'concrete', stone: 'riprap', slope: 'grass' };

/** a bridge's settings with the defaults under them (older records read as the new) */
export function settingsOf(d: BridgeDef): BridgeSettings {
  const s = d.settings ?? {};
  const wall: WallSpec = typeof s.wall === 'string'
    ? { ...WALL_DEFAULTS, left: OLD_WALL[s.wall] ?? 'panel', right: OLD_WALL[s.wall] ?? 'panel' }
    : { ...WALL_DEFAULTS, ...s.wall };
  const marks = s.markings === false && !s.marks ? { centre: 'none' as const, lanes: false, edges: false } : { ...BRIDGE_DEFAULTS.marks, ...s.marks };
  const { markings: _m, wallBelow: _w, width: _wd, lanes: _l, oneway: _o, surface: _s, sides: _sd, ...rest } = s;
  return {
    ...BRIDGE_DEFAULTS, ...rest, marks, wall,
    deck: { ...BRIDGE_DEFAULTS.deck, ...s.deck }, pier: { ...PIER_DEFAULTS, ...s.pier },
  };
}

/** the guard rail along the stretch after node `n` on a side (+1 left): its own, an older record's none, or the
 *  bridge's */
export function railOf(d: BridgeDef, st: BridgeSettings, n: BridgeNode, side: number): RailSpec {
  const id = side === 1 ? n.rl : n.rr;
  if (id) {
    const r = d.rails?.find((x) => x.id === id);
    if (r) return { ...RAIL_DEFAULTS, ...r };
  }
  if (side === 1 ? n.noL : n.noR) return { ...RAIL_DEFAULTS, kind: 'none' };
  return { kind: side === 1 ? st.railL : st.railR, height: st.railScale, posts: st.railPosts };
}

/** a node's pier as it stands (null: none there by choice) */
export function pierOf(st: BridgeSettings, n: Pick<BridgeNode, 'pier'>): PierSpec | null {
  if (n.pier && 'off' in n.pier) return null;
  return n.pier ? { ...st.pier, ...(n.pier as Partial<PierSpec>) } : st.pier;
}

/** the wall holding up the stretch after node `n` (null: open, on piers) */
export function wallOf(d: BridgeDef, st: BridgeSettings, n: BridgeNode): WallSpec | null {
  if (n.wall) {
    const w = d.walls?.find((x) => x.id === n.wall);
    return w ? { ...WALL_DEFAULTS, ...w } : st.wall;
  }
  return n.fill ? st.wall : null;
}

/** how far the deck's road reaches left and right of its line (m): the carriageway's half (its lanes and median), and
 *  each side's shoulder and side */
export function extentsOf(d: Pick<BridgeDef, 'id' | 'road' | 'settings' | 'name' | 'nodes'>): { hw: number; eL: number; eR: number } {
  const r = roadOf(d);
  return { hw: r.hw, eL: r.hw + r.shoulder + r.spanL, eR: r.hw + r.shoulder + r.spanR };
}

/** the road's whole width on the deck, rail to rail (m) */
export const roadWidth = (d: Pick<BridgeDef, 'id' | 'road' | 'settings' | 'name' | 'nodes'>): number => { const e = extentsOf(d); return e.eL + e.eR; };

/** the girder's depth for a deck this wide (m) */
export function deckDepth(st: BridgeSettings, W: number): number {
  if (st.deck.depth > 0) return st.deck.depth;
  if (st.deck.kind === 'slab') return Math.min(1.1, Math.max(0.6, 0.5 + 0.03 * W));
  return Math.min(2.2, Math.max(1.3, 1.15 + 0.035 * W));
}

/** what the generation workers are told of the bridges: all of them (`bridges`, at load) or those changed (`put`) and
 *  taken out (`drop`); `apart`: the ones the editor has changed this session, built by the bridges layer on their own
 *  (src/stream/layers.ts bridgeLayer) and not by the road chunks, so an edit rebuilds them alone; `on`: they replace the
 *  city's old decks (Quality.bridgePaths) */
export interface BridgeUpdate { bridges?: BridgeDef[]; put?: BridgeDef[]; drop?: string[]; apart?: string[]; on?: boolean }
/** which bridges a job builds: those the road chunks build, those apart, or all (the collision's) */
export type BridgeWhich = 'roads' | 'apart' | 'all';
