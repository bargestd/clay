// Frame-time profile at fixed poses, against the running dev server, uncapped (no vsync): each variant switches a
// feature or layer with window.__accra.setTerrain and reports the median frame interval over 240 frames. Uncapped
// frame time is the trustworthy GPU cost here; the WebGL timer query over-reports on Apple GPUs (6.7 ms with only
// the sky drawn), so it is printed only for reference.
//   node tools/profile.mjs '{"on":{"terrainVisible":true},"off":{"terrainVisible":false}}'
//   node tools/profile.mjs '{"cdlod":{"mode":"cdlod"},"clipmap":{"mode":"clipmap"}}' --q=low --poses=bench,air
//   node tools/profile.mjs --qset=texAniso:4        (quality overrides apply to the whole run)
//   node tools/profile.mjs '{"hero":{}}' --url=http://127.0.0.1:5175/ --extra=m5=1 --pose=4786,-940,1.7,330,5   (any pose, extra URL params)
// Toggles: terrainVisible, seaVisible, gtex, cls, splatNear, splatFar, mode, carpet, coast, layers ({"chunk_": false}
// hides buildings; roads_, decals_, detail_, props, cables_ the rest).
import { launchGpuBrowser, waitForApp } from './lib.mjs';

const POSES = {
  bench: { x: 1452, y: -7145, heading: 0, agl: 150, pitch: -18 },
  street: { x: 1089.5, y: -4326.9, heading: 77, agl: 1.7, pitch: -3 },
  air: { x: 2500, y: -2000, heading: 25, agl: 600, pitch: -25 },
  // the Obetsebi Lamptey flyovers: under the decks among the piers, and from beside them (the concrete's surfaces)
  flyunder: { x: -1060, y: -5460, heading: 5, agl: 1.7, pitch: 8 },
  flyside: { x: -1100, y: -5400, heading: 100, agl: 3, pitch: 6 },
};
const args = process.argv.slice(2);
const variants = JSON.parse(args.find((a) => !a.startsWith('--')) ?? '{"base":{}}');
const opt = (k, d) => args.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const preset = opt('q', 'high');
const qset = opt('qset', '');
const url = opt('url', 'http://localhost:5173/');
const poses = opt('poses', Object.keys(POSES).join(',')).split(',');
// --extra=m5=1&hero=1 adds URL parameters; --pose=x,y,agl,heading,pitch adds a pose named "custom"
const extra = opt('extra', '');
const custom = opt('pose', '');
if (custom) { const [x, y, agl, heading, pitch] = custom.split(',').map(Number); POSES.custom = { x, y, agl, heading, pitch }; if (!args.some((a) => a.startsWith('--poses='))) poses.splice(0, poses.length, 'custom'); }

const browser = await launchGpuBrowser({ uncapped: true });
try {
  const page = await browser.newPage(preset === 'low'
    ? { viewport: { width: 412, height: 915 }, deviceScaleFactor: 2.625, isMobile: true, hasTouch: true }
    : { viewport: { width: 1920, height: 1080 } });
  page.on('pageerror', (e) => console.log('  page error:', e.message));
  await page.goto(`${url}?harness=1&q=${preset}${qset ? `&qset=${qset}` : ''}${extra ? `&${extra}` : ''}`);
  await waitForApp(page);
  for (const pid of poses) {
    const p = POSES[pid];
    await page.evaluate(([x, y, a, h, pt]) => window.__accra.look(x, y, a, h, pt), [p.x, p.y, p.agl, p.heading, p.pitch]);
    await page.evaluate(() => window.__accra.idle(90000));
    const row = [];
    for (const [name, v] of Object.entries(variants)) {
      const r = await page.evaluate(async (o) => {
        window.__accra.setTerrain(o);
        await new Promise((res) => setTimeout(res, 500));
        const gpu = [], dt = [];
        let last = performance.now();
        await new Promise((res) => {
          let n = 0;
          const f = () => {
            const now = performance.now();
            dt.push(now - last); last = now;
            const g = window.__accra.stats().gpuMs;
            if (g > 0) gpu.push(g);
            if (++n < 240) requestAnimationFrame(f); else res();
          };
          requestAnimationFrame(f);
        });
        gpu.sort((a, b) => a - b); dt.sort((a, b) => a - b);
        const s = window.__accra.stats();
        return { frame: dt[dt.length >> 1], gpu: gpu[gpu.length >> 1] ?? -1, tris: s.tris, calls: s.calls };
      }, v);
      row.push(`${name} ${r.frame.toFixed(2)} ms (${(r.tris / 1e6).toFixed(2)} M tris, ${r.calls} draws, timer ${r.gpu.toFixed(1)})`);
    }
    console.log(pid.padEnd(7), row.join(' | '));
  }
} finally {
  await browser.close();
}
