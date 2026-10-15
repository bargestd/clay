// The road bake end to end on the live data (src/editor/bake.ts, tools/vite.world.ts /__bake): a stretch of a main
// road near Makola given another surface in public/edits/city-edits.json, baked through the dev server, the packs that
// changed listed; then the edit taken out and baked again, and every file checked back to what it was before.
//   node tools/editor/baketest.mjs [--base=http://127.0.0.1:5186/] [--keep]   (--keep: leave the edit baked in)
import { createHash } from 'node:crypto';
import { readFile, readdir, writeFile, copyFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { ROOT } from '../lib.mjs';

const args = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => { const [k, v] = a.slice(2).split('='); return [k, v ?? '1']; }));
const base = args.base ?? 'http://127.0.0.1:5186/';
const data = join(ROOT, 'public/data/v1'), editsFile = join(ROOT, 'public/edits/city-edits.json');

async function hashes() {
  const out = {};
  const files = ['manifest.json', 'ways-baked.json', 'ways-edit.json', 'ways.json', 'traffic.bin', ...(await readdir(join(data, 'packs'))).filter((f) => /^[rw]_/.test(f)).map((f) => `packs/${f}`)];
  for (const f of files) { try { out[f] = createHash('sha1').update(await readFile(join(data, f))).digest('hex'); } catch { out[f] = null; } }
  for (const f of ['src/roads/interchanges.gen.ts', 'src/roads/footbridges.gen.ts']) out[f] = createHash('sha1').update(await readFile(join(ROOT, f))).digest('hex');
  return out;
}
const diff = (a, b) => Object.keys({ ...a, ...b }).filter((k) => a[k] !== b[k]);

async function bake(label) {
  const t0 = Date.now();
  let s = await (await fetch(`${base}__bake`, { method: 'POST' })).json();
  // (the bake starts a moment after the answer: wait until it has)
  while (!(s.startedAt >= t0)) { await new Promise((r) => setTimeout(r, 500)); s = await (await fetch(`${base}__bake`)).json(); }
  console.log(`${label}: started, steps ${s.steps.join(' ')}, about ${Math.round(s.estimate / 60)} min`);
  while (s.running) {
    await new Promise((r) => setTimeout(r, 5000));
    s = await (await fetch(`${base}__bake`)).json();
  }
  console.log(`${label}: ${s.ok ? 'done' : 'FAILED ' + s.error} in ${Math.round((Date.now() - t0) / 1000)} s`);
  if (!s.ok) { console.log(s.tail.join('\n')); throw new Error('bake failed'); }
}

// (a bake already running is waited out first)
while ((await (await fetch(`${base}__bake`)).json()).running) await new Promise((r) => setTimeout(r, 5000));
const before = await hashes();
await writeFile(join(ROOT, 'pipeline/cache/bake/hashes.before.json'), JSON.stringify(before, null, 1));
const original = await readFile(editsFile, 'utf8');
await copyFile(editsFile, join(ROOT, 'pipeline/cache/bake/city-edits.before.json')).catch(() => {});
// a main road of asphalt near Makola, longer than 300 m
const idx = JSON.parse(await readFile(join(data, 'ways-edit.json'), 'utf8'));
const mak = [4937, -497];   // local metres, roughly Makola (the index's first way is there)
let pick = null;
for (const w of idx.ways) {
  const [id, cls, , , , , , , mat, line] = w;
  if (cls > 3 || mat > 2 || line.length < 6) continue;
  let len = 0, x = line[0], y = line[1];
  const pts = [[x, y]];
  for (let i = 2; i < line.length; i += 2) { x += line[i]; y += line[i + 1]; pts.push([x, y]); }
  for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  const d = Math.hypot(pts[0][0] - mak[0], pts[0][1] - mak[1]);
  if (len > 300 && (!pick || d < pick.d)) pick = { id, d, len };
}
console.log('the stretch: way', pick.id, `(${Math.round(pick.len)} m), 0.2 to 0.6 of it, asphalt to concrete`);
const edits = JSON.parse(original);
edits.roads = [...(edits.roads ?? []), { id: 'baketest', way: pick.id, t0: 0.2, t1: 0.6, surface: 'concrete', note: 'tools/editor/baketest.mjs' }];
try {
  await writeFile(editsFile, JSON.stringify(edits, null, 1));
  await bake('with the edit');
  const mid = await hashes();
  const changed = diff(before, mid);
  console.log('changed by the edit:', changed.join(', ') || 'nothing');
  const baked = JSON.parse(await readFile(join(data, 'ways-baked.json'), 'utf8')).roads ?? [];
  console.log('ways-baked.json roads:', JSON.stringify(baked.map((r) => [r.id, r.way, r.surface])));
  if (args.keep) process.exit(0);
} finally {
  if (!args.keep) await writeFile(editsFile, original);
}
await bake('without it');
const after = await hashes();
const left = diff(before, after);
console.log(left.length ? `NOT as before: ${left.join(', ')}` : 'every file as it was before');
console.log(execFileSync('git', ['status', '--short', 'public/edits', 'src/roads'], { cwd: ROOT, encoding: 'utf8' }) || 'git: public/edits and src/roads unchanged');
