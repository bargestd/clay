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
}

/** where a structure replaces the pipeline's bridge decks: decks no wider than `maxWidth` with their middle inside
 *  (or, with `touch`, any vertex inside: a footbridge's old ramps meet it at its ends) */
export interface RoadZone { id: string; ring: [number, number][]; maxWidth: number; touch?: boolean }

/** an area named in the toolbox (also src/ui/labels.ts NamedArea) */
export interface AreaEdit { id: string; name: string; kind: 'building' | 'road' | 'place'; ring: [number, number][] }

/** public/edits/city-edits.json */
export interface CityEdits { v: 1; structures: StructureEdit[]; areas: AreaEdit[] }
