// The editor's kerb edits carried to a new build of the road packs: sets world.json's blocks[k].kerbs from a plan made by
// `python tools/roads/kerbcheck.py carry OLD NEW --out=plan.json` (edits keyed by the kerbs' new indices, drawn kerbs
// for reshaped kerbs that are gone), written as the editor writes the file; every other part of it is kept. Run it as
// the new packs go live, with no editor tab open on the old file (a tab saves the whole file). Safe to run again.
//   node tools/roads/kerbapply.mjs plan.json [public/edits/world.json]
import { readFileSync, renameSync, writeFileSync } from 'node:fs';

const [planFile, file = 'public/edits/world.json'] = process.argv.slice(2);
if (!planFile) throw new Error('usage: node tools/roads/kerbapply.mjs plan.json [world.json]');
const d = JSON.parse(readFileSync(file, 'utf8')), plan = JSON.parse(readFileSync(planFile, 'utf8'));
let edits = 0, drawn = 0;
for (const [key, nk] of Object.entries(plan.blocks)) {
  const b = (d.blocks[key] ??= {}), k = {};
  if (Object.keys(nk.edits).length) k.edits = nk.edits;
  // (drawn kerbs need an id: made from the plan, so a second run gives the same ones)
  const added = (nk.added ?? []).map((x, i) => (x.id ? x : { id: `kerb_carried_${key.replace(',', '_')}_${i}`, name: 'Kerb (your line)', ...x }));
  if (added.length) k.added = added;
  edits += Object.keys(k.edits ?? {}).length; drawn += added.length;
  if (Object.keys(k).length) b.kerbs = k; else delete b.kerbs;
}
d.savedAt = Date.now();
writeFileSync(`${file}.tmp`, JSON.stringify(d, null, 1) + '\n');
renameSync(`${file}.tmp`, file);
console.log(`${file}: kerb edits set in ${Object.keys(plan.blocks).length} blocks: ${edits} edits, ${drawn} drawn kerbs`);
if (plan.by_hand?.length) console.log(`${plan.by_hand.length} left out for a look by hand (their old index would land on another kerb)`);
