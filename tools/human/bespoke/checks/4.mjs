// Bespoke Phase 4's check (docs/adam/bespoke/PROMPT.md P4): the women's line, its shells, tops and bottoms.
//   node tools/human/bespoke/checks/4.mjs [recipe id …] [--band b]   (with recipe ids or a band it checks those alone
//   and writes nothing)
// 1. every women's recipe made on the sex-0 references (teen and adult) through the importer's compute with its own
//    levels: the editor's level within its category's budget, the close and near within the street's targets (a
//    shell's near level kept at its own spacing, reported: makeLevels, P4.1); its
//    manifest's line `women`, cut on sex 0, worn on its bands at any sex (wearable(), D3, ADR-0035), and an
//    adult-only shape (the shells, a crop, a bare back, a single strap, booty shorts) by the adult's alone;
// 2. P4.1: the shells (the bra, the brief and the bikini's two) lifted as the base layer is: their outer surface
//    SHELL_OUT off the reference's skin;
// 3. P4.2: the bra's and the brief's categories base.top and base.bottom, their layer the base, adult only;
// 4. P4.3: a single strap's sides not mirrors (its bare armhole part of its neckline, the strap on the side asked for,
//    the neckline's ends a strap's height apart), the bodice's necklines (scoop, V, crew) and straps (wide, thin) and
//    backs (closed, bare) made as asked; the hide masks keep the bared skin drawn (in the editor and on the street: the
//    skin a scoop, a bare back, a single strap and a crop leave open uncovered), the belly under each other top hidden
//    on the street (the editor's own hide, its slit's views to 80°, draws what shows past a fitted top's hem);
// 5. P4.4: the booty shorts' hem at the buttocks' fold (the registry's bootyFold drop), the trousers' at the ankle;
// 6. P4.5: §14's gates unchanged on every row (rest ≤ 0.5 %, poses ≤ 2 %, strain past 0.5 on ≤ 0.5 % of the area) on
//    the women's bodies (Phase K's five women, the teen girl), row by row against the fixture of its category: none
//    worse, at least as many whole; the bra on the thin, heavy and muscular women; the thin straps with the arms up and
//    the straps of every sleeveless top and the bra on the street's spine, chest and neck alone (the armhole rule,
//    ADR-0029: the full rig's clavicle, shoulder01 and breast bones are the street's chest);
// 7. ADR-0030's own correctives fitted on every garment, packed flagged and read back the same (none on a garment no
//    pose leaves inside the body: then none packed);
// 8. every mesh closed and manifold, every opening a simple loop of the outer surface with no corner past 45° but a
//    designed one (a V's point; a single strap's two: its neckline's foot under the bare arm and its join at the
//    strap; a bra's and a bikini top's strap joins and gore at the neck and the band's corners at the armholes; a
//    brief's and a bikini bottom's gusset corners at the legs), the cloth nowhere folded back on itself;
// 9. the look (P3.3's): each garment's fabric from the shared library, its detail atlas packed and read back.
// Writes docs/adam/bespoke/phase-4/check.json. Exit 1 if a check fails.
import { readFileSync, writeFileSync, mkdirSync, readdirSync, existsSync, rmSync } from 'node:fs';
import { here } from '../../../clay.mjs';
import { makeGarment, referenceOf, LOOK, MAKE, MESH, R, REG } from '../lib.mjs';
import { FABRICS, fabricOf, readPng } from '../fabric.mjs';
import { qa, POSES, TARGETS } from '../../wardrobe/import_qa.mjs';
import { pack, roundTrip } from '../../wardrobe/import_pack.mjs';
import { fitterOf, F, dnaText, RIG } from '../../wardrobe/runtime_node.mjs';

const ts = (p) => import(new URL(`file://${here(p)}`).href);
const { unwearable } = await ts('src/human/wardrobe/format/registry.ts');
const { SHELL_OUT } = await ts('src/human/wardrobe/bespoke/shell.ts');
const { STREET_HIDE } = await ts('src/human/wardrobe/runtime/fitter.ts');

const OUT = here('docs/adam/bespoke/phase-4');
mkdirSync(OUT, { recursive: true });
const RECIPES = here('tools/human/bespoke/recipes');
const results = { date: new Date().toISOString().slice(0, 10), checks: [], garments: [], matrix: [] };
const check = (name, ok, note = '') => { results.checks.push({ name, ok: !!ok, note }); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${note ? `: ${note}` : ''}`); };
const GATE = { rest: 0.005, rom: 0.02, strainFail: 0.005, rigidMm: 0.5 };
const pct = (x) => `${(100 * x).toFixed(2)} %`;
const short = (id) => id.split('/').slice(1).join('/');

// ---- §14's bodies and poses, over the QA's own (as Phase K's check and Phases 1–3's)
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
// (the shells have no fixture: every row of theirs must be whole)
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
    const ys = L.map((v) => b.pos[3 * v + 1]);
    return { name: o.name, simple: new Set(L).size === n, onOuter: L.every((v, i) => outerEdges.has(key(v, L[(i + 1) % n]))), corners: turn.filter((d) => d > 45).length, sharpestDeg: +Math.max(...turn).toFixed(1),
      yMean: ys.reduce((a, y) => a + y, 0) / n, yMin: Math.min(...ys), yMax: Math.max(...ys), xMin: Math.min(...L.map((v) => b.pos[3 * v])), xMax: Math.max(...L.map((v) => b.pos[3 * v])) };
  });
  const tn = (t) => { const a = v3(b.pos, b.tri[3 * t]), c = sub(v3(b.pos, b.tri[3 * t + 1]), a), d = sub(v3(b.pos, b.tri[3 * t + 2]), a); const n = [c[1] * d[2] - c[2] * d[1], c[2] * d[0] - c[0] * d[2], c[0] * d[1] - c[1] * d[0]], l = len(n) || 1; return n.map((x) => x / l); };
  const byEdge = new Map();
  for (let t = 0; t < b.outer.triangles; t++) for (let k = 0; k < 3; k++) { const e = key(b.tri[3 * t + k], b.tri[3 * t + (k + 1) % 3]); (byEdge.get(e) ?? byEdge.set(e, []).get(e)).push(t); }
  let folds = 0, worstFold = 0;
  for (const tt of byEdge.values()) {
    if (tt.length !== 2) continue;
    const [p, q] = tt.map(tn), deg = (Math.acos(Math.max(-1, Math.min(1, p[0] * q[0] + p[1] * q[1] + p[2] * q[2]))) * 180) / Math.PI;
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
    const k = fx ? K.matrix.find((m) => m.id === `fixture/${band}/${fx}` && m.body === f.body) : null;
    return { id: imp.manifest.id, category: imp.manifest.category, band, body: f.body, rest: f.restPenetration, street: f.streetPenetration, strainFail: f.strainFailArea, rigidMm: f.rigidMm ?? 0, rom, poses, fails,
      fixture: k ? { fails: k.fails, rest: k.rest, strainFail: k.strainFail, rom: k.rom } : null, worse: fails.length > 0 && (!fx || (!!k && k.fails.length === 0)) };
  });
}

/** the garment's own correctives, key by key */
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
/** a mesh's pieces */
function components(b) {
  const n = b.pos.length / 3, up = Int32Array.from({ length: n }, (_, i) => i);
  const find = (i) => { while (up[i] !== i) { up[i] = up[up[i]]; i = up[i]; } return i; };
  for (let t = 0; t < b.tri.length; t += 3) for (let k = 1; k < 3; k++) { const a = find(b.tri[t]), c = find(b.tri[t + k]); if (a !== c) up[a] = c; }
  const roots = new Set();
  for (let t = 0; t < b.tri.length; t++) roots.add(find(b.tri[t]));
  return roots.size;
}
/** the sex-0 and sex-1 ends of each band, and the line's middle, against wearable() */
const WHO = [['teen', 15], ['adult', 30], ['child', 9]].flatMap(([band, age]) => [0, 0.49, 0.5, 1].map((sex) => ({ band, age, sex })));
/** the shapes the registry makes adult-only (D4): a recipe's */
const adultOnly = (r) => REG.REGISTRY.adultOnly.categories.includes(R.categoryOf(r))
  || REG.REGISTRY.adultOnly.shapes.some((sh) => sh.blocks.includes(r.block) && (!sh.param || sh.is.includes(String(R.paramsOf(r)[sh.param]))));

// ---- the look as packed (Phase 3's)
function regionsWanted(recipe, b) {
  const p = recipe.params ?? {};
  if (recipe.block === 'bra' || recipe.block === 'brief') return [];
  if (recipe.block === 'bodice') return ['hem.hem', ...(['hip', 'long'].includes(p.hem ?? 'hip') ? ['waist'] : []), ...(p.sleeve === 'long' ? ['elbow.L', 'elbow.R'] : [])];
  const legs = b.openings.filter((o) => /^(ankle|leg)\.[LR]$/.test(o.name)).map((o) => `hem.${o.name}`);
  return ['crotch.L', 'crotch.R', 'waist', ...(legs.length === 2 ? legs : ['hem.leg.L', 'hem.leg.R']), ...(['full', 'threeQuarter'].includes(p.length) ? ['knee.L', 'knee.R'] : [])];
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
  const size = [img.w, img.h], sized = img.ch === 4 && img.w === d.size[0] && img.h === d.size[1];
  const surf = b.surfaces ?? [{ first: 0, count: b.outer.triangles }], islands = new Set();
  for (const x of surf) for (let t = x.first; t < x.first + x.count; t++) islands.add(Math.round(b.uv[6 * t] / LOOK.ISLAND_U));
  const placed = new Set(d.islands.filter((i) => i.island < DETAIL_ISLANDS && i.at[0] >= 0 && i.at[1] >= 0 && i.at[0] < img.w && i.at[1] < img.h).map((i) => i.island));
  const unplaced = [...islands].filter((i) => !placed.has(i));
  let grooves = 0, threads = 0;
  const per = d.regions.map(() => ({ texels: 0, slope: 0 }));
  for (let o = 0; o < img.w * img.h; o++) {
    const px = img.px.subarray(4 * o, 4 * o + 4);
    if (px[0] < 0.45 * 255) grooves++; else if (px[0] > 0.55 * 255) threads++;
    const k = px[3] / LOOK.REGION_STEP - 1;
    if (Number.isInteger(k) && k >= 0 && k < per.length) { per[k].texels++; per[k].slope = Math.max(per[k].slope, Math.abs(px[1] - 127.5) / 127.5 * LOOK.FOLD_SLOPE, Math.abs(px[2] - 127.5) / 127.5 * LOOK.FOLD_SLOPE); }
  }
  const names = d.regions.map((r) => r.name), want = regionsWanted(recipe, b);
  const regions = d.regions.map((r, k) => ({ name: r.name, texels: per[k].texels, slope: +per[k].slope.toFixed(3) }));
  const denim = /denim/.test(f?.name ?? '');
  const ok = fabric.ok && sized && unplaced.length === 0 && names.length <= DETAIL_REGIONS && want.every((w) => names.includes(w)) && regions.every((r) => r.texels > 0 && r.slope >= SLOPE_MIN)
    && grooves > 0 && (!denim || (!!d.thread && threads > 0));
  return { fabric, size, sized, islands: islands.size, unplaced, want, regions, grooves, threads, denim, ok };
}

// ---- the street's bones a vertex may not carry where the armhole rule holds (ADR-0029: a strap on the spine, chest
// and neck alone; the full rig's clavicle, shoulder01 and breast bones ride the street's chest)
const BONES = RIG.bones.map((b) => (typeof b === 'string' ? b : b.street ?? b.name));
const ARM = /^(upperArm|forearm|hand|thumb|index|middle|ring|pinky)/;
/** the street's bones over the straps (the packed editor level's vertices over the reference's armpits, inside its
 *  shoulder tips): any arm bone breaks the rule */
function strapBones(lod, ref) {
  const L = ref.landmarks, yA = Math.max(L['armpit.L'][1], L['armpit.R'][1]) + 0.01, xT = Math.min(Math.abs(L['shoulderTip.L'][0]), Math.abs(L['shoulderTip.R'][0]));
  const seen = new Map(), n = lod.vertices, k = lod.influences;
  let strap = 0;
  for (let v = 0; v < n; v++) {
    const p = [lod.positions[3 * v], lod.positions[3 * v + 1], lod.positions[3 * v + 2]];
    if (p[1] < yA || Math.abs(p[0]) > xT) continue;
    strap++;
    for (let i = 0; i < k; i++) if (lod.skin.boneWeight[k * v + i] > 1e-4) { const nm = BONES[lod.skin.boneIndex[k * v + i]] ?? `#${lod.skin.boneIndex[k * v + i]}`; seen.set(nm, (seen.get(nm) ?? 0) + 1); }
  }
  const arm = [...seen.keys()].filter((b) => ARM.test(b));
  return { vertices: strap, bones: Object.fromEntries([...seen.entries()].sort((a, b) => b[1] - a[1])), arm, ok: strap > 0 && arm.length === 0 };
}

// ---- P4.3: the skin a garment leaves bare, on its reference (the base vertex nearest each probe)
/** probes of skin a cut leaves open (its own) and skin every top covers (the belly), on the body's rest positions */
function probesOf(recipe, pos, L) {
  const p = R.paramsOf(recipe), n = pos.length / 3;
  const near = (q, keep = () => true) => { let best = -1, bd = Infinity; for (let v = 0; v < n; v++) { const x = [pos[3 * v], pos[3 * v + 1], pos[3 * v + 2]]; if (!keep(x)) continue; const d = len(sub(x, q)); if (d < bd) { bd = d; best = v; } } return best; };
  const at = (x, y, sg) => { let z = sg > 0 ? -Infinity : Infinity; for (let v = 0; v < n; v++) if (Math.abs(pos[3 * v] - x) < 0.01 && Math.abs(pos[3 * v + 1] - y) < 0.01) z = sg > 0 ? Math.max(z, pos[3 * v + 2]) : Math.min(z, pos[3 * v + 2]); return near([x, y, z]); };
  const nb = L.neckBase, yA = Math.max(L['armpit.L'][1], L['armpit.R'][1]);
  const belly = ['belly', at(0, (L.waistFront[1] * 2 + yA) / 3, 1)];
  const open = p.hem === 'crop' ? [belly] : [], covered = p.hem === 'crop' ? [] : [belly];
  if (p.neck === 'scoop') open.push(['the scoop\'s chest', at(0, nb[1] - 0.035, 1)]);
  if (p.neck === 'v') open.push(['the V\'s chest', at(0, nb[1] - 0.04, 1)]);
  if (p.back === 'bare') open.push(['the bare back', at(0, (nb[1] + yA) / 2 - 0.01, -1)]);
  if (p.neck === 'oneShoulder') {
    const bare = p.shoulder === 'L' ? 'R' : 'L', tip = L[`shoulderTip.${bare}`];
    open.push([`the bare shoulder (${bare})`, near([(tip[0] + Math.sign(tip[0]) * 0.0) * 0.8, tip[1] + 0.01, tip[2]])]);
    open.push([`the bare collarbone (${bare})`, at(0.55 * tip[0], nb[1] - 0.03, 1)]);
  }
  if (p.straps === 'thin') { for (const sd of ['L', 'R']) { const tip = L[`shoulderTip.${sd}`]; open.push([`beside the thin strap (${sd}, at the shoulder's tip)`, near([0.92 * tip[0], tip[1] + 0.01, tip[2]])]); } }
  return { open, covered };
}

// ---- every recipe on every band
const TMP = `${OUT}/.packed`;
rmSync(TMP, { recursive: true, force: true });
const args = process.argv.slice(2);
const bi = args.indexOf('--band'), only = bi >= 0 ? args.splice(bi, 2)[1] : undefined, ids = args.filter((a) => !a.startsWith('--'));
const partial = !!only || ids.length > 0;
const recipes = readdirSync(RECIPES).filter((f) => f.endsWith('.json')).sort().map((f) => JSON.parse(readFileSync(`${RECIPES}/${f}`, 'utf8')))
  .filter((r) => r.line === 'women' && (!ids.length || ids.includes(r.id))).map((r) => ({ ...r, bands: r.bands.filter((b) => !only || b === only) }));
const { f: fitter } = fitterOf();
const bitOf = (c, v) => (c[v >> 5] >>> (v & 31)) & 1;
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
  const m = JSON.parse(readFileSync(`${out.dir}/garment.json`, 'utf8'));
  const lb = readFileSync(`${out.dir}/${m.lods.find((l) => l.level === 'editor').file}`);
  const lod = F.readLod(lb.buffer.slice(lb.byteOffset, lb.byteOffset + lb.byteLength));
  const p = fitter.prepare({ manifest: m, lod, level: 0 });
  const ownRuntime = ownOf(p.X);
  const flagged = lod.correctives.filter((c) => c.bodyCorrectiveId >>> 31).length;
  const r = R.checkRecipe(recipe), { body: B } = referenceOf(band, R.sexOfLine(r.line));
  // the line and the shape's bands
  const who = WHO.map((w) => ({ ...w, why: unwearable(m, w) }));
  const ao = adultOnly(r);
  const line = { line: m.line, authoredOn: m.authoredOn, adultOnly: ao, refused: who.filter((w) => w.why).map((w) => `${w.band} ${w.sex}`),
    ok: m.line === 'women' && m.authoredOn.sex === 0 && m.authoredOn.band === band && who.every((w) => !w.why === (!ao || w.band === 'adult')) && (!ao || band === 'adult') };
  // P4.1: a shell's outer surface off the skin
  let lift = null;
  if (R.blockSpec(r.block).construction === 'shell') {
    const b0 = made.built[0], seen = new Set(), ds = [];
    for (let t = 0; t < 3 * b0.outer.triangles; t++) { const v = b0.tri[t]; if (seen.has(v)) continue; seen.add(v); const h = B.nearest(v3(b0.pos, v), 0.05); if (h) ds.push(h.d); }
    ds.sort((a, c) => a - c);
    const q = (x) => ds[Math.floor(x * (ds.length - 1))];
    lift = { median: +(1000 * q(0.5)).toFixed(2), p10: +(1000 * q(0.1)).toFixed(2), p90: +(1000 * q(0.9)).toFixed(2), want: +(1000 * SHELL_OUT).toFixed(2) };
    lift.ok = Math.abs(lift.median - lift.want) <= 1 && lift.p10 >= lift.want - 2.5;
  }
  // P4.3: the hide on the reference, in the editor and on the street
  let hide = null;
  if (recipe.block === 'bodice' && band === 'adult') {
    fitter.fit(dnaText({ age: 30, sex: 0 }), [{ garment: { manifest: m, lod, level: 0 }, slot: m.layer }], { measure: false });
    const pos = fitter.current.body.pos, pr = probesOf(recipe, pos, B.landmarks);
    const ed = fitter.hide(0).covered[0], st = fitter.hide(0, STREET_HIDE).covered[0];
    const state = ([name, v]) => ({ name, vertex: v, editor: bitOf(ed, v) ? 'hidden' : 'drawn', street: bitOf(st, v) ? 'hidden' : 'drawn' });
    hide = { open: pr.open.map(state), covered: pr.covered.map(state) };
    hide.ok = hide.open.every((x) => x.editor === 'drawn' && x.street === 'drawn') && hide.covered.every((x) => x.street === 'hidden');
  }
  // P4.5: the straps' bones (a sleeveless top's and the bra's)
  const straps = (recipe.block === 'bra' || (recipe.block === 'bodice' && R.paramsOf(r).sleeve === 'none')) ? strapBones(lod, B) : null;
  const g = {
    id: imp.manifest.id, recipe: recipe.id, band, block: recipe.block, shell: MAKE.shellOf(r), params: imp.recipe.params, category: imp.manifest.category, layer: m.layer, line: imp.manifest.line, status: rep.status, levels: lv,
    passes, ms: { make: Math.round(ms.make), total: Math.round(performance.now() - t0) }, hems: hems(made.built[0]), pieces: components(made.built[0]),
    openings: m.openings.map((o) => o.name),
    own: { keys: own.length, vertices: own.reduce((s, o) => s + o.vertices, 0), flagged, same: own.length === ownRuntime.length && own.every((o, i) => ownRuntime[i].key === o.key && ownRuntime[i].vertices === o.vertices && Math.abs(ownRuntime[i].sumMm - o.sumMm) <= 0.01 * o.sumMm + 0.05) },
    packed: { recipeBeside: existsSync(`${out.dir}/recipe.json`), readBack: back }, lineOk: line, lift, hide, straps, look: lookPacked(recipe, m, out.dir, made.built[0]),
    ref: { bootyY: B.landmarks.crotch[1] - 0.12 * (B.landmarks.crotch[1] - (B.landmarks['knee.L'][1] + B.landmarks['knee.R'][1]) / 2), ankleY: (B.landmarks['ankle.L'][1] + B.landmarks['ankle.R'][1]) / 2 },
    whole: rows.filter((x) => !x.fails.length).length, fixtureWhole: rows.filter((x) => x.fixture && !x.fixture.fails.length).length, worse: rows.filter((x) => x.worse).length, rows: rows.length,
  };
  results.garments.push(g);
  console.log(`  ${g.id}: ${lv.map((l) => `${l.triangles}/${l.target}`).join(' ')}; whole ${g.whole} of ${g.rows} (fixture ${g.fixtureWhole}), worse ${g.worse}; own ${g.own.keys} keys${g.own.same ? '' : ' (runtime DIFFERS)'}${lift ? `; lift ${lift.median} mm (${lift.p10}–${lift.p90})` : ''}${hide ? `; hide ${hide.ok ? 'right' : 'WRONG'} (${[...hide.open, ...hide.covered].map((x) => `${x.name} ${x.editor}/${x.street}`).join(', ')})` : ''}${straps ? `; straps ${straps.ok ? 'spine/chest' : `ARM ${straps.arm.join(' ')}`}` : ''}; ${Math.round(g.ms.total / 1000)} s`);
  imp.editor?.free?.();
}
rmSync(TMP, { recursive: true, force: true });

// ---- the checks
const G = results.garments, M = results.matrix;
const level = (g, name) => g.levels.find((l) => l.level === name);
check('P4: every women\'s recipe made on the sex-0 references of its bands through compute with its own levels',
  G.length === recipes.reduce((s, r) => s + r.bands.length, 0) && G.every((g) => g.pieces === 1), `${G.length} garments from ${recipes.length} recipes, each one piece`);
check('P4: the editor level within its category\'s budget', G.every((g) => g.levels[0].triangles <= g.levels[0].target), G.map((g) => `${short(g.id)} ${g.levels[0].triangles}/${g.levels[0].target}`).join(', '));
for (const name of ['close', 'near']) {
  // (a shell's near level is kept at its own spacing, as makeLevels has it: painted on the body it was the skin)
  const held = (g) => name === 'near' && g.shell;
  const over = G.filter((g) => { const l = level(g, name); return l && !held(g) && l.triangles > l.target; });
  const kept = G.filter(held).map((g) => `${short(g.id)} ${level(g, name).triangles} (the street's ${level(g, name).target})`);
  const n = G.length - kept.length;
  check(`P4: the ${name} level within the street's target${name === 'near' ? ' (a shell\'s kept at its own spacing, reported)' : ''}`, over.length === 0,
    `${over.length ? `over: ${over.map((g) => `${g.id} ${level(g, name).triangles}/${level(g, name).target}`).join(', ')}` : `${n} of ${n}`}${kept.length ? `; kept: ${kept.join(', ')}` : ''}`);
}
check('P4: every garment the women\'s line, cut on sex 0, worn at any sex (ADR-0035) and on every band, its own and the others (since 7 Dec 2026 no age range set: worn at every age, D4\'s adult-only shapes under 18 aside) (wearable(), at sex 0, 0.49, 0.5 and 1 on the child, teen and adult); an adult-only shape on the adult alone',
  G.every((g) => g.lineOk.ok), G.filter((g) => !g.lineOk.ok).map((g) => `${g.id}: line ${g.lineOk.line}, sex ${g.lineOk.authoredOn?.sex}, refused ${g.lineOk.refused.join(', ')}`).join('; ')
    || `${G.length} of ${G.length}; adult-only: ${[...new Set(G.filter((g) => g.lineOk.adultOnly).map((g) => g.recipe))].join(', ')}`);
{
  const sh = G.filter((g) => g.lift);
  check(`P4.1: the shells lifted as the base layer is: their outer surface ${(1000 * SHELL_OUT).toFixed(1)} mm off the reference's skin (the median within 1 mm, the nearest tenth no more than 2.5 mm under)`,
    sh.length === 4 && sh.every((g) => g.lift.ok), sh.map((g) => `${g.recipe} ${g.lift.median} mm (${g.lift.p10}–${g.lift.p90})`).join(', '));
  check('P4.2: the bra and the brief (and the bikini\'s two) in base.top and base.bottom, on the base layer, adult only',
    sh.length === 4 && sh.every((g) => g.category === (g.block === 'bra' ? 'base.top' : 'base.bottom') && g.layer === 'base' && g.band === 'adult' && g.lineOk.adultOnly),
    sh.map((g) => `${g.recipe} ${g.category} ${g.layer} ${g.band}`).join(', '));
}
{
  const ones = G.filter((g) => g.params?.neck === 'oneShoulder');
  const why = ones.map((g) => {
    const bare = g.params.shoulder === 'L' ? 'R' : 'L', neck = g.hems.loops.find((l) => l.name === 'neck');
    const strapX = g.params.shoulder === 'L' ? neck.xMax : -neck.xMin;
    return { g, bare, ok: !g.openings.includes(`armhole.${bare}`) && g.openings.includes(`armhole.${g.params.shoulder}`) && neck.yMax - neck.yMin > 0.12 && strapX > 0.03,
      note: `${short(g.id)} strap ${g.params.shoulder} (its armhole an opening, the ${bare} one part of the neckline: ${g.openings.join(' ')}), the neckline ${(100 * (neck.yMax - neck.yMin)).toFixed(1)} cm from foot to strap` };
  });
  check('P4.3: a single strap\'s sides not mirrors: the strap on the side asked for, the bare side\'s armhole part of the neckline, which falls from the strap\'s neck to under the bare arm',
    ones.length === 2 && why.every((x) => x.ok) && new Set(ones.map((g) => g.params.shoulder)).size === 2, why.map((x) => x.note).join('; '));
  const hid = G.filter((g) => g.hide);
  check('P4.3: the hide masks keep the bared skin drawn (in the editor and on the street: a scoop\'s chest, a bare back, a single strap\'s bare shoulder and collarbone, beside a thin strap, a crop\'s belly), the belly under each other top hidden on the street',
    hid.length > 0 && hid.every((g) => g.hide.ok), hid.map((g) => `${g.recipe}: ${[...g.hide.open, ...g.hide.covered].map((x) => `${x.name} ${x.editor}/${x.street}`).join(', ')}`).join('; '));
  const bodices = G.filter((g) => g.block === 'bodice');
  const kinds = { neck: new Set(bodices.map((g) => g.params.neck)), straps: new Set(bodices.filter((g) => g.params.sleeve === 'none' && g.params.neck !== 'oneShoulder').map((g) => g.params.straps ?? 'wide')), back: new Set(bodices.map((g) => g.params.back ?? 'closed')), hem: new Set(bodices.map((g) => g.params.hem)) };
  check('P4.3: the women\'s tops made on the sex-0 references with each of the bodice\'s necklines (crew, V, scoop, a single strap), straps (wide, thin), backs (closed, bare) and hems (crop, at the waist, past it, at the hip)',
    ['crew', 'v', 'scoop', 'oneShoulder'].every((x) => kinds.neck.has(x)) && ['wide', 'thin'].every((x) => kinds.straps.has(x)) && ['closed', 'bare'].every((x) => kinds.back.has(x)) && ['crop', 'waist', 'pastWaist', 'hip'].every((x) => kinds.hem.has(x)),
    Object.entries(kinds).map(([k, v]) => `${k}: ${[...v].join(', ')}`).join('; '));
}
{
  const booty = G.filter((g) => g.params?.length === 'booty'), full = G.filter((g) => g.block === 'trouser' && g.params?.length === 'full');
  const legY = (g) => g.hems.loops.filter((l) => /^(leg|ankle)\./.test(l.name)).map((l) => l.yMean);
  check('P4.4: the booty shorts\' hem at the buttocks\' fold (bootyFold\'s drop, within 1 cm), the trousers\' at the ankle (within 6 cm over it)',
    booty.length > 0 && booty.every((g) => legY(g).every((y) => Math.abs(y - g.ref.bootyY) < 0.01)) && full.length > 0 && full.every((g) => legY(g).every((y) => y - g.ref.ankleY > 0 && y - g.ref.ankleY < 0.06)),
    [...booty.map((g) => `${short(g.id)} legs at ${legY(g).map((y) => (100 * y).toFixed(1)).join(', ')} cm, the fold at ${(100 * g.ref.bootyY).toFixed(1)}`), ...full.map((g) => `${short(g.id)} ${legY(g).map((y) => (100 * (y - g.ref.ankleY)).toFixed(1)).join(', ')} cm over the ankle`)].join('; '));
}
for (const cat of [...Object.keys(FIXTURE), 'base.top', 'base.bottom']) for (const band of ['teen', 'adult']) {
  const rs = M.filter((r) => r.band === band && r.category === cat);
  if (!rs.length) continue;
  const gids = [...new Set(rs.map((r) => r.id))];
  const per = gids.map((id) => { const x = rs.filter((r) => r.id === id); return { id, n: x.length, whole: x.filter((r) => !r.fails.length).length, fx: x.filter((r) => r.fixture && !r.fixture.fails.length).length, worse: x.filter((r) => r.worse) }; });
  const noFixture = !FIXTURE[cat];
  check(`P4.5 the matrix, ${cat} on the ${band} women's bodies: ${noFixture ? 'every row whole (no fixture)' : 'none worse than the fixture, at least as many whole'}`, per.every((q) => q.worse.length === 0 && (noFixture ? q.whole === q.n : q.whole >= q.fx)),
    per.map((q) => `${q.id.split('/').pop()} ${q.whole} of ${q.n} whole${noFixture ? '' : ` (fixture ${q.fx})`}${q.worse.length ? `, worse: ${q.worse.map((w) => `${w.body} ${w.fails.join('; ')}`).join(', ')}` : ''}`).join('; '));
}
{
  const worst = (k) => M.reduce((a, r) => (r[k] > a[k] ? r : a), M[0]);
  const s = worst('strainFail'), m = worst('rom'), r0 = worst('rest');
  check('P4.5 §14\'s gates on every row (rest ≤ 0.5 %, poses ≤ 2 %, strain past 0.5 on ≤ 0.5 % of the area)', M.every((r) => !r.fails.length),
    `${M.filter((r) => !r.fails.length).length} of ${M.length} rows whole; the worst: rest ${pct(r0.rest)} (${r0.id} on ${r0.body}), poses ${pct(m.rom)} (${m.id} on ${m.body}), strain ${pct(s.strainFail)} (${s.id} on ${s.body})`);
  const bra = M.filter((r) => /\/women-(bra|bikini-top)$/.test(r.id) && /thin F|heavy F|muscular F/.test(r.body));
  check('P4.5: the bra and the bikini top whole on the thin, heavy and muscular women', bra.length === 6 && bra.every((r) => !r.fails.length),
    bra.map((r) => `${r.id.split('/').pop()} on ${r.body}: poses ${pct(r.rom)}, strain ${pct(r.strainFail)}${r.fails.length ? ` (${r.fails.join('; ')})` : ''}`).join(', '));
  const thin = M.filter((r) => /\/women-tank-thin$/.test(r.id));
  check('P4.5: the thin straps whole with the arms up (to 170°) on every woman', thin.length > 0 && thin.every((r) => ['arms up', 'arms up 170'].every((k) => (r.poses[k] ?? 0) <= GATE.rom) && !r.fails.length),
    thin.map((r) => `${r.body}: arms up ${pct(r.poses['arms up'] ?? 0)}, 170° ${pct(r.poses['arms up 170'] ?? 0)}`).join(', '));
  const st = G.filter((g) => g.straps);
  check('P4.5: the armhole rule: the straps of every sleeveless top and of the bra on the street\'s spine, chest and neck alone (no street arm bone over the armpits, inside the shoulders\' tips)',
    st.length > 0 && st.every((g) => g.straps.ok), st.map((g) => `${short(g.id)} ${g.straps.vertices} vertices: ${Object.keys(g.straps.bones).join(' ')}${g.straps.arm.length ? ` (ARM: ${g.straps.arm.join(' ')})` : ''}`).join('; '));
}
check('ADR-0030: every garment\'s own correctives fitted, packed flagged, and read back by the runtime the same key by key (a garment no pose leaves inside the body: none, and none packed)',
  G.every((g) => g.own.same && (g.own.keys > 0 ? g.own.flagged > 0 : g.own.flagged === 0)), G.map((g) => `${short(g.id)} ${g.own.keys} keys, ${g.own.vertices} vertices${g.own.same ? '' : ' (the runtime DIFFERS)'}`).join(', '));
{
  const loops = G.flatMap((g) => g.hems.loops.map((l) => ({ ...l, id: g.id, block: g.block, v: g.params?.neck === 'v', one: g.params?.neck === 'oneShoulder' })));
  // designed corners: a V's point; a single strap's neckline: its foot under the bare arm and its turn at the strap; a
  // bra's (and a bikini top's) neck: the straps' joins front and back and the gore, its armholes the band's corners
  // under the cups; a brief's (and a bikini bottom's) legs: the gusset's corners and the leg's turn up to the hip
  const designed = (l) => {
    const upTo = (n) => Array.from({ length: n + 1 }, (_, i) => i);
    if (l.block === 'bra') return l.name === 'neck' ? upTo(6) : /^armhole/.test(l.name) ? upTo(2) : [0];
    if (l.block === 'brief') return /^leg/.test(l.name) ? upTo(3) : [0];
    return l.name === 'neck' && l.v ? [1] : l.name === 'neck' && l.one ? [0, 1, 2] : [0];
  };
  const off = loops.filter((l) => !designed(l).includes(l.corners));
  const folded = G.filter((g) => g.hems.folds > 0), sharpest = G.reduce((a, g) => (g.hems.worstFoldDeg > a.hems.worstFoldDeg ? g : a), G[0]);
  check(`P4: every mesh closed and manifold, every opening a simple loop of the outer surface, no corner past 45° but a designed one, the cloth nowhere folded back on itself (no edge of the outer surface past ${MESH.FOLD}°)`,
    G.every((g) => g.hems.open === 0 && g.hems.nonManifold === 0) && loops.every((l) => l.simple && l.onOuter) && off.length === 0 && folded.length === 0,
    `${G.filter((g) => g.hems.open === 0 && g.hems.nonManifold === 0).length} of ${G.length} closed, ${loops.filter((l) => l.simple && l.onOuter).length} of ${loops.length} openings${off.length ? `; corners: ${off.map((l) => `${l.id} ${l.name} ${l.corners} (${l.sharpestDeg}°)`).join(', ')}` : ''}; folds: ${folded.length ? folded.map((g) => `${g.id} ${g.hems.folds}`).join(', ') : 'none'}, the sharpest edge ${sharpest.hems.worstFoldDeg}° (${sharpest.id})`);
}
check('P4 packed: each read back the same by both sides, its recipe.json beside it', G.every((g) => g.packed.readBack.length === 0 && g.packed.recipeBeside),
  G.filter((g) => g.packed.readBack.length || !g.packed.recipeBeside).map((g) => `${g.id}: ${g.packed.readBack.join('; ') || 'no recipe.json'}`).join(', ') || `${G.length} of ${G.length}`);
check('P4 the look: each garment\'s fabric from the shared library at its real size, its detail atlas packed and read back, its seams and fold regions drawn',
  G.every((g) => g.look.ok), G.map((g) => `${short(g.id)} ${g.look.fabric.name}${g.look.ok ? '' : ` (WRONG: ${g.look.why ?? JSON.stringify({ fabric: g.look.fabric.ok, sized: g.look.sized, unplaced: g.look.unplaced, want: g.look.want, regions: g.look.regions, grooves: g.look.grooves })})`}`).join(', '));

if (!partial) writeFileSync(`${OUT}/check.json`, `${JSON.stringify(results, (k, v) => (typeof v === 'number' && !Number.isInteger(v) ? +v.toPrecision(5) : v), 1)}\n`);
const failed = results.checks.filter((c) => !c.ok).length;
console.log(`${results.checks.length - failed} of ${results.checks.length}`);
process.exit(failed ? 1 : 0);
