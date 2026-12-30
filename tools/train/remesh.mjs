// Unit 002's models through Kobina's remesher (its core as built for the editor: src/wasm/remesh, by tools/solids/thin.mjs, in triangles), piece by piece.
// Kobina, 29 Dec 2026: "then let's remesh, i think our tri count is too high". The models come from Rust (wasm/accra-train); each loose piece of one paint is
// brought down from the source itself to the fewest triangles that leave it within `err` of it, both ways; a piece made twice is thinned once. The remesher
// keeps places only, so what a corner carries (its normal, its paint, its part, its picture place or light) is read back off the source where it now is.
import { readFileSync } from 'node:fs';
import { thin } from '../solids/thin.mjs';
const R = new URL('../../', import.meta.url);
export const K = await import(new URL('src/wasm/train/accra_train.js', R)); K.initSync({ module: readFileSync(new URL('src/wasm/train/accra_train_bg.wasm', R)) });

/** a model as plain arrays: places, normals (4 bytes), paint (4 bytes: id, part, u, v), triangles */
export const take = (m) => ({ p: m.places(), n: m.normals(), a: m.paint(), i: m.indices() });

/** its loose pieces: triangles that share places, whatever their paint (so that both sides of a paint's edge are thinned as one, and no hole opens along it).
 *  `lit`: only those that share a normal too, for there a corner's light is one of each face's own */
function pieces(m, lit) {
  const at = new Map(), own = new Uint32Array(m.p.length / 3);
  for (let v = 0; v < own.length; v++) { const o = v * 4, k = `${Math.round(m.p[v * 3] * 2e4)},${Math.round(m.p[v * 3 + 1] * 2e4)},${Math.round(m.p[v * 3 + 2] * 2e4)}${lit ? `,${m.n[o]},${m.n[o + 1]},${m.n[o + 2]},${m.a[o]},${m.a[o + 1]}` : ''}`; const w = at.get(k); if (w === undefined) { at.set(k, v); own[v] = v; } else own[v] = w; }
  const up = own.slice(), root = (v) => { while (up[v] !== v) v = up[v] = up[up[v]]; return v; };
  for (let t = 0; t < m.i.length; t += 3) { const a = root(own[m.i[t]]); up[root(own[m.i[t + 1]])] = a; up[root(own[m.i[t + 2]])] = root(a); }
  const by = new Map(); for (let t = 0; t < m.i.length; t += 3) { const r = root(own[m.i[t]]); (by.get(r) ?? by.set(r, []).get(r)).push(t / 3); }
  return { list: [...by.values()], own };
}
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** the nearest place on a triangle: its three shares, and how far (squared) */
function on(q, a, b, c) {
  const ab = sub(b, a), ac = sub(c, a), ap = sub(q, a), d1 = dot(ab, ap), d2 = dot(ac, ap); const out = (u, v, w) => { const e = [0, 1, 2].map((k) => a[k] * u + b[k] * v + c[k] * w - q[k]); return [u, v, w, dot(e, e)]; };
  if (d1 <= 0 && d2 <= 0) return out(1, 0, 0); const bp = sub(q, b), d3 = dot(ab, bp), d4 = dot(ac, bp); if (d3 >= 0 && d4 <= d3) return out(0, 1, 0);
  const vc = d1 * d4 - d3 * d2; if (vc <= 0 && d1 >= 0 && d3 <= 0) { const v = d1 / (d1 - d3); return out(1 - v, v, 0); } const cp = sub(q, c), d5 = dot(ab, cp), d6 = dot(ac, cp); if (d6 >= 0 && d5 <= d6) return out(0, 0, 1);
  const vb = d5 * d2 - d1 * d6; if (vb <= 0 && d2 >= 0 && d6 <= 0) { const w = d2 / (d2 - d6); return out(1 - w, 0, w); } const va = d3 * d6 - d5 * d4; if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { const w = (d4 - d3) / (d4 - d3 + (d5 - d6)); return out(0, 1 - w, w); }
  const s = 1 / (va + vb + vc); return out(1 - vb * s - vc * s, vb * s, vc * s);
}

const done = new Map();
/** @param m a model (take) @param err how far off a face may be (m) @param o.light the two paint bytes are light: how much they may be off (of 255)
 *  @returns the model with fewer triangles, and what it took */
export function lighter(m, err, o = {}) {
  const lit = o.light ?? 0, { list, own } = pieces(m, lit), P = [], N = [], A = [], I = [], far = []; let was = 0, kept = 0, dark = 0, held = 0;
  const point = (v) => [m.p[v * 3], m.p[v * 3 + 1], m.p[v * 3 + 2]], paint = (t) => m.a[m.i[t * 3] * 4] * 256 + m.a[m.i[t * 3] * 4 + 1];
  const asIs = (ts) => { const to = new Map(); for (const t of ts) for (let k = 0; k < 3; k++) { const v = m.i[t * 3 + k]; let j = to.get(v); if (j === undefined) { j = P.length / 3; to.set(v, j); P.push(...point(v)); for (let q = 0; q < 4; q++) { N.push(m.n[v * 4 + q]); A.push(m.a[v * 4 + q]); } } I.push(j); } kept += ts.length; };
  // (light as shape: a place is moved out along its normal by its light, as far as `err` for as much light as may be lost; so what thins the shape keeps the light)
  const lift = (v) => { const q = point(v); if (!lit) return q; const h = ((m.a[v * 4 + 2] + 0.7 * m.a[v * 4 + 3]) * err) / lit / 127; return [0, 1, 2].map((k) => q[k] + m.n[v * 4 + k] * h); };
  for (const ts of list) {
    was += ts.length; if (ts.length < (o.least ?? 24)) { asIs(ts); continue; }
    // (its places from its own first corner, so that the same piece elsewhere is known again)
    const o0 = lift(own[m.i[ts[0] * 3]]), name = new Map(), pos = [], tri = []; for (const t of ts) for (let k = 0; k < 3; k++) { const v = own[m.i[t * 3 + k]]; let j = name.get(v); if (j === undefined) { j = pos.length / 3; name.set(v, j); pos.push(...sub(lift(v), o0)); } tri.push(j); }
    const paints = [...new Set(ts.map(paint))], of = ts.map((t) => paints.indexOf(paint(t)));
    const key = `${err}|${lit}|${of.join('')}|${pos.map((v) => Math.round(v * 1e4)).join()}`; let r = done.get(key); if (!r) { r = thin(Float32Array.from(pos), Uint32Array.from(tri), (t) => of[t], err); done.set(key, r); }
    if (r.tri.length >= tri.length) { asIs(ts); continue; } held += r.held ?? 0;
    // ---- what each corner carries, off the source: the nearest of the piece's faces that looks the way the new face does
    const src = ts.map((t) => { const c = [0, 1, 2].map((k) => m.i[t * 3 + k]), q = c.map((v) => lift(lit ? v : own[v])), g = cross(sub(q[1], q[0]), sub(q[2], q[0])), l = Math.sqrt(dot(g, g)) || 1; return { c, q, g: g.map((x) => x / l), id: paint(t) }; });
    const cell = Math.max(0.02, 8 * err), grid = new Map(), at = (x) => Math.floor(x / cell), put = (f) => { const lo = [0, 1, 2].map((k) => at(Math.min(f.q[0][k], f.q[1][k], f.q[2][k]) - err * 3)), hi = [0, 1, 2].map((k) => at(Math.max(f.q[0][k], f.q[1][k], f.q[2][k]) + err * 3)); if ((hi[0] - lo[0] + 1) * (hi[1] - lo[1] + 1) * (hi[2] - lo[2] + 1) > 4000) { wide.push(f); return; } for (let x = lo[0]; x <= hi[0]; x++) for (let y = lo[1]; y <= hi[1]; y++) for (let z = lo[2]; z <= hi[2]; z++) { const k = `${x},${y},${z}`; (grid.get(k) ?? grid.set(k, []).get(k)).push(f); } }, wide = []; src.forEach(put);
    const to = new Map(), /* a corner's one place, whichever face asks: two a hair apart leave a row of pinholes */ placed = new Map(), p0 = P.length, n0 = N.length, i0 = I.length;
    // (which paint a new face is: the remesher says by giving the faces back in their paints' order, or the nearest face does)
    const carry = (q, g, id) => { let best = null, least = Infinity; for (const F of [grid.get(`${at(q[0])},${at(q[1])},${at(q[2])}`) ?? [], wide]) for (const f of F) { if (id !== undefined && f.id !== id) continue; const turn = 1 - dot(f.g, g), h = on(q, ...f.q), s = h[3] + turn * turn * 4e-6 + (turn > 0.6 ? 1e-3 : 0); if (s < least) { least = s; best = [f, h]; } } if (!best) for (const f of src) { if (id !== undefined && f.id !== id) continue; const h = on(q, ...f.q); if (h[3] < least) { least = h[3]; best = [f, h]; } } return best; };
    let bad = false;
    for (let t = 0; t < r.tri.length && !bad; t += 3) {
      const q = [0, 1, 2].map((k) => { const v = r.tri[t + k] * 3; return [r.p[v] + o0[0], r.p[v + 1] + o0[1], r.p[v + 2] + o0[2]]; }), g = cross(sub(q[1], q[0]), sub(q[2], q[0])), l = Math.sqrt(dot(g, g)); if (l < 1e-12) continue; const gn = g.map((x) => x / l);
      const mid = [0, 1, 2].map((k) => (q[0][k] + q[1][k] + q[2][k]) / 3), id = paints.length > 1 ? carry(mid, gn)?.[0].id : paints[0]; if (id === undefined) { bad = true; break; }
      for (let k = 0; k < 3; k++) {
        const got = carry(q[k], gn, id); if (!got) { bad = true; break; } const [f, h] = got, mix = (arr, k) => f.c.reduce((s, v, j) => s + arr[v * 4 + k] * h[j], 0), n = [0, 1, 2].map((k) => mix(m.n, k)), uv = [2, 3].map((k) => Math.round(mix(m.a, k)));
        let pt = q[k]; if (lit) { pt = placed.get(r.tri[t + k]); if (!pt) placed.set(r.tri[t + k], (pt = [0, 1, 2].map((k) => f.c.reduce((s, v, j) => s + m.p[v * 3 + k] * h[j], 0)))); } const nl = Math.hypot(...n) || 1, nb = n.map((x) => Math.round((x / nl) * 127)), kk = `${r.tri[t + k]},${nb},${uv},${id}`; let j = to.get(kk); if (j === undefined) { j = P.length / 3; to.set(kk, j); P.push(...pt); N.push(...nb, 0); A.push(id >> 8, id & 255, ...uv); } I.push(j);
      }
    }
    if (bad) { P.length = p0; N.length = n0; A.length = n0; I.length = i0; asIs(ts); dark++; }
  }
  return { p: Float32Array.from(P), n: Int8Array.from(N), a: Uint8Array.from(A), i: Uint32Array.from(I), was, pieces: list.length, kept, bad: dark, held };
}
