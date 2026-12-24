// The sea's CPU side, in Rust (wasm/accra-sea): the waterline near the camera as a table (accraCoast.ts until 23 Dec 2026),
// the wash on the beach and the waves' height (vendor/chain.js, whose maths it is to the bit: tools/sea/washcheck.mjs), and
// which blocks of the surface's grid are in view. One call a frame and water; this file is the hand-over: the frame's
// numbers in, the answers out, and what the shaders read sent from wasm memory to the GPU as it lies.
// (as one name: a page opened before the module is built again must still start, and only the surf needs what is new in it)
import init, * as built from '../../wasm/sea/accra_sea.js';
import { Sea as Kernel, SeaNoise } from '../../wasm/sea/accra_sea.js';
import type { CoastGrid } from '../../gen/terrainSampler';
import type { LayerCache, NoiseSet } from './vendor/types';
import { SWELL } from '../water/swell';

/** the table's entries and the wash's nodes and columns: MAIN_TABLE_N, SIM_NODES, SIM_COLS and MAIN_COLS in vendor/shaders */
const TABLE_N = 2048, NODES = 64, COLS = 256, MAIN_COLS = 160;
/** the frame's numbers and the answers (wasm/accra-sea/src/lib.rs frame) */
const IN = 110, MATRIX = 16, COPIES = 32, LAYERS = 52, SURF = 100, WIND = 104, OUT = 26;
/** the waves handed to the shaders (WAVES in wasm/accra-sea swell.rs, N_WAVES in surf.wgsl), and the map of places' cells, m */
export const WAVES = 20;
const PLACE_CELL = 8;

let memory: WebAssembly.Memory | null = null;
/** loads the module once; `wasm` is for tools that run outside a page */
export async function initSea(wasm?: BufferSource): Promise<void> {
  memory ??= (await init(wasm ? { module_or_path: wasm } : undefined)).memory;
}

/** the module's memory, for what reads it by itself (../water/plainSurf.ts) */
export const seaMemory = (): WebAssembly.Memory => memory!;
export const PlainSurfKernel = built.PlainSurf;
export type PlainSurfKernel = InstanceType<typeof built.PlainSurf>;

/** the wave noise in the module, the same for every water */
export function seaNoise(n: NoiseSet): SeaNoise {
  const out = new SeaNoise(n.size);
  n.heights!.forEach((h, k) => out.field(k, h));
  return out;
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
  /** the grid's cells are drawn in about the camera, which is near the water (wave_common.wgsl accra.underSigma.w) */
  low: boolean;
  /** the wind's waves as they are drawn this frame (windsea.ts now; null: none), for the level at the camera */
  wind: ArrayLike<number> | null;
}

/** the plates of the foam (froth.wgsl; made in froth.rs), on the device with their smaller copies */
export interface FrothPlates { bubbles: GPUTextureView; mats: GPUTextureView }
export function frothPlates(device: GPUDevice): FrothPlates {
  const make = (size: number, data: Uint8Array, layers = 0): GPUTextureView => {
    const bytes = 4, mipLevelCount = Math.log2(size) + 1, t = device.createTexture({ size: [size, size, Math.max(1, layers)], format: 'rgba8unorm', mipLevelCount, usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST });
    let at = data.byteOffset;
    for (let z = 0; z < Math.max(1, layers); z++) for (let k = 0, s = size; k < mipLevelCount; k++, s >>= 1) {
      device.queue.writeTexture({ texture: t, mipLevel: k, origin: [0, 0, z] }, data.buffer as ArrayBuffer, { offset: at, bytesPerRow: s * bytes }, [s, s]);
      at += s * s * bytes;
    }
    return t.createView({ dimension: layers ? '2d-array' : '2d' });
  };
  const [b, m, layers] = built.froth_sizes();
  return { bubbles: make(b, built.froth_plate(0)), mats: make(m, built.froth_plate(1), layers) };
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
  /** that mesh, a lattice and its indices (wasm/accra-sea sheet.rs) */
  sheet(cell: number, reach: number): { vertices: Float32Array; indices: Uint16Array } { return { vertices: Kernel.sheet_lattice(cell, reach), indices: Kernel.sheet_indices(cell, reach) }; }
  /** that map for the terrain (terrain.ts setShore): how many have been made, the last one's middle (east, north), its bytes */
  mapMade = 0; mapX = 0; mapY = 0;
  /** the water look the camera is in (how much of it, its colour, what it takes from the light a metre), under water only */
  look: Float64Array | null = null;
  private readonly lookNow = new Float64Array(5);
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
    /** with the surf (Quality.surf) */ private readonly surf = false) {
    const k = (this.k = new Kernel(noise, grid.gridN, grid.cell, grid.linearCells));
    this.cell = grid.cell;
    if (coast) {
      k.set_coast(coast.bounds[0], coast.bounds[3], coast.res, coast.w, coast.h, coast.rows, coast.data.length / 4);
      // (in pieces: the whole of it at once would leave the module four times as large as it needs to be)
      for (let o = 0; o < coast.data.length; o += 1 << 18) k.coast_texels(coast.data.subarray(o, o + (1 << 18)));
    }
    if (cells) k.set_cells(cells.look, cells.w, cells.h, cells.cell, cells.x0, cells.y1);
    const make = (w: number, h: number) => device.createTexture({ size: [w, h], format: 'rgba32float', usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST });
    this.texture = make(NODES, COLS);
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
    if (surf) k.surf_on(1);
  }

  /** the beaches' beds, as a row of numbers (../water/beach.ts beachRow) */
  setBeach(row: Float64Array): void { if (this.surf) this.k.surf_beach(row); }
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

  /** the grid's index buffer, a row of blocks at a time straight into the GPU's memory */
  indexBuffer(n: number): GPUBuffer {
    const index = this.device.createBuffer({ size: n * n * 24, usage: GPUBufferUsage.INDEX, mappedAtCreation: true }), to = new Uint32Array(index.getMappedRange());
    for (let row = 0, o = 0; row < Kernel.blocks_a_side(); row++) { const t = this.k.indices(row); to.set(t, o); o += t.length; }
    index.unmap();
    return index;
  }

  /** the local frame's origin moved (world x, z) */
  setOrigin(x: number, z: number): void { this.origin = [x, z]; this.k.origin(x, z); }

  frame(f: SeaFrame): void {
    this.views();
    const k = this.k, i = k.in_ptr() >> 3, m = this.f64, [ox, oz] = this.origin, L = f.layers, n = Math.min(L.length, (IN - LAYERS) / 6);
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
    if (this.surf) { m[i + SURF] = f.tide; m[i + SURF + 1] = f.off; m[i + SURF + 2] = f.calm; m[i + SURF + 3] = f.low ? 1 : 0; for (let j = 0; j < 6; j++) m[i + WIND + j] = f.wind ? f.wind[j] : 0; }
    k.frame();
    this.views();
    const r = this.f64, o = k.out_ptr() >> 3, w = this.wash, q = this.device.queue;
    this.film = r[o]; this.filmX = r[o + 1]; this.filmZ = r[o + 2];
    if (this.film > 0) { this.tableRange[0] = r[o + 3]; this.tableRange[1] = r[o + 4]; }
    w.tCamSnap = r[o + 5]; w.zBase = r[o + 6]; w.lastShift = r[o + 7];
    this.camDepth = r[o + 8];
    this.blocks = r[o + 9];
    if (r[o + 11]) q.writeTexture({ texture: this.tableTexture }, this.f32 as Float32Array<ArrayBuffer>, { offset: k.table_ptr(), bytesPerRow: TABLE_N * 16 }, [TABLE_N, 1]);
    // (only the columns there are: gpuocean's 96 more were its island's)
    if (this.film > 0) q.writeTexture({ texture: this.texture }, this.f32 as Float32Array<ArrayBuffer>, { offset: k.wash_ptr(), bytesPerRow: NODES * 16 }, [NODES, MAIN_COLS]);
    if (this.surf) { this.surfOut(r, o); this.laid = k.wash_laid(); }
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
    this.views();
    return on ? this.f32.subarray(this.k.block_ptr() >> 2, (this.k.block_ptr() >> 2) + n) : null;
  }

  /** the drawn water's level at world (x, z), m over the mean sea (lib.rs level): one sum, nothing kept */
  level(x: number, z: number, off: number, calm: number): number { return this.k.level(x, z, off, calm); }

  dispose(): void { this.k.free(); for (const t of [this.texture, this.tableTexture, this.surfTexture, this.placeTexture]) t.destroy(); }
}
