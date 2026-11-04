// The palms: original models made here (spiderbench has none), for tools/veg/bake.mjs and tools/veg/palmpatch.mjs.
// Kobina, 12 Oct 2026: "add palm trees because some places have coconut palms"; 17 Oct 2026: "the trunk doesn't look
// like a coconut trunk and the fronds look too toy-ish; it works for low and medium but high and ultra should step up
// the realism. Also let's make royal palm."
//
// Each palm has a near crown for the leaf-card rung (High and Ultra), with every leaflet a shape of its own, and two
// cheaper crowns for the middle and far distance (a frond's side as one folded blade), all from one list of fronds so
// the outline stays when a palm steps down; a detailed stem for the near rung and a plain one for the middle.
//
//   coconut palm (Cocos nucifera): a slender grey stem ringed with leaf scars, a swollen foot lumpy with roots, a brown
//     fibrous boot under the crown; 26 fronds on the golden angle: the spear, young fronds upright, mature ones arching
//     out and down, old ones hanging and the last two dead and brown; each a yellow-green rachis with some fifty narrow
//     leaflets a side, held in a shallow V and drooping at their tips; three bunches of nuts under the crown.
//   royal palm (Roystonea regia): a smooth pale grey column swelling in its middle, a glossy green crownshaft at its top,
//     16 fronds arching hard from it, their leaflets in two ranks (one up, one down) for the feathery look.
//
// The stems are nearly straight: a plant's lean is its own (the trunk bend of each placement, src/render/vegetation.ts
// vegBend). Positions are metres at scale 1 (int16 in 1/1024 m when packed).
//
// Per-vertex data of a crown (the leaf bytes, normalised): x exposure / 4 (as every crown's), y the frond's variation,
// z how far along its leaflet (or frond) the vertex is, w its kind * 32 + its place across the leaflet (0 one edge, 15
// the midrib, 31 the other edge). Kinds: 0 leaflet (a blade on the cheaper crowns), 1 rachis, 2 crownshaft, 3 nut,
// 4 fibre (frond bases, the boot, a bunch's stalk), 5 the spear, 6 a dead leaflet, 7 a dead rachis. A near crown also
// carries, per vertex, the point on its leaflet's midrib it belongs with (a leaflet is shrunk onto that line, or
// widened about it, by the continuous level of detail) and the leaflet's rank (-1: never shrunk).

export const KIND = { leaflet: 0, rachis: 1, shaft: 2, nut: 3, fibre: 4, spear: 5, deadLeaflet: 6, deadRachis: 7 };

const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const Y = [0, 1, 0];
const PHI = 0.6180339887498949;

function rng(seed) {
  let s = seed | 0;
  return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** a mesh being built: per vertex its place, normal, leaf bytes, midrib point and rank */
class Mesh {
  constructor() { this.P = []; this.N = []; this.L = []; this.C = []; this.R = []; this.I = []; }
  /** leaf: [exposure 0..1, variation 0..1, along 0..1, kind, across -1..1] */
  v(p, n, leaf, card = p, rank = -1) {
    this.P.push(...p); this.N.push(...norm(n)); this.C.push(...card); this.R.push(rank);
    const [expo, vary, along, kind, across] = leaf;
    const b = (x) => Math.round(Math.max(0, Math.min(1, x)) * 255);
    this.L.push(b(expo / 4), b(vary), b(along), kind * 32 + Math.round((Math.max(-1, Math.min(1, across)) + 1) * 15.5));
    return this.P.length / 3 - 1;
  }
  tri(a, b, c) { this.I.push(a, b, c); }
  quad(a, b, c, d) { this.I.push(a, b, c, a, c, d); }
  get verts() { return this.P.length / 3; }
  get tris() { return this.I.length / 3; }
}

/** a stem's mesh: rings along an axis, each ring's radius by height and angle; uv (around, metres up), and per vertex
 *  its bark occlusion, how far up the stem it is (0..1) and its kind (0 bark, 1 the fibrous boot under the crown) */
function stemMesh(axis, H, radius, rings, sides, boot, foot = 0.4) {
  const P = [], N = [], UV = [], A = [], I = [];
  let arc = 0, prev = null;
  // (a ring under the ground first, so a stem on a slope does not stand on air; rings closer together at the foot)
  const ts = [-foot / H, ...Array.from({ length: rings + 1 }, (_, r) => Math.pow(r / rings, 1.35))];
  ts.forEach((t, r) => {
    const tc = Math.max(0, t), c = add(axis(tc), Y, Math.min(0, t) * H);
    const tan = norm(sub(axis(Math.min(1, tc + 0.01)), axis(Math.max(0, tc - 0.01))));
    const u = norm(cross(tan, [0, 0, 1])), w = cross(tan, u);
    if (prev) arc += Math.hypot(...sub(c, prev));
    prev = c;
    const y = t * H;
    for (let k = 0; k <= sides; k++) {
      const a = (k / sides) * Math.PI * 2, d = add(mul(u, Math.cos(a)), w, Math.sin(a));
      const rr = radius(Math.max(0, t), a, y);
      // the normal leans out where the stem widens downwards
      const slope = (radius(Math.max(0, t), a, y - 0.05) - radius(Math.max(0, t), a, y + 0.05)) / 0.1;
      P.push(...add(c, d, rr)); N.push(...norm(add(d, tan, slope))); UV.push(k / sides, arc);
      const ao = Math.min(1, 0.55 + 0.45 * Math.min(1, Math.max(0, y) / 1.1)) * (1 - 0.35 * Math.exp(-Math.max(0, H - y) / 0.7));
      A.push(Math.round(ao * 255), Math.round(Math.max(0, Math.min(1, t)) * 255), y > H - boot ? 1 : 0, 0);
    }
    // (each face wound to point out of the stem, which is drawn one-sided: the other order put the inside of the far
    // wall on screen, its foot an arch rising at the middle)
    if (r > 0) for (let k = 0; k < sides; k++) { const a0 = (r - 1) * (sides + 1) + k, a1 = r * (sides + 1) + k; I.push(a0, a0 + 1, a1, a0 + 1, a1 + 1, a1); }
  });
  return { P, N, UV, A, I, get verts() { return P.length / 3; }, get tris() { return I.length / 3; } };
}

/**
 * A frond's rachis as an arch: it leaves the crown at `el` (radians above the horizontal) and turns down to `tipEl` at
 * its tip, a little faster towards the tip, as a frond bends under its leaflets' weight. Points along it by arc share.
 */
function arch(B, az, el, tipEl, L, n = 40) {
  const dirH = [Math.cos(az), 0, Math.sin(az)];
  const pts = [B], tans = [];
  let p = B;
  for (let k = 0; k < n; k++) {
    const s = (k + 0.5) / n, a = el + (tipEl - el) * Math.pow(s, 1.35);
    const d = add(mul(dirH, Math.cos(a)), Y, Math.sin(a));
    p = add(p, d, L / n);
    pts.push(p);
  }
  for (let k = 0; k <= n; k++) tans.push(norm(sub(pts[Math.min(n, k + 1)], pts[Math.max(0, k - 1)])));
  const side = norm(cross(Y, dirH));
  const at = (s) => {
    const f = Math.max(0, Math.min(1, s)) * n, k = Math.min(n - 1, Math.floor(f)), t = f - k;
    const tan = norm(lerp(tans[k], tans[k + 1], t));
    return { p: lerp(pts[k], pts[k + 1], t), tan, up: norm(cross(tan, side)), side };
  };
  return { at, dirH, side };
}

/** one leaflet: out from `base` along `dir`, its tip pulled down by `curl`, `half` its half-width at the widest; a
 *  kite of two triangles (narrow where it leaves the rachis, widest a little short of half way, to a point), folded a
 *  little along its midrib (the edges' normals tilt) */
function leaflet(m, base, dir, len, half, curl, fwd, faceUp, leaf, rank) {
  const mid = add(add(base, dir, len * 0.42), Y, -len * curl * 0.15);
  const tip = add(add(base, dir, len), Y, -len * curl * 0.62);
  // the blade lies across the frond's run: its width is the frond's tangent with the leaflet's direction taken out
  const along = norm(sub(tip, base));
  let wdir = sub(fwd, mul(along, dot(fwd, along)));
  wdir = Math.hypot(...wdir) > 1e-4 ? norm(wdir) : norm(cross(along, Y));
  let face = norm(cross(along, wdir));
  if (dot(face, faceUp) < 0) face = mul(face, -1);
  const fold = 0.42;
  const [expo, vary, , kind] = leaf;
  const e = (k) => norm(add(face, wdir, -k * fold));
  const b = m.v(base, face, [expo, vary, 0, kind, 0], base, rank);
  const ml = m.v(add(mid, wdir, -half), e(-1), [expo + 0.05, vary, 0.42, kind, -1], mid, rank);
  const mr = m.v(add(mid, wdir, half), e(1), [expo + 0.05, vary, 0.42, kind, 1], mid, rank);
  const tp = m.v(tip, face, [expo + 0.1, vary, 1, kind, 0], tip, rank);
  m.tri(b, mr, ml); m.tri(ml, mr, tp);
}

/** a rachis: a three-sided tapering stem along the arch from s0 to s1 (a ridge on top, two lower edges) */
function rachis(m, A, L, s0, s1, segs, width, leaf, sheath = 0) {
  let prev = null;
  for (let k = 0; k <= segs; k++) {
    const u = k / segs, s = s0 + (s1 - s0) * Math.pow(u, 0.85), F = A.at(s);
    const w = width * (1 - 0.8 * s) * (L / 5) + sheath * Math.exp(-s / 0.03), h = w * 0.7;
    const kind = sheath && s < 0.05 ? KIND.fibre : leaf[3];
    const ring = [add(F.p, F.up, h * 0.6), add(add(F.p, F.side, w), F.up, -h * 0.4), add(add(F.p, F.side, -w), F.up, -h * 0.4)];
    const nrm = [F.up, norm(add(F.side, F.up, -0.5)), norm(add(mul(F.side, -1), F.up, -0.5))];
    const ids = ring.map((p, j) => m.v(p, nrm[j], [leaf[0] * (0.6 + 0.4 * s), leaf[1], s, kind, j === 0 ? 0 : j === 1 ? 1 : -1], p, -1));
    if (prev) for (let j = 0; j < 3; j++) m.quad(prev[j], ids[j], ids[(j + 1) % 3], prev[(j + 1) % 3]);
    prev = ids;
  }
  // its tip closed
  if (prev) m.tri(prev[0], prev[1], prev[2]);
}

/** a nut: an egg of `seg` sides and four bands, its long axis along `ax` */
function nut(m, c, ax, r, ripe, seg = 7) {
  ax = norm(ax);
  const u = norm(cross(ax, Math.abs(ax[1]) > 0.9 ? [1, 0, 0] : Y)), w = cross(ax, u);
  const bands = [[-1, 0], [-0.62, 0.78], [0, 1], [0.66, 0.75], [1, 0]];
  const rows = bands.map(([z, rr], b) => {
    if (rr === 0) return [m.v(add(c, ax, z * r * 1.18), mul(ax, z), [0.5, ripe, b / 4, KIND.nut, 0], c, -1)];
    return Array.from({ length: seg }, (_, k) => {
      const a = (k / seg) * Math.PI * 2 + b * 0.3, d = add(mul(u, Math.cos(a)), w, Math.sin(a));
      // a coconut is three-sided under its husk: a faint ridge every third of the way round
      const ridge = 1 + 0.07 * Math.cos(3 * a);
      return m.v(add(add(c, ax, z * r * 1.18), d, rr * r * ridge), add(d, ax, z * 0.6), [0.5, ripe, b / 4, KIND.nut, 0], c, -1);
    });
  });
  for (let b = 0; b < rows.length - 1; b++) {
    const A = rows[b], B = rows[b + 1];
    for (let k = 0; k < seg; k++) {
      if (A.length === 1) m.tri(A[0], B[(k + 1) % seg], B[k]);
      else if (B.length === 1) m.tri(A[k], A[(k + 1) % seg], B[0]);
      else m.quad(A[k], A[(k + 1) % seg], B[(k + 1) % seg], B[k]);
    }
  }
}

/** a band round the stem (the boot, the crownshaft): rings of `sides` from y0 to y1, radius by share up it */
function band(m, axisTop, y0, y1, rad, sides, rings, kind, expo) {
  let prev = null;
  for (let r = 0; r <= rings; r++) {
    const t = r / rings, y = y0 + (y1 - y0) * t, rr = rad(t);
    const slope = (rad(Math.max(0, t - 0.02)) - rad(Math.min(1, t + 0.02))) / (0.04 * (y1 - y0));
    const ids = [];
    for (let k = 0; k <= sides; k++) {
      const a = (k / sides) * Math.PI * 2, d = [Math.cos(a), 0, Math.sin(a)];
      ids.push(m.v(add([axisTop[0], y, axisTop[2]], d, rr), norm(add(d, Y, slope)), [expo, k / sides, t, kind, 0], [axisTop[0], y, axisTop[2]], -1));
    }
    if (prev) for (let k = 0; k < sides; k++) m.quad(prev[k], ids[k], ids[k + 1], prev[k + 1]);
    prev = ids;
  }
}

/** the cheaper crowns: each side of a frond as one folded blade along `segs` pieces (dead fronds keep their kind) */
function blades(m, fr, segs, plumose = false) {
  for (const f of fr) {
    if (f.spear) continue;
    const A = f.A, dead = f.dead;
    for (const sg of [1, -1]) for (const lift of plumose ? [1, -1] : [0]) {
      let pa = null, pb = null;
      for (let k = 0; k <= segs; k++) {
        const s = 0.12 + 0.88 * (k / segs), F = A.at(s), u = (s - 0.12) / 0.88;
        const reach = f.leaf * Math.pow(Math.sin(Math.PI * (0.06 + 0.88 * u)), 0.75) * (k === segs ? 0.3 : 1);
        const down = f.alpha + f.curl * 0.35 * u, out = add(mul(F.side, sg * Math.cos(down)), F.up, -Math.sin(down) + lift * 0.55);
        const d = norm(add(out, F.tan, 0.45));
        const n = norm(add(F.up, F.side, sg * 0.35));
        const kind = dead ? KIND.deadLeaflet : KIND.leaflet, expo = f.expo + 0.3 * s;
        const a = m.v(F.p, n, [expo * 0.85, f.vary, s, kind, 0]);
        const b = m.v(add(add(F.p, d, reach), Y, -reach * f.curl * 0.3), n, [expo, f.vary, s, kind, sg]);
        if (pa !== null) m.quad(pa, a, b, pb);
        pa = a; pb = b;
      }
    }
  }
}

/** a near crown's leaflets ranked for the level of detail: an even spread through the crown (golden ratio over the
 *  order they were made, frond by frond), the long ones a little ahead of the short */
function rankLeaflets(list) {
  list.forEach((l, i) => { l.rank = Math.round(Math.min(0.999, 0.82 * ((i * PHI) % 1) + 0.18 * (1 - l.len)) * 32767); });
}

// ---------------------------------------------------------------------------------------------- the coconut palm
export function coconut() {
  const rnd = rng(20261017);
  const H = 11.2;
  // (a trace of a curve: the lean is the plant's own)
  const axis = (t) => [0.2 * t * t - 0.05 * Math.sin(2.4 * t) * t, H * t, 0.07 * Math.sin(3.1 * t) * t];
  const top = axis(1);
  const radius = (t, a, y) => {
    let r = 0.152 * (1 - 0.2 * t) + 0.165 * Math.exp(-Math.max(0, y) / 0.5) + 0.028 * Math.exp(-Math.max(0, H - y) / 0.6);
    // the foot: roots bulging out of it
    r *= 1 + 0.38 * Math.exp(-Math.max(0, y) / 0.2) * Math.pow(Math.max(0, Math.cos(7 * a + 1.3)), 2);
    // never quite round, nor even
    return r * (1 + 0.03 * Math.sin(2 * a + 0.7) + 0.018 * Math.sin(4.3 * y + 1.7 * a));
  };
  // the fronds, the youngest (the spear) first, round the crown on the golden angle, the old ones lower
  const N = 26, fr = [];
  for (let i = 0; i < N; i++) {
    const j = i / (N - 1), az = i * 2.399963 + (rnd() - 0.5) * 0.25;
    const y = top[1] + 0.32 - 0.8 * Math.pow(j, 0.9);
    const dirH = [Math.cos(az), 0, Math.sin(az)];
    const B = add([top[0], y, top[2]], dirH, 0.1 + 0.06 * j);
    if (i === 0) { fr.push({ spear: true, B, az }); continue; }
    const dead = i >= N - 2;
    const el = dead ? -1.15 - 0.2 * rnd() : 1.22 - 1.85 * Math.pow(j, 0.95) + (rnd() - 0.5) * 0.14;
    const L = (dead ? 4.2 : 3.4 + 1.9 * Math.sin(Math.PI * Math.min(1, 0.25 + j))) * (0.92 + 0.16 * rnd());
    const tipEl = dead ? -1.5 : Math.max(-1.4, el - (0.55 + 1.05 * j) * (0.85 + 0.3 * rnd()));
    const A = arch(B, az, el, tipEl, L);
    fr.push({
      A, L, dead, j, vary: rnd(),
      leaf: 0.98 * (L / 5), alpha: dead ? 1.2 : 0.52 + 0.5 * j + (rnd() - 0.5) * 0.1, curl: dead ? 1.4 : 0.45 + 0.9 * j,
      expo: 0.28 + 0.4 * (1 - j),
    });
  }

  // ---- the near crown
  const near = new Mesh(), list = [];
  // the boot: a fibrous sleeve where the fronds' bases wrap the stem
  band(near, top, top[1] - 0.75, top[1] + 0.25, (t) => 0.17 + 0.07 * Math.sin(Math.PI * t * 0.8), 10, 3, KIND.fibre, 0.15);
  for (const f of fr) {
    if (f.spear) {
      // the spear: the next frond, still folded shut, straight up from the middle
      const A = arch(f.B, f.az, 1.5, 1.42, 2.3, 8);
      let prev = null;
      for (let k = 0; k <= 6; k++) {
        const s = k / 6, F = A.at(s), w = 0.05 * (1 - s) + 0.004;
        const a = near.v(add(F.p, F.side, w), F.side, [0.6 + 0.3 * s, 0.5, s, KIND.spear, -1]);
        const b = near.v(add(F.p, F.side, -w), mul(F.side, -1), [0.6 + 0.3 * s, 0.5, s, KIND.spear, 1]);
        const c = near.v(add(F.p, F.up, w * 0.8), F.up, [0.6 + 0.3 * s, 0.5, s, KIND.spear, 0]);
        if (prev) { near.quad(prev[0], a, c, prev[2]); near.quad(prev[2], c, b, prev[1]); }
        prev = [a, b, c];
      }
      continue;
    }
    const { A, L, dead } = f;
    rachis(near, A, L, 0, 0.995, 11, 0.05, [f.expo, f.vary, 0, dead ? KIND.deadRachis : KIND.rachis], 0.07);
    const M = Math.round((dead ? 30 : 46) * Math.min(1.1, L / 5)), s0 = 0.17, s1 = 0.985;
    for (const sg of [1, -1]) {
      for (let k = 0; k < M; k++) {
        if (rnd() < (dead ? 0.16 : 0.045)) continue;                 // torn out
        const u = (k + 0.5 + (rnd() - 0.5) * 0.4) / M, s = s0 + (s1 - s0) * u, F = A.at(s);
        const len = f.leaf * Math.pow(Math.sin(Math.PI * (0.04 + 0.92 * u)), 0.72) * (1 - 0.22 * u) * (0.9 + 0.2 * rnd());
        // out to the side, forward towards the tip, and down from the rachis: the V, deeper on old fronds and at the tip
        const fw = 0.62 + (rnd() - 0.5) * 0.12, down = f.alpha + 0.28 * u + (rnd() - 0.5) * 0.12;
        const out = add(mul(F.side, sg * Math.cos(fw)), F.tan, Math.sin(fw));
        const dir = norm(add(mul(norm(out), Math.cos(down)), F.up, -Math.sin(down)));
        const curl = f.curl * (0.6 + 0.6 * u) * (0.85 + 0.3 * rnd());
        const expo = Math.min(1, f.expo + 0.42 * s);
        const l = { len: len / f.leaf, rank: 0, args: [F.p, dir, len, 0.025 * Math.sqrt(len / 0.9) * (dead ? 0.7 : 1), curl, F.tan, F.up, [expo, f.vary, 0, dead ? KIND.deadLeaflet : KIND.leaflet]] };
        list.push(l);
      }
    }
  }
  rankLeaflets(list);
  for (const l of list) leaflet(near, ...l.args, l.rank);
  // the nuts: three bunches between the frond bases, hanging under the crown on short stalks
  for (const [b, az, n] of [[0, 0.4, 9], [1, 2.6, 7], [2, 4.5, 11]]) {
    const dirH = [Math.cos(az), 0, Math.sin(az)], ripe = [0.15, 0.55, 0.85][b];
    const root = add([top[0], top[1] - 0.25, top[2]], dirH, 0.15), c = add(add(root, dirH, 0.32), Y, -0.42);
    // (its stalk: a rachis 2.5 cm across, the width not scaled by a frond's length)
    const tan = norm(sub(c, root)), side = norm(cross(Y, dirH)), stalk = { at: (s) => ({ p: lerp(root, c, s), tan, up: norm(cross(tan, side)), side }) };
    rachis(near, stalk, 5, 0, 1, 3, 0.025, [0.3, ripe, 0, KIND.fibre]);
    for (let k = 0; k < n; k++) {
      const a = k * 2.399963 + b, rr = 0.1 + 0.16 * Math.sqrt((k + 0.5) / n);
      const p = add(add(c, [Math.cos(a) * rr, 0, Math.sin(a) * rr]), Y, -0.1 * Math.sqrt(k / n) + (rnd() - 0.5) * 0.08);
      nut(near, p, add(sub(p, root), [rnd() - 0.5, -0.4, rnd() - 0.5], 0.4), 0.125 * (0.9 + 0.2 * rnd()), Math.min(1, ripe + (rnd() - 0.5) * 0.25));
    }
  }

  // ---- the cheaper crowns, from the same fronds (the dead ones among them), the boot as a few faces
  const mid = new Mesh(), far = new Mesh();
  band(mid, top, top[1] - 0.6, top[1] + 0.2, (t) => 0.18 + 0.05 * t, 6, 1, KIND.fibre, 0.15);
  blades(mid, fr.filter((f, i) => !f.spear && (i % 2 === 1 || f.dead || f.j < 0.25)), 4);
  blades(far, fr.filter((f, i) => !f.spear && i % 3 === 1), 2);

  return {
    H, near, mid, far,
    stemNear: stemMesh(axis, H, radius, 46, 16, 0.55),
    stemFar: stemMesh(axis, H, (t, a, y) => radius(t, 0, y), 6, 6, 0.55),
  };
}

// ---------------------------------------------------------------------------------------------- the royal palm
export function royal() {
  const rnd = rng(19911019);
  const H = 12.6, CS = 2.2;
  const axis = (t) => [0.05 * Math.sin(2.2 * t) * t, H * t, 0.03 * Math.sin(1.7 * t) * t];
  const top = axis(1);
  const radius = (t, a, y) => {
    // a slight flare at the foot, the swelling of its middle, the slow taper up to the crownshaft
    const r = 0.255 + 0.07 * Math.exp(-(((y - 6.2) / 2.8) ** 2)) - 0.025 * (y / H) + 0.14 * Math.exp(-Math.max(0, y) / 0.55);
    return r * (1 + 0.012 * Math.sin(2 * a + 0.4) + 0.025 * Math.exp(-Math.max(0, y) / 0.25) * Math.max(0, Math.cos(9 * a)));
  };
  const shaftTop = top[1] + CS;
  const N = 16, fr = [];
  for (let i = 0; i < N; i++) {
    const j = i / (N - 1), az = i * 2.399963 + (rnd() - 0.5) * 0.2;
    const dirH = [Math.cos(az), 0, Math.sin(az)];
    const B = add([top[0], shaftTop - 0.15 - 0.35 * Math.pow(j, 1.2), top[2]], dirH, 0.18);
    const hang = i >= N - 2;
    const el = hang ? -1.2 - 0.15 * rnd() : 1.38 - 1.9 * Math.pow(j, 1.05) + (rnd() - 0.5) * 0.12;
    const L = (hang ? 3.8 : 3.8 + 0.9 * Math.sin(Math.PI * Math.min(1, 0.3 + j))) * (0.93 + 0.14 * rnd());
    const tipEl = hang ? -1.52 : Math.max(-1.5, el - (1.5 + 0.9 * j) * (0.9 + 0.2 * rnd()));
    fr.push({ A: arch(B, az, el, tipEl, L), L, dead: false, hang, j, vary: rnd(), leaf: 0.86 * (L / 4), alpha: 0.12 + 0.3 * j, curl: 0.7 + 0.7 * j, expo: 0.3 + 0.45 * (1 - j) });
  }
  const shaftR = (t) => 0.265 + 0.05 * Math.sin(Math.PI * Math.min(1, t * 2.2)) * (1 - t) - 0.06 * t;

  const near = new Mesh(), list = [];
  band(near, top, top[1] - 0.02, shaftTop, shaftR, 16, 9, KIND.shaft, 0.55);
  for (const f of fr) {
    const { A, L } = f;
    rachis(near, A, L, 0, 0.995, 11, 0.042, [f.expo, f.vary, 0, KIND.rachis], 0.05);
    const M = Math.round(42 * Math.min(1.1, L / 4)), s0 = 0.12, s1 = 0.985;
    for (const sg of [1, -1]) {
      for (let k = 0; k < M; k++) {
        if (rnd() < 0.03) continue;
        const u = (k + 0.5 + (rnd() - 0.5) * 0.35) / M, s = s0 + (s1 - s0) * u, F = A.at(s);
        const len = f.leaf * Math.pow(Math.sin(Math.PI * (0.05 + 0.9 * u)), 0.6) * (0.9 + 0.2 * rnd());
        // two ranks: one leaflet rises out of the frond's plane, the next falls below it (the feathery crown)
        const rank2 = k % 2 === 0 ? 1 : -1;
        const fw = 0.5 + (rnd() - 0.5) * 0.15, rise = rank2 * (0.55 + 0.15 * rnd()) - f.alpha - 0.2 * u;
        const out = norm(add(mul(F.side, sg * Math.cos(fw)), F.tan, Math.sin(fw)));
        const dir = norm(add(mul(out, Math.cos(rise)), F.up, Math.sin(rise)));
        const curl = f.curl * (0.6 + 0.7 * u) * (0.85 + 0.3 * rnd());
        list.push({ len: len / f.leaf, rank: 0, args: [F.p, dir, len, 0.022 * Math.sqrt(len / 0.8), curl, F.tan, F.up, [Math.min(1, f.expo + 0.4 * s), f.vary, 0, KIND.leaflet]] });
      }
    }
  }
  rankLeaflets(list);
  for (const l of list) leaflet(near, ...l.args, l.rank);

  const mid = new Mesh(), far = new Mesh();
  band(mid, top, top[1] - 0.02, shaftTop, shaftR, 8, 3, KIND.shaft, 0.55);
  blades(mid, fr.filter((f, i) => i % 4 !== 2), 4, true);
  band(far, top, top[1] - 0.02, shaftTop, shaftR, 6, 1, KIND.shaft, 0.55);
  blades(far, fr.filter((f, i) => i % 2 === 0), 2);

  return {
    H, near, mid, far,
    stemNear: stemMesh(axis, H, radius, 40, 16, 0),
    stemFar: stemMesh(axis, H, (t, a, y) => radius(t, 0, y), 8, 7, 0),
  };
}

// ---------------------------------------------------------------------------------------------- packed
/** the models' measures for the code that never loads the models (src/veg/models.gen.ts): height, the crown as an
 *  ellipsoid, and the trunk's length (where a plant's bend ends and its crown rides on: a palm's stem, a tree's crown
 *  base) */
export function modelInfoTs(species) {
  const trunk = (s) => s.trunk ?? Math.round(Math.max(0.25 * s.height, s.crown.centre[1] - s.crown.radii[1]) * 1000) / 1000;
  return `// Generated by tools/veg/bake.mjs (the palms by tools/veg/palmpatch.mjs): each model's height, its crown as an ellipsoid
// and its trunk's length (metres at scale 1), in the order of VEG_MODELS (src/veg/species.ts). Do not edit by hand.
export const VEG_MODEL_INFO: readonly { name: string; height: number; trunk: number; centre: readonly [number, number, number]; radii: readonly [number, number, number] }[] = [
${species.map((s) => `  { name: '${s.name}', height: ${s.height}, trunk: ${trunk(s)}, centre: [${s.crown.centre.join(', ')}], radii: [${s.crown.radii.join(', ')}] },`).join('\n')}
];
`;
}

/** the sections a palm's parts take in public/veg/models.bin, and its entry in the models' list. `unit`: positions in
 *  1 / unit m */
export function palmSections(name, p, unit) {
  const sec = {}, i16 = (v) => Math.max(-32767, Math.min(32767, Math.round(v)));
  const pn = (key, P, N, w = () => 0) => {
    const n = P.length / 3, A = new Int16Array(n * 4), B = new Int8Array(n * 4);
    for (let i = 0; i < n; i++) {
      for (let k = 0; k < 3; k++) { A[i * 4 + k] = i16(P[i * 3 + k] * unit); B[i * 4 + k] = Math.max(-127, Math.min(127, Math.round(N[i * 3 + k] * 127))); }
      A[i * 4 + 3] = w(i);
    }
    sec[`${key}_pos`] = A; sec[`${key}_nrm`] = B;
  };
  const ix = (key, I, n) => { if (n > 65535) throw new Error(`${key}: ${n} vertices, over 16-bit indices`); sec[`${key}_idx`] = Uint16Array.from(I); };
  const crown = (key, m, near) => {
    pn(key, m.P, m.N, near ? (i) => m.R[i] : undefined);
    sec[`${key}_leaf`] = Uint8Array.from(m.L);
    if (near) {
      const C = new Int16Array(m.verts * 4);
      for (let i = 0; i < m.verts; i++) for (let k = 0; k < 3; k++) C[i * 4 + k] = i16(m.C[i * 3 + k] * unit);
      sec[`${key}_card`] = C;
    }
    ix(key, m.I, m.verts);
    return { verts: m.verts, tris: m.tris };
  };
  const stem = (key, s) => {
    pn(key, s.P, s.N);
    sec[`${key}_uv`] = Float32Array.from(s.UV);
    sec[`${key}_ao`] = Uint8Array.from(s.A);
    ix(key, s.I, s.verts);
    return { verts: s.verts, tris: s.tris };
  };
  const parts = {
    canopy: crown(`${name}_canopy`, p.near, true), crownMid: crown(`${name}_crownMid`, p.mid, false), crownFar: crown(`${name}_crownFar`, p.far, false),
    trunkMid: stem(`${name}_trunkMid`, p.stemNear), trunkFar: stem(`${name}_trunkFar`, p.stemFar),
  };
  // the crown as an ellipsoid (the far impostor's), from the near crown's fronds; the height of the whole plant
  const b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity], P = p.near.P;
  for (let i = 0; i < P.length / 3; i++) for (let k = 0; k < 3; k++) { b[k] = Math.min(b[k], P[i * 3 + k]); b[3 + k] = Math.max(b[3 + k], P[i * 3 + k]); }
  const r4 = (v) => Math.round(v * 1000) / 1000;
  const info = {
    name, leafCrown: false, frond: true, nearFronds: true, parts, height: r4(b[4]), trunk: r4(p.H),
    crown: { centre: [r4((b[0] + b[3]) / 2), r4((b[1] + b[4]) / 2), r4((b[2] + b[5]) / 2)], radii: [r4((b[3] - b[0]) / 2), r4((b[4] - b[1]) / 2), r4((b[5] - b[2]) / 2)] },
  };
  return { sec, info };
}
