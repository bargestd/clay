// Stands with drinks as the game draws them, by distance (src/render/trade.ts: close, near, middle), on the stalls' page:
// node tools/trade/hawkers/standshots.mjs <outdir> [--chill=0..3] [--night] [--close=9] [--base=...]. Not for git.
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { launchGpuBrowser } from '../../lib.mjs';
const args = process.argv.slice(2), dir = args.find((a) => !a.startsWith('--')), opt = (k, d) => args.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
await mkdir(dir, { recursive: true });
const browser = await launchGpuBrowser(), tail = `${opt('chill', '') ? `&chill=${opt('chill', '')}` : ''}${args.includes('--night') ? '&night=1' : ''}&close=${opt('close', '9')}`;
let bad = 0;
try {
  const page = await browser.newPage({ viewport: { width: 1400, height: 800 } });
  await page.routeWebSocket(/.*/, () => {});
  page.on('pageerror', (e) => { console.error('page error:', e.message); bad++; });
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !/KTX2Loader|404/.test(m.text())) { console.error(m.text().slice(0, 1500)); bad++; } });
  for (const [id, views] of [['ice-drinks', { front: [[0.1, 1.35, 1.25], [0, 0.5, 0]], left: [[-1.0, 0.9, 0.5], [0, 0.48, 0]], back: [[0.2, 1.3, -1.2], [0, 0.45, 0]], hand: [[0.05, 0.75, 0.5], [0, 0.48, 0]], stood: [[0.5, 1.65, 2.4], [0, 0.5, 0]], off: [[1.5, 1.7, 7], [0, 0.6, 0]], past: [[3, 1.7, 12], [0, 0.6, 0]] }],
    ['juice', { front: [[-0.2, 1.5, 1.2], [0, 0.85, 0]], back: [[-0.3, 1.5, -1.2], [-0.2, 0.85, 0]], hand: [[0.95, 1.0, 0.1], [0.5, 0.86, 0]], under: [[-0.6, 0.5, 0.9], [-0.3, 1.0, 0]] }],
    ['hawker-base', { front: [[-0.3, 1.5, 1.8], [-0.2, 0.4, 0]], left: [[-2, 1.1, 0.3], [0, 0.4, 0]], back: [[0.2, 1.5, -1.8], [0, 0.4, 0]], hand: [[-0.75, 1.05, 0.65], [-0.72, 0.55, 0.1]] }]]) {
    await page.goto(`${opt('base', 'http://127.0.0.1:5391/')}playground/trade.html?show=${id}${tail}`);
    await page.waitForFunction(() => window.__trade, null, { timeout: 60000 });
    await page.evaluate(() => window.__trade.ready);
    await page.evaluate(() => { document.getElementById('at').style.display = 'none'; });
    for (const [name, [cam, to]] of Object.entries(views)) {
      const got = await page.evaluate(([c, o]) => { const t = window.__trade; t.look(c, o, 46); t.trade.dirty = true; t.draw(); t.draw();
        return { tris: t.info.render.triangles, calls: t.info.render.calls, shown: t.trade.group.children.filter((m) => m.count && m.visible).map((m) => m.name).join(' ') }; }, [cam, to]);
      await page.screenshot({ path: join(dir, `${id}-${name}.jpg`), type: 'jpeg', quality: 90 });
      console.log(id, name, JSON.stringify(got).slice(0, 220));
    }
  }
} finally { await browser.close(); }
process.exit(bad ? 1 : 0);
