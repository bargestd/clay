// What the picture maker is given for the shops' posters: their signs and photographs of their goods, into pipeline/cache/mall/ads/in.   node tools/mall/ads.mjs
// The briefs are tools/mall/ads.json; the pictures made from them (Nano Banana Pro) lie in pipeline/cache/mall/ads/out/<board>.webp, where boards.mjs takes them.
import fs from 'node:fs';
import path from 'node:path';
import { launchGpuBrowser } from '../lib.mjs';
const to = path.resolve('pipeline/cache/mall/ads/in'), b = await launchGpuBrowser(); fs.mkdirSync(to, { recursive: true });
try {
  const p = await b.newPage(); await p.route('**/__world**', (r) => r.abort()); await p.route('**/__fonts/**', (r) => r.fulfill({ path: path.resolve('pipeline/cache/fonts', decodeURIComponent(r.request().url().split('/').pop())) })); p.on('pageerror', (e) => console.log('ERR', e.message));
  await p.goto('http://localhost:5411/playground/mall.html?ui=0&hold=1&dpr=1&q=low'); await p.waitForFunction(() => window.__mall, null, { timeout: 60000 });
  const signs = [...new Set(Object.keys(JSON.parse(fs.readFileSync('src/mall/boards.json'))).map(Number).filter((k) => k >= 400 && k < 600).map((k) => k % 100))], got = await p.evaluate(async (signs) => (await import('/tools/mall/ads.page.ts')).inputs(signs), signs);
  for (const [n, d] of got) fs.writeFileSync(path.join(to, `${n}.jpg`), Buffer.from(d.slice(d.indexOf(',') + 1), 'base64')); console.log(got.length, 'pictures in', to);
} finally { await b.close(); }
