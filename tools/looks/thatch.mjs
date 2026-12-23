// The thatch roofs (or any roof surface) alone, from their named views: playground/roofs.html. Pictures are not for git.
//   node tools/looks/thatch.mjs <outdir> '<house>:<view>[:far];…' [--q=ultra] [--set='age=0.8&form=near'] [--night] [--base=http://127.0.0.1:5391/] [--size=1400x900]
//   a view may also be cam and to: 'x,y,z>x,y,z>fov' (metres east, north, up); 'all' looks at every house
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { launchGpuBrowser } from '../lib.mjs';
const [dir, list = 'all'] = process.argv.slice(2).filter((a) => !a.startsWith('--')), opt = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const [width, height] = opt('size', '1400x900').split('x').map(Number), night = process.argv.includes('--night');
await mkdir(dir, { recursive: true });
const browser = await launchGpuBrowser();
let bad = 0;
try {
  const page = await browser.newPage({ viewport: { width, height } });
  // (the dev server's reload socket never connects: another session's edit would reload the page under a shot)
  await page.routeWebSocket(/.*/, () => {});
  page.on('response', (r) => { if (r.status() >= 400) console.error(r.status(), r.url()); });
  page.on('pageerror', (e) => { console.error('page error:', e.message); bad++; });
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) { console.error(`${m.type()}:`, m.text().slice(0, 1500)); bad++; } });
  await page.goto(`${opt('base', 'http://127.0.0.1:5391/')}playground/roofs.html?ui=0&q=${opt('q', 'ultra')}${night ? '&night=1' : ''}${opt('set', '') ? `&${opt('set', '')}` : ''}`);
  await page.waitForFunction(() => window.__roofs, null, { timeout: 60000 });
  await page.evaluate(() => window.__roofs.ready);
  for (const [k, item] of list.split(';').entries()) {
    const pose = item.includes('>') ? item.split('>').map((p, i) => (i < 2 ? p.split(',').map(Number) : Number(p))) : null, [house, view, far] = item.split(':');
    await page.evaluate(([p, h, v, f]) => { if (p) window.__roofs.look(p); else window.__roofs.look(h, v, f); window.__roofs.frame(); window.__roofs.frame(); }, [pose, house, view, far === 'far']);
    const name = pose ? `pose${k}` : [house, view, far].filter(Boolean).join('-');
    await page.screenshot({ path: join(dir, `${name}${night ? '-night' : ''}.jpg`), type: 'jpeg', quality: 90 });
  }
  console.log(JSON.stringify(await page.evaluate(() => ({ triangles: __roofs.stats, programs: __roofs.info.programs.length }))));
} finally { await browser.close(); }
process.exit(bad ? 1 : 0);
