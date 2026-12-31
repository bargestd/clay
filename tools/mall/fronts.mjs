// The pictures in the shops' windows (what a shop shows from Quality.mallPanes on), taken from the playground into public/textures/mall_fronts.ktx2, and how deep what they show stands into public/data/v1/mall/fronts.bin.   node tools/mall/fronts.mjs [--png=<file>]
// After bake.mjs (they show its light), and after any change to the fit-outs or the plan. The game reads the file; the playground paints its own at load.
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import { launchGpuBrowser } from '../lib.mjs';
const own = path.resolve('pipeline/cache/mall/fronts'), basisu = path.resolve('pipeline/cache/tools/basis_universal/bin/basisu'), png = process.argv.find((a) => a.startsWith('--png='))?.slice(6), b = await launchGpuBrowser(), t0 = Date.now(); fs.mkdirSync(own, { recursive: true });
try {
  const p = await b.newPage({ viewport: { width: 640, height: 360 } }); await p.route('**/__world**', (r) => r.abort()); p.on('pageerror', (e) => console.log('ERR', e.message));
  await p.goto('http://localhost:5411/playground/mall.html?ui=0&hold=1&dpr=1&q=high'); await p.waitForFunction(() => window.__mall, null, { timeout: 60000 });
  // (kept as shine.ts keeps its pictures: the root of c / (c + 8); the first row is v = 0, as the file is read)
  const s = await p.evaluate(async () => {
    const T = await import('/tools/mall/fronts.page.ts'); const f = __mall.fronts(); return { png: await T.sheet(__mall.renderer, f.sheet), deep: T.deep(__mall.renderer, f.depths) };
  });
  { const { w, h, b } = s.deep, o = Buffer.alloc(8 + w * h); o.writeUInt32LE(w, 0); o.writeUInt32LE(h, 4); Buffer.from(b, 'base64').copy(o, 8); fs.writeFileSync('public/data/v1/mall/fronts.bin', o); console.log(`fronts.bin ${w} x ${h}`); }
  const f = path.join(own, 'fronts.png'); fs.writeFileSync(f, Buffer.from(s.png.slice(s.png.indexOf(',') + 1), 'base64')); if (png) fs.copyFileSync(f, png);
  await promisify(execFile)(basisu, ['-ktx2', '-q', '245', '-comp_level', '2', '-linear', '-mipmap', '-file', f, '-output_file', 'public/textures/mall_fronts.ktx2']);
  console.log(`mall_fronts.ktx2 ${(fs.statSync('public/textures/mall_fronts.ktx2').size / 1024).toFixed(0)} KB, ${((Date.now() - t0) / 1000).toFixed(1)} s`);
} finally { await b.close(); }
