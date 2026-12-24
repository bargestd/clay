// The drops of spray (surfMesh.wgsl dropAt), each worked out once a frame before the sea is drawn. Every corner of every square did it for itself,
// four times over, and most drops are nowhere at any one moment (24 Dec 2026). One pass works them all out, 32 to a group, and leaves a bit for each
// that there is; a second turns the bits into a list of them in their own order, and says to the draw how many. The page never learns how many: nothing is read back.
// It runs the sea's own shader with the constants the surface has, as surfColumns.ts does. No drops: no pass.
import type { Ocean } from './vendor/ocean';

/** a drop's bytes (surfMesh.wgsl Drop), how many one group does (cs_drops; and words, cs_dropList), and where the list begins (DROPS_AT) */
const BYTES = 96, GROUP = 32, WORDS = 64, HEAD = 384;

export class SprayDrops {
  /** what the corners read (vendor/ocean.js, bindings 34 and 35): the drops; what the draw is told (4 numbers), the bits, the list */
  readonly drops: GPUBuffer;
  readonly list: GPUBuffer;
  private made!: { drops: GPUComputePipeline; list: GPUComputePipeline };
  private group!: GPUBindGroup;

  /** `most` (Quality.surf): room for as many. The buffers first, for the ocean's own bindings have them; `bind` after them */
  constructor(private readonly device: GPUDevice, most: number) {
    this.drops = device.createBuffer({ size: Math.max(1, most) * BYTES, usage: GPUBufferUsage.STORAGE });
    this.list = device.createBuffer({ size: (HEAD + most) * 4, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.INDIRECT });
  }

  bind(ocean: Ocean): void {
    const device = this.device, visibility = GPUShaderStage.COMPUTE, { module, constants, entries } = ocean.shader;
    const reads: GPUBindGroupLayoutEntry[] = [
      { binding: 0, visibility, buffer: {} },
      { binding: 1, visibility, sampler: {} },
      ...[9, 13, 14, 17, 19].map((binding) => ({ binding, visibility, texture: {} })),
      { binding: 10, visibility, texture: { sampleType: 'unfilterable-float' } },
      { binding: 16, visibility, buffer: {} },
      { binding: 20, visibility, texture: { viewDimension: '2d-array' } },
      { binding: 26, visibility, texture: { viewDimension: '2d-array' } },
      { binding: 28, visibility, sampler: {} },
    ];
    const layout = device.createBindGroupLayout({ entries: [...reads,
      { binding: 36, visibility, buffer: { type: 'storage' } }, { binding: 37, visibility, buffer: { type: 'storage' } }] });
    const pipe = (entryPoint: string): GPUComputePipeline => device.createComputePipeline({ layout: device.createPipelineLayout({ bindGroupLayouts: [layout] }), compute: { module, entryPoint, constants } });
    this.made = { drops: pipe('cs_drops'), list: pipe('cs_dropList') };
    this.group = device.createBindGroup({ layout, entries: [...entries.filter((e) => reads.some((r) => r.binding === e.binding)),
      { binding: 36, resource: { buffer: this.drops } }, { binding: 37, resource: { buffer: this.list } }] });
  }

  /** this frame's `n`: after the frame's uniforms and textures are sent, before the sea is drawn */
  render(encoder: GPUCommandEncoder, n: number): void {
    const words = Math.ceil(n / GROUP), pass = encoder.beginComputePass();
    pass.setBindGroup(0, this.group);
    pass.setPipeline(this.made.drops); pass.dispatchWorkgroups(words);
    pass.setPipeline(this.made.list); pass.dispatchWorkgroups(Math.ceil(words / WORDS));
    pass.end();
  }

  /** bytes it holds on its device */
  get bytes(): number { return this.drops.size + this.list.size; }
  dispose(): void { this.drops.destroy(); this.list.destroy(); }
}
