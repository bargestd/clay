import type { LayerCache, NoiseSet, OceanParams } from './types';
export interface OceanOptions {
  gridN?: number; ribbonCells?: number; cell?: number; linearCells?: number; sampleCount?: number;
  /** the game's sea bed textures, the host's uniform block and the surface's level (bindings 13, 14, 16, 17) */
  accra: { /** binding 33: the sky's state (../skyOnce.ts) */ sky: GPUBuffer; bedDetailView: GPUTextureView; bedRingView: GPUTextureView; buffer: GPUBuffer; levelView: GPUTextureView; calmView: GPUTextureView; surfView: GPUTextureView; placeView: GPUTextureView; hulls: GPUBuffer;
    /** bindings 25 and 26 (../froth.wgsl), and 27: the wind's own short waves (../windsea.ts) */
    froth: { bubbles: GPUTextureView; mats: GPUTextureView }; windSea: GPUTextureView;
    /** binding 30, with the surf's own mesh: what the rows of each of its columns have alike (../surfColumns.ts) */
    columns?: GPUBuffer | null;
    /** bindings 34 and 35, with it: the drops of spray (../sprayDrops.ts) */
    drops?: GPUBuffer | null;
    dropList?: GPUBuffer | null;
    /** binding 32, with it: where the columns of the shore's meshes stand (../surfMesh.wgsl along) */
    along?: GPUBuffer | null;
    /** wakes are read (../wakeRead.wgsl, bindings 11 and 29): what of, `setWakes` */
    wakes?: boolean };
  /** ACCRA: the surface's second target's format: makes envGridPipeline and envRibbonPipeline (ocean.wgsl fs_env) */
  auxFormat?: GPUTextureFormat;
  /** ACCRA: the grid's and the ribbon's corners and triangles are the host's (../sea.ts), and the island is not drawn: none of them is made */
  ownIndices?: boolean;
  /** ACCRA: the grid, the ribbon and the surf's own mesh are drawn in pieces, each four numbers (wasm/accra-sea lod.rs; ../surfMesh.wgsl): none of them has
   *  vertices or indices here, and there is no floor to refract */
  lod?: boolean;
  /** ACCRA: with it: the device has 'clip-distances', and the card cuts the meshes off at their ends, not the shader */
  clip?: boolean;
  /** ACCRA: the look the surface's shader is made for (ocean.wgsl SURF; Quality.surf); 0 or none: gpuocean's */
  surf?: number;
  /** ACCRA: the wash and what is far off drawn more plainly, 0 to 1 (shaders/ocean.wgsl PLAIN; Quality.seaPlain) */
  plain?: number;
  /** ACCRA: over 0: the water is not drawn inside the boats of binding 21 (../hull.wgsl; Quality.hulls) */
  hulls?: number;
  /** ACCRA: the rings round whoever wades are read (../ripple.wgsl; Quality.shoreWater) */
  ripples?: boolean;
  /** ACCRA: with the surf's own mesh: makes fillSheetPipeline and envSheetPipeline (../surfMesh.wgsl) */
  sheet?: boolean;
}
/** ACCRA: a pipeline for each of the surface's meshes */
export interface SeaMeshes { grid: GPURenderPipeline; wash: GPURenderPipeline; surf?: GPURenderPipeline; lip?: GPURenderPipeline }
export class Ocean {
  /** ACCRA: those, with some of the shader's constants otherwise; `second`: with its second target; `washAlone`: the wash's only, the others are not to be used (../programs.ts) */
  meshes(more: Record<string, number>, second: boolean, washAlone?: boolean): Promise<SeaMeshes>;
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
  /** ACCRA: the layers, the ripples' and the lean of the next `update`, where the host sums them itself (../sea.ts FrameSums); null: update's own loops */
  sums: Float32Array | null;
  /** ACCRA: no more foam is made in its window: what there is dies down (../host.ts) */
  foamDown: boolean;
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
  refractPipeline?: GPURenderPipeline;
  refrBindGroups: GPUBindGroup[];
  fillRibbonPipeline: GPURenderPipeline;
  /** with opts.auxFormat: the surface with its second target */
  envGridPipeline?: GPURenderPipeline;
  envRibbonPipeline?: GPURenderPipeline;
  fillSheetPipeline?: GPURenderPipeline;
  /** the torn edge of its lips: the same mesh, other triangles */
  fillLipPipeline?: GPURenderPipeline;
  envLipPipeline?: GPURenderPipeline;
  envSheetPipeline?: GPURenderPipeline;
  sprayPipeline?: GPURenderPipeline;
  envSprayPipeline?: GPURenderPipeline;
  /** (these and the ribbon's: not with opts.ownIndices) */
  vertexBuffer?: GPUBuffer;
  triIndices?: GPUBuffer;
  triCount?: number;
  ribbonVertexBuffer?: GPUBuffer;
  ribbonTriIndices?: GPUBuffer;
  ribbonTriCount?: number;
  setRefractionTarget(view: GPUTextureView): void;
  /** ACCRA: the wakes' slopes, foam and air, and their height (../wake.ts); null: none (with opts.accra.wakes) */
  setWakes(w: { view: GPUTextureView; high: GPUTextureView } | null): void;
  /** ACCRA: the rings' picture (rgba16float) and its 32 bytes (../ripple.wgsl RippleWin); null: none */
  setRipples(r: { view: GPUTextureView; uniform: GPUBuffer } | null): void;
  drawRefraction(pass: GPURenderPassEncoder, foamIndex: number, filmIndex: number): void;
  update(dt: number, params: OceanParams, noise: NoiseSet, capNoise: NoiseSet, viewProj: Float32Array, eye: ArrayLike<number>,
    sunDir: ArrayLike<number>, moonDir: ArrayLike<number>, camDepth: number, lodScale: number, maxLayers: number): void;
}
