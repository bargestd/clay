// The garment view's loops in wasm (wasm/accra-look; Kobina, 13 Dec 2026: "if anthing can be come rust/wasm it must
// become rust/wasm"): the hand-over to and from it, and the switch back to the TypeScript (?look=ts, for the A/B). The
// numbers are the TypeScript's to the bit (tools/human/scale/lookcheck.mjs: the playground's own garments and poses,
// both ways, compared), so a garment drawn before the module is in (the editor's window, before its load) is drawn the
// same by the TypeScript.
//
// What crosses: a pose's positions once a garment, into the page's one scratch through a view (no allocation), and
// back through views: the sphere and the folds' blends (`num`), the wrinkles' squeeze (`out`). A drawn garment's own
// numbers (its folds' rings, its rest's bends, sphere and lowest point, its wrinkles' rest) live in its LookGarment.
// Thin glue only: what is here gathers a garment's fields for the call and reads the answers.
import * as THREE from 'three';
import init, { initSync, LookGarment, block_args_ptr, block_places, inside, num_ptr, out_ptr, pos_ptr, skin8_u16, skin8_u8, skin_ix_ptr, skin_w_ptr, tuck, type InitOutput, type SyncInitInput } from '../../../wasm/look/accra_look.js';
import type { FittedGarment } from '../runtime/fitter';

export { LookGarment };

let wasm: InitOutput | null = null;
let loading: Promise<void> | null = null;
let inTs = false;
/** ?look=ts: the view's loops by the TypeScript, not accra-look (the A/B; set before the first garment is drawn) */
export function lookInTs(on: boolean): void { inTs = on; }
/** the module loaded (once a page; `module` its bytes or compiled module where fetching will not do: Node) */
export function loadLook(module?: SyncInitInput): Promise<void> {
  if (wasm) return Promise.resolve();
  if (module) { wasm = initSync({ module }); return Promise.resolve(); }
  return (loading ??= init().then((w) => { wasm = w; }, (e: unknown) => { console.warn('wardrobe: accra-look did not load (the TypeScript draws the garments)', e); }));
}
/** whether the view's loops are the Rust's now */
export const lookRs = (): boolean => !!wasm && !inTs;

// ---- the views on the module's memory (made again when it grows or the scratch moves)
let mem: ArrayBuffer | null = null;
let num = new Float64Array(0);
let pos = new Float32Array(0);
let posAt = -1;
function memNow(): ArrayBuffer {
  const b = wasm!.memory.buffer;
  if (b !== mem) { mem = b; num = new Float64Array(b, num_ptr(), 16); posAt = -1; }
  return b;
}
/** the numbers the last place gave: the sphere (0 to 3), the folds' blends (from 4), the largest squeeze (13) */
export function lookNum(): Float64Array { memNow(); return num; }
/** the last place's squeeze, 3 a render vertex (`n` floats; a view, good until the next call into the module) */
export function lookOut(n: number): Float32Array { return new Float32Array(memNow(), out_ptr(), n); }

/** place's asks (lib.rs PLACE_*) */
export const PLACE_REST = 1, PLACE_SPHERE = 2, PLACE_FOLDS = 4, PLACE_WRINKLE = 8;
/** a pose placed on garment `k`: `p` its positions (null: its rest, nothing sent), what `ask`s worked out */
export function lookPlace(k: LookGarment, p: Float32Array | null, ask: number): void {
  if (p) {
    const at = pos_ptr(p.length), b = memNow();
    if (at !== posAt || pos.length < p.length) { pos = new Float32Array(b, at, p.length); posAt = at; }
    pos.set(p);
  }
  k.place(p ? p.length : 0, p ? ask : ask | PLACE_REST);
}

/** detail.ts foldRings on garment `k` (its manifest's detail's regions, each one's rings' boxes as the module reads
 *  them), its bends on the rest; the regions */
export function lookFoldRings(k: LookGarment, g: FittedGarment): number {
  const regions = g.manifest.detail?.regions ?? [];
  const layout: number[] = [regions.length], boxes: number[] = [];
  for (const r of regions) {
    layout.push(r.kind === 'hem' ? 1 : 0, r.rings.length);
    for (const ring of r.rings) { layout.push(ring.length); for (const b of ring) boxes.push(b[0], b[1], b[2], b[3]); }
  }
  return k.fold_rings(g.uvs, g.positions, Uint32Array.from(layout), Float64Array.from(boxes));
}

/** recolour.ts blockPlaces (its bodice already checked): the sleeves' ends from the ring places */
export function lookBlockPlaces(g: FittedGarment): Float32Array | null {
  const sl = new Float64Array(8);
  (['L', 'R'] as const).forEach((side, i) => {
    const place = g.places.find((p) => p.name === `sleeve.${side}`) ?? g.places.find((p) => p.name === `cuff.${side}`);
    if (place) sl.set([1, place.centre[0] ?? 0, place.centre[1] ?? 0, place.centre[2] ?? 0], 4 * i);
  });
  const out = block_places(g.positions, g.uvs, sl);
  if (!out.length) return null;
  // (round the body: the page's own Math.atan2, which no Rust matches to the bit, a vertex at a time here, where a call
  // out of wasm a vertex cost more than all the rest)
  const a = new Float64Array(memNow(), block_args_ptr(), out.length >> 1);
  for (let v = 0, n = out.length >> 2; v < n; v++) out[4 * v + 2] = Math.atan2(a[2 * v], a[2 * v + 1]) / Math.PI;
  return out;
}

/** view.ts indexOf's fold of a tucked top's triangles: `index` with them folded (a view, good until the next call) */
export function lookTuck(index: Uint32Array, mask: Uint32Array): Uint32Array {
  const at = tuck(index, mask);
  return new Uint32Array(memNow(), at, index.length);
}
/** view.ts indexOf's inside: the render vertices inside the skin */
export const lookInside = (distance: Float32Array): Uint32Array => inside(distance);

/** gpuSkin.ts skin8Of: the two halves' bones and weights (copies of the module's), or null */
export function lookSkin8(k: number, index: ArrayLike<number>, weight: ArrayLike<number>, slot: Uint8Array): { index: THREE.BufferAttribute; weight: THREE.BufferAttribute; index1: THREE.BufferAttribute; weight1: THREE.BufferAttribute } | null {
  const w = weight instanceof Float32Array ? weight : Float32Array.from(weight);
  const ok = index instanceof Uint8Array ? skin8_u8(k, index, w, slot) : skin8_u16(k, index instanceof Uint16Array ? index : Uint16Array.from(index), w, slot);
  if (!ok) return null;
  const n = Math.trunc(index.length / k), b = memNow(), ix = skin_ix_ptr(), wt = skin_w_ptr();
  const a = (x: Uint8Array | Float32Array) => new THREE.BufferAttribute(x, 4);
  return { index: a(new Uint8Array(b, ix, 4 * n).slice()), weight: a(new Float32Array(b, wt, 4 * n).slice()),
    index1: a(new Uint8Array(b, ix + 4 * n, 4 * n).slice()), weight1: a(new Float32Array(b, wt + 16 * n, 4 * n).slice()) };
}
