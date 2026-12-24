// Placed road structures (footbridges now, interchanges next): their sites from OSM, the edits made in the toolbox,
// and the zones where they replace the pipeline's own bridge decks. Map coordinates: local metres, x east, y north;
// angles in radians counter-clockwise from east.

import type { SurfaceLook } from '../surface/look';
import type { PaverLook, RoadLook } from './look';
import type { CurbPaint, CurbStyle, FootwayMaterial } from './sides';

/** a footbridge site from OSM (tools/roads/footbridges.py -> footbridges.gen.ts) */
export interface FootbridgeSite {
  id: string;
  name: string;
  osm: number[];
  style: FootbridgeStyle;
  /** centre of the main span, and the direction of the walkway there */
  x: number; y: number; heading: number;
  /** walkway centreline relative to the centre, in the bridge's own axes (u along the main span, v to its left) */
  path: [number, number][];
  /** the main span along u (from, to) */
  main: [number, number];
  /** carriageways under the walkway along u (from, to): piers stand between them */
  roads: [number, number][];
  /** stairs at the two ends of the path: direction relative to the walkway (rad), or null for "down along the road" */
  stairs: { at: 'start' | 'end'; dir: number | null }[];
  /** the stairs and ramps on the map, each from the deck outwards: which end of the bridge (0 the start of the main
   *  span's axis, 1 its end), what it is, its line in the bridge's axes */
  ways: { end: 0 | 1; kind: 'stairs' | 'ramp'; line: [number, number][] }[];
  /** the middles (local metres) of the satellite-traced shapes those run through: not drawn (src/gen/footbridgeClear.ts) */
  clear: [number, number][];
}

/** the city's designs (docs/research/footbridges/README.md; src/roads/footbridge.ts has their settings) */
export type FootbridgeStyle = 'arch' | 'truss' | 'steel' | 'girder' | 'slim' | 'box';
/** where an end's stairs or ramp goes: as on the map, beside the road to the left or the right of the span, both ways,
 *  straight on (stairs only), or none */
export type FootbridgeWay = 'map' | 'left' | 'right' | 'both' | 'out' | 'none';

/** a footbridge's settings; what is not set is its design's or its site's own (src/roads/footbridge.ts) */
export interface FootbridgeSet {
  /** the stairs and the wheelchair ramp at each end (start, end); null where one is not set */
  stairs?: [FootbridgeWay | null, FootbridgeWay | null];
  ramp?: [FootbridgeWay | null, FootbridgeWay | null];
  /** a ramp laid beside the road: how many lengths it folds into, and its slope (per cent) */
  legs?: number;
  slope?: number;
  /** widths (m) */
  width?: number; stairW?: number; rampW?: number;
  rail?: 'bars' | 'lines' | 'mesh';
  pier?: 'hammer' | 'round' | 'vase' | 'tower' | 'legs' | 'box';
  /** the paint of its steel and its rails */
  paint?: string;
}

/** an interchange kit seeded from the pipeline's elevated parts (tools/roads/interchanges.py -> interchanges.gen.ts) */
export interface InterchangeSite {
  id: string;
  name: string;
  /** centre (local metres): decks and the zone are relative to it */
  x: number; y: number;
  /** pipeline decks with their middle inside are replaced by the kit (any width) */
  zone: [number, number][];
  decks: KitDeck[];
  /** ground roads crossing the zone, as segments u0, v0, u1, v1, half width (piers keep clear of them) */
  under: [number, number, number, number, number][];
}

/** one deck of a kit: a centreline relative to the interchange centre, heights above the ground, barrier flags */
export interface KitDeck {
  id: string;
  name?: string;
  w: number; lanes: number; oneway: boolean;
  /** a span on piers (true) or an approach between retaining walls */
  span: boolean;
  /** road surface texture layer */
  mat: number;
  path: [number, number][];
  e: number[];
  /** the pipeline's absolute heights (what the lanes on the deck are given: pipeline traffic.py); kits made before
   *  29 Oct 2026 have none */
  z?: number[];
  fl: number[];
}

/** per-deck changes in an interchange edit */
export interface KitDeckEdit { dh?: number; hidden?: boolean; span?: boolean }

/** a toolbox edit of a structure: placement and per-site settings, merged over the site */
export interface StructureEdit {
  id: string;
  x?: number; y?: number; heading?: number;
  /** stretch along the span, height, width */
  scale?: [number, number, number];
  style?: FootbridgeStyle;
  /** walking surface above the road (m) */
  deckH?: number;
  /** a footbridge's own settings, and the look of its concrete (src/surface/look.ts) */
  footbridge?: FootbridgeSet;
  surfaceLook?: SurfaceLook;
  hidden?: boolean;
  /** a structure added in the toolbox (a copy of another, or a new one) */
  base?: string;
  name?: string;
  /** interchanges: heights of every deck times this (1 = as built), and per-deck changes */
  levels?: number;
  decks?: Record<string, KitDeckEdit>;
}

/** where a structure replaces the pipeline's bridge decks: decks no wider than `maxWidth` with their middle inside
 *  (or, with `touch`, any vertex inside: a footbridge's old ramps meet it at its ends) */
export interface RoadZone { id: string; ring: [number, number][]; maxWidth: number; touch?: boolean }

/** an area named in the toolbox (also src/ui/labels.ts NamedArea) */
export interface AreaEdit { id: string; name: string; kind: 'building' | 'road' | 'place'; ring: [number, number][] }

/** a road's surface set by hand (toolbox surface tool): the pipeline's roads stage reads these (they win over OSM tags
 *  and the classifier) and the page shows them at once as a ribbon over the road until the next data run bakes them */
export type SurfaceKind = 'asphalt' | 'asphaltNew' | 'asphaltDusty' | 'dirt' | 'pavers' | 'concrete' | 'concreteOld' | 'gravel';
export interface SurfaceEdit { way: number; surface: SurfaceKind; note?: string }

/** one side of a road as an edit sets it, left or right of the way's direction (a one-way road's direction of travel,
 *  a two-way road's line as the stage lays it out); what is unset stays as the roads stage lays it out */
export interface RoadSideEdit {
  /** 0 none, 1 a kerb, 2 a painted kerb (black and white) */
  kerb?: 0 | 1 | 2;
  /** footway width (m; 0: none) and its paving */
  walk?: number;
  walkMat?: FootwayMaterial;
  /** read by the road workers at run time (src/roads/cityLook.ts): its block paving's pattern, colours and tone; the
   *  kerb's paint block by block; the kerb's section */
  pavers?: PaverLook;
  kerbPaint?: CurbPaint;
  kerbStyle?: CurbStyle;
  /** the roadside drain and its width (m) */
  drain?: 'none' | 'slab' | 'open' | 'ditch';
  drainW?: number;
  /** paved shoulder (m) */
  shoulder?: number;
  /** a steel guardrail along this side */
  guard?: boolean;
}

/** street lights: none, the city's single-arm, solar, double-arm, or utility poles (with cables, some with a lamp) */
export type LightKind = 'none' | 'single' | 'solar' | 'double' | 'pole';
/** which side things stand on: left, right, both, or alternating (left of travel first) */
export type SideSel = 'l' | 'r' | 'both' | 'alt';

/** a stretch of one of the city's roads changed in the editor: the pipeline's roads stage reads these (roads.py
 *  road_edits) and builds the stretch as a way of its own; until then the editor shows it as a ghost. The stretch is the
 *  fraction t0..t1 of the way's line as the stage lays it out (the whole way: 0..1), or, when it was picked by its
 *  nodes, from node n0 to node n1 (these win, and hold when nodes move). Unset fields stay as the stage lays them out */
export interface RoadEdit {
  /** the edit's own id (the editor's row) */
  id: string;
  way: number;
  t0: number; t1: number;
  /** the stretch's end nodes (OSM node ids, or new ones: NodeEdit) */
  n0?: number; n1?: number;
  /** carriageway width (m: both directions of a two-way road, one carriageway of a dual one) and lane count */
  width?: number;
  lanes?: number;
  surface?: SurfaceKind;
  /** its look, as every road's (src/roads/look.ts RoadLook; 18 Dec 2026), what is unset as the city has it; its
   *  material is `surface`. Read by the road workers at run time (src/roads/cityLook.ts) along `lookLine`, the stretch's
   *  centre line as it lies now, `lookW` m wide: the packs hold no road's id */
  look?: Partial<Omit<RoadLook, 'material'>>;
  lookLine?: [number, number][];
  lookW?: number;
  oneway?: boolean;
  /** left out of the city */
  hidden?: boolean;
  /** a new centreline (local metres), from where the stretch starts to where it ends */
  line?: [number, number][];
  /** the sides' cross-section: kerb, footway, drain, shoulder, guardrail */
  sides?: { l?: RoadSideEdit; r?: RoadSideEdit };
  /** markings: the centre line (none, dashed, solid), lane lines, edge lines */
  marks?: { centre?: 'none' | 'dash' | 'solid'; lanes?: boolean; edges?: boolean };
  /** street lights (or poles) along it, instead of the stage's: kind, side and spacing (m) */
  lights?: { kind: LightKind; side: SideSel; spacing: number };
  /** palms along it: side (none), spacing (m), size (1 = as the city's) */
  trees?: { side: 'none' | 'l' | 'r' | 'both'; spacing: number; size?: number };
  /** roadside stalls and kiosks, and billboards: false takes the stage's away (unset: as laid out) */
  trade?: boolean;
  boards?: boolean;
  /** bus stops (a pole, or a shelter) and speed bumps added, where they are (local metres; snapped to the road) */
  stops?: { x: number; y: number; side: 'l' | 'r'; shelter: boolean }[];
  /** a speed bump's style: Ghana's speed ramp (a paved table over the road, the default) or an asphalt hump; and its own
   *  look (Kobina, 5 Dec 2026), each unset where it is the style's: its height (m), its top's width along the road (m; a
   *  hump's length), its slopes' steepness (rise over run: a paved ramp's), its width across the road (m; unset: kerb to
   *  kerb). The stage places it; the road worker reads its look at run time (src/gen/roads.ts setRampLooks) */
  bumps?: { x: number; y: number; style?: 'hump'; high?: number; top?: number; slope?: number; across?: number }[];
  note?: string;
}

/** a node of the city's roads changed in the editor: moved (x, y), taken out of every way it is on (del), taken out of
 *  one road alone (del with that road's `way`, no `after`: a junction's node, which the other roads there keep), or
 *  new: on `way`, after node `after` along it (ids from NEW_NODE up). Moving a junction's node moves it for every road
 *  there. A node has one edit, and one more for each road it is taken out of alone (src/roads/nodeEdits.ts nodeEditKey).
 *  Joined (Kobina, 14 Nov 2026: a road's end dragged onto another road, as drawn roads meet): `to` with `way`, that
 *  road goes through node `to` where it had node `id` (it takes `to`'s place: the roads meet there, a junction); one
 *  such edit for each road, kept in the same place as a taking out of that road alone (a node is one or the other) */
export interface NodeEdit {
  id: number;
  x?: number; y?: number;
  del?: boolean;
  way?: number; after?: number;
  to?: number;
}
/** the editor's new nodes are numbered from here (past every OSM node id; the stage's own cut nodes start at 9e15) */
export const NEW_NODE = 8_000_000_000_000_000;
/** the roads stage's own nodes where an edited stretch starts or ends (roads.py SYN_NODE): numbered anew each run */
export const SYN_NODE = 9_000_000_000_000_000;

/** public/edits/city-edits.json (the pipeline also reads `lanes`, set by hand in the file) */
export interface CityEdits {
  v: 1; structures: StructureEdit[]; areas: AreaEdit[]; surfaces: SurfaceEdit[];
  roads: RoadEdit[];
  nodes?: NodeEdit[];
  lanes?: { way: number; lanes: number }[];
  /** junctions given traffic signals (or, `off`, their signals taken away), by a node of the junction */
  signals?: { node: number; off?: boolean }[];
}
