// Pictures of a playground's scenes from a headless GPU Chromium (the Browser pane stops drawing while hidden, so
// checks run here): each scene chosen, run for a while, photographed, its read-out table and the stats line printed,
// and any console error reported.
//
//   node engine/physics/tools/shots.mjs [--page=impact] [--url=http://127.0.0.1:5201] [--out=dir] [--wait=4]
//        [--only=Stack,Wall] [--w=1280 --h=800]
// Pictures go to --out (default: a temporary folder); they stay out of git.
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { launchGpuBrowser } from '../../../tools/lib.mjs';

const arg = (k, d) => (process.argv.find((a) => a.startsWith(`--${k}=`)) ?? `=${d}`).split('=').slice(1).join('=');
const page = arg('page', 'impact');
const base = arg('url', 'http://127.0.0.1:5201');
const out = arg('out', join(tmpdir(), `physics-shots-${page}`));
const wait = Number(arg('wait', 4));
const only = arg('only', '') ? arg('only', '').split(',') : null;
const W = Number(arg('w', 1280)), Hh = Number(arg('h', 800));
mkdirSync(out, { recursive: true });

const browser = await launchGpuBrowser();
const ctx = await browser.newContext({ viewport: { width: W, height: Hh }, deviceScaleFactor: 1 });
const tab = await ctx.newPage();
const errors = [];
tab.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
tab.on('pageerror', (e) => errors.push(String(e)));
await tab.goto(`${base}/engine/physics/playground/${page}.html`);
await tab.waitForFunction(() => window.__pg !== undefined, null, { timeout: 60000 });
const scenes = await tab.evaluate(() => window.__pg.scenes);
for (const name of scenes) {
  if (only && !only.includes(name)) continue;
  await tab.evaluate((n) => window.__pg.choose(n), name);
  await tab.waitForTimeout(wait * 1000);
  const file = join(out, `${name.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}.png`);
  await tab.screenshot({ path: file });
  const table = await tab.evaluate(() => window.__pg.table());
  const stats = await tab.evaluate(() => document.querySelector('.pp-stats')?.textContent ?? '');
  console.log(`\n== ${name}: ${file}\n   ${stats}`);
  for (const r of table) console.log('   ' + r.join(' | '));
}
if (errors.length) console.log('\nconsole errors:\n' + errors.join('\n'));
await browser.close();
