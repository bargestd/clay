// The Scripts window as a code editor: its tabs and two views, the console's places, the right-click menus, the text tools, several carets, the
// way to another program, the files' icons. In a real editor, on a project of its own.
//   node tools/editor/tabscheck.mjs [--shots=<folder>] [--headed]      (CLAY_PAGE: another built page; CLAY_HOST: another clay-host)
import { spawn } from 'node:child_process';
import { chmod, cp, mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { codeBox } from './codebox.mjs';

const ROOT = new URL('../..', import.meta.url).pathname.replace(/\/$/, ''), args = Object.fromEntries(process.argv.slice(2).map((a) => a.replace(/^--/, '').split('=')));
const KEY = 't'.repeat(32), wait = (ms) => new Promise((r) => setTimeout(r, ms));
let bad = 0; const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) bad++; return ok; };
const until = async (f, ms = 6000) => { for (const t = Date.now(); Date.now() - t < ms;) { if (await f()) return true; await wait(50); } return false; };
const tmp = await mkdtemp(join(tmpdir(), 'clay-tabs-')), P = join(tmp, 'projects/mine');
let host, browser;
setTimeout(() => { console.log('FAIL it did not end in two minutes'); host?.kill(); process.exit(1); }, 120000).unref();
try {
  await cp(join(ROOT, 'templates/blank'), P, { recursive: true })
  await mkdir(join(P, 'scripts'), { recursive: true });
  const src = (n) => `import { Script } from 'clay/script';\n\nexport default class ${n} extends Script {\n  start() {\n    console.log('${n} is here');\n  }\n}\n`;
  for (const n of ['One', 'Two', 'Three']) await writeFile(join(P, `scripts/${n.toLowerCase()}.js`), src(n));
  // (a program that only writes down what it was asked to open)
  const opener = join(tmp, 'opener.sh'), opened = join(tmp, 'opened.txt'); await writeFile(opener, `#!/bin/sh\necho "$@" >> "${opened}"\n`); await chmod(opener, 0o755);
  host = spawn(process.env.CLAY_HOST ?? join(ROOT, 'wasm/target/native/clay-host'), ['--port=0', `--key=${KEY}`, `--page=${process.env.CLAY_PAGE ?? join(ROOT, 'dist-editor')}`, `--root=${ROOT}`, `--projects=${join(tmp, 'projects')}`, `--home=${join(tmp, 'home')}`], { stdio: ['ignore', 'pipe', 'inherit'], env: { ...process.env, CLAY_OPENER: opener } });
  const base = await new Promise((ok, no) => { host.on('error', no); host.stdout.on('data', (d) => { const m = /http:\/\/localhost:\d+/.exec(d); if (m) ok(m[0]); }); });
  browser = await chromium.launch({ channel: 'chromium', headless: !('headed' in args), args: ['--use-angle=metal', '--enable-gpu', '--mute-audio'] });
  const cx = await browser.newContext({ viewport: { width: 1360, height: 820 }, permissions: ['clipboard-read', 'clipboard-write'] }), page = await cx.newPage(), errors = []; page.setDefaultTimeout(6000);
  page.on('pageerror', (e) => errors.push(e.message));
  const shot = (n) => (args.shots ? page.screenshot({ path: join(args.shots, `${n}.png`) }) : null);
  const load = async () => { await page.goto(`${base}/project.html?key=${KEY}&p=mine`); await page.waitForFunction(() => window.__accra?.editor?.open, null, { timeout: 60000 }); };
  const openDoc = async () => { await page.getByRole('button', { name: 'New or open' }).or(page.locator('.fr-docs .fr-ib')).first().click(); await page.getByText('Scripts', { exact: true }).last().click(); await page.locator('.fd-row').first().waitFor(); };
  const row = (n) => page.locator('.fd-row', { hasText: new RegExp(`^${n}`) }), view = (i) => page.locator('.sc-one').nth(i), tabs = (i) => view(i).locator('.ctv-tab').evaluateAll((l) => l.map((e) => e.dataset.id.replace('.js', '')).join());
  const item = (n) => page.getByRole('menuitem', { name: n }).or(page.locator('[role^=menuitem]', { hasText: n })).first();
  await load(); await openDoc();

  // tabs
  for (const n of ['one', 'two', 'three']) { await row(n).click(); await page.locator('.ctv-tab[aria-selected=true]', { hasText: `${n}.js` }).waitFor(); }
  check(await tabs(0) === 'one,two,three', 'a script opened has a tab, beside those open already');
  const h = await page.evaluate(() => ['.sc-one .ctv-head', '.dock-group-header'].map((s) => [...document.querySelectorAll(s)].filter((e) => e.checkVisibility({ visibilityProperty: true })).at(-1)?.getBoundingClientRect()).map((r) => r && [r.top, r.height].join()));
  check(h[0] === h[1], `its row stands level with the dock's head, and as high (${h.join(' | ')})`);
  check(await view(0).locator('.ctv-tab svg').count() >= 3, 'each with the icon of what it is written in'); await shot('tabs-1');
  await view(0).locator('.ctv-tab', { hasText: 'two.js' }).locator('.ctv-tab-x').click({ force: true });
  check(await until(async () => await tabs(0) === 'one,three'), 'its cross closes it');
  await row('two').click(); await codeBox(page).waitFor();

  // two views
  await view(0).locator('.ctv-tab', { hasText: 'one.js' }).click({ button: 'right' }); await item('Split, and move this over').click();
  check(await until(async () => await page.locator('.sc-one').count() === 2 && await tabs(1) === 'one'), 'split from a tab\'s menu: two views'); await shot('tabs-2');
  await view(0).locator('.ctv-tab', { hasText: 'three.js' }).dragTo(view(1).locator('.ctv-tab').first());
  check(await until(async () => (await tabs(1)).split(',').sort().join() === 'one,three' && await tabs(0) === 'two'), 'a tab carried to the other view'); await wait(200);
  await view(1).locator('.cm-content').click(); await page.keyboard.press('ControlOrMeta+End'); await page.keyboard.type('// right');
  check(await until(async () => await view(1).locator('.ctv-tab-dirty').count() === 1 && await view(0).locator('.ctv-tab-dirty').count() === 0), 'typed in one view, its tab says it is not saved'); await page.keyboard.press('ControlOrMeta+s');
  check(await until(async () => /\/\/ right$/.test(await readFile(join(P, `scripts/${(await view(1).locator('.ctv-tab[aria-selected=true]').getAttribute('data-id'))}`), 'utf8'))), 'and saved with the key');
  check(await page.locator('.statusbar .ck-foot').count() === 1 && /Ln|:/.test(await page.locator('.statusbar .ck-foot').textContent()), 'where the caret is stands in the window\'s own status bar, for the view in hand');
  await load(); await openDoc(); check(await until(async () => await page.locator('.sc-one').count() === 2), 'loaded again: as it was left');
  for (const _ of [0, 1]) { await view(1).locator('.ctv-tab').first().click(); await view(1).locator('.ctv-tab').first().click({ button: 'middle' }); await wait(150); }
  check(await until(async () => await page.locator('.sc-one').count() === 1), 'its last tab closed: the view goes'); await row('one').click();

  // the console
  const low = (w) => page.locator(w === 'under' ? '.fr-under .fr-low' : '.fr-low:not(.fr-under .fr-low)'), put = async (name) => { await page.locator('.fr-low').getByRole('button', { name: /menu|More/i }).first().click(); await item(name).click(); };
  check(await low('under').count() === 1 && (await low('under').boundingBox()).y > 500, 'the console is under the view to begin with'); await shot('console-under');
  await put('Along the bottom'); check(await until(async () => await low('bottom').count() === 1 && await low('under').count() === 0 && (await low('bottom').boundingBox()).width > (await page.locator('.sc-views').boundingBox()).width + 200), 'along the whole bottom, under the docks too'); await shot('console-bottom');
  await put('Dock it back'); check(await until(async () => await page.locator('.dock-group .sc-says, .dock-slot .sc-says').count() === 1 && await page.locator('.fr-low').count() === 0), 'a tab in the dock'); await shot('console-dock');
  await page.locator('.fr-rail .fr-tl[aria-label^=Console], .fr-rail .fr-tl[title^=Console]').first().click({ button: 'right' }); await item('Under the view').click(); await low('under').waitFor(); await page.getByRole('button', { name: 'Hide Console' }).click(); check(await until(async () => await page.locator('.fr-low').count() === 0), 'hidden'); await page.locator('.statusbar .sc-foot-btn').click(); check(await until(async () => await low('under').count() === 1), 'and back from the status bar');
  // the tabs' own menu
  const kebab = (i = 0) => view(i).getByRole('button', { name: 'Tabs menu' }); await kebab().click(); await wait(300); await shot('tabs-menu'); await item('Split down').click(); check(await until(async () => await page.locator('.sc-one').count() === 2 && (await view(1).boundingBox()).y > (await view(0).boundingBox()).y + 50), 'split down: one over the other'); await wait(200); await shot('tabs-down');
  await kebab(1).click(); await item('Change orientation').click(); check(await until(async () => (await view(1).boundingBox()).x > (await view(0).boundingBox()).x + 50), 'turned: beside each other');
  const long = Array.from({ length: 200 }, (_, i) => `// line ${i}`).join('\n'); await view(0).locator('.cm-content').fill(long); await kebab().click(); await item('Sync scroll').click(); await view(0).locator('.cm-scroller').hover(); await page.mouse.wheel(0, 900); check(await until(async () => { const [a, b] = await page.evaluate(() => [...document.querySelectorAll('.sc-one .cm-scroller')].map((e) => e.scrollTop)); return a > 400 && Math.abs(a - b) < 2; }), 'they scroll together');
  await kebab().click(); await item('Unsplit').click(); check(await until(async () => await page.locator('.sc-one').count() === 1), 'one again');
  await kebab().click(); await item('Configure editor tabs…').click(); await page.getByText('Editor tabs').first().waitFor(); await shot('tabs-settings'); { const at = () => page.locator('.fr-mod, .fr-wsz').first().boundingBox(), a = await at(), h = await page.locator('.fr-mod header h2, .fr-wsz header h2').first().boundingBox(); await page.mouse.move(h.x + 6, h.y + 6); await page.mouse.down(); await page.mouse.move(h.x + 66, h.y + 36, { steps: 4 }); await page.mouse.up(); const b = await at(); check(Math.round(b.x - a.x) === 60 && Math.round(b.y - a.y) === 30, 'Settings goes with its head, as Assets does'); } await page.keyboard.press('Escape');
  await page.keyboard.press('ControlOrMeta+s'); await wait(300); await kebab().click(); await item('Close all tabs in the group').click(); check(await until(async () => await page.locator('.ctv-tab').filter({ visible: true }).count() === 0 || await tabs(0) === ''), 'all of them closed'); await row('one').click();

  // the code's own menu, and the text tools
  const box = codeBox(page); await box.waitFor(); await box.fill('helloBigWorld'); await box.on('helloBigWorld'); await page.locator('.cm-line').first().click({ button: 'right', position: { x: 40, y: 8 } });
  await item('Change the text').waitFor(); await shot('menu-code'); await item('Change the text').hover(); await item('Case').hover(); await item('snake_case').first().waitFor(); await shot('menu-text'); await page.getByRole('menuitem', { name: 'snake_case', exact: true }).or(page.locator('[role^=menuitem]').filter({ hasText: /^snake_case$/ })).first().click();
  check(await until(async () => await box.text() === 'hello_big_world'), 'a name written another way from the menu') || console.log(await box.text());
  await box.fill('bigDoor\nsmallGate'); await box.press('ControlOrMeta+a'); await box.press('Shift+Alt+g'); await box.press('Shift+Home'); await box.press('ControlOrMeta+u'); const once = await until(async () => await box.text() === 'big-door\nsmall-gate'); await box.press('ControlOrMeta+u'); check(once && await until(async () => await box.text() === 'BIG-DOOR\nSMALL-GATE'), 'two names picked, and ⌘U writes both the next way, and the next') || console.log(await box.text());
  await box.fill('pear\napple\nfig'); await box.press('ControlOrMeta+a'); await box.press('Alt+m'); await page.keyboard.type('A to Z'); await page.keyboard.press('Enter'); check(await until(async () => await box.text() === 'apple\nfig\npear'), 'lines sorted from Change the text (its key)') || console.log(await box.text());
  await box.fill('a\nb\nc'); await box.press('ControlOrMeta+a'); await box.press('Shift+Alt+g'); await page.keyboard.type(';'); check(await until(async () => await box.text() === 'a;\nb;\nc;'), 'a caret at the end of each line picked') || console.log(await box.text());
  await box.fill('a\nb\nc'); await box.press('ControlOrMeta+Home'); await box.press('Control+Alt+ArrowDown'); await box.press('Control+Alt+ArrowDown'); await page.keyboard.type('- '); check(await until(async () => await box.text() === '- a\n- b\n- c'), 'carets on the lines below') || console.log(await box.text());
  await box.fill('aa\nbb'); await box.press('ControlOrMeta+Home'); const second = await page.locator('.cm-line').nth(1).boundingBox(); await page.keyboard.down('Alt'); await page.mouse.click(second.x + 6, second.y + 8); await page.keyboard.up('Alt'); await page.keyboard.type('x'); check(await until(async () => await box.text() === 'xaa\nxbb'), 'a second caret with Alt and a click') || console.log(await box.text());

  // ⌘ and a click
  await box.fill("import { Script } from 'clay/script';\nfunction swing() { return 1; }\nexport default class One extends Script {\n  start() { swing(); }\n}\n"); await wait(1500);
  const at = await box.on('swing', 1); await page.keyboard.down('ControlOrMeta'); await page.mouse.move(at[0] + 1, at[1]); check(await until(async () => await page.locator('.ck-link').count() === 1), 'held, ⌘ or Ctrl underlines the name under the pointer'); await shot('link'); await page.mouse.click(...at); await page.keyboard.up('ControlOrMeta');
  check(await until(async () => await page.evaluate(() => { const s = getSelection(), l = s.anchorNode?.parentElement?.closest('.cm-line'); return /^function swing/.test(l?.textContent ?? ''); })), 'and a click goes to where it is made');

  // the list's menu, another name, another program
  await box.press('ControlOrMeta+s'); await row('two').click({ button: 'right' }); await item('Rename').waitFor(); await shot('menu-list'); await item('Show in its folder').click();
  check(await until(async () => /two\.js/.test(await readFile(opened, 'utf8').catch(() => ''))), 'shown in its folder'); await row('two').click({ button: 'right' }); await item('Open in').hover(); await item('The program for text').click(); check(await until(async () => (await readFile(opened, 'utf8')).trim().split('\n').length === 2), 'opened in another program') || console.log(await readFile(opened, 'utf8'));
  await row('two').click({ button: 'right' }); await item('Rename').click(); await page.getByLabel('Its name').fill('twice'); await page.getByRole('button', { name: 'Rename', exact: true }).click(); check(await until(async () => await row('twice').count() === 1 && !(await readFile(join(P, 'scripts/two.js')).catch(() => null))), 'called something else');
  await page.getByRole('button', { name: /^Guide/ }).or(page.getByRole('tab', { name: /^Guide/ })).first().click(); check(await until(async () => await page.locator('.sc-guide .ck-ink span[class^=ck-]').count() > 20), 'the guide\'s code is in colour'); await shot('guide');
  check(!errors.length, `nothing thrown ${errors.join(' | ')}`);
} catch (e) { check(false, e.message.split('\n').slice(0, 4).join(' ')); if (args.shots) await browser?.contexts()[0]?.pages()[0]?.screenshot({ path: join(args.shots, 'failed.png') }).catch(() => {}); }
await browser?.close(); host?.kill(); await rm(tmp, { recursive: true, force: true });
console.log(bad ? `${bad} wrong` : 'all right'); process.exit(bad ? 1 : 0);
