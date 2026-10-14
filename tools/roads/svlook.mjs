// Look-only Street View of named viewpoints (never traced, never shipped): the visual check of a rebuilt junction
// against the real one. Writes JPEGs into a folder outside the repo.
//   node tools/roads/svlook.mjs OUT_DIR "name:lat,lon,heading[,pitch[,fov]]" ...
//   node tools/roads/svlook.mjs OUT_DIR --points=points.json      (an array of { key, lat, lon, heading, pitch?, fov? })
import { mkdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { launchGpuBrowser } from '../lib.mjs';

const [out, ...rest] = process.argv.slice(2);
const file = rest.find((a) => a.startsWith('--points='))?.slice(9);
const pts = file ? JSON.parse(await readFile(file, 'utf8')).map((p) => `${p.key}:${p.lat},${p.lon},${p.heading},${p.pitch ?? 0},${p.fov ?? 90}`) : rest.filter((a) => !a.startsWith('--'));
await mkdir(out, { recursive: true });
const browser = await launchGpuBrowser();
try {
  // a plain desktop user agent: with the headless one Maps answers "No Street View imagery available here"
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 800 }, deviceScaleFactor: 1, locale: 'en-GB',
    userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36' });
  const page = await ctx.newPage();
  for (const p of pts) {
    const [name, r] = p.split(':');
    const [lat, lon, heading = '0', pitch = '0', fov = '90'] = r.split(',');
    await page.goto(`https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${lat},${lon}&heading=${heading}&pitch=${pitch}&fov=${fov}`, { waitUntil: 'domcontentloaded', timeout: 60000 });
    if (page.url().includes('consent.google')) {            // decline the optional cookies, then the map loads
      await page.getByRole('button', { name: /reject all/i }).first().click({ timeout: 15000 });
      await page.waitForURL(/google\.[a-z.]+\/maps/, { timeout: 30000 });
    }
    await page.waitForTimeout(8000);
    await page.screenshot({ path: join(out, `${name}.jpg`), type: 'jpeg', quality: 85 });
    // where the panorama actually stands and when it was taken
    const m = /@(-?[\d.]+),(-?[\d.]+)/.exec(page.url());
    const date = await page.evaluate(() => /(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sept?|Oct|Nov|Dec)[a-z]* \d{4}/.exec(document.body.innerText)?.[0] ?? '');
    console.log(name, m ? `${m[1]},${m[2]}` : 'no panorama', date);
  }
} finally {
  await browser.close();
}
