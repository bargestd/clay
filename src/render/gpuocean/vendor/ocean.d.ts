import type { ChainSim } from './chain';
import type { LayerCache, NoiseSet, OceanParams } from './types';
export interface OceanOptions {
  gridN?: number; ribbonCells?: number; cell?: number; linearCells?: number; sampleCount?: number;
  /** the game's sea bed textures, the host's uniform block and the surface's level (bindings 13, 14, 16, 17) */
  accra: { bedDetailView: GPUTextureView; bedRingView: GPUTextureView; buffer: GPUBuffer; levelView: GPUTextureView; calmView: GPUTextureView };
  /** ACCRA: the surface's second target's format: makes envGridPipeline and envRibbonPipeline (ocean.wgsl fs_env) */
  auxFormat?: GPUTextureFormat;
}
export class Ocean {
  constructor(device: GPUDevice, code: string, waveTexture: GPUTexture, capTexture: GPUTexture, foamViews: GPUTextureView[],
    filmFoamViews: GPUTextureView[], foamPattern: { texture: GPUTexture }, foamPlates: { texture: GPUTexture }, simView: GPUTextureView,
    coastView: GPUTextureView, sdfView: GPUTextureView, mainTableView: GPUTextureView, cloudBuffer: GPUBuffer, format: GPUTextureFormat,
    opts: OceanOptions);
  uniform: GPUBuffer;
  chain: ChainSim;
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
  vertexBuffer: GPUBuffer;
  triIndices: GPUBuffer;
  triCount: number;
  ribbonVertexBuffer: GPUBuffer;
  ribbonTriIndices: GPUBuffer;
  ribbonTriCount: number;
  setRefractionTarget(view: GPUTextureView): void;
  drawRefraction(pass: GPURenderPassEncoder, foamIndex: number, filmIndex: number): void;
  update(dt: number, params: OceanParams, noise: NoiseSet, capNoise: NoiseSet, viewProj: Float32Array, eye: ArrayLike<number>,
    sunDir: ArrayLike<number>, moonDir: ArrayLike<number>, camDepth: number, lodScale: number, maxLayers: number): void;
}
