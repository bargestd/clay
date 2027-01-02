// The vehicles' packed levels (tools/npc/pack_models.py, carpack.py) made into the arrays the graphics card takes: taken
// apart, their windows apart or their cabin out, their lamps found. The loops are Rust (wasm/accra-cars; TypeScript in
// assets.ts and headlights.ts until 26 Dec 2026, the same bytes: tools/npc/carload.mjs). While street life loads they run in a
// worker of their own (src/workers/cars.worker.ts) and the page does none of it; the car editor, a car at a time, runs
// them on the page (src/editor/vehiclePreview.ts).
//
// Cost (perf-gate): once at load, in that worker, a pass over the vertices and corners of the models the preset draws; the
// page is handed the arrays (moved, not copied). In a frame nothing.
import type { LodRec } from './assets';

type Wasm = typeof import('../wasm/cars/accra_cars.js');
/** the kernel and the memory its answers lie in */
export interface CarKernel { k: InstanceType<Wasm['Level']>; mem: WebAssembly.Memory }

/** what a level's corners are made into (wasm/accra-cars lib.rs): in two; its windows apart and its cabin kept (else the windows stay in the
 *  body and the cabin, which closed glass would hide, is out); an okada, whose few panes (lamp covers) stay where they are;
 *  the corners without the cabin as well (?vehab=1); four bytes a corner whatever it needs */
export const HOW = { split: 1, pane: 2, okada: 4, plain: 8, wide: 16 } as const;

/** a geometry to make: the packed levels it is of, one after another, each with the model slot its vertices carry; the
 *  bytes of a packed vertex (20, or the near levels' 24 with their place on the atlas); what is done to its corners */
export interface CarAsk { file: number; parts: { L: LodRec; slot: number }[]; size: number; how: number }
type Corners = Uint16Array | Uint32Array;
export interface CarArrays {
  pos: Float32Array; nrm: Int8Array; col: Uint8Array;
  /** its normals four numbers a vertex to a fortieth of a degree, where they came so (LodRec.oct): what a mirror shows of half a degree is a kink in every line */
  fine: Int16Array | null;
  /** a vertex's part and its model slot */
  pm: Uint8Array;
  uv: Uint16Array | null;
  /** its corners; its windows' (null: in the body); those without the cabin (HOW.plain; null: not asked) */
  idx: Corners; glass: Corners | null; plain: Corners | null;
  /** eleven numbers: which lamps it has (1 head lamps, 2 tail lamps), then five of each (wasm/accra-cars lamps_ptr) */
  lamps: Float32Array;
}
/** floats a model of `lamps` */
export const LAMPS_F = 11;

/** the car worker's question and answer: the files the levels are in, and the arrays in the order asked */
export interface CarsAsk { files: string[]; asks: CarAsk[]; /** the side of the square dirt and rust are laid by (src/npc/wear.ts), 0: not asked */ wear?: number }
export interface CarsAnswer { sizes: number[]; made: CarArrays[]; wear?: Uint8Array }

/** the kernel on the page (the car editor's) */
export async function carKernel(): Promise<CarKernel> {
  const m = await import('../wasm/cars/accra_cars.js'), { memory } = await m.default();
  return { k: new m.Level(), mem: memory };
}

/** list `i` of the corners made: its own copy; null: it has none */
function corners({ k, mem }: CarKernel, i: number): Corners | null {
  const n = k.corners(i);
  return n ? new (k.wide() ? Uint32Array : Uint16Array)(mem.buffer, k.corners_ptr(i), n).slice() : null;
}

/** the arrays of the levels `parts` of the packed file `buf`, one after another in one geometry */
export function carArrays(c: CarKernel, buf: ArrayBuffer, parts: CarAsk['parts'], size: number, how: number): CarArrays {
  const { k, mem } = c;
  k.start();
  for (const { L, slot } of parts) {
    const ni = L.ni ?? 0, vb = L.nv * size, ib = ni * (L.i32 ? 4 : 2), at = k.room(L.nv, size, ni, !!L.i32);
    const to = new Uint8Array(mem.buffer, at, vb + ib);
    to.set(new Uint8Array(buf, L.v, vb));
    to.set(new Uint8Array(buf, L.i, ib), vb);
    k.add(slot, !!L.oct);
  }
  k.done(how);
  const b = mem.buffer, n = k.vertices();
  return {
    pos: new Float32Array(b, k.pos_ptr(), n * 3).slice(), nrm: new Int8Array(b, k.nrm_ptr(), n * 3).slice(), fine: k.fine() ? new Int16Array(b, k.fine_ptr(), n * 4).slice() : null, col: new Uint8Array(b, k.col_ptr(), n * 4).slice(),
    pm: new Uint8Array(b, k.pm_ptr(), n * 2).slice(), uv: size >= 24 ? new Uint16Array(b, k.uv_ptr(), n * 2).slice() : null,
    idx: corners(c, 0) ?? new Uint16Array(0), glass: corners(c, 1), plain: corners(c, 2), lamps: new Float32Array(b, k.lamps_ptr(), LAMPS_F).slice(),
  };
}

/** a geometry the page holds already (the editor's copy of a car, with its edits): the corners its body's draw keeps (null:
 *  all of them) and its windows' (null: none apart), as `HOW` has it */
export function splitCorners(c: CarKernel, pm: Uint8Array, idx: Uint32Array, pane: boolean, okada: boolean): { keep: Corners | null; glass: Corners | null } {
  c.k.given(pm, idx);
  c.k.done(HOW.split | HOW.wide | (pane ? HOW.pane : 0) | (okada ? HOW.okada : 0));
  return c.k.corners(0) === idx.length ? { keep: null, glass: null } : { keep: corners(c, 0) ?? new Uint32Array(0), glass: corners(c, 1) };
}

/** the buffers of an answer, to be moved and not copied */
export const buffersOf = (a: CarArrays): ArrayBuffer[] => [a.pos, a.nrm, a.fine, a.col, a.pm, a.uv, a.idx, a.glass, a.plain, a.lamps].filter((x) => x !== null).map((x) => x.buffer as ArrayBuffer);
