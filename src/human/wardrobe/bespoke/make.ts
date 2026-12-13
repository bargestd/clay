// Bespoke's blocks made (ADR-0029, P1.3–P1.4): the bodice and the trouser from their parameters on a reference, each
// level at its own density (fewer rings and fewer points a ring, not reduced), and the levels as the importer's compute
// takes them: one cloth holding every level's vertices, each level's triangles, its named openings.
//
// The bodice: the torso a tube by height from the hem to the armholes' foot; above it a yoke in front and one behind,
// each a patch over four curves (the torso's last ring, the two armholes, the shoulder seams and the neckline) pushed
// off the skin; the sleeves from the armholes down the arm, their caps blended from the armhole into the arm's rings.
// The trouser: the waist a tube by height from the waistband to where the legs part; a bridge under the crotch on the
// midline, the crotch seam; each leg from its half of that ring and the bridge down the leg, its rings by height,
// clipped at the midline. A patch's inside is smoothed and kept off the skin; the tubes' rings and the openings stay.

import { add, Body, cross, dot, len, lerp3, mul, sub, unit, type V3 } from './body';
import { arcLength, clip2, coons, extents, hull2, offset2, polyline, resample, ring, sharpest, to2, to3, type Frame, type V2 } from './tube';
import { finish, Sheet, type Built, type FinishOptions } from './mesh';
import { bendingLength, CLOTH } from './cloth';
import { ARMHOLE_DROP, ARMHOLE_LIFT, ARMHOLE_OPEN, armholeTop, CORNER_R, FOOT_R, placeArmhole, roundCorners, roundFoot, underarmGusset } from './junction';
import { blockSpec, categoryOf, colourBlockSlot, lookPartsOf, paramsOf, templateOf, type Recipe } from './recipe';
import { copyLevel, type Copy } from './copy';
import { PART_MATERIALS, RISE, buttonTone, makeParts, metalTone, openNeck, partLooks, sagOf, withParts } from './parts';
export { RISE } from './parts';
import { bra, brief, SHELL_OUT, SHELL_THICK } from './shell';
import { BODYCON_TAPER, hang, type Slit } from './hang';
import { categorySpec, REGISTRY } from '../format/registry';
import type { Category, FitTemplate, RGB, TintClass } from '../format/types';
import { blockHandles, type MakeHandle } from './handles';

export interface LevelSpec { h: number; inner: boolean; rim: 0 | 1 | 2; relax: number; faces: boolean }
/** each level's spacing between rings and between a ring's points (m), whether it keeps a whole inner surface, and its
 *  rim (middle and far: the outer surface alone, seen from too far off to look into an opening) */
export const LEVELS: LevelSpec[] = [
  { h: 0.016, inner: true, rim: 2, relax: 4, faces: false },
  { h: 0.025, inner: true, rim: 1, relax: 4, faces: false },
  { h: 0.04, inner: true, rim: 1, relax: 3, faces: true },
  { h: 0.09, inner: false, rim: 0, relax: 2, faces: true },
  { h: 0.18, inner: false, rim: 0, relax: 2, faces: true },
];
/** the fixtures' clearance and thickness (test_garments.mjs: the inside 5 mm off, 2.5 mm thick, so the outside 7.5 mm
 *  off); a facing's depth. A block is made as its outer surface, OUT off the skin, its inside THICK under it */
export const CLEAR = 0.005, THICK = 0.0025, OUT = CLEAR + THICK, FACING = 0.015;
/** the ease added each side of a ring, an adult's (m; graded by stature) */
export const EASE: Record<string, number> = { skinTight: 0, fitted: 0.006, regular: 0.015, loose: 0.03 };
/** how much further off the body a top worn over others is made, by its `layer` (ADR-0040; m, an adult's, graded by
 *  stature): a hoodie or a jumper over a tee, a jacket over both; an undershirt (the base) as close as a tee, the
 *  shirt laid over it by the stack. The stack's fit (fitter.ts, fit_over) still lays it
 *  over what is worn under it; this is the room it is cut with, so it stands off as a garment over another does */
export const LAYER_CLEAR: Record<string, number> = { base: 0, inner: 0, mid: 0.004, outer: 0.008 };
/** a recipe's layer, its slot in the stack (ADR-0040): a bodice's `layer`; otherwise undefined, its category's */
export function layerOf(r: Pick<Recipe, 'block' | 'line' | 'params'>): 'base' | 'inner' | 'mid' | 'outer' | undefined {
  const l = paramsOf(r).layer;
  return l === 'base' || l === 'inner' || l === 'mid' || l === 'outer' ? l : undefined;
}
/** the clearance a recipe's outer surface is made at on a body of `scale` */
const outOf = (layer: unknown, scale: number) => CLEAR + THICK + (LAYER_CLEAR[String(layer)] ?? 0) * scale;

const PI = Math.PI;
/** how far a straight cut hangs from the chest: the share of the way from a ring's own depth to the deepest above it
 *  (0.5 until ADR-0036: Kobina, "they don't hang on the shoulder; just surround the body") */
export const HANG = 0.75;
/** … and at the sides: the share of the way from a ring's own half-width to the widest above it (a straight tee is near
 *  a cylinder from the chest down; 0 until ADR-0036, the arms hanging by the sides in the street's rest) */
export const HANG_SIDE = 0.6;
/** the tightest hollow a bodice's front and back follow down the body, its radius (m, an adult's; graded by stature) */
const BRIDGE = 0.1;
/** the steepest a bodice's front and back fall in going down from what stands out above (the bust, the shoulder blades) */
const FALL = 0.35;
/** the armhole's foot: its sides' rise against their run, forward and back from the foot */
const FOOT = 0.7;
type Params = Record<string, string | number>;
/** passes of [1 2 1] over a yoke's or a sleeve cap's row's moves onto the skin */
const YOKE_SMOOTH = 4;
const horizontal = (y: number): Frame => ({ o: [0, y, 0], a: [1, 0, 0], b: [0, 0, 1] });
const UP: V3 = [0, 1, 0];
const mean = (...ps: V3[]): V3 => mul(ps.reduce((a, b) => add(a, b), [0, 0, 0] as V3), 1 / ps.length);
const perimeter2 = (h: V2[]) => h.reduce((s, q, i) => s + Math.hypot(h[(i + 1) % h.length][0] - q[0], h[(i + 1) % h.length][1] - q[1]), 0);
const quarters = (M: number) => ({ meridians: [0, PI / 2, PI, 1.5 * PI], counts: [M / 4, M / 4, M / 4, M / 4], dir: 1 as const });
/** a multiple of four, at least eight, near girth / h */
const count4 = (girth: number, h: number) => 4 * Math.max(2, Math.round(girth / (4 * h)));

/** a long sleeve's end: its share of the forearm past the elbow (t 1 the elbow, 2 the wrist), just short of the wrist */
/** a hem ring's sharpest turn before its corners are rounded (degrees), and the rounding's radius (m, at scale 1) */
export const HEM_TURN = 40, HEM_ROUND = 0.012;
/** a full leg's hem's clearance over the cloth's own (m, at scale 1) */
export const HEM_CLEAR = 0.004;
/** a boxy cut's depth ease over the ease's own */
export const BOXY_EASE = 1.15;
export const SLEEVE_LONG = 1.92;
/** a camp collar's neck: its V's point this far under the neck's base (m, an adult's; a V neck's is 0.11) */
export const CAMP_DEPTH = 0.14;
/** a scoop neck: its middle this far under the neck's base (m, an adult's), its ends this share of the shoulder seam out
 *  from the neck's side */
export const SCOOP = { depth: 0.1, wide: 0.3 };
/** a thin strap: its outer edge (a sleeveless armhole's top) this share of the way in from the shoulder's tip to the
 *  neck's side, the middle of the shoulder; its width (m, an adult's) */
export const THIN_STRAP = { at: 0.5, width: 0.012 };
/** a broad strap, a vest's (a hi-vis vest's, a waistcoat's): its outer edge (a sleeveless armhole's top) this share of
 *  the way in from the shoulder's tip to the neck's side, whatever the armhole's depth. Kobina's hi-vis vest model
 *  (Issa, CC BY 4.0) has its strap 10 cm across over the shoulder, the armhole's top 3 cm in from the tip, room for the
 *  5 cm tape's brace between its bindings; the regular armhole's top, 0.4 of the way in, left 3.5 cm and the deep one
 *  2.1 (ARMHOLE_IN) */
export const BROAD_STRAP = { at: 0.2 };
/** a sleeveless armhole's top eased down to the strap's set point over this (m, an adult's): what stands within it
 *  under the point is lowered smoothly, what stands over it brought to it (make.ts capTop) */
export const TOP_EASE = 0.02;
/** an outline (in its plane, `q[1]` up) with nothing over `top`: its points every `step` along it, each above
 *  `top − ease` lowered as top − ease + ease·tanh(over / ease), so the outline meets the cap without a corner */
function capTop(poly: V2[], top: number, ease: number, step: number): V2[] {
  const dense: V2[] = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / step));
    for (let k = 0; k < n; k++) dense.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]);
  }
  const y0 = top - ease;
  return dense.map((q) => (q[1] > y0 ? [q[0], y0 + ease * Math.tanh((q[1] - y0) / ease)] : q));
}
/** a neckline's lowest over the torso's last ring (m, an adult's): a V's point, a scoop's middle, a bare back's */
export const NECK_FLOOR = 0.03;
/** a collared top's neckline up the neck from its base at the back and the sides (m, an adult's): a shirt's collar seam is
 *  round the neck's column (make.ts crewAt) */
export const COLLAR_RISE = 0.015;
/** a single strap's bare side: the side seam carried this far over the torso's last ring, the edge's end there (m, an
 *  adult's. At 2.5 cm the edge's end stood 2 cm under the armpit, and the arms raised to 150° went through 2.2 % of a
 *  thin woman's blouse there; at 1.5, 1.4 %) */
export const BARE_RISE = 0.015;
/** how far each way of the elbow a long sleeve's line is rounded (m, an adult's): its rings turn from square to the upper
 *  arm to square to the forearm over this, so they stay apart on the inside of the bend (the arm's radius, ~5 cm, is
 *  less than the bend's) */
export const ELBOW_ROUND = 0.07;
/** the arm's first ring no further down the arm than this (t: 0 the shoulder's tip, 1 the elbow). At a coarse level a
 *  row's spacing is most of a small arm, and pushed a row under a deep armhole's foot the first ring went to the cuff:
 *  the cap's rows, laid from the armhole to it, were a web from the side to the wrist (an infant's long sleeve at the
 *  middle and far levels) */
export const SLEEVE_FIRST_MAX = 0.6;
/** a sleeve's end moved by sleeveLength (ADR-0037) no nearer the shoulder than this (t), nor past the wrist's */
export const SLEEVE_SHORTEST = 0.22, SLEEVE_LONGEST = 1.96;
/** a top's hem lengthened (hemLength) no lower than this over the crotch (m, an adult's): the legs part under it */
export const LONGEST_HEM = 0.03;
/** a length parameter (m, an adult's) as a number: none is 0 */
const lengthOf = (v: unknown) => (Number.isFinite(Number(v)) ? Number(v) : 0);
/** the arm's t (0 the shoulder's tip, 1 the elbow, 2 the wrist) `dm` metres along the arm from t0 (back up it when
 *  negative), held between SLEEVE_SHORTEST and SLEEVE_LONGEST */
export function alongArm(tip: V3, el: V3, wrist: V3, t0: number, dm: number): number {
  const Lu = Math.max(1e-3, len(sub(el, tip))), Lf = Math.max(1e-3, len(sub(wrist, el)));
  let t = t0, m = dm;
  if (m > 0) {
    if (t < 1) { const go = Math.min(m, (1 - t) * Lu); t += go / Lu; m -= go; }
    t += m / Lf;
  } else if (m < 0) {
    if (t > 1) { const go = Math.min(-m, (t - 1) * Lf); t -= go / Lf; m += go; }
    t += m / Lu;
  }
  return Math.min(SLEEVE_LONGEST, Math.max(SLEEVE_SHORTEST, t));
}

/** v turned by the least rotation taking the unit a to the unit b */
function rotateTo(v: V3, a: V3, b: V3): V3 {
  const k = cross(a, b), sn = len(k), c = dot(a, b);
  if (sn < 1e-9) return v;
  const kh = mul(k, 1 / sn);
  return add(add(mul(v, c), mul(cross(kh, v), sn)), mul(kh, dot(kh, v) * (1 - c)));
}

/** the arm's line by t (0 the shoulder's tip, 1 the elbow, 2 the wrist), the elbow rounded over `e` each way: a
 *  quadratic Bézier from `e` before it to `e` after it with the elbow its control point. `t0` where the rounding starts
 *  (to there the line is the upper arm's, as a short sleeve's); `evenly` the t of rows a spacing `h` apart by length */
function elbowCurve(tip: V3, el: V3, wr: V3, e: number) {
  const Lu = len(sub(el, tip)), Lf = len(sub(wr, el)), dU = unit(sub(el, tip)), dF = unit(sub(wr, el));
  const t0 = 1 - Math.min(0.45, e / Lu), t2 = 1 + Math.min(0.45, e / Lf);
  const P0 = add(tip, mul(sub(el, tip), t0)), P2 = add(el, mul(sub(wr, el), t2 - 1));
  const at = (t: number): V3 => {
    if (t <= t0) return add(tip, mul(sub(el, tip), t));
    if (t >= t2) return add(el, mul(sub(wr, el), t - 1));
    const u = (t - t0) / (t2 - t0);
    return add(add(mul(P0, (1 - u) ** 2), mul(el, 2 * u * (1 - u))), mul(P2, u * u));
  };
  const tangent = (t: number): V3 => {
    if (t <= t0) return dU;
    if (t >= t2) return dF;
    const u = (t - t0) / (t2 - t0);
    return unit(add(mul(sub(el, P0), 2 * (1 - u)), mul(sub(P2, el), 2 * u)));
  };
  const evenly = (ta: number, tb: number, h: number): number[] => {
    if (tb <= t0) {
      const n = Math.round((Lu * (tb - ta)) / h);
      return Array.from({ length: n + 1 }, (_, i) => (n ? ta + ((tb - ta) * i) / n : ta));
    }
    const N = 400, ts = Array.from({ length: N + 1 }, (_, i) => ta + ((tb - ta) * i) / N), cum = [0];
    for (let i = 1; i <= N; i++) cum.push(cum[i - 1] + len(sub(at(ts[i]), at(ts[i - 1]))));
    const L = cum[N], n = Math.max(1, Math.round(L / h)), out = [ta];
    for (let k = 1, i = 0; k <= n; k++) {
      const sk = (L * k) / n;
      while (i < N - 1 && cum[i + 1] < sk) i++;
      out.push(ts[i] + ((ts[i + 1] - ts[i]) * (sk - cum[i])) / Math.max(1e-12, cum[i + 1] - cum[i]));
    }
    return out;
  };
  return { t0, at, tangent, evenly };
}

/** the heights a block grades from: the waist, the crotch, the knees and the ankles */
function heights(B: Body) {
  const waist = mean(B.lm('waistFront'), B.lm('waistBack'), B.lm('waist.L'), B.lm('waist.R'));
  const crotch = B.lm('crotch');
  const knee = (B.lm('knee.L')[1] + B.lm('knee.R')[1]) / 2, ankle = (B.lm('ankle.L')[1] + B.lm('ankle.R')[1]) / 2;
  // registry adultOnly.drop: 0 the waist, 1 the crotch, 2 the knee, 3 the ankle, piecewise straight between
  const atDrop = (d: number) => {
    const ys = [waist[1], crotch[1], knee, ankle];
    const i = Math.min(2, Math.max(0, Math.floor(d)));
    return ys[i] + (ys[i + 1] - ys[i]) * (d - i);
  };
  return { waistY: waist[1], crotch, kneeY: knee, ankleY: ankle, atDrop };
}

/** the neck's base round its middle, smoothed: at angle φ (atan2 of z over x) its point. (The border's radius and height
 *  each a sum of its first four harmonics round the neck: averaged over a window alone, the back's height wobbled 5 mm
 *  between points 2 cm apart where the trapezius meets the neck, and the crew's neckline turned 47° there) */
function neckBase(B: Body): (phi: number) => V3 {
  const pts = B.border('torso', 'neck').map((v) => B.at(v));
  const c = mean(...pts);
  const polar = pts.map((p) => ({ a: Math.atan2(p[2] - c[2], p[0] - c[0]), r: Math.hypot(p[0] - c[0], p[2] - c[2]), y: p[1] }));
  const windowed = (phi: number) => {
    let w = 0, r = 0, y = 0;
    for (const q of polar) {
      let d = Math.abs(q.a - phi) % (2 * PI);
      if (d > PI) d = 2 * PI - d;
      const k = Math.max(0, 1 - d / 0.35);
      w += k; r += k * q.r; y += k * q.y;
    }
    return [r / (w || 1), y / (w || 1)];
  };
  const N = 72, H = 4, samples = Array.from({ length: N }, (_, i) => windowed((2 * PI * i) / N));
  const coef = (k: number, j: number) => {
    let a = 0, b = 0;
    for (let i = 0; i < N; i++) { const t = (2 * PI * i * k) / N; a += samples[i][j] * Math.cos(t); b += samples[i][j] * Math.sin(t); }
    return [(k ? 2 : 1) * a / N, (k ? 2 : 1) * b / N];
  };
  const F = [0, 1].map((j) => Array.from({ length: H + 1 }, (_, k) => coef(k, j)));
  const at = (j: number, phi: number) => F[j].reduce((s, [a, b], k) => s + a * Math.cos(k * phi) + b * Math.sin(k * phi), 0);
  return (phi: number) => { const r = at(0, phi); return [c[0] + r * Math.cos(phi), at(1, phi), c[2] + r * Math.sin(phi)]; };
}

/** a polyline smoothed `it` times along itself (1-2-1), its ends kept */
function smoothLine(pts: V3[], it: number): V3[] {
  let p = pts;
  for (let i = 0; i < it; i++) p = p.map((q, j) => (j === 0 || j === p.length - 1 ? q : mul(add(add(p[j - 1], p[j + 1]), mul(q, 2)), 0.25)));
  return p;
}

/** p moved along the skin's smoothed normal (less any part along `along`) to `c` off it (the tangent plane of its
 *  nearest vertex, a few rounds) */
function onSkin(B: Body, p: V3, c: number, zone: Set<number>, along?: V3): V3 {
  const a = along ? unit(along) : null;
  for (let i = 0; i < 4; i++) {
    const h = B.nearest(p, 0.2, zone);
    if (!h || Math.abs(h.d - c) < 2e-4) break;
    let n = B.smoothNormalAt(h.v);
    // (not along `along`, the row's own way: a point keeps its place across the row)
    if (a) n = unit(sub(n, mul(a, dot(n, a))));
    p = add(p, mul(n, (c - h.d) / Math.max(0.5, dot(n, h.n))));
  }
  return p;
}

/** a top's front and back pinned for its rest drape where they lie on skin that faces up (ADR-0042): within this of
 *  their clearance (m) on skin whose normal's height is over CARRY_UP (the shoulders' tops) */
export const CARRY_GAP = 0.004, CARRY_UP = 0.5;
/** a top's pins for its rest drape as cloth (ADR-0042), on its yokes (`grids`: the front's and the back's from the
 *  torso's top ring up): each one's top row (the neckline and the shoulder seams), and where it lies on skin that faces
 *  up, which carries the cloth's weight. (Held by its neckline alone, the cloth slid off the shoulders' slope and a
 *  crease ran round the chest where the yoke met the torso's rings. The torso's rings are not pinned: a hem lengthened
 *  to the seat lay on its top, which faces up, and pinned there the cloth dented in at the small of the back) */
function carried(S: Sheet, B: Body, grids: number[][][], out: number): void {
  const ids = [...new Set(grids.flat(2).filter((v) => v >= 0))];
  for (const g of grids) for (const v of g[g.length - 1]) if (v >= 0) S.pins.add(v);
  // (and the neckline all round: a single strap's runs down across the chest and the back to the bare side's armpit,
  // and held by its strap alone the back sagged off it and buckled in diagonal folds under the strap)
  for (const v of S.openings.find((o) => o.name === 'neck')?.loop ?? []) S.pins.add(v);
  const pts = new Float64Array(3 * ids.length), hit = new Float64Array(4 * ids.length);
  ids.forEach((v, i) => pts.set(S.P[v], 3 * i));
  B.deepestAll(pts, ids.map((v) => S.zone[v] ?? undefined), hit);
  ids.forEach((v, i) => { if (hit[4 * i] < out + CARRY_GAP && hit[4 * i + 2] > CARRY_UP) S.pins.add(v); });
}

/** a top's front and back draped this much further off the body than its sleeves (ADR-0042), m. Lifted by the cloth's
 *  thickness alone (2.5 mm, to its clearance), the men's zip jacket still strained 0.69 % of its area past 0.5 on the
 *  muscular man; at 4 mm it, the hoodie and the beach shirt all pass */
export const TORSO_LIFT = 0.004;

/** the hip hem's length down from the neck's base, a share of the one to halfway from the waist to the crotch (Kobina,
 *  25 Nov: "the default hem height (length) is too small make it 12% higher": an adult's top 6 cm longer) */
export const HIP_HEM = 1.12;
/** a bodice's hem height: its `hem`'s, lengthened by hemLength (ADR-0037), never past LONGEST_HEM over the crotch,
 *  where the legs part */
export function bodiceHemY(B: Body, p: Params): number {
  const H = heights(B), s = B.scale, neck = B.lm('neckBase')[1];
  const at = ({ hip: neck - HIP_HEM * (neck - (H.waistY + H.crotch[1]) / 2), pastWaist: H.waistY - 0.05 * s, waist: H.waistY, crop: H.waistY + 0.08 * s } as Record<string, number>)[p.hem as string];
  return Math.max(H.crotch[1] + LONGEST_HEM * s, at - lengthOf(p.hemLength) * s);
}

/** the bodice's outer surface on the sheet (P1.3); `joined` (a dress's): its hem ring left open below for the skirt,
 *  not an opening. { hem, M }: the hem ring's ids and its count */
function bodice(S: Sheet, B: Body, p: Params, h: number, joined = false): { hem: number[]; M: number } {
  // (its clearance by its layer, ADR-0040: a mid or an outer top stands further off, sleeves and all)
  const s = B.scale, E = EASE[p.ease as string] * s, OUT = outOf(p.layer, s);
  const H = heights(B);
  const hemY = bodiceHemY(B, p);
  // (a sleeveless armhole is cut below the armpit and wider of the arm's root, as a vest's is: at the armpit's foot,
  // the skin a raised arm lifts went through its rim, 2.9–4.8 % of the vest inside the body)
  const sleeveless = p.sleeve === 'none';
  // (the women's cuts, P4.3: a single strap, `one` its side, the other's armhole and the neckline one opening; thin
  // straps; a bare back. Nothing below takes the two sides for mirrors)
  const one = p.neck === 'oneShoulder' ? (p.shoulder as 'L' | 'R') : null;
  const bare = one === 'L' ? 'R' : one === 'R' ? 'L' : null;
  const thin = sleeveless && p.straps === 'thin';
  const broad = sleeveless && p.straps === 'broad';
  const sides = (['L', 'R'] as const).filter((sd) => sd !== bare);
  const drop = (sleeveless ? ARMHOLE_DROP[p.armhole as string] : p.armhole === 'deep' ? ONESIE_ARMHOLE_DROP[p.sleeve as string] : p.ease === 'loose' ? 0.025 : 0.008) * s;
  const yA = Math.min(B.lm('armpit.L')[1], B.lm('armpit.R')[1]) - drop;
  const torso = B.regionsOf(['torso']), torsoZone = B.regionsOf(['torso', 'neck', 'upperArm.L', 'upperArm.R']);
  const chest = hull2(B.section([0, yA, 0], UP, torso).map((q) => [q[0], q[2]] as V2));
  const M = count4(perimeter2(chest) + 2 * PI * (OUT + E), h);
  // the torso, from the top down. Its ease is in depth only: in the street's rest the arms hang within a few millimetres
  // of the torso's sides (7 mm at the average woman's waist), and cloth eased out to the side is inside them there. A
  // straight cut hangs from the chest in front and behind, half the way from each ring's own depth to the deepest above
  // it (all the way, the cloth stood 4 cm off the small of the back and a woman's deeper one strained it past the
  // gate: 0.93 % of an 80-year-old woman's past 0.5); a boxy one all the way, with BOXY_EASE more ease (at ×1.6 a
  // muscular man's back was strained past the gate, 0.81 % of the beach shirt past 0.5: the cloth stood further off it)
  const nT = Math.max(1, Math.ceil((yA - hemY) / h));
  // (a dress's waist size at its seam to the skirt, `waistSize` (Kobina, 27 Nov: "add waist settings for skirts and
  // dresses"): that girth over the body's as ease round the hem ring, faded out over WAIST_FADE up the bodice; under 0
  // taken in by its clearance, down to WAIST_HUG off the skin)
  const dWaist = joined ? (lengthOf(p.waistSize) * s) / (2 * PI) : 0;
  const waistAt = (y: number) => { const t = Math.min(1, Math.max(0, (y - hemY) / (WAIST_FADE * s))); return dWaist * (1 - t * t * (3 - 2 * t)); };
  const Eb = E * (p.cut === 'boxy' ? BOXY_EASE : 1);
  const clearAt = (y: number) => waistFit(Eb, OUT, waistAt(y)).clear;
  /** how far a dress's waist is taken in at y, 0 to 1 (all its ease and clearance): what it hangs from above let go of
   *  as much (a straight cut's held out from its bust, and a loose dress taken in all the way came in 2 % of its girth) */
  const cinch = (y: number) => (dWaist < 0 ? Math.min(1, -waistAt(y) / Math.max(1e-4, Eb + OUT - WAIST_HUG)) : 0);
  const torsoPts: V3[][] = [];
  let deepest = 0, widest = 0;
  const hang = p.cut === 'boxy' ? 1 : p.cut === 'straight' ? HANG : 0;
  const hangSide = p.cut === 'boxy' ? 1 : p.cut === 'straight' ? HANG_SIDE : 0;
  for (let k = nT; k >= 0; k--) {
    const y = hemY + ((yA - hemY) * k) / nT;
    // (a shaped cut's front holds half its depth's ease nearer the chest: eased fully, it stood 2–3 cm off a heavy or
    // older woman's bust on the unisex body, and her fit strained it past the gate)
    // (its ease in depth only, as cut; a dress's waist size over 0 round it, under 0 its depth's ease taken in first)
    const d = waistAt(y), w = waistFit(Eb, OUT, d);
    const spec = { clear: w.clear, ea: Math.max(0, d), eb: w.ease, centreA: 0, holdHiB: hang ? 0 : 0.5, ...quarters(M) };
    const sect = B.section([0, y, 0], UP, torso);
    let r = ring(horizontal(y), sect, spec);
    const own = r.half[1], ownX = r.half[0];
    const held = 1 - cinch(y);
    if (held > 0 && ((hang && deepest > own) || (hangSide && widest > ownX))) r = ring(horizontal(y), sect, { ...spec, atLeast: [ownX + held * hangSide * Math.max(0, widest - ownX), own + held * hang * Math.max(0, deepest - own)] });
    deepest = Math.max(deepest, own);
    widest = Math.max(widest, ownX);
    torsoPts[k] = r.pts;
  }
  // (the front and the back hung from what stands out above: each column's depth from its ring's middle falling no
  // faster than FALL going down, then closed over hollows tighter than BRIDGE's parabola, a dilation then an erosion.
  // It followed the rings in under the bust, and a shelf stood there on every woman, the oldest worst; the waist, a wide
  // hollow, is kept)
  const R = BRIDGE * s, ys = torsoPts.map((_, k) => hemY + ((yA - hemY) * k) / nT);
  const mids = torsoPts.map((pts) => (Math.min(...pts.map((q) => q[2])) + Math.max(...pts.map((q) => q[2]))) / 2);
  for (let j = 0; j < M; j++) {
    const sg = torsoPts.reduce((a, pts, k) => a + pts[j][2] - mids[k], 0) >= 0 ? 1 : -1;
    const d = torsoPts.map((pts, k) => sg * (pts[j][2] - mids[k]));
    for (let k = nT - 1; k >= 0; k--) d[k] = Math.max(d[k], d[k + 1] - FALL * (ys[k + 1] - ys[k]));
    const dil = ys.map((y) => Math.max(...d.map((x, i) => x - (y - ys[i]) ** 2 / (2 * R))));
    const clo = ys.map((y) => Math.min(...dil.map((x, i) => x + (y - ys[i]) ** 2 / (2 * R))));
    torsoPts.forEach((pts, k) => { const was = sg * (pts[j][2] - mids[k]), to = was + (clo[k] - was) * (1 - cinch(ys[k])); if (to > was + 1e-5) pts[j] = [pts[j][0], pts[j][1], pts[j][2] + sg * (to - was)]; });
  }
  // (its hem curved: a shirt's up at the side seams, its back longer; not a dress's, whose skirt is sewn to it)
  if (!joined && p.hemShape && p.hemShape !== 'straight') curveHem(torsoPts, String(p.hemShape), hemY, (yA - hemY) / nT, s);
  const torsoIds = torsoPts.map((pts) => S.row(pts, false, torsoZone));
  if (dWaist < 0) torsoIds.forEach((ids, k) => { const c = clearAt(hemY + ((yA - hemY) * k) / nT); if (c < OUT) for (const v of ids) S.close[v] = c; });
  const top = torsoIds[nT];
  const nb = neckBase(B);
  // the armholes: each the section through its foot and the shoulder's tip (a plane facing out to the side), its
  // hull grown, its foot a V on the torso's last ring, resampled foot → front → top → back
  const armhole = (sd: 'L' | 'R', K?: number) => {
    const A = S.P[top[sd === 'L' ? 0 : M / 2]];
    const tip0 = B.lm(`shoulderTip.${sd}`), neckSide = nb(sd === 'L' ? 0 : PI);
    // (a single strap set in from the shoulder's tip as a deep armhole's, its drop the asked one's: at the regular inset a
    // fitted strap's back corner sat by the deltoid, the push-out moved that point alone out along it, and the armhole
    // turned 47° there)
    const tip = !sleeveless ? tip0 : thin ? lerp3(tip0, neckSide, THIN_STRAP.at) : broad && !one ? lerp3(tip0, neckSide, BROAD_STRAP.at) : armholeTop(tip0, neckSide, one ? 'deep' : p.armhole as string);
    const rise = sub(tip, A);
    const up = unit([rise[0], rise[1], 0]);
    const f: Frame = { o: A, a: [0, 0, 1], b: up };
    // the region's border (where the rig's arm meets the torso: from the armpit round the shoulder joint), seen in the
    // plane through the armhole's foot and the shoulder's tip
    const border = B.border('torso', `upperArm.${sd}`).map((v) => B.at(v));
    // (a sleeve's armhole tops out at the shoulder's tip: the border climbs in over the trapezius, on the men's adult
    // 6 cm in from the tip and 2.5 cm above it, and the loop's top, at the tip but as high as that, stood 3.3 cm off the
    // skin with the shoulder seam beside it at 0.9: a notch on the shoulder's line at every sleeve)
    const tb = to2(f, tip)[1];
    let h2 = hull2([...border.map((q) => to2(f, q)).filter((q) => sleeveless || q[1] <= tb), [0, 0] as V2, to2(f, tip)]);
    h2 = offset2(h2, OUT + 0.4 * E + (sleeveless ? ARMHOLE_OPEN * s : 0));
    // the foot a V with its point on the torso's ring: no point of the loop below the foot (the offset hull dips under
    // it by its growth, and the corner folded there; cut flat, each half ran along the ring and folded)
    h2 = clip2(clip2(h2, [-FOOT, 1, 0]), [FOOT, 1, 0]);
    // (a sleeveless one's top no higher than the strap's set point: grown with the rest of the outline, it stood 3.4 cm
    // over it, and laid on the skin from there it came down 2 cm in from it and 2 cm higher, level with the neck's side:
    // the strap a square shoulder over the trapezius, its armhole a fin where it crossed (Kobina's tank, 26 Nov). Eased
    // down to it, not cut: cut level, the loop turned 47–52° where the cut met the hull, a woman's tank's and a thin
    // strap's)
    if (sleeveless) h2 = capTop(h2, tb + OUT, TOP_EASE * s, 0.004 * s);
    // (rounded over a sample and a half at least, so no turn falls on one sample: the child's armhole is as finely
    // sampled as the adult's; at most twice the body's radius, so a coarse level's outline is not shrunk)
    if (sleeveless) h2 = roundCorners(h2, Math.min(2 * CORNER_R * s, Math.max(CORNER_R * s, 1.5 * h)));
    const k = K ?? Math.max(2, Math.round(perimeter2(h2) / 2 / h));
    const box = extents(h2), c: V2 = [(box.lo[0] + box.hi[0]) / 2, (box.lo[1] + box.hi[1]) / 2];
    const loop = resample(h2, c, [Math.atan2(-c[1], -c[0]), PI / 2], [k, k], 1).map((q) => to3(f, sleeveless ? roundFoot(q, FOOT_R * s) : q));
    loop[0] = A;
    // (the opening's clearance: a sleeveless one's the underarm gusset's at its rim, which the sheet's push-out would
    // keep point by point. A sleeve's armhole moved out level where the skin faces down: under the arm, moved out along
    // the skin, its first points behind the foot fell to the torso's last ring, past the ring's next point, and the
    // child's yoke twisted at the foot)
    const c0 = OUT + (sleeveless ? ARMHOLE_LIFT * s : 0), zone = B.regionsOf(['torso', `upperArm.${sd}`]);
    placeArmhole(loop, A, up, sleeveless ? (q) => onSkin(B, q, OUT, torsoZone) : null, (q) => {
      const hh = B.nearest(q, 0.2, zone);
      if (!hh || hh.d >= c0) return [0, 0, 0];
      let nn = B.smoothNormalAt(hh.v);
      if (!sleeveless && dot(nn, up) < 0) nn = unit(sub(nn, mul(up, dot(nn, up))));
      return mul(nn, (c0 - hh.d) / Math.max(0.5, dot(nn, hh.n)));
    });
    return { K: k, loop };
  };
  const K = Math.max(...sides.map((sd) => armhole(sd).K));
  const holes: Partial<Record<'L' | 'R', { K: number; loop: V3[] }>> = {};
  for (const sd of sides) holes[sd] = armhole(sd, K);
  const armZone = (sd: string) => B.regionsOf(['torso', `upperArm.${sd}`, `forearm.${sd}`]);
  const holeIds: Partial<Record<'L' | 'R', number[]>> = {};
  for (const sd of sides) holeIds[sd] = holes[sd]!.loop.map((q, i) => (i === 0 ? top[sd === 'L' ? 0 : M / 2] : S.add(q, false, armZone(sd))));
  // a single strap's bare side: the front's and the back's side seam carried up BARE_RISE from the torso's last ring
  // (each point moved level onto the skin), the edge's end at its top, in `m` spans (its share of the bare side's rows)
  const bareSeam = (m: number) => {
    const foot = top[bare === 'L' ? 0 : M / 2], F = S.P[foot];
    const T = onSkin(B, [F[0], F[1] + BARE_RISE * s, F[2]], OUT, torso, UP);
    return polyline([F, T], m).map((q, i) => (i === 0 ? foot : S.add(i === m ? T : onSkin(B, q, OUT, torso, UP), false, torsoZone)));
  };
  // the neckline (crew: on the neck's base, a little lower in front; V: straight to a point down the chest)
  const neckOut = 0.004 * s;
  const neckZone = B.regionsOf(['neck']);
  const crewAt = (phi: number): V3 => {
    const q = nb(phi), c = nb(phi + PI);
    const mid: V3 = [(q[0] + c[0]) / 2, q[1], (q[2] + c[2]) / 2];
    const r = unit([q[0] - mid[0], 0, q[2] - mid[2]]);
    const front = Math.max(0, Math.sin(phi));
    if (p.collared) {
      // a collar's seam (Kobina's reference polo, 25 Nov): up the neck from its base at the back and the sides, round
      // the neck's column and off it by the clearance alone, not out on the trapezius as a tee's crew (there the
      // collar's stand leaned in from it to the neck and its leaf lay down the back); at the throat as the crew's
      const u = add(q, [0, COLLAR_RISE * s * (1 - front * front), 0]), hh = B.nearest(u, 0.06, neckZone);
      const on = hh ? sub(u, mul(hh.n, hh.d)) : u, n = hh ? unit([hh.n[0], 0.3 * hh.n[1], hh.n[2]]) : r;
      return add(on, add(mul(n, OUT + 0.002 * s), [0, -0.012 * s * front * front, 0]));
    }
    return add(q, add(mul(r, OUT + neckOut), [0, -0.012 * s * front * front, 0]));
  };
  // (the neckline lifted off the skin where the trapezius stands out of it, along the skin's normal by a lift smoothed
  // round the neck: the push-out moved those points alone, 9 mm at a point behind the shoulder seam, and the neckline
  // turned 46° there)
  const NLIFT = 96, liftAt: V3[] = Array.from({ length: NLIFT }, () => [0, 0, 0]);
  const phiOf = (i: number) => (2 * PI * i) / NLIFT;
  for (let pass = 0; pass < 6; pass++) {
    const need = liftAt.map((l, i) => {
      const q = add(crewAt(phiOf(i)), l), h = B.deepest(q, torsoZone);
      return h && h.d < OUT ? add(l, mul(h.n, OUT - h.d)) : l;
    });
    for (let i = 0; i < NLIFT; i++) liftAt[i] = mul([-2, -1, 0, 1, 2].reduce((a, d) => add(a, need[(i + d + NLIFT) % NLIFT]), [0, 0, 0] as V3), 1 / 5);
  }
  const crew = (phi: number): V3 => {
    const x = ((((phi / (2 * PI)) * NLIFT) % NLIFT) + NLIFT) % NLIFT, i = Math.floor(x), f = x - i;
    return add(crewAt(phi), add(mul(liftAt[i % NLIFT], 1 - f), mul(liftAt[(i + 1) % NLIFT], f)));
  };
  const NL0 = crew(0), NR0 = crew(PI);
  const SL = holes.L?.loop[K], SR = holes.R?.loop[K];
  // the neckline's ends: the neck's sides, moved out along the shoulder seam for a scoop (SCOOP.wide of it) or to a
  // thin strap's width from the armhole's top
  const neckEnd = (Np: V3, Sp: V3 | undefined): V3 => {
    if (!Sp || one) return Np;
    const d = len(sub(Sp, Np)), t = thin ? Math.max(0, 1 - (THIN_STRAP.width * s) / d) : p.neck === 'scoop' ? SCOOP.wide : 0;
    return t > 0 ? onSkin(B, lerp3(Np, Sp, t), OUT, torsoZone, sub(Sp, Np)) : Np;
  };
  const NL = neckEnd(NL0, SL), NR = neckEnd(NR0, SR), moved = NL !== NL0 || NR !== NR0;
  // a point of the torso's front (sg 1) or back (−1) at (x, y): where the hull of its section there meets the line at
  // x (the hull's: a neckline bridges a hollow), OUT off it; past the hull, its nearest corner
  const onFace = (x: number, y: number, sg: number): V3 => {
    const h2 = hull2(B.section([0, y, 0], UP, torso).map((q) => [q[0], q[2]] as V2));
    let z = -Infinity, near = Infinity, zNear = 0;
    for (let i = 0; i < h2.length; i++) {
      const a = h2[i], b = h2[(i + 1) % h2.length];
      if (Math.abs(a[0] - x) < near) { near = Math.abs(a[0] - x); zNear = a[1]; }
      if ((a[0] - x) * (b[0] - x) > 0 || a[0] === b[0]) continue;
      z = Math.max(z, sg * (a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0])));
    }
    return [x, y, Number.isFinite(z) ? sg * (z + OUT) : zNear];
  };
  // a line over the front or the back from a to b, given in the frontal plane (its x and y at t), laid on the skin at
  // the clearance, n spans even along it
  const face = (a: V3, b: V3, sg: number, xy: (t: number) => [number, number], n: number): V3[] => {
    const D = 48, dense = Array.from({ length: D + 1 }, (_, i) => (i === 0 ? a : i === D ? b : onFace(...xy(i / D), sg)));
    const pts = polyline(dense, n);
    return pts.map((q, i) => (i === 0 ? a : i === n ? b : onSkin(B, q, OUT, torsoZone, sub(pts[i + 1], pts[i - 1]))));
  };
  // a scoop from a to b: half an ellipse in the frontal plane, its middle at yLow
  const scoopXY = (a: V3, b: V3, yLow: number) => (t: number): [number, number] => {
    const c = (1 - Math.cos(PI * t)) / 2;
    return [a[0] + (b[0] - a[0]) * c, a[1] + (b[1] - a[1]) * c - ((a[1] + b[1]) / 2 - yLow) * Math.sin(PI * t)];
  };
  // the crew's line round the front or the back, its ends moved with the neckline's (the move faded out by the middle)
  // (brought to the clearance by a move smoothed along it, as the crew's lift is: each point laid on the skin by
  // itself, the back's line followed the trapezius's crest and turned 48° behind the shoulder seam)
  const shifted = (sg: number) => (n: number): V3[] => {
    const dL = sub(NL, NL0), dR = sub(NR, NR0);
    const pts = Array.from({ length: n + 1 }, (_, i) => { const t = i / n; return add(crew((sg * PI * i) / n), add(mul(dL, (1 - t) ** 2), mul(dR, t * t))); });
    // (laid on the skin first, the move smoothed; then lifted where the push-out would still find a point inside, by
    // its query, the move smoothed again, a few rounds: the back of the neck's own skin stood within the clearance of
    // two of its points, and the push-out moved them alone, 5 mm)
    const sm = (m: V3[]) => m.map((x, i) => (i === 0 || i === n ? x : mul(add(add(m[i - 1], mul(x, 2)), m[i + 1]), 1 / 4)));
    let mv = pts.map((q, i) => { if (i === 0 || i === n) return [0, 0, 0] as V3; const h = B.deepest(q, torsoZone); return h ? mul(h.n, OUT - h.d) : ([0, 0, 0] as V3); });
    for (let pass = 0; pass < 4; pass++) mv = sm(mv);
    for (let round = 0; round < 6; round++) {
      mv = sm(mv.map((m, i) => { if (i === 0 || i === n) return m; const h = B.deepest(add(pts[i], m), torsoZone); return h && h.d < OUT ? add(m, mul(h.n, OUT - h.d)) : m; }));
    }
    return pts.map((q, i) => (i === 0 ? NL : i === n ? NR : add(q, mv[i])));
  };
  const floor = yA + NECK_FLOOR * s;
  let frontLine: (n: number) => V3[];
  if (p.collared && p.openDepth !== undefined) {
    // an open collar's (parts.ts OPEN_NECK, openNeck): the collar's seam to the stand's ends, beside the middle, drawn
    // down to them; between them a V to the first button done up, on the line the over front's edge has closed
    const ends = [Number(p.openOver) * s, Number(p.openUnder) * s], drop = Number(p.openDrop) * s;
    const xUp = crew(PI)[0] > crew(0)[0];
    /** the angle on the crew's front where it is at x */
    const phiAt = (x: number) => { let lo = 0, hi = PI; for (let k = 0; k < 32; k++) { const m = (lo + hi) / 2; if ((crew(m)[0] < x) === xUp) lo = m; else hi = m; } return (lo + hi) / 2; };
    // (each end on the crew's side of it NL's or NR's: the one whose x has the sign NL's has)
    const [xA, xB] = Math.sign(ends[0]) === Math.sign(NL0[0]) ? ends : [ends[1], ends[0]];
    const phiA = phiAt(xA), phiB = phiAt(xB), zoneN = B.regionsOf(['neck', 'torso']);
    /** the crew at phi, lowered by `drop` × t² (t the way along its last 60 % to the end), held off the skin */
    const lowered = (phi: number, t: number): V3 => {
      const q = add(crew(phi), [0, -drop * t * t, 0]), hh = B.deepest(q, zoneN);
      return hh && hh.d < OUT ? add(q, mul(hh.n, OUT - hh.d)) : q;
    };
    const seamA = (n: number) => Array.from({ length: n + 1 }, (_, i) => lowered((phiA * i) / n, Math.max(0, (i / n - 0.4) / 0.6)));
    const seamB = (n: number) => Array.from({ length: n + 1 }, (_, i) => lowered(phiB + ((PI - phiB) * i) / n, Math.max(0, (1 - i / n - 0.4) / 0.6)));
    const EA = lowered(phiA, 1), EB = lowered(phiB, 1);
    const vy = Math.max(crew(PI / 2)[1] - Number(p.openDepth) * s, yA + 0.03 * s), vx = Number(p.openVX) * s;
    const fr = B.section([0, vy, 0], UP, torso).reduce((m, q) => (Math.abs(q[0] - vx) < 0.02 * s && q[2] > m ? q[2] : m), -Infinity);
    const V: V3 = [vx, vy, fr + OUT + 0.002];
    const side = (a: V3, b: V3, n: number) => polyline([a, b], n).map((q, i) => (i === 0 || i === n ? q : onSkin(B, q, OUT, torsoZone, sub(b, a))));
    const lens = [arcLength(seamA(16)), len(sub(V, EA)), len(sub(EB, V)), arcLength(seamB(16))];
    frontLine = (n: number) => {
      // (its spans shared by length, each at least two; a coarse level's, under 8, at least one, and under 4 the closed
      // crew's: the four pieces' least was more than a coarse level's spans, and its seam made with none)
      if (n < 4) return Array.from({ length: n + 1 }, (_, i) => crew((PI * i) / n));
      const least = n >= 8 ? 2 : 1, total = lens.reduce((a, b) => a + b, 0);
      const want = lens.map((l) => ((n - 4 * least) * l) / total), k = want.map((w) => least + Math.floor(w));
      const order = want.map((w, i) => [w - Math.floor(w), i]).sort((a, b) => b[0] - a[0]);
      for (let left = n - k.reduce((a, b) => a + b, 0), j = 0; left > 0; left--, j++) k[order[j % 4][1]]++;
      return [...seamA(k[0]), ...side(EA, V, k[1]).slice(1), ...side(V, EB, k[2]).slice(1), ...seamB(k[3]).slice(1)];
    };
  } else if (p.neck === 'v' || p.neck === 'camp') {
    // (a camp collar's neck is a V opened deeper, to its first button; the collar lies on it, parts.ts)
    const vy = B.lm('neckBase')[1] - (p.neck === 'camp' ? CAMP_DEPTH : 0.11) * s;
    const fr = B.section([0, vy, 0], UP, torso).reduce((m, q) => (Math.abs(q[0]) < 0.02 * s && q[2] > m ? q[2] : m), -Infinity);
    const V: V3 = [0, Math.max(vy, yA + 0.03 * s), fr + OUT + 0.002];
    // (each side laid on the chest at the clearance, its ends kept: straight between them it ran through the chest
    // below the collarbone, and the push-out bent it 49° where it came out)
    const side = (a: V3, b: V3, n: number) => polyline([a, b], n).map((q, i) => (i === 0 || i === n ? q : onSkin(B, q, OUT, torsoZone, sub(b, a))));
    frontLine = (n: number) => [...side(NL, V, n / 2), ...side(V, NR, n / 2).slice(1)];
  } else if (p.neck === 'scoop') {
    const xy = scoopXY(NL, NR, Math.max(B.lm('neckBase')[1] - SCOOP.depth * s, floor));
    frontLine = (n: number) => face(NL, NR, 1, xy, n);
  } else if (moved) frontLine = shifted(1);
  else frontLine = (n: number) => Array.from({ length: n + 1 }, (_, i) => crew((PI * i) / n));
  // (a bare back a scoop as low as the neckline goes)
  const backLine = p.back === 'bare' ? (n: number) => face(NL, NR, -1, scoopXY(NL, NR, floor), n)
    : moved ? shifted(-1) : (n: number) => Array.from({ length: n + 1 }, (_, i) => crew((-PI * i) / n));
  // the shoulder seams on the skin, over the shoulder's top from the armhole to the neckline (straight between them they
  // ran through the trapezius, and the yokes folded over them where the push-out and the smoothing met)
  const seam = (Sp: V3, Np: V3, sId: number, nId: number, cN: number) => polyline([Sp, Np], cN).map((q, i) => (i === 0 ? sId : i === cN ? nId : S.add(onSkin(B, q, OUT, torsoZone, sub(Np, Sp)), false, torsoZone)));
  // the yokes: a Coons patch each over its four curves, its inside laid on the skin at a clearance blended from the
  // torso's last ring to the neckline's. (A Coons patch carries its sides' bow into its middle: the armholes run back
  // of the line between their ends by some 9 cm, and the back's middle stood that far off the shoulder blades)
  const yoke = (bottom: number[], topRow: number[], left: number[], right: number[]) => {
    // (each row blended toward the top row smoothed the more the further it is below it: the top row turns a corner at
    // the neck's side, where the seam meets the neckline, and blended as it is that corner ran down the yoke as a crease)
    const Bp = bottom.map((v) => S.P[v]), Tp = topRow.map((v) => S.P[v]), Lp = left.map((v) => S.P[v]), Rp = right.map((v) => S.P[v]);
    const g = Array.from({ length: K + 1 }, (_, k) => coons(Bp, smoothLine(Tp, Math.round(12 * (1 - k / K) ** 2)), Lp, Rp, 2)[k]);
    const rows: number[][] = [bottom];
    const below = bottom.map((v) => Sheet.off(B, S.P[v], torsoZone));
    // (the moves onto the skin smoothed along the row before they are made, its ends held: the top row turns a right
    // angle at the neck's side, and where the row turns, its own way is askew of its neighbours'; the skin's normal less
    // that way slid the point there 10 mm out over the trapezius, past its neighbour, and the back yoke folded back on
    // itself beside the vest's strap)
    for (let k = 1; k < K; k++) {
      const line = g[k], last = line.length - 1, cs = line.map((_, j) => below[j] + (OUT - below[j]) * (k / K));
      let mv: V3[] = line.map((q, j) => (j === 0 || j === last ? [0, 0, 0] : sub(onSkin(B, q, cs[j], torsoZone, sub(line[j + 1], line[j - 1])), q)));
      for (let pass = 0; pass < YOKE_SMOOTH; pass++) mv = mv.map((d, j) => (j === 0 || j === last ? d : mul(add(add(mv[j - 1], mul(d, 2)), mv[j + 1]), 0.25)));
      rows.push(line.map((q, j) => (j === 0 ? left[k] : j === last ? right[k] : S.add(add(q, mv[j]), true, torsoZone, cs[j]))));
    }
    rows.push(topRow);
    return rows;
  };
  // the yoke in level rows (a single strap's): `left` the bare side's seam and edge up to the top row's first point,
  // `right` the strap's armhole; `up` the top row's own points (the strap's seam), the rest of it padded with its
  // first. Each row the patch's (its top the seam spread over the row's count) resampled to its length at a spacing
  // blended from `h0` (the ring's) to `h1` (the seam's), padded on the left with its first point
  const levelYoke = (bottom: number[], up: number[], left: number[], right: number[], h0: number, h1: number) => {
    const W = bottom.length - 1, pad = (row: number[]) => [...Array(W + 1 - row.length).fill(row[0]), ...row];
    const Bp = bottom.map((v) => S.P[v]), Lp = left.map((v) => S.P[v]), Rp = right.map((v) => S.P[v]);
    const Tp = polyline(up.map((v) => S.P[v]), W);
    const below = bottom.map((v) => Sheet.off(B, S.P[v], torsoZone));
    const rows: number[][] = [bottom];
    for (let k = 1; k < K; k++) {
      const g = coons(Bp, smoothLine(Tp, Math.round(12 * (1 - k / K) ** 2)), Lp, Rp, 2)[k];
      const n = Math.max(1, Math.min(W, Math.round(arcLength(g) / (h0 + (h1 - h0) * (k / K)))));
      const line = polyline(g, n), last = n;
      const cs = line.map((_, j) => { const b = below[Math.round((W * j) / n)]; return b + (OUT - b) * (k / K); });
      let mv: V3[] = line.map((q, j) => (j === 0 || j === last ? [0, 0, 0] : sub(onSkin(B, q, cs[j], torsoZone, sub(line[j + 1], line[j - 1])), q)));
      for (let pass = 0; pass < YOKE_SMOOTH; pass++) mv = mv.map((d, j) => (j === 0 || j === last ? d : mul(add(add(mv[j - 1], mul(d, 2)), mv[j + 1]), 0.25)));
      rows.push(pad(line.map((q, j) => (j === 0 ? left[k] : j === last ? right[k] : S.add(add(q, mv[j]), true, torsoZone, cs[j])))));
    }
    rows.push(pad(up));
    return rows;
  };
  const frontBottom = top.slice(0, M / 2 + 1);
  const backBottom = [top[0], ...top.slice(M / 2).reverse()];
  const half = (ids: number[], back: boolean) => Array.from({ length: K + 1 }, (_, k) => ids[back ? (2 * K - k) % (2 * K) : k]);
  const sideOf = (sd: 'L' | 'R', back: boolean) => half(holeIds[sd]!, back);
  let yF: number[][], yB: number[][], neck: number[];
  if (one) {
    // a single strap: the edge straight across the front and the back in the frontal plane, from the bare side's top to
    // the strap's neck side; the strap's seam the top row. The yokes are laid in rows from the torso's last ring up, each
    // from the bare side's seam and edge to the strap's armhole, its points as many as its length takes at a spacing
    // blended from the ring's to the seam's, padded on the bare side with its first (its cells there fold to triangles).
    // (A Coons patch from the bare side's seam, 2.5 cm, to the strap's armhole, some 20 cm, packed its rows the armhole's
    // count into the seam's height: a fifth of the cloth's points within 3 cm of the bare armpit, and the arm's root
    // brought forward or raised went through 4.1 % of a thin woman's blouse there)
    const ST = holes[one]!.loop[K], NT = one === 'L' ? NL : NR;
    const F = S.P[top[bare === 'L' ? 0 : M / 2]], SB = onSkin(B, [F[0], F[1] + BARE_RISE * s, F[2]], OUT, torso, UP);
    const xy = (t: number): [number, number] => [SB[0] + (NT[0] - SB[0]) * t, SB[1] + (NT[1] - SB[1]) * t];
    const W = M / 2, edgeLen = arcLength(face(SB, NT, 1, xy, 32)), seamLen = len(sub(ST, NT));
    const hB = arcLength(frontBottom.map((v) => S.P[v])) / W;
    const m = Math.max(1, Math.min(K - 2, Math.round((K * BARE_RISE * s) / (BARE_RISE * s + edgeLen))));
    const side = bareSeam(m), sb = side[m];
    const cN = Math.max(1, Math.min(W - 1, Math.round(seamLen / hB)));
    const nt = S.add(NT, false, torsoZone), st = seam(ST, NT, holeIds[one]![K], nt, cN);
    const edge = (sg: number) => face(S.P[sb], NT, sg, xy, K - m).map((q, i) => (i === 0 ? sb : i === K - m ? nt : S.add(q, false, torsoZone)));
    const eF = edge(1), eBk = edge(-1);
    const up = [...st].reverse();
    const rowsOf = (bottom: number[], e: number[], strap: number[]) => {
      const rows = levelYoke(one === 'R' ? bottom : [...bottom].reverse(), up, [...side, ...e.slice(1)], strap, hB, seamLen / cN);
      return one === 'R' ? rows : rows.map((r) => [...r].reverse());
    };
    yF = rowsOf(frontBottom, eF, half(holeIds[one]!, false));
    yB = rowsOf(backBottom, eBk, half(holeIds[one]!, true));
    neck = [...eF, ...[...eBk].reverse().slice(1, -1)];
    S.merged.push(`armhole.${bare}`);
  } else {
    const seamLen = (len(sub(SL!, NL)) + len(sub(SR!, NR))) / 2;
    const frontLen = arcLength(frontLine(32));
    const cN = Math.max(1, Math.min(M / 4 - 1, Math.round(((M / 2) * seamLen) / (2 * seamLen + frontLen))));
    const nF = M / 2 - 2 * cN;
    const nl = S.add(NL, false, torsoZone), nr = S.add(NR, false, torsoZone);
    const seamL = seam(SL!, NL, holeIds.L![K], nl, cN), seamR = seam(SR!, NR, holeIds.R![K], nr, cN);
    const fl = frontLine(nF), bl = backLine(nF);
    const frontIds = fl.map((q, i) => (i === 0 ? nl : i === nF ? nr : S.add(q, false, torsoZone)));
    const backIds = bl.map((q, i) => (i === 0 ? nl : i === nF ? nr : S.add(q, false, torsoZone)));
    const row = (neck: number[]) => [...seamL, ...neck.slice(1, -1), ...[...seamR].reverse()];
    yF = yoke(frontBottom, row(frontIds), sideOf('L', false), sideOf('R', false));
    yB = yoke(backBottom, row(backIds), sideOf('L', true), sideOf('R', true));
    neck = [...frontIds, ...backIds.slice(1, -1).reverse()];
  }
  const gF = [...torsoIds.map((r) => r.slice(0, M / 2 + 1)), ...yF.slice(1)], gB = [...torsoIds.map((r) => [r[0], ...r.slice(M / 2).reverse()]), ...yB.slice(1)];
  S.panel('front', gF, M / 4, 0);
  S.panel('back', gB, M / 4, 1);
  if (!joined) S.opening('hem', torsoIds[0]);
  S.opening('neck', neck);
  if (!joined) carried(S, B, [gF.slice(nT), gB.slice(nT)], OUT);
  // the sleeves: the armhole, the cap blended from it into the arm's rings, the arm's rings to the hem
  for (const sd of sides) {
    const hole = holeIds[sd]!;
    if (p.sleeve === 'none') {
      S.opening(`armhole.${sd}`, hole);
      underarmGusset(S, hole, OUT, s);
      continue;
    }
    const tip = B.lm(`shoulderTip.${sd}`), el = B.lm(`elbow.${sd}`);
    // (its kind's end moved along the arm by sleeveLength, ADR-0037: a cap at the shortest, the wrist at the longest)
    const reach = alongArm(tip, el, B.lm(`wrist.${sd}`), p.sleeve === 'short' ? 0.5 : SLEEVE_LONG, Number(p.sleeveLength ?? 0) * s);
    const d = unit(sub(el, tip));
    const fwd = unit(sub([0, 0, 1], mul(d, d[2])));
    const tp = unit(sub(sub(UP, mul(d, d[1])), mul(fwd, dot(UP, fwd))));
    const arm = B.regionsOf([`upperArm.${sd}`, `forearm.${sd}`]);
    const Es = E * 0.8;
    // (a long sleeve's ring of four, the coarse levels', round the arm: inside it, past the cap the sleeve was hidden in
    // the arm and the cap stood off it as a wing)
    const around = p.sleeve === 'long' && K <= 2 ? 2 * K : undefined;
    const spec = { clear: OUT, ea: Es, eb: Es, easeFrom: 'lo' as const, meridians: [PI, 0], counts: [K, K], dir: -1 as const, around };
    // the arm's line by t (0 the shoulder's tip, 1 the elbow, 2 the wrist): straight to the elbow; past it (a long
    // sleeve) the elbow rounded over ELBOW_ROUND each way and the forearm's line, each ring square to the line there,
    // its frame the upper arm's turned with it (so its points keep their meridians round the bend)
    const curve = elbowCurve(tip, el, B.lm(`wrist.${sd}`), ELBOW_ROUND * s);
    const at = (t: number) => (t <= curve.t0 ? add(tip, mul(sub(el, tip), t)) : curve.at(t));
    // (its width (Kobina, 25 Nov: "sleeve length & diameter look like shit"): `sleeveWidth` more ease all down it,
    // `sleeveEnd` more again toward its end, from the elbow on a long sleeve (the reference jacket's sleeve, full at
    // the wrist and gathered into its cuff), from the cap on a short one)
    const tFrom = p.sleeve === 'long' ? 1 : 0.2, wide = Number(p.sleeveWidth ?? 0) * s, end = Number(p.sleeveEnd ?? 0) * s;
    const specAt = (t: number) => {
      const f = Math.min(1, Math.max(0, (t - tFrom) / Math.max(1e-3, reach - tFrom))), e = Math.max(0, Es + wide + end * f * f * (3 - 2 * f));
      return e === Es ? spec : { ...spec, ea: e, eb: e };
    };
    const perp = (t: number) => {
      const q = at(t);
      if (t <= curve.t0) return ring({ o: q, a: tp, b: fwd }, B.section(q, d, arm, (x) => len(sub(x, q)) < 0.15 * s), specAt(t)).pts;
      const T = curve.tangent(t), turn = (v: V3) => rotateTo(v, d, T);
      return ring({ o: q, a: turn(tp), b: turn(fwd) }, B.section(q, T, arm, (x) => len(sub(x, q)) < 0.1 * s), specAt(t)).pts;
    };
    // the first of the arm's rings far enough down that its underarm is a row below the armhole's foot (nearer the
    // shoulder the arm's inside is up in the armpit, and the cap's underarm would climb into it and fold; half a row
    // below, a raised arm pulled the side under it through the cloth)
    const foot = S.P[hole[0]];
    let t1 = Math.min(0.3, reach - 0.12), first = perp(t1);
    const tMax = Math.min(reach, Math.max(t1, SLEEVE_FIRST_MAX));
    while (t1 < tMax && first[0][1] > foot[1] - h) { t1 = Math.min(tMax, t1 + 0.04); first = perp(t1); }
    const loopC = mean(...holes[sd]!.loop);
    const nC = Math.max(1, Math.round(len(sub(mean(...first), loopC)) / h));
    const rows: number[][] = [hole];
    const offA = holes[sd]!.loop.map((q) => Sheet.off(B, q, armZone(sd))), offB = first.map((q) => Sheet.off(B, q, armZone(sd)));
    // the cap's rows from the armhole to the arm's first ring, each laid on the skin at its blended clearance (straight
    // between them they ran through the armpit, and the push-out crumpled them there)
    // (the moves smoothed round the row before they are made, as the yokes' are: the row turns at the armhole's V
    // foot, where a point laid on the skin less its row's way can slide past its neighbour. What folded the cap's
    // underside back over the back panel was the armhole itself starting inside the body: placeArmhole)
    for (let i = 1; i < nC; i++) {
      const line = holes[sd]!.loop.map((q, j) => lerp3(q, first[j], i / nC)), nl = line.length;
      const cs = line.map((_, j) => Math.max(OUT, offA[j] + (offB[j] - offA[j]) * (i / nC)));
      let mv: V3[] = line.map((q, j) => sub(onSkin(B, q, cs[j], armZone(sd), sub(line[(j + 1) % nl], line[(j - 1 + nl) % nl])), q));
      for (let pass = 0; pass < YOKE_SMOOTH; pass++) mv = mv.map((d, j) => mul(add(add(mv[(j - 1 + nl) % nl], mul(d, 2)), mv[(j + 1) % nl]), 0.25));
      rows.push(line.map((q, j) => S.add(add(q, mv[j]), true, armZone(sd), cs[j])));
    }
    // (the rows evenly by the line's length: on the forearm, by its own)
    const ts = curve.evenly(t1, reach, h), tube = ts.map((t, i) => (i === 0 ? first : perp(t)));
    // (the hollows bridged, as cloth hangs over them (SLEEVE_BRIDGE; the torso's, BRIDGE): laid round the arm ring by ring, the sleeve followed its
    // muscles, in at the elbow and out over the forearm's, and a loose sleeve read as two bulbs (the zip jackets, 26
    // Nov); not a skin-tight one's)
    if (E > 0) bridge(tube, ts.map(at), SLEEVE_BRIDGE * s);
    for (let i = 0; i < ts.length; i++) rows.push(S.row(tube[i], false, armZone(sd)));
    for (let j = 0; j < 2 * K; j++) S.run(rows.slice(0, nC + 1).map((r) => r[j]));
    S.panel(`sleeve.${sd}`, rows.map((r) => [...r, r[0]]), 0, sd === 'L' ? 2 : 3);
    S.opening(`${p.sleeve === 'long' ? 'cuff' : 'sleeve'}.${sd}`, rows[rows.length - 1]);
  }
  return { hem: torsoIds[0], M };
}

/** a tube's rings (each the same count of points, round the line's points `axis`) let out where they dip: each
 *  meridian's distance from the line raised to the straight line between the highest of it within `w` before and the
 *  highest within `w` after, in place. (Its whole upper hull bridged the armpit's cap to the wrist and made a bishop's
 *  sleeve of every sleeve; within a window a dip between two rises is filled, a slope is not) */
function bridge(rings: V3[][], axis: V3[], w: number): void {
  const at = [0];
  for (let i = 1; i < axis.length; i++) at.push(at[i - 1] + len(sub(axis[i], axis[i - 1])));
  for (let j = 0; j < rings[0].length; j++) {
    const r = rings.map((g, i) => len(sub(g[j], axis[i])));
    r.forEach((ri, i) => {
      let a = i, b = i;
      for (let k = i - 1; k >= 0 && at[i] - at[k] <= w; k--) if (r[k] > r[a]) a = k;
      for (let k = i + 1; k < r.length && at[k] - at[i] <= w; k++) if (r[k] > r[b]) b = k;
      if (a === i || b === i || ri < 1e-6) return;
      const want = r[a] + ((r[b] - r[a]) * (at[i] - at[a])) / (at[b] - at[a]);
      if (want > ri + 1e-6) rings[i][j] = add(axis[i], mul(sub(rings[i][j], axis[i]), want / ri));
    });
  }
}

/** how far either side a sleeve's hollow is bridged (m, an adult's): the elbow's, between the biceps and the
 *  forearm's muscle */
export const SLEEVE_BRIDGE = 0.12;

/** the waist's ease taken out over this far under it (m, an adult's): the waistband snug */
export const WAIST_SNUG = 0.045;
/** the waist lower in front than behind by this (m, an adult's), by the rise: a low pair the most */
export const WAIST_TILT: Record<string, number> = { low: 0.03, mid: 0.02, high: 0.008 };
/** a skin-tight pair's patch under the bridge is laid on the skin from this far in front of the crotch, fully from the
 *  second (m, an adult's) */
export const CLING = [0.02, 0.05];
/** … and faded out over this far above the bridge's top (m, an adult's) */
export const CLING_UP = 0.06;
/** a dropped crotch's drop (m, an adult's): baggy's */
export const CROTCH_DROP = 0.035;
/** a side vent: its height up the leg's outer side from the hem, and its half-width at the hem (m, an adult's) */
export const VENT = { height: 0.045, half: 0.018 };
/** a top's hem curved (Kobina, 26 Nov: "shirts don't all have a straight hem bottom edge, most are curved actually"): up
 *  at each side seam by `rise`, the curve reaching `reach` round the hem from it (cos², level at the seam), and the back's
 *  tail `back` longer than the front's. A shirttail a dress shirt's (7 cm up, its back 3 cm longer), a curved hem a
 *  casual shirt's or a long tee's (3.5 cm, 1.5) */
export const HEM_CURVE: Record<string, { rise: number; reach: number; back: number }> = {
  curved: { rise: 0.035, reach: 0.11, back: 0.015 }, shirttail: { rise: 0.07, reach: 0.13, back: 0.03 },
};

/** a top's hem curved (HEM_CURVE): the hem ring's points raised toward the side seams (its points 0 and M/2) and the
 *  back's lowered, the rings above squeezed or stretched into what is left up to the first ring clear of the rise, as
 *  vent's, so the rows stay in order */
function curveHem(rings: V3[][], shape: string, hemY: number, dy: number, s: number): void {
  const c = HEM_CURVE[shape];
  if (!c) return;
  const H = c.rise * s, n = rings[0].length, top = Math.min(rings.length - 1, Math.ceil(H / dy) + 1), yTop = hemY + top * dy;
  // (round the hem from each side seam, along it)
  const arc = [0];
  for (let j = 1; j <= n; j++) arc.push(arc[j - 1] + len(sub(rings[0][j % n], rings[0][j - 1])));
  const at = (j: number) => Math.min(...[0, n / 2, n].map((sj) => Math.abs(arc[j] - arc[sj])));
  const mid = (Math.min(...rings[0].map((q) => q[2])) + Math.max(...rings[0].map((q) => q[2]))) / 2;
  for (let j = 0; j < n; j++) {
    const f = Math.cos((Math.PI / 2) * Math.min(1, at(j) / (c.reach * s))) ** 2;
    const ny = hemY + H * f - (rings[0][j][2] < mid ? c.back * s * (1 - f) : 0);
    for (let k = 0; k < top; k++) {
      const y = rings[k][j][1];
      rings[k][j] = [rings[k][j][0], ny + ((y - hemY) * (yTop - ny)) / (yTop - hemY), rings[k][j][2]];
    }
  }
}

/** a side vent cut up a leg's outer side (its point `jo` of each ring): the hem's points there raised in an arch,
 *  cos² across its width, and the rings above it squeezed into what is left up to the first ring clear of it, so
 *  the rows stay in order (rings `dy` apart from the hem at `hemY`, each ring's points' heights alone moved) */
function vent(rings: V3[][], jo: number, hemY: number, dy: number, s: number): void {
  const H = VENT.height * s, n = rings[0].length;
  const top = Math.min(rings.length - 1, Math.ceil(H / dy) + 1), yTop = hemY + top * dy;
  // its half-width in points: the hem's spacing there
  const step = len(sub(rings[0][(jo + 1) % n], rings[0][jo]));
  const w = Math.max(1.5, (VENT.half * s) / Math.max(1e-4, step));
  for (let j = 0; j < n; j++) {
    const d = Math.min(Math.abs(j - jo), n - Math.abs(j - jo));
    if (d >= w) continue;
    const ny = hemY + H * Math.cos((Math.PI / 2) * (d / w)) ** 2;
    for (let k = 0; k < top; k++) {
      const y = rings[k][j][1];
      rings[k][j] = [rings[k][j][0], ny + ((y - hemY) * (yTop - ny)) / (yTop - hemY), rings[k][j][2]];
    }
  }
}

/** the trouser's outer surface on the sheet (P1.3) */
/** a trouser joined under a bodice (the onesie, P6.1): the bodice's hem ring its waist's last, its M and height; its
 *  panels' first island; its leg openings' name (`leg`, `ankle`) */
interface Join { ids: number[]; M: number; y: number; island: number; legs: string }

function trouser(S: Sheet, B: Body, p: Params, h: number, category: Category, join?: Join) {
  const s = B.scale, E = EASE[p.ease as string] * s;
  const H = heights(B), C = H.crotch;
  // (worn low, sagged (Kobina, 26 Nov: "I can't set the position they sit on the lower body … I can't also make the
  // subject sag their pants"): `waistHeight` down past the hips, and once the waist would come within SAG.rise of the
  // crotch seam's waist rings the crotch drops with it, hanging between the thighs: sagOf)
  const sag = join ? { waistY: join.y, drop: 0 } : sagOf(B, p);
  const yW = sag.waistY;
  const yC = C[1] + 0.06 * s - sag.drop;
  // (the crotch seam just under the crotch whatever the ease: dropped by it, a loose pair's sat between a heavy body's
  // thighs where they touch, and its vertices by the midline were bound to the other thigh)
  // (a dropped crotch, baggy's, CROTCH_DROP lower)
  const yBot = C[1] - (OUT + 0.004 * s) - (p.crotch === 'dropped' ? CROTCH_DROP * s : 0) - sag.drop;
  const lengths = REGISTRY.adultOnly.lengths, drops = REGISTRY.adultOnly.drop;
  // (lengthened by legLength, ADR-0037, no lower than a full leg's)
  const fullY = H.ankleY + (join ? ONESIE_ANKLE : 0.03) * s;
  // (sagged, a short pair's hem hangs as much lower; a full pair's stays at the ankle)
  const hemY = p.length === 'full' ? fullY : Math.max(fullY, H.atDrop(drops[lengths[p.length as string]]) - (join ? ONESIE_LEG : 0) * s - lengthOf(p.legLength) * s - sag.drop);
  // where the leg's rings stop and the patch up to the bridge starts: 6 cm under it, or a booty hem (at the buttocks'
  // fold, over that) the leg's one ring, the patch from it
  const yT = Math.max(yBot - 0.06 * s, hemY);
  const pelvis = B.regionsOf(['torso', 'thigh.L', 'thigh.R']);
  const hip = hull2(B.section([0, yC, 0], UP, pelvis).map((q) => [q[0], q[2]] as V2));
  // the waist and the seat fitted whatever the ease (a loose pair is cut wide in the leg, not at the hips: eased there,
  // its crotch seam stood 4 cm off the body front and back and the cloth between the thighs was strained past the gate);
  // the legs' ease grows from it to the whole by the knee
  const Ew = Math.min(E, EASE.fitted * s);
  const M = join ? join.M : count4(perimeter2(hip) + 2 * PI * (OUT + Ew), h);
  // (the seat's back laid into the skin's hollows at its own x, the cleft above all: the hull's back bridged it 2–3 cm
  // off, and a heavy body's seat strained that cloth past the gate)
  const cB = OUT + Ew;
  // (each point's way in smoothed round the ring, and its neighbours taken in with it: point by point, the dip started
  // and stopped where the seat turns to the hip, and a column of facets stood there on every body; smoothed down to no
  // more than each point's own, the cloth stood off a heavy woman's hollows and strained past the gate)
  const seat = (pts: V3[], y: number, more = 0) => {
    const sec = B.section([0, y, 0], UP, pelvis);
    const dz = pts.map((q) => {
      if (q[2] >= C[2]) return 0;
      let zl = Infinity;
      for (const t of sec) if (Math.abs(t[0] - q[0]) < 0.015 && t[2] < zl) zl = t[2];
      return Number.isFinite(zl) ? Math.max(0, zl - cB - more - q[2]) : 0;
    });
    let sm = dz, n = pts.length;
    for (let pass = 0; pass < 3; pass++) sm = sm.map((x, i) => (sm[(i - 1 + n) % n] + 2 * x + sm[(i + 1) % n]) / 4);
    return pts.map((q, i) => (q[2] < C[2] && Math.max(dz[i], sm[i]) > 0 ? ([q[0], q[1], q[2] + Math.max(dz[i], sm[i])] as V3) : q));
  };
  // a skin-tight pair laid on the skin in front of the crotch (its weight by how far in front, CLING, and faded out over
  // CLING_UP above the bridge's top): the waist's rings there, each move smoothed round the ring as the seat's are, and
  // the patch under the bridge. (Lerped straight from a booty's one ring at the buttocks' fold up to the bridge, the
  // patch spanned the groin's hollow 1–2 cm off a muscular woman's skin, and sitting, her thighs came up through it,
  // 2.4 % of the shorts; the patch alone laid on, the waist's first ring still spanned it, a shelf across the front)
  const cling = p.ease === 'skinTight';
  const clingAt = (q: V3, y: number) => {
    const u = Math.min(1, Math.max(0, ((q[2] - C[2]) / s - CLING[0]) / (CLING[1] - CLING[0])));
    const v = Math.min(1, Math.max(0, (y - yC) / (CLING_UP * s)));
    return u * u * (3 - 2 * u) * (1 - v * v * (3 - 2 * v));
  };
  const clingRing = (pts: V3[], y: number) => {
    let mv = pts.map((q): V3 => {
      const w = clingAt(q, y), h = w > 0 ? B.nearest(q, 0.2, pelvis) : null;
      return h && h.d > cB ? mul(sub(onSkin(B, q, cB, pelvis), q), w) : [0, 0, 0];
    });
    const n = pts.length;
    for (let pass = 0; pass < 3; pass++) mv = mv.map((d, i) => mul(add(add(mv[(i - 1 + n) % n], mul(d, 2)), mv[(i + 1) % n]), 0.25));
    return pts.map((q, i) => add(q, mv[i]));
  };
  // (the waistband snug: the ease taken out over WAIST_SNUG under the waist, so the band sits on the body. Eased as the
  // seat, it stood 1.4 cm off the waist all round, a hoop round it: Kobina, "they go around it")
  const snug = (y: number) => (join ? 1 : Math.min(1, Math.max(0, (yW - y) / (WAIST_SNUG * s))));
  // (its waist's size, `waistSize` (Kobina, 27 Nov: "why don't we have short/trousers waist size settings? let's add
  // it"): that girth over the body's at the waist, as ease all round it (a girth's 2π of its radius), faded out down to
  // the seat's line, where the hips take it; the seat's back held off its hollows as much more, so it is all round)
  // (Under 0 the waist taken in, Kobina's 27 Nov "the waist width min value is too high": at 0 it stood 7–9 % over the
  // skin's girth, its clearance and its thickness, so in by its clearance, down to WAIST_HUG off the skin, its inside
  // on it; held there by the push-out (mesh.ts Sheet.close))
  const dW = join ? 0 : (lengthOf(p.waistSize) * s) / (2 * PI);
  const loose = (y: number) => { const t = Math.min(1, Math.max(0, (y - yC) / Math.max(1e-3, yW - yC))); return dW * t * t * (3 - 2 * t); };
  /** the waist's clearance at y: OUT, or less where it is taken in */
  const clearAt = (y: number) => waistFit(Ew * snug(y), OUT, loose(y)).clear;
  const waistRing = (y: number, m: number) => {
    const w = waistFit(Ew * snug(y), OUT, loose(y));
    const pts = seat(ring(horizontal(y), B.section([0, y, 0], UP, pelvis), { clear: w.clear, ea: w.ease, eb: w.ease, centreA: 0, ...quarters(m) }).pts, y, w.ease - Ew * snug(y) + w.clear - OUT);
    return cling ? clingRing(pts, y) : pts;
  };
  const nW = Math.max(1, Math.ceil((yW - yC) / h));
  // (the waist lower in front than behind by its rise's tilt, as a pair sits on the hips: each waist ring's points moved
  // down in front and up behind by their depth, the more the nearer the waist)
  const tilt = join ? 0 : (WAIST_TILT[p.rise as string] ?? 0) * s;
  const tilted = (pts: V3[], k: number) => {
    if (!tilt || !k) return pts;
    const z0 = Math.min(...pts.map((q) => q[2])), z1 = Math.max(...pts.map((q) => q[2])), zc = (z0 + z1) / 2, hz = Math.max(1e-3, (z1 - z0) / 2);
    return pts.map((q): V3 => [q[0], q[1] - (tilt / 2) * ((q[2] - zc) / hz) * (k / nW), q[2]]);
  };
  const waistIds = Array.from({ length: nW + 1 }, (_, k) => {
    if (join && k === nW) return join.ids;
    const y = yC + ((yW - yC) * k) / nW, ids = S.row(tilted(waistRing(y, M), k), false, pelvis);
    if (clearAt(y) < OUT) for (const v of ids) S.close[v] = clearAt(y);
    return ids;
  });
  // the bridge: the crotch seam on the midline, the hull of the rings' front and back middles below yC and a point
  // under the crotch, from the front middle down round to the back middle
  const mid: Frame = { o: [0, 0, 0], a: [0, 0, 1], b: [0, 1, 0] };
  const F0 = S.P[waistIds[0][M / 4]], B0 = S.P[waistIds[0][(3 * M) / 4]];
  const marks: V2[] = [to2(mid, F0), to2(mid, B0), [C[2], yBot]];
  // (the front from the torso's own middle under yC, not the hull's: between the crotch and the hips the hull's front
  // is the thighs', and a seam hung straight down from it stood 2–5 cm before the pubis, where a squat folds the
  // thighs up into it)
  const torso = B.regionsOf(['torso']);
  for (let i = 0; i < 4; i++) {
    const y = C[1] + ((yC - C[1]) * i) / 4, r = waistRing(y, 4);
    const m = B.section([0, y, 0], UP, torso).filter((q) => Math.abs(q[0]) < 0.01);
    marks.push(m.length ? [Math.max(...m.map((q) => q[2])) + cB, y] : to2(mid, r[1]), to2(mid, r[3]));
  }
  const bh = hull2(marks);
  const bc: V2 = [(to2(mid, F0)[0] + to2(mid, B0)[0]) / 2, (yC + yBot) / 2];
  const chainLen = perimeter2(bh) - Math.abs(to2(mid, F0)[0] - to2(mid, B0)[0]);
  const nBr = Math.max(4, 2 * Math.round(chainLen / (2 * h)));
  const f2 = to2(mid, F0), b2 = to2(mid, B0);
  const chain = resample(bh, bc, [Math.atan2(f2[1] - bc[1], f2[0] - bc[0]), Math.atan2(b2[1] - bc[1], b2[0] - bc[0])], [nBr, 1], -1).slice(0, nBr + 1).map((q) => to3(mid, q));
  const bridge = chain.map((q, i) => (i === 0 ? waistIds[0][M / 4] : i === nBr ? waistIds[0][(3 * M) / 4] : S.add(q, true, pelvis)));
  let iMin = 1;
  for (let i = 1; i < nBr; i++) if (S.P[bridge[i]][1] < S.P[bridge[iMin]][1]) iMin = i;
  const N = M / 2 + nBr;
  const g = 0.002;
  for (const sd of ['L', 'R'] as const) {
    const sg = sd === 'L' ? 1 : -1;
    const leg = B.regionsOf(['torso', `thigh.${sd}`, `shin.${sd}`]);
    const frame = (y: number): Frame => ({ o: [0, y, 0], a: [sg, 0, 0], b: [0, 0, 1] });
    // (the width's ease on the leg's outer side under the crotch, centred by the knee: between the thighs it stays by
    // the inner thigh, where a heavy body's touch and its crotch, eased there too, was strained past the gate; all of it
    // outside down to the knee stood a loose pair 6 cm off the knee's outer side)
    const spec = { clear: OUT, ea: E, eb: E, easeFrom: 'lo' as const, clip: [1, 0, -g] as [number, number, number], meridians: [PI, 0], counts: [iMin + M / 4, M / 4 + nBr - iMin], dir: -1 as const };
    const easeAt = (y: number) => {
      const t = Math.min(1, Math.max(0, (yT - y) / Math.max(1e-3, yT - H.kneeY))), sm = t * t * (3 - 2 * t), e = Ew + (E - Ew) * sm;
      return { ea: e, eb: e, easeFrom: 1 - sm };
    };
    const sect = (y: number) => B.section([0, y, 0], UP, leg, (q) => sg * q[0] > 0);
    const kneeHalf = ring(frame(H.kneeY), sect(H.kneeY), spec).half;
    const flare = p.leg === 'wide' ? 0.3 : p.leg === 'straight' ? 0 : -1;
    const legRing = (y: number) => {
      const below = y < H.kneeY && flare >= 0;
      const f = flare * Math.min(1, (H.kneeY - y) / Math.max(1e-3, H.kneeY - hemY));
      // (the back held by the calf from the knee down, blended in smoothly from 12 cm above the knee to 5 cm under it:
      // over the knee's last 6 cm, a loose leg's back stepped in 3 cm behind the knee and a shelf stood there)
      const ht = Math.min(1, Math.max(0, (H.kneeY + 0.12 * s - y) / (0.17 * s))), hold = ht * ht * (3 - 2 * ht);
      // (a full leg's last rows stood further off, HEM_CLEAR at the hem and half of it a row up: where the leg broadens
      // under the hem to the heel, the tendon was nearer than the clearance, and the push-out stood two of the hem's
      // points out on it, a 62° corner on the men's reference)
      const up = p.length === 'full' ? Math.max(0, 1 - (y - hemY) / Math.max(1e-6, 2 * (yT - hemY) / nL)) : 0;
      const at = { ...spec, clear: OUT + up * HEM_CLEAR * s, ...easeAt(y), holdB: hold, ...(below ? { atLeast: [kneeHalf[0] * (1 + f), kneeHalf[1] * (1 + f)] as [number, number] } : {}) };
      const pts = ring(frame(y), sect(y), at).pts;
      // (the hem's ring rounded where it turns too sharply for its rim: a slim leg on the men's reference turned 50–58°
      // at the ankle's tendon)
      return y === hemY && sharpest(pts) > HEM_TURN ? ring(frame(y), sect(y), { ...at, round: HEM_ROUND * s }).pts : pts;
    };
    const nL = yT > hemY ? Math.max(1, Math.ceil((yT - hemY) / h)) : 0;
    const legPts = Array.from({ length: nL + 1 }, (_, k) => legRing(nL ? hemY + ((yT - hemY) * k) / nL : hemY));
    if (p.vents === 'side') vent(legPts, iMin + M / 4, hemY, (yT - hemY) / nL, s);
    const legIds = legPts.map((pts) => S.row(pts, false, leg));
    const w0 = waistIds[0];
    const outerArc = sd === 'L'
      ? [...Array.from({ length: M / 4 }, (_, i) => w0[M / 4 - 1 - i]), ...Array.from({ length: M / 4 }, (_, i) => w0[(M - 1 - i) % M])]
      : Array.from({ length: M / 2 }, (_, i) => w0[M / 4 + 1 + i]);
    const topLoop = [...bridge.slice(0, iMin + 1).reverse(), ...outerArc, ...bridge.slice(iMin + 1, nBr).reverse()];
    if (topLoop.length !== N) throw new Error(`the leg's top loop has ${topLoop.length} points, not ${N}`);
    const nP = Math.max(1, Math.round((yC - yT) / h));
    const patch: number[][] = [];
    const offL = legIds[nL].map((v) => Sheet.off(B, S.P[v], leg)), offT = topLoop.map((v) => Sheet.off(B, S.P[v], pelvis));
    // (the columns that end low on the bridge keep the leg's width and turn in late, as the inner thigh does under the
    // crotch: lerped straight, they crossed the gap between the thighs where the cage's two thighs cross, and were bound
    // to the other leg)
    const turn = topLoop.map((v) => 1 + 2 * Math.min(1, Math.max(0, (yC - S.P[v][1]) / Math.max(1e-3, yC - yBot))));
    for (let i = 1; i < nP; i++) patch.push(topLoop.map((v, j) => {
      const t = i / nP, lo = S.P[legIds[nL][j]], hi = S.P[v];
      let q = lerp3(lo, hi, t);
      q[0] = lo[0] + (hi[0] - lo[0]) * t ** turn[j];
      const c = offL[j] + (offT[j] - offL[j]) * t;
      if (cling) {
        const w = clingAt(q, q[1]), at = w > 0 ? B.nearest(q, 0.2, leg) : null;
        if (at && at.d > c) q = lerp3(q, onSkin(B, q, c, leg), w);
      }
      return S.add(q, true, leg, c);
    }));
    const rows = [...legIds, ...patch, topLoop];
    const front = rows.map((r) => r.slice(0, iMin + M / 4 + 1));
    const back = rows.map((r) => Array.from({ length: M / 4 + nBr - iMin + 1 }, (_, j) => r[(iMin + M / 4 + j) % N]));
    for (let k = 1; k <= nW; k++) {
      const w = waistIds[k];
      front.push(Array.from({ length: iMin + M / 4 + 1 }, (_, j) => (j < iMin ? -1 : sd === 'L' ? w[M / 4 - (j - iMin)] : w[M / 4 + (j - iMin)])));
      back.push(Array.from({ length: M / 4 + nBr - iMin + 1 }, (_, j) => (j > M / 4 ? -1 : sd === 'L' ? w[(M - j) % M] : w[M / 2 + j])));
    }
    const i0 = join?.island ?? 0;
    S.panel(`front.${sd}`, front, iMin + M / 4, i0 + (sd === 'L' ? 0 : 2));
    S.panel(`back.${sd}`, back, 0, i0 + (sd === 'L' ? 1 : 3));
    S.opening(join ? `${join.legs}.${sd}` : category === 'bottom.trousers' ? `ankle.${sd}` : `leg.${sd}`, legIds[0]);
  }
  if (!join) S.opening('waist', waistIds[nW]);
}

/** the onesie (P6.1): the bodice and the trouser as one tube set, joined at the waist (the bodice's hem ring the
 *  trouser's last waist ring); short or long sleeves; legs none (the trouser to the buttocks' fold: the snap crotch's
 *  bodysuit) or full; a knit, `onepiece`, over the base layer */
function onesie(S: Sheet, B: Body, p: Params, h: number) {
  const top = bodice(S, B, { neck: 'crew', sleeve: p.sleeve, hem: 'waist', cut: 'straight', ease: p.ease, armhole: 'deep' }, h, true);
  const full = p.legs === 'full';
  // (legs none: the trouser's own crotch, the snaps on its seam. The leg holes come within a millimetre of each other
  // under it: a crotch dropped to make a snap panel there, by a baggy pair's 3.5 cm or by 2 cm, stood inside a heavy
  // one-year-old's thighs, 0.7–1.0 % at rest)
  trouser(S, B, { ease: p.ease, rise: 'mid', length: full ? 'full' : 'booty', leg: 'straight', crotch: 'regular', vents: 'none' }, h, 'onepiece',
    { ids: top.hem, M: top.M, y: S.P[top.hem[0]][1], island: 4, legs: full ? 'ankle' : 'leg' });
}

/** a hang's hem and its slit's top (registry adultOnly: a length's drop; a slit's top `slitHeight` of the way up from the
 *  hem to the waist, by drop) */
function hemOf(B: Body, p: Params) {
  const H = heights(B), drops = REGISTRY.adultOnly.drop, lengths = REGISTRY.adultOnly.lengths;
  const d = drops[lengths[p.length as string]];
  if (d === undefined) throw new Error(`a hang of length ${String(p.length)}`);
  const s = B.scale;
  // (a full length's hem at the ankle's top: clear of the floor in flat shoes, and lifted with the body in heels)
  // (moved by hemLength, ADR-0037: down no lower than a full length's, up no higher than HANG_SHORTEST's drop for its
  // length, out of the next adult-only one's reach; the slit's top stays where its length puts it)
  const fullY = H.ankleY + HANG_FULL * s;
  const at = p.length === 'full' ? fullY : H.atDrop(d);
  const hemY = Math.min(H.atDrop(HANG_SHORTEST[p.length as string] ?? d), Math.max(fullY, at - lengthOf(p.hemLength) * s));
  const slit = (p.slit ?? 'none') as Slit, sh = Number(p.slitHeight ?? 0);
  return { H, hemY, slit: sh > 0 ? slit : ('none' as Slit), slitY: H.atDrop(d * (1 - sh)) };
}
/** a hang's slit for its weights (pipeline.ts ImportOptions.hangSlit), or undefined: none, or not a hang */
export function hangSlitOf(r: Recipe, body: Body): { at: number; top: number } | undefined {
  if (blockSpec(r.block).construction !== 'hang') return undefined;
  const { slit, slitY } = hemOf(body, paramsOf(r) as Params);
  return slit === 'none' ? undefined : { at: ({ left: 1, right: 2, front: 3, back: 4 } as const)[slit], top: slitY };
}
/** whether a hang's own correctives start from the drape (pipeline.ts ImportOptions.hangDrape, ADR-0034): not a
 *  tight cut's, whose cloth rides the thighs; undefined when not a hang */
export function hangDrapeOf(r: Recipe): boolean | undefined {
  if (blockSpec(r.block).construction !== 'hang') return undefined;
  return !clings(paramsOf(r).fit);
}
/** a hang's hem and its slit's top as made on a body (Phase 5's check): the hem's height, the slit's side and top */
export function hangHemOf(r: Recipe, body: Body): { hemY: number; slit: Slit; slitY: number; hipY: number } {
  const { hemY, slit, slitY } = hemOf(body, paramsOf(r) as Params);
  return { hemY, slit, slitY, hipY: hipY(body) };
}
/** P6: a onesie's full legs' hem over the ankle's landmark (m, an adult's, scaled): at a trouser's 3 cm the infant's
 *  high instep was in the ring's section, a 52° corner at its front */
export const ONESIE_ANKLE = 0.05;
/** P6: a legless onesie's leg holes under a booty's hem (m, an adult's, scaled): at the booty's the base layer's leg
 *  line, lower inside the thigh than out, showed under the hole by up to 1.1 cm there */
export const ONESIE_LEG = 0.04;
/** P6: a onesie's armhole's foot under the armpit by its sleeve (m, an adult's, scaled): the infant's arm hangs against
 *  her side, and at a tee's 0.8 cm the cloth under it folded back on itself (175° across an edge). A short sleeve's cap
 *  folded at the close level under 2.8 cm, a long one's rows at the editor's over 2.5 cm */
export const ONESIE_ARMHOLE_DROP: Record<string, number> = { short: 0.03, long: 0.025 };
/** a full-length hang's hem over the ankle's landmark (m, an adult's): at 3 cm a jog's landing (its hips dropped, the
 *  hem's correctives under them) put the heavy woman's hem 0.9 cm into the floor in flats */
export const HANG_FULL = 0.05;
/** the highest a hang's hem is taken up by hemLength under 0, by its length (a drop, registry adultOnly's): a length any
 *  age wears no higher than above the knee (a mini's mid-thigh is adult-only, D4); a mini no higher than the booty
 *  fold, a booty one a little over it, still under the seat */
export const HANG_SHORTEST: Record<string, number> = { booty: 1.06, mini: 1.12, knee: 1.8, threeQuarter: 1.8, full: 1.8 };
/** whether a hang's fit clings to the body (tight, a pencil's; bodycon, a stretch knit's): not draped, ADR-0034 */
export const clings = (fit: unknown) => fit === 'tight' || fit === 'bodycon';
/** the hip line: the flare grows from it */
const hipY = (B: Body) => (B.lm('hip.L')[1] + B.lm('hip.R')[1]) / 2;
/** a bodycon hang's taper: in round the thighs all the way down for a hem above mid-thigh (a mini's, which the QA's
 *  squat passes only so), only to the crotch for one below it (a knee or a full one's: hugging each leg lower, the
 *  cloth across the gap between them sagged under the hem) */
const bodyconTaper = (H: ReturnType<typeof heights>, hemY: number) =>
  ({ taper: BODYCON_TAPER, ...(hemY < (H.crotch[1] + H.kneeY) / 2 ? { taperTo: H.crotch[1] } : {}) });

/** how near a waist taken in (`waistSize` under 0) comes to the skin: its outer surface its thickness and half a
 *  millimetre off it, its inside on the skin (m) */
export const WAIST_HUG = THICK + 0.0005;
/** how far up a dress's bodice its waist size is faded out from its seam to the skirt (m, an adult's) */
export const WAIST_FADE = 0.08;
/** a waist's ease and clearance with `d` of its waist size there (as a radius, m): over 0 more ease; under 0 its
 *  ease taken in, then its clearance, down to WAIST_HUG (the push-out holding it there: mesh.ts Sheet.close) */
export function waistFit(ease: number, out: number, d: number): { ease: number; clear: number } {
  if (d >= 0) return { ease: ease + d, clear: out };
  const e = ease + d;
  return e >= 0 ? { ease: e, clear: out } : { ease: 0, clear: Math.max(WAIST_HUG, out + e) };
}
/** a skirt's waistband under the natural waist (m, an adult's; −0.02 until ADR-0036) */
export const SKIRT_WAIST = -0.035;
/** the skirt's outer surface (P5.1): a hang from its waistband, fitted at the waist, eased from the hips */
function skirt(S: Sheet, B: Body, p: Params, h: number) {
  const s = B.scale, { H, hemY, slit, slitY } = hemOf(B, p), bodycon = p.fit === 'bodycon';
  // (its waist's size, `waistSize`, as the trousers': ease round its waistband faded out by the hip line, or under 0
  // taken in by its clearance, down to WAIST_HUG off the skin)
  const w = waistFit(EASE.fitted * s, OUT, (lengthOf(p.waistSize) * s) / (2 * PI));
  const made = hang(S, B, {
    top: { y: H.waistY + (SKIRT_WAIST + Number(p.waistHeight ?? 0)) * s }, hemY, hipY: hipY(B), clear: OUT, topClear: w.clear, easeTop: w.ease, ease: EASE[bodycon ? 'skinTight' : 'regular'] * s,
    flare: Number(p.flare), tight: bodycon, ...(bodycon ? bodyconTaper(H, hemY) : {}), slit, slitY, island: 0, prefix: '', scale: s,
  }, h);
  for (const v of made.top) S.pins.add(v);
}

/** the dress's outer surface (P5.2): a sleeveless bodice to the waist (its neckline, straps and back as asked), and
 *  a hang from its waist ring, tight (fitted, coming in to the legs) or loose (hanging from the bust) */
function dress(S: Sheet, B: Body, p: Params, h: number) {
  const s = B.scale, tight = clings(p.fit), bodycon = p.fit === 'bodycon', { H, hemY, slit, slitY } = hemOf(B, p);
  // (a bodycon's bodice fitted, as a tight one's, its skirt skin-tight from the hips and coming in to the thighs)
  const ease = tight ? 'fitted' : 'regular';
  // (its rest drape hangs the skirt from the whole bodice, ADR-0036, as the hang's drape at the poses does)
  const n0 = S.P.length;
  // (its waist's height and size, `waistHeight` and `waistSize` (Kobina, 27 Nov: "add waist settings for skirts and
  // dresses"): the seam between the bodice and the skirt up (an empire's) or down (a dropped waist's), and its girth
  // over the body's there, eased into the skirt as the skirt's is)
  const bp: Params = { neck: p.neck, shoulder: p.shoulder, back: p.back, straps: p.straps, sleeve: 'none', armhole: 'regular', hem: 'waist', hemLength: -Number(p.waistHeight ?? 0), waistSize: Number(p.waistSize ?? 0), cut: tight ? 'shaped' : 'straight', ease };
  const top = bodice(S, B, bp, h, true);
  const n1 = S.P.length, w = waistFit(EASE[ease] * s, OUT, (lengthOf(p.waistSize) * s) / (2 * PI));
  hang(S, B, {
    top: { y: bodiceHemY(B, bp), ids: top.hem }, M: top.M, hemY, hipY: hipY(B), clear: OUT, topClear: w.clear, easeTop: w.ease, ease: EASE[bodycon ? 'skinTight' : ease] * s,
    flare: Number(p.flare), tight, ...(bodycon ? bodyconTaper(H, hemY) : {}), slit, slitY, island: 2, prefix: 'skirt.', scale: s,
  }, h);
  for (let v = n0; v < n1; v++) S.pins.add(v);
}

/** a recipe's outer surface at a spacing, as built (before the push-out, the UVs and the thickness) */
export function sheetOf(r: Recipe, body: Body, h: number): Sheet {
  const p = paramsOf(r) as Params;
  const S = new Sheet();
  // (a shirt's, a polo's or a band's collar on a crew: the neckline its seam's, round the neck's column)
  const collared = p.neck === 'crew' && (r.parts ?? []).some((x) => x.kind === 'collar' && !['camp', 'blouse'].includes(String(x.style)));
  // (worn open: its stand's ends apart and the front a V to the first button done up, parts.ts openNeck)
  const open = collared ? openNeck(r.parts, r.line) : null;
  const openP: Params = open ? { openOver: open.over, openUnder: open.under, openVX: open.vx, openDrop: open.drop, openDepth: open.depth } : {};
  if (r.block === 'bodice') bodice(S, body, collared ? { ...p, collared: 1, ...openP } : p, h);
  else if (r.block === 'trouser') trouser(S, body, p, h, categoryOf(r));
  else if (r.block === 'bra') bra(S, body, p, h);
  else if (r.block === 'brief') { const H = heights(body); brief(S, body, p, h, H.atDrop, H.crotch); }
  else if (r.block === 'skirt') skirt(S, body, p, h);
  else if (r.block === 'dress') dress(S, body, p, h);
  else if (r.block === 'onesie') onesie(S, body, p, h);
  else throw new Error(`the ${r.block} block is made in a later phase`);
  return S;
}

/** whether a recipe is made as a shell: its block's construction, or the trouser at booty length (P4.4: a shell on the
 *  trouser's outline, the hem at the buttocks' fold) */
export function shellOf(r: Recipe): boolean {
  return blockSpec(r.block).construction === 'shell' || (r.block === 'trouser' && paramsOf(r).length === 'booty');
}

/** one level of a recipe's garment on a reference: its spacing the level's times `scale` */
export function makeLevel(r: Recipe, body: Body, li: number, scale = 1): Built {
  const L = LEVELS[li];
  // (a shell is lifted as the base layer is, by its own clearance and a knit's thickness; and on a coarse level its
  // quads are left to sag between their corners as the body's own coarse level does under it: pushed out until their
  // middles cleared the skin, a brief's near level stood 3 cm off the hip and its far level 6 cm, a skirt round it)
  const shell = shellOf(r);
  const b = finish(sheetOf(r, body, L.h * scale), body, { clear: shell ? SHELL_OUT : outOf(layerOf(r), body.scale), thick: shell ? SHELL_THICK : THICK, inner: L.inner, rim: L.rim, facing: FACING, relax: L.relax, faces: L.faces && !shell, drape: drapeOf(r, body), bridge: !shell && (LAYER_CLEAR[String(layerOf(r))] ?? 0) > 0 });
  // (its parts on the editor and close levels, at the level's own spacing; the street's levels are painted)
  const handles: MakeHandle[] = [];
  const out = li > PARTS_TO || !r.parts?.length ? b
    : withParts(b, makeParts({ body, band: body.band, block: r.block, params: paramsOf(r) as Params, parts: r.parts, built: b, h: L.h * scale, line: r.line, handles: li === 0 ? handles : undefined, grown: scale, level: li }));
  // (the editor's level carries Make's handles for the picture: the block's, found once its sleeves are gathered into
  // their cuffs, and its parts')
  if (li === 0) out.handles = [...blockHandles(r, b, body), ...handles];
  return out;
}

/** a recipe's default tuck, its `worn` (ADR-0038: until then read by nothing), or undefined: a block without one */
export function tuckOf(r: Recipe): boolean | undefined {
  const w = (paramsOf(r) as Params).worn;
  return w === undefined ? undefined : w === 'in';
}

/** the rest drape's frames of 1/60 s (ADR-0036: long enough for a hem to come to rest from where it was made) */
export const DRAPE_FRAMES = 48;
/** a recipe's rest drape (ADR-0036), or none: a top's as cloth (ADR-0042, cloth.ts), a hang's (a skirt, a dress) at its
 *  `drape`, but a tight cut's, whose cloth rides the thighs (as its drape at the poses, hangDrapeOf). A trouser's hang
 *  is cut. (A top's was cut too, HANG and HANG_SIDE, until ADR-0042: draped by the hang's solver from its neckline, a
 *  tee creased under the chest and caved in 2.7 cm at the sternum, its bending far stiffer than its weight.) Nor a
 *  hang with no flare, cut straight down from the hips: the drape had nothing to shape, and let fall from the seat its
 *  hem stood out past the hips (the teen's straight skirt 1.034 of their girth, 1.020 as cut, against Phase 5's 1.02) */
export function drapeOf(r: Recipe, body?: Body): FinishOptions['drape'] {
  const p = paramsOf(r) as Params;
  // (a top's as cloth, ADR-0042: from its neckline, its shoulder seams and where it lies on the shoulders, with its
  // stiffness's bending length. Not smoothed after: the cloth's own bending is what shapes it)
  if (r.block === 'bodice') return { flat: 0, frames: 0, smooth: 0, cloth: { c: bendingLength(Number(p.stiffness ?? 0.3)), within: CLOTH.within, lift: TORSO_LIFT } };
  if (hangDrapeOf(r) !== true || p.drape === undefined || !(Number(p.drape) > 0) || !(Number(p.flare) > 0)) return undefined;
  // (the hem put back at its length after the drape, from the hip line: mesh.ts finish)
  return { flat: Number(p.drape), frames: DRAPE_FRAMES, hem: body ? { y: hemOf(body, p).hemY, from: hipY(body) } : undefined };
}

/** P3.4, the Make section's remake: the editor level alone within `budget` triangles, made first at `hint` (the last
 *  remake's scale for this block, kept by the caller) and again sparser only when that is over by more than `slack`
 *  (the preview's: a level 10 % over is shown, not made twice; a pack is held to its budget by makeLevels); { built, scale } */
/** the Make section's preview may sit this far over its category's triangle budget before it is made again sparser */
export const PREVIEW_SLACK = 1.1;
/** the Make section's preview is made within this share of its category's triangle budget (P3.4: at the whole budget a
 *  sleeved top was worn 322–360 ms after a control was let go on the adult, past a slider's 300 ms pause, its make, its
 *  compute and its fit each growing with the triangles; the pack, made by makeLevels, keeps to the whole budget) */
export const PREVIEW_SHARE = 0.7;

export function makeEditorLevel(r: Recipe, body: Body, budget: number, hint = 1, slack = 1): { built: Built; scale: number } {
  let sc = hint, b = makeLevel(r, body, 0, sc);
  // (its cloth held to the budget, its parts on top: counted in, a shirt's collar, cuffs, placket and buttons took 40 %
  // of it, and its cloth was made 4.2 times sparser than without them, a jeans' scoops cut on 4 cm vertices)
  const n = (x: Built) => x.cloth ?? x.tri.length / 3;
  for (let i = 0; i < 4 && n(b) > budget * slack; i++) {
    sc *= Math.sqrt(n(b) / budget) * 1.04;
    b = makeLevel(r, body, 0, sc);
  }
  return { built: b, scale: sc };
}

/** the last level a garment's parts are made on (0 the editor's, 1 the close) */
export const PARTS_TO = 1;

/** the least a level's spacing is grown by between two tries (makeLevels) */
export const PLATEAU = 1.15;
/** the tries makeLevels makes back between the last spacing over a level's target and the one within it */
export const BISECT = 3;

/** each level made at no more triangles than its target (the editor's: the category's budget), its spacing grown
 *  until it fits; a level already within it is kept at its own density */
export function makeLevels(r: Recipe, body: Body, targets: number[], copy?: Copy): { built: Built[]; scale: number[] } {
  const built: Built[] = [], scale: number[] = [];
  const shell = shellOf(r);
  for (let li = 0; li < LEVELS.length; li++) {
    // (a copy's editor and close levels are its model's, thinned to their budgets when exported: copy.ts)
    if (copy && li <= PARTS_TO && copy.levels[li]) { built.push(copyLevel(r, copy, li)); scale.push(1); continue; }
    let sc = 1, b = makeLevel(r, body, li, sc), tried = sc;
    // (until it fits, or the tries are spent: a block's least rings and points, a tube of eight, an armhole of four. A
    // sparser spacing that makes no fewer triangles is passed over and the next tried, a step at least PLATEAU further:
    // a hang's rows come down one at a time, and at the far level two spacings 20 % apart made the same 32. A shell's
    // near level is kept at its own spacing, the only one of the street's it draws (middle and far are painted on the
    // body): made down to the body's own share there, it sagged between its corners as the body's near level does,
    // and the body's triangles at its edges, which the hide keeps, stood through it)
    let over = sc;
    for (let i = 0; i < 10 && b.tri.length / 3 > targets[li] && !(shell && li === 2); i++) {
      tried *= Math.max(PLATEAU, Math.sqrt(b.tri.length / 3 / targets[li]) * 1.04);
      const next = makeLevel(r, body, li, tried);
      if (next.tri.length < b.tri.length) { sc = tried; b = next; }
      if (next.tri.length / 3 > targets[li]) over = tried;
    }
    // (then back between the last spacing over its target and the one within it, as near under it as BISECT tries
    // come: a step at least PLATEAU sparser jumped past it, a hoodie's women's teen editor level to 10,172 of 12,000
    // (27 Nov))
    if (b.tri.length / 3 <= targets[li] && sc > over) {
      let lo = over, hi = sc;
      for (let k = 0; k < BISECT && hi / lo > 1.02; k++) {
        const mid = Math.sqrt(lo * hi), m = makeLevel(r, body, li, mid);
        if (m.tri.length / 3 <= targets[li]) { hi = sc = mid; b = m; } else lo = mid;
      }
    }
    built.push(b); scale.push(sc);
  }
  return { built, scale };
}

/** a onepiece's openings that stand for one another (its category lists both of each pair) */
const ALTERNATIVE: Record<string, string> = {
  'sleeve.L': 'cuff.L', 'cuff.L': 'sleeve.L', 'sleeve.R': 'cuff.R', 'cuff.R': 'sleeve.R',
  'leg.L': 'ankle.L', 'ankle.L': 'leg.L', 'leg.R': 'ankle.R', 'ankle.R': 'leg.R',
};
/** the levels as the importer's compute takes them (pipeline.ts ImportOptions.made): one cloth holding every level's
 *  vertices, each level's triangles and corners, and the openings each the levels' loops one after another (compute
 *  keeps each level's own) */
export function asCloth(r: Recipe, built: Built[], colour: RGB = r.tints?.main ?? [0.62, 0.63, 0.6]) {
  const category: Category = categoryOf(r);
  const spec = categorySpec(category);
  let nv = 0, nt = 0;
  for (const b of built) { nv += b.pos.length / 3; nt += b.tri.length / 3; }
  const pos = new Float32Array(3 * nv), tri = new Uint32Array(3 * nt), uv = new Float32Array(6 * nt);
  const group = new Uint8Array(nv), mat = new Uint16Array(nt);
  const rigidCount = new Map<number, number>();
  const made: { tri: Uint32Array; corner: Uint32Array }[] = [];
  const loops = new Map<string, number[]>();
  let ov = 0, ot = 0;
  for (const b of built) {
    pos.set(b.pos, 3 * ov);
    for (let i = 0; i < b.tri.length; i++) tri[3 * ot + i] = b.tri[i] + ov;
    uv.set(b.uv, 6 * ot);
    if (b.group) { group.set(b.group, ov); for (const g of b.group) if (g) rigidCount.set(g, (rigidCount.get(g) ?? 0) + 1); }
    if (b.mat) mat.set(b.mat, ot);
    made.push({ tri: tri.slice(3 * ot, 3 * ot + b.tri.length), corner: Uint32Array.from({ length: b.tri.length }, (_, i) => 3 * ot + i) });
    for (const o of b.openings) loops.set(o.name, [...(loops.get(o.name) ?? []), ...o.loop.map((v) => v + ov)]);
    ov += b.pos.length / 3; ot += b.tri.length / 3;
  }
  // (an opening the block made part of another: a single strap's bare armhole is its neckline's)
  const merged = new Set(built[0].merged ?? []);
  // (a top worn over others is the street's OUTER class, as the importer's: pipeline.ts mainClass)
  const layer = layerOf(r) ?? spec.layer;
  const tintClass: TintClass = spec.part === 'top' ? (layer === 'mid' || layer === 'outer' ? 'OUTER' : 'TOP') : spec.part === 'bottom' ? 'BOTTOM' : 'ACC';
  // (the buttons, a part's rigid groups, drawn as made in their own material: W6's `_rigid`; its metal hardware and a
  // zip's teeth in metal (parts.ts PART_MATERIALS): the materials its parts use, in that order)
  const rigid = built[0].rigid ?? [];
  const metal = metalTone(colour, r.fabric ?? ''), hardware = r.tints?.metal ?? metal;
  // (the buttons in their recipe's colour, else tonal to the cloth; its hardware (a part's metal buttons, a zip's slider,
  // a buckle) in its recipe's metal, else as its zip's teeth; a part in a look of its own in its material, in its tint or
  // the cloth's: parts.ts partLooks)
  const buttons = r.tints?.buttons ?? buttonTone(colour), looks = partLooks(lookPartsOf(r));
  const kinds: { name: string; baseColor: RGB; roughness?: number }[] = [{ name: 'main', baseColor: colour }, { name: 'button_rigid', baseColor: buttons }, { name: 'metal_rigid', baseColor: hardware, roughness: 0.32 }, { name: 'metal', baseColor: metal, roughness: 0.36 },
    { name: 'metal_satin_rigid', baseColor: hardware.map((x) => 0.78 * x) as RGB, roughness: 0.62 },
    ...looks.map((l) => ({ name: `cloth.${l.slot}`, baseColor: l.part.tint ?? colour }))];
  const used = [...new Set([0, ...mat])].sort((a, b) => a - b), index = new Map(used.map((m, i) => [m, i]));
  for (let t = 0; t < mat.length; t++) mat[t] = index.get(mat[t])!;
  const cloth = { pos, tri, uv, mat, group, materials: used.map((m) => kinds[m]), textures: {} as Record<string, Uint8Array> };
  // (a onepiece's category lists both of each pair it may be made with: a short sleeve or a long one's cuff, a leg
  // hole or an ankle; the block makes one of each)
  const madeIt = (name: string | undefined) => !!name && (loops.has(name) || merged.has(name));
  const openings = spec.openings.filter((o) => madeIt(o.name) || !madeIt(ALTERNATIVE[o.name]));
  const detect = {
    category, suggested: [] as { category: Category; share: number }[],
    openings: openings.filter((o) => !merged.has(o.name)).map((o) => ({ name: o.name, loop: loops.get(o.name) ?? [], through: true, offsetMm: 0, landmark: o.at[0]?.[0] ?? '' })),
    unmatchedLoops: 0, loopsFrom: 'edges' as const, rigid: rigid.map((g) => ({ id: g.id, name: g.name, mode: 'rigid' as const, vertices: rigidCount.get(g.id) ?? 0 })),
    // (each its colour in the Outfit: the buttons', and each part's in a look of its own)
    tintSlots: [{ name: 'main', materialIndex: 0, class: tintClass, default: colour },
      ...(index.has(1) ? [{ name: 'buttons', materialIndex: index.get(1)!, class: 'DARK' as TintClass, default: buttons }] : []),
      // (a part's own street class where it names one: recipe.ts RecipePart.streetClass)
      ...looks.flatMap((l, j) => { const m = index.get(PART_MATERIALS.length + j); return m === undefined ? [] : [{ name: l.slot, materialIndex: m, class: l.part.streetClass ?? tintClass, default: l.part.tint ?? colour }]; })],
  };
  const missing = openings.filter((o) => !madeIt(o.name)).map((o) => o.name);
  if (missing.length) throw new Error(`the ${r.block} made no ${missing.join(', ')} opening (the ${category} category's)`);
  // (its colour blocks, each its own tint slot on a material of its own that no triangle takes: the editor draws them
  // over the cloth's (wardrobe/recolour.ts) in the slot's colour, so the Outfit recolours each; the street, which draws
  // the main material's colour alone, keeps the main's)
  (r.colourBlocks ?? []).forEach((b, i) => {
    const name = colourBlockSlot(i);
    detect.tintSlots.push({ name, materialIndex: cloth.materials.length, class: tintClass, default: b.tint });
    cloth.materials.push({ name, baseColor: b.tint });
  });
  const template: FitTemplate = templateOf(r);
  return { cloth, detect, made, category, template };
}
