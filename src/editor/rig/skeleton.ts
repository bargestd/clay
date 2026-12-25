// The People window's skeleton (Kobina, 18 Nov 2026: "let's build a character rigging and posing tools for the full
// character editing modal ... add the modes for rigging, posing, and animations preview"): the people's rig as the
// window's Rig, Pose and Animations modes need it, on top of the game's own posing (src/npc/pose.ts: the same bones,
// turns and controls the car editor's Driver uses). Here: the bones' names as the window says them, where each bone's
// drawn end is, a pose as data (the controls' values, each bone's own turn on top, where the hips stand), its skinning
// matrices, a clip's frame read back from the clips' texture as the shader reads it, a frame made into a pose, an arm or
// a leg solved to reach a point, and a pose mirrored. Editor only: nothing here runs in the game.
import { DataUtils, type DataTexture } from 'three';
import { ANIM_BAND } from '../../npc/clips';
import { B, BONES, CONTROL, N_BONE, PARENT, add, app, applyControls, axisTurn, cross, dot, len, mul, noTurns, posePerson, rad, sc, sub, tr, unit,
  type Bone, type M3, type Turns, type V3 } from '../../npc/pose';

/** the bones drawn and picked (the prop's is the right hand's: not one of the body's) */
export const SHOWN: readonly number[] = BONES.map((_, i) => i).filter((i) => i !== B.prop);

const NAMES: Record<Bone, string> = {
  hips: 'Hips', spine: 'Lower back', chest: 'Chest', neck: 'Neck', head: 'Head',
  upperArmL: 'Left upper arm', forearmL: 'Left forearm', handL: 'Left hand', upperArmR: 'Right upper arm', forearmR: 'Right forearm', handR: 'Right hand',
  thighL: 'Left thigh', shinL: 'Left shin', footL: 'Left foot', thighR: 'Right thigh', shinR: 'Right shin', footR: 'Right foot', prop: 'Prop',
};
export const boneTitle = (b: number): string => NAMES[BONES[b]] ?? BONES[b];

/** what a bone's three turns do, as its sliders say them (about X, Y, Z of the body: its left, up, forward) */
export function turnLabels(b: number): [string, string, string] {
  const n = BONES[b];
  if (n.startsWith('upperArm')) return ['Forward and back', 'Twist', 'Out and in'];
  if (n.startsWith('forearm')) return ['Bend', 'Twist', 'Aside'];
  if (n.startsWith('hand')) return ['Aside', 'Twist', 'Bend'];
  if (n.startsWith('thigh')) return ['Forward and back', 'Twist', 'Out and in'];
  if (n.startsWith('shin')) return ['Bend', 'Twist', 'Aside'];
  if (n.startsWith('foot')) return ['Point', 'Turn out', 'Tilt'];
  if (n === 'head' || n === 'neck') return ['Nod', 'Turn', 'Tilt'];
  return ['Lean forward', 'Twist', 'Lean aside'];
}

/** the other side's bone (itself for one in the middle) */
export function mirrorBone(b: number): number {
  const n = BONES[b];
  if (n.endsWith('L')) return B[`${n.slice(0, -1)}R` as Bone];
  if (n.endsWith('R') && n !== 'prop') return B[`${n.slice(0, -1)}L` as Bone];
  return b;
}

/** a bone's children among the drawn ones */
export const childrenOf = (b: number): number[] => SHOWN.filter((c) => PARENT[c] === b);

const at = (rest: ArrayLike<number>, b: number): V3 => [rest[b * 3], rest[b * 3 + 1], rest[b * 3 + 2]];

/** each bone's drawn end in the rest pose: the next joint down its chain, or for a last bone a point a little on (the
 *  crown, the knuckles, the toes) */
export function restTails(rest: ArrayLike<number>): V3[] {
  const next: Partial<Record<Bone, Bone>> = { hips: 'spine', spine: 'chest', chest: 'neck', neck: 'head', upperArmL: 'forearmL', forearmL: 'handL', upperArmR: 'forearmR',
    forearmR: 'handR', thighL: 'shinL', shinL: 'footL', thighR: 'shinR', shinR: 'footR' };
  return BONES.map((n, b) => {
    const to = next[n];
    if (to) return at(rest, B[to]);
    const p = at(rest, b);
    if (n === 'head') return add(p, [0, 0.19, 0.01]);
    if (n.startsWith('hand')) return add(p, sc(unit(sub(p, at(rest, PARENT[b]))), 0.1));
    if (n.startsWith('foot')) return [p[0], Math.min(p[1], 0.012), p[2] + 0.17];
    return p;
  });
}

// ---- a pose, as the window keeps it

/** a pose: the controls' values by key (src/npc/pose.ts CONTROLS: missing, as it came), each bone's own turn on top of
 *  them (degrees about X, Y, Z, by the bone's name: the gizmo's and the bone's sliders'), and how far the hips stand
 *  from where they do at rest (m) */
export interface PoseData { v: Record<string, number>; t: Record<string, V3>; at: V3 }
export const restPose = (): PoseData => ({ v: {}, t: {}, at: [0, 0, 0] });
export const isRest = (p: PoseData): boolean => !Object.keys(p.v).length && !Object.keys(p.t).length && !p.at.some((x) => x !== 0);

/** a pose read from what was saved (anything missing or wrong: as at rest) */
export function readPose(x: unknown): PoseData {
  const o = (x && typeof x === 'object' ? x : {}) as Record<string, unknown>, out = restPose();
  if (o.v && typeof o.v === 'object') for (const [k, v] of Object.entries(o.v as object)) if (CONTROL[k] && typeof v === 'number' && Number.isFinite(v)) out.v[k] = v;
  if (o.t && typeof o.t === 'object') {
    for (const [k, v] of Object.entries(o.t as object)) {
      if (k in B && Array.isArray(v) && v.length === 3 && v.every((n) => typeof n === 'number' && Number.isFinite(n))) out.t[k] = [v[0], v[1], v[2]];
    }
  }
  if (Array.isArray(o.at) && o.at.length === 3 && o.at.every((n) => typeof n === 'number' && Number.isFinite(n))) out.at = [o.at[0], o.at[1], o.at[2]];
  return out;
}

const round = (x: number, k = 100) => Math.round(x * k) / k;
/** a pose tidied for keeping: turns to a hundredth of a degree, nothing that is as at rest */
export function tidyPose(p: PoseData): PoseData {
  const out = restPose();
  for (const [k, v] of Object.entries(p.v)) { const c = CONTROL[k]; if (c && Math.abs(v - c.def) > 1e-6) out.v[k] = round(v, 1000); }
  for (const [k, v] of Object.entries(p.t)) { const r: V3 = [round(v[0]), round(v[1]), round(v[2])]; if (r.some((x) => x !== 0)) out.t[k] = r; }
  out.at = [round(p.at[0], 1e4), round(p.at[1], 1e4), round(p.at[2], 1e4)];
  return out;
}

/** what the controls alone turn each bone by (radians), and the fingers */
export const controlTurns = (v: Readonly<Record<string, number>>) => applyControls(turnOnly(v), noTurns());
/** (a pose here turns bones: the sizes and lengths among the controls are the car editor's driver's, not a pose's) */
function turnOnly(v: Readonly<Record<string, number>>): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [k, x] of Object.entries(v)) { const c = CONTROL[k]; if (c && (c.kind === 'turn' || c.kind === 'curl' || c.kind === 'spread')) out[k] = x; }
  return out;
}

/** every bone's whole turn in a pose (radians): its controls' and its own */
export function poseTurns(p: PoseData): Turns {
  const turns = noTurns();
  for (const [k, v] of Object.entries(p.t)) { const i = B[k as Bone]; if (i !== undefined) turns[i] = [rad(v[0]), rad(v[1]), rad(v[2])]; }
  return applyControls(turnOnly(p.v), turns).turns;
}

/** a pose's skinning matrices on a skeleton whose rest joints are `rest` (eighteen, x y z): 3 x 4 by rows a bone, in
 *  the body's own space (standing where it stands at rest, the hips moved by the pose's `at`) */
export function poseMatrices(rest: ArrayLike<number>, p: PoseData, out = new Float32Array(N_BONE * 12)): Float32Array {
  const rest18 = rest.length > N_BONE * 3 ? Array.prototype.slice.call(rest, 0, N_BONE * 3) as number[] : rest;
  const { m } = posePerson(rest18, { turns: poseTurns(p) });
  out.set(m.subarray(0, N_BONE * 12));
  // (posePerson stands the hips' joint at the origin: back where it is at rest, and moved)
  const h = at(rest, B.hips);
  for (let b = 0; b < N_BONE; b++) for (let r = 0; r < 3; r++) out[b * 12 + r * 4 + 3] += h[r] + p.at[r];
  return out;
}

/** a pose's finger turns (the Sketchfab people's hands: src/npc/pose.ts fingerSkins makes their matrices) */
export const poseFingers = (p: PoseData) => controlTurns(p.v).fingers;

// ---- matrices read

/** bone `b`'s turn in `m` (3 x 3 by rows) */
export const rotOf = (m: ArrayLike<number>, b: number): M3 => { const o = b * 12; return [m[o], m[o + 1], m[o + 2], m[o + 4], m[o + 5], m[o + 6], m[o + 8], m[o + 9], m[o + 10]]; };
/** where `m` puts the rest point `p` of bone `b` */
export function moved(m: ArrayLike<number>, b: number, p: V3): V3 {
  const o = b * 12;
  return [m[o] * p[0] + m[o + 1] * p[1] + m[o + 2] * p[2] + m[o + 3], m[o + 4] * p[0] + m[o + 5] * p[1] + m[o + 6] * p[2] + m[o + 7],
    m[o + 8] * p[0] + m[o + 9] * p[1] + m[o + 10] * p[2] + m[o + 11]];
}
/** where bone `b`'s joint is in `m` */
export const jointOf = (m: ArrayLike<number>, rest: ArrayLike<number>, b: number): V3 => moved(m, b, at(rest, b));

/** a turn (3 x 3 by rows, Rz Ry Rx as the rig's turns are applied) as its angles about X, Y, Z (radians) */
export function eulerOf(m: M3): V3 {
  const sy = -m[6];
  if (Math.abs(sy) > 0.99999) return [0, Math.asin(Math.max(-1, Math.min(1, sy))), Math.atan2(-m[1], m[4])];
  return [Math.atan2(m[7], m[8]), Math.asin(sy), Math.atan2(m[3], m[0])];
}

/** an angle brought within half a turn of `near` (so a slider does not jump from 179 to -179 as a gizmo goes round) */
const nearTo = (a: number, near: number) => a + Math.round((near - a) / (2 * Math.PI)) * 2 * Math.PI;

/** the pose with bone `b` turned as `W` (its whole turn in the body's space), the bones above it as they are in `m`:
 *  its own turn becomes what is left over its controls' */
export function setBoneWorld(p: PoseData, m: ArrayLike<number>, b: number, W: M3): PoseData {
  const q = PARENT[b];
  const L = q < 0 ? W : mul(tr(rotOf(m, q)), W);
  const was = poseTurns(p)[b], e = eulerOf(L), c = controlTurns(p.v).turns[b];
  const deg = (x: number) => (x * 180) / Math.PI;
  const t: V3 = [deg(nearTo(e[0], was[0]) - c[0]), deg(nearTo(e[1], was[1]) - c[1]), deg(nearTo(e[2], was[2]) - c[2])];
  return { ...p, t: { ...p.t, [BONES[b]]: t } };
}

/** the shortest turn that takes the unit way `u` to `v` */
function arc(u: V3, v: V3): M3 {
  const c = cross(u, v), s = len(c), d = dot(u, v);
  if (s < 1e-8) {
    if (d > 0) return [1, 0, 0, 0, 1, 0, 0, 0, 1];
    const p = Math.abs(u[0]) < 0.9 ? cross(u, [1, 0, 0]) : cross(u, [0, 1, 0]);
    return axisTurn(unit(p), Math.PI);
  }
  return axisTurn(sc(c, 1 / s), Math.atan2(s, d));
}

/** the limbs that reach: an end bone to the two bones that carry it there */
export const LIMB: Partial<Record<Bone, [Bone, Bone]>> = { handL: ['upperArmL', 'forearmL'], handR: ['upperArmR', 'forearmR'], footL: ['thighL', 'shinL'], footR: ['thighR', 'shinR'] };

/** the pose with the limb ending in bone `end` (a hand or a foot) solved so its joint stands at `target` (the body's
 *  space), as nearly as its two bones reach: the elbow or knee stays on the side it is on, the hand or foot keeps the
 *  way it faces */
export function reachTo(p: PoseData, rest: ArrayLike<number>, end: number, target: V3): PoseData {
  const pair = LIMB[BONES[end]];
  if (!pair) return p;
  const a = B[pair[0]], b = B[pair[1]];
  const m = poseMatrices(rest, p);
  const S = jointOf(m, rest, a), E0 = jointOf(m, rest, b), T0 = jointOf(m, rest, end);
  const la = len(sub(at(rest, b), at(rest, a))), lb = len(sub(at(rest, end), at(rest, b)));
  let to = sub(target, S);
  if (len(to) < 1e-5) to = sub(T0, S);
  const d = Math.max(Math.abs(la - lb) + 1e-3, Math.min(len(to), la + lb - 1e-3)), u = unit(to);
  // (the bend's side: where the middle joint is now, off the line from the top to the target; a straight limb bends
  // the way its kind does: an elbow back and down, a knee forward)
  let pole = sub(sub(E0, S), sc(u, dot(sub(E0, S), u)));
  if (len(pole) < 1e-3) { const want: V3 = BONES[end].startsWith('hand') ? [0, -0.6, -1] : [0, 0, 1]; pole = sub(want, sc(u, dot(want, u))); }
  if (len(pole) < 1e-6) pole = cross(u, [1, 0, 0]);
  const n = unit(pole), ca = (la * la + d * d - lb * lb) / (2 * la * d);
  const E = add(S, sc(add(sc(u, ca), sc(n, Math.sqrt(Math.max(0, 1 - ca * ca)))), la)), T = add(S, sc(u, d));
  const Ra = arc(unit(sub(E0, S)), unit(sub(E, S)));
  const Wa = mul(Ra, rotOf(m, a));
  const Rb = arc(app(Ra, unit(sub(T0, E0))), unit(sub(T, E)));
  const Wb = mul(Rb, mul(Ra, rotOf(m, b)));
  const Wend = rotOf(m, end);
  // (each written against the bone above it as it now is)
  let out = setBoneWorld(p, m, a, Wa);
  const m1 = poseMatrices(rest, out);
  out = setBoneWorld(out, m1, b, Wb);
  const m2 = poseMatrices(rest, out);
  return setBoneWorld(out, m2, end, Wend);
}

/** the pose the other way round: the left side's turns on the right and the right's on the left */
export function mirrorPose(p: PoseData): PoseData {
  const out = restPose();
  for (const [k, v] of Object.entries(p.t)) { const i = B[k as Bone]; if (i !== undefined) out.t[BONES[mirrorBone(i)]] = [v[0], -v[1], -v[2]]; }
  for (const [k, v] of Object.entries(p.v)) {
    const c = CONTROL[k];
    if (!c) continue;
    if (/[a-z]L$/.test(k) && CONTROL[`${k.slice(0, -1)}R`]) out.v[`${k.slice(0, -1)}R`] = v;
    else if (/[a-z]R$/.test(k) && CONTROL[`${k.slice(0, -1)}L`]) out.v[`${k.slice(0, -1)}L`] = v;
    // (a control of the middle that goes to a side: the other side)
    else if (c.kind === 'turn' && !c.both && c.joints?.every(([, axis]) => axis !== 0)) out.v[k] = -v;
    else out.v[k] = v;
  }
  out.at = [-p.at[0], p.at[1], p.at[2]];
  return out;
}

/** the pose with side `from`'s turns on the other side too ('L': the left's on the right) */
export function copySide(p: PoseData, from: 'L' | 'R'): PoseData {
  const to = from === 'L' ? 'R' : 'L', out: PoseData = { v: { ...p.v }, t: { ...p.t }, at: [...p.at] };
  for (const n of BONES) {
    if (!n.endsWith(from) || n === 'prop') continue;
    const other = `${n.slice(0, -1)}${to}`, v = p.t[n];
    if (v) out.t[other] = [v[0], -v[1], -v[2]]; else delete out.t[other];
  }
  for (const k of Object.keys(CONTROL)) {
    if (!new RegExp(`[a-z]${from}$`).test(k)) continue;
    const other = `${k.slice(0, -1)}${to}`;
    if (!CONTROL[other]) continue;
    if (k in p.v) out.v[other] = p.v[k]; else delete out.v[other];
  }
  return out;
}

/** matrices `m` (a clip's frame, a pose) as a pose: every bone's own turn, no controls */
export function poseOf(m: ArrayLike<number>, rest: ArrayLike<number>): PoseData {
  const out = restPose(), deg = (x: number) => (x * 180) / Math.PI;
  for (const b of SHOWN) {
    const q = PARENT[b], L = q < 0 ? rotOf(m, b) : mul(tr(rotOf(m, q)), rotOf(m, b)), e = eulerOf(L);
    out.t[BONES[b]] = [deg(e[0]), deg(e[1]), deg(e[2])];
  }
  out.at = sub(jointOf(m, rest, B.hips), at(rest, B.hips));
  return tidyPose(out);
}

// ---- the clips' texture read (src/npc/assets.ts loadPeople lays it out; src/npc/materials.ts skinGlsl reads it)

/** frame `row` of skeleton `sk`'s clips in `anim` (a band `bandW` texels wide where the frames run past a band; 0: one
 *  band): the bones' matrices, 3 x 4 by rows each, into `out`; `legs`: the texture's row of the legs of one who sits, which
 *  has them whole for each skeleton (src/npc/clips.ts), in place of the clip's */
export function clipMatrices(anim: DataTexture, bandW: number, sk: number, row: number, out: Float32Array, legs = -1): Float32Array {
  const img = anim.image as { data: Uint16Array; width: number }, d = img.data, W = img.width;
  const band = bandW > 0 ? Math.floor(row / ANIM_BAND) : 0, y = bandW > 0 ? row - band * ANIM_BAND : row, x0 = band * bandW;
  const f = DataUtils.fromHalfFloat;
  for (let b = 0; b < N_BONE; b++) {
    for (let r = 0; r < 3; r++) {
      const o = (y * W + x0 + b * 3 + r) * 4;
      out[b * 12 + r * 4] = f(d[o]); out[b * 12 + r * 4 + 1] = f(d[o + 1]); out[b * 12 + r * 4 + 2] = f(d[o + 2]); out[b * 12 + r * 4 + 3] = f(d[o + 3]);
    }
    if (sk > 0) {
      const o = (y * W + x0 + N_BONE * 3 + (sk - 1) * N_BONE + b) * 4;
      out[b * 12 + 3] = f(d[o]); out[b * 12 + 7] = f(d[o + 1]); out[b * 12 + 11] = f(d[o + 2]);
    }
  }
  if (legs >= 0) {
    const at = ((legs % ANIM_BAND) * W + Math.floor(legs / ANIM_BAND) * bandW + sk * 18) * 4;
    for (let i = 0; i < 6 * 12; i++) out[11 * 12 + i] = f(d[at + i]);
  }
  return out;
}

/** The rig's bones' matrices (`rig`: 3 x 4 by rows each, a frame of its clips: clipMatrices with skeleton 0) as a
 *  skeleton's whose rest joints are `own`, the rig's `rest`: every bone turned as the rig's, each joint where its
 *  parent's turn carries it, the hips moved by the skeleton's height over the rig's. What the game's physics does for
 *  the person it poses (wasm/accra-phys anim.rs fk, write_rows): the main character's own joints are not in the clips */
export function ownMatrices(rig: Float32Array, rest: ArrayLike<number>, own: ArrayLike<number>, out: Float32Array): Float32Array {
  const P = ownPos;
  const k = own[B.hips * 3 + 1] / rest[B.hips * 3 + 1];
  for (let b = 0; b < N_BONE; b++) {
    const q = PARENT[b], o = b * 12;
    if (q < 0) {
      // (the hips' joint as the rig's frame has it, from its rest, scaled)
      for (let r = 0; r < 3; r++) {
        const at = rig[o + r * 4] * rest[b * 3] + rig[o + r * 4 + 1] * rest[b * 3 + 1] + rig[o + r * 4 + 2] * rest[b * 3 + 2] + rig[o + r * 4 + 3];
        P[b * 3 + r] = own[b * 3 + r] + (at - rest[b * 3 + r]) * k;
      }
    } else {
      const m = q * 12, dx = own[b * 3] - own[q * 3], dy = own[b * 3 + 1] - own[q * 3 + 1], dz = own[b * 3 + 2] - own[q * 3 + 2];
      for (let r = 0; r < 3; r++) P[b * 3 + r] = P[q * 3 + r] + rig[m + r * 4] * dx + rig[m + r * 4 + 1] * dy + rig[m + r * 4 + 2] * dz;
    }
  }
  for (let b = 0; b < N_BONE; b++) {
    const o = b * 12;
    for (let r = 0; r < 3; r++) {
      const a = rig[o + r * 4], c = rig[o + r * 4 + 1], d = rig[o + r * 4 + 2];
      out[o + r * 4] = a; out[o + r * 4 + 1] = c; out[o + r * 4 + 2] = d;
      out[o + r * 4 + 3] = P[b * 3 + r] - (a * own[b * 3] + c * own[b * 3 + 1] + d * own[b * 3 + 2]);
    }
  }
  return out;
}
const ownPos = new Float32Array(N_BONE * 3);
