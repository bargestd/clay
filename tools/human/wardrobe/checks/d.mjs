// Phase D's check (PROMPT §13 Phase D, D5): the skin, through the wasm the worker runs (WardrobeRig, WardrobeGarment's
// transfer_skin, repose and pose; Human's street bake and full rig).
//   node tools/human/wardrobe/checks/d.mjs
// Every procedural test garment of every band (the glasses are Phase G's) is bound on its band's reference body and
// its weights transferred there (§7.6). Then:
// 1. the weights: every vertex's sum is 1 ± 1e-5 at every level, at most 8 influences at the editor and 4 below, the
//    street's on its 18 bones; no cross-leg weights on the bottoms (or the shoes); no arm weights on the sleeveless
//    armhole; a sleeve on its own arm (the chest and spine only within 6 cm of the shoulder tip); every rigid group on
//    one bone; the transfer deterministic;
// 2. the range of motion: on bodies of every band, each garment fitted (Phase C), reposed into the street rest by its
//    street weights, its correctives transferred (§7.7), then posed with the body through rom_sheet's poses and a
//    sprint. Penetration (the share of the garment's vertices inside the skin of their own regions) at most §14's
//    2 % at the editor level (8 influences and the correctives); 4 influences, no correctives and the street's 18
//    bones reported beside it, and 8 against 4 measured (I5: 8 at the editor only if measured necessary);
// 3. the hem on a sprint (hemcheck.py's: the left thigh 55° forward, the right 25° back): each hem's points off the
//    line through their neighbours at rest and posed, the weights of neighbours, pictured from the front, the sides
//    and the back;
// 4. pictures: the poses on the bodies (penetrating cloth in red), the hems, each garment's dominant street bone.
// Writes docs/adam/wardrobe/phase-d/check.json and the sheets there. Exit 1 if a check fails.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { performance } from 'node:perf_hooks';
import { here } from '../../../clay.mjs';
import { bodies, references, body, BANDS, PACK, OUT_DOCS, render, bodyMesh, sheet, png, quantile, TRI, REGION } from '../lib.mjs';
import { testGarments } from '../test_garments.mjs';

const js = await import(new URL(`file://${here('src/wasm/human/accra_human.js')}`).href);
js.initSync({ module: readFileSync(here('src/wasm/human/accra_human_bg.wasm')) });

const OUT = `${OUT_DOCS}/phase-d`;
mkdirSync(OUT, { recursive: true });
const results = { date: new Date().toISOString().slice(0, 10), checks: [], weights: [], rom: [], hem: [], levels: {}, timing: {} };
const check = (name, ok, note = '') => {
  results.checks.push({ name, ok: !!ok, note });
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${note ? `: ${note}` : ''}`);
};
if (typeof js.WardrobeRig !== 'function') { check('the wasm has Phase D\'s exports', false, 'run npm run wasm'); process.exit(1); }
const REG = JSON.parse(readFileSync(here('src/human/wardrobe/format/registry.json'), 'utf8'));
const ROM_MAX = REG.fit.penetrationRom ?? 0.02;
const median = (a) => quantile(a, 0.5);
const hash = (f) => createHash('sha256').update(Buffer.from(f.buffer, f.byteOffset, f.byteLength)).digest('hex').slice(0, 16);
const pct = (x) => `${(100 * x).toFixed(2)} %`;

// ---- the body maker: the pack's Human, its rig, the body's DNA as wardrobe_bodies.rs writes it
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
const STREET_OF = R.street_of();
const REGIONS = Object.keys(REGION);

const DNA = {
  'ref infant 1y': '"age":1,"sex":0.5', 'ref child 6y': '"age":6,"sex":0.5', 'ref teen 14y': '"age":14,"sex":0.5', 'ref adult 30y': '"age":30,"sex":0.5',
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

/** the Human set to a body, street-baked, its full rig prepared; checks the bake is the body the garments fit */
let made = 0;
function setBody(label) {
  const r = JSON.parse(H.set_dna(`{"schemaVersion":1,"body":{${DNA[label]}}}`));
  if (!r.ok) throw new Error(`${label}: ${JSON.stringify(r)}`);
  H.bake();
  const d = maxAbs(js.wardrobe_body_morphed(H, refs.adult.pos.length / 3), posOf(label));
  if (d > 1e-6) throw new Error(`${label}: the Human's bake is ${d} m off wardrobe-bodies.bin`);
  H.bake_street();
  const t = performance.now();
  H.prepare_pose();
  made += performance.now() - t;
  return js.wardrobe_body_street_rest(H);
}

// ---- the poses (rom_sheet's, its conventions: forward [-1,0,0], sideways [0,0,1], the right side mirrored) and a sprint
const FWD = [-1, 0, 0], SIDE = [0, 0, 1];
const POSES = [
  ['arms forward 90', [['upperArmL', FWD, 90], ['upperArmR', FWD, 90]]],
  ['arms up 150', [['upperArmL', SIDE, 150], ['upperArmR', SIDE, 150]]],
  ['elbows 140', [['upperArmL', FWD, 30], ['upperArmR', FWD, 30], ['forearmL', FWD, 140], ['forearmR', FWD, 140]]],
  ['forearm twist 90', [['forearmL', FWD, 90], ['forearmR', FWD, 90], ['handL', [0, -1, 0], 90], ['handR', [0, -1, 0], 90]]],
  ['squat', [['thighL', FWD, 110], ['thighR', FWD, 110], ['shinL', [1, 0, 0], 130], ['shinR', [1, 0, 0], 130]]],
  ['high knee', [['thighL', FWD, 120], ['shinL', [1, 0, 0], 140]]],
  ['neck turn 60, nod 30', [['neck', [0, 1, 0], 60], ['head', [1, 0, 0], 30]]],
  ['glute 30, wrists', [['thighL', [1, 0, 0], 30], ['handL', [0, 0, -1], 70], ['handR', [0, 0, 1], 60]]],
  ['sprint 55/25', [['thighL', FWD, 55], ['thighR', FWD, -25]]],
];
// the levels a garment is posed at:
// [name, which (0 full at 8, 1 full at 4, 2 street), correctives, how they're made (set_correctives; none: the default,
// 1, §7.7's cage anchors)]
const LEVELS = [['editor', 0, true], ['close', 1, true], ['editor, no correctives', 0, false], ['editor, correctives by the closest skin point', 0, true, 2],
  ['editor, the garment\'s own correctives', 0, true, 0], ['street', 2, false]];
// the pictures' short names for the poses
const SHORT = { 'arms forward 90': 'ARMS FWD', 'arms up 150': 'ARMS UP', 'elbows 140': 'ELBOWS', 'forearm twist 90': 'TWIST', squat: 'SQUAT', 'high knee': 'HIGH KNEE',
  'neck turn 60, nod 30': 'NECK', 'glute 30, wrists': 'GLUTE', 'sprint 55/25': 'SPRINT' };

// ---- 1. every garment bound and its weights transferred on its band's reference
const G = {}; // band → name → {g, G, regions, ref}
const lmJson = (b) => JSON.stringify(Object.fromEntries(Object.entries(b.landmarks).filter(([, p]) => p).map(([k, p]) => [k, Array.from(p)])));
const transferMs = [];
for (const band of BANDS) {
  const ref = refs[band];
  G[band] = {};
  for (const g of testGarments(ref, band).filter((x) => x.category !== 'eyewear')) {
    const scaled = Uint8Array.from(g.rigidGroups.filter((r) => r.mode === 'rigidScaled').map((r) => r.id));
    const pinned = Uint32Array.from(g.openings.flatMap((o) => o.loopVertexIds));
    const make = () => new js.WardrobeGarment(g.mesh.positions, g.mesh.indices, g.mesh.vertexGroup, scaled, pinned, g.category, g.fitTemplate);
    const X = make();
    W.set(ref.pos);
    X.bind(W, true);
    const t = performance.now();
    const st = JSON.parse(X.transfer_skin(W, R, lmJson(ref)));
    transferMs.push(performance.now() - t);
    G[band][g.name] = { g, G: X, regions: X.regions(), stats: st };
    // determinism: a garment bound and transferred afresh gives the same bytes at every level
    const Y = make();
    Y.bind(W, true);
    Y.transfer_skin(W, R, lmJson(ref));
    const same = [0, 1, 2, 3].every((k) => hash(X.skin_weights(k)) === hash(Y.skin_weights(k)) && hash(new Uint16Array(X.skin_bones(k))) === hash(new Uint16Array(Y.skin_bones(k))));
    G[band][g.name].deterministic = same;
    Y.free();
  }
}
results.timing.transferMsMedian = median(transferMs);
results.timing.transferMsMax = Math.max(...transferMs);

/** a level's weights as rows: [[bone, w], ...] a vertex */
function rows(X, which) {
  const b = X.skin_bones(which), w = X.skin_weights(which), k = X.skin_influences(which), n = w.length / k;
  return Array.from({ length: n }, (_, v) => { const r = []; for (let i = 0; i < k; i++) if (w[v * k + i] > 0) r.push([b[v * k + i], w[v * k + i]]); return r; });
}
const streetName = (which, bone) => (which >= 2 ? RIG.street.bones[bone] : STREET[STREET_OF[bone]]);
const side = (n) => (/L$/.test(n) ? 'L' : /R$/.test(n) ? 'R' : '');

for (const band of BANDS) {
  const ref = refs[band];
  const tip = { L: ref.landmarks['shoulderTip.L'], R: ref.landmarks['shoulderTip.R'] };
  for (const [name, x] of Object.entries(G[band])) {
    const { g, G: X, regions, stats } = x;
    const n = g.mesh.positions.length / 3;
    const row = { band, garment: name, category: g.category, vertices: n, ...stats, deterministic: x.deterministic, sumErr: 0, maxInfluences: [0, 0, 0, 0], unsorted: 0, crossSide: 0, armOnVest: 0, sleeveOff: 0, wrongBone: 0, rigidSplit: 0 };
    const allow = new Set(REG.categories[g.category].skin.allow);
    for (const which of [0, 1, 2, 3]) {
      // (level 3, the repose's, is the body's own weights unmasked: its counts and sums are checked, not §9's masks)
      const R4 = rows(X, which), k = X.skin_influences(which);
      if (k !== [8, 4, 4, 4][which]) row.wrongBone += 1e6;
      for (let v = 0; v < n; v++) {
        const r = R4[v];
        row.sumErr = Math.max(row.sumErr, Math.abs(r.reduce((s, q) => s + q[1], 0) - 1));
        row.maxInfluences[which] = Math.max(row.maxInfluences[which], r.length);
        for (let i = 1; i < r.length; i++) if (r[i][1] > r[i - 1][1]) row.unsorted++;
        if (which === 2 && r.some((q) => q[0] >= 18)) row.wrongBone++;
        const reg = REGIONS[regions[v]], own = side(reg.replace('.', ''));
        for (const [bone] of which === 3 ? [] : r) {
          const s = which === 3 ? STREET[(() => { let b = bone; while (b >= 18) b = RIG.street.parent[b]; return b; })()] : streetName(which, bone);
          if (!allow.has(s)) row.wrongBone++;
          // the legs (bottoms, shoes): a side's region never on the other side's bones
          if ((g.category.startsWith('bottom.') || g.category === 'footwear') && own && side(s) && side(s) !== own) row.crossSide++;
          if (g.category === 'top.sleeveless' && /^(upperArm|forearm|hand)/.test(s)) row.armOnVest++;
          // a sleeve: its own arm, and the chest and spine only near its shoulder tip
          if (g.category.startsWith('top.') && /^(upperArm|forearm)/.test(reg)) {
            const p = [g.mesh.positions[3 * v], g.mesh.positions[3 * v + 1], g.mesh.positions[3 * v + 2]], t = tip[own];
            const near = t && Math.hypot(p[0] - t[0], p[1] - t[1], p[2] - t[2]) < 0.06;
            const ok = (/^(upperArm|forearm|hand)/.test(s) && side(s) === own) || (near && (s === 'chest' || s === 'spine'));
            if (!ok) row.sleeveOff++;
          }
        }
      }
      // every rigid group on one bone, whole
      for (const rg of g.rigidGroups) {
        const vs = []; for (let v = 0; v < n; v++) if (g.mesh.vertexGroup[v] === rg.id) vs.push(v);
        const first = R4[vs[0]];
        if (first.length !== 1 || vs.some((v) => R4[v].length !== 1 || R4[v][0][0] !== first[0][0])) row.rigidSplit++;
      }
    }
    results.weights.push(row);
  }
}
{
  const w = results.weights;
  check('every vertex\'s weights sum to 1 ± 1e-5 at every level', w.every((r) => r.sumErr <= 1e-5), `worst ${Math.max(...w.map((r) => r.sumErr)).toExponential(1)}`);
  check('at most 8 influences at the editor, 4 at close and on the street (I5), heaviest first', w.every((r) => r.maxInfluences[0] <= 8 && r.maxInfluences.slice(1).every((k) => k <= 4) && r.unsorted === 0),
    `editor up to ${Math.max(...w.map((r) => r.maxInfluences[0]))}, close ${Math.max(...w.map((r) => r.maxInfluences[1]))}, street ${Math.max(...w.map((r) => r.maxInfluences[2]))}`);
  check('the street\'s weights on its 18 bones, every bone one the category allows (§9)', w.every((r) => r.wrongBone === 0), `${w.reduce((s, r) => s + r.wrongBone, 0)} off`);
  check('no cross-leg weights on the bottoms and the shoes', w.every((r) => r.crossSide === 0), `${w.filter((r) => r.category.startsWith('bottom.') || r.category === 'footwear').length} garments`);
  check('no arm weights on the sleeveless armhole', w.every((r) => r.armOnVest === 0), `${w.filter((r) => r.category === 'top.sleeveless').length} vests`);
  check('a sleeve on its own arm, the chest and spine only within 6 cm of its shoulder tip', w.every((r) => r.sleeveOff === 0));
  check('every rigid group on one bone, whole, at every level', w.every((r) => r.rigidSplit === 0), `${w.reduce((s, r) => s + r.rigid, 0)} groups`);
  check('the transfer is deterministic (the same bytes from a garment bound afresh)', w.every((r) => r.deterministic));
  check('stage 2\'s solve converged on every garment', w.every((r) => r.converged), `CG iterations up to ${Math.max(...w.map((r) => r.cgIterations))}`);
  const copied = w.map((r) => r.copied / r.vertices);
  console.log(`     stage 1 copied ${pct(Math.min(...copied))}–${pct(Math.max(...copied))} of the vertices; isolated parts ${w.reduce((s, r) => s + r.isolated, 0)}; ` +
    `the masks removed up to ${pct(Math.max(...w.map((r) => r.masked)))} of a vertex's weight; refilled ${w.reduce((s, r) => s + r.refilled, 0)}; ` +
    `the cut to 4 lost up to ${pct(Math.max(...w.map((r) => r.lost4)))}, the street's ${pct(Math.max(...w.map((r) => r.lostStreet)))}; transfer ${results.timing.transferMsMedian.toFixed(1)} ms median`);
}

// ---- 2–3. the range of motion and the hems
/** a pose's penetration (skin::contact: classes 1–2, inside the skin of its own region, or of a linked one where the
 *  body doesn't touch itself) and contact (3–4: where the body touches itself, or in an unlinked limb), from
 *  penetration_at's classes; the deepest penetrating vertex from distances_at */
const inside = (cls, d) => {
  let c = 0, t = 0, deep = 0;
  for (let v = 0; v < cls.length; v++) { if (cls[v] === 1 || cls[v] === 2) { c++; deep = Math.min(deep, d[v]); } else if (cls[v] >= 3) t++; }
  return { share: c / cls.length, contact: t / cls.length, deep };
};
/** each point of a closed line off the middle of its two neighbours (m) */
function offLine(P, loop) {
  const n = loop.length, g = (i) => [P[3 * loop[(i + n) % n]], P[3 * loop[(i + n) % n] + 1], P[3 * loop[(i + n) % n] + 2]];
  return loop.map((_, i) => { const a = g(i - 1), b = g(i), c = g(i + 1); return Math.hypot(b[0] - (a[0] + c[0]) / 2, b[1] - (a[1] + c[1]) / 2, b[2] - (a[2] + c[2]) / 2); });
}
const HEMS = { 'top.': ['hem'], 'bottom.': ['waist', 'leg.L', 'leg.R'] };
const poseMs = [], reposeMs = [];
const keep = {}; // pictures: label → {street, poses: [{name, body, garments: {name: {pos, d (classes)}}}]}
const restCls = {};
const PICTURE = new Set(['adult average F', 'adult heavy M', 'elderly 80y F', 'teen 14y M', '6y M', '1y F', 'adult average M']);
for (const band of BANDS) {
  for (const label of TARGETS[band]) {
    const rest = setBody(label);
    const bind = posOf(label);
    const fittedSet = {};
    for (const [name, x] of Object.entries(G[band])) {
      W.set(bind);
      const out = x.G.fit(W, true);
      const t = performance.now();
      const st = x.G.repose(W, H, out);
      reposeMs.push(performance.now() - t);
      fittedSet[name] = { st, out, sizes: JSON.parse(x.G.corrective_sizes()) };
    }
    // the street rest itself
    W.set(rest);
    for (const [name, x] of Object.entries(G[band])) {
      const st = fittedSet[name].st, cls = x.G.penetration_at(W, st), i = inside(cls, x.G.distances_at(W, st, 0));
      results.rom.push({ band, body: label, garment: name, pose: 'street rest', level: 'rest', penetration: i.share, contact: i.contact, deepestMm: i.deep * 1000, correctiveVertices: fittedSet[name].sizes.reduce((s, k) => s + k, 0) });
      if (PICTURE.has(label)) (restCls[label] ??= {})[name] = cls;
    }
    if (PICTURE.has(label)) keep[label] = { band, rest, street: Object.fromEntries(Object.entries(fittedSet).map(([k, v]) => [k, v.st])), poses: [] };
    for (const [pname, turns] of POSES) {
      const m = js.wardrobe_street_pose(H, JSON.stringify(turns));
      H.pose(m, 2);
      const body2 = js.wardrobe_body_pose(H, m, 2), body0 = js.wardrobe_body_pose(H, m, 0);
      const pic = { name: pname, body: body2, garments: {} };
      for (const [lname, which, correct, how] of LEVELS) {
        W.set(which === 2 ? body0 : body2);
        for (const [name, x] of Object.entries(G[band])) {
          // the correctives made another way, for comparison (the default: §7.7's, through the cage's anchors)
          const alt = how !== undefined;
          if (alt) { x.G.set_correctives(how); x.G.repose(W, H, fittedSet[name].out); }
          const t = performance.now();
          const P = x.G.pose(H, m, which, correct);
          if (!alt) poseMs.push(performance.now() - t);
          if (alt) { x.G.set_correctives(1); x.G.repose(W, H, fittedSet[name].out); }
          const cls = x.G.penetration_at(W, P), i = inside(cls, x.G.distances_at(W, P, 0));
          results.rom.push({ band, body: label, garment: name, pose: pname, level: lname, penetration: i.share, contact: i.contact, deepestMm: i.deep * 1000 });
          if (lname === 'editor') pic.garments[name] = { pos: P, d: cls };
          if (lname === 'editor' || lname === 'close') {
            // 8 against 4: how far the levels part
            if (lname === 'editor') x.last8 = P;
            else {
              const key = `${lname} vs editor`;
              let mx = 0; for (let v = 0; v < P.length; v += 3) mx = Math.max(mx, Math.hypot(P[v] - x.last8[v], P[v + 1] - x.last8[v + 1], P[v + 2] - x.last8[v + 2]));
              (results.levels[key] ??= []).push({ body: label, garment: name, pose: pname, maxMm: mx * 1000 });
            }
          }
          // the hems on the sprint (hemcheck's measures)
          if (pname.startsWith('sprint') && (lname === 'editor' || lname === 'close' || lname === 'street')) {
            const pre = Object.keys(HEMS).find((p) => x.g.category.startsWith(p));
            for (const hn of pre ? HEMS[pre] : []) {
              const o = x.g.openings.find((q) => q.name === hn);
              if (!o) continue;
              const loop = o.loopVertexIds, a = offLine(fittedSet[name].st, loop), b = offLine(P, loop);
              const R2 = rows(x.G, 2), wn = (v) => { const r = new Float64Array(18); for (const [bb, ww] of R2[v]) r[bb] += ww; return r; };
              const dw = loop.map((v, i) => { const p = wn(v), q = wn(loop[(i + loop.length - 1) % loop.length]); let s = 0; for (let k = 0; k < 18; k++) s += Math.abs(p[k] - q[k]); return s / 2; });
              const st = fittedSet[name].st;
              const step = loop.map((v, i) => { const u = loop[(i + loop.length - 1) % loop.length]; return Math.hypot(st[3 * v] - st[3 * u], st[3 * v + 1] - st[3 * u + 1], st[3 * v + 2] - st[3 * u + 2]); });
              const added = b.map((y, i) => y - a[i]);
              results.hem.push({ band, body: label, garment: name, hem: hn, level: lname, points: loop.length, roundCm: step.reduce((s, q) => s + q, 0) * 100,
                stepMinMm: Math.min(...step) * 1000, stepMaxMm: Math.max(...step) * 1000, restMeanMm: median(a) * 1000, restMaxMm: Math.max(...a) * 1000,
                posedMeanMm: median(b) * 1000, posedMaxMm: Math.max(...b) * 1000, addedMaxMm: Math.max(...added) * 1000, over3mm: added.filter((q) => q > 0.003).length,
                weightDiffMean: dw.reduce((s, q) => s + q, 0) / dw.length, weightDiffMax: Math.max(...dw) });
            }
          }
        }
      }
      if (keep[label]) keep[label].poses.push(pic);
    }
    console.log(`     ${label}: ${Object.keys(G[band]).length} garments × ${POSES.length} poses × ${LEVELS.length} levels`);
  }
}
results.timing.preparePoseMsAvg = made / Object.values(TARGETS).flat().length;
results.timing.reposeMsMedian = median(reposeMs);
results.timing.poseMsMedian = median(poseMs);
results.timing.poseMsMax = Math.max(...poseMs);

{
  const r = results.rom;
  const at = (lv) => r.filter((x) => x.level === lv);
  const worst = (a) => a.reduce((m, x) => (x.penetration > m.penetration ? x : m), { penetration: -1 });
  const summary = (lv) => { const a = at(lv), w = worst(a); return `${a.length} poses, median ${pct(median(a.map((x) => x.penetration)))}, worst ${pct(w.penetration)} (${w.garment} on ${w.body}, ${w.pose}, ${w.deepestMm?.toFixed(1)} mm); contact up to ${pct(Math.max(...a.map((x) => x.contact)))}`; };
  const rest = at('rest');
  check('the street rest: penetration within §14\'s 0.5 % at rest', rest.every((x) => x.penetration <= REG.fit.penetrationRest), summary('rest'));
  const ed = at('editor');
  const sq = (x) => x.pose === 'squat';
  const sub = (a) => { const w = worst(a); return `${a.length} poses, median ${pct(median(a.map((x) => x.penetration)))}, worst ${pct(w.penetration)} (${w.garment} on ${w.body}, ${w.pose})`; };
  check(`the range of motion at the editor level (8 influences, the correctives), every pose but the squat: penetration within §14's ${pct(ROM_MAX)}`, ed.filter((x) => !sq(x)).every((x) => x.penetration <= ROM_MAX), sub(ed.filter((x) => !sq(x))));
  const over = ed.filter((x) => sq(x) && x.penetration > ROM_MAX);
  check(`the squat (hips 110, knees 130) at the editor level: penetration within ${pct(ROM_MAX)}`, over.length === 0,
    `${sub(ed.filter(sq))}; over: ${over.map((x) => `${x.garment} on ${x.body} ${pct(x.penetration)}`).join(', ') || 'none'}`);
  for (const lv of LEVELS.slice(1).map((l) => l[0])) console.log(`     ${lv}: ${summary(lv)}`);
  results.summary = Object.fromEntries(['rest', ...LEVELS.map((l) => l[0])].map((lv) => [lv, { median: median(at(lv).map((x) => x.penetration)), worst: worst(at(lv)) }]));
  const corr = r.filter((x) => x.level === 'rest').map((x) => x.correctiveVertices);
  check('the correctives reach the garments (§7.7)', corr.some((k) => k > 0), `up to ${Math.max(...corr)} vertex deltas a garment over the keys`);
  for (const [k, a] of Object.entries(results.levels)) {
    const w = a.reduce((m, x) => (x.maxMm > m.maxMm ? x : m), { maxMm: -1 });
    console.log(`     ${k}: median ${median(a.map((x) => x.maxMm)).toFixed(1)} mm, worst ${w.maxMm.toFixed(1)} mm (${w.garment} on ${w.body}, ${w.pose})`);
  }
  const h = results.hem.filter((x) => x.level === 'editor');
  const hw = h.reduce((m, x) => (x.addedMaxMm > m.addedMaxMm ? x : m), { addedMaxMm: -1 });
  check('the hems on a sprint: no point pushed 3 mm further off its line than at rest (hemcheck.py)', h.every((x) => x.over3mm === 0),
    `the most added ${hw.addedMaxMm.toFixed(1)} mm (${hw.garment} ${hw.hem} on ${hw.body}); neighbours' weights differ by ${Math.max(...h.map((x) => x.weightDiffMax)).toFixed(3)} at most`);
  check(`the time: a garment posed within §13.1's 8 ms (median of ${poseMs.length})`, results.timing.poseMsMedian <= 8,
    `${results.timing.poseMsMedian.toFixed(2)} ms median, ${results.timing.poseMsMax.toFixed(1)} ms the most; repose ${results.timing.reposeMsMedian.toFixed(2)} ms; prepare_pose ${results.timing.preparePoseMsAvg.toFixed(0)} ms a body`);
}

// ---- 4. pictures
const COL = { vest: [92, 128, 170], tee: [92, 128, 170], 'three-quarter': [120, 150, 110], shirt: [214, 214, 222], shorts: [70, 74, 92], trousers: [70, 74, 92], cap: [170, 60, 50], shoes: [60, 50, 44] };
const RED = [230, 40, 30], AMBER = [240, 180, 40];
/** a garment as a mesh, its triangles red where a corner penetrates (classes 1–2), amber where one is in contact (3–4) */
function cloth(g, P, cls) {
  const T = g.mesh.indices, nt = T.length / 3, c = new Uint8Array(3 * nt), base = COL[g.name] ?? [150, 150, 150];
  for (let t = 0; t < nt; t++) {
    const k = cls ? [cls[T[3 * t]], cls[T[3 * t + 1]], cls[T[3 * t + 2]]] : [0, 0, 0];
    c.set(k.some((q) => q === 1 || q === 2) ? RED : k.some((q) => q >= 3) ? AMBER : base, 3 * t);
  }
  return { pos: P, tri: T, color: c };
}
function frameOf(arrs) {
  let lo = Infinity, hi = -Infinity, xl = Infinity, xh = -Infinity;
  for (const P of arrs) for (let v = 0; v < P.length; v += 3) { lo = Math.min(lo, P[v + 1]); hi = Math.max(hi, P[v + 1]); xl = Math.min(xl, P[v]); xh = Math.max(xh, P[v]); }
  return { cx: (xl + xh) / 2, cy: (lo + hi) / 2, h: Math.max(hi - lo, (xh - xl) * 1.6) * 1.08 };
}
const bm = (band, pos) => bodyMesh({ ...refs[band], pos });
{
  // the poses on the bodies, two outfits
  const outfits = [['tee', 'trousers'], ['shirt', 'shorts']];
  for (const [oi, outfit] of outfits.entries()) {
    const labels = ['adult average F', 'adult heavy M', 'elderly 80y F', 'teen 14y M', '6y M', '1y F'];
    const rowsImg = [];
    rowsImg.push(labels.map((l) => {
      const k = keep[l], gs = outfit.map((n) => G[k.band][n]);
      return { img: render([bm(k.band, k.rest), ...gs.map((x) => cloth(x.g, k.street[x.g.name], restCls[l][x.g.name]))], { w: 150, h: 240, frame: frameOf([k.rest]) }), label: `${l.replace('adult ', '').replace('elderly ', '')}` };
    }));
    for (let pi = 0; pi < POSES.length; pi++) {
      rowsImg.push(labels.map((l) => {
        const k = keep[l], p = k.poses[pi], gs = outfit.map((n) => G[k.band][n]);
        const yaw = /squat|knee|sprint|forward|elbows/.test(p.name) ? 60 : 0;
        return { img: render([bm(k.band, p.body), ...gs.map((x) => cloth(x.g, p.garments[x.g.name].pos, p.garments[x.g.name].d))], { w: 150, h: 240, yaw, frame: frameOf([p.body]) }), label: SHORT[p.name] ?? p.name.toUpperCase() };
      }));
    }
    png(`${OUT}/rom-${oi + 1}.png`, sheet(rowsImg, `PHASE D: ${outfit.join(' + ').toUpperCase()} , EDITOR LEVEL. RED: INSIDE THE SKIN. AMBER: THE BODY TOUCHING ITSELF`));
  }
  // the hems on the sprint, as hemcheck draws them: front, left, back, right
  const k = keep['adult average M'], sp = k.poses.findIndex((p) => p.name.startsWith('sprint')), p = k.poses[sp];
  const views = [['front', 0], ['left', 90], ['back', 180], ['right', 270]];
  const hrows = [];
  for (const top of ['vest', 'tee', 'three-quarter', 'shirt']) {
    const t = G.adult[top], tr = G.adult.trousers;
    const fr = frameOf([p.garments[top].pos]);
    const frame = { cx: 0, cy: fr.cy - 0.12, h: 0.75 };
    hrows.push(views.map(([vn, yaw]) => ({ img: render([bm('adult', p.body), cloth(tr.g, p.garments.trousers.pos), cloth(t.g, p.garments[top].pos, p.garments[top].d)], { w: 200, h: 260, yaw, frame }), label: `${top} ${vn}` })));
  }
  png(`${OUT}/hem-sprint.png`, sheet(hrows, 'PHASE D: THE HEMS ON A SPRINT (LEFT THIGH 55 FORWARD, RIGHT 25 BACK), ADULT AVERAGE M, EDITOR LEVEL'));
  // each garment's dominant street bone, on the adult reference, front and back
  const PAL = [[200, 200, 200], [240, 200, 60], [240, 140, 40], [200, 80, 160], [150, 90, 200], [60, 120, 230], [60, 190, 230], [40, 200, 160], [230, 60, 60], [240, 120, 120], [250, 180, 170],
    [60, 170, 70], [140, 210, 90], [200, 240, 140], [130, 90, 60], [180, 140, 100], [220, 190, 150], [0, 0, 0]];
  const wrows = [];
  for (const [vn, yaw] of [['front', 0], ['back', 180]]) {
    wrows.push(Object.values(G.adult).map((x) => {
      const R2 = rows(x.G, 2), T = x.g.mesh.indices, nt = T.length / 3, c = new Uint8Array(3 * nt);
      for (let t = 0; t < nt; t++) {
        const acc = new Float64Array(18);
        for (let i = 0; i < 3; i++) for (const [b, w] of R2[T[3 * t + i]]) acc[b] += w;
        let best = 0; for (let b = 1; b < 18; b++) if (acc[b] > acc[best]) best = b;
        const top2 = [...acc].sort((a, b) => b - a), mix = top2[1] / (top2[0] || 1);
        c.set(PAL[best].map((q) => Math.round(q * (1 - 0.35 * mix) + 255 * 0.35 * mix)), 3 * t);
      }
      return { img: render([bm('adult', refs.adult.pos), { pos: x.g.mesh.positions, tri: T, color: c }], { w: 150, h: 260, yaw, frame: frameOf([refs.adult.pos]) }), label: `${x.g.name} ${vn}` };
    }));
  }
  png(`${OUT}/weights.png`, sheet(wrows, 'PHASE D: EACH GARMENT\'S DOMINANT STREET BONE (PALER WHERE TWO SHARE), ADULT REFERENCE'));
}

writeFileSync(`${OUT}/check.json`, JSON.stringify(results, null, 1));
const failed = results.checks.filter((c) => !c.ok).length;
console.log(`${results.checks.length - failed} of ${results.checks.length} checks pass; ${OUT}`);
process.exit(failed ? 1 : 0);
