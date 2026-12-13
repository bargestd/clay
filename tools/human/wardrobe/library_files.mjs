// The garments library's own files, apart from the importer's wasm (Phase H7, I3): the index the editor lists
// (`<root>/index.json`) and the licence's line in Adam's ATTRIBUTION.md. The importer's packager
// (import_pack.mjs) and the sandbox server's /__garment (tools/sandbox-server.mjs: the editor's importer) both write
// through these, so a garment packed either way is listed and credited the same.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { here } from '../../clay.mjs';

export const GARMENTS = here('public/data/v1/npc/garments');
const ATTRIBUTION = here('ATTRIBUTION.md');
const HEADING = '## Garments (`public/data/v1/npc/garments/`)';
const INTRO = 'Each garment packed by the Wardrobe\'s importer (`tools/human/wardrobe/import.mjs`), its licence as given at import\n'
  + '(PROMPT I8: the importer refuses a garment without one).\n\n| Garment | Source | Author | Licence |\n|---|---|---|---|';

/** the library's index (`<root>/index.json`, what the editor's Wardrobe lists: src/human/wardrobe/look/library.ts):
 *  a garment's entry replaced or added, the list in id order */
export function index(m, qa, root = GARMENTS) {
  const file = `${root}/index.json`;
  let ix = { version: 1, garments: [] };
  try { if (existsSync(file)) ix = JSON.parse(readFileSync(file, 'utf8')); } catch { /* (a broken index is made again) */ }
  const entry = {
    id: m.id, name: m.name, category: m.category, layer: m.layer, ageBands: m.ageBands, fitTemplate: m.fitTemplate,
    options: m.options, tintSlots: m.tintSlots.map((t) => ({ name: t.name, class: t.class, default: t.default })),
    qa: qa.status ?? 'unchecked', licence: m.license.licence, source: m.license.source,
    // (Bespoke D3, D4: what wearable() reads, so the pickers offer a line's garment only to its wearers)
    // (and its cloth as Make left it: what the Outfit starts a worn garment from, ADR-0043 amended 26 Nov)
    ...(m.line ? { line: m.line } : {}), ...(m.ages ? { ages: m.ages } : {}), ...(m.recipe ? { recipe: { block: m.recipe.block, params: m.recipe.params, ...(m.recipe.cloth ? { cloth: m.recipe.cloth } : {}) } } : {}),
    // (its cloth's fabric as made: the Outfit settings' fabric picker shows it as "As made")
    ...(m.materials?.find((x) => x.fabric)?.fabric ? { fabric: m.materials.find((x) => x.fabric).fabric } : {}),
    // (a recipe's variant: the recipe it is made from, so the pickers list it under the variants' heading)
    ...(m.recipe?.variantOf ? { variantOf: m.recipe.variantOf } : {}),
    // (a uniform's: the service it is of, so the Wardrobe's Uniforms tab and the pickers' heading find it)
    ...(m.recipe?.uniform ? { uniform: m.recipe.uniform } : {}),
  };
  ix.garments = [...ix.garments.filter((g) => g.id !== m.id), entry].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  writeFileSync(file, `${JSON.stringify(ix, null, 1)}\n`);
  return entry;
}

/** a garment kept in the library for the tools but off the editor's lists (its entry's `listed: false`: library.ts
 *  loadLibrary); whether it was listed */
export function listOff(id, root = GARMENTS) {
  const file = `${root}/index.json`;
  if (!existsSync(file)) return false;
  const ix = JSON.parse(readFileSync(file, 'utf8')), g = ix.garments.find((x) => x.id === id);
  if (!g || g.listed === false) return false;
  g.listed = false;
  writeFileSync(file, `${JSON.stringify(ix, null, 1)}\n`);
  return true;
}

/** a garment taken off the library: its entry out of the index and its line out of ATTRIBUTION.md (its folder is
 *  the caller's to remove); whether either was there */
export function unlist(id, root = GARMENTS, file = ATTRIBUTION) {
  let was = false;
  const ixFile = `${root}/index.json`;
  if (existsSync(ixFile)) {
    const ix = JSON.parse(readFileSync(ixFile, 'utf8'));
    const n = ix.garments.length;
    ix.garments = ix.garments.filter((g) => g.id !== id);
    if (ix.garments.length !== n) { writeFileSync(ixFile, `${JSON.stringify(ix, null, 1)}\n`); was = true; }
  }
  if (root === GARMENTS && existsSync(file)) {
    const lines = readFileSync(file, 'utf8').split('\n');
    const kept = lines.filter((l) => !l.startsWith(`| \`${id}\` `));
    if (kept.length !== lines.length) { writeFileSync(file, kept.join('\n')); was = true; }
  }
  return was;
}

/** the garment's licence line in ATTRIBUTION.md (replaced when the id is there already) */
export function attribute(m, file = ATTRIBUTION) {
  let s = existsSync(file) ? readFileSync(file, 'utf8') : '# Attribution and licences (Adam)\n';
  const cell = (x) => String(x).replace(/\|/g, '\\|').replace(/\n/g, ' ');
  const row = `| \`${cell(m.id)}\` (${cell(m.name)}) | ${m.license.url ? `[${cell(m.license.source)}](${m.license.url})` : cell(m.license.source)} | ${cell(m.license.author)} | ${cell(m.license.licence)} |`;
  if (!s.includes(HEADING)) s = `${s.trimEnd()}\n\n${HEADING}\n\n${INTRO}\n`;
  const lines = s.split('\n');
  const at = lines.findIndex((l) => l.startsWith(`| \`${m.id}\` `));
  if (at >= 0) lines[at] = row;
  else {
    // the end of the Garments table
    let i = lines.indexOf(HEADING) + 1;
    while (i < lines.length && !lines[i].startsWith('|')) i++;
    while (i < lines.length && lines[i].startsWith('|')) i++;
    lines.splice(i, 0, row);
  }
  writeFileSync(file, lines.join('\n'));
}
