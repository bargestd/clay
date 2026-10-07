// Performance overlay (docs/ARCHITECTURE.md §9): fps + 1% low, frame-time graph, draw calls and triangles, GPU memory
// estimate, streaming + worker queues, GPU time (EXT_disjoint_timer_query_webgl2 where the browser exposes it).
import type * as THREE from 'three';
import type { StreamStats } from '../stream/streaming';
import { memory } from '../stream/memory';

const N = 600;

export class FrameStats {
  private times = new Float32Array(N);
  private n = 0;
  private i = 0;

  push(ms: number): void {
    this.times[this.i] = ms;
    this.i = (this.i + 1) % N;
    this.n = Math.min(this.n + 1, N);
  }

  /** fps over the window, 1% low fps (mean of the slowest 1% of frames), worst frame. */
  summary(): { fps: number; low1: number; worst: number; avgMs: number } {
    if (!this.n) return { fps: 0, low1: 0, worst: 0, avgMs: 0 };
    const a = Array.from(this.times.subarray(0, this.n)).sort((x, y) => y - x);
    const k = Math.max(1, Math.floor(this.n / 100));
    const slow = a.slice(0, k).reduce((s, v) => s + v, 0) / k;
    const avg = a.reduce((s, v) => s + v, 0) / this.n;
    return { fps: 1000 / avg, low1: 1000 / slow, worst: a[0], avgMs: avg };
  }

  recent(count: number): number[] {
    const out: number[] = [];
    for (let k = Math.min(count, this.n); k > 0; k--) out.push(this.times[(this.i - k + N) % N]);
    return out;
  }
}

/** GPU frame time via timer queries; null when unavailable (e.g. most Safari builds). */
export class GpuTimer {
  private ext: { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number } | null;
  private pending: WebGLQuery[] = [];
  private active: WebGLQuery | null = null;
  last = -1;

  constructor(private readonly gl: WebGL2RenderingContext) {
    this.ext = gl.getExtension('EXT_disjoint_timer_query_webgl2') as { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number } | null;
  }

  get available(): boolean { return this.ext !== null; }

  begin(): void {
    if (!this.ext || this.active) return;
    const q = this.gl.createQuery();
    if (!q) return;
    this.gl.beginQuery(this.ext.TIME_ELAPSED_EXT, q);
    this.active = q;
  }

  end(): void {
    if (!this.ext || !this.active) return;
    this.gl.endQuery(this.ext.TIME_ELAPSED_EXT);
    this.pending.push(this.active);
    this.active = null;
    while (this.pending.length) {
      const q = this.pending[0];
      if (!this.gl.getQueryParameter(q, this.gl.QUERY_RESULT_AVAILABLE)) break;
      const disjoint = this.gl.getParameter(this.ext.GPU_DISJOINT_EXT) as boolean;
      if (!disjoint) this.last = (this.gl.getQueryParameter(q, this.gl.QUERY_RESULT) as number) / 1e6;
      this.gl.deleteQuery(q);
      this.pending.shift();
    }
  }
}

export class PerfOverlay {
  private readonly el: HTMLDivElement;
  private readonly text: HTMLPreElement;
  private readonly graph: HTMLCanvasElement;
  private t = 0;
  visible: boolean;

  constructor(root: HTMLElement, private readonly frames: FrameStats, private readonly gpu: GpuTimer, show: boolean) {
    this.el = document.createElement('div');
    this.el.id = 'perf';
    this.el.className = 'panel';
    this.text = document.createElement('pre');
    this.graph = document.createElement('canvas');
    this.graph.width = 240; this.graph.height = 48;
    this.el.append(this.text, this.graph);
    root.appendChild(this.el);
    this.visible = show;
    this.el.style.display = show ? 'block' : 'none';
  }

  toggle(): void {
    this.visible = !this.visible;
    this.el.style.display = this.visible ? 'block' : 'none';
  }

  /** true when the overlay will redraw this frame (callers skip building its inputs otherwise) */
  due(dt: number): boolean {
    this.t += dt;
    return this.visible && this.t >= 0.5;
  }

  update(info: THREE.WebGLInfo, s: StreamStats, extra: Record<string, string>): void {
    this.t = 0;
    const f = this.frames.summary();
    const heap = (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory?.usedJSHeapSize;
    const lines = [
      `fps ${f.fps.toFixed(0)}  1% low ${f.low1.toFixed(0)}  worst ${f.worst.toFixed(1)} ms`,
      `gpu ${this.gpu.available ? (this.gpu.last >= 0 ? this.gpu.last.toFixed(2) + ' ms' : '…') : 'n/a'}  cpu frame ${f.avgMs.toFixed(1)} ms`,
      `draws ${info.render.calls}  tris ${(info.render.triangles / 1e6).toFixed(2)} M`,
      `gpu mem ~${(memory.total() / 1048576).toFixed(0)} MB  (geo ${s.geometryMB.toFixed(0)} MB)` + (heap ? `  heap ${(heap / 1048576).toFixed(0)} MB` : ''),
      `chunks ${s.ready} ready, ${s.queued} queued, ${s.inFlight} in flight, ${s.uploadsPending} to upload`,
      `buildings ${s.buildings.toLocaleString()}  radius ${(s.loadRadius / 1000).toFixed(1)} km`,
      `gen ${s.usPerBuilding.toFixed(1)} µs/bldg  ${s.genMsAvg.toFixed(1)} ms/chunk  pack ${s.fetchMsAvg.toFixed(0)} ms`,
      `upload ${s.uploadedMBFrame.toFixed(2)} MB this frame`,
      ...Object.entries(extra).map(([k, v]) => `${k} ${v}`),
    ];
    this.text.textContent = lines.join('\n');
    const g = this.graph.getContext('2d');
    if (!g) return;
    const ms = this.frames.recent(this.graph.width);
    g.clearRect(0, 0, this.graph.width, this.graph.height);
    g.fillStyle = 'rgba(255,255,255,0.12)';
    g.fillRect(0, this.graph.height - (16.7 / 50) * this.graph.height, this.graph.width, 1);
    g.fillRect(0, this.graph.height - (33.3 / 50) * this.graph.height, this.graph.width, 1);
    ms.forEach((v, k) => {
      g.fillStyle = v > 33.3 ? '#ff5a4a' : v > 16.9 ? '#ffb84a' : '#5ad17a';
      const h = Math.min(this.graph.height, (v / 50) * this.graph.height);
      g.fillRect(k, this.graph.height - h, 1, h);
    });
  }
}
