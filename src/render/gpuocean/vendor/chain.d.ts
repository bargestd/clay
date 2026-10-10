import type { Coast, LayerCache, NoiseSet, OceanParams } from './types';
export const SLOPE: number;
export const REST_DEPTH: number;
export class ChainSim {
  constructor(device: GPUDevice, coast: Coast);
  coast: Coast;
  view: GPUTextureView;
  coastView: GPUTextureView;
  /** arclength of the film window's centre */
  zBase: number;
  /** columns simulated (256 with gpuocean's island, 160 without) */
  cols: number;
  /** film-foam rows the window moved by in the last update */
  lastShift: number;
  /** set to '' to make the next update start the film from rest */
  key: string;
  /** per column: world position of the junction (present after the first update) */
  juncWorld?: Float32Array;
  /** recomputes a mainland column's world position and normal from the coast */
  mainlandGeometry(j: number): void;
  update(dt: number, params: OceanParams, sampleLevel: (x: number, z: number) => number, camX: number, camZ: number): void;
}
export function sampleWaveLevel(x: number, z: number, noise: NoiseSet, waveField: { data: Float32Array }, layers: LayerCache[]): number;
export function sampleWaveHeight(x: number, z: number, noise: NoiseSet, waveField: { data: Float32Array }, layers: LayerCache[]): number;
