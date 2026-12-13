// Bespoke Phase 3's check (docs/adam/bespoke/PROMPT.md P3): the men's line, its parts and its look.
//   node tools/human/bespoke/checks/3.mjs [recipe id …] [--band b]   (with recipe ids or a band it checks those alone
//   and writes nothing)
// 1. P3.2: every men's recipe made on the sex-1 references (teen and adult) through the importer's compute with its own
//    levels: the editor's level within its category's budget, the close and near within the street's targets; its
//    manifest's line `men`, cut on sex 1, worn on its bands at any sex (wearable(), D3, ADR-0035);
// 2. P3.1: each recipe's parts on its editor and close levels: the soft parts as cloth, the buttons each a rigid group
//    (BAND_DETAIL's count down a placket, one a cuff, one a fly), packed with their names and read back; every rigid
//    group within §14's 0.5 mm RMS on every body;
// 3. §14's gates unchanged on every row of every garment (rest ≤ 0.5 %, poses ≤ 2 %, strain past 0.5 on ≤ 0.5 % of the
//    area) on the men's bodies of its band (Phase K's five men, the teen boy), row by row against the fixture of its
//    category in Phase K's matrix: none worse, at least as many whole;
// 4. ADR-0030's own correctives fitted on every garment, packed flagged and read back the same;
// 5. every mesh closed and manifold, every opening a simple loop of the outer surface with no corner past 45° but
//    a designed one (a V's or a camp collar's point, a side vent's arch), the cloth nowhere folded back on itself;
// 6. P3.3, the look: each garment's main material in its fabric from the shared library (in its index, its three maps
//    there, drawn at its tile's real size on the metre UVs); its detail atlas packed beside it and read back at the
//    manifest's size, every island of its outer surfaces placed in it, its seams drawn (and denim's thread), and the
//    fold regions its cut has (the elbows of a long sleeve, the knees of a leg past them, the crotch and the waist of a
//    bottom, the waist of a top past it, every hem) each with its texels and their slopes;
// 7. P3.4, the Make section's remake as the workers do it (the editor level alone at the last remake's scale, compute
//    as a preview, the fitter's prepare and fit on the body), timed against the slider's pause; the push-out's query in
//    Rust (bespoke.rs) making the same garments as body.ts's to the bit.
// Writes docs/adam/bespoke/phase-3/check.json. Exit 1 if a check fails.
import { readFileSync, writeFileSync, mkdirSync, readdirSync, existsSync, rmSync } from 'node:fs';
import { here } from '../../../clay.mjs';
import { createHash } from 'node:crypto';
import { makeGarment, previewGarment, referenceOf, LOOK, MAKE, MESH, R } from '../lib.mjs';
import { FABRICS, fabricOf, readPng } from '../fabric.mjs';
import { P } from '../../wardrobe/import_ctx.mjs';
import { qa, POSES, TARGETS } from '../../wardrobe/import_qa.mjs';
import { pack, roundTrip } from '../../wardrobe/import_pack.mjs';
import { fitterOf, F, dnaText } from '../../wardrobe/runtime_node.mjs';

const ts = (p) => import(new URL(`file://${here(p)}`).href);
const { BAND_DETAIL } = await ts('src/human/wardrobe/bespoke/parts.ts');
const { unwearable } = await ts('src/human/wardrobe/format/registry.ts');

const OUT = here('docs/adam/bespoke/phase-3');
mkdirSync(OUT, { recursive: true });
const RECIPES = here('tools/human/bespoke/recipes');
const results = { date: new Date().toISOString().slice(0, 10), checks: [], garments: [], matrix: [] };
const check = (name, ok, note = '') => { results.checks.push({ name, ok: !!ok, note }); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${note ? `: ${note}` : ''}`); };
const GATE = { rest: 0.005, rom: 0.02, strainFail: 0.005, rigidMm: 0.5 };
const pct = (x) => `${(100 * x).toFixed(2)} %`;

// ---- §14's bodies and poses, over the QA's own (as Phase K's check and Phase 1's)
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
  ['crossed arms', [['upperArmL', SIDE, -40], ['upperArmR', SIDE, -40], ['upperArmL', UP, -68], ['upperArmR', UP, -68], ['forearmL', FWD, 105], ['forearmR', FWD, 105]]],
  ['sitting', [['thighL', FWD, 90], ['thighR', FWD, 90], ['shinL', KNEE, 90], ['shinR', KNEE, 90]]],
);
const K = JSON.parse(readFileSync(here('docs/adam/wardrobe/phase-k/check.json'), 'utf8'));
const FIXTURE = { 'top.longSleeve': 'shirt', 'top.shortSleeve': 'tee', 'top.sleeveless': 'vest', 'bottom.trousers': 'trousers', 'bottom.shorts': 'shorts' };

// ---- the mesh's hems (Phase 1's measure)
const v3 = (Q, v) => [Q[3 * v], Q[3 * v + 1], Q[3 * v + 2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const len = (a) => Math.hypot(...a);
function hems(b) {
  const edges = new Map();
  const key = (a, c) => (a < c ? `${a},${c}` : `${c},${a}`);
  for (let t = 0; t < b.tri.length / 3; t++) for (let k = 0; k < 3; k++) { const e = key(b.tri[3 * t + k], b.tri[3 * t + (k + 1) % 3]); edges.set(e, (edges.get(e) ?? 0) + 1); }
  let open = 0, nonManifold = 0;
  for (const c of edges.values()) { if (c === 1) open++; else if (c > 2) nonManifold++; }
  const outerEdges = new Set();
  for (let t = 0; t < b.outer.triangles; t++) for (let k = 0; k < 3; k++) outerEdges.add(key(b.tri[3 * t + k], b.tri[3 * t + (k + 1) % 3]));
  const loops = b.openings.map((o) => {
    const L = o.loop, n = L.length;
    const turn = L.map((v, i) => {
      const a = sub(v3(b.pos, v), v3(b.pos, L[(i - 1 + n) % n])), c = sub(v3(b.pos, L[(i + 1) % n]), v3(b.pos, v));
      const cos = (a[0] * c[0] + a[1] * c[1] + a[2] * c[2]) / Math.max(1e-12, len(a) * len(c));
      return (Math.acos(Math.max(-1, Math.min(1, cos))) * 180) / Math.PI;
    });
    return { name: o.name, simple: new Set(L).size === n, onOuter: L.every((v, i) => outerEdges.has(key(v, L[(i + 1) % n]))), corners: turn.filter((d) => d > 45).length, sharpestDeg: +Math.max(...turn).toFixed(1) };
  });
  // the cloth folded back on itself: an edge of the outer surface whose two triangles face apart past MESH.FOLD
  const tn = (t) => { const a = v3(b.pos, b.tri[3 * t]), c = sub(v3(b.pos, b.tri[3 * t + 1]), a), d = sub(v3(b.pos, b.tri[3 * t + 2]), a); const n = [c[1] * d[2] - c[2] * d[1], c[2] * d[0] - c[0] * d[2], c[0] * d[1] - c[1] * d[0]], l = len(n) || 1; return n.map((x) => x / l); };
  const byEdge = new Map();
  for (let t = 0; t < b.outer.triangles; t++) for (let k = 0; k < 3; k++) { const e = key(b.tri[3 * t + k], b.tri[3 * t + (k + 1) % 3]); (byEdge.get(e) ?? byEdge.set(e, []).get(e)).push(t); }
  let folds = 0, worstFold = 0;
  for (const ts of byEdge.values()) {
    if (ts.length !== 2) continue;
    const [p, q] = ts.map(tn), deg = (Math.acos(Math.max(-1, Math.min(1, p[0] * q[0] + p[1] * q[1] + p[2] * q[2]))) * 180) / Math.PI;
    worstFold = Math.max(worstFold, deg);
    if (deg > MESH.FOLD) folds++;
  }
  return { open, nonManifold, loops, folds, worstFoldDeg: +worstFold.toFixed(1) };
}

/** a QA's rows against the fixture's */
function rowsOf(imp, rep, band) {
  const fx = FIXTURE[imp.manifest.category];
  return rep.fits.map((f) => {
    const poses = f.poses ?? {}, rom = Math.max(0, ...Object.values(poses));
    const fails = [];
    if ((f.restPenetration ?? 0) > GATE.rest) fails.push('rest');
    if (rom > GATE.rom) fails.push(`rom (${Object.entries(poses).filter(([, v]) => v > GATE.rom).map(([k]) => k).join(', ')})`);
    if ((f.strainFailArea ?? 0) > GATE.strainFail) fails.push('strain');
    if ((f.rigidMm ?? 0) > GATE.rigidMm) fails.push('rigid');
    const k = K.matrix.find((m) => m.id === `fixture/${band}/${fx}` && m.body === f.body);
    return { id: imp.manifest.id, category: imp.manifest.category, band, body: f.body, rest: f.restPenetration, street: f.streetPenetration, strainFail: f.strainFailArea, rigidMm: f.rigidMm ?? 0, rom, poses, fails,
      fixture: k ? { fails: k.fails, rest: k.rest, strainFail: k.strainFail, rom: k.rom } : null, worse: fails.length > 0 && !!k && k.fails.length === 0 };
  });
}

/** the garment's own correctives, key by key: vertices and the summed length of the deltas (mm·vertices) */
function ownOf(X) {
  const out = [];
  for (let k = 0; k < X.own_corrective_count(); k++) {
    const ids = X.own_corrective_ids(k), d = X.own_corrective_deltas(k);
    let s = 0;
    for (let i = 0; i < ids.length; i++) s += Math.hypot(d[3 * i], d[3 * i + 1], d[3 * i + 2]);
    if (ids.length) out.push({ key: k, vertices: ids.length, sumMm: +(1000 * s).toFixed(1) });
  }
  return out;
}

// ---- the parts a recipe asks for: its soft pieces and its rigid groups' names (parts.ts's rules)
function partsOf(recipe, band) {
  let soft = 0;
  const rigid = [];
  for (const p of recipe.parts ?? []) {
    switch (p.kind) {
      // (a polo's short placket two buttons, ADR-0037)
      case 'placket': soft++; for (let k = 0; k < Number(p.buttons ?? (p.length === 'short' ? 2 : BAND_DETAIL[band].buttons)); k++) rigid.push(`button.${k + 1}`); break;
      // (a camp collar one piece, a mandarin its stand alone; a point, button-down, polo or blouse collar its stand and
      // its fall, a button-down's points buttoned, ADR-0037)
      case 'collar': soft += p.style === 'camp' || p.style === 'mandarin' ? 1 : 2; if (p.style === 'buttonDown') rigid.push('button.collar.L', 'button.collar.R'); break;
      // (each side's cuff and its sleeve placket, or a rib cuff's band and its fold; rib cuffs no buttons, ADR-0040)
      case 'cuffs': soft += 4; if (p.style !== 'rib') rigid.push('button.cuff.L', 'button.placket.L', 'button.cuff.R', 'button.placket.R'); break;
      case 'pocket': case 'waistband': case 'hemBand': soft++; break;
      case 'beltLoops': soft += Number(p.count ?? BAND_DETAIL[band].beltLoops); break;
      // (its flap, ADR-0037)
      case 'fly': soft++; rigid.push('button.fly'); break;
      case 'drawstring': soft += 2; break;
      // (the front's mouths cut into the cloth, no pieces (ADR-0040's amendment of 27 Nov), a jeans' coin pocket and
      // its rivets and the mouths'; a cargo's pocket and flap each side and its snap; else the seat's two, ADR-0037)
      case 'pockets':
        if (p.style === 'slant' || p.style === 'side') break;
        else if (p.style === 'jeans') { soft += 1; rigid.push('rivet.top.L', 'rivet.side.L', 'rivet.top.R', 'rivet.side.R', 'rivet.coin.a', 'rivet.coin.b'); }
        else if (p.style === 'cargo') { soft += 4; rigid.push('snap.cargo.L', 'snap.cargo.R'); }
        else soft += 2;
        break;
      // (the tape and teeth, and its pull a rigid tab; the hood's stand and its body, ADR-0040)
      case 'zip': soft++; rigid.push('zip.pull'); break;
      case 'hood': soft += 2; break;
      // (a tee's rib or a tank's binding: its strip and the fold round the edge, parts.ts edgeBand)
      case 'neckBand': soft += 2; break;
      default: throw new Error(`no ${p.kind}`);
    }
  }
  return { soft, rigid };
}
/** a mesh's pieces: its connected components (the garment, then each part) */
function components(b) {
  const n = b.pos.length / 3, up = Int32Array.from({ length: n }, (_, i) => i);
  const find = (i) => { while (up[i] !== i) { up[i] = up[up[i]]; i = up[i]; } return i; };
  for (let t = 0; t < b.tri.length; t += 3) for (let k = 1; k < 3; k++) { const a = find(b.tri[t]), c = find(b.tri[t + k]); if (a !== c) up[a] = c; }
  const roots = new Set();
  for (let t = 0; t < b.tri.length; t++) roots.add(find(b.tri[t]));
  return roots.size;
}
/** the sex-0 and sex-1 ends of each of the line's bands, and the women's side of the line, against wearable() */
const WHO = [['teen', 15], ['adult', 30], ['child', 9]].flatMap(([band, age]) => [0, 0.49, 0.5, 1].map((sex) => ({ band, age, sex })));

// ---- P3.3: the look as packed
/** the fold regions a recipe's cut has (look.ts foldRegions' rules, from its parameters and its openings) */
function regionsWanted(recipe, b) {
  const p = recipe.params ?? {};
  if (recipe.block === 'bodice') return ['hem.hem', ...(['hip', 'long'].includes(p.hem ?? 'hip') ? ['waist'] : []), ...(p.sleeve === 'long' ? ['elbow.L', 'elbow.R'] : [])];
  const legs = b.openings.filter((o) => /^(ankle|leg)\.[LR]$/.test(o.name)).map((o) => `hem.${o.name}`);
  return ['crotch.L', 'crotch.R', 'waist', ...(legs.length === 2 ? legs : ['hem.leg.L', 'hem.leg.R']), ...(['full', 'threeQuarter'].includes(p.length) ? ['knee.L', 'knee.R'] : [])];
}
/** the look a garment was packed with: its fabric, its atlas read back, its islands, seams and regions */
function lookPacked(recipe, m, dir, b) {
  const f = fabricOf(recipe), main = m.materials[0];
  const index = existsSync(`${FABRICS}/index.json`) ? JSON.parse(readFileSync(`${FABRICS}/index.json`, 'utf8')) : [];
  const fabric = { name: main.fabric?.name, tileM: main.fabric?.tileM, uvScale: main.uvScale, indexed: index.some((x) => x.name === f?.name),
    maps: ['diff', 'nor', 'rough'].filter((k) => existsSync(`${FABRICS}/${f?.name}/${k}.jpg`)).length };
  fabric.ok = !!f && fabric.name === f.name && JSON.stringify(fabric.tileM) === JSON.stringify(f.tileM) && fabric.uvScale === 1 && fabric.indexed && fabric.maps === 3;
  const d = m.detail, file = d && `${dir}/${d.file}`;
  if (!d || !existsSync(file)) return { fabric, ok: false, why: 'no detail atlas packed' };
  const img = readPng(readFileSync(file));
  const size = [img.w, img.h], sized = img.ch === 4 && img.w === d.size[0] && img.h === d.size[1];
  // (every island of the outer surfaces, the garment's and each part's, has its place in the atlas)
  const surf = b.surfaces ?? [{ first: 0, count: b.outer.triangles }], islands = new Set();
  for (const x of surf) for (let t = x.first; t < x.first + x.count; t++) islands.add(Math.round(b.uv[6 * t] / LOOK.ISLAND_U));
  // (and each by an index the editor's shader can place: detail.ts DETAIL_ISLANDS)
  const placed = new Set(d.islands.filter((i) => i.island < DETAIL_ISLANDS && i.at[0] >= 0 && i.at[1] >= 0 && i.at[0] < img.w && i.at[1] < img.h).map((i) => i.island));
  const unplaced = [...islands].filter((i) => !placed.has(i));
  // (R: under ½ a seam's groove, over ½ a thread's cover; A: the region; G and B its slopes)
  let grooves = 0, threads = 0;
  const per = d.regions.map(() => ({ texels: 0, slope: 0 }));
  for (let o = 0; o < img.w * img.h; o++) {
    const px = img.px.subarray(4 * o, 4 * o + 4);
    if (px[0] < 0.45 * 255) grooves++; else if (px[0] > 0.55 * 255) threads++;
    const k = px[3] / LOOK.REGION_STEP - 1;
    if (Number.isInteger(k) && k >= 0 && k < per.length) {
      per[k].texels++;
      per[k].slope = Math.max(per[k].slope, Math.abs(px[1] - 127.5) / 127.5 * LOOK.FOLD_SLOPE, Math.abs(px[2] - 127.5) / 127.5 * LOOK.FOLD_SLOPE);
    }
  }
  const names = d.regions.map((r) => r.name), want = regionsWanted(recipe, b);
  const regions = d.regions.map((r, k) => ({ name: r.name, texels: per[k].texels, slope: +per[k].slope.toFixed(3) }));
  const denim = /denim/.test(f?.name ?? '');
  const ok = fabric.ok && sized && unplaced.length === 0 && names.length <= DETAIL_REGIONS && want.every((w) => names.includes(w)) && regions.every((r) => r.texels > 0 && r.slope >= SLOPE_MIN)
    && grooves > 0 && (!denim || (!!d.thread && threads > 0));
  return { fabric, size, sized, islands: islands.size, maxIsland: Math.max(...islands), unplaced, want, regions, grooves, threads, denim, thread: d.thread ?? null, ok };
}
/** the islands and regions the editor's shader can place (src/human/wardrobe/look/detail.ts) */
const DETAIL_ISLANDS = 32, DETAIL_REGIONS = 9;
/** the least fold a region must draw: a slope of 0.15 (8.5°) somewhere in it */
const SLOPE_MIN = 0.15;

// ---- every recipe on every band
const TMP = `${OUT}/.packed`;
rmSync(TMP, { recursive: true, force: true });
const args = process.argv.slice(2);
const bi = args.indexOf('--band'), only = bi >= 0 ? args.splice(bi, 2)[1] : undefined, ids = args.filter((a) => !a.startsWith('--'));
const partial = !!only || ids.length > 0;
const recipes = readdirSync(RECIPES).filter((f) => f.endsWith('.json')).sort().map((f) => JSON.parse(readFileSync(`${RECIPES}/${f}`, 'utf8')))
  .filter((r) => r.line === 'men' && (!ids.length || ids.includes(r.id))).map((r) => ({ ...r, bands: r.bands.filter((b) => !only || b === only) }));
const { f: fitter } = fitterOf();
// ---- P3.4: the Make section's remake as the workers do it, on the adult reference (the importer worker's make, its
// body and grid cached; the wardrobe worker's prepare and fit on the average man), three warm runs a recipe, the median;
// first, in a process as fresh as a worker's (after the matrix's QA its heap made each make 10-20 ms slower). The warm
// runs bake no Human: the worker bakes again only when the band, sex or body changed (worker.ts bakedAt), and a
// slider's step changes none of them; until 25 Nov each run baked both, 34 ms the worker does not spend
const SLIDER_PAUSE = 300; // MakePanel.tsx's
const med = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];
const remakeDna = dnaText({ age: 30, sex: 1 });
for (const recipe of recipes.filter((r) => r.bands.includes('adult'))) {
  const runs = [];
  for (let k = 0; k < 4; k++) {
    const { imp, ms } = previewGarment(recipe, 'adult', { baked: k > 0 });
    const lb = imp.levels[0].bytes, lod = F.readLod(lb.buffer.slice(lb.byteOffset, lb.byteOffset + lb.byteLength));
    const man = { ...imp.manifest, id: `made/check/${recipe.id}/${k}` };
    const t0 = performance.now();
    fitter.prepare({ manifest: man, lod, level: 0 });
    fitter.fit(remakeDna, [{ garment: { manifest: man, lod, level: 0 }, slot: man.layer }]);
    const fit = performance.now() - t0;
    if (k) runs.push({ make: ms.reference + ms.make, compute: ms.compute, fit, worn: ms.reference + ms.make + ms.compute + fit, look: ms.look, triangles: imp.levels[0].triangleCount });
    imp.editor?.free?.();
  }
  const r = Object.fromEntries(['make', 'compute', 'fit', 'worn', 'look'].map((k) => [k, Math.round(med(runs.map((x) => x[k])))]));
  results.remake = results.remake ?? [];
  results.remake.push({ recipe: recipe.id, ...r, triangles: runs[0].triangles });
  console.log(`  remake ${recipe.id}: made ${r.make}, computed ${r.compute}, fitted ${r.fit}: worn in ${r.worn} ms, its look ${r.look} ms after (${runs[0].triangles} triangles)`);
}
for (const recipe of recipes) for (const band of recipe.bands) {
  const t0 = performance.now();
  const { imp, made, ms, passes } = makeGarment(recipe, band);
  const rep = qa(imp, { band });
  const rows = rowsOf(imp, rep, band);
  results.matrix.push(...rows);
  const lv = imp.report.levels.map((l) => ({ level: l.level, triangles: l.triangles, target: l.target }));
  const own = ownOf(imp.editor);
  const out = pack(imp, rep, { root: TMP, force: true, attribution: false });
  const back = roundTrip(imp);
  // the runtime's: the packed editor level prepared as the worker does, its own correctives read from the flagged ones
  const m = JSON.parse(readFileSync(`${out.dir}/garment.json`, 'utf8'));
  const lb = readFileSync(`${out.dir}/${m.lods.find((l) => l.level === 'editor').file}`);
  const lod = F.readLod(lb.buffer.slice(lb.byteOffset, lb.byteOffset + lb.byteLength));
  const p = fitter.prepare({ manifest: m, lod, level: 0 });
  const ownRuntime = ownOf(p.X);
  const flagged = lod.correctives.filter((c) => c.bodyCorrectiveId >>> 31).length;
  // the parts: on the editor and close levels the garment and each part a piece of its own, the buttons rigid groups
  // by name in the manifest, each vertex of a button in its group in the packed level
  const want = partsOf(recipe, band);
  const levelsParts = made.built.slice(0, 2).map((b) => ({ pieces: components(b), rigid: (b.rigid ?? []).map((g) => g.name) }));
  const packedRigid = m.rigidGroups.map((g) => g.name);
  const groupVerts = m.rigidGroups.map((g) => lod.rigidGroup.reduce((s, x) => s + (x === g.id ? 1 : 0), 0));
  const parts = { want, levels: levelsParts, packed: packedRigid, groupVerts, rigidMat: m.materials.some((x) => x.rigid),
    ok: levelsParts.every((l) => l.pieces === 1 + want.soft + want.rigid.length && JSON.stringify(l.rigid) === JSON.stringify(want.rigid))
      && JSON.stringify(packedRigid) === JSON.stringify(want.rigid) && groupVerts.every((v) => v > 0) && (want.rigid.length === 0) !== m.materials.some((x) => x.rigid) };
  // the line: cut on sex 1, worn by the men's side of its bands alone
  const who = WHO.map((w) => ({ ...w, why: unwearable(m, w) }));
  const line = { line: m.line, authoredOn: m.authoredOn, refused: who.filter((w) => w.why).map((w) => `${w.band} ${w.sex}`),
    ok: m.line === 'men' && m.authoredOn.sex === 1 && m.authoredOn.band === band && who.every((w) => !w.why) };
  const look = lookPacked(recipe, m, out.dir, made.built[0]);
  const g = {
    id: imp.manifest.id, recipe: recipe.id, band, params: imp.recipe.params, category: imp.manifest.category, line: imp.manifest.line, status: rep.status, levels: lv,
    passes, ms: { make: Math.round(ms.make), total: Math.round(performance.now() - t0) }, hems: hems(made.built[0]),
    own: { keys: own.length, vertices: own.reduce((s, o) => s + o.vertices, 0), flagged, runtime: ownRuntime, tool: own,
      same: own.length === ownRuntime.length && own.every((o, i) => ownRuntime[i].key === o.key && ownRuntime[i].vertices === o.vertices && Math.abs(ownRuntime[i].sumMm - o.sumMm) <= 0.01 * o.sumMm + 0.05) },
    packed: { files: out.files, recipeBeside: existsSync(`${out.dir}/recipe.json`), readBack: back }, parts, lineOk: line, look,
    whole: rows.filter((r) => !r.fails.length).length, fixtureWhole: rows.filter((r) => r.fixture && !r.fixture.fails.length).length, worse: rows.filter((r) => r.worse).length, rows: rows.length,
  };
  results.garments.push(g);
  console.log(`  ${g.id}: ${lv.map((l) => `${l.triangles}/${l.target}`).join(' ')}; whole ${g.whole} of ${g.rows} (fixture ${g.fixtureWhole}), worse ${g.worse}; own ${g.own.keys} keys ${g.own.vertices} vertices (runtime ${g.own.same ? 'the same' : 'DIFFERS'}); parts ${parts.levels.map((l) => l.pieces).join('/')} pieces, ${packedRigid.length} rigid${parts.ok ? '' : ' (WRONG)'}; rigid ≤ ${Math.max(0, ...rows.map((r) => r.rigidMm))} mm; look ${look.ok ? 'whole' : 'WRONG'} (${look.regions?.map((r) => `${r.name} ${r.texels}/${r.slope}`).join(' ') ?? look.why}); ${Math.round(g.ms.total / 1000)} s`);
  imp.editor?.free?.();
}
rmSync(TMP, { recursive: true, force: true });

// the push-out's query in Rust against body.ts's: the editor and near levels of every recipe on its bands, to the bit
const hashOf = (b) => createHash('sha1').update(Buffer.from(Float32Array.from(b.pos).buffer)).update(Buffer.from(Uint32Array.from(b.tri).buffer)).update(Buffer.from(Float64Array.from(b.uv).buffer)).digest('hex');
const sameRust = [];
for (const recipe of recipes) for (const band of recipe.bands) {
  const r = R.checkRecipe(recipe), { body } = referenceOf(band, R.sexOfLine(r.line)), native = body.native;
  for (const li of [0, 2]) {
    body.native = null; const js = hashOf(MAKE.makeLevel(r, body, li));
    body.native = native; const rust = hashOf(MAKE.makeLevel(r, body, li));
    sameRust.push({ id: `${recipe.id}@${band}#${li}`, same: !!native && js === rust });
  }
}
results.rust = { cases: sameRust.length, same: sameRust.filter((x) => x.same).length, differ: sameRust.filter((x) => !x.same).map((x) => x.id) };

// ---- the checks
const G = results.garments, M = results.matrix;
const level = (g, name) => g.levels.find((l) => l.level === name);
check('P3.2: every men\'s recipe made on the sex-1 teen and adult references through compute with its own levels',
  G.length === recipes.reduce((s, r) => s + r.bands.length, 0), `${G.length} garments from ${recipes.length} recipes`);
check('P3.2: the editor level within its category\'s budget, its parts in it', G.every((g) => g.levels[0].triangles <= g.levels[0].target), G.map((g) => `${g.id.split('/').slice(1).join('/')} ${g.levels[0].triangles}/${g.levels[0].target}`).join(', '));
for (const name of ['close', 'near']) {
  const over = G.filter((g) => { const l = level(g, name); return l && l.triangles > l.target; });
  check(`P3.2: the ${name} level within the street's target (what it hides there)`, over.length === 0, over.length ? over.map((g) => `${g.id} ${level(g, name).triangles}/${level(g, name).target}`).join(', ') : `${G.length} of ${G.length}`);
}
check('P3.2: every garment the men\'s line, cut on sex 1, worn at any sex (ADR-0035) and on every band, its own and the others (since 7 Dec 2026 no age range set: worn at every age, D4\'s adult-only shapes under 18 aside) (wearable(), at sex 0, 0.49, 0.5 and 1 on the child, teen and adult)',
  G.every((g) => g.lineOk.ok), G.filter((g) => !g.lineOk.ok).map((g) => `${g.id}: line ${g.lineOk.line}, sex ${g.lineOk.authoredOn?.sex}, refused ${g.lineOk.refused.join(', ')}`).join('; ') || `${G.length} of ${G.length}`);
check('P3.1: the parts on the editor and close levels, each a piece of its own, the buttons rigid groups (BAND_DETAIL\'s count down a placket, one a cuff, one a fly) packed by name with their own material',
  G.every((g) => g.parts.ok), G.map((g) => `${g.id.split('/').slice(1).join('/')} ${g.parts.levels[0].pieces} pieces${g.parts.packed.length ? `, ${g.parts.packed.length} buttons` : ''}${g.parts.ok ? '' : ` (WRONG: want ${1 + g.parts.want.soft + g.parts.want.rigid.length} pieces, ${g.parts.want.rigid.join(' ')}; levels ${g.parts.levels.map((l) => `${l.pieces} ${l.rigid.join(' ')}`).join(' | ')}; packed ${g.parts.packed.join(' ')}; verts ${g.parts.groupVerts.join(' ')})`}`).join(', '));
{
  const rr = M.filter((r) => G.find((g) => g.id === r.id).parts.packed.length);
  const w = rr.reduce((a, r) => (r.rigidMm > a.rigidMm ? r : a), rr[0]);
  check('P3.1: every rigid group within §14\'s 0.5 mm RMS on every body', rr.every((r) => r.rigidMm <= GATE.rigidMm), rr.length ? `${rr.length} rows; the worst ${w.rigidMm} mm (${w.id} on ${w.body})` : 'no rows');
}
for (const cat of Object.keys(FIXTURE)) for (const band of ['child', 'teen', 'adult']) {
  const rs = M.filter((r) => r.band === band && r.category === cat);
  if (!rs.length) continue;
  const gids = [...new Set(rs.map((r) => r.id))];
  const per = gids.map((id) => { const x = rs.filter((r) => r.id === id); return { id, n: x.length, whole: x.filter((r) => !r.fails.length).length, fx: x.filter((r) => r.fixture && !r.fixture.fails.length).length, worse: x.filter((r) => r.worse) }; });
  check(`P3.2 the matrix, ${cat} on the ${band} men's bodies: none worse than the fixture, at least as many whole`, per.every((q) => q.worse.length === 0 && q.whole >= q.fx),
    per.map((q) => `${q.id.split('/').pop()} ${q.whole} of ${q.n} whole (fixture ${q.fx})${q.worse.length ? `, worse: ${q.worse.map((w) => `${w.body} ${w.fails.join('; ')}`).join(', ')}` : ''}`).join('; '));
}
{
  const worst = (k) => M.reduce((a, r) => (r[k] > a[k] ? r : a), M[0]);
  const s = worst('strainFail'), m = worst('rom'), r0 = worst('rest');
  check('P3.2 §14\'s gates on every row (rest ≤ 0.5 %, poses ≤ 2 %, strain past 0.5 on ≤ 0.5 % of the area, rigid ≤ 0.5 mm)', M.every((r) => !r.fails.length),
    `${M.filter((r) => !r.fails.length).length} of ${M.length} rows whole; the worst: rest ${pct(r0.rest)} (${r0.id} on ${r0.body}), poses ${pct(m.rom)} (${m.id} on ${m.body}), strain ${pct(s.strainFail)} (${s.id} on ${s.body})`);
}
check('ADR-0030: every garment\'s own correctives fitted, packed flagged, and read back by the runtime the same key by key',
  G.every((g) => g.own.keys > 0 && g.own.flagged > 0 && g.own.same),
  G.map((g) => `${g.id.split('/').slice(1).join('/')} ${g.own.keys} keys, ${g.own.vertices} vertices${g.own.same ? '' : ' (the runtime DIFFERS)'}`).join(', '));
{
  const loops = G.flatMap((g) => g.hems.loops.map((l) => ({ ...l, id: g.id, v: g.params?.neck === 'v' || g.params?.neck === 'camp', vents: g.params?.vents === 'side' })));
  // a V's or a camp collar's point, and a side vent's arch (its two feet and its top on each leg's hem)
  const designed = (l) => (l.name === 'neck' && l.v ? [1] : l.vents && /^leg\./.test(l.name) ? [0, 1, 2, 3] : [0]);
  const off = loops.filter((l) => !designed(l).includes(l.corners));
  const folded = G.filter((g) => g.hems.folds > 0), sharpest = G.reduce((a, g) => (g.hems.worstFoldDeg > a.hems.worstFoldDeg ? g : a), G[0]);
  check(`P3.2: every mesh closed and manifold, every opening a simple loop of the outer surface, no corner past 45° but a designed one (a V's or a camp collar's point, a vent's arch), the cloth nowhere folded back on itself (no edge of the outer surface past ${MESH.FOLD}°)`,
    G.every((g) => g.hems.open === 0 && g.hems.nonManifold === 0) && loops.every((l) => l.simple && l.onOuter) && off.length === 0 && folded.length === 0,
    `${G.filter((g) => g.hems.open === 0 && g.hems.nonManifold === 0).length} of ${G.length} closed, ${loops.filter((l) => l.simple && l.onOuter).length} of ${loops.length} openings${off.length ? `; corners: ${off.map((l) => `${l.id} ${l.name} ${l.corners}`).join(', ')}` : ''}; folds: ${folded.length ? folded.map((g) => `${g.id} ${g.hems.folds}`).join(', ') : 'none'}, the sharpest edge ${sharpest.hems.worstFoldDeg}° (${sharpest.id})`);
}
check('P3.2 packed: each read back the same by both sides, its recipe.json beside it', G.every((g) => g.packed.readBack.length === 0 && g.packed.recipeBeside),
  G.filter((g) => g.packed.readBack.length || !g.packed.recipeBeside).map((g) => `${g.id}: ${g.packed.readBack.join('; ') || 'no recipe.json'}`).join(', ') || `${G.length} of ${G.length}`);

{
  const L3 = G.map((g) => g.look);
  check('P3.3: each garment\'s main material in its fabric from the shared library (indexed, its three maps there), at its tile\'s real size on the metre UVs (uvScale 1)',
    L3.every((l) => l.fabric.ok), G.map((g) => `${g.id.split('/').slice(1).join('/')} ${g.look.fabric.name} ${[].concat(g.look.fabric.tileM).join("×")} m${g.look.fabric.ok ? '' : ` (WRONG: ${JSON.stringify(g.look.fabric)})`}`).join(', '));
  check(`P3.3: its detail atlas packed beside it, read back at the manifest's size, every island of its outer surfaces placed in it by an index the editor's shader takes (under ${DETAIL_ISLANDS})`,
    L3.every((l) => l.sized && l.unplaced?.length === 0), G.map((g) => `${g.id.split('/').slice(1).join('/')} ${g.look.size?.join('×') ?? g.look.why}, ${g.look.islands} islands (to ${g.look.maxIsland})${g.look.unplaced?.length ? ` (unplaced ${g.look.unplaced.join(' ')})` : ''}`).join(', '));
  check('P3.3: its seams drawn in it (grooves, and denim\'s gold thread)', L3.every((l) => l.grooves > 0 && (!l.denim || (l.thread && l.threads > 0))),
    G.map((g) => `${g.id.split('/').slice(1).join('/')} ${g.look.grooves} groove${g.look.denim ? `, ${g.look.threads} thread` : ''} texels`).join(', '));
  check(`P3.3: the fold regions its cut has (a long sleeve's elbows, the knees of a leg past them, a bottom's crotch and waist, a top's waist, every hem), each with its texels and a slope of ${SLOPE_MIN} or more`,
    L3.every((l) => l.want?.every((w) => l.regions.some((r) => r.name === w)) && l.regions.length <= DETAIL_REGIONS && l.regions.every((r) => r.texels > 0 && r.slope >= SLOPE_MIN)),
    G.map((g) => { const l = g.look, miss = l.want?.filter((w) => !l.regions.some((r) => r.name === w)) ?? [], weak = l.regions?.filter((r) => !(r.texels > 0 && r.slope >= SLOPE_MIN)) ?? []; return `${g.id.split('/').slice(1).join('/')} ${l.regions?.length ?? 0} regions${miss.length ? ` (missing ${miss.join(' ')})` : ''}${weak.length ? ` (flat ${weak.map((r) => `${r.name} ${r.texels}/${r.slope}`).join(' ')})` : ''}`; }).join(', '));
}
if (results.remake?.length) {
  const rm = results.remake, worst = rm.reduce((a, r) => (r.worn > a.worn ? r : a), rm[0]);
  check(`P3.4: the Make section's remake worn within the slider's pause (${SLIDER_PAUSE} ms) on the adult reference, as the workers do it (made, computed as a preview, prepared and fitted; its look after)`,
    rm.every((r) => r.worn <= SLIDER_PAUSE), `${rm.filter((r) => r.worn <= SLIDER_PAUSE).length} of ${rm.length}; the slowest ${worst.recipe} ${worst.worn} ms (made ${worst.make}, computed ${worst.compute}, fitted ${worst.fit}); the looks ${Math.min(...rm.map((r) => r.look))}–${Math.max(...rm.map((r) => r.look))} ms after`);
}
check('P3.4: the push-out\'s query in Rust (bespoke.rs) makes the same garments as body.ts\'s, to the bit (positions, triangles, UVs; the editor and near levels on every band)',
  results.rust.same === results.rust.cases, `${results.rust.same} of ${results.rust.cases}${results.rust.differ.length ? `; differ: ${results.rust.differ.join(', ')}` : ''}`);

if (!partial) writeFileSync(`${OUT}/check.json`, `${JSON.stringify(results, (k, v) => (typeof v === 'number' && !Number.isInteger(v) ? +v.toPrecision(5) : v), 1)}\n`);
const failed = results.checks.filter((c) => !c.ok).length;
console.log(`${results.checks.length - failed} of ${results.checks.length}`);
process.exit(failed ? 1 : 0);
