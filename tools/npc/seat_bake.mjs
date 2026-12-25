// Those who sit (Kobina, 24 Dec 2026: "the sitting pose at the beach is only one, please get some more"; docs/worklog/
// moves-share-session.md): what the upper body does and how the legs are, apart, so that any of the one goes with any of the
// other that fits, on a seat of any height.
//
//   node tools/npc/seat_bake.mjs [--dry] [--out=public/data/v1/npc/src]
//
// Writes seat.bin (float32, as mixamo.bin) and seat.json { nb, clips: [{ name, row, len, who, on, legs, behind, ... }], legs: [{
// name, from, feet }] }:
//   an upper body    its hip joints held where they are at rest in every frame, as if nobody had sat down: the game lowers the
//                    person onto the seat (wasm/accra-sim seat.rs). Its own legs are left out. So a standing motion (the phone,
//                    a drink) does for the seated as well, with no rows of its own.
//   a pair of legs   for each foot: whether it stands on the floor, where its ankle is from the middle of the hip joints (its
//                    height from the floor when it stands there, else from the joints), which way the knee points, how the foot
//                    is turned. wasm/accra-clips seat.rs bends each body's own legs to it, for each height of seat.
//
// From Mixamo's captures (downloaded 25 Dec 2026) and Microsoft's Rocketbox (tools/npc/mocap/SOURCES.md), a still pose of
// Mixamo's given breath here.
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, args, loadRig, xf } from './gait_bake.mjs';
import { FBX, bakeClip, boneScales, loadMixamo } from './mixamo_bake.mjs';
import { load } from './mocap/load.mjs';

const THREE = await import(path.join(ROOT, 'node_modules/three/build/three.module.js'));
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), TAU = Math.PI * 2, RAD = Math.PI / 180;
const rig = loadRig(), scales = boneScales(rig), NB = rig.nb, W = NB * 12, I = rig.index;
const LEG = /UpLeg|Leg$|Foot|Toe/, ease = (x) => { const u = Math.min(1, Math.max(0, x)); return u * u * (3 - 2 * u); };

// who: m, w (men, women), o (the old alone), any; on: chair (any seat), back (one with a back to lean on), table (the hands on
// it: `hands` puts the wrists there), ground; legs: the pairs that go with it, the likeliest first.
//   from   [source, take, first frame, last]: played round as Mixamo's loops are, or there and back (`back`), or a round found
//          in it (`cycle` [least, most] frames), or one frame that breathes (`still`)
//   lean   the trunk tipped ahead by so many degrees about the hips, the head less
//   hands  the wrists' mean places from the hip joints [out, up, ahead], or only one of them
const RB = 'rocketbox', MX = 'mixamo';
const FLAT = ['flat', 'ahead', 'one'], EASY = ['flat', 'ahead', 'one', 'ankles', 'tucked'], CLOSE = ['close', 'closeBack', 'over', 'ankles'];
// the table's top over the hip joints, for the tall tables (0.753 m) and the low (0.652), and how far ahead of them its edge is
export const TABLE = { up: [0.26, 0.12], edge: 0.35 };
// (a wrist on the table: out, how far in from the edge, over which of the two tables)
const ON = (x, z = 0.08) => (low) => [x, TABLE.up[low] + 0.035, TABLE.edge + z];
export const UPPER = [
  { name: 'sitTable', from: [RB, 'm-sit-table-idle-neutral-01', 930, 1000], back: true, who: 'm', on: 'table', lean: 9, hands: { L: ON(0.09), R: ON(-0.11) }, legs: FLAT },
  { name: 'sitTableF', from: [RB, 'f-sit-table-idle-neutral-01', 300, 360], back: true, who: 'w', on: 'table', lean: 15, hands: { L: ON(0.07), R: ON(-0.09) }, legs: ['over', 'close', 'ankles'] },
  { name: 'sitThink', from: [RB, 'm-sit-table-gestic-thoughtful', 150, 215], back: true, who: 'any', on: 'table', lean: 3, hands: { L: ON(0.04) }, legs: ['flat', 'ankles', 'one'] },
  { name: 'sitTold', from: [RB, 'm-sit-table-idle-neutral-01', 560, 640], back: true, who: 'any', on: 'table', lean: 9, hands: { L: ON(0.12, 0.08), R: ON(-0.12, 0.12) }, legs: ['ahead', 'ankles', 'one'] },
  { name: 'sitEat', from: [RB, 'f-sit-table-idle-neutral-01', 420, 470], back: true, who: 'any', on: 'table', lean: 14, eat: 150, hands: { L: ON(0.17, 0.07), R: ON(-0.05, 0.08) }, legs: ['flat', 'one', 'tucked'] },
  { name: 'sitCall', from: [MX, 'seatAsk'], who: 'any', on: 'table', lean: 12, hands: { L: ON(0.12, 0.07) }, legs: ['flat', 'one'], few: true },
  { name: 'sitTalk', from: [MX, 'seatTalk2', 60, 700], cycle: [100, 150], who: 'any', on: 'chair', legs: ['overR', 'flat', 'one', 'close'] },
  { name: 'sitTell', from: [MX, 'seatTalk2', 700, 1300], cycle: [100, 150], who: 'any', on: 'chair', legs: ['ahead', 'overR', 'close', 'one'] },
  { name: 'sitArmBack', from: [MX, 'seatTalk'], who: 'm', on: 'back', legs: ['one', 'ahead', 'calf'] },
  { name: 'sitLaugh', from: [MX, 'seatLaugh'], who: 'any', on: 'chair', legs: ['one', 'flat', 'close'] },
  { name: 'sitClap', from: [MX, 'seatClap'], who: 'any', on: 'chair', legs: ['flat', 'ankles', 'close'], music: true },
  { name: 'sitCheer', from: [MX, 'seatCheer'], who: 'm', on: 'chair', legs: ['flat', 'one'], music: true, few: true },
  { name: 'sitWait', from: [MX, 'seatWait'], who: 'any', on: 'chair', legs: ['flat', 'close', 'one'] },
  { name: 'sitRub', from: [MX, 'seatRub'], who: 'any', on: 'chair', lean: -8, legs: ['one', 'flat', 'close'] },
  { name: 'sitElbows', from: [MX, 'seatElbows'], still: 0, who: 'm', on: 'chair', legs: ['flat', 'wide'] },
  { name: 'sitOverKnee', from: [MX, 'seatFCross'], still: 0, who: 'w', on: 'chair', legs: ['overF'] },
  { name: 'sitHugKnee', from: [MX, 'seatFKnee'], still: 0, who: 'w', on: 'back', lean: 13, legs: ['knee'], few: true },
  { name: 'sitAnkleOver', from: [MX, 'seatLeftOver'], still: 0, who: 'm', on: 'back', lean: 13, legs: ['calf'] },
  { name: 'sitHandsHead', from: [MX, 'seatHandsHead'], still: 0, who: 'm', on: 'back', lean: 24, legs: ['ankles', 'ahead', 'overR'] },
  { name: 'sitArmsBack', from: [MX, 'seatArms'], still: 0, who: 'any', on: 'chair', legs: ['tucked', 'ankles', 'close'] },
  { name: 'sitLap', from: [MX, 'seatCrossed'], who: 'any', on: 'back', legs: ['overL', 'close', 'ankles'] },
  { name: 'sitChair', from: [RB, 'm-sit-chair-idle-relaxed-01', 180, 240], back: true, who: 'm', on: 'back', legs: ['ankles', 'ahead', 'wide'] },
  { name: 'sitChairF', from: [RB, 'f-sit-chair-idle-relaxed-01', 500, 560], back: true, who: 'w', on: 'back', legs: ['close', 'ankles', 'closeBack'] },
  { name: 'sitOld', from: [MX, 'seatWait', 0, 100], back: true, who: 'o', on: 'chair', lean: 4, legs: ['flat', 'close', 'ankles'] },
  { name: 'gndIdle', from: [MX, 'groundIdle'], who: 'any', on: 'ground', legs: ['gndFold'] },
  { name: 'gndKnees', from: [MX, 'groundKnees'], still: 0, who: 'any', on: 'ground', legs: ['gndKnees'] },
  { name: 'gndLean', from: [MX, 'groundRecline'], yaw: 90, who: 'any', on: 'ground', legs: ['gndLong', 'gndOut'] },
  { name: 'gndCross', from: [MX, 'seatWait', 20, 70], back: true, who: 'any', on: 'ground', lean: 6, hands: { L: [0.16, 0.12, 0.25], R: [-0.16, 0.12, 0.25] }, legs: ['gndCross', 'gndOut'] },
];
// (each at a table again for the low ones, its arms alone another; no knees over one another under those)
UPPER.push(...UPPER.filter((c) => c.on === 'table' && !/Think|Call/.test(c.name)).map((c) => ({ ...c, name: c.name + 'Low', low: true, lean: c.lean + 9, legs: [...c.legs.filter((l) => !/^over|calf|knee/.test(l)), ...(c.who === 'w' ? ['closeBack'] : [])] })));
// the legs: from a take's frame, or by hand: each foot [out, ahead, up (0: on the floor), the knee's way out, the toes' way out in
// degrees, the heel raised in degrees]
const P = (l, r, more = {}) => ({ hand: [l, r], ...more });
export const LEGS = [
  { name: 'flat', ...P([0.125, 0.36, 0, 0.12, 9, 0], [0.13, 0.33, 0, 0.14, 11, 0]) },
  { name: 'ahead', ...P([0.13, 0.52, 0, 0.16, 14, 0], [0.12, 0.47, 0, 0.12, 12, 0]) },
  { name: 'one', ...P([0.13, 0.47, 0, 0.14, 13, 0], [0.12, 0.17, 0, 0.1, 6, 26]) },
  { name: 'ankles', ...P([-0.045, 0.53, 0.045, 0.32, 16, 0], [-0.05, 0.5, 0, 0.32, 14, 0], { crossed: true }) },
  { name: 'tucked', ...P([0.09, 0.1, 0, 0.08, 4, 34], [0.11, 0.13, 0, 0.1, 6, 30]) },
  { name: 'wide', ...P([0.27, 0.33, 0, 0.6, 24, 0], [0.28, 0.31, 0, 0.62, 26, 0]) },
  { name: 'close', ...P([0.075, 0.33, 0, 0.0, 3, 0], [0.072, 0.36, 0, 0.0, 2, 0]), narrow: true },
  { name: 'closeBack', ...P([0.15, 0.24, 0, 0.1, 8, 12], [-0.015, 0.27, 0, -0.1, -8, 8]), narrow: true },
  { name: 'over', from: [RB, 'f-sit-table-idle-neutral-01', 330], narrow: true },
  { name: 'overR', from: [MX, 'seatTalk2', 100] },
  { name: 'overL', from: [MX, 'seatCrossed', 20] },
  { name: 'overF', from: [MX, 'seatFCross', 0] },
  { name: 'knee', from: [MX, 'seatFKnee', 0] },
  { name: 'calf', from: [MX, 'seatLeftOver', 0] },
  { name: 'gndFold', from: [MX, 'groundIdle', 20], ground: true },
  { name: 'gndKnees', from: [MX, 'groundKnees', 0], ground: true },
  { name: 'gndLong', from: [MX, 'groundRecline', 20], yaw: 90, ground: true },
  { name: 'gndCross', ...P([-0.12, 0.27, 0.0, 1.5, 70, 0], [-0.1, 0.38, 0.0, 1.5, 70, 0]), ground: true, flatFeet: false },
  // (straight out and together, the heels on the ground: the one way somebody in a skirt sits on a mat)
  { name: 'gndOut', ...P([0.068, 0.735, 0, 0.05, 8, -68], [0.066, 0.75, 0, 0.05, 10, -64]), ground: true, narrow: true },
];

// ---- a take, worked on before the bake

const copy = (f) => Object.fromEntries(Object.entries(f).map(([k, b]) => [k, { p: b.p.clone(), q: b.q.clone() }]));
const mixed = (a, b, w) => Object.fromEntries(Object.entries(a).map(([k, x]) => [k, { p: x.p.clone().lerp(b[k].p, w), q: x.q.clone().slerp(b[k].q, w) }]));
const hipsOf = (f) => f.LeftUpLeg.p.clone().add(f.RightUpLeg.p).multiplyScalar(0.5);
const files = new Map();
function file(source, name) {
  const key = source + '/' + name;
  if (!files.has(key)) {
    const mx = source === MX ? loadMixamo(path.join(FBX, name + '.fbx')) : load(source, name, {});
    // (a Rocketbox take's floor is where its feet are at their lowest)
    if (source !== MX) { let g = Infinity; for (const f of mx.frames) for (const s of ['Left', 'Right']) g = Math.min(g, f[s + 'Toe_End']?.p.y ?? f[s + 'Foot'].p.y); for (const f of mx.frames) for (const b of Object.values(f)) b.p.y -= g; }
    files.set(key, mx);
  }
  return files.get(key);
}
/** all of a frame's bones that pass `of` turned by `q` about `at` */
function turn(f, of, q, at) { for (const [k, b] of Object.entries(f)) if (of(k)) { b.p.sub(at).applyQuaternion(q).add(at); b.q.premultiply(q); } }

/** one hand's wrist moved by `d`, the elbow turning about the line from shoulder to wrist as it was; what it could not reach (m) */
function handBy(f, side, d, k) {
  const A = f[side + 'Arm'], B = f[side + 'ForeArm'], H = f[side + 'Hand'], a = A.p.distanceTo(B.p), b = B.p.distanceTo(H.p), Wr = H.p.clone().add(d);
  const to = Wr.clone().sub(A.p), far = to.length(), L = Math.min(far, (a + b) * 0.995), u = to.normalize(), pole = B.p.clone().sub(A.p);
  pole.addScaledVector(u, -pole.dot(u)).normalize();
  const x = (a * a - b * b + L * L) / (2 * L), K = A.p.clone().addScaledVector(u, x).addScaledVector(pole, Math.sqrt(Math.max(a * a - x * x, 0))), E = A.p.clone().addScaledVector(u, L);
  const by = (g, p, q) => g.q.premultiply(new THREE.Quaternion().setFromUnitVectors(p.normalize(), q.normalize()));
  const h0 = H.p.clone();
  by(A, B.p.clone().sub(A.p), K.clone().sub(A.p)); by(B, H.p.clone().sub(B.p), E.clone().sub(K));
  B.p.copy(K);
  for (const n of Object.keys(f)) if (n.startsWith(side + 'Hand')) f[n].p.add(E).sub(h0);
  return (far - L) / k;
}

function take(c, by = {}) {
  const mx = file(c.from[0], c.from[1]), k = mx.rest.Hips.p.y / rig.bones[I.hips].head[1];
  let fr;
  if (c.still !== undefined) {
    // (a breath every four seconds, a glance about between)
    const n = 120;
    fr = Array.from({ length: n }, (_, i) => {
      const f = copy(mx.frames[c.still]), u = i / n, side = V(1, 0, 0), up = (b) => /Spine|Neck|Head|Shoulder|Arm|Hand/.test(b);
      turn(f, up, new THREE.Quaternion().setFromAxisAngle(side, -0.9 * RAD * Math.sin(TAU * u)), hipsOf(f));
      const head = (b) => /^(Neck|Head)/.test(b), t = 9 * Math.sin(TAU * u + 0.6) * RAD;
      turn(f, head, new THREE.Quaternion().setFromAxisAngle(UP, t), f.Neck.p.clone());
      turn(f, head, new THREE.Quaternion().setFromAxisAngle(side, (1.2 * Math.sin(TAU * u) + 2.5 * Math.sin(TAU * u + 2)) * RAD), f.Neck.p.clone());
      return f;
    });
  } else {
    fr = mx.frames.slice(c.from[2] ?? 0, (c.from[3] ?? mx.n - 1) + 1).map(copy);
    if (c.back) fr = [...fr, ...fr.slice(1, -1).reverse().map(copy)];
    else if (c.cycle) {
      const K = ['LeftHand', 'RightHand', 'LeftForeArm', 'RightForeArm', 'Head', 'Spine2'], M = 14, pts = fr.map((f) => K.map((b) => f[b].p));
      let best = null;
      for (let i = M + 2; i + c.cycle[0] < fr.length - 3; i += 2) for (let l = c.cycle[0]; l <= c.cycle[1] && i + l < fr.length - 3; l++) {
        let e = 0;
        for (const o of [-3, 0, 3]) for (let b = 0; b < K.length; b++) e += pts[i + o][b].distanceToSquared(pts[i + l + o][b]);
        // (a stretch where the hands do something)
        if (e > (best?.e ?? Infinity) * 1.5) continue;
        let go = 0;
        for (let f = i; f < i + l; f += 6) go = Math.max(go, pts[f][1].distanceTo(pts[i][1]), pts[f][0].distanceTo(pts[i][0]));
        if (go / k < 0.12) continue;
        if (!best || e < best.e) best = { e, i, l };
      }
      const { i, l } = best;
      fr = Array.from({ length: l }, (_, q) => (q < l - M ? fr[i + q] : mixed(fr[i + q], fr[i + q - l], ease((q - (l - M) + 1) / (M + 1)))));
      console.log(`  ${c.name}: a round from ${(c.from[2] ?? 0) + i}, ${l} frames, off by ${(Math.sqrt(best.e / 18) / k * 100).toFixed(1)} cm`);
    } else fr.pop();                                                  // (a loop's last frame is its first again)
  }
  // ---- the hips: faced ahead on the whole, their joints at one place
  const yaws = fr.map((f) => { const d = f.LeftUpLeg.p.clone().sub(f.RightUpLeg.p); return Math.atan2(-d.z, d.x); });
  const yaw = Math.atan2(yaws.reduce((a, y) => a + Math.sin(y), 0), yaws.reduce((a, y) => a + Math.cos(y), 0));
  const back = new THREE.Quaternion().setFromAxisAngle(UP, c.yaw === undefined ? -yaw : c.yaw * RAD);
  for (const f of fr) { turn(f, () => true, back, hipsOf(f)); const h = hipsOf(f); for (const b of Object.values(f)) { b.p.x -= h.x; b.p.z -= h.z; } }
  if (c.lean) for (const f of fr) {
    const h = hipsOf(f), q = (a) => new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), a * RAD);
    turn(f, (b) => b === 'Hips' || /Spine|Neck|Head|Shoulder|Arm|Hand/.test(b), q(c.lean * 0.4), h);
    turn(f, (b) => /Spine|Neck|Head|Shoulder|Arm|Hand/.test(b), q(c.lean * 0.6), (f.Spine ?? f.Spine1).p.clone());
    turn(f, (b) => /^(Neck|Head)/.test(b), q(-c.lean * 0.7), f.Neck.p.clone());
  }
  for (const [s, side] of [['L', 'Left'], ['R', 'Right']]) {
    const at = c.hands?.[s], to = typeof at === 'function' ? at(c.low ? 1 : 0) : at;
    if (!to) continue;
    const mean = V();
    for (const f of fr) mean.add(f[side + 'Hand'].p.clone().sub(hipsOf(f)));
    const d = V(...to).add(V(...(by[s] ?? [0, 0, 0]))).multiplyScalar(k).sub(mean.multiplyScalar(1 / fr.length));
    for (const f of fr) handBy(f, side, d, k);
  }
  if (c.eat) {
    // (food to the mouth with the right hand and back, twice a round, the head coming to meet it; the round as long as `eat`)
    const n = c.eat, src = fr;
    fr = Array.from({ length: n }, (_, i) => {
      const f = copy(src[Math.round((i / n) * src.length) % src.length]), u = (i / n) * 2 % 1, w = ease((u - 0.3) / 0.2) * (1 - ease((u - 0.62) / 0.2));
      const nod = new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), (9 - 3 * w) * RAD);
      turn(f, (b) => /^(Neck|Head)/.test(b), nod, f.Neck.p.clone());
      const mouth = f.Head.p.clone().add(V(-0.03, 0.0, 0.16).multiplyScalar(k)), H = f.RightHand.p.clone(), at = mouth.clone().add(V(-0.05, -0.1, 0.09).multiplyScalar(k));
      const stir = V(0.02 * Math.sin(TAU * 3 * u), 0, 0.015 * Math.cos(TAU * 3 * u)).multiplyScalar(k * (1 - w));
      const d = at.sub(H).multiplyScalar(w).add(stir);
      d.y += Math.sin(Math.PI * w) * 0.03 * k;
      handBy(f, 'Right', d, k);
      // (the hand turned to the face as it comes up)
      turn(f, (b) => b.startsWith('RightHand'), new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), 55 * w * RAD).multiply(new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), -70 * w * RAD)), f.RightHand.p.clone());
      return f;
    });
  }
  return { rest: mx.rest, frames: [...fr, copy(fr[0])], n: fr.length + 1 };
}

const at = (d, f, b, p) => xf(d, (f * NB + I[b]) * 12, p ?? rig.bones[I[b]].head);
const REST = [0, 1, 2].map((k) => (rig.bones[I.thighL].head[k] + rig.bones[I.thighR].head[k]) / 2);

/** baked, the hip joints' middle at its place at rest in every frame, the legs hanging straight (they are not used) */
function upper(c) {
  // (the rig's arms and trunk are not as long as the actor's: where its wrists come out is measured, and the hands sent on by
  // what is missing)
  const by = { L: [0, 0, 0], R: [0, 0, 0] };
  let mx, data, off = 0;
  for (let go = 0; go < (c.hands ? 5 : 1); go++) {
    mx = take(c, by); ({ data } = bakeClip({ name: c.name, kind: 'fixed' }, rig, scales, mx)); off = 0;
    for (const [s, to] of Object.entries(c.hands ?? {})) {
      const want = typeof to === 'function' ? to(c.low ? 1 : 0) : to, got = [0, 0, 0];
      let m = 0;
      for (let f = 0; f < mx.n - 1; f++) {
        if (c.eat && s === 'R' && (f / (mx.n - 1)) * 2 % 1 > 0.28) continue;
        const l = at(data, f, 'thighL'), r = at(data, f, 'thighR'), h = at(data, f, 'hand' + s);
        for (let k = 0; k < 3; k++) got[k] += h[k] - (l[k] + r[k]) / 2;
        m++;
      }
      const d = want.map((v, k) => v - got[k] / m);
      off = Math.max(off, Math.hypot(...d));
      by[s] = by[s].map((v, k) => v + d[k]);
    }
  }
  if (off > 0.004) console.log(`  ${c.name}: a hand is ${(off * 100).toFixed(1)} cm off where it should be`);
  const n = mx.n - 1, d = data.slice(0, n * W);
  let behind = -1, low = 1;
  for (let f = 0; f < n; f++) {
    const l = at(d, f, 'thighL'), r = at(d, f, 'thighR'), m = [0, 1, 2].map((k) => (l[k] + r[k]) / 2 - REST[k]);
    for (let b = 0; b < NB - 1; b++) for (let k = 0; k < 3; k++) d[(f * NB + b) * 12 + k * 4 + 3] -= m[k];
    // (how far behind the hip joints the back and the elbows go: the chair's back is past them)
    behind = Math.max(behind, -at(d, f, 'chest')[2] + 0.1, -at(d, f, 'upperArmL')[2] + 0.06, -at(d, f, 'upperArmR')[2] + 0.06);
    low = Math.min(low, at(d, f, 'handL')[1] - REST[1], at(d, f, 'handR')[1] - REST[1]);
    for (const b of ['thighL', 'shinL', 'footL', 'thighR', 'shinR', 'footR']) { const o = (f * NB + I[b]) * 12; d.fill(0, o, o + 12); d[o] = d[o + 5] = d[o + 10] = 1; }
  }
  return { d, n, behind };
}

/** the turn of a skinning matrix */
function turnOf(d, f, b) { const o = (f * NB + I[b]) * 12; return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().set(d[o], d[o + 1], d[o + 2], 0, d[o + 4], d[o + 5], d[o + 6], 0, d[o + 8], d[o + 9], d[o + 10], 0, 0, 0, 0, 1)); }
/** a pair of legs' two feet: [on the floor, out (to the person's left), up, ahead, the knee's way (x, y, z), the foot's turn (x, y, z, w)] */
function legs(l) {
  const out = [];
  let from = l.ground ? 0.1 : 0.49;
  if (l.from) {
    const mx = file(l.from[0], l.from[1]), f0 = copy(mx.frames[l.from[2]]), d0 = f0.LeftUpLeg.p.clone().sub(f0.RightUpLeg.p);
    turn(f0, () => true, new THREE.Quaternion().setFromAxisAngle(UP, l.yaw === undefined ? -Math.atan2(-d0.z, d0.x) : l.yaw * RAD), hipsOf(f0));
    const { data: d } = bakeClip({ name: l.name, kind: 'fixed' }, rig, scales, { rest: mx.rest, frames: [f0, copy(f0)], n: 2 });
    const L = V(...at(d, 0, 'thighL')), R = V(...at(d, 0, 'thighR')), mid = L.clone().add(R).multiplyScalar(0.5);
    from = mid.y;
    for (const [s, hip] of [['L', L], ['R', R]]) {
      const knee = V(...at(d, 0, 'shin' + s)), foot = V(...at(d, 0, 'foot' + s)), u = foot.clone().sub(hip).normalize(), pole = knee.clone().sub(hip);
      pole.addScaledVector(u, -pole.dot(u)).normalize();
      const sole = Math.min(...[-0.055, 0.19].map((z) => at(d, 0, 'foot' + s, [rig.bones[I['foot' + s]].head[0], 0, rig.bones[I['foot' + s]].head[2] + z])[1]));
      const down = sole < 0.05 || l.ground, q = turnOf(d, 0, 'foot' + s);
      out.push([down ? 1 : 0, foot.x - mid.x, down ? foot.y - Math.max(0, sole) : foot.y - mid.y, foot.z - mid.z, ...pole.toArray(), ...q.toArray()]);
    }
  } else for (const [i, [x, z, y, knee, toes, heel]] of l.hand.entries()) {
    const s = i ? -1 : 1, h = rig.bones[I.footL].head[1];
    const q = new THREE.Quaternion().setFromAxisAngle(UP, toes * s * RAD).multiply(new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), heel * RAD));
    if (l.name === 'gndCross') q.multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), 55 * s * RAD));
    // (its ankle's height with the toe's tip on the floor and the heel raised)
    const up = Math.max(0, ...[-0.055, 0.19].map((zz) => -V(0, -h, zz).applyQuaternion(q).y));
    out.push([1, l.crossed && i === 0 ? x : x * s, l.name === 'gndCross' ? 0.06 : up + y, z, ...V(knee * s, l.ground ? 0.35 : 0.9, l.ground ? 0.25 : 0.6).normalize().toArray(), ...q.toArray()]);
  }
  return { from: +from.toFixed(4), feet: out.map((f) => f.map((v) => +v.toFixed(4))) };
}

const a = args(), dir = path.resolve(ROOT, a.out ?? 'public/data/v1/npc/src'), parts = [], clips = [];
let row = 0;
for (const c of UPPER) {
  const { d, n, behind } = upper(c);
  let most = 0, wrap = 0;
  for (let f = 0; f < n; f++) for (const b of ['handL', 'handR', 'head']) { const p = at(d, f, b), q = at(d, (f + 1) % n, b), s = Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) * 30; if (f + 1 < n) most = Math.max(most, s); else wrap = Math.max(wrap, s); }
  const hand = (s) => at(d, 0, 'hand' + s).map((v, k) => (v - REST[k]).toFixed(2)).join(' ');
  clips.push({ name: c.name, row, len: n, kind: 'loop', stride: 0, who: c.who, on: c.on, legs: c.legs, behind: +behind.toFixed(3), ...(c.music ? { music: true } : {}), ...(c.few ? { few: true } : {}), ...(c.low ? { low: true } : {}), src: `${c.from[0] === MX ? "Mixamo's" : "Rocketbox's"} ${c.from[1]}` });
  parts.push(d); row += n;
  console.log(`${c.name.padEnd(13)} ${String(n).padStart(4)} frames, behind ${behind.toFixed(2)}, wrists ${hand('L')} | ${hand('R')}, fastest ${most.toFixed(1)} m/s, round by ${wrap.toFixed(1)}`);
}
const pairs = LEGS.map((l) => ({ name: l.name, ground: !!l.ground, narrow: !!l.narrow, ...legs(l) }));
for (const p of pairs) console.log(p.name.padEnd(10), p.from.toFixed(2), p.feet.map((f) => `${f[0] ? 'floor' : 'air  '} ${f.slice(1, 4).map((v) => v.toFixed(2)).join(' ')}`).join('   '));
if (!a.dry) {
  fs.writeFileSync(path.join(dir, 'seat.bin'), Buffer.concat(parts.map((p) => Buffer.from(p.buffer, p.byteOffset, p.byteLength))));
  fs.writeFileSync(path.join(dir, 'seat.json'), JSON.stringify({ nb: NB, clips, legs: pairs }) + '\n');
}
