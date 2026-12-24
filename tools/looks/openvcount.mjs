// How many vertices the M5 building chunks hold round a place (prices a per-vertex attribute): sums the chunk_* meshes'
// vertex counts and their attribute bytes on the page.
//   node tools/looks/openvcount.mjs [--base=http://127.0.0.1:5331/] [--q=ultra] [--at=7315,2984]
import { launchGpuBrowser, waitForApp } from '../lib.mjs';
const argv = process.argv.slice(2);
const opt = (k, d) => argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const base = opt('base', 'http://127.0.0.1:5331/');
const [AX, AY] = opt('at', '7315,2984').split(',').map(Number);
const browser = await launchGpuBrowser();
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => console.error('  page error:', e.message));
  await page.goto(`${base}?harness=1&q=${opt('q', 'ultra')}&qset=sounds:0,engineVoices:0,sfxVoices:0`);
  await waitForApp(page);
  await page.evaluate(async () => {
    const url = performance.getEntriesByType('resource').map((e) => e.name).find((n) => /\/deps\/three\.js/.test(n));
    const T = await import(url);
    await Promise.race([new Promise((res) => { const P = T.Object3D.prototype, o = P.updateMatrixWorld; P.updateMatrixWorld = function (f) { if (this.isScene && this.children.length > 20) { window.__sc = this; P.updateMatrixWorld = o; res(); } return o.call(this, f); }; }), new Promise((r) => setTimeout(r, 20000))]);
  });
  await page.evaluate(([x, y]) => window.__accra.look(x, y, 60, 0, -30), [AX, AY]);
  await page.evaluate(() => window.__accra.idle(90000));
  await page.waitForTimeout(3000);
  const r = await page.evaluate(() => {
    let verts = 0, wallVerts = 0, bytes = 0, chunks = 0, buildings = 0;
    window.__sc.traverse((o) => {
      if (!o.isMesh || !/^chunk_/.test(o.name)) return;
      chunks++;
      const g = o.geometry, n = g.attributes.position.count;
      verts += n;
      for (const a of Object.values(g.attributes)) bytes += a.array.byteLength;
      const w = g.attributes.aWall;
      if (w) for (let i = 0; i < n; i++) if (w.array[i * 4] > 0 && w.array[i * 4 + 1] <= 2) wallVerts++;
    });
    return { chunks, verts, wallVerts, bytes };
  });
  console.log(JSON.stringify(r));
} finally { await browser.close(); }
