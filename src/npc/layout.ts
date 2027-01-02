// The simulation's snapshot (wasm/accra-sim/src/out.rs, keep in step): one RGBA float texture of instance records.
// Row 0 is the header; records follow, grouped by what draws them. A record holds the entity's place at the last
// snapshot and at this one (texels 0 and 1: x, height, z relative to the snapshot's origin, and yaw), then what its
// shader needs. A person's is six texels: the two places, the clip (row, frames, rate, start), the pose being left with
// who they are (look: face, hairstyle, optional parts, print), their height and when the clip changed, the four cloth
// colours, and skin, sole and face shape, footwear colour and build. A dog's has the same size.
// A vehicle's is three: the two places, then its colour, its flags and kind (flags + 8 x kind), its climb with its
// steering in the fraction (whole part: the slope in 4000ths about 2000; fraction: the front wheels' angle over 1.4,
// about a half), and how far its wheels have turned (radians; below zero for a parked car, whose wheels stand as they
// stopped and which has nobody at the wheel). Nothing in it says when it appeared: a vehicle is drawn whole from its
// first frame, and the simulation takes care where that is.
import type { SoundMsg } from '../sound/bus';
import type { TouchAsk } from '../shore/touch';

/** texels a row */
export const TEX_W = 256;
/** a vehicle with a door, lid or bumper not as it was built (the game's: src/game/draw.ts) has a panel slot, 1 to
 *  PANEL_CAP, in its record's flags float (flags + 8 x kind + 512 x slot; 0 none, as every vehicle of the street's
 *  simulation); slot s's state is four texels of row 0 from PANEL_AT + 4 (s - 1), past the header's last (the horns end
 *  at float 436, out.rs H_EVENT): how far the doors are open, the windows down, the lids open (0 to 1) and the bumpers'
 *  halves dropped (0 to 1; 2 gone), each texel the front left, front right, rear left, rear right (the bonnet's, the
 *  boot's: left half, right half twice). src/npc/materials.ts reads it */
export const PANEL_AT = 112;
export const PANEL_CAP = 16;

export const H = {
  time: 1, ox: 2, oy: 3,
  /** where the vehicles' own header row begins, in floats (C below; 0: there is none, their groups are drawn whole) */
  cull: 4,
  events: 5, vehicles: 6, people: 7, birds: 8,
  /** the vehicles' records as one run (start texel, count), and the people's and dogs' */
  vehRun: 10, pedRun: 12,
  /** the vehicles whose lamps light the street (wasm/accra-sim lamps.rs, src/npc/headlights.ts): their first texel, and
   *  how many, LAMP_F floats each */
  lamps: 14,
  /** per group: start texel, count */
  batch: 16,
  /** horns: east, north, height, voice (after the groups' starts and counts: 2 x B.count floats from `batch`) */
  event: 452,
  /** the hairstyles' groups' starts and counts (out.rs H_HAIR), after the horns: B.hair's groups read them */
  hair: 488,
  /** Adam's outfit slots (out.rs H_WEAR, H_SLOT_VER): how many people wear each slot's outfit (16 floats), and the
   *  slot table's version they were counted under (src/npc/outfits.ts) */
  wear: 520, slotVer: 536,
  /** what people carry on their heads (out.rs H_LOAD; docs/worklog/markets-hawkers.md): a list's start texel and count
   *  at load + 2 (level x LOADS.length + kind), level 0 near, 1 middle and 2 close, kind an index of LOADS */
  load: 540,
  /** the hawkers' groups at red lights: how many, and four floats each from `base` for where their things stand: x,
   *  height, z from the snapshot's origin, and yaw (the recipe `hawker-base`) */
  bases: 600, base: 604,
  /** the hairstyles' groups again, of those who wear them light (out.rs H_HAIR_L) */
  hairLight: 640,
  /** those who drink at the bars, by the mesh what they hold is drawn with, the finest first (out.rs H_HELD): a list's
   *  start texel and count each (src/render/heldDrinks.ts) */
  held: 700,
} as const;

/** vehicle roles, in the simulation's order (wasm/accra-sim lib.rs M_*): the first model slots are their own built
 *  models, in this order */
export const MODELS = ['sedan', 'hatch', 'suv', 'pickup', 'trotro', 'truck', 'bus', 'moto'] as const;
export const N_ROLE = MODELS.length;
/** model slots: the roles' own, then the converted cars (tools/npc/carpack.py, vehicles.json's models after the
 *  built ones), each playing one of the roles (wasm/accra-sim lib.rs N_MODEL) */
export const N_MODEL = 48;
/** a model's numbers for the simulation: length, width, wheel radius, role, how common among its role's (lib.rs) */
export const MODEL_STRIDE = 5;
export const MAX_VARIANT = 16;

/** a people variant's groups: near, middle, far, close (the close level is the Sketchfab people's) */
export const PED_LEVELS = 4;
/** groups: the vehicles' near, outer (the converted cars' beyond Quality.lifeCarOuter; the built ones draw their near
 *  level there), middle and far, one run; then the people's and the rest */
export const B = {
  vehNear: 0, vehOut: N_MODEL, vehMid: 2 * N_MODEL, vehFar: 3 * N_MODEL,
  ped: 3 * N_MODEL + 1,
  dog: 3 * N_MODEL + 1 + PED_LEVELS * MAX_VARIANT,
  leash: 3 * N_MODEL + 3 + PED_LEVELS * MAX_VARIANT,
  bird: 3 * N_MODEL + 4 + PED_LEVELS * MAX_VARIANT,
  /** the drivers (src/npc/driver.ts): copies of the moving near vehicles' records within the drivers' range, a man's
   *  and a woman's group at the people's near level, then the same at their middle level */
  drvM: 3 * N_MODEL + 5 + PED_LEVELS * MAX_VARIANT,
  drvF: 3 * N_MODEL + 6 + PED_LEVELS * MAX_VARIANT,
  drvM1: 3 * N_MODEL + 7 + PED_LEVELS * MAX_VARIANT,
  drvF1: 3 * N_MODEL + 8 + PED_LEVELS * MAX_VARIANT,
  count: 3 * N_MODEL + 9 + PED_LEVELS * MAX_VARIANT,
  /** the hairstyles drawn as cards (src/hair/street.ts; out.rs H_HAIR): a group a style, a man's eight then a woman's,
   *  each a list of the people within Quality.hairCards who wear it, four record starts to a texel. Past `count`: their
   *  starts and counts are after the horns, where `batch` + 2 x this index lands */
  hair: (488 - 16) / 2,
  /** and those who wear the light form of it: everybody within the range but the nearest Quality.hairFull (H_HAIR_L) */
  hairLight: (640 - 16) / 2,
  /** the beach quads' riders (src/npc/rider.ts; out.rs H_RIDER): copies of the ridden quads' records, the man's near,
   *  middle and far, then the woman's */
  rider: (680 - 16) / 2,
} as const;
/** Which vehicles a frame needs (Quality.lifeCull; wasm/accra-sim/src/cull.rs, keep in step). With it on every vehicle in
 *  range has a record, and in each group those the camera could come to see soonest stand first. A second header row
 *  (its floats from H.cull on) says how the list was made and, per group and bin, how many from the front are enough while
 *  the camera has turned no more than TURNS[bin] degrees and moved no more than C.eps + bin metres since: `cell` + COUNTS x
 *  the vehicles' group (the far one's by role, after the others: the 3 x N_MODEL + role th). What stands behind solid walls
 *  comes after the bins: it is left out while the camera has moved no more than `wall` metres and its near plane is no
 *  further off than `near`; else all of the bins and it are drawn (countOf BINS). `mid`: how far off (m, in a straight
 *  line) the far models begin, whose vehicles are the last of the run. `far`: per role the far cell's first texel and how
 *  many it holds. `cast` per role and for the beaches' quads (CASTS of them), and `patch`: lists of
 *  LIST floats, the first texel of the record starts (four to a texel), how many, and the counts: whose flattened
 *  shadow is that role's, and every vehicle for its soft patch. `drv`, `rider`: the drivers' four groups' and the beach
 *  riders' six groups' counts. `ped`, `hair`: the people's groups', and their hairstyles' (the full ones, then the light); `shade`:
 *  per variant how many of its people's shadows a bin needs (they are drawn whole, or not at all) */
export const BINS = 5;
export const TURNS = [1, 4, 10, 22, 45] as const;
/** floats a group's counts take: BINS + 1 of them, two to a float, the second MOST_OF + 1 times over; so many a group may hold */
export const COUNTS = Math.ceil((BINS + 1) / 2), MOST_OF = 4095;
export const LIST = 2 + COUNTS, CASTS = N_ROLE + 1;
const CELL = 24, FAR = CELL + (3 * N_MODEL + N_ROLE) * COUNTS, CAST = FAR + 2 * N_ROLE, PATCH = CAST + LIST * CASTS, DRV = PATCH + LIST, PED = DRV + 10 * COUNTS, HAIR = PED + PED_LEVELS * MAX_VARIANT * COUNTS;
export const C = { mode: 0, quat: 1, at: 5, tan: 8, eps: 10, sun: 15, wall: 18, near: 19, mid: 20, cell: CELL, far: FAR, cast: CAST, patch: PATCH, drv: DRV, rider: DRV + 4 * COUNTS, ped: PED, hair: HAIR, shade: HAIR + 2 * 16 * COUNTS } as const;
/** how many from the front of a group, whose counts stand at `at`, bin `i` needs (BINS: every bin, and what is behind walls) */
export const countOf = (f: Float32Array, at: number, i: number): number => (f[at + (i >> 1)] >> (12 * (i & 1))) & MOST_OF;
/** floats a vehicle whose lamps light the street (wasm/accra-sim lamps.rs SEL), and such vehicles at most (its MOST) */
export const LAMP_F = 14, LAMPS_MOST = 24;
/** the hairstyles' groups (out.rs HAIR_SLOTS) */
export const HAIR_GROUPS = 16;
/** what is carried on the head, by its piece (wasm/accra-sim hawk.rs L_*): the first is under every one of them */
export const LOADS = ['head-ring', 'load-water', 'load-sachets', 'load-drinks', 'load-chips', 'load-bread', 'load-bofrot', 'load-nkate', 'load-yams', 'load-sack'] as const;
/** floats a stand in SimStands (hawk.rs STAND_F) */
export const STAND_F = 27;

/** drivers drawn at most (wasm/accra-sim/src/out.rs DRV_CAP) */
export const DRV_CAP = 48;

/** texels a record */
export const TEXELS = { veh: 3, ped: 6, leash: 4, bird: 3 } as const;

/** the drinkers' lists, and drinkers in them at most (wasm/accra-sim out.rs HELD_LISTS, HELD_CAP) */
export const HELD_LISTS = 3, HELD_CAP = 64;
/** how far each list goes (m): the finest mesh to 4 m, then as far as a drink is seen through (Quality.drinksReal), then to
 *  Quality.drinks; nobody drinks without the bars' motions (Quality.barLife 2) */
export const heldReach = (drinks: number, real: number, barLife: number): number[] => (barLife < 2 ? [0, 0, 0] : [Math.min(4, drinks), Math.min(real, drinks), drinks]);

/** the beaches' quads, ridden and for hire, and the riders' copies at most (wasm/accra-sim rides.rs RIDE_CAP, HIRE_CAP) */
export const RIDES_MAX = 48;

/** rows a snapshot needs for these caps (header row included) */
export function snapshotRows(vehicles: number, people: number, dogs: number, birds: number, drivers = 0, hair = false, hawkers = 0, rides = false, held = false, lamps = 0, cull = false): number {
  // (`vehicles`: the moving ones and the parked; `hair`: the hairstyles' lists, four people a texel and a texel a style,
  // full and light, to spare; `hawkers`: the loads' lists, three carriers a hawker at most, each in two lists of the thirty;
  // `lamps`: the vehicles whose lamps light the street; `cull`: the vehicles' own header row and their shadows' lists, each
  // vehicle in two at most)
  const texels = vehicles * TEXELS.veh + (people + 2 * dogs) * TEXELS.ped + dogs * TEXELS.leash + (birds + 16) * TEXELS.bird + drivers * TEXELS.veh
    + (hair ? Math.ceil(people / 4) + 2 * HAIR_GROUPS : 0) + (hawkers > 0 ? Math.ceil(hawkers * 3 / 2) + 3 * LOADS.length : 0)
    + (rides ? RIDES_MAX * TEXELS.veh : 0) + (held ? HELD_CAP / 4 + HELD_LISTS : 0) + Math.ceil(Math.min(lamps, LAMPS_MOST) * LAMP_F / 4)
    + (cull ? Math.ceil((vehicles + (rides ? RIDES_MAX : 0)) / 2) + CASTS + 1 : 0);
  return (cull ? 2 : 1) + Math.ceil(texels / TEX_W);
}

/** the simulation's step (s) */
export const STEP = 0.05;

/** messages to and from src/workers/sim.worker.ts */
export interface SimInit {
  type: 'init';
  dataRoot: string;
  terrain: import('../gen/terrainSampler').TerrainData;
  /** wasm/accra-sim Sim::new: caps and radii, vehicle sizes, clips, people variants */
  /** then set_clips: the clips' table, how people may sit, rows a skeleton, and set_looks (src/npc/clips.ts ClipRows) */
  motions?: { table: Float32Array; seats: Float32Array; looks: Float32Array; frames: number };
  cfg: Float32Array; models: Float32Array; clips: Float32Array; variants: Float32Array;
  seed: number;
  /** the bridges (src/bridges): the lanes they carry take their decks' heights */
  bridges?: import('../bridges/types').BridgeDef[];
  /** the street paths as edited in the world editor (src/traffic/simPaths.ts encode, wasm/accra-sim edits.rs) */
  paths?: Float32Array;
  /** the level crossings' tables (Quality.railCrossings): rail/crossings.json read, the roads' heights lifted onto them */
  crossings?: boolean;
  /** the railway drawn and changed in the editor, its crossings with the city's (src/rail/crossings.ts RailMade) */
  rail?: import('../rail/crossings').RailMade | null;
  /** the beaches' quad bikes (Quality.beachRides; beach-rides.json, wasm/accra-sim rides.rs): the quad's model slot, how
   *  many ridden at most */
  rides?: { model: number; most: number };
  /** the vehicles whose lamps light the street at night (src/npc/headlights.ts): at most, with beams at most, how far (m) */
  lamps?: [number, number, number];
  /** Quality.lifeCull above 0: each vehicle model's height (m), and whether the flattened shadows are drawn */
  cull?: { heights: Float32Array; casts: boolean };
}
export interface SimStep {
  type: 'step';
  /** game seconds since the last step message, and the signals' clock */
  dt: number; sigT: number;
  /** how high the sea stands at the beaches (m over the mean sea; NaN: no beach waves on this preset): nobody stands deep in it */
  sea: number;
  /** the trains' clock (s: main.ts sNow / 1000, as src/rail/city.ts draws them): the level crossings shut from it */
  railT: number;
  /** the camera: east, north, height; velocity; view direction (east, north, up); cosine of the view cone's half angle;
   *  height above ground; night */
  cam: Float32Array;
  /** Quality.lifeCull: its mode, the camera's quaternion, the tangents of its half angles across and up, how far off its near
   *  plane is, its speed (m/s) and the way to the sun as the shaders have it (null: off) */
  view: Float32Array | null;
  /** the trains near, for those who board and ride them (wasm/accra-sim board.rs TRAIN_F, two of them; null: no railway) */
  rail: Float32Array | null;
  /** a snapshot buffer handed back for the next one */
  spare: ArrayBuffer | null;
}
/** floats a record of the far traffic (wasm/accra-sim/src/flow.rs REC, keep in step): the instance buffer's stride */
export const FLOW_REC = 10;
/** a far-traffic buffer the page has finished with, handed back for the next layout */
export interface SimFlowSpare { type: 'flowSpare'; buf: ArrayBuffer }
/** how common each hairstyle is from now on: a man's eight then a woman's (src/npc/hair.ts) */
export interface SimHairWeights { type: 'hairWeights'; w: Float32Array }
/** a clothing palette (ped.rs P_*) from now on: 0xRRGGBB numbers; and what the street wears: how common each outfit is
 *  (ped.rs OUTFITS' order), the men's share (below 0: as built), the beach's share in its own (src/npc/clothing.ts) */
export interface SimPalette { type: 'palette'; k: number; colours: Float32Array }
export interface SimWardrobe { type: 'wardrobe'; w: Float32Array; men: number; beach: number }
/** Adam's outfits resident in the variant slots (src/npc/outfits.ts; ped.rs Slot, SLOT_F floats a slot): the street is
 *  dressed only from slots marked live; `ver` comes back in each snapshot (H.slotVer) with the wearers counted under it */
export interface SimSlots { type: 'slots'; ver: number; t: Float32Array }
/** the markets' and the roadside's stands near the player, STAND_F floats each: key, east, north, height, yaw (three's),
 *  how busy (0 to 1), the seller's x and z (the recipe's) and pose (-1 none, 0 standing, 1 seated), how many customers'
 *  places, four of them (x, z), how far over the height the seller's feet and each of the four's are (m), what each of the four
 *  does, then for the seller and each of the four what they sit on (its height over their feet, 0 none; 1 with a back; the
 *  table's top over their feet, 0 none; how far its edge is). Sent when the set round the player changes or the editor moves one; and the circles
 *  (east, north, radius) where porters go besides the markets (hawk.rs set_stands, set_porters) */
/** the trains' passengers: how many at most and where they sit, once; the stations near, as wasm/accra-train boarding.rs `plan` has them, when they change */
export interface SimBoard { type: 'board'; most: number; places: Float32Array | null; plans: Float32Array | null }
export interface SimStands { type: 'stands'; d: Float32Array }
/** a project's own cars and traffic in place of the city's (wasm/accra-sim own.rs; the Cars pack): the ones placed, seven numbers each, and how its
 *  roads fill: vehicles a kilometre of lane, each role's share (MODELS). What is not given stays as it was */
export interface SimOwn { type: 'own'; cars?: Float32Array; perKm?: number; mix?: Float32Array }
export interface SimPorters { type: 'porters'; d: Float32Array }
/** Quality.lifeFull, lifeNear and hairFull from now on (accra-sim set_near_limits) */
export interface SimNearLimits { type: 'nearLimits'; full: number; near: number; hair: number }
/** floats a slot in SimSlots (ped.rs SLOT_F): live, age, female, walk, stride, row, shoe, flags, weight, 4 palettes,
 *  4 colours */
export const SLOT_F = 18;
/** how common each vehicle model is among its role's from now on: a weight per model slot (src/npc/carEdits.ts) */
export interface SimModelWeights { type: 'modelWeights'; w: Float32Array }
/** how often each vehicle model is the one a taxi is, from now on (0: never; src/npc/carEdits.ts) */
export interface SimModelTaxi { type: 'modelTaxi'; w: Float32Array }
/** signals set while the game runs (src/traffic/simSignals.ts, wasm/accra-sim/src/placed.rs): what a light at (x, y)
 *  would control, answered by a SimSignalProbe of the same id; stop lines and timing given; taken away */
export interface SimSigProbe { type: 'sigProbe'; id: number; x: number; y: number; reach: number }
/** the level crossings as the street sees them, for checks: per crossing its shut flag (0, 1, 2: src/rail/timetable.ts
 *  shutAt) and the vehicles over its track (wasm/accra-sim/src/lib.rs rail_probe) */
/** the railway as the editor has just changed it: its crossings, trains and stops from now on */
export interface SimRailLaid { type: 'railLaid'; rail: import('../rail/crossings').RailMade }
/** train `i` is driven by the player: where it is on its route and how fast; -1: all on their timetable (wasm/accra-ground timetable.rs `hold`) */
export interface SimRailHeld { type: 'railHeld'; i: number; s: number; v: number }
export interface SimRailProbe { type: 'railProbe'; id: number }
/** how far over the ground someone standing at each point stands (a raised sidewalk's top, else 0: wasm/accra-sim
 *  lib.rs walk_raise_at), x, y pairs; answered by a SimResponse 'raiseAt' of the same id (src/traffic/simSignals.ts) */
export interface SimRaiseAt { type: 'raiseAt'; id: number; xy: Float32Array }
export interface SimSigSet { type: 'sigSet'; des: Uint32Array; stops: Float32Array; timing: Float32Array }
export interface SimSigClear { type: 'sigClear'; des: Uint32Array }
/** the city's own stop lines on these directed edges turned off (a junction whose lights were all taken out in the
 *  editor: src/traffic/headEdits.ts) or back on */
export interface SimSigOff { type: 'sigOff'; des: Uint32Array; off: boolean }
/** the city's signals' timing as the lights show it (src/traffic/signals.ts timingTable), amber and all-red (s) */
export interface SimSigCity { type: 'sigCity'; timing: Float32Array; amber: number; allRed: number }
/** the street paths (wasm/accra-sim edits.rs, src/traffic/simPaths.ts): the lane graph near (x, y) as it now is, for
 *  the editor to draw, answered by a SimResponse 'pathsNear' of the same id; and the edits, all of them, applied over
 *  the city's own (an empty list puts the city's back), answered by 'pathsEdit' with what each record found */
export interface SimPathsNear {
  type: 'pathsNear'; id: number; x: number; y: number; r: number; max: number; mask: number;
  /** the editor's lines made from the answer too, in the worker (wasm/accra-sim pathlines.rs): the rows picked (16
   *  numbers each) and the layers shown */
  lines?: { sel: Float32Array; layers: number };
}
/** the editor's lines made again from the answer the worker last gave: mode 1 every line (a pick changed), 2 the stop
 *  lines alone (their lights now); answered by 'pathsLines' */
export interface SimPathsLines { type: 'pathsLines'; id: number; sel: Float32Array; layers: number; mode: number }
export interface SimPathsEdit { type: 'pathsEdit'; id: number; d: Float32Array }
/** the game worker's end of their channel (src/game/link.ts), and the shared block when the page is isolated */
export interface SimLink { type: 'link'; port: MessagePort; sab: SharedArrayBuffer | null }
export type SimRequest = SimBoard | SimInit | SimStep | SimFlowSpare | SimHairWeights | SimPalette | SimWardrobe | SimSlots | SimStands | SimPorters | SimNearLimits | SimModelWeights | SimModelTaxi
  | SimSigProbe | SimRailProbe | SimRailHeld | SimRailLaid | SimRaiseAt | SimSigSet | SimSigClear | SimSigOff | SimSigCity | SimLink | SoundMsg | SimBed | SimWalls | SimPathsNear | SimPathsEdit | SimPathsLines | TouchAsk | SimOwn;
/** a road chunk's ground laid flat under its roads (src/gen/terrainSampler.ts RoadBed), or gone (null) */
export interface SimBed { type: 'bed'; ci: number; cj: number; tile: Float32Array | null }
/** solid walls by the key of what draws them, or gone (null): what stands behind them is left out (src/render/solidWalls.ts) */
export interface SimWalls { type: 'walls'; key: number; w: import('../render/solidWalls').SolidWall | null }
/** The far traffic (src/npc/flow.ts), every few seconds: the instance buffer as the GPU takes it (the cap's worth of
 *  bytes, the first `n` records in use), relative to the origin (`ox` east, `oy` north). `reach`: how far from the
 *  camera the layout is complete (m); `fill`: the share of its wanted vehicles the near tier's cap leaves it (the page
 *  thins the far tier by the same); `ms`: the worker's time for the layout, of which `rustMs` in the simulation (the
 *  rest is ground heights and the copy) */
export interface SimFlow { type: 'flow'; buf: ArrayBuffer; n: number; ox: number; oy: number; reach: number; fill: number; ms: number; rustMs: number }
export type SimResponse =
  | { type: 'ready'; ms: number; bytes: number; edges: number }
  | { type: 'snap'; buf: ArrayBuffer; ms: number }
  /** the stations' doors and gates a passenger needs now, three numbers each (board.rs `board_told`) */
  | { type: 'doors'; d: Float32Array }
  | SimFlow
  | { type: 'sigProbe'; id: number; out: Float32Array }
  | { type: 'railProbe'; id: number; out: Float32Array }
  | { type: 'raiseAt'; id: number; out: Float32Array }
  | { type: 'pathsNear'; id: number; out: Float32Array; lines?: Float32Array; ms: number; parts?: number[] }
  | { type: 'pathsLines'; id: number; lines: Float32Array; ms: number }
  | { type: 'pathsEdit'; id: number; out: Float32Array; ms: number; rustMs: number }
  | { type: 'error'; message: string };

/** the share of private vehicles with a diplomat's plate and with the government's (Kobina, 7 Nov 2026: rare), by their colour's number (materials.ts; src/game/draw.ts keeps a vehicle's through a respray) */
export const PLATE_CD = 0.012, PLATE_GV = 0.025;
