// A pose finished in Rust (wasm/accra-human/src/finish.rs, PoseFinish): finish.ts's PoseFinisher ported bit for bit
// (Kobina, 13 Dec 2026: "rust/wasm from TS is very important to me. Migrate all we can"), the same placed shoes' press,
// base layer's shape and bounds, the same answer to the byte. This is its wrapper, the same calls as PoseFinisher
// (set once a set-up, finish a pose): the set-ups flattened into the crate's arrays once, each pose's skin, street and
// bones written into its buffers through views, and what it made read back out (copied: the worker transfers them).
// Not wired in yet (the body worker, worker.ts, still runs finish.ts): the module is the crate's, handed in, so this
// file needs nothing of the built glue's types.
import type { LayerShapeSetup } from './baseLayer';
import type { Finished } from './protocol';
import type { ShoePress } from './wardrobe/shoes/shoe';

/** the crate's PoseFinish, what this reads of it (accra_human.js, built from wasm/accra-human by `npm run wasm -- human`) */
export interface PoseFinishWasm {
  free(): void;
  position_ptr(): number; normal_ptr(): number; street_ptr(): number; bones_ptr(): number;
  set_shoes(feetL: Uint32Array, feetR: Uint32Array, legsL: Uint32Array, legsR: Uint32Array, tri: Uint32Array, full: Float64Array, fromRest: Float32Array, b: Float64Array,
    shaftB: Float64Array, shaftWL: Float32Array, shaftWR: Float32Array, shaftDeepL: Uint8Array, shaftDeepR: Uint8Array, movesL: Float32Array, movesR: Float32Array,
    scale: number, hideL: Float32Array, hideR: Float32Array, boxes: Float64Array, size: Float64Array, insole: Float64Array, innerWidth: Float64Array, innerMid: Float64Array,
    innerTop: Float64Array, back: number, front: number, has: number): void;
  clear_shoes(): void;
  set_layer(src: Uint32Array, layer: Uint32Array, vertices: number, field: Float32Array, exposed: Uint8Array, offset: number, outer: Uint32Array, outside: boolean): void;
  clear_layer(): void;
  finish(): number;
  finish_from(position: number, normal: number, bones: number): number;
  hide_ptr(): number; hide_len(): number;
  shape_len(): number; shape_pos_ptr(): number; shape_nrm_ptr(): number; shape_out_pos_ptr(): number; shape_out_nrm_ptr(): number;
  bounds_ptr(): number;
}
export interface FinishModule { PoseFinish: new (vertices: number, street: number, bones: number) => PoseFinishWasm }

/** finish()'s bits (finish.rs FINISHED_*) */
const SHOES = 1, SHAPE = 2, OUTSIDE = 4;

const f64 = (x: ArrayLike<number>) => Float64Array.from(x, Number);
const cat = (a: ArrayLike<number>, b: ArrayLike<number>) => { const o = new Float64Array(a.length + b.length); o.set(a); o.set(b, a.length); return o; };

export class PoseFinisherWasm {
  /** a 'finish' came: the poses are finished from now on */
  asked = false;
  private shoes: ShoePress | null = null;
  private shoesKey = -1;
  private layer: LayerShapeSetup | null = null;
  private layerKey = -1;
  /** the crate's finisher, made for the pose's sizes (the skin's vertices, the street's and the bones' floats) */
  private f: PoseFinishWasm | null = null;
  private sizes = '';
  /** whether the finisher holds the set-ups given last */
  private shoesIn = false;
  private layerIn = false;

  private readonly mod: FinishModule;
  private readonly memory: () => WebAssembly.Memory;

  /** `mod` the crate's glue (its PoseFinish), `memory` its memory (init()'s answer's) */
  constructor(mod: FinishModule, memory: () => WebAssembly.Memory) {
    this.mod = mod;
    this.memory = memory;
  }

  set(shoes: ShoePress | null, shoesKey: number, layer: LayerShapeSetup | null, layerKey: number): void {
    this.asked = true;
    if (shoes !== this.shoes) this.shoesIn = false;
    this.shoes = shoes;
    this.shoesKey = shoesKey;
    // (the shape made again when its setup is another, as PoseFinisher makes its BaseLayerShape)
    if (layer !== this.layer || layerKey !== this.layerKey) this.layerIn = false;
    this.layer = layer;
    this.layerKey = layerKey;
  }

  /** the finisher for these sizes, with the set-ups given last in it */
  private ready(n: number, street: number, bones: number): PoseFinishWasm {
    const sizes = `${n} ${street} ${bones}`;
    if (!this.f || sizes !== this.sizes) {
      this.f?.free();
      this.f = new this.mod.PoseFinish(n, street, bones);
      this.sizes = sizes;
      this.shoesIn = this.layerIn = false;
    }
    const f = this.f;
    if (!this.shoesIn) { this.sendShoes(f); this.shoesIn = true; }
    if (!this.layerIn) {
      const L = this.layer;
      if (L) f.set_layer(L.src, L.layer, L.vertices, L.field, L.exposed, L.offset, L.outer, L.outside);
      else f.clear_layer();
      this.layerIn = true;
    }
    return f;
  }

  /** the pose's skin (`position`, pressed in place), and what the page draws with it: PoseFinisher.finish's answer */
  finish(position: Float32Array, normal: Float32Array, street: Float32Array, bones: Float32Array): Finished {
    const t0 = performance.now();
    const n = position.length / 3, f = this.ready(n, street.length, bones.length);
    // (the views made after the set-ups, which may have grown the memory; a pose allocates nothing)
    let buf = this.memory().buffer;
    new Float32Array(buf, f.position_ptr(), 3 * n).set(position);
    new Float32Array(buf, f.normal_ptr(), 3 * n).set(normal);
    new Float32Array(buf, f.street_ptr(), street.length).set(street);
    new Float32Array(buf, f.bones_ptr(), bones.length).set(bones);
    const bits = f.finish();
    buf = this.memory().buffer;
    position.set(new Float32Array(buf, f.position_ptr(), 3 * n));
    return this.answer(f, bits, buf, t0);
  }

  /** the same, the pose read where the body's Human left it in the same memory (its posed position, normal and bones'
   *  pointers: nothing copied in); the pressed skin copied out (the worker transfers it), with the answer */
  finishFrom(n: number, position: number, normal: number, bones: number, bonesLen: number, street: Float32Array): { position: Float32Array; finished: Finished } {
    const t0 = performance.now(), f = this.ready(n, street.length, bonesLen);
    new Float32Array(this.memory().buffer, f.street_ptr(), street.length).set(street);
    const bits = f.finish_from(position, normal, bones), buf = this.memory().buffer;
    const out = new Float32Array(buf, f.position_ptr(), 3 * n).slice();
    return { position: out, finished: this.answer(f, bits, buf, t0) };
  }

  /** what the finisher made, read out (copied: the worker transfers them) */
  private answer(f: PoseFinishWasm, bits: number, buf: ArrayBufferLike, t0: number): Finished {
    const shoeHide = bits & SHOES ? new Uint32Array(buf, f.hide_ptr(), f.hide_len()).slice() : null;
    let shape: Finished['shape'] = null;
    if (bits & SHAPE) {
      const k = f.shape_len(), out = (bits & OUTSIDE) !== 0;
      shape = { pos: new Float32Array(buf, f.shape_pos_ptr(), k).slice(), nrm: new Float32Array(buf, f.shape_nrm_ptr(), k).slice(),
        outPos: out ? new Float32Array(buf, f.shape_out_pos_ptr(), k).slice() : null, outNrm: out ? new Float32Array(buf, f.shape_out_nrm_ptr(), k).slice() : null };
    }
    const bounds = new Float64Array(buf, f.bounds_ptr(), 10).slice();
    return { shoes: this.shoes ? this.shoesKey : -1, shoeHide, layer: this.layerKey, shape, bounds, ms: performance.now() - t0 };
  }

  /** the shoes' press flattened into the finisher (finish.rs set_shoes), or none */
  private sendShoes(f: PoseFinishWasm): void {
    const s = this.shoes;
    if (!s) { f.clear_shoes(); return; }
    const sh = s.shaft, m = s.measures, [a, b] = s.sides.map((x) => x.data.hide);
    const none32 = new Float32Array(0), none8 = new Uint8Array(0);
    f.set_shoes(s.feet[0], s.feet[1], s.legs[0], s.legs[1], s.tri, Float64Array.of(s.full.foot[0], s.full.foot[1], s.full.shin[0], s.full.shin[1]), s.fromRest,
      cat(s.B[0], s.B[1]), sh ? cat(sh.B[0], sh.B[1]) : new Float64Array(0), sh?.w[0] ?? none32, sh?.w[1] ?? none32, sh?.deep[0] ?? none8, sh?.deep[1] ?? none8,
      s.moves[0], s.moves[1], s.scale, s.sides[0].hide, s.sides[1].hide, f64([...a.lo, ...a.hi, ...b.lo, ...b.hi]),
      // (a null among the measures is 0 to the maths, as JavaScript's is; back and front null said apart)
      f64(m.size), f64(m.insole), f64(m.innerWidth), f64(m.innerMid), f64(m.innerTop),
      Number(m.back), Number(m.front), (m.back !== null ? 1 : 0) | (m.front !== null ? 2 : 0));
  }

  /** the finisher let go (its wasm memory kept for the next) */
  dispose(): void {
    this.f?.free();
    this.f = null;
  }
}
