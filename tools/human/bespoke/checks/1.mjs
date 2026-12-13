// Bespoke Phase 1's check (docs/adam/bespoke/PROMPT.md P1; ADR-0029 D2): the tube, the bodice and the trouser.
//   node tools/human/bespoke/checks/1.mjs [recipe id …] [--band b]   (PICTURES=1 also writes the QA's try-on pictures;
//   with recipe ids or a band it checks those alone and writes nothing)
// 1. P1.4: each recipe made on each of its bands, each level at its own density, through the importer's compute
//    without the reducer (its made levels): the editor's level within its category's budget, the close and near
//    levels within the street's targets (what the garment hides there); the middle and far levels reported;
// 2. P1.6 the matrix: each garment on every §14 body of its band (Phase K's ten adults, the teens, the child), at rest
//    and through §14's poses, against §14's gates unchanged (rest ≤ 0.5 %, the poses ≤ 2 %, strain past 0.5 on
//    ≤ 0.5 % of the area), row by row against the fixture of its category in Phase K's matrix (phase-k/check.json):
//    none worse (a row the fixture passes and the garment fails), and at least as many whole;
// 3. UVs in metres: each outer triangle's UV area against its area, and each edge's UV length against its length;
// 4. clean hems: each opening a closed loop of the outer surface with no corner sharper than a hem has, and the whole
//    mesh closed and manifold (every edge two triangles: the rim folded round every opening, the inner surface in);
// 5. P1.5: each packed (pack.mjs) and read back the same by both sides, its recipe.json beside it.
// Writes docs/adam/bespoke/phase-1/check.json. Exit 1 if a check fails.
import { readFileSync, writeFileSync, mkdirSync, readdirSync, existsSync, rmSync } from 'node:fs';
import { here } from '../../../clay.mjs';
import { makeGarment } from '../lib.mjs';
import { qa, POSES, TARGETS } from '../../wardrobe/import_qa.mjs';
import { pack, roundTrip } from '../../wardrobe/import_pack.mjs';

const OUT = here('docs/adam/bespoke/phase-1');
mkdirSync(OUT, { recursive: true });
const RECIPES = here('tools/human/bespoke/recipes');
const PICTURES = process.env.PICTURES === '1';
const results = { date: new Date().toISOString().slice(0, 10), checks: [], garments: [], matrix: [] };
const check = (name, ok, note = '') => { results.checks.push({ name, ok: !!ok, note }); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${note ? `: ${note}` : ''}`); };
const GATE = { rest: 0.005, rom: 0.02, strainFail: 0.005 };
const pct = (x) => `${(100 * x).toFixed(2)} %`;

// ---- §14's bodies and poses, over the QA's own (as Phase K's check)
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
const FIXTURE = { 'top.shortSleeve': 'tee', 'bottom.trousers': 'trousers' };

// ---- the measures of a made level
const v3 = (P, v) => [P[3 * v], P[3 * v + 1], P[3 * v + 2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const len = (a) => Math.hypot(...a);
const crossLen = (a, b) => len([a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]);
const centile = (xs, q) => { const s = [...xs].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(q * s.length))]; };

/** UVs in metres: each outer triangle's √(UV area / area), by area (the share of the cloth a texture lies on at its
 *  own scale), and where the share off it lies (the underarm's foot, the bridge's patch: rows meeting at an angle) */
function uvMetres(b) {
  const xs = [];
  let total = 0;
  for (let t = 0; t < b.outer.triangles; t++) {
    const p = [0, 1, 2].map((k) => v3(b.pos, b.tri[3 * t + k])), u = [0, 1, 2].map((k) => [b.uv[6 * t + 2 * k], b.uv[6 * t + 2 * k + 1]]);
    const a3 = crossLen(sub(p[1], p[0]), sub(p[2], p[0])) / 2;
    const au = Math.abs((u[1][0] - u[0][0]) * (u[2][1] - u[0][1]) - (u[2][0] - u[0][0]) * (u[1][1] - u[0][1])) / 2;
    if (a3 <= 1e-9) continue;
    xs.push([Math.sqrt(au / a3), a3, (p[0][1] + p[1][1] + p[2][1]) / 3]);
    total += a3;
  }
  xs.sort((a, c) => a[0] - c[0]);
  let acc = 0, median = 1;
  for (const [sc, a] of xs) { acc += a; if (acc >= total / 2) { median = sc; break; } }
  const off = xs.filter(([sc]) => sc < 0.8 || sc > 1.25);
  const offArea = off.reduce((s2, x) => s2 + x[1], 0);
  const offY = off.length ? off.reduce((s2, x) => s2 + x[1] * x[2], 0) / offArea : null;
  return { median, within: 1 - offArea / total, offAtY: offY, max: xs[xs.length - 1][0] };
}

/** the mesh closed and manifold; each opening a closed loop of outer edges, its sharpest corner (deg) */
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
    const simple = new Set(L).size === n;
    const onOuter = L.every((v, i) => outerEdges.has(key(v, L[(i + 1) % n])));
    const turn = L.map((v, i) => {
      const a = sub(v3(b.pos, v), v3(b.pos, L[(i - 1 + n) % n])), c = sub(v3(b.pos, L[(i + 1) % n]), v3(b.pos, v));
      const cos = (a[0] * c[0] + a[1] * c[1] + a[2] * c[2]) / Math.max(1e-12, len(a) * len(c));
      return (Math.acos(Math.max(-1, Math.min(1, cos))) * 180) / Math.PI;
    });
    const sorted = [...turn].sort((x, y) => y - x);
    return { name: o.name, points: n, simple, onOuter, corners: turn.filter((d) => d > 45).length, sharpestDeg: +sorted[0].toFixed(1), nextDeg: +(sorted[1] ?? 0).toFixed(1) };
  });
  return { open, nonManifold, loops };
}

// ---- every recipe on every band
const TMP = `${OUT}/.packed`;
rmSync(TMP, { recursive: true, force: true });
const args = process.argv.slice(2);
const bi = args.indexOf('--band'), only = bi >= 0 ? args.splice(bi, 2)[1] : undefined, ids = args.filter((a) => !a.startsWith('--'));
const partial = !!only || ids.length > 0;
const recipes = readdirSync(RECIPES).filter((f) => f.endsWith('.json')).sort().map((f) => JSON.parse(readFileSync(`${RECIPES}/${f}`, 'utf8')))
  .filter((r) => !ids.length || ids.includes(r.id)).map((r) => ({ ...r, bands: r.bands.filter((b) => !only || b === only) }));
for (const recipe of recipes) for (const band of recipe.bands) {
  const t0 = performance.now();
  const { imp, made, ms, passes } = makeGarment(recipe, band);
  const rep = qa(imp, { band, pictures: PICTURES ? `${OUT}/qa/${band}-${recipe.id}` : undefined });
  const fx = FIXTURE[imp.manifest.category];
  const rows = rep.fits.map((f) => {
    const poses = f.poses ?? {}, rom = Math.max(0, ...Object.values(poses));
    const fails = [];
    if ((f.restPenetration ?? 0) > GATE.rest) fails.push('rest');
    if (rom > GATE.rom) fails.push(`rom (${Object.entries(poses).filter(([, v]) => v > GATE.rom).map(([k]) => k).join(', ')})`);
    if ((f.strainFailArea ?? 0) > GATE.strainFail) fails.push('strain');
    const k = K.matrix.find((m) => m.id === `fixture/${band}/${fx}` && m.body === f.body);
    const fxFails = k?.fails ?? null;
    return { id: imp.manifest.id, band, body: f.body, rest: f.restPenetration, street: f.streetPenetration, strainFail: f.strainFailArea, rom, poses, fails, fixture: k ? { fails: k.fails, rest: k.rest, strainFail: k.strainFail, rom: k.rom } : null, worse: fails.length > 0 && fxFails !== null && fxFails.length === 0 };
  });
  results.matrix.push(...rows);
  const lv = imp.report.levels.map((l) => ({ level: l.level, triangles: l.triangles, target: l.target }));
  const out = pack(imp, rep, { root: TMP, force: true, attribution: false });
  const back = roundTrip(imp);
  const g = {
    id: imp.manifest.id, recipe: recipe.id, band, params: imp.recipe.params, category: imp.manifest.category, line: imp.manifest.line, status: rep.status, levels: lv,
    budget: imp.report.levels[0]?.budget ?? null, passes, ms: { make: Math.round(ms.make), total: Math.round(performance.now() - t0) },
    uv: uvMetres(made.built[0]), hems: hems(made.built[0]), pushed: made.built[0].pushed,
    packed: { files: out.files, recipeBeside: existsSync(`${out.dir}/recipe.json`), readBack: back },
    whole: rows.filter((r) => !r.fails.length).length, fixtureWhole: rows.filter((r) => r.fixture && !r.fixture.fails.length).length, worse: rows.filter((r) => r.worse).length, rows: rows.length,
  };
  results.garments.push(g);
  console.log(`  ${g.id}: ${lv.map((l) => `${l.triangles}/${l.target}`).join(' ')}; whole ${g.whole} of ${g.rows} (fixture ${g.fixtureWhole}), worse ${g.worse}; uv ${g.uv.median.toFixed(3)} (${pct(g.uv.within)} within); ${Math.round(g.ms.total / 1000)} s`);
  imp.editor?.free?.();
}
rmSync(TMP, { recursive: true, force: true });

// ---- the checks
const G = results.garments, M = results.matrix;
const near = (g, name) => g.levels.find((l) => l.level === name);
check('P1.4: every recipe made on every band through compute with its own levels (no reducer)', G.length === recipes.reduce((s, r) => s + r.bands.length, 0), `${G.length} garments from ${recipes.length} recipes`);
check('P1.4: the editor level within its category\'s budget', G.every((g) => g.levels[0].triangles <= g.levels[0].target), G.map((g) => `${g.id} ${g.levels[0].triangles}/${g.levels[0].target}`).join(', '));
for (const name of ['close', 'near']) {
  const over = G.filter((g) => { const l = near(g, name); return l && l.triangles > l.target; });
  check(`P1.4: the ${name} level within the street's target (what it hides there)`, over.length === 0, over.length ? over.map((g) => `${g.id} ${near(g, name).triangles}/${near(g, name).target}`).join(', ') : `${G.length} of ${G.length}`);
}
{
  const over = G.flatMap((g) => g.levels.filter((l) => ['middle', 'far'].includes(l.level) && l.triangles > l.target).map((l) => `${g.id} ${l.level} ${l.triangles}/${l.target}`));
  results.farLevelsOver = over;
  console.log(`note the middle and far levels over their targets: ${over.length ? over.join(', ') : 'none'}`);
}
for (const cat of Object.keys(FIXTURE)) for (const band of ['child', 'teen', 'adult']) {
  const rs = M.filter((r) => r.band === band && G.find((g) => g.id === r.id)?.category === cat);
  if (!rs.length) continue;
  const ids = [...new Set(rs.map((r) => r.id))];
  const per = ids.map((id) => { const x = rs.filter((r) => r.id === id); return { id, whole: x.filter((r) => !r.fails.length).length, fx: x.filter((r) => r.fixture && !r.fixture.fails.length).length, worse: x.filter((r) => r.worse) }; });
  check(`P1.6 the matrix, ${cat} on the ${band} bodies: none worse than the fixture, at least as many whole`, per.every((p) => p.worse.length === 0 && p.whole >= p.fx),
    per.map((p) => `${p.id.split('/').pop()} ${p.whole} of ${rs.filter((r) => r.id === p.id).length} whole (fixture ${p.fx})${p.worse.length ? `, worse: ${p.worse.map((w) => `${w.body} ${w.fails.join('; ')}`).join(', ')}` : ''}`).join('; '));
}
{
  const worst = (k) => M.reduce((a, r) => (r[k] > a[k] ? r : a), M[0]);
  const s = worst('strainFail'), m = worst('rom'), r0 = worst('rest');
  check('P1.6 §14\'s gates on every row (rest ≤ 0.5 %, poses ≤ 2 %, strain past 0.5 on ≤ 0.5 % of the area)', M.every((r) => !r.fails.length),
    `${M.filter((r) => !r.fails.length).length} of ${M.length} rows whole; the worst: rest ${pct(r0.rest)} (${r0.id} on ${r0.body}), poses ${pct(m.rom)} (${m.id} on ${m.body}), strain ${pct(s.strainFail)} (${s.id} on ${s.body})`);
}
check('P1.6 UVs in metres: each garment\'s median UV scale (by area) within 2 % of 1, and 95 % of its area within 0.8–1.25 of it',
  G.every((g) => Math.abs(g.uv.median - 1) <= 0.02 && g.uv.within >= 0.95),
  `median ${Math.min(...G.map((g) => g.uv.median)).toFixed(3)}–${Math.max(...G.map((g) => g.uv.median)).toFixed(3)}; within ${pct(Math.min(...G.map((g) => g.uv.within)))} at the least (${G.reduce((a, g) => (g.uv.within < a.uv.within ? g : a), G[0]).id}), the rest at y ${G.map((g) => g.uv.offAtY?.toFixed(2)).join(', ')} m`);
{
  const loops = G.flatMap((g) => g.hems.loops.map((l) => ({ ...l, id: g.id })));
  check('P1.6 clean hems: every mesh closed and manifold, every opening a simple loop of the outer surface',
    G.every((g) => g.hems.open === 0 && g.hems.nonManifold === 0) && loops.every((l) => l.simple && l.onOuter),
    `${G.filter((g) => g.hems.open === 0 && g.hems.nonManifold === 0).length} of ${G.length} closed, ${loops.filter((l) => l.simple && l.onOuter).length} of ${loops.length} openings`);
  // (a corner as designed: the V's point, one on the neck of a V; every other opening has none past 45°)
  const designed = (l) => (l.name === 'neck' && G.find((g) => g.id === l.id)?.params?.neck === 'v' ? 1 : 0);
  const off = loops.filter((l) => l.corners !== designed(l));
  const smooth = loops.filter((l) => !designed(l));
  const sharp = smooth.reduce((a, l) => (l.sharpestDeg > a.sharpestDeg ? l : a), smooth[0]);
  const vs = loops.filter((l) => designed(l));
  check('P1.6 clean hems: no corner past 45° on any opening but the V\'s point', off.length === 0,
    `${off.length ? `off: ${off.map((l) => `${l.id} ${l.name} ${l.corners}`).join(', ')}; ` : ''}the sharpest elsewhere ${sharp.sharpestDeg}° (${sharp.id} ${sharp.name})${vs.length ? `; the V's point ${Math.min(...vs.map((l) => l.sharpestDeg))}–${Math.max(...vs.map((l) => l.sharpestDeg))}°, the next on its neck ≤ ${Math.max(...vs.map((l) => l.nextDeg))}°` : ''}`);
}
check('P1.5 packed: each read back the same by both sides, its recipe.json beside it', G.every((g) => g.packed.readBack.length === 0 && g.packed.recipeBeside),
  G.filter((g) => g.packed.readBack.length || !g.packed.recipeBeside).map((g) => `${g.id}: ${g.packed.readBack.join('; ') || 'no recipe.json'}`).join(', ') || `${G.length} of ${G.length}`);

if (!partial) writeFileSync(`${OUT}/check.json`, `${JSON.stringify(results, (k, v) => (typeof v === 'number' && !Number.isInteger(v) ? +v.toPrecision(5) : v), 1)}\n`);
const failed = results.checks.filter((c) => !c.ok).length;
console.log(`${results.checks.length - failed} of ${results.checks.length}`);
process.exit(failed ? 1 : 0);
