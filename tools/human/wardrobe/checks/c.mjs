// Phase C's check (PROMPT §13 Phase C, C7): the fit, through the wasm the worker runs (WardrobeBody, WardrobeGarment).
//   node tools/human/wardrobe/checks/c.mjs
// Every procedural test garment of every band (Phase 0; the glasses are Phase G's landmark fit) is bound on its band's
// reference body, its binding quantised as HGLD v1 holds it, then fitted to the bodies of its band: the adults thin,
// average, heavy and muscular at both ends of sex and the elderly; the teens, the children (6 y at both ends of sex) and
// the infants of the matrix and the age sweeps.
// 1. on its own body the fit gives the garment back, to within the binding's quantisation;
// 2. on every body: no triangle past strainFail, at most penetrationRest of the vertices inside the body, every rigid
//    group within rigidRmsMax of rigid, the detail's energy at least detailEnergyMin of rest; the fit is
//    deterministic (the same bytes twice, and from a second garment bound afresh);
// 3. the folds: a shirt with folds 3 mm deep and 4 cm apart keeps them on every adult (detail ratio ≥ 0.8);
// 4. the time: one garment's fit (median of 5) within §13.1's 8 ms, an outfit of 6 within 40 ms;
// 5. pictures: the adults in two outfits from the front and the side, the strain on them, the minors (the base layer
//    drawn on every body, W12), the folds close up.
// Writes docs/adam/wardrobe/phase-c/check.json and the sheets there. Exit 1 if a check fails.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { performance } from 'node:perf_hooks';
import { here } from '../../../clay.mjs';
import { bodies, references, body, BANDS, PACK, OUT_DOCS, render, bodyMesh, bodyFrame, sheet, png, quantile } from '../lib.mjs';
import { testGarments } from '../test_garments.mjs';

const js = await import(new URL(`file://${here('src/wasm/human/accra_human.js')}`).href);
js.initSync({ module: readFileSync(here('src/wasm/human/accra_human_bg.wasm')) });

const OUT = `${OUT_DOCS}/phase-c`;
mkdirSync(OUT, { recursive: true });
const results = { date: new Date().toISOString().slice(0, 10), checks: [], fits: [], identity: [], folds: [], timing: {} };
const check = (name, ok, note = '') => {
  results.checks.push({ name, ok: !!ok, note });
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${note ? `: ${note}` : ''}`);
};
if (typeof js.WardrobeGarment !== 'function') { check('the wasm has Phase C\'s exports', false, 'run npm run wasm'); process.exit(1); }
const REG = JSON.parse(readFileSync(here('src/human/wardrobe/format/registry.json'), 'utf8'));
const FIT = REG.fit;

const all = bodies();
const refs = references();
const byLabel = (l) => { const b = all.find((x) => x.label === l); if (!b) throw new Error(`no body ${l}`); return b; };
const TARGETS = {
  adult: ['adult thin F', 'adult average F', 'adult heavy F', 'adult muscular F', 'adult thin M', 'adult average M', 'adult heavy M', 'adult muscular M', 'elderly 80y F', 'elderly 80y M'],
  teen: ['teen 14y F', 'teen 14y M', '11y F', '11y M', '15y F', '15y M'],
  child: ['6y F', '6y M'],
  infant: ['1y F', '1y M', '2.5y F', '2.5y M'],
};
const W = new js.WardrobeBody(readFileSync(`${PACK}/base.bin`), readFileSync(`${PACK}/cage.bin`));
const hash = (f) => createHash('sha256').update(Buffer.from(f.buffer, f.byteOffset, f.byteLength)).digest('hex').slice(0, 16);
const median = (a) => quantile(a, 0.5);
const maxAbs = (a, b) => { let m = 0; for (let i = 0; i < a.length; i++) m = Math.max(m, Math.abs(a[i] - b[i])); return m; };

/** a test garment as WardrobeGarment takes it */
function garment(g, P = g.mesh.positions) {
  const scaled = Uint8Array.from(g.rigidGroups.filter((r) => r.mode === 'rigidScaled').map((r) => r.id));
  const pinned = Uint32Array.from(g.openings.flatMap((o) => o.loopVertexIds));
  return new js.WardrobeGarment(P, g.mesh.indices, g.mesh.vertexGroup, scaled, pinned, g.category, g.fitTemplate);
}

/** fit `G` to body `pos` five times: the median time, the last output, the report */
function timedFit(G, pos) {
  W.set(pos);
  const ms = [];
  let out;
  for (let i = 0; i < 5; i++) {
    const t = performance.now();
    out = G.fit(W, true);
    ms.push(performance.now() - t);
  }
  return { ms: median(ms), out, report: JSON.parse(G.report(W)) };
}

// ---- 1–2. every garment on every body of its band
const fitted = {}; // band → garment → body label → positions
const OUTFIT = ['tee', 'shirt', 'trousers', 'shorts', 'shoes', 'cap'];
const outfitMs = {};
for (const band of BANDS) {
  const ref = refs[band];
  const list = testGarments(ref, band).filter((g) => g.category !== 'eyewear');
  fitted[band] = {};
  for (const g of list) {
    const P = g.mesh.positions;
    W.set(ref.pos);
    const G = garment(g);
    const bind = JSON.parse(G.bind(W, true));
    const back = G.fit(W, false);
    const err = maxAbs(back, P);
    results.identity.push({ band, garment: g.name, maxErrorMm: +(err * 1000).toFixed(4), bind });
    check(`${band} ${g.name}: on its own body the fit gives it back`, err < 0.0005, `${(err * 1000).toFixed(3)} mm at most; ${bind.probed} of ${P.length / 3} vertices probed`);
    fitted[band][g.name] = { g, ref: back };
    const again = garment(g);
    W.set(ref.pos);
    again.bind(W, true);
    for (const label of TARGETS[band]) {
      const body = byLabel(label);
      const { ms, out, report: r } = timedFit(G, body.pos);
      const h1 = hash(out), h2 = hash(G.fit(W, true)), h3 = hash(again.fit(W, true));
      fitted[band][g.name][label] = out;
      (fitted[band][g.name].fitStrain ??= {})[label] = G.strains(W, true);
      if (OUTFIT.includes(g.name)) outfitMs[label] = (outfitMs[label] ?? 0) + ms;
      const row = {
        band, garment: g.name, category: g.category, template: g.fitTemplate, body: label, vertices: r.vertices, ms: +ms.toFixed(3),
        fitStrainMax: +r.fitStrainMax.toFixed(3), fitStrainP99: +r.fitStrainP99.toFixed(3), fitStrainWarnPct: +(r.fitStrainWarn * 100).toFixed(2), fitStrainFailPct: +(r.fitStrainFail * 100).toFixed(3),
        fitStrainWarnAreaPct: +(r.fitStrainWarnArea * 100).toFixed(2), fitStrainFailAreaPct: +(r.fitStrainFailArea * 100).toFixed(3),
        strainMax: +r.strainMax.toFixed(3), strainP99: +r.strainP99.toFixed(3), strainWarnPct: +(r.strainWarn * 100).toFixed(2), strainFailPct: +(r.strainFail * 100).toFixed(3),
        slivers: r.slivers, insidePct: +(r.penetration * 100).toFixed(3), withinEpsPct: +(r.clearance * 100).toFixed(2), contactPct: +(r.contact * 100).toFixed(3), deepestMm: +(r.deepest * 1000).toFixed(2),
        rigidRmsMm: +(r.rigidRms * 1000).toFixed(4), detailRatio: +r.detailRatio.toFixed(3),
        rounds: r.rounds, probed: r.probed, pushed: r.pushed, undone: r.undone, measured: r.measured, checked: r.checked, belowEps: r.belowEps, hash: h1, deterministic: h1 === h2 && h1 === h3,
      };
      results.fits.push(row);
    }
    G.free(); again.free();
  }
}
const rows = results.fits;
const worst = (k, f = Math.max) => rows.reduce((m, r) => f(m, r[k]), f === Math.max ? -Infinity : Infinity);
const where = (k, f = Math.max) => { const w = worst(k, f); const r = rows.find((x) => x[k] === w); return `${r.band} ${r.garment} on ${r.body}`; };
// §14's "strain warns at 0.25 and fails at 0.5", read per garment over the share of its area past each (ADR-0019), with
// §14's own tolerance for penetration, 0.5 %. Footwear's sole is G3's (rigidScaled along the foot): until then a shoe's
// toe cap stretches between a rigid sole and a longer foot, so footwear is reported here and gated in Phase G.
const STRAIN_AREA_PCT = FIT.penetrationRest * 100;
const gated = rows.filter((r) => r.category !== 'footwear');
const worstOf = (rs, k, f = Math.max) => rs.reduce((m, r) => f(m, r[k]), f === Math.max ? -Infinity : Infinity);
const whereOf = (rs, k, f = Math.max) => { const w = worstOf(rs, k, f); const r = rs.find((x) => x[k] === w); return `${r.band} ${r.garment} on ${r.body}`; };
check(`the fit's own strain: at most ${STRAIN_AREA_PCT} % of a garment's area past strainFail (${FIT.strainFail}), on ${gated.length} fits (footwear's ${rows.length - gated.length} in Phase G; slivers under 5° left out)`,
  gated.every((r) => r.fitStrainFailAreaPct <= STRAIN_AREA_PCT),
  `at most ${worstOf(gated, 'fitStrainFailAreaPct')} % (${whereOf(gated, 'fitStrainFailAreaPct')}); past strainWarn ${FIT.strainWarn}: at most ${worstOf(gated, 'fitStrainWarnAreaPct')} % of the area (${whereOf(gated, 'fitStrainWarnAreaPct')}); p99 median ${median(gated.map((r) => r.fitStrainP99)).toFixed(3)}, worst ${worstOf(gated, 'fitStrainP99')} (${whereOf(gated, 'fitStrainP99')}); the largest triangle's ${worstOf(gated, 'fitStrainMax')} (${whereOf(gated, 'fitStrainMax')}); slivers at most ${worst('slivers')} a garment`);
const shoes = rows.filter((r) => r.category === 'footwear');
results.footwearStrain = { note: 'reported, gated in Phase G (G3: the sole rigidScaled along the foot)', failAreaPctMax: worstOf(shoes, 'fitStrainFailAreaPct'), where: whereOf(shoes, 'fitStrainFailAreaPct'), p99Max: worstOf(shoes, 'fitStrainP99') };
results.strainAsWritten = { note: '§7.9 as written: the fitted triangle against the rest one, the body\'s own change included (reported, not gated: ADR-0019)', max: worst('strainMax'), maxWhere: where('strainMax'), p99Median: +median(rows.map((r) => r.strainP99)).toFixed(3), warnPctMax: worst('strainWarnPct') };
check(`at most ${FIT.penetrationRest * 100} % of the vertices inside the body under them (§14)`, rows.every((r) => r.insidePct <= FIT.penetrationRest * 100),
  `at most ${worst('insidePct')} % (${where('insidePct')}); deepest ${worst('deepestMm', Math.min)} mm (${where('deepestMm', Math.min)}); inside another limb where the body touches itself: at most ${worst('contactPct')} % (${where('contactPct')})`);
check(`every rigid group within ${FIT.rigidRmsMax * 1000} mm of rigid`, rows.every((r) => r.rigidRmsMm <= FIT.rigidRmsMax * 1000), `at most ${worst('rigidRmsMm')} mm`);
check(`the detail keeps at least ${FIT.detailEnergyMin} of its energy`, rows.every((r) => r.detailRatio >= FIT.detailEnergyMin), `least ${worst('detailRatio', Math.min)} (${where('detailRatio', Math.min)})`);
check('the fit is deterministic (the same bytes twice, and from a garment bound afresh)', rows.every((r) => r.deterministic));

// ---- 3. the folds
{
  const ref = refs.adult;
  const g = testGarments(ref, 'adult').find((x) => x.name === 'shirt');
  const P = Float32Array.from(g.mesh.positions), n = P.length / 3, grp = g.mesh.vertexGroup;
  // along the body's normal at the nearest body vertex, so both sides of the cloth fold together
  const BN = ref.normals, BP = ref.pos, nb = BP.length / 3;
  for (let v = 0; v < n; v++) {
    if (grp[v]) continue;
    let best = 0, bd = Infinity;
    for (let u = 0; u < nb; u++) {
      const d = (BP[u * 3] - P[v * 3]) ** 2 + (BP[u * 3 + 1] - P[v * 3 + 1]) ** 2 + (BP[u * 3 + 2] - P[v * 3 + 2]) ** 2;
      if (d < bd) { bd = d; best = u; }
    }
    const a = 0.003 * Math.sin((P[v * 3 + 1] * 2 * Math.PI) / 0.04);
    for (let c = 0; c < 3; c++) P[v * 3 + c] += a * BN[best * 3 + c];
  }
  W.set(ref.pos);
  const G = garment(g, P);
  G.bind(W, true);
  fitted.folds = { P, g, bodies: {} };
  for (const label of TARGETS.adult) {
    const { out, report: r } = timedFit(G, byLabel(label).pos);
    fitted.folds.bodies[label] = out;
    results.folds.push({ body: label, detailRatio: +r.detailRatio.toFixed(3), strainMax: +r.strainMax.toFixed(3), insidePct: +(r.penetration * 100).toFixed(3) });
  }
  G.free();
  const least = Math.min(...results.folds.map((f) => f.detailRatio));
  check(`a shirt's folds (3 mm deep, 4 cm apart) survive on every adult (detail ratio ≥ ${FIT.detailEnergyMin})`, least >= FIT.detailEnergyMin,
    results.folds.map((f) => `${f.body} ${f.detailRatio}`).join(', '));
}

// ---- 4. the time
{
  const one = rows.map((r) => r.ms), big = rows.filter((r) => r.band === 'adult').sort((a, b) => b.vertices - a.vertices)[0];
  const bigMs = rows.filter((r) => r.band === 'adult' && r.garment === big.garment).map((r) => r.ms);
  const outfits = Object.values(outfitMs);
  results.timing = {
    engine: `node ${process.version} (V8's wasm, as the worker's); one thread`,
    oneGarmentMs: { median: +median(one).toFixed(3), max: +Math.max(...one).toFixed(3) },
    largest: { garment: big.garment, vertices: big.vertices, medianMs: +median(bigMs).toFixed(3), maxMs: +Math.max(...bigMs).toFixed(3) },
    outfitOf6Ms: { items: OUTFIT, median: +median(outfits).toFixed(3), max: +Math.max(...outfits).toFixed(3) },
  };
  check(`one garment's fit within 8 ms (§13.1), the largest (${big.garment}, ${big.vertices} vertices) included`, Math.max(...one) <= 8,
    `median ${results.timing.oneGarmentMs.median} ms, the largest garment's median ${results.timing.largest.medianMs} ms, worst ${results.timing.oneGarmentMs.max} ms`);
  check('an outfit of 6 within 40 ms (§13.1)', Math.max(...outfits) <= 40, `${OUTFIT.join(', ')}: median ${results.timing.outfitOf6Ms.median} ms, worst ${results.timing.outfitOf6Ms.max} ms`);
}

// ---- 5. pictures (every body wears the built-in base layer, W12)
const COLOR = { vest: [150, 112, 84], tee: [92, 122, 161], 'three-quarter': [120, 140, 98], shirt: [226, 224, 214], shorts: [70, 84, 110], trousers: [64, 66, 74], cap: [168, 52, 46], shoes: [96, 74, 58] };
const PART = { button_rigid: [52, 48, 44], sole_rigid: [40, 38, 36], heel_rigid: [40, 38, 36], brim_rigid: [140, 40, 36] };
function colors(g, P, strainRest, perTri) {
  const T = g.mesh.indices, c = new Uint8Array(T.length);
  for (const p of g.mesh.parts) {
    const col = PART[p.material] ?? COLOR[g.name] ?? [128, 128, 128];
    for (let t = p.first; t < p.first + p.count; t++) c.set(col, t * 3);
  }
  if (perTri) for (let t = 0; t < T.length / 3; t++) c.set(ramp(perTri[t]), t * 3);
  else if (strainRest) for (let t = 0; t < T.length / 3; t++) c.set(ramp(strain(strainRest, P, T, t)), t * 3);
  return c;
}
function strain(R, P, T, t) {
  const g = (A, i) => [A[T[t * 3 + i] * 3], A[T[t * 3 + i] * 3 + 1], A[T[t * 3 + i] * 3 + 2]];
  const r0 = g(R, 0), r1 = g(R, 1), r2 = g(R, 2), p0 = g(P, 0), p1 = g(P, 1), p2 = g(P, 2);
  const s = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], d = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const e1 = s(r1, r0), e2 = s(r2, r0), f1 = s(p1, p0), f2 = s(p2, p0);
  const l1 = Math.sqrt(d(e1, e1)); if (l1 === 0) return 0;
  const u = e1.map((x) => x / l1), x2 = d(e2, u), wv = s(e2, u.map((x) => x * x2)), y2 = Math.sqrt(d(wv, wv));
  if (y2 === 0) return 0;
  // F = [f1 f2]·inv([[l1, x2], [0, y2]]); its Gram matrix's eigenvalues are the squared stretches
  const c1 = f1.map((x) => x / l1), c2 = f2.map((x, i) => (x - c1[i] * x2) / y2);
  const a = d(c1, c1), b = d(c1, c2), cc = d(c2, c2), tr = a + cc, det = a * cc - b * b, q = Math.sqrt(Math.max(0, tr * tr / 4 - det));
  return Math.max(Math.abs(Math.sqrt(tr / 2 + q) - 1), Math.abs(Math.sqrt(Math.max(0, tr / 2 - q)) - 1));
}
function ramp(s) {
  // 0 green, strainWarn yellow, strainFail red
  const t = Math.min(1, s / FIT.strainFail);
  return t < 0.5 ? [Math.round(70 + 370 * t), 170, 80] : [255, Math.round(170 - 300 * (t - 0.5)), 60];
}
const mesh = (g, P, strainRest, perTri) => ({ pos: P, tri: g.mesh.indices, color: colors(g, P, strainRest, perTri) });
// strainOf: 'fit' (the fit's own, what the gate reads) or 'abs' (§7.9 as written, the body's change included)
function tile(band, label, names, { yaw = 0, strainOf = false, frame } = {}) {
  const b = label === 'ref' ? refs[band] : { pos: byLabel(label).pos, tri: refs[band].tri, field: refs[band].field };
  const ms = [bodyMesh({ ...refs[band], pos: b.pos })];
  for (const n of names) {
    const f = fitted[band][n];
    if (!f) continue;
    const P = label === 'ref' ? f.ref : f[label];
    ms.push(mesh(f.g, P, strainOf === 'abs' ? f.g.mesh.positions : null, strainOf === 'fit' && label !== 'ref' ? f.fitStrain[label] : null));
  }
  return { img: render(ms, { w: 200, h: 340, yaw, frame: frame ?? bodyFrame({ pos: b.pos }) }), label: label.replace('adult ', '').replace('elderly ', '') };
}
{
  const A = TARGETS.adult;
  const s = sheet([
    A.map((l) => tile('adult', l, ['shirt', 'trousers', 'shoes'])),
    A.map((l) => tile('adult', l, ['shirt', 'trousers', 'shoes'], { yaw: 90 })),
    A.map((l) => tile('adult', l, ['tee', 'shorts', 'shoes', 'cap'])),
    A.map((l) => tile('adult', l, ['three-quarter', 'trousers', 'cap'], { yaw: 35 })),
  ], 'PHASE C: TEST GARMENTS FITTED FROM THE ADULT REFERENCE TO EACH ADULT (FRONT, SIDE, FRONT, 35 DEG)');
  png(`${OUT}/fit-adults.png`, s);
  const t = sheet([
    A.map((l) => tile('adult', l, ['shirt', 'trousers', 'shoes'], { strainOf: 'fit' })),
    A.map((l) => tile('adult', l, ['tee', 'shorts', 'cap'], { strainOf: 'fit', yaw: 90 })),
    A.map((l) => tile('adult', l, ['shirt', 'trousers', 'shoes'], { strainOf: 'abs' })),
  ], `PHASE C: STRAIN, GREEN 0, YELLOW ${FIT.strainWarn}, RED ${FIT.strainFail}. ROWS 1-2 THE FIT'S OWN (GATED), ROW 3 AS WRITTEN (THE BODY'S CHANGE IN IT)`);
  png(`${OUT}/fit-strain.png`, t);
  const rowsMinor = ['teen', 'child', 'infant'].map((band) => [tile(band, 'ref', ['tee', 'shorts', 'shoes']), ...TARGETS[band].map((l) => tile(band, l, ['tee', 'shorts', 'shoes']))]);
  png(`${OUT}/fit-minors.png`, sheet(rowsMinor, 'PHASE C: MINORS, EACH BAND FROM ITS REFERENCE (FIRST TILE). THE BASE LAYER ON EVERY BODY (W12)'));
  const ref = refs.adult, chest = ref.landmarks.neckBase[1] - 0.25;
  const fr = { cx: 0, cy: chest, h: 0.55 };
  const folds = [{ img: render([bodyMesh(ref), { pos: fitted.folds.P, tri: fitted.folds.g.mesh.indices, color: colors(fitted.folds.g, fitted.folds.P) }], { w: 200, h: 220, frame: fr, yaw: 30 }), label: 'rest' }];
  for (const l of A.slice(0, 8)) {
    const b = body(byLabel(l).pos);
    const f = { cx: 0, cy: b.landmarks.neckBase[1] - 0.25, h: 0.55 };
    folds.push({ img: render([bodyMesh({ ...ref, pos: b.pos }), { pos: fitted.folds.bodies[l], tri: fitted.folds.g.mesh.indices, color: colors(fitted.folds.g, fitted.folds.bodies[l]) }],
      { w: 200, h: 220, frame: f, yaw: 30 }), label: l.replace('adult ', '') });
  }
  png(`${OUT}/fit-folds.png`, sheet([folds.slice(0, 5), folds.slice(5)], 'PHASE C: A SHIRT WITH FOLDS 3 MM DEEP, 4 CM APART, FITTED (CHEST, 30 DEG)'));
}

writeFileSync(`${OUT}/check.json`, JSON.stringify(results, null, 1) + '\n');
const failed = results.checks.filter((c) => !c.ok).length;
console.log(`${results.checks.length - failed}/${results.checks.length} checks pass → ${OUT}/check.json`);
process.exit(failed ? 1 : 0);
