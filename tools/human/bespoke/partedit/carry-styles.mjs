// Hand edits carried from one copy to the other styles cut from the same model (Kobina, 3 Dec 2026: "carry my police
// attire edits on the collar, pockets, plackets to the other uniforms"). The part editor carries an edit from one line
// to the other (src/editor/human/partedit/carry.ts); this carries a style's hand edits to the other styles of the same
// line, as saved in tools/human/bespoke/copies/hand/<file>.json.
//   node tools/human/bespoke/partedit/carry-styles.mjs [--from police-shirt-gd] [--sex men,women] [--out <dir>] [--again] [targets…]
// (targets default to the other seven police shirts; --out defaults to the hand files' folder)
//
// The styles' pieces are the model's own pieces in its other view layers (tucked, worn out, office), carried onto the
// same reference, so the same piece lies within a few millimetres in every style. The hand's piece is laid in each
// target as made, moved by how far the target's piece lies from the source's (each point by the nearest of the two
// copies' surfaces, smoothed over the piece): the hand's collar, its placket and its chest pockets, their flaps and
// zips. A target's placket that runs further down than the source's (the worn-out styles') is not replaced but drawn
// to the hand's: at each height its edges are set where the hand's are, its top cut where the hand's is, and below
// the hand's foot left as it was. The buttons on a carried flap or placket are set on it where they were on the old
// one, at their height over it. Where the hand took the main cloth away (the ragged lapels at the V of the neck), the
// target's cloth there is taken away too, and its neck opening found again on its open loops. The carried pieces are
// then held over the cloth and the cloth under them as the export holds its own (docs/adam/wardrobe/uniforms.md,
// section 6).
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';

const ROOT = new URL('../../../../', import.meta.url).pathname;
const COPIES = `${ROOT}tools/human/bespoke/copies`;
const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf(k); if (i < 0) return d; const v = args[i + 1]; args.splice(i, 2); return v; };
const FROM = opt('--from', 'police-shirt-gd');
const SEXES = (opt('--sex', 'men,women')).split(',');
const HANDS = process.env.BESPOKE_HAND_DIR ?? `${COPIES}/hand`;
const OUT = opt('--out', HANDS);
const AGAIN = args.includes('--again') && !!args.splice(args.indexOf('--again'), 1);
const TARGETS = args.length ? args : ['gd-office', 'gd-out', 'gd-office-out', 'buttoned', 'buttoned-out', 'concealed', 'concealed-out'].map((s) => `police-shirt-${s}`).filter((t) => t !== FROM);

/** a piece's name without its model prefix and its layer's suffix (GPS_ChestFlap_L_GD_Tucked: ChestFlap_L) */
const short = (n) => n.replace(/^GPS_/, '').replace(/_(GD|Buttoned|Concealed)_(Tucked|Untucked)$/, '');
/** what is carried: the collar, the placket, and (where the target's pockets are the source's: the same pocket, flap
 *  and zip) the chest pockets with their flaps and zips; a piece the hand made (the mirrored zip pull) by its name */
const COLLAR = /^Shirt_Collar$/, PLACKET = /^Placket$/, POCKET = /^(ChestPocket|ChestFlap|ChestZip)_[LR]/, MADE_POCKET = /^ChestZip [LR] /;
const family = (id) => id.replace(/^police-shirt-/, '').replace(/-out$/, '').replace(/^gd-office$/, 'gd');

const readCopy = (file) => JSON.parse(gunzipSync(readFileSync(`${COPIES}/${file}.json.gz`)).toString('utf8'));
const readHand = (file) => (existsSync(`${HANDS}/${file}.json`) ? JSON.parse(readFileSync(`${HANDS}/${file}.json`, 'utf8')) : null);
/** a copy's level with its hand laid over it (hand.ts withHand) */
function withHand(L, H, removed) {
  const hp = H?.parts ?? {}, hb = H?.buttons ?? {}, gone = new Set(removed);
  const parts = L.parts.filter((p) => !gone.has(p.name)).map((p) => hp[p.name] ?? p);
  for (const [name, p] of Object.entries(hp)) if (!L.parts.some((q) => q.name === name) && !gone.has(name)) parts.push(p);
  const buttons = L.buttons.filter((b) => !gone.has(b.name)).map((b) => hb[b.name] ?? b);
  for (const [name, b] of Object.entries(hb)) if (!L.buttons.some((q) => q.name === name) && !gone.has(name)) buttons.push(b);
  return { main: H?.main ?? L.main, parts, buttons };
}

// --- geometry -------------------------------------------------------------------------------------------------------
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const add = (a, b, s = 1) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s], len = (a) => Math.hypot(a[0], a[1], a[2]);
const P = (pos, i) => [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]];
/** the closest point to `p` on triangle abc */
function onTri(p, a, b, c) {
  const ab = sub(b, a), ac = sub(c, a), ap = sub(p, a), d1 = dot(ab, ap), d2 = dot(ac, ap);
  if (d1 <= 0 && d2 <= 0) return a;
  const bp = sub(p, b), d3 = dot(ab, bp), d4 = dot(ac, bp);
  if (d3 >= 0 && d4 <= d3) return b;
  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) return add(a, ab, d1 / (d1 - d3));
  const cp = sub(p, c), d5 = dot(ab, cp), d6 = dot(ac, cp);
  if (d6 >= 0 && d5 <= d6) return c;
  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) return add(a, ac, d2 / (d2 - d6));
  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) return add(b, sub(c, b), (d4 - d3) / (d4 - d3 + (d5 - d6)));
  const den = 1 / (va + vb + vc);
  return add(add(a, ab, vb * den), ac, vc * den);
}
/** a surface's triangles bucketed on a grid, for the closest point to any point near it */
class Surface {
  constructor(pos, tri, cell = 0.02) {
    this.pos = pos; this.tri = tri; this.cell = cell; this.grid = new Map();
    const n = tri.length / 3;
    this.nrm = new Float64Array(n * 3);
    for (let t = 0; t < n; t++) {
      const a = P(pos, tri[t * 3]), b = P(pos, tri[t * 3 + 1]), c = P(pos, tri[t * 3 + 2]);
      const nm = cross(sub(b, a), sub(c, a)), l = len(nm) || 1;
      this.nrm.set([nm[0] / l, nm[1] / l, nm[2] / l], t * 3);
      const lo = [0, 1, 2].map((k) => Math.floor(Math.min(a[k], b[k], c[k]) / cell)), hi = [0, 1, 2].map((k) => Math.floor(Math.max(a[k], b[k], c[k]) / cell));
      for (let x = lo[0]; x <= hi[0]; x++) for (let y = lo[1]; y <= hi[1]; y++) for (let z = lo[2]; z <= hi[2]; z++) {
        const k = `${x},${y},${z}`;
        (this.grid.get(k) ?? this.grid.set(k, []).get(k)).push(t);
      }
    }
  }
  /** the closest point on the surface to `p`, its triangle and that triangle's normal (searched out to `far`) */
  closest(p, far = 0.3) {
    let best = null, bd = Infinity;
    const c = p.map((x) => Math.floor(x / this.cell));
    for (let r = 0; r * this.cell <= far + this.cell; r++) {
      for (let x = c[0] - r; x <= c[0] + r; x++) for (let y = c[1] - r; y <= c[1] + r; y++) for (let z = c[2] - r; z <= c[2] + r; z++) {
        if (Math.max(Math.abs(x - c[0]), Math.abs(y - c[1]), Math.abs(z - c[2])) !== r) continue;
        for (const t of this.grid.get(`${x},${y},${z}`) ?? []) {
          const q = onTri(p, P(this.pos, this.tri[t * 3]), P(this.pos, this.tri[t * 3 + 1]), P(this.pos, this.tri[t * 3 + 2])), d = len(sub(p, q));
          if (d < bd) { bd = d; best = { q, t, d, n: [this.nrm[t * 3], this.nrm[t * 3 + 1], this.nrm[t * 3 + 2]] }; }
        }
      }
      // (a cell further out is at least (r)·cell away)
      if (best && bd <= r * this.cell) break;
    }
    return best;
  }
}
/** each point's neighbours on a surface */
function neighbours(n, tri) {
  const nb = Array.from({ length: n }, () => new Set());
  for (let t = 0; t < tri.length; t += 3) for (let k = 0; k < 3; k++) { nb[tri[t + k]].add(tri[t + (k + 1) % 3]); nb[tri[t + k]].add(tri[t + (k + 2) % 3]); }
  return nb.map((s) => [...s]);
}
/** a field of moves (3 per point) smoothed over the surface `times` times */
function smooth(field, nb, times = 3) {
  let f = field;
  for (let it = 0; it < times; it++) {
    const g = new Float64Array(f.length);
    for (let v = 0; v < nb.length; v++) {
      let s = 1, x = f[v * 3], y = f[v * 3 + 1], z = f[v * 3 + 2];
      for (const w of nb[v]) { x += f[w * 3]; y += f[w * 3 + 1]; z += f[w * 3 + 2]; s++; }
      g[v * 3] = x / s; g[v * 3 + 1] = y / s; g[v * 3 + 2] = z / s;
    }
    f = g;
  }
  return f;
}
/** the signed height of `p` over a surface (along the normal of its closest triangle, turned outward from the body) */
function heightOver(S, p) {
  const c = S.closest(p, 0.1);
  if (!c) return null;
  // (the cloth's triangles face any way: outward is away from the body's axis, the vertical through the chest)
  let n = c.n;
  const out = [c.q[0], 0, c.q[2] - 0.02];
  if (dot(n, out) < 0) n = [-n[0], -n[1], -n[2]];
  return { h: dot(sub(p, c.q), n), q: c.q, n };
}

// --- carrying pieces ------------------------------------------------------------------------------------------------
/** the least-squares affine map of points `X` (3 per point) to moves `M`: the moves it gives at the points */
function affine(X, M) {
  const n = X.length / 3, A = Array.from({ length: 4 }, () => new Float64Array(4)), B = Array.from({ length: 4 }, () => new Float64Array(3));
  for (let v = 0; v < n; v++) {
    const r = [X[v * 3], X[v * 3 + 1], X[v * 3 + 2], 1];
    for (let i = 0; i < 4; i++) { for (let j = 0; j < 4; j++) A[i][j] += r[i] * r[j]; for (let k = 0; k < 3; k++) B[i][k] += r[i] * M[v * 3 + k]; }
  }
  // (a little ridge: a flat piece's points do not fix the map across it)
  for (let i = 0; i < 3; i++) A[i][i] += 1e-4 * n;
  const sol = Array.from({ length: 4 }, () => new Float64Array(3));
  for (let k = 0; k < 3; k++) {
    const a = A.map((row, i) => [...row, B[i][k]]);
    for (let c = 0; c < 4; c++) {
      let piv = c; for (let r = c + 1; r < 4; r++) if (Math.abs(a[r][c]) > Math.abs(a[piv][c])) piv = r;
      [a[c], a[piv]] = [a[piv], a[c]];
      for (let r = 0; r < 4; r++) if (r !== c) { const f = a[r][c] / a[c][c]; for (let q = c; q < 5; q++) a[r][q] -= f * a[c][q]; }
    }
    for (let i = 0; i < 4; i++) sol[i][k] = a[i][4] / a[i][i];
  }
  const out = new Float64Array(n * 3);
  for (let v = 0; v < n; v++) for (let k = 0; k < 3; k++) out[v * 3 + k] = X[v * 3] * sol[0][k] + X[v * 3 + 1] * sol[1][k] + X[v * 3 + 2] * sol[2][k] + sol[3][k];
  return out;
}
const extent = (pos) => { let lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]; for (let i = 0; i < pos.length; i += 3) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], pos[i + k]); hi[k] = Math.max(hi[k], pos[i + k]); } return Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]); };
/** the hand's piece `hp` laid in the target: each point moved as far as the target's copy of a piece (`dst`) lies from
 *  the source's (`src`) there, nearest surface to nearest surface: the piece itself, or for a zip the pocket it is set
 *  in. A piece under 15 cm moves as one affine map of those moves (a zip's teeth, each a few faces of its own, were
 *  torn apart point by point); a longer one by the moves smoothed over it. Its UVs on the target's island (`uvFrom`,
 *  `uvTo`: the source's and target's own copy of it) */
function laidIn(hp, src, dst, name, uvFrom, uvTo) {
  const S = new Surface(src.pos, src.tri), T = new Surface(dst.pos, dst.tri), n = hp.pos.length / 3, mv = new Float64Array(n * 3);
  for (let v = 0; v < n; v++) {
    const a = S.closest(P(hp.pos, v)), b = a && T.closest(a.q);
    if (b) mv.set(sub(b.q, a.q), v * 3);
  }
  const m = extent(hp.pos) < 0.15 ? affine(hp.pos, mv) : smooth(mv, neighbours(n, hp.tri), 4), pos = hp.pos.map((x, i) => x + m[i]);
  const minU = (pc) => (pc && pc.uv.length ? Math.min(...pc.uv.filter((_, i) => i % 2 === 0)) : 0);
  const du = uvFrom && uvTo ? Math.round(minU(uvTo) - minU(uvFrom)) : 0;
  let far = 0; for (let v = 0; v < n; v++) far = Math.max(far, len(P(m, v)));
  return { piece: { ...hp, name, pos, uv: du ? hp.uv.map((x, i) => (i % 2 === 0 ? x + du : x)) : hp.uv.slice() }, far };
}
/** a piece's edges at heights: lo/hi x, and its top, from `y0` up in 5 mm steps (each over 12 mm) */
function profile(pc) {
  const ys = []; for (let v = 0; v < pc.pos.length / 3; v++) ys.push(pc.pos[v * 3 + 1]);
  const bot = Math.min(...ys), top = Math.max(...ys), rows = [];
  for (let y = bot; y <= top + 1e-9; y += 0.005) {
    let lo = Infinity, hi = -Infinity;
    for (let v = 0; v < ys.length; v++) if (Math.abs(ys[v] - y) <= 0.012) { lo = Math.min(lo, pc.pos[v * 3]); hi = Math.max(hi, pc.pos[v * 3]); }
    if (lo < hi) rows.push({ y, lo, hi });
  }
  const at = (y) => {
    if (y <= rows[0].y) return rows[0];
    if (y >= rows[rows.length - 1].y) return rows[rows.length - 1];
    let lo = 0, hi = rows.length - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (rows[m].y <= y) lo = m; else hi = m; }
    const a = rows[lo], b = rows[hi], t = (y - a.y) / (b.y - a.y || 1);
    return { y, lo: a.lo + (b.lo - a.lo) * t, hi: a.hi + (b.hi - a.hi) * t };
  };
  // (the top edge across the piece: the highest point in each tenth of its width, the top's own row)
  const topAt = Array(10).fill(-Infinity);
  for (let v = 0; v < ys.length; v++) {
    if (ys[v] < top - 0.04) continue;
    const r = at(ys[v]), f = Math.max(0, Math.min(0.999, (pc.pos[v * 3] - r.lo) / (r.hi - r.lo || 1)));
    topAt[Math.floor(f * 10)] = Math.max(topAt[Math.floor(f * 10)], ys[v]);
  }
  for (let k = 0; k < 10; k++) if (topAt[k] === -Infinity) topAt[k] = top;
  return { bot, top, at, topAt: (f) => topAt[Math.max(0, Math.min(9, Math.floor(f * 10)))] };
}
/** the target's own placket `tp`, longer than the hand's `hp`, drawn to it: at each height its edges where the hand's
 *  are, its top cut at the hand's, held at its height over the target's cloth; below the hand's foot as it was */
function drawnTo(hp, tp, cloth) {
  const H = profile(hp), T = profile(tp), n = tp.pos.length / 3, pos = tp.pos.slice();
  for (let v = 0; v < n; v++) {
    const p = P(tp.pos, v), w = Math.max(0, Math.min(1, (p[1] - H.bot) / 0.05)), w2 = w * w * (3 - 2 * w);
    if (w2 <= 0) continue;
    const t = T.at(p[1]), h = H.at(p[1]), f = (p[0] - t.lo) / (t.hi - t.lo || 1);
    const x = p[0] + (h.lo + f * (h.hi - h.lo) - p[0]) * w2, y = Math.min(p[1], H.topAt(Math.max(0, Math.min(1, f))) + (1 - w2) * 1);
    const was = heightOver(cloth, p), at = [x, y, p[2]], now = was && heightOver(cloth, at);
    const q = now ? add(now.q, now.n, was.h) : at;
    pos[v * 3] = q[0]; pos[v * 3 + 1] = q[1]; pos[v * 3 + 2] = q[2];
  }
  return { ...tp, pos };
}
/** a button on the old host `old` set on the new `now` where it was: across the host as it was at its height (a
 *  placket), or at its place in the host's box (a flap), at its height over it, its face turned with the new one */
function buttonOn(b, old, now, kind) {
  const O = new Surface(old.pos, old.tri), N = new Surface(now.pos, now.tri), c0 = O.closest(b.c);
  let n0 = c0.n; if (dot(n0, b.n) < 0) n0 = n0.map((x) => -x);
  const h = dot(sub(b.c, c0.q), n0);
  let at;
  if (kind === 'placket') {
    const a = profile(old).at(b.c[1]), z = profile(now).at(b.c[1]), f = (b.c[0] - a.lo) / (a.hi - a.lo || 1);
    at = [z.lo + f * (z.hi - z.lo), b.c[1], b.c[2]];
  } else {
    const box = (pc) => { const lo = [Infinity, Infinity], hi = [-Infinity, -Infinity]; for (let v = 0; v < pc.pos.length / 3; v++) for (let k = 0; k < 2; k++) { lo[k] = Math.min(lo[k], pc.pos[v * 3 + k]); hi[k] = Math.max(hi[k], pc.pos[v * 3 + k]); } return { lo, hi }; };
    const A = box(old), B = box(now);
    at = [0, 1].map((k) => B.lo[k] + ((b.c[k] - A.lo[k]) / (A.hi[k] - A.lo[k] || 1)) * (B.hi[k] - B.lo[k]));
    at.push(b.c[2]);
  }
  const c1 = N.closest(at);
  let n1 = c1.n; if (dot(n1, b.n) < 0) n1 = n1.map((x) => -x);
  return { ...b, c: add(c1.q, n1, h), n: n1 };
}

// --- the cloth at the neck ------------------------------------------------------------------------------------------
/** a surface's open loops, each in order (export_copy.py's loops_of, garment.ts loopsOf) */
function loopsOf(n, tri) {
  const cnt = new Map(), key = (a, b) => Math.min(a, b) * n + Math.max(a, b);
  for (let t = 0; t < tri.length / 3; t++) for (let c = 0; c < 3; c++) { const k = key(tri[t * 3 + c], tri[t * 3 + (c + 1) % 3]); cnt.set(k, (cnt.get(k) ?? 0) + 1); }
  const nxt = new Map(), adj = new Map();
  for (let t = 0; t < tri.length / 3; t++) for (let c = 0; c < 3; c++) {
    const a = tri[t * 3 + c], b = tri[t * 3 + (c + 1) % 3];
    if (cnt.get(key(a, b)) !== 1) continue;
    nxt.set(a, b);
    (adj.get(a) ?? adj.set(a, []).get(a)).push(b);
    (adj.get(b) ?? adj.set(b, []).get(b)).push(a);
  }
  const seen = new Set(), loops = [];
  for (const v0 of adj.keys()) {
    if (seen.has(v0)) continue;
    let lp = [v0], v = v0;
    seen.add(v0);
    for (;;) { const w = adj.get(v).find((u) => !seen.has(u)); if (w === undefined) break; seen.add(w); lp.push(w); v = w; }
    let fwd = 0;
    for (let i = 0; i < lp.length; i++) if (nxt.get(lp[i]) === lp[(i + 1) % lp.length]) fwd++;
    if (fwd * 2 < lp.length) lp = lp.reverse();
    loops.push(lp);
  }
  return loops;
}
/** the target's cloth with what the hand took away from the source's cloth taken away too: each of its triangles near
 *  where the source's were taken away (within 3 cm) that lies nearer those than the source's kept (and not on the
 *  hand's cloth: within 1.5 mm, as the source's taken away are not), or further from the
 *  hand's cloth than from the source's as exported by 3.5 mm and more (the styles' cloths lie a few millimetres apart:
 *  where the target's is kept it is as near the hand's as the source's); its points left alone dropped, its neck
 *  opening found again */
function clothCut(srcMain, handMain, main) {
  const Hs = new Surface(handMain.pos, handMain.tri), Ss = new Surface(srcMain.pos, srcMain.tri);
  const gone = [];
  for (let t = 0; t < srcMain.tri.length / 3; t++) {
    const c = [0, 1, 2].map((k) => (srcMain.pos[srcMain.tri[t * 3] * 3 + k] + srcMain.pos[srcMain.tri[t * 3 + 1] * 3 + k] + srcMain.pos[srcMain.tri[t * 3 + 2] * 3 + k]) / 3);
    if ((Hs.closest(c, 0.05)?.d ?? 1) > 0.0015) gone.push(t);
  }
  if (!gone.length) return { main, cut: 0 };
  const gset = new Set(gone), kept = [...Array(srcMain.tri.length / 3).keys()].filter((t) => !gset.has(t));
  const pick = (ts) => ts.flatMap((t) => [srcMain.tri[t * 3], srcMain.tri[t * 3 + 1], srcMain.tri[t * 3 + 2]]);
  const G = new Surface(srcMain.pos, pick(gone)), K = new Surface(srcMain.pos, pick(kept));
  const keep = [];
  for (let t = 0; t < main.tri.length / 3; t++) {
    const c = [0, 1, 2].map((k) => (main.pos[main.tri[t * 3] * 3 + k] + main.pos[main.tri[t * 3 + 1] * 3 + k] + main.pos[main.tri[t * 3 + 2] * 3 + k]) / 3);
    const g = G.closest(c, 0.03);
    if (!g || g.d > 0.03) { keep.push(true); continue; }
    // (nearer the source's triangles taken away than those kept, or further from the hand's cloth than the source's)
    const k = K.closest(c, 0.03), dh = Hs.closest(c, 0.1)?.d ?? 1, ds = Ss.closest(c, 0.1)?.d ?? 1;
    keep.push(!((g.d < 0.01 && (!k || g.d < k.d) && dh > 0.0015) || (g.d < 0.02 && dh > 0.004 && dh > ds + 0.0035)));
  }
  const n0 = main.pos.length / 3, ekey = (a, b) => Math.min(a, b) * n0 + Math.max(a, b);
  // (only what reaches the cloth's edge through what is taken away: a triangle alone inside the cloth is left, not cut
  // out of it as a hole)
  {
    const byEdge = new Map();
    for (let t = 0; t < keep.length; t++) for (let c = 0; c < 3; c++) { const k = ekey(main.tri[t * 3 + c], main.tri[t * 3 + (c + 1) % 3]); (byEdge.get(k) ?? byEdge.set(k, []).get(k)).push(t); }
    const reach = new Uint8Array(keep.length), todo = [];
    for (let t = 0; t < keep.length; t++) {
      if (keep[t]) continue;
      for (let c = 0; c < 3; c++) if (byEdge.get(ekey(main.tri[t * 3 + c], main.tri[t * 3 + (c + 1) % 3])).length === 1) { reach[t] = 1; todo.push(t); break; }
    }
    while (todo.length) {
      const t = todo.pop();
      for (let c = 0; c < 3; c++) for (const u of byEdge.get(ekey(main.tri[t * 3 + c], main.tri[t * 3 + (c + 1) % 3]))) if (!keep[u] && !reach[u]) { reach[u] = 1; todo.push(u); }
    }
    for (let t = 0; t < keep.length; t++) if (!keep[t] && !reach[t]) keep[t] = true;
  }
  // (a triangle left hanging on the cut by one corner, with no neighbour across an edge, goes with it)
  for (let again = 0; again < 3; again++) {
    const cnt = new Map();
    for (let t = 0; t < keep.length; t++) if (keep[t]) for (let c = 0; c < 3; c++) { const k = ekey(main.tri[t * 3 + c], main.tri[t * 3 + (c + 1) % 3]); cnt.set(k, (cnt.get(k) ?? 0) + 1); }
    for (let t = 0; t < keep.length; t++) if (keep[t]) {
      let shared = 0; for (let c = 0; c < 3; c++) if (cnt.get(ekey(main.tri[t * 3 + c], main.tri[t * 3 + (c + 1) % 3])) > 1) shared++;
      if (shared === 0) keep[t] = false;
    }
  }
  const used = new Int32Array(n0).fill(-1), pos = [], tri = [], uv = [];
  for (let t = 0; t < keep.length; t++) {
    if (!keep[t]) continue;
    for (let c = 0; c < 3; c++) { const v = main.tri[t * 3 + c]; if (used[v] < 0) { used[v] = pos.length / 3; pos.push(main.pos[v * 3], main.pos[v * 3 + 1], main.pos[v * 3 + 2]); } tri.push(used[v]); }
    uv.push(...main.uv.slice(t * 6, t * 6 + 6));
  }
  const openings = {};
  for (const [name, loop] of Object.entries(main.openings)) openings[name] = loop.map((v) => used[v]).filter((v) => v >= 0);
  // (the neck found again: the open loop nearest the old one, started at the point nearest its first)
  const old = main.openings.neck, loops = loopsOf(pos.length / 3, tri);
  const mid = (pts, idx) => { const c = [0, 0, 0]; for (const v of idx) for (let k = 0; k < 3; k++) c[k] += pts[v * 3 + k] / idx.length; return c; };
  const c0 = mid(main.pos, old);
  let best = null, bd = Infinity;
  for (const lp of loops) { if (lp.length < 12) continue; const d = len(sub(mid(pos, lp), c0)); if (d < bd) { bd = d; best = lp; } }
  if (best && bd < 0.05) {
    const f = P(main.pos, old[0]);
    let at = 0, ad = Infinity; best.forEach((v, i) => { const d = len(sub(P(pos, v), f)); if (d < ad) { ad = d; at = i; } });
    openings.neck = [...best.slice(at), ...best.slice(0, at)];
  }
  return { main: { pos, tri, uv, openings }, cut: keep.filter((k) => !k).length, neck: [old.length, openings.neck.length] };
}

// --- the cloth under the carried pieces -----------------------------------------------------------------------------
/** a reference body's skin (the copy's frame: .cache/copy/ref_<sex>.obj, written by copy.mjs) */
const skins = new Map();
function skinOf(sex) {
  if (skins.has(sex)) return skins.get(sex);
  const f = `${ROOT}.cache/copy/ref_${sex}.obj`;
  if (!existsSync(f)) throw new Error(`${f}: run tools/human/bespoke/copy/copy.mjs first (it writes the references)`);
  const pos = [], tri = [];
  for (const l of readFileSync(f, 'utf8').split('\n')) {
    if (l.startsWith('v ')) pos.push(...l.slice(2).trim().split(/\s+/).slice(0, 3).map(Number));
    else if (l.startsWith('f ')) { const v = l.slice(2).trim().split(/\s+/).map((x) => parseInt(x, 10) - 1); for (let k = 1; k + 1 < v.length; k++) tri.push(v[0], v[k], v[k + 1]); }
  }
  const S = new Surface(pos, tri, 0.03);
  skins.set(sex, S);
  return S;
}
/** `q`'s height over a surface along its nearest face's normal turned away from the skin, that normal, and whether q
 *  lies over the face rather than off its edge (export_copy.py outward) */
function outward(S, skin, q) {
  const c = S.closest(q, 0.03);
  if (!c) return null;
  const k = skin.closest(c.q, 0.3);
  let n = c.n;
  if (k && dot(n, sub(c.q, k.q)) < 0) n = n.map((x) => -x);
  const s = dot(sub(q, c.q), n);
  return { s, n, d: c.d, over: Math.abs(s) >= 0.9 * c.d - 1e-6 };
}
/** the carried pieces of a group (a pocket with its flap and zip, the collar, the placket) held over the target's
 *  cloth wherever the hand's lay over the source's (export_copy.py lay_out): at least LAY over it, the push spread over
 *  the group's points (σ 6 mm) so what is stacked on a piece rises with it, then made up point by point. Points the
 *  hand has under its cloth (the collar's stand) stay as they are */
const LAY = 0.0006, LAY_SIGMA = 0.006;
function layOut(group, srcCloth, cloth, skin) {
  // (each point: whether its own in the hand lay over the source's cloth, and the push it needs here)
  const pts = [];
  for (const g of group) for (let v = 0; v < g.piece.pos.length / 3; v++) {
    // (a piece drawn to the hand's rather than laid: its own points, on its own cloth)
    const a = g.hand ? outward(srcCloth, skin, P(g.hand.pos, v)) : outward(cloth, skin, P(g.piece.pos, v));
    pts.push({ g, v, want: !!(a && a.over && a.s > (g.hand ? 0 : -0.003) && a.s < 0.03) });
  }
  const pushOf = () => pts.map((p) => {
    if (!p.want) return [0, 0, 0];
    const b = outward(cloth, skin, P(p.g.piece.pos, p.v));
    return b && b.s < LAY ? b.n.map((x) => x * (LAY - b.s)) : [0, 0, 0];
  });
  const push = pushOf();
  if (!push.some((d) => d[0] || d[1] || d[2])) return { n: 0, most: 0 };
  const X = pts.map((p) => P(p.g.piece.pos, p.v)), sm = X.map((x, i) => {
    let w = 0, d = [0, 0, 0];
    X.forEach((y, j) => { const r2 = (x[0] - y[0]) ** 2 + (x[1] - y[1]) ** 2 + (x[2] - y[2]) ** 2; if (r2 > (2.5 * LAY_SIGMA) ** 2) return; const k = Math.exp(-r2 / (2 * LAY_SIGMA * LAY_SIGMA)); w += k; d = add(d, push[j], k); });
    return add(d.map((c) => c / w), push[i], 0.5);
  });
  pts.forEach((p, i) => { const q = add(X[i], sm[i]); p.g.piece.pos[p.v * 3] = q[0]; p.g.piece.pos[p.v * 3 + 1] = q[1]; p.g.piece.pos[p.v * 3 + 2] = q[2]; });
  const more = pushOf();
  let n = 0, most = 0;
  pts.forEach((p, i) => {
    const q = add(P(p.g.piece.pos, p.v), more[i]);
    p.g.piece.pos[p.v * 3] = q[0]; p.g.piece.pos[p.v * 3 + 1] = q[1]; p.g.piece.pos[p.v * 3 + 2] = q[2];
    if (len(add(sm[i], more[i])) > 1e-5) { n++; most = Math.max(most, len(add(sm[i], more[i]))); }
  });
  return { n, most };
}
/** what the hand has stacked on a pocket (its flap, its zip, the zip's teeth, slider and pull) held over the carried
 *  pocket as high as the hand's was over the hand's pocket, where the pocket was raised under it (export_copy.py
 *  zips_over, flaps_on): each point lifted by what it lacks, a piece under 15 cm by one affine map of those lifts (and
 *  no less than each lacks) */
function restack(group, skin) {
  const base = group.find((g) => /ChestPocket/.test(g.piece.name));
  if (!base || !base.hand) return 0;
  const H = new Surface(base.hand.pos, base.hand.tri), T = new Surface(base.piece.pos, base.piece.tri);
  let n = 0;
  for (const g of group) {
    if (g === base || !g.hand) continue;
    const k = g.piece.pos.length / 3, lift = new Float64Array(k * 3), need = new Float64Array(k * 3);
    let any = false;
    for (let v = 0; v < k; v++) {
      const a = outward(H, skin, P(g.hand.pos, v));
      if (!a || !a.over || a.s < 0 || a.s > 0.01) continue;
      const b = outward(T, skin, P(g.piece.pos, v));
      if (!b || !b.over || b.s >= a.s) continue;
      need.set(b.n.map((x) => x * (a.s - b.s)), v * 3); any = true;
    }
    if (!any) continue;
    const fit = extent(g.piece.pos) < 0.15 ? affine(g.piece.pos, need) : need;
    for (let v = 0; v < k; v++) for (let c = 0; c < 3; c++) {
      const want = need[v * 3 + c], got = fit[v * 3 + c];
      lift[v * 3 + c] = Math.abs(want) > Math.abs(got) && Math.sign(want) === Math.sign(got || want) ? want : got;
    }
    for (let i = 0; i < lift.length; i++) g.piece.pos[i] += lift[i];
    n++;
  }
  return n;
}
// (export_copy.py's tuck: TUCK under the piece, not nearer the skin than the fit's ε and a margin, nor moved more than
// TUCK_MOST)
const TUCK = 0.0012, TUCK_MOST = 0.006, TUCK_SKIN = 0.0055 + 0.0003;
/** the target's cloth points under a carried piece held TUCK under it, in place (export_copy.py tuck): a point is
 *  tucked under the lowest of the pieces it lies over. A point just off a piece's edge (within EDGE, 2 cm) that stands over
 *  its face goes down too, less the further out it is: the carried collar lies lower and flatter than the one the
 *  export tucked the cloth under, and the old lapels' folds stood up through its leaves by their triangles from points
 *  just past its edge. Under the collar the cloth may go down TUCK_COLLAR */
const EDGE = 0.02, TUCK_COLLAR = 0.01;
function tuckUnder(main, pieces, skin) {
  const Ss = pieces.map((p) => ({ S: new Surface(p.pos, p.tri, 0.02), most: /Collar/.test(p.name) ? TUCK_COLLAR : TUCK_MOST })), pos = main.pos.slice();
  let n = 0, most = 0;
  for (let v = 0; v < pos.length / 3; v++) {
    const q = P(pos, v);
    let best = null, need = 0, cap = TUCK_MOST;
    for (const { S, most: m } of Ss) {
      const b = outward(S, skin, q);
      if (!b || b.s < -m || b.s > 0.015) continue;
      const lat = b.over ? 0 : Math.sqrt(Math.max(0, b.d * b.d - b.s * b.s));
      if (lat >= EDGE) continue;
      const want = (b.s + TUCK) * (1 - lat / EDGE);
      if (best === null || want > need) { best = b; need = want; cap = m; }
    }
    if (!best || need <= 0) continue;
    need = Math.min(need, cap);
    const k = skin.closest(q, 0.2);
    if (k) need = Math.min(need, Math.max(dot(sub(q, k.q), best.n) - TUCK_SKIN, 0));
    if (need <= 1e-5) continue;
    pos[v * 3] -= best.n[0] * need; pos[v * 3 + 1] -= best.n[1] * need; pos[v * 3 + 2] -= best.n[2] * need;
    n++; most = Math.max(most, need);
  }
  return { main: { ...main, pos }, n, most };
}
/** the target's cloth triangles kept under the carried pieces between their points too (export_copy.py tape_clear's
 *  sampling): each triangle near a piece sampled, and where a sample lies over the piece's face and not TUCK under it,
 *  the triangle's points taken down by what it lacks (no further than the tuck's, nor nearer the skin). A coarse cloth
 *  triangle with its points off a carried collar's leaf crossed the leaf between them in a thin navy notch */
const SAMPLES = [[1 / 3, 1 / 3], [0.6, 0.2], [0.2, 0.6], [0.2, 0.2], [0.8, 0.1], [0.1, 0.8], [0.1, 0.1], [0.45, 0.45], [0.45, 0.1], [0.1, 0.45]];
function clothClear(main, pieces, skin) {
  const Ss = pieces.map((p) => ({ S: new Surface(p.pos, p.tri, 0.02), most: /Collar/.test(p.name) ? TUCK_COLLAR : TUCK_MOST })), pos = main.pos.slice();
  let moved = new Set(), most = 0;
  for (let pass = 0; pass < 2; pass++) {
    const need = new Map();
    for (let t = 0; t < main.tri.length / 3; t++) {
      const [a, b, c] = [0, 1, 2].map((k) => P(pos, main.tri[t * 3 + k]));
      for (const [u, v] of SAMPLES) {
        const q = add(add(a, sub(b, a), u), sub(c, a), v);
        for (const { S, most: m } of Ss) {
          const o = outward(S, skin, q);
          if (!o || !o.over || o.s <= -TUCK || o.s > 0.015) continue;
          const d = Math.min(o.s + TUCK, m);
          for (let k = 0; k < 3; k++) { const w = main.tri[t * 3 + k], was = need.get(w); if (!was || was.d < d) need.set(w, { d, n: o.n }); }
        }
      }
    }
    if (!need.size) break;
    for (const [w, { d, n }] of need) {
      const q = P(pos, w), k = skin.closest(q, 0.2);
      const dd = k ? Math.min(d, Math.max(dot(sub(q, k.q), n) - TUCK_SKIN, 0)) : d;
      if (dd <= 1e-5) continue;
      pos[w * 3] -= n[0] * dd; pos[w * 3 + 1] -= n[1] * dd; pos[w * 3 + 2] -= n[2] * dd;
      moved.add(w); most = Math.max(most, dd);
    }
  }
  return { main: { ...main, pos }, n: moved.size, most };
}
const UNDER = /Shirt_Collar|Placket|ChestPocket|ChestFlap|ChestZip_._tape/;
/** the placket's top held TUCK under the carried collar, as the cloth is: its points over the collar's face, and its
 *  triangles' samples between them, each taken down by what it lacks, the push spread over the placket (σ 6 mm) so its
 *  top bends under the leaf rather than creasing, then made up point by point. The placket laid in from the hand stood
 *  through the collar's leaf at its tip by a few millimetres on the worn-out Buttoned and the Concealed */
function placketUnder(placket, collar, skin) {
  const C = new Surface(collar.pos, collar.tri, 0.02), pos = placket.pos, k = pos.length / 3;
  const needOf = () => {
    const need = new Array(k).fill(null);
    const want = (w, o) => { const d = o.s + TUCK; if (!need[w] || need[w].d < d) need[w] = { d, n: o.n }; };
    for (let v = 0; v < k; v++) { const o = outward(C, skin, P(pos, v)); if (o && o.over && o.s > -TUCK && o.s < 0.015) want(v, o); }
    for (let t = 0; t < placket.tri.length / 3; t++) {
      const [a, b, c] = [0, 1, 2].map((j) => P(pos, placket.tri[t * 3 + j]));
      for (const [u, v] of SAMPLES) {
        const o = outward(C, skin, add(add(a, sub(b, a), u), sub(c, a), v));
        if (o && o.over && o.s > -TUCK && o.s < 0.015) for (let j = 0; j < 3; j++) want(placket.tri[t * 3 + j], o);
      }
    }
    return need.map((x) => (x ? x.n.map((c) => -c * x.d) : [0, 0, 0]));
  };
  const push = needOf();
  if (!push.some((d) => d[0] || d[1] || d[2])) return { n: 0, most: 0 };
  const X = Array.from({ length: k }, (_, v) => P(pos, v)), sm = X.map((x, i) => {
    let w = 0, d = [0, 0, 0];
    X.forEach((y, j) => { const r2 = (x[0] - y[0]) ** 2 + (x[1] - y[1]) ** 2 + (x[2] - y[2]) ** 2; if (r2 > (2.5 * LAY_SIGMA) ** 2) return; const e = Math.exp(-r2 / (2 * LAY_SIGMA * LAY_SIGMA)); w += e; d = add(d, push[j], e); });
    return add(d.map((c) => c / w), push[i], 0.5);
  });
  X.forEach((x, v) => { const q = add(x, sm[v]); pos[v * 3] = q[0]; pos[v * 3 + 1] = q[1]; pos[v * 3 + 2] = q[2]; });
  let n = 0, most = 0;
  for (let pass = 0; pass < 2; pass++) {
    const more = needOf();
    more.forEach((d, v) => { pos[v * 3] += d[0]; pos[v * 3 + 1] += d[1]; pos[v * 3 + 2] += d[2]; });
  }
  X.forEach((x, v) => { const m = len(sub(P(pos, v), x)); if (m > 1e-5) { n++; most = Math.max(most, m); } });
  return { n, most };
}

// --- one target -----------------------------------------------------------------------------------------------------
function carry(srcFile, dstFile, sex) {
  const SC = readCopy(srcFile), SH = readHand(srcFile), TC = readCopy(dstFile), TH = readHand(dstFile);
  if (!SH) throw new Error(`${srcFile}: no hand edits`);
  // (a hand this script wrote is not carried over again: its cloth would be cut and tucked twice. Put the target's own
  // hand back first (git), or --again to carry over it as it is)
  if (TH?.carried && !AGAIN) throw new Error(`${dstFile}: carried from ${TH.carried.from} already (${TH.carried.at}); restore its own hand first, or pass --again`);
  const pockets = family(FROM) === family(dstFile.replace(/\.(men|women)$/, ''));
  const said = [], out = { version: 1, file: dstFile, saved: new Date().toISOString(), levels: [], removed: [...(TH?.removed ?? [])], from: { ...(TH?.from ?? {}) }, ...(TH?.layers ? { layers: TH.layers } : {}), ...(TH?.looks ? { looks: TH.looks } : {}), ...(TH?.stitches ? { stitches: TH.stitches } : {}), ...(TH?.outline ? { outline: TH.outline } : {}), carried: { from: srcFile, at: new Date().toISOString() } };
  const wanted = (sn) => COLLAR.test(sn) || PLACKET.test(sn) || (pockets && (POCKET.test(sn) || MADE_POCKET.test(sn)));
  // (the source's pieces the hand took away: the target's of the same name too, where carried)
  for (const name of SH.removed) {
    const sn = short(name);
    if (!wanted(sn)) continue;
    const t = TC.levels[0].parts.find((p) => short(p.name) === sn)?.name ?? TC.levels[0].buttons.find((b) => short(b.name) === sn)?.name;
    if (t && !out.removed.includes(t)) { out.removed.push(t); said.push(`${sn} taken away`); }
  }
  TC.levels.forEach((L, li) => {
    const S0 = SC.levels[li], Hl = SH.levels[li] ?? {}, S = withHand(S0, Hl, SH.removed), T = withHand(L, TH?.levels[li], out.removed);
    const lvl = { ...(TH?.levels[li] ?? {}), parts: { ...(TH?.levels[li]?.parts ?? {}) }, buttons: { ...(TH?.levels[li]?.buttons ?? {}) } };
    const moved = new Map(), groups = new Map(), skin = skinOf(sex);
    const exported = (sn) => L.parts.find((p) => short(p.name) === sn);
    const join = (key, g) => (groups.get(key) ?? groups.set(key, []).get(key)).push(g);
    // (the cloth at the neck, where the hand took it away)
    if (Hl.main) {
      const r = clothCut(S0.main, Hl.main, T.main);
      if (r.cut) { lvl.main = r.main; if (li === 0) said.push(`cloth: ${r.cut} triangles at the neck taken away (neck ${r.neck[0]} → ${r.neck[1]} points)`); }
    }
    const main = lvl.main ?? T.main, cloth = new Surface(main.pos, main.tri), srcCloth = new Surface((Hl.main ?? S0.main).pos, (Hl.main ?? S0.main).tri);
    for (const hp of S.parts) {
      const sn = short(hp.name);
      if (!wanted(sn)) continue;
      // (only what the hand changed or made)
      if (!Hl.parts?.[hp.name]) continue;
      // (the target's piece as it is, and as exported: how far the copies lie apart is measured on the exports; a zip
      // by the pocket it is set in)
      const sp = S0.parts.find((p) => p.name === hp.name), tp = T.parts.find((p) => short(p.name) === sn), te = exported(sn) ?? tp;
      if (!sp) {
        // (a piece the hand made: laid as the pocket it sits on, the nearest)
        const host = S0.parts.filter((p) => /ChestPocket/.test(p.name)).map((p) => ({ p, d: new Surface(p.pos, p.tri).closest(P(hp.pos, 0))?.d ?? 1 })).sort((x, y) => x.d - y.d)[0]?.p;
        const th = host && exported(short(host.name));
        if (!th) continue;
        const r = laidIn(hp, host, th, hp.name);
        // (a copy of a zip's slider or pull, which the model makes as a closed shell with no thickness: built as one too.
        // The editor makes every piece it copies a slab 0.8 mm deep, and a slab's inner shell inside a closed slider is
        // never seen: 286 triangles more on a shirt, and the GD Office worn-out's editor level went over its 12,000)
        const orig = S0.parts.find((p) => short(p.name) === hp.name.replace(/-copy\d*$/, '').replace(/ /g, '_'));
        if (orig?.role === 'hardware' && !(orig.thick > 0)) r.piece.thick = 0;
        lvl.parts[hp.name] = r.piece;
        join(`pocket ${short(host.name).slice(-1)}`, { piece: r.piece, hand: hp });
        if (li === 0) said.push(`${hp.name} (made) laid in, ${(r.far * 1000).toFixed(1)} mm off`);
        continue;
      }
      if (!tp) continue;
      const tLen = profile(tp), sLen = profile(sp);
      if (PLACKET.test(sn) && tLen.bot < sLen.bot - 0.03) {
        const np = drawnTo(hp, tp, cloth);
        lvl.parts[tp.name] = np; moved.set(tp.name, { old: tp, now: np, kind: 'placket' });
        join('placket', { piece: np, hand: null });
        if (li === 0) said.push(`${sn} drawn to the hand's (${((sLen.bot - tLen.bot) * 100).toFixed(0)} cm longer)`);
        continue;
      }
      const zip = sn.match(/^ChestZip_([LR])_/), rs = zip ? S0.parts.find((p) => short(p.name) === `ChestPocket_${zip[1]}`) : sp, rd = zip ? exported(`ChestPocket_${zip[1]}`) : te;
      if (!rs || !rd) continue;
      const r = laidIn(hp, rs, rd, tp.name, sp, te);
      lvl.parts[tp.name] = r.piece; moved.set(tp.name, { old: tp, now: r.piece, kind: PLACKET.test(sn) ? 'placket' : 'flap' });
      join(COLLAR.test(sn) ? 'collar' : PLACKET.test(sn) ? 'placket' : `pocket ${sn.match(/_([LR])(_|$)/)[1]}`, { piece: r.piece, hand: hp });
      if (li === 0) said.push(`${sn} laid in, ${(r.far * 1000).toFixed(1)} mm off`);
    }
    // (held over the cloth where the hand's were over the source's)
    for (const [key, g] of groups) {
      const r = layOut(g, srcCloth, cloth, skin);
      if (r.n && li === 0) said.push(`${key} held over the cloth at ${r.n} points, most ${(r.most * 1000).toFixed(1)} mm`);
      const k = key.startsWith('pocket') ? restack(g, skin) : 0;
      if (k && li === 0) said.push(`${k} pieces held over the ${key} as the hand's were`);
    }
    // (the placket's top under the collar)
    {
      const pl = [...moved.values()].find((m) => PLACKET.test(short(m.now.name))), co = [...moved.values()].find((m) => COLLAR.test(short(m.now.name)));
      if (pl && co) { const r = placketUnder(pl.now, co.now, skin); if (r.n && li === 0) said.push(`placket held under the collar at ${r.n} points, most ${(r.most * 1000).toFixed(1)} mm`); }
    }
    // (the buttons on a carried flap or placket)
    for (const b of T.buttons) {
      let host = null, hd = 0.012;
      for (const [, m] of moved) { if (!/Placket|ChestFlap/.test(m.old.name)) continue; const c = new Surface(m.old.pos, m.old.tri).closest(b.c, 0.03); if (c && c.d < hd) { hd = c.d; host = m; } }
      if (!host) continue;
      lvl.buttons[b.name] = buttonOn(b, host.old, host.now, host.kind);
      if (li === 0) said.push(`${short(b.name)} set on its ${short(host.old.name)}`);
    }
    // (the cloth held under the pieces carried, as the export holds it under its own)
    const under = [...moved.values()].map((m) => m.now).filter((p) => UNDER.test(p.name));
    if (under.length) {
      const r = tuckUnder(main, under, skin);
      if (r.n) { lvl.main = r.main; if (li === 0) said.push(`cloth tucked under them at ${r.n} points, most ${(r.most * 1000).toFixed(1)} mm`); }
      const c = clothClear(lvl.main ?? main, under, skin);
      if (c.n) { lvl.main = c.main; if (li === 0) said.push(`cloth kept under them between its points at ${c.n} points, most ${(c.most * 1000).toFixed(1)} mm`); }
    }
    out.levels.push(lvl);
  });
  return { hand: out, said };
}

mkdirSync(OUT, { recursive: true });
for (const sex of SEXES) {
  for (const t of TARGETS) {
    const src = `${FROM}.${sex}`, dst = `${t}.${sex}`;
    const { hand, said } = carry(src, dst, sex);
    writeFileSync(`${OUT}/${dst}.json`, JSON.stringify(hand));
    console.log(`${dst}: ${said.join('; ')}`);
  }
}
