// Kobina, 16 Oct 2026: "let's make it possible to select a block with the canvas context menu. selecting isolate block
// isolates the block for where you right clicked without having to open the grid modal first". Checked on the real GPU
// against a dev server: a right-click in the view has a section for the block under the pointer; Select block picks
// it; Isolate block isolates it (the view stays, the Blocks window stays shut); on another block the menu offers it
// instead or as well; Show the whole city ends it; a locked block cannot be isolated from there.
// Nothing is saved (the lock is undone; a fresh browser profile). Screenshots into docs/screens/<out>/ (out of git).
//   node tools/editor/blockmenucheck.mjs [--base=http://localhost:5191/] [--out=editor-blockmenu]
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { ROOT, launchGpuBrowser } from '../lib.mjs';

const args = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => { const [k, v] = a.slice(2).split('='); return [k, v ?? '1']; }));
const base = args.base ?? 'http://localhost:5191/';
const out = join(ROOT, 'docs/screens', args.out ?? 'editor-blockmenu');
await mkdir(out, { recursive: true });
const browser = await launchGpuBrowser();
const errors = [], fail = [];
const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) fail.push(what); };
try {
  const page = await browser.newPage({ viewport: { width: 1600, height: 960 }, deviceScaleFactor: 1 });
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 300)); });
  page.on('pageerror', (e) => errors.push(e.message));
  // over Osu, looking down at a slant: several blocks in view
  await page.goto(`${base}?q=high#@5.5466,-0.1893,600,20,-50`);
  await page.waitForFunction(() => window.__accra?.editor, null, { timeout: 180000, polling: 250 });
  await page.evaluate(() => window.__accra.idle(90000));
  await page.keyboard.press('KeyT');
  await page.waitForTimeout(1500);
  const shot = async (name) => { await page.waitForTimeout(300); await page.screenshot({ path: join(out, name + '.jpg'), type: 'jpeg', quality: 85 }); console.log('  shot', name); };
  const view = await page.locator('.viewport-host').boundingBox();
  // the block under a client pixel, as the page sees it
  const keyAt = (x, y) => page.evaluate(async ([x, y]) => {
    const { blockAt } = await import('/src/editor/modules/blocks.tsx');
    const p = window.__accra.editor.host.pick(x, y);
    return p ? blockAt(p.x, -p.z) : null;
  }, [x, y]);
  const state = () => page.evaluate(() => { const s = window.__accra.editor.store.getState(), c = window.__accra.editor.host.camera.position; return { blocks: s.blocks, isolated: s.isolated, cam: [c.x, c.y, c.z] }; });
  const menu = async (x, y) => {
    await page.mouse.click(x, y, { button: 'right' });
    await page.waitForSelector('[role="menu"]', { timeout: 5000 });
    return page.evaluate(() => ({
      groups: [...document.querySelectorAll('.ctx-group-label')].map((e) => e.textContent),
      items: [...document.querySelectorAll('[role="menu"] .ctx-item')].map((e) => ({ label: e.querySelector('.ctx-item-label')?.textContent, off: e.classList.contains('ctx-item-off') })),
    }));
  };
  const choose = async (label) => { await page.locator('[role="menu"] .ctx-item', { hasText: label }).first().click(); await page.waitForTimeout(600); };
  const a = [view.x + view.width * 0.45, view.y + view.height * 0.55], b = [view.x + view.width * 0.8, view.y + view.height * 0.3];
  const ka = await keyAt(...a), kb = await keyAt(...b);
  console.log(`  blocks under the two points: ${ka}, ${kb}`);
  check(ka && kb && ka !== kb, 'two different blocks in view');

  // Select block
  let m = await menu(...a);
  const has = (m, l) => m.items.some((i) => i.label === l);
  check(m.groups.some((g) => g.includes(ka)) && has(m, 'Select block') && has(m, 'Isolate block'), `a right-click names the block and offers Select and Isolate (${m.groups.join(' | ')}: ${m.items.map((i) => i.label).join(', ')})`);
  await shot('1-menu');
  await choose('Select block');
  let st = await state();
  check(st.blocks.join() === ka && !st.isolated.length, `Select block picks ${ka} (${st.blocks.join()})`);

  // Isolate block: the view stays, the Blocks window stays shut
  m = await menu(...a);
  check(has(m, 'Deselect block'), 'picked, it offers Deselect block');
  const cam0 = (await state()).cam;
  await choose('Isolate block');
  await page.waitForTimeout(1500);
  st = await state();
  const moved = Math.hypot(st.cam[0] - cam0[0], st.cam[1] - cam0[1], st.cam[2] - cam0[2]);
  const modal = await page.locator('[role="dialog"][aria-label="City blocks"]').count();
  check(st.isolated.join() === ka && moved < 0.5 && modal === 0, `Isolate block isolates ${ka} (${st.isolated.join()}), the view stays (${moved.toFixed(2)} m), no Blocks window (${modal})`);
  await page.evaluate(() => window.__accra.idle(60000));
  await shot('2-isolated');

  // another block: instead, or as well
  m = await menu(...b);
  check(has(m, 'Isolate this block instead') && has(m, 'Isolate it too (with the isolated block)') && has(m, 'Show the whole city'), `on ${kb}: ${m.items.map((i) => i.label).join(', ')}`);
  await choose('Isolate it too');
  st = await state();
  check(st.isolated.length === 2 && st.isolated.includes(ka) && st.isolated.includes(kb), `Isolate it too: ${st.isolated.join(' ; ')}`);
  m = await menu(...b);
  check(has(m, 'Stop isolating this block'), 'an isolated block offers Stop isolating this block');
  await choose('Stop isolating this block');
  st = await state();
  check(st.isolated.join() === ka, `Stop isolating: ${st.isolated.join()}`);
  m = await menu(...a);
  await choose('Show the whole city');
  st = await state();
  check(!st.isolated.length, 'Show the whole city ends the isolation');

  // a locked block: Isolate greyed
  await page.evaluate(async (k) => { const { setBlockMeta } = await import('/src/editor/blockMeta.ts'); setBlockMeta(k, { locked: true }); }, kb);
  m = await menu(...b);
  const iso = m.items.find((i) => i.label === 'Isolate block');
  check(iso?.off === true, `a locked block's Isolate is greyed (${JSON.stringify(iso)})`);
  await page.keyboard.press('Escape');
  await page.evaluate(async (k) => { const { setBlockMeta } = await import('/src/editor/blockMeta.ts'); setBlockMeta(k, { locked: false }); }, kb);
} finally {
  await browser.close();
}
const relevant = errors.filter((e) => !/favicon|ERR_ABORTED/.test(e));
console.log(relevant.length ? `page errors:\n  ${relevant.slice(0, 8).join('\n  ')}` : 'no page errors');
console.log(fail.length ? `${fail.length} failed` : 'all passed');
process.exit(fail.length || relevant.length ? 1 : 0);
