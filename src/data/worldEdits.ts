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
import type { DrawnRoad } from '../roads/drawn';
import type { SculptLayerRec } from '../gen/sculpt';
import type { PaintLayerRec } from '../gen/groundPaint';
import type { PowerLinePlace } from '../render/powerLines';
import type { TunnelPlace } from '../render/tunnels';
import type { TextLabel } from '../ui/labels';
import type { FuelEdit } from '../fuel/types';

/** a building's edit: only what changed */
export interface BuildingEdit {
  hidden?: boolean;
  /** floors above ground (the generator's own count otherwise) */
  floors?: number;
  /** storey height, metres */
  floorH?: number;
  /** roof shape: 'flat' | 'hip' | 'gable' | 'skillion' (the generator's choice otherwise) */
  roof?: string;
  /** roof material: 'sheet' | 'tile' | 'concrete' */
  roofMat?: string;
  /** '#rrggbb' */
  roofColour?: string;
  wallColour?: string;
  /** wall material: 'render' | 'block' | 'glass' | 'metal' */
  wallMat?: string;
  /** moved by (dx, dy) metres and turned by `turn` radians (counter-clockwise) about its centroid */
  dx?: number;
  dy?: number;
  turn?: number;
  /** stretched about its centroid along its own axes (east-west and north-south as it stood: the gizmo's x and z),
   *  and its height times `sh` */
  sx?: number;
  sz?: number;
  sh?: number;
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
  /** made by an aquatic zone (its id): the zone's row owns it, and lays it out again when it changes */
  zone?: string;
  hidden?: boolean;
}

/** a model imported in the editor, kept with the world: public/edits/assets/<file> */
export interface AssetFile { id: string; name: string; file: string; bytes: number }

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
  roof?: string; roofMat?: string; roofColour?: string; wallColour?: string; wallMat?: string;
  hidden?: boolean;
  /** the hand-built model or asset drawn in its place ('landmark:<id>' or 'asset:<id>'): it follows this placement */
  model?: string;
  /** made by a settlement (its id): the settlement's row owns it, and makes it again when it changes */
  settlement?: string;
}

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
}

/** a planted area over one block (src/editor/modules/vegAreas.tsx): where it may plant (`mask`: VEG_MASK_N x
 *  VEG_MASK_N bits, 5 m cells from the block's south-west corner, rows north: inside its outline, off water, buildings
 *  and roads), the species' weights (src/veg/species.ts), plants a hectare, the size classes, its seed, and whether the
 *  plants the pipeline put there are taken out first */
export interface VegArea { id: string; mask: string; mix: number[]; density: number; k: [number, number]; seed: number; clear?: boolean }
export const VEG_MASK_N = 100;

/** a planted area as the editor keeps it: its outline and its planting (each block it covers holds a VegArea) */
export interface VegAreaRec { id: string; name: string; ring: [number, number][]; mix: number[]; density: number; k: [number, number]; seed: number; clear?: boolean; hidden?: boolean }

/** wall materials (pipeline plots.py MAT), and two the editor alone lays (src/gen/walls.ts: Kobina, 16 Oct 2026): a white
 *  balustrade (its height the rail's top, 1 m as a rule), and white piers with black arched railings on a white base,
 *  the Law Courts' fence (its height the piers', 2.2 m as a rule) */
export const WALL_MATS = ['White panel', 'Cement render', 'Bare block', 'Metal sheet', 'Site hoarding', 'Balustrade', 'Piers and railings'] as const;
/** the height a wall type is laid at when it is chosen (m), where its own differs from a wall's 2.2 m */
export const WALL_MAT_HEIGHT: Partial<Record<number, number>> = { 5: 1 };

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
}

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
export interface DrainLine extends DrainSpec { id: string; pts: [number, number][]; name?: string; hidden?: boolean; road?: string }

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
 *  is in flower (0..1) */
export interface HedgeLine {
  id: string; pts: [number, number][]; h: number; w: number; plant: number; shape: number; trim: number; flowers: number;
  name?: string; hidden?: boolean;
}
export const HEDGE_DEFAULT: Omit<HedgeLine, 'id' | 'pts'> = { h: 1.2, w: 0.8, plant: 0, shape: 1, trim: 0.75, flowers: 0.5 };

/** one of the city's compound walls changed in the editor; `pts`: its line moved, turned or reshaped (local metres,
 *  every point; none: as the data has it) */
export interface WallEdit { hidden?: boolean; h?: number; mat?: number; colour?: string; pts?: [number, number][] }

/** a wall drawn in the editor: along the ground through its points (local metres), its height (m), material (WALL_MATS)
 *  and colour; it is kept in the block of its first point */
export interface WallLine { id: string; pts: [number, number][]; h: number; mat: number; colour?: string; hidden?: boolean; name?: string; settlement?: string }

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
}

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
  /** predators hunting a bait ball in it (src/gen/place/seaLayout.ts buildChase) */
  chases?: number;
  seed: number; hidden?: true;
}

/** the sea life everywhere under the water, beyond the drawn areas (src/gen/place/seaAmbient.ts; the editor's Sea life
 *  group): off, its density against Quality.seaAmbient's, and how many chases at most against Quality.seaChase's */
export interface SeaLifeAmbientRec { off?: true; density?: number; chases?: number }

export interface AquaticRec {
  id: string; name: string; ring: [number, number][];
  /** canoes drawn up on the sand, canoes afloat, fish smokers, umbrellas */
  beached: number; afloat: number; smokers: number; umbrellas: number;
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
  id: string; name?: string; kind: 'stop' | 'giveway' | 'speed' | 'noentry' | 'busstop' | 'name' | 'board' | 'overhead';
  x: number; y: number; hd: number; speed?: number; text?: string; rows?: { arrow: string; words: string }[];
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
export interface LandmarkEdit { dx?: number; dy?: number; turn?: number; hidden?: boolean; scale?: [number, number, number] }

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
  /** tunnels placed in the editor (src/render/tunnels.ts) */
  tunnels?: TunnelPlace[];
  /** power lines placed in the editor (src/render/powerLines.ts) */
  powerLines?: PowerLinePlace[];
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
  /** aquatic zones drawn in the editor (their canoes, smokers and umbrellas are in `assets`, marked with their ids) */
  aquatic?: AquaticRec[];
  /** sea beds grown with plants and fish in the editor */
  sealife?: SeaLifeRec[];
  /** the sea life everywhere else under the water (the Sea life group's settings; none: the defaults) */
  sealifeAmbient?: SeaLifeAmbientRec;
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
  /** road signs placed in the editor */
  signs?: SignPlace[];
  /** fuel stations moved, turned, resized or rebranded in the editor (src/editor/modules/fuel.tsx), by station id:
   *  what differs from src/fuel/stations.gen.ts (src/fuel/types.ts FuelEdit) */
  fuel?: Record<string, FuelEdit>;
}

const LOCAL_KEY = 'accra.worldEdits';
const EMPTY = (): WorldEditsData => ({ v: 1, settings: {}, blocks: {}, landmarks: {} });
interface Stored extends WorldEditsData { savedAt?: number }

export class WorldEdits {
  data: WorldEditsData = EMPTY();
  savedTo: 'file' | 'browser' | null = null;

  async load(): Promise<void> {
    let file: Stored | null = null;
    try {
      const r = await fetch(`${import.meta.env.BASE_URL}edits/world.json`, { cache: 'no-store' });
      if (r.ok) file = (await r.json()) as Stored;
    } catch { /* no file yet */ }
    let local: Stored | null = null;
    try { const s = localStorage.getItem(LOCAL_KEY); if (s) local = JSON.parse(s) as Stored; } catch { /* private mode */ }
    // as the city edits: on the dev server the repository file is the truth; a static build adds this browser's copy
    const pick = !import.meta.env.DEV && local && (local.savedAt ?? 0) > (file?.savedAt ?? 0) ? local : file ?? local;
    // (every part the file has: the ones listed here are the ones it must have)
    if (pick) {
      const { savedAt: _, ...rest } = pick;
      this.data = { ...rest, v: 1, settings: rest.settings ?? {}, blocks: rest.blocks ?? {}, landmarks: rest.landmarks ?? {}, roads: rest.roads ?? [] };
    } else this.data = EMPTY();
  }

  json(): string {
    const out: Stored = { ...this.data, savedAt: Date.now() };
    return JSON.stringify(out, null, 1) + '\n';
  }

  /** save: to the repository file on the dev server, else to this browser */
  async save(): Promise<'file' | 'browser'> {
    const body = this.json();
    try { localStorage.setItem(LOCAL_KEY, body); } catch { /* private mode */ }
    if (import.meta.env.DEV) {
      try {
        const r = await fetch('/__world', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body });
        if (r.ok) { this.savedTo = 'file'; return 'file'; }
      } catch { /* dev server without the endpoint */ }
    }
    this.savedTo = 'browser';
    return 'browser';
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
