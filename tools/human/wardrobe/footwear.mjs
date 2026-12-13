// The footwear alignment (Phase G3, ADR-0023; Phase H's importer reuses it for shoes): a shoe model, in whatever frame
// and unit it was made, put in the fit's flat frame on a reference body. The flat frame is the shoe as worn over the
// body's own foot standing flat in the rest: the insole's heel seat and ball level on the foot's bottom, the heel block
// (if any) hanging below to the shoe's ground, the forefoot flat under the toes as it was made (the shoe broken at the
// ball as a foot is). The wasm's footwear solver then pitches the foot until the shoe stands level and bends the shoe's
// forefoot back at the ball by as much (categories::footwear).
//
//   1. up: the axis the model is shortest along, the way whose bottom slab has the larger footprint (a sole, not a
//      collar);
//   2. units: metres, centimetres, millimetres or inches, whichever makes the model a shoe's length;
//   3. the pair: split at the widest empty gap across the floor plan (a single shoe is mirrored for the other foot);
//   4. each shoe's length: the floor plan's main axis, forward the way the shoe is wider (the forefoot);
//   5. the insole: along the length, the first surface going up out of the sole with room above it (a ray from below
//      at each station); its heel seat and ball give the foot's pitch inside the shoe as it was made; the part behind the
//      ball is turned out about it by that pitch (blended over `BREAK` either side), the forefoot left;
//   6. placed: yawed onto the reference foot's heel-to-toe line, scaled to the foot's length plus `EASE`, the back
//      `BACK` behind the heel, the insole at the ball on the foot's bottom there, centred across the foot;
//   7. the sole: what lies under the insole (2 mm over it), a rigid group a side (1 the left, 2 the right); a shoe
//      placed here (not made on the reference's feet: every artist shoe) is worn as a shell, the whole of it the side's
//      rigid group, scaled along the foot as the sole is (categories::footwear::sole_shape): an upper made as a shell
//      over another foot, pushed out of this one as cloth, crumpled (the Airmax, MakeHuman's sneakers, Phase I);
//      a solid shoe (one closed shell, no inside: a low-poly pack's) has its insole taken as its underside plus
//      SOLID_SOLE and is scaled about the ball until it holds the foot (ENCLOSE_*);
//   8. a pair made on the reference's own feet (its box, as the file is, holds both feet's heels and toe tips) is left as
//      it was made, in its own frame and unit, its sides and soles found as above: it is in the flat frame already,
//      its own ease and last kept (Phase H's procedural shoes; a drive shoe is never there). The placing's median
//      move is reported.
//
// A file is data: nothing in it runs. The model's own measures (its heel, its pitch, its unit) are reported.
import { add, sub, mul, dot, cross, unit, vget } from './vec.mjs';

/** the shoe's length over the foot's (heel landmark to toe tip), m */
export const EASE = 0.015;
/** the shoe's back behind the heel landmark, m */
export const BACK = 0.006;
/** categories/footwear.rs BREAK: the ball's break's half-width (m) */
export const BREAK = 0.015;
/** a solid shoe's sole: its insole this share of its length over its underside (≈1 cm on a sneaker) */
export const SOLID_SOLE = 0.045;
/** a solid shell's enclosing: the foot's skin outside it at most this share, the shell scaled by ENCLOSE_STEP up to
 *  ENCLOSE_MAX; the skin counted under the shell's top less ENCLOSE_TOP (m: the ankle above a low collar is out) */
/** a shell's sides over the foot's (m), checked from SHELL_FROM to SHELL_TO of the foot's length; widened at most
 *  SHELL_WIDE_MAX */
export const SHELL_SIDE = 0.004, SHELL_FROM = 0.15, SHELL_TO = 0.85, SHELL_WIDE_MAX = 1.35, SHELL_REACH = 0.08, SHELL_HIGH = 0.035;
export const ENCLOSE_OUT = 0.01, ENCLOSE_STEP = 0.02, ENCLOSE_MAX = 1.3, ENCLOSE_TOP = 0.015;
const UNITS = [[1, 'm'], [0.01, 'cm'], [0.001, 'mm'], [0.0254, 'in']];
const SHOE = 0.27;

/** the 2D convex hull's area of points [a, b] */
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

/** the frames a model may have been made in: each maps (x, y, z) to Y-up */
const FRAMES = {
  '+y': (p) => [p[0], p[1], p[2]], '-y': (p) => [p[0], -p[1], -p[2]],
  '+z': (p) => [p[0], p[2], -p[1]], '-z': (p) => [p[0], -p[2], p[1]],
  '+x': (p) => [-p[1], p[0], p[2]], '-x': (p) => [p[1], -p[0], p[2]],
};

/** the up axis: shortest, the bottom slab the wider */
function upOf(pos) {
  const n = pos.length / 3, lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let v = 0; v < n; v++) for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], pos[3 * v + a]); hi[a] = Math.max(hi[a], pos[3 * v + a]); }
  const ext = hi.map((h, a) => h - lo[a]), a = ext.indexOf(Math.min(...ext)), name = 'xyz'[a];
  const score = {};
  for (const sg of ['+', '-']) {
    const f = FRAMES[sg + name], P = [];
    for (let v = 0; v < n; v++) P.push(f(vget(pos, v)));
    let y0 = Infinity, y1 = -Infinity;
    for (const p of P) { y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }
    const slab = 0.06 * (y1 - y0);
    score[sg] = hullArea(P.filter((p) => p[1] < y0 + slab).map((p) => [p[0], p[2]]));
  }
  return score['+'] >= score['-'] ? `+${name}` : `-${name}`;
}

/** the widest empty gap across the floor plan, over 36 directions: { dir, at } or null (one shoe) */
function split(P, minGap) {
  let best = null;
  for (let k = 0; k < 36; k++) {
    const a = (k / 36) * Math.PI, d = [Math.cos(a), 0, Math.sin(a)];
    const u = P.map((p) => dot(p, d)).sort((x, y) => x - y), n = u.length;
    // two shoes of a pair are about the same (a sandal's strap and its sole are not a pair)
    for (let i = Math.floor(0.25 * n); i < Math.ceil(0.75 * n); i++) {
      const g = u[i + 1] - u[i];
      if (g > minGap && (!best || g > best.gap)) best = { dir: d, at: (u[i] + u[i + 1]) / 2, gap: g };
    }
  }
  return best;
}

/** a ray up from below through triangles (brute force over those whose floor plan holds the point): the hits'
 *  heights and whether each surface faces up, lowest first */
function hitsUp(P, T, x, z) {
  const out = [];
  for (let t = 0; t < T.length; t += 3) {
    const a = P[T[t]], b = P[T[t + 1]], c = P[T[t + 2]];
    if (x < Math.min(a[0], b[0], c[0]) || x > Math.max(a[0], b[0], c[0]) || z < Math.min(a[2], b[2], c[2]) || z > Math.max(a[2], b[2], c[2])) continue;
    // barycentrics in the floor plan
    const d = (b[0] - a[0]) * (c[2] - a[2]) - (c[0] - a[0]) * (b[2] - a[2]);
    if (Math.abs(d) < 1e-14) continue;
    const u = ((x - a[0]) * (c[2] - a[2]) - (c[0] - a[0]) * (z - a[2])) / d, w = ((b[0] - a[0]) * (z - a[2]) - (x - a[0]) * (b[2] - a[2])) / d;
    if (u < 0 || w < 0 || u + w > 1) continue;
    const y = a[1] + u * (b[1] - a[1]) + w * (c[1] - a[1]);
    const ny = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]);
    out.push({ y, up: ny > 0 });
  }
  return out.sort((p, q) => p.y - q.y);
}

/** the insole's height at (x, z): the first surface out of the sole going up with `room` above it, no higher than
 *  `reach` over the shoe's bottom there (a shell with no insole made: its upper's top is not one; then the bottom plus
 *  `fallback`) */
function insoleAt(P, T, x, z, room, reach, fallback) {
  const h = hitsUp(P, T, x, z);
  if (!h.length) return null;
  for (let i = 0; i < h.length; i++) {
    if (!h[i].up || h[i].y - h[0].y > reach) continue;
    const next = h[i + 1];
    if (!next || next.y - h[i].y >= room) return h[i].y;
  }
  return h[0].y + fallback;
}

/** a body's foot on one side: heel, toe tip, the axis and length, the foot's bottom and lateral centre at the ball */
export function footOf(b, s) {
  const L = b.landmarks, heel = L[`heel.${s}`], toe = L[`toeTip.${s}`], ball = L[`ball.${s}`];
  const ax = unit([toe[0] - heel[0], 0, toe[2] - heel[2]]), lat = cross([0, 1, 0], ax), length = dot(sub(toe, heel), ax);
  const ub = dot(sub(ball, heel), ax);
  let bottom = Infinity, lo = Infinity, hi = -Infinity;
  for (let v = 0; v < b.pos.length / 3; v++) {
    const p = vget(b.pos, v), d = sub(p, heel), u = dot(d, ax), l = dot(d, lat);
    if (Math.abs(u - ub) > 0.015 || p[1] > ball[1] + 0.05 || Math.abs(l) > 0.08) continue;
    bottom = Math.min(bottom, p[1]); lo = Math.min(lo, l); hi = Math.max(hi, l);
  }
  return { heel, toe, ball, ax, lat, length, ub, bottom, centre: (lo + hi) / 2 };
}

/** a shoe model (OBJ's `pos` and `tri`) aligned onto body `b` (lib.mjs body()). Returns { pos (Float32Array), tri,
 *  srcTri (each triangle's in the model) and swapped (1 where a mirrored shoe's triangle had its last two corners
 *  swapped), side (Int8Array: +1 left, −1 right), group (Uint8Array: the soles, 1 left and 2 right), report } */
export function alignShoes(model, b, { room = 0.008, asMade = true } = {}) {
  const n0 = model.pos.length / 3;
  // made on these feet: the box as the file is holds both feet's heels and toe tips (1 cm to spare)
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let v = 0; v < n0; v++) for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], model.pos[3 * v + a]); hi[a] = Math.max(hi[a], model.pos[3 * v + a]); }
  const inBox = (p) => p.every((x, a) => x >= lo[a] - 0.01 && x <= hi[a] + 0.01);
  const onFeet = asMade && ['L', 'R'].every((s) => inBox(b.landmarks[`heel.${s}`]) && inBox(b.landmarks[`toeTip.${s}`]));
  const up = onFeet ? '+y' : upOf(model.pos), f = FRAMES[up];
  let P = [];
  for (let v = 0; v < n0; v++) P.push(f(vget(model.pos, v)));
  // units: the floor plan's longest extent a shoe's length
  let ext = 0;
  for (const d of [[1, 0, 0], [0, 0, 1], unit([1, 0, 1]), unit([1, 0, -1])]) {
    let lo = Infinity, hi = -Infinity;
    for (const p of P) { const u = dot(p, d); lo = Math.min(lo, u); hi = Math.max(hi, u); }
    ext = Math.max(ext, hi - lo);
  }
  const [k, unitName] = onFeet ? UNITS[0] : UNITS.reduce((a, u) => (Math.abs(Math.log((ext * u[0]) / SHOE)) < Math.abs(Math.log((ext * a[0]) / SHOE)) ? u : a));
  P = P.map((p) => mul(p, k));
  // the pair
  const cut = split(P, 0.008);
  const shoeOf = new Int8Array(n0);
  if (cut) for (let v = 0; v < n0; v++) shoeOf[v] = dot(P[v], cut.dir) > cut.at ? 1 : 0;
  const count = cut ? 2 : 1;
  // each shoe's axis and forward
  const shoes = [];
  for (let s = 0; s < count; s++) {
    const idx = [];
    for (let v = 0; v < n0; v++) if (shoeOf[v] === s) idx.push(v);
    let cx = 0, cz = 0;
    for (const v of idx) { cx += P[v][0]; cz += P[v][2]; }
    cx /= idx.length; cz /= idx.length;
    let sxx = 0, sxz = 0, szz = 0;
    for (const v of idx) { const dx = P[v][0] - cx, dz = P[v][2] - cz; sxx += dx * dx; sxz += dx * dz; szz += dz * dz; }
    const th = 0.5 * Math.atan2(2 * sxz, sxx - szz);
    let ax = [Math.cos(th), 0, Math.sin(th)];
    const width = (a) => {
      const lat = cross([0, 1, 0], a), us = idx.map((v) => dot(sub(P[v], [cx, 0, cz]), a));
      const u0 = Math.min(...us), u1 = Math.max(...us), span = (sel) => { let lo = Infinity, hi = -Infinity; for (const v of sel) { const l = dot(P[v], lat); lo = Math.min(lo, l); hi = Math.max(hi, l); } return hi - lo; };
      const front = idx.filter((v, i) => us[i] > u1 - 0.3 * (u1 - u0)), back = idx.filter((v, i) => us[i] < u0 + 0.3 * (u1 - u0));
      return span(front) - span(back);
    };
    if (width(ax) < 0) ax = mul(ax, -1);
    shoes.push({ idx, centre: [cx, 0, cz], ax });
  }
  // left and right: facing the shoes' mean forward, the left is the one on the +lateral side
  const fwd = unit(shoes.reduce((a, s) => add(a, s.ax), [0, 0, 0]));
  const latW = cross([0, 1, 0], fwd);
  if (count === 2 && dot(shoes[0].centre, latW) < dot(shoes[1].centre, latW)) shoes.reverse();
  const outPos = [], outTri = [], srcTri = [], swapped = [], side = [], group = [], srcV = [], report = { unit: unitName, up, pair: count === 2, shoes: [] };
  const T = model.tri;
  const solids = [];
  const emit = (s, sideSign, mirror) => {
    const sh = shoes[s], foot = footOf(b, sideSign > 0 ? 'L' : 'R');
    const map = new Map();
    const lat = cross([0, 1, 0], sh.ax);
    // shoe coordinates: u along, l across (mirrored for the other foot), y up
    const local = (p) => { const d = sub(p, sh.centre); return [dot(d, sh.ax), p[1], (mirror ? -1 : 1) * dot(d, lat)]; };
    const L = sh.idx.map((v) => local(P[v]));
    let u0 = Infinity, u1 = -Infinity, g = Infinity;
    for (const q of L) { u0 = Math.min(u0, q[0]); u1 = Math.max(u1, q[0]); g = Math.min(g, q[1]); }
    const len0 = u1 - u0;
    let top = -Infinity;
    for (const q of L) top = Math.max(top, q[1]);
    const height = top - g;
    // the insole along the length (the shoe's own triangles, in its coordinates)
    const at = new Map(sh.idx.map((v, i) => [v, i]));
    const tris = [], srcs = [];
    for (let t = 0; t < T.length; t += 3) if (at.has(T[t]) && at.has(T[t + 1]) && at.has(T[t + 2])) { tris.push(at.get(T[t]), at.get(T[t + 1]), at.get(T[t + 2])); srcs.push(t / 3); }
    // the floor plan's (u, l) as (x, z) for the rays; (u, y, l) is left-handed, so l is turned for the winding (and
    // back for the mirrored shoe, whose l is already turned)
    const hand = mirror ? 1 : -1;
    const plan = L.map((q) => [q[0], q[1], hand * q[2]]);
    const centreAt = (u) => { let lo = Infinity, hi = -Infinity; for (const q of L) if (Math.abs(q[0] - u) < 0.01) { lo = Math.min(lo, q[2]); hi = Math.max(hi, q[2]); } return (lo + hi) / 2; };
    // a solid shoe (a low-poly pack's: one closed shell, no room inside for a foot) has no insole to find: a ray up
    // through its forefoot crosses it twice, in and out, all through the toe box (a made shoe's crosses the sole, the
    // insole and the upper, four times or more). Its insole is taken as its underside plus SOLID_SOLE, and it is worn as a rigid shell over the
    // foot: the whole of it a rigid group, the foot hidden inside, nothing pushed out of the foot
    // (through the toe box: a pump is open over the instep, its vamp only over the toes; one ray that finds an inside
    // makes the shoe a made one)
    let crossings = 0;
    for (let i = 0; i <= 8; i++) { const u = u0 + len0 * (0.55 + 0.37 * (i / 8)); crossings = Math.max(crossings, hitsUp(plan, tris, u, hand * centreAt(u)).length); }
    // (and closed: a made shoe of single sheets, MakeHuman's, crosses twice too, but it has edges open at its collar)
    const edges = new Map();
    for (let t = 0; t < tris.length; t += 3) for (let k = 0; k < 3; k++) { const a = tris[t + k], c = tris[t + (k + 1) % 3], key = a < c ? a * 1e6 + c : c * 1e6 + a; edges.set(key, (edges.get(key) ?? 0) + 1); }
    let open = 0;
    for (const c of edges.values()) if (c === 1) open++;
    const solid = crossings <= 2 && open === 0;
    const prof = [];
    for (let i = 0; i <= 16; i++) {
      // (an insole is at most a quarter of the shoe's height up under the forefoot, three quarters under a heel)
      const f = 0.08 + 0.84 * (i / 16), u = u0 + len0 * f;
      let y;
      if (solid) {
        const h = hitsUp(plan, tris, u, hand * centreAt(u));
        // under the heel block, the ground: the shank's underside just ahead of it holds the seat (a solid heel's)
        y = h.length ? h[0].y + SOLID_SOLE * len0 : null;
      } else y = insoleAt(plan, tris, u, hand * centreAt(u), room, (f < 0.5 ? 0.75 : 0.25) * height, 0.1 * len0);
      if (y !== null) prof.push([u, y]);
    }
    if (solid) {
      // the seat at the shank's highest underside behind the middle (a solid heel's arch; a flat sole's, its ground)
      let hi = -Infinity;
      for (const [u, y] of prof) if (u >= u0 + 0.25 * len0 && u <= u0 + 0.5 * len0) hi = Math.max(hi, y);
      for (const p of prof) if (p[0] < u0 + 0.5 * len0) p[1] = Math.max(p[1], hi);
    }
    // a station that read a strap, a tongue or a hole is a spike: each height the median of its five neighbours
    const raw = prof.map((p) => p[1]);
    for (let i = 0; i < prof.length; i++) {
      const w = raw.slice(Math.max(0, i - 2), i + 3).sort((x, y) => x - y);
      prof[i][1] = w[w.length >> 1];
    }
    const mean = (a, b) => { const s = prof.filter(([u]) => u >= u0 + a * len0 && u <= u0 + b * len0); return s.length ? [s.reduce((x, p) => x + p[0], 0) / s.length, s.reduce((x, p) => x + p[1], 0) / s.length] : null; };
    const seat = mean(0.1, 0.25), ballSt = mean(0.66, 0.8);
    if (!seat || !ballSt) throw new Error(`footwear: no insole found on shoe ${s} (${prof.length} stations)`);
    const pitch = Math.atan2(seat[1] - ballSt[1], ballSt[0] - seat[0]);
    // the ball's break (categories/footwear.rs BREAK, with_foot): behind the ball turned about it (u, y) until the seat
    // is level with it, the forefoot left flat as it was made, the turn blended over BREAK either side
    const brk = (BREAK * len0) / (foot.length + EASE);
    const share = (du) => { const t = Math.min(1, Math.max(0, (brk - du) / (2 * brk))); return t * t * (3 - 2 * t); };
    const unpitch = (q) => {
      const du = q[0] - ballSt[0], dy = q[1] - ballSt[1], a = pitch * share(du), c = Math.cos(a), sn = Math.sin(a);
      return [ballSt[0] + du * c - dy * sn, ballSt[1] + du * sn + dy * c, q[2]];
    };
    const F = L.map(unpitch);
    const profF = prof.map(([u, y]) => unpitch([u, y, 0]));
    let fu0 = Infinity, fu1 = -Infinity;
    for (const q of F) { fu0 = Math.min(fu0, q[0]); fu1 = Math.max(fu1, q[0]); }
    const sc = (foot.length + EASE) / (fu1 - fu0);
    const ballF = unpitch([ballSt[0], ballSt[1], 0]), cAtBall = centreAt(ballSt[0]);
    // into the body: u → the foot's axis from BACK behind the heel, l → across, the ball's insole on the foot's bottom
    const toBody = (q) => {
      const u = (q[0] - fu0) * sc - BACK, y = (q[1] - ballF[1]) * sc + foot.bottom, l = (q[2] - cAtBall) * sc + foot.centre;
      return add(add(add([foot.heel[0], 0, foot.heel[2]], mul(foot.ax, u)), mul(foot.lat, l)), [0, y, 0]);
    };
    const insoleY = (u) => {
      // the turned insole's height at u (flat frame, shoe units), piecewise linear
      if (u <= profF[0][0]) return profF[0][1];
      for (let i = 0; i + 1 < profF.length; i++) if (u <= profF[i + 1][0]) { const t = (u - profF[i][0]) / (profF[i + 1][0] - profF[i][0]); return profF[i][1] + t * (profF[i + 1][1] - profF[i][1]); }
      return profF.at(-1)[1];
    };
    const base = outPos.length / 3;
    sh.idx.forEach((v, i) => {
      map.set(v, base + i);
      outPos.push(...toBody(F[i]));
      srcV.push(v);
      side.push(sideSign);
      group.push(solid || !onFeet || F[i][1] < insoleY(F[i][0]) + 0.002 / sc ? (sideSign > 0 ? 1 : 2) : 0);
    });
    // a piece of its own (a sole, a heel block, a strap) is the sole whole or not at all, by the most of its vertices;
    // the largest piece (the upper, or a shoe made as one) is split at the insole as above
    {
      const m = sh.idx.length, up = Int32Array.from({ length: m }, (_, i) => i);
      const find = (x) => { while (up[x] !== x) { up[x] = up[up[x]]; x = up[x]; } return x; };
      for (let t = 0; t < tris.length; t += 3) { const a = find(tris[t]); up[find(tris[t + 1])] = a; up[find(tris[t + 2])] = a; }
      const size = new Map(), sole = new Map();
      for (let i = 0; i < m; i++) { const r = find(i); size.set(r, (size.get(r) ?? 0) + 1); if (group[base + i]) sole.set(r, (sole.get(r) ?? 0) + 1); }
      let largest = -1;
      for (const [r, c] of size) if (largest < 0 || c > size.get(largest)) largest = r;
      for (let i = 0; i < m; i++) { const r = find(i); if (r !== largest) group[base + i] = 2 * (sole.get(r) ?? 0) >= size.get(r) ? (sideSign > 0 ? 1 : 2) : 0; }
    }
    if (solid || !onFeet) solids.push({ base, m: sh.idx.length, t0: outTri.length, foot, side: sideSign > 0 ? 'L' : 'R', solid });
    for (let t = 0; t < tris.length; t += 3) {
      const a = base + tris[t], bb = base + tris[t + 1], c = base + tris[t + 2];
      if (mirror) outTri.push(a, c, bb); else outTri.push(a, bb, c);
      srcTri.push(srcs[t / 3]); swapped.push(mirror ? 1 : 0);
    }
    const yHeel = (seat[1] - g) * sc, yBall = (ballSt[1] - g) * sc;
    report.shoes.push({
      side: sideSign > 0 ? 'L' : 'R', mirrored: mirror, vertices: sh.idx.length, length: len0, scale: sc, pitchDeg: (pitch * 180) / Math.PI,
      // as made, standing on its own ground: the insole's heel seat and ball over it (m, at the body's scale)
      heelSeat: yHeel, ballSeat: yBall, sole: group.slice(base).filter((x) => x).length, ...(solid ? { solid: true } : {}), ...(!onFeet ? { shell: true } : {}),
    });
  };
  if (count === 2) { emit(0, 1, false); emit(1, -1, false); } else { emit(0, 1, false); emit(0, -1, true); }
  // a solid shell holds the foot whole (it is worn rigid, so the foot can't be pushed back in): scaled about the ball on
  // the foot's bottom, ENCLOSE_STEP at a time up to ENCLOSE_MAX, until no more than ENCLOSE_OUT of the foot's skin under
  // the shell's top is outside it (a ray up from a point inside a closed shell crosses it an odd number of times)
  // a shell across the foot: centred on it and widened (never narrowed) about its middle line until the foot's skin
  // clears its sides by SHELL_SIDE at every station from SHELL_FROM to SHELL_TO of the foot's length (a shell can't be
  // pushed out of a wider foot)
  for (const sd of solids) {
    const { base, m, foot } = sd, end = base + m;
    const st = [];
    for (let k = 0; k <= 10; k++) st.push({ u: foot.length * (SHELL_FROM + ((SHELL_TO - SHELL_FROM) * k) / 10), s: [Infinity, -Infinity], f: [Infinity, -Infinity] });
    const at = (p, lim) => { const d = sub(p, foot.heel), u = dot(d, foot.ax), l = dot(d, foot.lat); for (const x of st) if (Math.abs(u - x.u) < 0.008) { x[lim][0] = Math.min(x[lim][0], l); x[lim][1] = Math.max(x[lim][1], l); } };
    for (let i = base; i < end; i++) at([outPos[3 * i], outPos[3 * i + 1], outPos[3 * i + 2]], 's');
    // (this foot's skin under the ankle's bones, SHELL_HIGH over the ball: the other foot lies past SHELL_REACH across)
    for (let v = 0; v < b.pos.length / 3; v++) { const p = vget(b.pos, v); if (p[1] < foot.ball[1] + SHELL_HIGH && Math.abs(dot(sub(p, foot.heel), foot.lat) - foot.centre) < SHELL_REACH) at(p, 'f'); }
    const ok = st.filter((x) => x.s[1] > x.s[0] && x.f[1] > x.f[0]);
    if (!ok.length) continue;
    const shift = ok.reduce((a, x) => a + (x.f[0] + x.f[1]) / 2 - (x.s[0] + x.s[1]) / 2, 0) / ok.length;
    const mid = ok.reduce((a, x) => a + (x.f[0] + x.f[1]) / 2, 0) / ok.length;
    let wide = 1;
    for (const x of ok) {
      wide = Math.max(wide, (Math.max(mid - x.f[0], x.f[1] - mid) + SHELL_SIDE) / Math.max(1e-4, Math.min(mid - (x.s[0] + shift), x.s[1] + shift - mid)), (x.f[1] - x.f[0] + 2 * SHELL_SIDE) / (x.s[1] - x.s[0]));
    }
    wide = Math.min(wide, SHELL_WIDE_MAX);
    for (let i = base; i < end; i++) {
      const p = [outPos[3 * i], outPos[3 * i + 1], outPos[3 * i + 2]], l = dot(sub(p, foot.heel), foot.lat);
      const q = add(p, mul(foot.lat, (mid + (l + shift - mid) * wide) - l));
      outPos[3 * i] = q[0]; outPos[3 * i + 2] = q[2];
    }
    const r = report.shoes.find((x) => x.side === sd.side);
    if (r) Object.assign(r, { shellShiftMm: +(shift * 1000).toFixed(1), shellWide: +wide.toFixed(3) });
  }
  for (const sd of solids) {
    if (!sd.solid) continue;
    const { base, m, t0, foot } = sd, end = base + m;
    const pts = [], T = [];
    for (let i = base; i < end; i++) pts.push([outPos[3 * i], outPos[3 * i + 1], outPos[3 * i + 2]]);
    for (let t = t0; t < outTri.length; t += 3) if (outTri[t] >= base && outTri[t] < end) T.push(outTri[t] - base, outTri[t + 1] - base, outTri[t + 2] - base);
    let top = -Infinity;
    for (const p of pts) top = Math.max(top, p[1]);
    const skin = [];
    for (let v = 0; v < b.pos.length / 3; v++) {
      const p = vget(b.pos, v), d = sub(p, foot.heel), u = dot(d, foot.ax), l = dot(d, foot.lat);
      if (u > -0.04 && u < foot.length + 0.03 && Math.abs(l - foot.centre) < 0.08 && p[1] < top - ENCLOSE_TOP) skin.push(p);
    }
    const anchor = [foot.ball[0], foot.bottom, foot.ball[2]];
    const outside = (sc) => {
      const q = pts.map((p) => add(anchor, mul(sub(p, anchor), sc)));
      let n = 0;
      for (const p of skin) { const above = hitsUp(q, T, p[0], p[2]).filter((h) => h.y > p[1]).length; if (above % 2 === 0) n++; }
      return n / Math.max(1, skin.length);
    };
    let best = { sc: 1, out: outside(1) };
    for (let sc = 1 + ENCLOSE_STEP; best.out > ENCLOSE_OUT && sc <= ENCLOSE_MAX + 1e-9; sc += ENCLOSE_STEP) { const o = outside(sc); if (o < best.out) best = { sc, out: o }; }
    if (best.sc > 1) for (let i = base; i < end; i++) { const q = add(anchor, mul(sub([outPos[3 * i], outPos[3 * i + 1], outPos[3 * i + 2]], anchor), best.sc)); outPos[3 * i] = q[0]; outPos[3 * i + 1] = q[1]; outPos[3 * i + 2] = q[2]; }
    const r = report.shoes.find((x) => x.side === sd.side);
    if (r) Object.assign(r, { enclose: +best.sc.toFixed(3), footOutside: +best.out.toFixed(4) });
  }
  // made on these feet: as it was (the placing's move reported)
  if (count === 2) {
    const d = srcV.map((v, i) => Math.hypot(outPos[3 * i] - P[v][0], outPos[3 * i + 1] - P[v][1], outPos[3 * i + 2] - P[v][2])).sort((x, y) => x - y);
    report.placedMedianMm = +(d[d.length >> 1] * 1000).toFixed(2);
    if (onFeet) {
      srcV.forEach((v, i) => { outPos[3 * i] = P[v][0]; outPos[3 * i + 1] = P[v][1]; outPos[3 * i + 2] = P[v][2]; });
      report.asMade = true;
    }
  }
  return { pos: Float32Array.from(outPos), tri: Uint32Array.from(outTri), srcTri: Uint32Array.from(srcTri), swapped: Uint8Array.from(swapped), side: Int8Array.from(side), group: Uint8Array.from(group), report };
}

