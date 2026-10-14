// What the editor's own drawing costs the frame, uncapped (no vsync), at fixed poses, interleaved rounds: play (the
// editor closed), the editor open, white box, a block isolated (the city round it hidden and veiled), and a road drawn
// with Clay's road tools (flight-sim's road system: its surface, markings and street furniture), in play. Median
// frame interval over 240 frames per variant and round; draws and triangles from the game's stats.
//   node tools/editor/editprof.mjs [--base=http://127.0.0.1:5186/] [--q=high] [--rounds=3] [--poses=bench,air]
import { launchGpuBrowser } from '../lib.mjs';

const args = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => { const [k, v] = a.slice(2).split('='); return [k, v ?? '1']; }));
const base = args.base ?? 'http://127.0.0.1:5186/';
const preset = args.q ?? 'high';
const rounds = Number(args.rounds ?? 3);
const POSES = {
  bench: { x: 1452, y: -7145, heading: 0, agl: 150, pitch: -18 },
  air: { x: 2500, y: -2000, heading: 25, agl: 600, pitch: -25 },
};
const poses = (args.poses ?? 'bench,air').split(',');

const browser = await launchGpuBrowser({ uncapped: true });
try {
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  page.on('pageerror', (e) => console.log('  page error:', e.message));
  await page.goto(`${base}?q=${preset}`);
  await page.waitForFunction(() => window.__accra !== undefined, null, { timeout: 180000, polling: 250 });
  await page.evaluate(() => window.__accra.ready);
  await page.waitForFunction(() => window.__accra.editor !== undefined, null, { timeout: 60000, polling: 250 });

  const measure = () => page.evaluate(async () => {
    await new Promise((r) => setTimeout(r, 700));
    const dt = [];
    let last = performance.now();
    await new Promise((res) => {
      let n = 0;
      const f = () => { const now = performance.now(); dt.push(now - last); last = now; if (++n < 240) requestAnimationFrame(f); else res(); };
      requestAnimationFrame(f);
    });
    dt.sort((a, b) => a - b);
    const s = window.__accra.stats();
    return { ms: dt[dt.length >> 1], calls: s.calls, tris: s.tris };
  });
  const setup = {
    play: () => page.evaluate(async () => { const s = window.__accra.editor.store.getState(); s.isolate([]); window.__accra.editor.store.setState({}); await window.__accra.editor.setOpen(false); }),
    edit: () => page.evaluate(async () => { await window.__accra.editor.setOpen(true); window.__accra.editor.store.getState().isolate([]); }),
    whitebox: () => page.evaluate(async () => {
      await window.__accra.editor.setOpen(true);
      if (!document.querySelector('.toolbar button.tool-active .lucide-box') && ![...document.querySelectorAll('.toolbar button')].find((b) => b.textContent.includes('White box'))?.className.includes('tool-active')) {
        [...document.querySelectorAll('.toolbar button')].find((b) => b.textContent.includes('White box')).click();
      }
    }),
    isolated: (key) => page.evaluate(async (k) => { await window.__accra.editor.setOpen(true); window.__accra.editor.store.getState().isolate([k]); }, key),
  };
  const whiteOff = () => page.evaluate(() => { const b = [...document.querySelectorAll('.toolbar button')].find((x) => x.textContent.includes('White box')); if (b?.className.includes('tool-active')) b.click(); });

  for (const pid of poses) {
    const p = POSES[pid];
    await page.evaluate(async () => { await window.__accra.editor.setOpen(false); });
    await page.evaluate(([x, y, a, h, pt]) => window.__accra.look(x, y, a, h, pt), [p.x, p.y, p.agl, p.heading, p.pitch]);
    await page.evaluate(() => window.__accra.idle(90000));
    // the block under the camera's look, for the isolated variant (the view does not fly: isolation frames it, so
    // the camera is put back after)
    const key = await page.evaluate(() => {
      const h = window.__accra.editor.host, c = h.canvas.getBoundingClientRect(), q = h.pick(c.left + c.width / 2, c.top + c.height / 2), f = h.frame;
      return q ? `${Math.floor((q.x - f.detail[0]) / f.chunk)},${Math.floor((-q.z - f.detail[1]) / f.chunk)}` : null;
    });
    const res = { play: [], edit: [], whitebox: [], isolated: [] };
    for (let r = 0; r < rounds; r++) {
      for (const v of Object.keys(res)) {
        if (v !== 'whitebox') await whiteOff();
        if (v === 'isolated' && !key) continue;
        await setup[v](key);
        if (v === 'isolated') {
          await page.waitForTimeout(3500);
          await page.evaluate(([x, y, a, h, pt]) => window.__accra.look(x, y, a, h, pt), [p.x, p.y, p.agl, p.heading, p.pitch]);
        }
        await page.evaluate(() => window.__accra.idle(60000));
        res[v].push(await measure());
      }
    }
    await whiteOff();
    await page.evaluate(() => window.__accra.editor.store.getState().isolate([]));
    const med = (a) => a.map((x) => x.ms).sort((x, y) => x - y)[a.length >> 1];
    console.log(pid.padEnd(6), Object.entries(res).filter(([, a]) => a.length).map(([v, a]) =>
      `${v} ${med(a).toFixed(2)} ms (${a.map((x) => x.ms.toFixed(2)).join('/')}; ${a[0].calls} draws, ${(a[0].tris / 1e6).toFixed(2)} M tris)`).join(' | '));
  }

  // a 400 m road drawn with the road tools across the bench pose, in play: what it adds, and how long its build takes
  const p = POSES.bench;
  await page.evaluate(async () => { await window.__accra.editor.setOpen(false); });
  await page.evaluate(([x, y, a, h, pt]) => window.__accra.look(x, y, a, h, pt), [p.x, p.y, p.agl, p.heading, p.pitch]);
  await page.evaluate(() => window.__accra.idle(90000));
  const base0 = [];
  const road = [];
  for (let r = 0; r < rounds; r++) {
    await page.evaluate(() => window.__accra.editor.host.drawnRoads.set([]));
    await page.waitForTimeout(800);
    base0.push(await measure());
    const ms = await page.evaluate(async ([x, y]) => {
      const g = window.__accra.editor.host.drawnRoads;
      const t0 = performance.now();
      let built = 0;
      g.onBuilt = (_r, w) => { built = w; };
      g.set([{ id: 'road_prof', name: 'Road', kind: 'road', parentId: null, visible: true, locked: false, position: [x, 0, -(y + 120)], rotation: [0, 0, 0], scale: [1, 1, 1],
        data: { primitive: 'road', class: 'secondary', oneWay: false, closed: false, points: [[-200, 0, 0], [-60, 0, -20], [60, 0, 15], [200, 0, 0]], furniture: { kerbs: true, footways: 'both', lamps: true, trees: true } } }]);
      while (!g.group.children.length && performance.now() - t0 < 20000) await new Promise((r) => setTimeout(r, 50));
      return { worker: built, total: performance.now() - t0, meshes: g.group.children.length, tris: g.group.children.reduce((n, m) => n + (m.geometry?.index?.count ?? 0) / 3 * (m.count ?? 1), 0) };
    }, [p.x, p.y]);
    road.push({ ...(await measure()), build: ms });
  }
  const med = (a) => a.map((x) => x.ms).sort((x, y) => x - y)[a.length >> 1];
  console.log('road  ', `none ${med(base0).toFixed(2)} ms (${base0[0].calls} draws) | one road ${med(road).toFixed(2)} ms (${road[0].calls} draws); build`, JSON.stringify(road.map((x) => x.build)));
} finally {
  await browser.close();
}
