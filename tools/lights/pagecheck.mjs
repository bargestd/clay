// The research page at desk and phone width, its yard's presets and its answers.   node tools/lights/pagecheck.mjs <page> <out folder>
import { join } from 'node:path';
import { launchGpuBrowser } from '../lib.mjs';
const [file, out] = process.argv.slice(2), browser = await launchGpuBrowser();
try {
  await Promise.all([[1280, 900, 'desk'], [390, 800, 'phone']].map(async ([width, height, id]) => {
    const page = await browser.newPage({ viewport: { width, height } });
    page.on('pageerror', (e) => console.error(id, 'page error:', e.message));
    page.on('console', (m) => { if (m.type() === 'error') console.error(id, m.text()); });
    await page.goto(`file://${file}`); await page.waitForTimeout(500);
    await page.screenshot({ path: join(out, `page-${id}.png`), fullPage: true });
    console.log(id, 'wider than the screen:', await page.evaluate(() => document.documentElement.scrollWidth - innerWidth));
    if (id !== 'desk') return;
    for (const b of await page.locator('#presets button').allTextContents()) {
      await page.locator('#presets button', { hasText: b }).click(); await page.waitForTimeout(200);
      await page.locator('.yard').screenshot({ path: join(out, `pre-${b.replace(/ /g, '-')}.png`) });
      if (b === 'Porch batten') { await page.getByText('As a dot, today').click(); await page.waitForTimeout(200); await page.locator('.yard').screenshot({ path: join(out, 'pre-zdot.png') }); }
    }
    await page.getByText('Take every recommendation').click();
    console.log(await page.locator('#out').textContent());
  }));
} finally { await browser.close(); }
