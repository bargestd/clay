// The tops of a chunk's flat surfaces (Quality.nearTops): roofs, roof decks, parapet caps, bridge and flyover decks,
// landmarks' floors and roofs, as the highest of them in each TOPS_CELL square, made by the generation and structures
// workers from the meshes they have just built (src/workers/gen.worker.ts, src/workers/structures.worker.ts) and read
// on the page under the camera (src/render/surfaceTops.ts) so the near plane follows the height above whatever is
// under it, not the terrain alone (src/main.ts).
//
// The raster is Rust (wasm/accra-tops, 26 KB, loaded only when Quality.nearTops is on): a triangle counts when it
// faces up or down within 70° of level, and it marks every cell of its box with its highest corner. Cells whose top
// stands no more than 1.5 m over the lowest terrain round them (a 32 m lattice, sampled here: the terrain sampler is
// TypeScript) are emptied, and a result with no cell left sends nothing. This file is the glue: it copies each mesh
// once into the kernel's staging buffers, samples the lattice, and copies the result out once.
//
// Cost: one pass over the result's triangles in the worker (measured in docs/worklog/near-plane-session.md); on the
// page a byte a cell over the box of the cells holding something.
//
// The same kernel finds a hand-built model's solid upright walls (`uprights`; Quality.lifeCull 2), for the vehicles behind them.
import init, { Tops as Kernel } from '../wasm/tops/accra_tops.js';
import type { TerrainSampler } from './terrainSampler';

/** cell size (m); the kernel's CELL */
export const TOPS_CELL = 8;
/** the terrain lattice's spacing (m): the kernel's LATTICE cells */
const LATTICE_M = 4 * TOPS_CELL;

/** world x east, y north of the grid's corner (m); nx x ny cells, row by row from the south-west; a cell's top is
 *  base + its value (m, rounded up), 0 none, 255 base + 255 or higher */
export interface Tops { x0: number; y0: number; nx: number; ny: number; base: number; data: Uint8Array;
  /** what making it took in the worker (ms) */ ms: number }

let kernel: Kernel | null = null;
let memory: WebAssembly.Memory | null = null;
let loading: Promise<boolean> | null = null;

/** loads the kernel once (a worker calls it when Quality.nearTops is on); true when it is ready. `wasm` is for tools
 *  that run outside a page (the module's bytes) */
export function initTops(wasm?: BufferSource): Promise<boolean> {
  loading ??= init(wasm ? { module_or_path: wasm } : undefined).then((w) => {
    memory = w.memory;
    kernel = new Kernel();
    return true;
  }).catch((e: unknown) => { console.error('tops kernel', e); return false; });
  return loading;
}

/** whether the kernel is loaded (a grid can be made) */
export const topsReady = (): boolean => kernel !== null;

/** a copy of `src` into wasm memory at `ptr` (a view made after the call that reserved the room: that call may have
 *  grown the memory) */
function stageF32(ptr: number, src: ArrayLike<number>, n: number, at = 0): void {
  new Float32Array(memory!.buffer, ptr + at * 4, n).set(n === src.length ? src : (src as Float32Array).subarray(0, n));
}

/** numbers to an upright wall (the kernel's uprights.rs WALL) */
const WALL = 11;

/** The solid upright walls among a model's listed triangles, in world axes as they are drawn, with their colours (the fourth of each is its finish: a mesh's, a
 *  net's or a pane's hide nothing): what the vehicles behind them are left out by (src/render/solidWalls.ts). Null when it has none */
export function uprights(pos: Float32Array, colors: Uint8Array): Float32Array | null {
  const k = kernel!, p = k.pos_ptr(pos.length), c = k.col_ptr(colors.length);
  new Float32Array(memory!.buffer, p, pos.length).set(pos);
  new Uint8Array(memory!.buffer, c, colors.length).set(colors);
  const n = k.walls(pos.length);
  return n ? new Float32Array(memory!.buffer, k.walls_ptr(), n * WALL).slice() : null;
}

/** The same of a chunk's compound walls (an indexed mesh in world axes; the chunk's middle, `ox` east, `oy` north), each seen from its own side: what stands behind them is left out (src/render/occlusion.ts), as with
 *  a building's. Made with the mesh, so a wall a car has gone through is not in it */
export function uprightsOf(pos: Float32Array, idx: ArrayLike<number>, ox: number, oy: number): Float32Array | null {
  const k = kernel!, p = k.pos_ptr(pos.length); new Float32Array(memory!.buffer, p, pos.length).set(pos);
  const i = k.idx_ptr(idx.length); new Uint32Array(memory!.buffer, i, idx.length).set(idx);
  const n = k.walls_of(pos.length, idx.length, ox, -oy);
  return n ? new Float32Array(memory!.buffer, k.walls_ptr(), n * WALL).slice() : null;
}

/** The same of anything solid that stands still, by its own corners (`size` numbers each, three of them the place) and three's matrix of where it stands: for what stands behind it (src/render/occlusion.ts `standing`) */
export function uprightsAt(pos: ArrayLike<number>, size: number, idx: ArrayLike<number>, m: Float32Array): Float32Array | null {
  const k = kernel!, n3 = (pos.length / size | 0) * 3, p = k.pos_ptr(n3), to = new Float32Array(memory!.buffer, p, n3);
  if (size === 3) to.set(pos); else for (let i = 0, j = 0; j < n3; i += size, j += 3) { to[j] = pos[i]; to[j + 1] = pos[i + 1]; to[j + 2] = pos[i + 2]; }
  k.stand(n3, m); const i = k.idx_ptr(idx.length); new Uint32Array(memory!.buffer, i, idx.length).set(idx);
  const n = k.walls_of(n3, idx.length, m[12], m[14]);
  return n ? new Float32Array(memory!.buffer, k.walls_ptr(), n * WALL).slice() : null;
}

/** One grid at a time a worker: made, fed meshes, finished, synchronously (the kernel holds its state). */
export class TopsGrid {
  private readonly k: Kernel;

  /** the chunk's square (world x east, y north, m) */
  constructor(cx0: number, cy0: number, cx1: number, cy1: number) {
    if (!kernel) throw new Error('tops kernel not loaded');
    this.k = kernel;
    this.k.begin(cx0, cy0, cx1, cy1);
  }

  private stageIdx(idx: ArrayLike<number>): number {
    const n = idx.length - idx.length % 3;
    const ptr = this.k.idx_ptr(n);
    new Uint32Array(memory!.buffer, ptr, n).set(n === idx.length ? idx : (idx as Uint32Array).subarray(0, n));
    return n;
  }

  /** an indexed (or, without `idx`, listed) triangle mesh; positions in three's axes about (ox, 0, oz) */
  mesh(pos: Float32Array, idx?: ArrayLike<number> | null, ox = 0, oz = 0): void {
    stageF32(this.k.pos_ptr(pos.length), pos, pos.length);
    if (idx instanceof Uint16Array) {
      // (16-bit indices go across as they are: half the bytes, no widening)
      const n = idx.length - idx.length % 3, ptr = this.k.idx16_ptr(n);
      new Uint16Array(memory!.buffer, ptr, n).set(n === idx.length ? idx : idx.subarray(0, n));
      this.k.mesh16(pos.length, n, ox, oz);
    } else if (idx) { const n = this.stageIdx(idx); this.k.mesh(pos.length, n, ox, oz); }
    else { this.k.listed(pos.length, ox, oz); }
  }

  /** an indexed mesh in an object's own axes, the object turned by `heading` about the vertical (three's rotation.y)
   *  and standing at (ox, oy, oz) in three's axes (src/roads/structures.ts: a footbridge's or a kit's root) */
  meshTurned(pos: Float32Array, idx: ArrayLike<number>, ox: number, oy: number, oz: number, heading: number): void {
    stageF32(this.k.pos_ptr(pos.length), pos, pos.length);
    this.k.turned(pos.length, this.stageIdx(idx), ox, oy, oz, Math.cos(heading), Math.sin(heading));
  }

  /** face records (src/gen/hero/out.ts HeroFaces): corners a, b, c, d about (ox, 0, oz); a, b, c and a, c, d */
  faces(a: Float32Array, b: Float32Array, c: Float32Array, d: Float32Array, count: number, ox: number, oz: number): void {
    const n = count * 3, ptr = this.k.pos_ptr(n * 4);
    stageF32(ptr, a, n, 0); stageF32(ptr, b, n, n); stageF32(ptr, c, n, 2 * n); stageF32(ptr, d, n, 3 * n);
    this.k.faces(count, ox, oz);
  }

  /** the grid to send, cropped to the cells left once those at the ground's height are emptied; null when none is.
   *  The ground under a cell is the lowest of the terrain at the corners of the 32 m lattice square it lies in (a few
   *  hundred samples a chunk, not one a cell): never above the ground there, so a roof is never taken for it */
  finish(terrain: TerrainSampler, t0: number): Tops | null {
    const k = this.k, n = k.marked();
    if (!n) return null;
    const lx = k.corner_nx(), ly = k.corner_ny(), x0 = k.corner_x0(), y0 = k.corner_y0();
    const corner = new Float32Array(memory!.buffer, k.corner_ptr(), n);
    // (only the corners of the squares that hold a marked cell: the kernel reads no other)
    const need = new Uint8Array(memory!.buffer, k.need_ptr(), n);
    for (let b = 0, kk = 0; b < ly; b++) for (let a = 0; a < lx; a++, kk++) if (need[kk]) corner[kk] = Math.max(terrain.heightAt(x0 + a * LATTICE_M, y0 + b * LATTICE_M), 0);
    const len = k.finish();
    if (!len) return null;
    // (one copy out of wasm memory, into the buffer that is handed over)
    const data = new Uint8Array(memory!.buffer, k.out_ptr(), len).slice();
    return { x0: k.out_x0(), y0: k.out_y0(), nx: k.out_nx(), ny: k.out_ny(), base: k.out_base(), data, ms: performance.now() - t0 };
  }
}
