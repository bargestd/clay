// The editor's plant edits on the worker side (runs in the generation workers, with the vegetation's own code): which
// of a chunk's plants are taken out, and which are added (src/data/worldEdits.ts `blocks[...].plants`), applied to the
// chunk the vegetation's builder made (src/gen/vegetation.ts buildVegChunk). The edits come with the building edits
// (src/gen/worldEdits.ts setWorldEdits).
import type { PlantEdit } from '../data/worldEdits';
import { hash32 } from '../core/hash';
import { VEG_CELLS, VEG_Q, VEG_S0, VEG_SSTEP } from '../veg/species';
import type { TerrainSampler } from './terrainSampler';
import type { VegChunk } from './vegetation';
import { blockEditsOf } from './worldEdits';

/**
 * A chunk's plants with its edits: the pack's plants taken out, and the added ones put in the culling cell they stand
 * in (the records stay grouped by cell, as the vegetation's worker reads them). An added plant gets its turn, tone
 * jitter and sway from its own place in the grid, as every plant does. Placed plants are kept at any density.
 */
export function editPlants(v: VegChunk | null, key: number, centre: [number, number], size: number, terrain: TerrainSampler): VegChunk | null {
  const ci = key >> 12, cj = key & 4095;
  const pe = blockEditsOf(ci, cj)?.plants;
  if (!pe || (!pe.removed?.length && !pe.added?.length)) return v;
  const t0 = performance.now();
  const step = size / VEG_Q, half = size / 2, cellSize = size / VEG_CELLS;
  const removed = new Set((pe.removed ?? []).map((s) => { const [x, y] = s.split(',').map(Number); return x * 4096 + y; }));
  const added = pe.added ?? [];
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
      if (removed.has(qx * 4096 + qy)) continue;
      inst.set(v!.inst.subarray(o, o + 4), n * 4);
      prm.set(v!.prm.subarray(o, o + 4), n * 4);
      cells[c]++;
      n++;
    }
    for (const a of byCell[c]) {
      const lx = a.x - centre[0], ly = a.y - centre[1];
      const qx = Math.min(VEG_Q - 1, Math.max(0, Math.floor((lx + half) / step))), qy = Math.min(VEG_Q - 1, Math.max(0, Math.floor((ly + half) / step)));
      const h = hash32((Math.imul(qx + 1, 73856093) ^ Math.imul(qy + 1, 19349663) ^ Math.imul(key + 1, 83492791)) >>> 0);
      const o = n * 4;
      inst[o] = lx; inst[o + 1] = terrain.heightAt(a.x, a.y); inst[o + 2] = -ly; inst[o + 3] = VEG_S0 * Math.pow(VEG_SSTEP, a.k & 31);
      prm[o] = h & 255;
      prm[o + 1] = (a.sp & 7) | (((a.tone ?? 0) & 7) << 3) | (((a.h ?? 1) & 3) << 6);
      prm[o + 2] = ((a.w ?? 4) & 7) | (((h >>> 16) & 31) << 3);
      prm[o + 3] = (h >>> 24) & 255;
      cells[c]++;
      n++;
    }
  }
  if (!n) return null;
  return { n, inst: inst.slice(0, n * 4), prm: prm.slice(0, n * 4), cells, centre, genMs: (v?.genMs ?? 0) + performance.now() - t0 };
}
