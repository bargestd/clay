// Pictures of the plant playground (tools/veg/plants.html) on the real GPU: starts the vegetation tools' own dev server
// on :5209 (unless --base= names one) and writes JPEGs.
//   node tools/veg/plantshot.mjs --out=/abs/dir [--q="preset=oak_large&view=near|..."] [--size=1400x900] [--name=oak]
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { launchGpuBrowser } from '../lib.mjs';
import { startVegServer } from './server.mjs';

const args = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => {
  const i = a.indexOf('=');
  return i < 0 ? [a.slice(2), '1'] : [a.slice(2, i), a.slice(i + 1)];
}));
const server = args.base ? null : await startVegServer(Number(process.env.VEG_PORT ?? 5209));
const base = args.base ?? server.url;
const [W, H] = (args.size ?? '1400x900').split('x').map(Number);
const out = args.out ?? '/tmp';
await mkdir(out, { recursive: true });
const browser = await launchGpuBrowser();
try {
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  page.on('console', (m) => { if (args.debug || m.type() === 'error' || m.type() === 'warning') console.error('  console:', m.text().slice(0, 1200)); });
  page.on('pageerror', (e) => console.error('  page error:', e.message));
  for (const [i, qs] of (args.q ?? '').split('|').entries()) {
    await page.goto(`${base}tools/veg/plants.html?${qs}`);
    await page.waitForFunction(() => window.__plantsReady === true, null, { timeout: 120000, polling: 200 });
    await page.waitForTimeout(Number(args.wait ?? 2500));
    const file = join(out, `${args.name ?? 'plants'}${i ? '-' + i : ''}.jpg`);
    await page.screenshot({ path: file, type: 'jpeg', quality: 90 });
    console.log(file);
  }
} finally {
  await browser.close();
  server?.stop();
}
