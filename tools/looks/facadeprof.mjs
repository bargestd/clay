// What the procedural and authored buildings' close-up surfaces cost (Quality.facadeGlass, facadeRelief; materials.ts
// FACADE_GLSL, heroMaterial.ts, surfaces.ts): the frame with them against without, switched live on one page through
// materials.ts FACADE.uFacade (the same programs; off skips their branches), uncapped, interleaved rounds, the median
// of 240 frames each, at fixed poses: close to a sunlit rendered wall with windows (the worst: every pixel a wall or a
// pane in range), along a street, beside the towers' curtain walls, and from the air (where only the glass is left).
//   node tools/looks/facadeprof.mjs [--base=http://127.0.0.1:5187/] [--q=high] [--rounds=4] [--size=1920x1080] [--qset=]
import { launchGpuBrowser, waitForApp } from '../lib.mjs';

const argv = process.argv.slice(2);
const opt = (k, d) => argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const base = opt('base', 'http://127.0.0.1:5187/');
const rounds = Number(opt('rounds', 4));
const [W, H] = opt('size', '1920x1080').split('x').map(Number);
const POSES = {
  'wall-osu': [4528.7, -6136.2, 1.7, 35, 2],          // 9 m off a sunlit rendered wall with windows (Lokko Street)
  'street-oxford': [4240.5 - Math.sin(100 * Math.PI / 180) * 12, -5440.1 - Math.cos(100 * Math.PI / 180) * 12, 1.7, 100, 3],
  'street-nima': [3020.0, -1573.5, 1.7, 121, -2],
  'towers-40m': [2861.5, -4987.0, 40, 208, -8],
  'cbd-300m': [697.7 + 0.342 * 600, -5253.1 - 0.94 * 600, 300, 340, -30],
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
  const qset = opt('qset', '');
  await page.goto(`${base}?harness=1&q=${opt('q', 'high')}${qset ? '&qset=' + qset : ''}`);
  await waitForApp(page);
  const full = await page.evaluate(async () => { const m = await import('/src/render/materials.ts'); return m.FACADE.uFacade.value.toArray(); });
  console.log(`uFacade on = ${full}`);
  const set = (on) => page.evaluate(async ([on, full]) => { const m = await import('/src/render/materials.ts'); m.FACADE.uFacade.value.set(on ? full[0] : 0, on ? full[1] : 0); }, [on, full]);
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
    console.log(`${id.padEnd(14)} off ${med(off).toFixed(2)} ms (${off.map((v) => v.toFixed(2)).join('/')})  on ${med(on).toFixed(2)} ms (${on.map((v) => v.toFixed(2)).join('/')})  ` +
      `${(med(on) - med(off) >= 0 ? '+' : '')}${(med(on) - med(off)).toFixed(2)} ms  ${s.calls} draws ${(s.tris / 1e6).toFixed(2)} M tris`);
  }
} finally {
  await browser.close();
}
