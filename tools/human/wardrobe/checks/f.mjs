// Phase F's check (PROMPT §13 Phase F, F4): the body hide masks, through the wasm the worker runs (WardrobeGarment's
// hide, wardrobe_hide_level, wardrobe_hide_strip, wardrobe_hide_records).
//   node tools/human/wardrobe/checks/f.mjs
// 1. the masks: every procedural test garment's made on its band's reference body (W7), from its rest; only the
//    category's regions hidden; deterministic; the time;
// 2. tears and skin through the cloth, rendered: on every band's bodies, four outfits fitted (Phase C) and posed
//    (Phase D: the street rest and four poses) with the masks made on the reference, drawn as the game draws them
//    (the hidden triangles left out, the skin one-sided, the cloth two) in a ring of 16 views (8 round, 4 from above,
//    4 from below; the look-check's ring is the sandbox's, Phase J). A tear is a pixel where a hidden triangle would
//    be in front, seen less than 80° off its normal, and what shows instead isn't cloth (the hole behind an
//    opening). Counted apart: the outline (hidden skin just past the cloth's edge against the background) and
//    edge-on skin (a hairline along the gap under the cloth). At rest and in the street rest there must be no
//    tears; over the poses they are reported. Skin in front of cloth of its own region within 3 cm (skin through
//    the cloth) is reported;
// 3. the levels: an outfit's masks OR-ed and carried to the editor's render triangles and the street's four levels
//    (a triangle hidden only where its corners' base vertices are covered, the face's parts never); the triangles
//    the street keeps after the removal; the vertex records;
// 4. pictures: each garment's hidden skin on each band's reference; the outfits as the game draws them, tears in red;
//    the worst tears at rest, close.
// Writes docs/adam/wardrobe/phase-f/check.json and the sheets there. Exit 1 if a check fails.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { performance } from 'node:perf_hooks';
import { here } from '../../../clay.mjs';
import { bodies, references, BANDS, PACK, OUT_DOCS, sheet, png, image, quantile, TRI, SKIN, KNIT, unit, dot, cross, REGION } from '../lib.mjs';
import { testGarments } from '../test_garments.mjs';

const js = await import(new URL(`file://${here('src/wasm/human/accra_human.js')}`).href);
js.initSync({ module: readFileSync(here('src/wasm/human/accra_human_bg.wasm')) });

const OUT = `${OUT_DOCS}/phase-f`;
mkdirSync(OUT, { recursive: true });
const results = { date: new Date().toISOString().slice(0, 10), checks: [], masks: [], tears: [], tearWhere: {}, levels: [], timing: {} };
const check = (name, ok, note = '') => {
  results.checks.push({ name, ok: !!ok, note });
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${note ? `: ${note}` : ''}`);
};
if (typeof js.wardrobe_hide_level !== 'function') { check('the wasm has Phase F\'s exports', false, 'run npm run wasm'); process.exit(1); }
const REG = JSON.parse(readFileSync(here('src/human/wardrobe/format/registry.json'), 'utf8'));
const median = (a) => quantile(a, 0.5);
const hash = (a) => createHash('sha256').update(Buffer.from(a.buffer, a.byteOffset, a.byteLength)).digest('hex').slice(0, 16);
const bit = (w, i) => (w[i >>> 5] >>> (i & 31)) & 1;
const count = (w) => { let n = 0; for (let x of w) { while (x) { x &= x - 1; n++; } } return n; };
const or = (masks) => { const o = new Uint32Array(Math.max(...masks.map((m) => m.length))); for (const m of masks) for (let i = 0; i < m.length; i++) o[i] |= m[i]; return o; };

// ---- the body maker (Phase D's): the pack's Human with its rig, face and levels
const read = (f) => readFileSync(`${PACK}/${f}`);
const text = (f) => readFileSync(`${PACK}/${f}`, 'utf8');
const manifest = text('human.json');
const parts = JSON.parse(manifest).bundles.map((b) => read(b.file));
const offsets = [0];
for (const p of parts) offsets.push(offsets.at(-1) + p.length);
const H = new js.Human(manifest, text('calibration.json'), text('measures.json'), read('base.bin'), Buffer.concat(parts), Uint32Array.from(offsets));
const rigJson = text('rig.json');
H.load_rig(rigJson, read('rig-joints.htgt'), read('rig-weights.bin'));
// the levels' Human: the face's parts too (they are part of each level), apart from the bodies' (the face moves the
// infant's bake off wardrobe-bodies.bin)
const HL = new js.Human(manifest, text('calibration.json'), text('measures.json'), read('base.bin'), Buffer.concat(parts), Uint32Array.from(offsets));
HL.load_rig(rigJson, read('rig-joints.htgt'), read('rig-weights.bin'));
HL.load_face(text('face.json'), read('face-parts.bin'), read('face-parts.htgt'));
const LEVELS = JSON.parse(HL.load_levels(read('levels.bin')));
const R = new js.WardrobeRig(rigJson, read('rig-weights.bin'));
const W = new js.WardrobeBody(read('base.bin'), read('cage.bin'));
const NB = TRI.length / 3, NV = references().adult.pos.length / 3;
const REGIONS = Object.keys(REGION);
const SHORT_NAME = { 'three-quarter': '3/4 top' };

const DNA = {
  'adult thin F': '"age":30,"sex":0,"weight":0.1', 'adult average F': '"age":30,"sex":0', 'adult average M': '"age":30,"sex":1',
  'adult heavy M': '"age":30,"sex":1,"weight":1,"bodyFat":0.9', 'adult muscular M': '"age":30,"sex":1,"muscle":1,"weight":0.6',
  'elderly 80y F': '"age":80,"sex":0', 'teen 14y F': '"age":14,"sex":0', 'teen 14y M': '"age":14,"sex":1', '6y M': '"age":6,"sex":1', '1y F': '"age":1,"sex":0',
};
const TARGETS = {
  adult: ['adult average F', 'adult average M', 'adult thin F', 'adult heavy M', 'adult muscular M', 'elderly 80y F'],
  teen: ['teen 14y F', 'teen 14y M'],
  child: ['6y M'],
  infant: ['1y F'],
};
const all = bodies();
const refs = references();
const posOf = (label) => { const b = all.find((x) => x.label === label); if (!b) throw new Error(`no body ${label}`); return b.pos; };
const maxAbs = (a, b) => { let m = 0; for (let i = 0; i < a.length; i++) m = Math.max(m, Math.abs(a[i] - b[i])); return m; };
function setBody(label) {
  const r = JSON.parse(H.set_dna(`{"schemaVersion":1,"body":{${DNA[label]}}}`));
  if (!r.ok) throw new Error(`${label}: ${JSON.stringify(r)}`);
  H.bake();
  const d = maxAbs(js.wardrobe_body_morphed(H, NV), posOf(label));
  if (d > 1e-6) throw new Error(`${label}: the Human's bake is ${d} m off wardrobe-bodies.bin`);
  H.bake_street();
  H.prepare_pose();
  return js.wardrobe_body_street_rest(H);
}
const FWD = [-1, 0, 0], SIDE = [0, 0, 1];
const POSES = [
  ['arms up', [['upperArmL', SIDE, 150], ['upperArmR', SIDE, 150]]],
  ['elbows', [['upperArmL', FWD, 30], ['upperArmR', FWD, 30], ['forearmL', FWD, 140], ['forearmR', FWD, 140]]],
  ['squat', [['thighL', FWD, 110], ['thighR', FWD, 110], ['shinL', [1, 0, 0], 130], ['shinR', [1, 0, 0], 130]]],
  ['sprint', [['thighL', FWD, 55], ['thighR', FWD, -25]]],
];
const OUTFITS = [['tee', 'trousers', 'shoes'], ['shirt', 'shorts', 'shoes'], ['vest', 'shorts', 'cap'], ['three-quarter', 'trousers', 'cap']];

// ---- a rasteriser that keeps what is in front at each pixel: orthographic, the person seen from `yaw` degrees round
// (0 the front) and `pitch` degrees from above (negative: from below); each mesh {pos, tri, kind, color?, hidden?}
function draw(meshes, { w, h, yaw = 0, pitch = 0, shade = false }) {
  const a = (yaw * Math.PI) / 180, ca = Math.cos(a), sa = Math.sin(a), p = (pitch * Math.PI) / 180, cp = Math.cos(p), sp = Math.sin(p);
  const proj = meshes.map((m) => {
    const nv = m.pos.length / 3, X = new Float32Array(nv), Y = new Float32Array(nv), Z = new Float32Array(nv);
    for (let v = 0; v < nv; v++) {
      const x = m.pos[3 * v], y = m.pos[3 * v + 1], z = m.pos[3 * v + 2], rx = ca * x + sa * z, rz = -sa * x + ca * z;
      X[v] = rx; Y[v] = cp * y - sp * rz; Z[v] = sp * y + cp * rz;
    }
    return { X, Y, Z };
  });
  let lo = [Infinity, Infinity], hi = [-Infinity, -Infinity];
  for (const q of proj) for (let v = 0; v < q.X.length; v++) { lo = [Math.min(lo[0], q.X[v]), Math.min(lo[1], q.Y[v])]; hi = [Math.max(hi[0], q.X[v]), Math.max(hi[1], q.Y[v])]; }
  const k = Math.min(w / ((hi[0] - lo[0]) * 1.06), h / ((hi[1] - lo[1]) * 1.06)), cx = (lo[0] + hi[0]) / 2, cy = (lo[1] + hi[1]) / 2;
  const out = {};
  for (const kind of ['all', 'game']) { out[kind] = { z: new Float32Array(w * h).fill(-Infinity), mesh: new Int16Array(w * h).fill(-1), tri: new Int32Array(w * h).fill(-1) }; }
  const col = shade ? new Uint8Array(w * h * 3).fill(0) : null;
  if (col) for (let i = 0; i < w * h; i++) col.set([244, 242, 238], 3 * i);
  const L = unit([-0.35, 0.55, 0.75]);
  meshes.forEach((m, mi) => {
    const { X, Y, Z } = proj[mi], T = m.tri;
    for (let t = 0; t < T.length / 3; t++) {
      const i0 = T[3 * t], i1 = T[3 * t + 1], i2 = T[3 * t + 2];
      const x0 = w / 2 + (X[i0] - cx) * k, y0 = h / 2 - (Y[i0] - cy) * k, x1 = w / 2 + (X[i1] - cx) * k, y1 = h / 2 - (Y[i1] - cy) * k, x2 = w / 2 + (X[i2] - cx) * k, y2 = h / 2 - (Y[i2] - cy) * k;
      const area = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0);
      if (Math.abs(area) < 1e-9) continue;
      // the body's back faces are culled, as the editor and the game draw it (one-sided skin); the cloth both sides
      if (m.cull && area * FRONT < 0) continue;
      const hid = m.hidden && bit(m.hidden, t);
      let lam = 1, base = null;
      if (col) {
        const e1 = [X[i1] - X[i0], Y[i1] - Y[i0], Z[i1] - Z[i0]], e2 = [X[i2] - X[i0], Y[i2] - Y[i0], Z[i2] - Z[i0]];
        lam = 0.35 + 0.65 * Math.abs(dot(unit(cross(e1, e2)), L));
        base = Array.isArray(m.color) ? m.color : m.color.subarray(3 * t, 3 * t + 3);
      }
      const minX = Math.max(0, Math.floor(Math.min(x0, x1, x2))), maxX = Math.min(w - 1, Math.ceil(Math.max(x0, x1, x2)));
      const minY = Math.max(0, Math.floor(Math.min(y0, y1, y2))), maxY = Math.min(h - 1, Math.ceil(Math.max(y0, y1, y2)));
      for (let py = minY; py <= maxY; py++) for (let px = minX; px <= maxX; px++) {
        const qx = px + 0.5, qy = py + 0.5;
        const w0 = ((x1 - qx) * (y2 - qy) - (x2 - qx) * (y1 - qy)) / area, w1 = ((x2 - qx) * (y0 - qy) - (x0 - qx) * (y2 - qy)) / area, w2 = 1 - w0 - w1;
        if (w0 < 0 || w1 < 0 || w2 < 0) continue;
        const d = w0 * Z[i0] + w1 * Z[i1] + w2 * Z[i2], o = py * w + px;
        for (const kind of hid ? ['all'] : ['all', 'game']) {
          const b = out[kind];
          if (d <= b.z[o]) continue;
          b.z[o] = d; b.mesh[o] = mi; b.tri[o] = t;
          if (kind === 'game' && col) {
            let c = base;
            if (m.field && !(m.over && bit(m.over, t)) && w0 * m.field[i0] + w1 * m.field[i1] + w2 * m.field[i2] > m.fieldIso) c = KNIT;
            if (m.red && bit(m.red, t)) c = [230, 40, 30];
            col[3 * o] = Math.min(255, c[0] * lam); col[3 * o + 1] = Math.min(255, c[1] * lam); col[3 * o + 2] = Math.min(255, c[2] * lam);
          }
        }
      }
    }
  });
  return { ...out, col, w, h, k };
}
/** a front face's sign of screen area in draw(): of the body's pixels drawn from the front, nearly all show one sign */
const FRONT = (() => {
  const r = draw([{ pos: references().adult.pos, tri: TRI }], { w: 160, h: 300 }), P = references().adult.pos;
  let pos = 0, n = 0;
  for (let o = 0; o < r.w * r.h; o++) {
    if (r.all.mesh[o] !== 0) continue;
    const t = r.all.tri[o], [a, b, c] = [0, 1, 2].map((i) => TRI[3 * t + i]);
    // the triangle's normal's z (towards the viewer at yaw 0) from its own winding
    const e1 = [P[3 * b] - P[3 * a], P[3 * b + 1] - P[3 * a + 1]], e2 = [P[3 * c] - P[3 * a], P[3 * c + 1] - P[3 * a + 1]];
    if (e1[0] * e2[1] - e1[1] * e2[0] > 0) pos++;
    n++;
  }
  if (pos / n < 0.97) throw new Error(`the body's winding: only ${(100 * pos / n).toFixed(1)} % of what is seen from the front winds counter-clockwise`);
  return -1; // screen y runs down, so a counter-clockwise face has negative area there
})();
const VIEWS = [...[0, 45, 90, 135, 180, 225, 270, 315].map((y) => [y, 0]), ...[0, 90, 180, 270].map((y) => [y, 35]), ...[45, 135, 225, 315].map((y) => [y, -35])];

/**
 * tears and skin through the cloth in one view drawn by draw() (mesh 0 the body, the rest cloth; `cloth` the cloth
 * drawn alone): a tear is a hidden body triangle in front, facing the view within 80°, where the game shows anything
 * but cloth (on the outline against the background, or edge-on, it is counted apart); through, the game showing skin
 * in front of cloth bound to the skin's own region, within 3 cm.
 */
function measure(r, { hidden, clothRegion, where, pos, view }) {
  let tears = 0, through = 0, outline = 0, grazing = 0;
  const { all: A, game: G } = r, C = r.cloth;
  const eye = eyeOf(view);
  for (let o = 0; o < r.w * r.h; o++) {
    if (A.mesh[o] === 0 && bit(hidden, A.tri[o]) && !(G.mesh[o] > 0)) {
      if (G.mesh[o] < 0 && edge(A, r.w, r.h, o)) { outline++; continue; }
      if (facing(pos, A.tri[o], eye) < GRAZE) { grazing++; continue; }
      tears++;
      if (where) { const k = `${REGIONS[triRegion[A.tri[o]]]}`; where[k] = (where[k] ?? 0) + 1; }
    }
    // skin in front of cloth bound to its own region, within 3 cm: the cloth is inside the body there
    if (G.mesh[o] === 0 && C.mesh[o] > 0 && G.z[o] - C.z[o] < 0.03 && clothRegion[C.mesh[o] - 1][C.tri[o]] === triRegion[G.tri[o]]) through++;
  }
  return { tears, through, outline, grazing };
}
/** the direction towards the viewer of a view [yaw, pitch] (degrees), as draw() turns the person */
function eyeOf([yaw, pitch]) {
  const a = (yaw * Math.PI) / 180, p = (pitch * Math.PI) / 180;
  return [Math.sin(a) * Math.cos(p), Math.sin(p), Math.cos(a) * Math.cos(p)];
}
/** the cosine between a body triangle's normal and the direction to the viewer */
function facing(P, t, eye) {
  const [a, b, c] = [0, 1, 2].map((i) => TRI[3 * t + i]);
  const e1 = [0, 1, 2].map((k) => P[3 * b + k] - P[3 * a + k]), e2 = [0, 1, 2].map((k) => P[3 * c + k] - P[3 * a + k]);
  return dot(unit(cross(e1, e2)), eye);
}
/** skin seen this edge-on (cos 80°) is a hairline along the gap under the cloth, not a hole */
const GRAZE = Math.cos((80 * Math.PI) / 180);
/** a pixel on the outline of what is drawn: one of its eight neighbours is empty (or off the picture) */
function edge(A, w, h, o) {
  const x = o % w, y = (o - x) / w;
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    const X = x + dx, Y = y + dy;
    if (X < 0 || Y < 0 || X >= w || Y >= h || A.mesh[Y * w + X] < 0) return true;
  }
  return false;
}

// ---- 1. the masks, on each band's reference
const M = {}; // band → name → {g, X, covered, tris, stats}
const hideMs = [];
const triRegion = new Uint8Array(NB);
{
  // a base triangle's region: its corners' labels' majority (contract.bin), checked against the Rust side's below
  const lab = refs.adult.labels;
  for (let t = 0; t < NB; t++) { const a = lab[TRI[3 * t]], b = lab[TRI[3 * t + 1]], c = lab[TRI[3 * t + 2]]; triRegion[t] = a === b || a === c ? a : b === c ? b : a; }
}
const rustTris = W.triangles();
check('the masks are over the base triangles in the order the pictures draw them', rustTris.length === TRI.length && rustTris.every((v, i) => v === TRI[i]), `${NB} triangles`);
let deterministic = true, outside = 0;
for (const band of BANDS) {
  const ref = refs[band];
  M[band] = {};
  W.set(ref.pos);
  // (the glasses hide nothing: eyewear's hide.regions is empty, and its solver is Phase G's)
  for (const g of testGarments(ref, band).filter((x) => x.category !== 'eyewear')) {
    const loops = g.openings.map((o) => o.loopVertexIds);
    const X = new js.WardrobeGarment(g.mesh.positions, g.mesh.indices, g.mesh.vertexGroup, new Uint8Array(), Uint32Array.from(loops.flat()), g.category, g.fitTemplate);
    const t = performance.now();
    const covered = X.hide(W, g.mesh.positions, Uint32Array.from(loops.flat()), Uint32Array.from(loops.map((l) => l.length)));
    hideMs.push(performance.now() - t);
    const tris = X.hide_triangles(), stats = JSON.parse(X.hide_report());
    // again: the same bytes
    const again = X.hide(W, g.mesh.positions, Uint32Array.from(loops.flat()), Uint32Array.from(loops.map((l) => l.length)));
    if (hash(again) !== hash(covered)) deterministic = false;
    // only the category's regions: every hidden triangle has a corner labelled in one (contract.bin; a border
    // triangle's corners may differ)
    const allow = new Set((REG.categories[g.category].hide?.regions ?? []).map((r) => REGION[r]));
    for (let t = 0; t < NB; t++) if (bit(tris, t) && ![0, 1, 2].some((i) => allow.has(ref.labels[TRI[3 * t + i]]))) outside++;
    M[band][g.name] = { g, X, loops, covered, tris, stats };
    { const rv = X.regions(), T = g.mesh.indices; M[band][g.name].triRegion = Uint8Array.from({ length: T.length / 3 }, (_, t) => rv[T[3 * t]]); }
    results.masks.push({ band, garment: g.name, category: g.category, ...stats, ms: hideMs.at(-1) });
  }
}
results.timing.hideMsMedian = median(hideMs);
results.timing.hideMsMax = Math.max(...hideMs);
check('every mask hides only its category\'s regions (registry hide.regions)', outside === 0, `${outside} hidden triangles outside them`);
check('the masks are deterministic (the same bytes made twice)', deterministic);
{
  const a = results.masks.filter((m) => m.band === 'adult');
  check('every garment hides some skin', results.masks.every((m) => m.triangles > 0),
    a.map((m) => `${m.garment} ${m.triangles}`).join(', ') + ' base triangles on the adult reference');
  console.log(`     made in ${results.timing.hideMsMedian.toFixed(0)} ms median, ${results.timing.hideMsMax.toFixed(0)} ms the most (at import); seen by the cone test: ${Math.max(...results.masks.map((m) => m.seen))} vertices at most, through the slit ${Math.max(...results.masks.map((m) => m.slit))}; the margin took up to ${Math.max(...results.masks.map((m) => m.margin))}`);
}

// ---- 2. tears and skin through the cloth on the bodies, at rest, in the street rest and the poses
const transferred = new Set();
const keep = {}; // pictures
const closeups = []; // the rest's tears, to look at closer
for (const band of BANDS) {
  const ref = refs[band], lm = JSON.stringify(Object.fromEntries(Object.entries(ref.landmarks).filter(([, p]) => p).map(([k, p]) => [k, Array.from(p)])));
  for (const [name, x] of Object.entries(M[band])) {
    if (x.g.category === 'eyewear') continue;
    W.set(ref.pos); x.X.bind(W, true); x.X.transfer_skin(W, R, lm); transferred.add(`${band}/${name}`);
  }
  for (const label of TARGETS[band]) {
    const street = setBody(label), bind = posOf(label);
    const fitted = {};
    for (const [name, x] of Object.entries(M[band])) {
      if (x.g.category === 'eyewear') continue;
      W.set(bind);
      const out = x.X.fit(W, true);
      fitted[name] = { rest: out, street: x.X.repose(W, H, out) };
    }
    const states = [['rest', bind, (n) => fitted[n].rest], ['street rest', street, (n) => fitted[n].street]];
    for (const [pn, turns] of POSES) {
      const m = js.wardrobe_street_pose(H, JSON.stringify(turns));
      H.pose(m, 2);
      const b2 = js.wardrobe_body_pose(H, m, 2);
      const posed = {};
      for (const n of Object.keys(fitted)) posed[n] = M[band][n].X.pose(H, m, 0, true);
      states.push([pn, b2, (n) => posed[n]]);
    }
    for (const outfit of OUTFITS) {
      const hidden = or(outfit.map((n) => M[band][n].tris));
      for (const [state, bodyPos, gpos] of states) {
        const meshes = [{ pos: bodyPos, tri: TRI, hidden, cull: true }, ...outfit.map((n) => ({ pos: gpos(n), tri: M[band][n].g.mesh.indices }))];
        let tears = 0, through = 0, outline = 0, grazing = 0, worst = 0, worstView = null;
        for (const [yaw, pitch] of VIEWS) {
          const r = draw(meshes, { w: 160, h: 300, yaw, pitch });
          r.cloth = clothOnly(meshes, yaw, pitch, r.w, r.h);
          const q = measure(r, { hidden, pos: bodyPos, view: [yaw, pitch], clothRegion: outfit.map((n) => M[band][n].triRegion), where: ['rest', 'street rest'].includes(state) ? (results.tearWhere[`${state}: ${outfit.join(' + ')}`] ??= {}) : null });
          tears += q.tears; through += q.through; outline += q.outline; grazing += q.grazing;
          if (q.tears > worst) { worst = q.tears; worstView = [yaw, pitch]; }
        }
        results.tears.push({ band, body: label, outfit: outfit.join(' + '), state, tears, through, outline, grazing, worstView, worst });
        if (worst > 0 && ['rest', 'street rest'].includes(state)) closeups.push({ band, label, outfit, state, worst, view: worstView, bodyPos, gpos: Object.fromEntries(outfit.map((n) => [n, gpos(n)])), hidden });
        if (['adult heavy M', 'teen 14y F', '6y M', '1y F'].includes(label) && ['street rest', 'arms up', 'squat'].includes(state)) {
          (keep[`${label}|${outfit.join(' + ')}`] ??= { band, label, outfit, states: {} }).states[state] = { bodyPos, gpos: Object.fromEntries(outfit.map((n) => [n, gpos(n)])), hidden };
        }
      }
    }
    console.log(`     ${label}: ${OUTFITS.length} outfits × ${states.length} states × ${VIEWS.length} views`);
  }
}

/** the cloth alone in a view, framed as the whole was (the body's positions frame it, none of its triangles drawn) */
function clothOnly(meshes, yaw, pitch, w, h) {
  return draw([{ pos: meshes[0].pos, tri: [] }, ...meshes.slice(1)], { w, h, yaw, pitch }).all;
}

{
  const at = (s) => results.tears.filter((x) => (s === 'poses' ? !['rest', 'street rest'].includes(x.state) : x.state === s));
  const sum = (a, k) => a.reduce((s, x) => s + x[k], 0);
  const worst = (a) => a.reduce((m, x) => (x.tears > m.tears ? x : m), { tears: -1 });
  for (const s of ['rest', 'street rest']) {
    const a = at(s), w = worst(a);
    check(`no tears ${s === 'rest' ? 'at rest' : 'in the street rest'}: no hidden skin seen (less than 80° off its normal) where the cloth isn't, in ${VIEWS.length} views`, sum(a, 'tears') === 0,
      `${a.length} outfits on bodies; ${sum(a, 'tears')} pixels${w.tears > 0 ? `, the most ${w.tears} (${w.outfit} on ${w.body}, view ${w.worstView})` : ''}`);
  }
  const ol = results.tears.filter((x) => ['rest', 'street rest'].includes(x.state));
  console.log(`     edge-on: ${sum(ol, 'grazing')} pixels at rest and in the street rest, ${sum(at('poses'), 'grazing')} in the poses, where the hidden skin is seen more than 80° off its normal (a hairline along the gap under the cloth)`);
  console.log(`     the outline: ${sum(ol, 'outline')} pixels at rest and in the street rest where hidden skin lies just past the cloth's edge against the background (the cloth's outline a pixel inside the skin's, not a hole)`);
  const by = {};
  for (const [k, v] of Object.entries(results.tearWhere)) for (const [r, n] of Object.entries(v)) by[`${k.split(':')[0]} ${r}`] = (by[`${k.split(':')[0]} ${r}`] ?? 0) + n;
  console.log(`     where the tears at rest are: ${Object.entries(by).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}`).join(', ')}`);
  const p = at('poses'), wp = worst(p);
  console.log(`     the poses: ${sum(p, 'tears')} tear pixels over ${p.length} outfit poses × ${VIEWS.length} views; the most ${wp.tears} (${wp.outfit} on ${wp.body}, ${wp.state}, view ${wp.worstView})`);
  const thr = results.tears.reduce((m, x) => (x.through > m.through ? x : m), { through: -1 });
  console.log(`     skin through the cloth (in front of cloth of its own region, within 3 cm): the most ${thr.through} pixels over ${VIEWS.length} views (${thr.outfit} on ${thr.body}, ${thr.state})`);
}

// ---- 3. the levels: the outfits' masks on the editor's render triangles and the street's levels
{
  let bad = 0;
  const lv = [{ name: 'editor', index: null }, ...LEVELS.map((l, i) => ({ name: l.name, index: HL.level_index(i), render: HL.level_render(i), groups: l.groups }))];
  for (const outfit of OUTFITS) {
    const covered = or(outfit.map((n) => M.adult[n].covered));
    const row = { outfit: outfit.join(' + '), levels: {} };
    for (let l = 0; l < lv.length; l++) {
      const m = js.wardrobe_hide_level(HL, l, covered);
      if (l > 0) {
        const index = lv[l].index, nt = index.length / 3, kept = js.wardrobe_hide_strip(index, m);
        row.levels[lv[l].name] = { triangles: nt, hidden: count(m), kept: kept.length / 3 };
        if (kept.length / 3 !== nt - count(m)) bad++;
      } else row.levels.editor = { hidden: count(m) };
    }
    results.levels.push(row);
  }
  // the records: a bit a garment
  const outfit = OUTFITS[0], masks = outfit.map((n) => M.adult[n].covered);
  const flat = new Uint32Array(masks.reduce((s, m) => s + m.length, 0));
  let at = 0; for (const m of masks) { flat.set(m, at); at += m.length; }
  const rec = js.wardrobe_hide_records(flat, NV);
  let recBad = 0;
  for (let v = 0; v < NV; v++) for (let g = 0; g < masks.length; g++) if (((rec[v] >>> g) & 1) !== bit(masks[g], v)) recBad++;
  check('the levels: each outfit\'s mask on the editor\'s triangles and the street\'s four, the removal keeps the rest; the vertex records', bad === 0 && recBad === 0,
    results.levels.map((r) => `${r.outfit}: ${Object.entries(r.levels).map(([k, v]) => `${k} ${v.hidden}${v.triangles ? `/${v.triangles}` : ''}`).join(', ')}`).join('; '));
}

// ---- 4. pictures
{
  // each garment's hidden skin on each band's reference, front and back
  const COLOURS = { vest: [70, 110, 200], tee: [70, 110, 200], 'three-quarter': [90, 150, 90], shirt: [150, 90, 170], shorts: [200, 120, 50], trousers: [200, 120, 50], cap: [200, 60, 60], shoes: [90, 70, 50], glasses: [0, 0, 0] };
  const rows = [];
  for (const band of BANDS) {
    const ref = refs[band];
    for (const [vn, yaw] of [['front', 0], ['back', 180]]) {
      rows.push(Object.values(M[band]).filter((x) => x.g.category !== 'eyewear').map((x) => {
        const col = new Uint8Array(3 * NB);
        for (let t = 0; t < NB; t++) col.set(bit(x.tris, t) ? COLOURS[x.g.name] : SKIN, 3 * t);
        // the base layer drawn wherever the skin is left (W12), the hidden skin in the garment's colour over it
        const r = draw([{ pos: ref.pos, tri: TRI, color: col, field: ref.field, fieldIso: 0.5, over: x.tris }], { w: 120, h: 240, yaw, shade: true });
        return { img: toImg(r), label: `${SHORT_NAME[x.g.name] ?? x.g.name} ${vn === 'front' ? 'F' : 'B'}`.toUpperCase() };
      }));
    }
  }
  png(`${OUT}/hidden.png`, sheet(rows, 'PHASE F: SKIN EACH GARMENT HIDES, ON EACH BAND\'S REFERENCE. ROWS INFANT TO ADULT, F/B'));
  // the outfits as the game draws them, the cloth see-through to show what is left of the body under it
  const trows = [];
  for (const k of Object.values(keep)) {
    if (!['adult heavy M', 'teen 14y F', '6y M', '1y F'].includes(k.label) || !['tee + trousers + shoes', 'vest + shorts + cap'].includes(k.outfit.join(' + '))) continue;
    const row = [];
    for (const state of ['street rest', 'arms up', 'squat']) {
      const s = k.states[state]; if (!s) continue;
      for (const [yaw, pitch] of [[0, 0], [45, 35], [180, -35]]) {
        const r = draw([{ pos: s.bodyPos, tri: TRI, color: SKIN, hidden: s.hidden, cull: true, field: refs[k.band].field, fieldIso: 0.5 }, ...k.outfit.map((n) => ({ pos: s.gpos[n], tri: M[k.band][n].g.mesh.indices, color: [80, 90, 120] }))], { w: 110, h: 200, yaw, pitch, shade: true });
        // tears in red: a hidden triangle in front where the game shows no cloth
        for (let o = 0; o < r.w * r.h; o++) if (r.all.mesh[o] === 0 && bit(s.hidden, r.all.tri[o]) && !(r.game.mesh[o] > 0) && !(r.game.mesh[o] < 0 && edge(r.all, r.w, r.h, o)) && facing(s.bodyPos, r.all.tri[o], eyeOf([yaw, pitch])) >= GRAZE) r.col.set([230, 40, 30], 3 * o);
        row.push({ img: toImg(r), label: `${state === 'street rest' ? 'REST' : state === 'arms up' ? 'UP' : 'SQUAT'} ${pitch > 0 ? 'HI' : pitch < 0 ? 'LO' : 'FR'}` });
      }
    }
    if (row.length) trows.push(row);
    if (trows.length >= 8) break;
  }
  png(`${OUT}/tears.png`, sheet(trows, 'PHASE F: OUTFITS AS THE GAME DRAWS THEM. RED A TEAR. FR FRONT, HI ABOVE, LO BELOW'));
}
// the worst tears at rest, drawn at four times the check's size round where they are
{
  const row = [], seen = new Set();
  for (const c of closeups.sort((a, b) => b.worst - a.worst)) {
    const key = `${c.outfit.join(' + ')}|${c.view}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const meshes = [{ pos: c.bodyPos, tri: TRI, color: SKIN, hidden: c.hidden, cull: true }, ...c.outfit.map((n) => ({ pos: c.gpos[n], tri: M[c.band][n].g.mesh.indices, color: [80, 90, 120] }))];
    const S = 4, r = draw(meshes, { w: 160 * S, h: 300 * S, yaw: c.view[0], pitch: c.view[1], shade: true });
    let n = 0, sx = 0, sy = 0;
    const behind = {};
    for (let o = 0; o < r.w * r.h; o++) if (r.all.mesh[o] === 0 && bit(c.hidden, r.all.tri[o]) && !(r.game.mesh[o] > 0)) {
      if (r.game.mesh[o] < 0 && edge(r.all, r.w, r.h, o)) { r.col.set([255, 200, 0], 3 * o); continue; }
      if (facing(c.bodyPos, r.all.tri[o], eyeOf(c.view)) < GRAZE) { r.col.set([0, 200, 230], 3 * o); continue; }
      n++; sx += o % r.w; sy += Math.floor(o / r.w); r.col.set([255, 0, 200], 3 * o);
      const b = r.game.mesh[o] < 0 ? 'nothing' : REGIONS[triRegion[r.game.tri[o]]]; behind[b] = (behind[b] ?? 0) + 1;
    }
    console.log(`     close: ${c.outfit.join(' + ')} on ${c.label} (${c.state}), view ${c.view}: ${c.worst} pixels at the check's size, ${n} at ${S}×; behind them ${JSON.stringify(behind)}`);
    if (!n) continue;
    const cx = Math.round(sx / n), cy = Math.round(sy / n), half = 90, img = image(2 * half, 2 * half);
    for (let y = 0; y < 2 * half; y++) for (let x = 0; x < 2 * half; x++) {
      const X = Math.min(r.w - 1, Math.max(0, cx - half + x)), Y = Math.min(r.h - 1, Math.max(0, cy - half + y));
      img.px.set(r.col.subarray(3 * (Y * r.w + X), 3 * (Y * r.w + X) + 3), 3 * (y * 2 * half + x));
    }
    row.push({ img, label: `${SHORT_NAME[c.outfit[0]] ?? c.outfit[0]} ${c.view[0]}/${c.view[1]}`.toUpperCase() });
    if (row.length >= 6) break;
  }
  if (row.length) png(`${OUT}/tears-close.png`, sheet([row], 'PHASE F: WORST TEARS AT REST, 4X. MAGENTA TEAR, CYAN EDGE-ON'));
}
function toImg(r) { const img = image(r.w, r.h); img.px.set(r.col); return img; }

writeFileSync(`${OUT}/check.json`, JSON.stringify(results, null, 1));
const failed = results.checks.filter((c) => !c.ok).length;
console.log(`${results.checks.length - failed} of ${results.checks.length} checks pass; ${OUT}`);
process.exit(failed ? 1 : 0);
