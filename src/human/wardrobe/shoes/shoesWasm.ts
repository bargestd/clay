// The placed shoes' maths in Rust (wasm/accra-shoes; Kobina, 13 Dec 2026: "if anthing can be come rust/wasm it must
// become rust/wasm"), the same answers to the bit as shoe.ts and placed.ts (checked over the street-life playground's
// recorded people and poses): this is its glue for placed.ts, which calls it in place of the TypeScript unless the
// page asked for that (?shoes=ts in the playground: shoesInTs). What it hands back is plain arrays and three.js
// objects, as the TypeScript's are; each answer is read through views on the module's memory and copied once.
// - a wearer's ShoeKit: its body measured (bodyOf), its fit stood (stand), its weights (weigh), each pose's maps;
// - a shoe's ShoeModel (one for its wearers: SharedShoe), a level's ShoePair (pairOf), mirrorGeo;
// - the page's press of a pose that did not come pressed: wasm/accra-human's finish.rs itself (compiled into this
//   module as it is), driven by src/human/finishWasm.ts's PoseFinisherWasm as the body workers drive it.
// The rig's street matrices (streetMatrices, withHeel: src/human/rig, src/human/wardrobe/runtime/heel.ts) are the
// caller's: this module is handed their numbers.
import * as THREE from 'three';
import init, { initSync, mirror_geo, PoseFinish, ShoeKit, ShoeModel, ShoePair, type InitOutput, type SyncInitInput } from '../../../wasm/shoes/accra_shoes.js';
import { PoseFinisherWasm } from '../../finishWasm';
import { B } from '../../../npc/pose';
import type { HeelStance } from '../runtime/heel';
import * as S from './shoe';

let wasm: InitOutput | null = null;
let loading: Promise<boolean> | null = null;
let ts = false;

/** the shoes' maths in TypeScript (shoe.ts, placed.ts) and not in Rust, for the A/B (the playground's ?shoes=ts) */
export function shoesInTs(on: boolean): void { ts = on; }
/** whether the Rust is drawn on now (loaded, and not asked off) */
export const shoesWasm = (): boolean => !ts && wasm !== null;

/** the module loaded (once a page); `module`: its bytes or compiled module, where fetching will not do (Node). False:
 *  the TypeScript is used */
export function loadShoes(module?: SyncInitInput): Promise<boolean> {
  if (ts) return Promise.resolve(false);
  if (module && !wasm) wasm = initSync({ module });
  loading ??= wasm ? Promise.resolve(true) : init().then((w) => { wasm = w; return true; }).catch((e: unknown) => { console.warn('accra-shoes: the TypeScript is used', e); return false; });
  return loading;
}
const memory = (): ArrayBuffer => wasm!.memory.buffer as ArrayBuffer;

/** the body's regions the feet and legs are of (BODY_REGIONS' places): foot, toes, shin, left then right */
export type RegionIds = Int32Array;

/** placed.ts bodyOf's maths: the feet and legs found, K0, the frames (the same as the TypeScript's) */
export function bodyWasm(kit: ShoeKit, rest: Float32Array, part: Uint8Array, ids: RegionIds, r48: Float32Array, fromRest: Float32Array, toes: Float32Array):
  { feet: [Uint32Array, Uint32Array]; legs: [Uint32Array, Uint32Array]; K0: [S.M4, S.M4]; frames: [S.FootFrame, S.FootFrame] } {
  kit.body(rest, part, ids, r48, fromRest, S.restStreet(r48), S.stanceRaw(r48, 0, 0), toes);
  const buf = memory(), u32 = (p: number, n: number) => new Uint32Array(buf, p, n).slice();
  const o = new Float64Array(buf, kit.body_ptr(), 60);
  const v3 = (i: number): S.V3 => [o[i], o[i + 1], o[i + 2]];
  const frame = (at: number): S.FootFrame => ({ origin: v3(at), fwd: v3(at + 3), lat: v3(at + 6), length: o[at + 9], floor: o[at + 10], ball: v3(at + 11) });
  return {
    feet: [u32(kit.feet_ptr(0), kit.feet_len(0)), u32(kit.feet_ptr(1), kit.feet_len(1))],
    legs: [u32(kit.legs_ptr(0), kit.legs_len(0)), u32(kit.legs_ptr(1), kit.legs_len(1))],
    K0: [o.slice(0, 16), o.slice(16, 32)],
    frames: [frame(32), frame(46)],
  };
}

/** a shoe's model for the fits (made once a shared shoe) */
export function modelWasm(m: S.ShoeManifest, sides: [S.ShoeMesh, S.ShoeMesh]): ShoeModel {
  const me = m.measures, [a, b] = sides.map((s) => s.data.hide);
  const f64 = (x: ArrayLike<number>) => Float64Array.from(x, Number);
  return new ShoeModel(sides[0].hide, sides[1].hide, f64([...a.lo, ...a.hi, ...b.lo, ...b.hi]), f64(me.size), f64(me.innerWidth), f64(me.innerMid),
    Number(me.back), Number(me.front), (me.back !== null ? 1 : 0) | (me.front !== null ? 2 : 0), sides[0].pos, sides[1].pos);
}

/** what placed.ts stand makes of a fit (Stood's maths) */
export interface StoodMaths { fit: S.ShoeFit; M: [S.M4, S.M4]; K: [S.M4, S.M4]; B: [S.M4, S.M4]; shaft: { B: [S.M4, S.M4]; w: [Float32Array, Float32Array]; deep: [Uint8Array, Uint8Array] } | null; moves: [Float32Array, Float32Array]; scale: number; ankle: [number, number] }

/** placed.ts stand's maths: `kept` the fit at the body's age, `at` the stance it stands the body in (stanceOf) */
export function standWasm(kit: ShoeKit, model: ShoeModel, kept: S.ShoeFit, r48: Float32Array, at: HeelStance): StoodMaths {
  const f = Float64Array.of(kept.size, kept.stretch[0], kept.stretch[1], kept.stretch[2], kept.at[0], kept.at[1], kept.at[2], kept.turn[0], kept.turn[1], kept.turn[2],
    kept.foot.pitch, kept.foot.lift, kept.squeeze, kept.auto ? 1 : 0);
  kit.stand(model, f, S.stanceRaw(r48, at.pitch[0], at.lift));
  const buf = memory(), o = new Float64Array(buf, kit.stand_ptr(), 136), m = (i: number) => o.slice(8 + 16 * i, 24 + 16 * i);
  const kind = o[0];
  // (easeAcross's answer, made as it makes it: the fit itself, or a copy moved across, or moved and widened)
  const fit: S.ShoeFit = kind === 0 ? kept : kind === 1 ? { ...kept, at: [o[1], kept.at[1], kept.at[2]] }
    : { ...kept, at: [o[1], kept.at[1], kept.at[2]], stretch: [o[2], kept.stretch[1], kept.stretch[2]] };
  if (o[7]) console.warn('accra-shoes: an easing sorted a NaN (V8 may order it otherwise)');
  const f32 = (p: number, n: number) => new Float32Array(buf, p, n).slice();
  const shaft = o[6] ? {
    B: [m(6), m(7)] as [S.M4, S.M4],
    w: [f32(kit.shaft_w_ptr(0), kit.shaft_len(0)), f32(kit.shaft_w_ptr(1), kit.shaft_len(1))] as [Float32Array, Float32Array],
    deep: [new Uint8Array(buf, kit.shaft_deep_ptr(0), kit.shaft_len(0)).slice(), new Uint8Array(buf, kit.shaft_deep_ptr(1), kit.shaft_len(1)).slice()] as [Uint8Array, Uint8Array],
  } : null;
  return {
    fit, M: [m(0), m(1)], K: [m(2), m(3)], B: [m(4), m(5)], shaft,
    moves: [f32(kit.moves_ptr(0), kit.moves_len(0)), f32(kit.moves_ptr(1), kit.moves_len(1))], scale: o[3], ankle: [o[4], o[5]],
  };
}

/** placed.ts weigh's maths into `out` (a level's own skinWeight array: 4 a vertex, the left's then the right's) */
export function weighWasm(kit: ShoeKit, l: Float32Array, r: Float32Array, out: Float32Array): void {
  const n = kit.weigh(l, r);
  out.set(new Float32Array(memory(), kit.weights_ptr(), 4 * n));
}

/** placed.ts pairOf: a pair's geometry (the left's vertices then the right's, the triangles a material's together,
 *  four bones a vertex, its bounding sphere as three's computeBoundingSphere makes it) */
export function pairWasm(l: S.ShoeGeo, r: S.ShoeGeo): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  // (the copies are the typed arrays' own: a native copy each, no faster through the module)
  const cat = (a: Float32Array, b: Float32Array): Float32Array => { const o = new Float32Array(a.length + b.length); o.set(a); o.set(b, a.length); return o; };
  geo.setAttribute('position', new THREE.BufferAttribute(cat(l.pos, r.pos), 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(cat(l.nrm, r.nrm), 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(cat(l.uv, r.uv), 2));
  const groups = (gs: S.ShoeGeo['groups']) => { const o = new Uint32Array(3 * gs.length); gs.forEach((g, i) => { o[3 * i] = g.material; o[3 * i + 1] = g.first; o[3 * i + 2] = g.count; }); return o; };
  const p = new ShoePair(l.index, r.index, groups(l.groups), groups(r.groups), l.pos, r.pos);
  try {
    const buf = memory(), len = p.index_len(), at = p.at(), gl = p.groups_len(), sk = p.skin_len();
    const g = new Uint32Array(buf, p.groups_ptr(), gl);
    for (let i = 0; i < gl; i += 3) geo.addGroup(g[i], g[i + 1], g[i + 2]);
    geo.setIndex(new THREE.BufferAttribute(new Uint32Array(buf, p.index_ptr(), Math.min(at, len)).slice(), 1));
    geo.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint16Array(buf, p.bone_ptr(), sk).slice(), 4));
    geo.setAttribute('skinWeight', new THREE.BufferAttribute(new Float32Array(buf, p.weight_ptr(), sk).slice(), 4));
    const s = new Float64Array(buf, p.sphere_ptr(), 4);
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(s[0], s[1], s[2]), s[3]);
  } finally { p.free(); }
  return geo;
}

/** shoe.ts mirrorGeo */
export function mirrorWasm(g: S.ShoeGeo): S.ShoeGeo {
  const pos = g.pos.slice(), nrm = g.nrm.slice(), index = g.index.slice();
  mirror_geo(pos, nrm, index);
  return { pos, nrm, uv: g.uv, index, groups: g.groups };
}

/** A wearer's poses' maps (shoe.ts shoeMaps): the feet's and shins' rows copied into the kit, its maps read through
 *  a view kept (nothing allocated a pose) */
export class PoseMaps {
  private rows: Float32Array | null = null;
  private out: Float64Array | null = null;
  constructor(private readonly kit: ShoeKit) {}
  /** F left, right, W left, right, V left, right (16 each) at 0, 16 … 80; V there when `shaft` (the kit's last stand
   *  bent one). `full` the full rig's feet and shins (-1: not in it) */
  maps(street: Float32Array | null, bones: Float32Array | null, full: { foot: [number, number]; shin: [number, number] }): Float64Array {
    const buf = memory();
    if (!this.rows || this.rows.buffer !== buf) {
      this.rows = new Float32Array(buf, this.kit.rows_ptr(), 48);
      this.out = new Float64Array(buf, this.kit.maps_ptr(), 96);
    }
    if (street) {
      const r = this.rows, f = full.foot, s = full.shin, fb = !!bones && f[0] >= 0 && f[1] >= 0, sb = !!bones && s[0] >= 0 && s[1] >= 0;
      row(r, 0, fb ? bones! : street, 12 * (fb ? f[0] : B.footL));
      row(r, 12, fb ? bones! : street, 12 * (fb ? f[1] : B.footR));
      row(r, 24, sb ? bones! : street, 12 * (sb ? s[0] : B.shinL));
      row(r, 36, sb ? bones! : street, 12 * (sb ? s[1] : B.shinR));
    }
    this.kit.maps(!street);
    return this.out!;
  }
}
/** a 3 × 4 matrix's rows at `o` (a read past the end: undefined, NaN as fromRows reads it) */
function row(r: Float32Array, at: number, src: ArrayLike<number>, o: number): void {
  for (let j = 0; j < 12; j++) r[at + j] = src[o + j];
}

/** the street's 48 bones each the identity, by rows: the rest's maps (shoeMaps with no street: F and G the identity) */
const IDENTITY_ROWS = (() => { const r = new Float32Array(48 * 12); for (let b = 0; b < 48; b++) { r[12 * b] = r[12 * b + 5] = r[12 * b + 10] = 1; } return r; })();
const NO_BONES = new Float32Array(0);
const NOT_FULL = { foot: [-1, -1] as [number, number], shin: [-1, -1] as [number, number] };

/**
 * The page's press of a pose that did not come pressed (shoe.ts shoeMaps + pressFeet: footHide), by accra-human's
 * PoseFinish compiled into this module, through finishWasm.ts's PoseFinisherWasm. Three set-ups, each made when first
 * needed, given the press's data once a version: the full rig's bones (as shoeMaps reads them), the street's alone (no
 * bones: the full rig's places not given), the rest (no street: the street and its maps from the rest the identity,
 * so F = I × I = I exactly and W = I × B as shoeMaps makes them)
 */
export class PagePress {
  private readonly f: Record<'bones' | 'street' | 'rest', { fin: PoseFinisherWasm; d: S.ShoePress | null; key: number } | undefined> = { bones: undefined, street: undefined, rest: undefined };
  /** the pose pressed in `pos` (render vertices), its hide mask; `data` the press's data at `version` (asked for only
   *  when that is new) */
  press(pos: Float32Array, street: Float32Array | null, bones: Float32Array | null, data: () => S.ShoePress, version: number): Uint32Array | null {
    const mode = !street ? 'rest' : bones ? 'bones' : 'street';
    const e = (this.f[mode] ??= { fin: new PoseFinisherWasm({ PoseFinish }, () => wasm!.memory), d: null, key: -1 });
    if (e.key !== version || !e.d) {
      const d = data();
      e.d = mode === 'bones' ? d : mode === 'street' ? { ...d, full: NOT_FULL } : { ...d, full: NOT_FULL, fromRest: IDENTITY_ROWS };
      e.key = version;
      e.fin.set(e.d, version, null, -1);
    }
    // (the normals are not read without a layer: the positions stand in, nothing allocated for them)
    return e.fin.finish(pos, pos, street ?? IDENTITY_ROWS, bones ?? NO_BONES).shoeHide;
  }
  dispose(): void {
    for (const k of ['bones', 'street', 'rest'] as const) { this.f[k]?.fin.dispose(); this.f[k] = undefined; }
  }
}

export { ShoeKit, ShoeModel };
