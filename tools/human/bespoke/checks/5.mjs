// Bespoke Phase 5's check (docs/adam/bespoke/PROMPT.md P5): the hangs, the skirts and the dresses.
//   node tools/human/bespoke/checks/5.mjs --make [recipe id …] [--band b]   make, pack and measure (one garment a
//                                                                           file in .cache/bespoke/phase-5; several
//                                                                           of these may run side by side)
//   node tools/human/bespoke/checks/5.mjs                                   the checks over every garment measured;
//                                                                           writes docs/adam/bespoke/phase-5/check.json
// 1. every skirt and dress recipe made on the sex-0 references of its bands through the importer's compute with its
//    own levels, within the budgets; the women's line, worn on its band at any sex (ADR-0035), an adult-only shape (a mini,
//    a single strap) by the adult's alone; packed into the garments with its recipe beside it, read back the same;
// 2. P5.1: each hem at its length's height (registry adultOnly's drops; a full length at the ankle's top), the flare
//    growing the hem (a tight hang's hem within the hips' girth, a flared one past it), a slit's V to its top on its
//    side; the tight dress narrow with a back vent, the loose one flared from its waist;
// 3. P5.2 (ADR-0032): no cloth on a shin or a foot, a slit's panels on their own leg alone, the waist on the pelvis
//    and the spine alone;
// 4. P5.3 (ADR-0034): the drape run at tool time (its poses, frames and cost), the correctives fitted from it packed
//    flagged and read back the same, a symmetric garment's mirrored;
// 5. §14's gates unchanged on every row (no fixture: every row whole) on Phase K's five women and the teen girl;
// 6. the game's clips (Clay's people pack, read in place, each at 8 moments) on the band's women, with the runtime's
//    Fitter and the full rig's correctives, in flat shoes, and a full length in 8 cm heels too: the walk, run, stop
//    and turn clips (and every other, reported) no frame past 2 % inside, the hem round both legs in every frame
//    (each leg through its loop once, the same way: never split between them, never through a shin), a full length's
//    hem over the floor in every frame;
// 7. a tight dress strides without failing the strain gate, read by §14's own reader (what the cloth adds over its
//    cage's change, `strains_at`): past 0.5 on no more than 0.5 % of the area, the hang's cloth (under the hip line)
//    in every frame of the game's walks and the whole dress in the QA's 20° stride each way; the 35° and 55° strides
//    reported, not gated;
// 8. every mesh closed and manifold, every opening a simple loop of the outer surface with no corner past 45° but a
//    designed one (a slit's top and its two feet; the bodice's, as Phase 4's), the cloth nowhere folded back;
// 9. the look (P3.3's): each garment's fabric from the shared library, its detail atlas with the waist's and the
//    hem's fold regions.
// Exit 1 if a check fails.
import { readFileSync, writeFileSync, mkdirSync, readdirSync, existsSync, rmSync } from 'node:fs';
import { here, clay } from '../../../clay.mjs';
import { makeGarment, referenceOf, LOOK, MAKE, MESH, R, REG } from '../lib.mjs';
import { FABRICS, fabricOf, readPng } from '../fabric.mjs';
import { qa, POSES, TARGETS } from '../../wardrobe/import_qa.mjs';
import { pack, roundTrip, GARMENTS } from '../../wardrobe/import_pack.mjs';
import { fitterOf, F, dnaText, RIG, js, wasm, dataOf, tsModule, read } from '../../wardrobe/runtime_node.mjs';

const ts = (p) => import(new URL(`file://${here(p)}`).href);
const { unwearable } = await ts('src/human/wardrobe/format/registry.ts');

const OUT = here('docs/adam/bespoke/phase-5');
const MADE = here('.cache/bespoke/phase-5');
mkdirSync(OUT, { recursive: true });
mkdirSync(MADE, { recursive: true });
const RECIPES = here('tools/human/bespoke/recipes');
const GATE = { rest: 0.005, rom: 0.02, strainFail: 0.005, rigidMm: 0.5, strainAt: 0.5 };
const pct = (x) => `${(100 * x).toFixed(2)} %`;
const short = (id) => id.split('/').slice(1).join('/');

// ---- §14's bodies and poses (Phase 4's: Phase K's five women; the teen girl is the QA's own)
const DNA = {
  'adult thin F': '"age":30,"sex":0,"weight":0.1', 'adult average F': '"age":30,"sex":0',
  'adult heavy F': '"age":30,"sex":0,"weight":1,"bodyFat":0.9', 'adult muscular F': '"age":30,"sex":0,"muscle":1,"weight":0.6', 'elderly 80y F': '"age":80,"sex":0',
};
TARGETS.adult.splice(0, TARGETS.adult.length, ...Object.entries(DNA));
const SIDE = [0, 0, 1], FWD = [-1, 0, 0], KNEE = [1, 0, 0], UP = [0, 1, 0];
POSES.push(
  ['arms up 170', [['upperArmL', SIDE, 170], ['upperArmR', SIDE, 170]]],
  ['arms forward', [['upperArmL', FWD, 90], ['upperArmR', FWD, 90]]],
  ['crossed arms', [['upperArmL', SIDE, -40], ['upperArmR', SIDE, -40], ['upperArmL', UP, -68], ['upperArmR', UP, -68], ['forearmL', FWD, 105], ['forearmR', FWD, 105]]],
  ['sitting', [['thighL', FWD, 90], ['thighR', FWD, 90], ['shinL', KNEE, 90], ['shinR', KNEE, 90]]],
);
/** the clips' bodies by band */
const CLIP_BODIES = { adult: Object.entries(DNA), teen: [['teen 14y F', '"age":14,"sex":0']] };
/** the clips the done-when names (walking, running, stopping, turning); the rest are reported */
const LOCOMOTION = /^(walk|run|jog|sprint)/, WALKING = /^walk/;
/** hang.rs SLIT_FADE: a front or back slit's panels part from the smooth blend over this share of the hip-to-knee drop */
const SLIT_FADE = 0.1;
const MOMENTS = 8;
const SHOES = { flats: 'artist/mh-sneakers', heels: 'artist/high-heel-shoes' };
/** the heel the done-when names (m) */
const HEEL = 0.08;
/** the QA's strides (the hang's own poses, ADR-0034) */
const STRIDES = [20, 35, 55].flatMap((a) => [[`stride ${a} L`, [['thighL', FWD, a], ['thighR', FWD, -a / 2], ['shinR', KNEE, 0.6 * a]]], [`stride ${a} R`, [['thighR', FWD, a], ['thighL', FWD, -a / 2], ['shinL', KNEE, 0.6 * a]]]]);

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
      const cos = dot(a, c) / Math.max(1e-12, len(a) * len(c));
      return (Math.acos(Math.max(-1, Math.min(1, cos))) * 180) / Math.PI;
    });
    const ys = L.map((v) => b.pos[3 * v + 1]);
    let perim = 0;
    for (let i = 0; i < n; i++) perim += len(sub(v3(b.pos, L[(i + 1) % n]), v3(b.pos, L[i])));
    return { name: o.name, n, simple: new Set(L).size === n, onOuter: L.every((v, i) => outerEdges.has(key(v, L[(i + 1) % n]))), corners: turn.filter((d) => d > 45).length, sharpestDeg: +Math.max(...turn).toFixed(1),
      yMean: ys.reduce((a, y) => a + y, 0) / n, yMin: Math.min(...ys), yMax: Math.max(...ys), perim, pts: L.map((v) => v3(b.pos, v)) };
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
/** the outer surface's girth at a height: its cut by the plane y, summed */
function girthAt(b, y) {
  let s = 0;
  for (let t = 0; t < b.outer.triangles; t++) {
    const P = [0, 1, 2].map((k) => v3(b.pos, b.tri[3 * t + k])), hits = [];
    for (let k = 0; k < 3; k++) {
      const a = P[k], c = P[(k + 1) % 3];
      if ((a[1] - y) * (c[1] - y) < 0) { const f = (y - a[1]) / (c[1] - a[1]); hits.push([a[0] + f * (c[0] - a[0]), a[2] + f * (c[2] - a[2])]); }
    }
    if (hits.length === 2) s += Math.hypot(hits[0][0] - hits[1][0], hits[0][1] - hits[1][1]);
  }
  return s;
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
/** a QA's rows (no fixture for a hang: every row must be whole) */
function rowsOf(imp, rep, band) {
  return rep.fits.map((f) => {
    const poses = f.poses ?? {}, rom = Math.max(0, ...Object.values(poses));
    const fails = [];
    if ((f.restPenetration ?? 0) > GATE.rest) fails.push('rest');
    if (rom > GATE.rom) fails.push(`rom (${Object.entries(poses).filter(([, v]) => v > GATE.rom).map(([k]) => k).join(', ')})`);
    if ((f.strainFailArea ?? 0) > GATE.strainFail) fails.push('strain');
    if ((f.rigidMm ?? 0) > GATE.rigidMm) fails.push('rigid');
    return { id: imp.manifest.id, category: imp.manifest.category, band, body: f.body, rest: f.restPenetration, street: f.streetPenetration, strainFail: f.strainFailArea, rigidMm: f.rigidMm ?? 0, rom, poses, fails };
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
const WHO = [['teen', 15], ['adult', 30], ['child', 9]].flatMap(([band, age]) => [0, 0.49, 0.5, 1].map((sex) => ({ band, age, sex })));
const adultOnly = (r) => REG.REGISTRY.adultOnly.categories.includes(R.categoryOf(r))
  || REG.REGISTRY.adultOnly.shapes.some((sh) => sh.blocks.includes(r.block) && (!sh.param || sh.is.includes(String(R.paramsOf(r)[sh.param]))));

// ---- the look as packed (Phase 3's; a hang's fold regions the waist and the hem, a dress's bodice's too)
function regionsWanted(recipe) {
  const p = recipe.params ?? {};
  return ['waist', 'hem.hem', ...(recipe.block === 'dress' && p.sleeve === 'long' ? ['elbow.L', 'elbow.R'] : [])];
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
  return { fabric, size, sized, islands: islands.size, unplaced, want, regions, grooves, ok };
}

// ---- P5.2: the weights as packed (the editor level's full rig at 8, each bone by the street bone it rides)
const BONES = RIG.bones.map((b) => (typeof b === 'string' ? b : b.street ?? b.name));
const SHIN = /^(shin|foot|toe)/;
function weightsOf(lod, hem, ref) {
  const n = lod.vertices, k = lod.influences, P = lod.positions;
  const on = (v, re) => { let s = 0; for (let i = 0; i < k; i++) { const w = lod.skin.boneWeight[k * v + i]; if (w > 1e-4 && re.test(BONES[lod.skin.boneIndex[k * v + i]] ?? '')) s += w; } return s; };
  // no cloth on a shin or a foot
  let shin = 0, shinMax = 0;
  for (let v = 0; v < n; v++) { const s = on(v, SHIN); if (s > 1e-3) shin++; shinMax = Math.max(shinMax, s); }
  // the waist on the pelvis and the spine: the cloth within 1.5 cm of the waist's height
  // (a skirt's from its top, its waistband under the waist's landmark; a dress's at the waist's landmark)
  let waistN = 0, waistThigh = 0, top = -Infinity;
  for (let v = 0; v < n; v++) top = Math.max(top, P[3 * v + 1]);
  const waistY = ref.skirt ? top - 0.0075 : ref.waistY;
  for (let v = 0; v < n; v++) if (Math.abs(P[3 * v + 1] - waistY) < 0.0075 + (ref.skirt ? 0 : 0.0075)) { waistN++; waistThigh = Math.max(waistThigh, on(v, /^thigh/)); }
  // a slit's panels: the cloth within 3 cm of the slit's edges (the V's points over the hem) and under the fade below its
  // top (hang.rs SLIT_FADE of the hip-to-knee drop, where the smooth blend gives way), on their own leg alone
  let slitN = 0, slitOther = 0;
  if (hem.slit !== 'none') {
    const edge = hem.loop.filter((p) => p[1] > hem.hemY + 0.01 && p[1] < hem.slitY - 0.01);
    const leftX = Math.sign(ref.hipLX);
    for (let v = 0; v < n; v++) {
      const p = [P[3 * v], P[3 * v + 1], P[3 * v + 2]];
      if (p[1] > hem.slitY - ref.fade - 0.01 || !edge.some((q) => Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]) < 0.03)) continue;
      // (a side slit's panels both on its side's leg; a front or back slit's each on its own side's)
      const own = hem.slit === 'left' ? 'L' : hem.slit === 'right' ? 'R' : Math.sign(p[0]) === leftX ? 'L' : 'R';
      slitN++;
      slitOther = Math.max(slitOther, on(v, new RegExp(`^thigh${own === 'L' ? 'R' : 'L'}`)));
    }
  }
  return { vertices: n, shin, shinMax: +shinMax.toFixed(4), waist: { vertices: waistN, thighMax: +waistThigh.toFixed(4) }, slit: { vertices: slitN, otherLegMax: +slitOther.toFixed(4) },
    ok: shin === 0 && waistN > 0 && waistThigh < 0.05 && (hem.slit === 'none' || (slitN > 0 && slitOther < 0.05)) };
}

// ---- 6–7: the clips, with the runtime's Fitter (Clay's people pack read in place, as Phase K's check)
let CLIPS, streetMatrices, withHeel, heelToes, extraQuats, BONE_NAMES;
async function loadClipsOnce() {
  if (CLIPS) return;
  const root = clay('public/data/v1/npc/');
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (u, o) => {
    const f = String(u).replace(/^.*\/v1\/npc\//, root);
    const buf = readFileSync(f);
    const range = o?.headers?.Range && /bytes=(\d+)-(\d+)/.exec(o.headers.Range);
    const body = range ? buf.subarray(+range[1], +range[2] + 1) : buf;
    return { status: range ? 206 : 200, json: async () => JSON.parse(body.toString('utf8')), arrayBuffer: async () => body.buffer.slice(body.byteOffset, body.byteOffset + body.byteLength) };
  };
  try {
    ({ streetMatrices } = await tsModule('src/human/rig/ik.ts'));
    ({ withHeel, heelToes } = await tsModule('src/human/wardrobe/runtime/heel.ts'));
    ({ extraQuats } = await tsModule('src/human/rig/full.ts'));
    CLIPS = await (await tsModule('src/human/rig/clips.ts')).loadClips('/data/v1/npc/');
  } finally { globalThis.fetch = realFetch; }
  BONE_NAMES = JSON.parse(new TextDecoder().decode(read('rig.json'))).bones.map((b) => b.name);
}
const inside = (cls, ids) => { let c = 0; const n = ids ? ids.length : cls.length; for (let i = 0; i < n; i++) { const v = ids ? ids[i] : i; if (cls[v] === 1 || cls[v] === 2) c++; } return c / n; };
const clothOf = (p, render) => { const Q = new Float32Array(p.cloth.pos.length); for (let r = 0; r < p.cloth.of.length; r++) for (let k = 0; k < 3; k++) Q[3 * p.cloth.of[r] + k] = render[3 * r + k]; return Q; };
const mul = (M, b, p) => { const o = 12 * b; return [0, 1, 2].map((r) => M[o + 4 * r] * p[0] + M[o + 4 * r + 1] * p[1] + M[o + 4 * r + 2] * p[2] + M[o + 4 * r + 3]); };
/** the signed crossings of a polyline through the fan of a closed loop from its centroid */
function crossings(loop, line) {
  const c = [0, 0, 0];
  for (const p of loop) for (let k = 0; k < 3; k++) c[k] += p[k] / loop.length;
  let s = 0;
  for (let i = 0; i < loop.length; i++) {
    const a = loop[i], b = loop[(i + 1) % loop.length], e1 = sub(a, c), e2 = sub(b, c);
    for (let j = 0; j + 1 < line.length; j++) {
      const p = line[j], d = sub(line[j + 1], p), pv = cross(d, e2), det = dot(e1, pv);
      if (Math.abs(det) < 1e-14) continue;
      const tv = sub(p, c), u = dot(tv, pv) / det; if (u < 0 || u > 1) continue;
      const qv = cross(tv, e1), v = dot(d, qv) / det; if (v < 0 || u + v > 1) continue;
      const t = dot(e2, qv) / det; if (t < 0 || t > 1) continue;
      s += Math.sign(det);
    }
  }
  return s;
}
/** the street's leg bones (ik.ts's order) */
const LEG = { thigh: [11, 14], shin: [12, 15], foot: [13, 16] };
/** the share of the area of triangles `tris` (all when null) past `at` in §14's strain reader (ADR-0019: what the cloth
 *  adds over its cage's own change, WardrobeGarment::strains_at), `areas` each triangle's at rest */
function strainShare(st, areas, tris, at) {
  let fail = 0, all = 0;
  const n = tris ? tris.length : st.length;
  for (let i = 0; i < n; i++) { const t = tris ? tris[i] : i; all += areas[t]; if (st[t] > at) fail += areas[t]; }
  return all ? fail / all : 0;
}
async function clipsOf(gid, band, full, hipY) {
  await loadClipsOnce();
  const { f, h } = fitterOf();
  const W = new js.WardrobeBody(read('base.bin'), read('cage.bin'));
  const G = dataOf(gid), m = G.manifest;
  const out = [];
  try {
    for (const [label, dna] of CLIP_BODIES[band]) for (const shoe of full ? ['flats', 'heels'] : ['flats']) {
      f.fit(dnaText(JSON.parse(`{${dna}}`)), [{ garment: G, slot: m.layer }, { garment: dataOf(SHOES[shoe]), slot: 'outer' }]);
      let stance = f.stance();
      const rest48 = new Float32Array(wasm.memory.buffer, h.street_ptr(), 3 * 48).slice();
      const restBody = js.wardrobe_body_street_rest(h);
      let floor = Infinity;
      for (let v = 1; v < restBody.length; v += 3) floor = Math.min(floor, restBody[v]);
      if (shoe === 'heels') {
        // the same shoe at an 8 cm heel: the pitch whose rise over the ball is 8 cm less the ball's sole
        const hh = stance.heelHeight[0], sb = stance.ballSole[0], p8 = Math.asin(Math.sin(stance.pitch[0]) * (HEEL - sb) / (hh - sb));
        const hs = f.stood.heels, hp = js.wardrobe_heel_pose(h, Float32Array.from([p8, p8]), Float32Array.from([...hs[0].ball, ...hs[1].ball]), floor);
        stance = { ...stance, pitch: [p8, p8], lift: hp[hp.length - 1] };
      }
      const tq = extraQuats(heelToes({}, stance), BONE_NAMES);
      const P = f.last.prepared[0], hem = (P.loops.find((l) => l.name === 'hem') ?? P.loops[0]).loop;
      const T = P.cloth.tri, nt = T.length / 3;
      const hangTris = [], areas = [];
      for (let t = 0; t < nt; t++) { const g = (k) => v3(P.cloth.pos, T[3 * t + k]); areas.push(0.5 * len(cross(sub(g(1), g(0)), sub(g(2), g(0))))); }
      for (let t = 0; t < nt; t++) if ([0, 1, 2].every((k) => P.cloth.pos[3 * T[3 * t + k] + 1] < hipY)) hangTris.push(t);
      const joint = (b) => [rest48[3 * b], rest48[3 * b + 1], rest48[3 * b + 2]];
      const row = { body: label, shoe: shoe === 'heels' ? `heels ${(100 * HEEL).toFixed(0)} cm` : shoe, clips: {}, worst: { v: 0 }, worstOther: { v: 0 }, hemInside: { v: 0 }, unlinked: [], floor: { y: Infinity }, strides: {}, walkStrain: { v: 0 } };
      const pose = (M) => {
        const posed = f.pose(M, 2, tq);
        W.set(js.wardrobe_body_pose(h, M, 2));
        return clothOf(P, posed[0].positions);
      };
      const REST = { ...CLIPS.poseAt(CLIPS.clips[0], 0, false), t: {}, at: [0, 0, 0] };
      for (const c of CLIPS.clips) {
        const loco = LOCOMOTION.test(c.name);
        let cw = { v: 0 };
        for (let i = 0; i < MOMENTS; i++) {
          const at = (i + 0.5) / MOMENTS, name = `${c.name}@${at.toFixed(2)}`;
          const M = streetMatrices(rest48, withHeel(CLIPS.poseAt(c, (at * c.len) / CLIPS.fps, false), stance)).subarray(0, 12 * 18).slice();
          const Q = pose(M), cls = P.X.penetration_at(W, Q), v = inside(cls), hv = inside(cls, hem);
          if (v > cw.v) cw = { v, at: name };
          if (hv > row.hemInside.v) row.hemInside = { v: hv, at: name };
          let lo = Infinity;
          for (const k of hem) lo = Math.min(lo, Q[3 * k + 1]);
          if (lo - floor < row.floor.y) row.floor = { y: lo - floor, at: name };
          const loop = hem.map((k) => v3(Q, k));
          const cs = [0, 1].map((s) => {
            const hip = joint(LEG.thigh[s]), knee = joint(LEG.shin[s]), ankle = joint(LEG.foot[s]);
            const top = mul(M, 0, [hip[0], hip[1] + 0.25, hip[2]]), toe = mul(M, LEG.foot[s], [ankle[0], floor + 0.005, ankle[2] + 0.12]);
            return crossings(loop, [[top[0], top[1] + 10, top[2]], top, mul(M, LEG.thigh[s], hip), mul(M, LEG.shin[s], knee), mul(M, LEG.foot[s], ankle), toe, [toe[0], toe[1] - 10, toe[2]]]);
          });
          if (!(cs[0] === cs[1] && Math.abs(cs[0]) === 1)) row.unlinked.push({ at: name, crossings: cs, locomotion: loco });
          if (WALKING.test(c.name)) { const ws = strainShare(P.X.strains_at(W, Q), areas, hangTris, GATE.strainAt); if (ws > row.walkStrain.v) row.walkStrain = { v: +ws.toFixed(5), at: name }; }
        }
        row.clips[c.name] = +cw.v.toFixed(5);
        const w = loco ? 'worst' : 'worstOther';
        if (cw.v > row[w].v) row[w] = cw;
      }
      for (const [name, turns] of STRIDES) {
        const Q = pose(Float32Array.from(js.wardrobe_street_pose(h, JSON.stringify(turns))));
        row.strides[name] = { inside: +inside(P.X.penetration_at(W, Q)).toFixed(5), strain: +strainShare(P.X.strains_at(W, Q), areas, null, GATE.strainAt).toFixed(5) };
      }
      // (the strides the game plays: its walks' frames, the hang's cloth; a walking stride of 20°, the whole garment)
      row.strainWorst = Math.max(row.walkStrain.v, row.strides['stride 20 L'].strain, row.strides['stride 20 R'].strain);
      out.push(row);
    }
  } finally { W.free?.(); }
  return out;
}

// ---- make: every recipe on its bands, packed, measured
const args = process.argv.slice(2);
const opt = (k) => { const i = args.indexOf(k); return i >= 0 ? args.splice(i, 2)[1] : undefined; };
const onlyBand = opt('--band'), making = args.includes('--make');
const ids = args.filter((a) => !a.startsWith('--'));
const recipes = readdirSync(RECIPES).filter((f) => f.endsWith('.json')).sort().map((f) => JSON.parse(readFileSync(`${RECIPES}/${f}`, 'utf8')))
  .filter((r) => (r.block === 'skirt' || r.block === 'dress'));
const madeFile = (recipe, band) => `${MADE}/${band}-${recipe.id}.json`;
if (making) {
  const { f: fitter } = fitterOf();
  for (const recipe of recipes.filter((r) => !ids.length || ids.includes(r.id))) for (const band of recipe.bands.filter((b) => !onlyBand || b === onlyBand)) {
    const t0 = performance.now();
    const { imp, made, ms, passes } = makeGarment(recipe, band);
    const rep = qa(imp, { band });
    const rows = rowsOf(imp, rep, band);
    const lv = imp.report.levels.map((l) => ({ level: l.level, triangles: l.triangles, target: l.target }));
    const own = ownOf(imp.editor);
    let out, packErr = null;
    try { out = pack(imp, rep, { root: GARMENTS, attribution: true }); } catch (e) { packErr = e.message; out = pack(imp, rep, { root: GARMENTS, force: true, attribution: true }); }
    const back = roundTrip(imp);
    const m = JSON.parse(readFileSync(`${out.dir}/garment.json`, 'utf8'));
    const lb = readFileSync(`${out.dir}/${m.lods.find((l) => l.level === 'editor').file}`);
    const lod = F.readLod(lb.buffer.slice(lb.byteOffset, lb.byteOffset + lb.byteLength));
    const p = fitter.prepare({ manifest: m, lod, level: 0 });
    const ownRuntime = ownOf(p.X);
    const flagged = lod.correctives.filter((c) => c.bodyCorrectiveId >>> 31).length;
    const r = R.checkRecipe(recipe), { body: B } = referenceOf(band, R.sexOfLine(r.line));
    const who = WHO.map((w) => ({ ...w, why: unwearable(m, w) }));
    const ao = adultOnly(r);
    const line = { line: m.line, authoredOn: m.authoredOn, adultOnly: ao, refused: who.filter((w) => w.why).map((w) => `${w.band} ${w.sex}`),
      ok: m.line === 'women' && m.authoredOn.sex === 0 && m.authoredOn.band === band && who.every((w) => !w.why === (!ao || w.band === 'adult')) && (!ao || band === 'adult') };
    // P5.1: the hem, the flare, the slit
    const b0 = made.built[0], hm = hems(b0), want = MAKE.hangHemOf(r, B), L = B.landmarks;
    const hemLoop = hm.loops.find((l) => l.name === 'hem');
    const below = hemLoop.pts.filter((q) => q[1] < want.hemY + 0.01);
    let hemPerim = 0;
    for (let i = 0; i < hemLoop.pts.length; i++) { const a = hemLoop.pts[i], c = hemLoop.pts[(i + 1) % hemLoop.pts.length]; if (a[1] < want.hemY + 0.01 && c[1] < want.hemY + 0.01) hemPerim += len(sub(c, a)); }
    const hipGirth = girthAt(b0, want.hipY);
    const top = want.slit !== 'none' ? hemLoop.pts.reduce((a, q) => (q[1] > a[1] ? q : a), hemLoop.pts[0]) : null;
    const hem = { want: +want.hemY.toFixed(4), mean: +(below.reduce((s, q) => s + q[1], 0) / below.length).toFixed(4), min: +hemLoop.yMin.toFixed(4), slit: want.slit, slitY: +want.slitY.toFixed(4),
      slitTop: top ? top.map((x) => +x.toFixed(4)) : null, hipY: +want.hipY.toFixed(4), hemGirth: +hemPerim.toFixed(4), hipGirth: +hipGirth.toFixed(4), ratio: +(hemPerim / hipGirth).toFixed(3),
      ankleY: +((L['ankle.L'][1] + L['ankle.R'][1]) / 2).toFixed(4) };
    const weights = weightsOf(lod, { ...want, loop: hemLoop.pts }, { waistY: (L.waistFront[1] + L.waistBack[1] + L['waist.L'][1] + L['waist.R'][1]) / 4, hipLX: L['hip.L'][0], skirt: r.block === 'skirt', fade: SLIT_FADE * (want.hipY - (L['knee.L'][1] + L['knee.R'][1]) / 2) });
    const repOwn = (imp.report.own ?? []).find((o) => o.level === 'editor') ?? (imp.report.own ?? [])[0] ?? null;
    const params = R.paramsOf(r);
    const clipRows = await clipsOf(m.id, band, params.length === 'full', want.hipY);
    const g = {
      id: m.id, recipe: recipe.id, band, block: recipe.block, params, category: m.category, layer: m.layer, status: rep.status, packErr, levels: lv, passes,
      ms: { make: Math.round(ms.make), total: Math.round(performance.now() - t0) }, hems: { ...hm, loops: hm.loops.map(({ pts, ...l }) => l) }, pieces: components(b0), openings: m.openings.map((o) => o.name),
      own: { keys: own.length, vertices: own.reduce((s, o) => s + o.vertices, 0), flagged, same: own.length === ownRuntime.length && own.every((o, i) => ownRuntime[i].key === o.key && ownRuntime[i].vertices === o.vertices && Math.abs(ownRuntime[i].sumMm - o.sumMm) <= 0.01 * o.sumMm + 0.05), drape: repOwn },
      packed: { recipeBeside: existsSync(`${out.dir}/recipe.json`), readBack: back, bytes: Object.fromEntries(m.lods.map((l) => [l.level, readFileSync(`${out.dir}/${l.file}`).length])) },
      lineOk: line, hem, weights, look: lookPacked(recipe, m, out.dir, b0), rows, clips: clipRows,
    };
    writeFileSync(madeFile(recipe, band), JSON.stringify(g));
    const cw = clipRows.reduce((a, c) => (c.worst.v > a.worst.v ? c : a), clipRows[0]);
    console.log(`  ${g.id}: ${lv.map((l) => `${l.triangles}/${l.target}`).join(' ')}; rows whole ${rows.filter((x) => !x.fails.length).length} of ${rows.length}; own ${g.own.keys} keys${g.own.same ? '' : ' (runtime DIFFERS)'}, mirrored ${repOwn?.mirrored}; hem ${(100 * (hem.mean - hem.want)).toFixed(1)} cm off, girth ${hem.ratio}; weights ${weights.ok ? 'ok' : 'WRONG'}; clips worst ${pct(cw.worst.v)} (${cw.body} ${cw.worst.at}), unlinked ${clipRows.reduce((s, c) => s + c.unlinked.length, 0)}, floor ${(100 * Math.min(...clipRows.map((c) => c.floor.y))).toFixed(1)} cm, stride strain ${pct(Math.max(...clipRows.map((c) => c.strainWorst)))}; ${Math.round(g.ms.total / 1000)} s`);
    imp.editor?.free?.();
  }
  process.exit(0);
}

// ---- the checks, over every garment measured
const G = recipes.flatMap((r) => r.bands.map((b) => (existsSync(madeFile(r, b)) ? JSON.parse(readFileSync(madeFile(r, b), 'utf8')) : { missing: `${b}/${r.id}` })));
const missing = G.filter((g) => g.missing).map((g) => g.missing);
if (missing.length) { console.error(`not measured: ${missing.join(', ')} (--make them first)`); process.exit(1); }
const results = { date: new Date().toISOString().slice(0, 10), checks: [], garments: G.map(({ rows, clips, ...g }) => g), matrix: G.flatMap((g) => g.rows), clips: G.flatMap((g) => g.clips.map((c) => ({ id: g.id, ...c }))) };
const check = (name, ok, note = '') => { results.checks.push({ name, ok: !!ok, note }); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${note ? `: ${note}` : ''}`); };
const M = results.matrix, C = results.clips;
const level = (g, name) => g.levels.find((l) => l.level === name);
// (a part is a slab in its own island, P3: a skirt's waistband its own piece; a zip two, its tape and its pull, a rigid
// tab of its own, ADR-0040)
const PIECES = { zip: 2 };
const partsOf = (g) => (recipes.find((r) => r.id === g.recipe)?.parts ?? []).reduce((s, p) => s + (PIECES[p.kind] ?? 1), 0);
check('P5: every skirt and dress recipe made on the sex-0 references of its bands through compute with its own levels, one piece of cloth each (its parts their own)',
  G.length === recipes.reduce((s, r) => s + r.bands.length, 0) && G.every((g) => g.pieces === 1 + partsOf(g)),
  `${G.length} garments from ${recipes.length} recipes; ` + G.map((g) => `${short(g.id)} ${g.pieces}${partsOf(g) ? ` (${partsOf(g)} of its parts)` : ''}`).join(', '));
check('P5: the editor level within its category\'s budget, the close and near within the street\'s targets',
  G.every((g) => g.levels.filter((l) => ['editor', 'close', 'near'].includes(l.level)).every((l) => l.triangles <= l.target)),
  G.map((g) => `${short(g.id)} ${g.levels.map((l) => `${l.triangles}/${l.target}`).join(' ')}`).join(', ') + '; the middle and far reported: the importer\'s reducer floor (its 16 and 64 triangles) over the dresses\' 59-68 and 24');
check('P5: every garment the women\'s line, cut on sex 0, worn at any sex (ADR-0035) and on every band, its own and the others (since 7 Dec 2026 no age range set: worn at every age, D4\'s adult-only shapes under 18 aside) (wearable() at sex 0, 0.49, 0.5 and 1 on the child, teen and adult); a mini and a single strap on the adult alone',
  G.every((g) => g.lineOk.ok), G.filter((g) => !g.lineOk.ok).map((g) => `${g.id}: refused ${g.lineOk.refused.join(', ')}`).join('; ') || `${G.length} of ${G.length}; adult-only: ${[...new Set(G.filter((g) => g.lineOk.adultOnly).map((g) => g.recipe))].join(', ')}`);
check('P5: packed into the garments (the QA passed), read back the same by both sides, its recipe.json beside it',
  G.every((g) => !g.packErr && g.status !== 'fail' && g.packed.readBack.length === 0 && g.packed.recipeBeside), G.filter((g) => g.packErr || g.packed.readBack.length).map((g) => `${g.id}: ${g.packErr ?? g.packed.readBack.join('; ')}`).join(', ') || `${G.length} of ${G.length}`);
{
  // P5.1: the hem's height (within 1 cm of its length's; a full length within 1 cm over the ankle's top), the flare
  const off = (g) => g.hem.mean - g.hem.want;
  check('P5.1: each hem at its length\'s height (registry adultOnly\'s drop: within 1 cm; a full length HANG_FULL over the ankle, 5 cm an adult\'s)', G.every((g) => Math.abs(off(g)) < 0.01),
    G.map((g) => `${short(g.id)} ${g.params.length} ${(100 * off(g)).toFixed(1)} cm`).join(', '));
  const tight = G.filter((g) => Number(g.params.flare) === 0), flared = G.filter((g) => Number(g.params.flare) >= 0.15);
  check('P5.1: the flare grows the hem: a hang without one (the straight skirt, the tight dresses) no wider at the hem than at the hips, a flared one (0.15 and over) wider by a tenth and more',
    tight.every((g) => g.hem.ratio <= 1.02) && flared.every((g) => g.hem.ratio >= 1.1), [...tight, ...flared].map((g) => `${short(g.id)} flare ${g.params.flare} ${g.hem.ratio}`).join(', '));
  const slit = G.filter((g) => g.hem.slit !== 'none');
  const side = (g) => { const [x, , z] = g.hem.slitTop; return { left: x > 0.02, right: x < -0.02, back: z < -0.02, front: z > 0.02 }[g.hem.slit]; };
  check('P5.1: a slit\'s V up to its top (within 1.5 cm) on its own side (the maxi\'s on the left, the straight skirt\'s and the tight dress\'s vents at the back)',
    slit.length > 0 && slit.every((g) => Math.abs(g.hem.slitTop[1] - g.hem.slitY) < 0.015 && side(g)), slit.map((g) => `${short(g.id)} ${g.hem.slit} to ${(100 * g.hem.slitTop[1]).toFixed(1)} cm (wanted ${(100 * g.hem.slitY).toFixed(1)}), at x ${(100 * g.hem.slitTop[0]).toFixed(1)} z ${(100 * g.hem.slitTop[2]).toFixed(1)}`).join('; '));
  const dresses = G.filter((g) => g.block === 'dress');
  check('P5.1: the dresses: the tight ones a fitted bodice over a narrow hang (no wider at the hem than at the hips), the loose ones flared from the waist',
    dresses.every((g) => (g.params.fit === 'tight' || g.params.fit === 'bodycon' ? g.hem.ratio <= 1.02 : g.hem.ratio >= 1.1)), dresses.map((g) => `${short(g.id)} ${g.params.fit} ${g.hem.ratio}`).join(', '));
}
check('P5.2 (ADR-0032): no cloth on a shin or a foot, the waist on the pelvis and the spine (no thigh past 5 %), a slit\'s panels on their own leg (the other\'s under 5 %)',
  G.every((g) => g.weights.ok), G.map((g) => `${short(g.id)} shin ${g.weights.shin}, waist ${g.weights.waist.vertices} (thigh ${g.weights.waist.thighMax})${g.hem.slit !== 'none' ? `, slit ${g.weights.slit.vertices} (other leg ${g.weights.slit.otherLegMax})` : ''}`).join('; '));
{
  const sym = (g) => g.hem.slit !== 'left' && g.hem.slit !== 'right' && g.params.neck !== 'oneShoulder';
  // (a tight cut isn't draped, ADR-0034 §2: its own correctives are the push's alone)
  const draped = (g) => (g.params.fit === 'tight' || g.params.fit === 'bodycon' ? g.own.drape?.drapePoses === 0 : g.own.drape?.drapePoses > 0);
  check('P5.3 (ADR-0034): each garment but a tight dress draped at tool time and its own correctives fitted from it (a tight one\'s the push\'s alone), packed flagged, read back by the runtime the same key by key; a symmetric garment\'s mirrored, a side slit\'s and a single strap\'s each side its own',
    G.every((g) => g.own.drape && draped(g) && g.own.keys > 0 && g.own.flagged > 0 && g.own.same && g.own.drape.mirrored === sym(g)),
    G.map((g) => `${short(g.id)} ${g.own.drape?.drapePoses} poses (${g.own.drape?.drapeFrames} frames, ${Math.round(g.own.drape?.drapeMs ?? 0)} ms), ${g.own.keys} keys${g.own.same ? '' : ' (DIFFERS)'}, ${g.own.drape?.mirrored ? 'mirrored' : 'each side its own'}`).join('; '));
}
for (const band of ['teen', 'adult']) {
  const rs = M.filter((r) => r.band === band);
  const per = [...new Set(rs.map((r) => r.id))].map((id) => { const x = rs.filter((r) => r.id === id); return { id, n: x.length, whole: x.filter((r) => !r.fails.length).length, bad: x.filter((r) => r.fails.length) }; });
  check(`P5 the matrix on the ${band} women's bodies: every row whole (no fixture)`, per.every((q) => q.whole === q.n),
    per.map((q) => `${q.id.split('/').pop()} ${q.whole} of ${q.n}${q.bad.length ? ` (${q.bad.map((w) => `${w.body} ${w.fails.join('; ')}`).join(', ')})` : ''}`).join('; '));
}
{
  const worst = (k) => M.reduce((a, r) => (r[k] > a[k] ? r : a), M[0]);
  const s = worst('strainFail'), m = worst('rom'), r0 = worst('rest');
  check('P5 §14\'s gates on every row (rest ≤ 0.5 %, poses ≤ 2 %, strain past 0.5 on ≤ 0.5 % of the area)', M.every((r) => !r.fails.length),
    `${M.filter((r) => !r.fails.length).length} of ${M.length} rows whole; the worst: rest ${pct(r0.rest)} (${r0.id} on ${r0.body}), poses ${pct(m.rom)} (${m.id} on ${m.body}), strain ${pct(s.strainFail)} (${s.id} on ${s.body})`);
}
{
  const w = C.reduce((a, c) => (c.worst.v > a.worst.v ? c : a), C[0]), o = C.reduce((a, c) => (c.worstOther.v > a.worstOther.v ? c : a), C[0]);
  check('P5 the game\'s clips: no frame of a walk, run, stop or turn past 2 % inside, on every woman of the band, in flat shoes (and a full length in 8 cm heels)',
    C.every((c) => c.worst.v <= GATE.rom), `${C.length} rows; the worst ${pct(w.worst.v)} (${short(w.id)} on ${w.body} in ${w.shoe}, ${w.worst.at}); of the other clips (reported) ${pct(o.worstOther.v)} (${short(o.id)} on ${o.body}, ${o.worstOther.at})${C.filter((c) => c.worst.v > GATE.rom).map((c) => `; ${short(c.id)} ${c.body} ${c.shoe} ${pct(c.worst.v)} ${c.worst.at}`).join('')}`);
  const un = C.flatMap((c) => c.unlinked.map((u) => ({ ...u, id: c.id, body: c.body, shoe: c.shoe })));
  const h = C.reduce((a, c) => (c.hemInside.v > a.hemInside.v ? c : a), C[0]);
  check('P5 the hem round both legs in every frame of every clip: each leg through its loop once, the same way (never split between them, never through a shin)', un.length === 0,
    un.length ? `${un.length} frames: ${un.slice(0, 12).map((u) => `${short(u.id)} ${u.body} ${u.shoe} ${u.at} ${u.crossings.join('/')}`).join(', ')}` : `${C.length * 39 * MOMENTS} frames; the hem's own vertices inside at most ${pct(h.hemInside.v)} (${short(h.id)} on ${h.body}, ${h.hemInside.at})`);
  const full = C.filter((c) => G.find((g) => g.id === c.id).params.length === 'full');
  check('P5 a full-length hem over the floor in every frame, in flat shoes and in 8 cm heels', full.length > 0 && full.every((c) => c.floor.y > 0),
    ['flats', `heels ${(100 * HEEL).toFixed(0)} cm`].map((s) => { const x = full.filter((c) => c.shoe === s), lo = x.reduce((a, c) => (c.floor.y < a.floor.y ? c : a), x[0]); return `${s}: at least ${(100 * lo.floor.y).toFixed(1)} cm (${short(lo.id)} on ${lo.body}, ${lo.floor.at})`; }).join('; '));
  const tight = C.filter((c) => ['tight', 'bodycon'].includes(G.find((g) => g.id === c.id).params.fit));
  const ts = tight.reduce((a, c) => (c.strainWorst > a.strainWorst ? c : a), tight[0]);
  const deep = (c) => Math.max(...['35', '55'].flatMap((a) => ['L', 'R'].map((sd) => c.strides[`stride ${a} ${sd}`].strain)));
  check('P5 a tight dress strides without failing the strain gate (§14\'s reader, past 0.5 on no more than 0.5 % of the area): the hang in every frame of the game\'s walks, the whole dress in a 20° stride each way',
    tight.length > 0 && tight.every((c) => c.strainWorst <= GATE.strainFail),
    `${tight.length} rows; the worst ${pct(ts.strainWorst)} (${short(ts.id)} on ${ts.body}: walks ${pct(ts.walkStrain.v)} at ${ts.walkStrain.at}, stride 20° ${pct(Math.max(ts.strides['stride 20 L'].strain, ts.strides['stride 20 R'].strain))}); deeper strides, not gated: 35° and 55° at most ${pct(Math.max(...tight.map(deep)))}`);
}
{
  const loops = G.flatMap((g) => g.hems.loops.map((l) => ({ ...l, id: g.id, slit: g.hem.slit !== 'none', neck: g.params.neck })));
  // designed corners: a slit's top and its two feet on the hem; the bodice's (Phase 4's: a V's point, a single strap's)
  const designed = (l) => (l.name === 'hem' ? (l.slit ? [0, 1, 2, 3] : [0]) : l.name === 'neck' && l.neck === 'v' ? [1] : l.name === 'neck' && l.neck === 'oneShoulder' ? [0, 1, 2] : [0]);
  const off = loops.filter((l) => !designed(l).includes(l.corners));
  const folded = G.filter((g) => g.hems.folds > 0), sharpest = G.reduce((a, g) => (g.hems.worstFoldDeg > a.hems.worstFoldDeg ? g : a), G[0]);
  check(`P5: every mesh closed and manifold, every opening a simple loop of the outer surface, no corner past 45° but a designed one, the cloth nowhere folded back on itself (no edge of the outer surface past ${MESH.FOLD}°)`,
    G.every((g) => g.hems.open === 0 && g.hems.nonManifold === 0) && loops.every((l) => l.simple && l.onOuter) && off.length === 0 && folded.length === 0,
    `${G.filter((g) => g.hems.open === 0 && g.hems.nonManifold === 0).length} of ${G.length} closed, ${loops.filter((l) => l.simple && l.onOuter).length} of ${loops.length} openings${off.length ? `; corners: ${off.map((l) => `${l.id} ${l.name} ${l.corners} (${l.sharpestDeg}°)`).join(', ')}` : ''}; folds: ${folded.length ? folded.map((g) => `${g.id} ${g.hems.folds}`).join(', ') : 'none'}, the sharpest edge ${sharpest.hems.worstFoldDeg}° (${sharpest.id})`);
}
check('P5 the look: each garment\'s fabric from the shared library at its real size, its detail atlas packed with the waist\'s and the hem\'s fold regions',
  G.every((g) => g.look.ok), G.map((g) => `${short(g.id)} ${g.look.fabric.name}${g.look.ok ? '' : ` (WRONG: ${g.look.why ?? JSON.stringify({ fabric: g.look.fabric.ok, sized: g.look.sized, unplaced: g.look.unplaced, want: g.look.want, regions: g.look.regions, grooves: g.look.grooves })})`}`).join(', '));

// (each row's unlinked frames counted, the first few kept: the full list was a quarter of the file)
const KEPT = 6;
writeFileSync(`${OUT}/check.json`, `${JSON.stringify(results, (k, v) => (k === 'unlinked' && Array.isArray(v) ? { frames: v.length, first: v.slice(0, KEPT) } : typeof v === 'number' && !Number.isInteger(v) ? +v.toPrecision(5) : v), 1)}\n`);
const failed = results.checks.filter((c) => !c.ok).length;
console.log(`${results.checks.length - failed} of ${results.checks.length}`);
process.exit(failed ? 1 : 0);
