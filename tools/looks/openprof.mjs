// What the buildings' own doors and windows cost (Quality.openings; src/render/openingsGlsl.ts): the frame with them
// against the same buildings drawn as without them, switched live on one page through openings.ts OPEN_LIVE (uOpenOn;
// the same geometry and programs), uncapped, interleaved rounds, the median of 240 frames each, at fixed poses among
// Legon's houses: the street at eye level by a door, a drone at 8, 22 and 60 m, and the city from 300 m.
// (Not measured here: the per-vertex tag's memory and the records' upload; see docs/worklog/openings-session.md.)
//   node tools/looks/openprof.mjs [--base=http://127.0.0.1:5331/] [--q=ultra] [--rounds=4] [--size=1920x1080] [--qset=] [--poses=]
import { launchGpuBrowser, waitForApp } from '../lib.mjs';

const argv = process.argv.slice(2);
const opt = (k, d) => argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const base = opt('base', 'http://127.0.0.1:5331/');
const rounds = Number(opt('rounds', 4));
const [W, H] = opt('size', '1920x1080').split('x').map(Number);
const POSES = {
  'street-door': [8069.3, 2653.1, 1.7, 251, -3],
  'street-row': [8040, 2660, 1.7, 160, -2],
  'drone-8m': [8075, 2660, 8, 240, -30],
  'drone-22m': [8090, 2665, 22, 240, -30],
  'drone-60m': [8110, 2680, 60, 240, -40],
  'city-300m': [8300, 2400, 300, 300, -30],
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
const browser = await launchGpuBrowser({ uncapped: true });
try {
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => console.error('  page error:', e.message));
  const qset = ['sounds:0,engineVoices:0,sfxVoices:0', opt('qset', '')].filter(Boolean).join(',');
  await page.goto(`${base}?harness=1&q=${opt('q', 'ultra')}&qset=${qset}`);
  await waitForApp(page);
  const set = (on) => page.evaluate(async (on) => { const m = await import('/src/render/openings.ts'); m.OPEN_LIVE.uOpenOn.value = on ? 1 : 0; }, on);
  for (const id of want) {
    const [x, y, agl, hd, pt] = POSES[id];
    await page.evaluate(([x, y, agl, hd, pt]) => window.__accra.look(x, y, agl, hd, pt), [x, y, agl, hd, pt]);
    await page.evaluate(() => window.__accra.idle(90000));
    const on = [], off = [];
    for (let r = 0; r < rounds; r++) {
      await set(false); off.push(await measure(page));
      await set(true); on.push(await measure(page));
    }
    const s = await page.evaluate(() => window.__accra.stats());
    // (each round's own difference, its median: a spike of load from elsewhere lands in one round, not in the result)
    const pd = med(on.map((v, i) => v - off[i]));
    console.log(`${id.padEnd(12)} without ${med(off).toFixed(2)} ms (${off.map((v) => v.toFixed(2)).join('/')})  with ${med(on).toFixed(2)} ms (${on.map((v) => v.toFixed(2)).join('/')})  ` +
      `${(med(on) - med(off) >= 0 ? '+' : '')}${(med(on) - med(off)).toFixed(2)} ms  paired ${pd >= 0 ? '+' : ''}${pd.toFixed(2)} ms  ${s.calls} draws ${(s.tris / 1e6).toFixed(2)} M tris`);
  }
  const mem = await page.evaluate(() => window.__accra.memory?.() ?? null).catch(() => null);
  if (mem) console.log('memory:', JSON.stringify(mem).slice(0, 600));
} finally {
  await browser.close();
}
