// The page is told what it runs in, and is given nothing else of this computer (src/platform).
require('electron').contextBridge.exposeInMainWorld('__clayShell', 'electron');
// (room for the Mac's window buttons, which stand in the page's own bar: src/platform/bar.ts)
if (process.platform === 'darwin') require('electron').contextBridge.exposeInMainWorld('__clayBar', 84);
// (the window's own rows in the bar's right-click menu; main.mjs takes these three words and no others)
require('electron').contextBridge.exposeInMainWorld('__clayWindow', (what) => require('electron').ipcRenderer.send('window', String(what)));
