// The sea's CPU side, in Rust (wasm/accra-sea): the waterline near the camera as a table (accraCoast.ts until 23 Dec 2026),
// the wash on the beach and the waves' height (vendor/chain.js, whose maths it is to the bit: tools/sea/washcheck.mjs), and
// which blocks of the surface's grid are in view. One call a frame and water; this file is the hand-over: the frame's
// numbers in, the answers out, and what the shaders read sent from wasm memory to the GPU as it lies.
// (as one name: a page opened before the module is built again must still start, and only the surf needs what is new in it)
import init, * as built from '../../wasm/sea/accra_sea.js';
import { Sea as Kernel, SeaNoise } from '../../wasm/sea/accra_sea.js';
import type { CoastGrid } from '../../gen/terrainSampler';
import type { LayerCache, NoiseSet, OceanParams } from './vendor/types';
import { makePictures, type FrothMade, type NoiseMade, type Pictures, type PicturesRequest } from './pictures';
import { SWELL } from '../water/swell';
import { WashLink, washSizes } from './washLink';

/** the table's entries and the wash's nodes and columns: MAIN_TABLE_N, SIM_NODES, SIM_COLS and MAIN_COLS in vendor/shaders */
const TABLE_N = 2048, NODES = 64, COLS = 256, MAIN_COLS = 160;
/** the frame's numbers and the answers (wasm/accra-sea/src/lib.rs frame) */
const IN = 209, MATRIX = 16, COPIES = 32, LAYERS = 52, SURF = 100, WIND = 104, SEEN = 110, BOATS = 112, WAKES = 144, PLAIN = 208;
/** the waves handed to the shaders (WAVES in wasm/accra-sea swell.rs, N_WAVES in surf.wgsl), and the map of places' cells, m */
export const WAVES = 20;
const PLACE_CELL = 8;
/** fields of the waves' noise (COPIES in wasm/accra-sea waves.rs) */
const NOISES = 5;

let memory: WebAssembly.Memory | null = null;
/** loads the module once; `wasm` is for tools that run outside a page */
export async function initSea(wasm?: BufferSource): Promise<void> {
  memory ??= (await init(wasm ? { module_or_path: wasm } : undefined)).memory;
}

/** the module's memory, for what reads it by itself (../water/plainSurf.ts) */
export const seaMemory = (): WebAssembly.Memory => memory!;
export const PlainSurfKernel = built.PlainSurf;
export type PlainSurfKernel = InstanceType<typeof built.PlainSurf>;

/** the sea's pictures (pictures.ts), from a worker that is ended after its answer; where there is none to be had, from the page */
export function seaPictures(m: Omit<PicturesRequest, 'pictures'>): Promise<Pictures> {
  const want: PicturesRequest = { pictures: true, ...m };
  return new Promise<Pictures>((resolve, reject) => {
    const w = new Worker(new URL('../water/water.worker.ts', import.meta.url), { type: 'module', name: 'water' });
    w.onmessage = (e: MessageEvent<Pictures>) => { w.terminate(); resolve(e.data); };
    w.onerror = (e) => { w.terminate(); reject(new Error(e.message)); };
    w.postMessage(want);
  }).catch(async (e: unknown) => { console.warn('the sea\'s pictures, on the page', e); await initSea(); return makePictures(built, want); });
}

/** the noise on the device, as vendor/noise.js leaves it: the waves' five pictures, the ripples' one, the foam's pattern */
export function noiseTextures(device: GPUDevice, m: NoiseMade): { noise: NoiseSet; capNoise: NoiseSet; foamPattern: { texture: GPUTexture } } {
  const [size, waves, shift, ripples] = m.numbers;
  const make = (data: Uint16Array<ArrayBuffer>, levels = 1): GPUTexture => {
    const texture = device.createTexture({ size: [size, size], format: 'rgba16float', mipLevelCount: levels, usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST });
    for (let k = 0, s = size, at = data.byteOffset; k < levels; at += s * s * 8, k++, s >>= 1) device.queue.writeTexture({ texture, mipLevel: k }, data.buffer, { offset: at, bytesPerRow: s * 8 }, [s, s]);
    return texture;
  };
  const one = size * size * 4;
  return {
    noise: { size, wavesPerTile: waves, dispGradPerTexel: shift, textures: Array.from({ length: m.gravity.length / one }, (_, k) => make(m.gravity.subarray(k * one, (k + 1) * one))) },
    capNoise: { size, wavesPerTile: ripples, dispGradPerTexel: 0, texture: make(m.ripples) },
    foamPattern: { texture: make(m.pattern, Math.log2(size) + 1) },
  };
}
/** the waves' heights alone, field by field: `all` of them as they were made, or made again */
export function noiseHeights(size: number, all: Float32Array | null): Float32Array[] {
  if (!all) { const n = new built.SeaNoiseMade(); all = n.heights(); n.free(); }
  const n = size * size, from = all;
  return Array.from({ length: from.length / n }, (_, k) => from.subarray(k * n, (k + 1) * n));
}

/** the wave noise in the module, the same for every water */
export function seaNoise(n: { size: number; heights?: Float32Array[] }): SeaNoise {
  const out = new SeaNoise(n.size);
  n.heights!.forEach((h, k) => out.field(k, h));
  return out;
}

/** The frame's sums of a water's waves (wasm/accra-sea frame.rs), in place of vendor/waveField.js's and vendor/ocean.js's own loops, one
 *  call: how far the copies of the noises have gone, and the layers. The three are views of the module's memory */
export class FrameSums {
  private readonly k = new built.WaveSums();
  private readonly n = built.WaveSums.len();
  private of: ArrayBufferLike | null = null;
  private a = new Float32Array(0); private b = this.a; private c = this.a;
  frame(dt: number, p: OceanParams, layers: number, tile: number, capTile: number, capDispersion: number, ox: number, oz: number): void {
    const n = Number;
    this.k.frame(dt, n(p.windSpeed ?? 1), n(p.wavelength), n(p.amplitude), n(p.spread), n(p.waveDir), n(p.dispersion), n(p.lean), n(p.ripple), n(p.rippleScale), n(p.rippleAniso), layers, tile, capTile, capDispersion, ox, oz);
  }
  private views(): void {
    if (this.of === memory!.buffer) return;
    const m = (this.of = memory!.buffer), at = this.k.ptr();
    this.a = new Float32Array(m, at, 20); this.b = new Float32Array(m, at + 80, 20); this.c = new Float32Array(m, at + 160, this.n - 40);
  }
  /** the waves' copies and the ripples' (WaveField.take), and what Ocean.update reads */
  get waves(): Float32Array { this.views(); return this.a; }
  get ripples(): Float32Array { this.views(); return this.b; }
  get layers(): Float32Array { this.views(); return this.c; }
  dispose(): void { this.k.free(); }
}

/** the surface's grid on the device, for the waters that are not drawn in pieces (the sea without the surf, the inland water), the same for all of
 *  them (wasm/accra-sea grid.rs): its corners, and the triangles of one row of blocks in 16 bits, `row` indices; each row of blocks is that list
 *  `corners` further on. The row `last`, if there is one, has fewer cells and a list of its own after it */
export interface GridMesh { n: number; cell: number; vertices: GPUBuffer; index: GPUBuffer; row: number; corners: number; last: number }
/** `n` bytes of the device's own memory, filled a piece at a time and closed */
function filled(device: GPUDevice, usage: number, bytes: number, pieces: (to: ArrayBuffer) => void): GPUBuffer {
  const b = device.createBuffer({ size: Math.ceil(bytes / 4) * 4, usage, mappedAtCreation: true });
  pieces(b.getMappedRange());
  b.unmap();
  return b;
}
const triangles = (device: GPUDevice, d: Uint16Array): GPUBuffer => filled(device, GPUBufferUsage.INDEX, d.byteLength, (to) => new Uint16Array(to).set(d));
export function gridMesh(device: GPUDevice, n: number, cell: number): GridMesh {
  const size = Math.ceil(n / Kernel.blocks_a_side()), line = (n + 1) * 3, some = 32;
  const vertices = filled(device, GPUBufferUsage.VERTEX, line * (n + 1) * 4, (to) => {
    const all = new Float32Array(to);
    for (let z = 0; z <= n; z += some) all.set(built.grid_vertices(n, cell, z, Math.min(z + some, n + 1)), z * line);
  });
  return { n, cell, vertices, index: triangles(device, built.grid_indices(n)), row: size * n * 6, corners: size * (n + 1), last: Math.floor(n / size) };
}
/** the shore's ribbon, `along` cells long: its corners, and the triangles of half of it, `count` indices; the other half is that list `half` corners on */
export interface RibbonMesh { vertices: GPUBuffer; index: GPUBuffer; count: number; half: number }
export function ribbonMesh(device: GPUDevice, across: number, along: number, cell: number, linear: number): RibbonMesh {
  const v = built.ribbon_vertices(across, along, cell, linear), i = built.ribbon_indices(across, along);
  return { vertices: filled(device, GPUBufferUsage.VERTEX, v.byteLength, (to) => new Float32Array(to).set(v)), index: triangles(device, i), count: i.length, half: (along / 2) * (across + 1) };
}

/** where the inland water has any (scenes.ts): a coarse grid, 0 for none, rows from the north */
export interface WaterCells { look: Uint8Array; w: number; h: number; cell: number; x0: number; y1: number }

export interface SeaFrame {
  dt: number; waveDt: number; depth: number;
  camera: { x: number; y: number; z: number };
  /** how near the film's shore the camera has to be for it, and how far along the shore it is drawn */
  filmRange: number; filmRadius: number;
  /** the water's level at the camera (NaN: none there) and the least and most height of what is drawn */
  level: number; yMin: number; yMax: number;
  /** world to clip, the game's */
  viewProj: ArrayLike<number>;
  copies: Float32Array; layers: readonly LayerCache[];
  /** the surf: the tide (m over the mean sea), how far off the shore the camera is (m; NaN: not known) and how sheltered */
  tide: number; off: number; calm: number;
  /** the surf's own mesh is drawn where there is any (the grid under it is not, then) */
  sheet: boolean;
  /** the boats the water is kept out of: a middle and a reach each, 32 numbers (hull.rs seen) */
  boats: Float64Array;
  /** what their wakes lie on: boxes in the world, least x and z and most, 64 numbers (0: none; lod.rs Boats) */
  wakes: Float64Array;
  /** the wind's waves as they are drawn this frame (windsea.ts now; null: none), for the level at the camera */
  wind: ArrayLike<number> | null;
  /** pixels a metre takes a metre off, and how many a cell of the surface's meshes is to be (Quality.seaLod; 0: every cell is drawn) */
  px: number; lod: number;
  /** how plainly what is far off is drawn (Quality.seaPlain) */
  plain: number;
}

/** the plates of the foam (froth.wgsl; made in froth.rs), on the device with their smaller copies */
export interface FrothPlates { bubbles: GPUTextureView; mats: GPUTextureView }
export function frothPlates(device: GPUDevice, made: FrothMade): FrothPlates {
  const make = (size: number, data: Uint8Array, layers = 0): GPUTextureView => {
    const bytes = 4, mipLevelCount = Math.log2(size) + 1, t = device.createTexture({ size: [size, size, Math.max(1, layers)], format: 'rgba8unorm', mipLevelCount, usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST });
    let at = data.byteOffset;
    for (let z = 0; z < Math.max(1, layers); z++) for (let k = 0, s = size; k < mipLevelCount; k++, s >>= 1) {
      device.queue.writeTexture({ texture: t, mipLevel: k, origin: [0, 0, z] }, data.buffer as ArrayBuffer, { offset: at, bytesPerRow: s * bytes }, [s, s]);
      at += s * s * bytes;
    }
    return t.createView({ dimension: layers ? '2d-array' : '2d' });
  };
  const [b, m, layers] = made.sizes;
  return { bubbles: make(b, made.bubbles), mats: make(m, made.mats, layers) };
}
/** (without the surf nothing reads them: a texel each) */
export function noFroth(device: GPUDevice): FrothPlates {
  const t = device.createTexture({ size: [1, 1], format: 'rgba8unorm', usage: GPUTextureUsage.TEXTURE_BINDING });
  return { bubbles: t.createView(), mats: t.createView({ dimension: '2d-array' }) };
}

export class SeaKernel {
  private readonly k: Kernel;
  readonly texture: GPUTexture;
  readonly tableTexture: GPUTexture;
  readonly view: GPUTextureView;
  /** gpuocean's island's coast: none here, its columns are not drawn */
  readonly coastView: GPUTextureView;
  readonly tableView: GPUTextureView;
  private origin: readonly [number, number] = [0, 0];
  // ---- what the frame found
  /** how far along the shore the film is drawn (0: not), its middle in the local frame, and the stretch of the table */
  film = 0; filmX = 0; filmZ = 0;
  /** how far round that middle the surf's own mesh goes (0: there is none; wasm/accra-sea coast.rs clear) */
  sheet = 0;
  readonly tableRange: [number, number] = [-1e9, 1e9];
  /** m the camera is under the surface */
  camDepth = -1e9;
  /** the grid's blocks in view, and their runs in the index buffer (first index, index count) */
  blocks = 0;
  runs = new Uint32Array(0);
  /** what vendor/ocean.js reads of the wash */
  readonly wash = { islandArcStep: 1, tCamSnap: 0, zBase: 0, lastShift: 0 };
  /** how many times the wash's two sheets of foam were laid (froth.wgsl) */
  laid = 0;
  /** the surf's table and the map of places near the camera (surf.wgsl), and that map's corner and scale in the local frame */
  readonly surfView: GPUTextureView;
  readonly placeView: GPUTextureView;
  readonly place: [number, number, number] = [0, 0, 0];
  /** the waves on their way in: a view of the module's memory, 4 a wave */
  waves = new Float32Array(0);
  /** the surf's own mesh this frame: its first wave and how many have a strip */
  strip = 0; strips = 0;
  /** how much of the surf there is (it goes flat where one shore's gives way to the next one's), the seconds between its waves */
  ease = 1; period = SWELL.period;
  /** with the surf, the surface's three meshes in pieces (wasm/accra-sea lod.rs): this frame's draws, five numbers each (indices, pieces, first index, 1 where a boat has to do with them and 2 where a wake has,
   *  first piece); how many of them are the surf's own mesh's, the grid's, the ribbon's, those of the torn edge of its lips; and the triangles of all of them */
  draws = new Uint32Array(0);
  readonly meshes: [number, number, number, number] = [0, 0, 0, 0];
  triangles = 0;
  /** the pieces, four numbers each, on the device */
  readonly pieces: GPUBuffer | null = null;
  /** their index lists, and where the shore's columns stand; once */
  lod(): { index: GPUBuffer; along: Float32Array<ArrayBuffer> } {
    const d = this.k.lod_indices(), index = this.device.createBuffer({ size: Math.ceil(d.byteLength / 4) * 4, usage: GPUBufferUsage.INDEX, mappedAtCreation: true });
    new Uint16Array(index.getMappedRange()).set(d);
    index.unmap();
    return { index, along: this.k.lod_along() as Float32Array<ArrayBuffer> };
  }
  /** what of the picture boats can take from the sea: left, top, right, bottom, 0 to 1 (hull.rs seen) */
  readonly hulls = new Float64Array(4);
  /** that map for the terrain (terrain.ts setShore): how many have been made, the last one's middle (east, north), its bytes */
  mapMade = 0; mapX = 0; mapY = 0;
  /** the water look the camera is in (how much of it, its colour, what it takes from the light a metre), under water only */
  look: Float64Array | null = null;
  private readonly lookNow = new Float64Array(5);
  /** a bed drawn in the editor is somewhere on the map of places */
  own = true;
  readonly mapSide: number; readonly mapWide: number;
  mapBytes(): Uint8Array { this.views(); const at = this.k.surf_map(); return this.u8.subarray(at, at + this.side * this.side * 4); }
  private readonly surfTexture: GPUTexture;
  private readonly placeTexture: GPUTexture;
  private readonly ns: number; private readonly rows: number; private readonly tables: number; private readonly side: number;
  private f64 = new Float64Array(0);
  private f32 = new Float32Array(0);
  private u32 = new Uint32Array(0);
  private u8 = new Uint8Array(0);

  constructor(private readonly device: GPUDevice, noise: SeaNoise, grid: { gridN: number; cell: number; linearCells: number }, coast: CoastGrid | null, cells: WaterCells | null,
    /** with the surf (Quality.surf) */ private readonly surf = false, /** and the wash in a worker (Quality.seaWorker) */ apart = false) {
    const k = (this.k = new Kernel(noise, grid.gridN, grid.cell, grid.linearCells));
    this.cell = grid.cell;
    if (coast) {
      k.set_coast(coast.bounds[0], coast.bounds[3], coast.res, coast.w, coast.h, coast.rows, coast.data.length / 4);
      // (in pieces: the whole of it at once would leave the module four times as large as it needs to be)
      for (let o = 0; o < coast.data.length; o += 1 << 18) k.coast_texels(coast.data.subarray(o, o + (1 << 18)));
    }
    if (cells) k.set_cells(cells.look, cells.w, cells.h, cells.cell, cells.x0, cells.y1);
    const make = (w: number, h: number) => device.createTexture({ size: [w, h], format: 'rgba32float', usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST });
    // (whole numbers of 1/1024 m: wasm/accra-sea chain.rs sent)
    this.texture = device.createTexture({ size: [NODES, COLS], format: 'rgba16uint', usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST });
    this.tableTexture = make(TABLE_N, 1);
    this.view = this.texture.createView();
    this.tableView = this.tableTexture.createView();
    this.coastView = make(COLS, 1).createView();
    // (without the surf a texel each, never read)
    const [ns, rows, blocks, side] = surf ? Kernel.surf_size() : [1, 1, 1, 1], usage = GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST;
    this.ns = ns; this.rows = rows; this.tables = blocks; this.side = side;
    this.mapSide = side; this.mapWide = side * PLACE_CELL;
    this.surfTexture = device.createTexture({ size: [ns, rows * blocks], format: 'rgba16float', usage });
    // (three layers: the shore's own, and the two of the water looks: surf.wgsl surfLook)
    this.placeTexture = device.createTexture({ size: [side, side, 3], format: 'rgba8unorm', usage });
    this.surfView = this.surfTexture.createView();
    this.placeView = this.placeTexture.createView({ dimension: '2d-array' });
    if (surf) {
      k.surf_on(1);
      if (apart && coast && typeof Worker !== 'undefined') {
        const heights = noise.all(), { bounds, res, w, h, rows, data } = coast;
        this.link = new WashLink({ heights, size: Math.sqrt(heights.length / NOISES), grid: [grid.gridN, grid.cell, grid.linearCells], coast: { bounds, res, w, h, rows, data } }, Kernel.block_size());
        k.apart(1);
      }
      // (lod.rs MOST)
      this.pieces = device.createBuffer({ size: 8192 * 16, usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST });
    }
  }

  /** the beaches' beds, as a row of numbers (../water/beach.ts beachRow) */
  setBeach(row: Float64Array): void { if (this.surf) { this.k.surf_beach(row); this.link?.setBeach(row); } }
  /** the wash's worker, and whether the sea block is asked for */
  private link: WashLink | null = null;
  private asked = false;
  private readonly head = new Float64Array(washSizes.head);
  /** the worker's newest wash into the module, where the page's own frame reads it; whether there was any */
  private washIn(l: WashLink): boolean {
    const a = l.take();
    if (!a) return false;
    const h = this.head, k = this.k, at = washSizes.head * 8;
    h.set(new Float64Array(a.out!, 0, washSizes.head));
    const ours = h[5] > 0 && k.wash_in(h[0], h[1], h[2], h[3], h[4]);
    if (ours) {
      this.f32.set(new Float32Array(a.out!, at, washSizes.texels), k.wash_ptr() >> 2);
      if (a.asked && this.asked) this.f32.set(new Float32Array(a.out!, at + washSizes.texels * 4), k.block_ptr() >> 2);
    }
    l.give(a);
    return ours;
  }
  /** the drawn bed near the camera, for the terrain (swell.rs own_bed; empty: none). Read when the map of places was made again */
  ownBed(): Float64Array { return this.k.surf_bed(); }
  /** the surf's waves as they are now, for what floats (swell.rs state) */
  surfState(): Float64Array { return this.k.surf_state(); }
  private readonly cell: number;

  /** the views of the module's memory (made again when it has grown) */
  private views(): void {
    const b = memory!.buffer;
    if (this.f64.buffer === b) return;
    this.f64 = new Float64Array(b);
    this.f32 = new Float32Array(b);
    this.u32 = new Uint32Array(b);
    this.u8 = new Uint8Array(b);
  }

  /** the local frame's origin moved (world x, z) */
  setOrigin(x: number, z: number): void { this.origin = [x, z]; this.k.origin(x, z); this.link?.setOrigin(this.origin); }

  frame(f: SeaFrame): void {
    this.views();
    if (this.link?.failed) { this.link.dispose(); this.link = null; this.k.apart(0); }
    const link = this.link, came = link !== null && this.washIn(link);
    const k = this.k, i = k.in_ptr() >> 3, m = this.f64, [ox, oz] = this.origin, L = f.layers, n = Math.min(L.length, (SURF - LAYERS) / 6);
    // (the way the wash's foot follows the sea's level: vendor/chain.js LEVEL_TAU, 1 s)
    m[i] = f.dt; m[i + 1] = f.waveDt; m[i + 2] = 1 - Math.exp(-f.waveDt); m[i + 3] = f.depth;
    m[i + 4] = f.camera.x; m[i + 5] = f.camera.y; m[i + 6] = f.camera.z; m[i + 7] = ox; m[i + 8] = oz;
    m[i + 9] = f.filmRange; m[i + 10] = f.filmRadius; m[i + 11] = this.cell; m[i + 12] = f.level; m[i + 13] = n; m[i + 14] = f.yMin; m[i + 15] = f.yMax;
    for (let j = 0; j < 16; j++) m[i + MATRIX + j] = f.viewProj[j];
    for (let j = 0; j < 20; j++) m[i + COPIES + j] = f.copies[j];
    for (let j = 0; j < n; j++) {
      const l = L[j], o = i + LAYERS + j * 6;
      m[o] = l.dx; m[o + 1] = l.dz; m[o + 2] = l.invL; m[o + 3] = l.amp; m[o + 4] = l.su; m[o + 5] = l.sv;
    }
    m[i + SEEN] = f.px; m[i + SEEN + 1] = f.lod; m[i + PLAIN] = f.plain;
    if (this.surf) { m[i + SURF] = f.tide; m[i + SURF + 1] = f.off; m[i + SURF + 2] = f.calm; m[i + SURF + 3] = f.sheet ? 1 : 0; for (let j = 0; j < 32; j++) m[i + BOATS + j] = f.boats[j]; for (let j = 0; j < 64; j++) m[i + WAKES + j] = f.wakes[j]; for (let j = 0; j < 6; j++) m[i + WIND + j] = f.wind ? f.wind[j] : 0; }
    k.frame();
    this.views();
    if (link) link.send(this.f64.subarray(k.in_ptr() >> 3, (k.in_ptr() >> 3) + IN), this.asked, this.f64[k.out_ptr() >> 3] > 0);
    const r = this.f64, o = k.out_ptr() >> 3, w = this.wash, q = this.device.queue;
    this.film = r[o]; this.filmX = r[o + 1]; this.filmZ = r[o + 2]; this.sheet = r[o + 36];
    if (this.film > 0) { this.tableRange[0] = r[o + 3]; this.tableRange[1] = r[o + 4]; }
    w.tCamSnap = r[o + 5]; w.zBase = r[o + 6]; w.lastShift = link && !came ? 0 : r[o + 7];
    this.camDepth = r[o + 8];
    this.blocks = r[o + 9];
    if (r[o + 11]) q.writeTexture({ texture: this.tableTexture }, this.f32 as Float32Array<ArrayBuffer>, { offset: k.table_ptr(), bytesPerRow: TABLE_N * 16 }, [TABLE_N, 1]);
    // (only the columns there are: gpuocean's 96 more were its island's)
    if (this.film > 0) q.writeTexture({ texture: this.texture }, this.u8 as Uint8Array<ArrayBuffer>, { offset: k.wash_sent(), bytesPerRow: NODES * 8 }, [NODES, MAIN_COLS]);
    if (this.surf) { this.surfOut(r, o); this.laid = k.wash_laid(); }
    if (this.pieces) {
      const at = k.lod_draws() >> 2, n = r[o + 26] + r[o + 27] + r[o + 28] + r[o + 29];
      for (let j = 0; j < 4; j++) this.meshes[j] = r[o + 26 + j];
      this.triangles = r[o + 31];
      for (let j = 0; j < 4; j++) this.hulls[j] = r[o + 32 + j];
      if (this.draws.buffer !== this.u32.buffer || this.draws.byteOffset !== at << 2 || this.draws.length !== n * 5) this.draws = this.u32.subarray(at, at + n * 5);
      if (r[o + 30]) q.writeBuffer(this.pieces, 0, this.u8 as Uint8Array<ArrayBuffer>, k.lod_pieces(), r[o + 30] * 16);
      return;
    }
    const p = k.runs_ptr() >> 2, len = r[o + 10];
    if (this.runs.buffer !== this.u32.buffer || this.runs.byteOffset !== p << 2 || this.runs.length !== len) this.runs = this.u32.subarray(p, p + len);
  }

  /** what the surf's shaders read, sent where it changed: a table (or all, at the start), the map */
  private surfOut(r: Float64Array, o: number): void {
    const q = this.device.queue, k = this.k, dirty = r[o + 12], bytes = this.ns * 8, u8 = this.u8 as Uint8Array<ArrayBuffer>;
    if (dirty >= 0) {
      const all = dirty >= this.tables, first = all ? 0 : dirty * this.rows, n = all ? this.tables * this.rows : this.rows;
      q.writeTexture({ texture: this.surfTexture, origin: [0, first] }, u8, { offset: k.surf_tables() + first * bytes, bytesPerRow: bytes }, [this.ns, n]);
    }
    this.own = r[o + 37] > 0;
    if (r[o + 13]) { this.mapMade++; this.mapX = r[o + 14]; this.mapY = r[o + 15]; }
    if (r[o + 13]) q.writeTexture({ texture: this.placeTexture }, u8, { offset: k.surf_map(), bytesPerRow: this.side * 4, rowsPerImage: this.side }, [this.side, this.side, r[o + 20] ? 3 : 1]);
    if (r[o + 21] > 0) { this.look = this.lookNow; for (let i = 0; i < 5; i++) this.lookNow[i] = r[o + 21 + i]; } else this.look = null;
    const w = this.side * PLACE_CELL, p = this.place;
    p[0] = r[o + 14] - w / 2 - this.origin[0]; p[1] = -(r[o + 15] + w / 2) - this.origin[1]; p[2] = 1 / w;
    this.strip = r[o + 16]; this.strips = r[o + 17]; this.ease = r[o + 18]; this.period = r[o + 19];
    const at = k.surf_waves();
    if (this.waves.buffer !== this.f32.buffer || this.waves.byteOffset !== at) this.waves = this.f32.subarray(at >> 2, (at >> 2) + WAVES * 4);
  }

  /** the sea block (docs/research/sea-shore/CONTRACT.md), made each frame the wash runs while asked for: a view of this
   *  module's memory, to be copied by whoever keeps it past the frame. Nothing is made until it is asked for */
  block(on: boolean): Float32Array | null {
    const n = this.k.ask_block(on);
    this.asked = on;
    this.views();
    return on ? this.f32.subarray(this.k.block_ptr() >> 2, (this.k.block_ptr() >> 2) + n) : null;
  }

  /** the drawn water's level at world (x, z), m over the mean sea (lib.rs level): one sum, nothing kept */
  level(x: number, z: number, off: number, calm: number): number { return this.k.level(x, z, off, calm); }

  dispose(): void { this.link?.dispose(); this.k.free(); this.pieces?.destroy(); for (const t of [this.texture, this.tableTexture, this.surfTexture, this.placeTexture]) t.destroy(); }
}
