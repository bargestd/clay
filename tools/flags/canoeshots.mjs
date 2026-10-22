// The canoes' flags (src/render/flags, src/render/placedAssets.ts): four fishing canoes put down off Black Star Square,
// two on the sand at the water's edge and two afloat beyond it, photographed close and from the beach, by day; a burst of
// frames shows the flags waving while the hulls ride the swell. Runs against a dev server; nothing is saved.
//   node tools/flags/canoeshots.mjs [--base=http://127.0.0.1:5193/] [--out=flags-canoes] [--q=high]
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { ROOT, launchGpuBrowser } from '../lib.mjs';

const args = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => { const [k, v] = a.slice(2).split('='); return [k, v ?? '1']; }));
const base = args.base ?? 'http://127.0.0.1:5193/';
const out = join(ROOT, 'docs/screens', args.out ?? 'flags-canoes');
await mkdir(out, { recursive: true });
const browser = await launchGpuBrowser();
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 900 } });
  page.on('pageerror', (e) => console.error('  page error:', e.message));
  page.on('console', (m) => { if (m.type() === 'error') console.error('  console error:', m.text().slice(0, 300)); });
  await page.goto(`${base}?harness=1&q=${args.q ?? 'high'}`);
  await page.waitForFunction(() => window.__accra !== undefined, null, { timeout: 180000, polling: 250 });
  await page.evaluate(() => window.__accra.ready);
  // the water's edge south of the square: the first point going south where the ground is under the sea
  const edge = await page.evaluate(() => {
    const a = window.__accra;
    for (let y = -6850; y > -7600; y -= 2) if (a.groundAt(3000, y) < -0.2) return y;
    return -7100;
  });
  console.log('the water\'s edge at y', edge);
  const list = [
    { id: 't1', asset: 'accra/canoe#18', x: 2985, y: edge + 9, dz: 0, turn: 0.3, scale: [1, 1, 1] },
    { id: 't2', asset: 'accra/canoe#19', x: 3000, y: edge + 10, dz: 0, turn: 0.1, scale: [1, 1, 1] },
    { id: 't3', asset: 'accra/canoe#20', x: 2990, y: edge - 30, dz: 0, turn: 1.2, scale: [1, 1, 1] },
    { id: 't4', asset: 'accra/canoe#21', x: 3010, y: edge - 45, dz: 0, turn: -0.6, scale: [1, 1, 1] },
  ];
  await page.evaluate(async (l) => (await window.__accra.assets()).set(l), list);
  await page.waitForFunction(() => (window.__accra.flags?.count ?? 0) >= 12, null, { timeout: 60000, polling: 250 }).catch(() => console.log('(the flags did not come)'));
  console.log('flags', await page.evaluate(() => window.__accra.flags.count));
  const views = [
    { id: 'beach', x: 2975, y: edge + 25, h: 1.7, hd: 160, p: -4 },
    { id: 'close', x: 2993, y: edge + 15, h: 2.2, hd: 175, p: 2 },
    { id: 'afloat', x: 2975, y: edge - 20, h: 1.0, hd: 150, p: 0 },
  ];
  for (const v of views) {
    await page.evaluate(([x, y, h, hd, p]) => window.__accra.look(x, y, h, hd, p), [v.x, v.y, v.h, v.hd, v.p]);
    await page.evaluate(() => window.__accra.idle(60000));
    await page.waitForTimeout(1500);
    for (let k = 0; k < 3; k++) {
      await page.screenshot({ path: join(out, `${v.id}-${k}.jpg`), type: 'jpeg', quality: 88 });
      await page.waitForTimeout(300);
    }
    console.log(v.id, 'levels', await page.evaluate(() => window.__accra.flags.shown.join(' ')));
  }
} finally {
  await browser.close();
}
