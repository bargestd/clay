// What the drains and hedges drawn in the editor cost a frame (src/render/lines.ts; 16 Oct 2026), uncapped on the real
// GPU against a dev server: the editor lays a set of them on Black Star Square's parade ground (every kind of drain, a
// long storm drain, hedges of three plants, a long hedge), then leaves editing, and at each pose the frame is measured
// with them shown and hidden, interleaved (A, B, A, B ...), 240 frames a round, the median of each.
//   node tools/editor/drainsprof.mjs [--base=http://127.0.0.1:5186/] [--q=high] [--rounds=3] [--shots=<dir>: a screenshot a pose]
import { launchGpuBrowser } from '../lib.mjs';

const args = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => { const [k, v] = a.slice(2).split('='); return [k, v ?? '1']; }));
const base = args.base ?? 'http://127.0.0.1:5186/';
const preset = args.q ?? 'high';
const rounds = Number(args.rounds ?? 3);
const O = { x: 3025, y: -6935 };
const POSES = {
  eye: [O.x, O.y - 26, 1.7, 0, -8],          // street level, the hedges and drains filling the lower half
  near: [O.x + 4, O.y + 1, 6, 0, -40],       // looking down into the storm drains
  above: [O.x - 60, O.y - 60, 60, 45, -35],  // all of it from a low flight
  hedge: [O.x + 40, O.y - 33, 1.6, 0, -8],    // the long hedge 2.5 m away, filling the lower half (leaf cards' worst)
  along: [O.x - 40, O.y - 31.6, 1.6, 85, -6], // looking along it: the most cards behind each other
};

const browser = await launchGpuBrowser({ uncapped: true });
try {
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  page.on('pageerror', (e) => console.log('  page error:', e.message));
  await page.goto(`${base}?q=${preset}#@5.5458,-0.1932,60,50,-30`);
  await page.waitForFunction(() => window.__accra?.editor, null, { timeout: 180000, polling: 250 });
  await page.evaluate(() => window.__accra.idle(90000));
  await page.keyboard.press('KeyT');
  await page.waitForTimeout(1500);
  const laid = await page.evaluate(async ([ox, oy]) => {
    const ed = window.__accra.editor, dr = await import('/src/editor/draw.ts'), W = await import('/src/data/worldEdits.ts');
    window.__accra.look(ox, oy - 26, 1.7, 0, -8);
    await new Promise((r) => setTimeout(r, 1000));
    const lay = (tool, pts) => { ed.store.getState().setTool(tool); for (const [x, y] of pts) dr.drawClick(tool, ox + x, oy + y); dr.drawFinish(tool); };
    const set = (data) => { const s = ed.store.getState(), id = s.selectedIds[0], e = s.entities[id]; s.updateEntity(id, { data: { ...e.data, ...data } }); };
    const t = ed.tools.getState();
    for (const [kind, y, extra] of [['u', -12, {}], ['v', -6, { stone: true }], ['closed', -1, {}], ['storm', 26, { taper: false, w: 9, d: 2.8, h: 0.6 }]]) {
      t.set({ drainKind: kind, drainW: W.DRAIN_DEFAULTS[kind].w, drainD: W.DRAIN_DEFAULTS[kind].d });
      lay('drain.draw', [[-12, y], [0, y + 1], [12, y]]);
      set(extra);
    }
    // a long sloped storm drain across the square, 300 m
    t.set({ drainKind: 'storm', drainW: 11, drainD: 3.2 });
    lay('drain.draw', [[-150, 8], [-50, 10], [50, 6], [150, 8]]);
    set({ taper: true, base: 5 });
    for (const [plant, shape, y, trim] of [[0, 0, -15, 0.95], [2, 1, -17.5, 0.5], [3, 2, -20, 0.2]]) { t.set({ hedgePlant: plant, hedgeShape: shape }); lay('hedge.draw', [[-10, y], [0, y + 1], [10, y]]); set({ trim }); }
    // and a long loose hedge, 200 m
    t.set({ hedgePlant: 1, hedgeShape: 1 });
    lay('hedge.draw', [[-100, -30], [0, -28], [100, -30]]);
    set({ trim: 0.3 });
    ed.store.getState().setTool('select');
    ed.store.getState().select([]);
    await new Promise((r) => setTimeout(r, 5000));
    await window.__accra.idle(30000);
    const l = window.__accra.stats().layers.lines;
    return { drains: ed.host.worldEdits.data.drains.length, hedges: ed.host.worldEdits.data.hedges.length, tris: l.tris, chunks: l.ready, genMs: l.genMsAvg };
  }, [O.x, O.y]);
  console.log(`laid ${laid.drains} drains (one 300 m) and ${laid.hedges} hedges (one 200 m): ${laid.tris} triangles in ${laid.chunks} chunks, a chunk's job ${laid.genMs.toFixed(2)} ms on average`);
  // out of the editor: the game's frame as it is in play
  await page.keyboard.press('KeyT');
  await page.waitForTimeout(1500);
  for (const [pid, p] of Object.entries(POSES)) {
    await page.evaluate(async (p) => { window.__accra.look(...p); await new Promise((r) => setTimeout(r, 1500)); await window.__accra.idle(30000); }, p);
    const res = { on: [], off: [] };
    let calls = {}, tris = {};
    for (let r = 0; r < rounds; r++) for (const v of ['on', 'off']) {
      const m = await page.evaluate(async (on) => {
        window.__accra.editor.host.scene.traverse((o) => { if (/^(drains_|drainmask_l|hedges_|hedgecards_)/.test(o.name)) o.visible = on; });
        await new Promise((res) => setTimeout(res, 400));
        const dt = [];
        let last = performance.now();
        await new Promise((res) => { let n = 0; const f = () => { const now = performance.now(); dt.push(now - last); last = now; if (++n < 240) requestAnimationFrame(f); else res(); }; requestAnimationFrame(f); });
        dt.sort((a, b) => a - b);
        const s = window.__accra.stats();
        return { frame: dt[dt.length >> 1], p99: dt[Math.floor(dt.length * 0.99)], calls: s.calls, tris: s.tris };
      }, v === 'on');
      res[v].push(m.frame);
      calls[v] = m.calls; tris[v] = m.tris;
    }
    if (args.shots) {
      await page.evaluate(() => window.__accra.editor.host.scene.traverse((o) => { if (/^(drains_|drainmask_l|hedges_|hedgecards_)/.test(o.name)) o.visible = true; }));
      await page.waitForTimeout(400);
      await page.screenshot({ path: `${args.shots}/prof-${pid}.jpg`, type: 'jpeg', quality: 80 });
    }
    const med = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];
    console.log(`${pid.padEnd(6)} on ${med(res.on).toFixed(2)} ms (${res.on.map((x) => x.toFixed(2)).join(', ')}) | off ${med(res.off).toFixed(2)} ms (${res.off.map((x) => x.toFixed(2)).join(', ')}) | `
      + `+${(med(res.on) - med(res.off)).toFixed(2)} ms; draws ${calls.off} -> ${calls.on}, triangles ${(tris.off / 1e6).toFixed(3)} M -> ${(tris.on / 1e6).toFixed(3)} M`);
  }
} finally {
  await browser.close();
}
