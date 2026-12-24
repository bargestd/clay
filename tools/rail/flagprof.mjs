// What the page does while the railway's flagman is made (src/rail/flagmen.ts, Adam's spawn kit): a CPU profile of
// the main thread from the camera's jump to 8 m from his post until 2.5 s after he shows, each busy stretch over 40 ms
// with its own and inclusive times (texSubImage2D: texture uploads; getProgramInfoLog: a program's first use; src/human:
// Adam on the page), and the biggest files downloaded under npc/ once the city was ready. On the look server.
//   node tools/rail/flagprof.mjs [--vsync] [--crossing=5]
import { launchGpuBrowser } from '../lib.mjs';
import fs from 'fs';

const opt = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => { const [k, v] = a.replace(/^--/, '').split('='); return [k, v ?? '1']; }));
const C = Number(opt.crossing ?? 5);
const browser = await launchGpuBrowser({ uncapped: !opt.vsync });
const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
const page = await ctx.newPage();
const files = [];
let counting = false;
page.on('response', async (r) => { if (!counting || !/\/npc\//.test(r.url())) return; try { const b = await r.body(); files.push([b.length, r.url().replace(/^.*\/npc\//, '')]); } catch { /* */ } });
await page.goto(`http://127.0.0.1:5271/?harness=1&q=high&qset=sounds:0,engineVoices:0,sfxVoices:0,flagmen:1`);
await page.waitForFunction(() => window.__accra !== undefined, null, { timeout: 240000, polling: 500 });
await page.evaluate(() => window.__accra.ready);
counting = true;
await page.waitForFunction(() => !!window.__accra.flagmanSites, null, { timeout: 120000, polling: 250 });
const site = await page.evaluate((c) => window.__accra.flagmanSites().find((s) => s.crossing === c), C);
const [px, py] = site.post;
const look = (d, h = 1.7) => page.evaluate(([x, y, d, h]) => window.__accra.look(x - d * 0.7071, y - d * 0.7071, h, 45, -3), [px, py, d, h]);
await look(400);
await page.evaluate(() => window.__accra.idle(90000));
await page.waitForTimeout(3000);
// (the frames, kept in the page with their start times)
await page.evaluate(() => { window.__fr = []; let last = performance.now(); const f = () => { const n = performance.now(); if (n - last > 40) window.__fr.push([last, n - last]); last = n; requestAnimationFrame(f); }; requestAnimationFrame(f); });
const cdp = await ctx.newCDPSession(page);
await cdp.send('Profiler.enable');
await cdp.send('Profiler.setSamplingInterval', { interval: 250 });
await cdp.send('Profiler.start');
const t0 = await page.evaluate(() => performance.now());
await look(8);
for (let i = 0; i < 300 && !(await page.evaluate((c) => window.__accra.flagmen().men.find((m) => m.crossing === c)?.inView, C)); i++) await page.waitForTimeout(100);
await page.waitForTimeout(2500);
const { profile } = await cdp.send('Profiler.stop');
const long = await page.evaluate(() => window.__fr);
console.log('frames over 40 ms after the jump (ms from the jump: length):', long.filter(([t]) => t > 0).map(([t, d]) => `${Math.round(t)}: ${d.toFixed(0)}`).join(', '));
const byId = new Map(profile.nodes.map((n) => [n.id, n]));
const parent = new Map();
for (const n of profile.nodes) for (const c of n.children ?? []) parent.set(c, n.id);
let t = profile.startTime;
const stamps = profile.timeDeltas.map((d) => (t += d));
const runs = []; let from = -1;
for (let i = 0; i < profile.samples.length; i++) {
  const idle = byId.get(profile.samples[i]).callFrame.functionName === '(idle)';
  if (!idle && from < 0) from = i;
  if (idle && from >= 0) { runs.push([from, i]); from = -1; }
}
const name = (n) => `${n.callFrame.functionName || '(anon)'} ${n.callFrame.url.replace(/^.*\/(src|node_modules)\//, '$1/').replace(/\?.*$/, '').replace(/\.vite-look\/deps\//, '')}:${n.callFrame.lineNumber + 1}`;
const big = runs.map(([a, b]) => [a, b, (stamps[b] - stamps[a]) / 1000]).filter((r) => r[2] > 40).sort((x, y) => y[2] - x[2]).slice(0, 6);
for (const [a, b, ms] of big.sort((x, y) => x[0] - y[0])) {
  const self = new Map(), incl = new Map();
  for (let i = a; i < b; i++) {
    const dt = profile.timeDeltas[i + 1] / 1000;
    let id = profile.samples[i];
    const k = name(byId.get(id)); self.set(k, (self.get(k) ?? 0) + dt);
    const seen = new Set();
    while (id !== undefined) { const kk = name(byId.get(id)); if (!seen.has(kk)) { seen.add(kk); incl.set(kk, (incl.get(kk) ?? 0) + dt); } id = parent.get(id); }
  }
  const top = (m, n, min) => [...m].sort((x, y) => y[1] - x[1]).filter(([, v]) => v >= min).slice(0, n).map(([k, v]) => `    ${v.toFixed(1).padStart(6)}  ${k}`).join('\n');
  console.log(`== stretch at ${((stamps[a] - profile.startTime) / 1000).toFixed(0)} ms: ${ms.toFixed(1)} ms\n  self:\n${top(self, 12, 1)}\n  inclusive (src/ only and GL):\n${top(new Map([...incl].filter(([k]) => /src\/(human|rail|npc|render)|:0$/.test(k) && !/^\((root|program|idle)/.test(k))), 22, 2)}`);
}
files.sort((a, b) => b[0] - a[0]);
console.log(`npc files after ready: ${files.length}, ${(files.reduce((s, f) => s + f[0], 0) / 1048576).toFixed(1)} MB; biggest:`);
for (const [b, u] of files.slice(0, 30)) console.log(`  ${(b / 1048576).toFixed(2).padStart(7)} MB  ${u}`);
await browser.close();
