// What a generation-time Quality field costs (one read when a chunk is built, e.g. Quality.secretRoofs): the frame on a
// page loaded with --a against one loaded with --b, the loads alternated A, B, A, B (--rounds pairs), each pose's
// median of 240 uncapped frames per load, the result the median of the rounds' own differences, at the fixed poses
// of roofprof.mjs. Draws and triangles (all passes) per side.
//   node tools/looks/loadprof.mjs --a=secretRoofs:0 --b=secretRoofs:1 [--base=http://127.0.0.1:5321/] [--q=ultra]
//     [--rounds=3] [--size=1920x1080] [--poses=legon-8m,...]
import { launchGpuBrowser, waitForApp } from '../lib.mjs';

const argv = process.argv.slice(2);
const opt = (k, d) => argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const base = opt('base', 'http://127.0.0.1:5321/');
const rounds = Number(opt('rounds', 3));
const [W, H] = opt('size', '1920x1080').split('x').map(Number);
const POSES = {
  'nima-22m': [3020, -1600, 22, 121, -30],
  'city-300m': [697.7 + 0.342 * 600, -5253.1 - 0.94 * 600, 300, 340, -30],
  'legon-8m': [7957.5, 2703, 8, 200, -35],
  'legon-30m': [7816, 3392, 30, 30, -35],
  'legon-60m': [7700, 2900, 60, 30, -40],
  'street-legon': [7816.2, 3385, 1.7, 20, 8],
};
const want = opt('poses', Object.keys(POSES).join(',')).split(',');
const measure = (page) => page.evaluate(async () => {
  await new Promise((r) => setTimeout(r, 500));
  const dt = [];
  let last = performance.now();
  await new Promise((res) => { let k = 0; const f = () => { const now = performance.now(); dt.push(now - last); last = now; if (++k < 240) requestAnimationFrame(f); else res(); }; requestAnimationFrame(f); });
  dt.sort((a, b) => a - b);
  return dt[dt.length >> 1];
});
const med = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];

async function run(browser, side) {
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => console.error('  page error:', e.message));
  const qset = ['sounds:0,engineVoices:0,sfxVoices:0', side].filter(Boolean).join(',');
  await page.goto(`${base}?harness=1&q=${opt('q', 'ultra')}&qset=${qset}`);
  await waitForApp(page);
  const out = {};
  for (const id of want) {
    await page.evaluate((p) => window.__accra.look(...p), POSES[id]);
    await page.evaluate(() => window.__accra.idle(90000));
    await measure(page);
    const ms = await measure(page);
    const s = await page.evaluate(() => window.__accra.stats());
    out[id] = { ms, calls: s.calls, tris: s.tris };
  }
  await page.close();
  return out;
}

const browser = await launchGpuBrowser({ uncapped: true });
try {
  const A = [], B = [];
  for (let r = 0; r < rounds; r++) {
    A.push(await run(browser, opt('a', '')));
    B.push(await run(browser, opt('b', '')));
    console.log(`round ${r + 1}: ` + want.map((id) => `${id} ${A[r][id].ms.toFixed(2)}/${B[r][id].ms.toFixed(2)}`).join('  '));
  }
  console.log(`a: ${opt('a', '(preset)')}   b: ${opt('b', '(preset)')}   ${opt('q', 'ultra')}, ${W}x${H}, ${rounds} loads each`);
  for (const id of want) {
    const a = A.map((x) => x[id].ms), b = B.map((x) => x[id].ms), d = med(a.map((v, i) => b[i] - v));
    const [ca, cb] = [A[0][id], B[0][id]];
    console.log(`${id.padEnd(13)} a ${med(a).toFixed(2)} ms  b ${med(b).toFixed(2)} ms  paired ${d >= 0 ? '+' : ''}${d.toFixed(2)} ms   draws ${ca.calls} -> ${cb.calls}, triangles ${(ca.tris / 1e6).toFixed(3)} -> ${(cb.tris / 1e6).toFixed(3)} M`);
  }
} finally {
  await browser.close();
}
