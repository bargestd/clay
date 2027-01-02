// The desktop apps' menu bars: every row the editor gives is there as the editor has it (name, key, tick, grey), follows it as it changes, does
// what the editor's own does, and leaves text to itself where one types. Hidden for Electron; the Tauri window comes up for a few seconds.
//   npm run electron:pack, npm run tauri:pack; then node menucheck.mjs [--only=electron|tauri] [--list]
//   --dev: the apps as they stand in this folder (npm run clay -- --once; cargo build in tauri/)
import { spawn } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const HERE = import.meta.dirname, TREE = resolve(HERE, '../..'), args = Object.fromEntries(process.argv.slice(2).map((a) => a.replace(/^--/, '').split('='))), dev = 'dev' in args;
const LAY = JSON.parse(readFileSync(join(HERE, 'menu.json'), 'utf8')).mac, tmp = realpathSync(mkdtempSync(join(tmpdir(), 'clay-menus-'))), wait = (ms) => new Promise((r) => setTimeout(r, ms));
let bad = 0; const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) bad++; };
const until = async (f, ms = 8000) => { for (const t = Date.now(); Date.now() - t < ms;) { if (await f()) return true; await wait(80); } return false; };
const project = (name) => { const at = join(tmp, name); cpSync(join(TREE, 'templates/blank'), at, { recursive: true }); mkdirSync(join(at, 'assets')); const f = join(at, 'clay.project.json'); writeFileSync(f, JSON.stringify({ ...JSON.parse(readFileSync(f, 'utf8')), name }, null, 2)); return at; };
const env = (name) => ({ ...process.env, CLAY_HOME: join(tmp, 'home'), CLAY_PROJECTS: join(tmp, 'own'), CLAY_USER_DATA: join(tmp, `user-${name}`) });
/** a row's name in the menu: a key with no ⌘ is in it */
const named = (r) => (r.key && !r.key.includes('⌘') ? `${r.label} (${r.key})` : r.label);
/** what is not in the menu as the editor has it */
function differs(slots, native) {
  const out = [], seen = { rows: 0 };
  const walk = (rows, l, at) => { for (const r of rows) { if (r.kind === 'line') continue; seen.rows++; const i = l.find((x) => x.label === named(r)); if (!i) { out.push(`${at}${named(r)} is missing`); continue; }
    if (r.kind === 'menu') { walk(r.items, i.items, `${at}${r.label} > `); continue; }
    if (i.enabled === !!r.off) out.push(`${at}${r.label} is ${i.enabled ? 'not grey' : 'grey'}`); if (r.kind === 'tick' && i.checked !== !!r.on) out.push(`${at}${r.label} is ${i.checked ? '' : 'not '}ticked`);
    if (r.key?.includes('⌘') && !i.key) out.push(`${at}${r.label} has no key`); } };
  for (const m of LAY) for (const x of m.items) if (x.slot && slots[x.slot]) walk(slots[x.slot], native.find((n) => n.label === m.label)?.items ?? [], `${m.label} > `);
  const placed = new Set(LAY.flatMap((m) => m.items.map((x) => x.slot))); for (const k of Object.keys(slots)) if (!placed.has(k)) out.push(`${k} has no place in menu.json`);
  return { out, rows: seen.rows };
}
const rules = (l) => l.every((x, i) => !x.line || (i > 0 && i < l.length - 1 && !l[i - 1].line)) && l.every((x) => !x.items?.length || rules(x.items));
const words = (l, d = 0) => l.map((i) => `${'  '.repeat(d)}${i.line ? '--' : `${i.checked ? '✓ ' : ''}${i.label}${i.key ? `   ${i.key}` : ''}${i.enabled ? '' : '   (grey)'}`}${i.items?.length ? `\n${words(i.items, d + 1)}` : ''}`).join('\n');

async function electron() {
  const { _electron } = await import(join(TREE, 'node_modules/playwright/index.mjs')), at = project('Menus');
  const exe = dev ? (await import(join(HERE, 'node_modules/electron/index.js'))).default : join(HERE, `out/Clay-darwin-${process.arch}/Clay.app/Contents/MacOS/Clay`);
  const app = await _electron.launch({ executablePath: exe, args: [...(dev ? [HERE] : []), at], env: { ...env('e'), CLAY_HIDDEN: '1' } });
  try {
    const page = await app.firstWindow(), errors = []; page.on('pageerror', (e) => errors.push(e.message.slice(0, 200)));
    const up = () => page.waitForFunction(() => window.__accra?.editor?.open, null, { timeout: 60000, polling: 100 }); await up();
    const native = () => app.evaluate(({ Menu }) => { const read = (m) => m.items.filter((i) => i.visible).map((i) => ({ line: i.type === 'separator', label: i.label, key: i.accelerator ?? '', enabled: i.enabled, checked: i.checked, items: i.submenu ? read(i.submenu) : [] })); return read(Menu.getApplicationMenu()); });
    const slots = () => page.evaluate(() => window.__accra.editor.menus().slots), store = (f, a) => page.evaluate(`(${f})(window.__accra.editor.store, ${JSON.stringify(a ?? null)})`);
    const same = async (what) => { let d; await until(async () => { d = differs(await slots(), await native()); return !d.out.length; }, 3000); check(!d.out.length && d.rows > 0, `${what}: all ${d.rows} rows are in the menu bar as the editor has them${d.out.length ? `: ${d.out.slice(0, 6).join('; ')}` : ''}`); };
    const row = (...path) => app.evaluate(({ Menu }, path) => { let m = Menu.getApplicationMenu(), i; for (const p of path) { i = m?.items.find((x) => x.label === p); if (!i) return `no ${p}`; m = i.submenu; } if (!i.enabled) return 'grey'; i.click(); return 'yes'; }, path);
    const at1 = async (...path) => { let l = await native(), i; for (const p of path) { i = l.find((x) => x.label === p); l = i?.items ?? []; } return i; };
    await same('a project, just opened'); if ('list' in args) console.log(words(await native())); check(rules(await native()), 'no rule at an end, and no two together');
    check(['Clay', 'File', 'Edit', 'View', 'Tools', 'Play', 'Window', 'Help'].join() === (await native()).map((m) => m.label).join(), 'the menus, in a Mac\'s order');
    const own = { Clay: ['About Clay', 'Services', 'Hide Clay', 'Hide Others', 'Show All', 'Quit Clay'], Edit: ['Cut', 'Copy', 'Paste', 'Select All'], File: ['Projects', 'Open Project…', 'Open Recent', 'Close Window'], Window: ['Minimize', 'Zoom'] }, n0 = await native();
    const gone = Object.entries(own).flatMap(([m, l]) => l.filter((x) => !n0.find((y) => y.label === m).items.some((y) => y.label === x))); check(!gone.length, `the system's own rows are in their places${gone.length ? `: not ${gone.join(', ')}` : ''}`);
    // ticks and tools, both ways
    const bar = (await at1('View', 'Options bar')).checked; await row('View', 'Options bar'); check(await until(async () => (await at1('View', 'Options bar')).checked === !bar) && (await slots()).view.find((r) => r.label === 'Options bar').on === !bar, 'Options bar: turned over from the menu, in both'); await row('View', 'Options bar');
    const move = named((await slots()).tools.find((r) => r.label === 'Move')); await row('Tools', move); check(await until(async () => await store('(s) => s.getState().activeTool') === 'move' && (await at1('Tools', move)).checked), 'a tool taken in the menu is in hand and ticked');
    await store("(s) => s.getState().setTool('select')"); check(await until(async () => !(await at1('Tools', move)).checked), 'and one taken in the editor moves the tick');
    // Save, grey and not; Undo
    check((await at1('File', 'Save')).enabled === false, 'Save is grey with nothing to save');
    await page.evaluate(() => { const e = window.__accra.editor; e.host.worldEdits.put('settings', 'menucheck', { a: 1 }); e.store.setState((s) => ({ dirty: s.dirty + 1 })); });
    check(await until(async () => (await at1('File', 'Save')).enabled), 'and is not once there is'); await row('File', 'Save'); check(await until(() => JSON.parse(readFileSync(join(at, 'world.json'), 'utf8')).settings.menucheck?.a === 1, 15000), 'File, Save: it is in the folder');
    // text is left to itself
    await page.evaluate(() => { const i = Object.assign(document.createElement('input'), { id: 'mc' }); i.style.cssText = 'position:fixed;left:200px;top:200px;z-index:9999'; document.body.append(i); i.focus(); document.execCommand('insertText', false, 'abc'); });
    const val = () => page.evaluate(() => document.getElementById('mc').value); check(await until(async () => (await at1('Edit', 'Undo')).enabled), 'Undo can be had while one types'); await row('Edit', 'Undo'); check(await until(async () => await val() === ''), 'Edit, Undo in a field: the field\'s own'); await row('Edit', 'Redo'); check(await until(async () => await val() === 'abc'), 'and Redo');
    await page.evaluate(() => { const s = window.__accra.editor.store; window.__undid = 0; window.__undoWas = s.getState().undo; s.setState({ undo: () => { window.__undid++; } }); }); await page.keyboard.press('Meta+z'); await wait(300); check(await page.evaluate(() => window.__undid) === 0, 'undo pressed in a field undoes nothing of the world'); await page.evaluate(() => { document.getElementById('mc').blur(); }); await page.keyboard.press('Meta+z'); check(await until(() => page.evaluate(() => window.__undid === 1)), 'and out of one it does, once'); await page.evaluate(() => { window.__accra.editor.store.setState({ undo: window.__undoWas }); const i = document.getElementById('mc'); i.value = 'abc'; i.focus(); });
    for (const r of ['selectAll', 'cut']) await app.evaluate(({ BrowserWindow }, r) => BrowserWindow.getAllWindows()[0].webContents[r](), r); check(await until(async () => await val() === ''), 'what Select All and Cut ask of the page is the field\'s');
    await page.evaluate(() => document.getElementById('mc').remove());
    // a press the page has had is not done again by the menu
    const list = async () => (await slots()).view[0].on, l0 = await list(); await page.evaluate(() => document.body.focus()); await page.keyboard.press('Meta+Backslash'); await page.evaluate(() => dispatchEvent(new CustomEvent('clay-menu', { detail: 'view/list' }))); await wait(300); check(await list() === !l0, 'a key the page has had is not done again by its row'); await wait(500); await row('View', (await slots()).view[0].label); check(await until(async () => await list() === l0), 'and a click on the row is');
    // another key in Settings
    await page.evaluate(() => localStorage.setItem('accra.keys.v1', JSON.stringify({ find: '⇧⌘P', 'tool:move': '⌘M' }))); await page.reload(); await up(); await same('after a key was changed'); check((await at1('Edit', 'Find any tool')).key === 'CmdOrCtrl+Shift+P' && !!(await at1('Tools', 'Move')), 'the menu has the key that was set'); await page.evaluate(() => localStorage.removeItem('accra.keys.v1')); await page.reload(); await up();
    // another editor in front, with its own keys
    await row('File', 'New model'); check(await until(async () => (await slots()).tabs?.length > 1), 'File, New model: its tab is in Window'); await same('a model in front');
    const inset = named((await slots()).tools.flatMap((g) => g.items).find((r) => r.label === 'Measure')); await row('Tools', 'Tools', inset); check(await until(() => page.evaluate(() => [...document.querySelectorAll('.fr-tl.on')].some((b) => /Measure/.test(b.getAttribute('aria-label') ?? b.title ?? '')))), 'a tool of its own, from the menu');
    await row('Window', (await slots()).tabs[0].label); check(await until(async () => (await at1('Window', (await slots()).tabs[0].label)).checked), 'Window: back to the project');
    // the trackpad
    check(await app.evaluate((_, at) => { const t = process.getBuiltinModule('module').createRequire(at)(at); return t('snap') === true && t('step') === true && t('nothing') === false; }, dev ? join(HERE, `haptics/target/haptics-${process.arch}.node`) : join(exe, '../../Resources/haptics.node')), 'the trackpad\'s own feedback can be asked for in this app (whether it is felt: a finger on it)');
    await app.evaluate(({ ipcMain }) => { globalThis.felt = []; ipcMain.on('haptic', (_e, k) => globalThis.felt.push(k)); });
    await page.evaluate(() => { const i = Object.assign(document.createElement('input'), { type: 'range', min: -100, max: 100, step: 1, value: 50, id: 'mr' }); i.style.cssText = 'position:fixed;left:300px;top:300px;width:200px;z-index:9999'; document.body.append(i); });
    const felt = () => app.evaluate(() => globalThis.felt.splice(0).join()); await page.mouse.move(445, 308); await page.mouse.down(); await page.mouse.move(430, 308, { steps: 4 }); await wait(80); const f0 = await felt(); await page.mouse.move(380, 308, { steps: 8 }); await wait(80); const f1 = await felt(); await page.mouse.move(290, 308, { steps: 8 }); await wait(80); const f2 = await felt(); await page.mouse.up();
    check(f0 === '' && f1 === 'step' && f2 === 'step', `a slider is felt at its middle and its end and not between (${f0 || '-'}; ${f1}; ${f2})`);
    await page.evaluate(() => document.getElementById('mr').remove());
    // the start page has the system's own and no more
    await page.evaluate(() => { window.__accra.editor.store.setState({ dirty: 0 }); }); await row('File', 'Projects'); await page.getByRole('heading', { name: 'Projects' }).waitFor({ timeout: 15000 });
    check(await until(async () => { const n = await native(); return !n.some((m) => m.label === 'Tools' || m.label === 'Play') && !!(await at1('File', 'Open Project…')) && !(await at1('File', 'Save')) && !!(await at1('Edit', 'Undo')); }), 'the list of projects: the system\'s own rows alone');
    check(!errors.length, `no errors${errors.length ? `: ${errors.slice(0, 3).join(' | ')}` : ''}`);
  } finally { await app.close(); }
}

async function tauri() {
  const at = project('Menus T'), exe = dev ? join(HERE, 'tauri/target/debug/clay-tauri') : join(HERE, 'tauri/target/release/bundle/macos/Clay.app/Contents/MacOS/clay-tauri');
  const ask = `(async () => {
    const e = window.__accra?.editor; if (!e?.open || window.__asked) return; window.__asked = 1;
    const s = e.store, wait = (ms) => new Promise((r) => setTimeout(r, ms)), until = async (f) => { for (let i = 0; i < 60; i++) { if (f()) return true; await wait(80); } return false; }, slots = () => e.menus().slots, r = {};
    const named = (r) => (r.key && !r.key.includes('⌘') ? r.label + ' (' + r.key + ')' : r.label), menu = async (w) => { document.title = 'menucheck ' + w; await wait(350); }, view = (n) => slots().view.find((x) => x.label === n).on;
    await wait(1200); r.first = slots(); await menu('show');
    const b = view('Options bar'); await menu('View > Options bar'); r.bar = await until(() => view('Options bar') === !b); await menu('show '); await menu('View > Options bar');
    await menu('Tools > ' + named(slots().tools.find((x) => x.label === 'Move'))); r.tool = await until(() => s.getState().activeTool === 'move');
    e.host.worldEdits.put('settings', 'menucheck', { a: 1 }); s.setState((x) => ({ dirty: x.dirty + 1 })); await wait(400); await menu('File > Save'); r.save = await until(() => !s.getState().dirty);
    const i = document.body.appendChild(document.createElement('input')); i.focus(); document.execCommand('insertText', false, 'abc'); await wait(400); await menu('Edit > Undo'); r.undo = await until(() => i.value === ''); document.execCommand('insertText', false, 'xyz'); await wait(700);
    r.front = document.hasFocus(); await menu('key z 6'); r.keyText = await until(() => i.value === ''); i.blur(); i.remove(); await wait(600);
    const l = view(slots().view[0].label); let turns = 0, was = l; const see = setInterval(() => { const n = view(slots().view[0].label); if (n !== was) { turns++; was = n; } }, 5); await menu('key \\\\ 42'); await wait(500); clearInterval(see); r.turns = turns; await menu('key \\\\ 42 ');
    r.felt = await window.__clayHaptic('snap').then(String, String); r.focus = document.hasFocus(); r.close = await window.__TAURI_INTERNALS__.invoke('plugin:window|close').then(() => 'yes', () => 'no');
    await wait(400); r.last = slots(); await menu('show'); e.host.worldEdits.put('settings', 'menus', r); await e.host.worldEdits.save(); document.title = 'menus done';
  })()`;
  const p = spawn(exe, [at, '-ApplePersistenceIgnoreState', 'YES'], { env: { ...env('t'), CLAY_SAYS: '1', CLAY_ASK: ask }, stdio: ['ignore', 'pipe', 'pipe'] }); let said = ''; for (const s of [p.stdout, p.stderr]) s.on('data', (d) => { said += d; });
  const over = new Promise((r) => p.on('close', r));
  try {
    if (!await until(() => said.includes('title menus done'), 60000)) { check(false, `Tauri: it did not come to the end; it said ${said.replace(/menus \[.*/g, 'menus …').slice(-700)}`); return; }
    const r = JSON.parse(readFileSync(join(at, 'world.json'), 'utf8')).settings.menus, shown = [...said.matchAll(/^menus (\[.*\])$/gm)].map((m) => JSON.parse(m[1]));
    const put = (l) => l.map((i) => ({ ...i, items: put(i.items) })); if ('list' in args) console.log(words(put(shown[0]).map((m) => m)));
    const top = (s) => s.map((m) => ({ ...m, label: m.label || 'Clay' }));
    for (const [slots, s, what] of [[r.first, shown[0], 'a project, just opened'], [r.last, shown.at(-1), 'after all of it']]) { const d = differs(slots, top(s)); check(!d.out.length && d.rows > 0, `Tauri, ${what}: all ${d.rows} rows are in the Mac's own menu bar as the editor has them${d.out.length ? `: ${d.out.slice(0, 6).join('; ')}` : ''}`); }
    check(rules(shown[0]), 'no rule at an end, and no two together');
    const tick = (s) => top(s).find((m) => m.label === 'View').items.find((i) => i.label === 'Options bar').checked; check(r.bar && tick(shown[0]) !== tick(shown[1]), 'Options bar: turned over from the menu, in both');
    check(r.tool && r.save && r.undo, `a tool taken, Save, and Undo in a field, from the menu (${r.tool}, ${r.save}, ${r.undo})`);
    if (r.front) check(r.keyText && r.turns === 1, `⌘Z pressed in a field undoes in it, and ⌘\\ shows or hides the list once (${r.keyText}, ${r.turns})`); else console.log('     its window was not in front: keys not tried');
    check(r.felt === 'true' || !r.focus, `the trackpad's own feedback can be asked for (${r.felt}${r.focus ? '' : ', and its window was not in front, where it is not given'})`); check(r.close === 'no', 'and the page still cannot close the window');
  } finally { p.kill(); await over; }
}
try { if (args.only !== 'tauri') await electron(); if (args.only !== 'electron') await tauri(); } catch (e) { check(false, e instanceof Error ? e.stack.split('\n').slice(0, 5).join(' ') : String(e)); } finally { rmSync(tmp, { recursive: true, force: true }); }
console.log(bad ? `${bad} FAILED` : 'all right'); process.exit(bad ? 1 : 0);
