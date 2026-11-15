// A crash's damage record (src/gen/wallDamage.ts DMG_REC: its level, energy and dice) as a fracture of the struck wall's
// span or jersey unit (src/destruct/crackFracture.ts fracture): the solid, the face the cracks are drawn on, the blow,
// what comes away and how deep. The walls job (src/gen/walls.ts) builds what stays and the cracks from it, and the
// pieces once (src/destruct/pieces.ts); the test page (tools/crack) the same, so what is checked there is the game's.
import { Vector3 } from 'three';
import { dice } from '../gen/wallDamage';
import type { Blow } from './crackPattern';
import { JERSEY_BREAK, boxSolid, jerseyFaceZ, jerseySolids, type FaceFrame, type FractureSpec, type Rough, type Solid } from './crackFracture';

/** how much of a fracture is made (Quality.fracture*): pieces as bodies (the largest sliced, the small ones pushed through), the broken faces' finest
 *  edge (m; 0 plain cuts), the thinnest crack drawn (half width, m) */
export interface FractureLook { cap: number; rubbleCap: number; rough: number; minCrack: number }

/** a record's blow: its level (1 cracked, 2 a hole or pieces off, 3 through or a large part off), energy (kJ), the
 *  height it struck at over the ground (m), its seed */
export interface Hit { level: number; kJ: number; h: number; seed: number }

/** a fracture placed on a line: the spec, the span's length along the line (m), where along the span the blow is,
 *  how far below the ground the solid's foot is (m) */
export interface Placed { spec: FractureSpec; len: number; at: number; foot: number }

/** a breach's half width at the ground (m) by the blow (kJ); the physics cuts its collision the same
 *  (wasm/accra-phys lib.rs wall_hit) */
export const breachHalf = (kJ: number): number => 1.4 + Math.min(0.8, kJ / 150);

const roughOf = (len: number, amp: number, seed: number): Rough | null =>
  len > 0 ? { len, amp, big: 0.25, small: Math.max(0.015, len * 0.8), seed } : null;
/** the pieces' broken faces: half as fine again as what stays (they fly off and lie as rubble) */
const PIECE_LEN = 1.5;

/** A compound wall's span about a blow: `hgt` its height over the ground, `t` its thickness, `bond` its blocks (length,
 *  course height; null for precast panels). The solid stands 0.2 m into the ground as the walls do. */
export function wallFracture(hit: Hit, hgt: number, t: number, bond: [number, number] | null, look: FractureLook,
  room: [number, number] = [Infinity, Infinity]): Placed {
  const r = dice(hit.seed ^ 0x2545f491), foot = 0.2, lvl = Math.max(1, Math.min(3, Math.round(hit.level)));
  const half = lvl >= 3 ? breachHalf(hit.kJ) : 0;
  const hole: [number, number] | undefined = lvl === 2 ? [Math.min(1.1, 0.35 + hit.kJ / 60), Math.min(0.75, 0.22 + hit.kJ / 120)] : undefined;
  // (the span about the blow, as much of it as the wall has either side: `room`)
  const want = lvl >= 3 ? 2 * half * 1.4 + 1.6 : lvl === 2 ? Math.max(3.2, 2 * hole![0] + 2.4) : 3.2;
  const before = Math.min(want / 2, room[0]), len = before + Math.min(want / 2, room[1]);
  const H = hgt + foot;
  const solid: Solid = boxSolid(len, H, t);
  const frame: FaceFrame = { o: new Vector3(0, 0, t / 2), du: new Vector3(1, 0, 0), dv: new Vector3(0, 1, 0) };
  const e = Math.min(1, hit.kJ / [1, 25, 45, 90][lvl]);
  const blow: Blow = {
    w: len, h: H, u: before, v: Math.min(H - 0.15, Math.max(foot + 0.2, hit.h + foot)), ru: 0.9, rv: 0.45,
    peak: [0, 4.4, 5.5, 7][lvl] * (0.85 + 0.3 * e), core: lvl >= 2 ? 60 : 0, rc: 0.16,
    bond: bond ? [bond[0], bond[1]] : null, open: lvl === 1 ? 0.0008 : 0.0005, breach: half, spall: 0, hole, px: 0.01, seed: hit.seed,
  };
  // (a hole's middle is where it was struck, at least a course and a half up)
  if (hole) blow.v = Math.min(H - hole[1] * 0.6, Math.max(foot + hole[1] * 0.8, blow.v));
  void r;
  return {
    spec: { solid, frame, blow, cap: look.cap, rubbleCap: look.rubbleCap, rubbleDepth: t / 2, rough: roughOf(look.rough, 0.018, hit.seed & 0xffff), roughPieces: roughOf(look.rough * PIECE_LEN, 0.018, hit.seed & 0xffff),
      minCrack: look.minCrack, density: bond ? 1500 : 2300 },
    len, at: before, foot,
  };
}

/** A jersey unit's span about a blow, its struck side +z (the walls job mirrors it for the other side): cracks over its
 *  struck face; a piece of its top's struck corner broken off (level 2: 0.3 to 0.8 m long, 7 to 17 cm down), or a
 *  large part of its top (level 3: 1 to 2 m, from just over its slope break to its far top corner). */
export function jerseyFracture(hit: Hit, look: FractureLook, top = 0.81, room: [number, number] = [Infinity, Infinity]): Placed {
  const r = dice(hit.seed ^ 0x165667b1), lvl = Math.max(1, Math.min(3, Math.round(hit.level)));
  const half = lvl >= 3 ? 0.5 + 0.5 * r() + Math.min(0.5, hit.kJ / 600) : 0.15 + 0.25 * r();
  const want = lvl >= 2 ? Math.max(2.0, 2 * half * 1.3 + 1.2) : 2.4;
  const at = Math.min(want / 2, room[0]), len = at + Math.min(want / 2, room[1]);
  const solid = jerseySolids(len, top);
  const frame: FaceFrame = { o: new Vector3(0, 0, 0.3), du: new Vector3(1, 0, 0), dv: new Vector3(0, 1, 0) };
  const blow: Blow = {
    w: len, h: top, u: at, v: Math.min(top - 0.1, Math.max(0.35, hit.h)), ru: 0.7, rv: 0.3,
    peak: 2.5 + lvl * 1.5, core: lvl >= 2 ? 40 : 0, rc: 0.12, bond: null, open: 0.0005, breach: 0, spall: 0, px: 0.005, seed: hit.seed,
  };
  let depth: [Vector3, Vector3] | null = null;
  if (lvl >= 2) {
    const drop = lvl >= 3 ? 0.3 + 0.15 * r() : 0.07 + 0.1 * r();
    const u0 = at - half * (0.7 + 0.6 * r()), u1 = at + half * (0.7 + 0.6 * r());
    const vb = lvl >= 3 ? 0.36 + 0.05 * r() : top - drop + 0.01;
    blow.chip = [u0, u1, vb, Math.min((u1 - u0) * 0.3, lvl >= 3 ? 0.12 + 0.2 * r() : 0.04 + 0.08 * r())];
    // the break: a plane from just under the chip's foot on the struck face, in to the top's middle (a chip) or down
    // past the far top corner (a large part), leaning a little along the unit
    const p1y = vb - 0.015, p1z = jerseyFaceZ(p1y, top);
    const p2y = lvl >= 3 ? top - drop * 0.3 : top + 0.01, p2z = lvl >= 3 ? -0.09 : -0.02 - 0.04 * r();
    const dy = p2y - p1y, dz = p2z - p1z;
    const n = new Vector3((r() - 0.5) * 0.12, -dz, dy);
    if (n.y + n.z < 0) n.negate();
    depth = [n.normalize(), new Vector3(at, p1y, p1z)];
  }
  return {
    spec: { solid, seams: [[new Vector3(0, 1, 0), new Vector3(0, JERSEY_BREAK, 0)]], frame, blow, depth, cap: look.cap, rubbleCap: look.rubbleCap, rubbleDepth: 0.05, faceOff: (v) => jerseyFaceZ(v, top) - 0.3,
      rough: roughOf(look.rough, lvl >= 3 ? 0.03 : 0.015, hit.seed & 0xffff), roughPieces: roughOf(look.rough * PIECE_LEN, lvl >= 3 ? 0.03 : 0.015, hit.seed & 0xffff), minCrack: look.minCrack, density: 2400 },
    len, at, foot: 0,
  };
}
