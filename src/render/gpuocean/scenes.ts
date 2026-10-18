// The two waters gpuocean renders in the game, as its host sees them (host.ts WaterScene): the sea, from the terrain's
// heightmaps and coast field, and the inland water (lagoons, the reservoir, rivers, ponds), from the ground classes.
// The data for both is prepared off the main thread (../water/water.worker.ts).
import * as THREE from 'three';
import type { TerrainData } from '../../gen/terrainSampler';
import { fromHalf, toHalf } from '../../gen/terrainMaps';
import { INLAND_LOOKS, INLAND_REACH, LEVEL_COARSE, type InlandAssets, type InlandRequest, type WaterAssets, type WaterRequest } from '../water/water.worker';
import type { Grid16, WaterScene } from './host';
import { PRESETS } from './vendor/presets';
import { inSea, seaRingReady } from '../water/seaExtent';
import type { InlandCustom } from './inland';

/** gpuocean's sand, which its sea keeps */
const SAND = [0.86, 0.78, 0.58] as const;
/** under Accra's inland water the ground is silt and laterite mud */
const MUD = [0.4, 0.33, 0.23] as const;
/** Sheltered sea (the lagoons open to it, harbour basins): the turbidity and chlorophyll of gpuocean's river preset,
 *  and a seventh of the sea's waves */
const CALM = [PRESETS.river.sTurbidity, PRESETS.river.chlorophyll * PRESETS.river.sChlorophyll, 0.86] as const;
/** the bed falls away from the bank at this slope, down to the look's depth (gpuocean's `depth`) */
const BANK_SLOPE = 0.35;
/** Water farther than this (m) does not bring its renderer in: from the middle of the city a strip of sea on the
 *  horizon, or a pond 25 km off, is a few rows of pixels under the haze, and the terrain's own painted water does for
 *  that. (Once some water nearer than this is in view, all of it is drawn, however far.) */
const SEA_RANGE = 30000, INLAND_RANGE = 20000;

function ask<Q, A>(req: Q): Promise<A> {
  return new Promise<A>((resolve, reject) => {
    const w = new Worker(new URL('../water/water.worker.ts', import.meta.url), { type: 'module', name: 'water' });
    w.onmessage = (e: MessageEvent<A>) => { w.terminate(); resolve(e.data); };
    w.onerror = (e) => { w.terminate(); reject(new Error(e.message)); };
    w.postMessage(req);
  });
}

/**
 * The ground under a 16 x 9 grid of screen rays, from the camera out to where each ray comes down to sea level (or to
 * `range` m): `at` is called with points along it (world x, z and the distance from the camera along the ground),
 * closer together near the camera, until it returns true. Coarse, and that is enough to ask whether some water can be
 * on screen: a miss only delays it by a frame or two as the camera turns (the rays jitter from frame to frame).
 */
function sweep(camera: THREE.PerspectiveCamera, r: THREE.Vector3, range: number, at: (x: number, z: number, d: number) => boolean): boolean {
  const p = camera.position, jx = Math.random() - 0.5, jy = Math.random() - 0.5;
  for (let a = 0; a < 16; a++) {
    for (let c = 0; c < 9; c++) {
      r.set(((a + 0.5 + jx) / 16) * 2 - 1, ((c + 0.5 + jy) / 9) * 2 - 1, 0.5).unproject(camera).sub(p).normalize();
      // (rays at or above the horizon reach all the way out)
      const hl = Math.hypot(r.x, r.z) || 1, dx = r.x / hl, dz = r.z / hl;
      const reach = Math.min((r.y < -1e-4 ? p.y / -r.y : Infinity) * hl, range);
      for (let k = 1; k <= 16; k++) {
        const d = reach * (k / 16) ** 2;
        if (at(p.x + dx * d, p.z + dz * d, d)) return true;
      }
    }
  }
  return false;
}

/** The sea: its bed from the two heightmaps, its shore from the coast field, with the film along the beach. */
export async function seaScene(data: TerrainData): Promise<WaterScene> {
  const { detail, ring, hOffset, hStep, coast } = data;
  const a = await ask<WaterRequest, WaterAssets>({
    detail: { data: detail.data, w: detail.w, h: detail.h, bounds: detail.bounds, res: detail.res },
    ring: { data: ring.data, w: ring.w, h: ring.h, bounds: ring.bounds, res: ring.res }, hOffset, hStep, coast, seaRing: await seaRingReady(),
  });
  const ray = new THREE.Vector3(), b = ring.bounds;
  // (the ring heightmap covers everything: below zero, and inside the sea's extent, is sea)
  const sea = (x: number, z: number): boolean => {
    const i = Math.min(ring.w - 1, Math.max(0, Math.floor((x - b[0]) / ring.res))), j = Math.min(ring.h - 1, Math.max(0, Math.floor((b[3] + z) / ring.res)));
    return hOffset + ring.data[j * ring.w + i] * hStep < 0 && inSea(x, -z, data);
  };
  return {
    bedDetail: { data: a.bedDetail, w: detail.w, h: detail.h, bounds: detail.bounds, res: detail.res },
    bedRing: { data: a.bedRing, w: ring.w, h: ring.h, bounds: ring.bounds, res: ring.res },
    shore: coast && a.coastDw ? { data: a.coastDw, w: coast.w, h: coast.h, bounds: coast.bounds, res: coast.res } : null,
    level: null, coast: coast ?? null, reach: 0, bedSlope: 0, bedColor: SAND,
    calm: a.calm ? { data: a.calm, w: detail.w, h: detail.h, bounds: detail.bounds, res: detail.res } : null, calmLook: CALM, calmBed: MUD,
    // (the floor is drawn down to 45 m; the waves and the swash stay within a few metres of sea level)
    heights: [-60, 8],
    inView: (camera) => sea(camera.position.x, camera.position.z) || sweep(camera, ray, SEA_RANGE, sea),
    occupied: null,
  };
}

export interface InlandScene extends WaterScene {
  /** how much of the inland water in view has each look (water.worker.ts INLAND_LOOKS, then the bodies' own: the look
   *  grid's value less one), near water counting for more; all zero while none is in view. Updated by inView. */
  looks: Float32Array;
  /** water cells of the ground classes it was made from */
  cells: number;
  /** the surface's height (m) at world (x, z) where there is inland water (its 20 m grid, the reach beyond the banks
   *  included), else NaN: the camera's floor over it (main.ts) */
  levelAt(x: number, z: number): number;
  /** the look grid's value at world (x, z): 0 no water, else 1 + the look's index (InlandLooks.slots) */
  lookAt(x: number, z: number): number;
  /** the surface's height on a coarse grid (water.worker.ts levelCoarse), for the reflection of the surroundings */
  levelCoarse: Grid16;
}

/** what the game knows of its inland water: the ground classes over the detail domain, and the pipeline's list of
 *  water bodies (terrain.bin) */
export interface InlandSource {
  classes: Uint8Array; w: number; h: number; data: TerrainData;
  /** the surface of water the editor drew or reshaped: a point inside it and its level (water.worker.ts inland) */
  levels?: { x: number; y: number; level: number }[];
  /** bodies with a look of their own (inland.ts InlandCustom): slots after the three kinds */
  custom?: InlandCustom[];
}

/**
 * The inland water: every cell the ground classes call water that is not the sea's. Its surface is the terrain's (the
 * pipeline flattened the ground under each body), its edge is the one the terrain paints, and gpuocean's water is laid
 * on those pixels alone (composite.ts InlandCompositePass), so here it only has to be wherever they can be: it reaches
 * INLAND_REACH further out than the classes have it.
 */
export async function inlandScene(src: InlandSource): Promise<InlandScene> {
  const { detail, hOffset, hStep, coast } = src.data, bounds = detail.bounds, res = (bounds[2] - bounds[0]) / src.w;
  const a = await ask<InlandRequest, InlandAssets>({
    inland: true, classes: src.classes, w: src.w, h: src.h, bounds, res,
    detail: { data: detail.data, w: detail.w, h: detail.h, bounds: detail.bounds, res: detail.res }, hOffset, hStep, coast, bodies: src.data.water ?? [], levels: src.levels,
    custom: (src.custom ?? []).slice(0, 250 - INLAND_LOOKS.length).map((c, k) => ({ slot: INLAND_LOOKS.length + 1 + k, pts: c.pts, river: c.river, width: c.width, more: c.more, lines: c.lines })),
  });
  const land: Grid16 = { data: new Uint16Array([toHalf(0.5)]), w: 1, h: 1, bounds, res: bounds[2] - bounds[0] };
  const { look, lookW, lookH, lookCell } = a, nLooks = INLAND_LOOKS.length + Math.min(src.custom?.length ?? 0, 250 - INLAND_LOOKS.length);
  const looks = new Float32Array(nLooks), ray = new THREE.Vector3();
  // how many cells of the look grid have water, summed from the north-west corner: any rectangle in four lookups
  const sum = new Uint32Array((lookW + 1) * (lookH + 1));
  for (let j = 0; j < lookH; j++) {
    for (let i = 0, row = 0; i < lookW; i++) {
      row += look[j * lookW + i] ? 1 : 0;
      sum[(j + 1) * (lookW + 1) + i + 1] = sum[j * (lookW + 1) + i + 1] + row;
    }
  }
  const col = (x: number) => Math.min(lookW, Math.max(0, Math.floor((x - bounds[0]) / lookCell)));
  const row = (z: number) => Math.min(lookH, Math.max(0, Math.floor((bounds[3] + z) / lookCell)));
  const lookAt = (x: number, z: number): number => {
    const i = Math.floor((x - bounds[0]) / lookCell), j = Math.floor((bounds[3] + z) / lookCell);
    return i < 0 || j < 0 || i >= lookW || j >= lookH ? 0 : look[j * lookW + i];
  };
  return {
    bedDetail: { data: a.wet[0], w: a.wetW, h: a.wetH, bounds, res: res * 2, mips: a.wet.slice(1) },
    bedRing: land,
    shore: { data: a.shore, w: src.w, h: src.h, bounds, res },
    level: { data: a.level, w: a.wetW, h: a.wetH, bounds, res: res * 2 },
    coast: null, reach: INLAND_REACH, bedSlope: BANK_SLOPE, bedColor: MUD, calm: null, calmLook: CALM, calmBed: MUD,
    heights: [a.levelRange[0] - 20, a.levelRange[1] + 4],
    looks, cells: a.cells, lookAt,
    levelCoarse: { data: a.levelCoarse, w: a.levelCoarseW, h: a.levelCoarseH, bounds, res: res * LEVEL_COARSE },
    levelAt(x, z) {
      const i = Math.floor((x - bounds[0]) / (res * 2)), j = Math.floor((bounds[3] + z) / (res * 2));
      if (i < 0 || j < 0 || i >= a.wetW || j >= a.wetH) return NaN;
      const o = j * a.wetW + i;
      return fromHalf(a.wet[0][o]) < 0 ? fromHalf(a.level[o]) : NaN;
    },
    inView(camera) {
      looks.fill(0);
      const here = lookAt(camera.position.x, camera.position.z);
      if (here) looks[here - 1] += 4;
      sweep(camera, ray, INLAND_RANGE, (x, z, d) => {
        const l = lookAt(x, z);
        if (l) looks[l - 1] += 1 / (1 + d / 800);
        return false;
      });
      let any = 0;
      for (let k = 0; k < nLooks; k++) any += looks[k];
      return any > 0;
    },
    occupied(x0, z0, x1, z1) {
      const i0 = col(x0), i1 = col(x1) + 1, j0 = row(z0), j1 = row(z1) + 1, W = lookW + 1;
      const ia = Math.min(i0, lookW), ib = Math.min(i1, lookW), ja = Math.min(j0, lookH), jb = Math.min(j1, lookH);
      return sum[jb * W + ib] - sum[ja * W + ib] - sum[jb * W + ia] + sum[ja * W + ia] > 0;
    },
  };
}
