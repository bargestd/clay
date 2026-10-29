// What the game's trees cost the vegetation's shaders (src/render/vegetation.ts: trees struck sway, trees knocked down
// are left out, VERT_PARS), against the game's dev server, uncapped: one page, at a pose among trees, rounds in turn of
// nothing struck or down (the shaders' loops do not start) and the worst case (32 trees down inside the view's box, so
// every plant there runs the list, and four struck trees kept swaying, so every plant runs that loop too). Median,
// p99 and longest uncapped frame interval over 240 frames a round.
//   node tools/vegfxprof.mjs [--url=http://localhost:5199/] [--rounds=4] [--pose=x,y,agl,heading,pitch]
import { launchGpuBrowser, waitForApp } from './lib.mjs';

const args = process.argv.slice(2);
const opt = (k, d) => args.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const url = opt('url', 'http://localhost:5199/');
const rounds = Number(opt('rounds', '4'));
const [px, py, agl, heading, pitch] = opt('pose', '-1256,-6110,6,180,-6').split(',').map(Number);

const FRAMES = `async () => {
  const dt = [];
  let last = performance.now();
  await new Promise((res) => { let n = 0; const f = () => { const now = performance.now(); dt.push(now - last); last = now; if (++n < 240) requestAnimationFrame(f); else res(); }; requestAnimationFrame(f); });
  dt.shift();
  dt.sort((a, b) => a - b);
  return { p50: dt[dt.length >> 1], p99: dt[Math.floor(dt.length * 0.99)], max: dt[dt.length - 1] };
}`;

const browser = await launchGpuBrowser({ uncapped: true });
try {
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  page.on('pageerror', (e) => console.log('  page error:', e.message));
  await page.goto(`${url}?harness=1&q=high`);
  await waitForApp(page);
  await page.waitForFunction(() => window.__accra.veg?.ready, null, { timeout: 120000, polling: 500 });
  await page.evaluate(([x, y, a, h, p]) => window.__accra.look(x, y, a, h, p), [px, py, agl, heading, pitch]);
  await page.evaluate(() => window.__accra.idle(90000));
  await page.waitForTimeout(3000);
  const res = { off: [], worst: [] };
  for (let r = 0; r < rounds; r++) {
    for (const v of ['off', 'worst']) {
      await page.evaluate(([v, x, y]) => {
        const veg = window.__accra.veg, c = veg.common;
        clearInterval(window.__vegfx);
        if (v === 'off') { c.uVegHits.value = 0; c.uVegGoneN.value = 0; return; }
        // 32 down, spread in a square round the pose (a few may be trees: they vanish; the rest only cost the test)
        for (let i = 0; i < 32; i++) veg.gone(x - 40 + (i % 8) * 10, -(y + 20 - Math.floor(i / 8) * 10));
        const hit = () => { for (let i = 0; i < 4; i++) veg.shake(x - 30 + i * 20, -(y - 30), 1, 0, 1); };
        hit();
        window.__vegfx = setInterval(hit, 1000);
      }, [v, px, py]);
      await page.waitForTimeout(500);
      const f = await page.evaluate(`(${FRAMES})()`);
      res[v].push(f);
      console.log(`round ${r} ${v.padEnd(5)}: p50 ${f.p50.toFixed(2)} p99 ${f.p99.toFixed(2)} max ${f.max.toFixed(2)} ms`);
    }
  }
  const med = (a, k) => { const s = a.map((x) => x[k]).sort((p, q) => p - q); return s[s.length >> 1]; };
  console.log(`median: p50 off ${med(res.off, 'p50').toFixed(2)} -> worst ${med(res.worst, 'p50').toFixed(2)} ms; p99 off ${med(res.off, 'p99').toFixed(2)} -> worst ${med(res.worst, 'p99').toFixed(2)} ms`);
} finally {
  await browser.close();
}
