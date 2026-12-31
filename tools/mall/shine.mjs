// What the mall's glass and floor show, taken from the playground into public/data/v1/mall/shine.bin.   node tools/mall/shine.mjs [--side=128]
// After bake.mjs (it shows the light), and after any change to the fronts, the fit-outs or the plan.
import fs from 'node:fs';
import { launchGpuBrowser } from '../lib.mjs';
const side = Number(process.argv.find((a) => a.startsWith('--side='))?.slice(7) ?? 128), b = await launchGpuBrowser(), t0 = Date.now();
try {
  const p = await b.newPage({ viewport: { width: 640, height: 360 } }); await p.route('**/__world**', (r) => r.abort()); p.on('pageerror', (e) => console.log('ERR', e.message)); p.on('console', (m) => { if (m.type() === 'error') console.log(m.text().slice(0, 900)); });
  await p.goto('http://localhost:5411/playground/mall.html?ui=0&hold=1&dpr=1&q=high'); await p.waitForFunction(() => window.__mall, null, { timeout: 60000 });
  const s = await p.evaluate(async (side) => { const a = __mall.takeShine(side); return await new Promise((r) => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsDataURL(new Blob([a])); }); }, side);
  const d = Buffer.from(s.slice(s.indexOf(',') + 1), 'base64'); fs.writeFileSync('public/data/v1/mall/shine.bin', d); console.log(d.readUInt32LE(0), 'places', side, 'px', (d.length / 1e6).toFixed(1), 'MB', ((Date.now() - t0) / 1000).toFixed(1), 's');
} finally { await b.close(); }
