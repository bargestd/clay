// What drawn roads cost the frame, uncapped, in play (the editor closed), at fixed poses: a small street grid of Clay
// roads (six residential streets 400 m long and two crossing them, kerbs and footways both sides) round the view, built
// in the worker, drawn and hidden in turn (interleaved rounds), with the worker's time, the triangles and the draws they
// add. One page a variant (`--looks=0,1,0`: Quality.drawnLook off, on, off again; the two offs must agree).
//   node tools/editor/drawnroadprof.mjs [--base=http://127.0.0.1:5197/] [--q=high] [--looks=0,1,0] [--rounds=3] [--sides=1]
import { launchGpuBrowser } from '../lib.mjs';

const args = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => { const [k, v] = a.slice(2).split('='); return [k, v ?? '1']; }));
const base = args.base ?? 'http://127.0.0.1:5197/';
const preset = args.q ?? 'high';
const looks = (args.looks ?? '0,1,0').split(',');
const rounds = Number(args.rounds ?? 3);
const sides = args.sides === '1';
// the grid's south-west corner (map metres), and the poses: at a footway's edge looking along a street, 2 m up (the
// roads fill the view); and over the grid from 150 m
const AT = [-2400, -7600];
const POSES = { street: [AT[0] + 84.5, AT[1] + 20, 1.7, 0, -6], air: [AT[0] + 100, AT[1] - 150, 150, 0, -45] };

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
try {
  for (const look of looks) {
    for (const [name, p] of Object.entries(POSES)) {
      const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
      page.on('pageerror', (e) => console.log('  page error:', e.message));
      await page.goto(`${base}?q=${preset}&qset=drawnLook:${look}`);
      await page.waitForFunction(() => window.__accra?.editor, null, { timeout: 180000, polling: 250 });
      await page.evaluate(async (q) => { window.__accra.look(...q); await new Promise((r) => setTimeout(r, 2500)); await window.__accra.idle(60000); }, p);
      const built = await page.evaluate(async ([at, withSides]) => {
        const h = window.__accra.editor.host, list = [];
        const road = (id, x0, y0, x1, y1) => {
          const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
          const data = { primitive: 'road', oneWay: false, closed: false, class: 'residential', type: 'residential', lanes: 2, width: 6.8,
            points: [[x0 - cx, 0, -(y0 - cy)], [x1 - cx, 0, -(y1 - cy)]], furniture: { curbs: 'both', sidewalks: 'both', sidewalkWidth: 2.4, median: false } };
          if (withSides) {
            const side = { order: ['curb', 'footway', 'drain', 'plants'], on: { curb: true, footway: true, drain: false, plants: false } };
            data.sides = { l: side, r: side };
          }
          list.push({ id, name: id, kind: 'road', parentId: null, visible: true, locked: false, position: [cx, 0, -cy], rotation: [0, 0, 0], scale: [1, 1, 1], data });
        };
        for (let i = 0; i < 6; i++) road(`prof_n${i}`, at[0] + 80 * i, at[1], at[0] + 80 * i, at[1] + 400);
        road('prof_e0', at[0] - 20, at[1] + 120, at[0] + 420, at[1] + 120);
        road('prof_e1', at[0] - 20, at[1] + 300, at[0] + 420, at[1] + 300);
        const d = h.drawnRoads;
        const done = new Promise((res) => { d.onBuilt = (r, ms) => res({ ms, tris: r.tris, bytes: null }); });
        d.set(list);
        return done;
      }, [AT, sides]);
      await page.evaluate(() => window.__accra.idle(30000));
      const on = [], off = [];
      let sOn = null, sOff = null;
      for (let r = 0; r < rounds; r++) {
        await page.evaluate(() => { window.__accra.editor.host.drawnRoads.group.visible = true; });
        on.push(await measure(page));
        sOn = await page.evaluate(() => window.__accra.stats());
        await page.evaluate(() => { window.__accra.editor.host.drawnRoads.group.visible = false; });
        off.push(await measure(page));
        sOff = await page.evaluate(() => window.__accra.stats());
      }
      await page.close();
      console.log(`look ${look}`, name.padEnd(6), `worker ${built.ms.toFixed(0)} ms, ${built.tris} triangles | shown ${med(on).toFixed(2)} ms (${on.map((v) => v.toFixed(2)).join('/')}) | hidden ${med(off).toFixed(2)} ms (${off.map((v) => v.toFixed(2)).join('/')})`,
        `| +${(med(on) - med(off)).toFixed(2)} ms | draws ${sOff.calls} -> ${sOn.calls} | programs ${sOn.programs ?? '?'} | drawnRoads ${JSON.stringify(sOn.memory?.drawnRoads ?? null)} B`);
    }
  }
} finally {
  await browser.close();
}
