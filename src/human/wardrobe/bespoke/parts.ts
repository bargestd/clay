// Bespoke's parts (ADR-0029 D7, PROMPT P3.1): the details a style adds, placed on the finished garment by its
// openings and landmarks (ADR-0028: "as the shirt fixture's buttons are placed down its front"). A soft part is cloth: a
// thin slab of its own (its outer surface, an inner one PART_THICK under it and a rim round its outline), lying
// PART_GAP over what it covers, its sewn edges brought down to a quarter-millimetre over it (SEAT, `seat`: a pocket's
// outline, a fly's, a band's foot), finished as the garment is (mesh.ts) with UVs in metres. A small hard part (a button) is
// a rigid group of its own, sized by its band (BAND_DETAIL), not by the body's proportions.
//
// Where a part goes:
// - along an opening, marched into the cloth from the opening's loop (a collar from the neckline, a cuff up from the
//   sleeve's end, a waistband down from the waist);
// - on a face, by rays to the cloth from the side it is on (a placket down the front, a pocket, a fly's button, the
//   drawstring's cords).
//
// Parts are made on the editor and close levels; the street's levels are painted (the near level's budget is what
// the garment hides of the body, a few hundred triangles).

import { add, cross, dot, len, mul, sub, unit, type Body, type V3 } from './body';
import { finish, PANEL_PHASE, Sheet, type Built } from './mesh';
import { canReduce, reduceKeepUv } from './reduce';
import { CREST } from './crest';
import type { RecipePart } from './recipe';
import type { MakeHandle } from './handles';
import type { AgeBand } from '../format/types';

/** detail sizes by band (m), not by the body's proportions: test_garments.mjs's (the fixtures'), with the belt loops */
export const BAND_DETAIL: Record<AgeBand, { buttons: number; buttonRadius: number; beltLoops: number }> = {
  infant: { buttons: 3, buttonRadius: 0.005, beltLoops: 0 },
  child: { buttons: 4, buttonRadius: 0.0055, beltLoops: 5 },
  teen: { buttons: 5, buttonRadius: 0.006, beltLoops: 6 },
  adult: { buttons: 6, buttonRadius: 0.007, beltLoops: 7 },
};
/** a soft part's cloth: its thickness and the gap it keeps over what it lies on (m) */
export const PART_THICK = 0.0015, PART_GAP = 0.0008;
/** a sewn edge's lift in plies (PART_GAP + PART_THICK): its underside a quarter-millimetre over the cloth, not PART_GAP,
 *  so no slit shows under a pocket's edge (the underside kept out of the cloth: under it, worn, a strip tore) */
export const SEAT = (PART_THICK + 0.00025) / (PART_GAP + PART_THICK);
/** how far a band's chord between its columns may stray from the cloth under it (m, an adult's): its sewn foot's
 *  underside is SEAT's quarter-millimetre over the cloth */
export const BAND_SAG = 0.00025;
/** the garment's own cloth's thickness under its parts (make.ts THICK): a cuff's fold wraps it */
export const CLOTH_THICK = 0.0025;
/** a rib band's folded edge: a roll of this share of the band's height over the cloth, so its top is flush with the
 *  band's (edgeBand) */
export const RIB_FOLD = 0.5;
/** a button's thickness (m) */
export const BUTTON_THICK = 0.0022;
/** a snap crotch's snaps apart, centre to centre (m, at any size: the band's button radius is its own) */
export const SNAP_GAP = 0.013;
/** the sizes a soft part grades by stature (m, an adult's) */
export const PART_SIZE = {
  placket: 0.032, collarStand: 0.03, collarStandFront: 0.022, collarFall: 0.012, collarPoint: 0.065, collarGap: 0.012,
  camp: 0.055, cuff: 0.065, waistband: 0.04, elastic: 0.045, beltLoop: 0.011, cord: 0.006, cordDrop: 0.13,
  chestPocket: [0.1, 0.12], backPocket: [0.115, 0.14], cargoPocket: [0.16, 0.19],
  /** a polo's placket (its length down from the neckline) */
  shortPlacket: 0.13,
  /** the fly's flap: its width from the midline on the wearer's left, its J's foot over the crotch, its turn's height */
  fly: 0.034, flyFoot: 0.035, flyTurn: 0.04,
  /** a jeans pocket's scoop (its reach in from the side and its depth down from the waistband), a slant's (its top in
   *  from the side, its depth), a side seam pocket's depth; a coin pocket; a cargo pocket's flap */
  scoop: [0.09, 0.085], slant: [0.045, 0.17], sidePocket: 0.16, coinPocket: [0.055, 0.06], cargoFlap: 0.05,
  /** ADR-0040: a zip's tape and teeth (their width), its pull (its width and its length), a half zip's length down
   *  from the neckline, a skirt's and a dress's zip down the back; a rib hem band and a rib cuff; a kangaroo pocket
   *  (its foot's width, its top's, its height, its foot over the hem band's top) and its mouths (how far they stand off
   *  the belly, over how far in from their edge, the power their sweep out follows down them, the pouch's swell off
   *  the belly between its seams, and the radius of their turned edge); a hood's cords off the midline and their drop */
  zip: 0.011, zipPull: [0.011, 0.026], halfZip: 0.2, skirtZip: 0.18, dressZip: 0.42, hemBand: 0.06, ribCuff: 0.07,
  kangaroo: [0.36, 0.24, 0.2, 0.002], kangarooMouth: [0.004, 0.035, 1.6, 0.002, 0.0014], neckCord: 0.035, neckCordDrop: 0.2,
  /** a knit top's edges (Kobina, 26 Nov: "let's continue cooking the other garments"; the drive's Men Color Block Tee
   *  and Women Classic Fashion Top measured, docs/adam/bespoke/tees-vs-reference.png): a tee's rib neck band
   *  (its depth down the cloth from the neckline; its fold flush with it, RIB_FOLD); a binding's (a tank's neckline and
   *  armholes, a scoop's, a jersey dress's) and the radius of its roll over the cloth's edge */
  neckRib: 0.017, binding: 0.009, bindingRoll: 0.0022,
  /** a trouser's back pockets: a welt's width, each lip's height and its slit's depth down from the waist's top; a
   *  patch pocket's swell in its middle and a flap's height; a cargo pocket's bellows, its face off the thigh at its
   *  mouth and at its foot (the reference's gussets about 1.5 cm) */
  welt: [0.13, 0.006, 0.075], pocketSwell: 0.004, backFlap: 0.045, bellows: [0.006, 0.016],
  /** an elastic waistband's ruching: its folds' spacing and depth, and its channels (the rows of stitching across it) */
  ruche: [0.012, 0.0028, 3],
} as const;
/** a hood down (ADR-0040; m, an adult's): each profile's three points after the seam, (out from the neck's middle, up)
 *  off its point of the neckline: the throat's, a short stand where the front edges cross; the side's, a roll up off
 *  the neck's foot that falls over outward (its top 3.6 cm over the neckline, its rim 3.4 cm out and 3 cm up); the
 *  back's, down the back to the crown (5.7 cm under the neckline) and up its far wall to the rim (4.5 cm over it,
 *  10.5 cm behind: a bag lying on the back, open above. 10.7 cm down it was, its point 15 cm under where it meets the
 *  shoulders against the reference's 6, and the fit carried it off a rounded back stretched: 0.55 % of a women's
 *  hoodie's area past the strain gate's 0.5 on the elderly woman from the hood alone, 0.45 % on the muscular man's; at
 *  6.8 cm 0.36 % and 0.07 %, the unisex hoodie's elderly woman 0.57 % in all; at 5.7 cm 0.33 %, 0.10 % and 0.45 %).
 *  The drive's Men Basic Hooded Jacket stands its hood up round a
 *  head that is not there; Kobina, 26 Nov, on the hood made to it (a wall 6.5 cm up the neck's side, its far wall 9.5
 *  cm up behind): "fix the bad hoodie hood", its rim drawn rising gently from the throat to the back, at the neck's
 *  foot. Round the neckline from the throat the side's reached at sideFrom (0 the front, 1 the back), and the back's
 *  from the first of backFrom to the second, ever faster to the back's middle, where the two sides meet in a rounded
 *  point `tip` across (radians round the neck): the reference's foot, seen from behind (a round bowl's, it was). Its
 *  walls' least off the skin; the eyelets of its cords over the front neckline; the radius of its rim's turned edge
 *  (the cords' channel); its foot lapped down the cloth under the seam.
 *  Its folds, the reference's few (Kobina, 27 Nov: "the hood has too many triangles because you folded it haphazardly
 *  and the folds are too much. look at the reference and recreate it": it had 11 waves round the neck, more where
 *  they met at the crown). The drive's hood, measured from behind, is a smooth bag: one tuck across it a little over
 *  its point, its upper wall standing 1.4 cm over the lip under it, 8 cm across; here `tuck` `above` the bag's foot up
 *  its far wall, the lip under it taken `depth` in at the step, less down to none at the foot, as wide as `half`
 *  either side of the middle, the step `run` along the fall; and a soft fold either side where the side turns into the
 *  bag (`flank`: at `at`
 *  round the neck, `width` of the way round, `depth` in), down its fall. Each into the bag; none at the seam or the
 *  rim.
 *  Made `fine` apart (the parts' spacing could not hold a fold's flank: its columns were split to twice it), then taken
 *  down by remesh's Keep UVs (reduce.ts) to a triangle for each `cell`² of its level's own spacing, `least` at the
 *  fewest, the triangles left where its shape turns (the tuck, the roll at the sides, the foot) and its rim's and its
 *  seam's own points kept */
export const HOOD = {
  front: [[0.002, 0.003], [0.004, 0.006], [0.006, 0.01]], side: [[0.004, 0.028], [0.026, 0.046], [0.034, 0.03]],
  back: [[0.02, -0.11], [0.12, -0.04], [0.105, 0.045]], sideFrom: 0.4, backFrom: [0.5, 1], tip: 0.12, hug: 0.012, eyelet: 0.012, rim: 0.003, lap: 0.008,
  tuck: { above: 0.04, half: 0.045, depth: 0.012, run: 0.005 }, flank: { at: 0.64, width: 0.08, depth: 0.004 },
  fine: 0.005, cell: 1.5, least: 500,
};
/** a cuff (m, an adult's; Kobina, 25 Nov: "sleeves, cuffs … look like shit"; the reference hooded jacket's sleeve, full
 *  to the wrist, is gathered into a cuff narrower than it): its girth over the wrist's (a shirt's barrel cuff 5 cm, a
 *  rib's 2), how far above it the sleeve is let out again to its cut (a rib's 3.5 cm: the reference's sleeve bloused
 *  over its rib, stepping into it; drawn in over 9 cm it tapered into it and a jacket's forearm read as a bulb, 26 Nov),
 *  a shirt cuff's lap (its over end past its under) and its corners' radius, its sleeve placket (the gauntlet: its
 *  width and its length up from the cuff), and how far into a shirt cuff from its top the sleeve's end reaches, a share
 *  of the cuff's height (half: the live cloth carries a piece on the cloth under it when half its points lie within
 *  1.5 cm of that cloth, live.ts's `onto` and `onShare`; the sleeve ending 12 mm in, the trade's seam allowance, left
 *  the cuff lying on nothing, and with physics on it slid down over the hand and crumpled, 27 Nov) */
export const CUFF = { ease: { shirt: 0.05, rib: 0.02 }, gather: { shirt: 0.06, rib: 0.035 }, lap: 0.025, corner: 0.008, placket: [0.022, 0.13], sleeveIn: 0.5 };
/** a rib hem band's (m, at any size; the drive's Men Basic Hooded Jacket: its band 7 % narrower than its body above it,
 *  the body bloused over it): its girth over the hips', and how far above it the body is let out again to its cut */
export const HEM_BAND = { ease: 0.09, gather: 0.07 };
/** a camp collar (m, an adult's; Kobina's drawing of "a proper beach shirt collar", 26 Nov, over the drive's Men Floral
 *  Printed and Hawaiian AOP beach shirts): the V's sides straight from the neck's sides to the first button are the roll
 *  line, the collar lying open on the chest down it and rising only round the back, cut in one with its stand (`stand`:
 *  a fold's 4 mm down the V and over the neck's sides, the back's 2.8 cm; it stood 1.2 cm up the neck's sides and read as
 *  a shirt's collar); its fall from the stand's top 4 cm at the back. Where it meets the lapels (the gorge) `gorge` under
 *  the neck's side, about half way down the V (it was 3 cm, at the shoulder). The notch: the collar's end and the lapel's
 *  top meet `notch` out from the roll line; the collar's point `point` out from it `pointUp` above the gorge, the lapel's
 *  `lapel` out `lapelDown` below it, so the notch opens outward between them; each turned out by `spread`. The lapels
 *  (each front's edge turned back above the first button), their fold a roll of `roll` */
export const CAMP = { stand: [0.004, 0.028], fall: 0.04, point: 0.064, pointUp: 0.03, notch: 0.022, spread: 0.15, gorge: 0.085, lapel: 0.058, lapelDown: 0.022, roll: 0.0025 };
/** a trouser's waist by its rise, over the natural waist (m, an adult's): low on the hip bone, mid under the navel,
 *  high at the waist. (Until ADR-0036 −0.05, −0.02 and +0.015: Kobina, "most of the clothing start at a higher waist") */
export const RISE: Record<string, number> = { low: -0.09, mid: -0.055, high: -0.01 };
/** a trouser worn low (m, an adult's; Kobina, 26 Nov: "I can't also make the subject sag their pants"): the waist never
 *  nearer than `rise` over the crotch's own waist rings' foot (6 cm over the crotch): lower, the crotch drops with it,
 *  hanging between the thighs; at most `max` (the legs' hem stays, `legs` at least under the dropped seam) */
export const SAG = { rise: 0.1, max: 0.3, legs: 0.08 };
/** a trouser's waist height and its crotch's drop (SAG), from its rise and its `waistHeight` */
export function sagOf(B: Body, p: Record<string, unknown>): { waistY: number; drop: number } {
  const s = B.scale, lm = (n: string) => B.lm(n);
  const waistY = (lm('waistFront')[1] + lm('waistBack')[1] + lm('waist.L')[1] + lm('waist.R')[1]) / 4 + ((RISE[String(p.rise ?? 'mid')] ?? RISE.mid) + Number(p.waistHeight ?? 0)) * s;
  const yC = lm('crotch')[1] + 0.06 * s, ankle = (lm('ankle.L')[1] + lm('ankle.R')[1]) / 2;
  // (no lower than the legs allow: a short pair's hem is high, so its crotch drops the less)
  const drop = Math.max(0, Math.min(yC + SAG.rise * s - waistY, SAG.max * s, lm('crotch')[1] - ankle - 0.3 * s));
  return { waistY, drop };
}
/** a front pocket's mouth at the band's foot in from the side seam at most this share of the front's half-width (side
 *  seam to midline) there: a slant's (the trade's 4–5 cm on an adult's 20), a jeans scoop's (its 9 cm) */
export const POCKET_SHARE = { slant: 0.25, scoop: 0.48 };
/** a jeans scoop's roundness: the power of the curve from the band's foot to the side seam (|x/a|ⁿ + |y/b|ⁿ = 1). An
 *  ellipse's quarter (2) ran across on the slant from the band and cut the coin pocket's corner (Kobina, 27 Nov); the
 *  references' fall straight from the band and turn late into the seam */
export const SCOOP_ROUND = 2.8;
/** a waistband's over end at the fly (m, an adult's; Kobina's drawing, 26 Nov): a tab's reach past the fly's fold and
 *  its end's point (its corners that much further in than its tip), the under end's reach past the fold under it, and
 *  the button in from the over end's tip */
export const BAND_END = { tab: 0.035, point: 0.012, under: 0.03, button: 0.015 };
/** a French front's first button under its neckline's front (m, an adult's; the camp's, at its V's point) */
export const CAMP_FIRST = 0.012;
/** the trims (m, at any size; the reference models' on the drive, 25 Nov): a round cord's radius (a hoodie's 5 mm cord,
 *  a pair of shorts' 4 mm), an eyelet's outer and inner radius and height, an aglet's radius over its cord's and its
 *  length, a jeans rivet's head (radius, height); a zip's chain (its width, a tooth's length along it, its height, one
 *  tooth every `pitch` either side), its tape's width, its slider (across at the top and at the foot, along, high), its
 *  pull (across, long, thick) and its bottom stop (across, along, high); an invisible zip's slider and pull */
export const TRIM = {
  cord: { neck: 0.0025, waist: 0.002 }, eyelet: [0.0048, 0.0024, 0.0014], aglet: [0.0007, 0.022], rivet: [0.0045, 0.0021],
  chain: { width: 0.0058, tooth: 0.0022, high: 0.0021, pitch: 0.0032 }, tape: 0.017,
  slider: [0.011, 0.0075, 0.014, 0.0045], pull: [0.0085, 0.024, 0.0015], stop: [0.009, 0.011, 0.0035],
  hidden: { slider: [0.006, 0.0045, 0.009, 0.003], pull: [0.0055, 0.014, 0.0012] },
} as const;
/** the shirt collars (m, an adult's; Kobina, 25 Nov: "why is there only one collar type", "the way collars join the
 *  placket is shit"). The trade's measures (docs/adam/bespoke/part-specs.md, Proper Cloth's and Eton's): the
 *  stand's height at the front and at the back; the tie space between the leaves at the stand's top; the point's length
 *  along its leading edge and the spread between the two tips; how round the tips are (a club's); how far the leaf
 *  stands off the stand where it rolls over; the stand's top off the neck's skin; how far the leaf reaches past the
 *  neckline at the back (it covers the stand's seam) and at the side of the neck; whether the stand's ends lap one over
 *  the other at the placket (a shirt's: its ends at the placket's edges, its own button at the middle) or meet (a
 *  polo's knit collar). A collar with no point is a band (a mandarin's). The polo's and the mandarin's stands stand 1 cm
 *  off the neck (ADR-0040: closer, they were strained past the gate on the other necks of their bands). `stiff`: a
 *  dress shirt's, interlined (Kobina, 26 Nov: "point collars are very stiff and don't fall or drape, just sit firm"):
 *  its leaf flat from the stand's top to its edge, not laid over the chest as a polo's knit collar falls */
export interface CollarSpec {
  stand: [number, number]; tie: number; point: number; spread: number; round: number; roll: number; hug: number;
  below: number; side: number; lap: boolean; stiff: boolean; title: string;
}
export const COLLARS: Record<string, CollarSpec> = {
  // (a dress shirt's, the trade's (Proper Cloth's, Charles Tyrwhitt's, Eton's): its band 3 cm at the button and 3.8 at
  // the back; the leaves 1 to 1.2 cm apart where they leave the band; the points 6.8 to 7.2 cm along their leading
  // edge, a club's shorter and round. The spread by the leading edge's lean from the plumb, as worn: a point's 40°, a
  // semi-spread's 48°, a spread's 58°, a cutaway's 70° (its tips by the side of the neck: the trade's widths, measured
  // round the chest, laid straight across here put a spread's points level, folded over the shoulders); the leaf
  // 0.8 cm past the band's seam at the back, close round the band)
  point: { title: 'Point', stand: [0.03, 0.038], tie: 0.012, point: 0.072, spread: 0.105, round: 0, roll: 0.002, hug: 0.005, below: 0.008, side: 0.008, lap: true, stiff: true },
  semiSpread: { title: 'Semi-spread', stand: [0.03, 0.038], tie: 0.01, point: 0.07, spread: 0.114, round: 0, roll: 0.002, hug: 0.005, below: 0.008, side: 0.008, lap: true, stiff: true },
  spread: { title: 'Spread', stand: [0.03, 0.038], tie: 0.01, point: 0.068, spread: 0.125, round: 0, roll: 0.002, hug: 0.005, below: 0.008, side: 0.008, lap: true, stiff: true },
  cutaway: { title: 'Cutaway', stand: [0.032, 0.04], tie: 0.008, point: 0.07, spread: 0.14, round: 0, roll: 0.002, hug: 0.005, below: 0.008, side: 0.009, lap: true, stiff: true },
  club: { title: 'Club (round)', stand: [0.03, 0.037], tie: 0.012, point: 0.062, spread: 0.1, round: 0.75, roll: 0.002, hug: 0.005, below: 0.008, side: 0.008, lap: true, stiff: true },
  // (a button-down's is unlined, and rolls over its band: soft)
  buttonDown: { title: 'Button-down', stand: [0.03, 0.037], tie: 0.012, point: 0.08, spread: 0.11, round: 0, roll: 0.006, hug: 0.005, below: 0.008, side: 0.014, lap: true, stiff: false },
  // (the polo the reference polo's, Kobina's (25 Nov: "copy the collar from this"), measured on it at a 41 cm neck: its
  // stand 2.4 cm at the front and 3.9 at the back, its leaves 5 cm apart where they leave the stand, their tips 10 cm
  // apart and 5.5 cm down, the leaf 0.7 cm past the neckline at the back and 1.2 cm out from it at the side; a knit, soft)
  polo: { title: 'Polo', stand: [0.024, 0.039], tie: 0.05, point: 0.055, spread: 0.1, round: 0, roll: 0.003, hug: 0.008, below: 0.007, side: 0.012, lap: true, stiff: false },
  mandarin: { title: 'Band (mandarin)', stand: [0.03, 0.034], tie: 0, point: 0, spread: 0, round: 0, roll: 0, hug: 0.01, below: 0, side: 0, lap: true, stiff: true },
};
/** a cuff's height (m, an adult's): its part's, or its style's (a shirt's barrel cuff, a rib's) */
export function cuffHeight(part: RecipePart): number { return Number(part.height) || (part.style === 'rib' ? PART_SIZE.ribCuff : PART_SIZE.cuff); }
/** a collar's measures with its part's own settings over its style's (Make's sliders and handles: `stand`, `standBack`,
 *  `point`, `spread`, `tie`, `round`, `roll`, m) */
export function collarOf(part: RecipePart): CollarSpec {
  const st = String(part.style ?? 'point'), base = COLLARS[st === 'shirt' ? 'point' : st] ?? COLLARS.point;
  const num = (k: string, d: number) => (typeof part[k] === 'number' && Number.isFinite(part[k] as number) ? (part[k] as number) : d);
  return { ...base, stand: [num('stand', base.stand[0]), num('standBack', base.stand[1])], point: num('point', base.point), spread: num('spread', base.spread), tie: num('tie', base.tie), round: num('round', base.round), roll: num('roll', base.roll) };
}
/** an open collar (Kobina, 26 Nov: "sometimes collars are open", the reference a dress shirt with its top button undone,
 *  measured on it): its stand's ends parted and down on the neck's base, the over front's `over` past the middle on its
 *  own side, the under front's `under` on its own (its button showing), both `drop` under the neckline closed; the front
 *  a V from them to the first button done up, `above` it, on the line the over front's edge has closed (the V 3.6 cm
 *  across at its top, 5 deep); a shirt's first button done up `first` under the closed neckline (the reference's 5 cm;
 *  Kobina, 26 Nov: "yes do that", over the trade's 7.3 under the band, SHIRT_FIRST, which opened the V wider and deeper
 *  than the reference's), its row of buttons from there; the points `spread` further apart, fallen open (the
 *  reference's 17 cm, a closed point collar's 10.5) (m, an adult's) */
export const OPEN_NECK = { over: 0.016, under: 0.02, drop: 0.015, above: 0.006, first: 0.05, spread: 0.06 };
/** a shirt's first button under its band done up (m, an adult's: the trade's) */
export const SHIRT_FIRST = 0.073;
/** the front that laps over: the wearer's left (+x) on a man's and a unisex garment, the right (−1) on a woman's */
export const lapSignOf = (line?: string) => (line === 'women' ? -1 : 1);
/** a placket's width (m, an adult's): its part's, or a polo's 2.8 cm and a shirt's 3.2 */
export function placketWidth(parts: RecipePart[]): number {
  const p = parts.find((x) => x.kind === 'placket');
  return p ? Number(p.width) || (p.length === 'short' ? 0.028 : 0.032) : 0.032;
}
/** a collar worn open (its part's `open`): its stand's ends' and the V's point's x (signed: +x the wearer's left), the
 *  ends' drop and the V's depth under the closed neckline's front (m, an adult's); null when it is closed or cannot open
 *  (a zipped top's band, a camp collar's or a blouse's, already open) */
export function openNeck(parts: RecipePart[] | undefined, line?: string): { over: number; under: number; vx: number; drop: number; depth: number } | null {
  const c = parts?.find((x) => x.kind === 'collar');
  if (!parts || !c || c.open !== true || parts.some((x) => x.kind === 'zip')) return null;
  const st = String(c.style ?? 'point'), C = COLLARS[st === 'shirt' ? 'point' : st];
  if (!C || !C.lap) return null;
  const ls = lapSignOf(line), w = placketWidth(parts), pl = parts.find((x) => x.kind === 'placket');
  // (to the first button done up: a shirt's first under the band; a polo's last, its others undone, as a polo is worn)
  const depth = pl?.length === 'short' ? (Number(pl.drop) || 0.14) - 0.024 - OPEN_NECK.above : OPEN_NECK.first - OPEN_NECK.above;
  return { over: ls * OPEN_NECK.over, under: -ls * OPEN_NECK.under, vx: -ls * (w / 2), drop: OPEN_NECK.drop, depth };
}
/** a collar's and a band's cloth: two plies and an interlining (m) */
export const COLLAR_THICK = 0.0022;
/** the finest a part is made at (m, an adult's): a collar's point, a placket's edge drawn at the level's 2.2 cm were
 *  cardboard. A level coarser than 2.5× this makes them at 40 % of its own */
export const PART_STEP = 0.008;
/** the parts made here (a block's other parts, a skirt's zip, a bra's hook, are its look's or not made yet) */
export const PART_KINDS = ['placket', 'collar', 'cuffs', 'pocket', 'waistband', 'beltLoops', 'snaps', 'fly', 'drawstring', 'pockets', 'zip', 'hood', 'hemBand', 'neckBand', 'armBands', 'epaulettes', 'turnups', 'belt', 'tape', 'hemBinding'] as const;
/** a hi-vis top's retro-reflective tape (the `tape` part; m, an adult's): its width, each band's foot over the hem, how
 *  far in from the strap's middle a brace's foot is (its share of the strap's x), and how thick it is (a glass-bead tape
 *  sewn on is half a millimetre). Measured on Kobina's vest model ("High visibilty vest 1", Issa, Sketchfab, CC BY 4.0;
 *  .cache/sources/sketchfab-garments/high_visibilty_vest_1): its tape 5.2 cm wide, its bands' feet 8.8 and 23.2 cm over
 *  the hem front and back, its braces straight up the front and down the back, 11.8 cm from the middle at the chest
 *  and 13.6 at the shoulder (EN ISO 20471's class 2 layout, the tape 5 cm) */
export const TAPE = { width: 0.052, bands: [0.088, 0.232], braceFoot: 0.87, thick: 0.0005 };
/** a chest pocket's settings that make it a uniform's (parts.ts uniformPocket; the Ghana police shirts', 28 Nov 2026) */
export const UNIFORM_POCKET = ['size', 'x', 'top', 'at', 'above', 'tilt', 'bellows', 'pleat', 'zip', 'flap', 'flapSize', 'flapX', 'button', 'metal'] as const;
/** a uniform's (m, an adult's; the Ghana police uniform's, measured on its Blender mannequin): an epaulette's length from
 *  the shoulder's seam toward the collar (no further than the neck's side: the mannequin's shoulders are broader, and at
 *  11 cm on Adam's man its inner end was inside the neckline, run to the back of it, a pointed tab on the upper
 *  back (Kobina, 28 Nov: "dire mistakes")), its width and its point; a short sleeve's turn-up and the GD's strap over it (its height; `strapRun` where it runs round the arm,
 *  along the turn-up from the arm's outer side toward the front: its start behind it, its end in front, its point's
 *  length and its button's middle in from its tip, and the button's radius: shirt_parts.py SLEEVE_STRAP); a belt's
 *  webbing (its width, its top under the waist's, its lift off the cloth and its thickness), its buckle's medallion (its
 *  radius) and bar frames (accessories.py's: their width and height, their opening's, their thickness and their middle
 *  round the belt from the buckle's, and the turn that takes their outer bar in under the webbing); a buttoned belt tab's width at its top
 *  and at its widest, its length down from the waist's top and its point (trouser_parts.py belt_tabs: 2.2, 3.4, 8, 1.3) */
export const UNIFORM = {
  epaulette: [0.11, 0.052, 0.016], turnup: 0.063, strap: 0.048, strapRun: [-0.024, 0.05, 0.0165, 0.028, 0.008],
  belt: { width: 0.04, top: 0.004, lift: 0.0062, thick: 0.003 }, medallion: 0.028,
  frame: { w: 0.022, h: 0.058, openW: 0.01, openH: 0.046, thick: 0.0034, at: 0.042, chamfer: 0.0006, turn: 0.233 },
  tab: [0.022, 0.034, 0.08, 0.013],
  /** the reference's armpit out from the middle (its mannequin's, at the pockets' share of the chest), and its torso
   *  from the armpit down to the crotch (0.526 m: a chest pocket's height and its place down the chest by the wearer's
   *  own over it, Adam's man's 0.458; the pocket at the mannequin's 16.9 cm came down to his belt) */
  armpitX: 0.176, torso: 0.526,
} as const;
/** each part's own settings, for the Make section: a collar's style, a placket's length, the pockets' styles */
export const COLLAR_STYLES = ['point', 'semiSpread', 'spread', 'cutaway', 'club', 'buttonDown', 'polo', 'mandarin', 'camp', 'blouse'] as const;
export const FRONT_POCKETS = ['slant', 'jeans', 'side'] as const;
/** a cuff's styles (a shirt's, buttoned; a rib's, a hoodie's or a jacket's), a top's pocket's (a chest pocket, a
 *  hoodie's kangaroo pocket on the belly), a zip's lengths (ADR-0040) */
export const CUFF_STYLES = ['shirt', 'rib'] as const;
export const POCKET_STYLES = ['chest', 'kangaroo'] as const;
export const ZIP_LENGTHS = ['full', 'half'] as const;
/** the first UV island a part takes (the garment's own are 0–3; mesh.ts sets islands 3 m apart in u) */
const PART_ISLAND = 6;

/** a part made: its finished slab (or a rigid piece's triangles), the rigid group it is, and its triangles' material
 *  (PART_MATERIALS), or each triangle's (`mats`: a rigid piece in two finishes, moved as one); `plain`, a soft piece with
 *  no cloth's detail on it (a zip's teeth) */
export interface Piece { built: Built; rigid?: string; mat: number; mats?: number[]; plain?: boolean; name?: string; edge?: V3[]; stitch?: number }
/** the pieces, and the lines cut into the cloth (Built's `cuts`) */
export type Pieces = Piece[] & { cuts?: NonNullable<Built['cuts']> };
export interface PartsInput {
  body: Body; band: AgeBand; block: string; params: Record<string, string | number>; parts: RecipePart[];
  /** the garment's level as finished, its spacing */
  built: Built; h: number;
  /** its line: which front laps over the other (the men's left over right, the women's right over left) */
  line?: string;
  /** given, the parts' handles for the picture are put in it (handles.ts: a collar's tips and stand, a placket's, a cuff's) */
  handles?: MakeHandle[];
  /** how far the level's spacing was grown from its own to fit its budget (make.ts makeLevels' scale; 1 as it is): the
   *  parts' own fine steps grown with it */
  grown?: number;
  /** the level made (make.ts LEVELS: 0 the editor's, 1 the street's close one) */
  level?: number;
}
/** the ranges Make offers a part's lengths in, m (its sliders and its handles in the picture) */
export const PART_RANGES = {
  collar: { stand: [0.015, 0.045], standBack: [0.02, 0.055], point: [0.04, 0.12], spread: [0.05, 0.2], tie: [0, 0.03], roll: [0, 0.015] },
  placket: { width: [0.02, 0.045], drop: [0.08, 0.24], gap: [0.06, 0.12] },
  cuffs: { height: [0.03, 0.12] },
} as const;
/** the materials a garment with parts has, by a piece's `mat`: its cloth; its buttons (rigid, drawn as made: W6's
 *  `_rigid`); its metal hardware (a jeans rivet, an eyelet, an aglet, a zip's slider, pull and stop: rigid, drawn as
 *  metal); a zip's teeth (metal, bent with the cloth); satin metal, rigid (a buckle's crest, frosted on its polished
 *  medallion as the badge's own face is stippled: the same shine all over, it hardly showed). make.ts lists the ones a
 *  garment uses */
export const PART_MATERIALS = ['main', 'button_rigid', 'metal_rigid', 'metal', 'metal_satin_rigid'] as const;
/** the parts in a look of their own (recipe.ts RecipePart: a tint, a fabric or both), in the recipe's order: each one's
 *  cloth its own material after PART_MATERIALS (`cloth.<slot>`), its tint slot named by its kind (a second of a kind
 *  numbered: `pockets.2`) */
export function partLooks(parts: RecipePart[] = []): { part: RecipePart; slot: string }[] {
  const out: { part: RecipePart; slot: string }[] = [], seen = new Map<string, number>();
  for (const p of parts) {
    if (!p.tint && !p.fabric) continue;
    const n = (seen.get(p.kind) ?? 0) + 1;
    seen.set(p.kind, n);
    out.push({ part: p, slot: n > 1 ? `${p.kind}.${n}` : p.kind });
  }
  return out;
}
export const BUTTON_COLOUR: [number, number, number] = [0.16, 0.14, 0.12];
/** a garment's metal (Kobina, 25 Nov: the reference jeans' copper rivets, the hoodie's nickel slider): copper on
 *  denim, gunmetal on a dark cloth, nickel on a pale one */
export function metalTone(c: [number, number, number], fabric = ''): [number, number, number] {
  if (/denim|denmin/i.test(fabric)) return [0.7, 0.46, 0.25];
  const luma = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  return luma < 0.12 ? [0.3, 0.3, 0.31] : [0.74, 0.74, 0.72];
}
/** a button's colour from its garment's (Kobina, 25 Nov: the buttons were all one near-black): a pale cloth's are
 *  off-white like a shirt's, a darker one's its own colour a shade deeper, as a polo's or a jacket's are dyed to match */
export function buttonTone(c: [number, number, number]): [number, number, number] {
  const luma = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  if (luma > 0.55) return c.map((x, i) => x * 0.25 + [0.93, 0.92, 0.88][i] * 0.75) as [number, number, number];
  return c.map((x) => Math.min(1, x * 0.78 + 0.015)) as [number, number, number];
}

// ---- the garment's outer surface as the parts see it

class Surface {
  private P: Float32Array;
  private T: Uint32Array;
  private cells = new Map<string, number[]>();
  readonly third = new Map<string, number>();
  private static CELL = 0.03;
  /** its box (a ray is walked through the cells inside it), and each triangle's last ray (tested once a ray) */
  private lo: V3 = [Infinity, Infinity, Infinity];
  private hi: V3 = [-Infinity, -Infinity, -Infinity];
  private seen: Int32Array;
  private rays = 0;
  constructor(b: Built) {
    this.P = b.pos;
    this.T = b.tri.subarray(0, 3 * b.outer.triangles);
    this.seen = new Int32Array(this.T.length / 3);
    const C = Surface.CELL;
    for (let t = 0; t < this.T.length / 3; t++) {
      const vs = [0, 1, 2].map((k) => this.at(this.T[3 * t + k]));
      for (const v of vs) for (let c = 0; c < 3; c++) { this.lo[c] = Math.min(this.lo[c], v[c]); this.hi[c] = Math.max(this.hi[c], v[c]); }
      const lo = [0, 1, 2].map((c) => Math.floor(Math.min(...vs.map((v) => v[c])) / C)), hi = [0, 1, 2].map((c) => Math.floor(Math.max(...vs.map((v) => v[c])) / C));
      for (let x = lo[0]; x <= hi[0]; x++) for (let y = lo[1]; y <= hi[1]; y++) for (let z = lo[2]; z <= hi[2]; z++) {
        const k = `${x},${y},${z}`;
        (this.cells.get(k) ?? this.cells.set(k, []).get(k)!).push(t);
      }
      for (let k = 0; k < 3; k++) this.third.set(`${this.T[3 * t + k]},${this.T[3 * t + (k + 1) % 3]}`, this.T[3 * t + (k + 2) % 3]);
    }
  }
  at(v: number): V3 { return [this.P[3 * v], this.P[3 * v + 1], this.P[3 * v + 2]]; }
  private normalOf(t: number): V3 {
    const a = this.at(this.T[3 * t]), b = this.at(this.T[3 * t + 1]), c = this.at(this.T[3 * t + 2]);
    return unit(cross(sub(b, a), sub(c, a)));
  }
  /** the nearest point of the surface to p, and the outward normal there */
  closest(p: V3, reach = 0.15): { p: V3; n: V3 } {
    const C = Surface.CELL, c = p.map((x) => Math.floor(x / C));
    let best: V3 | null = null, bt = -1, bd = Infinity;
    for (let r = 0; r <= Math.ceil(reach / C); r++) {
      if (best && bd < ((r - 1) * C) ** 2) break;
      for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) for (let k = -r; k <= r; k++) {
        if (Math.max(Math.abs(i), Math.abs(j), Math.abs(k)) !== r) continue;
        for (const t of this.cells.get(`${c[0] + i},${c[1] + j},${c[2] + k}`) ?? []) {
          const q = closestOnTri(p, this.at(this.T[3 * t]), this.at(this.T[3 * t + 1]), this.at(this.T[3 * t + 2])), d = dot(sub(q, p), sub(q, p));
          if (d < bd) { bd = d; best = q; bt = t; }
        }
      }
    }
    if (!best) throw new Error(`parts: no cloth within ${reach} m of ${p.map((x) => x.toFixed(3))}`);
    return { p: best, n: this.normalOf(bt) };
  }
  /** the surface's vertices and edges in the cells within r of p (each once) */
  near(p: V3, r: number): { verts: V3[]; edges: [V3, V3][] } {
    const C = Surface.CELL, c = p.map((x) => Math.floor(x / C)), R = Math.ceil(r / C), vs = new Set<number>(), es = new Set<string>();
    const verts: V3[] = [], edges: [V3, V3][] = [];
    for (let i = -R; i <= R; i++) for (let j = -R; j <= R; j++) for (let k = -R; k <= R; k++) {
      for (const t of this.cells.get(`${c[0] + i},${c[1] + j},${c[2] + k}`) ?? []) for (let e = 0; e < 3; e++) {
        const a = this.T[3 * t + e], b = this.T[3 * t + ((e + 1) % 3)], key = a < b ? `${a},${b}` : `${b},${a}`;
        if (!vs.has(a)) { vs.add(a); verts.push(this.at(a)); }
        if (!es.has(key)) { es.add(key); edges.push([this.at(a), this.at(b)]); }
      }
    }
    return { verts, edges };
  }
  /** the first point where the ray o + s·d (s > 0) meets the surface, and the normal there; null if it misses. Walked
   *  cell by cell through the grid from where it enters the surface's box, each triangle tested once, until the nearest
   *  hit is inside the cells walked (every triangle was tested, 3 % of a make's rays' time a triangle, and a cuff's fit
   *  of its sleeve's girth took half a second) */
  ray(o: V3, d: V3): { p: V3; n: V3 } | null {
    const C = Surface.CELL, P = this.P, T = this.T, lo = this.lo, hi = this.hi;
    let t0 = 0, t1 = Infinity;
    for (let c = 0; c < 3; c++) {
      if (Math.abs(d[c]) < 1e-12) { if (o[c] < lo[c] || o[c] > hi[c]) return null; continue; }
      let a = (lo[c] - o[c]) / d[c], b = (hi[c] - o[c]) / d[c];
      if (a > b) { const x = a; a = b; b = x; }
      if (a > t0) t0 = a;
      if (b < t1) t1 = b;
    }
    if (t0 > t1) return null;
    const stamp = ++this.rays, cell = [0, 0, 0], step = [0, 0, 0], next = [0, 0, 0], delta = [0, 0, 0];
    for (let c = 0; c < 3; c++) {
      const x = o[c] + d[c] * t0;
      cell[c] = Math.floor(x / C);
      step[c] = d[c] > 0 ? 1 : d[c] < 0 ? -1 : 0;
      next[c] = step[c] === 0 ? Infinity : t0 + ((cell[c] + (step[c] > 0 ? 1 : 0)) * C - x) / d[c];
      delta[c] = step[c] === 0 ? Infinity : C / Math.abs(d[c]);
    }
    const [dx, dy, dz] = d, [ox, oy, oz] = o;
    let bs = Infinity, bt = -1;
    for (let guard = 0; guard < 100000; guard++) {
      for (const t of this.cells.get(`${cell[0]},${cell[1]},${cell[2]}`) ?? []) {
        if (this.seen[t] === stamp) continue;
        this.seen[t] = stamp;
        const ia = 3 * T[3 * t], ib = 3 * T[3 * t + 1], ic = 3 * T[3 * t + 2];
        const ax = P[ia], ay = P[ia + 1], az = P[ia + 2];
        const e1x = P[ib] - ax, e1y = P[ib + 1] - ay, e1z = P[ib + 2] - az, e2x = P[ic] - ax, e2y = P[ic + 1] - ay, e2z = P[ic + 2] - az;
        const px = dy * e2z - dz * e2y, py = dz * e2x - dx * e2z, pz = dx * e2y - dy * e2x, det = e1x * px + e1y * py + e1z * pz;
        if (Math.abs(det) < 1e-12) continue;
        const tx = ox - ax, ty = oy - ay, tz = oz - az, u = (tx * px + ty * py + tz * pz) / det;
        if (u < 0 || u > 1) continue;
        const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x, v = (dx * qx + dy * qy + dz * qz) / det;
        if (v < 0 || u + v > 1) continue;
        const sv = (e2x * qx + e2y * qy + e2z * qz) / det;
        if (sv > 1e-6 && (sv < bs || (sv === bs && t < bt))) { bs = sv; bt = t; }
      }
      const out = Math.min(next[0], next[1], next[2]);
      if (bs <= out || out > t1) break;
      const k = next[0] === out ? 0 : next[1] === out ? 1 : 2;
      cell[k] += step[k];
      next[k] += delta[k];
    }
    return bt < 0 ? null : { p: add(o, mul(d, bs)), n: this.normalOf(bt) };
  }
  /** an opening's loop: its points and, from each, the way into the cloth (as mesh.ts's rim finds it) */
  loop(ids: number[]): { p: V3[]; into: V3[] } {
    const n = ids.length;
    const into = ids.map((v, i) => {
      let d: V3 = [0, 0, 0];
      for (const w of [ids[(i + 1) % n], ids[(i - 1 + n) % n]]) {
        const x = this.third.get(`${v},${w}`) ?? this.third.get(`${w},${v}`);
        if (x === undefined) continue;
        const e = unit(sub(this.at(w), this.at(v))), f = sub(this.at(x), this.at(v));
        d = add(d, unit(sub(f, mul(e, dot(f, e)))));
      }
      return unit(d);
    });
    return { p: ids.map((v) => this.at(v)), into };
  }
  /** from p along the surface, `n` steps of `step` the way `dir` (each step straight on from the last, put back on the
   *  surface); the n + 1 points */
  march(p: V3, dir: V3, step: number, n: number): V3[] {
    const out = [p];
    let d = dir;
    for (let k = 0; k < n; k++) {
      const q = this.closest(add(out[k], mul(d, step))).p;
      const m = sub(q, out[k]);
      if (len(m) > 1e-6) d = unit(m);
      out.push(q);
    }
    return out;
  }
}

/** the nearest point of the triangle abc to p (Ericson's, Real-Time Collision Detection 5.1.5) */
function closestOnTri(p: V3, a: V3, b: V3, c: V3): V3 {
  const ab = sub(b, a), ac = sub(c, a), ap = sub(p, a);
  const d1 = dot(ab, ap), d2 = dot(ac, ap);
  if (d1 <= 0 && d2 <= 0) return a;
  const bp = sub(p, b), d3 = dot(ab, bp), d4 = dot(ac, bp);
  if (d3 >= 0 && d4 <= d3) return b;
  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) return add(a, mul(ab, d1 / (d1 - d3)));
  const cp = sub(p, c), d5 = dot(ab, cp), d6 = dot(ac, cp);
  if (d6 >= 0 && d5 <= d6) return c;
  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) return add(a, mul(ac, d2 / (d2 - d6)));
  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) return add(b, mul(sub(c, b), (d4 - d3) / (d4 - d3 + (d5 - d6))));
  const den = 1 / (va + vb + vc);
  return add(a, add(mul(ab, vb * den), mul(ac, vc * den)));
}

// ---- a soft part's slab

/** a grid of points (rows of the same length) made a slab: `ring`, each row a closed loop (a band round a tube);
 *  otherwise an open sheet whose outline is its one opening. `zone`, the skin regions it is kept out of (all of them
 *  if not given) */
function slab(body: Body, grid: V3[][], ring: boolean, island: number, thick = PART_THICK, zone: Set<number> | null = null): Built {
  const S = new Sheet();
  const ids = grid.map((row) => row.map((p) => S.add(p, false, zone)));
  const K = ids.length - 1, J = ids[0].length - 1;
  if (ring) {
    S.panel('part', ids.map((r) => [...r, r[0]]), 0, island);
    S.opening('part', ids[0]);
    S.opening('part', [...ids[K]].reverse());
  } else {
    S.panel('part', ids, 0, island);
    const outline = [...ids[0], ...ids.slice(1, K).map((r) => r[J]), ...[...ids[K]].reverse(), ...ids.slice(1, K).reverse().map((r) => r[0])];
    S.opening('part', outline);
  }
  // (no smoothing and no push-out but out of the skin: it lies where it was put, over the cloth)
  return finish(S, body, { clear: 0, thick, inner: true, rim: 1, facing: 0, relax: 0, faces: false });
}

/** a slab made from its outer surface as triangles (a sheet remesh reduced, reduce.ts), as `slab`'s finish makes a
 *  grid's: its inner surface `thick` in under it along the outer's normals, turned the other way, and each opening's
 *  edge closed by a strip between the two, its UVs its edge's own run 3 mm on. `uv` is two a triangle corner; the
 *  openings are its edges with one triangle, each loop as its triangles wind */
export function slabOfTris(P: V3[], tri: ArrayLike<number>, uv: ArrayLike<number>, thick = PART_THICK): Built {
  const n = P.length, nT = tri.length / 3, N: V3[] = P.map(() => [0, 0, 0]);
  let area = 0;
  for (let i = 0; i < nT; i++) {
    const a = tri[3 * i], b = tri[3 * i + 1], c = tri[3 * i + 2], cr = cross(sub(P[b], P[a]), sub(P[c], P[a]));
    area += len(cr) / 2;
    for (const v of [a, b, c]) N[v] = add(N[v], cr);
  }
  const pos = new Float32Array(6 * n);
  P.forEach((p, v) => { const q = sub(p, mul(unit(N[v]), thick)); pos.set(p, 3 * v); pos.set(q, 3 * (n + v)); });
  const T: number[] = Array.from(tri), U: number[] = Array.from(uv);
  for (let i = 0; i < nT; i++) {
    const a = tri[3 * i], b = tri[3 * i + 1], c = tri[3 * i + 2];
    T.push(n + a, n + c, n + b);
    U.push(uv[6 * i], uv[6 * i + 1], uv[6 * i + 4], uv[6 * i + 5], uv[6 * i + 2], uv[6 * i + 3]);
  }
  // (its edges with one triangle, each as that triangle runs it, with its corners' UVs)
  const count = new Map<number, number>(), key = (a: number, b: number) => (a < b ? a * n + b : b * n + a);
  for (let i = 0; i < 3 * nT; i++) { const k = key(tri[i], tri[i - (i % 3) + ((i % 3) + 1) % 3]); count.set(k, (count.get(k) ?? 0) + 1); }
  const next = new Map<number, number>();
  for (let i = 0; i < 3 * nT; i++) {
    const j = i - (i % 3) + ((i % 3) + 1) % 3, a = tri[i], b = tri[j];
    if (count.get(key(a, b)) !== 1) continue;
    next.set(a, b);
    const ua = [uv[2 * i], uv[2 * i + 1]], ub = [uv[2 * j], uv[2 * j + 1]];
    T.push(b, a, n + a, b, n + a, n + b);
    U.push(ub[0], ub[1], ua[0], ua[1], ua[0], ua[1] + 0.003, ub[0], ub[1], ua[0], ua[1] + 0.003, ub[0], ub[1] + 0.003);
  }
  const openings: Built['openings'] = [], seen = new Set<number>();
  for (const v0 of next.keys()) {
    if (seen.has(v0)) continue;
    const loop: number[] = [];
    for (let v: number | undefined = v0; v !== undefined && !seen.has(v); v = next.get(v)) { seen.add(v); loop.push(v); }
    openings.push({ name: 'part', loop });
  }
  return { pos, tri: Uint32Array.from(T), uv: Float32Array.from(U), openings, outer: { triangles: nT, area }, pushed: { max: 0, p90: 0 } };
}

/** a snap's cap (a bodysuit's snap crotch, P6.1): a press stud, not sewn through, so no holes: a dome of `r` over its
 *  rounded rim, its back flat on the plane through c square to n. Closed, a rigid group's piece (made as a sewn-through
 *  button, each snap's four pits left 32 edges open, and P6's check wants every mesh closed) */
function snapCap(c: V3, n: V3, r: number, thick = BUTTON_THICK): Built {
  return lathe(c, n, [[0, thick], [0.5 * r, 0.94 * thick], [0.82 * r, 0.72 * thick], [r, 0.38 * thick], [0.9 * r, 0], [0, 0]], 12);
}

/** a sewn-through button (Kobina, 25 Nov: "a dark decagon"): a disc of `r` on the plane through c square to n, its
 *  rim rounded and standing over a dished middle, its four holes pits in the dish (a shirt's 18 ligne is 11.4 mm across
 *  and 2 mm thick, its holes 1.6 mm, about 3 mm apart: part-specs.md). Closed and manifold, wound outward as `lathe`'s
 *  solids are, a rigid group's piece: each pit is cut into the dish, which runs to the pit's mouth (a pit stood open
 *  over the dish once, tied to it by a hidden triangle, and left each button 32 edges open and one shared by four).
 *  196 triangles, as the open one was: a level's parts count in its budget (make.ts makeLevels), so a button of more
 *  made the cloth of a garment over its budget sparser (with 224, a child's polo 11,960 → 9,460 and its strain 1.7 →
 *  3.0 %). Closed with no hole through, 196 triangles are 100 corners: the back and the dish have no middle of their
 *  own, and a pit narrows to three corners and its floor */
function button(c: V3, n: V3, r: number, thick = BUTTON_THICK): Built {
  // (12 round: at 18, with its rings, a shirt's ten buttons were 3,280 triangles, a third of its parts)
  const N = 12, a = unit(Math.abs(n[1]) < 0.9 ? cross(n, [0, 1, 0]) : cross(n, [1, 0, 0])), b = cross(n, a);
  const pts: number[] = [], tri: number[] = [], flat: [number, number][] = [];
  const P = (x: number, y: number, z: number) => { const q = add(c, add(add(mul(a, x), mul(b, y)), mul(n, z))); pts.push(q[0], q[1], q[2]); flat.push([x, y]); return pts.length / 3 - 1; };
  // (the profile, out from the middle: the dish, the rim's inside, its top, its outside, the back's edge; height × thick)
  const prof: [number, number][] = [[0.6, 0.55], [0.78, 0.85], [0.9, 1], [1, 0.55], [0.86, 0]];
  const ring = (k: number) => Array.from({ length: N }, (_, i) => { const t = (2 * Math.PI * i) / N; return P(prof[k][0] * r * Math.cos(t), prof[k][0] * r * Math.sin(t), prof[k][1] * thick); });
  const rings = prof.map((_, k) => ring(k)), dish = rings[0], last = rings[rings.length - 1];
  for (let k = 0; k + 1 < rings.length; k++) for (let i = 0; i < N; i++) {
    const j = (i + 1) % N, A = rings[k][i], B = rings[k][j], C = rings[k + 1][j], D = rings[k + 1][i];
    tri.push(A, C, B, A, D, C);
  }
  // the back (flat, facing back): a fan from its edge's first corner
  for (let i = 1; i + 1 < N; i++) tri.push(last[0], last[i + 1], last[i]);
  // the four holes, a pit each: its mouth on the dish (a shallow cone, 0.05 of the thickness deeper at the middle than
  // at the rim's inside), its walls down to three corners and its floor (its walls in shade)
  const dishZ = (x: number, y: number) => (0.5 + (0.05 * Math.hypot(x, y)) / (prof[0][0] * r)) * thick;
  const hr = 0.14 * r, hd = 0.27 * r, M = 6, Q = N / 4;
  const holes = [[hd, hd], [-hd, hd], [-hd, -hd], [hd, -hd]].map(([hx, hy]) => {
    const top = Array.from({ length: M }, (_, i) => { const t = (2 * Math.PI * i) / M, x = hx + hr * Math.cos(t), y = hy + hr * Math.sin(t); return P(x, y, dishZ(x, y)); });
    const bot = Array.from({ length: 3 }, (_, k) => { const t = (2 * Math.PI * k) / 3; return P(hx + 0.55 * hr * Math.cos(t), hy + 0.55 * hr * Math.sin(t), 0.12 * thick); });
    const floor = P(hx, hy, 0.1 * thick);
    for (let k = 0; k < 3; k++) {
      const i = 2 * k, B0 = bot[k], B1 = bot[(k + 1) % 3];
      tri.push(top[i], top[i + 1], B0, top[i + 1], top[(i + 2) % M], B1, B0, top[i + 1], B1, B0, B1, floor);
    }
    // (its two corners nearest the button's middle, by their angle round it: `first` the one toward the quarter's start)
    const ang = (v: number) => (Math.atan2(flat[v][1], flat[v][0]) + 2 * Math.PI) % (2 * Math.PI);
    const near = [...top].sort((u, v) => Math.hypot(...flat[u]) - Math.hypot(...flat[v])).slice(0, 2).sort((u, v) => ang(u) - ang(v));
    return { hx, hy, top, first: near[0], last: near[1] };
  });
  // the dish between them: the middle an octagon of the holes' nearest edges, a wedge out to the rim's inside where two
  // holes face each other across a quarter's edge, and round each hole the rest of its quarter
  const mid8 = holes.flatMap((h) => [h.first, h.last]);
  for (let k = 1; k + 1 < mid8.length; k++) tri.push(mid8[0], mid8[k], mid8[k + 1]);
  holes.forEach((h, q) => {
    const nx = holes[(q + 1) % 4], edge = dish[(q * Q + Q) % N];
    tri.push(nx.first, h.last, edge);
    // its quarter, from its nearest edge's last corner back round the rim's inside to its first, and its mouth the long
    // way between them, joined by their angles round the hole, turning one way (clockwise, from `last`)
    const cw = (v: number) => { const t0 = Math.atan2(flat[h.last][1] - h.hy, flat[h.last][0] - h.hx), t = Math.atan2(flat[v][1] - h.hy, flat[v][0] - h.hx); return (((t0 - t) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI); };
    const O = [h.last, ...Array.from({ length: Q + 1 }, (_, i) => dish[(q * Q + Q - i) % N]), h.first];
    const l = h.top.indexOf(h.last), H = Array.from({ length: M }, (_, i) => h.top[(l - i + M) % M]);
    if (H[M - 1] !== h.first) throw new Error('button: a hole\'s nearest edge not as its corners run');
    tri.push(O[1], O[0], H[1]);
    let i = 1, j = 1;
    while (i < O.length - 2 || j < M - 2) {
      if (j === M - 2 || (i < O.length - 2 && cw(O[i + 1]) <= cw(H[j + 1]))) { tri.push(O[i + 1], O[i], H[j]); i++; }
      else { tri.push(O[i], H[j], H[j + 1]); j++; }
    }
    tri.push(O[O.length - 1], O[O.length - 2], H[M - 2]);
  });
  return { pos: new Float32Array(pts), tri: Uint32Array.from(tri), uv: new Float32Array(2 * tri.length).fill(0.001), openings: [], outer: { triangles: tri.length / 3, area: 0 }, pushed: { max: 0, p90: 0 } };
}

// ---- the trims: closed meshes of their own (a cord, an eyelet, a rivet, a zip's teeth, slider, pull and stop)

/** the UV islands' spacing in u (look.ts's ISLAND_U, mesh.ts's) */
const ISLAND_SPACING = 3;

/** a closed mesh of its points and triangles; its corners' UVs `uv`, or none (drawn as made) */
function mesh(pts: V3[], tri: number[], uv?: number[]): Built {
  return { pos: new Float32Array(pts.flat()), tri: Uint32Array.from(tri), uv: uv ? Float32Array.from(uv) : new Float32Array(2 * tri.length).fill(0.001), openings: [], outer: { triangles: tri.length / 3, area: 0 }, pushed: { max: 0, p90: 0 } };
}

/** two unit vectors square to n and each other, a × b = n (a along `hint` as far as it can be) */
function frameOf(n: V3, hint?: V3): [V3, V3] {
  const h = hint && len(sub(hint, mul(n, dot(hint, n)))) > 1e-6 ? sub(hint, mul(n, dot(hint, n))) : Math.abs(n[1]) < 0.9 ? cross([0, 1, 0], n) : cross(n, [1, 0, 0]);
  const a = unit(h);
  return [a, cross(n, a)];
}

/** a solid of revolution about the axis from c along n: its outline's (radius, height) pairs, a closed outline when
 *  its first and last radii are 0 or when it ends where it began (a ring's: its last point the first's corners, not
 *  corners of its own, or the seam stood open, an eyelet's 28 edges); M sides. Wound outward whichever way its outline
 *  runs (an aglet's ran up from its foot, a rivet's down from its top, and the aglet came out inside out) */
export function lathe(c: V3, n: V3, prof: [number, number][], M = 14): Built {
  const [a, b] = frameOf(n), pts: V3[] = [], tri: number[] = [];
  const ring = prof.length > 2 && prof[0][0] > 0 && prof[0][0] === prof[prof.length - 1][0] && prof[0][1] === prof[prof.length - 1][1];
  const rings = prof.map(([r, z], k) => {
    if (ring && k === prof.length - 1) return null;
    if (r <= 0) { pts.push(add(c, mul(n, z))); return Array<number>(M).fill(pts.length - 1); }
    return Array.from({ length: M }, (_, i) => { const t = (2 * Math.PI * i) / M; pts.push(add(c, add(add(mul(a, r * Math.cos(t)), mul(b, r * Math.sin(t))), mul(n, z)))); return pts.length - 1; });
  }).map((R) => R ?? []);
  if (ring) rings[rings.length - 1] = rings[0];
  for (let k = 0; k + 1 < rings.length; k++) for (let i = 0; i < M; i++) {
    const j = (i + 1) % M, A = rings[k][i], Bv = rings[k][j], C = rings[k + 1][j], D = rings[k + 1][i];
    if (A !== Bv && Bv !== C) tri.push(A, C, Bv);
    if (A !== D && C !== D) tri.push(A, D, C);
  }
  // (its volume about c, by the triangles' signed tetrahedra: below 0, it was wound inward)
  let vol = 0;
  for (let t = 0; t < tri.length; t += 3) { const p = sub(pts[tri[t]], c), q = sub(pts[tri[t + 1]], c), s = sub(pts[tri[t + 2]], c); vol += dot(p, cross(q, s)); }
  if (vol < 0) for (let t = 0; t < tri.length; t += 3) [tri[t + 1], tri[t + 2]] = [tri[t + 2], tri[t + 1]];
  return mesh(pts, tri);
}

/** two closed meshes as one (a buckle's medallion and its crest: one rigid piece, moved as one) */
export function merged(a: Built, b: Built): Built {
  const na = a.pos.length / 3, P: V3[] = [];
  for (const B of [a, b]) for (let i = 0; i < B.pos.length; i += 3) P.push([B.pos[i], B.pos[i + 1], B.pos[i + 2]]);
  return mesh(P, [...Array.from(a.tri), ...Array.from(b.tri, (v) => v + na)]);
}

/** a quad's two triangles, wound to face `out` */
function quadTo(pts: V3[], tri: number[], q: V3[], out: V3): void {
  const o = pts.length;
  pts.push(...q);
  const flip = dot(cross(sub(q[1], q[0]), sub(q[2], q[0])), out) < 0;
  tri.push(...(flip ? [o, o + 2, o + 1, o, o + 3, o + 2] : [o, o + 1, o + 2, o, o + 2, o + 3]));
}

/** a flat rectangular ring (a belt buckle's bar frame): `W` by `H` with an opening `w` by `h`, `T` thick, its front's
 *  edges chamfered `ch`; its back's middle at `c`, `ax` across, `ay` up and `az` out of its face. Each face its own
 *  corners, so its edges catch the light as a metal bar's */
export function barFrame(c: V3, ax: V3, ay: V3, az: V3, W: number, H: number, w: number, h: number, T: number, ch: number): Built {
  const pts: V3[] = [], tri: number[] = [];
  const P = (x: number, y: number, z: number) => add(c, add(add(mul(ax, x), mul(ay, y)), mul(az, z)));
  const rect = (a: number, b: number): [number, number][] => [[-a, -b], [a, -b], [a, b], [-a, b]];
  const O = rect(W / 2, H / 2), Oi = rect(W / 2 - ch, H / 2 - ch), I = rect(w / 2, h / 2), Io = rect(w / 2 + ch, h / 2 + ch);
  const side: V3[] = [mul(ay, -1), ax, ay, mul(ax, -1)], T1 = T - ch;
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4, s = side[i], at = (r: [number, number][], k: number, z: number) => P(r[k][0], r[k][1], z);
    quadTo(pts, tri, [at(Oi, i, T), at(Oi, j, T), at(Io, j, T), at(Io, i, T)], az);
    quadTo(pts, tri, [at(O, i, 0), at(O, j, 0), at(I, j, 0), at(I, i, 0)], mul(az, -1));
    quadTo(pts, tri, [at(O, i, 0), at(O, j, 0), at(O, j, T1), at(O, i, T1)], s);
    quadTo(pts, tri, [at(I, i, 0), at(I, j, 0), at(I, j, T1), at(I, i, T1)], mul(s, -1));
    quadTo(pts, tri, [at(O, i, T1), at(O, j, T1), at(Oi, j, T), at(Oi, i, T)], add(s, az));
    quadTo(pts, tri, [at(I, i, T1), at(I, j, T1), at(Io, j, T), at(Io, i, T)], sub(az, s));
  }
  return mesh(pts, tri);
}

/** the Ghana police crest (CREST, its outline) in relief on a buckle's medallion: its face `z1` out from `c` along
 *  `n` and its foot `z0` (under the medallion's dome), `up` its way up and `across` its way right as seen from the
 *  front, its size times `sc`, `lift` up from the middle (accessories.py's: a millimetre). Its face and foot each their
 *  own corners, its sides sharing theirs round each outline */
export function crestRelief(c: V3, n: V3, up: V3, across: V3, z0: number, z1: number, sc: number, lift: number): Built {
  const pts: V3[] = [], tri: number[] = [];
  const at = (x: number, y: number, z: number) => add(c, add(add(mul(across, x * sc), mul(up, (y + lift) * sc)), mul(n, z)));
  const nP = CREST.pts.length;
  for (const z of [z1, z0]) for (const [x, y] of CREST.pts) pts.push(at(x, y, z));
  for (let k = 0; k < CREST.tri.length; k += 3) {
    const [a, b, d] = [CREST.tri[k], CREST.tri[k + 1], CREST.tri[k + 2]];
    tri.push(a, b, d, nP + a, nP + d, nP + b);
  }
  // (each outline's sides: the solid on its left, so out to its right)
  for (const R of CREST.rings) {
    const o = pts.length;
    for (const v of R) pts.push(at(...CREST.pts[v], z1), at(...CREST.pts[v], z0));
    for (let i = 0; i < R.length; i++) {
      const i2 = (i + 1) % R.length, At = o + 2 * i, Ab = At + 1, Bt = o + 2 * i2, Bb = Bt + 1;
      tri.push(At, Ab, Bb, At, Bb, Bt);
    }
  }
  return mesh(pts, tri);
}

/** a rounded bar lofted along its spine: at each of its stations the centre, the way across and the way out, its
 *  width and its height there (a rounded rectangle, from the centre out to `h`); its ends closed (a zip's slider,
 *  pull and stop) */
function loft(st: { c: V3; across: V3; out: V3; w: number; h: number }[], M = 16): Built {
  const pts: V3[] = [], tri: number[] = [], P = 4;
  const rings = st.map(({ c, across, out, w, h }) => Array.from({ length: M }, (_, i) => {
    const t = (2 * Math.PI * (i + 0.5)) / M, ct = Math.cos(t), sn = Math.sin(t);
    const x = (w / 2) * Math.sign(ct) * Math.abs(ct) ** (2 / P), y = (h / 2) * (1 + Math.sign(sn) * Math.abs(sn) ** (2 / P));
    pts.push(add(c, add(mul(across, x), mul(out, y))));
    return pts.length - 1;
  }));
  for (let k = 0; k + 1 < rings.length; k++) for (let i = 0; i < M; i++) {
    const j = (i + 1) % M;
    tri.push(rings[k][i], rings[k][j], rings[k + 1][j], rings[k][i], rings[k + 1][j], rings[k + 1][i]);
  }
  for (const [k, flip] of [[0, true], [rings.length - 1, false]] as const) {
    const m = mul(rings[k].reduce((s, v) => add(s, pts[v]), [0, 0, 0] as V3), 1 / M);
    pts.push(m);
    const cv = pts.length - 1;
    for (let i = 0; i < M; i++) { const j = (i + 1) % M; if (flip) tri.push(cv, rings[k][j], rings[k][i]); else tri.push(cv, rings[k][i], rings[k][j]); }
  }
  return mesh(pts, tri);
}

/** a round cord through the path's points, its radius r(t) (t 0..1 along it), M sides, its ends closed; its UVs in
 *  metres (round it, along it) on its own island */
export function tube(path: V3[], r: (t: number) => number, island: number, M = 10): Built {
  const n = path.length, pts: V3[] = [], tri: number[] = [], uv: number[] = [];
  const along = [0];
  for (let i = 1; i < n; i++) along.push(along[i - 1] + len(sub(path[i], path[i - 1])));
  const L = along[n - 1] || 1, T = path.map((_, i) => unit(sub(path[Math.min(n - 1, i + 1)], path[Math.max(0, i - 1)])));
  // (each ring's frame carried along from the last, so the cord does not twist)
  let a = frameOf(T[0])[0];
  const rad = path.map((_, i) => r(along[i] / L)), rMean = rad.reduce((x, y) => x + y, 0) / n, u0 = ISLAND_SPACING * island;
  const rings = path.map((p, i) => {
    a = unit(sub(a, mul(T[i], dot(a, T[i]))));
    const b = cross(T[i], a);
    return Array.from({ length: M }, (_, k) => { const t = (2 * Math.PI * k) / M; pts.push(add(p, add(mul(a, rad[i] * Math.cos(t)), mul(b, rad[i] * Math.sin(t))))); return pts.length - 1; });
  });
  const U = (k: number) => u0 + (2 * Math.PI * rMean * k) / M;
  for (let i = 0; i + 1 < n; i++) for (let k = 0; k < M; k++) {
    const k1 = (k + 1) % M;
    tri.push(rings[i][k], rings[i + 1][k], rings[i + 1][k1], rings[i][k], rings[i + 1][k1], rings[i][k1]);
    uv.push(U(k), along[i], U(k), along[i + 1], U(k + 1), along[i + 1], U(k), along[i], U(k + 1), along[i + 1], U(k + 1), along[i]);
  }
  for (const [i, flip] of [[0, true], [n - 1, false]] as const) {
    pts.push(path[i]);
    const cv = pts.length - 1;
    for (let k = 0; k < M; k++) {
      const k1 = (k + 1) % M;
      if (flip) tri.push(cv, rings[i][k1], rings[i][k]); else tri.push(cv, rings[i][k], rings[i][k1]);
      uv.push(u0, along[i], U(k), along[i], U(k + 1), along[i]);
    }
  }
  return mesh(pts, tri, uv);
}

/** a smooth path through the points (Catmull-Rom), `n` + 1 points evenly along it */
function smoothPath(pts: V3[], n: number): V3[] {
  const fine: V3[] = [];
  const at = (i: number) => pts[Math.max(0, Math.min(pts.length - 1, i))];
  for (let i = 0; i + 1 < pts.length; i++) for (let k = 0; k < 8; k++) {
    const t = k / 8, p0 = at(i - 1), p1 = at(i), p2 = at(i + 1), p3 = at(i + 2);
    fine.push([0, 1, 2].map((d) => 0.5 * (2 * p1[d] + (p2[d] - p0[d]) * t + (2 * p0[d] - 5 * p1[d] + 4 * p2[d] - p3[d]) * t * t + (3 * p1[d] - p0[d] - 3 * p2[d] + p3[d]) * t * t * t)) as V3);
  }
  fine.push(pts[pts.length - 1]);
  return resample(fine, n);
}

// ---- the parts

/** a closed loop about its middle `c` as a smooth curve by angle (0 the front, + toward the wearer's left), a
 *  Catmull-Rom through its points in angle order: a neckline's points are the level's 2.2 cm apart, and a collar drawn
 *  through them as they are was a polygon */
function loopCurve(L: { p: V3[]; into: V3[] }, c: V3, ex: V3 = [1, 0, 0], ez: V3 = [0, 0, 1]): (a: number) => { p: V3; into: V3 } {
  // (the angle in the plane of ex and ez: a neckline's the ground's, a cuff's square to its forearm)
  const k = L.p.map((p, i) => ({ a: Math.atan2(dot(sub(p, c), ex), dot(sub(p, c), ez)), p, into: L.into[i] })).sort((x, y) => x.a - y.a);
  const n = k.length, TAU = 2 * Math.PI;
  const at = (j: number) => k[((j % n) + n) % n];
  const A = (j: number) => at(j).a + TAU * Math.floor(j / n);
  const cr = (p0: V3, p1: V3, p2: V3, p3: V3, t: number): V3 => [0, 1, 2].map((d) => 0.5 * (2 * p1[d] + (p2[d] - p0[d]) * t + (2 * p0[d] - 5 * p1[d] + 4 * p2[d] - p3[d]) * t * t + (3 * p1[d] - p0[d] - 3 * p2[d] + p3[d]) * t * t * t)) as V3;
  return (a: number) => {
    let x = a;
    while (x < k[0].a) x += TAU;
    while (x >= k[0].a + TAU) x -= TAU;
    let i = 0;
    while (i < n - 1 && A(i + 1) <= x) i++;
    const t = (x - A(i)) / Math.max(1e-9, A(i + 1) - A(i));
    return { p: cr(at(i - 1).p, at(i).p, at(i + 1).p, at(i + 2).p, t), into: unit(add(mul(at(i).into, 1 - t), mul(at(i + 1).into, t))) };
  };
}

/** angles from `a0` running `sweep` radians (either way) at even steps of about `step` along the curve's points */
function evenAngles(N: (a: number) => { p: V3 }, a0: number, sweep: number, step: number): number[] {
  const K = 720, cum = [0];
  let prev = N(a0).p;
  for (let k = 1; k <= K; k++) { const q = N(a0 + (sweep * k) / K).p; cum.push(cum[k - 1] + len(sub(q, prev))); prev = q; }
  const M = Math.max(4, Math.round(cum[K] / step)), out: number[] = [];
  let j = 0;
  for (let m = 0; m <= M; m++) {
    const want = (cum[K] * m) / M;
    while (j < K - 1 && cum[j + 1] < want) j++;
    const f = (want - cum[j]) / Math.max(1e-9, cum[j + 1] - cum[j]);
    out.push(a0 + (sweep * (j + f)) / K);
  }
  return out;
}

/** a polyline resampled to `n` + 1 points evenly along it */
function resample(pts: V3[], n: number): V3[] {
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + len(sub(pts[i], pts[i - 1])));
  const L = cum[cum.length - 1], out: V3[] = [];
  let j = 0;
  for (let m = 0; m <= n; m++) {
    const want = (L * m) / n;
    while (j < pts.length - 2 && cum[j + 1] < want) j++;
    const f = (want - cum[j]) / Math.max(1e-9, cum[j + 1] - cum[j]);
    out.push(add(mul(pts[j], 1 - f), mul(pts[j + 1], f)));
  }
  return out;
}
const pathLen = (pts: V3[]) => pts.reduce((a, q, i) => (i ? a + len(sub(q, pts[i - 1])) : 0), 0);
const lerp = (a: V3, b: V3, t: number): V3 => add(mul(a, 1 - t), mul(b, t));


const smooth01 = (x: number) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };

/** a sleeve gathered into its cuff, in place (Kobina, 25 Nov; the reference jacket's sleeve is full to its cuff and
 *  gathered into it): its end, the cuff's height `H` up from its opening, drawn in round the forearm to the skin and
 *  `ease` round it (the cuff's girth over the wrist's), and above that let out again to its cut over `gather`, quickly
 *  at first (its fullness blousing over the cuff); its inside moved with its outside, and kept off the skin */
function gatherSleeve(B: Body, b: Built, sd: 'L' | 'R', H: number, ease: number, gather: number): void {
  const o = b.openings.find((x) => x.name === `cuff.${sd}`);
  if (!o) return;
  const P = b.pos, at = (v: number): V3 => [P[3 * v], P[3 * v + 1], P[3 * v + 2]];
  const ring = o.loop.map(at), c = mul(ring.reduce((x, q) => add(x, q), [0, 0, 0] as V3), 1 / ring.length);
  const axis = unit(sub(B.lm(`elbow.${sd}`), B.lm(`wrist.${sd}`))), hOf = (q: V3) => dot(sub(q, c), axis);
  const hTop = Math.max(...ring.map(hOf)), reach = hTop + H + gather;
  // (the sleeve's end: from its opening across its triangles, no further up it than the gathering reaches)
  const nb = new Map<number, number[]>();
  for (let t = 0; t < b.tri.length; t += 3) for (let k = 0; k < 3; k++) {
    const u = b.tri[t + k], w = b.tri[t + ((k + 1) % 3)];
    (nb.get(u) ?? nb.set(u, []).get(u)!).push(w);
    (nb.get(w) ?? nb.set(w, []).get(w)!).push(u);
  }
  const seen = new Set<number>(o.loop), stack = [...o.loop];
  while (stack.length) { const v = stack.pop()!; for (const w of nb.get(v) ?? []) if (!seen.has(w) && hOf(at(w)) < reach + 0.01) { seen.add(w); stack.push(w); } }
  const outer = new Set<number>();
  for (let i = 0; i < 3 * b.outer.triangles; i++) outer.add(b.tri[i]);
  const arm = B.regionsOf([`forearm.${sd}`, `hand.${sd}`]), cl = ease / (2 * Math.PI), floor = Math.max(0.003, 0.6 * cl);
  const moved = new Map<number, V3>();
  for (const v of seen) {
    if (!outer.has(v)) continue;
    const q = at(v), hh = hOf(q), t = (hh - hTop - H) / gather;
    const w = t <= 0 ? 1 : t >= 1 ? 0 : (1 - t) ** 2.5;
    if (w <= 0) continue;
    const rad = sub(q, add(c, mul(axis, hh))), rho = len(rad), sk = B.nearest(q, 0.12, arm);
    if (rho < 1e-6 || !sk) continue;
    // (drawn in toward the sleeve's middle, as far as the skin there and the ease round it)
    let p = add(q, mul(rad, (-w * Math.max(0, sk.d - cl)) / rho));
    const after = B.nearest(p, 0.12, arm);
    if (after && after.d < floor) p = add(p, mul(after.n, floor - after.d));
    moved.set(v, sub(p, q));
  }
  // (its inside with its outside: each inner vertex as its nearest outer one moved)
  const outs = [...moved.keys()];
  for (const v of seen) {
    if (outer.has(v)) continue;
    const q = at(v);
    let best = -1, bd = Infinity;
    for (const u of outs) { const d = len(sub(at(u), q)); if (d < bd) { bd = d; best = u; } }
    if (best >= 0 && bd < 0.01) moved.set(v, moved.get(best)!);
  }
  for (const [v, d] of moved) for (let k = 0; k < 3; k++) P[3 * v + k] += d[k];
}

/** a top's body gathered into its rib hem band, in place (the reference jacket's body is full to its band and bloused
 *  over it): the band's height `H` up from its hem drawn in toward the skin to `ease` round it (HEM_BAND), and above
 *  that let out again to its cut over `gather`, quickly at first; its inside moved with its outside, kept off the skin */
function gatherHem(B: Body, b: Built, H: number, ease: number, gather: number): void {
  const o = b.openings.find((x) => x.name === 'hem');
  if (!o) return;
  const P = b.pos, at = (v: number): V3 => [P[3 * v], P[3 * v + 1], P[3 * v + 2]];
  const hTop = Math.max(...o.loop.map((v) => at(v)[1])), reach = hTop + H + gather;
  const nb = new Map<number, number[]>();
  for (let t = 0; t < b.tri.length; t += 3) for (let k = 0; k < 3; k++) {
    const u = b.tri[t + k], w = b.tri[t + ((k + 1) % 3)];
    (nb.get(u) ?? nb.set(u, []).get(u)!).push(w);
    (nb.get(w) ?? nb.set(w, []).get(w)!).push(u);
  }
  const seen = new Set<number>(o.loop), stack = [...o.loop];
  while (stack.length) { const v = stack.pop()!; for (const w of nb.get(v) ?? []) if (!seen.has(w) && at(w)[1] < reach + 0.01) { seen.add(w); stack.push(w); } }
  const outer = new Set<number>();
  for (let i = 0; i < 3 * b.outer.triangles; i++) outer.add(b.tri[i]);
  const torso = B.regionsOf(['torso']), cl = ease / (2 * Math.PI), floor = Math.max(0.004, 0.6 * cl);
  const moved = new Map<number, V3>();
  for (const v of seen) {
    if (!outer.has(v)) continue;
    const q = at(v), tt = (q[1] - hTop - H) / gather;
    const w = tt <= 0 ? 1 : tt >= 1 ? 0 : (1 - tt) ** 2.5;
    if (w <= 0) continue;
    const sk = B.nearest(q, 0.15, torso);
    if (!sk) continue;
    // (drawn in along the skin's normal, as far as the skin there and the ease round it)
    let p = add(q, mul(sk.n, -w * Math.max(0, sk.d - cl)));
    const after = B.nearest(p, 0.15, torso);
    if (after && after.d < floor) p = add(p, mul(after.n, floor - after.d));
    moved.set(v, sub(p, q));
  }
  const outs = [...moved.keys()];
  for (const v of seen) {
    if (outer.has(v)) continue;
    const q = at(v);
    let best = -1, bd = Infinity;
    for (const u of outs) { const d = len(sub(at(u), q)); if (d < bd) { bd = d; best = u; } }
    if (best >= 0 && bd < 0.01) moved.set(v, moved.get(best)!);
  }
  for (const [v, d] of moved) for (let k = 0; k < 3; k++) P[3 * v + k] += d[k];
}

/** every part a recipe names, on its finished level: the pieces to merge into it */
export function makeParts(I: PartsInput): Pieces {
  const { body: B, built, h } = I, s = B.scale;
  // (a sleeve gathered into its cuff before anything is placed on it)
  const cuffPart = I.parts.find((x) => x.kind === 'cuffs');
  if (cuffPart) {
    const st = cuffPart.style === 'rib' ? 'rib' : 'shirt';
    for (const sd of ['L', 'R'] as const) gatherSleeve(B, built, sd, cuffHeight(cuffPart) * s, (Number(cuffPart.ease) || CUFF.ease[st]) * s, CUFF.gather[st] * s);
  }
  // (a top's body gathered into its hem band, as its sleeves into their cuffs)
  if (I.block === 'bodice' && I.parts.some((x) => x.kind === 'hemBand')) gatherHem(B, built, PART_SIZE.hemBand * s, HEM_BAND.ease * s, HEM_BAND.gather * s);
  const surf = new Surface(built);
  const out: Piece[] = [], cuts: NonNullable<Built['cuts']> = [];
  /** what is done to the garment once every part is made on it (its cloth moved under a part: the rays find it as made) */
  const after: (() => void)[] = [];
  let island = PART_ISLAND;
  /** a handle for the picture (handles.ts), when they are asked for */
  const handle = (hd: MakeHandle) => { I.handles?.push(hd); };
  const range = <K extends keyof typeof PART_RANGES>(k: K, f: keyof (typeof PART_RANGES)[K]) => { const [min, max] = PART_RANGES[k][f] as readonly [number, number]; return { min, max }; };
  /** the part surfaces a cord or a zip lies over (a waistband, a hood, a hem band) */
  const over: Surface[] = [];
  const soft = (grid: V3[][], ring = false, thick = PART_THICK, cover = false, name?: string, edge?: V3[], zone: Set<number> | null = null) => {
    const b = slab(B, grid, ring, island++, thick, zone);
    out.push({ built: b, mat: 0, ...(name ? { name } : {}), ...(edge ? { edge } : {}) });
    if (cover) over.push(new Surface(b));
    return b;
  };
  const rigid = (name: string, c: V3, n: V3, r = BAND_DETAIL[I.band].buttonRadius) => { out.push({ built: button(c, n, r), rigid: name, mat: 1 }); };
  const metal = (name: string, b: Built) => { out.push({ built: b, rigid: name, mat: 2 }); };
  /** a button as the buttons are, or in metal (`inMetal`: a uniform's silver crest buttons, the part's `metal`) */
  const btn = (name: string, c: V3, n: V3, r: number, inMetal: boolean) => { if (inMetal) metal(name, button(c, n, r)); else rigid(name, c, n, r); };
  /** an eyelet at `at` round a hole of `ri` */
  const eyelet = (name: string, at: { p: V3; n: V3 }, ri: number) => {
    const [ro, , hi] = TRIM.eyelet, w = ro - ri;
    metal(name, lathe(add(at.p, mul(at.n, -0.0003)), at.n, [[ri, -0.0005], [ri, 0.7 * hi], [ri + 0.25 * w, hi], [ri + 0.7 * w, 0.95 * hi], [ro, 0.5 * hi], [ro, 0], [ri, -0.0005]], 14));
  };
  /** a jeans rivet's head at `at` */
  const rivet = (name: string, at: { p: V3; n: V3 }) => {
    const [R, Hh] = TRIM.rivet;
    metal(name, lathe(add(at.p, mul(at.n, -0.0004)), at.n, [[0, Hh], [0.55 * R, 0.92 * Hh], [0.85 * R, 0.65 * Hh], [R, 0.35 * Hh], [0.9 * R, 0], [0, 0]], 12));
  };
  // (the parts' own spacing: finer than the level's, so a collar's point and a placket's edge are not cardboard)
  // (their fine steps (a rib cuff's 6 mm round, a band's 4 mm rows, a cord's, this spacing's least) grown as the level's
  // spacing is grown to fit its budget: kept, they cost the same however sparse the cloth was made, and the cloth alone
  // was made sparser to pay for them: a hoodie's body came out at 1,264 triangles of its 12,000, a sweatshirt's at
  // 4,192, the rest their parts, and a tee showed through the coarse hoodie's chest (27 Nov))
  const grown = Math.max(1, I.grown ?? 1), fine = (m: number) => m * s * grown;
  const hp = Math.min(h, Math.max(fine(PART_STEP), 0.4 * h));
  const lapSign = lapSignOf(I.line);
  /** the placket's width (m) */
  const placketW = placketWidth(I.parts) * s;
  /** the collar worn open (OPEN_NECK; m, an adult's), or null */
  const opened = openNeck(I.parts, I.line);
  const has = (k: string) => I.parts.some((x) => x.kind === k);
  /** a band done up at a fly (BAND_END): whether its over end is a tab, its tip's x and its under end's (the over end the
   *  wearer's left's, +x, its tip at the fly's fold or a tab's length past it); null without a fly or on an elastic band */
  const bandEnd = () => {
    const fly = I.parts.find((x) => x.kind === 'fly');
    if (!fly || I.block !== 'trouser' || I.params.waist === 'elastic') return null;
    const tab = String(fly.end ?? 'flush') === 'tab', x0 = -0.004 * s;
    return { tab, xT: tab ? x0 - BAND_END.tab * s : x0, xU: x0 + BAND_END.under * s };
  };
  const lift = (q: { p: V3; n: V3 }, k = 1) => add(q.p, mul(q.n, k * (PART_GAP + PART_THICK)));
  /** a part's sewn edges brought down onto the cloth: each point of the grid's outline on the sides named put SEAT over
   *  the cloth nearest it, its underside a quarter-millimetre off the cloth there. `inset` first keeps a row (or a
   *  column) 2.5 mm in from those sides where the grid stood, so a tall edge rolls down to the cloth rather than
   *  sloping over a whole row (Kobina, 27 Nov: "the inner smaller pocket on the right side is floating not sitting on
   *  top of the garment", "it's similar for the other pockets": each lay PART_GAP over the cloth, a dark slit under its
   *  edge, the coin pocket three plies up) */
  type Sides = { top?: boolean; bottom?: boolean; left?: boolean; right?: boolean };
  const seat = (grid: V3[][], sides: Sides, inset: Sides = {}, thick = PART_THICK) => {
    const IN = 0.0025 * s, toward = (a: V3, b: V3) => lerp(a, b, Math.min(0.45, IN / Math.max(1e-9, len(sub(b, a)))));
    // (a thicker part's edge as high again as it is thicker: its underside the same quarter-millimetre up)
    const k = SEAT + (thick - PART_THICK) / (PART_GAP + PART_THICK);
    let g = grid.map((r) => r.slice());
    if (inset.top && g.length > 2) g.splice(1, 0, g[0].map((p, j) => toward(p, g[1][j])));
    if (inset.bottom && g.length > 2) { const K = g.length - 1; g.splice(K, 0, g[K].map((p, j) => toward(p, g[K - 1][j]))); }
    if (inset.left && g[0].length > 2) g = g.map((r) => [r[0], toward(r[0], r[1]), ...r.slice(1)]);
    if (inset.right && g[0].length > 2) g = g.map((r) => { const J = r.length - 1; return [...r.slice(0, J), toward(r[J], r[J - 1]), r[J]]; });
    const K = g.length - 1;
    return g.map((r, i) => r.map((p, j) => ((sides.top && i === 0) || (sides.bottom && i === K) || (sides.left && j === 0) || (sides.right && j === r.length - 1) ? lift(surf.closest(p), k) : p)));
  };
  const ALL: Sides = { top: true, bottom: true, left: true, right: true };
  const opening = (name: string) => {
    const o = built.openings.find((x) => x.name === name);
    if (!o) throw new Error(`parts: the garment has no ${name} opening`);
    return surf.loop(o.loop);
  };
  const box = (() => { let z0 = Infinity, z1 = -Infinity, x0 = Infinity, x1 = -Infinity; for (let i = 0; i < built.pos.length; i += 3) { x0 = Math.min(x0, built.pos[i]); x1 = Math.max(x1, built.pos[i]); z0 = Math.min(z0, built.pos[i + 2]); z1 = Math.max(z1, built.pos[i + 2]); } return { x0, x1, z0, z1 }; })();
  /** the cloth seen from the front (+z), the back (−z) or a side (±x) at (a, y): a the x, or the z from a side */
  const face = (from: 'front' | 'back' | 'L' | 'R', a: number, y: number) => {
    const far = 0.5;
    const o: V3 = from === 'front' ? [a, y, box.z1 + far] : from === 'back' ? [a, y, box.z0 - far] : from === 'L' ? [box.x1 + far, y, a] : [box.x0 - far, y, a];
    const d: V3 = from === 'front' ? [0, 0, -1] : from === 'back' ? [0, 0, 1] : from === 'L' ? [-1, 0, 0] : [1, 0, 0];
    const hit = surf.ray(o, d);
    if (hit) return hit;
    // (none seen there: the cloth nearest the face's own plane at (a, y). A sagged pair's seat hangs low, and a back
    // pocket's inner corner fell between the thighs, under the dropped crotch)
    const q = surf.closest(from === 'front' ? [a, y, box.z1] : from === 'back' ? [a, y, box.z0] : from === 'L' ? [box.x1, y, a] : [box.x0, y, a]);
    if (!q) throw new Error(`parts: no cloth seen from the ${from} at ${a.toFixed(3)}, ${y.toFixed(3)}`);
    return q;
  };
  /** what is seen from the front at (x, y), the cloth or a part over it (a waistband, a hood, a hem band); null if
   *  nothing is */
  const frontHit = (x: number, y: number) => {
    let best: { p: V3; n: V3 } | null = null;
    for (const S of [surf, ...over]) { const q = S.ray([x, y, box.z1 + 0.5], [0, 0, -1]); if (q && (!best || q.p[2] > best.p[2])) best = q; }
    return best;
  };
  /** a band collar's middle at the front where a zip runs up between its ends (f 0 at the neckline, 1 at its top) */
  let collarFront: ((f: number) => { p: V3; n: V3 }) | null = null;
  /** a round cord from inside an eyelet at `at` hanging `drop` straight down the front over whatever is there, `r`
   *  its radius, drifting `drift` aside as it falls; its aglet (`mat` 1 a plastic one, 2 metal) at its end */
  const cord = (name: string, at: { p: V3; n: V3 }, drop: number, r: number, drift: number, mat: 1 | 2) => {
    const pts: V3[] = [add(at.p, mul(at.n, -0.0015)), add(add(at.p, mul(at.n, r + 0.0012)), [0, -0.7 * r, 0])];
    const K = Math.max(10, Math.round(drop / (0.008 * grown))), y0 = at.p[1] - 2.4 * r;
    let z = pts[1][2], yPrev = pts[1][1];
    for (let k = 0; k <= K; k++) {
      const t = k / K, y = y0 - (drop - 2.4 * r) * t, x = at.p[0] + drift * t * t;
      const hit = frontHit(x, y), want = hit ? hit.p[2] + (r + PART_GAP) / Math.max(0.35, hit.n[2]) : -Infinity;
      // (hanging: it falls no steeper than this from where it last lay, so it bridges a band's or a hood's edge)
      z = Math.max(want, z - 0.6 * (yPrev - y));
      yPrev = y;
      pts.push([x, y, z]);
    }
    const path = smoothPath(pts, Math.max(16, Math.round(pathLen(pts) / (0.004 * grown))));
    // (its aglet over its last stretch, the cord ending inside it)
    const La = TRIM.aglet[1], cum = [0];
    for (let i = 1; i < path.length; i++) cum.push(cum[i - 1] + len(sub(path[i], path[i - 1])));
    const total = cum[cum.length - 1], cut = path.findIndex((_, i) => cum[i] >= total - La);
    const body = path.slice(0, Math.min(path.length, cut + 2));
    out.push({ built: tube(body, (t) => r * (t < 0.02 ? 0.85 : 1), island++), mat: 0 });
    const a0 = path[cut], a1 = path[path.length - 1], ax = unit(sub(a1, a0)), ra = r + TRIM.aglet[0], L = len(sub(a1, a0));
    out.push({ built: lathe(a0, ax, [[0, -0.0005], [0.8 * ra, -0.0005], [ra, 0.08 * L], [ra, 0.9 * L], [0.7 * ra, L], [0, L]], 12), rigid: `${name}.aglet`, mat });
  };
  /** a rectangle on a face: columns across a0..a1, rows down y0..y1, each point lifted `k` part-thicknesses */
  const patch = (from: 'front' | 'back' | 'L' | 'R', a0: number, a1: number, y0: number, y1: number, k = 1) => {
    const nA = Math.max(1, Math.round(Math.abs(a1 - a0) / hp)), nY = Math.max(1, Math.round(Math.abs(y0 - y1) / hp));
    return Array.from({ length: nY + 1 }, (_, i) => Array.from({ length: nA + 1 }, (_, j) => lift(face(from, a0 + ((a1 - a0) * j) / nA, y0 + ((y1 - y0) * i) / nY), k)));
  };
  /** a patch whose middle swells `swell` off the cloth (a pocket's), its outline on it */
  const swollen = (from: 'front' | 'back' | 'L' | 'R', a0: number, a1: number, y0: number, y1: number, swell: number) => {
    const nA = Math.max(4, Math.round(Math.abs(a1 - a0) / Math.min(hp, fine(0.008)))), nY = Math.max(4, Math.round(Math.abs(y0 - y1) / Math.min(hp, fine(0.008))));
    return Array.from({ length: nY + 1 }, (_, i) => Array.from({ length: nA + 1 }, (_, j) => {
      const q = face(from, a0 + ((a1 - a0) * j) / nA, y0 + ((y1 - y0) * i) / nY), u = j / nA, v = i / nY;
      // (fullest a little under its middle, nothing at its outline: its mouth's top hem lies on the cloth)
      const bump = Math.sin(Math.PI * u) ** 0.7 * Math.sin(Math.PI * Math.min(1, v * 1.15)) ** 0.7;
      return add(lift(q), mul(q.n, swell * bump));
    }));
  };
  /** a bellows pocket on a leg's side: its face `w` across centred on `zc` from `yTop` down `h`, standing `dTop` off
   *  the cloth at its mouth and `dFoot` at its foot on its gussets (walls 4 mm round its sides and its foot) */
  const bellows = (sd: 'L' | 'R', zc: number, w: number, yTop: number, h: number, dTop: number, dFoot: number) => {
    const wall = 0.004 * s, step = Math.min(hp, fine(0.008));
    const nA = Math.max(4, Math.round((w - 2 * wall) / step)), nY = Math.max(4, Math.round((h - wall) / step));
    // (across: the outline, the wall's top, the face, the wall's top, the outline; down: the face, the wall's top, the
    // outline)
    const us = [0, wall, ...Array.from({ length: nA - 1 }, (_, j) => wall + ((w - 2 * wall) * (j + 1)) / nA), w - wall, w];
    const vs = [...Array.from({ length: nY + 1 }, (_, i) => ((h - wall) * i) / nY), h];
    return vs.map((v, i) => us.map((u, j) => {
      const q = face(sd, zc + w / 2 - u, yTop - v), up = j > 0 && j < us.length - 1 && i < vs.length - 1 ? 1 : 0;
      const d = dTop + (dFoot - dTop) * Math.min(1, v / (h - wall));
      return add(lift(q), mul(q.n, up * d));
    }));
  };
  /** a welt pocket on the back: its slit at `yS`, `w` across centred on `xc`, a lip `lip` high above and below it, each
   *  rolled up toward the slit and the slit a groove between them */
  const welt = (xc: number, yS: number, w: number, lip: number) => {
    const nX = Math.max(8, Math.round(w / Math.min(hp, fine(0.006)))), g = 0.0006 * s;
    const rows: [number, number][] = [[lip, 1], [0.6 * lip, 1.6], [0.25 * lip, 1.9], [g, 1.7], [0, 1.05], [-g, 1.7], [-0.25 * lip, 1.9], [-0.6 * lip, 1.6], [-lip, 1]];
    return rows.map(([dy, k]) => Array.from({ length: nX + 1 }, (_, j) => lift(face('back', xc + w / 2 - (w * j) / nX, yS + dy), k)));
  };
  /** the strip marched into the cloth from an opening's loop, `width(i)` at its i-th point, `k` part-thicknesses up */
  const fromOpening = (L: { p: V3[]; into: V3[] }, idx: number[], width: (i: number) => number, k = 1, way: (i: number) => V3 = (i) => L.into[i]) => {
    const nR = Math.max(1, Math.round(Math.max(...idx.map(width)) / hp));
    const cols = idx.map((i) => surf.march(L.p[i], way(i), width(i) / nR, nR).map((p) => lift(surf.closest(p), k)));
    return Array.from({ length: nR + 1 }, (_, r) => cols.map((c) => c[r]));
  };

  // (a strip laid on the cloth kept clear of the cloth's corners: the tape's, and a binding in a colour of its own. Each
  // point is laid on the facet nearest it, and on a coarse level the facets meet at ridges: between two points the
  // tape passed under one, 7 % of it under the cloth at the editor level,
  // most at its seated edges, a quarter-millimetre up. So each quad of the grid is raised, its corners along their
  // own normals, until every vertex of the cloth under it, by either of its diagonals, is its thickness and a
  // quarter-millimetre under its face; over a hollow, where the cloth's corners are lower, nothing is raised)
  /** the height of triangle a b c over v along N, if v seen along N is inside it */
  const overTri = (a: V3, b: V3, c: V3, v: V3, N: V3) => {
    const m = cross(sub(b, a), sub(c, a)), dn = dot(N, m);
    if (Math.abs(dn) < 1e-12) return Infinity;
    const t = dot(sub(a, v), m) / dn, q = add(v, mul(N, t));
    const w0 = dot(cross(sub(b, q), sub(c, q)), m), w1 = dot(cross(sub(c, q), sub(a, q)), m), w2 = dot(cross(sub(a, q), sub(b, q)), m), e = -1e-9 * dot(m, m);
    return w0 >= e && w1 >= e && w2 >= e ? t : Infinity;
  };
  const clearOf = (g: V3[][], thick: number, ring = false) => {
    const under = thick + 0.00025 * s;
    const n = g.map((row) => row.map((p) => surf.closest(p).n)), up = g.map((row) => row.map(() => 0)), J = g[0].length;
    for (let i = 0; i + 1 < g.length; i++) for (let j = 0; j < (ring ? J : J - 1); j++) {
      const k = (j + 1) % J, [A, B, C, D] = [g[i][j], g[i][k], g[i + 1][k], g[i + 1][j]];
      const N = unit(add(add(n[i][j], n[i][k]), add(n[i + 1][k], n[i + 1][j])));
      const c = mul(add(add(A, B), add(C, D)), 0.25), r = Math.max(...[A, B, C, D].map((q) => len(sub(q, c))));
      let need = 0;
      const cl = surf.near(c, r);
      for (const v of cl.verts) {
        const h1 = Math.min(overTri(A, B, C, v, N), overTri(A, C, D, v, N)), h2 = Math.min(overTri(A, B, D, v, N), overTri(B, C, D, v, N));
        const h = Math.min(h1, h2);
        if (Number.isFinite(h)) need = Math.max(need, under - h);
      }
      // (and every edge of the cloth that crosses one of its sides or either diagonal, seen along N: a ridge across
      // it, its corners outside it)
      const U = unit(Math.abs(N[0]) < 0.9 ? cross(N, [1, 0, 0]) : cross(N, [0, 1, 0])), W = cross(N, U);
      for (const [P, Q] of cl.edges) for (const [X, Y] of [[A, B], [B, C], [C, D], [D, A], [A, C], [B, D]] as [V3, V3][]) {
        const d1 = sub(Q, P), d2 = sub(Y, X), o = sub(X, P);
        const a1 = dot(d1, U), b1 = dot(d1, W), a2 = dot(d2, U), b2 = dot(d2, W), det = a1 * b2 - b1 * a2;
        if (Math.abs(det) < 1e-14) continue;
        const ou = dot(o, U), ow = dot(o, W), sc = (ou * b2 - ow * a2) / det, tc = (ou * b1 - ow * a1) / det;
        if (sc < 0 || sc > 1 || tc < 0 || tc > 1) continue;
        need = Math.max(need, under - dot(sub(add(X, mul(d2, tc)), add(P, mul(d1, sc))), N));
      }
      if (need > 0) for (const [a, b] of [[i, j], [i, k], [i + 1, k], [i + 1, j]]) up[a][b] = Math.max(up[a][b], 1.1 * need);
    }
    return { g: g.map((row, i) => row.map((p, j) => (up[i][j] > 0 ? add(p, mul(n[i][j], up[i][j])) : p))), up, n };
  };

  /** a band along an opening (a tee's rib round its neckline, a binding round an armhole; the references': the Men
   *  Color Block Tee's neck and the Women Classic Fashion Top's, docs/adam/bespoke/tees-vs-reference.png): its
   *  strip `w` into the cloth from the edge, over it, and its top the fold round the cloth's edge, a roll of radius
   *  `roll` (the plain edge was a blade, its twin stitches drawn on nothing). Along the loop as a curve through its
   *  points (the level's, 2.2 cm apart: straight between them the band was a polygon), sharp where the loop turns more
   *  than 45° (a V's point), evened at 8 mm (the part's spacing on a coarser level) and put back on the cloth. Its roll
   *  six-sided: at 5 mm and ten sides a tank's three bands were 13 000 triangles at every level, and the cloth was
   *  coarsened to a few hundred to fit the budget (check 2); the curve through the points keeps it round */
  const edgeBand = (name: string, w: number, roll: number, rib = false, keepClear = false) => {
    const pts = evenLoop(name, Math.max(fine(0.008), 0.6 * hp));
    // (the strip: each point marched down the cloth, over it)
    const nR = Math.max(2, Math.round(w / Math.min(hp, fine(0.004))));
    const cols = pts.map((q) => surf.march(q.p, q.into, w / nR, nR).map((p) => lift(surf.closest(p))));
    let grid = Array.from({ length: nR + 1 }, (_, r) => cols.map((c) => c[r]));
    // (one in a colour of its own kept clear of the cloth's corners, and its roll raised with its edge: on the coarse
    // cloth of a hi-vis vest's editor level a fifth of its black bindings' faces were under the lime, dashes of it along
    // the armholes, the neck and the hem (11 Dec). In the cloth's own colour a corner through it does not show)
    let rise: number[] | null = null;
    if (keepClear) { const c = clearOf(grid, PART_THICK * 1.3, true); grid = c.g; rise = c.up[0]; }
    soft(grid, true, PART_THICK * 1.3, true, rib ? 'rib' : undefined);
    // (the fold: a roll round the edge, its middle half a part's lift out, closed on itself. A binding's stands proud of
    // its strip a little past the edge, the edge wrapped; a rib's is its fold, flush with the band at the edge (the
    // references' crew necks, Kobina's 26 Nov: the band flat on the body to its folded edge; the binding's roll there
    // stood 1.7 mm proud, a rim round the neck))
    const r0 = rib ? RIB_FOLD * (PART_GAP + PART_THICK * 1.3) : roll;
    const ring = pts.map((q, j) => { const nn = surf.closest(q.p).n; return add(add(q.p, mul(nn, 0.5 * (PART_GAP + PART_THICK) + (rise ? rise[j] : 0))), mul(q.into, rib ? 0 : -0.25 * roll)); });
    // (a rib's fold the rib's knit too, its ribs along the tube: look.ts KNIT_RIB)
    out.push({ built: tube([...ring, ring[0], ring[1]], () => r0, island++, 6), mat: 0, ...(rib ? { name: 'ribFold' } : {}) });
  };
  /** an opening's loop as a curve through its points, evened at `step` at most and its waves eased (edgeBand's) */
  const evenLoop = (name: string, step: number) => {
    const L = opening(name), n = L.p.length, P = (i: number) => L.p[((i % n) + n) % n], I = (i: number) => L.into[((i % n) + n) % n];
    const corner = L.p.map((_, i) => { const a = unit(sub(P(i), P(i - 1))), b = unit(sub(P(i + 1), P(i))); return dot(a, b) < Math.cos(Math.PI / 4); });
    // (Catmull-Rom through the points, a corner's tangent along its own span)
    const dense: { p: V3; into: V3 }[] = [], K = 8;
    for (let i = 0; i < n; i++) {
      const p1 = P(i), p2 = P(i + 1);
      const p0 = corner[i] ? sub(mul(p1, 2), p2) : P(i - 1), p3 = corner[(i + 1) % n] ? sub(mul(p2, 2), p1) : P(i + 2);
      for (let k = 0; k < K; k++) {
        const tt = k / K, q = [0, 1, 2].map((d) => 0.5 * (2 * p1[d] + (p2[d] - p0[d]) * tt + (2 * p0[d] - 5 * p1[d] + 4 * p2[d] - p3[d]) * tt * tt + (3 * p1[d] - p0[d] - 3 * p2[d] + p3[d]) * tt * tt * tt)) as V3;
        dense.push({ p: q, into: unit(add(mul(I(i), 1 - tt), mul(I(i + 1), tt))) });
      }
    }
    const m = dense.length, cum = [0];
    for (let i = 1; i <= m; i++) cum.push(cum[i - 1] + len(sub(dense[i % m].p, dense[i - 1].p)));
    const total = cum[m], M = Math.max(24, Math.round(total / Math.min(hp, step)));
    let j = 0;
    const cornerAt = L.p.filter((_, i) => corner[i]);
    let pts = Array.from({ length: M }, (_, k) => {
      const want = (total * k) / M;
      while (j < m - 1 && cum[j + 1] < want) j++;
      const f = (want - cum[j]) / Math.max(1e-9, cum[j + 1] - cum[j]), a = dense[j], b = dense[(j + 1) % m];
      return { p: lerp(a.p, b.p, f), into: unit(add(mul(a.into, 1 - f), mul(b.into, f))), keep: false };
    });
    // (the edge's own waves eased: the level's cloth edge rises and falls a millimetre or two between its points, and
    // a binding along it wobbled (a vest's back neck); six rounds toward the neighbours' middle, a corner's 1.5 cm kept)
    pts.forEach((q) => { q.keep = cornerAt.some((c) => len(sub(c, q.p)) < 0.015 * s); });
    for (let r = 0; r < 6; r++) pts = pts.map((q, k) => (q.keep ? q : { ...q, p: add(mul(q.p, 0.5), mul(add(pts[(k + M - 1) % M].p, pts[(k + 1) % M].p), 0.25)) }));
    return pts.map((q) => ({ p: surf.closest(q.p).p, into: q.into }));
  };

  /** a neckline as a smooth curve, its middle, and the angle on its front half where it is at x */
  const neckline = () => {
    let neck = opening('neck');
    if (opened) {
      // (an open collar's: its seam alone, the V under it left out (make.ts): the curve bridges the V between the stand's
      // ends at their height. The V's points are the run along the loop either side of its lowest front point to the
      // last within the ends' x, the ends)
      const n = neck.p.length, c0 = mul(neck.p.reduce((a, q) => add(a, q), [0, 0, 0] as V3), 1 / n), tol = 0.003 * s;
      const x0 = Math.min(opened.over, opened.under, opened.vx) * s - tol, x1 = Math.max(opened.over, opened.under, opened.vx) * s + tol;
      const inV = (i: number) => { const q = neck.p[((i % n) + n) % n]; return q[2] > c0[2] && q[0] > x0 && q[0] < x1; };
      let iv = -1;
      for (let i = 0; i < n; i++) if (inV(i) && (iv < 0 || neck.p[i][1] < neck.p[iv][1])) iv = i;
      if (iv >= 0) {
        let a = iv, b = iv;
        while (a > iv - n && inV(a - 1)) a--;
        while (b < iv + n && inV(b + 1)) b++;
        const drop = new Set<number>();
        for (let i = a + 1; i < b; i++) drop.add(((i % n) + n) % n);
        neck = { p: neck.p.filter((_, i) => !drop.has(i)), into: neck.into.filter((_, i) => !drop.has(i)) };
      }
    }
    const c = mul(neck.p.reduce((a, q) => add(a, q), [0, 0, 0] as V3), 1 / neck.p.length), N = loopCurve(neck, c);
    const angleAt = (x: number) => { let lo = -Math.PI / 2, hi = Math.PI / 2; for (let k = 0; k < 32; k++) { const m = (lo + hi) / 2; if (N(m).p[0] < x) lo = m; else hi = m; } return (lo + hi) / 2; };
    return { neck, c, N, angleAt };
  };

  /** a shirt's collar (and a band's, a polo's): its stand, and its leaf from the stand's top rolled over it and down
   *  to its outer edge. The edge is drawn, not marched: its tip where the point's length and the spread put it on
   *  the chest, straight from there to the side of the neck, and round the back just past the neckline, covering the
   *  stand's seam. The leading edge runs straight from the stand's top beside the middle to the tip, over the stand and
   *  the placket. A lapped stand runs on past the middle to the placket's edges, its ends rounded, the top end its own
   *  button's */
  const shirtCollar = (part: RecipePart, C: CollarSpec, style: string) => {
    const { c, N, angleAt } = neckline();
    const up: V3 = [0, 1, 0], neckZone = B.regionsOf(['neck', 'torso']), T = COLLAR_THICK, g = PART_GAP + T, TAU = 2 * Math.PI;
    const outOf = (q: V3): V3 => unit([q[0] - c[0], 0, q[2] - c[2]]);
    const back = (a: number) => (1 - Math.cos(a)) / 2;
    const standH = (a: number) => (C.stand[0] + (C.stand[1] - C.stand[0]) * back(a)) * s;
    // the stand's top: up from the neckline by its height, and level from the neck's middle to `hug` off the skin. (Moved
    // along the nearest neck vertex's normal, it jumped where the neck meets the trapezius: no neck vertex in reach, or
    // one whose normal leans up, so out at the neckline itself at the sides, 3 cm off the neck, and back in two steps,
    // a sawtooth the leaf's fold followed and a dip in it (Kobina, 26 Nov). Now the skin is found along the level ray
    // out from the middle, at 2° steps round the neck, and the distances smoothed round it and read between the steps)
    // (And a zipped band's under the chin, `want` under it: a child's chin hangs to the stand's height at the front, and
    // its ends went 4.5 mm into it, its zip's top 6.7 mm, the fit pushing them out, 0.65 % of a child's jacket's area
    // past the strain gate's 0.5 (27 Nov). Lowered there, as little as clears it, its radius found again at that height.
    // Kept out of the neck and the torso only (`neckZone`): the skin's push-out (mesh.ts finish) took a point under the
    // chin, 13 mm off the neck and 21 off the chin, for one inside the face, behind the chin's front, and put the
    // lowered top back up into it, 2.7 cm)
    const zipped = has('zip');
    const NT = 180, rTop = new Float64Array(NT), hTop = new Float64Array(NT), chin = B.regionsOf(['face']);
    for (let k = 0; k < NT; k++) {
      const a = (TAU * k) / NT, q = N(a).p, o = outOf(q), want = C.hug * s + g;
      const at = (r: number, y: number): V3 => [c[0] + o[0] * r, y, c[2] + o[2] * r];
      const radiusTo = (y: number) => {
        const dAt = (r: number) => { const hh = B.nearest(at(r, y), 0.12, neckZone); return hh ? hh.d : Infinity; };
        let lo = 0.015 * s, hi = Math.hypot(q[0] - c[0], q[2] - c[2]) + 0.02 * s;
        if (dAt(hi) >= want) for (let it = 0; it < 22; it++) { const m = (lo + hi) / 2; if (dAt(m) < want) lo = m; else hi = m; }
        return hi;
      };
      const clear = (h: number) => { const r = radiusTo(q[1] + h), f = B.nearest(at(r, q[1] + h), 0.06, chin); return { r, ok: !f || f.d >= want }; };
      let h = standH(a), top = clear(h);
      if (zipped && !top.ok) {
        let lo = 0.3 * h, hi = h;
        for (let it = 0; it < 12; it++) { const m = (lo + hi) / 2; if (clear(m).ok) lo = m; else hi = m; }
        h = lo; top = clear(h);
      }
      rTop[k] = top.r; hTop[k] = h;
    }
    for (let pass = 0; pass < 3; pass++) {
      const was = Float64Array.from(rTop), wasH = Float64Array.from(hTop);
      for (let k = 0; k < NT; k++) {
        rTop[k] = [-2, -1, 0, 1, 2].reduce((m, d) => m + was[(k + d + NT) % NT] * [1, 2, 3, 2, 1][d + 2], 0) / 9;
        // (the height smoothed only down: a dip under the chin eased into its sides, never back up into the chin)
        hTop[k] = Math.min(wasH[k], [-2, -1, 0, 1, 2].reduce((m, d) => m + wasH[(k + d + NT) % NT] * [1, 2, 3, 2, 1][d + 2], 0) / 9);
      }
    }
    const read = (A: Float64Array, a: number) => { const x = ((((a / TAU) * NT) % NT) + NT) % NT, k = Math.floor(x), f = x - k; return A[k % NT] * (1 - f) + A[(k + 1) % NT] * f; };
    const topOf = (a: number): V3 => {
      const r = read(rTop, a), o = outOf(N(a).p);
      // (a zipped band's height as lowered under the chin; any other's its own, as it was)
      return [c[0] + o[0] * r, N(a).p[1] + (zipped ? read(hTop, a) : standH(a)), c[2] + o[2] * r];
    };
    // ---- the stand: lapped (its ends at the placket's edges, the over end lifted a ply over the under), open (its ends
    // apart either side of the V), or a ring
    let standButton: V3 | null = null;
    // (a zipped top's band is open at the front, its ends either side of the zip's teeth, the zip running up it)
    const open = !zipped && C.lap && !!opened, lapped = C.lap && !zipped && !open;
    const half = placketW / 2, a0 = lapped ? Math.abs(angleAt(half)) : 0;
    const nS = Math.max(3, Math.round((C.stand[1] * s) / hp));
    const lapLift = (a: number) => (lapped ? (T + PART_GAP) * (1 - smooth01((Math.abs(a) - a0) / 0.25)) : 0);
    /** the neckline's distance from the neck's middle, level, at a (an arc's length an angle) */
    const radiusAt = (a: number) => Math.hypot(N(a).p[0] - c[0], N(a).p[2] - c[2]);
    // (an open collar's ends, on the wearer's left (+x) and right: the stand's ends where the seam meets the V)
    const aPos = open ? angleAt(Math.max(opened!.over, opened!.under) * s) : 0, aNeg = open ? angleAt(Math.min(opened!.over, opened!.under) * s) : 0;
    /** where the stand's height is shown and dragged: over the middle, or an open collar's under end */
    let frontAt = 0;
    if (open) {
      const sweep = TAU - (aPos - aNeg), us = evenAngles(N, aPos, sweep, hp), rr = 0.006 * s;
      const arcFrom = (a: number, b: number) => Math.abs(a - b) * radiusAt(b);
      const cols = us.map((a) => {
        const Np = N(a).p, Tp = topOf(a), d = Math.min(arcFrom(a, aPos), arcFrom(a, aPos + sweep));
        const cut = d < rr ? rr - Math.sqrt(Math.max(0, rr * rr - (rr - d) ** 2)) : 0, hs = Math.max(0.3, 1 - cut / Math.max(1e-6, len(sub(Tp, Np))));
        return Array.from({ length: nS + 1 }, (_, r) => lerp(Np, Tp, (hs * r) / nS));
      });
      soft(Array.from({ length: nS + 1 }, (_, r) => cols.map((cl) => cl[r])), false, T);
      // its button on the under end, half the placket's width in from it and half way up, undone (the reference's)
      const aU = opened!.under > 0 ? aPos : aNeg, aB = aU + Math.sign(aU) * (half / Math.max(1e-6, radiusAt(aU)));
      const Np = N(aB).p, Tp = topOf(aB), e = 0.01;
      const along = sub(N(aB + e).p, N(aB - e).p), upS = sub(Tp, Np);
      let n = unit(cross(along, upS));
      if (dot(n, outOf(Np)) < 0) n = mul(n, -1);
      const q = add(lerp(Np, Tp, 0.5), mul(n, T + PART_GAP + 0.0003));
      // (none with `standButton: false`: a uniform's, its front zipped under the placket, the Blender model's stand
      // plain)
      if (part.standButton !== false) { rigid('button.collar', q, n, 0.0051 * s); standButton = q; }
      frontAt = aB;
    } else if (zipped) {
      const aZ = Math.abs(angleAt((TRIM.chain.width / 2 + 0.0035) * s)), sweep = TAU - 2 * aZ;
      const us = evenAngles(N, aZ, sweep, hp);
      const arcTo = (a: number) => Math.abs(a) * len(N(0).p.map((x, i) => x - c[i]) as V3), rr = 0.006 * s;
      const cols = us.map((a) => {
        const Np = N(a).p, Tp = topOf(a), d = Math.min(arcTo(a - aZ), arcTo(aZ + sweep - a));
        const cut = d < rr ? rr - Math.sqrt(Math.max(0, rr * rr - (rr - d) ** 2)) : 0, hs = Math.max(0.3, 1 - cut / Math.max(1e-6, len(sub(Tp, Np))));
        return Array.from({ length: nS + 1 }, (_, r) => lerp(Np, Tp, (hs * r) / nS));
      });
      soft(Array.from({ length: nS + 1 }, (_, r) => cols.map((cl) => cl[r])), false, T, false, undefined, undefined, neckZone);
      const n0 = outOf(N(0).p);
      collarFront = (f) => {
        const pa = lerp(N(aZ).p, topOf(aZ), f), pb = lerp(N(-aZ).p, topOf(-aZ), f);
        return { p: mul(add(pa, pb), 0.5), n: n0 };
      };
    } else if (lapped) {
      const sweep = TAU + 2 * a0, ramp = 0.25;
      // (the angle a step along it: from the under end at the placket's far edge, round the back, to the over end)
      const us = evenAngles((u) => N(lapSign * (a0 - u)), 0, sweep, hp);
      const arcTo = (u: number) => Math.abs(u) * len(N(0).p.map((x, i) => x - c[i]) as V3);
      const rr = (style === 'mandarin' ? 0.012 : 0.006) * s;
      const cols = us.map((u) => {
        const a = lapSign * (a0 - u), Np = N(a).p, Tp = topOf(a), o = outOf(Np);
        const over = (T + PART_GAP) * smooth01((u - (TAU - ramp)) / ramp);
        // (its ends' top corners rounded)
        const d = Math.min(arcTo(u), arcTo(sweep - u)), cut = d < rr ? rr - Math.sqrt(Math.max(0, rr * rr - (rr - d) ** 2)) : 0;
        const hs = Math.max(0.3, 1 - cut / Math.max(1e-6, len(sub(Tp, Np))));
        return Array.from({ length: nS + 1 }, (_, r) => add(lerp(Np, Tp, (hs * r) / nS), mul(o, over)));
      });
      soft(Array.from({ length: nS + 1 }, (_, r) => cols.map((cl) => cl[r])), false, T);
      // its button on the over end at the middle, half way up (none on a zipped top's band: its zip runs up it). (Not
      // drawn where the leaves were closer than it is wide; Kobina, 26 Nov: "collar stand buttons are missing". The
      // leaves' leading edges lean off the middle below the fold, so it shows between them, as a shirt's does)
      if (!has('zip')) {
        const Np = N(0).p, q = add(lerp(Np, topOf(0), 0.5), mul(outOf(Np), 2 * (T + PART_GAP) + 0.0003));
        rigid('button.collar', q, outOf(Np), 0.0051 * s);
        standButton = q;
      }
    } else {
      const as = evenAngles(N, -Math.PI, TAU, hp).slice(0, -1);
      soft(Array.from({ length: nS + 1 }, (_, r) => as.map((a) => lerp(N(a).p, topOf(a), r / nS))), true, T);
    }
    // (its handles: the stand's height at the front, over the middle, and at the back)
    handle({ at: add(topOf(frontAt), mul(outOf(N(frontAt).p), lapLift(frontAt) + T + g)), kind: 'height', axes: [{ target: { part: 'collar', field: 'stand' }, label: 'Stand, front', dir: up, per: s, value: C.stand[0], ...range('collar', 'stand') }] });
    handle({ at: add(topOf(Math.PI), mul(outOf(N(Math.PI).p), T + g)), kind: 'height', axes: [{ target: { part: 'collar', field: 'standBack' }, label: 'Stand, back', dir: up, per: s, value: C.stand[1], ...range('collar', 'standBack') }] });
    if (C.point <= 0) return;
    // ---- the leaf
    const roll = C.roll * s, aS = Math.PI / 2;
    // (where the leaves leave the stand: either side of the tie space; open, as far from the stand's ends as the closed
    // stand runs past them, half the tie space and half the placket)
    const ext = (C.tie / 2) * s + half;
    const aL = open ? aPos + ext / Math.max(1e-6, radiusAt(aPos)) : angleAt((C.tie / 2) * s);
    const aR = open ? aNeg - ext / Math.max(1e-6, radiusAt(aNeg)) : angleAt((-C.tie / 2) * s);
    /** a point on the front at (x, y): on the stand's face above the neckline, on the cloth below it, `off` over it */
    const onFront = (x: number, y: number, off: number): V3 => {
      const ax = angleAt(x), Np = N(ax).p;
      if (y > Np[1]) {
        const Tp = topOf(ax), f = Math.min(1, Math.max(0, (y - Np[1]) / Math.max(1e-6, Tp[1] - Np[1])));
        return add(lerp(Np, Tp, f), mul(outOf(Np), lapLift(ax) + T + PART_GAP + off));
      }
      const hit = face('front', x, y);
      return add(hit.p, mul(hit.n, g + PART_GAP + off));
    };
    /** q kept outside the cloth by its gap and `off`: where the cloth is not in its way, as it is */
    const clear = (q: V3, off = 0): V3 => { const on = surf.closest(q), want = g + PART_GAP + off, d = dot(sub(q, on.p), on.n); return d < want ? add(on.p, mul(on.n, want)) : q; };
    /** its outer edge at the side and the back: hanging from the stand's top, `below` past the neckline and out from it
     *  by `side` at the side of the neck (a cone round the stand, as the reference's: marched out over the cloth, it lay
     *  flat over the shoulders, a cape), just clear of the stand at the back */
    const hang = (a: number): V3 => {
      const abs = Math.abs(a), Np = N(a).p, f = smooth01((abs - aS) / (Math.PI - aS));
      const flare = ((1 - f) * C.side + f * 0.004) * s, drop = (0.6 + 0.4 * f) * C.below * s;
      return clear(add(add(Np, mul(outOf(Np), lapLift(a) + T + g + flare)), mul(up, -drop)));
    };
    // the tips and the edge from each to the side of the neck
    const edge = (sg: number) => {
      const aLead = sg > 0 ? aL : aR, F = topOf(aLead);
      // (open, the points fallen further apart, the leading edge's lean from where the leaf leaves the stand)
      const hs = ((C.spread + (open ? OPEN_NECK.spread : 0)) / 2) * s, dx = Math.max(0, hs - (open ? sg * F[0] : (C.tie / 2) * s)), P = C.point * s;
      const drop = Math.sqrt(Math.max(P * P - dx * dx, (0.3 * P) ** 2));
      const tip2: [number, number] = [sg * hs, F[1] - drop], A2: [number, number] = [F[0], F[1]];
      const tip = onFront(tip2[0], tip2[1], 0);
      const side = hang(sg * aS);
      const rc = C.round * 0.4 * P, run = len(sub(side, tip)), kc = Math.min(0.45, rc / Math.max(1e-6, run));
      const lead = rc > 0 ? (() => { const d = Math.hypot(A2[0] - tip2[0], A2[1] - tip2[1]); return onFront(tip2[0] + ((A2[0] - tip2[0]) * rc) / d, tip2[1] + ((A2[1] - tip2[1]) * rc) / d, 0); })() : tip;
      const outer = rc > 0 ? clear(lerp(tip, side, kc)) : tip;
      // (how the tip moves with the point's length and with the spread, m a m: straight down with the length; out by
      // half the spread's change and up as the leading edge leans, its length kept)
      const lean = drop > 0.3 * P + 1e-9 ? dx / drop : 0;
      return {
        A2, tip2, side, tip, dPoint: [0, -(drop > 0.3 * P + 1e-9 ? P / drop : 0.3), 0] as V3, dSpread: [sg / 2, lean / 2, 0] as V3,
        at: (k: number): V3 => {
          if (rc > 0 && k <= kc) { const t = k / kc; return clear(add(add(mul(lead, (1 - t) ** 2), mul(tip, 2 * t * (1 - t))), mul(outer, t * t))); }
          return k <= 0 ? tip : clear(lerp(outer, side, (k - kc) / Math.max(1e-6, 1 - kc)));
        },
      };
    };
    const E = { [1]: edge(1), [-1]: edge(-1) } as Record<number, ReturnType<typeof edge>>;
    for (const sg of [1, -1]) {
      const ed = E[sg];
      handle({ at: add(ed.tip, mul(surf.closest(ed.tip).n, T + g)), kind: 'tip', axes: [
        { target: { part: 'collar', field: 'point' }, label: 'Point length', dir: unit(ed.dPoint), per: s * len(ed.dPoint), value: C.point, ...range('collar', 'point') },
        { target: { part: 'collar', field: 'spread' }, label: 'Spread', dir: unit(ed.dSpread), per: s * len(ed.dSpread), value: C.spread, ...range('collar', 'spread') },
      ] });
    }
    /** q kept off the stand's face by the leaf's ply and its roll, at q's own angle round the neck: a cone round the
     *  stand. (At its column's angle, the points of a leading edge leaning out, a spread's, a cutaway's, a club's, would
     *  be pushed forward onto the stand's front from beside it) */
    const offStand = (q: V3): V3 => {
      const aq = Math.atan2(q[0] - c[0], q[2] - c[2]), Np = N(aq).p;
      if (q[1] < Np[1] - 0.002 * s) return clear(q);
      const Tp = topOf(aq), f = Math.min(1, Math.max(0, (q[1] - Np[1]) / Math.max(1e-6, Tp[1] - Np[1]))), o = outOf(q);
      const need = dot(sub(lerp(Np, Tp, f), c), o) + lapLift(aq) + g + T + roll * (0.4 + 0.6 * f) - dot(sub(q, c), o);
      const r = need > 0 ? add(q, mul(o, need)) : q;
      // (the cloth's too, near the neckline; above it the cloth nearest is the neckline's rim, its normal any way at all,
      // and a point pushed along it could stand out of the leaf)
      return r[1] < Np[1] + 0.006 * s ? clear(r) : r;
    };
    const leafAngles = evenAngles(N, aL, TAU - aL + aR, hp);
    const paths = leafAngles.map((ua) => {
      const a = Math.atan2(Math.sin(ua), Math.cos(ua)), sg = a >= 0 ? 1 : -1, abs = Math.abs(a);
      const ed = E[sg], aLead = Math.abs(sg > 0 ? aL : aR);
      const Np = N(a).p, Tp = topOf(a), o = outOf(Np), so = lapLift(a);
      // where its outer edge is
      const end = abs >= aS ? hang(a) : ed.at(Math.min(1, Math.max(0, (abs - aLead) / (aS - aLead))));
      // round the stand's top and straight down to the edge, kept off the stand's face by the roll (a cone round it)
      const fold = add(Tp, add(mul(up, g), mul(o, so + 0.5 * roll)));
      const radial: V3[] = [fold];
      for (let j = 1; j <= 12; j++) radial.push(j === 12 ? end : offStand(lerp(fold, end, j / 12)));
      // (beside the middle: straight from the stand's top to the edge as seen from the front, laid over what is there; a
      // stiff collar's straight in space, its leaf flat from its fold to its point)
      const wF = C.stiff ? 0 : 1 - smooth01((abs - 0.3 * Math.PI) / (0.25 * Math.PI));
      let front: V3[] | null = null;
      if (wF > 0) {
        front = [fold];
        for (let j = 1; j <= 16; j++) {
          const v = j / 16;
          if (j === 16) { front.push(end); continue; }
          // (beside the neck, over the shoulder's top, the front sees no cloth there: the straight line, clear of it)
          const x = Tp[0] + (end[0] - Tp[0]) * v, y = Tp[1] + (end[1] - Tp[1]) * v;
          // (lifted over the stand's button where the leaves' edges pass over it: close leaves cover it, as they do)
          const bump = standButton ? (BUTTON_THICK + 0.0012) * smooth01((0.0051 * s + 0.004 * s - Math.hypot(x - standButton[0], y - standButton[1])) / (0.004 * s)) : 0;
          try { front.push(onFront(x, y, roll * (1 - v) ** 2 + bump)); } catch { front.push(clear(lerp(fold, end, v))); }
        }
      }
      return { radial, front, wF };
    });
    const R = Math.max(6, Math.round(Math.max(...paths.map((p) => pathLen(p.front ?? p.radial))) / hp));
    const cols = paths.map((p) => {
      const r = resample(p.radial, R);
      if (!p.front) return r;
      const f = resample(p.front, R);
      return r.map((q, k) => lerp(q, f[k], p.wF));
    });
    soft(Array.from({ length: R + 1 }, (_, r) => cols.map((cl) => cl[r])), false, T);
    if (style === 'buttonDown' || part.tipButtons === true) {
      // a button through each point (a button-down's; Kobina, 26 Nov: "an option for collar buttons", marked a centimetre
      // and a half up the middle of each point): 1.1 cm in from the tip along its leading edge and along its outer edge,
      // where the grid's row that far up the one and its column that far along the other meet, on the leaf's face
      const inset = 0.011 * s;
      /** the fractional step `d` back along a run of points from its first */
      const back = (pts: V3[], d: number) => {
        let run = 0;
        for (let i = 1; i < pts.length; i++) { const seg = len(sub(pts[i], pts[i - 1])); if (run + seg >= d) return i - 1 + (d - run) / Math.max(1e-9, seg); run += seg; }
        return pts.length - 1;
      };
      const at = (j: number, i: number): V3 => {
        const j0 = Math.min(cols.length - 2, Math.max(0, Math.floor(j))), i0 = Math.min(R - 1, Math.max(0, Math.floor(i))), fj = j - j0, fi = i - i0;
        return lerp(lerp(cols[j0][i0], cols[j0 + 1][i0], fj), lerp(cols[j0][i0 + 1], cols[j0 + 1][i0 + 1], fj), fi);
      };
      for (const k of [0, cols.length - 1]) {
        const dir = k === 0 ? 1 : -1;
        const i = R - back([...cols[k]].reverse(), inset);
        const edgeRun = Array.from({ length: Math.min(cols.length, 12) }, (_, m) => cols[k + dir * m][R]);
        const j = k + dir * back(edgeRun, inset);
        const p = at(j, i), e = 0.5;
        let n = unit(cross(sub(at(j + e, i), at(j - e, i)), sub(at(j, Math.min(R, i + e)), at(j, Math.max(0, i - e)))));
        if (dot(n, surf.closest(p).n) < 0) n = mul(n, -1);
        rigid(`button.collar.${k ? 'R' : 'L'}`, add(p, mul(n, T + 0.0003)), n, 0.0045 * s);
      }
    }
  };

  /** a placket down the front's middle from the neckline (its top following it, under the collar's stand) to the hem
   *  or, a polo's, `drop` down the chest; its buttons the trade's: a shirt's 18 ligne, the first 7.3 cm under the band
   *  and 8.5 cm apart; a polo's two or three, the first 2.4 cm down */
  const placket = (part: RecipePart) => {
    const { N, angleAt } = neckline(), hem = opening('hem');
    // (a French front's (a camp shirt's, the reference beach shirts'): no band, the buttons on the front's own edge)
    const short = part.length === 'short', w = placketW, french = part.style === 'french';
    const topAt = (x: number) => N(angleAt(x)).p[1] - 0.0015 * s;
    // (an open collar's V (make.ts): its point, the lowest of the front's neckline between the stand's ends; the
    // neckline's front as it was closed, for the buttons, its depth over it)
    const loop = opening('neck').p;
    const V = opened ? loop.filter((q) => q[2] > 0 && Math.abs(q[0]) < 0.04 * s).reduce((m, q) => (q[1] < m[1] ? q : m)) : null;
    const yN = V ? V[1] + opened!.depth * s : N(0).p[1];
    const front = hem.p.filter((q) => q[2] > 0), under = front.filter((q) => Math.abs(q[0]) <= w);
    const hemTop = (under.length ? under : front).reduce((m, q) => (q[1] > m[1] ? q : m))[1];
    const bottom = short ? yN - (Number(part.drop) || 0.14) * s : hemTop + 0.004 * s;
    const nX = Math.max(3, Math.round(w / hp));
    if (V) {
      // open: from the V's point up, the over front's own, along its edge to the stand's end (the reference's: the
      // placket's band up the V's one side, the other front's edge plain); under it as closed. Along the edge as made,
      // the neckline's run from the V's point to the over end (a straight line from one to the other left the edge as it
      // bowed over the chest, and the band stepped off it), each point on the cloth nearest it (a ray from the front at
      // the edge passed through the V)
      const ov = Math.sign(opened!.over), in1 = 0.0012 * s;
      const n = loop.length, iv = loop.indexOf(V);
      const x0 = Math.min(opened!.over, opened!.under, opened!.vx) * s - 0.003 * s, x1 = Math.max(opened!.over, opened!.under, opened!.vx) * s + 0.003 * s;
      const inV = (q: V3) => q[2] > 0 && q[0] > x0 && q[0] < x1;
      // (the run either way round the loop from the V's point; the over front's ends at the over end's side)
      const runOf = (dir: number) => { const r: V3[] = [V]; for (let k = 1; k < n; k++) { const q = loop[(((iv + dir * k) % n) + n) % n]; if (!inV(q)) break; r.push(q); } return r; };
      const run = [runOf(1), runOf(-1)].find((r) => Math.sign(r[r.length - 1][0]) === ov) ?? runOf(1);
      /** the over front's edge at y: its x and z (straight on past its ends) */
      const edgeAt = (y: number): [number, number] => {
        let k = 0;
        while (k < run.length - 2 && run[k + 1][1] < y) k++;
        const a = run[k], b = run[k + 1] ?? a, f = (y - a[1]) / Math.max(1e-6, b[1] - a[1]);
        return [a[0] + (b[0] - a[0]) * f, a[2] + (b[2] - a[2]) * f];
      };
      const xO = run[run.length - 1][0];
      const offs = Array.from({ length: nX + 1 }, (_, j) => (ov > 0 ? in1 + ((w - in1) * j) / nX : -w + ((w - in1) * j) / nX));
      const tops = offs.map((o) => { let y = topAt(xO + o); y = topAt(edgeAt(y)[0] + o); return y; });
      const nY = Math.max(2, Math.round((Math.max(...tops) - bottom) / hp));
      if (!french) soft(Array.from({ length: nY + 1 }, (_, i) => offs.map((o, j) => {
        const y = tops[j] + ((bottom - tops[j]) * i) / nY;
        if (y <= V[1]) return lift(face('front', -w / 2 + (w * j) / nX, y));
        const [ex, ez] = edgeAt(y);
        return lift(surf.closest([ex + o, y, ez]));
      })), false, PART_THICK * 1.3);
    } else {
      const nY = Math.max(2, Math.round((yN - bottom) / hp));
      if (!french) soft(Array.from({ length: nY + 1 }, (_, i) => Array.from({ length: nX + 1 }, (_, j) => {
        const x = -w / 2 + (w * j) / nX, top = topAt(x);
        return lift(face('front', x, top + ((bottom - top) * i) / nY));
      })), false, PART_THICK * 1.3);
    }
    if (french && !short && !V) {
      // a French front's edge (Kobina, 26 Nov: the beach shirt "has a button placket"; a camp shirt's front is faced
      // inside, its edge alone showing): the over front's fold from the V's point, where its lapel's fold ends, across
      // to its edge past the middle (the open collar's vx) and straight down to the hem, a roll as the lapel's
      const xE = -lapSign * (w / 2), yV = N(0).p[1], rr = 0.0016 * s;
      const nE = Math.max(8, Math.round((yV - hemTop) / Math.min(hp, fine(0.006))));
      const path = Array.from({ length: nE + 1 }, (_, i) => {
        const y = yV - ((yV - hemTop - 0.002 * s) * i) / nE, x = xE * smooth01((yV - y) / (0.025 * s)), q = face('front', x, y);
        return add(q.p, mul(q.n, 0.75 * (PART_GAP + PART_THICK)));
      });
      out.push({ built: tube(path, (f) => rr * Math.min(1, 0.4 + 6 * f), island++), mat: 0 });
    }
    const r = (Number(part.button) || 0.0057) * s;
    let first: number, last: number, n: number;
    if (short) { n = Number(part.buttons ?? 2); first = yN - 0.024 * s; last = bottom + 0.024 * s; }
    else {
      // (open, from the first done up: OPEN_NECK.first)
      first = yN - (V ? OPEN_NECK.first : french ? CAMP_FIRST : SHIRT_FIRST) * s;
      const gap = (Number(part.gap) || 0.085) * s;
      n = Number(part.buttons ?? Math.max(2, Math.floor((first - (bottom + 0.05 * s)) / gap) + 1));
      last = part.buttons ? bottom + 0.06 * s : first - gap * (n - 1);
    }
    for (let k = 0; k < n; k++) {
      const y = first + ((last - first) * k) / Math.max(1, n - 1);
      // (open, those over the V's point are undone, on the under front's edge folded under it: not drawn)
      if (V && y > V[1] - r) continue;
      const q = face('front', 0, y);
      btn(`button.${k + 1}`, add(lift(q, french ? 1 : 1.3), mul(q.n, 0.0002)), q.n, r, part.metal === true);
    }
    // (its handles: its width at its edge, a short one's length at its foot)
    const yE = short ? (V ? bottom + 0.02 * s : (yN + bottom) / 2) : yN - 0.12 * s;
    handle({ at: lift(face('front', w / 2, yE), 2), kind: 'width', axes: [{ target: { part: 'placket', field: 'width' }, label: 'Placket width', dir: [1, 0, 0], per: s / 2, value: w / s, ...range('placket', 'width') }] });
    if (short) handle({ at: lift(face('front', 0, bottom), 2), kind: 'length', axes: [{ target: { part: 'placket', field: 'drop' }, label: 'Placket length', dir: [0, -1, 0], per: s, value: Number(part.drop) || 0.14, ...range('placket', 'drop') }] });
  };

  /** a uniform's patch pocket (UNIFORM_POCKET; the Ghana police shirts', measured on their Blender mannequin, 180 cm):
   *  `size` [w, h], its middle `x` out from the front's middle and its top `top` under the armpit, or (`at` 'lower', a
   *  shirt worn out's) its foot `above` the hem; turned `tilt` degrees, its outer side lower; standing off on gussets
   *  (`bellows`); a box pleat down its middle (`pleat`); a zip down its inner edge (`zip`, the GD's); its flap
   *  (`flap`: straight, chamfer, arcs (two arcs meeting at a point under its button) or side (a tall flap down its
   *  inner side, sewn by the placket, lying outward over it)) `flapSize` [w, h], its middle `flapX` outward of the
   *  pocket's; a button on it (`button`, in metal with `metal`) */
  const uniformPocket = (part: RecipePart, sg: number) => {
    const lower = part.at === 'lower', num = (k: string, d: number) => (part[k] === undefined ? d : Number(part[k]));
    const pair = (k: string, d: [number, number]): [number, number] => (Array.isArray(part[k]) ? (part[k] as number[]).map(Number) as [number, number] : d);
    // (across as the reference's share of the chest: its mannequin's armpit at UNIFORM.armpitX, the wearer's at its own;
    // its outer edge kept on the front, short of the side's turn, where a ray from the front grazed the cloth or met
    // the sleeve)
    const kx = Math.abs(B.lm('armpit.L')[0] - B.lm('armpit.R')[0]) / 2 / UNIFORM.armpitX;
    // (down as the reference's share of the torso, armpit to crotch: Adam's man's is 0.87 of the mannequin's, and
    // the mannequin's 16.9 cm pocket came down to his belt)
    const yArm = Math.min(B.lm('armpit.L')[1], B.lm('armpit.R')[1]);
    const kv = Math.min(1.1, Math.max(0.8, (yArm - B.lm('crotch')[1]) / UNIFORM.torso));
    let [pw, ph] = pair('size', lower ? [0.144, 0.168] : [0.123, 0.169]).map((x, i) => x * (i ? kv : kx));
    let xm = num('x', lower ? 0.126 : 0.13) * kx;
    const xc0 = sg * xm, yc0 = lower ? 0 : yArm - num('top', 0.028) * kv - ph / 2;
    /** how far a flap may reach past the pocket's outer edge (its 6 mm, no further than the chest faces the front) */
    let room = 0.006 * s;
    // (its outer edge where the chest still faces the front, at its top, middle and foot: the mannequin's reaches round
    // the chest's side; a ray from the front further out grazes the side or meets the sleeve)
    if (!lower) {
      const zMid = face('front', xc0, yc0).p[2];
      const facing = (x: number) => [yc0 + ph / 2 - 0.005 * s, yc0, yc0 - ph / 2].every((y) => { const q = surf.ray([sg * x, y, box.z1 + 0.5], [0, 0, -1]); return !!q && q.n[2] > 0.2 && q.p[2] > zMid - 0.06 * s; });
      let edge = xm;
      while (edge < xm + pw && facing(edge + 0.003 * s)) edge += 0.003 * s;
      if (xm + pw / 2 > edge) { const x0 = xm - pw / 2; pw = Math.max(0.6 * pw, edge - x0); xm = x0 + pw / 2; }
      room = Math.max(0, Math.min(room, edge - xm - pw / 2));
    }
    const xc = sg * xm;
    let yc: number;
    if (lower) {
      // (its foot over the hem's front under it, the highest there: a shirttail's curve)
      const hem = opening('hem').p.filter((q) => q[2] > 0), under = hem.filter((q) => Math.abs(q[0] - xc) < pw / 2);
      yc = Math.max(...(under.length ? under : hem).map((q) => q[1])) + num('above', 0.046) * s + ph / 2;
    } else yc = yc0;
    // (outer side lower: the wearer's left's turned clockwise as seen from the front)
    const ang = (-sg * num('tilt', 0) * Math.PI) / 180, ca = Math.cos(ang), sa = Math.sin(ang);
    const xy = (u: number, v: number): [number, number] => [xc + u * ca - v * sa, yc + u * sa + v * ca];
    const on = (u: number, v: number) => { const [x, y] = xy(u, v); return face('front', x, y); };
    const step = Math.min(hp, fine(0.006)), nA = Math.max(4, Math.round(pw / step)), nV = Math.max(4, Math.round(ph / step));
    /** the cloth at (u, v) lifted `k` plies over the highest of it round there (a drape's crease under a pocket on the
     *  chest's side stood through it between its points) */
    // (lifted along the pocket's own normal, the cloth's over it: along each point's own, a crease's flanks turned the
    // grid over itself and its underside stood in front)
    let nSum: V3 = [0, 0, 0];
    for (let a = 0; a <= 4; a++) for (let b = 0; b <= 4; b++) nSum = add(nSum, on(-pw / 2 + (pw * a) / 4, -ph / 2 + (ph * b) / 4).n);
    const nP = unit(nSum);
    const over = (u: number, v: number, k: number) => {
      const q = on(u, v);
      let m = 0;
      // (a hit more than a centimetre over it is another piece of cloth, the sleeve's: not the cloth under the pocket)
      for (const a of [-1, -0.5, 0, 0.5, 1]) for (const b of [-1, -0.5, 0, 0.5, 1]) if (a || b) { const d = dot(sub(on(u + a * step, v + b * step).p, q.p), nP); if (d < 0.01 * s) m = Math.max(m, d); }
      return { p: add(q.p, mul(nP, m + k * (PART_GAP + PART_THICK))), n: nP, q };
    };
    // (a number its foot's depth off the cloth, its top's 0.4 of it: a worn-out shirt's lower pockets shallower than a
    // cargo's, the thighs rising into them in a squat)
    const deep = typeof part.bellows === 'number' && part.bellows > 0 ? part.bellows : 0, gusset = part.bellows === true || deep > 0;
    const inner = -sg, [dTop, dFoot] = (deep ? [0.4 * deep, deep] : PART_SIZE.bellows).map((x) => x * s), wall = 0.004 * s;
    /** how far its face stands off the cloth at (u, v): a bellows' on its gussets, deeper at its foot */
    const standOff = (u: number, v: number) => {
      if (!gusset) return 0;
      const inside = Math.min(1, (pw / 2 - Math.abs(u)) / wall, (v + ph / 2) / wall);
      return Math.max(0, inside) * (dTop + (dFoot - dTop) * Math.min(1, (ph / 2 - v) / ph));
    };
    const us = Array.from({ length: nA + 1 }, (_, j) => -pw / 2 + (pw * j) / nA);
    soft(seat(Array.from({ length: nV + 1 }, (_, i) => us.map((u) => {
      const v = ph / 2 - (ph * i) / nV, o = over(u, v, 1);
      return add(o.p, mul(o.n, standOff(u, v)));
    })), ALL), false, PART_THICK, false, 'pocket');
    // (the flap's top 4 mm over the pocket's: the mannequin's)
    const top = ph / 2 + 0.004 * s;
    if (part.pleat === true && !gusset) {
      // (a box pleat sewn flat down its middle: a strip a ply over the pocket, its folds its edges)
      const hw = 0.016 * s, nP = Math.max(2, Math.round((2 * hw) / step));
      soft(Array.from({ length: nV + 1 }, (_, i) => Array.from({ length: nP + 1 }, (_, j) => over(-hw + (2 * hw * j) / nP, ph / 2 - (ph * i) / nV, 2).p)), false, PART_THICK, false, 'pocket');
    }
    if (part.zip === true) {
      // (its zip down the inner edge, 1.1 cm in from just under its top, 12.3 cm of the mannequin's pocket (as the
      // pocket is, down): the tape a strip on the pocket, the teeth a metal bead along it, the slider at the top)
      const uz = inner * (pw / 2 - 0.011 * s), z0 = ph / 2 - 0.004 * s, z1 = z0 - 0.123 * kv, tw = 0.0095 * s;
      const nZ = Math.max(8, Math.round((z0 - z1) / Math.min(step, fine(0.004))));
      soft(Array.from({ length: nZ + 1 }, (_, i) => [-tw, 0, tw].map((du) => over(uz + du, z0 - ((z0 - z1) * i) / nZ, 2).p)), false, PART_THICK, false, 'zip');
      const path = Array.from({ length: nZ + 1 }, (_, i) => over(uz, z0 - ((z0 - z1) * i) / nZ, 3).p);
      out.push({ built: tube(path, () => 0.0018 * s, island++), mat: 3 });
      const o = over(uz, z0 - 0.006 * s, 3.2);
      metal('zip.slider', lathe(o.p, o.n, [[0, 0.0026 * s], [0.0042 * s, 0.0024 * s], [0.0046 * s, 0.0008 * s], [0.0042 * s, 0], [0, 0]], 10));
    }
    const flap = String(part.flap ?? 'none');
    if (flap === 'none') return;
    const side = flap === 'side';
    const [fw0, fh] = pair('flapSize', side ? [0.055, (ph + 0.006 * s) / kv] : [pw / kx + 0.006, 0.065]).map((x, i) => x * (i ? kv : kx));
    // (its middle: a side flap's against the pocket's inner edge, else `flapX` outward of the pocket's; no wider than
    // the pocket allows past its edge)
    // (beside a zip: from 1.1 cm outside it to 6 mm past the pocket's outer edge, the zip left showing: the mannequin's
    // flap 10.2 to 21.6 cm over its pocket's 8 to 21, its zip at 9.1)
    // (past the chest's turn its rays grazed the side, and its outer end came out in steps)
    const fw = side ? fw0 : Math.min(fw0, pw + room - (part.zip === true ? 0.022 * s : 0));
    const fu = side ? inner * (pw / 2 - fw / 2 + 0.003 * s) : Math.max(-pw / 2 - room + fw / 2, Math.min(pw / 2 + room - fw / 2, part.zip === true ? -inner * (pw / 2 + room - fw / 2) : -inner * num('flapX', 0) * kx));
    // (its foot down from its top at a share across it: square, its corners cut 45° (the mannequin's 1.6 cm), two arcs
    // to a point at its middle)
    const cut = 0.016 * s, dip = 0.018 * s;
    const footAt = (t: number) => {
      const e = Math.min(t, 1 - t) * fw;
      if (flap === 'chamfer') return fh - Math.max(0, cut - e);
      if (flap === 'arcs') return fh - dip * Math.abs(2 * t - 1) ** 1.6;
      return fh;
    };
    // (a ply and a little over the pocket, its middle a little fuller: it stood 3.2 mm off the pocket and 1.4 more at
    // its middle, a box; the mannequin's lies 2.2 mm over its pocket)
    const lyft = 2.1 + (gusset ? dTop / (PART_GAP + PART_THICK) : 0);
    const nF = Math.max(4, Math.round(fw / step)), nR = Math.max(3, Math.round(fh / step));
    // (its columns from its top to its own foot: the grid's border its outline, its point a grid point)
    const fl = Array.from({ length: nR + 1 }, (_, i) => Array.from({ length: nF + 1 }, (_, j) => {
      const t = j / nF, u = fu - fw / 2 + fw * t, v = top - (footAt(t) * i) / nR;
      return over(u, v, lyft + (side ? 0 : 0.3 * Math.sin((Math.PI * i) / nR))).p;
    }));
    // (sewn along its top; a side flap's also down its inner edge, by the placket)
    soft(seat(fl, { top: true, ...(side ? (inner < 0 ? { left: true } : { right: true }) : {}) }), false, PART_THICK, false, 'flap');
    if (part.button === true && !side) {
      const o = over(fu, top - footAt(0.5) + 0.012 * s, lyft + 1.2);
      btn(`button.flap.${lower ? 'lower.' : ''}${sg > 0 ? 'L' : 'R'}`, o.p, o.n, (Number(part.buttonSize) || 0.0068) * s, part.metal === true);
    }
  };

  // (the parts others lie over first: a cord over its waistband or its hood, a zip over its hem band and up its collar)
  const FIRST = ['collar', 'hood', 'waistband', 'hemBand'];
  const ordered = [...I.parts.filter((p) => FIRST.includes(p.kind)), ...I.parts.filter((p) => !FIRST.includes(p.kind))];
  // (a part in a look of its own: its cloth's pieces in its material, its buttons and its metal as they are)
  const looks = partLooks(I.parts);
  let lookOf = -1, from = 0;
  const ownLook = () => { if (lookOf >= 0) for (let k = from; k < out.length; k++) if (out[k].mat === 0 && !out[k].rigid) out[k].mat = PART_MATERIALS.length + lookOf; };
  for (const part of ordered) {
    ownLook();
    lookOf = looks.findIndex((l) => l.part === part);
    from = out.length;
    switch (part.kind) {
      case 'placket': placket(part); break;
      case 'collar': {
        const neck = opening('neck'), n = neck.p.length;
        const c = mul(neck.p.reduce((a, q) => add(a, q), [0, 0, 0] as V3), 1 / n);
        // the loop's front: its point nearest the midline in front (the crew's front, a V's point)
        let f = 0;
        neck.p.forEach((q, i) => { if (q[2] > c[2] && Math.abs(q[0]) < Math.abs(neck.p[f][0]) + (neck.p[f][2] > c[2] ? 0 : 1)) f = i; });
        const around = (i: number) => Math.abs(Math.atan2(neck.p[i][0] - c[0], neck.p[i][2] - c[2])) / Math.PI; // 0 the front, 1 the back
        // the points in order from the front round the back to the front, the front's own left out (open there)
        const order = Array.from({ length: n - 1 }, (_, k) => (f + 1 + k) % n);
        const style = String(part.style ?? 'point') === 'shirt' ? 'point' : String(part.style ?? 'point');
        if (COLLARS[style]) {
          shirtCollar(part, collarOf(part), style);
        } else if (style === 'camp') {
          // (the reference beach shirts' (CAMP; it was a flat strip on the cloth round the neckline and down the V,
          // a sailor's collar): the V's sides are the lapels' folds, each front's edge turned back over the chest from
          // the first button, widening to the gorge; above the gorges the collar, a stand up the neck and its leaf
          // rolled over it and down, round the back to its points over the lapels' tops)
          const E = evenLoop('neck', 0.006 * s), m = E.length, Lp = { p: E.map((q) => q.p), into: E.map((q) => q.into) };
          const at = (k: number) => ((k % m) + m) % m;
          const cc = mul(Lp.p.reduce((a, q) => add(a, q), [0, 0, 0] as V3), 1 / m);
          const yG = Math.max(...Lp.p.map((q) => q[1])) - CAMP.gorge * s;
          const inV = (i: number) => Lp.p[at(i)][2] > cc[2] && Lp.p[at(i)][1] < yG;
          let iv = -1;
          Lp.p.forEach((q, i) => { if (inV(i) && (iv < 0 || q[1] < Lp.p[iv][1])) iv = i; });
          // (on a neck with no V, a crew's: round it all from the throat, its points meeting there, no lapels. It made
          // nothing there once the lapels came, the Make section's collar on a tee)
          if (iv < 0) Lp.p.forEach((q, i) => { if (q[2] > cc[2] && (iv < 0 || Math.abs(q[0] - cc[0]) < Math.abs(Lp.p[iv][0] - cc[0]))) iv = i; });
          if (iv < 0) break;
          let a = iv, b = iv;
          while (a > iv - m && inV(a - 1)) a--;
          while (b < iv + m && inV(b + 1)) b++;
          // (the V's runs from its point up to each gorge; the collar's from the one gorge round the back to the other)
          const runs = [Array.from({ length: b - iv + 1 }, (_, k) => at(iv + k)), Array.from({ length: iv - a + 1 }, (_, k) => at(iv - k))];
          const arc = Array.from({ length: m - (b - a) + 1 }, (_, k) => at(b + k));
          // the lapels: each a strip out over the chest from its fold, nothing at the first button, widening straight to
          // its point `lapel` out `lapelDown` under the gorge, and from there in to the notch at the gorge (its top);
          // its fold a roll along the V's side
          for (const run of runs) {
            if (run.length < 2) continue;
            const cr = [0];
            for (let k = 1; k < run.length; k++) cr.push(cr[k - 1] + len(sub(Lp.p[run[k]], Lp.p[run[k - 1]])));
            const total = cr[cr.length - 1], dn = Math.min(0.6 * total, CAMP.lapelDown * s), pk = total - dn;
            const wAt = new Map(run.map((i, k) => {
              const d = cr[k];
              const w = d <= pk ? CAMP.lapel * s * (d / Math.max(1e-6, pk)) : CAMP.lapel * s + (CAMP.notch - CAMP.lapel) * s * ((d - pk) / Math.max(1e-6, dn));
              return [i, Math.max(0.002 * s, w)];
            }));
            soft(fromOpening(Lp, run, (i) => wAt.get(i)!, 1.5), false, PART_THICK, false, 'lapel');
            const rr = CAMP.roll * s, path = run.map((i) => add(add(Lp.p[i], mul(surf.closest(Lp.p[i]).n, 0.75 * (PART_GAP + PART_THICK))), mul(Lp.into[i], -0.25 * rr)));
            out.push({ built: tube(path, (f) => rr * Math.min(1, 0.3 + 4 * f), island++), mat: 0 });
          }
          // the collar: its stand up from the neckline, kept off the neck; its leaf from the stand's top over it, down
          // to the neckline and on out over the cloth, its points over the lapels' tops (lifted over them), turned out
          const aOf = (i: number) => Math.abs(Math.atan2(Lp.p[i][0] - cc[0], Lp.p[i][2] - cc[2])) / Math.PI; // 0 the front, 1 the back
          // (the stand a fold's down the V and over the neck's sides, where the neckline is highest, rising round the back)
          const top = arc.reduce((m, i) => (Lp.p[i][1] > Lp.p[m][1] ? i : m), arc[0]), aN = aOf(top);
          const rim = (i: number) => smooth01((aOf(i) - aN) / Math.max(1e-3, 0.85 - aN));
          const up: V3 = [0, 1, 0], neckZone = B.regionsOf(['neck', 'torso']);
          const hS = (i: number) => (CAMP.stand[0] + (CAMP.stand[1] - CAMP.stand[0]) * rim(i) ** 0.6) * s;
          const off = (q: V3) => { const hh = B.nearest(q, 0.1, neckZone); return hh ? hh.d : 0.01; };
          const standAt = (i: number, f: number): V3 => {
            const q = add(Lp.p[i], mul(up, hS(i) * f - 0.004 * s)), c0 = off(Lp.p[i]) + PART_GAP + PART_THICK;
            const hh = B.nearest(q, 0.1, neckZone);
            return hh && hh.d < c0 ? add(q, mul(hh.n, c0 - hh.d)) : q;
          };
          const nS = Math.max(2, Math.round((CAMP.stand[1] * s) / hp));
          soft(Array.from({ length: nS + 1 }, (_, r) => arc.map((i) => standAt(i, r / nS))), false, COLLAR_THICK);
          // (its leaf: round the back from the stand's top down to `fall` (its width past the neckline the fall less the
          // stand); down the V, lying on the chest, from the notch at the gorge out to its point `pointUp` above it, as
          // wide on up the V and over the neck's side, and narrowing round the back of the neck to the back's)
          const cum = [0];
          for (let k = 1; k < arc.length; k++) cum.push(cum[k - 1] + len(sub(Lp.p[arc[k]], Lp.p[arc[k - 1]])));
          const kTop = arc.indexOf(top), total = cum[cum.length - 1];
          /** the way along the neckline from the nearer gorge, and from the nearer of the neck's sides (its highest) */
          const fromEnd = (k: number) => Math.min(cum[k], total - cum[k]);
          const dSide = Math.min(cum[kTop], total - cum[kTop]);
          const wPoint = CAMP.point * s, wNotch = CAMP.notch * s, up1 = Math.min(0.5 * dSide, CAMP.pointUp * s);
          // (from its point narrowing to the fall at the neck's side: held wide past it, the leaf lay over the shoulders'
          // backs as a shelf)
          const wF = (i: number) => {
            const k = arc.indexOf(i), d = fromEnd(k), wBack = Math.max(0.006 * s, CAMP.fall * s - hS(i));
            if (d <= up1) return wNotch + (wPoint - wNotch) * smooth01(d / Math.max(1e-6, up1));
            return wBack + (wPoint - wBack) * (1 - smooth01((d - up1) / Math.max(1e-6, dSide - up1)));
          };
          const tipOf = (i: number) => 1 - smooth01((fromEnd(arc.indexOf(i)) - up1) / Math.max(1e-6, dSide - up1));
          const way = (i: number): V3 => unit(add(Lp.into[i], mul([Math.sign(Lp.p[i][0] - cc[0]) || 1, 0, 0], CAMP.spread * tipOf(i))));
          const radial = (i: number) => unit([Lp.p[i][0] - cc[0], 0, Lp.p[i][2] - cc[2]]);
          const lip = (f: number) => arc.map((i) => add(standAt(i, f), mul(radial(i), PART_GAP + COLLAR_THICK)));
          soft([lip(1), lip(0.6), lip(0.25), ...fromOpening(Lp, arc, wF, 3, way)], false, COLLAR_THICK, false, 'collar');
        } else {
          // the blouse's (`blouse`; every collar until ADR-0037): a stand up the neck from the neckline, and the fall
          // from its top down over it and out over the yoke, open at the front by the gap, its points longer
          const up: V3 = [0, 1, 0], neckZone = B.regionsOf(['neck', 'torso']);
          const hAt = (i: number) => (PART_SIZE.collarStandFront + (PART_SIZE.collarStand - PART_SIZE.collarStandFront) * around(i)) * s;
          const nS = Math.max(1, Math.round(PART_SIZE.collarStand * s / h));
          const off = (q: V3) => { const hh = B.nearest(q, 0.1, neckZone); return hh ? hh.d : 0.01; };
          const standAt = (i: number, t: number): V3 => {
            // up from the neckline, kept outside the cloth at the rim and off the neck's skin by what it is there
            const q = add(neck.p[i], mul(up, hAt(i) * t - 0.004 * s)), c0 = off(neck.p[i]) + PART_GAP + PART_THICK;
            const hh = B.nearest(q, 0.1, neckZone);
            return hh && hh.d < c0 ? add(q, mul(hh.n, c0 - hh.d)) : q;
          };
          const all = Array.from({ length: n }, (_, i) => i);
          soft(Array.from({ length: nS + 1 }, (_, r) => all.map((i) => standAt(i, r / nS))), true);
          const gap = PART_SIZE.collarGap * s;
          const open = order.filter((i) => Math.hypot(neck.p[i][0], 0) > gap / 2 || neck.p[i][2] < c[2]);
          const wAt = (i: number) => (PART_SIZE.collarFall + (PART_SIZE.collarPoint - PART_SIZE.collarFall) * smooth01((0.35 - around(i)) / 0.35)) * s;
          // (the points spread: near the front each column leans away from the midline, up to as far out as down)
          const spread = (i: number): V3 => unit(add(neck.into[i], mul([Math.sign(neck.p[i][0]) || 1, 0, 0], smooth01((0.3 - around(i)) / 0.3))));
          const fall = fromOpening(neck, open, wAt, 3, spread);
          const radial = (i: number) => unit([neck.p[i][0] - c[0], 0, neck.p[i][2] - c[2]]);
          const lip = (t: number) => open.map((i) => add(standAt(i, t), mul(radial(i), PART_GAP + PART_THICK)));
          soft([lip(1), lip(0.5), ...fall]);
        }
        break;
      }
      case 'cuffs': {
        // the sleeve gathered into it (gatherSleeve, above); the cuff a smooth band round it, its rows fitted to the
        // cloth's girth (round the level's 2.2 cm vertices it was an octagon). A shirt's barrel cuff (the reference's):
        // lapped at the back of the wrist in line with the little finger, its over end's corners rounded and its
        // button through it, a sleeve placket (the gauntlet) above the lap with its own small button; a rib's a ring
        const rib = part.style === 'rib', H = cuffHeight(part) * s, T = rib ? PART_THICK * 1.3 : COLLAR_THICK;
        for (const sd of ['L', 'R'] as const) {
          if (!built.openings.some((o) => o.name === `cuff.${sd}`)) continue;
          const L = opening(`cuff.${sd}`), sg = sd === 'L' ? 1 : -1;
          const c = mul(L.p.reduce((a, q) => add(a, q), [0, 0, 0] as V3), 1 / L.p.length);
          const axis = unit(sub(B.lm(`elbow.${sd}`), B.lm(`wrist.${sd}`))), [fz, fx] = frameOf(axis, [0, 0, 1]);
          const dirOf = (a: number): V3 => add(mul(fz, Math.cos(a)), mul(fx, Math.sin(a)));
          // (the opening's height up the arm by angle: the cuff's foot follows it, 3 mm past the sleeve's end)
          const foot = loopCurve({ p: L.p, into: L.into }, c, fx, fz);
          const footH = (a: number) => dot(sub(foot(a).p, c), axis);
          // (the cloth's distance from the forearm's line by angle at a height: its first three harmonics of 24 rays)
          const K = 24, girth = new Map<number, number[]>();
          const fit = (hh: number) => {
            const key = Math.round(hh * 2000), hit = girth.get(key);
            if (hit) return hit;
            const ctr = add(c, mul(axis, hh)), rs = Array.from({ length: K }, (_, k) => { const q = surf.ray(ctr, dirOf((2 * Math.PI * k) / K)); return q ? len(sub(q.p, ctr)) : NaN; });
            const ok = rs.filter((x) => Number.isFinite(x)), m0 = ok.length ? ok.reduce((a, x) => a + x, 0) / ok.length : 0.04 * s;
            const r = rs.map((x) => (Number.isFinite(x) ? x : m0)), co = [m0];
            for (let m = 1; m <= 3; m++) { let a = 0, b2 = 0; r.forEach((x, k) => { a += x * Math.cos((2 * Math.PI * m * k) / K); b2 += x * Math.sin((2 * Math.PI * m * k) / K); }); co.push((2 * a) / K, (2 * b2) / K); }
            girth.set(key, co);
            return co;
          };
          const rho = (hh: number, a: number) => { const co = fit(hh); let x = co[0]; for (let m = 1; m <= 3; m++) x += co[2 * m - 1] * Math.cos(m * a) + co[2 * m] * Math.sin(m * a); return x; };
          /** the cuff's surface at angle a, `up` from its foot, `more` further out */
          const at = (a: number, up: number, more = 0): V3 => {
            const hh = footH(a) - 0.003 * s + up, ctr = add(c, mul(axis, hh));
            return add(ctr, mul(dirOf(a), rho(Math.max(hh, footH(a) + 0.002 * s), a) + PART_GAP + T + more));
          };
          // (round it at 6 mm at most: at the level's part step, 1.6 cm, a 25 cm cuff was a 16-sided tube)
          const nH = Math.max(4, Math.round(H / hp)), r0 = fit(footH(0) + H / 2)[0], step = Math.min(hp, fine(0.006)) / r0;
          // (the lap's line: the back of the wrist, turned a little out)
          const back = dot(add(mul([0, 0, -1], 0.94), mul([sg, 0, 0], 0.34)) as V3, fz), side = dot(add(mul([0, 0, -1], 0.94), mul([sg, 0, 0], 0.34)) as V3, fx);
          const aP = Math.atan2(side, back);
          // (its handle: its height, at its top edge's front)
          handle({ at: at(0, H, T + PART_GAP), kind: 'height', axes: [{ target: { part: 'cuffs', field: 'height' }, label: 'Cuff height', dir: axis, per: s, value: cuffHeight(part), ...range('cuffs', 'height') }] });
          if (rib) {
            // (a rib cuff's foot folded round the sleeve's end: a roll from the sleeve's inside to the cuff's face, under
            // the sleeve's own edge. A band over the sleeve alone ended 3 mm under it, and seen up the sleeve its rim and
            // the sleeve's were two rings, the hoodie's, Kobina's 26 Nov. A shirt's cuff has none, its tip as cut: "there
            // is a round ring you put at the tip of the long sleeve shirt cuff. please remove it and leave the [t]ip as
            // is. it's needless", Kobina's 27 Nov)
            const rF = 0.5 * (CLOTH_THICK + PART_GAP + T), nF = Math.max(16, Math.round((2 * Math.PI) / step));
            const fold = Array.from({ length: nF }, (_, k) => at((2 * Math.PI * k) / nF, 0, -rF));
            // (its ring and its fold the rib's knit, its ribs along the arm: look.ts KNIT_RIB)
            out.push({ built: tube([...fold, fold[0], fold[1]], () => rF, island++), mat: 0, name: 'ribBandFold' });
            const M = Math.max(12, Math.round((2 * Math.PI) / step)), as = Array.from({ length: M }, (_, k) => (2 * Math.PI * k) / M);
            soft(Array.from({ length: nH + 1 }, (_, r) => as.map((a) => at(a, (H * r) / nH))), true, T, false, 'ribBand');
            continue;
          }
          const lapA = (CUFF.lap * s) / r0, a0 = aP - lapA / 2, sweep = 2 * Math.PI + lapA, M = Math.max(16, Math.round(sweep / step)), rr = CUFF.corner * s;
          const cols = Array.from({ length: M + 1 }, (_, k) => {
            const u = (sweep * k) / M, a = a0 + u;
            // (the over end a ply out over the under; its corners rounded)
            const over = (T + PART_GAP) * smooth01((u - 2 * Math.PI + 0.25) / 0.25);
            const d = (sweep - u) * r0, cut = d < rr ? rr - Math.sqrt(Math.max(0, rr * rr - (rr - d) ** 2)) : 0;
            return Array.from({ length: nH + 1 }, (_, r) => at(a, cut + ((H - 2 * cut) * r) / nH, over));
          });
          soft(Array.from({ length: nH + 1 }, (_, r) => cols.map((cl) => cl[r])), false, T);
          // the sleeve's end taken up inside the cuff, to CUFF.sleeveIn of its height under its top: the sleeve under
          // the cuff drawn up into that, each vertex onto the sleeve's own surface at its new height (as made: off the
          // skin, under the cuff), its inside with its outside; worked out now, done once every part is made on the
          // sleeve. Its end showed just inside the cuff's tip, an inner cuff (Kobina's 27 Nov: "remove the inner cuff.
          // if it's the sleeve extending to that area, then cut it short so it doesn't reach there"); half way, not to
          // the cuff's top seam as a real sleeve, so the live cloth still carries the cuff on it (CUFF)
          {
            const loop = built.openings.find((x) => x.name === `cuff.${sd}`)?.loop ?? [], P = built.pos;
            const pt = (v: number): V3 => [P[3 * v], P[3 * v + 1], P[3 * v + 2]];
            const angleOf = (q: V3) => { const d = sub(q, c); return Math.atan2(dot(d, fx), dot(d, fz)); };
            /** how far up the sleeve from its end at its angle */
            const upOf = (q: V3) => dot(sub(q, c), axis) - footH(angleOf(q));
            const nb = new Map<number, number[]>();
            for (let t = 0; t < built.tri.length; t += 3) for (let k = 0; k < 3; k++) {
              const u = built.tri[t + k], w = built.tri[t + ((k + 1) % 3)];
              (nb.get(u) ?? nb.set(u, []).get(u)!).push(w);
              (nb.get(w) ?? nb.set(w, []).get(w)!).push(u);
            }
            const seen = new Set<number>(loop), stack = [...loop];
            while (stack.length) { const v = stack.pop()!; for (const w of nb.get(v) ?? []) if (!seen.has(w) && upOf(pt(w)) < H + 0.01 * s) { seen.add(w); stack.push(w); } }
            const outer = new Set<number>();
            for (let i = 0; i < 3 * built.outer.triangles; i++) outer.add(built.tri[i]);
            const keep = CUFF.sleeveIn * H, moves = new Map<number, V3>();
            for (const v of seen) {
              if (!outer.has(v)) continue;
              const q = pt(v), a = angleOf(q), r = upOf(q);
              if (r >= H) continue;
              const h1 = footH(a) + H - keep + (keep * Math.max(0, r)) / H, ctr = add(c, mul(axis, h1)), hit = surf.ray(ctr, dirOf(a));
              moves.set(v, hit ? sub(hit.p, q) : mul(axis, h1 - dot(sub(q, c), axis)));
            }
            const outs = [...moves.keys()];
            for (const v of seen) {
              if (outer.has(v)) continue;
              const q = pt(v);
              let best = -1, bd = Infinity;
              for (const u of outs) { const d = len(sub(pt(u), q)); if (d < bd) { bd = d; best = u; } }
              if (best >= 0 && bd < 0.01) moves.set(v, moves.get(best)!);
            }
            after.push(() => { for (const [v, d] of moves) for (let k = 0; k < 3; k++) P[3 * v + k] += d[k]; });
          }
          // its button through the over end, 1.3 cm in from its edge, half way up
          const aB = a0 + sweep - (0.013 * s) / r0, bq = at(aB, H / 2, T + PART_GAP + 0.0003);
          rigid(`button.cuff.${sd}`, bq, dirOf(aB), 0.0045 * s);
          // the sleeve placket above it, its top pointed, and its small button
          const [pw, pl] = CUFF.placket.map((x) => x * s), nX = 3, nY = Math.max(6, Math.round(pl / hp));
          const hP = (a: number) => footH(a) - 0.003 * s + H;
          const onSleeve = (a: number, up: number, more: number) => { const hh = hP(aP) + up, ctr = add(c, mul(axis, hh)), q = surf.ray(ctr, dirOf(a)); return q ? add(q.p, mul(dirOf(a), PART_GAP + PART_THICK + more)) : at(a, H + up, more); };
          soft(Array.from({ length: nY + 1 }, (_, i) => {
            const v = i / nY, up = 0.001 * s + (pl - 0.001 * s) * v, wv = v < 0.86 ? 1 : Math.max(0.08, 1 - (v - 0.86) / 0.14);
            return Array.from({ length: nX + 1 }, (_, j) => { const x = (j / nX - 0.5) * pw * wv, rP = rho(hP(aP) + up, aP); return onSleeve(aP + 0.25 * lapA + x / rP, up, 0); });
          }), false, PART_THICK);
          const upB = 0.45 * pl, aPB = aP + 0.25 * lapA;
          rigid(`button.placket.${sd}`, onSleeve(aPB, upB, PART_THICK + 0.0003), dirOf(aPB), 0.0038 * s);
        }
        break;
      }
      case 'pocket': {
        if (part.style === 'kangaroo') {
          // a hoodie's (ADR-0040; the drive's Men Basic Hooded Jacket, docs/adam/bespoke/hoodie-vs-reference.png:
          // it was a flat trapezoid 1.2 cm above the band): one pouch across the belly, its top straight, its foot caught
          // in the hem band's seam, its sides the hands' mouths, upright at the top and sweeping out to the foot, their
          // edges standing off the belly where the hands go in. Down a zipped front, a pouch each side of the zip
          const [wB, wT, ph, over] = PART_SIZE.kangaroo.map((x) => x * s), [gape, gapeIn, bow, swell, roll] = PART_SIZE.kangarooMouth;
          const hem = opening('hem'), hemY = hem.p.filter((q) => q[2] > 0).reduce((m, q) => (Math.abs(q[0]) < Math.abs(m[0]) ? q : m))[1];
          const y1 = hemY + (has('hemBand') ? PART_SIZE.hemBand * s : 0) + over, y0 = y1 + ph;
          // (no wider than 82 % of the hem's width: the box's is the sleeves', and at its edge a ray passed the side)
          const fit = Math.min(1, (2 * 0.82 * Math.max(...hem.p.map((q) => Math.abs(q[0])))) / wB);
          const zipped = I.block === 'bodice' && I.parts.some((x) => x.kind === 'zip' && x.length !== 'half');
          const x0 = zipped ? (PART_SIZE.zip / 2 + 0.003) * s : 0;
          const nY = Math.max(1, Math.round(ph / h)), nX = Math.max(2, Math.round((wB * fit) / 2 / h));
          const hwAt = (t: number) => (fit * (wT + (wB - wT) * t ** bow)) / 2;
          // (each mouth standing off most a third of the way down it, none at its sewn ends, fading in over gapeIn)
          const off = (t: number, fromMouth: number) => gape * s * Math.sin(Math.PI * t) ** 0.7 * Math.max(0, 1 - fromMouth / (gapeIn * s)) ** 2;
          // (a pouch's columns at each half width, left to right, and the columns of its mouths: its cloth swelled a
          // little off the belly between its seams, and its turned edge a roll down each mouth just in from it)
          const pouch = (xs: (hw: number) => number[], mouths: number[]) => {
            // (sewn at its top, its foot and beside a zip; its mouths free)
            const grid = seat(Array.from({ length: nY + 1 }, (_, i) => {
              const t = i / nY, y = y0 + (y1 - y0) * t, hw = hwAt(t), X = xs(hw), a = X[0], b = X[X.length - 1];
              return X.map((x) => {
                const up = off(t, hw - Math.abs(x)) + swell * s * Math.sin(Math.PI * t) * Math.sin((Math.PI * (x - a)) / (b - a));
                return lift(face('front', x, y), 1 + up / (PART_GAP + PART_THICK));
              });
            }), { top: true, bottom: true, left: !mouths.includes(0), right: mouths.every((j) => j === 0) });
            soft(grid, false, PART_THICK, false, 'pocket');
            for (const j of mouths) {
              const path = grid.map((row) => add(row[j], mul(unit(sub(row[j === 0 ? 1 : j - 1], row[j])), 0.4 * roll * s)));
              out.push({ built: tube(path, (f) => roll * s * Math.min(1, 0.5 + 15 * f, 0.5 + 15 * (1 - f)), island++), mat: 0 });
            }
          };
          const cols = (n: number, from: (hw: number) => number, to: (hw: number) => number) => (hw: number) => Array.from({ length: n + 1 }, (_, j) => from(hw) + ((to(hw) - from(hw)) * j) / n);
          if (zipped) { pouch(cols(nX, (hw) => -hw, () => -x0), [0]); pouch(cols(nX, () => x0, (hw) => hw), [nX]); }
          else pouch(cols(2 * nX, (hw) => -hw, (hw) => hw), [0, 2 * nX]);
          break;
        }
        // a chest pocket on the wearer's left (+x)
        const sg = part.side === 'R' ? -1 : 1;
        if (UNIFORM_POCKET.some((k) => part[k] !== undefined)) { uniformPocket(part, sg); break; }
        const [pw, ph] = PART_SIZE.chestPocket.map((x) => x * s);
        const yTop = Math.min(B.lm("armpit.L")[1], B.lm("armpit.R")[1]) - 0.02 * s, xc = sg * 0.075 * s;
        soft(seat(patch('front', xc - pw / 2, xc + pw / 2, yTop, yTop - ph), ALL));
        break;
      }
      case 'waistband': {
        const L = opening('waist'), all = L.p.map((_, i) => i), be = bandEnd();
        if (I.params.waist !== 'elastic' && be) {
          // a band done up at a fly (Kobina, 26 Nov: the band "lacks the closing flap that we use the button to hold"):
          // open there, from its over end's tip round the back and on under it to its under end, the over end a ply
          // over it (a lapped stand's way); flush at the fly's fold, or a tab past it, its end a point
          const pts = evenLoop('waist', 0.004 * s), m = pts.length, wb = PART_SIZE.waistband * s;
          const at = (k: number) => pts[((k % m) + m) % m];
          // (the front's crossing of x: the loop's point in front nearest it; the way round that runs on to +x there)
          const cross = (x: number) => pts.reduce((b, q, k) => (q.p[2] > 0 && Math.abs(q.p[0] - x) < Math.abs(pts[b].p[0] - x) ? k : b), pts.findIndex((q) => q.p[2] > 0));
          const iT = cross(be.xT), dir = at(iT + 1).p[0] > at(iT - 1).p[0] ? 1 : -1;
          const seq: { p: V3; into: V3 }[] = [];
          for (let k = 0; k <= m; k++) seq.push(at(iT + dir * k));
          // (on past the tip under the over end to the under end's x)
          for (let k = 1; k < m && at(iT + dir * k).p[0] < be.xU; k++) seq.push(at(iT + dir * k));
          const cum0 = [0];
          for (let k = 1; k < seq.length; k++) cum0.push(cum0[k - 1] + len(sub(seq[k].p, seq[k - 1].p)));
          const lap = cum0[seq.length - 1] - cum0[m], ramp = 0.012 * s, point = be.tab ? BAND_END.point * s : 0;
          // (its ends at the fine spacing, the tab's point and the over end's step down; round the rest at the cloth's
          // own, as a band with no fly is: all at 4 mm in seven rows it was 6,500 triangles at every level, and the jeans'
          // editor level, a trousers' 10,000 at most, went over however sparse their cloth was made; at the parts'
          // spacing it was still 960 on a men's pair's editor level to a plain band's 380, its cloth made the sparser and
          // its ankles' loops cornered, check 2)
          // (and a column kept wherever leaving it out lets the band's chord stray more than BAND_SAG from the cloth: at
          // the cloth's spacing all round, the hip's turn from the front to the side came up through the band 0.9 mm
          // between its columns, its foot and its stitching gone there, Kobina's jeans, 27 Nov)
          const fine = (d: number) => d < lap + ramp + 0.01 * s || d > cum0[seq.length - 1] - 0.01 * s, gap = Math.max(hp, 0.8 * h);
          const nR = Math.max(2, Math.round(wb / Math.max(hp, 0.008 * s)));
          const M = seq.map((q) => surf.march(q.p, q.into, wb / nR, nR));
          const strays = (a: number, c: number) => {
            for (let j = a + 1; j < c; j++) for (let r = 0; r <= nR; r++) {
              const A = M[a][r], d = sub(M[c][r], A), l2 = dot(d, d), f = l2 > 0 ? Math.max(0, Math.min(1, dot(sub(M[j][r], A), d) / l2)) : 0;
              if (len(sub(M[j][r], add(A, mul(d, f)))) > BAND_SAG * s) return true;
            }
            return false;
          };
          const kept = [0];
          for (let k = 1; k < seq.length; k++) {
            const a = kept[kept.length - 1];
            if (k < seq.length - 1 && !fine(cum0[k]) && cum0[k + 1] - cum0[a] < gap - 1e-9 && !strays(a, k + 1)) continue;
            kept.push(k);
          }
          seq.splice(0, seq.length, ...kept.map((k) => seq[k]));
          const cum = kept.map((k) => cum0[k]), mks = kept.map((k) => M[k]);
          const cols = seq.map((q, k) => {
            const d = cum[k], up = 1 + (1 - smooth01((d - lap) / ramp)), mk = mks[k];
            // (a tab's point: its rows gathered to the band's middle over its first `point`)
            const span = point > 0 ? Math.max(0.08, Math.min(1, d / point)) : 1;
            return Array.from({ length: nR + 1 }, (_, r) => {
              const f = 0.5 + (r / nR - 0.5) * span, x = f * nR, r0 = Math.min(nR - 1, Math.floor(x)), c = surf.closest(lerp(mk[r0], mk[r0 + 1], x - r0));
              return add(c.p, mul(c.n, up * (PART_GAP + PART_THICK)));
            });
          });
          // (its foot sewn onto the cloth: seat)
          soft(seat(Array.from({ length: nR + 1 }, (_, r) => cols.map((c) => c[r])), { bottom: true }), false, PART_THICK, true);
          break;
        }
        if (I.params.waist !== 'elastic') { soft(seat(fromOpening(L, all, () => PART_SIZE.waistband * s), { bottom: true }), true, PART_THICK, true); break; }
        // an elastic band (the drive's Men Gym Apparel Clothing Shorts and Basketball Shorts, docs/adam/bespoke/
        // pockets-vs-reference.png; it was a smooth flat band): its cloth ruched on the elastic, gathered into fine
        // folds up it, and puffed between the rows of stitching that make its channels (three). The cloth under it
        // gathers too: look.ts's waist gather
        // (Its ruche is the detail's, look.ts ruche over the band's own islands: made in the cloth at 3 mm in nine rows or
        // more it was 16,800 triangles at every level, the elastic-waisted shorts' editor level 18,200 of a shorts'
        // 10,000 and their cloth made 17 times sparser to make room. Its channels' puff stays in the cloth, a row at
        // each stitching and one between, at the parts' spacing round it)
        const W = PART_SIZE.elastic * s, ch = PART_SIZE.ruche[2], pts = evenLoop('waist', Math.max(fine(0.004), hp)), nR = 2 * ch;
        const cols = pts.map((q) => surf.march(q.p, q.into, W / nR, nR).map((p, r) => {
          const c = surf.closest(p), f = ((r / nR) * ch) % 1;
          // (puffed between its rows: none at its edges and at each row, most between; by the ruche's middle depth too,
          // which the folds stood it out by when they were the cloth's)
          return add(lift(c), mul(c.n, ((PART_GAP + PART_THICK) * 0.7 + 0.5 * PART_SIZE.ruche[1] * s) * Math.sin(Math.PI * f) ** 0.8));
        }));
        soft(seat(Array.from({ length: nR + 1 }, (_, r) => cols.map((c) => c[r])), { bottom: true }), true, PART_THICK, true, 'elastic');
        break;
      }
      case 'beltLoops': {
        const L = opening('waist'), n = Number(part.count ?? BAND_DETAIL[I.band].beltLoops), wb = PART_SIZE.waistband * s, lw = PART_SIZE.beltLoop * s;
        const c = mul(L.p.reduce((a, q) => add(a, q), [0, 0, 0] as V3), 1 / L.p.length);
        if (part.style === 'tab') {
          // a uniform's buttoned belt tabs (the Ghana police trousers': seven, Kobina's sketch for the Blender model): each
          // sewn at the waist's top, widening a little down over the belt, its foot a point buttoned to the trousers
          // under the belt; standing off over the belt (UNIFORM.belt) and down onto the cloth past it
          const [wT, wF, run, point] = UNIFORM.tab.map((x) => x * s), B0 = UNIFORM.belt, ply = PART_GAP + PART_THICK;
          // (without a belt, the trousers worn under a shirt worn out, lying on the band)
          const beltFoot = (B0.top + B0.width) * s, over = has('belt') ? (B0.lift + 0.0016) * s + ply : ply;
          const offOf = (a: number, w: number) => { const d = Math.abs(Math.atan2(Math.sin(a - w), Math.cos(a - w))); return d; };
          const nR = Math.max(10, Math.round(run / Math.min(hp, fine(0.004)))), nX = 4;
          for (let k = 0; k < n; k++) {
            // (the mannequin's seven: the front's two 54° round from the middle, the rest 42° apart round the back; at
            // 40° they stood either side of the buckle, 8 cm out, the mannequin's 13.8)
            const want = Math.PI / 2 + Math.PI * (0.3 + (1.4 * k) / Math.max(1, n - 1));
            const i = L.p.reduce((m, q, j) => (offOf(Math.atan2(q[2] - c[2], q[0] - c[0]), want) < offOf(Math.atan2(L.p[m][2] - c[2], L.p[m][0] - c[0]), want) ? j : m), 0);
            const t = unit(sub(L.p[(i + 1) % L.p.length], L.p[(i - 1 + L.p.length) % L.p.length]));
            // (its lift down it: over the belt, then down to the cloth past the belt's foot, its foot sewn there)
            const offAt = (d: number) => ply + (over - ply) * (1 - smooth01((d - beltFoot) / (0.012 * s)));
            const cols = Array.from({ length: nX + 1 }, (_, jx) => {
              const u = (2 * jx) / nX - 1, len0 = run - point * Math.abs(u);
              const m = surf.march(L.p[i], L.into[i], len0 / nR, nR);
              return m.map((p, r) => {
                const d = (len0 * r) / nR, hw = (wT + (wF - wT) * Math.min(1, d / run)) / 2;
                const q = surf.closest(add(p, mul(t, u * hw)));
                return add(q.p, mul(q.n, offAt(d)));
              });
            });
            soft(seat(cols[0].map((_, r) => cols.map((cl) => cl[r])), { bottom: true }, {}, PART_THICK * 1.2), false, PART_THICK * 1.2, false, 'tab');
            const m = surf.march(L.p[i], L.into[i], (run - point - 0.006 * s) / 8, 8), q = surf.closest(m[8]);
            btn(`button.tab.${k + 1}`, add(q.p, mul(q.n, ply * 1.4)), q.n, 0.0062 * s, part.metal === true);
          }
          break;
        }
        // at angles round the waist from the front (none on the fly): its point nearest each, each a short strip over
        // the waistband, from just above its top to just under its foot
        const off = (q: V3, want: number) => { const a = Math.atan2(q[2] - c[2], q[0] - c[0]); return Math.abs(Math.atan2(Math.sin(a - want), Math.cos(a - want))); };
        // (Kobina, 25 Nov: "belt holes suspend on nothing": they stood 7 mm off the cloth from end to end. The reference
        // jeans': 1.1 cm wide, folded over the band's top edge, lying on the band, its middle standing off a little for
        // the belt, its foot sewn down on the cloth a centimetre under the band)
        const band = (I.params.waist === 'elastic' ? PART_SIZE.elastic : PART_SIZE.waistband) * s, below = 0.01 * s, stand = 0.0028 * s;
        // (down it at 4 mm, or half the parts' spacing on a coarser level: at 4 mm on every level a pair's loops were
        // 1,200 triangles, and a pair of men's trousers' cloth was made 2.6 times sparser to fit, its ankles' loops
        // cornered past 45°, check 2)
        const run = band + below, nR = Math.max(8, Math.round(run / Math.max(fine(0.004), 0.5 * hp))), ply = PART_GAP + PART_THICK;
        for (let k = 0; k < n; k++) {
          // (the front is +z, π/2 round from +x: the loops from the front's left round the back to its right)
          const want = Math.PI / 2 + Math.PI * (0.22 + (1.56 * k) / Math.max(1, n - 1));
          const i = L.p.reduce((m, q, j) => (off(q, want) < off(L.p[m], want) ? j : m), 0);
          const t = unit(sub(L.p[(i + 1) % L.p.length], L.p[(i - 1 + L.p.length) % L.p.length]));
          // (its height over the cloth down it: on the band (two plies up), over the band's foot and down to the
          // cloth, its middle standing off; its top folded over the band's edge)
          const offAt = (d: number) => {
            const onBand = 1 - smooth01((d - (band - 0.003 * s)) / (0.009 * s));
            const mid = Math.sin(Math.PI * Math.min(1, Math.max(0, (d - 0.004 * s) / (run - 0.01 * s)))) ** 0.7;
            return ply * (1 + onBand) + stand * mid;
          };
          const col = (x: number) => {
            const m = surf.march(add(L.p[i], mul(t, x)), L.into[i], run / nR, nR);
            const on = m.map((p, r) => { const q = surf.closest(p); return add(q.p, mul(q.n, offAt((run * r) / nR))); });
            const q0 = surf.closest(m[0]), up = mul(L.into[i], -1);
            // (over the band's top edge and a little down its inside)
            return [add(add(q0.p, mul(q0.n, 0.45 * ply)), mul(up, 0.0022 * s)), add(add(q0.p, mul(q0.n, 1.6 * ply)), mul(up, 0.0016 * s)), ...on];
          };
          const xs = [-lw / 2, 0, lw / 2], cols = xs.map(col);
          // (its middle a little crowned)
          // (its foot sewn down on the cloth: seat)
          soft(seat(cols[0].map((_, r) => cols.map((cl, j) => (j === 1 ? add(cl[r], mul(unit(sub(cl[r], surf.closest(cl[r]).p)), 0.0004 * s)) : cl[r]))), { bottom: true }, {}, PART_THICK * 1.2), false, PART_THICK * 1.2);
        }
        break;
      }
      case 'snaps': {
        // the onesie's snap crotch (P6.1): `count` snaps along the crotch seam's underside, front to back, SNAP_GAP
        // apart (the leg holes meet at the seam, so the cloth there is found by its nearest, not seen from below)
        const n = Number(part.count ?? 3), c = B.lm('crotch');
        for (let k = 0; k < n; k++) {
          const q = surf.closest([0, c[1] - 0.03 * s, c[2] + (k - (n - 1) / 2) * SNAP_GAP]);
          out.push({ built: snapCap(lift(q, 1.4), q.n, BAND_DETAIL[I.band].buttonRadius), rigid: `snap.${k + 1}`, mat: 1 });
        }
        break;
      }
      case 'fly': {
        // the flap over the zip (ADR-0037: Kobina, "the trousers and shorts dont' have front zip flaps"): on the
        // wearer's left from under the waistband down to its turn, round to the midline at its foot (its J-stitch the
        // look's, 2 mm in from its edge); its button on the waistband
        const L = opening('waist'), iF = L.p.reduce((m, q, i) => (q[2] > 0 && Math.abs(q[0]) < Math.abs(L.p[m][0]) ? i : m), L.p.findIndex((q) => q[2] > 0)), fr = L.p[iF];
        const elastic = I.params.waist === 'elastic', wb = (elastic ? PART_SIZE.elastic : PART_SIZE.waistband) * s;
        // (its top at the band's foot, found as the band is laid, marched down the cloth from the waist's edge: wb under
        // the edge, the band's foot on a belly's slope was higher, and a gap showed between them; Kobina, 26 Nov: "the zip
        // placket also don't reach the top")
        const foot = surf.march(fr, L.into[iF], wb / 8, 8);
        const yTop = fr[1], yFoot = foot[foot.length - 1][1];
        // (its foot over the crotch seam, dropped with it when the pair is sagged: sagOf)
        const yA = yFoot + 0.0015 * s, yC = B.lm('crotch')[1] + PART_SIZE.flyFoot * s - sagOf(B, I.params).drop, yB = yC + PART_SIZE.flyTurn * s;
        const x0 = -0.004 * s, xf = PART_SIZE.fly * s, xm = 0.004 * s;
        if (yA - yC > 2 * h) {
          const edge = (y: number) => (y >= yB ? xf : xm + (xf - xm) * Math.cos(Math.asin(Math.min(1, (yB - y) / (yB - yC)))));
          const nY = Math.max(2, Math.round((yA - yC) / h)), nX = Math.max(1, Math.round((xf - x0) / h));
          // (its outline on the cloth, rolled down from 2.5 mm in: 1.5 plies up to its edge, a slit 2 mm high ran round it)
          soft(seat(Array.from({ length: nY + 1 }, (_, i) => {
            const y = yA + ((yC - yA) * i) / nY, x1 = edge(y);
            return Array.from({ length: nX + 1 }, (_, j) => lift(face('front', x0 + ((x1 - x0) * j) / nX, y), 1.5));
          }), ALL, ALL));
        }
        // the band's over end (Kobina, 26 Nov: the band "lacks the closing flap that we use the button to hold"): over
        // the band from its end across the fly, a ply over it, sinking into it 6 cm on; `flush`, its end square at the
        // fly's fold (a pair of jeans'), or a `tab` past it 3.5 cm onto the other front, its end pointed (a pair of
        // trousers'); the button through it 1.5 cm in from its end. (None on an elastic band: it pulls on)
        // (the band's over end is the waistband's own, lapped over its under end: bandEnd. Its button through it 1.5 cm
        // in from its end, a tab's past its point)
        const be = bandEnd();
        // (none under a belt: the police trousers' stood 1.7 mm through the webbing by the buckle, and a belt hides it)
        if (has('belt')) break;
        if (be && has('waistband')) {
          const xB = be.xT + (BAND_END.button + (be.tab ? 0.5 * BAND_END.point : 0)) * s, q = frontHit(xB, (yTop + yFoot) / 2) ?? face('front', xB, (yTop + yFoot) / 2);
          rigid('button.fly', add(q.p, mul(q.n, 0.4 * (PART_GAP + PART_THICK))), q.n);
        } else { const q = face('front', 0, fr[1] - wb / 2); rigid('button.fly', lift(q, 1.4), q.n); }
        break;
      }
      case 'drawstring': {
        // (Kobina, 25 Nov: "draw strings too [suspend on nothing]": they were flat strips 7 mm off the cloth. Now round
        // cords out of metal eyelets, hanging over what is under them: the reference jacket's from its hood's front
        // either side of the throat, the reference shorts' from the waistband's lower half)
        if (I.block === 'bodice') {
          // a hood's two cords (ADR-0040), out of its front walls either side of the throat (the neckline's front when
          // it has no hood), hanging down the chest, their aglets metal
          const neck = opening('neck'), fr = neck.p.filter((q) => q[2] > 0).reduce((m, q) => (Math.abs(q[0]) < Math.abs(m[0]) ? q : m));
          const r = TRIM.cord.neck, y0 = fr[1] + (has('hood') ? HOOD.eyelet : -0.012) * s;
          for (const sg of [-1, 1]) {
            const x = sg * PART_SIZE.neckCord * s, q = frontHit(x, y0) ?? face('front', x, y0);
            eyelet(`eyelet.hood.${sg > 0 ? 'L' : 'R'}`, q, r + 0.0005);
            cord(`cord.hood.${sg > 0 ? 'L' : 'R'}`, q, PART_SIZE.neckCordDrop * s, r, sg * 0.004 * s, 2);
          }
          break;
        }
        // two cords out of the waistband's front, its lower half, either side of the middle, hanging down the front
        const L = opening('waist'), fr = L.p.filter((q) => q[2] > 0).reduce((m, q) => (Math.abs(q[0]) < Math.abs(m[0]) ? q : m));
        const wb = (I.params.waist === 'elastic' ? PART_SIZE.elastic : PART_SIZE.waistband) * s, r = TRIM.cord.waist, y0 = fr[1] - 0.6 * wb;
        for (const sg of [-1, 1]) {
          const x = sg * 0.02 * s, q = frontHit(x, y0) ?? face('front', x, y0);
          eyelet(`eyelet.waist.${sg > 0 ? 'L' : 'R'}`, q, r + 0.0005);
          cord(`cord.waist.${sg > 0 ? 'L' : 'R'}`, q, PART_SIZE.cordDrop * s, r, sg * 0.003 * s, 1);
        }
        break;
      }
      case 'pockets': {
        // patch pockets on the seat (`back`), or on each thigh's outer side (`cargo`, a flap and its snap over each);
        // the front's pockets (ADR-0037: until then the seams' line alone, Kobina's "no or wrong side pockets"): each
        // mouth cut into the front panel over the facing behind it (ADR-0040), a `slant` from the waistband down and out
        // to the side seam, a `jeans` scoop (and its coin pocket on the wearer's right), a `side` seam's
        const yW = Math.max(...opening('waist').p.map((q) => q[1]));
        if (part.style === 'slant' || part.style === 'jeans' || part.style === 'side') {
          const Lw = opening('waist'), fr = Lw.p.filter((q) => q[2] > 0).reduce((m, q) => (Math.abs(q[0]) < Math.abs(m[0]) ? q : m));
          const wb = (I.params.waist === 'elastic' ? PART_SIZE.elastic : PART_SIZE.waistband) * s;
          const yA = fr[1] - wb - 0.002 * s;
          const outer = built.pos;
          /** the cloth's furthest out on a side at a height (its side seam), less `inset`: where its outer surface's edges
           *  cross the height (the vertices within 1.2 cm of it were none on a coarse level, and a slant pocket's foot was
           *  put across the middle on the other side) */
          const sideX = (sg: number, y: number, inset: number) => {
            let m = 0;
            for (let i = 0; i < 3 * built.outer.triangles; i++) {
              const a = built.tri[i], b = built.tri[i % 3 === 2 ? i - 2 : i + 1], ya = outer[3 * a + 1], yb = outer[3 * b + 1];
              if ((ya - y) * (yb - y) > 0 || ya === yb) continue;
              const x = outer[3 * a] + ((outer[3 * b] - outer[3 * a]) * (y - ya)) / (yb - ya);
              if (sg * x > m) m = sg * x;
            }
            return sg * (m - inset);
          };
          // (each measured in from the side seam by a share of the front's half-width, at most the trade's: a slant's top
          // was 10 cm off the midline and a scoop's 9 cm in from the side whatever the waist, so on a wide one the slant
          // began by the fly, and on a narrow one the scoop and its coin pocket by the fly; Kobina, 26 Nov: "wrongly placed
          // slash/slanted pockets", the jeans' "wrongly placed front pockets")
          const half = (sg: number) => Math.abs(sideX(sg, yA, 0));
          // (laid by its angle round the body and its height, as a ray in from that angle finds the cloth: seen from the
          // front, a point on the side seam cannot be reached, and a slant's foot and a scoop's ended 4 cm in front of it)
          const cz = (box.z0 + box.z1) / 2;
          const around = (th: number, y: number) => {
            const o: V3 = [0.6 * Math.sin(th), y, cz + 0.6 * Math.cos(th)], hit = surf.ray(o, [-Math.sin(th), 0, -Math.cos(th)]);
            if (!hit) throw new Error(`parts: no cloth round the body at ${th.toFixed(2)}, ${y.toFixed(3)}`);
            return hit;
          };
          const thetaOf = (q: V3) => Math.atan2(q[0], q[2] - cz), radius = (q: V3) => Math.max(0.03 * s, Math.hypot(q[0], q[2] - cz));
          // (the band's foot by its angle round the body, marched down the cloth as the band is: the waist need not be
          // level, and down a sloping hip the foot is higher than the band's width under the top; a scoop's top 2 mm under
          // the top less the width stood 4 mm off the band)
          const footAt = (() => {
            const w = Lw.p.map((q, i) => [thetaOf(q), surf.march(q, Lw.into[i], wb / 4, 4)[4][1]] as [number, number]).sort((a, b) => a[0] - b[0]);
            return (th: number) => {
              if (th <= w[0][0]) return w[0][1];
              for (let i = 1; i < w.length; i++) if (th <= w[i][0]) { const f = (th - w[i - 1][0]) / Math.max(1e-9, w[i][0] - w[i - 1][0]); return w[i - 1][1] + (w[i][1] - w[i - 1][1]) * f; }
              return w[w.length - 1][1];
            };
          })();
          // (the cloth's own seams, where its UVs part, and the side seam's angle at a height: the seam furthest out on
          // that side crossing it. A scoop's foot is on it, not at the body's quarter turn: there it ended a little off
          // the seam, the seam's stitching run through its end (Kobina, 27 Nov))
          const seams: [V3, V3][] = [];
          {
            const P = (v: number): V3 => [outer[3 * v], outer[3 * v + 1], outer[3 * v + 2]];
            const uvAt = (t: number, v: number) => { for (let k = 0; k < 3; k++) if (built.tri[3 * t + k] === v) return [built.uv[6 * t + 2 * k], built.uv[6 * t + 2 * k + 1]]; return [0, 0]; };
            const first = new Map<string, number>();
            for (let t = 0; t < built.outer.triangles; t++) for (let k = 0; k < 3; k++) {
              const a = built.tri[3 * t + k], c = built.tri[3 * t + ((k + 1) % 3)], key = a < c ? `${a},${c}` : `${c},${a}`, t0 = first.get(key);
              if (t0 === undefined) { first.set(key, t); continue; }
              const [ua, va] = uvAt(t0, a), [ub, vb] = uvAt(t, a), [uc, vc] = uvAt(t0, c), [ud, vd] = uvAt(t, c);
              if (Math.abs(ua - ub) + Math.abs(va - vb) + Math.abs(uc - ud) + Math.abs(vc - vd) > 1e-5) seams.push([P(a), P(c)]);
            }
          }
          const seamTheta = (sg: number, y: number) => {
            let best: V3 | null = null;
            for (const [a, c] of seams) {
              if ((a[1] - y) * (c[1] - y) > 0 || a[1] === c[1]) continue;
              const f = (y - a[1]) / (c[1] - a[1]), q: V3 = [a[0] + (c[0] - a[0]) * f, y, a[2] + (c[2] - a[2]) * f];
              if (sg * q[0] > 0 && (!best || sg * q[0] > sg * best[0])) best = q;
            }
            return best ? thetaOf(best) : (sg * Math.PI) / 2;
          };
          for (const sg of [-1, 1]) {
            /** the mouth as (angle round the body, height) from its top to its foot */
            let mouth: [number, number][];
            const side = sg * Math.PI / 2;
            /** a jeans scoop's: its J's corner at the side seam (its angle, the band's foot there), its foot's height and its
             *  top's angle */
            let scoop: { tB: number; y0: number; yB: number; tA: number } | null = null;
            if (part.style === 'side') {
              const y0 = yA - 0.02 * s, y1 = y0 - PART_SIZE.sidePocket * s;
              mouth = Array.from({ length: 9 }, (_, k) => { const y = y0 + ((y1 - y0) * k) / 8; return [side - sg * (0.022 * s) / radius(around(side, y).p), y]; });
            } else if (part.style === 'jeans') {
              // (a J: straight down from the band's foot, round late into the side seam and square to it (SCOOP_ROUND). Its
              // top PART_SIZE.scoop[0] round the cloth from the seam, at most POCKET_SHARE of the front's half (from the
              // midline, the coin pocket stood off a high-rise pair's narrower waist, ADR-0040), right under the band
              // there; its foot PART_SIZE.scoop[1] under it on the seam itself, as a real pair's)
              const tS = seamTheta(sg, yA), r0 = radius(around(tS, yA).p), inset = Math.min(PART_SIZE.scoop[0] * s, POCKET_SHARE.scoop * half(sg));
              const tA = tS - (sg * inset) / radius(around(tS - (sg * 0.5 * inset) / r0, yA).p);
              const y0 = footAt(tA) - 0.0005 * s, yB = y0 - PART_SIZE.scoop[1] * s, tB = seamTheta(sg, yB);
              mouth = Array.from({ length: 41 }, (_, k) => { const a = (Math.PI / 2) * (k / 40); return [tB - (tB - tA) * Math.cos(a) ** (2 / SCOOP_ROUND), y0 - (y0 - yB) * Math.sin(a) ** (2 / SCOOP_ROUND)]; });
              scoop = { tB, y0, yB, tA };
            } else {
              // (from PART_SIZE.slant[0] in from the side seam right under the band, straight down and out to the side
              // seam itself, PART_SIZE.slant[1] under the waist's top: its ends on what they meet, as a scoop's; at the
              // body's quarter turn its foot ended off the seam)
              const yB = yW - PART_SIZE.slant[1] * s, tA = thetaOf(face('front', sideX(sg, yA, Math.min(PART_SIZE.slant[0] * s, POCKET_SHARE.slant * half(sg))), yA).p);
              const y0 = footAt(tA) - 0.0005 * s, tB = seamTheta(sg, yB);
              mouth = Array.from({ length: 11 }, (_, k) => [tA + ((tB - tA) * k) / 10, y0 + ((yB - y0) * k) / 10]);
            }
            // the mouth cut into the front panel, not a strip laid over it (Kobina, 27 Nov: "your approach of creating
            // the slash pockets by putting a strip of cloth on the front cloths is wrong. proper ones are made by cutting
            // them out of the front cloth and stitching to seal the edge of the cut and putting a piece of cloth below
            // (behind) the main front cloth to cover the leg"; 25 Nov's 1.2 cm strip two plies up read as a flap laid on,
            // its far edge a second line). The cloth past the mouth is the facing behind the cut; the front panel's turned
            // edge along it, its stitching and the facing's shadow under the edge are drawn by the look (look.ts CUT):
            // the level's cloth is a few centimetres a step there, too coarse for an edge of its own, and the look's is
            // sharp at any distance at no triangles. (Its lengths round the body in metres at the cloth's radius there)
            const toM = (m: [number, number]): V3 => [m[0] * radius(around(m[0], m[1]).p), m[1], 0];
            const mM = mouth.map(toM), nM = Math.max(10, Math.round(pathLen(mM) / Math.min(hp, fine(0.006))));
            // (evened in metres, round the body at its middle's radius and down: in radians and metres together, the
            // turn's points crowded where the angle changed most)
            const rMid = radius(around(mouth[mouth.length >> 1][0], mouth[mouth.length >> 1][1]).p);
            const smoothMouth = resample(mouth.map(([t, y]) => [t * rMid, y, 0] as V3), nM).map((q) => [q[0] / rMid, q[1]] as [number, number]);
            const rOf = smoothMouth.map(([t, y]) => radius(around(t, y).p));
            const across = smoothMouth.map((m, k) => {
              const a = smoothMouth[Math.max(0, k - 1)], b = smoothMouth[Math.min(smoothMouth.length - 1, k + 1)];
              let px = -(b[1] - a[1]), py = (b[0] - a[0]) * rOf[k];
              const l = Math.hypot(px, py) || 1;
              px /= l; py /= l;
              // (onto the front panel: toward the midline, the angle's size falling; a scoop's out from its J's corner,
              // down where it meets the seam level)
              if (scoop ? px * (m[0] - scoop.tB) * rOf[k] + py * (m[1] - scoop.y0) < 0 : px * sg > 0) { px = -px; py = -py; }
              return [px, py] as [number, number];
            });
            const last = smoothMouth.length - 1;
            /** the cloth `d` across from the mouth's k-th point. A scoop's ends cut along what they meet: its top along the
             *  band's foot, its foot down the side seam (cut square to the mouth, its foot's end stood off the seam and its
             *  top's off the band, Kobina's drawing, 27 Nov) */
            const off = (k: number, d: number) => {
              const [t, y] = smoothMouth[k];
              if (scoop && k === 0) { const tt = t + (across[k][0] * d) / rOf[k]; return around(tt, Math.min(y, footAt(tt) - 0.0005 * s)); }
              if (scoop && k === last) { const yy = y - d; return around(seamTheta(sg, yy), yy); }
              return around(t + (across[k][0] * d) / rOf[k], y + across[k][1] * d);
            };
            // (each point on the cloth, and one 5 mm across onto the front panel: the side the look turns the edge on)
            cuts.push({ pts: smoothMouth.map((_, k) => off(k, 0).p), front: smoothMouth.map((_, k) => off(k, 0.005 * s).p) });
            if (part.style === 'jeans') {
              // a copper rivet at each end of the mouth (the reference jeans'), on the front panel half a centimetre in
              for (const [k, tag] of [[1, 'top'], [last - 1, 'side']] as const) {
                const q = off(k, 0.005 * s);
                rivet(`rivet.${tag}.${sg > 0 ? 'L' : 'R'}`, { p: add(q.p, mul(q.n, PART_GAP)), n: q.n });
              }
            }
            if (part.style === 'jeans' && sg < 0 && scoop) {
              // the coin pocket on the wearer's right, under the waistband inside the scoop's J: as large as fits it with
              // half a centimetre to spare (the trade's at most), its outer edge 1.2 cm or more off the side seam, in the
              // middle of what is left (Kobina, 27 Nov: it lay over the front pocket's edge), a rivet at each top corner.
              // Laid round the body, not as seen from the front: by the side seam a front view's x hardly moves
              const { tB, y0, yB, tA } = scoop, rr = radius(around((tA + tB) / 2, y0 - 0.03 * s).p), n = SCOOP_ROUND;
              const Aw = Math.abs(tB - tA) * rr, Bh = y0 - yB, spare = 0.005 * s, g0 = 0.012 * s, top = 0.003 * s;
              let ch = Math.min(PART_SIZE.coinPocket[1] * s, 0.75 * Bh), cw = 0, X = 0;
              for (let it = 0; it < 12; it++) {
                X = (Aw - spare) * Math.max(0, 1 - ((top + ch) / (Bh - spare)) ** n) ** (1 / n);
                cw = Math.min(PART_SIZE.coinPocket[0] * s, X - g0);
                if (cw >= 0.85 * ch) break;
                ch *= 0.93;
              }
              if (cw > 0.025 * s) {
                const g = g0 + Math.max(0, X - g0 - cw) / 2, yTop = y0 - top;
                const at = (d: number, y: number) => around(tB - (sg * d) / rr, y);
                const nA = Math.max(1, Math.round(cw / hp)), nY = Math.max(1, Math.round(ch / hp));
                // (one ply up, on the cloth inside the J as a back pocket is: three plies up, to clear the scoop's strip it
                // once lay over, it stood 7 mm off the hip, Kobina, 27 Nov)
                soft(seat(Array.from({ length: nY + 1 }, (_, i) => Array.from({ length: nA + 1 }, (_, j) => lift(at(g + (cw * j) / nA, yTop - (ch * i) / nY)))), ALL));
                for (const [e, d] of [[1, g + 0.004 * s], [-1, g + cw - 0.004 * s]] as const) { const q = at(d, yTop - 0.005 * s); rivet(`rivet.coin.${e > 0 ? 'a' : 'b'}`, { p: lift(q), n: q.n }); }
              }
            }
          }
          break;
        }
        if (part.style === 'cargo') {
          // (mid-thigh, its foot kept 2.5 cm over a short leg's hem and its height cut to fit; a full leg's end is its
          // ankle's opening, cargo trousers')
          const legEnd = (sd: 'L' | 'R') => opening(built.openings.some((x) => x.name === `leg.${sd}`) ? `leg.${sd}` : `ankle.${sd}`);
          const hemY = Math.max(...(['L', 'R'] as const).map((sd) => { const L = legEnd(sd).p; return L.reduce((a, q) => a + q[1], 0) / L.length; }));
          const yTop = Math.min((B.lm('crotch')[1] + B.lm('knee.L')[1]) / 2 + (PART_SIZE.cargoPocket[1] * s) / 2, B.lm('crotch')[1] - 0.05 * s);
          const ph = Math.min(PART_SIZE.cargoPocket[1] * s, yTop - hemY - 0.025 * s);
          for (const sd of ['L', 'R'] as const) {
            // (on the leg's side, centred on its depth there and no wider than 70 % of it: a regular leg's side is
            // shallower than the pocket, and its corner was off the cloth)
            const sg = sd === 'L' ? 1 : -1;
            let z0 = Infinity, z1 = -Infinity;
            for (let i = 0; i < 3 * built.outer.triangles; i++) {
              const v = 3 * built.tri[i], x = built.pos[v], y = built.pos[v + 1], z = built.pos[v + 2];
              if (sg * x > 0.03 * s && y < yTop && y > yTop - ph) { z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
            }
            const zc = (z0 + z1) / 2, pw = Math.min(PART_SIZE.cargoPocket[0] * s, 0.7 * (z1 - z0));
            // a bellows pocket (the drive's Men Basic Cargo Short, docs/adam/bespoke/pockets-vs-reference.png):
            // its face standing off the thigh on its gussets, deeper at its foot than at its mouth (it was a patch
            // lying flat on the leg)
            const [dTop, dFoot] = PART_SIZE.bellows.map((x) => x * s);
            soft(seat(bellows(sd, zc, pw, yTop, ph, dTop, dFoot), ALL));
            // its flap over its mouth, a little wider, over the face's top, and the flap's snap
            // (over the face where the flap ends, the deeper the further down: over its mouth's alone the face stood
            // through the flap's foot)
            const fh = Math.min(PART_SIZE.cargoFlap * s, 0.4 * ph), fw = pw + 0.008 * s;
            const dF = dTop + (dFoot - dTop) * Math.min(1, (fh - 0.006 * s) / (ph - 0.004 * s)), kF = 2.4 + dF / (PART_GAP + PART_THICK);
            soft(seat(patch(sd, zc + fw / 2, zc - fw / 2, yTop + 0.006 * s, yTop + 0.006 * s - fh, kF), { top: true }));
            const q = face(sd, zc, yTop + 0.006 * s - fh + 0.012 * s);
            rigid(`snap.cargo.${sd}`, lift(q, kF + 1), q.n);
          }
        } else if (I.parts.some((p) => p.kind === 'pockets' && p.style === 'jeans')) {
          // a jeans' back pockets (the reference's): five-sided, their foot coming to a point 2 cm under their corners,
          // a little narrower at the foot than at the top, a rivet at each top corner
          // (Kobina, 27 Nov: "the back pockets are broken": its rows were level, evenly down from the top, and none fell
          // on the corners where the sides meet the V, so the outline cut each corner where the rows happened to fall
          // and its foot ended in a row 1.2 mm across. Now each column runs from the top to its own foot on the V, so the
          // grid's border is the outline: its sides the first and last columns, the V its last row, the corners and the
          // tip grid points, an even count of columns putting one on the tip)
          const wT = 0.135 * s, wB = 0.125 * s, side = 0.13 * s, point = 0.02 * s, yTop = yW - 0.075 * s;
          const nY = Math.max(6, Math.round((side + point) / hp)), nX = 2 * Math.max(3, Math.round(wT / (2 * hp)));
          const hwAt = (d: number) => (wT + (wB - wT) * Math.min(1, d / side)) / 2;
          for (const sg of [-1, 1]) {
            const xc = sg * 0.075 * s;
            soft(seat(Array.from({ length: nY + 1 }, (_, i) => Array.from({ length: nX + 1 }, (_, j) => {
              const u = 1 - (2 * j) / nX, d = ((side + point * (1 - Math.abs(u))) * i) / nY;
              return lift(face('back', xc + u * hwAt(d), yTop - d));
            })), ALL));
            for (const e of [-1, 1]) { const q = face('back', xc + e * (wT / 2 - 0.005 * s), yTop - 0.005 * s); rivet(`rivet.back.${sg > 0 ? 'L' : 'R'}.${e > 0 ? 'a' : 'b'}`, { p: lift(q), n: q.n }); }
          }
        } else {
          // the back's (Kobina, 26 Nov: "let's continue cooking the other garments"; they were flat rectangles): a
          // chino's and a trouser's welt pockets, a slit between two lips, buttoned under it; a cargo pair's patch
          // pockets under a buttoned flap (the drive's Men Basic Cargo Short); else a patch pocket. Its `shape` says
          const front = I.parts.find((x) => x.kind === 'pockets' && (x.style === 'slant' || x.style === 'side'));
          const shape = String(part.shape ?? (I.parts.some((x) => x.kind === 'pockets' && x.style === 'cargo') ? 'flap' : front ? 'welt' : 'patch'));
          const [pw, ph] = PART_SIZE.backPocket.map((x) => x * s), yTop = yW - 0.085 * s;
          for (const sg of [-1, 1]) {
            const xc = sg * 0.07 * s, sd = sg > 0 ? 'L' : 'R';
            if (shape === 'welt') {
              const yS = yW - PART_SIZE.welt[2] * s;
              soft(seat(welt(xc, yS, PART_SIZE.welt[0] * s, PART_SIZE.welt[1] * s), ALL));
              const q = face('back', xc, yS - 0.0095 * s);
              rigid(`button.back.${sd}`, lift(q, 2), q.n, 0.0055 * s);
              continue;
            }
            // a patch: its middle swelling off the seat a little, as a pocket does
            soft(seat(swollen('back', xc + pw / 2, xc - pw / 2, yTop, yTop - ph, PART_SIZE.pocketSwell * s), ALL));
            if (shape === 'flap') {
              // (sewn along its top, over the cloth above the pocket; its sides and foot hang free over the pocket)
              const fw = pw + 0.006 * s, fh = PART_SIZE.backFlap * s, yF = yTop + 0.008 * s, kF = 2.4 + (PART_SIZE.pocketSwell * s) / (PART_GAP + PART_THICK);
              soft(seat(patch('back', xc + fw / 2, xc - fw / 2, yF, yF - fh, kF), { top: true }));
              const q = face('back', xc, yF - fh + 0.012 * s);
              rigid(`button.back.${sd}`, lift(q, kF + 1), q.n, 0.0055 * s);
            }
          }
        }
        break;
      }
      case 'zip': {
        // ADR-0040: its tape and teeth down the middle, its pull at the top. A top's down the front from the neckline
        // to the hem (`half`: down the chest); a skirt's down the back from the waist, a dress's from the neckline
        const back = I.block !== 'bodice', w = PART_SIZE.zip * s;
        const L = opening(back && I.block === 'skirt' ? 'waist' : 'neck');
        const mid = L.p.filter((q) => (back ? q[2] < 0 : q[2] > 0)).reduce((m, q) => (Math.abs(q[0]) < Math.abs(m[0]) ? q : m));
        const top = mid[1] - 0.004 * s;
        let bottom: number;
        if (back) bottom = top - (I.block === 'skirt' ? PART_SIZE.skirtZip : PART_SIZE.dressZip) * s;
        else if (part.length === 'half') bottom = top - PART_SIZE.halfZip * s;
        else {
          // (from the hem's highest point under the zip: a top's hem is draped as cloth, ADR-0042, not level, and from its
          // middle point alone the zip's foot ran past the hem a millimetre to one side of it)
          const hem = opening('hem'), front = hem.p.filter((q) => q[2] > 0), under = front.filter((q) => Math.abs(q[0]) <= Math.max(w, 2 * h));
          const f = under.length ? under.reduce((m, q) => (q[1] > m[1] ? q : m)) : front.reduce((m, q) => (Math.abs(q[0]) < Math.abs(m[0]) ? q : m));
          bottom = f[1] + (has('hemBand') ? 0.001 : 0.003) * s;
        }
        /** a slider at `s0` along the line and its pull hanging from it down the line (rigid, metal) */
        const hardware = (line: { p: V3; n: V3; a: V3; t: V3 }[], cum: number[], base: number, sl: readonly number[], pl: readonly number[]) => {
          const along = (d: number) => { let i = 0; while (i < cum.length - 2 && cum[i + 1] < d) i++; const f = Math.min(1, Math.max(0, (d - cum[i]) / Math.max(1e-9, cum[i + 1] - cum[i]))); const A = line[i], Bq = line[i + 1]; return { p: lerp(A.p, Bq.p, f), n: unit(lerp(A.n, Bq.n, f)), a: unit(lerp(A.a, Bq.a, f)), t: unit(lerp(A.t, Bq.t, f)) }; };
          const [wTop, wFoot, sLen, sHigh] = sl, s0 = 0.0008;
          metal('zip.slider', loft(Array.from({ length: 7 }, (_, k) => {
            const f = k / 6, q = along(s0 + sLen * f), shape = [0.6, 0.92, 1, 1, 1, 0.95, 0.7][k];
            return { c: add(q.p, mul(q.n, base - 0.0004)), across: q.a, out: q.n, w: (wTop + (wFoot - wTop) * f) * (k === 0 || k === 6 ? 0.9 : 1), h: sHigh * shape };
          })));
          // (its pull from a lug on the slider's face, lying down over the teeth)
          const [pw, pLen, pT] = pl, d0 = s0 + 0.55 * sLen, hinge = along(d0), endQ = along(d0 + pLen);
          const p0 = add(hinge.p, mul(hinge.n, base + sHigh + 0.4 * pT)), p1 = add(endQ.p, mul(endQ.n, base + TRIM.chain.high + 0.0006 + pT / 2));
          metal('zip.pull', loft(Array.from({ length: 9 }, (_, k) => {
            const f = k / 8, q = along(d0 + pLen * f), c0 = lerp(p0, p1, f), round = f > 0.72 ? Math.sqrt(Math.max(0.05, 1 - ((f - 0.72) / 0.28) ** 2)) : f < 0.1 ? 0.75 + 2.5 * f : 1;
            return { c: add(c0, mul(q.n, -pT / 2)), across: q.a, out: q.n, w: pw * round, h: pT };
          })));
          return along;
        };
        if (back) {
          // an invisible zip's (a skirt's, a dress's): its seam and its small slider and teardrop pull at the top
          soft(patch('back', 0.003 * s, -0.003 * s, top, bottom));
          const K = 6, line = Array.from({ length: K + 1 }, (_, k) => { const q = face('back', 0, top - ((0.04 * s) * k) / K); return { p: q.p, n: q.n, a: unit(cross(q.n, [0, -1, 0])), t: [0, -1, 0] as V3 }; });
          const cum = [0];
          for (let i = 1; i < line.length; i++) cum.push(cum[i - 1] + len(sub(line[i].p, line[i - 1].p)));
          hardware(line, cum, PART_GAP + PART_THICK, TRIM.hidden.slider, TRIM.hidden.pull);
          break;
        }
        // (Kobina, 25 Nov: "zip flaps … look like shit": a flat strip and a flat tab. Now the reference hoodie's: its
        // tapes, its chain of teeth either side meshed down the middle, its slider at the top with its pull lying down
        // over the teeth, and a separating zip's box at its foot; up a band collar between its ends to its top)
        const cl = TRIM.chain, ply = PART_GAP + PART_THICK;
        const raw: { p: V3; n: V3; lift: number }[] = [], cf = collarFront as ((f: number) => { p: V3; n: V3 }) | null;
        if (cf) for (let k = 0; k <= 6; k++) { const q = cf(0.94 - (0.9 * k) / 6); raw.push({ ...q, lift: 0.0004 }); }
        const yTopCloth = cf ? Math.min(top, cf(0).p[1] - 0.003 * s) : top;
        const K = Math.max(6, Math.round((yTopCloth - bottom) / (0.008 * s)));
        for (let k = 0; k <= K; k++) {
          const y = yTopCloth + ((bottom - yTopCloth) * k) / K, q = frontHit(0, y) ?? face('front', 0, y), last = raw[raw.length - 1];
          // (past the front's hem a ray from the front goes on to the back: the zip ends where the front does)
          if (last && q.p[2] < last.p[2] - 0.02 * s) break;
          raw.push({ p: q.p, n: q.n, lift: ply });
        }
        // (an even line, 4 mm a step, its way across and along)
        const centre = smoothPath(raw.map((q) => add(q.p, mul(q.n, q.lift))), Math.max(8, Math.round(pathLen(raw.map((q) => q.p)) / 0.004)));
        const line = centre.map((p, i) => {
          let best = raw[0], bd = Infinity;
          for (const q of raw) { const d = len(sub(add(q.p, mul(q.n, q.lift)), p)); if (d < bd) { bd = d; best = q; } }
          const t = unit(sub(centre[Math.min(centre.length - 1, i + 1)], centre[Math.max(0, i - 1)]));
          let a = unit(cross(best.n, t));
          if (a[0] < 0) a = mul(a, -1);
          return { p, n: unit(sub(best.n, mul(t, dot(best.n, t)))), a, t };
        });
        const cum = [0];
        for (let i = 1; i < line.length; i++) cum.push(cum[i - 1] + len(sub(line[i].p, line[i - 1].p)));
        // the tapes, each point on whatever is under it (straight across, the tapes' edges sank into the cloth where
        // it bulged); up the collar between its ends as they are
        const tw = TRIM.tape * s, nX = 4, yCloth = raw.find((q) => q.lift === ply)?.p[1] ?? Infinity;
        const onTop = (q: V3, n: V3): V3 => {
          let best: V3 | null = null, bh = -Infinity;
          for (const S of [surf, ...over]) {
            let on: { p: V3; n: V3 };
            try { on = S.closest(q, 0.03); } catch { continue; }
            const ht = dot(sub(on.p, q), n);
            if (len(sub(on.p, q)) < 0.02 * s && ht > bh) { bh = ht; best = add(on.p, mul(on.n, ply)); }
          }
          return best ?? q;
        };
        // (a row every 8 mm, grown as the level's spacing is: at 8 mm on every level a jacket's tapes were 1,200 triangles)
        const every = Math.max(2, Math.round(fine(0.008) / 0.004));
        soft(line.filter((_, i) => i % every === 0 || i === line.length - 1).map((q) => Array.from({ length: nX + 1 }, (_, j) => {
          const x = add(q.p, mul(q.a, -tw / 2 + (tw * j) / nX));
          return q.p[1] > yCloth + 0.002 * s ? x : onTop(x, q.n);
        // (out of the neck and the torso: up a band collar under a child's chin, shirtCollar's)
        })), false, PART_THICK, false, undefined, undefined, B.regionsOf(['neck', 'torso']));
        // the teeth, either side in turn, each a little wedge over the tape reaching past the middle into the other side's,
        // its ridge across the chain (closed: two slopes, two ends and a bottom, wound outward whichever way the line's
        // frame turns; with no bottom each tooth left 4 edges open, 229-344 teeth a jacket, which the checks' closed mesh
        // refused. A box of 12 triangles they were, a jacket's teeth and tapes 5,728 of its 12,000 at every level and its
        // body made at 3,104 (27 Nov)). On the street's close level, where one is not seen from another, as far apart and as
        // long as its spacing was grown: at the pitch there its teeth alone were over its target, and its body was made at
        // 264 triangles to make room
        const pts: V3[] = [], tri: number[] = [];
        const tW = 0.64 * cl.width, offX = (cl.width - tW) / 2, total = cum[cum.length - 1], apart = (I.level ?? 0) > 0 ? grown : 1;
        const along = hardware(line, cum, 0.0002, TRIM.slider, TRIM.pull);
        for (let j = 0, d = 0.002; d < total - 0.002; j++, d += (cl.pitch / 2) * apart) {
          const q = along(d), side = j % 2 ? 1 : -1, c0 = add(q.p, mul(q.a, side * offX));
          const v0 = pts.length;
          for (const [x, y, z] of [[-1, -1, 0], [1, -1, 0], [1, 1, 0], [-1, 1, 0], [-0.8, 0, 1], [0.8, 0, 1]]) {
            pts.push(add(c0, add(add(mul(q.a, (x * tW) / 2), mul(q.t, (y * cl.tooth * apart) / 2)), mul(q.n, z * cl.high - 0.0002))));
          }
          const inward = dot(cross(q.a, q.t), q.n) < 0;
          for (const f of [[0, 1, 5, 4], [1, 2, 5], [2, 3, 4, 5], [3, 0, 4], [0, 3, 2, 1]]) {
            const g = inward ? [...f].reverse() : f;
            tri.push(v0 + g[0], v0 + g[1], v0 + g[2]);
            if (g.length === 4) tri.push(v0 + g[0], v0 + g[2], v0 + g[3]);
          }
        }
        out.push({ built: mesh(pts, tri), mat: 3, plain: true });
        // a separating zip's box at its foot
        if (part.length !== 'half') {
          const [sw, sLen, sHigh] = TRIM.stop;
          metal('zip.stop', loft(Array.from({ length: 4 }, (_, k) => { const q = along(total - sLen + (sLen * k) / 3 - 0.0005); return { c: add(q.p, mul(q.n, -0.0003)), across: q.a, out: q.n, w: sw * (k === 0 || k === 3 ? 0.9 : 1), h: sHigh * (k === 3 ? 0.8 : 1) }; })));
        }
        break;
      }
      case 'hood': {
        // a hood down (ADR-0040, docs/adam/bespoke/hoodie-vs-reference.png; it was a cape laid flat on the back
        // 26 cm down, a V, then a funnel stood up the neck as the drive's Men Basic Hooded Jacket's, made with no head
        // in it): an empty bag fallen back off the head.
        // From the neckline its sides roll up off the neck's foot and fall over outward, low at the throat; behind, its
        // body a bag, from the back neckline down to its foot on the back and up its far wall to the rim, open above.
        // Each point of the neckline (and as many between, HOOD.fine apart) its profile, a cubic from the seam to the
        // rim through the front's, the side's or the back's (HOOD), with the reference's few folds, kept off the skin
        // and off the cloth under it; then taken down by remesh (reduce.ts) to what its shape needs
        const reduce = canReduce(), step = reduce ? HOOD.fine * s : hp;
        const neck = opening('neck'), n0 = neck.p.length;
        const ds = neck.p.reduce((a, q, i) => a + len(sub(neck.p[(i + 1) % n0], q)), 0) / n0, m = Math.max(1, Math.ceil(ds / step)), n = n0 * m;
        const np = Array.from({ length: n }, (_, j) => { const i = Math.floor(j / m), f = (j % m) / m; return lerp(neck.p[i], neck.p[(i + 1) % n0], f); });
        const ni = Array.from({ length: n }, (_, j) => { const i = Math.floor(j / m), f = (j % m) / m; return unit(lerp(neck.into[i], neck.into[(i + 1) % n0], f)); });
        const c = mul(np.reduce((a, q) => add(a, q), [0, 0, 0] as V3), 1 / n);
        const az = (i: number) => Math.atan2(np[i][0] - c[0], np[i][2] - c[2]), around = (i: number) => Math.abs(az(i)) / Math.PI; // 0 the front, 1 the back
        const up: V3 = [0, 1, 0], skin = B.regionsOf(['scalp', 'face', 'neck', 'torso']), g = PART_GAP + PART_THICK;
        const sm = (x: number) => x * x * (3 - 2 * x), mix = (A: number[][], Bp: number[][], f: number) => A.map((q, k) => [q[0] + (Bp[k][0] - q[0]) * f, q[1] + (Bp[k][1] - q[1]) * f]);
        const clamp01 = (x: number) => Math.min(1, Math.max(0, x)), [b0] = HOOD.backFrom;
        // (the back's reached ever faster to its middle (x²(2 - x): its slope whole there), the two sides meeting in a
        // point rounded over HOOD.tip round the neck: the reference's foot, seen from behind)
        const profile = (i: number) => {
          const a = around(i);
          if (a < b0) return mix(HOOD.front, HOOD.side, sm(clamp01(a / HOOD.sideFrom)));
          const ps = Math.PI - Math.abs(az(i)), x = clamp01((1 - Math.hypot(ps, HOOD.tip) / Math.PI - b0) / (1 - HOOD.tip / Math.PI - b0));
          return mix(HOOD.side, HOOD.back, x * x * (2 - x));
        };
        const outOf = (i: number) => unit([np[i][0] - c[0], 0, np[i][2] - c[2]]);
        const curve = (i: number, t: number): V3 => {
          const q = np[i], o = outOf(i), [P1, P2, P3] = profile(i), u = 1 - t;
          const w1 = 3 * u * u * t, w2 = 3 * u * t * t, w3 = t * t * t;
          return add(q, add(mul(o, s * (w1 * P1[0] + w2 * P2[0] + w3 * P3[0])), mul(up, s * (w1 * P1[1] + w2 * P2[1] + w3 * P3[1]))));
        };
        // (its folds, into the bag: the tuck across its far wall `above` its foot, a lens as wide as `half` either side
        // of the middle, its lip in under the wall over it, most at the step and none at the foot; and a soft fold down
        // each flank, from the seam's first fifth to the rim's last quarter. `d` how far down the fall from the seam,
        // `foot` the bag's lowest point's, `x` how far across from the middle there)
        const T = HOOD.tuck, FL = HOOD.flank;
        const fold = (i: number, t: number, d: number, foot: number, x: number) => {
          const lens = Math.max(0, 1 - (x / (T.half * s)) ** 2), at = foot + T.above * s;
          const lip = d <= foot ? 0 : d < at ? sm((d - foot) / (at - foot)) : 1 - sm(clamp01((d - at) / (T.run * s)));
          const tuck = T.depth * s * lens * lip;
          const flank = FL.depth * s * Math.exp(-(((around(i) - FL.at) / FL.width) ** 2)) * sm(clamp01((t - 0.1) / 0.2)) * (1 - sm(clamp01((t - 0.7) / 0.3)));
          return tuck + flank;
        };
        // (its rows evened along each profile: the back's 30 cm, the throat's 2)
        const M = 120, nR = Math.max(4, Math.round((0.3 * s) / step));
        const cols = Array.from({ length: n }, (_, i) => {
          const fine = Array.from({ length: M + 1 }, (_, k) => curve(i, k / M)), cum = [0];
          for (let k = 1; k <= M; k++) cum.push(cum[k - 1] + len(sub(fine[k], fine[k - 1])));
          const kF = fine.reduce((best, q, k) => (q[1] < fine[best][1] ? k : best), 0), foot = cum[kF], x = fine[kF][0] - c[0];
          const pn = cross(outOf(i), up);
          return Array.from({ length: nR + 1 }, (_, r) => {
            const d = (cum[M] * r) / nR;
            let k = 0;
            while (k < M - 1 && cum[k + 1] < d) k++;
            let p = lerp(fine[k], fine[k + 1], Math.min(1, (d - cum[k]) / Math.max(1e-9, cum[k + 1] - cum[k])));
            // (folded across its fall: along the profile's plane's normal to the curve, into the bag)
            if (r) p = add(p, mul(unit(cross(pn, sub(fine[k + 1], fine[k]))), fold(i, r / nR, d, foot, x)));
            // (off the skin by its hug, from none at the seam to all of it three rows up: pushed at the seam too, its
            // foot rose off the neckline and the skin showed under it; and below the neckline off the cloth it falls on)
            const hh = B.nearest(p, 0.08, skin), up3 = Math.min(1, (r * step) / (3 * hp));
            if (hh && hh.d < HOOD.hug * s + g) p = add(p, mul(hh.n, (HOOD.hug * s + g - hh.d) * up3));
            if (r && p[1] < np[i][1]) { const on = surf.closest(p), above = dot(sub(p, on.p), on.n), lie = g * up3; if (above < lie) p = add(p, mul(on.n, lie - above)); }
            return r ? p : add(p, mul(surf.closest(p).n, g));
          });
        });
        // (its foot lapped 8 mm down onto the cloth under the seam: from the neckline's own points, the skin showed in a
        // sliver between it and the cloth at the shoulders)
        const lap = np.map((q, i) => lift(surf.closest(add(q, mul(ni[i], HOOD.lap * s)))));
        const grid = [lap, ...Array.from({ length: nR + 1 }, (_, r) => cols.map((cl) => cl[r]))];
        const rr = HOOD.rim * s;
        if (!reduce) {
          soft(grid, true, PART_THICK, true, 'hood');
          const rim = cols.map((cl) => add(cl[nR], mul(unit(sub(cl[nR - 1], cl[nR])), 0.6 * rr)));
          out.push({ built: tube([...rim, rim[0], rim[1]], () => rr, island++), mat: 0 });
          break;
        }
        // its outer surface as made, as remesh reads it: each quad split along its shorter diagonal, turned out as the
        // cloth under its foot faces; its UVs in metres, round each row (none at the back's middle) and down the fall
        // from the seam, its seam at the throat, a column given twice, once for each side (finish's flattening of 15,000
        // triangles took a quarter of a second each make)
        const R0 = grid.length, iF = np.reduce((best, _, i) => (Math.abs(az(i)) < Math.abs(az(best)) ? i : best), 0);
        const roundAt = grid.map((row) => {
          const u = new Float64Array(n + 1);
          for (let k = 1; k <= n; k++) u[k] = u[k - 1] + len(sub(row[(iF + k) % n], row[(iF + k - 1) % n]));
          return u;
        });
        const downAt = grid.map((_, r) => cols.map((cl, i) => (r === 0 ? -len(sub(cl[0], lap[i])) : 0)));
        for (let i = 0; i < n; i++) { let d = 0; for (let r = 2; r < R0; r++) { d += len(sub(grid[r][i], grid[r - 1][i])); downAt[r][i] = d; } }
        const u0 = ISLAND_SPACING * island++ + PANEL_PHASE + 0.5, wpos: number[] = [], wuv: number[] = [], wtri: number[] = [];
        // (the vertices: row r, round from the throat k = 0..n, the k = n column the k = 0 one's other side; u none at
        // the back's middle, half each row's round either way at the throat)
        const vid = (r: number, k: number) => r * (n + 1) + k;
        for (let r = 0; r < R0; r++) for (let k = 0; k <= n; k++) {
          const i = (iF + k) % n, q = grid[r][i];
          wpos.push(q[0], q[1], q[2]); wuv.push(u0 + roundAt[r][k] - roundAt[r][n] / 2, downAt[r][i]);
        }
        const nTest = [0, Math.floor(n / 4), Math.floor(n / 2), Math.floor((3 * n) / 4)].reduce((acc, k) => {
          const a = grid[0][(iF + k) % n], b = grid[0][(iF + k + 1) % n], c = grid[1][(iF + k) % n];
          return acc + dot(cross(sub(b, a), sub(c, a)), surf.closest(a).n);
        }, 0);
        for (let r = 0; r + 1 < R0; r++) for (let k = 0; k < n; k++) {
          const A = vid(r, k), Bq = vid(r, k + 1), C = vid(r + 1, k + 1), D = vid(r + 1, k);
          const P3 = (v: number): V3 => [wpos[3 * v], wpos[3 * v + 1], wpos[3 * v + 2]];
          const two = len(sub(P3(A), P3(C))) <= len(sub(P3(Bq), P3(D))) ? [[A, Bq, C], [A, C, D]] : [[A, Bq, D], [Bq, C, D]];
          for (const t of two) wtri.push(...(nTest > 0 ? t : [t[0], t[2], t[1]]));
        }
        let area = 0;
        for (let t = 0; t < wtri.length; t += 3) { const A = 3 * wtri[t], Bq = 3 * wtri[t + 1], C = 3 * wtri[t + 2]; area += len(cross([wpos[Bq] - wpos[A], wpos[Bq + 1] - wpos[A + 1], wpos[Bq + 2] - wpos[A + 2]], [wpos[C] - wpos[A], wpos[C + 1] - wpos[A + 1], wpos[C + 2] - wpos[A + 2]])) / 2; }
        const red = reduceKeepUv({ pos: Float32Array.from(wpos), uv: Float32Array.from(wuv), tri: Uint32Array.from(wtri) }, Math.max(HOOD.least, area / (0.5 * (HOOD.cell * hp) ** 2)));
        // (welded again where the seam's two sides meet: one surface, its openings its foot and its rim)
        const weld = new Map<string, number>(), P: V3[] = [], vm: number[] = [];
        for (let v = 0; v < red.pos.length / 3; v++) {
          const q: V3 = [red.pos[3 * v], red.pos[3 * v + 1], red.pos[3 * v + 2]], key = q.join(',');
          let id = weld.get(key);
          if (id === undefined) { id = P.length; weld.set(key, id); P.push(q); }
          vm.push(id);
        }
        const hb = slabOfTris(P, Array.from(red.tri, (v) => vm[v]), Array.from(red.tri).flatMap((v) => [red.uv[2 * v], red.uv[2 * v + 1]]));
        out.push({ built: hb, mat: 0, name: 'hood' });
        over.push(new Surface(hb));
        // (its rim turned over the cords' channel: a roll round it, just in from its edge, through the rim's points
        // remesh kept, each where it was made)
        const f32 = (q: V3) => Array.from(Float32Array.from(q)).join(','), onRim = new Map<string, number>();
        for (let i = 0; i < n; i++) onRim.set(f32(cols[i][nR]), i);
        const kept = [...new Set(P.map((q) => onRim.get(q.join(','))).filter((i): i is number => i !== undefined))].sort((x, y) => x - y);
        const rim = kept.map((i) => add(cols[i][nR], mul(unit(sub(cols[i][nR - 1], cols[i][nR])), 0.6 * rr)));
        if (rim.length > 2 && rr > 0) out.push({ built: tube([...rim, rim[0], rim[1]], () => rr, island++, 8), mat: 0 });
        break;
      }
      case 'hemBand': {
        // a rib band round the hem (ADR-0040), up from it on the cloth: a hoodie's, a jacket's. Two lifts off the cloth
        // gathered under it, a doubled rib's thickness: at one, a sweatshirt worn over an untucked tee had its band and
        // the cloth under it put on the same surface over the tee's hem by the fit, and its body's pleats came through
        // the band at the side and the front, 1 cm tabs of its cloth on the band (27 Nov)
        const L = opening('hem'), all = L.p.map((_, i) => i);
        soft(fromOpening(L, all, () => PART_SIZE.hemBand * s, 2), true, PART_THICK, true, 'hemBand');
        break;
      }
      case 'neckBand': {
        // a tee's rib round its neckline, or a binding (a tank's, a scoop's): not under a collar or a hood, which have
        // their own
        if (has('collar') || has('hood') || !built.openings.some((o) => o.name === 'neck')) break;
        const bind = part.style === 'binding';
        edgeBand('neck', (Number(part.width) || (bind ? PART_SIZE.binding : PART_SIZE.neckRib)) * s, (bind ? PART_SIZE.bindingRoll * s : 0), !bind, part.tint !== undefined);
        break;
      }
      case 'armBands': {
        // a sleeveless top's armholes bound
        for (const sd of ['L', 'R'] as const) if (built.openings.some((o) => o.name === `armhole.${sd}`)) edgeBand(`armhole.${sd}`, (Number(part.width) || PART_SIZE.binding) * s, PART_SIZE.bindingRoll * s, false, part.tint !== undefined);
        break;
      }
      case 'hemBinding': {
        // a hem bound as a neckline's binding is (a hi-vis vest's: Kobina's model's, its edges bound dark all round)
        edgeBand('hem', (Number(part.width) || PART_SIZE.binding) * s, PART_SIZE.bindingRoll * s, false, part.tint !== undefined);
        break;
      }
      case 'tape': {
        // a hi-vis top's retro-reflective tape (TAPE): `bands` round the body, each its foot's height over the hem along
        // the cloth (m, an adult's), broken where a placket closes the front; `braces` 'straight' (up the front from the
        // top band, over each shoulder's strap and down the back to it) or 'none'. Sewn down along its edges
        const w = (Number(part.width) || TAPE.width) * s, thin = TAPE.thick;
        const feet = (Array.isArray(part.bands) ? (part.bands as unknown[]).map(Number) : TAPE.bands).filter((x) => x >= 0).map((x) => x * s).sort((a, b) => a - b);
        const L = evenLoop('hem', Math.min(hp, fine(0.01))), n = L.length;
        const gap = has('placket') ? placketW / 2 + 0.003 * s : has('zip') ? (PART_SIZE.zip / 2 + 0.003) * s : 0;
        // (round from the front's middle: a band broken at the placket one run, its ends either side of it)
        let i0 = -1;
        L.forEach((q, i) => { if (q.p[2] > 0 && (i0 < 0 || Math.abs(q.p[0]) < Math.abs(L[i0].p[0]))) i0 = i; });
        const round = Array.from({ length: n }, (_, k) => L[(Math.max(0, i0) + k) % n]).filter((q) => !(gap > 0 && q.p[2] > 0 && Math.abs(q.p[0]) < gap));
        const nR = Math.max(2, Math.round(w / Math.min(hp, fine(0.006))));
        const clear = (g: V3[][]) => clearOf(g, thin).g;
        let topEdge: V3[] = [];
        for (const h0 of feet) {
          // (each column marched up the cloth from the hem to the band's foot, then across the band)
          const nS = Math.max(1, Math.round(h0 / Math.min(hp, fine(0.01))));
          const cols = round.map((q) => {
            const a = h0 > 0 ? surf.march(q.p, q.into, h0 / nS, nS) : [q.p];
            const d = a.length > 1 ? unit(sub(a[a.length - 1], a[a.length - 2])) : q.into;
            return surf.march(a[a.length - 1], d, w / nR, nR).map((p) => lift(surf.closest(p)));
          });
          topEdge = cols.map((c) => c[nR]);
          // (in pieces meeting at the side seams, each on the panel under it and smaller than it: the Wardrobe's live
          // cloth carries a piece lying on another only on one with as many points or more (runtime/live.ts, a pocket
          // on its panel), and a band whole, 376 points at the editor level, lay half on the back panel's 568 and half on
          // the fronts' 208 either side of the zip: in the window it was let fall, hanging off the hips. Its ends at the
          // zip seated, the ends that meet left square)
          const m = cols.length, iX = (sg: number) => cols.reduce((b, c, i) => (sg * c[0][0] > sg * cols[b][0][0] ? i : b), 0);
          const [a, b] = [iX(1), iX(-1)].sort((x, y) => x - y);
          const runs: { from: number; to: number; first: boolean; last: boolean }[] = gap > 0 && 0 < a && a < b && b < m - 1
            ? [{ from: 0, to: a, first: true, last: false }, { from: a, to: b, first: false, last: false }, { from: b, to: m - 1, first: false, last: true }]
            : gap > 0 ? [{ from: 0, to: m - 1, first: true, last: true }] : [{ from: a, to: b, first: false, last: false }, { from: b, to: m + a, first: false, last: false }];
          for (const run of runs) {
            const cs = Array.from({ length: run.to - run.from + 1 }, (_, k) => cols[(run.from + k) % m]);
            const grid = Array.from({ length: nR + 1 }, (_, r) => cs.map((c) => c[r]));
            soft(clear(seat(grid, { top: true, bottom: true, left: run.first, right: run.last }, { top: true, bottom: true }, thin)), false, thin, false, 'tape');
          }
        }
        if (String(part.braces ?? 'straight') === 'none' || !topEdge.length) break;
        // the braces: each up its strap's middle (between the neckline's side and the armhole's top, at the shoulder),
        // its foot on the top band's top edge TAPE.braceFoot of that in, front and back
        const neck = opening('neck').p, yMax = Math.max(...Array.from({ length: built.pos.length / 3 }, (_, v) => built.pos[3 * v + 1])) + 0.3;
        const step = Math.min(hp, fine(0.008)), nW = Math.max(3, Math.round(w / Math.min(hp, fine(0.006))));
        // (the edges a brace keeps off: the neckline's and the armholes', each with its binding's width, as edgeBand lays it)
        const bandOf = (k: string) => {
          const q = I.parts.find((x) => x.kind === k);
          return !q ? 0 : (Number(q.width) || (k === 'neckBand' && q.style !== 'binding' ? PART_SIZE.neckRib : PART_SIZE.binding)) * s;
        };
        const edges: [string, number][] = [['neck', bandOf('neckBand')], ...(['L', 'R'] as const).filter((sd) => built.openings.some((o) => o.name === `armhole.${sd}`)).map((sd): [string, number] => [`armhole.${sd}`, bandOf('armBands')])];
        for (const sd of ['L', 'R'] as const) {
          const sg = sd === 'L' ? 1 : -1;
          if (!built.openings.some((o) => o.name === `armhole.${sd}`)) continue;
          const arm = opening(`armhole.${sd}`).p, A = arm.reduce((m, q) => (q[1] > m[1] ? q : m));
          const xN = Math.max(...neck.filter((q) => sg * q[0] > 0).map((q) => sg * q[0]));
          const xm = sg * (xN + sg * A[0]) / 2, xf = xm * TAPE.braceFoot;
          // (its foot on the band's top edge at xf, front and back)
          const footOn = (front: boolean) => topEdge.filter((q) => (front ? q[2] > 0 : q[2] < 0)).reduce((m, q) => (Math.abs(q[0] - xf) < Math.abs(m[0] - xf) ? q : m));
          const fF = footOn(true), fB = footOn(false), yS = A[1] - 0.035 * s;
          const nU = (y0: number) => Math.max(4, Math.round((yS - y0) / step));
          const pts: V3[] = [];
          // (up the front, leaning out to the strap's middle)
          for (let k = 0, m = nU(fF[1]); k <= m; k++) { const t = k / m; pts.push(face('front', xf + (xm - xf) * t, fF[1] + (yS - fF[1]) * t).p); }
          // (over the shoulder: the cloth seen from above along the strap's middle, front to back)
          const z0 = pts[pts.length - 1][2], zB = face('back', xm, yS).p[2], nO = Math.max(6, Math.round((z0 - zB) / step));
          for (let k = 1; k < nO; k++) { const q = surf.ray([xm, yMax, z0 + ((zB - z0) * k) / nO], [0, -1, 0]); if (q && q.p[1] > yS - 0.02 * s) pts.push(q.p); }
          // (down the back to the band)
          for (let k = 0, m = nU(fB[1]); k <= m; k++) { const t = k / m; pts.push(face('back', xm + (xf - xm) * t, yS + (fB[1] - yS) * t).p); }
          const path = smoothPath(pts, Math.max(12, Math.round(pathLen(pts) / step))).map((p) => surf.closest(p));
          // (across it at each point: square to its way along the cloth. Where the strap is narrower than the tape and
          // the bindings either side of it, over the shoulder, it is narrowed to the room between them and centred in
          // it: laid 5.2 cm across a 2 cm strap, it lay over both bindings and off the strap's edges)
          const axes = path.map((c, i) => { const t = unit(sub(path[Math.min(path.length - 1, i + 1)].p, path[Math.max(0, i - 1)].p)); return { t, a: unit(cross(c.n, t)) }; });
          const room = path.map((c, i) => {
            const { t, a } = axes[i];
            let lo = w / 2, hi = w / 2;
            for (const [nm, bw] of edges) {
              const L = opening(nm).p;
              for (let k = 0; k < L.length; k++) {
                const P0 = L[k], P1 = L[(k + 1) % L.length], d0 = dot(sub(P0, c.p), t), d1 = dot(sub(P1, c.p), t);
                if (d0 * d1 > 0 || d0 === d1) continue;
                const X = add(P0, mul(sub(P1, P0), d0 / (d0 - d1)));
                if (Math.abs(dot(sub(X, c.p), c.n)) > 0.04 * s) continue;
                const o = dot(sub(X, c.p), a), free = Math.abs(o) - bw - 0.003 * s;
                if (Math.abs(o) > 0.15 * s) continue;
                if (o > 0) hi = Math.min(hi, free); else lo = Math.min(lo, free);
              }
            }
            return [Math.max(0.008 * s, lo), Math.max(0.008 * s, hi)];
          });
          // (smoothed along it, never wider than its room: the least within two points, then the mean within two)
          const ease = (k: 0 | 1) => {
            const m = room.map((_, i) => Math.min(...room.slice(Math.max(0, i - 2), i + 3).map((e) => e[k])));
            return m.map((_, i) => { const win = m.slice(Math.max(0, i - 2), i + 3); return win.reduce((x, y) => x + y, 0) / win.length; });
          };
          const eLo = ease(0), eHi = ease(1);
          const grid = path.map((c, i) => Array.from({ length: nW + 1 }, (_, j) => lift(surf.closest(add(c.p, mul(axes[i].a, -eLo[i] + ((eLo[i] + eHi[i]) * j) / nW))))));
          // (in two, front and back, meeting on the shoulder's top: each on its panel, as the bands)
          const iT = path.reduce((b, c, i) => (c.p[1] > path[b].p[1] ? i : b), 0);
          const halves = iT > 1 && iT < grid.length - 2 ? [{ g: grid.slice(0, iT + 1), top: true, bottom: false }, { g: grid.slice(iT), top: false, bottom: true }] : [{ g: grid, top: true, bottom: true }];
          for (const hv of halves) soft(clear(seat(hv.g, { left: true, right: true, top: hv.top, bottom: hv.bottom }, { left: true, right: true }, thin)), false, thin, false, 'tape');
        }
        break;
      }
      case 'epaulettes': {
        // a uniform's shoulder straps (the Ghana police shirts'): along each shoulder's top from just in from its tip
        // toward the collar, pointed at the collar's end and buttoned there (in metal with `metal`), sewn down all round
        const [eL0, eW, pt] = UNIFORM.epaulette.map((x) => x * s), y0 = Math.max(...Array.from({ length: built.pos.length / 3 }, (_, v) => built.pos[3 * v + 1])) + 0.5;
        // (the neck's side: the neckline's widest)
        const neckW = Math.max(...opening('neck').p.map((q) => Math.abs(q[0])));
        for (const sd of ['L', 'R'] as const) {
          // (its outer end sewn into the shoulder's seam, 4 mm past the tip; its inner end no further in than 6 mm out
          // from the neck's side, under the collar's edge, never in the neckline)
          const sg = sd === 'L' ? 1 : -1, tip = B.lm(`shoulderTip.${sd}`), x0 = tip[0] + sg * 0.004 * s;
          const eL = Math.min(eL0, sg * x0 - neckW - 0.006 * s);
          const nL = Math.max(6, Math.round(eL / Math.min(hp, fine(0.008)))), nW = Math.max(4, Math.round(eW / Math.min(hp, fine(0.008))));
          // (its line across the shoulder: the top's ridge, the highest of the cloth at each x seen from above)
          const ridge = (x: number) => {
            let best: { p: V3; n: V3 } | null = null;
            for (let k = -6; k <= 6; k++) { const q = surf.ray([x, y0, tip[2] + 0.01 * k * s], [0, -1, 0]); if (q && (!best || q.p[1] > best.p[1])) best = q; }
            return best ? best.p[2] : tip[2];
          };
          const zs = [ridge(x0), ridge(x0 - sg * eL)];
          const at = (a: number, w: number) => {
            const x = x0 - sg * a, z = zs[0] + (zs[1] - zs[0]) * (a / eL) + w;
            const q = surf.ray([x, y0, z], [0, -1, 0]) ?? surf.closest([x, tip[1], z]);
            return q;
          };
          // (rows along it from the tip's end, columns across it from the front: each column to its own end, the point
          // on its middle)
          const grid = Array.from({ length: nL + 1 }, (_, i) => Array.from({ length: nW + 1 }, (_, j) => {
            const t = j / nW, w = eW / 2 - eW * t, a = ((eL - pt * Math.abs(2 * t - 1)) * i) / nL;
            return lift(at(a, w), 1.2);
          }));
          soft(seat(sg > 0 ? grid : grid.map((r) => [...r].reverse()), ALL), false, PART_THICK * 1.4, false, 'epaulette');
          const q = at(eL - 0.014 * s, 0);
          btn(`button.epaulette.${sd}`, lift(q, 2.6), q.n, (Number(part.button) || 0.0072) * s, part.metal === true);
        }
        break;
      }
      case 'turnups': {
        // a short sleeve's turn-up (the Ghana police shirts': 6.3 cm), a band round its end over the cloth; with `strap`
        // the GD's strap over it, 4.8 cm of its height, all the way round the arm: from its start just behind the arm's
        // outer side, forward round the front, under the arm and up the back, over its own start (risen a ply over
        // 1.5 cm before it) to a point toward the front, buttoned there (shirt_parts.py sleeve_strap, the Blender model's
        // two pieces as one. It was a plate from behind the arm to the front only, its start a raw edge standing 3.4
        // plies off the turn-up at the back (Kobina, 28 Nov: "dire mistakes"))
        const H = (Number(part.height) || UNIFORM.turnup) * s, [xs, xt, tip, at, rB] = UNIFORM.strapRun.map((x) => x * s);
        for (const sd of ['L', 'R'] as const) {
          if (!built.openings.some((o) => o.name === `sleeve.${sd}`)) continue;
          const L = opening(`sleeve.${sd}`), all = L.p.map((_, i) => i), sg = sd === 'L' ? 1 : -1;
          soft(fromOpening(L, all, () => H, 2), true, PART_THICK * 1.3, true, 'turnup');
          if (part.strap !== true) continue;
          // (round the sleeve's end, evenly: each point's run along it from the arm's outer side, toward the front)
          const E = evenLoop(`sleeve.${sd}`, Math.min(hp, fine(0.005))), m0 = E.length;
          const c = mul(E.reduce((a, q) => add(a, q.p), [0, 0, 0] as V3), 1 / m0);
          const ax = unit(E.reduce((a, q) => add(a, q.into), [0, 0, 0] as V3)), o0: V3 = [sg, 0, 0];
          const outer = unit(sub(o0, mul(ax, dot(o0, ax)))), fwd = unit(cross(ax, outer)), f = fwd[2] < 0 ? -1 : 1;
          const ang = (i: number) => { const d = sub(E[i].p, c); return Math.atan2(f * dot(d, fwd), dot(d, outer)); };
          const order = E.map((_, i) => i).sort((i, j) => ang(i) - ang(j));
          const cum = [0];
          for (let k = 1; k < m0; k++) cum.push(cum[k - 1] + len(sub(E[order[k]].p, E[order[k - 1]].p)));
          const C = cum[m0 - 1] + len(sub(E[order[0]].p, E[order[m0 - 1]].p));
          // (the outer side's run: where the angle crosses 0)
          const k0 = order.findIndex((i) => ang(i) >= 0), zero = k0 <= 0 ? 0 : cum[k0 - 1] + (cum[k0] - cum[k0 - 1]) * (-ang(order[k0 - 1]) / Math.max(1e-9, ang(order[k0]) - ang(order[k0 - 1])));
          const xOf = order.map((_, k) => cum[k] - zero);
          // (its columns in the order it runs: from its start forward round the arm, then over its start to its tip)
          const seq: { i: number; u: number }[] = [];
          order.forEach((i, k) => { if (xOf[k] >= xs) seq.push({ i, u: xOf[k] }); });
          order.forEach((i, k) => { if (xOf[k] < xs) seq.push({ i, u: xOf[k] + C }); });
          order.forEach((i, k) => { if (xOf[k] >= xs && xOf[k] <= xt) seq.push({ i, u: xOf[k] + C }); });
          if (seq.length < 8) continue;
          const uEnd = seq[seq.length - 1].u;
          // (its middle on the turn-up's: the turn-up's foot rolls 3 mm under the sleeve's edge. Its rows from d0 to d0 + sh:
          // a step longer, 5.2 cm, it sat 3 mm under the turn-up's top and 1.2 cm over its foot)
          const sh = UNIFORM.strap * s, d0 = (H - sh) / 2 - 0.003 * s, st = Math.min(hp, fine(0.004)), nS = Math.max(3, Math.round(sh / st));
          // (each column's lift: on the turn-up, then a ply over its own start; its rows drawn in to its middle over its
          // last `tip`, the point)
          const plies = (u: number) => 3.4 + 1.2 * smooth01((u - (xs + C - 0.014 * s)) / (0.015 * s));
          const cols = seq.map(({ i, u }) => {
            const m = surf.march(E[i].p, E[i].into, st, Math.round((d0 + sh) / st)), kk = Math.round(d0 / st);
            const pinch = Math.min(1, Math.max(0, (uEnd - u) / Math.max(1e-6, tip)));
            return Array.from({ length: nS + 1 }, (_, r) => {
              const rr = nS / 2 + (r - nS / 2) * pinch, t = kk + ((m.length - 1 - kk) * rr) / nS, j = Math.min(m.length - 2, Math.floor(t));
              return lift(surf.closest(lerp(m[j], m[j + 1], t - j)), plies(u));
            });
          });
          soft(Array.from({ length: nS + 1 }, (_, r) => cols.map((col) => col[r])), false, PART_THICK * 1.3, true, 'strap');
          // (its button on its middle, `at` in from its tip)
          const kB = seq.findIndex((x) => x.u >= uEnd - at), col = cols[Math.max(0, kB)], q = surf.closest(col[Math.round(nS / 2)]);
          btn(`button.strap.${sd}`, lift(q, 5.8), q.n, Number(part.button) ? Number(part.button) * s : rB, part.metal === true);
        }
        break;
      }
      case 'belt': {
        // a belt round the waistband (the Ghana police trousers': black webbing, a little under the waist's top, off the
        // band all round) and its buckle at the front, a round crest medallion between two bar frames, in metal
        const { width, top, lift: off, thick } = UNIFORM.belt, bw = width * s, d0 = top * s, st = Math.min(hp, fine(0.004));
        const pts = evenLoop('waist', Math.max(fine(0.008), 0.6 * hp)), nB = Math.max(3, Math.round(bw / st));
        // (down the cloth from the waist's top in steps that end at the webbing's foot, its rows taken at their own
        // distances down. In whole steps of the level's spacing (1.45 cm on the editor's) its 4.2 cm had come out
        // 5.7, as deep as the buckle's medallion, and the bar frames' top and foot hid behind it (Kobina, 28 Nov))
        const nM = Math.max(nB, Math.ceil((d0 + bw) / Math.min(st, 0.002 * s))), sM = (d0 + bw) / nM;
        const cols = pts.map((q) => {
          const m = surf.march(q.p, q.into, sM, nM);
          return Array.from({ length: nB + 1 }, (_, r) => {
            const t = (d0 + (bw * r) / nB) / sM, i = Math.min(nM - 1, Math.floor(t)), c = surf.closest(lerp(m[i], m[i + 1], t - i));
            // (its face 1.5 mm over the parts under it (the waistband: its over end, a ply over the fly, had come within
            // a quarter-millimetre of the webbing's face, and the moving cloth put its point through it beside the
            // buckle), and `off` over the cloth where they are lower)
            let k = off * s;
            for (const o of over) {
              const u = o.closest(add(c.p, mul(c.n, k)), 0.02), d = sub(u.p, c.p), up = dot(d, c.n);
              if (len(sub(d, mul(c.n, up))) < 0.004 * s) k = Math.max(k, up + 0.0015 * s);
            }
            return add(c.p, mul(c.n, k));
          });
        });
        soft(Array.from({ length: nB + 1 }, (_, r) => cols.map((c) => c[r])), true, thick * s, true, 'belt');
        // (the buckle on the front's middle, over the fly)
        const j = cols.reduce((b, c, k) => (c[0][2] > 0 && Math.abs(c[0][0]) < Math.abs(cols[b][0][0]) ? k : b), cols.findIndex((c) => c[0][2] > 0));
        const mid = lerp(cols[j][0], cols[j][nB], 0.5), n = surf.closest(mid).n, c = add(mid, mul(n, 0.0004 * s));
        const R = UNIFORM.medallion * s, F = UNIFORM.frame;
        // (the buckle's way up, along the webbing's width, and across it as seen from the front)
        const upB = unit(sub(cols[j][0], cols[j][nB])), upM = unit(sub(upB, mul(n, dot(upB, n)))), acM = cross(upM, n);
        // (the mannequin's medallion, accessories.py's: a low dome and a rim, and on it the crest in relief, 0.5-0.9 mm
        // proud of the dome, a millimetre over its middle; in one piece, so the crest moves with it. Before it, a
        // raised ring stood for the crest)
        const med = lathe(c, n, [[0, 0.0042 * s], [0.5 * R, 0.0041 * s], [0.85 * R, 0.0037 * s], [0.93 * R, 0.0046 * s], [R, 0.0044 * s], [R, 0.0008 * s], [0.96 * R, 0], [0, 0]], 48);
        // (the crest satin on the polished dome: the badge's face is stippled, and in one finish it hardly showed)
        const crest = crestRelief(c, n, upM, acM, 0.0034 * s, 0.00475 * s, s, 0.001);
        out.push({ built: merged(med, crest), rigid: 'buckle.medallion', mat: 2, mats: [...Array<number>(med.tri.length / 3).fill(2), ...Array<number>(crest.tri.length / 3).fill(4)] });
        // (the bar frames the webbing runs through (accessories.py's): flat rectangular rings 2.2 by 5.8 cm, their
        // top and foot standing over the webbing's edges, 4.2 cm round the belt from the buckle's middle. The model set
        // each on its belt's front circle, inside the waist's wider oval there, so the webbing ran over its outer bar
        // and under its inner one; here turned so: its inner bar 2.6 mm proud, its outer 1.1 mm under the webbing's
        // face. Laid flat behind the webbing, they showed only a corner of each, as broken clips (Kobina, 28 Nov))
        const midOf = (k: number) => lerp(cols[k][0], cols[k][nB], 0.5), nc = cols.length, fx = F.at * s;
        for (const e of [-1, 1]) {
          // (where the belt is `fx` round from the buckle: between the two columns either side of it)
          const along = (d: number) => {
            let k = j, run = 0;
            for (let g = 0; g < nc; g++) {
              const k2 = (k + e + nc) % nc, seg = len(sub(midOf(k2), midOf(k)));
              if (run + seg >= d) {
                const t = (d - run) / seg;
                return { p: lerp(midOf(k), midOf(k2), t), up: lerp(sub(cols[k][0], cols[k][nB]), sub(cols[k2][0], cols[k2][nB]), t) };
              }
              run += seg; k = k2;
            }
            return { p: midOf(j), up: upB };
          };
          const { p: me, up: upE } = along(fx), ne = surf.closest(me).n;
          // (out along the belt's run over the frame's width, away from the buckle, and square to it up: squared to the
          // belt's columns instead, the frame sat level where the waist climbs to the side, and the webbing's top edge
          // came through its top bar at the outer corner; the frame's face turned `turn` back on that side)
          const runW = sub(along(fx + 0.5 * F.w * s).p, along(fx - 0.5 * F.w * s).p);
          let ac = unit(sub(runW, mul(ne, dot(runW, ne)))), up = unit(cross(ne, ac));
          if (dot(up, upE) < 0) up = mul(up, -1);
          if (dot(ac, sub(me, c)) < 0) ac = mul(ac, -1);
          const sn = F.turn, cs = Math.sqrt(1 - sn * sn), ax = sub(mul(ac, cs), mul(ne, sn)), az = add(mul(ne, cs), mul(ac, sn));
          // (its back's middle under the webbing's face: its front there 0.75 mm proud, the bars 8 mm either side of it)
          const depth = 0.00075 * s - F.thick * s * cs;
          out.push({ built: barFrame(add(me, mul(ne, depth)), ax, up, az, F.w * s, F.h * s, F.openW * s, F.openH * s, F.thick * s, F.chamfer * s), rigid: `buckle.frame.${e > 0 ? 'L' : 'R'}`, mat: 2 });
        }
        break;
      }
      default:
        throw new Error(`parts: no ${part.kind} part`);
    }
  }
  ownLook();
  for (const f of after) f();
  // (each cloth part's weave shifted by its own amount: every island's UVs began at the tile's corner, and a fabric with
  // a line there (the Fabric Pattern 05 check's dark bands lie on its tile's edges, 50 cm, and the islands are 3 m, six
  // tiles, apart) drew it along each collar's fold, each lapel's and each band's edge. By 4-10 cm in u (a hem band round
  // a heavy man's hips is 1.3 m of its island's 1.5, the detail's island from u unchanged) and 5-25 cm in v; the
  // shell's own panels keep theirs, matched at their seams)
  out.forEach((pc, k) => {
    if (pc.rigid) return;
    const f = (k * 0.618034) % 1, du = 0.04 + 0.06 * f, dv = 0.05 + 0.2 * ((k * 0.381966 + 0.29) % 1), uv = pc.built.uv;
    for (let i = 0; i < uv.length; i += 2) { uv[i] += du; uv[i + 1] += dv; }
  });
  return Object.assign(out, cuts.length ? { cuts } : {});
}

/** a level with its parts merged in: their vertices after its own, each rigid piece a group (1, 2, … in order), each
 *  triangle's material (0 the cloth, 1 the buttons); its outer surface and openings stay its own */
export function withParts(b: Built, pieces: Pieces): Built {
  const nv = b.pos.length / 3 + pieces.reduce((a, p) => a + p.built.pos.length / 3, 0);
  const nt = b.tri.length / 3 + pieces.reduce((a, p) => a + p.built.tri.length / 3, 0);
  const pos = new Float32Array(3 * nv), tri = new Uint32Array(3 * nt), uv = new Float32Array(6 * nt);
  const group = new Uint8Array(nv), mat = new Uint8Array(nt);
  pos.set(b.pos); tri.set(b.tri); uv.set(b.uv);
  let ov = b.pos.length / 3, ot = b.tri.length / 3, gid = 0;
  const rigid: { id: number; name: string }[] = [];
  const surfaces: NonNullable<Built['surfaces']> = [{ first: 0, count: b.outer.triangles, part: false }];
  for (const p of pieces) {
    const n = p.built.pos.length / 3, m = p.built.tri.length / 3;
    pos.set(p.built.pos, 3 * ov);
    for (let i = 0; i < 3 * m; i++) tri[3 * ot + i] = p.built.tri[i] + ov;
    uv.set(p.built.uv, 6 * ot);
    if (p.mats) mat.set(p.mats, ot); else mat.fill(p.mat, ot, ot + m);
    if (p.rigid) { rigid.push({ id: ++gid, name: p.rigid }); group.fill(gid, ov, ov + n); }
    else if (!p.plain) surfaces.push({ first: ot, count: p.built.outer.triangles, part: true, ...(p.name ? { name: p.name } : {}), ...(p.edge ? { edge: p.edge } : {}), ...(p.stitch !== undefined ? { stitch: p.stitch } : {}) });
    ov += n; ot += m;
  }
  return { ...b, pos, tri, uv, group, mat, rigid, surfaces, cloth: b.tri.length / 3, ...(pieces.cuts ? { cuts: pieces.cuts } : {}) };
}
