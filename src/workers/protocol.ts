// Messages between the main thread and the workers. Results carry transferable buffers.
import type { ChunkMesh } from '../gen/buildings';
import type { RoadBase, RoadDetail } from '../gen/roads';
import type { TerrainData } from '../gen/terrainSampler';
import type { Bounds } from '../geo/frame';

/** what a chunk job builds: buildings, the road base (surfaces, decals, bridges) or the LOD0 street detail */
export type LayerKind = 'buildings' | 'roads' | 'detail';

export interface GenInit { type: 'init'; dataRoot: string; terrain: TerrainData; detail: Bounds; chunk: number; workerIndex: number }
export interface GenChunk { type: 'chunk'; id: number; ci: number; cj: number; file: string; kind: LayerKind }
export interface GenCancel { type: 'cancel'; id: number }
export type GenRequest = GenInit | GenChunk | GenCancel;

export interface GenChunkResult {
  type: 'chunk';
  id: number;
  ci: number;
  cj: number;
  kind: LayerKind;
  mesh: ChunkMesh | null;
  road: RoadBase | null;
  detail: RoadDetail | null;
  fetchMs: number;      // pack fetch + decompress + decode (0 when cached)
  fetchBytes: number;   // compressed pack bytes downloaded for this job (0 when cached)
}
export interface GenError { type: 'error'; id: number; message: string }
export interface GenCancelled { type: 'cancelled'; id: number }
export type GenResponse = GenChunkResult | GenError | GenCancelled;

export interface WorldInit {
  type: 'init';
  dataRoot: string;
  files: { overview: string; terrain: string };
  groundTexWidth: number;
  terrainStride: number;
}

export interface TerrainMeshData {
  positions: Float32Array;
  normals: Float32Array;
  uvs: Float32Array;
  indices: Uint32Array;
}

export type WorldResponse =
  | { type: 'terrain'; data: TerrainData; ms: number; bytes: number }
  | { type: 'terrainMesh'; detail: TerrainMeshData; ring: TerrainMeshData; ms: number }
  | { type: 'ground'; day: ImageBitmap; night: ImageBitmap; ring: ImageBitmap; roads: Uint8Array; roadsW: number; roadsH: number; ms: number; bytes: number }
  | { type: 'error'; message: string };

/** Minimal typing for a dedicated worker scope (avoids pulling the WebWorker lib into the DOM build). */
export interface WorkerScope {
  postMessage(message: unknown, transfer?: Transferable[]): void;
  onmessage: ((e: MessageEvent) => void) | null;
}
