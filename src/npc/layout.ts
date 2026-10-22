// The simulation's snapshot (wasm/accra-sim/src/out.rs, keep in step): one RGBA float texture of instance records.
// Row 0 is the header; records follow, grouped by what draws them. A record holds the entity's place at the last
// snapshot and at this one (texels 0 and 1: x, height, z relative to the snapshot's origin, and yaw), then what its
// shader needs. A person's is six texels: the two places, the clip (row, frames, rate, start), the pose being left with
// who they are (look: face, hairstyle, optional parts, print), their height and when the clip changed, the four cloth
// colours, and skin, sole and face shape, footwear colour and build. A dog's has the same size.
// A vehicle's is three: the two places, then its colour, its flags and kind (flags + 8 x kind), its climb with its
// steering in the fraction (whole part: the slope in 4000ths about 2000; fraction: the front wheels' angle over 1.4,
// about a half), and how far its wheels have turned (radians). Nothing in it says when it appeared: a vehicle is
// drawn whole from its first frame, and the simulation takes care where that is.

/** texels a row */
export const TEX_W = 256;

export const H = {
  time: 1, ox: 2, oy: 3, events: 5, vehicles: 6, people: 7, birds: 8,
  /** the vehicles' records as one run (start texel, count), and the people's and dogs' */
  vehRun: 10, pedRun: 12,
  /** per group: start texel, count */
  batch: 16,
  /** horns: east, north, height, voice (after the groups' starts and counts: 2 x B.count floats from `batch`) */
  event: 192,
} as const;

/** vehicle models, in the simulation's order */
export const MODELS = ['sedan', 'hatch', 'suv', 'pickup', 'trotro', 'truck', 'bus', 'moto'] as const;
export const N_MODEL = MODELS.length;
export const MAX_VARIANT = 16;

/** a people variant's groups: near, middle, far, close (the close level is the Sketchfab people's) */
export const PED_LEVELS = 4;
/** groups */
export const B = {
  vehNear: 0, vehMid: N_MODEL, vehFar: 2 * N_MODEL,
  ped: 2 * N_MODEL + 1,
  dog: 2 * N_MODEL + 1 + PED_LEVELS * MAX_VARIANT,
  leash: 2 * N_MODEL + 3 + PED_LEVELS * MAX_VARIANT,
  bird: 2 * N_MODEL + 4 + PED_LEVELS * MAX_VARIANT,
  count: 2 * N_MODEL + 5 + PED_LEVELS * MAX_VARIANT,
} as const;

/** texels a record */
export const TEXELS = { veh: 3, ped: 6, leash: 4, bird: 3 } as const;

/** rows a snapshot needs for these caps (header row included) */
export function snapshotRows(vehicles: number, people: number, dogs: number, birds: number): number {
  // (`vehicles`: the moving ones and the parked)
  const texels = vehicles * TEXELS.veh + (people + 2 * dogs) * TEXELS.ped + dogs * TEXELS.leash + (birds + 16) * TEXELS.bird;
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
/** a clothing palette (ped.rs P_*) from now on: 0xRRGGBB numbers; and the outfits: how common, prints kept, the
 *  beach's share (src/npc/clothing.ts) */
export interface SimPalette { type: 'palette'; k: number; colours: Float32Array }
export interface SimOutfits { type: 'outfits'; w: Float32Array; print: Float32Array; beach: number }
/** signals set while the game runs (src/traffic/simSignals.ts, wasm/accra-sim/src/placed.rs): what a light at (x, y)
 *  would control, answered by a SimSignalProbe of the same id; stop lines and timing given; taken away */
export interface SimSigProbe { type: 'sigProbe'; id: number; x: number; y: number; reach: number }
export interface SimSigSet { type: 'sigSet'; des: Uint32Array; stops: Float32Array; timing: Float32Array }
export interface SimSigClear { type: 'sigClear'; des: Uint32Array }
export type SimRequest = SimInit | SimStep | SimFlowSpare | SimHairWeights | SimPalette | SimOutfits
  | SimSigProbe | SimSigSet | SimSigClear;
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
  | { type: 'error'; message: string };
