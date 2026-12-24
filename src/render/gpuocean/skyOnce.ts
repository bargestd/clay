// The sky's state, worked out once a frame and not once a pixel (skyOnce.wgsl): one compute step of one invocation, over the ocean's own
// shader and uniforms, into 224 bytes the pixels read (vendor/ocean.js, binding 33). The buffer is made first, for the ocean's bindings have
// it; `bind` after them.
import type { Ocean } from './vendor/ocean';

/** the bytes of SkyState (vendor/shaders/atmosphere.wgsl) */
const BYTES = 224;

export class SkyOnce {
  readonly buffer: GPUBuffer;
  private pipeline!: GPUComputePipeline;
  private group!: GPUBindGroup;

  constructor(private readonly device: GPUDevice) {
    this.buffer = device.createBuffer({ label: 'sky state', size: BYTES, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.UNIFORM });
  }

  bind(ocean: Ocean): void {
    const { module, entries } = ocean.shader, visibility = GPUShaderStage.COMPUTE;
    const layout = this.device.createBindGroupLayout({ entries: [{ binding: 0, visibility, buffer: {} }, { binding: 15, visibility, buffer: {} },
      { binding: 34, visibility, buffer: { type: 'storage' } }] });
    this.pipeline = this.device.createComputePipeline({ layout: this.device.createPipelineLayout({ bindGroupLayouts: [layout] }), compute: { module, entryPoint: 'cs_sky' } });
    this.group = this.device.createBindGroup({ layout, entries: [...entries.filter((e) => e.binding === 0 || e.binding === 15), { binding: 34, resource: { buffer: this.buffer } }] });
  }

  /** after the frame's uniforms are sent, before the sea is drawn */
  render(encoder: GPUCommandEncoder): void {
    const pass = encoder.beginComputePass();
    pass.setPipeline(this.pipeline);
    pass.setBindGroup(0, this.group);
    pass.dispatchWorkgroups(1);
    pass.end();
  }

  dispose(): void { this.buffer.destroy(); }
}
