// Phase H's check (PROMPT §13 Phase H, H1–H8; §10): the importer end to end, through the same TypeScript and wasm the
// tool runs (src/human/wardrobe/import/read.ts and pipeline.ts, tools/human/wardrobe/import_qa.mjs and import_pack.mjs).
//   node tools/human/wardrobe/checks/h.mjs            (SAMPLES=0 leaves out the artist files: H8's second half)
// 1. H1 read: the adult tee written as GLB, OBJ and an OBJ in a zip, read and welded alike; zip members pointing out of
//    the archive and an archive over its size cap refused; FBX refused; the tee in centimetres and in inches scaled
//    back, and written Z up turned back; a MakeHuman garment's .mhclo binding on our base giving back its own file;
// 2. H2 align: the tee moved and turned, recovered by the ICP and the drop; `check` stopping on it; the tee made on
//    raised arms found by its sleeves, bound on the reference posed so and fitted back to its rest;
// 3. H3 detect: every band's nine fixtures: their openings named as the fixture names them, the rigid groups (the
//    shirt's buttons, the cap's brim, the glasses' three parts, the soles), the category suggested, the bottoms'
//    sides, the shoes' heel as made, the glasses' hinges and tips;
// 4. H4–H5 compute: each level within its target, its vertices the editor's, a textured garment's UVs kept at every
//    level, the progress events in order;
// 5. H6 QA: the adult fixtures tried on their band's targets and posed; their failures against Phase D's open bends
//    and footwear's open strain; the report's files;
// 6. H7 package: both readers give every level back byte for byte; the licence gate; a failed QA refused unless
//    forced; ATTRIBUTION.md's line written once (to a copy);
// 7. H8 end to end: every fixture imported, QA'd and round-tripped; the artist garments (the drive's, Clay's models/
//    and the MakeHuman assets) the same, each one's status recorded;
// 8. the time: a 19k-vertex garment imported within §13.1's 10 s.
// Writes docs/adam/wardrobe/phase-h/check.json and its pictures. Exit 1 if a check fails.
import { readFileSync, writeFileSync, mkdirSync, existsSync, rmSync, mkdtempSync, copyFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, basename, dirname } from 'node:path';
import { performance } from 'node:perf_hooks';
import { zipSync } from 'three/examples/jsm/libs/fflate.module.js';
import { here, clay } from '../../../clay.mjs';
import { references, BANDS, OUT_DOCS, BASE_POS, writeGlb, vertexNormals, png, sheet, render, bodyMesh, body } from '../lib.mjs';
import { testGarments } from '../test_garments.mjs';
import { js, P, RD, F, context, MAKEHUMAN_LIFT } from '../import_ctx.mjs';
import { qa } from '../import_qa.mjs';
import { pack, roundTrip, attribute } from '../import_pack.mjs';
import { importFile } from '../import.mjs';
import { SAMPLES, sampleFile } from '../samples.mjs';

const OUT = `${OUT_DOCS}/phase-h`;
mkdirSync(OUT, { recursive: true });
const TMP = mkdtempSync(join(tmpdir(), 'wardrobe-h-'));
const results = { date: new Date().toISOString().slice(0, 10), checks: [], h1: {}, h2: {}, h3: [], levels: [], qa: [], h7: {}, samples: [], timing: {} };
const check = (name, ok, note = '') => {
  results.checks.push({ name, ok: !!ok, note });
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${note ? `: ${note}` : ''}`);
};
const throws = (f, re) => { try { f(); return null; } catch (e) { return re.test(String(e.message)) ? String(e.message) : `wrong: ${e.message}`; } };
const f1 = (x, k = 1) => +x.toFixed(k);
const mm = (x) => f1(x * 1000, 2);
const median = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[s.length >> 1] : NaN; };
const pct = (a, q) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.floor(q * s.length))] : NaN; };
const refs = references();
const REG = F.REGISTRY;

// ---- a fixture as files: a GLB (a mesh a part), an OBJ, an OBJ in a zip
function meshesOf(g, map = (p) => p) {
  return g.mesh.parts.map((p) => {
    const T = g.mesh.indices.subarray(3 * p.first, 3 * (p.first + p.count));
    const ids = [...new Set(T)], at = new Map(ids.map((v, i) => [v, i]));
    const pos = new Float32Array(3 * ids.length);
    ids.forEach((v, i) => pos.set(map([g.mesh.positions[3 * v], g.mesh.positions[3 * v + 1], g.mesh.positions[3 * v + 2]]), 3 * i));
    const tri = Uint32Array.from(T, (v) => at.get(v));
    return { name: p.name, material: p.material, positions: pos, normals: vertexNormals(pos, tri), indices: tri, color: [0.3, 0.4, 0.7] };
  });
}
function glbOf(g, map) {
  const f = `${TMP}/${g.name}-${Math.random().toString(36).slice(2)}.glb`;
  writeGlb(f, meshesOf(g, map));
  return new Uint8Array(readFileSync(f));
}
function objOf(g, map = (p) => p) {
  const L = ['# a Phase H fixture'];
  for (let v = 0; v < g.mesh.positions.length / 3; v++) L.push(`v ${map([g.mesh.positions[3 * v], g.mesh.positions[3 * v + 1], g.mesh.positions[3 * v + 2]]).map((x) => x.toPrecision(9)).join(' ')}`);
  for (const p of g.mesh.parts) {
    L.push(`o ${p.name}`, `usemtl ${p.material}`);
    for (let t = p.first; t < p.first + p.count; t++) L.push(`f ${g.mesh.indices[3 * t] + 1} ${g.mesh.indices[3 * t + 1] + 1} ${g.mesh.indices[3 * t + 2] + 1}`);
  }
  return new TextEncoder().encode(`${L.join('\n')}\n`);
}
const optsOf = (g, band, extra = {}) => ({ category: g.category, bands: [band], template: g.fitTemplate, id: `test/${g.name}`, name: g.name, licence: 'CC0-1.0', author: 'adam', source: 'procedural (tools/human/wardrobe/test_garments.mjs)', align: 'auto', ...extra });
/** the vertices sorted, flat (a set to compare files whose vertex order differs) */
const sorted = (pos) => { const v = []; for (let i = 0; i < pos.length; i += 3) v.push([pos[i], pos[i + 1], pos[i + 2]]); v.sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]); return v; };
const setDiff = (a, b) => { if (a.length !== b.length) return Infinity; let m = 0; for (let i = 0; i < a.length; i++) for (let k = 0; k < 3; k++) m = Math.max(m, Math.abs(a[i][k] - b[i][k])); return m; };
const dists = (a, b) => { const d = []; for (let v = 0; v < a.length / 3; v++) d.push(Math.hypot(a[3 * v] - b[3 * v], a[3 * v + 1] - b[3 * v + 1], a[3 * v + 2] - b[3 * v + 2])); return d; };
const yawAbout = (deg, c) => (p) => { const a = (deg * Math.PI) / 180, x = p[0] - c[0], z = p[2] - c[2]; return [c[0] + Math.cos(a) * x + Math.sin(a) * z, p[1], c[2] - Math.sin(a) * x + Math.cos(a) * z]; };
const centreOf = (pos) => { const c = [0, 0, 0]; for (let i = 0; i < pos.length; i++) c[i % 3] += pos[i] / (pos.length / 3); return c; };

const G = Object.fromEntries(BANDS.map((b) => [b, Object.fromEntries(testGarments(refs[b], b).map((g) => [g.name, g]))]));
const FIXTURES = ['vest', 'tee', 'three-quarter', 'shirt', 'shorts', 'trousers', 'cap', 'glasses', 'shoes'];
const pics = [];

// ================= H1 read =================
{
  const tee = G.adult.tee;
  const ctx = context('adult');
  const glb = glbOf(tee), obj = objOf(tee), zip = zipSync({ 'tee/tee.obj': obj });
  const read = { glb: RD.readModel('tee.glb', glb), obj: RD.readModel('tee.obj', obj), zip: RD.readModel('tee.zip', zip) };
  const prep = Object.fromEntries(Object.entries(read).map(([k, r]) => [k, P.prepare(r.model, optsOf(tee, 'adult'), ctx)]));
  const S = Object.fromEntries(Object.entries(prep).map(([k, p]) => [k, sorted(p.cloth.pos)]));
  const counts = Object.fromEntries(Object.entries(prep).map(([k, p]) => [k, [p.cloth.pos.length / 3, p.cloth.tri.length / 3]]));
  const d = Math.max(setDiff(S.glb, S.obj), setDiff(S.glb, S.zip));
  results.h1.readers = { counts, maxDiff: d, member: read.zip.member };
  check('H1: GLB, OBJ and an OBJ in a zip read and welded alike', d <= 1e-6 && counts.glb.join() === counts.obj.join() && counts.glb.join() === counts.zip.join(), `${counts.glb[0]} vertices, ${counts.glb[1]} triangles each; ${d.toExponential(1)} m apart at most (the zip's member ${read.zip.member})`);
  const refusals = {
    'a member ../': throws(() => RD.readModel('bad.zip', zipSync({ '../tee.obj': obj })), /points outside/),
    'an absolute member': throws(() => RD.readModel('bad.zip', zipSync({ '/tmp/tee.obj': obj })), /points outside/),
    'a backslash member': throws(() => RD.readModel('bad.zip', zipSync({ 'a\\..\\tee.obj': obj })), /points outside/),
    'over the size cap': throws(() => RD.readZip(zip, { maxBytes: 1000 }), /MB unpacked/),
    'an FBX': throws(() => RD.readModel('tee.fbx', new Uint8Array(64)), /FBX/),
    'an FBX in a zip': throws(() => RD.readModel('tee.zip', zipSync({ 'tee.fbx': new Uint8Array(64) })), /FBX/),
    'an OBJ index past its vertices': throws(() => RD.readModel('bad.obj', new TextEncoder().encode('v 0 0 0\nv 1 0 0\nf 1 2 9\n')), /of 2/),
  };
  results.h1.refused = refusals;
  const zipOk = ['a member ../', 'an absolute member', 'a backslash member', 'over the size cap'].every((k) => refusals[k] && !refusals[k].startsWith('wrong'));
  const fbxOk = ['an FBX', 'an FBX in a zip'].every((k) => refusals[k] && !refusals[k].startsWith('wrong'));
  check('H1: zip members pointing out of the archive, and an archive over its cap, refused', zipOk, Object.entries(refusals).slice(0, 4).map(([k, v]) => `${k}: ${v ? 'refused' : 'READ'}`).join('; '));
  check('H1: FBX refused with what to do (W13), alone and in a zip; a bad OBJ index an error', fbxOk && refusals['an OBJ index past its vertices'] && !refusals['an OBJ index past its vertices'].startsWith('wrong'), refusals['an FBX']);
  // units: the OBJ in centimetres and in inches
  const units = {};
  for (const [name, k] of [['cm', 0.01], ['in', 0.0254], ['mm', 0.001]]) {
    const p = P.prepare(RD.readModel('tee.obj', objOf(tee, (q) => q.map((x) => x / k))).model, optsOf(tee, 'adult'), ctx);
    units[name] = { found: p.report.frame.unitName, unit: p.report.frame.unit, maxDiffMm: mm(setDiff(sorted(p.cloth.pos), S.obj)) };
  }
  results.h1.units = units;
  check('H1: units found (the tee in cm, inches and mm)', Object.entries(units).every(([n, u]) => u.found === n && u.maxDiffMm <= 0.01), Object.entries(units).map(([n, u]) => `${n}: found ${u.found}, ${u.maxDiffMm} mm off`).join('; '));
  // axes: the GLB written Z up (glTF's own frame is Y up) and turned back
  const zup = (q) => [q[0], -q[2], q[1]];
  const rz = RD.readModel('tee-zup.glb', glbOf(tee, zup));
  const pz = P.prepare(rz.model, optsOf(tee, 'adult'), ctx);
  const az = P.align(rz.model, pz.cloth, tee.category, optsOf(tee, 'adult'), ctx, pz.report);
  const pg = P.prepare(read.glb.model, optsOf(tee, 'adult'), ctx);
  const dz = dists(az.pos, pg.cloth.pos);
  results.h1.axes = { chosen: pz.report.frame.chosen, warned: pz.report.issues.some((i) => /frame isn't glTF's/.test(i.message)), medianMm: mm(median(dz)), p90Mm: mm(pct(dz, 0.9)), align: pz.report.align?.note };
  check('H1: axes found (the tee written Z up: turned back and warned, as glTF is Y up)', pz.report.frame.up === '+z' && results.h1.axes.warned && median(dz) <= 0.003, `${pz.report.frame.chosen}; then within ${results.h1.axes.medianMm} mm of the file as made (the median; p90 ${results.h1.axes.p90Mm})`);
  // a MakeHuman asset: placed on the reference by its .mhclo (MakeHuman's own binding to hm08, our base), with nothing
  // for the alignment to do and nothing inside the body
  const mhDir = here('.cache/sources/makehuman-clothes-cc0/x/shirts01/clothes/toigo_basic_tucked_t-shirt');
  if (existsSync(mhDir)) {
    const objFile = readdirSync(mhDir).find((f) => f.endsWith('.obj') && !f.startsWith('._')), mhclo = readdirSync(mhDir).find((f) => f.endsWith('.mhclo') && !f.startsWith('._'));
    const m = RD.readModel(objFile, new Uint8Array(readFileSync(`${mhDir}/${objFile}`))).model;
    const imp = P.importGarment(m, { category: 'top.shortSleeve', bands: ['adult'], template: 'regular', id: 'test/mh-tee', name: 'mh tee', licence: 'CC0-1.0', author: 'toigo', source: 'makehuman', align: 'auto', frame: 'makehuman', mhclo: readFileSync(`${mhDir}/${mhclo}`, 'utf8') }, context('adult'));
    const al = imp.report.align, pf = imp.report.prefit;
    results.h1.mhclo = { garment: basename(mhDir), chosen: imp.report.frame.chosen, alignNeeded: al?.needed, moveMm: al?.moveMm, yawDeg: al?.yawDeg, penetration: pf?.penetration, deepestMm: pf?.deepestMm };
    // (MakeHuman's clothes sit tight: some cloth starts inside, which the fit's push-out clears; the QA's rest gate is
    // after it, H5's import of the same tee below)
    check('H1: a MakeHuman garment placed on the reference by its .mhclo, exactly (nothing left for the alignment)', /\.mhclo/.test(imp.report.frame.chosen) && !al?.needed, `${basename(mhDir)}: ${imp.report.frame.chosen}; the alignment ${al?.needed ? `proposes ${al.moveMm.join(', ')} mm` : 'proposes nothing'}; ${f1((pf?.penetration ?? NaN) * 100, 2)} % of it inside before the fit's push-out`);
    imp.editor?.free?.();
  } else check('H1: a MakeHuman garment placed on the reference by its .mhclo, exactly', false, `${mhDir} missing (node tools/human/sources.mjs)`);
}

// ================= H2 align =================
{
  const tee = G.adult.tee;
  const ctx = context('adult');
  const asMade = P.prepare(RD.readModel('tee.glb', glbOf(tee)).model, optsOf(tee, 'adult'), ctx).cloth.pos;
  const c = centreOf(tee.mesh.positions);
  const move = (q) => { const r = yawAbout(20, c)(q); return [r[0] + 0.05, r[1] + 0.03, r[2] - 0.04]; };
  const rm = RD.readModel('tee-moved.glb', glbOf(tee, move));
  const p = P.prepare(rm.model, optsOf(tee, 'adult'), ctx);
  const a = P.align(rm.model, p.cloth, tee.category, optsOf(tee, 'adult'), ctx, p.report);
  const d = dists(a.pos, asMade);
  results.h2.moved = { given: { yawDeg: 20, moveMm: [50, 30, -40] }, found: { yawDeg: f1(p.report.align.yawDeg), moveMm: p.report.align.moveMm, dropMm: p.report.align.dropMm }, overlapBefore: p.report.align.overlapBefore, overlapAfter: p.report.align.overlapAfter, medianMm: mm(median(d)), p90Mm: mm(pct(d, 0.9)), note: p.report.align.note };
  check('H2: the tee turned 20° and moved 7 cm recovered (the ICP and the drop)', median(d) <= 0.004 && pct(d, 0.9) <= 0.008, `turned ${results.h2.moved.found.yawDeg}°, the drop ${results.h2.moved.found.dropMm?.toFixed?.(1) ?? '—'} mm; within ${results.h2.moved.medianMm} mm of the tee as made (the median; p90 ${results.h2.moved.p90Mm})`);
  const stop = throws(() => P.importGarment(rm.model, optsOf(tee, 'adult', { align: 'check' }), ctx), /needs aligning/);
  results.h2.check = stop;
  check('H2: `--align check` stops on it with the proposal (its confirmation)', stop && !stop.startsWith('wrong'), stop?.slice(0, 160));
  // made on raised arms: the reference's arms posed up 35°, the tee fitted there, then imported
  // (the upper arms turned 90°: a short sleeve, held at the shoulder too, turns about half as much)
  const SIDE = [0, 0, 1], RAISE = 90;
  const X = new js.WardrobeGarment(tee.mesh.positions, tee.mesh.indices, tee.mesh.vertexGroup ?? new Uint8Array(tee.mesh.positions.length / 3), new Uint8Array(0), new Uint32Array(0), tee.category, tee.fitTemplate);
  let raised;
  try {
    ctx.W.set(ctx.ref.pos);
    X.bind(ctx.W, false);
    const m = js.wardrobe_street_pose(ctx.H, JSON.stringify([['upperArmL', SIDE, RAISE], ['upperArmR', SIDE, RAISE]]));
    ctx.H.pose(m, 2);
    ctx.W.set(js.wardrobe_body_pose(ctx.H, m, 2));
    raised = X.fit(ctx.W, true);
  } finally { X.free(); ctx.W.set(ctx.ref.pos); }
  // the raised positions written as the tee's GLB is
  const raisedMeshes = meshesOf({ ...tee, mesh: { ...tee.mesh, positions: raised } });
  const fr = `${TMP}/tee-raised.glb`;
  writeGlb(fr, raisedMeshes);
  const rmod = RD.readModel('tee-raised.glb', new Uint8Array(readFileSync(fr))).model;
  const pr = P.prepare(rmod, optsOf(tee, 'adult'), ctx);
  const ar = P.align(rmod, pr.cloth, tee.category, optsOf(tee, 'adult'), ctx, pr.report);
  const dr = dists(ar.pos, asMade), d0 = dists(pr.cloth.pos, asMade);
  results.h2.raised = { raisedDeg: RAISE, armsDeg: f1(pr.report.align.armsDeg ?? 0), note: pr.report.align.note, beforeMedianMm: mm(median(d0)), beforeP90Mm: mm(pct(d0, 0.9)), medianMm: mm(median(dr)), p90Mm: mm(pct(dr, 0.9)) };
  check('H2: a tee made on raised arms found by its sleeves, bound on the reference posed so and fitted back', Math.abs(pr.report.align.armsDeg ?? 0) > 20 && pct(dr, 0.9) < 0.5 * pct(d0, 0.9), `the sleeves ${results.h2.raised.armsDeg}° off the arms; the p90 distance to the tee as made ${results.h2.raised.beforeP90Mm} mm before, ${results.h2.raised.p90Mm} mm after (median ${results.h2.raised.medianMm})`);
  // pictures: the moved tee before and after, the raised tee before and after
  const ref = body(ctx.ref.pos);
  const fr2 = { cx: 0, cy: 1.2, h: 0.95 };
  const blue = [90, 110, 190], red = [190, 90, 80];
  const T = p.cloth.tri;
  pics.push([
    { img: render([bodyMesh(ref), { pos: p.cloth.pos, tri: T, color: red }], { w: 220, h: 260, frame: fr2 }), label: 'moved, as given' },
    { img: render([bodyMesh(ref), { pos: a.pos, tri: T, color: blue }], { w: 220, h: 260, frame: fr2 }), label: 'aligned' },
    { img: render([bodyMesh(ref), { pos: pr.cloth.pos, tri: pr.cloth.tri, color: red }], { w: 220, h: 260, frame: fr2 }), label: 'made on raised arms' },
    { img: render([bodyMesh(ref), { pos: ar.pos, tri: pr.cloth.tri, color: blue }], { w: 220, h: 260, frame: fr2 }), label: 'fitted back to the rest' },
  ]);
}

// ================= H3–H5, H7: every band's fixtures imported =================
const PHASE_D = JSON.parse(readFileSync(`${OUT_DOCS}/phase-d/check.json`, 'utf8'));
const imported = {}; // band → name → { imp, progress }
let importMs = 0, importN = 0;
for (const band of BANDS) {
  imported[band] = {};
  for (const name of FIXTURES) {
    const g = G[band][name];
    const events = [];
    const ctx = context(band, (e) => events.push(e));
    const model = RD.readModel(`${name}.glb`, glbOf(g)).model;
    const t = performance.now();
    let imp, error;
    try { imp = P.importGarment(model, optsOf(g, band), ctx); } catch (e) { error = e.message; }
    importMs += performance.now() - t; importN++;
    imported[band][name] = { imp, events, error, ms: performance.now() - t };
    const row = { band, garment: name, category: g.category, error, ms: f1(performance.now() - t) };
    if (imp) {
      const d = imp.detect;
      const want = g.openings.map((o) => truthName(g.category, o.name)).sort();
      const got = d.openings.map((o) => o.name).sort();
      // the cloth's vertex of each fixture vertex: the file's (a GLB a part, each part's vertices in the order its
      // triangles first use them) through the weld; the shoes' by position (their alignment rebuilds the mesh, as made)
      const clothOf = new Map();
      if (name === 'shoes') {
        const key = (x, y, z) => `${Math.round(x * 1e5)},${Math.round(y * 1e5)},${Math.round(z * 1e5)}`;
        const at = new Map();
        for (let v = 0; v < imp.cloth.pos.length / 3; v++) at.set(key(imp.cloth.pos[3 * v], imp.cloth.pos[3 * v + 1], imp.cloth.pos[3 * v + 2]), v);
        for (let v = 0; v < g.mesh.positions.length / 3; v++) clothOf.set(v, at.get(key(g.mesh.positions[3 * v], g.mesh.positions[3 * v + 1], g.mesh.positions[3 * v + 2])));
      } else {
        const wm = P.weld(model.pos, model.tri).map;
        let base = 0;
        for (const p of g.mesh.parts) {
          const ids = [...new Set(g.mesh.indices.subarray(3 * p.first, 3 * (p.first + p.count)))];
          ids.forEach((v, i) => { if (!clothOf.has(v)) clothOf.set(v, wm[base + i]); });
          base += ids.length;
        }
      }
      const fixtureGroupOf = (rid) => { const o = []; for (let v = 0; v < g.mesh.positions.length / 3; v++) if (g.mesh.vertexGroup?.[v] === rid) o.push(clothOf.get(v)); return o; };
      // each fixture rigid group inside one of the importer's (a heel block is its sole's)
      // (eyewear's parts are the detect's own: the landmark solver moves them, the cloth's groups stay 0)
      const groupOf = (v) => (v === undefined || v < 0 ? -1 : d.eyewearParts ? d.eyewearParts[v] + 1 : imp.cloth.group[v]);
      const rigidFound = g.rigidGroups.map((r) => { const vs = fixtureGroupOf(r.id); const gs = new Set(vs.map(groupOf)); return { name: r.name, vertices: vs.length, in: [...gs].map((x) => d.rigid.find((q) => q.id === x)?.name ?? (x === 0 ? 'cloth' : '?')) }; });
      Object.assign(row, {
        openings: got, openingsWanted: want, openingsRight: want.join() === got.join(),
        rigid: d.rigid.map((r) => r.name), rigidFound, rigidRight: rigidFound.every((r) => r.in.length === 1 && r.in[0] !== 'cloth' && r.in[0] !== '?'),
        suggested: d.suggested.slice(0, 3).map((s) => `${s.category} ${(s.share * 100).toFixed(0)} %`), suggestedRight: d.suggested[0]?.category === g.category,
        sides: d.sides, heel: d.heel, eyewear: d.eyewear ? { ...d.eyewear } : undefined, unmatchedLoops: d.unmatchedLoops, frame: imp.report.frame.chosen, align: imp.report.align?.note,
      });
      if (name === 'shoes') row.heelMadeMm = mm(g.heel.heelHeight);
      if (d.eyewear) {
        const v = (i) => [imp.cloth.pos[3 * i], imp.cloth.pos[3 * i + 1], imp.cloth.pos[3 * i + 2]];
        const e = d.eyewear;
        row.hingesRight = v(e.hingeL)[0] > 0 && v(e.hingeR)[0] < 0 && v(e.hingeL)[2] > v(e.templeTipL)[2] + 0.05 && v(e.hingeR)[2] > v(e.templeTipR)[2] + 0.05 && Math.abs(v(e.bridgeAnchor)[0]) < 0.01;
      }
      // H4–H5: the levels against their targets (the progress notes give each cut's), the editor's vertices
      const editorSet = new Set(imp.levels[0].cloth);
      const lr = imp.report.levels;
      const lv = imp.levels.map((l, i) => ({ level: l.level, triangles: l.triangleCount, vertices: l.vertexCount, target: lr[i].target, refused: lr[i].refused, within: l.triangleCount <= lr[i].target, held: l.triangleCount > lr[i].target && i > 0 && lr[i].refused > 0, subset: [...l.cloth].every((v) => editorSet.has(v)) }));
      results.levels.push({ band, garment: name, levels: lv });
      // the progress: prepare, align, detect, settle, then the compute's steps counted up to their end
      const stages = [...new Set(events.map((e) => e.stage))];
      const counted = events.filter((e) => !['prepare', 'align', 'detect', 'settle'].includes(e.stage));
      row.progressRight = stages.slice(0, 4).join() === 'prepare,align,detect,settle' && counted.every((e, i) => i === 0 || e.done >= counted[i - 1].done) && counted.length > 0 && counted.at(-1).done <= counted.at(-1).of;
      row.stages = stages;
      // H7: both readers, byte for byte
      row.roundTrip = roundTrip(imp);
    }
    results.h3.push(row);
    if (imp && band !== 'adult') { imp.editor?.free?.(); imported[band][name].imp = { detect: imp.detect, report: imp.report, manifest: imp.manifest }; }
  }
}
results.timing.fixtureImportMsAvg = f1(importMs / importN);
{
  const rows = results.h3;
  const ok = rows.filter((r) => !r.error);
  check('H3–H8: every band\'s nine fixtures import', ok.length === rows.length, `${ok.length} of ${rows.length}; ${results.timing.fixtureImportMsAvg} ms each on average${rows.filter((r) => r.error).map((r) => `; ${r.band} ${r.garment}: ${r.error.slice(0, 120)}`).join('')}`);
  const op = ok.filter((r) => r.openingsRight);
  check('H3: every opening found and named as the fixture names it', op.length === ok.length, `${op.length} of ${ok.length} garments${ok.filter((r) => !r.openingsRight).map((r) => `; ${r.band} ${r.garment}: ${r.openings.join(',')} for ${r.openingsWanted.join(',')}`).join('')}`);
  const rg = ok.filter((r) => r.rigidRight);
  const nRigid = ok.reduce((s, r) => s + r.rigidFound.length, 0);
  check('H3: every rigid part found as one group (the buttons, the brim, the glasses\' three, the soles with their heels)', rg.length === ok.length, `${nRigid} fixture groups in ${ok.length} garments${ok.filter((r) => !r.rigidRight).map((r) => `; ${r.band} ${r.garment}: ${r.rigidFound.filter((x) => x.in.length !== 1 || ['cloth', '?'].includes(x.in[0])).map((x) => `${x.name} in ${x.in.join('+')}`).join(', ')}`).join('')}`);
  const sg = ok.filter((r) => r.suggestedRight);
  check('H3: the category suggested (first) is the fixture\'s', sg.length === ok.length, `${sg.length} of ${ok.length}${ok.filter((r) => !r.suggestedRight).map((r) => `; ${r.band} ${r.garment} (${r.category}): ${r.suggested.join(', ')}`).join('')}`);
  const bt = ok.filter((r) => r.sides);
  const sidesOk = bt.every((r) => r.sides.left > 0 && r.sides.right > 0 && Math.abs(r.sides.left - r.sides.right) <= 0.05 * (r.sides.left + r.sides.right));
  check('H3: the bottoms sided, left and right alike', bt.length === 8 && sidesOk, bt.map((r) => `${r.band} ${r.garment} ${r.sides.left}/${r.sides.right}/${r.sides.middle}`).join('; '));
  const sh = ok.filter((r) => r.garment === 'shoes');
  const heelOk = sh.every((r) => r.heel && Math.abs(r.heel.heelHeight * 1000 - r.heelMadeMm) <= 2);
  check('H3: the shoes\' heel measured as made (their 4 cm heel, within 2 mm)', sh.length === 4 && heelOk, sh.map((r) => `${r.band} ${mm(r.heel?.heelHeight ?? NaN)} mm for ${r.heelMadeMm} (ball ${mm(r.heel?.ballSoleThickness ?? NaN)})`).join('; '));
  const gl = ok.filter((r) => r.garment === 'glasses');
  check('H3: the glasses\' hinges and temple tips found (each side, the hinges in front, the bridge centred)', gl.length === 4 && gl.every((r) => r.hingesRight), gl.map((r) => `${r.band} ${r.hingesRight ? 'right' : 'WRONG'}`).join('; '));
  const lv = results.levels;
  const all = lv.flatMap((x) => x.levels.map((l) => ({ ...l, g: `${x.band} ${x.garment}` })));
  const within = all.filter((l) => l.within), held = all.filter((l) => l.held), subset = all.every((l) => l.subset);
  const worst = held.map((l) => ({ ...l, r: l.triangles - l.target })).sort((p, q) => q.r - p.r)[0];
  check('H4–H5: every level within its target (the editor\'s budget, close 0.6 of it, the street\'s what it hides), or held above it by the cut\'s rules', within.length + held.length === all.length && all.filter((l) => l.level === 'editor').every((l) => l.within), `${within.length} of ${all.length} within; ${held.length} held above, every collapse left refused (an opening's 8 edges, a piece's 8 triangles, a seam), the most ${worst?.triangles} for ${worst?.target} (${worst?.g} ${worst?.level})`);
  check('H5: every level\'s vertices the editor level\'s', subset, `${lv.length * 4} levels`);
  const pr = ok.filter((r) => r.progressRight);
  check('H4: the progress events in order (prepare, align, detect, settle, the compute\'s steps counted up)', pr.length === ok.length, `${pr.length} of ${ok.length}; the stages: ${ok[0]?.stages.join(', ')}`);
  const rt = ok.filter((r) => r.roundTrip && !r.roundTrip.length);
  check('H7: every level read back byte for byte by both readers (lod.ts and format.rs), the manifest by both', rt.length === ok.length, `${rt.length} of ${ok.length} garments, ${rt.length * 5} levels${ok.filter((r) => r.roundTrip?.length).map((r) => `; ${r.band} ${r.garment}: ${r.roundTrip.join(' / ').slice(0, 160)}`).join('')}`);
}

// ---- H5: a textured garment's UVs at every level (the MakeHuman tee: UVs and a seam)
{
  const mhDir = here('.cache/sources/makehuman-clothes-cc0/x/shirts01/clothes/toigo_basic_tucked_t-shirt');
  if (existsSync(mhDir)) {
    const file = `${mhDir}/${readdirSync(mhDir).find((f) => f.endsWith('.obj') && !f.startsWith('._'))}`;
    const r = importFile(file, { category: 'top.shortSleeve', bands: ['adult'], template: 'regular', id: 'test/mh-tee', name: 'mh tee', licence: 'CC0-1.0', author: 'toigo (MakeHuman community)', source: 'makehuman-clothes', align: 'auto', force: true }, { root: `${TMP}/pack`, pictures: `${OUT}/qa-mh-tee` });
    const lods = r.imported.levels.map((l) => F.readLod(l.bytes.buffer.slice(l.bytes.byteOffset, l.bytes.byteOffset + l.bytes.byteLength)));
    // a render vertex's cloth vertex: the level's own (split) into its list of the editor's (cloth)
    const uvsAt = (lod, lv) => { const m = new Map(); for (let i = 0; i < lod.vertices; i++) { const c = lv.cloth[lv.split[i]], k = `${lod.uvs[2 * i].toFixed(5)},${lod.uvs[2 * i + 1].toFixed(5)}`; if (!m.has(c)) m.set(c, new Set()); m.get(c).add(k); } return m; };
    const ed = uvsAt(lods[0], r.imported.levels[0]);
    let bad = 0, all = 0;
    lods.forEach((lod, li) => { if (!li) return; const m = uvsAt(lod, r.imported.levels[li]); for (const [c, ks] of m) for (const k of ks) { all++; if (!ed.get(c)?.has(k)) bad++; } });
    results.h5uv = { garment: 'mh tee', uvs: r.imported.cloth.uv !== null, renderVertices: lods.map((l) => l.vertices), checked: all, notTheEditors: bad, status: r.report.status };
    check('H5: a textured garment\'s UVs kept at every level (each level\'s UV at a vertex one the editor level has there)', r.imported.cloth.uv && all > 0 && bad === 0, `the MakeHuman tee: ${all} render vertices over 4 levels (${lods.map((l) => l.vertices).join('/')} a level), ${bad} not the editor's`);
    results.qa.push({ garment: 'mh tee (MakeHuman, textured)', status: r.report.status, issues: r.report.issues.map((i) => `${i.level}: ${i.message}`) });
    r.imported.editor?.free?.();
  } else check('H5: a textured garment\'s UVs kept at every level', false, `${mhDir} missing`);
}

// ================= H6 QA: the adult fixtures =================
/** a QA error Phase D left open (the same garment and pose past 2 % there) or footwear's strain left open since
 *  Phase C (ADR-0023): none of the importer's making */
const dOpen = new Set(PHASE_D.rom.filter((r) => r.band === 'adult' && r.level === 'editor' && r.penetration > 0.02).map((r) => `${r.garment}|${r.pose}`));
const known = (garment, message) => {
  const m = /penetration over the poses: [\d.]+ % on .*, (.+) \(/.exec(message);
  if (m) { const pose = m[1]; return [...dOpen].some((k) => { const [g, p] = k.split('|'); return g === garment && p.startsWith(pose); }) ? 'Phase D\'s open bend' : null; }
  if (garment === 'shoes' && /strain: |penetration at rest/.test(message)) return 'footwear\'s open strain (Phase C, ADR-0023)';
  return null;
};
{
  for (const name of FIXTURES) {
    const x = imported.adult[name];
    if (!x.imp) continue;
    const t = performance.now();
    const rep = qa(x.imp, { band: 'adult', pictures: name === 'tee' ? `${OUT}/qa-tee` : undefined });
    const errors = rep.issues.filter((i) => i.level === 'error').map((i) => ({ message: i.message, known: known(name, i.message) }));
    results.qa.push({ garment: name, status: rep.status, ms: f1(performance.now() - t), errors, warnings: rep.issues.filter((i) => i.level === 'warn').map((i) => i.message) });
    x.qa = rep;
  }
  const rows = results.qa.filter((r) => FIXTURES.includes(r.garment));
  const strict = rows.filter((r) => r.status !== 'fail');
  check('H6: every adult fixture passes or warns on the QA', strict.length === rows.length, `${strict.length} of ${rows.length}: ${rows.map((r) => `${r.garment} ${r.status}`).join(', ')}`);
  const unexplained = rows.flatMap((r) => r.errors.filter((e) => !e.known).map((e) => `${r.garment}: ${e.message}`));
  check('H6: every fixture\'s QA failure one an earlier phase left open (Phase D\'s deepest bends, footwear\'s strain), none the importer\'s', unexplained.length === 0, unexplained.length ? unexplained.join('; ').slice(0, 400) : rows.flatMap((r) => r.errors.map((e) => `${r.garment}: ${e.message.replace(/ \(≤.*\)/, '')} (${e.known})`)).join('; '));
  const files = ['report.json', 'report.txt', 'qa.png'].filter((f) => existsSync(`${OUT}/qa-tee/${f}`));
  check('H6: the report written: JSON, readable text and the pictures', files.length === 3, `docs/adam/wardrobe/phase-h/qa-tee/: ${files.join(', ')}`);
}

// ================= H7 the package and the licence gate =================
{
  const x = imported.adult.tee;
  const root = `${TMP}/pack`;
  const p1 = pack(x.imp, x.qa, { root, attribution: false });
  const back = JSON.parse(readFileSync(`${p1.dir}/garment.json`, 'utf8'));
  const issues = F.validateManifest(back);
  const lodsSame = back.lods.every((l, i) => { const b = new Uint8Array(readFileSync(`${p1.dir}/${l.file}`)); return b.byteLength === x.imp.levels[i].bytes.byteLength && b.every((v, k) => v === x.imp.levels[i].bytes[k]); });
  results.h7.packed = { dir: p1.dir.replace(TMP, '<tmp>'), files: p1.files, manifestIssues: issues };
  check('H7: the tee packed: garment.json (valid as written) and a .hgld a level, the bytes as computed', issues.length === 0 && lodsSame && p1.files.length === 6, p1.files.join(', '));
  const noLicence = structuredClone(x.imp.manifest);
  noLicence.license.licence = '';
  const gate = throws(() => pack({ ...x.imp, manifest: noLicence }, x.qa, { root, attribution: false }), /no licence/);
  const failQa = { ...x.qa, status: 'fail', issues: [{ level: 'error', message: 'a made-up failure' }] };
  const refused = throws(() => pack(x.imp, failQa, { root, attribution: false }), /the QA failed/);
  const forced = pack(x.imp, failQa, { root: `${TMP}/forced`, force: true, attribution: false });
  results.h7.gate = { noLicence: gate, failedQa: refused, forcedWithReport: existsSync(`${forced.dir}/qa-report.json`) };
  check('H7: the licence gate refuses a garment without one; a failed QA refused unless forced (then its report beside it)', gate && !gate.startsWith('wrong') && refused && !refused.startsWith('wrong') && results.h7.gate.forcedWithReport, `${gate}; ${refused?.slice(0, 80)}`);
  // ATTRIBUTION.md: the line, once a garment (a copy: the repo's own is left alone)
  const real = here('ATTRIBUTION.md');
  const before = existsSync(real) ? readFileSync(real, 'utf8') : '';
  const copy = `${TMP}/ATTRIBUTION.md`;
  if (existsSync(real)) copyFileSync(real, copy);
  attribute(x.imp.manifest, copy);
  attribute(x.imp.manifest, copy);
  const txt = readFileSync(copy, 'utf8');
  const rows = txt.split('\n').filter((l) => l.startsWith(`| \`${x.imp.manifest.id}\` `));
  const after = existsSync(real) ? readFileSync(real, 'utf8') : '';
  results.h7.attribution = { rows: rows.length, heading: txt.includes('## Garments'), repoUntouched: before === after, row: rows[0] };
  check('H7: ATTRIBUTION.md\'s line written under its heading, once however often (to a copy)', rows.length === 1 && results.h7.attribution.heading && before === after, rows[0]);
}

// ================= H8 the artist garments =================
// (the samples: samples.mjs, with their licences)
if (process.env.SAMPLES !== '0') {
  for (const s of SAMPLES) {
    const file = sampleFile(s);
    const row = { name: s.name, from: s.from, category: s.category };
    if (!file || !existsSync(file)) { results.samples.push({ ...row, status: 'missing', file }); console.log(`     ${s.name}: missing`); continue; }
    const t = performance.now();
    try {
      const r = importFile(file, { category: s.category, bands: ['adult'], template: s.template, id: `test/${s.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`, name: s.name, licence: 'test', author: 'test', source: 'test', align: 'auto', pick: s.pick, force: true }, { root: `${TMP}/samples` });
      const lv = r.report.levels ?? [];
      Object.assign(row, { status: r.report.status, file: r.report.import.file, frame: r.report.import.frame.chosen, align: r.report.import.align?.note, openings: r.imported.detect.openings.map((o) => o.name), rigid: r.imported.detect.rigid.map((g) => g.name), levels: lv.map((l) => l.triangles), roundTrip: 'byte-equal (packed)', errors: r.report.issues.filter((i) => i.level === 'error').map((i) => i.message), warnings: r.report.issues.filter((i) => i.level === 'warn').map((i) => i.message), importMs: f1(r.report.import.ms.total ?? 0), ms: f1(performance.now() - t) });
      r.imported.editor?.free?.();
    } catch (e) { Object.assign(row, { status: 'refused', error: e.message.slice(0, 400), ms: f1(performance.now() - t) }); }
    results.samples.push(row);
    console.log(`     ${s.name}: ${row.status}${row.error ? ` (${row.error.slice(0, 120)})` : row.errors?.length ? ` (${row.errors.map((x) => x.replace(/ \(≤.*\)/, '')).join('; ').slice(0, 160)})` : ''}`);
  }
  const ran = results.samples.filter((r) => r.status !== 'missing');
  const through = ran.filter((r) => r.status !== 'refused');
  const passed = ran.filter((r) => r.status === 'pass' || r.status === 'warn');
  check('H8: every artist garment imports and packs (both readers byte for byte)', through.length === ran.length && ran.length > 0, `${through.length} of ${ran.length}${ran.filter((r) => r.status === 'refused').map((r) => `; ${r.name}: ${r.error.slice(0, 140)}`).join('')}${results.samples.length > ran.length ? `; ${results.samples.length - ran.length} missing` : ''}`);
  check('H8: every artist garment passes the QA', passed.length === ran.length, `${passed.length} of ${ran.length}: ${passed.map((r) => r.name).join(', ')}`);
}
{
  const fx = results.h3.filter((r) => !r.error && r.roundTrip && !r.roundTrip.length).length;
  const q = results.qa.filter((r) => FIXTURES.includes(r.garment));
  check('H8: every fixture imports, is QA\'d and round-trips', fx === results.h3.length && q.length === FIXTURES.length, `${fx} of ${results.h3.length} imported and round-tripped; the adult nine QA'd: ${q.filter((r) => r.status !== 'fail').length} pass or warn`);
}

// ================= the time: 20k vertices within 10 s (§13.1) =================
{
  // the adult shirt with every triangle split in four: about 19k vertices
  const g = G.adult.shirt;
  const P0 = Array.from(g.mesh.positions), T0 = g.mesh.indices, mid = new Map(), T1 = [];
  const midOf = (a, b) => { const k = a < b ? `${a},${b}` : `${b},${a}`; if (!mid.has(k)) { mid.set(k, P0.length / 3); P0.push((P0[3 * a] + P0[3 * b]) / 2, (P0[3 * a + 1] + P0[3 * b + 1]) / 2, (P0[3 * a + 2] + P0[3 * b + 2]) / 2); } return mid.get(k); };
  const parts = [];
  for (const p of g.mesh.parts) {
    const first = T1.length / 3;
    for (let t = p.first; t < p.first + p.count; t++) {
      const [a, b, c] = [T0[3 * t], T0[3 * t + 1], T0[3 * t + 2]], ab = midOf(a, b), bc = midOf(b, c), ca = midOf(c, a);
      T1.push(a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca);
    }
    parts.push({ ...p, first, count: T1.length / 3 - first });
  }
  const big = { ...g, mesh: { ...g.mesh, positions: Float32Array.from(P0), indices: Uint32Array.from(T1), parts } };
  const ctx = context('adult');
  const model = RD.readModel('shirt-x4.glb', glbOf(big)).model;
  const t = performance.now();
  const imp = P.importGarment(model, optsOf(big, 'adult'), ctx);
  const ms = performance.now() - t;
  results.timing.big = { garment: 'the adult shirt split in four', vertices: imp.report.cloth.vertices, triangles: imp.report.cloth.triangles, ms: f1(ms), stages: imp.report.ms, levels: imp.levels.map((l) => l.triangleCount) };
  check('the time: a 19k-vertex garment imported within §13.1\'s 10 s (QA apart)', ms <= 10000, `${imp.report.cloth.vertices} vertices, ${imp.report.cloth.triangles} triangles cut to ${imp.levels.map((l) => l.triangleCount).join('/')}: ${(ms / 1000).toFixed(2)} s (prepare ${f1(imp.report.ms.prepare ?? 0)} ms, align ${f1(imp.report.ms.align ?? 0)}, detect ${f1(imp.report.ms.detect ?? 0)}, the levels the rest)`);
  imp.editor?.free?.();
}

// ---- pictures: the alignment, and the adult fixtures as imported (the editor level) on the reference
{
  const ctx = context('adult');
  const ref = body(ctx.ref.pos);
  const tiles = [];
  for (const name of FIXTURES) {
    const x = imported.adult[name];
    if (!x.imp) continue;
    const lod = F.readLod(x.imp.levels[0].bytes.buffer.slice(x.imp.levels[0].bytes.byteOffset, x.imp.levels[0].bytes.byteOffset + x.imp.levels[0].bytes.byteLength));
    const fr = name === 'glasses' || name === 'cap' ? { cx: 0, cy: 1.6, h: 0.4 } : name === 'shoes' ? { cx: 0, cy: 0.12, h: 0.4 } : { cx: 0, cy: name.startsWith('sh') && name !== 'shirt' ? 0.75 : name === 'trousers' ? 0.6 : 1.2, h: name === 'trousers' ? 1.2 : 0.95 };
    const st = results.qa.find((r) => r.garment === name)?.status ?? '';
    tiles.push({ img: render([bodyMesh(ref), { pos: lod.positions, tri: lod.indices, color: [90, 110, 190] }], { w: 180, h: 220, frame: fr }), label: `${name}: ${st}` });
  }
  pics.push(tiles.slice(0, 5), tiles.slice(5));
  png(`${OUT}/import.png`, sheet(pics, 'PHASE H: THE TEE MOVED AND ON RAISED ARMS, ALIGNED; THE FIXTURES AS IMPORTED, THEIR QA (H2-H6)'));
}

// the imports' wasm objects
for (const band of BANDS) for (const name of FIXTURES) imported[band][name].imp?.editor?.free?.();
writeFileSync(`${OUT}/check.json`, `${JSON.stringify(results, null, 1)}\n`);
rmSync(TMP, { recursive: true, force: true });
const failed = results.checks.filter((c) => !c.ok);
console.log(`${results.checks.length - failed.length} of ${results.checks.length} checks pass; ${OUT}/check.json`);
process.exit(failed.length ? 1 : 0);

// the fixture's opening names to the registry's (the fixtures name a sleeve's end, a leg's and a shoe's by the limb)
function truthName(category, fixture) {
  const s = fixture.slice(-1);
  if (fixture.startsWith('sleeve.')) return { 'top.sleeveless': `armhole.${s}`, 'top.shortSleeve': `sleeve.${s}`, 'top.longSleeve': `cuff.${s}` }[category];
  if (fixture.startsWith('leg.')) return { 'bottom.shorts': `leg.${s}`, 'bottom.trousers': `ankle.${s}` }[category];
  if (fixture.startsWith('ankle.')) return `collar.${s}`;
  if (fixture === 'head') return 'rim';
  return fixture;
}
