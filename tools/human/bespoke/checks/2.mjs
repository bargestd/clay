// Bespoke Phase 2's check (docs/adam/bespoke/PROMPT.md P2; ADR-0029, ADR-0030): the junctions, the vest and the
// shorts.
//   node tools/human/bespoke/checks/2.mjs [recipe id …] [--band b]   (with recipe ids or a band it checks those alone
//   and writes nothing)
// 1. P2.3: the vest and the shorts made on each of their bands, and the tee and the trousers remade, through the
//    importer's compute with their own levels: the editor's level within its category's budget, the close and near
//    within the street's targets;
// 2. P2.4, the phase's done-when: a vest with the arms raised (150°, 170°) and a bottom (the shorts, the trousers)
//    squatting and sitting within 2 % on every §14 body of its band (Phase K's ten adults, the teens, the child);
// 3. §14's gates unchanged on every row of every garment (rest ≤ 0.5 %, the poses ≤ 2 %, strain past 0.5 on ≤ 0.5 % of
//    the area), row by row against the fixture of its category in Phase K's matrix: none worse, at least as many whole;
// 4. ADR-0030, the junctions' room in motion (P2.1's gusset under the arm, P2.2's at the crotch): each garment's own
//    correctives fitted at its editor and close levels; what they did (the adult vest and shorts made again without
//    them, the same poses on the same bodies); packed flagged and read back by the runtime (the Fitter, as the worker
//    prepares a garment) the same, key by key;
// 5. P2.1, P2.2: every mesh closed and manifold, every opening (the vest's armholes, the shorts' legs) a simple loop of
//    the outer surface with no corner past 45° but a V's point, the cloth nowhere folded back on itself (an edge of the
//    outer surface whose triangles face apart past mesh.ts's FOLD); packed and read back the same by both sides.
// Writes docs/adam/bespoke/phase-2/check.json. Exit 1 if a check fails.
import { readFileSync, writeFileSync, mkdirSync, readdirSync, existsSync, rmSync } from 'node:fs';
import { here } from '../../../clay.mjs';
import { makeGarment, MESH } from '../lib.mjs';
import { P } from '../../wardrobe/import_ctx.mjs';
import { qa, POSES, TARGETS } from '../../wardrobe/import_qa.mjs';
import { pack, roundTrip } from '../../wardrobe/import_pack.mjs';
import { fitterOf, F } from '../../wardrobe/runtime_node.mjs';

const OUT = here('docs/adam/bespoke/phase-2');
mkdirSync(OUT, { recursive: true });
const RECIPES = here('tools/human/bespoke/recipes');
const results = { date: new Date().toISOString().slice(0, 10), checks: [], garments: [], matrix: [], without: [] };
const check = (name, ok, note = '') => { results.checks.push({ name, ok: !!ok, note }); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${note ? `: ${note}` : ''}`); };
const GATE = { rest: 0.005, rom: 0.02, strainFail: 0.005 };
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
const FIXTURE = { 'top.shortSleeve': 'tee', 'top.sleeveless': 'vest', 'bottom.trousers': 'trousers', 'bottom.shorts': 'shorts' };
/** the done-when's poses by category: a vest's arms raised, a bottom squatting and sitting */
const DONE_WHEN = { 'top.sleeveless': ['arms up', 'arms up 170'], 'bottom.shorts': ['squat', 'sitting'], 'bottom.trousers': ['squat', 'sitting'] };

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
    const k = K.matrix.find((m) => m.id === `fixture/${band}/${fx}` && m.body === f.body);
    return { id: imp.manifest.id, category: imp.manifest.category, band, body: f.body, rest: f.restPenetration, street: f.streetPenetration, strainFail: f.strainFailArea, rom, poses, fails,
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

// ---- every recipe on every band
const TMP = `${OUT}/.packed`;
rmSync(TMP, { recursive: true, force: true });
const args = process.argv.slice(2);
const bi = args.indexOf('--band'), only = bi >= 0 ? args.splice(bi, 2)[1] : undefined, ids = args.filter((a) => !a.startsWith('--'));
const partial = !!only || ids.length > 0;
const recipes = readdirSync(RECIPES).filter((f) => f.endsWith('.json')).sort().map((f) => JSON.parse(readFileSync(`${RECIPES}/${f}`, 'utf8')))
  .filter((r) => !ids.length || ids.includes(r.id)).map((r) => ({ ...r, bands: r.bands.filter((b) => !only || b === only) }));
const { f: fitter } = fitterOf();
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
  const g = {
    id: imp.manifest.id, recipe: recipe.id, band, params: imp.recipe.params, category: imp.manifest.category, line: imp.manifest.line, status: rep.status, levels: lv,
    passes, ms: { make: Math.round(ms.make), total: Math.round(performance.now() - t0) }, hems: hems(made.built[0]),
    own: { keys: own.length, vertices: own.reduce((s, o) => s + o.vertices, 0), flagged, runtime: ownRuntime, tool: own,
      same: own.length === ownRuntime.length && own.every((o, i) => ownRuntime[i].key === o.key && ownRuntime[i].vertices === o.vertices && Math.abs(ownRuntime[i].sumMm - o.sumMm) <= 0.01 * o.sumMm + 0.05) },
    packed: { files: out.files, recipeBeside: existsSync(`${out.dir}/recipe.json`), readBack: back },
    whole: rows.filter((r) => !r.fails.length).length, fixtureWhole: rows.filter((r) => r.fixture && !r.fixture.fails.length).length, worse: rows.filter((r) => r.worse).length, rows: rows.length,
  };
  results.garments.push(g);
  console.log(`  ${g.id}: ${lv.map((l) => `${l.triangles}/${l.target}`).join(' ')}; whole ${g.whole} of ${g.rows} (fixture ${g.fixtureWhole}), worse ${g.worse}; own ${g.own.keys} keys ${g.own.vertices} vertices (runtime ${g.own.same ? 'the same' : 'DIFFERS'}); ${Math.round(g.ms.total / 1000)} s`);
  imp.editor?.free?.();
  // without the own correctives: the adult vest and shorts made again, the same bodies and poses
  if (band === 'adult' && DONE_WHEN[g.category] && g.category !== 'bottom.trousers') {
    const passesWas = P.OWN_CORRECTIVES.passes;
    P.OWN_CORRECTIVES.passes = 0;
    try {
      const w = makeGarment(recipe, band);
      const r0 = rowsOf(w.imp, qa(w.imp, { band }), band);
      results.without.push(...r0.map((r) => ({ id: r.id, body: r.body, poses: r.poses, fails: r.fails })));
      w.imp.editor?.free?.();
    } finally { P.OWN_CORRECTIVES.passes = passesWas; }
  }
}
rmSync(TMP, { recursive: true, force: true });

// ---- the checks
const G = results.garments, M = results.matrix;
const level = (g, name) => g.levels.find((l) => l.level === name);
check('P2.3: every recipe made on every band (the vest and the shorts, the tee and the trousers remade) through compute with its own levels',
  G.length === recipes.reduce((s, r) => s + r.bands.length, 0), `${G.length} garments from ${recipes.length} recipes`);
check('P2.3: the editor level within its category\'s budget', G.every((g) => g.levels[0].triangles <= g.levels[0].target), G.map((g) => `${g.id.split('/').slice(1).join('/')} ${g.levels[0].triangles}/${g.levels[0].target}`).join(', '));
for (const name of ['close', 'near']) {
  const over = G.filter((g) => { const l = level(g, name); return l && l.triangles > l.target; });
  check(`P2.3: the ${name} level within the street's target (what it hides there)`, over.length === 0, over.length ? over.map((g) => `${g.id} ${level(g, name).triangles}/${level(g, name).target}`).join(', ') : `${G.length} of ${G.length}`);
}
for (const [cat, poses] of Object.entries(DONE_WHEN)) {
  const rs = M.filter((r) => r.category === cat);
  if (!rs.length) continue;
  const worst = poses.map((p) => rs.reduce((a, r) => ((r.poses[p] ?? 0) > (a.poses[p] ?? 0) ? r : a), rs[0]));
  check(`P2.4 the done-when: ${cat} ${poses.join(' and ')} within 2 % on every body`, rs.every((r) => poses.every((p) => (r.poses[p] ?? 0) <= GATE.rom)),
    `${rs.length} rows; the worst: ${poses.map((p, i) => `${p} ${pct(worst[i].poses[p] ?? 0)} (${worst[i].id.split('/').slice(1).join('/')} on ${worst[i].body})`).join(', ')}`);
}
for (const cat of Object.keys(FIXTURE)) for (const band of ['child', 'teen', 'adult']) {
  const rs = M.filter((r) => r.band === band && r.category === cat);
  if (!rs.length) continue;
  const gids = [...new Set(rs.map((r) => r.id))];
  const per = gids.map((id) => { const x = rs.filter((r) => r.id === id); return { id, n: x.length, whole: x.filter((r) => !r.fails.length).length, fx: x.filter((r) => r.fixture && !r.fixture.fails.length).length, worse: x.filter((r) => r.worse) }; });
  check(`P2.4 the matrix, ${cat} on the ${band} bodies: none worse than the fixture, at least as many whole`, per.every((q) => q.worse.length === 0 && q.whole >= q.fx),
    per.map((q) => `${q.id.split('/').pop()} ${q.whole} of ${q.n} whole (fixture ${q.fx})${q.worse.length ? `, worse: ${q.worse.map((w) => `${w.body} ${w.fails.join('; ')}`).join(', ')}` : ''}`).join('; '));
}
{
  const worst = (k) => M.reduce((a, r) => (r[k] > a[k] ? r : a), M[0]);
  const s = worst('strainFail'), m = worst('rom'), r0 = worst('rest');
  check('P2.4 §14\'s gates on every row (rest ≤ 0.5 %, poses ≤ 2 %, strain past 0.5 on ≤ 0.5 % of the area)', M.every((r) => !r.fails.length),
    `${M.filter((r) => !r.fails.length).length} of ${M.length} rows whole; the worst: rest ${pct(r0.rest)} (${r0.id} on ${r0.body}), poses ${pct(m.rom)} (${m.id} on ${m.body}), strain ${pct(s.strainFail)} (${s.id} on ${s.body})`);
}
check('ADR-0030: every garment\'s own correctives fitted, packed flagged, and read back by the runtime the same key by key',
  G.every((g) => g.own.keys > 0 && g.own.flagged > 0 && g.own.same),
  G.map((g) => `${g.id.split('/').slice(1).join('/')} ${g.own.keys} keys, ${g.own.vertices} vertices${g.own.same ? '' : ' (the runtime DIFFERS)'}`).join(', '));
if (results.without.length) {
  const by = (id) => results.without.filter((r) => r.id === id);
  const notes = [...new Set(results.without.map((r) => r.id))].map((id) => {
    const cat = G.find((g) => g.id === id).category, poses = DONE_WHEN[cat], w0 = by(id), w1 = M.filter((r) => r.id === id);
    const worst = (rs) => Math.max(...rs.flatMap((r) => poses.map((p) => r.poses[p] ?? 0)));
    return { id, before: worst(w0), after: worst(w1), wholeBefore: w0.filter((r) => !r.fails.length).length, wholeAfter: w1.filter((r) => !r.fails.length).length, n: w1.length };
  });
  results.ownEffect = notes;
  check('ADR-0030: the own correctives take the done-when\'s worst row down, and lose no row', notes.every((n) => n.after <= n.before && n.wholeAfter >= n.wholeBefore),
    notes.map((n) => `${n.id.split('/').slice(1).join('/')}: worst ${pct(n.before)} → ${pct(n.after)}, whole ${n.wholeBefore} → ${n.wholeAfter} of ${n.n}`).join('; '));
}
{
  const loops = G.flatMap((g) => g.hems.loops.map((l) => ({ ...l, id: g.id, v: g.params?.neck === 'v' || g.params?.neck === 'camp', vents: g.params?.vents === 'side' })));
  // a V's point, and since Phase 3 (whose recipes this check also makes) a camp collar's point and a side vent's arch, as check 3 has it
  const designed = (l) => (l.name === 'neck' && l.v ? [1] : l.vents && /^leg\./.test(l.name) ? [0, 1, 2, 3] : [0]);
  const off = loops.filter((l) => !designed(l).includes(l.corners));
  const folded = G.filter((g) => g.hems.folds > 0), sharpest = G.reduce((a, g) => (g.hems.worstFoldDeg > a.hems.worstFoldDeg ? g : a), G[0]);
  check(`P2.1, P2.2: every mesh closed and manifold, every opening a simple loop of the outer surface, no corner past 45° but a V's point, the cloth nowhere folded back on itself (no edge of the outer surface past ${MESH.FOLD}°)`,
    G.every((g) => g.hems.open === 0 && g.hems.nonManifold === 0) && loops.every((l) => l.simple && l.onOuter) && off.length === 0 && folded.length === 0,
    `${G.filter((g) => g.hems.open === 0 && g.hems.nonManifold === 0).length} of ${G.length} closed, ${loops.filter((l) => l.simple && l.onOuter).length} of ${loops.length} openings${off.length ? `; corners: ${off.map((l) => `${l.id} ${l.name} ${l.corners}`).join(', ')}` : ''}; folds: ${folded.length ? folded.map((g) => `${g.id} ${g.hems.folds}`).join(', ') : 'none'}, the sharpest edge ${sharpest.hems.worstFoldDeg}° (${sharpest.id})`);
}
check('P2.3 packed: each read back the same by both sides, its recipe.json beside it', G.every((g) => g.packed.readBack.length === 0 && g.packed.recipeBeside),
  G.filter((g) => g.packed.readBack.length || !g.packed.recipeBeside).map((g) => `${g.id}: ${g.packed.readBack.join('; ') || 'no recipe.json'}`).join(', ') || `${G.length} of ${G.length}`);

if (!partial) writeFileSync(`${OUT}/check.json`, `${JSON.stringify(results, (k, v) => (typeof v === 'number' && !Number.isInteger(v) ? +v.toPrecision(5) : v), 1)}\n`);
const failed = results.checks.filter((c) => !c.ok).length;
console.log(`${results.checks.length - failed} of ${results.checks.length}`);
process.exit(failed ? 1 : 0);
