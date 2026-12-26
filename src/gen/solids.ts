// A chunk's buildings as solids, from this side: the kernel (wasm/accra-gen/src/solids.rs, stations.rs) given the pack's
// columns, the chunk's open buildings (tools/solids/bake.mjs, a file a chunk that has any) and its fuel stations' numbers.
// The same on every preset: nothing here reads Quality (perf-gate contract).
import type { ChunkSlice, DecodedPack } from '../data/pack';
import type { CollideChunk } from '../game/shared';
import { liveryOf } from '../fuel/brands';
import type { Blade, StationRow } from '../fuel/types';
import { ChunkSolids } from '../wasm/pkg/accra_gen.js';
import { kernelMemory } from './roadKernel';
import { SOLID_CHUNKS } from './solids.gen';
import type { TerrainSampler } from './terrainSampler';
import type { ChunkBuildingEdits } from './worldEdits';

const NONE = new Uint8Array(0);

/** a chunk's open buildings' file (null: it has none; the browser's cache keeps it) */
export async function solidsFile(ci: number, cj: number, url: (f: string) => string): Promise<Uint8Array | null> {
  if (!SOLID_CHUNKS.has(`${ci}_${cj}`)) return null;
  const get = () => fetch(url(`solids/${ci}_${cj}.bin`)).then((r) => (r.ok ? r.arrayBuffer() : null)).catch(() => null);
  // (a miss is asked for once more: without the file every outline is pulled up from the ground, and what stands outside
  // an outline is not solid, for as long as the chunk is held)
  const b = (await get()) ?? (await get());
  if (!b) console.warn(`solids ${ci}_${cj}: not loaded, its open buildings are closed`);
  return b && new Uint8Array(b);
}

/** a blade sign's numbers: where it stands and which way it faces, its size, its outline (stations.rs blade) */
const bladeRow = (b: Blade, x: number, y: number, h: number): number[] =>
  [x, y, h, b.w, b.h, b.d, b.foot, ...[b.left, b.top, b.right].flatMap((l) => [l.length, ...l.flat()])];

/** the stations' numbers for stations.rs `lay`, in the order it reads them: only sizes and places, from the row and its
 *  brand's livery as src/gen/fuel/kit.ts reads them */
export function stationRows(list: readonly StationRow[]): Float64Array {
  const out: number[] = [];
  for (const s of list) {
    const lv = liveryOf(s.b, s.id), cn = lv.canopy, il = lv.island, t = lv.totem, [across, per] = s.i ?? [1, 1];
    out.push(s.x, s.y, s.h, s.L, s.D, s.H, across, per, cn.fascia, cn.arch?.rise ?? 0,
      lv.column.w, +!!lv.column.round, +!!il.across, il.len ?? 0, il.h ?? 0.2, il.chamfer ?? 0,
      il.frame?.h ?? 0, il.frame?.w ?? 0, +!!il.one, +!!il.cabinet, +!!il.guards, +!!il.hoops);
    const signs = s.e && lv.signs ? s.e.map(([x, y, h, k]) => bladeRow(k ? lv.signs!.exit : lv.signs!.entry, x, y, h)) : [];
    if (s.t && t.kind === 'blade' && t.blade) { out.push(0); signs.push(bladeRow(t.blade, ...s.t)); }
    else if (s.t) out.push(t.kind === 'slab' ? 1 : 2, ...s.t, t.w, t.d, t.h, t.posts ?? 0, t.panels.reduce((a, p) => a + p.h, 0), t.edge?.w ?? 0);
    else out.push(0);
    out.push(signs.length, ...signs.flat());
  }
  return Float64Array.from(out);
}

/** what the editor changed of a chunk's buildings, for its open ones (solids.rs EDIT); `first`: the slice's first building */
export function editRows(edits: ChunkBuildingEdits | null, first: number): Float64Array {
  const ed: number[] = [];
  if (edits) {
    // (given another outline or other storeys, it is built anew on them: its outline from the ground, as before)
    const anew = (k: number) => { const e = edits.raw.get(k); return edits.shaped.has(k) || !!e?.floors || (!!e?.sh && e.sh !== 1); };
    for (const [k, m] of edits.moved) if (!anew(k)) ed.push(k - first, 1, m.cx, m.cy, m.dx, m.dy, m.turn, m.sx, m.sz);
    for (const k of edits.raw.keys()) if (anew(k)) ed.push(k - first, 0, NaN, NaN, 0, 0, 0, 1, 1);
  }
  return Float64Array.from(ed);
}

let kernel: ChunkSolids | null = null;

/** the chunk's buildings and stations as pieces for the physics. `p`: the pack as the buildings now stand (the editor's
 *  outlines in it); `skip`: pack indices left out; `edits`: what the editor changed; `file`: solidsFile's */
export function buildingSolids(p: DecodedPack | null, s: ChunkSlice | null, centre: [number, number], t: TerrainSampler,
  skip: ReadonlySet<number> | undefined, edits: ChunkBuildingEdits | null, file: Uint8Array | null, stations: readonly StationRow[]): CollideChunk['meshes'] {
  const K = (kernel ??= new ChunkSolids());
  if (K.begin(centre[0], centre[1], file ?? NONE) < 0) console.warn('solids: a file that is not one');
  if (p && s && s.count) {
    const a = s.first, b = a + s.count, r0 = p.ringFirst[a], r1 = b < p.rings.length ? p.ringFirst[b] : p.ringLen.length;
    const v0 = p.ringVert[r0], v1 = r1 < p.ringLen.length ? p.ringVert[r1] : p.verts.length / 2;
    const out = new Uint8Array(s.count);
    if (skip) for (const k of skip) if (k >= a && k < b) out[k - a] = 1;
    K.buildings(t.k, p.quant, p.type.subarray(a, b), p.h.subarray(a, b), p.minh.subarray(a, b), p.rings.subarray(a, b),
      p.ringLen.subarray(r0, r1), p.verts.subarray(v0 * 2, v1 * 2), out, file ? editRows(edits, a) : new Float64Array(0));
  }
  if (stations.length) K.stations(t.k, stationRows(stations));
  const at = K.finish(), M = kernelMemory(), [pa, pn, va, , ia] = new Uint32Array(M, at, 6), P = new Uint32Array(M, pa, pn);
  const meshes: CollideChunk['meshes'] = [];
  for (let k = 0; k < pn; k += 5) meshes.push({ kind: P[k], v: new Float32Array(M, va + 4 * P[k + 1], P[k + 2]).slice(), i: new Uint32Array(M, ia + 4 * P[k + 3], P[k + 4]).slice() });
  return meshes;
}
