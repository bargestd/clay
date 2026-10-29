// A picture of tools/npc/facesheet.html: node tools/npc/facesheet.mjs <out.jpg> '<cells JSON>' [cols] [--base=http://127.0.0.1:5186]
// [--level=0|1|2|3] (the people's level of detail: 3 close, the default)
import { launchGpuBrowser } from '../lib.mjs';
const [out, json, cols = '4'] = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const base = (process.argv.find((a) => a.startsWith('--base=')) ?? '--base=http://127.0.0.1:5186').slice(7);
const level = Number((process.argv.find((a) => a.startsWith('--level=')) ?? '--level=3').slice(8));
const cells = JSON.parse(json);
const browser = await launchGpuBrowser();
try {
  const size = cells[0]?.size ?? 360, n = Number(cols);
  const page = await browser.newPage({ viewport: { width: n * (size + 4) + 8, height: Math.ceil(cells.length / n) * (size + 4) + 8 } });
  page.on('pageerror', (e) => console.log('page error:', e.message));
  page.on('console', (m) => { if (m.type() === 'error') console.log('console:', m.text().slice(0, 300)); });
  await page.goto(`${base}/tools/npc/facesheet.html`);
  await page.waitForFunction(() => typeof window.sheet === 'function', null, { timeout: 60000 });
  await page.evaluate(([c, k, l]) => window.sheet(c, k, l), [cells, n, level]);
  await page.screenshot({ path: out, type: 'jpeg', quality: 88, fullPage: true });
} finally { await browser.close(); }
