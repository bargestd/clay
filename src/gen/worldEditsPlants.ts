// The editor's plant edits on the worker side (runs in the generation workers, with the vegetation's own code): which
// of a chunk's plants are taken out, and which are added (src/data/worldEdits.ts `blocks[...].plants`), applied to the
// chunk the vegetation's builder made (src/gen/vegetation.ts buildVegChunkRs). The edits come with the building edits
// (src/gen/worldEdits.ts setWorldEdits).
//
// The work is Rust's (wasm/accra-veg edits.rs, 18 Dec 2026; the TypeScript it replaced is in tools/veg/editPlantsTs.ts,
// compared byte for byte by tools/veg/editcheck.ts). What is left here: the edits' JSON laid out as numbers, and the
// ground under each added plant (the terrain's own sampler's). An added plant gets its turn, tone jitter and sway from
// its own place in the grid, as every plant does. Placed plants are kept at any density.
import { VEG_MASK_N, type PlantEdit, type PlantLeaves, type VegArea } from '../data/worldEdits';
import { VEG_CELLS } from '../veg/species';
import { LEAF_DEFAULTS, LEAF_FIELDS } from '../veg/fallen';
import type { PlantsKit } from '../veg/dealTables';
import type { RoadData } from '../data/pack';
import type { TerrainSampler } from './terrainSampler';
import type { VegChunk } from './vegetation';
import { blockEditsOf } from './worldEdits';

/** what a block's edits say of its plants */
export interface BlockPlants { removed?: string[]; added?: PlantEdit[]; areas?: VegArea[] }

/** numbers a plant, an area, a row of leaves (edits.rs ADD, AREA, LV), and a bed (BED) */
const ADD = 13, AREA = 15;
export const LEAF_BED = 16;
const MASK_B = (VEG_MASK_N * VEG_MASK_N) / 8;

/** a chunk's road surfaces as the road pack has them (src/data/pack.ts RoadData, the chunk's slice): vertices from the
 *  chunk's centre times `q`, each ring's vertex count, each surface's ring count */
export interface RoadSurfaces { verts: Int32Array; q: number; rings: Uint16Array; surfs: Uint16Array }
/** the chunk's slice of a road pack's surfaces, as views (none copied) */
export function roadSurfaces(rd: RoadData, first: number, count: number, q: number): RoadSurfaces {
  if (!count) return { verts: new Int32Array(0), q, rings: new Uint16Array(0), surfs: new Uint16Array(0) };
  const r0 = rd.rsRingFirst[first], r1 = rd.rsRingFirst[first + count - 1] + rd.rsRings[first + count - 1];
  const v0 = rd.rsRingVert[r0], v1 = rd.rsRingVert[r1 - 1] + rd.rsRingLen[r1 - 1];
  return { verts: rd.rsVerts.subarray(v0 * 2, v1 * 2), q, rings: rd.rsRingLen.subarray(r0, r1), surfs: rd.rsRings.subarray(first, first + count) };
}
/** where the railway keeps the city's plants off: its stations' and platforms' plots (src/rail/laid.ts `clear`) and its tracks (x0, y0, x1, y1 each) */
export interface PlantClear { plots: Float64Array; tracks: Float64Array }
/** `roads` (Quality.leafTrees; undefined when off): the chunk's road surfaces, and every road-side tree not given
 *  leaves of its own (nor none) sheds the default ones (edits.rs default_beds); null, a chunk with no roads */
export function editPlants(kit: PlantsKit, v: VegChunk | null, key: number, centre: [number, number], size: number, terrain: Pick<TerrainSampler, 'heightAt'>, density = 1, roads?: RoadSurfaces | null, clear?: PlantClear | null): VegChunk | null {
  const out = applyPlantEdits(kit, v, blockEditsOf(key >> 12, key & 4095)?.plants, key, centre, size, terrain, density, clear);
  if (!roads || !out) return out;
  // (the edits' own beds are still in the module when they ran; else none)
  if (out === v) kit.e.clear();
  kit.e.road_mask(roads.verts, roads.q, roads.rings, roads.surfs);
  const n = kit.e.default_beds(out.inst, out.prm, DEFAULT_ROW, key);
  if (!n) return out;
  const beds = new Float32Array(kit.memory.buffer, kit.e.beds_ptr(), n * LEAF_BED).slice();
  for (let i = 0; i < beds.length; i += LEAF_BED) beds[i + 2] = out.inst[beds[i + 15] * 4 + 1];
  return { ...out, beds };
}
const DEFAULT_ROW = Float32Array.from([...LEAF_FIELDS.map((f) => LEAF_DEFAULTS[f]), -1]);

export function applyPlantEdits(kit: PlantsKit, v: VegChunk | null, pe: BlockPlants | undefined, key: number, centre: [number, number], size: number, terrain: Pick<TerrainSampler, 'heightAt'>, density = 1, clear?: PlantClear | null): VegChunk | null {
  if (!clear && (!pe || (!pe.removed?.length && !pe.added?.length && !pe.areas?.length))) return v;
  pe ??= {}; if (clear) kit.e.set_clear(clear.plots, clear.tracks);
  const t0 = performance.now();
  const removed = Int32Array.from(pe.removed ?? [], (s) => { const [x, y] = s.split(',').map(Number); return x * 4096 + y; });
  const rows: number[] = [];
  const leaves = (l: PlantLeaves | undefined): number => {
    if (!l) return -1;
    if (l.off) return -2;
    for (const f of LEAF_FIELDS) rows.push(l[f] ?? LEAF_DEFAULTS[f]);
    rows.push(l.leaf ?? -1);
    return rows.length / (LEAF_FIELDS.length + 1) - 1;
  };
  const added = pe.added ?? [], areas = pe.areas ?? [];
  const a = new Float64Array(added.length * ADD), z = new Float64Array(areas.length * AREA), masks = new Uint8Array(areas.length * MASK_B);
  added.forEach((p, i) => a.set([p.x, p.y, p.sp, p.k, p.w ?? 4, p.h ?? 1, p.tone ?? 0, p.bend === undefined ? -1 : Math.max(0, p.bend), p.yaw ?? NaN, p.kind ?? -1, p.id?.includes(',') ? 1 : 0, leaves(p.leaves), p.tree === undefined ? -1 : kit.kinds.indexOf(p.tree)], i * ADD));
  areas.forEach((r, i) => {
    z.set([r.density, r.k[0], r.k[1], r.seed, r.clear ? 1 : 0, leaves(r.leaves), r.mix.length, ...r.mix.slice(0, 8)], i * AREA);
    const s = atob(r.mask);
    for (let k = 0; k < MASK_B; k++) masks[i * MASK_B + k] = s.charCodeAt(k);
  });
  const { p, e, memory } = kit;
  const n = p.edit(e, v?.inst ?? new Float32Array(0), v?.prm ?? new Uint8Array(0), v?.cells ?? new Uint16Array(0), removed, a, z, masks, Float32Array.from(rows), key, centre[0], centre[1], size, density);
  if (!n) return null;
  const buf = memory.buffer;
  const inst = new Float32Array(buf, p.inst_ptr(), n * 4).slice(), prm = new Uint8Array(buf, p.prm_ptr(), n * 4).slice();
  const cells = new Uint16Array(buf, p.cells_ptr(), VEG_CELLS * VEG_CELLS).slice(), add = new Float64Array(buf, e.add_ptr(), e.add_n() * 3);
  for (let i = 0; i < add.length; i += 3) inst[add[i + 2] * 4 + 1] = terrain.heightAt(add[i], add[i + 1]);
  const beds = e.beds_n() ? new Float32Array(buf, e.beds_ptr(), e.beds_n() * LEAF_BED).slice() : undefined;
  if (beds) for (let i = 0; i < beds.length; i += LEAF_BED) beds[i + 2] = inst[beds[i + 15] * 4 + 1];
  return { n, inst, prm, cells, centre, genMs: (v?.genMs ?? 0) + performance.now() - t0, ...(beds && { beds }) };
}
