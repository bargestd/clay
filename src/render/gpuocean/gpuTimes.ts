// How long each of the sea's passes takes on the graphics card (ms), told by the card itself: gpuocean's own way of asking (its
// src/gputimer.js), put round every pass a frame encodes without its code knowing. Dev only: nothing of it is made unless it was asked
// for (OceanHost `times`; the surf page's settings pane, `__surf.sea.ocean.times`). (TypeScript: browser calls, a dozen numbers a frame.)
const MOST = 24, KEEP = 90;
/** whether a sea made from now on can be timed (its device has to be asked for it when it is made) */
export const seaTimes = { want: false };

export class GpuTimes {
  /** the passes' names, in the order they are drawn, and what each took of late (ms) */
  readonly names: string[] = [];
  readonly ms: number[] = [];
  /** what the next passes are for */
  next = '';
  private readonly set: GPUQuerySet;
  private readonly resolve: GPUBuffer;
  private readonly free: GPUBuffer[];
  private readonly held = new Map<string, number[]>();
  private now: string[] = [];
  private to: GPUBuffer | null = null;

  constructor(private readonly device: GPUDevice) {
    this.set = device.createQuerySet({ type: 'timestamp', count: MOST * 2 });
    this.resolve = device.createBuffer({ size: MOST * 16, usage: GPUBufferUsage.QUERY_RESOLVE | GPUBufferUsage.COPY_SRC });
    this.free = [0, 1, 2].map(() => device.createBuffer({ size: MOST * 16, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ }));
  }
  /** has every pass of this encoder timed, from here on */
  watch(e: GPUCommandEncoder): void {
    this.now = [];
    const render = e.beginRenderPass.bind(e), compute = e.beginComputePass.bind(e);
    const at = (): GPURenderPassTimestampWrites | undefined => {
      const k = this.now.length;
      if (k >= MOST) return undefined;
      this.now.push(this.next);
      return { querySet: this.set, beginningOfPassWriteIndex: k * 2, endOfPassWriteIndex: k * 2 + 1 };
    };
    e.beginRenderPass = (d) => { const w = at(); return render(w ? { ...d, timestampWrites: w } : d); };
    e.beginComputePass = (d) => { const w = at(); return compute(w ? { ...d, timestampWrites: w } : d); };
  }
  /** after the last pass, before it is sent */
  close(e: GPUCommandEncoder): void {
    if (!this.now.length || !(this.to = this.free.pop() ?? null)) return;
    e.resolveQuerySet(this.set, 0, this.now.length * 2, this.resolve, 0);
    e.copyBufferToBuffer(this.resolve, 0, this.to, 0, MOST * 16);
  }
  /** once it is sent: read when the card is done with it, a frame or two on */
  read(): void {
    const b = this.to, now = this.now;
    this.to = null;
    if (!b) return;
    b.mapAsync(1 /* GPUMapMode.READ */).then(() => {
      const t = new BigUint64Array(b.getMappedRange().slice(0)), sum = new Map<string, number>();
      b.unmap(); this.free.push(b);
      for (let k = 0; k < now.length; k++) {
        const d = Number(t[k * 2 + 1] - t[k * 2]) / 1e6;
        if (d >= 0 && d < 1000) sum.set(now[k], (sum.get(now[k]) ?? 0) + d);
      }
      this.names.length = this.ms.length = 0;
      for (const [n, d] of sum) {
        let h = this.held.get(n);
        if (!h) this.held.set(n, (h = []));
        h.push(d); if (h.length > KEEP) h.shift();
        this.names.push(n); this.ms.push([...h].sort((p, q) => p - q)[h.length >> 1]);
      }
    }).catch(() => { this.free.push(b); });
  }
  /** all of it together (ms) */
  get total(): number { return this.ms.reduce((a, b) => a + b, 0); }
  reset(): void { this.held.clear(); }
}
