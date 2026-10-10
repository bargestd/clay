// What the sea costs: median uncapped frame interval (no vsync) over 240 frames at fixed poses, with the plane and
// with the ocean the quality asks for (gpuocean on WebGPU, or the GLSL ocean where that cannot run), in interleaved
// rounds so drift averages out. Says which ocean the page ended up with. Against the running dev server.
//   node tools/waterprof.mjs
//   node tools/waterprof.mjs --poses=sea,beach --q=ultra --qset=oceanScale:0.5 --size=2560x1440 --extra=sky=0
//   node tools/waterprof.mjs --variants='{"clouds":{"cloudCover":0.45}}'     (gpuocean parameters on top of the default)
import { chromium } from 'playwright';
import { waitForApp } from './lib.mjs';

const POSES = {
  sea: { x: 3000, y: -7700, agl: 25, heading: 215, pitch: -12 },          // open water towards the sun
  beach: { x: 3000, y: -7262, agl: 2, heading: 180, pitch: -4 },          // standing on the beach
  shore: { x: 3000, y: -7290, agl: 12, heading: 120, pitch: -14 },        // low over the shallows, along the shore
  coast: { x: 1200, y: -8500, agl: 120, heading: 60, pitch: -14 },        // the coast from Jamestown to Osu
  labadi: { x: 8974, y: -5900, agl: 500, heading: 330, pitch: -35 },      // La from the sea
  city: { x: 1452, y: -7145, agl: 150, heading: 0, pitch: -18 },          // no sea in view
};
const args = process.argv.slice(2);
const opt = (k, d) => args.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const url = opt('url', 'http://localhost:5178/');
const poses = opt('poses', 'sea,beach,coast,labadi,city').split(',');
const [W, H] = opt('size', '1920x1080').split('x').map(Number);
const qset = opt('qset', ''), extra = opt('extra', '');
const rounds = Number(opt('rounds', 3));
const variants = JSON.parse(opt('variants', '{}'));

// the real GPU (the default headless shell falls back to SwiftShader), WebGPU on, no frame cap
const browser = await chromium.launch({ headless: true, channel: 'chromium',
  args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-unsafe-webgpu', '--enable-features=WebGPU', '--disable-gpu-vsync', '--disable-frame-rate-limit'] });
try {
  const page = await browser.newPage({ viewport: { width: W, height: H } });
  page.on('pageerror', (e) => console.log('  page error:', e.message));
  page.on('console', (m) => { if (m.type() === 'error') console.log('  console error:', m.text().slice(0, 240)); });
  await page.goto(`${url}?harness=1&q=${opt('q', 'high')}${qset ? `&qset=${qset}` : ''}${extra ? `&${extra}` : ''}`);
  await waitForApp(page);
  // the ocean arrives after the terrain
  await page.waitForFunction(() => window.__accra.gpuSea || window.__accra.water, null, { timeout: 30000 }).catch(() => {});
  const kind = await page.evaluate(() => (window.__accra.gpuSea ? 'gpuocean (WebGPU)' : window.__accra.water ? 'GLSL ocean' : 'none'));
  console.log(`sea: ${kind}, ${W}x${H}, q=${opt('q', 'high')}${qset ? ' ' + qset : ''}`);
  const measure = () => page.evaluate(async () => {
    await new Promise((r) => setTimeout(r, 500));
    const dt = [];
    let last = performance.now();
    await new Promise((res) => {
      let n = 0;
      const f = () => { const now = performance.now(); dt.push(now - last); last = now; if (++n < 240) requestAnimationFrame(f); else res(); };
      requestAnimationFrame(f);
    });
    dt.sort((a, b) => a - b);
    return dt[120];
  });
  const set = (name) => page.evaluate(([n, v]) => {
    const A = window.__accra;
    A.setTerrain({ ocean: n !== 'plane' });
    if (A.gpuSea && v) Object.assign(A.gpuSea.ocean.params, v);
  }, [name, name === 'plane' ? null : { cloudCover: 0, ...(variants[name] ?? {}) }]);
  const names = ['plane', 'ocean', ...Object.keys(variants)];
  for (const id of poses) {
    const p = POSES[id];
    await page.evaluate(([x, y, a, h, pt]) => window.__accra.look(x, y, a, h, pt), [p.x, p.y, p.agl, p.heading, p.pitch]);
    await page.evaluate(() => window.__accra.idle(90000));
    const ms = Object.fromEntries(names.map((n) => [n, []]));
    for (const n of names) { await set(n); await page.waitForTimeout(600); }       // compile everything first
    for (let k = 0; k < rounds; k++) for (const n of names) { await set(n); ms[n].push(await measure()); }
    await set('ocean');
    const med = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];
    const base = med(ms.plane);
    console.log(id.padEnd(7), names.map((n) => `${n} ${med(ms[n]).toFixed(2)} ms${n === 'plane' ? '' : ` (+${(med(ms[n]) - base).toFixed(2)})`}`).join(' | '));
  }
} finally {
  await browser.close();
}
