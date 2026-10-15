// Placed road structures (footbridges now, interchanges next): their sites from OSM, the edits made in the toolbox,
// and the zones where they replace the pipeline's own bridge decks. Map coordinates: local metres, x east, y north;
// angles in radians counter-clockwise from east.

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
}

export type FootbridgeStyle = 'arch' | 'girder';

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
export type SurfaceKind = 'asphalt' | 'dirt' | 'pavers' | 'concrete' | 'gravel';
export interface SurfaceEdit { way: number; surface: SurfaceKind; note?: string }

/** a stretch of one of the city's roads changed in the editor: the pipeline's roads stage reads these (roads.py
 *  road_edits) and builds the stretch as a way of its own; until then the editor shows it as a ghost. The stretch is the
 *  fraction t0..t1 of the way's line as the stage lays it out (the whole way: 0..1) */
export interface RoadEdit {
  /** the edit's own id (the editor's row) */
  id: string;
  way: number;
  t0: number; t1: number;
  /** carriageway width (m: both directions of a two-way road, one carriageway of a dual one) and lane count */
  width?: number;
  lanes?: number;
  surface?: SurfaceKind;
  /** left out of the city */
  hidden?: boolean;
  /** a new centreline (local metres), from where the stretch starts to where it ends */
  line?: [number, number][];
  note?: string;
}

/** public/edits/city-edits.json (the pipeline also reads `lanes` and `signals`, set by hand in the file) */
export interface CityEdits {
  v: 1; structures: StructureEdit[]; areas: AreaEdit[]; surfaces: SurfaceEdit[];
  roads: RoadEdit[];
  lanes?: { way: number; lanes: number }[];
  signals?: { node: number }[];
}
