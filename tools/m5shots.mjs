// M5 working screenshots: named poses (tools/m5poses.json, lat/lon -> local metres) and bookmarks, against any running
// server, on the real GPU. Does not build, does not touch :4173 or dist/.
//   node tools/m5shots.mjs --out=m5-wip --poses=nima-air,makola-kojo      (starts its own vite dev server on :5175)
//   node tools/m5shots.mjs --out=m5-wip --bm=makola:low,legon:overview --m5=0   (flag off: the M4 look, for comparison)
//   options: --base=URL (use a running server instead) --q=high|low --size=1600x900 --night --qset=a:b --wait=ms --stats
//            --posefile=tools/hero/poses.json (authored-street poses) --hero=0|1 (authored buildings on or off)
//            --flyable (print the time to flyable under 25 Mbit/s / 40 ms throttling with a cold cache; with no poses it only does that)
import { spawn } from 'node:child_process';
import { mkdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ROOT, launchGpuBrowser } from './lib.mjs';

const args = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => {
  const [k, v] = a.slice(2).split('=');
  return [k, v ?? '1'];
}));
const PORT = Number(args.port ?? 5175);
let server = null;
async function startServer() {
  const proc = spawn(join(ROOT, 'node_modules/.bin/vite'), ['--port', String(PORT), '--host', '127.0.0.1', '--strictPort'], { cwd: ROOT, stdio: 'ignore' });
  const url = `http://127.0.0.1:${PORT}/`;
  for (let i = 0; i < 150; i++) {
    try { if ((await fetch(url)).ok) return { url, stop: () => proc.kill() }; } catch { /* not up yet */ }
    await new Promise((r) => setTimeout(r, 200));
  }
  proc.kill();
  throw new Error('vite did not start');
}
if (!args.base) server = await startServer();
const base = args.base ?? server.url;
const out = args.out ?? 'm5-wip';
const [W, H] = (args.size ?? '1600x900').split('x').map(Number);
const m5 = args.m5 ?? '1';
const poses = JSON.parse(await readFile(join(ROOT, args.posefile ?? 'tools/m5poses.json'), 'utf8'));
const want = args.poses ? args.poses.split(',') : args.bm || args.flyable ? [] : poses.map((p) => p.id);
const bms = args.bm ? args.bm.split(',').map((s) => s.split(':')) : [];

const outDir = join(ROOT, 'docs/screens', out);
await mkdir(outDir, { recursive: true });
const browser = await launchGpuBrowser();
try {
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  page.on('console', (m) => { if (m.type() === 'error') console.error('  console error:', m.text().slice(0, 300)); });
  page.on('pageerror', (e) => console.error('  page error:', e.message));
  const q = `?harness=1&q=${args.q ?? 'high'}&m5=${m5}${args.night ? '&night=1' : ''}${args.qset ? '&qset=' + args.qset : ''}${args.hero ? '&hero=' + args.hero : ''}`;
  let cdp = null;
  if (args.flyable) {
    cdp = await page.context().newCDPSession(page);
    await cdp.send('Network.enable');
    await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
    await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 40, downloadThroughput: 25e6 / 8, uploadThroughput: 5e6 / 8 });
  }
  await page.goto(base + q);
  await page.waitForFunction(() => window.__accra !== undefined, null, { timeout: 180000, polling: 250 });
  await page.evaluate(() => window.__accra.ready);
  console.log(`GPU: ${await page.evaluate(() => window.__accra.gpu)}`);
  if (args.flyable) {
    const ms = await page.evaluate(() => window.__accra.flyableMs);
    const st = await page.evaluate(() => window.__accra.stats());
    console.log(`flyable ${(ms / 1000).toFixed(2)} s  (${args.qset ?? 'default quality'}, m5=${m5})  buildings ${st.buildings}, gen ${st.layers.buildings.genMsAvg.toFixed(1)} ms/chunk, chunks ${st.layers.buildings.ready}`);
    await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
  }
  const shoot = async (file, fn, arg) => {
    const t0 = Date.now();
    await page.evaluate(fn, arg);
    const ok = await page.evaluate(() => window.__accra.idle(120000));
    await page.waitForTimeout(Number(args.wait ?? 500));
    await page.screenshot({ path: file, type: 'jpeg', quality: 88 });
    const s = await page.evaluate(() => window.__accra.stats());
    console.log(`${file.replace(ROOT, '')}  ${ok ? '' : '(idle timeout) '}${((Date.now() - t0) / 1000).toFixed(1)}s  ${s.buildings} bldgs, ${s.calls} draws, ${(s.tris / 1e6).toFixed(2)} M tris, ${s.gpuMemMB.toFixed(0)} MB`
      + (args.stats ? `  gen ${s.layers.buildings.genMsAvg.toFixed(1)} ms/chunk` : ''));
  };
  for (const id of want) {
    const p = poses.find((x) => x.id === id);
    if (!p) { console.error('no pose', id); continue; }
    const h = (p.heading * Math.PI) / 180;
    const x = p.x - Math.sin(h) * (p.back ?? 0), y = p.y - Math.cos(h) * (p.back ?? 0);
    await shoot(join(outDir, `${id}.jpg`), ([x, y, agl, hd, pt]) => window.__accra.look(x, y, agl, hd, pt), [x, y, p.agl, p.heading, p.pitch]);
  }
  for (const [id, view] of bms) {
    await shoot(join(outDir, `bm-${id}-${view ?? 'overview'}.jpg`), ([i, v]) => window.__accra.goto(i, v), [id, view ?? 'overview']);
  }
} finally {
  await browser.close();
  server?.stop();
}
