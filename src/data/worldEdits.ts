// World edits made in the editor (src/editor): settings of the sky, the ground, the water and street life, per-block
// building and plant edits, and hand-built models moved or hidden. The shared copy is public/edits/world.json (in the
// repository); on the dev server the editor saves straight into it (tools/vite.world.ts, POST /__world), on a static
// build it keeps them in this browser and offers the file to download. Read at start, before any chunk generates, so
// the workers build edited blocks as edited from the first frame (the city edits, structures, named areas and road
// surfaces, keep their own file: src/roads/edits.ts).
//
// Buildings are named the way the authored specs name them: an OSM building by its id ("w123", "r45"), an Open
// Buildings footprint by its centroid ("ob@x,y", metres, one decimal), matched within 3 m. A plant is named by its
// quantised place in its chunk ("qx,qy", the pack's 12-bit steps), which is what its yaw and tone are hashed from.
// Roads drawn in the editor are kept whole, as Clay's road entities (src/roads/drawn.ts).
import { lay, Laying, LISTS, packed, prefabCore, type CopyRec, type ListId, type PrefabRec } from '../prefab/lay';
import type { ShakesRec } from '../camera/shakeKinds';
import { EditFile, noAsk, NotSaved, type AskClash } from './editFile';
import type { TriggerRec } from '../game/kit/areas';
import type { SeaObj, WaveStyle } from '../sea/objects';
import type { BridgeDef } from '../bridges/types';
import { withBase } from '../bridges/road';
import type { PathEdits } from '../traffic/pathEdits';
import type { WallOptEdit } from '../gen/wallStyles';
import type { DrawnRoad } from '../roads/drawn';
import type { SculptLayerRec } from '../gen/sculpt';
import type { PaintLayerRec } from '../gen/groundPaint';
import type { PowerLinePlace } from '../render/powerLines';
import type { SubstationPlace } from '../render/grid/city';
import type { TunnelPlace } from '../render/tunnels';
import type { TextLabel } from '../ui/labels';
import type { LightDoc, WorldLights } from '../render/lights/doc';
export type { WorldLights };
import type { BalconyEdit } from '../gen/balconies';
import type { SurfaceLook } from '../surface/look';
import type { PorchEdit } from '../gen/porches';
import type { CarportEdit } from '../gen/carports';
import type { PlacedCar } from './cars';
import type { PlacedPerson, WalkPath } from './people';
import type { WaterFeatureRec } from './waterFeatures';
import type { OwnTree } from '../veg/own';
import type { RiverRec } from './rivers';
import type { FuelEdit } from '../fuel/types';
import type { GrassPatchRec, GrassRec, GrassRoadRec } from '../grass/settings';
import type { SandKindRec, SandPatchRec } from '../shore/settings';
import type { BeachRec, TrackRec, WrackRec } from '../shore/lines';
import type { PrintShapeRec } from '../shore/prints';
import type { SplashPointRec } from '../shore/splash';
import type { BoatSet, HullHoleRec } from '../shore/boats';
import { ofProject, project } from './project';
import { SERVED } from '../core/served';

/** a building's edit: only what changed */
export interface BuildingEdit {
  hidden?: boolean;
  /** floors above ground (the generator's own count otherwise) */
  floors?: number;
  /** storey height, metres */
  floorH?: number;
  /** roof shape: 'flat' | 'hip' | 'gable' | 'skillion' | 'secret' | 'secretGable' (a sheet roof hidden behind a parapet;
   *  the generator's choice otherwise) */
  roof?: string;
  /** a flat or secret roof's parapet height, m (the generator's otherwise) */
  parapet?: number;
  /** a parapet's coping, on or off (the generator's otherwise) */
  coping?: boolean;
  /** a secret roof's back corner left open for the water tanks, or not (the generator's otherwise) */
  tankDeck?: boolean;
  /** the yard's plants (src/gen/yardPlants.ts): on or off (the preset's share otherwise), how many (0 to 2 times the
   *  preset's), which kinds (YARD_KINDS bits; all otherwise), and a garden or not (the house's own hash otherwise) */
  yardPlants?: boolean;
  yardDensity?: number;
  yardKinds?: number;
  yardGarden?: boolean;
  /** roof material: 'sheet' | 'tile' | 'concrete' */
  roofMat?: string;
  /** '#rrggbb' */
  roofColour?: string;
  /** what a pitched roof is made of (Quality.roofKit; src/gen/typology.ts RK): 'zinc' | 'ibr' | 'step' | 'seam' | 'stone' |
   *  'clay' | 'shingle' | 'asbestos' (the generator's choice otherwise) | 'thatch' (never the generator's: a hip where the
   *  roof was flat, steeper and with a deeper eave whatever it was) */
  roofKind?: string;
  /** the roof's age, 0 new to 1 old: rust, fading, algae, dust (the generator's otherwise) */
  roofAge?: number;
  wallColour?: string;
  /** wall material: 'render' | 'block' | 'concrete' | 'glass' | 'metal' */
  wallMat?: string;
  /** its concrete's look, only what was set (concrete walls, a flat roof's slab: src/gen/buildingConcrete.ts) */
  surfaceLook?: SurfaceLook;
  /** moved by (dx, dy) metres and turned by `turn` radians (counter-clockwise) about its centroid */
  dx?: number;
  dy?: number;
  turn?: number;
  /** stretched about its centroid along its own axes (east-west and north-south as it stood: the gizmo's x and z),
   *  and its height times `sh` */
  sx?: number;
  sz?: number;
  sh?: number;
  /** its outline reshaped in the editor (Kobina, 12 Dec 2026): its rings, the outer first (counter-clockwise), then any
   *  courtyards (clockwise), each flat x, y pairs in metres about the building's area centroid as the data has it, in
   *  the frame it stood in (dx, dy, turn and the stretch apply on top). None: the data's outline */
  shape?: number[][];
  /** its shops' gates (SHOP_GATES index; none: each bay's own by its hash), and how many of its bays stand open
   *  (0 all shut .. 1 all open; none: as the hash has them) */
  shopGate?: number;
  shopOpen?: number;
  /** what its shops sell (an index of SHOP_KINDS, src/render/shopStock.ts; none: each bay its own) and how full their
   *  shelves are (0 .. 1; none: the building's own) */
  shopSells?: number;
  shopStock?: number;
  /** its openings (src/gen/openings.ts; none of a field: the generator's): the era its parts are drawn from (0 colonial,
   *  1 1960s-80s, 2 the storey house, 3 contemporary) */
  era?: number;
  /** the front door: kind (openings.ts DOOR key), its colour ('#rrggbb'), its age (0 new .. 1 old), the wall it is in
   *  ('front' | 'back' | 'left' | 'right') and where along it (0 first bay .. 1 last), a grille gate hung outside it, a
   *  fanlight over it */
  door?: { kind?: string; colour?: string; age?: number; wall?: string; at?: number; grille?: boolean; fanlight?: boolean };
  /** the windows: kind (WIN key), glass (TINT key), frame colour, sill (SILL key), hood (HOOD key) */
  windows?: { kind?: string; glass?: string; frame?: string; sill?: string; hood?: string };
  /** the burglar bars: pattern (BARS key; 'none' none), on which floors (0 none, 1 the ground floor, 2 all), colour */
  bars?: { pattern?: string; floors?: number; colour?: string };
  /** its balconies (src/gen/balconies.ts BalconyEdit; none of a field: the generator's) */
  balcony?: BalconyEdit;
  /** its porch at the front door (src/gen/porches.ts PorchEdit; none of a field: the generator's) */
  porch?: PorchEdit;
  /** its carport inside the gate (src/gen/carports.ts) */
  carport?: CarportEdit;
  /** its satellite dishes (Quality.aerials, src/gen/aerials.ts): how many (0 none; unset: by the rates) */
  aerials?: number;
  /** its Yagi for the terrestrial channels: on or off (unset: by the rates) */
  yagi?: boolean;
  /** its small dishes' turn off the wall's outward way (deg, -55..55, + to the left) and tilt up (deg, 0..40) (unset:
   *  each at random) */
  dishYaw?: number;
  dishTilt?: number;
}

/** an asset placed in the editor (Clay's asset library: a procedural prop, a model of its folder, a model imported in
 *  the editor), drawn instanced (src/render/placedAssets.ts) */
export interface AssetPlace {
  id: string;
  /** the library's id of what stands there */
  asset: string;
  name?: string;
  /** local metres; `dz` above the ground; the turn about the vertical (radians); the stretch along its own axes */
  x: number; y: number; dz: number; turn: number; scale: [number, number, number];
  /** the model's raw units (Clay's "fit to world scale" off) */
  fit?: false;
  /** the height (m) of the model's own origin, which then stands there instead of its lowest point on the ground plus
   *  `dz` (a piece of the city exported as GLB and imported back: src/editor/exportGlb.ts) */
  abs?: number;
  /** a placeholder: it stands in for a hand-built model (`landmark:<id>`: the model stands, turns and scales with it
   *  and the placeholder is not drawn) or a custom model of the library (drawn in its place) */
  model?: string;
  /** '#rrggbb': the paint of a kit model's painted parts (src/render/kit), its own otherwise */
  colour?: string;
  /** afloat: it rides the swell (a kit model; `abs` is then its waterline's height) */
  float?: boolean;
  /** false: a thing that floats (src/render/assetGeo.ts canFloat) lies on the ground under the water instead (a canoe
   *  sunk on the sea bed); otherwise, placed over water, it floats at the water's level less its draft, plus `dz` */
  buoyant?: false;
  /** made by an aquatic zone (its id): the zone's row owns it, and lays it out again when it changes */
  zone?: string;
  hidden?: boolean;
  /** the project's scripts on it (src/script) */
  scripts?: { file: string; name?: string; props?: Record<string, number | string | boolean> }[];
  /** an advert stand's (src/render/gameProps.ts, src/render/ads/stands.ts): its faces' pictures by id
   *  (src/render/ads/catalogue.ts; front, back, third), its face's width, height and clearance (m; 0 or none: its
   *  kind's own), 1: the picture stretched to the face (else cropped), the pole's thickness (x his) */
  ad?: { pics?: string[]; w?: number; h?: number; clear?: number; fit?: 1; pole?: number };
  /** a dumpster's, a home bin's, a drum bin's or a refuse heap's: what is in and about it that is not as it comes */
  waste?: WasteSet;
  /** a telecom mast's: what of it is not as it comes */
  mast?: MastSet;
  /** a market stand's, booth's or umbrella's: what of it is not its recipe's own (its first colour is `colour`) */
  trade?: TradeSet;
  /** a boat's (src/shore/boats.ts): her load, age, engine and the water in her, where not as she comes */
  boat?: BoatSet;
  /** what this copy changes of the lights its model carries, by the light's id (src/render/lights/doc.ts) */
  lights?: LightChanges;
}
/** scripts on what is no placed model (src/script/run.ts): which, and of the thing its name, what it is and where, for a game that does not know it by its key */
export interface Hook { on: NonNullable<AssetPlace['scripts']>; name?: string; kind?: string; at?: [number, number] }
export type LightChanges = Record<string, Partial<LightDoc>>;

/** a selling point (src/render/trade.ts, tools/trade): its second and third colours (none: its kind's, by its seed), how much
 *  is left on it (0 to 1, 1 full), its age (0 new to 1 worn), open all night, how cold its drinks and sachets are (0 warm, 1
 *  cool, 2 cold, 3 iced; none: by its seed) */
export interface TradeSet { b?: string; c?: string; stock?: number; age?: number; open?: boolean; chill?: number }

/** a telecom mast (src/render/masts.ts): its steel's paint (none: as the model; 'colour' its `colour`), its age (0 new to
 *  1 rusted), and its guy wires, fenced compound and red lamp, each there unless false */
export interface MastSet { paint?: 'bands' | 'colour'; age?: number; guys?: boolean; yard?: boolean; lamp?: boolean }

/** the trash in a dumpster or bin, the trash round it (and that behind it instead of before its front), its flies and its
 *  roaches, each on or off; only what is not as the thing comes (src/render/gameProps.ts) */
export interface WasteSet { trash?: boolean; litter?: boolean; behind?: boolean; flies?: boolean; roaches?: boolean }

/** one of the city's own dumpsters, home bins, drums or heaps changed in the editor (src/editor/modules/cityBins.tsx;
 *  Kobina, 18 Dec 2026: "i want to be able to edit ones not placed by me. i also want to be able delete anyone"): taken
 *  out, moved (local metres), turned (degrees clockwise from north, the way its front looks), lifted (m), its paint, its
 *  size (1 its own), what is in and about it */
export interface BinEdit { hidden?: boolean; x?: number; y?: number; hd?: number; lift?: number; colour?: string; size?: number; waste?: WasteSet }

/** one of the city's own selling points changed in the editor (src/editor/modules/cityStands.tsx): as BinEdit, with another
 *  recipe in its place (tools/trade), and its second and third colour, goods, age and hours */
export interface StandEdit { hidden?: boolean; x?: number; y?: number; hd?: number; lift?: number; size?: number; recipe?: string; colour?: string; trade?: TradeSet }

/** a model imported in the editor, kept with the world: public/edits/assets/<file> */
export interface AssetFile { id: string; name: string; file: string; bytes: number;
  /** which copy of it this is (in its address, so a browser's cache never gives an older one) */
  v?: string;
  /** where on a drive it came from: the folder that was opened, the path in it, and the file's own date (ms) and size then */
  from?: { drive: string; path: string; at: number; size: number };
  /** it follows the file on the drive (Link): `file` is then the last good copy of it. Not said: Embed, the project's own */
  link?: true }

/** a building placed in the editor (Clay's Place Building): a footprint the game's generators build like any other
 *  (src/gen/placedBuildings.ts), or, with `model`, a hand-built model or an asset standing there instead */
export interface BuildingPlace {
  id: string;
  /** what it was placed as (Clay's categories and the game's), its name */
  category: string;
  name?: string;
  /** centre (local metres), footprint width (along its x) and depth, turn (radians, counter-clockwise) */
  x: number; y: number; w: number; d: number; turn: number;
  floors: number;
  floorH?: number;
  /** the generator's type (src/gen/typology.ts TYP) and district (CTX) */
  typ: number;
  ctx?: number;
  roof?: string;
  /** 'sheet' | 'tile' | 'concrete' (a building of the city's) | 'thatch' (its Surface there: BuildingEdit.roofKind), and
   *  how old the thatch is, 0 new to 1 old (its own otherwise) */
  roofMat?: string; roofAge?: number;
  roofColour?: string; wallColour?: string; wallMat?: string;
  /** its concrete's look (BuildingEdit.surfaceLook) */
  surfaceLook?: SurfaceLook;
  hidden?: boolean;
  /** the hand-built model or asset drawn in its place ('landmark:<id>' or 'asset:<id>'): it follows this placement */
  model?: string;
  /** made by a settlement (its id): the settlement's row owns it, and makes it again when it changes */
  settlement?: string;
  /** its outline reshaped in the editor (src/editor/modules/buildingShape.tsx): its rings, the outer first
   *  (counter-clockwise), then any courtyards (clockwise), flat x, y pairs in metres about (x, y) along its own axes
   *  (turned by `turn`); w and d are then its box. None: its w × d rectangle */
  shape?: number[][];
}

/** the fallen and falling leaves under a plant, or under each of a planted area's (src/veg/fallen.ts: what each starts
 *  at): none of it, no leaves. `ground` 0..1 how much of the ground they cover; `fall` how many come down a minute;
 *  `spread` how far out they lie (of the crown's radius); `pile` the height of a heap at the trunk (m); `green`, `dry`
 *  and `rot` 0..1 the share fallen green, dried out, rotting; `vary` 0..1 how far each plant's amounts
 *  differ from these, by its own hash; `leaf` whose leaves (LEAF_KINDS; none: the plant's own) */
export interface PlantLeaves { /** none, where trees have them by default (Quality.leafTrees) */ off?: boolean; ground?: number; fall?: number; spread?: number; pile?: number; green?: number; dry?: number; rot?: number; vary?: number; leaf?: number }

/** a plant placed or changed by hand: local metres, and the pack's classes */
export interface PlantEdit {
  /** what it stands for: "qx,qy" of the pack's plant it replaces (moved or changed), or the id of one placed by hand */
  id?: string;
  x: number;
  y: number;
  /** species index (src/veg/species.ts VEG_SPECIES) */
  sp: number;
  /** size class 0-31 (scale = VEG_S0 * 1.1^k) */
  k: number;
  /** width class 0-7, height class 0-3, tone 0-7 */
  w?: number;
  h?: number;
  tone?: number;
  /** its trunk's bend, 0-15 steps of src/veg/species.ts VEG_BEND_STEP degrees (none: its species' own), and the way it
   *  faces and bends (degrees from east, anticlockwise as seen from above; none: its own from where it stands) */
  bend?: number;
  yaw?: number;
  /** a shrub's kind (src/veg/shrubs.ts SHRUB_KINDS; none: one its place gives) */
  kind?: number;
  /** a tree's own kind (src/veg/eden.gen.ts VEG_TREE_KINDS id, or `own:<id>`, one of world.json `trees`): none, dealt by its species */
  tree?: string;
  leaves?: PlantLeaves;
}

export interface BlockEdits {
  /** buildings placed in the editor whose middle is in this block */
  placed?: BuildingPlace[];
  /** the block's name, given in the editor (the nearest place's otherwise) */
  label?: string;
  /** locked: it cannot be isolated, and nothing in it is edited */
  locked?: boolean;
  buildings?: Record<string, BuildingEdit>;
  plants?: {
    /** "qx,qy" of the pack's plants taken out (a moved plant is taken out and added again) */
    removed?: string[];
    added?: PlantEdit[];
    /** the planted areas drawn in the editor over this block, scattered by the generation workers */
    areas?: VegArea[];
  };
  /** compound walls (src/gen/walls.ts): the city's changed, by their index among the block's walls in the pack (the
   *  generation workers' key while the data is the same), and walls drawn in the editor */
  walls?: { edits?: Record<string, WallEdit>; added?: WallLine[] };
  /** compound gates (src/render/gates.ts): the city's changed, by their index among the block's gates in the wall pack,
   *  and gates placed in the editor */
  gates?: { edits?: Record<string, GateEdit>; added?: GatePlace[] };
  /** road kerbs (src/gen/roads.ts): the city's changed, by their index among the block's road lines in the road pack,
   *  and kerbs drawn in the editor */
  kerbs?: { edits?: Record<string, KerbEdit>; added?: KerbLine[] };
  /** road drains (src/gen/roads.ts): the city's changed, by their index among the block's road lines in the road pack,
   *  and road drains the editor made of the city's (merged or broken apart: built as the city's are). New drains are
   *  drawn as world.json `drains` */
  drains?: { edits?: Record<string, CityDrainEdit>; added?: CityDrainLine[] };
  /** the city's street furniture (street lights, signs, bus stops, billboards, kiosks...: the road pack's) moved,
   *  turned, changed or taken out, by its index among the block's furniture in the road pack */
  furniture?: Record<string, FurnEdit>;
  /** road surfaces (src/gen/roads.ts): the city's pavements, medians, carriageways, shoulders, footpaths, dirt grounds
   *  and paved areas changed, by their index among the block's surfaces in the road pack, and surfaces drawn in the
   *  editor (kept in the block of their first point) */
  surfaces?: { edits?: Record<string, SurfEdit>; added?: SurfArea[] };
  /** dropped kerbs placed in the editor (src/gen/drops.ts), kept in the block they stand in */
  drops?: DropKerb[];
  /** road markings (src/gen/roads.ts, src/gen/markings.ts): the city's changed, by their index among the block's road
   *  lines in the road pack, and markings drawn in the editor (kept in the block of their first point) */
  markings?: { edits?: Record<string, MarkingEdit>; added?: MarkingLine[] };
}

/** how a road marking is painted (src/gen/markings.ts MARK_STYLES): a solid line, centre dashes (3 m in 9 m), lane
 *  dashes (3 m in 12 m), dashes of its own lengths, a double solid line, dashed beside solid (the dashes on the line's
 *  left) and solid beside dashed, an edge line, a stop line, a zebra crossing, give-way triangles, a hatched area (a
 *  closed outline) or an arrow */
export type MarkStyle = 'solid' | 'dash' | 'laneDash' | 'customDash' | 'double' | 'dashSolid' | 'solidDash' | 'edge' | 'stop' | 'zebra' | 'giveWay' | 'hatch' | 'arrow';
/** a road marking of the city changed in the editor: taken out, its line (`pts`, local metres), its style, colour (0
 *  white, 1 yellow), width (m: the whole marking's, a double line's two lines and the gap between; a hatched area's
 *  stripes'), wear (0 fresh .. 1 worn), its dash and gap (m, custom dashes) and an arrow's type (1..6: ARROW_TYPES); none
 *  of them: as the city has it */
export interface MarkingEdit { hidden?: boolean; pts?: [number, number][]; style?: MarkStyle; colour?: 0 | 1; width?: number; wear?: number; dash?: number; gap?: number; arrow?: number }
/** a road marking drawn in the editor (local metres; `closed`: round back to its first point, a hatched area's outline),
 *  in the look a city marking's edit gives (none: the style's own width, fresh white paint) */
export interface MarkingLine { id: string; pts: [number, number][]; gaps?: LineGaps; style: MarkStyle; colour?: 0 | 1; width?: number; wear?: number; dash?: number; gap?: number;
  arrow?: number; closed?: boolean; hidden?: boolean; name?: string }

/** a paved surface's design (the road shader's block paving: src/render/roadMaterial.ts): pattern (PAVE_PATTERNS),
 *  colour scheme (PAVE_SCHEMES), tone 0..1, and the laying direction (degrees from east, anticlockwise; none: along
 *  its edges, or for a square its main axis) */
export interface PaveLook { pattern: number; scheme: number; tone: number; angle?: number }
export const PAVE_PATTERNS = ['Herringbone', 'Zig-zag (uni)', 'Stretcher bond', 'Herringbone 45°', 'Basketweave', 'Square slabs', 'Stack bond'] as const;
export const PAVE_SCHEMES = ['Grey', 'Faded terracotta', 'Grey, red bands', 'Grey and charcoal', 'Red and grey squares', 'Grey and ochre', 'Charcoal',
  'Yellow and grey', 'Red, yellow and grey', 'Buff'] as const;
/** a surface of the city changed in the editor: taken out (the ground shows), its outline (`rings`: the outer ring then
 *  its holes, local metres), its material (a road texture layer: SURFACE_MATS) and its paving */
export interface SurfEdit { hidden?: boolean; rings?: [number, number][][]; mat?: number; pave?: PaveLook }
/** a surface drawn in the editor: flat (at the roads' level) or `raised` (a pavement, a kerb's height up, its edges
 *  faced); it cuts the city's surfaces under it away unless `keep` */
export interface SurfArea { id: string; rings: [number, number][][]; mat: number; raised?: boolean; pave?: PaveLook; keep?: boolean; hidden?: boolean; name?: string;
  /** what of the city's it stands for, when it was made of the city's surfaces (merged): 4 a median (at a median's
   *  height), 2 a shoulder; none: a surface at the roads' level, or a pavement when `raised` */
  sk?: number;
  /** the substation (`substations` id) it is the ground of: filed under it, it goes where that goes */
  yard?: string }
/** what a surface can be made of: [road texture layer (src/gen/roadKinds.ts L), label] */
export const SURFACE_MATS: readonly [number, string][] = [
  [0, 'Asphalt'], [1, 'Worn asphalt'], [2, 'Dusty asphalt'], [3, 'Concrete'], [4, 'Old concrete'], [8, 'Clean concrete'], [5, 'Block paving'],
  [6, 'Laterite'], [13, 'Rough laterite (stones, ruts)'], [7, 'Gravel'], [11, 'Grass'],
];

/** a dropped kerb (Kobina, 25 Oct 2026: "areas where a curb and its pavement are lowered to the level of the road"):
 *  the kerb flush with the road for `len` m about its middle (x, y: on the kerb's road face, local metres), tapering
 *  back up over `slope` m each side along the kerb (`ends`: 0 both ends, 1 only the end behind its heading, 2 only
 *  ahead); the pavement behind it ramps down to it from `depth` m back (`level`: the whole pavement that deep at the
 *  road's level, both its kerbs dropped: a crossing through a median or a narrow pavement). `hd`: degrees clockwise
 *  from north along the kerb, the road on its left. Blister paving for blind people on the lowered part (`tactile`:
 *  0 none, 1 buff, 2 red), `tw` m deep */
export interface DropKerb { id: string; x: number; y: number; hd: number; len: number; slope: number; depth: number; ends?: number; level?: boolean;
  tactile?: number; tw?: number; hidden?: boolean; name?: string }
export const DROP_DEFAULTS = { len: 1.8, slope: 1.2, depth: 1.6, tactile: 1, tw: 0.8 } as const;

/** a kerb of the city changed in the editor: taken out, or its line (`pts`, the carriageway on its left) and paint
 *  (0 bare concrete, 1 black and yellow, 2 black and white; none: as the city has it). One merged into another
 *  (src/editor/merge.ts) is deleted: `hidden` alone, as the city's walls, drains and surfaces merged are */
export interface KerbEdit { hidden?: boolean; pts?: [number, number][]; paint?: number;
  /** drain inlets through the kerb at these nodes of its line (Kobina, 10 Dec 2026: kerbs "have drain holes for water
   *  to flow down into away from the roads at selected points"; src/gen/roads.ts INLET) */
  inlets?: number[] }
/** where a line of the editor's own is broken into parts (src/gen/clip.ts Gaps): a node listed has no run on to the
 *  next (Kobina, 6 Nov 2026: one kerb, wall or drain in several parts); none: it runs through every node */
type LineGaps = number[];
/** a kerb drawn in the editor (local metres; the carriageway on the left of the line, the kerb's back on its right) */
export interface KerbLine { id: string; pts: [number, number][]; gaps?: LineGaps; paint?: number; hidden?: boolean; name?: string;
  /** drain inlets at these nodes, as KerbEdit's */
  inlets?: number[] }
export const KERB_PAINTS = ['Bare concrete', 'Black and yellow', 'Black and white'] as const;

/** a road drain of the city changed in the editor: taken out, its line (`pts`), what it is (CITY_DRAIN_KINDS by index;
 *  none: as the city has it) and its width inside (m) */
export interface CityDrainEdit { hidden?: boolean; pts?: [number, number][]; kind?: number; w?: number;
  /** a covered drain's cover a stretch at a time (between point i and i + 1 of its line): 0 as the drain's own mix, 1
   *  slabs over its walls, 2 cast over and brushed, 3 slabs between its walls (src/gen/roads.ts COVER + 1) */
  cover?: number[] }
/** a road drain the editor made of the city's (merged or broken apart), built as the city's are: its line (local
 *  metres), what it is (CITY_DRAIN_KINDS by index) and its width inside (m); kept in the block of its first point */
export interface CityDrainLine { id: string; pts: [number, number][]; gaps?: LineGaps; kind: number; w: number; hidden?: boolean; name?: string;
  /** a covered drain's cover a stretch at a time, as CityDrainEdit's */
  cover?: number[] }
export const CITY_DRAIN_KINDS = ['Open (concrete U)', 'Covered (slabs)', 'Earth ditch'] as const;

/** a piece of the city's street furniture, or one of its traffic lights or junction boards, changed in the editor:
 *  taken out, moved (local metres), turned (degrees clockwise from north, the way its face looks: a street light's arm
 *  reaches that way), and a street light's look (as a placed one's: src/data/worldEdits.ts PolePlace) */
export interface FurnEdit {
  hidden?: boolean; x?: number; y?: number; hd?: number;
  style?: 'curved' | 'angled'; heads?: 1 | 2; solar?: boolean; colour?: 'orange' | 'white';
  /** a street light's sign (Kobina, 16 Dec 2026: src/render/ads/stands.ts): its picture's id (src/render/ads/catalogue.ts),
   *  its width and height (m; none: 0.75 x 1.33) */
  sign?: { ad: string; w?: number; h?: number };
  /** a street light that works, or does not, whatever its road's share says (src/roads/look.ts RoadLook `lamps`) */
  works?: boolean;
}

/** a gate of the city changed in the editor: taken out (`fill`: its gap walled up, as a generated gate's is unless
 *  told), moved and turned (local metres; degrees clockwise from north, the way it faces out of its compound), its
 *  width (its opening, a door beside it not counted) and height (m), look (packed: src/render/kit/gateLook.ts; `style`,
 *  one of the eight old styles, in edits saved before 6 Nov 2026), paint and trim colours */
export interface GateEdit { hidden?: boolean; fill?: boolean; x?: number; y?: number; hd?: number; w?: number; h?: number; look?: number; style?: number; colour?: string; trim?: string; lamps?: boolean }
/** a gate placed in the editor: it cuts the walls it stands in (and its door beside, if it has one); `lamps`: globe
 *  lamps on its piers; `look` as a GateEdit's (`style` in those saved before 6 Nov 2026) */
export interface GatePlace { id: string; x: number; y: number; hd: number; w: number; h: number; look?: number; style?: number; colour?: string; trim?: string; piers?: boolean; lamps?: boolean; hidden?: boolean; name?: string;
  /** the substation (`substations` id) it is a gate of: filed under it, it goes where that goes */
  yard?: string }

/** shop gates (src/render/kit/shopGates.ts; Kobina's pictures, 24 Oct 2026) */
export const SHOP_GATES = ['Perforated roller grille', 'Roller shutter', 'Glass doors', 'Steel bar grille', 'Ribbed steel doors'] as const;

/** a planted area over one block (src/editor/modules/vegAreas.tsx): where it may plant (`mask`: VEG_MASK_N x
 *  VEG_MASK_N bits, 5 m cells from the block's south-west corner, rows north: inside its outline, off water, buildings
 *  and roads), the species' weights (src/veg/species.ts), plants a hectare, the size classes, its seed, and whether the
 *  plants the pipeline put there are taken out first */
export interface VegArea { id: string; mask: string; mix: number[]; density: number; k: [number, number]; seed: number; clear?: boolean; leaves?: PlantLeaves }
export const VEG_MASK_N = 100;

/** a planted area as the editor keeps it: its outline and its planting (each block it covers holds a VegArea) */
export interface VegAreaRec { id: string; name: string; ring: [number, number][]; mix: number[]; density: number; k: [number, number]; seed: number; clear?: boolean; hidden?: boolean; leaves?: PlantLeaves }

/** wall materials (pipeline plots.py MAT), and two the editor alone lays (src/gen/walls.ts: Kobina, 16 Oct 2026): a white
 *  balustrade (its height the rail's top, 1 m as a rule), and white piers with black arched railings on a white base,
 *  the Law Courts' fence (its height the piers', 2.2 m as a rule) */
export const WALL_MATS = ['White panel', 'Cement render', 'Bare block', 'Metal sheet', 'Site hoarding', 'Balustrade', 'Piers and railings', 'Staggered rough render', 'Old render with spikes', 'Jersey barrier', 'Steel guard rail', 'Metal barrier', 'Chain-link fence', 'Welded mesh fence'] as const;
/** the height a wall type is laid at when it is chosen (m), where its own differs from a wall's 2.2 m (a steel guard
 *  rail's: its beam's top) */
export const WALL_MAT_HEIGHT: Partial<Record<number, number>> = { 5: 1, 9: 2.06, 10: 0.75, 11: 1.1, 12: 1.8, 13: 2 };
/** a drawn wall's name while it has none of its own: its type's where the type is a thing of its own (Kobina, 10 Dec
 *  2026: "name jersey barriers 'jersey barriers'"), else "Wall" */
export const wallNameOf = (mat: number): string => (mat === 9 ? 'Jersey barrier' : mat === 12 || mat === 13 ? 'Fence' : 'Wall');

/** drains drawn in the editor (src/gen/drains.ts; Kobina, 16 Oct 2026: "open and closed drains; open drains can be V or
 *  U or storm drains"): an open U channel, an open V channel (concrete, or flat stones pitched in mortar), a storm drain
 *  (its sides sloping in to a flat floor, or upright walls with a coping, as the Odaw's are) and a covered drain
 *  (precast slabs over a channel, a grate every third) */
export const DRAIN_KINDS = ['u', 'v', 'storm', 'closed'] as const;
export type DrainKind = (typeof DRAIN_KINDS)[number];
export const DRAIN_LABELS: Record<DrainKind, string> = { u: 'Open U', v: 'Open V', storm: 'Storm drain', closed: 'Covered' };

/** a drain's cross-section */
export interface DrainSpec {
  kind: DrainKind;
  /** across the top, between the walls' inner faces (m) */
  w: number;
  /** from the ground down to the floor (m) */
  d: number;
  /** how far the walls rise above the ground (m): a lip, a kerb, a parapet (a covered drain's slabs) */
  h: number;
  /** a storm drain's sides slope in to a floor `base` wide (m); off: upright walls */
  taper?: boolean;
  base?: number;
  /** an open V drain lined with flat stones pitched in mortar (off: concrete) */
  stone?: boolean;
  /** water standing in it (m), and how much rubbish floats on it (0..1) */
  water?: number;
  litter?: number;
  /** a drain laid in pieces (the Odaw, pipeline stormdrains.py): `w1` and `base1` its width and floor at the line's far
   *  end, the section going from `w` and `base` to them along it (none: the same all along); `ends` its start and end,
   *  a wall across it (the default), `open` where the next piece goes on, `culvert` the dark mouth of a culvert */
  w1?: number;
  base1?: number;
  ends?: [DrainEnd, DrainEnd];
  /** a covered drain's top a stretch at a time (between point i and i + 1 of its line): 0 slabs between its walls (a
   *  drawn one's own), 1 slabs over its walls, 2 cast over and brushed, 3 slabs between its walls (src/gen/roads.ts
   *  COVER + 1), as a road drain's (CityDrainEdit) */
  cover?: number[];
}
export type DrainEnd = 'wall' | 'open' | 'culvert';

/** what each kind is laid at when it is chosen (a roadside U drain, a stone-pitched V swale, a storm drain like the
 *  Odaw's sloped channel, a slab-covered U) */
export const DRAIN_DEFAULTS: Record<DrainKind, DrainSpec> = {
  u: { kind: 'u', w: 0.6, d: 0.7, h: 0.05, water: 0.06, litter: 0.25 },
  v: { kind: 'v', w: 2.2, d: 0.55, h: 0, stone: true, water: 0, litter: 0.1 },
  storm: { kind: 'storm', w: 12, d: 3.4, h: 0.3, taper: true, base: 6, water: 0.45, litter: 0.35 },
  closed: { kind: 'closed', w: 0.6, d: 0.7, h: 0.08 },
};

/** a drain drawn in the editor along the ground through its points (local metres). `road`: one of a drawn road's own
 *  drains ("<road id>:l" or ":r"), laid along the road by the editor whenever the road changes (src/editor/modules/
 *  drains.tsx roadDrains): saved here too, so the game builds it as it builds the others */
export interface DrainLine extends DrainSpec { id: string; pts: [number, number][]; gaps?: LineGaps; name?: string; hidden?: boolean; road?: string }

/** hedges drawn in the editor (src/gen/hedges.ts; Kobina, 16 Oct 2026): the plants Accra's hedges are of. `leaf` and
 *  `dark` the foliage's sunlit and shaded colours, `flower` its flowers' (null: none), sRGB */
export const HEDGE_PLANTS: readonly { label: string; leaf: number; dark: number; flower: number | null }[] = [
  { label: 'Duranta, golden', leaf: 0xa8b83a, dark: 0x3c5214, flower: null },
  { label: 'Ficus, dark green', leaf: 0x4f7a2c, dark: 0x16300e, flower: null },
  { label: 'Ixora, red flowers', leaf: 0x3f6a2a, dark: 0x13290c, flower: 0xd8301e },
  { label: 'Bougainvillea, magenta', leaf: 0x5c8a34, dark: 0x1d3a10, flower: 0xc8247a },
  { label: 'Acalypha, copper leaf', leaf: 0x9a4a2a, dark: 0x3a160c, flower: null },
  { label: 'Hibiscus, red flowers', leaf: 0x4a7a2e, dark: 0x173210, flower: 0xc81c24 },
  { label: 'Croton, variegated', leaf: 0x8c9a2c, dark: 0x2c3a10, flower: 0xd8a020 },
];
/** a hedge's section: clipped square, rounded, or wider at its foot than its top */
export const HEDGE_SHAPES = ['Box', 'Rounded', 'Tapered'] as const;

/** a hedge drawn in the editor along the ground through its points (local metres): its height and width (m), plant
 *  (HEDGE_PLANTS) and shape (HEDGE_SHAPES), how neatly it is clipped (0 grown loose .. 1 clipped flat) and how much it
 *  is in flower (0..1); `lift`: how far over the terrain its ground is (m; a hand-built landmark's raised bank) */
export interface HedgeLine {
  id: string; pts: [number, number][]; h: number; w: number; plant: number; shape: number; trim: number; flowers: number;
  name?: string; hidden?: boolean; lift?: number;
  /** where it is broken (src/editor/paths.ts: one hedge in parts, each part built as a hedge of its own) */
  gaps?: LineGaps;
}
export const HEDGE_DEFAULT: Omit<HedgeLine, 'id' | 'pts'> = { h: 1.2, w: 0.8, plant: 0, shape: 1, trim: 0.75, flowers: 0.5 };

/** one of the city's compound walls changed in the editor; `pts`: its line moved, turned or reshaped (local metres,
 *  every point; none: as the data has it) */
/** a city wall changed in the editor; with its options (piers, spikes, a staggered wall's depth: src/gen/wallStyles.ts
 *  WallOpts) where they differ from the city's */
export interface WallEdit extends WallOptEdit { hidden?: boolean; h?: number; mat?: number; colour?: string; pts?: [number, number][];
  /** a jersey barrier's concrete (src/surface/look.ts), only what was set */ surfaceLook?: SurfaceLook }

/** a wall drawn in the editor: along the ground through its points (local metres), its height (m), material (WALL_MATS)
 *  and colour; it is kept in the block of its first point */
export interface WallLine extends WallOptEdit { id: string; pts: [number, number][]; gaps?: LineGaps; h: number; mat: number; colour?: string; hidden?: boolean; name?: string; settlement?: string;
  /** the telecom mast (`assets` id) it is the fence of: filed under it, it goes where that goes (src/editor/mastFence.ts) */
  mast?: string;
  /** the substation (`substations` id) it stands about: filed under it, it goes where that goes (src/editor/modules/substations.tsx) */
  yard?: string;
  /** its foot's height at each of its points (m, the city's datum), where it stands on something the ground is not: an
   *  embankment or a structure a landmark's model draws (Alajo's guard rails and barriers, 17 Nov 2026); absent, or not
   *  one a point, it stands on the ground */
  zs?: number[];
  /** coloured as the city's wall it was made of (merged or broken apart): its building type, colour scheme and palette
   *  (the wall pack's typ, cs, pal); none: as a drawn wall */
  look?: [number, number, number];
  /** a jersey barrier's concrete (src/surface/look.ts), only what was set */ surfaceLook?: SurfaceLook }

/** a settlement drawn in the editor (src/editor/modules/settlements.tsx): its outline, its style and the numbers its
 *  plots are laid out by; the buildings and walls it makes are in the blocks' `placed` and `walls.added`, marked with
 *  its id */
export interface SettlementRec {
  id: string; name: string; ring: [number, number][]; style: string;
  /** plot width (along the lanes) and depth (m), lane width (m), the share of plots built (0..1), floors (min, max) */
  plot: [number, number]; lane: number; built: number; floors: [number, number];
  walls: boolean; seed: number;
  /** the lanes' direction (radians from east; null: along the outline's longest side) */
  angle: number | null;
  hidden?: boolean;
}

/** a water body (an outline) or a river (a line, its width, its level falling from source to mouth), local metres */
/** a water body's look of its own (the editor's Properties, Look and Reflections): gpuocean's preset it starts from
 *  (none: its kind's look), the numbers moved from there, and the reflections switched off (absent = on) */
export interface WaterLookRec { preset?: string; params?: Record<string, number | string | boolean>; sky?: boolean; sun?: boolean; dive?: boolean;
  /** the surroundings reflected in it (absent: as the Water bodies group says) */
  env?: boolean;
  /** how much of the sky, the sun's glitter and the surroundings it reflects (absent: 1, as gpuocean has it; the
   *  surroundings' as the Water bodies group says) */
  skyAmt?: number; sunAmt?: number; envAmt?: number }
/** a water body's bed shaped in the editor (its Properties, Bed): src/gen/place/water.ts BedShape */
export interface WaterBedRec { depth: number; edge: number; falloff: number; taper: number }

export interface WaterBodyRec {
  id: string; name: string; shape: 'lake' | 'river'; pts: [number, number][];
  /** water level (m): a lake's, a river's at its source */
  level: number;
  level1?: number;
  width?: number;
  look?: string;
  hidden?: boolean;
  ocean?: WaterLookRec;
  bed?: WaterBedRec;
  /** a lake let into a project's flat floor (src/render/water/lakes.ts): its level is from the floor, and it makes its own bed */
  own?: LakeLook;
}
/** `depth` of the bed (m), `slope` how steeply it falls from the bank, `clear` how far one sees into the water (m), `waves` 0 still to 1 choppy */
export interface LakeLook { depth: number; slope: number; colour: string; clear: number; waves: number; bed: string }

/** an aquatic zone (src/editor/modules/aquatic.tsx): a fishing beach and the water off it, and what it holds */
/** a stretch of sea bed (or a lagoon's, a lake's) drawn in the editor and grown with what lives under the water: the
 *  plants on its bed and shoals of fish over it (src/editor/modules/seaLife.tsx; laid out in the place worker,
 *  src/gen/place/seaLife.ts; drawn by src/render/seaLife). Its kinds are src/render/seaLife/species.ts's */
export interface SeaLifeRec {
  id: string; name: string; ring: [number, number][];
  /** plants a 100 m² of bed under the water (sand, rock and all) */
  density: number;
  /** each plant kind's share (PLANTS' order), 0..1 each: taken relative to their sum */
  mix: number[];
  /** shoals of each fish (FISH's order), and how many fish a shoal of the first has (the others scale it by their own
   *  shoal size) */
  shoals: number[]; shoalSize: number;
  /** predators hunting a bait ball in it (wasm/accra-sea/src/life.rs `chase`) */
  chases?: number;
  seed: number; hidden?: true;
}

/** the sea life everywhere under the water, beyond the drawn areas (src/gen/place/seaAmbient.ts; the editor's Sea life
 *  group): off, its density against Quality.seaAmbient's, and how many chases at most against Quality.seaChase's */
export interface SeaLifeAmbientRec { off?: true; density?: number; chases?: number }

/** one kind of the sea's animals, plants or rocks as the editor has it (src/render/water/seaParts.ts; what is not here is
 *  as it was made): how many against its own number, its size against its own, the depths of water it lives at (m), its
 *  colour (plants and rocks; a fish's is in its model) */
export interface SeaKindRec { many?: number; size?: number; depth?: [number, number]; colour?: string }
/** the Sea's parts (the editor's rows under the Sea): the ones whose eyes are shut, the kinds deleted, the kinds'
 *  numbers, each by its part's id */
export interface SeaPartsRec { hidden?: string[]; gone?: string[]; kinds?: Record<string, SeaKindRec> }

export interface AquaticRec {
  id: string; name: string; ring: [number, number][];
  /** canoes drawn up on the sand, canoes afloat, fish smokers, umbrellas */
  beached: number; afloat: number; smokers: number; umbrellas: number;
  /** wooden fishing boats with a wheelhouse at anchor off it (none: 0); which canoes: every size, the big ones of James Town and Chorkor, the
   *  small ones of La and Osu (none: every size) */
  boats?: number; fleet?: 'mixed' | 'big' | 'small';
  seed: number; hidden?: boolean;
}

/** an effect placed in the editor (src/render/fx.ts): smoke, fire, dust, spray or steam rising from a point (local
 *  metres; its lift above the ground, or `abs` its height), its strength and size (1 as made), a colour of its own */
export interface FxPlace {
  id: string; name?: string; kind: string; x: number; y: number; lift?: number; abs?: number;
  strength?: number; size?: number; colour?: string;
  /** made by an aquatic zone (its smokers' smoke): the zone owns it */
  zone?: string;
  hidden?: boolean;
}

/** a sound placed in the editor (src/sound/ambience.ts): one of Clay's sound presets (its catalogue, synthesised: no
 *  audio files) at a point (local metres, `lift` above the ground), with Clay's own parameters: volume, the radius it is
 *  heard at full volume within and the one past which it is silent, pitch, loop, and the hours it plays */
export interface SoundPlace {
  id: string; name?: string; x: number; y: number; lift?: number;
  sourceId: string; volume: number; innerRadius: number; outerRadius: number; pitch: number; loop: boolean;
  timeWindow: { enabled: boolean; start: number; end: number };
  /** made by an aquatic zone (its surf and its crowd): the zone owns it */
  zone?: string;
  hidden?: boolean;
}

/** a street light or a traffic light placed in the editor (src/traffic/placedPoles.ts; Kobina, 21 Oct 2026), at a point
 *  (local metres) facing `hd` (degrees clockwise from north: a street light's first arm reaches that way, over the
 *  road; a signal's heads face that way, towards the traffic they control) */
export interface PolePlace {
  id: string; name?: string; kind: 'lamp' | 'signal'; x: number; y: number; hd: number;
  /** a street light: its bracket, one or two arms, a solar panel, its lamps (orange sodium, or white LED, the angled
   *  one's own) */
  style?: 'curved' | 'angled'; heads?: 1 | 2; solar?: boolean; colour?: 'orange' | 'white';
  /** a traffic light: a mast over the road with 2 to 4 heads, or a corner post with 1 to 4 */
  signal?: 'over' | 'corner'; sets?: number;
  /** a corner post's heads: each one's facing, in degrees from `hd` clockwise (as many as `sets`) */
  faces?: number[];
  hidden?: boolean;
}

/** a road sign placed in the editor (src/render/signs; Kobina, 22 Oct 2026): what it is, where it stands (local metres)
 *  and the way its face looks (degrees clockwise from north: towards the traffic it is for); a speed limit's km/h, a
 *  name plate's street, a board's rows (an arrow and the words, top to bottom) */
export interface SignPlace {
  id: string; name?: string; kind: 'stop' | 'giveway' | 'speed' | 'noentry' | 'busstop' | 'name' | 'board' | 'overhead'
    | 'ramp' | 'noparking' | 'nostopping' | 'keepright' | 'roundabout' | 'crossroads' | 'bendleft' | 'bendright' | 'crossing';
  x: number; y: number; hd: number; speed?: number; text?: string; rows?: { arrow: string; words: string }[];
  /** a board's N route on its yellow patch, and its ground green for blue; how worn it is (0 new to 1; left out: its own) */
  route?: string; green?: boolean; age?: number;
  hidden?: boolean;
}

/** a flag placed in the editor (src/render/flags; Kobina, 22 Oct 2026): its pole at a point (local metres, its foot
 *  `lift` above the ground), its height and diameter at the foot (m), finish (0 galvanised, 1 white, 2 timber), a plinth;
 *  its flag's length along the fly and height at the hoist (m) and its design (src/render/flags/designs.ts). It flies
 *  with the wind */
export interface FlagPlace {
  id: string; name?: string; x: number; y: number; lift?: number;
  height: number; diameter: number; finish: number; plinth?: boolean; fly: number; hoist: number; design: string;
  hidden?: boolean;
}

/** a hand-built model moved, turned or hidden */
export interface LandmarkEdit { dx?: number; dy?: number; turn?: number; hidden?: boolean; scale?: [number, number, number]; /** what it changes of its model's lights (src/render/lights/gameLights.ts) */ lights?: LightChanges }

export type SettingValue = number | boolean | string | number[];

export interface WorldEditsData {
  v: 1;
  /** singleton settings by the editor's entity id: sky, ground, sea, inland, life */
  settings: Record<string, Record<string, SettingValue>>;
  /** by block, "ci,cj" */
  blocks: Record<string, BlockEdits>;
  landmarks: Record<string, LandmarkEdit>;
  /** roads drawn in the editor, and the roundabouts, car parks and signal schemes drawn with them */
  roads?: DrawnRoad[];
  /** how the editor's Layers is arranged: the groups made there (Clay entity records), and which rows are filed in
   *  them (src/editor/layout.ts) */
  layers?: { groups: DrawnRoad[]; parents: Record<string, string> };
  /** the ground sculpted in the editor: its layers (Clay's sculpt rows), each a few 500 m tiles of metres added
   *  (src/gen/sculpt.ts) */
  sculpt?: { layers: SculptLayerRec[] };
  /** the ground painted in the editor: its layers, each a ground class (or an eraser) and a strength a 10 m cell of
   *  the blocks it touched (src/gen/groundPaint.ts) */
  paint?: { layers: PaintLayerRec[] };
  /** text placed in the editor (src/ui/labels.ts setTexts) */
  texts?: TextLabel[];
  /** lights placed on their own, and those models carry (src/render/lights/doc.ts, gameLights.ts; the editor's Light tool, the model editor,
   *  `__accra.lights`). What a copy of a model has of its own is with the copy */
  lights?: WorldLights;
  /** tunnels placed in the editor (src/render/tunnels.ts) */
  tunnels?: TunnelPlace[];
  /** power lines placed in the editor (src/render/powerLines.ts) */
  powerLines?: PowerLinePlace[];
  /** the substations (src/render/grid/city.ts); what is about each and under it is in the blocks' walls, gates and surfaces, marked with its id */
  substations?: SubstationPlace[];
  /** drains drawn in the editor, and the drains of the roads drawn there (src/gen/drains.ts) */
  drains?: DrainLine[];
  /** hedges drawn in the editor (src/gen/hedges.ts) */
  hedges?: HedgeLine[];
  /** water bodies and rivers drawn in the editor (src/editor/modules/water.tsx): their outlines and levels; what makes
   *  them in the game is their layers in `sculpt` (the bed) and `paint` (the water class) */
  water?: WaterBodyRec[];
  /** the sea's extent reshaped in the editor (its Sea row): a ring of local points (m, x east, y north) inside which
   *  there may be sea; none: the default, traced from the data (src/gen/seaOutline.ts) */
  sea?: { ring: [number, number][] };
  /** the city's own water bodies reshaped in the editor (src/editor/modules/water.tsx City water): by OSM id, the
   *  outline and level the pipeline made them with and the ones they have now; what makes them in the game is their
   *  layers in `sculpt` and `paint`, as for a drawn body */
  cityWater?: { osm: string; name?: string; kind: string; orig: [number, number][]; origLevel: number; pts: [number, number][]; level: number; hidden?: boolean;
    ocean?: WaterLookRec; bed?: WaterBedRec }[];
  /** planted areas drawn in the editor (what the workers scatter is in each block's `plants.areas`) */
  vegAreas?: VegAreaRec[];
  /** settlements drawn in the editor (their buildings and walls are in the blocks, marked with their ids) */
  settlements?: SettlementRec[];
  /** areas that notice who comes in and goes out, for the graphs (src/game/kit/areas.ts, src/editor/modules/triggers.tsx) */
  triggers?: TriggerRec[];
  /** prefabs, by id, and the copies of them that stand in the world (src/prefab/lay.ts). In memory the copies' pieces are in the lists above and
   *  below, each with a `~` in its id; the file has none of them */
  prefabs?: Record<string, PrefabRec>;
  /** the kinds of camera shake this game has, and which of them what happens sets off (src/camera/shakeKinds.ts) */
  shakes?: ShakesRec;
  copies?: CopyRec[];
  /** scripts on the game itself (`game`), on things by their rows' ids, on each of a kind (`every …`): src/editor/scripts/hooks.ts */
  hooks?: Record<string, Hook>;
  /** aquatic zones drawn in the editor (their canoes, smokers and umbrellas are in `assets`, marked with their ids) */
  aquatic?: AquaticRec[];
  /** the beach's sand (src/shore/settings.ts, src/editor/modules/sand.tsx): the patches drawn on it, the top one
   *  first, and the kinds made or changed */
  sandPatches?: SandPatchRec[];
  sandKinds?: SandKindRec[];
  /** laid on the beach along a line (src/shore/lines.ts): wrack lines, tracks of prints; the print shapes made or
   *  changed (src/shore/prints.ts); how much weed and shells the beach has of its own (none: as made) */
  wracks?: WrackRec[];
  tracks?: TrackRec[];
  printShapes?: PrintShapeRec[];
  sandBeach?: BeachRec;
  /** places that throw water up (src/shore/splash.ts) */
  splashPoints?: SplashPointRec[];
  /** holes in the hulls of placed boats (src/shore/boats.ts) */
  hullHoles?: HullHoleRec[];
  /** sea beds grown with plants and fish in the editor */
  sealife?: SeaLifeRec[];
  /** the sea life everywhere else under the water (the Sea life group's settings; none: the defaults) */
  sealifeAmbient?: SeaLifeAmbientRec;
  /** the sea's things drawn in the editor, and the wave styles a surf may take (src/sea/objects.ts, src/editor/modules/seaObjects.tsx) */
  surf?: SeaObj[];
  rips?: SeaObj[];
  boatRuns?: SeaObj[];
  waterLooks?: SeaObj[];
  seabars?: SeaObj[];
  seabeds?: SeaObj[];
  rockShelves?: SeaObj[];
  harbourWater?: SeaObj[];
  waveStyles?: WaveStyle[];
  /** the Sea's parts hidden, its kinds deleted and their numbers (none: all shown, as made) */
  seaParts?: SeaPartsRec;
  /** the grass's settings (the editor's Grass row: src/grass/settings.ts; none: the defaults) */
  grass?: GrassRec;
  /** the grass patches edited or renamed in the editor (its Grass rows: src/editor/modules/grass.tsx) */
  grassPatches?: GrassPatchRec[];
  /** the roads' grass's own settings, or hidden (the editor's Road grass row; none: All grass's) */
  grassRoad?: GrassRoadRec;
  /** effects placed in the editor (and the smoke of a fishing beach's smokers, marked with its id) */
  fx?: FxPlace[];
  /** sounds placed in the editor (and a fishing beach's surf and crowd, marked with its id) */
  sounds?: SoundPlace[];
  /** assets placed in the editor, and the models imported there */
  assets?: AssetPlace[];
  assetFiles?: AssetFile[];
  /** street lights and traffic lights placed in the editor */
  poles?: PolePlace[];
  /** flags placed in the editor */
  flags?: FlagPlace[];
  /** water features placed or drawn in the editor (src/data/waterFeatures.ts: tiered fountains, floating ponds, dry
   *  decks, water walls), drawn by Kobina's fountain system (src/render/fountain) */
  waterFeatures?: WaterFeatureRec[];
  /** rivers drawn with the River tool (src/data/rivers.ts: the fountain project's rivers, Kobina 12 Nov 2026), drawn by
   *  src/render/fountain/rivers.ts. The rivers drawn before it are water bodies (`water`, shape river) */
  rivers?: RiverRec[];
  /** trees of somebody's own, made with Eden Tree in a project with the Plants pack on (src/veg/own.ts) */
  trees?: OwnTree[];
  /** cars placed in a project with the Cars pack on (src/data/cars.ts) */
  cars?: PlacedCar[];
  /** people placed in a project with the People pack on, and the paths people walk there (src/data/people.ts) */
  people?: PlacedPerson[];
  walks?: WalkPath[];
  /** bridges as paths of nodes (src/bridges/types.ts; the city's made by tools/roads/bridgeseed.py): the road chunks
   *  build them in place of the pipeline's decks (Quality.bridgePaths) */
  bridges?: BridgeDef[];
  /** the railway (src/rail/book.ts): what is put on the city's two lines, the lines drawn, and what is changed of the city's crossings */
  rail?: import('../rail/city').SavedCityRail;
  /** road signs placed in the editor */
  signs?: SignPlace[];
  /** the city's traffic lights moved, turned or taken out (src/traffic/headEdits.ts), by signal site id and the head's
   *  index among the site's heads in signals.json, "site:head" */
  heads?: Record<string, FurnEdit>;
  /** the junction boards and speed limits this game puts up (src/render/signs/roadside.ts) moved, turned or taken out,
   *  by signal site id, approach index and b (the board) or s (the speed limit), "site:approach:b" */
  boards?: Record<string, FurnEdit>;
  /** the city's own dumpsters, bins, drums and heaps changed in the editor, by what each is and where the city stands it,
   *  "type:x,y" (src/render/gameProps.ts binKey; the generator lays them by seed, so they carry no number of their own) */
  bins?: Record<string, BinEdit>;
  /** the city's own selling points changed in the editor, by what the city stands there and where, "recipe:x,y" (src/
   *  render/gameProps.ts standKey) */
  stands?: Record<string, StandEdit>;
  /** fuel stations moved, turned, resized or rebranded in the editor (src/editor/modules/fuel.tsx), by station id:
   *  what differs from src/fuel/stations.gen.ts (src/fuel/types.ts FuelEdit) */
  fuel?: Record<string, FuelEdit>;
  /** the street paths vehicles and people follow, edited in the editor (src/traffic/pathEdits.ts; Kobina, 9 Dec 2026):
   *  laid over the city's lane graph by the street life when it starts and whenever they change */
  paths?: PathEdits;
}

const LOCAL_KEY = (): string => ofProject('accra.worldEdits');
const EMPTY = (): WorldEditsData => ({ v: 1, settings: {}, blocks: {}, landmarks: {} });
interface Stored extends WorldEditsData { savedAt?: number }

/** the data of a file: every part it has, and the ones it must have */
function tidy(from: Stored): WorldEditsData {
  const { savedAt: _, ...rest } = from;
  const d: WorldEditsData = { ...rest, v: 1, settings: rest.settings ?? {}, blocks: rest.blocks ?? {}, landmarks: rest.landmarks ?? {}, roads: rest.roads ?? [] };
  // (the city's bridges made before 18 Dec 2026 had their deck's asphalt copied into a look of their own)
  if (rest.bridges) d.bridges = rest.bridges.map((b) => (b.road && b.id.startsWith('city-') ? { ...b, road: withBase(b.road) } : b));
  return d;
}

/** the edits as everybody but `edit`, `put` and `editBlock` has them: to read. (The things in a list are not marked: one changed in place
 *  past those three is found at the next Save, put in all the same, and said in the console) */
export type WorldRead = { readonly [K in keyof WorldEditsData]: K extends 'blocks' ? Readonly<Record<string, BlockRead>> : NonNullable<WorldEditsData[K]> extends readonly unknown[] ? WorldEditsData[K] : Readonly<WorldEditsData[K]> };
export type BlockRead = Readonly<BlockEdits>;
/** the parts that hold their things by a key: one of them is set or taken out with `put` */
type Keyed = 'hooks' | 'settings' | 'landmarks' | 'bins' | 'stands' | 'fuel' | 'boards' | 'heads';

export class WorldEdits {
  private held: WorldEditsData = EMPTY();
  /** what the world holds. Changed by `edit`, `put` and `editBlock` only: each is noted as an operation of whoever is editing
   *  (src/data/editFile.ts), which is what a Save, the unsaved work, taking back and other people go by */
  get data(): WorldRead { return this.held as WorldRead; }

  /** some parts of the world changed: `fn` is given them to change as it likes, and only what differs after is noted */
  edit<K extends Exclude<keyof WorldEditsData, 'blocks'>>(parts: K | readonly K[], fn: (d: Pick<WorldEditsData, K>) => void): void {
    fn(this.held);
    this.file.note((typeof parts === 'string' ? [parts] : parts).map((k) => [k]));
  }
  /** a part of the world as it now is: none, or an empty list, is no part at all (the drawn roads' list is always there) */
  set<K extends Exclude<keyof WorldEditsData, 'blocks' | 'v'>>(part: K, now: WorldEditsData[K] | undefined): void {
    // (a list as its rows are, with the copies' pieces in it)
    if (this.laying.size && (LISTS as readonly string[]).includes(part) && part !== 'lights') now = this.laying.full(part as ListId, (now ?? []) as { id: string }[]) as WorldEditsData[K];
    if (now === undefined || (Array.isArray(now) && !now.length && part !== 'roads')) delete this.held[part]; else this.held[part] = now;
    this.file.note([[part]]);
  }
  /** one thing of a part that holds them by a key, or none any more */
  put<K extends Keyed>(part: K, key: string, now: NonNullable<WorldEditsData[K]>[string] | undefined): void {
    const all = (this.held[part] ??= {} as NonNullable<WorldEditsData[K]>) as Record<string, unknown>;
    if (now === undefined) delete all[key]; else all[key] = now;
    if (part !== 'settings' && part !== 'landmarks' && !Object.keys(all).length) { delete this.held[part]; this.file.note([[part]]); }
    else this.file.note([[part, key]]);
  }
  /** a block's edits changed; one left with none is not kept */
  editBlock(key: string, fn: (b: BlockEdits) => void): void {
    const all = this.held.blocks, b = (all[key] ??= {});
    fn(b);
    if (!Object.keys(b).length) delete all[key];
    this.file.note([['blocks', key]]);
  }
  /** another world in place of this one (a file opened) */
  replace(d: WorldEditsData): void { const was = this.held; this.held = d; this.file.note([...new Set([...Object.keys(was), ...Object.keys(d)])].map((k) => [k])); }

  /** the prefabs' copies as they are laid out in the lists; told which lists are different whenever that changes */
  readonly laying = new Laying();
  onLaid: ((lists: ReadonlySet<ListId>) => void) | null = null;
  /** the prefabs and their copies as they now are (the editor's: src/editor/modules/prefabs.tsx, which has `prefabCore` in first) */
  copiesAre(prefabs: Record<string, PrefabRec>, copies: CopyRec[]): void {
    this.set('prefabs', Object.keys(prefabs).length ? prefabs : undefined);
    this.set('copies', copies);
    const l = this.laying.update(prefabs, copies);
    lay(this.held, this.laying, l);
    if (l.size) this.onLaid?.(l);
  }

  /** as this page's copy now has it: others' changes are in it (src/editor/live/room.ts) */
  laid(): void {
    if (!this.file.copy) return;
    const had = this.laying.size > 0;
    this.held = tidy(JSON.parse(this.file.copy.text()) as Stored);
    if (!had && !this.held.copies?.length) return;
    this.laying.update(this.held.prefabs, this.held.copies); lay(this.held, this.laying);
    this.onLaid?.(new Set(LISTS));
  }

  savedTo: 'file' | 'browser' | null = null;
  /** the data as loaded or last written out, and when it was saved: a Save that changed nothing keeps that time, so
   *  the file stays as it was, byte for byte */
  private last = { body: '', at: 0 };
  /** the file this came from: what this page has changed in it, and saving onto it */
  readonly file = new EditFile('world', () => project().save, () => project().world, (raw) => tidy(raw as Stored), () => (this.laying.size ? packed(this.held) : this.held));

  async load(): Promise<void> {
    let file: Stored | null = null, text = '';
    try {
      // (on the dev server, ?worldEdits=<name> reads edits/<name>.json instead: a look check of edits before they are
      // written into the shared file)
      const alt = SERVED ? new URLSearchParams(location.search).get('worldEdits') : null;
      const r = await fetch(alt && /^[\w-]+$/.test(alt) ? `${import.meta.env.BASE_URL}edits/${alt}.json` : project().world, { cache: 'no-store' });
      if (r.ok) { const got = await r.text(); file = JSON.parse(got) as Stored; text = got; }
    } catch { /* no file yet */ }
    let local: Stored | null = null;
    try { const s = localStorage.getItem(LOCAL_KEY()); if (s) local = JSON.parse(s) as Stored; } catch { /* private mode */ }
    // as the city edits: on the dev server the repository file is the truth; a static build adds this browser's copy
    const pick = !SERVED && local && (local.savedAt ?? 0) > (file?.savedAt ?? 0) ? local : file ?? local;
    this.held = await this.file.read(text, pick ? tidy(pick) : EMPTY());
    this.last = { body: JSON.stringify(this.held, null, 1), at: pick?.savedAt ?? 0 };
    if (!this.held.copies?.length) return;
    await prefabCore();
    this.laying.update(this.held.prefabs, this.held.copies); lay(this.held, this.laying);
  }

  json(): string {
    const held = packed(this.held), body = JSON.stringify(held, null, 1);
    if (body !== this.last.body || !this.last.at) this.last = { body, at: Date.now() };
    const out: Stored = { ...held, savedAt: this.last.at };
    return JSON.stringify(out, null, 1) + '\n';
  }

  /** save: to the repository file on the dev server, else to this browser. Onto what is there now: where somebody else
   *  has saved since, the two are put together, and `ask` is asked about what both changed */
  async save(ask: AskClash = noAsk): Promise<'file' | 'browser'> {
    if (SERVED) {
      await this.file.write(ask);
      return this.savedTo = 'file';
    }
    try { localStorage.setItem(LOCAL_KEY(), this.json()); } catch { throw new NotSaved('this browser has no room for it. Files downloads it'); }
    this.file.settled();
    return this.savedTo = 'browser';
  }

  download(): void {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([this.json()], { type: 'application/json' }));
    a.download = 'world.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
}

/** the block a local point falls in, as "ci,cj" (or null outside the detail grid) */
export function blockKeyAt(x: number, y: number, detail: [number, number, number, number], chunk: number, grid: [number, number]): string | null {
  const ci = Math.floor((x - detail[0]) / chunk), cj = Math.floor((y - detail[1]) / chunk);
  return ci >= 0 && cj >= 0 && ci < grid[0] && cj < grid[1] ? `${ci},${cj}` : null;
}

/** street life's "how many" changes (the editor's Street life row), as a multiple of the preset's count */
export function lifeDensity(settings: Record<string, SettingValue> | undefined, k: 'traffic' | 'people' | 'birds'): number {
  const v = Number(settings?.[k] ?? 1);
  return Number.isFinite(v) ? Math.max(0, v) : 1;
}
