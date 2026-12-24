import type { NoiseSet } from './types';
export class WaveField {
  constructor(device: GPUDevice, code: string, noise: NoiseSet);
  texture: GPUTexture;
  /** per scrolled copy: uv offset x, y, weight, - */
  data: Float32Array;
  update(dt: number, texFreq: number, dispersion: number): void;
  /** ACCRA: the copies as the host has summed them, in place of `update` */
  take(data: Float32Array): void;
  render(encoder: GPUCommandEncoder): void;
}
