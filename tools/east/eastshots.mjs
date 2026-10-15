// Screenshots of the east (and of the first city's old edges) against a running dev server, at fixed poses, from one
// build on either data folder (?data=): docs/screens/east/<tag>/<n>-<pose>.jpg.
//   node tools/east/eastshots.mjs after                         (public/data/v1: the city with the east)
//   node tools/east/eastshots.mjs before --data=v1-first --only=teshie-edge,madina-edge
//   node tools/east/eastshots.mjs after --night
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { ROOT, launchGpuBrowser, waitForApp } from '../lib.mjs';

// x, y (local metres), agl, heading, pitch
const POSES = [
  ['overview-east', 24000, 2000, 6000, 20, -38],
  ['nungua', 16200, -2200, 160, 30, -16],
  ['sakumono', 18500, 900, 120, 50, -14],
  ['tema-harbour', 23800, 900, 220, 50, -20],
  ['tema-c1', 23300, 3000, 110, 20, -14],
  ['tema-motorway', 19500, 6400, 90, 60, -12],
  ['ashaiman', 20700, 8300, 120, 15, -14],
  ['kpone', 29500, 7600, 150, 60, -15],
  ['prampram', 35200, 10600, 160, 60, -15],
  ['dawhenya', 30000, 16300, 140, 20, -14],
  ['afienya', 24600, 19800, 140, 10, -14],
  ['oyibi', 11300, 20200, 140, 40, -14],
  ['tema-street', 22700, 3700, 1.7, 40, -2],
  ['ashaiman-street', 21050, 9150, 1.7, 0, -2],
  ['teshie-edge', 11000, -3200, 150, 75, -14],
  ['spintex-edge', 11200, 2600, 150, 80, -14],
  ['madina-edge', 4000, 8500, 250, 0, -12],
  ['north-edge-high', 2000, 6000, 1500, 0, -25],
];

const args = process.argv.slice(2);
const tag = args.find((a) => !a.startsWith('--')) ?? 'shots';
const opt = (k, d) => args.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const url = opt('url', 'http://127.0.0.1:5196/');
const data = opt('data', '');
const only = opt('only', '')?.split(',').filter(Boolean);
const preset = opt('q', 'high');
const night = args.includes('--night');
const outDir = join(ROOT, 'docs/screens/east', tag + (night ? '-night' : ''));
await mkdir(outDir, { recursive: true });

const browser = await launchGpuBrowser();
try {
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => console.error('  page error:', e.message));
  page.on('console', (m) => { if (m.type() === 'error') console.error('  console error:', m.text().slice(0, 300)); });
  await page.goto(`${url}?harness=1&q=${preset}${data ? `&data=${data}` : ''}${night ? '&night=1' : ''}`);
  await waitForApp(page);
  let n = 0;
  for (const [id, x, y, agl, heading, pitch] of POSES) {
    n++;
    if (only.length && !only.includes(id)) continue;
    const t0 = Date.now();
    await page.evaluate(([x, y, a, h, p]) => window.__accra.look(x, y, a, h, p), [x, y, agl, heading, pitch]);
    const ok = await page.evaluate(() => window.__accra.idle(120000));
    await page.waitForTimeout(night ? 2500 : 400);       // (at night the light around the camera paints in strips after a jump)
    const file = join(outDir, `${String(n).padStart(2, '0')}-${id}.jpg`);
    await page.screenshot({ path: file, type: 'jpeg', quality: 85 });
    const s = await page.evaluate(() => window.__accra.stats());
    console.log(`${file.replace(ROOT, '')}  ${ok ? '' : '(idle timeout) '}${((Date.now() - t0) / 1000).toFixed(1)} s  ${s.buildings} bldgs, ${s.calls} draws, ${(s.tris / 1e6).toFixed(2)} M tris`);
  }
} finally {
  await browser.close();
}
