// The quick row (src/editor/ui/QuickMenu.tsx) in the car editor's Panels view, on the blank editor: alone after a click, over the right-click menu, never on
// top of it, in the window at its edges, put away as it should be, and a panel's button putting the triangles in that panel. Nothing is saved.
//   node tools/editor/quickcheck.mjs [--base=http://127.0.0.1:5173/] [--shots=<folder>] [--car=<id>]
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { launchGpuBrowser } from '../lib.mjs';
const args = Object.fromEntries(process.argv.slice(2).map((a) => a.replace(/^--/, '').split('='))), base = args.base ?? 'http://127.0.0.1:5173/', CAR = args.car ?? 'mercedes-benz-g-class-w263';
if (args.shots) mkdirSync(args.shots, { recursive: true });
let bad = 0; const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) bad++; };
const browser = await launchGpuBrowser();
try {
  const page = await browser.newPage({ viewport: { width: 1600, height: 960 }, deviceScaleFactor: 2 }), errors = [];
  page.on('pageerror', (e) => { errors.push(e.message); console.log('     page:', e.message.slice(0, 300)); });
  await page.route('**/__world*', (r) => (r.request().method() === 'GET' ? r.continue() : r.abort()));
  await page.goto(`${base}playground/editor.html`); await page.waitForFunction(() => window.__accra?.editor?.open, null, { timeout: 60000, polling: 200 });
  const shot = async (n, clip) => { if (args.shots) { await page.waitForTimeout(350); await page.screenshot({ path: join(args.shots, `${n}.png`), clip }); } };
  await page.evaluate(async (id) => { const l = await (await import('/src/editor/vehiclePreview.ts')).vehicleList(`${window.__accra.editor.host.dataRoot}npc/`); (await import('/src/editor/ui/VehiclesLibrary.tsx')).openVehicles(l.find((x) => x.name === id).slot); }, CAR);
  await page.locator('.veh-stage canvas').waitFor(); await page.getByRole('tab', { name: 'Edit', exact: true }).click();
  await page.waitForFunction(() => document.querySelector('.veh-count') && !document.querySelector('.fmod-stage .fmod-wait'), null, { timeout: 60000 });
  const b = await page.locator('.veh-stage').boundingBox(), at = [b.x + b.width / 2, b.y + b.height / 2], row = page.locator('.qm-row'), menu = page.locator('.ctx-pane').first();
  await shot('1-parts');
  await page.mouse.click(...at); await page.waitForTimeout(300); check(!(await row.count()), 'in the Parts view a click shows no row'); await page.keyboard.press('Escape');
  await page.locator('.veh-view [role="radio"][title^="Panels:"]').click();
  await page.mouse.click(...at); await row.waitFor(); let r = await row.boundingBox();
  check(r.y + r.height < at[1] && r.x < at[0] && r.x + r.width > at[0], 'in the Panels view it stands over what was clicked'); check(await row.locator('button').count() >= 8 && await row.getByRole('button', { name: 'As found' }).count() === 1, 'a button for each panel, the body, and As found'); await shot('2-alone');
  const pressed = () => row.locator('button[aria-pressed="true"]').evaluateAll((l) => l.map((x) => x.dataset.tip)), names = async () => page.locator('.veh-isnow-row').innerText();
  await row.getByRole('button', { name: 'Bonnet' }).hover(); await page.waitForTimeout(500); await shot('3-tip');
  await row.getByRole('button', { name: 'Bonnet' }).click(); await page.waitForTimeout(300); check(!(await row.count()), 'a button puts it away'); check(/Bonnet/.test(await names()), `the triangles are in the bonnet (${(await names()).replace(/\s+/g, ' ')})`);
  await page.mouse.click(...at, { button: 'right' }); await menu.waitFor(); await page.waitForTimeout(200); r = await row.boundingBox(); let m = await menu.boundingBox();
  check(r.y >= 8 && r.y + r.height <= m.y && m.y + m.height <= 960, `over the right-click menu and clear of it (${Math.round(m.y - r.y - r.height)} px)`); check(String(await pressed()) === 'Bonnet', 'the panel they are in is the one lit'); await shot('4-menu');
  await page.getByRole('menuitem', { name: 'Make it a panel' }).hover(); await page.waitForTimeout(250); await shot('5-submenu');
  // (its groups are rows that open: no taller than half the window, nothing lost)
  check(m.height < 420, `the menu is short (${Math.round(m.height)} px)`);
  const inside = { Change: ['Move', 'Turn', 'Stretch', 'Split into four', 'Flip', 'Parts as packed'], Select: ['A click takes', 'All', 'None', 'Invert', 'Wheels', 'Every one of a part', 'Every one of a panel'], View: ['As the game draws it', 'Parts', 'Panels', 'Mesh', 'See through', 'Selection only'] };
  for (const [g, l] of Object.entries(inside)) {
    await page.getByRole('menuitem', { name: g, exact: true }).hover(); await page.waitForTimeout(350);
    const has = (await page.locator('.ctx-pane').nth(1).innerText()).split('\n').map((x) => x.trim()), gone = l.filter((x) => !has.includes(x));
    check(!gone.length, `${g} opens with all of its own${gone.length ? `: not ${gone}` : ''}`); await shot(`6-${g.toLowerCase()}`);
  }
  await page.keyboard.press('Escape'); await page.waitForTimeout(200); check(!(await row.count()) && !(await menu.count()), 'Escape puts both away');
  // (low in the picture, where the menu turns upward)
  await page.mouse.click(at[0], b.y + b.height - 6, { button: 'right' }); await menu.waitFor(); await page.waitForTimeout(200); m = await menu.boundingBox(); if (await row.count()) { r = await row.boundingBox(); check(r.y >= 8 && r.y + r.height <= m.y, 'by the bottom edge too'); await shot('6-low'); }
  await page.keyboard.press('Escape'); await page.mouse.click(...at, { button: 'right' }); await row.getByRole('button', { name: 'As found' }).click(); await page.waitForTimeout(300); check(!(await menu.count()) && !(await row.count()) && /as found/.test(await names()), 'As found from over the menu gives them back, and both go');
  await page.keyboard.press('Escape'); await page.mouse.click(...at); await row.waitFor(); await page.mouse.move(...at); await page.mouse.wheel(0, 60); await page.waitForTimeout(200); check(!(await row.count()), 'the wheel puts it away');
  await page.keyboard.press('Escape'); await page.mouse.click(...at); await row.waitFor(); await page.keyboard.press('Escape'); await page.waitForTimeout(200); check(!(await row.count()), 'Escape lets the selection go, and the row with it');
  check(!errors.length, `no errors ${errors.slice(0, 2)}`);
} catch (e) { check(false, String(e.stack).split('\n').slice(0, 8).join('\n')); } finally { await browser.close(); }
console.log(bad ? `${bad} FAILED` : 'all right'); process.exit(bad ? 1 : 0);
