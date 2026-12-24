export class FoamSim {
  constructor(device: GPUDevice, code: string, size?: [number, number]);
  views: GPUTextureView[];
  index: number;
  bind(uniformBuffer: GPUBuffer, waveTexture: GPUTexture | null, simView: GPUTextureView | null, sdfView: GPUTextureView | null, extra?: GPUBindGroupEntry[]): void;
  render(encoder: GPUCommandEncoder, rows?: number): void;
}
