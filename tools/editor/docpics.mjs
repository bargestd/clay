// The documentation's pictures of the editor as it is now (docs/editor/img/now-*.jpg, on this Mac only: no screenshots in
// git), taken in the city. Run it again when the editor's look changes. Nothing is saved: the page's writes are stopped.
//   node tools/editor/docpics.mjs [--base=http://localhost:5173/] [--out=<folder>] [--part=frame|tabs] [--only=word,word]
// (the two parts may run at once: about a minute)
import { launchGpuBrowser } from '../lib.mjs';

const args = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => { const [k, v] = a.slice(2).split('='); return [k, v ?? '1']; }));
const base = args.base ?? 'http://localhost:5173/', out = args.out ?? new URL('../../docs/editor/img/', import.meta.url).pathname, only = args.only?.split(',');
const browser = await launchGpuBrowser();
let bad = 0;
try {
  const page = await browser.newPage({ viewport: { width: 1600, height: 960 }, deviceScaleFactor: 2 });
  page.setDefaultTimeout(15000);
  page.on('pageerror', (e) => { bad++; console.log('page error:', e.message.slice(0, 300)); });
  await page.addInitScript(() => performance.setResourceTimingBufferSize(20000));
  await page.route('**/__*', (r) => (r.request().method() === 'GET' ? r.continue() : r.abort()));
  await page.goto(`${base}?q=high&qset=engineVoices:0,sfxVoices:0,sounds:0#@5.5560,-0.2010,160,20,-28`);
  await page.waitForFunction(() => window.__accra?.editor, null, { timeout: 90000, polling: 250 });
  await page.evaluate(() => window.__accra.ready);
  await page.evaluate(() => window.__accra.idle(40000));
  await page.keyboard.press('KeyT');
  await page.waitForSelector('.fr-rail .fr-tl', { timeout: 20000 });
  await page.waitForTimeout(2500);
  // (the page's own copy of a module: another address would be another copy)
  const own = (file, fn, arg) => page.evaluate(async ([f, s, a]) => { const u = performance.getEntriesByType('resource').map((r) => r.name).find((n) => n.includes(f)); return (0, eval)(s)(await import(u), a); }, [file, fn.toString(), arg]);
  const run = (at) => own('/frame/commands.ts', (m, a) => m.run(a), at);
  const file = (n) => ({ path: `${out}now-${n}.jpg`, type: 'jpeg', quality: 86 });
  /** one picture: `go` sets it up, `of` is the part to cut out (none: everything), `after` puts things back */
  const pic = async (n, go, of, after) => {
    if (only && !only.some((w) => n.includes(w))) return;
    try {
      await go?.(); await page.waitForTimeout(500);
      if (typeof of === 'function') await page.screenshot({ ...file(n), clip: await of() });
      else if (of) await page.locator(of).first().screenshot(file(n));
      else await page.screenshot(file(n));
      console.log('ok  ', n);
    } catch (e) { bad++; console.log('FAIL', n, e.message.split('\n')[0]); }
    try { await after?.(); } catch (e) { console.log('     putting back after', n, e.message.split('\n')[0]); }
  };
  const esc = () => page.keyboard.press('Escape'), select = (ids) => page.evaluate((i) => window.__accra.editor.store.getState().select(i), ids);
  const away = () => page.mouse.move(900, 500);
  /** a box round some parts, with a little room */
  const round = (sels, m = 12) => async () => {
    const b = (await Promise.all(sels.map((s) => page.locator(s).first().boundingBox()))).filter(Boolean);
    const x = Math.max(0, Math.min(...b.map((r) => r.x)) - m), y = Math.max(0, Math.min(...b.map((r) => r.y)) - m);
    return { x, y, width: Math.min(1600, Math.max(...b.map((r) => r.x + r.width)) + m) - x, height: Math.min(960, Math.max(...b.map((r) => r.y + r.height)) + m) - y };
  };

  if (args.part !== 'tabs') {
    await pic('editor', async () => { await select([]); await away(); });
    await pic('top-bar', null, '.fr-top');
    await pic('clay-menu', () => page.click('.fr-mark'), round(['.fr-mark', '.ctx-menu, [role="menu"]']), esc);
    await pic('toolbox', away, '.toolbox');
    await pic('tray', () => page.locator('.toolbox .fr-tl.fam').nth(4).click(), round(['.toolbox', '.fr-tray']), async () => { await esc(); await page.evaluate(() => window.__accra.editor.store.getState().setTool('select')); });
    await pic('options', () => run('tool:sculpt.raise'), '.fr-opts, .options-bar', () => page.evaluate(() => window.__accra.editor.store.getState().setTool('select')));
    await pic('picked', async () => { await page.mouse.click(1040, 390); await page.waitForTimeout(1500); await away(); });
    await pic('properties', null, '.right-dock');
    await pic('list', null, async () => ({ x: 0, y: 84, width: 240, height: 844 }), () => select([]));
    await pic('status', null, '.statusbar');
    await pic('fly', async () => { await page.click('.search .status-tool-btn'); await page.waitForTimeout(400); await page.keyboard.type('osu'); }, round(['.fr-fly', '.search']), esc);
    await pic('location', () => page.click('.loc-pin button'), round(['.loc-drop', '.loc-pin']), () => page.click('.loc-pin button'));
    await pic('camera', () => page.click('.cam-pick'), round(['.ctx-menu, [role="menu"]', '.cam-pick']), esc);
    await pic('debug', () => page.click('.status-tool-btn[title="Debug"]'), round(['.debug-drop, .status-dropup', '.status-tool-btn[title="Debug"]']), () => page.click('.status-tool-btn[title="Debug"]'));
    await pic('find', () => run('find'), '.fr-fnd', esc);
    await pic('settings', () => run('settings'), '.fr-sets', esc);
    await pic('keyboard', async () => { await run('settings'); await page.locator('.fr-sets nav button', { hasText: 'Keymap' }).click(); }, '.fr-sets', esc);
    await pic('assets', async () => { await run('assets'); await page.waitForTimeout(1500); await page.locator('.asset-card').first().click(); await page.waitForTimeout(3000); }, '.fr-wide, .fr-br');
    await pic('assets-low', async () => { await page.getByLabel('Keep it along the bottom instead').click(); await page.waitForTimeout(1500); }, null, async () => { await page.locator('.fr-low').getByLabel('Close').click(); });
    await pic('sounds', async () => { await run('sounds'); await page.waitForTimeout(1500); await page.locator('.fr-wide .fr-br button, .fr-br button').filter({ hasText: 'Birdsong' }).first().click().catch(() => {}); }, '.fr-mod, .fr-br', esc);
  }
  if (args.part !== 'frame') {
    const open = async (name) => { await page.locator('.fr-docs > .fr-ib').click(); await page.getByRole('menuitem', { name }).click(); await page.waitForTimeout(6000); await away(); };
    const shut = async () => { await page.locator('.fr-doc.on .fr-docx').click(); await page.waitForTimeout(600); };
    await pic('graphs', () => open(/^Graphs/), null, shut);
    await pic('vehicles', () => open(/^Vehicles/), null, shut);
    await pic('blocks', () => open(/^City blocks/), null, shut);
    await pic('people', () => open(/^People library/), null, shut);
    await pic('adam', async () => { await open(/^People \(Adam\)/); await page.waitForTimeout(9000); }, null, shut);
    await pic('model', async () => { await open(/^New model$/); }, null, shut);
  }
} finally { await browser.close(); }
console.log(bad ? `${bad} went wrong` : 'all taken');
process.exitCode = bad ? 1 : 0;
