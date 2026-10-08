// Benchmark flight (docs/ARCHITECTURE.md §9): CBD (Makola) -> Kwame Nkrumah Avenue -> Circle -> Ring Road Central ->
// Independence Avenue -> Liberation Road -> Airport City, 150 m above ground at 70 m/s. Waypoints come from OSM road
// geometry (local metres, x east / y north), so the path is fixed across data rebuilds.
import * as THREE from 'three';
import type { TerrainSampler } from '../gen/terrainSampler';

export const BENCH_PATH: [number, number][] = [
  [1451.5, -6845.2], [1040.1, -6637.3], [1017.4, -6429.1], [953.1, -6183.1], [910.0, -6023.4], [841.5, -5766.8],
  [790.7, -5590.1], [737.5, -5389.5], [679.2, -5189.8], [619.0, -4973.9], [569.7, -4791.7], [509.7, -4467.6],
  [778.7, -4382.5], [973.1, -4332.0], [1218.4, -4284.0], [1397.1, -4250.5], [1635.5, -4192.6], [1806.2, -4153.2],
  [2068.0, -4090.3], [2415.3, -3975.4], [2817.3, -3950.2], [3075.6, -4075.2], [3405.2, -3981.4], [3554.1, -3688.0],
  [3691.9, -3406.9], [3826.0, -3043.6], [3913.5, -2833.4], [3992.6, -2640.7], [4083.8, -2502.3], [4200.9, -2347.3],
  [4328.4, -2079.6], [4356.0, -1927.2], [4402.0, -1726.0], [4480.3, -1451.0], [4528.3, -1233.2], [4730.8, -851.3],
];
export const BENCH_AGL = 150;
export const BENCH_SPEED = 70;

export interface BenchSample {
  ms: number; calls: number; tris: number; buildings: number; ready: number; queued: number; upMB: number; gpuMs: number;
  attached: number; streamPass: boolean; heapMB: number;
  /** shader programs compiled so far (a jump = a compile mid-flight), terrain nodes drawn, camera x / y (local) */
  programs?: number; nodes?: number; x?: number; y?: number;
}

export interface BenchResult {
  path: string;
  preset: string;
  durationS: number;
  frames: number;
  fpsAvg: number;
  low1Fps: number;
  p50Ms: number;
  p95Ms: number;
  p99Ms: number;
  worstMs: number;
  framesOver33ms: number;
  framesOver50ms: number;
  drawCallsAvg: number;
  drawCallsMax: number;
  trianglesAvgM: number;
  trianglesMaxM: number;
  buildingsMax: number;
  gpuMemMaxMB: number;
  gpuMsAvg: number | null;
  genUsPerBuilding: number;
  queueMax: number;
  longFrames: (BenchSample & { t: number })[];
  viewport: string;
  pixelRatio: number;
  gpu: string;
  userAgent: string;
}

export class BenchFlight {
  private pts: THREE.Vector3[] = [];
  private curve: THREE.CatmullRomCurve3;
  private length: number;
  private s = 0;
  private samples: BenchSample[] = [];
  private t = 0;
  done = false;

  constructor(private readonly terrain: TerrainSampler) {
    // ground under the path, smoothed so the camera doesn't bob over every roof-sized bump
    const raw = BENCH_PATH.map(([x, y]) => new THREE.Vector3(x, 0, -y));
    this.curve = new THREE.CatmullRomCurve3(raw, false, 'centripetal');
    this.length = this.curve.getLength();
    const n = Math.ceil(this.length / 25);
    const g = new Float32Array(n + 1);
    for (let k = 0; k <= n; k++) {
      const p = this.curve.getPointAt(k / n);
      g[k] = Math.max(terrain.heightAt(p.x, -p.z), 0);
    }
    const w = 12; // +-300 m running mean
    for (let k = 0; k <= n; k++) {
      let s = 0, c = 0;
      for (let d = -w; d <= w; d++) { const i = Math.min(n, Math.max(0, k + d)); s += g[i]; c++; }
      const p = this.curve.getPointAt(k / n);
      this.pts.push(new THREE.Vector3(p.x, s / c + BENCH_AGL, p.z));
    }
    this.curve = new THREE.CatmullRomCurve3(this.pts, false, 'centripetal');
    this.length = this.curve.getLength();
  }

  get durationS(): number { return this.length / BENCH_SPEED; }

  /** Place the camera at the start, looking along the path. */
  start(camera: THREE.PerspectiveCamera): void {
    this.s = 0; this.t = 0; this.samples = []; this.done = false;
    this.pose(camera, 0);
  }

  update(camera: THREE.PerspectiveCamera, dt: number, sample: BenchSample): void {
    if (this.done) return;
    this.t += dt;
    this.samples.push(sample);
    this.s += BENCH_SPEED * dt;
    if (this.s >= this.length) { this.done = true; return; }
    this.pose(camera, this.s / this.length);
  }

  private pose(camera: THREE.PerspectiveCamera, u: number): void {
    const p = this.curve.getPointAt(u);
    const ahead = this.curve.getPointAt(Math.min(1, u + 200 / this.length));
    camera.position.copy(p);
    const yaw = Math.atan2(-(ahead.x - p.x), -(ahead.z - p.z));
    camera.rotation.order = 'YXZ';
    camera.rotation.set(-0.21, yaw, 0);
    camera.updateMatrixWorld();
  }

  result(meta: { preset: string; gpuMemMaxMB: number; genUsPerBuilding: number; gpu: string; pixelRatio: number }): BenchResult {
    const S = this.samples;
    const ms = S.map((s) => s.ms);
    const sorted = [...ms].sort((a, b) => a - b);
    const pct = (p: number) => sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))];
    const k = Math.max(1, Math.floor(ms.length / 100));
    const worst1 = [...sorted].reverse().slice(0, k);
    let tAcc = 0, over33 = 0, over50 = 0;
    for (const m of ms) { tAcc += m; if (tAcc > 2000) { if (m > 33.3) over33++; if (m > 50) over50++; } }
    const avg = (f: (s: BenchSample) => number) => S.reduce((a, s) => a + f(s), 0) / Math.max(1, S.length);
    const max = (f: (s: BenchSample) => number) => S.reduce((a, s) => Math.max(a, f(s)), 0);
    const gpu = S.filter((s) => s.gpuMs >= 0);
    return {
      path: 'cbd-ring-airport', preset: meta.preset, durationS: +(this.t).toFixed(2), frames: S.length,
      fpsAvg: +(1000 / (ms.reduce((a, b) => a + b, 0) / ms.length)).toFixed(1),
      low1Fps: +(1000 / (worst1.reduce((a, b) => a + b, 0) / worst1.length)).toFixed(1),
      p50Ms: +pct(0.5).toFixed(2), p95Ms: +pct(0.95).toFixed(2), p99Ms: +pct(0.99).toFixed(2), worstMs: +sorted[sorted.length - 1].toFixed(2),
      framesOver33ms: over33, framesOver50ms: over50,
      drawCallsAvg: Math.round(avg((s) => s.calls)), drawCallsMax: max((s) => s.calls),
      trianglesAvgM: +(avg((s) => s.tris) / 1e6).toFixed(2), trianglesMaxM: +(max((s) => s.tris) / 1e6).toFixed(2),
      buildingsMax: max((s) => s.buildings), gpuMemMaxMB: Math.round(meta.gpuMemMaxMB),
      gpuMsAvg: gpu.length ? +(gpu.reduce((a, s) => a + s.gpuMs, 0) / gpu.length).toFixed(2) : null,
      genUsPerBuilding: +meta.genUsPerBuilding.toFixed(1), queueMax: max((s) => s.queued),
      longFrames: S.map((s, i) => ({ ...s, t: +(S.slice(0, i).reduce((a, x) => a + x.ms, 0) / 1000).toFixed(2) }))
        .sort((a, b) => b.ms - a.ms).slice(0, 10),
      viewport: `${innerWidth}x${innerHeight}`, pixelRatio: meta.pixelRatio, gpu: meta.gpu, userAgent: navigator.userAgent,
    };
  }
}
