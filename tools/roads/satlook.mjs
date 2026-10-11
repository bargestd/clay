// Look-only satellite views of named points (never traced, never shipped): counts lanes and checks kerb lines against
// what the pipeline made. Writes JPEGs into a folder outside the repo.
//   node tools/roads/satlook.mjs OUT_DIR "name:lat,lon[,metres]" ...
//   node tools/roads/satlook.mjs OUT_DIR --points=points.json [--m=60]      (an array of { key, lat, lon })
import { mkdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { launchGpuBrowser } from '../lib.mjs';

const [out, ...rest] = process.argv.slice(2);
const file = rest.find((a) => a.startsWith('--points='))?.slice(9), mDef = rest.find((a) => a.startsWith('--m='))?.slice(4) ?? '70';
const pts = file ? JSON.parse(await readFile(file, 'utf8')).map((p) => `${p.key}:${p.lat},${p.lon},${mDef}`) : rest.filter((a) => !a.startsWith('--'));
await mkdir(out, { recursive: true });
const browser = await launchGpuBrowser();
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1 });
  for (const p of pts) {
    const [name, rest] = p.split(':');
    const [lat, lon, m = '70'] = rest.split(',');
    await page.goto(`https://www.google.com/maps/@${lat},${lon},${m}m/data=!3m1!1e3`, { waitUntil: 'domcontentloaded', timeout: 60000 });
    if (page.url().includes('consent.google')) {            // decline the optional cookies, then the map loads
      await page.getByRole('button', { name: /reject all/i }).first().click({ timeout: 15000 });
      await page.waitForURL(/google\.[a-z.]+\/maps/, { timeout: 30000 });
    }
    await page.waitForTimeout(7000);
    await page.screenshot({ path: join(out, `${name}.jpg`), type: 'jpeg', quality: 85 });
    console.log(name, page.url().slice(0, 90));
  }
} finally {
  await browser.close();
}
