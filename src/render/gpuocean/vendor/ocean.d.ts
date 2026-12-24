import type { LayerCache, NoiseSet, OceanParams } from './types';
export interface OceanOptions {
  gridN?: number; ribbonCells?: number; cell?: number; linearCells?: number; sampleCount?: number;
  /** the game's sea bed textures, the host's uniform block and the surface's level (bindings 13, 14, 16, 17) */
  accra: { bedDetailView: GPUTextureView; bedRingView: GPUTextureView; buffer: GPUBuffer; levelView: GPUTextureView; calmView: GPUTextureView; surfView: GPUTextureView; placeView: GPUTextureView; hulls: GPUBuffer;
    /** bindings 25 and 26 (../froth.wgsl), and 27: the wind's own short waves (../windsea.ts) */
    froth: { bubbles: GPUTextureView; mats: GPUTextureView }; windSea: GPUTextureView;
    /** binding 30, with the surf's own mesh: what the rows of each of its columns have alike (../surfColumns.ts) */
    columns?: GPUBuffer | null;
    /** bindings 11 and 29, with wakes (../wakeRead.wgsl): their slopes, foam and air, and their height */
    wakes?: { view: GPUTextureView; high: GPUTextureView } | null };
  /** ACCRA: the surface's second target's format: makes envGridPipeline and envRibbonPipeline (ocean.wgsl fs_env) */
  auxFormat?: GPUTextureFormat;
  /** ACCRA: the grid's index buffer is the host's (by blocks): triIndices and the wire lines are not made */
  ownIndices?: boolean;
  /** ACCRA: the look the surface's shader is made for (ocean.wgsl SURF; Quality.surf); 0 or none: gpuocean's */
  surf?: number;
  /** ACCRA: over 0: the water is not drawn inside the boats of binding 21 (../hull.wgsl; Quality.hulls) */
  hulls?: number;
  /** ACCRA: the rings round whoever wades are read (../ripple.wgsl; Quality.shoreWater) */
  ripples?: boolean;
  /** ACCRA: with the surf's own mesh: makes fillSheetPipeline and envSheetPipeline (../surfMesh.wgsl) */
  sheet?: boolean;
}
export class Ocean {
  constructor(device: GPUDevice, code: string, waveTexture: GPUTexture, capTexture: GPUTexture, foamViews: GPUTextureView[],
    filmFoamViews: GPUTextureView[], foamPattern: { texture: GPUTexture }, foamPlates: { texture: GPUTexture }, simView: GPUTextureView,
    coastView: GPUTextureView, sdfView: GPUTextureView, mainTableView: GPUTextureView, cloudBuffer: GPUBuffer, format: GPUTextureFormat,
    opts: OceanOptions);
  uniform: GPUBuffer;
  /** ACCRA: its shader, the constants the surface's pipelines have, and what they read, for a pass of the host's own over the same numbers
   *  (../surfColumns.ts) */
  shader: { module: GPUShaderModule; constants: Record<string, number>; entries: GPUBindGroupEntry[] };
  /** what it reads of the wash (the host's: sea.ts, or vendor/chain.js) */
  chain: { islandArcStep: number; tCamSnap: number; zBase: number; lastShift: number };
  bodies: unknown[];
  layerCache: LayerCache[];
  /** world foam window centre (local frame), once the first update has run */
  foamC?: [number, number];
  origin: [number, number];
  tableRange: [number, number];
  /** the water's clock (s, run at its wind speed): its caustic web drifts with it */
  time: number;
  bindGroups: GPUBindGroup[];
  filmGroups: GPUBindGroup[];
  fillGridPipeline: GPURenderPipeline;
  /** the sea floor into the refraction target, and its bind groups (the target itself is not bound there) */
  refractPipeline: GPURenderPipeline;
  refrBindGroups: GPUBindGroup[];
  fillRibbonPipeline: GPURenderPipeline;
  /** with opts.auxFormat: the surface with its second target */
  envGridPipeline?: GPURenderPipeline;
  envRibbonPipeline?: GPURenderPipeline;
  fillSheetPipeline?: GPURenderPipeline;
  envSheetPipeline?: GPURenderPipeline;
  sprayPipeline?: GPURenderPipeline;
  envSprayPipeline?: GPURenderPipeline;
  vertexBuffer: GPUBuffer;
  /** (not with opts.ownIndices) */
  triIndices?: GPUBuffer;
  triCount?: number;
  ribbonVertexBuffer: GPUBuffer;
  ribbonTriIndices: GPUBuffer;
  ribbonTriCount: number;
  setRefractionTarget(view: GPUTextureView): void;
  /** ACCRA: the rings' picture (rgba16float) and its 32 bytes (../ripple.wgsl RippleWin); null: none */
  setRipples(r: { view: GPUTextureView; uniform: GPUBuffer } | null): void;
  drawRefraction(pass: GPURenderPassEncoder, foamIndex: number, filmIndex: number): void;
  update(dt: number, params: OceanParams, noise: NoiseSet, capNoise: NoiseSet, viewProj: Float32Array, eye: ArrayLike<number>,
    sunDir: ArrayLike<number>, moonDir: ArrayLike<number>, camDepth: number, lodScale: number, maxLayers: number): void;
}
