// The editor's plant edits on the worker side (runs in the generation workers, with the vegetation's own code): which
// of a chunk's plants are taken out, and which are added (src/data/worldEdits.ts `blocks[...].plants`), applied to the
// chunk the vegetation's builder made (src/gen/vegetation.ts buildVegChunk). The edits come with the building edits
// (src/gen/worldEdits.ts setWorldEdits).
import { VEG_MASK_N, type PlantEdit, type VegArea } from '../data/worldEdits';
import { hash32 } from '../core/hash';
import { VEG_BEND_MAX, VEG_CELLS, VEG_Q, VEG_S0, VEG_SSTEP } from '../veg/species';
import type { TerrainSampler } from './terrainSampler';
import { vegBendBits, vegPlantHash, type VegChunk } from './vegetation';
import { blockEditsOf } from './worldEdits';

/**
 * A chunk's plants with its edits: the pack's plants taken out, and the added ones put in the culling cell they stand
 * in (the records stay grouped by cell, as the vegetation's worker reads them). An added plant gets its turn, tone
 * jitter and sway from its own place in the grid, as every plant does. Placed plants are kept at any density.
 */
export function editPlants(v: VegChunk | null, key: number, centre: [number, number], size: number, terrain: TerrainSampler, density = 1): VegChunk | null {
  const ci = key >> 12, cj = key & 4095;
  const pe = blockEditsOf(ci, cj)?.plants;
  if (!pe || (!pe.removed?.length && !pe.added?.length && !pe.areas?.length)) return v;
  const t0 = performance.now();
  const step = size / VEG_Q, half = size / 2, cellSize = size / VEG_CELLS;
  const removed = new Set((pe.removed ?? []).map((s) => { const [x, y] = s.split(',').map(Number); return x * 4096 + y; }));
  // the planted areas: their plants, and where they clear the pipeline's
  const areas = pe.areas ?? [], masks = areas.map((a) => bitsOf(a.mask));
  const clearing = areas.map((a, i) => (a.clear ? masks[i] : null)).filter((m): m is Uint8Array => !!m);
  const cleared = (lx: number, ly: number) => {
    if (!clearing.length) return false;
    const o = maskAt(lx + half, ly + half, size);
    return o >= 0 && clearing.some((m) => (m[o >> 3] >> (o & 7)) & 1);
  };
  const added = [...(pe.added ?? []), ...areas.flatMap((a, i) => scatter(a, masks[i], centre, size, density))];
  const n0 = v?.n ?? 0;
  const inst = new Float32Array((n0 + added.length) * 4), prm = new Uint8Array((n0 + added.length) * 4);
  const cells = new Uint16Array(VEG_CELLS * VEG_CELLS);
  const cellOf = (lx: number, ly: number) => {
    const a = Math.min(VEG_CELLS - 1, Math.max(0, Math.floor((lx + half) / cellSize)));
    const b = Math.min(VEG_CELLS - 1, Math.max(0, Math.floor((ly + half) / cellSize)));
    return b * VEG_CELLS + a;
  };
  // the added plants by cell
  const byCell: PlantEdit[][] = Array.from({ length: VEG_CELLS * VEG_CELLS }, () => []);
  for (const a of added) {
    const lx = a.x - centre[0], ly = a.y - centre[1];
    if (Math.abs(lx) > half || Math.abs(ly) > half) continue;
    byCell[cellOf(lx, ly)].push(a);
  }
  let n = 0, k = 0;
  for (let c = 0; c < cells.length; c++) {
    const count = v ? v.cells[c] : 0;
    for (let j = 0; j < count; j++, k++) {
      const o = k * 4, lx = v!.inst[o], ly = -v!.inst[o + 2];
      const qx = Math.round((lx + half) / step - 0.5), qy = Math.round((ly + half) / step - 0.5);
      if (removed.has(qx * 4096 + qy) || cleared(lx, ly)) continue;
      inst.set(v!.inst.subarray(o, o + 4), n * 4);
      prm.set(v!.prm.subarray(o, o + 4), n * 4);
      cells[c]++;
      n++;
    }
    for (const a of byCell[c]) {
      const lx = a.x - centre[0], ly = a.y - centre[1];
      const qx = Math.min(VEG_Q - 1, Math.max(0, Math.floor((lx + half) / step))), qy = Math.min(VEG_Q - 1, Math.max(0, Math.floor((ly + half) / step)));
      const h = vegPlantHash(qx, qy, key);
      const o = n * 4;
      inst[o] = lx; inst[o + 1] = terrain.heightAt(a.x, a.y); inst[o + 2] = -ly; inst[o + 3] = VEG_S0 * Math.pow(VEG_SSTEP, a.k & 31);
      // (its facing and trunk bend as set, or as a plant there would have them)
      prm[o] = a.yaw !== undefined ? Math.round((a.yaw / 360) * 256) & 255 : h & 255;
      prm[o + 1] = (a.sp & 7) | (((a.tone ?? 0) & 7) << 3) | (((a.h ?? 1) & 3) << 6);
      // (a shrub keeps its kind there: set, or one a hash gives)
      const bend = a.bend !== undefined && (a.sp & 7) !== 5 ? Math.max(0, Math.min(VEG_BEND_MAX, Math.round(a.bend))) : vegBendBits(a.sp & 7, h, a.kind);
      prm[o + 2] = ((a.w ?? 4) & 7) | (bend << 3) | (((h >>> 16) & 1) << 7);
      prm[o + 3] = (h >>> 24) & 255;
      cells[c]++;
      n++;
    }
  }
  if (!n) return null;
  return { n, inst: inst.slice(0, n * 4), prm: prm.slice(0, n * 4), cells, centre, genMs: (v?.genMs ?? 0) + performance.now() - t0 };
}

// ------------------------------------------------------------------ planted areas
const masks = new Map<string, Uint8Array>();
/** an area's mask, decoded once (a few kB a block) */
function bitsOf(b64: string): Uint8Array {
  let m = masks.get(b64);
  if (!m) {
    const s = atob(b64);
    m = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) m[i] = s.charCodeAt(i);
    if (masks.size > 256) masks.clear();
    masks.set(b64, m);
  }
  return m;
}

/** the mask's bit at a point (m from the block's south-west corner), or -1 outside */
function maskAt(x: number, y: number, size: number): number {
  const c = size / VEG_MASK_N, i = Math.floor(x / c), j = Math.floor(y / c);
  return i < 0 || j < 0 || i >= VEG_MASK_N || j >= VEG_MASK_N ? -1 : j * VEG_MASK_N + i;
}

/**
 * An area's plants in a block: one in each square of a grid of the area's spacing laid from the world's origin (so a
 * block and its neighbour agree at their edge), jittered in its square by its hash, kept where the mask allows; its
 * species from the area's weights, its size class, width, height and tone from the same hash. Thinned as the
 * pipeline's plants are on lighter presets (`density`).
 */
export function scatter(a: VegArea, mask: Uint8Array, centre: [number, number], size: number, density: number): PlantEdit[] {
  const out: PlantEdit[] = [];
  const s = Math.max(1.5, Math.sqrt(10000 / Math.max(1, a.density))), half = size / 2;
  const x0 = centre[0] - half, y0 = centre[1] - half;
  const tot = a.mix.reduce((p, w) => p + Math.max(0, w), 0) || 1;
  const k0 = Math.min(a.k[0], a.k[1]), k1 = Math.max(a.k[0], a.k[1]);
  for (let gj = Math.floor(y0 / s); gj <= Math.floor((y0 + size) / s); gj++) {
    for (let gi = Math.floor(x0 / s); gi <= Math.floor((x0 + size) / s); gi++) {
      const h = hash32((Math.imul(gi + 0x9e37, 73856093) ^ Math.imul(gj + 0x79b9, 19349663) ^ Math.imul(a.seed + 1, 83492791)) >>> 0);
      const h2 = hash32(h ^ 0x5bd1e995);
      if (density < 1 && (h2 & 1023) / 1024 > density) continue;
      const x = (gi + 0.15 + 0.7 * ((h & 1023) / 1023)) * s, y = (gj + 0.15 + 0.7 * (((h >>> 10) & 1023) / 1023)) * s;
      const o = maskAt(x - x0, y - y0, size);
      if (o < 0 || !((mask[o >> 3] >> (o & 7)) & 1)) continue;
      let r = ((h2 >>> 10) & 1023) / 1024 * tot, sp = 0;
      for (; sp < a.mix.length - 1; sp++) { r -= Math.max(0, a.mix[sp]); if (r < 0) break; }
      out.push({ x, y, sp, k: k0 + ((h2 >>> 20) % (k1 - k0 + 1)), w: 2 + ((h >>> 20) % 5), h: (h >>> 25) & 3, tone: (h >>> 27) < 27 ? (h >>> 27) % 3 : 3 + ((h >>> 27) % 5) });
    }
  }
  return out;
}
