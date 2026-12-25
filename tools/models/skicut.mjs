// The jet ski's nearest levels (the one the player rides, the camera two to five metres off): her paint as shapes. In a picture an edge of paint
// is as soft as a texel is long, 3 mm at 1024 a side, and three paints are three pictures; here the lines the paint runs along (skipaint.py has the
// same ones) are cut into her own mesh, each of her triangles is told which paint it is, and Kobina's remesher (his "keep UVs" reduction, src/wasm/remesh)
// brings that down, her creases, her picture's places and the lines between the paints kept. One mesh and one picture for all her paints.
//
//   node tools/models/skicut.mjs <dir> <name> <triangles,...>
//
// The hire number is shapes too, laid on the first and the last step by letters.mjs: <name>name_<paint>.bin and .col, <name>name_mid_<paint>.
// The game's: 10000,5500,2400 (ridden, standing, middle).
//
// <dir>/<name>_src.bin and _nrm.bin are tools/models/source.py's, _mask.f32 skipaint.py's. Out, a step: <name>cut_<count>.bin ("ACM1") and
// <name>cut_<count>.grp, a byte a corner: which paint it has (0: its picture's own colours; 1 main, 2 second, 3 trim, 4 bottom, 5 mats, 6 the saddle's dots).
import { execFileSync } from 'node:child_process';
import { copyFileSync, readFileSync, writeFileSync } from 'node:fs';
import { initSync, Remesher } from '../../src/wasm/remesh/remesh_core.js';

const [D, NAME, STEPS] = process.argv.slice(2);
const b = readFileSync(`${D}/${NAME}_src.bin`), nv0 = b.readUInt32LE(4), nt0 = b.readUInt32LE(8), nb = readFileSync(`${D}/${NAME}_nrm.bin`);
const f32 = (d, o, n) => Array.from(new Float32Array(d.buffer.slice(d.byteOffset + o, d.byteOffset + o + n * 4)));
const P = f32(b, 12, nv0 * 3), U = f32(b, 12 + nv0 * 12, nv0 * 2), N = f32(nb, 0, nv0 * 3), I = new Uint32Array(b.buffer.slice(b.byteOffset + 12 + nv0 * 20, b.byteOffset + 12 + nv0 * 20 + nt0 * 12));
const mb = readFileSync(`${D}/${NAME}_mask.f32`), MASK = new Float32Array(mb.buffer.slice(mb.byteOffset, mb.byteOffset + mb.length)), S = 1024;

// ---- corners in one place are one (`W`), and what hangs together is a piece, told by where it is as in skipaint.py
const W = [], places = new Map();
const weld = (v) => { const k = [0, 1, 2].map((e) => Math.round(P[v * 3 + e] * 1e4)).join(); if (!places.has(k)) places.set(k, places.size); return places.get(k); };
for (let v = 0; v < nv0; v++) W.push(weld(v));
const to = Array.from({ length: places.size }, (_, i) => i), find = (x) => { while (to[x] !== x) x = to[x] = to[to[x]]; return x; };
for (let t = 0; t < nt0 * 3; t += 3) { to[find(W[I[t + 1]])] = find(W[I[t]]); to[find(W[I[t + 2]])] = find(W[I[t]]); }
const box = new Map();
for (let i = 0; i < nt0 * 3; i++) { const v = I[i], r = find(W[v]), q = box.get(r) ?? [9, 9, 9, -9, -9, -9]; for (let e = 0; e < 3; e++) { q[e] = Math.min(q[e], P[v * 3 + e]); q[3 + e] = Math.max(q[3 + e], P[v * 3 + e]); } box.set(r, q); }
function piece([x0, y0, z0, x1, y1, z1]) {
  const long = x1 - x0, wide = z1 - z0;
  if (long > 3.2) return 1;                     // the hull under her rail, and the rail
  if (long > 3) return 2;                       // the deck, its mats in it
  if (long > 2) return 3;                       // the body under the saddle
  if (x0 < -1.4 && y1 > 0.9) return 4;          // the hood
  if (x0 < -1.4 && y1 > 0.6) return 5;          // the nose under it
  if (long > 1 && long < 1.15 && y1 < 0.75) return 6;                          // the flank panels
  if (long > 0.8 && long < 0.9 && wide > 0.5 && y0 > 0.5) return 7;            // the saddle behind
  if (long > 0.5 && long < 0.65 && wide > 0.55 && y0 > 0.5 && x0 > -0.3) return 8;     // and before
  return 0;
}
const kindOf = new Map([...box].map(([r, q]) => [r, piece(q)]));
let T = [];
for (let t = 0; t < nt0; t++) T.push([I[t * 3], I[t * 3 + 1], I[t * 3 + 2], kindOf.get(find(W[I[t * 3]]))]);

// ---- the lines the paint runs along, each a number that is nothing on it
const clamp = (v) => Math.min(1, Math.max(0, v));
const mask = (u, v, c) => { const x = Math.min(S - 1.001, Math.max(0, u * S - 0.5)), y = Math.min(S - 1.001, Math.max(0, v * S - 0.5)), i = Math.floor(x), j = Math.floor(y), a = x - i, d = y - j, at = (p, q) => MASK[(q * S + p) * 2 + c];
  return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - d) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * d; };
const line = (x) => 0.405 + 0.03 * clamp((x + 1.2) / 2.6) + 0.035 * Math.sin((x + 1.5) * 1.3), wide = (x) => 0.012 + 0.03 * clamp((x + 1.3) / 2.4);
const slope = (x) => 0.36 + 0.2 * (x + 0.2) + 0.09 * Math.sin(x * 2.2), spine = (x) => 0.035 + 0.05 * clamp((x + 1.5) / 0.9);
const mats = (p, u) => mask(u[0], u[1], 0) - 0.24, metal = (p, u) => mask(u[0], u[1], 1) - 0.5;
const CUTS = [
  [2, mats], [2, (p) => p[1] - line(p[0]) - wide(p[0])], [2, (p) => p[1] - line(p[0]) + wide(p[0])],
  [2, (p) => Math.abs(p[2]) - 0.36],
  [1, metal], [1, (p) => p[1] - 0.312], [1, (p) => p[1] - 0.288],
  [3, (p) => p[1] - slope(p[0])], [3, (p) => p[1] - slope(p[0]) - 0.008], [3, (p) => p[1] - slope(p[0]) - 0.02],
  [4, (p) => Math.abs(p[2]) - spine(p[0])],
];
const point = (v) => [P[v * 3], P[v * 3 + 1], P[v * 3 + 2]], place = (v) => [U[v * 2], U[v * 2 + 1]], mix = (a, c, t) => a.map((q, e) => q + (c[e] - q) * t);
/** a new corner on the edge between two, `t` of the way */
function between(a, c, t) {
  P.push(...mix(point(a), point(c), t)); U.push(...mix(place(a), place(c), t));
  const n = mix(N.slice(a * 3, a * 3 + 3), N.slice(c * 3, c * 3 + 3), t), l = Math.hypot(...n) || 1;
  N.push(...n.map((q) => q / l));
  const v = P.length / 3 - 1;
  W.push(weld(v));
  return v;
}
const edge = (a, c) => (W[a] < W[c] ? W[a] * 1e7 + W[c] : W[c] * 1e7 + W[a]);
const long = (a, c) => Math.hypot(P[a * 3] - P[c * 3], P[a * 3 + 1] - P[c * 3 + 1], P[a * 3 + 2] - P[c * 3 + 2]);
/** her triangles about a line made no longer than `h`, so that the cut follows it */
function finer(kind, f, h) {
  for (let round = 0; round < 7; round++) {
    const split = new Set();
    for (const [a, c, d, k] of T) {
      if (k !== kind) continue;
      const L = [long(a, c), long(c, d), long(d, a)];
      if (Math.max(...L) <= h) continue;
      const [p, q, r] = [a, c, d].map(point), [u, v, w] = [a, c, d].map(place), s = [];
      for (const [i, j] of [[1, 0], [0, 1], [0, 0], [0.5, 0.5], [0.5, 0], [0, 0.5], [0.33, 0.33], [0.6, 0.2], [0.2, 0.6], [0.2, 0.2]]) { const m = 1 - i - j; s.push(f([0, 1, 2].map((e) => m * p[e] + i * q[e] + j * r[e]), [0, 1].map((e) => m * u[e] + i * v[e] + j * w[e])) > 0); }
      if (s.every((x) => x === s[0])) continue;
      [[a, c], [c, d], [d, a]].forEach(([i, j], e) => { if (L[e] > h * 0.75) split.add(edge(i, j)); });
    }
    if (!split.size) return;
    const mid = new Map(), out = [];
    const half = (a, c) => { const k = Math.min(a, c) * 1e7 + Math.max(a, c); if (!mid.has(k)) mid.set(k, between(Math.min(a, c), Math.max(a, c), 0.5)); return mid.get(k); };
    for (const [a, c, d, k] of T) {
      const m = [[a, c], [c, d], [d, a]].map(([i, j]) => (split.has(edge(i, j)) ? half(i, j) : -1)), n = m.filter((x) => x >= 0).length;
      if (!n) { out.push([a, c, d, k]); continue; }
      if (n === 3) { out.push([a, m[0], m[2], k], [m[0], c, m[1], k], [m[2], m[1], d, k], [m[0], m[1], m[2], k]); continue; }
      // (turned so that the first edge is a split one, and with two the last is not)
      const e = n === 1 ? m.findIndex((x) => x >= 0) : (m.findIndex((x) => x < 0) + 1) % 3, [i, j, l] = [0, 1, 2].map((q) => [a, c, d][(e + q) % 3]), [x, y] = [m[e], m[(e + 1) % 3]];
      if (n === 1) out.push([i, x, l, k], [x, j, l, k]); else out.push([x, j, y, k], [i, x, y, k], [i, y, l, k]);
    }
    T = out;
  }
}
/** her triangles cut in two along a line */
function cut(kind, f) {
  const made = new Map(), val = new Map(), out = [];
  const at = (v) => { if (!val.has(v)) val.set(v, f(point(v), place(v))); return val.get(v); };
  const cross = (a, c) => {
    const k = Math.min(a, c) * 1e7 + Math.max(a, c);
    if (made.has(k)) return made.get(k);
    let [i, j] = a < c ? [a, c] : [c, a], lo = 0, hi = 1;
    const up = at(i) > 0;
    for (let n = 0; n < 24; n++) { const t = (lo + hi) / 2; if ((f(mix(point(i), point(j), t), mix(place(i), place(j), t)) > 0) === up) lo = t; else hi = t; }
    const t = (lo + hi) / 2, v = t < 0.04 ? i : t > 0.96 ? j : between(i, j, t);
    made.set(k, v);
    return v;
  };
  for (const tri of T) {
    const [a, c, d, k] = tri, s = k === kind ? [a, c, d].map((v) => at(v) > 0) : null;
    if (!s || (s[0] === s[1] && s[1] === s[2])) { out.push(tri); continue; }
    const e = s[0] === s[1] ? 2 : s[1] === s[2] ? 0 : 1, [p, q, r] = [0, 1, 2].map((i) => tri[(e + i) % 3]), x = cross(p, q), y = cross(p, r);
    for (const [i, j, l] of [[p, x, y], [x, q, r], [x, r, y]]) if (i !== j && j !== l && l !== i) out.push([i, j, l, k]);
  }
  T = out;
}
for (const [kind, f] of CUTS) { finer(kind, f, 0.035); cut(kind, f); }

// ---- which paint each triangle is
const paint = T.map(([a, c, d, k]) => {
  const p = [0, 1, 2].map((e) => (P[a * 3 + e] + P[c * 3 + e] + P[d * 3 + e]) / 3), u = [0, 1].map((e) => (U[a * 2 + e] + U[c * 2 + e] + U[d * 2 + e]) / 3), up = (N[a * 3 + 1] + N[c * 3 + 1] + N[d * 3 + 1]) / 3, z = Math.abs(p[2]);
  if (k === 1) return metal(p, u) > 0 ? 0 : Math.abs(p[1] - 0.3) < 0.012 ? 3 : 4;
  if (k === 2) return mats(p, u) > 0 ? 5 : Math.abs(p[1] - line(p[0])) < wide(p[0]) && z > 0.36 ? 2 : 1;
  if (k === 3) { const o = p[1] - slope(p[0]); return o < 0 ? 2 : o > 0.008 && o < 0.02 ? 3 : 1; }
  return k === 4 ? (z < spine(p[0]) && up > 0.25 ? 1 : 2) : k === 5 ? 3 : k === 6 ? 2 : k === 7 || k === 8 ? 6 : 0;
});
console.log(`${NAME}: ${nt0} triangles as she came, ${T.length} with her paint's lines cut in; of each paint ${[0, 1, 2, 3, 4, 5, 6].map((g) => paint.filter((q) => q === g).length)}`);

initSync({ module: readFileSync(new URL('../../src/wasm/remesh/remesh_core_bg.wasm', import.meta.url)) });
const none = new Float32Array(0), used = new Map(), pos = [], nrm = [], uv = [], idx = [];
for (const [a, c, d] of T) for (const v of [a, c, d]) { if (!used.has(v)) { used.set(v, used.size); pos.push(...point(v)); nrm.push(...N.slice(v * 3, v * 3 + 3)); uv.push(...place(v)); } idx.push(used.get(v)); }
for (const most of [T.length, ...STEPS.split(',').map(Number)]) {
  const R = new Remesher();
  R.set_geometry(Float32Array.from(pos), Float32Array.from(nrm), Float32Array.from(uv), none, Uint32Array.from(idx), Uint32Array.from(paint));
  const said = most < T.length ? JSON.parse(R.decimate_keep_uv(most, 40)) : { deviation: 0, deviationMax: 0 };
  const [p, n, u, i, g] = most < T.length ? [R.positions(), R.normals(), R.uvs(), R.indices(), R.tri_materials()] : [pos, nrm, uv, idx, paint];
  // (a corner two paints share is two corners)
  const own = new Map(), o = { p: [], n: [], u: [], g: [], i: [] };
  for (let t = 0; t < i.length; t++) { const v = i[t], k = v * 8 + g[Math.floor(t / 3)]; if (!own.has(k)) { own.set(k, own.size); for (let e = 0; e < 3; e++) { o.p.push(p[v * 3 + e]); o.n.push(n[v * 3 + e]); } o.u.push(u[v * 2], u[v * 2 + 1]); o.g.push(k % 8); } o.i.push(own.get(k)); }
  const h = Buffer.alloc(12), tag = `${D}/${NAME}cut_${most < T.length ? most : 'all'}`;
  h.write('ACM1'); h.writeUInt32LE(o.g.length, 4); h.writeUInt32LE(o.i.length, 8);
  writeFileSync(`${tag}.bin`, Buffer.concat([h, ...[o.p, o.n, o.u].map((a) => Buffer.from(Float32Array.from(a).buffer)), Buffer.from(Uint32Array.from(o.i).buffer)]));
  writeFileSync(`${tag}.grp`, Buffer.from(o.g));
  console.log(`${tag.split('/').pop()}: ${o.i.length / 3} triangles, ${o.g.length} corners, ${(said.deviation * 1000).toFixed(2)} mm off, ${(said.deviationMax * 1000).toFixed(1)} at most`);
}
copyFileSync(`${D}/${NAME}_normal0.rgba`, `${D}/${NAME}_plain_normal.rgba`);

// ---- her hire number, on both sides forward of the rider's foot
JSON.parse(readFileSync(`${D}/${NAME}_jobs.json`, 'utf8')).forEach((job, k) => {
  writeFileSync(`${D}/${NAME}name_${k}.json`, JSON.stringify({ lay: [1, -1].map((from) => ({ text: `CHALE 0${3 + 2 * k}`, high: 0.075, x: -0.77, y: 0.476, from, colour: job.ink, slant: 0.16 })) }));
  // (and once more on the last step, the middle level: farther off her side, for that one lies up to 7 mm off, and rounder)
  const steps = STEPS.split(',');
  for (const [step, out, off, fine] of [[steps[0], `${NAME}name_${k}`, '0.003', '0.0012'], ...(steps.length > 1 ? [[steps.at(-1), `${NAME}name_mid_${k}`, '0.013', '0.006']] : [])])
    console.log(String(execFileSync('node', [new URL('letters.mjs', import.meta.url).pathname, D, `${NAME}cut_${step}`, `${NAME}name_${k}.json`, out, off, fine])).trim());
});
