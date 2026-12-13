// Phase K's check (PROMPT §13 K1; §14's test matrix): every category twice (the procedural fixture and an artist's
// garment) on every §14 body of its bands, at rest and through §14's poses (arms up 170°, arms forward, crossed arms,
// squat, sitting, and the QA's own), and the adult outfits through the game's own clips (Clay's people pack, read in
// place: each of its clips at three moments); against §14's gates. Then the weights, the determinism hash, the binding's
// bytes and the triangle budgets (§13.1). Writes docs/adam/wardrobe/phase-k/check.json, the try-on pictures a
// garment (phase-k/k1/<id>/qa.png) and the matrix's tables (phase-k/matrix.md, verification.md's numbers).
//   node tools/human/wardrobe/checks/k.mjs           (CLIPS=0 leaves the clips out)
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { performance } from 'node:perf_hooks';
import { clay } from '../../../clay.mjs';
import { OUT_DOCS, references, writeGlb, vertexNormals, BANDS } from '../lib.mjs';
import { testGarments } from '../test_garments.mjs';
import { P, RD, context } from '../import_ctx.mjs';
import { qa, POSES, TARGETS } from '../import_qa.mjs';
import { importFile } from '../import.mjs';
import { SAMPLES, sampleFile, sampleId } from '../samples.mjs';
import { js, wasm, fitterOf, dataOf, dnaText, read, tsModule, library, GARMENTS } from '../runtime_node.mjs';

const OUT = `${OUT_DOCS}/phase-k`;
mkdirSync(`${OUT}/k1`, { recursive: true });
const TMP = `${OUT}/.tmp`;
mkdirSync(TMP, { recursive: true });
const results = { date: new Date().toISOString(), checks: [], matrix: [], clips: null, weights: null, determinism: null, budgets: null };
const check = (name, ok, note) => { results.checks.push({ name, ok, note }); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}: ${note}`); };
const pct = (x) => `${(x * 100).toFixed(2)} %`;
const GATE = { rest: 0.005, rom: 0.02, strainWarn: 0.25, strainFail: 0.5, rigidMm: 0.5 };

// ---- §14's bodies and poses, over the QA's own
const DNA = {
  'adult thin F': '"age":30,"sex":0,"weight":0.1', 'adult thin M': '"age":30,"sex":1,"weight":0.1',
  'adult average F': '"age":30,"sex":0', 'adult average M': '"age":30,"sex":1',
  'adult heavy F': '"age":30,"sex":0,"weight":1,"bodyFat":0.9', 'adult heavy M': '"age":30,"sex":1,"weight":1,"bodyFat":0.9',
  'adult muscular F': '"age":30,"sex":0,"muscle":1,"weight":0.6', 'adult muscular M': '"age":30,"sex":1,"muscle":1,"weight":0.6',
  'elderly 80y F': '"age":80,"sex":0', 'elderly 80y M': '"age":80,"sex":1',
};
TARGETS.adult.splice(0, TARGETS.adult.length, ...Object.entries(DNA));
const SIDE = [0, 0, 1], FWD = [-1, 0, 0], KNEE = [1, 0, 0], UP = [0, 1, 0];
POSES.push(
  ['arms up 170', [['upperArmL', SIDE, 170], ['upperArmR', SIDE, 170]]],
  ['arms forward', [['upperArmL', FWD, 90], ['upperArmR', FWD, 90]]],
  // (the upper arms down at the sides and turned in, the elbows bent: the forearms folded against the chest, each hand
  // at the other arm; checked by eye on the bare body, front, side and three-quarter)
  ['crossed arms', [['upperArmL', SIDE, -40], ['upperArmR', SIDE, -40], ['upperArmL', UP, -68], ['upperArmR', UP, -68], ['forearmL', FWD, 105], ['forearmR', FWD, 105]]],
  ['sitting', [['thighL', FWD, 90], ['thighR', FWD, 90], ['shinL', KNEE, 90], ['shinR', KNEE, 90]]],
);
const POSE_NAMES = POSES.map(([n]) => n);

// ---- the garments: each category's fixture (every band's) and an artist's (the adult's)
const FIXTURE = { 'top.sleeveless': 'vest', 'top.shortSleeve': 'tee', 'top.longSleeve': 'shirt', 'bottom.shorts': 'shorts', 'bottom.trousers': 'trousers', 'headwear.hat': 'cap', eyewear: 'glasses', footwear: 'shoes' };
const ARTIST = { 'top.sleeveless': 'MH keyhole tank', 'top.shortSleeve': 'MH basic tee', 'top.longSleeve': 'MH shirt and tie', 'bottom.shorts': 'MH jean shorts', 'bottom.trousers': 'MH classic jeans', 'headwear.hat': 'Bucket Hat', eyewear: 'MH Sagerfrog glasses', footwear: 'MH sneakers' };
const refs = references();
const G = Object.fromEntries(BANDS.map((b) => [b, Object.fromEntries(testGarments(refs[b], b).map((g) => [g.name, g]))]));
function glbOf(g) {
  const meshes = g.mesh.parts.map((p) => {
    const T = g.mesh.indices.subarray(3 * p.first, 3 * (p.first + p.count));
    const ids = [...new Set(T)], at = new Map(ids.map((v, i) => [v, i]));
    const pos = new Float32Array(3 * ids.length);
    ids.forEach((v, i) => pos.set(g.mesh.positions.subarray(3 * v, 3 * v + 3), 3 * i));
    const tri = Uint32Array.from(T, (v) => at.get(v));
    return { name: p.name, material: p.material, positions: pos, normals: vertexNormals(pos, tri), indices: tri, color: [0.3, 0.4, 0.7] };
  });
  const f = `${TMP}/${g.band}-${g.name}.glb`;
  writeGlb(f, meshes);
  return new Uint8Array(readFileSync(f));
}
const fixtureOpts = (g, band) => ({ category: g.category, bands: [band], template: g.fitTemplate, id: `fixture/${band}/${g.name}`, name: g.name, licence: 'CC0-1.0', author: 'adam', source: 'procedural', align: 'auto' });

// ================= K1: the matrix =================
const reports = [];
const t0 = performance.now();
for (const [cat, name] of Object.entries(FIXTURE)) {
  for (const band of BANDS) {
    const g = G[band][name];
    if (!g) continue;
    const ctx = context(band);
    let imp;
    try { imp = P.importGarment(RD.readModel(`${name}.glb`, glbOf(g)).model, fixtureOpts(g, band), ctx); } catch (e) { reports.push({ id: `fixture/${band}/${name}`, cat, band, error: e.message }); continue; }
    const r = qa(imp, { band, pictures: band === 'adult' ? `${OUT}/k1/fixture-${name}` : undefined });
    reports.push({ id: `fixture/${band}/${name}`, cat, band, kind: 'fixture', r });
    imp.editor?.free?.();
    console.log(`  ${cat} fixture ${band}: ${r.status} (${Math.round(r.ms)} ms)`);
  }
  const s = SAMPLES.find((x) => x.name === ARTIST[cat]), file = s && sampleFile(s);
  if (!file) { reports.push({ id: ARTIST[cat], cat, band: 'adult', error: 'not on this machine' }); continue; }
  const id = sampleId(s);
  try {
    const imp = importFile(file, { category: s.category, bands: ['adult'], template: s.template, id, name: s.name, licence: s.licence, author: s.author, source: s.source, align: 'auto' }, { noPack: true, pictures: `${OUT}/k1/${id.split('/')[1]}` });
    reports.push({ id, cat, band: 'adult', kind: 'artist', r: imp.report });
    imp.imported.editor?.free?.();
    console.log(`  ${cat} artist ${s.name}: ${imp.report.status}`);
  } catch (e) { reports.push({ id, cat, band: 'adult', error: e.message }); }
}
results.k1Ms = Math.round(performance.now() - t0);
// the rows: a garment on a body, its numbers against the gates
for (const x of reports) {
  if (x.error) { results.matrix.push({ id: x.id, category: x.cat, band: x.band, error: x.error }); continue; }
  for (const row of x.r.fits) {
    const poses = row.poses ?? {};
    const rom = Math.max(0, ...POSE_NAMES.map((n) => poses[n] ?? 0));
    const fails = [];
    if ((row.restPenetration ?? 0) > GATE.rest) fails.push('rest');
    if (rom > GATE.rom) fails.push(`rom (${Object.entries(poses).filter(([, v]) => v > GATE.rom).map(([k]) => k).join(', ')})`);
    if ((row.strainFailArea ?? 0) > GATE.rest) fails.push('strain');
    if ((row.rigidMm ?? 0) > GATE.rigidMm) fails.push('rigid');
    results.matrix.push({ id: x.id, kind: x.kind, category: x.cat, band: x.band, body: row.body, rest: row.restPenetration, street: row.streetPenetration, strainFail: row.strainFailArea, strainWarn: row.strainWarnArea, rigidMm: row.rigidMm, poses, rom, fails, bindingBytes: x.r.bindingBytesPerVertex, levels: x.r.levels });
  }
}
{
  const rows = results.matrix.filter((m) => !m.error);
  const by = (f) => rows.filter(f);
  const share = (rs, k) => `${rs.filter((m) => !m.fails.some((f) => f.startsWith(k))).length} of ${rs.length}`;
  const errs = results.matrix.filter((m) => m.error);
  check('K1: every category twice (a fixture in every band, an artist\'s on the adults) imported and tried on', !errs.length, `${reports.length - errs.length} of ${reports.length} garments, ${rows.length} garment-body rows over ${POSE_NAMES.length} poses${errs.length ? `; ${errs.map((e) => `${e.id}: ${e.error}`).join('; ')}` : ''}`);
  for (const kind of ['fixture', 'artist']) {
    const rs = by((m) => m.kind === kind);
    check(`K1 §14 (${kind}s): penetration at rest ≤ 0.5 %`, rs.every((m) => !m.fails.includes('rest')), share(rs, 'rest'));
    check(`K1 §14 (${kind}s): penetration over the poses ≤ 2 %`, rs.every((m) => !m.fails.some((f) => f.startsWith('rom'))), share(rs, 'rom'));
    check(`K1 §14 (${kind}s): strain past 0.5 on ≤ 0.5 % of the area`, rs.every((m) => !m.fails.includes('strain')), share(rs, 'strain'));
    check(`K1 §14 (${kind}s): rigid groups ≤ 0.5 mm RMS`, rs.every((m) => !m.fails.includes('rigid')), share(rs, 'rigid'));
  }
  // the worst pose a category, over the bodies
  results.worstByPose = Object.fromEntries(POSE_NAMES.map((n) => [n, Math.max(0, ...rows.map((m) => m.poses[n] ?? 0))]));
}

// ================= K1: the game's clips on the adults' outfits =================
if (process.env.CLIPS !== '0') {
  // (Clay's people pack, read in place: clips.ts fetches it, here from the disk)
  const root = clay('public/data/v1/npc/');
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (u, o) => {
    const f = String(u).replace(/^.*\/v1\/npc\//, root);
    if (!f.startsWith(root)) return realFetch(u, o);
    const buf = readFileSync(f);
    const range = o?.headers?.Range && /bytes=(\d+)-(\d+)/.exec(o.headers.Range);
    const body = range ? buf.subarray(+range[1], +range[2] + 1) : buf;
    return { status: range ? 206 : 200, json: async () => JSON.parse(body.toString('utf8')), arrayBuffer: async () => body.buffer.slice(body.byteOffset, body.byteOffset + body.byteLength) };
  };
  const { loadClips } = await tsModule('src/human/rig/clips.ts');
  const { streetMatrices } = await tsModule('src/human/rig/ik.ts');
  const { withHeel, heelToes } = await tsModule('src/human/wardrobe/runtime/heel.ts');
  const { extraQuats } = await tsModule('src/human/rig/full.ts');
  const BONES = JSON.parse(new TextDecoder().decode(read('rig.json'))).bones.map((b) => b.name);
  const clips = await loadClips('/data/v1/npc/');
  globalThis.fetch = realFetch;
  const inside = (cls) => { let c = 0; for (let i = 0; i < cls.length; i++) if (cls[i] === 1 || cls[i] === 2) c++; return c / cls.length; };
  const clothOf = (p, render) => { const Q = new Float32Array(p.cloth.pos.length); for (let r = 0; r < p.cloth.of.length; r++) for (let k = 0; k < 3; k++) Q[3 * p.cloth.of[r] + k] = render[3 * r + k]; return Q; };
  const item = (id) => { const d = dataOf(id); return { garment: d, slot: d.manifest.layer, tucked: d.manifest.options?.defaultTucked }; };
  const has = (id) => library.some((g) => g.id === id);
  const OUTFITS = {
    fixtures: ['fixture/adult/tee', 'fixture/adult/trousers', 'fixture/adult/shoes', 'fixture/adult/cap'],
    // (the recipes' tee and jeans with the outside sneakers and hat: the imported clothes left the library, 28 Nov)
    recipes: ['bespoke/adult/men-tee-crew', 'bespoke/adult/men-jeans', 'artist/mh-sneakers', 'artist/bucket-hat'],
  };
  const { f, h } = fitterOf();
  const Wm = new js.WardrobeBody(read('base.bin'), read('cage.bin'));
  const rows = [];
  const tc = performance.now();
  for (const [oname, ids] of Object.entries(OUTFITS)) {
    const items = ids.filter(has).map(item);
    for (const [label, dna] of Object.entries(DNA)) {
      f.fit(dnaText(JSON.parse(`{${dna}}`)), items);
      const stance = f.stance(), toes = extraQuats(heelToes({}, stance), BONES);
      const rest48 = new Float32Array(wasm.memory.buffer, h.street_ptr(), 3 * 48).slice();
      const worst = new Map();
      for (const c of clips.clips) {
        for (const at of [0.25, 0.5, 0.75]) {
          // (the clip in the shoes worn: the rig's own path, J5's stance under it, the toes bent back with the shoes')
          const m = streetMatrices(rest48, withHeel(clips.poseAt(c, (at * c.len) / clips.fps, false), stance)).subarray(0, 12 * 18);
          const M = Float32Array.from(m);
          const posed = f.pose(M, 2, toes);
          Wm.set(js.wardrobe_body_pose(h, M, 2));
          f.last.prepared.forEach((p, i) => {
            if (!p.X) return;
            const v = inside(p.X.penetration_at(Wm, clothOf(p, posed[i].positions)));
            const id = p.data.manifest.id, w = worst.get(id);
            if (!w || v > w.v) worst.set(id, { v, clip: c.name, at });
          });
        }
      }
      for (const [id, w] of worst) rows.push({ outfit: oname, body: label, garment: id, worst: +w.v.toFixed(4), clip: w.clip, at: w.at });
      console.log(`  clips: ${oname} on ${label}: ${[...worst].map(([id, w]) => `${id.split('/').pop()} ${pct(w.v)} (${w.clip})`).join(', ')}`);
    }
  }
  Wm.free();
  results.clips = { clips: clips.clips.length, moments: 3, rows, ms: Math.round(performance.now() - tc) };
  const over = rows.filter((r) => r.worst > GATE.rom);
  check('K1 §14: the adults\' outfits through the game\'s clips (each at three moments, in the shoes\' stance): penetration ≤ 2 %', !over.length,
    `${clips.clips.length} clips × 3 on ${Object.keys(DNA).length} bodies, ${rows.length} garment rows; ${over.length} over${over.length ? `: ${over.slice(0, 6).map((r) => `${r.garment.split('/').pop()} on ${r.body} ${pct(r.worst)} (${r.clip})`).join('; ')}` : ''}`);
}

// ================= K1: the weights, the determinism, the binding, the budgets =================
{
  const { f } = fitterOf();
  const items = ['bespoke/adult/men-tee-crew', 'bespoke/adult/men-jeans', 'artist/mh-sneakers', 'artist/bucket-hat'].filter((id) => library.some((g) => g.id === id)).map((id) => { const d = dataOf(id); return { garment: d, slot: d.manifest.layer }; });
  const dna = dnaText({ age: 30, sex: 0.5 });
  f.fit(dna, items);
  let worstSum = 0, most = 0;
  for (const level of [1, 2]) for (const s of f.skinned(level)) {
    most = Math.max(most, s.influences);
    for (let r = 0; r < s.skinWeight.length / Math.max(1, s.influences); r++) { let t = 0; for (let k = 0; k < s.influences; k++) t += s.skinWeight[r * s.influences + k]; worstSum = Math.max(worstSum, Math.abs(t - 1)); }
  }
  results.weights = { mostInfluences: most, worstSumOff: worstSum };
  check('K1 §14: the game\'s levels\' weights (close and street) sum to 1 ± 1e-5 with ≤ 4 influences', most <= 4 && worstSum <= 1e-5, `${most} influences at most, the sums ${worstSum.toExponential(1)} off at most`);
  // determinism: the same outfit on the same body in a fresh fitter, hashed; and against the last run's
  const { hash53 } = await tsModule('src/human/wardrobe/runtime/fitter.ts');
  const hashOf = (arrs) => hash53(arrs.map((a) => Buffer.from(a.buffer, a.byteOffset, a.byteLength).toString('base64')).join('|'));
  const h1 = hashOf(f.last.fitted);
  const g2 = fitterOf().f;
  g2.fit(dna, items);
  const h2 = hashOf(g2.last.fitted);
  const prev = existsSync(`${OUT}/check.json`) ? JSON.parse(readFileSync(`${OUT}/check.json`, 'utf8')).determinism?.hash : null;
  results.determinism = { hash: h1, again: h2, lastRun: prev };
  check('K1 §14: the fit is deterministic (the same hash in a fresh fitter, and as the last run\'s)', h1 === h2 && (!prev || prev === h1), `${h1}${prev ? `; the last run ${prev}` : ' (no last run)'}`);
  // the binding's bytes a vertex and the editor level's triangles (§13.1)
  const BUDGET = { top: 12000, bottom: 10000, footwear: 8000, 'headwear.hat': 4000, eyewear: 3000 };
  const budgetOf = (cat) => BUDGET[cat] ?? BUDGET[cat.split('.')[0]];
  const over = [], bytes = [];
  for (const x of reports.filter((r) => r.r)) {
    bytes.push(x.r.bindingBytesPerVertex);
    const t = x.r.levels[0]?.triangles ?? 0;
    if (t > budgetOf(x.cat)) over.push(`${x.id} ${t}`);
  }
  for (const g of library) {
    const m = JSON.parse(readFileSync(`${GARMENTS}/${g.id}/garment.json`, 'utf8'));
    const t = m.lods?.find((l) => l.level === 'editor')?.triangleCount;
    if (t && t > budgetOf(g.category)) over.push(`${g.id} ${t}`);
  }
  results.budgets = { bindingBytesMax: Math.max(...bytes), editorOver: over };
  check('K1 §13.1: the binding ≤ 64 bytes a vertex', Math.max(...bytes) <= 64, `${Math.max(...bytes)} at most`);
  check('K1 §13.1: every garment\'s editor level within its category\'s budget (top 12k, bottom 10k, footwear 8k, hat 4k, eyewear 3k)', !over.length, over.length ? over.slice(0, 8).join('; ') : 'all within');
}

// ---- the matrix's tables
{
  const L = ['# Phase K: the §14 matrix', '', `Run ${results.date.slice(0, 16)}. Penetration is the share of cloth vertices inside the skin; strain the share of the area past 0.5 (warn past 0.25); rigid the groups' RMS (mm). The gates: rest ≤ 0.5 %, the poses ≤ 2 %, strain ≤ 0.5 % past 0.5, rigid ≤ 0.5 mm.`, ''];
  const cats = [...new Set(results.matrix.map((m) => m.category))];
  for (const cat of cats) {
    L.push(`## ${cat}`, '', `| Garment | Body | Rest | Strain > 0.5 | Rigid | ${POSE_NAMES.join(' | ')} | Fails |`, `| --- | --- | --- | --- | --- | ${POSE_NAMES.map(() => '---').join(' | ')} | --- |`);
    for (const m of results.matrix.filter((x) => x.category === cat)) {
      if (m.error) { L.push(`| ${m.id} | — | ${m.error} |`); continue; }
      L.push(`| ${m.id} | ${m.body} | ${pct(m.rest ?? 0)} | ${pct(m.strainFail ?? 0)} | ${m.rigidMm ?? 0} | ${POSE_NAMES.map((n) => (m.poses[n] === undefined ? '—' : pct(m.poses[n]))).join(' | ')} | ${m.fails.join(', ') || '—'} |`);
    }
    L.push('');
  }
  if (results.clips) {
    L.push('## The game\'s clips', '', '| Outfit | Body | Garment | Worst | Clip |', '| --- | --- | --- | --- | --- |');
    for (const r of results.clips.rows) L.push(`| ${r.outfit} | ${r.body} | ${r.garment} | ${pct(r.worst)} | ${r.clip} at ${r.at} |`);
    L.push('');
  }
  writeFileSync(`${OUT}/matrix.md`, `${L.join('\n')}\n`);
}
const { rmSync } = await import('node:fs');
rmSync(TMP, { recursive: true, force: true });
writeFileSync(`${OUT}/check.json`, `${JSON.stringify(results, null, 1)}\n`);
console.log(`${results.checks.filter((c) => c.ok).length} of ${results.checks.length} checks pass; ${OUT}/check.json`);
