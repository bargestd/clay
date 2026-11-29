// Debug helper: renders styles from a few cameras into PNGs.
//   node scripts/shoot.mjs <outDir> [styleId,...] [cam,...] [url]
import { chromium } from '@playwright/test';
const [out = 'shots', stylesArg = '', camsArg = 'three', url = 'http://localhost:5173/', look = 'reference'] = process.argv.slice(2);
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium',
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage({ viewport: { width: +(process.env.SHOT_W ?? 1280), height: +(process.env.SHOT_H ?? 860) } });
const logs = [];
page.on('console', (m) => logs.push(`[${m.type()}] ${m.text()}`));
page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}`));
await page.goto(`${url}?look=${look}`);
await page.waitForFunction(() => document.body.dataset.ready === 'true', null, { timeout: 120000 });
const styles = stylesArg ? stylesArg.split(',') : await page.evaluate(() => window.__hair.styles);
for (const s of styles) {
  await page.evaluate((id) => window.__hair.selectStyle(id), s);
  for (const cam of camsArg.split(',')) {
    await page.evaluate((c) => window.__hair.setCamera(c), cam);
    await page.waitForTimeout(1500);
    await page.screenshot({ path: `${out}/${s}-${cam}.png` });
  }
  console.log(s, JSON.stringify(await page.evaluate(() => window.__hair.stats())));
}
console.log(logs.filter((l) => !l.includes('[vite]')).slice(0, 30).join('\n'));
await browser.close();
