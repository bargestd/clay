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
  /** pump islands: [rows across the depth, islands along the length] (for a brand whose islands stand across the
   *  canopy, Livery.island.across, a row is a line of them along the canopy's length) */
  i?: [number, number];
  /** price totem: [x, y, facing bearing] */
  t?: [number, number, number];
  /** entry and exit signs by the road, for the brands that have them (Livery.signs): [x, y, facing bearing, 0 entry or
   *  1 exit] */
  e?: [number, number, number, number][];
  /** canopy style when the brand has several (TotalEnergies: 'flat' or 'wing') */
  style?: string;
  /** left out (a station closed or wrongly mapped) */
  hidden?: boolean;
}

import type { LogoId } from './atlas';

/** A station changed by hand in the editor (src/editor/modules/fuel.tsx), saved in public/edits/world.json `fuel`
 *  by its id: only what differs from its row. `t: null` takes the totem away; `keep` shows again the footprints the
 *  station hid where it first stood (`fp`, `fx`: when it had been put on the wrong building). */
export type FuelEdit = Partial<Pick<StationRow, 'b' | 'x' | 'y' | 'L' | 'D' | 'h' | 'H' | 'i' | 'e' | 'hidden'>> & {
  t?: [number, number, number] | null; keep?: boolean;
};

export type Hex = `#${string}`;

/** A horizontal band of the canopy fascia, top to bottom: share of the fascia height and colour. */
export interface Band { k: number; c: Hex; fin?: 'acp' | 'metal' | 'render' }

export interface Livery {
  /** the canopy: fascia height, bands top to bottom, soffit, roof deck, plan corner radius (m) */
  canopy: { fascia: number; bands: Band[]; soffit: Hex; roof: Hex; corner: number;
    /** its form: a flat slab with the bands round it (the default), or GOIL's: the cover curving up across the
     *  canopy (`rise` at the middle), its long sides a flat fascia `fascia` deep, each end a band of that depth
     *  following the curve, `depth` through, with round tips at the corners; a barrel roof of `roof` on the band's
     *  top, a `lens` panel closing each end under its band. The bands are then unused (the fascia is `c`) */
    arch?: { rise: number; c: Hex; lens: Hex; depth: number };
    /** logos on the fascia (or on the tube near its ends): the atlas drawing (src/fuel/atlas.ts), where, height (m;
     *  the width is the drawing's aspect), a raised panel behind it (its colour) and how far that stands above */
    logo?: { id: LogoId; at: 'centre' | 'ends' | 'corners'; h: number; panel?: Hex; raise?: number; sides?: 'long' | 'all' } };
  /** columns: colour, width (m), surface, a band at the foot; round ones (12 sides) where the brand's are */
  column: { c: Hex; w: number; fin: 'acp' | 'metal' | 'render'; base?: Hex; round?: boolean };
  island: {
    /** the kerb's colour (a raised base's sides), a painted line along its foot, steel hoops across its ends */
    kerb: Hex; edge?: Hex; hoops?: Hex;
    /** the islands stand across the canopy (their length along its depth, cars between them), not along it */
    across?: boolean;
    /** length along the island (m, end to end; the default fits the canopy), height of the base and its top's colour */
    len?: number; h?: number; top?: Hex;
    /** the base's corners cut at 45 degrees, how far (m) along each side (GOIL: an octagon from above, the cuts
     *  small), and a dark rim round the top's edge */
    chamfer?: number; rim?: Hex;
    /** GOIL's portal frame over the island: a flat top `h` above the base, two legs of plate curving out and down to
     *  its ends, `w` wide across the island; the sides in `c`, the top in `cap`; the column runs through it */
    frame?: { c: Hex; cap: Hex; h: number; w: number };
    /** a steel guard round each end of the island (one pipe bent into a U, its feet on the ground beside the base, its
     *  legs slanting out past the end), its colour */
    guards?: Hex;
    /** a cabinet beside the column (oil display), its colour */
    cabinet?: Hex;
    /** one dispenser beside the column (GOIL) instead of one either side */
    one?: boolean;
  };
  /** dispensers: body, head and foot colours, a drawing low on their faces */
  dispenser: { body: Hex; top: Hex; base: Hex; logo?: LogoId };
  totem: Totem;
  /** the entry and exit signs (StationRow.e): small blades */
  signs?: { entry: Blade; exit: Blade };
}

/** The price sign by the road: a body on posts (or a slab standing on the ground), panels down its face; or a blade. */
export interface Totem {
  kind: 'slab' | 'panel' | 'blade';
  /** width, depth, overall height (m), body colour */
  w: number; d: number; h: number; body: Hex;
  /** posts under a panel: 0 (on a plinth), 1 (to one side), 2 (both edges); their colour */
  posts?: 0 | 1 | 2; post?: Hex;
  /** a slab's leading edge, a strip down the side towards the road in these colours top to bottom (GOIL), and an
   *  atlas tile down its face from the top */
  edge?: { w: number; c: Hex[]; tile?: LogoId };
  /** faces down the front and back, top to bottom: height (m), colour, atlas drawing on it (as large as fits, centred) */
  panels: { h: number; c: Hex; tile?: LogoId }[];
  /** kind 'blade': the blade (w, h and the body are its own) */
  blade?: Blade;
}

/**
 * A sign shaped as a blade (GOIL's totem and its entry and exit signs): a panel `w` wide, `h` tall and `d` thick on a
 * dark foot `foot` high, bowed `bow` in plan (towards its faces' middle), its tall edge to the road. Its outline and
 * the swoosh are drawn as lines of points, in fractions of the panel: x from the tall edge (0) to the widest of the far
 * edge (1), y from the foot (0) to the apex (1). The field by the tall edge is `field`, a line of `line` runs along the
 * swoosh (from the far edge's top down to the foot), the face beyond it is `face`.
 */
export interface Blade {
  w: number; h: number; d: number; foot: number; bow: number;
  /** the tall edge from its foot up to the apex; the top from the apex down to the far edge's top; the far edge from
   *  there down to its foot */
  left: [number, number][]; top: [number, number][]; right: [number, number][];
  /** the swoosh's edge on the field's side, from the far edge's top down to the foot, and the line's width */
  swoosh: [number, number][]; lw: number;
  field: Hex; line: Hex; face: Hex; base: Hex; trim: Hex;
  /** drawings on both faces: [drawing, centre x, centre y, height (fraction of the panel's)] */
  marks: [LogoId, number, number, number][];
}
