// Pictures of the hero's house on its page (:5423). node tools/home/shots.mjs <out dir> [--q=high] [--only=The hall,...] [--night] [--sheet] [--w=1280 --h=800]
import fs from 'node:fs'; import path from 'node:path';
import { launchGpuBrowser } from '../lib.mjs';
const out = process.argv[2], arg = (n, d) => process.argv.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3) ?? d, night = process.argv.includes('--night'); fs.mkdirSync(out, { recursive: true });
const b = await launchGpuBrowser(), p = await b.newPage({ viewport: { width: +arg('w', 1280), height: +arg('h', 800) } }), errs = new Set();
p.on('pageerror', (e) => errs.add(e.message)); p.on('console', (m) => { if (m.type() === 'error' || /hero house/.test(m.text())) errs.add(m.text().slice(0, 900)); });
await p.goto(`http://127.0.0.1:5423/playground/house.html?q=${arg('q', 'high')}&ui=0&hold=1&dpr=1${night ? '&night=1' : ''}${arg('more', '')}`);
await p.waitForFunction(() => window.__house, null, { timeout: 60000 }); await p.evaluate(() => __house.ready); await p.waitForFunction(() => __house.planted, null, { timeout: 30000 }).catch(() => console.log('no plants'));
const only = arg('only', ''), names = (await p.evaluate(() => Object.keys(__house.VIEWS))).filter((n) => !only || only.split(',').includes(n));
for (const n of names) { await p.evaluate(async (n) => { __house.view(n); for (let i = 0; i < 6; i++) { __house.draw(12, 0.05); await new Promise((d) => setTimeout(d, 15)); } }, n); await p.screenshot({ path: path.join(out, `${n.replace(/[^\w]+/g, '-').toLowerCase()}${night ? '-night' : ''}.jpg`), type: 'jpeg', quality: 88 }); }
console.log(JSON.stringify(await p.evaluate(() => __house.info))); for (const e of errs) console.log('!', e); await b.close();
