// What the vegetation costs the main thread. Three measurements on one page, vegetation off and on interleaved
// (window.__accra.veg.setEnabled):
//   1. the game's frame callback (everything the page does a frame: its JavaScript and every WebGL call it makes),
//      timed by wrapping requestAnimationFrame before the page loads: the mean of 300 frames a round, standing still
//      and turning on the spot (a turn asks the selector for new lists every few frames; nothing streams);
//   2. the vegetation's own meters (Vegetation.stats().main): its code each frame, a request, an answer, a chunk;
//   3. with --load: the frames between "flyable" and "vegetation ready", vegetation off and on in two page loads:
//      every interval over 8.3 ms, and the longest stretch of the vegetation's own loading code.
// The page is served cross-origin isolated (VEG_ISOLATE), so performance.now() resolves 5 microseconds, not 100.
//   node tools/veg/mainprof.mjs --q=high [--poses=bench,legon-eye,...] [--rounds=4] [--load] [--qset=a:b]
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ROOT, launchGpuBrowser, waitForApp } from '../lib.mjs';
import { startVegServer } from './server.mjs';

const args = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => {
  const i = a.indexOf('=');
  return i < 0 ? [a.slice(2), '1'] : [a.slice(2, i), a.slice(i + 1)];
}));
const preset = args.q ?? 'high';
const VIEW = {
  low: { viewport: { width: 412, height: 915 }, deviceScaleFactor: 2.625, isMobile: true, hasTouch: true },
  medium: { viewport: { width: 1600, height: 900 } }, high: { viewport: { width: 1920, height: 1080 } }, ultra: { viewport: { width: 2560, height: 1440 } },
};
const all = JSON.parse(await readFile(join(ROOT, 'tools/veg/poses.json'), 'utf8'));
const want = (args.poses ?? 'bench,legon-air,airport-res-eye,legon-eye,achimota-eye').split(',');
const rounds = Number(args.rounds ?? 4);
const server = args.base ? null : await startVegServer(Number(process.env.VEG_PORT ?? 5185), { isolate: true });
const base = args.base ?? server.url;
const url = (veg) => `${base}?harness=1&q=${preset}&veg=${veg}${args.qset ? `&qset=${args.qset}` : ''}${args.extra ? `&${args.extra}` : ''}`;

/** before the page's own scripts: every animation frame callback timed, and the intervals between frames */
const INIT = () => {
  const raf = window.requestAnimationFrame.bind(window);
  const R = window.__raf = { n: 0, sum: 0, max: 0, last: 0, long: [], rec: false, t0: 0 };
  window.requestAnimationFrame = (cb) => raf((t) => {
    const a = performance.now();
    if (R.rec && R.last && a - R.last > 8.34) R.long.push([+(a - R.t0).toFixed(1), +(a - R.last).toFixed(1)]);
    R.last = a;
    cb(t);
    const d = performance.now() - a;
    R.n++; R.sum += d; if (d > R.max) R.max = d;
  });
};

const browser = await launchGpuBrowser({ uncapped: true });
const f3 = (x) => x.toFixed(3);
try {
  if (!args.load || args.frames) {
    const page = await browser.newPage(VIEW[preset]);
    page.on('pageerror', (e) => console.log('  page error:', e.message));
    await page.addInitScript(INIT);
    await page.goto(url(1));
    await waitForApp(page);
    await page.evaluate(() => window.__accra.idle(120000));
    await page.waitForTimeout(Number(args.warm ?? 20000));
    const iso = await page.evaluate(() => window.crossOriginIsolated);
    console.log(`${preset}, ${VIEW[preset].viewport.width}x${VIEW[preset].viewport.height}${args.qset ? `, qset ${args.qset}` : ''}; main thread, ms a frame (mean of ${rounds} rounds x 300 frames, uncapped); clock ${iso ? '5 us' : '100 us (not isolated)'}`);
    console.log('pose             mode   frame callback off > on (delta)      vegetation\'s own code: each frame / a request / an answer (mean, longest) / answers a frame / a chunk');
    for (const id of [...want, want[0]]) {
      const p = all.find((q) => q.id === id);
      if (!p) { console.log(`no pose ${id}`); continue; }
      await page.evaluate(([x, y, a, h, pt]) => window.__accra.look(x, y, a, h, pt), [p.x, p.y, p.agl, p.heading, p.pitch]);
      await page.evaluate(() => window.__accra.idle(120000));
      for (const mode of ['stand', 'turn']) {
        const r = await page.evaluate(async ([rounds, mode, p]) => {
          const A = window.__accra, veg = A.veg, R = window.__raf;
          const run = (n) => new Promise((res) => {
            let k = 0;
            const n0 = R.n, s0 = R.sum;
            const f = () => {
              // a turn of 0.3 degrees a frame: 36 degrees a second at 120 frames a second
              if (mode === 'turn') A.look(p.x, p.y, p.agl, p.heading + Math.sin(k * 0.02) * 40, p.pitch);
              if (++k < n) requestAnimationFrame(f); else res((R.sum - s0) / (R.n - n0));
            };
            requestAnimationFrame(f);
          });
          const out = { off: [], on: [], main: null };
          for (let k = 0; k < rounds; k++) {
            for (const on of [false, true]) {
              veg?.setEnabled(on);
              await new Promise((res) => setTimeout(res, 300));
              if (on) veg?.resetMain?.();
              out[on ? 'on' : 'off'].push(await run(300));
              if (on) out.main = A.stats().veg?.main ?? null;
            }
          }
          A.look(p.x, p.y, p.agl, p.heading, p.pitch);
          return out;
        }, [rounds, mode, p]);
        const mean = (a) => a.reduce((s, v) => s + v, 0) / a.length;
        const off = mean(r.off), on = mean(r.on), m = r.main;
        console.log(`${id.padEnd(16)} ${mode.padEnd(6)} ${f3(off)} > ${f3(on)}  (${on - off >= 0 ? '+' : ''}${f3(on - off)})   `
          + (m ? `${f3(m.frame)} / ${f3(m.request)} / ${f3(m.answer)}, ${f3(m.answerMax)} / ${m.answersPerFrame.toFixed(2)} / ${f3(m.chunk)}` : '(no meters in this build)'));
      }
    }
    await page.close();
  }
  if (args.load) {
    // the frames from flyable until the vegetation is in (and 2 s more), against the same stretch with it off
    for (const veg of [0, 1, 0, 1]) {
      const page = await browser.newPage(VIEW[preset]);
      await page.addInitScript(INIT);
      await page.goto(url(veg));
      await waitForApp(page);
      const r = await page.evaluate(async (veg) => {
        const A = window.__accra, R = window.__raf;
        R.t0 = performance.now(); R.long.length = 0; R.rec = true;
        const t0 = performance.now();
        const done = () => (veg ? !!A.veg?.ready || performance.now() - t0 > 60000 : performance.now() - t0 > 12000);
        while (!done()) await new Promise((res) => setTimeout(res, 100));
        const at = performance.now() - t0;
        await new Promise((res) => setTimeout(res, 2000));
        R.rec = false;
        return { at, long: R.long.slice(), load: A.veg?.stats().load ?? null };
      }, veg);
      const over = (ms) => r.long.filter((l) => l[1] > ms).length;
      console.log(`load, veg=${veg}: ${veg ? `ready ${(r.at / 1000).toFixed(1)} s after flyable; ` : `${(r.at / 1000).toFixed(0)} s after flyable; `}`
        + `frames over 8.3 ms: ${r.long.length}, over 16.7: ${over(16.7)}, over 33: ${over(33.3)}; longest ${Math.max(0, ...r.long.map((l) => l[1])).toFixed(1)} ms`);
      console.log(`   over 16.7 ms (at ms: length): ${r.long.filter((l) => l[1] > 16.7).map((l) => `${l[0].toFixed(0)}: ${l[1]}`).join(', ') || 'none'}`);
      if (r.load) console.log(`   the vegetation's own loading code, longest unbroken stretch on the main thread (ms): ${JSON.stringify(r.load)}`);
      await page.close();
    }
  }
} finally {
  await browser.close();
  server?.stop();
}
