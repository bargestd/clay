// Bespoke's parameters check (ADR-0038; Kobina's note #11, "some settings change nothing"): every block's every
// parameter, made where it applies, changes what is made.
//   node tools/human/bespoke/checks/params.mjs [block]
// For each block, a recipe at its defaults on its line's reference (the toddler's on the infant). For each parameter:
// - its context: the recipe with the parameter's `when` (each named parameter at its first listed value) and its
//   `part` (the part put on) and what its values need of others, its `with` (a slit's height), else the defaults;
// - each value but the context's own (an enum's every value, a number's ends), made at the editor level and compared
//   with the context made: it changes what is made when the vertex count differs or a vertex moves over 0.1 mm;
// - a parameter that `affects` the tuck (worn) is checked on the manifest's options instead: its default tuck differs;
//   one that affects the look alone (a sleeve's hem's depth) on its detail atlas: it differs.
// Where a parameter doesn't apply the Make section hides it (MakePanel.tsx, recipe.ts applies). Writes
// docs/adam/bespoke/params-check.json. Exit 1 if a parameter changes nothing where it applies.
import '../../ts_hooks.mjs';
import { writeFileSync } from 'node:fs';
import { here } from '../../../clay.mjs';
import { referenceOf, MAKE, R, LOOK } from '../lib.mjs';

const only = process.argv[2];
const MOVED = 1e-4;
const LINE = { bodice: 'women', trouser: 'men', skirt: 'women', dress: 'women', onesie: 'toddler', bra: 'women', brief: 'women' };
const BAND = { onesie: 'infant' };
const results = { date: new Date().toISOString().slice(0, 10), moved: MOVED, blocks: {} };
let failed = 0, total = 0;
const moved = (a, b) => {
  if (a.pos.length !== b.pos.length) return Infinity;
  let m = 0;
  for (let i = 0; i < a.pos.length; i++) m = Math.max(m, Math.abs(a.pos[i] - b.pos[i]));
  return m;
};
for (const [block, spec] of Object.entries(R.BLOCKS)) {
  if (only && only !== block) continue;
  const line = LINE[block] ?? spec.lines[0], band = BAND[block] ?? 'adult';
  const { body } = referenceOf(band, line === 'men' ? 1 : line === 'women' ? 0 : 0.5);
  const rows = [];
  for (const [k, ps] of Object.entries(spec.params)) {
    const params = {}, parts = [];
    // (a number's condition, over a value: its default when that is over it, else a tenth over it)
    for (const [w, vs] of Object.entries(ps.when ?? {})) params[w] = Array.isArray(vs) ? vs[0] : Math.max(Number(spec.params[w].default), vs.above + 0.1);
    // (what its values need of others to show, its `with`: a slit a height)
    Object.assign(params, ps.with ?? {});
    if (ps.part) parts.push({ kind: ps.part });
    const base = { schema: 1, id: `check-${block}`, name: 'check', line, block, bands: [band], params, parts };
    const own = R.paramsOf(base)[k];
    const values = ps.is ? ps.is.filter((v) => v !== own) : [ps.min, ps.max].filter((v) => v !== own);
    const make = (p) => MAKE.makeLevel(R.checkRecipe({ ...base, params: { ...params, ...p } }), body, 0);
    const b0 = ps.affects ? null : make({});
    for (const v of values) {
      total++;
      let d, err = '';
      try {
        if (ps.affects === 'tuck') {
          // (how it is worn: the default tuck the packer and the editor give its manifest, make.ts tuckOf)
          const t = (x) => MAKE.tuckOf(R.checkRecipe({ ...base, params: { ...params, [k]: x } }));
          d = t(v) !== t(own) ? Infinity : 0;
        } else if (ps.affects === 'look') {
          // (its look alone, the detail atlas: a sleeve's hem's row)
          const atlas = (x) => { const rec = R.checkRecipe({ ...base, params: { ...params, [k]: x } }); return LOOK.detailOf(rec, MAKE.makeLevel(rec, body, 0), body).rgba; };
          const a0 = atlas(own), a1 = atlas(v);
          d = a0.length !== a1.length || a0.some((x, i) => x !== a1[i]) ? Infinity : 0;
        } else d = moved(b0, make({ [k]: v }));
      } catch (e) { d = 0; err = e instanceof Error ? e.message : String(e); }
      const ok = d > MOVED && !err;
      if (!ok) failed++;
      rows.push({ param: k, context: { ...params, ...(parts.length ? { parts: parts.map((x) => x.kind) } : {}) }, from: own, to: v, movedMm: d === Infinity ? 'topology' : +(d * 1000).toFixed(2), ok, ...(err ? { error: err } : {}) });
      console.log(`${ok ? 'ok  ' : 'FAIL'} ${block}.${k} ${own} -> ${v}${Object.keys(params).length || parts.length ? ` (where ${JSON.stringify({ ...params, ...(parts.length ? { part: ps.part } : {}) })})` : ''}: ${err || (d === Infinity ? 'its topology' : `${(d * 1000).toFixed(1)} mm`)}`);
    }
  }
  results.blocks[block] = rows;
}
// the parts' own settings (the Make section's selects): each made differs from the part's first setting, and from the
// garment without the part
const PARTS = await import(new URL(`file://${here('src/human/wardrobe/bespoke/parts.ts')}`).href);
const PART_CASES = [
  { block: 'bodice', line: 'men', params: { sleeve: 'long' }, kind: 'collar', key: 'style', values: [...PARTS.COLLAR_STYLES] },
  { block: 'bodice', line: 'men', params: {}, kind: 'placket', key: 'length', values: ['full', 'short'] },
  { block: 'trouser', line: 'men', params: { length: 'aboveKnee' }, kind: 'pockets', key: 'style', values: ['back', 'cargo', ...PARTS.FRONT_POCKETS] },
  // (ADR-0040: a cuff's style, a pocket's, a zip's length; the hood, the hem band and the hood's cords; a skirt's and a
  // dress's zip down the back)
  { block: 'bodice', line: 'men', params: { sleeve: 'long' }, kind: 'cuffs', key: 'style', values: [...PARTS.CUFF_STYLES] },
  { block: 'bodice', line: 'men', params: { sleeve: 'long' }, kind: 'pocket', key: 'style', values: [...PARTS.POCKET_STYLES] },
  { block: 'bodice', line: 'men', params: { sleeve: 'long' }, kind: 'zip', key: 'length', values: [...PARTS.ZIP_LENGTHS] },
  ...['hood', 'hemBand', 'drawstring'].map((kind) => ({ block: 'bodice', line: 'men', params: { sleeve: 'long' }, kind, key: null, values: [null] })),
  ...['skirt', 'dress'].map((block) => ({ block, line: 'women', params: {}, kind: 'zip', key: null, values: [null] })),
  ...['waistband', 'beltLoops', 'fly', 'drawstring'].map((kind) => ({ block: 'trouser', line: 'men', params: {}, kind, key: null, values: [null], with: kind === 'beltLoops' ? [{ kind: 'waistband' }] : [] })),
  { block: 'onesie', line: 'toddler', band: 'infant', params: {}, kind: 'snaps', key: null, values: [null] },
];
results.parts = [];
for (const c of PART_CASES) {
  if (only && only !== c.block) continue;
  const band = c.band ?? 'adult', { body } = referenceOf(band, c.line === 'men' ? 1 : 0.5);
  const make = (parts) => MAKE.makeLevel(R.checkRecipe({ schema: 1, id: `check-${c.block}`, name: 'check', line: c.line, block: c.block, bands: [band], params: c.params, parts: [...(c.with ?? []), ...parts] }), body, 0);
  const none = make([]);
  const first = c.key ? make([{ kind: c.kind, [c.key]: c.values[0] }]) : null;
  // (the lines a part cuts into the cloth (a front pocket's mouth, ADR-0040's 27 Nov amendment): no vertex moves, the
  // look draws them)
  const cutsOf = (b) => JSON.stringify(b.cuts ?? []);
  for (const v of c.values) {
    total++;
    let err = '', d0 = 0, d1 = Infinity, cut = false;
    try {
      const b = make([{ kind: c.kind, ...(c.key ? { [c.key]: v } : {}) }]);
      d0 = moved(none, b);
      if (!(d0 > MOVED) && cutsOf(b) !== cutsOf(none)) { d0 = Infinity; cut = true; }
      if (first && v !== c.values[0]) { d1 = moved(first, b); if (!(d1 > MOVED) && cutsOf(b) !== cutsOf(first)) d1 = Infinity; }
    } catch (e) { err = e instanceof Error ? e.message : String(e); }
    const ok = !err && d0 > MOVED && d1 > MOVED;
    if (!ok) failed++;
    results.parts.push({ block: c.block, part: c.kind, ...(c.key ? { [c.key]: v } : {}), ok, ...(err ? { error: err } : {}) });
    console.log(`${ok ? 'ok  ' : 'FAIL'} ${c.block} ${c.kind}${c.key ? ` ${c.key} ${v}` : ''}: ${err || `${cut ? 'cuts it' : d0 === Infinity ? 'adds to it' : `${(d0 * 1000).toFixed(1)} mm`}${first && v !== c.values[0] ? `, ${d1 === Infinity ? 'not its first setting' : `${(d1 * 1000).toFixed(1)} mm from its first`}` : ''}`}`);
  }
}
results.pass = total - failed;
results.total = total;
const OUT = here('docs/adam/bespoke/params-check.json');
// (a row a line)
const rowsOf = (rows) => `[\n${rows.map((x) => `  ${JSON.stringify(x)}`).join(',\n')}\n ]`;
const text = `{\n "date": "${results.date}", "moved": ${MOVED}, "pass": ${results.pass}, "total": ${total},\n "blocks": {\n${Object.entries(results.blocks).map(([b, rows]) => `  "${b}": ${rowsOf(rows)}`).join(',\n')}\n },\n "parts": ${rowsOf(results.parts)}\n}\n`;
if (!only) writeFileSync(OUT, text);
console.log(`\n${total - failed} of ${total} values and parts change what is made where they apply${only ? '' : '; docs/adam/bespoke/params-check.json'}`);
process.exit(failed ? 1 : 0);
