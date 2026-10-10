// World worker: terrain heightmaps (for the samplers and the GPU), slope maps and node bounds for the GPU terrain; once
// the city is flyable, the night street-light texture and the ground classes.
import { fetchContainer } from '../data/container';
import type { GridInfo } from '../data/manifest';
import type { Bounds } from '../geo/frame';
import { paintNight } from '../gen/nightPainter';
import { decodeCoast, decodeDeltaPlanes, nodeBounds, slopeMips } from '../gen/terrainMaps';
import type { HeightGrid, TerrainData, WaterBody } from '../gen/terrainSampler';
import type { WorkerScope, WorldInit, WorldRequest, WorldResponse } from './protocol';

const scope = self as unknown as WorkerScope;
let init: WorldInit | null = null;
let started: Promise<void> = Promise.resolve();

const fail = (err: unknown) =>
  scope.postMessage({ type: 'error', message: err instanceof Error ? err.message : String(err) } satisfies WorldResponse);

async function start(m: WorldInit): Promise<void> {
  const t0 = performance.now();
  const { container: terr, bytes: tBytes } = await fetchContainer(m.dataRoot + m.files.terrain);
  const grids = terr.meta.grids as Record<string, GridInfo>;
  const grid = (name: string, prefix: string): HeightGrid => {
    const g = grids[name], [h, w] = g.shape;
    return { data: decodeDeltaPlanes(terr.u8(`${prefix}_lo`), terr.u8(`${prefix}_hi`), w, h), w, h, bounds: g.bounds, res: g.res };
  };
  const data: TerrainData = {
    detail: grid('h_detail', 'hd'), ring: grid('h_ring', 'hr'),
    hOffset: terr.meta.hOffset as number, hStep: terr.meta.hStep as number,
    water: terr.meta.water as WaterBody[] | undefined,
  };
  const co = grids.coast as (GridInfo & { unit: number[] }) | undefined;
  if (co && terr.has('co_dw_lo')) {
    const planes = ['dw', 's', 'top', 'toe'].map((k) => [terr.u8(`co_${k}_lo`), terr.u8(`co_${k}_hi`)] as [Uint8Array, Uint8Array]);
    data.coast = decodeCoast(planes, co.unit, co.shape[1], co.shape[0], co.bounds, co.res);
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

async function night(m: WorldInit): Promise<void> {
  const t0 = performance.now();
  const { container: ov, bytes } = await fetchContainer(m.dataRoot + m.files.overview);
  const img = paintNight(ov, m.nightTexWidth, detailBounds!);
  scope.postMessage({ type: 'night', night: img, ms: performance.now() - t0, bytes } satisfies WorldResponse, [img] as Transferable[]);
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
  } else if (init) {
    const job = m.type === 'night' ? night : ground;
    const cfg = init;
    started.then(() => job(cfg)).catch(fail);
  }
};
