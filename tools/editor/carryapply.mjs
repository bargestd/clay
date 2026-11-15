// The editor's edits keyed by index in the packs, carried by its bake to a new build of them (tools/editor/bakepacks.py
// carry_edits): sets each carried block's parts in world.json (blocks[k].kerbs, surfaces, furniture, walls, gates) as
// the plan has them (null: the part goes), written as the editor writes the file; every other part of it is kept. Run
// by the bake (tools/vite.world.ts) as the new packs go live. Safe to run again.
//   node tools/editor/carryapply.mjs plan.json [public/edits/world.json]
import { readFileSync, renameSync, writeFileSync } from 'node:fs';

const [planFile, file = 'public/edits/world.json'] = process.argv.slice(2);
if (!planFile) throw new Error('usage: node tools/editor/carryapply.mjs plan.json [world.json]');
const d = JSON.parse(readFileSync(file, 'utf8')), plan = JSON.parse(readFileSync(planFile, 'utf8'));
let parts = 0;
for (const [key, fs] of Object.entries(plan.blocks)) {
  const b = (d.blocks[key] ??= {});
  for (const [f, r] of Object.entries(fs)) {
    if (r === null) delete b[f]; else b[f] = r;
    parts++;
  }
  if (!Object.keys(b).length) delete d.blocks[key];
}
d.savedAt = Date.now();
writeFileSync(`${file}.tmp`, JSON.stringify(d, null, 1) + '\n');
renameSync(`${file}.tmp`, file);
console.log(`${file}: ${parts} parts of ${Object.keys(plan.blocks).length} blocks carried to the new packs' numbering`);
if (plan.by_hand?.length) console.log(`${plan.by_hand.length} edits left out for a look by hand (pipeline/cache/bake/edits-by-hand.json)`);
