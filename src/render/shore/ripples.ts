// The rings round whoever wades, moved on the sea's own device (Quality.shoreWater, High and Ultra; docs/research/sea-shore/
// 03-interaction.md 4.4): 256 cells of 10 cm, or 512 of 6.25, round the camera. What goes in is the same list the splashes'
// rings are drawn from (wasm/accra-shore splash.rs); how deep the water is comes with it from the shore's worker. The sea
// reads the picture in its near mesh and its pixels (src/render/gpuocean/ripple.wgsl). Loaded only where there is such a sea.
//
// Cost: nothing in the frame while nothing has gone in for six seconds. Else one or two steps of the whole square (at most
// three: under 40 pictures a second it runs slow rather than do more), 65 or 262 thousand cells at 9 reads each, and one
// pass that writes the picture. 1.6 or 6.5 MB. (TypeScript: WebGPU calls; what is laid where is wasm/accra-shore laid.rs, a call a step.)
import code from './ripples.wgsl?raw';
import type { Deeps, DeepsAsk } from '../../shore/client';
import { built, loadShore, memoryOf } from '../../shore/kernel';
import { memory } from '../../stream/memory';
import { shoreNow } from '../../shore/clock';

const DEEP = 33, STEP = 1 / 120, SLOT = 256, MOST = 64, REST = 6, INST = 12;
export interface RippleSea { gpu: GPUDevice; setRipples(r: { view: GPUTextureView; uniform: GPUBuffer } | null): void }

/** GPUShaderStage.COMPUTE (its type is not in this project's few WebGPU declarations) */
const COMPUTE = 4;

export class Ripples {
  readonly n: number;
  readonly cell: number;
  private readonly pipes: Record<'run' | 'lay' | 'show', GPUComputePipeline>;
  private readonly binds: GPUBindGroup[] = [];
  private readonly own: GPUBuffer[] = [];
  private readonly picture: GPUTexture;
  private readonly sim: GPUBuffer; private readonly deep: GPUBuffer; private readonly blobs: GPUBuffer; private readonly win: GPUBuffer;
  private readonly simData = new ArrayBuffer(SLOT * 3);
  /** a step's numbers in it, whole ones and others (three steps a frame at the most) */
  private readonly simI = [0, 1, 2].map((k) => new Int32Array(this.simData, SLOT * k, 3));
  private readonly simF = [0, 1, 2].map((k) => new Float32Array(this.simData, SLOT * k, 8));
  private readonly winData = new Float32Array(8);
  private deeps: Deeps | null = null;
  /** the square's corner (world x, z): whole cells, moved eight at a time */
  private x = NaN; private z = NaN;
  private turn = 0; private left = 0; private at = 0; private until = -1; private shown = false;
  /** gone in and not yet laid on the water (null: the kernel is still loading, and what falls in till then makes no rings) */
  private in: built.Laid | null = null;
  private heap = new Uint8Array(0);
  /** the clock they run by (s): the page's; the shore's (src/shore/clock.ts) */
  now: () => number = shoreNow;

  constructor(private readonly sea: RippleSea, rings: number) {
    this.n = rings >= 192 ? 512 : 256; this.cell = rings >= 192 ? 0.0625 : 0.1;
    const g = sea.gpu, n = this.n, mod = g.createShaderModule({ code, label: 'ripples' });
    const kinds: GPUBindGroupLayoutEntry[] = [
      { binding: 0, visibility: COMPUTE, buffer: { type: 'uniform', hasDynamicOffset: true, minBindingSize: 32 } },
      { binding: 1, visibility: COMPUTE, buffer: { type: 'read-only-storage' } }, { binding: 2, visibility: COMPUTE, buffer: { type: 'storage' } },
      { binding: 3, visibility: COMPUTE, buffer: { type: 'read-only-storage' } }, { binding: 4, visibility: COMPUTE, buffer: { type: 'read-only-storage' } },
      { binding: 5, visibility: COMPUTE, storageTexture: { access: 'write-only', format: 'rgba16float' } }];
    const layout = g.createBindGroupLayout({ entries: kinds }), pl = g.createPipelineLayout({ bindGroupLayouts: [layout] });
    const pipe = (entryPoint: string) => g.createComputePipeline({ label: `ripples ${entryPoint}`, layout: pl, compute: { module: mod, entryPoint } });
    this.pipes = { run: pipe('run'), lay: pipe('lay'), show: pipe('show') };
    const buf = (size: number, usage: number) => { const b = g.createBuffer({ size, usage: usage | GPUBufferUsage.COPY_DST }); this.own.push(b); return b; };
    const state = [0, 1].map(() => buf(n * n * 8, GPUBufferUsage.STORAGE));
    this.sim = buf(SLOT * 3, GPUBufferUsage.UNIFORM); this.deep = buf(DEEP * DEEP * 4, GPUBufferUsage.STORAGE); this.blobs = buf(MOST * 32, GPUBufferUsage.STORAGE); this.win = buf(32, GPUBufferUsage.UNIFORM);
    this.picture = g.createTexture({ label: 'ripples', size: [n, n], format: 'rgba16float', usage: GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.TEXTURE_BINDING });
    const view = this.picture.createView();
    for (const k of [0, 1]) this.binds.push(g.createBindGroup({ layout, entries: [{ binding: 0, resource: { buffer: this.sim, size: 32 } }, { binding: 1, resource: { buffer: state[k] } }, { binding: 2, resource: { buffer: state[1 - k] } },
      { binding: 3, resource: { buffer: this.deep } }, { binding: 4, resource: { buffer: this.blobs } }, { binding: 5, resource: view }] }));
    memory.add('shore', n * n * 24);
    sea.setRipples({ view, uniform: this.win });
    void loadShore().then(() => { this.in = new built.Laid(MOST); });
  }
  /** the rings of a splash sheet (its floats, from `from` on, `count` of them, times in seconds of this page's clock less `epoch`), about (ox, oz) */
  put(a: Float32Array, from: number, count: number, ox: number, oz: number, epoch: number): void {
    this.in?.put(a.subarray(from * INST, (from + count) * INST), ox, oz, epoch);
  }
  depths(d: Deeps): void { this.deeps = d; this.sea.gpu.queue.writeBuffer(this.deep, 0, d.data as Float32Array<ArrayBuffer>); }
  /** the depths wanted round the camera (a few metres more than the square on every side), while there is something on the water */
  ask(cx: number, cz: number): DeepsAsk {
    const cell = 1.25, half = (cell * (DEEP - 1)) / 2;
    return { x: Math.round((cx - half) / cell) * cell, z: Math.round((cz - half) / cell) * cell, cell, side: DEEP };
  }
  /** the square now: its corner and side (m); side 0 with nothing on the water */
  get square(): readonly [number, number, number] { return [this.x, this.z, this.shown ? this.n * this.cell : 0]; }
  get on(): boolean { return this.shown; }
  /** a frame, before the sea draws its own */
  update(cx: number, cz: number): void {
    const now = this.now(), d = this.deeps;
    if (d && this.in?.waiting()) this.until = now + REST;
    if (now > this.until || !d) {
      if (this.shown) { this.shown = false; this.winData[3] = 0; this.sea.gpu.queue.writeBuffer(this.win, 0, this.winData); }
      this.at = now;
      return;
    }
    const { n, cell } = this, q = this.sea.gpu.queue, wide = n * cell, by = cell * 8, x = Math.round((cx - wide / 2) / by) * by, z = Math.round((cz - wide / 2) / by) * by;
    // (long at rest, or far from where it was: the shift takes the old water out of the square)
    const go = this.shown && Math.abs(x - this.x) < wide && Math.abs(z - this.z) < wide, sx = go ? Math.round((x - this.x) / cell) : n * 2, sz = go ? Math.round((z - this.z) / cell) : n * 2;
    this.left = go ? Math.min(this.left + (now - this.at), 3 * STEP) : STEP;
    this.at = now;
    // (at least one, for what has gone in is laid after it)
    const steps = Math.max(go ? 0 : 1, Math.floor(this.left / STEP + 1e-6));
    if (!steps) return;
    this.left = Math.max(0, this.left - steps * STEP);
    this.x = x; this.z = z; this.shown = true;
    for (let k = 0; k < steps; k++) {
      const i = this.simI[k], f = this.simF[k];
      i[0] = k ? 0 : sx; i[1] = k ? 0 : sz; i[2] = n; f[3] = STEP; f[4] = cell; f[5] = d.cell; f[6] = (x - d.x) / d.cell; f[7] = (z - d.z) / d.cell;
    }
    q.writeBuffer(this.sim, 0, this.simData);
    const m = this.in!.lay(now, x, z, n, cell);
    if (m) {
      if (this.heap.buffer !== memoryOf().buffer) this.heap = new Uint8Array(memoryOf().buffer);
      q.writeBuffer(this.blobs, 0, this.heap, this.in!.read(), m * 32);
    }
    const w = this.winData;
    w[0] = x; w[1] = z; w[2] = 1 / wide; w[3] = 1;
    q.writeBuffer(this.win, 0, w);
    const enc = this.sea.gpu.createCommandEncoder({ label: 'ripples' }), p = enc.beginComputePass(), groups = n / 8;
    for (let k = 0; k < steps; k++) {
      p.setBindGroup(0, this.binds[this.turn], [SLOT * k]);
      p.setPipeline(this.pipes.run); p.dispatchWorkgroups(groups, groups);
      if (!k && m) { p.setPipeline(this.pipes.lay); p.dispatchWorkgroups(m); }
      this.turn = 1 - this.turn;
      if (k === steps - 1) { p.setPipeline(this.pipes.show); p.dispatchWorkgroups(groups, groups); }
    }
    p.end();
    q.submit([enc.finish()]);
  }
  dispose(): void { this.sea.setRipples(null); this.in?.free(); this.in = null; for (const b of this.own) b.destroy(); this.picture.destroy(); memory.add('shore', -this.n * this.n * 24); }
}
