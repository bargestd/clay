// The shops' insides shot on their own page (playground/shops.html) by a dev server of its own that stops with it.
//   node tools/trade/shops/look.mjs <outdir> <name>:<k=v&k=v>[ <name>:...]     or --ring for the whole ring
//   node tools/trade/shops/look.mjs <outdir> --pieces [name ...] [--mid]   the street-front pieces, each from seven sides
import { mkdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createServer } from 'vite';
import { ROOT, launchGpuBrowser } from '../../lib.mjs';
const [dir, ...want] = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const W = Number(process.argv.find((a) => a.startsWith('--w='))?.slice(4) ?? 1280), H = Math.round(W * 0.6);
let shots = want.map((s) => { const i = s.indexOf(':'); return [s.slice(0, i), s.slice(i + 1)]; });
const PIECES = process.argv.includes('--pieces'), MID = process.argv.includes('--mid');
if (process.argv.includes('--ring')) {
  shots = [];
  ['provisions', 'phones', 'cosmetics', 'clothes', 'shoes', 'fabric'].forEach((n, k) => shots.push(
    [`${n}-1near`, `kind=${k}&dist=2.4&look=1.3`], [`${n}-2front`, `kind=${k}&dist=5`], [`${n}-3slant`, `kind=${k}&dist=4.5&turn=48`], [`${n}-4night`, `kind=${k}&dist=5.5&time=21&turn=-20`]));
  shots.push(['all-5far', 'kind=-1&dist=24&at=4&fov=40'], ['all-6far60', 'kind=-1&dist=60&at=4&fov=30'], ['all-7street', 'kind=-1&dist=14&turn=62&at=3'], ['all-8night', 'kind=-1&dist=16&turn=35&at=4&time=20.5'],
    ['all-9sun', 'kind=-1&dist=9&at=3&time=8.5&turn=-15'], ['all-aabove', 'kind=-1&dist=12&at=3&eye=9'], ['half-empty', 'kind=-1&dist=9&at=2&stock=0.4'], ['recess', 'kind=-1&dist=6&at=10&turn=30']);
}
await mkdir(dir, { recursive: true });
const server = await createServer({ root: ROOT, configFile: join(ROOT, 'vite.config.ts'), cacheDir: 'node_modules/.vite-shops', logLevel: 'error', server: { port: 5397, strictPort: true, host: '127.0.0.1', hmr: false }, optimizeDeps: { include: ['three'], noDiscovery: true, entries: [] } });
await server.listen();
let bad = 0;
const browser = await launchGpuBrowser();
try {
  const page = await browser.newPage({ viewport: { width: W, height: H } });
  page.on('response', (r) => { if (r.status() >= 400 && !r.url().includes('favicon')) console.error(r.status(), r.url()); });
  page.on('pageerror', (e) => { console.error('page error:', e.message); bad++; });
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !(m.text().includes('404') && m.location().url.includes('favicon'))) { console.error(`${m.type()}:`, m.text().slice(0, 1500)); bad++; } });
  if (PIECES) {
    const names = want.length ? want : JSON.parse(await readFile(join(ROOT, 'pipeline/cache/trade/shops/pieces.json'), 'utf8')).map((p) => p.name);
    for (const n of names) {
      await page.goto(`http://127.0.0.1:5397/playground/shops.html?pieces=${n}${MID ? '&mid=1' : ''}`);
      await page.waitForFunction(() => window.__pieces, null, { timeout: 60000 });
      for (const [v, yaw, pitch, k] of [['1front', 0, 8, 1], ['2left', 50, 15, 1], ['3side', 90, 8, 1], ['4back', 180, 12, 1], ['5high', -30, 50, 1], ['6low', -35, -20, 1], ['7close', 20, 22, 0.5]]) {
        await page.evaluate((a) => window.__pieces.view(...a), [yaw, pitch, k]);
        await page.screenshot({ path: join(dir, `${n}${MID ? '-mid' : ''}-${v}.jpg`), type: 'jpeg', quality: 90 });
      }
    }
    shots = [];
    console.log(names.length, 'pieces');
  } else {
  await page.goto('http://127.0.0.1:5397/playground/shops.html?ui=0' + (process.argv.includes('--fronts') ? '&fronts=1' : ''));
  await page.waitForFunction(() => window.__shops, null, { timeout: 60000 });
  console.log('GPU bytes', await page.evaluate(() => window.__shops.ready));
  const base = await page.evaluate(() => ({ kind: -1, stock: 0.9, time: 11, dist: 7, turn: 0, depth: 3.2, seed: 1, lod: 2, at: 3, eye: 1.65, fov: 50, look: 1.35, lit: 1 }));
  for (const [n, q] of shots) {
    const v = { ...base, ...Object.fromEntries([...new URLSearchParams(q)].map(([k, x]) => [k, Number(x)])) };
    await page.evaluate((x) => { window.__shops.set(x); window.__shops.draw(); }, v);
    await page.screenshot({ path: join(dir, `${n}.jpg`), type: 'jpeg', quality: 90 });
  }
  console.log(shots.length, 'shots');
  }
} finally { await browser.close(); await server.close(); }
process.exit(bad ? 1 : 0);
