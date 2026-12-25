// Water worker: what the sea needs that takes CPU time, off the main thread. For both oceans the sea bed as half floats the
// GPU can filter (the terrain's own height textures are integers); for the GLSL ocean (ocean.ts) the wave noise textures
// (noise.ts) and the photographic foam plates decoded to single-channel density; for gpuocean (../gpuocean) the coast field's
// distance channel, and for its inland water (a second request, once the ground classes are in) where that water is, how far
// from its banks, the height of its surface, and which of gpuocean's looks each stretch of it gets. For all of them the sea's
// extent (src/gen/seaOutline.ts): outside it the bed is land, whatever the ground's height. The sums are Rust
// (wasm/accra-ground waters.rs; the surf's shelf and the pictures wasm/accra-sea): this file hands them over and back.
import type { SlopeLevel } from '../../gen/terrainMaps';
import type { Pt } from '../../gen/place/geom';
import type { CoastGrid, WaterBody } from '../../gen/terrainSampler';
import { makePictures, picturesBuffers, type PicturesRequest } from '../gpuocean/pictures';
import { capillaryNoise, gravityNoiseSet, type CapillaryNoise, type GravityNoise } from './noise';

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
  /** where the bodies' outlines are (water.json): each cell of water gets the level of the body it is in */
  waters?: string;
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
  /** at half the class grid's resolution and then halved again and again down to 1 x 1, R16F: -1000 where a texel holds
   *  any of that water (far below any bed, so that a bilinear lookup with the slightest share of one reads as water), 0.5
   *  where it holds none (the renderer's test for "only land around here") */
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
/** class cells a texel of InlandAssets.levelCoarse (80 m), and a cell of its grid of looks, m (waters.rs COARSE, LOOK_CELL) */
export const LEVEL_COARSE = 8;
const LOOK_CELL = 160;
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
 *  is on the ring heightmap's grid (1 = inside), the terrain's quadtree nodes wholly inside it (waters.rs node_flags), and the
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
  /** gpuocean: where the sea is sheltered water (0 to 1) as R16F on the detail heightmap's grid: see waters.rs sea_sheltered */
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

/** the ground's kernel, and the sea's, each only where something of it is asked for */
async function groundKernel() { const k = await import('../../wasm/ground/accra_ground.js'); await k.default(); return k; }
async function seaKernel() { const k = await import('../../wasm/sea/accra_sea.js'); await k.default(); return k; }
type Ground = Awaited<ReturnType<typeof groundKernel>>;

/** a grid as the kernel takes it: cells a row, rows, its north-west corner, a cell's size */
const gridOf = (g: { w: number; h: number; bounds: readonly number[]; res: number }): Float64Array => Float64Array.of(g.w, g.h, g.bounds[0], g.bounds[3], g.res);
const ringOf = (q: Pt[] | null | undefined): Float64Array => (q && q.length >= 3 ? Float64Array.from(q.flat()) : new Float64Array(0));

/** the sea's extent (SeaAssets) for these heightmaps and this ring, or the default one */
function seaExtent(k: Ground, m: { detail: GridIn; ring: GridIn; hOffset: number; hStep: number; seaRing?: Pt[] | null; beds?: boolean }): SeaAssets {
  const t0 = performance.now();
  // (the detail heightmap is only for the beds: it is not handed over where they are not asked for)
  const x = new k.SeaExtent(m.beds === false ? new Uint16Array(0) : m.detail.data, gridOf(m.detail), m.ring.data, gridOf(m.ring), m.hOffset, m.hStep, ringOf(m.seaRing));
  const q = x.ring(), ring: Pt[] = Array.from({ length: q.length >> 1 }, (_, i) => [q[2 * i], q[2 * i + 1]]);
  return { ring, mask: x.mask(), nodes: x.nodes(), bedDetail: x.bed_detail(), bedRing: x.bed_ring(), ms: performance.now() - t0 };
}

/** levels laid one after another, each half the size of the last down to 1 x 1, as views of the one buffer; `per` numbers a texel */
function levelsOf(all: Uint16Array, w: number, h: number, per: number): SlopeLevel[] {
  const out: SlopeLevel[] = [];
  for (let at = 0; ; w = Math.max(1, w >> 1), h = Math.max(1, h >> 1)) {
    out.push({ data: all.subarray(at, (at += w * h * per)), w, h });
    if (w === 1 && h === 1) return out;
  }
}

/** the sea bed shaped (BedShape) in both heightmaps, and what the renderers make of them */
async function seaBed(m: SeaBedRequest): Promise<SeaBedAssets> {
  const t0 = performance.now(), { hOffset: off, hStep: step, shape, detail: D, ring: R } = m, g = await groundKernel();
  let d = D.data, r = R.data, near: Uint8Array<ArrayBuffer> | undefined;
  if (m.surf) {
    const { coast: c, beach } = m.surf, k = await seaKernel(), at = (q: GridIn) => Float64Array.of(q.bounds[0], q.bounds[3], q.res, off, step);
    const field = k.shore_field(c.rows, c.data, c.w, c.h, c.res), fat = Float64Array.of(c.w, c.bounds[0], c.bounds[3], c.res);
    const calm = g.sea_sheltered(d, D.w, D.h, D.res, off, step), cat = Float64Array.of(D.w, D.bounds[0], D.bounds[3], D.res);
    d = k.shore_shelf(d, D.w, at(D), field, fat, calm, cat, beach);
    r = k.shore_shelf(r, R.w, at(R), field, fat, calm, cat, beach);
    if (m.surf.near) near = k.shore_near(d, D.w, at(D), field, fat) as Uint8Array<ArrayBuffer>;
  }
  const b = new g.SeaBedMaps(d, gridOf(D), r, gridOf(R), off, step, ringOf(m.seaRing), shape ? Float64Array.of(shape.depth, shape.edge, shape.falloff, shape.taper) : new Float64Array(0));
  const [d0, d1, r0, r1] = b.rows();
  return {
    detail: b.detail(), ring: b.ring(), rowsD: [d0, d1], rowsR: [r0, r1], slopeDetail: levelsOf(b.slopes(0), D.w, D.h, 2), slopeRing: levelsOf(b.slopes(1), R.w, R.h, 2),
    nodes: b.nodes(), bedDetail: b.beds(0), bedRing: b.beds(1), near, ms: performance.now() - t0,
  };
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

/** bodies with a look of their own as the kernel reads them (waters.rs own_looks): each its slot, its lines (width, points, x
 *  and y each), its rings (points, x and y each): its outline or its line, and the city's rows of several, Streams and the like */
function ownLooks(custom: InlandRequest['custom']): Float64Array {
  return Float64Array.from((custom ?? []).flatMap((c) => {
    const lines = [...(c.river ? [{ pts: c.pts, width: c.width }] : []), ...(c.lines ?? [])], rings = [...(c.river || c.pts.length < 3 ? [] : [c.pts]), ...(c.more ?? [])];
    return [c.slot, lines.length, ...lines.flatMap((l) => [l.width, l.pts.length, ...l.pts.flat()]), rings.length, ...rings.flatMap((q) => [q.length, ...q.flat()])];
  }));
}

/** the city's waters' outlines (water.json) as the kernel reads them (waters.rs within): level, how many points, x and y each */
async function outlines(url: string): Promise<Float64Array> {
  const r = await fetch(url).catch(() => null), bodies = r?.ok ? ((await r.json()) as { bodies: { level: number; ring: Pt[] }[] }).bodies : [];
  return Float64Array.from(bodies.flatMap((b) => [b.level, b.ring.length, ...b.ring.flat()]));
}

/** inland water (waters.rs InlandMaps) */
async function inland(m: InlandRequest): Promise<InlandAssets> {
  const [k, rings] = await Promise.all([groundKernel(), m.waters ? outlines(m.waters) : new Float64Array(0)]), t0 = performance.now(), { w, h, coast: c, bounds: B } = m, wetW = w >> 1, wetH = h >> 1;
  const x = new k.InlandMaps(m.classes, Float64Array.of(...gridOf(m), B[2], B[1]), m.detail.data, gridOf(m.detail), m.hOffset, m.hStep, c?.rows ?? new Int32Array(0), c?.data ?? new Float32Array(0),
    c ? gridOf(c) : new Float64Array(0), Float64Array.from(m.bodies.flatMap((b) => [b.x, b.y, b.level ?? NaN, b.area_m2, lookOf(b)])), rings,
    Float64Array.from((m.levels ?? []).flatMap((l) => [l.x, l.y, l.level])), ownLooks(m.custom));
  const [low, high] = x.range();
  return { shore: x.shore(), wet: levelsOf(x.wet(), wetW, wetH, 1).map((l) => l.data), wetW, wetH, level: x.level(), levelRange: [low, high],
    levelCoarse: x.level_coarse(), levelCoarseW: Math.ceil(w / LEVEL_COARSE), levelCoarseH: Math.ceil(h / LEVEL_COARSE),
    look: x.look(), lookW: Math.ceil((B[2] - B[0]) / LOOK_CELL), lookH: Math.ceil((B[3] - B[1]) / LOOK_CELL), lookCell: LOOK_CELL, cells: x.cells(), ms: performance.now() - t0 };
}

const onRequest = async (e: MessageEvent<WaterRequest | InlandRequest | SeaRequest | SeaBedRequest | PicturesRequest>) => {
  const t0 = performance.now();
  // (the sea's pictures, nothing of the ground's)
  if ('pictures' in e.data) {
    try {
      const out = makePictures(await seaKernel(), e.data);
      (self as unknown as { postMessage(m: unknown, t: Transferable[]): void }).postMessage(out, picturesBuffers(out));
      // (told to the page, which then makes them itself: what goes wrong after an await is not, by itself)
    } catch (x) { setTimeout(() => { throw x; }); }
    return;
  }
  if ('seabed' in e.data) {
    const out = await seaBed(e.data);
    (self as unknown as { postMessage(m: unknown, t: Transferable[]): void }).postMessage(out, [out.detail.buffer, out.ring.buffer, out.nodes.buffer, out.bedDetail.buffer,
      out.bedRing.buffer, out.slopeDetail[0].data.buffer, out.slopeRing[0].data.buffer, ...(out.near ? [out.near.buffer] : [])] as Transferable[]);
    return;
  }
  if ('sea' in e.data) {
    const out = seaExtent(await groundKernel(), e.data);
    (self as unknown as { postMessage(m: unknown, t: Transferable[]): void }).postMessage(out, [out.mask.buffer, out.nodes.buffer, out.bedDetail.buffer, out.bedRing.buffer] as Transferable[]);
    return;
  }
  if ('inland' in e.data) {
    const out = await inland(e.data);
    (self as unknown as { postMessage(m: unknown, t: Transferable[]): void }).postMessage(out, [out.shore.buffer, out.level.buffer, out.levelCoarse.buffer, out.look.buffer, out.wet[0].buffer] as Transferable[]);
    return;
  }
  const m = e.data;
  const platesP = m.plateUrls ? loadPlates(m.plateUrls) : null;
  const gravity = m.plateUrls ? gravityNoiseSet() : null;
  const capillary = m.plateUrls ? capillaryNoise() : null;
  const k = await groundKernel(), { bedDetail, bedRing, ring: seaRing, mask, nodes } = seaExtent(k, m), sea = { ring: seaRing, mask, nodes };
  let coastDw: Uint16Array | null = null;
  // (gpuocean's request is the one without plates)
  const calm = m.plateUrls ? null : (k.sea_sheltered(m.detail.data, m.detail.w, m.detail.h, m.detail.res, m.hOffset, m.hStep) as Uint16Array<ArrayBuffer>);
  if (m.coast && m.surf) {
    coastDw = (await seaKernel()).shore_field(m.coast.rows, m.coast.data, m.coast.w, m.coast.h, m.coast.res) as Uint16Array<ArrayBuffer>;
  } else if (m.coast) coastDw = k.coast_distance(m.coast.rows, m.coast.data, m.coast.w, m.coast.h) as Uint16Array<ArrayBuffer>;
  const plates = await platesP;
  const out: WaterAssets = {
    gravity, capillary, plates: plates?.data ?? null, plateSize: plates?.size ?? 1, plateCount: m.plateUrls?.length ?? 0,
    bedDetail, bedRing, sea, coastDw, calm, ms: performance.now() - t0,
  };
  const transfer = [bedDetail.buffer, bedRing.buffer, sea.mask.buffer, sea.nodes.buffer] as Transferable[];
  if (gravity && capillary) transfer.push(...gravity.variants.map((v) => v.buffer), capillary.texels.buffer);
  if (coastDw) transfer.push(coastDw.buffer as ArrayBuffer);
  if (calm) transfer.push(calm.buffer as ArrayBuffer);
  if (plates) transfer.push(plates.data.buffer);
  (self as unknown as { postMessage(m: unknown, t: Transferable[]): void }).postMessage(out, transfer);
};
// (in a worker only: the page imports this module's numbers too (src/render/gpuocean/scenes.ts), and there `self` is the
// window, whose messages (an extension's, a frame's) would come here as a request without its heightmaps)
if (typeof document === 'undefined') self.onmessage = onRequest;
