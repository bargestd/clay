// What painted ground costs the frame, uncapped, in play (the editor closed), at fixed poses: the terrain shader with
// its paint path compiled in (PAINT 1, the ground painted over a wide stretch of the view) against without (PAINT 0),
// interleaved; switching recompiles the terrain, so each measure starts after a settle.
//   node tools/editor/paintprof.mjs [--base=http://127.0.0.1:5186/] [--q=high] [--rounds=3] [--poses=street,bench,air]
import { launchGpuBrowser } from '../lib.mjs';

const args = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => { const [k, v] = a.slice(2).split('='); return [k, v ?? '1']; }));
const base = args.base ?? 'http://127.0.0.1:5186/';
const preset = args.q ?? 'high';
const rounds = Number(args.rounds ?? 3);
const ALL = { street: [1820, -5470, 25, 30, -8], bench: [1452, -7145, 150, 0, -18], air: [2500, -2000, 600, 25, -25] };
const POSES = Object.fromEntries(Object.entries(ALL).filter(([k]) => !args.poses || args.poses.split(',').includes(k)));

const browser = await launchGpuBrowser({ uncapped: true });
const measure = (page) => page.evaluate(async () => {
  await new Promise((r) => setTimeout(r, 1500));
  const dt = [];
  let last = performance.now();
  await new Promise((res) => { let n = 0; const f = () => { const now = performance.now(); dt.push(now - last); last = now; if (++n < 240) requestAnimationFrame(f); else res(); }; requestAnimationFrame(f); });
  dt.sort((a, b) => a - b);
  return dt[dt.length >> 1];
});
const med = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];
try {
  for (const [name, p] of Object.entries(POSES)) {
    const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
    page.on('pageerror', (e) => console.log('  page error:', e.message));
    await page.goto(`${base}?q=${preset}`);
    await page.waitForFunction(() => window.__accra?.editor, null, { timeout: 180000, polling: 250 });
    await page.evaluate(async (q) => { window.__accra.look(...q); await new Promise((r) => setTimeout(r, 2500)); await window.__accra.idle(60000); }, p);
    // the ground painted (grass, full strength) over the blocks round the view's middle: every pixel there takes the path
    const painted = await page.evaluate(async () => {
      const h = window.__accra.editor.host, gp = await h.groundPaint();
      if (!gp) return 0;
      const c = h.canvas.getBoundingClientRect(), q = h.pick(c.left + c.width / 2, c.top + c.height * 0.6);
      const f = h.frame, ci = Math.floor((q.x - f.detail[0]) / f.chunk), cj = Math.floor((-q.z - f.detail[1]) / f.chunk), n = f.chunk / 10;
      let k = 0;
      for (let a = ci - 2; a <= ci + 2; a++) for (let b = cj - 2; b <= cj + 2; b++) {
        const t = new Uint8Array(n * n * 2);
        for (let i = 0; i < n * n; i++) { t[i * 2] = 2; t[i * 2 + 1] = 255; }
        gp.set(`${a},${b}`, t);
        k++;
      }
      return k;
    });
    const set = (on) => page.evaluate((v) => window.__accra.editor.host.terrainR().setPaint(v), on);
    const on = [], off = [];
    for (let r = 0; r < rounds; r++) {
      await set(true);
      on.push(await measure(page));
      await set(false);
      off.push(await measure(page));
    }
    const s = await page.evaluate(() => window.__accra.stats());
    await page.close();
    console.log(name.padEnd(6), `${painted} blocks painted | PAINT 1 ${med(on).toFixed(2)} ms (${on.map((v) => v.toFixed(2)).join('/')}) | PAINT 0 ${med(off).toFixed(2)} ms (${off.map((v) => v.toFixed(2)).join('/')}) | ${s.calls} draws, GPU ${s.gpuMemMB.toFixed(0)} MB, ground ${JSON.stringify(s.memory?.ground ?? null)}`);
  }
} finally {
  await browser.close();
}
