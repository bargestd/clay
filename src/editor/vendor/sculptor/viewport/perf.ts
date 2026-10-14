/**
 * Shared render-performance state, updated from inside the render loop and read
 * by the DOM profiler/status bar. Kept as a plain mutable singleton (not React
 * state) so per-frame writes never trigger re-renders.
 *
 * Accra Flight (src/editor): copied from flight-sim's src/sculptor/viewport/perf.ts and cut to the counters: the
 * game's frame loop counts `renders` (through the host's frame hook), and Clay's render-on-demand pump, which
 * decided from its atmosphere whether to keep drawing, is not here (the game draws every frame).
 */

export interface PerfStats {
  fps: number;
  frameMs: number; // CPU→present wall time between rendered frames
  renders: number; // total rendered frames since load
  calls: number; // draw calls (gl.info.render.calls)
  tris: number; // triangles
  geometries: number;
  textures: number;
  programs: number;
  lights: number;
  /** JS heap in MB (Chromium only; 0 elsewhere) */
  heapMB: number;
}

export const perfStats: PerfStats = {
  fps: 0,
  frameMs: 0,
  renders: 0,
  calls: 0,
  tris: 0,
  geometries: 0,
  textures: 0,
  programs: 0,
  lights: 0,
  heapMB: 0,
};
