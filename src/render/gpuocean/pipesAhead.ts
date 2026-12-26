// The sea's pipelines, made without stopping the picture (25 Dec 2026). WebGPU makes a pipeline asked for with createRenderPipeline on the one thread
// that draws the page too: the sea's ten took 0.6 to 0.7 s of it at once, the lagoons' four 0.2 s, and the game stood still behind them. Asked for with
// createRenderPipelineAsync they are made on threads of their own. gpuocean's classes ask in their constructors and keep what they get in a field, so:
// they are given this device, which hands each a stand-in and asks for the pipeline off the thread, and `seat` puts the pipelines in the stand-ins' places
// once all are made (host.ts create: nothing draws with the sea before that). One whose layout is left to its shader ('auto') is asked for that layout at once,
// and is made as before: those are small.
type Any = Record<string, unknown>;

export class PipesAhead {
  readonly device: GPUDevice;
  private readonly made = new Map<unknown, Promise<GPURenderPipeline | GPUComputePipeline>>();

  constructor(private readonly own: GPUDevice) {
    const ask = <D extends { layout: unknown }, P extends GPURenderPipeline | GPUComputePipeline>(now: (d: D) => P, ahead: (d: D) => Promise<P>) => (d: D): P => {
      if (d.layout === 'auto') return now(d);
      const stand = {} as P;
      this.made.set(stand, ahead(d));
      return stand;
    };
    const mine: Any = {
      createRenderPipeline: ask((d: GPURenderPipelineDescriptor) => own.createRenderPipeline(d), (d) => own.createRenderPipelineAsync(d)),
      createComputePipeline: ask((d: GPUComputePipelineDescriptor) => own.createComputePipeline(d), (d) => own.createComputePipelineAsync(d)),
    };
    this.device = new Proxy(own, {
      get: (d, k) => {
        if (typeof k === 'string' && k in mine) return mine[k];
        const v = Reflect.get(d, k, d) as unknown;
        return typeof v === 'function' ? (v as (...a: unknown[]) => unknown).bind(d) : v;
      },
    });
  }

  /** once every pipeline is made: they, and the device itself, in the fields of `owners` (and of plain objects in those) that hold a stand-in. Throws what is
   *  wrong with one that could not be made */
  async seat(owners: readonly (object | null | undefined)[]): Promise<void> {
    const made = new Map<unknown, unknown>([[this.device, this.own]]);
    await Promise.all([...this.made].map(async ([stand, p]) => { made.set(stand, await p); }));
    const put = (o: Any, deep: boolean): void => {
      for (const k of Object.keys(o)) {
        const v = o[k];
        if (made.has(v)) o[k] = made.get(v);
        else if (deep && v && Object.getPrototypeOf(v) === Object.prototype) put(v as Any, false);
      }
    };
    for (const o of owners) if (o) put(o as Any, true);
    this.made.clear();
  }
}
