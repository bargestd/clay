// What a tree costs to draw, one kind against another (Kobina, 11 Dec 2026: "what does one full tree of ours (let's
// call it Eden Tree) cost vs spiderbench"): the plant playground (tools/veg/plants.html) draws an N x N field of each
// variant (?field=N, no shadows, no panel; ?sync=1 a pixel read back each frame, so the frame waits for the GPU and
// its interval is what it cost to draw, the read-back's own few hundredths of a ms in every variant alike), on the real GPU with no frame cap; the median and p99 frame interval over
// 240 frames after the page settles, in interleaved rounds (A B C, A B C, ...) so the machine's drift falls on all of
// them; and what the frame drew (renderer.info: draws, triangles).
//   node tools/veg/plantcost.mjs [--n=8] [--rounds=3] [--size=1400x900] --v="name=query|name=query|..."
// e.g. --v="eden near=preset=accra_mango&mode=near|spider=subject=game:0:6"
import { launchGpuBrowser } from '../lib.mjs';
import { startVegServer } from './server.mjs';

const args = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => {
  const i = a.indexOf('=');
  return i < 0 ? [a.slice(2), '1'] : [a.slice(2, i), a.slice(i + 1)];
}));
const n = Number(args.n ?? 8), rounds = Number(args.rounds ?? 3), frames = 240;
const [W, H] = (args.size ?? '1400x900').split('x').map(Number);
const variants = args.v.split('|').map((s) => { const i = s.indexOf('='); return { name: s.slice(0, i), qs: s.slice(i + 1) }; });
const server = args.base ? null : await startVegServer(Number(process.env.VEG_PORT ?? 5209));
const base = args.base ?? server.url;
const browser = await launchGpuBrowser({ uncapped: true });
const res = Object.fromEntries(variants.map((v) => [v.name, { p50: [], p99: [], calls: 0, tris: 0 }]));
const med = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];
try {
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => console.error('  page error:', e.message));
  for (let r = 0; r < rounds; r++) {
    for (const v of variants) {
      await page.goto(`${base}tools/veg/plants.html?${v.qs}&field=${n}&panel=0&shadow=0&sync=1&t=1`);
      await page.waitForFunction(() => window.__plantsReady === true, null, { timeout: 180000, polling: 200 });
      await page.waitForTimeout(3000);
      const m = await page.evaluate((frames) => new Promise((done) => {
        const t = []; let last = performance.now();
        const step = (now) => { t.push(now - last); last = now; if (t.length < frames) requestAnimationFrame(step); else {
          const s = [...t].sort((a, b) => a - b), info = window.__plants.renderer.info.render;
          done({ p50: s[Math.floor(s.length / 2)], p99: s[Math.floor(s.length * 0.99)], calls: info.calls, tris: info.triangles });
        } };
        requestAnimationFrame((now) => { last = now; requestAnimationFrame(step); });
      }), frames);
      const o = res[v.name];
      o.p50.push(m.p50); o.p99.push(m.p99); o.calls = m.calls; o.tris = m.tris;
      console.error(`round ${r + 1} ${v.name}: ${m.p50.toFixed(2)} ms (p99 ${m.p99.toFixed(2)}), ${m.calls} draws, ${m.tris.toLocaleString()} tris`);
    }
  }
} finally {
  await browser.close();
  server?.stop();
}
console.log(`\n${n * n} trees a field, ${W}x${H}, uncapped, median of ${rounds} rounds x ${frames} frames`);
for (const [k, o] of Object.entries(res)) console.log(`${k.padEnd(22)} ${med(o.p50).toFixed(2)} ms   p99 ${med(o.p99).toFixed(2)} ms   ${o.calls} draws   ${o.tris.toLocaleString()} tris`);
