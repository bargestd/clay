// The placed shoes' frame (import.mjs): a source as read (read.mjs) stood in the shoe's own frame, each shoe of it
// apart. Nothing about its shape changes: the whole file is turned and scaled as one (its unit to metres), and each
// shoe of a pair is then turned about the vertical and moved, rigidly, so that it stands on y = 0 with its toes along
// +z, its back at z = 0 and its middle across at x = 0. +x is the wearer's left (Clay's frame: X the person's left,
// Y up, Z forward), so a left shoe's outer side is at +x.
//   - up: sources.json `frame.up` (an axis and its sign, after `frame.rotate` in degrees about x, y, z), else the
//     axis the file is shortest along, the way whose bottom slab has the larger footprint (a sole, not a collar);
//   - the unit: metres, decimetres, centimetres, millimetres or inches, whichever makes a shoe 27 cm long (only for its
//     measures: the fit sizes a shoe to the foot);
//   - the pair: split at the widest empty gap across the floor plan (36 ways), or one shoe (`frame.single`: 'L' or 'R',
//     the foot it is for, mirrored for the other);
//   - each shoe's length: its floor plan's main axis, toward the toes the end that is lower (a heel's counter, collar
//     or block is at the back) and wider (the forefoot), unless `frame.toes` says (+1 as found, -1 the other way);
//   - left and right: the shoe on the +x side of the pair's mean forward is the left, unless `frame.swap`; a pair of
//     two copies of one shoe (`frame.mirrorOf`: the side both are for, read from their arch and toe box) keeps that
//     one and mirrors it for the other foot.
// A part listed in `frame.drop` (its index in the source's parts) is left out: the Mary Janes' file holds the pair
// three times. The length found, each shoe is turned onto the line from its heel's middle to its ball's middle
// (shoe.ts heelBallAxis), as the foot's frame is found, so a shoe faces where its foot does. Each shoe stood is read
// for the report (readShoe): which foot it is for by its shape, and whether its toes are at its front.
import '../../ts_hooks.mjs';
import { here } from '../../../clay.mjs';

const { heelBallAxis } = await import(new URL(`file://${here('src/human/wardrobe/shoes/shoe.ts')}`).href);

/** the way a model's up maps to +y: each maps (x, y, z) */
const FRAMES = {
  '+y': (p) => [p[0], p[1], p[2]], '-y': (p) => [p[0], -p[1], -p[2]],
  '+z': (p) => [p[0], p[2], -p[1]], '-z': (p) => [p[0], -p[2], p[1]],
  '+x': (p) => [-p[1], p[0], p[2]], '-x': (p) => [p[1], -p[0], p[2]],
};
const UNITS = [[1, 'm'], [0.1, 'dm'], [0.01, 'cm'], [0.001, 'mm'], [0.0254, 'in']];
const SHOE = 0.27;

function hullArea(pts) {
  if (pts.length < 3) return 0;
  const p = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const crs = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo = [], hi = [];
  for (const q of p) { while (lo.length >= 2 && crs(lo.at(-2), lo.at(-1), q) <= 0) lo.pop(); lo.push(q); }
  for (const q of p.reverse()) { while (hi.length >= 2 && crs(hi.at(-2), hi.at(-1), q) <= 0) hi.pop(); hi.push(q); }
  const h = lo.slice(0, -1).concat(hi.slice(0, -1));
  let a = 0;
  for (let i = 0; i < h.length; i++) { const u = h[i], v = h[(i + 1) % h.length]; a += u[0] * v[1] - v[0] * u[1]; }
  return Math.abs(a) / 2;
}

/** a rotation by Euler degrees about x, then y, then z */
function euler([rx, ry, rz]) {
  const r = (d) => (d * Math.PI) / 180, [a, b, c] = [r(rx), r(ry), r(rz)];
  return (p) => {
    let [x, y, z] = p;
    [y, z] = [y * Math.cos(a) - z * Math.sin(a), y * Math.sin(a) + z * Math.cos(a)];
    [x, z] = [x * Math.cos(b) + z * Math.sin(b), -x * Math.sin(b) + z * Math.cos(b)];
    [x, y] = [x * Math.cos(c) - y * Math.sin(c), x * Math.sin(c) + y * Math.cos(c)];
    return [x, y, z];
  };
}

/** the turn taking unit-ish `u` to +y the shortest way (Rodrigues) */
function toY(u) {
  const l = Math.hypot(...u), a = u.map((x) => x / l), k = [-a[2], 0, a[0]], s = Math.hypot(k[0], k[2]), c = a[1];
  if (s < 1e-9) return c > 0 ? (p) => p : (p) => [p[0], -p[1], -p[2]];
  const n = [k[0] / s, 0, k[2] / s];
  return (p) => {
    const d = n[0] * p[0] + n[2] * p[2], x = [n[1] * p[2] - n[2] * p[1], n[2] * p[0] - n[0] * p[2], n[0] * p[1] - n[1] * p[0]];
    return [0, 1, 2].map((i) => p[i] * c + x[i] * s + n[i] * d * (1 - c));
  };
}

function upOf(P) {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const p of P) for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], p[a]); hi[a] = Math.max(hi[a], p[a]); }
  const ext = hi.map((h, a) => h - lo[a]), name = 'xyz'[ext.indexOf(Math.min(...ext))];
  const score = {};
  for (const sg of ['+', '-']) {
    const f = FRAMES[sg + name], Q = P.map(f);
    let y0 = Infinity, y1 = -Infinity;
    for (const q of Q) { y0 = Math.min(y0, q[1]); y1 = Math.max(y1, q[1]); }
    score[sg] = hullArea(Q.filter((q) => q[1] < y0 + 0.06 * (y1 - y0)).map((q) => [q[0], q[2]]));
  }
  return score['+'] >= score['-'] ? `+${name}` : `-${name}`;
}

/** the widest empty gap across the floor plan (two shoes of a pair are about the same: the cut in the middle half) */
function split(P, minGap) {
  let best = null;
  for (let k = 0; k < 36; k++) {
    const a = (k / 36) * Math.PI, d = [Math.cos(a), 0, Math.sin(a)];
    const u = P.map((p) => p[0] * d[0] + p[2] * d[2]).sort((x, y) => x - y), n = u.length;
    for (let i = Math.floor(0.25 * n); i < Math.ceil(0.75 * n); i++) {
      const g = u[i + 1] - u[i];
      if (g > minGap && (!best || g > best.gap)) best = { dir: d, at: (u[i] + u[i + 1]) / 2, gap: g };
    }
  }
  return best;
}

/**
 * The source `m` (read.mjs readSource) in the shoe's frame: { unit, up, shoes: [{ side: 'L' | 'R', mirrored, pos,
 * nrm, uv, tri, mat, part, lengthM, report }] } (one a foot: a single shoe given mirrored as the other). `frame` is
 * the source's sources.json `frame`.
 */
export function standShoes(m, frame = {}) {
  const drop = new Set(frame.drop ?? []);
  // (the triangles kept, and the vertices they use)
  const keepT = [];
  for (let t = 0; t < m.tri.length / 3; t++) if (!drop.has(m.part[t])) keepT.push(t);
  const used = new Int32Array(m.pos.length / 3).fill(-1), verts = [];
  for (const t of keepT) for (let k = 0; k < 3; k++) { const v = m.tri[3 * t + k]; if (used[v] < 0) { used[v] = verts.length; verts.push(v); } }
  const pre = frame.rotate ? euler(frame.rotate) : (p) => p;
  const P0 = verts.map((v) => pre([m.pos[3 * v], m.pos[3 * v + 1], m.pos[3 * v + 2]]));
  // (a file made at a slant, the striped pump's: its up as a vector, turned onto +y the shortest way)
  const up = frame.upVector ? `(${frame.upVector.join(', ')})` : frame.up ?? upOf(P0), F = frame.upVector ? toY(frame.upVector) : FRAMES[up];
  let P = P0.map(F);
  const N = verts.map((v) => F(pre([m.nrm[3 * v], m.nrm[3 * v + 1], m.nrm[3 * v + 2]])));
  // the unit, from a shoe's length: the pair's split found at the file's scale (its gap a share of its size)
  let ext = 0;
  for (const d of [[1, 0, 0], [0, 0, 1]]) { let lo = Infinity, hi = -Infinity; for (const p of P) { const u = p[0] * d[0] + p[2] * d[2]; lo = Math.min(lo, u); hi = Math.max(hi, u); } ext = Math.max(ext, hi - lo); }
  const cut = frame.single ? null : split(P, 0.025 * ext);
  const shoeOf = new Uint8Array(P.length);
  if (cut) P.forEach((p, i) => { shoeOf[i] = p[0] * cut.dir[0] + p[2] * cut.dir[2] > cut.at ? 1 : 0; });
  const count = cut ? 2 : 1;
  const shoes = [];
  for (let s = 0; s < count; s++) {
    const idx = [];
    for (let i = 0; i < P.length; i++) if (shoeOf[i] === s) idx.push(i);
    let cx = 0, cz = 0;
    for (const i of idx) { cx += P[i][0]; cz += P[i][2]; }
    cx /= idx.length; cz /= idx.length;
    let sxx = 0, sxz = 0, szz = 0;
    for (const i of idx) { const dx = P[i][0] - cx, dz = P[i][2] - cz; sxx += dx * dx; sxz += dx * dz; szz += dz * dz; }
    const th = 0.5 * Math.atan2(2 * sxz, sxx - szz);
    let ax = [Math.cos(th), 0, Math.sin(th)];
    // toward the toes: the end that is lower and wider (a share of the length at each end)
    const score = (a) => {
      const lat = [-a[2], 0, a[0]];
      const us = idx.map((i) => (P[i][0] - cx) * a[0] + (P[i][2] - cz) * a[2]);
      const u0 = Math.min(...us), u1 = Math.max(...us), L = u1 - u0;
      let y0 = Infinity, y1 = -Infinity;
      for (const i of idx) { y0 = Math.min(y0, P[i][1]); y1 = Math.max(y1, P[i][1]); }
      const end = (front) => {
        let top = -Infinity, lo = Infinity, hi = -Infinity;
        idx.forEach((i, k) => {
          if (front ? us[k] < u1 - 0.25 * L : us[k] > u0 + 0.25 * L) return;
          top = Math.max(top, P[i][1]);
          const l = P[i][0] * lat[0] + P[i][2] * lat[2];
          lo = Math.min(lo, l); hi = Math.max(hi, l);
        });
        return { top, width: hi - lo };
      };
      const f = end(true), b = end(false), W = Math.max(f.width, b.width);
      return { score: (b.top - f.top) / (y1 - y0) + (0.5 * (f.width - b.width)) / W, back: b, front: f };
    };
    const sc = score(ax);
    if (sc.score < 0) ax = [-ax[0], 0, -ax[2]];
    if (frame.toes === -1) ax = [-ax[0], 0, -ax[2]];
    // (onto the heel's middle to the ball's middle, as the foot's frame: its outline from above)
    const hb = heelBallAxis(idx.flatMap((i) => [P[i][0], P[i][2]]), [ax[0], ax[2]]);
    ax = [hb[0], 0, hb[1]];
    shoes.push({ idx, centre: [cx, 0, cz], ax, toeScore: +Math.abs(sc.score).toFixed(3) });
  }
  // (a pair stands side by side in its file, both toes one way: one found the other way round is turned to agree with
  // the other, the one whose front half is the wider by more (a forefoot is wider than a heel). The clogs' toes were
  // found both ways, the wrong one by the larger score)
  if (count === 2 && shoes[0].ax[0] * shoes[1].ax[0] + shoes[0].ax[2] * shoes[1].ax[2] < 0) {
    const frontWide = (s) => {
      const lat = [-s.ax[2], 0, s.ax[0]], w = [[Infinity, -Infinity], [Infinity, -Infinity]];
      for (const i of s.idx) {
        const u = (P[i][0] - s.centre[0]) * s.ax[0] + (P[i][2] - s.centre[2]) * s.ax[2], l = P[i][0] * lat[0] + P[i][2] * lat[2], h = w[u > 0 ? 0 : 1];
        h[0] = Math.min(h[0], l); h[1] = Math.max(h[1], l);
      }
      return (w[0][1] - w[0][0]) / (w[1][1] - w[1][0]);
    };
    const weak = frontWide(shoes[0]) < frontWide(shoes[1]) ? shoes[0] : shoes[1];
    weak.ax = [-weak.ax[0], 0, -weak.ax[2]];
  }
  // left and right: facing the pair's mean forward, the left on the +x side (the wearer's left)
  if (count === 2) {
    const f = [shoes[0].ax[0] + shoes[1].ax[0], 0, shoes[0].ax[2] + shoes[1].ax[2]], left = [f[2], 0, -f[0]];
    // (left: +x when the toes are +z: the lateral (x) of a forward (0, 0, 1) is (1, 0, 0) = (f.z, 0, -f.x))
    const l0 = shoes[0].centre[0] * left[0] + shoes[0].centre[2] * left[2], l1 = shoes[1].centre[0] * left[0] + shoes[1].centre[2] * left[2];
    if ((l0 < l1) !== !!frame.swap) shoes.reverse();
  }
  // each shoe stood: turned about y so its toes are +z, on y = 0, its back at z = 0, its middle across at x = 0, in
  // metres; the triangles kept with their own corners (a mirrored one's last two swapped)
  const out = [];
  const tris = (s) => {
    const sel = new Set(s.idx), T = [];
    for (const t of keepT) {
      const a = used[m.tri[3 * t]], b = used[m.tri[3 * t + 1]], c = used[m.tri[3 * t + 2]];
      if (sel.has(a) && sel.has(b) && sel.has(c)) T.push(t);
    }
    return T;
  };
  let unit = null;
  const emit = (s, side, mirror) => {
    const a = s.ax, sgn = mirror ? -1 : 1;
    // the shoe's own frame: z along a, x across (+x the wearer's left of a shoe pointing +z), y up
    const toShoe = (p) => [sgn * (p[0] * a[2] - p[2] * a[0]), p[1], p[0] * a[0] + p[2] * a[2]];
    const Q = s.idx.map((i) => toShoe(P[i])), Nq = s.idx.map((i) => toShoe(N[i]));
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (const q of Q) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], q[k]); hi[k] = Math.max(hi[k], q[k]); }
    if (!unit) {
      const len = hi[2] - lo[2];
      unit = frame.unit ? UNITS.find((u) => u[1] === frame.unit) : UNITS.reduce((b, u) => (Math.abs(Math.log((len * u[0]) / SHOE)) < Math.abs(Math.log((len * b[0]) / SHOE)) ? u : b));
    }
    const k = unit[0], mid = (lo[0] + hi[0]) / 2;
    const at = new Map(s.idx.map((i, j) => [i, j]));
    const pos = new Float32Array(3 * Q.length), nrm = new Float32Array(3 * Q.length), uv = new Float32Array(2 * Q.length);
    Q.forEach((q, j) => {
      pos[3 * j] = (q[0] - mid) * k; pos[3 * j + 1] = (q[1] - lo[1]) * k; pos[3 * j + 2] = (q[2] - lo[2]) * k;
      const n = Nq[j];
      nrm[3 * j] = n[0]; nrm[3 * j + 1] = n[1]; nrm[3 * j + 2] = n[2];
      const v = verts[s.idx[j]];
      uv[2 * j] = m.uv[2 * v]; uv[2 * j + 1] = m.uv[2 * v + 1];
    });
    const T = tris(s), tri = new Uint32Array(3 * T.length), mat = new Uint16Array(T.length), part = new Uint16Array(T.length);
    // (a turn about y keeps the winding; a mirror turns it)
    T.forEach((t, j) => {
      const c = [at.get(used[m.tri[3 * t]]), at.get(used[m.tri[3 * t + 1]]), at.get(used[m.tri[3 * t + 2]])];
      tri.set(mirror ? [c[0], c[2], c[1]] : c, 3 * j);
      mat[j] = m.mat[t]; part[j] = m.part[t];
    });
    out.push({ side, mirrored: mirror, pos, nrm, uv, tri, mat, part, size: hi.map((h, i) => +((h - lo[i]) * k).toFixed(4)), toeScore: s.toeScore, ...readShoe(pos) });
  };
  // (a pair of two copies of one shoe, `frame.mirrorOf` the side they are both for: that one kept, mirrored for the
  // other foot)
  if (count === 2 && frame.mirrorOf) {
    const k = frame.mirrorOf === 'L' ? 0 : 1;
    emit(shoes[k], frame.mirrorOf, false);
    emit(shoes[k], frame.mirrorOf === 'L' ? 'R' : 'L', true);
  } else if (count === 2) { emit(shoes[0], 'L', false); emit(shoes[1], 'R', false); }
  else {
    const own = frame.single ?? 'L';
    emit(shoes[0], own, false);
    emit(shoes[0], own === 'L' ? 'R' : 'L', true);
  }
  out.sort((x, y) => (x.side < y.side ? -1 : 1));
  return { unit: unit[1], up, pair: count === 2, shoes: out };
}

/**
 * How a stood shoe reads by its shape (`pos` in its frame: toes +z, +x the wearer's left), for the import's report:
 * `hand` + a left shoe's, − a right's (its toe tip and the narrowing of its waist on the inside: a left shoe's at −x;
 * near 0 a shoe the same both sides, a pump's, a slip-on's), and `front` its front half's width over its back half's
 * (under 1: its toes may be at its back; a forefoot is wider than a heel)
 */
export function readShoe(pos) {
  const n = pos.length / 3;
  let x0 = Infinity, x1 = -Infinity, z1 = -Infinity, y1 = -Infinity;
  for (let v = 0; v < n; v++) { x0 = Math.min(x0, pos[3 * v]); x1 = Math.max(x1, pos[3 * v]); z1 = Math.max(z1, pos[3 * v + 2]); y1 = Math.max(y1, pos[3 * v + 1]); }
  const W = x1 - x0, mid = (x0 + x1) / 2;
  let tx = 0, tn = 0;
  for (let v = 0; v < n; v++) if (pos[3 * v + 2] > 0.96 * z1) { tx += pos[3 * v]; tn++; }
  // (the low outline's span across between two shares of the length)
  const span = (a, b) => {
    let lo = Infinity, hi = -Infinity;
    for (let v = 0; v < n; v++) { const z = pos[3 * v + 2] / z1; if (z >= a && z < b && pos[3 * v + 1] < 0.25 * y1) { lo = Math.min(lo, pos[3 * v]); hi = Math.max(hi, pos[3 * v]); } }
    return hi > lo ? [lo, hi] : [mid, mid];
  };
  const waist = span(0.38, 0.55), fore = span(0.62, 0.8), heel = span(0.05, 0.25);
  const tip = (tx / tn - mid) / W, inMed = (waist[0] - Math.min(fore[0], heel[0])) / W, inLat = (Math.max(fore[1], heel[1]) - waist[1]) / W;
  const hand = -tip + ((waist[0] + waist[1]) / 2 - mid) / W + (inMed - inLat);
  // (the widest across in each half, at any height)
  let fw = [Infinity, -Infinity], bw = [Infinity, -Infinity];
  for (let v = 0; v < n; v++) { const w = pos[3 * v + 2] > 0.5 * z1 ? fw : bw; w[0] = Math.min(w[0], pos[3 * v]); w[1] = Math.max(w[1], pos[3 * v]); }
  return { hand: +hand.toFixed(3), front: +((fw[1] - fw[0]) / (bw[1] - bw[0])).toFixed(3) };
}
