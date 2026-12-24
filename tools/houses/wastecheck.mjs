// The waste bins' loops that were TypeScript until 18 Dec 2026, against the Rust that took their place, on the same
// recorded-seed inputs: the litter laid on the ground (src/render/refuse.ts layLitter -> wasm/accra-bins select and lay), the
// nearest of the lists (refuse.ts nearest -> accra-bins nearest) and the side a skip's litter lies on (src/gen/wasteBins.ts
// litterSide -> wasm/accra-gen bins.rs litter_*). The TypeScript is kept here as it was, as the reference only.
//   node tools/houses/wastecheck.mjs [--bench]
import { readFileSync } from 'node:fs';
import { initSync as binsInit, Bins } from '../../src/wasm/bins/accra_bins.js';
import { initSync as genInit, BinSites, Yard } from '../../src/wasm/pkg/accra_gen.js';

const root = new URL('../../', import.meta.url);
const mem = binsInit({ module: readFileSync(new URL('src/wasm/bins/accra_bins_bg.wasm', root)) }).memory;
genInit({ module: readFileSync(new URL('src/wasm/pkg/accra_gen_bg.wasm', root)) });
let seed = 1;
const rnd = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const ground = (x, y) => 20 + 3 * Math.sin(x * 0.05) + 2 * Math.cos(y * 0.07) + 0.1 * Math.sin(x * 0.9 + y);
const VIEW = new Float32Array(33), CAP = 12;

// ---- as they were
function layOld(near, mid, sideOf, to, inst) {
  let n = 0;
  for (const from of [near, mid]) {
    const a = from.m, ai = from.i;
    for (let i = 0; i < from.n && n < CAP; i++) {
      const s = i * 16, o = n * 16, X = a[s + 12], Z = a[s + 14], side = sideOf(X, -Z);
      if (side === 2) continue;
      const c = side === 1 ? -1 : 1, xx = c * a[s], xz = c * a[s + 2], zx = c * a[s + 8], zz = c * a[s + 10];
      const h = (x, z) => ground(X + xx * x + zx * z, -(Z + xz * x + zz * z));
      const p = h(-1.4, -1.6), q = h(1.4, -1.6), r = h(-1.4, 1.3), t = h(1.4, 1.3);
      const sx = (q - p + t - r) / 5.6, sz = (r - p + t - q) / 5.8;
      for (let k = 0; k < 16; k++) to[o + k] = a[s + k];
      to[o] = xx; to[o + 1] = sx; to[o + 2] = xz; to[o + 8] = zx; to[o + 9] = sz; to[o + 10] = zz;
      to[o + 13] = (p + q + r + t) / 4 + 0.15 * sz + 0.004;
      for (let k = 0; k < 4; k++) inst[n * 4 + k] = ai[i * 4 + k];
      n++;
    }
  }
  return n;
}
function nearestOld(a, n, p) {
  let best = Infinity;
  for (let i = 0; i < n; i++) { const d = Math.hypot(a[i * 16 + 12] - p.x, a[i * 16 + 13] - p.y, a[i * 16 + 14] - p.z); if (d < best) best = d; }
  return best;
}
const LINE_HALF = { 0: 0.15, 1: 0.15, 10: -1, 11: -1, 12: -1, 13: -1, 31: 0.2, 32: 0.3 };
function sideOld(x, y, head, L, W, q) {
  const hit = [0, 0], fx = Math.sin(head), fy = Math.cos(head), P = [];
  for (const side of [1, -1]) for (const out of [1.12, 1.45, 1.8]) for (let a = -1.6; a < 1.7; a += 0.4) P.push(x + fx * out * side + fy * a, y + fy * out * side - fx * a);
  const taken = new Uint8Array(P.length / 2);
  const line = (v, v0, n, ox, oy, q, half) => {
    for (let i = v0; i + 1 < v0 + n; i++) {
      const ax = ox + v[2 * i] * q - x, ay = oy + v[2 * i + 1] * q - y, dx = (v[2 * i + 2] - v[2 * i]) * q, dy = (v[2 * i + 3] - v[2 * i + 1]) * q, l2 = dx * dx + dy * dy || 1;
      const t = Math.min(1, Math.max(0, -(ax * dx + ay * dy) / l2));
      if (Math.hypot(ax + dx * t, ay + dy * t) > 3 + half) continue;
      for (let k = 0; k < taken.length; k++) {
        const px = P[2 * k] - x - ax, py = P[2 * k + 1] - y - ay, u = Math.min(1, Math.max(0, (px * dx + py * dy) / l2));
        if (Math.hypot(px - dx * u, py - dy * u) < half + 0.12) taken[k] = 1;
      }
    }
  };
  for (let k = 0; k < L.kind.length; k++) { const w = LINE_HALF[L.kind[k]]; if (w !== undefined) line(L.v, L.first[k], L.len[k], L.ox, L.oy, q, w < 0 ? Math.max(0.4, L.w[k] / 10) / 2 + 0.15 : w); }
  for (let k = 0; k < W.len.length; k++) line(W.v, W.first[k], W.len[k], L.ox, L.oy, q, 0.12);
  for (let k = 0; k < taken.length; k++) hit[k < taken.length / 2 ? 0 : 1] += taken[k];
  return hit[0] <= 1 ? 0 : hit[1] <= 1 ? 1 : 2;
}

// ---- the litter and the nearest
const view = (b, k) => { const n = b.count(k); return { n, m: new Float32Array(mem.buffer, b.mats_ptr(k), n * 16).slice(), i: new Float32Array(mem.buffer, b.insts_ptr(k), n * 4).slice() }; };
function layNew(b) {
  const n = b.laid(), at = new Float64Array(mem.buffer, b.points_ptr(), n * 8), h = new Float64Array(mem.buffer, b.heights_ptr(), n * 4);
  for (let i = 0; i < n * 4; i++) h[i] = ground(at[2 * i], at[2 * i + 1]);
  b.lay();
}
function scene(n) {
  const recs = [];
  for (let k = 0; k < n; k++) recs.push(42, 3000 + (rnd() - 0.5) * 240, -1500 + (rnd() - 0.5) * 240, 20 + rnd(), rnd() * 6.2832, (Math.floor(rnd() * 5) << 3) | (Math.floor(rnd() * 16) << 6) | (Math.floor(rnd() * 3) << 10));
  const r = new Float32Array(recs), b = new Bins();
  b.set(1, r);
  const sideOf = (x, y) => { for (let i = 0; i < r.length; i += 6) if (Math.abs(r[i + 1] - x) < 0.2 && Math.abs(r[i + 2] - y) < 0.2) return (r[i + 5] >> 10) & 3; return 0; };
  return { b, sideOf };
}
const select = (b) => b.select(VIEW, 3000, 22, 1500, 18, 72, 1.5, 150, 250);
let differ = 0, floats = 0, rows = 0, nearOff = 0;
for (let s = 0; s < 400; s++) {
  const { b, sideOf } = scene(1 + Math.floor(rnd() * 40));
  select(b);
  const near = view(b, 1), mid = view(b, 6), to = new Float32Array(CAP * 16), inst = new Float32Array(CAP * 4);
  const n = layOld(near, mid, sideOf, to, inst);
  layNew(b);
  const got = view(b, 19);
  if (got.n !== n) { differ++; continue; }
  rows += n; floats += n * 20;
  for (let k = 0; k < n * 16; k++) if (!Object.is(to[k], got.m[k])) differ++;
  for (let k = 0; k < n * 4; k++) if (!Object.is(inst[k], got.i[k])) differ++;
  const p = { x: 3000 + rnd() * 9, y: 22, z: 1500 + rnd() * 9 };
  b.nearest(p.x, p.y, p.z);
  const d = new Float32Array(mem.buffer, b.near_ptr(), 15)[3], was = nearestOld(got.m, n, p);
  if (d !== was) nearOff = Math.max(nearOff, Math.abs(d - was));
  b.free();
}
console.log(`litter laid: ${rows} skips, ${floats} floats, ${differ} differ; nearest: at most ${(nearOff * 1000).toFixed(4)} mm apart (f32 against f64)`);

// ---- the side: a skip by random kerbs, drains, lane lines and walls
function lines(n) {
  const kind = [], len = [], first = [], w = [], v = [];
  for (let k = 0; k < n; k++) {
    const m = 2 + Math.floor(rnd() * 6); let x = (rnd() - 0.5) * 24, y = (rnd() - 0.5) * 24; const a = rnd() * 6.2832;
    kind.push([0, 1, 10, 11, 12, 13, 31, 32, 20, 40][Math.floor(rnd() * 10)]); len.push(m); first.push(v.length / 2); w.push(Math.floor(rnd() * 20));
    for (let i = 0; i < m; i++) { v.push(Math.round(x / 0.05), Math.round(y / 0.05)); x += Math.cos(a) * 3 + rnd() - 0.5; y += Math.sin(a) * 3 + rnd() - 0.5; }
  }
  return { kind: new Uint8Array(kind), len: new Uint16Array(len), first: new Uint32Array(first), w: new Uint8Array(w), v: new Int32Array(v), ox: OX, oy: OY };
}
// (a market's skip, placed by the Rust itself against nothing but the market; the lines come after)
const OX = 4500, OY = -6250, RING = new Float32Array([-10, -5, 10, -5, 10, 5, -10, 5].map((v, i) => v + (i & 1 ? OY : OX)));
function market(st, yd, s) {
  yd.begin(OX, OY, 200); yd.build(); st.begin(OX, OY, 200);
  st.buildings(yd, new Uint32Array([7, 20, 1, s]), new Uint8Array([0]), new Float32Array(4).fill(NaN), new Uint16Array([4]), RING);
  const r = st.take();
  for (let k = 0; k < r.length; k += 7) if (r[k] === 42) return { k, x: r[k + 1], y: r[k + 2], h: r[k + 3], v: r[k + 4] };
  return null;
}
const sideNew = (st, L, W) => {
  if (!st.litter_begin()) return;
  st.litter_lines(L.kind, L.len, L.first, L.w, L.v, 0, OX, OY, 0.05);
  st.litter_walls(W.len, W.first, W.v, 0, OX, OY, 0.05);
  st.litter_end();
};
const st = new BinSites(), yd = new Yard(), sides = [0, 0, 0];
let asked = 0, wrong = 0;
for (let s = 0; s < 6000; s++) {
  const k = market(st, yd, s);
  if (!k) continue;
  const L = lines(1 + Math.floor(rnd() * 14)), W = lines(Math.floor(rnd() * 4));
  const was = sideOld(k.x, k.y, k.h, L, W, 0.05);
  sideNew(st, L, W);
  const v = st.take()[k.k + 4];
  asked++; sides[was]++;
  if (v !== (k.v | (was << 10) | (was === 2 ? 1 << 14 : 0))) wrong++;
}
console.log(`side of the litter: ${asked} skips (${sides[0]} before it, ${sides[1]} behind, ${sides[2]} nowhere), ${wrong} differ`);

if (process.argv.includes('--bench')) {
  const { b, sideOf } = scene(6);
  const to = new Float32Array(CAP * 16), inst = new Float32Array(CAP * 4), p = { x: 3001, y: 22, z: 1502 };
  select(b); layNew(b);
  const near = view(b, 1), mid = view(b, 6), lit = view(b, 19);
  const time = (f, n) => { for (let i = 0; i < n; i++) f(); const r = []; for (let k = 0; k < 9; k++) { const t = performance.now(); for (let i = 0; i < n; i++) f(); r.push((performance.now() - t) / n * 1e6); } return r.sort((x, y) => x - y)[4]; };
  // (what a frame did: the fill, the middle, the heap and the litter each asked for its nearest)
  const lists = [near, near, mid, lit]; let sink = 0;
  console.log(`a frame's nearest (${lists.map((l) => l.n).join(', ')} in the lists): TypeScript ${time(() => { for (const l of lists) sink += nearestOld(l.m, l.n, p); }, 200000).toFixed(0)} ns, Rust ${time(() => { b.nearest(p.x, p.y, p.z); }, 200000).toFixed(0)} ns`);
  const a = time(() => { select(b); }, 50000), c = time(() => { select(b); layNew(b); }, 50000);
  console.log(`a refresh's litter: TypeScript ${time(() => { layOld(near, mid, sideOf, to, inst); }, 50000).toFixed(0)} ns, Rust ${(c - a).toFixed(0)} ns (both with the page's ground heights)`, sink ? '' : ' ');
  let m = null; for (let s = 0; !m; s++) m = market(st, yd, s);
  const L = lines(3000), W = lines(800);
  console.log(`a skip's side among 3,000 lines and 800 walls: TypeScript ${(time(() => { sink += sideOld(m.x, m.y, m.h, L, W, 0.05); }, 400) / 1000).toFixed(0)} us, Rust ${(time(() => { sideNew(st, L, W); }, 400) / 1000).toFixed(0)} us`);
  // the city's own changed in the editor (world.json `bins`), at about what is loaded round the camera: what a step in the
  // editor costs (every chunk's made again), what a click does, and a chunk that comes in with the edits there
  const own = new Bins(), N = 1600, per = 40, chunk = [];
  for (let k = 0; k < N / per; k++) {
    const r = []; for (let i = 0; i < per; i++) r.push(41, 3000 + (rnd() - 0.5) * 1500, -1500 + (rnd() - 0.5) * 1500, 20, rnd() * 6.28, Math.floor(rnd() * 5) << 3);
    chunk.push(new Float32Array(r)); own.set(k, chunk[k]);
  }
  const edits = (n) => { const e = new Float32Array(n * 13); for (let i = 0; i < n; i++) { const r = chunk[i % chunk.length], j = 6 * (Math.floor(i / chunk.length) % per); e.set([41, r[j + 1], r[j + 2], i % 2 ? 1 : 2, r[j + 1] + 1, r[j + 2], 20, 0, 0, 0, 1, 0, 0], i * 13); } return e; };
  const us = (f, n) => (time(f, n) / 1000).toFixed(1);
  const plain = us(() => { own.set(0, chunk[0]); }, 2000);
  for (const n of [1, 500]) { const e = edits(n); console.log(`${n} edits over ${N} bins: an editor step ${us(() => { own.set_edits(e); }, 200)} us, a click's pick ${us(() => { own.pick(3000, 22, 1500, 0.7, -0.14, 0.7, 150, 250); }, 2000)} us, a chunk of ${per} in ${us(() => { own.set(0, chunk[0]); }, 2000)} us (none: ${plain} us)`); }
}
