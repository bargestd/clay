// Each garment's coarser levels given their own openings (garment.json lods[k].openings; types.ts openingsAt), for a
// library packed before 7 Dec 2026: the importer writes them itself since (pipeline.ts levelOpenings). Until then every
// level past the editor's read the manifest's openings, the editor level's render vertices, through its own numbering:
// its waist and hems at vertices anywhere on it, and the waistband's weights and the live cloth's pins with them (a ring
// round the right shin skinned to the pelvis; Kobina, 7 Dec 2026: "the shorts and trousers' right legs get messed up
// completely"). Found on each level as the importer finds them: its own loops, matched to the editor's openings.
//   node tools/human/wardrobe/level_openings.mjs [--check]     (--check: report, write nothing)
import './../ts_hooks.mjs';
import { readFileSync, writeFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { here } from '../../clay.mjs';

const url = (p) => new URL(`file://${here(p)}`).href;
const { levelOpenings } = await import(url('src/human/wardrobe/import/pipeline.ts'));
const { readLod } = await import(url('src/human/wardrobe/format/lod.ts'));
const { validateManifest } = await import(url('src/human/wardrobe/format/manifest.ts'));

const GARMENTS = here('public/data/v1/npc/garments');
const check = process.argv.includes('--check');
const files = [];
(function walk(d) {
  for (const f of readdirSync(d)) {
    const p = join(d, f);
    if (statSync(p).isDirectory()) walk(p);
    else if (f === 'garment.json') files.push(p);
  }
})(GARMENTS);

const lodAt = (dir, file) => { const b = readFileSync(join(dir, file)); return readLod(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); };
const tally = {};
let written = 0, invalid = 0;
for (const f of files.sort()) {
  const dir = f.slice(0, -'/garment.json'.length), m = JSON.parse(readFileSync(f, 'utf8'));
  if (!m.openings?.length || m.lods.length < 2 || !existsSync(join(dir, m.lods[0].file))) continue;
  const editor = lodAt(dir, m.lods[0].file).positions;
  for (let k = 1; k < m.lods.length; k++) {
    const l = m.lods[k], t = (tally[l.level] ??= { loop: 0, nearest: 0, none: 0 });
    const ops = levelOpenings(editor, m.openings, lodAt(dir, l.file), (_, by) => t[by]++);
    if (ops.length) l.openings = ops; else delete l.openings;
  }
  const issues = validateManifest(m);
  if (issues.length) { invalid++; console.log(`${m.id}: ${issues.map((i) => `${i.field}: ${i.message}`).join('; ')}`); continue; }
  if (!check) { writeFileSync(f, `${JSON.stringify(m, null, 1)}\n`); written++; }
}
console.log(`${files.length} garments; ${check ? 'checked' : `written ${written}`}; invalid ${invalid}`);
console.log('each level\'s openings found as (loop: its own loop; nearest: its vertices nearest the editor\'s; none: left out):');
for (const [lv, t] of Object.entries(tally)) console.log(`  ${lv}: loop ${t.loop}, nearest ${t.nearest}, none ${t.none}`);
