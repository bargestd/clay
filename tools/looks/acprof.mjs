// What the air conditioners' outdoor units (Quality.acUnits, src/render/acUnits.ts) cost a frame: one page, at each pose
// the units' renderer shown and hidden in turn (--rounds pairs, 240 uncapped frames each, after the page is idle), the
// result the median of the pairs' differences: what they cost over no units at all (with Quality.acUnits 0 the props
// draw plain coded ones instead, which this does not subtract). Draws and triangles (all passes) per side.
//   node tools/looks/acprof.mjs [--base=http://127.0.0.1:5321/] [--q=ultra] [--rounds=5] [--size=1920x1080] [--poses=...]
import { launchGpuBrowser, waitForApp } from '../lib.mjs';

const argv = process.argv.slice(2);
const opt = (k, d) => argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const base = opt('base', 'http://127.0.0.1:5321/');
const rounds = Number(opt('rounds', 5));
const [W, H] = opt('size', '1920x1080').split('x').map(Number);
const POSES = {
  'bench': [1452, -7145, 150, 0, -18],
  // (over the SIC Life Mall's roof, its commercial condensers 10 to 20 m off)
  'cbd-roof': [1500, -7195, 38, 80, -30],
  'cbd-street': [1475, -7160, 1.7, 165, 12],
  // (the Legon blocks' walls of split units, eye level and over the yards)
  'legon-walls': [8040, 2645, 6, 70, 5],
  'yards-12m': [8045, 2640, 12, 40, -30],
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
const show = (page, on) => page.evaluate((on) => { window.__accra.acUnits.group.visible = on; }, on);

const browser = await launchGpuBrowser({ uncapped: true });
try {
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => console.error('  page error:', e.message));
  await page.goto(`${base}?harness=1&q=${opt('q', 'ultra')}&qset=sounds:0,engineVoices:0,sfxVoices:0${opt('qset', '') ? ',' + opt('qset', '') : ''}`);
  await waitForApp(page);
  await page.waitForFunction(() => !!window.__accra.acUnits?.geoms, null, { timeout: 120000 });
  console.log(`${opt('q', 'ultra')}, ${W}x${H}, ${rounds} pairs a pose; on = units shown, off = hidden`);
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
    const sOn = await page.evaluate(() => { const A = window.__accra, s = A.stats(); return { calls: s.calls, tris: s.tris, shown: [...A.acUnits.shown] }; });
    await show(page, false); await measure(page);
    const sOff = await page.evaluate(() => { const s = window.__accra.stats(); return { calls: s.calls, tris: s.tris }; });
    const d = med(on.map((v, i) => v - off[i]));
    console.log(`${id.padEnd(13)} off ${med(off).toFixed(2)} ms  on ${med(on).toFixed(2)} ms  paired ${d >= 0 ? '+' : ''}${d.toFixed(2)} ms   pairs ${on.map((v, i) => (v - off[i]).toFixed(2)).join(' ')}   draws ${sOff.calls} -> ${sOn.calls}, triangles ${(sOff.tris / 1e6).toFixed(3)} -> ${(sOn.tris / 1e6).toFixed(3)} M, units near/mid/far ${sOn.shown.join('/')}`);
  }
} finally {
  await browser.close();
}
