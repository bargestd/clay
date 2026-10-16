// Water worker (High and Ultra): what the sea needs that takes CPU time, off the main thread. For both oceans the sea
// bed as half floats the GPU can filter (the terrain's own height textures are integers); for the GLSL ocean
// (ocean.ts) the wave noise textures (noise.ts) and the photographic foam plates decoded to single-channel density;
// for gpuocean (../gpuocean, which makes its own noise on its device) the coast field's distance channel, and for its
// inland water (a second request, once the ground classes are in) where that water is, how far from its banks, the
// height of its surface, and which of gpuocean's looks each stretch of it gets. For all of them the sea's extent
// (src/gen/seaOutline.ts): outside it the bed is land, whatever the ground's height.
import { coastTexels, toHalf } from '../../gen/terrainMaps';
import { defaultSeaRing, rasterRing, seaNodeFlags } from '../../gen/seaOutline';
import type { Pt } from '../../gen/place/geom';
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
}

/** the looks gpuocean has for inland water (its presets), as the look grid numbers them; 0 = no water */
export const INLAND_LOOKS = ['lake', 'river', 'lagoon'] as const;
export type InlandLook = (typeof INLAND_LOOKS)[number];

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
}

/** The sea's extent made into what each part of the game reads: its ring (the default when none was given), where it
 *  is on the ring heightmap's grid (1 = inside), the terrain's quadtree nodes wholly inside it (seaNodeFlags), and the
 *  sea bed textures with the land outside it capped. Asked again when the editor reshapes it (seaExtent.ts). */
export interface SeaRequest { sea: true; detail: GridIn; ring: GridIn; hOffset: number; hStep: number; seaRing: Pt[] | null; beds: boolean }
export interface SeaAssets { ring: Pt[]; mask: Uint8Array; nodes: Uint8Array; bedDetail: Uint16Array; bedRing: Uint16Array; ms: number }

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

/** Euclidean distance (in cells) from every cell to the nearest cell where `feature` is set (Felzenszwalb and
 *  Huttenlocher's two-pass transform of the squared distance); `nearest`, if given, takes that cell's index */
function distanceTo(feature: Uint8Array, w: number, h: number, nearest?: Int32Array): Float32Array {
  const INF = 1e12, d = new Float32Array(w * h), col = nearest ? new Int32Array(w * h) : null;
  for (let i = 0; i < d.length; i++) d[i] = feature[i] ? 0 : INF;
  const n = Math.max(w, h), f = new Float64Array(n), v = new Int32Array(n), z = new Float64Array(n + 1);
  const line = (len: number, at: (q: number) => number, rows: boolean) => {
    for (let q = 0; q < len; q++) f[q] = d[at(q)];
    let k = 0;
    v[0] = 0; z[0] = -INF; z[1] = INF;
    for (let q = 1; q < len; q++) {
      let s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
      while (s <= z[k]) { k--; s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]); }
      k++;
      v[k] = q; z[k] = s; z[k + 1] = INF;
    }
    k = 0;
    for (let q = 0; q < len; q++) {
      while (z[k + 1] < q) k++;
      d[at(q)] = (q - v[k]) * (q - v[k]) + f[v[k]];
      // along a row the nearest feature's column; then, down a column, the row whose nearest that is
      if (col) { if (rows) col[at(q)] = v[k]; else nearest![at(q)] = at(v[k]) - (at(0) % w) + col[at(v[k])]; }
    }
  };
  for (let j = 0; j < h; j++) { const r = j * w; line(w, (q) => r + q, true); }
  for (let i = 0; i < w; i++) line(h, (q) => q * w + i, false);
  for (let i = 0; i < d.length; i++) d[i] = Math.sqrt(d[i]);
  return d;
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
  const settle = (x: number, y: number, lv: number, over: boolean) => {
    const ci = Math.floor((x - bounds[0]) / res), cj = Math.floor((bounds[3] - y) / res);
    for (let r = 0; r <= 4; r++) for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) {
      const i = ci + di, j = cj + dj;
      if (i < 0 || j < 0 || i >= w || j >= h) continue;
      const c = stretch[j * w + i];
      if (c >= 0) { if (over || Number.isNaN(stretchLevel[c])) stretchLevel[c] = lv; return; }
    }
  };
  for (const b of m.bodies) if (b.level !== undefined) settle(b.x, b.y, b.level - 0.3, false);
  for (const l of m.levels ?? []) settle(l.x, l.y, l.level, true);
  const surfaceAt = (o: number): number => { const c = stretch[o]; return c >= 0 && !Number.isNaN(stretchLevel[c]) ? stretchLevel[c] : heightAt(o % w, Math.floor(o / w)); };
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
  // (and the cells next to water count as having it: the renderer culls by this grid)
  for (let j = 0; j < lookH; j++) {
    for (let i = 0; i < lookW; i++) {
      const q = j * lookW + i;
      look[q] = own[q];
      if (!look[q]) around(i, j, (p) => { if (!look[q]) look[q] = own[p]; });
    }
  }
  return { shore, wet, wetW, wetH, level, levelRange, look, lookW, lookH, lookCell, cells, ms: performance.now() - t0 };
}

self.onmessage = async (e: MessageEvent<WaterRequest | InlandRequest | SeaRequest>) => {
  const t0 = performance.now();
  if ('sea' in e.data) {
    const out = seaExtent(e.data);
    (self as unknown as { postMessage(m: unknown, t: Transferable[]): void }).postMessage(out, [out.mask.buffer, out.nodes.buffer, out.bedDetail.buffer, out.bedRing.buffer]);
    return;
  }
  if ('inland' in e.data) {
    const out = inland(e.data);
    (self as unknown as { postMessage(m: unknown, t: Transferable[]): void }).postMessage(out, [out.shore.buffer, out.level.buffer, out.look.buffer, ...out.wet.map((l) => l.buffer)]);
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
  if (m.coast) {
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
