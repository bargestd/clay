// The columns of the surf's own mesh (surfMesh.wgsl Column, cs_columns). Where the wave's crest is, how high it stands, how broken it is, how
// it falls and the curve of its front are the same for all 65 rows of a column, and every vertex worked them out for itself (23 Dec 2026). One
// compute pass a frame, before the sea is drawn, does it once for each column of each strip and leaves it in a buffer the mesh's vertices read.
// It runs the sea's own shader with the constants the surface has, and is given the surface's own uniforms, textures and samplers: the same
// functions on the same numbers. No strip: no pass. Without the surf (Quality.surf 0) none of it is made.
import type { Ocean } from './vendor/ocean';

/** the most strips there are (wasm/accra-sea swell.rs strips) and the columns one workgroup does: STRIPS and cs_columns in surfMesh.wgsl */
const STRIPS = 10, GROUP = 32;
/** a wave's front has this many rows (surfMesh.wgsl FRONT_ROWS), and a column this many bytes (Column there) */
const FRONT = 26, BYTES = Math.ceil((96 + FRONT * 20) / 16) * 16;

export class SurfColumns {
  /** what the mesh's vertices read (vendor/ocean.js, binding 30): column after column, the strips of each side by side */
  readonly buffer: GPUBuffer;
  private readonly columns: number;
  private pipeline!: GPUComputePipeline;
  private group!: GPUBindGroup;

  /** where they stand (surfMesh.wgsl along) */
  readonly along: GPUBuffer;

  /** `along` (wasm/accra-sea lod.rs): each one's metres along the shore and the width of its cell. The buffers are made first, for the ocean's
   *  own bindings have them; `bind` after them */
  constructor(private readonly device: GPUDevice, along: Float32Array<ArrayBuffer>) {
    this.columns = along.length / 2;
    this.along = device.createBuffer({ size: along.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
    device.queue.writeBuffer(this.along, 0, along);
    this.buffer = device.createBuffer({ size: this.columns * STRIPS * BYTES, usage: GPUBufferUsage.STORAGE });
  }

  /** its pipeline and what that reads: the ocean's own shader and resources */
  bind(ocean: Ocean): void {
    const device = this.device, visibility = GPUShaderStage.COMPUTE, { module, constants, entries } = ocean.shader;
    const reads: GPUBindGroupLayoutEntry[] = [
      { binding: 0, visibility, buffer: {} },
      { binding: 1, visibility, sampler: {} },
      { binding: 9, visibility, texture: {} },
      { binding: 10, visibility, texture: { sampleType: 'unfilterable-float' } },
      { binding: 16, visibility, buffer: {} },
      { binding: 19, visibility, texture: {} },
      { binding: 20, visibility, texture: { viewDimension: '2d-array' } },
      { binding: 26, visibility, texture: { viewDimension: '2d-array' } },
      { binding: 28, visibility, sampler: {} },
    ];
    const layout = device.createBindGroupLayout({ entries: [...reads,
      { binding: 31, visibility, buffer: { type: 'storage' } },
      { binding: 32, visibility, buffer: { type: 'read-only-storage' } }] });
    this.pipeline = device.createComputePipeline({ layout: device.createPipelineLayout({ bindGroupLayouts: [layout] }), compute: { module, entryPoint: 'cs_columns', constants } });
    this.group = device.createBindGroup({ layout, entries: [...entries.filter((e) => reads.some((r) => r.binding === e.binding)),
      { binding: 31, resource: { buffer: this.buffer } }, { binding: 32, resource: { buffer: this.along } }] });
  }

  /** the columns of this frame's strips: after the frame's uniforms and textures are sent, before the sea is drawn */
  render(encoder: GPUCommandEncoder, strips: number): void {
    const pass = encoder.beginComputePass();
    pass.setPipeline(this.pipeline);
    pass.setBindGroup(0, this.group);
    pass.dispatchWorkgroups(Math.ceil(this.columns / GROUP), Math.min(strips, STRIPS));
    pass.end();
  }

  /** bytes it holds on its device */
  get bytes(): number { return this.columns * STRIPS * BYTES; }
  dispose(): void { this.buffer.destroy(); this.along.destroy(); }
}
