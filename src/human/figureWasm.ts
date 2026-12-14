// Adam's figure in Rust (wasm/accra-figure; Kobina, 13 Dec 2026: "if anthing can be come rust/wasm it must become
// rust/wasm"): the computing loops of figure.ts, skin.ts, baseLayer.ts and layerForm.ts ported bit for bit. This is the
// thin glue: the module loaded once a page or worker (loadFigure; until it is in, and under `?figure=ts`, the
// TypeScript runs, the same answer to the bit), and the calls that need more than one crossing (the body worker's
// makeForm over a FormKernel kept a person, the far level's normals over views).
import init, { initSync, FarNormals, FormKernel } from '../wasm/figure/accra_figure.js';
import { HUMAN_WASM_URL } from './simdPick';
import * as F from '../wasm/figure/accra_figure.js';
import { BODY_LEVELS, type BodyLevel } from './hair/lod';
import type { LevelTopology } from './protocol';
import type { PoseFinishWasm } from './finishWasm';

type Kernel = typeof F;
let mod: Kernel | null = null;
let memory: WebAssembly.Memory | null = null;
let loading: Promise<void> | null = null;
/** `?figure=ts`: the TypeScript everywhere (the A/B's), the kernel loaded or not */
let inTs = false;

/** the kernel loaded (once a page or worker; `module` its bytes or compiled module where fetching will not do: Node,
 *  a worker handed it). A failure leaves the TypeScript running, told once */
export function loadFigure(module?: BufferSource | WebAssembly.Module): Promise<void> {
  if (mod) return Promise.resolve();
  return (loading ??= (async () => {
    try {
      const out = module ? initSync({ module }) : await init();
      memory = out.memory;
      mod = F;
    } catch (e) {
      console.warn('accra-figure: the TypeScript runs', e);
    }
  })());
}
/** the TypeScript on (the A/B's `?figure=ts`) or off */
export function figureInTs(on: boolean): void { inTs = on; }
export function figureTs(): boolean { return inTs; }
/** the kernel, when it is in and the TypeScript is not asked for */
export function figureRs(): Kernel | null { return inTs ? null : mod; }

/** a level's number (hair/lod.ts BODY_LEVELS' order: accra-figure form.rs reads 3 middle, 4 far) */
export const levelNo = (l: BodyLevel): number => BODY_LEVELS.indexOf(l);
/** a level's groups flat for the kernel (first, count, part a group) */
export function groupsFlat(g: LevelTopology['groups']): Int32Array {
  const o = new Int32Array(3 * g.length);
  g.forEach((x, i) => { o[3 * i] = x.first; o[3 * i + 1] = x.count; o[3 * i + 2] = x.part; });
  return o;
}

/** a far level's own normals (figure.ts farNormals), kept packed in the kernel: the positions' runs copied in, the
 *  normals' out (a few hundred vertices: far is 217 of the body's 21,049); the other floats of `n` are never written
 *  (0, as the TypeScript's fill leaves them: only farNormals writes the far level's own normals) */
export class FarNormalsRs {
  private readonly k: FarNormals;
  /** start, count, packed start a run (floats) */
  private readonly runs: Uint32Array;
  private p: Float32Array | null = null;
  private n: Float32Array | null = null;
  constructor(readonly ix: Uint32Array, readonly vertices: number) {
    this.k = new FarNormals(ix, vertices);
    this.runs = this.k.runs();
  }
  make(p: Float32Array, n: Float32Array): void {
    const buf = memory!.buffer;
    if (!this.p || this.p.buffer !== buf) {
      this.p = new Float32Array(buf, this.k.p_ptr(), this.k.len());
      this.n = new Float32Array(buf, this.k.n_ptr(), this.k.len());
    }
    const r = this.runs, pv = this.p, nv = this.n!;
    for (let i = 0; i < r.length; i += 3) pv.set(p.subarray(r[i], r[i] + r[i + 1]), r[i + 2]);
    // (make allocates nothing: the views stay good)
    this.k.make();
    for (let i = 0; i < r.length; i += 3) n.set(nv.subarray(r[i + 2], r[i + 2] + r[i + 1]), r[i]);
  }
  free(): void { this.k.free(); }
}

/** The base layer's shape on the page (figure.ts shapeBaseLayer) by accra-human's own twin of BaseLayerShape and
 *  shapeOver (finish.rs PoseFinish, the body worker's, bit for bit: not ported again here), the page's instance of
 *  that crate made from the module the kit compiles for its workers (spawn.ts). Kept for a few people at a time (a
 *  finisher holds the skin and the shape's arrays, 1.5 MB a person): the least recently shaped gives its finisher
 *  to the next, its set-up made again (1 ms, cheaper than the TypeScript's own) */
type HumanGlue = { PoseFinish: new (vertices: number, street: number, bones: number) => PoseFinishWasm };
let human: { H: HumanGlue; memory: WebAssembly.Memory } | null = null;
let humanLoading: Promise<void> | null = null;
/** accra-human instanced on the page for the layer's shape (`module` the kit's compiled one; none: fetched). Only the
 *  page calls it: a worker has its own instance of that crate, which this must not replace */
export function loadLayerShapes(module?: WebAssembly.Module): Promise<void> {
  if (human) return Promise.resolve();
  return (humanLoading ??= (async () => {
    try {
      const H = await import('../wasm/human/accra_human.js');
      const out = await H.default({ module_or_path: module ?? HUMAN_WASM_URL });
      human = { H: H as unknown as HumanGlue, memory: out.memory };
    } catch (e) {
      console.warn('accra-human on the page: the layer shaped by the TypeScript', e);
    }
  })());
}
/** what a layer is shaped from (figure.ts's: baseLayer.ts LayerShapeSetup's) */
export interface PageLayer { src: Uint32Array; layer: Uint32Array; field: Float32Array; exposed: Uint8Array; offset: number; outer: readonly number[]; outside: boolean }
interface ShapeSlot { f: PoseFinishWasm; n: number; owner: number; args: object | null; outer: number; offset: number; used: number }
const SHAPE_SLOTS = 4;
const shapeSlots: ShapeSlot[] = [];
let shapeTick = 0;
/** finish()'s bits (finish.rs FINISHED_*) */
const FIN_OUTSIDE = 4, FIN_NAN_SORT = 8;
/** the layer shaped (false: not here, the TypeScript's to do: the crate not in, `?figure=ts`, a set-up it refuses, or
 *  a NaN skin, whose sort V8 may order otherwise). `owner` the person's number, `args` the set-up's object (a new one: a
 *  new layer), `pos`, `nrm` the skin; the shape written into `outPos`, `outNrm` and `outside` over `runs` (the layer's
 *  render vertices' runs, figure.ts layerRunsNow; null: the whole arrays) */
export function shapeLayerRs(owner: number, args: object, L: () => PageLayer, outerLen: number, offset: number, pos: Float32Array, nrm: Float32Array,
  outPos: Float32Array, outNrm: Float32Array, outside: { pos: Float32Array; nrm: Float32Array } | undefined, runs: readonly { start: number; count: number }[] | null): boolean {
  if (inTs || !human) return false;
  const n = pos.length / 3;
  let s = shapeSlots.find((x) => x.owner === owner);
  if (!s && shapeSlots.length < SHAPE_SLOTS) {
    s = { f: new human.H.PoseFinish(n, 0, 0), n, owner, args: null, outer: -1, offset: NaN, used: 0 };
    shapeSlots.push(s);
  }
  if (!s) {
    s = shapeSlots[0];
    for (const x of shapeSlots) if (x.used < s.used) s = x;
    s.owner = owner;
    s.args = null;
  }
  s.used = ++shapeTick;
  if (s.n !== n) { s.f.free(); s.f = new human.H.PoseFinish(n, 0, 0); s.n = n; s.args = null; }
  if (s.args !== args || s.outer !== outerLen || s.offset !== offset) {
    const l = L();
    try {
      s.f.set_layer(l.src, l.layer, n, l.field, l.exposed, offset, Uint32Array.from(l.outer), l.outside);
    } catch {
      s.args = null;
      return false;
    }
    s.args = args; s.outer = outerLen; s.offset = offset;
  }
  const f = s.f;
  let buf = human.memory.buffer;
  new Float32Array(buf, f.position_ptr(), 3 * n).set(pos);
  new Float32Array(buf, f.normal_ptr(), 3 * n).set(nrm);
  const bits = f.finish();
  if (bits & FIN_NAN_SORT) return false;
  buf = human.memory.buffer;
  const k = f.shape_len();
  const take = (from: number, to: Float32Array) => {
    const v = new Float32Array(buf, from, k);
    if (!runs) { to.set(v); return; }
    for (let i = 0; i < runs.length; i++) { const r = runs[i]; to.set(v.subarray(r.start, r.start + r.count), r.start); }
  };
  take(f.shape_pos_ptr(), outPos);
  take(f.shape_nrm_ptr(), outNrm);
  if (outside && bits & FIN_OUTSIDE) { take(f.shape_out_pos_ptr(), outside.pos); take(f.shape_out_nrm_ptr(), outside.nrm); }
  return true;
}
/** a person gone: its finisher kept for the next */
export function shapeLayerDrop(owner: number): void {
  const s = shapeSlots.find((x) => x.owner === owner);
  if (s) { s.owner = -1; s.args = null; s.used = 0; }
}

export { FormKernel };
