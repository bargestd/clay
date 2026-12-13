// The Wardrobe's check runner (PROMPT §13, tasks 0.3 and 0.5): numbers and pictures.
//   node tools/human/wardrobe/check.mjs [--out <dir>]
// 1. the crate's wardrobe module, through the built wasm (npm run wasm): the generator version, the age bands, the
//    minors rule;
// 2. the procedural test garments on each band's reference body: written to .cache/human/wardrobe/test-garments/<band>/
//    (OBJ + JSON sidecar, the importer's future input), measured (closed shells, components, openings, rigid groups,
//    clearance off the skin, nothing inside it, the legs apart, the heel's ground), and drawn;
// 3. docs/adam/wardrobe/phase-0/check.json and the sheets there. Exit 1 if a check fails.
// Every body in every picture wears the built-in base layer (W12).
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { here } from '../../clay.mjs';
import {
  references, BANDS, REFERENCE_AGE, CACHE, OUT_DOCS, closed, components, clearance, quantile, writeObj,
  render, bodyMesh, bodyFrame, sheet, png, text, vget,
} from './lib.mjs';
import { testGarments, BAND_DETAIL } from './test_garments.mjs';

const argv = process.argv.slice(2);
const OUT = argv.includes('--out') ? argv[argv.indexOf('--out') + 1] : `${OUT_DOCS}/phase-0`;
const results = { date: new Date().toISOString().slice(0, 10), checks: [], garments: [] };
const check = (name, ok, note = '') => {
  results.checks.push({ name, ok, note });
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${note ? `: ${note}` : ''}`);
};

// ---- 1. the wasm
const js = await import(new URL(`file://${here('src/wasm/human/accra_human.js')}`).href);
js.initSync({ module: readFileSync(here('src/wasm/human/accra_human_bg.wasm')) });
if (typeof js.wardrobe_gen_version !== 'function') {
  check('the wasm has the wardrobe module', false, 'no wardrobe_* exports: run npm run wasm');
  process.exit(1);
}
const crateSrc = readFileSync(here('wasm/accra-human/src/wardrobe/mod.rs'), 'utf8');
check('the wasm is built from the crate as it is', js.wardrobe_gen_version() === +/GEN_VERSION: u32 = (\d+)/.exec(crateSrc)[1], `GEN_VERSION ${js.wardrobe_gen_version()}`);
check('the age bands: infant 0–2, child 3–9, teen 10–17, adult 18+',
  [[0, 0], [2.5, 0], [3, 1], [9.9, 1], [10, 2], [17.9, 2], [18, 3], [90, 3]].every(([a, b]) => js.wardrobe_age_band(a) === b)
  && BANDS.every((b, i) => js.wardrobe_age_band(REFERENCE_AGE[b]) === i));
check('every minor wears the base layer (W12)', [0, 1, 6, 14, 17.99].every((a) => js.wardrobe_base_layer_required(a))
  && ![18, 30, 80].some((a) => js.wardrobe_base_layer_required(a)) && js.wardrobe_base_layer_required(NaN), 'NaN counts as a minor');

/** a frame round a set of points (x, y, z flat), 2:3 like the tiles, with a margin */
const boxFrame = (A, margin = 1.25) => {
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (let i = 0; i < A.length; i += 3) { x0 = Math.min(x0, A[i]); x1 = Math.max(x1, A[i]); y0 = Math.min(y0, A[i + 1]); y1 = Math.max(y1, A[i + 1]); }
  return { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, h: Math.max(y1 - y0, (x1 - x0) * 1.5) * margin };
};

// ---- 2. the garments
const refs = references();
const tiles = Object.fromEntries(BANDS.map((b) => [b, []]));
const PALETTE = { cloth: [92, 122, 160], upper: [70, 70, 78], brim_rigid: [180, 70, 60], button_rigid: [230, 200, 90], frame_rigid: [40, 40, 44], sole_rigid: [235, 235, 230], heel_rigid: [150, 110, 80] };
const CLOTH = { shirt: [92, 122, 160], trousers: [62, 66, 82], cap: [70, 110, 90] };
const faceColours = (g, cloth = CLOTH[g.name] ?? PALETTE.cloth) => {
  const c = new Uint8Array(g.mesh.indices.length);
  for (const p of g.mesh.parts) {
    const col = p.material === 'cloth' ? cloth : PALETTE[p.material] ?? [120, 120, 120];
    for (let t = p.first; t < p.first + p.count; t++) c.set(col, t * 3);
  }
  return c;
};

for (const band of BANDS) {
  const b = refs[band];
  const frame = bodyFrame(b);
  const garments = testGarments(b, band);
  for (const g of garments) {
    const { positions: P, indices: T, parts } = g.mesh, nv = P.length / 3;
    const dir = `${CACHE}/wardrobe/test-garments/${band}`;
    writeObj(`${dir}/${g.name}.obj`, { positions: P, indices: T, groups: parts, comment: `${g.name} (${g.category}) on the ${band} reference body: Adam procedural test garment, CC0` });
    const manifest = {
      schemaVersion: 0, id: `test/${band}/${g.name}`, name: `test ${g.name}`, version: '0', category: g.category, layer: g.layer,
      ageBands: g.ageBands, fitTemplate: g.fitTemplate, authoredOn: { band, bodyBundleVersion: 'Adam pack (wardrobe-bodies.bin)' },
      options: {}, rigidGroups: g.rigidGroups, openings: g.openings, tintSlots: [{ name: 'main', materialIndex: 0, default: [0.36, 0.48, 0.63] }],
      materials: [...new Set(parts.map((p) => p.material))].map((m) => ({ name: m })), simulation: 'none',
      license: g.licence, ...(g.heel ? { heel: g.heel } : {}), ...(g.eyewear ? { eyewear: g.eyewear } : {}),
      parts: parts.map(({ name, material, rigid, first, count }) => ({ name, material, rigid, firstTriangle: first, triangles: count })),
    };
    writeFileSync(`${dir}/${g.name}.json`, JSON.stringify(manifest, null, 1) + '\n');

    // the numbers
    const comps = components(nv, T);
    const cl = clearance(P, b);
    let inside = 0;
    for (const x of cl) if (x < 0) inside++;
    const row = {
      band, garment: g.name, category: g.category, vertices: nv, triangles: T.length / 3, closed: closed(T), components: comps.count,
      rigidGroups: g.rigidGroups.length, openings: g.openings.length,
      clearanceMm: { min: +(quantile(cl, 0) * 1000).toFixed(2), p5: +(quantile(cl, 0.05) * 1000).toFixed(2), median: +(quantile(cl, 0.5) * 1000).toFixed(2) },
      insidePct: +((100 * inside) / nv).toFixed(3),
    };
    const tag = `${band} ${g.name}`;
    check(`${tag}: closed (every edge in two triangles)`, row.closed);
    check(`${tag}: nothing inside the body`, inside === 0, `${inside} of ${nv} vertices; clearance min ${row.clearanceMm.min} mm, median ${row.clearanceMm.median} mm`);
    if (g.expect.openings !== undefined) check(`${tag}: ${g.expect.openings} openings`, g.openings.length === g.expect.openings, g.openings.map((o) => `${o.name} (${o.loopVertexIds.length})`).join(', '));
    if (g.expect.components !== undefined) check(`${tag}: ${g.expect.components} components`, comps.count === g.expect.components, `${comps.count}`);
    if (g.expect.buttons) {
      check(`${tag}: ${g.expect.buttons} buttons, ${(BAND_DETAIL[band].buttonRadius * 2000).toFixed(0)} mm across, each its own component and rigid group`,
        g.rigidGroups.filter((r) => r.name.startsWith('button.')).length === g.expect.buttons && comps.count === 1 + g.expect.buttons, `${comps.count} components`);
    }
    if (g.category.startsWith('bottom.')) {
      // the legs apart: below the crotch the garment is two tubes, with a gap between them
      const below = [];
      for (let i = 0; i < T.length; i += 3) if ([0, 1, 2].every((k) => P[T[i + k] * 3 + 1] < g.crotchY - 0.02)) below.push(T[i], T[i + 1], T[i + 2]);
      const lc = components(nv, below), used = new Set(below), roots = new Set([...used].map((v) => lc.id[v]));
      let gap = Infinity;
      const L = [...used].filter((v) => P[v * 3] > 0), R = [...used].filter((v) => P[v * 3] <= 0);
      for (let i = 0; i < L.length; i += 3) for (let j = 0; j < R.length; j += 3) {
        const d = Math.hypot(P[L[i] * 3] - P[R[j] * 3], P[L[i] * 3 + 1] - P[R[j] * 3 + 1], P[L[i] * 3 + 2] - P[R[j] * 3 + 2]);
        if (d < gap) gap = d;
      }
      row.legGapMm = +(gap * 1000).toFixed(1);
      check(`${tag}: the legs are separate below the crotch`, roots.size === 2 && gap > 0.002, `${roots.size} tubes, ${row.legGapMm} mm apart (sampled)`);
    }
    if (g.heel) {
      let lo = Infinity;
      for (let v = 1; v < P.length; v += 3) lo = Math.min(lo, P[v]);
      row.heel = g.heel;
      check(`${tag}: a ${(g.heel.heelHeight * 100).toFixed(0)} cm heel to the ground, separate sole and heel`, Math.abs(lo - g.groundY) < 1e-4
        && g.rigidGroups.filter((r) => /^(sole|heel)\./.test(r.name)).length === 4, `ball ${(g.heel.ballSoleThickness * 1000).toFixed(1)} mm`);
    }
    if (g.eyewear) {
      const e = g.eyewear, ok = ['bridgeAnchor', 'hingeL', 'hingeR', 'templeTipL', 'templeTipR'].every((k) => e[k] >= 0 && e[k] < nv);
      const hl = vget(P, e.hingeL), hr = vget(P, e.hingeR);
      row.eyewear = { ...e, hingeSpanMm: +(Math.hypot(hl[0] - hr[0], hl[1] - hr[1], hl[2] - hr[2]) * 1000).toFixed(1) };
      check(`${tag}: a front and two hinged temples, each a rigid group`, ok && g.rigidGroups.length === 3, `hinges ${row.eyewear.hingeSpanMm} mm apart`);
    }
    results.garments.push(row);

    // the pictures: front and three-quarter, the body wearing the base layer
    const meshes = [bodyMesh(b), { pos: P, tri: T, color: faceColours(g) }];
    // tops and bottoms: the whole body; the head's and the feet's garments: framed on the garment and what it sits on
    const focus = g.category === 'eyewear' || g.category === 'headwear.hat'
      ? boxFrame([...P, ...b.landmarks.crown, ...b.landmarks.neckBase, ...b.landmarks['earTop.L'], ...b.landmarks['earTop.R']])
      : g.category === 'footwear' ? boxFrame([...P, ...b.landmarks['ankle.L'], ...b.landmarks['ankle.R']], 1.5) : frame;
    tiles[band].push({ g, front: render(meshes, { frame: focus, yaw: 0 }), side: render(meshes, { frame: focus, yaw: 35 }) });
  }
  // the band's outfit, worn together
  const pick = (n) => garments.find((g) => g.name === n);
  const outfit = [bodyMesh(b), ...['shirt', 'trousers', 'cap', 'glasses', 'shoes'].map((n) => ({ pos: pick(n).mesh.positions, tri: pick(n).mesh.indices, color: faceColours(pick(n)) }))];
  tiles[band].outfit = [render(outfit, { frame, yaw: 0 }), render(outfit, { frame, yaw: 35 }), render(outfit, { frame, yaw: 180 })];
}

// ---- 3. the sheets and the numbers
mkdirSync(OUT, { recursive: true });
for (const band of BANDS) {
  const t = tiles[band];
  const img = sheet([
    t.map((x) => ({ img: x.front, label: x.g.name })),
    t.map((x) => ({ img: x.side, label: '' })),
  ], `test garments on the ${band} reference body (${REFERENCE_AGE[band]}y), front and 35 degrees: wearing the base layer`);
  png(`${OUT}/test-garments-${band}.png`, img);
}
const summary = sheet(BANDS.map((band) => tiles[band].outfit.map((img, i) => ({ img, label: i ? '' : `${band} ${REFERENCE_AGE[band]}y` }))),
  'test outfit per band: shirt with buttons, trousers, cap with brim, glasses, shoes with 4 cm heel');
png(`${OUT}/test-outfits.png`, summary);
const failed = results.checks.filter((c) => !c.ok);
results.summary = { checks: results.checks.length, failed: failed.length };
writeFileSync(`${OUT}/check.json`, JSON.stringify(results, null, 1) + '\n');
console.log(`\n${results.checks.length - failed.length}/${results.checks.length} checks pass; ${OUT}/check.json, test-garments-<band>.png, test-outfits.png`);
void text;
process.exit(failed.length ? 1 : 0);
