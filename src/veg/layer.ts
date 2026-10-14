// The vegetation's place in the streamer, without the vegetation: the layer's sites (the chunks that hold plants) and
// a shell that asks for nothing until its host (src/render/vegetation.ts, fetched after the city is flyable, with the
// models and textures) says it is ready. So before flying the feature costs this file and a 1 kB index.
import type { Quality } from '../core/quality';
import type { Attached, Cell, LayerSpec } from '../stream/streaming';
import type { GenChunkResult } from '../workers/protocol';

/** public/data/v1/veg/index.json (pipeline vegetation.py): `has` is a bit a chunk (ci + cj * grid[0]), in hex bytes */
export interface VegIndex { version: number; plants: number; bytes: number; grid: [number, number]; has: string }

export interface VegHost {
  ready: boolean;
  attach(c: Cell, r: GenChunkResult): Attached | null;
  detach(c: Cell, a: Attached): void;
}

/** vertices of an impostor: two triangles, and a trunk strip where the impostor is the whole tree (no crowns) */
export function vegFarVerts(q: Quality): number { return q.vegCrownPx > 0 ? 4 : 8; }

/**
 * The radius vegetation is kept within, for the camera's height above the ground: all of `vegRadius` up to 0.4 of it
 * above the ground, tapering to nothing at 0.8. From up there a tree is a few pixels and the ground's own colour
 * carries the canopy, while every chunk in the radius is in view at once (measured on 12 Oct 2026 from 1,500 m:
 * 110 chunks, +182 draw calls and +0.4 ms on High, +1.1 ms on Low, for specks).
 */
export function vegRadiusAt(q: Quality, agl: number): number {
  return q.vegRadius * Math.min(1, Math.max(0, (0.8 * q.vegRadius - agl) / (0.4 * q.vegRadius)));
}

/** `chunk`: the chunk size (m); `detail`: the detail domain's bounds; four chunks to a pack side; `extra`: chunk keys
 *  (ci * 4096 + cj) the index leaves out that hold plants placed in the editor (src/data/worldEdits.ts) */
export function vegLayer(q: Quality, index: VegIndex, chunk: number, detail: readonly number[], extra: readonly number[] = []): { spec: LayerSpec; setHost(h: VegHost): void } {
  let host: VegHost | null = null;
  // `ci` is the site's index for the streamer, `cj` the chunk's key for the worker
  const sites: Cell[] = [];
  const [nx, ny] = index.grid;
  for (let cj = 0; cj < ny; cj++) {
    for (let ci = 0; ci < nx; ci++) {
      const k = ci + cj * nx;
      const at = (k >> 3) * 2;
      if (!((parseInt(index.has.slice(at, at + 2), 16) >> (k & 7)) & 1) && !extra.includes(ci * 4096 + cj)) continue;
      const x0 = detail[0] + ci * chunk, y0 = detail[1] + cj * chunk;
      sites.push({ ci: sites.length, cj: ci * 4096 + cj, key: ci * 4096 + cj, x0, y0, x1: x0 + chunk, y1: y0 + chunk,
        file: `veg/v_${ci >> 2}_${cj >> 2}.bin`, roadFile: null, wallFile: null, affinity: (cj >> 2) * 64 + (ci >> 2), dist: Infinity });
    }
  }
  const spec: LayerSpec = {
    kind: 'veg', memKind: 'veg', bias: 0.8, sites,
    radius: (agl) => (host?.ready ? vegRadiusAt(q, agl) : 0),
    // (what a chunk sends to the GPU: its impostors as vertices, 20 bytes each, once its worker has packed them)
    bytes: (r) => (r.veg ? r.veg.n * vegFarVerts(q) * 20 : 0),
    gen: (r) => (r.veg ? { ms: r.veg.genMs, items: r.veg.n } : null),
    attach: (c, r) => host!.attach(c, r),
    detach: (c, a) => host!.detach(c, a),
  };
  return { spec, setHost(h) { host = h; } };
}
