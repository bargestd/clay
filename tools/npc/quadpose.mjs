// The quad bikes' riders' pose (docs/worklog/quads-session.md): Adam's street bodies (public/data/v1/npc/humans/index.json: a man's and a woman's rest joints) seated astride the
// quad by the people's own posing (src/npc/pose.ts, the drivers' too): the hips on the saddle, the trunk a little forward and the head level, each foot flat on its board, the hands on the grips at seven turns
// of the bars (the drivers' steps: src/npc/driver.ts STEPS, STEER_TURN). Where all that is comes from the quad's record (tools/npc/quad.py, in vehicles.json).
// Writes npc/riders.bin: Float32, the man's then the woman's, 7 turns each, 55 vec4 a turn (18 bones' 3 x 4 matrices by rows, the head's joint), all from the saddle point; read as it is into the riders' texture.
//   node tools/npc/quadpose.mjs [npc folder] [--print]
import { readFileSync, writeFileSync } from 'node:fs';
import { posePerson, noTurns, mul, tr, app, rx, ry, rz, add, sub, sc, dot, len, cross, unit, rad, B } from '../../src/npc/pose.ts';

const args = process.argv.slice(2), dir = args.find((a) => !a.startsWith('--')) ?? 'public/data/v1/npc';
const STEPS = 7, STEER_TURN = 2.6, STEER_MAX = 1.75; // (src/npc/driver.ts)
const quad = JSON.parse(readFileSync(`${dir}/vehicles.json`, 'utf8')).models.find((m) => m.quad)?.quad;
if (!quad) throw new Error('no quad in the pack');
const bodies = JSON.parse(readFileSync('public/data/v1/npc/humans/index.json', 'utf8')).bodies;
// (the vehicle's frame, forward, up, right, to the person's: left, up, forward)
const P = (v) => [-v[2], v[1], v[0]];
const col = (a, b) => { const u = unit(a), v = unit(sub(b, sc(u, dot(b, u)))), w = cross(u, v); return [u[0], v[0], w[0], u[1], v[1], w[1], u[2], v[2], w[2]]; };
const euler = (m) => { const y = Math.asin(Math.max(-1, Math.min(1, -m[6]))); return [Math.atan2(m[7], m[8]), y, Math.atan2(m[3], m[0])]; };
/** about the unit axis u by a */
const about = (u, a, v) => add(add(sc(v, Math.cos(a)), sc(cross(u, v), Math.sin(a))), sc(u, dot(u, v) * (1 - Math.cos(a))));

const LEANS = { 'man-1': { hips: 6, spine: 9, chest: 9 }, woman: { hips: 10, spine: 12, chest: 11 } }, SOLE = 0.262, SHOE = 0.016, HAND = 0.088, THICK = 0.034, DROOP = 0.85;
const out = new Float32Array(2 * STEPS * 55 * 4);
['man-1', 'woman'].forEach((id, k) => {
  const rest = bodies[id].joints, J = (b) => [rest[B[b] * 3], rest[B[b] * 3 + 1], rest[B[b] * 3 + 2]];
  const LEAN = LEANS[id], saddle = P(quad.saddle), Wh = rx(rad(LEAN.hips));
  // (the hip joints over the saddle: the hips' own joint from there)
  const mid = sc(add(J('thighL'), J('thighR')), 0.5), hips = sub(saddle, app(Wh, sub(mid, J('hips'))));
  const turns = noTurns();
  turns[B.hips][0] = rad(LEAN.hips); turns[B.spine][0] = rad(LEAN.spine); turns[B.chest][0] = rad(LEAN.chest);
  const back = -rad(LEAN.hips + LEAN.spine + LEAN.chest - 4);
  turns[B.neck][0] = back * 0.45; turns[B.head][0] = back * 0.55;
  const info = [];
  for (const [s, o] of [['L', 1], ['R', -1]]) {
    const T = add(hips, app(Wh, sub(J(`thigh${s}`), J('hips')))), f = P(quad.foot);
    const A = [o * f[0], SOLE + SHOE + J(`foot${s}`)[1], f[2]];
    const r1 = sub(J(`shin${s}`), J(`thigh${s}`)), r2 = sub(J(`foot${s}`), J(`shin${s}`)), la = len(r1), lb = len(r2);
    const d = len(sub(A, T)), u = unit(sub(A, T)), pole = [o * 0.35, 0.55, 1], n = unit(sub(pole, sc(u, dot(pole, u))));
    if (d > la + lb) throw new Error('the foot is out of reach');
    const c = (la * la + d * d - lb * lb) / (2 * la * d), K = add(T, sc(add(sc(u, c), sc(n, Math.sqrt(1 - c * c))), la));
    const t1 = unit(sub(K, T)), t2 = unit(sub(A, K)), side = unit(cross(t1, t2)), X = [1, 0, 0];
    const W1 = mul(col(t1, side), tr(col(r1, X))), W2 = mul(col(t2, side), tr(col(r2, X))), W3 = ry(o * rad(9));
    turns[B[`thigh${s}`]] = euler(mul(tr(Wh), W1)); turns[B[`shin${s}`]] = euler(mul(tr(W1), W2)); turns[B[`foot${s}`]] = euler(mul(tr(W2), W3));
    info.push(`knee ${s} ${sc(K, 100).map((x) => x.toFixed(0))} bend ${(Math.acos(dot(t1, t2)) * 57.3).toFixed(0)}`);
  }
  const c = P(quad.head.slice(0, 3)), ax = unit(P(quad.head.slice(3, 6))), g0 = P(quad.grip);
  const off = sub(hips, saddle);
  for (let s = 0; s < STEPS; s++) {
    // (the drivers' turn is clockwise as they see it; the bars' the front wheels', left above 0)
    const left = (STEER_MAX - (2 * STEER_MAX * s) / (STEPS - 1)) / STEER_TURN;
    const grip = (o) => sub(add(c, about(ax, left, sub([o * g0[0], g0[1], g0[2]], c))), hips);
    // (the palm down on the grip, the fingers over its front and down: the way they point and the way the palm faces, turned with the bars; the wrist behind and over it)
    const fing = about(ax, left, unit([0, -DROOP, 1])), palm = about(ax, left, unit([0, -1, -DROOP])), wrist = (o) => sub(sub(grip(o), sc(fing, HAND)), sc(palm, THICK));
    const reach = { L: { grip: wrist(1), pole: [1, -0.55, -0.35], palm: 0 }, R: { grip: wrist(-1), pole: [-1, -0.55, -0.35], palm: 0 } };
    turns[B.handL] = [0, 0, 0]; turns[B.handR] = [0, 0, 0];
    const rough = posePerson(rest, { turns, reach }).m;
    for (const [side, o] of [['L', 1], ['R', -1]]) {
      // (at rest the fingers hang down and the palm faces the thigh)
      const at = B[`forearm${side}`] * 12, F = [0, 1, 2, 4, 5, 6, 8, 9, 10].map((i) => rough[at + i]);
      const W = mul(col(fing, palm), tr(col(unit(sub(J(`hand${side}`), J(`forearm${side}`))), [-o, 0, 0])));
      turns[B[`hand${side}`]] = euler(mul(tr(F), W));
    }
    const r = posePerson(rest, { turns, reach });
    const m = r.m.slice(0, 216);
    for (let b = 0; b < 18; b++) for (let a = 0; a < 3; a++) m[b * 12 + a * 4 + 3] += off[a];
    const q = (k * STEPS + s) * 220;
    out.set(m, q); out.set([...add(r.head, off), 0], q + 216);
    if (args.includes('--print')) {
      const joint = (b) => { const h = J(b), o2 = B[b] * 12; return [0, 1, 2].map((a) => m[o2 + a * 4] * h[0] + m[o2 + a * 4 + 1] * h[1] + m[o2 + a * 4 + 2] * h[2] + m[o2 + a * 4 + 3] + saddle[a]); };
      const e = (S) => Math.acos(dot(unit(sub(joint(`forearm${S}`), joint(`upperArm${S}`))), unit(sub(joint(`hand${S}`), joint(`forearm${S}`))))) * 57.3;
      console.log(id, s, `left ${left.toFixed(2)}`, `elbows ${e('L').toFixed(0)} ${e('R').toFixed(0)}`, `wrist short by ${len(sub(joint('handL'), add(wrist(1), hips))).toFixed(3)} ${len(sub(joint('handR'), add(wrist(-1), hips))).toFixed(3)}`,
        `foot ${joint('footL').map((x) => x.toFixed(3))}`, s ? '' : info.join('; '));
    }
  }
});
writeFileSync(`${dir}/riders.bin`, new Uint8Array(out.buffer));
console.log(`${dir}/riders.bin: ${out.byteLength} bytes`);
