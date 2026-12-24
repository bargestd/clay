// The wind's own short waves on the GPU (windsea.wgsl; their spectrum: wasm/accra-sea windsea.rs): a compute pass a frame before the
// sea is drawn, and one picture with its smaller copies that the surface, its mesh and its whitecaps read. Without the surf
// (Quality.surf 0) none of it is made.
import * as built from '../../wasm/sea/accra_sea.js';
import code from './windsea.wgsl?raw';
import mipCode from './windseaMip.wgsl?raw';

/** waves a side, sheets, layers of the picture (the sheets, then the first one's heights): windsea.rs, windsea.wgsl */
const N = 256, SHEETS = 3, LAYERS = 4, LEVELS = 9;
/** seconds after which every wave is where it was (windsea.wgsl PERIOD) */
const PERIOD = 240;
/** each sheet's steepness, in `ripple`s, and how far its water goes round: the waves of half a metre to six metres are what one sees of
 *  a sea, and with less of them it was smooth humps with a film on them (Kobina, 23 Dec 2026: "sticky water") */
const SHARE = [[1.05, 1.25], [1.2, 1.15], [1.0, 1.0]];

export class WindSea {
  readonly view: GPUTextureView;
  /** what the shaders read of it (wave_common.wgsl accra.sheets): two rows of four a sheet */
  readonly sheets = new Float32Array(SHEETS * 8);
  private readonly table: Float64Array;
  private readonly uniforms: GPUBuffer[];
  private readonly groups: GPUBindGroup[];
  private readonly steps: { rows: GPUComputePipeline; columns: GPUComputePipeline; settle: GPUComputePipeline; halve: GPUComputePipeline };
  private readonly halves: GPUBindGroup[];
  private readonly texture: GPUTexture;
  private readonly held: GPUBuffer[];
  private readonly row = new Float32Array(8);
  private readonly whole = new Uint32Array(this.row.buffer);
  /** which sheets are set moving this frame: the two of the shortest waves stand while no water is near enough to show them */
  private readonly goes = [true, true, true];
  /** the first sheet as it was last set, for what floats (wasm/accra-sea windsea.rs Heights): cos and sin of its turn, one over its
   *  side (m), how steep, how long its waves are against their own lengths, the clock */
  readonly now = new Float64Array(6);

  constructor(private readonly device: GPUDevice) {
    this.table = built.windsea_sheets();
    const start = built.windsea_start();
    const buffer = (size: number, usage: number): GPUBuffer => device.createBuffer({ size, usage });
    const waves = buffer(start.byteLength, GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST), field = buffer(N * N * 32, GPUBufferUsage.STORAGE);
    device.queue.writeBuffer(waves, 0, start as Float32Array<ArrayBuffer>);
    this.held = [waves, field];
    this.texture = device.createTexture({ size: [N, N, LAYERS], format: 'rgba16float', mipLevelCount: LEVELS, usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.STORAGE_BINDING });
    this.view = this.texture.createView({ dimension: '2d-array' });
    const level = (k: number): GPUTextureView => this.texture.createView({ dimension: '2d-array', baseMipLevel: k, mipLevelCount: 1 });
    const C = GPUShaderStage.COMPUTE;
    const layout = device.createBindGroupLayout({ entries: [
      { binding: 0, visibility: C, buffer: {} },
      { binding: 1, visibility: C, buffer: { type: 'read-only-storage' } },
      { binding: 2, visibility: C, buffer: { type: 'storage' } },
      { binding: 3, visibility: C, storageTexture: { format: 'rgba16float', viewDimension: '2d-array' } },
    ] });
    const module = device.createShaderModule({ code }), mip = device.createShaderModule({ code: mipCode });
    const pipe = (entryPoint: string): GPUComputePipeline => device.createComputePipeline({ layout: device.createPipelineLayout({ bindGroupLayouts: [layout] }), compute: { module, entryPoint } });
    this.steps = { rows: pipe('rows'), columns: pipe('columns'), settle: pipe('settle'), halve: device.createComputePipeline({ layout: 'auto', compute: { module: mip, entryPoint: 'halve' } }) };
    this.uniforms = SHARE.map(() => buffer(32, GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST));
    const top = level(0);
    this.groups = this.uniforms.map((u) => device.createBindGroup({ layout, entries: [
      { binding: 0, resource: { buffer: u } }, { binding: 1, resource: { buffer: waves } }, { binding: 2, resource: { buffer: field } }, { binding: 3, resource: top }] }));
    this.halves = Array.from({ length: LEVELS - 1 }, (_, k) => device.createBindGroup({ layout: this.steps.halve.getBindGroupLayout(0), entries: [
      { binding: 0, resource: level(k) }, { binding: 1, resource: level(k + 1) }] }));
  }

  /** the frame's: `time` (s) the water's clock, `steep` the root of the slopes' mean square of all three sheets together, `long` the
   *  share of the first one, whose waves are the longest, `size` how long the waves are against their own lengths, the way the wind
   *  blows (x, z), the local frame's origin (world x, z), `fine` how wide a pixel is on the nearest water there is in the picture (m).
   *  (TypeScript: three turns a frame, 0.08 us here and 0.12 through the module, timed on 24 Dec 2026) */
  update(time: number, steep: number, long: number, size: number, wx: number, wz: number, ox: number, oz: number, fine: number): void {
    const at = Math.atan2(wz, wx), row = this.row, whole = this.whole, s = this.sheets, tide = Math.sqrt(size);
    for (let i = 0; i < SHEETS; i++) {
      const side = this.table[i * 4] * size, turn = at + this.table[i * 4 + 1], c = Math.cos(turn), n = Math.sin(turn), rough = steep * SHARE[i][0] * (i ? 1 : long);
      // (froth.wgsl windWaves reads a sheet no more where a pixel is 0.12 of its side: none of its waves is left in it. A quarter more than that here, for
      // the water that leans to the eye. The first one's heights the mesh and the foam have: it always goes)
      this.goes[i] = i === 0 || fine < 0.15 * side;
      if (this.goes[i]) {
        // (waves drawn out to `size` times their length go slower than they would at it: the clock is slowed instead)
        row[0] = this.table[i * 4]; row[1] = rough; row[2] = SHARE[i][1]; row[3] = (time / tide) % PERIOD;
        whole[4] = i; whole[5] = whole[6] = whole[7] = 0;
        this.device.queue.writeBuffer(this.uniforms[i], 0, row);
      }
      if (!i) { const a = this.now; a[0] = c; a[1] = n; a[2] = 1 / side; a[3] = rough; a[4] = size; a[5] = (time / tide) % PERIOD; }
      const o = i * 8, u = (ox * c + oz * n) / side, v = (oz * c - ox * n) / side;
      s[o] = c; s[o + 1] = n; s[o + 2] = 1 / side; s[o + 3] = rough * rough;
      s[o + 4] = u - Math.floor(u); s[o + 5] = v - Math.floor(v); s[o + 6] = size; s[o + 7] = SHARE[i][1];
    }
  }

  render(encoder: GPUCommandEncoder): void {
    const pass = encoder.beginComputePass(), p = this.steps;
    for (let i = 0; i < SHEETS; i++) {
      if (!this.goes[i]) continue;
      pass.setBindGroup(0, this.groups[i]);
      pass.setPipeline(p.rows); pass.dispatchWorkgroups(N);
      pass.setPipeline(p.columns); pass.dispatchWorkgroups(N);
      pass.setPipeline(p.settle); pass.dispatchWorkgroups(N / 8, N / 8);
    }
    pass.setPipeline(p.halve);
    for (let k = 0; k < this.halves.length; k++) { const n = Math.ceil((N >> (k + 1)) / 8); pass.setBindGroup(0, this.halves[k]); pass.dispatchWorkgroups(n, n, LAYERS); }
    pass.end();
  }

  /** bytes it holds on its device */
  get bytes(): number { return N * N * (LAYERS * 8 * 4 / 3 + 32 + SHEETS * 8); }
  dispose(): void { this.texture.destroy(); for (const b of [...this.held, ...this.uniforms]) b.destroy(); }
}
