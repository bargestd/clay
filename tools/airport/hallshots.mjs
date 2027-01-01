// The airport's playground from its views, on one sheet: as planeshots.mjs, of playground/airport.html.   node tools/airport/hallshots.mjs <out folder> [--views="a|b"|none] [--q=high] [--hour=11] [--place=hall|arrivals|airside] [--name=sheet] [--cost]
//   [--stand="name:x,y,faces,pitch,up,fov;..."]   (faces: 0 to the kerb, 180 to passport control)
import { mkdirSync, writeFileSync } from 'node:fs';
import { launchGpuBrowser } from '../lib.mjs';
const arg = (k) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3), has = (k) => process.argv.includes(`--${k}`), out = process.argv[2]; mkdirSync(out, { recursive: true });
const b = await launchGpuBrowser();
try {
  const p = await b.newPage({ viewport: { width: 1600, height: 900 } }); p.on('pageerror', (e) => console.log('ERR', e.message)); p.on('console', (m) => { if (['error', 'warning'].includes(m.type())) console.log(m.text().slice(0, 900)); });
  await p.route('**/__world', (r) => r.abort());
  await p.goto(`${arg('base') ?? 'http://localhost:5431'}/playground/airport.html?ui=0&hold=1&dpr=1&q=${arg('q') ?? 'high'}&hour=${arg('hour') ?? 11}&place=${arg('place') ?? 'hall'}${arg('extra') ? '&' + arg('extra') : ''}`);
  await Promise.race([p.waitForFunction(() => window.__airport, null, { timeout: 40000 }), new Promise((_, no) => { p.on('pageerror', no); })]);
  await p.evaluate(() => { __airport.draw(20); }); await p.waitForTimeout(500); const done = [];
  const shoot = async (n) => { await p.evaluate(() => { __airport.draw(24); }); const f = `${out}/${n.replace(/\W+/g, '-').toLowerCase()}.jpg`; await p.screenshot({ path: f, type: 'jpeg', quality: 92 }); done.push([n, f]); if (has('cost')) console.log(n, JSON.stringify(await p.evaluate(() => __airport.cost())), JSON.stringify(await p.evaluate(() => { const i = __airport.info(); return [i.calls, i.drawn, i.seats]; }))); };
  const all = await p.evaluate(() => __airport.views); for (const v of arg('views') === 'none' ? [] : arg('views')?.split('|') ?? all) { await p.evaluate((v) => { __airport.view(v); }, v); await shoot(v); }
  for (const s of (arg('stand') ?? '').split(';').filter(Boolean)) { const [n, r] = s.split(':'); await p.evaluate((v) => { __airport.stand(...v); }, r.split(',').map(Number)); await shoot(n); }
  console.log(JSON.stringify(await p.evaluate(() => __airport.info()))); if (has('time')) { const v = {}; for (const n of arg('time-views')?.split('|') ?? ['In from the kerb', 'The hall from above', 'At a desk']) { await p.evaluate((n) => __airport.view(n), n); const still = await p.evaluate(() => __airport.cost(60)), moving = await p.evaluate(() => { const s = __airport.state; const t = []; for (let i = 0; i < 40; i++) { s.yaw += 0.02; t.push(__airport.cost(1)); } return t.sort((a, b) => a - b)[20]; }); v[n] = `${still.toFixed(1)} still, ${moving.toFixed(1)} turning`; } console.log(arg('q'), JSON.stringify(v)); }
  // the sheet, three across
  const { chromium } = await import('playwright'); void chromium; const rows = done.map(([n, f]) => `<figure><img src="data:image/jpeg;base64,${(await0(f))}"><figcaption>${n}</figcaption></figure>`).join('');
  const s = await b.newPage({ viewport: { width: 2100, height: 100 } }); await s.setContent(`<style>body{margin:0;background:#111;display:grid;grid-template-columns:repeat(3,700px)}figure{margin:0;position:relative}img{width:700px;display:block}figcaption{position:absolute;left:6px;top:4px;font:14px Arial;color:#fff;background:#0008;padding:2px 6px}</style>${rows}`);
  writeFileSync(`${out}/${arg('name') ?? 'sheet'}.jpg`, await s.screenshot({ fullPage: true, type: 'jpeg', quality: 88 }));
} finally { await b.close(); }
import { readFileSync } from 'node:fs';
function await0(f) { return readFileSync(f).toString('base64'); }
