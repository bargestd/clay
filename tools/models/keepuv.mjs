// A model from outside brought down with its maker's own places in its picture kept (Kobina's remesher, its "keep UVs" reduction), for what is
// looked at from two metres: baked onto places of its own (tools/models/stepdown.mjs) every edge of every piece of the picture is a row of small
// teeth there, however large the picture (the fishing boat's roof and window frames, 25 Dec 2026). From the source, as every step is.
//
//   node tools/models/keepuv.mjs <dir> <name> <triangles> [spare u,v] [--near=x0,y0,z0,x1,y1,z1,mm] [--out=<dir>/<name>]
//
// `--near`: what has its middle in that box (m) is looked at from half a metre, and each piece of it is brought down by itself, a quarter at a
// time from the source, only while no place of it is further than `mm` off. <triangles> is then the rest's alone. All of her inside brought down as one
// took the gauges and switches first, being small (Kobina, 2 Jan 2027: "its dashboard look decimated from remeshing").
//
// <name>_src.bin, _nrm.bin, _albedo0, _normal0 and _orm0 are tools/models/source.py's (and shippaint.py's). Out: <name>_own<count>.bin ("ACM1") and
// its pictures as stepdown.mjs names them. `spare`: where in the picture what has a material of its own lies (the lamp's glass).
import { copyFileSync, readFileSync, writeFileSync } from 'node:fs';
import { initSync, Remesher } from '../../src/wasm/remesh/remesh_core.js';

const args = process.argv.slice(2), opt = (k) => args.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3), [D, NAME, COUNT, SPARE] = args.filter((a) => !a.startsWith('--')), NEAR = opt('near')?.split(',').map(Number);
const b = readFileSync(`${D}/${NAME}_src.bin`), nv = b.readUInt32LE(4), nt = b.readUInt32LE(8), nb = readFileSync(`${D}/${NAME}_nrm.bin`), own = (d, o, n, T) => new T(d.buffer.slice(d.byteOffset + o, d.byteOffset + o + n * 4));
const P = own(b, 12, nv * 3, Float32Array), U = own(b, 12 + nv * 12, nv * 2, Float32Array), I = own(b, 12 + nv * 20, nt * 3, Uint32Array), M = own(b, 12 + nv * 20 + nt * 12, nt, Uint32Array), N = own(nb, 0, nv * 3, Float32Array);
const spare = (SPARE ?? '0.5,0.5').split(',').map(Number);
for (let t = 0; t < nt; t++) if (M[t]) for (let e = 0; e < 3; e++) U.set(spare, I[t * 3 + e] * 2);
initSync({ module: readFileSync(new URL('../../src/wasm/remesh/remesh_core_bg.wasm', import.meta.url)) });
const raw = (a) => Buffer.from(a.buffer, a.byteOffset, a.byteLength), out = opt('out') ?? `${D}/${NAME}_own${COUNT}`;
/** some of her triangles brought down to `count` from the source */
function down(tris, count) {
  const R = new Remesher(), to = new Map(), at = [], idx = new Uint32Array(tris.length * 3);
  tris.forEach((t, k) => { for (let e = 0; e < 3; e++) { const v = I[t * 3 + e]; if (!to.has(v)) { to.set(v, at.length); at.push(v); } idx[k * 3 + e] = to.get(v); } });
  const of = (a, n) => Float32Array.from({ length: at.length * n }, (_, k) => a[at[(k / n) | 0] * n + (k % n)]);
  R.set_geometry(of(P, 3), of(N, 3), of(U, 2), new Float32Array(0), idx, new Uint32Array(tris.length));
  const said = JSON.parse(R.decimate_keep_uv(count, 40)), g = { p: R.positions(), n: R.normals(), u: R.uvs(), i: R.indices(), off: 1000 * said.deviation, most: 1000 * said.deviationMax };
  R.free(); return g;
}
const parts = [], rest = [];
if (!NEAR) rest.push(...Array.from({ length: nt }, (_, t) => t));
else {
  // (her pieces: what shares a place)
  const root = Array.from({ length: nv }, (_, v) => v), find = (v) => { while (root[v] !== v) v = root[v] = root[root[v]]; return v; }, same = new Map(), of = new Map();
  for (let v = 0; v < nv; v++) { const k = [0, 1, 2].map((e) => Math.round(P[v * 3 + e] * 1e4)).join(); if (same.has(k)) root[find(v)] = find(same.get(k)); else same.set(k, v); }
  for (let t = 0; t < nt; t++) { root[find(I[t * 3])] = find(I[t * 3 + 1]); root[find(I[t * 3 + 1])] = find(I[t * 3 + 2]); }
  for (let t = 0; t < nt; t++) { const k = find(I[t * 3]); if (!of.has(k)) of.set(k, []); of.get(k).push(t); }
  for (const tris of of.values()) {
    const lo = [9, 9, 9], hi = [-9, -9, -9]; for (const t of tris) for (let e = 0; e < 3; e++) for (let c = 0; c < 3; c++) { const x = P[I[t * 3 + e] * 3 + c]; lo[c] = Math.min(lo[c], x); hi[c] = Math.max(hi[c], x); }
    if (![0, 1, 2].every((c) => { const m = (lo[c] + hi[c]) / 2; return m > NEAR[c] && m < NEAR[c + 3]; })) { rest.push(...tris); continue; }
    let best = down(tris, tris.length);
    for (let n = Math.floor(tris.length * 0.75); n >= 6; n = Math.floor(n * 0.75)) { const g = down(tris, n); if (g.most > NEAR[6] || g.i.length >= best.i.length) break; best = g; }
    console.log(`  ${[0, 1, 2].map((c) => ((lo[c] + hi[c]) / 2).toFixed(2)).join(', ')}: ${tris.length} -> ${best.i.length / 3}, ${best.most.toFixed(2)} mm at most`); parts.push(best);
  }
}
parts.push(down(rest, +COUNT));
const all = (k, T) => T.from(parts.flatMap((g) => Array.from(g[k]))), p = all('p', Float32Array), n = all('n', Float32Array), u = all('u', Float32Array), i = Uint32Array.from(parts.flatMap((g, k) => { const from = parts.slice(0, k).reduce((s, q) => s + q.p.length / 3, 0); return Array.from(g.i, (x) => x + from); })), head = Buffer.alloc(12);
head.write('ACM1'); head.writeUInt32LE(p.length / 3, 4); head.writeUInt32LE(i.length, 8);
writeFileSync(`${out}.bin`, Buffer.concat([head, raw(p), raw(n), raw(u), raw(i)]));
for (const [from, to] of [['albedo0', 'color'], ['normal0', 'normal'], ['orm0', 'orm']]) copyFileSync(`${D}/${NAME}_${from}.rgba`, `${out}_${to}.rgba`);
let lo = 9, hi = -9;
for (const v of u) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
console.log(`${NAME}: ${nt} -> ${i.length / 3} triangles, ${p.length / 3} corners, ${parts.at(-1).off.toFixed(2)} mm off (${Math.max(...parts.map((g) => g.most)).toFixed(1)} at most), its places from ${lo.toFixed(2)} to ${hi.toFixed(2)}`);
