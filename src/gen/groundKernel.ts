// The ground's height in Rust (wasm/accra-ground), once a page or worker: which module holds it. The generation workers'
// own module (src/wasm/pkg, accra-gen) has the same crate compiled in, so its kernels read the ground where it lies
// (`useGround`, src/workers/gen.worker.ts); the page and the other workers load the small module alone (`initGround`).
// src/gen/terrainSampler.ts is what everything else uses; it needs one of the two loaded before the first sampler.
import init, * as alone from '../wasm/ground/accra_ground.js';

export type { GroundBed, GroundMesh, GroundTerrain, RailCrossings, StreetGround, Timetable, TrackPick, WaterSeen, Lakes, Pond } from '../wasm/ground/accra_ground.js';
type Api = Pick<typeof alone, 'GroundBed' | 'GroundMesh' | 'GroundTerrain' | 'RailCrossings'>
  // (the page's alone, the grass's, the water's and the tyres': wasm/accra-ground turf.rs, seen.rs, tyres.rs, feature `turf`; the
  // simulation's worker's alone: street.rs, feature `street`)
  & Pick<typeof alone, 'ring_cells' | 'ring_tris' | 'carry_edges' | 'ring_boxes' | 'turf_bound' | 'rows_most' | 'rows_least' | 'grass_shares' | 'ring_tris_ground' | 'Timetable' | 'TrackPick' | 'Tyres' | 'mown_rings' | 'WaterSeen' | 'Lakes' | 'Pond' | 'StreetGround' | 'Flagmen' | 'flag_corners' | 'flag_faces'>;

let api: Api | null = null;
let memory: WebAssembly.Memory | null = null;
let loading: Promise<void> | null = null;

/** the small module, loaded once (`wasm`: its bytes, for tools outside a page); nothing where a worker has given its own */
export function initGround(wasm?: BufferSource): Promise<void> {
  if (api) return Promise.resolve();
  return (loading ??= init(wasm ? { module_or_path: wasm } : undefined).then((w) => { if (!api) useGround(alone, w.memory); }));
}

/** the module that holds the ground here, when another has it compiled in */
export function useGround(a: object, m: WebAssembly.Memory): void { api = a as Api; memory = m; }

/** the small module itself, for what the generation's copy leaves out, on a page that runs the generation's (playground/train.html) */
export async function smallGround(): Promise<{ api: typeof alone; memory: () => ArrayBuffer }> { const w = await init(); return { api: alone, memory: () => w.memory.buffer as ArrayBuffer }; }

export function groundApi(): Api {
  if (!api) throw new Error('the ground\'s kernel is not loaded (src/gen/groundKernel.ts initGround)');
  return api;
}

/** the kernel's memory as numbers: made again when it has grown (a view dies then), so never kept by a caller */
let all = new Float64Array(0);
export function groundF64(): Float64Array { return all.buffer === memory!.buffer ? all : (all = new Float64Array(memory!.buffer)); }
export const groundMemory = (): ArrayBuffer => memory!.buffer as ArrayBuffer;
