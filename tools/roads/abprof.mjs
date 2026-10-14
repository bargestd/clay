// Same-build A/B at fixed poses (perf-measure): the median uncapped frame interval over 240 frames, per variant, where
// a variant is a query string added to the page's URL (a Quality field through qset, or a switch like wear=0). One page
// at a time (pages drawing side by side share the GPU and measure each other), in the order given, so "A,B,A,B"
// brackets the run: the two A's must agree or the run is not usable.
//   node tools/roads/abprof.mjs --variants="wear=0;wear=2;wear=0;wear=2" --poses=ring-kerb,legon-grain,ring-air
//   node tools/roads/abprof.mjs --variants="qset=grade:0;;qset=grade:0;" --posefile=tools/roads/cutposes.json --poses=dimples-n1,ug-air
//   options: --q=ultra --size=2560x1440 (default: the preset's bench viewport) --rounds=3 --base=http://127.0.0.1:5177/
//            --preview [--no-build]: measure the production build on a server of its own instead of a dev server
//            (set OUT_DIR and PREVIEW_PORT as for the bench: OUT_DIR=dist-roads PREVIEW_PORT=4178)
// Also prints draw calls, triangles, GPU memory by the registry, heap, and the road layers' worker time per chunk.
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ROOT, build, launchGpuBrowser, startPreview, waitForApp } from '../lib.mjs';

const argv = process.argv.slice(2);
const opt = (k, d) => argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
let preview = null;
if (argv.includes('--preview')) {
  if (!argv.includes('--no-build')) build();
  preview = await startPreview();
}
const base = preview ? preview.url : opt('base', 'http://127.0.0.1:5177/');
const preset = opt('q', 'ultra');
// the benchmark's viewports (perf-gate budgets.md)
const BENCH = { low: '412x915', medium: '1600x900', high: '1920x1080', ultra: '2560x1440' };
const [W, H] = opt('size', BENCH[preset]).split('x').map(Number);
const poses = JSON.parse(await readFile(join(ROOT, opt('posefile', 'tools/roads/wearposes.json')), 'utf8'));
const want = opt('poses', 'ring-eye,ring-kerb,legon-down,ring-air').split(',');
const variants = opt('variants', 'wear=0;wear=2;wear=0;wear=2').split(';');
const ROUNDS = Number(opt('rounds', 3));

async function measure(page) {
  return page.evaluate(async () => {
    await new Promise((r) => setTimeout(r, 400));
    const dt = [];
    let last = performance.now();
    await new Promise((res) => {
      let n = 0;
      const f = () => { const now = performance.now(); dt.push(now - last); last = now; if (++n < 240) requestAnimationFrame(f); else res(); };
      requestAnimationFrame(f);
    });
    dt.sort((a, b) => a - b);
    const s = window.__accra.stats();
    return { p50: dt[120], p99: dt[237], calls: s.calls, tris: s.tris, gpu: s.gpuMemMB, heap: (performance.memory?.usedJSHeapSize ?? 0) / 1048576,
      cpu: s.cpuMs?.frame ?? 0, roads: s.layers?.roads?.genMsAvg ?? 0, detail: s.layers?.detail?.genMsAvg ?? 0 };
  });
}

const browser = await launchGpuBrowser({ uncapped: true });
const rows = {};      // pose -> variant label -> samples
try {
  for (let vi = 0; vi < variants.length; vi++) {
    const v = variants[vi], label = `${v || 'default'} #${vi + 1}`;
    const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
    page.on('pageerror', (e) => console.log('  page error:', e.message));
    await page.goto(`${base}?harness=1&q=${preset}${v ? '&' + v : ''}`);
    await waitForApp(page);
    for (const id of want) {
      const p = poses.find((x) => x.id === id);
      if (!p) { console.log('no pose', id); continue; }
      const h = (p.heading * Math.PI) / 180;
      await page.evaluate(([x, y, a, hd, pt]) => window.__accra.look(x, y, a, hd, pt), [p.x - Math.sin(h) * (p.back ?? 0), p.y - Math.cos(h) * (p.back ?? 0), p.agl, p.heading, p.pitch]);
      await page.evaluate(() => window.__accra.idle(90000));
      await page.waitForTimeout(1500);
      rows[id] ??= {};
      for (let k = 0; k < ROUNDS; k++) (rows[id][label] ??= []).push(await measure(page));
    }
    await page.close();
  }
} finally {
  await browser.close();
  preview?.stop();
}
const med = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];
console.log(`preset ${preset}, ${W}x${H}, ${ROUNDS} rounds x 240 frames, uncapped`);
for (const [id, byV] of Object.entries(rows)) {
  console.log(`\n${id}`);
  for (const [label, rs] of Object.entries(byV)) {
    console.log(`  ${label.padEnd(28)} p50 ${med(rs.map((r) => r.p50)).toFixed(2).padStart(6)} ms (${rs.map((r) => r.p50.toFixed(1)).join(' ')})  p99 ${med(rs.map((r) => r.p99)).toFixed(1).padStart(5)}  `
      + `cpu ${med(rs.map((r) => r.cpu)).toFixed(2)}  ${String(rs[0].calls).padStart(4)} draws  ${(rs[0].tris / 1e6).toFixed(2)} M tris  gpu ${rs[0].gpu.toFixed(0)} MB  heap ${rs[0].heap.toFixed(0)} MB  `
      + `gen roads ${rs[0].roads.toFixed(1)} detail ${rs[0].detail.toFixed(1)} ms/chunk`);
  }
}
