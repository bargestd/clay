// Frame time at named poses, against a running dev server, uncapped (no vsync) and interleaved over rounds: what a
// place costs, for a before and an after (a model, a street's buildings). Each round visits every pose in turn and
// takes the median frame interval over 240 frames once the page is idle; the report is the median of the rounds,
// with draw calls, triangles, the GPU memory estimate and the main-thread time. The first pose is visited again at
// the end of each round as a reference: if its two readings differ by more than 0.3 ms the machine was not quiet.
//   node tools/poseprof.mjs --base=http://localhost:5175/ --posefile=tools/hero/poses.json --poses=npa-n1,mc-air
//   options: --rounds=3 --q=high|low|medium|ultra --extra=m5=1 (more URL parameters) --json (one line of JSON at the end)
// Poses are those of tools/hero/make_poses.py: a point, a heading, a height, a pitch, and how far back the camera stands.
import { readFile } from 'node:fs/promises';
import { launchGpuBrowser, waitForApp } from './lib.mjs';

const args = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => {
  const [k, ...v] = a.slice(2).split('=');
  return [k, v.length ? v.join('=') : '1'];
}));
const base = args.base ?? 'http://localhost:5173/';
const preset = args.q ?? 'high';
const rounds = Number(args.rounds ?? 3);
const all = JSON.parse(await readFile(args.posefile ?? 'tools/hero/poses.json', 'utf8'));
const want = (args.poses ?? '').split(',').filter(Boolean);
const poses = want.map((id) => all.find((p) => p.id === id)).filter(Boolean);
if (!poses.length) { console.error('no poses: --poses=a,b from the pose file'); process.exit(1); }
const VIEW = { low: { width: 412, height: 915 }, medium: { width: 1600, height: 900 }, high: { width: 1920, height: 1080 }, ultra: { width: 2560, height: 1440 } };
const median = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];

const browser = await launchGpuBrowser({ uncapped: true });
try {
  const page = await browser.newPage(preset === 'low'
    ? { viewport: VIEW.low, deviceScaleFactor: 2.625, isMobile: true, hasTouch: true }
    : { viewport: VIEW[preset] ?? VIEW.high });
  page.on('pageerror', (e) => console.log('  page error:', e.message));
  await page.goto(`${base}?harness=1&q=${preset}${args.extra ? `&${args.extra}` : ''}`);
  await waitForApp(page);
  const sample = async (p) => {
    const h = (p.heading * Math.PI) / 180;
    const x = p.x - Math.sin(h) * (p.back ?? 0), y = p.y - Math.cos(h) * (p.back ?? 0);
    await page.evaluate(([x, y, a, hd, pt]) => window.__accra.look(x, y, a, hd, pt), [x, y, p.agl, p.heading, p.pitch]);
    await page.evaluate(() => window.__accra.idle(90000));
    return page.evaluate(async () => {
      await new Promise((res) => setTimeout(res, 500));
      const dt = [];
      let last = performance.now();
      await new Promise((res) => {
        let n = 0;
        const f = () => {
          const now = performance.now();
          dt.push(now - last); last = now;
          if (++n < 240) requestAnimationFrame(f); else res();
        };
        requestAnimationFrame(f);
      });
      dt.sort((a, b) => a - b);
      const s = window.__accra.stats();
      return { frame: dt[dt.length >> 1], p99: dt[Math.floor(dt.length * 0.99)], calls: s.calls, tris: s.tris, gpuMB: s.gpuMemMB, cpu: s.cpuMs?.frame ?? -1,
        landmarksMB: (s.memory?.landmarks ?? 0) / 1048576, wallsMB: (s.memory?.walls ?? 0) / 1048576 };
    });
  };
  const got = new Map(poses.map((p) => [p.id, []]));
  const ref = [];
  for (let r = 0; r < rounds; r++) {
    for (const p of poses) got.get(p.id).push(await sample(p));
    const again = await sample(poses[0]);
    ref.push(again.frame - got.get(poses[0].id)[r].frame);
  }
  const out = {};
  for (const p of poses) {
    const rs = got.get(p.id), last = rs[rs.length - 1];
    out[p.id] = { frame: median(rs.map((x) => x.frame)), p99: median(rs.map((x) => x.p99)), calls: last.calls, tris: last.tris, gpuMB: last.gpuMB, cpu: median(rs.map((x) => x.cpu)),
      landmarksMB: last.landmarksMB, wallsMB: last.wallsMB };
    console.log(`${p.id.padEnd(14)} ${out[p.id].frame.toFixed(2)} ms  (rounds ${rs.map((x) => x.frame.toFixed(2)).join(' ')}; p99 ${out[p.id].p99.toFixed(2)})  ${last.calls} draws, `
      + `${(last.tris / 1e6).toFixed(3)} M tris, ${last.gpuMB.toFixed(0)} MB GPU (landmarks ${last.landmarksMB.toFixed(2)}, walls ${last.wallsMB.toFixed(2)}), main thread ${out[p.id].cpu.toFixed(2)} ms`);
  }
  console.log(`reference (${poses[0].id} again at the end of each round): ${ref.map((d) => (d >= 0 ? '+' : '') + d.toFixed(2)).join(' ')} ms`);
  if (args.json) console.log(JSON.stringify({ preset, rounds, out, ref }));
} finally {
  await browser.close();
}
