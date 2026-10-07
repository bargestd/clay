// World worker: terrain + overview data -> heightmaps (for the samplers), terrain meshes, painted ground textures.
import { fetchContainer } from '../data/container';
import type { GridInfo } from '../data/manifest';
import { paintGround } from '../gen/groundPainter';
import { buildDetailMesh, buildRingMesh } from '../gen/terrainMesh';
import { TerrainSampler, type TerrainData } from '../gen/terrainSampler';
import type { WorkerScope, WorldInit, WorldResponse } from './protocol';

const scope = self as unknown as WorkerScope;

scope.onmessage = async (e: MessageEvent) => {
  const m = e.data as WorldInit;
  try {
    const t0 = performance.now();
    const ovP = fetchContainer(m.dataRoot + m.files.overview);
    const { container: terr, bytes: tBytes } = await fetchContainer(m.dataRoot + m.files.terrain);
    const grids = terr.meta.grids as Record<string, GridInfo>;
    const data: TerrainData = {
      detail: { data: terr.u16('h_detail').slice(), w: grids.h_detail.shape[1], h: grids.h_detail.shape[0], bounds: grids.h_detail.bounds, res: grids.h_detail.res },
      ring: { data: terr.u16('h_ring').slice(), w: grids.h_ring.shape[1], h: grids.h_ring.shape[0], bounds: grids.h_ring.bounds, res: grids.h_ring.res },
      hOffset: terr.meta.hOffset as number,
      hStep: terr.meta.hStep as number,
    };
    // the main thread needs the heightmaps first: they unblock building generation
    scope.postMessage({ type: 'terrain', data, ms: performance.now() - t0, bytes: tBytes } satisfies WorldResponse);

    const t1 = performance.now();
    const sampler = new TerrainSampler(data);
    const detail = buildDetailMesh(sampler, m.terrainStride);
    const ring = buildRingMesh(sampler, m.terrainStride);
    const meshMsg: WorldResponse = { type: 'terrainMesh', detail, ring, ms: performance.now() - t1 };
    scope.postMessage(meshMsg, [detail.positions.buffer, detail.normals.buffer, detail.uvs.buffer, detail.indices.buffer,
      ring.positions.buffer, ring.normals.buffer, ring.uvs.buffer, ring.indices.buffer] as Transferable[]);

    const t2 = performance.now();
    const { container: ov, bytes: oBytes } = await ovP;
    const imgs = paintGround(ov, terr, m.groundTexWidth, grids.h_detail.bounds);
    const groundMsg: WorldResponse = { type: 'ground', ...imgs, ms: performance.now() - t2, bytes: oBytes };
    scope.postMessage(groundMsg, [imgs.day, imgs.night, imgs.ring, imgs.roads.buffer] as Transferable[]);
  } catch (err) {
    scope.postMessage({ type: 'error', message: err instanceof Error ? err.message : String(err) } satisfies WorldResponse);
  }
};
