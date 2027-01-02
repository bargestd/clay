// The engine's windows in the editor (src/editor/engine: Tables, Panels, Errors), and a trigger area drawn, on the blank
// editor page, against a dev server: made, typed in, dragged, undone, saved (the save is caught: nothing is written).
// About half a minute.
//   node tools/editor/enginecheck.mjs [--base=http://localhost:5173/] [--shot=<folder>]
import { launchGpuBrowser } from '../lib.mjs';

const args = Object.fromEntries(process.argv.slice(2).map((a) => { const [k, v] = a.slice(2).split('='); return [k, v ?? '1']; }));
const base = args.base ?? 'http://localhost:5173/', browser = await launchGpuBrowser(), fail = [];
const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) fail.push(what); };
const step = async (name, f) => { try { await f(); } catch (e) { check(false, `${name}: ${String(e.message ?? e).split('\n').slice(0, 3).join(' ')}`); } };
try {
  const page = await browser.newPage({ viewport: { width: 1600, height: 960 } });
  page.setDefaultTimeout(5000);
  page.on('pageerror', (e) => { if (!/on purpose/.test(e.message)) check(false, `page error: ${(e.stack ?? e.message).slice(0, 500)}`); });
  page.on('console', (m) => { if (m.type() === 'error' && !/on purpose/.test(m.text())) check(false, `console: ${m.text().slice(0, 400)}`); });
  const wrote = [];
  await page.exposeFunction('__wrote', (b) => { wrote.push(JSON.parse(b)); });
  const shot = (n) => (args.shot ? page.screenshot({ path: `${args.shot}/${n}.png` }) : null);
  await page.goto(`${base}playground/editor.html`);
  await page.waitForSelector('.fr-rail .fr-tl', { timeout: 20000 });
  await page.waitForTimeout(800);
  // (the page sends nothing that writes; its answer here is what a dev server would say)
  await page.evaluate(() => { const f = window.fetch; window.fetch = (u, i) => (i?.method === 'POST' && String(u).startsWith('/__engine') ? (window.__wrote(i.body), Promise.resolve(new Response('{"ok":true}'))) : f(u, i)); });
  const open = async (name) => { await page.locator('.fr-top [aria-label^="New or open"]').click(); await page.getByRole('menuitem', { name, exact: true }).click(); await page.waitForTimeout(500); };

  await step('tables', async () => {
    await open('Tables');
    await page.getByLabel('A new table').click();
    await page.locator('.en-doc .gx-new input, .en-doc form input, .en-doc .gx-pane input').first().fill('check.prices'); await page.keyboard.press('Enter');
    await page.waitForSelector('.en-sheet table');
    const c = page.locator('.en-sheet input[data-r="0"][data-c="value"]');
    await c.fill('12.5'); check(await c.inputValue() === '12.5', 'a number typed in a cell');
    await c.fill('abc'); check(await c.evaluate((e) => e.classList.contains('bad')), 'letters in a number are marked'); await c.blur(); check(await c.inputValue() === '12.5', 'and put back');
    await page.getByLabel('Add a column').click(); await page.waitForTimeout(150);
    await page.locator('.en-sheet input[data-r="0"][data-c=""]').focus();
    await page.evaluate(() => { const d = new DataTransfer(); d.setData('text/plain', 'trotro\t5\t1\ntaxi\t30\t2\nokada\t12\t3'); document.activeElement.dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true })); });
    await page.waitForTimeout(150);
    check(await page.locator('.en-sheet tbody tr').count() === 3 && await page.locator('.en-sheet input[data-r="1"][data-c="value"]').inputValue() === '30', 'three rows pasted from a spreadsheet');
    const n = page.locator('.en-sheet .en-n button');
    await n.nth(0).click(); await n.nth(2).click({ modifiers: ['Shift'] }); const range = await page.locator('.en-sheet tr.on').count();
    await n.nth(1).click({ modifiers: ['Meta'] }); check(range === 3 && await page.locator('.en-sheet tr.on').count() === 2, 'Shift takes a range of rows, ⌘ takes one out');
    await shot('tables');
    await page.keyboard.press('Delete'); check(await page.locator('.en-sheet tbody tr').count() === 1, 'the rows picked deleted');
    await page.keyboard.press('Meta+z'); check(await page.locator('.en-sheet tbody tr').count() === 3, 'and undone');
    await page.keyboard.press('Meta+s'); await page.waitForTimeout(300);
    check(wrote.at(-1)?.file === 'check.prices.table.json' && wrote.at(-1).data.rows[1].id === 'taxi', 'saved as its own file');
  });
  await step('panels', async () => {
    await open('Panels');
    await page.locator('.en-doc:visible .gx-pane button', { hasText: 'pause' }).first().click(); await page.waitForTimeout(400);
    await shot('panels');
    const b = page.locator('.en-screen-in button', { hasText: 'Save the game' });
    const q = await b.boundingBox(); await page.mouse.click(q.x + q.width / 2, q.y + q.height / 2); await page.waitForTimeout(150);
    check((await page.locator('.en-part.on').innerText()).includes('Save the game'), 'a part picked in the picture');
    const had = await page.locator('.en-screen-in .gs-button').count(); await page.getByLabel('Add: Button').click(); await page.waitForTimeout(150); check(await page.locator('.en-screen-in .gs-button').count() === had + 1, 'a button added after it');
    await page.keyboard.press('Alt+ArrowUp'); await page.waitForTimeout(100);
    const order = await page.locator('.en-screen-in .gs-button').allInnerTexts(); check(order[2] === 'Save the game', `moved up (${order.join(', ')})`);
    await page.keyboard.press('Delete'); check(await page.locator('.en-screen-in .gs-button').count() === had, 'deleted');
    await page.locator('.en-part', { hasText: 'Settings' }).dragTo(page.locator('.en-part', { hasText: 'Play on' }), { targetPosition: { x: 60, y: 3 } }); await page.waitForTimeout(150);
    check((await page.locator('.en-screen-in .gs-button').allInnerTexts())[0] === 'Settings', 'dragged to the top in the list of parts');
    await page.keyboard.press('Meta+z');
    await page.getByRole('radio', { name: 'Phone' }).click(); await page.waitForTimeout(200); await shot('panels-phone'); await page.getByRole('radio', { name: 'Screen' }).click();
    await page.locator('.en-doc:visible .gx-pane button', { hasText: 'settings' }).first().click(); await page.waitForTimeout(300); await shot('panels-settings');
    await page.locator('[data-dock-tab="look"]:visible').first().click(); await page.waitForTimeout(200); await shot('panels-look');
  });
  await step('errors', async () => {
    await page.locator('.fr-top button', { hasText: 'City' }).first().click();
    await page.evaluate(() => { setTimeout(() => { throw new Error('broken on purpose'); }, 0); }); await page.waitForTimeout(400);
    await page.locator('.en-faults').click(); await page.waitForTimeout(300);
    check((await page.locator('.en-fault h3').innerText()).includes('broken on purpose'), 'an error is kept and shown'); await shot('errors');
    check(await page.locator('.en-faults').count() === 0, 'and no longer counted once looked at');
  });
  await step('area', async () => {
    await page.reload(); await page.waitForSelector('.fr-rail .fr-tl'); await page.waitForTimeout(800);
    await page.evaluate(() => window.__accra.editor.store.getState().setTool('place.trigger'));
    const v = await page.locator('.viewport-host').first().boundingBox(), x = v.x + v.width / 2, y = v.y + v.height * 0.6;
    for (const [a, b] of [[-140, -40], [120, -50], [150, 70], [-120, 80]]) { await page.mouse.move(x + a, y + b, { steps: 3 }); await page.mouse.click(x + a, y + b); await page.waitForTimeout(350); }
    await page.keyboard.press('Enter'); await page.waitForTimeout(400);
    const e = await page.evaluate(() => { const s = window.__accra.editor.store.getState(); return { n: Object.values(s.entities).filter((q) => q.kind === 'trigger').length, sel: s.selectedIds }; });
    check(e.n === 1, 'an area drawn is a row in Scene entities');
    await page.waitForTimeout(300); await shot('area');
  });
} finally { await browser.close(); }
console.log(fail.length ? `${fail.length} failed` : 'all passed'); process.exit(fail.length ? 1 : 0);
