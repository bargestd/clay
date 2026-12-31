// A game exported from Clay as an app (wasm/clay-host/src/export.rs puts this, and the game in game/, into Electron): one window on it. No server
// and no address on the network: its files are read out of the app itself, and nothing outside game/ can be asked for.
const { BrowserWindow, Menu, app, protocol } = require('electron');
const { readFile } = require('node:fs/promises');
const { extname, join, normalize, sep } = require('node:path');

const GAME = join(__dirname, 'game'), { productName } = require('./package.json');
const TYPE = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.wasm': 'application/wasm', '.json': 'application/json', '.png': 'image/png', '.glb': 'model/gltf-binary', '.gltf': 'model/gltf+json', '.txt': 'text/plain', '.md': 'text/plain' };
app.setName(productName);
// (Windows puts a game's windows together under this, and not with other games')
if (process.platform === 'win32') app.setAppUserModelId(`game.clay.${productName.replace(/[^\p{L}\p{N}]+/gu, '-').slice(0, 100)}`);
if (process.env.CLAY_USER_DATA) app.setPath('userData', process.env.CLAY_USER_DATA);
protocol.registerSchemesAsPrivileged([{ scheme: 'game', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, codeCache: true } }]);

async function give(request) {
  try {
    const path = decodeURIComponent(new URL(request.url).pathname), at = normalize(join(GAME, path === '/' ? 'index.html' : path));
    if (!at.startsWith(GAME + sep)) return new Response('no', { status: 404 });
    return new Response(await readFile(at), { headers: { 'Content-Type': TYPE[extname(at)] ?? 'application/octet-stream', 'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Embedder-Policy': 'require-corp' } });
  } catch { return new Response('no such file', { status: 404 }); }
}
function open() {
  const win = new BrowserWindow({ width: 1440, height: 900, minWidth: 480, minHeight: 320, show: false, backgroundColor: '#000000', title: productName, webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false } });
  win.once('ready-to-show', () => { if (!process.env.CLAY_HIDDEN) win.show(); });
  win.webContents.on('will-navigate', (e) => e.preventDefault());
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.session.setPermissionRequestHandler((_who, what, ok) => ok(what === 'pointerLock' || what === 'fullscreen'));
  void win.loadURL('game://game/');
}
void app.whenReady().then(() => {
  protocol.handle('game', give);
  Menu.setApplicationMenu(process.platform === 'darwin' ? Menu.buildFromTemplate([{ role: 'appMenu' }, { label: 'View', submenu: [{ role: 'togglefullscreen' }] }, { role: 'windowMenu' }]) : null);
  open();
  app.on('activate', () => { if (!BrowserWindow.getAllWindows().length) open(); });
});
app.on('window-all-closed', () => app.quit());
