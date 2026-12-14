// The jewellery (Kobina, 28 Nov 2026: "let's add jewellery c tab to wardrobe d tab. there are some in
// '/Volumes/Arx 1T/clothing/Accesories'").
//
// A piece is a model from the drive (tools/human/wardrobe/jewellery/import.mjs: its parts cut out of the pack, its unit
// to metres, turned into its place's frame, the heaviest made lighter; the shapes as made), worn rigid at a place on
// the body: a finger, a wrist, an ear lobe, the upper ear, a nostril, the septum, a brow, the lower lip, the navel, the
// neck. Its place's frame is found on each body (placeFrame: the contract's sockets and landmarks, the face's
// landmarks, the skin round them) and is carried in a pose by one street bone (a finger's first bone, the forearm, the
// head, the chest, the spine), as the placed shoes are carried by the foot.
//
// A ring or a bracelet is sized to the skin it goes round (its hole to the finger's or the wrist's girth there); an
// earring or a piercing is worn at its own size; a chain is dropped round the neck until it rests on the shoulders and
// the chest (chainRest). What the character wears is kept in its DNA's `wardrobe` as one entry (JEWELLERY_ID, as the
// pants' choice is), so the outfit's own entries and the game's reading of them are not touched.
//
// The frames (the place's; a piece is packed in its place's):
//   - a finger or a wrist: +y along the bone toward the hand's tip, +z the back of the hand (a ring's top, its stone),
//     origin the middle of the hole, at the ring's station on the finger;
//   - an ear, the face, the navel: +z out of the skin (an ear's: out of the head), +y up the head (or the body), origin
//     where the piece goes through;
//   - the neck: +y up, +z forward, origin the neck's middle at its base.
//   A right side's frame is its left's mirrored (x turned): its piece drawn mirrored.
import { quatMul, socketAt, landmarkAt, closestBary, TriIndex, type Quat, type SocketDef, type SurfacePoint } from '../../contract';
import { apply, invert, m4, mul, type M4, type V3 } from '../shoes/shoe';

export type { M4, V3 };
export type RGB = [number, number, number];

/** the DNA's wardrobe entry the jewellery is kept in (outfitOf passes it by: it has no slot) */
export const JEWELLERY_ID = 'Adam/jewellery';

export type JewelKind = 'ring' | 'bracelet' | 'earring' | 'stud' | 'chain' | 'piercing';
/** where on the body a piece may go */
export type Spot = 'finger' | 'wrist' | 'lobe' | 'helix' | 'nostril' | 'septum' | 'brow' | 'lip' | 'navel' | 'neck';

export interface JewelMaterial {
  name: string;
  /** metal: coloured by the worn piece's metal; stone: by its stone; made: its maps as made */
  role: 'metal' | 'stone' | 'made';
  color: RGB;
  map?: string; normalMap?: string; roughnessMap?: string; metalnessMap?: string; aoMap?: string;
  roughness: number; metalness: number;
  /** its normal map's green (−1: DirectX's, turned for three's) */
  normalY?: number;
}
/** a piece as packed (public/data/v1/npc/jewellery/<id>/piece.json; mesh.bin beside it) */
export interface JewelManifest {
  version: 1;
  id: string; name: string; kind: JewelKind; wear: Spot[];
  /** its pack on the drive, and the licence */
  source: string; licence: string;
  materials: JewelMaterial[];
  /** the triangles by material, in order */
  groups: { material: number; first: number; count: number }[];
  vertices: number; triangles: number;
  /** byte offsets in mesh.bin: positions, normals, UVs (float32), indices (uint32) */
  at: { pos: number; nrm: number; uv: number; index: number };
  /** its box in its frame (m) */
  box: { lo: V3; hi: V3 };
  /** a ring's or a bracelet's hole: its radius and the band's width along it (m) */
  hole?: { inner: number; width: number };
  /** 'surface': its origin is its back, which sits on the skin (a stud's); else where it goes through */
  sit?: 'surface';
  /** Kobina's fit at each spot it is worn at, for everyone who wears it (the pack's fits.json, put on as the piece is
   *  loaded; the window's Jewellery tab sets it): over its SEAT there, field by field (seatOf) */
  fit?: Partial<Record<Spot, Seat>>;
}
/** the pieces' fits (the pack's fits.json; tools/sandbox-server.mjs /__jewelfit writes it): a piece's by its id */
export interface JewelFits { version: 1; pieces: Record<string, Partial<Record<Spot, Seat>>> }
export interface JewelIndexEntry { id: string; name: string; kind: JewelKind; wear: Spot[]; thumb: string; triangles: number; metal: boolean; stone: boolean }
export interface JewelIndex { version: 1; pieces: JewelIndexEntry[] }
export interface JewelMesh { pos: Float32Array; nrm: Float32Array; uv: Float32Array; index: Uint32Array }

export function readJewelMesh(buf: ArrayBuffer, m: JewelManifest): JewelMesh {
  return {
    pos: new Float32Array(buf, m.at.pos, 3 * m.vertices), nrm: new Float32Array(buf, m.at.nrm, 3 * m.vertices),
    uv: new Float32Array(buf, m.at.uv, 2 * m.vertices), index: new Uint32Array(buf, m.at.index, 3 * m.triangles),
  };
}

// ---- the places
export type Side = 'L' | 'R';
export interface PlaceDef {
  id: string; title: string;
  group: 'Ears' | 'Face' | 'Neck' | 'Wrists' | 'Left hand' | 'Right hand' | 'Body';
  spot: Spot; side: Side | null;
  /** the street bone that carries it (rig.json street.bones) */
  bone: string;
  /** the other side's place (a pair's) */
  twin?: string;
}
const FINGERS = [['thumb', 'Thumb', 'thumb2'], ['index', 'Index', 'index1'], ['middle', 'Middle', 'middle1'], ['ring', 'Ring', 'ring1'], ['little', 'Little', 'pinky1']] as const;
export const PLACES: readonly PlaceDef[] = [
  { id: 'lobe.L', title: 'Left lobe', group: 'Ears', spot: 'lobe', side: 'L', bone: 'head', twin: 'lobe.R' },
  { id: 'lobe.R', title: 'Right lobe', group: 'Ears', spot: 'lobe', side: 'R', bone: 'head', twin: 'lobe.L' },
  { id: 'helix.L', title: 'Left upper ear', group: 'Ears', spot: 'helix', side: 'L', bone: 'head', twin: 'helix.R' },
  { id: 'helix.R', title: 'Right upper ear', group: 'Ears', spot: 'helix', side: 'R', bone: 'head', twin: 'helix.L' },
  { id: 'nostril.L', title: 'Left nostril', group: 'Face', spot: 'nostril', side: 'L', bone: 'head', twin: 'nostril.R' },
  { id: 'nostril.R', title: 'Right nostril', group: 'Face', spot: 'nostril', side: 'R', bone: 'head', twin: 'nostril.L' },
  { id: 'septum', title: 'Septum', group: 'Face', spot: 'septum', side: null, bone: 'head' },
  { id: 'brow.L', title: 'Left brow', group: 'Face', spot: 'brow', side: 'L', bone: 'head', twin: 'brow.R' },
  { id: 'brow.R', title: 'Right brow', group: 'Face', spot: 'brow', side: 'R', bone: 'head', twin: 'brow.L' },
  { id: 'lip', title: 'Lower lip', group: 'Face', spot: 'lip', side: null, bone: 'head' },
  { id: 'neck', title: 'Neck', group: 'Neck', spot: 'neck', side: null, bone: 'chest' },
  { id: 'wrist.L', title: 'Left wrist', group: 'Wrists', spot: 'wrist', side: 'L', bone: 'forearmL', twin: 'wrist.R' },
  { id: 'wrist.R', title: 'Right wrist', group: 'Wrists', spot: 'wrist', side: 'R', bone: 'forearmR', twin: 'wrist.L' },
  ...(['L', 'R'] as const).flatMap((s) => FINGERS.map(([id, title, bone]) => ({
    id: `${id}.${s}`, title: `${title} finger`, group: s === 'L' ? 'Left hand' as const : 'Right hand' as const, spot: 'finger' as const, side: s, bone: `${bone}${s}`, twin: `${id}.${s === 'L' ? 'R' : 'L'}`,
  }))),
  { id: 'navel', title: 'Navel', group: 'Body', spot: 'navel', side: null, bone: 'spine' },
];
export const placeOf = (id: string): PlaceDef | undefined => PLACES.find((p) => p.id === id);
/** the full rig's bone (rig.json's name) a place's piece rides where the body is skinned on the full rig: the one the
 *  skin under it weighs on most, the same on every body measured (14 Dec 2026, tools/human/scale/jewelslide.mjs; on
 *  its street bone a ring stood 7 mm, up to 19, off the finger the full rig skins, an earring 4 mm off the lobe, a chain
 *  4 mm off the neck; on these 0, 0.1 and 1.1). A ring at its finger's base rides the finger's first bone (the
 *  thumb's second: its first is in the hand); it rode the second while it sat on the second knuckle */
export function fullBoneOf(place: PlaceDef): string {
  const side = place.side ? `.${place.side}` : '';
  switch (place.spot) {
    case 'finger': {
      const n = FULL_FINGER[place.id.slice(0, place.id.indexOf('.')) as keyof typeof FULL_FINGER];
      return `finger${n}-${n === 1 ? 2 : 1}${side}`;
    }
    case 'wrist': return `lowerarm02${side}`;
    case 'neck': return 'spine01';
    case 'navel': return 'spine04';
    default: return 'head';
  }
}
/** each finger's number in the full rig's names (finger<n>-<joint>) */
const FULL_FINGER = { thumb: 1, index: 2, middle: 3, ring: 4, little: 5 } as const;
/** the contract's ring socket of a finger place (the middle of each finger's first bone; the thumb's second) */
const RING_SOCKET: Record<string, string> = { thumb: 'ring1', index: 'ring2', middle: 'ring3', ring: 'ring4', little: 'ring5' };
/** the fingers beside each, whose webs with it make its base (the thumb's with the index finger) */
const BESIDE: Record<string, readonly string[]> = { thumb: ['index'], index: ['middle'], middle: ['index', 'ring'], ring: ['middle', 'little'], little: ['ring'] };
/** how far past its finger's base (the web) a ring's near edge goes (m): 3 mm, where the finger's own skin has left the
 *  web's flare (14 Dec 2026, 6 bodies: at 1 mm a hole that cleared the flare stood 1.3 to 2 mm off the index finger's
 *  sides under the band's middle; at 3 mm 0.3 to 0.5) */
export const RING_EDGE = 0.003;
/**
 * A ring's hole shaped to its finger (14 Dec 2026, Kobina: "scale is down so it circles the finger not exist around
 * it"): the finger's skin cut square to it at HOLE_PLANES planes every HOLE_STEP from the band's near edge, each cut's
 * distance from the frame's origin each of HOLE_WAYS ways round (from -pi about y, x toward z, as atan2(z, x)), the
 * most over the way's sector, one way's spacing either side (HOLE_RAYS rays a way, each the nearest of the skin along
 * it): drawn as a line between two ways it then stands over the skin between them. A round hole fitted to the most of
 * the skin stood 0.7 to 2.7 mm off the finger's narrower sides; one at the mean let the skin through 1 to 3 mm on the
 * thumb and the index finger, whose sections near the base are not round
 */
export const HOLE_PLANES = 12, HOLE_WAYS = 32, HOLE_RAYS = 8, HOLE_STEP = 0.001;
/** the rays' directions round a hole (atan2's way: from -pi, (cos, sin) of each ray's middle), the page's own cos and
 *  sin (wasm/accra-jewel asks the same of them) */
const HOLE_DIR = (() => {
  const M = HOLE_WAYS * HOLE_RAYS, d = new Float64Array(2 * M);
  for (let j = 0; j < M; j++) {
    const a = -Math.PI + (2 * Math.PI * (j + 0.5)) / M;
    d[2 * j] = Math.cos(a); d[2 * j + 1] = Math.sin(a);
  }
  return d;
})();

/** the street skeleton's bones in order (rig.json street.bones: Clay's 18, then the fingers, the left's first) */
export const STREET48 = ['hips', 'spine', 'chest', 'neck', 'head', 'upperArmL', 'forearmL', 'handL', 'upperArmR', 'forearmR', 'handR',
  'thighL', 'shinL', 'footL', 'thighR', 'shinR', 'footR', 'prop',
  ...(['L', 'R'] as const).flatMap((s) => ['thumb', 'index', 'middle', 'ring', 'pinky'].flatMap((f) => [1, 2, 3].map((j) => `${f}${j}${s}`)))] as const;
export const streetBone = (name: string): number => STREET48.indexOf(name as (typeof STREET48)[number]);

// ---- what is worn
export interface WornJewel {
  place: string; piece: string;
  /** its metal's and its stones' colours (linear RGB; none: the piece's own) */
  metal?: RGB; stone?: RGB;
  /** its size over the fit's (1 as fitted: a ring to its finger, an earring as made) */
  size?: number;
  /** moved in its place's frame (m) and turned about its axes (degrees, x then y then z), over the fit */
  at?: V3; turn?: V3;
}
interface Ref { id: string; [k: string]: unknown }
/** the jewellery a DNA's wardrobe keeps */
export function jewelleryOf(wardrobe: readonly Ref[] | undefined): WornJewel[] {
  const e = (wardrobe ?? []).find((r) => r.id === JEWELLERY_ID);
  const list = Array.isArray(e?.worn) ? (e!.worn as unknown[]) : [];
  const num3 = (x: unknown): x is V3 => Array.isArray(x) && x.length === 3 && x.every((v) => typeof v === 'number' && Number.isFinite(v));
  const out: WornJewel[] = [];
  for (const r of list) {
    if (!r || typeof r !== 'object') continue;
    const o = r as Record<string, unknown>;
    if (typeof o.place !== 'string' || typeof o.piece !== 'string' || !placeOf(o.place) || out.some((w) => w.place === o.place)) continue;
    const w: WornJewel = { place: o.place, piece: o.piece };
    if (num3(o.metal)) w.metal = o.metal;
    if (num3(o.stone)) w.stone = o.stone;
    if (typeof o.size === 'number' && Number.isFinite(o.size)) w.size = Math.min(3, Math.max(0.3, o.size));
    if (num3(o.at)) w.at = o.at;
    if (num3(o.turn)) w.turn = o.turn;
    out.push(w);
  }
  return out;
}
/** a DNA's wardrobe with this jewellery in it (its entry dropped when none is worn) */
export function withJewellery<R extends Ref>(wardrobe: readonly R[] | undefined, worn: readonly WornJewel[]): R[] {
  const rest = (wardrobe ?? []).filter((r) => r.id !== JEWELLERY_ID);
  return worn.length ? [...rest, { id: JEWELLERY_ID, worn: worn.map((w) => ({ ...w })) } as unknown as R] : rest;
}

/** the metals and stones offered (linear RGB, the metals' as physically based renderers give them) */
export const METALS: readonly { id: string; name: string; rgb: RGB }[] = [
  { id: 'yellow', name: 'Yellow gold', rgb: [1.0, 0.766, 0.336] },
  { id: 'white', name: 'White gold', rgb: [0.86, 0.85, 0.82] },
  { id: 'rose', name: 'Rose gold', rgb: [0.95, 0.62, 0.52] },
  { id: 'silver', name: 'Silver', rgb: [0.972, 0.96, 0.915] },
  { id: 'steel', name: 'Steel', rgb: [0.56, 0.57, 0.58] },
  { id: 'black', name: 'Black', rgb: [0.06, 0.06, 0.065] },
];
export const STONES: readonly { id: string; name: string; rgb: RGB }[] = [
  { id: 'diamond', name: 'Diamond', rgb: [0.92, 0.95, 1.0] },
  { id: 'ruby', name: 'Ruby', rgb: [0.62, 0.02, 0.06] },
  { id: 'emerald', name: 'Emerald', rgb: [0.02, 0.42, 0.16] },
  { id: 'sapphire', name: 'Sapphire', rgb: [0.03, 0.1, 0.55] },
  { id: 'amethyst', name: 'Amethyst', rgb: [0.35, 0.12, 0.55] },
  { id: 'onyx', name: 'Onyx', rgb: [0.02, 0.02, 0.025] },
];

// ---- the body
/** what the frames are found from: the body at its rest, in base order (the contract's), with what was made on it */
export interface JewelBody {
  pos: ArrayLike<number>; nrm: ArrayLike<number>;
  /** each base vertex's region (BODY_REGIONS' index) */
  labels: ArrayLike<number>;
  /** the regions' order */
  regions: readonly string[];
  /** the base body (the sockets' turns are from it) */
  base: ArrayLike<number>;
  sockets: Record<string, SocketDef>;
  landmarks: Record<string, SurfacePoint>;
  /** the face's landmarks: a base vertex each (face.json) */
  face: Record<string, number>;
  /** the ears' base vertices (face.json's region 'ears', both sides) */
  ears: ArrayLike<number>;
  /** the base mesh's triangles (base vertex ids) */
  tri: ArrayLike<number>;
  /** the skin a chain rests on (any order: the editor's render vertices, the tools' base) */
  skin: { pos: ArrayLike<number>; tri: ArrayLike<number> };
}
export interface PlaceFrame {
  o: V3; x: V3; y: V3; z: V3;
  /** a right side's (x turned): the piece drawn mirrored */
  mirror: boolean;
  /** the street bone that carries it */
  bone: number;
  /** a finger's or the wrist's skin: its radius about y at o (m) */
  radius?: number;
  /** a finger's: its skin's distance from o each of HOLE_WAYS ways round, at HOLE_PLANES planes every HOLE_STEP along y
   *  from o, the planes one after another (-Infinity through a plane that cut none of it) */
  hole?: Float64Array;
  /** a pierced place's: how far the skin's outer face is along z from o (m) */
  surface?: number;
}

const sub = (a: ArrayLike<number>, b: ArrayLike<number>): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a: ArrayLike<number>, b: ArrayLike<number>): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sc = (a: ArrayLike<number>, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a: ArrayLike<number>, b: ArrayLike<number>) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: ArrayLike<number>, b: ArrayLike<number>): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a: ArrayLike<number>) => Math.hypot(a[0], a[1], a[2]);
const unit = (a: ArrayLike<number>): V3 => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
/** `a` made square to the unit `n` */
const flat = (a: ArrayLike<number>, n: ArrayLike<number>): V3 => unit(sub(a, sc(n, dot(a, n))));
const vtx = (P: ArrayLike<number>, v: number): V3 => [P[3 * v], P[3 * v + 1], P[3 * v + 2]];

/** a quaternion's turn of a vector */
function turnBy(q: Quat, v: ArrayLike<number>): V3 {
  const [x, y, z, w] = q, u: V3 = [x, y, z], t = sc(cross(u, v), 2);
  return add(add(v, sc(t, w)), cross(u, t));
}
const conj = (q: Quat): Quat => [-q[0], -q[1], -q[2], q[3]];

/** a socket on this body: its place, the turn from the base body to this one, and its bone's own axes there */
function socket(b: JewelBody, name: string): { o: V3; turn: Quat; bone: Quat } {
  const s = b.sockets[name];
  if (!s) throw new Error(`the contract has no socket ${name}`);
  const at = socketAt(s, b.base, b.pos);
  return { o: at.pos, turn: quatMul(at.quat, conj(s.rest.quat)), bone: at.quat };
}

/** the frame at a place on this body (`b` at its rest) */
export function placeFrame(b: JewelBody, place: PlaceDef): PlaceFrame {
  const bone = streetBone(place.bone), right = place.side === 'R', s = right ? -1 : 1;
  if (bone < 0) throw new Error(`no street bone ${place.bone}`);
  const head = () => socket(b, 'head').turn;
  // (x from y and z: the left's right-handed, the right's mirrored)
  const frame = (o: V3, y: V3, z: V3, surface?: number): PlaceFrame => {
    const zz = unit(z), yy = flat(y, zz), x = cross(yy, zz);
    return { o, x: right ? sc(x, -1) : x, y: yy, z: zz, mirror: right, bone, ...(surface !== undefined ? { surface } : {}) };
  };
  const faceAt = (id: string): { p: V3; n: V3 } => {
    const v = b.face[id];
    if (v === undefined) throw new Error(`the face has no landmark ${id}`);
    return { p: vtx(b.pos, v), n: unit(vtx(b.nrm, v)) };
  };
  const lr = right ? 'r' : 'l';
  switch (place.spot) {
    case 'finger': case 'wrist': return limbFrame(b, place, bone);
    case 'lobe': case 'helix': return earFrame(b, place.spot, right, head(), frame);
    case 'nostril': {
      const t = head(), f = faceAt(`nose-wing-${lr}`);
      return frame(add(f.p, sc(f.n, -0.0008)), turnBy(t, [0, 1, 0]), f.n, 0.0008);
    }
    case 'septum': {
      // (the columella's soft part: a third of the way from where the nose meets the lip to its tip, a little up
      // from its underside)
      const t = head(), up = turnBy(t, [0, 1, 0]), fwd = turnBy(t, [0, 0, 1]), a = faceAt('subnasale'), c = faceAt('nose-tip');
      return frame(add(add(a.p, sc(sub(c.p, a.p), 0.3)), sc(up, 0.0012)), up, fwd);
    }
    case 'brow': {
      // (two thirds of the way from the brow's middle to its outer end)
      const t = head(), a = faceAt(`brow-mid-${lr}`), c = faceAt(`brow-outer-${lr}`);
      const p = add(sc(a.p, 1 / 3), sc(c.p, 2 / 3)), n = unit(add(sc(a.n, 1 / 3), sc(c.n, 2 / 3)));
      return frame(add(p, sc(n, -0.002)), turnBy(t, [0, 1, 0]), n, 0.002);
    }
    case 'lip': {
      const t = head(), f = faceAt('lower-lip'), up = turnBy(t, [0, 1, 0]);
      return frame(add(add(f.p, sc(up, -0.003)), sc(f.n, -0.0025)), up, f.n, 0.0025);
    }
    case 'navel': {
      // (the navel's middle, between its top rim and the dip under it; the rim's own normal looks down into the
      // navel: the body's forward instead (the belly is about flat there))
      const back = socket(b, 'back').turn, fwd = turnBy(back, [0, 0, 1]);
      const mid = sc(add(vtx(b.pos, NAVEL), vtx(b.pos, NAVEL_DIP)), 0.5);
      return frame(add(mid, sc(fwd, -0.002)), turnBy(back, [0, 1, 0]), fwd, 0.002);
    }
    case 'neck': {
      // (the middle of the neck's skin from 1 to 4 cm over the front of its base (its bone is at its back), level
      // with that front)
      const base = landmarkAt(b.landmarks.neckBase, b.pos), t = socket(b, 'back').turn, up = turnBy(t, [0, 1, 0]);
      const neck = b.regions.indexOf('neck');
      let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
      for (let v = 0; v < b.labels.length; v++) {
        if (b.labels[v] !== neck) continue;
        const p = vtx(b.pos, v), h = dot(sub(p, base), up);
        if (h < 0.01 || h > 0.04) continue;
        x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); z0 = Math.min(z0, p[2]); z1 = Math.max(z1, p[2]);
      }
      const n = socket(b, 'neck').o;
      const o: V3 = Number.isFinite(x0) ? [(x0 + x1) / 2, base[1], (z0 + z1) / 2] : [n[0], base[1], n[2]];
      // (its radius: half its least width across, a centimetre at a time from 2 to 8 cm over its base (lower down the
      // region runs out onto the shoulders))
      const across = turnBy(t, [1, 0, 0]), lo = [1, 1, 1, 1, 1, 1].map(() => Infinity), hi = lo.map(() => -Infinity);
      for (let v = 0; v < b.labels.length; v++) {
        if (b.labels[v] !== neck) continue;
        const p = vtx(b.pos, v), k = Math.floor(dot(sub(p, base), up) / 0.01) - 2;
        if (k < 0 || k > 5) continue;
        const a = dot(p, across);
        lo[k] = Math.min(lo[k], a); hi[k] = Math.max(hi[k], a);
      }
      const widths = lo.map((a, k) => hi[k] - a).filter((w) => w > 0.03);
      return { ...frame(o, up, turnBy(t, [0, 0, 1])), radius: widths.length ? Math.min(...widths) / 2 : NECK_RADIUS };
    }
  }
}
/** where the line p + t·d meets the triangle abc (its t), or null (Möller and Trumbore's) */
function rayHit(p: V3, d: V3, a: V3, b: V3, c: V3): number | null {
  const e1 = sub(b, a), e2 = sub(c, a), h = cross(d, e2), det = dot(e1, h);
  if (Math.abs(det) < 1e-12) return null;
  const f = 1 / det, s = sub(p, a), u = f * dot(s, h);
  if (u < 0 || u > 1) return null;
  const q = cross(s, e1), v = f * dot(d, q);
  if (v < 0 || u + v > 1) return null;
  return f * dot(e2, q);
}

/** the navel's top rim on the base mesh, and its dip 9 mm under it */
export const NAVEL = 4116, NAVEL_DIP = 4121;

/** an ear's place: z out of the ear's own plane (its vertices' least spread, outward), y up the head in it; o in the
 *  middle of the ear's thickness where it is pierced (the lobe's: 5.5 mm up from its lowest point; the upper ear's:
 *  4 mm under the rim's top), and how far its outer face is */
function earFrame(b: JewelBody, spot: 'lobe' | 'helix', right: boolean, t: Quat, frame: (o: V3, y: V3, z: V3, surface?: number) => PlaceFrame): PlaceFrame {
  const s = right ? -1 : 1, up = turnBy(t, [0, 1, 0]), out = turnBy(t, [s, 0, 0]), mid = socket(b, 'head').o;
  // (the region has a few strays by the eyes and at the feet: the ear is its points within 7 cm of the lobe)
  const lobe = vtx(b.pos, b.face[`ear-lobe-${right ? 'r' : 'l'}`]), ear: V3[] = [];
  for (let i = 0; i < b.ears.length; i++) { const p = vtx(b.pos, b.ears[i]); if (dot(sub(p, mid), out) > 0 && len(sub(p, lobe)) < 0.07) ear.push(p); }
  if (ear.length < 12) throw new Error('the body has no ear on that side');
  // (the ear's plane: the covariance's least way, by its two greatest found by powers)
  const m = sc(ear.reduce((a, p) => add(a, p), [0, 0, 0] as V3), 1 / ear.length);
  const C = [0, 0, 0, 0, 0, 0, 0, 0, 0];
  for (const p of ear) { const d = sub(p, m); for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) C[3 * i + j] += d[i] * d[j]; }
  const Cv = (v: V3): V3 => [C[0] * v[0] + C[1] * v[1] + C[2] * v[2], C[3] * v[0] + C[4] * v[1] + C[5] * v[2], C[6] * v[0] + C[7] * v[1] + C[8] * v[2]];
  let e1: V3 = up, e2: V3 = turnBy(t, [0, 0, 1]);
  for (let i = 0; i < 40; i++) e1 = unit(Cv(e1));
  for (let i = 0; i < 40; i++) { e2 = Cv(e2); e2 = flat(e2, e1); }
  let n = unit(cross(e1, e2));
  if (dot(n, out) < 0) n = sc(n, -1);
  const y = flat(up, n);
  let p0: V3;
  if (spot === 'lobe') p0 = add(lobe, sc(y, 0.0055));
  else {
    // (the rim's top: the highest of the ear's points whose skin faces up (the region takes in some of the scalp
    // round the ear, which faces out))
    let top: V3 | null = null;
    for (let i = 0; i < b.ears.length; i++) {
      const v = b.ears[i], p = vtx(b.pos, v);
      if (dot(sub(p, mid), out) <= 0 || len(sub(p, lobe)) >= 0.07 || dot(unit(vtx(b.nrm, v)), y) < 0.6) continue;
      if (!top || dot(p, y) > dot(top, y)) top = p;
    }
    p0 = add(top ?? ear[0], sc(y, -0.004));
  }
  // (its outer face there: the outermost the line through p0 along n meets the ear's skin within 8 mm of p0; its
  // thickness from the next it meets, or else a lobe's or a rim's, 3.6 mm and 3 mm: the line often meets one face)
  const inEar = new Set(Array.from(b.ears));
  let lo = Infinity, hi = -Infinity;
  for (let k = 0; k < b.tri.length; k += 3) {
    const i = b.tri[k], j = b.tri[k + 1], l = b.tri[k + 2];
    if (!inEar.has(i) || !inEar.has(j) || !inEar.has(l)) continue;
    const t = rayHit(p0, n, vtx(b.pos, i), vtx(b.pos, j), vtx(b.pos, l));
    if (t !== null && Math.abs(t) < 0.008) { lo = Math.min(lo, t); hi = Math.max(hi, t); }
  }
  if (!Number.isFinite(hi)) hi = 0;
  const half = hi - lo > 0.0012 && hi - lo < 0.008 ? (hi - lo) / 2 : spot === 'lobe' ? 0.0018 : 0.0015;
  return frame(add(p0, sc(n, hi - half)), y, n, half);
}

/** a finger's or a wrist's frame: its socket's bone axis, the back of the hand, and the skin's middle and radius at
 *  the ring's station (a ring's: a quarter of the way down the finger from its first joint; a bracelet's: the wrist) */
function limbFrame(b: JewelBody, place: PlaceDef, bone: number): PlaceFrame {
  const side = place.side!, right = side === 'R';
  const hand = b.regions.indexOf(`hand.${side}`), forearm = b.regions.indexOf(`forearm.${side}`);
  const sk = (n: string) => socket(b, `${n}.${side}`);
  // (the back of the hand: across the knuckles from the little finger to the index, crossed with the fingers' way;
  // the hand's bulk at the knuckles is on the palm's side)
  const ix = sk('ring2'), li = sk('ring5'), across = unit(sub(ix.o, li.o)), along = unit(turnBy(ix.bone, [0, 1, 0]));
  let back = unit(right ? cross(along, across) : cross(across, along));
  {
    const mid = sc(add(ix.o, li.o), 0.5);
    let m = 0, k = 0;
    for (let v = 0; v < b.labels.length; v++) {
      if (b.labels[v] !== hand) continue;
      const r = sub(vtx(b.pos, v), mid);
      if (Math.abs(dot(r, along)) > 0.012) continue;
      m += dot(r, back); k++;
    }
    if (k && m > 0) back = sc(back, -1);
  }
  const spacing = len(sub(sk('ring3').o, sk('ring4').o));
  const fr = (o: V3, y: V3, z: V3, radius: number): PlaceFrame => {
    const zz = flat(z, y), x = cross(y, zz);
    return { o, x: right ? sc(x, -1) : x, y, z: zz, mirror: right, bone, radius };
  };
  if (place.spot === 'wrist') {
    const w = sk('wrist'), y = unit(turnBy(w.bone, [0, 1, 0]));
    const sec = section(b, [hand, forearm], w.o, y, 0.004, 0.06);
    return fr(add(w.o, sec.shift), y, back, sec.radius);
  }
  const f = FINGERS.find(([id]) => place.id.startsWith(`${id}.`))!;
  const s = sk(RING_SOCKET[f[0]]), y = unit(turnBy(s.bone, [0, 1, 0]));
  // (the finger's skin: the hand's vertices in a tube about its axis, as wide as about half the fingers' spacing)
  const cut = f[0] === 'thumb' ? 0.75 * spacing : 0.55 * spacing;
  // (the finger's base: its web with each finger beside it, the hand's skin halfway between their two axes and outside
  // both, the furthest of it along this finger. The ring's near edge goes RING_EDGE past it, where rings are worn
  // (Kobina, 14 Dec 2026: "move the ring to the topmost part of the finger. that's where people wear rings"); it sat a
  // quarter of the finger's reach past the socket, on the second knuckle. None found: the socket, its first bone's middle)
  let web = -Infinity;
  for (const n of BESIDE[f[0]]) {
    const g = sk(RING_SOCKET[n]), gy = unit(turnBy(g.bone, [0, 1, 0]));
    for (let v = 0; v < b.labels.length; v++) {
      if (b.labels[v] !== hand) continue;
      const p = vtx(b.pos, v), r = sub(p, s.o), t = dot(r, y);
      if (t < -0.03 || t > 0.03 || t <= web) continue;
      const df = len(sub(r, sc(y, t))), qg = sub(p, g.o), tg = dot(qg, gy), dg = len(sub(qg, sc(gy, tg)));
      const sep = len(sub(add(s.o, sc(y, t)), add(g.o, sc(gy, tg))));
      if (df > 0.4 * sep && dg > 0.4 * sep && df < 0.6 * sep && dg < 0.6 * sep && Math.abs(df - dg) < 0.1 * sep) web = t;
    }
  }
  const at = add(s.o, sc(y, web > -Infinity ? web + RING_EDGE : 0));
  // (its middle: the skin's cut 2 mm in, found from the axis; the hole's shape round it, sought twice as far out as the
  // finger's skin goes, the nearest of the cut along each ray being the finger's own; its girth, the mean of the hole 2
  // mm in, drawn where a hole has no shape. The vertices' own section's middle went 7 mm aside on one body's middle
  // finger, and the hole's far side out of reach)
  const F = fr(at, y, back, 0), tris = handTris(b, hand);
  const mid = cutMiddle(b, tris, add(at, sc(y, 0.002)), y, F.x, F.z, 2 * cut);
  F.o = add(add(at, sc(F.x, mid[0])), sc(F.z, mid[1]));
  F.hole = holeOf(b, tris, F.o, y, F.x, F.z, 2 * cut);
  let girth = 0;
  for (let k = 0; k < HOLE_WAYS; k++) girth += F.hole[2 * HOLE_WAYS + k];
  F.radius = girth > -Infinity ? girth / HOLE_WAYS : cut * 0.6;
  return F;
}

/** each hand's triangles (any corner in it), once a mesh */
const HAND_TRIS = new WeakMap<object, Map<number, Uint32Array>>();
function handTris(b: JewelBody, hand: number): Uint32Array {
  let m = HAND_TRIS.get(b.tri as object);
  if (!m) HAND_TRIS.set(b.tri as object, (m = new Map()));
  let t = m.get(hand);
  if (!t) {
    const out: number[] = [];
    for (let i = 0; i + 2 < b.tri.length; i += 3) {
      const a = b.tri[i], c = b.tri[i + 1], d = b.tri[i + 2];
      if (b.labels[a] === hand || b.labels[c] === hand || b.labels[d] === hand) out.push(a, c, d);
    }
    m.set(hand, (t = Uint32Array.from(out)));
  }
  return t;
}

/** which of `n` ways round (x, y) is in, from -pi (atan2's way) */
const wayOf = (y: number, x: number, n: number): number => Math.min(n - 1, Math.floor(((Math.atan2(y, x) + Math.PI) / (2 * Math.PI)) * n));

/** the hand's skin (`tris`) cut by the plane at `op` square to y, within `cut` of it: along each of the hole's rays from
 *  (cu, cw) (in x, z) the nearest of the cut, into `d` (Infinity: none) */
function cutRays(b: JewelBody, tris: Uint32Array, op: V3, y: V3, x: V3, z: V3, cut: number, cu: number, cw: number, d: Float64Array): void {
  const M = HOLE_WAYS * HOLE_RAYS, P = [[0, 0, 0], [0, 0, 0], [0, 0, 0]] as V3[], sd = [0, 0, 0], cx = [0, 0], cz = [0, 0];
  d.fill(Infinity);
  for (let i = 0; i < tris.length; i += 3) {
    for (let c = 0; c < 3; c++) { P[c] = vtx(b.pos, tris[i + c]); sd[c] = dot(sub(P[c], op), y); }
    if ((sd[0] < 0 && sd[1] < 0 && sd[2] < 0) || (sd[0] >= 0 && sd[1] >= 0 && sd[2] >= 0)) continue;
    // (where its edges cross the plane, in (x, z) from (cu, cw): two of them)
    let n = 0;
    for (let e = 0; e < 3; e++) {
      const e1 = e === 2 ? 0 : e + 1;
      if (sd[e] < 0 === sd[e1] < 0) continue;
      const t = sd[e] / (sd[e] - sd[e1]), r = sub(add(P[e], sc(sub(P[e1], P[e]), t)), op);
      if (n < 2) { cx[n] = dot(r, x) - cu; cz[n] = dot(r, z) - cw; }
      n++;
    }
    if (n !== 2 || !(Math.hypot(cx[0], cz[0]) < cut) || !(Math.hypot(cx[1], cz[1]) < cut)) continue;
    // (the rays between its ends' ways, the shorter way round)
    let ja = wayOf(cz[0], cx[0], M), jb = wayOf(cz[1], cx[1], M);
    if ((jb - ja + M) % M > M / 2) { const t = ja; ja = jb; jb = t; }
    const span = (jb - ja + M) % M, ex = cx[1] - cx[0], ez = cz[1] - cz[0];
    for (let q = 0; q <= span; q++) {
      const j = (ja + q) % M, dx = HOLE_DIR[2 * j], dz = HOLE_DIR[2 * j + 1], den = dx * ez - dz * ex;
      if (Math.abs(den) < 1e-14) continue;
      const t = (cx[0] * ez - cz[0] * ex) / den, u = (cx[0] * dz - cz[0] * dx) / den;
      if (t > 0 && u >= 0 && u <= 1 && t < d[j]) d[j] = t;
    }
  }
}

/** a finger's middle in the plane at `op` (x, z from it): from the axis, the box of the cut's nearest points along the
 *  hole's rays, three times over from the box's middle (fewer than half the rays meeting it: the last middle) */
function cutMiddle(b: JewelBody, tris: Uint32Array, op: V3, y: V3, x: V3, z: V3, cut: number): [number, number] {
  const M = HOLE_WAYS * HOLE_RAYS, d = new Float64Array(M);
  let cu = 0, cw = 0;
  for (let it = 0; it < 3; it++) {
    cutRays(b, tris, op, y, x, z, cut, cu, cw, d);
    let u0 = Infinity, u1 = -Infinity, w0 = Infinity, w1 = -Infinity, n = 0;
    for (let j = 0; j < M; j++) {
      if (!(d[j] < Infinity)) continue;
      const a = cu + d[j] * HOLE_DIR[2 * j], c = cw + d[j] * HOLE_DIR[2 * j + 1];
      if (a < u0) u0 = a;
      if (a > u1) u1 = a;
      if (c < w0) w0 = c;
      if (c > w1) w1 = c;
      n++;
    }
    if (2 * n < M) break;
    cu = (u0 + u1) / 2; cw = (w0 + w1) / 2;
  }
  return [cu, cw];
}

/** a finger's hole (PlaceFrame.hole): its skin (the hand's triangles) cut by the planes square to y every HOLE_STEP from
 *  o, within `cut` of the axis; along each ray from o the nearest of the cut, each way the most of its sector's rays */
function holeOf(b: JewelBody, tris: Uint32Array, o: V3, y: V3, x: V3, z: V3, cut: number): Float64Array {
  const M = HOLE_WAYS * HOLE_RAYS, out = new Float64Array(HOLE_PLANES * HOLE_WAYS), d = new Float64Array(M);
  for (let p = 0; p < HOLE_PLANES; p++) {
    cutRays(b, tris, add(o, sc(y, p * HOLE_STEP)), y, x, z, cut, 0, 0, d);
    // (each way the most of its sector's rays; a way none of them found, the plane's most)
    let most = -Infinity;
    for (let k = 0; k < HOLE_WAYS; k++) {
      let v = -Infinity;
      for (let q = -HOLE_RAYS / 2; q < (3 * HOLE_RAYS) / 2; q++) {
        const r = d[(k * HOLE_RAYS + q + M) % M];
        if (r < Infinity && r > v) v = r;
      }
      out[p * HOLE_WAYS + k] = v;
      if (v > most) most = v;
    }
    for (let k = 0; k < HOLE_WAYS; k++) if (out[p * HOLE_WAYS + k] === -Infinity) out[p * HOLE_WAYS + k] = most;
  }
  return out;
}

/** the skin of `regions` in a slab `half` thick about the plane through `o` square to `y`, within `cut` of the axis:
 *  its middle (as a move from o, square to y) and its radius about that middle (the most, less a stray 5 %) */
function section(b: JewelBody, regions: number[], o: V3, y: V3, half: number, cut: number): { shift: V3; radius: number } {
  const pts: V3[] = [];
  for (let v = 0; v < b.labels.length; v++) {
    if (!regions.includes(b.labels[v] as number)) continue;
    const r = sub(vtx(b.pos, v), o), t = dot(r, y);
    if (Math.abs(t) > half) continue;
    const q = sub(r, sc(y, t));
    if (len(q) < cut) pts.push(q);
  }
  if (pts.length < 4) return { shift: [0, 0, 0], radius: cut * 0.6 };
  // (its own skin: the nearest point to the middle in each of 16 ways round it, so the next finger's skin, further
  // off, is left out; the middle the box of those, found again twice)
  const u = flat(Math.abs(y[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], y), w = cross(y, u);
  let cu = 0, cw = 0, own: [number, number][] = [];
  for (let it = 0; it < 3; it++) {
    const near: ([number, number, number] | null)[] = new Array(16).fill(null);
    for (const q of pts) {
      const a = dot(q, u) - cu, c = dot(q, w) - cw, d = Math.hypot(a, c);
      const k = Math.min(15, Math.floor(((Math.atan2(c, a) + Math.PI) / (2 * Math.PI)) * 16));
      if (!near[k] || d < near[k]![2]) near[k] = [a + cu, c + cw, d];
    }
    own = near.filter((x): x is [number, number, number] => !!x).map(([a, c]) => [a, c]);
    if (own.length < 3) break;
    let u0 = Infinity, u1 = -Infinity, w0 = Infinity, w1 = -Infinity;
    for (const [a, c] of own) { u0 = Math.min(u0, a); u1 = Math.max(u1, a); w0 = Math.min(w0, c); w1 = Math.max(w1, c); }
    cu = (u0 + u1) / 2; cw = (w0 + w1) / 2;
  }
  const shift = add(sc(u, cu), sc(w, cw));
  return { shift, radius: Math.max(...own.map(([a, c]) => Math.hypot(a - cu, c - cw))) };
}

// ---- the placement
/** the gap left between a ring's hole and the finger's girth (m: none, it hugs the finger, its skin pressed in where
 *  the finger is wider), and a bracelet's and the wrist */
export const RING_ROOM = 0, BRACELET_ROOM = 0.0025;

/** what of a piece its placement reads */
export type PieceOf = Pick<JewelManifest, 'id' | 'kind' | 'hole' | 'sit' | 'fit'>;

/** how a piece sits at a spot before the wearer's own move and turn (degrees x, y, z; m): what the importer's frame
 *  leaves to the place (a ring through a nostril turned into the plane of the nose's wing) */
export interface Seat {
  /** turned about the piece's axes (degrees), then tilted about the place's x (degrees: + brings its +y forward) */
  turn?: V3; tilt?: number;
  /** moved in the place's frame (m); `skin`: moved out to the skin's outer face and this far past it */
  at?: V3; skin?: number;
  size?: number;
}
export const SEAT: Partial<Record<Spot, Partial<Record<string, Seat>>>> = {
  nostril: { 'bead-ring': { turn: [0, 90, 0], size: 0.8 }, 'gem-stud': { size: 0.6 } },
  helix: { 'bead-ring': { turn: [0, 90, 0], size: 0.8 }, horseshoe: { turn: [0, 90, 0], size: 0.8 }, 'gem-stud': { size: 0.8 }, 'cushion-studs': { size: 0.7 } },
  lobe: { 'bead-ring': { turn: [0, 90, 0] }, horseshoe: { turn: [0, 90, 0] }, 'j-curve': { turn: [0, 90, 0] } },
  // (a lip's ring goes up round the lip's edge from under it)
  lip: { 'bead-ring': { turn: [0, 90, 180], size: 0.9 }, 'gem-stud': { size: 0.8 } },
  septum: { 'bead-ring': { turn: [0, 90, 0], tilt: -25, size: 0.9 }, horseshoe: { turn: [0, 90, 0], tilt: -25, size: 0.9 } },
  brow: { 'bead-ring': { turn: [0, 90, 0], size: 0.8 }, barbell: { size: 0.75, skin: 0.0002 } },
  // (its lower ball in the navel, the bar up under the skin, its upper ball on the belly)
  navel: { barbell: { at: [0, 0.0064, 0], skin: -0.0003, size: 0.8 } },
};

/** how a piece sits at a spot: its SEAT there, with Kobina's fit over it field by field (JewelManifest.fit) */
export function seatOf(spot: Spot, m: Pick<JewelManifest, 'id' | 'fit'>): Seat {
  const own = m.fit?.[spot], seat = SEAT[spot]?.[m.id];
  return own ? { ...seat, ...own } : seat ?? {};
}

/** the size a piece is drawn at on a frame: a bracelet's hole to the skin's radius, else as made. A ring is as made
 *  too, its band and its stone a ring's own size; its hole is grown to its finger in the vertex shader (ringGrow; 14 Dec
 *  2026: Kobina, "scale is down so it circles the finger not exist around it": made for a smaller finger and sized up
 *  whole, its band stood 1.1 to 1.6 times as thick round it) */
export function fittedScale(m: Pick<JewelManifest, 'kind' | 'hole'>, f: PlaceFrame): number {
  if (m.kind === 'bracelet' && m.hole && f.radius) return (f.radius + BRACELET_ROOM) / m.hole.inner;
  return 1;
}

/**
 * How far a ring's hole is grown each of HOLE_WAYS ways round its own axis (from -pi, x toward z, in the piece's own
 * units, before its size): its band moved out from its axis until its hole, drawn, is its finger's (placed.ts
 * RING_MAIN: the vertex's way between two of these). The finger's hole (PlaceFrame.hole) over the planes the band covers
 * from its near edge, each of its ways turned as the piece is into the frame, less the band's move aside; a frame with
 * no hole, its girth all round. A ring is rigid: the hole is that outline's smooth oval, out to its furthest
 * (ringRound). Not a ring or no hole: null
 */
export function ringGrow(f: PlaceFrame, m: PieceOf, w: Pick<WornJewel, 'size' | 'at' | 'turn'>, spot: Spot, extra?: { at?: V3; tilt?: number; size?: number }): Float64Array | null {
  if (m.kind !== 'ring' || !m.hole) return null;
  const seat = seatOf(spot, m), inner = m.hole.inner, g = new Float64Array(HOLE_WAYS), rr = HULL_R;
  rr.fill(-Infinity);
  const k = (seat.size ?? 1) * (w.size ?? 1) * (extra?.size ?? 1);
  const at = add(add(seat.at ?? [0, 0, 0], w.at ?? [0, 0, 0]), extra?.at ?? [0, 0, 0]);
  const R = mul(euler([(seat.tilt ?? 0) - (extra?.tilt ?? 0), 0, 0]), euler(add(seat.turn ?? [0, 0, 0], w.turn ?? [0, 0, 0])));
  const hole = f.hole;
  const lo = Math.min(HOLE_PLANES - 1, Math.max(0, Math.floor(at[1] / HOLE_STEP)));
  const hi = Math.min(HOLE_PLANES - 1, Math.max(lo, Math.ceil((at[1] + m.hole.width * k) / HOLE_STEP)));
  for (let i = 0; i < HOLE_WAYS; i++) {
    const a = -Math.PI + (2 * Math.PI * (i + 0.5)) / HOLE_WAYS, c = Math.cos(a), s = Math.sin(a);
    // (the way's direction in the frame)
    const dx = R[0] * c + R[8] * s, dz = R[2] * c + R[10] * s;
    let r = -Infinity;
    if (hole) {
      const u = ((Math.atan2(dz, dx) + Math.PI) / (2 * Math.PI)) * HOLE_WAYS - 0.5, u0 = Math.floor(u), fu = u - u0;
      const k0 = (u0 + HOLE_WAYS) % HOLE_WAYS, k1 = k0 === HOLE_WAYS - 1 ? 0 : k0 + 1;
      for (let p = lo; p <= hi; p++) {
        const h0 = hole[p * HOLE_WAYS + k0], h1 = hole[p * HOLE_WAYS + k1];
        if (h0 === -Infinity) continue;
        const v = h0 * (1 - fu) + h1 * fu;
        if (v > r) r = v;
      }
      const h = Math.hypot(dx, dz);
      if (r > -Infinity && h > 0) r -= (at[0] * dx + at[2] * dz) / h;
    }
    if (r === -Infinity) {
      if (!f.radius) continue;
      r = f.radius;
    }
    rr[i] = r;
  }
  ringRound(rr);
  for (let i = 0; i < HOLE_WAYS; i++) if (rr[i] > -Infinity) g[i] = Math.max((rr[i] + RING_ROOM) / k - inner, -0.5 * inner);
  return g;
}

/** each way's distance to the finger, then its ring's (ringRound), and the hull's corners (one more for the scan) */
const HULL_R = new Float64Array(HOLE_WAYS), HULL_X = new Float64Array(HOLE_WAYS + 1), HULL_Z = new Float64Array(HOLE_WAYS + 1);
/** how many turns round its axis a ring's smooth form keeps (ringRound). Over 6 crowd bodies at rest (ringship), the
 *  thin bands' middles off the skin: 2 (an oval) 0.64 to 1.40 mm, 4 0.39 to 1.12, 6 0.35 to 1.06; the outline itself,
 *  faceted, 0.27 to 0.59. Drawn, 4 is as round as 2 */
const RING_TURNS = 4;
/** each of the ring's ways round its own axis (ringGrow's: from -pi, x toward z): cos and sin of k times its angle,
 *  k = 1 to RING_TURNS, one after another (each from the one before) */
const WAY_C = new Float64Array(HOLE_WAYS * RING_TURNS), WAY_S = new Float64Array(HOLE_WAYS * RING_TURNS);
for (let i = 0; i < HOLE_WAYS; i++) {
  const a = -Math.PI + (2 * Math.PI * (i + 0.5)) / HOLE_WAYS, c = Math.cos(a), s = Math.sin(a);
  WAY_C[i] = c; WAY_S[i] = s;
  for (let k = 1; k < RING_TURNS; k++) {
    const pc = WAY_C[(k - 1) * HOLE_WAYS + i], ps = WAY_S[(k - 1) * HOLE_WAYS + i];
    WAY_C[k * HOLE_WAYS + i] = pc * c - ps * s; WAY_S[k * HOLE_WAYS + i] = ps * c + pc * s;
  }
}
const RING_A = new Float64Array(RING_TURNS), RING_B = new Float64Array(RING_TURNS);
/**
 * A ring is rigid (14 Dec 2026): following the finger's outline way by way, the band was the low finger's own polygon
 * (about eight sides at its base), round its creases and corners, and read as bent wire. The outline round the ring's
 * axis (each way's distance, r, in place) made its convex hull (ringHull), then that hull's smooth form: its mean and
 * its first RING_TURNS turns round the axis, moved out all round until no way of the outline is outside it. Only
 * ever further out than the outline, so the skin is no more through it. Left as it is where a way has no distance or
 * the axis is not inside the outline (a ring moved off its finger)
 */
export function ringRound(r: Float64Array): void {
  if (!ringHull(r)) return;
  const n = HOLE_WAYS, K = RING_TURNS, C = WAY_C, S = WAY_S, A = RING_A, B = RING_B;
  let m0 = 0;
  for (let i = 0; i < n; i++) m0 += r[i];
  const a0 = m0 / n;
  for (let k = 0; k < K; k++) {
    let mc = 0, ms = 0;
    for (let i = 0; i < n; i++) { mc += r[i] * C[k * n + i]; ms += r[i] * S[k * n + i]; }
    A[k] = (2 * mc) / n; B[k] = (2 * ms) / n;
  }
  // (moved out to the hull's furthest way past it: the hull's corners are the outline's own)
  let up = -Infinity;
  for (let i = 0; i < n; i++) {
    let v = a0;
    for (let k = 0; k < K; k++) v += A[k] * C[k * n + i] + B[k] * S[k * n + i];
    const d = r[i] - v;
    if (d > up) up = d;
  }
  for (let i = 0; i < n; i++) {
    let v = a0;
    for (let k = 0; k < K; k++) v += A[k] * C[k * n + i] + B[k] * S[k * n + i];
    r[i] = v + up;
  }
}
/**
 * The outline round a ring's axis (each way's distance, r) made the convex hull of its points and read again along each
 * way, in place (only ever further out). False, r as it was, where a way has no distance or the axis is not inside the
 * outline. The scan starts at the furthest point (on the hull) and goes once round in the ways' order (Graham's, about
 * a point inside)
 */
function ringHull(r: Float64Array): boolean {
  const n = HOLE_WAYS, X = HULL_X, Z = HULL_Z;
  let s0 = 0;
  for (let i = 0; i < n; i++) {
    if (!(r[i] > 0) || r[i] === Infinity) return false;
    if (r[i] > r[s0]) s0 = i;
  }
  let m = 0;
  for (let j = 0; j <= n; j++) {
    const i = (s0 + j) % n, px = r[i] * WAY_C[i], pz = r[i] * WAY_S[i];
    while (m >= 2 && (X[m - 1] - X[m - 2]) * (pz - Z[m - 1]) - (Z[m - 1] - Z[m - 2]) * (px - X[m - 1]) <= 0) m--;
    X[m] = px; Z[m] = pz; m++;
  }
  // (the last is the first again)
  m--;
  if (m < 3) return false;
  for (let i = 0; i < n; i++) {
    const c = WAY_C[i], s = WAY_S[i];
    let t = Infinity;
    for (let e = 0; e < m; e++) {
      const e1 = e + 1 === m ? 0 : e + 1, nx = Z[e1] - Z[e], nz = X[e] - X[e1], den = nx * c + nz * s;
      if (den <= 0) continue;
      const te = (nx * X[e] + nz * Z[e]) / den;
      if (te < t) t = te;
    }
    if (t < Infinity && t > r[i]) r[i] = t;
  }
  return true;
}

const RAD = Math.PI / 180;
function euler(t: ArrayLike<number>): M4 {
  // (x, then y, then z: R = Rz · Ry · Rx)
  const [cx, sx, cy, sy, cz, sz] = [Math.cos(t[0] * RAD), Math.sin(t[0] * RAD), Math.cos(t[1] * RAD), Math.sin(t[1] * RAD), Math.cos(t[2] * RAD), Math.sin(t[2] * RAD)];
  const m = m4();
  m[0] = cz * cy; m[4] = cz * sy * sx - sz * cx; m[8] = cz * sy * cx + sz * sx;
  m[1] = sz * cy; m[5] = sz * sy * sx + cz * cx; m[9] = sz * sy * cx - cz * sx;
  m[2] = -sy; m[6] = cy * sx; m[10] = cy * cx;
  return m;
}

/**
 * The piece's frame to the body's rest: the place's frame, the seat's and the wearer's move and turn, the fitted size
 * times the wearer's (`extra`: a chain's rest, from chainRest), the right side's mirrored
 */
export function placement(f: PlaceFrame, m: PieceOf, w: Pick<WornJewel, 'size' | 'at' | 'turn'>, spot: Spot, extra?: { at?: V3; tilt?: number; size?: number }): M4 {
  const seat = seatOf(spot, m);
  const F = m4();
  F.set([...f.x, 0, ...f.y, 0, ...f.z, 0, ...f.o, 1]);
  const k = fittedScale(m, f) * (seat.size ?? 1) * (w.size ?? 1) * (extra?.size ?? 1), S = m4();
  const at = add(add(seat.at ?? [0, 0, 0], w.at ?? [0, 0, 0]), extra?.at ?? [0, 0, 0]);
  // (a stud's back on the skin; a seat's own depth from it)
  if (m.sit === 'surface') at[2] += f.surface ?? 0;
  if (seat.skin !== undefined) at[2] += (f.surface ?? 0) + seat.skin;
  // (a ring's near edge at its finger's base: the frame's origin)
  if (m.kind === 'ring' && m.hole) at[1] += (m.hole.width / 2) * k;
  const T = m4(); T[12] = at[0]; T[13] = at[1]; T[14] = at[2];
  const turn = add(seat.turn ?? [0, 0, 0], w.turn ?? [0, 0, 0]);
  S[0] = S[5] = S[10] = k;
  // (a right side's frame has its x turned already: the piece through it is drawn as its mirror, the left's twin)
  return mul(mul(mul(mul(F, T), euler([(seat.tilt ?? 0) - (extra?.tilt ?? 0), 0, 0])), euler(turn)), S);
}

/** a placement carried into a pose: the bone's map from the rest (shoes.ts boneMap: street ∘ fromRest) after it */
export function carried(bone: M4, M: M4): M4 { return mul(bone, M); }

// ---- the chain's rest
/** a chain's rest: its move in the neck's frame (m), its tilt about the frame's x (degrees: + brings its front up) and
 *  its size over the size it was made at */
export interface ChainRest {
  at: V3; tilt: number; size: number;
  /** the chain draped over what it rests on (wasm/accra-jewel chain.rs chain_drape, jewelWasm.ts chainDrapeWasm): each
   *  part's move in the chain's own frame, 3 a part (none: drawn as it rests, whole) */
  drape?: Float32Array;
}
/** the tilts a chain is tried at, and the sizes it grows to when it will not go round the neck at its own (to 2.25
 *  since 14 Dec 2026: at the middle level a collar fitted coarse and stood off as drawn, 21 mm over a check shirt, left
 *  a cuban link no rest up to 1.45, so it was drawn at its default place, floating off the neck; it rests at 2.02. A
 *  size that finds none costs few tests: a chain not free over the collar is passed over at its first heights) */
export const CHAIN_TILTS = [0, 8, 16, 24], CHAIN_SIZES = [1, 1.1, 1.2, 1.32, 1.45, 1.6, 1.8, 2, 2.25];
/** the neck's radius the chains are worn at their own size on (the adult women's reference, m): a chain is sized to
 *  the wearer's neck first, as a longer one is bought for a bigger neck */
export const NECK_RADIUS = 0.046;
/**
 * Where a chain rests round the neck: tilted, slid forward or back and dropped from over the shoulders to the lowest it
 * can go without its links going into the skin more than `tol`; of those the one whose points are lowest on the whole
 * (as a chain hangs: down as far as the shoulders and the chest let it); grown only when it will not go round at its
 * own size. `pts` its points in its frame (m); `place` its placement at a tilt and a size before the move
 */
export function chainRest(skin: TriIndex, skinTri: ArrayLike<number>, skinPos: ArrayLike<number>, pts: Float32Array, place: (r: { tilt: number; size: number }) => M4, f: PlaceFrame, tol = 0.0006): ChainRest {
  const n = pts.length / 3, w = [0, 0, 0], q: V3 = [0, 0, 0];
  const world = new Float32Array(3 * n);
  // (whether a point is in the skin, moved by d: the skin's face normal says which side it is)
  const inside = (d: V3): boolean => {
    for (let i = 0; i < n; i++) {
      q[0] = world[3 * i] + d[0]; q[1] = world[3 * i + 1] + d[1]; q[2] = world[3 * i + 2] + d[2];
      const t = skin.closest(q, w, 2);
      if (t < 0) continue;
      const a = 3 * skinTri[t], b = 3 * skinTri[t + 1], c = 3 * skinTri[t + 2];
      const A = [skinPos[a], skinPos[a + 1], skinPos[a + 2]], B = [skinPos[b], skinPos[b + 1], skinPos[b + 2]], C = [skinPos[c], skinPos[c + 1], skinPos[c + 2]];
      const p = [w[0] * A[0] + w[1] * B[0] + w[2] * C[0], w[0] * A[1] + w[1] * B[1] + w[2] * C[1], w[0] * A[2] + w[1] * B[2] + w[2] * C[2]];
      const nn = cross(sub(B, A), sub(C, A)), r = sub(q, p);
      if (dot(r, nn) < 0 && len(r) > tol) return true;
    }
    return false;
  };
  const up = f.y, fwd = f.z, own = Math.min(1.5, Math.max(0.6, (f.radius ?? NECK_RADIUS) / NECK_RADIUS));
  for (const grow of CHAIN_SIZES) {
    const size = own * grow;
    let best: ChainRest | null = null, bestY = Infinity;
    for (const tilt of CHAIN_TILTS) {
      const M = place({ tilt, size });
      let meanY = 0;
      for (let i = 0; i < n; i++) { const p = apply(M, [pts[3 * i], pts[3 * i + 1], pts[3 * i + 2]]); world.set(p, 3 * i); meanY += dot(p, up) / n; }
      for (let k = -6; k <= 8; k++) {
        const slide = sc(fwd, k * 0.006);
        // (from the first height it is free at, from 14 cm over the place, down until it would go in: halved steps)
        let lo = -0.12, hi = 0.14;
        while (hi > 0.06 && inside(add(slide, sc(up, hi)))) hi -= 0.02;
        if (inside(add(slide, sc(up, hi)))) continue;
        for (let it = 0; it < 14; it++) {
          const mid = (lo + hi) / 2;
          if (inside(add(slide, sc(up, mid)))) lo = mid; else hi = mid;
        }
        if (meanY + hi < bestY - 1e-5) {
          bestY = meanY + hi;
          const d = add(slide, sc(up, hi));
          best = { at: [dot(d, f.x), dot(d, f.y), dot(d, f.z)], tilt, size };
        }
      }
    }
    if (best) return best;
  }
  return { at: [0, 0, 0], tilt: 0, size: 1 };
}

/** a chain's points its rest is found by: at most 700 of its own */
export function chainPoints(pos: ArrayLike<number>): Float32Array {
  const nv = pos.length / 3, stride = Math.max(1, Math.ceil(nv / 700)), out = new Float32Array(3 * Math.ceil(nv / stride));
  for (let i = 0, k = 0; i < nv; i += stride, k++) { out[3 * k] = pos[3 * i]; out[3 * k + 1] = pos[3 * i + 1]; out[3 * k + 2] = pos[3 * i + 2]; }
  return out;
}

/** the body's skin the chains rest on: the head's, the neck's, the torso's and the upper arms' triangles near the
 *  neck, indexed (the head's too, so the neck's top is not an open edge a chain over it is taken to be inside) */
export function chainSkin(b: JewelBody, labelsOf: (v: number) => number, o: V3): { index: TriIndex; tri: ArrayLike<number>; pos: ArrayLike<number> } {
  const keep = ['scalp', 'face', 'neck', 'torso', 'upperArm.L', 'upperArm.R'].map((r) => b.regions.indexOf(r));
  const P = b.skin.pos, T = b.skin.tri;
  const ok = (t: number) => [0, 1, 2].every((k) => keep.includes(labelsOf(T[t + k]))) && Math.abs(P[3 * T[t] + 1] - o[1]) < 0.35;
  return { index: new TriIndex(P, T, 0.02, ok), tri: T, pos: P };
}

// ---- the clothes a chain rests on
/** a garment of the outfit as a chain rests on it: its render positions and triangles as fitted at the body's rest, and
 *  how far it stands off them where it is drawn (view.ts garmentPush; m) */
export interface ChainCloth { pos: ArrayLike<number>; tri: ArrayLike<number>; push?: number }
/** the skin under the clothes: how far out along a vertex's normal the clothes are looked for (m), the most gap from
 *  the skin to the first garment over it and from one garment to the next over that (m), and the room a chain is left
 *  over the outermost (m) */
export const DRESS_REACH = 0.12, DRESS_GAP = 0.03, DRESS_ROOM = 0.002;
/** the regions the clothes are looked for over (not the head's: a ray from under the chin meets the chest) */
export const DRESS_REGIONS = ['neck', 'torso', 'upperArm.L', 'upperArm.R'];
const DRESS_CELL = 0.02;

/**
 * The skin a chain rests on with the clothes over it (14 Dec 2026: a herringbone over a red zip-up's collar stood out
 * from the chest as a stiff loop; it had rested on the skin under the garment, the collar over it and its front come
 * out through the chest). Each vertex of the `keep` regions within 35 cm of the neck's height (`oy`) moved out along
 * its normal past the garments over it: of the garments' triangles its normal's line meets within DRESS_REACH, the
 * first within DRESS_GAP of the skin and each next within DRESS_GAP of the one before (a layer over a layer: a garment
 * further off, the chest of a shirt seen from the throat, is not over it), and DRESS_ROOM past the outermost. A vertex
 * no garment is over stays. Each garment's hits are as far out as it is drawn (its `push`), and `room` is left past the
 * outermost (DRESS_ROOM). Without clothes, `pos` itself. The garments' triangles are hashed on 2 cm cells and the
 * line walked out half a cell at a time (as baseLayer.ts rayHits), each triangle met once a vertex.
 */
export function dressedSkin(pos: ArrayLike<number>, nrm: ArrayLike<number>, labels: ArrayLike<number>, keep: readonly number[], clothes: readonly ChainCloth[], oy: number, room = DRESS_ROOM): ArrayLike<number> {
  if (!clothes.length) return pos;
  const key = (i: number, j: number, k: number) => ((i + 512) * 1024 + (j + 512)) * 1024 + (k + 512);
  const grid = new Map<number, number[]>(), at: [number, number][] = [];
  clothes.forEach((g, gi) => {
    const P = g.pos, T = g.tri;
    for (let t = 0; t + 2 < T.length; t += 3) {
      const a = 3 * T[t], b = 3 * T[t + 1], c = 3 * T[t + 2], s = at.length;
      at.push([gi, t]);
      const lo = [0, 0, 0], hi = [0, 0, 0];
      for (let k = 0; k < 3; k++) { lo[k] = Math.floor(Math.min(P[a + k], P[b + k], P[c + k]) / DRESS_CELL); hi[k] = Math.floor(Math.max(P[a + k], P[b + k], P[c + k]) / DRESS_CELL); }
      if (!Number.isFinite(lo[0] + lo[1] + lo[2] + hi[0] + hi[1] + hi[2])) continue;
      for (let i = lo[0]; i <= hi[0]; i++) for (let j = lo[1]; j <= hi[1]; j++) for (let k = lo[2]; k <= hi[2]; k++) {
        const id = key(i, j, k);
        let l = grid.get(id);
        if (!l) grid.set(id, (l = []));
        l.push(s);
      }
    }
  });
  const out = Float32Array.from(pos), met = new Uint32Array(at.length), hits: number[] = [];
  const o = [0, 0, 0], d = [0, 0, 0];
  let mark = 0;
  for (let v = 0; 3 * v + 2 < pos.length; v++) {
    if (!keep.includes(labels[v]) || !(Math.abs(pos[3 * v + 1] - oy) < 0.35)) continue;
    const l = Math.sqrt(nrm[3 * v] * nrm[3 * v] + nrm[3 * v + 1] * nrm[3 * v + 1] + nrm[3 * v + 2] * nrm[3 * v + 2]);
    if (!(l > 0)) continue;
    for (let k = 0; k < 3; k++) { o[k] = pos[3 * v + k]; d[k] = nrm[3 * v + k] / l; }
    if (!Number.isFinite(o[0] + o[1] + o[2] + d[0] + d[1] + d[2])) continue;
    mark++;
    hits.length = 0;
    let cell = NaN;
    for (let s = 0; s <= DRESS_REACH + 1e-9; s += DRESS_CELL / 2) {
      const id = key(Math.floor((o[0] + d[0] * s) / DRESS_CELL), Math.floor((o[1] + d[1] * s) / DRESS_CELL), Math.floor((o[2] + d[2] * s) / DRESS_CELL));
      if (id === cell) continue;
      cell = id;
      const list = grid.get(id);
      if (!list) continue;
      for (const s2 of list) {
        if (met[s2] === mark) continue;
        met[s2] = mark;
        const [gi, t] = at[s2], P = clothes[gi].pos, T = clothes[gi].tri;
        const t0 = rayAlong(o, d, P, 3 * T[t], 3 * T[t + 1], 3 * T[t + 2]);
        if (t0 > 0 && t0 <= DRESS_REACH) hits.push(t0, clothes[gi].push ?? 0);
      }
    }
    if (!hits.length) continue;
    // (the hits by their distance: pairs of it and its garment's push, sorted by the first; the same order as the Rust's
    // stable sort)
    const by: number[] = [];
    for (let i = 0; i < hits.length; i += 2) by.push(i);
    by.sort((a, b) => hits[a] - hits[b]);
    let last = 0, top = 0, over = false;
    for (const i of by) { const h = hits[i]; if (h - last > DRESS_GAP) break; last = h; top = Math.max(top, h + hits[i + 1]); over = true; }
    if (!over) continue;
    for (let k = 0; k < 3; k++) out[3 * v + k] = o[k] + d[k] * (top + room);
  }
  return out;
}
/** where the line o + t·d meets the triangle at a, b, c in P (its t; NaN: not; Möller and Trumbore's, either side) */
function rayAlong(o: ArrayLike<number>, d: ArrayLike<number>, P: ArrayLike<number>, a: number, b: number, c: number): number {
  const e10 = P[b] - P[a], e11 = P[b + 1] - P[a + 1], e12 = P[b + 2] - P[a + 2];
  const e20 = P[c] - P[a], e21 = P[c + 1] - P[a + 1], e22 = P[c + 2] - P[a + 2];
  const h0 = d[1] * e22 - d[2] * e21, h1 = d[2] * e20 - d[0] * e22, h2 = d[0] * e21 - d[1] * e20;
  const det = e10 * h0 + e11 * h1 + e12 * h2;
  if (!(Math.abs(det) >= 1e-12)) return NaN;
  const s0 = o[0] - P[a], s1 = o[1] - P[a + 1], s2 = o[2] - P[a + 2];
  const u = (s0 * h0 + s1 * h1 + s2 * h2) / det;
  if (!(u >= 0 && u <= 1)) return NaN;
  const q0 = s1 * e12 - s2 * e11, q1 = s2 * e10 - s0 * e12, q2 = s0 * e11 - s1 * e10;
  const w = (d[0] * q0 + d[1] * q1 + d[2] * q2) / det;
  if (!(w >= 0 && u + w <= 1)) return NaN;
  return (e20 * q0 + e21 * q1 + e22 * q2) / det;
}

/** a point's map by a placement, packed (the pictures', the editor's gizmo) */
export function mapAll(M: M4, pos: ArrayLike<number>): Float32Array {
  const out = new Float32Array(pos.length);
  for (let i = 0; i < pos.length / 3; i++) out.set(apply(M, [pos[3 * i], pos[3 * i + 1], pos[3 * i + 2]]), 3 * i);
  return out;
}
export { apply, invert, mul, closestBary };
