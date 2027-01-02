// The Scripts window's own places (Kobina, 2 Jan 2027): Files and Git on the left, no options bar, tabs carried from one rail to the other; scripts in
// folders, moved with what they take in and what has them on; names asked for in a window; git on a project of its own; the window of Assets carried
// by its head; and the editor's colour. On a project and a home of its own: nothing of this computer's is touched, its git neither.
// Its two halves (the files and git; the graph and the frame) run beside each other, each with a project of its own.
//   node tools/editor/filescheck.mjs [--part=files|graph] [--shots=<folder>] [--headed]
import { execFileSync, spawn } from 'node:child_process';
import { cp, mkdir, mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { glb } from './codebox.mjs';

const ROOT = new URL('../..', import.meta.url).pathname.replace(/\/$/, ''), args = Object.fromEntries(process.argv.slice(2).map((a) => a.replace(/^--/, '').split('=')));
if (!args.part) { const one = (p) => new Promise((ok) => { const c = spawn(process.execPath, [process.argv[1], `--part=${p}`, ...process.argv.slice(2)], { stdio: ['ignore', 'pipe', 'inherit'] }); let t = ''; c.stdout.on('data', (d) => { t += d; }); c.on('close', (n) => { console.log(t.trimEnd()); ok(n); }); }); process.exit((await Promise.all(['files', 'graph'].map(one))).some(Boolean) ? 1 : 0); }
const KEY = 'f'.repeat(32), wait = (ms) => new Promise((r) => setTimeout(r, ms));
let bad = 0; const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) bad++; return ok; };
const until = async (f, ms = 6000) => { for (const t = Date.now(); Date.now() - t < ms;) { if (await f()) return true; await wait(50); } return false; };
const tmp = await mkdtemp(join(tmpdir(), 'clay-files-')), P = join(tmp, 'projects/mine'), S = join(P, 'scripts'), there = (p) => stat(p).then(() => true, () => false), text = (f) => readFile(join(S, f), 'utf8');
// (git as on a computer where nothing is set)
const env = { ...process.env, HOME: join(tmp, 'me'), GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: join(tmp, 'me/.gitconfig'), CLAY_OPENER: '/usr/bin/true' }, git = (...a) => execFileSync('git', a, { cwd: P, env, encoding: 'utf8' }).trim();
let host, browser;
setTimeout(() => { console.log('FAIL it did not end in 100 s'); host?.kill(); process.exit(1); }, 100000).unref();
const turner = (more = '') => `${more}import { Script } from 'clay/script';\n\nexport default class Turner extends Script {\n  update(dt) {\n    this.thing.turn += 10 * dt;\n  }\n}\n`;
try {
  await mkdir(join(tmp, 'me'), { recursive: true }); await cp(join(ROOT, 'templates/blank'), P, { recursive: true }); await cp(join(ROOT, 'templates'), join(tmp, 'templates'), { recursive: true });
  for (const d of ['icons', 'clay']) await cp(join(ROOT, 'public', d), join(tmp, 'public', d), { recursive: true });
  await mkdir(join(P, 'assets')); await writeFile(join(P, 'assets/flag.glb'), glb()); await mkdir(join(S, 'enemies/boss'), { recursive: true });
  await writeFile(join(S, 'ease.js'), 'export const ease = (x) => x * x;\n'); await writeFile(join(S, 'turner.js'), turner("import { ease } from './ease.js';\n// it keeps 'this'\n")); await writeFile(join(S, 'enemies/walk.js'), turner("import { ease } from '../ease.js';\n"));
  const w = JSON.parse(await readFile(join(P, 'world.json'), 'utf8')), thing = { id: 'one', name: 'One', asset: 'imported/flag', x: 0, y: 0, dz: 0, turn: 0, scale: [1, 1, 1], scripts: [{ file: 'turner.js' }] };
  await writeFile(join(P, 'world.json'), JSON.stringify({ ...w, assetFiles: [{ id: 'imported/flag', name: 'flag', file: 'flag.glb', bytes: 300 }], assets: [thing] }));
  host = spawn(process.env.CLAY_HOST ?? join(ROOT, 'wasm/target/native/clay-host'), ['--port=0', `--key=${KEY}`, `--page=${process.env.CLAY_PAGE ?? join(ROOT, 'dist-editor')}`, `--root=${tmp}`, `--home=${join(tmp, 'home')}`], { stdio: ['ignore', 'pipe', 'inherit'], env });
  const base = await new Promise((ok, no) => { host.on('error', no); host.stdout.on('data', (d) => { const m = /http:\/\/localhost:\d+/.exec(d); if (m) ok(m[0]); }); });
  browser = await chromium.launch({ channel: 'chromium', headless: !('headed' in args), args: ['--use-angle=metal', '--enable-gpu', '--mute-audio'] });
  const page = await (await browser.newContext({ viewport: { width: 1360, height: 820 } })).newPage(), errors = []; page.setDefaultTimeout(6000); page.on('pageerror', (e) => errors.push(e.message));
  const shot = (n) => (args.shots ? page.screenshot({ path: join(args.shots, `${n}.png`) }) : null), row = (p) => page.locator(`.fd-row[title^="${p}"]`).first(), seen = () => page.locator('.fd-row > span').allTextContents(), ask = () => page.locator('.fr-ask'), item = (t) => page.locator('.ctx-root').getByText(t, { exact: true }).last();
  const open = async () => { await page.goto(`${base}/project.html?key=${KEY}&p=mine`); await page.waitForFunction(() => window.__accra?.editor?.open, null, { timeout: 40000 }); await page.getByRole('button', { name: 'New or open' }).or(page.locator('.fr-docs .fr-ib')).first().click(); await page.getByText('Scripts', { exact: true }).last().click(); await page.locator('.fd-tree').waitFor(); };
  await open();

  const rails = () => page.evaluate(() => Object.fromEntries(['.fr-rail.left', '.fr-rail:not(.left)'].map((q) => [q.includes('not') ? 'right' : 'left', [...[...document.querySelectorAll(q)].filter((e) => e.checkVisibility({ visibilityProperty: true })).at(-1)?.querySelectorAll('.fr-tl') ?? []].map((e) => e.getAttribute('aria-label') ?? e.textContent)])));
  if (args.part === 'files') {
  // where everything is
  const r0 = await rails(); check(/Files/.test(r0.left[0]) && /Commit/.test(r0.left[1]) && r0.left.length === 2, `on the left: ${r0.left.join(', ')}`) ; check(r0.right.length >= 4 && !r0.right.some((t) => /Files|Commit/.test(t)), `on the right: ${r0.right.join(', ')}`);
  const vis = (q) => page.evaluate((q) => [...document.querySelectorAll(q)].filter((e) => e.checkVisibility({ visibilityProperty: true })).length, q);
  check(await vis('.fr-docw .fr-opts') === 0, 'no options bar over the scripts'); check(await vis('.fr-docw .fr-list') === 0, 'and no list of the frame’s');
  check((await seen()).join() === 'enemies,ease.js,turner.js', `the tree: ${(await seen()).join(', ')}`); await shot('1-files');

  // folders
  await row('enemies').click(); check((await seen()).includes('walk.js') && (await seen()).includes('boss'), 'a folder opens');
  await until(async () => page.locator('.fd-ic svg path').count().then((n) => n > 1));
  await row('turner.js').click(); await page.locator('.cm-content').first().waitFor();
  await row('turner.js').click({ button: 'right' }); await shot('2-menu'); await item('Rename…').click(); await ask().waitFor();
  check(await ask().locator('input').inputValue() === 'turner' && await page.locator('.gx-newrow').count() === 0, 'another name is asked for in a window'); await shot('3-rename');
  await ask().locator('input').fill('ease'); check(await ask().getByRole('alert').textContent() === 'There is one of that name' && await ask().locator('button[type=submit]').isDisabled(), 'one that is taken is said at once');
  await ask().locator('input').fill('Play er/spin'); check(await ask().locator('input').inputValue() === 'play-er/spin', 'and it is put right as it is typed'); await ask().locator('input').fill('player/spin'); await page.keyboard.press('Enter');
  check(await until(async () => await there(join(S, 'player/spin.js')) && !(await there(join(S, 'turner.js')))), 'renamed into a folder that was not there');
  check(await until(async () => (await text('player/spin.js')).startsWith('import { ease } from "../ease.js";\n// it keeps \'this\'\nimport { Script } from \'clay/script\';')), 'what it takes in is found from there, and nothing else of it changed');
  const held = () => page.evaluate(() => JSON.stringify(Object.values(window.__accra.editor.store.getState().entities).flatMap((e) => e.data.scripts ?? [])));
  check(await until(async () => await held() === '[{"file":"player/spin.js"}]'), 'the thing has it on by its new name'); check(await until(async () => /^spin\.js/.test(await page.locator('.sc-tabs [role=tab]').first().textContent())), 'its tab is still open');
  await row('ease.js').dragTo(row('enemies'));
  check(await until(async () => await there(join(S, 'enemies/ease.js')) && (await text('player/spin.js')).includes('"../enemies/ease.js"') && (await text('enemies/walk.js')).includes('"./ease.js"')), 'carried into a folder: both that take it in follow'); await shot('4-moved');
  await page.getByRole('button', { name: 'A new folder' }).click(); await ask().locator('input').fill('ui/parts'); await page.keyboard.press('Enter'); check(await until(() => there(join(S, 'ui/parts'))), 'a folder made in a folder');
  await row('enemies').click({ button: 'right' }); await item('New script…').click(); await page.locator('.sc-made').getByLabel('Its name').fill('jump'); await shot('5-new'); await page.locator('.sc-made').getByRole('button', { name: 'Create' }).click(); check(await until(() => there(join(S, 'enemies/jump.js'))), 'a new script in the folder it was asked from');
  await row('enemies').click({ button: 'right' }); await item('Rename…').click(); await ask().locator('input').fill('foes'); await page.keyboard.press('Enter');
  check(await until(async () => await there(join(S, 'foes/boss')) && (await text('player/spin.js')).includes('"../foes/ease.js"')), 'a whole folder renamed');
  // Ctrl or ⌘ adds, Shift picks a range
  await row('foes/jump.js').click(); await row('player/spin.js').or(row('player')).first().click({ modifiers: ['ControlOrMeta'] }); check(await page.locator('.fd-row.on').count() === 2, 'Ctrl or ⌘ adds to what is picked'); await row('foes/ease.js').click(); await row('foes/walk.js').click({ modifiers: ['Shift'] }); check(await page.locator('.fd-row.on').count() === 3, 'Shift picks from one to the other');
  // it plays from there
  await page.getByRole('button', { name: 'Play', exact: true }).last().click(); const turn = () => page.evaluate(async () => { const d = await window.__accra.editor.host.placedAssets(); for (const [m, ids] of d.owners) { const k = ids.indexOf('one'); if (k >= 0) return m.instanceMatrix.array[k * 16]; } return null; }), a = await turn(); check(await until(async () => await turn() !== a), 'and it plays from its folder, with what it takes in'); await page.getByRole('button', { name: 'Stop', exact: true }).last().click();

  // git
  await page.locator('.fr-rail.left .fr-tl').nth(1).click(); await page.getByRole('button', { name: 'Start with git' }).click(); check(await until(() => there(join(P, '.git'))), 'git started for the project');
  await page.locator('.gt-row').first().waitFor(); await shot('6-git'); const n = await page.locator('.gt-row').count();
  await page.getByLabel('Commit Message').fill('First of it'); await page.getByLabel('Commit .gitignore').uncheck(); await page.locator('.gt-say .fr-go').click();
  await ask().locator('input').fill('Ama'); await page.keyboard.press('Enter'); await until(() => ask().getByText('Your email').count()); await ask().locator('input').fill('ama@example.com'); await page.keyboard.press('Enter');
  check(await until(async () => await page.locator('.gt-row').count() === 1), `committed: ${n - 1} of ${n} files`); check(git('log', '--format=%an %s') === 'Ama First of it' && git('status', '--short') === '?? .gitignore', 'as git has it, and what was not ticked is not in it');
  await page.evaluate(() => {}); await writeFile(join(S, 'foes/walk.js'), (await text('foes/walk.js')).replace('10 * dt', '20 * dt')); const walk = page.locator('.gt-row').filter({ hasText: 'walk.js' }); check(await until(() => walk.count(), 8000), 'changed on the disk: it is in the list'); await walk.click();
  const D = page.locator('.gd'), textOf = (q) => D.locator(q).allTextContents().then((l) => l.join('|'));
  check(await until(async () => /10 \* dt/.test(await textOf('.gd-code.a .gd-row.mod code')) && /20 \* dt/.test(await textOf('.gd-code.b .gd-row.mod code'))), 'what changed in it: before and after beside each other'); check(await D.locator('svg .mod').count() === 1, 'with a ribbon between them'); check(await D.locator('.gd-row [class*=ck-]').count() > 5, 'in the colours of the code'); await shot('7-diff');
  await page.getByRole('radio', { name: 'Unified' }).click(); check(await until(async () => /10 \* dt/.test(await textOf('.gd-row.del code')) && /20 \* dt/.test(await textOf('.gd-row.add code')) && await D.locator('svg').count() === 0), 'and one under the other'); await shot('7-unified'); await page.getByRole('radio', { name: 'Split' }).click();
  // shelved and brought back, in the words of its own menu; then rolled back, asked first
  const bar = (name) => page.locator('.gt-bar').getByRole('button', { name }); await walk.click({ button: 'right' }); await item('Shelve…').click(); await ask().locator('input').fill('Faster'); await page.keyboard.press('Enter'); check(await until(async () => /10 \* dt/.test(await text('foes/walk.js')) && await walk.count() === 0), 'shelved: the file is as it was committed') || console.log(await page.locator('.gt-bad').allTextContents());
  await bar('Shelve, and what').click(); await page.locator('[role^=menuitem]').filter({ hasText: 'Faster' }).click(); check(await until(async () => /20 \* dt/.test(await text('foes/walk.js')) && await walk.count() === 1), 'and brought back from the shelf');
  await bar('How it is shown').click(); await wait(300); await shot('6-eye'); await item('Directory').click(); check(await until(async () => await page.locator('.gt-group.dir').filter({ hasText: 'scripts/foes' }).count() === 1), 'grouped by folder'); await page.locator('.gt-tree').focus(); await page.keyboard.press('Control+p'); check(await until(async () => await page.locator('.gt-group.dir').count() === 0), 'and not, with its key');
  await writeFile(join(P, '.gitignore'), `${await readFile(join(P, '.gitignore'), 'utf8')}\nleft.tmp\n`); await writeFile(join(P, 'left.tmp'), 'x'); await bar('Look again').click(); await bar('How it is shown').click(); await item('Ignored Files').click(); await page.locator('.gt-group').filter({ hasText: 'Ignored Files' }).click(); check(await until(() => page.locator('.gt-row.left').filter({ hasText: 'left.tmp' }).count()), 'what git leaves alone, where it is asked for'); await shot('6-ignored'); await bar('How it is shown').click(); await item('Ignored Files').click();
  await bar('Collapse all').click(); check(await until(async () => await page.locator('.gt-row').count() === 0), 'collapsed'); await bar('Expand all').click(); check(await until(async () => await page.locator('.gt-row').count() === 2), 'and expanded');
  await walk.click(); await bar('Roll back').click(); await ask().getByRole('button', { name: 'Roll back' }).click(); check(await until(async () => /10 \* dt/.test(await text('foes/walk.js'))), 'rolled back, asked once');
  await page.getByLabel('Amend').check(); check(await page.getByLabel('Commit Message').inputValue() === 'First of it', 'Amend: the last commit\'s words'); await page.getByLabel('Commit Message').fill('First of all'); await page.locator('.gt-say .fr-go').click(); check(await until(async () => git('log', '--format=%s') === 'First of all'), 'and it is put right, not followed by another');
  await page.locator('.gt-br').click(); await item('New branch…').click(); await ask().locator('input').fill('try it'); await page.keyboard.press('Enter'); check(await until(async () => git('branch', '--show-current') === 'try-it' && /try-it/.test(await page.locator('.gt-br').textContent())), 'a branch of its own');
  await page.locator('.fr-rail:not(.left) .fr-tl[aria-label^=History], .fr-rail:not(.left) .fr-tl[title^=History]').first().click(); await page.locator('.gt-was').first().click(); const files = page.locator('.gt-of'), nth = () => page.locator('.gt-files').textContent(), head = () => page.locator('.gt-diff > header b').textContent();
  check(await until(async () => await files.count() > 2 && /^File 1 of/.test(await nth()) && !(await page.locator('.gd-file').count())), 'a commit shows what it did: its files in the list, one of them at a time'); await shot('8-commit');
  const nextChange = page.getByRole('button', { name: 'The next change' }); for (let i = 0; i < 9 && !/^File 2/.test(await nth()); i++) await nextChange.click(); check(/^File 2/.test(await nth()), 'past its last change: the next file');
  await page.locator('.gt-of', { hasText: 'jump.js' }).click(); check(await until(async () => await head() === 'jump.js' && /Jump/.test(await page.locator('.gd').textContent())), 'a click on a file: that one'); await page.waitForTimeout(500); await shot('8-commit-file');
  const set = async () => { await page.locator('.fr-mark').first().click(); await page.getByRole('menuitem', { name: /^Settings/ }).click(); await page.locator('.fr-sets nav').getByRole('button', { name: 'Code', exact: true }).first().click(); await page.getByRole('switch', { name: 'All files in one place' }).click(); await shot('8-settings'); await page.keyboard.press('Escape'); };
  await set(); check(await until(async () => await page.locator('.gd-file svg').count() > 1 && !(await page.locator('.gt-files').count())), 'Settings: all files in one place, for who wants it'); await set(); check(await until(async () => !(await page.locator('.gd-file').count())), 'and one at a time again'); await page.keyboard.press('Escape'); check(await until(async () => !(await page.locator('.gt-diff').count())), 'Esc: back to the code');

  } else {
  // a script as a graph, and back
  await writeFile(join(S, 'door.js'), await readFile(join(ROOT, 'src/editor/scripts/starters/door.js'), 'utf8')); await until(() => row('door.js').count()); await row('door.js').click(); await page.locator('.cm-content').first().waitFor();
  const how = (name, i = 0) => page.locator('.sc-one').nth(i).getByRole('radio', { name, exact: true }), G = how('Graph'), nodes = () => page.locator('.react-flow__node'), nodeOf = (t) => nodes().filter({ hasText: t }); await G.click(); await nodes().first().waitFor(); await wait(300); await shot('9-graph');
  check(await nodeOf('When the player is near').count() === 1 && await page.locator('.sg-code').count() === 0, `Door as a graph: ${await nodes().count()} nodes, none of them plain code`); const was = await text('door.js');
  check(await page.locator('.fd-row.on').count() === 1 && await page.locator('[role=tab] .dirty, [role=tab][data-dirty=true]').count() === 0, 'looking at it changes nothing');
  await nodeOf('Say').getByLabel('text').fill("It's open"); await page.keyboard.press('Enter'); await page.keyboard.press('ControlOrMeta+s');
  check(await until(async () => (await text('door.js')) === was.replace("'Come in'", "'It\\'s open'")), 'what a node says, changed there: that alone is changed in the script') || console.log(await text('door.js'));
  await nodeOf('Say').locator('.gx-head').click(); await page.getByRole('button', { name: 'Add a node' }).click(); await page.getByLabel('Find a node').fill('shake'); await page.keyboard.press('Enter'); await page.keyboard.press('ControlOrMeta+s');
  check(await until(async () => /this\.world\.say\('It\\'s open'\);\n\s+this\.world\.shake\(0\.6\);/.test(await text('door.js'))), 'a node added after the one that is picked'); await shot('10-added');
  await page.keyboard.press('Backspace'); await page.keyboard.press('ControlOrMeta+s'); check(await until(async () => !/shake/.test(await text('door.js')) && /say/.test(await text('door.js'))), 'and taken out again');
  for (let i = 0; i < 3; i++) await page.keyboard.press('ControlOrMeta+z'); await page.keyboard.press('ControlOrMeta+s'); check(await until(async () => await text('door.js') === was), 'undone to the start: the script is as it was, letter for letter') || console.log(await text('door.js'));
  const wire = async (from, to) => { const a = await from.boundingBox(), b = await to.boundingBox(); await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2); await page.mouse.down(); await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 8 }); await page.mouse.up(); };
  const n0 = await nodes().count(), pane = await page.locator('.react-flow__pane').boundingBox(); await page.mouse.click(pane.x + pane.width - 20, pane.y + 12); await page.getByRole('button', { name: 'Add a node' }).click(); await page.getByLabel('Find a node').fill('When Play ends'); await page.keyboard.press('Enter'); await until(async () => await nodes().count() === n0 + 1);
  const stop = nodeOf('When Play ends'), hs = await stop.locator('.react-flow__handle-right').boundingBox(); await page.mouse.move(hs.x + 5, hs.y + 5); await page.mouse.down(); await page.mouse.move(hs.x + 60, hs.y + 130, { steps: 6 }); await page.mouse.up(); await page.getByLabel('Find a node').fill('write in'); await shot('11-wire'); await page.keyboard.press('Enter'); await page.keyboard.press('ControlOrMeta+s');
  check(await until(async () => (await text('door.js')) === was.replace(/\}\n$/, "  stop() {\n    console.log('here');\n  }\n}\n")), 'a wire let go on the canvas: what it can lead to, and it is written'); await shot('12-stop');
  const dt = nodeOf('Before every picture').locator('.react-flow__handle-right').nth(1); await page.getByRole('button', { name: 'See all of it' }).click(); await wait(350); await wire(dt, nodeOf('Write in the console').locator('.react-flow__handle-left').nth(1)); check(await until(async () => /"dt" is not known here/.test(await page.locator('.sg-no').textContent().catch(() => ''))), 'a value used where it is not known: said, and not written'); await shot('13-wrong'); await page.keyboard.press('ControlOrMeta+z');
  await how('Both').click(); await page.locator('.sc-how.both .cm-content').waitFor(); await wait(300); check(await nodes().count() === n0 + 2, 'both at once in one view'); await shot('14-one'); await how('Graph').click(); await page.getByRole('button', { name: 'Split the view' }).click(); await page.locator('.sc-one').nth(1).locator('.cm-content').waitFor(); await wait(350); await page.locator('.sc-one').nth(1).locator('.cm-content').click(); await page.keyboard.press('ControlOrMeta+Home'); await page.keyboard.type('// by hand\n'); await shot('14-both'); check(await page.locator('.sc-one').nth(0).locator('.react-flow__node').count() === n0 + 2, 'graph and code beside each other, the same script');
  await page.keyboard.press('ControlOrMeta+s');

  // a tab carried to the other rail, and it is there the next time
  { const a = await page.locator('.fr-rail.left .fr-tl').nth(1).boundingBox(), b = await page.locator('.fr-rail:not(.left) .fr-tl').filter({ visible: true }).first().boundingBox(); await page.mouse.move(a.x + 14, a.y + 14); await page.mouse.down(); await page.mouse.move(b.x + 12, b.y + 20, { steps: 10 }); await page.mouse.up(); } await wait(150); const r1 = await rails(); check(r1.left.length === 1 && r1.right.some((t) => /Commit/.test(t)), `Commit carried to the right: ${r1.right.join(', ')}`);
  await page.keyboard.press('ControlOrMeta+s'); await wait(600); await page.evaluate(() => window.onbeforeunload = null); page.on('dialog', (d) => void d.accept()); await open(); const r2 = await rails(); check(r2.left.length === 1 && r2.right.some((t) => /Commit/.test(t)), 'and is there after the page is opened again'); await shot('15-carried');

  // Assets, carried by its head; and the colour
  await page.locator('.fr-doc').first().click(); await page.evaluate(() => 0); await page.keyboard.press('Escape'); const frame = () => page.evaluate(() => { const r = document.querySelector('.fr-wsz')?.getBoundingClientRect(); return r && [Math.round(r.x), Math.round(r.y)]; });
  await page.keyboard.press('ControlOrMeta+k'); await page.keyboard.type('Assets'); await wait(250); await shot('16-find'); await page.keyboard.press('Enter'); await page.locator('.fr-wide').waitFor(); const f0 = await frame(), h = await page.locator('.fr-wide > header h2').boundingBox(); await page.mouse.move(h.x + 10, h.y + 8); await page.mouse.down(); await page.mouse.move(h.x + 130, h.y + 68, { steps: 5 }); await page.mouse.up();
  const f1 = await frame(); check(f1[0] - f0[0] === 120 && f1[1] - f0[1] === 60, `the window of Assets goes with its head (${f0} to ${f1})`); await shot('16-assets'); await page.mouse.move(h.x + 130, h.y + 68); await page.mouse.down(); await page.mouse.move(-400, -500, { steps: 5 }); await page.mouse.up(); const hb = await page.locator('.fr-wide > header').boundingBox(); check(hb.y >= 0 && hb.x + hb.width >= 100, 'and never out of reach');
  await page.keyboard.press('Escape'); const accent = () => page.evaluate(() => getComputedStyle(document.querySelector('.clay')).getPropertyValue('--accent').trim()), c0 = await accent();
  await page.keyboard.press('ControlOrMeta+,'); await page.locator('.fr-sets').waitFor(); await page.locator('.fr-accs button').nth(3).scrollIntoViewIfNeeded(); await page.locator('.fr-accs button').nth(3).click(); const c1 = await accent(); check(c0 !== c1, `the editor's colour: ${c0} to ${c1}`); await page.mouse.move(5, 400); await wait(400); await shot('17-accent');
  }
  check(!errors.length, `no faults${errors.length ? `: ${errors[0]}` : ''}`);
} catch (e) { check(false, String(e).slice(0, 600)); if (args.shots && browser) await browser.contexts()[0]?.pages()[0]?.screenshot({ path: join(args.shots, 'fell.png') }).catch(() => {}); } finally { await browser?.close(); host?.kill(); await rm(tmp, { recursive: true, force: true }); }
console.log(bad ? `${bad} wrong` : 'all right'); process.exit(bad ? 1 : 0);
