// The ground as sculpted in the editor: metres added to the heightmaps, on a lattice of 128 cells per 500 m block
// (3.906 m, half the finest terrain mesh's spacing, MESH_STEP's 7.8 m: that mesh draws every other point, and the level
// under it, over sculpted ground, every point), kept only for the blocks that were sculpted. Every height in the
// game goes through it: TerrainSampler.heightAt here (the main thread, the generation, structure and street-life
// workers) and, mirrored, the terrain's vertex shader (src/render/terrain.ts SCULPT_GLSL, from src/render/sculptAtlas.ts).
// Between lattice points it is bilinear, as the GPU's filtering of the atlas is. A block's tile holds its 129 x 129
// points, edges included, so a point on a border is in both tiles and the ground is continuous across them.

/** cells per block side */
export const SCULPT_N = 128;
/** points per tile side */
export const SCULPT_P = SCULPT_N + 1;

/** the sculpted tiles as the game ships them to its workers (TerrainData.sculpt): metres, rows south to north */
export interface SculptData {
  /** the block grid: west and south edges of the detail domain (m), block size (m), blocks east and north */
  x0: number; y0: number; chunk: number; gx: number; gy: number;
  /** by block, "ci,cj": SCULPT_P x SCULPT_P metres, row j (north) by column i (east) */
  tiles: Record<string, Float32Array>;
}

/** how much sculpting (m) brings a point fully onto the curve sculpting is measured from: see drawnSculpt */
const CURVE_IN = 0.05;

/**
 * The metres the terrain's level over sculpted ground draws at a lattice point. Sculpting is measured from the ground's
 * curve (TerrainSampler.unsculptedAt, the bicubic), but that level stands on the coarser mesh's flat triangles, up to
 * 7 cm off the curve between their corners: added to them as it is, ground flattened to one level came out rippled by
 * that much. `chord` is the curve over the triangle at the point (0 on the mesh's corners), so sculpted ground lands on
 * exactly the height the sculptor set; it comes in over the first CURVE_IN of sculpting, so there is no step at a
 * brush's edge and unsculpted ground does not move.
 */
export const drawnSculpt = (v: number, chord: number): number => v + chord * Math.min(1, Math.abs(v) / CURVE_IN);

export class SculptField {
  /** dense by block (ci * gy + cj): O(1) from a point */
  private readonly grid: (Float32Array | undefined)[];
  private readonly inv: number;
  /** by block, as `grid`: the curve over the mesh's triangles at each lattice point, made the first time it is asked for */
  private readonly curve: (Float32Array | undefined)[];
  /** writes a block's `curve` (the sampler that holds this field sets it: TerrainSampler.sculpt) */
  curveOf: ((ci: number, cj: number, out: Float32Array) => void) | null = null;
  /** the largest raise and the deepest cut anywhere (m, >= 0): the terrain's culling boxes grow by them */
  up = 0;
  down = 0;

  constructor(readonly d: Omit<SculptData, 'tiles'>, tiles?: Record<string, Float32Array>) {
    this.grid = new Array(d.gx * d.gy);
    this.curve = new Array(d.gx * d.gy);
    this.inv = SCULPT_N / d.chunk;
    if (tiles) for (const k in tiles) this.set(k, tiles[k]);
  }

  /** a block's tile (null: it is not sculpted any more); `extent`: its highest raise and deepest cut, when the caller
   *  knows them (they are found here otherwise) */
  set(key: string, t: Float32Array | null, extent?: [number, number]): void {
    const [ci, cj] = key.split(',').map(Number);
    if (ci < 0 || cj < 0 || ci >= this.d.gx || cj >= this.d.gy) return;
    this.grid[ci * this.d.gy + cj] = t ?? undefined;
    if (t && extent) { this.up = Math.max(this.up, extent[0]); this.down = Math.max(this.down, extent[1]); }
    else if (t) for (let k = 0; k < t.length; k++) { const v = t[k]; if (v > this.up) this.up = v; else if (-v > this.down) this.down = -v; }
  }

  tile(ci: number, cj: number): Float32Array | undefined {
    return ci >= 0 && cj >= 0 && ci < this.d.gx && cj < this.d.gy ? this.grid[ci * this.d.gy + cj] : undefined;
  }

  /** a block's chords for drawnSculpt: SCULPT_P x SCULPT_P metres, from the heightmaps alone, so kept while the block is
   *  sculpted and resculpted (null: this field has no sampler) */
  chords(ci: number, cj: number): Float32Array | null {
    const k = ci * this.d.gy + cj;
    let c = this.curve[k];
    if (!c && this.curveOf) { c = new Float32Array(SCULPT_P * SCULPT_P); this.curveOf(ci, cj, c); this.curve[k] = c; }
    return c ?? null;
  }

  /** the heightmaps changed: the chords are made again when next asked for */
  forgetChords(): void { this.curve.fill(undefined); }

  /** metres added at local (x, y) */
  at(x: number, y: number): number {
    const d = this.d;
    const bx = (x - d.x0) / d.chunk, by = (y - d.y0) / d.chunk;
    const ci = Math.floor(bx), cj = Math.floor(by);
    if (ci < 0 || cj < 0 || ci >= d.gx || cj >= d.gy) return 0;
    const t = this.grid[ci * d.gy + cj];
    if (!t) return 0;
    const fx = (bx - ci) * SCULPT_N, fy = (by - cj) * SCULPT_N;
    const i = Math.min(SCULPT_N - 1, Math.floor(fx)), j = Math.min(SCULPT_N - 1, Math.floor(fy)), tx = fx - i, ty = fy - j;
    const o = j * SCULPT_P + i;
    return (t[o] * (1 - tx) + t[o + 1] * tx) * (1 - ty) + (t[o + SCULPT_P] * (1 - tx) + t[o + SCULPT_P + 1] * tx) * ty;
  }

  /** metres added at local (x, y) as the terrain's finest level draws them: flat on the lattice's triangles, each cell
   *  split from its south-west to its north-east corner (src/render/terrain.ts: the mesh's tr-bl diagonal) */
  drawnAt(x: number, y: number): number {
    const d = this.d;
    const bx = (x - d.x0) / d.chunk, by = (y - d.y0) / d.chunk;
    const ci = Math.floor(bx), cj = Math.floor(by);
    if (ci < 0 || cj < 0 || ci >= d.gx || cj >= d.gy) return 0;
    const t = this.grid[ci * d.gy + cj];
    if (!t) return 0;
    const fx = (bx - ci) * SCULPT_N, fy = (by - cj) * SCULPT_N;
    const i = Math.min(SCULPT_N - 1, Math.floor(fx)), j = Math.min(SCULPT_N - 1, Math.floor(fy)), tx = fx - i, ty = fy - j;
    const c = this.chords(ci, cj);
    const o = j * SCULPT_P + i, sw = drawnPoint(t, c, o), ne = drawnPoint(t, c, o + SCULPT_P + 1);
    if (ty <= tx) { const se = drawnPoint(t, c, o + 1); return sw + (se - sw) * tx + (ne - se) * ty; }
    const nw = drawnPoint(t, c, o + SCULPT_P);
    return sw + (nw - sw) * ty + (ne - nw) * tx;
  }
}

const drawnPoint = (t: Float32Array, c: Float32Array | null, o: number): number => (c ? drawnSculpt(t[o], c[o]) : t[o]);

/** every tile a lattice point (i, j) is in: its own block's, and its neighbours' where it lies on their edge */
export function latticeOwners(i: number, j: number, gx: number, gy: number, out: [string, number][]): number {
  let n = 0;
  const ci = Math.floor(i / SCULPT_N), cj = Math.floor(j / SCULPT_N);
  for (const a of [ci, ci - 1]) for (const b of [cj, cj - 1]) {
    const li = i - a * SCULPT_N, lj = j - b * SCULPT_N;
    if (a < 0 || b < 0 || a >= gx || b >= gy || li < 0 || lj < 0 || li > SCULPT_N || lj > SCULPT_N) continue;
    out[n++] = [`${a},${b}`, lj * SCULPT_P + li];
  }
  return n;
}

/** a tile as world.json keeps it: centimetres in an Int16Array, base64 (+-327 m) */
export function packTile(t: Float32Array): string {
  const q = new Int16Array(t.length);
  for (let k = 0; k < t.length; k++) q[k] = Math.max(-32767, Math.min(32767, Math.round(t[k] * 100)));
  const b = new Uint8Array(q.buffer);
  let s = '';
  for (let k = 0; k < b.length; k += 0x8000) s += String.fromCharCode(...b.subarray(k, k + 0x8000));
  return btoa(s);
}

export function unpackTile(s: string): Float32Array {
  const raw = atob(s), b = new Uint8Array(raw.length);
  for (let k = 0; k < raw.length; k++) b[k] = raw.charCodeAt(k);
  const q = new Int16Array(b.buffer), t = new Float32Array(SCULPT_P * SCULPT_P);
  for (let k = 0; k < t.length && k < q.length; k++) t[k] = q[k] / 100;
  return t;
}

/** a sculpt layer as world.json keeps it: Clay's sculpt row (its strokes of one brush), its tiles packed */
export interface SculptLayerRec { id: string; name: string; tool: string; visible: boolean; tiles: Record<string, string> }

/** the ground the visible layers make together (null: none) */
export function composeSculpt(layers: SculptLayerRec[] | undefined, grid: Omit<SculptData, 'tiles'>): SculptData | null {
  const tiles: Record<string, Float32Array> = {};
  for (const l of layers ?? []) {
    if (!l.visible) continue;
    for (const k in l.tiles) {
      const t = unpackTile(l.tiles[k]), acc = tiles[k];
      if (!acc) { tiles[k] = t; continue; }
      for (let i = 0; i < acc.length; i++) acc[i] += t[i];
    }
  }
  return Object.keys(tiles).length ? { ...grid, tiles } : null;
}
