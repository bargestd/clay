// Bespoke Phase 6's check (docs/adam/bespoke/PROMPT.md P6): the toddler's onesie.
//   node tools/human/bespoke/checks/6.mjs [recipe id …]   (with recipe ids it checks those alone and writes nothing)
// 1. every onesie recipe made on the infant reference through the importer's compute with its own levels: the editor
//    level within its category's budget, the close and near within the street's targets; one piece of cloth and its
//    snaps; the toddler line, worn by the infant alone (wearable() over the bands and sexes); `onepiece`, its layer
//    inner, filling the top and the bottom slots; packed with its recipe beside it, read back the same by both sides;
// 2. P6.1: the bodice and the trouser one tube set (one piece, no waist opening); the openings as asked (the neck; a
//    short sleeve's above the elbow, a long one's cuff at the wrist; legs none: the leg holes at the buttocks' fold
//    and the snap crotch's snaps, rigid, under the crotch; full: the ankles); a knit, from the shared library;
// 3. P6.1: over the base layer: Outfit wears it after the minors' base layer, which stays first; the runtime's Fitter
//    fits it over the infant's base layer (W12) with no more of it inside that than the rest gate;
// 4. P6.2: §14's gates unchanged (rest ≤ 0.5 %, poses ≤ 2 %, strain past 0.5 on ≤ 0.5 % of the area, rigid ≤ 0.5 mm)
//    on the infant's girth and proportions: the QA's one-year-old, thin and heavy at one, six months and two and a half
//    years; no fixture, every row whole;
// 5. ADR-0030's own correctives fitted, packed flagged and read back the same;
// 6. every mesh closed and manifold, every opening a simple loop of the outer surface with no corner past 45°, the
//    cloth nowhere folded back on itself;
// 7. the look (P3.3's): the fabric at its real size, its detail atlas with the crotch's and the hems' fold regions (and
//    the knees' for full legs, the elbows' for long sleeves).
// Writes docs/adam/bespoke/phase-6/check.json. Exit 1 if a check fails.
import { readFileSync, writeFileSync, mkdirSync, readdirSync, existsSync } from 'node:fs';
import { here } from '../../../clay.mjs';
import { makeGarment, referenceOf, LOOK, MAKE, MESH, R, REG } from '../lib.mjs';
import { FABRICS, fabricOf, readPng } from '../fabric.mjs';
import { qa, TARGETS } from '../../wardrobe/import_qa.mjs';
import { pack, roundTrip, GARMENTS } from '../../wardrobe/import_pack.mjs';
import { fitterOf, F, dnaText } from '../../wardrobe/runtime_node.mjs';

const ts = (p) => import(new URL(`file://${here(p)}`).href);
const { unwearable } = await ts('src/human/wardrobe/format/registry.ts');

const OUT = here('docs/adam/bespoke/phase-6');
const RECIPES = here('tools/human/bespoke/recipes');
const GATE = { rest: 0.005, rom: 0.02, strainFail: 0.005, rigidMm: 0.5 };
const pct = (x) => `${(100 * x).toFixed(2)} %`;
const short = (id) => id.split('/').slice(1).join('/');
const ids = process.argv.slice(2).filter((a) => !a.startsWith('--'));

// ---- P6.2: the infant's girth and proportions (the QA's one-year-old first)
// (wardrobe_bodies.rs's group 4, with the QA's own one-year-old)
const DNA = {
  'infant 1y': '"age":1,"sex":0.5', 'infant 1y thin': '"age":1,"sex":0.5,"weight":0.1', 'infant 1y heavy': '"age":1,"sex":0.5,"weight":1,"bodyFat":0.9',
  'infant 6m': '"age":0.5,"sex":0.5', 'infant 2.5y': '"age":2.5,"sex":0.5',
};
TARGETS.infant.splice(0, TARGETS.infant.length, ...Object.entries(DNA));

// ---- the mesh's measures (Phase 4's)
const v3 = (Q, v) => [Q[3 * v], Q[3 * v + 1], Q[3 * v + 2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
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
      return (Math.acos(Math.max(-1, Math.min(1, dot(a, c) / Math.max(1e-12, len(a) * len(c))))) * 180) / Math.PI;
    });
    const ys = L.map((v) => b.pos[3 * v + 1]);
    return { name: o.name, n, simple: new Set(L).size === n, onOuter: L.every((v, i) => outerEdges.has(key(v, L[(i + 1) % n]))), corners: turn.filter((d) => d > 45).length, sharpestDeg: +Math.max(...turn).toFixed(1),
      yMean: ys.reduce((a, y) => a + y, 0) / n, yMin: Math.min(...ys), yMax: Math.max(...ys), pts: L.map((v) => v3(b.pos, v)) };
  });
  const tn = (t) => { const a = v3(b.pos, b.tri[3 * t]), c = sub(v3(b.pos, b.tri[3 * t + 1]), a), d = sub(v3(b.pos, b.tri[3 * t + 2]), a); const n = cross(c, d), l = len(n) || 1; return n.map((x) => x / l); };
  const byEdge = new Map();
  for (let t = 0; t < b.outer.triangles; t++) for (let k = 0; k < 3; k++) { const e = key(b.tri[3 * t + k], b.tri[3 * t + (k + 1) % 3]); (byEdge.get(e) ?? byEdge.set(e, []).get(e)).push(t); }
  let folds = 0, worstFold = 0;
  for (const tt of byEdge.values()) {
    if (tt.length !== 2) continue;
    const [p, q] = tt.map(tn), deg = (Math.acos(Math.max(-1, Math.min(1, dot(p, q)))) * 180) / Math.PI;
    worstFold = Math.max(worstFold, deg);
    if (deg > MESH.FOLD) folds++;
  }
  return { open, nonManifold, loops, folds, worstFoldDeg: +worstFold.toFixed(1) };
}
/** a mesh's pieces (the cloth and each rigid part its own) */
function pieces(b) {
  const n = b.pos.length / 3, up = Int32Array.from({ length: n }, (_, i) => i);
  const find = (i) => { while (up[i] !== i) { up[i] = up[up[i]]; i = up[i]; } return i; };
  for (let t = 0; t < b.tri.length; t += 3) for (let k = 1; k < 3; k++) { const a = find(b.tri[t]), c = find(b.tri[t + k]); if (a !== c) up[a] = c; }
  const roots = new Set();
  for (let t = 0; t < b.tri.length; t++) roots.add(find(b.tri[t]));
  return roots.size;
}
/** a QA's rows (no fixture for a onepiece: every row must be whole) */
function rowsOf(imp, rep) {
  return rep.fits.map((f) => {
    const poses = f.poses ?? {}, rom = Math.max(0, ...Object.values(poses));
    const fails = [];
    if ((f.restPenetration ?? 0) > GATE.rest) fails.push('rest');
    if (rom > GATE.rom) fails.push(`rom (${Object.entries(poses).filter(([, v]) => v > GATE.rom).map(([k]) => k).join(', ')})`);
    if ((f.strainFailArea ?? 0) > GATE.strainFail) fails.push('strain');
    if ((f.rigidMm ?? 0) > GATE.rigidMm) fails.push('rigid');
    return { id: imp.manifest.id, band: 'infant', body: f.body, rest: f.restPenetration, street: f.streetPenetration, strainFail: f.strainFailArea, rigidMm: f.rigidMm ?? 0, rom, poses, fails };
  });
}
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
const WHO = [['infant', 1], ['child', 6], ['teen', 15], ['adult', 30]].flatMap(([band, age]) => [0, 0.5, 1].map((sex) => ({ band, age, sex })));

// ---- the look as packed (Phase 3's)
function regionsWanted(r) {
  const p = R.paramsOf(r), legs = p.legs === 'full' ? 'ankle' : 'leg';
  return ['crotch.L', 'crotch.R', `hem.${legs}.L`, `hem.${legs}.R`, ...(p.legs === 'full' ? ['knee.L', 'knee.R'] : []), ...(p.sleeve === 'long' ? ['elbow.L', 'elbow.R'] : [])];
}
const DETAIL_ISLANDS = 32, DETAIL_REGIONS = 9, SLOPE_MIN = 0.15;
function lookPacked(recipe, m, dir, b) {
  const f = fabricOf(recipe), main = m.materials[0];
  const index = existsSync(`${FABRICS}/index.json`) ? JSON.parse(readFileSync(`${FABRICS}/index.json`, 'utf8')) : [];
  const fabric = { name: main.fabric?.name, tileM: main.fabric?.tileM, uvScale: main.uvScale, indexed: index.some((x) => x.name === f?.name),
    maps: ['diff', 'nor', 'rough'].filter((k) => existsSync(`${FABRICS}/${f?.name}/${k}.jpg`)).length };
  fabric.ok = !!f && fabric.name === f.name && JSON.stringify(fabric.tileM) === JSON.stringify(f.tileM) && fabric.uvScale === 1 && fabric.indexed && fabric.maps === 3;
  const d = m.detail, file = d && `${dir}/${d.file}`;
  if (!d || !existsSync(file)) return { fabric, ok: false, why: 'no detail atlas packed' };
  const img = readPng(readFileSync(file));
  const sized = img.ch === 4 && img.w === d.size[0] && img.h === d.size[1];
  const surf = b.surfaces ?? [{ first: 0, count: b.outer.triangles }], islands = new Set();
  for (const x of surf) for (let t = x.first; t < x.first + x.count; t++) islands.add(Math.round(b.uv[6 * t] / LOOK.ISLAND_U));
  const placed = new Set(d.islands.filter((i) => i.island < DETAIL_ISLANDS && i.at[0] >= 0 && i.at[1] >= 0 && i.at[0] < img.w && i.at[1] < img.h).map((i) => i.island));
  const unplaced = [...islands].filter((i) => !placed.has(i));
  let grooves = 0;
  const per = d.regions.map(() => ({ texels: 0, slope: 0 }));
  for (let o = 0; o < img.w * img.h; o++) {
    const px = img.px.subarray(4 * o, 4 * o + 4);
    if (px[0] < 0.45 * 255) grooves++;
    const k = px[3] / LOOK.REGION_STEP - 1;
    if (Number.isInteger(k) && k >= 0 && k < per.length) { per[k].texels++; per[k].slope = Math.max(per[k].slope, Math.abs(px[1] - 127.5) / 127.5 * LOOK.FOLD_SLOPE, Math.abs(px[2] - 127.5) / 127.5 * LOOK.FOLD_SLOPE); }
  }
  const names = d.regions.map((r) => r.name), want = regionsWanted(recipe);
  const regions = d.regions.map((r, k) => ({ name: r.name, texels: per[k].texels, slope: +per[k].slope.toFixed(3) }));
  const ok = fabric.ok && sized && unplaced.length === 0 && names.length <= DETAIL_REGIONS && want.every((w) => names.includes(w)) && regions.every((r) => r.texels > 0 && r.slope >= SLOPE_MIN) && grooves > 0;
  return { fabric, sized, islands: islands.size, unplaced, want, regions, grooves, ok };
}

// ---- make, pack and measure every onesie
const recipes = readdirSync(RECIPES).filter((f) => f.endsWith('.json')).sort().map((f) => JSON.parse(readFileSync(`${RECIPES}/${f}`, 'utf8')))
  .filter((r) => r.block === 'onesie' && (!ids.length || ids.includes(r.id)));
const { f: fitter } = fitterOf();
const BASE_LAYER = 'Adam/base-layer';
const G = [];
for (const recipe of recipes) {
  const t0 = performance.now(), band = 'infant';
  const { imp, made, ms, passes } = makeGarment(recipe, band);
  const rep = qa(imp, { band });
  const rows = rowsOf(imp, rep);
  const lv = imp.report.levels.map((l) => ({ level: l.level, triangles: l.triangles, target: l.target }));
  const own = ownOf(imp.editor);
  let out, packErr = null;
  try { out = pack(imp, rep, { root: GARMENTS, attribution: true }); } catch (e) { packErr = e.message; out = pack(imp, rep, { root: GARMENTS, force: true, attribution: true }); }
  const back = roundTrip(imp);
  const m = JSON.parse(readFileSync(`${out.dir}/garment.json`, 'utf8'));
  const lb = readFileSync(`${out.dir}/${m.lods.find((l) => l.level === 'editor').file}`);
  const lod = F.readLod(lb.buffer.slice(lb.byteOffset, lb.byteOffset + lb.byteLength));
  const data = { manifest: m, lod, level: 0 };
  const P = fitter.prepare(data);
  const ownRuntime = ownOf(P.X);
  const flagged = lod.correctives.filter((c) => c.bodyCorrectiveId >>> 31).length;
  const r = R.checkRecipe(recipe), p = R.paramsOf(r), { body: B } = referenceOf(band, 0.5), L = B.landmarks;
  // P6.1: the openings as asked, and where they end
  const b0 = made.built[0], hm = hems(b0), at = (name) => hm.loops.find((l) => l.name === name);
  const sl = p.sleeve === 'long' ? 'cuff' : 'sleeve', lg = p.legs === 'full' ? 'ankle' : 'leg';
  const wantOpen = ['neck', `${sl}.L`, `${sl}.R`, `${lg}.L`, `${lg}.R`];
  const ends = ['L', 'R'].map((sd) => {
    const arm = at(`${sl}.${sd}`), leg = at(`${lg}.${sd}`), el = L[`elbow.${sd}`], wr = L[`wrist.${sd}`];
    const armEnd = arm.pts.reduce((a, q) => a.map((x, k) => x + q[k] / arm.pts.length), [0, 0, 0]);
    // (a short sleeve's end nearer the shoulder than the elbow is; a long one's cuff within 3 cm of the wrist)
    const armOk = p.sleeve === 'long' ? len(sub(armEnd, wr)) < 0.03 : len(sub(armEnd, L[`shoulderTip.${sd}`])) < len(sub(el, L[`shoulderTip.${sd}`]));
    // (legs none: the leg hole under the crotch, over the knee; full: the ankle's ring within 3 cm over the ankle)
    const legOk = p.legs === 'full' ? Math.abs(leg.yMean - L[`ankle.${sd}`][1]) < 0.03 : leg.yMean < L.crotch[1] && leg.yMean > L[`knee.${sd}`][1];
    return { side: sd, arm: +len(sub(armEnd, p.sleeve === 'long' ? wr : el)).toFixed(4), armOk, legY: +leg.yMean.toFixed(4), legOk };
  });
  const rigid = m.rigidGroups ?? [];
  const snaps = rigid.filter((g) => g.name.startsWith('snap'));
  // (the snaps under the crotch: each snap's vertices within 3 cm of the crotch's landmark, under it)
  let snapsUnder = true;
  for (const g of snaps) {
    for (let v = 0; v < lod.vertices; v++) if (lod.rigidGroup[v] === g.id) {
      const q = v3(lod.positions, v);
      if (len(sub(q, L.crotch)) > 0.04 || q[1] > L.crotch[1]) { snapsUnder = false; break; }
    }
  }
  // P6.1: over the base layer: Outfit's order, and the runtime's fit over it on the infant (W12)
  const look = (id) => (id === m.id ? m : undefined);
  const worn = F.validateOutfit({ items: [{ slot: m.layer, garment: m.id }] }, 1, look, 0.5);
  const fit = fitter.fit(dnaText({ age: 1, sex: 0.5 }), [{ garment: data, slot: m.layer }]);
  const dist = fit.garments?.[0]?.distance ?? fit[0]?.distance;
  let insideLayer = null;
  if (dist?.length) { let c = 0; for (const d of dist) if (d < 0) c++; insideLayer = c / dist.length; }
  const who = WHO.map((w) => ({ ...w, why: unwearable(m, w) }));
  const g = {
    id: m.id, recipe: recipe.id, params: p, category: m.category, layer: m.layer, line: m.line, status: rep.status, packErr, levels: lv, passes,
    ms: { make: Math.round(ms.make), total: Math.round(performance.now() - t0) }, hems: { ...hm, loops: hm.loops.map(({ pts, ...l }) => l) }, pieces: pieces(b0),
    openings: m.openings.map((o) => o.name), wantOpen, ends, snaps: { names: snaps.map((s) => s.name), under: snapsUnder, rigid: rigid.map((x) => x.name) },
    layering: { order: worn.worn.items.map((i) => i.garment), issues: worn.issues.length, insideLayer, issuesFit: fit.issues ?? [] },
    wearable: { refused: who.filter((w) => w.why).map((w) => `${w.band} ${w.sex}`), ok: who.every((w) => !w.why === (w.band === 'infant')) },
    fills: REG.REGISTRY.categories[m.category]?.fills, weave: r.weave,
    own: { keys: own.length, flagged, same: own.length === ownRuntime.length && own.every((o, i) => ownRuntime[i].key === o.key && ownRuntime[i].vertices === o.vertices && Math.abs(ownRuntime[i].sumMm - o.sumMm) <= 0.01 * o.sumMm + 0.05) },
    packed: { recipeBeside: existsSync(`${out.dir}/recipe.json`), readBack: back, bytes: Object.fromEntries(m.lods.map((l) => [l.level, readFileSync(`${out.dir}/${l.file}`).length])) },
    look: lookPacked(recipe, m, out.dir, b0), rows,
  };
  G.push(g);
  console.log(`  ${g.id}: ${lv.map((l) => `${l.triangles}/${l.target}`).join(' ')}; rows whole ${rows.filter((x) => !x.fails.length).length} of ${rows.length}${rows.some((x) => x.fails.length) ? ` (${rows.filter((x) => x.fails.length).map((x) => `${x.body}: ${x.fails.join(', ')}`).join('; ')})` : ''}; own ${g.own.keys} keys; snaps ${snaps.length}; inside the base layer ${insideLayer === null ? '?' : pct(insideLayer)}; ${Math.round(g.ms.total / 1000)} s`);
  imp.editor?.free?.();
}

// ---- the checks
const results = { date: new Date().toISOString().slice(0, 10), checks: [], garments: G.map(({ rows, ...g }) => g), matrix: G.flatMap((g) => g.rows) };
const check = (name, ok, note = '') => { results.checks.push({ name, ok: !!ok, note }); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${note ? `: ${note}` : ''}`); };
const M = results.matrix;
const level = (g, name) => g.levels.find((l) => l.level === name);
check('P6: every onesie recipe made on the infant reference through compute with its own levels, one piece of cloth (its snaps their own)',
  G.length === recipes.length && G.length > 0 && G.every((g) => g.pieces === 1 + g.snaps.names.length), G.map((g) => `${short(g.id)} ${g.pieces} pieces, ${g.snaps.names.length} snaps`).join(', '));
check('P6: the editor level within its category\'s budget, the close and near within the street\'s targets',
  G.every((g) => ['editor', 'close', 'near'].every((n) => level(g, n).triangles <= level(g, n).target)), G.map((g) => `${short(g.id)} ${g.levels.map((l) => `${l.triangles}/${l.target}`).join(' ')}`).join(', '));
check('P6: the toddler line, worn by the infant alone (wearable() at sex 0, 0.5 and 1 on every band); onepiece, inner, filling the top and the bottom',
  G.every((g) => g.line === 'toddler' && g.wearable.ok && g.category === 'onepiece' && g.layer === 'inner' && JSON.stringify(g.fills) === '["top","bottom"]'),
  G.map((g) => `${short(g.id)} refused on ${g.wearable.refused.length} of ${WHO.length}`).join(', '));
check('P6: packed into the garments (the QA passed), read back the same by both sides, its recipe.json beside it',
  G.every((g) => !g.packErr && g.packed.recipeBeside && g.packed.readBack.length === 0), G.filter((g) => g.packErr || g.packed.readBack.length).map((g) => `${short(g.id)}: ${g.packErr ?? g.packed.readBack.join(', ')}`).join('; ') || `${G.length} of ${G.length}`);
check('P6.1: the bodice and the trouser one tube set (no waist opening), the openings as asked (the neck, short sleeves or cuffs, leg holes or ankles)',
  G.every((g) => !g.openings.includes('waist') && g.openings.length === g.wantOpen.length && g.wantOpen.every((o) => g.openings.includes(o))), G.map((g) => `${short(g.id)}: ${g.openings.join(' ')}`).join('; '));
check('P6.1: a short sleeve ends over the elbow and a long one\'s cuff at the wrist; legs none hold the leg holes between the crotch and the knee, full legs end at the ankle',
  G.every((g) => g.ends.every((e) => e.armOk && e.legOk)), G.map((g) => `${short(g.id)} ${g.ends.map((e) => `${e.side} ${e.armOk && e.legOk ? 'ok' : `arm ${e.arm} leg ${e.legY}`}`).join(' ')}`).join(', '));
check('P6.1: legs none have the snap crotch (three snaps, rigid, under the crotch); full legs none',
  G.every((g) => (g.params.legs === 'none' ? g.snaps.names.length === 3 && g.snaps.under : g.snaps.names.length === 0)), G.map((g) => `${short(g.id)} ${g.snaps.names.join(' ') || 'none'}${g.snaps.names.length ? (g.snaps.under ? ' under the crotch' : ' NOT under') : ''}`).join(', '));
check('P6.1: a knit from the shared library at its real size',
  G.every((g) => g.weave === 'knit' && g.look.fabric?.ok), G.map((g) => `${short(g.id)} ${g.look.fabric?.name}`).join(', '));
check('P6.1: over the base layer: Outfit wears it after the base layer, which stays first; the runtime fits it over the infant\'s base layer with no more of it inside than the rest gate',
  G.every((g) => g.layering.order[0] === BASE_LAYER && g.layering.order[1] === g.id && g.layering.insideLayer !== null && g.layering.insideLayer <= GATE.rest),
  G.map((g) => `${short(g.id)} ${g.layering.order.join(' > ')}, ${g.layering.insideLayer === null ? 'no distances' : pct(g.layering.insideLayer)} inside`).join('; '));
const worst = (k) => M.reduce((a, r) => (r[k] > a[k] ? r : a), M[0]);
check('P6.2: §14\'s gates unchanged on the infant\'s girth and proportions (1 year, thin and heavy, 6 months, 2.5 years), every row whole (no fixture)',
  M.length === G.length * Object.keys(DNA).length && M.every((r) => !r.fails.length),
  `${M.filter((r) => !r.fails.length).length} of ${M.length} whole; worst rest ${pct(worst('rest').rest)} (${worst('rest').body}), pose ${pct(worst('rom').rom)} (${short(worst('rom').id)} on ${worst('rom').body}), strain ${pct(worst('strainFail').strainFail)}, rigid ${worst('rigidMm').rigidMm.toFixed(2)} mm`);
check('ADR-0030: own correctives fitted on every onesie, packed flagged and read back the same',
  G.every((g) => g.own.keys > 0 && g.own.flagged === g.own.keys && g.own.same), G.map((g) => `${short(g.id)} ${g.own.keys}`).join(', '));
check('P6: every mesh closed and manifold, every opening a simple loop of the outer surface with no corner past 45°, no fold',
  G.every((g) => g.hems.open === 0 && g.hems.nonManifold === 0 && g.hems.folds === 0 && g.hems.loops.every((l) => l.simple && l.onOuter && l.corners === 0)),
  G.map((g) => `${short(g.id)} sharpest ${Math.max(...g.hems.loops.map((l) => l.sharpestDeg))}°, fold ${g.hems.worstFoldDeg}°${g.hems.loops.some((l) => l.corners) ? ` (${g.hems.loops.filter((l) => l.corners).map((l) => `${l.name} ${l.corners}`).join(', ')})` : ''}`).join(', '));
check('P6: the look: the fabric at its real size, its detail atlas with the crotch\'s and the hems\' fold regions (the knees\' with full legs, the elbows\' with long sleeves)',
  G.every((g) => g.look.ok), G.map((g) => `${short(g.id)} ${g.look.regions?.map((r) => r.name).join(' ') ?? g.look.why}`).join('; '));
const failed = results.checks.filter((c) => !c.ok);
console.log(`${results.checks.length - failed.length} of ${results.checks.length}`);
if (!ids.length) { mkdirSync(OUT, { recursive: true }); writeFileSync(`${OUT}/check.json`, `${JSON.stringify(results, null, 1)}\n`); }
process.exit(failed.length ? 1 : 0);
