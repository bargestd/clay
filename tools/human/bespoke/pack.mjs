// Bespoke's packager (ADR-0029 D2, D8; PROMPT P1.5): each recipe made on each of its bands (lib.mjs makeGarment), tried
// on by the importer's QA and packed by its packager as any garment, as bespoke/<band>/<recipe id>/ in Adam's
// garments with its recipe.json beside it. The packager's own refusals hold (the line's bands, the adult-only shapes
// under 18, a failed QA unless --force-with-report).
//   node tools/human/bespoke/pack.mjs [recipe id …] [--band adult] [--root <dir>] [--force-with-report]
// With no recipe ids, every recipe in recipes/, recipes/variants/ (the recipes' variants, their own heading in the
// Outfit's pickers) and recipes/saved/ (the editor's Make section's saves, ADR-0039: the sandbox's POST /__bespoke
// writes one there and packs it). Exit 1 if one isn't packed.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { here } from '../../clay.mjs';
import { makeGarment } from './lib.mjs';
import { qa } from '../wardrobe/import_qa.mjs';
import { pack, GARMENTS } from '../wardrobe/import_pack.mjs';

const RECIPES = here('tools/human/bespoke/recipes');
const args = process.argv.slice(2);
const opt = (k) => { const i = args.indexOf(k); return i >= 0 ? args.splice(i, 2)[1] : undefined; };
const band = opt('--band'), root = opt('--root');
const force = args.includes('--force-with-report');
const ids = args.filter((a) => !a.startsWith('--'));
const SAVED = `${RECIPES}/saved`, VARIANTS = `${RECIPES}/variants`;
const fileOf = new Map([RECIPES, VARIANTS, SAVED].filter((d) => existsSync(d)).flatMap((d) => readdirSync(d).filter((f) => f.endsWith('.json')).map((f) => [f.slice(0, -5), `${d}/${f}`])));
const all = [...fileOf.keys()].sort();
const unknown = ids.filter((id) => !all.includes(id));
if (unknown.length) { console.error(`no recipe ${unknown.join(', ')} (recipes/: ${all.join(', ')})`); process.exit(1); }

let failed = 0;
for (const id of ids.length ? ids : all) {
  const recipe = JSON.parse(readFileSync(fileOf.get(id), 'utf8'));
  for (const b of recipe.bands.filter((x) => !band || x === band)) {
    try {
      const { imp, ms, passes } = makeGarment(recipe, b);
      const report = qa(imp, { band: b });
      const out = pack(imp, report, { root: root ?? GARMENTS, force, attribution: !root });
      const tris = imp.report.levels.map((l) => l.triangles).join('/');
      console.log(`${report.status === 'pass' ? 'ok  ' : report.status.padEnd(4)} ${imp.manifest.id}: ${tris} triangles a level, made in ${Math.round(ms.make)} ms (${passes} pass${passes > 1 ? 'es' : ''}), ${out.dir}`);
      if (report.status === 'fail') failed++;
      imp.editor?.free?.();
    } catch (e) {
      failed++;
      console.log(`FAIL bespoke/${b}/${id}: ${e.message}`);
    }
  }
}
process.exit(failed ? 1 : 0);
