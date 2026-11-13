// GPU time per pass from EXT_disjoint_timer_query_webgl2, where the browser has it: a query around each pass, read
// a few frames later when its result is ready (never waited on), averaged. Off, it costs nothing.
export class GpuTimer {
  private readonly gl: WebGL2RenderingContext;
  private readonly ext: { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number } | null;
  private readonly free: WebGLQuery[] = [];
  private readonly pending: { q: WebGLQuery; name: string }[] = [];
  private open: { q: WebGLQuery; name: string } | null = null;
  readonly ms = new Map<string, number>();
  enabled = false;

  constructor(gl: WebGL2RenderingContext) {
    this.gl = gl;
    this.ext = gl.getExtension('EXT_disjoint_timer_query_webgl2') as never;
  }

  get available(): boolean { return !!this.ext; }

  begin(name: string): void {
    if (!this.enabled || !this.ext) return;
    this.end();
    const q = this.free.pop() ?? this.gl.createQuery()!;
    this.gl.beginQuery(this.ext.TIME_ELAPSED_EXT, q);
    this.open = { q, name };
  }

  end(): void {
    if (!this.open || !this.ext) return;
    this.gl.endQuery(this.ext.TIME_ELAPSED_EXT);
    this.pending.push(this.open);
    this.open = null;
  }

  /** collect what is ready (once a frame) */
  poll(): void {
    if (!this.ext) return;
    const gl = this.gl;
    const disjoint = gl.getParameter(this.ext.GPU_DISJOINT_EXT);
    while (this.pending.length) {
      const p = this.pending[0];
      if (!gl.getQueryParameter(p.q, gl.QUERY_RESULT_AVAILABLE)) break;
      this.pending.shift();
      if (!disjoint) {
        const v = gl.getQueryParameter(p.q, gl.QUERY_RESULT) / 1e6;
        const old = this.ms.get(p.name);
        this.ms.set(p.name, old === undefined ? v : old * 0.92 + v * 0.08);
      }
      this.free.push(p.q);
    }
  }
}
