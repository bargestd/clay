// The Wardrobe's procedural test garments (PROMPT §13, task 0.5), made on a band's reference body so the checks own no
// art. Every one is closed (a shell with thickness), carries the manifest fields the importer will read (§6: category,
// layer, age band, rigid groups, openings, heel, eyewear, licence), and is written as an OBJ with a JSON sidecar:
//   - tops: offset shells of the torso and the arms, with sleeves of three lengths (short, three-quarter, long) and a
//     sleeveless vest; the long-sleeved shirt carries buttons, each its own small component and rigid group; and for
//     Phase E a jumper (mid) and a jacket (outer) to wear over them (layerGarments);
//   - bottoms: shorts and trousers, each leg its own tube below the crotch (leg separation);
//   - a cap: the crown shell, and the brim as a separate component (a rigid group);
//   - glasses: the front (two rims and the bridge) and two temples, each a rigid group, hinged at the front's corners;
//   - shoes: the upper (deformable), a separate sole, and a heel block, 4 cm from the heel of the foot to the ground.
// Sizes that real grading keeps by band rather than by proportion (buttons, the brim) come from BAND_DETAIL, as
// research.md's "detail sizes by band" says.
import { add, sub, mul, dot, cross, len, unit, lerp, vget, boundaryLoops, vertexNormals, REGION } from './lib.mjs';

/** detail sizes by band (m), not by the body's proportions */
export const BAND_DETAIL = {
  infant: { buttons: 3, buttonRadius: 0.005, brim: 0.045 },
  child: { buttons: 4, buttonRadius: 0.0055, brim: 0.055 },
  teen: { buttons: 5, buttonRadius: 0.006, brim: 0.065 },
  adult: { buttons: 6, buttonRadius: 0.007, brim: 0.07 },
};

const LICENCE = { source: 'procedural (tools/human/wardrobe/test_garments.mjs)', licence: 'CC0-1.0', author: 'adam' };

// ---- a mesh being built: vertices, triangles, and named parts (triangle ranges, each a material)
class Builder {
  constructor() { this.P = []; this.T = []; this.parts = []; this.part = null; this.vgroup = []; this.group = 0; }
  begin(name, { material = name, rigid = false, group = 0 } = {}) {
    this.part = { name, material, rigid, first: this.T.length / 3, count: 0, group };
    this.parts.push(this.part); this.group = group;
  }
  v(p) { this.P.push(p[0], p[1], p[2]); this.vgroup.push(this.group); return this.P.length / 3 - 1; }
  tri(a, b, c) { this.T.push(a, b, c); this.part.count++; }
  /** a quad a b c d, turned so its normal points along `want` */
  quad(a, b, c, d, want) {
    const pa = vget(this.P, a), n = cross(sub(vget(this.P, b), pa), sub(vget(this.P, c), pa));
    if (dot(n, want) >= 0) { this.tri(a, b, c); this.tri(a, c, d); } else { this.tri(a, c, b); this.tri(a, d, c); }
  }
  /** a convex polygon (points in order on a plane) extruded along `axis` by h: a closed prism */
  prism(poly, axis, h) {
    const n = poly.length, c = mul(poly.reduce((s, p) => add(s, p), [0, 0, 0]), 1 / n);
    const lo = poly.map((p) => this.v(p)), hi = poly.map((p) => this.v(add(p, mul(axis, h))));
    const cl = this.v(c), ch = this.v(add(c, mul(axis, h)));
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      this.fan(ch, hi[i], hi[j], axis);
      this.fan(cl, lo[i], lo[j], mul(axis, -1));
      const mid = mul(add(poly[i], poly[j]), 0.5);
      this.quad(lo[i], lo[j], hi[j], hi[i], sub(mid, c));
    }
    return { lo, hi };
  }
  fan(c, a, b, want) {
    const pc = vget(this.P, c), n = cross(sub(vget(this.P, a), pc), sub(vget(this.P, b), pc));
    if (dot(n, want) >= 0) this.tri(c, a, b); else this.tri(c, b, a);
  }
  /** an oriented box: centre, three half-axes */
  box(c, ax, ay, az) {
    const poly = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => add(add(sub(c, az), mul(ax, i)), mul(ay, j)));
    return this.prism(poly, unit(az), 2 * len(az));
  }
  /** a shell of thickness `t`, `c` off a body's surface, over the body triangles whose corners all pass keep(v);
   *  returns the shell's openings: the outer surface's boundary loops (vertex ids here, body ids) */
  shell(b, keep, c, t, against = b) {
    const T = b.tri, sel = [];
    for (let i = 0; i < T.length; i += 3) if (keep(T[i]) && keep(T[i + 1]) && keep(T[i + 2])) sel.push(T[i], T[i + 1], T[i + 2]);
    const local = new Map(), ids = [];
    for (const v of sel) if (!local.has(v)) { local.set(v, ids.length); ids.push(v); }
    const outer = ids.map((v) => this.v(add(vget(b.pos, v), mul(vget(b.normals, v), c + t))));
    const inner = ids.map((v) => this.v(add(vget(b.pos, v), mul(vget(b.normals, v), c))));
    // where offsets along the normals fold into the body (the crotch, the armpits, between toes), push out to the
    // clearance from the closest point of the skin (a few rounds, as §7.4 will in the kernel)
    if (against?.index) this.pushOut(against, inner, c).pushOut(against, outer, c + t);
    const lt = sel.map((v) => local.get(v));
    for (let i = 0; i < lt.length; i += 3) {
      this.tri(outer[lt[i]], outer[lt[i + 1]], outer[lt[i + 2]]);
      this.tri(inner[lt[i]], inner[lt[i + 2]], inner[lt[i + 1]]);
    }
    const loops = boundaryLoops(lt);
    // the rim: the outer surface has the edge a→b, the inner b→a; the rim takes b→a outside and a→b inside
    for (const loop of loops) for (let k = 0; k < loop.length; k++) {
      const a = loop[k], bb = loop[(k + 1) % loop.length];
      this.tri(outer[bb], outer[a], inner[a]);
      this.tri(outer[bb], inner[a], inner[bb]);
    }
    return { triangles: lt.length / 3, openings: loops.map((l) => ({ outer: l.map((i) => outer[i]), body: l.map((i) => ids[i]) })) };
  }
  /** move each vertex in `ids` that is nearer the body than `d` (or inside it) to `d` off its closest skin point */
  pushOut(b, ids, d, rounds = 8) {
    const w = [0, 0, 0];
    for (let r = 0; r < rounds; r++) {
      let moved = 0;
      for (const v of ids) {
        const p = vget(this.P, v), t = b.index.closest(p, w, 12);
        if (t < 0) continue;
        let q = [0, 0, 0], nq = [0, 0, 0];
        for (let k = 0; k < 3; k++) { const c = b.tri[t + k]; q = add(q, mul(vget(b.pos, c), w[k])); nq = add(nq, mul(vget(b.normals, c), w[k])); }
        const off = sub(p, q), s = len(off) * (dot(off, nq) < 0 ? -1 : 1);
        if (s >= d - 1e-5) continue;
        const dir = s > 1e-6 ? unit(off) : unit(nq), np = add(q, mul(dir, d));
        this.P[v * 3] = np[0]; this.P[v * 3 + 1] = np[1]; this.P[v * 3 + 2] = np[2];
        moved++;
      }
      if (!moved) break;
    }
    return this;
  }
  done() { return { positions: Float32Array.from(this.P), indices: Uint32Array.from(this.T), parts: this.parts, vertexGroup: Uint8Array.from(this.vgroup) }; }
}

// ---- where things are on the body
const side = (r) => (r.endsWith('.L') ? 'L' : r.endsWith('.R') ? 'R' : '');
const regionOf = (b, v) => b.regionNames[b.labels[v]];
const mean = (...p) => mul(p.reduce((s, q) => add(s, q), [0, 0, 0]), 1 / p.length);

/** a body's measures for the garments: heights and the arms' parameter (0 shoulder, 1 elbow, 2 wrist) per vertex */
function measure(b) {
  const L = b.landmarks;
  b.regionNames = Object.keys(REGION);
  const waist = mean(L.waistFront, L.waistBack, L['waist.L'], L['waist.R']);
  const m = { waistY: waist[1], crotchY: L.crotch[1], kneeY: (L['knee.L'][1] + L['knee.R'][1]) / 2, stature: 0 };
  for (let v = 1; v < b.pos.length; v += 3) m.stature = Math.max(m.stature, b.pos[v]);
  m.hemY = (m.waistY + m.crotchY) / 2;
  const n = b.pos.length / 3, s = new Float32Array(n).fill(-1);
  const segT = (p, a, c) => { const d = sub(c, a), t = Math.min(1, Math.max(0, dot(sub(p, a), d) / dot(d, d))); return [t, len(sub(p, add(a, mul(d, t))))]; };
  for (let v = 0; v < n; v++) {
    const r = regionOf(b, v), sd = side(r);
    if (!/^(upperArm|forearm|hand)\./.test(r)) continue;
    const p = vget(b.pos, v), sh = L[`shoulderTip.${sd}`], el = L[`elbow.${sd}`], wr = L[`wrist.${sd}`];
    const [t1, d1] = segT(p, sh, el), [t2, d2] = segT(p, el, wr);
    s[v] = d1 <= d2 ? t1 : 1 + t2;
    if (r.startsWith('hand.')) s[v] = Math.max(s[v], 2.01);
  }
  m.armS = s;
  return m;
}

function nearestLandmark(b, pts, names) {
  const c = mean(...pts);
  let best = null, bd = Infinity;
  for (const nme of names) { const d = len(sub(b.landmarks[nme], c)); if (d < bd) { bd = d; best = nme; } }
  return best;
}

function openingsOf(b, opens, names, label) {
  return opens.map((o) => ({ name: label(nearestLandmark(b, o.body.map((v) => vget(b.pos, v)), names)), landmark: nearestLandmark(b, o.body.map((v) => vget(b.pos, v)), names), loopVertexIds: o.outer }));
}

// ---- the garments

function top(b, m, band, { name, category, sleeve, buttons = false, layer = 'inner', fitTemplate = 'regular', off = 0.005, thick = 0.0025, hemY = m.hemY }) {
  const B = new Builder();
  B.begin('body', { material: 'cloth' });
  const keep = (v) => {
    const r = regionOf(b, v);
    if (r === 'torso') return b.pos[v * 3 + 1] > hemY;
    if (/^(upperArm|forearm)\./.test(r)) return m.armS[v] >= 0 && m.armS[v] <= sleeve;
    return false;
  };
  const sh = B.shell(b, keep, off, thick);
  const names = ['neckBase', 'shoulderTip.L', 'shoulderTip.R', 'elbow.L', 'elbow.R', 'wrist.L', 'wrist.R', 'hip.L', 'hip.R', 'waistFront', 'armpit.L', 'armpit.R'];
  const openings = openingsOf(b, sh.openings, names, (l) => (l === 'neckBase' ? 'neck' : /^(hip|waist)/.test(l) ? 'hem' : `sleeve.${l.slice(-1)}`));
  const rigidGroups = [];
  if (buttons) {
    const d = BAND_DETAIL[band], neck = b.landmarks.neckBase[1], P = B.P;
    const nOuter = sh.openings.length ? null : null; void nOuter;
    for (let k = 0; k < d.buttons; k++) {
      const y = lerp([0, neck - 0.05 * m.stature / 1.7, 0], [0, m.hemY + 0.04 * m.stature / 1.7, 0], k / Math.max(1, d.buttons - 1))[1];
      let best = -1, bz = -Infinity;
      for (let v = 0; v < P.length / 3; v++) {
        if (B.vgroup[v] !== 0 || Math.abs(P[v * 3 + 1] - y) > 0.012 || Math.abs(P[v * 3]) > 0.02) continue;
        if (P[v * 3 + 2] > bz) { bz = P[v * 3 + 2]; best = v; }
      }
      if (best < 0) continue;
      const p = vget(P, best), axis = unit([0, 0.15, 1]), u = unit(cross(axis, [0, 1, 0])), w = cross(u, axis);
      const id = rigidGroups.length + 1;
      rigidGroups.push({ id, name: `button.${id}`, mode: 'rigid' });
      B.begin(`button.${id}`, { material: 'button_rigid', rigid: true, group: id });
      const ring = Array.from({ length: 12 }, (_, i) => { const a = (i / 12) * 2 * Math.PI; return add(add(p, mul(u, Math.cos(a) * d.buttonRadius)), mul(w, Math.sin(a) * d.buttonRadius)); });
      B.prism(ring, axis, 0.0025);
    }
  }
  return { name, category, layer, fitTemplate, mesh: B.done(), rigidGroups, openings, expect: { openings: sleeve < 0 ? 4 : 4, buttons: buttons ? BAND_DETAIL[band].buttons : 0 } };
}

function bottom(b, m, { name, category, trousers }) {
  const B = new Builder();
  B.begin('body', { material: 'cloth' });
  const mid = (m.crotchY + m.kneeY) / 2, ankle = (b.landmarks['ankle.L'][1] + b.landmarks['ankle.R'][1]) / 2;
  const keep = (v) => {
    const r = regionOf(b, v), y = b.pos[v * 3 + 1];
    if (r === 'torso') return y < m.waistY;
    if (r.startsWith('thigh.')) return trousers || y > mid;
    if (r.startsWith('shin.')) return trousers && y > ankle + 0.03 * m.stature / 1.7;
    return false;
  };
  const sh = B.shell(b, keep, 0.005, 0.0025);
  const names = ['waistFront', 'waistBack', 'waist.L', 'waist.R', 'knee.L', 'knee.R', 'ankle.L', 'ankle.R'];
  const openings = openingsOf(b, sh.openings, names, (l) => (/^waist/.test(l) ? 'waist' : `leg.${l.slice(-1)}`));
  return { name, category, layer: 'inner', fitTemplate: 'regular', mesh: B.done(), rigidGroups: [], openings, expect: { openings: 3 } };
}

function cap(b, band) {
  const L = b.landmarks, B = new Builder();
  B.begin('crown', { material: 'cloth' });
  const f = add(L.forehead, [0, 0.004, 0]), eL = add(L['earTop.L'], [0, 0.012, 0]), eR = add(L['earTop.R'], [0, 0.012, 0]);
  let n = unit(cross(sub(eL, f), sub(eR, f)));
  if (dot(sub(L.crown, f), n) < 0) n = mul(n, -1);
  const keep = (v) => { const r = regionOf(b, v); return (r === 'scalp' || r === 'face') && dot(sub(vget(b.pos, v), f), n) > 0; };
  const sh = B.shell(b, keep, 0.008, 0.003);
  // the brim: the front of the opening, carried forward and a little down; its own component and rigid group
  const loop = sh.openings[0]?.outer ?? [];
  const centre = mean(L['earTop.L'], L['earTop.R']), d = BAND_DETAIL[band];
  const ang = (p) => Math.atan2(p[0] - centre[0], p[2] - centre[2]);
  // the opening's front, resampled at even angles and smoothed (the cut follows mesh edges, so it zigzags)
  const loopPts = loop.map((v) => vget(B.P, v));
  const raw = [];
  for (let k = 0; k <= 24; k++) {
    const a = -0.95 + (1.9 * k) / 24;
    let best = null, bd = Infinity;
    for (const p of loopPts) { const d = Math.abs(ang(p) - a); if (d < bd) { bd = d; best = p; } }
    const r = Math.hypot(best[0] - centre[0], best[2] - centre[2]);
    raw.push({ a, r, y: best[1] });
  }
  const sm = (k, key) => { let s = 0, n = 0; for (let j = Math.max(0, k - 3); j <= Math.min(raw.length - 1, k + 3); j++) { s += raw[j][key]; n++; } return s / n; };
  const arc = raw.map((x, k) => {
    // the brim's inner edge stays on or outside the crown: the largest radius nearby, the smoothed height
    let r = 0;
    for (let j = Math.max(0, k - 2); j <= Math.min(raw.length - 1, k + 2); j++) r = Math.max(r, raw[j].r);
    return [centre[0] + Math.sin(x.a) * r, sm(k, 'y'), centre[2] + Math.cos(x.a) * r];
  });
  const rigidGroups = [{ id: 1, name: 'brim', mode: 'rigid' }];
  B.begin('brim', { material: 'brim_rigid', rigid: true, group: 1 });
  const up = [0, 1, 0], th = 0.003;
  const inner = arc.map((p) => add(p, [0, -0.002, 0]));
  const outer = arc.map((p, i) => {
    const a = ang(p), dir = unit([Math.sin(a), -0.15, Math.cos(a)]);
    return add(inner[i], mul(dir, d.brim * Math.pow(Math.cos(a), 0.6)));
  });
  const iT = inner.map((p) => B.v(add(p, mul(up, th / 2)))), iB = inner.map((p) => B.v(add(p, mul(up, -th / 2))));
  const oT = outer.map((p) => B.v(add(p, mul(up, th / 2)))), oB = outer.map((p) => B.v(add(p, mul(up, -th / 2))));
  for (let i = 0; i + 1 < arc.length; i++) {
    const out = sub(mean(outer[i], outer[i + 1]), mean(inner[i], inner[i + 1]));
    B.quad(iT[i], iT[i + 1], oT[i + 1], oT[i], up);
    B.quad(iB[i], iB[i + 1], oB[i + 1], oB[i], mul(up, -1));
    B.quad(oT[i], oT[i + 1], oB[i + 1], oB[i], out);
    B.quad(iT[i], iT[i + 1], iB[i + 1], iB[i], mul(out, -1));
  }
  const k = arc.length - 1;
  if (k > 0) {
    B.quad(iT[0], oT[0], oB[0], iB[0], sub(inner[0], inner[1]));
    B.quad(iT[k], oT[k], oB[k], iB[k], sub(inner[k], inner[k - 1]));
  }
  const openings = [{ name: 'head', landmark: 'forehead', loopVertexIds: loop }];
  return { name: 'cap', category: 'headwear.hat', layer: 'head', fitTemplate: 'fitted', mesh: B.done(), rigidGroups, openings, expect: { openings: 1, components: 2 } };
}

function glasses(b) {
  const L = b.landmarks, B = new Builder();
  const eL = L['eye.L'], eR = L['eye.R'], ipd = len(sub(eL, eR));
  const lw = 0.74 * ipd, lh = 0.5 * ipd, bar = 0.0015, dep = 0.002, y0 = (eL[1] + eR[1]) / 2;
  // the front sits 3 mm clear of the face under the rims (an infant's cheeks come forward of the eyes)
  const head = [];
  for (let v = 0; v < b.pos.length / 3; v++) if (/^(scalp|face|neck)$/.test(regionOf(b, v))) head.push(vget(b.pos, v));
  let faceZ = Math.max(eL[2], eR[2], L.noseBridge[2]);
  for (const p of head) for (const e of [eL, eR]) {
    if (Math.abs(p[0] - e[0]) <= lw / 2 + 2 * bar && Math.abs(p[1] - y0) <= lh / 2 + 2 * bar) faceZ = Math.max(faceZ, p[2]);
  }
  const front = faceZ + 0.003 + dep;
  const X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1];
  const rigidGroups = [{ id: 1, name: 'front', mode: 'rigid' }, { id: 2, name: 'temple.L', mode: 'rigid' }, { id: 3, name: 'temple.R', mode: 'rigid' }];
  B.begin('front', { material: 'frame_rigid', rigid: true, group: 1 });
  for (const e of [eL, eR]) {
    const c = [e[0], y0, front];
    B.box(add(c, [0, lh / 2, 0]), mul(X, lw / 2 + bar), mul(Y, bar), mul(Z, dep));
    B.box(add(c, [0, -lh / 2, 0]), mul(X, lw / 2 + bar), mul(Y, bar), mul(Z, dep));
    B.box(add(c, [lw / 2, 0, 0]), mul(X, bar), mul(Y, lh / 2), mul(Z, dep));
    B.box(add(c, [-lw / 2, 0, 0]), mul(X, bar), mul(Y, lh / 2), mul(Z, dep));
  }
  const bridgeY = Math.max(y0 + lh * 0.15, L.noseBridge[1] + 0.002);
  const br = B.box([0, bridgeY, front], mul(X, Math.max(0.002, Math.abs(eL[0] - eR[0]) / 2 - lw / 2)), mul(Y, bar), mul(Z, dep));
  const bridgeAnchor = br.lo[0];
  const eyewear = { bridgeAnchor, hingeL: -1, hingeR: -1, templeTipL: -1, templeTipR: -1 };
  for (const [s, g] of [['L', 2], ['R', 3]]) {
    const e = s === 'L' ? eL : eR, sg = Math.sign(e[0]) || (s === 'L' ? 1 : -1);
    // the temple runs straight back from the hinge to over the ear, 3 mm clear of the side of the head all the way
    const hy = y0 + lh * 0.3, hz = front - dep, tipY = L[`earTop.${s}`][1] + 0.002, tipZ = L[`earTop.${s}`][2] - 0.01;
    let ax = Math.max(Math.abs(e[0]) + lw / 2 + bar, Math.abs(L[`temple.${s}`][0]) + 0.004);
    for (let k = 0; k <= 16; k++) {
      const y = hy + (tipY - hy) * (k / 16), z = hz + (tipZ - hz) * (k / 16);
      for (const p of head) if (Math.sign(p[0]) === sg && Math.abs(p[1] - y) < 0.006 && Math.abs(p[2] - z) < 0.006) ax = Math.max(ax, Math.abs(p[0]) + 0.003 + 0.0015);
    }
    const hinge = [sg * ax, hy, hz], tip = [sg * ax, tipY, tipZ];
    const dir = unit(sub(tip, hinge)), side = unit(cross(dir, Y)), up = cross(side, dir);
    B.begin(`temple.${s}`, { material: 'frame_rigid', rigid: true, group: g });
    const poly = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => add(add(hinge, mul(side, i * 0.0015)), mul(up, j * 0.002)));
    const pr = B.prism(poly, dir, len(sub(tip, hinge)));
    eyewear[`hinge${s}`] = pr.lo[0];
    eyewear[`templeTip${s}`] = pr.hi[0];
  }
  return { name: 'glasses', category: 'eyewear', layer: 'face', fitTemplate: 'fitted', mesh: B.done(), rigidGroups, openings: [], eyewear, expect: { openings: 0 } };
}

/** the convex hull of 2D points (x, z), counter-clockwise seen from above (+Y) */
function hull(pts) {
  const p = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const crs = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo = [], hi = [];
  for (const q of p) { while (lo.length >= 2 && crs(lo.at(-2), lo.at(-1), q) <= 0) lo.pop(); lo.push(q); }
  for (const q of p.reverse()) { while (hi.length >= 2 && crs(hi.at(-2), hi.at(-1), q) <= 0) hi.pop(); hi.push(q); }
  return lo.slice(0, -1).concat(hi.slice(0, -1));
}
/** a convex polygon clipped to the half-plane dot(p - o, d) <= 0 (2D) */
function clip(poly, o, d) {
  const out = [], f = (p) => (p[0] - o[0]) * d[0] + (p[1] - o[1]) * d[1];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], c = poly[(i + 1) % poly.length], fa = f(a), fc = f(c);
    if (fa <= 0) out.push(a);
    if ((fa <= 0) !== (fc <= 0)) { const t = fa / (fa - fc); out.push([a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t]); }
  }
  return out;
}

/** a foot's toe box: sections across the foot's axis (heel to toe tip), each the convex hull of the foot's vertices
 *  near it, cut at `cut` (the ankle) and resampled at M angles; joined into a tube, closed at the heel and the toe, open
 *  over the cut. As a mesh with normals, for Builder.shell. */
function toeBox(b, s, cut, N = 24, M = 20) {
  const L = b.landmarks, Y = [0, 1, 0];
  const heel = L[`heel.${s}`], toe = L[`toeTip.${s}`], ax = unit([toe[0] - heel[0], 0, toe[2] - heel[2]]), lat = cross(Y, ax);
  const pts = [];
  for (let v = 0; v < b.pos.length / 3; v++) {
    const r = regionOf(b, v), p = vget(b.pos, v);
    // (a little above the cut too, so a section the leg passes through is cut flat there: the opening)
    if ((r === `foot.${s}` || r === `toes.${s}` || r === `shin.${s}`) && p[1] < cut + 0.015) pts.push([dot(p, ax), dot(p, lat), p[1]]);
  }
  let umin = Infinity, umax = -Infinity;
  for (const p of pts) { umin = Math.min(umin, p[0]); umax = Math.max(umax, p[0]); }
  const step = (umax - umin) / (N - 1), secs = [];
  for (let i = 0; i < N; i++) {
    const u = umin + 0.002 + (umax - umin - 0.004) * (i / (N - 1));
    const slab = pts.filter((p) => Math.abs(p[0] - u) < 0.9 * step).map((p) => [p[1], p[2]]);
    if (slab.length < 3) continue;
    const h = clip(hull(slab), [0, cut], [0, 1]);
    if (h.length < 3) continue;
    const c2 = [h.reduce((q, p) => q + p[0], 0) / h.length, h.reduce((q, p) => q + p[1], 0) / h.length];
    const ring = [];
    for (let j = 0; j < M; j++) {
      const a = (2 * Math.PI * j) / M, d = [Math.cos(a), Math.sin(a)];
      let best = 0;
      for (let k = 0; k < h.length; k++) {
        const p0 = h[k], p1 = h[(k + 1) % h.length], e = [p1[0] - p0[0], p1[1] - p0[1]], den = d[0] * e[1] - d[1] * e[0];
        if (Math.abs(den) < 1e-12) continue;
        const w = [p0[0] - c2[0], p0[1] - c2[1]], tt = (w[0] * e[1] - w[1] * e[0]) / den, ss = (w[0] * d[1] - w[1] * d[0]) / den;
        if (ss >= -1e-9 && ss <= 1 + 1e-9 && tt > best) best = tt;
      }
      const q = [c2[0] + d[0] * best, c2[1] + d[1] * best];
      ring.push(add(add(mul(ax, u), mul(lat, q[0])), mul(Y, q[1])));
    }
    secs.push({ ring, centre: add(add(mul(ax, u), mul(lat, c2[0])), mul(Y, c2[1])) });
  }
  const P = [], T = [], at = (i, j) => i * M + (j % M);
  for (const sec of secs) for (const p of sec.ring) P.push(...p);
  const face = (a, bb, c, want) => {
    const pa = vget(P, a), n = cross(sub(vget(P, bb), pa), sub(vget(P, c), pa));
    if (dot(n, want) >= 0) T.push(a, bb, c); else T.push(a, c, bb);
  };
  const onCut = (v) => P[v * 3 + 1] > cut - 1e-4;
  for (let i = 0; i + 1 < secs.length; i++) for (let j = 0; j < M; j++) {
    const q = [at(i, j), at(i, j + 1), at(i + 1, j + 1), at(i + 1, j)];
    if (q.every(onCut)) continue; // the lid over the cut: the opening
    const want = sub(mul(add(vget(P, q[0]), vget(P, q[2])), 0.5), mul(add(secs[i].centre, secs[i + 1].centre), 0.5));
    face(q[0], q[1], q[2], want); face(q[0], q[2], q[3], want);
  }
  for (const [i, dir] of [[0, -1], [secs.length - 1, 1]]) {
    const c = P.length / 3;
    P.push(...add(secs[i].centre, mul(ax, dir * 0.003)));
    for (let j = 0; j < M; j++) if (!(onCut(at(i, j)) && onCut(at(i, j + 1)) && onCut(c))) face(c, at(i, j), at(i, j + 1), mul(ax, dir));
  }
  const pos = Float32Array.from(P), tri = Uint32Array.from(T);
  return { pos, tri, normals: vertexNormals(pos, tri) };
}

/** the foot's bottom under (x, z) on side `s`: the lowest crossing of the vertical line with its foot's and toes'
 *  triangles (the Wardrobe's ray down the body's skin) */
function bottomAt(b, s, x, z) {
  let lo = Infinity;
  const P = b.pos, T = b.tri;
  for (let t = 0; t < T.length; t += 3) {
    const r = regionOf(b, T[t]);
    if (r !== `foot.${s}` && r !== `toes.${s}`) continue;
    const a = vget(P, T[t]), c = vget(P, T[t + 1]), d = vget(P, T[t + 2]);
    const den = (c[2] - d[2]) * (a[0] - d[0]) + (d[0] - c[0]) * (a[2] - d[2]);
    if (Math.abs(den) < 1e-14) continue;
    const u = ((c[2] - d[2]) * (x - d[0]) + (d[0] - c[0]) * (z - d[2])) / den;
    const v = ((d[2] - a[2]) * (x - d[0]) + (a[0] - d[0]) * (z - d[2])) / den;
    if (u < 0 || v < 0 || u + v > 1) continue;
    lo = Math.min(lo, u * a[1] + v * c[1] + (1 - u - v) * d[1]);
  }
  return lo;
}
/** categories/footwear.rs HEEL_IN */
const HEEL_IN = 0.15;

/** a pair of shoes: `heelHeight` from the foot's bottom under the heel to the ground (a flat when it is no more than
 *  the sole's thickness under the foot: no heel block) */
function shoes(b, m, { name = 'shoes', heelHeight = 0.04 } = {}) {
  const L = b.landmarks, B = new Builder(), rigidGroups = [];
  const c = 0.003, t = 0.002;
  let minY = Infinity;
  for (let v = 0; v < b.pos.length / 3; v++) if (/^(foot|toes)\./.test(regionOf(b, v))) minY = Math.min(minY, b.pos[v * 3 + 1]);
  const soleTop = minY - c - t, soleBottom = soleTop - 0.012, ballSoleThickness = minY - soleBottom;
  // a heel block when the heel is more than the sole under the foot
  const block = (x) => x > ballSoleThickness + 1e-4;
  const openings = [];
  for (const s of ['L', 'R']) {
    const ankle = L[`ankle.${s}`];
    B.begin(`upper.${s}`, { material: 'upper' });
    // hm08's toes are apart (gaps under 1 cm), so the upper is not an offset of the skin: it is a toe box lofted
    // through convex sections of the foot, open where the leg goes in, then given its thickness
    const box = toeBox(b, s, ankle[1] + 0.012 * m.stature / 1.7);
    const sh = B.shell(box, () => true, c, t, b);
    for (const o of sh.openings) openings.push({ name: `ankle.${s}`, landmark: `ankle.${s}`, loopVertexIds: o.outer });
    // the footprint: the foot's lowest band of vertices, seen from above, widened by the upper
    const pts = [];
    for (let v = 0; v < b.pos.length / 3; v++) {
      const r = regionOf(b, v);
      if ((r === `foot.${s}` || r === `toes.${s}`) && b.pos[v * 3 + 1] < minY + 0.02) pts.push([b.pos[v * 3], b.pos[v * 3 + 2]]);
    }
    const h = hull(pts), cx = h.reduce((q, p) => q + p[0], 0) / h.length, cz = h.reduce((q, p) => q + p[1], 0) / h.length;
    const grow = h.map((p) => { const d = Math.hypot(p[0] - cx, p[1] - cz) || 1, k = (d + c + t + 0.002) / d; return [cx + (p[0] - cx) * k, cz + (p[1] - cz) * k]; });
    const at = (y) => (p) => [p[0], y, p[1]];
    const id = rigidGroups.length + 1;
    rigidGroups.push({ id, name: `sole.${s}`, mode: 'rigidScaled' });
    B.begin(`sole.${s}`, { material: 'sole_rigid', rigid: true, group: id });
    B.prism(grow.map(at(soleBottom)), [0, 1, 0], soleTop - soleBottom);
    if (!block(heelHeight)) continue;
    // the heel block: the back of the footprint, from the sole down to the ground
    rigidGroups.push({ id: id + 1, name: `heel.${s}`, mode: 'rigid' });
    const heel = L[`heel.${s}`], toe = L[`toeTip.${s}`], ax = unit([toe[0] - heel[0], 0, toe[2] - heel[2]]);
    const footLen = dot(sub(toe, heel), ax), o = [heel[0] + ax[0] * 0.3 * footLen, heel[2] + ax[2] * 0.3 * footLen];
    const back = clip(grow, o, [ax[0], ax[2]]);
    const ground = minY - heelHeight;
    B.begin(`heel.${s}`, { material: 'heel_rigid', rigid: true, group: id + 1 });
    B.prism(back.map(at(ground)), [0, 1, 0], soleBottom - ground);
  }
  // what the pair is by §7.10, measured where the Wardrobe measures it (categories/footwear.rs): the foot's bottom under
  // the heel (HEEL_IN of the heel-to-ball length in front of the heel landmark) over the ground, and under the ball
  // over the sole's bottom (the mean of the two feet: they are mirror images)
  const ground = block(heelHeight) ? minY - heelHeight : soleBottom;
  let hh = 0, sb = 0;
  for (const s of ['L', 'R']) {
    const heel = L[`heel.${s}`], ball = L[`ball.${s}`], toe = L[`toeTip.${s}`], ax = unit([toe[0] - heel[0], 0, toe[2] - heel[2]]);
    const hp = add(heel, mul(ax, HEEL_IN * dot(sub(ball, heel), ax)));
    hh += (bottomAt(b, s, hp[0], hp[2]) - ground) / 2;
    sb += (bottomAt(b, s, ball[0], ball[2]) - soleBottom) / 2;
  }
  return {
    name, category: 'footwear', layer: 'feet', fitTemplate: 'fitted', mesh: B.done(), rigidGroups, openings,
    heel: { heelHeight: hh, ballSoleThickness: sb, toeStiffness: 0.6 }, groundY: ground, expect: { openings: 2, components: rigidGroups.length + 2 },
  };
}

/** G3's heels: a flat, a 4 cm and an 8 cm heel on one band's reference body */
export function shoeVariants(b, band) {
  const m = measure(b);
  const list = [shoes(b, m, { name: 'flats', heelHeight: 0 }), shoes(b, m, { name: 'heels 4 cm', heelHeight: 0.04 }), shoes(b, m, { name: 'heels 8 cm', heelHeight: 0.08 })];
  for (const g of list) Object.assign(g, { band, ageBands: [band], licence: LICENCE, simulation: 'none', crotchY: m.crotchY });
  return list;
}

/** every test garment on one band's reference body */
export function testGarments(b, band) {
  const m = measure(b);
  const list = [
    top(b, m, band, { name: 'vest', category: 'top.sleeveless', sleeve: -1 }),
    top(b, m, band, { name: 'tee', category: 'top.shortSleeve', sleeve: 0.5 }),
    top(b, m, band, { name: 'three-quarter', category: 'top.longSleeve', sleeve: 1.45 }),
    top(b, m, band, { name: 'shirt', category: 'top.longSleeve', sleeve: 1.92, buttons: true }),
    bottom(b, m, { name: 'shorts', category: 'bottom.shorts', trousers: false }),
    bottom(b, m, { name: 'trousers', category: 'bottom.trousers', trousers: true }),
    cap(b, band),
    glasses(b),
    shoes(b, m),
  ];
  for (const g of list) Object.assign(g, { band, ageBands: [band], licence: LICENCE, simulation: 'none', crotchY: m.crotchY });
  return list;
}

/** Phase E's layered tops, worn over the shirt: a jumper (mid) and a jacket (outer, loose, down past the trousers'
 *  waist). Each is modelled on the bare body as an artist models on the reference, 10 and 18 mm off it (a jumper's and
 *  a jacket's ease; at 6 and 9 mm the child's jacket stretched past strainFail over a tenth of it), so worn over what is
 *  under it each still passes through it in places until the stack fit lifts it (§8). */
export function layerGarments(b, band) {
  const m = measure(b);
  const list = [
    top(b, m, band, { name: 'jumper', category: 'top.longSleeve', sleeve: 1.92, layer: 'mid', off: 0.010, thick: 0.004 }),
    top(b, m, band, { name: 'jacket', category: 'top.longSleeve', sleeve: 1.85, layer: 'outer', fitTemplate: 'loose', off: 0.018, thick: 0.004, hemY: (m.hemY + m.crotchY) / 2 }),
  ];
  for (const g of list) Object.assign(g, { band, ageBands: [band], licence: LICENCE, simulation: 'none', crotchY: m.crotchY });
  return list;
}
