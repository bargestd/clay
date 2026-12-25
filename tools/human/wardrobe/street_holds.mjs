// How the street people's hands hold a glass and a bottle (22 Dec 2026, Kobina's beach bars: "AAA. photorealistic").
//   node tools/human/wardrobe/street_holds.mjs [--variant <id>] [--draw <folder>]
// Adam's own hands (street_fingers.mjs: each body's hand as baked, its forty-eight joints and weights) closed on the thing
// itself, as a hand closes: the thing laid against the palm, then each finger bent joint by joint from the knuckle out until
// its skin meets it, and the thumb swung round it from its own side, its pad to the thing. So a small hand opens wider round
// the same glass than a big one, and no finger goes through it. Then the wrist turned a little, and the thing slid in the
// hand, for its rim to come to that body's own lips at the top of the drinking motion (the clips' drink and drinkF, one set of
// turns for ten bodies of different arms and heads) and stand upright when the arm is down.
// Writes public/data/v1/npc/human/dressed/holds.json: per hold, motion and body the right hand's finger turns (fifteen
// joints, a turn about an axis each: x y z, radians, in the street rest), the hand's own turn about its wrist, and the
// thing's frame in the hand (its lip's middle, its way up, its front). tools/npc/people/fingers.py puts them into people.json.
import '../ts_hooks.mjs';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { here } from '../../clay.mjs';

const { axisTurn, mul, app, fingerAxes } = await import('../../../src/npc/pose.ts'), { openClips } = await import('../../npc/clipstore.mjs');
const arg = (k) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : null; };
const only = arg('variant'), draw = arg('draw'), DIR = here('public/data/v1/npc/human/dressed/'), NPC = here('public/data/v1/npc/');
const json = (f) => JSON.parse(readFileSync(f, 'utf8'));
const meta = json(`${DIR}fingers.json`), bin = readFileSync(`${DIR}fingers.bin`), bodies = json(`${NPC}humans/index.json`).bodies;
const clips = await openClips();

/** a radius by how far under the lip (m) */
const under = (pts) => (d) => {
  let i = 1;
  while (i < pts.length - 1 && d > pts[i][0]) i++;
  const [a, b] = [pts[i - 1], pts[i]], k = Math.min(1, Math.max(0, (d - a[0]) / (b[0] - a[0])));
  return a[1] + (b[1] - a[1]) * k;
};
/** the things held: how thick `d` m under the lip (src/render/tradeBottles.json's own outlines, the middle of the kind), the
 *  lip's radius where the mouth meets it, its way up in the hand (along the hand from the wrist, toward the thumb's side, out
 *  of the palm), how far out along the hand it lies (of the wrist to the middle knuckle), its lip over the hand's middle (m, and
 *  how far that may slide), its height, how far over it tips to drink (degrees) */
export const HOLDS = {
  // (the highball, the beer glass and the plastic cups are within 3 mm of it between the fingers)
  glass: { r: under([[0, 0.0385], [0.02, 0.037], [0.05, 0.0345], [0.08, 0.0328], [0.14, 0.0304]]), lip: 0.037, up: [0.20, 0.965, 0.16], along: 0.74, over: [0.068, 0.055, 0.082], tall: 0.149, tip: 68, shut: 0.75 },
  // (the longnecks and the soft drinks' glass bottles by the shoulder)
  bottle: { r: under([[0, 0.0125], [0.05, 0.0145], [0.06, 0.0155], [0.07, 0.0182], [0.08, 0.0216], [0.09, 0.0252], [0.10, 0.0287], [0.11, 0.0304], [0.22, 0.0304]]), lip: 0.011, up: [0.18, 0.97, 0.16], along: 0.76, over: [0.086, 0.070, 0.105], tall: 0.225, shut: 0.75, tip: 92 },
};
const MOTIONS = ['drink', 'drinkF'];

const V = {
  sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], sc: (a, k) => [a[0] * k, a[1] * k, a[2] * k],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  len: (a) => Math.hypot(a[0], a[1], a[2]), unit: (a) => V.sc(a, 1 / Math.hypot(a[0], a[1], a[2])),
};
const HAND = 10, HEAD = 4, FIRST = 33, D = Math.PI / 180, I3 = [1, 0, 0, 0, 1, 0, 0, 0, 1];
const back = (m) => [m[0], m[3], m[6], m[1], m[4], m[7], m[2], m[5], m[8]];
/** a turn as its axis times its angle, and back */
const turnOf = (v) => { const a = V.len(v); return a < 1e-7 ? I3 : axisTurn(V.sc(v, 1 / a), a); };
const vectorOf = (m) => {
  const c = Math.min(1, Math.max(-1, (m[0] + m[4] + m[8] - 1) / 2)), a = Math.acos(c), s = [m[7] - m[5], m[2] - m[6], m[3] - m[1]], l = V.len(s);
  return a < 1e-6 || l < 1e-9 ? [0, 0, 0] : V.sc(s, a / l);
};
/** the axes of a cloud of points, the longest first (Jacobi) */
function axes(P) {
  const n = P.length, m = [0, 1, 2].map((a) => P.reduce((s, p) => s + p[a], 0) / n), A = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], E = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  for (const p of P) for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) A[i][j] += (p[i] - m[i]) * (p[j] - m[j]) / n;
  for (let it = 0; it < 24; it++) for (const [p, q] of [[0, 1], [0, 2], [1, 2]]) {
    if (Math.abs(A[p][q]) < 1e-16) continue;
    const th = (A[q][q] - A[p][p]) / (2 * A[p][q]), t = Math.sign(th || 1) / (Math.abs(th) + Math.sqrt(th * th + 1)), c = 1 / Math.sqrt(t * t + 1), s = t * c;
    for (let k = 0; k < 3; k++) { const a = A[k][p], b = A[k][q]; A[k][p] = c * a - s * b; A[k][q] = s * a + c * b; }
    for (let k = 0; k < 3; k++) { const a = A[p][k], b = A[q][k]; A[p][k] = c * a - s * b; A[q][k] = s * a + c * b; }
    for (let k = 0; k < 3; k++) { const a = E[k][p], b = E[k][q]; E[k][p] = c * a - s * b; E[k][q] = s * a + c * b; }
  }
  return [0, 1, 2].sort((a, b) => A[b][b] - A[a][a]).map((k) => [E[0][k], E[1][k], E[2][k]]);
}

function body(id) {
  const v = meta.variants[id], J = (k) => v.joints.slice(k * 3, k * 3 + 3), P = [];
  for (let i = 0; i < v.count; i++) {
    const o = v.at + i * 20, b = [0, 1, 2, 3].map((q) => bin[o + 12 + q]), w = [0, 1, 2, 3].map((q) => bin[o + 16 + q] / 255);
    let right = 0, most = 0;
    for (let q = 0; q < 4; q++) { if (b[q] === HAND || b[q] >= FIRST) right += w[q]; if (w[q] > w[most]) most = q; }
    // (what the hand's own bones carry; the forearm's share of the wrist stays put)
    if (right > 0.5) P.push({ p: [0, 4, 8].map((a) => bin.readFloatLE(o + a)), b, w, at: b[most], share: w[most] });
  }
  // the hand's frame, as src/human/held.ts finds it: along the hand, across the knuckles to the index, out of the palm
  const wrist = J(HAND), knuckle = (f) => J(FIRST + f * 3), x = V.unit(V.sub(knuckle(2), wrist));
  let y = V.sub(knuckle(1), knuckle(4));
  y = V.unit(V.sub(y, V.sc(x, V.dot(y, x))));
  let z = V.cross(x, y);
  if (V.dot(z, V.sub(knuckle(0), wrist)) < 0) z = V.sc(z, -1);
  const span = V.len(V.sub(knuckle(2), wrist)), way = (q) => V.add(V.sc(x, q[0]), V.add(V.sc(y, q[1]), V.sc(z, q[2])));
  const local = (p) => { const d = V.sub(p, wrist); return [V.dot(d, x), V.dot(d, y), V.dot(d, z)]; };
  // the thumb bends about the width of its nail, its pad toward the fingers (src/npc/pose.ts bends it out of the palm, which
  // carries it away from what the hand holds)
  const [along, wide] = axes(P.filter((q) => q.at === FIRST + 2 && q.share > 0.6).map((q) => q.p)), tip = V.sub(J(FIRST + 2), J(FIRST + 1));
  const t0 = V.dot(along, tip) < 0 ? V.sc(along, -1) : along;
  let flex = V.unit(V.sub(wide, V.sc(t0, V.dot(wide, t0))));
  const aim = V.sub(V.sc(V.add(J(FIRST + 6), J(FIRST + 7)), 0.5), J(FIRST + 2));
  if (V.dot(V.cross(flex, t0), aim) < 0) flex = V.sc(flex, -1);
  const lips = v.lips, mouth = V.sc(V.add(lips[0], lips[1]), 0.5);
  return { id, P, span, wrist, J: Array.from({ length: 15 }, (_, k) => J(FIRST + k)), curl: fingerAxes(v.joints.slice(18 * 3)).curl.slice(15), thumb: { t0, flex }, world: (q) => V.add(wrist, way(q)), way, local, mouth, skel: bodies[id].skel };
}

/** the fifteen joints' matrices (turn, place) of turns `L` */
function chain(B, L) {
  const W = [], T = [];
  for (let k = 0; k < 15; k++) {
    const q = k % 3 === 0 ? -1 : k - 1;
    W[k] = q < 0 ? L[k] : mul(W[q], L[k]);
    const at = q < 0 ? B.J[k] : V.add(app(W[q], B.J[k]), T[q]);
    T[k] = V.sub(at, app(W[k], B.J[k]));
  }
  return { W, T };
}
const posed = (m, v) => {
  const o = [0, 0, 0];
  for (let q = 0; q < 4; q++) {
    const w = v.w[q], b = v.b[q];
    if (!w) continue;
    const p = b < FIRST ? v.p : V.add(app(m.W[b - FIRST], v.p), m.T[b - FIRST]);
    o[0] += w * p[0]; o[1] += w * p[1]; o[2] += w * p[2];
  }
  return o;
};

/** the hand closed on a thing whose lip is `over` its middle */
function close(B, hold, over) {
  const L = Array.from({ length: 15 }, () => I3), up = V.unit(B.way(hold.up));
  let c = [0, 0, 0], m = chain(B, L);
  /** how far a point is outside the thing (m; what is over or under it is far) */
  const gap = (p) => { const d = V.sub(p, c), h = V.dot(d, up), low = over - h; return low < 0 || low > hold.tall ? 1 : V.len(V.sub(d, V.sc(up, h))) - hold.r(low); };
  const least = (set) => { let g = 1; for (const v of set) g = Math.min(g, gap(posed(m, v))); return g; };
  const palm = B.P.filter((v) => v.at === HAND && v.share > 0.6), of = (f, j, most = 0.6) => B.P.filter((v) => v.at === FIRST + f * 3 + j && v.share > most);
  // laid against the palm: out from it until nothing of it is inside
  for (let out = 0; out < 0.09; out += 0.0004) { c = B.world([B.span * hold.along, 0, out]); if (least(palm) >= -0.0015) break; }
  // each finger beside the middle one (as modelled they fan out, and a hand round a glass has them side by side), and of all the ways
  // its three joints bend, the one that lays all three parts of it nearest the thing along their whole length without going in, the last joint going with the
  // middle one as a finger's do. (Bent at the knuckle first until it met the glass, the finger lay along it like a stick, its tip
  // alone on it. 25 Dec 2026)
  const bend = [], ahead = (f) => V.unit(V.sub(B.J[f * 3 + 1], B.J[f * 3])), across = V.unit(B.way([0, 0, 1])), flat = (v) => V.unit(V.sub(v, V.sc(across, V.dot(v, across)))), mid0 = flat(ahead(2));
  for (let f = 1; f < 5; f++) {
    const parts = [0, 1, 2].map((j) => of(f, j)), d = flat(ahead(f)), fan = Math.asin(Math.max(-1, Math.min(1, V.dot(V.cross(d, mid0), across)))) * hold.shut;
    const set = (a) => { for (let j = 0; j < 3; j++) L[f * 3 + j] = axisTurn(B.curl[f * 3 + j], a[j] * D); L[f * 3] = mul(axisTurn(across, fan), L[f * 3]); m = chain(B, L); };
    // (each part in four pieces along it: how far each is off, so that a straight finger that grazes the thing is not taken for one round it)
    const pieces = parts.map((q, j) => { const w = V.unit(j < 2 ? V.sub(B.J[f * 3 + j + 1], B.J[f * 3 + j]) : V.sub(B.J[f * 3 + 2], B.J[f * 3 + 1])), h = q.map((v) => V.dot(v.p, w)), lo = Math.min(...h), l = Math.max(...h) - lo; return [0, 1, 2, 3].map((k) => q.filter((_, i) => Math.min(3, Math.floor((h[i] - lo) / l * 4)) === k)).filter((q) => q.length); });
    const thin_ = pieces.map((q) => q.map((v) => v.filter((_, i) => i % 3 === 0)));
    let top = null;
    const look = (a, of_) => {
      if (a[0] < -15 || a[1] < 0 || a[2] < 0 || a[0] > 78 || a[1] > 100 || a[2] > 65) return;
      set(a);
      let cost = 1.6e-6 * (a[2] - 0.6 * a[1]) ** 2;
      of_.forEach((q, j) => q.forEach((v) => { const g = least(v); cost += (Math.min(0.03, Math.max(0, g)) * (0.7 + 0.3 * j)) / q.length + 40 * Math.max(0, -0.0006 - g); }));
      if (!top || cost < top.cost) top = { a, cost };
    };
    for (let a = -15; a <= 60; a += 5) for (let b = 0; b <= 95; b += 5) for (const c of [0.35, 0.6, 0.85]) look([a, b, b * c], thin_);
    top = { a: top.a, cost: 1 };
    for (const s of [4, 2, 1, 0.5]) for (let again = 0; again < 3; again++) { const [x, y, z] = top.a; for (const i of [-1, 0, 1]) for (const j of [-1, 0, 1]) for (const k of [-1, 0, 1]) look([x + i * s, y + j * s, z + k * s], pieces); }
    set(top.a);
    bend.push([...top.a.map(Math.round), ...parts.map((q) => +(least(q) * 1e3).toFixed(1))]);
  }
  // the thumb: its root swung (about its nail's width, and across that) and rolled, then its two joints bent until they meet the
  // thing: of all ways the one that lays its pad on it with the least turning, clear of the lip
  const thin = (s) => s.filter((_, i) => i % 3 === 0), parts = [0, 1, 2].map((j) => thin(of(0, j, 0.5))), { t0, flex } = B.thumb, side = V.cross(flex, t0), base = V.unit(V.sub(B.J[1], B.J[0]));
  const pad = V.cross(flex, t0), nail = parts[2].map((v) => v.p), mid = V.sc(nail.reduce(V.add, [0, 0, 0]), 1 / nail.length), fingers = thin(B.P.filter((v) => v.at > FIRST + 2 && v.share > 0.6)).map((v) => posed(m, v));
  let best = null;
  const attempt = (al, be, ro) => {
    const root = mul(axisTurn(flex, al * D), mul(axisTurn(side, be * D), axisTurn(base, ro * D))), a = [-12, -20];
    const set = () => { L[0] = root; L[1] = axisTurn(flex, a[0] * D); L[2] = axisTurn(flex, a[1] * D); m = chain(B, L); };
    set();
    const g0 = least(parts[0]);
    if (g0 < -0.0015) return;
    for (let j = 0; j < 2; j++) for (; a[j] < (j ? 75 : 55);) { a[j] += 4; set(); if (Math.min(...parts.slice(j + 1).map(least)) < 0) { a[j] -= 4; set(); break; } }
    const g = parts.map(least), tip = V.add(app(m.W[2], mid), m.T[2]), d = V.sub(tip, c), h = V.dot(d, up), to = V.unit(V.sc(V.sub(d, V.sc(up, h)), -1)), face = V.dot(app(m.W[2], pad), to);
    // (not through the fingertips that come round the other way)
    let near = 1;
    for (const v of parts[2]) { const p = posed(m, v); for (const f of fingers) near = Math.min(near, V.len(V.sub(p, f))); }
    // (round the other side of the thing from the fingers: laid along the palm beside them it touched too, and held nothing)
    const with_ = V.dot(V.unit(V.sub(d, V.sc(up, h))), V.unit(B.way([0.8, 0, -0.6])));
    const cost = 0.02 * Math.max(0, with_ + 0.35) + Math.max(0, g[2]) * 1.6 + Math.max(0, g[1]) * 0.5 + Math.max(0, -Math.min(...g)) * 3 + 0.012 * (1 - face) + 3e-6 * (al * al + be * be + 1.5 * ro * ro) + 0.6 * Math.max(0, 0.007 - near) + 0.4 * Math.max(0, h - (over - 0.022)) + 0.25 * Math.max(0, 0.005 - h);
    if (!best || cost < best.cost) best = { cost, al, be, ro, a: [...a], g, face, h };
  };
  for (let al = -60; al <= 60; al += 12) for (let be = -60; be <= 60; be += 12) for (const ro of [-30, 0, 30]) attempt(al, be, ro);
  for (const s of [6, 3]) { const b = { ...best }; for (const i of [-1, 0, 1]) for (const j of [-1, 0, 1]) for (const k of [-1, 0, 1]) attempt(b.al + i * s, b.be + j * s, b.ro + k * s * 2); }
  L[0] = mul(axisTurn(flex, best.al * D), mul(axisTurn(side, best.be * D), axisTurn(base, best.ro * D)));
  L[1] = axisTurn(flex, best.a[0] * D); L[2] = axisTurn(flex, best.a[1] * D);
  m = chain(B, L);
  const all = B.P.map((v) => ({ p: posed(m, v), at: v.at })), worst = Math.min(...all.map((v) => gap(v.p)));
  // its front: out of the palm, square to its way up
  const zz = B.way([0, 0, 1]), front = V.unit(V.sub(zz, V.sc(up, V.dot(zz, up))));
  return { L, at: c, up, front, worst, thumb: best, bend, all };
}

/** a motion's hand and head in a body, frame by frame: the turn and the place of each */
function motion(B, name) {
  const c = clips.clip(name), out = [];
  // (the drink goes up in the first half and comes back the way it went)
  for (let f = 0; f <= c.len / 2; f++) {
    const m = clips.pose(name, f, B.skel), bone = (b) => ({ m: [0, 1, 2, 4, 5, 6, 8, 9, 10].map((i) => m[b * 12 + i]), t: [3, 7, 11].map((i) => m[b * 12 + i]) });
    const h = bone(HAND), q = bone(HEAD);
    // (the lips and the world's up as the resting hand sees them)
    const mouth = app(back(h.m), V.sub(V.add(app(q.m, B.mouth), q.t), h.t));
    out.push({ mouth, sky: V.unit(app(back(h.m), [0, 1, 0])), face: V.unit(app(back(h.m), app(q.m, [0, 0, 1]))) });
  }
  return out;
}

/** the wrist's turn and how far the lip is over the hand's middle, for the lip to come to the mouth at the top of the motion */
function reach(B, hold, grip, F) {
  const top = F.reduce((a, f) => (V.len(V.sub(f.mouth, B.wrist)) < V.len(V.sub(a.mouth, B.wrist)) ? f : a)), low = F[0], at0 = V.sub(grip.at, B.wrist);
  const look = (x) => {
    const R = turnOf(x), over = hold.over[0] + x[3], up = app(R, grip.up), c = V.add(B.wrist, app(R, at0));
    const under_ = V.sub(V.sc(up, V.dot(top.sky, up)), top.sky), to = V.unit(under_), lip = V.add(V.add(c, V.sc(up, over)), V.sc(to, hold.lip));
    const off = V.len(V.sub(lip, top.mouth)), tip = Math.acos(Math.min(1, Math.max(-1, V.dot(up, top.sky)))) / D, lean = Math.acos(Math.min(1, V.dot(up, low.sky))) / D, turned = V.len(x.slice(0, 3)) / D;
    // (it tips toward the drinker: the low side of its lip is the side of the face)
    const aside = 1 + V.dot(to, top.face);
    return { over, off, tip, lean, turned, aside, cost: (off / 0.004) ** 2 + ((tip - hold.tip) / 18) ** 2 + (lean / 14) ** 2 + (turned / 22) ** 2 + 6 * aside + (x[3] / 0.012) ** 2 + 1e4 * Math.max(0, over - hold.over[2], hold.over[1] - over) };
  };
  let x = [0, 0, 0, 0], e = look(x);
  for (let step = 0.25; step > 0.0008; step *= 0.7) for (let again = 0; again < 14; again++) {
    let moved = false;
    for (let k = 0; k < 4; k++) for (const s of [-1, 1]) { const y = [...x]; y[k] += s * step * (k === 3 ? 0.05 : 1); const g = look(y); if (g.cost < e.cost) { x = y; e = g; moved = true; } }
    if (!moved) break;
  }
  return { turn: x.slice(0, 3), ...e };
}

const r4 = (a) => a.map((x) => +x.toFixed(4)), r5 = (a) => a.map((x) => +x.toFixed(5)), out = { version: 1, holds: {} };
for (const [name, hold] of Object.entries(HOLDS)) for (const clip of MOTIONS) {
  const mine = out.holds[`${name}:${clip}`] = {};
  for (const id of Object.keys(meta.variants)) {
    if (only && only !== id) continue;
    const B = body(id), F = motion(B, clip);
    let g = close(B, hold, hold.over[0]), r = reach(B, hold, g, F);
    // (slid in the hand it is thicker or thinner between the fingers: closed on it again)
    g = close(B, hold, r.over); r = reach(B, hold, g, F);
    mine[id] = { fingers: r4(g.L.flatMap(vectorOf)), turn: r4(r.turn), wrist: r5(B.wrist), lip: r5(V.add(g.at, V.sc(g.up, r.over))), up: r4(g.up), front: r4(g.front) };
    console.log(`${name}:${clip} ${id.padEnd(13)} fingers ${g.bend.map((q) => q.join(' ')).join(' | ')}  thumb ${g.thumb.al} ${g.thumb.be} ${g.thumb.ro} / ${g.thumb.a.join(' ')} (pad ${g.thumb.face.toFixed(2)}, gap ${(g.thumb.g[2] * 1e3).toFixed(1)}, up ${(g.thumb.h * 100).toFixed(1)})  deepest ${(g.worst * 1e3).toFixed(1)} mm  wrist ${r.turned.toFixed(0)}°, lip over ${(r.over * 100).toFixed(1)} cm, ${(r.off * 1e3).toFixed(1)} mm off the mouth, tips ${r.tip.toFixed(0)}°, leans ${r.lean.toFixed(0)}°, aside ${r.aside.toFixed(2)}`);
    if (draw) {
      mkdirSync(draw, { recursive: true });
      writeFileSync(`${draw}/${name}-${clip}-${id}.json`, JSON.stringify({ p: g.all.map((v) => [...B.local(v.p), v.at]), c: B.local(g.at), up: hold.up, r: [r.over + 0.06, r.over, r.over - 0.04].map(hold.r), span: B.span }));
    }
  }
}
if (only) console.log('one body alone: nothing written');
else { writeFileSync(`${DIR}holds.json`, JSON.stringify(out)); console.log(`${DIR}holds.json: ${(JSON.stringify(out).length / 1e3).toFixed(1)} kB`); }
