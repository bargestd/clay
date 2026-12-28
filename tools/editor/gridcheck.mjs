// Lines of steel towers in the editor (27 Dec 2026), worked the way he works, on the real GPU against a dev server:
//   draw     the Power Line tool set to "Low and narrow, 33 kV": three clicks give a line of towers, drawn by the grid
//   pick     a click on a tower, and one on a wire between two, pick the line
//   kind     its kind changed, one tower given its own (a terminal), both seen in what is drawn; undone and redone
//   nodes    a node added keeps the terminal on its own tower
//   street   a timber street line made steel: respaced and drawn by the grid; undone, timber again
//   gone     deleted: no towers left, nothing solid left
// Nothing is saved: a fresh profile, and the world file's address is shut.
//   node tools/editor/gridcheck.mjs [--base=http://localhost:5271/] [--at=5.6120,-0.2560]
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { ROOT, launchGpuBrowser } from '../lib.mjs';

const args = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => { const [k, v] = a.slice(2).split('='); return [k, v ?? '1']; }));
const base = args.base ?? 'http://localhost:5271/', out = join(ROOT, 'docs/screens/look/grid-editor');
await mkdir(out, { recursive: true });
const browser = await launchGpuBrowser().catch(() => chromium.launch({ headless: true, channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] }));
const errors = [], fail = [], MOD = process.platform === 'darwin' ? 'Meta' : 'Control';
const T0 = Date.now(), mark = (w) => console.log(`  ${((Date.now() - T0) / 1000).toFixed(0)} s ${w}`);
const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) fail.push(what); };
try {
  const page = await browser.newPage({ viewport: { width: 1600, height: 960 }, deviceScaleFactor: 1 });
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 300)); });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route(/\/__/, (r) => (r.request().method() === 'GET' ? r.continue() : r.abort()));
  await page.goto(`${base}?q=high&qset=sounds:0,engineVoices:0,sfxVoices:0#@${args.at ?? '5.6120,-0.2560'},300,20,-50`);
  await page.waitForFunction(() => window.__accra?.editor, null, { timeout: 45000, polling: 250 });
  mark('the editor is up');
  await page.evaluate(() => window.__accra.idle(20000));
  mark('settled');
  await page.keyboard.press('KeyT');
  await page.waitForTimeout(1000);
  const st = (f, a) => page.evaluate(f, a);
  const shot = (n) => page.screenshot({ path: join(out, n + '.jpg'), type: 'jpeg', quality: 85 });
  const undo = async (key = `${MOD}+KeyZ`) => { await page.keyboard.press(key); await page.waitForTimeout(900); };
  /** the line as saved, and as the grid drew it */
  const line = (id) => st(async (id) => {
    const m = await import('/src/editor/modules/powerLines.tsx'), s = window.__accra.editor.store.getState(), e = s.entities[id], pl = await window.__accra.powerLines();
    return { rec: e ? m.recOf(e) : null, told: e ? m.towersTold(e) : pl.grid?.told(id.replace(/^pwr:/, '')) ?? null, solid: pl.grid ? pl.grid.solid().length : 0 };
  }, id);
  const until = async (id, ok) => { let l; for (let i = 0; i < 40; i++) { l = await line(id); if (ok(l)) return l; await page.waitForTimeout(150); } return l; };
  const sel = () => st(() => window.__accra.editor.store.getState().selectedIds.slice());
  const none = () => st(() => window.__accra.editor.store.getState().select([]));
  const toScreen = (x, y, up) => st(([x, y, up]) => {
    const host = window.__accra.editor.host, cam = host.camera; cam.updateMatrixWorld();
    const v = cam.position.clone().set(x, host.terrain.heightAt(x, y) + up, -y).project(cam), r = host.renderer.domElement.getBoundingClientRect();
    return [r.left + ((v.x + 1) / 2) * r.width, r.top + ((1 - v.y) / 2) * r.height];
  }, [x, y, up]);
  const draw = (kind, P) => st(async ([kind, P]) => {
    const d = await import('/src/editor/draw.ts'), t = await import('/src/editor/tools.ts'), s = window.__accra.editor.store;
    s.getState().setTool('place.powerline'); t.useTools.getState().set({ lineKind: kind });
    for (const [x, y] of P) d.drawClick('place.powerline', x, y);
    const had = new Set(Object.keys(s.getState().entities));
    d.drawFinish('place.powerline'); s.getState().setTool('select');
    return Object.keys(s.getState().entities).find((k) => !had.has(k)) ?? '';
  }, [kind, P]);
  const patch = (id, data, label) => st(([id, data, label]) => { const s = window.__accra.editor.store.getState(); s.pushHistory(label); s.updateEntity(id, { data: { ...s.entities[id].data, ...data } }); }, [id, data, label]);

  const c = await st((at) => { const p = window.__accra.editor.host.frame.toLocal(...at); return [p.x, p.y]; }, (args.at ?? '5.6120,-0.2560').split(',').map(Number));
  // draw
  mark('drawing');
  const solid0 = await st(async () => (await window.__accra.powerLines()).grid?.solid().length ?? 0);
  const id = await draw('low', [[c[0] - 160, c[1]], [c[0], c[1]], [c[0] + 160, c[1] + 40]]);
  let l = await until(id, (l) => l.told?.heights.length === 3);
  check(id.startsWith('pwr:') && l.rec?.pole === 'pylon' && l.rec.grid?.tower === 'low' && l.rec.grid.kv === 33 && l.told?.heights.length === 3, `drawn: ${l.rec?.pts.length} towers, ${l.told?.heights} m, wires ${l.told?.clear.map((v) => v.toFixed(1))} m up`);
  const solid = l.solid - solid0;
  check(solid > 0, `solid: ${solid} numbers for the physics`);
  // pick
  await st(([x, y]) => window.__accra.look(x, y - 95, 34, 0, -12), c);
  await st(() => window.__accra.idle(15000)); await page.waitForTimeout(1000);
  console.log('  the ray at it:', await st(async ([x, y]) => { const pl = await window.__accra.powerLines(), h = window.__accra.editor.host, o = h.camera.position, out = []; for (const up of [2, 6, 10, 14, 18]) out.push(up + ' m ' + JSON.stringify(pl.grid.lineAt({ origin: o.clone(), direction: o.clone().set(x, h.terrain.heightAt(x, y) + up, -y).sub(o).normalize() }))); return out.join(' | '); }, c));
  await none();
  await page.mouse.click(...(await toScreen(c[0], c[1], 14)));
  check((await sel())[0] === id, `a click on a tower picks the line (${await sel()})`);
  await page.waitForTimeout(500); await shot('1-picked');
  const text = await st(() => document.body.innerText);
  check(/Low and narrow, 33 kV/.test(text) && /Two wires a phase/.test(text), 'Properties show the kind and the wires');
  // the wire itself: found by casting at the lowest of the span, the way the editor picks
  const wire = await st(async ([x, y]) => {
    const pl = await window.__accra.powerLines(), cam = window.__accra.editor.host.camera, g = window.__accra.editor.host.terrain.heightAt(x - 40, y);
    for (let h = 6; h < 20; h += 0.05) { const o = cam.position, d = o.clone().set(x - 40, g + h, -y).sub(o).normalize(), r = pl.grid.lineAt({ origin: o.clone(), direction: d }); if (r) return { h, id: r.id }; }
    return null;
  }, c);
  check(!!wire && `pwr:${wire.id}` === id, `a wire can be picked (${wire ? wire.h.toFixed(1) + ' m up' : 'none found'})`);
  if (wire) { await none(); await page.mouse.click(...(await toScreen(c[0] - 40, c[1], wire.h))); await page.waitForTimeout(500); check((await sel())[0] === id, `a click on a wire picks the line (${await sel()})`); }
  // kind, and one tower's own
  await patch(id, { grid: { ...l.rec.grid, own: { 0: { tower: 'terminal' } } } }, 'Tower');
  let k = await until(id, (n) => n.told && n.told.heights[0] !== l.told.heights[0]);
  check(k.told.heights[0] !== l.told.heights[0] && k.told.heights[1] === l.told.heights[1], `the first made a terminal: ${k.told.heights}`);
  await undo(); k = await until(id, (n) => n.told?.heights[0] === l.told.heights[0]);
  check(!k.rec.grid.own && k.told.heights[0] === l.told.heights[0], `undone: ${k.told.heights}`);
  await undo(`${MOD}+Shift+KeyZ`); k = await until(id, (n) => n.told && n.told.heights[0] !== l.told.heights[0]);
  check(k.rec.grid.own?.[0]?.tower === 'terminal', 'redone');
  // a node put in before the terminal's end keeps it on its tower
  await st(async (id) => { const d = await import('/src/editor/draw.ts'), s = window.__accra.editor.store.getState(), e = s.entities[id], o = d.outlineOf(e), q = o.q.map((p) => [...p]); s.pushHistory('Node'); o.owner.set(e, [[q[0][0] - 120, q[0][1]], ...q], []); }, id).catch((e) => console.log('  (node: ' + e.message.split('\n')[0] + ')'));
  k = await until(id, (n) => n.told?.heights.length === 4);
  check(k.rec.pts.length === 4 && k.rec.grid.own?.[1]?.tower === 'terminal' && !k.rec.grid.own?.[0], `a node added in front: the terminal stays on its tower (${JSON.stringify(k.rec.grid.own)})`);
  check(await st((id) => window.__accra.editor.store.getState().entities[id].data.interval, id) === 170, 'its spacing is its kind\'s, 170 m');
  await shot('2-own');
  // the record out and in again, as Save and a reload do
  const same = await st(async (id) => { const m = await import('/src/editor/modules/powerLines.tsx'), r = m.recOf(window.__accra.editor.store.getState().entities[id]); return JSON.stringify(window.__accra.editor.host.worldEdits.data.powerLines?.find((x) => x.id === r.id)?.grid) === JSON.stringify(r.grid); }, id);
  check(same, 'what would be saved has the towers\' settings');
  // a street line made steel
  const wood = await draw('poles', [[c[0] - 200, c[1] - 60], [c[0] + 200, c[1] - 60]]);
  let w = await line(wood); const n0 = w.rec.pts.length;
  await st((id) => window.__accra.editor.store.getState().select([id]), wood); await page.waitForTimeout(500);
  const picked = await page.evaluate(() => { const s = [...document.querySelectorAll('select')].find((s) => [...s.options].some((o) => o.value === 'pylon')); if (!s) return false; Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(s, 'pylon'); s.dispatchEvent(new Event('change', { bubbles: true })); return true; });
  if (!picked) console.log('  (no plain select for Pole in Properties)');
  w = await until(wood, (n) => n.told);
  check(w.rec.pole === 'pylon' && w.rec.pts.length < n0 && w.told?.heights.length === w.rec.pts.length, `${n0} timber poles made ${w.rec.pts.length} towers (${w.told?.heights})`);
  await undo(); w = await until(wood, (n) => !n.told);
  check(w.rec.pole === 'wood' && w.rec.pts.length === n0 && !w.told, `undone: ${w.rec.pts.length} ${w.rec.pole} poles`);
  // gone
  await st((id) => window.__accra.editor.store.getState().select([id]), id); await page.keyboard.press('Delete'); await page.waitForTimeout(900);
  k = await line(id);
  check(!k.rec && !k.told && k.solid === solid0, `deleted: no towers, nothing solid left of it (${k.solid - solid0})`);
} catch (e) { fail.push(String(e)); console.log('FAIL', e.message); }
await browser.close();
for (const e of [...new Set(errors)].filter((e) => !/ERR_FAILED|ERR_ABORTED|favicon/.test(e)).slice(0, 8)) console.log('page error:', e);
console.log(fail.length ? `${fail.length} failed` : 'all passed');
process.exit(fail.length ? 1 : 0);
