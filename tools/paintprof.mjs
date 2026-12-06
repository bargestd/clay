// What the road markings' close look costs (src/render/fade.ts `markings`, roadMaterial.ts paintOn): one page, the
// look switched live between rounds by its row of the fade table (near and far 0 = off), interleaved, uncapped.
// The grounds session's test lines at jn_a are laid first (docs/screens/look/gd-marks-views.js lay(), git-ignored;
// skipped if missing). node tools/paintprof.mjs [high|medium|ultra] [--size=1600x900] [--dpr=1.75]
import { launchGpuBrowser, waitForApp } from './lib.mjs';
const q = process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : 'high';
const arg = (k, d) => (process.argv.find((a) => a.startsWith(`--${k}=`)) ?? `=${d}`).split('=')[1];
const [W, H] = arg('size', '1600x900').split('x').map(Number), dpr = Number(arg('dpr', '1'));
const browser = await launchGpuBrowser({ uncapped: true });
const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: dpr });
await page.goto(`http://localhost:5271/?harness=1&q=${q}&qset=sounds:0,engineVoices:0,sfxVoices:0,traffic:0,people:0`);
await waitForApp(page);
const laid = await page.evaluate(async () => {
  try { const M = await import('/docs/screens/look/gd-marks-views.js'); return await M.lay(); } catch (e) { return 'not laid: ' + e.message; }
});
console.log('test lines', laid);
// jn_a: forward along 37.4 deg from (2110.4, -6142.3)
const O = [2110.4, -6142.3], hd = 37.4, r = hd * Math.PI / 180, F = [Math.sin(r), Math.cos(r)], R = [Math.cos(r), -Math.sin(r)];
const P = (a, s) => [O[0] + F[0] * a + R[0] * s, O[1] + F[1] * a + R[1] * s];
const poses = [
  ['driver', ...P(0, -1), 1.7, hd, -5],          // the lines ahead, 6 to 60 m
  ['walker', ...P(0, 5.5), 1.7, hd - 8, -6],
  ['low_down', ...P(20, 0), 6, hd, -60],          // markings filling the screen
  ['hatch', ...P(16, -1), 1.7, hd, -8],
  ['stress', ...P(41, 0), 1.7, hd + 180, -35],      // the hatch's stripes and the double line under the eye: paint over much of the screen
];
const res = {};
for (const [name, x, y, agl, h, p] of poses) {
  await page.evaluate(([x, y, agl, h, p]) => window.__accra.look(x, y, agl, h, p), [x, y, agl, h, p]);
  await page.evaluate(() => window.__accra.idle(90000));
  res[name] = { on: [], off: [] };
  for (let k = 0; k < (process.env.ROUNDS ? +process.env.ROUNDS : 6); k++) for (const v of k % 2 ? [false, true] : [true, false]) {
    const med = await page.evaluate(async (on) => {
      const F = await import('/src/render/fade.ts');
      const i = Object.keys(F.FADE).indexOf('markings');
      const f = F.fadeUniform.value[i];
      window.__mk ??= f.clone();
      if (on) f.copy(window.__mk); else f.set(0, 0, 0, 0);
      await new Promise((r) => setTimeout(r, 500));
      const dt = []; let last = performance.now();
      await new Promise((r) => { let n = 0; const fr = () => { const now = performance.now(); dt.push(now - last); last = now; if (++n < 240) requestAnimationFrame(fr); else r(); }; requestAnimationFrame(fr); });
      dt.sort((a, b) => a - b);
      return dt[120];
    }, v);
    res[name][v ? 'on' : 'off'].push(med);
  }
  const m = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];
  console.log(`${name}: on ${m(res[name].on).toFixed(2)} off ${m(res[name].off).toFixed(2)} ms  (on ${res[name].on.map((v) => v.toFixed(2)).join(' ')} / off ${res[name].off.map((v) => v.toFixed(2)).join(' ')})`);
}
await browser.close();
