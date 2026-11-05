// The main character's clothes' rings (Kobina, 31 Oct 2026: "make the clothing for the hero editable ... show me rings
// around his clothing for sizing the clothing in those areas"): where each ring stands round a garment in his rest pose
// (hero.json `rings`: tools/npc/hero/rings.py), what the editor has done to each (the world edits' settings.hero:
// src/editor/modules/heroClothes.ts), and the matrices the hero's program moves a garment's vertices by (each vertex
// goes with up to four rings, as skinning goes with bones: src/npc/materials.ts heroMaterial). The game and the
// editor's People window read the same uniform.
//
// Each garment can also be moved, turned and sized whole (Kobina, 31 Oct 2026: "I want to be able to scale down an outfit
// item ... a way to edit the whole thing as a whole"): a whole is a ring of no outline about the middle of the box its
// garment's rings stand in (a shoe each side, mirrored as the rings are), and its matrix goes after each of the garment's
// rings'. A vertex's shares of its rings add up to one, so the whole moves every vertex of the garment alike, and the
// program does no more than before.
//
// He has several shirts and wears one (Kobina, 1 Nov 2026: "I've added 4 new shirts ... make the changable. previewable
// using left right chevrons"): hero.json's `shirts`, each with its own rings in the tee's places (their ids end in
// @<its id>, so each shirt keeps its own edits); the edits' `shirt` says which (the first, where none is said). The rings
// here are the worn shirt's; src/npc/hero.ts draws that shirt alone and fetches its atlas.
//
// Cost: the matrices are made when an edit or the rings change (26 rings and 5 wholes, a few dozen operations each),
// never a frame.
import * as THREE from 'three';

export interface HeroRing {
  id: string;
  /** pants, tee, hat or shoes */
  garment: string;
  /** the editor's ring (a pair's two sides are one): waist, thigh, knee ... */
  ring: string;
  side: 'l' | 'r' | null;
  /** its middle in his rest pose (m), its frame by rows (u across, n along the garment, w across the other way: a right
   *  side's is the left's mirrored), its radii along u and w */
  centre: number[]; frame: number[]; radii: number[];
  /** a whole garment's: the sides of the box its rings stand in (m, along x, y and z), `centre` its middle */
  box?: number[];
  /** a shirt's ring's (and its whole's): the shirt's id */
  shirt?: string;
}

/** one of his shirts (hero.json `shirts`): its id (the edits' `shirt`), its mesh in his model (a part's name), its name,
 *  its atlas (the light level's, then the full one's), its rings (the tee's, in their order) */
export interface HeroShirt { id: string; part: string; title: string; atlas: string[]; rings: HeroRing[] }

/** a ring's edit: its height (along n), across (along u) and forward (along w), in metres; its tilt about u, turn about
 *  n and tilt about w, in degrees; its size, width (along u) and depth (along w), as factors; a whole's length too
 *  (along n) */
export type RingEdit = [number, number, number, number, number, number, number, number, number, number?];
export const RING_REST: RingEdit = [0, 0, 0, 0, 0, 0, 1, 1, 1];
export const MAX_RINGS = 32;

/** each ring's affine as three rows (the hero's program reads them); every ring as it was made until edited */
export const heroRingUniform = { value: new Float32Array(MAX_RINGS * 12) };
/** each ring's plane as edited: its normal (its n as the edit turns it, unit) and the offset, so n.p + d is a point's
 *  height over it (src/npc/hero.ts: an open edge of a garment, past which what it covered shows) */
export const heroRingPlanes = new Float32Array(MAX_RINGS * 4);
let base: HeroRing[] = [];
let shirts: HeroShirt[] = [];
let defs: HeroRing[] = [];
let wholes: HeroRing[] = [];
let edits: Record<string, number[]> = {};
let off = new Set<string>();
let shirtWanted = '';
/** the shirt the rings are of now ('' none: a model before there were several) */
let shirtNow = '';
const listeners = new Set<() => void>();

export const heroRings = (): readonly HeroRing[] => defs;
/** the garments whole (a shoe each side) */
export const heroWholes = (): readonly HeroRing[] => wholes;
/** the garments he has off (Kobina, 1 Nov 2026: "I want to be able to toggle an outfit item on off"): not drawn, and
 *  what they covered shows (src/npc/hero.ts) */
export const heroOff = (): ReadonlySet<string> => off;
/** his shirts, in the order the People window steps through them */
export const heroShirts = (): readonly HeroShirt[] => shirts;
/** the shirt he wears: the edits' `shirt`, or the first */
export const heroShirt = (): HeroShirt | undefined => shirts.find((x) => x.id === shirtNow);
/** a ring or a whole by its id */
export const ringDef = (id: string | undefined): HeroRing | undefined => defs.find((r) => r.id === id) ?? wholes.find((r) => r.id === id);
/** the whole a ring's garment is (its side's, for a shoe) */
export const wholeOf = (r: HeroRing): HeroRing | undefined => wholes.find((w) => w.garment === r.garment && (!w.side || w.side === r.side));

/** a ring's edit now (as made where it has none); a whole's has its length */
export function ringEdit(id: string): RingEdit {
  const e = edits[id], out = (e && e.length >= 9 ? e.slice(0, 10) : RING_REST.slice()) as RingEdit;
  if (out.length < 10 && wholes.some((w) => w.id === id)) out[9] = 1;
  return out;
}
/** told when the rings or their edits change; returns the way to stop being told */
export function onRings(f: () => void): () => void {
  listeners.add(f);
  return () => { listeners.delete(f); };
}

/** the rings as the hero's model has them, and his shirts with theirs (src/npc/hero.ts, when he loads) */
export function setHeroRings(d: HeroRing[], s: HeroShirt[] = []): void {
  base = d.slice(0, MAX_RINGS);
  shirts = s;
  shirtNow = '\0';
  update();
}

/** the rings of the shirt asked for (the first where it is not one of his): the tee's places in their order taken by
 *  its rings */
function wear(): void {
  const id = shirts.some((x) => x.id === shirtWanted) ? shirtWanted : shirts[0]?.id ?? '';
  if (id === shirtNow) return;
  shirtNow = id;
  const rs = shirts.find((x) => x.id === id)?.rings ?? [];
  let k = 0;
  defs = base.map((r) => (r.garment === 'tee' && rs[k] ? rs[k++] : r));
  wholes = wholesOf(defs);
}

/** each garment whole, about the middle of the box its rings stand in: a shoe (a garment all of whose rings have a side)
 *  each side, the right one's frame mirrored as its rings' are */
function wholesOf(rs: HeroRing[]): HeroRing[] {
  const out: HeroRing[] = [];
  for (const g of new Set(rs.map((r) => r.garment))) {
    const mine = rs.filter((r) => r.garment === g);
    for (const side of mine.every((r) => r.side) ? (['l', 'r'] as const) : [null]) {
      const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
      for (const r of side ? mine.filter((x) => x.side === side) : mine) {
        for (let k = 0; k < 3; k++) {
          // (an ellipse's reach along an axis: its radii along u and w together)
          const e = Math.hypot(r.frame[k] * r.radii[0], r.frame[6 + k] * r.radii[1]);
          lo[k] = Math.min(lo[k], r.centre[k] - e);
          hi[k] = Math.max(hi[k], r.centre[k] + e);
        }
      }
      // (a shirt's whole is its own, as its rings are)
      const shirt = mine[0].shirt, at = shirt ? `@${shirt}` : '';
      out.push({ id: (side ? `${g}_whole_${side}` : `${g}_whole`) + at, garment: g, ring: 'whole', side, centre: lo.map((x, k) => (x + hi[k]) / 2),
        frame: [side === 'r' ? -1 : 1, 0, 0, 0, 1, 0, 0, 0, 1], radii: [0, 0], box: hi.map((x, k) => x - lo[k]), ...(shirt ? { shirt } : {}) });
    }
  }
  return out;
}

/** the edits (settings.hero: a ring's id to its nine numbers, a whole's to its ten; `off` the garments he has off, by
 *  commas; `shirt` the shirt he wears; anything else ignored) */
export function setRingEdits(data: Record<string, unknown> | undefined): void {
  edits = {};
  off = new Set(typeof data?.off === 'string' ? data.off.split(',').filter(Boolean) : []);
  shirtWanted = typeof data?.shirt === 'string' ? data.shirt : '';
  for (const [k, v] of Object.entries(data ?? {})) if (Array.isArray(v) && (v.length === 9 || v.length === 10) && v.every((x) => typeof x === 'number')) edits[k] = v as number[];
  update();
}

const F = new THREE.Matrix4(), R = new THREE.Matrix4(), S = new THREE.Matrix4(), M = new THREE.Matrix4(), T = new THREE.Matrix4();
const eul = new THREE.Euler();
const v = new THREE.Vector3(), c = new THREE.Vector3();

/** ring `r` with edit `e`: the matrix that moves a point of his rest pose as the ring moves it */
export function ringMatrix(r: HeroRing, e: RingEdit, out: THREE.Matrix4): THREE.Matrix4 {
  const f = r.frame;
  // (the frame's columns are u, n, w: its rows as stored)
  F.set(f[0], f[3], f[6], 0, f[1], f[4], f[7], 0, f[2], f[5], f[8], 0, 0, 0, 0, 1);
  const d2r = Math.PI / 180;
  R.makeRotationFromEuler(eul.set(e[3] * d2r, e[4] * d2r, e[5] * d2r, 'XYZ'));
  // (a ring has no length: a whole's is its own)
  S.makeScale(e[6] * e[7], r.box ? e[6] * (e[9] ?? 1) : 1, e[6] * e[8]);
  c.fromArray(r.centre);
  // centre + F d, then F R S F^T about the centre
  v.set(e[1], e[0], e[2]).applyMatrix4(F).add(c);
  M.copy(F).multiply(R).multiply(S).multiply(T.copy(F).transpose());
  out.makeTranslation(v.x, v.y, v.z).multiply(M).multiply(T.makeTranslation(-c.x, -c.y, -c.z));
  return out;
}

const W = new THREE.Matrix4();
/** ring `r` as its edit and its garment's whole's put it */
export function ringFinal(r: HeroRing, out: THREE.Matrix4): THREE.Matrix4 {
  ringMatrix(r, ringEdit(r.id), out);
  const w = wholeOf(r);
  return w ? out.premultiply(ringMatrix(w, ringEdit(w.id), W)) : out;
}

const tmp = new THREE.Matrix4();
const nm = new THREE.Matrix3();
function update(): void {
  wear();
  const a = heroRingUniform.value, pl = heroRingPlanes;
  for (let k = 0; k < MAX_RINGS; k++) {
    const r = defs[k];
    if (r) ringFinal(r, tmp); else tmp.identity();
    const m = tmp.elements;
    // (three's matrices are by columns: the rows out)
    for (let i = 0; i < 3; i++) { a[k * 12 + i * 4] = m[i]; a[k * 12 + i * 4 + 1] = m[4 + i]; a[k * 12 + i * 4 + 2] = m[8 + i]; a[k * 12 + i * 4 + 3] = m[12 + i]; }
    // (a plane's normal goes by the inverse transpose)
    if (r) {
      v.fromArray(r.frame, 3).applyMatrix3(nm.getNormalMatrix(tmp)).normalize();
      c.fromArray(r.centre).applyMatrix4(tmp);
      pl[k * 4] = v.x; pl[k * 4 + 1] = v.y; pl[k * 4 + 2] = v.z; pl[k * 4 + 3] = -v.dot(c);
    } else pl.fill(0, k * 4, k * 4 + 4);
  }
  for (const f of listeners) f();
}
update();
