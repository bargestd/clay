// The control rig's solvers (PROMPT §5.4, ADR-0013), on the pose as Clay keeps it (src/editor/rig/skeleton.ts
// PoseData: the controls' values, each bone's own turn in degrees, where the hips stand) and the street rig's 18 bones
// on the body's own joints. Each writes the turns that reach its goal, within the age's joint limits, so a pose made
// here plays in Clay's People window and in the game as any other:
// - **limbs**, two bones and a pole: the elbow or knee bends in the plane through its pole, and the upper bone's twist
//   follows that plane, so the elbow's and knee's hinges stay hinges (Clay's posePerson reach does the same);
// - **feet** on the ground: the leg to the ankle's place over the ground, the sole turned onto the ground's normal
//   with its heading kept;
// - **hands** for props: the arm to the wrist, the hand turned to the grip's turn;
// - **the spine**: cyclic coordinate descent over the spine and the chest (and the neck), each step within its limits,
//   bringing the chest's top or the head to a point;
// - **matching** for FK/IK switching: the goals that hold a limb where its FK turns put it, so switching never jumps.
import { B, BONES, PARENT, add, app, cross, dot, len, mul, rad, rx, ry, rz, sc, sub, tr, unit, posePerson, type Bone, type M3, type V3 } from '../../npc/pose';
import { controlTurns, eulerOf, jointOf, poseFingers, poseMatrices, poseTurns, rotOf, setBoneWorld, type PoseData } from '../../editor/rig/skeleton';
import { clampTurn, pastLimits, type BoneLimits, type Limits } from './limits';

export type Limb = 'handL' | 'handR' | 'footL' | 'footR';
export const LIMBS: readonly Limb[] = ['handL', 'handR', 'footL', 'footR'];
/** a limb's two bones */
export const LIMB_BONES: Record<Limb, [Bone, Bone]> = { handL: ['upperArmL', 'forearmL'], handR: ['upperArmR', 'forearmR'], footL: ['thighL', 'shinL'], footR: ['thighR', 'shinR'] };

/** an IK goal: where the limb's end goes (the body's space: the hips' joint at rest at its rest place), the point its
 *  elbow or knee bends toward, the end's turn (world, 3 × 3 by rows; none: as it is), the ground's normal under a foot
 *  (none: the foot turned as `turn` or as it is), how much of the way (0..1) */
export interface IkGoal { on: boolean; at: V3; pole?: V3; turn?: M3; ground?: V3; weight?: number }
/** the spine's goal: the head's joint (or the chest's top, the neck's joint) toward a point */
export interface SpineGoal { on: boolean; at: V3; end: 'head' | 'chest'; weight?: number }

const at = (rest: ArrayLike<number>, b: number): V3 => [rest[b * 3], rest[b * 3 + 1], rest[b * 3 + 2]];
const lerp3 = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/** an orthonormal frame by rows' columns: d, then h made square to it, then their cross (as posePerson's frame) */
function frame(d: V3, h: V3): M3 {
  const x = unit(d);
  let y = sub(h, sc(x, dot(h, x)));
  y = len(y) > 1e-9 ? unit(y) : unit(Math.abs(x[0]) < 0.9 ? cross(x, [1, 0, 0]) : cross(x, [0, 1, 0]));
  const z = cross(x, y);
  return [x[0], y[0], z[0], x[1], y[1], z[1], x[2], y[2], z[2]];
}

/** the shoulders and the hips: ball joints, limited by swing and twist (clampBall); the rest by their angles */
const BALL: Partial<Record<Bone, Bone>> = { upperArmL: 'forearmL', upperArmR: 'forearmR', thighL: 'shinL', thighR: 'shinR' };
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
/** Clay's turn of angles (Rz Ry Rx) */
export const turnOfAngles = (t: V3): M3 => mul(rz(t[2]), mul(ry(t[1]), rx(t[0])));
/** an angle (radians) read a whole turn round where that is nearer its range (degrees): an arm straight up is 180°
 *  out, not −180° */
function nearRange(v: number, [lo, hi]: [number, number]): number {
  const past = (x: number) => Math.max(0, (lo * Math.PI) / 180 - x, x - (hi * Math.PI) / 180);
  let best = v;
  for (const x of [v - 2 * Math.PI, v + 2 * Math.PI]) if (past(x) < past(best) - 1e-9) best = x;
  return best;
}
/** a turn's two sets of angles are (x, y, z) and (x + π, π − y, z + π), each a whole turn round: the one nearer the
 *  limits */
function nearerAngles(t: V3, l: BoneLimits): V3 {
  const read = (u: V3): V3 => [nearRange(u[0], l.x), nearRange(u[1], l.y), nearRange(u[2], l.z)];
  const a = read(t), alt = read([wrap(t[0] + Math.PI), wrap(Math.PI - t[1]), wrap(t[2] + Math.PI)]);
  return pastLimits(alt, l) < pastLimits(a, l) ? alt : a;
}

/**
 * a ball joint's turn \`L\` (from its rest, its parent's frame) brought within its limits as a swing and a twist, not as
 * three angles: an arm far round has a second set of angles that a box of ranges cuts to pieces. The bone's rest way
 * \`a\` swings by X (forward and back) then Z (out and in) as Clay's angles do, and twists about itself by Y; each is
 * clamped to its range, the swing's two readings (over the top, or not) the one nearer them
 */
export function clampBall(L: M3, a: V3, l: BoneLimits): M3 {
  const down: V3 = [0, -1, 0], S0 = arc(down, unit(a)), R1 = mul(L, S0), d = app(R1, down);
  const r = (x: number) => (x * Math.PI) / 180, cl = (x: number, [lo, hi]: [number, number]) => Math.max(r(lo), Math.min(r(hi), x));
  const x1 = Math.asin(Math.max(-1, Math.min(1, -d[2])));
  let best: { x: number; y: number; z: number; past: number } | null = null;
  for (const x0 of [x1, wrap(Math.PI - x1)]) {
    const c = Math.cos(x0), z0 = Math.abs(c) < 1e-6 ? 0 : Math.atan2(d[0] / c, -d[1] / c);
    const T = mul(tr(mul(rz(z0), rx(x0))), R1), y0 = Math.atan2(T[2], T[0]);
    const x = nearRange(x0, l.x), y = nearRange(y0, l.y), z = nearRange(z0, l.z);
    const past = pastLimits([x, y, z], l);
    if (!best || past < best.past - 1e-9) best = { x, y, z, past };
  }
  const b = best!;
  if (b.past === 0) return L;
  return mul(mul(rz(cl(b.z, l.z)), mul(rx(cl(b.x, l.x)), ry(cl(b.y, l.y)))), tr(S0));
}

/** the pose with each listed bone's whole turn brought within its limits (its own turn takes the change); with the
 *  skeleton's rest joints, the shoulders and hips by swing and twist */
export function clampPose(p: PoseData, limits: Limits | null | undefined, bones: readonly Bone[] = BONES, rest?: ArrayLike<number>): PoseData {
  if (!limits) return p;
  const c = controlTurns(p.v).turns, turns = poseTurns(p);
  let t = p.t;
  const deg = (x: number) => (x * 180) / Math.PI;
  for (const n of bones) {
    const l = limits[n];
    if (!l) continue;
    const b = B[n], whole = turns[b];
    let k: V3;
    const child = BALL[n];
    if (child && rest) {
      const L = turnOfAngles(whole), K = clampBall(L, sub(at(rest, B[child]), at(rest, b)), l);
      // (its angles read where its sliders' ranges are: within, kept so; past, the clamped turn's)
      const read = (u: V3): V3 => [nearRange(wrap(u[0]), l.x), nearRange(wrap(u[1]), l.y), nearRange(wrap(u[2]), l.z)];
      if (K === L) {
        k = read(whole);
        if (k.every((x, i) => Math.abs(x - whole[i]) < 1e-9)) continue;
      } else k = read(eulerOf(K));
    } else {
      const near = nearerAngles(whole, l);
      k = clampTurn(near, l);
      if (k[0] === whole[0] && k[1] === whole[1] && k[2] === whole[2]) continue;
    }
    if (t === p.t) t = { ...p.t };
    t[n] = [deg(k[0] - c[b][0]), deg(k[1] - c[b][1]), deg(k[2] - c[b][2])];
  }
  return t === p.t ? p : { ...p, t };
}

/** where a limb's end, middle and top joints stand in a pose */
export function limbJoints(p: PoseData, rest: ArrayLike<number>, limb: Limb, m = poseMatrices(rest, p)): { top: V3; mid: V3; end: V3 } {
  const [a, b] = LIMB_BONES[limb];
  return { top: jointOf(m, rest, B[a]), mid: jointOf(m, rest, B[b]), end: jointOf(m, rest, B[limb]) };
}

/** the goal that holds a limb where the pose has it (FK to IK with matching): its end, a pole out from its middle
 *  joint (20 cm past it, off the line from top to end), its end's turn */
export function goalOf(p: PoseData, rest: ArrayLike<number>, limb: Limb): IkGoal {
  const m = poseMatrices(rest, p), j = limbJoints(p, rest, limb, m);
  const u = unit(sub(j.end, j.top)), off = sub(sub(j.mid, j.top), sc(u, dot(sub(j.mid, j.top), u)));
  // (a limb near straight, or bent past straight the wrong way (a street rest's knee a little back), bends its own way)
  const bent = len(off) > 0.005 && dot(cross(sub(j.mid, j.top), sub(j.end, j.mid)), hingeOf(m, limb)) > 0;
  const out = bent ? unit(off) : bendSide(m, limb, u);
  // (a limb's length out: near, a goal moved past it would put the pole behind the limb and turn the bend round)
  const reach = len(sub(j.mid, j.top)) + len(sub(j.end, j.mid));
  return { on: true, at: j.end, pole: add(j.mid, sc(out, reach)), turn: rotOf(m, B[limb]), weight: 1 };
}

/** the limb's hinge as its top bone is turned now (an elbow bends about its −X, a knee about its +X) */
function hingeOf(m: ArrayLike<number>, limb: Limb): V3 {
  return app(rotOf(m, B[LIMB_BONES[limb][0]]), limb.startsWith('hand') ? [-1, 0, 0] : [1, 0, 0]);
}
/** the side a limb's middle joint goes when it bends its own way about its hinge (square to `u`, top to end) */
function bendSide(m: ArrayLike<number>, limb: Limb, u: V3): V3 {
  const s = cross(u, hingeOf(m, limb));
  return len(s) > 1e-6 ? unit(s) : limb.startsWith('hand') ? unit([0, -0.6, -1]) : [0, 0, 1];
}

/**
 * the pose with a limb solved so its end's joint stands at `goal.at` as nearly as its bones and limits reach: the
 * middle joint in the plane of the pole, the end turned as `goal.turn` (or kept as it was in the world)
 */
export function solveLimb(p: PoseData, rest: ArrayLike<number>, limb: Limb, goal: IkGoal, limits?: Limits | null): PoseData {
  const [an, bn] = LIMB_BONES[limb], a = B[an], b = B[bn], e = B[limb], arm = limb.startsWith('hand');
  const m = poseMatrices(rest, p);
  const S = jointOf(m, rest, a), M0 = jointOf(m, rest, b), E0 = jointOf(m, rest, e);
  const w = goal.weight ?? 1;
  const target = lerp3(E0, goal.at, w);
  const la = len(sub(at(rest, b), at(rest, a))), lb = len(sub(at(rest, e), at(rest, b)));
  let to = sub(target, S);
  if (len(to) < 1e-5) to = sub(E0, S);
  const d = Math.max(Math.abs(la - lb) + 1e-4, Math.min(len(to), la + lb - 1e-4)), u = unit(to);
  // the bend's side: toward the pole, else where the middle joint is, else the limb's own way (elbow back, knee on)
  // (no pole: the way the limb bends now, or its own way when near straight)
  const u0 = unit(sub(E0, S)), off0 = sub(sub(M0, S), sc(u0, dot(sub(M0, S), u0)));
  const bentNow = len(off0) > 0.005 && dot(cross(sub(M0, S), sub(E0, M0)), hingeOf(m, limb)) > 0;
  let side = goal.pole ? (() => { const q = lerp3(add(M0, bentNow ? unit(off0) : bendSide(m, limb, u)), goal.pole, w); return sub(sub(q, S), sc(u, dot(sub(q, S), u))); })()
    : bentNow ? sub(off0, sc(u, dot(off0, u))) : bendSide(m, limb, u);
  if (len(side) < 1e-4) side = bendSide(m, limb, u);
  if (len(side) < 1e-6) side = cross(u, [1, 0, 0]);
  const n = unit(side), ca = (la * la + d * d - lb * lb) / (2 * la * d), sa = Math.sqrt(Math.max(0, 1 - ca * ca));
  const Mj = add(S, sc(add(sc(u, ca), sc(n, sa)), la)), T = add(S, sc(u, d));
  const tu = unit(sub(Mj, S)), tf = unit(sub(T, Mj));
  // the hinge: X at rest (an elbow bends about −X, a knee about +X); in the pose, square to both bones
  let hinge = cross(tu, tf);
  hinge = len(hinge) > 1e-6 ? unit(hinge) : unit(sc(cross(u, n), -1));
  const x: V3 = arm ? [-1, 0, 0] : [1, 0, 0];
  const ru = unit(sub(at(rest, b), at(rest, a))), rf = unit(sub(at(rest, e), at(rest, b)));
  const Wa = mul(frame(tu, hinge), tr(frame(ru, x)));
  const Wb = mul(frame(tf, hinge), tr(frame(rf, x)));
  const Wend = goal.turn && w >= 1 ? goal.turn : goal.turn ? slerpM(rotOf(m, e), goal.turn, w) : rotOf(m, e);
  let out = setBoneWorld(p, m, a, Wa);
  out = setBoneWorld(out, poseMatrices(rest, out), b, Wb);
  out = setBoneWorld(out, poseMatrices(rest, out), e, Wend);
  if (!limits) return out;
  out = clampPose(out, limits, [an, bn, limb], rest);
  // (the limits may hold the limb short of its goal: a few sweeps of coordinate descent, each turn within its limits,
  // the middle bone then the top, the end's turn kept)
  let was = Infinity;
  for (let it = 0; it < 8; it++) {
    // (done when within 2 mm, or when a sweep gains less than half a millimetre: the limits hold it there)
    const err = len(sub(jointOf(poseMatrices(rest, out), rest, e), target));
    if (err < 0.002 || was - err < 0.0005) break;
    was = err;
    for (const [n2, bb] of [[bn, b], [an, a]] as const) {
      const mm = poseMatrices(rest, out), J = jointOf(mm, rest, bb), En = jointOf(mm, rest, e);
      if (len(sub(En, J)) < 1e-5 || len(sub(target, J)) < 1e-5) continue;
      out = setBoneWorld(out, mm, bb, mul(arc(unit(sub(En, J)), unit(sub(target, J))), rotOf(mm, bb)));
      out = clampPose(out, limits, [n2], rest);
    }
    out = setBoneWorld(out, poseMatrices(rest, out), e, Wend);
    out = clampPose(out, limits, [limb], rest);
  }
  return out;
}

/** the ankle's height over the sole at rest (the foot's joint's height in the rest: the street rest stands on y 0) */
export const ankleHeight = (rest: ArrayLike<number>, foot: 'footL' | 'footR') => rest[B[foot] * 3 + 1];

/**
 * a foot planted: the leg solved so the ankle stands over `ground` (a point on the ground, the body's space) by its
 * rest height along the ground's `normal`, the sole turned onto the ground with the foot's heading kept
 */
export function plantFoot(p: PoseData, rest: ArrayLike<number>, foot: 'footL' | 'footR', ground: V3, normal: V3 = [0, 1, 0], o: { pole?: V3; weight?: number; limits?: Limits | null } = {}): PoseData {
  const nn = unit(normal), ankle = add(ground, sc(nn, ankleHeight(rest, foot)));
  const m = poseMatrices(rest, p), W = rotOf(m, B[foot]);
  // the heading: the rest foot's forward (+Z) as the foot now points, laid on the ground
  let fwd = app(W, [0, 0, 1]);
  fwd = sub(fwd, sc(nn, dot(fwd, nn)));
  if (len(fwd) < 1e-6) fwd = sub([0, 0, 1], sc(nn, nn[2]));
  const turn = mul(frame(nn, fwd), tr(frame([0, 1, 0], [0, 0, 1])));
  return solveLimb(p, rest, foot, { on: true, at: ankle, pole: o.pole, turn, weight: o.weight ?? 1 }, o.limits);
}

/** a hand to a prop: the wrist to `wrist`, the hand turned as `turn` (world; none: as it is) */
export function handTo(p: PoseData, rest: ArrayLike<number>, hand: 'handL' | 'handR', wrist: V3, o: { turn?: M3; pole?: V3; weight?: number; limits?: Limits | null } = {}): PoseData {
  return solveLimb(p, rest, hand, { on: true, at: wrist, turn: o.turn, pole: o.pole, weight: o.weight ?? 1 }, o.limits);
}

/**
 * the spine bent so its end (the head's joint, or the neck's: the chest's top) comes toward `target`: cyclic
 * coordinate descent, end bone first, each turn kept within its limits; `iterations` sweeps
 */
export function solveSpine(p: PoseData, rest: ArrayLike<number>, goal: SpineGoal, limits?: Limits | null, iterations = 10): PoseData {
  const chain: Bone[] = goal.end === 'head' ? ['neck', 'chest', 'spine'] : ['chest', 'spine'];
  const endBone = goal.end === 'head' ? B.head : B.neck;
  const w = goal.weight ?? 1;
  let out = p;
  const start = jointOf(poseMatrices(rest, p), rest, endBone), target = lerp3(start, goal.at, w);
  for (let it = 0; it < iterations; it++) {
    for (const n of chain) {
      const m = poseMatrices(rest, out), J = jointOf(m, rest, B[n]), E = jointOf(m, rest, endBone);
      const a = sub(E, J), c = sub(target, J);
      if (len(a) < 1e-5 || len(c) < 1e-5) continue;
      const R = arc(unit(a), unit(c));
      // (a third of the way a step, so the turn spreads along the chain instead of the first bone taking it all)
      out = setBoneWorld(out, m, B[n], mul(slerpM([1, 0, 0, 0, 1, 0, 0, 0, 1], R, 1 / 3), rotOf(m, B[n])));
      out = clampPose(out, limits, [n], rest);
    }
    const E = jointOf(poseMatrices(rest, out), rest, endBone);
    if (len(sub(E, target)) < 5e-4) break;
  }
  return out;
}

/** the shortest turn that takes unit `u` to unit `v` */
function arc(u: V3, v: V3): M3 {
  const c = cross(u, v), s = len(c), d = dot(u, v);
  if (s < 1e-9) return d > 0 ? [1, 0, 0, 0, 1, 0, 0, 0, 1] : axisAngle(unit(Math.abs(u[0]) < 0.9 ? cross(u, [1, 0, 0]) : cross(u, [0, 1, 0])), Math.PI);
  return axisAngle(sc(c, 1 / s), Math.atan2(s, d));
}
function axisAngle(k: V3, a: number): M3 {
  const c = Math.cos(a), s = Math.sin(a), t = 1 - c, [x, y, z] = k;
  return [t * x * x + c, t * x * y - s * z, t * x * z + s * y, t * x * y + s * z, t * y * y + c, t * y * z - s * x, t * x * z - s * y, t * y * z + s * x, t * z * z + c];
}

// ---- turns as quaternions (x y z w), for blending
export type Q = [number, number, number, number];
export function matQ(m: M3): Q {
  const tr0 = m[0] + m[4] + m[8];
  let q: Q;
  if (tr0 > 0) { const s = Math.sqrt(tr0 + 1) * 2; q = [(m[7] - m[5]) / s, (m[2] - m[6]) / s, (m[3] - m[1]) / s, 0.25 * s]; }
  else if (m[0] > m[4] && m[0] > m[8]) { const s = Math.sqrt(1 + m[0] - m[4] - m[8]) * 2; q = [0.25 * s, (m[1] + m[3]) / s, (m[2] + m[6]) / s, (m[7] - m[5]) / s]; }
  else if (m[4] > m[8]) { const s = Math.sqrt(1 + m[4] - m[0] - m[8]) * 2; q = [(m[1] + m[3]) / s, 0.25 * s, (m[5] + m[7]) / s, (m[2] - m[6]) / s]; }
  else { const s = Math.sqrt(1 + m[8] - m[0] - m[4]) * 2; q = [(m[2] + m[6]) / s, (m[5] + m[7]) / s, 0.25 * s, (m[3] - m[1]) / s]; }
  const l = Math.hypot(...q);
  return [q[0] / l, q[1] / l, q[2] / l, q[3] / l];
}
export function qMat(q: Q): M3 {
  const [x, y, z, w] = q;
  return [1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w), 2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w), 2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)];
}
export function slerp(a: Q, b: Q, t: number): Q {
  let d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];
  const s = d < 0 ? -1 : 1;
  d *= s;
  if (d > 0.9995) {
    const q: Q = [a[0] + (s * b[0] - a[0]) * t, a[1] + (s * b[1] - a[1]) * t, a[2] + (s * b[2] - a[2]) * t, a[3] + (s * b[3] - a[3]) * t];
    const l = Math.hypot(...q);
    return [q[0] / l, q[1] / l, q[2] / l, q[3] / l];
  }
  const th = Math.acos(d), k0 = Math.sin((1 - t) * th) / Math.sin(th), k1 = (s * Math.sin(t * th)) / Math.sin(th);
  return [a[0] * k0 + b[0] * k1, a[1] * k0 + b[1] * k1, a[2] * k0 + b[2] * k1, a[3] * k0 + b[3] * k1];
}
export const slerpM = (a: M3, b: M3, t: number): M3 => qMat(slerp(matQ(a), matQ(b), t));

/** a turn about X, Y, Z (radians, applied Z·Y·X as Clay's) as a quaternion */
export function eulerQ(t: V3): Q {
  const [cx, sx, cy, sy, cz, sz] = [Math.cos(t[0] / 2), Math.sin(t[0] / 2), Math.cos(t[1] / 2), Math.sin(t[1] / 2), Math.cos(t[2] / 2), Math.sin(t[2] / 2)];
  // q = qz · qy · qx
  return [sx * cy * cz - cx * sy * sz, cx * sy * cz + sx * cy * sz, cx * cy * sz - sx * sy * cz, cx * cy * cz + sx * sy * sz];
}

/** a turn's angles about X, Y, Z (radians) */
export const qEuler = (q: Q): V3 => eulerOf(qMat(q));

/**
 * the street pose's matrices on the body's own 48 joints (the 18 bones and the 30 finger bones, 3 × 4 by rows each,
 * street rest to pose): Clay's posePerson with the pose's fingers, the hips where the pose puts them
 */
export function streetMatrices(rest48: ArrayLike<number>, p: PoseData, out = new Float32Array(48 * 12)): Float32Array {
  const { m } = posePerson(rest48, { turns: poseTurns(p), fingers: poseFingers(p) });
  out.set(m.subarray(0, Math.min(m.length, out.length)));
  const h = at(rest48, B.hips);
  const nb = Math.min(48, m.length / 12);
  for (let b = 0; b < nb; b++) for (let r = 0; r < 3; r++) out[b * 12 + r * 4 + 3] += h[r] + p.at[r];
  return out;
}

export { rad, PARENT };
