// What the main character (src/npc/hero.ts, Quality.playerModel) costs a frame against the street's Sketchfab man in his
// place, on the game's dev server (:5199), uncapped: page loads with the game on, one arm a page, the arms in turns with
// the order reversed every other round (A B, B A, ...) so neither always pays the browser's first uses; each at the pose
// the chase camera has behind the player standing where the game put them. 1,200 frames an arm (a p99 of 240 frames is
// the third longest frame of one page). Reports per arm and round the median, p95, p99 and longest interval, the main
// thread's frame and render submission (stats().cpuMs), and the scene's draws and triangles; then the medians of rounds.
// An arm's `&copies=N` draws him N times over in his place (his mesh's instances): a cost too small to see once shows
// as the difference over N - 1 (the perf-measure skill's way).
//   node tools/heroprof.mjs [--url=http://localhost:5199/] [--rounds=4] [--q=low] [--bm=makola] [--frames=1200]
//     [--arms='him=&qset=playerModel:1;man=&qset=playerModel:0;him9=&qset=playerModel:1&copies=9']
import { launchGpuBrowser, waitForApp } from './lib.mjs';

const args = process.argv.slice(2);
const opt = (k, d) => args.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const url = opt('url', 'http://localhost:5199/');
const rounds = Number(opt('rounds', '4'));
const preset = opt('q', 'low');
const bm = opt('bm', 'makola');
const frames = Number(opt('frames', '1200'));
const arms = opt('arms', 'him=&qset=playerModel:1;man=&qset=playerModel:0').split(';').map((a) => {
  const i = a.indexOf('='), params = a.slice(i + 1), copies = Number(/&copies=(\d+)/.exec(params)?.[1] ?? 1);
  return { name: a.slice(0, i), params: params.replace(/&copies=\d+/, ''), copies };
});

const FRAMES = `async (n) => {
  const s0 = window.__accra.stats();
  const dt = [];
  let last = performance.now();
  await new Promise((res) => { let k = 0; const f = () => { const now = performance.now(); dt.push(now - last); last = now; if (++k < n) requestAnimationFrame(f); else res(); }; requestAnimationFrame(f); });
  dt.shift();
  dt.sort((a, b) => a - b);
  const q = (p) => dt[Math.min(dt.length - 1, Math.floor(dt.length * p))];
  const s = window.__accra.stats();
  return { p50: q(0.5), p95: q(0.95), p99: q(0.99), max: dt[dt.length - 1], cpu: s.cpuMs, draws: s.calls, tris: s.tris, programs: s0.programs ?? 0 };
}`;

const fmt = (n) => (typeof n === 'number' ? n.toFixed(2) : String(n));
const browser = await launchGpuBrowser({ uncapped: true });
const rows = [];
try {
  for (let r = 0; r < rounds; r++) {
    for (const arm of r % 2 ? [...arms].reverse() : arms) {
      const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
      page.on('pageerror', (e) => console.log('  page error:', e.message));
      await page.goto(`${url}?harness=1&q=${preset}&bm=${bm}&view=low&game=1${arm.params}`);
      await waitForApp(page);
      await page.waitForFunction(() => { const g = window.__accra.game; return g && g.snapshot && g.snapshot[3] === 1; }, null, { timeout: 120000, polling: 500 });
      await page.evaluate(() => window.__accra.idle(90000));
      if (arm.copies > 1) {
        const ok = await page.evaluate((n) => { const h = window.__accra.game.draw?.hero; if (!h) return false; h.mesh.geometry.instanceCount = n; return true; }, arm.copies);
        if (!ok) console.log(`  ${arm.name}: no main character to copy`);
      }
      await page.waitForTimeout(3000);
      const f = await page.evaluate(`(${FRAMES})(${frames})`);
      rows.push({ arm: arm.name, round: r, ...f });
      console.log(`round ${r} ${arm.name.padEnd(5)}: p50 ${fmt(f.p50)} p95 ${fmt(f.p95)} p99 ${fmt(f.p99)} max ${fmt(f.max)} ms; main thread ${fmt(f.cpu.frame)} (render ${fmt(f.cpu.render)}); ${f.draws} draws, ${f.tris} triangles, ${f.programs} programs`);
      await page.close();
    }
  }
  const med = (name, k) => { const v = rows.filter((x) => x.arm === name).map((x) => x[k]).sort((a, b) => a - b); return v.length % 2 ? v[v.length >> 1] : (v[v.length / 2 - 1] + v[v.length / 2]) / 2; };
  console.log('\nmedian of rounds:');
  for (const a of arms) console.log(`  ${a.name.padEnd(5)}: p50 ${fmt(med(a.name, 'p50'))} p95 ${fmt(med(a.name, 'p95'))} p99 ${fmt(med(a.name, 'p99'))} max ${fmt(med(a.name, 'max'))} ms`);
} finally {
  await browser.close();
}
