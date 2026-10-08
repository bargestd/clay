// Scripted check of the toolbox on the real GPU (the Browser pane pauses rendering when hidden): opens the city at a
// footbridge, opens the toolbox, clicks the bridge, drags the move gizmo, and screenshots each step into
// docs/screens/<out>/. Runs against a dev server (default the roads session's :5177).
//   node tools/roads/tooltest.mjs [--base=http://127.0.0.1:5177/] [--out=roads-tools] [--id=fb-647531074]
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { ROOT, launchGpuBrowser } from '../lib.mjs';

const args = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => { const [k, v] = a.slice(2).split('='); return [k, v ?? '1']; }));
const base = args.base ?? 'http://127.0.0.1:5177/';
const out = join(ROOT, 'docs/screens', args.out ?? 'roads-tools');
const id = args.id ?? 'fb-647531074';
await mkdir(out, { recursive: true });
const browser = await launchGpuBrowser();
try {
  const page = await browser.newPage({ viewport: { width: 1400, height: 860 }, deviceScaleFactor: 1 });
  page.on('console', (m) => { if (m.type() === 'error') console.error('  console error:', m.text().slice(0, 300)); });
  page.on('pageerror', (e) => console.error('  page error:', e.message));
  await page.goto(base + '?q=high#@5.62800,-0.17640,28,205,-16');
  await page.waitForFunction(() => window.__accra !== undefined, null, { timeout: 180000, polling: 250 });
  await page.evaluate(() => window.__accra.ready);
  await page.evaluate(() => window.__accra.idle(90000));
  const shot = async (name) => { await page.waitForTimeout(400); await page.screenshot({ path: join(out, name + '.jpg'), type: 'jpeg', quality: 85 }); console.log('shot', name); };
  await page.keyboard.press('KeyT');
  await shot('1-open');
  // where is the bridge on screen: project its root
  const at = await page.evaluate((sid) => {
    const p = window.__accra.roads.structures.placed.get(sid);
    if (!p?.root) return null;
    const cam = window.__accra.roads.toolbox.d.camera;
    const v = p.root.position.clone().project(cam);
    return { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight };
  }, id);
  console.log('bridge on screen at', at);
  if (!at) throw new Error('bridge not built');
  await page.mouse.click(at.x, at.y + 4);
  await shot('2-selected');
  const sel = await page.evaluate(() => window.__accra.roads.toolbox.selected);
  console.log('selected:', sel);
  // drag the move gizmo's X arrow: hover a little along it, press, move, release
  const gz = await page.evaluate(() => {
    const tb = window.__accra.roads.toolbox, cam = tb.d.camera, r = tb.tc.object;
    if (!r) return null;
    const a = r.position.clone(), b = r.localToWorld(new (a.constructor)(6, 0, 0));
    const pa = a.project(cam), pb = b.project(cam);
    return { x0: (pa.x + 1) / 2 * innerWidth, y0: (1 - pa.y) / 2 * innerHeight, x1: (pb.x + 1) / 2 * innerWidth, y1: (1 - pb.y) / 2 * innerHeight };
  });
  console.log('gizmo axis', gz);
  if (gz) {
    const hx = gz.x0 + (gz.x1 - gz.x0) * 0.6, hy = gz.y0 + (gz.y1 - gz.y0) * 0.6;
    await page.mouse.move(hx, hy);
    await page.waitForTimeout(100);
    await page.mouse.move(hx + 1, hy);
    const axis = await page.evaluate(() => window.__accra.roads.toolbox.tc.axis);
    console.log('hover axis', axis);
    await page.mouse.down();
    for (let k = 1; k <= 10; k++) await page.mouse.move(hx + k * 12, hy + k * 2);
    await page.mouse.up();
    await page.waitForTimeout(800);
    const p = await page.evaluate((sid) => { const s = window.__accra.roads.structures.placed.get(sid); const e = window.__accra.roads.structures.edits.structure(sid); return { x: s.x, y: s.y, edit: e }; }, id);
    console.log('after drag', JSON.stringify(p));
    await page.evaluate(() => window.__accra.idle(60000));
    await shot('3-moved');
    // put it back
    await page.evaluate((sid) => { window.__accra.roads.structures.change(sid, { reset: true }); return window.__accra.roads.structures.edits.save(); }, id);
    await page.evaluate(() => window.__accra.idle(60000));
    await shot('4-reset');
  }
  if (args.area) {
    // name an area: four clicks round a patch of ground in the middle of the screen, a name, Enter
    await page.mouse.click(30, 200);                    // blur anything
    await page.keyboard.press('Escape');
    await page.keyboard.press('Digit4');
    await page.fill('#tbNewName', 'Test area (toolbox check)');
    const W = 1400, H = 860;
    for (const [fx, fy] of [[0.36, 0.55], [0.5, 0.52], [0.55, 0.68], [0.38, 0.72]]) { await page.mouse.click(W * fx, H * fy); await page.waitForTimeout(150); }
    await shot('5-drawing');
    await page.keyboard.press('Enter');
    await page.waitForTimeout(600);
    const areas = await page.evaluate(() => window.__accra.roads.structures.edits.data.areas);
    console.log('areas', JSON.stringify(areas));
    await shot('6-named');
    const savedTo = await page.evaluate(() => window.__accra.roads.structures.edits.savedTo);
    console.log('saved to', savedTo);
    if (args.keep !== '1') {
      await page.evaluate(() => { const ed = window.__accra.roads.structures.edits; for (const a of [...ed.data.areas]) if (a.name.startsWith('Test area')) ed.removeArea(a.id); return ed.save(); });
    }
  }
} finally {
  await browser.close();
}
