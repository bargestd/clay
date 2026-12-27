// Playing from the editor in the real city, on Low without plants, against a dev server: "Play from here" on a
// right-click, Esc and the pause menu with the keys, the command line, a value changed by hand and offered to be kept as
// the game stops, a graph watched on its canvas. About a minute. Nothing is written: the graphs' and saves' answers are the check's own.
//   node tools/playcheck.mjs [--base=http://localhost:5173/] [--shots=dir]
import { launchGpuBrowser } from './lib.mjs';

const args = process.argv.slice(2), opt = (k, d) => args.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const base = opt('base', 'http://localhost:5173/'), shots = opt('shots', ''), browser = await launchGpuBrowser();
let failed = 0;
const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) failed++; };
const step = async (name, f) => { try { await f(); } catch (e) { check(false, `${name}: ${String(e.message ?? e).split('\n').slice(0, 3).join(' ')}`); } };
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } }), wrote = [];
  page.setDefaultTimeout(8000);
  page.on('pageerror', (e) => check(false, `page error: ${(e.stack ?? e.message).slice(0, 500)}`));
  page.on('console', (m) => { if (m.type() === 'error') check(false, `console: ${m.text().slice(0, 300)}`); });
  await page.route(/\/__(graphs|world|engine|edits)/, async (r) => { if (r.request().method() !== 'POST') return r.continue(); wrote.push([new URL(r.request().url()).pathname, r.request().postDataJSON()]); await r.fulfill({ json: { ok: true } }); });
  const t0 = Date.now();
  await page.goto(`${base}?q=low&veg=0&qset=sounds:0,engineVoices:0,sfxVoices:0#@5.5560,-0.1969,60,0,-35`);
  await page.waitForFunction(() => window.__accra?.editor?.host, null, { timeout: 90000, polling: 300 });
  await page.evaluate(() => window.__accra.editor.store.getState().setEditing(true));
  await page.waitForSelector('.fr-rail .fr-tl', { timeout: 30000 }); await page.waitForTimeout(3000);
  console.log(`     up in ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  page.on('load', () => check(false, 'the page was loaded again meanwhile (a file saved): run this again'));
  const run = (f, ...a) => page.evaluate(f, a), shot = (n) => (shots ? page.screenshot({ path: `${shots}/play-${n}.png` }) : null);
  const where = () => run(() => { const w = new Float32Array(3); return window.__accra.editor.host.game().where(w) ? [...w] : null; });

  await step('play from here', async () => {
    const v = await page.locator('.viewport-host').first().boundingBox(), x = v.x + v.width * 0.5, y = v.y + v.height * 0.6;
    const p = await run(([x, y]) => { const q = window.__accra.editor.host.pick(x, y); return q && [q.x, q.y, q.z]; }, x, y);
    await page.mouse.click(x, y, { button: 'right' }); await page.waitForTimeout(300); await shot('menu');
    await page.getByRole('menuitem', { name: 'Play from here' }).click();
    await page.waitForFunction(() => { const w = new Float32Array(3); return window.__accra.editor.host.game().where(w) > 0; }, null, { timeout: 40000, polling: 200 }); await page.waitForTimeout(2500);
    const w = await where(); check(Math.hypot(w[0] - p[0], w[2 - 1] - p[2]) < 4, `the player stands where it was clicked (${w.map((k) => k.toFixed(1))} for ${p.map((k) => k.toFixed(1))})`); await shot('here');
  });
  await step('pause', async () => {
    await page.evaluate(() => document.exitPointerLock()); await page.waitForTimeout(400);
    if (!(await page.locator('.gs-root').count())) await page.keyboard.press('Escape');
    await page.waitForSelector('.gs-root .gs-button'); await page.waitForTimeout(300); await shot('pause');
    await page.keyboard.press('ArrowDown'); check(await page.evaluate(() => document.activeElement?.textContent) === 'Save the game', 'Esc pauses; the keys go through the menu');
    await page.keyboard.press('Enter'); await page.waitForTimeout(300); await page.locator('.gs-new').click(); await page.waitForFunction(() => document.querySelector('.gs-root')?.textContent.includes('Save 1') || document.querySelectorAll('.gs-saverow').length, null, { timeout: 4000 });
    await shot('saved'); check(true, 'a game saved from the menu is in its list');
    await page.waitForTimeout(300); await page.keyboard.press('Escape'); await page.waitForTimeout(100); await page.keyboard.press('Escape'); await page.waitForTimeout(400);
    check(await page.locator('.gs-root').count() === 0, 'Esc twice: back in the game');
  });
  await step('command line', async () => {
    await page.keyboard.press('Backquote'); await page.waitForSelector('.cmd', { timeout: 5000 }); await page.waitForTimeout(400);
    for (const l of ['help', 'time 18:30', 'weather rain', 'set gravity 9', 'set world.gravity 9', 'vars', 'shapes all', 'stats', 'nonsense']) { await page.keyboard.type(l); await page.keyboard.press('Enter'); await page.waitForTimeout(250); }
    await page.keyboard.type('go Os'); await page.waitForTimeout(300); await shot('console');
    for (let i = 0; i < 5; i++) await page.keyboard.press('Backspace');
    await page.keyboard.press('Backquote'); await page.waitForTimeout(600); await shot('shapes');
    const g = await run(() => { const k = window.__accra.editor.host.game().kit; return { lines: k.shapes.lines, touched: [...k.touched.values()] }; });
    check(g.lines > 50, `the physics' shapes in the city: ${g.lines} lines`);
    check(g.touched.length > 0, `changed by hand: ${g.touched.map((t) => `${t.key} ${t.was} -> ${t.now}`).join(', ')}`);
    await run(() => window.__accra.editor.host.game().kit.showShapes(false));
  });
  await step('watch', async () => {
    await run(() => window.__accra.editor.store.getState().setEditing(true)); await page.waitForTimeout(500); if (await page.evaluate(() => !!document.pointerLockElement)) check(false, 'the mouse is still the game\'s in the editor');
    await page.locator('.fr-top [aria-label^="New or open"]').click(); await page.getByRole('menuitem', { name: 'Graphs', exact: true }).click(); await page.waitForTimeout(1200);
    await page.locator('button:visible', { hasText: 'bike.crash' }).first().click().catch(() => {});
    await page.waitForTimeout(500);
    await page.locator('[aria-label^="Watch it run"]:visible, button:visible:has-text("Watch")').first().click(); await page.waitForTimeout(1500); await shot('watch');
    check(await page.locator('.gx-n').count() > 0 && await page.locator('.gx-val').count() > 0, 'nodes show how often they ran, inputs what they were given');
    const dot = page.locator('.gx-node:has(.gx-n) .gx-watch-dot').first(); await dot.dispatchEvent('click'); await page.waitForSelector('.gx-held'); await shot('held');
    const first = await page.locator('.gx-held .gx-id').innerText(); await page.getByLabel('One node on').click(); await page.waitForTimeout(400);
    const next = await page.locator('.gx-held .gx-id').innerText().catch(() => 'none'); check(next !== first, `stopped at ${first}, one node on: ${next}`);
    await page.locator('.gx-watch-dot.on').first().dispatchEvent('click'); await page.waitForTimeout(500); check(await page.locator('.gx-held').count() === 0, 'and let go');
    await page.locator('.fr-top button', { hasText: 'City' }).first().click();
    await page.getByLabel(/^More ways to play/).click(); await page.waitForTimeout(300); await shot('more'); await page.keyboard.press('Escape');
    await run(() => window.__accra.editor.host.game().kit.showShapes(true));
    await page.locator('.statusbar button[aria-label*="ebug"], .statusbar button[title*="ebug"]').first().click(); await page.waitForTimeout(300); await page.getByText('Physics shapes').first().click(); await page.waitForTimeout(700); await shot('debug'); await page.keyboard.press('Escape');
    await run(() => window.__accra.editor.host.game().kit.showShapes(false));
  });
  await step('keep', async () => {
    await run(() => window.__accra.editor.host.game().stop()); await page.waitForSelector('.en-modal'); await page.waitForTimeout(300); await shot('keep');
    await page.locator('.en-modal .fr-go').click(); await page.waitForTimeout(800);
    check(wrote.some(([u]) => u === '/__graphs'), `kept in ${wrote.filter(([u]) => u === '/__graphs').map(([, b]) => b.file).join(', ')}`);
    for (const [, b] of wrote) if (b?.graph) console.log('     ', JSON.stringify(b.graph.nodes.filter((q) => /\.set$/.test(q.type)).map((q) => q.in)).slice(0, 300));
    check(await page.locator('.en-modal').count() === 0, 'and the list is gone');
  });
  const errs = await run(() => document.querySelector('.en-faults')?.textContent ?? ''); if (errs) console.log('     errors counted:', errs);
} finally { await browser.close(); }
console.log(failed ? `${failed} failed` : 'all passed'); process.exit(failed ? 1 : 0);
