// Fuel stations (Kobina, 15 Oct 2026): one row per station, decided offline by tools/fuel/stations.py from OSM and the
// building and road stages, and a livery per brand (src/fuel/brands.ts) that the kit (src/gen/fuel/kit.ts) builds from.
// A row can be changed by hand in src/fuel/overrides.ts: the kit takes every number from the row, so a station is
// customised by its row, and a brand by its livery.

/** One station, in the frame's local metres (x east, y north). */
export interface StationRow {
  /** OSM element (n123 node, w123 way, r123 relation) */
  id: string;
  /** brand: a livery in src/fuel/brands.ts (goil, total, star, shell, or one of the generic kit's) */
  b: string;
  /** name as OSM has it (Fly-to) */
  n?: string;
  /** the footprint the canopy stands on (pack id as the hero specs write it): the buildings leave it to the kit */
  fp?: string;
  /** other footprints mostly under the canopy (a second outline of it, a booth): left out too */
  fx?: string[];
  /** canopy centre, length along `h`, depth across it (0: no canopy, only pumps and the totem) */
  x: number; y: number; L: number; D: number;
  /** bearing of the canopy's length (degrees from north) */
  h: number;
  /** soffit height above the forecourt (m) */
  H: number;
  /** pump islands: [rows across the depth, islands along the length] */
  i?: [number, number];
  /** price totem: [x, y, facing bearing] */
  t?: [number, number, number];
  /** canopy style when the brand has several (TotalEnergies: 'flat' or 'wing') */
  style?: string;
  /** left out (a station closed or wrongly mapped) */
  hidden?: boolean;
}

export type Hex = `#${string}`;

/** A horizontal band of the canopy fascia, top to bottom: share of the fascia height and colour. */
export interface Band { k: number; c: Hex; fin?: 'acp' | 'metal' | 'render' }

export interface Livery {
  /** the canopy: fascia height, bands top to bottom, soffit, roof deck, plan corner radius (m) */
  canopy: { fascia: number; bands: Band[]; soffit: Hex; roof: Hex; corner: number;
    /** logos on the fascia: atlas tile, where, height (m; the width is the tile's aspect, src/fuel/brands.ts TILES),
     *  a raised panel behind it (its colour) and how far that stands above the fascia */
    logo?: { tile: number; at: 'centre' | 'ends' | 'corners'; h: number; panel?: Hex; raise?: number; sides?: 'long' | 'all' } };
  column: { c: Hex; w: number; fin: 'acp' | 'metal' | 'render'; base?: Hex };
  island: { kerb: Hex; edge?: Hex; hoops?: Hex };
  dispenser: { body: Hex; top: Hex; base: Hex };
  totem: Totem;
}

/** The price sign by the road: a body on posts (or a slab standing on the ground), panels down its face. */
export interface Totem {
  kind: 'slab' | 'panel';
  /** width, depth, overall height (m), body colour */
  w: number; d: number; h: number; body: Hex;
  /** posts under a panel: 0 (on a plinth), 1 (to one side), 2 (both edges); their colour */
  posts?: 0 | 1 | 2; post?: Hex;
  /** a slab's leading edge, a strip down the side towards the road in these colours top to bottom (GOIL), and an
   *  atlas tile down its face from the top */
  edge?: { w: number; c: Hex[]; tile?: number };
  /** faces down the front and back, top to bottom: height (m), colour, atlas tile on it (as large as fits, centred) */
  panels: { h: number; c: Hex; tile?: number }[];
}
