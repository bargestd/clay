// The editor's cost (src/editor): the median uncapped frame interval over 240 frames at fixed poses, with the page's
// own UI showing (no `harness`, unlike tools/profile.mjs, which hides it), in play mode and with the editor open.
// Rounds interleave the variants; each round reloads nothing, the variants switch live through __accra.editor.
//   node tools/editor/uiprof.mjs --url=http://127.0.0.1:5186/ --rounds=3
//   node tools/editor/uiprof.mjs '{"play":{"edit":false},"edit":{"edit":true}}' --url=http://127.0.0.1:5186/
//   node tools/editor/uiprof.mjs --extra=ui=0      (a page with no editor UI mounted at all)
import { launchGpuBrowser, waitForApp } from '../lib.mjs';

const POSES = {
  bench: { x: 1452, y: -7145, heading: 0, agl: 150, pitch: -18 },
  street: { x: 1089.5, y: -4326.9, heading: 77, agl: 1.7, pitch: -3 },
  air: { x: 2500, y: -2000, heading: 25, agl: 600, pitch: -25 },
};
const args = process.argv.slice(2);
const variants = JSON.parse(args.find((a) => !a.startsWith('--')) ?? '{"play":{"edit":false}}');
const rounds = Number(args.find((a) => a.startsWith('--rounds='))?.slice(9) ?? 3);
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
  await page.goto(`${url}?q=${preset}${qset ? `&qset=${qset}` : ''}${extra ? `&${extra}` : ''}`);
  await waitForApp(page);
  for (const pid of poses) {
    const p = POSES[pid];
    await page.evaluate(([x, y, a, h, pt]) => window.__accra.look(x, y, a, h, pt), [p.x, p.y, p.agl, p.heading, p.pitch]);
    await page.evaluate(() => window.__accra.idle(90000));
    const res = {};
    for (let round = 0; round < rounds; round++) for (const [name, v] of Object.entries(variants)) {
      const r = await page.evaluate(async (o) => {
        await window.__accra.editor?.setOpen(!!o.edit);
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
      (res[name] ??= []).push(r);
    }
    const med = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];
    console.log(pid.padEnd(7), Object.entries(res).map(([name, rs]) =>
      `${name} ${med(rs.map((r) => r.frame)).toFixed(2)} ms [${rs.map((r) => r.frame.toFixed(2)).join(' ')}] (${(rs[0].tris / 1e6).toFixed(2)} M tris, ${rs[0].calls} draws)`).join(' | '));
  }
} finally {
  await browser.close();
}
