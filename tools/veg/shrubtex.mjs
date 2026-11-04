// The shrubs' leaf atlas (tools/veg/shrubtex.ts) painted in a browser and written out: public/veg/shrub_col.webp and
// shrub_nrm.webp (strips of square layers, as the bark's), tools/veg/shrubtex.json (the layers' names, in order, for
// tools/veg/shrubs.mjs), and with --sheet=<file.png> a contact sheet of every tile.
//   node tools/veg/shrubtex.mjs [--sheet=/abs/sheet.png] [--chrome]   (--chrome: the installed Google Chrome)
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { ROOT } from '../lib.mjs';
import { startVegServer } from './server.mjs';

const args = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => {
  const i = a.indexOf('=');
  return i < 0 ? [a.slice(2), '1'] : [a.slice(2, i), a.slice(i + 1)];
}));
const server = await startVegServer(Number(process.env.VEG_PORT ?? 5209));
const browser = await chromium.launch({ headless: true, channel: args.chrome ? 'chrome' : 'chromium' });
try {
  const page = await browser.newPage({ viewport: { width: 1300, height: 900 } });
  page.on('pageerror', (e) => console.error('page error:', e.message));
  await page.goto(`${server.url}tools/veg/shrubtex.html`);
  await page.waitForFunction(() => window.__tex !== undefined, null, { timeout: 180000, polling: 250 });
  const t = await page.evaluate(() => window.__tex);
  const bytes = (u) => Buffer.from(u.slice(u.indexOf(',') + 1), 'base64');
  const col = bytes(t.col), nrm = bytes(t.nrm);
  if (col.subarray(8, 12).toString() !== 'WEBP' || nrm.subarray(8, 12).toString() !== 'WEBP') throw new Error('the browser did not write WebP');
  writeFileSync(join(ROOT, 'public/veg/shrub_col.webp'), col);
  writeFileSync(join(ROOT, 'public/veg/shrub_nrm.webp'), nrm);
  writeFileSync(join(ROOT, 'tools/veg/shrubtex.json'), JSON.stringify({ size: t.size, layers: t.names }, null, 1) + '\n');
  if (args.sheet) writeFileSync(args.sheet, bytes(await page.evaluate(() => window.__sheet)));
  console.log(`${t.names.length} layers: shrub_col.webp ${(col.length / 1024).toFixed(0)} kB, shrub_nrm.webp ${(nrm.length / 1024).toFixed(0)} kB`);
} finally {
  await browser.close();
  server.stop();
}
