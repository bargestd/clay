// The editor's tools as Kobina asked them refined (15 Oct 2026), checked on the real GPU against a dev server:
//   radius   the sculpt brush at 0.5 m moves the one lattice point under the pointer; the paint brush at 0.5 m the cell
//   cursor   a press (and a drag) with a tool armed keeps the tool's cursor (the camera's is not put on the canvas)
//   ring     the brush ring's middle on screen is the pointer, at three places in the view
//   lines    the selection box and the brush ring are thick lines (screenshots)
//   strokes  a sculpt stroke made in the place worker: the ground changes; what a stamp costs the page now against
//            the same stamp run on the page (as it was), for three brush sizes
//   water    the sea and the inland water hidden: the terrain's old painted water is not drawn under them
//   node tools/editor/toolscheck.mjs [--base=http://127.0.0.1:5186/] [--steps=radius,cursor,ring,lines,strokes,water]
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { ROOT, launchGpuBrowser } from '../lib.mjs';

const args = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => { const [k, v] = a.slice(2).split('='); return [k, v ?? '1']; }));
const base = args.base ?? 'http://127.0.0.1:5186/';
const steps = new Set((args.steps ?? 'radius,cursor,ring,lines,strokes,water').split(','));
const out = join(ROOT, 'docs/screens', args.out ?? 'editor-tools');
await mkdir(out, { recursive: true });
const browser = await launchGpuBrowser();
const errors = [];
try {
  const page = await browser.newPage({ viewport: { width: 1600, height: 960 } });
  page.on('console', (m) => { if (m.type() === 'error') { errors.push(m.text().slice(0, 300)); console.error('  console error:', m.text().slice(0, 300)); } });
  page.on('pageerror', (e) => { errors.push(e.message); console.error('  page error:', e.message); });
  await page.goto(`${base}?q=high#@5.5458,-0.1932,60,50,-30`);
  await page.waitForFunction(() => window.__accra?.editor, null, { timeout: 180000, polling: 250 });
  await page.evaluate(() => window.__accra.idle(90000));
  await page.keyboard.press('KeyT');
  await page.waitForTimeout(1500);
  const shot = async (name) => { await page.waitForTimeout(500); await page.screenshot({ path: join(out, name + '.jpg'), type: 'jpeg', quality: 85 }); console.log('shot', name); };
  const view = await page.evaluate(async () => { const m = await import('/src/ui/viewport.ts'); return { ...m.viewRect }; });
  const at = (fx, fy) => [view.x + view.w * fx, view.y + view.h * fy];

  if (steps.has('radius')) {
    await page.evaluate(() => { const s = window.__accra.editor.store.getState(); s.setTool('sculpt.raise'); s.setBrush({ radius: 0.5, strength: 2, falloff: 0.5 }); });
    const [mx, my] = at(0.5, 0.62);
    const before = await page.evaluate(([a, b]) => { const h = window.__accra.editor.host, p = h.pick(a, b); return p ? { x: p.x, z: p.z, h: h.terrain.heightAt(p.x, -p.z) } : null; }, [mx, my]);
    await page.mouse.move(mx, my);
    await page.mouse.down();
    await page.waitForTimeout(150);
    await page.mouse.up();
    await page.waitForTimeout(1500);
    const after = await page.evaluate((p) => { const h = window.__accra.editor.host; return h.terrain.heightAt(p.x, -p.z); }, before);
    const rows = await page.evaluate(() => Object.values(window.__accra.editor.store.getState().entities).filter((e) => e.kind === 'terrain' && e.data.sculpt).map((e) => e.name));
    console.log(`radius: sculpt raise at 0.5 m, strength 2: the ground under the pointer ${before.h.toFixed(2)} -> ${after.toFixed(2)} m; rows ${rows.join(', ')}`);
    await page.evaluate(async () => { window.__accra.editor.store.getState().undo(); await new Promise((r) => setTimeout(r, 1200)); });
  }
  if (steps.has('cursor')) {
    await page.evaluate(() => window.__accra.editor.store.getState().setTool('select'));
    const [mx, my] = at(0.5, 0.55);
    await page.mouse.move(mx, my);
    const cur = () => page.evaluate(() => { const c = window.__accra.editor.host.canvas; return { inline: c.style.cursor || '(none)', shown: getComputedStyle(c).cursor.slice(0, 40) }; });
    const idle = await cur();
    await page.mouse.down();
    await page.mouse.move(mx + 40, my + 10, { steps: 5 });
    const dragging = await cur();
    await page.mouse.up();
    console.log('cursor: select tool, still', JSON.stringify(idle), '| pressed and dragging', JSON.stringify(dragging));
  }
  if (steps.has('ring') || steps.has('lines')) {
    await page.evaluate(() => { const s = window.__accra.editor.store.getState(); s.setTool('sculpt.raise'); s.setBrush({ radius: 40, strength: 0.5, falloff: 0.5 }); });
    for (const [fx, fy] of [[0.5, 0.5], [0.3, 0.78], [0.72, 0.36]]) {
      const [mx, my] = at(fx, fy);
      await page.mouse.move(mx, my);
      await page.waitForTimeout(250);
      const r = await page.evaluate(([mx, my]) => {
        const h = window.__accra.editor.host, g = h.scene.getObjectByName('editor_brush_ring');
        const seg = g.children[1], arr = seg.geometry.attributes.instanceStart.data.array, n = seg.geometry.instanceCount, V = h.camera.position.constructor;
        let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
        return import('/src/ui/viewport.ts').then(({ viewRect }) => {
          for (let i = 0; i < n; i++) {
            const v = new V(arr[i * 6], arr[i * 6 + 1], arr[i * 6 + 2]).project(h.camera);
            const sx = viewRect.x + (v.x + 1) / 2 * viewRect.w, sy = viewRect.y + (1 - v.y) / 2 * viewRect.h;
            x0 = Math.min(x0, sx); x1 = Math.max(x1, sx); y0 = Math.min(y0, sy); y1 = Math.max(y1, sy);
          }
          return { visible: g.visible, off: [+((x0 + x1) / 2 - mx).toFixed(1), +((y0 + y1) / 2 - my).toFixed(1)], size: [Math.round(x1 - x0), Math.round(y1 - y0)] };
        });
      }, [mx, my]);
      console.log(`ring: pointer at ${fx},${fy} of the view: the ring's middle on screen is off it by ${JSON.stringify(r.off)} px (ring ${r.size.join(' x ')} px, ${r.visible ? 'shown' : 'NOT SHOWN'})`);
    }
    if (steps.has('lines')) {
      await shot('1-brush-ring');
      await page.evaluate(() => window.__accra.editor.store.getState().setTool('select'));
      const [mx, my] = at(0.5, 0.45);
      await page.mouse.click(mx, my);
      await page.waitForTimeout(800);
      console.log('lines: selected', await page.evaluate(() => { const s = window.__accra.editor.store.getState(); return s.selectedIds.map((i) => s.entities[i]?.name).join(', ') || 'nothing'; }));
      await shot('2-selection-box');
      await page.evaluate(() => window.__accra.editor.store.getState().select([]));
    }
  }
  if (steps.has('strokes')) {
    // the same stamp, run on the page as it was (src/gen/place/strokes.ts's sculptStamp is the code the page ran), and
    // what the page does for one now (ask the worker, swap the tiles in, upload): main-thread time each
    const r = await page.evaluate(async () => {
      const m = await import('/src/gen/place/strokes.ts'), h = window.__accra.editor.host, f = h.frame;
      const frame = { detail: f.detail, chunk: f.chunk, chunksX: f.chunksX, chunksY: f.chunksY };
      const { TerrainSampler } = await import('/src/gen/terrainSampler.ts');
      const t = new TerrainSampler(h.terrain.t);
      const c = h.camera.position, out = {};
      for (const radius of [24, 200, 1000]) {
        const job = { stroke: 'bench', tool: 'sculpt.smooth', brush: { radius, strength: 0.3, falloff: 0.5 }, sign: 1, x: c.x, y: -c.z - 150 };
        const t0 = performance.now();
        for (let i = 0; i < 3; i++) m.sculptStamp(job, t, frame);
        out[radius] = { page: +((performance.now() - t0) / 3).toFixed(2) };
        m.sculptEnd('bench');
      }
      return out;
    });
    // now: a stroke through the tool, the page's part timed by the long-task observer and the frame intervals
    await page.evaluate(() => { const s = window.__accra.editor.store.getState(); s.setTool('sculpt.raise'); });
    // (a stroke first, unmeasured: the first of a session pays for things made once, the atlas among them)
    for (const radius of [24, 24, 200, 1000]) {
      await page.evaluate((rad) => {
        window.__accra.editor.store.getState().setBrush({ radius: rad, strength: 0.4, falloff: 0.5 });
        window.__strokeLong = []; window.__strokeFrames = [];
        if (!window.__lt) { window.__lt = new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__strokeLong.push([e.startTime, e.duration]); }); window.__lt.observe({ type: 'longtask' }); }
        let last = performance.now();
        const f = () => { const n = performance.now(); window.__strokeFrames.push(n - last); last = n; if (window.__strokeFrames.length < 120) requestAnimationFrame(f); };
        requestAnimationFrame(f);
      }, radius);
      const [mx, my] = at(0.35, 0.6);
      await page.mouse.move(mx, my);
      await page.mouse.down();
      for (let i = 1; i <= 30; i++) { await page.mouse.move(mx + i * 10, my - i * 2); await page.waitForTimeout(25); }
      await page.mouse.up();
      const upAt = await page.evaluate(() => performance.now());
      await page.waitForTimeout(2500);
      const now = await page.evaluate((up) => {
        const f = [...window.__strokeFrames].sort((a, b) => a - b), l = window.__strokeLong;
        const sum = (k) => Math.round(l.filter(([t]) => k(t)).reduce((a, [, d]) => a + d, 0));
        return { during: sum((t) => t < up), after: sum((t) => t >= up), p50: +f[f.length >> 1].toFixed(1), worst: +f[f.length - 1].toFixed(1) };
      }, upAt);
      r[radius].stroke = now;
      if (!r[radius].first) r[radius].first = now; else r[radius].stroke = now;
      await page.evaluate(async () => { window.__accra.editor.store.getState().undo(); await new Promise((res) => setTimeout(res, 1500)); });
    }
    console.log(`strokes: the session's first stroke (radius 24 m): long tasks while drawing ${r[24].first.during} ms, after ${r[24].first.after} ms`);
    for (const [rad, v] of Object.entries(r)) console.log(`strokes: radius ${rad} m: a stamp on the page as it was ${v.page} ms; a stroke now (30 moves): long tasks while drawing ${v.stroke.during} ms, after (the rebuild of what stands on it) ${v.stroke.after} ms; frames p50 ${v.stroke.p50} ms, worst ${v.stroke.worst} ms`);
  }
  if (steps.has('water')) {
    await page.evaluate(async () => {
      const ed = window.__accra.editor, s = ed.store.getState(), p = ed.host.frame.toLocal(5.5370, -0.2120), o = Array.isArray(p) ? { x: p[0], y: p[1] } : p;
      s.setTool('select');
      window.__accra.look(o.x, o.y, 120, 180, -22);
      await new Promise((r) => setTimeout(r, 2500));
      await window.__accra.idle(30000);
    });
    await shot('3-water-shown');
    const st = await page.evaluate(async () => {
      const s = window.__accra.editor.store.getState();
      s.updateEntity('sea', { visible: false }); s.updateEntity('inland', { visible: false });
      await new Promise((r) => setTimeout(r, 2500));
      const h = window.__accra.editor.host;
      return { gpuSea: !!h.gpuSea(), seaOn: h.gpuSea()?.on, inlandOn: h.gpuSea()?.inland?.on, waterOwned: h.terrainR().u.uWaterOwn.value };
    });
    console.log('water: the sea and inland water hidden', JSON.stringify(st));
    await shot('4-water-hidden');
    await page.evaluate(() => { const s = window.__accra.editor.store.getState(); s.updateEntity('sea', { visible: true }); s.updateEntity('inland', { visible: true }); });
  }
} finally {
  await browser.close();
  console.log(errors.length ? `${errors.length} console errors` : 'no console errors');
}
