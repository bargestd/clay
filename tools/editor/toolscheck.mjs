// The editor's tools as Kobina asked them refined (15 Oct 2026), checked on the real GPU against a dev server:
//   radius   the sculpt brush at 0.5 m moves the one lattice point under the pointer; the paint brush at 0.5 m the cell
//   cursor   a press (and a drag) with a tool armed keeps the tool's cursor (the camera's is not put on the canvas)
//   ring     the brush ring's middle on screen is the pointer, at three places in the view
//   lines    the selection box and the brush ring are thick lines (screenshots)
//   strokes  a sculpt stroke made in the place worker: the ground changes; what a stamp costs the page now against
//            the same stamp run on the page (as it was), for three brush sizes
//   water    the sea and the inland water hidden: the terrain's old painted water is not drawn under them
// and (15 Oct, the second list):
//   keys     Clay's brush keys: P raise, L lower, B paint, [ and ] the radius; K the Blocks window
//   pan      the Pan tool: a drag up and down moves the camera up and down, never nearer
//   zoom     the Zoom tool's scrub: in and out by the drag, back where it began when dragged back
//   panel    the Sound & Text group, Clay's Sound panel: a card puts its sound where the view looks
//   mute     the status bar's speaker: the game's sound off and on (the audio context suspended)
//   inland   the inland water drawn with the sea hidden; its numbers change it
// and (15 Oct, the third):
//   smooth   a raise at 0.5 m and 12 m with Smoothness 0 and 0.5: the steepest step between lattice points
//   jitter   the brush's point as the pointer crosses a sculpted spike a pixel at a time: the largest jump
// and (16 Oct):
//   flatten  a mound raised, then Flatten across it from the lower ground: the mound comes down, the ground round it stays
//   avail    on Low with the trees off, the toolbar's tools that cannot be used are greyed out with the reason
//   flatdir  Flatten with Shift (up only) and Alt (down only) across a mound on ground sloping below the level
//   gizmo    the view gizmo: its place, a click on each axis and the middle, −Y doing nothing, a drag turning the view
//   scrollsel  Layers' Scroll to selected: a layer far down the list, and one in a closed group
//   walltypes  a balustrade and the Law Courts' piers and railings drawn on an open square, from eye height
//   paths    a power line, a wall and a named area drawn, nodes edited alike; a drawn road's anchors
//   drains   every kind of drain and three hedges drawn side by side on an open square: screenshots from eye height and
//            from above, their triangles, what a chunk's job took; a drawn road given a drain each side
//   sides    a drawn road's sides in the Roads panel: the right side's drain and plants switched on, the drain dragged
//            before the footway, the left side's curb off; what the road keeps, the drains' heights, the trees
// and (17 Oct):
//   history  undo and redo with their lists: five drains drawn, the undo list's third change clicked (three undone at
//            once), the redo list's second (two done again); what the game holds after each; one jump of three
//            against three undos
//   cursors  the path tools' cursor (Kobina's pointer, its tip the hot spot, the tool's glyph at its bottom right): what
//            each tool's canvas shows, and a sheet of them enlarged
//   carpark  Draw Car Park: four corners and one inside clicked on an open square (the inside one left out), Clay's
//            bays laid out; a corner dragged, and dragged inside (not taken)
//   groups   the toolbar's groups (17 Oct): each group button's fly-out, its tools in order (and which are greyed out);
//            the toolbar shot, the Plants fly-out open
//   clear    the history lists' clear buttons: one click asks, a second clears (the redo list's own, then all)
//   feather  one raise of 3 m with a 12 m brush on the open square, for falloff (the feather) and smoothness pairs: the
//            edge's width (from 90% of the raise down to 10%) out from its middle, in the ground's heights (the sculpt
//            lattice, bilinear) and as drawn (the depth picker, from above); and the raise in the middle
//   node tools/editor/toolscheck.mjs [--base=http://127.0.0.1:5186/] [--steps=radius,cursor,ring,lines,strokes,water,keys,pan,zoom,panel,mute,inland]
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { ROOT, launchGpuBrowser } from '../lib.mjs';

const args = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => { const [k, v] = a.slice(2).split('='); return [k, v ?? '1']; }));
const base = args.base ?? 'http://127.0.0.1:5186/';
const steps = new Set((args.steps ?? 'radius,cursor,ring,lines,strokes,water,keys,pan,zoom,panel,mute,inland,smooth,jitter').split(','));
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
        const h = window.__accra.editor.host, g = h.overlay.getObjectByName('editor_brush_ring');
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
      s.updateEntity('sea', { visible: false }); s.updateEntity('g:water', { visible: false });
      await new Promise((r) => setTimeout(r, 2500));
      const h = window.__accra.editor.host;
      return { gpuSea: !!h.gpuSea(), seaOn: h.gpuSea()?.on, inlandOn: h.gpuSea()?.inland?.on, waterOwned: h.terrainR().u.uWaterOwn.value };
    });
    console.log('water: the sea and inland water hidden', JSON.stringify(st));
    await shot('4-water-hidden');
    await page.evaluate(() => { const s = window.__accra.editor.store.getState(); s.updateEntity('sea', { visible: true }); s.updateEntity('g:water', { visible: true }); });
  }
  if (steps.has('keys')) {
    const st = () => page.evaluate(() => { const s = window.__accra.editor.store.getState(); return `${s.activeTool} r=${s.brush.radius}`; });
    await page.mouse.move(view.x + view.w * 0.5, view.y + view.h * 0.5);
    const out = [];
    for (const k of ['p', 'l', 'b']) { await page.keyboard.press(k); await page.waitForTimeout(150); out.push(`${k} -> ${await st()}`); }
    await page.keyboard.press('Escape');
    await page.evaluate(() => window.__accra.editor.store.getState().setBrush({ radius: 10 }));
    for (const k of ['BracketLeft', 'BracketLeft', 'BracketLeft', 'BracketLeft', 'BracketRight']) { await page.keyboard.press(k); out.push(`${k} -> ${await st()}`); }
    const perf = await page.evaluate(() => !!document.getElementById('perf') && getComputedStyle(document.getElementById('perf')).display !== 'none');
    console.log('keys:', out.join(' | '), '| perf overlay shown after P:', perf);
    await page.evaluate(() => { const s = window.__accra.editor.store.getState(); s.setTool('select'); window.__accra.editor.tools.getState().set({ blocksOpen: false }); });
  }
  const cam = () => page.evaluate(() => { const c = window.__accra.editor.host.camera.position; return { x: +c.x.toFixed(1), y: +c.y.toFixed(1), z: +c.z.toFixed(1) }; });
  const drag = async (dx, dy, fx = 0.5, fy = 0.55) => {
    const mx = view.x + view.w * fx, my = view.y + view.h * fy;
    await page.mouse.move(mx, my); await page.mouse.down();
    for (let i = 1; i <= 12; i++) { await page.mouse.move(mx + (dx * i) / 12, my + (dy * i) / 12); await page.waitForTimeout(16); }
    await page.mouse.up();
    await page.waitForTimeout(300);
  };
  if (steps.has('pan')) {
    await page.evaluate(() => window.__accra.editor.store.getState().setCameraMode('pan'));
    const a = await cam(); await drag(0, 150); const b = await cam(); await drag(0, -150); const c = await cam(); await drag(150, 0); const d = await cam();
    const dist = (p, q) => Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z).toFixed(1);
    console.log(`pan: drag down 150 px: camera y ${a.y} -> ${b.y} (moved ${dist(a, b)} m); back up: y ${c.y} (from the start ${dist(a, c)} m); right 150 px: y ${d.y}, moved ${dist(c, d)} m`);
  }
  if (steps.has('zoom')) {
    await page.evaluate(() => window.__accra.editor.store.getState().setTool('zoom'));
    const a = await cam(); await drag(200, 0); const b = await cam(); await drag(-200, 0); const c = await cam();
    const d0 = await page.evaluate(async () => (await import('/src/ui/viewport.ts')).viewRect.w);
    void d0;
    console.log(`zoom: start ${JSON.stringify(a)}; 200 px right ${JSON.stringify(b)}; 200 px back left ${JSON.stringify(c)}`);
    await page.evaluate(() => window.__accra.editor.store.getState().setZoomSpeed(2));
    await drag(200, 0); const e = await cam(); await drag(-200, 0);
    console.log(`zoom: at speed 2, 200 px right ${JSON.stringify(e)}`);
    await page.evaluate(() => { const s = window.__accra.editor.store.getState(); s.setZoomSpeed(1); s.setTool('select'); });
  }
  if (steps.has('panel')) {
    await page.evaluate(() => window.__accra.editor.store.getState().setTool('place.sound'));
    await page.waitForTimeout(800);
    const cards = await page.evaluate(() => [...document.querySelectorAll('.asset-card')].map((b) => b.textContent).filter((t) => /Surf|Crowd|Traffic|Wind/.test(t)).slice(0, 4));
    console.log('panel: Clay\'s library cards', JSON.stringify(cards), '| the group button', await page.evaluate(() => !!document.querySelector('[data-tip-hint*="Sound & Text"]')));
    await page.getByRole('button', { name: /Ocean Surf/ }).first().click();
    await page.waitForTimeout(800);
    const r = await page.evaluate(() => { const s = window.__accra.editor.store.getState(), e = s.entities[s.selectedIds[0]]; return e ? { kind: e.kind, name: e.name, src: e.data.sourceId, parent: e.parentId } : null; });
    console.log('panel: the surf card made', JSON.stringify(r));
    await shot('5-sound-panel');
    await page.evaluate(() => { const s = window.__accra.editor.store.getState(); s.undo(); s.setTool('select'); });
  }
  if (steps.has('mute')) {
    const st = () => page.evaluate(() => { const a = window.__accra.editor.host.ambience; return { ctx: a?.ctx?.state ?? null, playing: a?.playing ?? null, btn: document.querySelector('.statusbar [aria-pressed]')?.getAttribute('title') }; });
    await page.mouse.click(view.x + 10, view.y + 10);
    await page.waitForTimeout(2000);
    const on = await st();
    await page.click('.statusbar [aria-pressed]');
    await page.waitForTimeout(1500);
    const off = await st();
    await page.click('.statusbar [aria-pressed]');
    await page.waitForTimeout(1500);
    console.log('mute: on', JSON.stringify(on), '| off', JSON.stringify(off), '| on again', JSON.stringify(await st()));
  }
  if (steps.has('inland')) {
    await page.evaluate(async () => {
      const ed = window.__accra.editor, p = ed.host.frame.toLocal(5.5560, -0.2185), o = Array.isArray(p) ? { x: p[0], y: p[1] } : p;
      window.__accra.look(o.x, o.y, 220, 190, -25);
      await new Promise((r) => setTimeout(r, 2500));
      await window.__accra.idle(30000);
    });
    const r = await page.evaluate(async () => {
      const h = window.__accra.editor.host, s = window.__accra.editor.store.getState(), g = h.gpuSea();
      s.updateEntity('sea', { visible: false });
      await new Promise((res) => setTimeout(res, 1500));
      const i = g?.inland;
      const before = { seaOn: g?.on, inlandOn: i?.on, look: i?.looks.look, inlandDrawn: !!h.terrainR().u.uWaterTex.value };
      const look = i.looks.look, wl0 = i.ocean.params.wavelength, am0 = i.ocean.params.amplitude;
      // the row's own numbers, as its fields set them
      const e = s.entities['g:water'];
      s.updateEntity('g:water', { data: { ...e.data, [`${look}.wavelength`]: wl0 * 2, [`${look}.amplitude`]: am0 * 3 } });
      await new Promise((res) => setTimeout(res, 2500));
      const after = { wavelength: [wl0, i.ocean.params.wavelength], amplitude: [am0, +i.ocean.params.amplitude.toFixed(3)] };
      return { before, after };
    });
    console.log('inland: with the sea hidden', JSON.stringify(r.before), '| its numbers changed', JSON.stringify(r.after));
    await shot('6-inland-sea-hidden');
    await page.evaluate(() => { const s = window.__accra.editor.store.getState(); s.updateEntity('sea', { visible: true }); });
  }
  if (steps.has('smooth') || steps.has('jitter')) {
    await page.evaluate(async () => {
      const ed = window.__accra.editor, s = ed.store.getState(), p = ed.host.frame.toLocal(5.5458, -0.1932), o = Array.isArray(p) ? { x: p[0], y: p[1] } : p;
      s.setTool('select');
      window.__accra.look(o.x, o.y, 60, 50, -30);
      await new Promise((r) => setTimeout(r, 2000));
      await window.__accra.idle(30000);
    });
    // the steepest step between lattice points (3.9 m apart) round the point under the middle of the view
    const steep = () => page.evaluate(async () => {
      const h = window.__accra.editor.host, v = (await import('/src/ui/viewport.ts')).viewRect, p = h.pick(v.x + v.w / 2, v.y + v.h * 0.6);
      const c = 500 / 128; let worst = 0, peak = -1e9;
      for (let j = -12; j <= 12; j++) for (let i = -12; i <= 12; i++) {
        const x = p.x + i * c, y = -p.z + j * c, a = h.terrain.heightAt(x, y);
        worst = Math.max(worst, Math.abs(h.terrain.heightAt(x + c, y) - a), Math.abs(h.terrain.heightAt(x, y + c) - a)); peak = Math.max(peak, a);
      }
      return { step: +worst.toFixed(2), peak: +peak.toFixed(2) };
    });
    const stroke = async (radius, smooth, strength) => {
      await page.evaluate(([rad, sm, st]) => { const s = window.__accra.editor.store.getState(); s.setTool('sculpt.raise'); s.setBrush({ radius: rad, strength: st, falloff: 0.3 }); window.__accra.editor.tools.getState().set({ sculptSmooth: sm }); }, [radius, smooth, strength]);
      const mx = view.x + view.w / 2, my = view.y + view.h * 0.6;
      await page.mouse.move(mx, my); await page.mouse.down(); await page.waitForTimeout(60); await page.mouse.up();
      await page.waitForTimeout(1500);
    };
    if (steps.has('smooth')) {
      const out = [];
      for (const [rad, st] of [[0.5, 3], [12, 3]]) for (const sm of [0, 0.5, 1]) {
        await stroke(rad, sm, st);
        out.push(`r ${rad} m smoothness ${sm}: ${JSON.stringify(await steep())}`);
        await page.evaluate(async () => { window.__accra.editor.store.getState().undo(); await new Promise((r) => setTimeout(r, 1200)); });
      }
      console.log('smooth: the steepest step between lattice points after one raise of 3 m\n  ' + out.join('\n  '));
      await stroke(12, 0, 3); await shot('7-raise-smooth0'); await page.evaluate(async () => { window.__accra.editor.store.getState().undo(); await new Promise((r) => setTimeout(r, 1200)); });
      await stroke(12, 0.5, 3); await shot('8-raise-smooth05'); await page.evaluate(async () => { window.__accra.editor.store.getState().undo(); await new Promise((r) => setTimeout(r, 1200)); });
    }
    if (steps.has('jitter')) {
      // a spike (a 0.5 m brush at strength 3, three times, no smoothing), then the pointer across it a pixel at a time
      for (let k = 0; k < 3; k++) await stroke(0.5, 0, 3);
      await page.evaluate(() => { const s = window.__accra.editor.store.getState(); s.setTool('sculpt.raise'); s.setBrush({ radius: 15, strength: 0.5, falloff: 0.3 }); });
      const mx = view.x + view.w / 2, my = view.y + view.h * 0.6, pts = [], old = [];
      for (let i = -40; i <= 40; i += 1) {
        await page.mouse.move(mx + i, my);
        pts.push(await page.evaluate(() => { const g = window.__accra.editor.host.overlay.getObjectByName('editor_brush_ring').children[1].geometry.attributes.instanceStart.data.array; let x = 0, z = 0; for (let k = 0; k < 64; k++) { x += g[k * 6]; z += g[k * 6 + 2]; } return [x / 64, z / 64]; }));
        // (the way it was: Clay's plane iteration for the ground and the draped ring's middle, eight passes)
        old.push(await page.evaluate(async ([sx, sy, r]) => {
          const { groundPointUnder } = await import('/src/editor/vendor/sculptor/state/canvasMenu.ts'), { viewRect: vr } = await import('/src/ui/viewport.ts');
          const h = window.__accra.editor.host, cam = h.camera, V = cam.position.constructor, R = new (await import('/node_modules/.vite/deps/three.js')).Raycaster();
          const ray = (x, y) => { R.setFromCamera({ x: ((x - vr.x) / vr.w) * 2 - 1, y: -((y - vr.y) / vr.h) * 2 + 1 }, cam); return R.ray; };
          let qx = sx, qy = sy, best = null;
          for (let pass = 0; pass < 8; pass++) {
            const g = groundPointUnder(ray(qx, qy)); if (!g) break; best = g;
            let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
            for (let k = 0; k < 64; k++) { const a = k / 64 * Math.PI * 2, px = g.x + Math.cos(a) * r, pz = g.z + Math.sin(a) * r; const v = new V(px, Math.max(h.terrain.heightAt(px, -pz), 0) + 0.6, pz).project(cam); const X = vr.x + (v.x + 1) / 2 * vr.w, Y = vr.y + (1 - v.y) / 2 * vr.h; x0 = Math.min(x0, X); x1 = Math.max(x1, X); y0 = Math.min(y0, Y); y1 = Math.max(y1, Y); }
            const ex = sx - (x0 + x1) / 2, ey = sy - (y0 + y1) / 2; if (Math.abs(ex) < 0.5 && Math.abs(ey) < 0.5) break; qx += ex; qy += ey;
          }
          return best ? [best.x, best.z] : [0, 0];
        }, [mx + i, my, 15]));
      }
      const jump = (q) => { let w = 0; for (let i = 1; i < q.length; i++) w = Math.max(w, Math.hypot(q[i][0] - q[i - 1][0], q[i][1] - q[i - 1][1])); return w; };
      const span = Math.hypot(pts[pts.length - 1][0] - pts[0][0], pts[pts.length - 1][1] - pts[0][1]);
      console.log(`jitter: 80 one-pixel moves across a spike (a pixel's worth is ${(span / 80).toFixed(2)} m): the ring's largest jump now ${jump(pts).toFixed(2)} m, as it was ${jump(old).toFixed(2)} m`);
      await page.evaluate(async () => { const s = window.__accra.editor.store.getState(); for (let k = 0; k < 3; k++) s.undo(); s.setTool('select'); await new Promise((r) => setTimeout(r, 1200)); });
    }
  }
  if (steps.has('flatten')) {
    // Flatten (16 Oct): a mound raised, then a Flatten stroke from the lower ground beside it across it: the mound comes
    // down towards the level the stroke began at, and the ground round it is not lifted; then at strength 3 (a stamp
    // used to overshoot past 1 and grow without end past 2)
    await page.evaluate(async () => {
      const ed = window.__accra.editor, p = ed.host.frame.toLocal(5.5458, -0.1932), o = Array.isArray(p) ? { x: p[0], y: p[1] } : p;
      ed.store.getState().setTool('select');
      window.__accra.look(o.x, o.y, 60, 50, -30);
      await new Promise((r) => setTimeout(r, 2000));
      await window.__accra.idle(30000);
    });
    const tb = () => page.evaluate(() => Object.fromEntries([...document.querySelectorAll('.toolbar button.tool')].filter((b) => /^(Undo|Redo|Save|Saved)$/.test(b.dataset.tip ?? '')).map((b) => [b.dataset.tip, b.disabled || b.getAttribute('aria-disabled') === 'true' ? 'off' : 'on'])));
    const A = await page.evaluate(async () => { const h = window.__accra.editor.host, v = (await import('/src/ui/viewport.ts')).viewRect, p = h.pick(v.x + v.w / 2, v.y + v.h * 0.6); return { x: p.x, y: -p.z }; });
    const scr = (x, y) => page.evaluate(async ([x, y]) => { const h = window.__accra.editor.host, vr = (await import('/src/ui/viewport.ts')).viewRect, V = h.camera.position.constructor; const v = new V(x, Math.max(h.terrain.heightAt(x, y), 0), -y).project(h.camera); return [vr.x + (v.x + 1) / 2 * vr.w, vr.y + (1 - v.y) / 2 * vr.h]; }, [x, y]);
    const profile = () => page.evaluate(([x, y]) => { const h = window.__accra.editor.host, o = []; for (let d = -30; d <= 30; d += 5) o.push(+h.terrain.heightAt(x + d, y).toFixed(2)); return o; }, [A.x, A.y]);
    const sculpt = (tool, radius, strength) => page.evaluate(([t, r, st]) => { const s = window.__accra.editor.store.getState(); s.setTool(t); s.setBrush({ radius: r, strength: st, falloff: 0.6 }); window.__accra.editor.tools.getState().set({ sculptSmooth: 0.5 }); }, [tool, radius, strength]);
    const before = await profile(), tb0 = await tb();
    await sculpt('sculpt.raise', 8, 3);
    for (let k = 0; k < 4; k++) { const [mx, my] = await scr(A.x, A.y); await page.mouse.move(mx, my); await page.mouse.down(); await page.waitForTimeout(60); await page.mouse.up(); await page.waitForTimeout(700); }
    await page.waitForTimeout(1200);
    const mound = await profile(), tb1 = await tb();
    const across = async (strength) => {
      await sculpt('sculpt.flatten', 10, strength);
      const level = await page.evaluate(([x, y]) => window.__accra.editor.host.terrain.heightAt(x, y), [A.x - 25, A.y]);
      let [mx, my] = await scr(A.x - 25, A.y);
      await page.mouse.move(mx, my); await page.mouse.down();
      for (let d = -25; d <= 25; d += 1) { [mx, my] = await scr(A.x + d, A.y); await page.mouse.move(mx, my); await page.waitForTimeout(30); }
      await page.mouse.up(); await page.waitForTimeout(2500);
      return level;
    };
    const level = await across(0.5), flat = await profile();
    const peak = (q) => Math.max(...q), rim = (q, r) => q.filter((_, i) => Math.abs(i * 5 - 30) >= 20).map((v, i) => +(v - r.filter((_, j) => Math.abs(j * 5 - 30) >= 20)[i]).toFixed(2));
    console.log(`flatten: the ground every 5 m across a mound (raised 4 x 3 m, radius 8), east to west of the middle of the view\n  before   ${before.join(' ')}\n  mound    ${mound.join(' ')}\n  flatten  ${flat.join(' ')}   (from the level ${level.toFixed(2)} m, strength 0.5, radius 10, across it)\n  peak ${peak(mound).toFixed(2)} -> ${peak(flat).toFixed(2)} m; the ground 20-30 m out moved ${JSON.stringify(rim(flat, mound))} m`);
    const level3 = await across(3), flat3 = await profile();
    console.log(`  strength 3 across it again (from ${level3.toFixed(2)} m): ${flat3.join(' ')}; peak ${peak(flat3).toFixed(2)} m, lowest ${Math.min(...flat3).toFixed(2)} m`);
    const steps_ = await page.evaluate(async () => { const st = window.__accra.editor.store, n = st.getState().past.length; for (let k = 0; k < n; k++) st.getState().undo(); st.getState().setTool('select'); await new Promise((r) => setTimeout(r, 2500)); return n; });
    const tb2 = await tb(), after = await profile();
    console.log(`  undone (${steps_} steps): ${after.join(' ')} (${after.every((v, i) => Math.abs(v - before[i]) < 0.02) ? 'as before' : 'NOT as before'})`);
    console.log(`buttons: at the start ${JSON.stringify(tb0)}; after the raise ${JSON.stringify(tb1)}; after the undos ${JSON.stringify(tb2)}`);
  }
  if (steps.has('flatdir')) {
    // Flatten's direction (16 Oct): a mound on ground sloping away below the stroke's level; Shift-Flatten across it
    // from beside it fills the low ground up to the level and leaves the mound; Alt-Flatten cuts the mound down to the
    // level and leaves the low ground
    await page.evaluate(async () => {
      const ed = window.__accra.editor, p = ed.host.frame.toLocal(5.5458, -0.1932), o = Array.isArray(p) ? { x: p[0], y: p[1] } : p;
      ed.store.getState().setTool('select');
      window.__accra.look(o.x, o.y, 60, 50, -30);
      await new Promise((r) => setTimeout(r, 2000));
      await window.__accra.idle(30000);
    });
    const A = await page.evaluate(async () => { const h = window.__accra.editor.host, v = (await import('/src/ui/viewport.ts')).viewRect, p = h.pick(v.x + v.w / 2, v.y + v.h * 0.6); return { x: p.x, y: -p.z }; });
    const scr = (x, y) => page.evaluate(async ([x, y]) => { const h = window.__accra.editor.host, vr = (await import('/src/ui/viewport.ts')).viewRect, V = h.camera.position.constructor; const v = new V(x, Math.max(h.terrain.heightAt(x, y), 0), -y).project(h.camera); return [vr.x + (v.x + 1) / 2 * vr.w, vr.y + (1 - v.y) / 2 * vr.h]; }, [x, y]);
    const profile = () => page.evaluate(([x, y]) => { const h = window.__accra.editor.host, o = []; for (let d = -30; d <= 30; d += 5) o.push(+h.terrain.heightAt(x + d, y).toFixed(2)); return o; }, [A.x, A.y]);
    const sculpt = (tool, radius, strength) => page.evaluate(([t, r, st]) => { const s = window.__accra.editor.store.getState(); s.setTool(t); s.setBrush({ radius: r, strength: st, falloff: 0.6 }); window.__accra.editor.tools.getState().set({ sculptSmooth: 0.5 }); }, [tool, radius, strength]);
    const undoAll = () => page.evaluate(async () => { const st = window.__accra.editor.store; for (let k = st.getState().past.length; k > 0; k--) st.getState().undo(); await new Promise((r) => setTimeout(r, 2500)); });
    const before = await profile();
    const mound = async () => {
      await sculpt('sculpt.raise', 8, 3);
      for (let k = 0; k < 4; k++) { const [mx, my] = await scr(A.x, A.y); await page.mouse.move(mx, my); await page.mouse.down(); await page.waitForTimeout(60); await page.mouse.up(); await page.waitForTimeout(700); }
      await page.waitForTimeout(1200);
      return profile();
    };
    const across = async (key) => {
      await sculpt('sculpt.flatten', 10, 0.5);
      let [mx, my] = await scr(A.x - 25, A.y);
      await page.mouse.move(mx, my);
      if (key) await page.keyboard.down(key);
      const readout = await page.evaluate(() => document.querySelector('.sculpt-mods')?.textContent ?? '');
      await page.mouse.down();
      for (let d = -25; d <= 25; d += 1) { [mx, my] = await scr(A.x + d, A.y); await page.mouse.move(mx, my); await page.waitForTimeout(30); }
      await page.mouse.up();
      if (key) await page.keyboard.up(key);
      await page.waitForTimeout(2500);
      return readout;
    };
    const diff = (a, b) => a.map((v, i) => +(v - b[i]).toFixed(2));
    for (const [key, name] of [['Shift', 'Shift: up only'], ['Alt', 'Alt: down only'], [null, 'neither: both ways']]) {
      const m = await mound(), readout = await across(key), f = await profile(), d = diff(f, m);
      console.log(`flatdir: ${name} (readout "${readout}")\n  mound  ${m.join(' ')}\n  after  ${f.join(' ')}\n  moved  ${d.join(' ')}  (most up ${Math.max(...d)}, most down ${Math.min(...d)})`);
      await undoAll();
    }
    const after = await profile();
    console.log(`  all undone: ${after.every((v, i) => Math.abs(v - before[i]) < 0.02) ? 'as before' : 'NOT as before: ' + after.join(' ')}`);
  }
  if (steps.has('gizmo')) {
    // the view gizmo (16 Oct): in the view's bottom right; a click on an axis looks along it about the ground in the
    // middle of the view; the middle resets the view; −Y does nothing; a drag turns the view
    await page.evaluate(async () => {
      const ed = window.__accra.editor, p = ed.host.frame.toLocal(5.5458, -0.1932), o = Array.isArray(p) ? { x: p[0], y: p[1] } : p;
      ed.store.getState().setTool('select');
      window.__accra.look(o.x, o.y, 300, 50, -30);
      await new Promise((r) => setTimeout(r, 2000));
      await window.__accra.idle(30000);
    });
    const state = () => page.evaluate(async () => {
      const h = window.__accra.editor.host, v = (await import('/src/ui/viewport.ts')).viewRect, p = h.pick(v.x + v.w / 2, v.y + v.h / 2);
      return { yaw: +h.cam.yaw.toFixed(3), pitch: +h.cam.pitch.toFixed(3), centre: p ? [Math.round(p.x), Math.round(-p.z)] : null, dist: p ? Math.round(h.camera.position.distanceTo(p)) : null };
    });
    const box = await page.evaluate(async () => { const g = document.querySelector('.view-gizmo').getBoundingClientRect(), v = (await import('/src/ui/viewport.ts')).viewRect; return { right: Math.round(v.x + v.w - g.right), bottom: Math.round(v.y + v.h - g.bottom), size: Math.round(g.width) }; });
    console.log(`gizmo: ${box.size} px, ${box.right} px from the view's right and ${box.bottom} px from its bottom`);
    const click = async (key) => {
      const r = await page.evaluate((k) => { const b = document.querySelector(`.view-gizmo [data-key="${k}"]`).getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2]; }, key);
      await page.mouse.click(r[0], r[1]);
      await page.waitForTimeout(900);
      return state();
    };
    console.log(`  at the start ${JSON.stringify(await state())}`);
    for (const k of ['x+', 'z-', 'y+', 'y-', 'home', 'y+', 'home']) console.log(`  ${k.padEnd(5)}${JSON.stringify(await click(k))}`);
    await page.screenshot({ path: join(out, '10-gizmo.jpg'), type: 'jpeg', quality: 85, clip: await page.evaluate(() => { const g = document.querySelector('.view-gizmo').getBoundingClientRect(); return { x: g.x - 30, y: g.y - 30, width: g.width + 60, height: g.height + 60 }; }) });
    const g = await page.evaluate(() => { const b = document.querySelector('.view-gizmo .vg-disc').getBoundingClientRect(); return [b.x + b.width * 0.15, b.y + b.height * 0.5]; });
    await page.mouse.move(g[0], g[1]); await page.mouse.down(); await page.mouse.move(g[0] + 60, g[1], { steps: 6 }); await page.mouse.up(); await page.waitForTimeout(500);
    console.log(`  drag 60 px right: ${JSON.stringify(await state())}`);
    await click('home');
    await shot('11-gizmo-view');
  }
  if (steps.has('scrollsel')) {
    // Layers' Scroll to selected (16 Oct): a layer far down the list, and one inside a closed group
    const pickDeep = (closed) => page.evaluate(async (closed) => {
      const s = window.__accra.editor.store.getState(), ents = Object.values(s.entities);
      const parents = new Set(ents.map((e) => e.parentId).filter(Boolean));
      const group = ents.filter((e) => parents.has(e.id) && !e.parentId).sort((a, b) => ents.filter((x) => x.parentId === b.id).length - ents.filter((x) => x.parentId === a.id).length)[0];
      const kids = ents.filter((e) => e.parentId === group.id), target = kids[kids.length - 1];
      const hier = document.querySelector('.hierarchy');
      hier.focus();
      if (closed) {
        hier.dispatchEvent(new KeyboardEvent('keydown', { key: '-', code: 'Minus', metaKey: true, ctrlKey: true, shiftKey: true, bubbles: true }));
        window.dispatchEvent(new KeyboardEvent('keyup', { key: 'Shift', code: 'ShiftLeft', bubbles: true }));
      }
      await new Promise((r) => setTimeout(r, 300));
      const box = hier.closest('.dock-group-body');
      box.scrollTop = 0;
      s.select([], false);
      s.select([target.id], false);
      await new Promise((r) => setTimeout(r, 300));
      return { group: group.name, name: target.name, id: target.id, rowsBefore: document.querySelectorAll('.hier-row').length };
    }, closed);
    const where = (id) => page.evaluate((id) => {
      const box = document.querySelector('.hierarchy').closest('.dock-group-body'), b = box.getBoundingClientRect();
      const row = document.querySelector(`.hier-row[data-id="${CSS.escape(id)}"]`);
      if (!row) return 'no row';
      const r = row.getBoundingClientRect();
      return { inView: r.top >= b.top && r.bottom <= b.bottom, fromMiddle: Math.round(r.top + r.height / 2 - (b.top + b.height / 2)), scrollTop: Math.round(box.scrollTop), rows: document.querySelectorAll('.hier-row').length };
    }, id);
    for (const closed of [false, true]) {
      const t = await pickDeep(closed);
      const before = await where(t.id);
      await page.click('.hier-actions button[aria-label="Scroll to selected"]');
      await page.waitForTimeout(900);
      console.log(`scrollsel: "${t.name}" in "${t.group}"${closed ? ', every group closed first' : ''}: before ${JSON.stringify(before)} (${t.rowsBefore} rows); after ${JSON.stringify(await where(t.id))}`);
    }
    await page.evaluate(() => { const s = window.__accra.editor.store.getState(); s.select([]); const hier = document.querySelector('.hierarchy'); hier.focus(); hier.dispatchEvent(new KeyboardEvent('keydown', { key: '=', code: 'Equal', metaKey: true, ctrlKey: true, shiftKey: true, bubbles: true })); window.dispatchEvent(new KeyboardEvent('keyup', { key: 'Shift', code: 'ShiftLeft', bubbles: true })); });
  }
  if (steps.has('walltypes')) {
    // the two wall types the editor lays (16 Oct): a balustrade and the Law Courts' piers and railings, each drawn 16 m
    // long across an open square, photographed from eye height; the walls' mesh's triangles before and after
    const at = await page.evaluate(async () => {
      // (Black Star Square's parade ground, local metres: its bookmark)
      const ed = window.__accra.editor, o = { x: 3025, y: -6935 };
      ed.store.getState().setTool('select');
      window.__accra.look(o.x + 3, o.y - 9, 1.7, -10, -6);
      await new Promise((r) => setTimeout(r, 2000));
      await window.__accra.idle(30000);
      return o;
    });
    for (const [mat, name, h] of [[5, 'balustrade', 1], [6, 'railing', 2.2]]) {
      const r = await page.evaluate(async ([x, y, mat, h]) => {
        const ed = window.__accra.editor, dr = await import('/src/editor/draw.ts');
        const tris = () => { let n = 0; ed.host.scene.traverse((o) => { if (/^walls_/.test(o.name) && o.geometry?.index) n += o.geometry.index.count / 3; }); return n; };
        const before = tris();
        ed.tools.getState().set({ wallMat: mat, wallHeight: h });
        ed.store.getState().setTool('wall.draw');
        dr.drawClick('wall.draw', x - 8, y); dr.drawClick('wall.draw', x, y + 1.5); dr.drawClick('wall.draw', x + 8, y);
        dr.drawFinish('wall.draw');
        ed.store.getState().setTool('select');
        ed.store.getState().select([]);
        await new Promise((r) => setTimeout(r, 4000));
        return { before, after: tris() };
      }, [at.x, at.y, mat, h]);
      console.log(`walltypes: ${name} (${h} m, 16.3 m long): the walls' meshes ${r.before} -> ${r.after} triangles (+${r.after - r.before}, ${((r.after - r.before) / 16.3).toFixed(0)} a metre)`);
      await shot(`12-wall-${name}`);
      await page.evaluate(async () => { window.__accra.editor.store.getState().undo(); await new Promise((r) => setTimeout(r, 2500)); });
    }
  }
  if (steps.has('paths')) {
    // every path drawn and edited alike (16 Oct): a power line drawn with clicks and a double-click (no doubled point),
    // its nodes (the editor's outline: shared look, node cursor, Shift run, Ctrl pick, drag, Delete); Backspace and Esc
    // while a wall is drawn (the selection survives, the tool stays); a named area drawn and its corners; a drawn road's
    // anchors (the shared look, Delete takes an anchor, not the road)
    await page.evaluate(async () => {
      const ed = window.__accra.editor;
      ed.store.getState().setTool('select');
      window.__accra.look(3025, -7010, 70, 0, -42);
      await new Promise((r) => setTimeout(r, 2000));
      await window.__accra.idle(30000);
    });
    const scr = (x, y, up = 0) => page.evaluate(async ([x, y, up]) => { const h = window.__accra.editor.host, vr = (await import('/src/ui/viewport.ts')).viewRect, V = h.camera.position.constructor; const v = new V(x, h.terrain.heightAt(x, y) + up, -y).project(h.camera); return [vr.x + (v.x + 1) / 2 * vr.w, vr.y + (1 - v.y) / 2 * vr.h]; }, [x, y, up]);
    const st = () => page.evaluate(() => { const s = window.__accra.editor.store.getState(), e = s.entities[s.selectedIds[0] ?? '']; const ov = window.__accra.editor.host.overlay; const n = ov.getObjectByName('editor_outline_handles'), dn = ov.getObjectByName('editor_outline_draft_nodes');
      return { tool: s.activeTool, sel: s.selectedIds, kind: e?.kind, local: Array.isArray(e?.data?.local) ? e.data.local.length : null, ring: Array.isArray(e?.data?.ring) ? e.data.ring.length : null, nodes: n?.visible ? n.geometry.attributes.position.count : 0, picked: n?.visible ? Array.from(n.geometry.attributes.sel.array).filter((v) => v > 0.5).length : 0, draftNodes: dn?.visible ? dn.geometry.attributes.position.count : 0, cursor: window.__accra.editor.host.canvas.style.cursor.slice(0, 14) }; });
    const P = [[2995, -6950], [3025, -6935], [3055, -6955]];
    // a power line: three clicks, the last a double-click
    await page.evaluate(() => window.__accra.editor.store.getState().setTool('place.powerline'));
    for (const [i, [x, y]] of P.entries()) { const [sx, sy] = await scr(x, y); if (i < P.length - 1) await page.mouse.click(sx, sy); else await page.mouse.dblclick(sx, sy); await page.waitForTimeout(250); }
    await page.waitForTimeout(800);
    const line = await page.evaluate(() => { const s = window.__accra.editor.store.getState(), e = s.entities[s.selectedIds[0] ?? '']; return e ? { kind: e.kind, nodes: e.data.local.length } : null; });
    const poles = await page.evaluate(async () => { const s = window.__accra.editor.store.getState(), e = s.entities[s.selectedIds[0]], m = await import('/src/editor/modules/powerLines.tsx'); return m.recOf(e).poles; });
    console.log(`paths: a power line drawn with 2 clicks and a double-click: ${JSON.stringify(line)}, ${poles} poles (a pole on each node, the others at most 24 m apart)`);
    await page.evaluate(() => window.__accra.editor.store.getState().setTool('select'));
    await page.waitForTimeout(500);
    let s0 = await st();
    const [n1x, n1y] = await scr(P[1][0], P[1][1]);
    await page.mouse.move(n1x, n1y); await page.waitForTimeout(120);
    s0 = await st();
    console.log(`  selected: ${s0.nodes} nodes drawn, the node cursor over one: ${s0.cursor.startsWith('url(') ? 'yes' : 'NO'}`);
    await page.mouse.down(); await page.mouse.move(n1x + 2, n1y + 1); await page.mouse.up(); await page.waitForTimeout(300);
    const moved2 = await page.evaluate(() => { const s = window.__accra.editor.store.getState(); return s.past.length; });
    await page.mouse.move(n1x, n1y); await page.mouse.down(); await page.mouse.move(n1x + 40, n1y + 10, { steps: 6 }); await page.mouse.up(); await page.waitForTimeout(400);
    const after = await page.evaluate(() => { const s = window.__accra.editor.store.getState(), e = s.entities[s.selectedIds[0]]; return { past: s.past.length, mid: e.data.local[1] }; });
    console.log(`  a 2 px wiggle on a node is a click (history ${moved2}); a 40 px drag moves it (history ${after.past}, its local ${JSON.stringify(after.mid)})`);
    const [n0x, n0y] = await scr(P[0][0], P[0][1]), [n2x, n2y] = await scr(P[2][0], P[2][1]);
    await page.mouse.click(n0x, n0y); await page.keyboard.down('Shift'); await page.mouse.click(n2x, n2y); await page.keyboard.up('Shift'); await page.waitForTimeout(200);
    const run = (await st()).picked;
    await page.keyboard.down('Meta'); await page.mouse.click(n2x, n2y); await page.keyboard.up('Meta'); await page.waitForTimeout(200);
    const toggled = (await st()).picked;
    console.log(`  click then Shift-click: ${run} picked (the run of 3); Cmd-click one of them: ${toggled} picked`);
    await page.mouse.click(n0x, n0y); await page.waitForTimeout(150); await page.keyboard.press('Delete'); await page.waitForTimeout(400);
    const del = await st();
    console.log(`  Delete with one node picked: the line has ${del.local} nodes, still selected: ${del.kind === 'powerline'}`);
    await shot('13-powerline-nodes');
    // a wall drawn: Backspace takes a point back and the selection (the line) stays; Esc drops the draft, the tool stays
    await page.evaluate(() => window.__accra.editor.store.getState().setTool('wall.draw'));
    for (const [x, y] of [[2990, -6920], [3010, -6915], [3030, -6920]]) { const [sx, sy] = await scr(x, y); await page.mouse.click(sx, sy); await page.waitForTimeout(200); }
    const dr = await st();
    await shot('14-wall-draft');
    await page.keyboard.press('Backspace'); await page.waitForTimeout(200);
    const bs = await st();
    await page.keyboard.press('Escape'); await page.waitForTimeout(200);
    const esc = await st();
    console.log(`paths: Draw Wall: 3 points drawn (${dr.draftNodes} nodes on the draft); Backspace: ${bs.draftNodes} nodes, the line still selected: ${bs.sel.length === 1}; Esc: draft ${esc.draftNodes ? 'still there' : 'dropped'}, tool ${esc.tool}`);
    // a named area: four clicks and Enter, then its corners
    await page.evaluate(() => window.__accra.editor.store.getState().setTool('area.draw'));
    for (const [x, y] of [[3000, -6905], [3040, -6905], [3040, -6880], [3000, -6880]]) { const [sx, sy] = await scr(x, y); await page.mouse.click(sx, sy); await page.waitForTimeout(200); }
    const ad = await st();
    await page.keyboard.press('Enter'); await page.waitForTimeout(600);
    const area = await st();
    console.log(`paths: a named area: 4 clicks (${ad.draftNodes} nodes on the draft), Enter: ${area.kind}, ${area.ring} corners, ${area.nodes} nodes shown, tool ${area.tool}`);
    // a drawn road's anchors
    await page.evaluate(async () => { const m = await import('/src/editor/modules/drawnRoads.tsx'); window.__accra.editor.store.getState().setTool('road.edit'); m.addRoadHere(); await new Promise((r) => setTimeout(r, 1500)); });
    const road = await page.evaluate(() => { const s = window.__accra.editor.store.getState(), ov = window.__accra.editor.host.overlay, a = ov.getObjectByName('editor_road_anchors'), p = ov.getObjectByName('editor_road_path'); const e = s.entities[s.selectedIds[0]]; return { id: e?.id, points: e?.data.points?.length, anchors: a?.visible ? a.geometry.attributes.position.count : 0, path: !!p?.visible, shader: a?.material?.type }; });
    await shot('15-road-anchors');
    await page.evaluate(async (id) => { const m = await import('/src/editor/vendor/sculptor/modules/roads/RoadsModule.tsx'); m.setNodeSelection({ roadId: id, anchor: 1, indices: [1] }); }, road.id);
    await page.keyboard.press('Delete'); await page.waitForTimeout(500);
    const road2 = await page.evaluate((id) => { const e = window.__accra.editor.store.getState().entities[id]; return e ? e.data.points.length : null; }, road.id);
    console.log(`paths: a drawn road: ${road.points} anchors, ${road.anchors} drawn (${road.shader}), its path ${road.path ? 'drawn' : 'NOT drawn'}; Delete with anchor 1 picked: the road ${road2 === null ? 'GONE' : `kept, ${road2} anchors`}`);
    await page.evaluate(async () => { const st = window.__accra.editor.store; for (let k = st.getState().past.length; k > 0; k--) st.getState().undo(); st.getState().setTool('select'); await new Promise((r) => setTimeout(r, 1500)); });
  }
  if (steps.has('avail')) {
    // the toolbar's tools on a page whose quality leaves some work out: Low (no detailed buildings: no walls) with the
    // trees off; each greyed out with its reason, the group buttons' members too
    const low = await browser.newPage({ viewport: { width: 1600, height: 960 } });
    low.on('pageerror', (e) => { errors.push(e.message); console.error('  page error:', e.message); });
    await low.goto(`${base}?q=low&veg=0#@5.5458,-0.1932,60,50,-30`);
    await low.waitForFunction(() => window.__accra?.editor, null, { timeout: 180000, polling: 250 });
    await low.evaluate(() => window.__accra.idle(90000));
    await low.keyboard.press('KeyT');
    await low.waitForTimeout(1500);
    const off = await low.evaluate(() => [...document.querySelectorAll('.toolbar button.tool')].filter((b) => b.disabled || b.classList.contains('tool-off')).map((b) => `${b.dataset.tip}${b.dataset.tipOff ? ` — not available: ${b.dataset.tipOff}` : ''}`.slice(0, 90)));
    console.log('avail: Low, trees off: greyed out\n  ' + off.join('\n  '));
    // (in the groups: each one's face, and its members greyed out in the fly-out)
    const n = await low.locator('.toolbar .tool-group-btn').count();
    for (let i = 0; i < n; i++) {
      const g = low.locator('.toolbar .tool-group-btn').nth(i);
      const face = ((await g.locator('button.tool').getAttribute('data-tip')) ?? '').slice(0, 60);
      await g.locator('.tgb-tri').click();
      await low.waitForTimeout(120);
      const grey = await g.locator('.tgb-item.tgb-off').evaluateAll((els) => els.map((e) => `${e.dataset.tip} (${e.dataset.tipOff})`));
      if (grey.length) console.log(`  group showing "${face}…": greyed ${grey.join('; ')}`);
      await low.keyboard.press('Escape');
    }
    await low.evaluate(() => window.__accra.editor.store.getState().setTool('place.asset'));
    await low.screenshot({ path: join(out, '9-low-toolbar.jpg'), type: 'jpeg', quality: 85, clip: { x: 0, y: 0, width: 1600, height: 90 } });
    await low.close();
  }
  if (steps.has('drains')) {
    // drains and hedges (16 Oct): each kind laid 24 m long, side by side across Black Star Square's parade ground
    const o = { x: 3025, y: -6935 };
    const r = await page.evaluate(async ([ox, oy]) => {
      const ed = window.__accra.editor, dr = await import('/src/editor/draw.ts'), W = await import('/src/data/worldEdits.ts');
      ed.store.getState().setTool('select');
      window.__accra.look(ox, oy - 26, 1.7, 0, -8);
      await new Promise((r) => setTimeout(r, 1500));
      await window.__accra.idle(30000);
      const tris = (re) => { let n = 0; ed.host.scene.traverse((m) => { if (re.test(m.name) && m.geometry?.index) n += m.geometry.index.count / 3; }); return n; };
      const lay = (tool, y, x0 = -12, x1 = 12) => { ed.store.getState().setTool(tool); dr.drawClick(tool, ox + x0, oy + y); dr.drawClick(tool, ox + (x0 + x1) / 2, oy + y + 1); dr.drawClick(tool, ox + x1, oy + y); dr.drawFinish(tool); };
      const set = (kind, data) => { const s = ed.store.getState(), id = s.selectedIds[0], e = s.entities[id]; s.updateEntity(id, { data: { ...e.data, ...data } }); return e.kind === kind; };
      const t = ed.tools.getState();
      // open U, open V lined with stones, a covered drain, a sloped storm drain, an upright one
      for (const [kind, y, extra] of [['u', -12, {}], ['v', -6, { stone: true }], ['closed', -1, {}], ['storm', 8, { taper: true, base: 5, w: 11, d: 3.2 }], ['storm', 26, { taper: false, w: 9, d: 2.8, h: 0.6 }]]) {
        t.set({ drainKind: kind, drainW: W.DRAIN_DEFAULTS[kind].w, drainD: W.DRAIN_DEFAULTS[kind].d });
        lay('drain.draw', y);
        set('drain', extra);
      }
      for (const [plant, shape, y, trim] of [[0, 0, -15, 0.95], [2, 1, -17.5, 0.5], [3, 2, -20, 0.2]]) { t.set({ hedgePlant: plant, hedgeShape: shape }); lay('hedge.draw', y, -10, 10); set('hedge', { trim }); }
      ed.store.getState().setTool('select');
      ed.store.getState().select([]);
      await new Promise((r) => setTimeout(r, 5000));
      await window.__accra.idle(30000);
      const st = window.__accra.stats(), l = st.layers?.lines ?? st.stream?.lines ?? null;
      return { drains: tris(/^drains_/), masks: tris(/^drainmask_l/), hedges: tris(/^hedges_/), saved: [ed.host.worldEdits.data.drains?.length, ed.host.worldEdits.data.hedges?.length], layer: l };
    }, [o.x, o.y]);
    console.log(`drains: 5 drains and 3 hedges laid: drains ${r.drains} triangles, openings ${r.masks}, hedges ${r.hedges}; in world.json ${r.saved.join(' drains, ')} hedges; layer ${JSON.stringify(r.layer)}`);
    // picked and edited as every path is: a click on the V drain selects it and shows its nodes; a node dragged moves;
    // a hedge picked and deleted, then undone
    {
      await page.evaluate(async ([ox, oy]) => { window.__accra.look(ox, oy - 30, 14, 0, -38); await new Promise((r) => setTimeout(r, 1200)); await window.__accra.idle(20000); }, [o.x, o.y]);
      const scr = (x, y, up = 0) => page.evaluate(async ([x, y, up]) => { const h = window.__accra.editor.host, vr = (await import('/src/ui/viewport.ts')).viewRect, V = h.camera.position.constructor; const v = new V(x, h.terrain.heightAt(x, y) + up, -y).project(h.camera); return [vr.x + (v.x + 1) / 2 * vr.w, vr.y + (1 - v.y) / 2 * vr.h]; }, [x, y, up]);
      const st = () => page.evaluate(() => { const s = window.__accra.editor.store.getState(), e = s.entities[s.selectedIds[0] ?? '']; const n = window.__accra.editor.host.overlay.getObjectByName('editor_outline_handles');
        return { kind: e?.kind, name: e?.name, nodes: n?.visible ? n.geometry.attributes.position.count : 0, pts: Array.isArray(e?.data?.local) ? e.data.local.map((p) => p.map((v) => +v.toFixed(1))) : null, count: Object.values(s.entities).filter((x) => x.kind === 'hedge').length }; });
      const [vx, vy] = await scr(o.x + 6, o.y - 5.6);
      await page.mouse.click(vx, vy);
      await page.waitForTimeout(400);
      const picked = await st();
      const [nx, ny] = await scr(o.x + 12, o.y - 6);
      await page.mouse.move(nx, ny); await page.mouse.down(); await page.mouse.move(nx + 30, ny - 20, { steps: 6 }); await page.mouse.up();
      await page.waitForTimeout(400);
      const dragged = await st();
      const [hx, hy] = await scr(o.x + 5, o.y - 14.6, 0.6);
      await page.mouse.click(hx, hy);
      await page.waitForTimeout(300);
      const hedge = await st();
      await page.keyboard.press('Delete');
      await page.waitForTimeout(300);
      const gone = (await st()).count;
      await page.evaluate(() => window.__accra.editor.store.getState().undo());
      await page.waitForTimeout(300);
      const back = (await st()).count;
      console.log(`drains: a click on the V drain picks ${picked.kind} "${picked.name}" with ${picked.nodes} nodes; its end node dragged: ${JSON.stringify(picked.pts?.[2])} -> ${JSON.stringify(dragged.pts?.[2])}; a click on a hedge picks ${hedge.kind}; Delete: hedges ${hedge.count} -> ${gone}, undo -> ${back}`);
      await page.evaluate(() => window.__accra.editor.store.getState().select([]));
    }
    await shot('13-drains-eye');
    await page.evaluate(async ([ox, oy]) => { window.__accra.look(ox - 30, oy - 30, 22, 45, -32); await new Promise((r) => setTimeout(r, 1500)); await window.__accra.idle(20000); }, [o.x, o.y]);
    await shot('13-drains-above');
    await page.evaluate(async ([ox, oy]) => { window.__accra.look(ox + 4, oy + 1, 6, 0, -40); await new Promise((r) => setTimeout(r, 1500)); await window.__accra.idle(20000); }, [o.x, o.y]);
    await shot('13-drains-storm');
    await page.evaluate(async ([ox, oy]) => { window.__accra.look(ox - 4, oy - 22, 2.2, 10, -12); await new Promise((r) => setTimeout(r, 1500)); await window.__accra.idle(20000); }, [o.x, o.y]);
    await shot('13-hedges');
    // the small ones close: the open U (nearest), the V lined with stones, the covered drain
    await page.evaluate(async ([ox, oy]) => { window.__accra.look(ox - 3, oy - 14.5, 1.6, 15, -28); await new Promise((r) => setTimeout(r, 1500)); await window.__accra.idle(20000); }, [o.x, o.y]);
    await shot('13-drains-small');
    await page.evaluate(async ([ox, oy]) => { window.__accra.look(ox + 2, oy - 8.5, 1.4, -10, -35); await new Promise((r) => setTimeout(r, 1500)); await window.__accra.idle(20000); }, [o.x, o.y]);
    await shot('13-drains-v');
    // a road drawn with Clay's tools, given an open U drain on its left and a stone V on its right
    const rd = await page.evaluate(async ([ox, oy]) => {
      const ed = window.__accra.editor, W = await import('/src/data/worldEdits.ts'), D = await import('/src/editor/modules/drawnRoads.tsx');
      window.__accra.look(ox, oy - 70, 40, 0, -60);
      await new Promise((r) => setTimeout(r, 800));
      D.addRoadHere();
      const s = ed.store.getState(), id = s.selectedIds[0], e = s.entities[id];
      s.updateEntity(id, { data: { ...e.data, drains: { l: { ...W.DRAIN_DEFAULTS.u, gap: 0.1 }, r: { ...W.DRAIN_DEFAULTS.v, stone: true, gap: 0.4 } } } });
      await new Promise((r) => setTimeout(r, 4000));
      await window.__accra.idle(30000);
      const ds = (ed.host.worldEdits.data.drains ?? []).filter((d) => d.road);
      return { road: id, drains: ds.map((d) => `${d.road} ${d.kind} ${d.pts.length} points`), at: ds[0]?.pts[Math.floor(ds[0].pts.length / 2)] };
    }, [o.x, o.y]);
    console.log(`drains: a drawn road ${rd.road} given drains: ${rd.drains.join('; ')}`);
    if (rd.at) {
      await page.evaluate(async ([x, y]) => { window.__accra.editor.store.getState().select([]); window.__accra.look(x, y - 14, 5, 0, -22); await new Promise((r) => setTimeout(r, 1500)); await window.__accra.idle(20000); }, rd.at);
      await shot('13-road-drains');
      await page.evaluate(async ([x, y]) => { window.__accra.look(x + 2, y - 2, 30, 0, -89); await new Promise((r) => setTimeout(r, 1500)); await window.__accra.idle(20000); }, rd.at);
      await shot('13-road-drains-top');
    }
  }
  if (steps.has('sides')) {
    const o = { x: 3025, y: -6935 };
    const id = await page.evaluate(async ([ox, oy]) => {
      const ed = window.__accra.editor, D = await import('/src/editor/modules/drawnRoads.tsx');
      ed.store.getState().setTool('select');
      window.__accra.look(ox, oy - 70, 40, 0, -60);
      await new Promise((r) => setTimeout(r, 800));
      D.addRoadHere();
      const s = ed.store.getState(), id = s.selectedIds[0];
      (await import('/src/editor/vendor/sculptor/state/dockStore.ts')).revealDockTab('roads');
      await new Promise((r) => setTimeout(r, 2500));
      return id;
    }, [o.x, o.y]);
    const roadTris = () => page.evaluate(() => { let n = 0; window.__accra.editor.host.scene.getObjectByName('drawn_roads')?.traverse((m) => { if (m.isMesh && m.geometry?.index) n += m.geometry.index.count / 3; }); return n; });
    const trisClay = await roadTris();
    const group = (title) => page.locator('.panel-group').filter({ has: page.locator('.panel-group-label', { hasText: new RegExp(`^${title}$`) }) });
    const groups = await page.locator('.panel-group-label').allTextContents();
    console.log(`sides: road ${id}; panel groups: ${groups.join(' | ')}`);
    await shot('14-sides-panel-before');
    const right = group('Right'), left = group('Left');
    await right.locator('button[role=switch][aria-label="Drain"]').click();
    await right.locator('button[role=switch][aria-label="Plants"]').click();
    await page.waitForTimeout(400);
    const order0 = await right.locator('.side-order-row').allTextContents();
    await right.locator('.side-order-row[data-item=drain]').dragTo(right.locator('.side-order-row[data-item=footway]'));
    await page.waitForTimeout(400);
    const order1 = await right.locator('.side-order-row').allTextContents();
    await left.locator('button[role=switch][aria-label="Curb"]').click();
    await page.waitForTimeout(4000);
    const r = await page.evaluate(async (id) => {
      await window.__accra.idle(30000);
      const ed = window.__accra.editor, e = ed.store.getState().entities[id], w = ed.host.worldEdits.data;
      const drains = (w.drains ?? []).filter((d) => d.road?.startsWith(id)).map((d) => `${d.road} ${d.kind} h ${d.h} (${d.pts.length} points)`);
      let trees = 0;
      for (const b of Object.values(w.blocks)) trees += (b.plants?.added ?? []).filter((a) => a.id?.startsWith(`road:${id}`)).length;
      const sd = e.data.sides;
      return { sides: { r: { order: sd.r.order.filter((x) => sd.r.on[x]), on: sd.r.on }, l: { order: sd.l.order.filter((x) => sd.l.on[x]), on: sd.l.on } }, drains, trees,
        mid: (w.drains ?? []).find((d) => d.road?.startsWith(id))?.pts };
    }, id);
    console.log(`sides: Right's order ${order0.map((t) => t.replace(/[⋮\d]/g, '').trim()).join(' > ')} -> dragged: ${order1.map((t) => t.replace(/[⋮\d]/g, '').trim()).join(' > ')}`);
    console.log(`sides: kept: right ${r.sides.r.order.join(' > ')}, left ${r.sides.l.order.join(' > ')}; drains ${r.drains.join('; ')}; ${r.trees} trees`);
    // both sides as Clay had them (kerb, footway), now laid by the sides: the roads' mesh against Clay's own
    await page.evaluate(async (id) => {
      const ed = window.__accra.editor, s = ed.store.getState(), e = s.entities[id];
      s.updateEntity(id, { data: { ...e.data, sides: { l: { ...e.data.sides.l, on: { curb: true, footway: true, drain: false, plants: false }, order: ['curb', 'footway', 'drain', 'plants'] },
        r: { ...e.data.sides.r, on: { curb: true, footway: true, drain: false, plants: false }, order: ['curb', 'footway', 'drain', 'plants'] } } } });
      await new Promise((r) => setTimeout(r, 3000));
    }, id);
    console.log(`sides: the roads' mesh with a kerb and footway each side: Clay's ${trisClay} triangles, the sides' ${await roadTris()}`);
    // the worker's build of this road (run here on the page, the same code): with its sides, and as Clay's furniture
    const bt = await page.evaluate(async (id) => {
      const W = await import('/src/workers/drawnRoads.ts'), ed = window.__accra.editor, e = ed.store.getState().entities[id];
      const time = (ents) => { const t = []; for (let k = 0; k < 7; k++) { const a = performance.now(); W.buildDrawnRoads(ents, ed.host.terrain, []); t.push(performance.now() - a); } t.sort((x, y) => x - y); return t[3]; };
      const { sides: _s, ...clayData } = e.data;
      return { sides: time([e]), clay: time([{ ...e, data: clayData }]) };
    }, id);
    console.log(`sides: the road's build (median of 7): with its sides ${bt.sides.toFixed(1)} ms, Clay's own ${bt.clay.toFixed(1)} ms`);
    await page.evaluate(() => window.__accra.editor.store.getState().undo());
    await page.waitForTimeout(3000);
    await shot('14-sides-panel-after');
    if (r.mid) {
      const m = r.mid[Math.floor(r.mid.length / 2)];
      await page.evaluate(async ([x, y]) => { window.__accra.editor.store.getState().select([]); window.__accra.look(x, y, 26, 0, -89); await new Promise((r) => setTimeout(r, 2000)); await window.__accra.idle(20000); }, m);
      await shot('14-sides-top');
      await page.evaluate(async ([x, y]) => { window.__accra.look(x - 9, y - 7, 2.2, 50, -14); await new Promise((r) => setTimeout(r, 1500)); await window.__accra.idle(20000); }, m);
      await shot('14-sides-eye');
    }
  }
  if (steps.has('history') || steps.has('carpark')) {
    await page.evaluate(async () => {
      const ed = window.__accra.editor;
      ed.store.getState().setTool('select');
      ed.store.getState().select([]);
      window.__accra.look(3025, -7010, 70, 0, -42);
      await new Promise((r) => setTimeout(r, 2000));
      await window.__accra.idle(30000);
    });
  }
  const groundScr = (x, y) => page.evaluate(async ([x, y]) => { const h = window.__accra.editor.host, vr = (await import('/src/ui/viewport.ts')).viewRect, V = h.camera.position.constructor; const v = new V(x, h.terrain.heightAt(x, y), -y).project(h.camera); return [vr.x + (v.x + 1) / 2 * vr.w, vr.y + (1 - v.y) / 2 * vr.h]; }, [x, y]);
  if (steps.has('history')) {
    const drains = () => page.evaluate(async () => { const s = window.__accra.editor.store.getState(), L = await import('/src/editor/lines.ts'); return { past: s.past.length, future: s.future.length, rows: Object.values(s.entities).filter((e) => e.kind === 'drain').length, game: L.drawnDrains.size }; });
    const start = await drains();
    await page.evaluate(() => window.__accra.editor.store.getState().setTool('drain.draw'));
    for (let k = 0; k < 5; k++) {
      for (const x of [2990, 3030]) { const [sx, sy] = await groundScr(x, -6960 + k * 8); await page.mouse.click(sx, sy); await page.waitForTimeout(150); }
      await page.keyboard.press('Enter');
      await page.waitForTimeout(300);
    }
    await page.evaluate(() => window.__accra.editor.store.getState().setTool('select'));
    const drawn = await drains();
    await page.locator('button[aria-label="Undo history"]').click();
    await page.waitForTimeout(200);
    const rows = await page.locator('.hist-menu .hist-row .hist-label').allTextContents();
    await page.locator('.hist-menu .hist-row').nth(2).hover();
    await page.waitForTimeout(150);
    const marked = await page.locator('.hist-menu .hist-row.on').count(), foot = await page.locator('.hist-foot').textContent();
    await page.screenshot({ path: join(out, '15-undo-list.jpg'), type: 'jpeg', quality: 88, clip: { x: 700, y: 0, width: 900, height: 420 } });
    await page.locator('.hist-menu .hist-row').nth(2).click();
    await page.waitForTimeout(600);
    const undone = await drains(), menuGone = (await page.locator('.hist-menu').count()) === 0;
    await page.locator('button[aria-label="Redo history"]').click();
    await page.waitForTimeout(200);
    const redoRows = await page.locator('.hist-menu .hist-row .hist-label').allTextContents();
    await page.locator('.hist-menu .hist-row').nth(1).hover();
    await page.screenshot({ path: join(out, '15-redo-list.jpg'), type: 'jpeg', quality: 88, clip: { x: 700, y: 0, width: 900, height: 420 } });
    await page.locator('.hist-menu .hist-row').nth(1).click();
    await page.waitForTimeout(600);
    const redone = await drains();
    console.log(`history: ${drawn.rows - start.rows} drains drawn (history ${start.past} -> ${drawn.past}); the undo list, the last first: ${rows.slice(0, 6).join(' | ')}${rows.length > 6 ? ' | …' : ''} (${rows.length})`);
    console.log(`  the third pointed at: ${marked} marked, "${foot}"; clicked: drains ${drawn.rows} -> ${undone.rows} (the game's ${drawn.game} -> ${undone.game}), history ${drawn.past} -> ${undone.past}, redo ${drawn.future} -> ${undone.future}; the list closed: ${menuGone}`);
    console.log(`  the redo list, the next first: ${redoRows.join(' | ')}; its second clicked: drains ${redone.rows} (the game's ${redone.game}), history ${redone.past}, redo ${redone.future}`);
    // one jump of three against three undos, on the page (each redone after; median of 5)
    const t = await page.evaluate(async () => {
      const s = () => window.__accra.editor.store.getState(), one = [], three = [];
      for (let k = 0; k < 5; k++) {
        let a = performance.now(); s().undoSteps(3); one.push(performance.now() - a); s().redoSteps(3);
        a = performance.now(); s().undo(); s().undo(); s().undo(); three.push(performance.now() - a); s().redoSteps(3);
      }
      const med = (x) => x.sort((p, q) => p - q)[2];
      return { one: med(one), three: med(three) };
    });
    console.log(`  three steps back: one jump ${t.one.toFixed(2)} ms, three undos ${t.three.toFixed(2)} ms (the store and the game's sync, on the page)`);
    // (the drains drawn here go again)
    await page.evaluate((n) => { const s = window.__accra.editor.store.getState(); s.undoSteps(s.past.length - n); }, start.past);
    await page.waitForTimeout(800);
  }
  if (steps.has('cursors')) {
    const TOOLS = ['wall.draw', 'road.edit', 'spline.road', 'carpark.draw', 'spline.river', 'hedge.draw', 'drain.draw', 'place.powerline', 'area.draw', 'place.water', 'place.aquatic', 'place.settlement', 'place.vegetation', 'select', 'sculpt.raise'];
    const cur = await page.evaluate(async (tools) => {
      const s = window.__accra.editor.store.getState(), out = [];
      for (const t of tools) {
        s.setTool(t);
        await new Promise((r) => setTimeout(r, 80));
        const c = getComputedStyle(window.__accra.editor.host.canvas).cursor;
        out.push({ t, url: c.match(/url\("([^"]+)"\)/)?.[1] ?? null, hot: c.match(/\)\s+(\d+ \d+)/)?.[1] ?? null });
      }
      s.setTool('select');
      return out;
    }, TOOLS);
    for (const c of cur) console.log(`cursors: ${c.t.padEnd(17)} ${c.url ? `an image, hot spot ${c.hot}` : 'NO IMAGE'}`);
    // the sheet: each at its size and six times it, on light and dark ground, a red dot on the hot spot; and Kobina's SVG
    const his = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#000" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><g><path d="M5 21L1.041 1.692a.495.495 0 01.651-.651L18 6" /><g stroke-width="1.75"><path d="M18.222 17.667V21" /><path d="M13.778 17.667V21" /><path d="M16 14.333v3.334" /><path d="M18.222 11v3.333" /><path d="M11 17.667h10" /><path d="M11 14.333h10" /><path d="M13.778 11v3.333" /><rect x="11" y="11" width="10" height="10" rx="1.111" /></g></g></svg>');
    const sheet = await browser.newPage({ viewport: { width: 1500, height: 900 } });
    const cell = (label, url, hot, w) => `<div class="c"><div class="big" style="background-image:url('${url}');width:${w * 6}px;height:${w * 6}px">${hot ? `<i style="left:${hot[0] * 6 - 3}px;top:${hot[1] * 6 - 3}px"></i>` : ''}</div><div class="row"><img src="${url}"><img class="dk" src="${url}"><span>${label}</span></div></div>`;
    await sheet.setContent(`<!doctype html><style>body{margin:12px;font:12px system-ui;background:#fff;display:flex;flex-wrap:wrap;gap:14px}.c{width:178px}.big{position:relative;background:#7d8a6a no-repeat 0 0/100% 100%;image-rendering:auto;border:1px solid #ccc}.big i{position:absolute;width:6px;height:6px;border-radius:50%;background:#f22}.row{display:flex;gap:6px;align-items:center;margin-top:4px}.row img{background:#d8d2c4;padding:3px}.row img.dk{background:#2b2f36}</style>
      ${cell("Kobina's wall SVG (as sent)", his, [0, 0], 24)}${cur.filter((c) => c.url).map((c) => cell(c.t, c.url, c.hot?.split(' ').map(Number), 28)).join('')}`);
    await sheet.waitForTimeout(400);
    await sheet.screenshot({ path: join(out, '15-cursors.jpg'), type: 'jpeg', quality: 90, fullPage: true });
    await sheet.close();
    console.log('shot 15-cursors');
  }
  if (steps.has('carpark')) {
    await page.evaluate(() => { const h = window.__accra.editor.host, was = h.drawnRoads.onBuilt; window.__lastRoads = null; h.drawnRoads.onBuilt = (r) => { window.__lastRoads = r; was?.(r); }; });
    await page.evaluate(() => window.__accra.editor.store.getState().setTool('carpark.draw'));
    const C = [[2995, -6962], [3050, -6962], [3050, -6928], [3022, -6945], [2995, -6928]];
    for (const [x, y] of C) { const [sx, sy] = await groundScr(x, y); await page.mouse.click(sx, sy); await page.waitForTimeout(180); }
    await page.keyboard.press('Enter');
    await page.waitForTimeout(3500);
    const park = await page.evaluate(async () => {
      const s = window.__accra.editor.store.getState(), e = s.entities[s.selectedIds[0] ?? ''], m = await import('/src/editor/modules/carParks.ts');
      const r = window.__lastRoads, g = r?.report.graph.carParks.find((p) => p.id === e?.id);
      return e ? { kind: e.kind, primitive: e.data.primitive, corners: m.carParkCorners(e), turn: +(e.rotation[1] * 180 / Math.PI).toFixed(1), bays: g?.bays ?? null, status: s.status, handles: window.__accra.editor.host.overlay.getObjectByName('editor_outline_handles')?.visible ?? false } : null;
    });
    console.log(`carpark: 5 corners clicked (one inside the others): ${JSON.stringify(park)}`);
    await page.evaluate(() => window.__accra.editor.store.getState().setTool('select'));
    await page.waitForTimeout(300);
    await shot('15-carpark');
    // a corner dragged out 8 m east: taken; then dragged into the middle: not taken
    const drag = async (from, to) => { const [ax, ay] = await groundScr(...from), [bx, by] = await groundScr(...to); await page.mouse.move(ax, ay); await page.mouse.down(); await page.mouse.move(bx, by, { steps: 8 }); await page.mouse.up(); await page.waitForTimeout(500); };
    const corners = () => page.evaluate(async () => { const s = window.__accra.editor.store.getState(), e = s.entities[s.selectedIds[0] ?? ''], m = await import('/src/editor/modules/carParks.ts'); return e ? m.carParkCorners(e) : null; });
    const c0 = await corners();
    const ne = c0.reduce((b, p) => (p[0] + p[1] > b[0] + b[1] ? p : b));
    await drag(ne, [ne[0] + 8, ne[1]]);
    const c1 = await corners();
    const ne1 = c1.reduce((b, p) => (p[0] + p[1] > b[0] + b[1] ? p : b));
    await drag(ne1, [3022, -6950]);
    const c2 = await corners(), st = await page.evaluate(() => window.__accra.editor.store.getState().status);
    // (it follows the pointer while the outline stays convex, and stops at the last place it was)
    const cross = (q) => q.map((a, i) => { const b = q[(i + 1) % q.length], c = q[(i + 2) % q.length]; return (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]); });
    const cv = cross(c2), convexNow = cv.every((x) => x >= -1e-3) || cv.every((x) => x <= 1e-3);
    console.log(`  a corner dragged 8 m east: ${JSON.stringify(ne)} -> ${JSON.stringify(ne1)}; then dragged to the middle [3022,-6950]: its corners ${JSON.stringify(c2)}, convex: ${convexNow} ("${st}")`);
    await page.waitForTimeout(2500);
    const r2 = await page.evaluate(() => { const s = window.__accra.editor.store.getState(), e = s.entities[s.selectedIds[0] ?? '']; return window.__lastRoads?.report.graph.carParks.find((p) => p.id === e?.id)?.bays ?? null; });
    console.log(`  its bays after the drag: ${r2}`);
    // what the worker's build of the drawn roads takes with this car park (run here on the page, the same code; median of 7)
    const bt = await page.evaluate(async () => {
      const W = await import('/src/workers/drawnRoads.ts'), ed = window.__accra.editor, s = ed.store.getState(), e = s.entities[s.selectedIds[0]];
      const t = []; let tris = 0;
      for (let k = 0; k < 7; k++) { const a = performance.now(); const r = W.buildDrawnRoads([e], ed.host.terrain, []); t.push(performance.now() - a); tris = r.report?.stats?.triangles ?? tris; }
      t.sort((x, y) => x - y);
      return { ms: t[3], tris };
    });
    console.log(`  the car park's build (median of 7): ${bt.ms.toFixed(1)} ms`);
    await page.evaluate(async () => { const s = window.__accra.editor.store.getState(), e = s.entities[s.selectedIds[0]]; window.__accra.look(e.position[0], -e.position[2], 45, 0, -89); await new Promise((r) => setTimeout(r, 2500)); await window.__accra.idle(20000); });
    await shot('15-carpark-top');
  }
  if (steps.has('groups')) {
    await page.evaluate(() => { const s = window.__accra.editor.store.getState(); s.setTool('select'); s.select([]); });
    const groups = await page.evaluate(() => [...document.querySelectorAll('.toolbar .tool-group-btn')].map((g) => /(?:^|\. )([^.]+): hold, or the corner/.exec(g.querySelector('button.tool').dataset.tipHint ?? '')?.[1] ?? ''));
    for (let i = 0; i < groups.length; i++) {
      const g = page.locator('.toolbar .tool-group-btn').nth(i);
      await g.locator('.tgb-tri').click();
      await page.waitForTimeout(150);
      const items = await g.locator('.tgb-item').evaluateAll((els) => els.map((e) => (e.dataset.tip ?? '') + (e.classList.contains('tgb-off') ? ' (greyed)' : '')));
      console.log(`groups: ${groups[i]}: ${items.join(', ')}`);
      if (groups[i] === 'Plants') await page.screenshot({ path: join(out, '17-toolbar-plants.jpg'), type: 'jpeg', quality: 88, clip: { x: 300, y: 0, width: 900, height: 230 } });
      await page.keyboard.press('Escape');
      await page.waitForTimeout(100);
    }
    const singles = await page.evaluate(() => [...document.querySelectorAll('.toolbar .tool-group')].slice(2, 3).flatMap((grp) => [...grp.children].map((c) => (c.classList.contains('tool-group-btn') ? `[${/(?:^|\. )([^.]+): hold, or the corner/.exec(c.querySelector('button.tool').dataset.tipHint ?? '')?.[1] ?? ''}]` : c.dataset.tip))));
    console.log(`groups: the place tools, in order: ${singles.join(' | ')}`);
    await page.screenshot({ path: join(out, '17-toolbar.jpg'), type: 'jpeg', quality: 88, clip: { x: 0, y: 0, width: 1600, height: 50 } });
  }
  if (steps.has('clear')) {
    const hist = () => page.evaluate(() => { const s = window.__accra.editor.store.getState(); return { past: s.past.length, future: s.future.length, rows: Object.keys(s.entities).length }; });
    await page.evaluate(() => { const s = window.__accra.editor.store.getState(); for (let k = 0; k < 6; k++) s.pushHistory(`Test step ${k + 1}`); s.undoSteps(2); });
    const h0 = await hist();
    await page.locator('button[aria-label="Redo history"]').click();
    const redoBtns = await page.locator('.hist-menu .hist-clear-btn').allTextContents();
    await page.locator('.hist-menu .hist-clear-btn').nth(0).click();
    const asked = await page.locator('.hist-menu .hist-clear-btn').nth(0).textContent(), h1 = await hist();
    await page.screenshot({ path: join(out, '17-clear-sure.jpg'), type: 'jpeg', quality: 88, clip: { x: 700, y: 0, width: 900, height: 300 } });
    await page.locator('.hist-menu .hist-clear-btn').nth(0).click();
    await page.waitForTimeout(200);
    const h2 = await hist(), closed = (await page.locator('.hist-menu').count()) === 0;
    await page.locator('button[aria-label="Undo history"]').click();
    await page.locator('.hist-menu .hist-clear-btn').nth(1).click();
    await page.locator('.hist-menu .hist-clear-btn').nth(1).click();
    await page.waitForTimeout(200);
    const h3 = await hist(), undoOff = await page.locator('button[aria-label="Undo history"]').isDisabled();
    console.log(`clear: history ${JSON.stringify(h0)}; the redo list's buttons: ${redoBtns.join(' | ')}`);
    console.log(`  one click on "Clear redo history": "${asked}", nothing cleared ${JSON.stringify(h1)}; a second: ${JSON.stringify(h2)}, the list closed: ${closed}`);
    console.log(`  "Clear all" twice from the undo list: ${JSON.stringify(h3)} (the scene's rows the same: ${h3.rows === h0.rows}); undo's chevron greyed: ${undoOff}`);
  }
  if (steps.has('feather')) {
    const X = 3025, Y = -6945, combos = (args.combos ?? '0:0,0:0.5,0.7:0,0.7:0.5,1:0,1:0.5').split(',').map((c) => c.split(':').map(Number));
    await page.evaluate(async ([x, y]) => {
      const ed = window.__accra.editor;
      ed.store.getState().setTool('select'); ed.store.getState().select([]);
      window.__accra.look(x, y, 90, 0, -89.5);
      await new Promise((r) => setTimeout(r, 2500));
      await window.__accra.idle(30000);
    }, [X, Y]);
    // the rise along a line east from the middle: from the heights, and as drawn (the same pixels picked before and after)
    const probe = () => page.evaluate(async ([X, Y]) => {
      const h = window.__accra.editor.host, vr = (await import('/src/ui/viewport.ts')).viewRect, V = h.camera.position.constructor;
      const lat = [], drawn = [];
      for (let d = 0; d <= 26; d += 0.25) lat.push(h.terrain.heightAt(X + d, Y));
      for (let d = 0; d <= 26; d += 0.25) {
        const v = new V(X + d, h.terrain.heightAt(X + d, Y), -Y).project(h.camera);
        const p = h.pick(vr.x + (v.x + 1) / 2 * vr.w, vr.y + (1 - v.y) / 2 * vr.h);
        drawn.push(p ? [p.x - X, p.y] : null);
      }
      return { lat, drawn };
    }, [X, Y]);
    const width = (rise, at) => {
      const top = Math.max(...rise), hi = 0.9 * top, lo = 0.1 * top;
      const cross = (lvl) => { for (let i = 1; i < rise.length; i++) if (rise[i - 1] >= lvl && rise[i] < lvl) return at[i - 1] + (at[i] - at[i - 1]) * (rise[i - 1] - lvl) / (rise[i - 1] - rise[i]); return NaN; };
      return { top, w: cross(lo) - cross(hi), at90: cross(hi), at10: cross(lo) };
    };
    const rows = [];
    for (const [fo, sm] of combos) {
      const before = await probe();
      await page.evaluate(async ([fo, sm, X, Y]) => {
        const ed = window.__accra.editor, s = ed.store.getState();
        s.setTool('sculpt.raise'); s.setBrush({ radius: 12, strength: 3, falloff: fo }); ed.tools.getState().set({ sculptSmooth: sm });
        const st = (await import('/src/editor/extensions.ts')).strokeToolFor('sculpt.raise');
        st.begin({ x: X, z: -Y }); st.end();
        await new Promise((r) => setTimeout(r, 1800));
        await window.__accra.idle(20000);
      }, [fo, sm, X, Y]);
      const after = await probe();
      const d = after.lat.map((_, i) => i * 0.25), lat = width(after.lat.map((v, i) => v - before.lat[i]), d);
      // (as drawn: the same pixels before and after; where the ray met the ground after)
      const dr = after.drawn.map((p, i) => (p && before.drawn[i] ? [p[0], p[1] - before.drawn[i][1]] : null)).filter(Boolean);
      const drawn = width(dr.map((p) => p[1]), dr.map((p) => p[0]));
      rows.push({ fo, sm, lat, drawn });
      if (args.shots) {
        // (from the side and a little above, then back over it)
        await page.evaluate(async ([x, y]) => { window.__accra.look(x - 26, y - 26, 9, 45, -14); await new Promise((r) => setTimeout(r, 1500)); await window.__accra.idle(20000); }, [X, Y]);
        await shot(`16-feather-${fo}-smooth-${sm}`);
        await page.evaluate(async ([x, y]) => { window.__accra.look(x, y, 90, 0, -89.5); await new Promise((r) => setTimeout(r, 1500)); await window.__accra.idle(20000); }, [X, Y]);
      }
      await page.evaluate(async () => { window.__accra.editor.store.getState().undo(); await new Promise((r) => setTimeout(r, 1500)); await window.__accra.idle(20000); });
    }
    console.log('feather: one raise of 3 m, radius 12 m: the edge from 90% of the raise down to 10% (m), heights | as drawn');
    for (const r of rows) console.log(`  falloff ${r.fo}, smoothness ${r.sm}: middle ${r.lat.top.toFixed(2)} m; edge ${r.lat.w.toFixed(1)} m (${r.lat.at90.toFixed(1)} to ${r.lat.at10.toFixed(1)}) | drawn ${r.drawn.w.toFixed(1)} m (${r.drawn.at90.toFixed(1)} to ${r.drawn.at10.toFixed(1)})`);
  }
} finally {
  await browser.close();
  console.log(errors.length ? `${errors.length} console errors` : 'no console errors');
}
