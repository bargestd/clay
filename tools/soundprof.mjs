// What the engines, impacts and voices (src/sound/mixer.ts; Quality.engineVoices, sfxVoices) cost a frame: a copy of
// tools/gameprof.mjs (its rounds, poses, driving and read-outs as they are) whose B arm is the same page with them off
// (--b, by default &qset=engineVoices:0&qset=sfxVoices:0), and which clicks each page first (sound starts on a press)
// and waits for the mixer, then says how many engines and one-shots sounded. Against the sound session's dev server.
//   node tools/soundprof.mjs [--url=http://localhost:5203/] [--rounds=3] [--bm=makola] [--q=high] [--b=&qset=k:v] [--bfirst]
import { launchGpuBrowser, waitForApp } from './lib.mjs';

const args = process.argv.slice(2);
const opt = (k, d) => args.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const url = opt('url', 'http://localhost:5203/');
const rounds = Number(opt('rounds', '3'));
const bm = opt('bm', 'makola');
const preset = opt('q', 'high');
const bParams = opt('b', '&qset=engineVoices:0&qset=sfxVoices:0');
const bFirst = args.includes('--bfirst');

/** 240 frames: sorted intervals, and the game's update time over them (ms a frame) */
const FRAMES = `async () => {
  const g = window.__accra.game;
  let up = 0;
  if (g) { const orig = g.update.bind(g); g.update = (dt) => { const t = performance.now(); orig(dt); up += performance.now() - t; }; g.__orig = orig; }
  const dt = [];
  let last = performance.now();
  await new Promise((res) => { let n = 0; const f = () => { const now = performance.now(); dt.push(now - last); last = now; if (++n < 240) requestAnimationFrame(f); else res(); }; requestAnimationFrame(f); });
  if (g) g.update = g.__orig;
  dt.shift();
  dt.sort((a, b) => a - b);
  return { p50: dt[dt.length >> 1], p99: dt[Math.floor(dt.length * 0.99)], max: dt[dt.length - 1], update: g ? up / 240 : 0, cpu: window.__accra.stats().cpuMs };
}`;

const fmt = (n) => n.toFixed(2);
const browser = await launchGpuBrowser({ uncapped: true });
let pose = null;
const rows = [];
try {
  for (let r = 0; r < rounds; r++) {
    for (const on of bFirst ? [false, true] : [true, false]) {
      const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
      page.on('pageerror', (e) => console.log('  page error:', e.message));
      await page.goto(`${url}?harness=1&q=${preset}&bm=${bm}&view=low${on ? '&game=1' : bParams ? `&game=1${bParams}` : ''}`);
      await waitForApp(page);
      // (sound starts on a press: with it on, the mixer running before anything is measured)
      await page.mouse.click(960, 540);
      if (on) await page.waitForFunction(() => window.__accra.mixer?.live === true, null, { timeout: 30000, polling: 200 });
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
      const f = await page.evaluate(`(${FRAMES})()`);
      const row = { round: r, game: on, ...f };
      row.lifeStep = await page.evaluate(() => window.__accra.stats().life?.stepMs ?? 0);
      row.mix = await page.evaluate(async () => { const m = window.__accra.mixer; if (!m) return null; m.poll(); await new Promise((r) => setTimeout(r, 150)); return { engines: m.engines, shots: m.shots }; });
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
      console.log(`round ${r} sound ${on ? 'on ' : bParams ? 'off' : 'off'}${row.mix ? ` (${row.mix.engines} engines, ${row.mix.shots} one-shots)` : ''}: p50 ${fmt(f.p50)} p99 ${fmt(f.p99)} max ${fmt(f.max)} ms; main-thread frame ${fmt(f.cpu.frame)}${on || bParams ? `, game update ${fmt(f.update)}` : ''} ms; street-life step ${row.lifeStep.toFixed(3)} ms`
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
