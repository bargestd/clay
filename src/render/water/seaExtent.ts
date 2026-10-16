// The sea's extent on the main thread (src/gen/seaOutline.ts says what it is): the ring in force (world.json `sea`, the
// editor's Sea row, or the default traced from the data), and what follows from it handed to everything that reads it:
// the terrain (it leaves the ground under the sea undrawn only inside it), gpuocean and the GLSL ocean (their sea bed
// textures: land outside it), the plane (drawn only inside it) and the place worker (the sculpted sea bed it makes for
// gpuocean). Made in the water worker (its SeaRequest), once the heightmaps are in and again on each reshape.
import * as THREE from 'three';
import type { Pt } from '../../gen/place/geom';
import type { TerrainData } from '../../gen/terrainSampler';
import type { SeaAssets, SeaRequest } from './water.worker';

export interface SeaExtentNow {
  ring: Pt[];
  /** on the ring heightmap's grid, 1 inside */
  mask: Uint8Array;
  /** the terrain's quadtree nodes wholly inside (seaNodeFlags) */
  nodes: Uint8Array;
  /** the sea bed textures with the land outside it capped (not made for the first extent: the oceans make their own) */
  beds: { detail: Uint16Array; ring: Uint16Array } | null;
  /** a ring the editor shaped, not the default */
  edited: boolean;
  /** the worker's time for it (ms) */
  ms: number;
}

let now: SeaExtentNow | null = null;
const listeners = new Set<(x: SeaExtentNow) => void>();
let first: (ring: Pt[]) => void = () => undefined;
const firstRing = new Promise<Pt[]>((res) => { first = res; });

export const seaExtentNow = (): SeaExtentNow | null => now;
/** the ring the oceans make their sea beds with: waits for the first extent */
export const seaRingReady = (): Promise<Pt[]> => firstRing;

/** call `f` with the extent now (if there is one yet) and on every change; returns the way to stop */
export function onSeaExtent(f: (x: SeaExtentNow) => void): () => void {
  listeners.add(f);
  if (now) f(now);
  return () => { listeners.delete(f); };
}

/** the mask as a texture over the ring heightmap's grid (R8, linear: 1 well inside, fading over a texel at the edge),
 *  for the terrain's vertex shader and the plane; one texture, updated in place */
let tex: THREE.DataTexture | null = null;
export function seaMaskTexture(): THREE.DataTexture {
  tex ??= Object.assign(new THREE.DataTexture(new Uint8Array([255]), 1, 1, THREE.RedFormat, THREE.UnsignedByteType), {
    minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, needsUpdate: true,
  });
  return tex;
}

let asked = 0;
/** make the extent of this ring (null: the default) and hand it on; `beds`: the sea bed textures too (a reshape) */
export async function setSeaRing(ring: Pt[] | null, data: TerrainData, beds = true): Promise<void> {
  const mine = ++asked;
  const a = await new Promise<SeaAssets>((resolve, reject) => {
    const w = new Worker(new URL('./water.worker.ts', import.meta.url), { type: 'module', name: 'water' });
    w.onmessage = (e: MessageEvent<SeaAssets>) => { w.terminate(); resolve(e.data); };
    w.onerror = (e) => { w.terminate(); reject(new Error(e.message)); };
    const g = (h: TerrainData['detail']) => ({ data: h.data, w: h.w, h: h.h, bounds: h.bounds, res: h.res });
    w.postMessage({ sea: true, detail: g(data.detail), ring: g(data.ring), hOffset: data.hOffset, hStep: data.hStep, seaRing: ring, beds } satisfies SeaRequest);
  });
  if (mine !== asked) return;
  now = { ring: a.ring, mask: a.mask, nodes: a.nodes, beds: beds ? { detail: a.bedDetail, ring: a.bedRing } : null, edited: ring !== null, ms: a.ms };
  const t = seaMaskTexture(), r = data.ring, px = new Uint8Array(a.mask.length);
  for (let i = 0; i < px.length; i++) px[i] = a.mask[i] * 255;
  // (a new size needs new storage on the GPU: the first extent replaces the 1 x 1 stand-in)
  if (t.image.width !== r.w || t.image.height !== r.h) t.dispose();
  t.image = { data: px, width: r.w, height: r.h };
  t.needsUpdate = true;
  first(a.ring);
  for (const f of listeners) f(now);
}

/** whether a point (local x east, y north) is inside the extent (on the ring heightmap's grid; true before there is one) */
export function inSea(x: number, y: number, data: TerrainData): boolean {
  if (!now) return true;
  const r = data.ring, i = Math.floor((x - r.bounds[0]) / r.res), j = Math.floor((r.bounds[3] - y) / r.res);
  return i >= 0 && j >= 0 && i < r.w && j < r.h && now.mask[j * r.w + i] === 1;
}
