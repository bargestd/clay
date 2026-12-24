// World worker: terrain heightmaps (for the samplers and the GPU), slope maps and node bounds for the GPU terrain; once
// the city is flyable, the night street-light texture and the ground classes.
import { fetchContainer } from '../data/container';
import type { GridInfo } from '../data/manifest';
import type { Bounds } from '../geo/frame';
import { nightSource, paintNight, type NightSource } from '../gen/nightPainter';
import { decodeCoast, decodeDeltaPlanes, nodeBounds, ringFromDetail, slopeMips } from '../gen/terrainMaps';
import { GRADE_MAX, type GradeField, type HeightGrid, type TerrainData, type WaterBody } from '../gen/terrainSampler';
import type { NightRect, WorkerScope, WorldInit, WorldRequest, WorldResponse } from './protocol';

const scope = self as unknown as WorkerScope;
let init: WorldInit | null = null;
let started: Promise<void> = Promise.resolve();

const fail = (err: unknown) =>
  scope.postMessage({ type: 'error', message: err instanceof Error ? err.message : String(err) } satisfies WorldResponse);

async function start(m: WorldInit): Promise<void> {
  const t0 = performance.now();
  const gradeFetch = m.grade ? fetchContainer(m.dataRoot + 'grade.bin').catch(() => null) : Promise.resolve(null);
  const first = await fetchContainer(m.dataRoot + m.files.terrain);
  const terr = first.container;
  let tBytes = first.bytes;
  const grids = terr.meta.grids as Record<string, GridInfo>;
  const gradient = terr.meta.heightPredictor === 'gradient';
  const grid = (name: string, prefix: string): HeightGrid => {
    const g = grids[name], [h, w] = g.shape;
    return { data: decodeDeltaPlanes(terr.u8(`${prefix}_lo`), terr.u8(`${prefix}_hi`), w, h, gradient), w, h, bounds: g.bounds, res: g.res };
  };
  const data: TerrainData = {
    detail: grid('h_detail', 'hd'), ring: grid('h_ring', 'hr'),
    hOffset: terr.meta.hOffset as number, hStep: terr.meta.hStep as number,
    water: terr.meta.water as WaterBody[] | undefined,
  };
  // the ring inside the detail box, away from its edge, is not in the file: it is the detail's heights, averaged
  const inner = (grids.h_ring as GridInfo & { inner?: { cells: number[]; detailAt: number[]; keep?: number[] } }).inner;
  if (inner) ringFromDetail(data.ring, data.detail, inner.cells, inner.detailAt, inner.keep);
  const co = grids.coast as (GridInfo & { unit: number[] }) | undefined;
  if (co && terr.has('co_dw_lo')) {
    const planes = ['dw', 's', 'top', 'toe'].map((k) => [terr.u8(`co_${k}_lo`), terr.u8(`co_${k}_hi`)] as [Uint8Array, Uint8Array]);
    data.coast = decodeCoast(planes, co.unit, co.shape[1], co.shape[0], co.bounds, co.res);
  }
  // the grading (roads dug through higher ground): a few small patches, fetched beside the terrain so it adds no round
  // trip before the city is flyable
  const gc = await gradeFetch;
  if (gc) {
    const patches = gc.container.meta.patches as { i0: number; j0: number; w: number; h: number }[];
    const g: GradeField = { x0: data.detail.bounds[0], y1: data.detail.bounds[3], res: gc.container.meta.res as number, patches: [] };
    // centimetres: `hi`, `dl` = lo - hi (zero away from the cuttings), `sd` (cuts.py write)
    if (gc.container.meta.version === 2) {
      const hi = gc.container.i16('hi'), dl = gc.container.i16('dl'), sd = gc.container.i16('sd');
      let o = 0;
      for (const p of patches.slice(0, GRADE_MAX)) {
        const n = p.w * p.h, a = new Float32Array(n), b = new Float32Array(n), c = new Float32Array(n);
        for (let k = 0; k < n; k++) { a[k] = hi[o + k] / 100; b[k] = (hi[o + k] + dl[o + k]) / 100; c[k] = sd[o + k] / 100; }
        o += n;
        g.patches.push({ i0: p.i0, j0: p.j0, w: p.w, h: p.h, hi: a, lo: b, sd: c });
      }
    }
    if (g.patches.length) data.grade = g;
    tBytes += gc.bytes;
  }
  // the heightmaps first: they unblock building generation
  scope.postMessage({ type: 'terrain', data, ms: performance.now() - t0, bytes: tBytes } satisfies WorldResponse);

  const t1 = performance.now();
  const cg = grids.cover_ring;
  const coverRing = { data: terr.u8('cover_ring').slice(), w: cg.shape[1], h: cg.shape[0] };
  const maps = { slopeDetail: slopeMips(data.detail, data.hStep), slopeRing: slopeMips(data.ring, data.hStep), nodeBounds: nodeBounds(data), coverRing };
  scope.postMessage({ type: 'terrainMaps', maps, ms: performance.now() - t1 } satisfies WorldResponse,
    [...maps.slopeDetail, ...maps.slopeRing, coverRing].map((l) => l.data.buffer).concat(maps.nodeBounds.buffer) as Transferable[]);
  detailBounds = grids.h_detail.bounds;
}

let detailBounds: Bounds | null = null;
/** the overview's lit lines, kept for the rectangles of the night light painted as the camera moves */
let lit: NightSource | null = null;

/** the night light's coarse layer: the whole detail domain on a square (the window around the camera is painted on
 *  request; the two are the layers of one texture) */
async function night(m: WorldInit): Promise<void> {
  const t0 = performance.now();
  const { container: ov, bytes } = await fetchContainer(m.dataRoot + m.files.overview);
  lit = nightSource(ov, detailBounds!);
  // (the beach bars' lamps on the ground round them: a kB or two; the roads' light alone where the file is not there)
  lit.pools = await fetch(`${m.dataRoot}landmarks/pools.json`).then((r) => (r.ok ? r.json() as Promise<NightSource['pools']> : [])).catch(() => []);
  const img = paintNight(lit, m.nightFar, m.nightFar, detailBounds!, 1);
  scope.postMessage({ type: 'night', night: img, ms: performance.now() - t0, bytes } satisfies WorldResponse, [img.data.buffer] as Transferable[]);
}

function nightRect(r: NightRect): void {
  const t0 = performance.now();
  const img = paintNight(lit!, r.w, r.h, [r.x0, r.y1 - r.h * r.px, r.x0 + r.w * r.px, r.y1], 1);
  scope.postMessage({ type: 'nightRect', id: r.id, img, ms: performance.now() - t0 } satisfies WorldResponse, [img.data.buffer] as Transferable[]);
}

async function ground(m: WorldInit): Promise<void> {
  const t0 = performance.now();
  const { container: g, bytes } = await fetchContainer(m.dataRoot + m.files.ground);
  const info = (g.meta.grids as Record<string, GridInfo>).ground;
  const classes = g.u8('ground').slice();
  scope.postMessage({ type: 'ground', classes, w: info.shape[1], h: info.shape[0], ms: performance.now() - t0, bytes } satisfies WorldResponse,
    [classes.buffer] as Transferable[]);
}

scope.onmessage = (e: MessageEvent) => {
  const m = e.data as WorldRequest;
  if (m.type === 'init') {
    init = m;
    started = start(m).catch(fail);
  } else if (m.type === 'nightRect') {
    nightRect(m);                 // (asked for only once the coarse layer is in, so `lit` is there)
  } else if (init) {
    const job = m.type === 'night' ? night : ground;
    const cfg = init;
    started.then(() => job(cfg)).catch(fail);
  }
};
