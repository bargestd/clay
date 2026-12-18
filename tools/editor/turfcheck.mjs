// The editor's grass picks in Rust (wasm/accra-turf) against the TypeScript they replaced, in one page on real meshes
// (Kobina, 13 Dec 2026: "every port is proved and benched"): at clicks on a site's grass (cut-underpass), the city's
// medians (round 4773, 2427) and a drawn road's median (given one in the page), each function both ways, the answers
// compared exactly (outlines, kinds, heights at the outline's points, site seeds, the grid runs, the island and mesh
// tests), then timed both ways (median of 5 a click). Nothing is saved.
//   node tools/editor/turfcheck.mjs [--base=http://localhost:5173/]
import { chromium } from 'playwright';
import { launchGpuBrowser } from '../lib.mjs';

const args = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => { const [k, v] = a.slice(2).split('='); return [k, v ?? '1']; }));
const base = args.base ?? 'http://localhost:5173/';
const browser = await launchGpuBrowser().catch(() => chromium.launch({ headless: true, channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] }));
const errors = [];
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 200)); });
  await page.route('**/__world', (r) => (r.request().method() === 'POST' ? r.fulfill({ status: 200, body: 'ok' }) : r.continue()));
  await page.goto(`${base}?q=high&qset=sounds:0,engineVoices:0,sfxVoices:0#@5.5560,-0.1820,500,20,-50`);
  await page.waitForFunction(() => window.__accra?.editor, null, { timeout: 240000, polling: 250 });
  await page.evaluate(() => window.__accra.idle(90000));
  await page.evaluate(async () => { const m = await import('/src/editor/turfWasm.ts'); await m.turfReady(); });
  const look = async (x, y) => { await page.evaluate(([x, y]) => window.__accra.look(x, y - 120, 150, 0, -50), [x, y]); await page.evaluate(() => window.__accra.idle(60000)); await page.waitForTimeout(4000); };
  // (a drawn road's median, in the page)
  await page.evaluate(() => {
    const s = window.__accra.editor.store.getState(), e = s.entities.road_mvjdek3w_0;
    if (e) window.__accra.editor.store.setState({ entities: { ...s.entities, [e.id]: { ...e, data: { ...e.data, class: 'motorway', lanes: 4, furniture: { ...(e.data.furniture ?? {}), median: true } } } } });
  });
  const totals = { same: 0, differ: 0 }, times = {};
  for (const [name, x, y, meshes] of [['site', 6899, 2060, 'landmark_cut-underpass'], ['medians', 4773, 2427, 'roads_'], ['drawn', -197, -8677, 'drawn_flat']]) {
    await look(x, y);
    const r = await page.evaluate(async ([meshes, x, y]) => {
      const G = await import('/src/editor/grassPatches.ts'), W = await import('/src/editor/turfWasm.ts'), M = await import('/src/editor/modules/grass.tsx');
      const host = window.__accra.editor.host;
      // clicks: grass triangles' middles in those meshes within 250 m, at most 16, spread
      const pts = [];
      host.scene.traverse((o) => {
        if (!o.isMesh || !o.name.startsWith(meshes)) return;
        const g = o.geometry, site = o.name.startsWith('landmark_'), a = g.getAttribute(site ? 'aCol' : 'aLayer'), p = g.getAttribute('position');
        if (!a || !p) return;
        const idx = g.index?.array, n = idx ? idx.length : p.count, e = o.matrixWorld.elements, P = p.array;
        const is = (v) => { if (!site) return a.array[v] === 11; let f = a.array[v * 4 + 3]; if (f >= 128) f -= 128; return f === 13; };
        for (let t = 0; t + 2 < n; t += 3 * 37) {
          const vs = [idx ? idx[t] : t, idx ? idx[t + 1] : t + 1, idx ? idx[t + 2] : t + 2];
          if (!vs.every(is)) continue;
          let cx = 0, cy = 0;
          for (const v of vs) { cx += (e[0] * P[v * 3] + e[4] * P[v * 3 + 1] + e[8] * P[v * 3 + 2] + e[12]) / 3; cy -= (e[2] * P[v * 3] + e[6] * P[v * 3 + 1] + e[10] * P[v * 3 + 2] + e[14]) / 3; }
          if (Math.hypot(cx - x, cy - y) < 250) pts.push([cx, cy]);
        }
      });
      const clicks = pts.filter((_, i) => i % Math.max(1, Math.floor(pts.length / 16)) === 0).slice(0, 16);
      const out = { clicks: clicks.length, same: 0, differ: [], ms: {} };
      // (a call repeated until a batch is 8 ms or more, the batch's mean a call; the least of three batches: the
      //  browser's clock steps 0.1 ms, and other work on the machine only adds)
      const time = (k, f) => { let v = f(), best = Infinity; for (let b = 0; b < 3; b++) { let n = 0; const t0 = performance.now(); do { v = f(); n++; } while (performance.now() - t0 < 8 && n < 5000); best = Math.min(best, (performance.now() - t0) / n); } (out.ms[k] ??= []).push(best); return v; };
      const atime = async (k, f) => { let v = await f(), best = Infinity; for (let b = 0; b < 3; b++) { let n = 0; const t0 = performance.now(); do { v = await f(); n++; } while (performance.now() - t0 < 8 && n < 5000); best = Math.min(best, (performance.now() - t0) / n); } (out.ms[k] ??= []).push(best); return v; };
      const eq = (what, a, b) => { const sa = JSON.stringify(a), sb = JSON.stringify(b); if (sa === sb) out.same++; else out.differ.push(`${what}: ${sa.slice(0, 120)} | ${sb.slice(0, 120)}`); };
      const ix = G.patchIndex();
      for (const [cx, cy] of clicks) {
        W.turfUseTs(false);
        const rs = time('turfRingAt rs', () => G.turfRingAt(cx, cy));
        const ts = time('turfRingAt ts', () => G.turfRingAtTs(cx, cy));
        eq('ring', rs && { ring: rs.ring, kind: rs.kind }, ts && { ring: ts.ring, kind: ts.kind });
        if (!rs || !ts) continue;
        const probe = [...rs.ring, [cx, cy], [cx + 0.37, cy - 0.21], [cx + 40, cy + 40]];
        eq('heights', probe.map(([px, py]) => rs.heightAt(px, py)), probe.map(([px, py]) => ts.heightAt(px, py)));
        const ring = rs.ring;
        eq('seeds', [...time('siteTurfSeeds rs', () => G.siteTurfSeeds(ring))], [...time('siteTurfSeeds ts', () => G.siteTurfSeedsTs(ring))]);
        if (ix) eq('ringRuns', [...time('ringRuns rs', () => G.ringRuns(ring, ix.w, ix.h, ix.x0, ix.y1, ix.cell))], [...time('ringRuns ts', () => G.ringRunsTs(ring, ix.w, ix.h, ix.x0, ix.y1, ix.cell))]);
        for (const [wn, which] of [['drawn', (m) => m.parent?.name === 'drawn_roads'], ['bridges', (m) => m.name.startsWith('roads_br')], ['roads', (m) => m.name.startsWith('roads_')]]) {
          W.turfUseTs(false); const a = time('turfIn rs', () => M.turfIn(ring, which));
          W.turfUseTs(true); const b = time('turfIn ts', () => M.turfIn(ring, which));
          eq('turfIn ' + wn, a, b);
        }
        W.turfUseTs(false); const ma = await atime('cityMediansUnder rs', () => M.cityMediansUnder(ring));
        W.turfUseTs(true); const mb = await atime('cityMediansUnder ts', () => M.cityMediansUnder(ring));
        W.turfUseTs(false);
        eq('medians', ma, mb);
      }
      return out;
    }, [meshes, x, y]);
    totals.same += r.same; totals.differ += r.differ.length;
    console.log(`${name}: ${r.clicks} clicks, ${r.same} answers the same, ${r.differ.length} differ`);
    for (const d of r.differ.slice(0, 6)) console.log('   differ', d);
    for (const [k, v] of Object.entries(r.ms)) (times[k] ??= []).push(...v);
  }
  // the patch file's pieces: every patch near the three places (outline, fullness), a window of cells (the patch under
  // each) and the buckets built both ways
  {
    const r = await page.evaluate(async () => {
      const G = await import('/src/editor/grassPatches.ts'), W = await import('/src/editor/turfWasm.ts');
      const ix = await G.patchesLoaded();
      if (!ix) return { err: 'no patch file' };
      const out = { same: 0, differ: [], ms: {} };
      const eq = (what, a, b) => { const sa = JSON.stringify(a), sb = JSON.stringify(b); if (sa === sb) out.same++; else out.differ.push(`${what}: ${sa.slice(0, 160)} | ${sb.slice(0, 160)}`); };
      const time = (k, f) => { let v = f(), best = Infinity; for (let b = 0; b < 3; b++) { let n = 0; const t0 = performance.now(); do { v = f(); n++; } while (performance.now() - t0 < 8 && n < 5000); best = Math.min(best, (performance.now() - t0) / n); } (out.ms[k] ??= []).push(best); return v; };
      // (the switch reaches the module the editor runs: the TypeScript's buckets made only once it is on)
      delete ix.bStart; delete ix.bList;
      W.turfUseTs(false); G.patchAt(ix, 100, 100); const rsTook = !ix.bStart;
      W.turfUseTs(true); G.patchAt(ix, 100, 100); const tsTook = !!ix.bStart;
      out.switch = rsTook && tsTook;
      // the buckets
      W.turfUseTs(false);
      const T = W.turfRs();
      for (let r = 0; r < 7; r++) {
        time('buckets rs', () => { const p = new T.Patches(ix.w, ix.h, ix.box, ix.start, ix.runs); p.free(); });
        time('buckets ts', () => G.bucketsTs(ix));
      }
      // the cells: a 400 x 400 window round each place
      const places = [[6899, 2060], [4773, 2427], [-197, -8677], [0, 0]];
      const picked = new Set();
      for (const [x, y] of places) {
        const ci = Math.floor((x - ix.x0) / ix.cell), cj = Math.floor((ix.y1 - y) / ix.cell);
        const cells = [];
        for (let j = cj - 200; j < cj + 200; j += 2) for (let i = ci - 200; i < ci + 200; i += 2) cells.push([i, j]);
        let a, b;
        for (let r = 0; r < 5; r++) {
          W.turfUseTs(false); a = time('patchAt x40000 rs', () => cells.map(([i, j]) => G.patchAt(ix, i, j)));
          W.turfUseTs(true); b = time('patchAt x40000 ts', () => cells.map(([i, j]) => G.patchAt(ix, i, j)));
        }
        eq('patchAt', a, b);
        for (const k of a) if (k >= 0) picked.add(k);
      }
      // the outlines and fullness of up to 300 of those patches, the largest among them first
      const ks = [...picked].sort((p, q) => ix.area[q] - ix.area[p]);
      const some = [...ks.slice(0, 60), ...ks.slice(60).filter((_, i) => i % Math.max(1, Math.floor((ks.length - 60) / 240)) === 0)].slice(0, 300);
      const weights = [0, 1, 0.2, 0.7, 0.9, 0.3, 0.1, 1, 0.5, 0, 0.6, 0.4, 0, 0.8, 0.25, 0.05];
      for (const k of some) {
        const runs = G.patchRuns(ix, k), big = ix.area[k] > 20000 ? 'big' : 'small';
        W.turfUseTs(false); const a = time(`patchRing ${big} rs`, () => G.patchRing(runs, ix.x0, ix.y1, ix.cell));
        W.turfUseTs(true); const b = time(`patchRing ${big} ts`, () => G.patchRing(runs, ix.x0, ix.y1, ix.cell));
        eq('patchRing ' + k, a, b);
        W.turfUseTs(false); const c = time(`patchFill ${big} rs`, () => G.patchFill(runs, ix.x0, ix.y1, ix.cell, weights));
        W.turfUseTs(true); const d = time(`patchFill ${big} ts`, () => G.patchFill(runs, ix.x0, ix.y1, ix.cell, weights));
        eq('patchFill ' + k, c, d);
        // (round a point of it: `at`)
        const ring = a;
        if (ring.length >= 3) {
          const at = [ring[0][0] * 0.5 + ring[Math.floor(ring.length / 2)][0] * 0.5, ring[0][1] * 0.5 + ring[Math.floor(ring.length / 2)][1] * 0.5];
          W.turfUseTs(false); const e = G.patchRing(runs, ix.x0, ix.y1, ix.cell, { minTol: 0.3, at });
          W.turfUseTs(true); const f = G.patchRing(runs, ix.x0, ix.y1, ix.cell, { minTol: 0.3, at });
          eq('patchRing at ' + k, e, f);
        }
      }
      W.turfUseTs(false);
      out.patches = some.length;
      return out;
    });
    if (r.err) console.log('patches:', r.err);
    else {
      totals.same += r.same; totals.differ += r.differ.length;
      console.log(`patches (switch reaches the editor: ${r.switch}): ${r.patches} patches, ${r.same} answers the same, ${r.differ.length} differ`);
      for (const d of r.differ.slice(0, 8)) console.log('   differ', d);
      for (const [k, v] of Object.entries(r.ms)) (times[k] ??= []).push(...v);
    }
  }
  console.log('\nms a call (the median over the calls; each the least of three batches of 8 ms or more):');
  const med = (a) => { const s = [...a].sort((p, q) => p - q); return s[Math.floor(s.length / 2)]; };
  for (const k of Object.keys(times).filter((k) => k.endsWith(' rs'))) {
    const base = k.slice(0, -3), rs = med(times[k]), ts = med(times[base + ' ts'] ?? [NaN]);
    console.log(`  ${base.padEnd(32)} rust ${rs.toFixed(4).padStart(8)}  ts ${ts.toFixed(4).padStart(8)}  (${(ts / rs).toFixed(1)}x, ${times[k].length} calls)`);
  }
  console.log('\ntotal', totals);
} finally {
  console.log('errors', errors.slice(0, 10));
  await browser.close();
}
