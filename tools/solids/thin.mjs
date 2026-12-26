// The solids' triangles thinned by Kobina's remesher (its core as built for the editor, src/wasm/remesh), in triangles, in the
// mode that keeps openings and separate pieces (`decimate_keep_uv`: its other one is for closed shapes, and an open wall lost
// two thirds of itself in it). Kobina, 26 Dec 2026: ours, "and not use meshoptimizer again".
//
// The count is brought down by halving, every try from the source itself, to the fewest triangles that leave no face further
// off than asked. Then each loose piece is measured the other way round, from the source to what is left of it: one with a
// corner or a face's middle further off than SLACK times that stays as it was.
import { readFileSync } from 'node:fs';
import init, { Remesher } from '../../src/wasm/remesh/remesh_core.js';
await init({ module_or_path: readFileSync(new URL('../../src/wasm/remesh/remesh_core_bg.wasm', import.meta.url)) });

const TRIES = 7, CREASE = 30, SLACK = 2.5, LEAST = 24;

/** squared distance from a point to a triangle (corners at a, b, c in p) */
function apart(x, y, z, p, a, b, c) {
  const ax = p[a], ay = p[a + 1], az = p[a + 2], e0x = p[b] - ax, e0y = p[b + 1] - ay, e0z = p[b + 2] - az, e1x = p[c] - ax, e1y = p[c + 1] - ay, e1z = p[c + 2] - az, dx = x - ax, dy = y - ay, dz = z - az;
  const A = e0x * e0x + e0y * e0y + e0z * e0z, B = e0x * e1x + e0y * e1y + e0z * e1z, C = e1x * e1x + e1y * e1y + e1z * e1z, D = e0x * dx + e0y * dy + e0z * dz, E = e1x * dx + e1y * dy + e1z * dz, det = A * C - B * B;
  const at = (s, t) => { const u = dx - s * e0x - t * e1x, v = dy - s * e0y - t * e1y, w = dz - s * e0z - t * e1z; return u * u + v * v + w * w; }, one = (v) => Math.min(1, Math.max(0, v));
  if (det > 1e-12) { const s = (C * D - B * E) / det, t = (A * E - B * D) / det; if (s >= 0 && t >= 0 && s + t <= 1) return at(s, t); }
  const h = one((A - B + E - D) / Math.max(1e-12, A - 2 * B + C));
  return Math.min(at(one(D / Math.max(1e-12, A)), 0), at(0, one(E / Math.max(1e-12, C))), at(1 - h, h));
}

/** @param P corners (3 a corner) @param idx triangles of them @param piece a number a triangle: its loose piece and its colour, the borders between which stay @param err metres
 *  @returns corners and triangles of what is left */
export function thin(P, idx, piece, err) {
  const nt = idx.length / 3, own = new Map(), pos = [], tri = new Uint32Array(idx.length), mat = new Uint32Array(nt), names = new Map();
  idx.forEach((v, k) => { let j = own.get(v); if (j === undefined) { j = pos.length / 3; own.set(v, j); pos.push(P[v * 3], P[v * 3 + 1], P[v * 3 + 2]); } tri[k] = j; });
  for (let t = 0; t < nt; t++) { const r = piece(t); let m = names.get(r); if (m === undefined) names.set(r, (m = names.size)); mat[t] = m; }
  const p = Float32Array.from(pos), asIs = { p, tri, tries: 0, held: 0 };
  if (nt < LEAST) return asIs;
  const uv = new Float32Array(p.length / 3 * 2);
  for (let v = 0; v < uv.length / 2; v++) { uv[v * 2] = p[v * 3] * 0.01 + p[v * 3 + 2] * 0.003; uv[v * 2 + 1] = p[v * 3 + 1] * 0.01 + p[v * 3 + 2] * 0.007; }
  const none = new Float32Array(0), lo3 = [9e9, 9e9, 9e9], hi3 = [-9e9, -9e9, -9e9];
  for (let k = 0; k < p.length; k++) { lo3[k % 3] = Math.min(lo3[k % 3], p[k]); hi3[k % 3] = Math.max(hi3[k % 3], p[k]); }
  const diag = Math.hypot(hi3[0] - lo3[0], hi3[1] - lo3[1], hi3[2] - lo3[2]);
  const down = (n) => {
    const R = new Remesher();
    try {
      R.clear_materials();
      for (let m = 0; m < names.size; m++) R.add_material(new Float32Array([1, 1, 1, 1, 0, 1, 0, 0, 0, 1, -1, -1, -1, -1, -1, 0, 0.5, -1]));
      R.set_geometry(p, none, uv, none, tri, mat);
      const said = JSON.parse(R.decimate_keep_uv(n, CREASE));
      return { most: said.deviationMax * diag, p: R.positions(), tri: R.indices(), mat: R.tri_materials() };
    } catch { return null; } finally { R.free(); }
  };
  let best = null;
  for (let lo = 0, hi = nt, k = 0; k < TRIES && hi - lo > Math.max(2, nt * 0.01); k++) {
    const n = Math.round((lo + hi) / 2), m = down(n);
    if (m && m.most <= err) { if (!best || m.tri.length < best.tri.length) best = m; hi = n; if (m.tri.length / 3 > n * 1.05) break; } else lo = n;
  }
  if (!best || best.tri.length >= tri.length) return asIs;
  // the other way round, piece by piece
  const mats = best.mat.length ? best.mat : new Uint32Array(best.tri.length / 3), now = Array.from({ length: names.size }, () => []), was = Array.from({ length: names.size }, () => []);
  for (let t = 0; t < mats.length; t++) now[mats[t]].push(t);
  for (let t = 0; t < nt; t++) was[mat[t]].push(t);
  const out = [], q = Array.from(best.p), far = (SLACK * err) ** 2;
  let held = 0;
  for (let m = 0; m < names.size; m++) {
    const N = now[m], cells = new Map(), key = (x, y, z) => (x + 2048) * 16777216 + (y + 2048) * 4096 + z + 2048;
    for (const t of N) {
      const c = [0, 1, 2].map((k) => best.tri[t * 3 + k] * 3), lo = [0, 1, 2].map((a) => Math.floor((Math.min(...c.map((v) => best.p[v + a])) - 0.31))), hi = [0, 1, 2].map((a) => Math.floor((Math.max(...c.map((v) => best.p[v + a])) + 0.31)));
      const small = (hi[0] - lo[0] + 1) * (hi[1] - lo[1] + 1) * (hi[2] - lo[2] + 1) <= 27;
      for (let x = lo[0]; x <= hi[0]; x++) for (let y = lo[1]; y <= hi[1]; y++) for (let z = lo[2]; z <= hi[2]; z++) {
        if (!small && apart(x + 0.5, y + 0.5, z + 0.5, best.p, ...c) > 1.4) continue;      // (cells of 1 m: half a diagonal and the 0.3 m looked in)
        const k = key(x, y, z); (cells.get(k) ?? cells.set(k, []).get(k)).push(t);
      }
    }
    const near = (x, y, z) => (cells.get(key(Math.floor(x), Math.floor(y), Math.floor(z))) ?? []).some((t) => apart(x, y, z, best.p, best.tri[t * 3] * 3, best.tri[t * 3 + 1] * 3, best.tri[t * 3 + 2] * 3) <= far);
    const good = N.length <= was[m].length && was[m].every((t) => {
      const c = [0, 1, 2].map((k) => tri[t * 3 + k] * 3), mid = [0, 1, 2].map((a) => (p[c[0] + a] + p[c[1] + a] + p[c[2] + a]) / 3);
      return near(...mid) && c.every((v) => near(p[v], p[v + 1], p[v + 2])) && [[0, 1], [1, 2], [2, 0]].every(([i, j]) => near((p[c[i]] + p[c[j]]) / 2, (p[c[i] + 1] + p[c[j] + 1]) / 2, (p[c[i] + 2] + p[c[j] + 2]) / 2));
    });
    if (good) for (const t of N) out.push(best.tri[t * 3], best.tri[t * 3 + 1], best.tri[t * 3 + 2]);
    else { held++; const o = q.length / 3, mine = new Map(); for (const t of was[m]) for (let k = 0; k < 3; k++) { const v = tri[t * 3 + k]; let j = mine.get(v); if (j === undefined) { j = o + mine.size; mine.set(v, j); q.push(p[v * 3], p[v * 3 + 1], p[v * 3 + 2]); } out.push(j); } }
  }
  return out.length < tri.length ? { p: Float32Array.from(q), tri: Uint32Array.from(out), held, pieces: names.size } : asIs;
}
