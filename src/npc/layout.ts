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
  time: 1, ox: 2, oy: 3, events: 5, vehicles: 6, people: 7, birds: 8,
  /** the vehicles' records as one run (start texel, count), and the people's and dogs' */
  vehRun: 10, pedRun: 12,
  /** per group: start texel, count */
  batch: 16,
  /** horns: east, north, height, voice (after the groups' starts and counts: 2 x B.count floats from `batch`) */
  event: 452,
  /** the hairstyles' groups' starts and counts (out.rs H_HAIR), after the horns: B.hair's groups read them */
  hair: 488,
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
} as const;
/** the hairstyles' groups (out.rs HAIR_SLOTS) */
export const HAIR_GROUPS = 16;

/** drivers drawn at most (wasm/accra-sim/src/out.rs DRV_CAP) */
export const DRV_CAP = 48;

/** texels a record */
export const TEXELS = { veh: 3, ped: 6, leash: 4, bird: 3 } as const;

/** rows a snapshot needs for these caps (header row included) */
export function snapshotRows(vehicles: number, people: number, dogs: number, birds: number, drivers = 0, hair = false): number {
  // (`vehicles`: the moving ones and the parked; `hair`: the hairstyles' lists, four people a texel and a texel a style
  // to spare)
  const texels = vehicles * TEXELS.veh + (people + 2 * dogs) * TEXELS.ped + dogs * TEXELS.leash + (birds + 16) * TEXELS.bird + drivers * TEXELS.veh
    + (hair ? Math.ceil(people / 4) + HAIR_GROUPS : 0);
  return 1 + Math.ceil(texels / TEX_W);
}

/** the simulation's step (s) */
export const STEP = 0.05;

/** messages to and from src/workers/sim.worker.ts */
export interface SimInit {
  type: 'init';
  dataRoot: string;
  terrain: import('../gen/terrainSampler').TerrainData;
  /** wasm/accra-sim Sim::new: caps and radii, vehicle sizes, clips, people variants */
  cfg: Float32Array; models: Float32Array; clips: Float32Array; variants: Float32Array;
  seed: number;
  /** the bridges (src/bridges): the lanes they carry take their decks' heights */
  bridges?: import('../bridges/types').BridgeDef[];
  /** the street paths as edited in the world editor (src/traffic/simPaths.ts encode, wasm/accra-sim edits.rs) */
  paths?: Float32Array;
}
export interface SimStep {
  type: 'step';
  /** game seconds since the last step message, and the signals' clock */
  dt: number; sigT: number;
  /** the camera: east, north, height; velocity; view direction (east, north, up); cosine of the view cone's half angle;
   *  height above ground; night */
  cam: Float32Array;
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
/** how common each vehicle model is among its role's from now on: a weight per model slot (src/npc/carEdits.ts) */
export interface SimModelWeights { type: 'modelWeights'; w: Float32Array }
/** how often each vehicle model is the one a taxi is, from now on (0: never; src/npc/carEdits.ts) */
export interface SimModelTaxi { type: 'modelTaxi'; w: Float32Array }
/** signals set while the game runs (src/traffic/simSignals.ts, wasm/accra-sim/src/placed.rs): what a light at (x, y)
 *  would control, answered by a SimSignalProbe of the same id; stop lines and timing given; taken away */
export interface SimSigProbe { type: 'sigProbe'; id: number; x: number; y: number; reach: number }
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
export type SimRequest = SimInit | SimStep | SimFlowSpare | SimHairWeights | SimPalette | SimWardrobe | SimModelWeights | SimModelTaxi
  | SimSigProbe | SimSigSet | SimSigClear | SimSigOff | SimSigCity | SimLink | SoundMsg | SimBed | SimPathsNear | SimPathsEdit | SimPathsLines;
/** a road chunk's ground laid flat under its roads (src/gen/terrainSampler.ts RoadBed), or gone (null) */
export interface SimBed { type: 'bed'; ci: number; cj: number; tile: Float32Array | null }
/** The far traffic (src/npc/flow.ts), every few seconds: the instance buffer as the GPU takes it (the cap's worth of
 *  bytes, the first `n` records in use), relative to the origin (`ox` east, `oy` north). `reach`: how far from the
 *  camera the layout is complete (m); `fill`: the share of its wanted vehicles the near tier's cap leaves it (the page
 *  thins the far tier by the same); `ms`: the worker's time for the layout, of which `rustMs` in the simulation (the
 *  rest is ground heights and the copy) */
export interface SimFlow { type: 'flow'; buf: ArrayBuffer; n: number; ox: number; oy: number; reach: number; fill: number; ms: number; rustMs: number }
export type SimResponse =
  | { type: 'ready'; ms: number; bytes: number; edges: number }
  | { type: 'snap'; buf: ArrayBuffer; ms: number }
  | SimFlow
  | { type: 'sigProbe'; id: number; out: Float32Array }
  | { type: 'pathsNear'; id: number; out: Float32Array; lines?: Float32Array; ms: number; parts?: number[] }
  | { type: 'pathsLines'; id: number; lines: Float32Array; ms: number }
  | { type: 'pathsEdit'; id: number; out: Float32Array; ms: number; rustMs: number }
  | { type: 'error'; message: string };
