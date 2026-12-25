// node tools/fish/buttons.mjs <out folder> [--q=high] [--page=surf|shore] [--kinds=<ids, or all>] [--time=280]: every fish button of the two test pages pressed as a
// person presses it, a picture after each: playground/surf.html (swim beside a kind, the shoal, the leapers, the catch) and playground/shore.html (Fish with the rod).
// Run in a turn of the one test page: tools/look/turn.sh run fish node …
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { createServer } from 'vite';
import { launchGpuBrowser, ROOT } from '../lib.mjs';
import { giveLock, takeLock } from './kit.mjs';

const args = process.argv.slice(2), arg = (k, d) => args.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d, OUT = args.find((a) => !a.startsWith('--')), Q = arg('q', 'high'), PAGE = arg('page', 'surf');
mkdirSync(OUT, { recursive: true });
await takeLock();
const stop = setTimeout(() => { console.log('out of time'); giveLock(); process.exit(1); }, +arg('time', 280) * 1000);
const vite = await createServer({ root: ROOT, configFile: join(ROOT, `tools/vite.${PAGE}.config.ts`), cacheDir: 'node_modules/.vite-fish', logLevel: 'error', server: { port: 0, strictPort: false, host: '127.0.0.1', hmr: false, watch: null }, optimizeDeps: { entries: [`playground/${PAGE}.html`] } });
await vite.listen();
const browser = await launchGpuBrowser({ uncapped: false });
let failed = 0;
try {
  const page = await browser.newPage({ viewport: { width: 1500, height: 850 } }), wait = (s) => page.waitForTimeout(s * 1000), t0 = Date.now();
  page.on('pageerror', (e) => { failed++; console.log('page error', e.message.slice(0, 400)); });
  page.on('console', (m) => { if (m.type() === 'error') { failed++; if (failed < 8) console.log('page:', m.text().slice(0, 500)); } });
  const shoot = async (name) => { await page.screenshot({ path: join(OUT, `${name.replace(/[^a-z0-9]+/gi, '_').toLowerCase()}.jpg`), type: 'jpeg', quality: 88 }); };
  await page.goto(`http://127.0.0.1:${vite.httpServer.address().port}/playground/${PAGE}.html?q=${Q}&qset=${encodeURIComponent('sounds:0,engineVoices:0,sfxVoices:0')}`, { timeout: 60000 });
  await page.evaluate((k) => window[k].ready, PAGE === 'surf' ? '__surf' : '__shore');
  await wait(3);
  console.log(`ready in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  if (PAGE === 'surf') {
    const pick = page.locator('select', { has: page.locator('option', { hasText: 'Swim beside' }) }), all = await pick.locator('option').evaluateAll((l) => l.map((o) => o.value).filter(Boolean)), kinds = arg('kinds', 'all') === 'all' ? all : arg('kinds', '').split(',');
    console.log(`${all.length} to swim beside: ${all.join(' ')}`);
    for (const k of kinds) { await pick.selectOption(k); await wait(2.6); await shoot(`beside ${k}`); }
    for (const [name, after] of [['Shoal', 2.6], ['Mullet', 2.9], ['Dolphinfish', 3.1], ['The catch', 2.6]]) { await page.getByRole('button', { name, exact: true }).click(); await wait(after); await shoot(name); console.log('pressed', name); }
  } else {
    const does = () => page.evaluate(() => JSON.stringify(window.__shore.angle.now()));
    for (const name of ['From the beach', 'From a rock', 'From a jetty', 'In a canoe', 'On the fishing boat', 'By the lagoon']) {
      const b = page.getByRole('button', { name, exact: true }).first();
      await b.scrollIntoViewIfNeeded(); await b.click();
      for (let i = 0; i < 60 && !(await page.evaluate(() => (window.__shore.angle.now()?.does ?? 0) > 0)); i++) await wait(0.5);
      await wait(5); await shoot(name); console.log('pressed', name, await does());
    }
    await page.getByRole('button', { name: 'Back to flying', exact: true }).first().click(); await wait(1.5); await shoot('Back to flying'); console.log('pressed Back to flying', await does());
  }
} catch (e) { console.log('failed', e.message.slice(0, 1200)); failed++; } finally {
  clearTimeout(stop);
  for (const p of browser.contexts().flatMap((c) => c.pages())) await p.evaluate(() => location.replace('about:blank')).catch(() => {});
  await browser.close(); await vite.close(); giveLock();
}
process.exit(failed ? 1 : 0);
