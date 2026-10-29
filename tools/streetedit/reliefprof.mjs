// What the relief of earth and gravel close up costs (Quality.dirtRelief, src/render/roadMaterial.ts: parallax through
// the scans' height on the road layers' laterite, rough laterite and gravel): the same build with the field at 0 (no
// code) and at the preset's value, one page a variant (it is a shader define, read at load), interleaved over rounds
// (A, B, A, B...), at fixed poses (down a laterite road in Labadi at eye height and from 20 m, Danquah Circle's paving,
// and the junction and street poses of tools/poles/poses.json): the median uncapped frame interval over 240 frames once
// the page is idle, with draw calls, triangles, the GPU memory estimate and the main thread's time. The first pose
// again at each page's end is the reference.
//   node tools/streetedit/reliefprof.mjs [--base=http://127.0.0.1:5193/] [--q=high] [--rounds=3] [--poses=a,b] [--off=dirtRelief:0,dirtReliefFar:0]
//   node tools/streetedit/reliefprof.mjs --inpage [--far=<m>] [--pairs=6]
import { readFile } from 'node:fs/promises';
import { launchGpuBrowser, waitForApp } from '../lib.mjs';

const args = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => { const [k, ...v] = a.slice(2).split('='); return [k, v.length ? v.join('=') : '1']; }));
const base = args.base ?? 'http://127.0.0.1:5193/';
const preset = args.q ?? 'high';
const rounds = Number(args.rounds ?? 3);
const api = 'none';
const what = 'dirt relief';
const all = JSON.parse(await readFile(new URL('../poles/poses.json', import.meta.url), 'utf8'));
all.push({ id: 'dirt-eye', x: 5200, y: -4797.1, agl: 1.7, heading: 119, pitch: -8 }, { id: 'dirt-down', x: 5200, y: -4797.1, agl: 1.7, heading: 119, pitch: -30 },
  { id: 'dirt-air', x: 5190, y: -4791, agl: 20, heading: 119, pitch: -35 }, { id: 'pav-eye', x: 4196, y: -5462, agl: 1.7, heading: 30, pitch: -15 });
const want = (args.poses ?? 'dirt-eye,dirt-down,dirt-air,pav-eye,jn-a,ring-eye').split(',');
const poses = want.map((id) => all.find((p) => p.id === id)).filter(Boolean);
const VIEW = { medium: { width: 1600, height: 900 }, high: { width: 1920, height: 1080 }, ultra: { width: 2560, height: 1440 } };
const median = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];
const variants = [['off', args.off ?? 'dirtRelief:0,dirtReliefFar:0'], ['on', '']];

const browser = await launchGpuBrowser({ uncapped: true });
const frames = (n) => new Promise((res) => {
  const dt = [];
  let last = performance.now(), k = 0;
  const f = () => { const now = performance.now(); dt.push(now - last); last = now; if (++k < n) requestAnimationFrame(f); else res(dt.sort((a, b) => a - b)[dt.length >> 1]); };
  requestAnimationFrame(f);
});
// --inpage: one page at the preset, the relief's range set to 0 (the loop skipped) and back in turn at each pose
// (--pairs=6 of 120 frames): what its steps cost in the same streaming state (not the code's own size)
if (args.inpage) {
  try {
    const page = await browser.newPage({ viewport: VIEW[preset] ?? VIEW.high });
    page.on('pageerror', (e) => console.log('  page error:', e.message));
    await page.goto(`${base}?harness=1&q=${preset}`);
    await waitForApp(page);
    console.log(`${preset}, in one page: the relief's range 0 / as the preset has it, ${args.pairs ?? 6} pairs of 120 frames a pose (median of each, ms)`);
    for (const p of poses) {
      await page.evaluate(([x, y, a, hd, pt]) => window.__accra.look(x, y, a, hd, pt), [p.x, p.y, p.agl, p.heading, p.pitch]);
      await page.evaluate(() => window.__accra.idle(90000));
      const r = await page.evaluate(async ([pairs, src, farArg]) => {
        const frames = eval(src), u = window.__accra.roadUniforms.uReliefFar, far = farArg || u.value, off = [], on = [];
        await new Promise((res) => setTimeout(res, 800));
        for (let k = 0; k < pairs; k++) {
          u.value = 0; await frames(20); off.push(await frames(120));
          u.value = far; await frames(20); on.push(await frames(120));
        }
        const med = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];
        return { off: med(off), on: med(on), diff: med(on.map((v, i) => v - off[i])), offs: off, ons: on, far };
      }, [Number(args.pairs ?? 6), frames.toString(), Number(args.far ?? 0)]);
      console.log(`${p.id.padEnd(10)} range 0 ${r.off.toFixed(2)}  ${r.far} m ${r.on.toFixed(2)}  (median of the pairs' differences ${r.diff >= 0 ? '+' : ''}${r.diff.toFixed(2)})  pairs ${r.offs.map((v, i) => `${v.toFixed(1)}/${r.ons[i].toFixed(1)}`).join(' ')}`);
    }
  } finally {
    await browser.close();
  }
  process.exit(0);
}
const got = {};
try {
  for (let r = 0; r < rounds; r++) {
    for (const [name, qset] of variants) {
      const page = await browser.newPage({ viewport: VIEW[preset] ?? VIEW.high });
      page.on('pageerror', (e) => console.log('  page error:', e.message));
      await page.goto(`${base}?harness=1&q=${preset}${qset ? `&qset=${qset}` : ''}`);
      await waitForApp(page);
      const sample = async (p) => {
        await page.evaluate(([x, y, a, hd, pt]) => window.__accra.look(x, y, a, hd, pt), [p.x, p.y, p.agl, p.heading, p.pitch]);
        await page.evaluate(() => window.__accra.idle(90000));
        return page.evaluate(async (api) => {
          await new Promise((res) => setTimeout(res, 800));
          const dt = [];
          let last = performance.now();
          await new Promise((res) => {
            let n = 0;
            const f = () => { const now = performance.now(); dt.push(now - last); last = now; if (++n < 240) requestAnimationFrame(f); else res(); };
            requestAnimationFrame(f);
          });
          dt.sort((a, b) => a - b);
          const s = window.__accra.stats(), g = window.__accra[api];
          return { frame: dt[dt.length >> 1], p99: dt[Math.floor(dt.length * 0.99)], calls: s.calls, tris: s.tris, gpuMB: s.gpuMemMB, cpu: s.cpuMs?.frame ?? -1,
            shown: g ? g.shown.join('/') : '-' };
        }, api);
      };
      for (const p of poses) ((got[name] ??= {})[p.id] ??= []).push(await sample(p));
      const again = await sample(poses[0]);
      (got[name].ref ??= []).push(again.frame - got[name][poses[0].id][r].frame);
      await page.close();
      console.log(`round ${r + 1} ${name} done`);
    }
  }
} finally {
  await browser.close();
}
console.log(`\n${preset} ${what}, ${rounds} rounds, uncapped median interval over 240 frames (ms)`);
for (const p of poses) {
  const a = got.off[p.id], b = got.on[p.id], la = a[a.length - 1], lb = b[b.length - 1];
  const fa = median(a.map((x) => x.frame)), fb = median(b.map((x) => x.frame));
  console.log(`${p.id.padEnd(13)} ${fa.toFixed(2)} -> ${fb.toFixed(2)} (${fb - fa >= 0 ? '+' : ''}${(fb - fa).toFixed(2)})  rounds off ${a.map((x) => x.frame.toFixed(2)).join(' ')} | on ${b.map((x) => x.frame.toFixed(2)).join(' ')}`
    + `  p99 ${median(a.map((x) => x.p99)).toFixed(1)} -> ${median(b.map((x) => x.p99)).toFixed(1)}  draws ${la.calls} -> ${lb.calls}  tris ${(la.tris / 1e6).toFixed(2)} -> ${(lb.tris / 1e6).toFixed(2)} M`
    + `  GPU ${la.gpuMB.toFixed(0)} -> ${lb.gpuMB.toFixed(0)} MB  main ${median(a.map((x) => x.cpu)).toFixed(2)} -> ${median(b.map((x) => x.cpu)).toFixed(2)} ms  near/far ${lb.shown}`);
}
console.log(`reference (${poses[0].id} again at each page's end): off ${got.off.ref.map((d) => d.toFixed(2)).join(' ')}  on ${got.on.ref.map((d) => d.toFixed(2)).join(' ')}`);
