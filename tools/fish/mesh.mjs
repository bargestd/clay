// A prepared fish (tools/fish/kit.mjs prep) read back, and brought down to fewer triangles by Kobina's remesher (CLAUDE.md, "Every
// model from outside goes through the remesher"), in triangles, part by part (body, each fin, eyes): the kit's own uvs are kept
// (decimate_keep_uv), and the numbers its shader moves a vertex by are read off the source's surface, where the new vertex lies on it.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const ROOT = fileURLToPath(new URL('../../', import.meta.url)), PREP = `${ROOT}models/fish-kit/prep/`;
/** the parts a shoal's fish keeps (_fin.x): the body, the dorsal, anal and tail fins, the pectorals, the pelvics, the eyes, barbels.
 *  The gill cover and the jaws' plates (7, 8, 9) open only on a fish in the hand */
export const SHOAL_PARTS = [0, 1, 2, 3, 4, 5, 6, 10, 11];
export const CARRIED = { _fin: 3, _piv: 3, flutter: 3, finH: 1, jaw: 2, pectUV: 4 };

export function readPrep(id) {
  const j = JSON.parse(readFileSync(`${PREP}${id}.json`, 'utf8')), b = readFileSync(`${PREP}${id}.bin`), a = {};
  for (const [k, v] of Object.entries(j.at)) { const s = b.buffer.slice(b.byteOffset + v.at, b.byteOffset + v.at + v.bytes); a[k] = k === 'index' ? new Uint32Array(s) : new Float32Array(s); }
  return { ...j, a };
}
/** the triangles of each part */
export function partsOf(m) {
  const out = new Map(), { index, _fin } = m.a;
  for (let t = 0; t < index.length; t += 3) { const p = Math.floor(_fin[index[t] * 3] + 0.5); if (!out.has(p)) out.set(p, []); out.get(p).push(index[t], index[t + 1], index[t + 2]); }
  return out;
}

let core = null;
export async function remesher() {
  if (!core) { core = await import(`${ROOT}src/wasm/remesh/remesh_core.js`); await core.default({ module_or_path: readFileSync(`${ROOT}src/wasm/remesh/remesh_core_bg.wasm`) }); }
  return new core.Remesher();
}

/** the nearest point of the source's triangles `idx` to (x, y, z), `near` its uv (two layers of a part lie on each other): the
 *  triangle and the weights of its corners. */
function nearest(pos, uv, idx, x, y, z, u, v) {
  let best = Infinity, off = 0, at = 0, w = [1, 0, 0];
  for (let t = 0; t < idx.length; t += 3) {
    const [i, j, k] = [idx[t] * 3, idx[t + 1] * 3, idx[t + 2] * 3];
    const ax = pos[i], ay = pos[i + 1], az = pos[i + 2], abx = pos[j] - ax, aby = pos[j + 1] - ay, abz = pos[j + 2] - az, acx = pos[k] - ax, acy = pos[k + 1] - ay, acz = pos[k + 2] - az;
    const apx = x - ax, apy = y - ay, apz = z - az, d1 = abx * apx + aby * apy + abz * apz, d2 = acx * apx + acy * apy + acz * apz;
    const d00 = abx * abx + aby * aby + abz * abz, d01 = abx * acx + aby * acy + abz * acz, d11 = acx * acx + acy * acy + acz * acz, den = d00 * d11 - d01 * d01;
    let b = den > 1e-20 ? (d11 * d1 - d01 * d2) / den : -1, c = den > 1e-20 ? (d00 * d2 - d01 * d1) / den : -1;
    if (b < 0 || c < 0 || b + c > 1) {
      // (outside: the nearest of its three sides)
      const side = (ox, oy, oz, ex, ey, ez) => { const l = ex * ex + ey * ey + ez * ez; const s = l > 0 ? Math.min(1, Math.max(0, ((x - ox) * ex + (y - oy) * ey + (z - oz) * ez) / l)) : 0; const dx = x - ox - ex * s, dy = y - oy - ey * s, dz = z - oz - ez * s; return [dx * dx + dy * dy + dz * dz, s]; };
      const [e0, s0] = side(ax, ay, az, abx, aby, abz), [e1, s1] = side(ax, ay, az, acx, acy, acz), [e2, s2] = side(pos[j], pos[j + 1], pos[j + 2], acx - abx, acy - aby, acz - abz);
      if (e0 <= e1 && e0 <= e2) { b = s0; c = 0; } else if (e1 <= e2) { b = 0; c = s1; } else { b = 1 - s2; c = s2; }
    }
    const dx = apx - b * abx - c * acx, dy = apy - b * aby - c * acy, dz = apz - b * abz - c * acz, a = 1 - b - c;
    const du = a * uv[idx[t] * 2] + b * uv[idx[t + 1] * 2] + c * uv[idx[t + 2] * 2] - u, dv = a * uv[idx[t] * 2 + 1] + b * uv[idx[t + 1] * 2 + 1] + c * uv[idx[t + 2] * 2 + 1] - v;
    const flat = dx * dx + dy * dy + dz * dz, d = flat + 1e-9 * (du * du + dv * dv);
    if (d < best) { best = d; off = flat; at = t; w = [a, b, c]; }
  }
  return { tri: at, w, off };
}

/** the pieces a level is made of, each brought down apart: the body, the tail fin, each of the other flat fins (the largest first), the
 *  pectorals' pair, the eyes, and what else a shoal's fish keeps. A piece: its name and its triangles in the source */
export function pieces(m) {
  const p = partsOf(m), out = [['body', p.get(0)]];
  let f = 0;
  for (const c of cards(m)) out.push([c.tail ? 'tail' : `fin${f++}`, c.idx]);
  for (const [k, i] of [...p].sort((a, b) => a[0] - b[0])) if (k > 1 && SHOAL_PARTS.includes(k)) out.push([k === 4 ? 'pect' : k === 6 ? 'eyes' : `part${k}`, i]);
  return new Map(out);
}

/** how far aside a fish is bowed for the remesher (a share of its length, at the share `s` of the way to its tail): about as sharply at each
 *  place as its stroke bends it there at the most, so that the triangles kept are the ones it needs to bend, not only to lie still */
const bow = (s) => 4.4 * (0.15 * s * s + (0.7 / 12) * s ** 4);
/** and how far the body's two sides are held apart for it towards the tail, where they are a hair from each other: left as they are,
 *  the picture ran to streaks over the flat corners there */
const apart = (s) => { const t = Math.min(1, Math.max(0, (s - 0.5) / 0.25)); return 0.05 * t * t * (3 - 2 * t); };

/** a level: `want` triangles a piece ({name: [count, how much of the bow it is brought down with]}; one with none is left out). Its
 *  numbers a vertex and how far it lies off (m). The remesher is given the fish bowed and its sides held apart; each corner it keeps is
 *  found on that same shape of the source, and all of its numbers, its place too, are the source's there */
export async function level(m, want, crease = 60) {
  const parts = pieces(m), out = { position: [], normal: [], uv: [], index: [], ...Object.fromEntries(Object.keys(CARRIED).map((k) => [k, []])) }, about = {}, spans = {};
  const { position: sp, normal: sn, uv: su } = m.a, len = m.swim.length;
  let base = 0, most = 0, sum = 0, n = 0;
  for (const [p, idx] of parts) {
    const [target, much = 1] = [want[p] ?? 0].flat();
    if (!target) continue;
    const map = new Map(), from = [], ix = Uint32Array.from(idx, (i) => { if (!map.has(i)) { map.set(i, map.size); from.push(i); } return map.get(i); });
    const W = new Float32Array(from.length * 3), N = new Float32Array(from.length * 3), S = new Float32Array(from.length * 2);
    from.forEach((i, v) => { const s = (m.swim.snout - sp[i * 3]) / len; for (const e of [0, 1, 2]) { W[v * 3 + e] = sp[i * 3 + e]; N[v * 3 + e] = sn[i * 3 + e]; } W[v * 3 + 2] += len * (much * bow(s) + (p === 'body' ? apart(s) * sn[i * 3 + 2] : 0)); S.set([su[i * 2], su[i * 2 + 1]], v * 2); });
    let Q = W, U = S, I = ix;
    if (target < ix.length / 3) {
      const R = await remesher();
      // (in millimetres: its sums are made for things a metre and more across)
      R.set_geometry(W.map((x) => x * 1000), N, S, new Float32Array(0), ix, new Uint32Array(ix.length / 3));
      R.prepare();
      const dec = JSON.parse(R.decimate_keep_uv(target, crease));
      Q = R.positions().map((x) => x / 1000); U = R.uvs().slice(); I = R.indices().slice();
      about[p] = { from: ix.length / 3, to: I.length / 3, dec };
      R.free();
    } else about[p] = { from: ix.length / 3, to: ix.length / 3 };
    for (let v = 0; v < Q.length / 3; v++) {
      const q = nearest(W, S, ix, Q[v * 3], Q[v * 3 + 1], Q[v * 3 + 2], U[v * 2], U[v * 2 + 1]), c = [0, 1, 2].map((e) => ix[q.tri + e]), g = c.map((i) => from[i]), mean = (a, size, e, i = g) => q.w[0] * a[i[0] * size + e] + q.w[1] * a[i[1] * size + e] + q.w[2] * a[i[2] * size + e];
      // (and the little the remesher set it off the surface, to keep the volume)
      for (const e of [0, 1, 2]) out.position.push(mean(sp, 3, e) + Q[v * 3 + e] - mean(W, 3, e, c));
      const nn = [0, 1, 2].map((e) => mean(sn, 3, e)), nl = Math.hypot(...nn) || 1;
      out.normal.push(nn[0] / nl, nn[1] / nl, nn[2] / nl);
      for (const e of [0, 1]) out.uv.push(mean(su, 2, e));
      for (const [k, size] of Object.entries(CARRIED)) for (let e = 0; e < size; e++) {
        const s = m.a[k];
        // (a part's number, a fin's hinge and which of its rays: a vertex's own, not a mean of three)
        const whole = (k === '_fin' && e === 0) || k === '_piv' || (k === 'flutter' && e === 2), o = q.w.indexOf(Math.max(...q.w));
        out[k].push(!s ? 0 : whole ? s[g[o] * size + e] : mean(s, size, e));
      }
      const d = Math.sqrt(q.off); most = Math.max(most, d); sum += d; n++;
    }
    let made = Q.length / 3;
    const face = Uint32Array.from(I, (i) => base + i);
    if (p !== 'body') {
      // (a fin that has thickness, brought down to its outline: its two faces share the corners there, which have the one's normals, and the other was lit from
      // the wrong side. A face whose corner looks the other way has a corner of its own there, its normal as in a mirror)
      const own = new Map(), at = (i, e) => out.position[i * 3 + e];
      for (let t = 0; t < face.length; t += 3) {
        const [i, j, k] = face.slice(t, t + 3), u = [0, 1, 2].map((e) => at(j, e) - at(i, e)), v = [0, 1, 2].map((e) => at(k, e) - at(i, e)), g = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], gl = Math.hypot(...g);
        if (gl > 0) for (let c = 0; c < 3; c++) {
          const q = face[t + c], nq = [0, 1, 2].map((e) => out.normal[q * 3 + e]), d = (nq[0] * g[0] + nq[1] * g[1] + nq[2] * g[2]) / gl;
          if (d > -0.25) continue;
          if (!own.has(q)) {
            own.set(q, base + made++);
            for (const [k2, size] of [['position', 3], ['normal', 3], ['uv', 2], ...Object.entries(CARRIED)]) for (let e = 0; e < size; e++) out[k2].push(out[k2][q * size + e]);
            for (const e of [0, 1, 2]) out.normal[own.get(q) * 3 + e] = nq[e] - (2 * d * g[e]) / gl;
          }
          face[t + c] = own.get(q);
        }
      }
    }
    spans[p] = [out.index.length, out.index.length + I.length];
    for (const i of face) out.index.push(i);
    base += made;
  }
  return { ...out, spans, triangles: out.index.length / 3, vertices: base, off: { mean: sum / n, most }, about };
}

/** how far the source's piece `p` lies from a level's (m): the ninety-ninth of a hundred of its vertices, and the most */
export function farOff(m, l, p) {
  const src = [...new Set(pieces(m).get(p))], sp = m.a.position, su = m.a.uv;
  if (!l.spans[p]) return { p99: Infinity, most: Infinity };
  const idx = l.index.slice(...l.spans[p]);
  const d = src.map((i) => Math.sqrt(nearest(l.position, l.uv, idx, sp[i * 3], sp[i * 3 + 1], sp[i * 3 + 2], su[i * 2], su[i * 2 + 1]).off)).sort((x, y) => x - y);
  return { p99: d[Math.floor(d.length * 0.99)], most: d[d.length - 1] };
}

/** the fins that are flat cards (part 1) apart: each piece's triangles, the tail first, then by their size */
export function cards(m) {
  const idx = partsOf(m).get(1) ?? [], up = new Map(), root = (i) => { while (up.get(i) !== i) i = up.get(i); return i; }, { position: p, flutter: f } = m.a;
  // (vertices at one place are one: a uv seam does not part a fin)
  const place = new Map(), id = (i) => { const k = [0, 1, 2].map((e) => Math.round(p[i * 3 + e] * 1e6)).join(); if (!place.has(k)) { place.set(k, i); up.set(i, i); } return place.get(k); };
  for (let t = 0; t < idx.length; t += 3) { const [a, b, c] = [0, 1, 2].map((e) => root(id(idx[t + e]))); up.set(b, a); up.set(root(c), root(a)); }
  const out = new Map();
  for (let t = 0; t < idx.length; t += 3) { const r = root(id(idx[t])); if (!out.has(r)) out.set(r, { idx: [], area: 0, tail: false }); const q = out.get(r), [i, j, k] = [idx[t] * 3, idx[t + 1] * 3, idx[t + 2] * 3];
    q.idx.push(idx[t], idx[t + 1], idx[t + 2]); q.area += Math.abs((p[j] - p[i]) * (p[k + 1] - p[i + 1]) - (p[k] - p[i]) * (p[j + 1] - p[i + 1])) / 2; if (f[idx[t] * 3 + 2] < -0.5) q.tail = true; }
  return [...out.values()].sort((a, b) => b.tail - a.tail || b.area - a.area);
}
