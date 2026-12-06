// The sculpt and paint brushes' strokes (src/editor/modules/sculpt.tsx, paint.tsx), worked out in the place worker,
// not on the page: each stamp of a brush is Clay's kernel run here over the ground round it (this worker's own ground,
// the sculpting kept in step: a stamp sees the ones before it), its changes added to the stroke and to the ground, and
// the changed tiles handed back whole (the page swaps them in and uploads them; it loops over nothing). The layers'
// composition (the visible rows summed, for an eye, an undo, a change of class) is done here as well.
import { Heightfield } from '../../editor/vendor/sculptor/math/heightfield';
import { applyErosion, applySculpt, featherReach, featherWeight, type SculptTool } from '../../editor/vendor/sculptor/modules/terrain/sculpt';
import type { BrushSettings } from '../../editor/vendor/sculptor/core/types';
import { SCULPT_N, SCULPT_P, SculptField, latticeOwners } from '../sculpt';
import { packSculptRect, type SculptRect } from '../sculptPack';
import { DataUtils } from 'three';
import { CELL, LOOK_KEY, cellsPerBlock, composeLook, composePaint } from '../groundPaint';
import type { TerrainSampler } from '../terrainSampler';
import type { FrameInfo } from '../../workers/place.worker';
import { rasterRing } from '../seaOutline';
import { hasSelection, selectionAt } from './selection';
import type { Pt } from './geom';

type Rect = [number, number, number, number];

// ------------------------------------------------------------------ sculpting
const sculptStrokes = new Map<string, Record<string, Float32Array>>();
/** a Flatten stroke's level: the ground where it began (each stamp levels to it, so a stroke lowers the rises it crosses
 *  and fills the hollows instead of following the ground under the pointer) */
const flatLevels = new Map<string, number>();
const own: [string, number][] = [['', 0], ['', 0], ['', 0], ['', 0]];

export interface SculptStamp {
  stroke: string; tool: SculptTool; brush: BrushSettings; sign: 1 | -1; x: number; y: number;
  /** how smooth, 0..1: the stamp's change blurred round(4 x smooth) times (a [1 2 1] kernel each way, 0.7 of a lattice
   *  cell each pass), keeping its whole amount, so its edge has no step and a small brush's point no spike; at most one
   *  pass per lattice cell of the brush's radius, so a small brush stays small (from 16 m up all of them) */
  smooth?: number;
  /** Flatten only upward (Shift) or downward (Alt): src/editor/vendor/sculptor/modules/terrain/sculptModifiers.ts */
  only?: 'up' | 'down' | null;
}

export interface StampResult {
  /** the changed tiles, whole (copies) */
  tiles: Record<string, Float32Array>;
  /** each one's changed points packed for the sculpt atlas (the whole tile where the tile is new) */
  packed: Record<string, SculptRect>;
  /** each one's highest raise and deepest cut */
  extents: Record<string, [number, number]>;
}

/** one stamp: the ground's changed tiles, packed for the GPU too, so the page only swaps and copies. `ceil`, for Raise
 *  to Road: the underside of the road over a point (Infinity where there is none: ./deckCeiling.ts) */
export function sculptStamp(m: SculptStamp, terrain: TerrainSampler, f: FrameInfo, ceil?: (x: number, y: number) => number): StampResult {
  const c = f.chunk / SCULPT_N, x0 = f.detail[0], y0 = f.detail[1];
  const field = (terrain.sculpt ??= new SculptField({ x0, y0, chunk: f.chunk, gx: f.chunksX, gy: f.chunksY }));
  const stroke = sculptStrokes.get(m.stroke) ?? {};
  sculptStrokes.set(m.stroke, stroke);
  const passes = Math.min(Math.round(Math.min(1, Math.max(0, m.smooth ?? 0)) * 4), Math.floor(m.brush.radius / c));
  // (room round the brush for the blur to spread into, so it keeps the whole change)
  const R = Math.ceil(featherReach(m.brush.radius, m.brush.falloff, c) / c) + 2 + passes, N = 2 * R + 1;
  const gi = Math.round((m.x - x0) / c), gj = Math.round((m.y - y0) / c);
  const hf = new Heightfield(N, (N - 1) * c), before = new Float32Array(N * N);
  // the ground as it is round the brush, sculpting included (rows of the heightfield run north)
  for (let iz = 0; iz < N; iz++) for (let ix = 0; ix < N; ix++) {
    const px = x0 + (gi - R + ix) * c, py = y0 + (gj - R + iz) * c;
    before[iz * N + ix] = hf.data[iz * N + ix] = terrain.unsculptedAt(px, py) + field.at(px, py);
  }
  // Clay's kernel about the middle point; a brush under half the lattice's spacing is that one point
  const small = m.brush.radius < c / 2;
  const wx = small ? 0 : m.x - (x0 + gi * c), wz = small ? 0 : m.y - (y0 + gj * c);
  let level: number | undefined;
  if (m.tool === 'sculpt.flatten') {
    level = flatLevels.get(m.stroke);
    if (level === undefined) { level = terrain.unsculptedAt(m.x, m.y) + field.at(m.x, m.y); flatLevels.set(m.stroke, level); }
  }
  if (m.tool === 'sculpt.erosion') applyErosion(hf, wx, wz, m.brush);
  else applySculpt(hf, m.tool === 'sculpt.toRoad' ? 'sculpt.raise' : m.tool, wx, wz, m.brush, m.sign, level, m.only);
  if (passes > 0) smoothChange(hf.data, before, N, passes);
  // Raise to Road: Raise, no point past the underside of the road over it (where the ground is there already it stays),
  // and the ground with no road over it left as it is
  if (m.tool === 'sculpt.toRoad') {
    for (let iz = 0; iz < N; iz++) for (let ix = 0; ix < N; ix++) {
      const i = iz * N + ix, h0 = before[i];
      const cap = ceil ? ceil(x0 + (gi - R + ix) * c, y0 + (gj - R + iz) * c) : Infinity;
      hf.data[i] = cap === Infinity ? h0 : Math.min(hf.data[i], Math.max(h0, cap));
    }
  }
  // Flatten moves a point towards its level and never past it, the smoothing's spread included (it carried a cut's
  // change onto the ground beside it, below the level, and a fill's above it); upward only it never lowers a point,
  // downward only it never raises one
  if (level !== undefined) {
    for (let i = 0; i < hf.data.length; i++) {
      const h0 = before[i], v = hf.data[i];
      if (m.only === 'up') hf.data[i] = Math.min(Math.max(v, h0), Math.max(h0, level));
      else if (m.only === 'down') hf.data[i] = Math.max(Math.min(v, h0), Math.min(h0, level));
      else hf.data[i] = Math.min(Math.max(v, Math.min(h0, level)), Math.max(h0, level));
    }
  }
  // what it changed, into the stroke and the ground (inside the selection only, where there is one: ./selection.ts)
  const tiles: Record<string, Float32Array> = {}, rects: Record<string, Rect> = {}, fresh = new Set<string>();
  const masked = hasSelection();
  const tileOf = (key: string): Float32Array => {
    let t = tiles[key];
    if (!t) {
      const [ci, cj] = key.split(',').map(Number);
      const had = field.tile(ci, cj);
      if (!had) fresh.add(key);
      t = had ?? new Float32Array(SCULPT_P * SCULPT_P);
      tiles[key] = t;
    }
    return t;
  };
  for (let iz = 0; iz < N; iz++) for (let ix = 0; ix < N; ix++) {
    let dv = hf.data[iz * N + ix] - before[iz * N + ix];
    if (masked && dv !== 0) dv *= selectionAt(x0 + (gi - R + ix) * c, y0 + (gj - R + iz) * c);
    if (Math.abs(dv) < 1e-5) continue;
    const n = latticeOwners(gi - R + ix, gj - R + iz, f.chunksX, f.chunksY, own);
    for (let k = 0; k < n; k++) {
      const [key, o] = own[k];
      tileOf(key)[o] += dv;
      (stroke[key] ??= new Float32Array(SCULPT_P * SCULPT_P))[o] += dv;
      const li = o % SCULPT_P, lj = Math.floor(o / SCULPT_P), rc = rects[key];
      if (!rc) rects[key] = [li, lj, li, lj];
      else { rc[0] = Math.min(rc[0], li); rc[1] = Math.min(rc[1], lj); rc[2] = Math.max(rc[2], li); rc[3] = Math.max(rc[3], lj); }
    }
  }
  const out: StampResult = { tiles: {}, packed: {}, extents: {} };
  for (const key in tiles) {
    const t = tiles[key];
    let up = 0, down = 0;
    for (let k = 0; k < t.length; k++) { const v = t[k]; if (v > up) up = v; else if (-v > down) down = -v; }
    field.set(key, t, [up, down]);
    out.tiles[key] = t.slice();
    const [ci, cj] = key.split(',').map(Number);
    out.packed[key] = packSculptRect(t, c, fresh.has(key) ? undefined : rects[key], field.chords(ci, cj));
    out.extents[key] = [up, down];
  }
  return out;
}

/** what to hand over of a stamp's result */
export const stampTransfer = (r: StampResult): ArrayBuffer[] =>
  [...Object.values(r.tiles).map((t) => t.buffer), ...Object.values(r.packed).map((p) => p.data.buffer)] as ArrayBuffer[];

/** the change a stamp made (`after` - `before`, N x N) blurred `passes` times, written back into `after` */
function smoothChange(after: Float32Array, before: Float32Array, N: number, passes: number): void {
  const d = new Float32Array(N * N), t = new Float32Array(N * N);
  for (let i = 0; i < d.length; i++) d[i] = after[i] - before[i];
  for (let p = 0; p < passes; p++) {
    for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) {
      const i = z * N + x;
      t[i] = ((x > 0 ? d[i - 1] : 0) + 2 * d[i] + (x < N - 1 ? d[i + 1] : 0)) * 0.25;
    }
    for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) {
      const i = z * N + x;
      d[i] = ((z > 0 ? t[i - N] : 0) + 2 * t[i] + (z < N - 1 ? t[i + N] : 0)) * 0.25;
    }
  }
  for (let i = 0; i < d.length; i++) after[i] = before[i] + d[i];
}

/** the stroke's own changes (what a new layer row keeps), and with `base` (the tiles of the row it joins) those plus
 *  it; the stroke forgotten */
export function sculptEnd(stroke: string, base: Record<string, Float32Array> | null): { stroke: Record<string, Float32Array>; merged: Record<string, Float32Array> | null } {
  const t = sculptStrokes.get(stroke) ?? {};
  sculptStrokes.delete(stroke);
  flatLevels.delete(stroke);
  if (!base) return { stroke: t, merged: null };
  const merged: Record<string, Float32Array> = {};
  for (const k in t) {
    const m = base[k] ?? new Float32Array(SCULPT_P * SCULPT_P), add = t[k];
    for (let i = 0; i < m.length; i++) m[i] += add[i];
    merged[k] = m;
  }
  return { stroke: t, merged };
}

/** the visible layers summed, for these blocks: those whose sum is not what the ground has now (null: not sculpted
 *  any more), which this worker's own ground then takes too */
export function sculptCompose(keys: string[], layers: Record<string, Float32Array>[], terrain: TerrainSampler | null): Record<string, Float32Array | null> {
  const out: Record<string, Float32Array | null> = {};
  for (const k of keys) {
    let acc: Float32Array | null = null;
    for (const l of layers) {
      const t = l[k];
      if (!t) continue;
      acc ??= new Float32Array(SCULPT_P * SCULPT_P);
      for (let i = 0; i < acc.length; i++) acc[i] += t[i];
    }
    const [ci, cj] = k.split(',').map(Number), cur = terrain?.sculpt?.tile(ci, cj);
    if (!acc && !cur) continue;
    if (acc && cur && acc.every((v, i) => Math.abs(v - cur[i]) < 1e-4)) continue;
    out[k] = acc;
    terrain?.sculpt?.set(k, acc ? acc.slice() : null);
  }
  return out;
}

// ------------------------------------------------------------------ painting
const paintStrokes = new Map<string, Record<string, Uint8Array>>();

export interface PaintLayer { cls: number; tiles: Record<string, Uint8Array> }
export interface PaintStamp { stroke: string; cls: number; x: number; y: number; radius: number; strength: number; falloff: number; layers: PaintLayer[] }

/** one stamp of the brush's feather (Clay's falloff: featherWeight) on the 10 m cells it covers, into the stroke; the
 *  blocks it touched composed again (the visible layers, then the stroke on top) */
export function paintStamp(m: PaintStamp, f: FrameInfo): Record<string, Uint8Array | null> {
  const N = cellsPerBlock(f.chunk), r = featherReach(m.radius, m.falloff, CELL), amount = Math.min(1, m.strength), x = m.x, y = m.y;
  const stroke = paintStrokes.get(m.stroke) ?? {};
  paintStrokes.set(m.stroke, stroke);
  // (a brush under half a cell is the one cell under the pointer: a smaller one would reach no cell's middle)
  const small = m.radius < CELL / 2, ux = Math.floor((x - f.detail[0]) / CELL), uy = Math.floor((y - f.detail[1]) / CELL);
  const touched = new Set<string>();
  for (let cy = Math.floor((y - r - f.detail[1]) / CELL); cy <= Math.floor((y + r - f.detail[1]) / CELL); cy++) {
    for (let cx = Math.floor((x - r - f.detail[0]) / CELL); cx <= Math.floor((x + r - f.detail[0]) / CELL); cx++) {
      const px = f.detail[0] + (cx + 0.5) * CELL, py = f.detail[1] + (cy + 0.5) * CELL;
      const d = small ? (cx === ux && cy === uy ? 0 : Infinity) : Math.hypot(px - x, py - y);
      if (d > r || cx < 0 || cy < 0) continue;
      const ci = Math.floor(cx / N), cj = Math.floor(cy / N);
      if (ci >= f.chunksX || cj >= f.chunksY) continue;
      // (inside the selection only, where there is one: ./selection.ts)
      const w = featherWeight(d, m.radius, m.falloff, CELL) * amount * 255 * selectionAt(px, py);
      if (w < 1) continue;
      const key = `${ci},${cj}`, t = (stroke[key] ??= new Uint8Array(N * N)), o = (cy - cj * N) * N + (cx - ci * N);
      t[o] = Math.min(255, t[o] + w);
      touched.add(key);
    }
  }
  return paintCompose([...touched], m.layers, f, { cls: m.cls, tiles: stroke });
}

/** the stroke's own cells (what its layer row keeps), and the stroke forgotten */
export function paintEnd(stroke: string): Record<string, Uint8Array> {
  const t = paintStrokes.get(stroke) ?? {};
  paintStrokes.delete(stroke);
  return t;
}

/** these blocks' painted ground as the layers (oldest first; and a stroke being made, last) paint it */
export function paintCompose(keys: string[], layers: PaintLayer[], f: FrameInfo, extra?: PaintLayer): Record<string, Uint8Array | null> {
  const N = cellsPerBlock(f.chunk), out: Record<string, Uint8Array | null> = {};
  for (const k of keys) {
    const list = layers.map((l) => ({ cls: l.cls, tile: l.tiles[k] }));
    if (extra) list.push({ cls: extra.cls, tile: extra.tiles[k] });
    out[k] = composePaint(list, N);
    // (the block's look too, or none: a look layer taken out leaves nothing of it)
    out[LOOK_KEY + k] = composeLook(list, N);
  }
  return out;
}

/** what to hand over of a record of tiles */
export const tilesTransfer = (t: Record<string, ArrayBufferView | null>): ArrayBuffer[] =>
  Object.values(t).filter((v): v is ArrayBufferView => !!v).map((v) => v.buffer as ArrayBuffer);

// ------------------------------------------------------------------ the sea bed, for gpuocean
/**
 * The sea bed's heights over these sculpted blocks as gpuocean holds them (its bedDetail: the detail heightmap's texels,
 * north-first rows, metres capped on land at `cap`, half floats; the water worker's bedTexels), with the editor's
 * sculpting added: one rectangle a block, for the page to write into gpuocean's texture (GpuOcean.setBed).
 */
export function seabedRects(keys: string[], terrain: TerrainSampler, f: FrameInfo, cap: number, seaRing?: readonly Pt[]): { i0: number; j0: number; w: number; h: number; data: Uint16Array }[] {
  const g = terrain.t.detail, out: { i0: number; j0: number; w: number; h: number; data: Uint16Array }[] = [];
  const raw = (i: number, j: number) => terrain.t.hOffset + g.data[j * g.w + i] * terrain.t.hStep;
  for (const k of keys) {
    const [ci, cj] = k.split(',').map(Number);
    const x0 = f.detail[0] + ci * f.chunk, y0 = f.detail[1] + cj * f.chunk;
    const i0 = Math.max(0, Math.floor((x0 - g.bounds[0]) / g.res) - 1), i1 = Math.min(g.w - 1, Math.ceil((x0 + f.chunk - g.bounds[0]) / g.res) + 1);
    const j0 = Math.max(0, Math.floor((g.bounds[3] - (y0 + f.chunk)) / g.res) - 1), j1 = Math.min(g.h - 1, Math.ceil((g.bounds[3] - y0) / g.res) + 1);
    if (i1 < i0 || j1 < j0) continue;
    const w = i1 - i0 + 1, h = j1 - j0 + 1, data = new Uint16Array(w * h);
    // (outside the sea's extent the bed is land, however low the ground: seaOutline.ts)
    const sea = seaRing ? rasterRing(seaRing, w, h, [g.bounds[0] + i0 * g.res, 0, 0, g.bounds[3] - j0 * g.res], g.res) : null;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const x = g.bounds[0] + (i + 0.5) * g.res, y = g.bounds[3] - (j + 0.5) * g.res, o = (j - j0) * w + (i - i0);
      data[o] = DataUtils.toHalfFloat(sea && !sea[o] ? cap : Math.min(raw(i, j) + (terrain.sculpt?.at(x, y) ?? 0), cap));
    }
    out.push({ i0, j0, w, h, data });
  }
  return out;
}
