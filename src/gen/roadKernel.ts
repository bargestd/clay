// The road chunks' kernel (wasm/accra-gen/src/roads, 20 Dec 2026) from this side: one a worker, its inputs staged in its
// memory, its batches copied out into the mesh being made. What each call does is there; src/gen/roads.ts says what is
// laid where. Only the generation workers hold it, in the module that holds the ground (gen.worker.ts waits for both).
import { RoadKernel, wasm_memory, type GroundMesh, type GroundTerrain } from '../wasm/pkg/accra_gen.js';
import { openDrains } from './lines';

let kernel: RoadKernel | null = null;
export const roadKernel = (): RoadKernel => (kernel ??= new RoadKernel());

export const kernelMemory = (): ArrayBuffer => (wasm_memory() as WebAssembly.Memory).buffer as ArrayBuffer;

type Ring = ArrayLike<number>;
/** what `rings` take staged: how many, how long each is, then their numbers */
const ringsSize = (rings: readonly Ring[]): number => { let n = 1 + rings.length; for (const r of rings) n += r.length; return n; };
function put(a: Float64Array, k: number, rings: readonly Ring[]): number {
  a[k++] = rings.length;
  for (const r of rings) a[k++] = r.length;
  for (const r of rings) { a.set(r, k); k += r.length; }
  return k;
}
let at = 0;
/** the kernel's memory with room for `n` numbers staged from place `at` */
function room(n: number): Float64Array { at = roadKernel().room(n) >>> 3; return new Float64Array(kernelMemory()); }
/** numbers staged for the next call */
export function stage(v: Ring): void { room(v.length).set(v, at); }
/** a surface's rings staged */
export function stageRings(rings: readonly Ring[]): void {
  const a = room(ringsSize(rings));
  put(a, at, rings);
}
/** surfaces staged, each its rings (with `ids`, its number first) */
export function stageAreas(areas: readonly (readonly Ring[])[], ids?: readonly number[]): void {
  let n = 0;
  for (const r of areas) n += ringsSize(r) + (ids ? 1 : 0);
  const a = room(n);
  let k = at;
  areas.forEach((r, i) => { if (ids) a[k++] = ids[i]; k = put(a, k, r); });
}

/** how a surface is laid (mod.rs) */
export const LAY = { high: 1, cut: 2, drop: 4, axes: 8 } as const;

let drainsIn: Float64Array | null = null;
/** the kernel with the open drains as they are now */
function withDrains(): RoadKernel {
  const K = roadKernel(), d = openDrains();
  if (d !== drainsIn) { K.drains(d); drainsIn = d; }
  return K;
}
/** whether any of these points (x, y pairs) is within `r` m of an open drain's opening */
export function overDrain(pts: Ring, r: number): boolean {
  const K = withDrains();
  stage(pts);
  return K.over_drain(pts.length / 2, r);
}
const orNull = (v: number): number | null => (Number.isNaN(v) ? null : v);
/** the floor of an open drain under (x, y), or null: on the ground a chunk's roads lie on, or (no roads) as it is */
export const drainFloor = (g: GroundMesh, x: number, y: number, fine: boolean, high: boolean): number | null => orNull(withDrains().drain_floor(g, x, y, fine, high));
export const drainFloorBare = (g: GroundTerrain, x: number, y: number): number | null => orNull(withDrains().drain_floor_bare(g, x, y));

/** a surface or a kerb's ground as the pockets are looked for (wasm/accra-gen/src/roads/pockets.rs) */
export interface PocketSurf { rings: Float64Array[]; road: boolean; layer: number }
export interface Pocket { rings: Float64Array[]; layer: number }
type Box = readonly [number, number, number, number];
/** The bare ground edited kerbs left in a road, in `box`, clipped to `inside` (what is beyond it is unknown, so open).
 *  `kerbs`: every kerb line as it stands (the stones stand `kerbW` to the right of each); `olds`: where the edited ones
 *  stood */
export function roadPockets(box: Box, inside: Box, surfs: readonly PocketSurf[], kerbs: readonly Float64Array[], olds: readonly Float64Array[], kerbW: number): Pocket[] {
  let n = 10 + ringsSize(kerbs) + ringsSize(olds);
  for (const s of surfs) n += 2 + ringsSize(s.rings);
  const a = room(n);
  a.set(box, at); a.set(inside, at + 4); a[at + 8] = kerbW; a[at + 9] = surfs.length;
  let k = at + 10;
  for (const s of surfs) { a[k++] = s.road ? 1 : 0; a[k++] = s.layer; k = put(a, k, s.rings); }
  put(a, put(a, k, kerbs), olds);
  const K = roadKernel(), m = K.pockets(), o = new Float64Array(kernelMemory(), K.out_ptr(), m);
  const out: Pocket[] = [];
  k = 1;
  for (let i = 0; i < o[0]; i++) {
    const layer = o[k++], lens = Array.from(o.subarray(k + 1, k + 1 + o[k]));
    k += 1 + lens.length;
    out.push({ layer, rings: lens.map((l) => o.slice(k, (k += l))) });
  }
  return out;
}
