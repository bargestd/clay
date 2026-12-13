// Bespoke in Node (ADR-0029, P1.4–P1.5): a recipe made on a band's reference at its line's sex, each level at its own
// density, through the importer's compute (its made levels: no reducer) to an import the QA and the packager take as
// any other. A street level over what its garment hides there is made again sparser, and compute run again.
import '../ts_hooks.mjs';
import { existsSync, readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { here } from '../../clay.mjs';
import { P, context, BODY_TRIANGLES } from '../wardrobe/import_ctx.mjs';
import { FABRICS, ensureFabric, fabricOf, fabricSource, pngBytes, writeIndex } from './fabric.mjs';

const url = (p) => new URL(`file://${here(p)}`).href;
export const BODY = await import(url('src/human/wardrobe/bespoke/body.ts'));
export const MAKE = await import(url('src/human/wardrobe/bespoke/make.ts'));
export const MESH = await import(url('src/human/wardrobe/bespoke/mesh.ts'));
export const R = await import(url('src/human/wardrobe/bespoke/recipe.ts'));
export const LOOK = await import(url('src/human/wardrobe/bespoke/look.ts'));
const HAND = await import(url('src/human/wardrobe/bespoke/hand.ts'));
const { partLooks } = await import(url('src/human/wardrobe/bespoke/parts.ts'));
export const REG = await import(url('src/human/wardrobe/format/registry.ts'));
// (remesh's Keep UVs for the parts made finer than their shape needs: a hood's bag, reduce.ts; its wasm as the
// editor's worker has it)
const REMESH = await import(url('src/wasm/remesh/remesh_core.js'));
REMESH.initSync({ module: readFileSync(here('src/wasm/remesh/remesh_core_bg.wasm')) });
(await import(url('src/human/wardrobe/bespoke/reduce.ts'))).setRemesher(() => new REMESH.Remesher());

/** a line's reference sex (Bespoke D5: the women's 0, the men's 1, the rest the band's own) */
export const sexOf = (line) => R.sexOfLine(line);

/** the band's reference at the line's sex, as the blocks read it, and its import context */
const bodies = new Map();
export function referenceOf(band, sex = 0.5, { baked = false } = {}) {
  const ctx = context(band, undefined, sex, { baked }), key = `${band}@${sex}`;
  // (the maker's body kept by band and sex, as the editor's worker keeps it: its grid and smoothed normals made once)
  let body = bodies.get(key);
  if (!body || body.pos !== ctx.ref.pos) {
    body = new BODY.Body({ band, sex, pos: ctx.ref.pos, tri: ctx.ref.tri, region: ctx.ref.region, landmarks: ctx.ref.landmarks });
    // (the push-out's query in Rust, as the worker has it: the same garment to the bit)
    const g = body.gridArrays();
    body.native = new ctx.js.BespokeGrid(g.pos, g.normal, g.region, g.start, g.items, g.lo, g.dims);
    bodies.set(key, body);
  }
  return { ctx, body };
}

const emptyReport = (cloth) => ({
  file: { format: 'bespoke', vertices: cloth.pos.length / 3, triangles: cloth.tri.length / 3, materials: cloth.materials.length, uvs: true, warnings: [] },
  frame: { unit: 1, unitName: 'm', up: '+Y', yawDeg: 0, chosen: 'bespoke', makehuman: false },
  cloth: { vertices: cloth.pos.length / 3, triangles: cloth.tri.length / 3, welded: 0, degenerate: 0, duplicate: 0, open: 0, nonManifold: 0, inconsistent: 0, pieces: 1 },
  budget: { triangles: 0, budget: 0, over: false },
  issues: [], ms: {},
});

/**
 * The recipe made on `band` and imported: { imp, made, ms }. imp is compute's (pipeline.ts Imported) with `recipe`
 * set for the packager; made the levels as built (their outer surfaces' sizes, how far the push-out moved them).
 */
export function makeGarment(recipe, band, { id = `bespoke/${band}/${recipe.id}`, colour } = {}) {
  const t0 = performance.now();
  // (with the looks the part editor's Fabric tab chose laid over it: hand.ts withHandLooks)
  const r0 = R.checkRecipe(recipe), r = freeLooks(r0, HAND.withHandLooks(r0, handOf(recipe)));
  const sex = sexOf(r.line);
  const { ctx, body } = referenceOf(band, sex);
  const category = R.categoryOf(r), spec = REG.categorySpec(category);
  // the first guess at the street's targets: the body's triangles at each level by the share of its skin the garment
  // covers (compute reports the true ones, what it hides there)
  const probe = MAKE.makeLevel(r, body, 0);
  const share = Math.min(1, probe.outer.area / body.area());
  const editorT = Math.min(spec.budget, probe.tri.length / 3);
  let targets = [spec.budget, Math.round(editorT * 0.6), ...BODY_TRIANGLES.slice(2).map((t) => Math.max(24, Math.min(editorT, Math.round(t * share))))];
  let pass = 0, imp, built, tMake = 0, computed = 0;
  let tm = performance.now();
  // (a copy's editor and close levels from its model's export: bespoke/copy.ts)
  const copy = copyOf(r);
  built = MAKE.makeLevels(r, body, targets, copy);
  tMake += performance.now() - tm;
  for (;;) {
    const L = MAKE.asCloth(r, built.built, colour);
    const opts = {
      category, bands: [band], template: L.template, id, name: `${r.name} (${band})`, licence: licenceOf(r), author: 'adam',
      source: 'Bespoke (src/human/wardrobe/bespoke)', align: 'none', made: L.made, line: r.line, recipe: R.recipeRef(r), hangSlit: MAKE.hangSlitOf(r, body), hangDrape: MAKE.hangDrapeOf(r),
      defaultTucked: MAKE.tuckOf(r), layer: MAKE.layerOf(r),
    };
    const report = emptyReport(L.cloth);
    report.budget = { triangles: L.made[0].tri.length / 3, budget: spec.budget, over: L.made[0].tri.length / 3 > spec.budget };
    imp = P.compute(L.cloth, L.detect, opts, ctx, report);
    computed++;
    const want = imp.report.levels.map((l, i) => (i === 0 ? spec.budget : l.target));
    const over = imp.report.levels.some((l, i) => l.triangles > want[i]);
    if (!over || pass++ >= 2) break;
    // (aimed a little under: a level grown sparser by the square root of its excess can land a triangle or two over)
    targets = want.map((t, i) => (i === 0 ? t : Math.floor(t * 0.97)));
    // (computed again only when the targets make another cloth: a level over its target at its least rings and points
    // is made the same each pass (a dress's far level, 64 triangles for 24), and the same cloth computes the same. A
    // compute is most of a pack's time: a dress's three were 9 minutes, each over at its far level)
    tm = performance.now();
    const again = MAKE.makeLevels(r, body, targets, copy);
    tMake += performance.now() - tm;
    if (again.scale.every((x, i) => x === built.scale[i])) break;
    imp.editor?.free?.();
    built = again;
  }
  imp.recipe = R.recipeRef(r);
  const tl = performance.now();
  lookOf(imp, r, built.built[0], body);
  return { imp, made: built, ms: { make: tMake, look: performance.now() - tl, total: performance.now() - t0 }, passes: computed };
}

/** a recipe's copy's hand edits (tools/human/bespoke/copies/hand/<file>.json), or null */
export function handOf(r) {
  // (BESPOKE_HAND_DIR: hand edits from another folder, a test's, packed with --root elsewhere)
  const dir = process.env.BESPOKE_HAND_DIR ?? here('tools/human/bespoke/copies/hand');
  const f = r.copy ? `${dir}/${r.copy.file}.json` : null;
  return f && existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : null;
}

/** recipe `r` (`r0` with the hand's looks over it) with the hand's fabrics that are not free put back as `r0` had them
 *  (Binary Cloth's are never packed; the Sketchfab zips' only in their replicas, as their own recipes have them:
 *  Kobina, 27 Nov), each said */
function freeLooks(r0, r) {
  const free = (ref) => { try { return !ref || fabricSource(ref).cc0 !== false; } catch { return false; } };
  const out = { ...r };
  if (r.fabric !== r0.fabric && !free(r.fabric)) {
    console.warn(`${r.id}: the hand's fabric ${r.fabric} is not free: packed in the recipe's own`);
    for (const k of ['fabric', 'pattern', 'fabricScale', 'fabricColours']) { if (r0[k] === undefined) delete out[k]; else out[k] = r0[k]; }
  }
  if (r.copy?.looks) {
    const was = new Map((r0.copy?.looks ?? []).map((p) => [p.kind, p]));
    out.copy = { ...r.copy, looks: r.copy.looks.map((p) => {
      const p0 = was.get(p.kind);
      if (p.fabric === p0?.fabric || free(p.fabric)) return p;
      console.warn(`${r.id}: the hand's fabric ${p.fabric} for ${p.kind} is not free: left off`);
      const { fabric: _f, fabricColours: _c, pattern: _p, ...rest } = p;
      return p0?.fabric ? { ...rest, fabric: p0.fabric, ...(p0.pattern ? { pattern: p0.pattern } : {}), ...(p0.fabricColours ? { fabricColours: p0.fabricColours } : {}) } : rest;
    }) };
  }
  return out;
}

/** a recipe's copy (its `copy`: tools/human/bespoke/copies/<file>.json.gz), or none */
export function copyOf(r) {
  if (!r.copy) return undefined;
  const copy = JSON.parse(gunzipSync(readFileSync(here(`tools/human/bespoke/copies/${r.copy.file}.json.gz`))).toString('utf8'));
  // (with the part editor's hand edits laid over it: src/human/wardrobe/bespoke/hand.ts)
  const hand = handOf(r);
  return hand ? HAND.withHand(copy, hand) : copy;
}

/** a made garment's licence: its shape's, CC0, and each fabric it wears that isn't free (Binary Cloth's, the Sketchfab
 *  garments': Kobina's "Yes, pack them", 27 Nov, for the replicas) named with its own */
export function licenceOf(r) {
  const refs = [...new Set([r.fabric, ...(r.parts ?? []).map((p) => p.fabric), ...(r.copy?.looks ?? []).map((p) => p.fabric)].filter(Boolean))];
  const not = refs.map((ref) => fabricSource(ref)).filter((e) => e.cc0 === false);
  return not.length ? `CC0-1.0 (its shape); its fabric${not.length > 1 ? 's' : ''} NOT free: ${not.map((e) => `${e.name} (${e.src}:${e.id}): ${e.licence}`).join('; ')}` : 'CC0-1.0';
}

const scaleHints = new Map();
/** P3.4: the Make section's remake, in Node for its timing: the editor level alone, made and computed as a preview
 *  (pipeline.ts ImportOptions.preview), and its look; { imp, ms } with each part's time. `baked`: the Humans are at
 *  this band's reference already (a slider's remake in the editor's worker, which bakes only when the body changed) */
export function previewGarment(recipe, band, { baked = false } = {}) {
  const t = [performance.now()];
  const r = R.checkRecipe(recipe);
  const { ctx, body } = referenceOf(band, sexOf(r.line), { baked });
  t.push(performance.now());
  const category = R.categoryOf(r);
  const hintKey = `${r.block}@${band}@${r.line}`;
  const budget = MAKE.PREVIEW_SHARE * REG.categorySpec(category).budget;
  const made = MAKE.makeEditorLevel(r, body, budget, scaleHints.get(hintKey) ?? 1.4, MAKE.PREVIEW_SLACK);
  scaleHints.set(hintKey, made.scale * Math.min(1, Math.sqrt(made.built.tri.length / 3 / (0.92 * budget))));
  const b0 = made.built;
  t.push(performance.now());
  const L = MAKE.asCloth(r, [b0]);
  const opts = { category, bands: [band], template: L.template, id: `made/${r.id}`, name: r.name, licence: 'CC0-1.0', author: 'adam', source: 'Bespoke', align: 'none', made: L.made, preview: true, line: r.line, recipe: R.recipeRef(r), hangSlit: MAKE.hangSlitOf(r, body), defaultTucked: MAKE.tuckOf(r), layer: MAKE.layerOf(r) };
  const imp = P.compute(L.cloth, L.detect, opts, ctx, emptyReport(L.cloth));
  t.push(performance.now());
  lookOf(imp, r, b0, body);
  t.push(performance.now());
  const d = (i) => t[i + 1] - t[i];
  return { imp, ms: { reference: d(0), make: d(1), compute: d(2), look: d(3), total: t[4] - t[0] } };
}

/** P3.3: the garment's look on its import, for the editor: its main material drawn in its fabric at real scale (the
 *  shared library's entry made if it isn't there), and the editor level's detail atlas (look.ts) beside it */
export function lookOf(imp, r, editor, body) {
  const f = fabricOf(r), main = imp.manifest.materials[0];
  if (f) {
    ensureFabric(f);
    // (the library's index names it: the Make section offers what the index lists)
    const index = `${FABRICS}/index.json`;
    if (!existsSync(index) || !JSON.parse(readFileSync(index, 'utf8')).some((x) => x.name === f.name)) writeIndex();
    main.uvScale = 1;
    main.fabric = { name: f.name, tileM: f.tileM, ...(r.fabricScale !== undefined && r.fabricScale !== 1 ? { scale: r.fabricScale } : {}), ...(f.colour && r.fabricColours?.length ? { colours: r.fabricColours } : {}) };
    // (a fabric photographed in its colours is drawn as it is: the tint white; its colours changed, `fabricColours`, the
    // palette's in order: the editor's recolour.ts)
    if (f.colour) { main.baseColor = [1, 1, 1]; for (const s of imp.manifest.tintSlots) if (s.materialIndex === 0) s.default = [1, 1, 1]; }
  }
  // (a part in a look of its own in its own fabric, else the garment's, as the editor's worker gives it)
  const looks = partLooks(R.lookPartsOf(r));
  imp.manifest.materials.forEach((mt, k) => {
    if (!mt.name.startsWith('cloth.')) return;
    const l = looks.find((x) => x.slot === mt.name.slice(6)), pf = l?.part.fabric ? fabricOf({ fabric: l.part.fabric, pattern: l.part.pattern }) : null;
    if (pf) {
      ensureFabric(pf);
      mt.uvScale = 1;
      mt.fabric = { name: pf.name, tileM: pf.tileM, ...(l.part.fabricScale !== undefined && l.part.fabricScale !== 1 ? { scale: l.part.fabricScale } : {}), ...(pf.colour && l.part.fabricColours?.length ? { colours: l.part.fabricColours } : {}) };
      if (pf.colour && !l.part.tint) { mt.baseColor = [1, 1, 1]; for (const s of imp.manifest.tintSlots) if (s.materialIndex === k) s.default = [1, 1, 1]; }
    } else if (main.fabric) { mt.uvScale = 1; mt.fabric = { ...main.fabric }; }
  });
  const d = LOOK.detailOf(r, editor, body);
  const file = 'detail.png';
  imp.manifest.detail = { file, size: d.size, pxPerM: d.pxPerM, islands: d.islands, regions: d.regions, ...(d.thread ? { thread: d.thread } : {}), ...(d.stitches ? { stitches: true } : {}) };
  imp.cloth.textures[file] = pngBytes(d.size[0], d.size[1], d.rgba, 4);
  imp.detailRgba = d.rgba;
}
