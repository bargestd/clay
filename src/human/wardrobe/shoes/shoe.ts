// The placed shoes (Kobina, 28 Nov 2026: "for the shoes, making them ourselves will take too much time now so let's
// work on fitting them on the age stops we have on the age slider, starting with adults and teens. don't do anything to
// the shoe models, just import them and fit them ... squeeze the toes horizontally together if you need to").
//
// A placed shoe is a model from the drive kept as it was made (tools/human/wardrobe/shoes/import.mjs: turned, scaled
// to metres and moved into the shoe's own frame, nothing else) and placed on each foot by a fit: a rigid placement,
// its size, the foot's pitch in it and the hips' lift (the heel's stance, J5's), and the toes squeezed together. Its
// fit is kept for each age stop of the age slider (SHOE_STOPS) and read between them by age (fitAt); the editor's Fit
// view edits it with a gizmo and saves it (tools/human/wardrobe/shoes/fits/<model>.json, packed beside the shoe).
//
// The frames:
//   - the shoe's own: +y up, the toes along +z, its back at z = 0, its sole on y = 0, its middle across at x = 0, +x the
//     wearer's left (Clay's: X the person's left, Y up, Z forward); metres;
//   - the foot's (footFrame): its footprint's long axis (fwd), across it (lat, out for the left foot), up; its origin
//     the back of the heel, in the footprint's middle across, on the floor. The right foot's is the left's of the foot
//     mirrored (x → −x): a fit is the left foot's, mirrored for the right (placement);
//   - the stance: the body stood in the shoes as the editor poses it at rest (pose.ts with HeelStance placed), each
//     foot pitched about its ankle and the hips lifted, the toes kept flat (heelToes). The fit places the shoe on the
//     floor of that stance; a pose carries it with the full rig's foot bone, and
//     a boot's shaft with the shin's (SHOE_BONES, SHAFT).
import { restPose } from '../../../editor/rig/skeleton';
import { B } from '../../../npc/pose';
import { streetMatrices } from '../../rig/ik';
import { withHeel, type HeelStance } from '../runtime/heel';

export type V3 = [number, number, number];
/** a 4 × 4 matrix by columns (THREE's elements) */
export type M4 = Float64Array;

/** the age slider's stops a fit is kept for (AgeSlider.tsx STAGES, teens up: Kobina, "starting with adults and teens") */
export const SHOE_STOPS = [14, 20, 30, 45, 65, 85] as const;
/** the measures' stations along a shoe, evenly from its back to its toes (each at its middle) */
export const STATIONS = 40;
/** the hide maps' cells a side */
export const HIDE_N = 64;
/** the ball's line across the foot (the toes' joints), as a share of the foot's length from the heel */
export const BALL_AT = 0.74;
/** the most the auto fit points a foot (degrees): a shoe whose insole wants more is made lower (its stretch up) */
export const MAX_PITCH = 45;

export interface ShoeMaterial {
  name: string;
  color: [number, number, number];
  map?: string; normalMap?: string; roughnessMap?: string; metalnessMap?: string;
  roughness?: number; metalness?: number;
}
/** a colourway: its maps over the materials' (the Air Max pack's ten) */
export interface ShoeLook { id: string; name: string; maps: Record<string, string> }
export interface ShoeSideData {
  side: 'L' | 'R';
  /** made as the other foot's, mirrored (a single shoe, or a pair of two copies of one) */
  mirrored: boolean;
  vertices: number; triangles: number;
  /** the triangles by material, in order */
  groups: { material: number; first: number; count: number }[];
  /** byte offsets in mesh.bin: positions, normals, UVs (float32), indices (uint32), the hide maps (float32) */
  at: { pos: number; nrm: number; uv: number; index: number; hide: number };
  size: V3;
  /** the hide maps' box (hidden) */
  hide: { lo: V3; hi: V3 };
  /** drawn as that side mirrored (tools/human/wardrobe/shoes/lighten.mjs, 13 Dec 2026: one shoe a model, Kobina's
   *  "only use only one foot's shoe per shoe, reference and mirror"): its pos, nrm, uv and index are that side's, read
   *  mirrored (readShoeMesh); its hide maps its own */
  mirrorOf?: 'L' | 'R';
  /** its lighter levels after this one (lighten.mjs: Kobina's remesh, triangles, UVs kept), the farther the lighter */
  levels?: ShoeLevelData[];
}
/** a lighter level of a side: its counts, groups and offsets in mesh.bin, its share of the shoe as made and the most a
 *  point of its surface strays from it either way (mm) */
export interface ShoeLevelData { share: number; vertices: number; triangles: number; groups: { material: number; first: number; count: number }[]; at: { pos: number; nrm: number; uv: number; index: number }; deviationMm: number }
/** a level's mesh of one side */
export interface ShoeGeo { pos: Float32Array; nrm: Float32Array; uv: Float32Array; index: Uint32Array; groups: { material: number; first: number; count: number }[] }
/** the shoe's measures in its own frame (metres), the left's: what the auto fit reads */
export interface ShoeMeasures {
  size: V3;
  /** the insole's height at each station (−1: none found) */
  insole: number[];
  /** a closed shell (a scan, a game model with no inside): its insole given (sources.json measure.sole), its walls 4 mm */
  closed: boolean;
  /** the inside of its back (its counter) at the heel, null: open at the back */
  back: number | null;
  /** the inside of its toe box at the middle, null: open at the toes */
  front: number | null;
  /** the inside's width and middle across at each station, over the insole (−1: open there) */
  innerWidth: number[]; innerMid: number[];
  /** the inside's top over its middle at each station (−1: open over it) */
  innerTop: number[];
}
export interface ShoeManifest {
  version: 1;
  model: string; name: string; kind: string; cut: string;
  licence: string; author: string; source: string; url?: string;
  /** how the file stood (frame.mjs): its unit, its up, a pair or one shoe */
  unit: string; up: string; pair: boolean;
  materials: ShoeMaterial[];
  looks: ShoeLook[];
  sides: [ShoeSideData, ShoeSideData];
  measures: ShoeMeasures;
  warnings: string[];
  /** made lighter (lighten.mjs): its share of the triangles as made, and how far it strays from it (mm) */
  lightened?: { share: number; deviationMm: number; meanMm: number; asMade: { triangles: number; vertices: number } };
  /** the textures over `px` with a copy at `px` in small/ (the street's people draw those) */
  small?: { px: number; files: string[] };
  /** each shoe level's copies of the maps over its size, at `<px>/<file>` (tools/human/wardrobe/mapLevels.mjs: the
   *  street's people at that level draw those) */
  levelMaps?: { level: number; px: number; files: string[] }[];
}
export interface ShoeMesh { pos: Float32Array; nrm: Float32Array; uv: Float32Array; index: Uint32Array; hide: Float32Array; data: ShoeSideData }
/** what the press reads of a shoe's side: its hide field and that field's box */
export interface ShoeHide { hide: Float32Array; data: { hide: { lo: V3; hi: V3 } } }

/** a fit, the left foot's (the right's mirrored) */
export interface ShoeFit {
  /** the shoe's length over the foot's: the shoe as made scaled to this × the foot's length */
  size: number;
  /** its own axes stretched after that (across, up, along), 1 as made */
  stretch: V3;
  /** where the shoe's back (on its sole, in its middle across) stands from the foot's origin: across (+ out), up,
   *  along (+ forward), in foot lengths */
  at: V3;
  /** the shoe turned about that point: pitch (+ toes up), yaw (+ toes out), roll (+ its outer side up), degrees */
  turn: V3;
  /** the foot in it: its pitch (degrees, + toes down: the heel up) and the hips' lift (foot lengths) */
  foot: { pitch: number; lift: number };
  /** the toes squeezed together across: the tips this share narrower, none behind the ball */
  squeeze: number;
  /** made by the auto fit (false: set by hand) */
  auto: boolean;
}
export interface ShoeFits { version: 1; model: string; stops: Record<string, ShoeFit> }

export const FIT0: ShoeFit = { size: 1.1, stretch: [1, 1, 1], at: [0, 0, -0.02], turn: [0, 0, 0], foot: { pitch: 0, lift: 0.1 }, squeeze: 0, auto: true };

// ---- matrices (by columns)
export function m4(): M4 { const m = new Float64Array(16); m[0] = m[5] = m[10] = m[15] = 1; return m; }
export function mul(a: ArrayLike<number>, b: ArrayLike<number>): M4 {
  const o = new Float64Array(16);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) {
    let s = 0;
    for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k];
    o[c * 4 + r] = s;
  }
  return o;
}
export function apply(m: ArrayLike<number>, p: ArrayLike<number>): V3 {
  const x = p[0], y = p[1], z = p[2];
  return [m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]];
}
export function invert(m: ArrayLike<number>): M4 {
  const a = m[0], b = m[4], c = m[8], d = m[1], e = m[5], f = m[9], g = m[2], h = m[6], i = m[10];
  const A = e * i - f * h, Bc = -(d * i - f * g), C = d * h - e * g, det = a * A + b * Bc + c * C;
  const k = 1 / det, o = new Float64Array(16);
  o[0] = A * k; o[4] = -(b * i - c * h) * k; o[8] = (b * f - c * e) * k;
  o[1] = Bc * k; o[5] = (a * i - c * g) * k; o[9] = -(a * f - c * d) * k;
  o[2] = C * k; o[6] = -(a * h - b * g) * k; o[10] = (a * e - b * d) * k;
  const t = [m[12], m[13], m[14]];
  o[12] = -(o[0] * t[0] + o[4] * t[1] + o[8] * t[2]);
  o[13] = -(o[1] * t[0] + o[5] * t[1] + o[9] * t[2]);
  o[14] = -(o[2] * t[0] + o[6] * t[1] + o[10] * t[2]);
  o[15] = 1;
  return o;
}
/** a 3 × 4 matrix by rows (the street's, the rest maps') at `o` */
export function fromRows(r: ArrayLike<number>, o = 0): M4 {
  const m = m4();
  for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) m[j * 4 + i] = r[o + i * 4 + j];
  return m;
}
const rotX = (a: number): M4 => { const m = m4(), c = Math.cos(a), s = Math.sin(a); m[5] = c; m[6] = s; m[9] = -s; m[10] = c; return m; };
const rotY = (a: number): M4 => { const m = m4(), c = Math.cos(a), s = Math.sin(a); m[0] = c; m[2] = -s; m[8] = s; m[10] = c; return m; };
const rotZ = (a: number): M4 => { const m = m4(), c = Math.cos(a), s = Math.sin(a); m[0] = c; m[1] = s; m[4] = -s; m[5] = c; return m; };
/** x → −x */
export const MIRROR: M4 = (() => { const m = m4(); m[0] = -1; return m; })();
const RAD = Math.PI / 180;
const dot = (a: ArrayLike<number>, b: ArrayLike<number>) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

// ---- the foot
export interface FootFrame {
  /** the back of the heel, in the footprint's middle across, on the floor */
  origin: V3;
  /** along the footprint (+ toward the toes), across it (+ out for a left foot), on the floor */
  fwd: V3; lat: V3;
  /** heel to toe tip (m) */
  length: number;
  floor: number;
  /** the toes' joints (their first bones' heads, the middle of the five) where the frame's foot stands (the world's,
   *  this foot's: the right foot's not mirrored); none: on the ball's line, 1.8 cm over the floor */
  ball?: V3;
}

/** a foot's vertices (`verts` of `pos`, the body's rest) carried by its map `K` (the street's rest: footMaps at the
 *  rest pose), packed */
export function mapPoints(pos: ArrayLike<number>, verts: ArrayLike<number>, K: M4): Float32Array {
  const out = new Float32Array(3 * verts.length);
  for (let i = 0; i < verts.length; i++) out.set(apply(K, [pos[3 * verts[i]], pos[3 * verts[i] + 1], pos[3 * verts[i] + 2]]), 3 * i);
  return out;
}

/**
 * The foot's frame from its points (the foot's and the toes' regions, packed: mapPoints, as the editor stands the body
 * at rest), `mirror` the right foot's, its x turned (a left foot's frame). The footprint (within 2 cm of its lowest)
 * gives the long axis; the origin is on the world's floor (y = 0: the shoe stands on it)
 */
export function footFrame(pts: ArrayLike<number>, mirror: boolean, ball?: V3): FootFrame {
  const sx = mirror ? -1 : 1, n0 = pts.length / 3;
  let floor = Infinity;
  for (let v = 0; v < n0; v++) floor = Math.min(floor, pts[3 * v + 1]);
  let n = 0, cx = 0, cz = 0;
  for (let v = 0; v < n0; v++) { if (pts[3 * v + 1] > floor + 0.02) continue; n++; cx += sx * pts[3 * v]; cz += pts[3 * v + 2]; }
  cx /= n; cz /= n;
  let xx = 0, xz = 0, zz = 0;
  for (let v = 0; v < n0; v++) {
    if (pts[3 * v + 1] > floor + 0.02) continue;
    const dx = sx * pts[3 * v] - cx, dz = pts[3 * v + 2] - cz;
    xx += dx * dx; xz += dx * dz; zz += dz * dz;
  }
  const th = 0.5 * Math.atan2(2 * xz, xx - zz);
  let fwd: V3 = [Math.cos(th), 0, Math.sin(th)];
  // (the long axis of a footprint: the larger of the two; toward the toes, +z: the body faces +z)
  if (Math.abs(fwd[2]) < Math.abs(fwd[0])) fwd = [-fwd[2], 0, fwd[0]];
  if (fwd[2] < 0) fwd = [-fwd[0], 0, -fwd[2]];
  // (then the heel's middle to the ball's middle: the main axis leans 3 to 5° toward the big toe, and a shoe's own by
  // its own amount, so a shoe stood on it was turned in; each shoe is stood the same way, frame.mjs)
  const fp: number[] = [];
  for (let v = 0; v < n0; v++) if (pts[3 * v + 1] <= floor + 0.02) fp.push(sx * pts[3 * v], pts[3 * v + 2]);
  const hb = heelBallAxis(fp, [fwd[0], fwd[2]]);
  fwd = [hb[0], 0, hb[1]];
  const lat: V3 = [fwd[2], 0, -fwd[0]];
  let a0 = Infinity, a1 = -Infinity, c0 = Infinity, c1 = -Infinity;
  for (let v = 0; v < n0; v++) {
    const dx = sx * pts[3 * v] - cx, dz = pts[3 * v + 2] - cz, a = dx * fwd[0] + dz * fwd[2];
    a0 = Math.min(a0, a); a1 = Math.max(a1, a);
    if (pts[3 * v + 1] > floor + 0.02) continue;
    const c = dx * lat[0] + dz * lat[2];
    c0 = Math.min(c0, c); c1 = Math.max(c1, c);
  }
  const cm = (c0 + c1) / 2;
  const origin: V3 = [cx + fwd[0] * a0 + lat[0] * cm, 0, cz + fwd[2] * a0 + lat[2] * cm];
  return { origin, fwd, lat, length: a1 - a0, floor, ball };
}
/**
 * The long axis through the heel's middle and the ball's middle of a footprint or a shoe's outline from above (`xz`,
 * x and z pairs), near `ax` (its main axis, toward the toes): the middle across at 10 % of its length, and at its
 * widest between 55 and 80 % (the ball). A foot's frame (footFrame) and a shoe's (frame.mjs) are found alike, so a shoe
 * faces where its foot does: a main axis leans toward the fuller side of the forefoot, a foot's 3 to 5°, a shoe's 0 to
 * 3° (Kobina, 28 Nov 2026: "some of the shoes are not facing forward")
 */
export function heelBallAxis(xz: ArrayLike<number>, ax: [number, number]): [number, number] {
  const n = xz.length / 2, lat = [ax[1], -ax[0]];
  let a0 = Infinity, a1 = -Infinity;
  for (let i = 0; i < n; i++) { const a = xz[2 * i] * ax[0] + xz[2 * i + 1] * ax[1]; if (a < a0) a0 = a; if (a > a1) a1 = a; }
  const len = a1 - a0;
  if (!(len > 0)) return ax;
  const slice = (f: number) => {
    let lo = Infinity, hi = -Infinity;
    for (let i = 0; i < n; i++) {
      const x = xz[2 * i], z = xz[2 * i + 1];
      if (Math.abs((x * ax[0] + z * ax[1] - a0) / len - f) >= 0.04) continue;
      const c = x * lat[0] + z * lat[1];
      if (c < lo) lo = c; if (c > hi) hi = c;
    }
    return hi > lo ? { f, mid: (lo + hi) / 2, w: hi - lo } : null;
  };
  const heel = slice(0.1);
  let ball: { f: number; mid: number; w: number } | null = null;
  for (let k = 0; k <= 25; k++) { const s = slice(0.55 + k / 100); if (s && (!ball || s.w > ball.w)) ball = s; }
  if (!heel || !ball) return ax;
  const along = (ball.f - heel.f) * len, across = ball.mid - heel.mid, d = Math.hypot(along, across);
  return [(ax[0] * along + lat[0] * across) / d, (ax[1] * along + lat[1] * across) / d];
}

/** the toes' joints of a foot (its toe1-1 … toe5-1 heads in `joints`, the full rig's, 3 a joint), their middle */
export function toeJoints(joints: ArrayLike<number>, bones: { name: string; head: number }[], side: 'L' | 'R'): V3 {
  const o: V3 = [0, 0, 0];
  for (let t = 1; t <= 5; t++) {
    const b = bones.find((x) => x.name === `toe${t}-1.${side}`);
    if (!b) throw new Error(`no toe${t}-1.${side} in the rig`);
    for (let k = 0; k < 3; k++) o[k] += joints[3 * b.head + k] / 5;
  }
  return o;
}
/** a point's along, across and up in a (left) frame */
export function inFrame(f: FootFrame, p: ArrayLike<number>): V3 {
  const d = [p[0] - f.origin[0], p[1] - f.origin[1], p[2] - f.origin[2]];
  return [dot(d, f.lat), d[1], dot(d, f.fwd)];
}

// ---- the fit read by age
/** a fit's stops, read at an age: between the two stops about it (the nearest out of their range) */
export function fitAt(fits: ShoeFits | null, age: number): ShoeFit {
  const keys = fits ? Object.keys(fits.stops).map(Number).sort((a, b) => a - b) : [];
  if (!fits || !keys.length) return FIT0;
  if (age <= keys[0]) return fits.stops[String(keys[0])];
  if (age >= keys[keys.length - 1]) return fits.stops[String(keys[keys.length - 1])];
  let i = 0;
  while (keys[i + 1] < age) i++;
  const a = fits.stops[String(keys[i])], b = fits.stops[String(keys[i + 1])], t = (age - keys[i]) / (keys[i + 1] - keys[i]);
  return lerpFit(a, b, t);
}
export function lerpFit(a: ShoeFit, b: ShoeFit, t: number): ShoeFit {
  const l = (x: number, y: number) => x + (y - x) * t, l3 = (x: V3, y: V3): V3 => [l(x[0], y[0]), l(x[1], y[1]), l(x[2], y[2])];
  return { size: l(a.size, b.size), stretch: l3(a.stretch, b.stretch), at: l3(a.at, b.at), turn: l3(a.turn, b.turn),
    foot: { pitch: l(a.foot.pitch, b.foot.pitch), lift: l(a.foot.lift, b.foot.lift) }, squeeze: l(a.squeeze, b.squeeze), auto: a.auto && b.auto };
}
/** the nearest stop to an age */
export function nearestStop(age: number): number {
  return SHOE_STOPS.reduce((b, s) => (Math.abs(s - age) < Math.abs(b - age) ? s : b), SHOE_STOPS[0]);
}

// ---- the fit eased to the wearer's foot
/** a heel's auto fit (its pitch `pitch` degrees or more) moved across and widened where the wearer's foot stands more than
 *  `over` out of its sides (m): across at most `across`, then wider to `left` out, at most by `wide`. Out of one side
 *  by more than `room` with room at the other: across alone */
export const EASE = { pitch: 20, over: 0.006, room: 0.003, left: 0.0015, across: 0.012, wide: 0.12 } as const;
/**
 * The fit eased across to this body's foot (the fits are made on one body an age, its sex 0.5: a man's foot stands
 * 4 mm further out in a heel than that body's, a woman's 3 mm further in and is 8 % broader): `foot` the left foot's
 * points stood in it behind the toes' line (world), `shell` the left shoe's hide maps. The shoe is moved so the foot is
 * as far out of its one side as of its other, then widened. (A heel: the foot turned down about its ankle leans to its
 * side, more the higher it stands. A shoe made lower to MAX_PITCH has no insole to tell by.) A fit set by hand, a lower
 * or an open shoe, and a foot within EASE.over of both its sides: the fit as it is
 */
export function easeAcross(fit: ShoeFit, m: ShoeMeasures, frame: FootFrame, foot: ArrayLike<number>, shell: { hide: Float32Array; box: { lo: V3; hi: V3 } }): ShoeFit {
  if (!fit.auto || m.back === null || m.front === null || fit.foot.pitch < EASE.pitch || fit.foot.pitch > MAX_PITCH - 0.5) return fit;
  const M = placement(frame, fit, m.size[2], false), inv = invert(M), sx = shoeScale(fit, frame, m.size[2]) * fit.stretch[0];
  const { lo, hi } = shell.box, N = HIDE_N * HIDE_N, out: number[] = [], inn: number[] = [];
  let half = 0;
  for (let v = 0; v < foot.length / 3; v++) {
    const q = apply(inv, [foot[3 * v], foot[3 * v + 1], foot[3 * v + 2]]), iy = cell(q[1], lo[1], hi[1]), iz = cell(q[2], lo[2], hi[2]);
    if (iy < 0 || iz < 0) continue;
    const px = shell.hide[2 * N + iy * HIDE_N + iz], nx = shell.hide[3 * N + iy * HIDE_N + iz], at = stationOf(m, q[2]), wide = m.innerWidth[at], c = m.innerMid[at];
    if (!(wide > 0) || !(px > nx)) continue;
    half = Math.max(half, (wide / 2) * sx);
    if (px - c > 0.3 * wide && q[0] > c) out.push((q[0] - px) * sx);
    if (c - nx > 0.3 * wide && q[0] < c) inn.push((nx - q[0]) * sx);
  }
  if (!out.length || !inn.length || half <= 0) return fit;
  // (the ninety-seventh of a hundred: a lone vertex past a seam is the press's)
  const most = (a: number[]) => a.sort((x, y) => x - y)[Math.floor(0.97 * (a.length - 1))];
  const eo = most(out), ei = most(inn);
  // (out of the one side with room at the other: across alone, the shoe no wider)
  if (Math.max(eo, ei) <= EASE.over) return Math.max(eo, ei) > EASE.room && Math.min(eo, ei) < 0 ? { ...fit, at: [fit.at[0] + (eo - ei) / 2 / frame.length, fit.at[1], fit.at[2]] } : fit;
  const by = Math.max(-EASE.across, Math.min(EASE.across, (eo - ei) / 2)), left = Math.max(eo - by, ei + by) - EASE.left;
  const wider = 1 + Math.max(0, Math.min(EASE.wide, left / half));
  return { ...fit, at: [fit.at[0] + by / frame.length, fit.at[1], fit.at[2]], stretch: [fit.stretch[0] * wider, fit.stretch[1], fit.stretch[2]] };
}

// ---- placing
/** the shoe's scale from its own frame to the world (its stretch after) */
export function shoeScale(fit: ShoeFit, frame: FootFrame, length: number): number { return (fit.size * frame.length) / length; }

/**
 * The shoe's placement in the stance, its frame to the world: on the left foot's frame, or (`right`) on the right
 * foot's (a left frame, the foot mirrored: footFrame's `mirror`), the fit mirrored. `length` the shoe's own (its
 * measures' size z)
 */
export function placement(frame: FootFrame, fit: ShoeFit, length: number, right: boolean): M4 {
  const s = shoeScale(fit, frame, length), L = frame.length, { fwd, lat } = frame;
  const F = m4();
  F[0] = lat[0]; F[1] = lat[1]; F[2] = lat[2];
  F[4] = 0; F[5] = 1; F[6] = 0;
  F[8] = fwd[0]; F[9] = fwd[1]; F[10] = fwd[2];
  F[12] = frame.origin[0] + L * (fit.at[0] * lat[0] + fit.at[2] * fwd[0]);
  F[13] = frame.origin[1] + L * fit.at[1];
  F[14] = frame.origin[2] + L * (fit.at[0] * lat[2] + fit.at[2] * fwd[2]);
  const T = mul(rotY(fit.turn[1] * RAD), mul(rotX(-fit.turn[0] * RAD), rotZ(fit.turn[2] * RAD)));
  const S = m4();
  S[0] = s * fit.stretch[0]; S[5] = s * fit.stretch[1]; S[10] = s * fit.stretch[2];
  const M = mul(F, mul(T, S));
  return right ? mul(MIRROR, mul(M, MIRROR)) : M;
}

/** the stance a fit stands the body in (J5's HeelStance: the editor poses it, at rest too: `placed`) */
export function stanceOf(fit: ShoeFit, frame: FootFrame, shoe: string): HeelStance {
  const p = fit.foot.pitch * RAD;
  return { pitch: [p, p], lift: fit.foot.lift * frame.length, heelHeight: [null, null], ballSole: [null, null], shoe, placed: true };
}

/** the street pose's matrices at rest stood in a stance (pitch radians, lift m), moved as the editor moves a pose kept
 *  outside the pose modes (pose.ts onRest: the head's rest map's move taken off every bone) */
export function stanceStreet(rest48: ArrayLike<number>, fromRest: ArrayLike<number>, pitch: number, lift: number): Float32Array {
  return onRestMove(stanceRaw(rest48, pitch, lift), rest48, fromRest);
}
/** stanceStreet's street matrices before onRestMove (the rig's: placed.ts hands them to its Rust, shoesWasm.ts) */
export function stanceRaw(rest48: ArrayLike<number>, pitch: number, lift: number): Float32Array {
  const s: HeelStance = { pitch: [pitch, pitch], lift, heelHeight: [null, null], ballSole: [null, null], shoe: '' };
  return streetMatrices(rest48, withHeel(restPose(), s));
}
/** the street matrices at the rest pose (onRestMove's) */
export function restStreet(rest48: ArrayLike<number>): Float32Array { return streetMatrices(rest48, restPose()); }
/** pose.ts onRest */
export function onRestMove(street: Float32Array, rest48: ArrayLike<number>, fromRest: ArrayLike<number>): Float32Array {
  const e = boneMap(restStreet(rest48), fromRest, B.head);
  const out = street.slice();
  for (let o = 0; o + 11 < out.length; o += 12) { out[o + 3] -= e[12]; out[o + 7] -= e[13]; out[o + 11] -= e[14]; }
  return out;
}
/** a street bone's map from the body's rest to the pose: its street matrix after its rest-to-street map */
export function boneMap(street: ArrayLike<number>, fromRest: ArrayLike<number>, b: number): M4 {
  return mul(fromRows(street, 12 * b), fromRows(fromRest, 12 * b));
}
/** each foot bone's map from the rest to a street pose */
export function footMaps(street: ArrayLike<number>, fromRest: ArrayLike<number>): [M4, M4] {
  return [boneMap(street, fromRest, B.footL), boneMap(street, fromRest, B.footR)];
}
/** each shin bone's map from the rest to a street pose */
export function shinMaps(street: ArrayLike<number>, fromRest: ArrayLike<number>): [M4, M4] {
  return [boneMap(street, fromRest, B.shinL), boneMap(street, fromRest, B.shinR)];
}
/** the full rig's bones a shoe is carried by: the foot, and the shin's lower half (its shaft) */
export const SHOE_BONES = { foot: ['foot.L', 'foot.R'], shin: ['lowerleg02.L', 'lowerleg02.R'] } as const;
/** a full rig's bone's map from the body's rest to a pose: its matrix (Posed.bones, `i` its place in the rig's order) after
 *  the rest-to-street map of the street bone `b` it is part of. (The street's own foot is not where the skin's is in every
 *  pose: the lower leg's twist is the full rig's, and in a run it stands the foot up to 2 cm to the side) */
export function fullMap(bones: ArrayLike<number>, i: number, fromRest: ArrayLike<number>, b: number): M4 {
  return mul(fromRows(bones, 12 * i), fromRows(fromRest, 12 * b));
}
/** each ankle's height in a street pose (its joint in the street rest, `r48`, carried by its foot) */
export function ankleHeights(street: ArrayLike<number>, r48: ArrayLike<number>): [number, number] {
  const y = (b: number) => apply(fromRows(street, 12 * b), [r48[3 * b], r48[3 * b + 1], r48[3 * b + 2]])[1];
  return [y(B.footL), y(B.footR)];
}

// ---- the shaft: a boot's bent at the ankle
/** a shoe standing more than `least` over the ankle's joint bends there (the boots 15 cm, the high tops 8; every low shoe
 *  under 5): none of it carried by the shin under `from` the joint's height, all of it `over` more up (m): the skin's own
 *  share of the shin's turn, by height */
export const SHAFT = { least: 0.06, from: -0.02, over: 0.09 };
/** how much of a point `y` high in the stance is carried by the shin, its ankle `ankle` high */
export function shaftWeight(y: number, ankle: number): number {
  const t = Math.min(1, Math.max(0, (y - ankle - SHAFT.from) / SHAFT.over));
  return t * t * (3 - 2 * t);
}
/** `a` to `b` by `t`, entry by entry (a point of the shaft's placement between its foot's and its shin's) */
export function blend(a: M4, b: M4, t: number): M4 {
  const o = new Float64Array(16);
  for (let i = 0; i < 16; i++) o[i] = a[i] + t * (b[i] - a[i]);
  return o;
}
/** a bent pair of shoes: each one's placement on its shin (beside its foot's), and, in `feet`'s order, how much of each
 *  of its leg's vertices the shin carries (shaftWeight) and which are deep in its shaft (deepInShaft, in the stance) */
export interface Bend { V: [M4, M4]; w: [ArrayLike<number>, ArrayLike<number>]; deep: [ArrayLike<number>, ArrayLike<number>] }

/**
 * A rest point of a foot stood in a stance (`K` its foot's map there, `K0` at the rest pose, where `frame` was taken):
 * carried by the foot, the toes in front of their joints (frame.ball) turned back by the foot's pitch about them
 * (heelToes keeps them flat in the shoe). The editor's pose bends the toes at their own joints; this is the fit's and the hide's
 * stand-in for it
 */
export function stancer(frame: FootFrame, right: boolean, K0: M4, K: M4): (p: ArrayLike<number>) => V3 {
  // (from the rest pose to the stance, in the world: its turn's inverse turns the toes back)
  const R = mul(K, invert(K0));
  const sx = right ? -1 : 1, L = frame.length;
  const ball: V3 = frame.ball ?? [sx * (frame.origin[0] + frame.fwd[0] * BALL_AT * L), frame.floor + 0.018, frame.origin[2] + frame.fwd[2] * BALL_AT * L];
  const along = (q: ArrayLike<number>) => (sx * q[0] - frame.origin[0]) * frame.fwd[0] + (q[2] - frame.origin[2]) * frame.fwd[2];
  const at = along(ball) / L;
  return (p) => {
    const q = apply(K0, p);
    const t = Math.min(1, Math.max(0, (along(q) / L - (at - 0.03)) / 0.06)), w = t * t * (3 - 2 * t);
    if (w > 0) {
      const d = [q[0] - ball[0], q[1] - ball[1], q[2] - ball[2]];
      // (Rᵀ d: the turn undone)
      const b: V3 = [ball[0] + R[0] * d[0] + R[1] * d[1] + R[2] * d[2], ball[1] + R[4] * d[0] + R[5] * d[1] + R[6] * d[2], ball[2] + R[8] * d[0] + R[9] * d[1] + R[10] * d[2]];
      q[0] += w * (b[0] - q[0]); q[1] += w * (b[1] - q[1]); q[2] += w * (b[2] - q[2]);
    }
    return apply(R, q);
  };
}

// ---- the hide: the foot's skin inside the shoe
/** the hide maps (HIDE_N² each, in its box): the lowest and highest of the shoe over (x, z), its most +x and −x over
 *  (y, z), its most +z and −z over (x, y); ±Infinity where there is none */
export const HIDE_MAPS = ['down', 'up', 'px', 'nx', 'pz', 'nz'] as const;

function cell(u: number, lo: number, hi: number): number {
  const i = Math.floor(((u - lo) / (hi - lo)) * HIDE_N);
  return i < 0 || i >= HIDE_N ? -1 : i;
}
/**
 * whether a point in the shoe's frame is inside it: over its sole and under its upper (`tolUp` above it still
 * counts: a toe through a low vamp), and within its walls across and along at that height (`tol`: a point that far
 * out still counts). A point in an opening (looking down into a collar, a sandal's toes) is not
 */
export function inside(hide: Float32Array, box: { lo: V3; hi: V3 }, q: ArrayLike<number>, tol: number, tolUp: number): boolean {
  const { lo, hi } = box, N = HIDE_N * HIDE_N;
  const ix = cell(q[0], lo[0], hi[0]), iz = cell(q[2], lo[2], hi[2]);
  if (ix < 0 || iz < 0) return false;
  const down = hide[ix * HIDE_N + iz], up = hide[N + ix * HIDE_N + iz];
  if (!(down < q[1] + tol) || !(up > q[1] - tolUp)) return false;
  // (the walls at the point's height, or at the upper's top over it when it is just above that)
  const y = Math.min(q[1], up - 1e-4), iy = cell(y, lo[1], hi[1]);
  if (iy < 0) return false;
  if (!(hide[2 * N + iy * HIDE_N + iz] > q[0] - tol) || !(hide[3 * N + iy * HIDE_N + iz] < q[0] + tol)) return false;
  if (!(hide[4 * N + ix * HIDE_N + iy] > q[2] - tol) || !(hide[5 * N + ix * HIDE_N + iy] < q[2] + tol)) return false;
  return true;
}

/** whether the shoe is closed and its upper goes on without a gap from its throat (at 55 % along or before) to its toe
 *  box: a slip-on's or a laced shoe's, not a pump's, a strapped shoe's or a sandal's */
function overInstep(m: ShoeMeasures): boolean {
  if (m.back === null || m.front === null) return false;
  const first = m.innerTop.findIndex((y) => y >= 0), last = stationOf(m, Math.min(m.front, 0.9 * m.size[2])) - 1;
  if (first < 0 || first > stationOf(m, 0.55 * m.size[2])) return false;
  for (let i = first; i <= last; i++) if (m.innerTop[i] < 0) return false;
  return true;
}

/** how far under a point over a heel's collar its wall is looked for (m), and the part of the way in it is drawn */
const OVER_COLLAR = [[0.003, 1], [0.006, 0.7], [0.01, 0.4]] as const;
/** a steep heel's skin drawn at its throat: the triangles reaching over this far under its edge (m), between these
 *  parts of its length (a hidden triangle's side crosses the throat's curve, and the far wall is seen over the edge) */
const THROAT_RING = { under: 0.006, from: 0.28, to: 0.6 } as const;
/** whether the shoe is a steep closed heel: its insole under the heel over its ball's by two fifths of its length or more */
function steep(m: ShoeMeasures): boolean {
  return m.back !== null && m.front !== null && (insoleAt(m, 0.15 * m.size[2]) ?? 0) - (insoleAt(m, 0.75 * m.size[2]) ?? 0) > 0.4 * m.size[2];
}

/** whether a point in the shoe's frame has an upper over or under it (the shoe's top there over its insole by 1.2 cm or
 *  more), not an open insole */
function covered(hide: Float32Array, box: { lo: V3; hi: V3 }, m: ShoeMeasures, q: ArrayLike<number>): boolean {
  const ix = cell(q[0], box.lo[0], box.hi[0]), iz = cell(q[2], box.lo[2], box.hi[2]);
  return ix >= 0 && iz >= 0 && hide[HIDE_N * HIDE_N + ix * HIDE_N + iz] - (insoleAt(m, q[2]) ?? 0) > 0.012;
}

/** whether a point in the shoe's frame is deep in its shaft: the shoe's walls all round it (`tol` out still in), and
 *  still all round it `under` higher (looking down into the collar, the leg is seen that far). The skin there comes
 *  through the side of a boot when the foot turns in a run */
export function deepInShaft(hide: Float32Array, box: { lo: V3; hi: V3 }, q: ArrayLike<number>, tol: number, under: number): boolean {
  const { lo, hi } = box, N = HIDE_N * HIDE_N, ix = cell(q[0], lo[0], hi[0]), iz = cell(q[2], lo[2], hi[2]);
  if (ix < 0 || iz < 0) return false;
  for (const y of [q[1], q[1] + under]) {
    const iy = cell(y, lo[1], hi[1]);
    if (iy < 0) return false;
    if (!(hide[2 * N + iy * HIDE_N + iz] > q[0] - tol) || !(hide[3 * N + iy * HIDE_N + iz] < q[0] + tol)) return false;
    if (!(hide[4 * N + ix * HIDE_N + iy] > q[2] - tol) || !(hide[5 * N + ix * HIDE_N + iy] < q[2] + tol)) return false;
  }
  return true;
}

// ---- the toes squeezed
/**
 * Each foot vertex's move across, the toes squeezed together toward the shoe's middle line: none behind the ball, the
 * tips `fit.squeeze` narrower (a smooth ramp between). `pts` the foot's points at the rest pose (mapPoints with `K0`);
 * `right` the right foot's (its frame a left one); `M` the shoe's placement on that foot. The moves are the body's
 * rest's (the rest pose's turned back by K0), in `pts`' order
 */
export function squeezeMoves(pts: ArrayLike<number>, frame: FootFrame, fit: ShoeFit, M: M4, right: boolean, K0: M4): Float32Array {
  const n = pts.length / 3, out = new Float32Array(3 * n), k = fit.squeeze;
  if (k <= 0) return out;
  const sx = right ? -1 : 1, L = frame.length;
  // (the shoe's middle line in the foot's frame: two of its points along it)
  const a = inFrame(frame, mirrorIf(apply(M, [0, 0, 0]), right)), b = inFrame(frame, mirrorIf(apply(M, [0, 0, 1]), right));
  const slope = (b[0] - a[0]) / (b[2] - a[2] || 1e-9);
  const start = BALL_AT - 0.1;
  for (let i = 0; i < n; i++) {
    const f = inFrame(frame, [sx * pts[3 * i], pts[3 * i + 1], pts[3 * i + 2]]);
    const t = Math.min(1, Math.max(0, (f[2] / L - start) / (1 - start)));
    if (t <= 0) continue;
    const w = t * t * (3 - 2 * t), mid = a[0] + (f[2] - a[2]) * slope, d = -(f[0] - mid) * k * w;
    // (across in the world, then back by the rest pose's turn: K0's rotation's transpose)
    const x = sx * d * frame.lat[0], z = d * frame.lat[2];
    out[3 * i] = K0[0] * x + K0[2] * z; out[3 * i + 1] = K0[4] * x + K0[6] * z; out[3 * i + 2] = K0[8] * x + K0[10] * z;
  }
  return out;
}
const mirrorIf = (p: V3, m: boolean): V3 => (m ? [-p[0], p[1], p[2]] : p);

// ---- the auto fit
/** the insole's height at z in the shoe's frame (its stations, the nearest found ones between) */
export function insoleAt(m: ShoeMeasures, z: number): number | null {
  const L = m.size[2], u = (z / L) * STATIONS - 0.5;
  const i0 = Math.max(0, Math.min(STATIONS - 1, Math.floor(u))), i1 = Math.min(STATIONS - 1, i0 + 1), t = Math.max(0, Math.min(1, u - i0));
  const a = m.insole[i0], b = m.insole[i1];
  if (a < 0 && b < 0) return null;
  if (a < 0) return b;
  if (b < 0) return a;
  return a + (b - a) * t;
}
function stationOf(m: ShoeMeasures, z: number): number { return Math.max(0, Math.min(STATIONS - 1, Math.round((z / m.size[2]) * STATIONS - 0.5))); }

/** where the toes can reach in the shoe (its frame's z): its toe box's inside, or before it where the box is narrower
 *  than half its widest (a pointed toe: the toes do not go into the point); the sole's end when it is open there */
export function toeRoom(m: ShoeMeasures): number {
  const L = m.size[2];
  if (m.front === null) return L;
  let widest = 0;
  for (let i = 0; i < STATIONS; i++) widest = Math.max(widest, m.innerWidth[i]);
  let z = m.front;
  for (let i = Math.round(STATIONS * 0.55); i < STATIONS; i++) {
    const zi = ((i + 0.5) / STATIONS) * L;
    if (zi >= m.front) break;
    if (m.innerWidth[i] >= 0 && m.innerWidth[i] < 0.5 * widest) { z = zi; break; }
  }
  return z;
}

/**
 * The fit the auto fit makes on a left foot: `foot` its vertices' rest positions (world), `frame` its frame, `stance`
 * the foot's rest-to-stance map at a pitch (no lift: stancer). The shoe's inside is sized to the foot stood in it with
 * room at the toes; the foot pitched to the insole's slope between where its heel and its ball stand; the hips lifted
 * so no part of its sole is under the insole; the shoe moved so its back is behind the heel; the toes squeezed to the
 * toe box's inside.
 */
export function autoFit(m: ShoeMeasures, frame: FootFrame, foot: Float32Array, stance: (pitch: number) => (p: ArrayLike<number>) => V3,
  shell?: { hide: Float32Array; box: { lo: V3; hi: V3 } }, log?: string[]): ShoeFit {
  const L = frame.length, Ls = m.size[2], n = foot.length / 3;
  const wall = m.closed ? 0.004 : 0;
  const back = m.back ?? 0, room = toeRoom(m);
  const easeBack = m.back === null ? 0.006 : 0.002 + wall, easeFront = m.front === null ? 0.008 : 0.006 + wall;
  // (the foot stood in the shoe made `sy` taller, `extra` more room behind its heel: its size and place along, the
  // foot's pitch to the insole's slope, the hips' lift)
  const standIn = (sy: number, extra = 0) => {
    let pitch = 0, s = 1, at2 = 0, pts: V3[] = [], slope = 0, has = 0;
    for (let it = 0; it < 6; it++) {
      const st = stance(pitch * RAD);
      pts = [];
      for (let v = 0; v < n; v++) pts.push(inFrame(frame, st([foot[3 * v], foot[3 * v + 1], foot[3 * v + 2]])));
      let a0 = Infinity, a1 = -Infinity;
      for (const p of pts) { a0 = Math.min(a0, p[2]); a1 = Math.max(a1, p[2]); }
      const Lh = a1 - a0;
      s = (Lh + easeBack + extra + easeFront) / (room - back);
      at2 = a0 - easeBack - extra - back * s;
      // (the heel's and the ball's lowest points, and the insole under each)
      const low = (from: number, to: number) => {
        let best: V3 | null = null;
        for (const p of pts) if (p[2] >= a0 + from * Lh && p[2] <= a0 + to * Lh && (!best || p[1] < best[1])) best = p;
        return best!;
      };
      const h = low(0, 0.3), b = low(0.62, 0.82);
      const ih = insoleAt(m, (h[2] - at2) / s), ib = insoleAt(m, (b[2] - at2) / s);
      if (ih === null || ib === null) break;
      slope = ((ih - ib) * s) / (b[2] - h[2]);
      has = Math.atan2(h[1] - b[1], b[2] - h[2]);
      const want = Math.atan(slope * sy), next = Math.max(0, Math.min(MAX_PITCH, pitch + (want - has) / RAD));
      if (Math.abs(next - pitch) < 0.05) { pitch = next; break; }
      pitch = next;
    }
    // (the lift: no part of the sole under the insole, a millimetre over it; on the floor at the least)
    const liftAt = (at2: number) => {
      let lift = 0;
      for (const p of pts) {
        const z = (p[2] - at2) / s;
        if (z < 0 || z > Ls) continue;
        const i = insoleAt(m, z);
        if (i !== null) lift = Math.max(lift, i * s * sy + 0.001 - p[1]);
      }
      return lift;
    };
    const lift = liftAt(at2);
    return { pitch, s, at2, pts, lift, slope, has };
  };
  // (up: the shoe made taller where the foot stood in it is taller over the insole than its toe box's inside (its
  // front 45 %: over the instep a tongue, laces or a strap give), the skin 2 mm into the upper at most, up to 20 %: a
  // teen's foot is taller for its length; then stood in again)
  let sy = 1, fit = standIn(1);
  // (a heel higher than a foot points: the shoe made lower until its insole's slope is the foot's at the most)
  const pointed = fit.pitch >= MAX_PITCH - 0.05 && fit.slope > 0;
  if (pointed) {
    sy = Math.max(0.6, Math.tan(fit.has) / fit.slope);
    log?.push(`pointed: up ${sy.toFixed(3)}`);
    fit = standIn(sy);
  }
  if (m.innerTop && !pointed) {
    for (const p of fit.pts) {
      const z = (p[2] - fit.at2) / fit.s;
      if (z < 0.55 * Ls || z > Ls) continue;
      const top = m.innerTop[stationOf(m, z)], i = insoleAt(m, z);
      if (top < 0 || i === null) continue;
      const hf = p[1] + fit.lift - i * fit.s, hb = (top - i) * fit.s;
      if (hb > 0 && (hf - 0.002) / hb > sy) { sy = (hf - 0.002) / hb; log?.push(`up at ${(z / Ls).toFixed(2)}: foot ${(hf * 1000).toFixed(0)} inside ${(hb * 1000).toFixed(0)} (point ${p.map((x) => (x * 1000).toFixed(0)).join(',')})`); }
    }
    sy = Math.min(1.2, sy);
    log?.push(`up ${sy.toFixed(3)}`);
    if (sy > 1.002) fit = standIn(sy);
  }
  // (the back: the heel inside the counter all the way up, 1.5 mm inside its outside (a counter leans in over the
  // heel): the shoe made longer behind it so it is, 8 mm at the most)
  if (shell && m.back !== null) {
    const { lo, hi } = shell.box, NN = HIDE_N * HIDE_N;
    let out = 0;
    for (const p of fit.pts) {
      const z = (p[2] - fit.at2) / fit.s;
      if (z > 0.3 * Ls) continue;
      // (the back's middle: the heel's sides against the counter's sides are the width's)
      const st = stationOf(m, Math.max(0, z)), half = m.innerWidth[st] > 0 ? 0.42 * m.innerWidth[st] : 0.01;
      if (Math.abs(p[0] / fit.s - m.innerMid[st]) > half) continue;
      const ix = cell(p[0] / fit.s, lo[0], hi[0]), iy = cell((p[1] + fit.lift) / (fit.s * sy), lo[1], hi[1]);
      if (ix < 0 || iy < 0) continue;
      // (a counter at that height: the shoe's backmost there in its back 30 %, not a strap's or a toe box's)
      const nz = shell.hide[5 * NN + ix * HIDE_N + iy];
      if (Number.isFinite(nz) && nz < 0.3 * Ls) out = Math.max(out, (nz - z) * fit.s + 0.0015);
    }
    out = Math.min(0.008, out);
    log?.push(`back ${(out * 1000).toFixed(1)} mm`);
    if (out > 0.0005) fit = standIn(sy, out);
  }
  const { pitch, s, at2, pts, lift } = fit;
  // (across: the foot's middle at the ball on the toe box's middle where the ball stands; the ball's points those near
  // its line and low at the rest pose)
  const st0 = stance(0), atBall: number[] = [];
  for (let v = 0; v < n; v++) { const p = inFrame(frame, st0([foot[3 * v], foot[3 * v + 1], foot[3 * v + 2]])); if (Math.abs(p[2] - BALL_AT * L) < 0.012 && p[1] < 0.05) atBall.push(v); }
  let c0 = Infinity, c1 = -Infinity, ab = 0;
  for (const v of atBall) { const p = pts[v]; c0 = Math.min(c0, p[0]); c1 = Math.max(c1, p[0]); ab += p[2] / atBall.length; }
  // (the foot's width at a share of its length along it at the rest pose (the squeeze's measure: the stance moves
  // it back in the shoe), over its lowest 2 cm in the shoe: its points as stood, lifted onto the insole under each;
  // and where in the shoe they stand)
  const f0 = new Float32Array(n);
  for (let v = 0; v < n; v++) f0[v] = inFrame(frame, st0([foot[3 * v], foot[3 * v + 1], foot[3 * v + 2]]))[2] / L;
  const widthAt = (f: number) => {
    let lo = Infinity, hi = -Infinity, z = 0, k = 0;
    for (let v = 0; v < n; v++) {
      if (Math.abs(f0[v] - f) > 0.02) continue;
      const p = pts[v], zv = (p[2] - at2) / s;
      if (p[1] + lift - (insoleAt(m, zv) ?? 0) * s * sy > 0.02) continue;
      lo = Math.min(lo, p[0]); hi = Math.max(hi, p[0]); z += zv; k++;
    }
    return k > 1 && hi > lo ? { w: hi - lo, z: z / k } : null;
  };
  const start = BALL_AT - 0.1, ramp = (f: number) => { const t = Math.min(1, Math.max(0, (f - start) / (1 - start))); return t * t * (3 - 2 * t); };
  // (the skin may go 2 mm a side into a wall (its thickness: the hide hides it); a shell's rays met its outside)
  const into = 0.004 - 2 * wall;
  // (across: the shoe made wider where the foot is wider than its inside behind the toes, up to 15 %: a teen's foot is
  // wider for its length)
  let wide = 1;
  for (let k = 0; k <= 30; k++) {
    const f = k / 30;
    if (ramp(f) > 0.35) break;
    const at = widthAt(f);
    if (!at || at.z < 0 || at.z > Ls) continue;
    const iw = m.innerWidth[stationOf(m, at.z)];
    if (iw > 0) wide = Math.max(wide, (at.w - into) / (iw * s));
    log?.push(`wide f ${f.toFixed(2)} z ${(at.z / Ls).toFixed(2)} foot ${(at.w * 1000).toFixed(0)} inside ${(iw * s * 1000).toFixed(0)}`);
  }
  wide = Math.min(1.15, wide);
  const zb = (ab - at2) / s, mid = m.innerMid[stationOf(m, zb)];
  const at0 = atBall.length && m.innerWidth[stationOf(m, zb)] > 0 ? (c0 + c1) / 2 - mid * s * wide : 0;
  // (the squeeze: the toes' width at each station against the inside there (made wider))
  let squeeze = 0;
  for (let k = 0; k < 16; k++) {
    const f = start + ((1 - start) * (k + 0.5)) / 16, w = ramp(f);
    if (w <= 0.35) continue;
    const at = widthAt(f);
    if (!at || at.z < 0 || at.z > Ls) continue;
    const iw = m.innerWidth[stationOf(m, at.z)];
    if (iw <= 0) continue;
    const r = (iw * s * wide + into) / at.w;
    if (r < 1) squeeze = Math.max(squeeze, (1 - r) / w);
    log?.push(`toes f ${f.toFixed(2)} z ${(at.z / Ls).toFixed(2)} foot ${(at.w * 1000).toFixed(0)} inside ${(iw * s * wide * 1000).toFixed(0)} needs ${((1 - r) / w).toFixed(2)}`);
  }
  squeeze = Math.min(0.35, squeeze);
  const r3 = (x: number) => Math.round(x * 1e4) / 1e4;
  return { size: r3((s * Ls) / L), stretch: [r3(wide), r3(sy), 1], at: [r3(at0 / L), 0, r3(at2 / L)], turn: [0, 0, 0], foot: { pitch: Math.round(pitch * 10) / 10, lift: r3(lift / L) }, squeeze: Math.round(squeeze * 100) / 100, auto: true };
}

// ---- reading a packed shoe
/** the shoe's sides from mesh.bin (`mirror`: mirrorGeo, or its Rust: placed.ts) */
export function readShoeMesh(buf: ArrayBuffer, m: ShoeManifest, mirror: (g: ShoeGeo) => ShoeGeo = mirrorGeo): [ShoeMesh, ShoeMesh] {
  const one = (d: ShoeSideData): ShoeMesh => {
    const hide = new Float32Array(buf, d.at.hide, HIDE_MAPS.length * HIDE_N * HIDE_N);
    if (d.mirrorOf) {
      // (the other side's mesh read mirrored: x turned, the triangles wound the other way)
      const o = m.sides.find((s) => s.side === d.mirrorOf)!;
      return { ...mirror(viewGeo(buf, o.at, o.vertices, o.triangles, o.groups)), hide, data: d };
    }
    return { ...viewGeo(buf, d.at, d.vertices, d.triangles, d.groups), hide, data: d };
  };
  return [one(m.sides[0]), one(m.sides[1])];
}

function viewGeo(buf: ArrayBuffer, at: { pos: number; nrm: number; uv: number; index: number }, nv: number, nt: number, groups: ShoeGeo['groups']): ShoeGeo {
  return { pos: new Float32Array(buf, at.pos, 3 * nv), nrm: new Float32Array(buf, at.nrm, 3 * nv), uv: new Float32Array(buf, at.uv, 2 * nv), index: new Uint32Array(buf, at.index, 3 * nt), groups };
}
/** a side's mesh mirrored for the other foot: x → −x (positions and normals), each triangle wound the other way */
export function mirrorGeo(g: ShoeGeo): ShoeGeo {
  const pos = g.pos.slice(), nrm = g.nrm.slice(), index = g.index.slice();
  for (let i = 0; i < pos.length; i += 3) { pos[i] = -pos[i]; nrm[i] = -nrm[i]; }
  for (let i = 0; i < index.length; i += 3) { const t = index[i + 1]; index[i + 1] = index[i + 2]; index[i + 2] = t; }
  return { pos, nrm, uv: g.uv, index, groups: g.groups };
}
/** each lighter level's meshes, both sides (the second the first mirrored where it is so), after the level read by
 *  readShoeMesh: [level 1, level 2 …]. (`mirror`: mirrorGeo, or its Rust: placed.ts) */
export function readShoeLevels(buf: ArrayBuffer, m: ShoeManifest, mirror: (g: ShoeGeo) => ShoeGeo = mirrorGeo): [ShoeGeo, ShoeGeo][] {
  const [a, b] = m.sides, own = b.mirrorOf ? a : null, n = Math.max(a.levels?.length ?? 0, b.levels?.length ?? 0), out: [ShoeGeo, ShoeGeo][] = [];
  for (let k = 0; k < n; k++) {
    const la = a.levels?.[k], lb = b.levels?.[k];
    const ga = la ? viewGeo(buf, la.at, la.vertices, la.triangles, la.groups) : null;
    const gb = own && ga ? mirror(ga) : lb ? viewGeo(buf, lb.at, lb.vertices, lb.triangles, lb.groups) : null;
    if (ga && gb) out.push([ga, gb]);
  }
  return out;
}

/**
 * A point of the foot in the shoe's frame pressed into the shoe (a tight shoe presses the foot): under an upper
 * (its top over the insole by 1.2 cm or more) and over it by less than `reach`, put `margin` under it; outside a wall
 * at its height by less than `reach`, put `margin` inside it; past a closed toe box's front or a closed back likewise.
 * Whether it moved. `far`: the reach in a closed toe box's part of the shoe (the front 45 %, its inside found up to the
 * toes), over its upper and sideways where the wall is the shoe's own side (at least 0.6 of the way from its inside's
 * middle out to its half width there): the ball of a foot is up to that far out (the fits are made on one body an age,
 * its sex 0.5, and a man's or a woman's foot is another shape in them). Nearer the ankle a longer reach pulls the skin
 * over the collar into spikes. `one`: at a height with one side's wall alone (a throat's) the skin within it is left (a
 * steep heel's: else it is put out through the wall, taken for the far side's)
 */
export function press(hide: Float32Array, box: { lo: V3; hi: V3 }, m: ShoeMeasures, q: V3, margin: number, reach: number, far = reach, one = false): boolean {
  const { lo, hi } = box, N = HIDE_N * HIDE_N;
  const ix = cell(q[0], lo[0], hi[0]), iz = cell(q[2], lo[2], hi[2]);
  if (ix < 0 || iz < 0) return false;
  let moved = false;
  const up = hide[N + ix * HIDE_N + iz], ins = insoleAt(m, q[2]) ?? 0, box45 = m.front !== null && m.front > 0.8 * m.size[2] && q[2] > 0.55 * m.size[2];
  if (up - ins > 0.012 && q[1] > up - margin && q[1] < up + (box45 ? far : reach)) { q[1] = up - margin; moved = true; }
  return pressSides(hide, box, m, q, margin, reach, far, one) || moved;
}
/** press's walls, front and back alone */
function pressSides(hide: Float32Array, box: { lo: V3; hi: V3 }, m: ShoeMeasures, q: V3, margin: number, reach: number, far = reach, one = false): boolean {
  const { lo, hi } = box, N = HIDE_N * HIDE_N, iz = cell(q[2], lo[2], hi[2]);
  if (iz < 0) return false;
  let moved = false;
  const box45 = m.front !== null && m.front > 0.8 * m.size[2] && q[2] > 0.55 * m.size[2];
  const iy = cell(q[1], lo[1], hi[1]);
  if (iy < 0) return moved;
  const px = hide[2 * N + iy * HIDE_N + iz], nx = hide[3 * N + iy * HIDE_N + iz];
  if (px > nx) {
    const at = stationOf(m, q[2]), wide = m.innerWidth[at], c = m.innerMid[at], lone = one && q[2] > 0.2 * m.size[2], mid = lone && px < c ? Infinity : lone && nx > c ? -Infinity : (px + nx) / 2, own = (d: number) => (box45 && wide > 0 && d > 0.3 * wide ? far : reach);
    if (q[0] > mid && q[0] > px - margin && q[0] < px + own(px - c)) { q[0] = px - margin; moved = true; }
    else if (q[0] < mid && q[0] < nx + margin && q[0] > nx - own(c - nx)) { q[0] = nx + margin; moved = true; }
  }
  const jx = cell(q[0], lo[0], hi[0]);
  if (jx < 0) return moved;
  const pz = hide[4 * N + jx * HIDE_N + iy], nz = hide[5 * N + jx * HIDE_N + iy];
  if (m.front !== null && q[2] > m.front && q[2] > pz - margin && q[2] < pz + reach) { q[2] = pz - margin; moved = true; }
  if (m.back !== null && q[2] < 0.3 * m.size[2] && q[2] < nz + margin && q[2] > nz - reach) { q[2] = nz + margin; moved = true; }
  return moved;
}

/** a point behind a steep heel's collar's round (past both its side and its back, where press's walls miss it) put
 *  `margin` inside it, straight to the collar's middle: whether it is within `reach` of it */
function pressRound(hide: Float32Array, box: { lo: V3; hi: V3 }, m: ShoeMeasures, q: V3, margin: number, reach: number): boolean {
  const { lo, hi } = box, N = HIDE_N * HIDE_N, iy = cell(q[1], lo[1], hi[1]), z0 = 0.25 * m.size[2];
  if (iy < 0) return false;
  const dx = m.innerMid[stationOf(m, z0)] - q[0], dz = z0 - q[2], l = Math.hypot(dx, dz);
  for (let t = reach / 24; t <= Math.min(reach, l); t += reach / 24) {
    const x = q[0] + (dx / l) * t, z = q[2] + (dz / l) * t, ix = cell(x, lo[0], hi[0]), iz = cell(z, lo[2], hi[2]);
    if (ix < 0 || iz < 0) continue;
    const px = hide[2 * N + iy * HIDE_N + iz], nx = hide[3 * N + iy * HIDE_N + iz], nz = hide[5 * N + ix * HIDE_N + iy];
    if (!(px > nx) || x > px - margin || x < nx + margin || !(z > nz + margin)) continue;
    q[0] = x; q[2] = z;
    return true;
  }
  return false;
}

/**
 * The feet pressed into their shoes and the body's triangles inside them (a bit a triangle, packed: the stage's hide
 * mask). `posed` the body's posed positions (render vertices: pressed in place), `feet` each foot's vertices, `M` each
 * shoe's placement in the pose, `scale` the shoe's (its least stretch); press within 8 mm (15 mm at a closed toe box),
 * 1.5 mm in (2 mm in a steep heel). A vertex is in when it is inside (3 mm out and 6 mm over the upper still in, 4 mm
 * over a steep heel's); a triangle whose three corners are in is hidden, but for a steep heel's at its throat's edge.
 * `bend`: the shoes' shafts bent, each vertex met where the shoe beside it stands
 */
export function footHide(posed: Float32Array, index: ArrayLike<number>, triangles: number, feet: [ArrayLike<number>, ArrayLike<number>],
  M: [M4, M4], sides: [ShoeHide, ShoeHide], m: ShoeMeasures, scale: number, pressed = true, bend: Bend | null = null): Uint32Array {
  const flag = new Uint8Array(posed.length / 3), shown = new Uint8Array(posed.length / 3), ring = new Set<number>(), at = new Int32Array(posed.length / 3).fill(-1);
  const instep = overInstep(m), heel = steep(m);
  for (let k = 0; k < 2; k++) {
    const inv0 = invert(M[k]), vs = feet[k], hide = sides[k].hide, box = sides[k].data.hide, inv1 = bend ? invert(bend.V[k]) : inv0;
    const of = (i: number): [M4, M4] => { const w = bend ? bend.w[k][i] : 0, Mk = w <= 0 ? M[k] : w >= 1 ? bend!.V[k] : blend(M[k], bend!.V[k], w); return [Mk, w <= 0 ? inv0 : w >= 1 ? inv1 : invert(Mk)]; };
    for (let i = 0; i < vs.length; i++) {
      const [Mk, inv] = of(i);
      const v = vs[i], q = apply(inv, posed.subarray(3 * v, 3 * v + 3));
      if (pressed && press(hide, box, m, q, (heel ? 0.002 : 0.0015) / scale, 0.008 / scale, 0.015 / scale, heel)) posed.set(apply(Mk, q), 3 * v);
      // (a heel's collar: the skin just over its edge and out of the wall below it, drawn in a part of the way)
      else if (pressed && heel && q[2] < 0.6 * m.size[2]) for (const [down, part] of OVER_COLLAR) {
        const p: V3 = [q[0], q[1] - down / scale, q[2]];
        if (!pressSides(hide, box, m, p, 0.0015 / scale, 0.008 / scale, 0.008 / scale, true) && !(q[2] < 0.2 * m.size[2] && pressRound(hide, box, m, p, 0.0015 / scale, 0.012 / scale))) continue;
        q[0] += part * (p[0] - q[0]); if (q[2] < 0.2 * m.size[2]) q[2] += part * (p[2] - q[2]);
        posed.set(apply(Mk, q), 3 * v);
        break;
      }
      if (bend?.deep[k][i] || inside(hide, box, q, 0.003 / scale, (heel ? 0.004 : 0.006) / scale)) flag[v] = 1;
      at[v] = i;
    }
    if (!pressed || !(instep || heel)) continue;
    // (the throat: a triangle from the skin seen over it to the skin hidden in the shoe comes through the throat's edge
    // between them, a foot's triangles being coarser than it: the hidden corner is taken deeper, 12 mm at the most, until
    // the triangle's side passes inside the edge. In front of 35 % along; the heel's collar is the press's. A steep heel's
    // collar and throat: in from its sides alone, 1 cm at the most at the very back and 4 mm at the ball)
    const deeper = new Map<number, V3>();
    for (let t = 0; t < triangles; t++) {
      const n = flag[index[3 * t]] + flag[index[3 * t + 1]] + flag[index[3 * t + 2]];
      if (n === 1 || n === 2) for (let e = 0; e < 6; e++) {
        const o = index[3 * t + (e % 3)], h = index[3 * t + ((e + (e < 3 ? 1 : 2)) % 3)];
        if (flag[o] || !flag[h] || at[h] < 0 || at[o] < 0 || vs[at[h]] !== h || vs[at[o]] !== o || bend?.deep[k][at[h]]) continue;
        const [, inv] = of(at[h]), a = apply(inv, posed.subarray(3 * o, 3 * o + 3)), b = apply(inv, posed.subarray(3 * h, 3 * h + 3));
        for (const f of [0.3, 0.5, 0.7, 0.85]) {
          const q: V3 = [a[0] + f * (b[0] - a[0]), a[1] + f * (b[1] - a[1]), a[2] + f * (b[2] - a[2])], was: V3 = [q[0], q[1], q[2]];
          const behind = q[2] < (heel ? 0.8 : 0.35) * m.size[2], most = (heel && q[2] > 0.6 * m.size[2] ? 0.004 : heel && q[2] < 0.2 * m.size[2] ? 0.01 : 0.012) / scale;
          if (behind ? !heel || !pressSides(hide, box, m, [...q], 0, 0.008 / scale, 0.008 / scale, true) || !pressSides(hide, box, m, q, 0.003 / scale, 0.008 / scale, 0.008 / scale, true) : !instep || !covered(hide, box, m, q) || !press(hide, box, m, q, 0.0015 / scale, 0.008 / scale)) continue;
          const d = deeper.get(h) ?? [0, 0, 0];
          for (const c of behind ? (q[2] < 0.2 * m.size[2] ? [0, 2] : [0]) : [0, 1]) { const by = Math.max(-most, Math.min(most, (q[c] - was[c]) / f)); if (Math.abs(by) > Math.abs(d[c])) d[c] = by; }
          deeper.set(h, d);
          if (behind && q[2] > 0.2 * m.size[2] && q[2] < 0.6 * m.size[2]) shown[h] = 1;
        }
      }
    }
    for (const [v, d] of deeper) {
      const [Mk, inv] = of(at[v]), q = apply(inv, posed.subarray(3 * v, 3 * v + 3));
      posed.set(apply(Mk, [q[0] + d[0], q[1] + d[1], q[2] + d[2]]), 3 * v);
    }
    if (heel) for (let t = 0; t < triangles; t++) {
      if (!flag[index[3 * t]] || !flag[index[3 * t + 1]] || !flag[index[3 * t + 2]]) continue;
      const c = [index[3 * t], index[3 * t + 1], index[3 * t + 2]];
      if (c.some((v) => shown[v] || vs[at[v]] !== v)) continue;
      const p = c.map((v) => apply(of(at[v])[1], posed.subarray(3 * v, 3 * v + 3))), z = (p[0][2] + p[1][2] + p[2][2]) / 3 / m.size[2];
      if (z < THROAT_RING.from || z > THROAT_RING.to) continue;
      for (const w of [[0.5, 0.5, 0], [0, 0.5, 0.5], [0.5, 0, 0.5], [1 / 3, 1 / 3, 1 / 3]]) {
        if (inside(hide, box, [0, 1, 2].map((j) => w[0] * p[0][j] + w[1] * p[1][j] + w[2] * p[2][j]), 0.003 / scale, -THROAT_RING.under / scale)) continue;
        ring.add(t);
        break;
      }
    }
  }
  const mask = new Uint32Array(Math.ceil(triangles / 32));
  // (round a heel's corner taken deeper and at its throat's edge the skin is drawn: it would be seen through there)
  const in3 = (v: number) => flag[v] && !shown[v];
  for (let t = 0; t < triangles; t++) if (in3(index[3 * t]) && in3(index[3 * t + 1]) && in3(index[3 * t + 2]) && !ring.has(t)) mask[t >>> 5] |= 1 << (t & 31);
  return mask;
}

// ---- the press on a pose, as plain data: the placed shoes' (placed.ts place) and a person's body worker's (the crowd's:
//      src/human/finish.ts, spawn.ts), the same maths in both

/** what the placed shoes' press on a pose needs, all of it plain data (sent to a worker once a fit): the body's feet,
 *  legs and triangles; its full rig's feet and lower shins (-1: not in it, the street's used) and the maps from its
 *  rest; the fit stood (each shoe from its foot, its shaft from its shin, the squeeze); each shoe's hide */
export interface ShoePress {
  feet: [Uint32Array, Uint32Array]; legs: [Uint32Array, Uint32Array]; tri: Uint32Array;
  full: { foot: [number, number]; shin: [number, number] }; fromRest: Float32Array;
  B: [M4, M4]; shaft: { B: [M4, M4]; w: [Float32Array, Float32Array]; deep: [Uint8Array, Uint8Array] } | null;
  moves: [Float32Array, Float32Array]; scale: number;
  sides: [ShoeHide, ShoeHide]; measures: ShoeMeasures;
}

/** each foot's map to the pose (`street` null: the rest), each shoe's placement on it (W), and its shaft's on the shin
 *  (V, null: not bent): the full rig's where the pose gives it */
export function shoeMaps(d: ShoePress, street: Float32Array | null, bones: Float32Array | null): { F: [M4, M4]; W: [M4, M4]; V: [M4, M4] | null } {
  const f = d.full.foot, s = d.full.shin;
  const F: [M4, M4] = !street ? [m4(), m4()]
    : bones && f[0] >= 0 && f[1] >= 0 ? [fullMap(bones, f[0], d.fromRest, B.footL), fullMap(bones, f[1], d.fromRest, B.footR)] : footMaps(street, d.fromRest);
  const W: [M4, M4] = [mul(F[0], d.B[0]), mul(F[1], d.B[1])];
  if (!d.shaft) return { F, W, V: null };
  const G: [M4, M4] = !street ? [m4(), m4()]
    : bones && s[0] >= 0 && s[1] >= 0 ? [fullMap(bones, s[0], d.fromRest, B.shinL), fullMap(bones, s[1], d.fromRest, B.shinR)] : shinMaps(street, d.fromRest);
  return { F, W, V: [mul(G[0], d.shaft.B[0]), mul(G[1], d.shaft.B[1])] };
}

/** the feet in `pos` (render vertices, a pose's skin) squeezed (the squeeze made at the rest, turned with the foot) and
 *  pressed into the shoes; the triangles hidden inside them (footHide's mask) */
export function pressFeet(pos: Float32Array, d: ShoePress, F: [M4, M4], W: [M4, M4], V: [M4, M4] | null): Uint32Array {
  for (let k = 0; k < 2; k++) {
    const R = F[k], mv = d.moves[k], vs = d.feet[k];
    for (let i = 0; i < vs.length; i++) {
      const v = vs[i], d0 = mv[3 * i], d1 = mv[3 * i + 1], d2 = mv[3 * i + 2];
      if (!d0 && !d1 && !d2) continue;
      pos[3 * v] += R[0] * d0 + R[4] * d1 + R[8] * d2; pos[3 * v + 1] += R[1] * d0 + R[5] * d1 + R[9] * d2; pos[3 * v + 2] += R[2] * d0 + R[6] * d1 + R[10] * d2;
    }
  }
  return footHide(pos, d.tri, d.tri.length / 3, d.legs, W, d.sides, d.measures, d.scale, true, V && d.shaft ? { V, w: d.shaft.w, deep: d.shaft.deep } : null);
}
