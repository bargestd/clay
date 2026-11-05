// A driver's seated pose, made again for one car (Kobina, 21 Oct 2026: "I also want tools to re-pose the driver and
// their arms"): the pose tools/npc/cabin.py makes for every car (pose(): reclined, thighs forward, shins down to the
// pedals, the head level, the arms solved to hold the wheel at ten and two), here with a car's own numbers: how far the
// seat reclines, where the wheel is (its middle from the hips' joint, in the person's frame: X their left, Y up, Z
// forward) and where on the rim the hands hold. The same arithmetic, so a car left as it is gets the packer's pose.
// Cost: a few hundred operations a skeleton, when a car's driver is posed (at load, and as the editor's sliders move).

/** the rig's bones (tools/npc/people/rig.py BONES): their parents, and the ones posed here */
const PARENT = [-1, 0, 1, 2, 3, 2, 5, 6, 2, 8, 9, 0, 11, 12, 0, 14, 15, 10];
const B = { hips: 0, spine: 1, chest: 2, neck: 3, head: 4, upperArmL: 5, forearmL: 6, handL: 7, upperArmR: 8, forearmR: 9, handR: 10, thighL: 11, shinL: 12, footL: 13, thighR: 14, shinR: 15, footR: 16, prop: 17 };
export const N_BONE = 18;

/** what a pose is made from (vehicles.json driver.params, as cabin.py has them): the recline (degrees back from upright),
 *  the wheel's middle (person's frame, m), its radius, how far its face leans back (degrees), where the hands hold the
 *  rim (degrees from its top) */
export interface PoseParams { recline: number; wheel: [number, number, number]; wheelR: number; tilt: number; grip: number;
  /** the wheel turned this far (radians, clockwise as the driver sees it: a turn to the right), the hands with it */
  turn?: number }

type M3 = number[]; // 3 x 3, by rows
type V3 = [number, number, number];
const mul = (a: M3, b: M3): M3 => {
  const o = new Array(9).fill(0);
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) for (let k = 0; k < 3; k++) o[i * 3 + j] += a[i * 3 + k] * b[k * 3 + j];
  return o;
};
const app = (a: M3, v: V3): V3 => [a[0] * v[0] + a[1] * v[1] + a[2] * v[2], a[3] * v[0] + a[4] * v[1] + a[5] * v[2], a[6] * v[0] + a[7] * v[1] + a[8] * v[2]];
const tr = (a: M3): M3 => [a[0], a[3], a[6], a[1], a[4], a[7], a[2], a[5], a[8]];
const eye = (): M3 => [1, 0, 0, 0, 1, 0, 0, 0, 1];
const rx = (a: number): M3 => { const c = Math.cos(a), s = Math.sin(a); return [1, 0, 0, 0, c, -s, 0, s, c]; };
const rz = (a: number): M3 => { const c = Math.cos(a), s = Math.sin(a); return [c, -s, 0, s, c, 0, 0, 0, 1]; };
const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const sc = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len = (a: V3) => Math.sqrt(dot(a, a));
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: V3): V3 => sc(a, 1 / len(a));
const rad = (d: number) => (d * Math.PI) / 180;

/** a frame whose columns are `a`, `b` made square to it, and their cross (cabin.py _frame) */
function frame(a0: V3, b0: V3): M3 {
  const a = unit(a0), b = unit(sub(b0, sc(a, dot(b0, a)))), c = cross(a, b);
  return [a[0], b[0], c[0], a[1], b[1], c[1], a[2], b[2], c[2]];
}

/** the pose on a skeleton whose rest joints are `rest` (eighteen, x y z): its skinning matrices (eighteen 3 x 4 by
 *  rows, the hips' joint at the origin) and the posed head joint */
export function driverPose(rest: ArrayLike<number>, p: PoseParams): { m: Float32Array; head: V3 } {
  const h: V3[] = Array.from({ length: N_BONE }, (_, b) => [rest[b * 3], rest[b * 3 + 1], rest[b * 3 + 2]]);
  const recl = rad(-p.recline);
  const L: M3[] = Array.from({ length: N_BONE }, eye);
  L[B.hips] = rx(recl);
  L[B.spine] = rx(rad(2));
  L[B.chest] = rx(rad(4));
  // the head level again: what the torso leans back, the neck and head bring forward
  const back = -(recl + rad(6));
  L[B.neck] = rx(back * 0.5);
  L[B.head] = rx(back * 0.5);
  for (const [s, out] of [['L', 1], ['R', -1]] as const) {
    L[B[`thigh${s}`]] = mul(rz(out * rad(6)), rx(rad(-95) - recl));
    L[B[`shin${s}`]] = rx(rad(55));
    L[B[`foot${s}`]] = rx(rad(20));
  }
  const W: M3[] = Array.from({ length: N_BONE }, eye), P: V3[] = Array.from({ length: N_BONE }, () => [0, 0, 0] as V3);
  for (let b = 0; b < N_BONE; b++) {
    const q = PARENT[b];
    if (q < 0) { W[b] = L[b]; P[b] = [...h[b]]; } else { W[b] = mul(W[q], L[b]); P[b] = add(P[q], app(W[q], sub(h[b], h[q]))); }
  }
  const origin: V3 = [...P[B.hips]];
  // the grips: ten and two on the rim, its up and its side
  const tilt = rad(p.tilt), up: V3 = [0, Math.cos(tilt), Math.sin(tilt)], side: V3 = [1, 0, 0], a = rad(p.grip), t = p.turn ?? 0;
  const C = p.wheel as V3;
  // (turned clockwise as the driver sees it, both hands go round towards their right: X is their left)
  const rim = (b: number) => add(C, sc(add(sc(side, Math.sin(b)), sc(up, Math.cos(b))), p.wheelR));
  const grips: V3[] = [rim(a - t), rim(-a - t)];
  // the arms: from where the shoulders now are to the grips, the elbows out and down
  for (const [s, k, out] of [['L', 0, 1], ['R', 1, -1]] as const) {
    const ua = B[`upperArm${s}`], fa = B[`forearm${s}`], ha = B[`hand${s}`];
    const S = P[ua], la = len(sub(h[fa], h[ua])), lb = len(sub(h[ha], h[fa]));
    const G = add(grips[k], origin);
    // (the wrist short of the grip by the palm's reach, along the way the forearm comes in)
    let T = sub(G, sc(unit(sub(G, S)), 0.075));
    const d = Math.min(len(sub(T, S)), la + lb - 1e-3);
    const u = unit(sub(T, S));
    const pole: V3 = [0.55 * out, -1.0, -0.15];
    const n = unit(sub(pole, sc(u, dot(pole, u))));
    const ca = (la * la + d * d - lb * lb) / (2 * la * d);
    const E = add(S, sc(add(sc(u, ca), sc(n, Math.sqrt(Math.max(0, 1 - ca * ca)))), la));
    T = add(S, sc(u, d));
    const tu = sc(sub(E, S), 1 / la), tf = unit(sub(T, E));
    let sd = cross(tu, tf);
    sd = len(sd) > 1e-6 ? unit(sd) : [-1, 0, 0];
    const ru = sc(sub(h[fa], h[ua]), 1 / la), rf = sc(sub(h[ha], h[fa]), 1 / lb), x: V3 = [-1, 0, 0];
    W[ua] = mul(frame(tu, sd), tr(frame(ru, x)));
    W[fa] = mul(frame(tf, sd), tr(frame(rf, x)));
    W[ha] = W[fa];
    P[fa] = E;
    P[ha] = T;
  }
  W[B.prop] = W[B.handR];
  P[B.prop] = P[B.handR];
  const m = new Float32Array(N_BONE * 12);
  for (let b = 0; b < N_BONE; b++) {
    const t = sub(sub(P[b], app(W[b], h[b])), origin);
    for (let r = 0; r < 3; r++) m.set([W[b][r * 3], W[b][r * 3 + 1], W[b][r * 3 + 2], t[r]], b * 12 + r * 4);
  }
  return { m, head: sub(P[B.head], origin) };
}
