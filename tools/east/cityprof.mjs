// What a bigger city costs at fixed poses, against a running dev server, uncapped: the frame interval (median and
// p99 over 240 frames), the 4 Hz streaming pass (stats().cpuMs.stream), draws, triangles, GPU memory by kind and the
// JS heap, after the page reports idle. Run it on the first city's data and on the city with the east, same build.
//   node tools/east/cityprof.mjs --url=http://127.0.0.1:5196/ --poses=bench,air,tema --q=high --tag=after
import { launchGpuBrowser, waitForApp } from '../lib.mjs';

const POSES = {
  bench: { x: 1452, y: -7145, heading: 0, agl: 150, pitch: -18 },
  street: { x: 1089.5, y: -4326.9, heading: 77, agl: 1.7, pitch: -3 },
  air: { x: 2500, y: -2000, heading: 25, agl: 600, pitch: -25 },
  high: { x: 6000, y: 0, heading: 80, agl: 2500, pitch: -30 },
  tema: { x: 22500, y: 3300, heading: 60, agl: 150, pitch: -18 },
  ashaiman: { x: 21000, y: 9300, heading: 0, agl: 150, pitch: -18 },
  prampram: { x: 36100, y: 11600, heading: 300, agl: 150, pitch: -18 },
  afienya: { x: 24900, y: 20800, heading: 200, agl: 150, pitch: -18 },
  temastreet: { x: 22700, y: 3700, heading: 40, agl: 1.7, pitch: -3 },
  // the first city looking east over its old edge (Spintex, Teshie), where the east now continues the city
  edge: { x: 8500, y: 1500, heading: 90, agl: 300, pitch: -15 },
};
const args = process.argv.slice(2);
const opt = (k, d) => args.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const url = opt('url', 'http://127.0.0.1:5196/');
const preset = opt('q', 'high');
const qset = opt('qset', '');
const extra = opt('extra', '');
const poses = opt('poses', 'bench,air').split(',');
const tag = opt('tag', '');

const browser = await launchGpuBrowser({ uncapped: true });
try {
  const page = await browser.newPage(preset === 'low'
    ? { viewport: { width: 412, height: 915 }, deviceScaleFactor: 2.625, isMobile: true, hasTouch: true }
    : { viewport: { width: 1920, height: 1080 } });
  page.on('pageerror', (e) => console.log('  page error:', e.message));
  const t0 = Date.now();
  await page.goto(`${url}?harness=1&q=${preset}${qset ? `&qset=${qset}` : ''}${extra ? `&${extra}` : ''}`);
  await waitForApp(page);
  const boot = await page.evaluate(() => { const s = window.__accra.stats(); return { flyableMs: window.__accra.flyableMs, flyableMB: +((window.__accra.flyableBytes ?? 0) / 1048576).toFixed(2), gpuMB: +s.gpuMemMB.toFixed(1), heapMB: Math.round((performance.memory?.usedJSHeapSize ?? 0) / 1048576), timings: s.timings }; });
  console.log(`${tag} ${preset}: app ready in ${((Date.now() - t0) / 1000).toFixed(1)} s`, JSON.stringify(boot).slice(0, 400));
  for (const pid of poses) {
    const p = POSES[pid];
    await page.evaluate(([x, y, a, h, pt]) => window.__accra.look(x, y, a, h, pt), [p.x, p.y, p.agl, p.heading, p.pitch]);
    await page.evaluate(() => window.__accra.idle(90000));
    const r = await page.evaluate(async () => {
      const dt = [], st = [];
      let last = performance.now();
      await new Promise((res) => {
        let n = 0;
        const f = () => {
          const now = performance.now();
          dt.push(now - last); last = now;
          if ((n & 15) === 0) st.push(window.__accra.stats().cpuMs.stream);
          if (++n < 240) requestAnimationFrame(f); else res();
        };
        requestAnimationFrame(f);
      });
      dt.sort((a, b) => a - b); st.sort((a, b) => a - b);
      const s = window.__accra.stats();
      return { p50: dt[120], p99: dt[237], stream: st[st.length >> 1], streamMax: st[st.length - 1], cpu: s.cpuMs,
        draws: s.calls, tris: s.tris, gpuMB: +s.gpuMemMB.toFixed(1), mem: s.memory, heapMB: Math.round((performance.memory?.usedJSHeapSize ?? 0) / 1048576) };
    });
    console.log(`  ${pid}: p50 ${r.p50.toFixed(2)} p99 ${r.p99.toFixed(2)} ms | stream pass ${r.stream} (max ${r.streamMax}) ms | frame cpu ${r.cpu.frame} render ${r.cpu.render} | draws ${r.draws} tris ${r.tris} | gpu ${r.gpuMB} MB heap ${r.heapMB} MB | ${JSON.stringify(r.mem)}`);
  }
} finally {
  await browser.close();
}
