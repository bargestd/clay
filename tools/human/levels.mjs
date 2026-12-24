// The street's levels cut and written: levels.bin and levels.json in the pack, to tools/human/levels.json's budgets, by
// the same Rust the Adam window cuts with (wasm/accra-human/src/cut.rs; levels.py's cutter before 20 Dec 2026, which
// the Wardrobe's cage still uses). Then render_order.mjs, which numbers the render vertices by these levels.
//   node tools/human/levels.mjs            cut, write, order
//   node tools/human/levels.mjs --dry      cut and print only
import './ts_hooks.mjs';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { here } from '../clay.mjs';

const PACK = here('public/data/v1/npc/human');
const url = (p) => new URL(`file://${here(p)}`).href;
const js = await import(url('src/wasm/human/accra_human.js'));
js.initSync({ module: readFileSync(here('src/wasm/human/accra_human_bg.wasm')) });
const { specNumbers, CUT_LEVELS } = await import(url('src/human/levelSpec.ts'));
const read = (f) => readFileSync(`${PACK}/${f}`), text = (f) => readFileSync(`${PACK}/${f}`, 'utf8');
const spec = JSON.parse(readFileSync(here('tools/human/levels.json'), 'utf8'));

const bundles = JSON.parse(text('human.json')).bundles.map((b) => read(b.file)), offsets = [0];
for (const b of bundles) offsets.push(offsets.at(-1) + b.length);
const h = new js.Human(text('human.json'), text('calibration.json'), text('measures.json'), read('base.bin'), Buffer.concat(bundles), Uint32Array.from(offsets));
h.load_face(text('face.json'), read('face-parts.bin'), read('face-parts.htgt'));
h.load_rig(text('rig.json'), read('rig-joints.htgt'), read('rig-weights.bin'));
const t0 = performance.now();
const bytes = h.cut_levels(specNumbers(spec));
const ms = performance.now() - t0;
const parts = JSON.parse(text('face.json')).parts;
const info = JSON.parse(h.load_levels(bytes));
const levels = info.map((l, i) => {
  const out = { name: l.name, vertices: l.vertices, body: 0, parts: {}, budget: spec[CUT_LEVELS[i]] };
  for (const g of l.groups) if (g.part < 0) out.body = g.count / 3; else out.parts[parts[g.part].id] = g.count / 3;
  out.triangles = out.body + Object.entries(out.parts).reduce((a, [k, t]) => a + (k.startsWith('lashes-') && k !== 'lashes-01' ? 0 : t), 0);
  console.log(`${l.name}: ${out.triangles} triangles with one lash set (body ${out.body}, ${Object.entries(out.parts).map(([k, t]) => `${k} ${t}`).join(', ')})`);
  return out;
});
console.log(`cut in ${ms.toFixed(0)} ms, ${bytes.length} bytes`);
if (!process.argv.includes('--dry')) {
  writeFileSync(`${PACK}/levels.bin`, bytes);
  writeFileSync(`${PACK}/levels.json`, `${JSON.stringify({ format: 'HLVL v1', tool: 'tools/human/levels.mjs', file: 'levels.bin', bytes: bytes.length, editor: { triangles: h.index_count() / 3 }, hair: spec.hair, levels }, null, 1)}\n`);
  execFileSync(process.execPath, [here('tools/human/render_order.mjs')], { stdio: 'inherit' });
}
