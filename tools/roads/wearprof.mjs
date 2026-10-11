// Road wear cost at fixed poses: median uncapped frame interval (no vsync) over 240 frames, a page per wear level
// (0 off, 1 High, 2 Ultra), one page at a time (pages side by side share the GPU and measure each other).
//   node tools/roads/wearprof.mjs --poses=ring-eye,ring-kerb,legon-down,ring-air [--q=ultra] [--size=1920x1080]
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ROOT, launchGpuBrowser, waitForApp } from '../lib.mjs';

const argv = process.argv.slice(2);
const opt = (k, d) => argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const base = opt('base', 'http://127.0.0.1:5177/');
const poses = JSON.parse(await readFile(join(ROOT, opt('posefile', 'tools/roads/wearposes.json')), 'utf8'));
const want = opt('poses', 'ring-eye,ring-kerb,legon-down,ring-air').split(',');
const [W, H] = opt('size', '1920x1080').split('x').map(Number);
const levels = opt('levels', '0,1,2').split(',').map(Number);
const ROUNDS = Number(opt('rounds', 3));

async function measure(page) {
  return page.evaluate(async () => {
    await new Promise((r) => setTimeout(r, 400));
    const dt = [];
    let last = performance.now();
    await new Promise((res) => {
      let n = 0;
      const f = () => { const now = performance.now(); dt.push(now - last); last = now; if (++n < 240) requestAnimationFrame(f); else res(); };
      requestAnimationFrame(f);
    });
    dt.sort((a, b) => a - b);
    const s = window.__accra.stats();
    return { p50: dt[120], p90: dt[216], calls: s.calls, tris: s.tris };
  });
}

const browser = await launchGpuBrowser({ uncapped: true });
const rows = {};
try {
  // one page at a time: three Ultra pages rendering side by side share the GPU and measure each other
  for (const wear of levels) {
    const page = await browser.newPage({ viewport: { width: W, height: H } });
    page.on('pageerror', (e) => console.log('  page error:', e.message));
    await page.goto(`${base}?harness=1&q=${opt('q', 'ultra')}&wear=${wear}`);
    await waitForApp(page);
    for (const id of want) {
      const p = poses.find((x) => x.id === id);
      const h = (p.heading * Math.PI) / 180;
      await page.evaluate(([x, y, a, hd, pt]) => window.__accra.look(x, y, a, hd, pt), [p.x - Math.sin(h) * (p.back ?? 0), p.y - Math.cos(h) * (p.back ?? 0), p.agl, p.heading, p.pitch]);
      await page.evaluate(() => window.__accra.idle(90000));
      await page.waitForTimeout(1500);
      rows[id] ??= {};
      for (let k = 0; k < ROUNDS; k++) (rows[id][wear] ??= []).push(await measure(page));
    }
    await page.close();
  }
} finally {
  await browser.close();
}
const med = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];
for (const [id, byWear] of Object.entries(rows)) {
  console.log(`\n${id}`);
  for (const [wear, rs] of Object.entries(byWear)) {
    console.log(`  wear=${wear}  p50 ${med(rs.map((r) => r.p50)).toFixed(2).padStart(6)} ms  (rounds ${rs.map((r) => r.p50.toFixed(1)).join(' ')})  p90 ${med(rs.map((r) => r.p90)).toFixed(2).padStart(6)} ms  `
      + `${String(rs[0].calls).padStart(5)} draws  ${(rs[0].tris / 1e6).toFixed(2)} M tris`);
  }
}
