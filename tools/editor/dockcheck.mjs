// The editor's frame (src/editor/frame, Kobina 26 Dec 2026), checked on the real GPU against a dev server:
//   layout    top bar, options bar, then the list, the view, the dock's panels and its one rail, with no gap between
//   rail      a tab shut and shown from the rail; the tab showing is grey, never orange
//   windows   a tab popped out leaves the rail; its window dropped on a group docks it; a tab dragged into the view pops out
//   dismiss   a dismissed tab stays away until it is asked for by name
//   resize    the dock dragged wider
//   play      out of the editor the view fills the workspace
// Nothing is saved (a fresh browser profile). Ends in under a minute.
//   node tools/editor/dockcheck.mjs [--base=http://localhost:5191/]
import { launchGpuBrowser } from '../lib.mjs';

const args = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => { const [k, v] = a.slice(2).split('='); return [k, v ?? '1']; }));
const base = args.base ?? 'http://localhost:5191/';
const browser = await launchGpuBrowser();
const errors = [], fail = [];
const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) fail.push(what); };
const near = (a, b, tol = 1) => Math.abs(a - b) <= tol;
try {
  const page = await browser.newPage({ viewport: { width: 1600, height: 960 } });
  // (the page's own copies of the editor's modules are found by what it loaded: more than the browser keeps by itself)
  await page.addInitScript(() => performance.setResourceTimingBufferSize(20000));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 300)); });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${base}?q=low&qset=engineVoices:0,sfxVoices:0#@5.5466,-0.1893,90,20,-55`);
  await page.waitForFunction(() => window.__accra?.editor, null, { timeout: 45000, polling: 250 });
  await page.keyboard.press('KeyT');
  await page.waitForSelector('.fr-rail .fr-tl');
  const box = (sel) => page.locator(sel).first().boundingBox();
  const tabs = () => page.locator('.fr-rail .fr-tl').count(), wins = () => page.locator('.dfw').count();
  const drag = async (from, to) => { await page.mouse.move(...from); await page.mouse.down(); await page.mouse.move(...to, { steps: 8 }); await page.waitForTimeout(80); await page.mouse.up(); await page.waitForTimeout(350); };

  const [top, opts, ws, list, view, dock, rail] = await Promise.all(['.fr-top', '.tool-options', '.workspace', '.fr-list', '.viewport-host', '.right-dock', '.fr-rail'].map(box));
  check(near(top.y + top.height, opts.y) && near(opts.y + opts.height, ws.y), 'the bars sit one under the other');
  check(near(list.x, 0) && near(list.x + list.width, view.x) && near(view.x + view.width, dock.x) && near(dock.x + dock.width, rail.x) && near(rail.x + rail.width, 1600), 'list, view, panels and rail fill the width');

  const on = page.locator('.fr-rail .fr-tl.on').first();
  const [r, g, b] = (await on.evaluate((e) => getComputedStyle(e).backgroundColor)).match(/[\d.]+/g).map(Number);
  check(near(r, g, 6) && near(g, b, 6), `the tab showing is grey (${r}, ${g}, ${b})`);
  const id = await on.getAttribute('data-dock-tab'), tab = page.locator(`.fr-rail [data-dock-tab="${id}"]`), n = await tabs();
  await tab.click(); await page.waitForTimeout(200);
  check((await page.locator('.right-dock').count()) === 0, 'a click on the tab showing shuts its panel');
  await tab.click(); await page.waitForTimeout(200);
  check((await page.locator('.right-dock').count()) === 1, 'another shows it');

  let t = await tab.boundingBox();
  await drag([t.x + 15, t.y + 15], [700, 500]);
  check((await wins()) === 1 && (await tabs()) === n - 1, 'a tab dragged into the view is a window, and leaves the rail');
  const to = await box('.fr-rail .fr-cl'), w = await box('.dfw');
  await drag([w.x + 60, w.y + 12], [to.x + to.width / 2, to.y + to.height / 2]);
  check((await wins()) === 0 && (await tabs()) === n, 'its window dropped on a group is docked again');

  await page.evaluate(async (tabId) => { const u = performance.getEntriesByType('resource').map((r) => r.name).filter((n) => n.includes('/src/editor/frame/dock.ts')).pop(), d = (await import(u)).useDock.getState(); d.dismiss(tabId); d.reveal(tabId); }, id);
  await page.waitForTimeout(200);
  check((await tabs()) === n - 1, 'a dismissed tab does not come back on its own');
  await page.evaluate(async (tabId) => (await import(performance.getEntriesByType('resource').map((r) => r.name).filter((n) => n.includes('/src/editor/frame/dock.ts')).pop())).useDock.getState().show(tabId), id);
  await page.waitForTimeout(200);
  check((await tabs()) === n, 'and does when it is ticked');

  const z = await box('.right-dock .dock-resizer'), w0 = (await box('.right-dock')).width;
  await drag([z.x + z.width / 2, z.y + 300], [z.x + z.width / 2 - 60, z.y + 300]);
  const w1 = (await box('.right-dock')).width;
  check(near(w1 - w0, 60, 3), `the dock dragged 60 px wider (${w0} -> ${w1})`);

  await page.keyboard.press('KeyT');
  await page.waitForTimeout(600);
  const pv = await box('.viewport-host'), pw = await box('.workspace');
  check(near(pv.width, pw.width) && near(pv.height, pw.height), 'in play the view fills the workspace');
} finally {
  await browser.close();
}
const relevant = errors.filter((e) => !/favicon|ERR_ABORTED/.test(e));
console.log(relevant.length ? `page errors:\n  ${relevant.slice(0, 8).join('\n  ')}` : 'no page errors');
console.log(fail.length ? `${fail.length} failed` : 'all passed');
process.exit(fail.length || relevant.length ? 1 : 0);
