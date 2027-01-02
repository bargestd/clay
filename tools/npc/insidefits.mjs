// Every vehicle's inside at a glance: a row a vehicle, the same few views of each, to see how a design fits its body (docs/research/car-interiors).
//   node tools/npc/insidefits.mjs --out=<file.jpg> [--cars=a,b] [--design=<id>: that one in all of them] [--views=eye,door,...] [--q=high] [--light] [--size=420x290] [--base=http://127.0.0.1:5421]
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { launchGpuBrowser } from '../lib.mjs';
const opt = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d, has = (k) => process.argv.includes(`--${k}`), out = opt('out'), [w, h] = opt('size', '420x290').split('x').map(Number);
if (!out) throw new Error('--out=<file.jpg>');
const all = Object.entries(JSON.parse(readFileSync('public/data/v1/npc/vehicles0d.json', 'utf8'))).filter(([, v]) => v?.panels).map(([n]) => n), cars = opt('cars', all.join()).split(','), dir = mkdtempSync(`${tmpdir()}/fits-`);
const views = opt('views', 'Driver\u2019s door open,Driver\u2019s eye,The front seats,From the back seat,The back seat,Up at the roof,Boot open,Side').split(','), browser = await launchGpuBrowser();
const over = setTimeout(() => { console.log('TIMED OUT'); process.exit(1); }, 1000 * Number(opt('limit', '110')));
const p = await browser.newPage({ viewport: { width: w, height: h } }); p.on('pageerror', (e) => console.log('page error:', e.message)); p.on('console', (m) => { if (m.type() === 'error') console.log('console:', m.text().slice(0, 300)); });
await p.goto(`${opt('base', 'http://127.0.0.1:5421')}/playground/interiors.html?ui=0&hold=1&dpr=1&q=${opt('q', 'high')}&car=${cars[0]}&design=${opt('design', '')}${has('light') ? '&light=1' : ''}`);
await p.waitForFunction(() => window.__in, null, { timeout: 60000 }); await p.evaluate(() => window.__in.ready); const got = [];
for (const [r, car] of cars.entries()) {
  const said = await p.evaluate(async (car) => { try { if (window.__in.state.car !== car) await window.__in.set({ car }); for (let i = 0; i < 4; i++) { window.__in.draw(2); await new Promise((r) => setTimeout(r, 30)); } const t = window.__in.car.made; return t ? `${t.tally.reduce((s, x) => s + x[1], 0)} triangles, ${Math.round(t.ms)} ms` : 'no inside'; } catch (e) { return `FAILED ${e?.message ?? e}`; } }, car);
  console.log(car, said); if (said.startsWith('FAILED')) continue;
  for (const [c, v] of views.entries()) {
    const n = await p.evaluate(async (v) => { const n = Object.keys(window.__in.views()).find((k) => k === v) ?? Object.keys(window.__in.views()).find((k) => k.startsWith(v)); if (!n) return ''; window.__in.view(n); window.__in.draw(4); await new Promise((r) => setTimeout(r, 20)); window.__in.draw(4); return n; }, v);
    if (!n) continue; const f = `${dir}/${String(r).padStart(2, '0')}-${c}.jpg`; await p.screenshot({ path: f, type: 'jpeg', quality: 88 }); got.push(`${r},${c},${f},${c ? n : car}`);
  }
}
clearTimeout(over); await browser.close();
execFileSync('pipeline/.venv/bin/python', ['-c', `
import sys
from PIL import Image, ImageDraw
w, h, rows, cols, out, *fs = sys.argv[1:]; w, h = int(w), int(h); o = Image.new('RGB', (w * int(cols), h * int(rows)))
for f in fs:
    r, c, p, n = f.split(',', 3); im = Image.open(p); ImageDraw.Draw(im).text((6, 4), n, fill=(255, 235, 0)); o.paste(im, (int(c) * w, int(r) * h))
o.save(out, quality=86); print(out, o.size)
`, String(w), String(h), String(cars.length), String(views.length), out, ...got], { stdio: 'inherit' });
