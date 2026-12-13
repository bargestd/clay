// The body contract's packed half (PROMPT §10, ADR-0012; src/human/contract.ts reads it): from the pack's base mesh, its
// rig (rig.json, rig-weights.bin), its measures (measures.json) and the face's landmarks (hair/head.json, from
// landmarks.py):
//   - a region label a base vertex (BODY_REGIONS): the region whose bones weigh most there; the head's split into the
//     face (in front of the ears, below the hairline), the scalp, and the nape (the neck's);
//   - the built-in base layer's field (the minors safeguard): a vest with straps and shorts, its edges smooth curves in
//     the base mesh's space (a scooped neck, the straps, the armholes, a hem across the thighs) and the field a ramp
//     across each, so the edge drawn at 0.5 is the curve itself on any triangles;
//   - the landmarks, each the closest point of the skin to a measured place (a vertex, a ring's point, a joint looked at
//     from a side), as a triangle and barycentrics;
//   - the sockets, regressed as the rig's joints are: a point (a joint, a ring's middle, a place off the skin) is
//     written as a weighted mean of base vertices spread round it (the least-norm weights that give the point
//     exactly), turned by the nearest triangle of the skin, at rest in the bone's frame (rig.json: Y head to tail).
//
//   node tools/human/contract.mjs      writes public/data/v1/npc/human/{contract.json, contract.bin}
import './ts_hooks.mjs';
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { here } from '../clay.mjs';

const C = await import(new URL(`file://${here('src/human/contract.ts')}`).href);
const { readBase, baseTriangles } = await import(new URL(`file://${here('src/human/hair/head.ts')}`).href);

const PACK = here('public/data/v1/npc/human');
const ab = (f) => { const b = readFileSync(`${PACK}/${f}`); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); };
const baseBuf = ab('base.bin');
const base = readBase(baseBuf), { tri, normals: N } = baseTriangles(base);
const P = base.pos, n = base.n, check = new DataView(baseBuf).getUint32(20, true);
const rig = JSON.parse(readFileSync(`${PACK}/rig.json`, 'utf8'));
const W = C.readWeights(ab('rig-weights.bin'), n);
const measures = JSON.parse(readFileSync(`${PACK}/measures.json`, 'utf8'));
const head = JSON.parse(readFileSync(`${PACK}/hair/head.json`, 'utf8'));

// ---- the rig
const J = rig.joints.base, bones = rig.bones, byName = new Map(bones.map((b, i) => [b.name, i]));
const bone = (name) => { const i = byName.get(name); if (i === undefined) throw new Error(`no bone ${name}`); return bones[i]; };
const jHead = (name) => J[bone(name).head], jTail = (name) => J[bone(name).tail];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => { const l = Math.hypot(...a) || 1; return mul(a, 1 / l); };
const mid = (a, b) => mul(add(a, b), 0.5);
const vpos = (v) => [P[v * 3], P[v * 3 + 1], P[v * 3 + 2]];
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// ---- region labels
const R = C.BODY_REGIONS, RI = Object.fromEntries(R.map((r, i) => [r, i]));
const kindOf = (name) => {
  const s = /\.([LR])$/.exec(name)?.[1] ?? '', b = name.replace(/\.[LR]$/, '');
  if (/^neck0\d$/.test(b)) return 'neck';
  if (/^spine0\d$/.test(b) || b === 'breast' || b === 'pelvis' || b === 'root' || b === 'clavicle' || b === 'shoulder01') return 'torso';
  if (/^upperarm0\d$/.test(b)) return `upperArm.${s}`;
  if (/^lowerarm0\d$/.test(b)) return `forearm.${s}`;
  if (b === 'wrist' || /^metacarpal\d$/.test(b) || /^finger\d-\d$/.test(b)) return `hand.${s}`;
  if (/^upperleg0\d$/.test(b)) return `thigh.${s}`;
  if (/^lowerleg0\d$/.test(b)) return `shin.${s}`;
  if (b === 'foot') return `foot.${s}`;
  if (/^toe\d-\d$/.test(b)) return `toes.${s}`;
  return 'head';
};
const kinds = bones.map((b) => kindOf(b.name));
const L = head.landmarks;
const lm = (k) => vpos(L[k]);
const side = (a, b) => (lm(a)[0] >= lm(b)[0] ? [a, b] : [b, a]);
const [earTopL, earTopR] = side('ear-top-l', 'ear-top-r');
const yBrow = (lm('brow-mid-l')[1] + lm('brow-mid-r')[1]) / 2, zEar = (lm(earTopL)[2] + lm(earTopR)[2]) / 2;
const yLobe = (lm('ear-lobe-l')[1] + lm('ear-lobe-r')[1]) / 2;
const labels = new Uint8Array(n);
const torsoW = new Float32Array(n), legW = new Float32Array(n);
for (let v = 0; v < n; v++) {
  const acc = new Map();
  for (let k = W.off[v]; k < W.off[v + 1]; k++) {
    const kd = kinds[W.bone[k]], w = W.w[k];
    acc.set(kd, (acc.get(kd) ?? 0) + w);
    const nm = bones[W.bone[k]].name.replace(/\.[LR]$/, '');
    if (/^spine0\d$/.test(nm) || nm === 'breast' || nm === 'pelvis' || nm === 'root' || nm === 'clavicle' || nm === 'shoulder01') torsoW[v] += w;
    if (nm === 'upperleg01' || nm === 'upperleg02') legW[v] += w;
  }
  let best = 'torso', bw = -1;
  for (const [k, w] of acc) if (w > bw) { bw = w; best = k; }
  if (best === 'head') {
    const [x, y, z] = vpos(v);
    // the face: in front of the ears and below the hairline (or below the brow anywhere in front); the nape: behind
    // and below the lobes; the rest the scalp
    if ((z - zEar > 0.02 && y < yBrow + 0.05) || (z - zEar > 0.045)) best = 'face';
    else if (y < yLobe - 0.005 && z - zEar < 0.0) best = 'neck';
    else best = 'scalp';
    void x;
  }
  labels[v] = RI[best];
}

// ---- the base layer's field (a tank top and shorts): its edges smooth curves in the base mesh's own space, and the field
// a ramp across each, linear in the distance to it (0.5 on the edge, 0 and 1 a few cm either side), so the 0.5 line each
// triangle interpolates is the curve itself, not the triangles' edges. (It was the torso's weights and the normals,
// smoothed and sharpened again: on triangles of 1-2 cm they drew a ragged neckline with a dip at its middle.) A scooped
// neck between the straps (a U, deeper in front, its sides running up into the straps' inner edges); the straps over the
// shoulders; the armholes from the straps' outer edges round to a little under the armpit, the arm's side of the armpit
// off; the shorts to mid-thigh. The torso's and the thighs' weights only fence the head, the arms and the legs off, well
// clear of every edge
const LAYER = {
  /** the field a metre across the top's edges and across the shorts' hem (the thighs' triangles are 5 cm tall: a gentler
   *  ramp keeps all three corners of the hem's triangles on it) */
  slope: 20, hemSlope: 14,
  /** the straps' inner and outer edges, |x| */
  strapIn: 0.074, strapOut: 0.114,
  /** the neckline's depth under the neck's joint, in front and at the back; front and back blended over ±zBlend about the
   *  joint, on the neck's sides, where the U is all strap */
  front: 0.062, back: 0.022, zBlend: 0.03,
  /** the armhole's bottom under the shoulder joint (1.2 cm under the armpit), and the radii its corner is rounded by */
  armDrop: 0.086, roundX: 0.03, roundY: 0.07,
  /** the arm's side of the armpit: a line from under the shoulder joint at the armhole's bottom, out `gapSlope` a metre
   *  down (between the torso's side, near upright, and the arm, out at 50°) */
  gapIn: 0.003, gapSlope: 0.35,
  /** the shorts' hem under the crotch; nothing over the neck's joint and this */
  hemDrop: 0.075, cap: 0.045,
};
const yNeck = jHead('neck01')[1], zNeck = jHead('neck01')[2], shoulderJ = jHead('upperarm01.L');
const crotch = vpos(measures.points.crotch[0]);
const yHem = crotch[1] - LAYER.hemDrop, yArm = shoulderJ[1] - LAYER.armDrop, xGap = shoulderJ[0] - LAYER.gapIn;
/** the layer's ramp at a point of the base mesh's space before it is clamped (0.5 on its edges, over 0.5 covered), and
 *  the slope it has there */
function layerAt(x, y, z) {
  const ax = Math.abs(x), S = LAYER;
  // the neckline, against (|x|, y): above the joint the straps' inner edge; under it half an ellipse, |x| to the strap
  // and its depth down, met by the edge's line at its side (so the two join without a corner); the distance to it to
  // first order (the ellipse's function over its gradient)
  const dy = S.back + (S.front - S.back) * smooth(zNeck - S.zBlend, zNeck + S.zBlend, z);
  let neck = ax - S.strapIn;
  if (y < yNeck) {
    const a = ax / S.strapIn, b = (yNeck - y) / dy, s = Math.hypot(a, b);
    neck = (s - 1) * s / (Math.hypot(a / S.strapIn, b / dy) || 1);
  }
  // the armhole: the quadrant beyond the strap's outer edge and over its bottom, its corner rounded (an ellipse's
  // quarter, roundX by roundY); the same first-order distance in the corner
  const du = 1 - (ax - S.strapOut) / S.roundX, dv = 1 - (y - yArm) / S.roundY;
  const arm = du > 0 && dv > 0 ? (Math.hypot(du, dv) - 1) * Math.hypot(du, dv) / Math.hypot(du / S.roundX, dv / S.roundY)
    : du > dv ? (du - 1) * S.roundX : (dv - 1) * S.roundY;
  // (under the armhole, the arm's side of the armpit; over it the armhole has it)
  const gap = Math.max((xGap + S.gapSlope * (yArm - y) - ax) / Math.hypot(1, S.gapSlope), y - yArm);
  const top = Math.min(neck, arm, gap, yNeck + S.cap - y), hem = y - yHem;
  return S.slope * top < S.hemSlope * hem ? { ramp: 0.5 + S.slope * top, slope: S.slope } : { ramp: 0.5 + S.hemSlope * hem, slope: S.hemSlope };
}
const field = new Float32Array(n);
for (let v = 0; v < n; v++) {
  const [x, y, z] = vpos(v);
  field[v] = Math.min(1, Math.max(0, layerAt(x, y, z).ramp)) * smooth(0.05, 0.15, torsoW[v] + legW[v]);
}

// ---- the skin's closest point, among triangles whose corners carry the allowed labels
const indexFor = (allowed) => {
  const ok = new Uint8Array(R.length);
  for (const r of allowed) ok[RI[r]] = 1;
  const keep = (t) => ok[labels[tri[t]]] && ok[labels[tri[t + 1]]] && ok[labels[tri[t + 2]]];
  return Object.assign(new C.TriIndex(P, tri, 0.02, keep), { keep });
};
const ALL = new C.TriIndex(P, tri, 0.02);
const surface = (p, index = ALL) => {
  const w = [0, 0, 0], t = index.closest(p, w, 40);
  if (t < 0) throw new Error(`no skin near ${p}`);
  return { tri: [tri[t], tri[t + 1], tri[t + 2]], bary: w.map((x) => +x.toFixed(6)) };
};
/** the skin seen from inside at p, looking along dir: the first triangle the ray crosses (Moller-Trumbore), among
 *  those `index` keeps */
function rayHit(p, dir, index = ALL) {
  const d = unit(dir), keep = index.keep;
  let best = null, bt = Infinity;
  for (let t = 0; t < tri.length; t += 3) {
    if (keep && !keep(t)) continue;
    const a = vpos(tri[t]), e1 = sub(vpos(tri[t + 1]), a), e2 = sub(vpos(tri[t + 2]), a);
    const h = cross(d, e2), det = dot(e1, h);
    if (Math.abs(det) < 1e-12) continue;
    const s = sub(p, a), u = dot(s, h) / det;
    if (u < 0 || u > 1) continue;
    const q = cross(s, e1), v = dot(d, q) / det;
    if (v < 0 || u + v > 1) continue;
    const at = dot(e2, q) / det;
    if (at > 1e-6 && at < bt) { bt = at; best = { tri: [tri[t], tri[t + 1], tri[t + 2]], bary: [1 - u - v, u, v].map((x) => +x.toFixed(6)) }; }
  }
  if (!best) throw new Error(`no skin from ${p.map((x) => x.toFixed(3))} along ${d.map((x) => x.toFixed(2))}`);
  return best;
}
const ringPoints = (ring) => ring.edges.map(([a, b, t]) => add(vpos(a), mul(sub(vpos(b), vpos(a)), t)));
const meanOf = (vs) => mul(vs.map(vpos).reduce(add, [0, 0, 0]), 1 / vs.length);
const mirror = (v) => { const [x, y, z] = vpos(v); let best = -1, bd = Infinity; for (let u = 0; u < n; u++) { const d = (P[u * 3] + x) ** 2 + (P[u * 3 + 1] - y) ** 2 + (P[u * 3 + 2] - z) ** 2; if (d < bd) { bd = d; best = u; } } return best; };
const hand = (s) => {
  const a = unit(sub(jTail(`metacarpal3.${s}`), jHead(`wrist.${s}`)));
  const k = sub(jHead(`finger2-1.${s}`), jHead(`finger5-1.${s}`));
  const across = unit(sub(k, mul(a, dot(k, a))));
  return { axis: a, dorsal: unit(s === 'L' ? cross(across, a) : cross(a, across)) };
};

// ---- landmarks
const sides = ['L', 'R'], sx = { L: 1, R: -1 };
const pick = (k, s) => { const [l, r] = side(`${k}-l`, `${k}-r`); return s === 'L' ? l : r; };
const lms = {};
lms.crown = surface(vpos(measures.points.crown[0]));
lms.forehead = surface(lm('forehead'));
for (const s of sides) {
  lms[`temple.${s}`] = surface(lm(pick('temple', s)));
  lms[`earTop.${s}`] = surface(lm(pick('ear-top', s)));
  lms[`earLobe.${s}`] = surface(lm(pick('ear-lobe', s)));
}
lms.noseBridge = surface(lm('nasion'));
const FACE = indexFor(['face']), NECKT = indexFor(['neck', 'torso']), TORSO = indexFor(['torso']);
// (the eye is a hole in the skin: its centre is the skin's point nearest the middle of the lids' opening)
for (const s of sides) lms[`eye.${s}`] = surface(mul(['eye-inner', 'eye-outer', 'lid-upper', 'lid-lower'].map((k) => lm(pick(k, s))).reduce(add, [0, 0, 0]), 0.25), FACE);
lms.neckBase = rayHit(jHead('neck01'), [0, -0.25, 1], NECKT);
const acromion = { L: measures.points.acromion_l[0], R: measures.points.acromion_r?.[0] ?? mirror(measures.points.acromion_l[0]) };
for (const s of sides) {
  lms[`shoulderTip.${s}`] = surface(vpos(acromion[s]));
  lms[`armpit.${s}`] = surface(add(jHead(`upperarm01.${s}`), [-sx[s] * 0.025, -0.07, 0]), indexFor(['torso', `upperArm.${s}`]));
  const elbow = s === 'L' ? measures.points.elbow_l : measures.points.elbow_r;
  lms[`elbow.${s}`] = rayHit(meanOf(elbow), [0, 0, -1], indexFor([`upperArm.${s}`, `forearm.${s}`]));
  const wrist = s === 'L' ? measures.points.wrist_l : measures.points.wrist_r;
  lms[`wrist.${s}`] = rayHit(meanOf(wrist), hand(s).dorsal, indexFor([`forearm.${s}`, `hand.${s}`]));
}
const waist = ringPoints(measures.rings.waist), hips = ringPoints(measures.rings.hips);
const extreme = (pts, f) => pts.reduce((a, b) => (f(b) > f(a) ? b : a));
lms.waistFront = surface(extreme(waist, (p) => p[2]));
lms.waistBack = surface(extreme(waist, (p) => -p[2]));
lms['waist.L'] = surface(extreme(waist, (p) => p[0]));
lms['waist.R'] = surface(extreme(waist, (p) => -p[0]));
lms['hip.L'] = surface(extreme(hips, (p) => p[0]));
lms['hip.R'] = surface(extreme(hips, (p) => -p[0]));
lms.crotch = surface(crotch);
const heel = { L: measures.points.heel_l[0], R: measures.points.heel_r?.[0] ?? mirror(measures.points.heel_l[0]) };
const toe = { L: measures.points.toe_l[0], R: measures.points.toe_r?.[0] ?? mirror(measures.points.toe_l[0]) };
for (const s of sides) {
  lms[`knee.${s}`] = rayHit(jHead(`lowerleg01.${s}`), [0, 0, 1], indexFor([`thigh.${s}`, `shin.${s}`]));
  lms[`ankle.${s}`] = rayHit(jHead(`foot.${s}`), [sx[s], 0, 0], indexFor([`shin.${s}`, `foot.${s}`]));
  lms[`heel.${s}`] = surface(vpos(heel[s]));
  lms[`ball.${s}`] = rayHit(mid(jHead(`toe1-1.${s}`), jHead(`toe5-1.${s}`)), [0, -1, 0], indexFor([`foot.${s}`, `toes.${s}`]));
  lms[`toeTip.${s}`] = surface(vpos(toe[s]));
}
for (const k of C.LANDMARKS) if (!lms[k]) throw new Error(`landmark ${k}: not found`);

// ---- sockets
/** the least-norm weights over `vs` whose weighted mean is p exactly (and sum to 1) */
function regress(p, vs) {
  const k = vs.length, A = vs.map((v) => [...vpos(v), 1]);
  // (A^T A) as 4x4 over the columns: M = Σ a_i a_i^T; w_i = a_i^T M^-1 b
  const M = Array.from({ length: 4 }, () => [0, 0, 0, 0]);
  for (const a of A) for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) M[r][c] += a[r] * a[c];
  const b = [...p, 1];
  // solve M y = b (Gaussian elimination, partial pivoting)
  const m = M.map((row, i) => [...row, b[i]]);
  for (let c = 0; c < 4; c++) {
    let piv = c;
    for (let r = c + 1; r < 4; r++) if (Math.abs(m[r][c]) > Math.abs(m[piv][c])) piv = r;
    [m[c], m[piv]] = [m[piv], m[c]];
    for (let r = c + 1; r < 4; r++) { const f = m[r][c] / m[c][c]; for (let q = c; q < 5; q++) m[r][q] -= f * m[c][q]; }
  }
  const y = [0, 0, 0, 0];
  for (let c = 3; c >= 0; c--) { let s = m[c][4]; for (let q = c + 1; q < 4; q++) s -= m[c][q] * y[q]; y[c] = s / m[c][c]; }
  const w = A.map((a) => a[0] * y[0] + a[1] * y[1] + a[2] * y[2] + a[3] * y[3]);
  const got = vs.reduce((acc, v, i) => add(acc, mul(vpos(v), w[i])), [0, 0, 0]);
  const err = Math.hypot(...sub(got, p)), sum = w.reduce((s, x) => s + x, 0);
  if (err > 1e-6 || Math.abs(sum - 1) > 1e-6) throw new Error(`socket regression: error ${err}, sum ${sum}`);
  void k;
  return w;
}
/** vertices of the allowed labels within r of p, spread (farthest points), `count` of them */
function spread(p, allowed, r, count) {
  const ok = new Set(allowed.map((x) => RI[x]));
  const near = [];
  for (let v = 0; v < n; v++) if (ok.has(labels[v]) && Math.hypot(...sub(vpos(v), p)) < r) near.push(v);
  if (near.length < 4) throw new Error(`socket at ${p.map((x) => x.toFixed(3))}: ${near.length} vertices within ${r} m`);
  const out = [near.reduce((a, b) => (Math.hypot(...sub(vpos(a), p)) < Math.hypot(...sub(vpos(b), p)) ? a : b))];
  const d = near.map((v) => Math.hypot(...sub(vpos(v), vpos(out[0]))));
  while (out.length < Math.min(count, near.length)) {
    let bi = 0;
    for (let i = 1; i < near.length; i++) if (d[i] > d[bi]) bi = i;
    out.push(near[bi]);
    for (let i = 0; i < near.length; i++) d[i] = Math.min(d[i], Math.hypot(...sub(vpos(near[i]), vpos(near[bi]))));
  }
  return out.sort((a, b) => a - b);
}
/** a bone's frame at rest (rig.json: Y head to tail; Z = normalise(n x Y), n the plane's normal; X = Y x Z) as a
 *  quaternion */
function boneQuat(name) {
  const b = bone(name), Y = unit(sub(J[b.tail], J[b.head]));
  const [p0, p1, p2] = b.plane.map((j) => J[j]);
  const nrm = cross(sub(p1, p0), sub(p2, p0));
  let Z = unit(cross(nrm, Y));
  if (!Number.isFinite(Z[0]) || Math.hypot(...cross(nrm, Y)) < 1e-9) Z = unit(cross([1, 0, 0], Y));
  const X = cross(Y, Z);
  // columns X, Y, Z: the bone's axes in the rig's frame (rows of R)
  return C.quatOf([X[0], Y[0], Z[0], X[1], Y[1], Z[1], X[2], Y[2], Z[2]]);
}
const sockets = {};
const sock = (name, boneName, p, allowed, r, count) => {
  const verts = spread(p, allowed, r, count), w = regress(p, verts);
  const s = surface(p, indexFor(allowed));
  sockets[name] = { bone: boneName, verts, w: w.map((x) => +x.toFixed(8)), tri: s.tri, rest: { pos: p.map((x) => +x.toFixed(6)), quat: boneQuat(boneName).map((x) => +x.toFixed(6)) } };
};
sock('head', 'head', mid(jHead('head'), jTail('head')), ['scalp', 'face'], 0.13, 16);
for (const s of sides) {
  sock(`eye.${s}`, 'head', jHead(`eye.${s}`), ['face'], 0.03, 10);
  sock(`ear.${s}`, 'head', lm(pick('ear-lobe', s)), ['face', 'scalp', 'neck'], 0.012, 6);
}
sock('neck', 'neck01', jHead('neck01'), ['neck', 'torso'], 0.08, 12);
for (const s of sides) {
  sock(`wrist.${s}`, `lowerarm02.${s}`, mid(jTail(`lowerarm02.${s}`), jHead(`wrist.${s}`)), [`forearm.${s}`, `hand.${s}`], 0.04, 12);
  for (let f = 1; f <= 5; f++) {
    const b = f === 1 ? `finger1-2.${s}` : `finger${f}-1.${s}`;
    sock(`ring${f}.${s}`, b, mid(jHead(b), jTail(b)), [`hand.${s}`], f === 1 ? 0.016 : 0.013, 8);
  }
  const h = hand(s);
  // (the grip: in front of the palm's middle, where a held thing's handle is)
  sock(`hand.${s}`, `wrist.${s}`, add(mid(jHead(`metacarpal3.${s}`), jTail(`metacarpal3.${s}`)), mul(h.dorsal, -0.03)), [`hand.${s}`], 0.07, 12);
}
// (the belt line: between the waist's ring and the hips', where a belt or a holster sits)
const centroid = (pts) => mul(pts.reduce(add, [0, 0, 0]), 1 / pts.length);
sock('hips', 'root', add(mul(centroid(waist), 0.55), mul(centroid(hips), 0.45)), ['torso', 'thigh.L', 'thigh.R'], 0.24, 16);
{
  const back = rayHit(jHead('spine01'), [0, 0, -1], TORSO), at = C.landmarkAt(back, P);
  sock('back', 'spine01', add(at, [0, 0, -0.03]), ['torso'], 0.14, 12);
}
for (const s of sides) {
  const a = jHead(`foot.${s}`), sole = Math.min(...Array.from({ length: n }, (_, v) => (labels[v] === RI[`foot.${s}`] ? P[v * 3 + 1] : Infinity)));
  sock(`foot.${s}`, `foot.${s}`, [a[0], sole, a[2] + 0.035], [`foot.${s}`, `toes.${s}`], 0.13, 12);
}
for (const k of C.SOCKETS) if (!sockets[k]) throw new Error(`socket ${k}: not made`);

// ---- out
const bin = C.writeContractBin(labels, field, check);
writeFileSync(`${PACK}/contract.bin`, bin);
const sha = (b) => createHash('sha256').update(b).digest('hex');
const counts = Object.fromEntries(R.map((r, i) => [r, labels.reduce((s, x) => s + (x === i ? 1 : 0), 0)]));
const json = {
  version: C.CONTRACT_VERSION,
  tool: 'tools/human/contract.mjs',
  base: { file: 'base.bin', check },
  regions: [...R],
  landmarks: Object.fromEntries(C.LANDMARKS.map((k) => [k, lms[k]])),
  sockets: Object.fromEntries(C.SOCKETS.map((k) => [k, sockets[k]])),
  baseLayer: { iso: 0.5, offset: 0.0018, covers: ['torso'] },
  measurements: { file: 'measures.json', lengths: Object.keys(measures.lengths), rings: Object.keys(measures.rings) },
  files: { 'contract.bin': { bytes: bin.length, sha256: sha(bin) } },
};
writeFileSync(`${PACK}/contract.json`, `${JSON.stringify(json, null, 1)}\n`);
// ---- the self-check: what the contract promises, on the base body and on the base body moved rigidly
{
  const fail = (m) => { throw new Error(`contract check: ${m}`); };
  const c = C.readContractBin(bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.byteLength), json);
  if (c.labels.length !== n || c.baseLayer.length !== n) fail('contract.bin: sizes');
  // a rigid move: turned 0.7 about y and 0.2 about x, and shifted
  const cy = Math.cos(0.7), sy = Math.sin(0.7), cx = Math.cos(0.2), sxn = Math.sin(0.2);
  const Rm = [cy, sy * sxn, sy * cx, 0, cx, -sxn, -sy, cy * sxn, cy * cx];
  const tr = [0.3, -0.1, 2];
  const move = (p) => [0, 1, 2].map((a) => Rm[a * 3] * p[0] + Rm[a * 3 + 1] * p[1] + Rm[a * 3 + 2] * p[2] + tr[a]);
  const moved = new Float32Array(3 * n);
  for (let v = 0; v < n; v++) moved.set(move(vpos(v)), 3 * v);
  const qR = C.quatOf(Rm);
  const turn = (q, v) => { // v turned by q
    const [x, y, z, w] = q, ix = w * v[0] + y * v[2] - z * v[1], iy = w * v[1] + z * v[0] - x * v[2], iz = w * v[2] + x * v[1] - y * v[0], iw = -x * v[0] - y * v[1] - z * v[2];
    return [ix * w + iw * -x + iy * -z - iz * -y, iy * w + iw * -y + iz * -x - ix * -z, iz * w + iw * -z + ix * -y - iy * -x];
  };
  let worst = 0, worstQ = 0;
  for (const k of C.SOCKETS) {
    const s = json.sockets[k], at = C.socketAt(s, P, P), there = C.socketAt(s, P, moved);
    worst = Math.max(worst, Math.hypot(...sub(at.pos, s.rest.pos)), Math.hypot(...sub(there.pos, move(s.rest.pos))));
    // (the socket's axes on the moved body: the rest axes moved)
    for (const ax of [[1, 0, 0], [0, 1, 0], [0, 0, 1]]) {
      worstQ = Math.max(worstQ, Math.hypot(...sub(turn(at.quat, ax), turn(s.rest.quat, ax))), Math.hypot(...sub(turn(there.quat, ax), turn(qR, turn(s.rest.quat, ax)))));
    }
  }
  if (worst > 2e-5 || worstQ > 1e-4) fail(`sockets off by ${worst} m, ${worstQ} in their axes`);
  // the binding: points 1 cm off the skin round the body, bound, put back on the base body and on the moved one
  const pts = [];
  for (let v = 0; v < n; v += 97) pts.push(...add(vpos(v), mul([N[3 * v], N[3 * v + 1], N[3 * v + 2]], 0.01)));
  const bnd = C.bindToBody(pts, P, tri, ALL), back = new Float32Array(pts.length), on = new Float32Array(pts.length);
  C.placeOnBody(bnd, P, back);
  C.placeOnBody(bnd, moved, on);
  let bindErr = 0;
  for (let i = 0; i < pts.length / 3; i++) {
    const p = [pts[3 * i], pts[3 * i + 1], pts[3 * i + 2]];
    bindErr = Math.max(bindErr, Math.hypot(...sub([back[3 * i], back[3 * i + 1], back[3 * i + 2]], p)), Math.hypot(...sub([on[3 * i], on[3 * i + 1], on[3 * i + 2]], move(p))));
  }
  if (bindErr > 2e-5) fail(`the binding off by ${bindErr} m`);
  // the push: a point bound 1 cm inside the skin comes out to epsilon
  const inside = C.bindToBody(add(vpos(4000), mul([N[12000], N[12001], N[12002]], -0.01)), P, tri, ALL), pushed = new Float32Array(3);
  C.placeOnBody(inside, P, pushed, { epsilon: 0.002, index: ALL });
  {
    const w = [0, 0, 0], t = ALL.closest(pushed, w, 8);
    if (t < 0) fail('the push: no skin');
    const a = vpos(tri[t]), nrm = unit(cross(sub(vpos(tri[t + 1]), a), sub(vpos(tri[t + 2]), a)));
    const at = [0, 1, 2].map((k) => w[0] * P[tri[t] * 3 + k] + w[1] * P[tri[t + 1] * 3 + k] + w[2] * P[tri[t + 2] * 3 + k]);
    if (dot(sub(pushed, at), nrm) < 0.0019) fail(`the push: ${dot(sub(pushed, at), nrm)} m off the skin`);
  }
  // the minors safeguard: the base layer worn under 18 whatever the outfit, never put aside; not over 18
  const asked = { items: [{ slot: 'base', garment: 'someone/other' }, { slot: 'torso', garment: 'tee' }] };
  for (const age of [0, 8, 15, 17.99]) {
    const w = C.withBaseLayer(asked, age);
    if (w.items[0].garment !== C.BASE_LAYER_GARMENT || !w.items.some((i) => i.garment === 'tee') || C.withBaseLayer(w, age).items.length !== w.items.length) fail(`the base layer at ${age}`);
  }
  if (C.withBaseLayer(asked, 18) !== asked || C.withBaseLayer(asked, 40) !== asked) fail('the base layer over 18');
  // the base layer's field covers the torso's middle and the hips, and not the face, hands or feet
  const mean = (r) => { let s = 0, k = 0; for (let v = 0; v < n; v++) if (labels[v] === RI[r]) { s += field[v]; k++; } return s / k; };
  if (mean('torso') < 0.75 || mean('face') > 0.001 || mean('hand.L') > 0.001 || mean('foot.R') > 0.001) fail('the base layer\'s field');
  // the edge the triangles draw (the 0.5 line of the field as packed, each edge it crosses) on the layer's curves: a
  // corner of an edge's triangle off the ramp (clamped, or fenced off by the weights) would bend it off them
  let edgeErr = 0, edges = 0;
  for (let t = 0; t < tri.length; t += 3) for (let e = 0; e < 3; e++) {
    const a = tri[t + e], b = tri[t + (e + 1) % 3], fa = c.baseLayer[a] - 0.5, fb = c.baseLayer[b] - 0.5;
    if (a > b || fa * fb >= 0) continue;
    const u = fa / (fa - fb), q = add(vpos(a), mul(sub(vpos(b), vpos(a)), u)), l = layerAt(...q);
    edgeErr = Math.max(edgeErr, Math.abs(l.ramp - 0.5) / l.slope);
    edges++;
  }
  if (edges < 200 || edgeErr > 0.0025) fail(`the base layer's edge: ${edges} edges, ${(edgeErr * 1000).toFixed(1)} mm off its curves`);
  // shoes: a 6 cm heel on a 15 cm heel-to-ball pitches the ankle and hides the toes unless open
  const sp = C.shoePose({ heelHeight: 0.06, ballThickness: 0.01, toeBox: 'round', toeStiffness: 0.5 }, 0.15);
  if (!(sp.anklePitch > 0.3 && sp.anklePitch < 0.36) || sp.rootLift !== 0.01 || sp.hide.regions?.length !== 2) fail('the shoe pose');
  console.log(`check: sockets ${(worst * 1e6).toFixed(1)} um and ${worstQ.toExponential(1)} in their axes; the binding ${(bindErr * 1e6).toFixed(1)} um; the base layer (its edge within ${(edgeErr * 1000).toFixed(1)} mm of its curves), the shoe: ok`);
}

const covered = field.reduce((s, x) => s + (x > 0.5 ? 1 : 0), 0);
console.log(`contract: ${n} vertices; regions ${JSON.stringify(counts)}; base layer over ${covered} vertices; ${C.LANDMARKS.length} landmarks; ${C.SOCKETS.length} sockets; contract.bin ${bin.length} B`);
