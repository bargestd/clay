// The grass playground's views (playground/grass.html), shot one by one with a real GPU.
//   node tools/grass/playshots.mjs OUTDIR [--base=http://localhost:5173/] [--q=high,low] [--views=Corner,Edge]
import { mkdirSync } from 'node:fs';
import { launchGpuBrowser } from '../lib.mjs';
const out = process.argv[2], opt = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
if (!out || out.startsWith('--')) { console.error('node tools/grass/playshots.mjs OUTDIR'); process.exit(2); }
mkdirSync(out, { recursive: true });
const browser = await launchGpuBrowser();
for (const q of opt('q', 'high').split(',')) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  page.on('console', (m) => { if (m.type() === 'error') console.log(q, m.text().slice(0, 1500)); });
  page.on('pageerror', (e) => console.log(q, String(e)));
  await page.goto(`${opt('base', 'http://localhost:5173/')}playground/grass.html?ui=0&q=${q}`);
  await page.waitForFunction(() => window.__grass, null, { timeout: 60000 });
  await page.evaluate(() => window.__grass.ready);
  const views = opt('views', '') ? opt('views', '').split(',') : await page.evaluate(() => Object.keys(window.__grass.views));
  for (const v of views) {
    await page.evaluate((k) => window.__grass.look(...window.__grass.views[k]), v);
    await page.waitForTimeout(900);
    await page.screenshot({ path: `${out}/${q}-${v.toLowerCase().replaceAll(' ', '-')}.jpg`, quality: 90, type: 'jpeg' });
  }
  await page.close();
}
await browser.close();
