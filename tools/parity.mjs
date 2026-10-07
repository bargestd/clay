// Parity check against reference/accra-3d.html (M0 acceptance): cold load at 25 Mbit/s and uncapped fps at every
// bookmark pose, for both the new app and the old viewer. -> docs/perf/<date>-M0-parity.json
//   node tools/parity.mjs [--no-build]
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ROOT, build, launchGpuBrowser, startPreview, startStatic, today, waitForApp } from './lib.mjs';

const W = 1600, H = 900;
const throttle = async (page, ctx) => {
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Network.enable');
  await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
  await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 40, downloadThroughput: 25e6 / 8, uploadThroughput: 5e6 / 8 });
  return cdp;
};
if (!process.argv.includes('--no-build')) build();
const preview = await startPreview();
const ref = await startStatic(join(ROOT, 'reference'), 4174);
const browser = await launchGpuBrowser({ uncapped: true });
const bookmarks = JSON.parse(await readFile(join(ROOT, 'public/data/v1/bookmarks.json'), 'utf8'));
const out = { date: today(), viewport: `${W}x${H}`, network: '25 Mbit/s, 40 ms RTT, cold cache', uncapped: true, load: {}, poses: [] };
try {
  // cold loads
  let ctx = await browser.newContext({ viewport: { width: W, height: H } });
  let page = await ctx.newPage();
  await throttle(page, ctx);
  let t0 = Date.now();
  await page.goto(`${preview.url}?harness=1&q=high`);
  await waitForApp(page);
  out.load.newApp = { flyableS: (Date.now() - t0) / 1000, appFlyableS: (await page.evaluate(() => window.__accra.flyableMs)) / 1000,
    mb: +((await page.evaluate(() => window.__accra.flyableBytes)) / 1e6).toFixed(2) };
  await ctx.close();
  ctx = await browser.newContext({ viewport: { width: W, height: H } });
  page = await ctx.newPage();
  await throttle(page, ctx);
  t0 = Date.now();
  await page.goto(`${ref.url}accra-3d.html`);
  await page.waitForFunction(() => document.getElementById('loading')?.style.display === 'none', null, { timeout: 180000 });
  out.load.oldViewer = { flyableS: (Date.now() - t0) / 1000, mb: 9.09 };
  await ctx.close();
  console.log('cold load at 25 Mbit/s:', JSON.stringify(out.load));

  // uncapped fps at every pose
  const app = await browser.newPage({ viewport: { width: W, height: H } });
  await app.goto(`${preview.url}?harness=1&q=high`);
  await waitForApp(app);
  for (const b of bookmarks) {
    for (const view of ['overview', 'low']) {
      await app.evaluate(([id, v]) => window.__accra.goto(id, v), [b.id, view]);
      await app.evaluate(() => window.__accra.idle(90000));
      await app.waitForTimeout(1500);
      const s = await app.evaluate(() => window.__accra.stats());
      const pose = await app.evaluate(([id, v]) => window.__accra.viewParams(id, v), [b.id, view]);
      const old = await browser.newPage({ viewport: { width: W, height: H } });
      await old.goto(`${ref.url}accra-3d.html#@${pose.lat.toFixed(6)},${pose.lon.toFixed(6)},${Math.max(3, pose.agl).toFixed(0)},${pose.heading.toFixed(1)},${pose.pitch.toFixed(1)}`);
      await old.waitForFunction(() => document.getElementById('loading')?.style.display === 'none', null, { timeout: 120000 });
      await old.waitForTimeout(5000);
      const hud = await old.textContent('#hud .stats');
      const oldFps = Number((hud.match(/(\d+) fps/) ?? [])[1]);
      const oldB = Number(((hud.match(/([\d,]+) of/) ?? [])[1] ?? '0').replace(/,/g, ''));
      await old.close();
      out.poses.push({ id: b.id, view, newFps: Math.round(s.fps), newBuildings: s.buildings, newDraws: s.calls, oldFps, oldBuildings: oldB });
      console.log(`${b.id} ${view}: new ${Math.round(s.fps)} fps (${s.buildings} bldgs), old ${oldFps} fps (${oldB} bldgs)`);
    }
  }
  await writeFile(join(ROOT, 'docs/perf', `${today()}-M0-parity.json`), JSON.stringify(out, null, 1) + '\n');
} finally {
  await browser.close();
  preview.stop();
  ref.stop();
}
