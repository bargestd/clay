// Opens the page, works its controls and photographs it. Pictures go to --out.
//   node docs/research/car-interiors/check.mjs --out=<dir>
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { ROOT } from '../../../tools/lib.mjs';
const out = process.argv.find((a) => a.startsWith('--out='))?.slice(6);
await mkdir(out, { recursive: true });
const b = await chromium.launch(), errs = [], miss = [];
for (const [n, w] of [['wide', 1280], ['narrow', 390]]) {
  const p = await b.newPage({ viewport: { width: w, height: 900 } });
  p.on('pageerror', (e) => errs.push(`${n}: ${e.message}`));
  p.on('requestfailed', (r) => { if (!r.url().includes('/designs/')) miss.push(r.url()); });
  await p.goto(`file://${join(ROOT, 'docs/research/car-interiors/page/index.html')}`);
  await p.waitForTimeout(400);
  const wide = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  for (const v of [0, 4, 8]) { await p.fill('#fr', String(v)); await p.waitForTimeout(80); if (n === 'wide') await p.locator('.far').screenshot({ path: join(out, `far-${v}.png`) }); }
  await p.click('#rec'); await p.click('[data-q=H1][data-o=Change]'); await p.fill('textarea >> nth=0', 'warmer cloth');
  const said = await p.textContent('#out');
  console.log(n, { sideways: wide, designs: await p.locator('.d').count(), answered: (said.match(/not answered/g) ?? []).length === 0, note: said.includes('Loom: Change. warmer cloth') });
  const views = p.locator('.d .tabs button');
  let shown = 0; for (let i = 0; i < await views.count(); i++) { await views.nth(i).click(); shown += await views.nth(i).evaluate(async (b) => { const m = b.closest('.d').querySelector('.big img'); try { await m.decode(); } catch { return 0; } return m.naturalWidth > 1000 && m.style.display !== 'none' && m.src.endsWith(`-${b.dataset.v}.jpg`) ? 1 : 0; }); }
  console.log(n, 'pictures shown', shown, 'of', await views.count(), '|', await p.textContent('#made') || 'none still to come');
  for (const c of await p.locator('.d .tabs button:first-child').all()) await c.click();
  await p.waitForTimeout(300);
  await p.screenshot({ path: join(out, `${n}.png`), fullPage: true });
}
await b.close();
console.log('errors', errs, 'missing', [...new Set(miss)]);
