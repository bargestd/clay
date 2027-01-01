// The mall's boards painted into public/textures/mall_boards.ktx2 (and _small) and src/mall/boards.json.   node tools/mall/boards.mjs [--png=<folder>] [--only-png] [--base=<server>]
// After any change to the shops' names, colours or fit-outs: the page says which boards the rooms hold (boards.page.ts paints them).
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import { launchGpuBrowser } from '../lib.mjs';
const own = path.resolve('pipeline/cache/mall/boards'), basisu = path.resolve('pipeline/cache/tools/basis_universal/bin/basisu'), png = process.argv.find((a) => a.startsWith('--png='))?.slice(6), run = promisify(execFile), b = await launchGpuBrowser(); fs.mkdirSync(own, { recursive: true });
try {
  const p = await b.newPage(); await p.route('**/__world**', (r) => r.abort()); await p.route('**/__fonts/**', (r) => r.fulfill({ path: path.resolve('pipeline/cache/fonts', decodeURIComponent(r.request().url().split('/').pop())) })); await p.route('**/__ads/**', (r) => r.fulfill({ path: path.resolve('pipeline/cache/mall/ads/out', path.basename(r.request().url())) })); await p.route('**/__films/**', (r) => r.fulfill({ path: path.resolve('pipeline/cache/mall/films', r.request().url().split('/').pop()) })); p.on('pageerror', (e) => console.log('ERR', e.message)); p.on('console', (m) => { if (m.type() === 'error') console.log(m.text().slice(0, 900)); });
  await p.goto(`${process.argv.find((a) => a.startsWith('--base='))?.slice(7) ?? 'http://localhost:5411'}/playground/mall.html?ui=0&hold=1&dpr=1&q=low`); await p.waitForFunction(() => window.__mall, null, { timeout: 60000 });
  const files = { '': 2048, _small: 1024 };
  for (const [n, side] of Object.entries(files)) {
    const { sheets, cells } = await p.evaluate(async (side) => (await import('/tools/mall/boards.page.ts')).paint(__mall.mall.fitout.boards.map((q) => q[7]), side), side);
    files[n] = sheets.map((s, i) => { const f = path.join(own, `sheet${n}${i}.png`), d = Buffer.from(s.slice(s.indexOf(',') + 1), 'base64'); fs.writeFileSync(f, d); if (png && !n) fs.copyFileSync(f, path.join(png, `boards${i}.png`)); return f; });
    if (!n) fs.writeFileSync('src/mall/boards.json', `${JSON.stringify(Object.fromEntries(Object.entries(cells).map(([k, v]) => [k, v.map((q) => +q.toFixed(6))])))}\n`);
  }
  if (!process.argv.includes('--only-png')) await Promise.all(Object.entries(files).map(([n, f]) => run(basisu, ['-ktx2', '-q', '230', '-comp_level', '2', '-srgb', '-mipmap', '-tex_type', '2darray', ...f.flatMap((q) => ['-file', q]), '-output_file', `public/textures/mall_boards${n}.ktx2`])));
  console.log(files[''].length, 'sheets', ['', '_small'].map((n) => `${(fs.statSync(`public/textures/mall_boards${n}.ktx2`).size / 1024).toFixed(0)} KB`).join(', '));
} finally { await b.close(); }
