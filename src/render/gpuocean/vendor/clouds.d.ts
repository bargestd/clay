import type { OceanParams } from './types';
export class Clouds {
  constructor(device: GPUDevice);
  buffer: GPUBuffer;
  update(dt: number, p: OceanParams, eye: ArrayLike<number>, heightPx: number, fovY: number): void;
}
