// The plane's playground from its views, on one sheet.   node tools/airport/planeshots.mjs <out folder> [--views="The nose|The stairs"] [--q=high] [--hour=9.5] [--airline=jollof] [--shut] [--name=sheet] [--cost]
//   [--look="name:x,up,aft>x,up,aft,fov;..."]  [--stand="name:x,aft,faces,pitch,up,fov;..."]   (faces: 0 aft, 180 to the nose)
import { mkdirSync, writeFileSync } from 'node:fs';
import { launchGpuBrowser } from '../lib.mjs';
const arg = (k) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3), has = (k) => process.argv.includes(`--${k}`), out = process.argv[2]; mkdirSync(out, { recursive: true });
const b = await launchGpuBrowser();
try {
  const p = await b.newPage({ viewport: { width: 1600, height: 900 } }); p.on('pageerror', (e) => console.log('ERR', e.message)); p.on('console', (m) => { if (['error', 'warning'].includes(m.type())) console.log(m.text().slice(0, 900)); });
  await p.route('**/__world', (r) => r.abort());
  await p.goto(`${arg('base') ?? 'http://localhost:5431'}/playground/plane.html?ui=0&hold=1&dpr=1&q=${arg('q') ?? 'high'}&airline=${arg('airline') ?? 'harmattan'}&hour=${arg('hour') ?? 9.5}&big=${arg('big') ?? 'trotro'}${arg('extra') ? '&' + arg('extra') : ''}`);
  await p.waitForFunction(() => window.__plane, null, { timeout: 60000 }); await p.evaluate(() => __plane.ready); if (has('shut')) await p.evaluate(() => { __plane.door(false); });
  await p.evaluate(() => { __plane.draw(20); }); await p.waitForTimeout(500); const done = [];
  const shoot = async (n) => { await p.evaluate(() => { __plane.draw(24); }); const f = `${out}/${n.replace(/\W+/g, '-').toLowerCase()}.jpg`; await p.screenshot({ path: f, type: 'jpeg', quality: 92 }); done.push([n, f]); if (has('cost')) console.log(n, JSON.stringify(await p.evaluate(() => __plane.cost())), JSON.stringify(await p.evaluate(() => { const i = __plane.info(); return [i.calls, i.drawn, i.seats]; }))); };
  const all = await p.evaluate(() => __plane.views); for (const v of arg('views') === 'none' ? [] : arg('views')?.split('|') ?? all) { await p.evaluate((v) => { __plane.view(v); }, v); await shoot(v); }
  for (const s of (arg('look') ?? '').split(';').filter(Boolean)) { const [n, r] = s.split(':'), [f, t] = r.split('>').map((v) => v.split(',').map(Number)); await p.evaluate(([f, t]) => { __plane.look(f, t.slice(0, 3), t[3] ?? 45); }, [f, t]); await shoot(n); }
  for (const s of (arg('stand') ?? '').split(';').filter(Boolean)) { const [n, r] = s.split(':'); await p.evaluate((v) => { __plane.stand(...v); }, r.split(',').map(Number)); await shoot(n); }
  console.log(JSON.stringify(await p.evaluate(() => __plane.info())));
  // the sheet, three across
  const { chromium } = await import('playwright'); void chromium; const rows = done.map(([n, f]) => `<figure><img src="data:image/jpeg;base64,${(await0(f))}"><figcaption>${n}</figcaption></figure>`).join('');
  const s = await b.newPage({ viewport: { width: 2100, height: 100 } }); await s.setContent(`<style>body{margin:0;background:#111;display:grid;grid-template-columns:repeat(3,700px)}figure{margin:0;position:relative}img{width:700px;display:block}figcaption{position:absolute;left:6px;top:4px;font:14px Arial;color:#fff;background:#0008;padding:2px 6px}</style>${rows}`);
  writeFileSync(`${out}/${arg('name') ?? 'sheet'}.jpg`, await s.screenshot({ fullPage: true, type: 'jpeg', quality: 88 }));
} finally { await b.close(); }
import { readFileSync } from 'node:fs';
function await0(f) { return readFileSync(f).toString('base64'); }
