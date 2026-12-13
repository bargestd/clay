// Phase E's check (PROMPT §13 Phase E, E4): cages and layering, through the wasm the worker runs (WardrobeStack,
// WardrobeGarment's fit_over, cages, cover and tucked_under; wardrobe_layer_clearance).
//   node tools/human/wardrobe/checks/e.mjs
// The shirt and trousers of the procedural test garments, and over them a jumper (mid) and a jacket (outer, loose, down
// past the trousers' waist; test_garments.mjs layerGarments), each modelled on the bare body, so worn over the others
// each passes through them until the stack fit lifts it. Every one bound and its weights transferred on its band's
// reference. Then:
// 1. the cages (E1): each garment's covered cage vertices and its inner and outer cage on the adult reference; the
//    outer at least ε out from the inner where covered, both the body cage elsewhere;
// 2. the stack (E2): on 4 bodies, the shirt tucked (shirt, trousers, jumper, jacket) and untucked (trousers, shirt,
//    jumper, jacket), fitted in that order over the stack. Each pair's clearance (wardrobe_layer_clearance: the upper
//    garment's height over the skin less the lower's outermost crossing) at rest, in the street rest and over Phase
//    D's 9 poses at the editor level (8 influences, the correctives). A pair is inside where the clearance is negative:
//    at most §14's 0.5 % of the upper's measured vertices at rest and in the street rest, 2 % over the poses. The same
//    garments fitted each alone on the body, the baseline. Each layer's penetration into the body, its strain, the
//    time; deterministic;
// 3. the tuck (E3): the tucked shirt's triangles inside the trousers hidden, none above the waistband (give or take a
//    cage triangle), and most of what is below it;
// 4. pictures: slices through the stack at the chest, the waist and the hip, alone against stacked; the stack worn,
//    layer by layer, and posed, cloth inside the layer under it in red; tucked against untucked.
// Writes docs/adam/wardrobe/phase-e/check.json and the sheets there. Exit 1 if a check fails.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { performance } from 'node:perf_hooks';
import { here } from '../../../clay.mjs';
import { bodies, references, PACK, OUT_DOCS, render, bodyMesh, sheet, png, image, quantile } from '../lib.mjs';
import { testGarments, layerGarments } from '../test_garments.mjs';

const js = await import(new URL(`file://${here('src/wasm/human/accra_human.js')}`).href);
js.initSync({ module: readFileSync(here('src/wasm/human/accra_human_bg.wasm')) });

const OUT = `${OUT_DOCS}/phase-e`;
mkdirSync(OUT, { recursive: true });
const results = { date: new Date().toISOString().slice(0, 10), checks: [], cages: [], pairs: [], fits: [], tuck: [], timing: {} };
const check = (name, ok, note = '') => {
  results.checks.push({ name, ok: !!ok, note });
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${note ? `: ${note}` : ''}`);
};
if (typeof js.WardrobeStack !== 'function') { check('the wasm has Phase E\'s exports', false, 'run npm run wasm'); process.exit(1); }
const REG = JSON.parse(readFileSync(here('src/human/wardrobe/format/registry.json'), 'utf8'));
const REST_MAX = REG.fit.penetrationRest ?? 0.005, ROM_MAX = REG.fit.penetrationRom ?? 0.02;
const median = (a) => quantile(a, 0.5);
const hash = (f) => createHash('sha256').update(Buffer.from(f.buffer, f.byteOffset, f.byteLength)).digest('hex').slice(0, 16);
const pct = (x) => `${(100 * x).toFixed(2)} %`;

// ---- the body maker (Phase D's): the pack's Human, its rig, the body's DNA as wardrobe_bodies.rs writes it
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
const DNA = {
  'adult thin F': '"age":30,"sex":0,"weight":0.1', 'adult heavy M': '"age":30,"sex":1,"weight":1,"bodyFat":0.9',
  'teen 14y M': '"age":14,"sex":1', '6y M': '"age":6,"sex":1',
};
const TARGETS = { adult: ['adult heavy M', 'adult thin F'], teen: ['teen 14y M'], child: ['6y M'] };
const all = bodies();
const refs = references();
const posOf = (label) => { const b = all.find((x) => x.label === label); if (!b) throw new Error(`no body ${label}`); return b.pos; };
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
// Phase D's poses (rom_sheet's conventions: forward [-1,0,0], sideways [0,0,1])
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
const OUTFITS = { tucked: ['shirt', 'trousers', 'jumper', 'jacket'], untucked: ['trousers', 'shirt', 'jumper', 'jacket'] };
const lmJson = (b) => JSON.stringify(Object.fromEntries(Object.entries(b.landmarks).filter(([, p]) => p).map(([k, p]) => [k, Array.from(p)])));

// ---- every garment bound and its weights transferred on its band's reference
const G = {}; // band → name → {g, X, regions}
for (const band of Object.keys(TARGETS)) {
  const ref = refs[band];
  G[band] = {};
  const list = [...testGarments(ref, band).filter((x) => x.name === 'shirt' || x.name === 'trousers'), ...layerGarments(ref, band)];
  for (const g of list) {
    const scaled = Uint8Array.from(g.rigidGroups.filter((r) => r.mode === 'rigidScaled').map((r) => r.id));
    const pinned = Uint32Array.from(g.openings.flatMap((o) => o.loopVertexIds));
    const X = new js.WardrobeGarment(g.mesh.positions, g.mesh.indices, g.mesh.vertexGroup, scaled, pinned, g.category, g.fitTemplate);
    W.set(ref.pos);
    X.bind(W, true);
    X.transfer_skin(W, R, lmJson(ref));
    G[band][g.name] = { g, X, regions: X.regions() };
  }
  // E3 at import: the trousers' body hide mask (Phase F's) on the reference, and the shirt's triangles over it
  const t = G[band].trousers, s = G[band].shirt, loops = t.g.openings.map((o) => o.loopVertexIds);
  W.set(ref.pos);
  const covered = t.X.hide(W, t.g.mesh.positions, Uint32Array.from(loops.flat()), Uint32Array.from(loops.map((l) => l.length)));
  s.tuck = s.X.tucked_under(W, s.g.mesh.positions, covered);
}
const bitOf = (m, i) => (m[i >>> 5] >>> (i & 31)) & 1;
/** the vertices a tucked top leaves undrawn (every triangle of theirs hidden) */
function undrawn(x, tucked) {
  const T = x.g.mesh.indices, n = T.length / 3, any = new Uint8Array(x.g.mesh.positions.length / 3), shown = new Uint8Array(any.length);
  if (!tucked || !x.tuck) return shown;
  for (let t = 0; t < n; t++) for (let k = 0; k < 3; k++) { any[T[3 * t + k]] = 1; if (!bitOf(x.tuck, t)) shown[T[3 * t + k]] = 1; }
  return any.map((a, v) => a && !shown[v]);
}

// ---- 1. the cages on the adult reference
{
  const ref = refs.adult;
  W.set(ref.pos);
  let bad = 0;
  for (const [name, x] of Object.entries(G.adult)) {
    const stack = new js.WardrobeStack(W);
    x.X.fit_over(W, stack, true);
    const cover = x.X.cover(W), c = x.X.cages(W), cv = cover.length, eps = REG.templates[x.g.fitTemplate].epsilon;
    let covered = 0, thick = [];
    for (let k = 0; k < cv; k++) {
      const d = Math.hypot(c[3 * cv + 3 * k] - c[3 * k], c[3 * cv + 3 * k + 1] - c[3 * k + 1], c[3 * cv + 3 * k + 2] - c[3 * k + 2]);
      if (cover[k]) { covered++; thick.push(d); if (d < eps - 1e-6) bad++; } else if (d !== 0) bad++;
    }
    const h = stack.heights();
    results.cages.push({ garment: name, layer: x.g.layer, covered, cageVertices: cv, thickMedianMm: median(thick) * 1000, outerMaxMm: Math.max(...h) * 1000 });
    stack.free();
  }
  check('the cages: each garment\'s inner and outer cage on the body cage\'s ids, the outer at least ε out where it covers, the body cage elsewhere', bad === 0,
    results.cages.map((r) => `${r.garment} ${r.covered} of ${r.cageVertices} vertices, ${r.thickMedianMm.toFixed(1)} mm apart (median), the stack up to ${r.outerMaxMm.toFixed(0)} mm`).join('; '));
}

// ---- 2. the stack on the bodies
const fitMs = { alone: [], over: [], outfit: [] };
const keep = {}; // pictures: label → {band, bind, variants: {tucked: {rest, alone, inside: {state: {name: Uint8Array}}, poses}}}
const PICTURE_POSES = ['arms up 150', 'squat', 'sprint 55/25'];
let deterministic = true;
/** each upper garment's clearance over each garment under it in `order` (what is drawn of each); its vertices inside
 * any of them */
function pairs(order, P, band, tucked) {
  const out = [], inside = {};
  for (let j = 1; j < order.length; j++) {
    const up = G[band][order[j]], flags = new Uint8Array(P[order[j]].length / 3), off = undrawn(up, tucked);
    for (let i = 0; i < j; i++) {
      const lo = G[band][order[i]];
      const c = js.wardrobe_layer_clearance(W, P[order[i]], lo.X.drawn(), lo.regions, P[order[j]], up.regions);
      let n = 0, bad = 0, worst = 0;
      for (let v = 0; v < c.length; v++) if (!off[v] && !Number.isNaN(c[v])) { n++; if (c[v] < 0) { bad++; flags[v] = 1; worst = Math.min(worst, c[v]); } }
      if (n >= 20) out.push({ lower: order[i], upper: order[j], measured: n, inside: bad, share: bad / n, worstMm: worst * 1000 });
    }
    inside[order[j]] = flags;
  }
  return { out, inside };
}
for (const [band, labels] of Object.entries(TARGETS)) {
  for (const label of labels) {
    const street = setBody(label), bind = posOf(label);
    keep[label] = { band, bind, street, variants: {} };
    for (const [variant, order] of Object.entries(OUTFITS)) {
      const pic = (keep[label].variants[variant] = { inside: {}, poses: {} }), tucked = variant === 'tucked';
      G[band].shirt.X.set_tucked(tucked ? G[band].shirt.tuck : new Uint32Array());
      // alone: each fitted to the body only
      W.set(bind);
      const alone = {};
      const aloneFail = {};
      for (const n of order) {
        const t = performance.now();
        alone[n] = G[band][n].X.fit(W, true);
        fitMs.alone.push(performance.now() - t);
        aloneFail[n] = +(JSON.parse(G[band][n].X.report(W)).fitStrainFailArea * 100).toFixed(3);
      }
      const a = pairs(order, alone, band, tucked);
      for (const p of a.out) results.pairs.push({ band, body: label, variant, state: 'alone, at rest', ...p });
      pic.alone = alone;
      pic.insideAlone = a.inside;
      // over the stack, in the outfit's order
      const stack = new js.WardrobeStack(W), P = {};
      let outfitMs = 0;
      for (const n of order) {
        const t = performance.now();
        P[n] = G[band][n].X.fit_over(W, stack, true);
        const ms = performance.now() - t;
        outfitMs += ms;
        fitMs.over.push(ms);
        const r = JSON.parse(G[band][n].X.report(W));
        results.fits.push({ band, body: label, variant, garment: n, ms: +ms.toFixed(2), aloneStrainFailAreaPct: aloneFail[n], push: JSON.parse(G[band][n].X.pushed()), liftMaxMm: +(Math.max(...G[band][n].X.lifted()) * 1000).toFixed(1), insidePct: +(r.penetration * 100).toFixed(3),
          strainFailAreaPct: +(r.fitStrainFailArea * 100).toFixed(3), strainWarnAreaPct: +(r.fitStrainWarnArea * 100).toFixed(2), strainP99: +r.fitStrainP99.toFixed(3) });
      }
      stack.free();
      fitMs.outfit.push(outfitMs);
      if (label === 'adult heavy M' && variant === 'tucked') {
        // determinism: the stack again, the same bytes
        const s2 = new js.WardrobeStack(W);
        for (const n of order) if (hash(G[band][n].X.fit_over(W, s2, true)) !== hash(P[n])) deterministic = false;
        s2.free();
      }
      const r = pairs(order, P, band, tucked);
      for (const p of r.out) results.pairs.push({ band, body: label, variant, state: 'rest', ...p });
      pic.rest = P;
      pic.inside.rest = r.inside;
      if (tucked) pic.tucked = G[band].shirt.tuck;
      // the street rest: each reposed, then layered there in the outfit's order (once a body, not a frame)
      const S = {};
      W.set(bind);
      for (const n of order) G[band][n].X.repose(W, H, P[n]);
      W.set(street);
      const ss = new js.WardrobeStack(W);
      for (const n of order) { S[n] = G[band][n].X.layer_street(W, ss); results.fits.find((x) => x.body === label && x.variant === variant && x.garment === n).streetPush = JSON.parse(G[band][n].X.pushed()); }
      ss.free();
      const s = pairs(order, S, band, tucked);
      for (const p of s.out) results.pairs.push({ band, body: label, variant, state: 'street rest', ...p });
      pic.street = S;
      pic.inside.street = s.inside;
      // the poses
      for (const [pname, turns] of POSES) {
        const m = js.wardrobe_street_pose(H, JSON.stringify(turns));
        H.pose(m, 2);
        const body2 = js.wardrobe_body_pose(H, m, 2);
        W.set(body2);
        const Q = {};
        for (const n of order) Q[n] = G[band][n].X.pose(H, m, 0, true);
        const q = pairs(order, Q, band, tucked);
        for (const p of q.out) results.pairs.push({ band, body: label, variant, state: pname, ...p });
        if (PICTURE_POSES.includes(pname)) pic.poses[pname] = { body: body2, P: Q, inside: q.inside };
      }
    }
    console.log(`     ${label}: 2 outfits × ${2 + POSES.length} states`);
  }
}
results.timing = { fitAloneMsMedian: median(fitMs.alone), fitOverMsMedian: median(fitMs.over), fitOverMsMax: Math.max(...fitMs.over), outfitMsMedian: median(fitMs.outfit), outfitMsMax: Math.max(...fitMs.outfit) };
{
  const at = (f) => results.pairs.filter(f);
  const worst = (a) => a.reduce((m, x) => (x.share > m.share ? x : m), { share: -1 });
  const line = (a) => { const w = worst(a); return `${a.length} pairs; the worst ${pct(w.share)} (${w.upper} over ${w.lower}, ${w.body}, ${w.variant}${w.state !== 'rest' && w.state !== 'street rest' && w.state !== 'alone, at rest' ? `, ${w.state}` : ''}), ${w.worstMm.toFixed(1)} mm deep`; };
  const alone = at((x) => x.state === 'alone, at rest');
  console.log(`     each fitted alone on the body (the baseline): ${line(alone)}; ${alone.filter((x) => x.share > REST_MAX).length} over ${pct(REST_MAX)}`);
  for (const s of ['rest', 'street rest']) {
    const a = at((x) => x.state === s), over = a.filter((x) => x.share > REST_MAX);
    check(`no layer inside the one under it ${s === 'rest' ? 'at rest' : 'in the street rest'} (at most ${pct(REST_MAX)} of a garment's vertices over it)`, over.length === 0, `${line(a)}${over.length ? `; ${over.length} over` : ''}`);
  }
  const rom = at((x) => !['alone, at rest', 'rest', 'street rest'].includes(x.state)), over = rom.filter((x) => x.share > ROM_MAX);
  check(`over the range of motion, at most ${pct(ROM_MAX)} of a garment's vertices inside the layer under it (editor level)`, over.length === 0,
    `${line(rom)}; ${over.length} of ${rom.length} over${over.length ? `: ${[...new Set(over.map((x) => `${x.state} (${x.upper} over ${x.lower})`))].slice(0, 6).join(', ')}` : ''}`);
  const worstBy = (k) => results.fits.reduce((m, x) => (x[k] > m[k] ? x : m), { [k]: -1 });
  const bw = worstBy('insidePct');
  check(`each layer stays out of the body at rest (at most ${pct(REST_MAX)}, Phase C's gate)`, bw.insidePct <= REST_MAX * 100, `the worst ${bw.insidePct} % (${bw.garment}, ${bw.body}, ${bw.variant})`);
  // §8: "the importer warns when a garment's thickness would push the outer layers beyond the strain thresholds". The
  // stacked fit's own strain (Phase C's measure, ADR-0019) is that warning, read against the same garment fitted alone
  const sf = worstBy('strainFailAreaPct'), sw = worstBy('strainWarnAreaPct');
  const warned = results.fits.filter((x) => x.strainFailAreaPct > REST_MAX * 100);
  results.strainWarnings = warned.map((x) => ({ garment: x.garment, body: x.body, variant: x.variant, alonePct: x.aloneStrainFailAreaPct, stackedPct: x.strainFailAreaPct }));
  console.log(`     §8's warning, the stack's strain: ${warned.length} of ${results.fits.length} fits past ${pct(REST_MAX)} of their area over strainFail (${REG.fit.strainFail}): ${[...new Set(warned.map((x) => x.garment))].join(', ') || 'none'}; the worst ${sf.strainFailAreaPct} % (${sf.garment}, ${sf.body}, ${sf.variant}; alone ${sf.aloneStrainFailAreaPct} %); past strainWarn at most ${sw.strainWarnAreaPct} %`);
  const lift = {};
  for (const x of results.fits) lift[x.garment] = Math.max(lift[x.garment] ?? 0, x.liftMaxMm);
  console.log(`     the lift at most: ${Object.entries(lift).map(([k, v]) => `${k} ${v.toFixed(0)} mm`).join(', ')}`);
  const pushed = (k) => { const a = results.fits.map((x) => x[k]).filter(Boolean); return `${Math.max(...a.map((x) => x.pushed))} vertices at most, ${(Math.max(...a.map((x) => x.most)) * 1000).toFixed(1)} mm the most`; };
  console.log(`     the push-out: over the fit ${pushed('push')}; in the street rest ${pushed('streetPush')}`);
  check('the stack fit is deterministic (the same bytes again)', deterministic);
  const T = results.timing;
  check('an outfit of four layers fitted within §14\'s 40 ms (an outfit of six; shoes and a hat attach, not stack)', T.outfitMsMedian <= 40,
    `${T.outfitMsMedian.toFixed(1)} ms median, ${T.outfitMsMax.toFixed(1)} ms the most; a garment alone ${T.fitAloneMsMedian.toFixed(1)} ms median, over the stack ${T.fitOverMsMedian.toFixed(1)} ms median (§14's 8 ms is a garment alone)`);
}

// ---- 3. the tuck on each band's reference
{
  const bad = [];
  for (const band of Object.keys(TARGETS)) {
    const ref = refs[band], s = G[band].shirt, t = G[band].trousers, m = s.tuck, T = s.g.mesh.indices, P = s.g.mesh.positions, nt = T.length / 3;
    const waist = t.g.openings.find((o) => o.name === 'waist').loopVertexIds.map((v) => t.g.mesh.positions[3 * v + 1]);
    const top = Math.max(...waist), low = Math.min(...waist), scale = Math.max(...Array.from({ length: ref.pos.length / 3 }, (_, v) => ref.pos[3 * v + 1])) / 1.7;
    let hidden = 0, highest = -Infinity, below = 0, belowHidden = 0;
    for (let i = 0; i < nt; i++) {
      const ys = [0, 1, 2].map((k) => P[3 * T[3 * i + k] + 1]);
      if (bitOf(m, i)) { hidden++; highest = Math.max(highest, ...ys); }
      if (Math.max(...ys) < low - 0.08 * scale) { below++; if (bitOf(m, i)) belowHidden++; }
    }
    results.tuck.push({ band, hidden, triangles: nt, highestUnderWaistbandTopMm: +((top - highest) * 1000).toFixed(1), belowHidden, below });
    if (highest > top || belowHidden < 0.9 * below) bad.push(band);
  }
  check('the tuck: the tucked shirt hidden inside the trousers, a strip under the waistband drawn (the trousers\' hide margin and slit), nothing above it hidden, at least 90 % of it 8 cm below hidden', bad.length === 0,
    results.tuck.map((r) => `${r.band} ${r.hidden} of ${r.triangles} triangles, the highest ${r.highestUnderWaistbandTopMm.toFixed(0)} mm under the waistband's top, ${r.belowHidden} of ${r.below} below it`).join('; '));
}

// ---- 4. pictures
const COL = { shirt: [236, 236, 232], trousers: [120, 92, 70], jumper: [92, 140, 96], jacket: [52, 62, 92] };
const RED = [220, 40, 30];
function cloth(band, n, P, flags, hidden) {
  const g = G[band][n].g, T = g.mesh.indices, nt = T.length / 3, base = COL[n];
  const tri = [], c = [];
  for (let t = 0; t < nt; t++) {
    if (hidden && (hidden[t >>> 5] >>> (t & 31)) & 1) continue;
    tri.push(T[3 * t], T[3 * t + 1], T[3 * t + 2]);
    c.push(...(flags && (flags[T[3 * t]] || flags[T[3 * t + 1]] || flags[T[3 * t + 2]]) ? RED : base));
  }
  return { pos: P, tri, color: Uint8Array.from(c) };
}
function frameOf(arrs) {
  let lo = Infinity, hi = -Infinity, xl = Infinity, xh = -Infinity;
  for (const P of arrs) for (let v = 0; v < P.length; v += 3) { lo = Math.min(lo, P[v + 1]); hi = Math.max(hi, P[v + 1]); xl = Math.min(xl, P[v]); xh = Math.max(xh, P[v]); }
  return { cx: (xl + xh) / 2, cy: (lo + hi) / 2, h: Math.max(hi - lo, (xh - xl) * 1.6) * 1.08 };
}
const bm = (band, pos) => bodyMesh({ ...refs[band], pos });
/** a horizontal slice at height y through meshes [{pos, tri, color}], drawn as lines in a square picture */
function slice(meshes, y, size = 170, span = null) {
  const segs = meshes.map((m) => {
    const out = [], P = m.pos, T = m.tri;
    for (let t = 0; t < T.length; t += 3) {
      const p = [0, 1, 2].map((k) => [P[3 * T[t + k]], P[3 * T[t + k] + 1], P[3 * T[t + k] + 2]]), q = [];
      for (let k = 0; k < 3; k++) {
        const a = p[k], b = p[(k + 1) % 3];
        if ((a[1] - y) * (b[1] - y) < 0) { const s = (y - a[1]) / (b[1] - a[1]); q.push([a[0] + s * (b[0] - a[0]), a[2] + s * (b[2] - a[2])]); }
      }
      if (q.length === 2) out.push(q);
    }
    return out;
  });
  let xl = Infinity, xh = -Infinity, zl = Infinity, zh = -Infinity;
  for (const s of segs[0]) for (const [x, z] of s) { xl = Math.min(xl, x); xh = Math.max(xh, x); zl = Math.min(zl, z); zh = Math.max(zh, z); }
  const cx = (xl + xh) / 2, cz = (zl + zh) / 2, half = span ?? Math.max(xh - xl, zh - zl) * 0.62;
  const img = image(size, size), k = size / (2 * half);
  segs.forEach((ss, mi) => {
    const c = meshes[mi].color;
    for (const [[x0, z0], [x1, z1]] of ss) {
      const n = Math.ceil(Math.hypot(x1 - x0, z1 - z0) * k * 2) + 1;
      for (let i = 0; i <= n; i++) {
        const x = Math.round(size / 2 + (x0 + (x1 - x0) * (i / n) - cx) * k), z = Math.round(size / 2 - (z0 + (z1 - z0) * (i / n) - cz) * k);
        if (x >= 0 && z >= 0 && x < size && z < size) img.px.set(c, 3 * (z * size + x));
      }
    }
  });
  return img;
}
{
  // slices: alone against stacked, at the chest, the waist and the hip (the tucked outfit at rest)
  const rows = [];
  for (const [label, k] of Object.entries(keep)) {
    const v = k.variants.tucked, band = k.band, ref = refs[band], L = ref.landmarks;
    const ys = [['CHEST', (L['armpit.L'][1] + L['armpit.R'][1]) / 2 - 0.04 * (L.neckBase[1] / 1.45)], ['WAIST', (L['waist.L'][1] + L['waist.R'][1]) / 2], ['HIP', (L['hip.L'][1] + L['hip.R'][1]) / 2]];
    // the bind body's landmarks: the reference's moved by the body's own (each band's bodies share the topology, so
    // the heights come from the body itself)
    const bodyY = (name) => { const r = ref.landmarks[name]; return r ? r[1] : 0; }; void bodyY;
    const row = [];
    for (const [what, P] of [['ALONE', v.alone], ['STACKED', v.rest]]) {
      for (const [where, y0] of ys) {
        const y = y0 * (Math.max(...Array.from({ length: k.bind.length / 3 }, (_, i) => k.bind[3 * i + 1])) / Math.max(...Array.from({ length: ref.pos.length / 3 }, (_, i) => ref.pos[3 * i + 1])));
        row.push({ img: slice([{ pos: k.bind, tri: ref.tri, color: [150, 110, 90] }, ...OUTFITS.tucked.map((n) => ({ pos: P[n], tri: G[band][n].g.mesh.indices, color: COL[n].map((x) => Math.max(0, x - 40)) }))], y), label: `${what} ${where}` });
      }
    }
    rows.push(row);
  }
  png(`${OUT}/slices.png`, sheet(rows, 'PHASE E: SLICES, EACH ALONE AND STACKED. SHIRT, TROUSERS, JUMPER, JACKET'));
  // the stack worn: layer by layer, then posed; red, cloth inside the layer under it
  const wrows = [];
  for (const [label, k] of Object.entries(keep)) {
    const v = k.variants.tucked, band = k.band, fr = frameOf([k.bind]), row = [];
    for (let upto = 2; upto <= 4; upto++) {
      const order = OUTFITS.tucked.slice(0, upto);
      row.push({ img: render([bm(band, k.bind), ...order.map((n) => cloth(band, n, v.rest[n], v.inside.rest[n], n === 'shirt' ? v.tucked : null))], { w: 130, h: 220, frame: fr }), label: ['', '', 'SHIRT+TR', '+JUMPER', '+JACKET'][upto] });
    }
    row.push({ img: render([bm(band, k.street), ...OUTFITS.tucked.map((n) => cloth(band, n, v.street[n], v.inside.street[n], n === 'shirt' ? v.tucked : null))], { w: 130, h: 220, yaw: 60, frame: frameOf([k.street]) }), label: 'REST 60' });
    for (const pn of PICTURE_POSES) {
      const p = v.poses[pn];
      row.push({ img: render([bm(band, p.body), ...OUTFITS.tucked.map((n) => cloth(band, n, p.P[n], p.inside[n], n === 'shirt' ? v.tucked : null))], { w: 130, h: 220, yaw: pn === 'arms up 150' ? 0 : 60, frame: frameOf([p.body]) }), label: pn.split(' ')[0].toUpperCase() });
    }
    // the stack alone: each fitted only to the body
    row.push({ img: render([bm(band, k.bind), ...OUTFITS.tucked.map((n) => cloth(band, n, v.alone[n], v.insideAlone[n], n === 'shirt' ? v.tucked : null))], { w: 130, h: 220, frame: fr }), label: 'ALONE' });
    wrows.push(row);
  }
  png(`${OUT}/stack.png`, sheet(wrows, 'PHASE E: THE STACK, LAYER BY LAYER AND POSED. RED, INSIDE THE LAYER UNDER IT'));
  // tucked against untucked: the shirt and trousers, front and side
  const trows = [];
  for (const [label, k] of Object.entries(keep)) {
    const band = k.band, fr = frameOf([k.bind]), row = [];
    for (const variant of ['tucked', 'untucked']) {
      const v = k.variants[variant], order = OUTFITS[variant].slice(0, 2);
      for (const yaw of [0, 90]) row.push({ img: render([bm(band, k.bind), ...order.map((n) => cloth(band, n, v.rest[n], v.inside.rest[n], n === 'shirt' && variant === 'tucked' ? v.tucked : null))], { w: 130, h: 220, yaw, frame: fr }), label: `${variant.toUpperCase()} ${yaw}` });
    }
    trows.push(row);
  }
  png(`${OUT}/tuck.png`, sheet(trows, 'PHASE E: THE SHIRT TUCKED AND UNTUCKED'));
}

writeFileSync(`${OUT}/check.json`, JSON.stringify(results, null, 1));
const failed = results.checks.filter((c) => !c.ok).length;
console.log(`${results.checks.length - failed} of ${results.checks.length} checks pass; ${OUT}`);
process.exit(failed ? 1 : 0);
