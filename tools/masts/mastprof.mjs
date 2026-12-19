// What the telecom masts (Quality.masts, src/render/masts.ts) cost.
//   frame   one page, at each pose the masts shown and hidden in turn (--rounds pairs, 240 uncapped frames each, after the
//           page is idle): the median of the pairs' differences; draws and triangles (all passes), masts near/middle/far
//   off     a page with qset=masts:0: nothing of theirs downloaded, made or held
//   node tools/masts/mastprof.mjs [--base=http://127.0.0.1:5271/] [--q=high] [--rounds=7] [--size=1920x1080] [--poses=...] [--off=1]
import { launchGpuBrowser, waitForApp } from '../lib.mjs';

const argv = process.argv.slice(2);
const opt = (k, d) => argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const base = opt('base', 'http://127.0.0.1:5271/');
const rounds = Number(opt('rounds', 7)), q = opt('q', 'high');
const [W, H] = opt('size', '1920x1080').split('x').map(Number);
// (x, y, metres over the ground, heading, pitch: __accra.look)
const POSES = {
  foot: [1404.52 + 9, -3093.72 - 12, 1.7, 323, 22],          // the 53 m tower at its fence: the near mesh, the relief
  street: [1404.52 + 70, -3093.72 - 90, 1.7, 322, 12],       // the same over the roofs: the middle level
  skyline: [1404.52 + 900, -3093.72 - 1100, 60, 320, 0],     // nine masts within 2.5 km: the cards
  away: [1404.52 + 70, -3093.72 - 90, 1.7, 142, -20],        // looking away from it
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
const show = (page, on) => page.evaluate((on) => { window.__accra.masts.group.visible = on; }, on);
const QS = 'sounds:0,engineVoices:0,sfxVoices:0';

const browser = await launchGpuBrowser({ uncapped: true });
try {
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => console.error('  page error:', e.message));
  await page.goto(`${base}?harness=1&q=${q}&qset=${QS}`);
  await waitForApp(page);
  await page.waitForFunction(() => !!window.__accra.masts?.metas?.length, null, { timeout: 120000 });
  console.log(`frame: ${q}, ${W}x${H}, ${rounds} pairs a pose; on = masts shown, off = hidden`);
  for (const id of want) {
    await show(page, true);
    await page.evaluate((p) => window.__accra.look(...p), POSES[id]);
    await page.evaluate(() => window.__accra.idle(90000));
    await measure(page);
    const on = [], off = [];
    for (let r = 0; r < rounds; r++) for (const side of r % 2 === 0 ? [true, false] : [false, true]) { await show(page, side); (side ? on : off).push(await measure(page)); }
    const at = async (side) => { await show(page, side); await measure(page); return page.evaluate(() => { const A = window.__accra, s = A.stats(); return { calls: s.calls, tris: s.tris, shown: [...A.masts.shown], mb: (s.memory.masts ?? 0) / 1048576 }; }); };
    const sOff = await at(false), sOn = await at(true), d = on.map((v, i) => v - off[i]);
    console.log(`${id.padEnd(8)} off ${med(off).toFixed(2)} ms  on ${med(on).toFixed(2)} ms  paired ${med(d) >= 0 ? '+' : ''}${med(d).toFixed(2)} ms   pairs ${d.map((v) => v.toFixed(2)).join(' ')}   draws ${sOff.calls} -> ${sOn.calls}, triangles ${(sOff.tris / 1e6).toFixed(3)} -> ${(sOn.tris / 1e6).toFixed(3)} M, near/middle/far ${sOn.shown.join('/')}, ${sOn.mb.toFixed(1)} MB held`);
  }
  await page.close();
  if (opt('off', '1') === '1') {
    const p = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 }), got = [];
    p.on('request', (r) => { if (/mast|accra_masts/.test(r.url())) got.push(r.url().split('/').pop()); });
    await p.goto(`${base}?harness=1&q=${q}&qset=${QS},masts:0`);
    await waitForApp(p);
    await p.evaluate((x) => window.__accra.look(...x), POSES.foot);
    await p.evaluate(() => window.__accra.idle(90000));
    console.log('off:', JSON.stringify(await p.evaluate(() => ({ masts: window.__accra.masts, memory: window.__accra.stats().memory.masts ?? 0 }))), 'asked for:', got.join(' ') || 'nothing');
    await p.close();
  }
} finally {
  await browser.close();
}
