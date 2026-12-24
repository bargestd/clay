// What the balconies (Quality.balconies, src/render/balconies.ts) cost a frame: one page, at each pose the balconies'
// renderer shown and hidden in turn (--rounds pairs, 240 uncapped frames each, after the page is idle), the result the
// median of the pairs' differences (their shadows go with them). The doors behind them stay in the facade either way,
// and the layout's worker time is not in it (the worklog has it). Draws and triangles (all passes) per side.
//   node tools/looks/balconyprof.mjs [--base=http://127.0.0.1:5335/] [--q=ultra] [--rounds=5] [--size=1920x1080] [--poses=...] [--balc=]
import { launchGpuBrowser, waitForApp } from '../lib.mjs';

const argv = process.argv.slice(2);
const opt = (k, d) => argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const base = opt('base', 'http://127.0.0.1:5335/');
const rounds = Number(opt('rounds', 5));
const [W, H] = opt('size', '1920x1080').split('x').map(Number);
const POSES = {
  'bench': [1452, -7145, 150, 0, -18],
  // (the Legon blocks: a street of balconied flats at eye level, over the yards, from 60 m)
  'legon-street': [8048, 2645, 1.7, 0, 8],
  'legon-12m': [8045, 2640, 12, 40, -20],
  'legon-60m': [7700, 2900, 60, 30, -40],
  // (a dense neighbourhood of storey houses, eye level and 30 m up)
  'nima-street': [3020.0, -1573.5, 1.7, 121, -2],
  'nima-22m': [3020, -1600, 22, 121, -30],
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
// (--fine=a,b: the two sides are the fine parts' range a and b, Quality.balconyFine, switched live; else shown and hidden)
const FINE = opt('fine', '') ? opt('fine', '').split(',').map(Number) : null;
const show = (page, on) => page.evaluate(([on, fine]) => {
  const B = window.__accra.balconies;
  if (fine) { B.group.visible = true; B.setFine(on ? fine[0] : fine[1]); } else B.group.visible = on;
}, [on, FINE]);

const browser = await launchGpuBrowser({ uncapped: true });
try {
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => console.error('  page error:', e.message));
  // (the dev server's reload channel answered by nothing: other sessions' edits would reload the page mid-run)
  await page.routeWebSocket(/./, () => {});
  await page.goto(`${base}?harness=1&q=${opt('q', 'ultra')}&qset=sounds:0,engineVoices:0,sfxVoices:0${opt('qset', '') ? ',' + opt('qset', '') : ''}${opt('balc', '') ? `&balc=${opt('balc', '')}` : ''}`);
  await waitForApp(page);
  await page.waitForFunction(() => !!window.__accra.balconies, null, { timeout: 120000 });
  console.log(`${opt('q', 'ultra')}, ${W}x${H}, ${rounds} pairs a pose; ${FINE ? `on = fine ${FINE[0]} m, off = fine ${FINE[1]} m` : 'on = balconies shown, off = hidden'}`);
  // (a pose is measured again whole when the page reloads under it: other sessions' edits reload the dev server's page)
  const ready = async () => { await waitForApp(page); await page.waitForFunction(() => !!window.__accra.balconies, null, { timeout: 120000 }); };
  for (const id of want) for (let attempt = 0; attempt < 4; attempt++) try {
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
    const sOn = await page.evaluate(() => { const A = window.__accra, s = A.stats(); return { calls: s.calls, tris: s.tris, shown: { ...A.balconies.shown } }; });
    await show(page, false); await measure(page);
    const sOff = await page.evaluate(() => { const s = window.__accra.stats(); return { calls: s.calls, tris: s.tris }; });
    const d = med(on.map((v, i) => v - off[i]));
    console.log(`${id.padEnd(13)} off ${med(off).toFixed(2)} ms  on ${med(on).toFixed(2)} ms  paired ${d >= 0 ? '+' : ''}${d.toFixed(2)} ms   pairs ${on.map((v, i) => (v - off[i]).toFixed(2)).join(' ')}   draws ${sOff.calls} -> ${sOn.calls}, triangles ${(sOff.tris / 1e6).toFixed(3)} -> ${(sOn.tris / 1e6).toFixed(3)} M, balconies/parts ${sOn.shown.balconies}/${sOn.shown.parts}`);
    break;
  } catch (e) {
    if (!/context was destroyed|navigation/i.test(String(e)) || attempt === 3) throw e;
    console.log(`  (${id}: the page reloaded, measuring it again)`);
    await ready();
  }
} finally {
  await browser.close();
}
