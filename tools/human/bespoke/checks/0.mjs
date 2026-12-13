// Bespoke Phase 0's check (docs/adam/bespoke/PROMPT.md P0; ADR-0029): who may wear what, before anything is made.
//   node tools/human/bespoke/checks/0.mjs
// 1. wearable() on every line, band and end of the sex parameter: each line's garment at the bands' edges (0, 2.999,
//    3, 9.999, 10, 17.999, 18, 30, 90, an age that is not a number) and at sex 0, 0.4999, 0.5, 1 and not a number,
//    against an oracle written from D3 alone, and the Rust side (format.rs unwearable, through the wasm) the same on
//    every case, its reason's rule (W11, D3, D4) the same;
// 2. every adult-only shape of D4 (the two categories, and each recipe shape: bra, briefs, crop top, bare back, single
//    strap, booty shorts, mini skirt, booty-length dress, the slit above mid-thigh), and the shapes just under each
//    line, refused under 18 by the recipe's validation, the packager (import_pack.mjs refusal) and Outfit
//    (validateOutfit), worn at 18; the editor's presets (library.ts presetItems) never offer one under 18;
// 3. the recipes: every block's defaults valid, its category; unknown blocks, lines, values and parts refused;
// 4. the references: the sex-0 and sex-1 teen and adult references baked, each at its sex (its landmarks apart from
//    the band's own), the fitter's and the tools' DNA for them the same;
// 5. the D9 categories: a dress and a onepiece fill both slots (a top or bottom worn with one is refused), no budget
//    over a top's and a bottom's together; the registry as both sides read it the same.
// Writes docs/adam/bespoke/phase-0/check.json. Exit 1 if a check fails.
import '../../ts_hooks.mjs';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { here } from '../../../clay.mjs';
import { referenceAt, references } from '../../wardrobe/lib.mjs';

const url = (p) => new URL(`file://${here(p)}`).href;
const js = await import(url('src/wasm/human/accra_human.js'));
js.initSync({ module: readFileSync(here('src/wasm/human/accra_human_bg.wasm')) });
const F = await import(url('src/human/wardrobe/format/index.ts'));
const R = await import(url('src/human/wardrobe/bespoke/recipe.ts'));
const LIB = await import(url('src/human/wardrobe/look/library.ts'));
const { referenceDna } = await import(url('src/human/wardrobe/runtime/fitter.ts'));
const { refusal } = await import(url('tools/human/wardrobe/import_pack.mjs'));
const { referenceDna: toolDna } = await import(url('tools/human/wardrobe/import_ctx.mjs'));

const OUT = here('docs/adam/bespoke/phase-0');
mkdirSync(OUT, { recursive: true });
const results = { date: new Date().toISOString().slice(0, 10), checks: [], wearable: {}, shapes: [], recipes: {}, references: {} };
const check = (name, ok, note = '') => { results.checks.push({ name, ok: !!ok, note }); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${note ? `: ${note}` : ''}`); };

/** a manifest as the packager writes one, with a line and a recipe */
function manifest({ category, bands, line, recipe }) {
  const spec = F.categorySpec(category);
  return {
    schemaVersion: 1, id: `bespoke/check/${category}`, name: 'Check', version: '1', category, layer: spec.layer, ageBands: bands,
    fitTemplate: 'regular', authoredOn: { band: bands[0], bodyBundleVersion: '1' }, ...(line ? { line } : {}), ...(recipe ? { recipe: { schema: 1, ...recipe } } : {}),
    options: {}, rigidGroups: [], openings: [], tintSlots: [], materials: [{ name: 'main', baseColor: [1, 1, 1] }], simulation: 'none',
    lods: [{ level: 'editor', file: 'x.hgld', vertexCount: 3, triangleCount: 1 }], license: { source: 'adam', licence: 'CC0-1.0', author: 'adam' },
  };
}
const rule = (why) => (why ? (/\((W11|D3|D4)\)$/.exec(why)?.[1] ?? '?') : null);
const rust = (m, age, sex) => js.wardrobe_unwearable(JSON.stringify(m), age, sex) || null;

// ---- 1. wearable() on every line, band and end of the sex parameter
const AGES = [0, 2.999, 3, 9.999, 10, 17.999, 18, 30, 90, NaN];
const SEXES = [0, 0.4999, 0.5, 1, NaN];
const bandAt = (age) => (!Number.isFinite(age) ? 'infant' : age < 3 ? 'infant' : age < 10 ? 'child' : age < 18 ? 'teen' : 'adult');
/** W11 and D3 from the prompts' words alone: a line's garment on any body's sex (ADR-0035, Kobina 24 Nov: every line on
 *  any body, the line the cut) and at any age unless an age range is set (Kobina, 7 Dec 2026: "unless a piece of
 *  clothing has age range set, any human at any age should be able to wear it"): the toddler line's under 3, the rest
 *  at any age (an age that is not a number is in no range) */
const ORACLE = {
  toddler: (age) => age >= 0 && age < 3,
  unisex: () => true,
  women: () => true,
  men: () => true,
};
const LINE_GARMENT = {
  toddler: { category: 'onepiece', bands: ['infant'], line: 'toddler', recipe: { block: 'onesie', params: { sleeve: 'short', legs: 'none' } } },
  unisex: { category: 'top.shortSleeve', bands: ['child', 'teen', 'adult'], line: 'unisex', recipe: { block: 'bodice', params: { neck: 'crew', sleeve: 'short', hem: 'hip' } } },
  women: { category: 'top.sleeveless', bands: ['teen', 'adult'], line: 'women', recipe: { block: 'bodice', params: { neck: 'scoop', sleeve: 'none', hem: 'hip', back: 'closed' } } },
  men: { category: 'top.sleeveless', bands: ['teen', 'adult'], line: 'men', recipe: { block: 'bodice', params: { neck: 'crew', sleeve: 'none', hem: 'hip', armhole: 'deep' } } },
};
{
  let cases = 0, wrong = [], split = [];
  for (const [line, g] of Object.entries(LINE_GARMENT)) {
    const m = manifest(g);
    results.wearable[line] = [];
    for (const age of AGES) for (const sex of SEXES) {
      cases++;
      const want = ORACLE[line](age, sex);
      const ts = F.unwearable(m, { age, sex }), rs = rust(m, age, sex);
      if ((ts === null) !== want) wrong.push(`${line} at ${age}, ${sex}: ${ts ?? 'worn'}`);
      if ((ts === null) !== (rs === null) || rule(ts) !== rule(rs)) split.push(`${line} at ${age}, ${sex}: ts ${ts ?? 'worn'}, rust ${rs ?? 'worn'}`);
      results.wearable[line].push({ age: String(age), sex: String(sex), worn: ts === null, rule: rule(ts) });
    }
  }
  check('wearable(): every line on every band edge and every end of the sex parameter, as W11 (an age range set) and D3 say', !wrong.length, `${cases} cases, ${wrong.length} wrong${wrong.length ? `: ${wrong.slice(0, 4).join('; ')}` : ''}`);
  check('wearable(): the Rust side the same on every case, by the same rule', !split.length, `${cases} cases, ${split.length} apart${split.length ? `: ${split.slice(0, 4).join('; ')}` : ''}`);
  // a garment with no line (the artists', the fixtures), packed for the adult band: worn at any age and sex, fitted to
  // the body; with its own age range, kept to it, over its line's
  const legacy = manifest({ category: 'top.shortSleeve', bands: ['adult'] });
  const ranged = { ...legacy, ages: { from: 18 } }, onesie = { ...manifest(LINE_GARMENT.toddler), ages: { to: 10 } };
  const same = (m, a, s) => (F.unwearable(m, { age: a, sex: s }) === null) === (rust(m, a, s) === null);
  const ok = SEXES.every((s) => AGES.every((a) => F.wearable(legacy, { age: a, sex: s }) && same(legacy, a, s)))
    && !F.wearable(ranged, { age: 17.999, sex: 0.5 }) && F.wearable(ranged, { age: 18, sex: 0.5 }) && [17.999, 18].every((a) => same(ranged, a, 0.5))
    && F.wearable(onesie, { age: 6, sex: 0.5 }) && !F.wearable(onesie, { age: 10, sex: 0.5 }) && [6, 10].every((a) => same(onesie, a, 0.5))
    && !F.validateManifest(ranged).some((i) => i.code === 'ages') && F.validateManifest({ ...legacy, ages: { from: 9, to: 3 } }).some((i) => i.code === 'ages');
  check('wearable(): a garment with no age range set is worn at any age and sex whatever band it is packed for; its own range kept to, over its line\'s', ok,
    'the adults\' tee worn at every age and sex; with ages from 18 refused at 17.999 and worn at 18; a toddler onesie given ages to 10 worn at 6 and refused at 10; both sides the same; a backwards range refused by the manifest check');
  // an unknown line never fails open
  const odd = { ...manifest(LINE_GARMENT.unisex), line: 'everyone' };
  check('wearable(): an unknown line is refused, never worn', F.unwearable(odd, { age: 30, sex: 0.5 })?.includes('unknown line') && F.validateManifest(odd).some((i) => i.code === 'line'), F.unwearable(odd, { age: 30, sex: 0.5 }));
}

// ---- 2. every adult-only shape, refused under 18 at every gate, worn at 18
const SHAPES = [
  { name: 'a bra', category: 'base.top', line: 'women', block: 'bra', params: { style: 'bra' } },
  { name: 'a bikini top', category: 'base.top', line: 'women', block: 'bra', params: { style: 'bikini' } },
  { name: 'briefs', category: 'base.bottom', line: 'women', block: 'brief', params: { style: 'brief' } },
  { name: 'a bikini bottom', category: 'base.bottom', line: 'women', block: 'brief', params: { style: 'bikini' } },
  { name: 'booty shorts', category: 'bottom.shorts', line: 'women', block: 'trouser', params: { length: 'booty' } },
  { name: 'a crop top', category: 'top.shortSleeve', line: 'women', block: 'bodice', params: { hem: 'crop', sleeve: 'short' } },
  { name: 'a cropped blouse', category: 'top.longSleeve', line: 'women', block: 'bodice', params: { hem: 'crop', sleeve: 'long' } },
  { name: 'a bare-back tank', category: 'top.sleeveless', line: 'women', block: 'bodice', params: { back: 'bare', sleeve: 'none' } },
  { name: 'a single-strap tank', category: 'top.sleeveless', line: 'women', block: 'bodice', params: { neck: 'oneShoulder', shoulder: 'L', sleeve: 'none' } },
  { name: 'a single-strap blouse', category: 'top.shortSleeve', line: 'women', block: 'bodice', params: { neck: 'oneShoulder', shoulder: 'R', sleeve: 'short' } },
  { name: 'a mini skirt', category: 'bottom.skirt', line: 'women', block: 'skirt', params: { length: 'mini' } },
  { name: 'a knee skirt slit 30 %', category: 'bottom.skirt', line: 'women', block: 'skirt', params: { length: 'knee', slit: 'left', slitHeight: 0.3 } },
  { name: 'a full skirt slit 55 %', category: 'bottom.skirt', line: 'women', block: 'skirt', params: { length: 'full', slit: 'front', slitHeight: 0.55 } },
  { name: 'a booty-length dress', category: 'dress', line: 'women', block: 'dress', params: { length: 'booty' } },
  { name: 'a bare-back dress', category: 'dress', line: 'women', block: 'dress', params: { length: 'knee', back: 'bare' } },
  { name: 'a single-strap dress', category: 'dress', line: 'women', block: 'dress', params: { length: 'full', neck: 'oneShoulder' } },
  { name: 'a full dress slit 60 %', category: 'dress', line: 'women', block: 'dress', params: { length: 'full', slit: 'right', slitHeight: 0.6 } },
];
// just under each: what a teen may wear
const ALLOWED = [
  { name: 'a hip-length tee', category: 'top.shortSleeve', line: 'women', block: 'bodice', params: { hem: 'hip', sleeve: 'short' } },
  { name: 'a blouse at the waist', category: 'top.longSleeve', line: 'women', block: 'bodice', params: { hem: 'waist', sleeve: 'long' } },
  { name: 'a blouse 10 % past the waist', category: 'top.longSleeve', line: 'women', block: 'bodice', params: { hem: 'pastWaist', sleeve: 'long' } },
  { name: 'a closed-back tank, thin straps', category: 'top.sleeveless', line: 'women', block: 'bodice', params: { back: 'closed', straps: 'thin', sleeve: 'none' } },
  { name: 'shorts above the knee', category: 'bottom.shorts', line: 'men', block: 'trouser', params: { length: 'aboveKnee' } },
  { name: 'a knee skirt', category: 'bottom.skirt', line: 'women', block: 'skirt', params: { length: 'knee' } },
  { name: 'a knee skirt slit 20 %', category: 'bottom.skirt', line: 'women', block: 'skirt', params: { length: 'knee', slit: 'back', slitHeight: 0.2 } },
  { name: 'a full skirt slit 50 %', category: 'bottom.skirt', line: 'women', block: 'skirt', params: { length: 'full', slit: 'left', slitHeight: 0.5 } },
  { name: 'a knee dress', category: 'dress', line: 'women', block: 'dress', params: { length: 'knee' } },
  { name: 'a three-quarter skirt slit 40 %', category: 'bottom.skirt', line: 'women', block: 'skirt', params: { length: 'threeQuarter', slit: 'right', slitHeight: 0.4 } },
];
{
  const recipeOf = (s, bands) => ({ schema: 1, id: s.name.replace(/[^a-z0-9]+/gi, '-').toLowerCase(), name: s.name, line: s.line, block: s.block, bands, params: s.params });
  const lib = [];
  const out = [];
  for (const [list, adult] of [[SHAPES, true], [ALLOWED, false]]) for (const s of list) {
    const teenRecipe = recipeOf(s, ['teen', 'adult']);
    const cat = R.categoryOf(teenRecipe);
    const ref = { block: s.block, params: R.paramsOf(teenRecipe) };
    const teen = manifest({ category: cat, bands: ['teen', 'adult'], line: s.line, recipe: ref });
    const grown = manifest({ category: cat, bands: ['adult'], line: s.line, recipe: ref });
    const sex = s.line === 'men' ? 1 : 0;
    const recipeRefused = R.validateRecipe(teenRecipe).some((i) => i.message.includes('adult-only'));
    const packRefused = !!refusal(teen)?.includes('adult-only');
    const packAdult = refusal(grown) === null;
    const look = (id) => (id === teen.id ? teen : undefined);
    const outfit = (age) => F.validateOutfit({ items: [{ slot: teen.layer, garment: teen.id }] }, age, look, sex);
    // (at an age that is not a number: refused as a minor's, D4)
    const outfitRefused = [17.999, 14, 10].every((a) => outfit(a).issues.some((i) => i.item === 0 && i.code === 'adult')) && outfit(NaN).issues.some((i) => i.item === 0 && ['band', 'adult'].includes(i.code));
    const outfitAdult = !outfit(18).issues.some((i) => i.item === 0);
    const tsRust = [17.999, 18].every((a) => (F.unwearable(teen, { age: a, sex }) === null) === (rust(teen, a, sex) === null));
    const row = { name: s.name, category: cat, adultOnly: adult, shape: F.adultShape(teen), recipeRefused, packRefused, packAdult, outfitRefused, outfitAdult, tsRust };
    out.push(row);
    results.shapes.push(row);
    lib.push({ ...teen, id: `${teen.id}/${row.name}`, qa: 'pass', licence: 'CC0-1.0', source: 'adam', tintSlots: [] });
  }
  const shapes = out.filter((r) => r.adultOnly), allowed = out.filter((r) => !r.adultOnly);
  const bad = shapes.filter((r) => !(r.shape && r.recipeRefused && r.packRefused && r.packAdult && r.outfitRefused && r.outfitAdult && r.tsRust));
  check('D4: every adult-only shape is refused under 18 by the recipe, the packager and Outfit (17.999, 14, 10, NaN), and worn at 18', !bad.length, `${shapes.length} shapes${bad.length ? `; wrong: ${bad.map((r) => r.name).join(', ')}` : ''}`);
  const over = allowed.filter((r) => !(r.shape === null && !r.recipeRefused && !r.packRefused && !r.outfitRefused && r.tsRust));
  check('D4: the shapes just under each line are not adult-only (a teen may wear them)', !over.length, `${allowed.length} shapes${over.length ? `; refused: ${over.map((r) => `${r.name} (${r.shape})`).join(', ')}` : ''}`);
  // the editor never offers one: the presets for a teen pick none, an adult's may
  const offered = (who) => LIB.PRESET_OUTFITS.flatMap((p) => LIB.presetItems({ ...p, parts: p.parts.map((x) => ({ ...x, categories: [...x.categories, 'base.top', 'base.bottom', 'bottom.skirt', 'dress', 'top.sleeveless', 'top.shortSleeve', 'top.longSleeve', 'bottom.shorts'], words: [] })) }, lib, who).map((i) => i.garment));
  const teenOffer = [...new Set([...offered({ age: 14, sex: 0 }), ...offered({ age: 17.999, sex: 0 })])].filter((id) => out.find((r) => id.endsWith(`/${r.name}`))?.adultOnly);
  const adultOffer = offered({ age: 30, sex: 0 }).filter((id) => out.find((r) => id.endsWith(`/${r.name}`))?.adultOnly);
  check('D4: the editor\'s presets never offer an adult-only shape under 18', !teenOffer.length && adultOffer.length > 0, `a teen: ${teenOffer.length} offered; an adult woman: ${adultOffer.length}`);
}

// ---- 3. the recipes
{
  const rows = [];
  for (const [block, spec] of Object.entries(R.BLOCKS)) for (const line of spec.lines) {
    const bands = F.REGISTRY.lines[line].bands;
    const r = { schema: 1, id: `${block}-${line}`, name: `${block} ${line}`, line, block, bands, params: {} };
    const issues = R.validateRecipe(r);
    const cat = R.categoryOf(r);
    // a block's default may be adult-only (a bra): then it is valid for the adult band alone
    const adultOnly = issues.some((i) => i.message.includes('adult-only'));
    const adultIssues = adultOnly ? R.validateRecipe({ ...r, bands: ['adult'] }) : issues;
    rows.push({ block, line, category: cat, construction: spec.construction, adultOnly, ok: !adultIssues.length });
  }
  results.recipes.blocks = rows;
  check('recipes: every block\'s defaults are a valid recipe on each of its lines (an adult-only default on the adult band)', rows.every((r) => r.ok), rows.map((r) => `${r.block}/${r.line} ${r.category}${r.adultOnly ? ' (adult)' : ''}`).join(', '));
  const base = { schema: 1, id: 'tee', name: 'Tee', line: 'unisex', block: 'bodice', bands: ['adult'], params: { neck: 'crew' } };
  const refused = {
    'an unknown block': { ...base, block: 'cape' },
    'an unknown line': { ...base, line: 'everyone' },
    'a block not for the line': { ...base, block: 'skirt', params: {} },
    'a value the parameter has not': { ...base, params: { neck: 'turtle' } },
    'a parameter the block has not': { ...base, params: { flare: 0.2 } },
    'a number out of range': { ...base, block: 'skirt', line: 'women', params: { flare: 2 } },
    'a part the block has not': { ...base, parts: [{ kind: 'fly' }] }, // (a trouser's; the bodice has had the hood since ADR-0040)
    'a band the line is not for': { ...base, bands: ['infant'] },
    'a fabric of no source': { ...base, fabric: 'somewhere:linen' },
  };
  const missed = Object.entries(refused).filter(([, r]) => !R.validateRecipe(r).length).map(([k]) => k);
  check('recipes: unknown blocks, lines, values, parameters, parts, bands and fabrics are refused', !missed.length, missed.length ? `passed: ${missed.join(', ')}` : `${Object.keys(refused).length} kinds refused`);
  const tee = R.checkRecipe({ ...base, bands: ['child', 'teen', 'adult'], fabric: 'polyhaven:bi_stretch', weave: 'knit', tints: { main: [0.2, 0.3, 0.5] } });
  const size = JSON.stringify(R.recipeRef(tee)).length;
  check('recipes: a recipe is a few hundred bytes (D8)', size < 600, `the unisex tee's, its parameters in full: ${size} bytes`);
}

// ---- 4. the references
{
  const refs = references();
  const rows = [];
  for (const band of ['teen', 'adult']) for (const sex of [0, 1]) {
    const b = referenceAt(band, sex), own = refs[band];
    let far = 0;
    for (let i = 0; i < b.pos.length; i++) far = Math.max(far, Math.abs(b.pos[i] - own.pos[i]));
    const dna = referenceDna(band, sex);
    rows.push({ band, sex, label: b.label, maxApartMm: +(far * 1000).toFixed(1), chest: +(b.landmarks['armpit.L'][0] - b.landmarks['armpit.R'][0]).toFixed(4), dna, toolDna: toolDna(band, sex), same: dna.includes(`"sex":${sex}`) && `{"schemaVersion":1,"body":{${toolDna(band, sex)}}}` === dna });
  }
  results.references = rows;
  check('references: the sex-0 and sex-1 teen and adult references are baked, each its own body', rows.every((r) => r.maxApartMm > 5 && r.label.startsWith(`ref ${r.sex ? 'men' : 'women'} ${r.band} `)), rows.map((r) => `${r.label} ${r.maxApartMm} mm from the band's own`).join('; '));
  check('references: the fitter\'s and the tools\' DNA for them are the same', rows.every((r) => r.same), rows.map((r) => r.dna).join(' '));
}

// ---- 5. the D9 categories
{
  const dress = manifest({ category: 'dress', bands: ['adult'], line: 'women', recipe: { block: 'dress', params: { length: 'knee' } } });
  const onesie = manifest(LINE_GARMENT.toddler);
  const top = manifest({ category: 'top.shortSleeve', bands: ['adult', 'infant'], recipe: undefined });
  const skirt = manifest({ category: 'bottom.skirt', bands: ['adult'], line: 'women', recipe: { block: 'skirt', params: { length: 'knee' } } });
  const look = (id) => ({ [dress.id]: dress, [onesie.id]: onesie, [top.id]: top, [skirt.id]: skirt })[id];
  const items = (...ms) => ({ items: ms.map((m) => ({ slot: m.layer, garment: m.id })) });
  const conflict = (o, age, sex) => F.validateOutfit(o, age, look, sex).issues.filter((i) => i.code === 'conflict').length;
  const ok = conflict(items(dress, top), 30, 0) === 1 && conflict(items(dress, skirt), 30, 0) === 1 && conflict(items(top, skirt), 30, 0) === 0 && conflict(items(onesie, top), 1, 0.5) === 1
    && conflict(items(dress), 30, 0) === 0 && conflict(items(onesie), 1, 0.5) === 0;
  check('D9: a dress and a onepiece fill the top and the bottom slot (a top or a skirt with one is refused)', ok, 'dress + tee, dress + skirt, onesie + tee each one conflict; tee + skirt none');
  const minorOnesie = F.validateOutfit(items(onesie), 1, look, 0.5);
  check('D9: the onesie is worn over the minors\' base layer, which stays first', minorOnesie.worn.items[0]?.garment === 'Adam/base-layer' && minorOnesie.worn.items[1]?.garment === onesie.id && !minorOnesie.issues.some((i) => i.item === 0), minorOnesie.worn.items.map((i) => i.garment).join(', '));
  const most = F.categorySpec('top.longSleeve').budget + F.categorySpec('bottom.trousers').budget;
  const budgets = Object.fromEntries(['base.top', 'base.bottom', 'bottom.skirt', 'dress', 'onepiece'].map((c) => [c, F.categorySpec(c).budget]));
  check('D9: no budget over a top\'s and a bottom\'s together', Object.values(budgets).every((b) => b <= most), `${JSON.stringify(budgets)} ≤ ${most}`);
  const ts = JSON.stringify(sortKeys(stripComments(JSON.parse(readFileSync(here('src/human/wardrobe/format/registry.json'), 'utf8')))));
  check('the registry as both sides read it is the same (lines, adultOnly, the new categories)', ts === JSON.stringify(sortKeys(JSON.parse(js.wardrobe_registry_canonical()))), `${ts.length} bytes`);
  const valid = [dress, onesie, skirt, manifest(LINE_GARMENT.women), manifest(LINE_GARMENT.men)].map((m) => [F.validateManifest(m), js.wardrobe_manifest_check(JSON.stringify(m))]);
  check('the manifests with a line and a recipe read on both sides', valid.every(([a, b]) => !a.length && b.startsWith('ok ')), valid.map(([a, b]) => a.length ? a[0].message : b).join('; '));
}

function stripComments(j) {
  if (Array.isArray(j)) return j.map(stripComments);
  if (j && typeof j === 'object') return Object.fromEntries(Object.entries(j).filter(([k]) => k !== '//').map(([k, v]) => [k, stripComments(v)]));
  return j;
}
function sortKeys(j) {
  if (Array.isArray(j)) return j.map(sortKeys);
  if (j && typeof j === 'object') return Object.fromEntries(Object.keys(j).sort().map((k) => [k, sortKeys(j[k])]));
  return j;
}

const failed = results.checks.filter((c) => !c.ok);
writeFileSync(`${OUT}/check.json`, `${JSON.stringify(results, null, 1)}\n`);
console.log(`\n${results.checks.length - failed.length} of ${results.checks.length} checks pass; docs/adam/bespoke/phase-0/check.json`);
process.exit(failed.length ? 1 : 0);
