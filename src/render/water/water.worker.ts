// Water worker (High and Ultra): what the sea needs that takes CPU time, off the main thread. For both oceans the sea
// bed as half floats the GPU can filter (the terrain's own height textures are integers); for the GLSL ocean
// (ocean.ts) the wave noise textures (noise.ts) and the photographic foam plates decoded to single-channel density;
// for gpuocean (../gpuocean, which makes its own noise on its device) the coast field's distance channel, and for its
// inland water (a second request, once the ground classes are in) where that water is, how far from its banks, the
// height of its surface, and which of gpuocean's looks each stretch of it gets. For all of them the sea's extent
// (src/gen/seaOutline.ts): outside it the bed is land, whatever the ground's height.
import { coastTexels, nodeBounds, slopeMips, toHalf, type SlopeLevel } from '../../gen/terrainMaps';
import { defaultSeaRing, rasterRing, seaNodeFlags } from '../../gen/seaOutline';
import { bboxOf, inside as inRing, lineDist, type Pt } from '../../gen/place/geom';
import { distanceTo } from '../../gen/distance';
import type { CoastGrid, WaterBody } from '../../gen/terrainSampler';
import { coastDistance } from '../gpuocean/coastField';
import { capillaryNoise, gravityNoiseSet, type CapillaryNoise, type GravityNoise } from './noise';

/** land is capped here in the sea-bed textures: only its sign matters, and a bluff must not bleed into the filtered depth */
export const BED_LAND_CAP = 0.5;

/** Inland water for gpuocean: the ground classes (10 m, class in the low nibble, 9 = water) over the detail domain. */
export interface InlandRequest {
  inland: true;
  classes: Uint8Array;
  w: number;
  h: number;
  /** xmin, ymin, xmax, ymax (local m) and cell size of the class grid */
  bounds: readonly number[];
  res: number;
  detail: { data: Uint16Array; w: number; h: number; bounds: readonly number[]; res: number };
  hOffset: number;
  hStep: number;
  coast?: CoastGrid;
  bodies: WaterBody[];
  /** the surface of water the editor drew or reshaped (a point inside it, its level): over the bodies' own */
  levels?: { x: number; y: number; level: number }[];
  /** bodies the editor gave a look of their own (InlandCustom): its slot in the look grid (from INLAND_LOOKS.length
   *  + 1), its outline or, for a river, its line and width */
  custom?: { slot: number; pts: Pt[]; river: boolean; width: number; more?: Pt[][]; lines?: { pts: Pt[]; width: number }[] }[];
}

export { INLAND_LOOKS, type InlandLook } from './looks';

export interface InlandAssets {
  /** on the class grid, R16F: signed distance to the banks (m, + on land; +-4096 beyond 150 m), for water taken
   *  INLAND_REACH wider than the classes have it (see there) */
  shore: Uint16Array;
  /** at half the class grid's resolution and then halved again and again down to 1 x 1, R16F: INLAND_WET where a texel
   *  holds any of that water, 0.5 where it holds none (the renderer's test for "only land around here") */
  wet: Uint16Array[];
  wetW: number;
  wetH: number;
  /** at half the class grid's resolution, R16F: the height (m) of the nearest water's surface: its body's level (see
   *  inland(): the ground under it has a depth now) */
  level: Uint16Array;
  /** lowest and highest of those levels (m) */
  levelRange: [number, number];
  /** the same levels on a coarse grid (LEVEL_COARSE class cells a texel, the middle of each block), R16F: the
   *  surroundings' reflection finds the water's surface from it (src/render/gpuocean/composite.ts envInland) */
  levelCoarse: Uint16Array;
  levelCoarseW: number;
  levelCoarseH: number;
  /** coarse grid over the same bounds (cells of `lookCell` m): which look (1 + its index in INLAND_LOOKS) the water in
   *  or next to a cell has, 0 where there is none */
  look: Uint8Array;
  lookW: number;
  lookH: number;
  lookCell: number;
  /** water cells found */
  cells: number;
  ms: number;
}

/** gpuocean's inland water reaches this far (m) beyond the class cells: the terrain's own painted edge, which wanders
 *  by up to a cell either side of them, is what cuts it (gpuocean/composite.ts), so the water must be there to be cut */
export const INLAND_REACH = 12;
/** class cells a texel of InlandAssets.levelCoarse (80 m) */
export const LEVEL_COARSE = 8;
/** value of a `wet` texel with water in it (far below any bed, so that a bilinear lookup with the slightest share of
 *  one reads as water) */
export const INLAND_WET = -1000;

/** a heightmap as the workers are handed it (the TerrainData grid's numbers) */
export interface GridIn { data: Uint16Array; w: number; h: number; bounds: readonly number[]; res: number }

export interface WaterRequest {
  /** the GLSL ocean's noise and foam plates, in coverage ramp order (sparse lace, mid sheets, dense raft) */
  plateUrls?: string[];
  /** gpuocean: the coast field, for its distance to the waterline as a texture */
  coast?: CoastGrid;
  detail: GridIn;
  ring: GridIn;
  hOffset: number;
  hStep: number;
  /** the sea's extent (world.json `sea`); none: the default, traced from the data */
  seaRing?: Pt[] | null;
  /** gpuocean with the surf (Quality.surf): the distance to the waterline carried on out to sea (wasm/accra-sea shore.rs) */
  surf?: boolean;
}

/** The sea's extent made into what each part of the game reads: its ring (the default when none was given), where it
 *  is on the ring heightmap's grid (1 = inside), the terrain's quadtree nodes wholly inside it (seaNodeFlags), and the
 *  sea bed textures with the land outside it capped. Asked again when the editor reshapes it (seaExtent.ts). */
export interface SeaRequest { sea: true; detail: GridIn; ring: GridIn; hOffset: number; hStep: number; seaRing: Pt[] | null; beds: boolean }
export interface SeaAssets { ring: Pt[]; mask: Uint8Array; nodes: Uint8Array; bedDetail: Uint16Array; bedRing: Uint16Array; ms: number }

/** The editor's sea bed (the Sea's Properties, Sea bed): where the sea is (inside its extent, below sea level), the
 *  ground beyond `edge` m of the nearest shore (the mainland's or an island's: ground above sea level inside the
 *  extent is an island, and is left alone) falls to `depth` m over `falloff` m, `taper` shaping that fall (0 it
 *  drops at once and levels out, 0.5 an even slope, 1 gently and then steeply). Within `edge` of a shore nothing
 *  changes (the beach, the coast model, the surf's edge). Made from the heights as the pipeline made them, so it is
 *  never applied twice. */
export interface BedShape { depth: number; edge: number; falloff: number; taper: number }
export interface SeaBedRequest { seabed: true; detail: GridIn; ring: GridIn; hOffset: number; hStep: number; seaRing: Pt[] | null; shape: BedShape | null;
  /** the surf's shelf laid under it first (Quality.surf; wasm/accra-sea shore.rs shelf): the coast field, the beaches' beds (beach.ts) */
  surf?: { coast: CoastGrid; beach: Float64Array;
    /** with the coarse map of the sea near the shore, for a sheet that has no field of its own (plainSurf.ts) */ near?: boolean } }
export interface SeaBedAssets {
  /** the heightmaps with the bed shaped (the pipeline's where `shape` was null) */
  detail: Uint16Array;
  ring: Uint16Array;
  /** the rows that hold sea, which are all that can differ from the pipeline's: [first, end) */
  rowsD: [number, number];
  rowsR: [number, number];
  slopeDetail: SlopeLevel[];
  slopeRing: SlopeLevel[];
  /** the terrain's culling boxes for these heights (without the coast model and the grading: merged into the old) */
  nodes: Float32Array;
  /** gpuocean's sea bed textures (as seaExtent makes them) */
  bedDetail: Uint16Array;
  bedRing: Uint16Array;
  /** where asked for (SeaBedRequest.surf.near): the depth and the distance off the shore on the detail grid, a byte each */
  near?: Uint8Array<ArrayBuffer>;
  ms: number;
}

export interface WaterAssets {
  gravity: GravityNoise | null;
  capillary: CapillaryNoise | null;
  /** the plates as one R8 stack (size x size x count), or null when they could not be decoded */
  plates: Uint8Array | null;
  plateSize: number;
  plateCount: number;
  /** sea bed heights (m, capped on land and outside the sea's extent) as R16F, north-first rows like the heightmaps */
  bedDetail: Uint16Array;
  bedRing: Uint16Array;
  /** the sea's extent the beds were made with (see SeaAssets) */
  sea: Omit<SeaAssets, 'bedDetail' | 'bedRing' | 'ms'>;
  /** signed distance to the waterline (m, + on land) as R16F over the coast field's grid; +-4096 where it is not stored */
  coastDw: Uint16Array | null;
  /** gpuocean: where the sea is sheltered water (0 to 1) as R16F on the detail heightmap's grid: see sheltered() */
  calm: Uint16Array | null;
  ms: number;
}

// Decoded with colorSpaceConversion 'none' on purpose: these are density masks compared against a threshold, not
// radiometric colour, and a colour-managed decode would silently re-tune the erosion ramp.
async function loadPlates(urls: string[]): Promise<{ data: Uint8Array; size: number } | null> {
  if (typeof OffscreenCanvas === 'undefined') return null;
  try {
    const bitmaps = await Promise.all(urls.map(async (url) => createImageBitmap(await (await fetch(url)).blob(), { colorSpaceConversion: 'none' })));
    const size = bitmaps[0].width;
    const canvas = new OffscreenCanvas(size, size);
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;
    const data = new Uint8Array(size * size * bitmaps.length);
    bitmaps.forEach((bm, layer) => {
      ctx.drawImage(bm, 0, 0, size, size);
      bm.close();
      const px = ctx.getImageData(0, 0, size, size).data;
      const o = layer * size * size;
      for (let i = 0; i < size * size; i++) data[o + i] = px[i * 4];
    });
    return { data, size };
  } catch {
    return null;
  }
}

function bedTexels(u: Uint16Array, hOffset: number, hStep: number, inSea?: Uint8Array): Uint16Array {
  const out = new Uint16Array(u.length), land = toHalf(BED_LAND_CAP);
  for (let i = 0; i < u.length; i++) out[i] = inSea && !inSea[i] ? land : toHalf(Math.min(hOffset + u[i] * hStep, BED_LAND_CAP));
  return out;
}

/** the sea's extent (SeaAssets) for these heightmaps and this ring, or the default one */
export function seaExtent(m: { detail: GridIn; ring: GridIn; hOffset: number; hStep: number; seaRing?: Pt[] | null; beds?: boolean }): SeaAssets {
  const t0 = performance.now(), r = m.ring, d = m.detail;
  const ring = m.seaRing && m.seaRing.length >= 3 ? m.seaRing : defaultSeaRing(r, m.hOffset, m.hStep);
  const mask = rasterRing(ring, r.w, r.h, r.bounds, r.res);
  const beds = m.beds !== false;
  // (two empty arrays when the beds are not asked for: one buffer listed twice cannot be transferred)
  return { ring, mask, nodes: seaNodeFlags(mask, r),
    bedDetail: beds ? bedTexels(d.data, m.hOffset, m.hStep, rasterRing(ring, d.w, d.h, d.bounds, d.res)) : new Uint16Array(0),
    bedRing: beds ? bedTexels(r.data, m.hOffset, m.hStep, mask) : new Uint16Array(0), ms: performance.now() - t0 };
}

/** smooth noise in -1..1 on a lattice of `l` m, an integer hash for its corners (the pipeline's _value_noise, with
 *  its own lattice) */
function valueNoise(x: number, y: number, l: number, seed: number): number {
  const fx = x / l, fy = y / l, ix = Math.floor(fx), iy = Math.floor(fy);
  let tx = fx - ix, ty = fy - iy;
  tx = tx * tx * (3 - 2 * tx); ty = ty * ty * (3 - 2 * ty);
  const v = (i: number, j: number) => {
    let h = Math.imul(i, 1597334677) ^ Math.imul(j, 3812015801) ^ Math.imul(seed, 2654435761);
    h = Math.imul(h ^ (h >>> 15), 2246822519);
    h ^= h >>> 13;
    return ((h >>> 0) / 4294967295) * 2 - 1;
  };
  return (v(ix, iy) * (1 - tx) + v(ix + 1, iy) * tx) * (1 - ty) + (v(ix, iy + 1) * (1 - tx) + v(ix + 1, iy + 1) * tx) * ty;
}
/** the sea bed's banks and hollows (the pipeline's SEA_ROUGH layers, -1..1 overall), what a grid of `res` m holds */
const BED_ROUGH: [number, number][] = [[3000, 8], [1200, 4.5], [500, 2.2], [220, 1], [130, 0.5]];
function bedRough(x: number, y: number, res: number): number {
  let n = 0;
  BED_ROUGH.forEach(([l, a], k) => { if (l >= 4 * res) n += (a / 16.2) * valueNoise(x + k * 977, y - k * 613, l, 80 + k); });
  return n;
}

/** how far down the bed falls (0 at the edge .. 1 at full depth) at `d` m from the shore */
function bedFall(d: number, s: BedShape): number {
  const u = Math.min(1, Math.max(0, (d - s.edge) / Math.max(s.falloff, 1))), p = 1 + 6 * Math.abs(s.taper - 0.5);
  return s.taper < 0.5 ? 1 - (1 - u) ** p : u ** p;
}

/** the sea bed shaped (BedShape) in both heightmaps, and what the renderers make of them */
export async function seaBed(m: SeaBedRequest): Promise<SeaBedAssets> {
  const t0 = performance.now(), { hOffset: off, hStep: step, shape } = m;
  let r = m.ring, d = m.detail, near: Uint8Array<ArrayBuffer> | undefined;
  if (m.surf) {
    const { coast: c, beach } = m.surf, k = await seaKernel(), at = (g: GridIn) => Float64Array.of(g.bounds[0], g.bounds[3], g.res, off, step);
    const field = k.shore_field(c.rows, c.data, c.w, c.h, c.res), fat = Float64Array.of(c.w, c.bounds[0], c.bounds[3], c.res);
    const calm = sheltered(d.data, d.w, d.h, d.res, off, step), cat = Float64Array.of(d.w, d.bounds[0], d.bounds[3], d.res);
    d = { ...d, data: k.shore_shelf(d.data, d.w, at(d), field, fat, calm, cat, beach) as Uint16Array<ArrayBuffer> };
    r = { ...r, data: k.shore_shelf(r.data, r.w, at(r), field, fat, calm, cat, beach) as Uint16Array<ArrayBuffer> };
    if (m.surf.near) near = k.shore_near(d.data, d.w, at(d), field, fat) as Uint8Array<ArrayBuffer>;
  }
  const ringPts = m.seaRing && m.seaRing.length >= 3 ? m.seaRing : defaultSeaRing(r, off, step);
  const zOf = (u: number) => off + u * step, uOf = (z: number) => Math.min(65535, Math.max(0, Math.round((z - off) / step)));
  // the sea on each grid: inside the extent, below sea level; everything else is shore (the mainland, islands)
  const seaOf = (g: GridIn) => {
    const inExt = rasterRing(ringPts, g.w, g.h, g.bounds, g.res), sea = new Uint8Array(g.w * g.h), land = new Uint8Array(g.w * g.h);
    let j0 = g.h, j1 = 0;
    for (let o = 0; o < sea.length; o++) {
      sea[o] = +(inExt[o] === 1 && zOf(g.data[o]) < 0);
      land[o] = 1 - sea[o];
      if (sea[o]) { const j = (o / g.w) | 0; if (j < j0) j0 = j; if (j + 1 > j1) j1 = j + 1; }
    }
    return { inExt, sea, land, rows: [Math.min(j0, j1), j1] as [number, number] };
  };
  const sd = seaOf(d), sr = seaOf(r);
  const detail = d.data.slice(), ring = r.data.slice();
  if (shape) {
    // distance from the shore (m, from cell centres): on the ring, which holds the whole coast; on the detail grid its
    // own, but never more than the ring's (land beyond the detail box is only in the ring)
    const distR = distanceTo(sr.land, r.w, r.h), distD = distanceTo(sd.land, d.w, d.h);
    const ringDist = (x: number, y: number) => {
      const fi = (x - r.bounds[0]) / r.res - 0.5, fj = (r.bounds[3] - y) / r.res - 0.5;
      const i = Math.min(r.w - 2, Math.max(0, Math.floor(fi))), j = Math.min(r.h - 2, Math.max(0, Math.floor(fj))), tx = Math.min(1, Math.max(0, fi - i)), ty = Math.min(1, Math.max(0, fj - j));
      const at = (a: number, b: number) => distR[b * r.w + a];
      return ((at(i, j) * (1 - tx) + at(i + 1, j) * tx) * (1 - ty) + (at(i, j + 1) * (1 - tx) + at(i + 1, j + 1) * tx) * ty) * r.res;
    };
    const shaped = (z0: number, dist: number, x: number, y: number, res: number) => {
      const s = bedFall(dist, shape);
      if (s <= 0) return z0;
      // (banks and hollows of an eighth of the depth either way, as deep water's in the pipeline's bed)
      const zt = Math.min(-1, -shape.depth + 0.12 * Math.min(shape.depth, 100) * bedRough(x, y, res));
      return Math.min(-0.3, z0 + (zt - z0) * s);
    };
    for (let j = sd.rows[0]; j < sd.rows[1]; j++) {
      const y = d.bounds[3] - (j + 0.5) * d.res;
      for (let i = 0; i < d.w; i++) {
        const o = j * d.w + i;
        if (!sd.sea[o]) continue;
        const x = d.bounds[0] + (i + 0.5) * d.res, dist = Math.min((distD[o] - 0.5) * d.res, ringDist(x, y));
        detail[o] = uOf(shaped(zOf(d.data[o]), dist, x, y, d.res));
      }
    }
    // the ring: inside the detail box moved by what the bed moved there (its 2 x 2 means), outside the same bed with
    // the layers it can hold
    const i0 = Math.round((d.bounds[0] - r.bounds[0]) / r.res), j0 = Math.round((r.bounds[3] - d.bounds[3]) / r.res);
    const dw = d.w >> 1, dh = d.h >> 1;
    for (let j = sr.rows[0]; j < sr.rows[1]; j++) {
      const y = r.bounds[3] - (j + 0.5) * r.res;
      for (let i = 0; i < r.w; i++) {
        const o = j * r.w + i;
        if (!sr.sea[o]) continue;
        const a = i - i0, b = j - j0;
        if (a >= 0 && b >= 0 && a < dw && b < dh) {
          let delta = 0;
          for (let q = 0; q < 4; q++) { const k = (2 * b + (q >> 1)) * d.w + 2 * a + (q & 1); delta += (detail[k] - d.data[k]) * step; }
          ring[o] = uOf(zOf(r.data[o]) + delta / 4);
        } else {
          const x = r.bounds[0] + (i + 0.5) * r.res;
          ring[o] = uOf(shaped(zOf(r.data[o]), (distR[o] - 0.5) * r.res, x, y, r.res));
        }
      }
    }
  }
  const dg = { ...d, data: detail, bounds: d.bounds as [number, number, number, number] }, rg = { ...r, data: ring, bounds: r.bounds as [number, number, number, number] };
  return {
    detail, ring, rowsD: sd.rows, rowsR: sr.rows, slopeDetail: slopeMips(dg, step), slopeRing: slopeMips(rg, step),
    nodes: nodeBounds({ detail: dg, ring: rg, hOffset: off, hStep: step }),
    bedDetail: bedTexels(detail, off, step, sd.inExt), bedRing: bedTexels(ring, off, step, sr.inExt), near, ms: performance.now() - t0,
  };
}

/** water behind a passage narrower than this (m) is sheltered from the open sea, which is water this far (m) from land */
const PASSAGE = 250, OPEN_WATER = 300;

/**
 * Where the sea is not open sea: ground below sea level that the open sea (which reaches the detail domain's edges)
 * only gets to through a gap narrower than PASSAGE. Those are the lagoons that are open to it (the Densu delta) and
 * the basins behind breakwaters: still, silted water at sea level, which the pipeline's heightmap cannot tell from sea.
 */
export function sheltered(u: Uint16Array, w: number, h: number, res: number, hOffset: number, hStep: number, passage = PASSAGE): Uint16Array {
  const land = new Uint8Array(w * h);
  for (let o = 0; o < w * h; o++) land[o] = +(hOffset + u[o] * hStep >= 0);
  // the open sea: flooded from the edges through water at least PASSAGE wide, then let back out to the shores
  const fromLand = distanceTo(land, w, h), half = passage / 2 / res, open = new Uint8Array(w * h), stack = new Int32Array(w * h);
  let top = 0;
  const seed = (o: number) => { if (!open[o] && fromLand[o] > half) { open[o] = 1; stack[top++] = o; } };
  // (it starts where the edge crosses wide water: a lagoon that the domain's edge cuts through is not the open sea)
  const edge = (o: number) => { if (fromLand[o] * res > OPEN_WATER) seed(o); };
  for (let i = 0; i < w; i++) { edge(i); edge((h - 1) * w + i); }
  for (let j = 0; j < h; j++) { edge(j * w); edge(j * w + w - 1); }
  while (top) {
    const p = stack[--top], i = p % w, j = (p - i) / w;
    if (i > 0) seed(p - 1);
    if (i < w - 1) seed(p + 1);
    if (j > 0) seed(p - w);
    if (j < h - 1) seed(p + w);
  }
  const fromOpen = distanceTo(open, w, h), mask = new Float32Array(w * h);
  for (let o = 0; o < w * h; o++) mask[o] = !land[o] && fromOpen[o] > half + 1.5 ? 1 : 0;
  // (softened over a cell either way: the look changes across the mouth, not at a line)
  const out = new Uint16Array(w * h);
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      let s = 0, n = 0;
      for (let b = Math.max(0, j - 1); b <= Math.min(h - 1, j + 1); b++) for (let a = Math.max(0, i - 1); a <= Math.min(w - 1, i + 1); a++) { s += mask[b * w + a]; n++; }
      out[j * w + i] = toHalf(s / n);
    }
  }
  return out;
}

/** which of gpuocean's looks a body of water gets from what OSM calls it, or 0 if that does not say (a pond, or
 *  plain "water": those go by where they are and by their shape) */
function lookOf(b: WaterBody): number {
  const name = (b.name ?? '').toLowerCase();
  if (/lagoon|salt/.test(name)) return 3;
  if (/river|stream|drain|canal/.test(name)) return 2;
  if (/lake|reservoir|dam\b/.test(name)) return 1;
  if (b.kind === 'reservoir' || b.kind === 'lake') return 1;
  if (b.kind === 'river' || b.kind === 'canal' || b.kind === 'stream') return 2;
  if (b.kind === 'salt_pond' || b.kind === 'lagoon') return 3;
  return 0;
}

/**
 * Inland water: the cells the classes call water, where the ground is not below sea level (that is the sea's) and not
 * the open coast's beach (cells the 10 m land cover calls water there are surf, and the terrain no longer paints them).
 */
function inland(m: InlandRequest): InlandAssets {
  const t0 = performance.now();
  const { classes, w, h, bounds, res, detail: dt, hOffset, hStep, coast } = m;
  const water = new Uint8Array(w * h), land = new Uint8Array(w * h);
  /** the terrain's height at a class cell's centre (the heightmap, bilinear) */
  const heightAt = (i: number, j: number): number => {
    const x = bounds[0] + (i + 0.5) * res, y = bounds[3] - (j + 0.5) * res;
    const fx = Math.min(Math.max((x - dt.bounds[0]) / dt.res - 0.5, 0), dt.w - 1.001), i0 = Math.floor(fx), tx = fx - i0;
    const fy = Math.min(Math.max((dt.bounds[3] - y) / dt.res - 0.5, 0), dt.h - 1.001), j0 = Math.floor(fy), ty = fy - j0, p = j0 * dt.w + i0;
    return hOffset + hStep * ((dt.data[p] * (1 - tx) + dt.data[p + 1] * tx) * (1 - ty) + (dt.data[p + dt.w] * (1 - tx) + dt.data[p + dt.w + 1] * tx) * ty);
  };
  // the cells it may be (not the open coast's beach); then each stretch of them (connected cells) at the level of the
  // body found in it: its surface is no longer the ground under it (the pipeline gives the beds their depth:
  // terrain.py inland_depth), and a body's stretch is inland water however deep its bed. A stretch no body was made for
  // is at the ground's height, which the pipeline left at its surface, and below sea level it is the sea's
  for (let j = 0; j < h; j++) {
    const y = bounds[3] - (j + 0.5) * res;
    for (let i = 0; i < w; i++) {
      const o = j * w + i;
      if ((classes[o] & 15) !== 9) continue;
      const dw = coast ? coastDistance(coast, bounds[0] + (i + 0.5) * res, -y) : NaN;
      if (!(Math.abs(dw) < 55)) water[o] = 1;
    }
  }
  const stretch = new Int32Array(w * h).fill(-1), stretchLevel: number[] = [];
  for (let o = 0, q: number[] = []; o < w * h; o++) {
    if (!water[o] || stretch[o] >= 0) continue;
    const id = stretchLevel.length;
    stretchLevel.push(NaN);
    stretch[o] = id;
    q.length = 0;
    q.push(o);
    while (q.length) {
      const k = q.pop()!, i = k % w;
      for (const n of [i > 0 ? k - 1 : -1, i < w - 1 ? k + 1 : -1, k - w, k + w]) if (n >= 0 && n < w * h && water[n] && stretch[n] < 0) { stretch[n] = id; q.push(n); }
    }
  }
  // Connected water may hold several bodies at their own levels (the Weija reservoir, the Densu below its dam and the
  // salt ponds at its mouth are one stretch): each cell takes the level of the body nearest it through the water (a
  // flood from every body's point at once). The editor's levels (drawn or reshaped water) stand for their stretch.
  const seeds: { o: number; c: number; lv: number; over: boolean }[] = [];
  const settle = (x: number, y: number, lv: number, over: boolean) => {
    const ci = Math.floor((x - bounds[0]) / res), cj = Math.floor((bounds[3] - y) / res);
    for (let r = 0; r <= 4; r++) for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) {
      const i = ci + di, j = cj + dj;
      if (i < 0 || j < 0 || i >= w || j >= h) continue;
      const c = stretch[j * w + i];
      if (c >= 0) { seeds.push({ o: j * w + i, c, lv, over }); if (over || Number.isNaN(stretchLevel[c])) stretchLevel[c] = lv; return; }
    }
  };
  for (const b of m.bodies) if (b.level !== undefined) settle(b.x, b.y, b.level - 0.3, false);
  for (const l of m.levels ?? []) settle(l.x, l.y, l.level, true);
  const overC = new Set(seeds.filter((d) => d.over).map((d) => d.c)), cellLevel = new Float32Array(w * h).fill(NaN);
  {
    const queue = new Int32Array(w * h);
    let head = 0, tail = 0;
    for (const d of seeds) if ((d.over || !overC.has(d.c)) && Number.isNaN(cellLevel[d.o])) { cellLevel[d.o] = d.lv; queue[tail++] = d.o; }
    while (head < tail) {
      const k = queue[head++], i = k % w, lv = cellLevel[k];
      for (const n of [i > 0 ? k - 1 : -1, i < w - 1 ? k + 1 : -1, k - w, k + w]) if (n >= 0 && n < w * h && water[n] && Number.isNaN(cellLevel[n])) { cellLevel[n] = lv; queue[tail++] = n; }
    }
  }
  const surfaceAt = (o: number): number => (!Number.isNaN(cellLevel[o]) ? cellLevel[o] : heightAt(o % w, Math.floor(o / w)));
  let cells = 0;
  for (let o = 0; o < w * h; o++) {
    if (water[o] && Number.isNaN(stretchLevel[stretch[o]]) && heightAt(o % w, Math.floor(o / w)) < -0.05) water[o] = 0;
    if (water[o]) cells++; else land[o] = 1;
  }
  // distance to the bank from inside, and to the water from outside (with which water that is), at the cells' centres
  const from = new Int32Array(w * h);
  const inside = distanceTo(land, w, h), outside = distanceTo(water, w, h, from);
  const shore = new Uint16Array(w * h);
  for (let o = 0; o < w * h; o++) {
    const s = (water[o] ? -(inside[o] - 0.5) : outside[o] - 0.5) * res - INLAND_REACH;
    shore[o] = toHalf(Math.abs(s) > 150 ? Math.sign(s) * 4096 : s);
  }
  // at half resolution: whether there is any of it in a texel, and the level of the water nearest to it
  const wetW = w >> 1, wetH = h >> 1, reach = (INLAND_REACH + res) / res;
  const level = new Uint16Array(wetW * wetH), any = new Uint8Array(wetW * wetH), levelRange: [number, number] = [Infinity, -Infinity];
  for (let j = 0; j < wetH; j++) {
    for (let i = 0; i < wetW; i++) {
      const o = j * 2 * w + i * 2;
      any[j * wetW + i] = +(outside[o] < reach || outside[o + 1] < reach || outside[o + w] < reach || outside[o + w + 1] < reach);
      const src = cells ? from[o] : o;
      const lv = surfaceAt(src);
      level[j * wetW + i] = toHalf(lv);
      if (lv < levelRange[0]) levelRange[0] = lv;
      if (lv > levelRange[1]) levelRange[1] = lv;
    }
  }
  const dry = toHalf(0.5), wetHalf = toHalf(INLAND_WET);
  const wet: Uint16Array[] = [];
  for (let a = any, aw = wetW, ah = wetH; ;) {
    wet.push(Uint16Array.from(a, (v) => (v ? wetHalf : dry)));
    if (aw === 1 && ah === 1) break;
    // (a texel of the next level takes every texel of this one that its rectangle touches: sizes need not be even)
    const bw = Math.max(1, aw >> 1), bh = Math.max(1, ah >> 1), b = new Uint8Array(bw * bh);
    for (let j = 0; j < bh; j++) {
      const j0 = Math.floor((j * ah) / bh), j1 = Math.min(ah - 1, Math.ceil(((j + 1) * ah) / bh) - 1);
      for (let i = 0; i < bw; i++) {
        const i0 = Math.floor((i * aw) / bw), i1 = Math.min(aw - 1, Math.ceil(((i + 1) * aw) / bw) - 1);
        let v = 0;
        for (let q = j0; q <= j1 && !v; q++) for (let p = i0; p <= i1; p++) v |= a[q * aw + p];
        b[j * bw + i] = v;
      }
    }
    a = b; aw = bw; ah = bh;
  }

  // ---- which look each stretch of water has (per cell of the look grid): see below, in the order they are tried
  const comp = new Int32Array(w * h), stack = new Int32Array(cells + 1);
  const area: number[] = [0], widest: number[] = [0];
  for (let o = 0; o < w * h; o++) {
    if (!water[o] || comp[o]) continue;
    const c = area.length;
    let n = 0, top = 0, wd = 0;
    stack[top++] = o; comp[o] = c;
    while (top) {
      const p = stack[--top], pi = p % w, pj = (p - pi) / w;
      n++;
      if (inside[p] > wd) wd = inside[p];
      for (let b = Math.max(0, pj - 1); b <= Math.min(h - 1, pj + 1); b++) {
        for (let a = Math.max(0, pi - 1); a <= Math.min(w - 1, pi + 1); a++) {
          const q = b * w + a;
          if (water[q] && !comp[q]) { comp[q] = c; stack[top++] = q; }
        }
      }
    }
    area.push(n); widest.push(wd);
  }
  // connected water is named by the largest of the pipeline's bodies whose centre lies on it
  const named = new Uint8Array(area.length), namedArea = new Float64Array(area.length);
  for (const b of m.bodies) {
    const look = lookOf(b);
    const i = Math.floor((b.x - bounds[0]) / res), j = Math.floor((bounds[3] - b.y) / res);
    if (!look || i < 0 || j < 0 || i >= w || j >= h) continue;
    // (a river's centre can lie beside it: the nearest water within 150 m)
    const o = j * w + i, c = water[o] ? comp[o] : outside[o] * res < 150 ? comp[from[o]] : 0;
    if (c && b.area_m2 > namedArea[c]) { namedArea[c] = b.area_m2; named[c] = look; }
  }
  // Connected water is not always one kind (the reservoir, the river below its dam and the salt works at its mouth
  // are one stretch), and salt works are many pans between dikes, mapped one by one as ponds. So first of all a body
  // of five hectares or more that says what it is speaks for the water within its own extent (a disc of its area).
  const fields = m.bodies.filter((b) => lookOf(b) && b.area_m2 > 5e4).map((b) => ({ x: b.x, y: b.y, r2: b.area_m2 / Math.PI, look: lookOf(b) }));
  const fieldLook = (x: number, y: number): number => {
    let look = 0, best = 1;
    for (const f of fields) {
      const d = ((x - f.x) ** 2 + (y - f.y) ** 2) / f.r2;
      if (d < best) { best = d; look = f.look; }
    }
    return look;
  };
  // unnamed water is a river if it is long for its width (area over half-width squared: a disc scores 3, a stretch
  // of stream 10 m wide and 160 m long 16, a channel 60 m wide and 500 m long 30) and nowhere much over 100 m across;
  // or very long whatever its width; else it is still water
  const shapeLook = (c: number): number => {
    const slender = area[c] / Math.max(widest[c] * widest[c], 1);
    return (slender > 16 && widest[c] * res < 60) || slender > 30 ? 2 : 1;
  };
  const lookCell = 160, lookW = Math.ceil((bounds[2] - bounds[0]) / lookCell), lookH = Math.ceil((bounds[3] - bounds[1]) / lookCell), k = lookCell / res;
  const own = new Uint8Array(lookW * lookH), look = new Uint8Array(lookW * lookH), width = new Float32Array(lookW * lookH), big = new Int32Array(lookW * lookH);
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const o = j * w + i;
      if (!water[o]) continue;
      const q = Math.floor(j / k) * lookW + Math.floor(i / k);
      if (inside[o] > width[q]) width[q] = inside[o];
      if (area[comp[o]] > area[big[q]]) big[q] = comp[o];
    }
  }
  const around = (i: number, j: number, each: (q: number) => void) => {
    for (let b = Math.max(0, j - 1); b <= Math.min(lookH - 1, j + 1); b++) for (let a = Math.max(0, i - 1); a <= Math.min(lookW - 1, i + 1); a++) each(b * lookW + a);
  };
  for (let j = 0; j < lookH; j++) {
    for (let i = 0; i < lookW; i++) {
      const q = j * lookW + i, c = big[q];
      if (!c) continue;
      const field = fieldLook(bounds[0] + (i + 0.5) * lookCell, bounds[3] - (j + 0.5) * lookCell);
      own[q] = field || named[c] || shapeLook(c);
      if (field === 3) continue;
      // a narrow arm of something wider (the river that feeds a lagoon or a reservoir) is a river
      let wd = 0;
      around(i, j, (p) => { wd = Math.max(wd, width[p]); });
      if (own[q] !== 2 && area[c] * res * res >= 1e4 && wd * res < 45) own[q] = 2;
    }
  }
  // a body the editor gave a look of its own wears it: each look cell takes the slot of the body that has most of its
  // water (and the bodies' looks are kept apart by the camera's view, as the three are: the instance wears one)
  if (m.custom?.length) {
    const most = new Uint16Array(lookW * lookH), n = new Uint16Array(lookW * lookH), seen: number[] = [];
    for (const c of m.custom) {
      // (its pieces: its outline or its line, and the city's rows of several, Streams and the like: more of either)
      const lines = [...(c.river ? [{ pts: c.pts, width: c.width }] : []), ...(c.lines ?? [])];
      const rings = [...(c.river || c.pts.length < 3 ? [] : [c.pts]), ...(c.more ?? [])];
      const piece = (q: Pt[], half: number, inIt: (x: number, y: number) => boolean) => {
        const b = bboxOf(q, half + res);
        const i0 = Math.max(0, Math.floor((b[0] - bounds[0]) / res)), i1 = Math.min(w - 1, Math.ceil((b[2] - bounds[0]) / res));
        const j0 = Math.max(0, Math.floor((bounds[3] - b[3]) / res)), j1 = Math.min(h - 1, Math.ceil((bounds[3] - b[1]) / res));
        for (let j = j0; j <= j1; j++) {
          const y = bounds[3] - (j + 0.5) * res;
          for (let i = i0; i <= i1; i++) {
            if (!water[j * w + i]) continue;
            if (!inIt(bounds[0] + (i + 0.5) * res, y)) continue;
            const g = Math.floor(j / k) * lookW + Math.floor(i / k);
            if (!n[g]) seen.push(g);
            n[g]++;
          }
        }
      };
      for (const l of lines) { const half = l.width / 2 + 3; piece(l.pts, half, (x, y) => lineDist(x, y, l.pts).d < half); }
      for (const q of rings) piece(q, 0, (x, y) => inRing(x, y, q));
      for (const g of seen) { if (n[g] > most[g]) { most[g] = n[g]; own[g] = c.slot; } n[g] = 0; }
      seen.length = 0;
    }
  }
  // (and the cells next to water count as having it: the renderer culls by this grid)
  for (let j = 0; j < lookH; j++) {
    for (let i = 0; i < lookW; i++) {
      const q = j * lookW + i;
      look[q] = own[q];
      if (!look[q]) around(i, j, (p) => { if (!look[q]) look[q] = own[p]; });
    }
  }
  // (the coarse levels: the half-resolution level grid's texel at the middle of each block)
  const lcW = Math.ceil(w / LEVEL_COARSE), lcH = Math.ceil(h / LEVEL_COARSE), levelCoarse = new Uint16Array(lcW * lcH), half = LEVEL_COARSE >> 1;
  for (let j = 0; j < lcH; j++) {
    for (let i = 0; i < lcW; i++) {
      const a = Math.min(wetW - 1, (i * LEVEL_COARSE + half) >> 1), b = Math.min(wetH - 1, (j * LEVEL_COARSE + half) >> 1);
      levelCoarse[j * lcW + i] = level[b * wetW + a];
    }
  }
  return { shore, wet, wetW, wetH, level, levelRange, levelCoarse, levelCoarseW: lcW, levelCoarseH: lcH, look, lookW, lookH, lookCell, cells, ms: performance.now() - t0 };
}

/** the sea's kernel, in this worker only for what the surf needs of it */
async function seaKernel() {
  const k = await import('../../wasm/sea/accra_sea.js');
  await k.default();
  return k;
}

const onRequest = async (e: MessageEvent<WaterRequest | InlandRequest | SeaRequest | SeaBedRequest>) => {
  const t0 = performance.now();
  if ('seabed' in e.data) {
    const out = await seaBed(e.data);
    (self as unknown as { postMessage(m: unknown, t: Transferable[]): void }).postMessage(out, [out.detail.buffer, out.ring.buffer, out.nodes.buffer, out.bedDetail.buffer,
      out.bedRing.buffer, ...out.slopeDetail.map((l) => l.data.buffer), ...out.slopeRing.map((l) => l.data.buffer), ...(out.near ? [out.near.buffer] : [])]);
    return;
  }
  if ('sea' in e.data) {
    const out = seaExtent(e.data);
    (self as unknown as { postMessage(m: unknown, t: Transferable[]): void }).postMessage(out, [out.mask.buffer, out.nodes.buffer, out.bedDetail.buffer, out.bedRing.buffer]);
    return;
  }
  if ('inland' in e.data) {
    const out = inland(e.data);
    (self as unknown as { postMessage(m: unknown, t: Transferable[]): void }).postMessage(out, [out.shore.buffer, out.level.buffer, out.levelCoarse.buffer, out.look.buffer, ...out.wet.map((l) => l.buffer)]);
    return;
  }
  const m = e.data;
  const platesP = m.plateUrls ? loadPlates(m.plateUrls) : null;
  const gravity = m.plateUrls ? gravityNoiseSet() : null;
  const capillary = m.plateUrls ? capillaryNoise() : null;
  const { bedDetail, bedRing, ring: seaRing, mask, nodes } = seaExtent(m), sea = { ring: seaRing, mask, nodes };
  let coastDw: Uint16Array | null = null;
  // (gpuocean's request is the one without plates)
  const calm = m.plateUrls ? null : sheltered(m.detail.data, m.detail.w, m.detail.h, m.detail.res, m.hOffset, m.hStep);
  if (m.coast && m.surf) {
    coastDw = (await seaKernel()).shore_field(m.coast.rows, m.coast.data, m.coast.w, m.coast.h, m.coast.res) as Uint16Array<ArrayBuffer>;
  } else if (m.coast) {
    const rgba = coastTexels(m.coast);
    coastDw = new Uint16Array(m.coast.w * m.coast.h);
    for (let i = 0; i < coastDw.length; i++) coastDw[i] = rgba[i * 4];
  }
  const plates = await platesP;
  const out: WaterAssets = {
    gravity, capillary, plates: plates?.data ?? null, plateSize: plates?.size ?? 1, plateCount: m.plateUrls?.length ?? 0,
    bedDetail, bedRing, sea, coastDw, calm, ms: performance.now() - t0,
  };
  const transfer: Transferable[] = [bedDetail.buffer, bedRing.buffer, sea.mask.buffer, sea.nodes.buffer];
  if (gravity && capillary) transfer.push(...gravity.variants.map((v) => v.buffer), capillary.texels.buffer);
  if (coastDw) transfer.push(coastDw.buffer);
  if (calm) transfer.push(calm.buffer);
  if (plates) transfer.push(plates.data.buffer);
  (self as unknown as { postMessage(m: unknown, t: Transferable[]): void }).postMessage(out, transfer);
};
// (in a worker only: the page imports this module's numbers too (src/render/gpuocean/scenes.ts), and there `self` is the
// window, whose messages (an extension's, a frame's) would come here as a request without its heightmaps)
if (typeof document === 'undefined') self.onmessage = onRequest;
