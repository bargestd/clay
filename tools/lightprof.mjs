// Lighting cost at fixed poses: median uncapped frame interval (no vsync) over 240 frames, with the lighting upgrade
// off (a page with light=0) and with it on under ablation variants (window.__accra.lighting.debug(...)).
// Uncapped frame time is the trustworthy GPU cost on this machine; the WebGL timer over-reports.
//   node tools/lightprof.mjs --poses=ref-oas-w,ac-nester
//   node tools/lightprof.mjs '{"all":{},"noShadow":{"shadows":false},"noAO":{"ao":false}}' --poses=ac-air-n
//   options: --base=URL (default :5176) --q=high --qset=k:v --posefile=tools/hero/poses.json --size=1920x1080
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ROOT, launchGpuBrowser, waitForApp } from './lib.mjs';

const argv = process.argv.slice(2);
const opt = (k, d) => argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const variants = JSON.parse(argv.find((a) => !a.startsWith('--')) ?? '{"all":{},"noShadow":{"shadows":false},"noAO":{"ao":false},"noSMAA":{"smaa":false}}');
const base = opt('base', 'http://127.0.0.1:5176/');
const poses = JSON.parse(await readFile(join(ROOT, opt('posefile', 'tools/hero/poses.json')), 'utf8'));
const want = opt('poses', 'ref-oas-w,ac-nester').split(',');
const [W, H] = opt('size', '1920x1080').split('x').map(Number);
const qset = opt('qset', '');

const ROUNDS = Number(opt('rounds', 3));
async function measure(page) {
  return page.evaluate(async () => {
    await new Promise((r) => setTimeout(r, 400));
    const dt = [];
    let last = performance.now();
    await new Promise((res) => {
      let n = 0;
      const f = () => { const now = performance.now(); dt.push(now - last); last = now; if (++n < 240) requestAnimationFrame(f); else res(); };
      requestAnimationFrame(f);
    });
    dt.sort((a, b) => a - b);
    const s = window.__accra.stats();
    return { p50: dt[120], p90: dt[216], calls: s.calls, tris: s.tris, cpu: s.cpuMs.frame, rcpu: s.cpuMs.render };
  });
}

const browser = await launchGpuBrowser({ uncapped: true });
const rows = {};
try {
  for (const light of argv.includes('--skip0') ? [1] : [0, 1]) {
    const page = await browser.newPage({ viewport: { width: W, height: H } });
    page.on('pageerror', (e) => console.log('  page error:', e.message));
    await page.goto(`${base}?harness=1&m5=1&q=${opt('q', 'high')}&light=${light}${qset ? `&qset=${qset}` : ''}`);
    await waitForApp(page);
    for (const id of want) {
      const p = poses.find((x) => x.id === id);
      const h = (p.heading * Math.PI) / 180;
      await page.evaluate(([x, y, a, hd, pt]) => window.__accra.look(x, y, a, hd, pt), [p.x - Math.sin(h) * (p.back ?? 0), p.y - Math.cos(h) * (p.back ?? 0), p.agl, p.heading, p.pitch]);
      await page.evaluate(() => window.__accra.idle(90000));
      rows[id] ??= {};
      const add = (name, r) => (rows[id][name] ??= []).push(r);
      if (!light) { for (let k = 0; k < ROUNDS; k++) add('light=0', await measure(page)); continue; }
      // every variant once to compile its programs, then interleaved rounds (A B C A B C ...) so drift averages out
      const set = (o) => page.evaluate((v) => window.__accra.lighting.debug({ shadows: true, ao: true, aa: true, casters: null, ...v }), o);
      for (const v of Object.values(variants)) { await set(v); await page.waitForTimeout(800); }
      for (let k = 0; k < ROUNDS; k++) for (const [name, v] of Object.entries(variants)) { await set(v); add(name, await measure(page)); }
      await set({});
    }
    await page.close();
  }
} finally {
  await browser.close();
}
const med = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];
for (const [id, byName] of Object.entries(rows)) {
  console.log(`\n${id}`);
  for (const [name, rs] of Object.entries(byName)) {
    console.log(`  ${name.padEnd(14)} p50 ${med(rs.map((r) => r.p50)).toFixed(2).padStart(6)} ms  (rounds ${rs.map((r) => r.p50.toFixed(1)).join(' ')})  `
      + `p90 ${med(rs.map((r) => r.p90)).toFixed(2).padStart(6)} ms  cpu ${med(rs.map((r) => r.cpu)).toFixed(2)} (render ${med(rs.map((r) => r.rcpu)).toFixed(2)}) ms  `
      + `${String(rs[0].calls).padStart(5)} draws  ${(rs[0].tris / 1e6).toFixed(2)} M tris`);
  }
}
