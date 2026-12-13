// Bespoke's junctions (ADR-0029 B2, PROMPT P2): where two tubes meet, the room the cloth needs there.
//
// The patches themselves are the blocks' (make.ts): the yokes between the neckline, the armholes and the torso's last
// ring, Coons patches laid on the skin at a clearance blended from their edges; the crotch's bridge on the midline and
// the patch from each leg to the waist. What a junction adds is room:
//
// - **Under the arm, at rest** (a sleeveless armhole, the vest's): cut below the armpit and wider of the arm's root,
//   its top in from the shoulder's tip, and its cloth stood further off the skin at the opening. A raised arm lifts the
//   skin before and behind the armpit out under the cloth, and the deltoid bunches over the shoulder.
// - **In motion, at both** (ADR-0030): the garment's own correctives, fitted at tool time by pushing the cloth out of
//   the body over the keys' poses and the legs' range (import/pipeline.ts, ownCorrectives). A rest shape can't give the
//   crotch room in a squat: the cloth bridging the hip's fold turns with the crease into the belly, and standing it
//   further off at rest put more of it there (1 cm: 2.87 %, 3 cm: 3.03 %, against 2.97 %).
import { add, dot, len, lerp3, mul, sub, type V3 } from './body';
import type { Sheet } from './mesh';

/** a sleeveless armhole's foot under the armpit, regular and deep (m, an adult's) */
export const ARMHOLE_DROP: Record<string, number> = { regular: 0.045, deep: 0.07 };
/** how much wider of the arm's root a sleeveless armhole is cut (m, an adult's) */
export const ARMHOLE_OPEN = 0.02;
/** a sleeveless armhole's cloth stood off the skin by this much more at the opening, fading out over ARMHOLE_REACH
 *  (m, an adult's): a raised arm lifts the skin before the armpit and behind it out under the cloth */
export const ARMHOLE_LIFT = 0.008, ARMHOLE_REACH = 0.07;
/** a sleeveless armhole's top: this share of the way in from the shoulder's tip to the neck's side, regular and deep
 *  (the strap ends inside the deltoid, which bunches up over the shoulder as the arm rises). Its top was grown 3.4 cm
 *  over this and laid on the skin from there, and came down 2 cm further in; capped at it (make.ts capTop), the strap
 *  lies on the shoulder's slope, and at the 0.3 and 0.45 it had been, ending 2 cm further out, a woman's tank went
 *  through more with the arms up (the 80-year-old's 0.89 % → 2.85 %); here, 1.12 %, and the thin woman's 6.45 → 6.00 */
export const ARMHOLE_IN: Record<string, number> = { regular: 0.4, deep: 0.58 };

/** a sleeveless armhole's top: `tip` (the shoulder's) moved in toward `neckSide` (the neck's base at that side) */
export const armholeTop = (tip: V3, neckSide: V3, armhole: string): V3 => lerp3(tip, neckSide, ARMHOLE_IN[armhole]);

/** how far up a sleeveless armhole its top is laid on the skin: from this share of its height over its foot, blended
 *  in to the whole of it at the top */
export const STRAP_FROM = 0.55;

/** an armhole's loop placed (`foot` its foot, `up` the way up its plane), its foot kept. A sleeveless one's top laid on
 *  the skin over the shoulder, the strap's edge (`onSkin`'s place for a point, blended in from STRAP_FROM of the loop's
 *  height to the whole at the top; null for a sleeve's armhole, which ends at the shoulder's tip). The rest moved out
 *  only where it is nearer the skin than the opening's clearance (`outOf`, the move out, none when clear): behind the
 *  armpit the back's fold stands through the loop's plane, 7–16 mm inside the hull of the arm's root, and pushed out
 *  point by point when the sheet was finished, the tee's sleeve cap folded back over the back panel at the seam. The
 *  moves smoothed along the loop before they are made (the skin nearest a point can jump between neighbours, and the
 *  push-out, point by point, bent the vest's loop 48° behind the armpit), in CLEAR_ROUNDS rounds, so what the smoothing
 *  leaves inside is moved by the next. (Grown with the hull, the vest's top stood 3–5 cm above the shoulder, and the
 *  shoulder seam, laid on the skin, rose to it as a fin at the strap's outer corner) */
export function placeArmhole(loop: V3[], foot: V3, up: V3, onSkin: ((q: V3) => V3) | null, outOf: (q: V3) => V3): void {
  const n = loop.length, hs = loop.map((q) => dot(sub(q, foot), up)), hi = Math.max(...hs);
  const w = hs.map((h) => {
    if (!onSkin) return 0;
    const t = (h / hi - STRAP_FROM) / (1 - STRAP_FROM);
    return t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
  });
  for (let round = 0; round < CLEAR_ROUNDS; round++) {
    let d: V3[] = loop.map((q, i) => (i === 0 ? [0, 0, 0] : w[i] > 0 ? add(mul(sub(onSkin!(q), q), w[i]), mul(outOf(q), 1 - w[i])) : outOf(q)));
    for (let pass = 0; pass < STRAP_SMOOTH; pass++) d = d.map((x, i) => (i === 0 ? x : mul(add(add(d[(i - 1 + n) % n], mul(x, 2)), d[(i + 1) % n]), 0.25)));
    for (let i = 1; i < n; i++) loop[i] = add(loop[i], d[i]);
  }
}

/** rounds of an armhole's placement */
export const CLEAR_ROUNDS = 8;

/** passes of [1 2 1] over the strap's moves along the loop */
export const STRAP_SMOOTH = 6;

/** a sleeveless armhole's foot rounded (in its plane: the foot at the origin, `q[1]` up): no point within 1.4 r of the
 *  foot, side to side and up, above the parabola through it of radius `r`. The foot is a V for a sleeve to be sewn into
 *  (make.ts, FOOT); left open, its point turned 70° under the arm. The parabola meets the V's sides 1.4 r out, a 20°
 *  turn there, and the foot turns about 35° */
export const roundFoot = (q: [number, number], r: number): [number, number] =>
  Math.abs(q[0]) < 1.4 * r && q[1] < 1.4 * r ? [q[0], Math.min(q[1], (q[0] * q[0]) / (2 * r))] : q;

/** the radius over which a sleeveless armhole's outline is rounded (m, an adult's; make.ts takes a sample and a half
 *  of the level when that is more, at most twice this) */
export const CORNER_R = 0.02;

/** a closed outline's corners rounded over about `r`: resampled every r/6 along its length, then smoothed [1 2 1]
 *  18 times (a gaussian of σ ≈ r/2 along it). A sleeveless armhole's outline (the hull of the arm's root clipped to
 *  the foot's V) turned ~55° within a centimetre where the V's side met the hull behind the armpit (the teen's; a
 *  sleeve sewn in hid it), and cutting corners by the outline's own points (Chaikin's) rounded it over only those
 *  few millimetres. The smooth parts move in by about σ²/2ρ (under a millimetre on a ring of 8 cm) */
export function roundCorners(poly: [number, number][], r: number): [number, number][] {
  const n0 = poly.length, cum = [0];
  for (let i = 0; i < n0; i++) { const a = poly[i], b = poly[(i + 1) % n0]; cum.push(cum[i] + Math.hypot(b[0] - a[0], b[1] - a[1])); }
  const L = cum[n0], n = Math.max(12, Math.round(L / (r / 6)));
  let p: [number, number][] = [];
  for (let k = 0, j = 0; k < n; k++) {
    const t = (L * k) / n;
    while (j < n0 - 1 && cum[j + 1] <= t) j++;
    const a = poly[j], b = poly[(j + 1) % n0], f = (t - cum[j]) / Math.max(1e-12, cum[j + 1] - cum[j]);
    p.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]);
  }
  for (let it = 0; it < 18; it++) p = p.map((q, i) => { const a = p[(i - 1 + n) % n], b = p[(i + 1) % n]; return [(a[0] + 2 * q[0] + b[0]) / 4, (a[1] + 2 * q[1] + b[1]) / 4]; });
  return p;
}

/** the radius of a sleeveless armhole's rounded foot (m, an adult's) */
export const FOOT_R = 0.02;

/** the gusset under the arm at rest: each point of `S` within ARMHOLE_REACH of the armhole's loop (`loop`, its ids, the
 *  foot first) kept further off the skin than `out`, by ARMHOLE_LIFT at the opening fading as the square of the
 *  distance, and none up the strap: the loop's lift faded out as its top is laid on the skin (placeArmhole's blend,
 *  from STRAP_FROM of its height to the top). Lifted all round, the strap's outer end stood 1.7 cm off the shoulder
 *  and 4 cm over its tip, a square shoulder level with the neck's base (Kobina's tank, 26 Nov). `s`: the body's scale */
export function underarmGusset(S: Sheet, loop: number[], out: number, s: number): void {
  const pts = loop.map((v) => S.P[v]), reach = ARMHOLE_REACH * s;
  const hs = pts.map((q) => q[1] - pts[0][1]), hi = Math.max(...hs);
  const lift = hs.map((h) => { const t = (h / hi - STRAP_FROM) / (1 - STRAP_FROM); return t <= 0 ? 1 : t >= 1 ? 0 : 1 - t * t * (3 - 2 * t); });
  for (let v = 0; v < S.P.length; v++) {
    let up = 0;
    for (let i = 0; i < pts.length; i++) {
      const d = len(sub(pts[i], S.P[v]));
      if (d < reach) up = Math.max(up, lift[i] * (1 - d / reach) ** 2);
    }
    if (up > 0) S.clear[v] = Math.max(S.clear[v] ?? out, out + ARMHOLE_LIFT * s * up);
  }
}

