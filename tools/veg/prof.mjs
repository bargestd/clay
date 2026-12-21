// What the vegetation costs, at fixed poses: the uncapped frame interval with it off and on, interleaved on one page
// (window.__accra.veg.setEnabled: hides every draw of it and stops its work each frame), the median of 240 frames a
// round; draw calls and triangles each way; what it drew; and the selector's own time over 200 runs at the pose.
// Starts its own dev server (tools/vite.veg.config.ts, :5184) unless --base= names one.
//   node tools/veg/prof.mjs --q=high [--poses=bench,street,air,legon-air,...] [--rounds=4] [--qset=a:b] [--extra=light=0]
//   --ablate=achimota-eye,airport-res-eye   also: the cost part by part at those poses
//   --toggle=grass   switch the grass blades (window.__accra.grass.setEnabled) instead of the vegetation
//   --toggle=shrubs  switch the shrubs' models (near and far rungs) against every shrub as its impostor
//   --toggle=hide    switch the hiding of plants behind what stands in front (Quality.vegHide), the vegetation on
// The first pose is measured again at the end: if its two rows differ by more than 0.3 ms the machine was not quiet
// (another session's game tab drawing) and the run is not usable (perf-measure).
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ROOT, launchGpuBrowser, waitForApp } from '../lib.mjs';
import { startVegServer } from './server.mjs';

const args = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => {
  const i = a.indexOf('=');
  return i < 0 ? [a.slice(2), '1'] : [a.slice(2, i), a.slice(i + 1)];
}));
const preset = args.q ?? 'high';
const VIEW = {
  low: { viewport: { width: 412, height: 915 }, deviceScaleFactor: 2.625, isMobile: true, hasTouch: true },
  medium: { viewport: { width: 1600, height: 900 } }, high: { viewport: { width: 1920, height: 1080 } }, ultra: { viewport: { width: 2560, height: 1440 } },
};
const all = JSON.parse(await readFile(join(ROOT, 'tools/veg/poses.json'), 'utf8'));
const want = (args.poses ?? 'bench,street,air,legon-air,achimota-air,airport-res-low,airport-res-eye,legon-eye,achimota-eye,high').split(',');
const rounds = Number(args.rounds ?? 4);
const server = args.base ? null : await startVegServer();
const base = args.base ?? server.url;

const browser = await launchGpuBrowser({ uncapped: true });
try {
  const page = await browser.newPage(VIEW[preset]);
  page.on('pageerror', (e) => console.log('  page error:', e.message));
  page.on('console', (m) => { if (m.type() === 'error') console.log('  console error:', m.text().slice(0, 300)); });
  await page.goto(`${base}?harness=1&q=${preset}&veg=${args.veg ?? '1'}${args.qset ? `&qset=${args.qset}` : ''}${args.extra ? `&${args.extra}` : ''}`);
  await waitForApp(page);
  // what starts after the city is flyable (the ground textures, the street life, the vegetation's own load) must be
  // in before the first pose, or the first rows measure it arriving
  await page.evaluate(() => window.__accra.idle(120000));
  await page.waitForTimeout(Number(args.warm ?? 25000));
  const gpu = await page.evaluate(() => window.__accra.gpu);
  console.log(`${preset}, ${VIEW[preset].viewport.width}x${VIEW[preset].viewport.height}${args.qset ? `, qset ${args.qset}` : ''}${args.extra ? `, ${args.extra}` : ''}; ${rounds} rounds x 240 frames, uncapped; ${gpu}`);
  console.log('pose             off ms   on ms   delta  (rounds off | on)            draws off>on   tris off>on (M)   cards/mid/far/shadow  list tris  worker select p50/p99/max ms (visited); main-thread apply ms avg/max');
  for (const id of [...want, want[0]]) {
    const p = all.find((q) => q.id === id);
    if (!p) { console.log(`no pose ${id}`); continue; }
    await page.evaluate(([x, y, a, h, pt]) => window.__accra.look(x, y, a, h, pt), [p.x, p.y, p.agl, p.heading, p.pitch]);
    await page.evaluate(() => window.__accra.idle(120000));
    const r = await page.evaluate(async ([rounds, sys]) => {
      // (--toggle=shrubs: the shrubs' models against their impostors, vegetation on)
      const A = window.__accra, veg = sys === 'veg' || sys === 'shrubs' || sys === 'hide' ? A.veg : null;
      const T = sys === 'shrubs' ? { setEnabled: (on) => A.veg.setShrubDetail(on) } : sys === 'hide' ? { setEnabled: (on) => A.veg.setHide(on) } : A[sys];
      const frames = (n) => new Promise((res) => {
        const dt = []; let last = performance.now(), k = 0;
        const f = () => { const now = performance.now(); dt.push(now - last); last = now; if (++k < n) requestAnimationFrame(f); else { dt.sort((a, b) => a - b); res(dt[dt.length >> 1]); } };
        requestAnimationFrame(f);
      });
      const out = { off: [], on: [], s: {} };
      for (let k = 0; k < rounds; k++) {
        for (const on of [false, true]) {
          T?.setEnabled(on);
          await new Promise((res) => setTimeout(res, 400));
          out[on ? 'on' : 'off'].push(await frames(240));
          const s = A.stats();
          const o2 = (out.s[on ? 'on' : 'off'] ??= { calls: 0, tris: 0, render: [], frame: [] });
          o2.calls = s.calls; o2.tris = s.tris; o2.veg = s.veg;
          if (s.cpuMs) { o2.render.push(s.cpuMs.render); o2.frame.push(s.cpuMs.frame); }
        }
      }
      out.sel = veg ? await veg.benchSelect(200) : null;
      // (the hiding: the selector's time with it off too)
      if (sys === 'hide') { T.setEnabled(false); await new Promise((res) => setTimeout(res, 400)); out.selOff = await veg.benchSelect(200); T.setEnabled(true); }
      out.veg = veg ? A.stats().veg : null;
      out.grass = A.stats().grass ?? null;
      return out;
    }, [rounds, args.toggle ?? 'veg']);
    const med = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];
    const off = med(r.off), on = med(r.on), v = r.veg, f = (x) => x.toFixed(2);
    console.log(`${id.padEnd(16)} ${f(off).padStart(6)}  ${f(on).padStart(6)}  ${(on - off >= 0 ? '+' : '') + f(on - off)}  (${r.off.map(f).join(' ')} | ${r.on.map(f).join(' ')})  `
      + `${r.s.off.calls}>${r.s.on.calls}  ${(r.s.off.tris / 1e6).toFixed(2)}>${(r.s.on.tris / 1e6).toFixed(2)}  `
      + (r.s.off.render.length ? `cpu render ${f(med(r.s.off.render))}>${f(med(r.s.on.render))} frame ${f(med(r.s.off.frame))}>${f(med(r.s.on.frame))}  ` : '')
      + (v ? `${v.cards}/${v.mid}/${v.far}/${v.shadow} shrubs ${v.shrubNear}/${v.shrubFar}  ${(v.listTris / 1e3).toFixed(0)} k  ` : '')
      + (r.grass ? `grass: ${r.grass.on ? 'on' : 'off'}, fields ${r.grass.fields}, stand-ins drawn ${r.grass.drawn} of ${r.grass.standIns}  ` : '')
      + (r.sel ? `${r.sel.p50.toFixed(2)}/${r.sel.p99.toFixed(2)}/${r.sel.max.toFixed(2)} (${r.sel.visited}); ${v.applyMs}/${v.applyMsMax}` : '')
      + (r.selOff ? `\n                 hiding off: ${r.s.off.veg.cards}/${r.s.off.veg.mid}/${r.s.off.veg.far} ${(r.s.off.veg.listTris / 1e3).toFixed(0)} k, select ${r.selOff.p50.toFixed(2)}/${r.selOff.p99.toFixed(2)} ms; on: ${r.s.on.veg.cards}/${r.s.on.veg.mid}/${r.s.on.veg.far} ${(r.s.on.veg.listTris / 1e3).toFixed(0)} k, hid ${r.s.on.veg.hidden} plants` : ''));
  }
  // --ablate=pose[,pose]: where the cost is. The parts are taken away one after the other (by mesh name, through the
  // harness's layer switch), interleaved over the rounds; each row is the frame with everything up to that part removed
  for (const id of (args.ablate ? args.ablate.split(',') : [])) {
    const p = all.find((q) => q.id === id);
    if (!p) continue;
    await page.evaluate(([x, y, a, h, pt]) => window.__accra.look(x, y, a, h, pt), [p.x, p.y, p.agl, p.heading, p.pitch]);
    await page.evaluate(() => window.__accra.idle(120000));
    // (the leaders' names, src/render/vegetation.ts; a switch takes every object whose name starts with it, the longest
    // name last so that it wins: veg_crownfar over veg_crown, veg_trunkfar over veg_trunk)
    const steps = [['all on', []], ['- leaf cards', ['veg_canopy']], ['- far crowns', ['veg_crownfar']], ['- mid crowns', ['veg_crown']],
      ['- far trunks', ['veg_trunkfar']], ['- near trunks', ['veg_trunk']], ['- impostors', ['vegfar']], ['- shadow casters', ['vegshadow_']]];
    const r = await page.evaluate(async ([steps, rounds]) => {
      const A = window.__accra;
      const frames = (n) => new Promise((res) => {
        const dt = []; let last = performance.now(), k = 0;
        const f = () => { const now = performance.now(); dt.push(now - last); last = now; if (++k < n) requestAnimationFrame(f); else { dt.sort((a, b) => a - b); res(dt[dt.length >> 1]); } };
        requestAnimationFrame(f);
      });
      const names = steps.flatMap((s) => s[1]).sort((a, b) => a.length - b.length);
      const out = steps.map(() => []);
      for (let k = 0; k < rounds; k++) {
        for (let i = 0; i < steps.length; i++) {
          const L = {};
          names.forEach((n) => { L[n] = true; });
          for (let j = 0; j <= i; j++) steps[j][1].forEach((n) => { L[n] = false; });
          A.setTerrain({ layers: L });
          await new Promise((res) => setTimeout(res, 300));
          out[i].push(await frames(180));
        }
      }
      const L = {};
      names.forEach((n) => { L[n] = true; });
      A.setTerrain({ layers: L });
      return out;
    }, [steps, rounds]);
    const med = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];
    console.log(`ablation at ${id} (ms a frame, median of ${rounds} rounds x 180 frames; each row has the parts above it removed too):`);
    let prev = null;
    steps.forEach(([name], i) => {
      const v = med(r[i]);
      console.log(`  ${name.padEnd(28)} ${v.toFixed(2)}${prev === null ? '' : `  (${(v - prev >= 0 ? '+' : '') + (v - prev).toFixed(2)})`}   rounds ${r[i].map((x) => x.toFixed(1)).join(' ')}`);
      prev = v;
    });
  }
  const m = await page.evaluate(() => { const s = window.__accra.stats(); return { mem: s.memory, heap: performance.memory?.usedJSHeapSize ?? 0, layer: s.layers.veg, veg: s.veg }; });
  const mb = (b) => (b / 1048576).toFixed(1);
  console.log(`memory (MB): veg chunks ${mb(m.mem.veg ?? 0)}, models and lists ${mb(m.mem.vegModels ?? 0)}, textures ${mb(m.mem.vegTextures ?? 0)}; heap ${mb(m.heap)}; `
    + `worker ${m.layer ? m.layer.genMsAvg.toFixed(2) : '-'} ms a chunk; plants loaded ${m.veg?.plants ?? 0}`);
} finally {
  await browser.close();
  server?.stop();
}
