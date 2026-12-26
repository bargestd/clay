// The open buildings' solids for the game's collision (wasm/accra-gen/src/solids.rs), a file a chunk:
//
//   node tools/solids/dump.mjs                                      what every authored building draws, on flat ground
//   (cd wasm/accra-solids && cargo build --offline --release)
//   wasm/accra-solids/target/release/plans pipeline/cache/solids landmark <pictures> > pipeline/cache/solids/open-landmark.tsv
//   wasm/accra-solids/target/release/pick pipeline/cache/solids <spec|landmark>      which are open, and what is met of each
//   node tools/solids/bake.mjs [--src=pipeline/cache/solids] [--out=public/data/v1/solids]      simplified, packed;
//                                    src/gen/solids.gen.ts: which chunks (with --out, in that folder: a trial)
//
// Made again when an authored building's spec, a landmark's model or the footprints change (the footprint is found by where
// its middle is, so a new pack alone does not matter).
//
// A file: 'SOL1', how many buildings; a building: its footprint's middle (two f64), the height its outline is pulled up
// from (0: not at all) and to, how many parts; a part: its origin (two f64), the box its ground is read by (four f32 from
// the origin), how (0 the ground at the box's corner, 1 the lowest under the box, 2 the mean, 3 the footprint's, 4 each corner on
// the ground under itself), how many corners, how many indices are walked on and how many not; the corners (int16 centimetres from the origin and that
// ground), the indices (uint16), each padded to four bytes. Little-endian.
import { execFileSync } from 'node:child_process';
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { thin } from './thin.mjs';

const ROOT = new URL('../..', import.meta.url).pathname, arg = (k) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
const SRC = arg('src') ?? join(ROOT, 'pipeline/cache/solids'), OUT = arg('out') ?? join(ROOT, 'public/data/v1/solids');
/** how far a face may move (m): in reach of somebody on foot, and above that (at 12 cm a flat roof of the Kempinski came out tilted) */
const NEAR = 0.04, FAR = 0.05, REACH = 5;
/** pieces smaller than this across are left out (m): letters, handles, brackets; higher up, more */
const SMALL = 0.25, SMALL_FAR = 0.7;
/** a face whose normal's up part is over this is walked on (wasm/accra-gen/src/roads/collide.rs COL_UP) */
const UP = 0.7;

/** loose pieces that came out of the remesher further off than they may be, and stayed as they were */
let kept = 0;

/** a part's triangles welded, its loose small pieces dropped, simplified: corners and indices. The two faces of a wall
 *  drawn from both sides are kept apart (a flat closed shape without an edge costs nothing to fold away:
 *  whole walls were gone), and one of two flat faces with the same corners is enough */
function simplify(T, keep, first, count, draped) {
  const map = new Map(), pos = [], tri = [], side = [], stripe = [], hue = [];
  for (let k = first * 9; k < (first + count) * 9; k += 9) {
    const t = [0, 3, 6].map((o) => {
      const key = `${Math.round(T[k + o] * 200)},${Math.round(T[k + o + 1] * 200)},${Math.round(T[k + o + 2] * 200)}`;
      let v = map.get(key);
      if (v === undefined) { v = pos.length / 3; map.set(key, v); pos.push(T[k + o], T[k + o + 1], T[k + o + 2]); }
      return v;
    });
    if (t[0] === t[1] || t[1] === t[2] || t[0] === t[2]) continue;
    const e = (i, a) => pos[t[i] * 3 + a] - pos[t[0] * 3 + a], n = [e(1, 1) * e(2, 2) - e(1, 2) * e(2, 1), e(1, 2) * e(2, 0) - e(1, 0) * e(2, 2), e(1, 0) * e(2, 1) - e(1, 1) * e(2, 0)], l = Math.hypot(...n);
    if (l < 1e-9) continue;
    const main = [2, 1, 0].find((a) => Math.abs(n[a]) > 0.02 * l);   // (up, else north, else east)
    tri.push(t); side.push(n[main] > 0 ? 0 : 1); stripe.push(keep[k / 9] & 1); hue.push(keep[k / 9] >> 1);
  }
  // flat faces: triangles of one side joined over an edge in one plane; the back one of two with the same corners goes
  const face = Int32Array.from(tri, (_, i) => i), top = (i) => { while (face[i] !== i) i = face[i] = face[face[i]]; return i; }, edges = new Map();
  const plane = tri.map((t) => { const p = (i, a) => pos[t[i] * 3 + a], e = (i, a) => p(i, a) - p(0, a), n = [e(1, 1) * e(2, 2) - e(1, 2) * e(2, 1), e(1, 2) * e(2, 0) - e(1, 0) * e(2, 2), e(1, 0) * e(2, 1) - e(1, 1) * e(2, 0)], l = Math.hypot(...n); return n.map((x) => x / l); });
  tri.forEach((t, i) => { for (let k = 0; k < 3; k++) { const a = t[k], b = t[(k + 1) % 3], key = `${Math.min(a, b)},${Math.max(a, b)},${side[i]}`, o = edges.get(key); if (o === undefined) edges.set(key, i); else if (plane[o].reduce((m, x, q) => m + x * plane[i][q], 0) > 0.9999) face[top(i)] = top(o); } });
  const corners = new Map();
  tri.forEach((t, i) => { const r = top(i); (corners.get(r) ?? corners.set(r, new Set()).get(r)).add(t[0]).add(t[1]).add(t[2]); });
  const fronts = new Set(), name = (r) => [...corners.get(r)].sort((a, b) => a - b).join();
  for (const r of corners.keys()) if (!side[r]) fronts.add(name(r));
  const back = new Set([...corners.keys()].filter((r) => side[r] && fronts.has(name(r))));
  // (each side its own corners)
  const idx = [], held = [], tint = [], own = new Map(), nv = pos.length / 3, same = Array.from({ length: nv }, (_, i) => i);
  tri.forEach((t, i) => {
    if (back.has(top(i))) return;
    held.push(stripe[i]); tint.push(hue[i]);
    for (const v of t) { if (!side[i]) { idx.push(v); continue; } let w = own.get(v); if (w === undefined) { w = pos.length / 3; own.set(v, w); pos.push(pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]); same.push(v); } idx.push(w); }
  });
  // loose pieces: corners joined by triangles
  const up = Int32Array.from(same), root = (i) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
  for (let k = 0; k < idx.length; k += 3) { const a = root(idx[k]); up[root(idx[k + 1])] = a; up[root(idx[k + 2])] = a; }
  const box = new Map();
  for (let i = 0; i < up.length; i++) {
    const r = root(i), b = box.get(r) ?? box.set(r, [9e9, 9e9, 9e9, -9e9, -9e9, -9e9]).get(r);
    for (let a = 0; a < 3; a++) { b[a] = Math.min(b[a], pos[i * 3 + a]); b[a + 3] = Math.max(b[a + 3], pos[i * 3 + a]); }
  }
  // (a wall's stripes, `pick`'s .keep, are left as they are)
  const sets = [[], []], hues = [[], []], out = [];
  for (let k = 0; k < idx.length; k += 3) {
    const b = box.get(root(idx[k])), high = b[2] > REACH, d = Math.hypot(b[3] - b[0], b[4] - b[1], b[5] - b[2]);
    if (d < (high ? SMALL_FAR : SMALL)) continue;
    if (held[k / 3]) out.push(idx[k], idx[k + 1], idx[k + 2]);
    else { sets[high ? 1 : 0].push(idx[k], idx[k + 1], idx[k + 2]); hues[high ? 1 : 0].push(tint[k / 3]); }
  }
  const P = Float32Array.from(pos);
  // (draped: its corners are what follows the terrain, so none is taken away)
  if (draped) return { P, out: [...out, ...sets[0], ...sets[1]] };
  // (thinned by Kobina's remesher: its corners are new ones, put after the others)
  const Q = [...pos];
  for (const [k, err] of [NEAR, FAR].entries()) if (sets[k].length) {
    const { p, tri: left, held = 0 } = thin(P, sets[k], (t) => root(sets[k][t * 3]) * 128 + hues[k][t], err), o = Q.length / 3;
    kept += held;
    for (const v of p) Q.push(v);
    for (const i of left) out.push(o + i);
  }
  return { P: Q, out };
}

const chunks = new Map();
let before = 0, after = 0, bytes = 0;
const done = new Set();
for (const kind of ['landmark', 'spec']) {
  const b = readFileSync(join(SRC, `pick-${kind}.bin`)), T = new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)), keep = readFileSync(join(SRC, `pick-${kind}.keep`));
  for (const it of JSON.parse(readFileSync(join(SRC, `pick-${kind}.json`), 'utf8'))) {
    // (one with a hand-built model and a spec is drawn by its model)
    if (done.has(it.foot)) continue;
    done.add(it.foot);
    const parts = [];
    for (const p of it.parts) {
      const { P, out } = simplify(T, keep, p.first, p.count, p.ground === 255);
      // (centimetres: a corner of nothing left out; the faces walked on first)
      const use = new Map(), v = [], walk = [], solid = [];
      // (from the item's origin, or from the part's own middle where it lies further off than 16 bits of centimetres go)
      const mid = [0, 1].map((a) => { let lo = 9e9, hi = -9e9; for (const i of out) { lo = Math.min(lo, P[i * 3 + a]); hi = Math.max(hi, P[i * 3 + a]); } return Math.max(-lo, hi) > 327 ? Math.round((lo + hi) / 2) : 0; });
      const corner = (i) => { const q = [0, 1, 2].map((a) => Math.round((P[i * 3 + a] - (mid[a] ?? 0)) * 100)), k = q.join(); let j = use.get(k); if (j === undefined) { j = v.length / 3; use.set(k, j); v.push(...q); } return j; };
      for (let k = 0; k < out.length; k += 3) {
        const t = [corner(out[k]), corner(out[k + 1]), corner(out[k + 2])];
        if (t[0] === t[1] || t[1] === t[2] || t[0] === t[2]) continue;
        const e = (i, a) => v[t[i] * 3 + a] - v[t[0] * 3 + a], n = [e(1, 1) * e(2, 2) - e(1, 2) * e(2, 1), e(1, 2) * e(2, 0) - e(1, 0) * e(2, 2), e(1, 0) * e(2, 1) - e(1, 1) * e(2, 0)];
        const l = Math.hypot(...n);
        if (l < 4) continue;                                        // (under 2 cm2)
        (n[2] / l > UP ? walk : solid).push(...t);
      }
      if (v.length / 3 > 65535 || v.some((q) => Math.abs(q) > 32767)) throw new Error(`${it.foot}: too wide or too many corners`);
      const gr = kind === 'spec' ? { how: 3, box: [0, 0, 0, 0] } : p.ground === 255 ? { how: 4, box: [0, 0, 0, 0] } : p.ground === 0 ? { how: 0, box: [it.ground[0] - it.x, it.ground[1] - it.y, 0, 0] }
        : { how: it.groups[p.ground - 1].mid ? 2 : 1, box: it.groups[p.ground - 1].box.map((q, a) => q - (a & 1 ? it.y : it.x)) };
      gr.box = gr.box.map((q, a) => (gr.how === 3 || gr.how === 4 || (gr.how === 0 && a > 1) ? q : q - mid[a & 1]));
      before += p.count; after += (walk.length + solid.length) / 3;
      parts.push({ ...gr, x: it.x + mid[0], y: it.y + mid[1], v, walk, solid });
    }
    const key = `${it.at[2]}_${it.at[3]}`;
    (chunks.get(key) ?? chunks.set(key, []).get(key)).push({ it, parts });
  }
}

mkdirSync(OUT, { recursive: true });
for (const f of readdirSync(OUT)) if (/^\d+_\d+\.bin$/.test(f)) rmSync(join(OUT, f));
const rows = [];
for (const [key, list] of [...chunks].sort(([a], [b]) => (a < b ? -1 : 1))) {
  const pad = (n) => (n + 3) & ~3;
  const size = 8 + list.reduce((n, { parts }) => n + 32 + parts.reduce((m, p) => m + 48 + pad(p.v.length * 2) + pad((p.walk.length + p.solid.length) * 2), 0), 0);
  const d = new DataView(new ArrayBuffer(size));
  let o = 0;
  const u32 = (x) => { d.setUint32(o, x, true); o += 4; }, f32 = (x) => { d.setFloat32(o, x, true); o += 4; }, f64 = (x) => { d.setFloat64(o, x, true); o += 8; };
  u32(0x314c4f53); u32(list.length);
  for (const { it, parts } of list) {
    f64(it.at[0]); f64(it.at[1]); f32(it.cut); f32(it.top); u32(parts.length); u32(0);
    for (const p of parts) {
      f64(p.x); f64(p.y); p.box.forEach(f32); u32(p.how); u32(p.v.length / 3); u32(p.walk.length); u32(p.solid.length);
      for (const q of p.v) { d.setInt16(o, q, true); o += 2; }
      o = pad(o);
      for (const q of [...p.walk, ...p.solid]) { d.setUint16(o, q, true); o += 2; }
      o = pad(o);
    }
  }
  if (o !== size) throw new Error(`${key}: ${o} of ${size} bytes`);
  writeFileSync(join(OUT, `${key}.bin`), Buffer.from(d.buffer));
  bytes += size;
  rows.push([key, list.length, list.reduce((n, { parts }) => n + parts.reduce((m, p) => m + (p.walk.length + p.solid.length) / 3, 0), 0), size]);
}
writeFileSync(arg('out') ? join(OUT, 'solids.gen.ts') : join(ROOT, 'src/gen/solids.gen.ts'), `// Generated by tools/solids/bake.mjs: the chunks with a building open at the ground, whose solids lie in
// <data>/solids/<column>_<row>.bin (src/gen/solids.ts).
export const SOLID_CHUNKS: ReadonlySet<string> = new Set('${rows.map((r) => r[0]).join(' ')}'.split(' '));
`);
// (the hairline gaps the rounding leaves: wasm/accra-solids/src/bin/close.rs)
const closed = execFileSync(join(ROOT, 'wasm/accra-solids/target/release/close'), [OUT], { encoding: 'utf8' });
rows.sort((a, b) => b[2] - a[2]);
console.log(`${[...chunks.values()].reduce((n, l) => n + l.length, 0)} buildings in ${rows.length} chunks; ${before} triangles picked, ${after} kept, ${(bytes / 1024).toFixed(0)} KB; ${kept} loose pieces the remesher took too far, left as they were`);
process.stdout.write(closed);
console.log('the largest:', rows.slice(0, 8).map((r) => `${r[0]}: ${r[1]} buildings, ${r[2]} triangles, ${(r[3] / 1024).toFixed(0)} KB`).join('; '));
