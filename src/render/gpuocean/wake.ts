// The wakes on the GPU (wake.wgsl): before the sea is drawn, one pass over the picture for the boats under way that are near (their
// trails: wasm/accra-sea run.rs, by src/render/water/boatRuns.ts), and its three smaller copies. No boat near: no pass, and the sea
// reads none of it. Without Quality.wakes none of this is made.
import code from './wake.wgsl?raw';
import mipCode from './windseaMip.wgsl?raw';

/** the picture's width and a tile's side (texels: two tiles to a row, and one row where there are no more than two), its smaller copies; the places of a trail, and the strips' and the waves' cells: wake.wgsl */
const SIDE = 1536, TEXELS = 768, LEVELS = 4, NODES = 80, ANGLES = 56, ALONG = 20, ACROSS = 26;
/** the most wakes the picture holds, and the numbers of each (run.rs TRAIL) */
export const MOST_WAKES = 4;
const TRAIL = 328;

/** two triangles a cell of a sheet `rows` by `across` places */
function cells(rows: number, across: number): Uint16Array<ArrayBuffer> {
  const out = new Uint16Array((rows - 1) * (across - 1) * 6);
  let o = 0;
  for (let r = 0; r < rows - 1; r++) for (let c = 0; c < across - 1; c++) { const a = r * across + c, b = a + across; out.set([a, b, a + 1, a + 1, b, b + 1], o); o += 6; }
  return out;
}

export class Wakes {
  readonly view: GPUTextureView;
  readonly highView: GPUTextureView;
  /** how many are drawn a frame, the tiles they lie on (world x, z of the corner, 1 / its side: 3 a wake) */
  count = 0;
  readonly tiles = new Float64Array(MOST_WAKES * 3);
  private readonly textures: GPUTexture[];
  private readonly buffers: GPUBuffer[];
  private readonly group: GPUBindGroup;
  private readonly waves: GPURenderPipeline;
  private readonly wash: GPURenderPipeline;
  private readonly halve: GPUComputePipeline;
  private readonly halves: GPUBindGroup[];
  private readonly pass: GPURenderPassDescriptor;
  private readonly sizes: [number, number];

  private readonly rows: number;

  /** `most` Quality.wakes: how many it will be asked for */
  constructor(private readonly device: GPUDevice, private readonly most = MOST_WAKES) {
    this.rows = most > 2 ? 2 : 1;
    const V = GPUTextureUsage, B = GPUBufferUsage;
    const lean = device.createTexture({ size: [SIDE, TEXELS * this.rows], format: 'rgba16float', mipLevelCount: LEVELS, usage: V.RENDER_ATTACHMENT | V.TEXTURE_BINDING | V.STORAGE_BINDING });
    const high = device.createTexture({ size: [SIDE, TEXELS * this.rows], format: 'r16float', usage: V.RENDER_ATTACHMENT | V.TEXTURE_BINDING });
    this.textures = [lean, high];
    this.view = lean.createView();
    this.highView = high.createView();
    const send = (d: Uint16Array<ArrayBuffer>): GPUBuffer => { const b = device.createBuffer({ size: d.byteLength, usage: B.INDEX | B.COPY_DST }); device.queue.writeBuffer(b, 0, d); return b; };
    const waves = cells(NODES, ANGLES + 1), wash = cells(ALONG + NODES, ACROSS + 1);
    this.sizes = [waves.length, wash.length];
    this.buffers = [device.createBuffer({ size: MOST_WAKES * TRAIL * 4, usage: B.STORAGE | B.COPY_DST }), send(waves), send(wash)];
    const layout = device.createBindGroupLayout({ entries: [{ binding: 0, visibility: GPUShaderStage.VERTEX, buffer: { type: 'read-only-storage' } }] });
    this.group = device.createBindGroup({ layout, entries: [{ binding: 0, resource: { buffer: this.buffers[0] } }] });
    const module = device.createShaderModule({ code }), add: GPUBlendComponent = { srcFactor: 'one', dstFactor: 'one', operation: 'add' }, blend = { color: add, alpha: add };
    const pipe = (part: string): GPURenderPipeline => device.createRenderPipeline({
      layout: device.createPipelineLayout({ bindGroupLayouts: [layout] }),
      vertex: { module, entryPoint: `vs_${part}` },
      fragment: { module, entryPoint: `fs_${part}`, targets: [{ format: 'rgba16float', blend }, { format: 'r16float', blend }] },
      primitive: { topology: 'triangle-list' },
    });
    this.waves = pipe('wave');
    this.wash = pipe('wash');
    this.halve = device.createComputePipeline({ layout: 'auto', compute: { module: device.createShaderModule({ code: mipCode }), entryPoint: 'halve' } });
    const level = (k: number): GPUTextureView => lean.createView({ dimension: '2d-array', baseMipLevel: k, mipLevelCount: 1 });
    this.halves = Array.from({ length: LEVELS - 1 }, (_, k) => device.createBindGroup({ layout: this.halve.getBindGroupLayout(0), entries: [{ binding: 0, resource: level(k) }, { binding: 1, resource: level(k + 1) }] }));
    const clear = { loadOp: 'clear', storeOp: 'store', clearValue: { r: 0, g: 0, b: 0, a: 0 } } as const;
    this.pass = { colorAttachments: [{ view: lean.createView({ baseMipLevel: 0, mipLevelCount: 1 }), ...clear }, { view: this.highView, ...clear }] };
  }

  /** the wakes of this frame: a trail each (TRAIL numbers) and where its tile lies (4: world x, z of the corner, 1 / its side, whose) */
  set(trail: Float32Array, tiles: Float64Array, n: number): void {
    this.count = Math.min(n, this.most, MOST_WAKES);
    if (!this.count) return;
    for (let i = 0; i < this.count; i++) for (let k = 0; k < 3; k++) this.tiles[i * 3 + k] = tiles[i * 4 + k];
    this.device.queue.writeBuffer(this.buffers[0], 0, trail as Float32Array<ArrayBuffer>, 0, this.count * TRAIL);
  }

  render(encoder: GPUCommandEncoder): void {
    if (!this.count) return;
    const p = encoder.beginRenderPass(this.pass);
    p.setBindGroup(0, this.group);
    for (let i = 0; i < this.count; i++) {
      const x = (i & 1) * TEXELS, y = (i >> 1) * TEXELS;
      p.setViewport(x, y, TEXELS, TEXELS, 0, 1);
      p.setScissorRect(x, y, TEXELS, TEXELS);
      p.setPipeline(this.waves);
      p.setIndexBuffer(this.buffers[1], 'uint16');
      p.drawIndexed(this.sizes[0], 2, 0, 0, i * 2);
      p.setPipeline(this.wash);
      p.setIndexBuffer(this.buffers[2], 'uint16');
      p.drawIndexed(this.sizes[1], 1, 0, 0, i);
    }
    p.end();
    const c = encoder.beginComputePass(), rows = this.count > 2 ? 2 : 1, wide = this.count > 1 ? 2 : 1;
    c.setPipeline(this.halve);
    for (let k = 0; k < this.halves.length; k++) { const n = (TEXELS >> (k + 1)) / 8; c.setBindGroup(0, this.halves[k]); c.dispatchWorkgroups(n * wide, n * rows, 1); }
    c.end();
  }

  /** triangles a frame, and the bytes it holds on its device */
  get triangles(): number { return this.count * (this.sizes[0] * 2 + this.sizes[1]) / 3; }
  get bytes(): number { return SIDE * TEXELS * this.rows * (8 * 1.33 + 2) + MOST_WAKES * TRAIL * 4; }
  dispose(): void { for (const t of [...this.textures, ...this.buffers]) t.destroy(); }
}
