// The road edits' ghosts (src/editor/roadGhost.ts) as vertex arrays, made in the place worker: for each edit waiting
// for the bake, the stretch as it will be (a ribbon of its new width along its new line, its lanes marked), hatched
// where it is taken out, tinted with a new surface, and dashed edges where it is now; draped on the ground.
import type { TerrainSampler } from '../terrainSampler';
import type { RoadEdit, SurfaceKind } from '../../roads/types';
import { lineLength, type RoadIndex } from '../../editor/roadIndex';

export const KIND = { changed: 0, hidden: 1, surface: 2, was: 3, baking: 4 } as const;
const SURFACE_RGB: Record<SurfaceKind, [number, number, number]> = {
  asphalt: [0.16, 0.17, 0.19], dirt: [0.62, 0.33, 0.19], concrete: [0.72, 0.71, 0.68], gravel: [0.55, 0.52, 0.47], pavers: [0.58, 0.5, 0.44],
};

export interface GhostItem { edit: RoadEdit; baking: boolean; selected: boolean }
export interface GhostArrays { pos: Float32Array; g: Float32Array; c: Float32Array; index: Uint32Array; count: number }

export function ghostGeometry(items: GhostItem[], index: RoadIndex, terrain: TerrainSampler): GhostArrays {
    const pos: number[] = [], g: number[] = [], c: number[] = [], idx: number[] = [];
    let count = 0;
    const ribbon = (q: [number, number][], hw: number, lanes: number, rgb: readonly number[], kind: number, lift: number) => {
      // points every <= 3 m with the line's direction; the along-distance for the dashes
      const xs: number[] = [], ys: number[] = [];
      for (let i = 0; i + 1 < q.length; i++) {
        const n = Math.max(1, Math.ceil(Math.hypot(q[i + 1][0] - q[i][0], q[i + 1][1] - q[i][1]) / 3));
        for (let k = i === 0 ? 0 : 1; k <= n; k++) { xs.push(q[i][0] + ((q[i + 1][0] - q[i][0]) * k) / n); ys.push(q[i][1] + ((q[i + 1][1] - q[i][1]) * k) / n); }
      }
      let prev = -1, s = 0;
      for (let i = 0; i < xs.length; i++) {
        if (i) s += Math.hypot(xs[i] - xs[i - 1], ys[i] - ys[i - 1]);
        const a = Math.max(0, i - 1), b = Math.min(xs.length - 1, i + 1);
        let tx = xs[b] - xs[a], ty = ys[b] - ys[a];
        const tl = Math.hypot(tx, ty) || 1;
        tx /= tl; ty /= tl;
        const base = pos.length / 3;
        for (const sd of [-1, 1]) {
          const x = xs[i] - ty * hw * sd, y = ys[i] + tx * hw * sd;
          pos.push(x, Math.max(terrain.heightAt(x, y), terrain.heightAt(xs[i], ys[i])) + lift, -y);
          g.push(sd, s, hw, lanes);
          c.push(rgb[0], rgb[1], rgb[2], kind);
        }
        if (prev >= 0) idx.push(prev, prev + 1, base + 1, prev, base + 1, base);
        prev = base;
      }
    };
    for (const { edit: e, baking, selected } of items) {
      const was = index.stretch(e.way, e.t0, e.t1);
      if (was.length < 2) continue;
      const row = index.byId.get(e.way)?.find((w) => w.t0 <= e.t0 + 1e-6 && w.t1 >= e.t1 - 1e-6) ?? index.byId.get(e.way)?.[0];
      const w0 = row?.width ?? 6, lanes0 = row?.lanes ?? 2;
      const line = e.line && e.line.length >= 2 ? e.line : was;
      const width = e.width ?? (e.lanes && e.lanes !== lanes0 && row ? e.lanes * (w0 / Math.max(1, lanes0)) : w0);
      const lanes = e.lanes ?? lanes0;
      const lift = selected ? 0.42 : 0.32;
      count++;
      if (e.hidden) { ribbon(was, w0 / 2 + 0.2, 0, [0.95, 0.22, 0.18], KIND.hidden, lift); continue; }
      const moved = !!e.line || Math.abs(width - w0) > 0.05;
      if (moved) {
        // dashed edges where it is now
        for (const sd of [-1, 1]) ribbon(offsetLine(was, sd * (w0 / 2)), 0.18, 0, [1.0, 0.55, 0.15], KIND.was, lift - 0.02);
      }
      const geom = moved || e.lanes !== undefined;
      const rgb = geom ? (selected ? [0.35, 0.92, 1.0] : [0.15, 0.75, 0.95]) : e.surface ? SURFACE_RGB[e.surface] : [0.15, 0.75, 0.95];
      ribbon(line, width / 2, geom ? lanes : 0, rgb, baking ? KIND.baking : geom ? KIND.changed : e.surface ? KIND.surface : KIND.changed, lift);
    }
    return { pos: new Float32Array(pos), g: new Float32Array(g), c: new Float32Array(c), index: new Uint32Array(idx), count };
}


/** a polyline moved sideways by d metres (left of travel positive) */
export function offsetLine(q: [number, number][], d: number): [number, number][] {
  return q.map((p, i) => {
    const a = q[Math.max(0, i - 1)], b = q[Math.min(q.length - 1, i + 1)];
    let tx = b[0] - a[0], ty = b[1] - a[1];
    const l = Math.hypot(tx, ty) || 1;
    tx /= l; ty /= l;
    return [p[0] - ty * d, p[1] + tx * d];
  });
}

/** a line's points thinned to about one every `step` metres (its ends kept): the handles of a realigned stretch */
export function handlePoints(q: [number, number][], step: number): [number, number][] {
  const len = lineLength(q), n = Math.max(1, Math.round(len / step));
  const out: [number, number][] = [];
  let i = 0, acc = 0;
  for (let k = 0; k <= n; k++) {
    const s = (len * k) / n;
    while (i < q.length - 2 && acc + Math.hypot(q[i + 1][0] - q[i][0], q[i + 1][1] - q[i][1]) < s) { acc += Math.hypot(q[i + 1][0] - q[i][0], q[i + 1][1] - q[i][1]); i++; }
    const sl = Math.hypot(q[i + 1][0] - q[i][0], q[i + 1][1] - q[i][1]) || 1, f = Math.max(0, Math.min(1, (s - acc) / sl));
    out.push([+(q[i][0] + (q[i + 1][0] - q[i][0]) * f).toFixed(2), +(q[i][1] + (q[i + 1][1] - q[i][1]) * f).toFixed(2)]);
  }
  return out;
}
