// What the grass blades cost the frame, uncapped, at a fixed pose: one page a variant (Quality overrides, e.g. the
// close boost), the blades shown and hidden in turn within it (GrassBlades.setEnabled), so what streams differently
// between pages is in both halves of each difference.
//   node tools/grassprof.mjs [--base=http://127.0.0.1:5197/] [--q=high] [--pose=x,y,agl,heading,pitch]
//     [--variants=grassBlades:600;grassBlades:1200] [--rounds=3]
import { launchGpuBrowser } from './lib.mjs';

const args = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => { const i = a.indexOf('='); return i < 0 ? [a.slice(2), '1'] : [a.slice(2, i), a.slice(i + 1)]; }));
const base = args.base ?? 'http://127.0.0.1:5197/';
const preset = args.q ?? 'high';
const pose = (args.pose ?? '-595,-4535,1.6,0,-14').split(',').map(Number);
const variants = (args.variants ?? 'grassBlades:600;grassBlades:1200').split(';');
const rounds = Number(args.rounds ?? 3);

const browser = await launchGpuBrowser({ uncapped: true });
const measure = (page) => page.evaluate(async () => {
  await new Promise((r) => setTimeout(r, 700));
  const dt = [];
  let last = performance.now();
  await new Promise((res) => { let k = 0; const f = () => { const now = performance.now(); dt.push(now - last); last = now; if (++k < 240) requestAnimationFrame(f); else res(); }; requestAnimationFrame(f); });
  dt.sort((a, b) => a - b);
  return dt[dt.length >> 1];
});
const med = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];
try {
  for (const v of variants) {
    const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
    page.on('pageerror', (e) => console.log('  page error:', e.message));
    await page.goto(`${base}?q=${preset}&qset=${v}`);
    await page.waitForFunction(() => window.__accra?.grass, null, { timeout: 180000, polling: 250 });
    await page.evaluate(async (q) => { window.__accra.look(...q); await new Promise((r) => setTimeout(r, 2500)); await window.__accra.idle(60000); }, pose);
    const on = [], off = [];
    for (let r = 0; r < rounds; r++) {
      await page.evaluate(() => window.__accra.grass.setEnabled(true));
      on.push(await measure(page));
      await page.evaluate(() => window.__accra.grass.setEnabled(false));
      off.push(await measure(page));
    }
    const d = on.map((x, i) => x - off[i]);
    console.log(v.padEnd(16), `blades shown ${med(on).toFixed(2)} ms (${on.map((x) => x.toFixed(2)).join('/')}) | hidden ${med(off).toFixed(2)} ms (${off.map((x) => x.toFixed(2)).join('/')}) | +${med(d).toFixed(2)} ms`);
    await page.close();
  }
} finally {
  await browser.close();
}
