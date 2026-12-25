// The person in the water in the FULL game at Labadi, with the city round them, silent, in a browser without a window (tools/swim/swimgame.ts does it in the page).
//   tools/swim/withpage.sh node tools/swim/swimgame.mjs [--q=high] [--night] [--limit=280] <act:view@s,view@s> [...] [lagoon:<act>:view@s,...]
//   acts: tread calm fast under stand wade dive canoe ski; views: game side left front back over far under. Pictures: docs/screens/look/swim/g_<preset>_<act>_<view><s>.jpg
//   --see: nobody in it, the city's inland waters themselves from places of their own (name:x,y,z over the ground,heading,pitch): docs/screens/look/swim-waters/
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { createServer } from 'vite';
import { ROOT } from '../lib.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
const args = process.argv.slice(2), arg = (k, d) => args.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
if (process.env.ACCRA_TURN !== '1') { console.error('no page opened: run it in a turn, tools/swim/withpage.sh <command...>'); process.exit(75); }
const Q = arg('q', 'high'), NIGHT = args.includes('--night'), SEE = args.includes('--see'), JOBS = args.filter((a) => !a.startsWith('--'));
mkdirSync(join(ROOT, 'docs/screens/look/swim'), { recursive: true });
const stop = setTimeout(() => { console.log('out of time'); process.exit(1); }, +arg('limit', 280) * 1000);
const vite = await createServer({ root: ROOT, configFile: join(ROOT, 'tools/vite.look.config.ts'), cacheDir: 'node_modules/.vite-swim-game', logLevel: 'error', server: { port: 0, strictPort: false, host: '127.0.0.1', hmr: false, watch: null } });
await vite.listen();
const browser = await chromium.launch({ headless: true, channel: 'chromium', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-unsafe-webgpu', '--mute-audio'] });
let bad = 0;
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } }), t0 = Date.now(), secs = () => ((Date.now() - t0) / 1000).toFixed(0);
  page.on('pageerror', (e) => { bad++; console.log('page error', e.message.slice(0, 400)); });
  page.on('console', (m) => { if (m.type() === 'error' && ++bad < 10) console.log('page:', m.text().slice(0, 500)); });
  await page.goto(`http://127.0.0.1:${vite.httpServer.address().port}/?q=${Q}${SEE ? '' : '&game=1'}&ui=0&qset=sounds:0,engineVoices:0,sfxVoices:0#@5.5570,-0.1410,40,165,-20`, { timeout: 60000 });
  await page.waitForFunction(() => window.__accra !== undefined, null, { timeout: 150000, polling: 250 });
  if (SEE) {
    const views = JOBS.map((j) => { const [n, v] = j.split(':'); return [n, ...v.split(',').map(Number)]; });
    console.log(JSON.stringify(await page.evaluate(async (vs) => { await __accra.ready; const L = await import('/tools/look/ring.ts'); return L.shoot('swim-waters', vs.map(([n, x, y, z, h, p]) => L.at(n, x, y, z, h, p))); }, views)));
    JOBS.length = 0;
  } else await page.evaluate(async () => { window.G = await import('/tools/swim/swimgame.ts'); await G.ready(); });
  if (NIGHT) await page.evaluate(async () => { __accra.setNight(true); await new Promise((r) => setTimeout(r, 4000)); });
  console.log(`${Q}${NIGHT ? ' at night' : ''}: ready in ${secs()} s`);
  for (const job of JOBS) {
    const l = job.startsWith('lagoon:'), [id, v] = (l ? job.slice(7) : job).split(':'), views = (v ?? 'side@2').split(',').map((s) => { const [n, t] = s.split('@'); return [n, +t]; });
    console.log(`${secs()} s ${job}`, JSON.stringify(await page.evaluate(([p, id, v, l]) => G.act(p, id, v, l), [`g_${Q}${NIGHT ? 'n' : ''}_${l ? 'lagoon_' : ''}`, id, views, l])));
  }
} catch (e) { bad++; console.log('failed', String(e.message ?? e).slice(0, 900)); } finally {
  clearTimeout(stop);
  for (const p of browser.contexts().flatMap((c) => c.pages())) await p.evaluate(() => location.replace('about:blank')).catch(() => {});
  await browser.close(); await vite.close();
}
process.exit(bad ? 1 : 0);
