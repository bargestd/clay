// The open buildings looked at in the full game, silent, in a browser without a window: the page's side is a module of jobs, each a set
// of views or walks that saves its own pictures (docs/screens/look/, git-ignored).
//   tools/look/turn.sh run solids node tools/solids/look.mjs --q=high --jobs=<module under the project> --run=<job>[,<job>...]
//     [--swap=<file of the project>=<another copy of it>]   (that file as the copy has it: the same walk before and after a change)
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { createServer } from 'vite';
const ROOT = new URL('../..', import.meta.url).pathname, { chromium } = createRequire(import.meta.url)('playwright');
const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
if (process.env.ACCRA_TURN !== '1') { console.error('no page opened: run it in a turn, tools/look/turn.sh run solids <command...>'); process.exit(75); }
const JOBS = arg('jobs', '/docs/screens/look/solids-jobs.js'), RUN = arg('run', '').split(','), stop = setTimeout(() => { console.log('out of time'); process.exit(1); }, +arg('most', 285) * 1000);
const [swapped, copy] = arg('swap', '=').split('=');
const swap = { name: 'swap', enforce: 'pre', load: (id) => (swapped && id.split('?')[0] === join(ROOT, swapped) ? readFileSync(copy, 'utf8') : null) };
const vite = await createServer({ root: ROOT, plugins: [swap], configFile: join(ROOT, 'tools/vite.look.config.ts'), cacheDir: 'node_modules/.vite-solids-look', logLevel: 'error', optimizeDeps: { entries: ['index.html'] }, server: { port: 0, strictPort: false, host: '127.0.0.1', hmr: false, watch: null } });
await vite.listen();
const browser = await chromium.launch({ headless: true, channel: 'chromium', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-unsafe-webgpu', '--mute-audio'] });
const t0 = Date.now(), secs = () => `${((Date.now() - t0) / 1000).toFixed(0)} s`;
let bad = 0;
try {
  for (const q of arg('q', 'high').split(',')) {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    page.on('pageerror', (e) => { bad++; console.log('page error', e.message.slice(0, 300)); });
    page.on('console', (m) => { if (m.type() === 'error' && ++bad < 8) console.log('page:', m.text().slice(0, 300), (m.location().url ?? '').replace(/^https?:\/\/[^/]+/, '')); });
    await page.goto(`http://127.0.0.1:${vite.httpServer.address().port}/tools/look/run.html?q=${q}&game=1&ui=0&qset=sounds:0,engineVoices:0,sfxVoices:0,gameTraffic:0`, { timeout: 60000 });
    await page.waitForFunction(() => window.__accra !== undefined, null, { timeout: 150000, polling: 250 });
    await page.evaluate(async (m) => { await window.__accra.ready; window.J = await import(m); }, JOBS);
    console.log(`${q}: ready, ${secs()}`);
    for (const job of RUN) { console.log(job, JSON.stringify(await page.evaluate(([j, k]) => window.J[j](k), [job, q])), secs()); }
    await page.evaluate(() => location.replace('about:blank')).catch(() => {});
    await page.close();
  }
} catch (e) { bad++; console.log('failed', String(e.message ?? e).slice(0, 900)); } finally { clearTimeout(stop); await browser.close(); await vite.close(); }
process.exit(bad ? 1 : 0);
