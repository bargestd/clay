// Phase G's check (PROMPT §13 Phase G, G1–G5): the categories' own rules, through the wasm the worker runs
// (wardrobe_openings, wardrobe_opening_measure, wardrobe_sides, WardrobeGarment's set_openings, set_toe_stiffness,
// shape_sole, shape_brim and rigidity_at, wardrobe_footwear, wardrobe_heel_pose, WardrobeEyewear, wardrobe_hat_volume)
// and the hair's side of the hat (src/human/hair/hat.ts).
//   node tools/human/wardrobe/checks/g.mjs
// 1. G1 tops: each band's vest, tee, three-quarter and shirt: their loops shuffled and turned round, named by the
//    category's landmarks against the fixture's own names; fitted on the targets, each named loop's line through it and
//    its centre's offset; the vest's armhole with no upper-arm weight, and how it holds with the arms up;
// 2. G2 bottoms: the shorts' and the trousers' loops named; the vertices sided against the fixture's halves; no weight
//    across the legs; the waistband: the waist loop's drift off the hips and its girth over a squat, a sprint and a
//    high knee, with the opening named (the band limited to the hips and spine) and without;
// 3. G3 footwear: a flat, a 4 cm and an 8 cm heel on each band's reference, measured (§7.10's h_heel and s_b) against
//    what they were made with; fitted on every target with the sole shaped to the foot, reposed, measured in the street
//    rest, pitched and lifted, planted (the contacts on the floor, nothing under it), the sole's length the foot's plus
//    its ease, rigid; the drive's shoes (Phase H's alignment, tools/human/wardrobe/footwear.mjs) the same on the adult;
// 4. G4 eyewear: the adult pair on the narrowest, a middle and the widest adult head, the child's on the child and the
//    adult's on the child (the clamp): the temple tips at the ears, the front 2 mm off the face, the temples off the
//    head, the nose's follow; every vertex the head bone's;
// 5. G5 hats: each band's cap on its targets, fitted twice (the brim scaled by the rim's girth, clamped), rigid; the
//    crown's HatVolume and the hair's rule on points grown off the scalp: hidden above the rim, pressed under it,
//    nothing outside the hat above its rim;
// 6. pictures.
// Writes docs/adam/wardrobe/phase-g/check.json and the sheets there. Exit 1 if a check fails.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { performance } from 'node:perf_hooks';
import { here } from '../../../clay.mjs';
import { bodies, references, body, BANDS, PACK, OUT_DOCS, sheet, png, render, bodyMesh, quantile, REGION, TRI, SKIN, clearance, sub, add, mul, dot, len, unit, cross } from '../lib.mjs';
import { testGarments, shoeVariants } from '../test_garments.mjs';
import { readObj, compact } from '../read.mjs';
import { alignShoes } from '../footwear.mjs';

const js = await import(new URL(`file://${here('src/wasm/human/accra_human.js')}`).href);
js.initSync({ module: readFileSync(here('src/wasm/human/accra_human_bg.wasm')) });
const hat = await import(new URL(`file://${here('src/human/hair/hat.ts')}`).href);

const OUT = `${OUT_DOCS}/phase-g`;
mkdirSync(OUT, { recursive: true });
const results = { date: new Date().toISOString().slice(0, 10), checks: [], g1: { match: [], fitted: [], vest: [] }, g2: { match: [], sides: [], cross: [], waistband: [] }, g3: { made: [], fitted: [], drive: [] }, g4: [], g5: { fits: [], hair: [] }, timing: {} };
const check = (name, ok, note = '') => {
  results.checks.push({ name, ok: !!ok, note });
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${note ? `: ${note}` : ''}`);
};
if (typeof js.wardrobe_openings !== 'function' || typeof js.WardrobeEyewear !== 'function') { check('the wasm has Phase G\'s exports', false, 'run npm run wasm'); process.exit(1); }
const REG = JSON.parse(readFileSync(here('src/human/wardrobe/format/registry.json'), 'utf8'));
const HEAD_SCALE = REG.fit.headScale, RIGID_MAX = REG.fit.rigidRmsMax;
const f1 = (x, k = 1) => +x.toFixed(k);
const mm = (x) => f1(x * 1000, 2);

// ---- the body maker (Phase D's): the pack's Human with its rig
const read = (f) => readFileSync(`${PACK}/${f}`);
const text = (f) => readFileSync(`${PACK}/${f}`, 'utf8');
const manifest = text('human.json');
const parts = JSON.parse(manifest).bundles.map((b) => read(b.file));
const offsets = [0];
for (const p of parts) offsets.push(offsets.at(-1) + p.length);
const H = new js.Human(manifest, text('calibration.json'), text('measures.json'), read('base.bin'), Buffer.concat(parts), Uint32Array.from(offsets));
const rigJson = text('rig.json');
H.load_rig(rigJson, read('rig-joints.htgt'), read('rig-weights.bin'));
const R = new js.WardrobeRig(rigJson, read('rig-weights.bin'));
const W = new js.WardrobeBody(read('base.bin'), read('cage.bin'));
const RIG = JSON.parse(rigJson);
const STREET = RIG.street.bones.slice(0, 18);
const S = Object.fromEntries(STREET.map((n, i) => [n, i]));
const STREET_OF_FULL = RIG.bones.map((b) => b.street);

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
const bodyCache = new Map();
const bodyOf = (label) => { if (!bodyCache.has(label)) bodyCache.set(label, body(posOf(label), { label })); return bodyCache.get(label); };
const maxAbs = (a, b) => { let m = 0; for (let i = 0; i < a.length; i++) m = Math.max(m, Math.abs(a[i] - b[i])); return m; };
function setBody(label) {
  const r = JSON.parse(H.set_dna(`{"schemaVersion":1,"body":{${DNA[label]}}}`));
  if (!r.ok) throw new Error(`${label}: ${JSON.stringify(r)}`);
  H.bake();
  const d = maxAbs(js.wardrobe_body_morphed(H, refs.adult.pos.length / 3), posOf(label));
  if (d > 1e-6) throw new Error(`${label}: the Human's bake is ${d} m off wardrobe-bodies.bin`);
  H.bake_street();
  H.prepare_pose();
  return js.wardrobe_body_street_rest(H);
}
const lmJson = (b) => JSON.stringify(Object.fromEntries(Object.entries(b.landmarks).filter(([, p]) => p).map(([k, p]) => [k, Array.from(p)])));
const make = (g) => new js.WardrobeGarment(g.mesh.positions, g.mesh.indices, g.mesh.vertexGroup,
  Uint8Array.from(g.rigidGroups.filter((r) => r.mode === 'rigidScaled').map((r) => r.id)), Uint32Array.from(g.openings.flatMap((o) => o.loopVertexIds)), g.category, g.fitTemplate);
const get = (P, v) => [P[3 * v], P[3 * v + 1], P[3 * v + 2]];
const perimeter = (P, loop) => loop.reduce((s, v, i) => s + len(sub(get(P, v), get(P, loop[(i + 1) % loop.length]))), 0);
// a seeded shuffle (the check is the same every run)
let seed = 7;
const rand = () => ((seed = (seed * 1103515245 + 12345) >>> 0) / 4294967296);
const shuffled = (a) => { const o = a.slice(); for (let i = o.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [o[i], o[j]] = [o[j], o[i]]; } return o; };
// the street's matrix for a bone (3 × 4 by rows)
const apply = (m, b, p) => { const o = 12 * b; return [m[o] * p[0] + m[o + 1] * p[1] + m[o + 2] * p[2] + m[o + 3], m[o + 4] * p[0] + m[o + 5] * p[1] + m[o + 6] * p[2] + m[o + 7], m[o + 8] * p[0] + m[o + 9] * p[1] + m[o + 10] * p[2] + m[o + 11]]; };

// the fixture's opening names to the registry's (the fixtures name a sleeve's end, a leg's and a shoe's by the limb)
function truthName(category, fixture) {
  const s = fixture.slice(-1);
  if (fixture.startsWith('sleeve.')) return { 'top.sleeveless': `armhole.${s}`, 'top.shortSleeve': `sleeve.${s}`, 'top.longSleeve': `cuff.${s}` }[category];
  if (fixture.startsWith('leg.')) return { 'bottom.shorts': `leg.${s}`, 'bottom.trousers': `ankle.${s}` }[category];
  if (fixture.startsWith('ankle.')) return `collar.${s}`;
  if (fixture === 'head') return 'rim';
  return fixture;
}

/** the loops named: the fixture's loops shuffled, every other one turned round; against the fixture's names. The
 *  named openings as set_openings takes them */
function matchOpenings(g, b, where) {
  const order = shuffled(g.openings.map((_, i) => i));
  const loops = order.map((i, k) => (k % 2 ? g.openings[i].loopVertexIds.slice().reverse() : g.openings[i].loopVertexIds.slice()));
  const t = performance.now();
  const r = JSON.parse(js.wardrobe_openings(g.mesh.positions, g.mesh.indices, Uint32Array.from(loops.flat()), Uint32Array.from(loops.map((l) => l.length)), g.category, lmJson(b)));
  const ms = performance.now() - t;
  let right = 0;
  const named = [];
  for (const o of r.openings) {
    const want = g.openings.findIndex((x) => truthName(g.category, x.name) === o.name);
    const got = o.loop >= 0 ? order[o.loop] : -1;
    if (got === want) right++;
    if (o.loop >= 0) named.push({ name: o.name, loop: loops[o.loop] });
    where.push({ band: g.band, garment: g.name, opening: o.name, right: got === want, through: o.through, offsetMm: mm(o.offset) });
  }
  return { right, of: r.openings.length, cost: r.cost, ms, named };
}

// ================= G1 tops =================
const TOPS = ['vest', 'tee', 'three-quarter', 'shirt'];
const BOTTOMS = ['shorts', 'trousers'];
const garments = {}; // band → name → g
for (const band of BANDS) garments[band] = Object.fromEntries(testGarments(refs[band], band).map((g) => [g.name, g]));
const pics = { open: [], sides: [], shoes: [], glasses: [], hat: [] };
let matchRight = 0, matchAll = 0, matchMs = 0, matchN = 0;
const named = {}; // band → name → named openings
for (const band of BANDS) {
  named[band] = {};
  for (const name of [...TOPS, ...BOTTOMS, 'cap', 'shoes']) {
    const g = garments[band][name];
    const r = matchOpenings(g, refs[band], name === 'cap' || name === 'shoes' ? [] : (TOPS.includes(name) ? results.g1.match : results.g2.match));
    matchRight += r.right; matchAll += r.of; matchMs += r.ms; matchN++;
    named[band][name] = r.named;
    if (r.right !== r.of) console.log(`     ${band} ${name}: ${r.right} of ${r.of} named right (cost ${r.cost.toFixed(3)})`);
  }
}
results.timing.matchMsAvg = matchMs / matchN;
check('G1–G2: every opening named by its landmarks (shuffled, turned round)', matchRight === matchAll, `${matchRight} of ${matchAll} over ${matchN} garments in 4 bands; ${(matchMs / matchN).toFixed(2)} ms a garment`);

// the mesh's own boundary loops (no loops given): the fixtures are closed shells (their rims joined), so none
{
  const g = garments.adult.tee;
  const r = JSON.parse(js.wardrobe_openings(g.mesh.positions, g.mesh.indices, new Uint32Array(0), new Uint32Array(0), g.category, lmJson(refs.adult)));
  results.g1.ownLoops = r.loops.length;
}

// fitted on the targets: each named loop's line through it, the offset; and named again on the fitted garment
const FIT_TARGETS = { adult: ['adult heavy M', 'adult thin F'], teen: ['teen 14y M'], child: ['6y M'], infant: ['1y F'] };
const fitted = {}; // band → label → name → pos
let through = 0, throughAll = 0, refit = 0, refitAll = 0;
for (const band of BANDS) {
  fitted[band] = {};
  for (const label of FIT_TARGETS[band]) {
    const tb = bodyOf(label);
    fitted[band][label] = {};
    for (const name of [...TOPS, ...BOTTOMS]) {
      const g = garments[band][name];
      const X = make(g);
      W.set(refs[band].pos);
      X.bind(W, true);
      W.set(tb.pos);
      const P = X.fit(W, true);
      fitted[band][label][name] = P;
      for (const o of named[band][name]) {
        const [th, off, rad, per] = js.wardrobe_opening_measure(P, Uint32Array.from(o.loop), g.category, o.name, lmJson(tb));
        through += th; throughAll++;
        results.g1.fitted.push({ band, body: label, garment: name, opening: o.name, through: !!th, offsetMm: mm(off), radiusMm: mm(rad), perimeterCm: f1(per * 100) });
      }
      const again = matchOpenings({ ...g, mesh: { ...g.mesh, positions: P } }, tb, []);
      refit += again.right; refitAll += again.of;
      X.free();
    }
  }
}
check('G1–G2: on the fitted targets every named opening\'s line passes through it', through === throughAll, `${through} of ${throughAll} (heavy man, thin woman, teen boy, 6-year-old, infant)`);
check('G1–G2: the openings named again on the fitted garments', refit === refitAll, `${refit} of ${refitAll}`);

// the vest's armhole: no upper-arm weight; with the arms up 150 its girth and how far it moves off the chest
const ARMS_UP = [['upperArmL', [0, 0, 1], 150], ['upperArmR', [0, 0, 1], 150]];
{
  let armWeight = 0;
  for (const band of BANDS) {
    const g = garments[band].vest, X = make(g);
    W.set(refs[band].pos);
    X.bind(W, true);
    X.set_openings(JSON.stringify(named[band].vest));
    X.transfer_skin(W, R, lmJson(refs[band]));
    const holes = named[band].vest.filter((o) => o.name.startsWith('armhole.'));
    const k = X.skin_influences(2), bones = X.skin_bones(2), wts = X.skin_weights(2);
    for (const o of holes) for (const v of o.loop) for (let j = 0; j < k; j++) if (/^(upperArm|forearm|hand)/.test(STREET[bones[v * k + j]]) && wts[v * k + j] > 0) armWeight += wts[v * k + j];
    const label = FIT_TARGETS[band][0];
    const rest = setBody(label);
    W.set(posOf(label));
    const out = X.fit(W, true);
    const st = X.repose(W, H, out);
    const m = js.wardrobe_street_pose(H, JSON.stringify(ARMS_UP));
    H.pose(m, 2);
    for (const [lname, which] of [['editor', 0], ['street', 2]]) {
      const P = X.pose(H, m, which, which === 0);
      for (const o of holes) {
        const drift = o.loop.reduce((s, v) => s + len(sub(get(P, v), apply(m, S.chest, get(st, v)))), 0) / o.loop.length;
        results.g1.vest.push({ band, body: label, level: lname, armhole: o.name, girthRestCm: f1(perimeter(st, o.loop) * 100), girthUpCm: f1(perimeter(P, o.loop) * 100), driftOffChestMm: mm(drift) });
      }
    }
    void rest;
    X.free();
  }
  check('G1: the vest\'s armholes carry no arm weight', armWeight === 0, `${armWeight} over 4 bands`);
  const at = (lv) => results.g1.vest.filter((r) => r.level === lv);
  const girth = (rs) => Math.max(...rs.map((r) => Math.abs(r.girthUpCm - r.girthRestCm) / r.girthRestCm));
  const drift = (rs) => Math.max(...rs.map((r) => r.driftOffChestMm));
  check('G1: the vest\'s armholes hold with the arms up 150 (the street: with the chest, girth within 1 %)', girth(at('street')) <= 0.01 && drift(at('street')) <= 1,
    `street ${(girth(at('street')) * 100).toFixed(2)} %, ${drift(at('street')).toFixed(2)} mm; the editor (the clavicles raised, the body's correctives) ${(girth(at('editor')) * 100).toFixed(1)} %, ${drift(at('editor')).toFixed(1)} mm`);
}

// ================= G2 bottoms =================
const POSES = [
  ['squat', [['thighL', [-1, 0, 0], 110], ['thighR', [-1, 0, 0], 110], ['shinL', [1, 0, 0], 130], ['shinR', [1, 0, 0], 130]]],
  ['sprint 55/25', [['thighL', [-1, 0, 0], 55], ['thighR', [-1, 0, 0], -25]]],
  ['high knee', [['thighL', [-1, 0, 0], 120], ['shinL', [1, 0, 0], 140]]],
];
const LEFT_X = Math.sign(refs.adult.landmarks['hip.L'][0]);
{
  let wrongSide = 0, sided = 0, crossW = 0, crossV = 0;
  const WB_TARGETS = { adult: ['adult average M', 'adult heavy M'], teen: ['teen 14y F'], child: ['6y M'], infant: ['1y F'] };
  for (const band of BANDS) {
    const ref = refs[band];
    for (const name of BOTTOMS) {
      const g = garments[band][name];
      // the sides against the fixture's halves: under the crotch, a piece is the side its x is on
      const side = js.wardrobe_sides(g.mesh.positions, g.mesh.indices, Float32Array.from(ref.landmarks.crotch));
      let n = 0, wrong = 0, mid = 0;
      for (let v = 0; v < side.length; v++) {
        const p = get(g.mesh.positions, v);
        if (p[1] > ref.landmarks.crotch[1] - 0.02) { if (side[v] === 0) mid++; continue; }
        n++;
        const x = p[0] - ref.landmarks.crotch[0];
        // under the line a leg is its side; within the midline rule's 2 cm of the middle it may be the middle
        if (side[v] === 0 ? Math.abs(x) > 0.02 : side[v] !== Math.sign(x) * LEFT_X) wrong++;
      }
      sided += n; wrongSide += wrong;
      results.g2.sides.push({ band, garment: name, underCrotch: n, wrong, middle: mid });
      // the weights with and without the waist named
      const Xs = {};
      for (const [k, open] of [['without', false], ['with', true]]) {
        const X = make(g);
        W.set(ref.pos);
        X.bind(W, true);
        if (open) X.set_openings(JSON.stringify(named[band][name]));
        const rep = JSON.parse(X.transfer_skin(W, R, lmJson(ref)));
        Xs[k] = { X, rep };
      }
      // no weight across the legs (the street's level and the full rig's dense weights)
      const X = Xs.with.X, k2 = X.skin_influences(2), b2 = X.skin_bones(2), w2 = X.skin_weights(2);
      const dB = X.skin_dense_bones(), dM = X.skin_dense(), nb = dB.length;
      const legOf = (street) => (/^(thigh|shin|foot)L$/.test(street) ? 1 : /^(thigh|shin|foot)R$/.test(street) ? -1 : 0);
      let cw = 0, cv = 0;
      for (let v = 0; v < side.length; v++) {
        if (!side[v]) continue;
        const want = side[v] * LEFT_X > 0 ? 1 : -1; // the leg (L 1, R −1) the vertex's side is
        let bad = 0;
        for (let j = 0; j < k2; j++) if (legOf(STREET[b2[v * k2 + j]]) === -want) bad += w2[v * k2 + j];
        for (let j = 0; j < nb; j++) if (legOf(STREET_OF_FULL[dB[j]]) === -want) bad += dM[v * nb + j];
        if (bad > 0) { cv++; cw = Math.max(cw, bad); }
      }
      crossV += cv; crossW = Math.max(crossW, cw);
      results.g2.cross.push({ band, garment: name, vertices: cv, most: cw, sides: Xs.with.rep.sides, sidesWithout: Xs.without.rep.sides });
      // the waistband over the poses
      const waist = named[band][name].find((o) => o.name === 'waist').loop;
      for (const label of WB_TARGETS[band]) {
        setBody(label);
        W.set(posOf(label));
        const st = {};
        for (const k of ['without', 'with']) { const out = Xs[k].X.fit(W, true); st[k] = Xs[k].X.repose(W, H, out); }
        for (const [pname, turns] of POSES) {
          const m = js.wardrobe_street_pose(H, JSON.stringify(turns));
          H.pose(m, 2);
          for (const [lname, which] of [['editor', 0], ['street', 2]]) {
            const row = { band, body: label, garment: name, pose: pname, level: lname };
            for (const k of ['without', 'with']) {
              const P = Xs[k].X.pose(H, m, which, which === 0);
              const d = waist.map((v) => len(sub(get(P, v), apply(m, S.hips, get(st[k], v)))));
              row[`${k}DriftMeanMm`] = mm(d.reduce((s, x) => s + x, 0) / d.length);
              row[`${k}DriftMaxMm`] = mm(Math.max(...d));
              row[`${k}GirthChange`] = f1(perimeter(P, waist) / perimeter(st[k], waist) - 1, 4);
            }
            results.g2.waistband.push(row);
          }
        }
        if (band === 'adult' && name === 'trousers' && label === 'adult average M') {
          const m = js.wardrobe_street_pose(H, JSON.stringify(POSES[0][1]));
          H.pose(m, 2);
          const bodyP = js.wardrobe_body_pose(H, m, 0);
          pics.sides.push({ body: bodyP, without: Xs.without.X.pose(H, m, 0, true), with: Xs.with.X.pose(H, m, 0, true), g, waist, side });
        }
      }
      for (const k of ['without', 'with']) Xs[k].X.free();
    }
  }
  check('G2: every vertex under the crotch on its leg\'s side', wrongSide === 0, `${wrongSide} of ${sided} wrong`);
  check('G2: no weight across the legs (street and full rig)', crossV === 0, `${crossV} vertices, the most ${crossW.toFixed(4)}`);
  const wb = results.g2.waistband;
  const withMax = Math.max(...wb.map((r) => r.withDriftMaxMm)), withoutMax = Math.max(...wb.map((r) => r.withoutDriftMaxMm));
  const girth = Math.max(...wb.map((r) => Math.abs(r.withGirthChange)));
  check('G2: the waistband stays on the hips (the waist loop within 1 mm of the hips\' own motion)', withMax <= 1, `with the waist named ${withMax.toFixed(2)} mm the most; without ${withoutMax.toFixed(1)} mm`);
  check('G2: the waistband keeps its girth (within 1 %)', girth <= 0.01, `${(girth * 100).toFixed(2)} % the most; without ${(Math.max(...wb.map((r) => Math.abs(r.withoutGirthChange))) * 100).toFixed(1)} %`);
}

// ================= G3 footwear =================
const floorOf = (P) => { let lo = Infinity; for (let v = 1; v < P.length; v += 3) lo = Math.min(lo, P[v]); return lo; };
const nearestVertex = (P, p) => { let best = -1, bd = Infinity; for (let v = 0; v < P.length / 3; v++) { const d = (P[3 * v] - p[0]) ** 2 + (P[3 * v + 1] - p[1]) ** 2 + (P[3 * v + 2] - p[2]) ** 2; if (d < bd) { bd = d; best = v; } } return best; };
/** a shoe garment on a body: the soles shaped, fitted, reposed, measured, pitched, planted. `soles`: [{id, side}] */
function wearShoes(X, g, soles, refB, label, picture) {
  const rest = setBody(label);
  const tb = bodyOf(label);
  const row = { body: label };
  const t0 = performance.now();
  for (const s of soles) {
    const r = X.shape_sole(s.id, s.side, lmJson(refB), lmJson(tb));
    s.shape = r;
  }
  W.set(tb.pos);
  const out = X.fit(W, true);
  row.fitMs = f1(performance.now() - t0);
  row.rigidMm = mm(X.rigidity_at(out));
  // the sole's length along the target's foot against L_t + e
  row.sole = soles.map((s) => {
    const [ax, ay, az, scale, ease, Lr, Lt] = s.shape;
    const k = s.side > 0 ? 'L' : 'R', h = tb.landmarks[`heel.${k}`], t = tb.landmarks[`toeTip.${k}`];
    const a = unit([t[0] - h[0], 0, t[2] - h[2]]);
    let lo = Infinity, hi = -Infinity;
    for (let v = 0; v < g.mesh.vertexGroup.length; v++) if (g.mesh.vertexGroup[v] === s.id) { const u = dot(get(out, v), a); lo = Math.min(lo, u); hi = Math.max(hi, u); }
    return { side: k, scale: f1(scale, 4), easeMm: mm(ease), LrCm: f1(Lr * 100, 2), LtCm: f1(Lt * 100, 2), lengthCm: f1((hi - lo) * 100, 2), offMm: mm(hi - lo - (Lt + ease)) };
  });
  const st = X.repose(W, H, out);
  const rb = body(rest);
  W.set(rest);
  const side = js.wardrobe_sides(st, g.mesh.indices, Float32Array.from(rb.landmarks.crotch));
  // the shoe stands on its soles and heels (the anchored groups): the upper is not measured for the ground
  const anch = new Set(anchoredOf(g));
  const soleSide = side.map((s, v) => (anch.has(g.mesh.vertexGroup[v]) ? s : 0));
  const heels = JSON.parse(js.wardrobe_footwear(W, true, st, g.mesh.indices, soleSide, lmJson(rb)));
  // the shoe bent at the balls for its pitches (the contacts are where the bend leaves them)
  const bent = X.break_ball(lmJson(rb), side, Float32Array.from([heels[0].pitch, heels[1].pitch]));
  const floor = floorOf(rest);
  const hp = js.wardrobe_heel_pose(H, Float32Array.from([heels[0].pitch, heels[1].pitch]), Float32Array.from([...heels[0].ball, ...heels[1].ball]), floor);
  const m = hp.slice(0, 12 * 18), lift = hp[12 * 18];
  H.pose(m, 2);
  row.liftMm = mm(lift);
  row.heels = heels.map((h) => ({ side: h.side > 0 ? 'L' : 'R', pitchDeg: f1((h.pitch * 180) / Math.PI, 2), heelHeightMm: h.heelHeight === null ? null : mm(h.heelHeight), ballSoleMm: h.ballSole === null ? null : mm(h.ballSole), riseMm: mm(h.rise), lengthCm: f1(h.length * 100, 2) }));
  row.planted = {};
  for (const [lname, which] of [['street', 2], ['editor', 0]]) {
    const P = X.pose(H, m, which, which === 0);
    const sides = heels.map((h, k) => {
      const hv = nearestVertex(bent, h.heel), bv = nearestVertex(bent, h.ball);
      let low = Infinity, upper = Infinity;
      for (let v = 0; v < side.length; v++) if (side[v] === h.side) (soleSide[v] ? (low = Math.min(low, P[3 * v + 1])) : (upper = Math.min(upper, P[3 * v + 1])));
      return { side: k ? 'R' : 'L', heelMm: mm(P[3 * hv + 1] - floor), ballMm: mm(P[3 * bv + 1] - floor), lowestMm: mm(low - floor), upperLowestMm: mm(upper - floor) };
    });
    row.planted[lname] = sides;
    if (picture && which === 2) picture.push({ label, body: js.wardrobe_body_pose(H, m, 0), shoe: P, tri: g.mesh.indices, floor, group: g.mesh.vertexGroup });
  }
  return row;
}
const PLANT = 0.003;
// the category's anchored rigid groups (a shoe's soles and heels) by the garment's group names
const anchoredOf = (g) => Uint8Array.from(g.rigidGroups.filter((r) => REG.categories[g.category].anchored?.includes(r.name.split('.')[0])).map((r) => r.id));
const plantedOk = (row, level = 'street') => row.planted[level].every((s) => Math.abs(s.heelMm) <= PLANT * 1000 && Math.abs(s.ballMm) <= PLANT * 1000 && s.lowestMm >= -PLANT * 1000);
{
  // as made: the declared heel and ball sole against §7.10's on the reference
  let madeOk = 0, madeAll = 0;
  for (const band of BANDS) {
    const ref = refs[band];
    for (const g of shoeVariants(ref, band)) {
      const side = js.wardrobe_sides(g.mesh.positions, g.mesh.indices, Float32Array.from(ref.landmarks.crotch));
      W.set(ref.pos);
      const h = JSON.parse(js.wardrobe_footwear(W, true, g.mesh.positions, g.mesh.indices, side, lmJson(ref)));
      for (const x of h) {
        const dh = x.heelHeight - g.heel.heelHeight, db = x.ballSole - g.heel.ballSoleThickness;
        madeAll++;
        if (Math.abs(dh) <= 0.002 && Math.abs(db) <= 0.002) madeOk++;
        results.g3.made.push({ band, shoe: g.name, side: x.side > 0 ? 'L' : 'R', declaredHeelMm: mm(g.heel.heelHeight), heelHeightMm: mm(x.heelHeight), declaredBallMm: mm(g.heel.ballSoleThickness), ballSoleMm: mm(x.ballSole), pitchDeg: f1((x.pitch * 180) / Math.PI, 2) });
      }
    }
  }
  check('G3: h_heel and s_b as the shoes were made (within 2 mm)', madeOk === madeAll, `${madeOk} of ${madeAll} (flats, 4 cm and 8 cm heels, 4 bands, both feet)`);

  // fitted on every target, planted
  let planted = 0, plantedAll = 0, soleOff = 0, rigid = 0, locked = 0;
  for (const band of BANDS) {
    const ref = refs[band];
    for (const g of shoeVariants(ref, band)) {
      const X = make(g);
      W.set(ref.pos);
      X.bind(W, true);
      const opened = matchOpenings(g, ref, []);
      X.set_openings(JSON.stringify(opened.named));
      X.set_toe_stiffness(g.heel.toeStiffness);
      X.set_anchored(anchoredOf(g));
      const rep = JSON.parse(X.transfer_skin(W, R, lmJson(ref)));
      locked = Math.max(locked, rep.toesLocked);
      const soles = g.rigidGroups.filter((r) => r.name.startsWith('sole.')).map((r) => ({ id: r.id, side: r.name.endsWith('.L') ? (LEFT_X > 0 ? 1 : -1) * LEFT_X : -1 }));
      for (const s of soles) s.side = g.rigidGroups.find((r) => r.id === s.id).name.endsWith('.L') ? 1 : -1;
      for (const label of TARGETS[band]) {
        const row = wearShoes(X, g, soles, ref, label, band === 'adult' && label === 'adult average F' ? pics.shoes : null);
        row.band = band; row.shoe = g.name;
        results.g3.fitted.push(row);
        plantedAll++;
        if (plantedOk(row)) planted++;
        soleOff = Math.max(soleOff, ...row.sole.map((s) => Math.abs(s.offMm)));
        rigid = Math.max(rigid, row.rigidMm);
      }
      X.free();
    }
  }
  check('G3: planted in the street (both contacts within 3 mm of the floor, nothing under it)', planted === plantedAll, `${planted} of ${plantedAll}`);
  const ed = results.g3.fitted.filter((r) => plantedOk(r, 'editor')).length;
  check('G3: planted in the editor\'s full rig too', ed === plantedAll, `${ed} of ${plantedAll}`);
  check('G3: the sole is the foot\'s length plus its ease (within 1 mm)', soleOff <= 1, `${soleOff.toFixed(2)} mm the most`);
  check('G3: the soles and heels rigid (RMS within 0.5 mm)', rigid <= RIGID_MAX * 1000, `${rigid.toFixed(3)} mm the most`);
  check('G3: the toes\' weight locked to the foot (toeStiffness 0.6)', locked > 0, `${locked} vertices the most`);
}

// the drive's shoes: aligned (Phase H's footwear.mjs), fitted on the adult, planted
const DRIVE = '/Volumes/Arx 1T/clothing/Shoes';
const DRIVE_SHOES = [['High Heel Shoes/model_0.obj', true], ['Slide Sandals Unisex/model_0.obj', true], ['Tennis Convers/model_0.obj', false]];
if (existsSync(DRIVE)) {
  const ref = refs.adult;
  let ok = 0, n = 0;
  for (const [file, wear] of DRIVE_SHOES) {
    const t0 = performance.now();
    const m = readObj(readFileSync(`${DRIVE}/${file}`, 'utf8'));
    const a = alignShoes(compact(m.pos, m.tri), ref);
    const row = { file, alignMs: f1(performance.now() - t0), report: a.report, vertices: a.pos.length / 3 };
    if (!wear) { row.note = 'over the 8000-vertex budget: Phase H remeshes it before it is worn'; results.g3.drive.push(row); continue; }
    const g = { name: file.split('/')[0], category: 'footwear', fitTemplate: 'fitted', mesh: { positions: a.pos, indices: a.tri, vertexGroup: a.group }, rigidGroups: [{ id: 1, name: 'sole.L', mode: 'rigidScaled' }, { id: 2, name: 'sole.R', mode: 'rigidScaled' }], openings: [] };
    const X = make(g);
    W.set(ref.pos);
    X.bind(W, true);
    X.set_toe_stiffness(0.6);
    X.set_anchored(anchoredOf(g));
    X.transfer_skin(W, R, lmJson(ref));
    const soles = [{ id: 1, side: 1 }, { id: 2, side: -1 }];
    row.fits = [];
    for (const label of ['adult average F', 'adult heavy M']) {
      const r = wearShoes(X, g, soles, ref, label, label === 'adult average F' ? pics.shoes : null);
      row.fits.push(r);
      n++;
      if (plantedOk(r)) ok++;
    }
    X.free();
    results.g3.drive.push(row);
  }
  const upper = Math.min(...results.g3.drive.flatMap((d) => (d.fits ?? []).flatMap((r) => r.planted.street.map((p) => p.upperLowestMm))));
  check('G3: the drive shoes\' uppers no more than 1 cm under the floor (pushed by a foot fuller than the last)', upper >= -10, `${upper.toFixed(1)} mm the lowest`);
  check('G3: the drive\'s heel and slide planted on two adults', ok === n, `${ok} of ${n}; ${results.g3.drive.map((d) => `${d.file.split('/')[0]} ${d.report.shoes.map((s) => `${s.pitchDeg.toFixed(1)}°`).join('/')}`).join(', ')}`);
} else results.g3.drive.push({ note: `${DRIVE} not mounted: the drive's shoes not checked` });

// ================= G4 eyewear =================
{
  const adults = all.filter((b) => /^(adult|elderly|ref adult)/.test(b.label)).map((b) => { const x = bodyOf(b.label); return { label: b.label, b: x, width: len(sub(x.landmarks['earTop.L'], x.landmarks['earTop.R'])) }; }).sort((a, b) => a.width - b.width);
  const heads = { adult: [adults[0], adults[adults.length >> 1], adults.at(-1)].map((x) => ({ ...x, kind: x === adults[0] ? 'narrowest' : x === adults.at(-1) ? 'widest' : 'middle' })) };
  heads.child = [{ label: '6y M', b: bodyOf('6y M'), kind: 'child' }, { label: refs.child.label, b: refs.child, kind: 'reference' }];
  const pairs = {};
  for (const band of ['adult', 'child']) {
    const g = garments[band].glasses, e = g.eyewear;
    const part = Uint8Array.from(g.mesh.vertexGroup, (x) => (x === 2 ? 1 : x === 3 ? 2 : 0));
    pairs[band] = { g, part, E: new js.WardrobeEyewear(g.mesh.positions, part, Uint32Array.from([e.bridgeAnchor, e.hingeL, e.hingeR, e.templeTipL, e.templeTipR]), lmJson(refs[band])) };
  }
  const runs = [...heads.adult.map((h) => ['adult', h]), ...heads.child.map((h) => ['child', h]), ['adult', { ...heads.child[0], kind: 'the adult pair on the child' }],
    ['adult', { label: '1y F', b: bodyOf('1y F'), kind: 'the adult pair on the infant' }]];
  let tips = 0, clear = 0, temples = 0, follow = 0;
  for (const [band, h] of runs) {
    const { g, part, E } = pairs[band];
    W.set(h.b.pos);
    const t = performance.now();
    const P = E.solve(W, lmJson(h.b), true, new Float32Array(0));
    const ms = performance.now() - t;
    const rep = JSON.parse(E.report());
    const c = clearance(P, h.b);
    let front = Infinity, temple = Infinity;
    for (let v = 0; v < part.length; v++) (part[v] ? (temple = Math.min(temple, c[v])) : (front = Math.min(front, c[v])));
    // the nose's follow: 2 mm up and 1 mm forward
    const NOSE = [0, 0.002, 0.001];
    // (as the runtime does it a frame at a time: the push is the fit's, not the expression's)
    const P0 = E.solve(W, lmJson(h.b), false, new Float32Array(0));
    const Q = E.solve(W, lmJson(h.b), false, Float32Array.from(NOSE));
    const rq = JSON.parse(E.report());
    const b0 = g.eyewear.bridgeAnchor, moved = sub(get(Q, b0), get(P0, b0));
    const followErr = len(sub(moved, NOSE));
    const row = { band, body: h.label, kind: h.kind, earWidthCm: f1(len(sub(h.b.landmarks['earTop.L'], h.b.landmarks['earTop.R'])) * 100, 2), scale: f1(rep.scale, 4), clamped: rep.clamped, pushMm: mm(rep.push), templeScale: rep.templeScale.map((x) => f1(x, 4)),
      tipErrorMm: rep.tipError.map(mm), frontClearMm: mm(front), templeClearMm: mm(temple), noseFollowErrMm: mm(followErr), noseTipErrorMm: rq.tipError.map(mm), ms: f1(ms, 3) };
    results.g4.push(row);
    if (Math.max(...rep.tipError) <= 0.001) tips++;
    if (front >= 0.002 - 2e-4) clear++;
    if (temple > 0) temples++;
    if (followErr <= 0.0005 && Math.max(...rq.tipError) <= 0.001) follow++;
    pics.glasses.push({ label: { 'the adult pair on the child': 'adult pair, 6y', 'the adult pair on the infant': 'adult pair, 1y' }[h.kind] ?? h.kind, b: h.b, P, tri: g.mesh.indices });
  }
  check('G4: the temple tips at the ears (within 1 mm)', tips === runs.length, `${tips} of ${runs.length}`);
  check('G4: the front 2 mm off the face', clear === runs.length, `${clear} of ${runs.length}; ${results.g4.map((r) => r.frontClearMm.toFixed(1)).join(', ')} mm`);
  check('G4: the temples off the head', temples === runs.length, `${temples} of ${runs.length}; ${results.g4.map((r) => r.templeClearMm.toFixed(1)).join(', ')} mm`);
  check('G4: the front follows the nose, the tips stay', follow === runs.length, `${follow} of ${runs.length}`);
  const onInfant = results.g4.at(-1), onChild = results.g4.at(-2);
  check('G4: the adult pair on the infant clamped to headScale', onInfant.clamped && Math.abs(onInfant.scale - HEAD_SCALE[0]) < 1e-4, `scale ${onInfant.scale} (ear tops ${onInfant.earWidthCm} cm); on the 6-year-old ${onChild.scale}`);
  // every vertex the head bone's: the eyewear is placed, not fitted (no cage binding, no transfer): the registry's skin
  // allows the head alone and has no zones, so the worker skins it whole to the head (WardrobeEyewear's contract)
  const ew = REG.categories.eyewear.skin;
  check('G4: the glasses the head bone\'s alone (the registry)', ew.allow.length === 1 && ew.allow[0] === 'head' && !ew.zones.length && S.head !== undefined, `allow ${JSON.stringify(ew.allow)}, street bone ${S.head}`);
}

// ================= G5 hats =================
{
  let rigid = 0, scaleOk = 0, scaleAll = 0, clamped = 0, hidden = 0, pressed = 0, free = 0, poke = 0, pressBad = 0, vols = 0;
  for (const band of BANDS) {
    const ref = refs[band], g = garments[band].cap;
    const rim = named[band].cap.find((o) => o.name === 'rim').loop;
    const brim = [];
    for (let v = 0; v < g.mesh.vertexGroup.length; v++) if (g.mesh.vertexGroup[v] === 1) brim.push(v);
    const crown = [];
    for (let t = 0; t < g.mesh.indices.length; t += 3) if (g.mesh.vertexGroup[g.mesh.indices[t]] !== 1) crown.push(g.mesh.indices[t], g.mesh.indices[t + 1], g.mesh.indices[t + 2]);
    const X = make(g);
    W.set(ref.pos);
    X.bind(W, true);
    const spread = (P) => { const c = brim.reduce((s, v) => add(s, get(P, v)), [0, 0, 0]).map((x) => x / brim.length); return brim.reduce((s, v) => s + len(sub(get(P, v), c)), 0) / brim.length; };
    const rest = spread(g.mesh.positions);
    for (const label of [ref.label, ...TARGETS[band]]) {
      const tb = label === ref.label ? ref : bodyOf(label);
      X.set_shape(1, 0, 0, 0, 0, 1);
      W.set(tb.pos);
      const out1 = X.fit(W, true);
      const raw = perimeter(out1, rim) / perimeter(g.mesh.positions, rim);
      const s = X.shape_brim(1, Uint32Array.from(rim), out1);
      const out2 = X.fit(W, true);
      const r = X.rigidity_at(out2);
      const got = spread(out2) / rest;
      const brimClear = Math.min(...Array.from(clearance(Float32Array.from(brim.flatMap((v) => get(out2, v))), tb)));
      rigid = Math.max(rigid, r);
      scaleAll++;
      if (Math.abs(got - s) <= 0.01 * s) scaleOk++;
      const held = Math.abs(s - raw) > 1e-4;
      if (held) clamped++;
      // the crown's inside and the hair's rule on points grown off the scalp: 5 mm to 6 cm out, and hanging 1 to 8 cm
      const vol = hat.readHatVolume(js.wardrobe_hat_volume(out2, Uint32Array.from(crown), Uint32Array.from(rim), lmJson(tb)));
      vols++;
      const pts = [];
      for (let v = 0; v < tb.pos.length / 3; v++) {
        if (tb.labels[v] !== REGION.scalp) continue;
        const p = get(tb.pos, v), n = get(tb.normals, v);
        for (const d of [0.005, 0.015, 0.03, 0.06]) pts.push(add(p, mul(n, d)));
        for (const d of [0.01, 0.03, 0.08]) pts.push(add(add(p, mul(n, 0.01)), [0, -d, 0]));
      }
      const P = Float32Array.from(pts.flat()), before = P.slice();
      const rule = hat.applyHat(vol, P);
      let h = 0, pr = 0, fr = 0, pk = 0, bad = 0;
      for (let i = 0; i < rule.length; i++) {
        const p = get(P, i), q = get(before, i);
        if (rule[i] === hat.HIDDEN) { h++; continue; }
        if (rule[i] === hat.PRESSED) {
          pr++;
          // pressed in, never out, and no further than the rim
          const rc = len(sub(p, vol.centre)), rb = len(sub(q, vol.centre));
          if (rc > rb + 1e-6 || rc < Math.min(rb, hat.rimDistance(vol, q)) - 1e-6) bad++;
        } else fr++;
        // what shows is under the rim's plane: nothing of it through the crown
        if (hat.overRim(vol, p) > 1e-6) pk++;
      }
      hidden += h; pressed += pr; free += fr; poke += pk; pressBad += bad;
      results.g5.fits.push({ band, body: label, rimRatio: f1(raw, 4), brimScale: f1(s, 4), clamped: held, brimSpreadRatio: f1(got, 4), rigidMm: mm(r), brimClearMm: mm(brimClear), crownCells: vol.radius.filter((x) => x > 0).length, of: vol.radius.length });
      results.g5.hair.push({ band, body: label, points: rule.length, hidden: h, pressed: pr, free: fr, showingAboveRim: pk, pressedWrong: bad });
      if (label === TARGETS[band][0]) pics.hat.push({ label: `${band}: ${label}`, b: tb, P: out2, tri: g.mesh.indices, group: g.mesh.vertexGroup, hair: { P, rule } });
    }
    X.free();
  }
  check('G5: the brim scaled by the head (as set, within 1 %)', scaleOk === scaleAll, `${scaleOk} of ${scaleAll}; clamped on ${clamped}`);
  check('G5: the brim rigid (RMS within 0.5 mm)', rigid <= RIGID_MAX, `${(rigid * 1000).toFixed(3)} mm the most`);
  check('G5: the crown\'s HatVolume on every fit', vols === scaleAll, `${vols}`);
  check('G5: the hair: nothing shows above the rim, pressed in under it', poke === 0 && pressBad === 0 && hidden > 0 && pressed > 0, `${hidden} hidden, ${pressed} pressed, ${free} free; ${poke} above the rim, ${pressBad} pressed wrong`);
}

// ================= pictures =================
const COLORS = { neck: [70, 120, 200], hem: [200, 90, 70], waist: [200, 90, 70], 'armhole.L': [60, 160, 90], 'armhole.R': [160, 120, 40], 'sleeve.L': [60, 160, 90], 'sleeve.R': [160, 120, 40], 'cuff.L': [60, 160, 90], 'cuff.R': [160, 120, 40], 'leg.L': [60, 160, 90], 'leg.R': [160, 120, 40], 'ankle.L': [60, 160, 90], 'ankle.R': [160, 120, 40] };
const CLOTH = [150, 150, 170];
const triColors = (tri, vcol) => { const c = new Uint8Array(tri.length); for (let t = 0; t < tri.length; t += 3) { const a = vcol(tri[t]) ?? vcol(tri[t + 1]) ?? vcol(tri[t + 2]) ?? CLOTH; c.set(a, t); } return c; };
const frameOf = (P, pad = 1.15) => { let lo = Infinity, hi = -Infinity; for (let v = 1; v < P.length; v += 3) { lo = Math.min(lo, P[v]); hi = Math.max(hi, P[v]); } return { cx: 0, cy: (lo + hi) / 2, h: (hi - lo) * pad }; };
{
  // the openings, named, on the fitted targets
  const rows = [];
  for (const band of BANDS) {
    const label = FIT_TARGETS[band][0], tb = bodyOf(label), row = [];
    for (const name of ['vest', 'tee', 'shirt', 'trousers']) {
      const g = garments[band][name], P = fitted[band][label][name];
      const at = new Map();
      for (const o of named[band][name]) for (const v of o.loop) at.set(v, COLORS[o.name] ?? [0, 0, 0]);
      row.push({ img: render([bodyMesh(tb), { pos: P, tri: g.mesh.indices, color: triColors(g.mesh.indices, (v) => at.get(v)) }], { w: 200, h: 300, frame: frameOf(tb.pos) }), label: `${band} ${name}` });
    }
    rows.push(row);
  }
  png(`${OUT}/openings.png`, sheet(rows, 'PHASE G: OPENINGS NAMED BY THE LANDMARKS, FITTED (G1-G2)'));
}
if (pics.sides.length) {
  const s = pics.sides[0], tb = refs.adult;
  const sc = (v) => (s.side[v] * LEFT_X > 0 ? [70, 120, 200] : s.side[v] * LEFT_X < 0 ? [200, 120, 60] : [150, 150, 150]);
  const wset = new Set(s.waist);
  const rest = { img: render([bodyMesh(tb), { pos: s.g.mesh.positions, tri: s.g.mesh.indices, color: triColors(s.g.mesh.indices, (v) => (wset.has(v) ? [40, 160, 80] : sc(v))) }], { w: 220, h: 320, frame: frameOf(tb.pos) }), label: 'sides' };
  const fr = { cx: 0, cy: 0.55, h: 1.0 };
  const body2 = { pos: s.body, tri: TRI, color: SKIN };
  const col = (P) => triColors(s.g.mesh.indices, (v) => (wset.has(v) ? [40, 160, 80] : null));
  const tiles = [rest,
    { img: render([body2, { pos: s.without, tri: s.g.mesh.indices, color: col() }], { w: 220, h: 320, yaw: 90, frame: fr }), label: 'squat, no band' },
    { img: render([body2, { pos: s.with, tri: s.g.mesh.indices, color: col() }], { w: 220, h: 320, yaw: 90, frame: fr }), label: 'squat, band' }];
  png(`${OUT}/sides.png`, sheet([tiles], 'PHASE G: SIDES AND THE WAISTBAND (G2). GREEN THE WAIST'));
}
if (pics.shoes.length) {
  const rows = [];
  for (let i = 0; i < pics.shoes.length; i += 1) {
    const s = pics.shoes[i];
    const fl = s.floor, cx = 0;
    const floorMesh = { pos: Float32Array.from([-0.4, fl, -0.4, 0.4, fl, -0.4, 0.4, fl, 0.4, -0.4, fl, 0.4]), tri: Uint32Array.from([0, 1, 2, 0, 2, 3]), color: [200, 200, 190] };
    const col = triColors(s.tri, (v) => (s.group[v] ? [70, 70, 90] : null));
    const fr = { cx, cy: fl + 0.12, h: 0.32 };
    rows.push([90, 0].map((yaw) => ({ img: render([floorMesh, { pos: s.body, tri: TRI, color: SKIN }, { pos: s.shoe, tri: s.tri, color: col }], { w: 260, h: 260, yaw, frame: fr }), label: `${['flats', '4 cm', '8 cm', 'high heel', 'slide'][i] ?? i} ${yaw ? 'side' : 'front'}` })));
  }
  const flat = [];
  for (let i = 0; i < rows.length; i += 2) flat.push([...rows[i], ...(rows[i + 1] ?? [])]);
  png(`${OUT}/shoes.png`, sheet(flat, 'PHASE G: SHOES PITCHED AND PLANTED (G3), THE STREET RIG'));
}
{
  const tiles = pics.glasses.map((x) => {
    const fr = { cx: 0, cy: x.b.landmarks.noseBridge[1], h: 0.26 * (len(sub(x.b.landmarks['earTop.L'], x.b.landmarks['earTop.R'])) / 0.15) };
    return [0, 35].map((yaw) => ({ img: render([bodyMesh(x.b), { pos: x.P, tri: x.tri, color: [40, 40, 50] }], { w: 200, h: 200, yaw, frame: fr }), label: `${x.label} ${yaw}` }));
  });
  const rows = [];
  for (let i = 0; i < tiles.length; i += 2) rows.push([...tiles[i], ...(tiles[i + 1] ?? [])]);
  png(`${OUT}/glasses.png`, sheet(rows, 'PHASE G: GLASSES PLACED BY THE LANDMARKS (G4)'));
}
{
  const tiles = [];
  for (const x of pics.hat) {
    // the hair's points as small crosses: pressed green, free brown (hidden not drawn)
    const pos = [], tri = [], color = [];
    const r = 0.0015;
    for (let i = 0; i < x.hair.rule.length; i += 3) {
      if (x.hair.rule[i] === hat.HIDDEN) continue;
      const p = get(x.hair.P, i), b = pos.length / 3;
      pos.push(p[0] - r, p[1], p[2], p[0] + r, p[1], p[2], p[0], p[1] + 2 * r, p[2], p[0], p[1], p[2] + r);
      tri.push(b, b + 1, b + 2, b, b + 2, b + 3, b + 1, b + 3, b + 2);
      const c = x.hair.rule[i] === hat.PRESSED ? [40, 170, 70] : [110, 70, 40];
      for (let k = 0; k < 3; k++) color.push(...c);
    }
    const hair = { pos: Float32Array.from(pos), tri: Uint32Array.from(tri), color: Uint8Array.from(color) };
    const capCol = triColors(x.tri, (v) => (x.group[v] === 1 ? [60, 60, 120] : [120, 120, 190]));
    const L = x.b.landmarks, w = len(sub(L['earTop.L'], L['earTop.R']));
    const fr = { cx: 0, cy: L['earTop.L'][1] + 0.02 * w / 0.15, h: 2.2 * w };
    for (const yaw of [0, 90, 200]) tiles.push({ img: render([bodyMesh(x.b), { pos: x.P, tri: x.tri, color: capCol }, hair], { w: 180, h: 180, yaw, frame: fr }), label: `${x.label.split(':')[0]} ${yaw}` });
  }
  const rows = [];
  for (let i = 0; i < tiles.length; i += 6) rows.push(tiles.slice(i, i + 6));
  png(`${OUT}/hat.png`, sheet(rows, 'PHASE G: THE CAP, ITS BRIM SCALED, THE HAIR PRESSED (GREEN) UNDER THE RIM (G5)'));
}

if (process.env.DEBUG) {
  console.log(JSON.stringify(results.g3.made.filter((r) => Math.abs(r.heelHeightMm - r.declaredHeelMm) > 2 || Math.abs(r.ballSoleMm - r.declaredBallMm) > 2)));
  console.log(JSON.stringify(results.g3.fitted.filter((r) => !plantedOk(r)).map((r) => ({ band: r.band, shoe: r.shoe, body: r.body, heels: r.heels, planted: r.planted, lift: r.liftMm }))));
  console.log(JSON.stringify(results.g3.drive.map((d) => (d.fits ?? []).map((r) => ({ body: r.body, heels: r.heels, planted: r.planted, lift: r.liftMm, rigid: r.rigidMm, sole: r.sole })))));
}
writeFileSync(`${OUT}/check.json`, `${JSON.stringify(results, null, 1)}\n`);
const failed = results.checks.filter((c) => !c.ok);
console.log(`${results.checks.length - failed.length} of ${results.checks.length} checks pass; ${OUT}/check.json`);
process.exit(failed.length ? 1 : 0);
