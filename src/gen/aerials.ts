// The TV aerials' placement, the generation worker's glue to the Rust (wasm/accra-aerials place.rs, Kobina 13 Dec
// 2026: what computes is Rust). src/gen/buildingDetail.ts hands over each building's outline and plan as its loop
// meets it (`add`: copies into the batch's arrays, nothing else), then `place` once a chunk: one call, its records (Props
// format, type 40: src/render/aerials.ts draws them) appended to the chunk's detail.
//
// On with Quality.aerials > 0 (the worker's init: setAerials). Off: nothing loaded, and the building detail keeps the
// props' plain dish on a few flat roofs as before.
import init, { place } from '../wasm/aerials/accra_aerials.js';
import type { RGB } from './palettes';
import { RK, ST, planRoofParts, type RoofParts } from './typology';

/** the props' id of an aerial (src/render/props.ts PROP.aerial; wasm place.rs TYPE) */
export const AERIAL = 40;
/** floats a building in the batch's params (place.rs P) */
const P = 18;

let on = false;
let loading: Promise<boolean> | null = null;
let ready = false;

/** at the worker's init: on (Quality.aerials > 0) loads the module once */
export function setAerials(want: boolean): void {
  on = want;
  if (want) loading ??= init().then(() => (ready = true), (e: unknown) => { console.error('aerials', e); return false; });
}
/** whether the chunk's detail places aerials now (wait for `aerialsLoading` first) */
export const aerialsOn = (): boolean => on && ready;
/** the module's load, for the chunk job to wait on (null: off) */
export const aerialsLoading = (): Promise<boolean> | null => (on ? loading : null);

/** a chunk's buildings for the placement, filled as buildingDetail's loop goes (grown as needed, kept between chunks) */
export class AerialBatch {
  rings = new Float32Array(4096);
  lens = new Uint16Array(256);
  params = new Float32Array(256 * P);
  seeds = new Uint32Array(256);
  party = new Uint32Array(256);
  /** what already stands on each building's slab (x, y, radius), the dishes kept clear of it: `avoid` */
  obst = new Float32Array(3 * 1024);
  olen = new Uint16Array(256);
  n = 0;
  private nv = 0;
  private no = 0;

  reset(): void { this.n = 0; this.nv = 0; this.no = 0; }

  /** a building: its outline (world x, y pairs, `nv` of them), and its plan. `parts`: its pitched roof's parts (typology.ts
   *  PF bits: a fascia, a gutter); `glass`: curtain walls; `dish`: the editor's count (-1 by the rates), `yagi` (-1 by the
   *  rates, 0 none, 1 one), `yaw` and `tilt` the editor's dish turn and tilt (deg; undefined at random); `kern`: drawn
   *  from an authored spec (it gets none) */
  add(ring: Float64Array, nv: number, typ: number, ctx: number, style: number, yEave: number, g: number, pitch: number, maxRise: number,
    parapet: number, floors: number, overhang: number, area: number, seed: number, party: number, parts: number, glass: boolean,
    dish = -1, yagi = -1, yaw?: number, tilt?: number, kern = false): void {
    if (this.n === this.lens.length) {
      const k = this.n * 2;
      this.lens = grow(this.lens, k); this.seeds = grow(this.seeds, k); this.party = grow(this.party, k); this.params = grow(this.params, k * P);
      this.olen = grow(this.olen, k);
    }
    if ((this.nv + nv) * 2 > this.rings.length) this.rings = grow(this.rings, Math.max(this.rings.length * 2, (this.nv + nv) * 2));
    this.rings.set(ring.subarray(0, nv * 2), this.nv * 2);
    this.nv += nv;
    const i = this.n++, o = i * P, p = this.params;
    this.lens[i] = nv;
    this.olen[i] = 0;
    p[o] = typ; p[o + 1] = ctx; p[o + 2] = style; p[o + 3] = yEave; p[o + 4] = g; p[o + 5] = pitch; p[o + 6] = maxRise;
    p[o + 7] = parapet; p[o + 8] = floors; p[o + 9] = overhang; p[o + 10] = area; p[o + 11] = dish; p[o + 12] = yagi; p[o + 13] = kern ? 1 : 0;
    p[o + 14] = parts; p[o + 15] = glass ? 1 : 0; p[o + 16] = yaw ?? -999; p[o + 17] = tilt ?? -1;
    this.seeds[i] = seed >>> 0;
    this.party[i] = party >>> 0;
  }

  /** the last building added: the props buildingDetail put on its slab since `from` (its records, six floats each, in
   *  `a` up to `to`), as spots no post, slab Yagi or mesh dish may take (radii by kind: SLAB_CLEAR) */
  avoid(a: Float32Array, from: number, to: number): void {
    if (!this.n) return;
    for (let o = from; o + 6 <= to; o += 6) {
      // (the big stair room, variant 1, is half as wide again: props.ts)
      const r = a[o] === 21 && a[o + 5] === 1 ? 3.4 : SLAB_CLEAR[a[o]];
      if (!r) continue;
      if ((this.no + 1) * 3 > this.obst.length) this.obst = grow(this.obst, this.obst.length * 2);
      this.obst[this.no * 3] = a[o + 1]; this.obst[this.no * 3 + 1] = a[o + 2]; this.obst[this.no * 3 + 2] = r;
      this.no++;
      this.olen[this.n - 1]++;
    }
  }

  /** the batch's aerials, `push` called for each (type, x, y, z, heading, variant) */
  place(push: (type: number, x: number, y: number, z: number, head: number, variant: number) => void): void {
    if (!this.n || !ready) return;
    const r = place(this.rings.subarray(0, this.nv * 2), this.lens.subarray(0, this.n), this.params.subarray(0, this.n * P),
      this.seeds.subarray(0, this.n), this.party.subarray(0, this.n), this.obst.subarray(0, this.no * 3), this.olen.subarray(0, this.n), 1);
    for (let k = 0; k < r.length; k += 6) push(r[k], r[k + 1], r[k + 2], r[k + 3], r[k + 4], r[k + 5]);
  }
}

const partsTmp: RoofParts = { flags: 0, fascia: [0, 0, 0] };
/** a building's pitched roof's parts as the roof parts kernel gets them (buildingsM5.ts: typology.ts planRoofParts, only
 *  for a roof with a kind): a dish goes on its fascia where it has one and no gutter */
export function aerialParts(bp: { typ: number; ctx: number; seed: number; area: number; hgt: number; roofK: number; roofC: RGB; roof: { style: number } }): number {
  if (bp.roof.style === ST.flat || bp.roof.style >= ST.secret || !bp.roofK || (bp.roofK & 15) === RK.thatch) return 0;
  return planRoofParts(partsTmp, bp.typ, bp.ctx, bp.roofC, bp.seed, bp.area, bp.hgt, 0).flags;
}

/** the room a slab prop of buildingDetail.ts's BPROP takes (m, its footprint's half diagonal and a hand): a roof tank
 *  (to about 1500 L), a stair room (2.9 by 3.3 m with its slab, props.ts stairBulkhead), a roof AC unit, a solar heater
 *  or panel */
const SLAB_CLEAR: Record<number, number> = { 20: 0.85, 21: 2.4, 22: 0.9, 23: 1.3, 24: 1.3 };

/** the walls no dish is bracketed to: the shared ones (the pack's party bits by edge) and the front door's, where a
 *  porch or a canopy may stand (`front`: its edge, 255 none) */
export function aerialWalls(party: number, front: number): number {
  return (front < 32 ? (party | (1 << front)) : party) >>> 0;
}

function grow<T extends Float32Array | Uint16Array | Uint32Array>(a: T, n: number): T {
  const b = new (a.constructor as new (n: number) => T)(n);
  b.set(a);
  return b;
}
