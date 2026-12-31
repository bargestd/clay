// Every model home.py prepared, brought down step by step (tools/models/stepdown.mjs: from the source each time, its look baked
// into its own pictures: colour, normal, roughness and metal, and `mask`), near and far, with a sheet of the steps to look at.
//
//   node tools/mall/home.mjs [name …] [--no-sheet]      all of them: some five minutes, four at a time
//
// What was picked after looking is `src/mall/home.json`'s business (tools/mall/homepack.py PICKED).
import { execFile } from 'node:child_process';
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const D = fileURLToPath(new URL('../../pipeline/cache/mall/home', import.meta.url)), STEP = fileURLToPath(new URL('../models/stepdown.mjs', import.meta.url));
/** first the highest count tried, its picture's side, how near it is seen (m), and the sides looked at */
const KINDS = [
  [/^bed-/, 9000, 1024, 1.6, 'other,top'], [/^kitchen/, 16000, 1024, 1.4, 'other,side'], [/^lift$/, 4000, 1024, 1.6, 'other,back'], [/^(bench|seats)/, 6000, 512, 1.4, 'other,back'],
  [/^(bedside|dresser|stand)/, 1800, 512, 1.2, 'other,top'], [/^hob/, 7000, 512, 0.9, 'other,top'], [/^range/, 4400, 1024, 1.2, 'other,top'], [/^(oven|wine)/, 5000, 512, 1, 'other,top'],
  [/^(microwave|washer|fridge)/, 1400, 512, 1, 'other,top'], [/^(casserole|saucepan)/, 2200, 512, 0.7, 'other,top'], [/^(speaker|sub)/, 4000, 512, 1, 'other,back'],
  [/^cinema/, 1200, 512, 1, 'other,back'], [/^pallet/, 1600, 512, 1.4, 'other,top'], [/^keyboard/, 200, 512, 0.7, 'other,top'], [/^watch/, 3000, 512, 0.35, 'other,top'],
  [/^door/, 440, 512, 1.2, 'other,back'], [/^hat/, 1600, 512, 0.6, 'other,top'], [/^folded/, 900, 512, 0.6, 'other,top'], [/^wear/, 1800, 512, 0.9, 'other,back'], [/^shoe/, 2400, 512, 0.55, 'other,front'],
  [/^(camera|lens)/, 4400, 512, 0.4, 'other,back'], [/^bell/, 110, 256, 0.5, 'other,left'],
  [/^atm/, 6000, 1024, 0.8, 'other,side'], [/^chair/, 3600, 512, 1.2, 'other,back'], [/^cooler/, 1100, 512, 1, 'other,back'], [/^bottle/, 3000, 256, 0.7, 'other,top'],
  [/^toy/, 3600, 512, 0.5, 'other,front'], [/^football/, 1200, 512, 0.5, 'other,front'], [/^bag/, 4200, 512, 0.5, 'other,front'], [/^lamp-table/, 2600, 512, 0.7, 'other,top'], [/^scent/, 900, 256, 0.35, 'other,front'], [/^pot-/, 1400, 512, 0.5, 'other,front'],
];
const args = process.argv.slice(2), flags = args.filter((a) => a.startsWith('--')), only = args.filter((a) => !a.startsWith('--'));
if (!only.length && !flags.includes('--all')) { console.log('which models? their names, or --all (75 of them, some 8 minutes)'); process.exit(1); }
const names = readdirSync(D).filter((f) => f.endsWith('_src.json')).map((f) => f.slice(0, -9)).filter((n) => !only.length || only.includes(n));
const todo = [...names];
await Promise.all([0, 1, 2, 3].map(async () => { for (let n; (n = todo.shift());) {
  const k = KINDS.find(([r]) => r.test(n)); if (!k || !existsSync(`${D}/${n}_src.bin`)) { console.log(`${n}: not in the table`); continue; }
  const src = JSON.parse(readFileSync(`${D}/${n}_src.json`, 'utf8')).triangles, top = Math.min(k[1], Math.round(src * 0.97)), px = k[2];
  const near = [1, 0.68, 0.46, 0.31, 0.2].map((f) => Math.round(top * f)).filter((c) => c >= 24), far = [0.1, 0.05].map((f) => Math.round(top * f)).filter((c) => c >= 24);
  const t = Date.now();
  await new Promise((ok) => execFile(process.execPath, [STEP, D, n, `--steps=${[...near, ...far]}`, `--px=${[...near.map(() => px), ...far.map(() => px / 4)]}`, `--at=${k[3]}`, `--views=${k[4]}`, ...flags.filter((f) => f !== '--all')], { maxBuffer: 1 << 26 }, (e) => {
    const o = e ? null : JSON.parse(readFileSync(`${D}/${n}_steps.json`, 'utf8'));
    console.log(e ? `${n}: FAILED ${String(e.message).slice(-600)}` : `${n} (${o.source}) ${((Date.now() - t) / 1000).toFixed(0)} s: ${o.steps.map((s) => `${s.triangles}/${s.off}mm/${s.outline ?? ''}/${s.look ?? ''}`).join('  ')}`); ok();
  }));
} }));
