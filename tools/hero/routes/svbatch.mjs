// Look-only Street View captures for a reference pass, several pages at once, resumable (a capture already on disk is
// skipped). Never traced, never shipped: write into a folder outside the repo (the session's scratchpad).
//   node tools/hero/routes/svbatch.mjs OUT_DIR POINTS.json [--n=3] [--wait=7000]
// POINTS.json: [{ key, lat, lon, heading, pitch?, fov? }] (tools/hero/routes/refpoints.py writes them). Each capture's
// panorama position and date go to OUT_DIR/index.json.
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { launchGpuBrowser } from '../../lib.mjs';

const [out, file, ...rest] = process.argv.slice(2);
const opt = Object.fromEntries(rest.filter((a) => a.startsWith('--')).map((a) => a.slice(2).split('=')));
const N = Number(opt.n ?? 3), WAIT = Number(opt.wait ?? 7000);
const pts = JSON.parse(await readFile(file, 'utf8'));
await mkdir(out, { recursive: true });
const idxFile = join(out, 'index.json');
const index = existsSync(idxFile) ? JSON.parse(await readFile(idxFile, 'utf8')) : {};
const todo = pts.filter((p) => !existsSync(join(out, `${p.key}.jpg`)));
console.log(`${todo.length} of ${pts.length} to capture`);
const browser = await launchGpuBrowser();
try {
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 800 }, deviceScaleFactor: 1, locale: 'en-GB',
    userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36' });
  let next = 0, done = 0;
  const worker = async () => {
    const page = await ctx.newPage();
    while (next < todo.length) {
      const p = todo[next++];
      try {
        await page.goto(`https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${p.lat},${p.lon}&heading=${p.heading}&pitch=${p.pitch ?? 0}&fov=${p.fov ?? 90}`, { waitUntil: 'domcontentloaded', timeout: 60000 });
        if (page.url().includes('consent.google')) {        // decline the optional cookies, then the map loads
          await page.getByRole('button', { name: /reject all/i }).first().click({ timeout: 15000 });
          await page.waitForURL(/google\.[a-z.]+\/maps/, { timeout: 30000 });
        }
        await page.waitForTimeout(WAIT);
        await page.screenshot({ path: join(out, `${p.key}.jpg`), type: 'jpeg', quality: 82 });
        const m = /@(-?[\d.]+),(-?[\d.]+)/.exec(page.url());
        const date = await page.evaluate(() => /(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sept?|Oct|Nov|Dec)[a-z]* \d{4}/.exec(document.body.innerText)?.[0] ?? '');
        index[p.key] = { at: m ? `${m[1]},${m[2]}` : null, date, asked: `${p.lat},${p.lon},${p.heading}` };
      } catch (e) {
        index[p.key] = { error: String(e).slice(0, 200) };
      }
      if (++done % 10 === 0) { await writeFile(idxFile, JSON.stringify(index, null, 0)); console.log(`${done}/${todo.length}`); }
    }
    await page.close();
  };
  await Promise.all(Array.from({ length: N }, worker));
} finally {
  await writeFile(idxFile, JSON.stringify(index, null, 0));
  await browser.close();
}
