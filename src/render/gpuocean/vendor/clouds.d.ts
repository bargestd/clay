import type { OceanParams } from './types';
export class Clouds {
  /** ACCRA: CloudUniforms (shaders/atmosphere.wgsl) as last sent */
  data: Float32Array;
  constructor(device: GPUDevice);
  buffer: GPUBuffer;
  update(dt: number, p: OceanParams, eye: ArrayLike<number>, heightPx: number, fovY: number): void;
}
