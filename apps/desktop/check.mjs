// The desktop apps, as they are packed: a project opened as the Finder opens it, edited, saved and there again, and nothing asked of the
// network. On folders of its own; the apps' windows come up for a few seconds.
//   npm run electron:pack, npm run tauri:pack; then node check.mjs [--only=electron|tauri] [--arch=x64] [--shots=<folder>]
//   and after npm run dmg, node check.mjs --dmg: the same, with the apps put on from their installers, as somebody who got them does it
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, readlinkSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { APPS } from './dmg.mjs';

const HERE = import.meta.dirname, TREE = resolve(HERE, '../..'), args = Object.fromEntries(process.argv.slice(2).map((a) => a.replace(/^--/, '').split('=')));
const { _electron } = await import(join(TREE, 'node_modules/playwright/index.mjs'));
// (an app for the other kind of chip is translated as it first runs: on GitHub's Macs Electron's took over three minutes to come up)
const SLOW = args.arch && args.arch !== process.arch ? 8 : 1;
let bad = 0;
const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) bad++; }, wait = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (f, ms = 30000) => { for (const t = Date.now(); Date.now() - t < ms * SLOW;) { if (await f()) return true; await wait(200); } return false; };
// (behind a locked screen a Mac fills no screen and puts web views to sleep: four checks failed so on 31 Dec with nothing wrong in the apps)
if (process.platform === 'darwin' && /"CGSSessionScreenIsLocked"\s*=\s*Yes/.test(execFileSync('ioreg', ['-n', 'Root', '-d1']).toString())) { console.log('the screen is locked: unlock it and check again'); process.exit(2); }
const tmp = realpathSync(mkdtempSync(join(tmpdir(), 'clay-desktop-')));
/** a project somewhere on the disk, not in Clay's own folder */
const project = (name) => { const at = join(tmp, name); cpSync(join(TREE, 'templates/blank'), at, { recursive: true }); mkdirSync(join(at, 'assets')); const f = join(at, 'clay.project.json'); writeFileSync(f, JSON.stringify({ ...JSON.parse(readFileSync(f, 'utf8')), name }, null, 2)); return at; };
/** put on from its installer, into a folder of this check's own in the place of Applications */
function putOn({ what, dmg }) {
  const at = join(tmp, `disk-${what}`), to = join(tmp, `Applications-${what}`), app = join(to, 'Clay.app');
  mkdirSync(at); mkdirSync(to);
  execFileSync('hdiutil', ['attach', '-quiet', '-nobrowse', '-readonly', '-mountpoint', at, dmg]);
  try {
    check(readdirSync(at).filter((f) => !f.startsWith('.')).sort().join() === 'Applications,Clay.app,Read me first.txt' && readlinkSync(join(at, 'Applications')) === '/Applications', `${what}'s installer: the app, Applications, and how to open it`);
    execFileSync('ditto', [join(at, 'Clay.app'), app]);
  } finally { execFileSync('hdiutil', ['detach', '-quiet', at]); }
  let whole = true; try { execFileSync('codesign', ['--verify', '--deep', '--strict', app], { stdio: 'pipe' }); } catch { whole = false; }
  check(whole, 'copied out of it, it is whole');
  const all = readdirSync(app, { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => join(f.parentPath, f.name)), home = Buffer.from(homedir());
  const told = all.filter((f) => readFileSync(f).includes(home)); check(!told.length, `nothing in it names the home folder of who packed it${told.length ? `: ${told.slice(0, 4).map((f) => f.slice(app.length))}` : ''}`);
  check(['LICENSE', 'ATTRIBUTION.md', 'LICENCES-RUST.txt', 'page/licences.md', ...(what === 'Electron' ? ['../electron-LICENSES.chromium.html'] : [])].every((f) => existsSync(join(app, 'Contents/Resources/clay', f))), 'the licences are in it');
  return app;
}
const names = (app) => { try { return execFileSync('pgrep', ['-fl', `${app}/Contents`]).toString().trim().split('\n').map((l) => l.replace(app, '').slice(0, 90)).join(' | '); } catch { return ''; } };
const running = (app) => { try { return execFileSync('pgrep', ['-f', `${app}/Contents`]).toString().trim().split('\n').map(Number); } catch { return []; } };
/** as the Finder does it: the folder opened with the app. What it says of its windows' titles */
async function finder(app, name, ask) {
  const at = project(name), out = join(tmp, `${name}.txt`);
  execFileSync('open', ['-n', '-g', '-a', app, '--env', 'CLAY_SAYS=1', ...(ask ? ['--env', `CLAY_ASK=${ask}`] : []), '--env', `CLAY_HOME=${join(tmp, 'home')}`, '--env', `CLAY_PROJECTS=${join(tmp, 'own')}`, '--env', `CLAY_USER_DATA=${join(tmp, `user-${name}`)}`, '--stdout', out, '--stderr', out, at, '--args', '-ApplePersistenceIgnoreState', 'YES']);  // (or the system asks, after a check that ended an app by force, whether to open its windows again)
  const said = () => (existsSync(out) ? readFileSync(out, 'utf8') : '');
  const ok = await until(() => new RegExp(`^title .*${name}`, 'm').test(said()));
  check(ok, `opened from the Finder: its window is of ${name}${ok ? '' : `; it said: ${said().slice(0, 300)}`}`);
  if (ask) {
    let r = {}; const got = await until(() => /^title asked \{.*\}$/m.test(said()));
    if (got) r = JSON.parse(/^title asked (\{.*\})/m.exec(said())[1]);
    // (the picture comes in the Save: a window's title is cut short)
    const kept = JSON.parse(readFileSync(join(at, 'world.json'), 'utf8')).settings.asked;
    if (kept?.picture && args.shots) writeFileSync(join(args.shots, 'desktop-tauri.jpg'), Buffer.from(kept.picture.split(',')[1], 'base64'));
    check(r.bar === 46 && r.left === 84 && r.move === 'yes' && r.other === 'no', `our bar is the window's, 46 px, with room for its buttons; it may move the window and nothing else (${r.bar}, ${r.left}, ${r.move}, ${r.other})`);
    check(got && r.rows >= 5 && r.shell === 'tauri' && r.colours >= 20 && r.saved, `the editor is up in it, draws and saves: ${JSON.stringify(r)}`);
    check(kept?.a === 1, 'the Save is in the folder it was opened from');
  }
  // (the app alone is told to end: what it started must end with it. None was open before, so it is this one)
  const pid = Number(execFileSync('pgrep', ['-o', '-f', `^${app}/Contents/MacOS/`]).toString());
  process.kill(pid);
  check(await until(() => running(app).length === 0, 8000), 'closed: nothing of it goes on, clay-host with it');
}
try {
  const [E, T] = APPS.filter((a) => a.arch === (args.arch ?? process.arch)).map((a) => ('dmg' in args && args.only !== (a.what === 'Electron' ? 'tauri' : 'electron') ? putOn(a) : a.app));
  for (const a of [E, T]) if (args.only !== (a === E ? 'tauri' : 'electron') && running(a).length) throw new Error(`${a} is open: close it first (this check, or another of it, would be mistaken for it)`);
  if (!args.only || args.only === 'electron') {
    const at = project('Somewhere Else');
    const app = await _electron.launch({ timeout: 30000 * SLOW, executablePath: join(E, 'Contents/MacOS/Clay'), args: [at], env: { ...process.env, CLAY_HOME: join(tmp, 'home'), CLAY_PROJECTS: join(tmp, 'own'), CLAY_USER_DATA: join(tmp, 'user') } });
    const page = await app.firstWindow({ timeout: 30000 * SLOW }), away = [], errors = [], lost = [];
    page.on('pageerror', (e) => errors.push(e.message.slice(0, 160)));
    page.on('request', (r) => { const u = new URL(r.url()); if (/^(http|ws)/.test(u.protocol) && u.hostname !== 'localhost') away.push(u.origin); });
    page.on('response', (r) => { if (r.status() >= 400) lost.push(`${r.status()} ${new URL(r.url()).pathname}`); });
    await page.waitForFunction(() => window.__accra?.editor?.open, null, { timeout: 60000 * SLOW, polling: 200 });
    check(/Somewhere Else/.test(await page.title()), `Electron: a project from outside Clay's folder is open (${await page.title()})`);
    check(await page.evaluate(() => window.__clayShell === 'electron' && typeof require === 'undefined' && typeof process === 'undefined' && crossOriginIsolated && !location.href.includes('key')), 'the page knows where it is, has none of this computer, and no key in its address');
    const what = await page.evaluate(async () => ({ gpu: !!(await navigator.gpu?.requestAdapter()), folders: 'showDirectoryPicker' in window, gl: (() => { const g = document.createElement('canvas').getContext('webgl2'), e = g?.getExtension('WEBGL_debug_renderer_info'); return e ? g.getParameter(e.UNMASKED_RENDERER_WEBGL) : ''; })() }));
    check(what.gpu && what.folders && !/swiftshader|software/i.test(what.gl), `WebGPU, folders and the graphics chip (${what.gl.slice(0, 60)})`);
    await page.evaluate(() => { window.__accra.editor.host.worldEdits.put('settings', 'desktopcheck', { a: 1 }); window.__accra.editor.store.setState((s) => ({ dirty: s.dirty + 1 })); });
    const bar = () => page.evaluate(() => { const b = document.querySelector('.fr-top'), f = b.querySelector('button'); return [b.getBoundingClientRect().height, f.getBoundingClientRect().left, getComputedStyle(b).webkitAppRegion, getComputedStyle(f).webkitAppRegion].join(); });
    const fill = (on) => app.evaluate(({ BrowserWindow }, on) => BrowserWindow.getAllWindows()[0].setFullScreen(on), on), b0 = await bar(); await fill(true); const b1 = await until(async () => (await bar()) === '46,8,drag,no-drag', 8000); await fill(false); const b2 = await until(async () => (await bar()) === b0, 8000);
    check(b0 === '46,84,drag,no-drag' && b1 && b2, `our bar is the window's, 46 px, with room for its buttons, and none of it in full screen (${b0}; ${b1}; ${b2})`);
    const row = (path) => app.evaluate(({ Menu }, path) => { let m = Menu.getApplicationMenu(); for (const p of path) { const i = m.items.find((i) => i.label === p); if (p === path.at(-1)) i.click(); else m = i.submenu; } }, path);
    await row(['File', 'Save']);
    check(await until(() => JSON.parse(readFileSync(join(at, 'world.json'), 'utf8')).settings.desktopcheck?.a === 1), 'File, Save: into the folder it was opened from');
    const t0 = Date.now(); await page.waitForFunction(() => !window.__accra.editor.store.getState().dirty, null, { timeout: 30000 * SLOW, polling: 100 }); console.log(`     the page says Saved after ${((Date.now() - t0) / 1000).toFixed(1)} s`); await page.reload({ timeout: 60000 * SLOW }); await page.waitForFunction(() => window.__accra?.editor?.open, null, { timeout: 60000 * SLOW, polling: 200 }); console.log(`     read again in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
    check(await page.evaluate(() => window.__accra.editor.host.worldEdits.data.settings.desktopcheck?.a === 1), 'and there after a reload');
    if (args.shots) await page.screenshot({ path: join(args.shots, 'desktop-electron.png') });
    await row(['File', 'Projects']); await page.getByRole('heading', { name: 'Projects' }).waitFor({ timeout: 15000 * SLOW });
    const list = await page.locator('main').innerText();
    check(/Somewhere Else/.test(list) && list.includes('clay-desktop-') && !/Accra/.test(list), 'File, Projects: it is in the list with its folder, and the city is not');
    await page.evaluate(() => { location.href = 'https://example.com/'; }).catch(() => {}); await page.waitForTimeout(600);
    check(page.url().startsWith('http://localhost:'), 'a page of another site is not opened in the window');
    check(!away.filter((a) => a !== 'https://example.com').length && !lost.length && !errors.length, `nothing asked of the network, nothing missing, no errors${[...away, ...lost, ...errors].length ? `: ${[...new Set([...away, ...lost, ...errors])].slice(0, 6).join(' | ')}` : ''}`);
    await app.close(); check(await until(() => running(E).length === 0, 8000), `closed: clay-host has ended with it${names(E) && `; still there: ${names(E)}`}`);
    await finder(E, 'From Finder');
  }
  if (!args.only || args.only === 'tauri') { console.log('     Tauri'); await finder(T, 'Tauri Finder', `(async () => {
    const e = window.__accra?.editor; if (!e?.open || window.__asked) return; window.__asked = 1;
    const s = e.store, c = e.host.renderer.domElement, k = Object.assign(document.createElement('canvas'), { width: 480, height: 300 }), g = k.getContext('2d', { willReadFrequently: true });
    // (its picture, taken in the frame that drew it: afterwards the canvas is empty)
    let seen = 0; for (let i = 0; i < 90 && seen < 20; i++) { await new Promise(requestAnimationFrame); g.drawImage(c, 0, 0, 480, 300); const d = g.getImageData(0, 0, 480, 300).data, l = new Set(); for (let p = 0; p < d.length; p += 404) l.add(d[p] << 16 | d[p + 1] << 8 | d[p + 2]); seen = l.size; }
    const bar = document.querySelector('.fr-top'), may = (c, a) => window.__TAURI_INTERNALS__.invoke(c, a).then(() => 'yes', () => 'no'), top = { bar: bar.getBoundingClientRect().height, left: bar.querySelector('button').getBoundingClientRect().left, move: await may('plugin:window|start_dragging'), other: await may('plugin:window|close') };
    let n = 0; const t = performance.now(); await new Promise((ok) => { const f = () => { n++; performance.now() - t < 2000 ? requestAnimationFrame(f) : ok(); }; f(); });
    e.host.worldEdits.put('settings', 'asked', { a: 1, picture: k.toDataURL('image/jpeg', 0.7) }); let saved = false; try { saved = await e.host.worldEdits.save() === 'file'; } catch (x) { saved = String(x); }
    document.title = 'asked ' + JSON.stringify({ ...top, rows: Object.keys(s.getState().entities).length, shell: window.__clayShell, colours: seen, saved, isolated: crossOriginIsolated, gpu: !!navigator.gpu, folders: 'showDirectoryPicker' in window, perSecond: Math.round(n / 2) });
  })()`); }
} catch (e) { check(false, e instanceof Error ? e.message.split('\n').slice(0, 3).join(' ') : String(e)); } finally {
  // (what of this check's own is still up after a failure goes first, or it writes into the folder while that is taken away)
  for (const p of running(`${tmp}/.*Clay.app`)) try { process.kill(p); } catch { /* gone already */ }
  rmSync(tmp, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 });
}
console.log(bad ? `${bad} FAILED` : 'all right'); process.exit(bad ? 1 : 0);
