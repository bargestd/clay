// The thirty shrub kinds (4 Nov 2026, Kobina: "remake the shrubs ... if < 30, make 30 of them. high quality and
// beautiful. then we can still lower quality ones"): original models grown here by the plant's own habit, every leaf,
// frond, spray and flower a piece of geometry textured from the painted atlas (tools/veg/shrubtex.ts, its layers by name
// in tools/veg/shrubtex.json), drawn by src/render/shrubs.ts.
//   canes   (ti plants, dracaenas): canes topped by spiralled tufts of strap leaves, the old ones drooping
//   rosette (snake plant, agave, ferns, grasses, cocoyam, caladium, sago): leaves from a crown at the ground
//   stems   (canna, heliconia, elephant grass, plantain): upright stalks with leaves along or at the top
//   palm    (areca): a clump of ringed canes with arching fronds
//   bush    (hibiscus, bougainvillea, ixora, croton, duranta ...): a branched frame whose outer twigs carry painted
//           sprays of small leaves (and their flowers), the inner ones in shade; croton's big leaves one by one
// Each kind has a near model (every leaf; the game shows the share its height on screen calls for, by rank) and a far
// one (a few large pieces, no twigs) made by the same code with `d` = 0.
//   node tools/veg/shrubs.mjs     -> public/veg/shrubs.bin, src/veg/shrubs.gen.ts
//   node tools/veg/shrubs.mjs --stage   -> public/veg/next/shrubs.bin only (for tools/veg/shrubview.html ?next=1; the game
//                                          keeps what it has)
// Per vertex: position (rank in w), normal (how much it is lit as a volume in w), the leaf's attach point, exposure /
// variation / how far along / atlas layer, and the atlas coordinates.
import { readFileSync } from 'node:fs';

const ROOT = new URL('../..', import.meta.url).pathname;
const TEX = JSON.parse(readFileSync(ROOT + 'tools/veg/shrubtex.json', 'utf8'));
const LAYER = Object.fromEntries(TEX.layers.map((n, i) => [n, i]));
const tile = (n) => { if (LAYER[n] === undefined) throw new Error(`no atlas layer ${n}`); return LAYER[n]; };

// ---------------------------------------------------------------------------------------------- vectors, chance
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const madd = (a, b, k) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len3 = (a) => Math.hypot(a[0], a[1], a[2]);
const norm = (a) => { const l = len3(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const Y = [0, 1, 0], DOWN = [0, -1, 0];
const GOLD = 2.399963229728653;
/** v turned by `ang` round the unit axis `k` (Rodrigues) */
const turn = (v, k, ang) => { const c = Math.cos(ang), s = Math.sin(ang); return add(add(mul(v, c), mul(cross(k, v), s)), mul(k, dot(k, v) * (1 - c))); };
/** a direction from azimuth and elevation */
const dirOf = (az, el) => [Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el)];
const perp = (d) => norm(Math.abs(d[1]) < 0.97 ? cross(Y, d) : cross([1, 0, 0], d));
function rng(seed) {
  let s = seed >>> 0;
  const f = () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  return { f, r: (a, b) => a + (b - a) * f(), i: (n) => Math.floor(f() * n), pick: (a) => a[Math.floor(f() * a.length)], sgn: () => (f() < 0.5 ? -1 : 1) };
}

/** half-width profiles (as the painter's SHAPE, src tools/veg/shrubtex.ts): the strip follows the outline so little of
 *  it is cut away; `full` for sprays, fronds and flowers, which fill their tiles */
const PROFILE = {
  full: () => 1,
  lance: (t) => Math.pow(Math.sin(Math.PI * Math.pow(t, 0.8)), 0.85),
  ovate: (t) => Math.pow(Math.sin(Math.PI * Math.pow(t, 0.62)), 0.9),
  elliptic: (t) => Math.pow(Math.sin(Math.PI * t), 0.7),
  strap: (t) => Math.min(1, t * 9) * (t < 0.62 ? 1 : Math.pow(Math.cos((t - 0.62) / 0.38 * Math.PI / 2), 0.7)),
  sword: (t) => Math.min(1, 0.55 + t * 3) * Math.pow(1 - t, 0.55),
  blade: (t) => Math.min(1, 0.6 + t * 4) * Math.pow(1 - t, 0.7),
  paddle: (t) => Math.min(1, t * 6) * Math.pow(Math.sin(Math.PI * (0.08 + 0.92 * t)), 0.25),
};

// ---------------------------------------------------------------------------------------------- the mesh
class Mesh {
  constructor() { this.P = []; this.N = []; this.C = []; this.L = []; this.UV = []; this.R = []; this.W = []; this.I = []; this.el = []; }
  get verts() { return this.P.length / 3; }
  get tris() { return this.I.length / 3; }
  /** begin an element (a leaf, a spray, a flower: it fades out as one by its rank); `w` how much it matters */
  begin(w) { this.cur = { v0: this.verts, w }; }
  end() { if (this.cur) { this.cur.v1 = this.verts; this.el.push(this.cur); this.cur = null; } }
  /** a vertex: place, normal, attach point, exposure 0..1, variation 0..1, along 0..1, layer, u, v, volume 0..1 */
  v(p, n, card, ex, vary, along, layer, u, v, vol) {
    this.P.push(...p); this.N.push(...norm(n)); this.C.push(...card);
    this.L.push(Math.round(clamp(ex, 0, 1) * 255), Math.round(clamp(vary, 0, 1) * 255), Math.round(clamp(along, 0, 1) * 255), layer);
    this.UV.push(Math.round(clamp(u, 0, 1) * 65535), Math.round(clamp(v, 0, 15.99) * 4096));
    this.W.push(Math.round(clamp(vol, 0, 1) * 127));
    this.R.push(this.cur ? 0 : -1);
    return this.verts - 1;
  }
  tri(a, b, c) { this.I.push(a, b, c); }
  /** ranks: the elements that matter most (big, outside) first, spread by a golden-ratio jitter so any share kept is
   *  spread over the plant; stems keep -1 (never shrunk) */
  rank(rnd) {
    const order = this.el.map((e, i) => ({ e, k: e.w * (0.75 + 0.5 * ((i * 0.6180339887) % 1)) + rnd.f() * 0.05 })).sort((a, b) => b.k - a.k);
    order.forEach(({ e }, i) => { const r = Math.round((i / Math.max(1, order.length)) * 32767); for (let v = e.v0; v < e.v1; v++) this.R[v] = r; });
  }
}

/**
 * A leaf, frond, blade, spray card or petal as a bent strip: from `at` along `dir`, `side` across (both unit), `len`
 * long and `wid` wide (the tile's full width), drooping by `bend` radians over its length (more towards the tip),
 * arching by `arch` the other way first, folded up along its midrib by `fold`, twisting by `twist`. The atlas tile is laid
 * from its foot (v0) to its top (v1), across the profile's width. `vol`: lit as part of the plant's volume (sprays) or as
 * a leaf of its own (0).
 */
function strip(m, o) {
  // (a photographed leaf, `photo`: its own outline, and over two layers where it has two, tools/veg/shrubphoto.py)
  const ph = o.photo ? TEX.photo[o.photo] : null, two = ph?.halves, nA = Math.max(two ? 2 : 1, o.nA ?? 4), hw0 = o.wid / 2;
  const prof = ph ? (t) => { const x = t * 16, i = Math.min(15, Math.floor(x)); return Math.min(1, Math.max(ph.prof[i], ph.prof[i + 1]) + 0.02); } : PROFILE[o.prof ?? 'full'];
  const cols = o.nC ?? (o.fold ? 3 : 2);
  let p = o.at, d = norm(o.dir), s = norm(sub(o.side, mul(d, dot(o.side, d))));
  const rows = [];
  const seg = o.len / nA;
  for (let i = 0; i <= nA; i++) {
    const t = i / nA, n = norm(cross(s, d));
    const f = ph ? Math.max(0.1, prof(t)) : o.prof && o.prof !== 'full' ? Math.max(0.12, prof(Math.min(0.995, Math.max(0.005, t)))) * 1.06 : 1;
    rows.push({ p, d, s, n, t, f });
    if (i === nA) break;
    p = madd(p, d, seg);
    // droop: towards the ground the further out; arch: up at first (a leaf's stiff base)
    const ax = norm(cross(d, DOWN));
    if (len3(cross(d, DOWN)) > 1e-4) d = norm(turn(d, ax, ((o.bend ?? 0) * (0.35 + 1.3 * t) - (o.arch ?? 0) * (1.6 - 2 * t)) / nA));
    if (o.twist) s = turn(s, d, o.twist / nA);
    if (o.curl) d = norm(turn(d, s, o.curl / nA));
    s = norm(sub(s, mul(d, dot(s, d))));
  }
  const card = o.card ?? o.at, base = m.verts, fold = o.fold ?? 0, v0 = o.v0 ?? 0, v1 = o.v1 ?? 1;
  const across = cols === 3 ? [-1, 0, 1] : [-1, 1];
  const half = nA >> 1, lo = two ? tile(`${o.photo}-lo`) : ph ? tile(o.photo) : o.layer, hi = two ? tile(`${o.photo}-hi`) : lo;
  // (where its two pictures meet the row is there twice, once in each)
  // (kept off its ends: past them the picture begins again)
  const inT = (t) => 0.012 + 0.976 * t;
  const laid = two ? [...rows.slice(0, half + 1).map((r) => [r, lo, inT(r.t) / (0.5 + ph.lap / 2)]), ...rows.slice(half).map((r) => [r, hi, (inT(r.t) - 0.5 + ph.lap / 2) / (0.5 + ph.lap / 2)])] : rows.map((r) => [r, lo, ph ? inT(r.t) : v0 + (v1 - v0) * r.t]);
  for (const [r, layer, vAt] of laid) {
    for (const a of across) {
      const hw = hw0 * r.f;
      const q = madd(madd(r.p, r.s, a * hw * Math.cos(fold)), r.n, Math.abs(a) * hw * Math.sin(fold));
      // the normal: the strip's own, tilted out at the folded halves, softened towards the plant's volume
      let nn = norm(madd(r.n, r.s, -a * Math.sin(fold) * 0.9));
      if (o.radial) nn = norm(lerp(nn, norm(sub(q, o.radial)), o.vol ?? 0));
      const ex = o.ex ? o.ex(q) : 1;
      m.v(q, nn, card, ex, o.vary ?? 0.5, r.t, layer, 0.5 + 0.5 * a * r.f, vAt, o.vol ?? 0);
    }
  }
  for (let i = 0; i < nA; i++) for (let c = 0; c < cols - 1; c++) {
    const a = base + (i + (two && i >= half ? 1 : 0)) * cols + c, b = a + cols;
    m.tri(a, b, a + 1); m.tri(a + 1, b, b + 1);
  }
}

/** a stem along points `pts`, radius from r0 to r1, `sides` round, its skin from the atlas wrapped once round it and
 *  repeated up it at the same scale */
function tube(m, pts, r0, r1, sides, layer, ex = () => 0.5, up = 0) {   // (`up`: the picture once over its whole length, that share of it)
  if (pts.length < 2 || sides < 3) return;
  let arc = 0;
  const base = m.verts;
  let s = perp(norm(sub(pts[1], pts[0])));
  for (let i = 0; i < pts.length; i++) {
    const d = norm(sub(pts[Math.min(pts.length - 1, i + 1)], pts[Math.max(0, i - 1)]));
    s = norm(sub(s, mul(d, dot(s, d))));
    const b = cross(d, s), t = i / (pts.length - 1), r = r0 + (r1 - r0) * t;
    if (i) arc += len3(sub(pts[i], pts[i - 1]));
    for (let k = 0; k <= sides; k++) {
      const a = (k / sides) * Math.PI * 2, n = add(mul(s, Math.cos(a)), mul(b, Math.sin(a)));
      m.v(madd(pts[i], n, r), n, pts[i], ex(pts[i]), 0.5, t, layer, k / sides, up ? t * up : (arc / (Math.PI * 2 * Math.max(r0, 0.004))) * 0.25 % 15.99, 0);
    }
  }
  for (let i = 0; i < pts.length - 1; i++) for (let k = 0; k < sides; k++) {
    const a = base + i * (sides + 1) + k, b = a + sides + 1;
    m.tri(a, b, a + 1); m.tri(a + 1, b, b + 1);
  }
}
/** points along a quadratic curve */
const quad = (a, c, b, n) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n; return add(add(mul(a, (1 - t) * (1 - t)), mul(c, 2 * t * (1 - t))), mul(b, t * t)); });
/** points along a stem that leans and bows: from `a`, `len` long, starting along `dir`, bending by `bend` towards `toward` */
function bow(a, dir, len, n, toward = DOWN, bend = 0) {
  const pts = [a];
  let p = a, d = norm(dir);
  for (let i = 0; i < n; i++) {
    p = madd(p, d, len / n);
    pts.push(p);
    const ax = cross(d, toward);
    if (len3(ax) > 1e-4) d = norm(turn(d, norm(ax), -bend / n));
  }
  return pts;
}

/** exposure: 1 at the crown's skin and above, low deep inside and near the ground */
const exposure = (C, R, floor = 0.25) => (p) => {
  const q = [(p[0] - C[0]) / R[0], (p[1] - C[1]) / R[1], (p[2] - C[2]) / R[2]];
  const r = len3(q);
  return clamp(floor + (1 - floor) * smooth(0.0, 1.05, r) * (0.8 + 0.2 * smooth(-0.6, 0.6, q[1])), 0, 1);
};

// ---------------------------------------------------------------------------------------------- habits
/**
 * Canes topped by tufts: ti plants, dracaenas. `canes` [min, max], `h` [min, max] cane heights, `leaves` a tuft,
 * `len` / `wid` a leaf, `tiles` the leaf layers (picked at random), `droop` how far the old leaves fall.
 */
function canes(o, d, rnd) {
  const m = new Mesh(), nC = o.canes[0] + rnd.i(o.canes[1] - o.canes[0] + 1);
  const H = o.h[1], C = [0, H * 0.62, 0], R = [o.spread + 0.25, H * 0.5, o.spread + 0.25], ex = exposure(C, R, 0.35);
  for (let c = 0; c < nC; c++) {
    const az = c * GOLD + rnd.r(-0.4, 0.4), lean = rnd.r(0.04, 0.22) * (c ? 1 : 0.3), h = rnd.r(o.h[0], o.h[1]) * (c ? 1 : 1.06);
    const foot = [Math.cos(az) * rnd.r(0, 0.08), 0, Math.sin(az) * rnd.r(0, 0.08)];
    const top = add(foot, [Math.cos(az) * Math.sin(lean) * h, Math.cos(lean) * h, Math.sin(az) * Math.sin(lean) * h]);
    const mid = add(lerp(foot, top, 0.5), [rnd.r(-0.05, 0.05), 0, rnd.r(-0.05, 0.05)]);
    if (d) tube(m, quad(foot, mid, top, 5), o.cane, o.cane * 0.7, 6, tile(o.caneTile ?? 'cane'), ex);
    // the tuft: leaves round the top, young ones upright, older ones out and drooping; a few side shoots on the tall
    const tufts = [{ at: top, n: o.leaves, s: 1 }];
    if (rnd.f() < (o.branch ?? 0.4) && h > o.h[0] * 1.1) {
      const t = rnd.r(0.55, 0.8), bp = lerp(foot, top, t), bd = norm(add(dirOf(az + rnd.r(1.5, 4.5), 0.9), [0, 0.6, 0])), btop = madd(bp, bd, h * 0.28);
      if (d) tube(m, [bp, lerp(bp, btop, 0.5), btop], o.cane * 0.6, o.cane * 0.45, 5, tile(o.caneTile ?? 'cane'), ex);
      tufts.push({ at: btop, n: Math.round(o.leaves * 0.6), s: 0.85 });
    }
    for (const tf of tufts) {
      const n = d ? tf.n : Math.max(5, Math.round(tf.n * 0.22));
      for (let i = 0; i < n; i++) {
        const age = i / n, a = i * GOLD + az, el = (1.35 - age * (1.35 - o.droop)) + rnd.r(-0.12, 0.12);
        const len = o.len * tf.s * rnd.r(0.8, 1.1) * (0.7 + 0.45 * Math.sin(Math.PI * (0.15 + age * 0.8))) * (d ? 1 : 1.25);
        const dir = dirOf(a, el), at = madd(tf.at, Y, -age * 0.12 * tf.s);
        m.begin(len * (1.2 - age * 0.4));
        strip(m, { at, dir, side: perp(dir), len, wid: o.wid * rnd.r(0.85, 1.15) * (d ? 1 : 1.3), layer: tile(rnd.pick(o.tiles)), prof: o.prof ?? 'strap',
          bend: (o.bend ?? 0.6) * (0.4 + age * 1.4), fold: o.fold ?? 0.35, twist: rnd.r(-0.6, 0.6), nA: d ? 6 : 2, nC: d && o.wid >= 0.06 ? 3 : 2, ex, vary: rnd.f(), card: at, radial: C, vol: 0.25 });
        m.end();
      }
    }
  }
  return m;
}

/** Leaves from a crown at the ground: `n` leaves, elevations el [outer, inner], lengths, a profile and tiles; `clumps`
 *  offsets (snake plants spread by rhizomes); `petiole`: the blade held at the end of a stalk (cocoyam, caladium) */
function rosette(o, d, rnd) {
  const m = new Mesh(), H = o.h, C = [0, H * 0.5, 0], R = [o.spread, H * 0.55, o.spread], ex = exposure(C, R, 0.4);
  const clumps = o.clumps ?? 1;
  for (let c = 0; c < clumps; c++) {
    const ca = c * GOLD * 1.3, cr = c ? rnd.r(0.12, 0.3) * o.spread : 0, centre = [Math.cos(ca) * cr, 0, Math.sin(ca) * cr];
    const nn = Math.round(o.n * (c ? rnd.r(0.5, 0.8) : 1) * (d ? 1 : (o.farShare ?? 0.25)));
    for (let i = 0; i < nn; i++) {
      const age = 1 - i / Math.max(1, nn - 1), a = i * GOLD + rnd.r(-0.25, 0.25) + c;
      const el = o.el[1] + (o.el[0] - o.el[1]) * Math.pow(age, 0.8) + rnd.r(-0.1, 0.1);
      const len = rnd.r(o.len[0], o.len[1]) * (c ? 0.8 : 1) * (0.75 + 0.35 * (1 - Math.abs(age - 0.55))) * (d ? 1 : 1.15);
      const dir = dirOf(a, el), at = madd(centre, dir, o.base ?? 0.02);
      m.begin(len * (0.8 + 0.4 * age));
      if (o.petiole) {
        // a stalk arching up and out, the blade at its end turned down and outward, its tip away from the plant
        const pl = len * o.petiole, pts = bow(at, dirOf(a, el + 0.25), pl, d ? 5 : 2, DOWN, rnd.r(0.3, 0.8));
        if (d) tube(m, pts, 0.009 * (o.stalk ?? 1), 0.006 * (o.stalk ?? 1), 4, tile(o.stalkTile ?? 'stalk'), ex);
        const end = pts[pts.length - 1], bd = dirOf(a, rnd.r(o.bladeEl?.[0] ?? -0.5, o.bladeEl?.[1] ?? -0.05)), bl = len * (o.blade ?? 0.6);
        // (the stalk meets the blade 0.3 of the way up its tile: the blade starts that far back)
        const foot = madd(end, bd, -bl * 0.3);
        strip(m, { at: foot, dir: bd, side: perp(bd), len: bl, wid: bl * (o.aspect ?? 0.75), layer: tile(rnd.pick(o.tiles)), bend: o.bend ?? 0.3, arch: 0.1, fold: o.fold ?? 0.15,
          twist: rnd.r(-0.3, 0.3), nA: d ? 4 : 1, nC: d ? 3 : 2, ex, vary: rnd.f(), card: end, radial: C, vol: 0.15 });
      } else {
        strip(m, { at, dir, side: perp(dir), len, wid: o.wid * rnd.r(0.85, 1.15) * (d ? 1 : 1.25), layer: tile(rnd.pick(o.tiles)), prof: o.prof ?? 'full',
          bend: (o.bend ?? 0.5) * (0.5 + age), arch: o.arch ?? 0, fold: o.fold ?? 0.2, twist: (o.twist ?? 0.3) * rnd.r(-1, 1), nA: d ? (o.nA ?? 5) : 2, nC: d ? (o.nC ?? 3) : 2,
          ex, vary: rnd.f(), card: at, radial: C, vol: o.vol ?? 0.2 });
      }
      m.end();
    }
    // seed heads, flowers on stalks above the leaves
    for (let k = 0; k < (d ? (o.plumes ?? 0) : Math.min(1, o.plumes ?? 0)); k++) {
      const a = rnd.r(0, 6.28), sh = H * rnd.r(o.plumeH?.[0] ?? 1.0, o.plumeH?.[1] ?? 1.3), top = add(centre, [Math.cos(a) * sh * 0.18, sh, Math.sin(a) * sh * 0.18]);
      const pts = quad(centre, add(lerp(centre, top, 0.5), [0, 0, 0]), top, 4);
      if (d) tube(m, pts, 0.004, 0.0025, 3, tile('stalk'), ex);
      const pd = norm(sub(top, pts[2])), size = o.plumeSize ?? 0.35;
      m.begin(0.6);
      for (const r of [0, Math.PI / 2]) {
        const sd = turn(perp(pd), pd, r + a);
        strip(m, { at: madd(top, pd, -size * 0.5), dir: pd, side: sd, len: size, wid: size, layer: tile(o.plumeTile), nA: 2, bend: 0.4, ex, vary: rnd.f(), card: top, radial: C, vol: 0.3 });
      }
      m.end();
    }
  }
  return m;
}

/**
 * A bush: `stems` from the ground fanning out to a crown `w` wide and `h` tall; branches out to the crown's skin; the
 * twigs carry `sprays` cards of the spray tiles (outer ones in the sun, a share inside in shade); `leaves` instead, for a
 * bush of big leaves (croton) in rosettes at the twig tips; `flowers` cards of a flower tile among them.
 */
function bush(o, d, rnd) {
  const m = new Mesh(), H = o.h, W = o.w, base = o.lift ?? 0.02;
  const C = [0, base + (H - base) * 0.52, 0], R = [W / 2, (H - base) * 0.52, W / 2 * (o.flat ?? 1)], ex = exposure(C, R, 0.3);
  // targets on the crown's skin (the twig tips): spread by the golden spiral, the lower ones fewer
  const tips = [];
  const nT = d ? o.tips : Math.max(6, Math.round(o.tips * 0.3));
  // (the whole sphere's spiral, as many points as put nT above the lowest the crown goes: every height gets its share)
  const under = o.under ?? -0.88, nAll = Math.ceil(nT * 2 / (1 - under));
  for (let i = 0; i < nAll; i++) {
    const y = 1 - 2 * ((i + 0.5) / nAll), r = Math.sqrt(1 - y * y), a = i * GOLD;
    if (y < under) continue;
    const sh = rnd.r(0.82, 1.02);
    tips.push(add(C, [Math.cos(a) * r * R[0] * sh, y * R[1] * sh, Math.sin(a) * r * R[2] * sh]));
  }
  // the frame: main stems to points inside the crown, branches from them to the tips
  const nS = o.stems, mains = [];
  for (let s = 0; s < nS; s++) {
    const a = s * GOLD + rnd.r(-0.3, 0.3), foot = [Math.cos(a) * rnd.r(0, 0.06), 0, Math.sin(a) * rnd.r(0, 0.06)];
    const top = add(C, [Math.cos(a) * R[0] * rnd.r(0.15, 0.5), rnd.r(-0.1, 0.35) * R[1], Math.sin(a) * R[2] * rnd.r(0.15, 0.5)]);
    const pts = quad(foot, add(lerp(foot, top, 0.5), [Math.cos(a) * 0.08, 0, Math.sin(a) * 0.08]), top, 6);
    mains.push(pts);
    if (d) tube(m, pts, o.stem ?? 0.018, (o.stem ?? 0.018) * 0.55, 5, tile(o.bark ?? 'bark'), ex);
  }
  const grow = [];
  for (const [i, tip] of tips.entries()) {
    // from the nearest point on a main stem
    let best = null, bd = 1e9;
    for (const pts of mains) for (let k = 2; k < pts.length; k++) { const dd = len3(sub(pts[k], tip)); if (dd < bd) { bd = dd; best = pts[k]; } }
    const mid = add(lerp(best, tip, 0.5), [rnd.r(-0.06, 0.06), rnd.r(0, 0.08), rnd.r(-0.06, 0.06)]);
    const pts = quad(best, mid, tip, 4);
    // (a twig drawn on every third tip and stopping short inside the leaves: drawn to every tip they read as wires)
    if (d && i % (o.twigEvery ?? 3) === 0) tube(m, quad(best, mid, lerp(mid, tip, 0.6), 3), (o.stem ?? 0.018) * 0.42, 0.004, 3, tile(o.bark ?? 'bark'), ex);
    grow.push(pts);
  }
  // the sprays: along the outer part of each twig and at its tip, pointing out; and a share deeper in
  const sprayAt = (p, out, size, depthShade) => {
    const up = norm(add(mul(out, 0.8), [rnd.r(-0.3, 0.3), rnd.r(0.1, 0.6), rnd.r(-0.3, 0.3)]));
    const face = norm(sub(norm(add(sub(p, C), [0, 0.2, 0])), mul(up, dot(norm(sub(p, C)), up))));
    const side = norm(turn(cross(up, face), up, rnd.r(-0.9, 0.9)));
    const foot = madd(p, up, -size * 0.35);
    m.begin(size * (depthShade ? 0.5 : 1));
    strip(m, { at: foot, dir: up, side, len: size, wid: size * (o.sprayAspect ?? 1), layer: tile(rnd.pick(o.sprays)), bend: rnd.r(0.2, 0.7), curl: rnd.r(-0.3, 0.3), nA: d ? 2 : 1, nC: 2,
      ex, vary: rnd.f(), card: p, radial: C, vol: 0.55 });
    m.end();
  };
  const sz = o.spray * (d ? 1 : 1.9);
  for (const pts of grow) {
    const tip = pts[pts.length - 1], out = norm(sub(tip, C));
    const k = d ? (o.perTwig ?? 2) : 1;
    for (let j = 0; j < k; j++) {
      const p = j ? lerp(pts[2], tip, rnd.r(0.2, 0.9)) : tip;
      if (o.leaves) {
        // big single leaves in a rosette at the tip (croton)
        const n = d ? o.leaves.n : 3;
        for (let l = 0; l < n; l++) {
          const a = l * GOLD + rnd.r(0, 6), dir = norm(add(mul(out, 0.7), add(dirOf(a, rnd.r(-0.3, 0.7)), [0, 0.2, 0])));
          const len = rnd.r(o.leaves.len[0], o.leaves.len[1]) * (d ? 1 : 1.4);
          m.begin(len);
          strip(m, { at: p, dir, side: perp(dir), len, wid: len * o.leaves.aspect, layer: tile(rnd.pick(o.leaves.tiles)), prof: o.leaves.prof, bend: rnd.r(0.3, 0.9), fold: 0.3, twist: rnd.r(-0.8, 0.8),
            nA: d ? 3 : 1, nC: d ? 3 : 2, ex, vary: rnd.f(), card: p, radial: C, vol: 0.3 });
          m.end();
        }
      } else sprayAt(p, out, sz * rnd.r(0.8, 1.2), false);
    }
  }
  // inner sprays in shade fill the crown from inside: no hollow ball, no core
  const nIn = Math.round(grow.length * (o.inner ?? 0.5) * (d ? 1 : 0));
  for (let i = 0; i < nIn; i++) {
    const t = rnd.pick(grow), p = lerp(t[1], t[t.length - 1], rnd.r(0.3, 0.7));
    if (o.leaves) continue;
    sprayAt(p, norm(sub(p, C)), sz * rnd.r(0.8, 1.1), true);
  }
  // flowers: cards facing out among the outer sprays, on the upper part of the crown
  for (let i = 0; i < (d ? (o.flowers ?? 0) : Math.round((o.flowers ?? 0) * 0.25)); i++) {
    const t = tips[rnd.i(tips.length)], up = norm(sub(t, C));
    if (up[1] < (o.flowerLow ?? -0.2)) continue;
    const p = madd(t, up, rnd.r(0.0, 0.05)), size = o.flowerSize * rnd.r(0.8, 1.15) * (d ? 1 : 1.5);
    const face = norm(add(up, [rnd.r(-0.3, 0.3), 0.3, rnd.r(-0.3, 0.3)])), side = perp(face), dir = norm(cross(face, side));
    m.begin(size * 2);
    strip(m, { at: madd(p, dir, -size * 0.5), dir, side, len: size, wid: size, layer: tile(rnd.pick(o.flowerTiles)), bend: 0.15, nA: 1, nC: 2, ex: () => 1, vary: rnd.f(), card: p, radial: C, vol: 0.3 });
    m.end();
  }
  return m;
}

/** Upright stalks with leaves along them or at the top: canna, heliconia, elephant grass, corn plant's cousin.
 *  `stalks` [min, max]; leaves `n` a stalk, alternate up it, `len`, `wid`; a flower card at the top of some */
function stalks(o, d, rnd) {
  const m = new Mesh(), H = o.h, C = [0, H * 0.55, 0], R = [o.spread + 0.3, H * 0.55, o.spread + 0.3], ex = exposure(C, R, 0.35);
  const n = o.stalks[0] + rnd.i(o.stalks[1] - o.stalks[0] + 1);
  for (let s = 0; s < n; s++) {
    const a = s * GOLD + rnd.r(-0.3, 0.3), r = Math.sqrt((s + 0.5) / n) * o.spread, foot = [Math.cos(a) * r, 0, Math.sin(a) * r];
    const h = H * rnd.r(0.7, 1.0), lean = rnd.r(0.02, 0.18), dir = norm([Math.cos(a) * lean, 1, Math.sin(a) * lean]);
    const pts = bow(foot, dir, h, d ? 6 : 2, DOWN, rnd.r(0, 0.25));
    if (d || o.farStalk) tube(m, pts, o.stalk, o.stalk * 0.6, d ? 5 : 3, tile(o.stalkTile ?? 'stalk'), ex);
    const nl = d ? o.n : Math.max(2, Math.round(o.n * 0.35));
    for (let i = 0; i < nl; i++) {
      const t = o.at[0] + (o.at[1] - o.at[0]) * (i + 0.5) / nl, k = Math.min(pts.length - 2, Math.floor(t * (pts.length - 1)));
      const at = lerp(pts[k], pts[k + 1], t * (pts.length - 1) - k), la = a + i * (o.phyllo ?? Math.PI) + rnd.r(-0.4, 0.4);
      const ldir = dirOf(la, rnd.r(o.el[0], o.el[1])), len = rnd.r(o.len[0], o.len[1]) * (1 - t * (o.taper ?? 0.3)) * (d ? 1 : 1.2);
      m.begin(len);
      if (o.petiole) {
        const pl = len * o.petiole, pe = madd(at, ldir, pl);
        if (d) tube(m, [at, lerp(at, pe, 0.5), pe], o.stalk * 0.35, o.stalk * 0.25, 3, tile(o.stalkTile ?? 'stalk'), ex);
        const bd = dirOf(la, rnd.r(0.15, 0.75)), up = norm(cross(bd, perp(bd)));
        strip(m, { at: pe, dir: bd, side: norm(lerp(perp(bd), up, o.upright ?? 0)), len: len, wid: len / (o.aspect ?? 3), layer: tile(rnd.pick(o.tiles)), prof: o.prof, bend: o.bend ?? 0.5, fold: o.fold ?? 0.25,
          twist: rnd.r(-0.4, 0.4), nA: d ? 6 : 2, nC: d ? 3 : 2, ex, vary: rnd.f(), card: pe, radial: C, vol: 0.15 });
      } else {
        strip(m, { at, dir: ldir, side: perp(ldir), len, wid: o.wid * rnd.r(0.85, 1.15), layer: tile(rnd.pick(o.tiles)), prof: o.prof, bend: o.bend ?? 0.6, arch: o.arch ?? 0.1, fold: o.fold ?? 0.25,
          twist: rnd.r(-0.4, 0.4), nA: d ? 6 : 2, nC: d && o.wid >= 0.08 ? 3 : 2, ex, vary: rnd.f(), card: at, radial: C, vol: 0.15 });
      }
      m.end();
    }
    // the flower or plume at the top
    if (o.top && rnd.f() < (o.topShare ?? 0.6)) {
      const top = pts[pts.length - 1], td = norm(sub(top, pts[pts.length - 2])), size = o.topSize * rnd.r(0.85, 1.15);
      m.begin(0.8);
      for (const rr of [0, Math.PI / 2]) {
        const sd = turn(perp(td), td, rr + a);
        strip(m, { at: madd(top, td, -size * (o.topDrop ?? 0.15)), dir: td, side: sd, len: size, wid: size * (o.topAspect ?? 0.6), layer: tile(o.top), nA: 2, bend: o.topBend ?? 0.2, ex: () => 1, vary: rnd.f(), card: top, radial: C, vol: 0.25 });
      }
      m.end();
    }
  }
  return m;
}

/** a clumping palm (areca): `canes` ringed canes, each with `fronds` arching fronds at its top */
function palm(o, d, rnd) {
  const m = new Mesh(), H = o.h, C = [0, H * 0.6, 0], R = [o.spread + 0.6, H * 0.5, o.spread + 0.6], ex = exposure(C, R, 0.35);
  for (let c = 0; c < o.canes; c++) {
    const a = c * GOLD, r = Math.sqrt((c + 0.5) / o.canes) * o.spread, foot = [Math.cos(a) * r, 0, Math.sin(a) * r];
    const h = H * rnd.r(0.35, 0.8), lean = 0.08 + r * 0.5, dir = norm([Math.cos(a) * lean, 1, Math.sin(a) * lean]);
    const pts = bow(foot, dir, h, d ? 5 : 2, DOWN, -0.15);
    tube(m, pts, o.cane, o.cane * 0.8, d ? 6 : 3, tile(o.caneTile ?? 'cane'), ex);
    const top = pts[pts.length - 1], nf = d ? o.fronds : 2;
    for (let f = 0; f < nf; f++) {
      const fa = a + f * GOLD, el = 1.25 - f / nf * 0.75 + rnd.r(-0.1, 0.1), fd = dirOf(fa, el), len = o.len * rnd.r(0.8, 1.1) * (d ? 1 : 1.2);
      m.begin(len);
      strip(m, { at: top, dir: fd, side: perp(fd), len, wid: len * o.aspect, layer: tile(o.tile), bend: o.bend * rnd.r(0.8, 1.2), fold: 0.5, twist: rnd.r(-0.3, 0.3),
        nA: d ? 7 : 2, nC: 3, ex, vary: rnd.f(), card: top, radial: C, vol: 0.2 });
      m.end();
    }
  }
  return m;
}

/**
 * A banana or a plantain (30 Dec 2026, from the photographs of Kobina's two banana models): a mat of stems, each a pseudostem of wrapped sheaths, leaves off its top by age - the
 * newest still a rolled spear, the fresh ones up and whole, the older out, torn by the wind and drooping, the oldest brown and hung against the stem - and, on an old one, the bunch on its arched stalk.
 * `stems`: [how far off, which way, how tall (share of `h`), how many leaves, a bunch]
 */
function plantain(o, d, rnd) {
  const m = new Mesh(), H = o.h, C = [0, H * 0.62, 0], R = [1.8, H * 0.5, 1.8], ex = exposure(C, R, 0.42);
  const plant = (foot, h, n, bunch) => {
    const s = h / 4.2, az = rnd.r(0, 6.28), lean = o.lean ?? rnd.r(0.03, 0.09), thick = 0.125 * (o.girth ?? 1) * Math.pow(s, 0.8), pts = bow(foot, [Math.cos(az) * lean, 1, Math.sin(az) * lean], h * 0.56, d ? 5 : 2);
    tube(m, pts, thick, thick * 0.62, d ? 9 : 5, tile('ban-stem'), ex, 0.98);
    const top = pts[pts.length - 1], up = norm(sub(top, pts[pts.length - 2])), many = d ? n : Math.max(3, Math.round(n * 0.5));
    if (d) { // the newest, still rolled
      const l = h * 0.34; m.begin(l * 0.8); strip(m, { at: madd(top, up, -0.05), dir: up, side: perp(up), len: l, wid: l / 3.4, photo: 'ban-c', bend: 0.1, fold: 1.25, nA: 4, nC: 3, ex, vary: 0.9, card: top, radial: C, vol: 0.05 }); m.end();
    }
    for (let i = 0; i < many; i++) {
      const age = (i + 0.5) / many, a = az + i * GOLD + rnd.r(-0.2, 0.2), dead = age > 1 - (o.dead ?? 0.14), old = !dead && age > 0.68;
      const len = h * rnd.r(0.42, 0.5) * (dead ? 0.92 : 0.82 + 0.3 * Math.sin(Math.PI * Math.min(1, age * 1.1))) * (d ? 1 : 1.1);
      const el = dead ? rnd.r(0.0, 0.25) : 1.36 - age * 1.25 + rnd.r(-0.09, 0.09), at = madd(top, up, -age * 0.3 * s), dir = dirOf(a, el), pet = d ? len * (dead ? 0.14 : 0.2) : 0; // (far off there is no stalk: the leaf starts at the stem)
      // (its stalk leaves close along the stem and bends out; a dead one's is broken over)
      const c = madd(madd(at, up, pet * (dead ? 0.35 : 0.5)), dir, pet * 0.3), pe = add(madd(at, dir, pet), mul(up, pet * (dead ? 0.0 : 0.25)));
      if (d) tube(m, quad(at, c, pe, 3), 0.036 * s, 0.02 * s, 4, tile('stalk'), ex);
      const pic = dead ? 'ban-dead' : old ? (rnd.f() < (o.brown ?? 0.5) ? 'ban-old' : 'ban-torn') : age > 0.36 && rnd.f() < (o.torn ?? 0.5) ? 'ban-torn' : rnd.pick(o.fresh ?? ['ban-a', 'ban-b', 'ban-c']);
      const go = dead ? dirOf(a, -1.32) : d ? norm(sub(pe, c)) : dir, long = TEX.photo[pic].long;
      m.begin(len * (dead ? 0.6 : 1)); strip(m, { at: pe, dir: go, side: perp(dirOf(a, 0.2)), len, wid: (len / long) * (pic === 'ban-torn' || pic === 'ban-old' ? 0.84 : 1), photo: pic,
        bend: dead ? -0.12 : (0.62 + age * 1.15) * (o.droop ?? 1), arch: dead ? 0 : 0.1, fold: dead ? 0.75 : 0.34 - age * 0.45, twist: rnd.r(-0.55, 0.55) * (0.4 + age), nA: d ? 8 : 2, nC: 3, ex, vary: rnd.f(), card: pe, radial: C, vol: dead ? 0.05 : 0.1 }); m.end();
    }
    if (bunch) {
      const out = [Math.cos(az + 2), 0, Math.sin(az + 2)], arc = bow(madd(top, up, -0.05), norm(add(out, [0, 0.9, 0])), h * 0.17, 5, DOWN, -2.5), hang = arc[arc.length - 1], size = h * 0.25, bd = norm(add(mul(out, 0.06), DOWN));
      if (d) tube(m, arc, 0.036 * s, 0.03 * s, 5, tile('stalk'), ex);
      const long = TEX.photo['ban-bunch'].long; m.begin(9); for (const q of d ? [0, Math.PI / 3, 2 * Math.PI / 3] : [0, Math.PI / 2]) strip(m, { at: madd(hang, bd, -size * 0.04), dir: bd, side: turn(perp(bd), bd, q + az), len: size, wid: size / long, layer: tile('ban-bunch'), v0: 1, v1: 0, nA: 1, nC: 2, ex: () => 0.95, vary: 0.6, card: hang, radial: madd(hang, bd, size * 0.5), vol: 0.75 }); m.end();
    }
  };
  for (const [far, way, tall, n, bunch] of d ? o.stems : o.stems.filter((q) => q[2] > 0.5)) plant([Math.cos(way) * far, 0, Math.sin(way) * far], H * tall, n, bunch);
  return m;
}

/** a bird of paradise: fans of long-stalked leaves from the ground, each fan flat, the outer leaves leaning out (from Kobina's potted one's own leaf). `fans`: [how far off, which way, how tall, its leaves] */
function strelitzia(o, d, rnd) {
  const m = new Mesh(), H = o.h, C = [0, H * 0.6, 0], R = [0.9, H * 0.52, 0.9], ex = exposure(C, R, 0.42), long = TEX.photo.bird.long;
  for (const [far, way, tall, n] of o.fans) { const foot = [Math.cos(way) * far, 0, Math.sin(way) * far], face = rnd.r(0, 3.14), k = d ? n : Math.max(3, Math.round(n * 0.6));
    for (let i = 0; i < k; i++) { const x = (i + 0.5) / k * 2 - 1, a = face + (x < 0 ? Math.PI : 0) + rnd.r(-0.3, 0.3), out = Math.abs(x), el = 1.5 - out * rnd.r(0.42, 0.62), h = H * tall * rnd.r(0.8, 1) * (1 - out * 0.2), len = h * rnd.r(0.40, 0.46), st = h - len * 0.8;
      const pts = bow(madd(foot, dirOf(a, 0), 0.03 + out * 0.05), dirOf(a, el), st, d ? 4 : 1, DOWN, -0.18 * out), p = pts[pts.length - 1], dir = norm(sub(p, pts[pts.length - 2])); tube(m, pts, 0.019 * tall, 0.010 * tall, d ? 5 : 3, tile('stalk'), ex);
      m.begin(len); strip(m, { at: p, dir, side: norm(cross(dir, turn(dirOf(a, 0), Y, rnd.r(-0.6, 0.6)))), len, wid: len / long, photo: 'bird', bend: 0.35 + out * 0.6, arch: 0.05, fold: 0.42, twist: rnd.r(-0.3, 0.3), nA: d ? 6 : 2, nC: 3, ex, vary: rnd.f(), card: p, radial: C, vol: 0.08 }); m.end(); } }
  return m;
}

/** a fern from the photographs of Kobina's two: `pic` its frond, `n` of them from each crown, `el` [outer, inner], `len`; `crowns`: [how far off, which way, how large] */
function fern(o, d, rnd) {
  const m = new Mesh(), H = o.h, C = [0, H * 0.4, 0], R = [o.len[1] * 0.8, H * 0.75, o.len[1] * 0.8], ex = exposure(C, R, 0.4), long = TEX.photo[o.pic].long;
  for (const [far, way, big] of o.crowns) { const foot = [Math.cos(way) * far, 0, Math.sin(way) * far], n = Math.round(o.n * big * (d ? 1 : 0.24)), phase = rnd.r(0, 6.28);
    for (let i = 0; i < n; i++) { const age = i / n, a = phase + i * GOLD + rnd.r(-0.15, 0.15), el = o.el[1] - (o.el[1] - o.el[0]) * age + rnd.r(-0.1, 0.1), len = rnd.r(o.len[0], o.len[1]) * big * (0.75 + 0.3 * Math.sin(Math.PI * (0.2 + age * 0.7))) * (d ? 1 : 1.15), at = madd(foot, dirOf(a, 0), 0.02 + 0.04 * age);
      m.begin(len); strip(m, { at, dir: dirOf(a, el), side: perp(dirOf(a, el)), len, wid: (len / long) * (o.fat ?? 1) * (d ? 1 : 1.5), photo: o.pic, bend: o.bend * (0.7 + 0.6 * age), arch: 0.15, fold: o.fold ?? 0.2, twist: rnd.r(-0.35, 0.35), nA: d ? 6 : 2, nC: d ? 3 : 2, ex, vary: rnd.f(), card: at, radial: C, vol: 0.22 }); m.end(); } }
  return m;
}

/** cassava: knobbly stems branching high, palmate leaves on long red stalks clustered at the tops */
function cassava(o, d, rnd) {
  const m = new Mesh(), H = o.h, C = [0, H * 0.65, 0], R = [0.8, H * 0.45, 0.8], ex = exposure(C, R, 0.35);
  const tops = [];
  for (let s = 0; s < o.stems; s++) {
    const a = s * GOLD, foot = [Math.cos(a) * 0.05, 0, Math.sin(a) * 0.05], lean = rnd.r(0.05, 0.2), h = H * rnd.r(0.55, 0.75);
    const pts = bow(foot, [Math.cos(a) * lean, 1, Math.sin(a) * lean], h, d ? 5 : 2, DOWN, -0.1);
    tube(m, pts, 0.016, 0.011, d ? 5 : 3, tile('bark'), ex);
    const top = pts[pts.length - 1];
    for (let b = 0; b < 2; b++) {
      const bd = norm(add(dirOf(a + (b ? 1 : -1) * rnd.r(0.5, 1.1), 0.9), [0, 0.3, 0])), bt = madd(top, bd, H * rnd.r(0.15, 0.25));
      if (d) tube(m, [top, lerp(top, bt, 0.5), bt], 0.01, 0.007, 4, tile('bark'), ex);
      tops.push(bt);
    }
  }
  for (const t of tops) {
    const n = d ? o.leaves : 2;
    for (let i = 0; i < n; i++) {
      const a = i * GOLD + rnd.r(0, 6), el = rnd.r(-0.1, 1.0), pd = dirOf(a, el), pl = rnd.r(0.15, 0.3), pe = madd(madd(t, Y, -i * 0.025), pd, pl);
      if (d) tube(m, [t, add(lerp(t, pe, 0.5), [0, 0.03, 0]), pe], 0.004, 0.003, 3, tile('stalk'), ex);
      const size = rnd.r(0.34, 0.46) * (d ? 1 : 1.5), face = norm(add(dirOf(a, 0.2), [0, 1.4, 0])), side = perp(pd), dir = norm(cross(side, face));
      m.begin(size);
      // the palmate leaf held flat like an open hand, its lobes drooping: the tile's foot at the stalk
      strip(m, { at: madd(pe, dir, -size * 0.05), dir: norm(add(pd, [0, 0.25, 0])), side, len: size, wid: size, layer: tile('cassava'), bend: 0.9, nA: d ? 3 : 1, nC: 3, fold: -0.25,
        ex, vary: rnd.f(), card: pe, radial: C, vol: 0.3 });
      m.end();
    }
  }
  return m;
}

// ---------------------------------------------------------------------------------------------- the thirty
const T = (...n) => n;
/** the kinds, in the order the game numbers them (src/veg/shrubs.ts SHRUB_KINDS): 0-15 as they were, 16-29 new */
export const KINDS = [
  { name: 'ti-red', make: (d, r) => canes({ canes: [2, 4], h: [0.8, 1.5], spread: 0.35, cane: 0.016, leaves: 22, len: 0.48, wid: 0.1, tiles: T('ti-red', 'ti-red', 'ti-red2'), droop: -0.3, bend: 0.55 }, d, r) },
  { name: 'ti-pink', make: (d, r) => canes({ canes: [3, 5], h: [0.6, 1.2], spread: 0.3, cane: 0.013, leaves: 20, len: 0.42, wid: 0.075, tiles: T('ti-pink'), droop: -0.2, bend: 0.5 }, d, r) },
  { name: 'dracaena', make: (d, r) => canes({ canes: [3, 5], h: [0.5, 1.5], spread: 0.35, cane: 0.012, leaves: 34, len: 0.3, wid: 0.035, tiles: T('dracaena'), prof: 'lance', droop: -0.6, bend: 0.5, branch: 0.5 }, d, r) },
  { name: 'fern', make: (d, r) => fern({ h: 0.65, pic: 'sword', n: 40, el: [0.12, 1.35], len: [0.6, 0.86], bend: 1.35, fat: 0.8, crowns: [[0, 0, 1]] }, d, r) },
  { name: 'hibiscus', make: (d, r) => bush({ h: 1.8, w: 1.5, stems: 5, tips: 48, spray: 0.36, perTwig: 3, inner: 0.6, sprays: T('hibiscus-spray'), flowers: 40, flowerSize: 0.24, flowerTiles: T('hibiscus-flower') }, d, r) },
  { name: 'bougainvillea', make: (d, r) => bush({ h: 2.0, w: 2.2, flat: 0.95, stems: 6, tips: 56, spray: 0.42, perTwig: 3, inner: 0.45, sprays: T('bougain-spray', 'bougain-spray', 'bougain-bracts'), flowers: 22, flowerSize: 0.3, flowerTiles: T('bougain-bracts'), flowerLow: -0.6, under: -0.7 }, d, r) },
  { name: 'croton', make: (d, r) => bush({ h: 1.3, w: 1.0, stems: 4, tips: 40, spray: 0.3, perTwig: 1, leaves: { n: 10, len: [0.2, 0.32], aspect: 0.32, tiles: T('croton-green', 'croton-red', 'croton-yellow', 'croton-green'), prof: 'elliptic' } }, d, r) },
  { name: 'ixora', make: (d, r) => bush({ h: 1.1, w: 1.2, stems: 5, tips: 40, spray: 0.3, perTwig: 3, inner: 0.6, sprays: T('ixora-spray'), lift: 0.05 }, d, r) },
  { name: 'roundleaf', make: (d, r) => bush({ h: 1.9, w: 1.6, stems: 4, tips: 40, spray: 0.4, perTwig: 2, inner: 0.4, sprays: T('roundleaf-spray'), bark: 'bark', lift: 0.3 }, d, r) },
  { name: 'duranta', make: (d, r) => bush({ h: 1.2, w: 1.3, stems: 6, tips: 52, spray: 0.3, perTwig: 3, inner: 0.7, sprays: T('duranta-spray'), lift: 0.05 }, d, r) },
  { name: 'copperleaf', make: (d, r) => bush({ h: 1.8, w: 1.3, stems: 4, tips: 34, spray: 0.42, perTwig: 2, inner: 0.5, sprays: T('copperleaf-spray'), lift: 0.2 }, d, r) },
  { name: 'plantain', make: (d, r) => plantain({ h: 4.0, stems: [[0, 0, 1, 10, false], [0.42, 0.7, 0.5, 6, false], [0.36, 3.4, 0.3, 4, false]], fresh: ['ban-a', 'ban-b'] }, d, r) },
  { name: 'cassava', make: (d, r) => cassava({ h: 1.9, stems: 3, leaves: 11 }, d, r) },
  { name: 'cocoyam', make: (d, r) => rosette({ h: 1.0, spread: 0.7, n: 9, el: [0.7, 1.3], len: [1.0, 1.35], petiole: 0.62, bladeEl: [-1.0, -0.55], blade: 0.62, aspect: 0.7, tiles: T('cocoyam'), bend: 0.35, stalk: 2.2 }, d, r) },
  { name: 'snake', make: (d, r) => rosette({ h: 0.8, spread: 0.3, n: 9, clumps: 3, el: [1.05, 1.5], len: [0.6, 1.0], wid: 0.085, prof: 'sword', tiles: T('snake'), bend: 0.08, fold: 0.15, twist: 0.6, nA: 3, farShare: 0.5 }, d, r) },
  { name: 'guinea-grass', make: (d, r) => rosette({ h: 1.6, spread: 0.9, n: 150, el: [0.35, 1.45], len: [0.8, 1.4], wid: 0.055, prof: 'blade', tiles: T('guinea-blade'), bend: 1.2, fold: 0.3, twist: 0.6, nA: 5, nC: 2, farShare: 0.15, plumes: 6, plumeTile: 'guinea-plume', plumeSize: 0.4, plumeH: [0.95, 1.25] }, d, r) },
  { name: 'allamanda', make: (d, r) => bush({ h: 1.6, w: 1.7, stems: 5, tips: 44, spray: 0.4, perTwig: 2, inner: 0.5, sprays: T('allamanda-spray'), flowers: 4, flowerSize: 0.12, flowerTiles: T('allamanda-spray'), bark: 'stalk' }, d, r) },
  { name: 'oleander', make: (d, r) => bush({ h: 2.3, w: 1.6, stems: 8, tips: 44, spray: 0.46, perTwig: 2, inner: 0.35, sprays: T('oleander-spray'), lift: 0.4, under: -0.2 }, d, r) },
  { name: 'barbados', make: (d, r) => bush({ h: 2.2, w: 2.0, stems: 5, tips: 36, spray: 0.36, perTwig: 3, inner: 0.25, sprays: T('barbados-leaf'), flowers: 28, flowerSize: 0.28, flowerTiles: T('barbados-flowers'), lift: 0.45, under: -0.2 }, d, r) },
  { name: 'lantana', make: (d, r) => bush({ h: 1.2, w: 1.6, flat: 0.9, stems: 7, tips: 46, spray: 0.32, perTwig: 3, inner: 0.6, sprays: T('lantana-spray'), lift: 0.03 }, d, r) },
  { name: 'heliconia', make: (d, r) => stalks({ h: 1.9, spread: 0.35, stalks: [3, 5], stalk: 0.02, n: 4, at: [0.45, 0.95], el: [0.6, 1.2], len: [1.0, 1.35], petiole: 0.3, aspect: 2.6, upright: 0.65, prof: 'paddle', tiles: T('heliconia'), bend: 0.6, top: 'heliconia-bracts', topShare: 0.5, topSize: 0.42, topAspect: 0.6, phyllo: Math.PI }, d, r) },
  { name: 'canna', make: (d, r) => stalks({ h: 1.4, spread: 0.3, stalks: [5, 8], stalk: 0.014, n: 5, at: [0.1, 0.75], el: [0.4, 1.1], len: [0.38, 0.55], wid: 0.2, prof: 'elliptic', tiles: T('canna', 'canna', 'canna-bronze'), bend: 0.4, fold: 0.3, top: 'canna-flower', topShare: 0.75, topSize: 0.3, topAspect: 0.6, phyllo: Math.PI }, d, r) },
  { name: 'areca', make: (d, r) => palm({ h: 2.6, spread: 0.3, canes: 9, cane: 0.03, fronds: 5, len: 1.5, aspect: 0.55, tile: 'areca', caneTile: 'stalk', bend: 1.4 }, d, r) },
  { name: 'sago', make: (d, r) => rosette({ h: 1.2, spread: 0.9, n: 26, base: 0.15, el: [0.25, 1.05], len: [0.85, 1.15], wid: 0.22, tiles: T('sago'), bend: 0.7, arch: 0.15, fold: 0.5, twist: 0.2, nA: 6, vol: 0.2 }, d, r) },
  { name: 'agave', make: (d, r) => rosette({ h: 1.1, spread: 0.85, n: 24, el: [0.1, 1.35], len: [0.6, 0.95], wid: 0.17, prof: 'sword', tiles: T('agave'), bend: 0.25, arch: 0.05, fold: 0.6, twist: 0.2, nA: 4, farShare: 0.4 }, d, r) },
  { name: 'caladium', make: (d, r) => rosette({ h: 0.6, spread: 0.4, n: 16, el: [0.8, 1.35], len: [0.42, 0.58], petiole: 0.5, bladeEl: [0.1, 0.75], blade: 0.72, aspect: 0.68, tiles: T('caladium'), bend: 0.2, stalk: 0.8 }, d, r) },
  { name: 'cornplant', make: (d, r) => canes({ canes: [1, 3], h: [0.9, 1.8], spread: 0.25, cane: 0.035, leaves: 20, len: 0.65, wid: 0.09, tiles: T('cornplant'), droop: -0.5, bend: 0.75, branch: 0.3 }, d, r) },
  { name: 'elephant-grass', make: (d, r) => stalks({ h: 2.7, spread: 0.45, stalks: [13, 17], stalk: 0.011, n: 10, at: [0.04, 0.92], el: [0.3, 1.0], len: [0.8, 1.15], wid: 0.07, prof: 'blade', tiles: T('elephant-blade'), bend: 1.2, arch: 0.1, fold: 0.3, top: 'elephant-plume', topShare: 0.45, topSize: 0.32, topAspect: 0.35, topDrop: 0.1, phyllo: 2.6, taper: 0.4 }, d, r) },
  { name: 'siam-weed', make: (d, r) => bush({ h: 1.6, w: 2.0, flat: 0.95, stems: 9, tips: 52, spray: 0.38, perTwig: 3, inner: 0.55, sprays: T('siam-spray'), lift: 0.05, bark: 'stalk' }, d, r) },
  { name: 'calotropis', make: (d, r) => bush({ h: 2.0, w: 1.5, stems: 4, stem: 0.03, tips: 26, spray: 0.46, perTwig: 2, inner: 0.25, sprays: T('calotropis-spray'), lift: 0.5, under: -0.15, bark: 'bark' }, d, r) },
  // the banana (4 Nov 2026, Kobina: "plantain or banana plants to the trees (very rare)"): taller and stouter than the
  // plantain, a bunch with its bud hanging, suckers at its foot; a rare town tree is one (src/gen/vegetation.ts)
  { name: 'banana', make: (d, r) => plantain({ h: 4.7, girth: 1.15, stems: [[0, 0, 1, 12, true], [0.5, 2.1, 0.62, 8, false], [0.4, 4.6, 0.3, 4, false]], fresh: ['ban-c', 'ban-b'] }, d, r) },
  // monstera (Kobina, same day): big split leaves on long stalks from the ground, held out and tilted
  { name: 'monstera', make: (d, r) => rosette({ h: 1.4, spread: 0.6, n: 13, el: [0.75, 1.35], len: [1.1, 1.6], petiole: 0.66, bladeEl: [-0.95, -0.4], blade: 0.6, aspect: 0.92, tiles: T('monstera'), bend: 0.12, stalk: 2.2 }, d, r) },
  // the other shapes of some of them (src/veg/shrubs.ts SHRUB_SHAPES): a plant takes one by its seed; its kind, its place and its size stay as they were
  { name: 'fern-2', make: (d, r) => fern({ h: 0.65, pic: 'frond', n: 26, el: [0.55, 1.4], len: [0.62, 0.92], bend: 0.85, fat: 1.15, fold: 0.3, crowns: [[0, 0, 1]] }, d, r) },
  { name: 'fern-3', make: (d, r) => fern({ h: 0.5, pic: 'sword', n: 26, el: [0.1, 1.25], len: [0.46, 0.66], bend: 1.5, fat: 0.85, crowns: [[0.12, 0.4, 0.9], [0.3, 2.6, 0.7], [0.32, 4.7, 0.6]] }, d, r) },
  { name: 'plantain-2', make: (d, r) => plantain({ h: 4.3, stems: [[0, 0, 1, 11, true], [0.4, 5.2, 0.42, 5, false]], torn: 0.85, brown: 0.6, dead: 0.26, droop: 1.15, fresh: ['ban-b', 'ban-a'] }, d, r) },
  { name: 'plantain-3', make: (d, r) => plantain({ h: 3.3, stems: [[0, 0, 1, 8, false], [0.55, 1.2, 0.86, 7, false], [0.5, 3.6, 0.66, 6, false], [0.6, 5.0, 0.4, 4, false]], torn: 0.2, brown: 0.2, dead: 0.08, droop: 0.85, fresh: ['ban-a', 'ban-c', 'ban-b'] }, d, r) },
  { name: 'banana-2', make: (d, r) => plantain({ h: 4.4, girth: 1.1, stems: [[0, 0, 1, 11, false], [0.55, 1.0, 0.8, 9, true], [0.5, 3.9, 0.45, 5, false]], torn: 0.35, fresh: ['ban-c'] }, d, r) },
  { name: 'banana-3', make: (d, r) => plantain({ h: 5.1, girth: 1.25, lean: 0.14, stems: [[0, 0, 1, 12, true], [0.45, 2.8, 0.35, 5, false]], torn: 0.9, brown: 0.7, dead: 0.3, droop: 1.2, fresh: ['ban-b', 'ban-c'] }, d, r) },
  { name: 'strelitzia', make: (d, r) => strelitzia({ h: 2.2, fans: [[0, 0, 1, 9], [0.22, 2.4, 0.7, 6]] }, d, r) },
  { name: 'strelitzia-2', make: (d, r) => strelitzia({ h: 2.0, fans: [[0.1, 0, 1, 7], [0.3, 2.2, 0.85, 6], [0.28, 4.3, 0.62, 5]] }, d, r) },
];

// ---------------------------------------------------------------------------------------------- out
export function makeShrubs() {
  return KINDS.map((k, i) => {
    const near = k.make(1, rng(1009 + i * 7919)), far = k.make(0, rng(1009 + i * 7919));
    near.rank(rng(31 + i)); far.rank(rng(37 + i));
    const b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity], P = near.P;
    for (let v = 0; v < P.length / 3; v++) for (let a = 0; a < 3; a++) { b[a] = Math.min(b[a], P[v * 3 + a]); b[3 + a] = Math.max(b[3 + a], P[v * 3 + a]); }
    const r3 = (v) => Math.round(v * 1000) / 1000;
    // the layer the far stand-in paints over its crown: the near model's most used, where it is a spray or a frond
    // (a single big leaf tiled over a crown reads as nothing); -1 keeps the plain shaded stand-in
    const use = new Map();
    for (let t = 0; t < near.I.length; t += 3) { const l = near.L[near.I[t] * 4 + 3]; use.set(l, (use.get(l) ?? 0) + 1); }
    const top = [...use.entries()].filter(([l]) => !/^(bark|cane|sheath|stalk)$/.test(TEX.layers[l])).sort((x, y) => y[1] - x[1])[0]?.[0];
    const farLayer = top !== undefined && /spray|bracts|^fern$|^areca$|^sago$|barbados-leaf/.test(TEX.layers[top]) ? top : -1;
    return {
      name: k.name, near, far, height: r3(b[4]), farLayer,
      crown: { centre: [r3((b[0] + b[3]) / 2), r3((b[1] + Math.max(0, b[4])) / 2), r3((b[2] + b[5]) / 2)], radii: [r3((b[3] - b[0]) / 2), r3((b[4] - Math.max(0, b[1])) / 2), r3((b[5] - b[2]) / 2)] },
    };
  });
}

/** the sections of public/veg/shrubs.bin: per kind `<name>_near_*` and `<name>_far_*`: pos (rank in w), nrm (volume in
 *  w), card, leaf (exposure, variation, along, layer), uv (u16: u x 65535, v x 4096), idx */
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
      B[i * 4 + 3] = m.W[i];
    }
    sec[`${key}_pos`] = A; sec[`${key}_nrm`] = B; sec[`${key}_card`] = Cd;
    sec[`${key}_leaf`] = Uint8Array.from(m.L);
    sec[`${key}_uv`] = Uint16Array.from(m.UV);
    sec[`${key}_idx`] = Uint16Array.from(m.I);
    return { verts: n, tris: m.tris };
  };
  const kinds = list.map((k) => ({ name: k.name, height: k.height, crown: k.crown, farLayer: k.farLayer, parts: { near: put(`${k.name}_near`, k.near), far: put(`${k.name}_far`, k.far) } }));
  return { sec, kinds, unit };
}

export function shrubInfoTs(kinds) {
  return `// Generated by tools/veg/shrubs.mjs: each shrub kind's height and its crown as an ellipsoid (metres at scale 1), and
// its two models' triangles, and the atlas layer its far stand-in paints (-1 none), in the order of SHRUB_KINDS
// (src/veg/shrubs.ts). Do not edit by hand.
export const SHRUB_MODEL_INFO: readonly { name: string; height: number; centre: readonly [number, number, number]; radii: readonly [number, number, number]; nearTris: number; farTris: number; farLayer: number }[] = [
${kinds.filter((_, i) => i < 32).map((k) => `  { name: '${k.name}', height: ${k.height}, centre: [${k.crown.centre.join(', ')}], radii: [${k.crown.radii.join(', ')}], nearTris: ${k.parts.near.tris}, farTris: ${k.parts.far.tris}, farLayer: ${k.farLayer} },`).join('\n')}
];
/** the other shapes of some kinds (src/veg/shrubs.ts SHRUB_SHAPES), after the kinds in the file: their two models' triangles */
export const SHRUB_SHAPE_TRIS: readonly { name: string; nearTris: number; farTris: number }[] = [
${kinds.filter((_, i) => i >= 32).map((k) => `  { name: '${k.name}', nearTris: ${k.parts.near.tris}, farTris: ${k.parts.far.tris} },`).join('\n')}
];
`;
}

// ---------------------------------------------------------------------------------------------- the file
if (import.meta.url === `file://${process.argv[1]}`) {
  const { writeFileSync } = await import('node:fs');
  const { join } = await import('node:path');
  const { gzipSync } = await import('node:zlib');
  const { sec, kinds, unit } = shrubSections(makeShrubs());
  const DT = new Map([[Uint8Array, 'u8'], [Int8Array, 'i8'], [Uint16Array, 'u16'], [Int16Array, 'i16'], [Uint32Array, 'u32'], [Float32Array, 'f32']]);
  // (the container as tools/veg/treebake.mjs writes it)
  const table = {}, blobs = [];
  let off = 0;
  for (const [name, a] of Object.entries(sec)) {
    const b = Buffer.from(a.buffer, a.byteOffset, a.byteLength), pad = (8 - (b.length % 8)) % 8;
    table[name] = { offset: off, length: b.length, dtype: DT.get(a.constructor), count: a.length };
    blobs.push(b, Buffer.alloc(pad));
    off += b.length + pad;
  }
  const header = Buffer.from(JSON.stringify({ kind: 'shrubs', version: 2, unit, atlas: TEX.layers.length, source: 'tools/veg/shrubs.mjs (original models), tools/veg/shrubtex.ts (painted atlas)', kinds, sections: table }));
  const hpad = (8 - ((8 + header.length) % 8)) % 8, len = Buffer.alloc(4);
  len.writeUInt32LE(header.length);
  const out = Buffer.concat([Buffer.from('ACR1'), len, header, Buffer.alloc(hpad, 0x20), ...blobs]);
  const gz = gzipSync(out, { level: 9 });
  if (process.argv.includes('--stage')) {
    const { mkdirSync } = await import('node:fs');
    mkdirSync(join(ROOT, 'public/veg/next'), { recursive: true });
    writeFileSync(join(ROOT, 'public/veg/next/shrubs.bin'), gz);
  } else {
    writeFileSync(join(ROOT, 'public/veg/shrubs.bin'), gz);
    writeFileSync(join(ROOT, 'src/veg/shrubs.gen.ts'), shrubInfoTs(kinds));
  }
  for (const k of kinds) console.log(`  ${k.name.padEnd(15)} near ${String(k.parts.near.tris).padStart(5)} tris ${String(k.parts.near.verts).padStart(5)} verts | far ${String(k.parts.far.tris).padStart(4)} tris | ${k.height} m tall, ${(k.crown.radii[0] * 2).toFixed(2)} m across`);
  console.log(`shrubs.bin ${(gz.length / 1024).toFixed(0)} kB (${(out.length / 1024).toFixed(0)} kB raw)`);
}
