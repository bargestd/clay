// Adam's hair worker's own code in Rust (wasm/accra-hair; Kobina, 13 Dec 2026: "rust/wasm from TS is very important to
// me. Migrate all we can"), the same answers to the bit (checked over the street-life playground's recorded grows):
// fit.ts SkinIndex and its bind (closestBary, triNormal), grow.ts restOf and onTheSkin, place.ts nearAnchors, and the
// placing: place.ts placeHair with grow.ts placeNow's own part (fit.ts HeadWarp, warpCards, vertexTurns, placeBound,
// RootKeep, restBox, ClothesShell, restCards; hat.ts hatOverHair). This is its wrapper, with the same calls as the
// TypeScript it stands for: a SkinIndexWasm is made as a SkinIndex is and binds as it does; restOf and bindOnSkin are
// grow.ts's restOf and strandsOf's bind + onTheSkin in one call; nearAnchorsWasm is nearAnchors; a PlacingWasm is a
// person's placing (grow.ts keepGrown, takePlace, placeNow), what it keeps between placings kept in the module; a
// GrowKitWasm is grow.ts's own loops (init's toHead and ringsOf, overRoots, grow's softening, trimAtSlits, scalpHash). Each
// answer is read through views on the module's memory and copied into new arrays (the worker transfers them). His hair
// system (src/hair/vendor) is not here: it stays his TypeScript.
// grow.ts uses it (an init with `ts` keeps fit.ts, the playground's ?hair=ts): the module is the crate's, handed in once
// (useHairWasm), so this file needs nothing of the built glue's types.
import { UNDER_HAIR, type Binding, type CardRest } from './fit';
import type { HairHeadJson } from './head';
import type { PlaceCtx } from './place';
import type { Grown, GrownCards, GrownStrands, HairPlaced, PlacedSet, PlaceRequest } from './protocol';

/** the crate's HairSkin, what this reads of it (accra_hair.js, built from wasm/accra-hair) */
export interface HairSkinWasm {
  free(): void;
  bind(roots: Float32Array, reach: number, scale: number, ox: number, oy: number, oz: number): number;
  on_the_skin(rnd: Float32Array, facial: boolean): void;
  rest(pos: Float32Array, reach: number, scale: number, ox: number, oy: number, oz: number): number;
  count(): number;
  tri_ptr(): number; bary_ptr(): number; lift_ptr(): number; vertex_ptr(): number; rest_vertex_ptr(): number;
}
/** the crate's HairNear */
export interface HairNearWasm {
  free(): void;
  near(pos: Float32Array): boolean;
  at_ptr(): number; w_ptr(): number;
}
/** the crate's HairPlaceCtx (place.ts PlaceCtx, given once a worker) */
export interface HairPlaceCtxWasm { free(): void }
/** the crate's HairPlacing: a person's placing */
export interface HairPlacingWasm {
  free(): void;
  keep_begin(): void;
  keep_set(kind: number, count: number, bindCount: number, tri: Uint32Array, bary: Float32Array, lift: Float32Array, vertex: Uint32Array, rnd: Float32Array): void;
  keep_cards(pos: Float32Array, nrm: Int8Array, tan: Int8Array): void;
  keep_rest(vertex: Uint32Array, bindCount: number, tri: Uint32Array, bary: Float32Array, lift: Float32Array, bvertex: Uint32Array): void;
  set_pos(pos: Float32Array): void;
  garments_clear(): void;
  garment_add(positions: Float32Array, index: Uint32Array, tucked: Uint32Array, hasTucked: boolean, push: number): void;
  hat_set(head: Float64Array, radius: Float32Array, rim: Float32Array): void;
  hat_clear(): void;
  place(ctx: HairPlaceCtxWasm): boolean;
  sets(): number; set_kind(i: number): number; set_count(i: number): number; root_ptr(i: number): number; rot_ptr(i: number): number;
  has_cards(): boolean; cards_n(): number; cards_pos_ptr(): number; cards_nrm_ptr(): number; cards_tan_ptr(): number;
  res_ptr(): number;
}
export interface HairModule {
  HairSkin: new (pos: Float32Array, tri: Uint32Array, minY: number) => HairSkinWasm;
  HairNear: new (anchorAt: Float32Array, anchorIds: Uint32Array, renderOf: Uint32Array, anchorHead: number) => HairNearWasm;
  HairPlaceCtx: new (scale: number, ox: number, oy: number, oz: number, basePos: Float32Array, renderOf: Uint32Array, anchorIds: Uint32Array, anchorSrc: Float32Array,
    anchorHead: number, baseTri: Uint32Array, vtAt: Uint32Array, vtTri: Uint32Array) => HairPlaceCtxWasm;
  HairPlacing: new () => HairPlacingWasm;
  HairGrowKit: new (pos: Float32Array, n: number, tri: Uint32Array, scale: number, ox: number, oy: number, oz: number) => HairGrowKitWasm;
  hair_trim_at_slits(count: number, rnd: Float32Array, root: Float32Array, comb: Float32Array, len: Float32Array, slits: Float64Array): void;
  HairSlim: new () => HairSlimWasm;
}
/** the crate's HairSlim (slim.rs: a grown head cut to what its level may cost) */
export interface HairSlimWasm {
  cards(pos: Float32Array, nrm: Int8Array, index: Uint32Array, most: number): number;
  strands(rnd: Float32Array, map: Float32Array, caps: Uint32Array, drawn: Uint8Array, wider: number): Float32Array;
  gather(src: Uint8Array, size: number): void;
  out_ptr(): number; kept(): number; cards_had(): number; cards_kept(): number; index_ptr(): number; index_len(): number; pos_ptr(): number;
}
/** the crate's HairGrowKit */
export interface HairGrowKitWasm {
  free(): void;
  hp_ptr(): number; hp_len(): number;
  smooth(edit: Float32Array): void;
  hash_begin(): void; hash(face: Uint8Array): void; hash_a(): number; hash_b(): number;
  over_roots(tri: Uint32Array, data: Float32Array, start: Uint32Array, perTri: Uint16Array, over: number): void;
  roots_n(): number; roots_tri_ptr(): number; roots_data_ptr(): number; roots_start_ptr(): number; roots_per_tri_ptr(): number; roots_drop(): void;
}

let H: { mod: HairModule; memory: () => WebAssembly.Memory } | null = null;
/** the crate's glue (its classes) and its memory (init()'s answer's), once a worker, before any of the below */
export function useHairWasm(mod: HairModule, memory: () => WebAssembly.Memory): void {
  H = { mod, memory };
}
function hw(): { mod: HairModule; memory: () => WebAssembly.Memory } {
  if (!H) throw new Error('fitWasm: useHairWasm was not called');
  return H;
}

const NO_RND = new Float32Array(0);

/** fit.ts SkinIndex in Rust: hm08's triangles above `minY` hashed on its lattice, roots bound to the closest */
export class SkinIndexWasm {
  private readonly w: HairSkinWasm;
  constructor(readonly pos: Float32Array, readonly tri: Uint32Array, minY: number) {
    this.w = new (hw().mod.HairSkin)(pos, tri, minY);
  }

  /** SkinIndex.bind: roots given in his head space (3 a root). With `reach` (m), a root farther than that from the skin
   *  is left unbound: its lift NaN */
  bind(json: HairHeadJson, roots: Float32Array, reach = Infinity): Binding {
    const f = json.fit.offset;
    this.w.bind(roots, reach, json.fit.scale, f[0], f[1], f[2]);
    return this.binding();
  }

  /** grow.ts strandsOf's binding: bind (no reach), then onTheSkin(bind.lift, rnd) (the face's: `rnd` its aRnd, the
   *  lashes kept off; the head's: null) */
  bindOnSkin(json: HairHeadJson, roots: Float32Array, rnd: Float32Array | null): Binding {
    const f = json.fit.offset;
    this.w.bind(roots, Infinity, json.fit.scale, f[0], f[1], f[2]);
    this.w.on_the_skin(rnd ?? NO_RND, !!rnd);
    return this.binding();
  }

  /** grow.ts restOf: the cards' vertices (`pos`, his head space) within `reach` of the skin, bound to it (null: no
   *  vertices) */
  restOf(json: HairHeadJson, pos: Float32Array, reach: number): CardRest | null {
    const n = pos.length / 3;
    if (!n) return null;
    const f = json.fit.offset;
    const m = this.w.rest(pos, reach, json.fit.scale, f[0], f[1], f[2]);
    return { vertex: new Uint32Array(hw().memory().buffer, this.w.rest_vertex_ptr(), m).slice(), bind: this.binding() };
  }

  free(): void { this.w.free(); }

  /** the binding last made, copied out of the module's memory */
  private binding(): Binding {
    const n = this.w.count(), buf = hw().memory().buffer;
    return {
      count: n,
      tri: new Uint32Array(buf, this.w.tri_ptr(), n * 3).slice(),
      bary: new Float32Array(buf, this.w.bary_ptr(), n * 3).slice(),
      lift: new Float32Array(buf, this.w.lift_ptr(), n).slice(),
      vertex: new Uint32Array(buf, this.w.vertex_ptr(), n).slice(),
    };
  }
}

/** each PlaceCtx's anchors, given to the module once */
const nears = new WeakMap<PlaceCtx, HairNearWasm>();
/** place.ts nearAnchors in Rust: each card vertex's four nearest of the head's anchors (in his head space; render
 *  vertices) and their weights */
export function nearAnchorsWasm(c: PlaceCtx, pos: Float32Array): { at: Uint32Array; w: Float32Array } | null {
  let w = nears.get(c);
  if (!w) nears.set(c, (w = new (hw().mod.HairNear)(c.anchorAt, c.anchorIds, c.renderOf, c.anchorHead)));
  if (!w.near(pos)) return null;
  const n = pos.length / 3, buf = hw().memory().buffer;
  return { at: new Uint32Array(buf, w.at_ptr(), n * 4).slice(), w: new Float32Array(buf, w.w_ptr(), n * 4).slice() };
}

/** each PlaceCtx given to the module once */
const placeCtxs = new WeakMap<PlaceCtx, HairPlaceCtxWasm>();
function placeCtxWasm(c: PlaceCtx): HairPlaceCtxWasm {
  let w = placeCtxs.get(c);
  if (!w) {
    const f = c.json.fit.offset;
    placeCtxs.set(c, (w = new (hw().mod.HairPlaceCtx)(c.json.fit.scale, f[0], f[1], f[2], c.basePos, c.renderOf, c.anchorIds, c.anchorSrc, c.anchorHead, c.baseTri, c.baseVt.at, c.baseVt.tri)));
  }
  return w;
}
const NO_U32 = new Uint32Array(0);
/** wasm/accra-hair place.rs's answers' slots (R_*) */
const R_BSCALE = 0, R_REST = 1, R_HAT = 5, R_CARDS = 9, R_SET0 = 13, RES = 32;

/** a person's placing in the hair worker in Rust (grow.ts Placing's memo and kept style, keepGrown, takePlace,
 *  placeNow): the style grown last and what it is placed on are copied into the module as they come, the placing is
 *  made there, its answers copied out into the arrays the worker transfers. `free` when the person goes */
export class PlacingWasm {
  private readonly w: HairPlacingWasm;
  /** the style kept (-1: none yet), and whether positions were given */
  private id = -1;
  private hasPos = false;
  constructor(private readonly ctx: PlaceCtx) {
    this.w = new (hw().mod.HairPlacing)();
  }

  /** grow.ts keepGrown's: the style grown (before its arrays go to the page) kept for placing */
  keep(g: Grown): void {
    const w = this.w;
    this.id = g.id;
    w.keep_begin();
    for (const [kind, st] of [[0, g.strands], [1, g.face]] as const) {
      if (!st) continue;
      const b = st.bind;
      w.keep_set(kind, st.count, b.count, b.tri, b.bary, b.lift, b.vertex, st.rnd);
    }
    const c = g.cards;
    if (c) {
      w.keep_cards(c.pos, c.nrm, c.tan);
      if (c.rest) { const b = c.rest.bind; w.keep_rest(c.rest.vertex, b.count, b.tri, b.bary, b.lift, b.vertex); }
    }
  }

  /** grow.ts takePlace's: what to place on, as given (each only when it changed); of the clothes only what can lie
   *  under hair (fit.ts ClothesShell.of takes no other) */
  take(m: PlaceRequest): void {
    const w = this.w;
    if (m.pos) { w.set_pos(m.pos); this.hasPos = true; }
    if (m.clothes !== undefined) {
      w.garments_clear();
      for (const g of m.clothes ?? []) if (UNDER_HAIR.test(g.manifest.category)) w.garment_add(g.positions, g.index, g.tucked ?? NO_U32, !!g.tucked, g.push ?? 0);
    }
    if (m.hat !== undefined) {
      const h = m.hat;
      if (h) w.hat_set(Float64Array.of(h.centre[0], h.centre[1], h.centre[2], h.rimCentre[0], h.rimCentre[1], h.rimCentre[2], h.rimNormal[0], h.rimNormal[1], h.rimNormal[2], h.rows, h.cols), h.radius, h.rim);
      else w.hat_clear();
    }
  }

  /** grow.ts placeNow's: the style kept placed on what was given last (null: nothing grown, or no positions yet), into
   *  new arrays the page takes */
  place(seq: number): { placed: HairPlaced; transfer: Transferable[] } | null {
    if (this.id < 0 || !this.hasPos) return null;
    const t0 = performance.now(), w = this.w;
    if (!w.place(placeCtxWasm(this.ctx))) return null;
    const ns = w.sets(), ptr = { res: w.res_ptr(), sets: [] as [number, number, number, number][] };
    for (let i = 0; i < ns; i++) ptr.sets.push([w.set_kind(i), w.set_count(i), w.root_ptr(i), w.rot_ptr(i)]);
    const cards = w.has_cards() ? { n: w.cards_n(), pos: w.cards_pos_ptr(), nrm: w.cards_nrm_ptr(), tan: w.cards_tan_ptr() } : null;
    const buf = hw().memory().buffer, res = new Float64Array(buf, ptr.res, RES);
    const transfer: Transferable[] = [];
    const out: (PlacedSet | null)[] = [null, null];
    ptr.sets.forEach(([kind, count, rp, qp], i) => {
      const root = new Float32Array(buf, rp, count * 4).slice(), rot = new Float32Array(buf, qp, count * 4).slice(), o = R_SET0 + i * 5;
      transfer.push(root.buffer, rot.buffer);
      if (kind <= 1 && !out[kind]) out[kind] = { root, rot, sphere: res[o] ? [res[o + 1], res[o + 2], res[o + 3], res[o + 4]] : null };
    });
    let cs: HairPlaced['cards'] = null;
    if (cards) {
      cs = { pos: new Float32Array(buf, cards.pos, cards.n * 3).slice(), nrm: new Int8Array(buf, cards.nrm, cards.n * 4).slice(), tan: new Int8Array(buf, cards.tan, cards.n * 4).slice(),
        sphere: [res[R_CARDS], res[R_CARDS + 1], res[R_CARDS + 2], res[R_CARDS + 3]] };
      transfer.push(cs.pos.buffer, cs.nrm.buffer, cs.tan.buffer);
    }
    const placed: HairPlaced = {
      id: this.id, seq, bScale: res[R_BSCALE], strands: out[0], face: out[1], cards: cs,
      rest: res[R_REST] ? { rested: res[R_REST + 1], clothesMs: res[R_REST + 2], clothesTris: res[R_REST + 3] } : null,
      hat: res[R_HAT] ? { hidden: res[R_HAT + 1], inside: res[R_HAT + 2], pressed: res[R_HAT + 3] } : null,
      ms: performance.now() - t0,
    };
    return { placed, transfer };
  }

  free(): void { this.w.free(); }
}

/** his roots' cache (HairSystem's rootCache) */
export interface RootCacheArrays { tri: Uint32Array; data: Float32Array; start: Uint32Array; perTri: Uint16Array }
/** grow.ts's own loops in Rust, with what a worker keeps of the base for its grows: made at init from the base (its
 *  places, `n` of them, and triangles) and the hair head's fit */
export class GrowKitWasm {
  private readonly k: HairGrowKitWasm;
  /** init's `hp`: the base's places on his head (head.ts toHead at each) */
  readonly hp: Float32Array;
  constructor(json: HairHeadJson, pos: Float32Array, n: number, tri: Uint32Array) {
    const f = json.fit.offset;
    this.k = new (hw().mod.HairGrowKit)(pos, n, tri, json.fit.scale, f[0], f[1], f[2]);
    this.hp = new Float32Array(hw().memory().buffer, this.k.hp_ptr(), this.k.hp_len()).slice();
  }
  /** grow's two passes over the rings (ringsOf, kept in the module) on its `edit`, in place */
  smooth(edit: Float32Array): void { this.k.smooth(edit); }
  /** scalpHash */
  hash(faces: { image: { data: unknown } }[], n: number): string {
    const k = this.k;
    k.hash_begin();
    for (const f of faces) k.hash(f.image.data as Uint8Array);
    return `${n}:${k.hash_a() >>> 0}:${k.hash_b() >>> 0}`;
  }
  /** overRoots' new cache (`over`: fit.ts ROOTS_OVER), copied out */
  overRoots(R: RootCacheArrays, over: number): RootCacheArrays {
    const k = this.k;
    k.over_roots(R.tri, R.data, R.start, R.perTri, over);
    const buf = hw().memory().buffer, total = k.roots_n(), groups = R.start.length - 1;
    const out = {
      tri: new Uint32Array(buf, k.roots_tri_ptr(), total).slice(), data: new Float32Array(buf, k.roots_data_ptr(), total * 5).slice(),
      start: new Uint32Array(buf, k.roots_start_ptr(), groups + 1).slice(), perTri: new Uint16Array(buf, k.roots_per_tri_ptr(), R.perTri.length).slice(),
    };
    k.roots_drop();
    return out;
  }
  free(): void { this.k.free(); }
}
/** grow.ts trimAtSlits in Rust: the brow hairs (a face set's) cut at the slits, `len` in place */
export function trimAtSlitsWasm(f: { count: number; rnd: Float32Array; root: Float32Array; comb: Float32Array; len?: Float32Array | null }, slits: number[]): void {
  if (!slits.length || !f.len) return;
  hw().mod.hair_trim_at_slits(f.count, f.rnd, f.root, f.comb, f.len, Float64Array.from(slits));
}

// ---- a grown head cut to what its level may cost (slim.rs)
let slimmer: HairSlimWasm | null = null;
type Attr = Float32Array | Uint32Array | Uint16Array | Uint8Array | Int16Array | Int8Array;
/** the kept ones of an attribute (`k` numbers each), copied out */
function gathered<T extends Attr>(s: HairSlimWasm, a: T, k: number): T {
  s.gather(new Uint8Array(a.buffer, a.byteOffset, a.byteLength), k * a.BYTES_PER_ELEMENT);
  const at = s.out_ptr(), n = s.kept() * k * a.BYTES_PER_ELEMENT;
  return new (a.constructor as new (b: ArrayBufferLike) => T)(hw().memory().buffer.slice(at, at + n));
}
/** a head's cards within `most` triangles, each a strip of one quad a row; null when nothing is left */
export function slimCards(c: GrownCards, most: number): GrownCards | null {
  const s = (slimmer ??= new (hw().mod.HairSlim)());
  if (!s.cards(c.pos, c.nrm, c.index, most)) return null;
  const g = <T extends Attr>(a: T, k: number): T => gathered(s, a, k);
  const buf = hw().memory().buffer;
  return {
    ...c,
    pos: new Float32Array(buf.slice(s.pos_ptr(), s.pos_ptr() + s.kept() * 12)),
    index: new Uint32Array(buf.slice(s.index_ptr(), s.index_ptr() + s.index_len() * 4)),
    nrm: g(c.nrm, 4), tan: g(c.tan, 4), uv: g(c.uv, 2), data: g(c.data, 4),
    swing: g(c.swing, 4), held: g(c.held, 4), ride: g(c.ride, 4), rest8: g(c.rest8, 1),
  };
}
/** a set of strands within each part's cap (`caps`: the head's, then STRAND_PARTS' order), at most `segments` each; the
 *  kept ones wider by what is left out, to `wider` times. Null when none is left */
export function slimStrands(f: GrownStrands, caps: readonly number[], segments: number, wider: number): GrownStrands | null {
  const s = (slimmer ??= new (hw().mod.HairSlim)());
  const flags = f.uniforms.uPartFlags as number[] | undefined;
  // (a part off the scalp map, the lashes, is drawn whatever its density: his uPartFlags.x)
  const drawn = Uint8Array.from(caps, (_, p) => (p > 0 && flags && flags[(p - 1) * 4] > 0.5 ? 1 : 0));
  const wide = s.strands(f.rnd, f.map, Uint32Array.from(caps), drawn, wider);
  const n = s.kept();
  if (!n) return null;
  const g = <T extends Attr>(a: T, k: number): T => gathered(s, a, k);
  const uniforms = { ...f.uniforms }, body = uniforms.uPartBody as number[] | undefined;
  if (body) uniforms.uPartBody = body.map((x, i) => (i % 4 === 3 ? x * (wide[(i >> 2) + 1] ?? 1) : x));
  else uniforms.uStrandWidth = (uniforms.uStrandWidth as number) * wide[0];
  return {
    count: n, segments: Math.min(f.segments, segments), uniforms,
    root: g(f.root, 3), nrm: g(f.nrm, 3), comb: g(f.comb, 3), rnd: g(f.rnd, 4), map: g(f.map, 3),
    gather: f.gather && g(f.gather, 1), len: f.len && g(f.len, 1), lift: f.lift && g(f.lift, 1), pull: f.pull && g(f.pull, 3),
    bind: { count: n, tri: g(f.bind.tri, 3), bary: g(f.bind.bary, 3), lift: g(f.bind.lift, 1), vertex: g(f.bind.vertex, 1) },
  };
}
