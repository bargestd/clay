// Fists, things held and the phone (Kobina, 25 Dec 2026: "holding (left hand, right hand, or both) and looking at phone or
// not", "holding phone by ear", "fight moves (+ defence: blocking dodging)", "shooting moves with rifle or hand gun",
// "hitting with wood or baton"): what wasm/accra-phys/src/hands.rs plays, and the street's calls and texting.
//
// From Mixamo's motion capture (FBX, without skin, 30 frames a second, no keyframe reduction; downloaded 25 Dec 2026, out of
// git in tools/npc/mixamo/fbx), facing as the capture's own front has it: a fighter stands side on. The strokes of a bat and of a
// baton are cut from Mixamo's two club combos (both hands on the bat; one on the baton): of the right arm only how the fist closes on
// the handle is ours (wasm/accra-phys/src/grip.rs). Ready and guarding with one are a fighter's stand with the right arm posed. The left
// hand is where the capture has it, and the game puts it on the handle where both hold. The guns' clips give the stand and the trunk; the game puts the gun at the eye
// and both hands on it.
//
//   node tools/npc/hands_bake.mjs [--dry] [--out=public/data/v1/npc/src] [--sticks=<file.json>]
//
// Writes hands.bin (float32) and hands.json, the player's (clips.py game), and calls.bin and calls.json, the street's (clips.py
// street): { nb, fps, clips: [{ name, row, len, kind, stride, whole, path?, marks?, src }] }. marks: a blow's contact frame, what
// lands (0 the left hand, 1 the right, 2 the right foot, 3 what the right hand holds) and where, x, y, z.
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, args, loadRig } from './gait_bake.mjs';
import { FBX, bakeClip, boneScales, frame, loadMixamo, turnBetween } from './mixamo_bake.mjs';
import { V } from './poser.mjs';
import { cycle } from './takes.mjs';

const THREE = await import(path.join(ROOT, 'node_modules/three/build/three.module.js'));
const rig = loadRig(), scales = boneScales(rig), NB = rig.nb, W = NB * 12, I = rig.index, MX = "Mixamo's ";
const H = (n) => V(...rig.bones[I[n]].head), file = (n) => loadMixamo(path.join(FBX, n + '.fbx'));
const bake = (c, src = null) => { const r = bakeClip(c, rig, scales, src); if (r.fail.length) console.log(`  ${c.name}: ${r.fail.join('; ')}`); return r; };

// ---- a baked frame read and written again
const turnAt = (d, f, b) => { const o = (f * NB + I[b]) * 12, s = 1 / scales[I[b]], m = new THREE.Matrix4(); m.set(d[o] * s, d[o + 1] * s, d[o + 2] * s, 0, d[o + 4] * s, d[o + 5] * s, d[o + 6] * s, 0, d[o + 8] * s, d[o + 9] * s, d[o + 10] * s, 0, 0, 0, 0, 1); return new THREE.Quaternion().setFromRotationMatrix(m); };
const placeAt = (d, f, b, h = H(b)) => { const o = (f * NB + I[b]) * 12; return V(...[0, 1, 2].map((r) => d[o + r * 4] * h.x + d[o + r * 4 + 1] * h.y + d[o + r * 4 + 2] * h.z + d[o + r * 4 + 3])); };
const put = (d, f, b, q, p) => {
  const o = (f * NB + I[b]) * 12, m = new THREE.Matrix4().makeRotationFromQuaternion(q).elements, s = scales[I[b]], h = H(b);
  for (let r = 0; r < 3; r++) { const [x, y, z] = [m[r] * s, m[4 + r] * s, m[8 + r] * s]; d[o + r * 4] = x; d[o + r * 4 + 1] = y; d[o + r * 4 + 2] = z; d[o + r * 4 + 3] = p.getComponent(r) - (x * h.x + y * h.y + z * h.z); }
};
/** the same the other way round: left for right */
function mirrored(d, n) {
  const out = new Float32Array(n * W);
  for (let f = 0; f < n; f++) for (const b of rig.bones) {
    const from = b.name.endsWith('L') ? b.name.slice(0, -1) + 'R' : b.name.endsWith('R') ? b.name.slice(0, -1) + 'L' : b.name, i = (f * NB + I[from]) * 12, o = (f * NB + I[b.name]) * 12;
    for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) out[o + r * 4 + c] = d[i + r * 4 + c] * ((r === 0) !== (c === 0) ? -1 : 1);
  }
  return out;
}

// ---- a fist round a handle (wasm/accra-phys/src/grip.rs: the right hand's, the mirror of its left)
const FIST = V(0.0174, -0.0787, -0.0074), ACROSS = V(-0.72989, 0.14998, -0.6669).normalize(), BENDS = 1.05, ROLLS = 1.6;
/** an angle told again as the one nearest `was`, whole turns of `round` apart: what turns goes on turning, it never jumps back */
const nearest = (v, was, round) => (was === undefined ? v : v + Math.round((was - v) / round) * round);
/** the right arm of frame `f` with its fist at `at`, the handle's far end the way of `way`, the elbow towards `pole` turned
 *  `swivel` about the line from the shoulder to the hand; `was`: how far the forearm and the hand were turned the frame
 *  before, kept from call to call through one clip; `only`: nothing written, how it would be (radians) given back */
function grips(d, f, at, way, pole, was = {}, swivel = 0, only = false) {
  const shoulder = placeAt(d, f, 'upperArmR'), l1 = H('forearmR').distanceTo(H('upperArmR')), l2 = H('handR').distanceTo(H('forearmR'));
  let wrist = at.clone(), ua, fa, ha, elbow, turned = 0;
  for (let k = 0; k < 6; k++) {
    const to = wrist.clone().sub(shoulder), L = Math.min(Math.max(to.length(), Math.abs(l1 - l2) + 1e-3), (l1 + l2) * 0.995), u = to.normalize(), w = pole.clone().addScaledVector(u, -pole.dot(u)).normalize().applyAxisAngle(u, swivel);
    const x = (l1 * l1 - l2 * l2 + L * L) / (2 * L);
    elbow = shoulder.clone().addScaledVector(u, x).addScaledVector(w, Math.sqrt(Math.max(0, l1 * l1 - x * x)));
    wrist = shoulder.clone().addScaledVector(u, L);
    ua = turnBetween(frame(H('forearmR').sub(H('upperArmR')), V(0, 0, -1)), frame(elbow.clone().sub(shoulder), w));
    fa = turnBetween(frame(H('handR').sub(H('forearmR')), V(0, 0, -1)), frame(wrist.clone().sub(elbow), w));
    // (the forearm rolls as far as one does, then the wrist bends the rest of the way as far as a wrist bends)
    const along = wrist.clone().sub(elbow).normalize(), want = way.clone().negate(), flat = (v) => v.clone().addScaledVector(along, -v.dot(along)), n = flat(ACROSS.clone().applyQuaternion(fa)), m = flat(want);
    turned = nearest(Math.atan2(n.clone().cross(m).dot(along), n.dot(m)), was.turned, Math.PI * 2);
    const roll = new THREE.Quaternion().setFromAxisAngle(along, Math.max(-ROLLS, Math.min(ROLLS, turned)) * Math.min(1, m.length() * 3));
    const now = ACROSS.clone().applyQuaternion(fa).applyQuaternion(roll), by = new THREE.Quaternion().setFromUnitVectors(now, want), a = 2 * Math.acos(Math.min(1, by.w));
    ha = (a > BENDS ? new THREE.Quaternion().slerp(by, BENDS / a) : by).multiply(roll).multiply(fa);
    wrist = at.clone().sub(FIST.clone().applyQuaternion(ha));
  }
  if (only) return { turned, off: ACROSS.clone().negate().applyQuaternion(ha).angleTo(way), bent: ha.angleTo(fa.clone().premultiply(new THREE.Quaternion().setFromAxisAngle(wrist.clone().sub(elbow).normalize(), Math.max(-ROLLS, Math.min(ROLLS, turned))))) };
  // (half of what the hand turns about the forearm is the forearm's own)
  const rel = fa.clone().invert().multiply(ha), ax = H('handR').sub(H('forearmR')).normalize(), t = new THREE.Quaternion(rel.x, rel.y, rel.z, rel.w);
  let half = Math.atan2(t.x * ax.x + t.y * ax.y + t.z * ax.z, t.w);
  half = nearest(half, was.half ?? 0, Math.PI);
  Object.assign(was, { turned, half });
  const fore = fa.clone().multiply(new THREE.Quaternion().setFromAxisAngle(ax, half));
  put(d, f, 'upperArmR', ua, shoulder); put(d, f, 'forearmR', fore, elbow);
  put(d, f, 'handR', ha, elbow.clone().add(H('handR').sub(H('forearmR')).applyQuaternion(fa)));
}
// (the bat up over the right shoulder; fist, then the way of the bat)
// (held ready: the fist and the way of the bat, 24 cm clear of the middle of the head: a hat's brim reaches 19)
const READY = [-0.29, 1.19, 0.23, -0.48, 0.86, -0.18], POLE = V(-0.75, -0.6, -0.35), ELBOW = 0.87;
// (how a captured fist lies on what it holds, from the two-handed combo, where the line from one fist to the other is the bat: the same within
// 10 degrees all through)
const HANDLE = V(0.12, -0.14, 0.98).normalize();
/** where the elbow goes through a swing: the turn of it each frame, from where the capture has it, that leaves the forearm and the wrist the least
 *  to do, never far from the frame before (the least of it all, frame by frame) */
function elbows(d, n, at, pole) {
  const TO = 21, turn = (k) => (k - 10) * 0.09, cost = [], from = [];
  for (let f = 0; f < n; f++) {
    const [p, way] = at(f), own = Array.from({ length: TO }, (_, k) => {
      const g = grips(d, f, p, way, pole(f), {}, turn(k), true), over = Math.max(0, Math.abs(g.turned) - 1.2);
      return 6 * over * over + 8 * g.off * g.off + 0.6 * g.bent * g.bent + 0.8 * turn(k) ** 2;
    });
    if (!f) { cost.push(own); from.push([]); continue; }
    const back = own.map((_, k) => { let b = 0, least = Infinity; for (let j = 0; j < TO; j++) { const c = cost[f - 1][j] + 5 * (turn(k) - turn(j)) ** 2; if (c < least) { least = c; b = j; } } return [b, least]; });
    from.push(back.map((v) => v[0])); cost.push(own.map((c, k) => c + back[k][1]));
  }
  const way = new Array(n); way[n - 1] = cost[n - 1].indexOf(Math.min(...cost[n - 1]));
  for (let f = n - 1; f > 0; f--) way[f - 1] = from[f][way[f]];
  // (even: the steps it was found in smoothed away)
  let out = way.map(turn);
  for (let k = 0; k < 6; k++) out = out.map((v, f) => (out[Math.max(0, f - 1)] + 2 * v + out[Math.min(n - 1, f + 1)]) / 4);
  return out;
}
// ---- the takes
const clips = [], calls = [];
const add = (to, name, data, n, src, o = {}) => to.push({ name, data: data.subarray(0, n * W), n, kind: 'fixed', src, ...o });
const once = (name, f, from, to, src, o = {}) => { const r = bake({ name, file: f, kind: 'fixed', from, to, front: true }); add(clips, name, r.data, r.out.n, MX + src, o); return r; };
/** a take gone round: a cycle of it that begins within `from`, `long` frames */
const round = (to, name, f, from, long, src, o = {}) => { const r = bake({ name, kind: 'fixed', front: o.front ?? false }, cycle(file(f), from, long)); add(to, name, r.data, r.out.n - 1, MX + src, { kind: 'loop', ...o }); return r; };
const thereAndBack = (f, a, b) => { const mx = file(f), s = mx.frames.slice(a, b + 1); const frames = [...s, ...s.slice(1, -1).reverse(), s[0]]; return { rest: mx.rest, frames, n: frames.length }; };

const stand = round(clips, 'fightIdle', 'fightIdle', [0, 0], [88, 89], 'Bouncing Fight Idle', { front: true });
once('jab', 'jab', 6, 30, 'Punching', { hit: [17, 0] });
once('cross', 'cross', 14, 56, 'Cross Punch', { hit: [32, 1] });
once('hookL', 'hookL', 4, 36, 'Punching (a left hook)', { hit: [16, 0] });
once('hookR', 'hookR', 0, 30, 'Punching (a right hook)', { hit: [11, 1] });
once('uppercut', 'uppercut', 4, 40, 'Uppercut', { hit: [15, 0] });
once('elbow', 'elbow', 4, 46, 'Elbow Punching', { hit: [17, 1] });
once('kickFront', 'kickRear', 10, 54, 'Kicking', { hit: [29, 2] });
once('kickLow', 'kickLow', 2, 44, 'Mma Kick (low)', { hit: [17, 2] });
once('kickHigh', 'kickRound', 4, 48, 'Mma Kick (round)', { hit: [22, 2] });
{ const r = bake({ name: 'guard', kind: 'fixed', front: true }, thereAndBack('blockBody', 35, 42)); add(clips, 'guard', r.data, r.out.n - 1, MX + 'Body Block, the arms up, there and back', { kind: 'loop' }); }
once('block', 'blockBody', 30, 54, 'Body Block');
once('duck', 'blockLeft', 6, 38, 'Left Block');
const dodge = once('dodgeR', 'dodgeR', 2, 34, 'Dodging Right');
add(clips, 'dodgeL', mirrored(dodge.data, dodge.out.n), dodge.out.n, MX + 'Dodging Right, mirrored');
{ const r = bake({ name: 'dodgeBack', file: 'dodgeBack', kind: 'once', from: 8, to: 66 }); add(clips, 'dodgeBack', r.data, r.out.n, MX + 'Dodging Back', { kind: 'once', path: r.out.path, stride: r.out.dist }); }
once('hitHead', 'hitHeadA', 0, 28, 'Medium Hit To Head');
once('hitHead2', 'hitHeadB', 0, 30, 'Medium Hit To Head (the other side)');
once('hitBody', 'hitBody', 4, 46, 'Hit Reaction');

// ---- a bat or a baton (the fist's way and the bat's; posed on the punches)
const CLUB = ' (the right arm posed: tools/npc/hands_bake.mjs)';
{
  const wasIdle = {}, n = stand.out.n - 1, d = Float32Array.from(stand.data), c0 = placeAt(d, 0, 'chest');
  for (let f = 0; f < n; f++) grips(d, f, V(...READY.slice(0, 3)).add(placeAt(d, f, 'chest').sub(c0)), V(...READY.slice(3)).normalize(), POLE, wasIdle, ELBOW);
  add(clips, 'clubIdle', d, n, MX + 'Bouncing Fight Idle' + CLUB, { kind: 'loop' });
  const g = bake({ name: 'clubGuard', kind: 'fixed', front: true }, thereAndBack('blockBody', 35, 42)), e = Float32Array.from(g.data);
  for (let f = 0; f < g.out.n; f++) grips(e, f, V(-0.3, 1.4, 0.3), V(0.97, 0.2, 0.12).normalize(), POLE);
  add(clips, 'clubGuard', e, g.out.n - 1, MX + 'Body Block' + CLUB, { kind: 'loop' });
  // (the strokes: the captures' own, body, feet and all; of the right arm only how the fist lies on the handle is ours)
  const stroke = (name, f, from, to, hit) => {
    const r = bake({ name, file: f, kind: 'once', from, to, front: true }), was = {}, d = r.data, n = r.out.n;
    const at = [], poles = [];
    for (let g = 0; g < n; g++) {
      const q = turnAt(d, g, 'handR'), a = placeAt(d, g, 'upperArmR');
      at.push([placeAt(d, g, 'handR', H('handR').add(FIST)), HANDLE.clone().applyQuaternion(q)]);
      poles.push(placeAt(d, g, 'forearmR').sub(a));
    }
    const el = elbows(Float32Array.from(d), n, (g) => at[g], (g) => poles[g]);
    for (let g = 0; g < n; g++) grips(d, g, ...at[g], poles[g], was, el[g]);
    add(clips, name, d, n, MX + f + ' (the grip: tools/npc/hands_bake.mjs)', { kind: 'once', path: r.out.path, stride: r.out.dist, hit: [hit, 3], cut: from });
  };
  stroke('clubDown', 'Two Hand Club Combo', 33, 60, 46);
  stroke('clubSwing', 'Two Hand Club Combo', 72, 98, 85);
  stroke('clubBack', 'Two Hand Club Combo', 106, 129, 119);
  stroke('batonUp', 'One Hand Club Combo', 9, 29, 19);
  stroke('batonBack', 'One Hand Club Combo', 34, 52, 41);
  stroke('batonDown', 'One Hand Club Combo', 57, 77, 66);
}

// ---- guns: the stand and the trunk
round(clips, 'aimPistol', 'pistolIdle', [0, 0], [119, 120], 'Pistol Idle', { front: true });
round(clips, 'aimRifle', 'rifleAim', [0, 0], [92, 93], 'Rifle Aiming Idle', { front: true });
once('pistolWhip', 'pistolWhip', 8, 62, 'Pistol Whip', { hit: [27, 1] });

// ---- the phone: at the ear, in one hand, in both, held and not looked at
// (its middle from the hand's joint, the right hand at rest: pack_models.py phone_in_palm; the palm's frame: clips.py PALM)
const FINGERS = V(-0.0656, -0.9902, 0.123), PALM = V(0.9881, -0.0816, -0.1303), MID = FINGERS.clone().multiplyScalar(0.105).addScaledVector(PALM, 0.028);
/** the right hand of frame `f` with the phone at the ear: beside the head from the ear to the mouth's corner, its glass to the head; the elbow as it is */
function atEar(d, f) {
  const head = turnAt(d, f, 'head'), at = placeAt(d, f, 'head').add(V(-0.103, 0.052, 0.036).applyQuaternion(head)), S = placeAt(d, f, 'upperArmR');
  const ha = turnBetween(frame(FINGERS, PALM), frame(V(-0.1, 0.8, -0.6).normalize().applyQuaternion(head), V(0.96, 0.05, -0.25).applyQuaternion(head)));
  const wrist = at.sub(MID.clone().applyQuaternion(ha)), l1 = H('forearmR').distanceTo(H('upperArmR')), l2 = H('handR').distanceTo(H('forearmR'));
  const to = wrist.sub(S), L = Math.min(to.length(), (l1 + l2) * 0.995), u = to.normalize(), pole = placeAt(d, f, 'forearmR').sub(S), w = pole.addScaledVector(u, -pole.dot(u)).normalize(), x = (l1 * l1 - l2 * l2 + L * L) / (2 * L);
  const E = S.clone().addScaledVector(u, x).addScaledVector(w, Math.sqrt(Math.max(0, l1 * l1 - x * x))), end = S.clone().addScaledVector(u, L);
  const ua = turnBetween(frame(H('forearmR').sub(H('upperArmR')), V(0, 0, -1)), frame(E.clone().sub(S), w)), fa = turnBetween(frame(H('handR').sub(H('forearmR')), V(0, 0, -1)), frame(end.clone().sub(E), w));
  const rel = fa.clone().invert().multiply(ha), ax = H('handR').sub(H('forearmR')).normalize();
  let half = Math.atan2(rel.x * ax.x + rel.y * ax.y + rel.z * ax.z, rel.w);
  if (half > Math.PI / 2) half -= Math.PI; else if (half < -Math.PI / 2) half += Math.PI;
  put(d, f, 'upperArmR', ua, S); put(d, f, 'forearmR', fa.multiply(new THREE.Quaternion().setFromAxisAngle(ax, half)), E); put(d, f, 'handR', ha, end);
}
const called = (r) => { for (let f = 0; f < r.out.n; f++) atEar(r.data, f); return r; };
const ring = (name, f, from, long) => bake({ name, kind: 'fixed' }, cycle(file(f), from, long));
const callM = called(ring('callStand', 'phoneCall', [160, 400], [90, 130])), callF = called(ring('callStandF', 'phoneCallF', [84, 112], [96, 122]));
const textM = ring('textStand', 'textStand', [80, 500], [90, 130]), textF = ring('textStandF', 'textStandF', [40, 330], [120, 200]);
const PHONE = { kind: 'loop', prop: true, loose: true };
add(calls, 'callStand', callM.data, callM.out.n - 1, MX + 'Talking On A Cell Phone (the phone put to the ear)', { ...PHONE, planted: true });
add(calls, 'callStandF', callF.data, callF.out.n - 1, MX + 'Talking On Phone (the phone put to the ear)', { ...PHONE, planted: true });
add(calls, 'callStandL', mirrored(callM.data, callM.out.n), callM.out.n - 1, MX + 'Talking On A Cell Phone, mirrored', { ...PHONE, planted: true, left: true });
add(calls, 'textStand', textM.data, textM.out.n - 1, MX + 'Texting While Standing', { ...PHONE, planted: true, looks: ['handR', 'handL'] });
add(calls, 'textStandF', textF.data, textF.out.n - 1, MX + 'Texting', { ...PHONE, planted: true, looks: ['handR'] });
// (walking on a call, or with the phone in hand: the street's own walks, one arm the caller's, held against the chest; the
// phone comes to the ear wherever the walk has the head)
{
  const j = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/data/v1/npc/src/mixamo.json'))), raw = fs.readFileSync(path.join(ROOT, 'public/data/v1/npc/src/mixamo.bin'));
  const all = new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength)), take = (n) => { const c = j.clips.find((c) => c.name === n); return { c, d: all.slice(c.row * W, (c.row + c.len) * W) }; };
  const caller = (name, call) => {
    const { c, d } = take(name), chest = turnAt(call.data, 0, 'chest').invert(), arm = ['upperArmR', 'forearmR', 'handR'].map((b) => chest.clone().multiply(turnAt(call.data, 0, b)));
    for (let f = 0; f < c.len; f++) {
      const now = turnAt(d, f, 'chest'), q = arm.map((a) => now.clone().multiply(a)), S = placeAt(d, f, 'upperArmR'), E = S.clone().add(H('forearmR').sub(H('upperArmR')).applyQuaternion(q[0]));
      put(d, f, 'upperArmR', q[0], S); put(d, f, 'forearmR', q[1], E); put(d, f, 'handR', q[2], E.clone().add(H('handR').sub(H('forearmR')).applyQuaternion(q[1])));
      atEar(d, f);
    }
    return { c, d };
  };
  const m = caller('walk', callM), w = caller('walkF', callF), h = take('walk'), o = (c) => ({ ...PHONE, stride: c.stride });
  add(calls, 'walkCall', m.d, m.c.len, MX + 'walk, the arm of Talking On A Cell Phone', o(m.c));
  add(calls, 'walkCallF', w.d, w.c.len, MX + 'walk, the arm of Talking On Phone', o(w.c));
  // (mirrored with its walk, whose first step is then the other foot's)
  add(calls, 'walkCallL', mirrored(m.d, m.c.len), m.c.len, MX + 'walk, the arm of Talking On A Cell Phone, mirrored', { ...o(m.c), left: true });
  add(calls, 'walkHold', h.d, h.c.len, MX + 'walk, the phone in the hand', o(h.c));
}

// ---- out
const a = args(), out = path.resolve(ROOT, a.out ?? 'public/data/v1/npc/src'), drawn = {};
for (const [name, list] of [['hands', clips], ['calls', calls]]) {
  let row = 0;
  const told = [];
  for (const c of list) {
    const d = c.data, step = (f, g) => ['handL', 'handR', 'footL', 'footR', 'head'].reduce((m, b) => Math.max(m, placeAt(d, f, b).distanceTo(placeAt(d, g, b))), 0);
    let most = 0, slip = 0;
    for (let f = 0; f + 1 < c.n; f++) most = Math.max(most, step(f, f + 1));
    for (const b of ['footL', 'footR']) for (let f = 1; f < c.n; f++) slip = Math.max(slip, placeAt(d, f, b).setY(0).distanceTo(placeAt(d, 0, b).setY(0)));
    let marks;
    if (c.hit) {
      let f = c.hit[0] - (c.cut ?? { jab: 6, cross: 14, hookL: 4, hookR: 0, uppercut: 4, elbow: 4, kickFront: 10, kickLow: 2, kickHigh: 4, pistolWhip: 8 }[c.name]), limb = c.hit[1];
      const end = (g) => placeAt(d, g, 'handR', H('handR').add(FIST)).addScaledVector(ACROSS.clone().negate().applyQuaternion(turnAt(d, g, 'handR')), 0.5);
      // (a swing lands where the end of what is swung is furthest ahead)
      if (limb === 3) for (let g = c.hit[0] - 6; g <= c.hit[0] + 6; g++) if (end(g).z > end(f).z) f = g;
      const p = limb === 3 ? end(f) : placeAt(d, f, ['handL', 'handR', 'footR'][limb]);
      marks = [f, limb, ...p.toArray().map((v) => +v.toFixed(3))];
    }
    told.push({ name: c.name, row, len: c.n, kind: c.kind, whole: true, stride: +(c.stride ?? 0).toFixed(3), ...(c.path ? { path: c.path } : {}), ...(marks ? { marks } : {}), ...Object.fromEntries(['prop', 'left', 'loose', 'planted', 'looks'].filter((k) => c[k]).map((k) => [k, c[k]])), src: c.src });
    console.log(`${c.name.padEnd(11)} ${String(c.n).padStart(4)} frames, hips ${placeAt(d, 0, 'hips').y.toFixed(2)}, feet move ${(slip * 100).toFixed(1)} cm, fastest ${(most * 30).toFixed(1)} m/s${c.kind === 'loop' ? `, round by ${(step(c.n - 1, 0) * 30).toFixed(1)}` : ''}${marks ? `, lands at ${marks[0]}: ${marks.slice(2)}` : ''}`);
    drawn[c.name] = { n: c.n, fr: Array.from({ length: 9 }, (_, k) => { const f = Math.round(k * (c.n - 1) / 8), o = Object.fromEntries(rig.bones.filter((b) => b.name !== 'prop').map((b) => [b.name, placeAt(d, f, b.name).toArray()])); o.fist = placeAt(d, f, 'handR', H('handR').add(FIST)).toArray(); o.tip = V(...o.fist).addScaledVector(ACROSS.clone().negate().applyQuaternion(turnAt(d, f, 'handR')), 0.62).toArray(); return [f, o]; }) };
    row += c.n;
  }
  if (!a.dry) {
    fs.writeFileSync(path.join(out, name + '.bin'), Buffer.concat(list.map((c) => { const f = Float32Array.from(c.data); return Buffer.from(f.buffer); })));
    fs.writeFileSync(path.join(out, name + '.json'), JSON.stringify({ nb: NB, fps: 30, clips: told }) + '\n');
  }
}
if (a.sticks) fs.writeFileSync(a.sticks, JSON.stringify(drawn));
