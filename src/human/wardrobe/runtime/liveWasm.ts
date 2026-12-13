// Adam's live cloth in wasm (wasm/accra-live: live.ts ported bit for bit; Kobina, 13 Dec 2026, "rust/wasm from TS is
// very important to me. Migrate all we can"): LiveOutfit's calls over the crate's kernel, so the cloth worker
// (liveWorker.ts) runs it as it runs live.ts and gets the same numbers to the bit (the ready reply's free points and
// carried vertices, each frame's positions, normals and sleep). Thin glue: the outfit lives in the kernel's memory;
// the page's arrays are copied into buffers kept there (no allocation a pose or a step once they have grown), and a
// frame is read through views on that memory.
//
// One thing live.ts does not do: a garment given its render UVs (`uvs` on its spec) has its wrinkle field worked out
// on each frame (`LiveGarmentWasm.wrinkle`: wrinkleField.ts's numbers, by clothrender.rs's code), for the page to take
// instead of working it out itself (view.ts wrinkleOf).
import init, { initSync, LiveOutfit as Kernel, type InitOutput, type SyncInitInput } from '../../../wasm/live/accra_live.js';
import type { LiveAir, LiveBodyMesh, LiveCloth, LiveSpec } from './live';

let wasm: InitOutput | null = null;
/** the kernel loaded (once a worker); `module`: its bytes or compiled module, where fetching it will not do (Node) */
export async function loadLive(module?: SyncInitInput): Promise<void> {
  if (wasm) return;
  wasm = module ? initSync({ module }) : await init();
}
const memory = (): WebAssembly.Memory => {
  if (!wasm) throw new Error('liveWasm: loadLive() first');
  return wasm.memory;
};
const f32 = (ptr: number, n: number) => new Float32Array(memory().buffer, ptr, n);

/** a garment's spec (live.ts LiveSpec), and its render UVs (2 a vertex) when its wrinkle field is wanted */
export type LiveSpecWasm = LiveSpec & { uvs?: Float32Array | null };

/** a garment of the outfit (LiveGarment's calls the worker and the editor make) */
export class LiveGarmentWasm {
  constructor(private readonly k: Kernel, private readonly i: number) {}
  /** the points simulated */
  get freeCount(): number { return this.k.free_count(this.i); }
  /** frames since anything moved much, the last frame's largest move (m), seconds since anything moved it */
  get quiet(): number { return this.k.quiet(this.i); }
  get moved(): number { return this.k.moved(this.i); }
  get calm(): number { return this.k.calm(this.i); }
  /** the carried points as render vertices (each one's first) */
  carriedRender(): Uint32Array { return this.k.carried(this.i); }
  carriedShare(): number { return this.k.carried_share(this.i); }
  /** the cloth now as render positions and normals: `pos.length` floats each, written whole (as into a new
   *  Float32Array of that length, liveWorker.ts's) */
  render(pos: Float32Array, nrm: Float32Array): void {
    const n = pos.length;
    this.k.render(this.i, n);
    pos.set(f32(this.k.out_pos_ptr(), n));
    nrm.set(f32(this.k.out_nrm_ptr(), Math.min(n, nrm.length)));
  }
  /** after `render`, its wrinkle field on that frame (wrinkleField.ts wrinkleField against wrinkleRest of its fitted
   *  positions, UVs and triangles) into `out`, 3 a render vertex; its UVs' metres a unit back (the rest's uvScale), or
   *  null when its spec gave no UVs */
  wrinkle(out: Float32Array): number | null {
    const s = this.k.wrinkle(this.i);
    if (Number.isNaN(s)) return null;
    out.set(f32(this.k.wrinkle_ptr(), Math.min(out.length, this.k.wrinkle_len())));
    return s;
  }
  /** the last `wrinkle`'s largest squeeze (wrinkleField's answer) */
  get wrinkleMost(): number { return this.k.wrinkle_most(); }
}

/** an outfit's live cloth (live.ts LiveOutfit): its garments (null: one left as fitted), the body they meet */
export class LiveOutfitWasm {
  readonly garments: (LiveGarmentWasm | null)[];
  private readonly k: Kernel;
  private only: number[] = [];

  constructor(specs: (LiveSpecWasm | null)[], body: LiveBodyMesh) {
    const tri = body.tri instanceof Uint32Array ? body.tri : Uint32Array.from(body.tri);
    const k = (this.k = new Kernel(body.pos, body.nrm, tri, body.part ?? undefined));
    for (const s of specs) {
      if (!s) { k.add_none(); continue; }
      const carry = (s.carry?.opening === false ? 1 : 0) | (s.carry?.rest === false ? 2 : 0) | (s.carry?.shoes === false ? 4 : 0);
      k.add_garment(s.positions, s.index, s.rigid, s.support, Number(s.stiffness), typeof s.weight === 'number' ? s.weight : undefined, carry,
        s.shod ?? undefined, s.taped ?? undefined, s.worn ?? undefined, s.pins ?? undefined, s.unpins ?? undefined, s.uvs ?? undefined);
    }
    k.layers();
    this.garments = specs.map((s, i) => (s ? new LiveGarmentWasm(k, i) : null));
  }

  /** the body posed (its topology the same) */
  setBody(pos: Float32Array, nrm: Float32Array): void {
    f32(this.k.buf_a(pos.length), pos.length).set(pos);
    f32(this.k.buf_b(nrm.length), nrm.length).set(nrm);
    this.k.set_body();
  }

  /** each garment's skinned place now (render positions; null: unchanged). Read as Float32Array values (the worker's
   *  are) */
  setGuides(guides: (ArrayLike<number> | null)[]): void {
    const gs = this.garments;
    for (let i = 0; i < gs.length; i++) {
      const q = guides[i];
      if (!gs[i] || !q) continue;
      f32(this.k.buf_a(q.length), q.length).set(q);
      this.k.set_guide(i);
    }
  }

  reset(): void { this.k.reset(); }

  /** each garment's cloth tuned (null: as it is) */
  tune(cloth: (LiveCloth | null)[]): void {
    const gs = this.garments;
    for (let i = 0; i < gs.length; i++) {
      const c = cloth[i];
      if (gs[i] && c) this.k.tune(i, Number(c.stiffness), typeof c.weight === 'number' ? c.weight : undefined);
    }
  }

  /** a frame; `only`: the garments stepped (a worker's share); `t0`..`t1` the share of the move to the last pose */
  step(dt: number, air: LiveAir, only?: readonly number[], t0 = 0, t1 = 1): void {
    const w = air.wind, a = air.accel;
    const has = a !== undefined && a !== null;
    if (only) {
      this.setOnly(only);
      this.k.step_only(dt, w[0], w[1], w[2], air.gust, air.time, has, a?.[0] ?? 0, a?.[1] ?? 0, a?.[2] ?? 0, t0, t1);
    } else this.k.step(dt, w[0], w[1], w[2], air.gust, air.time, has, a?.[0] ?? 0, a?.[1] ?? 0, a?.[2] ?? 0, t0, t1);
  }

  /** nothing (of `only`) has moved for a while */
  asleepOf(only?: readonly number[]): boolean {
    if (!only) return this.k.asleep();
    this.setOnly(only);
    return this.k.asleep_only();
  }
  get asleep(): boolean { return this.asleepOf(); }

  /** the kernel's memory given back */
  dispose(): void { this.k.free(); }

  /** `only` sent when it changes (a worker's is the same each step) */
  private setOnly(only: readonly number[]): void {
    const o = this.only;
    let same = o.length === only.length;
    for (let j = 0; same && j < o.length; j++) same = o[j] === only[j];
    if (same) return;
    this.only = [...only];
    this.k.set_only(Uint32Array.from(only));
  }
}
