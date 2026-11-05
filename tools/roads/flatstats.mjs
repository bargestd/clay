// How far the ground laid flat under the roads moves (src/gen/terrainSampler.ts levelChunk, RoadBed): at each pose,
// once the road chunks around it are in, over every tile the page holds: the corners moved, the share of all their
// corners that is, and the distribution of what was added (cm).
//   node tools/roads/flatstats.mjs [--base=http://127.0.0.1:5233/] [--q=high] [--poses=street,hills]
import { chromium } from 'playwright';
import { launchGpuBrowser } from '../lib.mjs';

const args = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => {
  const [k, ...v] = a.slice(2).split('=');
  return [k, v.length ? v.join('=') : '1'];
}));
const POSES = {
  street: [1089.5, -4326.9, 1.7, 77, -3],
  kerb: [2123.3, -6134.7, 1.8, 22, -4],
  hills: [-2930, 3833, 20, 320, -20],
  tabora: [-4728.5, 472.3, 1.7, 3, -4],
  makola: [1452, -6845, 12, 200, -22],
};
if (args.poses) for (const k of Object.keys(POSES)) if (!args.poses.split(',').includes(k)) delete POSES[k];
const base = args.base ?? 'http://127.0.0.1:5233/';
const browser = await launchGpuBrowser().catch(() => chromium.launch({ headless: true, channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] }));
try {
  const page = await browser.newPage({ viewport: { width: 800, height: 450 } });
  page.on('pageerror', (e) => console.error('  page error:', e.message));
  await page.goto(`${base}?harness=1&q=${args.q ?? 'high'}`);
  await page.waitForFunction(() => window.__accra !== undefined, null, { timeout: 180000, polling: 250 });
  await page.evaluate(() => window.__accra.ready);
  await page.waitForFunction(() => window.__accra.life?.o?.bed, null, { timeout: 120000, polling: 250 });
  for (const [id, p] of Object.entries(POSES)) {
    await page.evaluate((q) => window.__accra.look(...q), p);
    await page.evaluate(() => window.__accra.idle(120000));
    await page.waitForTimeout(1500);
    const r = await page.evaluate(() => {
      const bed = window.__accra.life.o.bed, dv = [];
      let tiles = 0, corners = 0;
      bed.forEach((ci, cj, t) => { tiles++; corners += t.length; for (const v of t) if (v !== 0) dv.push(v); });
      dv.sort((a, b) => a - b);
      const q = (f) => (dv.length ? +(dv[Math.min(dv.length - 1, Math.floor(f * dv.length))] * 100).toFixed(1) : 0);
      return { tiles, moved: dv.length, share: corners ? +(dv.length / corners).toFixed(3) : 0, cm: { min: q(0), p1: q(0.01), p50: q(0.5), p99: q(0.99), max: q(0.99999) } };
    });
    console.log(`${id.padEnd(7)} ${r.tiles} tiles, ${r.moved} corners moved (${(r.share * 100).toFixed(1)}% of theirs), cm ${JSON.stringify(r.cm)}`);
  }
} finally {
  await browser.close();
}
