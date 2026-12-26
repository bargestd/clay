// The ground selection and its mask (src/editor/selection.tsx, src/gen/place/selection.ts; Kobina, 16 Oct 2026),
// checked on the real GPU against a dev server, with the pointer: a rectangle dragged on the ground (the marching ants
// drawn), a Raise stroke across its edge (the ground inside raised, outside not), an ellipse added with Ctrl or Cmd, one taken
// out with Alt, a polygon clicked out and closed with a double-click, Invert, then Deselect in a brush's options and
// Ctrl+D; the strokes undone. Nothing is saved. Screenshots into docs/screens/<out>/ (kept out of git).
//   node tools/editor/selectcheck.mjs [--base=http://localhost:5191/] [--out=editor-select]
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { ROOT, launchGpuBrowser } from '../lib.mjs';

const args = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => { const [k, v] = a.slice(2).split('='); return [k, v ?? '1']; }));
const base = args.base ?? 'http://localhost:5191/';
const out = join(ROOT, 'docs/screens', args.out ?? 'editor-select');
await mkdir(out, { recursive: true });
// (Playwright's own Chromium when it is installed, else the Mac's Google Chrome in a fresh profile of its own)
const browser = await launchGpuBrowser().catch(() => chromium.launch({ headless: true, channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] }));
const errors = [], fail = [];
const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) fail.push(what); };
try {
  const page = await browser.newPage({ viewport: { width: 1600, height: 960 }, deviceScaleFactor: 1 });
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 300)); });
  page.on('pageerror', (e) => errors.push(e.message));
  // open ground: the Independence Square's lawns, from 90 m up
  await page.goto(`${base}?q=high#@5.5466,-0.1893,90,20,-55`);
  await page.waitForFunction(() => window.__accra?.editor, null, { timeout: 180000, polling: 250 });
  await page.evaluate(() => window.__accra.idle(90000));
  await page.keyboard.press('KeyT');
  await page.waitForTimeout(1500);
  const shot = async (name) => { await page.waitForTimeout(600); await page.screenshot({ path: join(out, name + '.jpg'), type: 'jpeg', quality: 85 }); console.log('  shot', name); };
  const view = await page.evaluate(async () => { const m = await import('/src/ui/viewport.ts'); return { ...m.viewRect }; });
  const at = (fx, fy) => [view.x + view.w * fx, view.y + view.h * fy];
  const sel = () => page.evaluate(async () => { const m = await import('/src/editor/selection.tsx'); const s = m.groundSelection(); return { active: m.isActive(), ops: s.ops.map((o) => `${o.op} ${o.shape.kind}`), inverted: s.inverted }; });
  const ants = () => page.evaluate(() => { const g = window.__accra.editor.host.overlay.getObjectByName('editor_selection_ants'); return g?.visible ? g.children[0].geometry.instanceCount : 0; });
  const drag = async (a, b, mods = []) => {
    for (const k of mods) await page.keyboard.down(k);
    await page.mouse.move(...a); await page.mouse.down();
    for (let i = 1; i <= 10; i++) { await page.mouse.move(a[0] + ((b[0] - a[0]) * i) / 10, a[1] + ((b[1] - a[1]) * i) / 10); await page.waitForTimeout(25); }
    await page.mouse.up();
    for (const k of mods) await page.keyboard.up(k);
    await page.waitForTimeout(700);
  };
  const groundAt = (sx, sy) => page.evaluate(([x, y]) => { const h = window.__accra.editor.host, p = h.pick(x, y); return p ? [p.x, -p.z] : null; }, [sx, sy]);
  const heights = (pts) => page.evaluate((q) => q.map(([x, y]) => window.__accra.editor.host.terrain.heightAt(x, y)), pts);

  // the toolbox has the selections, in one of its families
  let group = false;
  for (const f of await page.locator('.fr-fam .fr-tl').all()) { await f.click(); group ||= (await page.locator('.fr-tray button[aria-label="Rectangular Select"]').count()) > 0; await page.keyboard.press('Escape'); }
  check(group, 'the toolbox has the selections');

  // a rectangle dragged on the ground
  await page.evaluate(() => window.__accra.editor.store.getState().setTool('mask.rect'));
  await drag(at(0.3, 0.45), at(0.55, 0.75));
  let s = await sel();
  check(s.active && s.ops.join() === 'add rect', `a drag makes a rectangle (${s.ops.join(', ')})`);
  const nAnts = await ants();
  check(nAnts > 20, `marching ants round it (${nAnts} segments)`);
  await shot('1-rect');

  // Raise across its edge: inside up, outside as it was
  const inside = await groundAt(...at(0.42, 0.6)), outside = await groundAt(...at(0.7, 0.6));
  const h0 = await heights([inside, outside]);
  await page.evaluate(() => { const s = window.__accra.editor.store.getState(); s.setTool('sculpt.raise'); s.setBrush({ radius: 60, strength: 3, falloff: 0.3 }); });
  await drag(at(0.42, 0.6), at(0.7, 0.6));
  await page.waitForTimeout(1500);
  const h1 = await heights([inside, outside]);
  check(h1[0] - h0[0] > 0.5 && Math.abs(h1[1] - h0[1]) < 0.01, `Raise across the edge: inside ${h0[0].toFixed(2)} -> ${h1[0].toFixed(2)} m, outside ${h0[1].toFixed(2)} -> ${h1[1].toFixed(2)} m`);
  const tail = await page.evaluate(() => [...document.querySelectorAll('.tool-options button')].some((b) => /Deselect/.test(b.textContent ?? '')));
  check(tail, "the brush's options end with Deselect");
  await shot('2-raised-inside');

  // an ellipse added with Ctrl or Cmd held as it starts (never Shift: CLAUDE.md "Editor input"), one taken out with Alt
  await page.evaluate(() => window.__accra.editor.store.getState().setTool('mask.ellipse'));
  await drag(at(0.5, 0.3), at(0.7, 0.5), [process.platform === 'darwin' ? 'Meta' : 'Control']);
  await drag(at(0.32, 0.47), at(0.42, 0.57), ['Alt']);
  s = await sel();
  check(s.ops.join() === 'add rect,add ellipse,subtract ellipse', `Ctrl or Cmd adds an ellipse, Alt takes one out (${s.ops.join(', ')})`);
  await shot('3-add-subtract');

  // a polygon: four clicks, closed with a double-click (Add from the tool options)
  await page.evaluate(async () => { (await import('/src/editor/selection.tsx')).setMode('add'); window.__accra.editor.store.getState().setTool('mask.poly'); });
  for (const p of [at(0.62, 0.62), at(0.8, 0.6), at(0.85, 0.8)]) { await page.mouse.click(...p); await page.waitForTimeout(200); }
  await page.mouse.dblclick(...at(0.66, 0.85));
  await page.waitForTimeout(800);
  s = await sel();
  check(s.ops.at(-1) === 'add poly', `a polygon clicked out, closed by a double-click (${s.ops.join(', ')})`);
  await shot('4-polygon');

  // Invert, and back
  await page.evaluate(async () => (await import('/src/editor/selection.tsx')).invert());
  await page.waitForTimeout(500);
  check((await sel()).inverted, 'Invert');
  await page.evaluate(async () => (await import('/src/editor/selection.tsx')).invert());

  // Shift pressed during the drag: a square; Alt during the drag: drawn out from where it began
  const midDrag = async (a, b, key) => {
    await page.mouse.move(...a); await page.mouse.down();
    for (let i = 1; i <= 4; i++) { await page.mouse.move(a[0] + ((b[0] - a[0]) * i) / 10, a[1] + ((b[1] - a[1]) * i) / 10); await page.waitForTimeout(25); }
    await page.keyboard.down(key);
    for (let i = 5; i <= 10; i++) { await page.mouse.move(a[0] + ((b[0] - a[0]) * i) / 10, a[1] + ((b[1] - a[1]) * i) / 10); await page.waitForTimeout(25); }
    await page.mouse.up(); await page.keyboard.up(key); await page.waitForTimeout(600);
    return page.evaluate(async () => (await import('/src/editor/selection.tsx')).groundSelection().ops.at(-1).shape);
  };
  await page.evaluate(async () => { (await import('/src/editor/selection.tsx')).setMode('replace'); window.__accra.editor.store.getState().setTool('mask.rect'); });
  const sq = await midDrag(at(0.3, 0.45), at(0.62, 0.7), 'Shift');
  check(Math.abs(sq.hx - sq.hy) < 0.01, `Shift during the drag: a square (${sq.hx.toFixed(1)} x ${sq.hy.toFixed(1)} m half sides)`);
  const startGround = await groundAt(...at(0.45, 0.6));
  const mid = await midDrag(at(0.45, 0.6), at(0.55, 0.7), 'Alt');
  check(Math.hypot(mid.cx - startGround[0], mid.cy - startGround[1]) < 0.5, `Alt during the drag: drawn out from where it began (middle ${Math.hypot(mid.cx - startGround[0], mid.cy - startGround[1]).toFixed(2)} m from the press)`);
  await shot('6-square');

  // Feather: a rectangle with a 12 m feather, Raise across its edge: inside up, just outside partly, far outside not
  await page.evaluate(async () => { const m = await import('/src/editor/selection.tsx'); m.setMode('replace'); m.setFeather(12); window.__accra.editor.store.getState().setTool('mask.rect'); });
  await drag(at(0.3, 0.45), at(0.55, 0.75));
  const ft = await page.evaluate(async () => {
    const r = (await import('/src/editor/selection.tsx')).groundSelection().ops[0].shape, c = Math.cos(r.rot), sn = Math.sin(r.rot);
    const pt = (u) => [r.cx + u * c, r.cy + u * sn];
    return { inside: pt(r.hx - 10), near: pt(r.hx + 3), far: pt(r.hx + 25), start: pt(r.hx - 25), end: pt(r.hx + 30) };
  });
  const f0 = await heights([ft.inside, ft.near, ft.far]);
  await page.evaluate(() => { const s = window.__accra.editor.store.getState(); s.setTool('sculpt.raise'); s.setBrush({ radius: 60, strength: 3, falloff: 0.3 }); });
  const scr = (p) => page.evaluate(([x, y]) => { const h = window.__accra.editor.host, c = h.canvas.getBoundingClientRect(); const v = h.camera.position.clone().set(x, h.terrain.heightAt(x, y), -y).project(h.camera); return [c.left + (v.x + 1) / 2 * c.width, c.top + (1 - v.y) / 2 * c.height]; }, p);
  await drag(await scr(ft.start), await scr(ft.end));
  await page.waitForTimeout(1500);
  const f1 = await heights([ft.inside, ft.near, ft.far]), dIn = f1[0] - f0[0], dNear = f1[1] - f0[1], dFar = f1[2] - f0[2];
  check(dIn > 0.5 && dNear > 0.05 && dNear < dIn * 0.75 && Math.abs(dFar) < 0.01, `a 12 m feather: 10 m inside +${dIn.toFixed(2)} m, 3 m outside +${dNear.toFixed(2)} m, 25 m outside +${dFar.toFixed(2)} m`);
  await shot('5-feathered');
  await page.evaluate(async () => { window.__accra.editor.store.getState().undo(); (await import('/src/editor/selection.tsx')).setFeather(0); });
  await page.waitForTimeout(1200);

  // Deselect: the tail's button, then Ctrl+D
  await page.evaluate(() => window.__accra.editor.store.getState().setTool('sculpt.lower'));
  await page.waitForTimeout(300);
  await page.locator('.tool-options button', { hasText: 'Deselect' }).click();
  await page.waitForTimeout(500);
  check(!(await sel()).active && (await ants()) === 0, 'Deselect in the brush\'s options lets go (no ants)');
  await page.evaluate(() => window.__accra.editor.store.getState().setTool('mask.rect'));
  await drag(at(0.3, 0.45), at(0.55, 0.75));
  const before = await page.evaluate(() => Object.keys(window.__accra.editor.store.getState().entities).length);
  await page.keyboard.press('Control+d');
  await page.waitForTimeout(500);
  const after = await page.evaluate(() => Object.keys(window.__accra.editor.store.getState().entities).length);
  check(!(await sel()).active && before === after, `Ctrl+D deselects (and duplicates nothing: ${before} -> ${after} rows)`);

  // the stroke undone: the ground as it was
  await page.evaluate(() => window.__accra.editor.store.getState().undo());
  await page.waitForTimeout(1500);
  const h2 = await heights([inside, outside]);
  check(Math.abs(h2[0] - h0[0]) < 0.02, `undo takes the stroke back (${h2[0].toFixed(2)} m)`);
} finally {
  await browser.close();
}
const relevant = errors.filter((e) => !/favicon|ERR_ABORTED/.test(e));
console.log(relevant.length ? `page errors:\n  ${relevant.slice(0, 8).join('\n  ')}` : 'no page errors');
console.log(fail.length ? `${fail.length} failed` : 'all passed');
process.exit(fail.length || relevant.length ? 1 : 0);
