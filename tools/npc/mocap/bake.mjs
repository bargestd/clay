// The moves pack from the free motion capture (Kobina, 2 Dec 2026: "we need crouching, squatting ... the old man walking
// is funny ... a forward jump, and jumps+dives from higher ground ... climbing obstacles+ladders+walls, /pakour ... let's
// test it in the playground"): crouching, squatting, old people's walks (slow, with a stick, on a walking frame), jumps
// forward, down and into a dive, vaults, climbs. Cut from the sources SOURCES.md lists, retargeted onto the street rig by
// tools/npc/mixamo_bake.mjs (its bakeClip) from what load.mjs reads.
//
// The game's on every preset since 25 Dec 2026 (Quality.gameMoves). What this writes is a source: tools/npc/clips.py packs it into
// clips.kit.bin.
//
//   node tools/npc/mocap/bake.mjs [--only=a,b] [--dry] [--dump=DIR] [--out=public/data/v1/npc/src]
//
// Writes mocap.bin (half floats, a frame the rig's 18 bones x 12, as moves.bin) and mocap.json { nb, fps, clips: [{ name,
// row, len, kind, stride, whole, src, ... }] }:
//
//   loop    in place, at a steady speed; `stride` the metres a cycle carries it. Made by finding the cycle in a long take
//           (loopOf), or a held pose played there and back (pingpong).
//   act     once, over the ground it was captured on. Its travel is taken out of the frames into `root` (x left, y up, z
//           ahead: where the body is, three numbers a frame), so the game can fit it to the obstacle that is there: `ob`
//           the obstacle it was captured on { h, z0, z1 } (its height, its near and far edge ahead of the start), `lv` the
//           frames the body goes up onto its level and comes down off it [up from, up to, down from, down to], `end` the
//           level it ends at (a share of h: 0 the ground again, 1 up on it), `hands` the frames each hand is on it
//           { L: [from, to], R: [from, to] }.
//   leap    a jump: `air` the frames the feet leave the ground and come back to it. In between the rise and fall is taken
//           out (the physics gives it) and `root` carries the travel along the ground.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ROOT, args, loadRig, xf } from '../gait_bake.mjs';
import { FBX, bakeClip, boneScales, frame, loadMixamo, turnBetween } from '../mixamo_bake.mjs';
import { SRC, groundOf, load } from './load.mjs';

const THREE = await import(path.join(ROOT, 'node_modules/three/build/three.module.js'));
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);
const FPS = 30;

// name; from: [source, take, frames from, to] (30 a second; the sources' names as load.mjs has them, or 'mixamo' and a
// file of tools/npc/mixamo/fbx); kind (above). loop: `cycle` [least, most] frames to look for, or `pingpong`. `rev`
// backwards; `mirror`; `lean` (degrees the trunk is bent forward on top, below 0 straightened); `lower` (metres the hips
// are taken down, the knees bending for it: the feet stay); `reach` the frames a diver's arms are out ahead over;
// `straight` a leap's body kept facing the way it goes; `clear` (metres) how far hands and forearms are kept from the
// thighs' middles;
// `ledge` the height (m) a leap was captured off.
const CMU = 'CMU Graphics Lab Motion Capture Database', S100 = '100STYLE (Ian Mason)', PK = 'parkour-mocap-glb', RB = 'Microsoft Rocketbox', MX = 'Mixamo';
export const CLIPS = [
  // ---- crouching and squatting
  { name: 'crouchIdle', from: ['cmu', '136_09', 44, 66], kind: 'loop', pingpong: true, plant: true, lower: 0.16, lean: 14, src: `${CMU} 136_09 Walk Crouched` },
  { name: 'crouchWalk', from: ['cmu', '136_09', 95, 260], kind: 'loop', cycle: [30, 52], plant: true, lower: 0.16, lean: 14, src: `${CMU} 136_09 Walk Crouched` },
  { name: 'crouchBack', from: ['cmu', '136_11', 80, 300], kind: 'loop', cycle: [26, 60], back: true, plant: true, lower: 0.16, lean: 14, src: `${CMU} 136_11 Walk Backwards Crouched` },
  { name: 'squatIn', from: ['rocketbox', 'f-crouch-in', 12, 58], kind: 'act', clear: 0.175, src: `${RB} f crouch in` },
  { name: 'squatIdle', from: ['rocketbox', 'm-crouch-idle', 0, 180], kind: 'loop', pingpong: true, clear: 0.175, src: `${RB} m crouch idle` },
  { name: 'squatIdleF', from: ['rocketbox', 'f-crouch-idle', 0, 180], kind: 'loop', pingpong: true, clear: 0.175, src: `${RB} f crouch idle` },
  { name: 'squatOut', from: ['rocketbox', 'f-crouch-out', 2, 62], kind: 'act', clear: 0.175, src: `${RB} f crouch out` },
  // ---- old people
  { name: 'oldWalk', from: ['cmu', '142_07', 120, 560], kind: 'loop', cycle: [34, 80], lean: -8, lower: -0.05, src: `${CMU} 142_07 Elderlyman` },
  { name: 'oldShuffle', from: ['style100', 'Old_FW', 420, 660], kind: 'loop', cycle: [24, 70], lean: -22, src: `${S100} Old, forwards` },
  { name: 'oldIdle', from: ['style100', 'Old_ID', 120, 240], kind: 'loop', pingpong: true, lean: -28, src: `${S100} Old, idle` },
  { name: 'caneWalk', from: ['style100', 'WalkingStickRight_FW', 60, 2900], kind: 'loop', cycle: [28, 52], lean: 8, src: `${S100} WalkingStickRight, forwards` },
  { name: 'caneIdle', from: ['style100', 'WalkingStickRight_ID', 60, 160], kind: 'loop', pingpong: true, lean: 8, src: `${S100} WalkingStickRight, idle` },
  // ---- jumps
  { name: 'jumpFwd', from: ['cmu', '16_09', 40, 120], kind: 'leap', src: `${CMU} 16_09 forward jump` },
  { name: 'jumpRun', from: ['cmu', '127_25', 0, 60], kind: 'leap', straight: true, src: `${CMU} 127_25 Run Jump Over` },
  { name: 'jumpDown', from: ['cmu', '82_04', 40, 104], kind: 'leap', air: [24, 34], ledge: 0.8, mend: [['LeftArm', 13, 18], ['RightArm', 13, 18], ['LeftArm', 25, 30], ['RightArm', 29, 34]], src: `${CMU} 82_04 Jump off ledge` },
  { name: 'diveRoll', from: ['cmu', '127_23', 0, 60], kind: 'leap', straight: [10, 36], air: [16, 23], reach: [8, 16, 19, 25], src: `${CMU} 127_23 Run Dive Over Roll Run` },
  // ---- over an obstacle: low (0.44 m), middling (0.63), high (0.83) and higher (0.99); standing, walking, running
  { name: 'vaultLowWalk', from: ['parkour', 'box-vault-low-000', 188, 262], kind: 'act', src: `${PK} box-vault-low-000` },
  { name: 'vaultLowStand', from: ['parkour', 'box-vault-low-002', 108, 215], kind: 'act', src: `${PK} box-vault-low-002` },
  { name: 'vaultLowRun', from: ['parkour', 'box-vault-low-006', 120, 185], kind: 'act', src: `${PK} box-vault-low-006` },
  { name: 'vaultMidWalk', from: ['parkour', 'box-vault-mid-012', 176, 262], kind: 'act', src: `${PK} box-vault-mid-012` },
  { name: 'vaultMidStand', from: ['parkour', 'box-vault-mid-018', 94, 178], kind: 'act', src: `${PK} box-vault-mid-018` },
  { name: 'vaultMidRun', from: ['parkour', 'box-vault-mid-024', 92, 160], kind: 'act', src: `${PK} box-vault-mid-024` },
  { name: 'vaultHighWalk', from: ['parkour', 'box-vault-high-025', 184, 268], kind: 'act', src: `${PK} box-vault-high-025` },
  { name: 'vaultHighStand', from: ['parkour', 'box-vault-high-036', 94, 168], kind: 'act', src: `${PK} box-vault-high-036` },
  { name: 'vaultHighRun', from: ['parkour', 'box-vault-high-028', 128, 190], kind: 'act', src: `${PK} box-vault-high-028` },
  { name: 'vaultKong', from: ['parkour', 'box-vault-high-034', 132, 192], kind: 'act', src: `${PK} box-vault-high-034` },
  { name: 'vaultDive', from: ['parkour', 'box-vault-high-041', 156, 250], kind: 'act', mend: [['LeftFoot', 48, 52]], src: `${PK} box-vault-high-041` },
  { name: 'vaultWideWalk', from: ['parkour', 'box-vault-high-wide-115', 140, 226], kind: 'act', src: `${PK} box-vault-high-wide-115` },
  { name: 'vaultWideRun', from: ['parkour', 'box-vault-high-wide-119', 140, 205], kind: 'act', src: `${PK} box-vault-high-wide-119` },
  // ---- up onto one, down off one, up a wall, up a ladder
  { name: 'climbOn', from: ['parkour', 'trapezoid-slope-073', 160, 224], kind: 'act', up: true, src: `${PK} trapezoid-slope-073` },
  { name: 'wallUp', from: ['mixamo', 'wallDown', 0, 60], kind: 'act', rise: true, rev: true, src: `${MX} Climbing Down Wall, backwards` },
  { name: 'ladderClimb', from: ['mixamo', 'ladderStep', 0, 47], kind: 'act', rise: true, src: `${MX} Climbing (Ladder Climb One Step At A Time)` },
  // ---- tricks
  { name: 'flipBack', from: ['parkour', 'back-flip-146', 92, 172], kind: 'act', src: `${PK} back-flip-146` },
  { name: 'flipFront', from: ['parkour', 'front-flip-148', 84, 178], kind: 'act', mend: [['RightFoot', 60, 62]], src: `${PK} front-flip-148` },
  { name: 'flipSide', from: ['parkour', 'side-flip-144', 112, 192], kind: 'act', src: `${PK} side-flip-144` },
];

// The bars' (docs/worklog/beach-session.md): seated at a table and on a chair, drinking, dancing. A pack of their own,
// baked/bar.bin and .json here, which tools/npc/clips.py puts in the clips' store with the street's.
//   node tools/npc/mocap/bake.mjs --set=bar --out=tools/npc/mocap/baked
export const BAR = [
  { name: 'sitTable', from: ['rocketbox', 'm-sit-table-idle-neutral-01', 930, 1000], kind: 'loop', pingpong: true, lower: 0.085, src: `${RB} m sit table idle neutral 01` },
  { name: 'sitTableF', from: ['rocketbox', 'f-sit-table-idle-neutral-01', 300, 360], kind: 'loop', pingpong: true, lower: 0.085, src: `${RB} f sit table idle neutral 01` },
  { name: 'sitTalk', from: ['rocketbox', 'm-sit-table-gestic-thoughtful', 12, 80], kind: 'loop', pingpong: true, lower: 0.085, src: `${RB} m sit table gestic thoughtful` },
  { name: 'sitChair', from: ['rocketbox', 'm-sit-chair-idle-relaxed-01', 180, 240], kind: 'loop', pingpong: true, lower: 0.085, src: `${RB} m sit chair idle relaxed 01` },
  { name: 'sitChairF', from: ['rocketbox', 'f-sit-chair-idle-relaxed-01', 500, 560], kind: 'loop', pingpong: true, lower: 0.085, src: `${RB} f sit chair idle relaxed 01` },
  { name: 'drink', from: ['rocketbox', 'm-drink-drinking', 90, 176], kind: 'loop', pingpong: true, src: `${RB} m drink drinking` },
  { name: 'drinkF', from: ['rocketbox', 'f-drink-drinking', 60, 128], kind: 'loop', pingpong: true, src: `${RB} f drink drinking` },
  { name: 'dance', from: ['rocketbox', 'm-dancing-neutral', 30, 600], kind: 'loop', cycle: [80, 130], src: `${RB} m dancing neutral` },
  { name: 'danceF', from: ['rocketbox', 'f-dancing-cool', 30, 600], kind: 'loop', cycle: [80, 130], src: `${RB} f dancing cool` },
];

// the motions of the people a project places (public/people/own, tools/human/ownpack.mjs: the People pack): only what may be passed on with a
// game, so none of Mixamo's
//   node tools/npc/mocap/bake.mjs --set=own --out=tools/npc/mocap/baked
export const OWN = [
  { name: 'walk', from: ['cmu', '39_14', 8, 100], kind: 'loop', cycle: [24, 40], src: `${CMU} 39_14` },
  { name: 'walkF', from: ['cmu', '39_04', 8, 100], kind: 'loop', cycle: [24, 40], src: `${CMU} 39_04` },
  { name: 'walkStroll', from: ['cmu', '39_09', 8, 100], kind: 'loop', cycle: [24, 40], src: `${CMU} 39_09` },
  { name: 'walkBrisk', from: ['cmu', '39_07', 8, 100], kind: 'loop', cycle: [24, 40], src: `${CMU} 39_07` },
  { name: 'idle', from: ['rocketbox', 'm-trolley-idle', 470, 590], kind: 'loop', pingpong: true, src: `${RB} m trolley idle` },
  { name: 'idle2', from: ['rocketbox', 'm-dancing-neutral', 0, 60], kind: 'loop', pingpong: true, src: `${RB} m dancing neutral, before it starts` },
  { name: 'idleOld', from: ['cmu', '142_07', 0, 60], kind: 'loop', pingpong: true, src: `${CMU} 142_07` },
  ...BAR.filter((c) => ['sitChair', 'sitChairF', 'dance', 'danceF'].includes(c.name)),
];

// ---- takes

const yawOf = (q) => { const f = V(0, 0, 1).applyQuaternion(q); return Math.atan2(f.x, f.z); };
const copy = (f) => Object.fromEntries(Object.entries(f).map(([k, b]) => [k, { p: b.p.clone(), q: b.q.clone() }]));
/** a frame turned by `yaw` about (x, z) and moved by d */
function moved(f, yaw, x, z, d) {
  const q = new THREE.Quaternion().setFromAxisAngle(UP, yaw), c = V(x, 0, z), o = {};
  for (const [k, b] of Object.entries(f)) o[k] = { p: b.p.clone().sub(c).applyQuaternion(q).add(c).add(d), q: q.clone().multiply(b.q) };
  return o;
}
const mixed = (a, b, w) => Object.fromEntries(Object.entries(a).map(([k, x]) => [k, { p: x.p.clone().lerp(b[k].p, w), q: x.q.clone().slerp(b[k].q, w) }]));

const takes = new Map();
function take(c) {
  const [source, name, a, b] = c.from;
  const key = `${source}/${name}/${!!c.mirror}`;
  if (!takes.has(key)) {
    let mx;
    if (source === 'mixamo') mx = loadMixamo(path.join(FBX, `${name}.fbx`));
    else {
      mx = load(source, name, { mirror: c.mirror });
      const g = groundOf(mx);
      for (const f of mx.frames) for (const x of Object.values(f)) x.p.y -= g;
    }
    takes.set(key, mx);
  }
  const mx = takes.get(key);
  let frames = mx.frames.slice(a, Math.min(b, mx.n - 1) + 1).map(copy);
  if (c.rev) frames.reverse();
  if (c.lean) {
    // (the trunk bent forward, the head less: onto the turns, which is what the bake takes of them)
    for (const f of frames) {
      const side = V(1, 0, 0).applyQuaternion(new THREE.Quaternion().setFromAxisAngle(UP, yawOf(f.Hips.q.clone().multiply(mx.rest.Hips.q.clone().invert()))));
      const bend = (k) => new THREE.Quaternion().setFromAxisAngle(side, (c.lean * k * Math.PI) / 180);
      for (const [k, w] of [['Spine', 0.5], ['Spine1', 0.5], ['Spine2', 1], ['Neck', 0.9], ['Head', c.lean < 0 ? 1 : 0.35], ['LeftArm', 0.4], ['RightArm', 0.4], ['LeftForeArm', 0.2], ['RightForeArm', 0.2], ['LeftHand', 0.2], ['RightHand', 0.2]]) if (f[k]) f[k].q.premultiply(bend(w));
    }
  }
  if (c.straight) {
    // (facing the way it goes: what a leap's body turns aside, smoothed, taken off about the hips)
    const n = frames.length, go = Math.atan2(frames[n - 1].Hips.p.x - frames[0].Hips.p.x, frames[n - 1].Hips.p.z - frames[0].Hips.p.z), wrap = (x) => Math.atan2(Math.sin(x), Math.cos(x));
    const yaw = frames.map((f) => wrap(yawOf(f.Hips.q.clone().multiply(mx.rest.Hips.q.clone().invert())) - go));
    // (upside down a facing means nothing: between the two frames given, from the one's to the other's)
    if (c.straight.length) { const [i0, i1] = c.straight; for (let i = i0 + 1; i < i1; i++) yaw[i] = yaw[i0] + (yaw[i1] - yaw[i0]) * ((i - i0) / (i1 - i0)); }
    const off = yaw.map((_, i) => { let t = 0, w = 0; for (let k = -6; k <= 6; k++) { const g = Math.exp(-(k * k) / 14); t += g * yaw[Math.min(Math.max(i + k, 0), n - 1)]; w += g; } return t / w; });
    console.log(`${c.name} turned aside by ${off.map((x) => (x * 57.3).toFixed(0)).join(' ')}`);
    frames.forEach((f, i) => {
      const q = new THREE.Quaternion().setFromAxisAngle(UP, -off[i]), at = f.Hips.p.clone();
      for (const x of Object.values(f)) { x.q.premultiply(q); x.p.sub(at).applyQuaternion(q).add(at); }
    });
  }
  for (const [limb, a, b] of c.mend ?? []) {
    // (the capture lost it: a foot covered in a tuck, an arm's marker swapped, seen as a jump of 60 to 140 degrees from one
    // frame to the next. Between frame `a` and frame `b`, both good, it turns from the one's to the other's)
    const [A, B] = [frames[a], frames[b]];
    for (let f = a + 1; f < b; f++) for (const k of limb.endsWith('Foot') ? [limb] : [limb, limb.replace('Arm', 'ForeArm'), limb.replace('Arm', 'Hand')]) {
      frames[f][k].q.slerpQuaternions(A[k].q, B[k].q, (f - a) / (b - a));
      const tip = k.replace('Foot', 'Toe_End');
      if (tip !== k) frames[f][tip].p.copy(A[tip].p).sub(A[k].p).applyQuaternion(frames[f][k].q.clone().multiply(A[k].q.clone().invert())).add(frames[f][k].p);
    }
  }
  if (c.lower) {
    const d = c.lower * mx.rest.Hips.p.y / 0.936;
    for (const f of frames) for (const [k, b] of Object.entries(f)) if (!/Foot|Toe|Leg$/.test(k) || /UpLeg$/.test(k)) b.p.y -= d;
    for (const f of frames) for (const s of ['Left', 'Right']) {
      // (two bones: the hip where it went, the ankle where it was, the knee the way it bent)
      const up = f[`${s}UpLeg`], lo = f[`${s}Leg`], an = f[`${s}Foot`], H0 = up.p.clone().setY(up.p.y + d), K0 = lo.p.clone(), A = an.p, H = up.p;
      const a = K0.distanceTo(H0), b = A.distanceTo(K0), D = A.clone().sub(H), L = Math.min(D.length(), a + b - 1e-4), u = D.normalize();
      const x = (a * a - b * b + L * L) / (2 * L), h = Math.sqrt(Math.max(a * a - x * x, 0));
      const pole = K0.clone().sub(H0).addScaledVector(u, -K0.clone().sub(H0).dot(u)).normalize();
      const K = H.clone().addScaledVector(u, x).addScaledVector(pole, h);
      const turn = (b0, p0, p1) => b0.q.premultiply(new THREE.Quaternion().setFromUnitVectors(p0.normalize(), p1.normalize()));
      turn(up, K0.clone().sub(H0), K.clone().sub(H));
      turn(lo, A.clone().sub(K0), A.clone().sub(K));
      lo.p.copy(K);
    }
  }
  if (c.reach) {
    // (a diver's arms out ahead of the head, the frames they go out over and come back in over)
    const [r0, r1, r2, r3] = c.reach, ss = (x) => { const t = Math.min(Math.max(x, 0), 1); return t * t * (3 - 2 * t); };
    frames.forEach((f, i) => {
      const w = ss((i - r0) / (r1 - r0)) * (1 - ss((i - r2) / (r3 - r2)));
      if (w <= 0) return;
      const yaw = yawOf(f.Hips.q.clone().multiply(mx.rest.Hips.q.clone().invert())), on = V(Math.sin(yaw), 0, Math.cos(yaw)), out = V(Math.cos(yaw), 0, -Math.sin(yaw));
      const to = f.Head.p.clone().sub(f.Hips.p).normalize().multiplyScalar(0.5).addScaledVector(on, 0.7).addScaledVector(UP, -0.1);
      for (const [s, x] of [['Left', 1], ['Right', -1]]) {
        const A = f[`${s}Arm`], B = f[`${s}ForeArm`], H = f[`${s}Hand`];
        const turn = (from, d) => new THREE.Quaternion().slerp(new THREE.Quaternion().setFromUnitVectors(from.clone().normalize(), d.clone().normalize()), w);
        const ab = B.p.clone().sub(A.p), bh = H.p.clone().sub(B.p);
        const q1 = turn(ab, to.clone().addScaledVector(out, 0.12 * x)), q2 = turn(bh, to.clone().addScaledVector(out, -0.03 * x).addScaledVector(UP, -0.1));
        A.q.premultiply(q1); B.q.premultiply(q2); H.q.premultiply(q2);
        B.p.copy(A.p).add(ab.applyQuaternion(q1)); H.p.copy(B.p).add(bh.applyQuaternion(q2));
      }
    });
  }
  if (c.clear) {
    // (hands and forearms on the thighs, not in them: the wrist out to where each is clear of both thighs, the elbow the way
    // it bent, the hand as it was turned)
    const k = mx.rest.Hips.p.y / 0.936, R = c.clear * k;
    for (const f of frames) for (const [s, x] of [['Left', 1], ['Right', -1]]) {
      const A = f[`${s}Arm`], B = f[`${s}ForeArm`], H = f[`${s}Hand`];
      const yaw = yawOf(f.Hips.q.clone().multiply(mx.rest.Hips.q.clone().invert())), out = V(Math.cos(yaw) * x, 0, -Math.sin(yaw) * x);
      const on = H.q.clone().multiply(mx.rest[`${s}Hand`].q.clone().invert()).multiply(new THREE.Quaternion().setFromUnitVectors(V(0, -1, 0), mx.rest[`${s}Hand`].p.clone().sub(mx.rest[`${s}ForeArm`].p).normalize()));
      const tip = V(0, -0.16 * k, 0).applyQuaternion(on);
      const a = B.p.distanceTo(A.p), b = H.p.distanceTo(B.p), W = H.p.clone(), elbow = B.p.clone();
      let K = elbow.clone();
      for (let it = 0; it < 12; it++) {
        const D = W.clone().sub(A.p), L = Math.min(D.length(), a + b - 1e-4), u = D.normalize();
        W.copy(A.p).addScaledVector(u, L);
        const t = (a * a - b * b + L * L) / (2 * L), h = Math.sqrt(Math.max(a * a - t * t, 0));
        const pole = elbow.clone().sub(A.p).addScaledVector(out, 0.05 * k);
        pole.addScaledVector(u, -pole.dot(u)).normalize();
        K = A.p.clone().addScaledVector(u, t).addScaledVector(pole, h);
        const push = V();
        let most = 0;
        for (const q of [W, W.clone().addScaledVector(tip, 0.5), W.clone().add(tip), W.clone().lerp(K, 0.4)]) for (const z of ['Left', 'Right']) {
          const P = f[`${z}UpLeg`].p, N = f[`${z}Leg`].p, d = N.clone().sub(P), e = Math.min(Math.max(q.clone().sub(P).dot(d) / d.lengthSq(), 0), 1.06);
          const away = q.clone().sub(P.clone().addScaledVector(d, e)), l = away.length(), deep = R - l;
          if (deep <= most) continue;
          // (over the top of the thigh rather than round under it)
          const n = d.clone().normalize(), up = UP.clone().addScaledVector(out, 0.35);
          up.addScaledVector(n, -up.dot(n)).normalize();
          const w = away.multiplyScalar(1 / Math.max(l, 1e-4));
          if (w.dot(up) < 0.6) w.addScaledVector(up, 1.2).normalize();
          most = deep; push.copy(w).multiplyScalar(deep);
        }
        if (most < 0.004 * k) break;
        W.add(push);
      }
      const turn = (g, p0, p1) => g.q.premultiply(new THREE.Quaternion().setFromUnitVectors(p0.normalize(), p1.normalize()));
      turn(A, B.p.clone().sub(A.p), K.clone().sub(A.p));
      turn(B, H.p.clone().sub(B.p), W.clone().sub(K));
      B.p.copy(K); H.p.copy(W);
    }
  }
  return { rest: mx.rest, frames, n: frames.length };
}

/** The steadiest cycle in a take: the start i and length L (within `min`, `max`) whose frame i + L is most like i (each
 *  joint about the hips as they face, and how it moves) and goes the same way; then the last few frames eased into the
 *  ones before i, so it goes round without a step. */
function loopOf(mx, [min, max], say) {
  const K = ['LeftFoot', 'RightFoot', 'LeftLeg', 'RightLeg', 'LeftHand', 'RightHand', 'LeftForeArm', 'RightForeArm', 'Head', 'Spine2'];
  const inv = mx.rest.Hips.q.clone().invert(), hip = mx.rest.Hips.p.y, n = mx.n;
  const yaws = mx.frames.map((f) => yawOf(f.Hips.q.clone().multiply(inv)));
  const pts = mx.frames.map((f, i) => { const q = new THREE.Quaternion().setFromAxisAngle(UP, -yaws[i]); return K.map((k) => f[k].p.clone().sub(V(f.Hips.p.x, 0, f.Hips.p.z)).applyQuaternion(q).multiplyScalar(1 / hip)); });
  const d = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
  let best = null;
  const M = 6;
  for (let i = M + 1; i + min < n - 2; i++) for (let L = min; L <= max && i + L < n - 2; L++) {
    let e = 0;
    for (const o of [-3, 0]) K.forEach((_, k) => { e += pts[i + o][k].distanceToSquared(pts[i + L + o][k]); });
    e = Math.sqrt(e / K.length);
    // (turning, and a pace that changes, count against it)
    let turn = Math.abs(d(yaws[i + L], yaws[i]));
    for (const u of [0.25, 0.5, 0.75]) turn = Math.max(turn, Math.abs(d(yaws[i + Math.round(L * u)], yaws[i])) - 0.12);
    const go = (s, t) => Math.hypot(mx.frames[t].Hips.p.x - mx.frames[s].Hips.p.x, mx.frames[t].Hips.p.z - mx.frames[s].Hips.p.z);
    const h = Math.round(L / 2), pace = Math.abs(go(i, i + h) - go(i + h, i + L)) / Math.max(go(i, i + L), 0.01);
    const score = e + Math.max(0, turn) * 0.6 + pace * 0.15;
    if (!best || score < best.score) best = { score, i, L, e, turn };
  }
  const { i, L } = best;
  say(`cycle at ${i}, ${L} frames (${(L / FPS).toFixed(2)} s), off by ${(best.e * 100).toFixed(1)}%, turning ${(best.turn * 57.3).toFixed(1)} deg`);
  const a = mx.frames[i].Hips.p, b = mx.frames[i + L].Hips.p, dy = d(yaws[i + L], yaws[i]);
  const back = (f) => moved(mx.frames[f], dy, a.x, a.z, V(b.x - a.x, 0, b.z - a.z));   // a frame from a cycle before, where it would be now
  const out = [];
  for (let k = 0; k < L; k++) {
    const w = k >= L - M ? (k - (L - M) + 1) / (M + 1) : 0;
    const f = w > 0 ? mixed(mx.frames[i + k], back(i + k - L), w * w * (3 - 2 * w)) : copy(mx.frames[i + k]);
    out.push(moved(f, -dy * (k / L), f.Hips.p.x, f.Hips.p.z, V()));
  }
  const last = moved(mx.frames[i], 0, 0, 0, V(b.x - a.x, 0, b.z - a.z));
  out.push(last);
  return { rest: mx.rest, frames: out, n: out.length };
}

/** there and back: frame 0 .. n - 1, n - 2 .. 1, and 0 again */
function pingpong(mx) {
  const f = mx.frames;
  // (it may drift: each held where the first stands, by its hips along the ground)
  const c = f.map((x) => moved(x, 0, 0, 0, V(0, 0, 0)));
  const out = [...c, ...c.slice(1, -1).reverse().map(copy), copy(c[0])];
  return { rest: mx.rest, frames: out, n: out.length };
}

/** the obstacle a parkour take was captured on (its terrain GLB, the take's own axes), along the way it goes: its height
 *  and its near and far edge ahead of the start (x, z), going `yaw` */
function obstacleOf(name, x0, z0, yaw, reach, s) {
  const file = path.join(SRC, 'parkour/terrain', name + '.glb');
  if (!fs.existsSync(file)) return null;
  const b = fs.readFileSync(file), n = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + n).toString()), bin = b.subarray(28 + n);
  const pr = j.meshes[0].primitives[0], acc = j.accessors[pr.attributes.POSITION], bv = j.bufferViews[acc.bufferView], st = bv.byteStride ?? 12, o = (bv.byteOffset ?? 0) + (acc.byteOffset ?? 0);
  const P = Array.from({ length: acc.count }, (_, k) => [0, 1, 2].map((c) => bin.readFloatLE(o + k * st + c * 4)));
  // (its triangles: an index list, or three vertices each)
  const ia = pr.indices === undefined ? null : j.accessors[pr.indices], ib = ia && j.bufferViews[ia.bufferView], io = ia ? (ib.byteOffset ?? 0) + (ia.byteOffset ?? 0) : 0;
  const wide = ia?.componentType === 5125, ix = Array.from({ length: ia?.count ?? acc.count }, (_, k) => (!ia ? k : wide ? bin.readUInt32LE(io + k * 4) : bin.readUInt16LE(io + k * 2)));
  // (its height under a point: the triangles over it)
  const at = (x, z) => {
    let h = 0;
    for (let k = 0; k < ix.length; k += 3) {
      const [A, B, C] = [P[ix[k]], P[ix[k + 1]], P[ix[k + 2]]];
      if (x < Math.min(A[0], B[0], C[0]) || x > Math.max(A[0], B[0], C[0]) || z < Math.min(A[2], B[2], C[2]) || z > Math.max(A[2], B[2], C[2])) continue;
      const d = (B[2] - C[2]) * (A[0] - C[0]) + (C[0] - B[0]) * (A[2] - C[2]);
      if (Math.abs(d) < 1e-9) continue;
      const u = ((B[2] - C[2]) * (x - C[0]) + (C[0] - B[0]) * (z - C[2])) / d, v = ((C[2] - A[2]) * (x - C[0]) + (A[0] - C[0]) * (z - C[2])) / d;
      if (u < -1e-6 || v < -1e-6 || u + v > 1 + 1e-6) continue;
      h = Math.max(h, u * A[1] + v * B[1] + (1 - u - v) * C[1]);
    }
    return h;
  };
  let near = Infinity, far = -Infinity, h = 0;
  for (let t = 0; t < reach; t += 0.02) {
    const g = at(x0 + Math.sin(yaw) * t, z0 + Math.cos(yaw) * t);
    if (g < 0.2) continue;
    near = Math.min(near, t); far = Math.max(far, t); h = Math.max(h, g);
  }
  return h > 0 ? { h: +(h * s).toFixed(3), z0: +(near * s).toFixed(3), z1: +(far * s).toFixed(3) } : null;
}

// ---- baked frames

/** float to IEEE half (round to nearest even) */
const f32 = new Float32Array(1), u32 = new Uint32Array(f32.buffer);
function half(v) {
  f32[0] = v;
  const x = u32[0], s = (x >>> 16) & 0x8000, e = ((x >>> 23) & 0xff) - 127 + 15, m = x & 0x7fffff;
  if (e <= 0) return e < -10 ? s : s | ((m | 0x800000) >> (1 - e + 13));
  if (e >= 31) return s | 0x7c00;
  let h = s | (e << 10) | (m >> 13);
  const r = m & 0x1fff;
  if (r > 0x1000 || (r === 0x1000 && (h & 1))) h++;
  return h;
}

const joint = (data, f, b, rig) => xf(data, (f * rig.nb + b) * 12, rig.bones[b].head);
/** the lowest of a foot's heel and toe (the rig's: gait_bake.mjs footPoints) in a frame */
function sole(data, f, b, rig) {
  const h = rig.bones[b].head;
  return Math.min(...[-0.055, 0.19].map((z) => xf(data, (f * rig.nb + b) * 12, [h[0], 0, h[2] + z])[1]));
}
/** all of a frame moved by (x, y, z) */
function shift(data, f, rig, x, y, z) {
  for (let b = 0; b < rig.nb - 1; b++) { const o = (f * rig.nb + b) * 12; data[o + 3] += x; data[o + 7] += y; data[o + 11] += z; }
}
/** the whole clip turned by `yaw` about up, at the origin */
function turnAll(data, n, rig, yaw) {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  for (let f = 0; f < n; f++) for (let b = 0; b < rig.nb - 1; b++) {
    const o = (f * rig.nb + b) * 12;
    for (let k = 0; k < 4; k++) { const x = data[o + k], z = data[o + 8 + k]; data[o + k] = c * x + s * z; data[o + 8 + k] = -s * x + c * z; }
  }
}
/** A loop whose feet hover (the crouched captures' own floor is up to 8 cm out, more behind them than ahead): each foot let
 *  down on to the ground for as long as it carries, and in between by what lies between the two. The knees are solved again
 *  by the bake */
function planted(mx, data, out, c, rig) {
  const n = out.n - (c.pingpong ? 1 : 0), at = (f) => ((f % n) + n) % n;
  for (const [S, b] of [['Left', rig.index.footL], ['Right', rig.index.footR]]) {
    const low = Array.from({ length: n }, (_, f) => sole(data, f, b, rig)), z = Array.from({ length: n }, (_, f) => joint(data, f, b, rig)[2]);
    // (it carries while the ground takes it back under the body; standing, always)
    const on = z.map((_, f) => c.pingpong || (z[at(f + 1)] - z[at(f - 1)]) * (c.back ? -1 : 1) < -0.02), off = low.slice();
    for (let f = 0; f < n; f++) if (!on[f]) {
      let p = 1, q = 1;
      while (!on[at(f - p)]) p++;
      while (!on[at(f + q)]) q++;
      off[f] = (low[at(f - p)] * q + low[at(f + q)] * p) / (p + q);
    }
    const by = off.map((_, f) => { let t = 0, w = 0; for (let k = -3; k <= 3; k++) { const g = Math.exp(-(k * k) / 4); t += g * off[at(f + k)]; w += g; } return t / w; });
    mx.frames.forEach((fr, f) => { for (const k of [`${S}Foot`, `${S}Toe_End`]) fr[k].p.y -= by[at(f)] / out.s; });
  }
}
/** the longest run of frames both feet are off the ground */
function airOf(data, n, rig, L, R, over = 0.035) {
  let best = [0, 0], from = -1;
  for (let f = 0; f <= n; f++) {
    const up = f < n && Math.min(sole(data, f, L, rig), sole(data, f, R, rig)) > over;
    if (up && from < 0) from = f;
    if (!up && from >= 0) { if (f - from > best[1] - best[0]) best = [from, f]; from = -1; }
  }
  return best;
}
const ease = (x) => { const u = Math.min(1, Math.max(0, x)); return u * u * (3 - 2 * u); };
const levelAt = (lv, f) => ease((f - lv[0]) / Math.max(1, lv[1] - lv[0])) ;

function main() {
  const a = args();
  const outDir = path.resolve(ROOT, a.out ?? 'public/data/v1/npc/src');
  const only = a.only ? new Set(a.only.split(',')) : null;
  const rig = loadRig(), scales = boneScales(rig), I = rig.index;
  const parts = [], clips = [];
  let row = 0;
  if (a.dump) fs.mkdirSync(a.dump, { recursive: true });
  const bar = a.set === 'bar', own = a.set === 'own', file = bar ? 'bar' : own ? 'own' : 'mocap';
  for (const c of bar ? BAR : own ? OWN : CLIPS) {
    if (only && !only.has(c.name)) continue;
    let mx = take(c), note = '';
    if (c.cycle) mx = loopOf(mx, c.cycle, (s) => { note = s; });
    else if (c.pingpong) mx = pingpong(mx);
    const start = mx.frames[0].Hips.p.clone(), stop = mx.frames[mx.n - 1].Hips.p.clone();
    // (a pingpong stands where it stands: a loop whose ends meet goes nowhere)
    const bake = () => bakeClip({ name: c.name, kind: c.kind === 'loop' && !c.pingpong ? 'loop' : 'fixed', back: c.back }, rig, scales, { ...mx, frames: mx.frames.map(copy) });
    let { data, out, fail } = bake();
    if (c.plant) { planted(mx, data, out, c, rig); ({ data, out, fail } = bake()); }
    let n = out.n;
    const clip = { name: c.name, row, len: 0, kind: c.kind, whole: true, stride: 0, src: c.src };
    let obs = null;
    if (c.kind === 'loop') {
      if (c.pingpong) {
        n -= 1;                                          // (its last frame is its first)
        const m = { x: 0, z: 0 };
        for (let f = 0; f < n; f++) { const h = joint(data, f, I.hips, rig); m.x += h[0] / n; m.z += h[2] / n; }
        for (let f = 0; f < n; f++) shift(data, f, rig, rig.bones[I.hips].head[0] - m.x, 0, rig.bones[I.hips].head[2] - m.z);
      } else clip.stride = +out.stride.toFixed(4);
    } else {
      // the travel out of the frames into `root`: the hips over the ground (smoothed a little, the body sways about it)
      // (one that goes somewhere faces the way it goes: the hips swing as it sets off)
      {
        const p = joint(data, 0, I.hips, rig), q = joint(data, n - 1, I.hips, rig), dx = q[0] - p[0], dz = q[2] - p[2];
        if (Math.hypot(dx, dz) > 0.8 && !c.rev && !c.rise) turnAll(data, n, rig, -Math.atan2(dx, dz));
      }
      const hx = [], hz = [], hy = [];
      for (let f = 0; f < n; f++) { const h = joint(data, f, I.hips, rig); hx.push(h[0]); hy.push(h[1]); hz.push(h[2]); }
      const sm = (xs) => xs.map((_, f) => { let t = 0, w = 0; for (let k = -2; k <= 2; k++) { const g = Math.min(n - 1, Math.max(0, f + k)); t += xs[g]; w++; } return t / w; });
      const rx = sm(hx), rz = sm(hz), ry = new Array(n).fill(0);
      const x0 = rx[0], z0 = rz[0];
      // what it was captured on
      if (c.from[0] === 'parkour') obs = obstacleOf(c.from[1], start.x, start.z, Math.atan2(stop.x - start.x, stop.z - start.z), Math.hypot(stop.x - start.x, stop.z - start.z), out.s);
      const hand = (b) => { const t = []; for (let f = 0; f < n; f++) t.push(joint(data, f, b, rig)); return t; };
      const hl = hand(I.handL), hr = hand(I.handR);
      if (c.rise) {
        // (up a wall or a ladder: the rise is the root's, straight from its first height to its last)
        for (let f = 0; f < n; f++) ry[f] = (hy[n - 1] - hy[0]) * (f / (n - 1));
      }
      if (obs || c.up) {
        if (!obs) {
          // (a climb with no terrain: its height from where the feet end up, its edge just ahead of the start's toes)
          const h = Math.min(sole(data, n - 1, I.footL, rig), sole(data, n - 1, I.footR, rig));
          obs = { h: +Math.max(h, 0.2).toFixed(3), z0: 0.3, z1: 2 };
        }
        // the frames it is over the obstacle's near edge, and past its far one
        let on = 0, off = n - 1;
        for (let f = 0; f < n; f++) if (rz[f] - z0 < obs.z0) on = f;
        for (let f = n - 1; f >= 0; f--) if (rz[f] - z0 > obs.z1) off = f;
        // (a hand is on it: over its top, low, within the hand's length of it, and hardly moving over the ground)
        const span = (h) => {
          let best = null, from = -1;
          const a2 = (f) => Math.max(0, f - 1), b2 = (f) => Math.min(n - 1, f + 1);
          const slow = (f) => { const a = h[Math.max(0, f - 1)], b = h[Math.min(n - 1, f + 1)]; return (Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / 2) * FPS < Math.max(1.1, 0.6 * Math.abs(rz[b2(f)] - rz[a2(f)]) / 2 * FPS); };
          for (let f = 0; f <= n; f++) {
            const ok = f < n && slow(f) && h[f][2] - z0 > obs.z0 - 0.12 && h[f][2] - z0 < obs.z1 + 0.12 && h[f][1] < obs.h + 0.2 && h[f][1] > obs.h - 0.12;
            if (ok && from < 0) from = f;
            if (!ok && from >= 0) { if (!best || f - from > best[1] - best[0]) best = [from, f - 1]; from = -1; }
          }
          return best && best[1] - best[0] >= 2 ? best : null;
        };
        clip.hands = { L: span(hl), R: span(hr) };
        const touch = [clip.hands.L, clip.hands.R].filter(Boolean);
        // (the body takes the obstacle's level as the last foot leaves the ground, and the ground's as the first comes
        // back to it: the hands that are on it sooner and later are the game's to reach with)
        const low = (f) => Math.min(sole(data, f, I.footL, rig), sole(data, f, I.footR, rig));
        let up = on;
        while (up > 0 && low(up) > 0.1) up--;
        let dn = c.up ? n - 1 : off;
        while (!c.up && dn < n - 1 && low(dn) > 0.05) dn++;
        const first = touch.length ? Math.min(...touch.map((t) => t[0])) : up;
        clip.lv = c.up ? [Math.max(0, up - 8), up + 4, n - 1, n - 1] : [Math.max(0, up - 8), up + 4, Math.max(up + 4, dn - 8), dn];
        clip.foot = [up, dn];
        clip.touch = first;
        // the palms flat on its top while they are on it, the fingers ahead and a little out (the capture has no hands)
        for (const S of ['L', 'R']) {
          const w = clip.hands[S];
          if (!w) continue;
          const b = I['hand' + S], x = S === 'L' ? 1 : -1, h = V(...rig.bones[b].head), fa = h.clone().sub(V(...rig.bones[I['forearm' + S]].head)).normalize();
          const palm = V(0, -1, 0).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(fa, V(x, 0, 0)).invert());
          const to = turnBetween(frame(fa, palm), frame(V(x * 0.35, 0, 1), V(0, -1, 0)));
          for (let f = Math.max(0, w[0] - 4); f <= Math.min(n - 1, w[1] + 5); f++) {
            const k = ease(f < w[0] ? (f - w[0] + 5) / 5 : f > w[1] ? (w[1] + 6 - f) / 6 : 1), o = (f * rig.nb + b) * 12, at = V(...joint(data, f, b, rig));
            const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().set(data[o], data[o + 1], data[o + 2], 0, data[o + 4], data[o + 5], data[o + 6], 0, data[o + 8], data[o + 9], data[o + 10], 0, 0, 0, 0, 1)).slerp(to, k);
            const e = new THREE.Matrix4().makeRotationFromQuaternion(q).elements, t = at.sub(h.clone().applyQuaternion(q));
            for (let r = 0; r < 3; r++) { for (let c2 = 0; c2 < 3; c2++) data[o + r * 4 + c2] = e[c2 * 4 + r]; data[o + r * 4 + 3] = t.getComponent(r); }
          }
        }
        clip.end = c.up ? 1 : 0;
        const lv = clip.lv;
        for (let f = 0; f < n; f++) ry[f] = obs.h * (c.up ? levelAt(lv, f) : levelAt(lv, f) * (1 - ease((f - lv[2]) / Math.max(1, lv[3] - lv[2]))));
        clip.ob = obs;
      }
      if (c.kind === 'leap') {
        const air = c.air ?? airOf(data, n, rig, I.footL, I.footR);
        clip.air = air;
        // (the rise and fall out of the air's frames: the hips on the line from where they leave to where they land)
        for (let f = air[0]; f < air[1]; f++) {
          const u = (f - air[0]) / (air[1] - air[0]);
          ry[f] = hy[f] - ((hy[air[0]] - (c.ledge ?? 0)) * (1 - u) + hy[air[1]] * u);
        }
        // (captured off a ledge: until it leaves that, its feet are on it)
        if (c.ledge) for (let f = 0; f < air[0]; f++) ry[f] = c.ledge;
        // (how far it falls: the landing's ground under the take-off's)
        clip.drop = +(Math.min(sole(data, air[0], I.footL, rig), sole(data, air[0], I.footR, rig)) - Math.min(sole(data, air[1], I.footL, rig), sole(data, air[1], I.footR, rig))).toFixed(3);
        const k = Math.max(1, air[0]);
        clip.v = [+(((rz[air[1]] - rz[air[0]]) / (air[1] - air[0])) * FPS).toFixed(2), +((rz[Math.min(n - 1, air[1] + 6)] - rz[air[1]]) / 6 * FPS).toFixed(2)];
        void k;
      }
      for (let f = 0; f < n; f++) shift(data, f, rig, -(rx[f] - rig.bones[I.hips].head[0]), -ry[f], -(rz[f] - rig.bones[I.hips].head[2]));
      clip.root = [];
      for (let f = 0; f < n; f++) clip.root.push(+(rx[f] - x0).toFixed(4), +ry[f].toFixed(4), +(rz[f] - z0).toFixed(4));
      clip.stride = +Math.hypot(rx[n - 1] - x0, rz[n - 1] - z0).toFixed(3);
    }
    clip.len = n;
    // (there and back: its first `half` frames, then those again backwards)
    if (bar && c.pingpong) clip.half = n / 2 + 1;
    parts.push(data.subarray(0, n * rig.nb * 12));
    clips.push(clip);
    row += n;
    const root = (f) => (clip.root ? [clip.root[f * 3], clip.root[f * 3 + 1], clip.root[f * 3 + 2]] : [0, 0, 0]);
    console.log(`${c.name.padEnd(14)} ${String(n).padStart(4)} fr ${(n / FPS).toFixed(2)} s  ${c.kind.padEnd(5)} ${c.kind === 'loop' ? (clip.stride ? `${clip.stride.toFixed(2)} m a cycle, ${(clip.stride * FPS / n).toFixed(2)} m/s` : 'stands') : `carries ${clip.stride.toFixed(2)} m`}`
      + `${clip.air ? ` air ${clip.air.join('..')} v ${clip.v} drop ${clip.drop}` : ''}${clip.ob ? ` ob h ${clip.ob.h} z ${clip.ob.z0}..${clip.ob.z1} lv ${clip.lv} hands ${JSON.stringify(clip.hands)}` : ''}${note ? ` [${note}]` : ''}${fail.length ? `  ! ${fail.join('; ')}` : ''}`);
    if (a.dump) {
      const frames = [];
      for (let f = 0; f < n; f++) {
        const r = root(f), pts = [];
        for (let b = 0; b < 17; b++) pts.push(joint(data, f, b, rig));
        for (const b of [I.footL, I.footR]) { const h = rig.bones[b].head; pts.push(xf(data, (f * rig.nb + b) * 12, [h[0], 0.02, h[2] + 0.19])); }
        frames.push(pts.map((p) => [p[0] + r[0], p[1] + r[1], p[2] + r[2]].map((v) => +v.toFixed(3))));
      }
      fs.writeFileSync(path.join(a.dump, c.name + '.json'), JSON.stringify({ name: c.name, note: `${c.kind} ${c.src}${clip.air ? ' air ' + clip.air : ''}`, frames, obstacles: clip.ob ? [clip.ob] : [] }));
    }
  }
  const total = parts.reduce((s, p) => s + p.length, 0);
  const buf = Buffer.alloc(total * 2);
  let o = 0;
  for (const p of parts) for (let i = 0; i < p.length; i++, o += 2) buf.writeUInt16LE(half(p[i]), o);
  if (a.dry || only) { console.log(`\nnothing written (${row} frames, ${(buf.length / 1024).toFixed(0)} kB)`); return; }
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, `${file}.bin`), buf);
  fs.writeFileSync(path.join(outDir, `${file}.json`), JSON.stringify({ nb: rig.nb, fps: FPS, clips }) + '\n');
  console.log(`\nwrote ${path.relative(ROOT, path.join(outDir, `${file}.bin`))} (${row} frames, ${(buf.length / 1024).toFixed(0)} kB) and ${file}.json`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
