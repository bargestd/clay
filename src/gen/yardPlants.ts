// The yards' plants (Kobina, 14 Dec 2026: ornamental plants, fruit plants and backyard gardens in Accra's compounds),
// the generation workers' side: only the hand-over. The pipeline found where a yard can take planting
// (pipeline/accra_pipeline/yardplants.py, g_i_j.bin); the Rust (wasm/accra-gen yardplants.rs) deals what grows there
// from each house's hash, the preset and the editor's settings, one call a chunk:
//
//   the vegetation job and the collision job   yardMerge: the yard's plants put into the chunk's own records (fruit
//                                              trees, shrubs, potted plants, crops), each on the drawn ground (a pot's
//                                              plant on its soil); drawn, lit, swayed, faded and edited as every plant is
//   the building detail job                    yardProps: the pots and the garden's ridges (src/render/yardPlants.ts)
//   the building detail job, for the bins      yardTaken, yardGardens: the ground the plants take, the gardens
//
// The same inputs give the same plants in every job. Each g_ file is held in the module's memory while its pack tile
// is near (MAX_FILES, the oldest freed).
import init, { YardFile, YardPlants } from '../wasm/pkg/accra_gen.js';
import { fetchContainer } from '../data/container';
import type { ChunkSlice } from '../data/pack';
import type { BuildingEdit } from '../data/worldEdits';
import type { ChunkBuildingEdits } from './worldEdits';
import type { VegChunk } from './vegetation';
import { VEG_TREE_GEO, VEG_TREE_KINDS, VEG_TREE_MODELS, VEG_TREE_PALMS } from '../veg/eden.gen';
import { VEG_CELLS } from '../veg/species';

/** what the editor turns on and off (BuildingEdit.yardKinds bits; wasm yardplants.rs G_*) */
export const YARD_KINDS: readonly { bit: number; label: string }[] = [
  { bit: 0, label: 'Mango' }, { bit: 1, label: 'Orange' }, { bit: 2, label: 'Coconut' }, { bit: 3, label: 'Banana' }, { bit: 4, label: 'Plantain' },
  { bit: 8, label: 'Hibiscus' }, { bit: 9, label: 'Bougainvillea' }, { bit: 10, label: 'Croton' }, { bit: 11, label: 'Ixora, duranta' },
  { bit: 12, label: 'Ti plant, dracaena' }, { bit: 13, label: 'Areca and sago palms' }, { bit: 14, label: 'Snake plant, aloe' }, { bit: 15, label: 'Pots' },
];
export const YARD_ALL = 0xffff;

/** what a preset draws (Quality.yardPlants, yardShrubs, yardPots): 0 none, 1 the trees, 2 and the shrubs and crops,
 *  3 and the pots, their plants and the ridges */
export const yardLevel = (share: number, shrubs: boolean, pots: number): number => (share <= 0 ? 0 : !shrubs ? 1 : pots > 0 ? 3 : 2);

let kit: Promise<{ p: YardPlants; mem: WebAssembly.Memory }> | null = null;
/** the Rust, once a worker (one promise: callers at the same moment share it): the generation kernel's module (loaded
 *  with the fracture kernel on every preset) */
function yardKit(ready: Promise<unknown> | null): Promise<{ p: YardPlants; mem: WebAssembly.Memory }> {
  kit ??= (async () => {
    if (ready) await ready;
    const w = await init();
    const p = new YardPlants();
    p.set_trees(treeTable());
    return { p, mem: w.memory };
  })();
  return kit;
}

/** the trees' models: mango's five sizes, orange's five, the coconut: model id, height at scale 1, crown radius */
function treeTable(): Float32Array {
  const t: number[] = [];
  for (const id of ['mango', 'orange']) {
    const k = VEG_TREE_KINDS.find((x) => x.id === id);
    for (let s = 0; s < 5; s++) {
      const m = k?.models[0]?.[s] ?? -1, g = m >= 0 ? VEG_TREE_GEO[VEG_TREE_MODELS[m].geo] : null;
      t.push(m, g?.height ?? 1, g ? Math.max(g.radii[0], g.radii[2]) : 99);
    }
  }
  const pm = VEG_TREE_PALMS[6], pg = VEG_TREE_GEO[VEG_TREE_MODELS[pm].geo];
  t.push(pm, pg.height, Math.max(pg.radii[0], pg.radii[2]));
  return Float32Array.from(t);
}

const MAX_FILES = 12;
const files = new Map<string, Promise<YardFile | null>>();
/** a pack tile's g_ file (null where the tile has none), made in the module once it is ready (`ready`: the kernel's
 *  loading; a YardFile made before the module is initialised has no memory to copy into) */
function yardFile(url: string, ready: Promise<unknown> | null): Promise<YardFile | null> {
  const hit = files.get(url);
  if (hit) { files.delete(url); files.set(url, hit); return hit; }
  const p = Promise.all([fetchContainer(url), yardKit(ready)]).then(([{ container: c }]) =>
    new YardFile(c.u16('g_b'), c.u8('g_n'), c.u8('g_k'), c.i16('g_q'), c.u8('g_a'), c.u8('g_s')), () => null);
  files.set(url, p);
  while (files.size > MAX_FILES) {
    const k = files.keys().next().value as string, old = files.get(k);
    files.delete(k);
    void old?.then((f) => f?.free());
  }
  return p;
}
/** forget the files (the data was reloaded) */
export function yardFlush(): void {
  for (const p of files.values()) void p.then((f) => f?.free());
  files.clear();
}

/** each building's settings as the Rust reads them, 4 bytes a building of the slice; empty with none */
/** what the kit last dealt (its plants, props, taken ground and gardens stay until the next deal) */
let last: { f: YardFile; first: number; count: number; key: number; size: number; share: number; level: number; ed: Uint8Array } | null = null;
/** deal a chunk's yards, unless the kit's last deal was this very one (the bdetail job asks three times, for the bins'
 *  ground, the gardens and the pots: one deal serves them; the caller reads the results before its next await, so no
 *  other job's deal comes between). Returns the plants' count */
function dealOnce(p: YardPlants, f: YardFile, j: YardJob, level: number): number {
  const ed = packEdits(j.slice, j.ed);
  if (isLast(f, j, level, ed)) return p.plants_len();
  last = { f, first: j.slice.first, count: j.slice.count, key: j.key, size: j.size, share: j.share, level, ed };
  return p.deal(f, j.slice.first, j.slice.first + j.slice.count, j.key, j.size, j.share, level, ed);
}

function isLast(f: YardFile, j: YardJob, level: number, ed: Uint8Array): boolean {
  const l = last;
  return !!l && l.f === f && l.first === j.slice.first && l.count === j.slice.count && l.key === j.key && l.size === j.size
    && l.share === j.share && l.level === level && l.ed.length === ed.length && l.ed.every((v, i) => v === ed[i]);
}

/** forget the last deal (the cost driver, tools/looks/yardplantsprof.mjs, times a deal each call) */
export function yardForget(): void { last = null; }

function packEdits(s: ChunkSlice, ed: ChunkBuildingEdits | null | undefined): Uint8Array {
  if (!ed || !ed.edited.size) return EMPTY;
  const out = new Uint8Array(s.count * 4);
  for (let i = 0; i < s.count; i++) {
    const b = s.first + i, e: BuildingEdit | undefined = ed.raw.get(b);
    let fl = 0;
    if (ed.skip.has(b) || ed.moved.has(b) || ed.shaped.has(b)) fl |= 16;
    if (e?.yardPlants !== undefined || e?.yardKinds !== undefined) fl |= 1 | (e.yardPlants !== false ? 2 : 0);
    if (e?.yardGarden !== undefined) fl |= 4 | (e.yardGarden ? 8 : 0);
    const k = e?.yardKinds ?? YARD_ALL;
    out[i * 4] = fl;
    out[i * 4 + 1] = e?.yardDensity !== undefined ? Math.max(0, Math.min(254, Math.round(e.yardDensity * 127))) : 255;
    out[i * 4 + 2] = k & 255;
    out[i * 4 + 3] = (k >> 8) & 255;
  }
  return out;
}
const EMPTY = new Uint8Array(0);

export interface YardJob {
  /** the g_ file's URL for the chunk's pack tile */
  url: string;
  slice: ChunkSlice;
  /** ci * 4096 + cj */
  key: number;
  centre: [number, number];
  size: number;
  share: number;
  level: number;
  ed: ChunkBuildingEdits | null | undefined;
  /** the kernel's loading (the fracture kernel's promise) */
  ready: Promise<unknown> | null;
}

/** the ground as drawn (src/gen/terrainSampler.ts drawnAt) */
type Ground = { drawnAt(x: number, y: number): number };

/** the chunk's plants with its yards' put in (the chunk's own as they were where nothing is dealt) */
export async function yardMerge(v: VegChunk | null, j: YardJob, ground: Ground): Promise<VegChunk | null> {
  if (j.level <= 0 || j.share <= 0) return v;
  const f = await yardFile(j.url, j.ready);
  if (!f) return v;
  const t0 = performance.now();
  const { p, mem } = await yardKit(j.ready);
  const n = dealOnce(p, f, j, j.level);
  if (!n) return v;
  const m = p.merge(v?.inst ?? F0, v?.prm ?? U0, v?.cells ?? C0);
  const inst = new Float32Array(mem.buffer, p.m_inst_ptr(), m * 4).slice();
  const prm = new Uint8Array(mem.buffer, p.m_prm_ptr(), m * 4).slice();
  const cells = new Uint16Array(mem.buffer, p.m_cells_ptr(), VEG_CELLS * VEG_CELLS).slice();
  const added = new Uint32Array(mem.buffer, p.added_ptr(), p.added_len());
  const [cx, cy] = j.centre;
  // (the yard's records keep their foot above the ground in inst[1]: the drawn ground under each added)
  for (let i = 0; i < added.length; i++) {
    const o = added[i] * 4;
    inst[o + 1] += ground.drawnAt(cx + inst[o], cy - inst[o + 2]);
  }
  return { n: m, inst, prm, cells, centre: v?.centre ?? j.centre, genMs: (v?.genMs ?? 0) + performance.now() - t0 };
}
const F0 = new Float32Array(0), U0 = new Uint8Array(0), C0 = new Uint16Array(0);

/** floats a prop record (wasm yardplants.rs PROP_REC): x, y from the chunk centre, foot (m, the drawn ground's height
 *  added here), heading, model, variant, scale, length */
export const YARD_PROP = 8;
/** the chunk's pots and ridges, each standing on the drawn ground, packed to draw (null: none) */
export async function yardProps(j: YardJob, ground: Ground): Promise<Float32Array | null> {
  if (j.level < 3 || j.share <= 0) return null;
  const f = await yardFile(j.url, j.ready);
  if (!f) return null;
  const { p, mem } = await yardKit(j.ready);
  dealOnce(p, f, j, j.level);
  const n = p.props_len();
  if (!n) return null;
  // (the drawn ground at the points the Rust asks (each record's, and along each ridge), then the records ready to
  // draw: src/render/yardPlants.ts)
  const [cx, cy] = j.centre;
  const k = p.foot_points(cx, cy);
  const pts = new Float32Array(mem.buffer, p.foot_ptr(), k * 2), feet = new Float32Array(k);
  for (let i = 0; i < k; i++) feet[i] = ground.drawnAt(pts[i * 2], pts[i * 2 + 1]);
  const m = p.pack_props(feet, cx, cy);
  return m ? new Float32Array(mem.buffer, p.packed_ptr(), m * YARD_PACKED).slice() : null;
}
/** floats a packed prop (wasm yardplants.rs pack_props): model, linear r, g, b, a 4x4 matrix */
export const YARD_PACKED = 20;

/** floats a garden (wasm yardplants.rs GARDEN_REC): x, y (from the chunk centre, m), half long, half short, heading
 *  (256 steps a turn clockwise from north), kind (0 ridged beds, 1 a flat plot), 0 */
export const YARD_GARDEN = 7;
/** the planted gardens of a chunk, for what else stands in a yard (the waste bins keep off them; null: none). Whatever the preset draws of them, the same
 *  rectangles at the same `share` (pass the preset's Quality.yardPlants, level 1 or more) */
export async function yardGardens(j: YardJob): Promise<Float32Array | null> {
  if (j.share <= 0) return null;
  const f = await yardFile(j.url, j.ready);
  if (!f) return null;
  const { p, mem } = await yardKit(j.ready);
  // (the last full deal's gardens where it was this chunk's (the bdetail job's), else the gardens alone, which leaves
  // no full deal behind)
  const level = Math.max(1, j.level), ed = packEdits(j.slice, j.ed);
  let n: number;
  if (isLast(f, j, level, ed)) n = p.gardens_len();
  else { last = null; n = p.deal_gardens(f, j.slice.first, j.slice.first + j.slice.count, j.key, j.size, j.share, ed); }
  return n ? new Float32Array(mem.buffer, p.gardens_ptr(), n * YARD_GARDEN).slice() : null;
}

/** floats a taken circle (wasm yardplants.rs taken): x, y (from the chunk centre, m), radius (m) */
export const YARD_TAKEN = 3;
/** the ground the yards' plants and pots of a chunk's buildings stand on, for what else is put in a yard (the waste
 *  bins, src/gen/wasteBins.ts): a circle each, as the preset deals them (the same `share` and `level` as the plants'
 *  jobs: yardJob in the gen worker). Null with none. The gardens are apart: yardGardens */
export async function yardTaken(j: YardJob): Promise<Float32Array | null> {
  if (j.level <= 0 || j.share <= 0) return null;
  const f = await yardFile(j.url, j.ready);
  if (!f) return null;
  const { p, mem } = await yardKit(j.ready);
  dealOnce(p, f, j, j.level);
  const n = p.taken_len();
  return n ? new Float32Array(mem.buffer, p.taken_ptr(), n * YARD_TAKEN).slice() : null;
}
