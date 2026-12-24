// Authored ("hero") buildings: one spec per real building, written by looking at reference (docs/ARCHITECTURE.md §7.5.1).
// The footprint always comes from the pack (OSM or Open Buildings); a spec only says how to build on it: floors and
// storey heights, tiers, the facade system on each side, the ground floor and the roof. Colours are sRGB hex strings.

import type { SurfaceLook } from '../surface/look';

export type Hex = `#${string}`;

/** Which wall runs a rule applies to: every run, a compass side (the run's outward normal within ±spread of the
 *  bearing, default ±50°), run indices (counter-clockwise from the run that contains footprint vertex 0, as printed by
 *  the debug overlay), or the longest run(s). */
export type Side =
  | 'all' | 'N' | 'NE' | 'E' | 'SE' | 'S' | 'SW' | 'W' | 'NW'
  | { facing: number; spread?: number }
  | { runs: number[] }
  | 'longest' | 'shortest';

/** Surface finishes the opaque shader knows (detail texture, roughness and wear). */
export type Finish = 'render' | 'concrete' | 'acp' | 'stone' | 'tile' | 'brick' | 'metal' | 'precast' | 'louvre' | 'ribbed';

export interface Glass {
  tint: Hex;
  /** 0 clear .. 1 mirror; coated office glass in Accra is mostly 0.35 to 0.6 */
  refl?: number;
  /** interior rooms behind the glass (default on); off for spandrel glass and opaque shadow boxes */
  rooms?: boolean;
  /** panes per room along the facade (default 3) */
  roomPanes?: number;
  /** how many rooms have their lights on: offices (default), busy, always (lobbies, shops), never */
  lit?: 'office' | 'busy' | 'always' | 'never';
}

/** Glass curtain wall: vertical mullions every `module` metres, a transom at each slab, optional spandrel band. */
export interface CurtainSkin {
  kind: 'curtain';
  module: number;
  mullion: Hex;
  /** mullion face width and projection beyond the glass (m), default 0.07 and 0.12 */
  mullionW?: number;
  mullionD?: number;
  glass: Glass;
  /** opaque band at each slab: height (m) centred on the slab line, colour, or spandrel glass */
  spandrel?: { h: number; colour: Hex; glass?: boolean };
  /** extra horizontal mullion at this height above each floor (m) */
  transom?: number;
  /** vertical fins on every `every`-th mullion: projection, face width (default 0.1), colour; `above` lets them rise
   *  past the roof as crown blades (m) */
  fins?: { every: number; depth: number; w?: number; colour: Hex; above?: number };
  /** horizontal sunshade blade at each floor: projection, height above the floor (default the floor height), colour */
  shades?: { depth: number; at?: number; colour: Hex };
  /** structural silicone glazing: flush, hairline mullions (the module still shows in the glass) */
  flush?: boolean;
}

/** Solid wall with punched windows, one per module (or `perModule`), recessed by `reveal`. */
export interface PunchedSkin {
  kind: 'punched';
  wall: Hex;
  finish?: Finish;
  module: number;
  /** window width and height (m) */
  win: [number, number];
  /** sill height above the floor (m) */
  sill: number;
  reveal?: number;
  frame: Hex;
  glass: Glass;
  /** vertical glazing bars per window */
  lights?: number;
  /** projecting surround around each window: face width, projection, colour */
  surround?: { w: number; d?: number; colour: Hex };
  /** windows per module (default 1) */
  perModule?: number;
  /** projecting sill */
  sillBox?: boolean;
  /** a projecting ledge (string course) at every floor line: projection, height, colour */
  ledge?: { d: number; h?: number; colour?: Hex };
  /** glass louvre blades ("naco" windows) across each window, this many (detail: fades out with distance) */
  louvres?: number;
  /** burglar bars in front of each window (detail) */
  bars?: Hex;
  /** pilasters at the bay edges, full storey height: face width, projection, colour */
  pilaster?: { w: number; d?: number; colour: Hex };
}

/** Ground-floor shops along a street (Accra's commercial frontages): one opening per module between piers, under a
 *  lintel band; each opening a roller shutter part or all the way down, an open shop with its dark inside, or a glazed
 *  shopfront, chosen per opening by hash so a row reads as many shops. */
export interface ShopsSkin {
  kind: 'shops';
  module: number;
  /** piers and lintel */
  pier: Hex;
  finish?: Finish;
  /** pier width (m, default 0.45) and the opening's height above the floor (default 2.9) */
  pierW?: number;
  openH?: number;
  /** shutter colours (by hash) and the share of openings shut (default 0.3) or glazed (default 0.15) */
  shutters?: Hex[];
  closed?: number;
  glazed?: number;
  /** the inside of an open shop (default a dark warm grey) */
  inside?: Hex;
  /** with the shop gate models (Quality.shopGates): their kind (src/data/worldEdits.ts SHOP_GATES; none: the
   *  building's by its seed, as the city's shops'), in place of the drawn shutters */
  gates?: number;
}

/** Ribbon windows: a continuous glass band per floor between solid spandrels. */
export interface RibbonSkin {
  kind: 'ribbon';
  band: Hex;
  finish?: Finish;
  /** glass band height and its sill above the floor (m) */
  glassH: number;
  sill: number;
  module: number;
  mullion: Hex;
  glass: Glass;
  /** the band projects this far beyond the glass (m) */
  bandD?: number;
}

/** Exposed structural grid: columns and slab edges stand proud of a recessed infill. */
export interface FrameSkin {
  kind: 'frame';
  frame: Hex;
  finish?: Finish;
  /** column every `colEvery` modules (default 1) */
  module: number;
  colEvery?: number;
  colW: number;
  colD: number;
  /** slab edge band height and projection (m) */
  slabH: number;
  slabD: number;
  /** the infill stands this far behind the frame (m); deep for open floors of an unfinished building */
  recess?: number;
  infill: CurtainSkin | PunchedSkin | RibbonSkin | SolidSkin;
}

/** Blank wall or cladding (panel joints drawn when `panel` is given). */
export interface SolidSkin {
  kind: 'solid';
  wall: Hex;
  finish?: Finish;
  panel?: [number, number];
  joint?: Hex;
}

/** Concrete diagrid (One Airport Square): thick slab edges on V and inverted-V struts at the perimeter, glass set
 *  back behind them. `lean` tilts the struts outwards per floor (for floors that step out, see Tier.inset). */
export interface DiagridSkin {
  kind: 'diagrid';
  colour: Hex;
  finish?: Finish;
  /** strut feet spacing along the slab edge (m) */
  module: number;
  slabH: number;
  /** slab projection beyond the outline (m) */
  slabD: number;
  /** strut section (m) */
  strut: number;
  /** glass setback behind the outline (m) */
  recess: number;
  lean?: number;
  infill: CurtainSkin;
}

/** Random panel mosaic (Ibis Styles): vertical cells in a palette of greys, with staggered punched windows. */
export interface MosaicSkin {
  kind: 'mosaic';
  /** cell width (m) and cells per floor height; `stagger` offsets every other column by half a cell */
  module: number;
  rows?: number;
  stagger?: boolean;
  colours: Hex[];
  finish?: Finish;
  windows?: {
    /** one window every `every` cells, staggered floor to floor when `stagger` */
    every: number;
    stagger?: boolean;
    w: number;
    h: number;
    sill: number;
    frame: Hex;
    glass: Glass;
  };
}

/** Open structure (fuel canopies, car-park shades, pavilions): columns at the module and a fascia band, no walls;
 *  the roof gets an underside. */
export interface OpenSkin {
  kind: 'open';
  module: number;
  colW: number;
  colour: Hex;
  /** fascia band at the top: height (m) and colour, with an optional stripe across its middle */
  fascia: number;
  fasciaColour: Hex;
  stripe?: Hex;
}

export type Skin = CurtainSkin | PunchedSkin | RibbonSkin | FrameSkin | SolidSkin | DiagridSkin | MosaicSkin | OpenSkin | ShopsSkin;

/** First rule whose side and floor range match wins; floors are [first, last] inclusive, 0 = ground. */
export interface SkinRule { sides?: Side; floors?: [number, number]; skin: Skin }

export interface Balconies {
  sides?: Side;
  floors?: [number, number];
  /** one balcony per `every` modules, `w` modules wide (default 1 and 1) */
  every?: number;
  w?: number;
  depth: number;
  slab: Hex;
  /** glass panels, steel bars (balusters every 0.25 m), a lattice of crossed flats (the decorative railings of Accra's
   *  1960s to 80s blocks), or a solid upstand */
  rail: 'glass' | 'bars' | 'lattice' | 'solid';
  railColour: Hex;
  /** rounded outer corners (m, at most the depth): the curved balconies of 1960s and 70s blocks */
  round?: number;
}

export interface Tier {
  /** floors [first, last] inclusive */
  floors: [number, number];
  /** inset of the outline (m); negative cantilevers out */
  inset?: number;
  /** move the whole outline out from one side by `d` metres (floors that step out to one side: a leaning slab) */
  shift?: { side: Side; d: number };
  /** cut the outline back from one side by `d` metres (terraced slabs: each floor shorter than the one below); the
   *  exposed strip of the floor below becomes a terrace with a planted deck and a glass rail */
  cut?: { side: Side; d: number; deck?: Hex; rail?: Hex };
  /** corner radius for this tier's outline (m) */
  round?: number;
  skin?: SkinRule[];
  /** projecting slab or canopy around the tier's top: projection (m), thickness, colour */
  cap?: { d: number; h?: number; colour: Hex };
}

export interface PlantRoom {
  /** box size (m) and offset from the roof centre along the footprint's main axes */
  w: number;
  d: number;
  h: number;
  at?: [number, number];
  colour?: Hex;
  /** louvred screen instead of a solid box */
  screen?: boolean;
}

export interface RoofSpec {
  /** a flared roof canopy over the top floor: overhang beyond the outline, thickness, upturn of the outer edge (m) */
  canopy?: { overhang: number; t?: number; rise?: number; colour: Hex; h?: number };
  parapet?: number;
  coping?: Hex;
  deck?: Hex;
  plant?: PlantRoom[];
  /** a screen or crown rising above the roof on the outline (inset m), with its own skin */
  crown?: { h: number; inset?: number; skin: Skin };
  mast?: { h: number; at?: [number, number] };
  /** solar panels in rows across the roof (as the satellite shows them): rows x columns of 1.0 x 1.7 m panels, tilted */
  solar?: { rows: number; cols: number; tilt?: number };
  /** telecom masts along the roof edge: count, height (m), with panel antennas near the top */
  antennas?: { n: number; h: number };
  /** a steel sail canopy over a corner (Stanbic Heights): a slatted kite-shaped frame rising towards its tip, which
   *  reaches `out` beyond the facade of `side`; `w` across, `d` back over the roof, heights above the roof at the back
   *  (`h`) and at the tip (`h + rise`), with an inclined mast */
  sail?: { side: Side; at?: number; w: number; d: number; out: number; h: number; rise: number; colour?: Hex };
  helipad?: boolean;
  /** a hipped roof over the outline's oriented bounding rectangle instead of the flat deck and parapet (rectangular
   *  blocks): rise over run, eaves overhang (m, default 0.6), colour and material */
  hip?: { pitch: number; overhang?: number; colour: Hex; finish?: 'tile' | 'metal' | 'ribbed' };
  /** a barrel vault over the outline's oriented bounding rectangle (warehouses, market halls, workshops): its rise
   *  above the wall top (m), running along the longer side (or across, `across`), the arched ends walled in */
  vault?: { rise: number; colour: Hex; finish?: 'tile' | 'metal' | 'ribbed'; across?: boolean; overhang?: number;
    /** several vaults side by side (n > 1): the bays split the longer side and each vault runs across it (with
     *  `across`, the bays split the shorter side and the vaults run the long way) */
    n?: number };
  /** a row of `n` gabled bays over the oriented bounding rectangle (folded-plate and sawtooth roofs, a row of sheds
   *  under one outline): the bays split the longer side, each ridge running across it (or along it, `along`) */
  gables?: { n: number; pitch: number; colour: Hex; finish?: 'tile' | 'metal' | 'ribbed'; along?: boolean; overhang?: number;
    /** the gable end triangles clad in sheet of this colour (default: the wall's render) */
    ends?: Hex };
}

export interface Canopy {
  sides?: Side;
  /** centre along the run (0..1), width (m; default the whole run), projection, underside height, thickness */
  at?: number;
  w?: number;
  depth: number;
  h: number;
  t?: number;
  colour: Hex;
  /** two posts at the front corners */
  posts?: boolean;
  /** an awning: the front edge this much lower than the wall edge (m), with a valance along the front */
  slope?: number;
  /** awnings in pieces of `piece` metres (default 3.2) with small gaps, each in one of these colours (by hash) */
  colours?: Hex[];
  piece?: number;
  /** sheet or fabric instead of the default cladding panel */
  finish?: 'sheet' | 'fabric';
}

/** Arcade or portico in front of the ground floors: columns on a line `depth` out from the facade, a lintel, round
 *  arches between the columns when `arch`. */
export interface Arcade {
  sides?: Side;
  /** centre along the run (0..1) and width (m); default the whole run */
  at?: number;
  w?: number;
  /** storeys it spans (default 2) */
  floors?: number;
  module: number;
  depth: number;
  colW: number;
  colour: Hex;
  arch?: boolean;
}

/** An extra volume: a tower on a podium, a glass block against a slab, a wing. Outline: a rectangle in the footprint's
 *  main-axis frame (centre offset along and across the main axis from the centroid, then size along and across), or
 *  the footprint inset by `inset`. Floors as for tiers; its own skin and roof. */
export interface Part {
  /** a block against a side: `at` 0..1 along that side counter-clockwise (south face: west to east; east face: south
   *  to north; north face: east to west; west face: north to south), width along it, depth inwards, `out` beyond it */
  anchor?: { side: Side; at: number; w: number; d: number; out?: number };
  rect?: [number, number, number, number];
  inset?: number;
  round?: number;
  floors: [number, number];
  /** the part's own storey height (default: the building's), counted from building floor `base` (default: the part's
   *  first floor), so stacked parts share one ladder */
  floorH?: number;
  base?: number;
  skin?: SkinRule[];
  roof?: RoofSpec;
  balconies?: Balconies[];
}

/** A raised terrace in front of the building (sites on a slope): stone retaining wall up to the ground floor,
 *  paved top, railing. */
export interface Terrace {
  sides?: Side;
  /** how far it reaches out from the facade (m) */
  d: number;
  wall?: Hex;
  rail?: Hex;
}

export interface GroundSpec {
  terrace?: Terrace[];
  arcade?: Arcade[];
  /** ground storey skin (default: lobby glazing in the building's mullion colour) */
  skin?: SkinRule[];
  canopies?: Canopy[];
  /** colonnade: the ground floor is set back by `inset` behind columns on the outline */
  colonnade?: { inset: number; module: number; colW: number; colour: Hex };
}

export interface HeroSpec {
  /** pack id: w<way>, r<relation>, p<building:part> or ob<Open Buildings key> */
  id: string;
  name?: string;
  /** drawn by nobody: a duplicate or sliver footprint covered by another authored building */
  skip?: boolean;
  /** drawn by the procedural kernel with these settings instead of the authored generator */
  procedural?: ProceduralOverride;
  /** walls along edges shared with a neighbour (the pack's party bits) are drawn blank; false keeps their openings */
  party?: boolean;
  /** where it was looked at (look-only links) */
  look?: string[];
  note?: string;
  /** storeys above ground, ground floor included */
  floors: number;
  /** typical and ground storey heights (m); defaults 3.6 and 4.5 */
  floorH?: number;
  groundH?: number;
  /** plinth above the lowest ground point (m), and what its wall is made of */
  plinth?: number;
  plinthWall?: { colour: Hex; finish?: Finish };
  /** tower cranes on a building site: offset east and north of the footprint centroid (m), mast height, jib length,
   *  jib heading (degrees clockwise from north) */
  cranes?: { at: [number, number]; h: number; jib: number; heading: number; colour?: Hex }[];
  /** vertical blades or sign panels standing off a facade: side, centre along it (0..1), floors, width, projection */
  blades?: { side: Side; at: number; floors: [number, number]; w: number; d: number; colour: Hex }[];
  /** corner radius for the whole outline (m) */
  round?: number;
  skin: SkinRule[];
  tiers?: Tier[];
  parts?: Part[];
  balconies?: Balconies[];
  ground?: GroundSpec;
  roof?: RoofSpec;
}

/** For buildings the procedural shell already does well (pitched-roof villas, compounds): the reference sets the roof
 *  shape and pitch, the roof and wall colours and materials and the height, and the procedural kernel builds it
 *  (straight-skeleton roof, shader facade). The spec's `floors` and `floorH` give the height. */
export interface ProceduralOverride {
  /** 'secret', 'secretGable': a sheet roof hidden behind a parapet (Quality.secretRoofs) */
  roof?: 'hip' | 'gable' | 'flat' | 'skillion' | 'secret' | 'secretGable';
  /** a flat or secret roof's parapet height (m) */
  parapet?: number;
  /** a parapet's coping (drawn with the roof parts, Quality.roofParts) */
  coping?: boolean;
  /** a secret roof's back corner left open for the water tanks */
  tankDeck?: boolean;
  /** rise over run (default 0.5 for tile, 0.27 for sheet) */
  pitch?: number;
  /** eaves overhang (m; default 0.55 for tile, 0.4 for sheet): the deep eaves of Accra's old shophouses are 0.8 to 1.2 */
  overhang?: number;
  roofMat?: 'sheet' | 'tile' | 'concrete';
  /** what the pitched roof is made of (src/gen/typology.ts RK names) and its age (0 to 1): Quality.roofKit */
  roofKind?: 'zinc' | 'ibr' | 'step' | 'seam' | 'stone' | 'clay' | 'shingle' | 'asbestos' | 'thatch';
  roofAge?: number;
  roofColour?: Hex;
  wall?: Hex;
  wallMat?: 'render' | 'block' | 'glass' | 'metal' | 'concrete';
  /** its concrete's look (walls of concrete, a flat roof's slab) and the id its default is drawn from:
   *  src/gen/buildingConcrete.ts */
  surfaceLook?: SurfaceLook;
  concId?: string;
  /** the kernel draws only the roof (its straight skeleton fits any plan, courtyards too) and the spec's skin the walls
   *  below it: authored facades under pitched roofs on L, T and U plans */
  roofOnly?: boolean;
}

export interface HeroArea {
  id: string;
  name: string;
  /** local metres: x0, y0, x1, y1 */
  bounds: [number, number, number, number];
  specs: HeroSpec[];
}
