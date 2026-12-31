// The research page's live yard (docs/research/placeable-lights/page/demo.js) in each of its states, one sheet's worth of
// shots.   node tools/lights/yardcheck.mjs <page file> <out folder>
import { join } from 'node:path';
import { launchGpuBrowser } from '../lib.mjs';
const [file, out] = process.argv.slice(2), browser = await launchGpuBrowser();
try {
  const page = await browser.newPage({ viewport: { width: 900, height: 540 } });
  page.on('pageerror', (e) => console.error('page error:', e.message));
  await page.goto(`file://${file}`);
  const base = await page.evaluate(() => ({ ...window.yardState }));
  for (const [id, s] of Object.entries({ point: { type: 0 }, spot: { type: 1, tilt: 70 }, tube: {}, 'tube-dot': { dot: true }, panel: { type: 3 }, disc: { type: 4, w: 0.5 }, neon: { colour: '#ff2a6d' }, noshadow: { shadow: false }, lux: { lux: true } })) {
    await page.evaluate((s) => { Object.assign(window.yardState, s); window.yardDraw(); }, { ...base, ...s });
    await page.waitForTimeout(250);
    await page.locator('#yard').screenshot({ path: join(out, `yard-${id}.png`) });
  }
} finally { await browser.close(); }
