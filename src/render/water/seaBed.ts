// The sea bed as the editor shapes it (the Sea's Properties, Sea bed: depth, edge, falloff, taper; water.worker.ts
// BedShape says what each does). The heights are the terrain's own, so the bed is made in the water worker from the
// heightmaps as the pipeline made them (kept here the first time), and handed to everything that stands on it or
// draws it: the heightmaps in place (the camera's floor under the water, the samplers), the terrain's textures (only
// the rows that hold sea), gpuocean's sea bed, and the place worker's copy of the ground. Nothing per frame: one job
// when a value changes (the editor coalesces a drag), and once at the start when the world has a shape saved.
import type { TerrainData } from '../../gen/terrainSampler';
import type { BedShape, SeaBedAssets, SeaBedRequest } from './water.worker';
import { seaExtentNow } from './seaExtent';

export type { BedShape } from './water.worker';

/** the values the editor's fields start from: about the pipeline's bed (terrain.py seabed: the shelf to some 185 m
 *  out, a bank, 80 to 90 m down a kilometre or two out) */
export const BED_START: BedShape = { depth: 85, edge: 185, falloff: 1200, taper: 0.3 };

let orig: { detail: Uint16Array; ring: Uint16Array } | null = null;
let asked = 0;
/** the shape in force (null: the pipeline's bed) */
let now: BedShape | null = null;
export const seaBedNow = (): BedShape | null => now;

/** the bed made for this shape (null: back to the pipeline's), or null when a newer ask overtook this one. Where the beaches
 *  have beds of their own (`data.beach`, Quality.surf) their shelf is laid under it first, so the first call makes that. `near`:
 *  with the coarse map the plain sheet of Low and Medium reads (plainSurf.ts) */
export async function makeSeaBed(shape: BedShape | null, data: TerrainData, near = false): Promise<SeaBedAssets | null> {
  const surf = data.beach && data.coast ? { coast: data.coast, beach: data.beach, near } : undefined;
  if (!shape && !orig && !surf) return null;
  orig ??= { detail: data.detail.data.slice(), ring: data.ring.data.slice() };
  const mine = ++asked, o = orig;
  const a = await new Promise<SeaBedAssets>((resolve, reject) => {
    const w = new Worker(new URL('./water.worker.ts', import.meta.url), { type: 'module', name: 'water' });
    w.onmessage = (e: MessageEvent<SeaBedAssets>) => { w.terminate(); resolve(e.data); };
    w.onerror = (e) => { w.terminate(); reject(new Error(e.message)); };
    const g = (h: TerrainData['detail'], d: Uint16Array) => ({ data: d, w: h.w, h: h.h, bounds: h.bounds, res: h.res });
    w.postMessage({ seabed: true, detail: g(data.detail, o.detail), ring: g(data.ring, o.ring), hOffset: data.hOffset, hStep: data.hStep,
      seaRing: seaExtentNow()?.ring ?? null, shape, surf } satisfies SeaBedRequest);
  });
  if (mine !== asked) return null;
  now = shape;
  // (the heightmaps in place: the samplers and the textures hold these arrays)
  const { detail, ring } = data, [d0, d1] = a.rowsD, [r0, r1] = a.rowsR;
  detail.data.set(a.detail.subarray(d0 * detail.w, d1 * detail.w), d0 * detail.w);
  ring.data.set(a.ring.subarray(r0 * ring.w, r1 * ring.w), r0 * ring.w);
  return a;
}
