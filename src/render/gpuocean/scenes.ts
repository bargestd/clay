// The two waters gpuocean renders in the game, as its host sees them (host.ts WaterScene): the sea, from the terrain's
// heightmaps and coast field, and the inland water (lagoons, the reservoir, rivers, ponds), from the ground classes.
// The data for both is prepared off the main thread (../water/water.worker.ts).
import * as THREE from 'three';
import type { TerrainData } from '../../gen/terrainSampler';
import { fromHalf, toHalf } from '../../gen/terrainMaps';
import { INLAND_LOOKS, INLAND_REACH, LEVEL_COARSE, type InlandAssets, type InlandRequest, type WaterAssets, type WaterRequest } from '../water/water.worker';
import type { Grid16, WaterScene } from './host';
import { PRESETS } from './vendor/presets';
import { seaExtentNow, seaRingReady, type SeaExtentNow } from '../water/seaExtent';
import { groundApi, groundF64, type GroundTerrain, type WaterSeen } from '../../gen/groundKernel';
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
/** how far up the beach (m from the waterline) the wash can run: ground a view of which brings the sea in; and with the surf (Quality.surf) */
const WASH = 12, WASH_SURF = 30;

function ask<Q, A>(req: Q): Promise<A> {
  return new Promise<A>((resolve, reject) => {
    const w = new Worker(new URL('../water/water.worker.ts', import.meta.url), { type: 'module', name: 'water' });
    w.onmessage = (e: MessageEvent<A>) => { w.terminate(); resolve(e.data); };
    w.onerror = (e) => { w.terminate(); reject(new Error(e.message)); };
    w.postMessage(req);
  });
}

/** Whether a scene's water can be on screen: asked once a frame, answered in Rust (wasm/accra-ground seen.rs, where the
 *  ground under a grid of screen rays is walked). Made at the first question, when the page has its ground (`ground`). */
class Seen {
  private k: WaterSeen | null = null;
  private at = 0;
  constructor(private readonly ground: () => GroundTerrain, private readonly first?: (k: WaterSeen) => void) {}

  /** the kernel, with this frame's camera given to it */
  with(camera: THREE.PerspectiveCamera): WaterSeen {
    let k = this.k;
    if (!k) {
      k = this.k = new (groundApi().WaterSeen)(this.ground());
      this.at = k.cam_ptr() >> 3;
      this.first?.(k);
    }
    const m = groundF64(), o = this.at, a = camera.projectionMatrixInverse.elements, b = camera.matrixWorld.elements, p = camera.position;
    for (let i = 0; i < 16; i++) { m[o + i] = a[i]; m[o + 16 + i] = b[i]; }
    m[o + 32] = p.x; m[o + 33] = p.y; m[o + 34] = p.z;
    m[o + 35] = Math.random() - 0.5; m[o + 36] = Math.random() - 0.5;
    return k;
  }
}

/** The sea: its bed from the two heightmaps, its shore from the coast field, with the film along the beach. */
export async function seaScene(data: TerrainData, ground: () => GroundTerrain, surf = false): Promise<WaterScene> {
  const { detail, ring, hOffset, hStep, coast } = data;
  const a = await ask<WaterRequest, WaterAssets>({
    detail: { data: detail.data, w: detail.w, h: detail.h, bounds: detail.bounds, res: detail.res },
    ring: { data: ring.data, w: ring.w, h: ring.h, bounds: ring.bounds, res: ring.res }, hOffset, hStep, coast, seaRing: await seaRingReady(), surf,
  });
  // (what is sea, for the view: below zero on the ring heightmap and inside the sea's extent, and the shore up to WASH.
  // Until 22 Dec 2026 the ring alone, whose cells are as wide as a beach: a view of nothing but the water's edge, straight
  // down from under 30 m or at a walker's own feet, found no sea and it was switched off)
  const seen = new Seen(ground);
  let extent: SeaExtentNow | null = null;
  let boxesOf: SeaExtentNow | null | undefined;
  return {
    by: (camera) => seen.with(camera).by_the_sea(),
    boxes(camera) {
      const x = seaExtentNow() ?? null;
      if (x === boxesOf) return null;
      const k = seen.with(camera);
      if (x && x !== extent) { extent = x; k.extent(x.mask); }
      // (found over a second's frames, not in one)
      const boxes = k.sea_boxes(surf ? WASH_SURF : WASH, 64);
      if (!boxes) return null;
      boxesOf = x;
      return boxes;
    },
    bedDetail: { data: a.bedDetail, w: detail.w, h: detail.h, bounds: detail.bounds, res: detail.res },
    bedRing: { data: a.bedRing, w: ring.w, h: ring.h, bounds: ring.bounds, res: ring.res },
    shore: coast && a.coastDw ? { data: a.coastDw, w: coast.w, h: coast.h, bounds: coast.bounds, res: coast.res } : null,
    level: null, coast: coast ?? null, reach: 0, bedSlope: 0, bedColor: SAND,
    calm: a.calm ? { data: a.calm, w: detail.w, h: detail.h, bounds: detail.bounds, res: detail.res } : null, calmLook: CALM, calmBed: MUD,
    // (the floor is drawn down to 45 m; the waves and the swash stay within a few metres of sea level)
    heights: [-60, 8],
    inView(camera) {
      const k = seen.with(camera), x = seaExtentNow();
      if (x && x !== extent) { extent = x; k.extent(x.mask); }
      return k.sea(SEA_RANGE, surf ? WASH_SURF : WASH);
    },
    wet: null,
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
  /** where the outlines of the city's waters are (water.json; water.worker.ts outlines) */
  waters?: string;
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
export async function inlandScene(src: InlandSource, ground: () => GroundTerrain): Promise<InlandScene> {
  const { detail, hOffset, hStep, coast } = src.data, bounds = detail.bounds, res = (bounds[2] - bounds[0]) / src.w;
  const a = await ask<InlandRequest, InlandAssets>({
    inland: true, classes: src.classes, w: src.w, h: src.h, bounds, res,
    detail: { data: detail.data, w: detail.w, h: detail.h, bounds: detail.bounds, res: detail.res }, hOffset, hStep, coast, bodies: src.data.water ?? [], waters: src.waters, levels: src.levels,
    custom: (src.custom ?? []).slice(0, 250 - INLAND_LOOKS.length).map((c, k) => ({ slot: INLAND_LOOKS.length + 1 + k, pts: c.pts, river: c.river, width: c.width, more: c.more, lines: c.lines })),
  });
  const land: Grid16 = { data: new Uint16Array([toHalf(0.5)]), w: 1, h: 1, bounds, res: bounds[2] - bounds[0] };
  const { look, lookW, lookH, lookCell } = a, nLooks = INLAND_LOOKS.length + Math.min(src.custom?.length ?? 0, 250 - INLAND_LOOKS.length);
  const looks = new Float32Array(nLooks), seen = new Seen(ground, (k) => k.inland(look, lookW, lookH, lookCell, bounds[0], bounds[3], nLooks));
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
      const k = seen.with(camera), any = k.inland_seen(INLAND_RANGE), m = groundF64(), o = k.looks_ptr() >> 3;
      for (let i = 0; i < nLooks; i++) looks[i] = m[o + i];
      return any;
    },
    wet: { look, w: lookW, h: lookH, cell: lookCell, x0: bounds[0], y1: bounds[3] },
  };
}
