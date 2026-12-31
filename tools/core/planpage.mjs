// The frame's plan (src/core/frame/plan.ts) in the game: at a street by day, in rain, after it, at night in rain, and under the full-screen map, what ran and what rested, and the picture with its parts
// resting held against the picture with every part made to run (frozen: src/core/freeze.ts, so nothing moves between the two).
//   node tools/core/planpage.mjs [--q=high] [--at=street] [--shots=DIR] [--base=URL]
import { mkdirSync, writeFileSync } from 'node:fs';
import { launchGpuBrowser, waitForApp } from '../lib.mjs';
import { CITY } from '../perf/waste.mjs';
const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d, q = arg('q', 'high'), dir = arg('shots', ''), b = await launchGpuBrowser({ uncapped: true }); let bad = 0;
if (dir) mkdirSync(dir, { recursive: true });
try {
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } }); await p.route('**/__world**', (r) => (r.request().method() === 'GET' ? r.continue() : r.abort())); p.on('pageerror', (e) => { bad++; console.log('page error', e.message.slice(0, 200)); });
  await p.goto(`${arg('base', 'http://127.0.0.1:5271/')}?harness=1&q=${q}&qset=sounds:0,engineVoices:0,sfxVoices:0,traffic:0,people:0,birds:0`); await waitForApp(p);
  await p.evaluate((c) => window.__accra.look(...c), CITY[arg('at', 'street')]); await p.evaluate(() => window.__accra.idle(15000));
  for (const [name, night, rain, wait] of [['day, dry', false, 0, 500], ['day, rain', false, 1, 6000], ['rain gone, wet', false, 0, 3000], ['night, rain', true, 1, 5000]]) {
    const r = await p.evaluate(async ([night, rain, wait]) => {
      const V = window.__accra, { plan, Part } = await import('/src/core/frame/plan.ts'), F = await import('/src/core/freeze.ts'), frame = () => new Promise((f) => requestAnimationFrame(() => f()));
      V.setNight?.(night); if (V.weather && (rain || V.rained_)) { V.weather().set({ rain, lightning: false }); V.rained_ = true; } await new Promise((f) => setTimeout(f, wait));
      plan.stats(); for (let i = 0; i < 120; i++) await frame(); const st = plan.stats();
      F.setFrozen(true); for (let i = 0; i < 12; i++) await frame();
      const R = V.lighting?.o.renderer ?? V.mall().h.renderer, c = new OffscreenCanvas(1280, 720).getContext('2d', { willReadFrequently: true });
      const pic = async () => { await frame(); c.drawImage(R.domElement, 0, 0, 1280, 720); return c.getImageData(0, 0, 1280, 720).data; }, off = (a, b) => { let n = 0; for (let i = 0; i < a.length; i += 4) if (Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2])) > 10) n++; return n; };
      const a = await pic(); for (let i = 0; i < 6; i++) await frame(); const a2 = await pic(), was = Part.prototype.due; Part.prototype.due = function (v) { was.call(this, v); return (this.mask & this.plan.now) === this.mask; };
      for (let i = 0; i < 6; i++) await frame(); const all = await pic(), far = off(a2, all); Part.prototype.due = was; F.setFrozen(false);
      const u = await (async () => { const o = new OffscreenCanvas(1280, 720); o.getContext('2d').putImageData(new ImageData(a, 1280, 720), 0, 0); const bl = await o.convertToBlob({ type: 'image/jpeg', quality: 0.9 }); let s = ''; for (const x of new Uint8Array(await bl.arrayBuffer())) s += String.fromCharCode(x); return btoa(s); })();
      return { st, still: off(a, a2), differ: far, u };
    }, [night, rain, wait]);
    if (r.differ > r.still * 1.5 + 40) bad++; console.log(`${r.differ > r.still * 1.5 + 40 ? 'FAIL' : 'ok'} ${q} ${name}: ${r.differ} pixels differ with every part made to run (${r.still} by themselves)`);
    console.log('   ' + r.st.map((s) => `${s.name} ${s.of ? `${Math.round((100 * s.ran) / s.of)} %` : 'not asked'}${s.waits ? ` (waits for ${s.waits})` : ''}`).join(', '));
    if (dir) writeFileSync(`${dir}/${q}-${name.replace(/\W+/g, '_')}.jpg`, Buffer.from(r.u, 'base64'));
  }
} finally { await b.close(); }
console.log(bad ? `FAIL: ${bad}` : 'ok'); process.exit(bad ? 1 : 0);
