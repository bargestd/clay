// Clay as a desktop app: a window on clay-host, which it starts and which ends with it (docs/research/studio D1). The page has no more
// rights than in a browser. A project is opened from the menu, or a folder dropped on the icon or opened with Clay in the Finder.
//   npm run electron [-- <a project's folder>]        from the checkout
//   npm run electron:pack                             an app of its own (electron/pack.mjs)
import { BrowserWindow, Menu, app, dialog, ipcMain, shell } from 'electron';
import { existsSync, mkdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { startHost } from './host.mjs';

const exe = process.platform === 'win32' ? 'clay-host.exe' : 'clay-host';
const carried = join(process.resourcesPath, 'clay'), tree = resolve(import.meta.dirname, '../../..');
const where = app.isPackaged
  ? { root: carried, page: join(carried, 'page'), program: join(carried, exe), projects: process.env.CLAY_PROJECTS ?? join(homedir(), 'Documents', 'Clay'), app: process.platform === 'darwin' ? resolve(process.execPath, '../../..') : '' }
  : { root: tree, page: join(tree, 'dist-editor'), program: join(tree, 'wasm/target/native', exe), projects: process.env.CLAY_PROJECTS ?? join(tree, 'projects') };
app.setName('Clay');
// (a check has one of its own, so it never meets the one that is open)
if (process.env.CLAY_USER_DATA) app.setPath('userData', process.env.CLAY_USER_DATA);

let host = null, win = null, leaving = false;
const asked = process.argv.slice(app.isPackaged ? 1 : 2).filter((a) => !a.startsWith('-') && existsSync(a)).map((a) => resolve(a));
app.on('open-file', (e, path) => { e.preventDefault(); void openPath(path); });

const go = (page) => { if (!win) makeWindow(); void win.loadURL(`${host.base}/project.html${page}`).catch(() => { /* the page asked to stay (unsaved work), or another was opened over it */ }); win.show(); };
async function openPath(path) {
  if (!host) { asked.push(path); return; }
  try { const id = await host.open(path); app.addRecentDocument(path); go(`?p=${id}`); } catch (e) { dialog.showErrorBox('This folder could not be opened', e.message); }
}
async function pick() {
  const o = { title: 'Open a project', buttonLabel: 'Open', properties: ['openDirectory'], message: 'A folder with a clay.project.json in it' };
  const r = await (win ? dialog.showOpenDialog(win, o) : dialog.showOpenDialog(o));
  if (!r.canceled) await openPath(r.filePaths[0]);
}
/** the page has its own keys: a menu row that is one of them presses it there */
const press = (keyCode, modifiers) => { for (const type of ['keyDown', 'keyUp']) win?.webContents.sendInputEvent({ type, keyCode, modifiers }); };

/** what our bar's right-click menu asks of the window (src/platform/bar.ts askWindow) */
const asks = { min: (w) => w.minimize(), zoom: (w) => (w.isMaximized() ? w.unmaximize() : w.maximize()), full: (w) => w.setFullScreen(!w.isFullScreen()) };
ipcMain.on('window', (e, what) => {
  const w = BrowserWindow.fromWebContents(e.sender);
  if (w && e.senderFrame === e.sender.mainFrame && host && new URL(e.senderFrame.url).origin === host.base && Object.hasOwn(asks, what)) asks[what](w);
});

function makeWindow() {
  win = new BrowserWindow({ width: 1440, height: 900, minWidth: 900, minHeight: 600, show: false, backgroundColor: '#1b1b1b', title: 'Clay',
    // (the page's bar is the window's: 46 px, the buttons in its middle. Elsewhere the system's bar stays, as the menu is in it)
    ...(process.platform === 'darwin' ? { titleBarStyle: 'hidden', trafficLightPosition: { x: 18, y: 15 } } : {}),
    webPreferences: { preload: join(import.meta.dirname, 'preload.cjs'), contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false } });
  win.once('ready-to-show', () => { if (!process.env.CLAY_HIDDEN) win?.show(); });
  win.on('closed', () => { win = null; });
  if (process.env.CLAY_SAYS) win.on('page-title-updated', (_e, t) => console.log(`title ${t}`));
  const full = () => void win?.webContents.executeJavaScript(`document.documentElement.toggleAttribute('data-full', ${win.isFullScreen()})`).catch(() => {});
  win.on('enter-full-screen', full); win.on('leave-full-screen', full); win.webContents.on('dom-ready', full);
  const c = win.webContents, ours = (u) => { try { return new URL(u).origin === host.base; } catch { return false; } };
  // (only clay-host's own pages in here; a link to a site opens in the browser)
  c.on('will-navigate', (e) => { if (!ours(e.url)) e.preventDefault(); });
  c.setWindowOpenHandler(({ url }) => { if (/^https?:/.test(url) && !ours(url)) void shell.openExternal(url); return ours(url) ? { action: 'allow' } : { action: 'deny' }; });
  const may = new Set(['pointerLock', 'fullscreen', 'fileSystem', 'clipboard-sanitized-write', 'clipboard-read', 'persistent-storage', 'storage-access']);
  c.session.setPermissionRequestHandler((who, what, ok) => ok(may.has(what) && ours(who.getURL())));
  c.session.setPermissionCheckHandler((_who, what, from) => may.has(what) && ours(from));
  // (unsaved work: a browser asks by itself, a window here does not)
  c.on('will-prevent-unload', (e) => {
    const stay = dialog.showMessageBoxSync(win, { type: 'question', message: 'There is unsaved work', detail: 'It is kept, and is there to be brought back when this project is opened again.', buttons: ['Stay', 'Leave'], defaultId: 0, cancelId: 0 }) === 0;
    if (!stay) e.preventDefault();
  });
  c.on('render-process-gone', (_e, d) => { if (d.reason !== 'clean-exit') dialog.showErrorBox('The page has stopped', `${d.reason}. Open the project again: unsaved work is kept.`); });
}

function menu() {
  const mac = process.platform === 'darwin', key = (label, accelerator, code, mods) => ({ label, accelerator, registerAccelerator: false, click: () => press(code, mods) }), ctrl = mac ? 'meta' : 'control';
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    ...(mac ? [{ role: 'appMenu' }] : []),
    { label: 'File', submenu: [
      { label: 'Projects', click: () => go('') },
      { label: 'Open Project…', accelerator: 'CmdOrCtrl+O', click: () => void pick() },
      ...(mac ? [{ role: 'recentDocuments', submenu: [{ role: 'clearRecentDocuments' }] }] : []),
      { type: 'separator' }, key('Save', 'CmdOrCtrl+S', 's', [ctrl]), { type: 'separator' }, mac ? { role: 'close' } : { role: 'quit' }] },
    { label: 'Edit', submenu: [key('Undo', 'CmdOrCtrl+Z', 'z', [ctrl]), key('Redo', 'Shift+CmdOrCtrl+Z', 'z', [ctrl, 'shift']), { type: 'separator' }, { role: 'cut' }, { role: 'copy' }, { role: 'paste' }, { role: 'selectAll' }] },
    { label: 'View', submenu: [{ role: 'reload' }, { role: 'togglefullscreen' }, { type: 'separator' }, { role: 'toggleDevTools' }] },
    { role: 'windowMenu' },
  ]));
}

if (!app.requestSingleInstanceLock()) app.quit(); else {
  app.on('second-instance', (_e, argv, dir) => { const p = argv.slice(1).filter((a) => !a.startsWith('-')).map((a) => resolve(dir, a)).find((a) => existsSync(join(a, 'clay.project.json'))); if (p) void openPath(p); else win?.show(); });
  app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
  app.on('activate', () => { if (host && !win) go(''); });
  app.on('will-quit', () => { leaving = true; host?.stop(); });
  // (not waited for here: "ready" only comes once this file has run to its end)
  void app.whenReady().then(start);
}

async function start() {
  menu();
  try {
    mkdirSync(where.projects, { recursive: true });
    host = await startHost(where, () => { if (leaving) return; dialog.showErrorBox('Clay has to close', 'Its back end has stopped. Unsaved work is kept.'); app.quit(); }, () => app.quit());
    const c = (await import('electron')).session.defaultSession.cookies, u = new URL(host.url);
    // (the key goes into the cookie the address would have set, and never into an address)
    await c.set({ url: host.base, name: `clay_${u.port}`, value: u.searchParams.get('key'), httpOnly: true, sameSite: 'strict' });
    if (asked.length) for (const p of asked.splice(0).slice(-1)) await openPath(p);
    if (!win) go('');
  } catch (e) { dialog.showErrorBox('Clay could not start', e.message); app.quit(); }
}
