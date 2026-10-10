// Scripted check of the toolbox's road-surface tool on the real GPU: open the tool at Tabora, click a street, set it
// to dirt (a ribbon appears: the packs still hold asphalt), then back to automatic. Against a dev server (default :5177).
//   node tools/roads/surftest.mjs [--base=...] [--out=roads-surface-tool]
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ROOT, launchGpuBrowser } from '../lib.mjs';

const args = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => { const [k, v] = a.slice(2).split('='); return [k, v ?? '1']; }));
const base = args.base ?? 'http://127.0.0.1:5177/';
const out = join(ROOT, 'docs/screens', args.out ?? 'roads-surface-tool');
const editsFile = join(ROOT, 'public/edits/city-edits.json');
const keep = await readFile(editsFile, 'utf8');
await mkdir(out, { recursive: true });
const browser = await launchGpuBrowser();
try {
  const page = await browser.newPage({ viewport: { width: 1400, height: 860 }, deviceScaleFactor: 1 });
  page.on('console', (m) => { if (m.type() === 'error') console.error('  console error:', m.text().slice(0, 300)); });
  await page.goto(base + '?q=high#@5.61230,-0.26080,70,335,-40');
  await page.waitForFunction(() => window.__accra !== undefined, null, { timeout: 180000, polling: 250 });
  await page.evaluate(() => window.__accra.ready);
  await page.evaluate(() => window.__accra.idle(90000));
  const shot = async (n) => { await page.waitForTimeout(500); await page.screenshot({ path: join(out, n + '.jpg'), type: 'jpeg', quality: 85 }); console.log('shot', n); };
  await page.keyboard.press('KeyT');
  await page.keyboard.press('Digit5');
  await page.waitForFunction(() => window.__accra.roads.toolbox.d.ways.loaded, null, { timeout: 30000 });
  // click streets until one is picked: a few points around the middle of the view
  let way = null;
  for (const [fx, fy] of [[0.45, 0.5], [0.5, 0.55], [0.4, 0.6], [0.55, 0.45], [0.35, 0.5], [0.5, 0.7]]) {
    await page.mouse.click(1400 * fx, 860 * fy);
    await page.waitForTimeout(200);
    way = await page.evaluate(() => { const w = window.__accra.roads.toolbox.way; return w && { id: w.id, mat: w.mat, src: w.src, p: w.p, len: Math.round(w.length) }; });
    if (way) break;
  }
  console.log('picked', JSON.stringify(way));
  await shot('1-picked');
  if (way) {
    const to = way.mat === 6 ? 'asphalt' : 'dirt';
    await page.click(`[data-surf="${to}"]`);
    await page.waitForTimeout(600);
    console.log('set', to, 'edits', JSON.stringify(await page.evaluate(() => window.__accra.roads.toolbox.d.edits.data.surfaces)), 'ribbons', await page.evaluate(() => window.__accra.roads.toolbox.d.patches.count));
    await shot('2-set-' + to);
    await page.click('[data-surf=""]');
    await page.waitForTimeout(400);
    console.log('auto: ribbons', await page.evaluate(() => window.__accra.roads.toolbox.d.patches.count));
  }
} finally {
  await browser.close();
  await writeFile(editsFile, keep);            // leave the repository's edits as they were
}
