// The cars' seats, from full detail down to what the game draws: each piece (back, cushion, head rest) of each design is made in full (wasm/accra-cabin/examples/seats.rs) and
// brought down through Kobina's remesher (src/wasm/remesh, in triangles), every level from the full one itself. A piece goes in closed, for the outline to be all that is
// weighed; what a corner of a level faces, and where it is on its picture, is then read off the full surface, so a level is lit as round as the full one. A design's levels go beside its file, src/npc/cabins/<id>.seats.bin, which kit.rs places.
//   node tools/npc/seats.mjs [H1 M1 ...: those designs, else all] [--own=340,160,190] [--other=170,84,96] [--light=..] [--full: the full ones in place of the first two, to look at] [--dry]
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import init, { Remesher } from '../../src/wasm/remesh/remesh_core.js';

const root = new URL('../../', import.meta.url).pathname, has = (k) => process.argv.includes(`--${k}`), opt = (k, d) => (process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d).split(',').map(Number);
// (the least that still look like the full ones, by the steps in docs/research/car-interiors/RULES.md; a piece: back, cushion, head rest)
const LEVELS = [opt('light', '40,18,16'), opt('other', '170,84,96'), opt('own', '340,160,190')], PIECES = 3;
await init({ module_or_path: readFileSync(new URL('../../src/wasm/remesh/remesh_core_bg.wasm', import.meta.url)) });
const dir = mkdtempSync(`${tmpdir()}/seats-`); mkdirSync(dir, { recursive: true });
const at = `${root}src/npc/cabins/`, asked = process.argv.slice(2).filter((a) => !a.startsWith('--')), designs = asked.length ? asked : readdirSync(at).filter((f) => /^\w+\.json$/.test(f)).map((f) => f.slice(0, -5));
execFileSync('cargo', ['run', '-q', '--release', '--example', 'seats', '--', dir, '5', ...designs.map((d) => `${at}${d}.json`)], { cwd: `${root}wasm/accra-cabin`, encoding: 'utf8' });
const SHUT = 255, sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
function read(f) {
  const b = readFileSync(f), buf = b.buffer.slice(b.byteOffset, b.byteOffset + b.length), [nv, nt, nc] = new Uint32Array(buf, 0, 3); let k = 12; const take = (T, n) => { const a = new T(buf, k, n); k += n * 4; return a; };
  const charts = [...take(Uint32Array, nc)]; return { nv, nt, charts, p: take(Float32Array, nv * 3), n: take(Float32Array, nv * 3), uv: take(Float32Array, nv * nc * 2), face: take(Uint32Array, nt), idx: take(Uint32Array, nt * 3) };
}
/** the nearest place on the full surface: its face, its weights; `on`: which faces count */
function nearest(m, q, on) {
  let best = 1e9, got = null;
  for (let t = 0; t < m.nt; t++) {
    if (!on(t)) continue;
    const [a, b, c] = [0, 1, 2].map((k) => { const v = m.idx[t * 3 + k] * 3; return [m.p[v], m.p[v + 1], m.p[v + 2]]; }), ab = sub(b, a), ac = sub(c, a), ap = sub(q, a), d1 = dot(ab, ap), d2 = dot(ac, ap), bp = sub(q, b), d3 = dot(ab, bp), d4 = dot(ac, bp), cp = sub(q, c), d5 = dot(ab, cp), d6 = dot(ac, cp);
    let v, w; const vc = d1 * d4 - d3 * d2, vb = d5 * d2 - d1 * d6, va = d3 * d6 - d5 * d4;
    if (d1 <= 0 && d2 <= 0) [v, w] = [0, 0]; else if (d3 >= 0 && d4 <= d3) [v, w] = [1, 0]; else if (vc <= 0 && d1 >= 0 && d3 <= 0) [v, w] = [d1 / (d1 - d3), 0]; else if (d6 >= 0 && d5 <= d6) [v, w] = [0, 1]; else if (vb <= 0 && d2 >= 0 && d6 <= 0) [v, w] = [0, d2 / (d2 - d6)]; else if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { w = (d4 - d3) / (d4 - d3 + (d5 - d6)); v = 1 - w; } else { const e = 1 / (va + vb + vc); v = vb * e; w = vc * e; }
    const e = [ap[0] - ab[0] * v - ac[0] * w, ap[1] - ab[1] * v - ac[1] * w, ap[2] - ab[2] * v - ac[2] * w], far = dot(e, e); if (far < best) { best = far; got = { t, w: [1 - v - w, v, w] }; }
  }
  return { ...got, far: Math.sqrt(best) };
}
function down(m, count) {
  let p = m.p, idx = m.idx;
  // (where two pictures meet the surface is drawn up into a ridge a millimetre and a half high: an edge the remesher follows, so that a border stays a line)
  const on = Array.from({ length: m.nv }, () => new Set()), up = m.p.slice(); for (let t = 0; t < m.nt; t++) if (m.face[t] !== SHUT) for (let c = 0; c < 3; c++) on[m.idx[t * 3 + c]].add(m.face[t]);
  on.forEach((s, k) => { if (s.size > 1) for (let a = 0; a < 3; a++) up[k * 3 + a] += 0.0015 * m.n[k * 3 + a]; });
  if (count < m.nt) {
    const R = new Remesher(), none = new Float32Array(0);
    try {
      R.set_geometry(up, none, none, none, m.idx, new Uint32Array(m.nt)); R.prepare(); R.decimate(count, 45); R.unwrap(180, 45, 0.001); const q = R.positions(), at = new Map(), own = []; idx = R.indices();
      idx = idx.map((k) => { const key = [0, 1, 2].map((a) => Math.round(q[k * 3 + a] * 1e5)).join(); if (!at.has(key)) { at.set(key, own.length / 3); own.push(q[k * 3], q[k * 3 + 1], q[k * 3 + 2]); } return at.get(key); }); p = Float32Array.from(own);
    } finally { R.free(); }
  }
  // each face's picture is the full surface's under its middle; each corner's direction and its place on that picture are the full surface's where it is
  const at = (k) => [p[k * 3], p[k * 3 + 1], p[k * 3 + 2]], all = () => true, open = (t) => m.face[t] !== SHUT, spots = [], v = [], own = new Map(), tri = []; let off = 0;
  for (let k = 0; k < p.length / 3; k++) { const s = nearest(m, at(k), open); spots.push(s); if (p !== m.p) for (let a = 0; a < 3; a++) p[k * 3 + a] = [0, 1, 2].reduce((e, c) => e + s.w[c] * m.p[m.idx[s.t * 3 + c] * 3 + a], 0); }
  for (let t = 0; t < idx.length; t += 3) {
    const c = [idx[t], idx[t + 1], idx[t + 2]], mid = [0, 1, 2].map((a) => (at(c[0])[a] + at(c[1])[a] + at(c[2])[a]) / 3), n = nearest(m, mid, all), chart = m.face[n.t]; if (chart === SHUT) continue; off = Math.max(off, n.far);
    for (const k of c) {
      const key = `${k},${chart}`; if (!own.has(key)) { own.set(key, v.length); const s = spots[k], f = [0, 1, 2].map((q) => m.idx[s.t * 3 + q]), g = m.charts.indexOf(chart), mix = (get) => s.w[0] * get(f[0]) + s.w[1] * get(f[1]) + s.w[2] * get(f[2]);
        v.push({ p: at(k), n: [0, 1, 2].map((a) => mix((x) => m.n[x * 3 + a])), uv: [0, 1].map((a) => mix((x) => m.uv[(x * m.charts.length + g) * 2 + a])), chart }); }
      tri.push(own.get(key));
    }
  }
  // (and the full surface's own corners from the level: what a level has cut off)
  const L = { nt: tri.length / 3, p: Float32Array.from(v.flatMap((x) => x.p)), idx: tri }; if (idx !== m.idx) for (let k = 0; k < m.nv; k += 7) if (m.used.has(k)) off = Math.max(off, nearest(L, [m.p[k * 3], m.p[k * 3 + 1], m.p[k * 3 + 2]], all).far);
  return { v, tri, off };
}
for (const d of designs) { const out = []; for (let q = 0; q < PIECES; q++) {
  const full = read(`${dir}/${d}-${q}.bin`), line = []; full.used = new Set(); for (let t = 0; t < full.nt; t++) if (full.face[t] !== SHUT) for (let c = 0; c < 3; c++) full.used.add(full.idx[t * 3 + c]);
  LEVELS.forEach((L, l) => {
    const { v, tri, off } = down(full, has('full') && l ? 1e9 : L[q]), nt = tri.length / 3, b = Buffer.alloc(4 + v.length * 14 + tri.length * 2); b.writeUInt16LE(v.length, 0); b.writeUInt16LE(nt, 2); let o = 4;
    for (const x of v) {
      x.p.forEach((e, a) => b.writeInt16LE(Math.round(e * 20000), o + a * 2)); const s = Math.hypot(...x.n) || 1; x.n.forEach((e, a) => b.writeInt8(Math.round((e / s) * 127), o + 6 + a)); b.writeUInt8(x.chart, o + 9);
      x.uv.forEach((e, a) => b.writeUInt16LE(Math.round(Math.min(1, Math.max(0, e)) * 65535), o + 10 + a * 2)); o += 14;
    }
    for (const x of tri) { b.writeUInt16LE(x, o); o += 2; }
    out.push(b); line.push(`${nt} (${(off * 1000).toFixed(1)} mm)`);
  });
  console.log(`${d} ${['back', 'cushion', 'head rest'][q]}: full ${full.nt}, light ${line[0]}, other ${line[1]}, own ${line[2]}`);
}
  const all = Buffer.concat(out); if (!has('dry')) writeFileSync(`${at}${d}.seats.bin`, all); console.log(`${d}: ${(all.length / 1024).toFixed(1)} KB`);
}
