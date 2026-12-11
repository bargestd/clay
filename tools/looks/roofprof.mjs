// What the roofs' surfaces cost (Quality.roofKit; materials.ts ROOF_GLSL, ROOF_BODY): the frame with the kinds drawn
// against the same roofs drawn as before them, switched live on one page through materials.ts ROOF_KIT_U (uRoofKit.z;
// the same geometry and programs), uncapped, interleaved rounds, the median of 240 frames each, at fixed poses: a drone
// over Nima's roofs at 8, 22 and 60 m, the street there, and the city from 300 m.
//   node tools/looks/roofprof.mjs [--base=http://127.0.0.1:5321/] [--q=ultra] [--rounds=4] [--size=1920x1080] [--qset=] [--poses=]
//     [--a=z=1] [--b=]   (e.g. --a=y=0 --b= : what the self-shadow costs)
//     [--layer=rparts_] [--what=shadow]  (instead: a streamed layer hidden against shown, e.g. the roofs' parts,
//     Quality.roofParts; or only its shadow casting)
import { launchGpuBrowser, waitForApp } from '../lib.mjs';

const argv = process.argv.slice(2);
const opt = (k, d) => argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const base = opt('base', 'http://127.0.0.1:5321/');
const rounds = Number(opt('rounds', 4));
const [W, H] = opt('size', '1920x1080').split('x').map(Number);
const POSES = {
  'nima-8m': [3020, -1600, 8, 121, -40],
  'nima-22m': [3020, -1600, 22, 121, -30],
  'nima-60m': [3020, -1600, 60, 121, -45],
  'street-nima': [3020.0, -1573.5, 1.7, 121, -2],
  'city-300m': [697.7 + 0.342 * 600, -5253.1 - 0.94 * 600, 300, 340, -30],
  'legon-8m': [7957.5, 2703, 8, 200, -35],
  'legon-30m': [7816, 3392, 30, 30, -35],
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
const browser = await launchGpuBrowser({ uncapped: true });
try {
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => console.error('  page error:', e.message));
  const qset = opt('qset', 'sounds:0,engineVoices:0,sfxVoices:0');
  await page.goto(`${base}?harness=1&q=${opt('q', 'ultra')}${qset ? '&qset=' + qset : ''}`);
  await waitForApp(page);
  if (opt('layer', '')) await page.evaluate(async () => {
    const url = performance.getEntriesByType('resource').map((e) => e.name).find((n) => /\/deps\/three\.js/.test(n));
    const T = await import(url);
    await Promise.race([new Promise((res) => { const P = T.Object3D.prototype, o = P.updateMatrixWorld; P.updateMatrixWorld = function (f) { if (this.isScene && this.children.length > 20) { window.__sc = this; P.updateMatrixWorld = o; res(); } return o.call(this, f); }; }), new Promise((r) => setTimeout(r, 20000))]);
  });
  // --a / --b: the uRoofKit components each side sets (x the parallax's range, y the self-shadow's, z 1 the roofs as
  // before the kinds); by default a is "z=1" (before) and b the kinds as the preset has them
  const full = await page.evaluate(async () => { const m = await import('/src/render/materials.ts'); return m.ROOF_KIT_U.uRoofKit.value.toArray(); });
  const parse = (t) => Object.fromEntries(t.split(',').filter(Boolean).map((kv) => kv.split('=')).map(([k, v]) => [k, Number(v)]));
  const A = parse(opt('a', 'z=1')), B = parse(opt('b', ''));
  const layer = opt('layer', ''), what = opt('what', 'all');   // --what=shadow: only the layer's shadow casting
  const set = layer ? (on) => page.evaluate(([p, on, what]) => { window.__sc.traverse((o) => { if (o.name?.startsWith(p)) { o.userData.mask ??= o.layers.mask; o.userData.cs ??= o.castShadow; if (what === 'shadow') o.castShadow = on && o.userData.cs; else o.layers.mask = on ? o.userData.mask : 0; } }); }, [layer, on, what]) : (on) => page.evaluate(async ([full, o]) => {
    const m = await import('/src/render/materials.ts');
    const u = m.ROOF_KIT_U.uRoofKit.value; u.fromArray(full);
    for (const [k, v] of Object.entries(o)) u[k] = v;
    m.setRoofRanges(u.x, u.y);
  }, [full, on ? B : A]);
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
    if (layer) {
      await set(false); await measure(page);
      const s0 = await page.evaluate(() => window.__accra.stats());
      await set(true); await measure(page);
      const s1 = await page.evaluate(() => window.__accra.stats());
      console.log(`${''.padEnd(12)} draws ${s0.calls} -> ${s1.calls} (+${s1.calls - s0.calls}), triangles ${(s0.tris / 1e6).toFixed(3)} -> ${(s1.tris / 1e6).toFixed(3)} M (+${((s1.tris - s0.tris) / 1e3).toFixed(0)} k), all passes`);
      const L = await page.evaluate((p) => { let n = 0, t = 0; window.__sc.traverse((o) => { if (o.name?.startsWith(p) && o.geometry?.index && o.visible) { n++; t += o.geometry.index.count / 3; } }); return [n, t]; }, layer);
      console.log(`${''.padEnd(12)} ${layer}: ${L[0]} meshes drawn, ${(L[1] / 1000).toFixed(0)} k triangles`);
    }
    // (each round's own difference, its median: a spike of load from elsewhere lands in one round, not in the result)
    const pd = med(on.map((v, i) => v - off[i]));
    console.log(`${id.padEnd(12)} before ${med(off).toFixed(2)} ms (${off.map((v) => v.toFixed(2)).join('/')})  kinds ${med(on).toFixed(2)} ms (${on.map((v) => v.toFixed(2)).join('/')})  ` +
      `${(med(on) - med(off) >= 0 ? '+' : '')}${(med(on) - med(off)).toFixed(2)} ms  paired ${pd >= 0 ? '+' : ''}${pd.toFixed(2)} ms  ${s.calls} draws ${(s.tris / 1e6).toFixed(2)} M tris`);
  }
} finally {
  await browser.close();
}
