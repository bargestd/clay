// Substations in the editor (27 Dec 2026), worked the way he works, on the real GPU against a dev server:
//   place    the Substation tool's click: the yard, with its walls, gate and gravel filed under it
//   part     a click picks it whole, a second click on a breaker picks that part; dragged along the ground, taken out, undone
//   move     moved and turned whole: its walls and gate go with it; hidden, so are they
//   copy     Duplicate copies it with its walls, each under its own; deleted, nothing solid is left
// Nothing is saved: a fresh profile, and the world file's address is shut.
//   node tools/editor/yardcheck.mjs [--base=http://localhost:5271/] [--at=5.6120,-0.2560]
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { ROOT, launchGpuBrowser } from '../lib.mjs';

const args = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => { const [k, v] = a.slice(2).split('='); return [k, v ?? '1']; }));
const base = args.base ?? 'http://localhost:5271/', at = args.at ?? '5.6120,-0.2560', out = join(ROOT, 'docs/screens/look/grid-editor');
await mkdir(out, { recursive: true });
const browser = await launchGpuBrowser().catch(() => chromium.launch({ headless: true, channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] }));
const errors = [], fail = [], MOD = process.platform === 'darwin' ? 'Meta' : 'Control', T0 = Date.now();
const mark = (w) => console.log(`  ${((Date.now() - T0) / 1000).toFixed(0)} s ${w}`);
const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) fail.push(what); };
const near = (a, b, e = 0.06) => a.length === b.length && a.every((v, i) => Math.abs(v - b[i]) < e);
try {
  const page = await browser.newPage({ viewport: { width: 1600, height: 960 }, deviceScaleFactor: 1 });
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 300)); });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route(/\/__/, (r) => (r.request().method() === 'GET' ? r.continue() : r.abort()));
  await page.goto(`${base}?q=high&qset=sounds:0,engineVoices:0,sfxVoices:0#@${at},120,20,-50`);
  await page.waitForFunction(() => window.__accra?.editor, null, { timeout: 45000, polling: 250 });
  await page.evaluate(() => window.__accra.idle(6000));
  mark('settled');
  await page.keyboard.press('KeyT'); await page.waitForTimeout(1000);
  const st = (f, a) => page.evaluate(f, a);
  const undo = async (key = `${MOD}+KeyZ`) => { await page.keyboard.press(key); await page.waitForTimeout(700); };
  const shot = (n) => page.screenshot({ path: join(out, n + '.jpg'), type: 'jpeg', quality: 85 });
  const c = await st((p) => { const v = window.__accra.editor.host.frame.toLocal(...p); return [v.x, v.y]; }, at.split(',').map(Number));
  /** the yard's row, what is under it as the game keeps it, and what the grid drew */
  const read = (id) => st(async (id) => {
    const s = window.__accra.editor.store.getState(), d = window.__accra.editor.host.worldEdits.data, g = await (await window.__accra.powerLines()).steelGrid(), m = await import('/src/editor/modules/substations.tsx');
    const rid = id.replace(/^sub:/, ''), of = (k) => Object.values(d.blocks).flatMap((b) => b[k]?.added ?? []).filter((r) => r.yard === rid);
    return { rec: d.substations?.find((r) => r.id === rid) ?? null, walls: of('walls'), gates: of('gates'), ground: of('surfaces'), things: g.things(rid), box: [...g.boxOf(rid)], solid: g.solid().length, kids: Object.values(s.entities).filter((e) => e.parentId === id).length, part: m.useYards.getState().part, sel: s.selectedIds };
  }, id);
  const until = async (id, ok) => { let r; for (let i = 0; i < 30; i++) { r = await read(id); if (ok(r)) return r; await page.waitForTimeout(150); } return r; };
  const toScreen = (x, y, up) => st(([x, y, up]) => {
    const h = window.__accra.editor.host, cam = h.camera; cam.updateMatrixWorld();
    const v = cam.position.clone().set(x, h.terrain.heightAt(x, y) + up, -y).project(cam), r = h.renderer.domElement.getBoundingClientRect();
    return [r.left + ((v.x + 1) / 2) * r.width, r.top + ((1 - v.y) / 2) * r.height];
  }, [x, y, up]);
  const solid0 = (await read('sub:none')).solid;
  // place
  await st(async (c) => { const t = await import('/src/editor/tools.ts'), s = window.__accra.editor.store.getState(); t.useTools.getState().set({ yardKind: 'street' }); window.__accra.look(c[0], c[1] - 60, 45, 0, -38); s.setTool('place.substation'); }, c);
  await st(() => window.__accra.idle(8000)); await page.waitForTimeout(600);
  await page.mouse.click(...(await toScreen(c[0], c[1], 0))); await page.waitForTimeout(800);
  // (the first one goes down when the grid has loaded: waited for, not looked for once)
  const newest = () => st(() => Object.values(window.__accra.editor.store.getState().entities).filter((e) => e.kind === 'substation' && !e.id.includes('tabora')).pop()?.id ?? '');
  let id = ''; for (let i = 0; i < 60 && !(id = await newest()); i++) await page.waitForTimeout(250);
  await st(() => window.__accra.editor.store.getState().setTool('select'));
  let y = await until(id, (r) => r.things.length > 0);
  if (!y.rec) { console.log('  status:', await st(() => { const s = window.__accra.editor.store.getState(); return `${s.status} · ${s.selectedIds} · tool ${s.activeTool}`; })); await shot('y0-not-placed'); }
  check(!!y.rec && y.rec.kv === 33 && y.things.length > 10, `placed by a click: ${y.things.length} things, record ${JSON.stringify(y.rec)}`);
  check(y.walls.length >= 1 && y.gates.length === 1 && y.ground.length === 1 && y.kids === y.walls.length + 2, `with ${y.walls.length} wall, ${y.gates.length} gate, ${y.ground.length} ground, all filed under it (${y.kids})`);
  check(y.solid > solid0, `solid: ${y.solid - solid0} numbers for the physics`);
  await st(() => window.__accra.idle(8000)); await shot('y1-placed');
  // pick it, then a part of it: the thing a ray at its middle meets first
  await st(() => window.__accra.editor.store.getState().select([])); await page.waitForTimeout(700);
  const spot = await st(async (id) => {
    const h = window.__accra.editor.host, g = await (await window.__accra.powerLines()).steelGrid(), cam = h.camera, r = h.renderer.domElement.getBoundingClientRect(), rid = id.replace(/^sub:/, ''); cam.updateMatrixWorld();
    for (const t of g.things(rid)) {
      if (t.part % 32 === 20) continue;
      const b = g.boxOf(rid, t.part); if (!b.length) continue;
      const m = cam.position.clone().set((b[0] + b[3]) / 2, (b[1] + b[4]) / 2, (b[2] + b[5]) / 2), hit = g.yardAt({ origin: cam.position.clone(), direction: m.clone().sub(cam.position).normalize() });
      if (hit?.id !== rid || hit.part !== t.part) continue;
      const v = m.project(cam), x = r.left + ((v.x + 1) / 2) * r.width, yy = r.top + ((1 - v.y) / 2) * r.height;
      if (document.elementFromPoint(x, yy) === h.renderer.domElement) return { x, y: yy, part: t.part, at: [t.x, t.y] };
    }
    return null;
  }, id);
  check(!!spot, `a part to click (${JSON.stringify(spot)})`);
  await page.mouse.click(spot.x, spot.y); await page.waitForTimeout(700);
  y = await read(id); check(y.sel[0] === id && y.part === -1, `a click picks it whole (${y.sel}, part ${y.part})`);
  await page.mouse.click(spot.x, spot.y); await page.waitForTimeout(400);
  y = await read(id); check(y.sel[0] === id && y.part === spot.part, `a second click picks the part (${y.part})`);
  check(/Take it out/.test(await st(() => document.body.innerText)), 'Properties show the part'); await shot('y2-part');
  // drag it
  const where = (r) => { const t = r.things.find((t) => t.part === spot.part); return t ? [t.x, t.y] : []; };
  await page.mouse.move(spot.x, spot.y); await page.mouse.down(); for (let i = 1; i <= 8; i++) await page.mouse.move(spot.x + i * 8, spot.y); await page.mouse.up();
  y = await until(id, (r) => r.rec.own?.[spot.part]); const now = where(y);
  check(!!y.rec.own?.[spot.part] && now[0] - spot.at[0] > 1 && Math.abs(now[1] - spot.at[1]) < 1.5, `dragged right: ${spot.at.map((v) => v.toFixed(1))} to ${now.map((v) => v.toFixed(1))}`);
  await undo(); y = await until(id, (r) => !r.rec.own); check(!y.rec.own && near(where(y), spot.at), 'one undo puts it back');
  await st(async ([id, part]) => (await import('/src/editor/modules/substations.tsx')).setPart(id, part, { hidden: true }), [id, spot.part]);
  y = await until(id, (r) => !where(r).length); check(!where(y).length, 'taken out: gone'); await undo(); y = await until(id, (r) => where(r).length); check(where(y).length === 2, 'and back with an undo');
  // move and turn whole
  const w0 = y.walls[0].pts, g0 = y.gates[0], p0 = y.rec.at;
  await st((id) => { const s = window.__accra.editor.store.getState(), e = s.entities[id]; s.pushHistory('Move'); s.updateEntity(id, { position: [e.position[0] + 12, e.position[1], e.position[2] - 5], rotation: [0, Math.PI / 2, 0] }); }, id);
  y = await until(id, (r) => r.rec.turn_deg === 90 && r.walls[0].pts[0][0] !== w0[0][0]); await page.waitForTimeout(300); y = await read(id);
  const turned = ([x, yy]) => [p0[0] + 12 - (yy - p0[1]), p0[1] + 5 + (x - p0[0])];
  check(y.walls[0].pts.every((p, i) => near(p, turned(w0[i]))), `moved and turned: its wall went with it (${y.walls[0].pts[0]} for ${turned(w0[0]).map((v) => v.toFixed(2))})`);
  check(near([y.gates[0].x, y.gates[0].y], turned([g0.x, g0.y])) && Math.abs((((y.gates[0].hd - g0.hd + 90) % 360) + 540) % 360 - 180) < 0.6, `and its gate (heading ${g0.hd} to ${y.gates[0].hd})`);
  await undo(); y = await until(id, (r) => !r.rec.turn_deg); await page.waitForTimeout(300); y = await read(id); check(near(y.walls[0].pts[0], w0[0]) && near(y.rec.at, p0), 'undone');
  // hidden
  await st((id) => { const s = window.__accra.editor.store.getState(); s.pushHistory('Hide'); s.updateEntity(id, { visible: false }); }, id);
  y = await until(id, (r) => r.rec.hidden && r.walls[0].hidden); check(y.rec.hidden && y.walls.every((w) => w.hidden) && y.gates[0].hidden && y.ground[0].hidden && y.solid === solid0, 'hidden: so are its walls, gate and ground, and nothing solid'); await undo();
  await until(id, (r) => !r.rec.hidden);
  // walls laid again, a thing added
  await st(async (id) => { const m = await import('/src/editor/modules/substations.tsx'), s = window.__accra.editor.store.getState(); m.wallAgain(s.entities[id], 'mesh'); m.addThing(id, 16); }, id);
  y = await until(id, (r) => r.rec.added && r.walls.some((w) => w.mat === 12)); check(y.walls.length === 1 && y.walls[0].mat === 12 && y.gates.length === 0 && y.rec.added.length === 1 && y.things.some((t) => t.part % 32 === 21), 'a mesh fence in place of its wall, a thing added'); await undo(); await undo();
  y = await until(id, (r) => !r.rec.added && r.gates.length === 1); check(y.gates.length === 1 && !y.rec.added, 'both undone');
  // copy, delete
  await st((id) => window.__accra.editor.store.getState().duplicateEntities([id]), id); await page.waitForTimeout(900);
  const copy = await st(() => window.__accra.editor.store.getState().selectedIds[0]); const k = await until(copy, (r) => r.things.length);
  check(copy !== id && k.things.length === y.things.length && k.walls.length === y.walls.length && k.gates.length === 1 && k.ground.length === 1, `copied with its own walls and gate (${copy}: ${k.walls.length}, ${k.gates.length})`);
  y = await read(id); check(y.walls.length === 1 && y.gates.length === 1, 'the first keeps its own');
  for (const i of [copy, id]) { await st((i) => window.__accra.editor.store.getState().removeEntities([i]), i); await page.waitForTimeout(500); }
  y = await until(id, (r) => r.solid === solid0); const k2 = await read(copy);
  check(!y.rec && !k2.rec && !y.walls.length && !y.gates.length && !y.ground.length && !k2.walls.length && y.solid === solid0, `deleted: nothing left (${y.solid - solid0} solid)`);
} catch (e) { fail.push(String(e)); console.log('FAIL', e.message); }
await browser.close();
for (const e of [...new Set(errors)].filter((e) => !/ERR_FAILED|ERR_ABORTED|favicon/.test(e)).slice(0, 8)) console.log('page error:', e);
mark(fail.length ? `${fail.length} failed` : 'all passed');
process.exit(fail.length ? 1 : 0);
