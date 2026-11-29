import type * as THREE from 'three';

/** GPU frame time via EXT_disjoint_timer_query_webgl2 (null where unsupported). */
export class GpuTimer {
  private gl: WebGL2RenderingContext;
  private ext: { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number } | null;
  private queries: WebGLQuery[] = [];
  private active: WebGLQuery | null = null;
  ms: number | null = null;

  constructor(renderer: THREE.WebGLRenderer) {
    this.gl = renderer.getContext() as WebGL2RenderingContext;
    this.ext = this.gl.getExtension('EXT_disjoint_timer_query_webgl2');
  }

  begin() {
    if (!this.ext || this.active) return;
    const q = this.gl.createQuery();
    if (!q) return;
    this.gl.beginQuery(this.ext.TIME_ELAPSED_EXT, q);
    this.active = q;
  }

  end() {
    if (!this.ext || !this.active) return;
    this.gl.endQuery(this.ext.TIME_ELAPSED_EXT);
    this.queries.push(this.active);
    this.active = null;
    // Collect finished queries (results arrive a few frames late).
    while (this.queries.length) {
      const q = this.queries[0];
      if (!this.gl.getQueryParameter(q, this.gl.QUERY_RESULT_AVAILABLE)) break;
      const disjoint = this.gl.getParameter(this.ext.GPU_DISJOINT_EXT);
      const ns = this.gl.getQueryParameter(q, this.gl.QUERY_RESULT) as number;
      if (!disjoint) this.ms = this.ms === null ? ns / 1e6 : this.ms * 0.9 + (ns / 1e6) * 0.1;
      this.gl.deleteQuery(q);
      this.queries.shift();
    }
  }
}
