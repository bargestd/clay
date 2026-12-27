// What the game (src/game, `?game=1`, Quality.game) costs a frame, against its dev server (tools/vite.game.config.ts,
// :5199), uncapped: page loads with the game on and off in turns (on, off, on, off ...), each at the same street pose:
// with the game on, the pose the chase camera has behind the player standing where the game put them; with it off, the
// free camera put there. Reports per round the median, p99 and longest uncapped frame interval over 240 frames, the
// game's own update on the main thread (GameMode.update, timed in the page), and the worker's step and collision
// numbers; then, with the game on, 8 s of driving (frame intervals, the update, the longest gap between snapshots).
// --b=<url params>: the other rounds are the game on with these too, instead of the game off (an A/B of a game
// feature through its Quality field: --b='&qset=gameTraffic:0'). Each round also reads the street-life worker's step.
// The arms take turns at going first (on, off; off, on; ...): the page that goes first pays first uses of its own, and a
// fixed order once read as 0.5 ms of p99 that was not there (31 Oct 2026, the main character on Low); --bfirst starts
// with the other arm. --frames=N: frames a page (240; a p99 of 240 is the third longest frame of one page, so a p99 to
// compare wants 1,200, as tools/heroprof.mjs takes).
//   node tools/gameprof.mjs [--url=http://localhost:5199/] [--rounds=3] [--bm=makola] [--q=high] [--b=&qset=k:v] [--frames=240]
import { launchGpuBrowser, waitForApp } from './lib.mjs';

const args = process.argv.slice(2);
const opt = (k, d) => args.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const url = opt('url', 'http://localhost:5199/');
const rounds = Number(opt('rounds', '3'));
const bm = opt('bm', 'makola');
const preset = opt('q', 'high');
const bParams = opt('b', '');
const bFirst = args.includes('--bfirst');
const frames = Number(opt('frames', '240'));

/** n frames: sorted intervals, and the game's update time over them (ms a frame) */
const FRAMES = `async (n) => {
  const g = window.__accra.game;
  let up = 0;
  if (g) { const orig = g.update.bind(g); g.update = (dt) => { const t = performance.now(); orig(dt); up += performance.now() - t; }; g.__orig = orig; }
  const dt = [];
  let last = performance.now();
  await new Promise((res) => { let k = 0; const f = () => { const now = performance.now(); dt.push(now - last); last = now; if (++k < n) requestAnimationFrame(f); else res(); }; requestAnimationFrame(f); });
  if (g) g.update = g.__orig;
  dt.shift();
  dt.sort((a, b) => a - b);
  return { p50: dt[dt.length >> 1], p99: dt[Math.floor(dt.length * 0.99)], max: dt[dt.length - 1], update: g ? up / n : 0, cpu: window.__accra.stats().cpuMs };
}`;

const fmt = (n) => (n ?? 0).toFixed(2); // (a kind of collision job that never ran has no time)
const browser = await launchGpuBrowser({ uncapped: true });
let pose = null;
const rows = [];
try {
  for (let r = 0; r < rounds; r++) {
    for (const on of (r % 2 === 1) !== bFirst ? [false, true] : [true, false]) {
      const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
      page.on('pageerror', (e) => console.log('  page error:', e.message));
      await page.goto(`${url}?harness=1&q=${preset}&bm=${bm}&view=low${on ? '&game=1' : bParams ? `&game=1${bParams}` : ''}`);
      await waitForApp(page);
      if (on || bParams) {
        // the player standing, the chase camera behind them; its pose kept for the rounds without the game
        await page.waitForFunction(() => { const g = window.__accra.game; return g && g.snapshot && g.snapshot[3] === 1; }, null, { timeout: 120000, polling: 500 });
        await page.evaluate(() => window.__accra.idle(90000));
        await page.waitForTimeout(3000);
        const p = await page.evaluate(() => {
          const i = window.__accra.game.shared.input, x = i[11], y = -i[13], h = i[12];
          return { x, y, agl: h - window.__accra.groundAt(x, y), heading: (Math.atan2(i[15], -i[17]) * 180) / Math.PI, pitch: (Math.asin(i[16]) * 180) / Math.PI };
        });
        pose ??= p;
      } else {
        await page.evaluate((p) => window.__accra.look(p.x, p.y, p.agl, p.heading, p.pitch), pose);
        await page.evaluate(() => window.__accra.idle(90000));
        await page.waitForTimeout(3000);
      }
      const f = await page.evaluate(`(${FRAMES})(${frames})`);
      const row = { round: r, game: on, ...f };
      row.lifeStep = await page.evaluate(() => window.__accra.stats().life?.stepMs ?? 0);
      if (on || bParams) {
        row.worker = await page.evaluate(() => { const s = window.__accra.game.stats; return { stepMs: s.stepMs, buildMs: s.buildMs, buildMax: s.buildMax, applyMs: s.applyMs, applyMax: s.applyMax, colliders: s.colliders }; });
        // driving: a car, W held 8 s
        await page.evaluate(() => window.__accra.game.press(1024));
        await page.waitForFunction(() => window.__accra.game.snapshot[3] === 2, null, { timeout: 20000, polling: 200 });
        row.drive = await page.evaluate(async () => {
          const g = window.__accra.game, key = (down) => window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code: 'KeyW' }));
          let up = 0, gap = 0, lastT = performance.now(), lastS = g.snapshot[0];
          const orig = g.update.bind(g);
          g.update = (dt) => { const t = performance.now(); orig(dt); up += performance.now() - t; if (g.snapshot[0] !== lastS) { gap = Math.max(gap, t - lastT); lastT = t; lastS = g.snapshot[0]; } };
          key(true);
          const dt = [];
          let last = performance.now();
          const t0 = last;
          await new Promise((res) => { const f = () => { const now = performance.now(); dt.push(now - last); last = now; if (now - t0 < 8000) requestAnimationFrame(f); else res(); }; requestAnimationFrame(f); });
          key(false);
          g.update = orig;
          dt.shift();
          const n = dt.length;
          dt.sort((a, b) => a - b);
          return { frames: n, p50: dt[n >> 1], p99: dt[Math.floor(n * 0.99)], max: dt[n - 1], update: up / n, snapGap: gap, kmh: Math.abs(g.snapshot[12]) * 3.6, applyMax: g.stats.applyMax };
        });
      }
      rows.push(row);
      console.log(`round ${r} game ${on ? 'on ' : bParams ? 'B  ' : 'off'}: p50 ${fmt(f.p50)} p99 ${fmt(f.p99)} max ${fmt(f.max)} ms; main-thread frame ${fmt(f.cpu.frame)}${on || bParams ? `, game update ${fmt(f.update)}` : ''} ms; street-life step ${row.lifeStep.toFixed(3)} ms`
        + (row.worker ? `\n    worker: step ${row.worker.stepMs.toFixed(3)} ms, collision jobs ${row.worker.buildMs.map(fmt).join(' + ')} ms (max ${fmt(row.worker.buildMax)}), into the world ${fmt(row.worker.applyMs)} (max ${fmt(row.worker.applyMax)}), ${row.worker.colliders} colliders` : '')
        + (row.drive ? `\n    driving 8 s: p50 ${fmt(row.drive.p50)} p99 ${fmt(row.drive.p99)} max ${fmt(row.drive.max)} ms over ${row.drive.frames} frames; game update ${fmt(row.drive.update)} ms; longest gap between snapshots ${fmt(row.drive.snapGap)} ms; ${row.drive.kmh.toFixed(0)} km/h; into the world max ${fmt(row.drive.applyMax)}` : ''));
      await page.close();
    }
  }
  const med = (on, k) => { const v = rows.filter((x) => x.game === on).map((x) => x[k]).sort((a, b) => a - b); return v[v.length >> 1]; };
  console.log(`\npose ${JSON.stringify(Object.fromEntries(Object.entries(pose).map(([k, v]) => [k, +v.toFixed(1)])))}`);
  const b = bParams ? 'B' : 'off';
  console.log(`median of rounds: p50 ${b} ${fmt(med(false, 'p50'))} -> on ${fmt(med(true, 'p50'))} ms; p99 ${b} ${fmt(med(false, 'p99'))} -> on ${fmt(med(true, 'p99'))} ms; game update ${fmt(med(true, 'update'))} ms a frame`
    + `; street-life step ${b} ${med(false, 'lifeStep').toFixed(3)} -> on ${med(true, 'lifeStep').toFixed(3)} ms`);
} finally {
  await browser.close();
}
