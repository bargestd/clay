// What the page and the remesh worker (src/worker.ts) say to each other.

/** a texture's pixels as the core wants them: RGBA, row 0 first */
export interface SourceTexture {
  w: number; h: number; data: Uint8Array;
  /** three's flipY: v 0 is the image's last row */
  flipV: boolean;
  /** 0 repeat, 1 clamp, 2 mirror */
  wrapS: number; wrapT: number;
  offset: [number, number]; repeat: [number, number];
}

/** a model as flat arrays (src/loadModel.ts extractSource): every mesh in world space, one index space */
export interface SourceData {
  positions: Float32Array; normals: Float32Array;
  /** empty when the model has none */
  uvs: Float32Array; colors: Float32Array;
  indices: Uint32Array;
  /** a material number a triangle */
  triMaterial: Uint32Array;
  /** per material, the numbers wasm/remesh-core/src/source.rs Material::from_params reads */
  materials: Float32Array[];
  textures: SourceTexture[];
}

export interface Options {
  mode: 'quads' | 'tris';
  /** faces wanted: quads, or triangles */
  target: number;
  /** rounds of relaxing the quads along the surface */
  smooth: number;
  /** edges sharper than this (degrees) are kept and shaded sharp; 180: none */
  crease: number;
  /** how far a face may lean from its UV chart's direction (degrees) */
  uvAngle: number;
  /** the baked textures' side (pixels) */
  size: number;
  samples: 1 | 4;
  seed: number;
}

/** a run redoes what its options changed: the faces if the count, kind or relaxing did, then always the UVs and the
 *  bake (the worker knows which faces it holds) */
export type Request =
  | { type: 'load'; id: number; source: SourceData }
  | { type: 'run'; id: number; options: Options };

export interface SourceStats { vertices: number; triangles: number; welded: number; area: number; diag: number; openEdges: number; materials: number; textures: number }
export interface MeshStats {
  faces: number; quads: number; tris: number; vertices: number; openEdges: number; nonManifoldEdges: number; meanEdge: number;
  /** distance to the original as a share of the model's size: mean and most */
  deviation: number; deviationMax: number; areaRatio: number;
  dropped: number; nonmanifold: number; flipped: number; stray: number; holesFilled: number;
}
export interface UnwrapStats { vertices: number; triangles: number; charts: number; fill: number; scale: number }
export interface BakeStats { size: number; covered: number; coverage: number; fallback: number; alpha: boolean; emissive: boolean }

export interface MeshAnswer {
  type: 'mesh'; id: number;
  positions: Float32Array; normals: Float32Array; uvs: Float32Array; tangents: Float32Array;
  indices: Uint32Array; wire: Uint32Array; faces: Uint32Array;
  stats: MeshStats; unwrap: UnwrapStats;
  /** ms: remeshing (0 when it was not redone), new UVs */
  msRemesh: number; msUnwrap: number;
}
export interface MapsAnswer {
  type: 'maps'; id: number; size: number;
  color: Uint8Array; normal: Uint8Array; orm: Uint8Array; emissive: Uint8Array | null;
  stats: BakeStats; ms: number;
}

export type Answer =
  | { type: 'ready' }
  | { type: 'loaded'; id: number; stats: SourceStats; ms: number }
  | { type: 'progress'; id: number; stage: 'remesh' | 'unwrap' | 'bake'; share: number }
  | MeshAnswer
  | MapsAnswer
  | { type: 'error'; id: number; message: string; fatal: boolean };

/** a worker's own scope, as much of it as is used (the DOM library is the one compiled against) */
export interface WorkerScope {
  postMessage(message: unknown, transfer?: Transferable[]): void;
  onmessage: ((e: MessageEvent) => void) | null;
}
