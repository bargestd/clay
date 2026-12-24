// What the TV aerials (Quality.aerials, src/render/aerials.ts) cost a frame: one page, at each pose the aerials'
// renderer shown and hidden in turn (--rounds pairs, 240 uncapped frames each, after the page is idle), the result the
// median of the pairs' differences: what they cost over none (the choosing of their lists, on 8 m of travel, runs either
// way and is not in it; with Quality.aerials 0 the props draw a plain dish on a few flat roofs, not subtracted). Draws
// and triangles (all passes) per side. (Made from tools/looks/acprof.mjs.)
//   node tools/looks/aerialprof.mjs [--base=http://127.0.0.1:5363/] [--q=high] [--rounds=5] [--size=1920x1080] [--poses=...]
import { launchGpuBrowser, waitForApp } from '../lib.mjs';

const argv = process.argv.slice(2);
const opt = (k, d) => argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const base = opt('base', 'http://127.0.0.1:5363/');
const rounds = Number(opt('rounds', 5));
const [W, H] = opt('size', '1920x1080').split('x').map(Number);
const POSES = {
  'bench': [1452, -7145, 150, 0, -18],
  // (Nima: the densest roofs, at eye level down a lane, from 12 m over the roofs, and 60 m up)
  'nima-street': [3019.5, -1605.5, 1.7, 90, 6],
  'madina-street': [5218.8, 8148.4, 1.7, 90, 6],
  'nima-12m': [3020, -1600, 12, 90, -20],
  'nima-60m': [2960, -1650, 60, 45, -38],
  // (Madina and Jamestown over the roofs; Legon's flats)
  'madina-30m': [5212, 8164, 30, 90, -30],
  'jamestown-25m': [300, -8350, 25, 0, -25],
  'legon-60m': [7700, 2900, 60, 30, -40],
};
const want = opt('poses', Object.keys(POSES).join(',')).split(',');
const measure = (page) => page.evaluate(async () => {
  await new Promise((r) => setTimeout(r, 300));
  const dt = [];
  let last = performance.now();
  await new Promise((res) => { let k = 0; const f = () => { const now = performance.now(); dt.push(now - last); last = now; if (++k < 240) requestAnimationFrame(f); else res(); }; requestAnimationFrame(f); });
  dt.sort((a, b) => a - b);
  return dt[dt.length >> 1];
});
const med = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];
const show = (page, on) => page.evaluate((on) => { window.__accra.aerials.group.visible = on; }, on);

const browser = await launchGpuBrowser({ uncapped: true });
try {
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => console.error('  page error:', e.message));
  page.on('console', (m) => { if (/aerial|panic|unreachable|RuntimeError/i.test(m.text())) console.log('  console:', m.text().slice(0, 400)); });
  page.on('worker', (w) => w.on?.('console', (m) => { if (/aerial|panic|unreachable|RuntimeError|error/i.test(m.text())) console.log('  worker console:', m.text().slice(0, 400)); }));
  await page.goto(`${base}?harness=1&q=${opt('q', 'high')}&qset=sounds:0,engineVoices:0,sfxVoices:0${opt('qset', '') ? ',' + opt('qset', '') : ''}`);
  await waitForApp(page);
  // (the buildings' detail, and so the aerials' records, is made only round the camera: go to the first pose first)
  await page.evaluate((p) => window.__accra.look(...p), POSES[want[0]]);
  await page.evaluate(() => window.__accra.idle(90000));
  const held = await page.waitForFunction(() => window.__accra.aerials?.total > 0, null, { timeout: 120000 }).then(() => true, () => false);
  if (!held) {
    const st = await page.evaluate(() => { const a = window.__accra.aerials; return a ? { total: a.total, ...a.state } : 'no aerials on the page'; });
    console.log('no aerials held after 2 minutes at the first pose:', JSON.stringify(st));
    process.exitCode = 1;
    throw new Error('no aerials');
  }
  console.log(`${opt('q', 'high')}, ${W}x${H}, ${rounds} pairs a pose; on = aerials shown, off = hidden`);
  for (const id of want) {
    await show(page, true);
    await page.evaluate((p) => window.__accra.look(...p), POSES[id]);
    await page.evaluate(() => window.__accra.idle(90000));
    await measure(page);
    const on = [], off = [];
    for (let r = 0; r < rounds; r++) {
      const first = r % 2 === 0;                      // (alternate which side goes first)
      for (const side of first ? [true, false] : [false, true]) {
        await show(page, side);
        (side ? on : off).push(await measure(page));
      }
    }
    await show(page, true); await measure(page);
    const sOn = await page.evaluate(() => { const A = window.__accra, s = A.stats(); return { calls: s.calls, tris: s.tris, shown: [...A.aerials.shown] }; });
    await show(page, false); await measure(page);
    const sOff = await page.evaluate(() => { const s = window.__accra.stats(); return { calls: s.calls, tris: s.tris }; });
    const d = med(on.map((v, i) => v - off[i]));
    console.log(`${id.padEnd(13)} off ${med(off).toFixed(2)} ms  on ${med(on).toFixed(2)} ms  paired ${d >= 0 ? '+' : ''}${d.toFixed(2)} ms   pairs ${on.map((v, i) => (v - off[i]).toFixed(2)).join(' ')}   draws ${sOff.calls} -> ${sOn.calls}, triangles ${(sOff.tris / 1e6).toFixed(3)} -> ${(sOn.tris / 1e6).toFixed(3)} M, aerials near/mid/far ${sOn.shown.join('/')}`);
  }
} finally {
  await browser.close();
}
