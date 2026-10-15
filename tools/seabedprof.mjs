// What the sea bed's depth and relief cost (pipeline terrain.py seabed, terrain.ts bedRelief): the frame at fixed poses
// with the old bed against the new one, and the new one without its relief, uncapped, interleaved rounds (one page load
// a variant: the data folder and the Quality field are read at load), median of 240 frames each; with gpuocean (WebGPU).
// A production build in its own folder and port, so other sessions' edits do not reload the page.
//   OUT_DIR=dist-m5 PREVIEW_PORT=4192 node tools/seabedprof.mjs [--no-build] [--rounds=3] [--q=high]
//     [--before=v1] [--after=v1-seabed] [--live]
// --live: the relief alone, switched on and off on one page (__accra.setTerrain bedRelief) in --rounds
// interleaved pairs at each pose, with the city's reference pose before and after: steadier on a loaded machine than a
// page load a variant.
import { build, launchGpuBrowser, OUT_DIR, startPreview, waitForApp } from './lib.mjs';

const args = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => { const [k, v] = a.slice(2).split('='); return [k, v ?? '1']; }));
const rounds = Number(args.rounds ?? 3), q = args.q ?? 'high';
const VARIANTS = [
  { name: 'before', data: args.before ?? 'v1', relief: 0 },
  { name: 'after', data: args.after ?? 'v1-seabed', relief: 1 },
  { name: 'after, no relief', data: args.after ?? 'v1-seabed', relief: 0 },
];
// x, y (m), height above the ground (over the sea: above the bed), heading, pitch
const POSES = [
  { name: 'reference (city)', p: [2880, 690, 150, 30, -30] },
  { name: 'under the water off Tema, 3 m over the bed', p: [20000, -1500, 3, 200, -30] },
  { name: 'under the water off Tema, level', p: [19700, -1800, 4, 120, -8] },
  { name: 'the sea from 90 m', p: [20000, -600, 90, 180, -32], asl: true },
  { name: 'the sea off La from 420 m', p: [7600, -6900, 420, 40, -22], asl: true },
];
// (asl: the height is above sea level, not above the ground, which over the sea is the bed and moves with it)
const goTo = (page, pose) => page.evaluate(async ([p, asl]) => {
  const g = asl ? window.__accra.editor.host.terrain.heightAt(p[0], p[1]) : 0;
  window.__accra.look(p[0], p[1], p[2] - g, p[3], p[4]);
  await window.__accra.idle(90000);
  await new Promise((t) => setTimeout(t, 1500));
}, [pose.p, !!pose.asl]);
if (!args['no-build']) build();
const server = await startPreview();
const browser = await launchGpuBrowser({ uncapped: true });
const measure = (page) => page.evaluate(async () => {
  await new Promise((r) => setTimeout(r, 700));
  const dt = [];
  let last = performance.now();
  await new Promise((res) => { let k = 0; const f = () => { const now = performance.now(); dt.push(now - last); last = now; if (++k < 240) requestAnimationFrame(f); else res(); }; requestAnimationFrame(f); });
  dt.sort((a, b) => a - b);
  const s = window.__accra.stats();
  return { ms: dt[dt.length >> 1], draws: s.calls, tris: s.tris, decodeMs: s.timings?.terrainDecode };
});
const res = {};
try {
  if (args.live) {
    const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
    await page.goto(`${server.url}?q=${q}&data=${args.after ?? 'v1-seabed'}`);
    await waitForApp(page);
    await page.waitForFunction(() => window.__accra?.editor, null, { timeout: 180000, polling: 250 });
    const relief = (v) => page.evaluate((x) => { window.__accra.setTerrain({ bedRelief: x }); return 1; }, v);
    for (const pose of POSES) {
      await goTo(page, pose);
      for (let r = 0; r < rounds; r++) {
        if (!(await relief(1))) throw new Error('no uBedRelief uniform found');
        ((res[pose.name] ??= {})['relief on'] ??= []).push(await measure(page));
        await relief(0);
        ((res[pose.name] ??= {})['relief off'] ??= []).push(await measure(page));
      }
    }
    await goTo(page, POSES[0]);
    res['reference (city), again'] = { 'relief off': [await measure(page)] };
  }
  for (let r = 0; r < (args.live ? 0 : rounds); r++) {
    for (const v of VARIANTS) {
      const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
      await page.goto(`${server.url}?q=${q}&data=${v.data}&qset=bedRelief:${v.relief}`);
      await waitForApp(page);
      await page.waitForFunction(() => window.__accra?.editor, null, { timeout: 180000, polling: 250 });
      const sea = await page.evaluate(() => ({ gpu: !!window.__accra.gpuSea, note: window.__accra.seaNote }));
      if (!sea.gpu) console.log(`  (${v.name}: no gpuocean: ${sea.note})`);
      for (const pose of POSES) {
        await goTo(page, pose);
        const m = await measure(page);
        ((res[pose.name] ??= {})[v.name] ??= []).push(m);
      }
      await page.close();
    }
  }
} finally {
  await browser.close();
  server.stop();
}
const med = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];
console.log(`seabedprof (${OUT_DIR}, ${q}, 1920x1080, uncapped, median of ${rounds} x 240 frames)`);
for (const [pose, vs] of Object.entries(res)) {
  console.log(pose);
  for (const [name, ms] of Object.entries(vs)) {
    console.log(`  ${name.padEnd(18)} ${med(ms.map((m) => m.ms)).toFixed(2)} ms (${ms.map((m) => m.ms.toFixed(2)).join('/')}), draws ${ms.at(-1).draws}, triangles ${ms.at(-1).tris}, terrain decoded in ${med(ms.map((m) => m.decodeMs ?? 0)).toFixed(0)} ms`);
  }
}
