// The ring of views of selling points alone (playground/trade.html), one sheet a recipe: front, back, both sides, above,
// below, close, the middle and far levels, night. The main session's; pictures are not for git.
//   node tools/trade/shots.mjs <outdir> [id,id] [--base=http://127.0.0.1:5391/] [--n=3] [--set=a=1&b=2]
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { readFileSync } from 'node:fs';
import { ROOT, launchGpuBrowser } from '../lib.mjs';
const [dir, pick] = process.argv.slice(2).filter((a) => !a.startsWith('--')), opt = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const base = opt('base', 'http://127.0.0.1:5391/'), extra = opt('set', '');
const kinds = JSON.parse(readFileSync(join(ROOT, 'src/render/tradeKinds.json'), 'utf8')).kinds;
await mkdir(dir, { recursive: true });
const browser = await launchGpuBrowser();
let bad = 0;
try {
  const page = await browser.newPage({ viewport: { width: 1000, height: 700 } });
  // (the dev server's reload socket never connects: another session's edit would reload the page under a shot)
  await page.routeWebSocket(/.*/, () => {});
  page.on('response', (r) => { if (r.status() >= 400) console.error(r.status(), r.url()); });
  page.on('pageerror', (e) => { console.error('page error:', e.message); bad++; });
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) { console.error(`${m.type()}:`, m.text().slice(0, 900)); bad++; } });
  for (const k of kinds.filter((x) => !x.gone && (!pick || pick.split(',').includes(x.id)))) {
    const [, cy, , w, h, d] = k.box, r = Math.max(w, h, d) * 1.15 + 1.2, t = [0, cy, 0];
    const open = async (q) => { await page.goto(`${base}playground/trade.html?show=${k.id}${q}${extra ? `&${extra}` : ''}`); await page.waitForFunction(() => window.__trade, null, { timeout: 60000 }); await page.evaluate(() => window.__trade.ready); await page.evaluate(() => { document.getElementById('at').style.display = 'none'; }); };
    const shot = async (name, cam, to = t, fov = 45) => { await page.evaluate(([c, o, f]) => { window.__trade.look(c, o, f); window.__trade.draw(); window.__trade.draw(); }, [cam, to, fov]); await page.screenshot({ path: join(dir, `${k.id}-${name}.jpg`), type: 'jpeg', quality: 88 }); };
    await open('&level=near');
    await shot('1-front', [0, 1.6, r]); await shot('2-left', [-r, 1.6, 0.01]); await shot('3-back', [0, 1.6, -r]); await shot('4-right', [r, 1.6, 0.01]);
    await shot('5-above', [r * 0.5, h + r * 0.7, r * 0.6]); await shot('6-under', [0.5, 0.35, d / 2 + 0.5], [0, h, 0], 70); await shot('7-close', [0.35, 1.5, d / 2 + 0.7], [0, Math.min(0.9, cy), 0], 50);
    console.log(k.id, 'near', JSON.stringify(await page.evaluate(() => ({ draws: __trade.trade.draws, calls: __trade.info.render.calls, triangles: __trade.info.render.triangles, programs: __trade.info.programs.length }))));
    await open('&level=mid'); await shot('8-mid', [r * 0.7, 1.9, r]);
    await open('&level=far'); await shot('9-far', [r * 0.7, 1.9, r]);
    await open('&level=near&night=1'); await shot('a-night', [r * 0.4, 1.7, r]);
  }
} finally { await browser.close(); }
process.exit(bad ? 1 : 0);
