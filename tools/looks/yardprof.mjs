// What the yard tanks' stands (Quality.yardTanks, src/render/props.ts standModel) cost a frame: one page, at each pose
// the stands' eight instanced meshes shown and hidden in turn (--rounds pairs, 240 uncapped frames each, after the page
// is idle), the result the median of the pairs' differences. --tanks=1 hides every tank with them (the roof tanks'
// renderer: roof and yard tanks together, an upper bound). Draws and triangles (all passes) per side.
//   node tools/looks/yardprof.mjs [--base=http://127.0.0.1:5321/] [--q=ultra] [--rounds=5] [--size=1920x1080] [--poses=...] [--tanks=0]
import { launchGpuBrowser, waitForApp } from '../lib.mjs';

const argv = process.argv.slice(2);
const opt = (k, d) => argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const base = opt('base', 'http://127.0.0.1:5321/');
const rounds = Number(opt('rounds', 5));
const [W, H] = opt('size', '1920x1080').split('x').map(Number);
const POSES = {
  'nima-22m': [3020, -1600, 22, 121, -30],
  'legon-8m': [7957.5, 2703, 8, 200, -35],
  'legon-30m': [7816, 3392, 30, 30, -35],
  'legon-60m': [7700, 2900, 60, 30, -40],
  'street-legon': [7816.2, 3385, 1.7, 20, 8],
  // (over the Legon deck tanks, 12 m off, the near meshes filling the view)
  'deck-tanks': [8050, 2642, 18, 48, -35],
  // (over the yards of the Legon blocks round the first stands shot, y1 / y2)
  'yards-12m': [8045, 2640, 12, 40, -30],
  'yards-40m': [7990, 2600, 40, 30, -35],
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
const tanks = opt('tanks', '0') === '1';
const show = (page, on) => page.evaluate(([on, tanks]) => {
  const A = window.__accra, P = A.poles.props;
  for (const [k, m] of P.meshes) if (k >> 2 === 34 || k >> 2 === 35) m.visible = on;
  if (tanks) A.roofTanks.group.visible = on;
}, [on, tanks]);

const browser = await launchGpuBrowser({ uncapped: true });
try {
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => console.error('  page error:', e.message));
  await page.goto(`${base}?harness=1&q=${opt('q', 'ultra')}&qset=sounds:0,engineVoices:0,sfxVoices:0,roofTanks:150`);
  await waitForApp(page);
  await page.waitForFunction(() => window.__accra.roofTanks?.draws !== undefined, null, { timeout: 120000 });
  console.log(`${opt('q', 'ultra')}, ${W}x${H}, ${rounds} pairs a pose; on = stands shown, off = hidden${tanks ? ' (and every tank)' : ''}`);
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
    const sOn = await page.evaluate(() => { const A = window.__accra, s = A.stats(); let n = 0; for (const [k, m] of A.poles.props.models) if (k >> 2 === 34 || k >> 2 === 35) n += A.poles.props.store.count(m.mesh); return { calls: s.calls, tris: s.tris, shown: [n, ...A.roofTanks.shown] }; });
    await show(page, false); await measure(page);
    const sOff = await page.evaluate(() => { const s = window.__accra.stats(); return { calls: s.calls, tris: s.tris }; });
    const d = med(on.map((v, i) => v - off[i]));
    console.log(`${id.padEnd(13)} off ${med(off).toFixed(2)} ms  on ${med(on).toFixed(2)} ms  paired ${d >= 0 ? '+' : ''}${d.toFixed(2)} ms   pairs ${on.map((v, i) => (v - off[i]).toFixed(2)).join(' ')}   draws ${sOff.calls} -> ${sOn.calls}, triangles ${(sOff.tris / 1e6).toFixed(3)} -> ${(sOn.tris / 1e6).toFixed(3)} M, stands ${sOn.shown[0]}, tanks near/far ${sOn.shown.slice(1).join('/')}`);
  }
} finally {
  await browser.close();
}
