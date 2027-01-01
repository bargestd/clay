// The window's own bar on the city's page (src/platform/bar.ts), in Electron from the checkout: room for the window's buttons, what moves the
// window and what is pressed, the strip where there is no bar (loading, the game), and the bar's right-click menus. Nothing is saved.
//   npm run build:host, then node apps/desktop/barcheck.mjs [--shots=<folder>]        (about a minute; its window comes up)
import { mkdtempSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const HERE = import.meta.dirname, TREE = resolve(HERE, '../..'), args = Object.fromEntries(process.argv.slice(2).map((a) => a.replace(/^--/, '').split('=')));
const { _electron } = await import(join(TREE, 'node_modules/playwright/index.mjs')), { default: exe } = await import(join(HERE, 'node_modules/electron/index.js'));
let bad = 0;
const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) bad++; }, wait = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (f, ms = 8000) => { for (const t = Date.now(); Date.now() - t < ms;) { if (await f()) return true; await wait(150); } return false; };
const tmp = realpathSync(mkdtempSync(join(tmpdir(), 'clay-bar-')));
const app = await _electron.launch({ executablePath: exe, args: [HERE, TREE], env: { ...process.env, CLAY_HOME: join(tmp, 'home'), CLAY_PROJECTS: join(tmp, 'own'), CLAY_USER_DATA: join(tmp, 'user') } });
try {
  const page = await app.firstWindow(), shot = (n) => (args.shots ? page.screenshot({ path: join(args.shots, `${n}.png`) }) : null), errors = [];
  page.on('pageerror', (e) => errors.push(e.message.slice(0, 200)));
  // (never a Save: this is the real city)
  await page.route((u) => /\/__(world|graphs|save)/.test(u.pathname), (r) => (r.request().method() === 'GET' ? r.continue() : r.abort()));
  const strip = () => page.evaluate(() => { const s = document.querySelector('.win-strip'), c = s && getComputedStyle(s); return c ? `${c.display} ${c.height} ${c.webkitAppRegion}` : 'none'; });
  check(await until(async () => (await strip().catch(() => '')) === 'block 30px drag', 60000), 'while the city loads, a strip along the top moves the window');
  await page.waitForFunction(() => window.__accra?.editor, null, { timeout: 120000, polling: 300 });
  await page.waitForFunction(() => getComputedStyle(document.getElementById('loading')).display === 'none', null, { timeout: 150000, polling: 300 });
  await page.evaluate(() => window.__accra.editor.setOpen(true));
  await page.locator('.fr-top').waitFor({ timeout: 30000 });
  // (what the window takes as held, point by point along the bar, as Chromium counts it: the last region over a point)
  const along = () => page.evaluate(() => {
    const top = document.querySelector('.fr-top'), b = top.getBoundingClientRect(), of = [top, ...top.querySelectorAll('*')].map((e) => [e.getBoundingClientRect(), getComputedStyle(e).webkitAppRegion]);
    const at = (x) => { let r = 'none'; for (const [q, v] of of) if (v !== 'none' && q.width && x >= q.left && x < q.right) r = v; return r; };
    // (a button's own edge falls between two pixels: a pixel in from it is counted)
    let held = 0, pressedWrong = []; for (let x = 0; x < b.width; x++) { const h = at(x) === 'drag', on = document.elementFromPoint(x, 23)?.closest('button, a, input'), q = on?.getBoundingClientRect(); if (h) held++; if (h && on && x > q.left + 1 && x < q.right - 1) pressedWrong.push(on.textContent || on.ariaLabel); }
    return { height: b.height, left: top.querySelector('button').getBoundingClientRect().left, held: held / b.width, wrong: [...new Set(pressedWrong)] };
  });
  const a = await along();
  check(a.height === 46 && a.left === 84, `the bar is 46 px, and starts clear of the window's buttons (${a.height}, ${a.left})`);
  check(a.held > 0.4 && !a.wrong.length, `${Math.round(a.held * 100)}% of the bar moves the window, and no button does (${a.wrong})`);
  check((await strip()).startsWith('none'), 'the strip is gone while the bar is there');
  await shot('bar');
  const menu = async (x, y = 23) => { await page.mouse.click(x, y, { button: 'right' }); await wait(250); return page.evaluate(() => [...document.querySelectorAll('.ctx-pane')].map((m) => m.innerText).join('\n')); };
  const w = await page.evaluate(() => innerWidth), m = await menu(w / 2);
  check(['Minimise', 'Zoom', 'Full screen', 'New or open', 'Dock tabs', 'Settings'].every((t) => m.includes(t)), `a right click on the bar: ${m.replace(/\s*\n\s*/g, ' | ')}`);
  await shot('menu'); await page.keyboard.press('Escape'); await wait(200);
  const tab = await page.locator('.fr-doc').first().boundingBox(), t = await menu(tab.x + 10);
  check(/Close every other tab/.test(t), `and on a tab: ${t.replace(/\s*\n\s*/g, ' | ')}`); await page.keyboard.press('Escape');
  const win = (f) => app.evaluate(({ BrowserWindow }, f) => BrowserWindow.getAllWindows()[0][f](), f);
  await menu(w / 2); await page.getByText('Full screen', { exact: true }).click();
  check(await until(() => win('isFullScreen')) && await until(async () => (await along()).left === 8), 'Full screen: it fills the screen, and the bar has no gap for the buttons');
  await menu(w / 2); await page.getByText('Leave full screen', { exact: true }).click();
  check(await until(async () => !(await win('isFullScreen'))) && await until(async () => (await along()).left === 84), 'and back');
  await wait(800); await menu(w / 2); await page.getByText('Minimise', { exact: true }).click();
  check(await until(() => win('isMinimized')), 'Minimise'); await win('restore');
  await page.evaluate(() => window.__accra.editor.setOpen(false));
  check(await until(async () => (await strip()) === 'block 30px drag'), 'with the editor shut, the strip is back');
  check(!errors.length, `no errors ${errors.join(' | ')}`);
  if (args.hold) await wait(Number(args.hold) * 1000);
} finally { await app.close().catch(() => {}); rmSync(tmp, { recursive: true, force: true }); }
process.exit(bad ? 1 : 0);
