// Vegetation, worker side: a pack of placements (pipeline vegetation.py: 6 bytes a plant) becomes, for one chunk, the
// records the vegetation's own worker keeps (src/workers/veg.worker.ts, wasm/accra-veg; the page hands them on
// untouched): position and scale as four floats, four parameter bytes. Nothing is decided here: where a plant stands, its species, size, shape and tone were settled in
// the pipeline; this adds the ground height under it and the bits a hash gives (yaw, tone jitter, sway phase).
import type { Container } from '../data/container';
import { hash32 } from '../core/hash';
import { VEG_CELLS, VEG_HT, VEG_Q, VEG_S0, VEG_SSTEP, vegBendOf } from '../veg/species';
import { VEG_MODEL_STEP, VEG_SPECIES_H, vegCityTone, vegDealCity, vegModelH } from '../veg/dealt';
import { BANANA_IN_1024, SHRUB_ANY, SHRUB_BANANA, SHRUB_GARDEN, SHRUB_SP, shrubKindDealt, shrubKindOf } from '../veg/shrubs';
import type { TerrainSampler } from './terrainSampler';
import type { PlantsKit } from '../veg/dealTables';

export interface VegPack {
  /** chunk key (ci * 4096 + cj) -> first plant, count, index of its 16 cell counts */
  chunks: Map<number, [number, number, number]>;
  x: Uint16Array; y: Uint16Array; a: Uint8Array; b: Uint8Array; cells: Uint16Array;
  /** a shrub's kind (src/veg/shrubs.ts), where the pack has them (null: an older pack, kinds by hash) */
  kind: Uint8Array | null;
  bytes: number;
}

export interface VegChunk {
  n: number;
  /** x, ground height, z, scale a plant: x and z from the chunk's centre in three.js axes (z = -north); a tree's model
   *  rides in its scale (src/veg/dealt.ts VEG_MODEL_STEP a model) */
  inst: Float32Array;
  /** yaw | species, tone << 3, height class << 6 (a tree's 1: its height is its model's and scale's) | width class, trunk
   *  bend (a shrub: its kind) << 3, seed << 7 | seed */
  prm: Uint8Array;
  /** plants in each of the 16 culling cells, in the order they are stored */
  cells: Uint16Array;
  /** the chunk's centre (local x, y) */
  centre: [number, number];
  genMs: number;
  /** the beds of fallen leaves under the plants that have them (src/veg/fallen.ts; wasm/accra-leaves game.rs BED) */
  beds?: Float32Array;
}

/** the hash a plant's turn, tone jitter, sway and trunk bend come from: its place in its chunk's grid and the chunk
 *  (ci * 4096 + cj) */
export const vegPlantHash = (qx: number, qy: number, key: number): number =>
  hash32((Math.imul(qx + 1, 73856093) ^ Math.imul(qy + 1, 19349663) ^ Math.imul(key + 1, 83492791)) >>> 0);
/** from that hash: the way a plant faces (degrees from east, anticlockwise from above), and its species' own bend */
export const vegYawOf = (h: number): number => ((h & 255) / 256) * 360;
export const vegBendAt = (sp: number, h: number): number => vegBendOf(sp, hash32(h ^ 0x27d4eb2f));
/** a shrub's kind where none is stored (src/veg/shrubs.ts): from that hash, among the garden kinds (placed by hand, a
 *  road's planting) or any (an older pack's shrubs, before the pipeline dealt kinds) */
export const shrubKindAt = (h: number, list = SHRUB_GARDEN): number => shrubKindOf((hash32(h ^ 0x5bd1e995) >>> 8) / 16777216, list);
/** the bits a record keeps where a tree keeps its trunk's bend: a shrub's kind (stored, or by hash; five bits) */
export const vegBendBits = (sp: number, h: number, kind?: number): number =>
  sp === SHRUB_SP ? (kind !== undefined ? kind & 31 : shrubKindAt(h)) : vegBendAt(sp, h);
/** a record's third byte: width class, then a tree's bend (4 bits) and a seed bit, or a shrub's kind (5 bits) */
export const vegThirdByte = (sp: number, width: number, bits: number, h: number): number =>
  (width & 7) | (sp === SHRUB_SP ? (bits & 31) << 3 : ((bits & 15) << 3) | (((h >>> 16) & 1) << 7));

export function decodeVeg(c: Container, bytes: number): VegPack {
  const xl = c.u8('x_lo'), xh = c.u8('x_hi'), yl = c.u8('y_lo'), yh = c.u8('y_hi');
  const n = xl.length, x = new Uint16Array(n), y = new Uint16Array(n);
  // (positions are 12 bits: a shrub's kind rides in x_hi's top four, where the pack says so)
  const kinds = !!c.meta.shrubKinds, kind = kinds ? new Uint8Array(n) : null;
  for (let i = 0; i < n; i++) { x[i] = xl[i] | ((xh[i] & 15) << 8); y[i] = yl[i] | ((yh[i] & 15) << 8); }
  if (kind) for (let i = 0; i < n; i++) kind[i] = xh[i] >> 4;
  const chunks = new Map<number, [number, number, number]>();
  (c.meta.chunks as [number, number, number, number][]).forEach(([ci, cj, start, count], k) => chunks.set(ci * 4096 + cj, [start, count, k * VEG_CELLS * VEG_CELLS]));
  return { chunks, x, y, a: c.u8('a').slice(), b: c.u8('b').slice(), cells: c.u16('cells').slice(), kind, bytes };
}

/**
 * One chunk's plants. `density` (Quality.vegDensity) keeps that share of them, chosen by a hash of the position so
 * the same plants stay at every visit; the large ones (a crown over about 6 m across) always stay.
 */
export function buildVegChunk(pack: VegPack, key: number, centre: [number, number], size: number, terrain: TerrainSampler, density: number, only = -1): VegChunk | null {
  const t0 = performance.now();
  const e = pack.chunks.get(key);
  if (!e || !e[1]) return null;
  const [start, count, cellAt] = e;
  const inst = new Float32Array(count * 4), prm = new Uint8Array(count * 4);
  const cells = new Uint16Array(VEG_CELLS * VEG_CELLS);
  const step = size / VEG_Q, half = size / 2;
  let n = 0, cell = 0, left = pack.cells[cellAt];
  for (let k = 0; k < count; k++) {
    while (left === 0 && cell < cells.length - 1) left = pack.cells[cellAt + ++cell];
    left--;
    const i = start + k;
    const a = pack.a[i], b = pack.b[i];
    const qx = pack.x[i], qy = pack.y[i];
    const h = vegPlantHash(qx, qy, key);
    const s = VEG_S0 * Math.pow(VEG_SSTEP, a & 31);
    if (density < 1 && (h >>> 8) / 16777216 >= density && s < 1.35) continue;
    const lx = (qx + 0.5) * step - half, ly = (qy + 0.5) * step - half;
    const g = terrain.heightAt(centre[0] + lx, centre[1] + ly);
    const o = n * 4;
    // (a street or small tree is, very rarely, a banana instead: a shrub of the banana's kind, 4.8 to 6.6 m tall)
    // (its own hash: the plant's own bits already set its facing, tone and seed)
    const sp0 = a >> 5, hb = sp0 === 0 || sp0 === 3 ? hash32((h ^ 0x68e31da4) >>> 0) : 1023, banana = (hb & 1023) < BANANA_IN_1024;
    // (`only`: every tree drawn as one model, for the look checks, in its low seven bits; above them its tone + 1, if set)
    const oModel = only & 127, oTone = only >= 128 ? (only >> 7) - 1 : -1;
    const sp = banana ? SHRUB_SP : sp0;
    let tone = oTone >= 0 && sp !== SHRUB_SP ? oTone : b & 7;
    // (a tree: its kind, size and colour dealt (src/veg/dealt.ts: the city's colours), its height the pipeline's, in its
    // model and scale; its tone the one dealt)
    const tree = !banana && sp !== SHRUB_SP;
    const hp = VEG_SPECIES_H[sp] * s * VEG_HT[(b >> 3) & 3];
    inst[o] = lx; inst[o + 1] = g; inst[o + 2] = -ly;
    if (banana || !tree) inst[o + 3] = banana ? 0.21 + 0.08 * (((hb >>> 12) & 255) / 255) : s;
    else if (only >= 0) inst[o + 3] = Math.min(3, hp / vegModelH(oModel)) + oModel * VEG_MODEL_STEP;
    else { inst[o + 3] = vegDealCity(sp, tone, centre[0] + lx, centre[1] + ly, h, hp, s); tone = vegCityTone; }
    prm[o] = h & 255;
    prm[o + 1] = sp | (tone << 3) | ((tree ? 1 : (b >> 3) & 3) << 6);
    // (the trunk's bend, its species' own from a second hash: a coconut palm leans, src/veg/species.ts vegBendOf; a
    // shrub's kind in its place)
    // (a stored kind is one of the first sixteen: the other fourteen are dealt among them by 30 m patch)
    const bits = banana ? SHRUB_BANANA : sp === SHRUB_SP
      ? (pack.kind ? shrubKindDealt(pack.kind[i], hash32((Math.imul(Math.floor((centre[0] + lx) / 30), 73856093) ^ Math.imul(Math.floor((centre[1] + ly) / 30), 19349663) ^ pack.kind[i]) >>> 0) / 4294967296) : shrubKindAt(h, SHRUB_ANY))
      : vegBendAt(sp, h);
    prm[o + 2] = vegThirdByte(sp, b >> 5, bits, h);
    prm[o + 3] = (h >>> 24) & 255;
    cells[cell]++;
    n++;
  }
  if (!n) return null;
  return {
    n, inst: n === count ? inst : inst.slice(0, n * 4), prm: n === count ? prm : prm.slice(0, n * 4), cells, centre,
    genMs: performance.now() - t0,
  };
}

const NO_KINDS = new Uint8Array(0);
/** in a terrain sampler's stead: the ground's height for buildVegChunkRs's places (`heightAt`) */
type Ground = Pick<TerrainSampler, 'heightAt'>;

/**
 * One chunk's plants, made in Rust (wasm/accra-veg plants.rs, src/veg/dealTables.ts): buildVegChunk above to the bit
 * (tools/veg/dealcheck.ts), the generation workers' own since 12 Dec 2026. The Rust deals and packs each plant (0.49 µs
 * a plant in TypeScript); what is left here is the ground under each kept plant, the terrain's own sampler's (0.10 µs a
 * plant: the terrain's code, TypeScript), and the copies out of the module's memory that the transfer takes.
 */
export function buildVegChunkRs(kit: PlantsKit, pack: VegPack, key: number, centre: [number, number], size: number, terrain: Ground, density: number, only = -1): VegChunk | null {
  const t0 = performance.now();
  const e = pack.chunks.get(key);
  if (!e || !e[1]) return null;
  const [start, count, cellAt] = e, end = start + count, p = kit.p;
  const n = p.build(pack.x.subarray(start, end), pack.y.subarray(start, end), pack.a.subarray(start, end), pack.b.subarray(start, end),
    pack.kind ? pack.kind.subarray(start, end) : NO_KINDS, pack.cells.subarray(cellAt, cellAt + VEG_CELLS * VEG_CELLS), key, centre[0], centre[1], size, density, only);
  if (!n) return null;
  const buf = kit.memory.buffer;
  const inst = new Float32Array(buf, p.inst_ptr(), n * 4).slice(), prm = new Uint8Array(buf, p.prm_ptr(), n * 4).slice();
  const cells = new Uint16Array(buf, p.cells_ptr(), VEG_CELLS * VEG_CELLS).slice(), lxy = new Float64Array(buf, p.lxy_ptr(), n * 2);
  for (let i = 0; i < n; i++) inst[i * 4 + 1] = terrain.heightAt(centre[0] + lxy[i * 2], centre[1] + lxy[i * 2 + 1]);
  return { n, inst, prm, cells, centre, genMs: performance.now() - t0 };
}

export function vegTransfer(v: VegChunk | null): ArrayBufferLike[] {
  return v ? [v.inst.buffer, v.prm.buffer, v.cells.buffer, ...(v.beds ? [v.beds.buffer] : [])] : [];
}
