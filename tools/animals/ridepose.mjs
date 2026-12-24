// The horse riders' and handlers' poses (docs/worklog/animals-session.md): Adam's street bodies (public/data/v1/npc/humans/index.json) posed by the people's own posing (src/npc/pose.ts), as
// the quad bikes' riders are (tools/npc/quadpose.mjs). A rider astride: the seat on the saddle, the feet in the stirrups, the hands at the reins, over a stride of each gait (sitting to the walk, rising
// to the trot, seat rocking in the canter) and at the halt. A handler: Adam's own walk and idle clips (npc/people.bin) with the right arm raised to the lead rope. Where the saddle, the stirrups and
// the reins are is the horse's tack's (tools/animals/tack.py, in animals.json `ride`).
// Writes animals/riders.bin: half floats, a row a frame, 18 bones' 3 x 4 matrices by rows; a rider's from the saddle's seat, a handler's from the ground between the feet. And animals/riders.json: who, their
// clips (idle, walk, trot, canter: first row, rows), each row's hands. node tools/animals/ridepose.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { posePerson, noTurns, mul, tr, app, rx, ry, rz, add, sub, sc, dot, len, cross, unit, rad, B } from '../../src/npc/pose.ts';

const D = 'public/data/v1', people = JSON.parse(readFileSync(`${D}/npc/people.json`)), bodies = JSON.parse(readFileSync(`${D}/npc/humans/index.json`)).bodies;
const horse = Object.values(JSON.parse(readFileSync(`${D}/animals/animals.json`)).models).find((m) => m.ride), S = horse.scale ?? 1, ride = horse.ride;
const rel = (p) => sc(sub(p, ride.seat), S);
const col = (a, b) => { const u = unit(a), v = unit(sub(b, sc(u, dot(b, u)))), w = cross(u, v); return [u[0], v[0], w[0], u[1], v[1], w[1], u[2], v[2], w[2]]; };
const euler = (m) => { const y = Math.asin(Math.max(-1, Math.min(1, -m[6]))); return [Math.atan2(m[7], m[8]), y, Math.atan2(m[3], m[0])]; };
const half = (x) => { const f = new Float32Array([x]), i = new Uint32Array(f.buffer)[0], s = (i >>> 16) & 0x8000, e = ((i >>> 23) & 255) - 112, m = i & 0x7fffff; if (e <= 0) return e < -10 ? s : s | (((m | 0x800000) >> (1 - e)) + 0x1000 >> 13); return s | ((e << 10) + ((m + 0x1000) >> 13)); };
const unhalf = (h) => { const s = h & 0x8000 ? -1 : 1, e = (h >> 10) & 31, m = h & 1023; return s * (e ? 2 ** (e - 15) * (1 + m / 1024) : 2 ** -14 * m / 1024); };
const tau = Math.PI * 2, rows = [], who = [];
const HIP = 0.105, ANKLE = 0.012, HAND = 0.085; // the hip joints over the seat, the sole over the iron, the wrist behind the reins

/** what a rider does at `c` of a stride (0 to 1): the seat's lift and slide (m), leans (deg), the hands' give (m) */
const DOES = {
  idle: (c) => ({ up: 0.002 * Math.sin(c * tau), on: 0, hips: -2, back: 3 + 0.6 * Math.sin(c * tau), side: 0.8 * Math.sin(c * tau + 1), give: 0, look: 9 * Math.sin(c * tau) + 4 * Math.sin(c * 2 * tau + 0.7), nod: 2 * Math.sin(c * tau + 2) }),
  walk: (c) => ({ up: 0.004 * Math.cos(c * 2 * tau), on: 0.010 * Math.sin(c * 2 * tau), hips: -1 + 3.2 * Math.sin(c * 2 * tau), back: 4 - 3.0 * Math.sin(c * 2 * tau - 0.4), side: 2.2 * Math.sin(c * tau), give: 0.018 * Math.sin(c * 2 * tau + 0.8), look: 2 * Math.sin(c * tau), nod: 1.2 * Math.sin(c * 2 * tau) }),
  trot: (c) => { const r = Math.max(0, Math.sin(c * tau)) ** 0.8; return { up: 0.085 * r, on: 0.055 * r, hips: 8 + 5 * r, back: 9 - 3 * r, side: 0, give: 0, look: 0, nod: 1.5 * Math.sin(c * 2 * tau) }; },
  canter: (c) => ({ up: 0.022 + 0.018 * Math.sin(c * tau), on: 0.02 * Math.sin(c * tau + 0.6), hips: 7 + 6 * Math.sin(c * tau + 0.4), back: 13 - 5 * Math.sin(c * tau), side: 0, give: 0.03 * Math.sin(c * tau + 1.2), look: 0, nod: 2 * Math.sin(c * tau) }),
};
function put(m, L, R) { m.fill(0, B.prop * 12, B.prop * 12 + 12); /* (the phone the street's clips hold: gone) */ const r = new Uint16Array(216); for (let i = 0; i < 216; i++) r[i] = half(m[i]); rows.push(r); return [...L, ...R].map((x) => +x.toFixed(4)); }
/** where the joint `b` at rest `j` is under the matrices m */
const at = (m, b, j) => [0, 1, 2].map((a) => m[b * 12 + a * 4] * j[0] + m[b * 12 + a * 4 + 1] * j[1] + m[b * 12 + a * 4 + 2] * j[2] + m[b * 12 + a * 4 + 3]);
/** the middle of the closed hand */
const palm = (m, b, j) => { const o = b * 12, p = at(m, b, j); return add(p, sc([m[o + 1], m[o + 5], m[o + 9]], -HAND)); };

for (const id of ['man-1', 'woman']) {
  const rest = bodies[id].joints, J = (b) => [rest[B[b] * 3], rest[B[b] * 3 + 1], rest[B[b] * 3 + 2]], W = { body: id, skel: bodies[id].skel, kind: 'rider', clips: [], hands: [] };
  for (const [name, n] of [['idle', 60], ['walk', 32], ['trot', 32], ['canter', 32]]) {
    W.clips.push([rows.length, n]);
    for (let f = 0; f < n; f++) {
      const d = DOES[name](f / n), Wh = mul(rz(rad(d.side)), rx(rad(d.hips))), mid = sc(add(J('thighL'), J('thighR')), 0.5), hips = sub([0, HIP + d.up, d.on], app(Wh, sub(mid, J('hips')))), turns = noTurns();
      turns[B.hips] = [rad(d.hips), 0, rad(d.side)]; turns[B.spine] = [rad(d.back * 0.5), 0, rad(-d.side * 0.7)]; turns[B.chest] = [rad(d.back * 0.5), 0, rad(-d.side * 0.4)];
      const level = -(d.hips + d.back) + 5 + d.nod; turns[B.neck] = [rad(level * 0.4), rad(d.look * 0.35), 0]; turns[B.head] = [rad(level * 0.6), rad(d.look * 0.65), 0];
      for (const [s, o] of [['L', 1], ['R', -1]]) {
        const F = rel(ride.foot[1]), T = add(hips, app(Wh, sub(J(`thigh${s}`), J('hips')))), A = [o * (F[0] - 0.012), F[1] + ANKLE + J(`foot${s}`)[1], F[2] - 0.055];
        const r1 = sub(J(`shin${s}`), J(`thigh${s}`)), r2 = sub(J(`foot${s}`), J(`shin${s}`)), la = len(r1), lb = len(r2), d3 = Math.min(len(sub(A, T)), la + lb - 1e-3), u = unit(sub(A, T)), pole = [o * 0.42, 0.25, 1], q = unit(sub(pole, sc(u, dot(pole, u))));
        if (f === 0) console.log(id, name, s, 'leg', (len(sub(A, T)) / (la + lb)).toFixed(2), 'of its length');
        const c = (la * la + d3 * d3 - lb * lb) / (2 * la * d3), K = add(T, sc(add(sc(u, c), sc(q, Math.sqrt(1 - c * c))), la)), t1 = unit(sub(K, T)), t2 = unit(sub(A, K)), side = unit(cross(t1, t2)), X = [1, 0, 0];
        const W1 = mul(col(t1, side), tr(col(r1, X))), W2 = mul(col(t2, side), tr(col(r2, X))), W3 = mul(ry(o * rad(16)), rx(rad(-6)));
        turns[B[`thigh${s}`]] = euler(mul(tr(Wh), W1)); turns[B[`shin${s}`]] = euler(mul(tr(W1), W2)); turns[B[`foot${s}`]] = euler(mul(tr(W2), W3));
      }
      // the hands side by side over the withers, thumbs up, the reins through them
      const H = rel(ride.hand), hand = (o) => [o * 0.085, H[1] + 0.015, H[2] + 0.02 + d.give], fing = unit([0, -0.35, 1]);
      const reach = Object.fromEntries([['L', 1], ['R', -1]].map(([s, o]) => [s, { grip: sub(sub(hand(o), sc(fing, HAND)), hips), pole: [o * 0.55, -0.9, -0.55], palm: 0 }]));
      const rough = posePerson(rest, { turns, reach }).m;
      for (const [s, o] of [['L', 1], ['R', -1]]) {
        const a = B[`forearm${s}`] * 12, F = [0, 1, 2, 4, 5, 6, 8, 9, 10].map((i) => rough[a + i]);
        turns[B[`hand${s}`]] = euler(mul(tr(F), mul(col(fing, [-o, -0.25, 0]), tr(col(unit(sub(J(`hand${s}`), J(`forearm${s}`))), [-o, 0, 0])))));
      }
      const m = posePerson(rest, { turns, reach }).m.slice(0, 216);
      for (let b = 0; b < 18; b++) for (let a = 0; a < 3; a++) m[b * 12 + a * 4 + 3] += hips[a];
      W.hands.push(...put(m, palm(m, B.handL, J('handL')), palm(m, B.handR, J('handR'))));
    }
  }
  who.push(W);
}
// ---- the handlers, from the people's clips
const buf = readFileSync(`${D}/npc/people.bin`), nb = people.nb, w = nb * 3 + nb * (people.skeletons - 1), anim = new Uint16Array(buf.buffer.slice(buf.byteOffset + people.anim, buf.byteOffset + people.anim + people.frames * w * 8));
const clip = (row, sk) => { const m = new Float32Array(216); for (let b = 0; b < nb; b++) for (let a = 0; a < 3; a++) { for (let k = 0; k < 4; k++) m[b * 12 + a * 4 + k] = unhalf(anim[(row * w + b * 3 + a) * 4 + k]); if (sk) m[b * 12 + a * 4 + 3] = unhalf(anim[(row * w + nb * 3 + (sk - 1) * nb + b) * 4 + a]); } return m; };
for (const id of ['man-2', 'man-1']) {
  const rest = bodies[id].joints, J = (b) => [rest[B[b] * 3], rest[B[b] * 3 + 1], rest[B[b] * 3 + 2]], sk = bodies[id].skel, W = { body: id, skel: sk, kind: 'handler', clips: [], hands: [], stride: 0 }, tall = J('head')[1] / 1.6;
  for (const [name, n, step] of [['idle', 60, 2], ['walk', 0, 1]]) {
    const c = people.clips.find((x) => x.name === name), N = n || c.len; W.clips.push([rows.length, N]); if (name === 'walk') W.stride = c.stride * bodies[id].stride;
    for (let f = 0; f < N; f++) {
      const m = clip(c.row + f * step, sk), Sh = at(m, B.upperArmR, J('upperArmR')), hipY = at(m, B.hips, J('hips'))[1] - J('hips')[1], ua = B.upperArmR, fa = B.forearmR, ha = B.handR;
      const T0 = [-0.34, 1.14 * tall + hipY * 0.6, 0.27], la = len(sub(J('forearmR'), J('upperArmR'))), lb = len(sub(J('handR'), J('forearmR'))), d = Math.min(len(sub(T0, Sh)), la + lb - 1e-3), u = unit(sub(T0, Sh)), pole = [-0.35, -1, -0.5], q = unit(sub(pole, sc(u, dot(pole, u)))), k = (la * la + d * d - lb * lb) / (2 * la * d);
      const E = add(Sh, sc(add(sc(u, k), sc(q, Math.sqrt(Math.max(0, 1 - k * k)))), la)), T = add(Sh, sc(u, d)), t1 = unit(sub(E, Sh)), t2 = unit(sub(T, E)), sd = unit(cross(t1, t2)), X = [-1, 0, 0];
      const Wa = mul(col(t1, sd), tr(col(sub(J('forearmR'), J('upperArmR')), X))), Wf = mul(col(t2, sd), tr(col(sub(J('handR'), J('forearmR')), X))), Wd = mul(col(unit([-0.35, 0.25, 1]), [1, -0.2, 0]), tr(col(unit(sub(J('handR'), J('forearmR'))), [1, 0, 0])));
      for (const [b, M, p, j] of [[ua, Wa, Sh, J('upperArmR')], [fa, Wf, E, J('forearmR')], [ha, Wd, T, J('handR')]]) { const t = sub(p, app(M, j)); for (let a = 0; a < 3; a++) m.set([M[a * 3], M[a * 3 + 1], M[a * 3 + 2], t[a]], b * 12 + a * 4); }
      W.hands.push(...put(m, palm(m, B.handL, J('handL')), palm(m, B.handR, J('handR'))));
    }
  }
  who.push(W);
}
const out = new Uint16Array(rows.length * 216); rows.forEach((r, i) => out.set(r, i * 216));
writeFileSync(`${D}/animals/riders.bin`, new Uint8Array(out.buffer)); writeFileSync(`${D}/animals/riders.json`, JSON.stringify({ v: 1, rows: rows.length, who }));
console.log(rows.length, 'rows', out.byteLength, 'bytes', who.map((x) => `${x.body} ${JSON.stringify(x.clips)} ${x.stride ?? ''}`).join('\n'));
