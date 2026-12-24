// The placed shoes made lighter (Kobina, 13 Dec 2026: "Use the remesh tool to reduce tri count for everything that can
// use a reduction (remesh as tris not quads to keep shape and actual tri count low. Also don't be too aggressive reduce
// percentage gradually while checking to ensure shape is kept)", and "for the shoes if we can only use only one foot's
// shoe per shoe, reference and mirror, it can save us something").
//
// Each shoe's left side, as import.mjs packed it (kept as made in .cache/shoes-asmade/<model>/ the first time), is
// taken down by Kobina's remesh in triangles with its UVs, UV seams, openings, materials and separate pieces kept
// (bespoke/reduce.ts reduceKeepUvBy: his Keep UVs), a step at a time: 90 %, 80 % ... of its triangles. At each step the
// shape is measured both ways: the new surface from the old (remesh's own deviation) and the old from the new (every
// vertex and face middle of the shoe as made against the new surface), in mm. The steps stop at the first that breaks
// a level's bound; the level is the step before it:
//   L0 (as made, close up)    every point within 0.30 mm both ways, the mean within 0.03 mm
//   L1 (middle distance)      within 1.5 mm
//   L2, L3 (near and middle; far)   at most 1,300 and 260 triangles a foot: farCut
// and none shows more of the shoe inside out than the shoe as made does (swapShare: a lining through a thin upper; by
// 0.05 points of its area at L0 and 0.25 at L1 and L2), nor more than SEEN_BOUNDS of something other than the shoe as
// made shows there (seenShare: a layer under it come through; 0.5, 3 and 6 points).
// Normals are the shoe's own, carried from the shoe as made: the mean of its normals over each new vertex's patch, on
// the side the new faces look to (carryNormals). The right shoe is the left mirrored at draw time (shoe.json side R
// `mirrorOf: 'L'`) where as made it is the left mirrored, UVs and all (mirrorsLeft): its mesh is not kept, only its
// hide maps (made here from the mirrored left, as import.mjs makes them). A right of its own (its own UVs: a word on it
// reads the right way round, which the left mirrored would turn) is made lighter as the left is and kept. Textures over
// 1024 px get a 1024 copy in small/ for the street's people (the editor's Wardrobe keeps the files as made).
//
//   node tools/human/wardrobe/shoes/lighten.mjs [model,...] [--scan]   (--scan: the steps measured, nothing written)
//   node tools/human/wardrobe/shoes/lighten.mjs [model,...] --normals  (the written levels' normals carried again)
//   node tools/human/wardrobe/shoes/lighten.mjs [model,...] --again    (the left cut at its last run's shares, not searched)
//   node tools/human/wardrobe/shoes/lighten.mjs [model,...] --far      (the far levels alone made again: farCut)
//   node tools/human/wardrobe/shoes/lighten.mjs [model,...] --mirrors  (whether each right as made is the left mirrored)
import '../../ts_hooks.mjs';
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { here } from '../../../clay.mjs';
import { hideMaps, SHOES } from './import.mjs';
import { shoeLevels } from '../mapLevels.mjs';

const url = (p) => new URL(`file://${here(p)}`).href;
const REMESH = await import(url('src/wasm/remesh/remesh_core.js'));
REMESH.initSync({ module: readFileSync(here('src/wasm/remesh/remesh_core_bg.wasm')) });
const RED = await import(url('src/human/wardrobe/bespoke/reduce.ts'));
RED.setRemesher(() => new REMESH.Remesher());
const HUMAN = await import(url('src/wasm/human/accra_human.js'));
HUMAN.initSync({ module: readFileSync(here('src/wasm/human/accra_human_bg.wasm')) });

export const ASMADE = here('.cache/shoes-asmade');
export const STEPS = [0.9, 0.8, 0.7, 0.6, 0.5, 0.45, 0.4, 0.35, 0.3, 0.26, 0.22, 0.19, 0.16, 0.13, 0.11, 0.09, 0.075, 0.06, 0.05, 0.04, 0.03, 0.025, 0.02];
/** each level's bound (mm): the most a point strays either way, and for L0 the mean too */
export const BOUNDS = [{ max: 0.3, mean: 0.03 }, { max: 1.5, mean: 0.2 }, { max: 4, mean: 0.6 }];
/** each level's bound on the surface shown inside out (swapShare), in points of the shoe's area over the shoe as
 *  made's own (a level of the mary-janes at +1.2 showed its lining through its upper, the high heels' at +0.5) */
export const SWAP_BOUNDS = [0.05, 0.25, 0.25];
/** each level's bound on the surface where the cut shows something other than the shoe as made there (seenShare: another
 *  layer come through, a hole, the inside), in points of its area. Set from the shoes judged at the size each level is
 *  drawn (lookcheck --px: L1 at a 30 px shoe, L2 at 9 px), 13 Dec 2026: every level that looked as made there was under
 *  0.2 / 2.7 / 4.2; the skate shoes' insole sank under the lining at L1 and L2 (11.7, 16.6), a solid black inside */
export const SEEN_BOUNDS = [0.5, 3, 6];
/** the most triangles a foot a level may have, whatever its bound (Kobina, 20 Dec 2026: 60,000 triangles for a whole
 *  person at the close level, who wears L1: ladder.ts): 8,000 of them a pair (the far levels' are `farCut`'s: 20 Dec 2026 a far person's shoes were 4,464 of their 5,141 triangles). L0 is the editor's alone */
export const MOST = [Infinity, 4000, 1300, 260];
/** the levels a remesh may make only when it keeps the shoe this well: the most a point strays (mm), and the surface
 *  that shows something else (points of it); past either, the shoe is thinned by cells too (cells.rs: any count, on any
 *  pieces) and the nearer of the two to the shoe is taken. Level 1 (where its measured cut is over its most) is drawn for people 200 to 400 px tall, a pixel 4 to
 *  9 mm of them; level 2 is drawn for people 60 to 200 px tall, a pixel 9 to 29 mm of them; level 3 under that */
const FAR = { 1: { mm: 3, other: 5 }, 2: { mm: 6, other: 8 }, 3: { mm: 12, other: 16 } };
/** fewest triangles a level is cut to */
const LEAST = 300;
/** the copies' size for the street (px) */
export const SMALL = 1024;

// ---- the closest point on a mesh's surface (a uniform grid over its triangles)
function grid(pos, tri) {
  const nt = tri.length / 3, lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < pos.length; i++) { lo[i % 3] = Math.min(lo[i % 3], pos[i]); hi[i % 3] = Math.max(hi[i % 3], pos[i]); }
  const ext = [0, 1, 2].map((k) => hi[k] - lo[k] + 1e-6), cells = Math.cbrt(nt / 2), size = Math.max(...ext) / Math.max(4, cells);
  const dims = ext.map((e) => Math.max(1, Math.ceil(e / size)));
  const at = (x, k) => Math.min(dims[k] - 1, Math.max(0, Math.floor((x - lo[k]) / size)));
  const lists = new Map();
  for (let t = 0; t < nt; t++) {
    const b0 = [Infinity, Infinity, Infinity], b1 = [-Infinity, -Infinity, -Infinity];
    for (let j = 0; j < 3; j++) for (let k = 0; k < 3; k++) { const x = pos[3 * tri[3 * t + j] + k]; b0[k] = Math.min(b0[k], x); b1[k] = Math.max(b1[k], x); }
    for (let i = at(b0[0], 0); i <= at(b1[0], 0); i++) for (let j = at(b0[1], 1); j <= at(b1[1], 1); j++) for (let k = at(b0[2], 2); k <= at(b1[2], 2); k++) {
      const c = (i * dims[1] + j) * dims[2] + k;
      let l = lists.get(c); if (!l) lists.set(c, (l = [])); l.push(t);
    }
  }
  return { pos, tri, lo, size, dims, at, lists };
}
/** the closest point of triangle abc to p: [squared distance, barycentric u, v, w] */
function closestTri(p, a, b, c) {
  const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], ac = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], ap = [p[0] - a[0], p[1] - a[1], p[2] - a[2]];
  const dot = (x, y) => x[0] * y[0] + x[1] * y[1] + x[2] * y[2];
  const d1 = dot(ab, ap), d2 = dot(ac, ap);
  let u, v, w;
  if (d1 <= 0 && d2 <= 0) { u = 1; v = 0; w = 0; } else {
    const bp = [p[0] - b[0], p[1] - b[1], p[2] - b[2]], d3 = dot(ab, bp), d4 = dot(ac, bp);
    if (d3 >= 0 && d4 <= d3) { u = 0; v = 1; w = 0; } else {
      const vc = d1 * d4 - d3 * d2;
      if (vc <= 0 && d1 >= 0 && d3 <= 0) { const t = d1 / (d1 - d3); u = 1 - t; v = t; w = 0; } else {
        const cp = [p[0] - c[0], p[1] - c[1], p[2] - c[2]], d5 = dot(ab, cp), d6 = dot(ac, cp);
        if (d6 >= 0 && d5 <= d6) { u = 0; v = 0; w = 1; } else {
          const vb = d5 * d2 - d1 * d6;
          if (vb <= 0 && d2 >= 0 && d6 <= 0) { const t = d2 / (d2 - d6); u = 1 - t; v = 0; w = t; } else {
            const va = d3 * d6 - d5 * d4;
            if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { const t = (d4 - d3) / (d4 - d3 + (d5 - d6)); u = 0; v = 1 - t; w = t; } else {
              const den = 1 / (va + vb + vc); v = vb * den; w = vc * den; u = 1 - v - w;
            }
          }
        }
      }
    }
  }
  const q = [a[0] * u + b[0] * v + c[0] * w, a[1] * u + b[1] * v + c[1] * w, a[2] * u + b[2] * v + c[2] * w];
  return [(q[0] - p[0]) ** 2 + (q[1] - p[1]) ** 2 + (q[2] - p[2]) ** 2, u, v, w];
}
const V = (pos, i) => [pos[3 * i], pos[3 * i + 1], pos[3 * i + 2]];
const faceNormal = (pos, tri, t) => {
  const a = V(pos, tri[3 * t]), b = V(pos, tri[3 * t + 1]), c = V(pos, tri[3 * t + 2]);
  const n = [(b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]), (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]), (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])];
  return n;
};
/** the triangles within `reach` of p, nearest first: [d², t, u, v, w] */
function near(g, p, reach) {
  const { pos, tri, size, dims, at, lists } = g, out = [], seen = new Set();
  const r = Math.ceil(reach / size), c = [at(p[0], 0), at(p[1], 1), at(p[2], 2)];
  for (let i = Math.max(0, c[0] - r); i <= Math.min(dims[0] - 1, c[0] + r); i++) for (let j = Math.max(0, c[1] - r); j <= Math.min(dims[1] - 1, c[1] + r); j++) for (let k = Math.max(0, c[2] - r); k <= Math.min(dims[2] - 1, c[2] + r); k++) {
    for (const t of lists.get((i * dims[1] + j) * dims[2] + k) ?? []) {
      if (seen.has(t)) continue; seen.add(t);
      const h = closestTri(p, V(pos, tri[3 * t]), V(pos, tri[3 * t + 1]), V(pos, tri[3 * t + 2]));
      if (h[0] <= reach * reach) out.push([h[0], t, h[1], h[2], h[3]]);
    }
  }
  return out.sort((x, y) => x[0] - y[0]);
}
/** the distance (m) from p to the surface, looking out to `cap` */
function distance(g, p, cap) {
  for (let reach = g.size; ; reach *= 2) {
    const h = near(g, p, reach);
    if (h.length) return Math.sqrt(h[0][0]);
    if (reach > cap) return cap;
  }
}

/** the shoe as made: a side's pos, nrm, uv, index and each triangle's material (the left's by default) */
function readLeft(model, side = 'L') {
  const dir = `${SHOES}/${model}`, keep = `${ASMADE}/${model}`;
  if (!existsSync(`${keep}/mesh.bin`)) { mkdirSync(keep, { recursive: true }); copyFileSync(`${dir}/mesh.bin`, `${keep}/mesh.bin`); copyFileSync(`${dir}/shoe.json`, `${keep}/shoe.json`); }
  const m = JSON.parse(readFileSync(`${keep}/shoe.json`, 'utf8')), buf = readFileSync(`${keep}/mesh.bin`);
  const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
  const d = m.sides.find((s) => s.side === side);
  const pos = new Float32Array(ab, d.at.pos, 3 * d.vertices).slice(), nrm = new Float32Array(ab, d.at.nrm, 3 * d.vertices).slice(), uv = new Float32Array(ab, d.at.uv, 2 * d.vertices).slice();
  const index = new Uint32Array(ab, d.at.index, 3 * d.triangles).slice(), mat = new Uint32Array(d.triangles);
  for (const g of d.groups) mat.fill(g.material, g.first, g.first + g.count);
  return { manifest: m, side: d, pos, nrm, uv, index, mat };
}

/** the shoe as made against a cut: both ways, in mm (mean, the 99.9th and the most). The shoe as made is read where it
 *  has surface: the corners and middles of its triangles with area (a corner no triangle uses, or one only on
 *  triangles with none, is no part of its shape) */
function measure(src, srcGrid, cut, diag) {
  const g = grid(cut.pos, cut.tri), cap = 0.03, ds = [];
  let worstAt = null, most = 0;
  const probe = (p) => { const d = distance(g, p, cap); ds.push(d); if (d > most) { most = d; worstAt = p; } };
  const used = new Uint8Array(src.pos.length / 3);
  for (let t = 0; t < src.index.length / 3; t++) {
    const n = faceNormal(src.pos, src.index, t);
    if (Math.hypot(...n) < 1e-12) continue;
    const a = V(src.pos, src.index[3 * t]), b = V(src.pos, src.index[3 * t + 1]), c = V(src.pos, src.index[3 * t + 2]);
    for (let j = 0; j < 3; j++) used[src.index[3 * t + j]] = 1;
    probe([(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3, (a[2] + b[2] + c[2]) / 3]);
  }
  for (let v = 0; v < used.length; v++) if (used[v]) probe(V(src.pos, v));
  ds.sort((x, y) => x - y);
  const sum = ds.reduce((x, y) => x + y, 0);
  return { backMean: (1000 * sum) / ds.length, back999: 1000 * ds[Math.floor(0.999 * (ds.length - 1))], backMax: 1000 * most, worstAt: worstAt?.map((x) => +(x * 1000).toFixed(1)), fwdMean: 1000 * cut.deviation * diag, fwdMax: 1000 * cut.deviationMax * diag };
}

/** the share of the shoe as made's surface (by area) where the cut shows its other side: from outside each face of the
 *  shoe as made (3 mm along its normal), looking back along it, the first face of the cut hit faces away (a lining or
 *  the inside of a wall) and the first that faces the eye lies more than 0.2 mm behind it, or there is none (13 Dec
 *  2026: a thin shoe's lining came through its upper on the far levels, the mary-janes' at L2, within the distance
 *  bounds, the walls thinner than them; their lining and upper are one material, so it is the facing that tells).
 *  Faces whose look-back hits nothing are left out; at most `most` faces are looked from, spread evenly */
function swapShare(src, cut, most = 40000) {
  const g = grid(cut.pos, cut.tri), nt = src.index.length / 3, every = Math.max(1, Math.floor(nt / most));
  const P = cut.pos, T = cut.tri;
  let total = 0, bad = 0;
  for (let t = 0; t < nt; t += every) {
    const n = faceNormal(src.pos, src.index, t), dbl = Math.hypot(...n);
    if (dbl < 1e-12) continue;
    const a = V(src.pos, src.index[3 * t]), b = V(src.pos, src.index[3 * t + 1]), c = V(src.pos, src.index[3 * t + 2]);
    const d = [-n[0] / dbl, -n[1] / dbl, -n[2] / dbl], o = [0, 1, 2].map((k) => (a[k] + b[k] + c[k]) / 3 - d[k] * 0.003);
    const lo = [0, 1, 2].map((k) => Math.min(o[k], o[k] + d[k] * 0.006)), hi = [0, 1, 2].map((k) => Math.max(o[k], o[k] + d[k] * 0.006));
    let first = Infinity, firstMat = -1, own = Infinity;
    const seen = new Set();
    for (let i = g.at(lo[0], 0); i <= g.at(hi[0], 0); i++) for (let j = g.at(lo[1], 1); j <= g.at(hi[1], 1); j++) for (let k = g.at(lo[2], 2); k <= g.at(hi[2], 2); k++) {
      for (const u of g.lists.get((i * g.dims[1] + j) * g.dims[2] + k) ?? []) {
        if (seen.has(u)) continue; seen.add(u);
        // (Möller–Trumbore, either side)
        const p0 = 3 * T[3 * u], p1 = 3 * T[3 * u + 1], p2 = 3 * T[3 * u + 2];
        const e1 = [P[p1] - P[p0], P[p1 + 1] - P[p0 + 1], P[p1 + 2] - P[p0 + 2]], e2 = [P[p2] - P[p0], P[p2 + 1] - P[p0 + 1], P[p2 + 2] - P[p0 + 2]];
        const h = [d[1] * e2[2] - d[2] * e2[1], d[2] * e2[0] - d[0] * e2[2], d[0] * e2[1] - d[1] * e2[0]], det = e1[0] * h[0] + e1[1] * h[1] + e1[2] * h[2];
        if (Math.abs(det) < 1e-18) continue;
        const f = 1 / det, s0 = [o[0] - P[p0], o[1] - P[p0 + 1], o[2] - P[p0 + 2]], uu = f * (s0[0] * h[0] + s0[1] * h[1] + s0[2] * h[2]);
        if (uu < 0 || uu > 1) continue;
        const q = [s0[1] * e1[2] - s0[2] * e1[1], s0[2] * e1[0] - s0[0] * e1[2], s0[0] * e1[1] - s0[1] * e1[0]], vv = f * (d[0] * q[0] + d[1] * q[1] + d[2] * q[2]);
        if (vv < 0 || uu + vv > 1) continue;
        const tt = f * (e2[0] * q[0] + e2[1] * q[1] + e2[2] * q[2]);
        if (tt < 0 || tt > 0.006) continue;
        // (the cut face's normal N = e1 × e2 against the eye, which looks along d: d · N = −det, so it faces the eye
        // where det > 0)
        const facing = det > 0;
        if (tt < first) { first = tt; firstMat = facing ? 1 : 0; }
        if (facing && tt < own) own = tt;
      }
    }
    if (firstMat < 0) continue;
    total += dbl;
    if (firstMat === 0 && own - first > 0.0002) bad += dbl;
  }
  return total ? bad / total : 0;
}

/** the first face a ray from `o` along `d` (unit) meets within `reach`, either side: { t, tri, u, v, facing } (u, v the
 *  hit's weights on the triangle's second and third corners; facing: its normal against the ray), or null */
function firstHit(g, P, T, o, d, reach) {
  const lo = [0, 1, 2].map((k) => Math.min(o[k], o[k] + d[k] * reach)), hi = [0, 1, 2].map((k) => Math.max(o[k], o[k] + d[k] * reach));
  let best = null;
  const seen = new Set();
  for (let i = g.at(lo[0], 0); i <= g.at(hi[0], 0); i++) for (let j = g.at(lo[1], 1); j <= g.at(hi[1], 1); j++) for (let k = g.at(lo[2], 2); k <= g.at(hi[2], 2); k++) {
    for (const w of g.lists.get((i * g.dims[1] + j) * g.dims[2] + k) ?? []) {
      if (seen.has(w)) continue; seen.add(w);
      const p0 = 3 * T[3 * w], p1 = 3 * T[3 * w + 1], p2 = 3 * T[3 * w + 2];
      const e1 = [P[p1] - P[p0], P[p1 + 1] - P[p0 + 1], P[p1 + 2] - P[p0 + 2]], e2 = [P[p2] - P[p0], P[p2 + 1] - P[p0 + 1], P[p2 + 2] - P[p0 + 2]];
      const h = [d[1] * e2[2] - d[2] * e2[1], d[2] * e2[0] - d[0] * e2[2], d[0] * e2[1] - d[1] * e2[0]], det = e1[0] * h[0] + e1[1] * h[1] + e1[2] * h[2];
      if (Math.abs(det) < 1e-18) continue;
      const f = 1 / det, s0 = [o[0] - P[p0], o[1] - P[p0 + 1], o[2] - P[p0 + 2]], u = f * (s0[0] * h[0] + s0[1] * h[1] + s0[2] * h[2]);
      if (u < 0 || u > 1) continue;
      const q = [s0[1] * e1[2] - s0[2] * e1[1], s0[2] * e1[0] - s0[0] * e1[2], s0[0] * e1[1] - s0[1] * e1[0]], v = f * (d[0] * q[0] + d[1] * q[1] + d[2] * q[2]);
      if (v < 0 || u + v > 1) continue;
      const t = f * (e2[0] * q[0] + e2[1] * q[1] + e2[2] * q[2]);
      if (t < 0 || t > reach || (best && t >= best.t)) continue;
      // (N = e1 × e2; d · N = −det: the face looks at the ray's start where det > 0)
      best = { t, tri: w, u, v, facing: det > 0 };
    }
  }
  return best;
}

/** where on the textures a ray's hit is: [material, u, v] */
function hitUv(uv, T, mat, h) {
  const a = T[3 * h.tri], b = T[3 * h.tri + 1], c = T[3 * h.tri + 2], w0 = 1 - h.u - h.v;
  return [mat[h.tri], uv[2 * a] * w0 + uv[2 * b] * h.u + uv[2 * c] * h.v, uv[2 * a + 1] * w0 + uv[2 * b + 1] * h.u + uv[2 * c + 1] * h.v];
}

/** what the shoe as made shows, looked at from outside each face (3 mm along its normal, looking back), for `seenShare`:
 *  each look's ray, its weight (the face's area) and the places on the textures that count as the same there (the hit's
 *  and those of four looks a millimetre beside it, so a seam of the textures is no difference) with how near counts
 *  (4 mm of that face's surface on its texture). Faces whose look-back meets another face first, or one turned away,
 *  are left out (something over them, or the shoe shown inside out as made); at most `most`, spread evenly */
function seenRef(src, most = 40000) {
  const g = grid(src.pos, src.index), nt = src.index.length / 3, every = Math.max(1, Math.floor(nt / most)), out = [];
  for (let t = 0; t < nt; t += every) {
    const n = faceNormal(src.pos, src.index, t), dbl = Math.hypot(...n);
    if (dbl < 1e-12) continue;
    const ia = src.index[3 * t], ib = src.index[3 * t + 1], ic = src.index[3 * t + 2];
    const a = V(src.pos, ia), b = V(src.pos, ib), c = V(src.pos, ic);
    const d = [-n[0] / dbl, -n[1] / dbl, -n[2] / dbl], o = [0, 1, 2].map((k) => (a[k] + b[k] + c[k]) / 3 - d[k] * 0.003);
    const h = firstHit(g, src.pos, src.index, o, d, 0.006);
    if (!h || h.tri !== t || !h.facing) continue;
    // (two directions across the face, a millimetre each)
    const e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], el = Math.hypot(...e) || 1, t1 = e.map((x) => x / el);
    const t2 = [d[1] * t1[2] - d[2] * t1[1], d[2] * t1[0] - d[0] * t1[2], d[0] * t1[1] - d[1] * t1[0]];
    const same = [hitUv(src.uv, src.index, src.mat, h)];
    for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const o2 = [0, 1, 2].map((k) => o[k] + 0.001 * (x * t1[k] + y * t2[k])), h2 = firstHit(g, src.pos, src.index, o2, d, 0.006);
      if (h2 && h2.facing) same.push(hitUv(src.uv, src.index, src.mat, h2));
    }
    const uvArea = Math.abs((src.uv[2 * ib] - src.uv[2 * ia]) * (src.uv[2 * ic + 1] - src.uv[2 * ia + 1]) - (src.uv[2 * ic] - src.uv[2 * ia]) * (src.uv[2 * ib + 1] - src.uv[2 * ia + 1]));
    out.push({ o, d, w: dbl, same, near: Math.max(0.004, Math.sqrt(uvArea / dbl) * 0.004) });
  }
  return out;
}

/** the share of the shoe as made's surface (by area, of the looks `seenRef` kept) where the cut shows something else:
 *  looking back at a face of the shoe as made, the cut's first face is turned away (the shoe inside out there), or is
 *  at another place on the textures, or there is none within 6 mm (13 Dec 2026: the high heels' insole and the layer
 *  under it crossed on the far levels, the lower one showing through in patches, within the distance bounds and
 *  facing out as the insole does, which swapShare cannot see; a different place on the textures is what shows) */
function seenShare(ref, cut) {
  const g = grid(cut.pos, cut.tri);
  let total = 0, bad = 0;
  for (const r of ref) {
    total += r.w;
    const h = firstHit(g, cut.pos, cut.tri, r.o, r.d, 0.006);
    if (!h || !h.facing) { bad += r.w; continue; }
    const [m, u, v] = hitUv(cut.uv, cut.tri, cut.mat, h);
    if (!r.same.some((x) => x[0] === m && Math.hypot(x[1] - u, x[2] - v) <= r.near)) bad += r.w;
  }
  return total ? bad / total : 0;
}

/** the cut's normals carried from the shoe as made, filtered to the cut's size (13 Dec 2026: read at one point each, a
 *  vertex of a far level took a crease or a tread groove's slant from the fine surface under it, and its big triangles
 *  spread it into dark blotches, a sole into speckle): each vertex's the mean of the shoe as made's normals over its
 *  own patch (half its edges' mean length round it), each face weighted by its area there, by its nearness and by how
 *  far it looks the way the vertex looks (remesh's normal for it, which keeps the shoe's hard edges; else the cut's
 *  faces round it): a face turned away from it, past 45° (72° by the faces), counts for nothing. A vertex with no face of the shoe as made in its patch takes the nearest's that looks
 *  its way, as before */
function carryNormals(src, srcGrid, cut) {
  const nv = cut.pos.length / 3, around = new Float32Array(3 * nv), out = new Float32Array(3 * nv);
  const edge = new Float32Array(nv), edges = new Uint16Array(nv);
  for (let t = 0; t < cut.tri.length / 3; t++) {
    const n = faceNormal(cut.pos, cut.tri, t);
    for (let j = 0; j < 3; j++) {
      const a = cut.tri[3 * t + j], b = cut.tri[3 * t + ((j + 1) % 3)], l = Math.hypot(cut.pos[3 * a] - cut.pos[3 * b], cut.pos[3 * a + 1] - cut.pos[3 * b + 1], cut.pos[3 * a + 2] - cut.pos[3 * b + 2]);
      edge[a] += l; edges[a]++; edge[b] += l; edges[b]++;
      for (let k = 0; k < 3; k++) around[3 * a + k] += n[k];
    }
  }
  // (the way a vertex looks: remesh's normal for it where the cut has them, a hard edge's two sides each their own,
  // the faces round it otherwise; with remesh's, a face of the shoe as made past 45° from it is left out)
  const own = cut.nrm && cut.nrm.length === 3 * nv ? cut.nrm : null, agree = 0.7;
  // (a vertex on a hard edge, where the cut has another at its place with another normal, keeps remesh's: the shoe
  // as made is shaded flat there, as the spiky sandals' facets are, and a mean over the patch would round it. Only
  // where the shoe as made is split there too, its faces within a quarter of a millimetre shaded more than 6° apart:
  // remesh reads each side of a UV seam off that side's own faces, and on a smooth seam its two may differ by a few
  // degrees; kept as hard, they streaked the high heels' insole, 13 Dec 2026)
  const split = (p) => {
    const ns = [];
    for (const [, t, u, w1, w2] of near(srcGrid, p, 0.00025)) {
      const ia = src.index[3 * t], ib = src.index[3 * t + 1], ic = src.index[3 * t + 2];
      const n = [0, 1, 2].map((k) => src.nrm[3 * ia + k] * u + src.nrm[3 * ib + k] * w1 + src.nrm[3 * ic + k] * w2), l = Math.hypot(...n);
      if (l < 1e-9) continue;
      for (const m of ns) if ((m[0] * n[0] + m[1] * n[1] + m[2] * n[2]) / l < 0.995) return true;
      ns.push([n[0] / l, n[1] / l, n[2] / l]);
    }
    return false;
  };
  const hard = new Uint8Array(nv);
  if (own) {
    const at = new Map();
    for (let v = 0; v < nv; v++) {
      const key = `${Math.round(cut.pos[3 * v] * 1e5)},${Math.round(cut.pos[3 * v + 1] * 1e5)},${Math.round(cut.pos[3 * v + 2] * 1e5)}`;
      const list = at.get(key);
      if (list) list.push(v); else at.set(key, [v]);
    }
    for (const list of at.values()) {
      let apart = false;
      for (const a of list) for (const b of list) {
        if (a < b && own[3 * a] * own[3 * b] + own[3 * a + 1] * own[3 * b + 1] + own[3 * a + 2] * own[3 * b + 2] < 0.995) apart = true;
      }
      if (apart && split(V(cut.pos, list[0]))) for (const a of list) hard[a] = 1;
    }
  }
  // (and never against the cut's own faces: where the cut lays a thin slab flat, as the high heels' insole at L1, a
  // vertex's normal from remesh or from the shoe as made may be the slab's underside's, shading the face it is on from
  // behind: past 72° from the faces round it, those faces are what it looks by; 13 Dec 2026)
  const faces = (v) => { const f = V(around, v), l = Math.hypot(...f) || 1; return [f[0] / l, f[1] / l, f[2] / l]; };
  const along = (n, v) => { const f = faces(v), l = Math.hypot(...n) || 1; return (n[0] * f[0] + n[1] * f[1] + n[2] * f[2]) / l; };
  for (let v = 0; v < nv; v++) {
    // (off a hard edge, the cut's own faces round the vertex are what it looks by: remesh's normal there is the shoe as
    // made's at that point, which at a rim it rounds with normals bent across it, a low-poly trick that a level's
    // long triangles spread over a whole face: the high heels' insole at L1, its rim's sideways, 13 Dec 2026)
    const p = V(cut.pos, v), mine = own ? V(own, v) : null, want = hard[v] && mine && along(mine, v) > 0.3 ? mine : V(around, v), wl = Math.hypot(...want) || 1;
    if (hard[v]) { out.set([want[0] / wl, want[1] / wl, want[2] / wl], 3 * v); continue; }
    // (the patch: half the vertex's mean edge, 0.2 to 8 mm)
    const r = Math.min(0.008, Math.max(0.0002, (0.5 * edge[v]) / Math.max(1, edges[v])));
    const sum = [0, 0, 0];
    let got = 0;
    for (const [d2, t, u, w1, w2] of near(srcGrid, p, r)) {
      const fn = faceNormal(src.pos, src.index, t), fl = Math.hypot(...fn);
      if (fl < 1e-14) continue;
      const c = (fn[0] * want[0] + fn[1] * want[1] + fn[2] * want[2]) / (fl * wl);
      if (c <= agree) continue;
      const w = Math.min(0.5 * fl, Math.PI * r * r) * (1.05 - Math.sqrt(d2) / r) * c * c;
      const ia = src.index[3 * t], ib = src.index[3 * t + 1], ic = src.index[3 * t + 2];
      // (the shoe as made's normal there, or its face's own where that one is bent past 45° from the way the vertex
      // looks: a rim's rounding is not the face's)
      const sn = [0, 1, 2].map((k) => src.nrm[3 * ia + k] * u + src.nrm[3 * ib + k] * w1 + src.nrm[3 * ic + k] * w2), snl = Math.hypot(...sn) || 1;
      const use = (sn[0] * want[0] + sn[1] * want[1] + sn[2] * want[2]) / (snl * wl) > 0.7 ? sn.map((x) => x / snl) : fn.map((x) => x / fl);
      for (let k = 0; k < 3; k++) sum[k] += w * use[k];
      got++;
    }
    const sl = Math.hypot(...sum);
    if (got && sl > 1e-20 && along(sum, v) > 0.3) { out.set([sum[0] / sl, sum[1] / sl, sum[2] / sl], 3 * v); continue; }
    if (got && sl > 1e-20) { out.set(faces(v), 3 * v); continue; }
    let best = null;
    for (let reach = srcGrid.size; !best; reach *= 2) {
      const hs = near(srcGrid, p, reach);
      for (const h of hs) {
        const fn = faceNormal(src.pos, src.index, h[1]), fl = Math.hypot(...fn) || 1;
        if ((fn[0] * want[0] + fn[1] * want[1] + fn[2] * want[2]) / (fl * wl) > 0.3) { best = h; break; }
      }
      if (!best && hs.length && reach > 0.02) best = hs[0];
      if (reach > 1) break;
    }
    if (!best) { const l = wl; out.set([want[0] / l, want[1] / l, want[2] / l], 3 * v); continue; }
    const [, t, u, w1, w2] = best, ia = src.index[3 * t], ib = src.index[3 * t + 1], ic = src.index[3 * t + 2];
    const n = [0, 1, 2].map((k) => src.nrm[3 * ia + k] * u + src.nrm[3 * ib + k] * w1 + src.nrm[3 * ic + k] * w2), l = Math.hypot(...n) || 1;
    out.set(along(n, v) > 0.3 ? [n[0] / l, n[1] / l, n[2] / l] : faces(v), 3 * v);
  }
  return out;
}

/** the triangles by material again (each group's together, in the materials' order), the groups */
function byMaterial(tri, mat) {
  const nt = tri.length / 3, order = Array.from({ length: nt }, (_, t) => t).sort((a, b) => mat[a] - mat[b] || a - b);
  const index = new Uint32Array(3 * nt), groups = [];
  order.forEach((t, k) => {
    index.set(tri.subarray(3 * t, 3 * t + 3), 3 * k);
    if (!groups.length || groups.at(-1).material !== mat[t]) groups.push({ material: mat[t], first: k, count: 0 });
    groups.at(-1).count++;
  });
  return { index, groups };
}

/** whether the right shoe as made is the left mirrored, UVs and all (each of its vertices on a mirrored left vertex
 *  within 0.2 mm with the same UV, and each of the left's on one of its own): then drawing it as the left mirrored is
 *  the shoe as made. A pair whose right has its own UVs (a word on its heel that reads the right way round: the Air
 *  Max's, 13 Dec 2026) is not, and keeps its own right */
function mirrorsLeft(L, R) {
  const match = (a, b, flip) => {
    const nb = b.pos.length / 3, g = new Map(), key = (x, y, z) => `${Math.round(x / 0.0005)},${Math.round(y / 0.0005)},${Math.round(z / 0.0005)}`;
    for (let v = 0; v < nb; v++) { const k = key(b.pos[3 * v] * flip, b.pos[3 * v + 1], b.pos[3 * v + 2]); let l = g.get(k); if (!l) g.set(k, (l = [])); l.push(v); }
    let ok = 0;
    const na = a.pos.length / 3;
    for (let v = 0; v < na; v++) {
      const x = a.pos[3 * v], y = a.pos[3 * v + 1], z = a.pos[3 * v + 2], c = [Math.round(x / 0.0005), Math.round(y / 0.0005), Math.round(z / 0.0005)];
      let hit = false;
      for (let i = -1; i <= 1 && !hit; i++) for (let j = -1; j <= 1 && !hit; j++) for (let k = -1; k <= 1 && !hit; k++) {
        for (const w of g.get(`${c[0] + i},${c[1] + j},${c[2] + k}`) ?? []) {
          if (Math.hypot(b.pos[3 * w] * flip - x, b.pos[3 * w + 1] - y, b.pos[3 * w + 2] - z) < 0.0002 && Math.abs(b.uv[2 * w] - a.uv[2 * v]) < 1e-3 && Math.abs(b.uv[2 * w + 1] - a.uv[2 * v + 1]) < 1e-3) { hit = true; break; }
        }
      }
      if (hit) ok++;
    }
    return ok / Math.max(1, na);
  };
  const r = match(R, L, -1), l = match(L, R, -1);
  return { mirrors: r >= 0.99 && l >= 0.99, right: +r.toFixed(4), left: +l.toFixed(4) };
}

/** a level of a side held to its most (2, 3, and 1 where the measured cut is over it): the remesh at the level's most where it keeps the shoe (FAR), else thinned by cells */
function farCut(src, srcGrid, level, seen, diag, log) {
  const nt = src.index.length / 3, most = MOST[level], bad = [];
  let kept = null;
  if (nt > 40) {
    const cut = RED.reduceKeepUvBy({ pos: src.pos, uv: src.uv, tri: src.index, mat: src.mat, nrm: src.nrm }, Math.min(most, nt)), tris = cut.tri.length / 3;
    const m = measure(src, srcGrid, cut, diag), other = 100 * seenShare(seen, cut), worst = Math.max(m.backMax, m.fwdMax);
    if (tris <= most && worst <= FAR[level].mm && other <= FAR[level].other) { log(`  L${level}: remeshed to ${tris} (${worst.toFixed(1)} mm, other ${other.toFixed(1)})`); return { share: tris / nt, cut, m, by: 'remesh' }; }
    bad.push(`${tris} tris, ${worst.toFixed(1)} mm, other ${other.toFixed(1)}`);
    if (tris <= most) kept = { share: tris / nt, cut, m, by: 'remesh', off: worst + other / 3 };
  }
  const t = HUMAN.thin_mesh(src.pos, src.index, most), corner = t.corner(), of = t.of(), p = t.pos();
  const uv = new Float32Array(2 * corner.length), tri = Uint32Array.from(corner, (_, i) => i), mat = Uint32Array.from(of, (x) => src.mat[x]);
  corner.forEach((v, i) => { uv[2 * i] = src.uv[2 * v]; uv[2 * i + 1] = src.uv[2 * v + 1]; });
  const cut = { pos: p, uv, tri, mat, deviation: 0, deviationMax: 0 }, m = measure(src, srcGrid, cut, diag);
  // (a corner a triangle has its own: shaded by the mean of the triangles round its place, not each its own)
  cut.nrm = smoothByPlace(p);
  // (past the bounds both ways: the one nearer the shoe, a third of a point of something else shown as a millimetre)
  const other = 100 * seenShare(seen, cut);
  if (kept && kept.off <= m.backMax + other / 3) { log(`  L${level}: remeshed to ${kept.cut.tri.length / 3} past its bounds (${bad.join()}; the cells ${m.backMax.toFixed(1)} mm, other ${other.toFixed(1)})`); return kept; }
  log(`  L${level}: thinned by cells to ${of.length} (other ${other.toFixed(1)}, ${m.backMax.toFixed(1)} mm; the remesh: ${bad.join()})`);
  return { share: of.length / nt, cut, m, by: 'cells' };
}
/** an unshared mesh's normals: each corner the mean of the faces at its place */
function smoothByPlace(p) {
  const at = new Map(), n = new Float32Array(p.length), key = (i) => `${p[3 * i]},${p[3 * i + 1]},${p[3 * i + 2]}`;
  for (let t = 0; t < p.length / 9; t++) {
    const f = faceNormal(p, [3 * t, 3 * t + 1, 3 * t + 2], 0);
    for (let j = 0; j < 3; j++) { const k = key(3 * t + j), s = at.get(k) ?? [0, 0, 0]; for (let x = 0; x < 3; x++) s[x] += f[x]; at.set(k, s); }
  }
  for (let i = 0; i < p.length / 3; i++) { const s = at.get(key(i)), l = Math.hypot(...s) || 1; for (let x = 0; x < 3; x++) n[3 * i + x] = s[x] / l; }
  return n;
}

/** the far levels made again in a packed shoe, its L0, L1 and hide maps kept to the byte */
export function farAgain(model, log = console.log) {
  readLeft(model);
  const dir = `${SHOES}/${model}`, m = JSON.parse(readFileSync(`${dir}/shoe.json`, 'utf8')), buf = readFileSync(`${dir}/mesh.bin`), chunks = [], moved = new Map();
  let at = 0;
  const put = (b) => { const o = at; chunks.push(b); at += b.length; return o; };
  const keep = (from, bytes) => { if (!moved.has(from)) moved.set(from, put(buf.subarray(from, from + bytes))); return moved.get(from); };
  const arrays = (d) => ({ pos: keep(d.at.pos, 12 * d.vertices), nrm: keep(d.at.nrm, 12 * d.vertices), uv: keep(d.at.uv, 8 * d.vertices), index: keep(d.at.index, 12 * d.triangles) });
  // (the hide maps' size: whatever lies between theirs and the next array)
  const starts = [...new Set(m.sides.flatMap((s) => [...Object.values(s.at), ...(s.levels ?? []).flatMap((l) => Object.values(l.at))])), buf.length].sort((a, b) => a - b);
  const until = (o) => starts.find((x) => x > o) - o;
  for (const s of m.sides) {
    const made = arrays(s);
    made.hide = keep(s.at.hide, until(s.at.hide));
    s.at = made;
    if (s.mirrorOf) continue;
    log(`${model} ${s.side}`);
    const src = readLeft(model, s.side), g = grid(src.pos, src.index), seen = seenRef(src, 12000);
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < src.pos.length; i++) { lo[i % 3] = Math.min(lo[i % 3], src.pos[i]); hi[i % 3] = Math.max(hi[i % 3], src.pos[i]); }
    const diag = Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]), l1 = s.levels[0];
    const bytes = (a) => Buffer.from(a.buffer, a.byteOffset, a.byteLength);
    const far = [...(l1.triangles > MOST[1] ? [1] : []), 2, 3].map((k) => {
      const l = farCut(src, g, k, seen, diag, log), { index, groups } = byMaterial(l.cut.tri, l.cut.mat);
      const nrm = l.by === 'cells' ? l.cut.nrm : carryNormals(src, g, l.cut);
      return { share: l.share, vertices: l.cut.pos.length / 3, triangles: index.length / 3, groups, at: { pos: put(bytes(l.cut.pos)), nrm: put(bytes(nrm)), uv: put(bytes(l.cut.uv)), index: put(bytes(index)) }, deviationMm: +Math.max(l.m.backMax, l.m.fwdMax).toFixed(2), by: l.by };
    });
    s.levels = far.length === 3 ? far : [{ ...l1, at: arrays(l1) }, ...far];
  }
  writeFileSync(`${dir}/mesh.bin`, Buffer.concat(chunks));
  writeFileSync(`${dir}/shoe.json`, JSON.stringify(m, null, 1) + '\n');
  shoeLevels(dir);
  return { before: buf.length, after: at };
}

/** a side's levels: the steps measured, each level the last step that holds its bound (gradually: 90 %, 80 % ...); with
 *  `shares` (a run's levels kept in .cache/shoes-lighten), cut straight at those and measured again */
function cutSide(model, src, { log, shares = null }) {
  const nt = src.index.length / 3;
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < src.pos.length; i++) { lo[i % 3] = Math.min(lo[i % 3], src.pos[i]); hi[i % 3] = Math.max(hi[i % 3], src.pos[i]); }
  const diag = Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]), srcGrid = grid(src.pos, src.index);
  const steps = [], levels = [null, null, null];
  const swap0 = swapShare(src, { pos: src.pos, tri: src.index, mat: src.mat }), seen = seenRef(src);
  const step = (share) => {
    const t0 = performance.now();
    const cut = RED.reduceKeepUvBy({ pos: src.pos, uv: src.uv, tri: src.index, mat: src.mat, nrm: src.nrm }, Math.round(share * nt));
    const m = measure(src, srcGrid, cut, diag), tris = cut.tri.length / 3;
    m.swap = 100 * (swapShare(src, cut) - swap0);
    m.seen = 100 * seenShare(seen, cut);
    const st = { share, tris, ms: Math.round(performance.now() - t0), ...Object.fromEntries(Object.entries(m).map(([k, x]) => [k, typeof x === 'number' ? +x.toFixed(3) : x])) };
    log(`  ${model} ${src.side.side}: ${(share * 100).toFixed(1).padStart(5)} % ${String(tris).padStart(6)} tris  back ${m.backMean.toFixed(3)}/${m.back999.toFixed(2)}/${m.backMax.toFixed(2)} mm${m.backMax > 1 ? ` at ${m.worstAt}` : ''}  fwd ${m.fwdMean.toFixed(3)}/${m.fwdMax.toFixed(2)} mm  inside out ${m.swap >= 0 ? '+' : ''}${m.swap.toFixed(2)}  other ${m.seen.toFixed(2)}  (${st.ms} ms)`);
    return { st, cut, m };
  };
  if (shares) {
    shares.forEach((share, k) => {
      if (share >= 1) return;
      const same = shares.indexOf(share);
      if (same < k) { levels[k] = levels[same]; return; }
      const { st, cut, m } = step(share);
      st.level = k; steps.push(st);
      levels[k] = { share, cut, m };
    });
  } else {
    let level = 0;
    for (const share of STEPS) {
      if (Math.round(share * nt) < LEAST) break;
      const { st, cut, m } = step(share);
      const worst = Math.max(m.backMax, m.fwdMax), mean = Math.max(m.backMean, m.fwdMean);
      // (each level from the steps that hold its bound, in order: the first that breaks it closes the level)
      while (level < 3 && (worst > BOUNDS[level].max || mean > BOUNDS[level].mean || m.swap > SWAP_BOUNDS[level] || m.seen > SEEN_BOUNDS[level])) level++;
      st.level = level < 3 ? level : null;
      steps.push(st);
      if (level < 3) levels[level] = { share, cut, m };
      if (level >= 3) break;
    }
  }
  // (a level no step held: the one above it, or the shoe as made for L0)
  if (!levels[0]) levels[0] = { share: 1, cut: { pos: src.pos, uv: src.uv, tri: src.index, mat: src.mat, deviation: 0, deviationMax: 0 }, m: { backMean: 0, backMax: 0, fwdMean: 0, fwdMax: 0 }, asMade: true };
  for (let k = 1; k < 2; k++) {
    if (levels[k]) continue;
    levels[k] = levels[k - 1];
  }
  for (const k of [...(levels[1].cut.tri.length / 3 > MOST[1] ? [1] : []), 2, 3]) levels[k] = farCut(src, srcGrid, k, seen, diag, log);
  return { srcGrid, steps, levels };
}

/** one model: each side's steps measured (the right's only where it is not the left mirrored: mirrorsLeft); with
 *  `write`, the levels packed, the right drawn as the left mirrored where it is. `again`: the left cut straight at the
 *  shares its last run found (.cache/shoes-lighten/<model>.json), not searched afresh */
export function lighten(model, { write = true, log = console.log, again = false } = {}) {
  const src = readLeft(model), srcR = readLeft(model, 'R'), nt = src.index.length / 3, mirror = mirrorsLeft(src, srcR);
  const kept = again && existsSync(here(`.cache/shoes-lighten/${model}.json`)) ? JSON.parse(readFileSync(here(`.cache/shoes-lighten/${model}.json`), 'utf8')) : null;
  const left = cutSide(model, src, { log, shares: kept?.levels?.map((l) => l.share) ?? null });
  const right = mirror.mirrors ? null : cutSide(model, srcR, { log, shares: again && kept?.right?.levels ? kept.right.levels.map((l) => l.share) : null });
  const { srcGrid, steps, levels } = left;
  const res = { model, asMade: { triangles: nt, vertices: src.pos.length / 3 }, mirror, steps, levels: levels.map((l) => ({ share: l.share, triangles: l.cut.tri.length / 3 })), right: right ? { asMade: { triangles: srcR.index.length / 3, vertices: srcR.pos.length / 3 }, steps: right.steps, levels: right.levels.map((l) => ({ share: l.share, triangles: l.cut.tri.length / 3 })) } : null };
  if (!write) return res;
  // ---- packed: the left's L0 (pos, nrm, uv, index, hide maps), the right's hide maps where it is the left mirrored,
  // the left's L1 and L2 (pos, nrm, uv, index); a right of its own after, packed as the left is
  const dir = `${SHOES}/${model}`, chunks = [];
  let at = 0;
  const add = (arr) => { const o = at; const b = Buffer.from(arr.buffer, arr.byteOffset, arr.byteLength); chunks.push(b); at += b.length; return o; };
  const madeOf = (sr, cut) => cut.levels.map((l) => {
    const nrm = l.asMade ? sr.nrm : l.by === 'cells' ? l.cut.nrm : carryNormals(sr, cut.srcGrid, l.cut);
    const { index, groups } = byMaterial(l.cut.tri, l.cut.mat);
    return { pos: l.cut.pos, nrm, uv: l.cut.uv, index, groups, share: l.share, m: l.m };
  });
  const packSide = (made, base, hideR) => {
    const L0 = made[0], hide = hideMaps({ pos: L0.pos, tri: L0.index });
    const o0 = { pos: add(L0.pos), nrm: add(L0.nrm), uv: add(L0.uv), index: add(L0.index), hide: add(hide.maps) };
    const hR = hideR ? add(hideR.maps) : null;
    const lv = made.slice(1).map((l) => ({ share: l.share, vertices: l.pos.length / 3, triangles: l.index.length / 3, groups: l.groups, at: { pos: add(l.pos), nrm: add(l.nrm), uv: add(l.uv), index: add(l.index) }, deviationMm: +Math.max(l.m.backMax, l.m.fwdMax).toFixed(2) }));
    return { side: { ...base, vertices: L0.pos.length / 3, triangles: L0.index.length / 3, groups: L0.groups, at: o0, hide: hide.box, mirrored: base.mirrored, levels: lv }, hR };
  };
  const made = madeOf(src, left), L0 = made[0];
  const hideR = right ? null : hideMaps({ pos: Float32Array.from(L0.pos, (x, i) => (i % 3 === 0 ? -x : x)), tri: L0.index });
  const { side: sideL, hR } = packSide(made, src.side, hideR);
  const m = src.manifest, size = src.side.size;
  const sideR = right ? packSide(madeOf(srcR, right), srcR.side, null).side : { side: 'R', mirrored: true, mirrorOf: 'L', vertices: sideL.vertices, triangles: sideL.triangles, groups: L0.groups, at: { ...sideL.at, hide: hR }, size: [size[0], size[1], size[2]], hide: hideR.box };
  m.sides = m.sides.map((s) => (s.side === 'L' ? sideL : sideR));
  m.lightened = { by: 'remesh Keep UVs, triangles (tools/human/wardrobe/shoes/lighten.mjs)', asMade: res.asMade, share: L0.share, deviationMm: +Math.max(L0.m.backMax, L0.m.fwdMax).toFixed(3), meanMm: +Math.max(L0.m.backMean, L0.m.fwdMean).toFixed(4), right: right ? 'its own (as made it is not the left mirrored)' : 'the left mirrored' };
  // (the textures over SMALL px: a copy at SMALL for the street's people, by sips, the Mac's own: Lanczos)
  const files = new Set();
  for (const mt of m.materials) for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap']) if (mt[k]) files.add(mt[k]);
  for (const lk of m.looks ?? []) for (const f of Object.values(lk.maps)) files.add(f);
  const small = [];
  for (const f of files) {
    const file = `${dir}/${f}`;
    if (!existsSync(file)) continue;
    const px = execFileSync('sips', ['-g', 'pixelWidth', '-g', 'pixelHeight', file]).toString().match(/pixel(?:Width|Height): (\d+)/g).map((s) => +s.split(': ')[1]);
    if (Math.max(...px) <= SMALL) continue;
    mkdirSync(`${dir}/small`, { recursive: true });
    const s = Math.max(...px) / SMALL;
    execFileSync('sips', ['-z', String(Math.round(px[1] / s)), String(Math.round(px[0] / s)), file, '--out', `${dir}/small/${f}`], { stdio: 'ignore' });
    small.push(f);
  }
  m.small = small.length ? { px: SMALL, files: small } : undefined;
  writeFileSync(`${dir}/mesh.bin`, Buffer.concat(chunks));
  writeFileSync(`${dir}/shoe.json`, JSON.stringify(m, null, 1) + '\n');
  // (and each shoe level's copies of the maps, listed in shoe.json: mapLevels.mjs)
  shoeLevels(dir, true);
  res.written = { bytes: at, small };
  return res;
}

/** a lightened shoe's normals carried again from the shoe as made (carryNormals), in mesh.bin as written: the cuts, the
 *  rest of the file and shoe.json kept */
export function renormal(model) {
  const src = readLeft(model), srcGrid = grid(src.pos, src.index), dir = `${SHOES}/${model}`;
  const m = JSON.parse(readFileSync(`${dir}/shoe.json`, 'utf8')), buf = new Uint8Array(readFileSync(`${dir}/mesh.bin`));
  if (!m.lightened) return 0;
  let n = 0;
  for (const side of m.sides) {
    if (side.mirrorOf) continue;
    const sr = side.side === 'L' ? src : readLeft(model, side.side), g = side.side === 'L' ? srcGrid : grid(sr.pos, sr.index);
    // (an L0 of the shoe as made keeps its own normals: its triangles are the shoe's)
    const parts = [...(side.triangles !== sr.index.length / 3 ? [side] : []), ...(side.levels ?? [])];
    for (const d of parts) {
      const pos = new Float32Array(buf.buffer, d.at.pos, 3 * d.vertices), tri = new Uint32Array(buf.buffer, d.at.index, 3 * d.triangles);
      new Float32Array(buf.buffer, d.at.nrm, 3 * d.vertices).set(carryNormals(sr, g, { pos, tri }));
      n++;
    }
  }
  writeFileSync(`${dir}/mesh.bin`, buf);
  return n;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const only = process.argv.slice(2).find((a) => !a.startsWith('--'))?.split(','), scan = process.argv.includes('--scan');
  const models = readdirSync(SHOES).filter((d) => existsSync(`${SHOES}/${d}/shoe.json`) && (!only || only.includes(d)));
  if (process.argv.includes('--swaps')) {
    for (const model of models) {
      const src = readLeft(model), m = JSON.parse(readFileSync(`${SHOES}/${model}/shoe.json`, 'utf8')), buf = new Uint8Array(readFileSync(`${SHOES}/${model}/mesh.bin`)), L = m.sides.find((x) => x.side === 'L');
      const cutOf = (d) => { const mat = new Uint32Array(d.triangles); for (const gr of d.groups) mat.fill(gr.material, gr.first, gr.first + gr.count); return { pos: new Float32Array(buf.buffer, d.at.pos, 3 * d.vertices), tri: new Uint32Array(buf.buffer, d.at.index, 3 * d.triangles), mat }; };
      const asMade = swapShare(src, { pos: src.pos, tri: src.index, mat: src.mat });
      const got = [L, ...(L.levels ?? [])].map((d) => (100 * swapShare(src, cutOf(d))).toFixed(3));
      console.log(model.padEnd(22), `as made ${(100 * asMade).toFixed(3)} %  L0/L1/L2 ${got.join(' / ')} %`);
    }
    process.exit(0);
  }
  if (process.argv.includes('--seen')) {
    for (const model of models) {
      const src = readLeft(model), m = JSON.parse(readFileSync(`${SHOES}/${model}/shoe.json`, 'utf8')), buf = new Uint8Array(readFileSync(`${SHOES}/${model}/mesh.bin`)), L = m.sides.find((x) => x.side === 'L');
      const cutOf = (d) => { const mat = new Uint32Array(d.triangles); for (const gr of d.groups) mat.fill(gr.material, gr.first, gr.first + gr.count); return { pos: new Float32Array(buf.buffer, d.at.pos, 3 * d.vertices), uv: new Float32Array(buf.buffer, d.at.uv, 2 * d.vertices), tri: new Uint32Array(buf.buffer, d.at.index, 3 * d.triangles), mat }; };
      const ref = seenRef(src), asMade = seenShare(ref, { pos: src.pos, uv: src.uv, tri: src.index, mat: src.mat });
      const got = [L, ...(L.levels ?? [])].map((d) => (100 * seenShare(ref, cutOf(d))).toFixed(3));
      console.log(model.padEnd(22), `${ref.length} looks; as made ${(100 * asMade).toFixed(3)} %  L0/L1/L2 ${got.join(' / ')} %`);
    }
    process.exit(0);
  }
  if (process.argv.includes('--far')) {
    for (const model of models) { const t0 = performance.now(), r = farAgain(model); console.log(`  ${(r.before / 1048576).toFixed(2)} -> ${(r.after / 1048576).toFixed(2)} MB (${Math.round(performance.now() - t0)} ms)`); }
    process.exit(0);
  }
  if (process.argv.includes('--mirrors')) {
    for (const model of models) console.log(model.padEnd(22), JSON.stringify(mirrorsLeft(readLeft(model), readLeft(model, 'R'))));
    process.exit(0);
  }
  if (process.argv.includes('--normals')) {
    for (const model of models) { const t0 = performance.now(); console.log(`${model}: ${renormal(model)} levels' normals carried again (${Math.round(performance.now() - t0)} ms)`); }
    process.exit(0);
  }
  const out = here('.cache/shoes-lighten');
  mkdirSync(out, { recursive: true });
  for (const model of models) {
    const r = lighten(model, { write: !scan, again: process.argv.includes('--again') });
    writeFileSync(`${out}/${model}.json`, JSON.stringify(r, null, 1));
    const lv = (x) => x.levels.map((l, k) => `L${k} ${l.triangles} (${(l.share * 100).toFixed(1)} %)`).join(', ');
    console.log(`${model}: ${r.asMade.triangles} -> ${lv(r)}; right ${r.right ? `its own (mirror ${r.mirror.right}/${r.mirror.left}): ${r.right.asMade.triangles} -> ${lv(r.right)}` : 'the left mirrored'}${r.written ? `; ${(r.written.bytes / 1048576).toFixed(2)} MB, small: ${r.written.small.length}` : ''}`);
  }
}
export { readLeft, grid, near, carryNormals, firstHit, hitUv, seenRef, seenShare };
