// The jewellery's maths in Rust (wasm/accra-jewel; Kobina, 13 Dec 2026: "if anthing can be come rust/wasm it must
// become rust/wasm"), the same answers to the bit as jewel.ts and placed.ts's own (checked over the street-life
// playground's bodies, pieces and poses): placeFrame, placement, chainSkin and chainRest, chainPoints, placed.ts's body
// in base order, its ears and its per-pose placing. This is the thin hand-over: what jewel.ts reads by name (the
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
    return f;
  } finally {
    if (!body) w.free();
  }
}

/** a frame as the crate takes it (place.rs FRAME_LEN) */
function frameNumbers(f: J.PlaceFrame): Float64Array {
  const a = new Float64Array(16);
  a.set(f.o, 0); a.set(f.x, 3); a.set(f.y, 6); a.set(f.z, 9);
  if (f.radius !== undefined) { a[12] = 1; a[13] = f.radius; }
  if (f.surface !== undefined) { a[14] = 1; a[15] = f.surface; }
  return a;
}
/** a piece as the crate's placement takes it (place.rs PARAMS_LEN): what jewel.ts placement reads, absent as its
 *  `??` gives it */
function pieceNumbers(m: Pick<J.JewelManifest, 'id' | 'kind' | 'hole' | 'sit'>, w: Pick<J.WornJewel, 'size' | 'at' | 'turn'>, spot: J.Spot, extra?: { at?: J.V3; tilt?: number; size?: number }): Float64Array {
  const seat = J.SEAT[spot]?.[m.id] ?? {}, p = new Float64Array(26), zero: J.V3 = [0, 0, 0];
  p.set(seat.at ?? zero, 0); p.set(w.at ?? zero, 3); p.set(extra?.at ?? zero, 6);
  p[9] = m.sit === 'surface' ? 1 : 0;
  if (seat.skin !== undefined) { p[10] = 1; p[11] = seat.skin; }
  p.set(seat.turn ?? zero, 12); p.set(w.turn ?? zero, 15);
  p[18] = seat.tilt ?? 0; p[19] = extra?.tilt ?? 0;
  p[20] = seat.size ?? 1; p[21] = w.size ?? 1; p[22] = extra?.size ?? 1;
  p[23] = m.kind === 'ring' ? 1 : m.kind === 'bracelet' ? 2 : 0;
  if (m.hole) { p[24] = 1; p[25] = m.hole.inner; }
  return p;
}

/** jewel.ts placement */
export function placementWasm(f: J.PlaceFrame, m: Pick<J.JewelManifest, 'id' | 'kind' | 'hole' | 'sit'>, w: Pick<J.WornJewel, 'size' | 'at' | 'turn'>, spot: J.Spot, extra?: { at?: J.V3; tilt?: number; size?: number }): J.M4 {
  return glue.jewel_placement(frameNumbers(f), pieceNumbers(m, w, spot, extra));
}

/** jewel.ts chainPoints */
export const chainPointsWasm = (pos: ArrayLike<number>): Float32Array => glue.jewel_chain_points(f32(pos));

/** placed.ts statics' ears: the base vertices whose region byte is `k` */
export const earsWasm = (bytes: Uint8Array, k: number): Uint32Array => glue.jewel_ears(bytes, k);

/** jewel.ts chainSkin, from the body's skin as rest.ts is told it (each vertex's region in `labels`) */
export function chainSkinWasm(pos: Float32Array, tri: Uint32Array, labels: Uint8Array, regions: readonly string[], o: J.V3): JewelChainSkinWasm {
  return new glue.JewelChainSkin(pos, tri, labels, Int32Array.from(CHAIN_REGIONS.map((r) => regions.indexOf(r))), o[1]);
}
/** jewel.ts chainRest, with jewel.ts placement at the neck as its `place` */
export function chainRestWasm(skin: JewelChainSkinWasm, pts: Float32Array, f: J.PlaceFrame, m: Pick<J.JewelManifest, 'id' | 'kind' | 'hole' | 'sit'>, w: Pick<J.WornJewel, 'size' | 'turn'>, tol = 0.0006): J.ChainRest {
  const r = skin.rest(pts, frameNumbers(f), pieceNumbers(m, w, 'neck'), tol);
  return { at: [r[0], r[1], r[2]], tilt: r[3], size: r[4] };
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
  /** a piece at its slot: its placement and its street bone */
  set(slot: number, M: J.M4, bone: number): void { this.p.set_piece(slot, M, bone); }
  off(slot: number): void { this.p.off(slot); }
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
