// Posing a person: the people's rig (tools/npc/people/rig.py BONES) turned bone by bone, sized, its bones made longer or
// shorter, and its arms reaching for points (Kobina, 12 Nov 2026: "let's make these generic enough to be used in other
// char poses, although the vehicle posing should be a sub set of the full posing"). The driver at the wheel
// (driverPose.ts) is one user: its seat, its recline, the hands on the rim, and the controls of CONTROLS it shows.
//
// A pose is a turn per bone (radians about the rest frame's X, the person's left, Y up, Z forward: the rig's rest
// frames are the world's, so a turn is in it), applied Z then Y then X under the parent's (L = Rz Ry Rx), plus a size,
// a height and lengths per bone. CONTROLS are the named, ranged numbers a person poses with: each turns one bone or a
// pair, the right one mirrored (a turn about Y or Z the other way), or sizes; a tool shows the ones it wants.
//
// Fingers (Kobina, 12 Nov 2026): the Sketchfab people's near and close levels have finger bones after the rig's
// (FINGER_NAMES: per side, left then right, a thumb and four fingers, three joints each; tools/npc/people/lowpoly.py
// FINGERS). A finger joint curls about an axis made from the hand itself (square to the finger and the palm's normal:
// towards the palm) and its first joint spreads (towards the index's side), so a value means the same on either hand
// and either skeleton. The street's people take a hand shape from FINGER_SHAPES (src/npc/fingers.ts); a pose made here
// (a driver's) has its own. Cost: a few hundred operations a pose, when one is made (a driver: at load and as the
// editor's sliders move); none a frame.

/** the rig's bones and their parents (rig.py BONES) */
export const BONES = ['hips', 'spine', 'chest', 'neck', 'head', 'upperArmL', 'forearmL', 'handL', 'upperArmR', 'forearmR', 'handR',
  'thighL', 'shinL', 'footL', 'thighR', 'shinR', 'footR', 'prop'] as const;
export type Bone = (typeof BONES)[number];
export const PARENT = [-1, 0, 1, 2, 3, 2, 5, 6, 2, 8, 9, 0, 11, 12, 0, 14, 15, 10];
export const B = Object.fromEntries(BONES.map((b, i) => [b, i])) as Record<Bone, number>;
export const N_BONE = BONES.length;

export type M3 = number[]; // 3 x 3, by rows
export type V3 = [number, number, number];
export const mul = (a: M3, b: M3): M3 => {
  const o = new Array(9).fill(0);
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) for (let k = 0; k < 3; k++) o[i * 3 + j] += a[i * 3 + k] * b[k * 3 + j];
  return o;
};
export const app = (a: M3, v: V3): V3 => [a[0] * v[0] + a[1] * v[1] + a[2] * v[2], a[3] * v[0] + a[4] * v[1] + a[5] * v[2], a[6] * v[0] + a[7] * v[1] + a[8] * v[2]];
export const tr = (a: M3): M3 => [a[0], a[3], a[6], a[1], a[4], a[7], a[2], a[5], a[8]];
export const eye = (): M3 => [1, 0, 0, 0, 1, 0, 0, 0, 1];
export const rx = (a: number): M3 => { const c = Math.cos(a), s = Math.sin(a); return [1, 0, 0, 0, c, -s, 0, s, c]; };
export const ry = (a: number): M3 => { const c = Math.cos(a), s = Math.sin(a); return [c, 0, s, 0, 1, 0, -s, 0, c]; };
export const rz = (a: number): M3 => { const c = Math.cos(a), s = Math.sin(a); return [c, -s, 0, s, c, 0, 0, 0, 1]; };
export const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const sc = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
export const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const len = (a: V3) => Math.sqrt(dot(a, a));
export const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const unit = (a: V3): V3 => sc(a, 1 / len(a));
export const rad = (d: number) => (d * Math.PI) / 180;

/** a frame whose columns are `a`, `b` made square to it, and their cross (cabin.py _frame) */
function frame(a0: V3, b0: V3): M3 {
  const a = unit(a0), b = unit(sub(b0, sc(a, dot(b0, a)))), c = cross(a, b);
  return [a[0], b[0], c[0], a[1], b[1], c[1], a[2], b[2], c[2]];
}

// ---- the fingers
export const FINGER_NAMES = ['thumb', 'index', 'middle', 'ring', 'pinky'] as const;
/** finger bones: per side 5 fingers x 3 joints, after the rig's */
export const N_FINGER = 30;
/** finger bone k (0 .. 29): its side (0 left), finger (FINGER_NAMES), joint (0 .. 2) */
export const fingerOf = (k: number) => ({ side: Math.floor(k / 15), finger: Math.floor((k % 15) / 3), joint: k % 3 });
/** a finger bone's parent among all the bones (its hand for a first joint, else the joint before) */
export const fingerParent = (k: number): number => (k % 3 === 0 ? (k < 15 ? B.handL : B.handR) : N_BONE + k - 1);
/** every bone's parent, the fingers' after the rig's */
export const ALL_PARENT = [...PARENT, ...Array.from({ length: N_FINGER }, (_, k) => fingerParent(k))];

/** a turn of `a` radians about the unit axis `u` */
export function axisTurn(u: V3, a: number): M3 {
  const c = Math.cos(a), s = Math.sin(a), t = 1 - c, [x, y, z] = u;
  return [t * x * x + c, t * x * y - s * z, t * x * z + s * y, t * x * y + s * z, t * y * y + c, t * y * z - s * x, t * x * z - s * y, t * y * z + s * x, t * z * z + c];
}

/** each finger bone's axes from the rest finger joints `f` (30 x 3): the curl's (square to the finger and the palm's
 *  normal, a turn towards the palm) and its finger's spread (towards the index's side) */
export function fingerAxes(f: ArrayLike<number>): { curl: V3[]; spread: V3[] } {
  const at = (k: number): V3 => [f[k * 3], f[k * 3 + 1], f[k * 3 + 2]];
  const curl: V3[] = [], spread: V3[] = [];
  for (let side = 0; side < 2; side++) {
    const j = (finger: number, joint: number) => at(side * 15 + finger * 3 + joint);
    // (the palm's normal, out of the palm: the left hand's faces its body's middle, so does the right's)
    const across = sub(j(1, 0), j(4, 0)), along = sub(j(2, 1), j(2, 0));
    let n = unit(cross(across, along));
    if (side === 0) n = sc(n, -1);
    for (let finger = 0; finger < 5; finger++) {
      for (let joint = 0; joint < 3; joint++) {
        const d = joint < 2 ? sub(j(finger, joint + 1), j(finger, joint)) : sub(j(finger, 2), j(finger, 1));
        const c = cross(d, n);
        curl.push(len(c) > 1e-9 ? unit(c) : [0, 0, 1]);
        if (joint === 0) { const sp = cross(d, across); spread.push(len(sp) > 1e-9 ? unit(sp) : [1, 0, 0]); }
      }
    }
  }
  return { curl, spread };
}

/** how far (radians) each finger bone curls and each finger (10: per side) spreads */
export interface FingerTurns { curl: number[]; spread: number[] }
export const noFingers = (): FingerTurns => ({ curl: new Array(N_FINGER).fill(0), spread: new Array(10).fill(0) });

/** each finger bone's turn about its joint in the rest frame (its spread, then its curl) */
export function fingerLocals(axes: ReturnType<typeof fingerAxes>, t: FingerTurns): M3[] {
  return Array.from({ length: N_FINGER }, (_, k) => {
    const { side, finger, joint } = fingerOf(k);
    const c = axisTurn(axes.curl[k], t.curl[k]);
    const sp = joint === 0 ? t.spread[side * 5 + finger] : 0;
    return sp !== 0 ? mul(axisTurn(axes.spread[side * 5 + finger], sp), c) : c;
  });
}

/** the finger bones' skinning matrices with the hand still (3 x 4 by rows each, 30): what a hand shape is, the hand's
 *  own matrix laid over it (src/npc/fingers.ts) */
export function fingerSkins(f: ArrayLike<number>, t: FingerTurns): Float32Array {
  const L = fingerLocals(fingerAxes(f), t), at = (k: number): V3 => [f[k * 3], f[k * 3 + 1], f[k * 3 + 2]];
  const W: M3[] = [], P: V3[] = [], out = new Float32Array(N_FINGER * 12);
  for (let k = 0; k < N_FINGER; k++) {
    const q = k % 3 === 0 ? -1 : k - 1;
    W[k] = q < 0 ? L[k] : mul(W[q], L[k]);
    P[k] = q < 0 ? at(k) : add(P[q], app(W[q], sub(at(k), at(q))));
    const tt = sub(P[k], app(W[k], at(k)));
    for (let r = 0; r < 3; r++) out.set([W[k][r * 3], W[k][r * 3 + 1], W[k][r * 3 + 2], tt[r]], k * 12 + r * 4);
  }
  return out;
}

/** a turn per bone, radians about X, Y, Z of the rest frame */
export type Turns = V3[];
export const noTurns = (): Turns => Array.from({ length: N_BONE }, () => [0, 0, 0] as V3);
const turnOf = (t: V3): M3 => (t[1] === 0 && t[2] === 0 ? rx(t[0]) : mul(rz(t[2]), mul(ry(t[1]), rx(t[0]))));

// ---- the controls

/** one number a person is posed with: a turn (degrees) of its bones about an axis (`sign` the way, the right one of a
 *  pair mirrored), a bone's length, or the person's size or height (times) */
export interface PoseControl {
  key: string; label: string; group: string; range: [number, number, number]; def: number; hint?: string;
  kind: 'turn' | 'length' | 'size' | 'height' | 'curl' | 'spread';
  /** a curl's fingers (FINGER_NAMES' numbers) and how much of it each joint takes; its side ('L', 'R', both) */
  fingers?: number[]; per?: [number, number, number]; side?: 'L' | 'R';
  /** bones and axes (0 X, 1 Y, 2 Z) and the way: a name ending in L is mirrored for its R */
  joints?: [Bone, 0 | 1 | 2, number][];
  /** both sides: each joint ending in L has its R too */
  both?: boolean;
}

const turn = (key: string, label: string, group: string, joints: [Bone, 0 | 1 | 2, number][], range: [number, number], hint?: string, both = false, def = 0): PoseControl =>
  ({ key, label, group, joints, range: [range[0], range[1], 0.5], def, hint, kind: 'turn', both });
const sided = (key: string, label: string, group: string, bone: string, axis: 0 | 1 | 2, sign: number, range: [number, number], hint?: string): PoseControl[] => [
  turn(`${key}L`, `${label}, left`, group, [[`${bone}L` as Bone, axis, sign]], range, hint),
  turn(`${key}R`, `${label}, right`, group, [[`${bone}L` as Bone, axis, sign]], range, hint),
];

/** the fingers' controls: the four fingers' curl, the thumb's, the spread, each finger's own curl; both hands, then
 *  each hand's curl and thumb alone */
function fingerControls(): PoseControl[] {
  const F: [number, number, number] = [0.8, 1, 0.75], T: [number, number, number] = [0.6, 0.9, 0.7];
  const curl = (key: string, label: string, fingers: number[], per: [number, number, number], range: [number, number], hint?: string, side?: 'L' | 'R'): PoseControl =>
    ({ key, label, group: 'Fingers', range: [range[0], range[1], 0.5], def: 0, kind: 'curl', fingers, per, side, hint });
  const out: PoseControl[] = [
    curl('fingersCurl', 'Fingers curl (°)', [1, 2, 3, 4], F, [-20, 110], 'The four fingers curled in towards the palm (+) or bent back, from the hand as modelled'),
    curl('thumbCurl', 'Thumb curl (°)', [0], T, [-30, 90], 'The thumb curled across the palm (+) or out'),
    { key: 'fingersSpread', label: 'Fingers spread (°)', group: 'Fingers', range: [-10, 25, 0.5], def: 0, kind: 'spread', hint: 'The fingers fanned apart (+) or closed together' },
  ];
  FINGER_NAMES.slice(1).forEach((n, i) => out.push(curl(`${n}Curl`, `${n[0].toUpperCase()}${n.slice(1)} curl (°)`, [i + 1], F, [-110, 110], 'This finger alone, on top of the fingers\' curl')));
  for (const s of ['L', 'R'] as const) {
    const w = s === 'L' ? 'left' : 'right';
    out.push(curl(`fingersCurl${s}`, `Fingers curl, ${w} (°)`, [1, 2, 3, 4], F, [-110, 110], undefined, s), curl(`thumbCurl${s}`, `Thumb curl, ${w} (°)`, [0], T, [-90, 90], undefined, s));
  }
  return out;
}

/** every control of a person's pose: the full posing. A tool takes the ones it wants by key (the driver's: DRIVER_KEYS
 *  in driverPose.ts). `…L` / `…R` pose one side; the ones without pose both, mirrored. */
export const CONTROLS: PoseControl[] = [
  { key: 'size', label: 'Size (×)', group: 'Body', range: [0.8, 1.25, 0.005], def: 1, kind: 'size', hint: 'The whole person bigger or smaller, about the hips (1: as modelled)' },
  { key: 'height', label: 'Height (×)', group: 'Body', range: [0.85, 1.2, 0.005], def: 1, kind: 'height', hint: 'Taller or shorter on top of the size, the body stretched along its length, not its width' },
  turn('spineBend', 'Lean forward (°)', 'Torso', [['spine', 0, 1], ['chest', 0, 1]], [-30, 45], 'The back bent forward (+) or back, at the spine and the chest alike'),
  turn('spineSide', 'Lean aside (°)', 'Torso', [['spine', 2, 1], ['chest', 2, 1]], [-30, 30], 'Towards the right (+) or the left'),
  turn('spineTwist', 'Twist (°)', 'Torso', [['spine', 1, 1], ['chest', 1, 1]], [-45, 45], 'The shoulders turned to the left (+) or right'),
  turn('headTurn', 'Head turn (°)', 'Head', [['neck', 1, 0.35], ['head', 1, 0.65]], [-80, 80], 'To the left (+) or right'),
  turn('headNod', 'Head nod (°)', 'Head', [['neck', 0, 0.35], ['head', 0, 0.65]], [-40, 50], 'Down (+) or up'),
  turn('headTilt', 'Head tilt (°)', 'Head', [['neck', 2, 0.35], ['head', 2, 0.65]], [-35, 35], 'Towards the right shoulder (+) or the left'),
  ...sided('armForward', 'Arm forward (°)', 'Arms', 'upperArm', 0, -1, [-60, 180]),
  ...sided('armOut', 'Arm out (°)', 'Arms', 'upperArm', 2, 1, [-20, 180]),
  ...sided('armTwist', 'Arm twist (°)', 'Arms', 'upperArm', 1, 1, [-90, 90]),
  ...sided('elbow', 'Elbow (°)', 'Arms', 'forearm', 0, -1, [0, 150], 'How far the elbow bends'),
  turn('wristBend', 'Wrists bend (°)', 'Hands', [['handL', 2, 1]], [-70, 70], 'The hands bent towards the palm (+) or back', true),
  turn('wristSide', 'Wrists aside (°)', 'Hands', [['handL', 0, 1]], [-30, 30], 'The hands bent towards the thumb (+) or the little finger', true),
  turn('wristTwist', 'Wrists twist (°)', 'Hands', [['handL', 1, 1]], [-80, 80], 'The hands turned about the forearm, palm down (+) or up', true),
  ...sided('wristBend', 'Wrist bend (°)', 'Hands', 'hand', 2, 1, [-70, 70]),
  ...sided('wristSide', 'Wrist aside (°)', 'Hands', 'hand', 0, 1, [-30, 30]),
  ...sided('wristTwist', 'Wrist twist (°)', 'Hands', 'hand', 1, 1, [-80, 80]),
  turn('thighUp', 'Thighs up (°)', 'Legs', [['thighL', 0, -1]], [-30, 40], 'The knees raised (+) or lowered', true),
  turn('thighOut', 'Thighs apart (°)', 'Legs', [['thighL', 2, 1]], [-5, 30], 'Each thigh out from straight ahead', true),
  { key: 'thighLen', label: 'Thigh length (×)', group: 'Legs', range: [0.8, 1.25, 0.005], def: 1, kind: 'length', joints: [['thighL', 0, 1]], both: true },
  turn('knee', 'Knees (°)', 'Legs', [['shinL', 0, 1]], [0, 150], 'How far the knees bend', true),
  { key: 'shinLen', label: 'Leg length (×)', group: 'Legs', range: [0.8, 1.25, 0.005], def: 1, kind: 'length', joints: [['shinL', 0, 1]], both: true, hint: 'The shins, knee to ankle' },
  turn('foot', 'Feet (°)', 'Feet', [['footL', 0, 1]], [-30, 70], 'The feet pointed down (+) or up at the ankle', true),
  turn('footOut', 'Feet turned out (°)', 'Feet', [['footL', 1, 1]], [-30, 45], 'The toes turned outwards (+) or in', true),
  turn('footTilt', 'Feet tilted (°)', 'Feet', [['footL', 2, -1]], [-30, 30], 'The soles turned inwards (+, on their outer edges) or outwards', true),
  ...fingerControls(),
  ...sided('thighUp', 'Thigh up (°)', 'Legs', 'thigh', 0, -1, [-60, 120]),
  ...sided('thighOut', 'Thigh apart (°)', 'Legs', 'thigh', 2, 1, [-20, 60]),
  ...sided('knee', 'Knee (°)', 'Legs', 'shin', 0, 1, [0, 150]),
  ...sided('foot', 'Foot (°)', 'Feet', 'foot', 0, 1, [-30, 70]),
  ...sided('footOut', 'Foot turned out (°)', 'Feet', 'foot', 1, 1, [-30, 45]),
  ...sided('footTilt', 'Foot tilted (°)', 'Feet', 'foot', 2, -1, [-30, 30]),
];
export const CONTROL = Object.fromEntries(CONTROLS.map((c) => [c.key, c])) as Record<string, PoseControl>;

/** the right bone of a left one ("handL" -> "handR"), and the way a turn about Y or Z goes there */
const mirror = (b: Bone): Bone => (b.endsWith('L') ? (`${b.slice(0, -1)}R` as Bone) : b);

/** what controls `values` (by key; missing: its default, which for a turn is no turn) do: turns added to `turns`, and the
 *  sizes */
export function applyControls(values: Readonly<Record<string, number>>, turns: Turns = noTurns(), fingers: FingerTurns = noFingers()): { turns: Turns; size: number; height: number; lengths: number[]; fingers: FingerTurns } {
  const lengths = new Array(N_BONE).fill(1);
  let size = 1, height = 1;
  for (const [key, v] of Object.entries(values)) {
    const c = CONTROL[key];
    if (!c || typeof v !== 'number' || !Number.isFinite(v)) continue;
    if (c.kind === 'size') { size = v; continue; }
    if (c.kind === 'height') { height = v; continue; }
    if (c.kind === 'curl' || c.kind === 'spread') {
      for (const side of c.side === 'R' ? [1] : c.side === 'L' ? [0] : [0, 1]) {
        if (c.kind === 'spread') { for (let f = 1; f < 5; f++) fingers.spread[side * 5 + f] += rad(v - c.def) * (2 - f) * 0.5; continue; }
        for (const f of c.fingers ?? []) for (let j = 0; j < 3; j++) fingers.curl[side * 15 + f * 3 + j] += rad(v - c.def) * (c.per?.[j] ?? 1);
      }
      continue;
    }
    // (a sided control's right: its key ends in R, its joints are named by the left)
    const right = !c.both && key.endsWith('R') && c.joints?.some(([b]) => b.endsWith('L'));
    for (const [b, axis, sign] of c.joints ?? []) {
      const sides: [Bone, number][] = right ? [[mirror(b), -1]] : c.both && b.endsWith('L') ? [[b, 1], [mirror(b), -1]] : [[b, 1]];
      for (const [bone, side] of sides) {
        const i = B[bone];
        if (c.kind === 'length') { lengths[i] = v; continue; }
        // (the right side mirrored: a turn about Y or Z the other way)
        turns[i][axis] += rad(v - c.def) * sign * (axis === 0 ? 1 : side);
      }
    }
  }
  return { turns, size, height, lengths, fingers };
}

/** an arm reaching for a point: its grip (the person's frame, from the hips' joint as posed), the way the elbow points */
export interface Reach { grip: V3; pole: V3; palm: number }

/** the pose on a skeleton whose rest joints are `rest` (x y z per bone): its skinning matrices (3 x 4 by rows a bone, the
 *  hips' joint at the origin) and the posed head joint. `turns` per bone; the arms in `reach` solved to their grips
 *  (two bones, the elbow towards its pole), their hands then turned by their own turns about the wrist */
export function posePerson(rest: ArrayLike<number>, o: { turns: Turns; size?: number; height?: number; lengths?: readonly number[]; reach?: { L?: Reach; R?: Reach };
  fingers?: FingerTurns }): { m: Float32Array; head: V3 } {
  // (the rig's bones, and the fingers' after them where the skeleton has them)
  const nb = rest.length >= (N_BONE + N_FINGER) * 3 ? N_BONE + N_FINGER : N_BONE;
  const h0: V3[] = Array.from({ length: nb }, (_, b) => [rest[b * 3], rest[b * 3 + 1], rest[b * 3 + 2]]);
  // the person sized: the rest joints scaled about the hips' (S), then bones made longer or shorter along themselves (A,
  // a bone's own stretch; what hangs below a stretched bone moved with its end). A vertex of bone b is then posed by
  // W A S: (W A S)(x - h0) + P, so the skin stretches with its bones and the arms still reach their grips.
  const size = o.size ?? 1, tall = o.height ?? 1, S: V3 = [size, size * tall, size];
  const hip = h0[B.hips];
  const h: V3[] = h0.map((j) => add(hip, [(j[0] - hip[0]) * S[0], (j[1] - hip[1]) * S[1], (j[2] - hip[2]) * S[2]]));
  const A: (M3 | null)[] = new Array(N_BONE).fill(null);
  const kids = (b: number): number[] => { const out: number[] = []; for (let c = 0; c < nb; c++) if (ALL_PARENT[c] === b) out.push(c, ...kids(c)); return out; };
  for (let b = 0; b < N_BONE; b++) {
    const k = o.lengths?.[b] ?? 1, c = PARENT.indexOf(b);
    if (Math.abs(k - 1) < 1e-6 || c < 0) continue;
    const ax = sub(h[c], h[b]), u = unit(ax), d = sc(ax, k - 1);
    A[b] = [0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => (i % 4 === 0 ? 1 : 0) + (k - 1) * u[Math.floor(i / 3)] * u[i % 3]);
    for (const q of kids(b)) h[q] = add(h[q], d);
  }
  const L: M3[] = o.turns.map(turnOf);
  const W: M3[] = Array.from({ length: nb }, eye), P: V3[] = Array.from({ length: nb }, () => [0, 0, 0] as V3);
  for (let b = 0; b < N_BONE; b++) {
    const q = PARENT[b];
    if (q < 0) { W[b] = L[b]; P[b] = [...h[b]]; } else { W[b] = mul(W[q], L[b]); P[b] = add(P[q], app(W[q], sub(h[b], h[q]))); }
  }
  const origin: V3 = [...P[B.hips]];
  // the arms reaching: from where the shoulders now are to the grips
  for (const [s, out] of [['L', 1], ['R', -1]] as const) {
    const r = o.reach?.[s];
    if (!r) continue;
    const ua = B[`upperArm${s}`], fa = B[`forearm${s}`], ha = B[`hand${s}`];
    const Sh = P[ua], la = len(sub(h[fa], h[ua])), lb = len(sub(h[ha], h[fa]));
    const G = add(r.grip, origin);
    // (the wrist short of the grip by the palm's reach, along the way the forearm comes in)
    let T = sub(G, sc(unit(sub(G, Sh)), r.palm));
    const d = Math.min(len(sub(T, Sh)), la + lb - 1e-3);
    const u = unit(sub(T, Sh));
    const n = unit(sub(r.pole, sc(u, dot(r.pole, u))));
    const ca = (la * la + d * d - lb * lb) / (2 * la * d);
    const E = add(Sh, sc(add(sc(u, ca), sc(n, Math.sqrt(Math.max(0, 1 - ca * ca)))), la));
    T = add(Sh, sc(u, d));
    const tu = sc(sub(E, Sh), 1 / la), tf = unit(sub(T, E));
    let sd = cross(tu, tf);
    sd = len(sd) > 1e-6 ? unit(sd) : [-1, 0, 0];
    const ru = sc(sub(h[fa], h[ua]), 1 / la), rf = sc(sub(h[ha], h[fa]), 1 / lb), x: V3 = [-1, 0, 0];
    W[ua] = mul(frame(tu, sd), tr(frame(ru, x)));
    W[fa] = mul(frame(tf, sd), tr(frame(rf, x)));
    // (the hand's own turn about the wrist, in the rest frame, after the reach)
    const ht = o.turns[ha];
    W[ha] = ht[0] === 0 && ht[1] === 0 && ht[2] === 0 ? W[fa] : mul(W[fa], turnOf(ht));
    P[fa] = E;
    P[ha] = T;
    void out;
  }
  W[B.prop] = W[B.handR];
  P[B.prop] = P[B.handR];
  // the fingers, off their hands as they are now
  if (nb > N_BONE) {
    const fl = fingerLocals(fingerAxes(h.slice(N_BONE).flat()), o.fingers ?? noFingers());
    for (let k = 0; k < N_FINGER; k++) {
      const b = N_BONE + k, q = ALL_PARENT[b];
      W[b] = mul(W[q], fl[k]);
      P[b] = add(P[q], app(W[q], sub(h[b], h[q])));
    }
  }
  const m = new Float32Array(nb * 12);
  const Sm: M3 = [S[0], 0, 0, 0, S[1], 0, 0, 0, S[2]];
  for (let b = 0; b < nb; b++) {
    const M = mul(A[b] ? mul(W[b], A[b]!) : W[b], Sm);
    const t = sub(sub(P[b], app(M, h0[b])), origin);
    for (let r = 0; r < 3; r++) m.set([M[r * 3], M[r * 3 + 1], M[r * 3 + 2], t[r]], b * 12 + r * 4);
  }
  return { m, head: sub(P[B.head], origin) };
}
