// Shots of one beach bar, or of some, on the bars' own page (playground/bar.html): one page for them all, nothing of the city,
// a few seconds a bar. For looking while a bar is being made; the look check is still done in the game.
//   node tools/look/barshot.mjs <outdir> <bar[,bar]> [--views=front,counter,along,close,back,shelf,up,top] [--night]
//     [--model=/pipeline/cache/barkit/{bar}.glb] [--pose=x,y,z:x,y,z:fov] [--size=1600x1000] [--base=http://localhost:5391] [--set=sun=200,30&c=1]
// saves <outdir>/<bar>-<view>.jpg (night: <bar>-<view>-night.jpg; a pose: <bar>-pose1.jpg); fails if the page logs an error
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { launchGpuBrowser } from '../lib.mjs';
const args = process.argv.slice(2), [dir, pick] = args.filter((a) => !a.startsWith('--')), opt = (k, d) => args.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
if (!dir || !pick) { console.error('node tools/look/barshot.mjs <outdir> <bar[,bar]> [--views=] [--night] [--model=] [--pose=] [--size=] [--base=] [--set=]'); process.exit(2); }
const base = opt('base', 'http://localhost:5391'), [width, height] = opt('size', '1600x1000').split('x').map(Number), model = opt('model', ''), night = args.includes('--night');
const poses = args.filter((a) => a.startsWith('--pose=')).map((a) => { const [c, t, f] = a.slice(7).split(':'); return [c.split(',').map(Number), t.split(',').map(Number), Number(f ?? 55)]; });
const bars = pick.split(','), t0 = Date.now();
await mkdir(dir, { recursive: true });
const browser = await launchGpuBrowser();
let bad = 0;
try {
  const page = await browser.newPage({ viewport: { width, height } });
  // (the dev server's reload socket never connects: another session's edit would reload the page under a shot)
  await page.routeWebSocket(/.*/, () => {});
  page.on('response', (r) => { if (r.status() >= 400) { console.error(r.status(), r.url()); bad++; } });
  page.on('pageerror', (e) => { console.error('page error:', e.message); bad++; });
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !/Multiple active KTX2/.test(m.text())) { console.error(`${m.type()}:`, m.text().slice(0, 1200)); if (m.type() === 'error') bad++; } });
  const q = new URLSearchParams(opt('set', ''));
  q.set('bar', bars[0]); q.set('ui', '0');
  if (night) q.set('night', '1');
  if (model) q.set('model', model);
  await page.goto(`${base}/playground/bar.html?${q}`);
  await page.waitForFunction(() => window.__bar, null, { timeout: 60000 });
  await page.evaluate(() => window.__bar.ready);
  for (const [i, bar] of bars.entries()) {
    if (i) await page.evaluate((b) => window.__bar.show(b), bar);
    const views = [...(poses.length && !opt('views', '') ? [] : opt('views', '').split(',').filter(Boolean)), ...poses];
    for (const [k, v] of (views.length ? views : await page.evaluate(() => window.__bar.views)).entries()) {
      await page.evaluate((w) => { window.__bar.look(w); window.__bar.frame(); window.__bar.frame(); }, v);
      const name = typeof v === 'string' ? v : `pose${k - views.length + poses.length + 1}`;
      await page.screenshot({ path: join(dir, `${bar}-${name}${night ? '-night' : ''}.jpg`), type: 'jpeg', quality: 92 });
    }
    console.log(bar, `${((Date.now() - t0) / 1000).toFixed(1)} s`);
  }
} finally { await browser.close(); }
process.exit(bad ? 1 : 0);
