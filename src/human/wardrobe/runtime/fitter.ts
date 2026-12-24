// fitOutfit (PROMPT §11; Phase I's editor and Phase J's runtime, ADR-0025): an outfit fitted to a body, on the wasm.
// One Fitter holds one Human (the character's bake and pose), one WardrobeBody (the body the fit is on) and the
// garments made ready on their authoring bands' reference bodies. It runs in the wardrobe worker (worker.ts) and in
// Node (tools/human/wardrobe/checks/i.mjs) alike: everything it needs is passed in.
//
// A garment is made ready once (`prepare`): its packed editor level read back to the cloth (cloth.ts), bound on its
// band's reference with the binding HGLD holds (quantised), its skin transferred there for posing, its rings found.
// (The runtime binds again rather than decoding HGLD's binding: the decode wants the authoring cage's blended normals,
// which are the reference body's own; binding it there gives the same quantised binding, ADR-0025.) A fit is then:
// the character baked; each garment, in the outfit's layer order, shaped for this body (a sole along the foot, a brim
// by the head), fitted over what is under it (the stack, §8; a tucked top first, the bottom over it), and moved by its
// ring edits; glasses placed by the head's landmarks (§7.11). Out come each garment's render positions and normals,
// its strain and penetration (the overlays, I2), the drawn triangles, where its rings stand, and the body's triangles
// the outfit hides (each garment's HGLD mask at the editor level, OR'd).
//
// J1's cache: each layer's fit is kept by hash(the DNA, the level, GEN_VERSION, and the garments it is fitted over and
// itself: ids and versions, slots, tucks), §11's key, the layer stack in it as the prefix. The rings are applied after
// the fit and are not in the key (a ring dragged fits nothing). On a change the layers below it are put back on the
// stack as they were (WardrobeGarment.put_on), and only it and those above it are fitted (§11's partial re-fit).
import type * as Accra from '../../../wasm/human/accra_human.js';
import type { ContractJson } from '../../contract';
import { LANDMARKS, landmarkAt, type GarmentDrape, type GarmentRingEdit } from '../../contract';
import { liveCategory } from './live';
import { BaseLayerShape, baseLayerIndices, type BaseLayerData } from '../../baseLayer';
import { categorySpec } from '../format/registry';
import type { GarmentLod, GarmentManifest, AgeBand } from '../format/types';
import { HGLD_FLAG_HIDE_VERTICES } from '../format/lod';
import { detailAt, openingsAt } from '../format/types';
import { applyRings, clothOf, level, RING_REST, ringEdits, ringsOf, seat, seatsOf, stiffen, toRender, vertexNormals, waistOf, type Cloth, type RingPlace, type Rings, type Seats, type Waist } from './cloth';
import { shellScales, type HeelStance } from './heel';

export type Wasm = typeof Accra;

/** the reference bodies' DNA (wasm/accra-human/examples/wardrobe_bodies.rs: sex 0.5, the rest at their defaults) */
export const REFERENCE_DNA: Record<AgeBand, string> = {
  infant: '{"schemaVersion":1,"body":{"age":1,"sex":0.5}}', child: '{"schemaVersion":1,"body":{"age":6,"sex":0.5}}',
  teen: '{"schemaVersion":1,"body":{"age":14,"sex":0.5}}', adult: '{"schemaVersion":1,"body":{"age":30,"sex":0.5}}',
};
/** a reference's DNA: the band's (sex 0.5), or the band's at another sex (Bespoke D5: the women's line is cut on the
 *  sex-0 reference, the men's on the sex-1; wardrobe_bodies.rs bakes the same) */
export function referenceDna(band: AgeBand, sex = 0.5): string {
  return sex === 0.5 ? REFERENCE_DNA[band] : REFERENCE_DNA[band].replace('"sex":0.5', `"sex":${sex}`);
}
/** the reference a garment was made on: its band's, at its sex (manifest authoredOn) */
export const authoredSex = (m: GarmentManifest) => m.authoredOn.sex ?? 0.5;

/** a level corrective's body key under ADR-0030's flag (the top bit: the garment's own) */
const OWN_ID = 0x7fffffff;

/** each garment level's hide over the body's levels as loaded (Fitter.hideOf), dropped when they are cut again */
let hides = new WeakMap<GarmentLod, Uint32Array>();
export const newLevels = (): void => { hides = new WeakMap(); };

export interface GarmentData {
  manifest: GarmentManifest; /** the level fitted (the editor's, 0, unless `level`) */ lod: GarmentLod; level?: number;
  /** placed glasses at a level other than the editor's: the editor level's five anchors' rest positions (the bridge,
   *  the left and right hinges, the left and right tips, 3 floats each; worker.ts), so every level is placed as the
   *  editor's is. Without them, found again on the level (levelAnchors) */
  anchors?: Float32Array;
}
export interface FitItem { garment: GarmentData; slot: string; tucked?: boolean; rings?: Record<string, GarmentRingEdit>; /** its one-time drape (settle.rs) */ drape?: GarmentDrape }

/** the one-time drape's frames of a 60th of a second, and how soft a cloth it is when neither it nor its garment says */
const SETTLE_FRAMES = 40;
/** the covered layers kept let down (a crowd wears the same few over the same few) */
const SUNK_MAX = 24;
export const SETTLE_SOFT = 0.6;
/** cloth covered by a garment over it is not drawn from this far in (m, settle.rs sink): under a loose hem, which rides
 *  up, and under the waistband a top is tucked into, which holds it */
const COVERED = 0.045, COVERED_TUCKED = 0.02;
/** the garments made as shells, and how much of the lining shows inside a hem (m; unline.mjs's band) */
const LINED = /^(top\.|bottom\.|dress|onepiece)/, HEM_BAND = 0.015;
/** two packed masks' either */
const either = (a: Uint32Array | null | undefined, b: Uint32Array | null | undefined): Uint32Array | null => a && b ? a.map((w, i) => w | b[i]) : a ?? b ?? null;
interface Sunk { pos: Float32Array; covered: Uint32Array | null }

export interface FittedGarment {
  id: string; slot: string;
  /** what the view draws it by: its materials, their triangle ranges (its level's groups), its tint slots */
  manifest: GarmentManifest;
  /** render vertices, 3 each (uvs 2, the level's own) */
  positions: Float32Array; normals: Float32Array; uvs: Float32Array;
  /** a render vertex's rigid group (0 the cloth: the rigid groups' overlay) */
  rigid: Uint8Array;
  /** the level's render triangles (its own order: the tuck is a mask over them, so its material ranges hold) */
  index: Uint32Array;
  /** its render triangles not drawn, packed, or null: a tucked top's under the bottom's waist, and what a garment over
   *  it covers (settle.rs sink) */
  tucked: Uint32Array | null;
  /** the fit's strain a render triangle (I2's heat-map), its signed distance to the skin a render vertex (penetration
   *  dots: below 0 inside); empty for placed glasses */
  strain: Float32Array; distance: Float32Array;
  places: RingPlace[];
  /** the body's landmarks as it was fitted (contract.ts LANDMARKS, in the positions' frame): the shoulder prints'
   *  arm (the shoulder's tip, the armpit, the elbow) */
  landmarks: Record<string, number[]>;
  report: Record<string, unknown> | null;
  /** the level's openings, in its render vertices (openingsAt: a coarser level's own, not the manifest's) */
  openings: GarmentManifest['openings'];
  /** how many of the outfit's garments it was fitted over (those on the body's slots, base to outer, before it in the
   *  stack: an untucked top over the bottom 1); 0 for the shoes, a hat, glasses. The view stands a coarse level's
   *  garment off by it (view.ts LAYER_PUSH) */
  under?: number;
}
/** J2: a fitted garment as a skinned mesh on the character's skeleton (the main character's and the close people's):
 *  its rest is the body's street rest, its bones the full rig's (rig.json `bones`; the human worker's pose gives their
 *  matrices, `bones`, street rest to pose), its correctives morph targets whose weights are the body's own keys'
 *  (Human.pose_keys), so the body and its clothes take the same corrective at the same pose. Render vertices (uvs and
 *  index as the level's) */
export interface SkinnedGarment {
  id: string;
  position: Float32Array; normal: Float32Array;
  /** `influences` bones and weights a render vertex */
  influences: number; skinIndex: Uint16Array; skinWeight: Float32Array;
  /** a morph a body corrective key that moves it (`key` the key's index in pose_keys), sparse over render vertices */
  morphs: { key: number; index: Uint32Array; delta: Float32Array }[];
  /** placed glasses: carried by one bone (the street rig's head), no weights */
  bone: number | null;
}

export interface FitResult {
  garments: FittedGarment[]; /** the editor's body render triangles hidden, packed */ hidden: Uint32Array; issues: string[]; ms: number;
  /** J1: the items fitted anew (their indices in `items`), and those the cache gave back */
  fitted: number[]; reused: number[];
}

/** a layer's fit as the cache keeps it (before its rings) */
interface Kept { pos: Float32Array; strain: Float32Array; distance: Float32Array; report: Record<string, unknown> | null; bytes: number; measured: boolean }

/** what a fit gives besides the garments: `measure` (the editor's overlays and reports, I2: the strain, the
 *  penetration distances, the §14 report; 5–20 ms a garment) or not (the game's: the fit alone, §13.1) */
export interface FitOptions {
  measure?: boolean;
  /** a ring's drag: each garment hides its mask as made, its rings' change to it left to the fit when the drag ends
   *  (that change is F1's rays from the cloth as edited, 30–50 ms a garment) */
  quickHide?: boolean;
}

/** J6: the hide tuned for the street's packed people (WardrobeGarment.hide_tuned): the cloth met `extra` m beyond the
 *  template's hideDistance, the slit's views within `slitDeg` of the normal (the editor's 80) */
export interface StreetHide { extra: number; slitDeg: number }
/** the street's (ADR-0026): what Phase J measured on the archetypes (tools/human/wardrobe/street_pack.mjs) */
export const STREET_HIDE: StreetHide = { extra: 0.02, slitDeg: 45 };

/** cyrb53: a 53-bit string hash, as hex */
export function hash53(s: string, seed = 0): string {
  let h1 = 0xdeadbeef ^ seed, h2 = 0x41c6ce57 ^ seed;
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677); }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16);
}

/** the cache's size: the fits kept, by their arrays' bytes, the least recently used dropped first */
export const FIT_CACHE_BYTES = 64 << 20;

interface Prepared {
  key: string; data: GarmentData; band: AgeBand;
  /** the cloth (cloth.ts): the `?clothes=ts` Fitter's; the Rust one's made from `C` only where a TypeScript path asks
   *  for it (clothIn: the pose's `ts` A/B) */
  cloth: Cloth | null;
  /** the Rust Fitter's cloth and what is done to a fit after the wasm's (clothfit.rs ClothFit: its rings, seats and
   *  waist), shared as X is by the worker's people (made once a garment level, freed with the store's) */
  C: Accra.ClothFit | null;
  /** the reference's sex (authoredOn.sex, 0.5 when it gives none) */
  sex: number;
  /** the wearer's DNA it was made on (authoredOn.dna: the Make section's), or none for a band's reference */
  dna?: string;
  X: Accra.WardrobeGarment | null; E: Accra.WardrobeEyewear | null;
  /** placed glasses: the cloth's vertices (the solve's are more when the editor's anchors were added after them) */
  nE?: number;
  /** the rings (cloth.ts ringsOf); the Rust Fitter's their names alone (`ringEdits` reads no more: the rest is C's) */
  rings: Rings; loops: { name: string; loop: (number | undefined)[] }[];
  soles: { id: number; side: number }[]; shells: { id: number; side: number }[]; brim: { id: number; rim: Uint32Array } | null;
  /** the base vertices it covers on its reference (its `hide`), for a top tucked into it */
  covered: Uint32Array | null;
  /** a top's tuck mask by the bottom's key */
  tuck: Map<string, Uint32Array>;
  /** the editor level's lining, its triangles not drawn (settle.rs lining; the street's levels were cut without it:
   *  tools/human/wardrobe/unline.mjs) */
  lining?: Uint32Array;
  /** the pieces lying on its cloth (pockets, flaps, a zip, a placket, buttons), put back over it after each fit
   *  (cloth.ts seatsOf); none for shoes, hats and glasses, whose rigid parts the fit shapes (the Rust Fitter's in C) */
  seats: Seats | null;
  /** a bottom's waist as made (its line, the band under it, its belt), its line put back after each fit (cloth.ts
   *  level; the Rust Fitter's in C) */
  waist: Waist | null;
}

/** a layer's fit with its rings' edits (fitter.ts ringed) */
interface Ringed { pos: Float32Array; places: RingPlace[]; positions: () => Float32Array; normals: () => Float32Array }

/** the Rust Fitter's cloth as cloth.ts has it, made from its ClothFit where a TypeScript path wants it */
const clothIn = (p: Prepared): Cloth => (p.cloth ??= { pos: p.C!.pos(), tri: p.C!.tri(), group: p.C!.group(), of: p.C!.of(), first: p.C!.first() });
const EMPTY_U32 = new Uint32Array(0), EMPTY_F32 = new Float32Array(0), EMPTY_F64 = new Float64Array(0);
/** a garment's openings' render vertex ids for the wasm: one that is no index of the cloth's (undefined in
 *  `cloth.of[r]`) as 0xffffffff, which clothfit.rs reads as undefined */
const ids32 = (ops: GarmentManifest['openings']) => {
  const ids = new Uint32Array(ops.reduce((a, o) => a + o.loopVertexIds.length, 0)), lengths = new Uint32Array(ops.length);
  let k = 0;
  ops.forEach((o, i) => { lengths[i] = o.loopVertexIds.length; for (const r of o.loopVertexIds) ids[k++] = Number.isInteger(r) && r >= 0 && r < 0xffffffff ? r : 0xffffffff; });
  return { ids, lengths };
};
/** a place's numbers (clothfit.rs PLACE): centre 3, frame 9, radii 2, box 3, has a box */
const PLACE = 18;
/** the rings' places from ClothFit.ring_fit's numbers, as placeRings makes them */
const placesOf = (r: Rings, f: Float64Array): RingPlace[] => r.defs.map((d, i) => {
  const o = PLACE * i;
  const p: RingPlace = { name: d.name, centre: [f[o], f[o + 1], f[o + 2]], frame: Array.from(f.subarray(o + 3, o + 12)), radii: [f[o + 12], f[o + 13]] };
  if (f[o + 17]) p.box = [f[o + 14], f[o + 15], f[o + 16]];
  return p;
});
/** the rings' edits for ClothFit.ring_fit: 10 a ring in the rings' order (ringAffine's `e`, its 10th `?? 1`) */
const editsOf = (r: Rings, edits: Record<string, GarmentRingEdit>): Float64Array => {
  const out = new Float64Array(10 * r.defs.length);
  // (a number a typed array's store makes of each, as the TypeScript's sums read them: undefined NaN)
  r.defs.forEach((d, i) => { const e: ArrayLike<number | undefined> = edits[d.name] ?? RING_REST; for (let k = 0; k < 9; k++) out[10 * i + k] = e[k] as number; out[10 * i + 9] = e[9] ?? 1; });
  return out;
};

interface Body {
  pos: Float32Array; lm: Record<string, number[]>; lmJson: string;
  /** under 18, what the garments go over: the body with the base layer's shape on it (W12) */
  over?: Float32Array;
}
/** the base layer as the contract has it (contract.bin's field a base vertex, contract.json's iso and offset) */
export interface FitBaseLayer { field: Float32Array; iso: number; offset: number }

const lmOf = (c: ContractJson, pos: ArrayLike<number>) => {
  const lm: Record<string, number[]> = {};
  for (const name of LANDMARKS) { const p = c.landmarks[name]; if (p) lm[name] = landmarkAt(p, pos); }
  return lm;
};
/** J6, the street's hide: the foot inside a shoe, a side at a time (x's sign, the body's midline at 0), is what is
 *  below the collar (a quarter of the way up its opening loop's heights, or 3 cm under the shoe's top if it has none) by a centimetre and
 *  within the shoe's footprint; §7.8's rays find the shell's lining near the foot open at the collar, and the sole's
 *  gap, and leave half of it drawn, which on the street shows through the shell as the people walk */
function footInShoe(covered: Uint32Array, body: Float32Array, shoe: Float32Array, loops: { name: string; loop: number[] }[]): void {
  for (const side of [-1, 1]) {
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (let v = 0; v < shoe.length; v += 3) {
      if (Math.sign(shoe[v]) !== side) continue;
      for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], shoe[v + a]); hi[a] = Math.max(hi[a], shoe[v + a]); }
    }
    if (!Number.isFinite(lo[0])) continue;
    let collar = hi[1] - 0.03;
    for (const o of loops) {
      if (!o.loop.length || Math.sign(shoe[3 * o.loop[0]]) !== side) continue;
      // (a quarter of the way up the loop's heights: a collar dips at the tongue, and an imported loop can run down
      // the lacing)
      const ys = o.loop.map((v) => shoe[3 * v + 1]).sort((a, b) => a - b);
      collar = ys[Math.floor(ys.length / 4)];
    }
    for (let b = 0; 3 * b < body.length; b++) {
      const x = body[3 * b], y = body[3 * b + 1], z = body[3 * b + 2];
      if (Math.sign(x) === side && y < collar - 0.01 && x > lo[0] - 0.005 && x < hi[0] + 0.005 && z > lo[2] - 0.005 && z < hi[2] + 0.005) covered[b >> 5] |= 1 << (b & 31);
    }
  }
}

/** the most wearers' bodies kept baked (the Make section's garments are made on the character's own body) */
const WEARERS_MAX = 4;
/** the most garments kept made ready (bound on their references) at once */
const READY_MAX = 48;
/** the fits set aside for switches kept (Fitter.stage): the newest, and the one before it while its first pose is on
 *  its way */
const STAGED_MOST = 2;
/** the stack's order: base, inner, mid, outer, then what attaches */
const SLOT_ORDER = ['base', 'inner', 'mid', 'outer', 'feet', 'head', 'face'];
/** the slots a garment of the body's is on (a garment there is fitted over those before it) */
const BODY_SLOTS = new Set(['base', 'inner', 'mid', 'outer']);

/** garments made ready once a worker for all the people in it (Adam's pool, 13 Dec 2026): a garment, its binding and its
 *  skin are made on its reference and the same for everyone, so each person's Fitter takes a fork of the worker's
 *  (WardrobeGarment.fork: shared in the wasm, not copied; what a fit makes on a body is the fork's own). A garment no
 *  person holds a fork of is kept for the next who wears it, the least recently used of those let go past `spare` */
export class ReadyStore {
  private readonly made = new Map<string, Prepared>();
  private readonly users = new Map<string, number>();
  constructor(private readonly spare = 16) {}
  /** the worker's garment made ready, a fork of it for one more person (null: none made yet) */
  take(key: string): Prepared | null {
    const m = this.made.get(key);
    if (!m) return null;
    this.made.delete(key); this.made.set(key, m);
    this.users.set(key, (this.users.get(key) ?? 0) + 1);
    return { ...m, X: m.X!.fork(), covered: null, tuck: new Map() };
  }
  /** a garment just made ready (by the Fitter that wants it): kept as the worker's, and a fork of it to that Fitter */
  put(key: string, m: Prepared): Prepared {
    this.made.set(key, m);
    let free = 0;
    for (const k of this.made.keys()) if (!this.users.get(k)) free++;
    for (const [k, q] of this.made) {
      if (free <= this.spare) break;
      if (q === m || this.users.get(k)) continue;
      q.X?.free(); q.C?.free();
      this.made.delete(k); this.users.delete(k);
      free--;
    }
    return this.take(key)!;
  }
  /** a person's fork let go */
  release(key: string): void {
    const n = (this.users.get(key) ?? 0) - 1;
    if (n > 0) this.users.set(key, n); else this.users.delete(key);
  }
  /** the garments kept and how many of them are worn by someone */
  stats(): { kept: number; worn: number } { return { kept: this.made.size, worn: this.users.size }; }
}

export class Fitter {
  private readonly refs = new Map<string, Body>();
  private readonly ready = new Map<string, Prepared>();
  private current: { dna: string; body: Body; street: boolean; fromRest: Float32Array | null } | null = null;
  /** the last fit, for posing: each garment's ringed fit, and its street rest once reposed */
  private last: { prepared: Prepared[]; fitted: Float32Array[]; reposed: boolean; stance?: HeelStance | null } | null = null;
  /** the last stance measured: the body, the shoe and G3's heels (for a coarser level of the same shoe) */
  private stood: { dna: string; shoe: string; heels: { pitch: number; ball: number[]; heelHeight: number | null; ballSole: number | null }[] } | null = null;
  /** J1: the layers' fits by their keys (a Map keeps the order they were last used in) */
  private readonly kept = new Map<string, Kept>();
  private keptBytes = 0;
  private dnaHash = { dna: '', hash: '' };
  /** K4 (4a): a garment's hide by F1's rays at the editor's level, as fitted (by its layer's key) and as edited (with
   *  its own edits): the last few kept */
  private readonly rayHides = new Map<string, Uint32Array>();

  constructor(
    private readonly js: Wasm, private readonly human: Accra.Human, private readonly W: Accra.WardrobeBody,
    private readonly R: Accra.WardrobeRig, private readonly contract: ContractJson, private readonly baseVertices: number,
    /** the street rig's head (Clay's B.head): placed glasses are carried by it when posed */
    private readonly headBone: number,
    /** the Human the reference bodies are baked on: without the face, as the pack's were (wardrobe_bodies.rs). The
     *  character's Human has the face loaded, as the editor's has: the face's presets and sculpt move the neck and the
     *  shoulders' tops (up to 17 mm), so a body baked without it is not the body drawn. Defaults to `human` */
    private readonly refHuman: Accra.Human = human,
    /** the base layer, so that under 18 the garments go over it as the editor draws it (null: over the skin) */
    private readonly baseLayer: FitBaseLayer | null = null,
    /** the worker's garments made ready, shared by its people's Fitters (null: this Fitter makes its own) */
    private readonly store: ReadyStore | null = null,
    /** `?clothes=ts`: the fitting's loops in TypeScript (cloth.ts, these files' own), as before their Rust port
     *  (clothfit.rs: the same answer to the byte; Adam at scale, 13 Dec 2026). The worker's store keeps each way's apart */
    private readonly ts = false,
  ) {}

  /** the body W holds (its skin's distance field and cage are made on set: 1.3 ms, so not made again for the same) */
  private wHolds: Float32Array | null = null;
  private setW(pos: Float32Array): void {
    if (this.wHolds === pos) return;
    this.W.set(pos);
    this.wHolds = pos;
  }

  /** the base layer's shape on the base mesh (the stage's BaseLayerShape on the base's own triangles, each its own
   *  render vertex), made once */
  private layerShape: BaseLayerShape | null = null;
  /** the same in Rust (clothfit.rs OverLayer, its shape finish.rs's twin of BaseLayerShape) */
  private layerRs: Accra.OverLayer | null = null;
  /** the layers let down under what is worn over them, by their own keys and those over them */
  private readonly sunk = new Map<string, Sunk>();
  /** the body the garments go over under 18: the skin with the base layer's shape on it, as the stage draws it (it
   *  lifts the skin by the offset and bridges the hollows, up to 12 mm under the arms). Over 18, null */
  private overLayer(dna: string, pos: Float32Array): Float32Array | undefined {
    const b = this.baseLayer;
    if (!b) return undefined;
    const age = Number((JSON.parse(dna) as { body?: { age?: unknown } }).body?.age);
    if (!this.js.wardrobe_base_layer_required(age)) return undefined;
    if (!this.ts) return (this.layerRs ??= new this.js.OverLayer(this.W.triangles(), this.baseVertices, b.field.subarray(0, this.baseVertices), b.iso, b.offset)).apply(pos);
    const tri = this.W.triangles(), n = this.baseVertices;
    if (!this.layerShape) {
      const field = b.field.subarray(0, n), { layer, exposed } = baseLayerIndices(tri, tri.length, field, b.iso);
      // (the base's vertices are their own render vertices here: the shape reads nothing of the data but `src`)
      const data = { src: Uint32Array.from({ length: n }, (_, i) => i) } as unknown as BaseLayerData;
      this.layerShape = new BaseLayerShape(data, layer, n, field, exposed);
    }
    const out = pos.slice(), nrm = new Float32Array(3 * n);
    this.layerShape.apply(pos, vertexNormals(pos, tri, n), out, nrm, b.offset);
    return out;
  }

  /** a DNA baked into a Human (the character's, or the references'): the base vertices' positions and the landmarks */
  private bake(dna: string, h: Accra.Human = this.human): Body {
    const r = JSON.parse(h.set_dna(dna)) as { ok: boolean; refused?: string };
    if (!r.ok) throw new Error(`the DNA was refused: ${r.refused ?? JSON.stringify(r)}`);
    h.bake();
    const pos = this.js.wardrobe_body_morphed(h, this.baseVertices);
    const lm = lmOf(this.contract, pos);
    return { pos, lm, lmJson: JSON.stringify(lm) };
  }

  /** a band's reference body at a sex, or the wearer's body a garment was made on (its DNA: the Make section's),
   *  baked once; the Human is baked again at the character after */
  private reference(band: AgeBand, sex = 0.5, dna?: string): Body {
    const k = dna ?? `${band}@${sex}`;
    let b = this.refs.get(k);
    if (!b) {
      b = this.bake(dna ?? referenceDna(band, sex), this.refHuman);
      // (the wearers' bodies bounded: a remake after each body edit is a new one; the bands' references are kept)
      if (dna) {
        const worn = [...this.refs.keys()].filter((x) => x.startsWith('{'));
        for (const x of worn.slice(0, Math.max(0, worn.length - WEARERS_MAX + 1))) this.refs.delete(x);
      }
      this.refs.set(k, b);
      if (this.refHuman === this.human) this.current = null;
    }
    return b;
  }

  /** the character baked (again only when its DNA changed) */
  private character(dna: string): Body {
    if (this.current?.dna !== dna) {
      const body = this.bake(dna);
      body.over = this.overLayer(dna, body.pos);
      this.current = { dna, body, street: false, fromRest: null };
    }
    return this.current.body;
  }

  /** a garment made ready: bound and skinned on its reference (once a garment and version; with the worker's store,
   *  once a worker, this person's a fork of it: glasses, whose placing is not a garment's, each Fitter its own) */
  prepare(g: GarmentData): Prepared {
    const m = g.manifest, key = `${m.id}@${m.version}#${g.level ?? 0}`;
    const had = this.ready.get(key);
    // (the newest last: the oldest are freed past READY_MAX, fit)
    if (had) { this.ready.delete(key); this.ready.set(key, had); return had; }
    const st = categorySpec(m.category).fit !== 'landmark' ? this.store : null, sk = this.storeKey(key);
    const p = st ? st.take(sk) ?? st.put(sk, this.make(g, key)) : this.make(g, key);
    this.ready.set(key, p);
    return p;
  }

  /** the store's key of a garment level: each way's its own (a Prepared of one is not the other's) */
  private storeKey(k: string): string { return this.ts ? `${k}:ts` : k; }

  /** a garment let go by this person (its fork, or its own; the store's ClothFit is the store's to free) */
  private letGo(k: string, q: Prepared): void {
    q.X?.free(); q.E?.free();
    if (q.X && this.store && categorySpec(q.data.manifest.category).fit !== 'landmark') this.store.release(this.storeKey(k));
    else q.C?.free();
  }

  /** a garment made ready on its reference (prepare's) */
  private make(g: GarmentData, key: string): Prepared {
    return this.ts ? this.makeTs(g, key) : this.makeRs(g, key);
  }

  /** make, its loops in Rust (clothfit.rs ClothFit: clothOf, ringsOf, seatsOf, waistOf, levelAnchors; the garment and
   *  the glasses made on its cloth in the wasm) */
  private makeRs(g: GarmentData, key: string): Prepared {
    const m = g.manifest;
    const js = this.js, band = m.authoredOn.band, sex = authoredSex(m), spec = categorySpec(m.category);
    const C = new js.ClothFit(g.lod.positions, g.lod.indices, g.lod.rigidGroup, g.lod.vertices);
    try {
      const ref = this.reference(band, sex, m.authoredOn.dna);
      const ops = openingsAt(m, g.level ?? 0), { ids, lengths } = ids32(ops);
      // (each opening's cloth vertices, each once in the order met: [count, ids...] an opening, 0xffffffff undefined)
      const flat = C.loops(ids, lengths), loops: Prepared['loops'] = [];
      for (let i = 0, k = 0; i < ops.length; i++) {
        const c = flat[k++], loop: (number | undefined)[] = new Array(c);
        for (let j = 0; j < c; j++) { const v = flat[k++]; loop[j] = v === 0xffffffff ? undefined : v; }
        if (c >= 3) loops.push({ name: ops[i].name, loop });
      }
      C.set_rings(ids, lengths);
      const rings: Rings = { defs: [...ops.map((o) => ({ name: o.name, loop: EMPTY_U32 })), { name: 'whole', loop: EMPTY_U32 }], ring: new Uint8Array(0), share: EMPTY_F32 };
      const p: Prepared = { key, data: g, cloth: null, C, band, sex, dna: m.authoredOn.dna, X: null, E: null, rings, loops, soles: [], shells: [], brim: null, covered: null, tuck: new Map(), seats: null, waist: null };
      if (spec.fit === 'landmark') {
        if (!m.eyewear) throw new Error(`${m.id}: glasses without their hinges (manifest eyewear)`);
        const e = m.eyewear, n = C.vertices();
        p.nE = n;
        if (g.level && g.anchors?.length === 15) p.E = C.eyewear(g.anchors, Uint32Array.from([n, n + 1, n + 2, n + 3, n + 4]), ref.lmJson);
        else p.E = C.eyewear(EMPTY_F32, g.level ? C.level_anchors() : C.cloth_ids(Uint32Array.from([e.bridgeAnchor, e.hingeL, e.hingeR, e.templeTipL, e.templeTipR])), ref.lmJson);
      } else {
        const scaled = Uint8Array.from(m.rigidGroups.filter((r) => r.mode === 'rigidScaled').map((r) => r.id));
        const X = C.garment(scaled, Uint32Array.from(loops.flatMap((o) => o.loop) as number[]), m.category, m.fitTemplate);
        X.set_level(g.level ?? 0);  // (the stack's fit over the coarse levels runs near to far: Adam at scale, 14 Dec 2026)
        // (a remeshed street level bound at its own detail, 0: its cloth itself to the cage; Adam at scale, items 3 and 4)
        const dt = detailAt(m, g.level ?? 0);
        if (dt !== undefined) X.set_detail(dt);
        if (loops.length) X.set_openings(JSON.stringify(loops));
        if (m.category === 'footwear') {
          X.set_anchored(Uint8Array.from(m.rigidGroups.filter((r) => (spec.anchored ?? []).some((a) => r.name.startsWith(a))).map((r) => r.id)));
          X.set_toe_stiffness(m.heel?.toeStiffness ?? 0.6);
          p.soles = m.rigidGroups.filter((r) => r.name.startsWith('sole.')).map((r) => ({ id: r.id, side: r.name.endsWith('L') ? 1 : -1 }));
          p.shells = m.rigidGroups.filter((r) => r.name.startsWith('shell.')).map((r) => ({ id: r.id, side: r.name.endsWith('L') ? 1 : -1 }));
        }
        if (m.category === 'headwear.hat') {
          const brim = m.rigidGroups.find((r) => r.name === 'brim'), rim = loops.find((o) => o.name === 'rim');
          if (brim && rim) p.brim = { id: brim.id, rim: Uint32Array.from(rim.loop as number[]) };
        }
        if (spec.part === 'top' || spec.part === 'bottom') C.set_seats(ref.pos);
        const wb = spec.waistband, wl = wb && loops.find((o) => o.name === wb.opening);
        if (wb && wl) {
          const lod = m.lods.find((l) => l.vertexCount === g.lod.vertices && l.triangleCount * 3 === g.lod.indices.length);
          const belt = (lod?.groups ?? []).filter((x) => /belt/i.test(m.materials[x.material]?.name ?? '')).flatMap((x) => [x.first, x.count]);
          C.set_waist(Uint32Array.from(wl.loop as number[]), wb.width, Uint32Array.from(belt));
        }
        this.setW(ref.pos);
        X.bind(this.W, true);
        X.transfer_skin(this.W, this.R, ref.lmJson);
        if (m.recipe) X.set_correctives(4);
        const own = g.lod.correctives.filter((c) => c.bodyCorrectiveId >>> 31);
        if (own.length) {
          const all = new Uint32Array(own.reduce((a, c) => a + c.vertexIds.length, 0));
          own.reduce((at, c) => (all.set(c.vertexIds, at), at + c.vertexIds.length), 0);
          X.set_own_correctives(Uint32Array.from(own, (c) => c.bodyCorrectiveId & OWN_ID), Uint32Array.from(own, (c) => c.vertexIds.length),
            C.cloth_ids(all), Float32Array.from(own.flatMap((c) => Array.from(c.deltas))));
        }
        if (!g.level && LINED.test(m.category)) p.lining = X.lining_rest(this.W, HEM_BAND, Uint32Array.from(loops.flatMap((o) => o.loop.filter((v) => v !== undefined)) as number[]));
        if (this.store) X.lean();
        p.X = X;
      }
      this.last = null;
      return p;
    } catch (e) { C.free(); throw e; }
  }

  /** make, in TypeScript (`?clothes=ts`) */
  private makeTs(g: GarmentData, key: string): Prepared {
    const m = g.manifest;
    const js = this.js, cloth = clothOf(g.lod), band = m.authoredOn.band, sex = authoredSex(m), spec = categorySpec(m.category);
    const ref = this.reference(band, sex, m.authoredOn.dna);
    // (the level's own openings: a coarser level's vertices are its own, openingsAt)
    const ops = openingsAt(m, g.level ?? 0);
    const loops = ops.map((o) => ({ name: o.name, loop: [...new Set(o.loopVertexIds.map((r) => cloth.of[r]))] })).filter((o) => o.loop.length >= 3);
    const p: Prepared = { key, data: g, cloth, C: null, band, sex, dna: m.authoredOn.dna, X: null, E: null, rings: ringsOf(ops, cloth), loops, soles: [], shells: [], brim: null, covered: null, tuck: new Map(), seats: null, waist: null };
    if (spec.fit === 'landmark') {
      if (!m.eyewear) throw new Error(`${m.id}: glasses without their hinges (manifest eyewear)`);
      const e = m.eyewear, part = Uint8Array.from(cloth.group, (x) => Math.max(0, x - 1));
      // (the manifest's anchors are the editor level's vertices: a coarser level numbers its own, and its cut may drop
      // them. Read through its numbering they were past its end, all five vertex 0, the temples aimed from nowhere:
      // Kobina, 28 Nov 2026, "after viewing a lower LOD ... the eyewear got messed up". The editor's anchors are added
      // after the level's own vertices, each with its part, and solved with them: each part moves as on the editor
      // level (a coarse level's temple may have no hinge or tip of its own left: its length scaled from nothing)
      const n = cloth.pos.length / 3;
      p.nE = n;
      if (g.level && g.anchors?.length === 15) {
        const pos = new Float32Array(3 * n + 15), parts = new Uint8Array(n + 5);
        pos.set(cloth.pos); pos.set(g.anchors, 3 * n); parts.set(part); parts.set([0, 1, 2, 1, 2], n);
        p.E = new js.WardrobeEyewear(pos, parts, Uint32Array.from([n, n + 1, n + 2, n + 3, n + 4]), ref.lmJson);
      } else {
        const ids = g.level ? levelAnchors(cloth) : Uint32Array.from([e.bridgeAnchor, e.hingeL, e.hingeR, e.templeTipL, e.templeTipR], (r) => cloth.of[r]);
        p.E = new js.WardrobeEyewear(cloth.pos, part, ids, ref.lmJson);
      }
    } else {
      const scaled = Uint8Array.from(m.rigidGroups.filter((r) => r.mode === 'rigidScaled').map((r) => r.id));
      const X = new js.WardrobeGarment(cloth.pos, cloth.tri, cloth.group, scaled, Uint32Array.from(loops.flatMap((o) => o.loop)), m.category, m.fitTemplate);
      X.set_level(g.level ?? 0);
      const dt = detailAt(m, g.level ?? 0);
      if (dt !== undefined) X.set_detail(dt);
      if (loops.length) X.set_openings(JSON.stringify(loops));
      if (m.category === 'footwear') {
        X.set_anchored(Uint8Array.from(m.rigidGroups.filter((r) => (spec.anchored ?? []).some((a) => r.name.startsWith(a))).map((r) => r.id)));
        X.set_toe_stiffness(m.heel?.toeStiffness ?? 0.6);
        p.soles = m.rigidGroups.filter((r) => r.name.startsWith('sole.')).map((r) => ({ id: r.id, side: r.name.endsWith('L') ? 1 : -1 }));
        p.shells = m.rigidGroups.filter((r) => r.name.startsWith('shell.')).map((r) => ({ id: r.id, side: r.name.endsWith('L') ? 1 : -1 }));
      }
      if (m.category === 'headwear.hat') {
        const brim = m.rigidGroups.find((r) => r.name === 'brim'), rim = loops.find((o) => o.name === 'rim');
        if (brim && rim) p.brim = { id: brim.id, rim: Uint32Array.from(rim.loop) };
      }
      if (spec.part === 'top' || spec.part === 'bottom') p.seats = seatsOf(cloth, ref.pos);
      // (the waist: its opening's loop; its belt, a material so named, by the level's triangles)
      const wb = spec.waistband, wl = wb && loops.find((o) => o.name === wb.opening);
      if (wb && wl) {
        const lod = m.lods.find((l) => l.vertexCount === g.lod.vertices && l.triangleCount * 3 === g.lod.indices.length);
        const belt = (lod?.groups ?? []).filter((x) => /belt/i.test(m.materials[x.material]?.name ?? '')).map((x): [number, number] => [x.first, x.count]);
        p.waist = waistOf(cloth, wl.loop, wb.width, belt);
      }
      this.setW(ref.pos);
      X.bind(this.W, true);
      X.transfer_skin(this.W, this.R, ref.lmJson);
      // a made garment's carried correctives faded where its weights part from the body's (ADR-0030; the packer's
      // CORRECTIVES_MADE: a masked vest's armhole took the arm's offsets turned by the chest, a flap at its foot)
      if (m.recipe) X.set_correctives(4);
      // a made garment's own correctives (ADR-0030: the level's flagged ones), added to the body's at each repose
      const own = g.lod.correctives.filter((c) => c.bodyCorrectiveId >>> 31);
      if (own.length) {
        X.set_own_correctives(Uint32Array.from(own, (c) => c.bodyCorrectiveId & OWN_ID), Uint32Array.from(own, (c) => c.vertexIds.length),
          Uint32Array.from(own.flatMap((c) => Array.from(c.vertexIds, (r) => cloth.of[r]))), Float32Array.from(own.flatMap((c) => Array.from(c.deltas))));
      }
      // (in the pooled worker, the skin the street never reads let go: the dense weights and the tools' levels; the
      // worker answers fits and poses only. 13 Dec 2026)
      if (this.store) X.lean();
      p.X = X;
    }
    // (W is the reference's now: the next fit sets it to its body)
    this.last = null;
    return p;
  }

  /** a top's tuck mask under a bottom (E3: made once on the top's reference, the same on every body) */
  private tuckOf(top: Prepared, bottom: Prepared): Uint32Array {
    let t = top.tuck.get(bottom.key);
    if (t) return t;
    const ref = this.reference(top.band, top.sex, top.dna);
    this.setW(ref.pos);
    if (!bottom.covered) {
      const ls = bottom.loops, loops = Uint32Array.from(ls.flatMap((o) => o.loop) as number[]), lengths = Uint32Array.from(ls.map((o) => o.loop.length));
      bottom.covered = bottom.C ? bottom.C.hide_rest(bottom.X!, this.W, loops, lengths) : bottom.X!.hide(this.W, bottom.cloth!.pos, loops, lengths);
    }
    t = top.C ? top.C.tucked_under_rest(top.X!, this.W, bottom.covered) : top.X!.tucked_under(this.W, top.cloth!.pos, bottom.covered);
    top.tuck.set(bottom.key, t);
    this.last = null;
    return t;
  }

  /** §11's fitOutfit: `items` on the body of `dna` (its canonical JSON text) */
  fit(dna: string, items: FitItem[], o: FitOptions = {}): FitResult {
    const t0 = performance.now(), issues: string[] = [], measure = o.measure ?? true;
    const prepared = items.map((it) => this.prepare(it.garment));
    // (the garments made ready kept to READY_MAX, the least recently worn freed first, never one of these: each holds
    // its binding and skin in the wasm's memory, and the editor's library is browsed a garment at a time; K4)
    if (this.ready.size > READY_MAX) {
      const now = new Set(prepared);
      for (const [k, q] of this.ready) {
        if (this.ready.size <= READY_MAX) break;
        if (now.has(q) || this.holding?.includes(q) || this.isStaged(q)) continue;
        this.letGo(k, q);
        this.ready.delete(k);
      }
    }
    // the tuck: the item's, or where it doesn't say the garment's own default (Q7: set per garment; the hero's items
    // and any other path without wearItem took it as out, the K4 review)
    const tucked = items.map((it) => it.tucked ?? (!!it.garment.manifest.options?.tuckable && !!it.garment.manifest.options?.defaultTucked));
    // (the tuck is made on one reference: a top and a bottom authored on different bands' can't share one, and the top
    // is worn out; latent while every garment's bands are its authoring band's, K4)
    items.forEach((it, i) => {
      const j = items.findIndex((o, k) => tucked[i] && o.slot === it.slot && categorySpec(prepared[k].data.manifest.category).part === 'bottom');
      if (j < 0 || prepared[j].band === prepared[i].band && prepared[j].sex === prepared[i].sex && prepared[j].dna === prepared[i].dna) return;
      tucked[i] = false;
      issues.push(`${it.garment.manifest.name}: tucked, but made on the ${prepared[i].band} reference (sex ${prepared[i].sex}) and ${items[j].garment.manifest.name} on the ${prepared[j].band} (sex ${prepared[j].sex}): worn out`);
    });
    // a tucked top first, the bottom over it (Phase E's order); an untucked top over the bottom
    const order = items.map((it, i) => i).sort((a, b) => {
      const sa = SLOT_ORDER.indexOf(items[a].slot), sb = SLOT_ORDER.indexOf(items[b].slot);
      if (sa !== sb) return sa - sb;
      const pa = categorySpec(items[a].garment.manifest.category).part, pb = categorySpec(items[b].garment.manifest.category).part;
      const topFirst = tucked[a] || tucked[b];
      return pa === pb ? 0 : (pa === 'top') === topFirst ? -1 : 1;
    });
    const masks = new Map<number, Uint32Array>();
    const tuckedInto = new Map<number, string>();
    for (const i of order) {
      const it = items[i], p = prepared[i];
      if (!tucked[i] || !p.X) continue;
      const bottom = order.map((j) => prepared[j]).find((q, k) => items[order[k]].slot === it.slot && categorySpec(q.data.manifest.category).part === 'bottom');
      if (bottom) { masks.set(i, this.tuckOf(p, bottom)); tuckedInto.set(i, bottom.key); }
      else issues.push(`${it.garment.manifest.name}: tucked, but nothing on ${it.slot} to tuck into`);
    }
    // each layer's key: the body, the GEN_VERSION, and the stack up to it (§11), with the ring edits of the layers
    // under it: a layer's own edits come after its fit (out of its key), but the layers over it fit over the cloth as
    // edited (the K4 review: a tee's hem widened went through the jacket over it)
    // (hash53 stays TypeScript both ways: its Rust twin, wardrobe_hash53, was slower on the fits' own keys, 6.4 µs a call
    // against 2.7, the string's crossing dearer than the hash; fitcheck, 13 Dec 2026)
    if (this.dnaHash.dna !== dna) this.dnaHash = { dna, hash: hash53(dna) };
    let prefix = `${this.dnaHash.hash}|${this.js.wardrobe_gen_version()}`;
    /** the layers with ring edits, and their edits */
    const keys = new Map<number, string>(), edited = new Map<number, string>();
    for (const i of order) {
      prefix += `|${prepared[i].key}:${items[i].slot}:${masks.has(i) ? `t>${tuckedInto.get(i)}` : 'u'}`;
      // (a one-time drape is the fit's own: in its key, and in those of the layers over it)
      const dr = items[i].drape;
      if (dr && (dr.fall > 0 || dr.room)) prefix += `~${dr.fall},${dr.room ?? 0},${dr.soft ?? SETTLE_SOFT}`;
      keys.set(i, hash53(prefix, 1) + hash53(prefix, 2));
      const e = ringEdits(prepared[i].rings, items[i].rings);
      if (e) { prefix += `@${e}`; edited.set(i, e); }
    }
    // the first layer not kept: those below it are put back on the stack, it and those above fitted
    // (a layer kept without its measures, now wanted: fitted again, as it was)
    const firstMiss = order.findIndex((i) => { const k = this.kept.get(keys.get(i)!); return !k || (measure && !k.measured); });
    const fitted: number[] = [], reused: number[] = [];
    const body = this.character(dna);
    const out: FittedGarment[] = new Array(items.length);
    const fittedCloth: Float32Array[] = new Array(items.length);
    const sunkCloth = new Map<number, Sunk>(), asFitted = new Map<number, Float32Array>();
    const hidden = new Uint32Array(prepared[0] ? this.hideOf(prepared[0].data).length : 0);
    let stack: Accra.WardrobeStack | null = null;
    if (firstMiss >= 0) { this.setW(body.over ?? body.pos); stack = new this.js.WardrobeStack(this.W); }
    try {
      order.forEach((i, k) => {
        const it = items[i], p = prepared[i], m = p.data.manifest, lod = p.data.lod, key = keys.get(i)!;
        let got = firstMiss < 0 || k < firstMiss ? this.kept.get(key) : undefined;
        // (a layer with ring edits and one over it: put on the stack as edited)
        const asEdited = edited.has(i) && k < order.length - 1;
        let ringed: Ringed;
        if (got) {
          ringed = this.ringed(p, got.pos, it.rings, edited.has(i));
          // (kept: put back on the stack when a layer above is fitted)
          if (stack && p.X) { p.X.set_tucked(masks.get(i) ?? new Uint32Array(0)); p.X.put_on(this.W, stack, asEdited ? ringed.pos : got.pos); }
          this.kept.delete(key); this.kept.set(key, got);
          reused.push(i);
        } else {
          got = this.fitOne(p, body, stack!, masks.get(i), measure, !asEdited, it.drape);
          ringed = this.ringed(p, got.pos, it.rings, edited.has(i));
          if (asEdited && p.X) p.X.put_on(this.W, stack!, ringed.pos);
          this.keep(key, got);
          fitted.push(i);
        }
        fittedCloth[i] = ringed.pos;
        out[i] = {
          id: m.id, slot: it.slot, manifest: m, positions: ringed.positions(), normals: ringed.normals(),
          uvs: lod.uvs, rigid: lod.rigidGroup, index: lod.indices, tucked: either(masks.get(i), p.lining), strain: got.strain, distance: got.distance, places: ringed.places, landmarks: body.lm, report: got.report,
          openings: openingsAt(m, p.data.level ?? 0),
          under: BODY_SLOTS.has(it.slot) ? order.slice(0, k).filter((j) => BODY_SLOTS.has(items[j].slot)).length : 0,
        };
        // (the masks' ORs stay TypeScript both ways: wardrobe_or_masks was slower, 12 µs a call against 5, the copies in
        // and out dearer than the loop; fitcheck, 13 Dec 2026)
        const hide = this.hideOf(p.data);
        if (hide.length === hidden.length && (o.quickHide || !edited.has(i) || !p.X)) for (let w = 0; w < hidden.length; w++) hidden[w] |= hide[w];
      });
    } finally { stack?.free(); }
    // what a garment worn over another covers of it is let down under it (settle.rs sink): it is never seen, and came
    // through the one over it here and there. After every layer is fitted, so nothing is fitted over the cloth let down
    const clothing = order.filter((i) => prepared[i].X && liveCategory(items[i].garment.manifest.category));
    if (clothing.length > 1) {
      this.setW(body.over ?? body.pos);
      clothing.forEach((i, k) => {
        const p = prepared[i], key = `${keys.get(i)}@${edited.get(i) ?? ''}<${clothing.slice(k + 1).map((j) => `${keys.get(j)}@${edited.get(j) ?? ''}`).join('<')}`;
        if (k === clothing.length - 1) return;
        let s = this.sunk.get(key);
        if (!s) {
          s = { pos: fittedCloth[i], covered: null };
          for (const j of clothing.slice(k + 1)) {
            const r = p.X!.sink_under(this.W, s.pos, prepared[j].X!, fittedCloth[j], masks.has(i) ? COVERED_TUCKED : COVERED);
            const more = r.covered();
            if (s.covered) for (let w = 0; w < more.length; w++) more[w] |= s.covered[w];
            s = { pos: r.pos(), covered: more };
            r.free();
          }
          if (this.sunk.size >= SUNK_MAX) this.sunk.delete(this.sunk.keys().next().value!);
          this.sunk.set(key, s);
        }
        sunkCloth.set(i, s);
        asFitted.set(i, fittedCloth[i]);
      });
      for (const [i, { pos, covered }] of sunkCloth) {
        const r = this.ringed(prepared[i], pos, undefined, false);
        fittedCloth[i] = pos;
        out[i].positions = r.positions();
        out[i].normals = r.normals();
        // (not drawn: a tucked top's under the waist, and what is covered well in from the edge of what shows)
        out[i].tucked = either(out[i].tucked, covered);
      }
    }
    // a garment with ring edits hides its mask as made with the change its rings made: what F1's rays from its cloth
    // hid as fitted and don't as edited is shown, and what they hide only as edited is hidden (the K4 review: a hem moved
    // up kept the skin under it hidden, a hole in the body between the new hem and the old). The rays alone hide less
    // than the masks, which were tuned at import (the child's tee 1109 triangles to 1862), so they aren't the mask
    if (!o.quickHide) for (const [i, e] of edited) {
      const p = prepared[i], mask = this.hideOf(p.data);
      if (!p.X || mask.length !== hidden.length) continue;
      // (the fit before its rings, kept by its key a moment ago: evicted, its mask as made)
      const fitPos = this.kept.get(keys.get(i)!)?.pos;
      if (!fitPos) { for (let w = 0; w < hidden.length; w++) hidden[w] |= mask[w]; continue; }
      const rays = (k: string, pos: Float32Array): Uint32Array => {
        let m = this.rayHides.get(k);
        if (m) { this.rayHides.delete(k); this.rayHides.set(k, m); return m; }
        this.setW(body.over ?? body.pos);
        const loops = Uint32Array.from(p.loops.flatMap((l) => l.loop) as number[]), lengths = Uint32Array.from(p.loops.map((l) => l.loop.length));
        m = this.js.wardrobe_hide_level(this.human, 0, p.X!.hide(this.W, pos, loops, lengths));
        this.rayHides.set(k, m);
        if (this.rayHides.size > 12) this.rayHides.delete(this.rayHides.keys().next().value!);
        return m;
      };
      const made = rays(keys.get(i)!, fitPos), as = rays(`${keys.get(i)}@${e}`, asFitted.get(i) ?? fittedCloth[i]);
      if (made.length !== hidden.length || as.length !== hidden.length) {
        issues.push(`${items[i].garment.manifest.name}: its rings' change to the hide couldn't be had: its mask as made kept`);
        for (let w = 0; w < hidden.length; w++) hidden[w] |= mask[w];
        continue;
      }
      // (stays TypeScript both ways: wardrobe_hide_edit was slower, 4.1 µs a call against 2.2 on the fits' own masks;
      // fitcheck, median of 5 rounds, 14 Dec 2026)
      for (let w = 0; w < hidden.length; w++) hidden[w] |= (mask[w] & ~(made[w] & ~as[w])) | (as[w] & ~made[w]);
    }
    this.last = { prepared, fitted: fittedCloth, reposed: false };
    return { garments: out, hidden, issues, ms: performance.now() - t0, fitted, reused };
  }

  /** the body's triangles a garment hides at its level: its own mask, or made from the base vertices it covers for the
   *  levels loaded now (HGLD_FLAG_HIDE_VERTICES), once a garment level and a cut (`newLevels`) */
  private hideOf(d: GarmentData): Uint32Array {
    const lod = d.lod;
    if (!(lod.flags & HGLD_FLAG_HIDE_VERTICES)) return lod.bodyHideMask;
    let m = hides.get(lod);
    if (!m) hides.set(lod, (m = this.js.wardrobe_hide_level(this.human, d.level ?? 0, lod.bodyHideMask)));
    return m;
  }

  /** a layer's fit moved by its rings' edits (`on`: it has some not at rest), where the rings stand, and its render
   *  copy (positions and normals, made when asked): applyRings, toRender and vertexNormals, in Rust (ClothFit.ring_fit)
   *  or in TypeScript */
  private ringed(p: Prepared, pos: Float32Array, edits: Record<string, GarmentRingEdit> | undefined, on: boolean): Ringed {
    if (!p.C) {
      const r = applyRings(p.rings, pos, edits), cl = p.cloth!;
      return { pos: r.pos, places: r.places, positions: () => toRender(cl, r.pos, 3), normals: () => toRender(cl, vertexNormals(r.pos, cl.tri), 3) };
    }
    const C = p.C, f = C.ring_fit(pos, on ? editsOf(p.rings, edits!) : EMPTY_F64);
    return { pos: on ? C.ringed() : pos, places: placesOf(p.rings, f), positions: () => C.render_positions(), normals: () => C.render_normals() };
  }

  /** one layer fitted over `stack` (W set to the body), and put on it unless `stackIt` is false (put_on after) */
  private fitOne(p: Prepared, body: Body, stack: Accra.WardrobeStack, mask: Uint32Array | undefined, measure: boolean, stackIt = true, drape?: GarmentDrape): Kept {
    const m = p.data.manifest, ref = this.reference(p.band, p.sex, p.dna);
    if (p.E) {
      const pos = p.E.solve(this.W, body.lmJson, true, new Float32Array(0)).subarray(0, 3 * p.nE!).slice();
      return { pos, strain: new Float32Array(0), distance: new Float32Array(0), report: JSON.parse(p.E.report()) as Record<string, unknown>, bytes: pos.byteLength, measured: true };
    }
    const X = p.X!;
    for (const s of p.soles) X.shape_sole(s.id, s.side, ref.lmJson, body.lmJson);
    // (a shoe worn as one shell: along the foot as a sole, and across it by the foot's width)
    for (const s of p.shells) {
      let k: { across: number; up: number };
      if (this.ts) k = shellScales(ref.pos, ref.lm, body.pos, body.lm, s.side);
      else {
        const ball = (lm: Record<string, number[]>) => { const b = lm[s.side > 0 ? 'ball.L' : 'ball.R']; return b ? Float64Array.from(b) : EMPTY_F64; };
        const r = this.js.wardrobe_shell_scales(ref.pos, ball(ref.lm), body.pos, ball(body.lm));
        k = { across: r[0], up: r[1] };
      }
      X.shape_shell(s.id, s.side, ref.lmJson, body.lmJson, k.across, k.up);
    }
    if (p.brim) {
      for (const r of m.rigidGroups) X.set_shape(r.id, 0, 0, 0, 0, 1);
      X.shape_brim(p.brim.id, p.brim.rim, X.fit(this.W, true));
    }
    X.set_tucked(mask ?? new Uint32Array(0));
    // (fitted, its pieces put back over the cloth under them, then put on the stack: what is over it fits over them)
    // (a bottom's waist line as made, then the pieces over it, then its belt and what rides it: in Rust, ClothFit's
    // fit_under does the three after the wasm's fit)
    let pos = p.C ? p.C.fit_under(X, this.W, stack) : X.fit_under(this.W, stack, true);
    if (!p.C) {
      if (p.waist) level(p.cloth!, p.waist, pos);
      if (p.seats?.vertex.length) seat(p.cloth!, p.seats, pos);
      if (p.waist) stiffen(p.cloth!, p.waist, pos);
    }
    // (the one-time drape, on the fit finished: a shoe's, a hat's and the base layer's are not asked for)
    if (drape && (drape.fall > 0 || drape.room) && liveCategory(m.category)) pos = X.settle(this.W, stack, pos, drape.fall, drape.room ?? 0, drape.soft ?? SETTLE_SOFT, SETTLE_FRAMES);
    if (stackIt) X.put_on(this.W, stack, pos);
    if (!measure) return { pos, strain: new Float32Array(0), distance: new Float32Array(0), report: null, bytes: pos.byteLength, measured: false };
    const strain = X.strains(this.W, true);
    const distance = p.C ? p.C.to_render(X.distances(this.W), 1) : toRender(p.cloth!, X.distances(this.W), 1);
    const report = JSON.parse(X.report(this.W)) as Record<string, unknown>;
    return { pos, strain, distance, report, bytes: pos.byteLength + strain.byteLength + distance.byteLength, measured: true };
  }

  private keep(key: string, k: Kept): void {
    // (a layer kept without its measures, fitted again with them: the old entry's bytes off, and the new one last, as
    // the newest; a Map's set keeps an existing key where it was, and the eviction below stops at it)
    const was = this.kept.get(key);
    if (was) { this.kept.delete(key); this.keptBytes -= was.bytes; }
    this.kept.set(key, k);
    this.keptBytes += k.bytes;
    for (const [old, v] of this.kept) {
      if (this.keptBytes <= FIT_CACHE_BYTES || old === key) break;
      this.kept.delete(old);
      this.keptBytes -= v.bytes;
    }
  }

  /** the cache emptied (the timings: a fit on the body already baked, every layer fitted) */
  clearCache(): void { this.kept.clear(); this.sunk.clear(); this.keptBytes = 0; }

  /** the cache's state: the layers kept and their bytes */
  cacheStats(): { layers: number; bytes: number } { return { layers: this.kept.size, bytes: this.keptBytes }; }

  /** the last fit posed as the body is (the main worker's 'pose' request: the street's 18 matrices, the skin mode, the
   *  full rig's extra turns): each garment's render positions and normals, in the fit's order. The skin modes are the
   *  editor's (worker SKINS: street, full, corrected, dq); a garment follows the street rig on the street skin, else
   *  the full rig, with the cage's correctives on the corrected and dual-quaternion skins (J2) */
  /** `ts`: the render copy and the normals by cloth.ts in TypeScript, not in Rust with the pose (WardrobeGarment
   *  pose_render, clothrender.rs: the same answer to the byte; Adam at scale, 13 Dec 2026) */
  pose(street: Float32Array, skin: number, extra?: Float32Array, ts = false): { positions: Float32Array; normals: Float32Array; sphere?: Float64Array }[] {
    const L = this.last, cur = this.current;
    if (!L || !cur || !this.reposeLast()) return [];
    const h = this.human;
    h.pose_extra(extra ?? new Float32Array(0));
    h.pose(street, skin);
    return L.prepared.map((p, i) => {
      if (!p.X) {
        // (placed glasses: carried by the head, the street's head matrix after the rest's own map to the street's rest)
        if (p.C && !ts) { p.C.carried(L.fitted[i], street, cur.fromRest!, this.headBone); return { positions: p.C.render_positions(), normals: p.C.render_normals() }; }
        const P = carried(L.fitted[i], street, cur.fromRest!, this.headBone), cl = clothIn(p);
        return { positions: toRender(cl, P, 3), normals: toRender(cl, vertexNormals(P, cl.tri), 3) };
      }
      if (!ts) {
        const X = p.X;
        if (!X.has_render()) { if (p.C) p.C.set_render_on(X); else X.set_render(p.cloth!.of, p.cloth!.tri); }
        if (skin === 0) X.pose_render(h, street, 2, false); else X.pose_render(h, street, 0, skin >= 2);
        return { positions: X.render_positions(), normals: X.render_normals(), sphere: X.render_sphere() };
      }
      const P = skin === 0 ? p.X.pose(h, street, 2, false) : p.X.pose(h, street, 0, skin >= 2), cl = clothIn(p);
      return { positions: toRender(cl, P, 3), normals: toRender(cl, vertexNormals(P, cl.tri), 3) };
    });
  }

  /** the last pose's squeeze of garment `i` for its wrinkles against the fit's `rest` (wrinkleField.ts in Rust:
   *  WardrobeGarment.render_wrinkle), when that pose was made in Rust; else null */
  wrinkle(i: number, rest: Accra.WrinkleRest): Float32Array | null {
    const X = this.last?.prepared[i]?.X;
    return X?.has_render() ? X.render_wrinkle(rest) : null;
  }

  /** J2: the last fit's garments as skinned meshes (SkinnedGarment): `level` 0 the editor's 8 influences, 1 the close
   *  level's 4 (both the full rig's bones, with the correctives), 2 the street rig's 18 bones at 4 (J6's pack: no
   *  correctives on the street). Posed with the body's bone matrices and its keys' weights they are Fitter.pose's */
  skinned(level: 0 | 1 | 2 = 0): SkinnedGarment[] {
    if (!this.reposeLast()) return [];
    const L = this.last!;
    return L.prepared.map((p, i) => {
      const m = p.data.manifest;
      if (p.C) return this.skinnedRs(p, p.C, L.fitted[i], level);
      const cl = p.cloth!;
      if (!p.X) {
        const P = L.fitted[i];
        // (glasses: their rest carried to the street rest by the head's own map)
        const cur = this.current!, F = cur.fromRest!, b = this.headBone, M = F.subarray(12 * b, 12 * b + 12), S = new Float32Array(P.length);
        for (let v = 0; v < P.length; v += 3) for (let r = 0; r < 3; r++) S[v + r] = M[4 * r] * P[v] + M[4 * r + 1] * P[v + 1] + M[4 * r + 2] * P[v + 2] + M[4 * r + 3];
        return { id: m.id, position: toRender(cl, S, 3), normal: toRender(cl, vertexNormals(S, cl.tri), 3), influences: 0, skinIndex: new Uint16Array(0), skinWeight: new Float32Array(0), morphs: [], bone: b };
      }
      const X = p.X, st = X.street_rest(), k = X.skin_influences(level), bones = X.skin_bones(level), w = X.skin_weights(level);
      const nr = cl.of.length, skinIndex = new Uint16Array(nr * k), skinWeight = new Float32Array(nr * k);
      for (let r = 0; r < nr; r++) { const c = cl.of[r]; skinIndex.set(bones.subarray(c * k, c * k + k), r * k); skinWeight.set(w.subarray(c * k, c * k + k), r * k); }
      // (a cloth vertex's render vertices: a corrective's cloth ids to the render's)
      const renders: number[][] = Array.from({ length: cl.pos.length / 3 }, () => []);
      for (let r = 0; r < nr; r++) renders[cl.of[r]].push(r);
      const morphs: SkinnedGarment['morphs'] = [];
      for (let key = 0, n = level === 2 ? 0 : X.corrective_count(); key < n; key++) {
        const ids = X.corrective_ids(key);
        if (!ids.length) continue;
        const d = X.corrective_deltas(key), index: number[] = [], delta: number[] = [];
        ids.forEach((c, i) => { for (const r of renders[c]) { index.push(r); delta.push(d[3 * i], d[3 * i + 1], d[3 * i + 2]); } });
        morphs.push({ key, index: Uint32Array.from(index), delta: Float32Array.from(delta) });
      }
      return { id: m.id, position: toRender(cl, st, 3), normal: toRender(cl, vertexNormals(st, cl.tri), 3), influences: k, skinIndex, skinWeight, morphs, bone: null };
    });
  }

  /** skinned's garment in Rust (ClothFit.skinned and carried_rest: the render copies, the skin's spread to the render
   *  vertices, the correctives' morphs) */
  private skinnedRs(p: Prepared, C: Accra.ClothFit, P: Float32Array, level: 0 | 1 | 2): SkinnedGarment {
    const id = p.data.manifest.id;
    if (!p.X) {
      const b = this.headBone;
      C.carried_rest(P, this.current!.fromRest!, b);
      return { id, position: C.render_positions(), normal: C.render_normals(), influences: 0, skinIndex: new Uint16Array(0), skinWeight: new Float32Array(0), morphs: [], bone: b };
    }
    const k = C.skinned(p.X, level), keys = C.morph_keys(), start = C.morph_start(), index = C.morph_index(), delta = C.morph_delta();
    const morphs: SkinnedGarment['morphs'] = Array.from(keys, (key, j) => ({ key, index: index.slice(start[j], start[j + 1]), delta: delta.slice(3 * start[j], 3 * start[j + 1]) }));
    return { id, position: C.render_positions(), normal: C.render_normals(), influences: k, skinIndex: C.skin_index(), skinWeight: C.skin_weight(), morphs, bone: null };
  }

  /** J3: what the last fit hides on this body (F1's rays from the fitted garments, rings and all; the editor drew each
   *  garment's mask as made on its reference): each garment's covered base vertices (packed; none for placed glasses),
   *  the vertex records (wardrobe_hide_records: a bit a garment a base vertex, so what shows when one is taken off is a
   *  bit test, the main character's records), and the union's triangles at a body level (0 the editor's render
   *  triangles; 1–4 the street's, on a Human with its levels loaded) */
  hide(level = 0, street?: StreetHide): { covered: Uint32Array[]; records: Uint32Array; triangles: Uint32Array; ms: number } {
    const L = this.last, cur = this.current, t0 = performance.now();
    if (!L || !cur) throw new Error('hide: nothing fitted');
    const n = this.baseVertices, words = Math.ceil(n / 32);
    this.setW(cur.body.pos);
    const covered = L.prepared.map((p, i) => {
      if (!p.X) return new Uint32Array(words);
      const ls = p.loops;
      const loops = Uint32Array.from(ls.flatMap((o) => o.loop) as number[]), lengths = Uint32Array.from(ls.map((o) => o.loop.length));
      if (!street) return p.X.hide(this.W, L.fitted[i], loops, lengths);
      const c = p.X.hide_tuned(this.W, L.fitted[i], loops, lengths, street.extra, street.slitDeg);
      if (p.data.manifest.category === 'footwear') {
        // (in Rust: the loops' undefined as 0xffffffff, read as undefined there)
        if (this.ts) footInShoe(c, cur.body.pos, L.fitted[i], p.loops as { name: string; loop: number[] }[]);
        else this.js.wardrobe_foot_in_shoe(c, cur.body.pos, L.fitted[i], Uint32Array.from(ls.flatMap((o) => o.loop), (v) => v ?? 0xffffffff), lengths);
      }
      return c;
    });
    const all = new Uint32Array(words * covered.length);
    covered.forEach((c, k) => all.set(c, k * words));
    // (the union stays TypeScript both ways: wardrobe_mask_union was slower, 25 µs a call against 8; fitcheck, 13 Dec 2026)
    const union = new Uint32Array(words);
    for (const c of covered) for (let w = 0; w < words; w++) union[w] |= c[w];
    const records = this.js.wardrobe_hide_records(all, n);
    const triangles = this.js.wardrobe_hide_level(this.human, level, union);
    return { covered, records, triangles, ms: performance.now() - t0 };
  }

  /** G5 for the hair (ADR-0026): the worn hat's inside as the last fit put it on this body (wardrobe_hat_volume: the
   *  crown's triangles, the brim's left out, its rim loop, the body's landmarks), the flat record hat.ts reads; null
   *  without a hat (or one with no rim) */
  hatVolume(): Float32Array | null {
    const L = this.last, cur = this.current;
    if (!L || !cur) return null;
    const i = L.prepared.findIndex((p) => p.data.manifest.category === 'headwear.hat');
    if (i < 0) return null;
    const p = L.prepared[i], rim = p.loops.find((o) => o.name === 'rim');
    if (!rim) return null;
    if (p.C) return p.C.hat_volume(L.fitted[i], p.brim?.id ?? -1, Uint32Array.from(rim.loop as number[]), JSON.stringify(lmOf(this.contract, cur.body.pos))) ?? null;
    const brim = p.brim?.id ?? -1, g = p.cloth!.group, T = p.cloth!.tri, crown: number[] = [];
    for (let t = 0; t < T.length; t += 3) if (g[T[t]] !== brim && g[T[t + 1]] !== brim && g[T[t + 2]] !== brim) crown.push(T[t], T[t + 1], T[t + 2]);
    if (!crown.length) return null;
    return this.js.wardrobe_hat_volume(L.fitted[i], Uint32Array.from(crown), Uint32Array.from(rim.loop as number[]), JSON.stringify(lmOf(this.contract, cur.body.pos)));
  }

  /** the last fit in the street rest (once a fit): the character's street bake and full rig made, each garment reposed
   *  on them, and the shoes, if any, bent at the balls for the stance they give (J5) */
  private reposeLast(): boolean {
    const L = this.last, cur = this.current;
    if (!L || !cur) return false;
    const h = this.human;
    if (!cur.street) { h.bake_street(); h.prepare_pose(); cur.street = true; cur.fromRest = h.street_from_rest(); L.reposed = false; }
    if (!L.reposed) {
      this.setW(cur.body.pos);
      const street = L.prepared.map((p, i) => (p.X ? p.X.repose(this.W, h, L.fitted[i]) : null));
      // (reposed only once the stance is had: a stance that throws is thrown again on the next call, not read as none)
      L.stance = this.measureStance(street);
      L.reposed = true;
    }
    return true;
  }

  /** J5 (§7.10): the stance the last fit's shoes give this body, null without shoes: G3's rocker over each shoe as it
   *  stands in the street rest (its soles and heels: the category's anchored groups, or the whole of a shell), each
   *  foot's pitch, then the hips' lift that stands the balls' contacts on the floor the barefoot body stood on. The
   *  shoes' street rest is left bent at the balls for it, so the poses after stand in them */
  stance(): HeelStance | null {
    return this.reposeLast() ? (this.last!.stance ?? null) : null;
  }

  private measureStance(street: (Float32Array | null)[]): HeelStance | null {
    const L = this.last!, k = L.prepared.findIndex((p) => p.X && p.data.manifest.category === 'footwear');
    if (k < 0) return null;
    const p = L.prepared[k], X = p.X!, st = street[k]!, js = this.js, h = this.human;
    const rest = js.wardrobe_body_street_rest(h).subarray(0, 3 * this.baseVertices);
    const lm = lmOf(this.contract, rest), lmJson = JSON.stringify(lm);
    const C = p.C, side = C ? C.sides(st, Float32Array.from(lm.crotch)) : js.wardrobe_sides(st, p.cloth!.tri, Float32Array.from(lm.crotch));
    const spec = categorySpec(p.data.manifest.category);
    const anchored = new Set(p.data.manifest.rigidGroups.filter((r) => (spec.anchored ?? []).some((a) => r.name.startsWith(a))).map((r) => r.id));
    const soleSide = !anchored.size ? side : C ? C.sole_side(side, Uint8Array.from(anchored)) : Int8Array.from(side, (sd, v) => (anchored.has(p.cloth!.group[v]) ? sd : 0));
    this.setW(rest);
    let heels: { pitch: number; ball: number[]; heelHeight: number | null; ballSole: number | null }[];
    const id = p.data.manifest.id, dna = this.current!.dna;
    try {
      heels = JSON.parse(C ? C.footwear(this.W, true, st, soleSide, lmJson) : js.wardrobe_footwear(this.W, true, st, p.cloth!.tri, soleSide, lmJson)) as typeof heels;
      this.stood = { dna, shoe: id, heels };
    } catch (e) {
      // (a street level's shoe, decimated, may have no sole triangle left under the ball: the stance this body had in
      // the same shoe at a finer level, which the street's record is anyway, J6)
      if (this.stood?.dna !== dna || this.stood.shoe !== id) throw e;
      heels = this.stood.heels;
    } finally { this.setW(this.current!.body.pos); }
    const pitch = Float32Array.from([heels[0].pitch, heels[1].pitch]);
    X.break_ball(lmJson, side, pitch);
    // (stays TypeScript both ways: wardrobe_floor was slower, 12.9 µs a call against 7.8, the copy of the body in costing
    // more than the loop; fitcheck, median of 5 rounds, 14 Dec 2026)
    let floor = Infinity;
    for (let v = 1; v < rest.length; v += 3) floor = Math.min(floor, rest[v]);
    const hp = js.wardrobe_heel_pose(h, pitch, Float32Array.from([...heels[0].ball, ...heels[1].ball]), floor);
    return { pitch: [heels[0].pitch, heels[1].pitch], lift: hp[hp.length - 1], heelHeight: [heels[0].heelHeight, heels[1].heelHeight], ballSole: [heels[0].ballSole, heels[1].ballSole], shoe: p.data.manifest.id };
  }

  /** the fit posed now, held through fits made only to be kept for a switch (worker.ts 'warm'), so they may come after
   *  it: each fit makes itself the one posed (Adam at scale, 13 Dec 2026) */
  hold(): void { this.held = this.last; this.holding = this.last?.prepared ?? null; }
  /** the fit held put back as the one posed. Its garments are its own forks, untouched by the fits on other levels'
   *  (and the eviction passes them by: `holding`); on another bake of the body it is reposed at its next pose */
  restore(): void {
    if (this.held) this.last = this.held;
    this.held = null;
    this.holding = null;
  }
  /** the garments made ready at these garment levels kept, the others' let go (a person's levels more than one away from
   *  the one shown: made again from the worker's store and the fits' cache when it comes back that way; Adam at scale,
   *  13 Dec 2026). Never the fit posed now */
  keepLevels(levels: readonly number[]): void {
    const now = new Set(this.last?.prepared ?? []);
    for (const s of this.staged.values()) for (const q of s.prepared) now.add(q);
    for (const [k, q] of this.ready) {
      if (now.has(q) || levels.includes(q.data.level ?? 0)) continue;
      this.letGo(k, q);
      this.ready.delete(k);
    }
  }
  /** the fit just made set aside for a switch of the body's level (`id`, the page's), and the one held (hold, before
   *  that fit) put back as the one posed: the level shown is posed on its own fit while the switch's is made ready
   *  (spawn.ts refitAt; 14 Dec 2026: until then the person stopped posing for the whole switch and glided, Kobina "the
   *  char at the current LOD stop the movement anim and glides"). Taken with the switch's first pose (take); the newest
   *  STAGED_MOST kept */
  stage(id: number): void {
    if (this.last) {
      this.staged.set(id, this.last);
      for (const k of this.staged.keys()) { if (this.staged.size <= STAGED_MOST) break; this.staged.delete(k); }
    }
    this.last = this.held;
    this.held = null;
    this.holding = null;
  }
  /** a switch's fit set aside (stage) made the one posed, those set aside before it let go; false when it is not here
   *  (a newer switch's set aside in its place) */
  take(id: number): boolean {
    // (taken already and still the one posed: a switch's first pose asked again, its first answer not drawn)
    if (id === this.takenId && this.last === this.takenFit) return true;
    const s = this.staged.get(id);
    if (!s) return false;
    this.last = this.takenFit = s;
    this.takenId = id;
    for (const k of [...this.staged.keys()]) { this.staged.delete(k); if (k === id) break; }
    return true;
  }
  /** a garment of a fit set aside for a switch (never let go: the switch poses it) */
  private isStaged(q: Prepared): boolean {
    for (const s of this.staged.values()) if (s.prepared.includes(q)) return true;
    return false;
  }
  private held: Fitter['last'] = null;
  private holding: Prepared[] | null = null;
  private readonly staged = new Map<number, NonNullable<Fitter['last']>>();
  private takenId = -1;
  private takenFit: Fitter['last'] = null;

  dispose(): void {
    this.layerRs?.free();
    this.layerRs = null;
    for (const [k, p] of this.ready) this.letGo(k, p);
    this.ready.clear();
    this.staged.clear();
    this.kept.clear();
    this.keptBytes = 0;
  }
}

/** `pos` carried by bone `b`: its street matrix (3x4 rows, 12 floats a bone) after its map from the rest */
/** placed glasses' anchors on a level other than the editor's, found as the importer found them on the editor level
 *  (pipeline.ts detect; the level's rest is on the reference, z forward): the bridge the front's highest near its
 *  middle, each hinge its temple's frontmost vertex, each tip its rearmost. Cloth vertices: the bridge, the left and
 *  right hinges, the left and right tips (WardrobeEyewear's order) */
export function levelAnchors(cloth: Cloth): Uint32Array {
  const P = cloth.pos, n = P.length / 3;
  let lo = Infinity, hi = -Infinity;
  for (let v = 0; v < n; v++) { lo = Math.min(lo, P[3 * v]); hi = Math.max(hi, P[3 * v]); }
  const cx = (lo + hi) / 2;
  // (the groups: 1 the front, 2 the left temple, 3 the right: the importer's rigid groups)
  const arg = (group: number, f: (v: number) => number) => {
    let best = -1, top = -Infinity;
    for (let v = 0; v < n; v++) if (cloth.group[v] === group && f(v) > top) { top = f(v); best = v; }
    // (a level that kept nothing of a part: nothing of it to move, any vertex)
    return Math.max(0, best);
  };
  const z = (v: number) => P[3 * v + 2];
  return Uint32Array.from([arg(1, (v) => -Math.abs(P[3 * v] - cx) * 10 + P[3 * v + 1]), arg(2, z), arg(3, z), arg(2, (v) => -z(v)), arg(3, (v) => -z(v))]);
}

function carried(pos: Float32Array, street: Float32Array, fromRest: Float32Array, b: number): Float32Array {
  const S = street.subarray(12 * b, 12 * b + 12), F = fromRest.subarray(12 * b, 12 * b + 12), M = new Float32Array(12);
  for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) M[4 * r + c] = S[4 * r] * F[c] + S[4 * r + 1] * F[4 + c] + S[4 * r + 2] * F[8 + c] + (c === 3 ? S[4 * r + 3] : 0);
  const out = new Float32Array(pos.length);
  for (let v = 0; v < pos.length; v += 3) {
    const x = pos[v], y = pos[v + 1], z = pos[v + 2];
    for (let r = 0; r < 3; r++) out[v + r] = M[4 * r] * x + M[4 * r + 1] * y + M[4 * r + 2] * z + M[4 * r + 3];
  }
  return out;
}
