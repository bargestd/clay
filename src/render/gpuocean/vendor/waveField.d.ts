import type { NoiseSet } from './types';
export class WaveField {
  constructor(device: GPUDevice, code: string, noise: NoiseSet);
  texture: GPUTexture;
  /** per scrolled copy: uv offset x, y, weight, - */
  data: Float32Array;
  update(dt: number, texFreq: number, dispersion: number): void;
  render(encoder: GPUCommandEncoder): void;
}
