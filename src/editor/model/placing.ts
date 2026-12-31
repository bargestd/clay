// The texture coordinates a hand-built model's materials have in the game, for the model in hand: the loops are Rust
// (wasm/accra-model place.rs, src/gen/landmark.ts `finish`'s rules); here, which kind each of its materials is.
import type { CarMesh } from '../carMesh';
import { FIN } from '../../gen/landmark';
import { host } from '../host';
import type { Obj } from './doc';
import { modelRs, type OverlayObject } from './glb';
import { lookOf } from './looks';

const MURAL0 = 49, MURALS = 16;
const FLAT = 0, OWN = 1, SLOPE = 2, THATCH = 3;

function kindOf(name: string): number {
  const l = lookOf(name);
  if (l.glass || l.clear) return FLAT;
  if (l.a === FIN.thatch) return THATCH;
  if (l.a === FIN.zinc || l.a === FIN.bamboo) return SLOPE;
  return (l.a >= MURAL0 && l.a < MURAL0 + MURALS) || l.a === FIN.pitch || l.a === FIN.gravel || (l.a > FIN.thatch && l.a !== FIN.ledge) ? OWN : FLAT;
}
const kindsOf = (mats: readonly string[]): Uint8Array => Uint8Array.from(mats, kindOf);

/** an object's vertices moved by (ax, oy, az), or by `lift` a vertex in oy's stead, and their texture coordinates */
export function placed(o: Obj, m: CarMesh, ax: number, az: number, oy: number, lift: Float64Array | null = null): { pos: Float32Array; uv: Float32Array } {
  const kinds = kindsOf(o.mats);
  // (the first thatch on a model brings its scans, as the first thatched model in the city does: src/render/landmarks.ts)
  if (kinds.includes(THATCH)) host().landmarkMats.thatch.want();
  const r = modelRs().place(m.pos, m.nrm, m.pm, m.idx, m.uv, m.uv && o.uvBox ? new Float64Array(o.uvBox) : null, kinds, ax, az, oy, lift);
  try { return { pos: r.take_pos(), uv: r.take_uv() }; } finally { r.free(); }
}

/** the objects to write, with thatched faces that have no texture coordinates given theirs in an object that has some
 *  (where it has none at all, the game makes them) */
export function withThatch(objects: readonly OverlayObject[]): OverlayObject[] {
  return objects.map((o) => {
    const { mesh } = o;
    if (!mesh.uv || !o.uvBox || o.inst) return o;
    const kinds = kindsOf(o.mats);
    if (!kinds.includes(THATCH)) return o;
    const r = modelRs().thatch_uv(mesh.pos, mesh.nrm, mesh.pm, mesh.idx, mesh.uv, new Float64Array(o.uvBox), kinds);
    if (!r) return o;
    try { const uv = r.take_uv(), b = r.take_box(); return { ...o, mesh: { ...mesh, uv }, uvBox: [b[0], b[1], b[2], b[3]] }; } finally { r.free(); }
  });
}
