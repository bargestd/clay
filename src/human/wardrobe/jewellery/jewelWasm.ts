// The jewellery's maths in Rust (wasm/accra-jewel; Kobina, 13 Dec 2026: "if anthing can be come rust/wasm it must
// become rust/wasm"), the same answers to the bit as jewel.ts and placed.ts's own (checked over the street-life
// playground's bodies, pieces and poses): placeFrame, placement, chainSkin and chainRest, placed.ts's body in base
// order, its ears and its per-pose placing. (chainPoints stays jewel.ts's: a stride through a piece's vertices once a
// piece, faster in TypeScript than the copy into the module, 4 against 11 µs.) This is the thin hand-over: what jewel.ts reads by name (the
// contract's sockets, the face's landmarks, the regions, a seat) is handed by slot and as numbers, and the answers are
// read back into jewel.ts's own types. placed.ts and rest.ts call it; ?jewel=ts (placed.ts jewelleryInTs) keeps the
// TypeScript, for the A/B.
import initJewel, * as glue from '../../../wasm/jewel/accra_jewel.js';
import * as J from './jewel';

export type JewelBodyWasm = glue.JewelBody;
export type JewelChainSkinWasm = glue.JewelChainSkin;

let memory: WebAssembly.Memory | null = null;
let ready: Promise<void> | null = null;
/** the module, compiled and set up once a thread (the page's, the rest worker's) */
export function jewelWasmReady(): Promise<void> {
  ready ??= initJewel().then((x) => { memory = x.memory; });
  return ready;
}
/** the module set up from its bytes (Node: the proof's and the bench's harness) */
export function jewelWasmSync(bytes: BufferSource): void {
  memory = glue.initSync({ module: bytes }).memory;
  ready = Promise.resolve();
}

// ---- what jewel.ts reads by name, by the crate's slot (frame.rs SOCKETS, FACES, REGIONS, SPOT_*)
const SOCKET_SLOTS = ['head', 'back', 'neck', ...(['L', 'R'] as const).flatMap((s) => ['ring1', 'ring2', 'ring3', 'ring4', 'ring5', 'wrist'].map((n) => `${n}.${s}`))];
const FACE_SLOTS = ['nose-wing-l', 'nose-wing-r', 'subnasale', 'nose-tip', 'brow-mid-l', 'brow-mid-r', 'brow-outer-l', 'brow-outer-r', 'lower-lip', 'ear-lobe-l', 'ear-lobe-r'];
const REGION_SLOTS = ['neck', 'hand.L', 'hand.R', 'forearm.L', 'forearm.R'];
const SPOTS: readonly J.Spot[] = ['finger', 'wrist', 'lobe', 'helix', 'nostril', 'septum', 'brow', 'lip', 'navel', 'neck'];
const FINGER_IDS = ['thumb', 'index', 'middle', 'ring', 'little'];
/** chainSkin's regions */
const CHAIN_REGIONS = ['scalp', 'face', 'neck', 'torso', 'upperArm.L', 'upperArm.R'];

const f32 = (a: ArrayLike<number>): Float32Array => (a instanceof Float32Array ? a : Float32Array.from(a));
const u32 = (a: ArrayLike<number>): Uint32Array => (a instanceof Uint32Array ? a : Uint32Array.from(a));
const u8 = (a: ArrayLike<number>): Uint8Array => (a instanceof Uint8Array ? a : Uint8Array.from(a));

/** the pack's part of a body (its labels, base, triangles, ears, sockets, face, regions, neck's base), once a pack:
 *  kept by the base's array, which every body of the pack shares (with the rest of what it was made from, the same
 *  objects, or it is made again) */
const staticsOf = new WeakMap<object, { s: glue.JewelStatics; from: readonly unknown[] }>();
function statics(b: J.JewelBody): glue.JewelStatics {
  const from = [b.labels, b.tri, b.ears, b.sockets, b.face, b.regions, b.landmarks];
  const kept = staticsOf.get(b.base as object);
  if (kept && kept.from.every((x, i) => x === from[i])) return kept.s;
  kept?.s.free();
  const s = new glue.JewelStatics(u8(b.labels), f32(b.base), u32(b.tri), u32(b.ears));
  SOCKET_SLOTS.forEach((name, slot) => {
    const d = b.sockets[name];
    if (d) s.set_socket(slot, Uint32Array.from(d.verts), Float64Array.from(d.w), d.tri[0], d.tri[1], d.tri[2], d.rest.quat[0], d.rest.quat[1], d.rest.quat[2], d.rest.quat[3]);
  });
  FACE_SLOTS.forEach((id, slot) => { const v = b.face[id]; if (v !== undefined) s.set_face(slot, v); });
  s.set_regions(Int32Array.from(REGION_SLOTS.map((r) => b.regions.indexOf(r))));
  const nb = b.landmarks.neckBase;
  if (nb) s.set_neck_base(nb.tri[0], nb.tri[1], nb.tri[2], nb.bary[0], nb.bary[1], nb.bary[2]);
  staticsOf.set(b.base as object, { s, from });
  return s;
}

/** the crate's refusal in jewel.ts's words */
function refusal(e: number): string {
  const slot = e & 0xff;
  switch (e & 0xf00) {
    case 0x100: return `the contract has no socket ${SOCKET_SLOTS[slot]}`;
    case 0x200: return `the face has no landmark ${FACE_SLOTS[slot]}`;
    case 0x300: return 'the body has no ear on that side';
    default: return 'the contract has no landmark neckBase';
  }
}

/** placed.ts bodyOf's remap: the rest in the render order put in base order (each base vertex its first render
 *  vertex's); the body kept in the module for its frames (`free` it when they are found) */
export function bodyFromRender(rest: Float32Array, rn: Float32Array, src: Uint32Array, n: number): { wasm: JewelBodyWasm; pos: Float32Array; nrm: Float32Array } {
  const wasm = glue.JewelBody.from_render(rest, rn, src, n);
  return { wasm, pos: wasm.pos(), nrm: wasm.nrm() };
}
/** a body in base order, kept in the module for its frames */
export const bodyWasm = (b: J.JewelBody): JewelBodyWasm => new glue.JewelBody(f32(b.pos), f32(b.nrm));

/** jewel.ts placeFrame (`body`: the body kept in the module, else it is copied in for this one) */
export function placeFrameWasm(b: J.JewelBody, place: J.PlaceDef, body?: JewelBodyWasm): J.PlaceFrame {
  const bone = J.streetBone(place.bone);
  if (bone < 0) throw new Error(`no street bone ${place.bone}`);
  const st = statics(b), w = body ?? bodyWasm(b);
  try {
    const finger = place.spot === 'finger' ? Math.max(0, FINGER_IDS.findIndex((id) => place.id.startsWith(`${id}.`))) : 0;
    const e = w.frame(st, SPOTS.indexOf(place.spot), place.side === 'R', finger);
    if (e) throw new Error(refusal(e));
    const o = w.frame_out(), right = place.side === 'R';
    const f: J.PlaceFrame = { o: [o[0], o[1], o[2]], x: [o[3], o[4], o[5]], y: [o[6], o[7], o[8]], z: [o[9], o[10], o[11]], mirror: right, bone };
    if (o[12]) f.radius = o[13];
    if (o[14]) f.surface = o[15];
    const hole = w.hole_out();
    if (hole.length) f.hole = hole;
    return f;
  } finally {
    if (!body) w.free();
  }
}

/** a frame as the crate takes it (place.rs FRAME_LEN: o, x, y, z, has radius, radius, has surface, surface), at `at` */
const FRAME_LEN = 16, PARAMS_LEN = 27;
function writeFrame(a: Float64Array, at: number, f: J.PlaceFrame): void {
  for (let k = 0; k < 3; k++) { a[at + k] = f.o[k]; a[at + 3 + k] = f.x[k]; a[at + 6 + k] = f.y[k]; a[at + 9 + k] = f.z[k]; }
  a[at + 12] = f.radius !== undefined ? 1 : 0; a[at + 13] = f.radius ?? 0;
  a[at + 14] = f.surface !== undefined ? 1 : 0; a[at + 15] = f.surface ?? 0;
}
/** a piece as the crate's placement takes it (place.rs PARAMS_LEN), at `at`: what jewel.ts placement reads, absent as
 *  its `??` gives it */
function writePiece(a: Float64Array, at: number, m: J.PieceOf, w: Pick<J.WornJewel, 'size' | 'at' | 'turn'>, spot: J.Spot, extra?: { at?: J.V3; tilt?: number; size?: number }): void {
  const seat = J.seatOf(spot, m);
  const v3 = (k: number, v: J.V3 | undefined) => { a[at + k] = v ? v[0] : 0; a[at + k + 1] = v ? v[1] : 0; a[at + k + 2] = v ? v[2] : 0; };
  v3(0, seat.at); v3(3, w.at); v3(6, extra?.at);
  a[at + 9] = m.sit === 'surface' ? 1 : 0;
  a[at + 10] = seat.skin !== undefined ? 1 : 0; a[at + 11] = seat.skin ?? 0;
  v3(12, seat.turn); v3(15, w.turn);
  a[at + 18] = seat.tilt ?? 0; a[at + 19] = extra?.tilt ?? 0;
  a[at + 20] = seat.size ?? 1; a[at + 21] = w.size ?? 1; a[at + 22] = extra?.size ?? 1;
  a[at + 23] = m.kind === 'ring' ? 1 : m.kind === 'bracelet' ? 2 : 0;
  a[at + 24] = m.hole ? 1 : 0; a[at + 25] = m.hole ? m.hole.inner : 0; a[at + 26] = m.hole ? m.hole.width : 0;
}
const frameNumbers = (f: J.PlaceFrame): Float64Array => { const a = new Float64Array(FRAME_LEN); writeFrame(a, 0, f); return a; };

/** jewel.ts placement and ringGrow: the frame (with a finger's hole) and the piece written into the module's staging,
 *  the matrix (a copy) and the ring's grow each way round read back */
let placer: glue.JewelPlacer | null = null, staged: Float64Array | null = null, holeStaged: Float64Array | null = null;
const HOLE_LEN = J.HOLE_PLANES * J.HOLE_WAYS;
function stagePlace(f: J.PlaceFrame, m: J.PieceOf, w: Pick<J.WornJewel, 'size' | 'at' | 'turn'>, spot: J.Spot, extra?: { at?: J.V3; tilt?: number; size?: number }): Float64Array {
  placer ??= new glue.JewelPlacer();
  if (!staged || staged.buffer !== memory!.buffer) {
    staged = new Float64Array(memory!.buffer, placer.ptr(), FRAME_LEN + PARAMS_LEN + 16 + J.HOLE_WAYS);
    holeStaged = new Float64Array(memory!.buffer, placer.hole_ptr(), 1 + HOLE_LEN);
  }
  writeFrame(staged, 0, f);
  writePiece(staged, FRAME_LEN, m, w, spot, extra);
  // (a finger's hole, read only for a ring)
  const hole = m.kind === 'ring' && f.hole?.length === HOLE_LEN ? f.hole : null;
  holeStaged![0] = hole ? 1 : 0;
  if (hole) holeStaged!.set(hole, 1);
  placer.place();
  return staged;
}
export function placementWasm(f: J.PlaceFrame, m: J.PieceOf, w: Pick<J.WornJewel, 'size' | 'at' | 'turn'>, spot: J.Spot, extra?: { at?: J.V3; tilt?: number; size?: number }): J.M4 {
  return stagePlace(f, m, w, spot, extra).slice(FRAME_LEN + PARAMS_LEN, FRAME_LEN + PARAMS_LEN + 16);
}
/** both at once: the matrix (a copy) and a ring's grow each way round (jewel.ts ringGrow; not a ring or no hole: null) */
export function placementGrowWasm(f: J.PlaceFrame, m: J.PieceOf, w: Pick<J.WornJewel, 'size' | 'at' | 'turn'>, spot: J.Spot, extra?: { at?: J.V3; tilt?: number; size?: number }): { M: J.M4; grow: Float64Array | null } {
  const s = stagePlace(f, m, w, spot, extra), g = FRAME_LEN + PARAMS_LEN + 16;
  return { M: s.slice(FRAME_LEN + PARAMS_LEN, g), grow: m.kind === 'ring' && m.hole ? s.slice(g, g + J.HOLE_WAYS) : null };
}

/** placed.ts statics' ears: the base vertices whose region byte is `k` */
export const earsWasm = (bytes: Uint8Array, k: number): Uint32Array => glue.jewel_ears(bytes, k);

/** jewel.ts chainSkin, from the body's skin as rest.ts is told it (each vertex's region in `labels`); with clothes,
 *  on jewel.ts dressedSkin's skin over them (`nrm` the skin's normals; the garments packed one after another here, a
 *  copy each: their counts tell them apart) */
export function chainSkinWasm(pos: Float32Array, tri: Uint32Array, labels: Uint8Array, regions: readonly string[], o: J.V3, nrm?: Float32Array, clothes?: readonly { pos: Float32Array; tri: Uint32Array; push?: number }[], room = J.DRESS_ROOM): JewelChainSkinWasm {
  const keep = Int32Array.from(CHAIN_REGIONS.map((r) => regions.indexOf(r)));
  if (!nrm || !clothes?.length) return new glue.JewelChainSkin(pos, tri, labels, keep, o[1]);
  let np = 0, nt = 0;
  for (const g of clothes) { np += g.pos.length; nt += g.tri.length; }
  const cp = new Float32Array(np), ct = new Uint32Array(nt), cv = new Uint32Array(clothes.length), cn = new Uint32Array(clothes.length);
  np = nt = 0;
  clothes.forEach((g, k) => { cp.set(g.pos, np); ct.set(g.tri, nt); cv[k] = g.pos.length; cn[k] = g.tri.length; np += g.pos.length; nt += g.tri.length; });
  const push = Float64Array.from(clothes, (g) => g.push ?? 0);
  return glue.JewelChainSkin.dressed(pos, nrm, tri, labels, keep, o[1], Int32Array.from(J.DRESS_REGIONS.map((r) => regions.indexOf(r))), cp, ct, cv, cn, push, room);
}
/** jewel.ts chainRest, with jewel.ts placement at the neck as its `place` */
export function chainRestWasm(skin: JewelChainSkinWasm, pts: Float32Array, f: J.PlaceFrame, m: J.PieceOf, w: Pick<J.WornJewel, 'size' | 'turn'>, tol = 0.0006): J.ChainRest {
  const p = new Float64Array(PARAMS_LEN);
  writePiece(p, 0, m, w, 'neck');
  const r = skin.rest(pts, frameNumbers(f), p, tol);
  return { at: [r[0], r[1], r[2]], tilt: r[3], size: r[4] };
}

/** the parts a chain is draped by (wasm/accra-jewel chain.rs DRAPE_PARTS; placed.ts's shader reads as many) */
export const DRAPE_PARTS = 32;
/** a chain draped over the skin at its rest (chain.rs chain_drape): each part's move in the chain's own frame (3 a
 *  part, what the vertex shader adds) and each part's distance moved (m) */
export function chainDrapeWasm(skin: JewelChainSkinWasm, pts: Float32Array, f: J.PlaceFrame, m: J.PieceOf, w: Pick<J.WornJewel, 'size' | 'turn'>, rest: J.ChainRest, tol = 0.0006): { move: Float32Array; dist: Float32Array } {
  const p = new Float64Array(PARAMS_LEN);
  writePiece(p, 0, m, w, 'neck', rest);
  const r = skin.drape(pts, frameNumbers(f), p, tol);
  return { move: Float32Array.from(r.subarray(0, 3 * DRAPE_PARTS)), dist: Float32Array.from(r.subarray(3 * DRAPE_PARTS, 4 * DRAPE_PARTS)) };
}

/** placed.ts place()'s maths for one person: each piece (by its place's slot in jewel.ts PLACES) carried by its
 *  street bone into a pose, one call a pose, the pose written straight into the module and the matrices read through
 *  a view (nothing made a pose) */
export class JewelPoserWasm {
  private readonly p: glue.JewelPoser;
  private len: number;
  private street: Float32Array | null = null;
  private out: Float64Array | null = null;
  private rest: Float32Array | null = null;
  constructor(streetLen = J.STREET48.length * 12) { this.p = new glue.JewelPoser(streetLen); this.len = streetLen; }
  /** a piece at its slot: its placement and its street bone; `full` its full rig bone (its place in Posed.bones, -1:
   *  none), which carries it in a pose with the full rig's bones (placeFull) */
  set(slot: number, M: J.M4, bone: number, full = -1): void { this.p.set_piece(slot, M, bone); this.p.set_full(slot, full); }
  off(slot: number): void { this.p.off(slot); }
  private bones: Float32Array | null = null;
  /** place's, with the full rig's bones of the pose (Posed.bones: 3 × 4 by rows each): a piece with a full rig bone
   *  carried by it (shoe.ts fullMap), the others by their street bones */
  placeFull(street: Float32Array, bones: Float32Array, fromRest: Float32Array): Float64Array | null {
    if (street.length !== this.len) return null;
    if (fromRest !== this.rest) { this.p.set_from_rest(fromRest); this.rest = fromRest; }
    // (the bones' staging, sized to them: its pointer read after, as growing it may move the memory)
    const at = this.p.bones_ptr(bones.length), buf = memory!.buffer;
    if (!this.street || this.street.buffer !== buf || !this.bones || this.bones.byteOffset !== at || this.bones.length !== bones.length) {
      this.street = new Float32Array(buf, this.p.street_ptr(), this.len);
      this.out = new Float64Array(buf, this.p.out_ptr(), 16 * 32);
      this.bones = new Float32Array(buf, at, bones.length);
    }
    this.street.set(street);
    this.bones.set(bones);
    this.p.place_full();
    return this.out!;
  }
  /** the matrices in the pose `street` (16 a slot, by columns), the body's maps from its rest `fromRest`: a view on
   *  the module's memory, good until the next call into it (null: a pose not of the street's 48 bones, left to the
   *  caller) */
  place(street: Float32Array, fromRest: Float32Array): Float64Array | null {
    if (street.length !== this.len) return null;
    if (fromRest !== this.rest) { this.p.set_from_rest(fromRest); this.rest = fromRest; }
    const buf = memory!.buffer;
    if (!this.street || this.street.buffer !== buf) {
      this.street = new Float32Array(buf, this.p.street_ptr(), this.len);
      this.out = new Float64Array(buf, this.p.out_ptr(), 16 * 32);
    }
    this.street.set(street);
    this.p.place();
    return this.out!;
  }
  dispose(): void { this.p.free(); }
}
