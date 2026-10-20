// What the sea life costs (src/render/seaLife; Quality.seaLife, seaLifeCap, fish, seaAmbient, seaChase, plankton): the
// ambient layer everywhere under the water (no area drawn), the frame with it on against off (SeaLife.suspended: nothing
// drawn, asked or set, as with the camera out of the water), uncapped, interleaved rounds, the median of 240 frames
// each, at fixed poses off the lighthouse at Jamestown: under the water on the shallow shelf looking across its plants
// and rocks, on the bank's slope, in the deep water, under Weija Reservoir, beside a chase (a school of yellowfin through
// a bait ball, pinned there by the look-dev seam), above the water over the shelf, and in the air (the last two must
// cost nothing). Also each pose's draws and triangles, the place worker's answer to an ask (warm, and with its cells
// to make: cold), the page's time to put an answer in, and the GPU memory.
//   node tools/editor/sealifeprof.mjs [--base=http://127.0.0.1:5186/] [--q=high] [--rounds=4] [--poses=shelf,slope,...] [--overlay]
import { launchGpuBrowser } from '../lib.mjs';

const args = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => { const [k, v] = a.slice(2).split('='); return [k, v ?? '1']; }));
const base = args.base ?? 'http://127.0.0.1:5186/';
const rounds = Number(args.rounds ?? 4);
const LH = [1108, -8515], WEIJA = [-15168.3, -3035.0, 14.04];
const browser = await launchGpuBrowser({ uncapped: true });
const measure = (page) => page.evaluate(async () => {
  await new Promise((r) => setTimeout(r, 700));
  const dt = [];
  let last = performance.now();
  await new Promise((res) => { let k = 0; const f = () => { const now = performance.now(); dt.push(now - last); last = now; if (++k < 240) requestAnimationFrame(f); else res(); }; requestAnimationFrame(f); });
  dt.sort((a, b) => a - b);
  return dt[dt.length >> 1];
});
const med = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];
const fmt = (a) => `${med(a).toFixed(2)} ms (${a.map((v) => v.toFixed(2)).join('/')})`;
try {
  const page = await browser.newPage({ viewport: { width: Number(args.w ?? 1920), height: Number(args.h ?? 1080) } });
  page.on('pageerror', (e) => console.error('  page error:', e.message));
  await page.goto(`${base}?q=${args.q ?? 'high'}#@5.5330,-0.2100,40,180,-25`);
  await page.waitForFunction(() => window.__accra?.editor, null, { timeout: 180000, polling: 250 });
  await page.evaluate(() => window.__accra.idle(90000));
  // (inland water is the camera's floor unless a body's look lets it under: lifted for the Weija pose)
  await page.evaluate(() => { const c = window.__accra.editor.host.cam; c.groundAt = (x, y) => c.terrain.heightAt(x, y) - 2; });
  const look = (p, t) => page.evaluate(async ([p, t]) => {
    const h = window.__accra.editor.host, dx = t[0] - p[0], dy = t[1] - p[1], dz = t[2] - p[2];
    h.camera.position.set(p[0], p[1], p[2]); h.cam.yaw = Math.atan2(-dx, -dz); h.cam.pitch = Math.atan2(dy, Math.hypot(dx, dz)); h.cam.applyRotation();
    await new Promise((r) => setTimeout(r, 2500));
    await window.__accra.idle(20000);
  }, [p, t]);
  // the poses: [camera x, y north, height or depth], what it looks at
  const at = await page.evaluate(([LH, W]) => {
    const t = window.__accra.editor.host.terrain, bed = (x, y) => t.heightAt(x, y);
    let wj = null;
    found: for (let r = 20; r < 1500; r += 10) for (let a = 0; a < 16; a++) {
      const x = W[0] + Math.cos(a * 0.3927) * r, y = W[1] + Math.sin(a * 0.3927) * r, d = W[2] - bed(x, y);
      if (d >= 2.2 && d <= 3.6) { wj = [x, y, a * 0.3927]; break found; }
    }
    const P = (x, y, h, lx, ly, lh) => [[x, h, -y], [lx, lh, -ly]];
    return {
      shelf: P(LH[0] + 15, LH[1] - 230, -2.2, LH[0] + 40, LH[1] - 262, Math.max(bed(LH[0] + 40, LH[1] - 262) + 0.5, -2.8)),
      slope: P(LH[0] - 10, LH[1] - 300, -5, LH[0] + 25, LH[1] - 345, Math.max(bed(LH[0] + 25, LH[1] - 345) + 0.5, -7.5)),
      deep: P(LH[0], LH[1] - 470, bed(LH[0], LH[1] - 470) + 6, LH[0] + 30, LH[1] - 505, bed(LH[0] + 30, LH[1] - 505) + 3),
      weija: wj ? P(wj[0], wj[1], W[2] - 1.4, wj[0] - Math.sin(wj[2]) * 30, wj[1] + Math.cos(wj[2]) * 30, W[2] - 2.6) : null,
      above: P(LH[0], LH[1] - 280, 6, LH[0], LH[1] - 330, -14),
      air: P(LH[0] - 900, LH[1] - 600, 300, LH[0] - 900, LH[1] - 2200, 0),
    };
  }, [LH, WEIJA]);
  const want = (args.poses ?? 'shelf,slope,deep,weija,chase,above,air').split(',');
  const set = (on) => page.evaluate(async (v) => { (await window.__accra.editor.host.seaLife()).suspended = !v; }, on);
  const counts = () => page.evaluate(async () => {
    const d = await window.__accra.editor.host.seaLife(), c = d.counts(), s = window.__accra.stats();
    return { ...c, calls: s.calls, frameTris: s.tris, plants: d.drawnPlants, fish: d.drawnFish, worker: +d.workerMs.toFixed(2), apply: +d.applyMs.toFixed(2), last: d.last, mb: +((s.memory?.sealife ?? 0) / 1048576).toFixed(2) };
  });
  const run = async (name) => {
    await set(true);
    await new Promise((r) => setTimeout(r, 1500));
    const c = await counts();
    const on = [], off = [];
    for (let r = 0; r < rounds; r++) {
      await set(true); on.push(await measure(page));
      await set(false); off.push(await measure(page));
    }
    await set(true);
    console.log(`${name}: on ${fmt(on)} | off ${fmt(off)} | ${(med(on) - med(off) >= 0 ? '+' : '')}${(med(on) - med(off)).toFixed(2)} ms | sea life ${c.draws} draws, ${(c.tris / 1e3).toFixed(0)} k tris (${c.plants} plants, ${c.fish} fish) of the frame's ${c.calls} draws, ${(c.frameTris / 1e6).toFixed(2)} M; worker ${c.worker} ms an ask (groups ${c.last?.groups}, chases ${c.last?.chases}, cells ${c.last?.cells}), applied in ${c.apply} ms; ${c.mb} MB`);
    return c;
  };
  const uptime = (await import('node:os')).loadavg().map((x) => x.toFixed(1)).join(' ');
  console.log(`load ${uptime}, ${args.q ?? 'high'}, ${args.w ?? 1920}x${args.h ?? 1080}, ${rounds} rounds`);
  for (const name of want) {
    if (name === 'chase') {
      await look(...at.deep);
      const v = await page.evaluate(async () => window.__seaShow?.('chase:tuna'));
      if (!v) { console.log('chase: none made'); continue; }
      await look(v.cam, v.look);
      await run('beside a chase (yellowfin through sardines)');
      await page.evaluate(async () => window.__seaShow?.('clear'));
      continue;
    }
    const p = at[name];
    if (!p) continue;
    await look(...p);
    await run(name);
  }
  // the asks: twenty in a row at the shelf, warm (its cells made), then cold (the ambient cells forgotten first)
  if (want.includes('shelf')) {
    await look(...at.shelf);
    const ask = await page.evaluate(async () => {
      const { place } = await import('/src/render/placeWorker.ts'), h = window.__accra.editor.host, d = await h.seaLife(), c = h.camera.position;
      const req = (i) => ({ type: 'sealifeSelect', cam: [c.x + i * 0.5, c.y, c.z], fwd: [0, -0.2, -0.98], vel: [0, 0, -2], cone: [Math.cos(1.25), Math.sin(1.25)], range: d.q.range, cap: d.q.cap, fishCap: d.q.fish, amb: d.q.ambient, chases: d.q.chase, water: [0, 0] });
      const t = [], w = [], cold = [];
      for (let i = 0; i < 20; i++) { const t0 = performance.now(); const r = await place(req(i)); t.push(performance.now() - t0); w.push(r.ms); }
      for (let i = 0; i < 5; i++) { await place({ type: 'sealifeReset' }); const r = await place(req(i)); cold.push(r.ms); }
      const m = (a) => +[...a].sort((x, y) => x - y)[a.length >> 1].toFixed(2), mx = (a) => +Math.max(...a).toFixed(2);
      return { round: m(t), worker: m(w), workerMax: mx(w), cold: m(cold), coldMax: mx(cold) };
    });
    console.log(`an ask at the shelf: ${ask.worker} ms in the place worker (worst ${ask.workerMax}), ${ask.round} ms there and back; cold (its cells to make, 6 ms budget): ${ask.cold} ms (worst ${ask.coldMax})`);
  }
  if (args.overlay) {
    // the editor's overlay: a canoe afloat selected, Move armed (its gizmo and box over the frame) against the overlay hidden
    await page.evaluate(async ([x, z]) => {
      const ed = window.__accra.editor, h = ed.host, pa = await import('/src/editor/modules/placedAssets.tsx');
      await ed.setOpen(true);
      pa.placeLibraryAsset('accra/canoe#20', [x, h.terrain.heightAt(x, -z), z]);
      await new Promise((r) => setTimeout(r, 3000));
      const s = ed.store.getState(), e = Object.values(s.entities).find((v) => v.kind === 'asset');
      s.select([e.id]); s.setTool('move');
      h.camera.position.set(x + 4, 7, z + 22); h.cam.yaw = 0.12; h.cam.pitch = -0.28; h.cam.applyRotation();
      await new Promise((r) => setTimeout(r, 2500));
    }, [LH[0], -(LH[1] - 250)]);
    const ov = (on) => page.evaluate((v) => { window.__accra.editor.host.overlay.visible = v; }, on);
    const on = [], off = [];
    for (let r = 0; r < rounds; r++) {
      await ov(true); on.push(await measure(page));
      await ov(false); off.push(await measure(page));
    }
    await ov(true);
    console.log(`editor overlay (gizmo, ring and box over the frame): on ${fmt(on)} | off ${fmt(off)} | +${(med(on) - med(off)).toFixed(2)}`);
  }
  console.log(`load after: ${(await import('node:os')).loadavg().map((x) => x.toFixed(1)).join(' ')}`);
} finally {
  await browser.close();
}
