// The shrubs: sixteen original models made here (Kobina, 28 Oct 2026: "the shrubs we have are basically trees you made
// to appear short ... let's completely remake the shrubs. find about 15 shrubs and let's make them just like the trees
// and hedges but managed well, including but not limited to ferns and those in the attached images. all shapes and
// colors"). His pictures: ti plants (green-and-yellow, purple-red, pink), a sword fern, a mound with large pink flowers,
// a multi-stem shrub with round glossy leaves. The rest are what Accra's compounds, verges and waste ground grow.
//
// Every leaf, petal and blade is a shape of its own (a strip bent along its midrib, folded on it, its outline from a
// width profile), as the palms' near crowns are (tools/veg/palms.mjs): opaque geometry, no texture and no cut-out. Its
// colour is the shader's (src/render/shrubs.ts), from the bytes each vertex carries and a palette by kind and tone
// (src/veg/shrubs.ts): how far along its leaf a vertex is, where across it, what the part is, the leaf's own variation.
//
// Each kind has two models: `near`, every leaf, each ranked for the continuous level of detail (a shrub shows the share
// of its leaves its height on screen calls for; the rest shrink onto their midribs, no area, no pixels); and `far`, a
// few dozen larger leaves in the same outline for the far rung. Positions are metres at scale 1 (int16 in 1/1024 m when
// packed), the plant standing at the origin, y up.
//
// Per vertex: position, normal, the point it shrinks onto (its midrib point, a petal's flower centre, a stem's axis),
// the rank of its element (-1: never shrunk), and the leaf bytes: x exposure / 4 (outer leaves 1, deep ones 0), y the
// element's variation, z how far along it, w its part * 32 + its place across it (0 one edge, 15.5 the midrib, 31 the
// other edge). Parts (src/render/shrubs.ts reads the same numbers):
//   0 leaf, 1 stem (canes, twigs, petioles, rachises), 2 petal or bract, 3 a flower's eye, column or stamens,
//   4 a flower head (florets painted on), 5 a dry leaf, 6 a crown's inner mass (leaves painted on it, the size its
//   variation byte gives: 0.25 m at 255), 7 a grass blade
//
//   node tools/veg/shrubs.mjs            writes public/veg/shrubs.bin and src/veg/shrubs.gen.ts

export const PART = { leaf: 0, stem: 1, petal: 2, eye: 3, head: 4, dry: 5, core: 6, blade: 7, leaflet: 0 };

const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len3 = (a) => Math.hypot(a[0], a[1], a[2]);
const norm = (a) => { const l = len3(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const Y = [0, 1, 0];
const GOLD = 2.399963229728653;
const PHI = 0.6180339887498949;

function rng(seed) {
  let s = seed | 0;
  return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** a direction from azimuth (radians from +x towards +z) and elevation above the horizontal */
const dirOf = (az, el) => [Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el)];
/** a unit vector at right angles to `d` */
const perp = (d) => norm(Math.abs(d[1]) < 0.95 ? cross(d, Y) : cross(d, [1, 0, 0]));

/** A model being built: per vertex its place, normal, leaf bytes, shrink point and rank. Elements are kept apart until
 *  `rank()` numbers them, so their vertices can be written in any order. */
class Mesh {
  constructor() { this.P = []; this.N = []; this.L = []; this.C = []; this.R = []; this.I = []; this.el = []; }
  /** leaf: [exposure 0..1, variation 0..1, along 0..1, part, across -1..1] */
  v(p, n, leaf, card = p) {
    this.P.push(...p); this.N.push(...norm(n)); this.C.push(...card); this.R.push(-1);
    const [expo, vary, along, part, across] = leaf;
    const b = (x) => Math.round(clamp(x, 0, 1) * 255);
    this.L.push(b(expo / 4), b(vary), b(along), part * 32 + Math.round((clamp(across, -1, 1) + 1) * 15.5));
    return this.P.length / 3 - 1;
  }
  /** a triangle, turned so that its face agrees with its vertices' normals (the front is the leaf's upper side) */
  tri(a, b, c) {
    const P = this.P, N = this.N;
    const pa = [P[a * 3], P[a * 3 + 1], P[a * 3 + 2]], pb = [P[b * 3], P[b * 3 + 1], P[b * 3 + 2]], pc = [P[c * 3], P[c * 3 + 1], P[c * 3 + 2]];
    const f = cross(sub(pb, pa), sub(pc, pa));
    const n = [N[a * 3] + N[b * 3] + N[c * 3], N[a * 3 + 1] + N[b * 3 + 1] + N[c * 3 + 1], N[a * 3 + 2] + N[b * 3 + 2] + N[c * 3 + 2]];
    if (dot(f, n) < 0) this.I.push(a, c, b); else this.I.push(a, b, c);
  }
  quad(a, b, c, d) { this.tri(a, b, c); this.tri(a, c, d); }
  /** the vertices from `v0` on are one element: `size` its weight for the rank (big ones kept longest), `keep` a share
   *  of its rank taken off (flowers and the largest leaves stay to the end) */
  element(v0, size, keep = 0) { this.el.push({ v0, v1: this.P.length / 3, size, keep }); }
  /** the elements' ranks: an even spread over the order they were made (the golden ratio), larger ones first */
  rank() {
    if (!this.el.length) return;
    const smax = Math.max(...this.el.map((e) => e.size));
    this.el.forEach((e, i) => {
      const r = clamp((0.8 * ((i * PHI) % 1) + 0.2 * (1 - e.size / smax)) * (1 - e.keep), 0, 0.999);
      for (let v = e.v0; v < e.v1; v++) this.R[v] = Math.round(r * 32767);
    });
  }
  get verts() { return this.P.length / 3; }
  get tris() { return this.I.length / 3; }
}

/**
 * A curve that leaves `base` along (az, el0) and turns towards el1 by its tip (the way a leaf bends under its weight),
 * rolling by `roll` radians about itself on the way, and wandering sideways by `swing`. Returns its frame at a share
 * along: the point, the tangent, the face's normal (the side that looks up at the start) and the side.
 */
function arc(base, az, el0, el1, L, { roll = 0, swing = 0, bend = 1.35, n = 24 } = {}) {
  const pts = [base], tans = [];
  let p = base;
  for (let k = 0; k < n; k++) {
    const s = (k + 0.5) / n, el = el0 + (el1 - el0) * Math.pow(s, bend), a = az + swing * s;
    p = add(p, dirOf(a, el), L / n);
    pts.push(p);
  }
  for (let k = 0; k <= n; k++) tans.push(norm(sub(pts[Math.min(n, k + 1)], pts[Math.max(0, k - 1)])));
  const side0 = norm(cross(Y, dirOf(az, 0)));
  return (s) => {
    const f = clamp(s, 0, 1) * n, k = Math.min(n - 1, Math.floor(f)), t = f - k;
    const tan = norm(lerp(tans[k], tans[k + 1], t));
    let side = norm(sub(side0, mul(tan, dot(side0, tan))));
    let up = norm(cross(side, tan));
    if (up[1] < 0 && el0 < 1.2) { up = mul(up, -1); side = mul(side, -1); }
    const r = roll * s, c = Math.cos(r), si = Math.sin(r);
    const up2 = add(mul(up, c), side, si), side2 = add(mul(side, c), up, -si);
    return { p: lerp(pts[k], pts[k + 1], t), tan, up: up2, side: side2 };
  };
}

/** a straight curve from a to b */
function line(a, b, upHint = Y) {
  const tan = norm(sub(b, a));
  let side = cross(upHint, tan);
  side = len3(side) < 1e-4 ? perp(tan) : norm(side);
  const up = norm(cross(tan, side));
  return (s) => ({ p: lerp(a, b, s), tan, up, side });
}

/**
 * A leaf (or petal, or blade) along a curve: `segs` pieces, three vertices across where it has width (edge, midrib,
 * edge), folded on its midrib by `fold` radians (edges up: a channelled leaf), one vertex where its width is under a
 * millimetre (a point, a petiole's end). `width(s)` is its half-width (m) at share s; `s0` lets it start behind its
 * curve's base (a heart leaf's lobes). Each vertex shrinks onto its midrib point.
 */
function blade(m, F, width, { segs = 4, fold = 0.3, part = PART.leaf, expo = 1, vary = 0.5, s0 = 0, notch = false, flat = false, ripple = 0, seed = 0 } = {}) {
  const v0 = m.verts;
  let prev = null;
  for (let k = 0; k <= segs; k++) {
    const s = s0 + (1 - s0) * (k / segs);
    const sa = Math.max(0, s), fr = F(sa);
    // (behind the base: the curve's start, pushed back along its tangent)
    const p = s < 0 ? add(fr.p, fr.tan, s * F.L) : fr.p;
    const hw = width(s), ex = expo * (0.8 + 0.2 * k / segs);
    const along = (s - s0) / (1 - s0);
    const mid = notch && s < 0 ? F(0).p : p;
    if (hw < 1e-3 || flat && false) {
      const id = m.v(mid, fr.up, [ex, vary, along, part, 0], mid);
      if (prev) {
        if (prev.length === 3) { m.tri(prev[0], prev[1], id); m.tri(prev[1], prev[2], id); } else if (prev.length === 2) m.tri(prev[0], prev[1], id);
      }
      prev = [id];
      continue;
    }
    // a wavy edge (cocoyam, plantain, hibiscus): the edges ride up and down a little along the leaf
    const wv = ripple ? ripple * hw * Math.sin(s * 23 + seed * 6.3) : 0;
    const c = Math.cos(fold), si = Math.sin(fold);
    const eL = add(add(p, fr.side, -hw * c), fr.up, hw * si + wv), eR = add(add(p, fr.side, hw * c), fr.up, hw * si - wv);
    const nL = norm(add(fr.up, fr.side, si)), nR = norm(add(fr.up, fr.side, -si));
    if (flat) {
      const a = m.v(eL, fr.up, [ex, vary, along, part, -1], mid), b = m.v(eR, fr.up, [ex, vary, along, part, 1], mid);
      if (prev) { if (prev.length === 2) m.quad(prev[0], prev[1], b, a); else { m.tri(prev[0], b, a); } }
      prev = [a, b];
      continue;
    }
    const a = m.v(eL, nL, [ex, vary, along, part, -1], mid), b = m.v(mid, fr.up, [ex, vary, along, part, 0], mid), d = m.v(eR, nR, [ex, vary, along, part, 1], mid);
    if (prev) {
      if (prev.length === 3) { m.quad(prev[0], prev[1], b, a); m.quad(prev[1], prev[2], d, b); } else { m.tri(prev[0], b, a); m.tri(prev[0], d, b); }
    }
    prev = [a, b, d];
  }
  return v0;
}

/** a stem: rings of `sides` along a curve, radius r(s); its top closed. Each vertex shrinks onto the axis. */
function tube(m, F, r, { sides = 5, rings = 3, part = PART.stem, expo = 0.4, vary = 0.5, cap = true } = {}) {
  const v0 = m.verts;
  let prev = null, last = null;
  for (let k = 0; k <= rings; k++) {
    const s = k / rings, fr = F(s), rr = r(s), ids = [];
    for (let j = 0; j < sides; j++) {
      const a = (j / sides) * Math.PI * 2, d = add(mul(fr.side, Math.cos(a)), fr.up, Math.sin(a));
      ids.push(m.v(add(fr.p, d, rr), d, [expo, vary, s, part, Math.cos(a)], fr.p));
    }
    if (prev) for (let j = 0; j < sides; j++) m.quad(prev[j], prev[(j + 1) % sides], ids[(j + 1) % sides], ids[j]);
    prev = ids; last = fr;
  }
  if (cap && last) {
    const t = m.v(add(last.p, last.tan, r(1) * 0.6), last.tan, [expo, vary, 1, part, 0], last.p);
    for (let j = 0; j < sides; j++) m.tri(prev[j], prev[(j + 1) % sides], t);
  }
  return v0;
}

// ---------------------------------------------------------------------------------------------- leaf outlines
/** half-width profiles, by share along (0 base, 1 tip), for a leaf `w` wide at its widest */
const SHAPE = {
  /** a strap: a short narrow petiole, wide most of its length, to a point (ti, dracaena) */
  strap: (w, pet = 0.12) => (s) => s < pet ? w * 0.12 : w * 0.5 * Math.pow(Math.sin(Math.PI * clamp((s - pet) / (1 - pet) * 0.9 + 0.08, 0, 1)), 0.55) * (s > 0.985 ? 0 : 1),
  /** lanceolate: widest a third of the way, to a long point */
  lance: (w) => (s) => s > 0.985 ? 0 : w * 0.5 * Math.pow(Math.sin(Math.PI * Math.pow(clamp(s, 0.02, 1), 0.75)), 0.8),
  /** elliptic to ovate: widest near the middle, round at both ends */
  oval: (w, at = 0.45) => (s) => s > 0.985 || s < 0.015 ? 0 : w * 0.5 * Math.pow(Math.sin(Math.PI * Math.pow(s, Math.log(0.5) / Math.log(at))), 0.62),
  /** obovate: round end out, narrow towards its stalk (round-leaf shrub, croton's broad forms) */
  obovate: (w) => (s) => s > 0.985 || s < 0.015 ? 0 : w * 0.5 * Math.pow(Math.sin(Math.PI * Math.pow(s, 1.45)), 0.5),
  /** a sword: even width, a short point (snake plant, grass) */
  sword: (w, tip = 0.18) => (s) => s > 0.99 ? 0 : w * 0.5 * Math.min(1, (1 - s) / tip) * (0.75 + 0.25 * Math.min(1, s / 0.15)),
  /** a heart: lobes behind the petiole's end (s < 0), a long point (cocoyam) */
  heart: (w) => (s) => s < 0 ? w * 0.5 * (0.95 - 0.55 * Math.pow(-s / 0.3, 2)) : (s > 0.985 ? 0 : w * 0.5 * Math.pow(1 - s, 0.72) * (1 + 0.25 * Math.sin(Math.PI * s))),
  /** a kite: small leaves in two triangles a side */
  kite: (w) => (s) => s > 0.97 || s < 0.03 ? 0 : w * 0.5 * Math.sin(Math.PI * Math.pow(s, 0.8)),
  /** a petal: narrow at the eye, broad and round at its rim */
  petal: (w) => (s) => s < 0.04 ? w * 0.08 : w * 0.5 * Math.pow(Math.sin(Math.PI * clamp(0.18 + 0.72 * s, 0, 1)), 0.7) * (s > 0.97 ? 0.55 : 1),
};

/** a leaf's exposure from where it is in its plant's crown (an ellipsoid of half-sizes R about C): 0 deep inside, 1 on
 *  the outside, a little more for the upper half */
const exposure = (p, C, R) => {
  const d = Math.hypot((p[0] - C[0]) / R[0], (p[1] - C[1]) / R[1], (p[2] - C[2]) / R[2]);
  return clamp((d - 0.35) / 0.65 + 0.18 * ((p[1] - C[1]) / R[1]), 0.05, 1);
};

/** points spread over the upper part of a unit sphere (y from `ylo` to 1), a Fibonacci spiral */
function domePoints(n, ylo, rnd, jit = 0.25) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const y = 1 - (1 - ylo) * ((i + 0.5) / n), r = Math.sqrt(Math.max(0, 1 - y * y)), a = i * GOLD + (rnd() - 0.5) * jit;
    out.push(norm([Math.cos(a) * r + (rnd() - 0.5) * jit * 0.4, y + (rnd() - 0.5) * jit * 0.3, Math.sin(a) * r + (rnd() - 0.5) * jit * 0.4]));
  }
  return out;
}

// ---------------------------------------------------------------------------------------------- the builders
/**
 * Canes with tufts of strap leaves at their tops (ti plants, dracaena): `canes` stems from the ground, leaning out a
 * little, each crowned by a spiral of leaves, the young upright in the middle, the old spread and drooping below them.
 */
function caneRosette(o, detail) {
  const rnd = rng(o.seed), m = new Mesh();
  const near = detail > 0;
  const C = [0, o.H * 0.75, 0], R = [o.H * 0.42, o.H * 0.35, o.H * 0.42];
  const tops = [];
  for (let c = 0; c < o.canes; c++) {
    const a = c * GOLD + rnd() * 0.6, lean = 0.06 + 0.16 * rnd() + (c ? 0.08 : 0);
    const h = o.H * (0.55 + 0.32 * (c === 0 ? 1 : rnd())) - o.leafL * 0.35;
    const foot = [Math.cos(a) * 0.035 * c, 0, Math.sin(a) * 0.035 * c];
    const top = add(foot, [Math.cos(a) * lean * h, h, Math.sin(a) * lean * h]);
    const F = arc(foot, a, Math.PI / 2 - lean * 1.4, Math.PI / 2 - lean * 0.5, len3(sub(top, foot)), { n: 6 });
    if (near || c < 2) tube(m, F, (s) => o.caneR * (1 - 0.35 * s), { sides: near ? 5 : 4, rings: near ? 4 : 1, expo: 0.25, vary: rnd() });
    tops.push({ top: F(1).p, a });
    // (a branch: a second, shorter tuft off the cane's side)
    if (o.branch && rnd() < o.branch) {
      const s = 0.55 + 0.25 * rnd(), b = F(s), ba = a + (rnd() - 0.5) * 2.4;
      const FB = arc(b.p, ba, 0.9, 1.25, h * (1 - s) * 0.8, { n: 4 });
      if (near) tube(m, FB, (t) => o.caneR * 0.7 * (1 - 0.3 * t), { sides: 4, rings: 2, expo: 0.3, vary: rnd() });
      tops.push({ top: FB(1).p, a: ba, small: true });
    }
  }
  if (near) m.element(0, 0, 1);                                  // (the canes stand to the end)
  for (const t of tops) {
    const n = Math.round(o.leaves * (t.small ? 0.65 : 1) * (near ? 1 : o.farShare));
    const L0 = o.leafL * (t.small ? 0.8 : 1) * (near ? 1 : 1.2), W0 = o.leafW * (near ? 1 : 1.5);
    for (let i = 0; i < n; i++) {
      const j = i / Math.max(1, n - 1);                          // 0 the youngest (top, upright) .. 1 the oldest
      const az = i * GOLD + t.a + (rnd() - 0.5) * 0.3;
      const el0 = (1.35 - o.spread * j) + (rnd() - 0.5) * 0.15;
      const el1 = el0 - (0.35 + o.droop * j * (0.8 + 0.4 * rnd()));
      const L = L0 * (0.6 + 0.4 * Math.sin(Math.PI * Math.min(1, 0.25 + j * 0.9))) * (0.88 + 0.24 * rnd());
      const base = add(t.top, Y, -o.tuftDrop * j - 0.01);
      const F = arc(base, az, el0, el1, L, { roll: (rnd() - 0.5) * 0.8, swing: (rnd() - 0.5) * 0.3 });
      F.L = L;
      const ex = exposure(F(0.6).p, C, R), vary = rnd();
      const dry = j > 0.92 && rnd() < o.dry;
      const v0 = blade(m, F, SHAPE.strap(W0 * (0.85 + 0.3 * rnd()) * (1 - 0.25 * (1 - j)), o.petiole), {
        segs: near ? o.segs : 2, fold: o.fold * (0.7 + 0.6 * rnd()), part: dry ? PART.dry : PART.leaf, expo: ex, vary,
      });
      m.element(v0, L, j < 0.3 ? 0.15 : 0);
    }
  }
  return m;
}

/**
 * A small leaf in two triangles (base, the two edges at its widest, its tip), folded on its midrib: the many small
 * leaves of duranta, ixora and bougainvillea, and bracts. Its edges shrink onto the midrib's middle.
 */
function kite(m, base, dir, up, L, W, { at = 0.42, fold = 0.25, part = PART.leaf, expo = 1, vary = 0.5, droop = 0.2 } = {}) {
  const v0 = m.verts;
  dir = norm(dir);
  let side = cross(dir, up);
  side = len3(side) < 1e-4 ? perp(dir) : norm(side);
  const face = norm(cross(side, dir));
  const mid = add(add(base, dir, L * at), face, -L * droop * 0.12);
  const tip = add(add(base, dir, L), face, -L * droop * 0.5);
  const c = Math.cos(fold), si = Math.sin(fold), hw = W * 0.5;
  const b = m.v(base, face, [expo * 0.85, vary, 0, part, 0], base);
  const l = m.v(add(add(mid, side, -hw * c), face, hw * si), norm(add(face, side, si)), [expo, vary, at, part, -1], mid);
  const r = m.v(add(add(mid, side, hw * c), face, hw * si), norm(add(face, side, -si)), [expo, vary, at, part, 1], mid);
  const t = m.v(tip, face, [expo, vary, 1, part, 0], tip);
  m.tri(b, r, l); m.tri(l, r, t);
  return v0;
}

/**
 * A crown's inner mass (as the hedges and the trees' canopies have one): the mound's lumpy dome a little inside its
 * leaves, from its top down to `ylo`, closed underneath; painted with leaves the size of the plant's own by the shader,
 * deep shade between them. Never shrunk: it carries the crown's body at every distance.
 */
function core(m, C, R, shell, depth, ylo, rings, sides, leafSz) {
  const rows = [];
  for (let r = 0; r <= rings; r++) {
    const y = Math.cos(Math.acos(ylo) * (r / rings)), rr = Math.sqrt(Math.max(0, 1 - y * y)), row = [];
    for (let j = 0; j < sides; j++) {
      const a = (j / sides) * Math.PI * 2, d = r === 0 ? [0, 1, 0] : norm([Math.cos(a) * rr, y, Math.sin(a) * rr]);
      const p = add(C, [d[0] * R[0], d[1] * R[1], d[2] * R[2]], shell(d) * depth);
      const n = norm([d[0] / R[0], d[1] / R[1], d[2] / R[2]]);
      const expo = clamp(0.45 + 0.55 * (y - ylo) / (1 - ylo), 0, 1);
      row.push(m.v(p, n, [expo, leafSz / 0.25, r / rings, PART.core, (j / sides) * 2 - 1], C));
      if (r === 0) break;
    }
    rows.push(row);
  }
  for (let r = 1; r <= rings; r++) {
    const A = rows[r - 1], B = rows[r];
    for (let j = 0; j < sides; j++) {
      if (A.length === 1) m.tri(A[0], B[j], B[(j + 1) % sides]);
      else m.quad(A[j], B[j], B[(j + 1) % sides], A[(j + 1) % sides]);
    }
  }
  const last = rows[rings], bot = m.v(add(C, [0, R[1] * ylo * depth, 0]), [0, -1, 0], [0.1, leafSz / 0.25, 1, PART.core, 0], C);
  for (let j = 0; j < sides; j++) m.tri(last[j], bot, last[(j + 1) % sides]);
}

/**
 * A leafy mound (hibiscus, ixora, croton, the round-leaf shrub, duranta, copperleaf, bougainvillea): leaves in sprays
 * over a lumpy dome, most on its outside, some deeper in (the shade between them); each spray a short twig from inside
 * with its leaves turned out and up to the light; a few stems from the ground into the crown, seen below it; flowers at
 * the sprays' ends.
 */
function mound(o, detail) {
  const rnd = rng(o.seed), m = new Mesh();
  const near = detail > 0;
  const W = o.W, H = o.H, C = [0, H * (o.cy ?? 0.56), 0], R = [W * 0.5, H * (1 - (o.cy ?? 0.56)) * 0.98, W * 0.5];
  // lumps over the dome, so its outline is not an egg
  const lumps = Array.from({ length: 8 }, () => ({ d: norm([rnd() - 0.5, rnd() * 0.9, rnd() - 0.5]), k: (0.1 + 0.14 * rnd()) * (o.lumpy ?? 1) }));
  const shell = (d) => 0.93 + lumps.reduce((s2, l) => s2 + l.k * (o.core ? 0.55 : 1) * Math.max(0, dot(d, l.d) - 0.5) / 0.5, 0);
  // stems: from the ground into the crown
  for (let k = 0; k < o.stems; k++) {
    const a = k * GOLD + rnd(), out = 0.12 + 0.35 * rnd();
    const foot = [Math.cos(a) * 0.035 * k, 0, Math.sin(a) * 0.035 * k];
    const tip = [Math.cos(a) * R[0] * out, C[1] + R[1] * (0.1 + 0.3 * rnd()) * (o.open ? 1.6 : 1), Math.sin(a) * R[2] * out];
    const F = arc(foot, a, Math.atan2(tip[1], Math.hypot(tip[0], tip[2]) + 1e-3), Math.atan2(tip[1], Math.hypot(tip[0], tip[2]) + 1e-3) - 0.25 * rnd(), len3(sub(tip, foot)), { n: 4, swing: (rnd() - 0.5) * 0.4 });
    if (near || k < 2) tube(m, F, (t) => o.stemR * (1 - 0.55 * t), { sides: near ? 5 : 3, rings: near ? 3 : 1, expo: 0.15, vary: rnd() });
  }
  if (near) m.element(0, 0, 1);
  if (o.core) core(m, C, R, shell, o.core, (o.ylo ?? -0.3) + 0.15, near ? 8 : 3, near ? 16 : 7, o.leafL);
  const nc = Math.round(o.clusters * (near ? 1 : o.farShare));
  const pts = domePoints(nc, o.ylo ?? -0.3, rnd, 0.7);
  const flowerAt = [];
  for (const d of pts) {
    const inner = near && !o.core && rnd() < (o.inner ?? 0.2);
    const depth = inner ? 0.5 + 0.3 * rnd() : o.core ? o.core * (0.99 + 0.04 * rnd()) : 0.86 + 0.16 * rnd();
    const P = add(C, [d[0] * R[0], d[1] * R[1], d[2] * R[2]], shell(d) * depth);
    if (o.core) {
      // over a core: a rosette of leaves from a point on its surface, lying out over it like scales, a few cm proud
      const nl = Math.max(1, Math.round((near ? o.perCluster : o.perClusterFar) * (0.75 + 0.5 * rnd())));
      const t1 = perp(d), t2 = cross(d, t1), a0 = rnd() * 6.283;
      const Ls = o.leafL * (near ? 1 : o.farLeaf), Ws = o.leafW * (near ? 1 : o.farLeaf);
      for (let k = 0; k < nl; k++) {
        const turn = a0 + k * (o.opposite ? Math.PI * 0.5 + 0.3 * rnd() : GOLD) + rnd() * 0.4;
        const tan = add(mul(t1, Math.cos(turn)), t2, Math.sin(turn));
        const base = add(add(P, tan, Ls * 0.15 * rnd()), d, -Ls * 0.1);
        const ld = norm(add(add(tan, d, (o.out ?? 0.5) * (0.6 + 0.8 * rnd())), Y, o.lift ?? 0.2));
        const L = Ls * (0.8 + 0.4 * rnd()), Wd = Ws * (0.8 + 0.35 * rnd());
        const ex = exposure(add(base, ld, L * 0.5), C, R), vary = rnd();
        const part = rnd() < o.dry ? PART.dry : PART.leaf;
        let v0;
        if (o.kite) v0 = kite(m, base, ld, d, L, Wd, { fold: o.fold, part, expo: ex, vary, droop: o.droop });
        else {
          const laz = Math.atan2(ld[2], ld[0]), lel = Math.asin(clamp(ld[1], -1, 1));
          const Fl = arc(base, laz, lel + 0.05, lel - o.droop * (0.5 + 0.8 * rnd()), L, { roll: (rnd() - 0.5) * 0.8, n: 6 });
          Fl.L = L;
          v0 = blade(m, Fl, o.shape(Wd), { segs: near ? Math.max(2, o.segs) : 2, fold: o.fold, part, expo: ex, vary, ripple: o.ripple ?? 0, seed: rnd() });
        }
        m.element(v0, L);
      }
      if (o.flower && rnd() < o.flowerP * (d[1] > -0.1 ? 1 : 0.3)) flowerAt.push({ F: line(add(P, d, -0.1), add(P, d, Ls * 0.25)), d, vary: rnd() });
      continue;
    }
    // the twig: from inside, out to the spray's end (a little up: sprays reach for the light)
    const tl = (o.twig ?? 0.22) * Math.min(W, H) * (0.7 + 0.6 * rnd());
    const from = add(add(P, d, -tl), Y, -tl * 0.25);
    const F = line(from, P);
    if (near && o.twigR) { const tv = tube(m, F, (t) => o.twigR * (1 - 0.5 * t), { sides: 3, rings: 1, expo: inner ? 0.2 : 0.45, vary: rnd(), cap: false }); m.element(tv, 0.2, 0.6); }
    const nl = Math.max(1, Math.round((near ? o.perCluster : o.perClusterFar) * (0.7 + 0.6 * rnd()) * (inner ? 0.6 : 1)));
    const Ls = o.leafL * (near ? 1 : o.farLeaf), Ws = o.leafW * (near ? 1 : o.farLeaf);
    // a tangent frame at the spray's end, the leaves turned round it
    const t1 = perp(d), t2 = cross(d, t1);
    for (let k = 0; k < nl; k++) {
      const u = nl === 1 ? 1 : (o.core ? 0.55 : 0.35) + (o.core ? 0.45 : 0.65) * (k / (nl - 1));       // along the twig, the last at its end
      const base = F(u).p;
      const turn = o.opposite ? (k % 2) * Math.PI + Math.floor(k / 2) * 1.57 + rnd() * 0.3 : k * GOLD + rnd() * 0.5;
      const spread = (o.spread ?? 0.9) * (1.15 - 0.6 * u);
      const ld = norm(add(add(add(d, t1, Math.cos(turn) * spread), t2, Math.sin(turn) * spread), Y, o.lift ?? 0.3));
      const L = Ls * (0.7 + 0.3 * u) * (0.85 + 0.3 * rnd()), Wd = Ws * (0.8 + 0.35 * rnd());
      const ex = exposure(add(base, ld, L * 0.5), C, R) * (inner ? 0.7 : 1), vary = rnd();
      const part = rnd() < o.dry ? PART.dry : o.part ?? PART.leaf;
      let v0;
      if (o.kite) {
        v0 = kite(m, base, ld, Y, L, Wd, { fold: o.fold, part, expo: ex, vary, droop: o.droop });
      } else {
        const pet = o.petiole * L, laz = Math.atan2(ld[2], ld[0]), lel = Math.asin(clamp(ld[1], -1, 1));
        const Fl = arc(base, laz, lel + 0.1, lel - o.droop * (0.6 + 0.8 * rnd()), L + pet, { roll: (rnd() - 0.5) * 0.8, n: 6 });
        Fl.L = L;
        const shape = o.shape(Wd), pw = pet / (L + pet);
        v0 = blade(m, Fl, (s2) => s2 < pw ? 0 : shape((s2 - pw) / (1 - pw)), { segs: near ? Math.max(2, o.segs) : 2, fold: o.fold, part, expo: ex, vary, ripple: o.ripple ?? 0, seed: rnd() });
      }
      m.element(v0, L);
    }
    if (o.flower && !inner && rnd() < o.flowerP * (d[1] > -0.1 ? 1 : 0.3)) flowerAt.push({ F, d, vary: rnd() });
  }
  for (const f of flowerAt) o.flower(m, f, near, rnd, C, R);
  return m;
}

/** a hibiscus flower: five broad petals in a shallow cup round a long staminal column, facing out */
function hibiscusFlower(m, { F, d, vary }, near, rnd, C, R) {
  const tip = F(1);
  const face = norm(add(d, Y, 0.6 + 0.3 * rnd()));
  const r = (near ? 0.065 : 0.1) * (0.85 + 0.3 * rnd());
  const c = add(tip.p, face, 0.02);
  const s1 = perp(face), s2 = cross(face, s1), v0 = m.verts;
  const np = near ? 5 : 3;
  for (let k = 0; k < np; k++) {
    const a = (k / np) * Math.PI * 2 + rnd() * 0.3, out = add(mul(s1, Math.cos(a)), s2, Math.sin(a));
    // (out and up the cup, then flaring flat at the rim)
    const Fp = (s) => {
      const p = add(add(c, out, r * s), face, r * 0.45 * Math.sin(Math.PI * 0.6 * s));
      const tan = norm(add(out, face, 0.45 * Math.PI * 0.6 * Math.cos(Math.PI * 0.6 * s)));
      const side = norm(cross(tan, out)), up = norm(cross(side, tan));
      return { p, tan, up: dot(up, face) < 0 ? mul(up, -1) : up, side };
    };
    Fp.L = r;
    blade(m, Fp, SHAPE.petal(r * 1.25), { segs: near ? 2 : 1, fold: -0.15, part: PART.petal, expo: 1, vary, ripple: near ? 0.25 : 0, seed: k });
  }
  if (near) {
    // the column, out of the middle, its tip dusted yellow-red
    const Fc = line(c, add(c, norm(add(face, d, 0.4)), r * 0.95));
    blade(m, Fc, (s) => (s > 0.75 ? 0.005 : 0.0025), { segs: 2, fold: 0, part: PART.eye, expo: 1, vary, flat: true });
  }
  m.element(v0, r * 3, 0.55);
}

/** a flower head: a low dome of florets (ixora), painted by the shader; or a spray of papery bracts (bougainvillea) */
function ixoraHead(m, { F, d, vary }, near, rnd) {
  const tip = F(1), face = norm(add(d, Y, 1.2)), r = (near ? 0.05 : 0.075) * (0.85 + 0.3 * rnd());
  const s1 = perp(face), s2 = cross(face, s1), v0 = m.verts;
  const c = add(tip.p, face, 0.01);
  const sides = near ? 7 : 4, rings = near ? 2 : 1;
  const ids = [];
  for (let k = 0; k <= rings; k++) {
    const t = k / rings, row = [];
    const lat = (1 - t) * 1.25;                                   // from the rim (wide, low) to the top
    for (let j = 0; j < sides; j++) {
      const a = (j / sides) * Math.PI * 2, o = add(mul(s1, Math.cos(a)), s2, Math.sin(a));
      const n = norm(add(mul(o, Math.sin(lat)), face, Math.cos(lat)));
      const p = add(add(c, o, r * Math.sin(lat)), face, r * 0.55 * Math.cos(lat));
      row.push(m.v(p, n, [1, vary, t, PART.head, (j / sides) * 2 - 1], c));
    }
    ids.push(row);
  }
  const top = m.v(add(c, face, r * 0.6), face, [1, vary, 1, PART.head, 0], c);
  for (let k = 0; k < rings; k++) for (let j = 0; j < sides; j++) m.quad(ids[k][j], ids[k][(j + 1) % sides], ids[k + 1][(j + 1) % sides], ids[k + 1][j]);
  for (let j = 0; j < sides; j++) m.tri(ids[rings][j], ids[rings][(j + 1) % sides], top);
  m.element(v0, r * 3, 0.5);
}

function bractSpray(m, { F, d, vary }, near, rnd) {
  const v0 = m.verts, n = near ? 3 + Math.floor(rnd() * 3) : 1;
  const tip = F(1).p, t1 = perp(d), t2 = cross(d, t1);
  for (let k = 0; k < n; k++) {
    const a = k * GOLD + rnd(), r = k ? 0.035 + 0.03 * rnd() : 0;
    const c = add(add(add(tip, t1, Math.cos(a) * r), t2, Math.sin(a) * r), d, 0.01 + 0.02 * rnd());
    const out = norm(add(d, Y, 0.5));
    // three bracts round a point, cupped, each a small heart-ish petal
    for (let b = 0; b < 3; b++) {
      const ba = (b / 3) * Math.PI * 2 + a, s1 = perp(out), s2 = cross(out, s1);
      const dir = norm(add(add(mul(s1, Math.cos(ba)), s2, Math.sin(ba)), out, 0.8));
      const L = (near ? 0.04 : 0.075) * (0.85 + 0.3 * rnd());
      kite(m, c, dir, out, L, L * 0.85, { at: 0.55, fold: 0.4, part: PART.petal, expo: 1, vary, droop: -0.2 });
    }
  }
  m.element(v0, 0.15, 0.55);
}

/** fronds from a crown at the ground (the sword fern): each an arching rachis with leaflets both sides */
function fern(o, detail) {
  const rnd = rng(o.seed), m = new Mesh(), near = detail > 0;
  const C = [0, o.H * 0.5, 0], R = [o.W * 0.5, o.H * 0.5, o.W * 0.5];
  const nf = Math.round(o.fronds * (near ? 1 : o.farShare));
  for (let f = 0; f < nf; f++) {
    const j = f / Math.max(1, nf - 1);
    const az = f * GOLD + (rnd() - 0.5) * 0.4;
    const el0 = 1.35 - 0.75 * j + (rnd() - 0.5) * 0.15, el1 = el0 - 0.9 - 0.9 * j * (0.7 + 0.6 * rnd());
    const L = o.L * (0.7 + 0.3 * Math.sin(Math.PI * (0.3 + 0.7 * j))) * (0.85 + 0.3 * rnd());
    const F = arc([Math.cos(az) * 0.03, 0.02, Math.sin(az) * 0.03], az, el0, el1, L, { roll: (rnd() - 0.5) * 0.5, swing: (rnd() - 0.5) * 0.3, n: 14 });
    F.L = L;
    const vary = rnd(), dryFrond = j > 0.85 && rnd() < 0.35;
    if (near) {
      const v0 = blade(m, F, (s) => 0.004 * (1 - 0.7 * s), { segs: 6, fold: 0, part: PART.stem, expo: 0.6, vary, flat: true });
      m.element(v0, L, 0.8);
      const pairs = Math.round(o.pairs * (L / o.L));
      for (let k = 0; k < pairs; k++) {
        const s = 0.14 + 0.85 * ((k + 0.5) / pairs), fr = F(s);
        const pl = o.pinna * Math.pow(Math.sin(Math.PI * clamp(0.12 + 0.88 * s, 0, 1)), 0.6) * (1 - 0.35 * s) * (0.9 + 0.2 * rnd());
        for (const sg of [1, -1]) {
          // out to the side and a little forward, drooping from the rachis, alternate a little along it
          const fr2 = F(s + sg * 0.008);
          const dir = norm(add(add(mul(fr2.side, sg), fr2.tan, 0.55), fr2.up, -0.18));
          const Fp = line(fr2.p, add(add(fr2.p, dir, pl), fr2.up, -pl * 0.18), fr2.up);
          Fp.L = pl;
          const ex = exposure(Fp(0.5).p, C, R) * (0.75 + 0.25 * fr.up[1]);
          const pv = blade(m, Fp, SHAPE.lance(pl * 0.44), { segs: 1, fold: 0.25, part: dryFrond || rnd() < o.dry ? PART.dry : PART.leaflet, expo: ex, vary: vary * 0.6 + 0.4 * rnd() });
          m.element(pv, pl);
        }
      }
    } else {
      // far: each frond one blade with a toothed edge's width (the leaflets' reach)
      const ex = exposure(F(0.5).p, C, R);
      const v0 = blade(m, F, (s) => s > 0.97 ? 0 : o.pinna * 0.85 * Math.pow(Math.sin(Math.PI * clamp(0.1 + 0.9 * s, 0, 1)), 0.6), { segs: 4, fold: -0.3, part: PART.leaflet, expo: ex, vary });
      m.element(v0, L);
    }
  }
  return m;
}

/** blades from a tight base (guinea grass, the snake plant) */
function tussock(o, detail) {
  const rnd = rng(o.seed), m = new Mesh(), near = detail > 0;
  const C = [0, o.H * 0.5, 0], R = [o.W * 0.5, o.H * 0.5, o.W * 0.5];
  const n = Math.round(o.blades * (near ? 1 : o.farShare));
  for (let i = 0; i < n; i++) {
    const j = rnd(), az = i * GOLD + (rnd() - 0.5) * 0.5, r0 = o.base * Math.sqrt(rnd());
    const el0 = o.el0 - o.spread * j, el1 = el0 - o.droop * (0.4 + 0.8 * j) * (0.7 + 0.6 * rnd());
    const L = o.L * (0.55 + 0.45 * rnd()) * (near ? 1 : 1.05);
    const F = arc([Math.cos(az) * r0, 0, Math.sin(az) * r0], az, el0, el1, L, { roll: o.twist * (rnd() - 0.5), swing: (rnd() - 0.5) * 0.4, n: 10 });
    F.L = L;
    const ex = exposure(F(0.7).p, C, R), vary = rnd();
    const dry = rnd() < o.dry;
    const v0 = blade(m, F, SHAPE.sword(o.Wd * (0.75 + 0.5 * rnd()) * (near ? 1 : 1.6), o.tip), {
      segs: near ? o.segs : 2, fold: o.fold, part: dry ? PART.dry : o.part, expo: ex, vary, flat: o.flatBlades,
    });
    m.element(v0, L);
  }
  // seed heads: thin stalks above the blades, a loose tan plume at the top
  if (o.plumes && near) {
    for (let k = 0; k < o.plumes; k++) {
      const az = k * GOLD + rnd(), F = arc([0, 0, 0], az, 1.42, 1.15, o.H * (1.05 + 0.25 * rnd()), { n: 6 });
      F.L = o.H;
      const v0 = blade(m, F, (s) => 0.0025, { segs: 3, fold: 0, part: PART.stem, expo: 0.9, vary: 0.95, flat: true });
      const top = F(1);
      for (let b = 0; b < 6; b++) {
        const s = 0.72 + b * 0.05, fr = F(s), dir = norm(add(add(mul(fr.side, Math.cos(b * 2.4)), fr.up, Math.sin(b * 2.4)), Y, -0.6));
        const Fb = line(fr.p, add(fr.p, dir, 0.12), fr.up);
        Fb.L = 0.12;
        blade(m, Fb, (s2) => 0.004 * (1 - s2), { segs: 1, fold: 0, part: PART.dry, expo: 1, vary: 0.9, flat: true });
      }
      void top;
      m.element(v0, 0.3, 0.2);
    }
  }
  return m;
}

/** the plantain: a pseudostem of leaf sheaths, big paddle leaves torn into strips along their veins, a dry one hanging */
function plantain(o, detail) {
  const rnd = rng(o.seed), m = new Mesh(), near = detail > 0;
  const H = o.stemH, C = [0, H + 0.6, 0], R = [1.6, 1.3, 1.6];
  const stem = line([0, -0.1, 0], [0.04, H, 0.02]);
  tube(m, stem, (s) => 0.1 * (1 - 0.38 * s), { sides: near ? 9 : 5, rings: near ? 5 : 1, expo: 0.35, vary: 0.3 });
  // a sucker beside it: a young plant, a few upright leaves
  const suck = [0.32, 0, 0.18];
  if (near) tube(m, line(suck, add(suck, [0.02, 0.55, 0.01])), (s) => 0.045 * (1 - 0.4 * s), { sides: 6, rings: 2, expo: 0.4, vary: 0.6 });
  m.element(0, 0, 1);
  const leaves = [];
  const nl = near ? o.leaves : Math.max(4, Math.round(o.leaves * 0.6));
  for (let i = 0; i < nl; i++) leaves.push({ base: add(stem(1).p, Y, -0.05 - 0.04 * i), j: i / (nl - 1), L: o.leafL * (0.75 + 0.35 * rnd()), az: i * GOLD + rnd() * 0.3 });
  if (near) for (let i = 0; i < 2; i++) leaves.push({ base: add(suck, Y, 0.5), j: 0.1, L: 0.7 + 0.3 * rnd(), az: 0.6 + i * 2.2, young: true });
  for (const lf of leaves) {
    const { j, L } = lf, dead = !lf.young && j > 0.85;
    const el0 = lf.young ? 1.25 : dead ? -0.9 : 1.15 - 0.85 * j, el1 = lf.young ? 0.9 : dead ? -1.45 : el0 - 0.55 - 0.7 * j;
    // the petiole and the midrib: one curve, the blade from a fifth of the way
    const tot = L * 1.28, F = arc(lf.base, lf.az, el0, el1, tot, { roll: (rnd() - 0.5) * 0.3, n: 16 });
    F.L = tot;
    const vary = rnd(), pet = 0.22;
    const v0 = blade(m, F, (s) => (s < pet ? 0.025 : 0.018) * (1 - 0.6 * s), { segs: near ? 6 : 3, fold: 0, part: PART.stem, expo: 0.7, vary, flat: true });
    m.element(v0, tot, 0.9);
    // each side: pieces between tears, each from the midrib out to the edge in two steps (the half-blade hangs from
    // the midrib, more towards its edge); a torn piece hangs a little apart from its neighbours, so the tears open
    // towards the edge as a real leaf's do
    const hw = o.leafW * 0.5 * (lf.young ? 0.55 : dead ? 0.4 : 1) * (L / o.leafL);
    for (const sg of [1, -1]) {
      const cuts = near ? (lf.young ? 1 : 2 + Math.floor(rnd() * 3 + j * 3)) : 1;
      const pos = [pet];
      for (let c = 1; c < cuts; c++) pos.push(pet + (1 - pet) * (c / cuts + (rnd() - 0.5) * 0.5 / cuts));
      pos.push(0.995);
      const hang0 = lf.young ? 0.05 : dead ? 1.25 : 0.22 + 0.3 * j;
      for (let c = 0; c + 1 < pos.length; c++) {
        const sa = pos[c], sb = pos[c + 1], hang = hang0 + (rnd() - 0.5) * (dead ? 0.3 : 0.14);
        const segs = near ? Math.max(2, Math.round((sb - sa) * 12)) : 2;
        const pv = m.verts, part = dead ? PART.dry : PART.leaf;
        let prev = null;
        for (let k = 0; k <= segs; k++) {
          const s = sa + (sb - sa) * (k / segs), fr = F(s);
          const u = (s - pet) / (1 - pet), w = hw * Math.pow(Math.sin(Math.PI * clamp(0.03 + 0.94 * u, 0, 1)), 0.32) * (u > 0.985 ? 0.25 : 1);
          const h1 = hang * 0.55, h2 = hang * 1.25;
          const o1 = add(mul(fr.side, sg * Math.cos(h1)), fr.up, -Math.sin(h1)), o2 = add(mul(fr.side, sg * Math.cos(h2)), fr.up, -Math.sin(h2));
          const midp = add(fr.p, fr.side, sg * 0.01), p1 = add(midp, o1, w * 0.5), p2 = add(add(p1, o2, w * 0.5), fr.tan, w * 0.06);
          const n1 = norm(add(fr.up, fr.side, sg * Math.sin(h1))), n2 = norm(add(fr.up, fr.side, sg * Math.sin(h2)));
          const ex = exposure(p2, C, R);
          const a0 = m.v(midp, fr.up, [ex * 0.9, vary, u, part, 0], midp), a1 = m.v(p1, n1, [ex, vary, u, part, sg * 0.5], midp), a2 = m.v(p2, n2, [ex, vary, u, part, sg], midp);
          if (prev) { m.quad(prev[0], prev[1], a1, a0); m.quad(prev[1], prev[2], a2, a1); }
          prev = [a0, a1, a2];
        }
        m.element(pv, (sb - sa) * L);
      }
    }
  }
  return m;
}

/** cassava: thin knobbly stems, long red petioles at their tops, palmate leaves of narrow lobes */
function cassava(o, detail) {
  const rnd = rng(o.seed), m = new Mesh(), near = detail > 0;
  const C = [0, o.H * 0.7, 0], R = [o.W * 0.5, o.H * 0.35, o.W * 0.5];
  const tops = [];
  for (let k = 0; k < o.stems; k++) {
    const a = k * GOLD + rnd(), lean = 0.05 + 0.18 * rnd();
    const h = o.H * (0.7 + 0.25 * rnd());
    const F = arc([Math.cos(a) * 0.05, 0, Math.sin(a) * 0.05], a, Math.PI / 2 - lean, Math.PI / 2 - lean * 2.2, h, { n: 6, swing: (rnd() - 0.5) * 0.6 });
    tube(m, F, (s) => 0.011 * (1 - 0.45 * s), { sides: near ? 5 : 3, rings: near ? 5 : 1, expo: 0.3, vary: rnd() * 0.8 });
    tops.push(F);
  }
  m.element(0, 0, 1);
  const nl = Math.round(o.leaves * (near ? 1 : o.farShare));
  for (let i = 0; i < nl; i++) {
    const F = tops[i % tops.length], s = 0.5 + 0.5 * Math.pow(rnd(), 0.6), fr = F(s);
    const az = i * GOLD + rnd(), j = 1 - s;
    const pl = o.petiole * (0.7 + 0.5 * rnd());
    const Fp = arc(fr.p, az, 0.6 - 0.9 * j + (rnd() - 0.5) * 0.3, -0.1 - 0.5 * j, pl, { n: 5 });
    Fp.L = pl;
    const vary = rnd(), v0 = m.verts;
    if (near) blade(m, Fp, () => 0.0018, { segs: 2, fold: 0, part: PART.stem, expo: 0.8, vary: 0.85 + 0.15 * vary, flat: true });
    // the lobes fan out from the petiole's end, held a little up from its run
    const end = Fp(1), lobes = near ? o.lobes : 3;
    const ld = norm(add(end.tan, Y, 0.35)), s1 = perp(ld);
    for (let l = 0; l < lobes; l++) {
      const t = lobes === 1 ? 0 : (l / (lobes - 1)) * 2 - 1, fan = t * 1.25;
      const dir = norm(add(add(mul(ld, Math.cos(fan)), s1, Math.sin(fan)), Y, -0.25 - 0.3 * Math.abs(t)));
      const L = o.lobeL * (1 - 0.35 * t * t) * (near ? 1 : 1.3) * (0.85 + 0.3 * rnd());
      const Fl = arc(end.p, Math.atan2(dir[2], dir[0]), Math.asin(clamp(dir[1], -1, 1)), Math.asin(clamp(dir[1], -1, 1)) - 0.5, L, { n: 6 });
      Fl.L = L;
      const ex = exposure(Fl(0.5).p, C, R);
      blade(m, Fl, SHAPE.lance(o.lobeW * (near ? 1 : 1.8)), { segs: 2, fold: 0.25, part: rnd() < o.dry ? PART.dry : PART.leaflet, expo: ex, vary });
    }
    m.element(v0, pl);
  }
  return m;
}

/** cocoyam: huge heart leaves on long petioles from the ground, tips down, a little cupped */
function cocoyam(o, detail) {
  const rnd = rng(o.seed), m = new Mesh(), near = detail > 0;
  const C = [0, o.H * 0.6, 0], R = [o.W * 0.5, o.H * 0.45, o.W * 0.5];
  const n = near ? o.leaves : Math.max(4, Math.round(o.leaves * 0.7));
  for (let i = 0; i < n; i++) {
    const j = i / (n - 1), az = i * GOLD + rnd() * 0.4;
    const pl = o.petiole * (0.65 + 0.45 * (1 - j)) * (0.9 + 0.2 * rnd());
    const Fp = arc([Math.cos(az) * 0.04, 0, Math.sin(az) * 0.04], az, 1.35 - 0.55 * j, 0.95 - 0.6 * j, pl, { n: 8 });
    Fp.L = pl;
    const vary = rnd(), v0 = m.verts;
    tube(m, Fp, (s) => 0.016 * (1 - 0.45 * s), { sides: near ? 5 : 3, rings: near ? 3 : 1, expo: 0.45, vary, cap: false });
    // the blade hangs from the petiole's end: its midrib out and down, its face tilted to the light
    const end = Fp(1), L = o.leafL * (0.75 + 0.35 * (1 - j)) * (0.9 + 0.2 * rnd());
    const F = arc(end.p, az + (rnd() - 0.5) * 0.4, -0.25 - 0.35 * j, -0.85 - 0.4 * j, L, { roll: (rnd() - 0.5) * 0.3, n: 10 });
    F.L = L;
    const ex = exposure(F(0.4).p, C, R);
    blade(m, F, SHAPE.heart(L * 0.82), { segs: near ? 6 : 3, s0: -0.3, fold: -0.22, part: PART.leaf, expo: ex, vary, notch: true, ripple: near ? 0.06 : 0, seed: rnd() });
    m.element(v0, L, 0.3);
  }
  return m;
}

// ---------------------------------------------------------------------------------------------- the sixteen
/**
 * The kinds, in the order of src/veg/shrubs.ts SHRUB_KINDS (the 4-bit kind of a placement). `H`: about how tall it
 * stands at scale 1 (the selector's plant height is taken from the model itself).
 */
export const KINDS = [
  { name: 'ti-red', make: (d) => caneRosette({ seed: 11, H: 1.7, canes: 4, caneR: 0.014, leaves: 18, leafL: 0.46, leafW: 0.1, petiole: 0.14, spread: 1.55, droop: 1.0, tuftDrop: 0.2, fold: 0.22, segs: 5, dry: 0.5, farShare: 0.2, branch: 0.3 }, d) },
  { name: 'ti-pink', make: (d) => caneRosette({ seed: 12, H: 1.5, canes: 5, caneR: 0.012, leaves: 13, leafL: 0.34, leafW: 0.072, petiole: 0.12, spread: 1.4, droop: 0.9, tuftDrop: 0.16, fold: 0.26, segs: 4, dry: 0.4, farShare: 0.2, branch: 0.85 }, d) },
  { name: 'dracaena', make: (d) => caneRosette({ seed: 13, H: 1.6, canes: 4, caneR: 0.015, leaves: 18, leafL: 0.42, leafW: 0.075, petiole: 0.02, spread: 1.7, droop: 1.25, tuftDrop: 0.28, fold: 0.3, segs: 5, dry: 0.3, farShare: 0.2, branch: 0.4 }, d) },
  { name: 'fern', make: (d) => fern({ seed: 21, H: 0.75, W: 1.4, fronds: 16, L: 0.85, pairs: 24, pinna: 0.08, dry: 0.04, farShare: 0.45}, d) },
  { name: 'hibiscus', make: (d) => mound({ cy: 0.5, ylo: -0.5, out: 0.45, core: 0.9, twig: 0.14, seed: 31, H: 1.55, W: 1.5, stems: 4, stemR: 0.013, twigR: 0.004, clusters: 72, perCluster: 6, perClusterFar: 2, leafL: 0.12, leafW: 0.095, petiole: 0.25, droop: 0.3, fold: 0.18, segs: 2, shape: (w) => SHAPE.oval(w, 0.4), ripple: 0.12, dry: 0.02, farShare: 0.17, farLeaf: 2.2, inner: 0.2, spread: 0.9, lift: 0.35, flower: hibiscusFlower, flowerP: 0.24}, d) },
  { name: 'bougainvillea', make: (d) => mound({ cy: 0.5, out: 0.5, core: 0.9, twig: 0.16, seed: 32, H: 1.7, W: 1.9, stems: 4, stemR: 0.02, twigR: 0.003, clusters: 90, perCluster: 6, perClusterFar: 2, kite: true, leafL: 0.075, leafW: 0.05, droop: 0.3, fold: 0.2, dry: 0.02, farShare: 0.17, farLeaf: 2.4, ylo: -0.55, lumpy: 1.4, spread: 1.0, flower: bractSpray, flowerP: 0.6}, d) },
  { name: 'croton', make: (d) => mound({ out: 0.9, core: 0.82, seed: 33, H: 1.2, W: 1.0, stems: 4, stemR: 0.010, twigR: 0.006, clusters: 42, perCluster: 6, perClusterFar: 2, leafL: 0.2, leafW: 0.075, petiole: 0.12, droop: 0.35, fold: 0.22, segs: 3, shape: (w) => SHAPE.oval(w, 0.42), dry: 0.01, farShare: 0.17, farLeaf: 1.6, ylo: -0.2, spread: 1.0, lift: 0.5, twig: 0.3, inner: 0.1 }, d) },
  { name: 'ixora', make: (d) => mound({ cy: 0.5, out: 0.35, core: 0.92, twig: 0.12, seed: 34, H: 1.0, W: 1.15, stems: 5, stemR: 0.009, twigR: 0.003, clusters: 92, perCluster: 6, perClusterFar: 2, kite: true, opposite: true, leafL: 0.085, leafW: 0.035, droop: 0.15, fold: 0.25, dry: 0.015, farShare: 0.17, farLeaf: 2.4, ylo: -0.55, spread: 0.8, flower: ixoraHead, flowerP: 0.3 }, d) },
  { name: 'roundleaf', make: (d) => mound({ seed: 35, H: 1.75, W: 1.4, stems: 5, open: true, stemR: 0.012, twigR: 0.006, clusters: 52, perCluster: 9, perClusterFar: 3, leafL: 0.1, leafW: 0.075, petiole: 0.12, droop: 0.25, fold: 0.15, segs: 2, shape: (w) => SHAPE.obovate(w), dry: 0.0, farShare: 0.17, farLeaf: 2.0, ylo: -0.1, spread: 1.1, lift: 0.5, twig: 0.35, inner: 0.1, lumpy: 1.6 }, d) },
  { name: 'duranta', make: (d) => mound({ cy: 0.5, out: 0.45, core: 0.92, twig: 0.12, seed: 36, H: 1.2, W: 1.3, stems: 5, stemR: 0.009, twigR: 0, clusters: 120, perCluster: 6, perClusterFar: 2, kite: true, leafL: 0.05, leafW: 0.028, droop: 0.3, fold: 0.2, dry: 0.0, farShare: 0.17, farLeaf: 3.0, ylo: -0.6, spread: 1.0, inner: 0.25 }, d) },
  { name: 'copperleaf', make: (d) => mound({ out: 0.6, core: 0.85, seed: 37, H: 1.55, W: 1.15, stems: 4, stemR: 0.010, twigR: 0.005, clusters: 44, perCluster: 5, perClusterFar: 2, leafL: 0.15, leafW: 0.105, petiole: 0.2, droop: 0.4, fold: 0.12, segs: 3, shape: (w) => SHAPE.oval(w, 0.38), ripple: 0.18, dry: 0.0, farShare: 0.17, farLeaf: 1.7, ylo: -0.3, spread: 1.0, lift: 0.35, twig: 0.3 }, d) },
  { name: 'plantain', make: (d) => plantain({ seed: 41, stemH: 1.9, leaves: 8, leafL: 1.75, leafW: 0.52 }, d) },
  { name: 'cassava', make: (d) => cassava({ seed: 42, H: 1.8, W: 1.3, stems: 4, leaves: 36, petiole: 0.22, lobes: 7, lobeL: 0.2, lobeW: 0.05, dry: 0.04, farShare: 0.3}, d) },
  { name: 'cocoyam', make: (d) => cocoyam({ seed: 43, H: 1.25, W: 1.4, leaves: 8, petiole: 0.85, leafL: 0.55 }, d) },
  { name: 'snake', make: (d) => tussock({ seed: 51, H: 0.8, W: 0.5, blades: 14, base: 0.12, L: 0.8, Wd: 0.065, el0: 1.48, spread: 0.32, droop: 0.12, twist: 1.6, fold: 0.55, segs: 4, tip: 0.12, dry: 0.0, part: PART.leaf, farShare: 0.6 }, d) },
  { name: 'guinea-grass', make: (d) => tussock({ seed: 52, H: 1.4, W: 1.6, blades: 80, base: 0.14, L: 1.2, Wd: 0.018, el0: 1.42, spread: 0.7, droop: 1.3, twist: 0.8, fold: 0.1, segs: 4, tip: 0.35, dry: 0.12, part: PART.blade, flatBlades: true, plumes: 6, farShare: 0.22}, d) },
];

/** both models of every kind, ranked; and each kind's measures (height, crown as an ellipsoid) from its near model */
export function makeShrubs() {
  return KINDS.map((k) => {
    const near = k.make(1), far = k.make(0);
    near.rank(); far.rank();
    const b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity], P = near.P;
    for (let i = 0; i < P.length / 3; i++) for (let a = 0; a < 3; a++) { b[a] = Math.min(b[a], P[i * 3 + a]); b[3 + a] = Math.max(b[3 + a], P[i * 3 + a]); }
    const r3 = (v) => Math.round(v * 1000) / 1000;
    return {
      name: k.name, near, far, height: r3(b[4]),
      crown: { centre: [r3((b[0] + b[3]) / 2), r3((b[1] + Math.max(0, b[4])) / 2), r3((b[2] + b[5]) / 2)], radii: [r3((b[3] - b[0]) / 2), r3((b[4] - Math.max(0, b[1])) / 2), r3((b[5] - b[2]) / 2)] },
    };
  });
}

// ---------------------------------------------------------------------------------------------- packed
/** the sections of public/veg/shrubs.bin: per kind `<name>_near_*` and `<name>_far_*` (pos with the rank in w, nrm,
 *  card, leaf, idx), and the kinds' list in the header */
export function shrubSections(list, unit = 1024) {
  const sec = {}, i16 = (v) => Math.max(-32767, Math.min(32767, Math.round(v)));
  const put = (key, m) => {
    const n = m.verts;
    if (n > 65535) throw new Error(`${key}: ${n} vertices, over 16-bit indices`);
    const A = new Int16Array(n * 4), B = new Int8Array(n * 4), Cd = new Int16Array(n * 4);
    for (let i = 0; i < n; i++) {
      for (let k = 0; k < 3; k++) {
        A[i * 4 + k] = i16(m.P[i * 3 + k] * unit);
        B[i * 4 + k] = Math.max(-127, Math.min(127, Math.round(m.N[i * 3 + k] * 127)));
        Cd[i * 4 + k] = i16(m.C[i * 3 + k] * unit);
      }
      A[i * 4 + 3] = m.R[i];
    }
    sec[`${key}_pos`] = A; sec[`${key}_nrm`] = B; sec[`${key}_card`] = Cd;
    sec[`${key}_leaf`] = Uint8Array.from(m.L);
    sec[`${key}_idx`] = Uint16Array.from(m.I);
    return { verts: n, tris: m.tris };
  };
  const kinds = list.map((k) => ({ name: k.name, height: k.height, crown: k.crown, parts: { near: put(`${k.name}_near`, k.near), far: put(`${k.name}_far`, k.far) } }));
  return { sec, kinds, unit };
}

export function shrubInfoTs(kinds) {
  return `// Generated by tools/veg/shrubs.mjs: each shrub kind's height and its crown as an ellipsoid (metres at scale 1), and
// its two models' triangles, in the order of SHRUB_KINDS (src/veg/shrubs.ts). Do not edit by hand.
export const SHRUB_MODEL_INFO: readonly { name: string; height: number; centre: readonly [number, number, number]; radii: readonly [number, number, number]; nearTris: number; farTris: number }[] = [
${kinds.map((k) => `  { name: '${k.name}', height: ${k.height}, centre: [${k.crown.centre.join(', ')}], radii: [${k.crown.radii.join(', ')}], nearTris: ${k.parts.near.tris}, farTris: ${k.parts.far.tris} },`).join('\n')}
];
`;
}

// ---------------------------------------------------------------------------------------------- the file
if (import.meta.url === `file://${process.argv[1]}`) {
  const { writeFileSync } = await import('node:fs');
  const { join } = await import('node:path');
  const { gzipSync } = await import('node:zlib');
  const ROOT = new URL('../..', import.meta.url).pathname;
  const { sec, kinds, unit } = shrubSections(makeShrubs());
  const DT = new Map([[Uint8Array, 'u8'], [Int8Array, 'i8'], [Uint16Array, 'u16'], [Int16Array, 'i16'], [Uint32Array, 'u32'], [Float32Array, 'f32']]);
  // (the container as tools/veg/bake.mjs writes it)
  const table = {}, blobs = [];
  let off = 0;
  for (const [name, a] of Object.entries(sec)) {
    const b = Buffer.from(a.buffer, a.byteOffset, a.byteLength), pad = (8 - (b.length % 8)) % 8;
    table[name] = { offset: off, length: b.length, dtype: DT.get(a.constructor), count: a.length };
    blobs.push(b, Buffer.alloc(pad));
    off += b.length + pad;
  }
  const header = Buffer.from(JSON.stringify({ kind: 'shrubs', version: 1, unit, source: 'tools/veg/shrubs.mjs (original models)', kinds, sections: table }));
  const hpad = (8 - ((8 + header.length) % 8)) % 8, len = Buffer.alloc(4);
  len.writeUInt32LE(header.length);
  const out = Buffer.concat([Buffer.from('ACR1'), len, header, Buffer.alloc(hpad, 0x20), ...blobs]);
  const gz = gzipSync(out, { level: 9 });
  writeFileSync(join(ROOT, 'public/veg/shrubs.bin'), gz);
  writeFileSync(join(ROOT, 'src/veg/shrubs.gen.ts'), shrubInfoTs(kinds));
  for (const k of kinds) console.log(`  ${k.name.padEnd(14)} near ${String(k.parts.near.tris).padStart(5)} tris ${String(k.parts.near.verts).padStart(5)} verts | far ${String(k.parts.far.tris).padStart(4)} tris | ${k.height} m tall, ${(k.crown.radii[0] * 2).toFixed(2)} m across`);
  console.log(`shrubs.bin ${(gz.length / 1024).toFixed(0)} kB (${(out.length / 1024).toFixed(0)} kB raw)`);
}
