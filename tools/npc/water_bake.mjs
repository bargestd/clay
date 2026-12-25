// The player in the water, in craft and with a rod (Kobina, 24 Dec 2026: "swiming, resting pose standind under water on the bed or suspending in
// water with head above (treading water), climbing a boat/canoe/jetski from water"): docs/research/water-play/PLAN.md.
//
// Mixamo's captures where it has them (FBX, without skin, 30 frames a second, no keyframe reduction; downloaded 25 Dec
// 2026, out of git in tools/npc/mixamo/fbx): treading water, the breaststroke under water, holding on to an edge, pulling
// up over one, paddling, fishing. It has no front crawl, nobody standing on the bed or afloat on their back, no jet ski,
// tiller or ship's wheel: those are posed here (poser.mjs), the crawl by the hand's way through a stroke as coaches draw it
// (in ahead of the shoulder, down to a high elbow, back past the hip, over the water with the elbow high), six kicks a
// stroke, the trunk rolling 35 degrees to each side with the arms; those in craft at the seats, bars and wheel of
// wasm/accra-sea/src/craft_table.rs, whose hands and feet the game puts on the craft's own.
//
//   node tools/npc/water_bake.mjs [--dry] [--out=public/data/v1/npc/src]
//
// Writes water.bin (float32, as mixamo.bin) and water.json { nb, clips: [{ name, row, len, kind, stride, line, ... }] }:
// `line` is how high the water's face lies in the clip's own metres (the model stands on 0), `hold` where the hands hold
// [height, ahead of the hips]; climbOut has the edge it goes over at 0, 0 (up, ahead): it begins under it, in the water,
// and ends standing on top.
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, args, loadRig } from './gait_bake.mjs';
import { FBX, bakeClip, boneScales, loadMixamo } from './mixamo_bake.mjs';
import { Q, V, pose, round } from './poser.mjs';
import { cycle, ease, lerped } from './takes.mjs';

const THREE = await import(path.join(ROOT, 'node_modules/three/build/three.module.js'));
const TAU = Math.PI * 2, rig = loadRig(), scales = boneScales(rig), NB = rig.nb, W = NB * 12;
const posed = (n, at) => { const data = new Float32Array(n * W); for (let f = 0; f < n; f++) pose(rig, scales, at(f / n), data, f); return { data, n }; };

/** frames `a` to `b` there and back, the hips held over one place (a take that stands still) */
function backAndForth(file, a, b) {
  const mx = loadMixamo(path.join(FBX, file + '.fbx')), fr = mx.frames.slice(a, b + 1), c = fr[0].Hips.p.clone();
  const own = fr.map((f) => Object.fromEntries(Object.entries(f).map(([k, x]) => [k, { p: x.p.clone().add(V(-c.x, 0, -c.z)), q: x.q }])));
  const frames = [...own, ...own.slice(1, -1).reverse(), own[0]];
  return { rest: mx.rest, frames, n: frames.length };
}

/** what a capture lacks on top: the neck and head turned up by `deg` */
function headUp({ data, out }, deg) {
  const d = Float32Array.from(data), I = rig.index;
  const turn = (f, bones, about, a) => {
    const q = Q(-a), hip = d.subarray((f * NB + I.chest) * 12, (f * NB + I.chest) * 12 + 12), side = V(hip[0], hip[4], hip[8]).normalize();
    q.setFromAxisAngle(side, (-a * Math.PI) / 180);
    const o0 = (f * NB + about) * 12, h = rig.bones[about].head, p = V(...[0, 1, 2].map((r) => d[o0 + r * 4] * h[0] + d[o0 + r * 4 + 1] * h[1] + d[o0 + r * 4 + 2] * h[2] + d[o0 + r * 4 + 3]));
    for (const b of bones) {
      const o = (f * NB + b) * 12;
      for (let c = 0; c < 4; c++) {
        const v = V(d[o + c], d[o + 4 + c], d[o + 8 + c]);
        if (c === 3) v.sub(p);
        v.applyQuaternion(q);
        if (c === 3) v.add(p);
        d[o + c] = v.x; d[o + 4 + c] = v.y; d[o + 8 + c] = v.z;
      }
    }
  };
  for (let f = 0; f < out.n; f++) { turn(f, [I.neck, I.head], I.neck, deg * 0.45); turn(f, [I.head], I.head, deg * 0.55); }
  return { data: d, n: out.n };
}

// ---- the crawl: a hand's way from its shoulder (out from the body, up, ahead, metres), its place in the stroke first
const STROKE = [[0, 0.06, -0.03, 0.5], [0.1, 0.03, -0.09, 0.55], [0.22, 0.1, -0.27, 0.45], [0.35, 0.05, -0.47, 0.16], [0.47, 0.03, -0.45, -0.18], [0.57, 0.1, -0.2, -0.47],
  [0.65, 0.2, 0.03, -0.42], [0.75, 0.33, 0.17, -0.14], [0.85, 0.3, 0.19, 0.18], [0.94, 0.15, 0.09, 0.42]];
const LIE = 88;
function crawl(u) {
  // (the roll: down on the side whose hand is under water ahead)
  const roll = 34 * Math.cos(TAU * (u - 0.27)), beat = Math.sin(TAU * 3 * u), hips = V(0, 0.8 + 0.012 * Math.sin(TAU * 2 * u), 0);
  // (a breath to the right as its hand comes out of the water, behind)
  const b = Math.max(0, Math.cos(TAU * (u - 0.1))) ** 3;
  const arm = (S, k) => {
    const x = S === 'L' ? 1 : -1, [out, up, on] = round(STROKE, k), [o2, u2, n2] = round(STROKE, k + 0.02), over = up > -0.02 && k % 1 > 0.6;
    const go = V((o2 - out) * x, u2 - up, n2 - on).normalize();
    // (in the water the palm pushes back, the fingers down as the arm sinks; over it the hand hangs from the wrist)
    const fingers = over ? V(0, -0.55, 0.8).normalize() : V(-0.1 * x, -Math.min(1, Math.max(0, -up * 2.6)), Math.max(0.12, on * 1.5)).normalize();
    return { hand: V(out * x, up, on), elbow: V(0.55 * x, 1, on < -0.3 ? 0.2 : -0.15), fingers, palm: over ? V(0, -0.8, -0.6) : V(0, -0.35, -1).addScaledVector(go, 0.2) };
  };
  const turn = Q(LIE - 2).premultiply(Q(0, 0, roll * 0.55));
  const chest = Q(-2, roll * -0.3, 0);
  const s = { hips, turn, spine: Q(-2, -roll * 0.15, 0), chest, neck: Q(-14, roll * 0.3 - 26 * b, 0), head: Q(-12, roll * 0.4 - 44 * b, 0) };
  // (the shoulders' places: worked out by a first pass, the hands being told from them in the water's own axes)
  const probe = new Float32Array(W), rest = { hand: V(0, -0.4, 0.1), elbow: V(0, 0, -1) }, leg = { foot: V(0, 0.8, -0.8), knee: V(0, -1, 0) };
  const { P } = pose(rig, scales, { ...s, L: rest, R: rest, legL: leg, legR: leg }, probe, 0);
  for (const [S, k] of [['L', u], ['R', u + 0.5]]) { const a = arm(S, k); s[S] = { ...a, hand: a.hand.add(P['upperArm' + S]) }; }
  for (const S of ['L', 'R']) {
    const k = (S === 'L' ? 1 : -1) * beat, th = P['thigh' + S];
    s['leg' + S] = { foot: th.clone().add(V(0, -0.045 + 0.13 * k, -0.82 + 0.022 * Math.abs(k))), knee: V(0, -1, 0.1), toes: V(0, -0.1 + 0.42 * k - 0.1, -1).normalize() };
  }
  return s;
}

/** on the back, arms out, hands sculling, the feet a little under and barely kicking */
function floating(u) {
  const w = Math.sin(TAU * u), hips = V(0, 0.8 + 0.01 * w, 0), turn = Q(-80 + 1.5 * w), s = { hips, turn, spine: Q(3), chest: Q(-3 - 1.5 * w), neck: Q(8), head: Q(9 + 2 * w, 5 * Math.sin(TAU * u + 1), 0) };
  const probe = new Float32Array(W), rest = { hand: V(0, 0.4, 0.4), elbow: V(0, -1, 0) }, leg = { foot: V(0, 0.8, 0.8), knee: V(0, 1, 0) };
  const { P } = pose(rig, scales, { ...s, L: rest, R: rest, legL: leg, legR: leg }, probe, 0);
  for (const [S, x] of [['L', 1], ['R', -1]]) {
    const k = Math.sin(TAU * 2 * u + (x > 0 ? 0 : 0.5)), c = Math.cos(TAU * 2 * u + (x > 0 ? 0 : 0.5));
    s[S] = { hand: P['upperArm' + S].clone().add(V((0.42 + 0.03 * c) * x, -0.03 + 0.02 * c, 0.2 + 0.08 * k)), elbow: V(0.3 * x, -0.8, 0.4), fingers: V(0.8 * x, 0.05, 0.5 + 0.2 * k).normalize(), palm: V(0.1 * x, -1, 0.35 * c) };
    const q = Math.sin(TAU * u + (x > 0 ? 0 : Math.PI));
    s['leg' + S] = { foot: P['thigh' + S].clone().add(V(0.07 * x, -0.1 + 0.05 * q, 0.785)), knee: V(0.25 * x, 1, 0), toes: V(0.25 * x, 0.55, 0.8).normalize() };
  }
  return s;
}

/** standing on the bed under water: knees a little bent, the arms risen and drifting, the body swaying with it */
function standing(u) {
  const w = Math.sin(TAU * u), c = Math.cos(TAU * u), sway = 0.018 * w, hips = V(sway, 0.905 + 0.006 * c, 0.01 * c), s = { hips, turn: Q(3 + 1.2 * c, 0, 1.2 * w), spine: Q(3), chest: Q(2 + 1.5 * w), neck: Q(-3), head: Q(-4 + 2 * c, 6 * Math.sin(TAU * u + 2), 0) };
  for (const [S, x] of [['L', 1], ['R', -1]]) {
    const k = Math.sin(TAU * u + (x > 0 ? 0.4 : 2.1)), q = Math.cos(TAU * u + (x > 0 ? 0.4 : 2.1));
    s[S] = { hand: V((0.47 + 0.03 * k) * x + sway, 1.06 + 0.05 * q, 0.2 + 0.06 * k), elbow: V(0.8 * x, 0.1, -0.7), fingers: V(0.55 * x, -0.35 + 0.15 * q, 0.75).normalize(), palm: V(-0.1 * x, -1, 0.1) };
    s['leg' + S] = { foot: V(0.125 * x, rig.bones[rig.index['foot' + S]].head[1], x > 0 ? 0.03 : -0.08), knee: V(0.15 * x, 0, 1), toes: V(0.2 * x, 0, 1).normalize() };
  }
  return s;
}

// ---- captures worked on before the bake

const file = (n) => loadMixamo(path.join(FBX, n + '.fbx'));
/** a frame with one hand's wrist moved by `d` (metres), the elbow turning about the line from shoulder to wrist as it was */
function handBy(mx, f, side, d) {
  const o = Object.fromEntries(Object.entries(f).map(([k, x]) => [k, { p: x.p.clone(), q: x.q.clone() }])), k = mx.rest.Hips.p.y / 0.936;
  const A = o[side + 'Arm'], B = o[side + 'ForeArm'], H = o[side + 'Hand'], a = A.p.distanceTo(B.p), b = B.p.distanceTo(H.p), W = H.p.clone().addScaledVector(d, k);
  const to = W.clone().sub(A.p), L = Math.min(to.length(), (a + b) * 0.998), u = to.normalize(), pole = B.p.clone().sub(A.p);
  pole.addScaledVector(u, -pole.dot(u)).normalize();
  const x = (a * a - b * b + L * L) / (2 * L), K = A.p.clone().addScaledVector(u, x).addScaledVector(pole, Math.sqrt(Math.max(a * a - x * x, 0))), E = A.p.clone().addScaledVector(u, L);
  const turn = (g, p, q) => new THREE.Quaternion().setFromUnitVectors(p.normalize(), q.normalize()).multiply(g.q);
  const qa = turn(A, B.p.clone().sub(A.p), K.clone().sub(A.p)), qb = turn(B, H.p.clone().sub(B.p), E.clone().sub(K)), by = E.clone().sub(H.p);
  A.q.copy(qa); B.q.copy(qb); B.p.copy(K);
  for (const n of Object.keys(o)) if (n.startsWith(side + 'Hand')) o[n].p.add(by);
  return o;
}

/** Mixamo's pull up over a ledge from where the chest is at its edge, as it is in the water, and up from its crouch to
 *  standing; baked where Mixamo has it, then its edge put at 0, 0 */
function climb() {
  const mx = file('climbLedge'), up = file('reacting'), frames = mx.frames.slice(30, 114), last = frames[frames.length - 1], s = up.frames[0];
  // (standing, over the feet it lands on)
  const mid = (f) => f.LeftFoot.p.clone().add(f.RightFoot.p).multiplyScalar(0.5), by = mid(last).sub(mid(s));
  const stand = Object.fromEntries(Object.entries(s).map(([k, x]) => [k, { p: x.p.clone().add(by), q: x.q }])), n = 26;
  for (const k of ['LeftFoot', 'RightFoot', 'LeftToeBase', 'RightToeBase', 'LeftToe_End', 'RightToe_End']) if (stand[k]) stand[k] = last[k];
  for (let k = 1; k <= n; k++) {
    const w = ease(k / n), f = lerped(last, stand, w);
    // (the knees where legs of their length have them, which a mean of two poses has not: the bake's own IK takes the pole alone)
    frames.push(f);
  }
  const r = bakeClip({ name: 'climbOut', kind: 'fixed' }, rig, scales, { rest: mx.rest, frames, n: frames.length }), d = r.data, I = rig.index;
  const at = (f, b, p) => { const o = (f * NB + b) * 12; return [0, 1, 2].map((q) => d[o + q * 4] * p[0] + d[o + q * 4 + 1] * p[1] + d[o + q * 4 + 2] * p[2] + d[o + q * 4 + 3]); };
  const foot = (f) => Math.min(...['footL', 'footR'].flatMap((b) => [-0.055, 0.19].map((z) => at(f, I[b], [rig.bones[I[b]].head[0], 0, rig.bones[I[b]].head[2] + z])[1])));
  const deck = foot(r.out.n - 1), wrist = at(0, I.handL, rig.bones[I.handL].head);
  for (let f = 0; f < r.out.n; f++) for (let b = 0; b < NB - 1; b++) { const o = (f * NB + b) * 12; d[o + 7] -= deck; d[o + 11] -= wrist[2] + 0.06; }
  console.log(`  climbOut: the top at ${deck.toFixed(2)}, wrists ${(wrist[1] - deck).toFixed(2)} over it${r.fail.length ? '; ' + r.fail.join('; ') : ''}`);
  return { data: d, n: r.out.n };
}

/** in a craft: hips (up, over the floor), feet, what the hands hold, the trunk's lean; the hands' and body's small motion */
function aboard(o, u) {
  const w = Math.sin(TAU * u), c = Math.cos(TAU * u), w2 = Math.sin(TAU * 2 * u + 1), hips = V(...o.hips).add(V(0.008 * w, 0.006 * w2, 0));
  const lean = o.lean + 1.2 * w2, s = { hips, turn: Q(lean * 0.35 + (o.tip ?? 0), 0, 1.5 * w), spine: Q(lean * 0.3, (o.twist ?? 0) * 0.4, -1 * w), chest: Q(lean * 0.35, (o.twist ?? 0) * 0.6, -1 * w), neck: Q(-lean * 0.4, -(o.twist ?? 0) * 0.5, 0), head: Q(-lean * 0.5 + 1.5 * c, -(o.twist ?? 0) * 0.45 + (o.look ?? 7) * Math.sin(TAU * u + 1.3), 0) };
  for (const [S, x] of [['L', 1], ['R', -1]]) {
    const h = o['hand' + S] ?? o.hand, way = o.steers === 'wheel' ? V(0, 0.05 * w * x, 0) : o.steers === 'bars' ? V(0, 0, 0.03 * w * x) : S === 'R' ? V(0.02 * w, 0, 0.05 * w) : V();
    s[S] = { hand: V(o['hand' + S] ? h[0] : h[0] * x, h[1], h[2]).add(way), elbow: V(...(o['elbow' + S] ?? [0.75 * x, -0.5, -0.4])), fingers: V(...(o['fingers' + S] ?? [-0.15 * x, -0.1, 1])).normalize(), palm: V(...(o['palm' + S] ?? [-0.2 * x, -1, -0.1])) };
    s['leg' + S] = { foot: V(o.foot[0] * x, rig.bones[rig.index['foot' + S]].head[1], o.foot[1] + (S === 'L' ? 1 : -1) * (o.stagger ?? 0)), knee: V((o.knee ?? 0.2) * x, 0.55, 1), toes: V((o.out ?? 0.15) * x, 0, 1).normalize() };
  }
  return s;
}
const SKI = { hips: [0, 0.545, 0], foot: [0.36, 0.2], knee: 0.75, out: 0.3, lean: 34, hand: [0.33, 0.72, 0.4], steers: 'bars', look: 4, elbowL: [0.9, 0.1, -0.5], elbowR: [-0.9, 0.1, -0.5] };
const TILLER = { hips: [0, 0.66, 0], foot: [0.13, 0.43], lean: 9, twist: -26, handL: [0.15, 0.735, 0.34], handR: [-0.6, 0.72, -0.24], palmL: [-0.05, -1, -0.1], fingersR: [-0.35, -0.1, -1], palmR: [0.1, -1, 0], elbowR: [-0.6, 0.1, -0.8], elbowL: [0.8, -0.3, -0.5] };
const HELM = { hips: [0, 0.912, -0.02], foot: [0.15, -0.01], stagger: 0.03, lean: 4, hand: [0.26, 1.06, 0.42], steers: 'wheel', palmL: [-0.75, -0.6, 0.1], palmR: [0.75, -0.6, 0.1], fingersL: [-0.3, 0.45, 1], fingersR: [0.3, 0.45, 1], look: 12 };

const mixamo = (c, src = null) => { const r = bakeClip(c, rig, scales, src); if (r.fail.length) console.log(`  ${c.name}: ${r.fail.join('; ')}`); return r; };
/** one of a loop's two like cycles: its last frames eased into the ones before the other's start, which its own is like */
function firstOf(r) {
  const n = r.out.n / 2, data = r.data.slice(0, n * W), M = 14;
  for (let k = n - M; k < n; k++) {
    const u = (k - (n - M) + 1) / (M + 1), w = u * u * (3 - 2 * u);
    for (let i = 0; i < W; i++) data[k * W + i] += (r.data[(k + n) * W + i] - data[k * W + i]) * w;
  }
  return { data, out: { ...r.out, n, stride: r.out.stride / 2 } };
}
const breast = firstOf(mixamo({ name: 'swimUnder', file: 'swimUnder', kind: 'loop' }));
// (it goes nowhere, so no way it goes to face by: kept as it stands, its last frame its first)
const tread = mixamo({ name: 'tread', file: 'treadWater', kind: 'fixed' });
const hold = mixamo({ name: 'holdSide', file: 'swimToEdge', kind: 'fixed' }, backAndForth('swimToEdge', 98, 150));
const paddle = file('paddle'), stroke = (name, from, long) => mixamo({ name, kind: 'fixed' }, cycle(paddle, from, long));
const paddleL = stroke('paddleL', [40, 75], [56, 90]), paddleR = stroke('paddleR', [150, 190], [56, 90]);
const rod = file('fishIdle'), rodIdle = mixamo({ name: 'rodIdle', kind: 'fixed' }, rod);
const rodCast = mixamo({ name: 'rodCast', file: 'fishCast', kind: 'fixed', to: 200 });
// (the left hand round the reel's crank, two turns; the rest of them as they stand and wait)
const REEL = 46;
const rodReel = mixamo({ name: 'rodReel', kind: 'fixed' }, { rest: rod.rest, n: REEL + 1, frames: Array.from({ length: REEL + 1 }, (_, k) => {
  const a = TAU * 2 * k / REEL, i = Math.round((k <= REEL / 2 ? k : REEL - k) * 1.2);
  return handBy(rod, handBy(rod, rod.frames[i], 'Left', V(0.012, 0.055 * Math.cos(a), 0.055 * Math.sin(a))), 'Right', V(0, 0.006 * Math.cos(a), 0));
}) });
const climbOut = climb();
const MX = "Mixamo's ", loop = (r) => ({ data: r.data, n: r.out.n - 1, stride: 0 }), POSED = 'posed (tools/npc/water_bake.mjs)';
export const WATER = [
  { name: 'swimCrawl', ...posed(44, crawl), stride: 1.75, line: 0.86, src: 'posed (tools/npc/water_bake.mjs)' },
  { name: 'swimBreast', ...headUp(breast, 24), stride: breast.out.stride, line: 0.8, src: MX + 'Swimming (Swimming Underwater), one stroke of two, the head up' },
  { name: 'swimUnder', data: breast.data, n: breast.out.n, stride: breast.out.stride, line: 9, src: MX + 'Swimming (Swimming Underwater), one stroke of two' },
  { name: 'tread', data: tread.data, n: tread.out.n - 1, stride: 0, line: 1.35, src: MX + 'Treading Water (Floating)' },
  { name: 'standUnder', ...posed(150, standing), stride: 0, line: 9, src: 'posed (tools/npc/water_bake.mjs)' },
  { name: 'floatIdle', ...posed(120, floating), stride: 0, line: 0.84, src: 'posed (tools/npc/water_bake.mjs)' },
  { name: 'holdSide', data: hold.data, n: hold.out.n - 1, stride: 0, line: 1.6, src: MX + 'Swimming To Edge (Swimming Breastroke To Edge Of Pool), its end, there and back' },
  { name: 'climbOut', ...climbOut, stride: 0, kind: 'fixed', src: MX + 'Climbing (Pulling Up To A Ledge), from its chest at the edge; then up from its crouch as Reacting begins' },
  { name: 'paddleL', ...loop(paddleL), src: MX + 'Paddling, its strokes on the left' },
  { name: 'paddleR', ...loop(paddleR), src: MX + 'Paddling, its strokes on the right' },
  { name: 'skiSit', ...posed(90, (u) => aboard(SKI, u)), stride: 0, src: POSED },
  { name: 'tiller', ...posed(120, (u) => aboard(TILLER, u)), stride: 0, src: POSED },
  { name: 'helm', ...posed(120, (u) => aboard(HELM, u)), stride: 0, src: POSED },
  { name: 'rodIdle', ...loop(rodIdle), src: MX + 'Fishing Idle' },
  { name: 'rodCast', data: rodCast.data, n: rodCast.out.n, stride: 0, kind: 'fixed', src: MX + 'Fishing Cast' },
  { name: 'rodReel', ...loop(rodReel), src: MX + 'Fishing Idle, the left hand round the crank by IK' },
];

const a = args(), out = path.resolve(ROOT, a.out ?? 'public/data/v1/npc/src'), parts = [], clips = [];
let row = 0;
for (const c of WATER) {
  const d = c.data.subarray(0, c.n * W), at = (f, b) => { const o = (f * NB + rig.index[b]) * 12, h = rig.bones[rig.index[b]].head; return [0, 1, 2].map((r) => d[o + r * 4] * h[0] + d[o + r * 4 + 1] * h[1] + d[o + r * 4 + 2] * h[2] + d[o + r * 4 + 3]); };
  // (round without a step: the last frame to the first against the largest step inside)
  const step = (f, g) => ['handL', 'handR', 'footL', 'footR', 'head'].reduce((m, b) => { const p = at(f, b), q = at(g, b); return Math.max(m, Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2])); }, 0);
  let most = 0;
  for (let f = 0; f + 1 < c.n; f++) most = Math.max(most, step(f, f + 1));
  const hips = at(0, 'hips'), hand = at(0, 'handL');
  const clip = { name: c.name, row, len: c.n, kind: c.kind ?? 'loop', whole: true, stride: +c.stride.toFixed(3), line: c.line, ...(c.name === 'holdSide' ? { hold: [+hand[1].toFixed(3), +(hand[2] - hips[2]).toFixed(3)] } : {}), src: c.src };
  clips.push(clip); parts.push(Float32Array.from(d)); row += c.n;
  console.log(`${c.name.padEnd(11)} ${String(c.n).padStart(4)} frames, ${clip.stride.toFixed(2)} m a cycle, hips ${hips[1].toFixed(2)}, line ${c.line}; fastest ${(most * 30).toFixed(1)} m/s, round by ${(step(c.n - 1, 0) * 30).toFixed(1)}`);
}
if (!a.dry) {
  fs.writeFileSync(path.join(out, 'water.bin'), Buffer.concat(parts.map((p) => Buffer.from(p.buffer, p.byteOffset, p.byteLength))));
  fs.writeFileSync(path.join(out, 'water.json'), JSON.stringify({ nb: NB, clips }) + '\n');
}
