// The Bespoke copies (src/human/wardrobe/bespoke/copy.ts): garments taken from a Blender model as it made them and
// carried onto Adam's adult references, each kept as tools/human/bespoke/copies/<id>.<men|women>.json.gz, from
// which the packer makes its editor and close levels (Kobina, 29 Nov 2026, on the police uniform: "check the session
// that made the blender for reference shots and rebuild it"). The police model's, for now: export_copy.py names its
// garments and their view layers.
//
//   node tools/human/bespoke/copy/copy.mjs [--model <file.blend>] [--sex men|women] [--tune] [--again] [ids…]
//
// 1. the adult references (sex 1 and 0) written out with their landmarks and regions (.cache/copy/ref_<sex>.*);
// 2. the model's mannequin (dump_mq.py), moved onto each by reg.py (torso by sections, limbs by their chains, then
//    closest points, smoothed): reg_<sex>.npz;
// 3. each garment's pieces exported, carried by the registration, bridged under a woman's bust (bridge.py), its long
//    sleeves ended square at the wrist (sleeve.py), eased 5.5 mm off the skin (ease.py), and thinned to the levels'
//    budgets at its scale (scales.json; --tune finds it again, aiming 3 % under the editor level's budget: shirts
//    12,000 triangles, trousers 10,000). A pair of trousers is cut across the knees in rings after its thinning, so the
//    leg bends there, and its UVs are taken again from the trousers as made (export_copy.py knee_split, uv_from).
// Then pack each as any Bespoke recipe: node tools/human/bespoke/pack.mjs <id>[-women] --band adult.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { here } from '../../../clay.mjs';
import { MAKE, R, copyOf, referenceOf, sexOf } from '../lib.mjs';

const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const flags = new Set(['--model', '--sex']);
const ids = process.argv.slice(2).filter((a, i, all) => !a.startsWith('--') && !flags.has(all[i - 1]));
const BL = process.env.BLENDER ?? '/Applications/Blender.app/Contents/MacOS/Blender';
const MODEL = arg('--model', '/Volumes/Arx 1T/police-shadas/ghana_police_uniform_wip.blend');
const SEXES = arg('--sex') ? [arg('--sex')] : ['men', 'women'];
const TUNE = process.argv.includes('--tune'), AGAIN = process.argv.includes('--again');
const HERE = here('tools/human/bespoke/copy'), WORK = here('.cache/copy'), OUT = here('tools/human/bespoke/copies');
const RECIPES = here('tools/human/bespoke/recipes');
const SCALES = `${HERE}/scales.json`, scales = JSON.parse(readFileSync(SCALES, 'utf8'));
mkdirSync(WORK, { recursive: true });

const blender = (script, args) => execFileSync(BL, ['-b', MODEL, '--python-exit-code', '1', '--python', `${HERE}/${script}`, '--', ...args], { cwd: HERE, stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 1 << 28 }).toString();

// 1. the references
for (const [sex, name] of [[1, 'men'], [0, 'women']]) {
  if (existsSync(`${WORK}/ref_${name}.obj`) && !AGAIN) continue;
  const { ctx } = referenceOf('adult', sex);
  const pos = ctx.ref.pos, tri = ctx.ref.tri;
  let s = '';
  for (let i = 0; i < pos.length; i += 3) s += `v ${pos[i]} ${pos[i + 1]} ${pos[i + 2]}\n`;
  for (let i = 0; i < tri.length; i += 3) s += `f ${tri[i] + 1} ${tri[i + 1] + 1} ${tri[i + 2] + 1}\n`;
  writeFileSync(`${WORK}/ref_${name}.obj`, s);
  writeFileSync(`${WORK}/ref_${name}.json`, JSON.stringify({ landmarks: ctx.ref.landmarks, region: Array.from(ctx.ref.region ?? []), nv: pos.length / 3 }));
  console.log(`the ${name}'s reference: ${pos.length / 3} vertices`);
}
// 2. the mannequin and its registrations
if (!existsSync(`${WORK}/mannequin.npz`) || AGAIN) blender('dump_mq.py', [`${WORK}/mannequin.npz`]);
for (const sex of SEXES) {
  if (existsSync(`${WORK}/reg_${sex}.npz`) && !AGAIN) continue;
  const log = blender('reg.py', [`${WORK}/ref_${sex}.obj`, `${WORK}/ref_${sex}.json`, `${WORK}/reg_${sex}.npz`, `${WORK}/mannequin.npz`]);
  console.log(`the ${sex}'s registration:`, log.split('\n').filter((l) => l.startsWith('iter')).pop());
}
// 3. the garments
const recipeOf = (rid) => R.checkRecipe(JSON.parse(readFileSync(`${RECIPES}/${rid}.json`, 'utf8')));
const count = (rid) => {
  const r = recipeOf(rid), { body } = referenceOf('adult', sexOf(r.line));
  return MAKE.makeLevels(r, body, [Infinity, Infinity, Infinity, Infinity, Infinity], copyOf(r)).built[0].tri.length / 3;
};
for (const id of ids.length ? ids : Object.keys(scales)) {
  const budget = id.includes('trousers') ? 10000 : 12000;
  for (const sex of SEXES) {
    const rid = sex === 'women' ? `${id}-women` : id, out = `${OUT}/${id}.${sex}.json.gz`;
    let s = scales[id] ?? (id.includes('trousers') ? 0.66 : 0.92), n = 0;
    for (let k = 0; k < (TUNE ? 4 : 1); k++) {
      blender('export_copy.py', [id, `${WORK}/reg_${sex}.npz`, `${WORK}/ref_${sex}.obj`, out, String(s)]);
      n = count(rid);
      if (!TUNE || (n <= budget && (n > 0.9 * budget || k > 0))) break;
      s *= Math.sqrt((0.97 * budget) / n) * (n > budget ? 0.98 : 1);
    }
    if (TUNE && sex === SEXES[0]) scales[id] = +s.toFixed(3);
    console.log(`${id} (${sex}): ${n} triangles at the editor level (${budget}), scale ${s.toFixed(3)}`);
  }
}
if (TUNE) writeFileSync(SCALES, `${JSON.stringify(scales, null, 1)}\n`);
